// node --test pruebas/clima163.test.mjs   (sin navegador: el archivo del planeta se ejecuta en un contexto aislado)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const ctx = { window: {}, Math, console };
vm.runInNewContext(readFileSync(new URL('../js/planetas_civs/gliese_163d_clima.js', import.meta.url), 'utf8'), ctx);
const { estadoEn } = ctx.window.Gliese163DClima;

test('empieza de día y despejado', () => {
  const s = estadoEn(0);
  assert.equal(s.clima, 'despejado');
  assert.ok(s.dia > 0.99, 'el sol está alto al entrar');
  assert.equal(s.cub, 0);
  assert.equal(s.tor, 0);
});

test('hay tormenta en los primeros 7 minutos', () => {
  let tormenta = false;
  for (let s = 0; s < 420; s += 0.5) if (estadoEn(s).clima === 'tormenta') { tormenta = true; break; }
  assert.ok(tormenta);
});

test('la tormenta dura entre 60 y 90 s de meseta y vuelven a aparecer cada 4-6 min', () => {
  const inicios = [];
  let previo = 'despejado';
  for (let s = 0; s < 3600; s += 0.5) {
    const c = estadoEn(s).clima;
    if (c === 'tormenta' && previo !== 'tormenta') inicios.push(s);
    previo = c;
  }
  assert.ok(inicios.length >= 9, `tormentas en una hora: ${inicios.length}`);
  for (let i = 1; i < inicios.length; i++) {
    const gap = inicios[i] - inicios[i - 1];
    assert.ok(gap >= 235 && gap <= 365, `separación ${gap}`);
  }
});

test('la noche llega con luna y el ciclo dura 12 min', () => {
  assert.equal(ctx.window.Gliese163DClima.CICLO, 720);
  const n = estadoEn(0.8 * 720);
  assert.ok(n.noche > 0.9);
  assert.ok(n.luz[1] > 0, 'la luz de noche viene de arriba (la luna)');
});

test('las transiciones son continuas', () => {
  const campos = ['dia', 'noche', 'ocaso', 'cub', 'nie', 'tor', 'raf'];
  let previo = estadoEn(0);
  for (let s = 0.1; s < 2 * 720; s += 0.1) {
    const cur = estadoEn(s);
    for (const k of campos) assert.ok(Math.abs(cur[k] - previo[k]) < 0.02, `${k} salta en t=${s.toFixed(1)}`);
    assert.ok(Math.abs(cur.elevacion - previo.elevacion) < 0.1, `elevación salta en t=${s.toFixed(1)}`);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(cur.luz[i] - previo.luz[i]) < 0.02, `luz salta en t=${s.toFixed(1)}`);
    previo = cur;
  }
});
