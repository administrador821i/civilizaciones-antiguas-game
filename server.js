/* ===== Servidor HTTP local ligero (sin dependencias externas) ===== */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const net = require("net");
const { exec } = require("child_process");

const ROOT_DIR = __dirname;
const START_PORT = parseInt(process.env.PORT, 10) || 8777;
const AUTO_OPEN = process.argv.includes("--open");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8"
};

function findFreePort(port, maxAttempts) {
  return new Promise(function (resolve, reject) {
    let current = port;
    let attempts = 0;
    function tryPort() {
      if (attempts >= maxAttempts) return reject(new Error("Sin puertos libres desde " + port));
      attempts++;
      const tester = net.createServer();
      tester.unref();
      tester.on("error", function () { current++; tryPort(); });
      tester.listen(current, "127.0.0.1", function () {
        const freePort = tester.address().port;
        tester.close(function () { resolve(freePort); });
      });
    }
    tryPort();
  });
}

function openBrowser(url) {
  let cmd;
  if (process.platform === "win32") cmd = 'start "" "' + url + '"';
  else if (process.platform === "darwin") cmd = 'open "' + url + '"';
  else cmd = 'xdg-open "' + url + '"';
  exec(cmd, function () {});
}

const server = http.createServer(function (req, res) {
  const rawUrl = (req.url || "/").split("?")[0];
  const reqPath = rawUrl === "/" ? "/index.html" : rawUrl;

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(reqPath);
  } catch (_) {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("400 Bad Request");
    return;
  }

  const normalized = path.normalize(decodedPath).replace(/^(\.\.[/\\])+/, "");
  const fullPath = path.resolve(ROOT_DIR, "." + path.sep + normalized);

  if (!fullPath.startsWith(ROOT_DIR)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("403 Forbidden");
    return;
  }

  fs.stat(fullPath, function (err, stats) {
    if (err || !stats.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("404 Not Found: " + decodedPath);
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0"
    });
    fs.createReadStream(fullPath).pipe(res);
  });
});

findFreePort(START_PORT, 30).then(function (port) {
  server.listen(port, "127.0.0.1", function () {
    const gameUrl = "http://127.0.0.1:" + port + "/index.html";
    console.log("==============================================================");
    console.log("  Universo & Civilizaciones 3D — Servidor Local Unificado");
    console.log("  Raiz : " + ROOT_DIR);
    console.log("  URL  : " + gameUrl);
    console.log("  Ctrl+C para detener.");
    console.log("==============================================================");
    if (AUTO_OPEN) openBrowser(gameUrl);
  });
}).catch(function (err) {
  console.error("Error al iniciar el servidor:", err.message);
  process.exit(1);
});
