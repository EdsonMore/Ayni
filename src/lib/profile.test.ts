/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cents, MAX_DEPOSIT, MAX_GOAL } from './profile.ts';

test('cents valida y redondea montos de la alcancía', () => {
  assert.equal(cents(0.5, MAX_DEPOSIT), 0.5);
  assert.equal(cents(1.005, MAX_DEPOSIT), 1); // redondeo a céntimos
  assert.equal(cents(5, MAX_DEPOSIT), 5);
  assert.equal(cents(0, MAX_DEPOSIT), null);
  assert.equal(cents(-1, MAX_DEPOSIT), null);
  assert.equal(cents(1001, MAX_DEPOSIT), null);
  assert.equal(cents('5', MAX_DEPOSIT), null); // llega por JSON: nada de strings
  assert.equal(cents(NaN, MAX_DEPOSIT), null);
  assert.equal(cents(0, MAX_GOAL, true), 0); // meta 0 = sin meta
  assert.equal(cents(1e9, MAX_GOAL, true), null);
});
