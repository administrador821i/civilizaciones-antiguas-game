/* ===== MAPA_CIRCULAR_NAVEGACION: Brújula y Mapa Circular Planetario / Civilizaciones ===== */
(function () {
  "use strict";

  window.CircularMapBlueprints = window.CircularMapBlueprints || {
    civs: {},
    planets: {},
    earthGlobe: null
  };

  var state = {
    wrap: null,
    canvas: null,
    ctx: null,
    ringEl: null,
    titleEl: null,
    coordsEl: null,
    zoomBtn: null,
    modeBtn: null,
    legendBtn: null,
    legendEl: null,
    zoomModes: [1.0, 1.8, 0.55],
    zoomIdx: 0,
    followHeading: false,
    visible: false,
    lastRenderMs: 0,
    rafId: 0,
    planetCtx: null,
    planetUniState: null
  };

  function hookPlanetGameplay() {
    var pg = window.PlanetGameplay;
    if (!pg || pg._cpmHooked) return;
    pg._cpmHooked = true;
    var origInit = pg.initPlanet;
    var origUpdate = pg.update;
    var origCleanup = pg.cleanup;
    pg.initPlanet = function (ctx) {
      state.planetCtx = ctx || null;
      return origInit ? origInit.apply(this, arguments) : undefined;
    };
    pg.update = function (dt, uniState) {
      state.planetUniState = uniState || null;
      return origUpdate ? origUpdate.apply(this, arguments) : undefined;
    };
    pg.cleanup = function () {
      state.planetCtx = null;
      state.planetUniState = null;
      return origCleanup ? origCleanup.apply(this, arguments) : undefined;
    };
  }

  function getApi() { return window.GameAPI || null; }
  function getUni() { return window.GameUniverse || null; }
  function getShip() { return window.GameShip || null; }

  function buildUI() {
    if (state.wrap) return;
    var wrap = document.createElement("aside");
    wrap.id = "circular-planet-map-wrap";
    wrap.setAttribute("aria-label", "Mapa circular de navegación planetaria");
    wrap.innerHTML = [
      '<div class="cpm-dial-shell">',
      '  <div class="cpm-compass-ring" id="cpm-compass-ring">',
      '    <span class="cpm-cardinal cpm-n">N</span>',
      '    <span class="cpm-cardinal cpm-e">E</span>',
      '    <span class="cpm-cardinal cpm-s">S</span>',
      '    <span class="cpm-cardinal cpm-o">O</span>',
      '  </div>',
      '  <div class="cpm-dial">',
      '    <canvas id="circular-planet-map-canvas" width="220" height="220"></canvas>',
      '    <div class="cpm-reticle"></div>',
      '    <div class="cpm-sweep"></div>',
      '  </div>',
      '  <div class="cpm-actions">',
      '    <button type="button" class="cpm-btn" id="cpm-zoom-btn" title="Cambiar zoom del mapa">1x</button>',
      '    <button type="button" class="cpm-btn" id="cpm-rot-btn" title="Norte fijo / Rotar con rumbo">N</button>',
      '    <button type="button" class="cpm-btn" id="cpm-leg-btn" title="Leyenda del mapa">?</button>',
      '  </div>',
      '  <div class="cpm-legend" id="cpm-legend">',
      '    <div class="cpm-legend-title">Leyenda de Navegación</div>',
      '    <div class="cpm-legend-row"><span class="cpm-dot" style="background:#38bdf8"></span><span>Tu posición / rumbo</span></div>',
      '    <div class="cpm-legend-row"><span class="cpm-dot" style="background:#f4c454"></span><span>Nave Horizonte-I / POIs</span></div>',
      '    <div class="cpm-legend-row"><span class="cpm-dot" style="background:#fde047"></span><span>Monolito / Objetivo</span></div>',
      '    <div class="cpm-legend-row"><span class="cpm-dot" style="background:#2dd4bf"></span><span>Cristales / Sonda</span></div>',
      '    <div class="cpm-legend-row"><span class="cpm-dot" style="background:#ef4444"></span><span>Drones hostiles</span></div>',
      '  </div>',
      '</div>',
      '<div class="cpm-sector-pill">',
      '  <div class="cpm-sector-name" id="cpm-title">Planeta</div>',
      '  <div class="cpm-biome-name" id="cpm-coords">0m, 0m</div>',
      '</div>'
    ].join("");
    document.body.appendChild(wrap);

    state.wrap = wrap;
    state.canvas = document.getElementById("circular-planet-map-canvas");
    state.ctx = state.canvas.getContext("2d");
    state.ringEl = document.getElementById("cpm-compass-ring");
    state.titleEl = document.getElementById("cpm-title");
    state.coordsEl = document.getElementById("cpm-coords");
    state.zoomBtn = document.getElementById("cpm-zoom-btn");
    state.modeBtn = document.getElementById("cpm-rot-btn");
    state.legendBtn = document.getElementById("cpm-leg-btn");
    state.legendEl = document.getElementById("cpm-legend");

    state.zoomBtn.addEventListener("click", function () {
      state.zoomIdx = (state.zoomIdx + 1) % state.zoomModes.length;
      var labels = ["1x", "2x", "ALL"];
      state.zoomBtn.textContent = labels[state.zoomIdx];
      state.zoomBtn.classList.toggle("active", state.zoomIdx !== 0);
    });

    state.modeBtn.addEventListener("click", function () {
      state.followHeading = !state.followHeading;
      state.modeBtn.textContent = state.followHeading ? "R" : "N";
      state.modeBtn.classList.toggle("active", state.followHeading);
    });

    state.legendBtn.addEventListener("click", function () {
      var on = !state.legendEl.classList.contains("show");
      state.legendEl.classList.toggle("show", on);
      state.legendBtn.classList.toggle("active", on);
    });
  }

  function drawFeature(ctx, f, cx, cy, scale) {
    ctx.save();
    var fx = cx + (f.x || 0) * scale;
    var fy = cy + (f.z || 0) * scale;
    var fillCol = f.fill || f.color;
    var strokeCol = f.stroke || f.strokeColor || f.color;
    if (fillCol) ctx.fillStyle = fillCol;
    if (strokeCol) ctx.strokeStyle = strokeCol;
    if (f.shape === "ring") {
      // Anillos con rIn/rOut: se dibuja la banda entre ambos radios
      var hasBand = f.rIn != null && f.rOut != null;
      var rMid = hasBand ? (f.rIn + f.rOut) / 2 : (f.r || 10);
      ctx.lineWidth = Math.max(1.5, (hasBand ? f.rOut - f.rIn : (f.width || 4)) * scale);
      ctx.beginPath();
      ctx.arc(fx, fy, Math.max(2, rMid * scale), 0, Math.PI * 2);
      ctx.stroke();
    } else if (f.shape === "circle") {
      ctx.beginPath();
      ctx.arc(fx, fy, Math.max(2, (f.r || 6) * scale), 0, Math.PI * 2);
      ctx.fill();
    } else if (f.shape === "river" && Array.isArray(f.points) && f.points.length > 1) {
      ctx.lineWidth = Math.max(2, (f.width || 6) * scale);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (var i = 0; i < f.points.length; i++) {
        var px = cx + f.points[i][0] * scale;
        var py = cy + f.points[i][1] * scale;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    } else if (f.shape === "rect") {
      var rw = Math.max(2, (f.w || 8) * scale);
      var rd = Math.max(2, (f.d || 8) * scale);
      ctx.translate(fx, fy);
      if (f.rot) ctx.rotate(f.rot);
      ctx.fillRect(-rw * 0.5, -rd * 0.5, rw, rd);
    } else if (f.shape === "poly" && Array.isArray(f.points) && f.points.length > 2) {
      ctx.beginPath();
      for (var j = 0; j < f.points.length; j++) {
        var vx = cx + f.points[j][0] * scale;
        var vy = cy + f.points[j][1] * scale;
        if (j === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawGridAndRings(ctx, W, H, R) {
    ctx.strokeStyle = "rgba(125, 211, 252, 0.16)";
    ctx.lineWidth = 1;
    [0.33, 0.66, 0.96].forEach(function (k) {
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, R * k, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(W / 2 - R, H / 2); ctx.lineTo(W / 2 + R, H / 2);
    ctx.moveTo(W / 2, H / 2 - R); ctx.lineTo(W / 2, H / 2 + R);
    ctx.stroke();
  }

  function drawMarker(ctx, x, y, color, size, label) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = "#060b14";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (label) {
      ctx.font = "600 9px Inter, system-ui, sans-serif";
      ctx.fillStyle = "#e2e8f0";
      ctx.textAlign = "center";
      ctx.fillText(label, x, y - size - 3);
    }
    ctx.restore();
  }

  function drawShipIcon(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = "#f4c454";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(5, 4.5);
    ctx.lineTo(0, 2);
    ctx.lineTo(-5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawPlayerArrow(ctx, x, y, yaw) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-yaw);
    ctx.fillStyle = "#38bdf8";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function resolveSnapshot() {
    var api = getApi();
    var uni = getUni();
    var ship = getShip();
    var bp = window.CircularMapBlueprints || {};

    // 1. Universo 3D abierto: ¿aterrizado en algún planeta?
    if (uni && typeof uni.isOpen === "function" && uni.isOpen()) {
      hookPlanetGameplay();
      var uCur = typeof uni.getCurrentState === "function" ? uni.getCurrentState() : null;
      if (uCur && uCur.scale === "surface" && state.planetCtx && state.planetCtx.planet) {
        var p = state.planetCtx.planet;
        var pBp = (bp.planets && bp.planets[p.id]) || null;
        var sPos = state.planetCtx.surfPos || (state.planetUniState && state.planetUniState.surfPos) || { x: 0, z: 0 };
        var sYaw = typeof state.planetCtx.getSurfYaw === "function"
          ? state.planetCtx.getSurfYaw()
          : (state.planetUniState ? state.planetUniState.surfYaw : 0);
        var docked = state.planetCtx.shipDocked && state.planetCtx.shipDocked.position
          ? state.planetCtx.shipDocked.position
          : { x: 0, z: 0 };
        return {
          kind: "planet",
          id: p.id,
          name: p.name,
          subtitle: (pBp && pBp.biome) || (p.habitable ? "Mundo Habitable" : (p.gasGiant ? "Gigante Gaseoso" : "Superficie Planetaria")),
          blueprint: pBp,
          playerX: sPos.x || 0,
          playerZ: sPos.z || 0,
          yaw: sYaw || 0,
          shipX: docked.x || 0,
          shipZ: docked.z || 0,
          radiusM: (pBp && pBp.radiusM) || 115,
          pois: (window.PlanetGameplay && typeof window.PlanetGameplay.getRadarEntities === "function")
            ? window.PlanetGameplay.getRadarEntities().nodes
            : [],
          drones: (window.PlanetGameplay && typeof window.PlanetGameplay.getRadarEntities === "function")
            ? window.PlanetGameplay.getRadarEntities().drones
            : [],
          inShip: false
        };
      }
      return null;
    }

    // 2. Tierra: Modo Ciudad (Civilización) o Nave volando sobre la Tierra
    if (api && typeof api.getActiveMode === "function" && api.getActiveMode() === "city") {
      var civ = typeof api.getActiveCiv === "function" ? api.getActiveCiv() : null;
      var pState = api.playerState || (typeof api.getPlayerState === "function" ? api.getPlayerState() : null);
      var shipFly = ship && typeof ship.isFlying === "function" && ship.isFlying();
      var shipPos = ship && typeof ship.getShipPos === "function" ? ship.getShipPos() : null;
      var padPos = ship && typeof ship.getPadPos === "function" ? ship.getPadPos() : null;

      var px = shipFly && shipPos ? shipPos.x : (pState ? pState.x : 0);
      var pz = shipFly && shipPos ? shipPos.z : (pState ? pState.z : 0);
      var pyaw = shipFly && shipPos && shipPos.yaw !== undefined ? shipPos.yaw : (pState ? pState.yaw : 0);

      var civId = civ ? civ.id : "earth";
      var cBp = (bp.civs && bp.civs[civId]) || null;
      var pois = (civ && Array.isArray(civ.monuments)) ? civ.monuments : [];

      return {
        kind: "civ",
        id: civId,
        name: civ ? civ.name : "Tierra",
        subtitle: shipFly ? "Nave Horizonte-I (Vuelo)" : (civ ? civ.era : "Superficie"),
        blueprint: cBp,
        playerX: px,
        playerZ: pz,
        yaw: pyaw,
        shipX: padPos ? padPos.x : (shipPos ? shipPos.x : 12),
        shipZ: padPos ? padPos.z : (shipPos ? shipPos.z : 60),
        radiusM: (cBp && cBp.radiusM) || 120,
        pois: pois,
        drones: [],
        inShip: !!shipFly
      };
    }

    // 3. Globo Terráqueo (Tierra completa)
    if (api && typeof api.getActiveMode === "function" && api.getActiveMode() === "globe") {
      var gState = api.geState || (typeof api.getGlobeState === "function" ? api.getGlobeState() : null);
      if (!gState) return null;
      return {
        kind: "globe",
        id: "earth",
        name: "Planeta Tierra",
        subtitle: Math.round(gState.lat * 10) / 10 + "° , " + Math.round(gState.lon * 10) / 10 + "°",
        blueprint: bp.earthGlobe || null,
        lat: gState.lat,
        lon: gState.lon,
        civs: api.CIVILIZATIONS || []
      };
    }

    return null;
  }

  function renderMap() {
    var snap = resolveSnapshot();
    if (!snap) {
      if (state.visible && state.wrap) {
        state.wrap.classList.remove("show");
        state.visible = false;
      }
      return;
    }
    if (!state.visible && state.wrap) {
      state.wrap.classList.add("show");
      state.visible = true;
    }

    var ctx = state.ctx;
    var W = state.canvas.width;
    var H = state.canvas.height;
    var R = W * 0.47;
    var cx = W / 2;
    var cy = H / 2;

    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();

    var bp = snap.blueprint;
    ctx.fillStyle = (bp && bp.bgColor) || "#07111e";
    ctx.fillRect(0, 0, W, H);

    if (snap.kind === "globe") {
      // Proyección equirectangular centrada en el círculo
      if (bp && Array.isArray(bp.continents)) {
        ctx.fillStyle = bp.landColor || "#1f3a2e";
        bp.continents.forEach(function (continente) {
          var poly = Array.isArray(continente) ? continente : continente.points;
          ctx.beginPath();
          poly.forEach(function (pt, idx) {
            var px = cx + (pt[0] / 180) * R;
            var py = cy - (pt[1] / 90) * R * 0.85;
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.closePath();
          ctx.fill();
        });
      }
      drawGridAndRings(ctx, W, H, R);
      snap.civs.forEach(function (c) {
        var mx = cx + (c.lon / 180) * R;
        var my = cy - (c.lat / 90) * R * 0.85;
        drawMarker(ctx, mx, my, "#f4c454", 3.2);
      });
      var ux = cx + (snap.lon / 180) * R;
      var uy = cy - (snap.lat / 90) * R * 0.85;
      drawMarker(ctx, ux, uy, "#38bdf8", 4.5, "TÚ");
      state.titleEl.textContent = snap.name;
      state.coordsEl.textContent = snap.subtitle;
      ctx.restore();
      return;
    }

    var zoom = state.zoomModes[state.zoomIdx];
    var scale = (R / snap.radiusM) * zoom;
    var centerWorldX = snap.zoomGlobal ? 0 : snap.playerX;
    var centerWorldZ = snap.zoomGlobal ? 0 : snap.playerZ;
    if (state.zoomIdx === 2) {
      centerWorldX = 0;
      centerWorldZ = 0;
    }

    ctx.save();
    ctx.translate(cx, cy);
    if (state.followHeading) {
      ctx.rotate(snap.yaw);
    }
    ctx.translate(-centerWorldX * scale, -centerWorldZ * scale);

    // Dibujar topografía y rasgos del mapa (civilización o planeta)
    if (bp && Array.isArray(bp.features)) {
      for (var i = 0; i < bp.features.length; i++) {
        drawFeature(ctx, bp.features[i], 0, 0, scale);
      }
    } else if (snap.kind === "planet") {
      // Respaldo procedural si un planeta aún no tiene blueprint
      ctx.strokeStyle = "rgba(94,234,212,0.18)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 45 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Dibujar POIs / Monumentos / Nodos planetarios
    for (var j = 0; j < snap.pois.length; j++) {
      var poi = snap.pois[j];
      var px = poi.pos ? poi.pos.x : poi.x;
      var pz = poi.pos ? poi.pos.z : poi.z;
      if (px == null || pz == null) continue;
      if (poi.collected && poi.kind !== "monolith") continue;
      var col = poi.kind === "monolith" ? "#fde047" : (poi.kind === "probe" ? "#c084fc" : (poi.kind === "crystal" ? "#2dd4bf" : "#f4c454"));
      drawMarker(ctx, px * scale, pz * scale, col, poi.kind === "monolith" ? 4.5 : 3.5);
    }

    // Dibujar Drones si existen
    for (var d = 0; d < snap.drones.length; d++) {
      var dr = snap.drones[d];
      if (dr.dead || !dr.pos) continue;
      drawMarker(ctx, dr.pos.x * scale, dr.pos.z * scale, "#ef4444", 3.0);
    }

    // Dibujar Nave Horizonte-I
    drawShipIcon(ctx, snap.shipX * scale, snap.shipZ * scale);

    // Dibujar Jugador
    drawPlayerArrow(ctx, snap.playerX * scale, snap.playerZ * scale, snap.yaw);

    if (state.ringEl) {
      state.ringEl.style.transform = state.followHeading ? ("rotate(" + (snap.yaw * 180 / Math.PI) + "deg)") : "rotate(0deg)";
    }
    ctx.restore();
    drawGridAndRings(ctx, W, H, R);
    ctx.restore();

    state.titleEl.textContent = snap.name;
    state.coordsEl.textContent = Math.round(snap.playerX) + "m, " + Math.round(snap.playerZ) + "m · " + snap.subtitle;
  }

  function loop(now) {
    state.rafId = requestAnimationFrame(loop);
    if (now - state.lastRenderMs < 55) return; // ~18 FPS suave para el canvas 2D
    state.lastRenderMs = now;
    renderMap();
  }

  function init() {
    buildUI();
    state.rafId = requestAnimationFrame(loop);
  }

  window.CircularPlanetMap = {
    refresh: renderMap,
    setZoomIndex: function (idx) { state.zoomIdx = idx % state.zoomModes.length; },
    isVisible: function () { return state.visible; }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
