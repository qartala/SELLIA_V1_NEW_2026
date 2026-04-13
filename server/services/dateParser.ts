/**
 * dateParser.ts
 *
 * Server-side date validation for Spanish natural language date expressions.
 * Runs BEFORE the LLM sees the message (to inject corrections) and
 * AFTER the LLM responds (to validate CITA_AGENDADA before saving).
 *
 * This is a deterministic layer — no AI, no guessing. Pure date math.
 */

// ─── Constants ────────────────────────────────────────────────────────────────

export const DAY_NAMES_ES_CANONICAL = [
  'domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado',
];

const DAY_INDEX: Record<string, number> = {
  'domingo': 0, 'lunes': 1, 'martes': 2,
  'miércoles': 3, 'miercoles': 3,
  'jueves': 4, 'viernes': 5,
  'sábado': 6, 'sabado': 6,
};

const MONTHS_ES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

// ─── Core types ───────────────────────────────────────────────────────────────

export interface DayMention {
  raw: string;
  dayName: string;       // normalised: "jueves"
  dayNumber: number;     // 17
}

export interface ValidationResult {
  valid: boolean;
  resolvedDate: string | null;   // YYYY-MM-DD of dayNumber in context month
  actualDayName: string;         // what dayNumber really is
  suggestedAltDate: string | null; // nearest same dayName in the month
  correction: string | null;     // human-readable correction message
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Normalise a day name from user input to canonical form. */
function normaliseDayName(raw: string): string {
  return raw.toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/miercoles/g, 'miércoles')
    .replace(/sabado/g,    'sábado');
}

/** Return YYYY-MM-DD string for a JS Date (local calendar). */
function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// ─── Extraction ───────────────────────────────────────────────────────────────

/**
 * Extract all "dayName dayNumber" patterns from a text string.
 * Matches: "jueves 17", "el viernes 23", "sábado 5", "para el lunes 2"
 */
export function extractDayMentions(text: string): DayMention[] {
  const pattern = /\b(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\s+(\d{1,2})\b/gi;
  const results: DayMention[] = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    const dayNumber = parseInt(match[2], 10);
    if (dayNumber < 1 || dayNumber > 31) continue;
    results.push({
      raw: match[0],
      dayName: normaliseDayName(match[1]),
      dayNumber,
    });
  }
  return results;
}

// ─── Validation ───────────────────────────────────────────────────────────────

/**
 * Validate that a "dayName dayNumber" combination is correct for a given year+month.
 * Returns the actual day name for dayNumber and whether it matches.
 */
export function validateDayNumber(
  dayName: string,
  dayNumber: number,
  year: number,
  month: number, // 0-based
): ValidationResult {
  const lastDayOfMonth = new Date(year, month + 1, 0).getDate();

  if (dayNumber < 1 || dayNumber > lastDayOfMonth) {
    return {
      valid: false,
      resolvedDate: null,
      actualDayName: '',
      suggestedAltDate: null,
      correction: `El día ${dayNumber} no existe en ${MONTHS_ES[month]} ${year} (ese mes tiene ${lastDayOfMonth} días).`,
    };
  }

  const date = new Date(year, month, dayNumber);
  const actualWeekday = date.getDay();
  const actualDayName = DAY_NAMES_ES_CANONICAL[actualWeekday];
  const resolvedDate = toDateStr(date);

  const expectedWeekday = DAY_INDEX[dayName] ?? -1;
  if (expectedWeekday === -1 || actualWeekday === expectedWeekday) {
    // Unknown day name or matches — treat as valid
    return { valid: true, resolvedDate, actualDayName, suggestedAltDate: null, correction: null };
  }

  // Mismatch: find nearest occurrence of expectedWeekday in same month
  let closest: number | null = null;
  for (let d = 1; d <= lastDayOfMonth; d++) {
    if (new Date(year, month, d).getDay() === expectedWeekday) {
      if (closest === null || Math.abs(d - dayNumber) < Math.abs(closest - dayNumber)) {
        closest = d;
      }
    }
  }

  const suggestedAltDate = closest !== null
    ? `${year}-${String(month + 1).padStart(2, '0')}-${String(closest).padStart(2, '0')}`
    : null;

  const correction = closest !== null
    ? `El ${dayNumber} de ${MONTHS_ES[month]} cae ${actualDayName}, no ${dayName}. ¿Quieres el ${actualDayName} ${dayNumber} o el ${dayName} ${closest}?`
    : `El ${dayNumber} de ${MONTHS_ES[month]} cae ${actualDayName}, no ${dayName}.`;

  return { valid: false, resolvedDate, actualDayName, suggestedAltDate, correction };
}

// ─── Pre-LLM: build injection block ──────────────────────────────────────────

/**
 * Scan the last user message for day+number mentions and build a block
 * that the LLM receives BEFORE generating its response.
 *
 * Returns an empty string if everything is consistent.
 * Returns a warning block (in Spanish) if any mismatch is found.
 */
export function buildDateValidationBlock(
  lastUserMessage: string,
  year: number,
  month: number, // 0-based
): string {
  const mentions = extractDayMentions(lastUserMessage);
  if (mentions.length === 0) return '';

  const lines: string[] = [];
  let hasError = false;

  for (const { dayName, dayNumber } of mentions) {
    const result = validateDayNumber(dayName, dayNumber, year, month);
    if (!result.valid && result.correction) {
      hasError = true;
      lines.push(`⛔ INCONSISTENCIA DETECTADA: El cliente dijo "${dayName} ${dayNumber}" pero el ${dayNumber}/${MONTHS_ES[month]}/${year} es ${result.actualDayName}.`);
      lines.push(`   → CORRECCIÓN OBLIGATORIA: "${result.correction}"`);
      if (result.suggestedAltDate) {
        const altDay = parseInt(result.suggestedAltDate.split('-')[2], 10);
        lines.push(`   → Alternativas reales: ${result.actualDayName} ${dayNumber} (${result.resolvedDate}) o ${dayName} ${altDay} (${result.suggestedAltDate})`);
      }
      lines.push(`   → NO confirmes "${dayName} ${dayNumber}". Emite la corrección al cliente y espera su elección.`);
    } else if (result.valid && result.resolvedDate) {
      lines.push(`✅ FECHA VALIDADA: "${dayName} ${dayNumber}" → ${result.resolvedDate} (${result.actualDayName}) ✓`);
    }
  }

  if (lines.length === 0) return '';

  const header = hasError
    ? '\n\n⛔ VALIDACIÓN DE FECHA — ACCIÓN REQUERIDA (ejecutar antes de responder):'
    : '\n\n📅 VALIDACIÓN DE FECHA:';

  return `${header}\n${lines.join('\n')}`;
}

// ─── Post-LLM: validate CITA_AGENDADA ────────────────────────────────────────

export interface BookingValidation {
  valid: boolean;
  actualDayName: string;
  error: string | null;
}

/**
 * Validate a CITA_AGENDADA date before saving it to the database.
 * Checks:
 *  1. Date format is valid
 *  2. Date actually exists in the calendar (no Feb 30 etc.)
 *  3. Date is not in the past
 *  4. Day name mentioned by user in last 6 messages matches the date
 */
export function validateBookingDate(
  fecha: string, // YYYY-MM-DD from CITA_AGENDADA
  recentMessages: Array<{ role: string; content: string }>,
  userTimezone = 'America/Santiago',
): BookingValidation {
  // 1. Parse and validate format
  const match = fecha.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return { valid: false, actualDayName: '', error: `Formato de fecha inválido: "${fecha}". Se esperaba YYYY-MM-DD.` };
  }

  const year  = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1; // 0-based
  const day   = parseInt(match[3], 10);

  // 2. Verify date exists
  const date = new Date(year, month, day);
  if (date.getMonth() !== month || date.getDate() !== day) {
    return { valid: false, actualDayName: '', error: `La fecha ${fecha} no existe en el calendario (día inválido para ese mes).` };
  }

  const actualDayName = DAY_NAMES_ES_CANONICAL[date.getDay()];

  // 3. Not in the past (compare against today in wall-clock terms)
  const todayLocal = new Date();
  todayLocal.setHours(0, 0, 0, 0);
  const dateLocal = new Date(year, month, day);
  if (dateLocal < todayLocal) {
    return { valid: false, actualDayName, error: `La fecha ${fecha} (${actualDayName}) ya pasó. Hoy es ${toDateStr(todayLocal)}.` };
  }

  // 4. Cross-check against day names mentioned in recent user messages
  const userMessages = recentMessages.filter(m => m.role === 'user').slice(-6);
  for (const msg of userMessages) {
    const mentions = extractDayMentions(msg.content || '');
    for (const { dayName, dayNumber } of mentions) {
      if (dayNumber === day) {
        const result = validateDayNumber(dayName, dayNumber, year, month);
        if (!result.valid) {
          return {
            valid: false,
            actualDayName,
            error: `Inconsistencia: el usuario dijo "${dayName} ${dayNumber}" pero el ${dayNumber}/${month + 1}/${year} es ${actualDayName}. ${result.correction}`,
          };
        }
      }
    }
  }

  return { valid: true, actualDayName, error: null };
}

// ─── Month day map ────────────────────────────────────────────────────────────

/**
 * Returns a complete mapping of dayNumber → dayName for every day in the month.
 * Used by calendarService to build the date table.
 */
export function getMonthDayMap(year: number, month: number): Record<number, string> {
  const lastDay = new Date(year, month + 1, 0).getDate();
  const map: Record<number, string> = {};
  for (let d = 1; d <= lastDay; d++) {
    map[d] = DAY_NAMES_ES_CANONICAL[new Date(year, month, d).getDay()];
  }
  return map;
}
