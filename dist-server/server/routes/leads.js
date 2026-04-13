import { Router } from 'express';
import OpenAI from 'openai';
import { getDb } from '../db.js';
import { sendEmail } from '../lib/email.js';
const router = Router();
function shouldFilterByAssigned(userId, db) {
    try {
        const user = db.prepare('SELECT permissions FROM users WHERE id = ?').get(userId);
        if (!user?.permissions)
            return false;
        const perms = JSON.parse(user.permissions);
        return !!perms.only_assigned_leads;
    }
    catch {
        return false;
    }
}
// Cache: userId → effectiveUserId (TTL 5 min)
const effectiveUserCache = new Map();
function getEffectiveUserId(req) {
    const uid = req.userId;
    const cached = effectiveUserCache.get(uid);
    if (cached && cached.exp > Date.now())
        return cached.id;
    const db = getDb();
    const user = db.prepare('SELECT role, parent_user_id FROM users WHERE id = ?').get(uid);
    let effectiveId = uid;
    if (user?.role === 'member' && user.parent_user_id) {
        // Vendedor sub-usuario → usar leads del negocio padre
        effectiveId = user.parent_user_id;
    }
    else if (user?.role === 'subadmin') {
        const superadmin = db.prepare("SELECT id FROM users WHERE role = 'superadmin' LIMIT 1").get();
        if (superadmin)
            effectiveId = superadmin.id;
    }
    effectiveUserCache.set(uid, { id: effectiveId, exp: Date.now() + 5 * 60 * 1000 });
    return effectiveId;
}
// GET /api/leads/kanban — must be before /:id to avoid route conflict
router.get('/kanban', (req, res) => {
    try {
        const db = getDb();
        const effectiveUserId = getEffectiveUserId(req);
        const statuses = ['Nuevo', 'Calificado', 'En Negociación', 'Cerrado Ganado', 'Cerrado Perdido'];
        const all = db.prepare(`
      SELECT l.*, p.close_probability, p.reasoning as prediction_reasoning
      FROM leads l
      LEFT JOIN lead_predictions p ON p.lead_id = l.id
      WHERE l.user_id = ?
      ORDER BY l.kanban_position ASC, l.created_at DESC
    `).all(effectiveUserId);
        const grouped = {};
        for (const s of statuses)
            grouped[s] = [];
        for (const lead of all) {
            if (grouped[lead.status])
                grouped[lead.status].push(lead);
            else
                grouped['Nuevo'].push(lead);
        }
        res.json(grouped);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// PATCH /api/leads/:id/kanban — lightweight status + position update
router.patch('/:id/kanban', (req, res) => {
    try {
        const db = getDb();
        const { status, kanban_position } = req.body;
        const autoScore = {
            'Nuevo': 10, 'Calificado': 40, 'En Negociación': 70,
            'Cerrado Ganado': 100, 'Cerrado Perdido': 0,
        };
        const score = status !== undefined && autoScore[status] !== undefined ? autoScore[status] : undefined;
        db.prepare('UPDATE leads SET status = COALESCE(?, status), score = COALESCE(?, score), kanban_position = COALESCE(?, kanban_position), updated_at = datetime(\'now\') WHERE id = ? AND user_id = ?')
            .run(status ?? null, score ?? null, kanban_position ?? null, req.params.id, req.userId);
        res.json({ success: true });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// GET /api/leads
router.get('/', (req, res) => {
    try {
        const db = getDb();
        const { status, channel, search } = req.query;
        const effectiveUserId = getEffectiveUserId(req);
        // Single query with LEFT JOIN for tags — avoids N+1 per lead
        let query = `
      SELECT l.*, GROUP_CONCAT(lt.tag) as tags_str, u.name as assigned_to_name
      FROM leads l
      LEFT JOIN lead_tags lt ON lt.lead_id = l.id
      LEFT JOIN users u ON u.id = l.assigned_to
      WHERE l.user_id = ?
    `;
        const params = [effectiveUserId];
        // Sub-user "only my leads" mode
        const { only_assigned } = req.query;
        const isSubUser = req.userId !== effectiveUserId; // true if sub-user
        if (only_assigned === 'true' || (isSubUser && shouldFilterByAssigned(req.userId, db))) {
            query += ' AND l.assigned_to = ?';
            params.push(req.userId);
        }
        if (status && status !== 'Todos') {
            query += ' AND l.status = ?';
            params.push(status);
        }
        if (channel) {
            query += ' AND l.channel = ?';
            params.push(channel);
        }
        if (search) {
            query += ' AND (l.name LIKE ? OR l.company LIKE ?)';
            params.push(`%${search}%`, `%${search}%`);
        }
        query += ' GROUP BY l.id ORDER BY l.created_at DESC';
        const leads = db.prepare(query).all(...params);
        // Map results — NO messages or insights in list (fetched on demand per lead)
        const enriched = leads.map(lead => ({
            ...lead,
            tags: lead.tags_str ? lead.tags_str.split(',') : [],
            tags_str: undefined,
            messages: [], // empty — loaded on demand via GET /leads/:id/messages
            humanMode: !!lead.human_mode,
        }));
        res.json(enriched);
    }
    catch (error) {
        console.error('Get leads error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// POST /api/leads
router.post('/', (req, res) => {
    try {
        const { name, company, channel, status, score, tags, messages } = req.body;
        const db = getDb();
        const effectiveUserId = getEffectiveUserId(req);
        const result = db.prepare('INSERT INTO leads (user_id, name, company, channel, status, score) VALUES (?, ?, ?, ?, ?, ?)').run(effectiveUserId, name, company || '', channel || 'WhatsApp', status || 'Nuevo', score || 0);
        const leadId = result.lastInsertRowid;
        // Insert tags
        if (tags && Array.isArray(tags)) {
            const tagStmt = db.prepare('INSERT INTO lead_tags (lead_id, tag) VALUES (?, ?)');
            for (const tag of tags) {
                tagStmt.run(leadId, tag);
            }
        }
        // Insert initial messages
        if (messages && Array.isArray(messages)) {
            const msgStmt = db.prepare('INSERT INTO messages (lead_id, role, content) VALUES (?, ?, ?)');
            for (const msg of messages) {
                msgStmt.run(leadId, msg.role, msg.content);
            }
        }
        // Create default insights
        db.prepare('INSERT INTO lead_insights (lead_id) VALUES (?)').run(leadId);
        // Return the complete lead
        const lead = db.prepare('SELECT * FROM leads WHERE id = ?').get(leadId);
        const allTags = db.prepare('SELECT tag FROM lead_tags WHERE lead_id = ?').all(leadId).map((t) => t.tag);
        const allMessages = db.prepare('SELECT * FROM messages WHERE lead_id = ? ORDER BY created_at ASC').all(leadId);
        res.status(201).json({ ...lead, tags: allTags, messages: allMessages, humanMode: false, insights: null });
    }
    catch (error) {
        console.error('Create lead error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// GET /api/leads/:id
router.get('/:id', (req, res) => {
    try {
        const db = getDb();
        const effectiveUserId = getEffectiveUserId(req);
        const lead = db.prepare('SELECT * FROM leads WHERE id = ? AND user_id = ?').get(req.params.id, effectiveUserId);
        if (!lead) {
            res.status(404).json({ error: 'Lead no encontrado' });
            return;
        }
        const tags = db.prepare('SELECT tag FROM lead_tags WHERE lead_id = ?').all(lead.id).map((t) => t.tag);
        const messages = db.prepare('SELECT * FROM messages WHERE lead_id = ? ORDER BY created_at ASC').all(lead.id);
        const insights = db.prepare('SELECT * FROM lead_insights WHERE lead_id = ?').get(lead.id);
        let parsedInsights = null;
        if (insights) {
            parsedInsights = {
                demographics: insights.demographics,
                interests: JSON.parse(insights.interests),
                painPoints: JSON.parse(insights.pain_points),
                needs: JSON.parse(insights.needs),
                opportunities: JSON.parse(insights.opportunities),
                buyingIntent: insights.buying_intent,
                platformParams: JSON.parse(insights.platform_params),
            };
        }
        res.json({ ...lead, tags, messages, insights: parsedInsights, humanMode: !!lead.human_mode });
    }
    catch (error) {
        console.error('Get lead error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// PUT /api/leads/:id
router.put('/:id', (req, res) => {
    try {
        const db = getDb();
        const effectiveUserId = getEffectiveUserId(req);
        const lead = db.prepare('SELECT * FROM leads WHERE id = ? AND user_id = ?').get(req.params.id, effectiveUserId);
        if (!lead) {
            res.status(404).json({ error: 'Lead no encontrado' });
            return;
        }
        const { name, company, channel, status, human_mode, humanMode, email, tags } = req.body;
        let { score } = req.body;
        const hm = human_mode !== undefined ? (human_mode ? 1 : 0) : (humanMode !== undefined ? (humanMode ? 1 : 0) : undefined);
        // Auto-assign score based on status when score is not explicitly provided
        if (status !== undefined && score === undefined) {
            const autoScore = {
                'Nuevo': 10, 'Calificado': 40, 'En Negociación': 70,
                'Cerrado Ganado': 100, 'Cerrado Perdido': 0,
            };
            if (autoScore[status] !== undefined)
                score = autoScore[status];
        }
        db.prepare(`
      UPDATE leads SET
        name = COALESCE(?, name),
        company = COALESCE(?, company),
        channel = COALESCE(?, channel),
        status = COALESCE(?, status),
        score = COALESCE(?, score),
        human_mode = COALESCE(?, human_mode),
        email = COALESCE(?, email)
      WHERE id = ?
    `).run(name, company, channel, status, score, hm, email !== undefined ? email : null, req.params.id);
        // Update tags if provided
        if (tags && Array.isArray(tags)) {
            db.prepare('DELETE FROM lead_tags WHERE lead_id = ?').run(req.params.id);
            const tagStmt = db.prepare('INSERT INTO lead_tags (lead_id, tag) VALUES (?, ?)');
            for (const tag of tags) {
                tagStmt.run(req.params.id, tag);
            }
        }
        res.json({ success: true });
    }
    catch (error) {
        console.error('Update lead error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// DELETE /api/leads/:id
router.delete('/:id', (req, res) => {
    try {
        const db = getDb();
        const effectiveUserId = getEffectiveUserId(req);
        db.prepare('DELETE FROM leads WHERE id = ? AND user_id = ?').run(req.params.id, effectiveUserId);
        res.json({ success: true });
    }
    catch (error) {
        console.error('Delete lead error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// POST /api/leads/:id/messages
router.post('/:id/messages', (req, res) => {
    try {
        const db = getDb();
        const effectiveUserId = getEffectiveUserId(req);
        const lead = db.prepare('SELECT id FROM leads WHERE id = ? AND user_id = ?').get(req.params.id, effectiveUserId);
        if (!lead) {
            res.status(404).json({ error: 'Lead no encontrado' });
            return;
        }
        const { role, content, source } = req.body;
        const result = db.prepare('INSERT INTO messages (lead_id, role, content, source) VALUES (?, ?, ?, ?)').run(req.params.id, role, content, source || 'bot');
        db.prepare("UPDATE leads SET last_activity_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(req.params.id);
        const msg = db.prepare('SELECT * FROM messages WHERE id = ?').get(result.lastInsertRowid);
        res.status(201).json(msg);
    }
    catch (error) {
        console.error('Add message error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// GET /api/leads/:id/messages
router.get('/:id/messages', (req, res) => {
    try {
        const db = getDb();
        const effectiveUserId = getEffectiveUserId(req);
        const lead = db.prepare('SELECT id FROM leads WHERE id = ? AND user_id = ?').get(req.params.id, effectiveUserId);
        if (!lead) {
            res.status(404).json({ error: 'Lead no encontrado' });
            return;
        }
        const messages = db.prepare('SELECT * FROM messages WHERE lead_id = ? ORDER BY created_at ASC').all(req.params.id);
        res.json(messages);
    }
    catch (error) {
        console.error('Get messages error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// DELETE /api/leads/:id/messages/:messageId
router.delete('/:id/messages/:messageId', (req, res) => {
    try {
        const db = getDb();
        const effectiveUserId = getEffectiveUserId(req);
        const lead = db.prepare('SELECT id FROM leads WHERE id = ? AND user_id = ?').get(req.params.id, effectiveUserId);
        if (!lead) {
            res.status(404).json({ error: 'Lead no encontrado' });
            return;
        }
        const msg = db.prepare('SELECT id, source FROM messages WHERE id = ? AND lead_id = ?').get(req.params.messageId, req.params.id);
        if (!msg) {
            res.status(404).json({ error: 'Mensaje no encontrado' });
            return;
        }
        if (msg.source !== 'human') {
            res.status(403).json({ error: 'Solo se pueden eliminar mensajes del operador humano' });
            return;
        }
        db.prepare('DELETE FROM messages WHERE id = ?').run(req.params.messageId);
        res.json({ success: true });
    }
    catch (error) {
        console.error('Delete message error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// PATCH /api/leads/:id/messages/:messageId
router.patch('/:id/messages/:messageId', (req, res) => {
    try {
        const db = getDb();
        const effectiveUserId = getEffectiveUserId(req);
        const lead = db.prepare('SELECT id FROM leads WHERE id = ? AND user_id = ?').get(req.params.id, effectiveUserId);
        if (!lead) {
            res.status(404).json({ error: 'Lead no encontrado' });
            return;
        }
        const msg = db.prepare('SELECT id, source FROM messages WHERE id = ? AND lead_id = ?').get(req.params.messageId, req.params.id);
        if (!msg) {
            res.status(404).json({ error: 'Mensaje no encontrado' });
            return;
        }
        if (msg.source !== 'human') {
            res.status(403).json({ error: 'Solo se pueden editar mensajes del operador humano' });
            return;
        }
        const { content } = req.body;
        if (!content || typeof content !== 'string') {
            res.status(400).json({ error: 'Contenido inválido' });
            return;
        }
        db.prepare('UPDATE messages SET content = ? WHERE id = ?').run(content.trim(), req.params.messageId);
        const updated = db.prepare('SELECT * FROM messages WHERE id = ?').get(req.params.messageId);
        res.json(updated);
    }
    catch (error) {
        console.error('Update message error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// PUT /api/leads/:id/insights
router.put('/:id/insights', (req, res) => {
    try {
        const db = getDb();
        const { demographics, interests, painPoints, needs, opportunities, buyingIntent, platformParams } = req.body;
        const existing = db.prepare('SELECT id FROM lead_insights WHERE lead_id = ?').get(req.params.id);
        if (existing) {
            db.prepare(`
        UPDATE lead_insights SET
          demographics = COALESCE(?, demographics),
          interests = COALESCE(?, interests),
          pain_points = COALESCE(?, pain_points),
          needs = COALESCE(?, needs),
          opportunities = COALESCE(?, opportunities),
          buying_intent = COALESCE(?, buying_intent),
          platform_params = COALESCE(?, platform_params)
        WHERE lead_id = ?
      `).run(demographics, interests ? JSON.stringify(interests) : null, painPoints ? JSON.stringify(painPoints) : null, needs ? JSON.stringify(needs) : null, opportunities ? JSON.stringify(opportunities) : null, buyingIntent, platformParams ? JSON.stringify(platformParams) : null, req.params.id);
        }
        else {
            db.prepare(`
        INSERT INTO lead_insights (lead_id, demographics, interests, pain_points, needs, opportunities, buying_intent, platform_params)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(req.params.id, demographics || 'Sin datos', JSON.stringify(interests || []), JSON.stringify(painPoints || []), JSON.stringify(needs || []), JSON.stringify(opportunities || []), buyingIntent || 'Desconocida', JSON.stringify(platformParams || {}));
        }
        res.json({ success: true });
    }
    catch (error) {
        console.error('Update insights error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// POST /api/leads/:id/verify-payment
// Operator verifies payment → clears pending state, resumes AI, sends confirmation via WhatsApp
router.post('/:id/verify-payment', async (req, res) => {
    try {
        const db = getDb();
        const leadId = parseInt(req.params.id);
        const effectiveUserId = getEffectiveUserId(req);
        const lead = db.prepare('SELECT * FROM leads WHERE id = ? AND user_id = ?').get(leadId, effectiveUserId);
        if (!lead) {
            res.status(404).json({ error: 'Lead no encontrado.' });
            return;
        }
        if (!lead.payment_pending) {
            res.status(400).json({ error: 'Este lead no tiene un pago pendiente de verificación.' });
            return;
        }
        let pagoData = {};
        try {
            pagoData = JSON.parse(lead.payment_pending);
        }
        catch { /* use empty */ }
        // 1. Clear payment state, resume AI
        db.prepare('UPDATE leads SET payment_pending = NULL, pending_booking = NULL, human_mode = 0, status = \'Cerrado Ganado\', score = 100 WHERE id = ?')
            .run(leadId);
        // 2. Create calendar event if there's a booking date
        let bookingCreated = false;
        if (pagoData.fecha) {
            try {
                const startDt = `${pagoData.fecha}T${pagoData.hora_inicio || '10:00'}:00`;
                const endDt = `${pagoData.fecha}T${pagoData.hora_fin || '11:00'}:00`;
                db.prepare(`
          INSERT INTO calendar_events (user_id, lead_id, title, description, start_datetime, end_datetime, type, color)
          VALUES (?, ?, ?, ?, ?, ?, 'appointment', '#10b981')
        `).run(effectiveUserId, leadId, pagoData.concepto || `Reserva – ${lead.name}`, `Pago verificado por operador. Monto: $${(pagoData.monto || 0).toLocaleString('es-CL')} CLP.`, startDt, endDt);
                bookingCreated = true;
                console.log(`[VerifyPayment] Calendar event created for lead ${leadId}: ${pagoData.fecha}`);
            }
            catch (calErr) {
                console.error('[VerifyPayment] Calendar event error:', calErr.message);
            }
        }
        // 3. Get conversation history for AI context
        const history = db.prepare('SELECT role, content FROM messages WHERE lead_id = ? ORDER BY created_at ASC').all(leadId)
            .filter((m) => m.content && !m.content.startsWith('[PAGO_VERIFICADO_OPERADOR]'));
        // 4. Build confirmation message via AI (if WhatsApp phone exists and OpenAI is configured)
        let aiMessage = '';
        const config = lead.phone_number
            ? db.prepare('SELECT * FROM whatsapp_configs WHERE user_id = ? AND enabled = 1').get(effectiveUserId)
            : null;
        if (config && lead.phone_number) {
            try {
                const kbRow = db.prepare('SELECT * FROM knowledge_base WHERE user_id = ?').get(effectiveUserId);
                const openaiKey = db.prepare("SELECT value FROM global_settings WHERE key = 'openai_api_key'").get()?.value || process.env.OPENAI_API_KEY;
                if (openaiKey) {
                    const openai = new OpenAI({ apiKey: openaiKey });
                    const agentName = kbRow?.agent_name || 'Agente';
                    const sysPrompt = kbRow?.system_prompt || '';
                    const paymentContext = [
                        `El operador acaba de verificar manualmente el pago del cliente.`,
                        pagoData.monto ? `Monto pagado: $${Number(pagoData.monto).toLocaleString('es-CL')} CLP.` : '',
                        pagoData.concepto ? `Concepto: ${pagoData.concepto}.` : '',
                        bookingCreated ? `La reserva para el ${pagoData.fecha} ha sido confirmada en el calendario.` : '',
                        `Debes responder al cliente confirmando que su pago fue recibido y verificado.`,
                        bookingCreated
                            ? `Confirma la cita para el ${pagoData.fecha}${pagoData.hora_inicio ? ' a las ' + pagoData.hora_inicio + ' hrs' : ''}. Sé entusiasta. Luego pídele su correo electrónico para enviarle la confirmación y los detalles de la reserva. No cierres la venta hasta haber enviado esa información a su correo.`
                            : `Agradece su compra de forma cálida. Luego pídele su correo electrónico para enviarle los detalles de la compra. No cierres la venta hasta haber enviado esa información a su correo.`,
                    ].filter(Boolean).join(' ');
                    const systemInstruction = [
                        sysPrompt || `Eres ${agentName}, agente de ventas.`,
                        paymentContext,
                        'Responde en 1-2 párrafos cortos, tono cálido y entusiasta. No uses markdown. No menciones que eres una IA.',
                    ].join('\n\n');
                    const messagesForAI = [
                        ...history.slice(-10).map((m) => ({ role: m.role, content: m.content })),
                        { role: 'user', content: '[PAGO_VERIFICADO_OPERADOR: el operador confirmó que el pago fue recibido]' },
                    ];
                    const completion = await openai.chat.completions.create({
                        model: 'gpt-4o-mini',
                        messages: [{ role: 'system', content: systemInstruction }, ...messagesForAI],
                        max_tokens: 300,
                        temperature: 0.7,
                    });
                    aiMessage = completion.choices[0]?.message?.content?.trim() || '';
                    // Strip robotic phrases
                    aiMessage = aiMessage.replace(/como (asistente|agente) (virtual|ia)[^.!?\n]*/gi, '').trim();
                }
            }
            catch (aiErr) {
                console.error('[VerifyPayment] AI generation error:', aiErr.message);
            }
        }
        // Fallback message if AI failed or no API key
        if (!aiMessage) {
            const montoStr = pagoData.monto ? `$${Number(pagoData.monto).toLocaleString('es-CL')} CLP` : 'tu pago';
            aiMessage = bookingCreated
                ? `✅ ¡Hemos verificado tu pago de ${montoStr}! Tu reserva para el ${pagoData.fecha} está confirmada. 🎉 Para enviarte todos los detalles, ¿me podrías indicar tu correo electrónico?`
                : `✅ ¡Hemos verificado tu pago de ${montoStr}! Muchas gracias por tu compra. 🙌 Para enviarte los detalles, ¿me podrías indicar tu correo electrónico?`;
        }
        // 5. Save system log + AI message to DB
        db.prepare('INSERT INTO messages (lead_id, role, content) VALUES (?, ?, ?)').run(leadId, 'system', '[PAGO_VERIFICADO_OPERADOR]');
        db.prepare('INSERT INTO messages (lead_id, role, content) VALUES (?, ?, ?)').run(leadId, 'assistant', aiMessage);
        // 6. Send via WhatsApp if configured
        let waSent = false;
        if (config && lead.phone_number) {
            try {
                const waUrl = `https://graph.facebook.com/v21.0/${config.phone_number_id}/messages`;
                const waResp = await fetch(waUrl, {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${config.access_token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ messaging_product: 'whatsapp', to: lead.phone_number, type: 'text', text: { body: aiMessage } }),
                });
                waSent = waResp.ok;
                if (!waResp.ok) {
                    const waErr = await waResp.json().catch(() => ({}));
                    console.error('[VerifyPayment] WhatsApp send error:', JSON.stringify(waErr));
                }
            }
            catch (waErr) {
                console.error('[VerifyPayment] WhatsApp error:', waErr.message);
            }
        }
        // 7. Success notification
        db.prepare('INSERT INTO notifications (user_id, type, title, message, lead_id) VALUES (?, ?, ?, ?, ?)')
            .run(effectiveUserId, 'success', '✅ Pago verificado', `Pago de ${lead.name} verificado. ${bookingCreated ? 'Reserva confirmada en el calendario. ' : ''}El agente IA reanudó la conversación.`, leadId);
        console.log(`[VerifyPayment] Lead ${leadId} — payment verified, AI resumed${bookingCreated ? ', booking created' : ''}${waSent ? ', WA sent' : ''}`);
        res.json({ success: true, aiMessage, bookingCreated, waSent });
    }
    catch (error) {
        console.error('[VerifyPayment] Error:', error);
        res.status(500).json({ error: 'Error interno: ' + error.message });
    }
});
// GET /api/leads/:id/notes
router.get('/:id/notes', (req, res) => {
    try {
        const db = getDb();
        const notes = db.prepare(`SELECT n.*, u.name as author_name FROM lead_notes n LEFT JOIN users u ON u.id = n.user_id WHERE n.lead_id = ? AND n.user_id = ? ORDER BY n.created_at DESC`).all(req.params.id, req.userId);
        res.json(notes);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// POST /api/leads/:id/notes
router.post('/:id/notes', (req, res) => {
    try {
        const db = getDb();
        const { content } = req.body;
        if (!content?.trim())
            return res.status(400).json({ error: 'Contenido requerido' });
        const result = db.prepare(`INSERT INTO lead_notes (lead_id, user_id, content) VALUES (?, ?, ?)`).run(req.params.id, req.userId, content.trim());
        const note = db.prepare(`SELECT n.*, u.name as author_name FROM lead_notes n LEFT JOIN users u ON u.id = n.user_id WHERE n.id = ?`).get(result.lastInsertRowid);
        res.status(201).json(note);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// DELETE /api/leads/:id/notes/:noteId
router.delete('/:id/notes/:noteId', (req, res) => {
    try {
        const db = getDb();
        db.prepare(`DELETE FROM lead_notes WHERE id = ? AND user_id = ?`).run(req.params.noteId, req.userId);
        res.json({ success: true });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// PATCH /api/leads/:id/assign
router.patch('/:id/assign', (req, res) => {
    try {
        const db = getDb();
        const effectiveUserId = getEffectiveUserId(req);
        const { assigned_to } = req.body; // null to unassign, or user id
        const lead = db.prepare('SELECT id FROM leads WHERE id = ? AND user_id = ?').get(req.params.id, effectiveUserId);
        if (!lead)
            return res.status(404).json({ error: 'Lead no encontrado' });
        // Validate assigned_to user belongs to this business
        if (assigned_to !== null && assigned_to !== undefined) {
            const validUser = db.prepare('SELECT id FROM users WHERE id = ? AND (id = ? OR parent_user_id = ?)').get(assigned_to, effectiveUserId, effectiveUserId);
            if (!validUser)
                return res.status(400).json({ error: 'Agente no válido' });
        }
        db.prepare('UPDATE leads SET assigned_to = ?, updated_at = datetime(\'now\') WHERE id = ?').run(assigned_to ?? null, req.params.id);
        // Notify the assigned agent by email
        if (assigned_to) {
            try {
                const agent = db.prepare('SELECT name, email FROM users WHERE id = ?').get(assigned_to);
                const leadInfo = db.prepare('SELECT name, phone FROM leads WHERE id = ?').get(req.params.id);
                const owner = db.prepare('SELECT name FROM users WHERE id = ?').get(effectiveUserId);
                if (agent?.email && leadInfo) {
                    const subject = `📱 Nuevo lead asignado: ${leadInfo.name || leadInfo.phone}`;
                    const html = `
            <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:12px">
              <h2 style="color:#4f46e5;margin:0 0 8px">Nuevo lead asignado</h2>
              <p style="color:#475569;margin:0 0 16px">Hola <strong>${agent.name}</strong>, se te asignó un nuevo contacto en Sellia.</p>
              <div style="background:#fff;border-radius:8px;padding:16px;border:1px solid #e2e8f0;margin-bottom:16px">
                <p style="margin:0 0 6px;color:#64748b;font-size:13px">Nombre</p>
                <p style="margin:0;color:#0f172a;font-weight:600">${leadInfo.name || '—'}</p>
                ${leadInfo.phone ? `<p style="margin:8px 0 0;color:#64748b;font-size:13px">Teléfono</p><p style="margin:0;color:#0f172a">${leadInfo.phone}</p>` : ''}
              </div>
              <p style="color:#94a3b8;font-size:12px;margin:0">Asignado por ${owner?.name || 'el sistema'} · Sellia CRM</p>
            </div>`;
                    sendEmail(agent.email, subject, html, effectiveUserId).catch(() => { });
                }
            }
            catch (_) { }
        }
        res.json({ success: true });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
export default router;
