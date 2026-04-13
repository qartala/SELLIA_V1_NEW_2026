import { Router, Response } from 'express';
import { getDb } from '../db.js';
import { AuthRequest } from '../types.js';

const router = Router();

function isAdmin(req: AuthRequest): boolean {
  const db = getDb();
  const user = db.prepare('SELECT role FROM users WHERE id = ?').get(req.actualUserId ?? req.userId) as any;
  return ['superadmin', 'subadmin'].includes(user?.role);
}

// Normalise variants to a plain comma-separated string for storage
// Accepts: string ("S, M, L"), JSON array ("[\"S\",\"M\",\"L\"]"), or JS array
function normalizeVariants(variants: any): string {
  if (!variants) return '';
  if (Array.isArray(variants)) return variants.join(', ');
  if (typeof variants === 'string') {
    try {
      const parsed = JSON.parse(variants);
      if (Array.isArray(parsed)) return parsed.join(', ');
    } catch {}
    return variants;
  }
  return '';
}

// ── Business panel routes ────────────────────────────────────────────────────

// GET /api/catalog
router.get('/', (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const products = db.prepare(
      'SELECT * FROM catalog_products WHERE user_id = ? ORDER BY position ASC, created_at ASC'
    ).all(req.userId);
    res.json(products);
  } catch (error) {
    console.error('Get catalog error:', error);
    res.status(500).json({ error: 'Error interno' });
  }
});

// POST /api/catalog
router.post('/', (req: AuthRequest, res: Response) => {
  try {
    const { name, category, price, description, variants, notes, purchase_url, active } = req.body;
    if (!name?.trim()) {
      res.status(400).json({ error: 'El nombre es obligatorio' });
      return;
    }
    const db = getDb();
    const maxPos = db.prepare('SELECT COALESCE(MAX(position), -1) as m FROM catalog_products WHERE user_id = ?').get(req.userId) as any;
    const result = db.prepare(`
      INSERT INTO catalog_products (user_id, name, category, price, description, variants, notes, purchase_url, active, position)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      req.userId,
      name.trim(),
      category || '',
      price || '',
      description || '',
      normalizeVariants(variants),
      notes || '',
      purchase_url || '',
      active !== false ? 1 : 0,
      (maxPos.m as number) + 1
    );
    const product = db.prepare('SELECT * FROM catalog_products WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(product);
  } catch (error) {
    console.error('Create product error:', error);
    res.status(500).json({ error: 'Error interno' });
  }
});

// PUT /api/catalog/:id
router.put('/:id', (req: AuthRequest, res: Response) => {
  try {
    const { name, category, price, description, variants, notes, purchase_url, active } = req.body;
    const db = getDb();
    const existing = db.prepare('SELECT id FROM catalog_products WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
    if (!existing) {
      res.status(404).json({ error: 'Producto no encontrado' });
      return;
    }
    db.prepare(`
      UPDATE catalog_products SET
        name = COALESCE(?, name),
        category = COALESCE(?, category),
        price = COALESCE(?, price),
        description = COALESCE(?, description),
        variants = COALESCE(?, variants),
        notes = COALESCE(?, notes),
        purchase_url = COALESCE(?, purchase_url),
        active = COALESCE(?, active),
        updated_at = datetime('now')
      WHERE id = ? AND user_id = ?
    `).run(
      name ?? null,
      category ?? null,
      price ?? null,
      description ?? null,
      variants !== undefined ? normalizeVariants(variants) : null,
      notes ?? null,
      purchase_url ?? null,
      active !== undefined ? (active ? 1 : 0) : null,
      req.params.id,
      req.userId
    );
    const updated = db.prepare('SELECT * FROM catalog_products WHERE id = ?').get(req.params.id);
    res.json(updated);
  } catch (error) {
    console.error('Update product error:', error);
    res.status(500).json({ error: 'Error interno' });
  }
});

// DELETE /api/catalog/:id
router.delete('/:id', (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    db.prepare('DELETE FROM catalog_products WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
    res.json({ success: true });
  } catch (error) {
    console.error('Delete product error:', error);
    res.status(500).json({ error: 'Error interno' });
  }
});

// POST /api/catalog/sync-ai — syncs the new catalog_products table to the AI (updates catalog_json for backwards compatibility)
router.post('/sync-ai', (req: AuthRequest, res: Response) => {
  try {
    const db = getDb();
    const products = db.prepare(
      'SELECT * FROM catalog_products WHERE user_id = ? AND active = 1 ORDER BY position ASC'
    ).all(req.userId) as any[];

    const catalogJson = products.map(p => ({
      id: String(p.id),
      name: p.name,
      category: p.category || '',
      price: p.price || '',
      description: p.description || '',
      variants: (p.variants || '').split(',').map((v: string) => v.trim()).filter(Boolean),
      notes: p.notes || '',
      purchase_url: p.purchase_url || '',
    }));

    // Upsert knowledge_base row for this user
    db.prepare(`
      INSERT INTO knowledge_base (user_id, content, catalog_json)
      VALUES (?, '', ?)
      ON CONFLICT(user_id) DO UPDATE SET catalog_json = excluded.catalog_json, updated_at = datetime('now')
    `).run(req.userId, JSON.stringify(catalogJson));

    res.json({ success: true, synced: catalogJson.length });
  } catch (error) {
    console.error('Sync catalog to AI error:', error);
    res.status(500).json({ error: 'Error interno' });
  }
});

// ── Admin routes (superadmin managing client catalogs) ──────────────────────

// GET /api/catalog/admin/users/:userId/products
router.get('/admin/users/:userId/products', (req: AuthRequest, res: Response) => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'No autorizado' });
      return;
    }
    const db = getDb();
    const products = db.prepare(
      'SELECT * FROM catalog_products WHERE user_id = ? ORDER BY position ASC, created_at ASC'
    ).all(parseInt(req.params.userId, 10));
    res.json(products);
  } catch (error) {
    console.error('Admin get catalog error:', error);
    res.status(500).json({ error: 'Error interno' });
  }
});

// POST /api/catalog/admin/users/:userId/products
router.post('/admin/users/:userId/products', (req: AuthRequest, res: Response) => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'No autorizado' });
      return;
    }
    const targetUserId = parseInt(req.params.userId, 10);
    const { name, category, price, description, variants, notes, purchase_url, active } = req.body;
    if (!name?.trim()) {
      res.status(400).json({ error: 'El nombre es obligatorio' });
      return;
    }
    const db = getDb();
    const maxPos = db.prepare('SELECT COALESCE(MAX(position), -1) as m FROM catalog_products WHERE user_id = ?').get(targetUserId) as any;
    const result = db.prepare(`
      INSERT INTO catalog_products (user_id, name, category, price, description, variants, notes, purchase_url, active, position)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      targetUserId,
      name.trim(),
      category || '',
      price || '',
      description || '',
      normalizeVariants(variants),
      notes || '',
      purchase_url || '',
      active !== false ? 1 : 0,
      (maxPos.m as number) + 1
    );
    const product = db.prepare('SELECT * FROM catalog_products WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(product);
  } catch (error) {
    console.error('Admin create product error:', error);
    res.status(500).json({ error: 'Error interno' });
  }
});

// PUT /api/catalog/admin/users/:userId/products/:productId
router.put('/admin/users/:userId/products/:productId', (req: AuthRequest, res: Response) => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'No autorizado' });
      return;
    }
    const targetUserId = parseInt(req.params.userId, 10);
    const { name, category, price, description, variants, notes, purchase_url, active } = req.body;
    const db = getDb();
    db.prepare(`
      UPDATE catalog_products SET
        name = COALESCE(?, name),
        category = COALESCE(?, category),
        price = COALESCE(?, price),
        description = COALESCE(?, description),
        variants = COALESCE(?, variants),
        notes = COALESCE(?, notes),
        purchase_url = COALESCE(?, purchase_url),
        active = COALESCE(?, active),
        updated_at = datetime('now')
      WHERE id = ? AND user_id = ?
    `).run(
      name ?? null,
      category ?? null,
      price ?? null,
      description ?? null,
      variants !== undefined ? normalizeVariants(variants) : null,
      notes ?? null,
      purchase_url ?? null,
      active !== undefined ? (active ? 1 : 0) : null,
      req.params.productId,
      targetUserId
    );
    const updated = db.prepare('SELECT * FROM catalog_products WHERE id = ?').get(req.params.productId);
    res.json(updated);
  } catch (error) {
    console.error('Admin update product error:', error);
    res.status(500).json({ error: 'Error interno' });
  }
});

// DELETE /api/catalog/admin/users/:userId/products/:productId
router.delete('/admin/users/:userId/products/:productId', (req: AuthRequest, res: Response) => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'No autorizado' });
      return;
    }
    const targetUserId = parseInt(req.params.userId, 10);
    const db = getDb();
    db.prepare('DELETE FROM catalog_products WHERE id = ? AND user_id = ?').run(req.params.productId, targetUserId);
    res.json({ success: true });
  } catch (error) {
    console.error('Admin delete product error:', error);
    res.status(500).json({ error: 'Error interno' });
  }
});

// POST /api/catalog/admin/users/:userId/sync-ai
router.post('/admin/users/:userId/sync-ai', (req: AuthRequest, res: Response) => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'No autorizado' });
      return;
    }
    const targetUserId = parseInt(req.params.userId, 10);
    const db = getDb();
    const products = db.prepare(
      'SELECT * FROM catalog_products WHERE user_id = ? AND active = 1 ORDER BY position ASC'
    ).all(targetUserId) as any[];

    const catalogJson = products.map(p => ({
      id: String(p.id),
      name: p.name,
      category: p.category || '',
      price: p.price || '',
      description: p.description || '',
      variants: (p.variants || '').split(',').map((v: string) => v.trim()).filter(Boolean),
      notes: p.notes || '',
      purchase_url: p.purchase_url || '',
    }));

    db.prepare(`
      INSERT INTO knowledge_base (user_id, content, catalog_json)
      VALUES (?, '', ?)
      ON CONFLICT(user_id) DO UPDATE SET catalog_json = excluded.catalog_json, updated_at = datetime('now')
    `).run(targetUserId, JSON.stringify(catalogJson));

    res.json({ success: true, synced: catalogJson.length });
  } catch (error) {
    console.error('Admin sync catalog error:', error);
    res.status(500).json({ error: 'Error interno' });
  }
});

export default router;
