// Gliese 163 d: la bahía de la lámina. Comprueba con la altura real del planeta que cada edificio pisa tierra
// (o su isla), que la base de la nave y el inicio a pie son tierra firme, y que a pie se llega de la nave a la ciudad.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(leer('js/planetas_civs/gliese_trozo.js'), ctx);
vm.runInContext(leer('js/planetas_civs/efectos_agua.js'), ctx);
vm.runInContext(leer('js/planetas_civs/gliese_163d_mundo.js'), ctx);
const G = ctx.Gliese163D;
const AGUA = -0.30;
const seco = (x, z) => G.altura(x, z) > AGUA + 0.2;
const { EDIF, PUENTES_PASARELA, PUENTE, NAVE, INICIO } = G.DISPOSICION;

test('cada edificio pisa tierra en su huella (o en su isla)', () => {
  for (const e of EDIF) {
    assert.ok(seco(e.x, e.z), `${e.m} en el centro (${e.x}, ${e.z}) cae en el agua`);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2, r = e.r * 0.8;
      assert.ok(seco(e.x + r * Math.cos(a), e.z + r * Math.sin(a)), `${e.m} (${e.x}, ${e.z}) pisa agua a 0,8 r`);
    }
  }
});

test('la base de la nave y el inicio a pie son tierra firme', () => {
  assert.ok(seco(NAVE.x, NAVE.z), 'la plataforma de la nave cae en el agua');
  assert.ok(seco(INICIO.x, INICIO.z), 'el punto de inicio cae en el agua');
});

test('las pasarelas tienen tierra en sus dos extremos', () => {
  for (const [a, b] of PUENTES_PASARELA) {
    assert.ok(seco(a[0], a[1]), `extremo ${a} en el agua`);
    assert.ok(seco(b[0], b[1]), `extremo ${b} en el agua`);
  }
});

test('a pie se llega de la nave a la ciudad (rejilla de 2 m, tierra y puentes)', () => {
  const enPuente = (x, z) => {
    if (Math.abs(x - PUENTE.x) < 2.6 && Math.abs(z - PUENTE.z) < 15) return true;
    return PUENTES_PASARELA.some(([a, b]) => {
      const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
      const s = ((x - a[0]) * dx + (z - a[1]) * dz) / L, u = (-(x - a[0]) * dz + (z - a[1]) * dx) / L;
      return s >= -1 && s <= L + 1 && Math.abs(u) < 1.8;
    });
  };
  const ok = (x, z) => seco(x, z) || enPuente(x, z);
  const piso = (x, z) => enPuente(x, z) ? Math.max(1.1, G.altura(x, z)) : G.altura(x, z); // en el puente se pisa el tablero, como en alturaPaseo
  const h = 2, X0 = -120, X1 = 230, Z0 = -290, Z1 = 170;
  const nx = Math.round((X1 - X0) / h) + 1, nz = Math.round((Z1 - Z0) / h) + 1;
  const vis = new Uint8Array(nx * nz), cola = [];
  const ini = [Math.round((NAVE.x - X0) / h), Math.round((NAVE.z - Z0) / h)];
  const meta = [Math.round((84 - X0) / h), Math.round((-190 - Z0) / h)];
  const id = (i, j) => j * nx + i;
  vis[id(ini[0], ini[1])] = 1; cola.push(ini);
  while (cola.length) {
    const [i, j] = cola.shift();
    if (i === meta[0] && j === meta[1]) return;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= nz || vis[id(a, b)]) continue;
      if (!ok(X0 + a * h, Z0 + b * h)) continue;
      // pendiente que se puede andar: ningún paso de 2 m sube o baja más de 2,2 m (los acantilados no cuentan como camino)
      if (Math.abs(piso(X0 + a * h, Z0 + b * h) - piso(X0 + i * h, Z0 + j * h)) > 2.2) continue;
      vis[id(a, b)] = 1; cola.push([a, b]);
    }
  }
  assert.fail('no hay camino a pie de la nave a la ciudad');
});
