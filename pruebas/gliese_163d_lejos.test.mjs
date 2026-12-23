import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Carga los dos scripts del planeta como lo hace el navegador: ambos escriben en window.
const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
const win = {};
const ctx = vm.createContext({ window: win, console });
vm.runInContext(leer('js/planetas_civs/gliese_trozo.js'), ctx);
vm.runInContext(leer('js/planetas_civs/gliese_163d_lejos.js'), ctx);
const L = win.Gliese163DLejos;
const AGUA = -0.30;

// muestras repartidas por el planeta lejano (anillo 1 a 5 km y norte, sur, este y oeste)
const muestras = [];
for (let r = 700; r <= 4800; r += 370) for (let k = 0; k < 12; k++) {
  const a = k * Math.PI / 6 + r * 0.001;
  muestras.push([Math.cos(a) * r, Math.sin(a) * r]);
}

test('alturaLejos es determinista y finita', () => {
  for (const [x, z] of muestras) {
    const h1 = L.alturaLejos(x, z), h2 = L.alturaLejos(x, z);
    assert.equal(h1, h2);
    assert.ok(Number.isFinite(h1), `altura no finita en ${x},${z}`);
    assert.ok(h1 > -40 && h1 < 420, `altura fuera de rango en ${x},${z}: ${h1}`);
  }
});

test('norte es mar y sur, este y oeste son tierra firme', () => {
  const frac = (pts) => pts.filter(([x, z]) => L.alturaLejos(x, z) < AGUA).length / pts.length;
  const norte = [], sur = [];
  for (let i = -20; i <= 20; i++) { norte.push([i * 40, -2500 - (i % 5) * 120]); sur.push([i * 150, 2500 + (i % 7) * 90]); } // el norte se mide en el frente de la nave, |x| < 800
  assert.ok(frac(norte) > 0.6, `mar o plataforma al norte: ${frac(norte)}`);
  assert.ok(frac(sur) < 0.4, `tierra al sur: ${frac(sur)}`);
  const alto = muestras.filter(([x, z]) => Math.abs(x) > 2000 && Math.abs(x) > Math.abs(z)).map(([x, z]) => L.alturaLejos(x, z));
  assert.ok(Math.max(...alto) > AGUA + 150, 'hay cordilleras de más de 150 m en los flancos');
});

test('dentro de 650 m la altura no cambia; más allá de 1000 m es la lejana', () => {
  for (let k = 0; k < 40; k++) {
    const a = k * 0.37, h = 3.5 + k * 0.1;
    const x = Math.cos(a) * 650, z = Math.sin(a) * 650;
    assert.equal(L.mezcla(h, x, z), h, `en r=650 la mezcla cambia la altura en ${x},${z}`);
    const x2 = Math.cos(a) * 300, z2 = Math.sin(a) * 300;
    assert.equal(L.mezcla(h, x2, z2), h);
    const x3 = Math.cos(a) * 1200, z3 = Math.sin(a) * 1200;
    assert.ok(Math.abs(L.mezcla(h, x3, z3) - L.alturaLejos(x3, z3)) < 1e-9);
  }
  // la franja de mezcla es continua: la diferencia entre radios cercanos no da saltos
  for (let r = 650; r < 1000; r += 1) {
    const h0 = L.mezcla(0, r, 0), h1 = L.mezcla(0, r + 1, 0);
    assert.ok(Math.abs(h1 - h0) < 6, `salto de ${h1 - h0} m en r=${r}`);
  }
});

test('casillas vecinas comparten las alturas y normales de su borde', () => {
  const N = L.NIVELES[0].N, V = N + 1;
  const a = L.casilla(0, 0, 0), b = L.casilla(0, 1, 0), c = L.casilla(0, 0, 1);
  for (let j = 0; j < V; j++) {
    const ia = (j * V + N) * 3, ib = (j * V + 0) * 3;      // borde este de (0,0) y oeste de (1,0)
    assert.equal(a.pos[ia], b.pos[ib]); assert.equal(a.pos[ia + 1], b.pos[ib + 1]); assert.equal(a.pos[ia + 2], b.pos[ib + 2]);
    assert.equal(a.nor[ia], b.nor[ib]); assert.equal(a.nor[ia + 1], b.nor[ib + 1]); assert.equal(a.nor[ia + 2], b.nor[ib + 2]);
    const ja = (N * V + j) * 3, jc = (0 * V + j) * 3;      // borde norte de (0,0) (z máxima) y sur de (0,1)
    assert.equal(a.pos[ja + 1], c.pos[jc + 1]);
    assert.equal(a.nor[ja + 1], c.nor[jc + 1]);
  }
});

test('el faldón cuelga 1,5 celdas bajo un borde de la rejilla y no hay NaN', () => {
  const nv = L.NIVELES[1], N = nv.N, V = N + 1, base = V * V, s = nv.T / N;
  const t = L.casilla(1, 2, -3);
  for (const v of [...t.pos, ...t.nor]) assert.ok(Number.isFinite(v));
  const enRejilla = new Map();
  for (let k = 0; k < base; k++) enRejilla.set(`${t.pos[k * 3]},${t.pos[k * 3 + 2]}`, t.pos[k * 3 + 1]);
  for (let k = base; k < base + 4 * N; k++) {
    const y = enRejilla.get(`${t.pos[k * 3]},${t.pos[k * 3 + 2]}`);
    assert.ok(y !== undefined, 'el faldón no está sobre un borde');
    assert.ok(Math.abs(t.pos[k * 3 + 1] - (y - 1.5 * s)) < 1e-3, 'altura del faldón');
  }
  assert.equal(t.indices.length, 6 * N * N + 6 * 4 * N);
});
