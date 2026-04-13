import { Router } from 'express';
import { getDb } from '../db.js';
import { authMiddleware, requirePermission } from '../auth.js';
const router = Router();
// ── Helpers ───────────────────────────────────────────────────────────────────
function getMetaCredentials() {
    // DB-stored credentials take priority over env vars
    try {
        const db = getDb();
        const get = (key) => db.prepare('SELECT value FROM global_settings WHERE key = ?').get(key)?.value || '';
        const dbAppId = get('meta_app_id');
        const dbAppSecret = get('meta_app_secret');
        const dbRedirectUri = get('meta_redirect_uri');
        if (dbAppId && dbAppSecret) {
            return {
                appId: dbAppId,
                appSecret: dbAppSecret,
                redirectUri: dbRedirectUri || `${process.env.APP_URL || 'http://localhost:3001'}/api/ads/meta-callback`,
            };
        }
    }
    catch (_) { }
    // Fall back to env vars
    return {
        appId: process.env.META_APP_ID || '',
        appSecret: process.env.META_APP_SECRET || '',
        redirectUri: process.env.META_REDIRECT_URI || `${process.env.APP_URL || 'http://localhost:3001'}/api/ads/meta-callback`,
    };
}
function getMetaRedirectUri() {
    return getMetaCredentials().redirectUri;
}
function isMetaConfigured() {
    const { appId, appSecret } = getMetaCredentials();
    return !!(appId && appSecret);
}
// ── Meta Ads OAuth: GET /api/ads/meta-auth ───────────────────────────────────
// Returns the Meta OAuth URL so the frontend can redirect the user.
router.get('/meta-auth', authMiddleware, requirePermission('ads'), (req, res) => {
    if (!isMetaConfigured()) {
        res.json({ configured: false });
        return;
    }
    const { appId, redirectUri } = getMetaCredentials();
    const state = Buffer.from(String(req.userId)).toString('base64');
    const scope = 'ads_read,ads_management';
    const authUrl = `https://www.facebook.com/v21.0/dialog/oauth` +
        `?client_id=${encodeURIComponent(appId)}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&scope=${encodeURIComponent(scope)}` +
        `&response_type=code` +
        `&state=${encodeURIComponent(state)}`;
    res.json({ configured: true, authUrl });
});
// ── Meta Ads OAuth: GET /api/ads/meta-callback ───────────────────────────────
// Public — Meta redirects here after user approves. No authMiddleware.
router.get('/meta-callback', async (req, res) => {
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const { code, state, error: oauthError } = req.query;
    if (oauthError) {
        res.redirect(`${frontendUrl}/ads?meta_error=${encodeURIComponent(oauthError)}`);
        return;
    }
    if (!code || !state) {
        res.redirect(`${frontendUrl}/ads?meta_error=Parámetros+inválidos`);
        return;
    }
    try {
        const userId = parseInt(Buffer.from(state, 'base64').toString(), 10);
        if (isNaN(userId))
            throw new Error('Estado de sesión inválido');
        const { appId, appSecret, redirectUri } = getMetaCredentials();
        // 1. Exchange code for short-lived token
        const tokenUrl = `https://graph.facebook.com/v21.0/oauth/access_token` +
            `?client_id=${encodeURIComponent(appId)}` +
            `&client_secret=${encodeURIComponent(appSecret)}` +
            `&redirect_uri=${encodeURIComponent(redirectUri)}` +
            `&code=${encodeURIComponent(code)}`;
        const tokenRes = await fetch(tokenUrl);
        const tokenJson = await tokenRes.json();
        if (!tokenJson.access_token)
            throw new Error(tokenJson.error?.message || 'No se recibió access_token de Meta');
        // 2. Exchange for long-lived token (~60 days)
        const llUrl = `https://graph.facebook.com/v21.0/oauth/access_token` +
            `?grant_type=fb_exchange_token` +
            `&client_id=${encodeURIComponent(appId)}` +
            `&client_secret=${encodeURIComponent(appSecret)}` +
            `&fb_exchange_token=${encodeURIComponent(tokenJson.access_token)}`;
        const llRes = await fetch(llUrl);
        const llJson = await llRes.json();
        const longToken = llJson.access_token || tokenJson.access_token;
        // 3. Fetch user's ad accounts
        const accountsUrl = `https://graph.facebook.com/v21.0/me/adaccounts` +
            `?fields=id,name,account_status,currency` +
            `&access_token=${encodeURIComponent(longToken)}`;
        const accountsRes = await fetch(accountsUrl);
        const accountsJson = await accountsRes.json();
        const accounts = accountsJson.data || [];
        const db = getDb();
        if (accounts.length === 0) {
            // No ad accounts found — save token anyway, let user pick manually
            db.prepare("UPDATE users SET meta_ads_token = ?, meta_ads_account_id = '' WHERE id = ?")
                .run(longToken, userId);
            res.redirect(`${frontendUrl}/ads?meta_error=No+se+encontraron+cuentas+publicitarias+en+este+perfil`);
            return;
        }
        if (accounts.length === 1) {
            // Auto-select the only account
            const acct = accounts[0];
            db.prepare('UPDATE users SET meta_ads_token = ?, meta_ads_account_id = ? WHERE id = ?')
                .run(longToken, acct.id, userId);
            res.redirect(`${frontendUrl}/ads?meta_connected=1&meta_account=${encodeURIComponent(acct.name || acct.id)}`);
            return;
        }
        // Multiple accounts — send list to frontend for user to pick
        // Save token first so the picker can use it
        db.prepare("UPDATE users SET meta_ads_token = ?, meta_ads_account_id = '' WHERE id = ?")
            .run(longToken, userId);
        const accountsParam = encodeURIComponent(JSON.stringify(accounts.map((a) => ({ id: a.id, name: a.name || a.id, status: a.account_status }))));
        res.redirect(`${frontendUrl}/ads?meta_pick_account=${accountsParam}`);
    }
    catch (err) {
        console.error('[Meta Ads OAuth]', err.message);
        res.redirect(`${frontendUrl}/ads?meta_error=${encodeURIComponent(err.message)}`);
    }
});
// ── Meta Ads: GET connection status ──────────────────────────────────────────
router.get('/meta-status', authMiddleware, requirePermission('ads'), (req, res) => {
    try {
        const db = getDb();
        const user = db.prepare('SELECT meta_ads_token, meta_ads_account_id FROM users WHERE id = ?').get(req.userId);
        const connected = !!(user?.meta_ads_token && user?.meta_ads_account_id);
        res.json({
            connected,
            account_id: connected ? user.meta_ads_account_id : null,
            oauth_configured: isMetaConfigured(),
        });
    }
    catch (error) {
        console.error('Meta status error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// ── Meta Ads: PUT connect (manual token — fallback when OAuth not configured) ─
router.put('/meta-connect', authMiddleware, requirePermission('ads'), async (req, res) => {
    try {
        const { token, account_id } = req.body;
        if (!token?.trim() || !account_id?.trim()) {
            res.status(400).json({ error: 'Token y Account ID son requeridos.' });
            return;
        }
        const rawId = account_id.trim().replace(/^act_/i, '');
        const normId = `act_${rawId}`;
        // Verify credentials against Meta Graph API before saving
        let metaData = {};
        try {
            const verifyUrl = `https://graph.facebook.com/v21.0/${normId}?fields=id,name,currency,account_status&access_token=${encodeURIComponent(token.trim())}`;
            const verifyRes = await fetch(verifyUrl);
            metaData = await verifyRes.json();
            if (metaData.error) {
                res.status(400).json({ error: `Meta Ads rechazó las credenciales: ${metaData.error.message}` });
                return;
            }
        }
        catch (fetchErr) {
            console.warn('Could not verify Meta credentials (network):', fetchErr);
        }
        const db = getDb();
        db.prepare('UPDATE users SET meta_ads_token = ?, meta_ads_account_id = ? WHERE id = ?')
            .run(token.trim(), normId, req.userId);
        res.json({
            success: true,
            account_id: normId,
            account_name: metaData.name || normId,
            currency: metaData.currency || 'CLP',
        });
    }
    catch (error) {
        console.error('Meta connect error:', error);
        res.status(500).json({ error: 'Error interno al guardar credenciales.' });
    }
});
// ── Meta Ads: PUT pick account (after OAuth with multiple accounts) ───────────
router.put('/meta-pick-account', authMiddleware, requirePermission('ads'), (req, res) => {
    try {
        const { account_id } = req.body;
        if (!account_id?.trim()) {
            res.status(400).json({ error: 'account_id requerido.' });
            return;
        }
        const db = getDb();
        // Verify user has a token already (set during OAuth callback)
        const user = db.prepare('SELECT meta_ads_token FROM users WHERE id = ?').get(req.userId);
        if (!user?.meta_ads_token) {
            res.status(400).json({ error: 'No hay token OAuth. Conecta nuevamente.' });
            return;
        }
        db.prepare('UPDATE users SET meta_ads_account_id = ? WHERE id = ?').run(account_id.trim(), req.userId);
        res.json({ success: true, account_id: account_id.trim() });
    }
    catch (error) {
        console.error('Meta pick account error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// ── Meta Ads: DELETE disconnect ───────────────────────────────────────────────
router.delete('/meta-disconnect', authMiddleware, requirePermission('ads'), (req, res) => {
    try {
        const db = getDb();
        db.prepare("UPDATE users SET meta_ads_token = '', meta_ads_account_id = '' WHERE id = ?").run(req.userId);
        res.json({ success: true });
    }
    catch (error) {
        console.error('Meta disconnect error:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});
// ── Meta Ads: POST import real campaigns ─────────────────────────────────────
router.post('/meta-import', authMiddleware, requirePermission('ads'), async (req, res) => {
    try {
        const db = getDb();
        const user = db.prepare('SELECT meta_ads_token, meta_ads_account_id FROM users WHERE id = ?').get(req.userId);
        if (!user?.meta_ads_token || !user?.meta_ads_account_id) {
            res.status(400).json({ error: 'Cuenta de Meta Ads no conectada.' });
            return;
        }
        const token = user.meta_ads_token;
        const accountId = user.meta_ads_account_id;
        const BASE = 'https://graph.facebook.com/v21.0';
        // 1. Get campaigns list
        const campsUrl = `${BASE}/${accountId}/campaigns?fields=id,name,status,objective&limit=50&access_token=${encodeURIComponent(token)}`;
        const campsRes = await fetch(campsUrl);
        const campsJson = await campsRes.json();
        if (campsJson.error) {
            res.status(400).json({ error: `Meta API error: ${campsJson.error.message}` });
            return;
        }
        const campaigns = campsJson.data || [];
        if (campaigns.length === 0) {
            res.json({ success: true, imported: 0, message: 'No se encontraron campañas en esta cuenta.' });
            return;
        }
        const rows = [];
        for (const camp of campaigns) {
            const insightUrl = `${BASE}/${camp.id}/insights` +
                `?fields=spend,reach,clicks,actions,action_values` +
                `&date_preset=last_30d&time_increment=1&limit=31` +
                `&access_token=${encodeURIComponent(token)}`;
            try {
                const insRes = await fetch(insightUrl);
                const insJson = await insRes.json();
                const insightDays = insJson.data || [];
                for (const day of insightDays) {
                    const spend = parseFloat(day.spend || '0');
                    const reach = parseInt(day.reach || '0', 10);
                    const clicks = parseInt(day.clicks || '0', 10);
                    const actions = day.actions || [];
                    const conversions = actions
                        .filter((a) => ['lead', 'offsite_conversion.fb_pixel_lead', 'purchase', 'offsite_conversion.fb_pixel_purchase'].includes(a.action_type))
                        .reduce((sum, a) => sum + parseInt(a.value || '0', 10), 0);
                    const actionValues = day.action_values || [];
                    const revenue = actionValues
                        .filter((a) => ['purchase', 'offsite_conversion.fb_pixel_purchase'].includes(a.action_type))
                        .reduce((sum, a) => sum + parseFloat(a.value || '0'), 0);
                    const ctr = reach > 0 ? (clicks / reach) * 100 : 0;
                    const cpa = conversions > 0 ? spend / conversions : 0;
                    const roas = spend > 0 ? revenue / spend : 0;
                    const status = camp.status === 'ACTIVE' ? 'Active' : camp.status === 'PAUSED' ? 'Paused' : 'Terminada';
                    rows.push({
                        name: camp.name, status, spend, revenue, reach, clicks, conversions,
                        roas: Number(roas.toFixed(2)), cpa: Number(cpa.toFixed(2)),
                        ctr: Number(ctr.toFixed(4)),
                        date: day.date_start || new Date().toISOString().split('T')[0],
                    });
                }
            }
            catch (campErr) {
                console.warn(`Could not fetch insights for campaign ${camp.id}:`, campErr);
            }
        }
        // Phase B — bulk insert synchronously
        const stmt = db.prepare(`
      INSERT INTO campaigns (user_id, name, platform, status, spend, revenue, reach, clicks, conversions, roas, cpa, ctr, date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
        const insertAll = db.transaction((data) => {
            for (const r of data) {
                stmt.run(req.userId, r.name, 'Meta Ads', r.status, r.spend, r.revenue, r.reach, r.clicks, r.conversions, r.roas, r.cpa, r.ctr, r.date);
            }
        });
        db.prepare('DELETE FROM campaigns WHERE user_id = ? AND platform = ?').run(req.userId, 'Meta Ads');
        insertAll(rows);
        res.json({
            success: true,
            imported: rows.length,
            message: `${rows.length} registros importados desde ${campaigns.length} campañas de Meta Ads.`,
        });
    }
    catch (error) {
        console.error('Meta import error:', error);
        res.status(500).json({ error: 'Error al importar campañas desde Meta Ads.' });
    }
});
// ── POST /api/ads/sync — demo data generator ────────────────────────────────
router.post('/sync', authMiddleware, requirePermission('ads'), (req, res) => {
    try {
        const db = getDb();
        const platform = req.body.platform || 'Meta Ads';
        const campaignNames = [
            'Retargeting - Leads Calientes Q3',
            'Lookalike 1% - Interesados B2B',
            'Campaña DPA - Catálogo Servicios',
            'Brand Awareness - Top of Funnel',
            'Conversiones - Demo Gratuita',
        ];
        const generateCampaignsForLast30Days = () => {
            const generated = [];
            const today = new Date();
            for (let i = 0; i < 30; i++) {
                const campaignsCount = Math.floor(Math.random() * 3) + 1;
                const d = new Date(today);
                d.setDate(d.getDate() - i);
                const dateStr = d.toISOString().split('T')[0];
                for (let j = 0; j < campaignsCount; j++) {
                    const spend = Math.floor(Math.random() * 450) + 50;
                    const roasMultiplier = (Math.random() * 3.3 + 1.2).toFixed(2);
                    const revenue = spend * parseFloat(roasMultiplier);
                    const reach = Math.floor(spend * (Math.random() * 150 + 50));
                    const clicks = Math.floor(reach * (Math.random() * 0.04 + 0.01));
                    const conversions = Math.floor(clicks * (Math.random() * 0.18 + 0.02));
                    const ctr = reach > 0 ? (clicks / reach) * 100 : 0;
                    const cpa = conversions > 0 ? spend / conversions : 0;
                    generated.push({
                        user_id: req.userId, name: campaignNames[Math.floor(Math.random() * campaignNames.length)],
                        platform, status: 'Active', spend, revenue, reach, clicks, conversions,
                        roas: parseFloat(roasMultiplier), cpa: Number(cpa.toFixed(2)), ctr: Number(ctr.toFixed(2)), date: dateStr,
                    });
                }
            }
            return generated;
        };
        const newCampaigns = generateCampaignsForLast30Days();
        const stmt = db.prepare(`INSERT INTO campaigns (user_id, name, platform, status, spend, revenue, reach, clicks, conversions, roas, cpa, ctr, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
        const insertMany = db.transaction((camps) => {
            for (const c of camps)
                stmt.run(c.user_id, c.name, c.platform, c.status, c.spend, c.revenue, c.reach, c.clicks, c.conversions, c.roas, c.cpa, c.ctr, c.date);
        });
        const existing = db.prepare('SELECT COUNT(*) as count FROM campaigns WHERE user_id = ? AND platform = ?').get(req.userId, platform);
        if (existing.count > 0)
            db.prepare('DELETE FROM campaigns WHERE user_id = ? AND platform = ?').run(req.userId, platform);
        insertMany(newCampaigns);
        res.status(201).json({ success: true, message: `Sincronizadas ${newCampaigns.length} campañas de ${platform}` });
    }
    catch (error) {
        console.error('Sync ads error:', error);
        res.status(500).json({ error: 'Error interno sincronizando Ads' });
    }
});
export default router;
