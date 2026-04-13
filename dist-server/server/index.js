import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import path from 'path';
import { fileURLToPath } from 'url';
import { authMiddleware, blockSubUsers, requirePermission } from './auth.js';
import authRoutes from './routes/auth.js';
import businessUsersRoutes from './routes/businessUsers.js';
import leadsRoutes from './routes/leads.js';
import campaignsRoutes from './routes/campaigns.js';
import automationsRoutes from './routes/automations.js';
import notificationsRoutes from './routes/notifications.js';
import settingsRoutes from './routes/settings.js';
import integrationsRoutes from './routes/integrations.js';
import knowledgeRoutes from './routes/knowledge.js';
import aiRoutes from './routes/ai.js';
import dashboardRoutes from './routes/dashboard.js';
import adminRoutes from './routes/admin.js';
import adsRoutes from './routes/ads.js';
import whatsappRoutes from './routes/whatsapp.js';
import calendarRoutes from './routes/calendar.js';
import collectionsRoutes from './routes/collections.js';
import gmailRoutes from './routes/gmail.js';
import filesRoutes from './routes/files.js';
import verifyPaymentRoutes from './routes/verifyPayment.js';
import webhookOrderRoutes from './routes/webhookOrder.js';
import templatesRoutes from './routes/templates.js';
import broadcastRoutes from './routes/broadcast.js';
import customFieldsRoutes from './routes/customFields.js';
import slaRoutes from './routes/sla.js';
import analyticsRoutes from './routes/analytics.js';
import catalogRoutes from './routes/catalog.js';
import widgetRoute from './routes/widget.js';
import leadCaptureRoutes from './routes/leadCapture.js';
import dripSequencesRoutes from './routes/dripSequences.js';
import { startCollectionScheduler } from './lib/collectionScheduler.js';
import { startAbandonedCartScheduler } from './lib/abandonedCartScheduler.js';
import { startWeeklySummaryScheduler } from './lib/weeklySummaryScheduler.js';
import { startDormantScheduler } from './lib/dormantScheduler.js';
import { startBookingReminderScheduler } from './lib/bookingReminderScheduler.js';
import { startDripScheduler } from './lib/dripScheduler.js';
import { startPipelineRulesScheduler } from './lib/pipelineRulesScheduler.js';
import { buildKbEmbeddings } from './services/ragService.js';
import { getDb } from './db.js';
// Prevent process from dying on unhandled errors
process.on('uncaughtException', (err) => {
    console.error('[uncaughtException]', err);
});
process.on('unhandledRejection', (reason) => {
    console.error('[unhandledRejection]', reason);
});
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const PORT = parseInt(process.env.PORT || '3001', 10);
app.use(compression());
// Simple in-memory rate limiter
const rateLimitMap = new Map();
const LOCAL_IPS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
app.use((req, res, next) => {
    const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress || 'unknown';
    // Never rate-limit localhost (dev + same-machine production)
    if (LOCAL_IPS.has(ip)) {
        next();
        return;
    }
    const now = Date.now();
    const windowMs = 60_000;
    const maxRequests = 600; // ~10 req/s per external IP
    let entry = rateLimitMap.get(ip);
    if (!entry || now > entry.resetAt) {
        entry = { count: 1, resetAt: now + windowMs };
    }
    else {
        entry.count++;
    }
    rateLimitMap.set(ip, entry);
    if (entry.count > maxRequests) {
        res.status(429).json({ error: 'Demasiadas solicitudes. Intenta de nuevo en un minuto.' });
        return;
    }
    next();
});
// Validate critical env vars in production
if (process.env.NODE_ENV === 'production') {
    const missing = [];
    if (!process.env.APP_URL)
        missing.push('APP_URL (URL pública del servidor, ej: https://app.miempresa.com) — sin esto el envío de archivos por WhatsApp fallará silenciosamente.');
    if (!process.env.FRONTEND_URL)
        missing.push('FRONTEND_URL (URL del frontend) — CORS permitirá cualquier origen, lo que es inseguro.');
    if (missing.length > 0) {
        console.warn('\n⚠️  [CONFIG] Las siguientes variables de entorno no están configuradas en producción:');
        missing.forEach(m => console.warn(`   • ${m}`));
        console.warn('   Revisa .env.production.example para ver todas las variables requeridas.\n');
    }
}
// CORS: in production restrict to the known frontend origin
const allowedOrigins = [
    'http://localhost:3000',
    'http://localhost:3001',
    'http://localhost:5173',
    ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL] : []),
];
app.use(cors({
    origin: (origin, cb) => {
        // Allow requests with no origin (mobile apps, curl, same-origin)
        if (!origin)
            return cb(null, true);
        if (allowedOrigins.includes(origin))
            return cb(null, true);
        // In dev allow any origin to avoid friction
        if (process.env.NODE_ENV !== 'production')
            return cb(null, true);
        cb(new Error(`CORS: origin '${origin}' not allowed`));
    },
    credentials: true,
}));
app.use((_req, res, next) => { res.setHeader('ngrok-skip-browser-warning', '1'); next(); });
app.use(express.json({ limit: '250mb' }));
app.use(express.urlencoded({ extended: true }));
// Public routes (no auth required)
app.use('/widget.js', widgetRoute); // embeddable lead capture widget — served before static files
app.use('/api/auth', authRoutes);
app.use('/api', whatsappRoutes);
app.use('/api', verifyPaymentRoutes);
app.use('/api', webhookOrderRoutes); // one-click payment verification via email // includes /api/webhooks/whatsapp (public) + /api/whatsapp/* (protected inside)
// Protected routes (auth required)
app.use('/api/business-users', authMiddleware, businessUsersRoutes);
app.use('/api/leads', authMiddleware, requirePermission('chats'), leadsRoutes);
app.use('/api/campaigns', authMiddleware, requirePermission('ads'), campaignsRoutes);
app.use('/api/automations', authMiddleware, requirePermission('flows'), automationsRoutes);
app.use('/api/notifications', authMiddleware, notificationsRoutes);
app.use('/api/settings', authMiddleware, settingsRoutes);
app.use('/api/integrations', authMiddleware, requirePermission('integrations'), integrationsRoutes);
app.use('/api/knowledge', authMiddleware, blockSubUsers, knowledgeRoutes);
app.use('/api/ai', authMiddleware, requirePermission('chats'), aiRoutes);
app.use('/api/dashboard', authMiddleware, requirePermission('dashboard'), dashboardRoutes);
app.use('/api/admin', authMiddleware, blockSubUsers, adminRoutes);
app.use('/api/ads', adsRoutes); // /meta-callback is public (OAuth redirect); all other routes check auth internally
app.use('/api/calendar', calendarRoutes); // each route handles its own auth internally; /google/callback must remain public
app.use('/api/gmail', gmailRoutes); // each route handles its own auth internally; /callback must remain public
app.use('/api/collections', authMiddleware, requirePermission('chats'), collectionsRoutes);
app.use('/api/files', authMiddleware, requirePermission('chats'), filesRoutes);
app.use('/api/templates', authMiddleware, templatesRoutes);
app.use('/api/broadcast', authMiddleware, broadcastRoutes);
app.use('/api/custom-fields', authMiddleware, customFieldsRoutes);
app.use('/api/sla', authMiddleware, slaRoutes);
app.use('/api/analytics', authMiddleware, analyticsRoutes);
app.use('/api/catalog', authMiddleware, catalogRoutes);
app.use('/api/lead-capture', leadCaptureRoutes); // /submit/:formId is public; admin + business routes use authMiddleware inside
app.use('/api/drip', authMiddleware, dripSequencesRoutes);
// Serve uploaded business media files (images, videos, PDFs)
const uploadsPath = path.join(process.cwd(), 'uploads');
app.use('/uploads', express.static(uploadsPath));
// Health check
app.get('/api/health', (_req, res) => {
    const warnings = [];
    if (!process.env.JWT_SECRET)
        warnings.push('JWT_SECRET not set — using default (insecure in production)');
    if (!process.env.APP_URL && process.env.NODE_ENV === 'production')
        warnings.push('APP_URL not set — WhatsApp file sending will fail');
    if (!process.env.FRONTEND_URL && process.env.NODE_ENV === 'production')
        warnings.push('FRONTEND_URL not set — CORS allows all origins');
    res.json({
        status: warnings.length === 0 ? 'ok' : 'degraded',
        timestamp: new Date().toISOString(),
        version: '1.0.0',
        env: process.env.NODE_ENV || 'development',
        warnings: warnings.length ? warnings : undefined,
    });
});
// Production: serve static frontend
const distPath = path.join(__dirname, '..', '..', 'dist');
// Assets hashed by Vite → cache 1 year; index.html no-cache
app.use('/assets', express.static(path.join(distPath, 'assets'), { maxAge: '1y', immutable: true }));
app.use(express.static(distPath, { maxAge: 0 }));
app.get('*', (_req, res) => {
    const indexPath = path.join(distPath, 'index.html');
    res.sendFile(indexPath, (err) => {
        if (err) {
            res.status(404).json({ error: 'Frontend build not found. Run npm run build first.' });
        }
    });
});
app.listen(PORT, '0.0.0.0', () => {
    startCollectionScheduler();
    startWeeklySummaryScheduler();
    startDormantScheduler();
    startBookingReminderScheduler();
    startAbandonedCartScheduler();
    startDripScheduler();
    startPipelineRulesScheduler();
    // Build RAG embeddings for any user whose KB has no embeddings yet
    setTimeout(() => {
        try {
            const db = getDb();
            const users = db.prepare(`
        SELECT kb.user_id, kb.content
        FROM knowledge_base kb
        WHERE kb.content IS NOT NULL AND length(trim(kb.content)) > 50
          AND NOT EXISTS (
            SELECT 1 FROM kb_embeddings e WHERE e.user_id = kb.user_id
          )
      `).all();
            if (users.length > 0) {
                console.log(`[RAG] Building embeddings for ${users.length} existing user(s)...`);
                for (const u of users) {
                    buildKbEmbeddings(u.user_id, u.content).catch(() => { });
                }
            }
        }
        catch (e) { /* ignore startup errors */ }
    }, 3000);
    console.log(`
  ┌─────────────────────────────────────────────────┐
  │                                                 │
  │   🚀 Sellia Backend Server                      │
  │                                                 │
  │   API:    http://localhost:${PORT}/api            │
  │   Health: http://localhost:${PORT}/api/health     │
  │   Mode:   ${process.env.NODE_ENV || 'development'}                        │
  │                                                 │
  └─────────────────────────────────────────────────┘
  `);
});
export default app;
