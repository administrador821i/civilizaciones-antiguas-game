// Gliese 163 b: la altura interpolada coincide con la rejilla exportada desde Blender.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DIR = path.join(RAIZ, "assets/blender/gliese_163b");

test("altura: celdas exactas y bilineal entre celdas", async () => {
  const ventana = {};
  const leer = (f) => fs.readFileSync(path.join(DIR, f));
  const fetchFalso = async (p) => {
    const f = p.replace("assets/blender/gliese_163b/", "");
    const b = leer(f);
    return { json: async () => JSON.parse(b.toString("utf8")), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
  };
  vm.runInNewContext(fs.readFileSync(path.join(RAIZ, "js/planetas_civs/gliese_163b_mundo.js"), "utf8"), { window: ventana, fetch: fetchFalso, console });
  await ventana.Gliese163B.precargar();
  const M = JSON.parse(leer("altura.json").toString("utf8"));
  const H = new Float32Array(leer("altura.f32").buffer.slice(0));
  assert.equal(ventana.Gliese163B.listo(), true);
  // nodo de la rejilla: debe devolver exactamente su valor
  const i = 100, j = 200;
  const x = M.xmin + i * M.celda, z = M.zmin + j * M.celda; // nodo de la rejilla
  assert.ok(Math.abs(ventana.Gliese163B.altura(x, z) - H[j * M.nx + i]) < 1e-3);
  // punto a mitad entre dos celdas: media de ambas
  const xm = M.xmin + (i + 0.5) * M.celda, zm = M.zmin + j * M.celda;
  const media = (H[j * M.nx + i] + H[j * M.nx + i + 1]) / 2;
  assert.ok(Math.abs(ventana.Gliese163B.altura(xm, zm) - media) < 1e-3);
  // fuera de la región: borde, sin NaN
  assert.ok(Number.isFinite(ventana.Gliese163B.altura(1e6, -1e6)));
});
