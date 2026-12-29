/* ===== GMAPS3D: Motor Satelital HD Nativo 2D/3D (Esri World Imagery, 0 dependencias externas, 0 Script error) ===== */
(function () {
  "use strict";

  var API = window.GameAPI;
  if (!API) {
    console.warn("[gmaps3d] window.GameAPI no disponible.");
    return;
  }

  var KEY_STORAGE = "tca_gmaps_api_key";
  var MODE_STORAGE = "tca_gmaps_mode";
  var TILE_SIZE = 256;

  // Coordenadas reales y cámaras afinadas para las 11 civilizaciones
  var SITE_CAMERAS = {
    atlantis: { lat: 21.124,  lng: -11.402, alt: 450,  range: 18000, tilt: 52, heading: 20,  zoom2d: 11, zoom3d: 11, realLabel: "HOY · Estructura de Richat (Ojo del Sáhara · anillos concéntricos)" },
    egypt:    { lat: 29.9773, lng: 31.1325, alt: 65,   range: 1350,  tilt: 56, heading: 325, zoom2d: 16, zoom3d: 16, realLabel: "HOY · Meseta de Guiza (Gran Pirámide y Esfinge)" },
    inca:     { lat: -13.1631,lng: -72.5450,alt: 2430, range: 950,   tilt: 58, heading: 18,  zoom2d: 16, zoom3d: 16, realLabel: "HOY · Santuario de Machu Picchu y Huayna Picchu (Andes)" },
    babylon:  { lat: 32.5422, lng: 44.4210, alt: 30,   range: 1600,  tilt: 54, heading: 35,  zoom2d: 15, zoom3d: 15, realLabel: "HOY · Ruinas de la Antigua Babilonia junto al Éufrates" },
    rome:     { lat: 41.8902, lng: 12.4922, alt: 25,   range: 1100,  tilt: 56, heading: 310, zoom2d: 16, zoom3d: 16, realLabel: "HOY · Coliseo y Foro Romano en Roma" },
    athens:       { lat: 37.9715, lng: 23.7267, alt: 150,  range: 850,   tilt: 56, heading: 40,  zoom2d: 17, zoom3d: 17, realLabel: "HOY · Acrópolis y Partenón de Atenas" },
    tenochtitlan: { lat: 19.4350, lng: -99.1313,alt: 2240, range: 1200,  tilt: 55, heading: 10,  zoom2d: 16, zoom3d: 16, realLabel: "HOY · Zócalo y Templo Mayor en Ciudad de México" },
    chichen:      { lat: 20.6830, lng: -88.5686,alt: 25,   range: 1000,  tilt: 56, heading: 335, zoom2d: 16, zoom3d: 16, realLabel: "HOY · Chichén Itzá y Pirámide de Kukulkán (Yucatán)" },
    angkor:   { lat: 13.4125, lng: 103.8670,alt: 65,   range: 1500,  tilt: 55, heading: 90,  zoom2d: 15, zoom3d: 15, realLabel: "HOY · Complejo de Angkor Wat en Camboya" },
    changan:  { lat: 34.2198, lng: 108.9642,alt: 400,  range: 1400,  tilt: 55, heading: 0,   zoom2d: 16, zoom3d: 16, realLabel: "HOY · Xi'an y Gran Pagoda del Ganso Salvaje (China)" },
    petra:    { lat: 30.3222, lng: 35.4516, alt: 900,  range: 900,   tilt: 57, heading: 270, zoom2d: 16, zoom3d: 16, realLabel: "HOY · Cañón del Siq y Al-Khazneh en Petra (Jordania)" }
  };

  var state = {
    apiKey: "",
    mode: "offline", // "offline" | "free2d" | "free3d" | "photoreal3d"
    selectedCiv: null,
    // Estado del visor satelital nativo (Web Mercator)
    lat: 21.124,
    lng: -11.402,
    zoom: 11,
    bearing: 0,
    tilt: 0,
    targetLat: 21.124,
    targetLng: -11.402,
    targetZoom: 11,
    targetBearing: 0,
    targetTilt: 0,
    animating: false,
    orbiting: false,
    rafId: 0,
    tileCache: {},
    labelCache: {},
    gmapsLoaded: false,
    gmapsLoading: null,
    map3d: null,
    authFailed: false
  };

  try {
    state.apiKey = (window.localStorage && window.localStorage.getItem(KEY_STORAGE)) || "";
    var savedMode = window.localStorage && window.localStorage.getItem(MODE_STORAGE);
    if (savedMode === "free2d" || savedMode === "free3d") {
      state.mode = savedMode;
    }
  } catch (_) {}

  function clamp(v, mn, mx) { return Math.max(mn, Math.min(mx, v)); }

  function getCivById(id) {
    var list = API.CIVILIZATIONS || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return list[0] || null;
  }

  function findCivByTitle(txt) {
    if (!txt) return null;
    var norm = txt.trim().toLowerCase();
    var list = API.CIVILIZATIONS || [];
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if ((c.name && c.name.toLowerCase() === norm) ||
          (c.shortName && c.shortName.toLowerCase() === norm) ||
          (c.shortName && norm.indexOf(c.shortName.toLowerCase()) !== -1)) {
        return c;
      }
    }
    return null;
  }

  function getSiteCam(civ) {
    if (!civ) return SITE_CAMERAS.atlantis;
    return SITE_CAMERAS[civ.id] || {
      lat: civ.lat || 21.124,
      lng: civ.lon || -11.402,
      alt: 100,
      range: 1500,
      tilt: 54,
      heading: 0,
      zoom2d: 15,
      zoom3d: 15,
      realLabel: "HOY · " + civ.name
    };
  }

  /* ==================== PROYECCIÓN WEB MERCATOR ==================== */
  function lngToWorldX(lng, zoom) {
    return ((lng + 180) / 360) * TILE_SIZE * Math.pow(2, zoom);
  }
  function latToWorldY(lat, zoom) {
    var rad = clamp(lat, -85.0511, 85.0511) * Math.PI / 180;
    var n = Math.log(Math.tan(Math.PI / 4 + rad / 2));
    return (0.5 - n / (2 * Math.PI)) * TILE_SIZE * Math.pow(2, zoom);
  }
  function worldXToLng(wx, zoom) {
    return (wx / (TILE_SIZE * Math.pow(2, zoom))) * 360 - 180;
  }
  function worldYToLat(wy, zoom) {
    var n = Math.PI - (2 * Math.PI * wy) / (TILE_SIZE * Math.pow(2, zoom));
    return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  }

  /* ==================== ESTILOS CSS ==================== */
  function injectStyles() {
    if (document.getElementById("gm3d-styles")) return;
    var st = document.createElement("style");
    st.id = "gm3d-styles";
    st.textContent = [
      "#gm3d-host{position:fixed;inset:0;z-index:5;display:none;background:linear-gradient(180deg,#091930 0%,#14335c 28%,#0b1a2e 100%);overflow:hidden;user-select:none;}",
      "#gm3d-host.active{display:block;}",
      "body.in-city #gm3d-host{display:none !important;}",

      "#gm3d-sat-viewport{position:absolute;inset:0;overflow:hidden;cursor:grab;perspective:1150px;display:none;}",
      "#gm3d-sat-viewport.show{display:block;}",
      "#gm3d-sat-viewport:active{cursor:grabbing;}",
      "#gm3d-sat-stage{position:absolute;left:50%;top:50%;width:0;height:0;transform-style:preserve-3d;will-change:transform;}",
      "#gm3d-sat-tiles,#gm3d-sat-labels{position:absolute;left:0;top:0;pointer-events:none;}",
      ".gm3d-tile{position:absolute;width:256px;height:256px;image-rendering:auto;pointer-events:none;opacity:0;transition:opacity .22s ease;background:#0a1626;}",
      ".gm3d-tile.loaded{opacity:1;}",
      "#gm3d-sat-labels .gm3d-tile{background:none;}",
      "#gm3d-sat-horizon{position:absolute;inset:0 0 auto 0;height:26%;pointer-events:none;background:linear-gradient(180deg,rgba(12,32,62,0.92) 0%,rgba(28,68,118,0.42) 55%,rgba(28,68,118,0) 100%);opacity:0;transition:opacity .4s;}",
      "#gm3d-sat-viewport.is-3d #gm3d-sat-horizon{opacity:1;}",

      "#gm3d-sat-pins{position:absolute;inset:0;pointer-events:none;z-index:3;}",
      ".gm3d-sat-pin{position:absolute;transform:translate(-50%,-100%);pointer-events:auto;cursor:pointer;display:flex;flex-direction:column;align-items:center;}",
      ".gm3d-sat-pin-pill{display:flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;background:rgba(12,18,30,0.92);border:1.5px solid #f4c454;color:#fff;font-size:12px;font-weight:700;font-family:system-ui,-apple-system,Segoe UI,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,0.65);white-space:nowrap;transition:transform .16s,border-color .16s;}",
      ".gm3d-sat-pin:hover .gm3d-sat-pin-pill,.gm3d-sat-pin.selected .gm3d-sat-pin-pill{transform:scale(1.08);border-color:#5eead4;background:rgba(18,32,52,0.98);}",
      ".gm3d-sat-pin-dot{width:9px;height:9px;border-radius:50%;background:#f4c454;box-shadow:0 0 10px #f4c454;margin-top:3px;}",

      "#gm3d-sat-zoom{position:fixed;right:18px;bottom:180px;z-index:24;display:none;flex-direction:column;gap:6px;}",
      "#gm3d-sat-zoom.show{display:flex;}",
      "body.in-city #gm3d-sat-zoom{display:none !important;}",
      ".gm3d-zbtn{width:38px;height:38px;border-radius:10px;border:1px solid rgba(138,180,248,0.3);background:rgba(12,18,30,0.9);color:#fff;font-size:18px;font-weight:700;cursor:pointer;display:grid;place-items:center;box-shadow:0 4px 14px rgba(0,0,0,0.45);}",
      ".gm3d-zbtn:hover{background:rgba(26,115,232,0.75);}",

      "#gm3d-canvas-3d{position:absolute;inset:0;width:100%;height:100%;display:none;}",
      "#gm3d-canvas-3d.show{display:block;}",
      "#gm3d-canvas-3d gmp-map-3d{width:100%;height:100%;display:block;}",

      ".gm3d-switcher{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:25;display:flex;align-items:center;gap:6px;padding:5px 7px;border-radius:999px;background:rgba(12,17,27,0.88);backdrop-filter:blur(12px);border:1px solid rgba(138,180,248,0.28);box-shadow:0 8px 28px rgba(0,0,0,0.45);font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;}",
      "body.in-city .gm3d-switcher{display:none !important;}",
      ".gm3d-pill{border:1px solid transparent;background:transparent;color:#d6e0f0;font-size:12px;font-weight:600;padding:6px 12px;border-radius:999px;cursor:pointer;display:flex;align-items:center;gap:5px;transition:all .18s;white-space:nowrap;}",
      ".gm3d-pill:hover{background:rgba(255,255,255,0.09);color:#fff;}",
      ".gm3d-pill.active{background:linear-gradient(135deg,#1a73e8,#0ea5e9);color:#fff;box-shadow:0 2px 12px rgba(26,115,232,0.45);}",
      ".gm3d-pill.free-tag{border-color:rgba(94,234,212,0.25);}",
      ".gm3d-pill.key-btn{border-color:rgba(255,255,255,0.14);color:#9aa0a6;padding:6px 9px;font-size:11px;}",
      ".gm3d-pill.key-btn.has-key{border-color:rgba(94,234,212,0.4);color:#5eead4;}",

      ".gm3d-enter-bar{position:fixed;bottom:108px;left:50%;transform:translateX(-50%);z-index:25;display:none;align-items:center;gap:10px;padding:10px 14px 10px 16px;border-radius:16px;background:rgba(10,15,24,0.92);backdrop-filter:blur(12px);border:1px solid rgba(244,196,84,0.48);box-shadow:0 12px 36px rgba(0,0,0,0.6);color:#f1f5f9;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:94vw;}",
      ".gm3d-enter-bar.show{display:flex;flex-wrap:wrap;}",
      "body.in-city .gm3d-enter-bar{display:none !important;}",
      ".gm3d-enter-meta{display:flex;flex-direction:column;gap:2px;margin-right:4px;max-width:340px;}",
      ".gm3d-enter-meta small{font-size:10.5px;color:#5eead4;letter-spacing:.3px;text-transform:uppercase;font-weight:700;}",
      ".gm3d-enter-meta b{font-size:14px;color:#fff;}",
      ".gm3d-enter-meta span{font-size:11.5px;color:#b8c4d4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
      ".gm3d-enter-btn{border:none;border-radius:11px;padding:9px 15px;font-size:12.5px;font-weight:700;cursor:pointer;background:linear-gradient(135deg,#f4c454,#e59a24);color:#141820;box-shadow:0 4px 16px rgba(244,196,84,0.35);transition:transform .15s;white-space:nowrap;}",
      ".gm3d-enter-btn:hover{transform:translateY(-1px);filter:brightness(1.06);}",
      ".gm3d-orbit-btn{border:1px solid rgba(138,180,248,0.38);border-radius:11px;padding:8px 12px;font-size:12px;font-weight:600;cursor:pointer;background:rgba(26,115,232,0.18);color:#d8e8ff;white-space:nowrap;transition:all .15s;}",
      ".gm3d-orbit-btn:hover{background:rgba(26,115,232,0.35);color:#fff;}",
      ".gm3d-orbit-btn.active{background:#0ea5e9;border-color:#5eead4;color:#061220;}",

      ".gm3d-attr{position:fixed;right:16px;bottom:42px;z-index:20;font-size:10px;color:rgba(220,232,248,0.65);background:rgba(8,14,24,0.65);padding:3px 8px;border-radius:6px;pointer-events:none;display:none;}",
      ".gm3d-attr.show{display:block;}",
      "body.in-city .gm3d-attr{display:none !important;}",

      ".gm3d-modal-bg{position:fixed;inset:0;z-index:9990;display:none;align-items:center;justify-content:center;background:rgba(4,8,15,0.78);backdrop-filter:blur(8px);padding:16px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;}",
      ".gm3d-modal-bg.show{display:flex;}",
      ".gm3d-modal{width:min(520px,96vw);background:#0f1624;border:1px solid rgba(138,180,248,0.28);border-radius:18px;padding:22px 24px;color:#e8eef8;box-shadow:0 24px 60px rgba(0,0,0,0.65);}",
      ".gm3d-modal h3{margin:0 0 6px;font-size:18px;color:#fff;}",
      ".gm3d-modal p{margin:0 0 12px;font-size:13px;line-height:1.55;color:#b4c2d8;}",
      ".gm3d-steps{margin:0 0 14px;padding:12px 14px;border-radius:12px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);font-size:12.5px;line-height:1.6;color:#cbd5e1;}",
      ".gm3d-input{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid rgba(138,180,248,0.35);background:#080d17;color:#fff;font-size:13px;font-family:ui-monospace,Consolas,monospace;margin-bottom:12px;outline:none;}",
      ".gm3d-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;}",
      ".gm3d-btn{border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.06);color:#e2e8f0;padding:8px 14px;border-radius:10px;font-size:12.5px;font-weight:600;cursor:pointer;}",
      ".gm3d-btn.primary{border:none;background:linear-gradient(135deg,#1a73e8,#0ea5e9);color:#fff;}",
      ".gm3d-btn.gold{border:none;background:linear-gradient(135deg,#f4c454,#e59a24);color:#141820;}",
      ".gm3d-btn.danger{border-color:rgba(248,113,113,0.4);color:#fca5a5;}",
      ".gm3d-status{font-size:12px;margin-bottom:10px;min-height:16px;color:#5eead4;}",
      ".gm3d-status.err{color:#f87171;}",

      ".gm3d-toast{position:fixed;top:66px;left:50%;transform:translateX(-50%) translateY(-10px);z-index:9995;padding:9px 16px;border-radius:12px;background:rgba(12,18,30,0.94);border:1px solid rgba(94,234,212,0.4);color:#f1f5f9;font-size:12.5px;font-weight:600;opacity:0;pointer-events:none;transition:all .25s;box-shadow:0 10px 28px rgba(0,0,0,0.5);}",
      ".gm3d-toast.show{opacity:1;transform:translateX(-50%) translateY(0);}",

      "@media (max-width:780px){.gm3d-switcher{top:auto;bottom:44px;flex-wrap:wrap;justify-content:center;border-radius:14px;}.gm3d-enter-bar{bottom:120px;}}"
    ].join("\n");
    document.head.appendChild(st);
  }

  /* ==================== UI DOM ==================== */
  var dom = {};

  function showToast(msg) {
    if (!dom.toast) return;
    dom.toast.textContent = msg;
    dom.toast.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(function () {
      dom.toast.classList.remove("show");
    }, 3400);
  }

  function buildUI() {
    var host = document.createElement("div");
    host.id = "gm3d-host";
    host.innerHTML = [
      '<div id="gm3d-sat-viewport">',
      '  <div id="gm3d-sat-stage">',
      '    <div id="gm3d-sat-tiles"></div>',
      '    <div id="gm3d-sat-labels"></div>',
      '  </div>',
      '  <div id="gm3d-sat-horizon"></div>',
      '  <div id="gm3d-sat-pins"></div>',
      '</div>',
      '<div id="gm3d-canvas-3d"></div>'
    ].join("");
    document.body.insertBefore(host, document.body.firstChild);

    dom.host = host;
    dom.vp = document.getElementById("gm3d-sat-viewport");
    dom.stage = document.getElementById("gm3d-sat-stage");
    dom.tiles = document.getElementById("gm3d-sat-tiles");
    dom.labels = document.getElementById("gm3d-sat-labels");
    dom.pins = document.getElementById("gm3d-sat-pins");
    dom.c3d = document.getElementById("gm3d-canvas-3d");

    // Botones de zoom propios del visor satelital
    var zBox = document.createElement("div");
    zBox.id = "gm3d-sat-zoom";
    zBox.innerHTML = [
      '<button type="button" class="gm3d-zbtn" id="gm3d-zin" title="Acercar satélite">+</button>',
      '<button type="button" class="gm3d-zbtn" id="gm3d-zout" title="Alejar satélite">−</button>',
      '<button type="button" class="gm3d-zbtn" id="gm3d-zworld" title="Ver todo el planeta">🌐</button>'
    ].join("");
    document.body.appendChild(zBox);
    dom.zBox = zBox;

    var attr = document.createElement("div");
    attr.className = "gm3d-attr";
    attr.textContent = "Satélite HD: Esri World Imagery · Arrastra para mover · Rueda para zoom";
    document.body.appendChild(attr);
    dom.attr = attr;

    // Selector superior central
    var sw = document.createElement("div");
    sw.className = "gm3d-switcher";
    sw.setAttribute("role", "group");
    sw.setAttribute("aria-label", "Modo de mapa del planeta");
    sw.innerHTML = [
      '<button type="button" class="gm3d-pill active" data-gm-mode="offline" title="Globo 3D offline integrado">🌍 Globo Offline</button>',
      '<button type="button" class="gm3d-pill free-tag" data-gm-mode="free2d" title="Satélite 2D HD real gratis (sin tarjeta ni API Key)">🛰️ Satélite 2D Gratis</button>',
      '<button type="button" class="gm3d-pill free-tag" data-gm-mode="free3d" title="Satélite 3D inclinado real gratis (sin tarjeta ni API Key)">🏔️ Satélite 3D Gratis</button>',
      '<button type="button" class="gm3d-pill key-btn" id="gm3d-key-btn" title="Opcional: Google Maps 3D con API Key propia">🔑</button>'
    ].join("");
    document.body.appendChild(sw);
    dom.switcher = sw;
    dom.keyBtn = document.getElementById("gm3d-key-btn");

    // Barra flotante HOY (Satélite) -> ANTES (Apogeo 3D Jugable)
    var bar = document.createElement("div");
    bar.className = "gm3d-enter-bar";
    bar.innerHTML = [
      '<div class="gm3d-enter-meta">',
      '  <small id="gm3d-bar-real">HOY · Vista Satelital</small>',
      '  <b id="gm3d-bar-title">La Atlántida</b>',
      '  <span id="gm3d-bar-peak">Selecciona cualquier civilización para ver cómo está hoy y entrar a su apogeo</span>',
      '</div>',
      '<button type="button" class="gm3d-orbit-btn" id="gm3d-orbit-btn" title="Orbitar 360°">🔄 Orbitar 3D</button>',
      '<button type="button" class="gm3d-enter-btn" id="gm3d-enter-btn">🏛️ Ver ANTES (Apogeo 3D)</button>'
    ].join("");
    document.body.appendChild(bar);
    dom.enterBar = bar;
    dom.barReal = document.getElementById("gm3d-bar-real");
    dom.barTitle = document.getElementById("gm3d-bar-title");
    dom.barPeak = document.getElementById("gm3d-bar-peak");
    dom.orbitBtn = document.getElementById("gm3d-orbit-btn");
    dom.enterBtn = document.getElementById("gm3d-enter-btn");

    // Botón directo "🛰️ Ver HOY (Satélite 3D)" dentro del HUD del modo juego 3D
    var cityToolbar = document.querySelector(".game-toolbar");
    if (cityToolbar && !document.getElementById("gm3d-city-today-btn")) {
      var todayBtn = document.createElement("button");
      todayBtn.id = "gm3d-city-today-btn";
      todayBtn.type = "button";
      todayBtn.className = "g-btn";
      todayBtn.textContent = "🛰️ Ver HOY (Satélite 3D)";
      todayBtn.addEventListener("click", function () {
        var civ = API.getActiveCiv();
        if (civ) state.selectedCiv = civ;
        if (API.getActiveMode() === "city") API.exitCityToEarth();
        setMode("free3d");
      });
      cityToolbar.appendChild(todayBtn);
    }

    // Modal opcional de Google Maps Key
    var modalBg = document.createElement("div");
    modalBg.className = "gm3d-modal-bg";
    modalBg.innerHTML = [
      '<div class="gm3d-modal" role="dialog" aria-label="Google Maps 3D opcional">',
      '  <h3>🔑 Google Maps 3D (Opcional)</h3>',
      '  <p><b>No necesitas tarjeta ni clave</b> para usar <b>Satélite 2D Gratis</b> ni <b>Satélite 3D Gratis</b> en las 11 civilizaciones.</p>',
      '  <div class="gm3d-steps">Si ya tienes una API Key de Google Maps Platform, puedes pegarla aquí opcionalmente.</div>',
      '  <input type="password" class="gm3d-input" id="gm3d-key-input" placeholder="Opcional: AIzaSy..." autocomplete="off" />',
      '  <div class="gm3d-status" id="gm3d-status"></div>',
      '  <div class="gm3d-actions">',
      '    <button type="button" class="gm3d-btn danger" id="gm3d-clear-key">Borrar clave</button>',
      '    <button type="button" class="gm3d-btn" id="gm3d-close-modal">Cerrar</button>',
      '    <button type="button" class="gm3d-btn primary" id="gm3d-use-free">Usar Satélite 3D Gratis</button>',
      '    <button type="button" class="gm3d-btn gold" id="gm3d-save-3d">Guardar Google 3D</button>',
      '  </div>',
      '</div>'
    ].join("");
    document.body.appendChild(modalBg);
    dom.modalBg = modalBg;
    dom.keyInput = document.getElementById("gm3d-key-input");
    dom.statusEl = document.getElementById("gm3d-status");

    var toast = document.createElement("div");
    toast.className = "gm3d-toast";
    document.body.appendChild(toast);
    dom.toast = toast;

    // Botón dentro de "Comparar: Apogeo vs. Hoy"
    var cmpBox = document.querySelector("#compare-modal .cmp-box");
    if (cmpBox && !document.getElementById("gm3d-cmp-btn")) {
      var cmpFoot = document.createElement("div");
      cmpFoot.style.cssText = "margin-top:14px;display:flex;justify-content:flex-end;";
      var cmpBtn = document.createElement("button");
      cmpBtn.id = "gm3d-cmp-btn";
      cmpBtn.type = "button";
      cmpBtn.className = "gm3d-btn primary";
      cmpBtn.textContent = "🛰️ Ver este lugar HOY en Satélite 3D Gratis";
      cmpBtn.addEventListener("click", function () {
        var civ = API.getActiveCiv();
        var cmpModal = document.getElementById("compare-modal");
        if (cmpModal) cmpModal.classList.remove("show");
        if (API.getActiveMode() === "city") API.exitCityToEarth();
        if (civ) state.selectedCiv = civ;
        setMode("free3d");
      });
      cmpFoot.appendChild(cmpBtn);
      cmpBox.appendChild(cmpFoot);
    }

    // Crear pines de las 11 civilizaciones en el visor satelital
    dom.pinEls = [];
    (API.CIVILIZATIONS || []).forEach(function (c) {
      var el = document.createElement("div");
      el.className = "gm3d-sat-pin";
      el.innerHTML = '<div class="gm3d-sat-pin-pill">' + (c.icon || "🏛️") + " " + c.shortName + '</div><div class="gm3d-sat-pin-dot"></div>';
      el.addEventListener("click", function (ev) {
        ev.stopPropagation();
        flyToCiv(c.id);
      });
      dom.pins.appendChild(el);
      dom.pinEls.push({ civ: c, cam: getSiteCam(c), el: el });
    });

    bindSatInteractions();

    // Eventos botones UI
    sw.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-gm-mode]");
      if (!btn) return;
      setMode(btn.getAttribute("data-gm-mode"));
    });

    document.getElementById("gm3d-zin").addEventListener("click", function () {
      state.targetZoom = clamp(Math.round(state.targetZoom) + 1, 3, 18);
      startLoop();
    });
    document.getElementById("gm3d-zout").addEventListener("click", function () {
      state.targetZoom = clamp(Math.round(state.targetZoom) - 1, 3, 18);
      startLoop();
    });
    document.getElementById("gm3d-zworld").addEventListener("click", function () {
      state.orbiting = false;
      if (dom.orbitBtn) dom.orbitBtn.classList.remove("active");
      state.targetLat = 24;
      state.targetLng = 15;
      state.targetZoom = 3;
      state.targetBearing = 0;
      startLoop();
    });

    dom.keyBtn.addEventListener("click", openKeyModal);
    document.getElementById("gm3d-close-modal").addEventListener("click", closeKeyModal);
    modalBg.addEventListener("click", function (e) { if (e.target === modalBg) closeKeyModal(); });
    document.getElementById("gm3d-use-free").addEventListener("click", function () { closeKeyModal(); setMode("free3d"); });
    document.getElementById("gm3d-save-3d").addEventListener("click", function () { saveKeyAndActivate("photoreal3d"); });
    document.getElementById("gm3d-clear-key").addEventListener("click", function () {
      state.apiKey = "";
      try { localStorage.removeItem(KEY_STORAGE); } catch (_) {}
      dom.keyInput.value = "";
      updateSwitcherUI();
      if (state.mode === "photoreal3d") setMode("free3d");
      closeKeyModal();
      showToast("Clave eliminada. Usando Satélite 3D Gratis.");
    });

    dom.orbitBtn.addEventListener("click", toggleOrbit);
    dom.enterBtn.addEventListener("click", function () {
      state.orbiting = false;
      if (dom.orbitBtn) dom.orbitBtn.classList.remove("active");
      var civ = state.selectedCiv || getCivById("atlantis");
      if (civ) API.enterCity(civ, null);
    });

    // Sincronizar automáticamente con #card-title y #ge-strip para las 11 civilizaciones
    var cardTitle = document.getElementById("card-title");
    if (cardTitle && typeof MutationObserver !== "undefined") {
      var obs = new MutationObserver(function () {
        var civ = findCivByTitle(cardTitle.textContent);
        if (civ) {
          state.selectedCiv = civ;
          if (state.mode !== "offline") flyToCiv(civ.id);
        }
      });
      obs.observe(cardTitle, { childList: true, characterData: true, subtree: true });
    }

    var strip = document.getElementById("ge-strip");
    if (strip) {
      strip.addEventListener("click", function () {
        setTimeout(function () {
          var ct = document.getElementById("card-title");
          var civ = ct ? findCivByTitle(ct.textContent) : null;
          if (civ) {
            state.selectedCiv = civ;
            if (state.mode !== "offline") flyToCiv(civ.id);
          }
        }, 35);
      });
    }

    updateSwitcherUI();
  }

  /* ==================== INTERACCIÓN ARRASTRE / ZOOM DEL VISOR SATELITAL NATIVO ==================== */
  function bindSatInteractions() {
    var dragging = false;
    var rotating = false;
    var lx = 0, ly = 0;

    dom.vp.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    dom.vp.addEventListener("pointerdown", function (e) {
      if (e.target.closest(".gm3d-sat-pin")) return;
      state.orbiting = false;
      if (dom.orbitBtn) dom.orbitBtn.classList.remove("active");
      dragging = true;
      rotating = (e.button === 2 || e.shiftKey);
      lx = e.clientX;
      ly = e.clientY;
      try { dom.vp.setPointerCapture(e.pointerId); } catch (_) {}
    });

    dom.vp.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      var dx = e.clientX - lx;
      var dy = e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;

      if (rotating && state.mode === "free3d") {
        state.bearing = (state.bearing - dx * 0.35 + 360) % 360;
        state.targetBearing = state.bearing;
        state.tilt = clamp(state.tilt - dy * 0.25, 0, 62);
        state.targetTilt = state.tilt;
      } else {
        // Rotar delta según el rumbo actual
        var rad = -state.bearing * Math.PI / 180;
        var rdx = dx * Math.cos(rad) - dy * Math.sin(rad);
        var rdy = dx * Math.sin(rad) + dy * Math.cos(rad);
        var tiltBoost = state.mode === "free3d" ? 1.55 : 1.0;
        var wx = lngToWorldX(state.lng, state.zoom) - rdx;
        var wy = latToWorldY(state.lat, state.zoom) - rdy * tiltBoost;
        state.lng = ((worldXToLng(wx, state.zoom) + 540) % 360) - 180;
        state.lat = clamp(worldYToLat(wy, state.zoom), -82, 82);
        state.targetLat = state.lat;
        state.targetLng = state.lng;
      }
      renderSatView();
    });

    function endDrag() { dragging = false; rotating = false; }
    dom.vp.addEventListener("pointerup", endDrag);
    dom.vp.addEventListener("pointercancel", endDrag);

    dom.vp.addEventListener("wheel", function (e) {
      e.preventDefault();
      var delta = e.deltaY < 0 ? 0.65 : -0.65;
      state.targetZoom = clamp(state.targetZoom + delta, 3, 18);
      startLoop();
    }, { passive: false });
  }

  /* ==================== RENDERIZADOR DE TILES SATELITALES HD (ESRI) ==================== */
  function getOrCreateTile(cache, parent, key, url) {
    var img = cache[key];
    if (!img) {
      img = document.createElement("img");
      img.className = "gm3d-tile";
      img.alt = "";
      img.decoding = "async";
      img.onload = function () { img.classList.add("loaded"); };
      img.onerror = function () { img.style.display = "none"; };
      img.src = url;
      cache[key] = img;
      parent.appendChild(img);
    }
    return img;
  }

  function renderSatView() {
    if (state.mode !== "free2d" && state.mode !== "free3d") return;

    var w = window.innerWidth || 1280;
    var h = window.innerHeight || 720;
    var zInt = clamp(Math.round(state.zoom), 3, 18);
    var scale = Math.pow(2, state.zoom - zInt);
    var is3D = state.mode === "free3d";

    dom.vp.classList.toggle("is-3d", is3D);

    // Transformación 2D o 3D en perspectiva
    var stageTransform = is3D
      ? "rotateX(" + state.tilt.toFixed(2) + "deg) rotateZ(" + (-state.bearing).toFixed(2) + "deg) scale(" + (scale * 1.38).toFixed(4) + ")"
      : "rotateZ(" + (-state.bearing).toFixed(2) + "deg) scale(" + scale.toFixed(4) + ")";
    dom.stage.style.transform = stageTransform;

    var cx = lngToWorldX(state.lng, zInt);
    var cy = latToWorldY(state.lat, zInt);
    var maxTile = Math.pow(2, zInt);

    // Cubrir área extra cuando está inclinado en 3D
    var padX = Math.ceil((w * (is3D ? 1.15 : 0.65)) / (TILE_SIZE * scale)) + 1;
    var padY = Math.ceil((h * (is3D ? 1.35 : 0.65)) / (TILE_SIZE * scale)) + 1;
    var txCenter = Math.floor(cx / TILE_SIZE);
    var tyCenter = Math.floor(cy / TILE_SIZE);

    var needed = {};
    for (var dx = -padX; dx <= padX; dx++) {
      for (var dy = -padY; dy <= padY; dy++) {
        var ty = tyCenter + dy;
        if (ty < 0 || ty >= maxTile) continue;
        var txRaw = txCenter + dx;
        var tx = ((txRaw % maxTile) + maxTile) % maxTile;
        var key = zInt + "/" + ty + "/" + tx + "_" + txRaw;
        needed[key] = true;

        var left = txRaw * TILE_SIZE - cx;
        var top = ty * TILE_SIZE - cy;

        var satUrl = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/" + zInt + "/" + ty + "/" + tx;
        var satImg = getOrCreateTile(state.tileCache, dom.tiles, key, satUrl);
        satImg.style.left = left + "px";
        satImg.style.top = top + "px";
        satImg.style.display = "block";

        if (zInt <= 15) {
          var lblUrl = "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/" + zInt + "/" + ty + "/" + tx;
          var lblImg = getOrCreateTile(state.labelCache, dom.labels, key, lblUrl);
          lblImg.style.left = left + "px";
          lblImg.style.top = top + "px";
          lblImg.style.display = "block";
        }
      }
    }

    // Limpiar tiles fuera de vista para mantener la memoria baja y fluida
    var prune = function (cache) {
      var keys = Object.keys(cache);
      for (var i = 0; i < keys.length; i++) {
        if (!needed[keys[i]]) {
          var el = cache[keys[i]];
          if (el) el.removeAttribute("src"); // cancela la descarga: un vuelo largo encolaba miles de teselas
          if (el && el.parentNode) el.parentNode.removeChild(el);
          delete cache[keys[i]];
        }
      }
    };
    prune(state.tileCache);
    prune(state.labelCache);

    // Proyectar los 11 pines sobre la pantalla
    var rad = -state.bearing * Math.PI / 180;
    var cosB = Math.cos(rad), sinB = Math.sin(rad);
    var tiltCos = is3D ? Math.cos(state.tilt * Math.PI / 180) : 1.0;
    var zoomScale = scale * (is3D ? 1.38 : 1.0);

    for (var p = 0; p < dom.pinEls.length; p++) {
      var item = dom.pinEls[p];
      var px = (lngToWorldX(item.cam.lng, zInt) - cx) * zoomScale;
      var py = (latToWorldY(item.cam.lat, zInt) - cy) * zoomScale;
      var rx = px * cosB - py * sinB;
      var ry = (px * sinB + py * cosB) * tiltCos;
      var sx = w * 0.5 + rx;
      var sy = h * 0.5 + ry;
      if (sx > -120 && sx < w + 120 && sy > -80 && sy < h + 80) {
        item.el.style.display = "flex";
        item.el.style.left = sx.toFixed(1) + "px";
        item.el.style.top = sy.toFixed(1) + "px";
      } else {
        item.el.style.display = "none";
      }
    }
  }

  /* ==================== BUCLE DE ANIMACIÓN SUAVE (VUELO Y ÓRBITA) ==================== */
  function startLoop() {
    if (state.rafId) return;
    var last = performance.now();
    function step(now) {
      state.rafId = 0;
      if (state.mode !== "free2d" && state.mode !== "free3d") return;

      var dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      var k = Math.min(1, dt * 6.5);

      if (state.orbiting && state.mode === "free3d") {
        state.targetBearing = (state.targetBearing + dt * 14) % 360;
      }

      var dLat = state.targetLat - state.lat;
      var dLng = ((state.targetLng - state.lng + 540) % 360) - 180;
      var dZoom = state.targetZoom - state.zoom;
      var dTilt = state.targetTilt - state.tilt;
      var dBear = ((state.targetBearing - state.bearing + 540) % 360) - 180;

      state.lat += dLat * k;
      state.lng = ((state.lng + dLng * k + 540) % 360) - 180;
      state.zoom += dZoom * k;
      state.tilt += dTilt * k;
      state.bearing = (state.bearing + dBear * k + 360) % 360;

      renderSatView();

      var moving = state.orbiting ||
        Math.abs(dLat) > 0.0002 || Math.abs(dLng) > 0.0002 ||
        Math.abs(dZoom) > 0.005 || Math.abs(dTilt) > 0.08 || Math.abs(dBear) > 0.08;

      if (moving) {
        state.rafId = requestAnimationFrame(step);
      }
    }
    state.rafId = requestAnimationFrame(step);
  }

  function toggleOrbit() {
    if (state.mode !== "free3d") {
      setMode("free3d");
    }
    state.orbiting = !state.orbiting;
    if (dom.orbitBtn) dom.orbitBtn.classList.toggle("active", state.orbiting);
    if (state.orbiting) startLoop();
  }

  /* ==================== ACTUALIZACIÓN DE UI ==================== */
  function updateSwitcherUI() {
    if (!dom.switcher) return;
    dom.switcher.querySelectorAll("[data-gm-mode]").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-gm-mode") === state.mode);
    });
    if (dom.keyBtn) dom.keyBtn.classList.toggle("has-key", !!state.apiKey);
  }

  function updateEnterBar(civ) {
    if (!dom.enterBar || !civ) return;
    state.selectedCiv = civ;
    var cam = getSiteCam(civ);
    dom.barReal.textContent = cam.realLabel || ("HOY · " + civ.name);
    dom.barTitle.textContent = civ.name + " · " + civ.era;
    dom.barPeak.textContent = civ.peakText ? ("ANTES: " + civ.peakText) : "Entra en primera persona a la reconstrucción 3D intacta";
    dom.enterBar.classList.toggle("show", state.mode !== "offline" && API.getActiveMode() === "globe");

    if (dom.pinEls) {
      dom.pinEls.forEach(function (item) {
        item.el.classList.toggle("selected", item.civ.id === civ.id);
      });
    }
  }

  function openKeyModal() {
    if (!dom.modalBg) return;
    dom.keyInput.value = state.apiKey || "";
    dom.statusEl.className = "gm3d-status";
    dom.statusEl.textContent = state.apiKey ? "Tienes una API Key guardada." : "";
    dom.modalBg.classList.add("show");
  }
  function closeKeyModal() {
    if (dom.modalBg) dom.modalBg.classList.remove("show");
  }
  function saveKeyAndActivate(targetMode) {
    var val = (dom.keyInput.value || "").trim();
    if (!val) {
      dom.statusEl.className = "gm3d-status err";
      dom.statusEl.textContent = "Pega tu API Key o pulsa 'Usar Satélite 3D Gratis'.";
      return;
    }
    state.apiKey = val;
    state.authFailed = false;
    try { localStorage.setItem(KEY_STORAGE, val); } catch (_) {}
    updateSwitcherUI();
    closeKeyModal();
    setMode(targetMode);
  }

  /* ==================== GOOGLE MAPS 3D OPCIONAL ==================== */
  window.gm_authFailure = function () {
    state.authFailed = true;
    showToast("Clave de Google Maps rechazada. Usando Satélite 3D Gratis.");
    setMode("free3d");
  };

  function loadGoogleMapsScript(apiKey) {
    if (state.gmapsLoaded && window.google && window.google.maps && window.google.maps.importLibrary) {
      return Promise.resolve();
    }
    if (state.gmapsLoading) return state.gmapsLoading;
    state.gmapsLoading = new Promise(function (resolve, reject) {
      var cbName = "__gm3dReady_" + Date.now();
      window[cbName] = function () {
        delete window[cbName];
        state.gmapsLoaded = true;
        resolve();
      };
      var s = document.createElement("script");
      s.async = true;
      s.defer = true;
      s.crossOrigin = "anonymous";
      s.src = "https://maps.googleapis.com/maps/api/js?key=" + encodeURIComponent(apiKey) +
              "&v=beta&libraries=maps,maps3d&language=es&callback=" + cbName;
      s.onerror = function () {
        state.gmapsLoading = null;
        reject(new Error("No se pudo cargar Google Maps JS API"));
      };
      document.head.appendChild(s);
    });
    return state.gmapsLoading;
  }

  function ensureGoogleMap3D() {
    if (state.map3d) return Promise.resolve(state.map3d);
    return window.google.maps.importLibrary("maps3d").then(function (lib3d) {
      var civ = state.selectedCiv || getCivById("atlantis");
      var cam = getSiteCam(civ);
      var map3d = new lib3d.Map3DElement({
        center: { lat: cam.lat, lng: cam.lng, altitude: cam.alt },
        range: cam.range,
        tilt: cam.tilt,
        heading: cam.heading,
        mode: "HYBRID"
      });
      dom.c3d.innerHTML = "";
      dom.c3d.appendChild(map3d);
      state.map3d = map3d;
      return map3d;
    });
  }

  /* ==================== CAMBIO DE MODO Y VUELO A LAS 11 CIVILIZACIONES ==================== */
  function setMode(newMode) {
    if (newMode !== "offline" && newMode !== "free2d" && newMode !== "free3d" && newMode !== "photoreal3d") {
      newMode = "offline";
    }
    state.orbiting = false;
    if (dom.orbitBtn) dom.orbitBtn.classList.remove("active");

    if (newMode === "offline") {
      state.mode = "offline";
      try { localStorage.setItem(MODE_STORAGE, "offline"); } catch (_) {}
      dom.host.classList.remove("active");
      dom.vp.classList.remove("show");
      dom.c3d.classList.remove("show");
      dom.zBox.classList.remove("show");
      dom.attr.classList.remove("show");
      dom.enterBar.classList.remove("show");
      updateSwitcherUI();
      return;
    }

    if (!state.selectedCiv) {
      var ct = document.getElementById("card-title");
      var fromCard = ct ? findCivByTitle(ct.textContent) : null;
      state.selectedCiv = fromCard || getCivById("atlantis");
    }

    if (newMode === "free2d" || newMode === "free3d") {
      state.mode = newMode;
      try { localStorage.setItem(MODE_STORAGE, newMode); } catch (_) {}
      dom.host.classList.add("active");
      dom.c3d.classList.remove("show");
      dom.vp.classList.add("show");
      dom.zBox.classList.add("show");
      dom.attr.classList.add("show");
      updateSwitcherUI();
      flyToCiv(state.selectedCiv.id);
      return;
    }

    if (!state.apiKey) {
      openKeyModal();
      return;
    }
    loadGoogleMapsScript(state.apiKey)
      .then(function () {
        if (state.authFailed) throw new Error("Autenticación rechazada");
        return ensureGoogleMap3D();
      })
      .then(function () {
        state.mode = "photoreal3d";
        try { localStorage.setItem(MODE_STORAGE, "photoreal3d"); } catch (_) {}
        dom.host.classList.add("active");
        dom.vp.classList.remove("show");
        dom.zBox.classList.remove("show");
        dom.attr.classList.remove("show");
        dom.c3d.classList.add("show");
        updateSwitcherUI();
        flyToCiv(state.selectedCiv.id);
      })
      .catch(function () {
        setMode("free3d");
      });
  }

  function flyToCiv(civId) {
    var civ = getCivById(civId);
    if (!civ) return;
    state.orbiting = false;
    if (dom.orbitBtn) dom.orbitBtn.classList.remove("active");
    updateEnterBar(civ);
    var cam = getSiteCam(civ);

    if (state.mode === "free2d" || state.mode === "free3d") {
      var is3D = state.mode === "free3d";
      state.targetLat = cam.lat;
      state.targetLng = cam.lng;
      state.targetZoom = is3D ? (cam.zoom3d || 15) : (cam.zoom2d || 15);
      state.targetTilt = is3D ? (cam.tilt || 54) : 0;
      state.targetBearing = is3D ? (cam.heading || 0) : 0;
      startLoop();
    } else if (state.mode === "photoreal3d" && state.map3d) {
      try {
        if (typeof state.map3d.flyCameraTo === "function") {
          state.map3d.flyCameraTo({
            endCamera: {
              center: { lat: cam.lat, lng: cam.lng, altitude: cam.alt },
              range: cam.range,
              tilt: cam.tilt,
              heading: cam.heading
            },
            durationMillis: 2400
          });
        }
      } catch (_) {}
    }
  }

  /* ==================== HOOKS CON GAMEAPI ==================== */
  API.on("onCityEnter", function (civ) {
    state.orbiting = false;
    if (dom.orbitBtn) dom.orbitBtn.classList.remove("active");
    if (civ) state.selectedCiv = civ;
    if (dom.enterBar) dom.enterBar.classList.remove("show");
  });

  API.on("onCityExit", function () {
    if (state.mode !== "offline" && state.selectedCiv) {
      updateEnterBar(state.selectedCiv);
      renderSatView();
    }
  });

  API.on("onResize", function () {
    if (state.mode === "free2d" || state.mode === "free3d") {
      renderSatView();
    }
  });

  /* ==================== INICIALIZACIÓN Y API PÚBLICA ==================== */
  injectStyles();
  buildUI();

  window.GameMaps3D = {
    setMode: setMode,
    getMode: function () { return state.mode; },
    flyToCiv: flyToCiv,
    toggleOrbit: toggleOrbit,
    openKeyModal: openKeyModal,
    hasKey: function () { return !!state.apiKey; }
  };

  if (state.mode !== "offline") {
    setMode(state.mode);
  }
})();
