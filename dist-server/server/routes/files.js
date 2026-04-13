/**
 * files.ts — Business media files (images, videos, PDFs)
 *
 * Endpoints:
 *   GET    /api/files            → list files for the authenticated user
 *   POST   /api/files/upload     → upload a file (base64 in JSON body)
 *   DELETE /api/files/:id        → delete a file
 *   GET    /api/files/:id/info   → metadata for one file
 *
 * Storage: files are saved to  <project_root>/uploads/<userId>/<uuid>.<ext>
 * They are served statically at  /uploads/<userId>/<uuid>.<ext>
 *
 * Upload request body:
 * {
 *   "filename": "catalogo.pdf",
 *   "mimeType": "application/pdf",
 *   "data": "<base64 string>",
 *   "description": "Catálogo de productos 2026"  // optional
 * }
 *
 * No external dependencies required — uses Node built-ins only.
 */
import { Router } from 'express';
import { getDb } from '../db.js';
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { fileURLToPath } from 'url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// Resolve uploads directory at project root (works in both dev and compiled dist-server/)
const UPLOADS_ROOT = path.join(process.cwd(), 'uploads');
const router = Router();
// ─── helpers ─────────────────────────────────────────────────────────────────
function getFileType(mimeType) {
    if (mimeType.startsWith('image/'))
        return 'image';
    if (mimeType.startsWith('video/'))
        return 'video';
    if (mimeType === 'application/pdf')
        return 'document';
    if (mimeType.startsWith('text/'))
        return 'document';
    if ([
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ].includes(mimeType))
        return 'document';
    return 'other';
}
function getExtFromMime(mimeType, originalName) {
    const fromOriginal = path.extname(originalName).toLowerCase();
    if (fromOriginal)
        return fromOriginal;
    const map = {
        'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif',
        'image/webp': '.webp', 'image/svg+xml': '.svg',
        'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov',
        'application/pdf': '.pdf',
        'text/plain': '.txt', 'text/csv': '.csv',
    };
    return map[mimeType] || '';
}
function ensureUserDir(userId) {
    const userDir = path.join(UPLOADS_ROOT, String(userId));
    if (!fs.existsSync(userDir))
        fs.mkdirSync(userDir, { recursive: true });
    return userDir;
}
// Validate base64 string size (rough check: 3/4 of chars ≈ bytes)
const MAX_FILE_SIZE = 200 * 1024 * 1024; // 200 MB decoded
// ─── GET /api/files — list user's files ──────────────────────────────────────
router.get('/', (req, res) => {
    try {
        const db = getDb();
        const files = db.prepare('SELECT id, filename, original_name, mime_type, file_type, file_size, url_path, description, created_at FROM business_files WHERE user_id = ? ORDER BY created_at DESC').all(req.userId);
        res.json({ files });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// ─── POST /api/files/upload — upload a file ───────────────────────────────────
router.post('/upload', async (req, res) => {
    try {
        const { filename, mimeType, data, description = '' } = req.body;
        if (!filename || !mimeType || !data) {
            res.status(400).json({ error: 'Se requieren filename, mimeType y data (base64).' });
            return;
        }
        // Decode base64
        const buffer = Buffer.from(data, 'base64');
        if (buffer.byteLength > MAX_FILE_SIZE) {
            res.status(400).json({ error: 'El archivo supera el límite de 10 MB.' });
            return;
        }
        const ext = getExtFromMime(mimeType, filename);
        const uuid = randomUUID();
        const storedName = `${uuid}${ext}`;
        const fileType = getFileType(mimeType);
        const userId = req.userId;
        const userDir = ensureUserDir(userId);
        const filePath = path.join(userDir, storedName);
        fs.writeFileSync(filePath, buffer);
        // URL path relative to server root — served as static
        const urlPath = `/uploads/${userId}/${storedName}`;
        const db = getDb();
        const result = db.prepare(`
      INSERT INTO business_files (user_id, filename, original_name, mime_type, file_type, file_size, url_path, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(userId, storedName, filename, mimeType, fileType, buffer.byteLength, urlPath, description);
        res.status(201).json({
            id: result.lastInsertRowid,
            filename: storedName,
            original_name: filename,
            mime_type: mimeType,
            file_type: fileType,
            file_size: buffer.byteLength,
            url_path: urlPath,
            description,
        });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// ─── GET /api/files/:id/info — get file metadata ─────────────────────────────
router.get('/:id/info', (req, res) => {
    try {
        const db = getDb();
        const file = db.prepare('SELECT * FROM business_files WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
        if (!file) {
            res.status(404).json({ error: 'Archivo no encontrado.' });
            return;
        }
        res.json(file);
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
// ─── DELETE /api/files/:id — delete a file ────────────────────────────────────
router.delete('/:id', (req, res) => {
    try {
        const db = getDb();
        const file = db.prepare('SELECT * FROM business_files WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
        if (!file) {
            res.status(404).json({ error: 'Archivo no encontrado.' });
            return;
        }
        // Remove from disk
        const filePath = path.join(UPLOADS_ROOT, String(req.userId), file.filename);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }
        db.prepare('DELETE FROM business_files WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
        res.json({ success: true });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
export default router;
