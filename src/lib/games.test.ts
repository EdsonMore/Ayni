/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHALLENGES, MISSION_TYPES, MISSIONS, pickChallenge, timeline } from './games.ts';

test('3 misiones con sus puntos', () => {
  assert.deepEqual(MISSION_TYPES.map((t) => MISSIONS[t].points), [10, 30, 50]);
});

test('la ruleta nunca repite el reto anterior y cubre todos', () => {
  const n = CHALLENGES.length;
  for (let prev = 0; prev < n; prev++)
    for (let k = 0; k < n - 1; k++) {
      const i = pickChallenge(prev, () => k / (n - 1));
      assert.notEqual(i, prev);
      assert.ok(i >= 0 && i < n);
    }
  assert.equal(pickChallenge(null, () => 0.9999), n - 1);
  assert.equal(pickChallenge(n - 1, () => 0.9999), n - 2);
});

test('timeline ordena por fecha y termina en hoy', () => {
  const t = timeline({
    today: '2026-11-30', startDate: '2024-02-14', firstAnswerDay: '2026-10-01',
    firstMemory: { day: '2025-01-05', title: 'Playa', photo: true },
    daysTogether: 1020, answers: 12, memories: 3,
  });
  assert.deepEqual(t.map((m) => m.day), ['2024-02-14', '2025-01-05', '2026-10-01', '2026-11-30']);
  assert.match(t[1].title, /primera foto: «Playa»/);
  assert.equal(t[3].title, 'Hoy llevan 1020 días juntos, 12 respuestas y 3 recuerdos');
});

test('timeline sin datos solo muestra hoy', () => {
  const t = timeline({ today: '2026-11-30', startDate: null, firstMemory: null, firstAnswerDay: null, daysTogether: null, answers: 0, memories: 0 });
  assert.deepEqual(t, [{ day: '2026-11-30', emoji: '🌟', title: 'Hoy llevan 0 respuestas y 0 recuerdos' }]);
});
