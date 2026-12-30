// Caminar por mallas reales (andar_mundo.js) con un mundo mínimo: muro, escalón, puente, salto y salida del agua.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(readFileSync(new URL('../js/planetas_civs/andar_mundo.js', import.meta.url), 'utf8'), ctx);

/** caja centrada en x, z con la base en y 0, como partes de un GLB */
function caja(w, h, d) {
  const v = [], idx = [];
  for (const x of [-w / 2, w / 2]) for (const y of [0, h]) for (const z of [-d / 2, d / 2]) v.push([x, y, z]);
  for (const c of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) idx.push(c[0], c[1], c[2], c[0], c[2], c[3]);
  return [{ mat: 'hormigon', geo: { attributes: { position: { count: 8, getX: (i) => v[i][0], getY: (i) => v[i][1], getZ: (i) => v[i][2] } }, index: { count: idx.length, getX: (i) => idx[i] } } }];
}
const mundo = (suelo = () => 0) => ctx.window.AndarMundo.crear({ suelo, agua: -5, limite: 100 });
function andar(A, p, dx, dz, s, salta) { for (let t = 0; t < s; t += 0.05) A.mover(p, dx * 0.05, dz * 0.05, salta && salta(t), 0.05); return p; }
const en = (x, y, z) => ({ x, y, z, vy: 0 });

test('un muro no se atraviesa, ni corriendo ni con pocos cuadros, y se resbala por él', () => {
  const A = mundo(); A.solido(caja(0.2, 4, 40), 5, 0, 0, 0, 1);
  assert.ok(andar(A, en(0, 0, 0), 12, 0, 3).x < 4.95);
  const p = en(0, 0, 0); A.mover(p, 9, 0, false, 0.1); assert.ok(p.x < 4.95, 'un cuadro de 9 m cruza el muro');
  assert.ok(andar(A, en(0, 0, 0), 5, 5, 3).z > 8, 'se queda pegado al muro');
});
test('se sube un escalón bajo andando; uno de 1,5 m solo saltando', () => {
  const A = mundo(); A.solido(caja(4, 0.4, 4), 5, 0, 0, 0.3, 1); A.solido(caja(4, 1.5, 4), 5, 0, 20, 0, 1);
  assert.ok(Math.abs(andar(A, en(0, 0, 0), 5, 0, 1).y - 0.4) < 0.01);
  assert.equal(andar(A, en(0, 0, 20), 5, 0, 1).y, 0);
  assert.ok(Math.abs(andar(A, en(1.5, 0, 20), 5, 0, 0.8, (t) => t < 0.1).y - 1.5) < 0.01);
});
test('por un puente se pasa por encima y por debajo', () => {
  const A = mundo(); A.solido(caja(20, 0.3, 3), 0, 4, 0, 0, 1);
  assert.ok(Math.abs(andar(A, en(-8, 4.3, 0), 5, 0, 2).y - 4.3) < 0.01);
  assert.equal(andar(A, en(0, 0, -8), 0, 5, 3).y, 0);
});
test('un acantilado frena al subir, deja caer, y del agua se sale trepando a un muelle', () => {
  const A = mundo((x) => (x > 5 ? 10 : 0));
  assert.ok(andar(A, en(0, 0, 0), 5, 0, 3).x <= 5);
  assert.equal(andar(A, en(8, 10, 0), -5, 0, 3).y, 0);
  const B = mundo(() => -20); B.solido(caja(6, 21, 6), 6, -25, 0, 0, 1); // muelle con la cubierta 1 m sobre el agua
  assert.ok(Math.abs(andar(B, en(0, -6, 0), 5, 0, 1).y + 4) < 0.01);
});
