import { Router } from 'express';
import { getDb } from '../db.js';
import crypto from 'crypto';
import { sendEmail, getCustomTemplate, renderTemplate, bookingEmailHtml, saleEmailHtml, humanEscalationEmailHtml, newLeadEmailHtml } from '../lib/email.js';
const router = Router();
// GET /api/settings/agent-name — returns the AI agent name for the logged-in user
router.get('/agent-name', (req, res) => {
    try {
        const db = getDb();
        const row = db.prepare('SELECT agent_name FROM knowledge_base WHERE user_id = ?').get(req.userId);
        res.json({ agentName: row?.agent_name || 'Agente IA' });
    }
    catch (error) {
        res.json({ agentName: 'Agente IA' });
    }
});
// --- Team Members ---
// GET /api/settings/team
router.get('/team', (req, res) => {
    try {
        const db = getDb();
        const members = db.prepare('SELECT * FROM team_members WHERE user_id = ?').all(req.userId);
        res.json(members);
    }
    catch (error) {
        console.error('Get team error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// POST /api/settings/team
router.post('/team', (req, res) => {
    try {
        const { name, email, role } = req.body;
        const db = getDb();
        const result = db.prepare('INSERT INTO team_members (user_id, name, email, role, status) VALUES (?, ?, ?, ?, ?)').run(req.userId, name || '', email, role || 'Ventas', 'Invitado');
        const member = db.prepare('SELECT * FROM team_members WHERE id = ?').get(result.lastInsertRowid);
        // Log activity
        db.prepare('INSERT INTO activity_logs (user_id, actor, action, action_color, details) VALUES (?, ?, ?, ?, ?)').run(req.userId, 'Admin', 'Invitó Usuario', 'amber', `Invitó a "${email}" con rol ${role || 'Ventas'}`);
        res.status(201).json(member);
    }
    catch (error) {
        console.error('Add team member error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// PUT /api/settings/team/:id
router.put('/team/:id', (req, res) => {
    try {
        const { role, status } = req.body;
        const db = getDb();
        db.prepare('UPDATE team_members SET role = COALESCE(?, role), status = COALESCE(?, status) WHERE id = ? AND user_id = ?')
            .run(role, status, req.params.id, req.userId);
        res.json({ success: true });
    }
    catch (error) {
        console.error('Update team member error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// DELETE /api/settings/team/:id
router.delete('/team/:id', (req, res) => {
    try {
        const db = getDb();
        db.prepare('DELETE FROM team_members WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
        res.json({ success: true });
    }
    catch (error) {
        console.error('Delete team member error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// --- Activity Logs ---
// GET /api/settings/activity-logs
router.get('/activity-logs', (req, res) => {
    try {
        const db = getDb();
        const { user, action } = req.query;
        let query = 'SELECT * FROM activity_logs WHERE user_id = ?';
        const params = [req.userId];
        if (user && user !== 'Todos los usuarios') {
            query += ' AND actor = ?';
            params.push(user);
        }
        if (action && action !== 'Todas las acciones') {
            query += ' AND action = ?';
            params.push(action);
        }
        query += ' ORDER BY created_at DESC LIMIT 100';
        const logs = db.prepare(query).all(...params);
        res.json(logs);
    }
    catch (error) {
        console.error('Get activity logs error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// --- API Keys ---
// GET /api/settings/api-keys
router.get('/api-keys', (req, res) => {
    try {
        const db = getDb();
        const keys = db.prepare('SELECT id, name, key_prefix, last_used, created_at FROM api_keys WHERE user_id = ?').all(req.userId);
        res.json(keys);
    }
    catch (error) {
        console.error('Get API keys error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// POST /api/settings/api-keys
router.post('/api-keys', (req, res) => {
    try {
        const { name } = req.body;
        const rawKey = 'sk_live_' + crypto.randomBytes(24).toString('hex');
        const keyPrefix = rawKey.substring(0, 14) + '...' + rawKey.substring(rawKey.length - 4);
        const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
        const db = getDb();
        const result = db.prepare('INSERT INTO api_keys (user_id, name, key_prefix, key_hash) VALUES (?, ?, ?, ?)').run(req.userId, name || 'Nueva Key', keyPrefix, keyHash);
        res.status(201).json({
            id: result.lastInsertRowid,
            name: name || 'Nueva Key',
            key: rawKey, // Only shown once!
            key_prefix: keyPrefix,
        });
    }
    catch (error) {
        console.error('Create API key error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// DELETE /api/settings/api-keys/:id
router.delete('/api-keys/:id', (req, res) => {
    try {
        const db = getDb();
        db.prepare('DELETE FROM api_keys WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
        res.json({ success: true });
    }
    catch (error) {
        console.error('Delete API key error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// --- Notification Preferences ---
// GET /api/settings/notification-prefs
router.get('/notification-prefs', (req, res) => {
    try {
        const db = getDb();
        const prefs = db.prepare('SELECT * FROM notification_prefs WHERE user_id = ?').get(req.userId);
        if (!prefs) {
            res.json({ newLeadsEmail: true, dailySummary: true, billingAlerts: true, pushNotifications: false, bookingEmail: true, saleEmail: true, humanEmail: true, notifyEmail: '', newLeadNotifyEmail: '', bookingNotifyEmail: '', saleNotifyEmail: '', humanNotifyEmail: '' });
            return;
        }
        res.json({
            newLeadsEmail: !!prefs.new_leads_email,
            dailySummary: !!prefs.daily_summary,
            billingAlerts: !!prefs.billing_alerts,
            pushNotifications: !!prefs.push_notifications,
            bookingEmail: prefs.booking_email !== undefined ? !!prefs.booking_email : true,
            saleEmail: prefs.sale_email !== undefined ? !!prefs.sale_email : true,
            humanEmail: prefs.human_email !== undefined ? !!prefs.human_email : true,
            paymentEmail: prefs.payment_email !== undefined ? !!prefs.payment_email : true,
            notifyEmail: prefs.notify_email || '',
            newLeadNotifyEmail: prefs.new_lead_notify_email || '',
            bookingNotifyEmail: prefs.booking_notify_email || '',
            saleNotifyEmail: prefs.sale_notify_email || '',
            humanNotifyEmail: prefs.human_notify_email || '',
            paymentNotifyEmail: prefs.payment_notify_email || '',
        });
    }
    catch (error) {
        console.error('Get notification prefs error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// PUT /api/settings/notification-prefs
router.put('/notification-prefs', (req, res) => {
    try {
        const { newLeadsEmail, dailySummary, billingAlerts, pushNotifications, bookingEmail, saleEmail, humanEmail, paymentEmail, notifyEmail, weekly_summary, weekly_summary_email, newLeadNotifyEmail, bookingNotifyEmail, saleNotifyEmail, humanNotifyEmail, paymentNotifyEmail } = req.body;
        const db = getDb();
        const existing = db.prepare('SELECT id FROM notification_prefs WHERE user_id = ?').get(req.userId);
        if (existing) {
            db.prepare(`
        UPDATE notification_prefs SET
          new_leads_email = COALESCE(?, new_leads_email),
          daily_summary = COALESCE(?, daily_summary),
          billing_alerts = COALESCE(?, billing_alerts),
          push_notifications = COALESCE(?, push_notifications),
          booking_email = COALESCE(?, booking_email),
          sale_email = COALESCE(?, sale_email),
          human_email = COALESCE(?, human_email),
          payment_email = COALESCE(?, payment_email),
          notify_email = COALESCE(?, notify_email),
          weekly_summary = COALESCE(?, weekly_summary),
          weekly_summary_email = COALESCE(?, weekly_summary_email),
          new_lead_notify_email = COALESCE(?, new_lead_notify_email),
          booking_notify_email = COALESCE(?, booking_notify_email),
          sale_notify_email = COALESCE(?, sale_notify_email),
          human_notify_email = COALESCE(?, human_notify_email),
          payment_notify_email = COALESCE(?, payment_notify_email)
        WHERE user_id = ?
      `).run(newLeadsEmail !== undefined ? (newLeadsEmail ? 1 : 0) : null, dailySummary !== undefined ? (dailySummary ? 1 : 0) : null, billingAlerts !== undefined ? (billingAlerts ? 1 : 0) : null, pushNotifications !== undefined ? (pushNotifications ? 1 : 0) : null, bookingEmail !== undefined ? (bookingEmail ? 1 : 0) : null, saleEmail !== undefined ? (saleEmail ? 1 : 0) : null, humanEmail !== undefined ? (humanEmail ? 1 : 0) : null, paymentEmail !== undefined ? (paymentEmail ? 1 : 0) : null, notifyEmail !== undefined ? notifyEmail : null, weekly_summary !== undefined ? (weekly_summary ? 1 : 0) : null, weekly_summary_email !== undefined ? weekly_summary_email : null, newLeadNotifyEmail !== undefined ? newLeadNotifyEmail : null, bookingNotifyEmail !== undefined ? bookingNotifyEmail : null, saleNotifyEmail !== undefined ? saleNotifyEmail : null, humanNotifyEmail !== undefined ? humanNotifyEmail : null, paymentNotifyEmail !== undefined ? paymentNotifyEmail : null, req.userId);
        }
        else {
            db.prepare('INSERT INTO notification_prefs (user_id, new_leads_email, daily_summary, billing_alerts, push_notifications, booking_email, sale_email, human_email, notify_email, weekly_summary, weekly_summary_email, new_lead_notify_email, booking_notify_email, sale_notify_email, human_notify_email) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(req.userId, newLeadsEmail !== false ? 1 : 0, dailySummary !== false ? 1 : 0, billingAlerts !== false ? 1 : 0, pushNotifications ? 1 : 0, bookingEmail !== false ? 1 : 0, saleEmail !== false ? 1 : 0, humanEmail !== false ? 1 : 0, notifyEmail || '', weekly_summary !== undefined ? (weekly_summary ? 1 : 0) : 1, weekly_summary_email || '', newLeadNotifyEmail || '', bookingNotifyEmail || '', saleNotifyEmail || '', humanNotifyEmail || '');
        }
        res.json({ success: true });
    }
    catch (error) {
        console.error('Update notification prefs error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// --- SMTP Config ---
// GET /api/settings/smtp
router.get('/smtp', (_req, res) => {
    try {
        const db = getDb();
        const get = (key) => db.prepare('SELECT value FROM global_settings WHERE key = ?').get(key)?.value || '';
        res.json({
            host: get('smtp_host'),
            port: get('smtp_port') || '587',
            secure: get('smtp_secure') === '1',
            user: get('smtp_user'),
            pass: get('smtp_pass') ? '••••••••' : '',
            fromName: get('smtp_from_name'),
            fromEmail: get('smtp_from_email'),
            enabled: get('smtp_enabled') === '1',
        });
    }
    catch (error) {
        console.error('Get SMTP config error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// PUT /api/settings/smtp
router.put('/smtp', (req, res) => {
    try {
        const { host, port, secure, user, pass, fromName, fromEmail, enabled } = req.body;
        const db = getDb();
        const set = (key, value) => {
            db.prepare("INSERT INTO global_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
        };
        if (host !== undefined)
            set('smtp_host', host);
        if (port !== undefined)
            set('smtp_port', String(port));
        if (secure !== undefined)
            set('smtp_secure', secure ? '1' : '0');
        if (user !== undefined)
            set('smtp_user', user);
        // Only update pass if a real value provided (not the masked placeholder)
        if (pass !== undefined && pass !== '••••••••')
            set('smtp_pass', pass);
        if (fromName !== undefined)
            set('smtp_from_name', fromName);
        if (fromEmail !== undefined)
            set('smtp_from_email', fromEmail);
        if (enabled !== undefined)
            set('smtp_enabled', enabled ? '1' : '0');
        res.json({ success: true });
    }
    catch (error) {
        console.error('Update SMTP config error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// POST /api/settings/smtp/test
router.post('/smtp/test', async (req, res) => {
    try {
        const { to } = req.body;
        if (!to || !to.includes('@')) {
            res.status(400).json({ error: 'Ingresa un email de destino válido para la prueba.' });
            return;
        }
        const { sendEmail, getSmtpConfig } = await import('../lib/email.js');
        const config = getSmtpConfig();
        if (!config) {
            res.status(400).json({ error: 'SMTP no configurado o deshabilitado. Guarda la configuración primero.' });
            return;
        }
        const ok = await sendEmail(to, '✅ Email de prueba - Sellia', `<div style="font-family:Arial,sans-serif;padding:24px;max-width:480px">
        <h2 style="color:#6366f1">✅ SMTP funcionando</h2>
        <p>El servidor de email de <strong>Sellia</strong> está correctamente configurado.</p>
        <p style="color:#64748b;font-size:13px">Enviado desde: <strong>${config.fromEmail}</strong> vía <strong>${config.host}:${config.port}</strong></p>
      </div>`);
        if (ok) {
            res.json({ success: true, message: `✓ Email enviado a ${to}` });
        }
        else {
            res.status(500).json({ error: 'No se pudo enviar. Verifica host, puerto, usuario y contraseña SMTP.' });
        }
    }
    catch (error) {
        console.error('SMTP test error:', error);
        res.status(500).json({ error: error.message || 'Error interno' });
    }
});
// --- Meta Ads OAuth Config ---
// GET /api/settings/meta-ads
router.get('/meta-ads', (_req, res) => {
    try {
        const db = getDb();
        const get = (key) => db.prepare('SELECT value FROM global_settings WHERE key = ?').get(key)?.value || '';
        const appId = get('meta_app_id');
        const appSecret = get('meta_app_secret');
        res.json({
            app_id: appId,
            app_secret: appSecret ? '••••••••' : '',
            redirect_uri: get('meta_redirect_uri'),
            configured: !!(appId && appSecret),
        });
    }
    catch (error) {
        console.error('Get Meta Ads config error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// PUT /api/settings/meta-ads
router.put('/meta-ads', (req, res) => {
    try {
        const { app_id, app_secret, redirect_uri } = req.body;
        const db = getDb();
        const set = (key, value) => {
            db.prepare("INSERT INTO global_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
        };
        if (app_id !== undefined)
            set('meta_app_id', app_id.trim());
        if (app_secret !== undefined && app_secret !== '••••••••')
            set('meta_app_secret', app_secret.trim());
        if (redirect_uri !== undefined)
            set('meta_redirect_uri', redirect_uri.trim());
        res.json({ success: true });
    }
    catch (error) {
        console.error('Update Meta Ads config error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// --- AI Config (OpenAI API Key) ---
// GET /api/settings/ai-config
router.get('/ai-config', (req, res) => {
    try {
        const db = getDb();
        const row = db.prepare('SELECT openai_api_key FROM user_features WHERE user_id = ?').get(req.userId);
        const key = row?.openai_api_key;
        res.json({
            hasKey: !!key,
            keyPreview: key ? key.substring(0, 7) + '...' + key.substring(key.length - 4) : null,
        });
    }
    catch (error) {
        console.error('Get AI config error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// PUT /api/settings/ai-config
router.put('/ai-config', (req, res) => {
    try {
        const { geminiApiKey, openaiApiKey } = req.body;
        const key = openaiApiKey || geminiApiKey; // accept both field names
        const db = getDb();
        const existing = db.prepare('SELECT user_id FROM user_features WHERE user_id = ?').get(req.userId);
        if (existing) {
            db.prepare('UPDATE user_features SET openai_api_key = ? WHERE user_id = ?').run(key || null, req.userId);
        }
        else {
            db.prepare('INSERT INTO user_features (user_id, openai_api_key) VALUES (?, ?)').run(req.userId, key || null);
        }
        res.json({ success: true });
    }
    catch (error) {
        console.error('Update AI config error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// ─── Email Templates ─────────────────────────────────────────────────────────
const SYSTEM_TYPES = ['sale_client', 'sale_admin', 'booking_client', 'booking_admin', 'new_lead_admin', 'human_escalation'];
// GET /api/settings/email-templates
router.get('/email-templates', (req, res) => {
    try {
        const db = getDb();
        const rows = db.prepare('SELECT type, subject, html_body, label, enabled FROM email_templates WHERE user_id = ?').all(req.userId);
        const map = {};
        for (const r of rows)
            map[r.type] = { subject: r.subject, html_body: r.html_body, label: r.label || null, enabled: r.enabled !== 0 };
        res.json(map);
    }
    catch (err) {
        console.error('Get email templates error:', err);
        res.status(500).json({ error: 'Error interno' });
    }
});
// POST /api/settings/email-templates — create a new custom template
router.post('/email-templates', (req, res) => {
    try {
        const { label } = req.body;
        if (!label || !label.trim()) {
            res.status(400).json({ error: 'El nombre de la plantilla es requerido' });
            return;
        }
        // Generate a stable slug from the label
        const type = 'custom_' + label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) + '_' + Date.now();
        const db = getDb();
        db.prepare(`
      INSERT INTO email_templates (user_id, type, subject, html_body, label, updated_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
    `).run(req.userId, type, '', '', label.trim());
        res.json({ success: true, type });
    }
    catch (err) {
        console.error('Create custom template error:', err);
        res.status(500).json({ error: 'Error interno' });
    }
});
// PUT /api/settings/email-templates/:type
router.put('/email-templates/:type', (req, res) => {
    try {
        const { type } = req.params;
        const { subject, html_body, label, enabled } = req.body;
        // Allow system types or custom_ prefixed types owned by this user
        const isSystem = SYSTEM_TYPES.includes(type);
        const isCustom = type.startsWith('custom_');
        if (!isSystem && !isCustom) {
            res.status(400).json({ error: 'Tipo de plantilla inválido' });
            return;
        }
        const db = getDb();
        const enabledVal = enabled === false ? 0 : 1;
        db.prepare(`
      INSERT INTO email_templates (user_id, type, subject, html_body, label, enabled, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(user_id, type) DO UPDATE SET
        subject = excluded.subject,
        html_body = excluded.html_body,
        label = COALESCE(excluded.label, label),
        enabled = excluded.enabled,
        updated_at = excluded.updated_at
    `).run(req.userId, type, subject || '', html_body || '', label || null, enabledVal);
        res.json({ success: true });
    }
    catch (err) {
        console.error('Save email template error:', err);
        res.status(500).json({ error: 'Error interno' });
    }
});
// PATCH /api/settings/email-templates/:type/toggle — enable or disable a template without changing its content
router.patch('/email-templates/:type/toggle', (req, res) => {
    try {
        const { type } = req.params;
        const { enabled } = req.body;
        const isSystem = SYSTEM_TYPES.includes(type);
        const isCustom = type.startsWith('custom_');
        if (!isSystem && !isCustom) {
            res.status(400).json({ error: 'Tipo de plantilla inválido' });
            return;
        }
        const db = getDb();
        const enabledVal = enabled ? 1 : 0;
        db.prepare(`
      INSERT INTO email_templates (user_id, type, subject, html_body, enabled, updated_at)
      VALUES (?, ?, '', '', ?, datetime('now'))
      ON CONFLICT(user_id, type) DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at
    `).run(req.userId, type, enabledVal);
        res.json({ success: true });
    }
    catch (err) {
        res.status(500).json({ error: 'Error interno' });
    }
});
// DELETE /api/settings/email-templates/:type
// System types: resets to default (deletes customization). Custom types: deletes entirely.
router.delete('/email-templates/:type', (req, res) => {
    try {
        const db = getDb();
        db.prepare('DELETE FROM email_templates WHERE user_id = ? AND type = ?').run(req.userId, req.params.type);
        res.json({ success: true });
    }
    catch (err) {
        res.status(500).json({ error: 'Error interno' });
    }
});
// POST /api/settings/email-templates/:type/test — send a test email for this template
router.post('/email-templates/:type/test', async (req, res) => {
    try {
        const { type } = req.params;
        const db = getDb();
        const prefs = db.prepare('SELECT * FROM notification_prefs WHERE user_id = ?').get(req.userId);
        const toEmail = prefs?.notify_email || '';
        if (!toEmail) {
            res.status(400).json({ error: 'Configura primero el email de notificaciones en preferencias.' });
            return;
        }
        const userRow = db.prepare('SELECT company FROM users WHERE id = ?').get(req.userId);
        const sampleVars = {
            leadName: 'María González',
            phone: '56912345678',
            fecha: new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
            horaInicio: '10:00',
            horaFin: '11:00',
            titulo: 'Consulta inicial',
            descripcion: 'Primera reunión de diagnóstico con el cliente.',
            monto: '$150.000 CLP',
            ubicacion: 'Oficina central, piso 3',
            personas: '2',
            company: userRow?.company || 'Tu Negocio',
            lastMessage: '¿Podrían contactarme para coordinar una visita?',
        };
        const custom = getCustomTemplate(req.userId, type);
        let subject;
        let html;
        if (custom) {
            subject = renderTemplate(custom.subject, sampleVars) + ' [PRUEBA]';
            html = renderTemplate(custom.html_body, sampleVars);
        }
        else {
            // Use default template for the type
            switch (type) {
                case 'booking_admin':
                case 'booking_client':
                    subject = `📅 Prueba — Cita confirmada con ${sampleVars.leadName}`;
                    html = bookingEmailHtml({ leadName: sampleVars.leadName, fecha: sampleVars.fecha, horaInicio: sampleVars.horaInicio, titulo: sampleVars.titulo, descripcion: sampleVars.descripcion, forAdmin: type === 'booking_admin' });
                    break;
                case 'sale_admin':
                case 'sale_client':
                    subject = `🎉 Prueba — Venta cerrada con ${sampleVars.leadName}`;
                    html = saleEmailHtml({ leadName: sampleVars.leadName, phone: sampleVars.phone, forAdmin: type === 'sale_admin', monto: sampleVars.monto, descripcion: sampleVars.descripcion });
                    break;
                case 'new_lead_admin':
                    subject = `📱 Prueba — Nuevo lead: ${sampleVars.leadName}`;
                    html = newLeadEmailHtml({ leadName: sampleVars.leadName, phone: sampleVars.phone, channel: 'WhatsApp' });
                    break;
                case 'human_escalation':
                    subject = `👤 Prueba — Chat derivado a humano: ${sampleVars.leadName}`;
                    html = humanEscalationEmailHtml({ leadName: sampleVars.leadName, phone: sampleVars.phone, lastMessage: sampleVars.lastMessage });
                    break;
                default:
                    // Custom templates: send with whatever is saved, or a generic fallback
                    subject = `📧 Prueba — ${type}`;
                    html = `<p>Plantilla personalizada de prueba.</p>`;
                    break;
            }
        }
        const sent = await sendEmail(toEmail, subject, html, req.userId);
        if (sent) {
            res.json({ success: true, to: toEmail });
        }
        else {
            res.status(500).json({ error: 'No se pudo enviar. Verifica que Gmail esté conectado o el SMTP configurado.' });
        }
    }
    catch (err) {
        console.error('Test email error:', err);
        res.status(500).json({ error: err.message || 'Error interno' });
    }
});
// ─── Interactive Menus CRUD ───────────────────────────────────────────────────
// GET /api/settings/interactive-menus
router.get('/interactive-menus', (req, res) => {
    try {
        const db = getDb();
        const menus = db.prepare('SELECT * FROM interactive_menus WHERE user_id = ? ORDER BY position ASC, id ASC').all(req.userId);
        res.json(menus.map((m) => ({ ...m, options: JSON.parse(m.options || '[]') })));
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// POST /api/settings/interactive-menus
router.post('/interactive-menus', (req, res) => {
    try {
        const { name, type, trigger_type, trigger_value, header_text, body_text, footer_text, button_label, options, enabled, position } = req.body;
        if (!name || !body_text || !options?.length) {
            res.status(400).json({ error: 'nombre, texto del cuerpo y al menos una opción son requeridos.' });
            return;
        }
        if (type === 'list' && options.length > 10) {
            res.status(400).json({ error: 'Los menús de lista permiten máximo 10 opciones.' });
            return;
        }
        if (type === 'buttons' && options.length > 3) {
            res.status(400).json({ error: 'Los menús de botones permiten máximo 3 opciones.' });
            return;
        }
        const db = getDb();
        const result = db.prepare(`
      INSERT INTO interactive_menus
        (user_id, name, type, trigger_type, trigger_value, header_text, body_text, footer_text, button_label, options, enabled, position)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(req.userId, name.trim(), type || 'list', trigger_type || 'keyword', trigger_value || '', header_text || '', body_text.trim(), footer_text || '', button_label || 'Elige una opción', JSON.stringify(options), enabled !== false ? 1 : 0, position ?? 0);
        const created = db.prepare('SELECT * FROM interactive_menus WHERE id = ?').get(result.lastInsertRowid);
        res.status(201).json({ ...created, options: JSON.parse(created.options) });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// PUT /api/settings/interactive-menus/:id
router.put('/interactive-menus/:id', (req, res) => {
    try {
        const { id } = req.params;
        const { name, type, trigger_type, trigger_value, header_text, body_text, footer_text, button_label, options, enabled, position } = req.body;
        const db = getDb();
        const existing = db.prepare('SELECT id FROM interactive_menus WHERE id = ? AND user_id = ?').get(id, req.userId);
        if (!existing) {
            res.status(404).json({ error: 'Menú no encontrado.' });
            return;
        }
        if (options && type === 'list' && options.length > 10) {
            res.status(400).json({ error: 'Máximo 10 opciones para listas.' });
            return;
        }
        if (options && type === 'buttons' && options.length > 3) {
            res.status(400).json({ error: 'Máximo 3 opciones para botones.' });
            return;
        }
        db.prepare(`
      UPDATE interactive_menus SET
        name = COALESCE(?, name),
        type = COALESCE(?, type),
        trigger_type = COALESCE(?, trigger_type),
        trigger_value = COALESCE(?, trigger_value),
        header_text = COALESCE(?, header_text),
        body_text = COALESCE(?, body_text),
        footer_text = COALESCE(?, footer_text),
        button_label = COALESCE(?, button_label),
        options = COALESCE(?, options),
        enabled = COALESCE(?, enabled),
        position = COALESCE(?, position)
      WHERE id = ? AND user_id = ?
    `).run(name?.trim() ?? null, type ?? null, trigger_type ?? null, trigger_value ?? null, header_text ?? null, body_text?.trim() ?? null, footer_text ?? null, button_label ?? null, options ? JSON.stringify(options) : null, enabled !== undefined ? (enabled ? 1 : 0) : null, position ?? null, id, req.userId);
        const updated = db.prepare('SELECT * FROM interactive_menus WHERE id = ?').get(id);
        res.json({ ...updated, options: JSON.parse(updated.options) });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// DELETE /api/settings/interactive-menus/:id
router.delete('/interactive-menus/:id', (req, res) => {
    try {
        const { id } = req.params;
        const db = getDb();
        const existing = db.prepare('SELECT id FROM interactive_menus WHERE id = ? AND user_id = ?').get(id, req.userId);
        if (!existing) {
            res.status(404).json({ error: 'Menú no encontrado.' });
            return;
        }
        db.prepare('DELETE FROM interactive_menus WHERE id = ? AND user_id = ?').run(id, req.userId);
        res.json({ success: true });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
export default router;
