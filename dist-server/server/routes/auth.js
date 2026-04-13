import { Router } from 'express';
import { randomBytes } from 'crypto';
import { getDb, seedIntegrations } from '../db.js';
import { hashPassword, comparePassword, generateToken, authMiddleware } from '../auth.js';
import { sendEmail } from '../lib/email.js';
const router = Router();
// Login rate limiter: max 10 attempts per email per minute
const loginAttempts = new Map();
function checkLoginRateLimit(email) {
    const now = Date.now();
    const key = email.toLowerCase().trim();
    const entry = loginAttempts.get(key);
    if (!entry || now > entry.resetAt) {
        loginAttempts.set(key, { count: 1, resetAt: now + 60_000 });
        return true; // allowed
    }
    entry.count++;
    if (entry.count > 10)
        return false; // blocked
    return true;
}
// Clean up stale entries every 5 minutes
setInterval(() => {
    const now = Date.now();
    for (const [k, v] of loginAttempts.entries()) {
        if (now > v.resetAt)
            loginAttempts.delete(k);
    }
}, 300_000);
// POST /api/auth/register
router.post('/register', (req, res) => {
    try {
        const { email, password, name, company } = req.body;
        if (!email || !password) {
            res.status(400).json({ error: 'Email y contraseña son obligatorios' });
            return;
        }
        const db = getDb();
        const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
        if (existing) {
            res.status(409).json({ error: 'Ya existe una cuenta con este email' });
            return;
        }
        const passwordHash = hashPassword(password);
        const result = db.prepare('INSERT INTO users (email, password_hash, name, company) VALUES (?, ?, ?, ?)').run(email, passwordHash, name || '', company || '');
        const userId = result.lastInsertRowid;
        // Seed default data for new user
        seedIntegrations(userId);
        // Create default knowledge base
        db.prepare('INSERT INTO knowledge_base (user_id, content) VALUES (?, ?)').run(userId, `Somos "TechBoost Agency", una agencia de marketing B2B.\nServicios que ofrecemos:\n- SEO B2B: $500/mes\n- Gestión de Ads: $800/mes\n- Consultoría Estratégica: $150/hora\n\nPolíticas:\n- Contratos mínimos de 3 meses.\n- Soporte de Lunes a Viernes de 9am a 6pm.`);
        // Create default team member (self)
        db.prepare('INSERT INTO team_members (user_id, name, email, role, status) VALUES (?, ?, ?, ?, ?)').run(userId, name || 'Admin', email, 'Admin', 'Activo');
        const token = generateToken(userId);
        res.status(201).json({ token, user: { id: userId, email, name: name || '', company: company || '', role: 'Admin' } });
    }
    catch (error) {
        console.error('Register error:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});
// POST /api/auth/login
router.post('/login', (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            res.status(400).json({ error: 'Email y contraseña son obligatorios' });
            return;
        }
        if (!checkLoginRateLimit(email)) {
            res.status(429).json({ error: 'Demasiados intentos. Espera un minuto e intenta de nuevo.' });
            return;
        }
        const db = getDb();
        const user = db.prepare(`
      SELECT u.*, 
        COALESCE(f.has_dashboard, 1) as has_dashboard,
        COALESCE(f.has_chats, 1) as has_chats,
        COALESCE(f.has_flows, 1) as has_flows,
        COALESCE(f.has_ads, 1) as has_ads,
        COALESCE(f.has_integrations, 1) as has_integrations,
        COALESCE(f.has_settings, 1) as has_settings,
        COALESCE(f.plan, 'Básico') as plan
      FROM users u
      LEFT JOIN user_features f ON f.user_id = u.id
      WHERE u.email = ?
    `).get(email);
        if (!user) {
            res.status(401).json({ error: 'Credenciales inválidas' });
            return;
        }
        if (!comparePassword(password, user.password_hash)) {
            res.status(401).json({ error: 'Credenciales inválidas' });
            return;
        }
        const token = generateToken(user.id);
        // Sub-user: resolve permissions from their permissions column
        if (user.parent_user_id) {
            const perms = user.permissions ? JSON.parse(user.permissions) : {};
            const parent = db.prepare(`
        SELECT u.company, u.avatar_url, COALESCE(f.plan, 'Básico') as plan
        FROM users u LEFT JOIN user_features f ON f.user_id = u.id WHERE u.id = ?
      `).get(user.parent_user_id);
            res.json({
                token,
                user: {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    company: parent?.company || user.company,
                    role: 'member',
                    member_label: user.member_label || 'Miembro',
                    avatar_url: user.avatar_url || parent?.avatar_url,
                    timezone: user.timezone,
                    language: user.language,
                    date_format: user.date_format,
                    currency: user.currency,
                    parent_user_id: user.parent_user_id,
                    plan: parent?.plan || 'Básico',
                    has_dashboard: perms.dashboard ? 1 : 0,
                    has_chats: perms.chats ? 1 : 0,
                    has_calendar: perms.calendar ? 1 : 0,
                    has_reactivia: perms.reactivia ? 1 : 0,
                    has_reminders: perms.reminders ? 1 : 0,
                    has_flows: perms.flows ? 1 : 0,
                    has_ads: perms.ads ? 1 : 0,
                    has_integrations: perms.integrations ? 1 : 0,
                    has_settings: perms.settings ? 1 : 0,
                    has_edit_goals: perms.edit_goals ? 1 : 0,
                    has_show_stats: perms.show_stats !== false ? 1 : 0,
                    has_show_goals: perms.show_goals !== false ? 1 : 0,
                    has_show_lead_status: perms.show_lead_status !== false ? 1 : 0,
                    has_show_charts: perms.show_charts !== false ? 1 : 0,
                    has_show_insights: perms.show_insights !== false ? 1 : 0,
                    has_show_recent_leads: perms.show_recent_leads !== false ? 1 : 0,
                    is_sub_user: true,
                }
            });
            return;
        }
        res.json({
            token,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                company: user.company,
                role: user.role,
                avatar_url: user.avatar_url,
                timezone: user.timezone,
                language: user.language,
                date_format: user.date_format,
                currency: user.currency,
                has_dashboard: user.has_dashboard,
                has_chats: user.has_chats,
                has_flows: user.has_flows,
                has_ads: user.has_ads,
                has_integrations: user.has_integrations,
                has_settings: user.has_settings,
                plan: user.plan,
            }
        });
    }
    catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});
// GET /api/auth/me
router.get('/me', authMiddleware, (req, res) => {
    try {
        const db = getDb();
        // If this is a sub-user (has parent_user_id), return their own info
        // but use parent's plan/company and their permissions as has_* flags
        if (req.userPermissions !== null && req.userPermissions !== undefined) {
            const subUser = db.prepare(`
        SELECT u.id, u.email, u.name, u.role, u.avatar_url, u.timezone, u.language,
               u.date_format, u.currency, u.created_at, u.parent_user_id, u.permissions, u.member_label
        FROM users u WHERE u.id = ?
      `).get(req.actualUserId);
            if (!subUser) {
                res.status(404).json({ error: 'Usuario no encontrado' });
                return;
            }
            const parent = db.prepare(`
        SELECT u.company, u.avatar_url,
          COALESCE(f.plan, 'Básico') as plan
        FROM users u LEFT JOIN user_features f ON f.user_id = u.id
        WHERE u.id = ?
      `).get(req.userId);
            const perms = req.userPermissions;
            res.json({
                id: subUser.id,
                email: subUser.email,
                name: subUser.name,
                company: parent?.company || '',
                role: 'member',
                member_label: subUser.member_label || 'Miembro',
                avatar_url: subUser.avatar_url || parent?.avatar_url,
                timezone: subUser.timezone,
                language: subUser.language,
                date_format: subUser.date_format,
                currency: subUser.currency,
                created_at: subUser.created_at,
                parent_user_id: subUser.parent_user_id,
                plan: parent?.plan || 'Básico',
                has_dashboard: perms.dashboard ? 1 : 0,
                has_chats: perms.chats ? 1 : 0,
                has_calendar: perms.calendar ? 1 : 0,
                has_reactivia: perms.reactivia ? 1 : 0,
                has_reminders: perms.reminders ? 1 : 0,
                has_flows: perms.flows ? 1 : 0,
                has_ads: perms.ads ? 1 : 0,
                has_integrations: perms.integrations ? 1 : 0,
                has_settings: perms.settings ? 1 : 0,
                has_edit_goals: perms.edit_goals ? 1 : 0,
                has_show_stats: perms.show_stats !== false ? 1 : 0,
                has_show_goals: perms.show_goals !== false ? 1 : 0,
                has_show_lead_status: perms.show_lead_status !== false ? 1 : 0,
                has_show_charts: perms.show_charts !== false ? 1 : 0,
                has_show_insights: perms.show_insights !== false ? 1 : 0,
                has_show_recent_leads: perms.show_recent_leads !== false ? 1 : 0,
                is_sub_user: true,
            });
            return;
        }
        const user = db.prepare(`
      SELECT u.id, u.email, u.name, u.company, u.role, u.avatar_url, u.timezone, u.language, u.date_format, u.currency, u.created_at,
        COALESCE(f.has_dashboard, 1) as has_dashboard,
        COALESCE(f.has_chats, 1) as has_chats,
        COALESCE(f.has_flows, 1) as has_flows,
        COALESCE(f.has_ads, 1) as has_ads,
        COALESCE(f.has_integrations, 1) as has_integrations,
        COALESCE(f.has_settings, 1) as has_settings,
        COALESCE(f.plan, 'Básico') as plan
      FROM users u
      LEFT JOIN user_features f ON f.user_id = u.id
      WHERE u.id = ?
    `).get(req.userId);
        if (!user) {
            res.status(404).json({ error: 'Usuario no encontrado' });
            return;
        }
        res.json(user);
    }
    catch (error) {
        console.error('Get me error:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});
// PUT /api/auth/profile
router.put('/profile', authMiddleware, (req, res) => {
    try {
        const { name, company, timezone, language, date_format, currency } = req.body;
        const db = getDb();
        const targetId = req.actualUserId ?? req.userId;
        // Sub-users can only update their own name/timezone (not company)
        if (req.userPermissions !== null && req.userPermissions !== undefined) {
            db.prepare(`UPDATE users SET name = COALESCE(?, name), timezone = COALESCE(?, timezone),
        language = COALESCE(?, language), date_format = COALESCE(?, date_format), currency = COALESCE(?, currency)
        WHERE id = ?`).run(name, timezone, language, date_format, currency, targetId);
        }
        else {
            db.prepare(`
        UPDATE users SET name = COALESCE(?, name), company = COALESCE(?, company),
        timezone = COALESCE(?, timezone), language = COALESCE(?, language),
        date_format = COALESCE(?, date_format), currency = COALESCE(?, currency)
        WHERE id = ?
      `).run(name, company, timezone, language, date_format, currency, targetId);
        }
        res.json({ success: true });
    }
    catch (error) {
        console.error('Update profile error:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});
// PUT /api/auth/avatar
router.put('/avatar', authMiddleware, (req, res) => {
    try {
        const { avatar_url } = req.body;
        if (!avatar_url) {
            res.status(400).json({ error: 'avatar_url es obligatorio' });
            return;
        }
        const db = getDb();
        const targetId = req.actualUserId ?? req.userId;
        db.prepare('UPDATE users SET avatar_url = ? WHERE id = ?').run(avatar_url, targetId);
        res.json({ success: true, avatar_url });
    }
    catch (error) {
        console.error('Update avatar error:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});
// PUT /api/auth/password
router.put('/password', authMiddleware, (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword) {
            res.status(400).json({ error: 'Ambas contraseñas son obligatorias' });
            return;
        }
        const db = getDb();
        const targetId = req.actualUserId ?? req.userId;
        const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(targetId);
        if (!comparePassword(currentPassword, user.password_hash)) {
            res.status(400).json({ error: 'Contraseña actual incorrecta' });
            return;
        }
        const newHash = hashPassword(newPassword);
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, targetId);
        res.json({ success: true });
    }
    catch (error) {
        console.error('Change password error:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});
// POST /api/auth/forgot-password
router.post('/forgot-password', async (req, res) => {
    // Always respond 200 to avoid email enumeration
    res.json({ success: true, message: 'Si ese email existe, recibirás un enlace de recuperación.' });
    try {
        const { email } = req.body;
        if (!email)
            return;
        const db = getDb();
        const user = db.prepare('SELECT id, name FROM users WHERE email = ? AND role NOT IN (\'superadmin\', \'subadmin\')').get(email.trim().toLowerCase());
        if (!user)
            return;
        // Invalidate previous tokens for this user
        db.prepare('UPDATE password_reset_tokens SET used = 1 WHERE user_id = ? AND used = 0').run(user.id);
        // Create new token (expires in 1 hour)
        const token = randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
        db.prepare('INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES (?, ?, ?)').run(user.id, token, expiresAt);
        const appUrl = process.env.APP_URL || process.env.FRONTEND_URL || 'http://localhost:5173';
        const resetUrl = `${appUrl}/reset-password?token=${token}`;
        await sendEmail(email.trim().toLowerCase(), 'Recupera tu contraseña — Sellia', `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;">
        <h2 style="color:#6366f1;margin-bottom:8px;">Recuperar contraseña</h2>
        <p style="color:#374151;">Hola <strong>${user.name || 'usuario'}</strong>,</p>
        <p style="color:#374151;">Recibimos una solicitud para restablecer tu contraseña. Haz clic en el botón para continuar:</p>
        <a href="${resetUrl}" style="display:inline-block;margin:24px 0;padding:12px 28px;background:#6366f1;color:#fff;border-radius:8px;text-decoration:none;font-weight:600;">
          Restablecer contraseña
        </a>
        <p style="color:#6b7280;font-size:13px;">Este enlace expira en 1 hora. Si no solicitaste esto, ignora este correo.</p>
        <p style="color:#9ca3af;font-size:12px;margin-top:32px;border-top:1px solid #e5e7eb;padding-top:16px;">Sellia CRM</p>
      </div>
    `);
    }
    catch (err) {
        console.error('[forgot-password]', err.message);
    }
});
// POST /api/auth/reset-password
router.post('/reset-password', (req, res) => {
    try {
        const { token, password } = req.body;
        if (!token || !password || password.length < 6) {
            res.status(400).json({ error: 'Token y contraseña (mínimo 6 caracteres) son requeridos.' });
            return;
        }
        const db = getDb();
        const record = db.prepare(`
      SELECT * FROM password_reset_tokens
      WHERE token = ? AND used = 0 AND expires_at > datetime('now')
    `).get(token);
        if (!record) {
            res.status(400).json({ error: 'El enlace es inválido o ya expiró. Solicita uno nuevo.' });
            return;
        }
        const newHash = hashPassword(password);
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, record.user_id);
        db.prepare('UPDATE password_reset_tokens SET used = 1 WHERE id = ?').run(record.id);
        res.json({ success: true });
    }
    catch (err) {
        res.status(500).json({ error: 'Error interno del servidor.' });
    }
});
// POST /api/auth/request-access — public endpoint for new company registration requests
router.post('/request-access', (req, res) => {
    try {
        const { companyName, contactName, email, phone, industry, employees, message } = req.body;
        if (!companyName || !contactName || !email) {
            res.status(400).json({ error: 'Nombre de empresa, contacto y email son requeridos.' });
            return;
        }
        // Basic email validation
        if (!email.includes('@')) {
            res.status(400).json({ error: 'Email inválido.' });
            return;
        }
        const db = getDb();
        const result = db.prepare(`
      INSERT INTO client_requests (company_name, contact_name, email, phone, industry, employees, message)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(companyName.trim(), contactName.trim(), email.trim().toLowerCase(), phone?.trim() || '', industry?.trim() || '', employees?.trim() || '', message?.trim() || '');
        res.status(201).json({ success: true, id: result.lastInsertRowid });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
export default router;
