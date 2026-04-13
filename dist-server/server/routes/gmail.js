import { Router } from 'express';
import { getDb } from '../db.js';
import { authMiddleware, blockSubUsers } from '../auth.js';
const router = Router();
function getGmailOAuthUrl(userId) {
    const clientId = process.env.GOOGLE_CLIENT_ID || '';
    const redirectUri = process.env.GOOGLE_GMAIL_REDIRECT_URI ||
        `${process.env.APP_URL || 'http://localhost:3001'}/api/gmail/callback`;
    const scope = encodeURIComponent('https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/userinfo.email');
    const state = Buffer.from(String(userId)).toString('base64');
    return `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${scope}&access_type=offline&prompt=consent&state=${state}`;
}
// GET /api/gmail/status
router.get('/status', authMiddleware, blockSubUsers, (req, res) => {
    try {
        const db = getDb();
        const token = db.prepare('SELECT gmail_email FROM gmail_tokens WHERE user_id = ?').get(req.userId);
        if (!token) {
            res.json({ connected: false });
            return;
        }
        res.json({ connected: true, email: token.gmail_email });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// GET /api/gmail/auth — returns OAuth URL for frontend to redirect
router.get('/auth', authMiddleware, blockSubUsers, (req, res) => {
    if (!process.env.GOOGLE_CLIENT_ID) {
        res.status(400).json({ error: 'Google no está configurado. Añade GOOGLE_CLIENT_ID al .env del servidor.' });
        return;
    }
    const authUrl = getGmailOAuthUrl(req.userId);
    res.json({ authUrl });
});
// GET /api/gmail/callback — OAuth callback from Google (no auth middleware, redirect flow)
router.get('/callback', async (req, res) => {
    const { code, state, error: oauthError } = req.query;
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    if (oauthError) {
        res.redirect(`${frontendUrl}/settings?gmail_error=${encodeURIComponent(oauthError)}`);
        return;
    }
    try {
        const userId = parseInt(Buffer.from(state, 'base64').toString(), 10);
        if (isNaN(userId))
            throw new Error('Estado OAuth inválido');
        const clientId = process.env.GOOGLE_CLIENT_ID;
        const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
        const redirectUri = process.env.GOOGLE_GMAIL_REDIRECT_URI ||
            `${process.env.APP_URL || 'http://localhost:3001'}/api/gmail/callback`;
        // Exchange authorization code for tokens
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                code,
                client_id: clientId,
                client_secret: clientSecret,
                redirect_uri: redirectUri,
                grant_type: 'authorization_code',
            }),
        });
        const tokens = await tokenRes.json();
        if (!tokens.access_token)
            throw new Error('No se recibió access_token de Google');
        // Fetch Gmail account email
        const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v1/userinfo', {
            headers: { 'Authorization': `Bearer ${tokens.access_token}` },
        });
        const userInfo = await userInfoRes.json();
        const gmailEmail = userInfo.email || '';
        const db = getDb();
        const expiryDate = new Date(Date.now() + (tokens.expires_in || 3600) * 1000).toISOString();
        const existing = db.prepare('SELECT user_id FROM gmail_tokens WHERE user_id = ?').get(userId);
        if (existing) {
            db.prepare(`
        UPDATE gmail_tokens
        SET access_token = ?, refresh_token = COALESCE(?, refresh_token), expiry_date = ?, gmail_email = ?
        WHERE user_id = ?
      `).run(tokens.access_token, tokens.refresh_token || null, expiryDate, gmailEmail, userId);
        }
        else {
            db.prepare(`
        INSERT INTO gmail_tokens (user_id, access_token, refresh_token, expiry_date, gmail_email)
        VALUES (?, ?, ?, ?, ?)
      `).run(userId, tokens.access_token, tokens.refresh_token || '', expiryDate, gmailEmail);
        }
        console.log(`[Gmail] Connected account ${gmailEmail} for user ${userId}`);
        res.redirect(`${frontendUrl}/settings?gmail_connected=1`);
    }
    catch (err) {
        console.error('[Gmail OAuth]', err.message);
        res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:3000'}/settings?gmail_error=${encodeURIComponent(err.message)}`);
    }
});
// POST /api/gmail/disconnect
router.post('/disconnect', authMiddleware, blockSubUsers, (req, res) => {
    try {
        const db = getDb();
        db.prepare('DELETE FROM gmail_tokens WHERE user_id = ?').run(req.userId);
        res.json({ success: true });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
export default router;
