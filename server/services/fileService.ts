/**
 * fileService.ts
 *
 * Handles business file lookup and delivery for the AI assistant.
 *
 * Responsibilities:
 *  - Build a context block of available files for injection into the AI prompt
 *  - Find a file by fuzzy name/description match
 *  - Find a payment-specific file automatically
 *  - Send a file (image/video/document) via WhatsApp Business API
 */

import { getDb } from '../db.js';

export interface BusinessFile {
  id: number;
  user_id: number;
  filename: string;
  original_name: string;
  mime_type: string;
  file_type: string;     // 'image' | 'video' | 'document' | 'other'
  file_size: number;
  url_path: string;
  description: string;
}

// ─── File lookup ──────────────────────────────────────────────────────────────

/** Strip extension and normalise separators for matching. */
function normalise(s: string): string {
  return s.toLowerCase().replace(/\.[^.]+$/, '').replace(/[_\-\.]/g, ' ').trim();
}

/**
 * Find a business file for a user by fuzzy match against
 * the file name and description.
 *
 * @param minScore  Minimum score required to return a match (default 1).
 *                  Use a higher value (e.g. 4) for stricter lookups like payment files.
 *                  Score reference: exact name=10, exact desc=8, substring name=5,
 *                  substring desc=4, word in name=2/word, word in desc=1/word.
 */
export function findBusinessFile(userId: number, searchTerm: string, minScore = 1): BusinessFile | null {
  const db = getDb();
  const files = db.prepare(
    'SELECT * FROM business_files WHERE user_id = ? ORDER BY created_at DESC'
  ).all(userId) as BusinessFile[];

  if (files.length === 0) return null;

  const normTerm = normalise(searchTerm);
  const termWords = normTerm.split(/\s+/).filter(w => w.length > 1);

  const scored = files.map(f => {
    const normName = normalise(f.original_name);
    const normDesc = normalise(f.description || '');
    let score = 0;

    // Exact normalised match
    if (normName === normTerm) score += 10;
    if (normDesc === normTerm) score += 8;
    // Substring match
    if (normName.includes(normTerm)) score += 5;
    if (normDesc.includes(normTerm)) score += 4;
    // Word-level match
    for (const w of termWords) {
      if (normName.includes(w)) score += 2;
      if (normDesc.includes(w)) score += 1;
    }
    return { file: f, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0].score >= minScore ? scored[0].file : null;
}

/**
 * Find a payment file for a user.
 * Tries the payment concept from PAGO_REQUERIDO first, then generic payment keywords.
 */
export function findPaymentFile(userId: number, concepto?: string): BusinessFile | null {
  const candidates = [
    concepto,
    'datos_pago', 'datos de pago', 'pago', 'transferencia', 'cuenta bancaria',
    'banco', 'payment', 'factura', 'comprobante',
  ].filter(Boolean) as string[];

  // Require at least a substring-level match (score >= 4) for payment files.
  // This prevents loosely related files (e.g. farm photos) from being returned
  // just because a single generic word like "pago" appears in their description.
  // Also exclude video files — payment files should only be PDFs or images.
  for (const term of candidates) {
    const found = findBusinessFile(userId, term, 4);
    if (found && found.file_type !== 'video') {
      return found;
    }
  }
  return null;
}

// ─── AI context block ─────────────────────────────────────────────────────────

/**
 * Build a structured context block listing available files.
 * This is injected into the AI system prompt so it knows what files exist
 * and how to request them to be sent.
 *
 * Returns empty string if no files exist (keeps prompt clean).
 */
const SECTION_LABELS: Record<string, string> = {
  negocio:      'Negocio',
  servicios:    'Servicios / Precios',
  instalaciones: 'Instalaciones',
  pagos:        'Métodos de Pago',
  faq:          'FAQ',
  cancelacion:  'Cancelación / Reservas',
  '':           'General',
};

export function buildFilesContextBlock(userId: number): string {
  const db = getDb();
  const files = db.prepare(
    'SELECT original_name, file_type, description, kb_section FROM business_files WHERE user_id = ? ORDER BY kb_section ASC, created_at DESC LIMIT 30'
  ).all(userId) as any[];

  if (files.length === 0) {
    return '\nNOTA INTERNA DEL SISTEMA: No hay archivos de negocio configurados. PROHIBIDO prometer o decir que enviarás archivos, imágenes, PDFs, catálogos ni datos de pago por este chat. Si el cliente pide datos de pago, responde: "Los datos de pago te serán enviados por nuestro equipo en breve."\n';
  }

  // Group by section
  const grouped: Record<string, any[]> = {};
  for (const f of files) {
    const sec = f.kb_section || '';
    if (!grouped[sec]) grouped[sec] = [];
    grouped[sec].push(f);
  }

  const lines: string[] = ['', 'ARCHIVOS DEL NEGOCIO (disponibles para enviar al cliente):'];

  for (const [sec, secFiles] of Object.entries(grouped)) {
    lines.push(`[${SECTION_LABELS[sec] || sec}]`);
    for (const f of secFiles) {
      const nameNoExt = f.original_name.replace(/\.[^.]+$/, '');
      const typeLabel = f.file_type === 'image' ? 'imagen' : f.file_type === 'video' ? 'video' : 'documento';
      lines.push(`  - "${nameNoExt}" [${typeLabel}]${f.description ? ` — ${f.description}` : ''}`);
    }
  }

  lines.push('');
  lines.push('🚨 REGLA ABSOLUTA DE ARCHIVOS — LEE ESTO PRIMERO:');
  lines.push('1. NUNCA escribas nombres ni descripciones de archivos en el texto. NUNCA. Ni nombre, ni extensión, ni la descripción del archivo.');
  lines.push('2. Para enviar un archivo usa ÚNICAMENTE el marcador: ENVIAR_ARCHIVO:{"file_name":"nombre_sin_extension"}');
  lines.push('3. Puedes enviar MÚLTIPLES archivos en un mismo turno poniendo un marcador por línea al final de tu respuesta.');
  lines.push('4. FORMATO CORRECTO (múltiples fotos):');
  lines.push('   Aquí tienes fotos de los animales:');
  lines.push('   ENVIAR_ARCHIVO:{"file_name":"animales granja"}');
  lines.push('   ENVIAR_ARCHIVO:{"file_name":"animales3"}');
  lines.push('5. FORMATO INCORRECTO (PROHIBIDO):');
  lines.push('   "Caballos" ← PROHIBIDO (descripción del archivo como texto)');
  lines.push('   "Llamas" ← PROHIBIDO (descripción del archivo como texto)');
  lines.push('   "granja.png" ← PROHIBIDO (nombre con extensión como texto)');
  lines.push('   El archivo ya incluye su descripción como caption automáticamente. NO la repitas como texto.');
  lines.push('⚠️ Palabras como "bacan", "ok", "sí" en contexto de reserva/pago NO son solicitudes de fotos → NO emitas ENVIAR_ARCHIVO.');
  lines.push('Si el cliente pide un VIDEO → usa el file_name del archivo [video]. Si pide FOTO o IMAGEN → usa file_name de archivos [imagen].');

  return lines.join('\n');
}

// ─── WhatsApp file delivery ───────────────────────────────────────────────────

/**
 * Send a business file via WhatsApp Business API.
 *
 * @param phoneNumberId  - WA phone number ID from config
 * @param accessToken    - Meta access token
 * @param toPhone        - recipient phone number
 * @param file           - file record from business_files
 * @param appUrl         - public base URL of the server (e.g. https://myserver.com)
 */
export async function sendFileViaWhatsApp(
  phoneNumberId: string,
  accessToken: string,
  toPhone: string,
  file: BusinessFile,
  appUrl: string
): Promise<boolean> {
  try {
    // Build the publicly accessible URL for Meta to fetch
    const fileUrl = `${appUrl}${file.url_path}`;

    let body: Record<string, any> = {
      messaging_product: 'whatsapp',
      to: toPhone,
    };

    if (file.file_type === 'image') {
      body.type = 'image';
      body.image = { link: fileUrl };
    } else if (file.file_type === 'video') {
      body.type = 'video';
      body.video = { link: fileUrl };
    } else {
      // PDF / document / other
      body.type = 'document';
      body.document = {
        link: fileUrl,
        filename: file.original_name,
      };
    }

    const resp = await fetch(
      `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      }
    );

    if (!resp.ok) {
      const errData = await resp.json().catch(() => ({}));
      console.error(`[FileService] WA media send failed: ${JSON.stringify(errData)}`);
      return false;
    }

    console.log(`[FileService] ✅ File sent via WhatsApp: "${file.original_name}" → ${toPhone}`);
    return true;
  } catch (err: any) {
    console.error(`[FileService] Error sending file: ${err.message}`);
    return false;
  }
}

// ─── Marker extractor ─────────────────────────────────────────────────────────

/**
 * Extract ENVIAR_ARCHIVO:{...} from AI response text.
 * Returns the parsed action and the cleaned text (marker removed).
 */
export function extractFileAction(text: string): {
  fileActions: { file_name: string }[];
  /** @deprecated use fileActions[0] */
  fileAction: { file_name: string } | null;
  cleanText: string;
} {
  const MARKER = 'ENVIAR_ARCHIVO:';
  const fileActions: { file_name: string }[] = [];
  let remaining = text;
  let cleanText = '';

  while (true) {
    const idx = remaining.indexOf(MARKER);
    if (idx === -1) { cleanText += remaining; break; }

    cleanText += remaining.slice(0, idx);
    const jsonStart = remaining.indexOf('{', idx);
    if (jsonStart === -1) { cleanText += remaining.slice(idx); break; }

    let depth = 0, jsonEnd = -1;
    for (let i = jsonStart; i < remaining.length; i++) {
      if (remaining[i] === '{') depth++;
      else if (remaining[i] === '}') { depth--; if (depth === 0) { jsonEnd = i; break; } }
    }
    if (jsonEnd === -1) { cleanText += remaining.slice(idx); break; }

    try {
      const parsed = JSON.parse(remaining.slice(jsonStart, jsonEnd + 1));
      if (parsed.file_name) fileActions.push(parsed);
    } catch { /* ignore malformed */ }

    remaining = remaining.slice(jsonEnd + 1);
  }

  return { fileActions, fileAction: fileActions[0] ?? null, cleanText: cleanText.replace(/\s{2,}/g, ' ').trim() };
}
