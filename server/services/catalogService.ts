/**
 * catalogService.ts
 *
 * Builds a structured product/service catalog context block for injection
 * into the AI system prompt. Each business can define product cards with
 * name, price, variants, description, and notes so the agent can quote
 * accurately without the admin having to write free-form text.
 */

import { getDb } from '../db.js';

interface CatalogFile {
  id: number;
  name: string;
  type: string;
  url: string;
}

interface ProductCard {
  id: string;
  name: string;
  category: string;
  price: string;
  variants: string[];
  description: string;
  notes: string;
  files?: CatalogFile[];
  purchase_url?: string;
  related_products?: string[];
}

export function buildCatalogBlock(userId: number): string {
  const db = getDb();

  // Prefer new catalog_products table; fall back to knowledge_base.catalog_json for legacy data
  let catalog: ProductCard[] = [];

  const dbProducts = db.prepare(
    "SELECT * FROM catalog_products WHERE user_id = ? AND active = 1 ORDER BY position ASC"
  ).all(userId) as any[];

  if (dbProducts.length > 0) {
    catalog = dbProducts.map(p => ({
      id: String(p.id),
      name: p.name,
      category: p.category || '',
      price: p.price || '',
      description: p.description || '',
      variants: (p.variants || '').split(',').map((v: string) => v.trim()).filter(Boolean),
      notes: p.notes || '',
      purchase_url: p.purchase_url || '',
    }));
  } else {
    // Legacy fallback
    const row = db.prepare('SELECT catalog_json FROM knowledge_base WHERE user_id = ?').get(userId) as any;
    if (!row?.catalog_json) return '';
    try {
      catalog = JSON.parse(row.catalog_json);
    } catch {
      return '';
    }
  }

  if (!Array.isArray(catalog) || catalog.length === 0) return '';

  const lines: string[] = ['\nCATÁLOGO DE PRODUCTOS/SERVICIOS:'];
  lines.push('Usa esta información cuando el cliente pida cotizaciones o pregunte por productos/servicios específicos.\n');

  // Group by category
  const grouped: Record<string, ProductCard[]> = {};
  for (const p of catalog) {
    const cat = (p.category || '').trim();
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(p);
  }

  const filledCategories = Object.keys(grouped).filter(k => k);
  const hasMultipleCategories = filledCategories.length > 1;

  for (const [cat, products] of Object.entries(grouped)) {
    if (hasMultipleCategories && cat) lines.push(`[${cat}]`);
    for (const p of products) {
      let line = `• ${p.name}`;
      if (p.price) line += ` — Precio: ${p.price}`;
      lines.push(line);
      const variants = (p.variants || []).filter((v: string) => v.trim());
      if (variants.length > 0) {
        lines.push(`  Versiones disponibles: ${variants.join(' / ')}`);
      }
      if (p.description) lines.push(`  ${p.description}`);
      if (p.notes) lines.push(`  (${p.notes})`);
      if (p.purchase_url) lines.push(`  URL del producto: ${p.purchase_url}`);
      const related = (p.related_products || []).filter((r: string) => r.trim());
      if (related.length > 0) lines.push(`  Productos complementarios: ${related.join(', ')}`);
      if (p.files && p.files.length > 0) {
        const fileNames = p.files.map((f: CatalogFile) => f.name).join(', ');
        lines.push(`  Archivos disponibles: ${fileNames}`);
      }
    }
    if (hasMultipleCategories && cat) lines.push('');
  }

  lines.push('\nINSTRUCCIÓN DE COTIZACIÓN: Al cotizar, presenta los detalles del producto de forma natural (precio, versiones). Si hay versiones/variantes, muéstralas y pregunta cuál le interesa al cliente. Guía siempre hacia el cierre.');
  lines.push('INSTRUCCIÓN E-COMMERCE: Si el producto tiene "URL del producto", inclúyelo en tu respuesta en cuanto el cliente pregunte o muestre interés por ese producto específico. Preséntalo de forma natural, ejemplo: "Puedes ver todos los detalles aquí 👉 [url]". Además, incluye AL FINAL de tu respuesta el marcador: LINK_CARRITO:{"producto":"nombre exacto del producto","url":"url exacta del producto"}.');
  lines.push('INSTRUCCIÓN CROSS-SELLING: Si el producto tiene "Productos complementarios", después de que el cliente confirme interés en comprar o ya haya comprado, sugiere naturalmente uno de esos productos complementarios. Ejemplo: "Por cierto, muchos clientes que llevan X también agregan Y. ¿Te gustaría saber más?".');

  return lines.join('\n');
}
