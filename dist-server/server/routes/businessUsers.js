/**
 * businessUsers.ts
 *
 * CRUD para usuarios del sistema del negocio (sub-usuarios).
 * Solo el dueño del negocio (role === 'Admin') puede acceder a estas rutas.
 * Los sub-usuarios (role === 'member') tienen acceso transparente a los datos
 * del negocio padre, limitado por sus permisos de módulo.
 */
import { Router } from 'express';
import { getDb } from '../db.js';
import { hashPassword, clearAuthCache } from '../auth.js';
const router = Router();
const DEFAULT_PERMISSIONS = {
    dashboard: true,
    chats: true,
    calendar: true,
    reactivia: false,
    reminders: false,
    settings: false,
    edit_goals: false,
    show_stats: true,
    show_goals: true,
    show_lead_status: true,
    show_charts: true,
    show_insights: true,
    show_recent_leads: true,
    only_assigned_leads: false,
};
/** Only the business owner (Admin, not sub-user) can manage sub-users */
function requireOwner(req, res, next) {
    if (req.userPermissions !== null && req.userPermissions !== undefined) {
        res.status(403).json({ error: 'Solo el administrador del negocio puede gestionar usuarios.' });
        return;
    }
    const db = getDb();
    const user = db.prepare('SELECT role FROM users WHERE id = ?').get(req.actualUserId ?? req.userId);
    if (!user || (user.role !== 'Admin' && user.role !== 'superadmin')) {
        res.status(403).json({ error: 'Solo el administrador del negocio puede gestionar usuarios.' });
        return;
    }
    next();
}
// ─── GET /api/business-users/agents — accessible by members too (for assignment dropdown)
router.get('/agents', (req, res) => {
    try {
        const db = getDb();
        const user = db.prepare('SELECT role, parent_user_id FROM users WHERE id = ?').get(req.userId);
        const ownerId = (user?.role === 'member' && user.parent_user_id) ? user.parent_user_id : req.userId;
        const members = db.prepare(`
      SELECT id, name, email, member_label
      FROM users
      WHERE parent_user_id = ?
      ORDER BY name ASC
    `).all(ownerId);
        res.json(members);
    }
    catch (err) {
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});
// ─── GET /api/business-users ─────────────────────────────────────────────────
router.get('/', requireOwner, (req, res) => {
    try {
        const db = getDb();
        const members = db.prepare(`
      SELECT id, email, name, member_label, permissions, created_at,
             CASE WHEN permissions IS NOT NULL THEN 1 ELSE 0 END as is_active
      FROM users
      WHERE parent_user_id = ?
      ORDER BY created_at DESC
    `).all(req.userId);
        res.json(members.map(m => {
            let perms = DEFAULT_PERMISSIONS;
            try {
                if (m.permissions)
                    perms = JSON.parse(m.permissions);
            }
            catch (_) { }
            return { ...m, permissions: perms, is_active: 1 };
        }));
    }
    catch (err) {
        console.error('GET business-users error:', err);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});
// ─── POST /api/business-users ────────────────────────────────────────────────
router.post('/', requireOwner, (req, res) => {
    try {
        const { name, email, password, member_label, permissions } = req.body;
        if (!name?.trim()) {
            res.status(400).json({ error: 'El nombre es obligatorio.' });
            return;
        }
        if (!email?.trim()) {
            res.status(400).json({ error: 'El email es obligatorio.' });
            return;
        }
        if (!password || password.length < 6) {
            res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
            return;
        }
        const db = getDb();
        // Check email uniqueness globally
        const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.trim().toLowerCase());
        if (existing) {
            res.status(409).json({ error: 'Ya existe un usuario con ese email.' });
            return;
        }
        const perms = { ...DEFAULT_PERMISSIONS, ...(permissions || {}) };
        const hash = hashPassword(password);
        // Get parent's company for display purposes
        const parent = db.prepare('SELECT company FROM users WHERE id = ?').get(req.userId);
        const result = db.prepare(`
      INSERT INTO users (email, password_hash, name, company, role, parent_user_id, permissions, member_label)
      VALUES (?, ?, ?, ?, 'member', ?, ?, ?)
    `).run(email.trim().toLowerCase(), hash, name.trim(), parent?.company || '', req.userId, JSON.stringify(perms), member_label?.trim() || 'Miembro');
        res.status(201).json({
            id: result.lastInsertRowid,
            email: email.trim().toLowerCase(),
            name: name.trim(),
            member_label: member_label?.trim() || 'Miembro',
            permissions: perms,
            created_at: new Date().toISOString(),
        });
    }
    catch (err) {
        console.error('POST business-users error:', err);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});
// ─── PUT /api/business-users/:id ─────────────────────────────────────────────
router.put('/:id', requireOwner, (req, res) => {
    try {
        const memberId = parseInt(req.params.id, 10);
        const { name, email, password, member_label, permissions } = req.body;
        const db = getDb();
        // Verify this member belongs to the current owner
        const member = db.prepare('SELECT id, email FROM users WHERE id = ? AND parent_user_id = ?').get(memberId, req.userId);
        if (!member) {
            res.status(404).json({ error: 'Usuario no encontrado.' });
            return;
        }
        // Check email uniqueness if changing email
        if (email && email.trim().toLowerCase() !== member.email) {
            const conflict = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email.trim().toLowerCase(), memberId);
            if (conflict) {
                res.status(409).json({ error: 'Ya existe un usuario con ese email.' });
                return;
            }
        }
        const updates = [];
        const params = [];
        if (name?.trim()) {
            updates.push('name = ?');
            params.push(name.trim());
        }
        if (email?.trim()) {
            updates.push('email = ?');
            params.push(email.trim().toLowerCase());
        }
        if (member_label !== undefined) {
            updates.push('member_label = ?');
            params.push(member_label?.trim() || 'Miembro');
        }
        if (permissions) {
            updates.push('permissions = ?');
            params.push(JSON.stringify({ ...DEFAULT_PERMISSIONS, ...permissions }));
        }
        if (password) {
            if (password.length < 6) {
                res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
                return;
            }
            updates.push('password_hash = ?');
            params.push(hashPassword(password));
        }
        if (updates.length === 0) {
            res.json({ success: true });
            return;
        }
        params.push(memberId);
        db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);
        clearAuthCache(memberId); // invalidate cached permissions
        const updated = db.prepare('SELECT id, email, name, member_label, permissions FROM users WHERE id = ?').get(memberId);
        res.json({
            ...updated,
            permissions: updated.permissions ? JSON.parse(updated.permissions) : DEFAULT_PERMISSIONS,
        });
    }
    catch (err) {
        console.error('PUT business-users error:', err);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});
// ─── DELETE /api/business-users/:id ──────────────────────────────────────────
router.delete('/:id', requireOwner, (req, res) => {
    try {
        const memberId = parseInt(req.params.id, 10);
        const db = getDb();
        const member = db.prepare('SELECT id FROM users WHERE id = ? AND parent_user_id = ?').get(memberId, req.userId);
        if (!member) {
            res.status(404).json({ error: 'Usuario no encontrado.' });
            return;
        }
        db.prepare('DELETE FROM users WHERE id = ?').run(memberId);
        res.json({ success: true });
    }
    catch (err) {
        console.error('DELETE business-users error:', err);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});
export default router;
