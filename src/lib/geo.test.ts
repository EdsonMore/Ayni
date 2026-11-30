/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coarse, distanceLabel, haversineKm } from './geo.ts';

test('Haversine: Lima → Cusco ≈ 574 km', () => {
  assert.equal(Math.round(haversineKm(-12.05, -77.04, -13.53, -71.97)), 574);
});

test('mismo punto = 0 y simétrica', () => {
  assert.equal(haversineKm(-12.05, -77.04, -12.05, -77.04), 0);
  assert.equal(haversineKm(1, 2, 3, 4), haversineKm(3, 4, 1, 2));
});

test('antípodas ≈ media vuelta (sin NaN)', () => {
  assert.equal(Math.round(haversineKm(0, 0, 0, 180)), 20015);
});

test('coarse deja 2 decimales', () => {
  assert.equal(coarse(-12.046374), -12.05);
  assert.equal(coarse(-77.042793), -77.04);
});

test('etiqueta de la tarjeta', () => {
  assert.equal(distanceLabel(null), 'Ubicación desconocida');
  assert.equal(distanceLabel(0), 'Menos de 1 km');
  assert.equal(distanceLabel(3), '3 km');
});
