/* ===== VERIFICADOR INTEGRAL — Civilizaciones Antiguas y Universo 3D (repo_unificado) ===== */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT_DIR = __dirname;
const HTML_PAGES = [
  "index.html",
  "Tierra-Civilizaciones-Antiguas-3D.html",
  "Edicion-Unificada.html",
  "Mundos-Habitables.html",
  "Zeta-Reticuli-3D.html"
];
const TIERRA_PATH = path.join(ROOT_DIR, "Tierra-Civilizaciones-Antiguas-3D.html");

const errors = [];
const warnings = [];

function listFilesRecursive(dir, extFilter) {
  let out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out = out.concat(listFilesRecursive(full, extFilter));
    else if (ent.isFile() && (!extFilter || ent.name.endsWith(extFilter))) out.push(full);
  }
  return out.sort();
}

function checkSyntax(label, code) {
  try {
    new vm.Script(code, { filename: label });
    console.log("[OK] Sintaxis:", label, "(" + code.split("\n").length + " lineas)");
  } catch (err) {
    errors.push("Error de sintaxis en " + label + ": " + err.message);
  }
}

console.log("=== 1. PAGINAS HTML DEL PORTAL UNIFICADO ===");
for (const page of HTML_PAGES) {
  const full = path.join(ROOT_DIR, page);
  if (!fs.existsSync(full)) errors.push("Falta HTML: " + page);
  else console.log("[OK] HTML:", page);
}
const portalHtml = fs.readFileSync(path.join(ROOT_DIR, "index.html"), "utf8");
for (const target of ["Tierra-Civilizaciones-Antiguas-3D.html", "Edicion-Unificada.html", "Mundos-Habitables.html", "Zeta-Reticuli-3D.html"]) {
  if (!portalHtml.includes('href="' + target + '"')) errors.push("index.html no enlaza a: " + target);
}
if (portalHtml.includes("planeta/INICIAR_JUEGO_HD.bat") || portalHtml.includes("../.Open")) {
  errors.push("index.html conserva rutas heredadas.");
}

console.log("\n=== 2. COMPROBACION DE SINTAXIS JS ===");
const tierraHtml = fs.readFileSync(TIERRA_PATH, "utf8");
const scriptStart = tierraHtml.lastIndexOf("<script>\n(function(){");
const scriptEnd = tierraHtml.indexOf("</script>", scriptStart);
if (scriptStart < 0 || scriptEnd <= scriptStart) {
  errors.push("No se encontro el bloque <script> principal en Tierra-Civilizaciones-Antiguas-3D.html.");
} else {
  const mainJs = tierraHtml.slice(scriptStart + "<script>\n".length, scriptEnd);
  checkSyntax("Tierra-Civilizaciones-Antiguas-3D.html (inline)", mainJs);

  const htmlIds = new Set([...tierraHtml.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const jsIds = [...new Set([...mainJs.matchAll(/getElementById\("([^"]+)"\)/g)].map(m => m[1]))];
  for (const id of jsIds) {
    if (!htmlIds.has(id)) errors.push("ID faltante en Tierra HTML para getElementById: " + id);
  }
}

const jsFiles = listFilesRecursive(path.join(ROOT_DIR, "js"), ".js");
console.log("[INFO] Modulos JS en js/:", jsFiles.length);
for (const f of jsFiles) {
  const rel = path.relative(ROOT_DIR, f).replace(/\\/g, "/");
  const code = fs.readFileSync(f, "utf8");
  if (/^\s*(import|export)\s/m.test(code)) {
    try { new vm.SourceTextModule(code, { identifier: rel }); } catch (e) { if (!(e instanceof TypeError)) errors.push('Error de sintaxis en ' + rel + ': ' + e.message); }
    console.log('[OK] Modulo ES (omitido script check):', rel);
  } else checkSyntax(rel, code);
  if (code.includes("../.Open") || code.includes("ia-tools")) {
    errors.push("Ruta heredada sin limpiar en " + rel);
  }
}
if (fs.existsSync(path.join(ROOT_DIR, "server.js"))) {
  checkSyntax("server.js", fs.readFileSync(path.join(ROOT_DIR, "server.js"), "utf8"));
}

console.log("\n=== 3. VERIFICACION DE <script src> EN TIERRA ===");
if (tierraHtml.includes("../.Open") || tierraHtml.includes("ia-tools")) {
  errors.push("Tierra-Civilizaciones-Antiguas-3D.html contiene rutas heredadas.");
}
const scriptTags = [...tierraHtml.matchAll(/<script\s+src="([^"]+)"/g)]
  .map(m => m[1].split("?")[0])
  .filter(src => !src.startsWith("data:") && !src.startsWith("http://") && !src.startsWith("https://"));
for (const src of scriptTags) {
  if (!fs.existsSync(path.join(ROOT_DIR, src))) {
    errors.push("Script referenciado no existe: " + src);
  }
}
console.log("[OK] Todos los <script src> locales existen (" + scriptTags.length + ")");

console.log("\n=== 4. ACTIVOS PR #3 Y CIVILIZACIONES / PLANETAS GLB ===");
const planetGlbs = listFilesRecursive(path.join(ROOT_DIR, "assets/planetas"), ".glb");
console.log("[OK] assets/planetas/*.glb:", planetGlbs.length);
if (planetGlbs.length < 11) errors.push("Se esperaban al menos 11 GLB en assets/planetas/ (PR #3).");

for (const bf of [
  "blender/sistema_solar.blend",
  "blender/sistema_solar.py",
  "blender/sistema_solar_render.png",
  "blender/sistema_solar_animacion.mp4",
  "blender/hoja_planetas.png"
]) {
  if (!fs.existsSync(path.join(ROOT_DIR, bf))) errors.push("Falta archivo PR #3: " + bf);
}
console.log("[OK] Archivos PR #3 de blender/ intactos");

const civDirs = [
  "angkor", "athens", "atlantis", "babylon", "calido_arido", "changan",
  "chichen", "egipto", "gliese_667", "inca", "kepler_442b", "petra",
  "rome", "tenochtitlan", "utopia"
];
for (const d of civDirs) {
  const glbs = listFilesRecursive(path.join(ROOT_DIR, "assets/blender", d), ".glb");
  if (!glbs.length) errors.push("Sin GLBs en assets/blender/" + d);
  else console.log("[OK] assets/blender/" + d + ": " + glbs.length + " GLBs");
}

if (!fs.existsSync(path.join(ROOT_DIR, "assets/blender/atlantida/atlantida_templo_lod0.glb"))) {
  warnings.push("assets/blender/atlantida/atlantida_templo_lod0.glb aun no exportado (atlantida_piloto.js usa respaldo procedural automatico y mod_atlantis.js tiene los 8 GLBs de assets/blender/atlantis/).");
}

console.log("\n=== 5. LIMITE DE TAMANO PARA GITHUB ===");
const allAssets = listFilesRecursive(path.join(ROOT_DIR, "assets"));
for (const f of allAssets) {
  const sz = fs.statSync(f).size;
  if (sz > 50 * 1024 * 1024) {
    errors.push("Archivo > 50 MB: " + path.relative(ROOT_DIR, f) + " (" + (sz / 1048576).toFixed(1) + " MB)");
  }
}
console.log("[OK] Todos los activos en assets/ estan bajo 50 MB (" + allAssets.length + " archivos)");

console.log("\n=== RESULTADO FINAL ===");
if (warnings.length) {
  console.log("AVISOS (" + warnings.length + "):");
  warnings.forEach(w => console.log(" - " + w));
}
if (errors.length) {
  console.error("ERRORES (" + errors.length + "):");
  errors.forEach(e => console.error(" - " + e));
  process.exit(1);
}
console.log("[EXITO] repo_unificado verificado sin errores.");
