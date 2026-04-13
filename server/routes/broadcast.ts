import { Router, Response } from 'express';
import { getDb } from '../db.js';
import { AuthRequest } from '../types.js';

const router = Router();

async function sendWhatsAppMessage(phoneNumberId: string, accessToken: string, to: string, message: string): Promise<string | null> {
  const url = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: message } }),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(`WhatsApp API error: ${JSON.stringify(err)}`);
  }
  const data = await resp.json().catch(() => ({}));
  return data?.messages?.[0]?.id || null;
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// POST /api/broadcast
router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const { message, leadIds, filterStatus, filterChannel } = req.body;

    if (!message?.trim()) return res.status(400).json({ error: 'El mensaje es requerido' });

    const waConfig = db.prepare('SELECT phone_number_id, access_token FROM whatsapp_configs WHERE user_id = ? AND enabled = 1').get(req.userId) as any;
    if (!waConfig) return res.status(400).json({ error: 'WhatsApp no está configurado o habilitado' });

    // Build lead list
    let leads: any[];
    if (leadIds && Array.isArray(leadIds) && leadIds.length > 0) {
      const placeholders = leadIds.map(() => '?').join(',');
      leads = db.prepare(`SELECT * FROM leads WHERE user_id = ? AND id IN (${placeholders}) AND phone_number IS NOT NULL AND phone_number != ''`).all(req.userId, ...leadIds) as any[];
    } else {
      let query = `SELECT * FROM leads WHERE user_id = ? AND phone_number IS NOT NULL AND phone_number != ''`;
      const params: any[] = [req.userId];
      if (filterStatus && filterStatus !== 'Todos') { query += ' AND status = ?'; params.push(filterStatus); }
      if (filterChannel) { query += ' AND channel = ?'; params.push(filterChannel); }
      leads = db.prepare(query).all(...params) as any[];
    }

    if (leads.length === 0) return res.status(400).json({ error: 'No hay leads con número de teléfono para enviar' });

    let sent = 0, failed = 0, errors: string[] = [];

    for (const lead of leads) {
      try {
        const phone = lead.phone_number.replace(/\D/g, '');
        if (!phone || phone.length < 8) { failed++; continue; }
        await sendWhatsAppMessage(waConfig.phone_number_id, waConfig.access_token, phone, message);
        // Save message in conversation
        db.prepare(`INSERT INTO messages (lead_id, role, content, source) VALUES (?, 'assistant', ?, 'bot')`).run(lead.id, message);
        db.prepare(`UPDATE leads SET updated_at = datetime('now') WHERE id = ?`).run(lead.id);
        sent++;
        await sleep(300); // Rate limiting
      } catch (err: any) {
        failed++;
        if (errors.length < 5) errors.push(`${lead.name}: ${err.message}`);
      }
    }

    res.json({ success: true, sent, failed, total: leads.length, errors });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /api/broadcast/stats — lead counts by status/channel for broadcast targeting
router.get('/stats', (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const byStatus = db.prepare(`SELECT status, COUNT(*) as count FROM leads WHERE user_id = ? AND phone_number IS NOT NULL AND phone_number != '' GROUP BY status`).all(req.userId);
    const byChannel = db.prepare(`SELECT channel, COUNT(*) as count FROM leads WHERE user_id = ? AND phone_number IS NOT NULL AND phone_number != '' GROUP BY channel`).all(req.userId);
    const total = db.prepare(`SELECT COUNT(*) as count FROM leads WHERE user_id = ? AND phone_number IS NOT NULL AND phone_number != ''`).get(req.userId) as any;
    res.json({ byStatus, byChannel, total: total?.count || 0 });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
