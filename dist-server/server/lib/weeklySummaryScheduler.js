import { getDb } from '../db.js';
import { sendEmail } from './email.js';
function getISOWeek(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const week = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}
function weeklySummaryEmailHtml(d) {
    return `<!DOCTYPE html><html><head><meta charset="UTF-8">
  <style>
    body{font-family:'Segoe UI',Arial,sans-serif;background:#f1f5f9;margin:0;padding:20px}
    .card{background:#fff;border-radius:16px;padding:32px;max-width:560px;margin:0 auto;box-shadow:0 4px 24px rgba(0,0,0,.08)}
    .logo{text-align:center;font-size:26px;font-weight:800;color:#6366f1;margin-bottom:4px}
    .subtitle{text-align:center;color:#64748b;font-size:13px;margin-bottom:20px}
    .grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin:16px 0}
    .grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:8px 0}
    .stat{background:#f8fafc;border-radius:12px;padding:16px;text-align:center;border:1px solid #e2e8f0}
    .stat-val{font-size:28px;font-weight:800;color:#1e293b}
    .g{color:#10b981}.r{color:#ef4444}.a{color:#f59e0b}.i{color:#6366f1}
    .stat-lbl{font-size:11px;color:#64748b;margin-top:4px;font-weight:600;text-transform:uppercase;letter-spacing:.3px}
    .box{margin:16px 0;padding:14px 16px;background:#fef3c7;border-radius:12px;border:1px solid #fde68a}
    .box-title{font-size:11px;font-weight:700;color:#92400e;text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px}
    .box p{margin:0;font-size:13px;color:#78350f}
    .footer{text-align:center;margin-top:24px;font-size:11px;color:#94a3b8}
  </style></head><body>
  <div class="card">
    <div class="logo">📊 Sellia</div>
    <div class="subtitle">Resumen semanal · ${d.weekStart} – ${d.weekEnd}</div>
    <p style="color:#374151;font-size:14px;margin-bottom:16px">Hola <strong>${d.name}</strong>, aquí está el resumen de <strong>${d.company}</strong>:</p>
    <div class="grid">
      <div class="stat"><div class="stat-val i">${d.totalLeads}</div><div class="stat-lbl">Leads nuevos</div></div>
      <div class="stat"><div class="stat-val g">${d.wonLeads}</div><div class="stat-lbl">Ventas</div></div>
      <div class="stat"><div class="stat-val a">${d.appointments}</div><div class="stat-lbl">Citas</div></div>
    </div>
    <div class="grid2">
      <div class="stat"><div class="stat-val i">${d.convRate}%</div><div class="stat-lbl">Conversión</div></div>
      <div class="stat"><div class="stat-val a">${d.inNeg}</div><div class="stat-lbl">En negociación</div></div>
    </div>
    ${d.topLoss && d.topLoss !== 'Sin datos aún' ? `<div class="box"><div class="box-title">⚠️ Razones de pérdida más frecuentes</div><p>${d.topLoss}</p></div>` : ''}
    <div class="footer">Enviado automáticamente por Sellia CRM · Desactívalo en Configuración → Notificaciones</div>
  </div></body></html>`;
}
async function sendWeeklySummaries() {
    try {
        const db = getDb();
        const now = new Date();
        const yearWeek = getISOWeek(now);
        // Get all users with weekly_summary enabled and a destination email
        const users = db.prepare(`
      SELECT u.id, u.name, u.company, u.timezone,
        np.weekly_summary_email, np.notify_email
      FROM users u
      JOIN notification_prefs np ON np.user_id = u.id
      WHERE u.role NOT IN ('superadmin')
        AND COALESCE(np.weekly_summary, 1) = 1
        AND (np.weekly_summary_email != '' OR np.notify_email != '')
    `).all();
        for (const user of users) {
            try {
                // Check if we already sent this week
                const already = db.prepare('SELECT id FROM weekly_summary_log WHERE user_id = ? AND year_week = ?').get(user.id, yearWeek);
                if (already)
                    continue;
                // Check if it's Monday 8-10am in the user's timezone
                const tz = user.timezone || 'America/Santiago';
                const localDate = new Date(now.toLocaleString('en-US', { timeZone: tz }));
                const weekday = localDate.getDay(); // 0=Sun, 1=Mon
                const hour = localDate.getHours();
                if (weekday !== 1 || hour < 8 || hour > 10)
                    continue;
                const toEmail = (user.weekly_summary_email?.trim() || user.notify_email?.trim());
                if (!toEmail)
                    continue;
                const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
                const totalLeads = db.prepare(`SELECT COUNT(*) as c FROM leads WHERE user_id = ? AND created_at >= ?`).get(user.id, weekAgo).c;
                const wonLeads = db.prepare(`SELECT COUNT(*) as c FROM leads WHERE user_id = ? AND status='Cerrado Ganado' AND created_at >= ?`).get(user.id, weekAgo).c;
                const lostLeads = db.prepare(`SELECT COUNT(*) as c FROM leads WHERE user_id = ? AND status='Cerrado Perdido' AND created_at >= ?`).get(user.id, weekAgo).c;
                const allLeads = db.prepare(`SELECT COUNT(*) as c FROM leads WHERE user_id = ?`).get(user.id).c;
                const wonAll = db.prepare(`SELECT COUNT(*) as c FROM leads WHERE user_id = ? AND status='Cerrado Ganado'`).get(user.id).c;
                const convRate = allLeads > 0 ? ((wonAll / allLeads) * 100).toFixed(1) : '0.0';
                const inNeg = db.prepare(`SELECT COUNT(*) as c FROM leads WHERE user_id = ? AND status='En Negociación'`).get(user.id).c;
                const appointments = db.prepare(`SELECT COUNT(*) as c FROM calendar_events WHERE user_id = ? AND strftime('%Y-%m', start_datetime) = ?`).get(user.id, ym).c;
                const topLossRows = db.prepare(`SELECT TRIM(status_reason) as r, COUNT(*) as c FROM leads WHERE user_id=? AND status='Cerrado Perdido' AND status_reason IS NOT NULL GROUP BY TRIM(status_reason) ORDER BY c DESC LIMIT 3`).all(user.id);
                const topLoss = topLossRows.map((r) => r.r).join(', ') || 'Sin datos aún';
                const weekStartDate = new Date(weekAgo);
                const html = weeklySummaryEmailHtml({
                    name: user.name || 'Equipo',
                    company: user.company || 'Tu Empresa',
                    totalLeads, wonLeads, lostLeads, convRate, inNeg, appointments, topLoss,
                    weekStart: weekStartDate.toLocaleDateString('es-CL', { day: 'numeric', month: 'long' }),
                    weekEnd: now.toLocaleDateString('es-CL', { day: 'numeric', month: 'long' }),
                });
                await sendEmail(toEmail, `📊 Resumen semanal — ${user.company || 'Sellia'}`, html, user.id);
                db.prepare('INSERT OR IGNORE INTO weekly_summary_log (user_id, year_week) VALUES (?, ?)').run(user.id, yearWeek);
                console.log(`[WeeklySummary] Sent to user ${user.id} (${toEmail})`);
            }
            catch (err) {
                console.error(`[WeeklySummary] Error for user ${user.id}:`, err.message);
            }
        }
    }
    catch (err) {
        console.error('[WeeklySummary] Scheduler error:', err.message);
    }
}
export function startWeeklySummaryScheduler() {
    // Check every 30 minutes
    setInterval(sendWeeklySummaries, 30 * 60 * 1000);
    console.log('[WeeklySummary] Scheduler started');
}
