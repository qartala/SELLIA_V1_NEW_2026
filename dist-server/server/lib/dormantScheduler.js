import { getDb } from '../db.js';
async function sendWhatsAppMessage(phoneNumberId, accessToken, to, message) {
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
}
async function checkDormantLeads() {
    try {
        const db = getDb();
        const settings = db.prepare(`
      SELECT das.user_id, das.inactive_days
      FROM dormant_alert_settings das
      WHERE das.enabled = 1
    `).all();
        for (const s of settings) {
            try {
                const dormant = db.prepare(`
          SELECT id, name, status, phone_number,
            CAST((julianday('now') - julianday(COALESCE(last_activity_at, updated_at, created_at))) AS INTEGER) as days_inactive
          FROM leads
          WHERE user_id = ?
            AND status NOT IN ('Cerrado Ganado', 'Cerrado Perdido')
            AND CAST((julianday('now') - julianday(COALESCE(last_activity_at, updated_at, created_at))) AS INTEGER) >= ?
        `).all(s.user_id, s.inactive_days);
                for (const lead of dormant) {
                    const recent = db.prepare(`
            SELECT id FROM notifications
            WHERE user_id = ? AND title LIKE ? AND created_at >= datetime('now', '-1 day')
          `).get(s.user_id, `%${lead.name}%`);
                    if (recent)
                        continue;
                    db.prepare(`
            INSERT INTO notifications (user_id, type, title, message)
            VALUES (?, 'alert', ?, ?)
          `).run(s.user_id, `⏰ Lead dormido: ${lead.name}`, `${lead.name} lleva ${lead.days_inactive} día${lead.days_inactive !== 1 ? 's' : ''} sin actividad. Estado: ${lead.status}.`);
                }
            }
            catch (err) {
                console.error(`[Dormant] Error for user ${s.user_id}:`, err.message);
            }
        }
    }
    catch (err) {
        console.error('[Dormant] Scheduler error:', err.message);
    }
}
async function runAutoMessages() {
    try {
        const db = getDb();
        const configs = db.prepare(`
      SELECT * FROM dormant_auto_message WHERE enabled = 1
    `).all();
        for (const cfg of configs) {
            try {
                const dormant = db.prepare(`
          SELECT id, name, phone_number, status,
            CAST((julianday('now') - julianday(COALESCE(last_activity_at, updated_at, created_at))) AS INTEGER) as days_inactive
          FROM leads
          WHERE user_id = ?
            AND status NOT IN ('Cerrado Ganado', 'Cerrado Perdido')
            AND CAST((julianday('now') - julianday(COALESCE(last_activity_at, updated_at, created_at))) AS INTEGER) >= ?
        `).all(cfg.user_id, cfg.inactive_days);
                for (const lead of dormant) {
                    // Skip if already sent in last 24h
                    const alreadySent = db.prepare(`
            SELECT id FROM dormant_messages_sent
            WHERE user_id = ? AND lead_id = ? AND sent_at >= datetime('now', '-1 day')
          `).get(cfg.user_id, lead.id);
                    if (alreadySent)
                        continue;
                    const msg = (cfg.message_template || '').replace(/\{nombre\}/gi, lead.name);
                    if (cfg.send_via === 'whatsapp' && lead.phone_number) {
                        try {
                            const waCfg = db.prepare('SELECT * FROM whatsapp_configs WHERE user_id = ? AND enabled = 1').get(cfg.user_id);
                            if (waCfg) {
                                await sendWhatsAppMessage(waCfg.phone_number_id, waCfg.access_token, lead.phone_number, msg);
                                // Save the message to DB
                                db.prepare(`INSERT INTO messages (lead_id, role, content, source) VALUES (?, 'assistant', ?, 'bot')`).run(lead.id, msg);
                                db.prepare(`UPDATE leads SET last_activity_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`).run(lead.id);
                            }
                        }
                        catch (waErr) {
                            console.error(`[DormantAutoMsg] WhatsApp error lead ${lead.id}:`, waErr.message);
                        }
                    }
                    // Always create a notification as confirmation
                    db.prepare(`
            INSERT INTO notifications (user_id, type, title, message)
            VALUES (?, 'message', ?, ?)
          `).run(cfg.user_id, `📤 Mensaje automático enviado a ${lead.name}`, `Se envió un mensaje de reactivación a ${lead.name} (${lead.days_inactive} días sin actividad).`);
                    // Record the send to avoid duplicates
                    db.prepare(`INSERT INTO dormant_messages_sent (user_id, lead_id) VALUES (?, ?)`).run(cfg.user_id, lead.id);
                }
            }
            catch (err) {
                console.error(`[DormantAutoMsg] Error for user ${cfg.user_id}:`, err.message);
            }
        }
    }
    catch (err) {
        console.error('[DormantAutoMsg] Scheduler error:', err.message);
    }
}
async function sendAppointmentReminders() {
    try {
        const db = getDb();
        // Find all calendar events starting tomorrow (within a 24-48h window)
        const tomorrowStart = new Date(Date.now() + 20 * 60 * 60 * 1000).toISOString(); // 20h from now
        const tomorrowEnd = new Date(Date.now() + 32 * 60 * 60 * 1000).toISOString(); // 32h from now
        const events = db.prepare(`
      SELECT ce.id, ce.user_id, ce.title, ce.start_datetime, ce.lead_id,
             l.name as lead_name, l.phone_number as lead_phone
      FROM calendar_events ce
      LEFT JOIN leads l ON l.id = ce.lead_id
      WHERE ce.start_datetime >= ? AND ce.start_datetime <= ?
        AND ce.lead_id IS NOT NULL
        AND l.phone_number IS NOT NULL
        AND l.phone_number != ''
    `).all(tomorrowStart, tomorrowEnd);
        for (const ev of events) {
            try {
                // Skip if reminder already sent for this event
                const alreadySent = db.prepare('SELECT event_id FROM appointment_reminders_sent WHERE event_id = ?').get(ev.id);
                if (alreadySent)
                    continue;
                const waCfg = db.prepare('SELECT * FROM whatsapp_configs WHERE user_id = ? AND enabled = 1').get(ev.user_id);
                if (!waCfg)
                    continue;
                const eventDate = new Date(ev.start_datetime);
                const dateStr = eventDate.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
                const timeStr = eventDate.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
                const reminderMsg = `Hola ${ev.lead_name} 👋\n\nTe recordamos que mañana tienes una cita programada:\n\n📅 ${dateStr}\n⏰ ${timeStr}\n📌 ${ev.title}\n\nSi necesitas reagendar, escríbenos aquí mismo. ¡Nos vemos pronto! 😊`;
                await sendWhatsAppMessage(waCfg.phone_number_id, waCfg.access_token, ev.lead_phone, reminderMsg);
                // Save the reminder message in conversation history
                db.prepare(`INSERT INTO messages (lead_id, role, content, source) VALUES (?, 'assistant', ?, 'bot')`).run(ev.lead_id, reminderMsg);
                // Mark reminder as sent
                db.prepare('INSERT OR IGNORE INTO appointment_reminders_sent (event_id) VALUES (?)').run(ev.id);
                // Notify admin
                db.prepare(`INSERT INTO notifications (user_id, type, title, message) VALUES (?, 'message', ?, ?)`).run(ev.user_id, `📅 Recordatorio enviado a ${ev.lead_name}`, `Se envió recordatorio de cita para mañana a ${ev.lead_name} (${ev.lead_phone}).`);
                console.log(`[AppointmentReminder] Sent reminder to ${ev.lead_name} (${ev.lead_phone}) for event ${ev.id}`);
            }
            catch (err) {
                console.error(`[AppointmentReminder] Error for event ${ev.id}:`, err.message);
            }
        }
    }
    catch (err) {
        console.error('[AppointmentReminder] Scheduler error:', err.message);
    }
}
export function startDormantScheduler() {
    // Notification alerts every 2 hours
    setInterval(checkDormantLeads, 2 * 60 * 60 * 1000);
    // Auto-message sending every 6 hours
    setInterval(runAutoMessages, 6 * 60 * 60 * 1000);
    // Appointment reminders every 4 hours (checks for events in next 20-32h window)
    setInterval(sendAppointmentReminders, 4 * 60 * 60 * 1000);
    // Run all once after 1 minute on startup
    setTimeout(() => { checkDormantLeads(); runAutoMessages(); sendAppointmentReminders(); }, 60 * 1000);
    console.log('[Dormant] Scheduler started (dormant alerts + auto-messages + appointment reminders)');
}
