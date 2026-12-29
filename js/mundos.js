/* ===== MUNDOS: Campaña Espacial Unificada (Acto IV: 45 Mundos Habitables · Acto V: Zeta Reticuli y Galaxias) sobre window.GameUniverse ===== */
(function () {
  "use strict";

  var API = window.GameAPI;
  var UNI = window.GameUniverse;
  if (!API || !UNI) {
    console.warn("[mundos] Faltan window.GameAPI o window.GameUniverse.");
    return;
  }

  var SAVE_KEY = "mundos_habitables_story_v1";

  var STELLAR_MISSIONS = [
    {
      id: "proxima", index: 0, planet: "Próxima Centauri b", systemId: "proxima-centauri",
      star: "Próxima Centauri (4,24 años luz · Enana Roja M)",
      title: "El Umbral Carmesí", earthLink: "Antiguo Egipto · Piramidión de Electro",
      relicName: "Baliza del Terminador Carmesí", relicIcon: "🔴",
      objective: "Vuela a Próxima Centauri b, aterriza en su superficie y escanea la baliza en la zona crepuscular.",
      actionLabel: "📡 Descifrar Baliza Carmesí",
      introLines: [
        "Elena Valdés: «Las coordenadas del Piramidión de Electro apuntan al sistema más cercano al Sol: Próxima Centauri b, a 4,24 años luz.»",
        "Pilota «Horizonte-I» hasta Próxima Centauri b, aterriza en su superficie (pulsa E cerca del planeta o el botón 🥾 Aterrizar) y activa el escáner estelar."
      ],
      completeLines: [
        "¡Señal descifrada bajo el sol rojo! Recuperas la Baliza del Terminador Carmesí.",
        "Registro antiguo (Imhotep): «Aquel que mida la sombra de Guiza hallará la primera puerta roja. Sigue la corona de los siete mundos hermanos.»",
        "Elena Valdés: «¡Siete mundos hermanos! Es el sistema TRAPPIST-1. Detecto una sonda de Vesper rumbo hacia allá. ¡Saltemos en hiperespacio!»"
      ]
    },
    {
      id: "trappist", index: 1, planet: "TRAPPIST-1 e", systemId: "trappist-1",
      star: "TRAPPIST-1 (39,46 años luz · Sistema de 7 planetas)",
      title: "La Corona de los Siete Mundos", earthLink: "Machu Picchu · Quipu Estelar",
      relicName: "Prisma de los Siete Mundos", relicIcon: "💎",
      objective: "Salta a TRAPPIST-1, aterriza en TRAPPIST-1 e y recupera el Prisma de los Siete Mundos.",
      actionLabel: "📡 Activar Prisma de TRAPPIST-1",
      introLines: [
        "Elena Valdés: «Los siete nudos del Quipu Estelar de Machu Picchu representaban los siete mundos de TRAPPIST-1.»",
        "Aterriza en TRAPPIST-1 e (en el corazón de la zona habitable) para activar el Prisma."
      ],
      completeLines: [
        "¡Resonancia completada! El Prisma proyecta los seis mundos hermanos sobre el cielo de TRAPPIST-1 e.",
        "Transmisión de Vesper: «Admirable, Elena… pero tus reliquias acaban de abrirme la ruta hacia el Gran Océano de las Estrellas: K2-18 b.»",
        "Elena Valdés: «K2-18 b… un mundo hicéano oceánico, el espejo cósmico de La Atlántida. ¡Rumbo a K2-18 b!»"
      ]
    },
    {
      id: "k218b", index: 2, planet: "K2-18 b", systemId: "k2-18",
      star: "K2-18 (124 años luz · Mundo Hicéano)",
      title: "El Espejo de la Atlántida", earthLink: "La Atlántida · Astrolabio de Oricalco",
      relicName: "Núcleo Hicéano de Oricalco", relicIcon: "🌊",
      objective: "Vuela al mundo oceánico K2-18 b, aterriza en su superficie y sincroniza el Núcleo Hicéano.",
      actionLabel: "📡 Sincronizar Núcleo Hicéano",
      introLines: [
        "Elena Valdés: «El Astrolabio de Oricalco vibra al máximo. K2-18 b es un mundo hicéano cubierto por un océano global, el reflejo estelar de La Atlántida.»",
        "Aterriza en K2-18 b para sincronizar el Núcleo Hicéano y revelar el Destino Final."
      ],
      completeLines: [
        "¡Núcleo Hicéano sincronizado! Las 3 Reliquias Cósmicas se enlazan con las 3 Reliquias de la Tierra.",
        "Registro antiguo (Clito): «Nuestra memoria descansará donde la estrella dorada nunca abrasa: el Segundo Horizonte.»",
        "Elena Valdés: «Las coordenadas finales apuntan a Kepler-442 b, a 1.206 años luz. Allí nos espera Vesper.»"
      ]
    },
    {
      id: "kepler442b", index: 3, planet: "Kepler-442 b", systemId: "kepler-442",
      star: "Kepler-442 (1.206 años luz · Enana Naranja K)",
      title: "El Segundo Horizonte (Clímax)", earthLink: "Unión de las 11 Civilizaciones de la Tierra",
      relicName: "Sello del Segundo Horizonte", relicIcon: "✨",
      objective: "Vuela a Kepler-442 b, aterriza en su superficie dorada y decide el destino del Puente Estelar frente a Vesper.",
      actionLabel: "⚡ Confrontación Final · Decidir",
      introLines: [
        "Elena Valdés: «Kepler-442 b… bajo esta estrella naranja la luz es un atardecer eterno. Aterriza para enfrentar a Vesper.»"
      ],
      isClimax: true
    }
  ];

  var DEFAULT_STATE = {
    introSeen: false,
    stepIndex: 0,
    completedMissions: {},
    cosmicRelics: {},
    visitedPlanets: {},
    landedPlanets: {},
    visitedGalaxies: { milkyway: true },
    endingChoice: null,
    zetaExplored: false,
    zetaArchiveScanned: false
  };

  function cloneDefault() { return JSON.parse(JSON.stringify(DEFAULT_STATE)); }
  function loadState() {
    var base = cloneDefault();
    try {
      var raw = window.localStorage && window.localStorage.getItem(SAVE_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && typeof p === "object") {
          base.introSeen = !!p.introSeen;
          base.stepIndex = typeof p.stepIndex === "number" ? p.stepIndex : 0;
          base.completedMissions = Object.assign({}, p.completedMissions || {});
          base.cosmicRelics = Object.assign({}, p.cosmicRelics || {});
          base.visitedPlanets = Object.assign({}, p.visitedPlanets || {});
          base.landedPlanets = Object.assign({}, p.landedPlanets || {});
          base.visitedGalaxies = Object.assign({ milkyway: true }, p.visitedGalaxies || {});
          base.endingChoice = p.endingChoice || null;
          base.zetaExplored = !!p.zetaExplored;
          base.zetaArchiveScanned = !!p.zetaArchiveScanned;
        }
      }
    } catch (_) {}
    return base;
  }

  var state = loadState();
  function saveState() {
    try { if (window.localStorage) window.localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (_) {}
  }

  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(); }
  function countMap(o) { var n = 0; for (var k in o) { if (o[k]) n++; } return n; }
  function getActiveMission() { return state.stepIndex < STELLAR_MISSIONS.length ? STELLAR_MISSIONS[state.stepIndex] : null; }
  function playSfx(name) { try { if (window.GameConfig && window.GameConfig.playSfx) window.GameConfig.playSfx(name); } catch (_) {} }

  /* ==================== ESTILOS Y UI DE CAMPAÑA SOBRE GAMEUNIVERSE ==================== */
  var dom = {};
  function injectStyles() {
    if (document.getElementById("mundos-story-styles")) return;
    var st = document.createElement("style");
    st.id = "mundos-story-styles";
    st.textContent = [
      ".mp-strip{display:flex;align-items:center;gap:7px;flex-wrap:wrap;background:rgba(255,255,255,0.045);border:1px solid rgba(148,197,255,0.22);border-radius:10px;padding:4px 9px;}",
      ".mp-badge{font-size:9.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;padding:2px 7px;border-radius:999px;background:linear-gradient(135deg,#f4c454,#e59a24);color:#141820;white-space:nowrap;}",
      ".mp-txt{font-size:11.5px;color:#dbeafe;max-width:290px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
      ".mp-txt b{color:#5eead4;}",
      ".mp-scan{border:none;border-radius:8px;padding:5px 10px;font-size:11.5px;font-weight:800;cursor:pointer;background:linear-gradient(135deg,#10b981,#14b8a6);color:#04201a;box-shadow:0 0 14px rgba(20,184,166,0.5);}",
      ".mp-scan:disabled{opacity:.4;cursor:not-allowed;background:rgba(255,255,255,0.1);color:#94a3b8;box-shadow:none;}",
      "#mp-modal-bg{position:fixed;inset:0;z-index:9650;display:none;align-items:center;justify-content:center;background:rgba(3,6,14,0.82);backdrop-filter:blur(10px);padding:16px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;}",
      "#mp-modal-bg.show{display:flex;}",
      ".mp-modal{width:min(620px,96vw);max-height:88vh;overflow-y:auto;background:linear-gradient(180deg,#0f172a,#090e1c);border:1px solid rgba(244,196,84,0.45);border-radius:20px;padding:22px 24px;color:#eef2ff;box-shadow:0 24px 70px rgba(0,0,0,0.75);}",
      ".mp-modal-kicker{font-size:10.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#5eead4;margin-bottom:5px;}",
      ".mp-modal h2{margin:0 0 10px;font-size:21px;color:#fff;}",
      ".mp-modal p{margin:0 0 11px;font-size:13.5px;line-height:1.6;color:#cfd9ec;}",
      ".mp-choice-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0;}",
      ".mp-choice-card{text-align:left;padding:13px;border-radius:14px;border:1px solid rgba(148,197,255,0.3);background:rgba(255,255,255,0.04);color:#eef2ff;cursor:pointer;}",
      ".mp-choice-card:hover{border-color:#f4c454;background:rgba(244,196,84,0.12);}",
      ".mp-choice-card b{display:block;font-size:13.5px;color:#f4c454;margin-bottom:4px;}",
      ".mp-choice-card span{font-size:12px;color:#b8c7e0;display:block;line-height:1.45;}",
      ".mp-modal-foot{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:14px;}",
      ".mp-btn-gold{border:none;border-radius:10px;padding:9px 16px;font-size:13px;font-weight:800;cursor:pointer;background:linear-gradient(135deg,#f4c454,#e59a24);color:#141820;}",
      ".mp-btn-sec{border:1px solid rgba(148,197,255,0.3);border-radius:10px;padding:9px 14px;font-size:13px;font-weight:700;cursor:pointer;background:rgba(255,255,255,0.07);color:#e6f0ff;}",
      "#mp-toast{position:fixed;top:62px;right:16px;z-index:9700;padding:9px 15px;border-radius:12px;background:rgba(10,18,34,0.95);border:1px solid rgba(94,234,212,0.55);color:#f1f5f9;font-size:12px;font-weight:700;opacity:0;transform:translateY(-8px);pointer-events:none;transition:all .25s;}",
      "#mp-toast.show{opacity:1;transform:translateY(0);}",
      ".gm3d-pill.cosmos-pill{border-color:rgba(167,139,250,0.55);background:linear-gradient(135deg,rgba(99,102,241,0.28),rgba(14,165,233,0.25));color:#e9d5ff;}",
      ".gm3d-pill.cosmos-pill:hover{background:linear-gradient(135deg,#6366f1,#0ea5e9);color:#fff;}"
    ].join("\n");
    document.head.appendChild(st);
  }

  function showToast(msg) {
    if (!dom.toast) return;
    dom.toast.textContent = msg;
    dom.toast.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(function () { dom.toast.classList.remove("show"); }, 3400);
  }

  function showModalHtml(html) {
    dom.modalBox.innerHTML = html;
    dom.modalBg.classList.add("show");
  }
  function closeModal() {
    if (dom.modalBg) dom.modalBg.classList.remove("show");
  }

  function buildUI() {
    var slot = UNI.getStorySlot();
    if (slot) {
      slot.innerHTML = [
        '<div class="mp-strip">',
        '  <span class="mp-badge" id="mp-badge">ACTO IV</span>',
        '  <span class="mp-txt" id="mp-txt">Cargando misión…</span>',
        '  <button type="button" class="uni-btn" id="mp-warp-obj" style="padding:4px 9px;">⚡ Ir</button>',
        '  <button type="button" class="mp-scan" id="mp-scan-btn" disabled>📡 Aterriza</button>',
        '  <button type="button" class="uni-btn" id="mp-brief-btn" style="padding:4px 8px;">📜</button>',
        '</div>'
      ].join("");
      dom.badge = document.getElementById("mp-badge");
      dom.txt = document.getElementById("mp-txt");
      dom.warpObj = document.getElementById("mp-warp-obj");
      dom.scanBtn = document.getElementById("mp-scan-btn");
      dom.briefBtn = document.getElementById("mp-brief-btn");

      dom.warpObj.addEventListener("click", function () {
        var st = UNI.getCurrentState();
        if (st.systemId === "zeta-reticuli" && !state.zetaArchiveScanned) {
          showZetaArchiveModal(); return;
        }
        var m = getActiveMission();
        if (m) UNI.jumpToPlanet(m.planet, "orbit");
        else UNI.jumpToSystem("zeta-reticuli");
      });
      dom.scanBtn.addEventListener("click", handleScanObjective);
      dom.briefBtn.addEventListener("click", function () {
        var m = getActiveMission();
        if (m) showMissionIntro(m); else showCosmicEndingModal();
      });
    }

    var mbg = document.createElement("div");
    mbg.id = "mp-modal-bg";
    mbg.innerHTML = '<div class="mp-modal" id="mp-modal-box"></div>';
    document.body.appendChild(mbg);
    dom.modalBg = mbg;
    dom.modalBox = document.getElementById("mp-modal-box");
    mbg.addEventListener("click", function (e) { if (e.target === mbg) closeModal(); });

    var toast = document.createElement("div");
    toast.id = "mp-toast";
    document.body.appendChild(toast);
    dom.toast = toast;

    // Botones de entrada desde el Globo y la Ciudad en la Tierra
    var switcher = document.querySelector(".gm3d-switcher");
    if (switcher && !document.getElementById("mp-globe-launch")) {
      var btn = document.createElement("button");
      btn.id = "mp-globe-launch"; btn.type = "button"; btn.className = "gm3d-pill cosmos-pill";
      btn.textContent = "🌌 Universo 3D";
      btn.title = "Explorar el Universo 3D Unificado: 6 Galaxias, 51 Sistemas Solares y 45 Mundos Habitables";
      btn.addEventListener("click", function () { playSfx("click"); openPortal(); });
      var keyBtn = document.getElementById("gm3d-key-btn");
      if (keyBtn) switcher.insertBefore(btn, keyBtn); else switcher.appendChild(btn);
    }
    var cityBar = document.querySelector(".game-toolbar");
    if (cityBar && !document.getElementById("mp-city-launch")) {
      var cBtn = document.createElement("button");
      cBtn.id = "mp-city-launch"; cBtn.type = "button"; cBtn.className = "g-btn";
      cBtn.textContent = "🌌 Universo 3D";
      cBtn.title = "Abrir el Universo 3D Unificado";
      cBtn.addEventListener("click", function () { playSfx("click"); openPortal(); });
      cityBar.appendChild(cBtn);
    }

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && dom.modalBg && dom.modalBg.classList.contains("show")) {
        e.stopImmediatePropagation();
        closeModal();
      }
    }, true);
  }

  function updateMissionBar() {
    if (!dom.txt) return;
    var cur = UNI.getCurrentState();
    var m = getActiveMission();

    if (cur.systemId === "zeta-reticuli" || cur.scale === "localgroup") {
      dom.badge.textContent = state.zetaArchiveScanned ? "ACTO V ✔" : "ACTO V · ZETA";
      dom.txt.innerHTML = state.zetaArchiveScanned
        ? "<b>Archivo Galáctico registrado.</b> Explora las 6 galaxias."
        : "<b>Zeta Reticuli / Grupo Local:</b> Registra el Archivo Galáctico.";
      dom.scanBtn.textContent = state.zetaArchiveScanned ? "✨ Ver Archivo" : "📡 Registrar Zeta";
      dom.scanBtn.disabled = false;
      return;
    }

    if (!m) {
      dom.badge.textContent = "ACTO IV ✔";
      dom.txt.innerHTML = "<b>¡Puente Estelar sellado!</b> " + countMap(state.visitedPlanets) + " mundos · " + countMap(state.visitedGalaxies) + "/6 galaxias.";
      dom.scanBtn.textContent = "🏆 Epílogo";
      dom.scanBtn.disabled = false;
      return;
    }

    dom.badge.textContent = "ACTO IV · " + (m.index + 1) + "/4";
    var onTarget = norm(cur.planetName) === norm(m.planet);
    var onSurf = onTarget && cur.scale === "surface";
    if (onSurf) {
      dom.txt.innerHTML = "<b>¡En " + m.planet + "!</b> Escanea la señal.";
      dom.scanBtn.textContent = m.actionLabel;
      dom.scanBtn.disabled = false;
    } else if (onTarget) {
      dom.txt.innerHTML = "<b>" + m.planet + ":</b> Aterriza (🥾) para escanear.";
      dom.scanBtn.textContent = "📡 Aterriza";
      dom.scanBtn.disabled = true;
    } else {
      dom.txt.innerHTML = "<b>Objetivo:</b> " + m.planet + " (" + countMap(state.cosmicRelics) + "/3)";
      dom.scanBtn.textContent = "📡 Ve a " + m.planet;
      dom.scanBtn.disabled = true;
    }
  }

  function showActIVPrologue() {
    state.introSeen = true; saveState();
    showModalHtml([
      '<div class="mp-modal-kicker">Acto IV · Universo Unificado · Crónicas del Primer Horizonte</div>',
      '<h2>🌌 El Puente Estelar y la Nave «Horizonte-I»</h2>',
      '<p>Las reliquias de La Atlántida, Antiguo Egipto y Machu Picchu trazaron una ruta interestelar real por la Vía Láctea y el Grupo Local. <b>Vesper</b> ha huido al espacio profundo.</p>',
      '<p style="color:#5eead4;">Ahora pilotas la nave <b>«Horizonte-I»</b> libremente en 3D: vuela por sistemas solares, salta entre las 6 galaxias del Grupo Local y aterriza en los 4 destinos clave (<b>Próxima Centauri b</b>, <b>TRAPPIST-1 e</b>, <b>K2-18 b</b> y <b>Kepler-442 b</b>).</p>',
      '<div class="mp-modal-foot"><button type="button" class="mp-btn-gold" id="mp-go-act4">🚀 Pilotar hacia Próxima Centauri b</button></div>'
    ].join(""));
    document.getElementById("mp-go-act4").addEventListener("click", function () {
      playSfx("relic"); closeModal(); UNI.jumpToPlanet("Próxima Centauri b", "orbit");
    });
  }

  function showMissionIntro(m) {
    showModalHtml([
      '<div class="mp-modal-kicker">Acto IV · Destino ' + (m.index + 1) + '/4 · Vínculo: ' + m.earthLink + '</div>',
      '<h2>' + m.relicIcon + ' ' + m.title + ' — ' + m.planet + '</h2>',
      '<p style="font-size:12px;color:#93c5fd;">' + m.star + '</p>',
      m.introLines.map(function (l) { return "<p>" + l + "</p>"; }).join(""),
      '<div class="mp-modal-foot"><button type="button" class="mp-btn-sec" id="mp-m-close">Cerrar</button><button type="button" class="mp-btn-gold" id="mp-m-go">⚡ Saltar a ' + m.planet + '</button></div>'
    ].join(""));
    document.getElementById("mp-m-close").addEventListener("click", closeModal);
    document.getElementById("mp-m-go").addEventListener("click", function () { closeModal(); UNI.jumpToPlanet(m.planet, "orbit"); });
  }

  function handleScanObjective() {
    var cur = UNI.getCurrentState();
    if (cur.systemId === "zeta-reticuli" || cur.scale === "localgroup") {
      showZetaArchiveModal(); return;
    }
    var m = getActiveMission();
    if (!m) { showCosmicEndingModal(); return; }
    if (norm(cur.planetName) !== norm(m.planet) || cur.scale !== "surface") {
      showToast("Aterriza primero en la superficie de " + m.planet); return;
    }
    if (m.isClimax) { showFinalChoiceModal(); return; }

    playSfx("relic");
    state.completedMissions[m.id] = true;
    state.cosmicRelics[m.id] = true;
    state.stepIndex = m.index + 1;
    saveState(); updateMissionBar();
    var nextM = getActiveMission();
    showModalHtml([
      '<div class="mp-modal-kicker">¡Reliquia Cósmica Obtenida! · ' + m.relicIcon + ' ' + m.relicName + '</div>',
      '<h2>' + m.planet + ' — Señal Descifrada</h2>',
      m.completeLines.map(function (l) { return "<p>" + l + "</p>"; }).join(""),
      '<div class="mp-modal-foot"><button type="button" class="mp-btn-sec" id="mp-c-stay">Seguir aquí</button>' +
      (nextM ? '<button type="button" class="mp-btn-gold" id="mp-c-next">⚡ Saltar a ' + nextM.planet + '</button>' : '') + '</div>'
    ].join(""));
    document.getElementById("mp-c-stay").addEventListener("click", closeModal);
    var nb = document.getElementById("mp-c-next");
    if (nb && nextM) nb.addEventListener("click", function () { closeModal(); UNI.jumpToPlanet(nextM.planet, "orbit"); });
  }

  function showFinalChoiceModal() {
    showModalHtml([
      '<div class="mp-modal-kicker">Clímax Cósmico · Kepler-442 b (1.206 años luz)</div>',
      '<h2>⚡ Confrontación Final: El Segundo Horizonte</h2>',
      '<p style="font-style:italic;color:#fcd34d;">Vesper: «Elena, has cruzado 1.206 años luz siguiendo la memoria de La Atlántida, Guiza y Machu Picchu. ¿Entregarás las estrellas a toda la humanidad o las sellarás?»</p>',
      '<div class="mp-choice-grid">',
      '  <button type="button" class="mp-choice-card" id="mp-end-open"><b>🌅 Final A · El Faro Abierto</b><span>Comparte el mapa galáctico y la historia viva con toda la humanidad.</span></button>',
      '  <button type="button" class="mp-choice-card" id="mp-end-seal"><b>🛡️ Final B · El Santuario Sellado</b><span>Resguarda el Puente Estelar hasta que la humanidad proteja la Tierra.</span></button>',
      '</div>'
    ].join(""));
    document.getElementById("mp-end-open").addEventListener("click", function () { finishActIV("open_bridge"); });
    document.getElementById("mp-end-seal").addEventListener("click", function () { finishActIV("sealed_sanctuary"); });
  }

  function finishActIV(choice) {
    playSfx("relic");
    state.completedMissions.kepler442b = true;
    state.endingChoice = choice;
    state.stepIndex = STELLAR_MISSIONS.length;
    saveState(); updateMissionBar(); showCosmicEndingModal();
  }

  function showCosmicEndingModal() {
    var isOpen = state.endingChoice !== "sealed_sanctuary";
    showModalHtml([
      '<div style="text-align:center;">',
      '  <div class="mp-modal-kicker">Epílogo Cósmico · Actos I–IV Completados</div>',
      '  <h2 style="color:#f4c454;">' + (isOpen ? "🌅 Final A: El Faro Abierto" : "🛡️ Final B: El Santuario Sellado") + '</h2>',
      '  <p>' + (isOpen ? "Elena Valdés abre el Archivo del Primer y Segundo Horizonte para toda la humanidad." : "Elena Valdés sella el portal bajo el resguardo de los sabios antiguos.") + '</p>',
      '  <div class="mp-modal-foot" style="justify-content:center;">',
      '    <button type="button" class="mp-btn-gold" id="mp-e-zeta">✨ Ir al Acto V: Zeta Reticuli y 6 Galaxias</button>',
      '    <button type="button" class="mp-btn-sec" id="mp-e-binary">☀️ Visitar Kepler-47 c (2 Soles)</button>',
      '    <button type="button" class="mp-btn-sec" id="mp-e-triple">✦✦✦ Visitar Gliese 667 C c (3 Soles)</button>',
      '    <button type="button" class="mp-btn-sec" id="mp-e-stay">🌌 Seguir pilotando</button>',
      '    <button type="button" class="mp-btn-sec" id="mp-e-earth">🌍 Volver a la Tierra</button>',
      '  </div>',
      '</div>'
    ].join(""));
    document.getElementById("mp-e-zeta").addEventListener("click", function () { closeModal(); UNI.jumpToSystem("zeta-reticuli"); });
    document.getElementById("mp-e-binary").addEventListener("click", function () { closeModal(); UNI.jumpToPlanet("Kepler-47 c", "surface"); });
    document.getElementById("mp-e-triple").addEventListener("click", function () { closeModal(); UNI.jumpToPlanet("Gliese 667 C c", "surface"); });
    document.getElementById("mp-e-stay").addEventListener("click", closeModal);
    document.getElementById("mp-e-earth").addEventListener("click", function () { closeModal(); UNI.close(); });
  }

  function showZetaArchiveModal() {
    playSfx("relic");
    state.zetaExplored = true;
    state.zetaArchiveScanned = true;
    saveState(); updateMissionBar();
    showModalHtml([
      '<div class="mp-modal-kicker">Acto V · Epílogo Galáctico · Zeta Reticuli y Grupo Local</div>',
      '<h2>✨ Archivo Galáctico Registrado</h2>',
      '<p>Has cartografiado el sistema binario <b>Zeta Reticuli</b>, la <b>Vía Láctea</b> y el <b>Grupo Local de 6 Galaxias</b> (Andrómeda M31, Triángulo M33, Nubes de Magallanes y Enana de Sagitario).</p>',
      '<div class="mp-modal-foot">',
      '  <button type="button" class="mp-btn-gold" id="mp-z-lg">🌀 Pilotar entre las 6 Galaxias</button>',
      '  <button type="button" class="mp-btn-sec" id="mp-z-ok">Seguir explorando</button>',
      '</div>'
    ].join(""));
    document.getElementById("mp-z-lg").addEventListener("click", function () { closeModal(); UNI.setScale("localgroup"); });
    document.getElementById("mp-z-ok").addEventListener("click", closeModal);
  }

  // Escuchar cambios de estado de GameUniverse para registrar planetas, aterrizajes y galaxias
  UNI.onStateChange(function (st) {
    if (!st.open) return;
    if (st.galaxyId && !state.visitedGalaxies[st.galaxyId]) {
      state.visitedGalaxies[st.galaxyId] = true; saveState();
      showToast("🌀 Galaxia cartografiada: " + st.galaxyName + " (" + countMap(state.visitedGalaxies) + "/6)");
    }
    if (st.systemId === "zeta-reticuli" && !state.zetaExplored) {
      state.zetaExplored = true; saveState();
    }
    if (st.planetName && !state.visitedPlanets[st.planetName]) {
      state.visitedPlanets[st.planetName] = true; saveState();
      showToast("🪐 Mundo cartografiado: " + st.planetName + " (" + countMap(state.visitedPlanets) + " mundos)");
    }
    if (st.scale === "surface" && !document.documentElement.classList.contains("uni-volando") && st.planetName && !state.landedPlanets[st.planetName]) {
      state.landedPlanets[st.planetName] = true; saveState();
      playSfx("interact");
      showToast("🥾 Aterrizaje registrado en " + st.planetName);
    }
    updateMissionBar();
  });

  function openPortal(planetName, subMode) {
    var activeM = getActiveMission();
    UNI.open({
      planet: planetName || (activeM ? activeM.planet : "Próxima Centauri b"),
      mode: subMode || "orbit",
      pilotMode: true
    });
    if (!planetName && !state.introSeen) showActIVPrologue();
    updateMissionBar();
  }

  function openZeta() {
    UNI.open({ systemId: "zeta-reticuli", scale: "system", pilotMode: true });
    updateMissionBar();
  }

  function openLocalGroup() {
    UNI.open({ galaxyId: "milkyway", scale: "localgroup", pilotMode: true });
    updateMissionBar();
  }

  window.GameWorlds = {
    open: openPortal,
    openZeta: openZeta,
    openLocalGroup: openLocalGroup,
    close: function () { closeModal(); UNI.close(); },
    isOpen: function () { return UNI.isOpen(); },
    startActIV: function () { openPortal(); },
    STELLAR_MISSIONS: STELLAR_MISSIONS,
    getState: function () { return JSON.parse(JSON.stringify(state)); },
    getProgress: function () {
      return {
        stepIndex: state.stepIndex,
        totalMissions: STELLAR_MISSIONS.length,
        cosmicRelics: countMap(state.cosmicRelics),
        visitedPlanets: countMap(state.visitedPlanets),
        landedPlanets: countMap(state.landedPlanets),
        visitedGalaxies: countMap(state.visitedGalaxies),
        completed: state.stepIndex >= STELLAR_MISSIONS.length,
        endingChoice: state.endingChoice,
        zetaExplored: !!state.zetaExplored,
        zetaArchiveScanned: !!state.zetaArchiveScanned
      };
    },
    resetSave: function () {
      state = cloneDefault();
      try { if (window.localStorage) window.localStorage.removeItem(SAVE_KEY); } catch (_) {}
      updateMissionBar();
    }
  };

  injectStyles();
  buildUI();
  updateMissionBar();
  if (window.GameStory && typeof window.GameStory.refreshHUD === "function") {
    try { window.GameStory.refreshHUD(); } catch (_) {}
  }
})();
