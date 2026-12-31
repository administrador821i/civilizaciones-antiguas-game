/* ===== PLANETA_JUEGO: Dinámica Interactiva de Superficie Estilo EVE (Sonar, Minería Láser, Drones de Vesper, Hackeo de Monolitos, Hangar y Códice) ===== */
(function () {
  "use strict";

  var API = window.GameAPI;
  var DATA = window.UniverseData;
  if (!API || !API.THREE || !DATA) {
    console.warn("[planeta_juego] Faltan window.GameAPI.THREE o window.UniverseData.");
    return;
  }
  var THREE = API.THREE;

  var SAVE_KEY = "horizonte_planet_career_v1";

  var RANKS = [
    { xp: 0,    name: "Piloto Explorador" },
    { xp: 300,  name: "Cartógrafo Estelar" },
    { xp: 800,  name: "Cazador del Horizonte" },
    { xp: 1600, name: "Comandante Galáctico" },
    { xp: 3000, name: "Guardián del Segundo Horizonte" }
  ];

  var UPGRADE_DEFS = [
    { id: "scanner",   name: "Sonar Cuántico",   icon: "📡", max: 4, baseCost: 300, desc: "Amplía el alcance del sonar [F] y reduce su recarga." },
    { id: "extractor", name: "Láser Extractor",  icon: "⛏️", max: 4, baseCost: 350, desc: "Extrae minerales y gas un 35% más rápido y aumenta los Créditos (CR)." },
    { id: "weapon",    name: "Cañón de Pulso",   icon: "⚡", max: 4, baseCost: 400, desc: "Aumenta el daño y cadencia de los disparos [R / Clic] contra drones de Vesper." },
    { id: "shield",    name: "Escudo y Núcleo",  icon: "🛡️", max: 4, baseCost: 350, desc: "Eleva el escudo máximo del traje, su regeneración y la velocidad de movimiento." }
  ];

  /* ==================== HISTORIAS Y REGISTROS POR PLANETA ==================== */
  var STORY_SNIPPETS = {
    "sol-earth": {
      title: "Cuna del Primer Horizonte",
      linkCiv: "Las 11 Civilizaciones Antiguas",
      probe: "Baliza Orbital de Entrenamiento: «Los sensores de Horizonte-I confirman la red geomagnética intacta que enlaza La Atlántida, Guiza y Machu Picchu.»",
      monolith: "Archivo Terrestre: Todas las rutas estelares parten de este meridiano cero. Calibra tus sistemas aquí antes de internarte en sistemas hostiles."
    },
    "sol-mars": {
      title: "Cicatrices del Viento Solar",
      linkCiv: "Antiguo Egipto · Hemisferio de Tharsis",
      probe: "Sonda de Vesper abandonada: «Muestra de hematita recogida. El núcleo marciano perdió su dinamo hace eones, pero hay cristales sintéticos bajo la arena.»",
      monolith: "Estela Marciana: Un antiguo mapa estelar señala hacia las enanas rojas cercanas donde las corrientes magnéticas siguen vivas."
    },
    "proxima-centauri-b": {
      title: "El Umbral del Crepúsculo Eterno",
      linkCiv: "Guiza · Sombra del Piramidión",
      probe: "Caja Negra de Vesper #01: «La estrella enana roja M5.5V apenas se mueve en el cielo. La vegetación oscura absorbe luz infrarroja en el anillo habitable.»",
      monolith: "Relato de Imhotep-Cero: Quien camina entre el día ardiente y la noche helada descubre que las civilizaciones terrestres ya midieron este crepúsculo."
    },
    "trappist-1-e": {
      title: "Coro de los Siete Mundos",
      linkCiv: "Machu Picchu · Quipu Estelar",
      probe: "Registro Sísmico de TRAPPIST-1: «Las mareas gravitacionales de seis planetas hermanos visibles en el cielo calientan las fuentes hidrotermales.»",
      monolith: "Armonía del Quipu: Cada mundo hermano resuena como un nudo dorado. Los sabios andinos ya escuchaban la cadencia de esta familia compacta."
    },
    "k2-18-b": {
      title: "Abismo del Océano Hicéano",
      linkCiv: "La Atlántida · Astrolabio de Oricalco",
      probe: "Boya Submarina de Vesper: «Atmósfera rica en hidrógeno sobre un océano planetario sin continentes. Detectadas moléculas biogénicas bajo las olas.»",
      monolith: "Cántico de Poseidonia: Como la isla sumergida de Critias, este mundo entero guarda su historia bajo kilómetros de agua tibia."
    },
    "kepler-442-b": {
      title: "Luz del Atardecer Dorado",
      linkCiv: "Alianza del Segundo Horizonte",
      probe: "Transmisión Interceptada de Vesper: «Elena está demasiado cerca. Activen los drones centinela en el perímetro del Monolito Naranja.»",
      monolith: "Promesa de las Estrellas: Bajo una enana naranja de vida casi eterna, una nueva civilización puede florecer sin miedo al colapso de su sol."
    },
    "kepler-47-c": {
      title: "Ciclones Bajo Dos Soles",
      linkCiv: "Babilonia · Astrónomos del Zigurat",
      probe: "Sonda Atmosférica Binaria: «Vórtices espirales blancos de vapor de agua y relámpagos violetas envuelven este gigante templado mientras los dos soles (G amarillo y M rojo) iluminan su exoluna habitable.»",
      monolith: "Tablilla de Dos Luces: Bajo las nubes eléctricas y el manto turquesa de agua superiónica late un núcleo incandescente que alimenta la magnetosfera de todo el sistema lunar."
    },
    "gliese-667-c-c": {
      title: "Trinidad en Escorpio",
      linkCiv: "Grecia · Armonía de las Esferas",
      probe: "Registro Óptico Triple: «La enana roja C domina el horizonte mientras la pareja binaria brillante AB luce como dos faros gemelos sobre la cordillera.»",
      monolith: "Sello del Triple Sol: Tres frecuencias solares convergieron aquí para forjar cristales cuánticos imposibles en un sistema solitario."
    }
  };

  function mulberry(seed) {
    var a = (seed || 12345) >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function loadCareer() {
    var base = {
      credits: 250,
      xp: 0,
      upgrades: { scanner: 1, extractor: 1, weapon: 1, shield: 1 },
      masteredPlanets: {},
      codexEntries: {},
      stats: { crystalsMined: 0, probesDecoded: 0, dronesDestroyed: 0, monolithsUnlocked: 0 }
    };
    try {
      var raw = window.localStorage && window.localStorage.getItem(SAVE_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && typeof p === "object") {
          base.credits = typeof p.credits === "number" ? p.credits : 250;
          base.xp = typeof p.xp === "number" ? p.xp : 0;
          base.upgrades = Object.assign(base.upgrades, p.upgrades || {});
          base.masteredPlanets = Object.assign({}, p.masteredPlanets || {});
          base.codexEntries = Object.assign({}, p.codexEntries || {});
          base.stats = Object.assign(base.stats, p.stats || {});
        }
      }
    } catch (_) {}
    return base;
  }

  var career = loadCareer();
  function saveCareer() {
    try { if (window.localStorage) window.localStorage.setItem(SAVE_KEY, JSON.stringify(career)); } catch (_) {}
  }

  function getRank() {
    var r = RANKS[0].name;
    for (var i = 0; i < RANKS.length; i++) {
      if (career.xp >= RANKS[i].xp) r = RANKS[i].name;
    }
    return r;
  }

  function getStatsSpec() {
    var u = career.upgrades;
    return {
      sonarRange: 85 + (u.scanner - 1) * 42,
      sonarCd: Math.max(1.8, 3.3 - (u.scanner - 1) * 0.45),
      mineTime: Math.max(0.85, 1.9 - (u.extractor - 1) * 0.32),
      mineMult: 1 + (u.extractor - 1) * 0.35,
      dmg: 35 + (u.weapon - 1) * 24,
      fireCd: Math.max(0.22, 0.42 - (u.weapon - 1) * 0.06),
      maxShield: 100 + (u.shield - 1) * 40,
      shieldRegen: 2.2 + (u.shield - 1) * 1.4,
      speedMult: 1 + (u.shield - 1) * 0.12
    };
  }

  function buildPlanetLore(p, sys, gal) {
    var preset = STORY_SNIPPETS[p.id];
    if (preset) return preset;
    var sunN = (sys.stars && sys.stars.length) || 1;
    var mineral = p.gasGiant ? "Bolsa de Helio-3" : (p.noAtm ? "Basalto Estelar" : (p.habitable ? "Oricalco Biogénico" : "Cristal de Silicato"));
    var skyTxt = sunN > 1
      ? ("los " + sunN + " soles de " + sys.name + " proyectan sombras entrelazadas")
      : ("la estrella " + (sys.stars && sys.stars[0] ? sys.stars[0].spectral : sys.spectral) + " ilumina el horizonte");
    var galNote = gal.id === "milkyway" ? "en el sector de la Vía Láctea" : ("en plena galaxia " + gal.name);

    return {
      title: "Crónica de " + p.name,
      linkCiv: gal.id === "milkyway" ? "Red del Primer Horizonte" : ("Frontera de " + gal.shortName),
      probe: "Registro de Sonda (" + p.name + "): «Bajo este cielo donde " + skyTxt + ", las vetas de " + mineral + " registran pulsos artificiales idénticos a los astrolabios antiguos.»",
      monolith: "Monolito de " + p.name + " (" + gal.shortName + "): Descifrado " + galNote + ". Su resonancia confirma la expansión de los arquitectos originales más allá del Sistema Solar."
    };
  }

  /* ==================== AUDIO PROCEDURAL SINTÉTICO ==================== */
  function playTone(kind) {
    try {
      if (window.GameConfig && typeof window.GameConfig.playSfx === "function") {
        if (kind === "relic" || kind === "complete") { window.GameConfig.playSfx("relic"); return; }
        if (kind === "interact") { window.GameConfig.playSfx("interact"); return; }
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ctx = new AC(), now = ctx.currentTime;
      var o = ctx.createOscillator(), g = ctx.createGain();
      if (kind === "sonar") {
        o.type = "sine"; o.frequency.setValueAtTime(640, now); o.frequency.exponentialRampToValueAtTime(190, now + 0.55);
        g.gain.setValueAtTime(0.11, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      } else if (kind === "laser") {
        o.type = "triangle"; o.frequency.setValueAtTime(520, now); o.frequency.exponentialRampToValueAtTime(140, now + 0.14);
        g.gain.setValueAtTime(0.08, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      } else if (kind === "hit") {
        o.type = "sawtooth"; o.frequency.setValueAtTime(170, now); o.frequency.exponentialRampToValueAtTime(60, now + 0.18);
        g.gain.setValueAtTime(0.10, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      } else if (kind === "mine") {
        o.type = "sine"; o.frequency.setValueAtTime(280, now); o.frequency.linearRampToValueAtTime(620, now + 0.28);
        g.gain.setValueAtTime(0.07, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      } else {
        o.type = "sine"; o.frequency.setValueAtTime(440, now); o.frequency.exponentialRampToValueAtTime(880, now + 0.25);
        g.gain.setValueAtTime(0.09, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      }
      o.connect(g); g.connect(ctx.destination);
      o.start(now); o.stop(now + 0.62);
      setTimeout(function () { try { ctx.close(); } catch (_) {} }, 750);
    } catch (_) {}
  }

  /* ==================== ESTADO DE MISIÓN EN PLANETA ACTIVO ==================== */
  var session = {
    active: false,
    ctx: null,
    lore: null,
    shield: 100,
    maxShield: 100,
    fireCd: 0,
    sonarCd: 0,
    sonarWaveAge: 99,
    sonarWaveMesh: null,
    miningTarget: null,
    miningProg: 0,
    miningBeam: null,
    nodes: [],      // { id, kind:'crystal'|'probe'|'monolith', name, pos, mesh, ring, pillar, collected, pinged, radius }
    drones: [],     // { mesh, eye, bar, home, pos, angle, radius, hp, maxHp, cd, windup, laser, dead }
    bolts: [],      // { mesh, vel, life, enemy, dmg }
    pickups: [],    // { mesh, pos, life }
    sparks: [],     // { mesh, vel, life }
    hack: null,     // { open, stage, needle, dir, speed, targetMin, targetMax, doneCallback }
    modalOpen: false,
    elapsed: 0
  };

  /* ==================== INTERFAZ HUD (MISMO ESTILO AEROESPACIAL #UNI-ROOT) ==================== */
  var dom = {};

  function injectStyles() {
    if (document.getElementById("pg-styles")) return;
    var st = document.createElement("style");
    st.id = "pg-styles";
    st.textContent = [
      "#pg-hud{position:absolute;left:12px;bottom:14px;z-index:13;display:none;flex-direction:column;gap:6px;width:228px;max-width:calc(100vw - 24px);pointer-events:auto;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;}",
      "#pg-hud.show{display:flex;}",
      ".pg-card{background:rgba(7,12,24,0.72);backdrop-filter:blur(10px);border:1px solid rgba(148,197,255,0.22);border-radius:14px;padding:8px 10px;color:#eef4ff;box-shadow:0 10px 26px rgba(0,0,0,0.48);}",
      ".pg-head{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:7px;}",
      ".pg-rank{font-size:10px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:#5eead4;}",
      ".pg-cr{font-family:ui-monospace,Consolas,monospace;font-size:12px;font-weight:800;color:#f4c454;}",
      ".pg-toprow{display:flex;gap:10px;align-items:center;}",
      "#pg-radar{width:92px;height:92px;border-radius:50%;border:1.5px solid rgba(94,234,212,0.5);background:radial-gradient(circle,rgba(14,165,233,0.16),rgba(4,8,18,0.92));flex:none;}",
      ".pg-bars{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;}",
      ".pg-bar-lbl{display:flex;justify-content:space-between;font-size:10.5px;color:#bae6fd;}",
      ".pg-track{height:7px;background:rgba(255,255,255,0.08);border-radius:999px;overflow:hidden;border:1px solid rgba(148,197,255,0.2);}",
      ".pg-fill{height:100%;transition:width .16s ease;border-radius:999px;}",
      ".pg-fill.sh{background:linear-gradient(90deg,#0ea5e9,#5eead4);}",
      ".pg-fill.sh.low{background:linear-gradient(90deg,#ef4444,#f97316);}",
      ".pg-fill.mn{background:linear-gradient(90deg,#f4c454,#fde047);}",
      ".pg-tasks{display:none;}",
      ".pg-task{display:flex;justify-content:space-between;align-items:center;color:#cbd5e1;}",
      ".pg-task.done{color:#5eead4;text-decoration:line-through;opacity:.75;}",
      ".pg-btns{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-top:8px;}",
      ".pg-btn{border:1px solid rgba(148,197,255,0.28);background:rgba(255,255,255,0.06);color:#e6f0ff;font-size:11px;font-weight:700;padding:5px 6px;border-radius:8px;cursor:pointer;text-align:center;}",
      ".pg-btn:hover{background:rgba(56,189,248,0.2);border-color:#5eead4;}",
      ".pg-btn.gold{background:linear-gradient(135deg,#f4c454,#e59a24);color:#141820;border:none;font-weight:800;}",
      "#pg-mine-bar{position:absolute;left:50%;top:58%;transform:translate(-50%,-50%);z-index:16;width:230px;padding:8px 11px;border-radius:11px;background:rgba(6,12,26,0.92);border:1px solid #f4c454;display:none;pointer-events:none;text-align:center;}",
      "#pg-mine-bar.show{display:block;}",
      "#pg-mine-bar small{display:block;font-size:11px;font-weight:700;color:#fde68a;margin-bottom:5px;}",
      "#pg-banner{position:absolute;top:14px;left:50%;transform:translateX(-50%);z-index:17;max-width:min(540px,92vw);padding:9px 15px;border-radius:13px;background:rgba(7,14,28,0.93);border:1px solid rgba(94,234,212,0.55);color:#e0f2fe;font-size:12.5px;line-height:1.45;text-align:center;box-shadow:0 12px 34px rgba(0,0,0,0.65);opacity:0;pointer-events:none;transition:opacity .25s;}",
      "#pg-banner.show{opacity:1;}",
      "#pg-banner b{color:#f4c454;}",
      "#pg-modal-bg{position:fixed;inset:0;z-index:9680;display:none;align-items:center;justify-content:center;background:rgba(2,6,16,0.82);backdrop-filter:blur(10px);padding:16px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;}",
      "#pg-modal-bg.show{display:flex;}",
      ".pg-modal{width:min(560px,96vw);max-height:86vh;overflow-y:auto;background:linear-gradient(180deg,#0f172a,#090e1c);border:1px solid rgba(94,234,212,0.45);border-radius:18px;padding:20px 22px;color:#eef2ff;box-shadow:0 24px 70px rgba(0,0,0,0.78);}",
      ".pg-modal h2{margin:0 0 8px;font-size:20px;color:#fff;}",
      ".pg-hack-ring{position:relative;height:28px;background:rgba(255,255,255,0.07);border:1px solid rgba(148,197,255,0.3);border-radius:999px;margin:14px 0;overflow:hidden;}",
      ".pg-hack-zone{position:absolute;top:0;bottom:0;background:linear-gradient(90deg,rgba(16,185,129,0.35),rgba(244,196,84,0.72),rgba(16,185,129,0.35));border-left:2px solid #5eead4;border-right:2px solid #5eead4;}",
      ".pg-hack-needle{position:absolute;top:0;bottom:0;width:5px;background:#fff;box-shadow:0 0 10px #5eead4;transform:translateX(-50%);}",
      ".pg-upg-grid{display:grid;gap:8px;margin:12px 0;}",
      ".pg-upg{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,0.04);border:1px solid rgba(148,197,255,0.2);}",
      ".pg-upg b{font-size:13.5px;color:#f4c454;display:block;}",
      ".pg-upg small{font-size:11.5px;color:#cbd5e1;display:block;}",
      ".pg-codex-item{padding:10px 12px;border-radius:11px;background:rgba(255,255,255,0.04);border-left:3px solid #5eead4;margin-bottom:8px;}",
      ".pg-codex-item b{color:#fde68a;font-size:13px;display:block;margin-bottom:3px;}",
      ".pg-codex-item p{margin:0;font-size:12px;color:#cbd5e1;line-height:1.5;}"
    ].join("\n");
    document.head.appendChild(st);
  }

  function buildUI() {
    if (dom.hud) return;
    var root = document.getElementById("uni-root");
    var main = root ? (root.querySelector(".uni-main") || root) : document.body;

    var hud = document.createElement("aside");
    hud.id = "pg-hud";
    hud.innerHTML = [
      '<div class="pg-card">',
      '  <div class="pg-head"><span class="pg-rank" id="pg-rank">Piloto Explorador</span><span class="pg-cr" id="pg-cr">250 CR</span></div>',
      '  <div class="pg-toprow">',
      '    <canvas id="pg-radar" width="92" height="92"></canvas>',
      '    <div class="pg-bars">',
      '      <div><div class="pg-bar-lbl"><span>🛡️ Escudo</span><b id="pg-sh-txt">100%</b></div><div class="pg-track"><div class="pg-fill sh" id="pg-sh-fill" style="width:100%"></div></div></div>',
      '      <div><div class="pg-bar-lbl"><span>🎯 Planeta</span><b id="pg-prog-txt">0/4</b></div><div class="pg-track"><div class="pg-fill mn" id="pg-prog-fill" style="width:0%"></div></div></div>',
      '      <div style="font-size:10.5px;color:#94a3b8;" id="pg-drones-txt">Drones: 0</div>',
      '    </div>',
      '  </div>',
      '  <div class="pg-tasks" id="pg-tasks"></div>',
      '  <div class="pg-btns">',
      '    <button type="button" class="pg-btn" id="pg-btn-sonar">📡 Sonar [F]</button>',
      '    <button type="button" class="pg-btn" id="pg-btn-sonde">🔬 Interior [G]</button>',
      '    <button type="button" class="pg-btn" id="pg-btn-fire">⚡ Pulso [R]</button>',
      '    <button type="button" class="pg-btn gold" id="pg-btn-hangar">⚙️ Hangar</button>',
      '  </div>',
      '</div>'
    ].join("");
    main.appendChild(hud);

    var mbar = document.createElement("div");
    mbar.id = "pg-mine-bar";
    mbar.innerHTML = '<small id="pg-mine-lbl">Extrayendo…</small><div class="pg-track"><div class="pg-fill mn" id="pg-mine-fill" style="width:0%"></div></div>';
    main.appendChild(mbar);

    var banner = document.createElement("div");
    banner.id = "pg-banner";
    main.appendChild(banner);

    var mbg = document.createElement("div");
    mbg.id = "pg-modal-bg";
    mbg.innerHTML = '<div class="pg-modal" id="pg-modal-box"></div>';
    document.body.appendChild(mbg);

    dom.hud = hud;
    dom.rank = document.getElementById("pg-rank");
    dom.cr = document.getElementById("pg-cr");
    dom.radar = document.getElementById("pg-radar");
    dom.shTxt = document.getElementById("pg-sh-txt");
    dom.shFill = document.getElementById("pg-sh-fill");
    dom.progTxt = document.getElementById("pg-prog-txt");
    dom.progFill = document.getElementById("pg-prog-fill");
    dom.dronesTxt = document.getElementById("pg-drones-txt");
    dom.tasks = document.getElementById("pg-tasks");
    dom.mineBar = mbar;
    dom.mineLbl = document.getElementById("pg-mine-lbl");
    dom.mineFill = document.getElementById("pg-mine-fill");
    dom.banner = banner;
    dom.modalBg = mbg;
    dom.modalBox = document.getElementById("pg-modal-box");

    document.getElementById("pg-btn-sonar").addEventListener("click", triggerSonar);
    document.getElementById("pg-btn-sonde").addEventListener("click", launchDeepSonde);
    document.getElementById("pg-btn-fire").addEventListener("click", firePlayerBolt);
    document.getElementById("pg-btn-hangar").addEventListener("click", function () { openHangarModal("upgrades"); });
    mbg.addEventListener("click", function (e) { if (e.target === mbg) closeModal(); });
  }

  function showBanner(html, ms) {
    if (!dom.banner) return;
    dom.banner.innerHTML = html;
    dom.banner.classList.add("show");
    clearTimeout(showBanner._t);
    showBanner._t = setTimeout(function () {
      if (dom.banner) dom.banner.classList.remove("show");
    }, ms || 4600);
  }

  function closeModal() {
    session.modalOpen = false;
    session.hack = null;
    if (dom.modalBg) dom.modalBg.classList.remove("show");
  }

  function refreshHUD() {
    if (!dom.hud) return;
    var spec = getStatsSpec();
    dom.rank.textContent = getRank();
    dom.cr.textContent = Math.round(career.credits).toLocaleString("es-ES") + " CR";

    var pct = Math.max(0, Math.min(100, Math.round((session.shield / session.maxShield) * 100)));
    dom.shTxt.textContent = pct + "%";
    dom.shFill.style.width = pct + "%";
    dom.shFill.classList.toggle("low", pct < 32);

    var done = (session.deepSondeDone ? 1 : 0), total = (session.nodes.length || 4) + 1;
    var cryDone = 0, cryTot = 0, probeDone = 0, probeTot = 0, monoDone = 0, monoTot = 0;
    for (var i = 0; i < session.nodes.length; i++) {
      var n = session.nodes[i];
      if (n.collected) done++;
      if (n.kind === "crystal") { cryTot++; if (n.collected) cryDone++; }
      else if (n.kind === "probe") { probeTot++; if (n.collected) probeDone++; }
      else if (n.kind === "monolith") { monoTot++; if (n.collected) monoDone++; }
    }
    dom.progTxt.textContent = done + "/" + total;
    dom.progFill.style.width = Math.round((done / Math.max(1, total)) * 100) + "%";

    var aliveDrones = 0;
    for (var d = 0; d < session.drones.length; d++) if (!session.drones[d].dead) aliveDrones++;
    dom.dronesTxt.textContent = aliveDrones > 0
      ? ("⚠️ " + aliveDrones + (aliveDrones === 1 ? " Dron Vesper" : " Drones Vesper"))
      : "✓ Perímetro seguro";

    dom.tasks.innerHTML = [
      '<div class="pg-task' + (cryDone >= cryTot ? ' done' : '') + '"><span>⛏️ Cristales / Gas</span><b>' + cryDone + '/' + cryTot + '</b></div>',
      '<div class="pg-task' + (probeDone >= probeTot ? ' done' : '') + '"><span>📦 Sonda de Historia</span><b>' + probeDone + '/' + probeTot + '</b></div>',
      '<div class="pg-task' + (session.deepSondeDone ? ' done' : '') + '"><span>🔬 Sonda Interior [G]</span><b>' + (session.deepSondeDone ? '1/1' : '0/1') + '</b></div>',
      '<div class="pg-task' + (monoDone >= monoTot ? ' done' : '') + '"><span>🏛️ Monolito Cuántico</span><b>' + monoDone + '/' + monoTot + '</b></div>'
    ].join("");
    void spec;
  }

  /* ==================== CREACIÓN DE OBJETOS 3D EN SUPERFICIE ==================== */
  function groundPos(terrainYFn, planet, x, z, yOff) {
    var y = planet && planet.gasGiant ? (2 + (yOff || 0)) : Math.max(-0.1, terrainYFn(x, z, planet));
    return new THREE.Vector3(x, y, z);
  }

  function createCrystalNode(p, pos, idx, addTag) {
    var grp = new THREE.Group();
    grp.position.copy(pos);
    var col = p.gasGiant ? 0x38bdf8 : (p.starType === "M" ? 0xf97316 : (p.habitable ? 0x2dd4bf : 0xa78bfa));
    var mat = new THREE.MeshStandardMaterial({
      color: col, emissive: col, emissiveIntensity: 0.72, roughness: 0.18, metalness: 0.45
    });

    var enTrozo = p.id === "gliese-667-c-c" && window.GlieseTrozo;
    if (enTrozo) mat = window.GlieseTrozo.cristal(THREE);
    var enHielo = p.id === "gliese-163-d" || p.id === "sgr-a-glacies"; // mundo helado: prismas de hielo azul en lugar del naranja de las estrellas M
    if (enHielo) { col = 0x8fdcff; mat = new THREE.MeshStandardMaterial({ color: 0xbfe6f5, emissive: 0x2f8fb8, emissiveIntensity: 0.12, roughness: 0.12, metalness: 0, flatShading: true, transparent: true, opacity: 0.9 }); }

    if (p.gasGiant) {
      // Cápsula colectora flotante en nubes de gigante gaseoso
      var core = new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 0), mat);
      grp.add(core);
      var cage = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.12, 8, 24), new THREE.MeshStandardMaterial({ color: 0xf4c454, metalness: 0.8, roughness: 0.2 }));
      cage.rotation.x = Math.PI / 2;
      grp.add(cage);
    } else {
      for (var k = 0; k < 5; k++) {
        var h = 1.6 + (k % 3) * 0.85;
        var sp = new THREE.Mesh(enHielo ? new THREE.CylinderGeometry(0.08, 0.34 + (k % 2) * 0.14, 1.6, 6) : new THREE.OctahedronGeometry(0.42 + (k % 2) * 0.18, 0), mat);
        sp.scale.set(0.75, h, 0.75);
        if (enHielo) sp.scale.set(1.15, h * 0.42, 1.15);
        var ang = (k / 5) * Math.PI * 2;
        sp.position.set(Math.cos(ang) * 0.55, h * 0.45, Math.sin(ang) * 0.55);
        sp.rotation.set((k % 2 - 0.5) * 0.45, ang, (k % 3 - 1) * 0.35);
        grp.add(sp);
      }
    }

    var ring = new THREE.Mesh(
      new THREE.RingGeometry(1.7, 2.05, 28),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.15;
    grp.add(ring);

    if (enTrozo) { grp.scale.setScalar(0.62); ring.geometry = new THREE.RingGeometry(1.75, 1.98, 26, 1, 0.5, 4.1); ring.material = new THREE.MeshStandardMaterial({ color: 0x9c2c00, emissive: 0x8a2400, emissiveIntensity: 0.3, roughness: 0.6, envMapIntensity: 0.2, side: THREE.DoubleSide }); }
    session.ctx.worldRoot.add(grp);
    var labelName = p.gasGiant ? ("Bolsa Helio-3 #" + (idx + 1)) : ("Veta de Cristales #" + (idx + 1));
    var tagEl = addTag(labelName.toUpperCase() + "<small>[E] EXTRAER MINERAL</small>", "hz", grp, 3.0, null);
    if (tagEl && tagEl.style) tagEl.style.opacity = "0";

    return {
      id: "cry-" + idx, kind: "crystal", name: labelName,
      pos: pos.clone(), mesh: grp, ring: ring, pillar: null,
      collected: false, pinged: false, radius: 8.5, tagEl: tagEl || null
    };
  }

  function createProbeNode(p, pos, addTag) {
    var grp = new THREE.Group();
    grp.position.copy(pos);
    var hull = new THREE.Mesh(
      new THREE.ConeGeometry(0.95, 2.2, 5),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.3 })
    );
    hull.position.y = 1.1; hull.rotation.z = 0.25;
    grp.add(hull);

    var dish = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 0.3, 0.35, 16),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 })
    );
    dish.position.set(0.3, 2.1, 0); dish.rotation.z = -0.5;
    grp.add(dish);

    var core = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xc084fc })
    );
    core.position.set(0, 2.65, 0);
    grp.add(core);

    var ring = new THREE.Mesh(
      new THREE.RingGeometry(1.9, 2.25, 28),
      new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.16;
    grp.add(ring);

    session.ctx.worldRoot.add(grp);
    var tagEl = addTag("SONDA / CAJA NEGRA<small>[E] DESCIFRAR HISTORIA</small>", "", grp, 3.6, null);
    if (tagEl && tagEl.style) tagEl.style.opacity = "0";

    return {
      id: "probe-0", kind: "probe", name: "Sonda de Campo",
      pos: pos.clone(), mesh: grp, ring: ring, pillar: null,
      collected: false, pinged: false, radius: 9.0, tagEl: tagEl || null
    };
  }

  function createMonolithNode(p, pos, addTag) {
    var grp = new THREE.Group();
    grp.position.copy(pos);

    var base = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 4.1, 1.1, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.45 })
    );
    base.position.y = 0.55;
    grp.add(base);

    var obelisk = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 7.6, 1.8),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0xf4c454, emissiveIntensity: 0.22, metalness: 0.85, roughness: 0.18 })
    );
    obelisk.position.y = 4.5;
    grp.add(obelisk);

    var relic = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshBasicMaterial({ color: 0xf4c454 })
    );
    relic.position.y = 9.4;
    grp.add(relic);

    var ring = new THREE.Mesh(
      new THREE.RingGeometry(4.3, 4.8, 40),
      new THREE.MeshBasicMaterial({ color: 0xf4c454, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.18;
    grp.add(ring);

    var pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.9, 110, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xf4c454, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    pillar.position.y = 58;
    grp.add(pillar);

    session.ctx.worldRoot.add(grp);
    var tagEl = addTag("MONOLITO DEL HORIZONTE<small>[E] HACKEAR BÓVEDA</small>", "gold", grp, 10.6, null);

    return {
      id: "mono-0", kind: "monolith", name: "Monolito del Horizonte",
      pos: pos.clone(), mesh: grp, ring: ring, pillar: pillar, relicMesh: relic,
      collected: false, pinged: true, radius: 10.0, tagEl: tagEl || null
    };
  }

  function createVesperDrone(homePos, idx) {
    var grp = new THREE.Group();
    var body = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.15, 0),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.22 })
    );
    grp.add(body);

    var wings = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.14, 0.75),
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 0.35, metalness: 0.75, roughness: 0.25 })
    );
    grp.add(wings);

    var eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    eye.position.set(0, 0, 1.0);
    grp.add(eye);

    var ang = idx * 2.2;
    var rad = 11 + idx * 3.5;
    grp.position.set(homePos.x + Math.cos(ang) * rad, homePos.y + 4.4, homePos.z + Math.sin(ang) * rad);
    session.ctx.worldRoot.add(grp);

    return {
      mesh: grp, eye: eye, home: homePos.clone(), pos: grp.position,
      angle: ang, radius: rad, hp: 100, maxHp: 100,
      cd: 1.6 + idx * 0.7, windup: 0, dead: false
    };
  }

  /* ==================== ACCIONES DE JUEGO: SONAR, DISPARO, MINERÍA, HACKEO ==================== */
  function triggerSonar() {
    if (!session.active) return;
    if (session.sonarCd > 0) {
      showBanner("📡 Sonar recargando… (" + session.sonarCd.toFixed(1) + " s)", 1400);
      return;
    }
    var spec = getStatsSpec();
    session.sonarCd = spec.sonarCd;
    session.sonarWaveAge = 0;
    playTone("sonar");

    if (!session.sonarWaveMesh && session.ctx && session.ctx.worldRoot) {
      session.sonarWaveMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.8, 1.4, 48),
        new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      session.sonarWaveMesh.rotation.x = -Math.PI / 2;
      session.ctx.worldRoot.add(session.sonarWaveMesh);
    }
    if (session.sonarWaveMesh) {
      session.sonarWaveMesh.visible = true;
      session.sonarWaveMesh.position.set(session.ctx.surfPos.x, Math.max(0.5, session.ctx.camera.position.y - 1.2), session.ctx.surfPos.z);
    }

    var detected = 0;
    for (var i = 0; i < session.nodes.length; i++) {
      var n = session.nodes[i];
      if (n.collected) continue;
      if (session.ctx.surfPos.distanceTo(n.pos) <= spec.sonarRange) {
        n.pinged = true;
        if (n.tagEl) n.tagEl.style.opacity = "1";
        detected++;
      }
    }
    showBanner("📡 <b>Pulso de Sonar (" + Math.round(spec.sonarRange) + " m)</b>: " + detected + " señal(es) triangulada(s) en tu radar.", 2600);
  }

  function launchDeepSonde() {
    if (!session.active || !session.ctx) return;
    if (session.deepSondeFlight) {
      showBanner("🔬 Sonda de interior descendiendo por las capas…", 1600);
      return;
    }
    if (session.deepSondeDone) {
      showDeepStructureModal(false);
      return;
    }
    playTone("sonar");
    var pPos = session.ctx.surfPos;
    var pod = new THREE.Group();
    var body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.14, 1.35, 12),
      new THREE.MeshStandardMaterial({ color: 0xf4c454, emissive: 0x0ea5e9, emissiveIntensity: 0.55, metalness: 0.85, roughness: 0.2 })
    );
    pod.add(body);
    var beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 48, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending })
    );
    beam.position.y = 24;
    pod.add(beam);
    pod.position.set(pPos.x - Math.sin(session.ctx.getSurfYaw ? session.ctx.getSurfYaw() : 0) * 4.5, session.ctx.camera.position.y + 1.2, pPos.z - Math.cos(session.ctx.getSurfYaw ? session.ctx.getSurfYaw() : 0) * 4.5);
    session.ctx.worldRoot.add(pod);
    session.deepSondeFlight = { mesh: pod, prog: 0, lastStage: -1 };
  }

  function showDeepStructureModal(awardedNow) {
    if (!session.ctx) return;
    var p = session.ctx.planet;
    var layers = p.layers || [];
    session.modalOpen = true;
    var layersRows = layers.map(function (ly, idx) {
      return [
        '<div style="padding:9px 11px;border-radius:10px;background:rgba(255,255,255,0.045);border-left:4px solid ' + ly.colorHex + ';margin-bottom:7px;">',
        '  <div style="display:flex;justify-content:space-between;gap:8px;font-size:12.5px;font-weight:800;color:#fff;"><span>' + (idx + 1) + '. ' + ly.name + '</span><span style="color:#f4c454;font-family:ui-monospace,Consolas,monospace;">' + ly.tempK + ' K · ' + ly.pressure + '</span></div>',
        '  <div style="font-size:11.5px;color:#cbd5e1;margin-top:3px;">' + ly.desc + '</div>',
        '</div>'
      ].join("");
    }).join("");

    dom.modalBox.innerHTML = [
      '<div style="font-size:10.5px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#38bdf8;margin-bottom:4px;">🔬 Perfil Estructural Completo · ' + (p.classLabel || p.name) + '</div>',
      '<h2>Interior de ' + p.name + '</h2>',
      (awardedNow ? '<div style="padding:8px 11px;border-radius:9px;background:rgba(16,185,129,0.14);border:1px solid rgba(94,234,212,0.4);font-size:12px;color:#ccfbf1;margin-bottom:10px;">Sondeo completado: <b>+180 CR</b> · <b>+55 XP</b></div>' : ''),
      layersRows,
      '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:12px;">',
      '  <button type="button" class="pg-btn gold" style="padding:9px 15px;font-size:12.5px;" id="pg-view-cut3d">🔬 Ver Corte 3D en Órbita [X]</button>',
      '  <button type="button" class="pg-btn" style="padding:9px 15px;font-size:12.5px;" id="pg-sonde-ok">Continuar aquí</button>',
      '</div>'
    ].join("");
    dom.modalBg.classList.add("show");
    document.getElementById("pg-sonde-ok").addEventListener("click", closeModal);
    document.getElementById("pg-view-cut3d").addEventListener("click", function () {
      closeModal();
      if (window.GameUniverse && typeof window.GameUniverse.toggleCutaway === "function") {
        window.GameUniverse.toggleCutaway(true);
      }
    });
  }

  function spawnSparks(pos, color, count) {
    if (!session.ctx || !session.ctx.worldRoot) return;
    for (var i = 0; i < (count || 8); i++) {
      var m = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.22, 0.22),
        new THREE.MeshBasicMaterial({ color: color })
      );
      m.position.copy(pos);
      session.ctx.worldRoot.add(m);
      session.sparks.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 14, 3 + Math.random() * 9, (Math.random() - 0.5) * 14),
        life: 0.45 + Math.random() * 0.35
      });
    }
  }

  function firePlayerBolt() {
    if (!session.active || session.modalOpen) return;
    if (session.fireCd > 0) return;
    var spec = getStatsSpec();
    session.fireCd = spec.fireCd;
    playTone("laser");

    var cam = session.ctx.camera;
    var dir = new THREE.Vector3();
    cam.getWorldDirection(dir).normalize();

    var m = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    m.position.copy(cam.position).addScaledVector(dir, 1.5);
    m.position.y -= 0.22;
    session.ctx.worldRoot.add(m);

    session.bolts.push({ mesh: m, vel: dir.multiplyScalar(92), life: 1.4, enemy: false, dmg: spec.dmg });
  }

  function startMining(node) {
    if (session.miningTarget === node) return;
    session.miningTarget = node;
    session.miningProg = 0;
    playTone("mine");
    if (!session.miningBeam && session.ctx && session.ctx.worldRoot) {
      session.miningBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.14, 1, 8),
        new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })
      );
      session.ctx.worldRoot.add(session.miningBeam);
    }
    if (session.miningBeam) session.miningBeam.visible = true;
    if (dom.mineBar) dom.mineBar.classList.add("show");
  }

  function completeCrystal(node) {
    node.collected = true;
    if (node.mesh) node.mesh.visible = false;
    if (node.tagEl) node.tagEl.style.display = "none";
    spawnSparks(node.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x5eead4, 14);
    var spec = getStatsSpec();
    var cr = Math.round((160 + (session.ctx.planet.habitable ? 60 : 40)) * spec.mineMult);
    career.credits += cr;
    career.xp += 45;
    career.stats.crystalsMined++;
    session.shield = Math.min(session.maxShield, session.shield + 14);
    saveCareer();
    playTone("complete");
    showBanner("⛏️ <b>" + node.name + " extraída</b>: +" + cr + " CR · +45 XP · Escudo +14%", 3600);
    refreshHUD();
  }

  function completeProbe(node) {
    node.collected = true;
    if (node.ring) node.ring.material.color.setHex(0x10b981);
    if (node.tagEl) node.tagEl.innerHTML = "SONDA DESCIFRADA ✔<small>REGISTRO EN CÓDICE</small>";
    spawnSparks(node.pos.clone().add(new THREE.Vector3(0, 2, 0)), 0xc084fc, 12);
    var cr = 200;
    career.credits += cr;
    career.xp += 60;
    career.stats.probesDecoded++;
    saveCareer();
    playTone("interact");
    refreshHUD();

    var p = session.ctx.planet;
    session.modalOpen = true;
    dom.modalBox.innerHTML = [
      '<div style="font-size:10.5px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#c084fc;margin-bottom:5px;">📦 Transmisión Recuperada · ' + p.name + '</div>',
      '<h2>' + session.lore.title + '</h2>',
      '<p style="color:#dbeafe;font-size:13.5px;line-height:1.6;">' + session.lore.probe + '</p>',
      '<p style="color:#f4c454;font-size:12px;">Vínculo histórico: ' + session.lore.linkCiv + ' · Recompensa: +' + cr + ' CR y +60 XP</p>',
      '<div style="display:flex;justify-content:flex-end;margin-top:14px;"><button type="button" class="pg-btn gold" style="padding:9px 16px;font-size:13px;" id="pg-pr-ok">Continuar Exploración</button></div>'
    ].join("");
    dom.modalBg.classList.add("show");
    document.getElementById("pg-pr-ok").addEventListener("click", closeModal);
  }

  /* ==================== MINIJUEGO DE HACKEO CUÁNTICO DEL MONOLITO ==================== */
  function openMonolithHack(node) {
    if (node.collected) {
      openHangarModal("codex");
      return;
    }
    session.modalOpen = true;
    var stage = 1;
    session.hack = {
      node: node, stage: 1, needle: 10, dir: 1, speed: 95, tMin: 36, tMax: 64
    };
    renderHackUI(stage);
  }

  function renderHackUI() {
    var h = session.hack;
    if (!h) return;
    var p = session.ctx.planet;
    dom.modalBox.innerHTML = [
      '<div style="font-size:10.5px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#f4c454;margin-bottom:5px;">🏛️ Monolito del Horizonte · ' + p.name + '</div>',
      '<h2>Sintonización Cuántica (' + h.stage + '/3)</h2>',
      '<p style="color:#cbd5e1;font-size:13px;line-height:1.5;">Pulsa <b>[Espacio]</b> o el botón <b>Sintonizar</b> cuando el haz blanco cruce la banda dorada de resonancia.</p>',
      '<div class="pg-hack-ring">',
      '  <div class="pg-hack-zone" id="pg-hz" style="left:' + h.tMin + '%;width:' + (h.tMax - h.tMin) + '%;"></div>',
      '  <div class="pg-hack-needle" id="pg-hn" style="left:' + h.needle + '%;"></div>',
      '</div>',
      '<div id="pg-hack-msg" style="min-height:18px;font-size:12px;color:#5eead4;text-align:center;margin-bottom:10px;">Armónico ' + h.stage + ' en espera…</div>',
      '<div style="display:flex;gap:8px;justify-content:center;">',
      '  <button type="button" class="pg-btn gold" style="padding:10px 22px;font-size:13.5px;" id="pg-hack-hit">⚡ Sintonizar [Espacio]</button>',
      '  <button type="button" class="pg-btn" style="padding:10px 14px;font-size:12.5px;" id="pg-hack-cancel">Cerrar</button>',
      '</div>'
    ].join("");
    dom.modalBg.classList.add("show");
    document.getElementById("pg-hack-hit").addEventListener("click", triggerHackHit);
    document.getElementById("pg-hack-cancel").addEventListener("click", closeModal);
  }

  function triggerHackHit() {
    var h = session.hack;
    if (!h) return;
    var msgEl = document.getElementById("pg-hack-msg");
    if (h.needle >= h.tMin - 2 && h.needle <= h.tMax + 2) {
      playTone("interact");
      if (h.stage >= 3) {
        completeMonolith(h.node);
        return;
      }
      h.stage++;
      h.speed += 36;
      var w = Math.max(16, 26 - h.stage * 3);
      h.tMin = 18 + Math.round(Math.random() * (64 - w));
      h.tMax = h.tMin + w;
      renderHackUI();
    } else {
      playTone("hit");
      if (msgEl) {
        msgEl.style.color = "#f87171";
        msgEl.textContent = "Desfase armónico — ¡vuelve a intentarlo!";
      }
    }
  }

  function completeMonolith(node) {
    session.hack = null;
    node.collected = true;
    if (node.pillar) node.pillar.material.opacity = 0.28;
    if (node.relicMesh) node.relicMesh.material.color.setHex(0x5eead4);
    if (node.tagEl) node.tagEl.innerHTML = "MONOLITO SINTONIZADO ✔<small>PLANETA DOMINADO</small>";
    spawnSparks(node.pos.clone().add(new THREE.Vector3(0, 6, 0)), 0xf4c454, 18);

    var p = session.ctx.planet, sys = session.ctx.system, gal = session.ctx.galaxy;
    var firstTime = !career.masteredPlanets[p.id];
    var cr = firstTime ? 500 : 250;
    var xpGain = firstTime ? 150 : 75;
    career.credits += cr;
    career.xp += xpGain;
    if (firstTime) career.stats.monolithsUnlocked++;
    career.masteredPlanets[p.id] = { at: Date.now(), name: p.name };
    career.codexEntries[p.id] = {
      planetName: p.name, systemName: sys.name, galaxyName: gal.name,
      title: session.lore.title, story: session.lore.monolith, linkCiv: session.lore.linkCiv
    };
    saveCareer();
    playTone("relic");
    refreshHUD();

    var hasStoryScan = false;
    var scanBtn = document.getElementById("mp-scan-btn");
    if (scanBtn && !scanBtn.disabled && window.GameWorlds) {
      var st = window.GameWorlds.getState();
      var missions = window.GameWorlds.STELLAR_MISSIONS || [];
      var curM = missions[st.stepIndex];
      if (curM && curM.planet && curM.planet.toLowerCase() === p.name.toLowerCase()) hasStoryScan = true;
    }

    dom.modalBox.innerHTML = [
      '<div style="font-size:10.5px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:#5eead4;margin-bottom:5px;">✨ Bóveda del Horizonte Desbloqueada</div>',
      '<h2 style="color:#f4c454;">' + p.name + ' — ' + session.lore.title + '</h2>',
      '<p style="color:#dbeafe;font-size:13.5px;line-height:1.6;">' + session.lore.monolith + '</p>',
      '<div style="padding:10px 12px;border-radius:11px;background:rgba(16,185,129,0.12);border:1px solid rgba(94,234,212,0.4);font-size:12.5px;color:#ccfbf1;margin:10px 0;">Recompensa: <b>+' + cr + ' CR</b> · <b>+' + xpGain + ' XP</b> · Rango actual: <b>' + getRank() + '</b></div>',
      '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:12px;">',
      (hasStoryScan ? '<button type="button" class="pg-btn gold" style="padding:9px 15px;font-size:13px;" id="pg-trigger-act4">📡 Reclamar Reliquia de Elena Valdés</button>' : ''),
      '  <button type="button" class="pg-btn" style="padding:9px 15px;font-size:13px;" id="pg-open-upg">⚙️ Mejorar Nave/Traje</button>',
      '  <button type="button" class="pg-btn gold" style="padding:9px 15px;font-size:13px;" id="pg-mono-ok">Seguir Explorando</button>',
      '</div>'
    ].join("");
    dom.modalBg.classList.add("show");
    document.getElementById("pg-mono-ok").addEventListener("click", closeModal);
    document.getElementById("pg-open-upg").addEventListener("click", function () { openHangarModal("upgrades"); });
    var actBtn = document.getElementById("pg-trigger-act4");
    if (actBtn) {
      actBtn.addEventListener("click", function () {
        closeModal();
        var sb = document.getElementById("mp-scan-btn");
        if (sb && !sb.disabled) sb.click();
      });
    }
  }

  /* ==================== HANGAR DE MEJORAS Y CÓDICE ==================== */
  function openHangarModal(tab) {
    session.modalOpen = true;
    session.hack = null;
    tab = tab || "upgrades";

    var upgHtml = '<div class="pg-upg-grid">' + UPGRADE_DEFS.map(function (u) {
      var lv = career.upgrades[u.id] || 1;
      var cost = u.baseCost * lv;
      var maxed = lv >= u.max;
      return [
        '<div class="pg-upg">',
        '  <div><b>' + u.icon + ' ' + u.name + ' · Nv.' + lv + '/' + u.max + '</b><small>' + u.desc + '</small></div>',
        '  <button type="button" class="pg-btn gold" data-buy-upg="' + u.id + '" ' + (maxed || career.credits < cost ? 'disabled style="opacity:.45;cursor:not-allowed;"' : '') + ' style="padding:8px 12px;white-space:nowrap;">' + (maxed ? 'MÁX ✔' : (cost + ' CR')) + '</button>',
        '</div>'
      ].join("");
    }).join("") + '</div>';

    var entries = Object.keys(career.codexEntries).map(function (k) { return career.codexEntries[k]; });
    var codexHtml = entries.length
      ? entries.map(function (c) {
          return '<div class="pg-codex-item"><b>' + c.planetName + ' (' + c.systemName + ') — ' + c.title + '</b><p>' + c.story + '</p></div>';
        }).join("")
      : '<p style="color:#94a3b8;font-size:13px;">Aún no has descifrado ningún Monolito planetario. ¡Usa el Sonar [F] y sintoniza el Monolito dorado!</p>';

    dom.modalBox.innerHTML = [
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">',
      '  <div><div style="font-size:10.5px;font-weight:800;color:#5eead4;text-transform:uppercase;">Hangar de Horizonte-I</div><h2 style="margin:0;">' + getRank() + ' · <span style="color:#f4c454;">' + Math.round(career.credits) + ' CR</span></h2></div>',
      '  <button type="button" class="pg-btn" id="pg-h-close" style="padding:6px 11px;">✕</button>',
      '</div>',
      '<div style="display:flex;gap:6px;margin-bottom:12px;">',
      '  <button type="button" class="pg-btn ' + (tab === "upgrades" ? "gold" : "") + '" id="pg-tab-upg" style="padding:7px 14px;">⚙️ Mejoras</button>',
      '  <button type="button" class="pg-btn ' + (tab === "codex" ? "gold" : "") + '" id="pg-tab-codex" style="padding:7px 14px;">📜 Códice (' + entries.length + ')</button>',
      '</div>',
      (tab === "upgrades" ? upgHtml : codexHtml),
      '<div style="font-size:11.5px;color:#94a3b8;margin-top:8px;">Estadísticas: ' + career.stats.crystalsMined + ' cristales · ' + career.stats.probesDecoded + ' sondas · ' + career.stats.dronesDestroyed + ' drones abatidos · ' + career.stats.monolithsUnlocked + ' mundos dominados</div>'
    ].join("");
    dom.modalBg.classList.add("show");

    document.getElementById("pg-h-close").addEventListener("click", closeModal);
    document.getElementById("pg-tab-upg").addEventListener("click", function () { openHangarModal("upgrades"); });
    document.getElementById("pg-tab-codex").addEventListener("click", function () { openHangarModal("codex"); });
    dom.modalBox.querySelectorAll("[data-buy-upg]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-buy-upg");
        var def = UPGRADE_DEFS.find(function (d) { return d.id === id; });
        if (!def) return;
        var lv = career.upgrades[id] || 1;
        var cost = def.baseCost * lv;
        if (lv >= def.max || career.credits < cost) return;
        career.credits -= cost;
        career.upgrades[id] = lv + 1;
        session.maxShield = getStatsSpec().maxShield;
        session.shield = session.maxShield;
        saveCareer();
        playTone("relic");
        refreshHUD();
        openHangarModal("upgrades");
      });
    });
  }

  /* ==================== RADAR CUÁNTICO 2D ==================== */
  function drawRadar() {
    if (!dom.radar || !session.ctx) return;
    var ctx = dom.radar.getContext("2d");
    var w = 92, h = 92, cx = 46, cy = 46, rMax = 41;
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(94,234,212,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, 16, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 32, 0, Math.PI * 2); ctx.stroke();

    if (session.sonarWaveAge < 1.3) {
      ctx.strokeStyle = "rgba(94,234,212," + (1 - session.sonarWaveAge / 1.3).toFixed(2) + ")";
      ctx.beginPath(); ctx.arc(cx, cy, (session.sonarWaveAge / 1.3) * rMax, 0, Math.PI * 2); ctx.stroke();
    }

    var pPos = session.ctx.surfPos;
    var yaw = window.GameUniverse ? 0 : 0; // Rotación directa sobre mapa XZ relativo al jugador
    if (session.ctx.getSurfYaw) yaw = session.ctx.getSurfYaw();
    var cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    var scale = rMax / 115;

    function toRadar(wx, wz) {
      var dx = wx - pPos.x, dz = wz - pPos.z;
      var rx = dx * cosY - dz * sinY;
      var rz = dx * sinY + dz * cosY;
      var sx = cx + rx * scale, sy = cy + rz * scale;
      var d = Math.hypot(sx - cx, sy - cy);
      if (d > rMax) { sx = cx + ((sx - cx) / d) * rMax; sy = cy + ((sy - cy) / d) * rMax; }
      return [sx, sy];
    }

    // Nave Horizonte-I en origen (0,0)
    var sp = toRadar(0, 0);
    ctx.fillStyle = "#f4c454";
    ctx.fillRect(sp[0] - 2.5, sp[1] - 2.5, 5, 5);

    // Anomalías
    for (var i = 0; i < session.nodes.length; i++) {
      var n = session.nodes[i];
      if (n.collected) continue;
      if (!n.pinged && pPos.distanceTo(n.pos) > 36) continue;
      var np = toRadar(n.pos.x, n.pos.z);
      ctx.fillStyle = n.kind === "monolith" ? "#fde047" : (n.kind === "probe" ? "#c084fc" : "#2dd4bf");
      ctx.beginPath(); ctx.arc(np[0], np[1], n.kind === "monolith" ? 4 : 3, 0, Math.PI * 2); ctx.fill();
    }

    // Drones hostiles
    for (var d = 0; d < session.drones.length; d++) {
      var dr = session.drones[d];
      if (dr.dead) continue;
      var dp = toRadar(dr.pos.x, dr.pos.z);
      ctx.fillStyle = "#ef4444";
      ctx.beginPath(); ctx.arc(dp[0], dp[1], 3, 0, Math.PI * 2); ctx.fill();
    }

    // Cono frontal del jugador en el centro
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(cx, cy - 5); ctx.lineTo(cx - 3.5, cy + 3); ctx.lineTo(cx + 3.5, cy + 3);
    ctx.closePath(); ctx.fill();
  }

  /* ==================== CICLO PRINCIPAL (INIT, UPDATE, CLEANUP) ==================== */
  function initPlanet(ctx) {
    injectStyles();
    buildUI();
    cleanup();

    session.ctx = ctx;
    session.active = true;
    session.lore = buildPlanetLore(ctx.planet, ctx.system, ctx.galaxy);
    var spec = getStatsSpec();
    session.maxShield = spec.maxShield;
    session.shield = spec.maxShield;

    var rnd = mulberry(ctx.planet.seed ^ 0x455645);
    var used = [new THREE.Vector2(0, 16), new THREE.Vector2(0, 0)];
    // en Gliese 163 d el origen es agua: los objetivos se reparten alrededor de la base
    var centro = (ctx.planet.id === "gliese-163-d" || ctx.planet.id === "sgr-a-glacies") && window.Gliese163D ? window.Gliese163D.NAVE : { x: 0, z: 0 };
    function pickSpot(minR, maxR) {
      for (var tries = 0; tries < 40; tries++) {
        var ang = rnd() * Math.PI * 2;
        var dist = minR + rnd() * (maxR - minR);
        var x = centro.x + Math.cos(ang) * dist, z = centro.z + Math.sin(ang) * dist;
        var ok = true;
        for (var j = 0; j < used.length; j++) {
          if (Math.hypot(x - used[j].x, z - used[j].y) < 22) { ok = false; break; }
        }
        if (ok && ctx.libre && !ctx.libre(x, z)) ok = false;
        if (ok) { used.push(new THREE.Vector2(x, z)); return groundPos(ctx.terrainY, ctx.planet, x, z, 2); }
      }
      return groundPos(ctx.terrainY, ctx.planet, centro.x + minR, centro.z, 2);
    }

    // 2 vetas / bolsas de gas + 1 sonda + 1 Monolito del Horizonte
    var fijo = ctx.planet.id === "gliese-667-c-c" && ctx.libre && window.GlieseTrozo ? window.GlieseTrozo.CRISTAL : null;
    session.nodes.push(createCrystalNode(ctx.planet, fijo ? groundPos(ctx.terrainY, ctx.planet, fijo.x, fijo.z, 0) : pickSpot(28, 58), 0, ctx.addTag));
    session.nodes.push(createCrystalNode(ctx.planet, pickSpot(48, 86), 1, ctx.addTag));
    session.nodes.push(createProbeNode(ctx.planet, pickSpot(34, 68), ctx.addTag));

    var monoPos = pickSpot(64, 94);
    var mono = createMonolithNode(ctx.planet, monoPos, ctx.addTag);
    session.nodes.push(mono);

    // Drones Centinela de Vesper según nivel del sistema (Tierra segura)
    var droneCount = ctx.planet.id === "sol-earth" ? 0 : (ctx.galaxy.id !== "milkyway" || (ctx.system.stars && ctx.system.stars.length > 1) ? 2 : 1);
    for (var di = 0; di < droneCount; di++) {
      session.drones.push(createVesperDrone(monoPos, di));
    }

    dom.hud.classList.add("show");
    refreshHUD();
    drawRadar();

    var isMastered = !!career.masteredPlanets[ctx.planet.id];
    showBanner(
      isMastered
        ? ("✨ <b>" + ctx.planet.name + "</b> ya cartografiado. Extrae nuevos cristales o pulsa <b>[F]</b> para escanear.")
        : ("🛰️ <b>Expedición en " + ctx.planet.name + "</b>: pulsa <b>[F]</b> (Sonar), mina cristales <b>[E]</b>, abate drones <b>[R / Clic]</b> y sintoniza el <b>Monolito dorado</b>."),
      5500
    );
  }

  function update(dt, uniState) {
    if (!session.active || !session.ctx) return null;
    session.elapsed += dt;
    if (session.fireCd > 0) session.fireCd = Math.max(0, session.fireCd - dt);
    if (session.sonarCd > 0) session.sonarCd = Math.max(0, session.sonarCd - dt);
    if (session.sonarWaveAge < 1.5) {
      session.sonarWaveAge += dt;
      if (session.sonarWaveMesh) {
        var r = 1 + (session.sonarWaveAge / 1.5) * getStatsSpec().sonarRange;
        session.sonarWaveMesh.scale.setScalar(r);
        session.sonarWaveMesh.material.opacity = Math.max(0, (1 - session.sonarWaveAge / 1.5) * 0.75);
        if (session.sonarWaveAge >= 1.5) session.sonarWaveMesh.visible = false;
      }
    }

    // Regeneración pasiva del escudo
    if (session.shield < session.maxShield) {
      session.shield = Math.min(session.maxShield, session.shield + getStatsSpec().shieldRegen * dt);
    }

    // Descenso en vivo de la Sonda de Interior Profundo a través de las 4 capas
    if (session.deepSondeFlight) {
      var sf = session.deepSondeFlight;
      sf.prog += dt / 2.8;
      sf.mesh.position.y -= dt * 8.5;
      sf.mesh.rotation.y += dt * 5.0;
      var lArr = session.ctx.planet.layers || [];
      var stIdx = Math.min(3, Math.floor(sf.prog * 4));
      if (stIdx !== sf.lastStage && lArr[stIdx]) {
        sf.lastStage = stIdx;
        showBanner("🔬 <b>Sonda en Capa " + (stIdx + 1) + "/4</b>: " + lArr[stIdx].name + " (" + lArr[stIdx].tempK + " K · " + lArr[stIdx].pressure + ")", 2000);
      }
      if (sf.prog >= 1) {
        if (sf.mesh.parent) sf.mesh.parent.remove(sf.mesh);
        session.deepSondeFlight = null;
        session.deepSondeDone = true;
        career.credits += 180;
        career.xp += 55;
        career.stats.probesDecoded++;
        saveCareer();
        playTone("relic");
        refreshHUD();
        showDeepStructureModal(true);
      }
    }

    // Hackeo en curso: animar aguja
    if (session.hack) {
      var hk = session.hack;
      hk.needle += hk.dir * hk.speed * dt;
      if (hk.needle >= 96) { hk.needle = 96; hk.dir = -1; }
      if (hk.needle <= 4) { hk.needle = 4; hk.dir = 1; }
      var ne = document.getElementById("pg-hn");
      if (ne) ne.style.left = hk.needle + "%";
    }

    // Animar nodos + detectar cercanía
    var pPos = session.ctx.surfPos;
    var bestNode = null, bestDist = 999;
    for (var i = 0; i < session.nodes.length; i++) {
      var n = session.nodes[i];
      if (n.ring) n.ring.rotation.z += dt * 0.6;
      if (n.relicMesh) n.relicMesh.rotation.y += dt * 1.4;
      if (n.collected && n.kind !== "monolith") continue;
      var d = pPos.distanceTo(n.pos);
      if (d < 34 && !n.pinged) {
        n.pinged = true;
        if (n.tagEl) n.tagEl.style.opacity = "1";
      }
      if (d < n.radius && d < bestDist) {
        bestDist = d; bestNode = n;
      }
    }

    // Minería en progreso
    if (session.miningTarget) {
      var mt = session.miningTarget;
      if (mt.collected || pPos.distanceTo(mt.pos) > mt.radius + 1.5) {
        session.miningTarget = null;
        if (session.miningBeam) session.miningBeam.visible = false;
        if (dom.mineBar) dom.mineBar.classList.remove("show");
      } else {
        var mTime = getStatsSpec().mineTime;
        session.miningProg += dt / mTime;
        if (dom.mineLbl) dom.mineLbl.textContent = "Extrayendo " + mt.name + " (" + Math.min(100, Math.round(session.miningProg * 100)) + "%)";
        if (dom.mineFill) dom.mineFill.style.width = Math.min(100, session.miningProg * 100) + "%";
        if (session.miningBeam) {
          var start = session.ctx.camera.position.clone().add(new THREE.Vector3(0, -0.5, 0));
          var target = mt.pos.clone().add(new THREE.Vector3(0, 1.0, 0));
          session.miningBeam.position.copy(start).lerp(target, 0.5);
          session.miningBeam.scale.set(1, start.distanceTo(target), 1);
          session.miningBeam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), target.clone().sub(start).normalize());
        }
        if (session.miningProg >= 1) {
          session.miningTarget = null;
          if (session.miningBeam) session.miningBeam.visible = false;
          if (dom.mineBar) dom.mineBar.classList.remove("show");
          completeCrystal(mt);
        }
      }
    }

    // Drones de Vesper
    for (var di = 0; di < session.drones.length; di++) {
      var dr = session.drones[di];
      if (dr.dead) continue;
      dr.angle += dt * 0.72;
      dr.pos.set(
        dr.home.x + Math.cos(dr.angle) * dr.radius,
        dr.home.y + 4.2 + Math.sin(session.elapsed * 2 + di) * 0.85,
        dr.home.z + Math.sin(dr.angle) * dr.radius
      );
      dr.mesh.lookAt(session.ctx.camera.position);

      var distToP = dr.pos.distanceTo(session.ctx.camera.position);
      if (distToP < 42) {
        dr.eye.material.color.setHex(0xff2222);
        dr.cd -= dt;
        if (dr.cd <= 0) {
          dr.cd = 2.15;
          var dirB = session.ctx.camera.position.clone().sub(dr.pos).normalize();
          var eBolt = new THREE.Mesh(
            new THREE.SphereGeometry(0.32, 8, 6),
            new THREE.MeshBasicMaterial({ color: 0xef4444 })
          );
          eBolt.position.copy(dr.pos);
          session.ctx.worldRoot.add(eBolt);
          session.bolts.push({ mesh: eBolt, vel: dirB.multiplyScalar(38), life: 2.0, enemy: true, dmg: 14 });
        }
      } else {
        dr.eye.material.color.setHex(0xf97316);
      }
    }

    // Proyectiles
    for (var bi = session.bolts.length - 1; bi >= 0; bi--) {
      var b = session.bolts[bi];
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      var remove = b.life <= 0;
      if (!remove && !b.enemy) {
        for (var dj = 0; dj < session.drones.length; dj++) {
          var targetDr = session.drones[dj];
          if (targetDr.dead) continue;
          if (b.mesh.position.distanceTo(targetDr.pos) < 2.2) {
            targetDr.hp -= b.dmg;
            spawnSparks(b.mesh.position, 0x38bdf8, 6);
            playTone("hit");
            remove = true;
            if (targetDr.hp <= 0) {
              targetDr.dead = true;
              targetDr.mesh.visible = false;
              spawnSparks(targetDr.pos, 0xef4444, 16);
              career.credits += 220;
              career.xp += 70;
              career.stats.dronesDestroyed++;
              session.shield = Math.min(session.maxShield, session.shield + 22);
              saveCareer();
              showBanner("💥 <b>Dron Centinela de Vesper destruido</b>: +220 CR · +70 XP · Escudo +22%", 3200);
            }
            break;
          }
        }
      } else if (!remove && b.enemy) {
        if (b.mesh.position.distanceTo(session.ctx.camera.position) < 2.1) {
          session.shield = Math.max(0, session.shield - b.dmg);
          spawnSparks(session.ctx.camera.position, 0xef4444, 5);
          playTone("hit");
          remove = true;
          if (session.shield <= 0) {
            session.shield = session.maxShield;
            pPos.set(0, pPos.y, 16);
            showBanner("🛡️ <b>Escudo crítico</b>: Teletransportado a la zona segura de «Horizonte-I». ¡Escudos recargados!", 4000);
          }
        }
      }
      if (remove) {
        if (b.mesh.parent) b.mesh.parent.remove(b.mesh);
        if (b.mesh.geometry) b.mesh.geometry.dispose();
        if (b.mesh.material) b.mesh.material.dispose();
        session.bolts.splice(bi, 1);
      }
    }

    // Chispas
    for (var si = session.sparks.length - 1; si >= 0; si--) {
      var sp = session.sparks[si];
      sp.life -= dt;
      sp.vel.y -= 18 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.scale.setScalar(Math.max(0.05, sp.life * 2));
      if (sp.life <= 0) {
        if (sp.mesh.parent) sp.mesh.parent.remove(sp.mesh);
        if (sp.mesh.geometry) sp.mesh.geometry.dispose();
        if (sp.mesh.material) sp.mesh.material.dispose();
        session.sparks.splice(si, 1);
      }
    }

    refreshHUD();
    drawRadar();

    if (bestNode) {
      if (bestNode.kind === "crystal" && !bestNode.collected) {
        return {
          type: "gameplay",
          text: "Extraer " + bestNode.name + " (mantener [E] o pulsar)",
          btn: "⛏️ Extraer",
          run: function () { startMining(bestNode); }
        };
      }
      if (bestNode.kind === "probe" && !bestNode.collected) {
        return {
          type: "gameplay",
          text: "Descifrar registro de Sonda de Historia",
          btn: "📦 Descifrar",
          run: function () { completeProbe(bestNode); }
        };
      }
      if (bestNode.kind === "monolith") {
        return {
          type: "gameplay",
          text: bestNode.collected ? "Revisar Códice del Monolito" : "Hackear Bóveda del Monolito del Horizonte",
          btn: bestNode.collected ? "📜 Códice" : "🏛️ Hackear",
          run: function () { openMonolithHack(bestNode); }
        };
      }
    }
    void uniState;
    return null;
  }

  function cleanup() {
    session.active = false;
    session.miningTarget = null;
    session.miningProg = 0;
    session.deepSondeFlight = null;
    session.deepSondeDone = false;
    session.sonarWaveMesh = null;
    session.miningBeam = null;
    session.nodes = [];
    session.drones = [];
    session.bolts = [];
    session.pickups = [];
    session.sparks = [];
    closeModal();
    if (dom.hud) dom.hud.classList.remove("show");
    if (dom.mineBar) dom.mineBar.classList.remove("show");
    if (dom.banner) dom.banner.classList.remove("show");
  }

  window.PlanetGameplay = {
    initPlanet: initPlanet,
    update: update,
    cleanup: cleanup,
    triggerSonar: triggerSonar,
    launchDeepSonde: launchDeepSonde,
    onPrimaryAction: firePlayerBolt,
    openHangar: openHangarModal,
    isModalOpen: function () { return !!session.modalOpen; },
    handleKeyDown: function (k) {
      if (session.modalOpen) {
        if (k === "escape") { closeModal(); return true; }
        if (k === " " && session.hack) { triggerHackHit(); return true; }
        return false;
      }
      if (!session.active) return false;
      if (k === "f") { triggerSonar(); return true; }
      if (k === "g") { launchDeepSonde(); return true; }
      if (k === "r") { firePlayerBolt(); return true; }
      return false;
    },
    getSpeedMult: function () { return getStatsSpec().speedMult; },
    getCareer: function () { return JSON.parse(JSON.stringify(career)); },
    getRadarEntities: function () {
      var pp = session.ctx && session.ctx.surfPos;
      // Mismo criterio que drawRadar: no revelar anomalías antes del sonar
      var visibles = (session.nodes || []).filter(function (n) {
        return !n.collected && (n.pinged || (pp && pp.distanceTo(n.pos) <= 36));
      });
      return { nodes: visibles, drones: session.drones || [] };
    }
  };
})();
