/// <reference types="node" />
// Ejecutar: npm test   (Node 24 ejecuta TypeScript directamente)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, answeredPct, computeStreak, lastDays, daysBetween, multiplier, nextNinePmLima, points, todayLima } from './streak.ts';

const T = '2026-11-30';
const back = (...offsets: number[]) => offsets.map((o) => addDays(T, -o));

test('multiplicador sube cada 10 días con tope ×10', () => {
  assert.equal(multiplier(1), 1);
  assert.equal(multiplier(9), 1);
  assert.equal(multiplier(10), 2);
  assert.equal(multiplier(19), 2);
  assert.equal(multiplier(95), 10);
  assert.equal(multiplier(500), 10);
  assert.equal(points(10), 9 * 1 + 2);
});

test('sin historial = none', () => {
  assert.deepEqual(computeStreak([], T), { days: 0, points: 0, multiplier: 1, status: 'none', todayDone: false, missedDay: undefined });
});

test('racha activa hasta ayer, hoy pendiente', () => {
  const s = computeStreak(back(1, 2, 3), T);
  assert.equal(s.days, 3);
  assert.equal(s.status, 'active');
  assert.equal(s.todayDone, false);
});

test('racha activa incluyendo hoy', () => {
  const s = computeStreak(back(0, 1, 2, 3, 4, 5, 6, 7, 8, 9), T);
  assert.equal(s.days, 10);
  assert.equal(s.multiplier, 2);
});

test('falló ayer → pausada, conserva valor y ofrece rescate', () => {
  const s = computeStreak(back(2, 3, 4), T);
  assert.equal(s.status, 'paused');
  assert.equal(s.days, 3);
  assert.equal(s.missedDay, addDays(T, -1));
  assert.equal(computeStreak(back(0, 2, 3, 4), T).days, 4); // siguen cumpliendo mientras está pausada
});

test('rescatar el día perdido une la cadena', () => {
  assert.equal(computeStreak(back(0, 1, 2, 3, 4), T).status, 'active');
});

test('dos días sin cumplir → reinicia', () => {
  assert.equal(computeStreak(back(3, 4, 5), T).status, 'none');
  assert.equal(computeStreak(back(0, 3, 4, 5), T).days, 1);
});

test('días juntos', () => {
  assert.equal(daysBetween(T, T), 0);
  assert.equal(daysBetween('2025-04-20', T), 589); // cruza año y febrero
  assert.equal(daysBetween('2024-02-28', '2024-03-01'), 2); // bisiesto
});

test('"No lo dije" se entrega a las 9 pm de Lima', () => {
  const lima = (s: string) => Date.parse(s + '-05:00');
  assert.equal(nextNinePmLima(lima('2026-11-30T10:00:00')), '2026-12-01T02:00:00.000Z'); // hoy 21:00 Lima
  assert.equal(nextNinePmLima(lima('2026-11-30T20:59:59')), '2026-12-01T02:00:00.000Z');
  assert.equal(nextNinePmLima(lima('2026-11-30T21:00:00')), '2026-12-02T02:00:00.000Z'); // ya es la hora → mañana
  assert.equal(nextNinePmLima(lima('2026-12-31T23:30:00')), '2027-01-02T02:00:00.000Z'); // cruza año
});

test('últimos 14 días y % de preguntas', () => {
  const d = lastDays(T, 14);
  assert.equal(d.length, 14);
  assert.equal(d[0], '2026-11-17');
  assert.equal(d[13], T);
  assert.equal(answeredPct(1, T, T), 100); // vinculados hoy y ya respondieron
  assert.equal(answeredPct(5, addDays(T, -9), T), 50);
  assert.equal(answeredPct(0, T, T), 0);
});

test('día de Lima (UTC-5)', () => {
  assert.equal(todayLima(Date.parse('2026-12-01T04:59:00Z')), '2026-11-30');
  assert.equal(todayLima(Date.parse('2026-12-01T05:00:00Z')), '2026-12-01');
});
