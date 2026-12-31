import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { trazar, muestrear, paradaVecina, paradaActual } = createRequire(import.meta.url)('../js/interiores/motor.js');
const rail = trazar([
  { p: [0, 0, 0], nombre: 'a' }, { p: [0, 0, -10], ojo: 1 }, { p: [0, 5, -10], nombre: 'b' }, { p: [3, 5, -10], nombre: 'c' },
]);

test('el raíl mide los tramos y recuerda solo las paradas con nombre', () => {
  assert.equal(rail.largo, 18);
  assert.deepEqual(rail.paradas, [0, 15, 18]);
});

test('muestrea pies, ojos y dirección, también en el tramo vertical y fuera de los extremos', () => {
  assert.deepEqual(muestrear(rail, 5), { x: 0, y: 0, z: -5, ojo: 1.325, dx: 0, dz: -1, agua: false });
  const v = muestrear(rail, 12.5);
  assert.deepEqual([v.y, v.dx, v.dz], [2.5, 0, 0]);
  assert.equal(muestrear(rail, 99).x, 3);
  assert.equal(muestrear(rail, -4).z, 0);
});

test('un tramo entre dos puntos de agua se marca como nado', () => {
  const r = trazar([{ p: [0, 0, 0], agua: true, ojo: 0.6 }, { p: [0, 0, -4], agua: true, ojo: 0.6 }, { p: [0, 0, -8] }]);
  assert.equal(muestrear(r, 2).agua, true);
  assert.equal(muestrear(r, 6).agua, false);
  assert.equal(muestrear(r, 2).ojo, 0.6);
});

test('siguiente y anterior se detienen en los extremos', () => {
  assert.equal(paradaVecina(rail, 0, 1), 15);
  assert.equal(paradaVecina(rail, 15, 1), 18);
  assert.equal(paradaVecina(rail, 18, 1), null);
  assert.equal(paradaVecina(rail, 7, -1), 0);
  assert.equal(paradaVecina(rail, 0, -1), null);
  assert.equal(paradaActual(rail, 14.9), 1);
  assert.equal(paradaActual(rail, 8), 0);
});
