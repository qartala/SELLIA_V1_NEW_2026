/**
 * pipelineRulesScheduler.ts
 *
 * Executes pipeline rules automatically. Runs every 30 minutes.
 *
 * A pipeline rule fires when a lead has been in a specific stage for
 * more than N days without any activity. Actions:
 *   - message       → sends a WhatsApp message to the lead
 *   - move          → changes the lead's status to action_stage
 *   - notify        → creates an internal notification for the business owner
 *   - move_message  → moves the stage AND sends a message
 *
 * Anti-duplicate: each (rule_id, lead_id) pair is recorded in
 * pipeline_rule_log and won't re-fire until lead_activity resets
 * (i.e. last_activity_at is updated) and the inactivity window elapses again.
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
        .replace(/\{telefono\}/gi, lead.phone_number || '')
        .replace(/\{estado\}/gi, lead.status || '');
}
async function runPipelineRules() {
    try {
        const db = getDb();
        // Load all enabled pipeline rules (automations with trigger_stage set)
        const rules = db.prepare(`
      SELECT * FROM automations
      WHERE trigger_stage IS NOT NULL
        AND trigger_stage != ''
        AND enabled = 1
    `).all();
        for (const rule of rules) {
            try {
                const triggerDays = rule.trigger_days ?? 2;
                // Find leads that match: in trigger_stage AND inactive for >= trigger_days
                // AND NOT already fired for this rule in the current inactivity window
                const staleLeads = db.prepare(`
          SELECT l.id, l.name, l.phone_number, l.company, l.status,
            CAST((julianday('now') - julianday(COALESCE(l.last_activity_at, l.updated_at, l.created_at))) AS REAL) AS days_inactive
          FROM leads l
          WHERE l.user_id = ?
            AND l.status = ?
            AND CAST((julianday('now') - julianday(COALESCE(l.last_activity_at, l.updated_at, l.created_at))) AS REAL) >= ?
            AND l.status NOT IN ('Cerrado Ganado', 'Cerrado Perdido')
        `).all(rule.user_id, rule.trigger_stage, triggerDays);
                let affectedCount = 0;
                for (const lead of staleLeads) {
                    // Check if this rule already fired for this lead AFTER its last activity
                    // (i.e. the log entry is newer than lead's last_activity_at)
                    const lastActivity = db.prepare("SELECT COALESCE(last_activity_at, updated_at, created_at) AS ts FROM leads WHERE id = ?").get(lead.id);
                    const alreadyFired = db.prepare(`
            SELECT id FROM pipeline_rule_log
            WHERE rule_id = ? AND lead_id = ?
              AND executed_at >= ?
          `).get(rule.id, lead.id, lastActivity?.ts || '1970-01-01');
                    if (alreadyFired)
                        continue;
                    const actionType = rule.action_type || 'notify';
                    const sendMessage = actionType === 'message' || actionType === 'move_message';
                    const moveStage = actionType === 'move' || actionType === 'move_message';
                    const sendNotify = actionType === 'notify' || true; // always notify owner
                    // ── Send WhatsApp message ──────────────────────────────────────────
                    if (sendMessage && rule.action_message?.trim() && lead.phone_number?.trim()) {
                        const msg = interpolate(rule.action_message, lead);
                        const waCfg = db.prepare('SELECT * FROM whatsapp_configs WHERE user_id = ? AND enabled = 1').get(rule.user_id);
                        if (waCfg) {
                            try {
                                await sendWhatsAppMessage(waCfg.phone_number_id, waCfg.access_token, lead.phone_number, msg);
                                db.prepare("INSERT INTO messages (lead_id, role, content, source) VALUES (?, 'assistant', ?, 'bot')").run(lead.id, msg);
                                db.prepare("UPDATE leads SET last_activity_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(lead.id);
                                console.log(`[PipelineRules] Sent message to lead ${lead.id} (${lead.name}) via rule "${rule.name}"`);
                            }
                            catch (waErr) {
                                console.error(`[PipelineRules] WhatsApp error lead ${lead.id}:`, waErr.message);
                            }
                        }
                    }
                    // ── Move stage ────────────────────────────────────────────────────
                    if (moveStage && rule.action_stage?.trim()) {
                        db.prepare("UPDATE leads SET status = ?, last_activity_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(rule.action_stage, lead.id);
                        db.prepare(`
              INSERT INTO activity_logs (user_id, actor, action, action_color, details)
              VALUES (?, 'Regla Pipeline', ?, 'violet', ?)
            `).run(rule.user_id, `Etapa cambiada → ${rule.action_stage}`, `"${rule.name}" movió a ${lead.name} de ${lead.status} a ${rule.action_stage} por ${Math.floor(lead.days_inactive)} días de inactividad.`);
                        console.log(`[PipelineRules] Moved lead ${lead.id} (${lead.name}) to ${rule.action_stage} via rule "${rule.name}"`);
                    }
                    // ── Internal notification ─────────────────────────────────────────
                    const notifTitle = actionType === 'notify'
                        ? `⚡ Regla activada: ${lead.name} en "${rule.trigger_stage}"`
                        : `⚡ Acción automática: ${lead.name}`;
                    const notifBody = buildNotifBody(rule, lead);
                    db.prepare(`
            INSERT INTO notifications (user_id, type, title, message, lead_id)
            VALUES (?, 'alert', ?, ?, ?)
          `).run(rule.user_id, notifTitle, notifBody, lead.id);
                    // ── Log execution ─────────────────────────────────────────────────
                    db.prepare(`
            INSERT INTO pipeline_rule_log (rule_id, lead_id, action_type)
            VALUES (?, ?, ?)
          `).run(rule.id, lead.id, actionType);
                    affectedCount++;
                }
                if (affectedCount > 0) {
                    // Update stats on the rule
                    db.prepare(`
            UPDATE automations
            SET leads_affected = leads_affected + ?,
                last_run = datetime('now'),
                runs = runs + 1
            WHERE id = ?
          `).run(affectedCount, rule.id);
                    console.log(`[PipelineRules] Rule "${rule.name}" fired for ${affectedCount} lead(s)`);
                }
            }
            catch (err) {
                console.error(`[PipelineRules] Error processing rule ${rule.id}:`, err.message);
            }
        }
    }
    catch (err) {
        console.error('[PipelineRules] Scheduler error:', err.message);
    }
}
function buildNotifBody(rule, lead) {
    const days = Math.floor(lead.days_inactive);
    const actionType = rule.action_type || 'notify';
    switch (actionType) {
        case 'message':
            return `${lead.name} llevaba ${days} día${days !== 1 ? 's' : ''} inactivo en "${rule.trigger_stage}". Se envió el mensaje automático configurado.`;
        case 'move':
            return `${lead.name} llevaba ${days} día${days !== 1 ? 's' : ''} en "${rule.trigger_stage}" y fue movido a "${rule.action_stage}".`;
        case 'move_message':
            return `${lead.name} fue movido a "${rule.action_stage}" y se le envió el mensaje automático (${days}d inactivo).`;
        default:
            return `${lead.name} lleva ${days} día${days !== 1 ? 's' : ''} sin actividad en "${rule.trigger_stage}". Regla: "${rule.name}".`;
    }
}
export function startPipelineRulesScheduler() {
    // Run every 30 minutes
    setInterval(runPipelineRules, 30 * 60 * 1000);
    // Run once 2 minutes after startup
    setTimeout(runPipelineRules, 2 * 60 * 1000);
    console.log('[PipelineRules] Scheduler started (runs every 30 min)');
}
