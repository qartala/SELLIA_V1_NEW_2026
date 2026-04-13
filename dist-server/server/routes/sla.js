import { Router } from 'express';
import { getDb } from '../db.js';
const router = Router();
// GET /api/sla/settings
router.get('/settings', (req, res) => {
    try {
        const db = getDb();
        const settings = db.prepare('SELECT * FROM sla_settings WHERE user_id = ?').get(req.userId);
        res.json(settings || { user_id: req.userId, enabled: 1, warning_hours: 2, critical_hours: 8 });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// PUT /api/sla/settings
router.put('/settings', (req, res) => {
    try {
        const db = getDb();
        const { enabled, warning_hours, critical_hours } = req.body;
        db.prepare('INSERT INTO sla_settings (user_id, enabled, warning_hours, critical_hours) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET enabled = excluded.enabled, warning_hours = excluded.warning_hours, critical_hours = excluded.critical_hours').run(req.userId, enabled ? 1 : 0, warning_hours ?? 2, critical_hours ?? 8);
        res.json({ success: true });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// GET /api/sla/status — get SLA status for all leads
router.get('/status', (req, res) => {
    try {
        const db = getDb();
        const settings = db.prepare('SELECT * FROM sla_settings WHERE user_id = ?').get(req.userId) || { enabled: 1, warning_hours: 2, critical_hours: 8 };
        if (!settings.enabled)
            return res.json([]);
        const leads = db.prepare(`
      SELECT id, name, last_customer_msg_at, status, human_mode
      FROM leads
      WHERE user_id = ? AND status NOT IN ('Cerrado Ganado', 'Cerrado Perdido') AND last_customer_msg_at IS NOT NULL
    `).all(req.userId);
        const now = Date.now();
        const warnMs = settings.warning_hours * 3600000;
        const critMs = settings.critical_hours * 3600000;
        const statuses = leads.map(lead => {
            const msgAt = new Date(lead.last_customer_msg_at + 'Z').getTime();
            const elapsed = now - msgAt;
            let sla = 'ok';
            if (elapsed >= critMs)
                sla = 'critical';
            else if (elapsed >= warnMs)
                sla = 'warning';
            return { leadId: lead.id, sla, elapsedMs: elapsed };
        });
        res.json(statuses);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
export default router;
