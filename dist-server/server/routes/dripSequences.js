import { Router } from 'express';
import { getDb } from '../db.js';
const router = Router();
// ── Drip Sequences CRUD ──────────────────────────────────────────────────────
// GET /api/drip/sequences
router.get('/sequences', (req, res) => {
    try {
        const db = getDb();
        const sequences = db.prepare('SELECT * FROM drip_sequences WHERE user_id = ? ORDER BY created_at DESC').all(req.userId);
        // Attach steps to each sequence
        const result = sequences.map(seq => {
            const steps = db.prepare('SELECT * FROM drip_steps WHERE sequence_id = ? ORDER BY position ASC, day_offset ASC').all(seq.id);
            return { ...seq, steps };
        });
        res.json(result);
    }
    catch (error) {
        console.error('Get drip sequences error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// POST /api/drip/sequences
router.post('/sequences', (req, res) => {
    try {
        const { name, enabled, steps } = req.body;
        if (!name?.trim()) {
            res.status(400).json({ error: 'El nombre es obligatorio' });
            return;
        }
        const db = getDb();
        const result = db.prepare(`
      INSERT INTO drip_sequences (user_id, name, enabled)
      VALUES (?, ?, ?)
    `).run(req.userId, name.trim(), enabled !== false ? 1 : 0);
        const sequenceId = result.lastInsertRowid;
        // Insert steps
        if (Array.isArray(steps) && steps.length > 0) {
            const insertStep = db.prepare('INSERT INTO drip_steps (sequence_id, day_offset, message, position) VALUES (?, ?, ?, ?)');
            const insertMany = db.transaction((stepsArr) => {
                stepsArr.forEach((s, idx) => {
                    insertStep.run(sequenceId, s.day_offset ?? 0, s.message || '', idx);
                });
            });
            insertMany(steps);
        }
        const sequence = db.prepare('SELECT * FROM drip_sequences WHERE id = ?').get(sequenceId);
        const savedSteps = db.prepare('SELECT * FROM drip_steps WHERE sequence_id = ? ORDER BY position ASC').all(sequenceId);
        res.status(201).json({ ...sequence, steps: savedSteps });
    }
    catch (error) {
        console.error('Create drip sequence error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// PUT /api/drip/sequences/:id
router.put('/sequences/:id', (req, res) => {
    try {
        const { name, enabled, steps } = req.body;
        const db = getDb();
        const existing = db.prepare('SELECT id FROM drip_sequences WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
        if (!existing) {
            res.status(404).json({ error: 'Secuencia no encontrada' });
            return;
        }
        db.prepare(`
      UPDATE drip_sequences SET
        name = COALESCE(?, name),
        enabled = COALESCE(?, enabled)
      WHERE id = ? AND user_id = ?
    `).run(name ?? null, enabled !== undefined ? (enabled ? 1 : 0) : null, req.params.id, req.userId);
        // Replace steps if provided
        if (Array.isArray(steps)) {
            db.prepare('DELETE FROM drip_steps WHERE sequence_id = ?').run(req.params.id);
            if (steps.length > 0) {
                const insertStep = db.prepare('INSERT INTO drip_steps (sequence_id, day_offset, message, position) VALUES (?, ?, ?, ?)');
                const insertMany = db.transaction((stepsArr) => {
                    stepsArr.forEach((s, idx) => {
                        insertStep.run(req.params.id, s.day_offset ?? 0, s.message || '', idx);
                    });
                });
                insertMany(steps);
            }
        }
        const updated = db.prepare('SELECT * FROM drip_sequences WHERE id = ?').get(req.params.id);
        const updatedSteps = db.prepare('SELECT * FROM drip_steps WHERE sequence_id = ? ORDER BY position ASC').all(req.params.id);
        res.json({ ...updated, steps: updatedSteps });
    }
    catch (error) {
        console.error('Update drip sequence error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// DELETE /api/drip/sequences/:id
router.delete('/sequences/:id', (req, res) => {
    try {
        const db = getDb();
        db.prepare('DELETE FROM drip_sequences WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
        res.json({ success: true });
    }
    catch (error) {
        console.error('Delete drip sequence error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// ── Enrollments ──────────────────────────────────────────────────────────────
// GET /api/drip/enrollments
router.get('/enrollments', (req, res) => {
    try {
        const db = getDb();
        const enrollments = db.prepare(`
      SELECT e.*, l.name as lead_name, l.phone_number, l.status as lead_status,
             s.name as sequence_name
      FROM drip_enrollments e
      JOIN leads l ON l.id = e.lead_id
      JOIN drip_sequences s ON s.id = e.sequence_id
      WHERE e.user_id = ?
      ORDER BY e.enrolled_at DESC
    `).all(req.userId);
        res.json(enrollments);
    }
    catch (error) {
        console.error('Get drip enrollments error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// POST /api/drip/sequences/:id/enroll
// Body: { filter_status?: string, lead_ids?: number[] }
router.post('/sequences/:id/enroll', (req, res) => {
    try {
        const db = getDb();
        const sequence = db.prepare('SELECT * FROM drip_sequences WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
        if (!sequence) {
            res.status(404).json({ error: 'Secuencia no encontrada' });
            return;
        }
        const firstStep = db.prepare('SELECT * FROM drip_steps WHERE sequence_id = ? ORDER BY position ASC LIMIT 1').get(sequence.id);
        const nextSendAt = firstStep
            ? new Date(Date.now() + firstStep.day_offset * 86400000).toISOString()
            : null;
        let leads = [];
        const { filter_status, lead_ids } = req.body;
        if (Array.isArray(lead_ids) && lead_ids.length > 0) {
            const placeholders = lead_ids.map(() => '?').join(',');
            leads = db.prepare(`SELECT id FROM leads WHERE user_id = ? AND id IN (${placeholders})`).all(req.userId, ...lead_ids);
        }
        else if (filter_status) {
            leads = db.prepare('SELECT id FROM leads WHERE user_id = ? AND status = ?').all(req.userId, filter_status);
        }
        else {
            leads = db.prepare('SELECT id FROM leads WHERE user_id = ?').all(req.userId);
        }
        let enrolled = 0;
        const insertEnrollment = db.prepare(`
      INSERT OR IGNORE INTO drip_enrollments (sequence_id, lead_id, user_id, next_send_at, status, current_step)
      VALUES (?, ?, ?, ?, 'active', 0)
    `);
        const enrollAll = db.transaction((leadList) => {
            for (const lead of leadList) {
                const r = insertEnrollment.run(sequence.id, lead.id, req.userId, nextSendAt);
                if (r.changes > 0)
                    enrolled++;
            }
        });
        enrollAll(leads);
        // Update enrollment counter
        db.prepare('UPDATE drip_sequences SET enrollments = enrollments + ? WHERE id = ?').run(enrolled, sequence.id);
        res.json({ success: true, enrolled });
    }
    catch (error) {
        console.error('Enroll drip sequence error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// DELETE /api/drip/enrollments/:id — cancel enrollment
router.delete('/enrollments/:id', (req, res) => {
    try {
        const db = getDb();
        db.prepare("UPDATE drip_enrollments SET status = 'cancelled' WHERE id = ? AND user_id = ?").run(req.params.id, req.userId);
        res.json({ success: true });
    }
    catch (error) {
        console.error('Cancel drip enrollment error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
export default router;
