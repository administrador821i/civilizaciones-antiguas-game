// node --test: la altura de ola en JS coincide con la fórmula del GLSL y se apaga en la orilla.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import path from "node:path";

globalThis.window = {};
await import(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "js", "planetas_civs", "efectos_agua.js"));
const EA = globalThis.window.EfectosAgua;

// misma fórmula que olaCampo del GLSL, escrita aparte para comprobar la tabla
function formulaGLSL(x, z, t, esc, ang) {
  let h = 0;
  for (const [L, A, off] of EA.TRENES) {
    const k = 2 * Math.PI / L, w = Math.sqrt(9.81 * k), a = ang + off;
    h += A * Math.sin(k * (Math.cos(a) * x + Math.sin(a) * z) - w * t);
  }
  return esc * h;
}

test("alturaOla coincide con la fórmula del GLSL en varios puntos", () => {
  const casos = [[0, 0, 0, 1, 0.9], [12.5, -40, 3.2, 1.5, 0.2], [-300, 150, 17.7, 2.5, 2.1], [88, 7, 1.1, 1, -1.3], [-5, 5, 60, 1.2, 0]];
  for (const [x, z, t, esc, ang] of casos) {
    const js = EA.alturaOla(x, z, t, { esc, ang });
    assert.ok(Math.abs(js - formulaGLSL(x, z, t, esc, ang)) < 1e-9, `punto ${x},${z},${t}`);
  }
});

test("la altura significativa de la tabla es de unos 1,2 m", () => {
  const rms2 = EA.TRENES.reduce((s, t) => s + t[1] * t[1] / 2, 0);
  const hs = 4 * Math.sqrt(rms2);
  assert.ok(hs > 1.1 && hs < 1.3, "Hs = " + hs);
});

test("la ola se apaga con profundidad 0 y llega completa a 4 m", () => {
  assert.equal(EA.factorProfundidad(0), 0);
  assert.equal(EA.factorProfundidad(-2), 0);
  assert.equal(EA.factorProfundidad(4), 1);
});

test("el oleaje 1 multiplica la amplitud por 2,5", () => {
  EA.fijarOleaje(0);
  assert.equal(EA.U.uOlaEsc.value, 1);
  EA.fijarOleaje(1);
  assert.equal(EA.U.uOlaEsc.value, 2.5);
});
