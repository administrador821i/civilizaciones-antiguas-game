// node --test: cada tipo de EfectosVDB tiene sus dos atlas WebP y su tamaño en píxeles es columnas*celda por filas*celda.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
globalThis.window = {};
await import(path.join(RAIZ, "js", "planetas_civs", "efectos_vdb.js"));
const EV = globalThis.window.EfectosVDB;

/** ancho y alto de un WebP leyendo solo su cabecera (VP8, VP8L o VP8X) */
function tamanoWebp(ruta) {
  const b = fs.readFileSync(ruta);
  assert.equal(b.toString("ascii", 0, 4), "RIFF", ruta + ": no es RIFF");
  assert.equal(b.toString("ascii", 8, 12), "WEBP", ruta + ": no es WEBP");
  const f = b.toString("ascii", 12, 16);
  if (f === "VP8 ") return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
  if (f === "VP8L") {
    const v = b.readUInt32LE(21);
    return { w: (v & 0x3fff) + 1, h: ((v >>> 14) & 0x3fff) + 1 };
  }
  if (f === "VP8X") return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
  assert.fail(ruta + ": cabecera WebP desconocida '" + f + "'");
}

for (const tipo of Object.keys(EV.TIPOS)) {
  const T = EV.TIPOS[tipo];
  test(`efecto '${tipo}': atlas _a y _b existen y miden lo que dice TIPOS`, () => {
    for (const k of ["a", "b"]) {
      const ruta = path.join(RAIZ, "assets", "efectos", `${tipo}_${k}.webp`);
      assert.ok(fs.existsSync(ruta), "falta " + path.relative(RAIZ, ruta));
      const { w, h } = tamanoWebp(ruta);
      assert.equal(w, T.columnas * T.celda[0], `${tipo}_${k}: ancho`);
      assert.equal(h, T.filas * T.celda[1], `${tipo}_${k}: alto`);
    }
  });
}
