import { Router } from 'express';
import { getDb } from '../db.js';
import { authMiddleware } from '../auth.js';
const router = Router();
function isAdmin(req) {
    const db = getDb();
    const user = db.prepare('SELECT role FROM users WHERE id = ?').get(req.actualUserId ?? req.userId);
    return ['superadmin', 'subadmin'].includes(user?.role);
}
// Enrich a DB row with frontend-expected fields
function enrichForm(form) {
    if (!form)
        return form;
    let fields = { name: true, email: false, phone: false, message: false };
    try {
        fields = JSON.parse(form.fields);
    }
    catch { }
    return {
        ...form,
        fields,
        // Add public_token so the embed code panel shows; use the form id as the identifier
        public_token: form.id ? `${form.id}` : null,
        active: form.active === 1 || form.active === true,
    };
}
// ── Business panel: Lead Capture Forms ──────────────────────────────────────
// GET /api/lead-capture/forms
router.get('/forms', authMiddleware, (req, res) => {
    try {
        const db = getDb();
        const forms = db.prepare('SELECT * FROM lead_capture_forms WHERE user_id = ? ORDER BY created_at DESC').all(req.userId);
        res.json(forms.map(enrichForm));
    }
    catch (error) {
        console.error('Get lead capture forms error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// POST /api/lead-capture/forms
router.post('/forms', authMiddleware, (req, res) => {
    try {
        const { name, headline, description, fields, greeting_message, initial_status, redirect_url, active } = req.body;
        if (!name?.trim()) {
            res.status(400).json({ error: 'El nombre es obligatorio' });
            return;
        }
        const db = getDb();
        const result = db.prepare(`
      INSERT INTO lead_capture_forms (user_id, name, headline, description, fields, greeting_message, initial_status, redirect_url, active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(req.userId, name.trim(), headline || '', description || '', JSON.stringify(fields || { name: true, email: false, phone: false, message: false }), greeting_message || '', initial_status || 'Nuevo', redirect_url || '', active !== false ? 1 : 0);
        const form = db.prepare('SELECT * FROM lead_capture_forms WHERE id = ?').get(result.lastInsertRowid);
        res.status(201).json(enrichForm(form));
    }
    catch (error) {
        console.error('Create lead capture form error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// PUT /api/lead-capture/forms/:id
router.put('/forms/:id', authMiddleware, (req, res) => {
    try {
        const { name, headline, description, fields, greeting_message, initial_status, redirect_url, active } = req.body;
        const db = getDb();
        const existing = db.prepare('SELECT id FROM lead_capture_forms WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
        if (!existing) {
            res.status(404).json({ error: 'Formulario no encontrado' });
            return;
        }
        db.prepare(`
      UPDATE lead_capture_forms SET
        name = COALESCE(?, name),
        headline = COALESCE(?, headline),
        description = COALESCE(?, description),
        fields = COALESCE(?, fields),
        greeting_message = COALESCE(?, greeting_message),
        initial_status = COALESCE(?, initial_status),
        redirect_url = COALESCE(?, redirect_url),
        active = COALESCE(?, active)
      WHERE id = ? AND user_id = ?
    `).run(name ?? null, headline ?? null, description ?? null, fields !== undefined ? JSON.stringify(fields) : null, greeting_message ?? null, initial_status ?? null, redirect_url ?? null, active !== undefined ? (active ? 1 : 0) : null, req.params.id, req.userId);
        const updated = db.prepare('SELECT * FROM lead_capture_forms WHERE id = ?').get(req.params.id);
        res.json(enrichForm(updated));
    }
    catch (error) {
        console.error('Update lead capture form error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// DELETE /api/lead-capture/forms/:id
router.delete('/forms/:id', authMiddleware, (req, res) => {
    try {
        const db = getDb();
        db.prepare('DELETE FROM lead_capture_forms WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
        res.json({ success: true });
    }
    catch (error) {
        console.error('Delete lead capture form error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// OPTIONS preflight for cross-origin widget requests
router.options('/form/:formId', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.sendStatus(204);
});
router.options('/submit/:formId', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.sendStatus(204);
});
// GET /api/lead-capture/form/:formId — PUBLIC: returns form config for the widget renderer
router.get('/form/:formId', (req, res) => {
    try {
        const db = getDb();
        const form = db.prepare('SELECT id, name, headline, description, fields, greeting_message, redirect_url FROM lead_capture_forms WHERE id = ? AND active = 1').get(req.params.formId);
        if (!form) {
            res.status(404).json({ error: 'Formulario no encontrado o inactivo' });
            return;
        }
        let fields = { name: true, email: false, phone: false, company: false, message: false };
        try {
            fields = JSON.parse(form.fields);
        }
        catch { }
        // Only return the public-safe fields (no user_id, no internal data)
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.json({
            id: form.id,
            name: form.name,
            headline: form.headline || form.name,
            description: form.description || '',
            greeting_message: form.greeting_message || '',
            redirect_url: form.redirect_url || '',
            fields,
        });
    }
    catch (error) {
        console.error('Get public form config error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// POST /api/lead-capture/submit/:formId — PUBLIC endpoint (no auth required)
// Called by the embedded widget to create a lead
router.post('/submit/:formId', (req, res) => {
    try {
        const db = getDb();
        const form = db.prepare('SELECT * FROM lead_capture_forms WHERE id = ? AND active = 1').get(req.params.formId);
        if (!form) {
            res.status(404).json({ error: 'Formulario no encontrado o inactivo' });
            return;
        }
        // Allow cross-origin submissions from any website (widget use)
        res.setHeader('Access-Control-Allow-Origin', '*');
        const { name, email, phone, company, message } = req.body;
        if (!name?.trim()) {
            res.status(400).json({ error: 'El nombre es obligatorio' });
            return;
        }
        // Create lead
        const result = db.prepare(`
      INSERT INTO leads (user_id, name, company, email, phone_number, status, channel)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(form.user_id, name.trim(), company || '', email || '', phone || '', form.initial_status || 'Nuevo', 'Web');
        const leadId = result.lastInsertRowid;
        // If message was provided, save it as a user message
        if (message?.trim()) {
            db.prepare('INSERT INTO messages (lead_id, role, content) VALUES (?, ?, ?)').run(leadId, 'user', message.trim());
        }
        // Increment leads_captured counter
        db.prepare('UPDATE lead_capture_forms SET leads_captured = leads_captured + 1 WHERE id = ?').run(form.id);
        // Notify the business owner
        db.prepare(`
      INSERT INTO notifications (user_id, type, title, message, lead_id)
      VALUES (?, 'message', ?, ?, ?)
    `).run(form.user_id, 'Nuevo lead captado', `${name} se registró desde el formulario "${form.name}"`, leadId);
        res.status(201).json({
            success: true,
            lead_id: leadId,
            redirect_url: form.redirect_url || null,
        });
    }
    catch (error) {
        console.error('Submit lead capture form error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// ── Admin routes ─────────────────────────────────────────────────────────────
// GET /api/lead-capture/admin/users/:userId/forms
router.get('/admin/users/:userId/forms', authMiddleware, (req, res) => {
    try {
        if (!isAdmin(req)) {
            res.status(403).json({ error: 'No autorizado' });
            return;
        }
        const db = getDb();
        const forms = db.prepare('SELECT * FROM lead_capture_forms WHERE user_id = ? ORDER BY created_at DESC').all(parseInt(req.params.userId, 10));
        res.json(forms.map(enrichForm));
    }
    catch (error) {
        console.error('Admin get forms error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// POST /api/lead-capture/admin/users/:userId/forms
router.post('/admin/users/:userId/forms', authMiddleware, (req, res) => {
    try {
        if (!isAdmin(req)) {
            res.status(403).json({ error: 'No autorizado' });
            return;
        }
        const targetUserId = parseInt(req.params.userId, 10);
        const { name, headline, description, fields, greeting_message, initial_status, redirect_url, active } = req.body;
        if (!name?.trim()) {
            res.status(400).json({ error: 'El nombre es obligatorio' });
            return;
        }
        const db = getDb();
        const result = db.prepare(`
      INSERT INTO lead_capture_forms (user_id, name, headline, description, fields, greeting_message, initial_status, redirect_url, active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(targetUserId, name.trim(), headline || '', description || '', JSON.stringify(fields || { name: true, email: false, phone: false, message: false }), greeting_message || '', initial_status || 'Nuevo', redirect_url || '', active !== false ? 1 : 0);
        const form = db.prepare('SELECT * FROM lead_capture_forms WHERE id = ?').get(result.lastInsertRowid);
        res.status(201).json(enrichForm(form));
    }
    catch (error) {
        console.error('Admin create form error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// PUT /api/lead-capture/admin/users/:userId/forms/:formId
router.put('/admin/users/:userId/forms/:formId', authMiddleware, (req, res) => {
    try {
        if (!isAdmin(req)) {
            res.status(403).json({ error: 'No autorizado' });
            return;
        }
        const targetUserId = parseInt(req.params.userId, 10);
        const { name, headline, description, fields, greeting_message, initial_status, redirect_url, active } = req.body;
        const db = getDb();
        db.prepare(`
      UPDATE lead_capture_forms SET
        name = COALESCE(?, name),
        headline = COALESCE(?, headline),
        description = COALESCE(?, description),
        fields = COALESCE(?, fields),
        greeting_message = COALESCE(?, greeting_message),
        initial_status = COALESCE(?, initial_status),
        redirect_url = COALESCE(?, redirect_url),
        active = COALESCE(?, active)
      WHERE id = ? AND user_id = ?
    `).run(name ?? null, headline ?? null, description ?? null, fields !== undefined ? JSON.stringify(fields) : null, greeting_message ?? null, initial_status ?? null, redirect_url ?? null, active !== undefined ? (active ? 1 : 0) : null, req.params.formId, targetUserId);
        const updated = db.prepare('SELECT * FROM lead_capture_forms WHERE id = ?').get(req.params.formId);
        res.json(enrichForm(updated));
    }
    catch (error) {
        console.error('Admin update form error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// DELETE /api/lead-capture/admin/users/:userId/forms/:formId
router.delete('/admin/users/:userId/forms/:formId', authMiddleware, (req, res) => {
    try {
        if (!isAdmin(req)) {
            res.status(403).json({ error: 'No autorizado' });
            return;
        }
        const targetUserId = parseInt(req.params.userId, 10);
        const db = getDb();
        db.prepare('DELETE FROM lead_capture_forms WHERE id = ? AND user_id = ?').run(req.params.formId, targetUserId);
        res.json({ success: true });
    }
    catch (error) {
        console.error('Admin delete form error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
export default router;
