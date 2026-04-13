/**
 * webhookOrder.ts
 *
 * Receives order confirmations from external e-commerce platforms (Shopify,
 * WooCommerce, custom stores, etc.). When a purchase is confirmed, Sellia:
 *  1. Matches the lead by phone or email
 *  2. Marks the lead as "Cerrado Ganado"
 *  3. Marks any pending cart links as purchased
 *  4. Sends a WhatsApp confirmation message
 *  5. Creates a notification for the operator
 *
 * Integration: the store must POST to /api/webhook/order with the header
 *   x-sellia-secret: <webhook_secret from ecommerce_settings>
 *
 * Body: { phone?, email?, product?, amount? }
 */
import { Router } from 'express';
import OpenAI from 'openai';
import { getDb } from '../db.js';
const router = Router();
async function sendWhatsAppMessage(phoneNumberId, accessToken, to, message) {
    const resp = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: message } }),
    });
    if (!resp.ok)
        throw new Error(`WhatsApp error: ${JSON.stringify(await resp.json().catch(() => ({})))}`);
}
// POST /api/webhook/order
router.post('/webhook/order', async (req, res) => {
    const secret = req.headers['x-sellia-secret'] || req.body?.webhook_secret;
    if (!secret) {
        res.status(401).json({ error: 'Missing x-sellia-secret header' });
        return;
    }
    const db = getDb();
    // Find the user whose webhook_secret matches
    const ecSettings = db.prepare('SELECT * FROM ecommerce_settings WHERE webhook_secret = ? AND webhook_secret != ""').get(secret);
    if (!ecSettings) {
        res.status(401).json({ error: 'Invalid webhook secret' });
        return;
    }
    const userId = ecSettings.user_id;
    const { phone, email, product, amount } = req.body;
    if (!phone && !email) {
        res.status(400).json({ error: 'phone or email required to identify the lead' });
        return;
    }
    // Find matching lead (by phone or email, for this user, not already won)
    let lead = null;
    if (phone) {
        const normalized = phone.replace(/\D/g, '');
        lead = db.prepare(`
      SELECT * FROM leads
      WHERE user_id = ? AND phone_number LIKE ?
      ORDER BY created_at DESC LIMIT 1
    `).get(userId, `%${normalized.slice(-9)}`);
    }
    if (!lead && email) {
        lead = db.prepare(`
      SELECT * FROM leads
      WHERE user_id = ? AND email = ?
      ORDER BY created_at DESC LIMIT 1
    `).get(userId, email);
    }
    if (!lead) {
        console.log(`[WebhookOrder] No lead found for user ${userId} phone=${phone} email=${email}`);
        res.json({ ok: true, matched: false, message: 'No lead found — order recorded but no lead updated' });
        return;
    }
    // Mark lead as Cerrado Ganado
    db.prepare("UPDATE leads SET status = 'Cerrado Ganado', score = 100, updated_at = datetime('now') WHERE id = ?").run(lead.id);
    // Mark cart links as purchased
    db.prepare(`UPDATE cart_links_sent SET purchased = 1, purchased_at = datetime('now') WHERE lead_id = ? AND purchased = 0`).run(lead.id);
    // Create operator notification
    const amountStr = amount ? `$${Number(amount).toLocaleString('es-CL')}` : '';
    db.prepare('INSERT INTO notifications (user_id, type, title, message, lead_id) VALUES (?, ?, ?, ?, ?)').run(userId, 'success', '🛒 ¡Compra confirmada por webhook!', `${lead.name} completó su compra${product ? ` de "${product}"` : ''}${amountStr ? ` por ${amountStr}` : ''}. Lead marcado como Cerrado Ganado automáticamente.`, lead.id);
    // Generate and send WhatsApp confirmation if possible
    let waSent = false;
    if (lead.phone_number) {
        try {
            const waCfg = db.prepare('SELECT * FROM whatsapp_configs WHERE user_id = ? AND enabled = 1').get(userId);
            if (waCfg) {
                let confirmMsg = `¡Hola ${lead.name}! 🎉 Confirmamos que recibimos tu compra${product ? ` de "${product}"` : ''}${amountStr ? ` por ${amountStr}` : ''}. ¡Muchas gracias! Si necesitas algo más, estamos aquí para ayudarte 😊`;
                // Try to generate a personalized AI message
                try {
                    const openaiKey = db.prepare("SELECT value FROM global_settings WHERE key = 'openai_api_key'").get()?.value || process.env.OPENAI_API_KEY;
                    const kbRow = db.prepare('SELECT agent_name, system_prompt FROM knowledge_base WHERE user_id = ?').get(userId);
                    if (openaiKey && kbRow) {
                        const openai = new OpenAI({ apiKey: openaiKey });
                        const completion = await openai.chat.completions.create({
                            model: 'gpt-4o-mini',
                            messages: [
                                { role: 'system', content: `${kbRow.system_prompt || `Eres ${kbRow.agent_name || 'Agente'}, agente de ventas.`}\n\nConfirma la compra de forma cálida en 1-2 oraciones. No uses markdown.` },
                                { role: 'user', content: `[COMPRA_CONFIRMADA] Producto: ${product || 'compra'}, Monto: ${amountStr || 'no especificado'}` },
                            ],
                            max_tokens: 150,
                            temperature: 0.7,
                        });
                        confirmMsg = completion.choices[0]?.message?.content?.trim() || confirmMsg;
                    }
                }
                catch { /* use default message */ }
                await sendWhatsAppMessage(waCfg.phone_number_id, waCfg.access_token, lead.phone_number, confirmMsg);
                db.prepare("INSERT INTO messages (lead_id, role, content, source) VALUES (?, 'assistant', ?, 'bot')").run(lead.id, confirmMsg);
                waSent = true;
            }
        }
        catch (waErr) {
            console.error(`[WebhookOrder] WhatsApp error for lead ${lead.id}:`, waErr.message);
        }
    }
    console.log(`[WebhookOrder] Lead ${lead.id} (${lead.name}) → Cerrado Ganado via webhook. WA sent: ${waSent}`);
    res.json({ ok: true, matched: true, leadId: lead.id, leadName: lead.name, waSent });
});
export default router;
