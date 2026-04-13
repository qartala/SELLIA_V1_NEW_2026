/**
 * bookingReminderScheduler.ts
 *
 * Sends WhatsApp reminders to leads before their reservation/appointment.
 *
 * Timing:
 *  - 24 hours before  → "Mañana es tu reserva"
 *  -  2 hours before  → "En 2 horas te esperamos"
 *
 * Each reminder is tracked per (event_id, reminder_type) to avoid duplicates.
 * The AI generates the message using the user's agent persona and KB context.
 */
import OpenAI from 'openai';
import { getDb } from '../db.js';
// ─── AI client ────────────────────────────────────────────────────────────────
function getOpenAI() {
    const db = getDb();
    const row = db.prepare("SELECT value FROM global_settings WHERE key = 'openai_api_key'").get();
    const key = row?.value || process.env.OPENAI_API_KEY;
    if (!key)
        throw new Error('No hay clave de OpenAI configurada.');
    return new OpenAI({ apiKey: key });
}
// ─── WhatsApp sender ──────────────────────────────────────────────────────────
async function sendWhatsAppMessage(phoneNumberId, accessToken, to, message) {
    const resp = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: message } }),
    });
    if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(`WhatsApp API error: ${JSON.stringify(err)}`);
    }
}
// ─── AI message generation ────────────────────────────────────────────────────
async function generateReminderMessage(reminderType, leadName, eventTitle, eventDate, // formatted datetime string
agentPersona) {
    try {
        const openai = getOpenAI();
        const timingDesc = reminderType === '24h'
            ? 'mañana (en aproximadamente 24 horas)'
            : 'en aproximadamente 2 horas';
        const systemPrompt = `${agentPersona || 'Eres un asistente de ventas que atiende por WhatsApp. Habla de forma natural y cercana, como una persona real.'}

REGLAS PARA EL RECORDATORIO:
- Escribe SOLO el mensaje de WhatsApp, sin explicaciones ni etiquetas.
- Sé breve y natural: máximo 3-4 líneas.
- No uses frases robóticas ni de call center.
- Incluye el nombre del cliente, el detalle del evento y la hora si está disponible.
- Puedes usar 1 o 2 emojis relevantes, con moderación.
- No preguntes si necesitan algo más al final.`;
        const userPrompt = `Redacta un mensaje de recordatorio de reserva/cita para WhatsApp con estos datos:

- Nombre del cliente: ${leadName}
- Reserva/evento: ${eventTitle}
- Cuándo es: ${timingDesc} (${eventDate})
- Tipo de recordatorio: ${reminderType === '24h' ? 'aviso del día anterior' : 'aviso de último momento (2 horas antes)'}

Escribe SOLO el mensaje, listo para enviar.`;
        const response = await openai.chat.completions.create({
            model: 'gpt-4o-mini',
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt },
            ],
            temperature: 0.4,
            max_tokens: 300,
        });
        return response.choices[0]?.message?.content?.trim() || null;
    }
    catch (err) {
        console.warn(`[BookingReminder] AI generation failed:`, err.message);
        return null;
    }
}
// ─── Fallback static templates ────────────────────────────────────────────────
function fallbackMessage(reminderType, leadName, eventTitle, eventDate) {
    if (reminderType === '24h') {
        return `Hola ${leadName} 👋 Te recordamos que mañana tienes tu reserva: *${eventTitle}* (${eventDate}).\n\nCualquier consulta, escríbenos. ¡Te esperamos!`;
    }
    return `Hola ${leadName} ⏰ En 2 horas tienes tu cita: *${eventTitle}* (${eventDate}).\n\n¡Te esperamos!`;
}
// ─── Local time formatter (DB stores datetimes in local time, not UTC) ───────
function toLocalDateString(date) {
    const offset = date.getTimezoneOffset(); // minutes behind UTC
    const local = new Date(date.getTime() - offset * 60 * 1000);
    return local.toISOString().replace('T', ' ').slice(0, 19);
}
// ─── Format datetime for display ─────────────────────────────────────────────
function formatDatetime(iso) {
    try {
        const d = new Date(iso);
        return d.toLocaleString('es-ES', {
            weekday: 'long', day: 'numeric', month: 'long',
            hour: '2-digit', minute: '2-digit',
        });
    }
    catch {
        return iso;
    }
}
// ─── Core scheduler logic ─────────────────────────────────────────────────────
export async function runBookingReminderScheduler() {
    console.log('[BookingReminder] Scheduler run started');
    const db = getDb();
    const now = new Date();
    // Windows: events starting within [22h, 26h] → "24h reminder"
    //          events starting within [1h, 3h]   → "2h reminder"
    const window24hStart = toLocalDateString(new Date(now.getTime() + 22 * 3600 * 1000));
    const window24hEnd = toLocalDateString(new Date(now.getTime() + 26 * 3600 * 1000));
    const window2hStart = toLocalDateString(new Date(now.getTime() + 1 * 3600 * 1000));
    const window2hEnd = toLocalDateString(new Date(now.getTime() + 3 * 3600 * 1000));
    // Fetch events that have a linked lead (reservations booked by the AI)
    const candidates = [
        {
            reminderType: '24h',
            events: db.prepare(`
        SELECT ce.id, ce.user_id, ce.title, ce.start_datetime, ce.lead_id,
               l.name AS lead_name, l.phone_number AS lead_phone,
               kb.system_prompt, kb.agent_name,
               wc.phone_number_id, wc.access_token
        FROM calendar_events ce
        JOIN leads l ON l.id = ce.lead_id
        LEFT JOIN knowledge_base kb ON kb.user_id = ce.user_id
        LEFT JOIN whatsapp_configs wc ON wc.user_id = ce.user_id AND wc.enabled = 1
        WHERE ce.lead_id IS NOT NULL
          AND datetime(ce.start_datetime) >= datetime(?) AND datetime(ce.start_datetime) <= datetime(?)
          AND l.phone_number IS NOT NULL AND l.phone_number != ''
          AND NOT EXISTS (
            SELECT 1 FROM appointment_reminders_sent
            WHERE event_id = ce.id AND reminder_type = '24h'
          )
      `).all(window24hStart, window24hEnd),
        },
        {
            reminderType: '2h',
            events: db.prepare(`
        SELECT ce.id, ce.user_id, ce.title, ce.start_datetime, ce.lead_id,
               l.name AS lead_name, l.phone_number AS lead_phone,
               kb.system_prompt, kb.agent_name,
               wc.phone_number_id, wc.access_token
        FROM calendar_events ce
        JOIN leads l ON l.id = ce.lead_id
        LEFT JOIN knowledge_base kb ON kb.user_id = ce.user_id
        LEFT JOIN whatsapp_configs wc ON wc.user_id = ce.user_id AND wc.enabled = 1
        WHERE ce.lead_id IS NOT NULL
          AND datetime(ce.start_datetime) >= datetime(?) AND datetime(ce.start_datetime) <= datetime(?)
          AND l.phone_number IS NOT NULL AND l.phone_number != ''
          AND NOT EXISTS (
            SELECT 1 FROM appointment_reminders_sent
            WHERE event_id = ce.id AND reminder_type = '2h'
          )
      `).all(window2hStart, window2hEnd),
        },
    ];
    let totalSent = 0;
    for (const { reminderType, events } of candidates) {
        for (const event of events) {
            try {
                // Check per-user settings
                const settings = db.prepare('SELECT * FROM booking_reminder_settings WHERE user_id = ?').get(event.user_id);
                if (settings?.enabled === 0)
                    continue;
                if (reminderType === '24h' && settings?.send_24h === 0)
                    continue;
                if (reminderType === '2h' && settings?.send_2h === 0)
                    continue;
                const dateLabel = formatDatetime(event.start_datetime);
                // Use custom message template if set, otherwise generate with AI
                const customTemplate = reminderType === '24h' ? settings?.message_24h : settings?.message_2h;
                let message;
                if (customTemplate?.trim()) {
                    message = customTemplate
                        .replace(/\{nombre\}/gi, event.lead_name)
                        .replace(/\{evento\}/gi, event.title)
                        .replace(/\{fecha\}/gi, dateLabel);
                }
                else {
                    const agentPersona = event.system_prompt || '';
                    message = await generateReminderMessage(reminderType, event.lead_name, event.title, dateLabel, agentPersona)
                        ?? fallbackMessage(reminderType, event.lead_name, event.title, dateLabel);
                }
                let sent = false;
                // Send via WhatsApp if configured
                if (event.phone_number_id && event.access_token) {
                    const phone = event.lead_phone.replace(/^\+/, '');
                    await sendWhatsAppMessage(event.phone_number_id, event.access_token, phone, message);
                    sent = true;
                    console.log(`[BookingReminder] ${reminderType} sent to ${phone} for event ${event.id} ("${event.title}")`);
                }
                else {
                    console.warn(`[BookingReminder] No WhatsApp config for user ${event.user_id} — skipping event ${event.id}`);
                    // Still record as sent to avoid retrying every hour with no channel
                    sent = true;
                }
                if (sent) {
                    // Record reminder as sent
                    db.prepare(`
            INSERT OR IGNORE INTO appointment_reminders_sent (event_id, reminder_type)
            VALUES (?, ?)
          `).run(event.id, reminderType);
                    // Save reminder as a message in the lead's chat (for visibility in CRM)
                    db.prepare(`
            INSERT INTO messages (lead_id, role, content, source)
            VALUES (?, 'assistant', ?, 'bot')
          `).run(event.lead_id, message);
                    // Internal notification for the CRM user
                    const label = reminderType === '24h' ? '24 horas' : '2 horas';
                    const agentName = event.agent_name || 'Agente IA';
                    db.prepare(`
            INSERT INTO notifications (user_id, type, title, message, lead_id)
            VALUES (?, 'success', ?, ?, ?)
          `).run(event.user_id, `📅 Recordatorio enviado — ${label} antes`, `${agentName} recordó a ${event.lead_name} sobre su reserva "${event.title}" (${dateLabel}).`, event.lead_id);
                    totalSent++;
                }
            }
            catch (err) {
                console.error(`[BookingReminder] Error processing event ${event.id}:`, err.message);
            }
        }
    }
    console.log(`[BookingReminder] Run complete — ${totalSent} reminder(s) sent`);
}
// ─── Start interval ───────────────────────────────────────────────────────────
export function startBookingReminderScheduler() {
    // Run immediately on start (won't send anything unless there's a booking in the window)
    runBookingReminderScheduler().catch(err => console.error('[BookingReminder] Initial run error:', err));
    // Then every hour
    setInterval(() => {
        runBookingReminderScheduler().catch(err => console.error('[BookingReminder] Scheduled run error:', err));
    }, 60 * 60 * 1000);
    console.log('[BookingReminder] Scheduler started (interval: 1h)');
}
