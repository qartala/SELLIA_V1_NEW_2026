import { Router } from 'express';
import OpenAI from 'openai';
import { getDb } from '../db.js';
const router = Router();
function htmlPage(title, emoji, heading, body, color) {
    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — Sellia</title>
  <style>
    body { font-family: Arial, sans-serif; background: #f9fafb; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; box-sizing: border-box; }
    .card { background: #fff; border-radius: 16px; padding: 40px 32px; max-width: 480px; width: 100%; text-align: center; box-shadow: 0 4px 24px rgba(0,0,0,0.08); }
    .emoji { font-size: 56px; margin-bottom: 16px; }
    h1 { color: ${color}; margin: 0 0 12px; font-size: 22px; }
    p { color: #555; line-height: 1.6; margin: 8px 0; }
    .panel-link { display: inline-block; margin-top: 24px; padding: 12px 28px; background: #6366f1; color: #fff; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 14px; }
    .note { color: #999; font-size: 12px; margin-top: 20px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="emoji">${emoji}</div>
    <h1>${heading}</h1>
    ${body}
    <a href="${process.env.FRONTEND_URL || 'https://app.sellia.cl'}/chats" class="panel-link">Ver conversación en Sellia</a>
    <p class="note">Enviado por Sellia · Tu plataforma de ventas con IA</p>
  </div>
</body>
</html>`;
}
// GET /api/verify-payment?token=xxx  — public, no auth required
router.get('/verify-payment', async (req, res) => {
    const { token } = req.query;
    if (!token || typeof token !== 'string') {
        res.status(400).send(htmlPage('Error', '❌', 'Link inválido', '<p>El link de verificación no es válido.</p>', '#ef4444'));
        return;
    }
    const db = getDb();
    const record = db.prepare('SELECT * FROM payment_verify_tokens WHERE token = ?').get(token);
    if (!record) {
        res.status(404).send(htmlPage('Error', '❌', 'Link no encontrado', '<p>Este link de verificación no existe o ya fue eliminado.</p>', '#ef4444'));
        return;
    }
    if (record.used_at) {
        res.send(htmlPage('Ya verificado', '✅', '¡Pago ya verificado!', '<p>Este link ya fue usado anteriormente. El pago fue verificado correctamente.</p>', '#10b981'));
        return;
    }
    if (new Date(record.expires_at) < new Date()) {
        res.status(410).send(htmlPage('Expirado', '⏰', 'Link expirado', '<p>Este link de verificación expiró (válido por 48 horas). Ingresa al panel de Sellia para verificar manualmente.</p>', '#f59e0b'));
        return;
    }
    const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(record.lead_id);
    if (!lead) {
        res.status(404).send(htmlPage('Error', '❌', 'Lead no encontrado', '<p>No se encontró la conversación asociada a este pago.</p>', '#ef4444'));
        return;
    }
    if (!lead.payment_pending) {
        res.send(htmlPage('Ya procesado', '✅', '¡Pago ya procesado!', `<p>El pago de <strong>${lead.name}</strong> ya fue procesado anteriormente.</p>`, '#10b981'));
        // Mark token as used anyway
        db.prepare("UPDATE payment_verify_tokens SET used_at = datetime('now') WHERE token = ?").run(token);
        return;
    }
    // Mark token as used
    db.prepare("UPDATE payment_verify_tokens SET used_at = datetime('now') WHERE token = ?").run(token);
    let pagoData = {};
    try {
        pagoData = JSON.parse(lead.payment_pending);
    }
    catch { /* ignore */ }
    // Clear payment state, resume AI
    db.prepare("UPDATE leads SET payment_pending = NULL, pending_booking = NULL, human_mode = 0, status = 'Cerrado Ganado', score = 100 WHERE id = ?").run(record.lead_id);
    // Create calendar event if booking date exists
    let bookingCreated = false;
    if (pagoData.fecha) {
        try {
            const startDt = `${pagoData.fecha}T${pagoData.hora_inicio || '10:00'}:00`;
            const endDt = `${pagoData.fecha}T${pagoData.hora_fin || '11:00'}:00`;
            const evtMontoStr = pagoData.monto ? `$${Number(pagoData.monto).toLocaleString('es-CL')} CLP` : '';
            const evtPersonasStr = pagoData.personas ? String(pagoData.personas) : '';
            db.prepare(`INSERT INTO calendar_events (user_id, lead_id, title, description, start_datetime, end_datetime, type, color, location, monto, personas) VALUES (?, ?, ?, ?, ?, ?, 'appointment', '#10b981', ?, ?, ?)`)
                .run(record.user_id, record.lead_id, pagoData.concepto || `Reserva – ${lead.name}`, pagoData.descripcion || `Reserva confirmada para ${lead.name}.`, startDt, endDt, pagoData.ubicacion || '', evtMontoStr, evtPersonasStr);
            bookingCreated = true;
        }
        catch (e) {
            console.error('[VerifyToken] Calendar error:', e.message);
        }
    }
    // Generate AI confirmation message
    let aiMessage = '';
    const waConfig = lead.phone_number
        ? db.prepare('SELECT * FROM whatsapp_configs WHERE user_id = ? AND enabled = 1').get(record.user_id)
        : null;
    if (waConfig && lead.phone_number) {
        try {
            const kbRow = db.prepare('SELECT * FROM knowledge_base WHERE user_id = ?').get(record.user_id);
            const openaiKey = db.prepare("SELECT value FROM global_settings WHERE key = 'openai_api_key'").get()?.value || process.env.OPENAI_API_KEY;
            if (openaiKey) {
                const openai = new OpenAI({ apiKey: openaiKey });
                const history = db.prepare('SELECT role, content FROM messages WHERE lead_id = ? ORDER BY created_at ASC').all(record.lead_id).slice(-10);
                const paymentCtx = [
                    `El operador verificó el pago vía email.`,
                    pagoData.monto ? `Monto: $${Number(pagoData.monto).toLocaleString('es-CL')} CLP.` : '',
                    pagoData.concepto ? `Concepto: ${pagoData.concepto}.` : '',
                    bookingCreated ? `La reserva para el ${pagoData.fecha} está confirmada.` : '',
                    bookingCreated
                        ? `Confirma al cliente que su pago fue recibido y su cita para el ${pagoData.fecha}${pagoData.hora_inicio ? ' a las ' + pagoData.hora_inicio + ' hrs' : ''} está agendada. Sé cálido y entusiasta. Luego pídele su correo electrónico para enviarle la confirmación y los detalles de la reserva. No cierres la venta hasta haber enviado esa información a su correo.`
                        : `Confirma al cliente que su pago fue recibido y su compra está confirmada. Sé cálido y entusiasta. Luego pídele su correo electrónico para enviarle los detalles de la compra. No cierres la venta hasta haber enviado esa información a su correo.`,
                ].filter(Boolean).join(' ');
                const completion = await openai.chat.completions.create({
                    model: 'gpt-4o-mini',
                    messages: [
                        { role: 'system', content: `${kbRow?.system_prompt || `Eres ${kbRow?.agent_name || 'Agente'}, agente de ventas.`}\n\n${paymentCtx}\n\nResponde en 1-2 párrafos cortos, tono cálido. No uses markdown.` },
                        ...history.map((m) => ({ role: m.role, content: m.content })),
                        { role: 'user', content: '[PAGO_VERIFICADO_OPERADOR]' },
                    ],
                    max_tokens: 300, temperature: 0.7,
                });
                aiMessage = completion.choices[0]?.message?.content?.trim() || '';
            }
        }
        catch (e) {
            console.error('[VerifyToken] AI error:', e.message);
        }
    }
    if (!aiMessage) {
        const montoStr = pagoData.monto ? `$${Number(pagoData.monto).toLocaleString('es-CL')} CLP` : 'tu pago';
        aiMessage = bookingCreated
            ? `✅ ¡Hemos verificado tu pago de ${montoStr}! Tu reserva para el ${pagoData.fecha} está confirmada. 🎉 Para enviarte todos los detalles, ¿me podrías indicar tu correo electrónico?`
            : `✅ ¡Hemos verificado tu pago de ${montoStr}! Muchas gracias por tu compra. 🙌 Para enviarte los detalles, ¿me podrías indicar tu correo electrónico?`;
    }
    // Save messages and send via WhatsApp
    db.prepare('INSERT INTO messages (lead_id, role, content) VALUES (?, ?, ?)').run(record.lead_id, 'system', '[PAGO_VERIFICADO_OPERADOR_EMAIL]');
    db.prepare('INSERT INTO messages (lead_id, role, content) VALUES (?, ?, ?)').run(record.lead_id, 'assistant', aiMessage);
    let waSent = false;
    if (waConfig && lead.phone_number) {
        try {
            const waResp = await fetch(`https://graph.facebook.com/v21.0/${waConfig.phone_number_id}/messages`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${waConfig.access_token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ messaging_product: 'whatsapp', to: lead.phone_number, type: 'text', text: { body: aiMessage } }),
            });
            waSent = waResp.ok;
        }
        catch (e) {
            console.error('[VerifyToken] WhatsApp error:', e.message);
        }
    }
    db.prepare('INSERT INTO notifications (user_id, type, title, message, lead_id) VALUES (?, ?, ?, ?, ?)')
        .run(record.user_id, 'success', '✅ Pago verificado vía email', `Pago de ${lead.name} verificado desde el correo.${bookingCreated ? ' Reserva confirmada.' : ''}${waSent ? ' Confirmación enviada por WhatsApp.' : ''}`, record.lead_id);
    console.log(`[VerifyToken] Lead ${record.lead_id} — verified via email token${bookingCreated ? ', booking created' : ''}${waSent ? ', WA sent' : ''}`);
    res.send(htmlPage('Pago verificado', '✅', `¡Pago de ${lead.name} verificado!`, `
      <p>${pagoData.monto ? `<strong>Monto:</strong> $${Number(pagoData.monto).toLocaleString('es-CL')} CLP` : ''}</p>
      ${pagoData.concepto ? `<p><strong>Concepto:</strong> ${pagoData.concepto}</p>` : ''}
      ${bookingCreated ? `<p>📅 Reserva para el <strong>${pagoData.fecha}</strong> confirmada en el calendario.</p>` : ''}
      ${waSent ? `<p>📱 Confirmación enviada al cliente por WhatsApp.</p>` : ''}
      <p style="color:#10b981; font-weight:bold; margin-top:16px;">El agente IA reanudó la conversación automáticamente.</p>
    `, '#10b981'));
});
export default router;
