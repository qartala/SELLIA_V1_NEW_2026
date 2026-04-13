import { Router } from 'express';
import { getDb } from '../db.js';
import { sendEmail } from '../lib/email.js';
const router = Router();
// GET /api/dashboard/stats?from=ISO&to=ISO
router.get('/stats', (req, res) => {
    try {
        const db = getDb();
        const userId = req.userId;
        const { from, to } = req.query;
        // Build date range filter
        let dc = '';
        const dv = [];
        if (from && to) {
            const f = new Date(from).toISOString().replace('T', ' ').slice(0, 19);
            const t = new Date(to).toISOString().replace('T', ' ').slice(0, 19);
            dc = ' AND created_at >= ? AND created_at <= ?';
            dv.push(f, t);
        }
        // Helpers to run queries with optional date range
        function q(sql) {
            if (dv.length)
                return db.prepare(sql).get(userId, dv[0], dv[1]);
            return db.prepare(sql).get(userId);
        }
        function qa(sql) {
            if (dv.length)
                return db.prepare(sql).all(userId, dv[0], dv[1]);
            return db.prepare(sql).all(userId);
        }
        // Lead stats
        const totalLeads = q(`SELECT COUNT(*) as c FROM leads WHERE user_id = ?${dc}`).c;
        const resolvedByAI = q(`SELECT COUNT(*) as c FROM leads WHERE user_id = ?${dc} AND (human_mode = 0 OR human_mode IS NULL) AND status IN ('Calificado','En Negociación','Cerrado Ganado','Cerrado Perdido')`).c;
        const handedToHuman = q(`SELECT COUNT(*) as c FROM leads WHERE user_id = ?${dc} AND human_mode = 1`).c;
        const wonLeads = q(`SELECT COUNT(*) as c FROM leads WHERE user_id = ?${dc} AND status = 'Cerrado Ganado'`).c;
        const conversionRate = totalLeads > 0 ? ((wonLeads / totalLeads) * 100).toFixed(1) : '0.0';
        const automations = db.prepare('SELECT COUNT(*) as c FROM automations WHERE user_id = ?').get(userId).c;
        // Status counts (filtered by same date range as other stats)
        const statusRows = qa(`SELECT status, COUNT(*) as c FROM leads WHERE user_id = ?${dc} GROUP BY status`);
        const statusCounts = statusRows.reduce((acc, r) => {
            acc[r.status] = r.c;
            return acc;
        }, {});
        // Recent leads (last 5, not date-filtered — always show latest)
        const recentLeads = db.prepare(`
      SELECT l.*, GROUP_CONCAT(lt.tag) as tags_str
      FROM leads l LEFT JOIN lead_tags lt ON l.id = lt.lead_id
      WHERE l.user_id = ?
      GROUP BY l.id
      ORDER BY l.created_at DESC LIMIT 5
    `).all(userId).map((lead) => ({
            ...lead,
            tags: lead.tags_str ? lead.tags_str.split(',') : [],
            humanMode: !!lead.human_mode,
        }));
        // Insights (latest lead, unfiltered)
        const latestInsight = db.prepare(`
      SELECT li.* FROM lead_insights li
      JOIN leads l ON li.lead_id = l.id
      WHERE l.user_id = ?
      ORDER BY l.created_at DESC LIMIT 1
    `).get(userId);
        let insights = {
            demographics: 'Sin datos suficientes aún.',
            interests: ['-', '-'],
            painPoints: ['-', '-'],
            needs: ['-', '-'],
            opportunities: ['-', '-'],
            buyingIntent: 'Media',
            platformParams: { meta: '-', google: '-', linkedin: '-' }
        };
        if (latestInsight) {
            try {
                insights = {
                    demographics: latestInsight.demographics,
                    interests: JSON.parse(latestInsight.interests),
                    painPoints: JSON.parse(latestInsight.pain_points),
                    needs: JSON.parse(latestInsight.needs),
                    opportunities: JSON.parse(latestInsight.opportunities),
                    buyingIntent: latestInsight.buying_intent,
                    platformParams: JSON.parse(latestInsight.platform_params),
                };
            }
            catch { /* keep defaults */ }
        }
        // Chart data: always group by day of week (all leads, no date filter)
        const allLeadsForChart = db.prepare('SELECT created_at, status FROM leads WHERE user_id = ?').all(userId);
        const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
        const grouped = days.map(n => ({ name: n, conv: 0, leads: 0 }));
        allLeadsForChart.forEach((lead) => {
            const raw = lead.created_at || '';
            const normalized = raw.includes(' ') && !raw.includes('T') ? raw.replace(' ', 'T') + 'Z' : raw;
            const idx = new Date(normalized).getDay();
            if (idx >= 0 && idx <= 6) {
                grouped[idx].leads++;
                if (lead.status === 'Cerrado Ganado')
                    grouped[idx].conv++;
            }
        });
        const chartData = [...grouped.slice(1), grouped[0]]; // Mon → Sun
        // Channel distribution
        const channelRows = qa(`SELECT channel, COUNT(*) as c FROM leads WHERE user_id = ?${dc} GROUP BY channel`);
        const channelData = channelRows.length > 0
            ? channelRows.map((r) => ({ name: r.channel, value: r.c }))
            : [{ name: 'Sin datos', value: 1 }];
        // Funnel
        const qualified = (statusCounts['Calificado'] || 0) + (statusCounts['En Negociación'] || 0) + (statusCounts['Cerrado Ganado'] || 0);
        const funnelData = [
            { name: 'Tráfico (Visitas)', value: Math.floor(totalLeads * 3.5) },
            { name: 'Chats Iniciados', value: totalLeads },
            { name: 'Calificados por IA', value: qualified },
            { name: 'Ventas Cerradas', value: statusCounts['Cerrado Ganado'] || 0 },
        ];
        res.json({
            stats: {
                activeChats: totalLeads,
                resolvedByAI,
                handedToHuman,
                conversionRate,
                automations,
                wonLeads,
                totalLeads,
            },
            statusCounts,
            recentLeads,
            insights,
            chartData,
            channelData,
            funnelData,
        });
    }
    catch (error) {
        console.error('Dashboard stats error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// ── Feature 3: Top razones de pérdida ──────────────────────────────────────
router.get('/loss-reasons', (req, res) => {
    try {
        const db = getDb();
        const userId = req.userId;
        const limit = parseInt(req.query.limit || '10', 10);
        const rows = db.prepare(`
      SELECT TRIM(status_reason) as reason, COUNT(*) as count
      FROM leads
      WHERE user_id = ? AND status = 'Cerrado Perdido'
        AND status_reason IS NOT NULL AND TRIM(status_reason) != ''
      GROUP BY TRIM(status_reason)
      ORDER BY count DESC
      LIMIT ?
    `).all(userId, limit);
        const total = rows.reduce((sum, r) => sum + r.count, 0);
        const result = rows.map((r) => ({
            reason: r.reason,
            count: r.count,
            percentage: total > 0 ? Math.round((r.count / total) * 100) : 0,
        }));
        res.json(result);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ── Feature 2: Panel de Objetivos ──────────────────────────────────────────
router.get('/goals', (req, res) => {
    try {
        const db = getDb();
        const userId = req.userId;
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth() + 1;
        const ym = `${year}-${String(month).padStart(2, '0')}`;
        const goals = db.prepare('SELECT * FROM monthly_goals WHERE user_id = ? AND year = ? AND month = ?').all(userId, year, month);
        // Compute current progress per type
        const wonThisMonth = db.prepare(`SELECT COUNT(*) as c FROM leads WHERE user_id = ? AND status='Cerrado Ganado' AND strftime('%Y-%m', COALESCE(updated_at, created_at)) = ?`).get(userId, ym).c;
        const appointmentsThisMonth = db.prepare(`SELECT COUNT(*) as c FROM calendar_events WHERE user_id = ? AND strftime('%Y-%m', start_datetime) = ?`).get(userId, ym).c;
        const leadsThisMonth = db.prepare(`SELECT COUNT(*) as c FROM leads WHERE user_id = ? AND strftime('%Y-%m', created_at) = ?`).get(userId, ym).c;
        const current = { sales: wonThisMonth, appointments: appointmentsThisMonth, leads: leadsThisMonth };
        const defaultGoals = [
            { goal_type: 'sales', label: 'Ventas cerradas', icon: '🏆', target: 0 },
            { goal_type: 'appointments', label: 'Citas agendadas', icon: '📅', target: 0 },
            { goal_type: 'leads', label: 'Leads nuevos', icon: '👤', target: 0 },
        ];
        const result = defaultGoals.map(dg => {
            const saved = goals.find((g) => g.goal_type === dg.goal_type);
            const target = saved?.target ?? dg.target;
            const curr = current[dg.goal_type] ?? 0;
            return {
                goal_type: dg.goal_type,
                label: (saved?.label && saved.label.trim()) ? saved.label : dg.label,
                icon: (saved?.icon && saved.icon.trim()) ? saved.icon : dg.icon,
                target,
                current: curr,
                percentage: target > 0 ? Math.min(100, Math.round((curr / target) * 100)) : 0,
            };
        });
        res.json(result);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
router.post('/goals', (req, res) => {
    try {
        const db = getDb();
        const userId = req.userId;
        const { goal_type, target, label, icon } = req.body;
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth() + 1;
        db.prepare(`
      INSERT INTO monthly_goals (user_id, year, month, goal_type, target, label, icon)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, year, month, goal_type) DO UPDATE SET target = excluded.target, label = excluded.label, icon = excluded.icon
    `).run(userId, year, month, goal_type, target, label || '', icon || '');
        res.json({ success: true });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ── Dashboard custom labels (KPI card names) ───────────────────────────────
router.get('/labels', (req, res) => {
    try {
        const db = getDb();
        const rows = db.prepare('SELECT label_key, custom_name FROM dashboard_labels WHERE user_id = ?').all(req.userId);
        const labels = {};
        for (const r of rows)
            labels[r.label_key] = r.custom_name;
        res.json(labels);
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
router.put('/labels', (req, res) => {
    try {
        const db = getDb();
        const userId = req.userId;
        const { labels } = req.body;
        const stmt = db.prepare(`
      INSERT INTO dashboard_labels (user_id, label_key, custom_name)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id, label_key) DO UPDATE SET custom_name = excluded.custom_name
    `);
        const upsertMany = db.transaction((entries) => {
            for (const [key, name] of entries)
                stmt.run(userId, key, name);
        });
        upsertMany(Object.entries(labels));
        res.json({ success: true });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ── Feature 4: Weekly summary manual trigger ───────────────────────────────
router.post('/weekly-summary/send', async (req, res) => {
    try {
        const db = getDb();
        const userId = req.userId;
        const prefs = db.prepare('SELECT * FROM notification_prefs WHERE user_id = ?').get(userId);
        const toEmail = prefs?.weekly_summary_email?.trim() || prefs?.notify_email?.trim();
        if (!toEmail) {
            res.status(400).json({ error: 'No hay email configurado para el resumen.' });
            return;
        }
        const now = new Date();
        const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
        const totalLeads = db.prepare(`SELECT COUNT(*) as c FROM leads WHERE user_id = ? AND created_at >= ?`).get(userId, weekAgo).c;
        const wonLeads = db.prepare(`SELECT COUNT(*) as c FROM leads WHERE user_id = ? AND status='Cerrado Ganado' AND created_at >= ?`).get(userId, weekAgo).c;
        const lostLeads = db.prepare(`SELECT COUNT(*) as c FROM leads WHERE user_id = ? AND status='Cerrado Perdido' AND created_at >= ?`).get(userId, weekAgo).c;
        const allLeads = db.prepare(`SELECT COUNT(*) as c FROM leads WHERE user_id = ?`).get(userId).c;
        const convRate = allLeads > 0 ? (db.prepare(`SELECT COUNT(*) as c FROM leads WHERE user_id = ? AND status='Cerrado Ganado'`).get(userId).c / allLeads * 100).toFixed(1) : '0.0';
        const inNeg = db.prepare(`SELECT COUNT(*) as c FROM leads WHERE user_id = ? AND status='En Negociación'`).get(userId).c;
        const appointments = db.prepare(`SELECT COUNT(*) as c FROM calendar_events WHERE user_id = ? AND strftime('%Y-%m', start_datetime) = ?`).get(userId, ym).c;
        const topLossRows = db.prepare(`SELECT TRIM(status_reason) as r, COUNT(*) as c FROM leads WHERE user_id=? AND status='Cerrado Perdido' AND status_reason IS NOT NULL GROUP BY TRIM(status_reason) ORDER BY c DESC LIMIT 3`).all(userId);
        const topLoss = topLossRows.map((r) => r.r).join(', ') || 'Sin datos aún';
        const user = db.prepare('SELECT name, company FROM users WHERE id = ?').get(userId);
        const html = weeklySummaryEmailHtml({
            name: user?.name || 'Equipo',
            company: user?.company || 'Tu Empresa',
            totalLeads, wonLeads, lostLeads, convRate, inNeg, appointments, topLoss,
            weekStart: new Date(weekAgo).toLocaleDateString('es-CL', { day: 'numeric', month: 'long' }),
            weekEnd: now.toLocaleDateString('es-CL', { day: 'numeric', month: 'long' }),
        });
        await sendEmail(toEmail, `📊 Resumen semanal de Sellia — ${user?.company || 'Tu Empresa'}`, html, userId);
        res.json({ success: true });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// ── Dormant leads (Feature 1) ──────────────────────────────────────────────
router.get('/dormant-settings', (req, res) => {
    try {
        const db = getDb();
        const row = db.prepare('SELECT * FROM dormant_alert_settings WHERE user_id = ?').get(req.userId);
        res.json({ inactive_days: row?.inactive_days ?? 3, enabled: row?.enabled !== 0 });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
router.put('/dormant-settings', (req, res) => {
    try {
        const db = getDb();
        const { inactive_days, enabled } = req.body;
        db.prepare(`
      INSERT INTO dormant_alert_settings (user_id, inactive_days, enabled)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET inactive_days=excluded.inactive_days, enabled=excluded.enabled
    `).run(req.userId, inactive_days ?? 3, enabled ? 1 : 0);
        res.json({ success: true });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
router.get('/dormant-leads', (req, res) => {
    try {
        const db = getDb();
        const userId = req.userId;
        // Use auto-message config days (this endpoint feeds the DormantAutomation page)
        const autoMsgCfg = db.prepare('SELECT * FROM dormant_auto_message WHERE user_id = ?').get(userId);
        const days = autoMsgCfg?.inactive_days ?? 3;
        const rows = db.prepare(`
      SELECT id, name, company, status, score, status_reason, phone_number,
        CAST((julianday('now') - julianday(COALESCE(last_activity_at, updated_at, created_at))) AS INTEGER) as days_inactive
      FROM leads
      WHERE user_id = ?
        AND status NOT IN ('Cerrado Ganado', 'Cerrado Perdido')
        AND CAST((julianday('now') - julianday(COALESCE(last_activity_at, updated_at, created_at))) AS INTEGER) >= ?
      ORDER BY days_inactive DESC
      LIMIT 20
    `).all(userId, days);
        res.json(rows);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// ── Dormant auto-message automation ───────────────────────────────────────
router.get('/dormant-auto-message', (req, res) => {
    try {
        const db = getDb();
        const row = db.prepare('SELECT * FROM dormant_auto_message WHERE user_id = ?').get(req.userId);
        res.json({
            enabled: row?.enabled === 1,
            inactive_days: row?.inactive_days ?? 3,
            message_template: row?.message_template ?? 'Hola {nombre}, notamos que hace un tiempo que no hablamos. ¿Podemos ayudarte con algo? Estamos aquí para lo que necesites. 😊',
            send_via: row?.send_via ?? 'whatsapp',
        });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
router.put('/dormant-auto-message', (req, res) => {
    try {
        const db = getDb();
        const { enabled, inactive_days, message_template, send_via } = req.body;
        db.prepare(`
      INSERT INTO dormant_auto_message (user_id, enabled, inactive_days, message_template, send_via)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        enabled=excluded.enabled, inactive_days=excluded.inactive_days,
        message_template=excluded.message_template, send_via=excluded.send_via
    `).run(req.userId, enabled ? 1 : 0, inactive_days ?? 3, message_template ?? '', send_via ?? 'whatsapp');
        res.json({ success: true });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// ── Booking reminder settings ──────────────────────────────────────────────
router.get('/booking-reminder-settings', (req, res) => {
    try {
        const db = getDb();
        const row = db.prepare('SELECT * FROM booking_reminder_settings WHERE user_id = ?').get(req.userId);
        res.json({
            enabled: row?.enabled !== 0,
            send_24h: row?.send_24h !== 0,
            send_2h: row?.send_2h !== 0,
            message_24h: row?.message_24h ?? '',
            message_2h: row?.message_2h ?? '',
        });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
router.put('/booking-reminder-settings', (req, res) => {
    try {
        const db = getDb();
        const { enabled, send_24h, send_2h, message_24h, message_2h } = req.body;
        db.prepare(`
      INSERT INTO booking_reminder_settings (user_id, enabled, send_24h, send_2h, message_24h, message_2h)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        enabled=excluded.enabled, send_24h=excluded.send_24h, send_2h=excluded.send_2h,
        message_24h=excluded.message_24h, message_2h=excluded.message_2h
    `).run(req.userId, enabled ? 1 : 0, send_24h ? 1 : 0, send_2h ? 1 : 0, message_24h ?? '', message_2h ?? '');
        res.json({ success: true });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// ── Upcoming bookings (for preview in UI) ─────────────────────────────────
router.get('/upcoming-bookings', (req, res) => {
    try {
        const db = getDb();
        const in48h = new Date(Date.now() + 48 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19);
        const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
        const rows = db.prepare(`
      SELECT ce.id, ce.title, ce.start_datetime, ce.end_datetime,
             l.name AS lead_name, l.phone_number AS lead_phone
      FROM calendar_events ce
      JOIN leads l ON l.id = ce.lead_id
      WHERE ce.user_id = ? AND ce.lead_id IS NOT NULL
        AND ce.start_datetime >= ? AND ce.start_datetime <= ?
      ORDER BY ce.start_datetime ASC
      LIMIT 20
    `).all(req.userId, now, in48h);
        res.json(rows);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// ── Weekly summary HTML template ───────────────────────────────────────────
function weeklySummaryEmailHtml(d) {
    return `<!DOCTYPE html><html><head><meta charset="UTF-8">
  <style>
    body{font-family:'Segoe UI',Arial,sans-serif;background:#f1f5f9;margin:0;padding:20px}
    .card{background:#fff;border-radius:16px;padding:32px;max-width:560px;margin:0 auto;box-shadow:0 4px 24px rgba(0,0,0,.08)}
    .header{text-align:center;margin-bottom:24px}
    .logo{font-size:28px;font-weight:800;color:#6366f1;letter-spacing:-1px}
    .subtitle{color:#64748b;font-size:13px;margin-top:4px}
    .grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin:20px 0}
    .stat{background:#f8fafc;border-radius:12px;padding:16px;text-align:center;border:1px solid #e2e8f0}
    .stat-val{font-size:28px;font-weight:800;color:#1e293b}
    .stat-val.green{color:#10b981}.stat-val.red{color:#ef4444}.stat-val.amber{color:#f59e0b}.stat-val.indigo{color:#6366f1}
    .stat-lbl{font-size:11px;color:#64748b;margin-top:4px;font-weight:500}
    .section{margin:20px 0;padding:16px;background:#f8fafc;border-radius:12px;border:1px solid #e2e8f0}
    .section-title{font-size:12px;font-weight:700;color:#6366f1;text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px}
    .section p{margin:0;font-size:13px;color:#374151}
    .footer{text-align:center;margin-top:24px;font-size:11px;color:#94a3b8}
    .btn{display:inline-block;background:#6366f1;color:#fff;padding:12px 28px;border-radius:10px;text-decoration:none;font-weight:600;font-size:14px;margin:16px 0}
  </style></head><body>
  <div class="card">
    <div class="header">
      <div class="logo">📊 Sellia</div>
      <div class="subtitle">Resumen semanal · ${d.weekStart} – ${d.weekEnd}</div>
    </div>
    <p style="color:#374151;font-size:14px">Hola <strong>${d.name}</strong>, aquí está el resumen de actividad de <strong>${d.company}</strong> esta semana:</p>
    <div class="grid">
      <div class="stat"><div class="stat-val indigo">${d.totalLeads}</div><div class="stat-lbl">Leads nuevos</div></div>
      <div class="stat"><div class="stat-val green">${d.wonLeads}</div><div class="stat-lbl">Ventas cerradas</div></div>
      <div class="stat"><div class="stat-val amber">${d.appointments}</div><div class="stat-lbl">Citas este mes</div></div>
    </div>
    <div class="grid" style="grid-template-columns:1fr 1fr">
      <div class="stat"><div class="stat-val indigo">${d.convRate}%</div><div class="stat-lbl">Tasa de conversión</div></div>
      <div class="stat"><div class="stat-val amber">${d.inNeg}</div><div class="stat-lbl">En negociación</div></div>
    </div>
    ${d.topLoss !== 'Sin datos aún' ? `<div class="section"><div class="section-title">⚠️ Principales razones de pérdida</div><p>${d.topLoss}</p></div>` : ''}
    <div style="text-align:center"><a href="#" class="btn">Ver panel completo →</a></div>
    <div class="footer">Este resumen fue enviado automáticamente por Sellia CRM · Puedes desactivarlo en Configuración → Notificaciones</div>
  </div></body></html>`;
}
export default router;
