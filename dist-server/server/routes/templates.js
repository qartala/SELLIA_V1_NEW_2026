import { Router } from 'express';
import { getDb } from '../db.js';
const router = Router();
// GET /api/templates
router.get('/', (req, res) => {
    try {
        const db = getDb();
        const templates = db.prepare('SELECT * FROM message_templates WHERE user_id = ? ORDER BY category, title').all(req.userId);
        res.json(templates);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// POST /api/templates
router.post('/', (req, res) => {
    try {
        const db = getDb();
        const { title, content, category = 'General' } = req.body;
        if (!title?.trim() || !content?.trim())
            return res.status(400).json({ error: 'Título y contenido son requeridos' });
        const result = db.prepare('INSERT INTO message_templates (user_id, title, content, category) VALUES (?, ?, ?, ?)').run(req.userId, title.trim(), content.trim(), category.trim() || 'General');
        const template = db.prepare('SELECT * FROM message_templates WHERE id = ?').get(result.lastInsertRowid);
        res.status(201).json(template);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// PUT /api/templates/:id
router.put('/:id', (req, res) => {
    try {
        const db = getDb();
        const { title, content, category } = req.body;
        db.prepare('UPDATE message_templates SET title = COALESCE(?, title), content = COALESCE(?, content), category = COALESCE(?, category) WHERE id = ? AND user_id = ?')
            .run(title ?? null, content ?? null, category ?? null, req.params.id, req.userId);
        const template = db.prepare('SELECT * FROM message_templates WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
        if (!template)
            return res.status(404).json({ error: 'Plantilla no encontrada' });
        res.json(template);
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
// DELETE /api/templates/:id
router.delete('/:id', (req, res) => {
    try {
        const db = getDb();
        db.prepare('DELETE FROM message_templates WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
        res.json({ success: true });
    }
    catch (e) {
        res.status(500).json({ error: e.message });
    }
});
export default router;
