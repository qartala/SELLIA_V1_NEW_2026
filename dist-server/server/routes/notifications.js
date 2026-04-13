import { Router } from 'express';
import { getDb } from '../db.js';
const router = Router();
// GET /api/notifications
router.get('/', (req, res) => {
    try {
        const db = getDb();
        const notifs = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(req.userId);
        res.json(notifs);
    }
    catch (error) {
        console.error('Get notifications error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// POST /api/notifications
router.post('/', (req, res) => {
    try {
        const { type, title, message, leadId } = req.body;
        const db = getDb();
        const result = db.prepare('INSERT INTO notifications (user_id, type, title, message, lead_id) VALUES (?, ?, ?, ?, ?)').run(req.userId, type || 'message', title, message, leadId ?? null);
        const notif = db.prepare('SELECT * FROM notifications WHERE id = ?').get(result.lastInsertRowid);
        res.status(201).json(notif);
    }
    catch (error) {
        console.error('Create notification error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// PUT /api/notifications/:id/read
router.put('/:id/read', (req, res) => {
    try {
        const db = getDb();
        db.prepare('UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
        res.json({ success: true });
    }
    catch (error) {
        console.error('Mark read error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// PUT /api/notifications/read-all
router.put('/read-all', (req, res) => {
    try {
        const db = getDb();
        db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(req.userId);
        res.json({ success: true });
    }
    catch (error) {
        console.error('Mark all read error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
export default router;
