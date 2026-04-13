/**
 * calendarService.ts
 *
 * Builds structured availability context from real calendar data.
 * Uses SLOT-LEVEL granularity: shows which specific hours are occupied
 * on each day, so the AI knows the rest of the hours are free.
 */

import { getDb } from '../db.js';
import { DAY_NAMES_ES_CANONICAL } from './dateParser.js';

// ─── Month detection ──────────────────────────────────────────────────────────

const MONTH_NAMES: Record<string, number> = {
  'enero': 0, 'febrero': 1, 'marzo': 2, 'abril': 3, 'mayo': 4, 'junio': 5,
  'julio': 6, 'agosto': 7, 'septiembre': 8, 'setiembre': 8, 'octubre': 9,
  'noviembre': 10, 'diciembre': 11,
  'january': 0, 'february': 1, 'march': 2, 'april': 3, 'may': 4, 'june': 5,
  'july': 6, 'august': 7, 'september': 8, 'october': 9, 'november': 10, 'december': 11,
};

// Helper: offset current month by N and return { year, month }
function monthOffset(now: Date, offset: number): { year: number; month: number } {
  const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

export function detectQueriedMonth(messages: any[]): { year: number; month: number } | null {
  const now = new Date();
  const recent = messages.slice(-8);

  // Scan user messages from MOST RECENT to oldest — first match wins.
  // This ensures "septiembre" beats "agosto" if the user switched months.
  const userMessages = recent.filter((m: any) => m.role === 'user');
  for (let i = userMessages.length - 1; i >= 0; i--) {
    const text = (userMessages[i].content || '').toLowerCase();

    // Check for explicit month names first
    for (const [name, monthIdx] of Object.entries(MONTH_NAMES)) {
      if (text.includes(name)) {
        let year = now.getFullYear();
        if (monthIdx < now.getMonth()) year += 1;
        return { year, month: monthIdx as number };
      }
    }

    // "próximo mes" / "el mes que viene" / "mes que viene" / "next month" → +1
    if (/pr[oó]ximo mes|mes que viene|mes siguiente|next month/.test(text)) {
      return monthOffset(now, 1);
    }

    // "en N meses" / "N meses más" / "dentro de N meses" (digits or words up to 6)
    const NUM_WORDS: Record<string, number> = {
      'un': 1, 'uno': 1, 'dos': 2, 'tres': 3, 'cuatro': 4, 'cinco': 5, 'seis': 6,
      'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6,
    };
    const relMatch = text.match(/(\d+|un|uno|dos|tres|cuatro|cinco|seis|one|two|three|four|five|six)\s+meses?\s*(m[aá]s|adelante|despu[eé]s|from now)?/);
    if (relMatch) {
      const raw = relMatch[1];
      const offset = /^\d+$/.test(raw) ? parseInt(raw, 10) : (NUM_WORDS[raw] ?? 0);
      if (offset >= 1 && offset <= 12) return monthOffset(now, offset);
    }

    // "este mes" / "el mes" / "mes actual" → current month
    if (/este mes|este mismo mes|mes actual|mes corriente|this month|current month/.test(text)) {
      return monthOffset(now, 0);
    }
  }

  return null;
}

// ─── Slot-level availability ──────────────────────────────────────────────────

interface SlotAvailability {
  // Days with no events at all — completely free
  freeDays: string[];           // YYYY-MM-DD
  // Days that have SOME events — partially occupied
  partialDays: Array<{
    date: string;               // YYYY-MM-DD, human-readable
    occupiedSlots: string[];    // e.g. ["09:00 (asds)", "10:00 (Visita)"]
  }>;
  queriedLabel: string;
}

function fetchEvents(userId: number, startIso: string, endIso: string): any[] {
  const db = getDb();
  return db.prepare(`
    SELECT title, start_datetime, end_datetime, all_day
    FROM calendar_events
    WHERE user_id = ? AND start_datetime >= ? AND start_datetime <= ?
    ORDER BY start_datetime ASC
    LIMIT 100
  `).all(userId, startIso, endIso) as any[];
}

function hhmm(iso: string): string {
  const d = new Date(iso);
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

function computeSlotAvailability(
  events: any[],
  daysRange: string[],         // YYYY-MM-DD list to evaluate
): Omit<SlotAvailability, 'queriedLabel'> {
  // Group events by date, storing start–end ranges
  const byDate = new Map<string, string[]>();

  for (const e of events) {
    const dateStr = e.start_datetime.substring(0, 10); // fast: "YYYY-MM-DD"
    let label: string;
    if (e.all_day) {
      label = 'Todo el día';
    } else {
      const startTime = hhmm(e.start_datetime);
      const endTime   = e.end_datetime ? hhmm(e.end_datetime) : startTime;
      // Show range only when end is meaningfully different from start
      const rangeStr = endTime && endTime !== startTime ? `${startTime}–${endTime}` : startTime;
      label = e.title ? `${rangeStr} (${e.title})` : rangeStr;
    }

    if (!byDate.has(dateStr)) byDate.set(dateStr, []);
    byDate.get(dateStr)!.push(label);
  }

  const freeDays: string[] = [];
  const partialDays: SlotAvailability['partialDays'] = [];

  for (const dateStr of daysRange) {
    if (!byDate.has(dateStr)) {
      freeDays.push(dateStr);
    } else {
      partialDays.push({ date: dateStr, occupiedSlots: byDate.get(dateStr)! });
    }
  }

  return { freeDays, partialDays };
}

export function getUpcomingAvailability(userId: number, days = 14): SlotAvailability {
  const now = new Date();
  const future = new Date(Date.now() + days * 86400000);

  const startIso = now.toISOString().replace('T', ' ').substring(0, 19);
  const endIso   = future.toISOString().replace('T', ' ').substring(0, 19);

  const events = fetchEvents(userId, now.toISOString(), future.toISOString());

  const daysRange: string[] = [];
  for (let i = 1; i <= days; i++) {
    const d = new Date(Date.now() + i * 86400000);
    daysRange.push(d.toISOString().split('T')[0]);
  }

  return {
    ...computeSlotAvailability(events, daysRange),
    queriedLabel: `próximos ${days} días`,
  };
}

export function getMonthAvailability(userId: number, year: number, month: number): SlotAvailability {
  const firstDay = new Date(year, month, 1);
  const lastDay  = new Date(year, month + 1, 0);

  const startIso = `${firstDay.toISOString().split('T')[0]}T00:00:00`;
  const endIso   = `${lastDay.toISOString().split('T')[0]}T23:59:59`;

  const events = fetchEvents(userId, startIso, endIso);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysRange: string[] = [];
  for (let d = 1; d <= lastDay.getDate(); d++) {
    const date = new Date(year, month, d);
    if (date < today) continue;
    daysRange.push(date.toISOString().split('T')[0]);
  }

  const queriedLabel = firstDay.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  return { ...computeSlotAvailability(events, daysRange), queriedLabel };
}

// ─── WhatsApp month grid builder ─────────────────────────────────────────────

const DAYS_SHORT = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MONTHS_ES  = ['Enero','Febrero','Marzo','Abril','Mayo','Junio',
                    'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

function buildWhatsAppMonthGrid(
  year: number,
  month: number,
  freeDays: string[],
  partialDays: Array<{ date: string; occupiedSlots: string[] }>
): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const lastDay    = new Date(year, month + 1, 0).getDate();
  const partialSet = new Set(partialDays.map(p => p.date));

  // Group into fixed 7-day blocks: 1-7, 8-14, 15-21, 22-28, 29-end
  const weeks: number[][] = [];
  for (let start = 1; start <= lastDay; start += 7) {
    const week: number[] = [];
    for (let d = start; d < start + 7 && d <= lastDay; d++) week.push(d);
    weeks.push(week);
  }

  const lines: string[] = [];
  lines.push(`*${MONTHS_ES[month]} ${year}*`);
  lines.push('🟢 disponible   🔴 reservado');

  let weekNum = 1;
  for (const week of weeks) {
    const futureDays = week.filter(d => new Date(year, month, d) >= today);
    if (futureDays.length === 0) { weekNum++; continue; }

    lines.push('');
    lines.push(`*Semana ${weekNum++}*`);

    const cells: string[] = [];
    for (const d of week) {
      const date    = new Date(year, month, d);
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayName = DAYS_SHORT[date.getDay()];
      if (date < today) continue; // skip past days
      const emoji = partialSet.has(dateStr) ? '🔴' : '🟢';
      cells.push(`${emoji}${dayName} ${d}`);
    }

    for (let i = 0; i < cells.length; i += 4) {
      lines.push(cells.slice(i, i + 4).join('   '));
    }
  }

  return lines.join('\n');
}

export function getMonthGridForWhatsApp(userId: number, year: number, month: number): string {
  const { freeDays, partialDays } = getMonthAvailability(userId, year, month);
  return buildWhatsAppMonthGrid(year, month, freeDays, partialDays);
}

// ─── Context block builder ────────────────────────────────────────────────────

export function buildCalendarContextBlock(userId: number, messages: any[]): string {
  const queriedMonth = detectQueriedMonth(messages);

  const result: SlotAvailability = queriedMonth
    ? getMonthAvailability(userId, queriedMonth.year, queriedMonth.month)
    : getUpcomingAvailability(userId, 14);

  const lines: string[] = [];
  lines.push(`DISPONIBILIDAD DEL CALENDARIO (${result.queriedLabel}):`);

  const totalDays = result.freeDays.length + result.partialDays.length;

  if (totalDays === 0) {
    lines.push('No hay días futuros en este período.');
    return lines.join('\n');
  }

  // ── Completely free days ────────────────────────────────────────────────────
  if (result.freeDays.length > 0) {
    const formatted = result.freeDays.map(dateStr => {
      const d = new Date(dateStr + 'T12:00:00');
      return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    });
    lines.push(`✅ DÍAS COMPLETAMENTE LIBRES (cualquier hora disponible): ${formatted.join(', ')}`);
  } else {
    lines.push('✅ DÍAS COMPLETAMENTE LIBRES: ninguno en este período.');
  }

  // ── Partially occupied days ─────────────────────────────────────────────────
  if (result.partialDays.length > 0) {
    lines.push('');
    lines.push('⚠️ DÍAS CON RESERVAS EXISTENTES:');
    for (const pd of result.partialDays) {
      const d = new Date(pd.date + 'T12:00:00');
      const label = d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
      lines.push(`  ${label}: ❌ ${pd.occupiedSlots.join(', ')}`);
    }
  }

  // ── Complete day-of-week reference for the entire queried month/period ───────
  // Build the FULL month map (not just free days) so the AI has every date → weekday
  // regardless of availability status. This is the authoritative truth for day validation.
  {
    if (queriedMonth) {
      // Full month table
      const { year: qYear, month: qMonth } = queriedMonth;
      const lastDay = new Date(qYear, qMonth + 1, 0).getDate();
      const MONTHS_ES_CAL = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
      const entries: string[] = [];
      for (let d = 1; d <= lastDay; d++) {
        const dow = new Date(qYear, qMonth, d).getDay();
        entries.push(`${d}→${DAY_NAMES_ES_CANONICAL[dow]}`);
      }
      lines.push('');
      lines.push(`📅 TABLA COMPLETA ${MONTHS_ES_CAL[qMonth].toUpperCase()} ${qYear} (día→nombre real):`);
      lines.push(entries.join('  '));
      lines.push('⚠️ ESTA TABLA ES AUTORITATIVA. Cuando el cliente mencione un día+número, verifica aquí PRIMERO. Si no coincide, corrige al cliente.');
    } else {
      // Upcoming days table (same as before for 14-day view)
      const allDays = [
        ...result.freeDays,
        ...result.partialDays.map(p => p.date),
      ].sort();
      if (allDays.length > 0) {
        const tableEntries = allDays.map(dateStr => {
          const d = new Date(dateStr + 'T12:00:00');
          return `${d.getDate()}→${DAY_NAMES_ES_CANONICAL[d.getDay()]}`;
        });
        lines.push('');
        lines.push(`📅 TABLA DE DÍAS (número→día real): ${tableEntries.join('  ')}`);
        lines.push('⚠️ Verifica SIEMPRE que el día+número del cliente coincida con esta tabla antes de responder.');
      }
    }
  }

  lines.push('');
  lines.push(
    '⚠️ REGLAS CRÍTICAS DE CALENDARIO (OBLIGATORIO CUMPLIR):\n' +
    '1. En días ✅ SIN RESERVAS → cualquier hora dentro del horario de atención del negocio está disponible.\n' +
    '2. En días ⚠️ CON RESERVAS → los rangos marcados con ❌ están ocupados.\n' +
    '3. NUNCA inventes que una hora "está ocupada" si no aparece en la lista ❌.\n' +
    '4. ⛔ ACCIÓN INMEDIATA: Cuando el cliente pida disponibilidad o fechas de un mes, emite ÚNICAMENTE el marcador MOSTRAR_CALENDARIO:YYYY-MM (ej: MOSTRAR_CALENDARIO:2026-04) y nada más. NO agregues texto antes ni después del marcador, NO hagas preguntas de seguimiento, NO pongas preámbulos. El calendario ya es suficiente respuesta — el cliente elegirá la fecha que prefiera.\n' +
    '5. ANTI-CONTRADICCIÓN: Si en un mensaje anterior dijiste que una fecha está libre, NO la contradigas. Si el cliente elige esa fecha, confirma directamente.\n' +
    '6. ⛔ CORRECCIÓN DÍA+NÚMERO (PROTOCOLO ESTRICTO):\n' +
    '   PASO 1 — Cuando el cliente mencione un día+número (ej: "viernes 16"), BUSCA el número en la TABLA COMPLETA de arriba.\n' +
    '   PASO 2 — Si el nombre del día coincide (ej: tabla dice 16→viernes): confirma normalmente.\n' +
    '   PASO 3 — Si NO coincide (ej: tabla dice 16→jueves pero cliente dijo "viernes 16"): CORRÍGELO INMEDIATAMENTE:\n' +
    '             "El 16 cae jueves, no viernes. ¿Quieres el jueves 16 o el viernes 17?"\n' +
    '             NUNCA confirmes la combinación incorrecta. NUNCA ignores el error. NUNCA respondas sobre disponibilidad antes de corregir.\n' +
    '   PASO 4 — Espera que el cliente elija una opción válida antes de continuar.\n' +
    '7. VALIDACIÓN PREVIA OBLIGATORIA: Si ves un bloque ⛔ INCONSISTENCIA DETECTADA o ✅ FECHA VALIDADA en el contexto, úsalo como verdad absoluta — ya fue verificado por el sistema. NUNCA lo contradigas.'
  );

  return lines.join('\n');
}

// ─── Single date check ────────────────────────────────────────────────────────

export function isDateAvailable(userId: number, dateStr: string): boolean {
  const db = getDb();
  const startIso = `${dateStr}T00:00:00`;
  const endIso   = `${dateStr}T23:59:59`;
  const row = db.prepare(`
    SELECT id FROM calendar_events
    WHERE user_id = ? AND start_datetime >= ? AND start_datetime <= ?
    LIMIT 1
  `).get(userId, startIso, endIso);
  return !row;
}
