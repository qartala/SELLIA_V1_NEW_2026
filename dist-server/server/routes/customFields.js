import { Router } from 'express';
import { getDb } from '../db.js';
const router = Router();
// GET /api/custom-fields — get all field definitions for this user
router.get('/', (req, res) => {
    try {
        const db = getDb();
        const fields = db.prepare('SELECT * FROM custom_field_defs WHERE user_id = ? ORDER BY position ASC, id ASC').all(req.userId);
        res.json(fields);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// POST /api/custom-fields — create field definition
router.post('/', (req, res) => {
    try {
        const db = getDb();
        const { name, field_type = 'text', options, required = 0, position = 0 } = req.body;
        if (!name?.trim())
            return res.status(400).json({ error: 'Nombre requerido' });
        const field_key = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
        const result = db.prepare('INSERT INTO custom_field_defs (user_id, name, field_key, field_type, options, required, position) VALUES (?, ?, ?, ?, ?, ?, ?)').run(req.userId, name.trim(), field_key, field_type, options ? JSON.stringify(options) : null, required ? 1 : 0, position);
        const field = db.prepare('SELECT * FROM custom_field_defs WHERE id = ?').get(result.lastInsertRowid);
        res.status(201).json(field);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// PUT /api/custom-fields/:id
router.put('/:id', (req, res) => {
    try {
        const db = getDb();
        const { name, field_type, options, required, position } = req.body;
        db.prepare('UPDATE custom_field_defs SET name = COALESCE(?, name), field_type = COALESCE(?, field_type), options = COALESCE(?, options), required = COALESCE(?, required), position = COALESCE(?, position) WHERE id = ? AND user_id = ?').run(name ?? null, field_type ?? null, options ? JSON.stringify(options) : null, required !== undefined ? (required ? 1 : 0) : null, position ?? null, req.params.id, req.userId);
        const field = db.prepare('SELECT * FROM custom_field_defs WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
        if (!field)
            return res.status(404).json({ error: 'Campo no encontrado' });
        res.json(field);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// DELETE /api/custom-fields/:id
router.delete('/:id', (req, res) => {
    try {
        const db = getDb();
        db.prepare('DELETE FROM custom_field_defs WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
        res.json({ success: true });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// GET /api/custom-fields/lead/:leadId — get all field values for a lead
router.get('/lead/:leadId', (req, res) => {
    try {
        const db = getDb();
        // Get all field defs + their values for this lead
        const fields = db.prepare(`
      SELECT d.*, COALESCE(v.value, '') as value
      FROM custom_field_defs d
      LEFT JOIN custom_field_values v ON v.field_def_id = d.id AND v.lead_id = ?
      WHERE d.user_id = ?
      ORDER BY d.position ASC, d.id ASC
    `).all(req.params.leadId, req.userId);
        res.json(fields);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// PUT /api/custom-fields/lead/:leadId — save field values for a lead
router.put('/lead/:leadId', (req, res) => {
    try {
        const db = getDb();
        const { values } = req.body; // { [fieldDefId]: value }
        if (!values || typeof values !== 'object')
            return res.status(400).json({ error: 'Values requerido' });
        const upsert = db.prepare('INSERT INTO custom_field_values (lead_id, field_def_id, value, updated_at) VALUES (?, ?, ?, datetime(\'now\')) ON CONFLICT(lead_id, field_def_id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at');
        const saveMany = db.transaction((entries) => {
            for (const [fieldDefId, value] of entries) {
                upsert.run(req.params.leadId, parseInt(fieldDefId), String(value ?? ''));
            }
        });
        saveMany(Object.entries(values));
        res.json({ success: true });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
export default router;
