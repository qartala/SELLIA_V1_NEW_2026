import { Router } from 'express';
import { getDb } from '../db.js';
const router = Router();
// Helper: get effectiveUserId (same logic as leads.ts)
function getEffectiveUserId(req, db) {
    const uid = req.userId;
    const user = db.prepare('SELECT role, parent_user_id FROM users WHERE id = ?').get(uid);
    if (user?.role === 'member' && user.parent_user_id)
        return user.parent_user_id;
    if (user?.role === 'subadmin') {
        const superadmin = db.prepare("SELECT id FROM users WHERE role = 'superadmin' LIMIT 1").get();
        if (superadmin)
            return superadmin.id;
    }
    return uid;
}
// GET /api/analytics/overview?from=&to=
router.get('/overview', (req, res) => {
    try {
        const db = getDb();
        const effectiveUserId = getEffectiveUserId(req, db);
        const { from, to } = req.query;
        const dateFilter = from && to ? `AND l.created_at >= ? AND l.created_at <= ?` : '';
        const dateParams = from && to ? [from, to + 'T23:59:59'] : [];
        // Total leads, conversions, revenue
        const totals = db.prepare(`
      SELECT
        COUNT(*) as total_leads,
        SUM(CASE WHEN status = 'Cerrado Ganado' THEN 1 ELSE 0 END) as won,
        SUM(CASE WHEN status = 'Cerrado Perdido' THEN 1 ELSE 0 END) as lost,
        SUM(CASE WHEN human_mode = 1 THEN 1 ELSE 0 END) as human_mode_count
      FROM leads l WHERE l.user_id = ? ${dateFilter}
    `).get(effectiveUserId, ...dateParams);
        // Leads by channel
        const byChannel = db.prepare(`
      SELECT channel, COUNT(*) as count,
        SUM(CASE WHEN status = 'Cerrado Ganado' THEN 1 ELSE 0 END) as won
      FROM leads l WHERE l.user_id = ? ${dateFilter}
      GROUP BY channel ORDER BY count DESC
    `).all(effectiveUserId, ...dateParams);
        // Leads by status
        const byStatus = db.prepare(`
      SELECT status, COUNT(*) as count
      FROM leads l WHERE l.user_id = ? ${dateFilter}
      GROUP BY status
    `).all(effectiveUserId, ...dateParams);
        // Leads per day (last 30 days or in range)
        const perDay = db.prepare(`
      SELECT DATE(l.created_at) as day, COUNT(*) as leads,
        SUM(CASE WHEN status = 'Cerrado Ganado' THEN 1 ELSE 0 END) as won
      FROM leads l WHERE l.user_id = ? ${dateFilter}
      GROUP BY DATE(l.created_at) ORDER BY day ASC
    `).all(effectiveUserId, ...dateParams);
        // Agent performance — starts from users so agents with 0 leads still appear
        const agentDateFilter = from && to ? `AND l.created_at >= ? AND l.created_at <= ?` : '';
        const byAgent = db.prepare(`
      SELECT
        u.name as agent_name,
        COUNT(l.id) as total,
        SUM(CASE WHEN l.status = 'Cerrado Ganado' THEN 1 ELSE 0 END) as won,
        SUM(CASE WHEN l.status = 'Cerrado Perdido' THEN 1 ELSE 0 END) as lost,
        AVG(CASE
          WHEN l.last_customer_msg_at IS NOT NULL
          THEN (julianday('now') - julianday(l.last_customer_msg_at)) * 24
          ELSE NULL
        END) as avg_response_hours
      FROM users u
      LEFT JOIN leads l ON l.assigned_to = u.id AND l.user_id = ? ${agentDateFilter}
      WHERE u.parent_user_id = ? AND u.role = 'member'
      GROUP BY u.id
      ORDER BY total DESC
    `).all(effectiveUserId, ...dateParams, effectiveUserId);
        // SLA summary
        const slaSettings = db.prepare('SELECT * FROM sla_settings WHERE user_id = ?').get(effectiveUserId) || { warning_hours: 2, critical_hours: 8 };
        const slaBreached = db.prepare(`
      SELECT COUNT(*) as count FROM leads l
      WHERE l.user_id = ? AND l.last_customer_msg_at IS NOT NULL
        AND l.status NOT IN ('Cerrado Ganado', 'Cerrado Perdido')
        AND (julianday('now') - julianday(l.last_customer_msg_at)) * 24 >= ?
    `).get(effectiveUserId, slaSettings.critical_hours);
        const conversionRate = totals.total_leads > 0
            ? Math.round((totals.won / totals.total_leads) * 100)
            : 0;
        res.json({
            totals: { ...totals, conversion_rate: conversionRate },
            byChannel,
            byStatus,
            perDay,
            byAgent,
            slaBreached: slaBreached?.count || 0,
        });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
export default router;
