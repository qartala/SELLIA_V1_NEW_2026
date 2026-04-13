/**
 * dripScheduler.ts
 *
 * Processes active drip sequence enrollments and sends WhatsApp messages
 * at the scheduled times. Runs every 15 minutes.
 *
 * Flow per enrollment:
 *  1. Find steps for the sequence ordered by position
 *  2. Send message for the current step index
 *  3. Advance to next step: next_send_at = enrolled_at + next_step.day_offset days
 *  4. If no more steps → mark enrollment as 'completed'
 */
import { getDb } from '../db.js';
async function sendWhatsAppMessage(phoneNumberId, accessToken, to, message) {
    const url = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`;
    const resp = await fetch(url, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            messaging_product: 'whatsapp',
            to,
            type: 'text',
            text: { body: message },
        }),
    });
    if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(`WhatsApp API error: ${JSON.stringify(err)}`);
    }
}
function interpolate(template, lead) {
    return template
        .replace(/\{nombre\}/gi, lead.name || '')
        .replace(/\{empresa\}/gi, lead.company || '')
        .replace(/\{telefono\}/gi, lead.phone_number || '');
}
async function processDripEnrollments() {
    try {
        const db = getDb();
        // Find all active enrollments whose next_send_at has arrived
        const due = db.prepare(`
      SELECT
        e.id, e.sequence_id, e.lead_id, e.user_id,
        e.current_step, e.enrolled_at,
        l.name  AS lead_name,
        l.phone_number,
        l.company AS lead_company,
        s.name  AS sequence_name
      FROM drip_enrollments e
      JOIN leads l ON l.id = e.lead_id
      JOIN drip_sequences s ON s.id = e.sequence_id
      WHERE e.status = 'active'
        AND e.next_send_at IS NOT NULL
        AND e.next_send_at <= datetime('now')
    `).all();
        for (const enrollment of due) {
            try {
                // Load all steps in order
                const steps = db.prepare(`
          SELECT * FROM drip_steps
          WHERE sequence_id = ?
          ORDER BY position ASC, day_offset ASC
        `).all(enrollment.sequence_id);
                if (steps.length === 0) {
                    db.prepare("UPDATE drip_enrollments SET status = 'completed' WHERE id = ?").run(enrollment.id);
                    continue;
                }
                const currentStep = steps[enrollment.current_step];
                if (!currentStep) {
                    // Past the last step
                    db.prepare("UPDATE drip_enrollments SET status = 'completed' WHERE id = ?").run(enrollment.id);
                    continue;
                }
                // Build message
                const message = interpolate(currentStep.message, {
                    name: enrollment.lead_name,
                    company: enrollment.lead_company,
                    phone_number: enrollment.phone_number,
                });
                // Try to send via WhatsApp
                const waCfg = db.prepare('SELECT * FROM whatsapp_configs WHERE user_id = ? AND enabled = 1').get(enrollment.user_id);
                let sent = false;
                if (waCfg && enrollment.phone_number?.trim()) {
                    try {
                        await sendWhatsAppMessage(waCfg.phone_number_id, waCfg.access_token, enrollment.phone_number, message);
                        // Save message to conversation history
                        db.prepare("INSERT INTO messages (lead_id, role, content, source) VALUES (?, 'assistant', ?, 'bot')").run(enrollment.lead_id, message);
                        // Update lead activity
                        db.prepare("UPDATE leads SET last_activity_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(enrollment.lead_id);
                        sent = true;
                    }
                    catch (waErr) {
                        console.error(`[Drip] WhatsApp error lead ${enrollment.lead_id}:`, waErr.message);
                    }
                }
                // Advance to next step
                const nextStepIndex = enrollment.current_step + 1;
                const nextStep = steps[nextStepIndex];
                if (nextStep) {
                    // Calculate next_send_at from enrolled_at + day_offset
                    const enrolledAt = new Date(enrollment.enrolled_at).getTime();
                    const nextSendAt = new Date(enrolledAt + nextStep.day_offset * 86400000).toISOString();
                    db.prepare(`
            UPDATE drip_enrollments
            SET current_step = ?, next_send_at = ?
            WHERE id = ?
          `).run(nextStepIndex, nextSendAt, enrollment.id);
                }
                else {
                    // No more steps — completed
                    db.prepare("UPDATE drip_enrollments SET status = 'completed', next_send_at = NULL WHERE id = ?").run(enrollment.id);
                }
                // Notify the business owner
                db.prepare(`
          INSERT INTO notifications (user_id, type, title, message, lead_id)
          VALUES (?, 'message', ?, ?, ?)
        `).run(enrollment.user_id, `📨 Drip: mensaje enviado a ${enrollment.lead_name}`, `Paso ${enrollment.current_step + 1} de "${enrollment.sequence_name}" ${sent ? 'enviado por WhatsApp' : 'procesado (sin WhatsApp configurado)'}.`, enrollment.lead_id);
                console.log(`[Drip] Step ${enrollment.current_step + 1} → lead ${enrollment.lead_id} (${enrollment.lead_name})`);
            }
            catch (err) {
                console.error(`[Drip] Error processing enrollment ${enrollment.id}:`, err.message);
            }
        }
        if (due.length > 0) {
            console.log(`[Drip] Processed ${due.length} enrollment(s)`);
        }
    }
    catch (err) {
        console.error('[Drip] Scheduler error:', err.message);
    }
}
export function startDripScheduler() {
    // Run every 15 minutes
    setInterval(processDripEnrollments, 15 * 60 * 1000);
    // Run once 90 seconds after startup
    setTimeout(processDripEnrollments, 90 * 1000);
    console.log('[Drip] Scheduler started (runs every 15 min)');
}
