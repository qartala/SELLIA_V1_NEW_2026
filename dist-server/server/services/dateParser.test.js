/**
 * dateParser.test.ts
 *
 * Run with: npx tsx server/services/dateParser.test.ts
 *
 * Tests for the server-side date validation layer.
 * No external deps — uses Node's built-in assert module.
 */
import assert from 'node:assert/strict';
import { extractDayMentions, validateDayNumber, buildDateValidationBlock, validateBookingDate, getMonthDayMap, } from './dateParser.js';
// ─── Test helpers ─────────────────────────────────────────────────────────────
let passed = 0;
let failed = 0;
function test(name, fn) {
    try {
        fn();
        console.log(`  ✅ ${name}`);
        passed++;
    }
    catch (err) {
        console.error(`  ❌ ${name}`);
        console.error(`     ${err.message}`);
        failed++;
    }
}
// ─── extractDayMentions ───────────────────────────────────────────────────────
console.log('\n[extractDayMentions]');
test('detects "viernes 16"', () => {
    const r = extractDayMentions('para el viernes 16');
    assert.equal(r.length, 1);
    assert.equal(r[0].dayName, 'viernes');
    assert.equal(r[0].dayNumber, 16);
});
test('detects "sábado 23"', () => {
    const r = extractDayMentions('quiero reservar el sábado 23');
    assert.equal(r.length, 1);
    assert.equal(r[0].dayName, 'sábado');
    assert.equal(r[0].dayNumber, 23);
});
test('detects accented and unaccented variants', () => {
    const r1 = extractDayMentions('el miercoles 5');
    assert.equal(r1.length, 1);
    assert.equal(r1[0].dayName, 'miércoles');
    const r2 = extractDayMentions('el sábado 12');
    assert.equal(r2.length, 1);
    assert.equal(r2[0].dayName, 'sábado');
});
test('detects multiple mentions', () => {
    const r = extractDayMentions('quiero lunes 6 o martes 7');
    assert.equal(r.length, 2);
    assert.equal(r[0].dayName, 'lunes');
    assert.equal(r[1].dayName, 'martes');
});
test('ignores numbers out of range', () => {
    const r = extractDayMentions('viernes 0 o viernes 32');
    assert.equal(r.length, 0);
});
test('ignores bare day names without numbers', () => {
    const r = extractDayMentions('para el viernes por favor');
    assert.equal(r.length, 0);
});
// ─── validateDayNumber ────────────────────────────────────────────────────────
// Reference: October 2026
// Oct 1 = Thursday (4). So:
// Oct 16 = Friday (5)   — "viernes 16" is VALID
// Oct 17 = Saturday (6) — "sábado 17"  is VALID
// Oct 15 = Thursday (4) — "jueves 15"  is VALID
// "jueves 16" → INVALID (16 is viernes)
// "viernes 17" → INVALID (17 is sábado)
console.log('\n[validateDayNumber — October 2026 (month index 9)]');
test('viernes 16 → valid (Oct 2026)', () => {
    const r = validateDayNumber('viernes', 16, 2026, 9);
    assert.equal(r.valid, true, `Expected valid but got: ${r.correction}`);
    assert.equal(r.resolvedDate, '2026-10-16');
    assert.equal(r.actualDayName, 'viernes');
});
test('sábado 17 → valid (Oct 2026)', () => {
    const r = validateDayNumber('sábado', 17, 2026, 9);
    assert.equal(r.valid, true, `Expected valid but got: ${r.correction}`);
    assert.equal(r.resolvedDate, '2026-10-17');
});
test('jueves 16 → INVALID, 16 is viernes (Oct 2026)', () => {
    const r = validateDayNumber('jueves', 16, 2026, 9);
    assert.equal(r.valid, false);
    assert.equal(r.actualDayName, 'viernes');
    assert.ok(r.correction?.includes('viernes'), `Correction should mention viernes: ${r.correction}`);
    assert.ok(r.correction?.includes('16'), `Correction should mention 16: ${r.correction}`);
    // Nearest Thursday in October: Oct 15 or Oct 22
    assert.ok(r.suggestedAltDate !== null, 'Should suggest an alternative date');
    const altDay = parseInt(r.suggestedAltDate.split('-')[2], 10);
    assert.ok([1, 8, 15, 22, 29].includes(altDay), `Alt should be a Thursday in Oct, got ${altDay}`);
});
test('viernes 17 → INVALID, 17 is sábado (Oct 2026)', () => {
    const r = validateDayNumber('viernes', 17, 2026, 9);
    assert.equal(r.valid, false);
    assert.equal(r.actualDayName, 'sábado');
    assert.ok(r.correction?.includes('sábado'));
});
test('day 32 → invalid (does not exist)', () => {
    const r = validateDayNumber('lunes', 32, 2026, 9);
    assert.equal(r.valid, false);
    assert.ok(r.correction?.includes('32') || r.correction?.includes('no existe'));
});
test('feb 29 in non-leap year → invalid', () => {
    const r = validateDayNumber('domingo', 29, 2026, 1); // Feb 2026 has 28 days
    assert.equal(r.valid, false);
    assert.ok(r.correction?.includes('28') || r.correction?.includes('no existe'));
});
test('feb 29 in leap year → valid if weekday matches', () => {
    // Feb 29, 2032: let's compute it
    const d = new Date(2032, 1, 29);
    const actualDow = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][d.getDay()];
    const r = validateDayNumber(actualDow, 29, 2032, 1);
    assert.equal(r.valid, true, `Expected valid for leap year Feb 29 (${actualDow}): ${r.correction}`);
});
// ─── buildDateValidationBlock ─────────────────────────────────────────────────
console.log('\n[buildDateValidationBlock]');
test('returns empty string when no day mentions', () => {
    const block = buildDateValidationBlock('quiero disponibilidad para este mes', 2026, 9);
    assert.equal(block, '');
});
test('returns correction block for jueves 16 in October 2026', () => {
    const block = buildDateValidationBlock('para el jueves 16', 2026, 9);
    assert.ok(block.includes('INCONSISTENCIA'), `Expected INCONSISTENCIA: ${block}`);
    assert.ok(block.includes('viernes'), `Expected correction to mention viernes: ${block}`);
    assert.ok(block.includes('16'));
});
test('returns validation OK block for viernes 16 in October 2026', () => {
    const block = buildDateValidationBlock('para el viernes 16', 2026, 9);
    assert.ok(block.includes('VALIDADA') || block.includes('✅'), `Expected validation OK: ${block}`);
});
test('returns correction block for viernes 18 in October 2026 (18 is domingo)', () => {
    // Oct 18, 2026: 18 = Sunday
    const dow18 = new Date(2026, 9, 18).getDay(); // should be 0 (domingo)
    assert.equal(dow18, 0, 'Oct 18, 2026 should be Sunday');
    const block = buildDateValidationBlock('para el viernes 18', 2026, 9);
    assert.ok(block.includes('INCONSISTENCIA'), `Expected correction: ${block}`);
    assert.ok(block.includes('domingo'), `Expected to mention domingo: ${block}`);
});
// ─── validateBookingDate ──────────────────────────────────────────────────────
console.log('\n[validateBookingDate]');
const futureMessages = [{ role: 'user', content: 'para el sábado 17 de octubre' }];
const wrongDayMessages = [{ role: 'user', content: 'para el jueves 16 de octubre' }]; // 16 is viernes
test('valid future date with correct day name → valid', () => {
    const r = validateBookingDate('2026-10-17', futureMessages);
    assert.equal(r.valid, true, `Expected valid: ${r.error}`);
    assert.equal(r.actualDayName, 'sábado');
});
test('past date → invalid', () => {
    const r = validateBookingDate('2020-01-01', []);
    assert.equal(r.valid, false);
    assert.ok(r.error?.includes('pasó'), `Expected "pasó" in error: ${r.error}`);
});
test('non-existent date (Feb 30) → invalid', () => {
    const r = validateBookingDate('2026-02-30', []);
    assert.equal(r.valid, false);
    assert.ok(r.error?.includes('no existe') || r.error?.includes('inválido'), r.error ?? '');
});
test('bad format → invalid', () => {
    const r = validateBookingDate('17/10/2026', []);
    assert.equal(r.valid, false);
    assert.ok(r.error?.includes('Formato'), r.error ?? '');
});
test('fecha 2026-10-16 with user saying "jueves 16" → BLOCKED (16 is viernes)', () => {
    // The user said "jueves 16" but the 16th is a viernes. The LLM incorrectly saved it.
    // Server should block the booking.
    const r = validateBookingDate('2026-10-16', wrongDayMessages);
    assert.equal(r.valid, false, `Expected blocked but got valid. Error: ${r.error}`);
    assert.ok(r.error?.includes('jueves') || r.error?.includes('viernes') || r.error?.includes('Inconsistencia'), r.error ?? '');
});
test('correct day name in message → valid', () => {
    // User said "viernes 16" and 2026-10-16 IS a viernes
    const msgs = [{ role: 'user', content: 'para el viernes 16 de octubre' }];
    const r = validateBookingDate('2026-10-16', msgs);
    assert.equal(r.valid, true, `Expected valid: ${r.error}`);
});
// ─── getMonthDayMap ───────────────────────────────────────────────────────────
console.log('\n[getMonthDayMap]');
test('October 2026 — spot checks', () => {
    const map = getMonthDayMap(2026, 9);
    assert.equal(map[1], 'jueves', `Oct 1 should be jueves, got ${map[1]}`);
    assert.equal(map[15], 'jueves', `Oct 15 should be jueves, got ${map[15]}`);
    assert.equal(map[16], 'viernes', `Oct 16 should be viernes, got ${map[16]}`);
    assert.equal(map[17], 'sábado', `Oct 17 should be sábado, got ${map[17]}`);
    assert.equal(map[18], 'domingo', `Oct 18 should be domingo, got ${map[18]}`);
    assert.equal(map[31], 'sábado', `Oct 31 should be sábado, got ${map[31]}`);
});
test('April 2026 — spot checks', () => {
    const map = getMonthDayMap(2026, 3);
    // April 1, 2026: let's compute
    const d = new Date(2026, 3, 1).getDay();
    const names = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    assert.equal(map[1], names[d], `April 1 mismatch: expected ${names[d]}, got ${map[1]}`);
    assert.equal(Object.keys(map).length, 30, 'April should have 30 days');
});
test('February 2026 — 28 days (non-leap)', () => {
    const map = getMonthDayMap(2026, 1);
    assert.equal(Object.keys(map).length, 28);
    assert.equal(map[29], undefined);
});
test('February 2024 — 29 days (leap year)', () => {
    const map = getMonthDayMap(2024, 1);
    assert.equal(Object.keys(map).length, 29);
    assert.ok(map[29] !== undefined);
});
// ─── Summary ──────────────────────────────────────────────────────────────────
console.log(`\n${'─'.repeat(50)}`);
console.log(`Results: ${passed} passed, ${failed} failed`);
if (failed > 0) {
    console.error(`\n⛔ ${failed} test(s) failed.`);
    process.exit(1);
}
else {
    console.log('\n✅ All tests passed.');
}
