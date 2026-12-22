/* ===== UNIFICACION_HUB: Menú Hamburguesa Universal, Mapa Radial 2D, Catálogo ESI/Flujo, Deep-Linking y Puente Iframe ===== */
(function () {
  "use strict";

  var API = window.GameAPI;
  if (!API) return;

  var STORAGE_CLEAN = "uni_hub_clean_ui_v1";
  var state = {
    open: false,
    tab: "tierra",
    exoQuery: "",
    cleanUI: false,
    wasPausedBeforeHidden: null
  };

  try {
    state.cleanUI = window.localStorage && window.localStorage.getItem(STORAGE_CLEAN) === "1";
  } catch (_) {}

  /* ==================== ESTILOS COMPACTOS ==================== */
  function injectStyles() {
    if (document.getElementById("uni-hub-styles")) return;
    var css = [
      "#uni-hub-btn{position:fixed;top:14px;right:16px;z-index:9400;display:flex;align-items:center;gap:8px;padding:9px 14px;border-radius:999px;border:1px solid rgba(148,186,255,0.34);background:rgba(7,12,24,0.82);backdrop-filter:blur(12px);color:#eef4ff;font:600 13px/1 'Inter',system-ui,sans-serif;cursor:pointer;box-shadow:0 8px 26px rgba(0,0,0,0.45);transition:transform .16s ease,background .16s ease,border-color .16s ease,opacity .2s ease;}",
      "#uni-hub-btn:hover{background:rgba(16,28,52,0.94);border-color:rgba(244,196,84,0.65);transform:translateY(-1px);}",
      "#uni-hub-btn .uh-ico{font-size:16px;line-height:1;color:#f4c454;}",
      "#uni-hub-btn.in-city{top:186px;right:14px;}",
      "#uni-hub-btn.hidden{opacity:0;pointer-events:none;transform:translateY(-6px);}",

      "#uni-hub-backdrop{position:fixed;inset:0;z-index:9490;background:rgba(3,6,14,0.52);backdrop-filter:blur(4px);opacity:0;pointer-events:none;transition:opacity .2s ease;}",
      "#uni-hub-backdrop.show{opacity:1;pointer-events:auto;}",

      "#uni-hub-drawer{position:fixed;top:12px;right:12px;bottom:12px;width:min(410px,calc(100vw - 24px));z-index:9500;display:flex;flex-direction:column;border-radius:16px;border:1px solid rgba(148,186,255,0.24);background:rgba(8,13,26,0.95);backdrop-filter:blur(18px);color:#e8f0ff;box-shadow:0 24px 64px rgba(0,0,0,0.65);transform:translateX(calc(100% + 24px));transition:transform .24s cubic-bezier(.22,1,.36,1);overflow:hidden;font-family:'Inter',system-ui,sans-serif;}",
      "#uni-hub-drawer.show{transform:translateX(0);}",

      ".uh-head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px 10px;border-bottom:1px solid rgba(255,255,255,0.08);gap:8px;}",
      ".uh-brand h3{margin:0;font-size:15px;font-weight:700;letter-spacing:.01em;color:#fff;}",
      ".uh-brand small{display:block;margin-top:2px;font-size:11px;color:#93a8cc;}",
      ".uh-head-acts{display:flex;align-items:center;gap:6px;flex-shrink:0;}",
      ".uh-pill{border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.06);color:#dce7ff;border-radius:8px;padding:5px 9px;font-size:11px;font-weight:600;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:4px;}",
      ".uh-pill:hover{background:rgba(244,196,84,0.18);border-color:rgba(244,196,84,0.5);color:#fff;}",
      ".uh-pill.active{background:rgba(56,189,248,0.22);border-color:rgba(56,189,248,0.65);color:#e0f7ff;}",

      ".uh-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,0.08);background:rgba(4,8,16,0.5);}",
      ".uh-tab{border:1px solid rgba(255,255,255,0.08);background:rgba(255,255,255,0.03);color:#9eb3d6;border-radius:9px;padding:7px 4px;font-size:11px;font-weight:600;cursor:pointer;text-align:center;transition:all .15s;}",
      ".uh-tab:hover{color:#fff;background:rgba(255,255,255,0.08);}",
      ".uh-tab.active{background:linear-gradient(135deg,rgba(244,196,84,0.22),rgba(56,189,248,0.18));border-color:rgba(244,196,84,0.55);color:#fff;}",

      ".uh-body{flex:1;overflow-y:auto;padding:12px 14px 16px;scrollbar-width:thin;scrollbar-color:rgba(148,186,255,0.3) transparent;}",
      ".uh-sec-title{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#8aa2c8;margin:10px 0 8px;}",
      ".uh-sec-title:first-child{margin-top:2px;}",

      ".uh-list{display:flex;flex-direction:column;gap:7px;}",
      ".uh-item{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 11px;border-radius:11px;border:1px solid rgba(255,255,255,0.08);background:rgba(255,255,255,0.035);cursor:pointer;transition:background .15s,border-color .15s,transform .12s;text-align:left;color:inherit;width:100%;}",
      ".uh-item:hover{background:rgba(56,189,248,0.12);border-color:rgba(148,186,255,0.35);transform:translateX(-2px);}",
      ".uh-item.featured{border-color:rgba(244,196,84,0.36);background:linear-gradient(135deg,rgba(244,196,84,0.10),rgba(56,189,248,0.06));}",
      ".uh-item-main{min-width:0;flex:1;}",
      ".uh-item-title{font-size:13px;font-weight:700;color:#f4f8ff;display:flex;align-items:center;gap:6px;flex-wrap:wrap;}",
      ".uh-item-sub{font-size:11px;color:#93a8cc;margin-top:2px;line-height:1.35;}",
      ".uh-badge{font-size:9.5px;font-weight:700;padding:2px 6px;border-radius:999px;background:rgba(244,196,84,0.2);color:#ffd97a;border:1px solid rgba(244,196,84,0.35);}",
      ".uh-badge.teal{background:rgba(45,212,191,0.16);color:#7ef4e2;border-color:rgba(45,212,191,0.35);}",
      ".uh-badge.warn{background:rgba(248,113,113,0.16);color:#fca5a5;border-color:rgba(248,113,113,0.35);}",

      ".uh-mini-acts{display:flex;gap:5px;flex-shrink:0;}",
      ".uh-mini-btn{border:1px solid rgba(255,255,255,0.16);background:rgba(12,20,38,0.85);color:#dceaff;border-radius:7px;padding:5px 8px;font-size:11px;font-weight:600;cursor:pointer;}",
      ".uh-mini-btn:hover{border-color:#f4c454;color:#fff;background:rgba(244,196,84,0.2);}",

      ".uh-search{width:100%;box-sizing:border-box;padding:8px 11px;border-radius:10px;border:1px solid rgba(255,255,255,0.14);background:rgba(5,9,18,0.85);color:#eef4ff;font-size:12px;margin-bottom:9px;outline:none;}",
      ".uh-search:focus{border-color:rgba(56,189,248,0.65);}",

      ".uh-flux-wrap{margin-top:5px;display:flex;align-items:center;gap:7px;font-size:10px;color:#8aa2c8;}",
      ".uh-flux-bar{position:relative;flex:1;height:5px;border-radius:999px;background:rgba(255,255,255,0.1);overflow:hidden;}",
      ".uh-flux-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,#38bdf8,#34d399,#f4c454);}",
      ".uh-flux-earth{position:absolute;top:0;bottom:0;left:50%;width:1.5px;background:#fff;opacity:0.75;}",

      ".uh-radar-box{border:1px solid rgba(148,186,255,0.18);border-radius:12px;background:radial-gradient(circle at center,rgba(22,42,78,0.55),rgba(5,9,18,0.92));padding:10px;margin-bottom:10px;}",
      ".uh-radar-svg{width:100%;height:auto;display:block;}",
      ".uh-radar-dot{cursor:pointer;transition:r .15s ease;}",
      ".uh-radar-lbl{font-size:9px;fill:#cfe0ff;font-family:'Inter',sans-serif;pointer-events:none;}",

      "#uni-hub-toast{position:fixed;top:16px;left:50%;transform:translate(-50%,-18px);z-index:9600;padding:9px 16px;border-radius:999px;border:1px solid rgba(244,196,84,0.45);background:rgba(8,14,28,0.9);backdrop-filter:blur(12px);color:#f8fbff;font:600 12.5px/1.3 'Inter',system-ui,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,0.5);opacity:0;pointer-events:none;transition:opacity .25s ease,transform .25s ease;text-align:center;max-width:min(460px,90vw);}",
      "#uni-hub-toast.show{opacity:1;transform:translate(-50%,0);}",

      "body.uni-clean-ui #ge-region-chips,body.uni-clean-ui #ge-strip,body.uni-clean-ui .ge-status-bar,body.uni-clean-ui .game-bottom-left,body.uni-clean-ui .game-quick-civs{display:none !important;}"
    ].join("\n");
    var st = document.createElement("style");
    st.id = "uni-hub-styles";
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* ==================== TOAST MOMENTÁNEO ==================== */
  var toastEl = null;
  var toastTimer = null;
  function showToast(msg, ms) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.id = "uni-hub-toast";
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("show");
    }, ms || 2400);
  }

  /* ==================== UTILIDADES DE NAVEGACIÓN ==================== */
  function getUniverse() { return window.GameUniverse || null; }
  function getData() { return window.UniverseData || null; }

  function closeDrawer() {
    state.open = false;
    if (dom.drawer) dom.drawer.classList.remove("show");
    if (dom.backdrop) dom.backdrop.classList.remove("show");
  }

  function openDrawer(tab) {
    if (tab) state.tab = tab;
    state.open = true;
    renderDrawerBody();
    if (dom.drawer) dom.drawer.classList.add("show");
    if (dom.backdrop) dom.backdrop.classList.add("show");
  }

  function goToEarthGlobe() {
    closeDrawer();
    var uni = getUniverse();
    if (uni && typeof uni.isOpen === "function" && uni.isOpen()) {
      uni.close();
    }
    if (typeof API.getActiveMode === "function" && API.getActiveMode() === "city" && typeof API.exitCityToEarth === "function") {
      API.exitCityToEarth();
    }
    updateButtonPosition();
    showToast("🌍 Globo 3D de la Tierra");
    emitHostState();
  }

  function goToCiv(civId, instant) {
    closeDrawer();
    var uni = getUniverse();
    if (uni && typeof uni.isOpen === "function" && uni.isOpen()) {
      uni.close();
    }
    var list = API.CIVILIZATIONS || [];
    var civ = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === civId) { civ = list[i]; break; }
    }
    if (!civ) return;
    if (instant || (typeof API.getActiveMode === "function" && API.getActiveMode() === "city")) {
      API.enterCity(civ);
    } else if (typeof API.startDiveToCity === "function") {
      API.startDiveToCity(civ);
    } else {
      API.enterCity(civ);
    }
    updateButtonPosition();
    showToast("🏛️ Viajando a " + civ.name);
    emitHostState();
  }

  function goToSystem(sysId) {
    closeDrawer();
    var uni = getUniverse();
    if (!uni) { showToast("Motor Universo aún cargando…"); return; }
    if (!uni.isOpen()) {
      uni.open({ systemId: sysId, scale: "system", pilotMode: true });
    } else {
      uni.jumpToSystem(sysId);
    }
    updateButtonPosition();
    showToast("☀️ Sistema estelar: " + sysId);
    emitHostState();
  }

  function goToPlanet(planetName, mode) {
    closeDrawer();
    var uni = getUniverse();
    var data = getData();
    if (!uni || !data) { showToast("Catálogo estelar aún cargando…"); return; }
    var p = typeof data.findPlanet === "function" ? data.findPlanet(planetName) : null;
    if (!p) { showToast("No se encontró el planeta: " + planetName); return; }
    var targetScale = mode === "surface" ? "surface" : "system";
    if (!uni.isOpen()) {
      uni.open({ planet: p.id, scale: targetScale, pilotMode: true });
    } else {
      uni.jumpToPlanet(p.name, mode || "orbit");
    }
    updateButtonPosition();
    showToast((targetScale === "surface" ? "🛬 Aterrizando en " : "🪐 Órbita de ") + p.name);
    emitHostState();
  }

  function goToGalaxy(galId, scale) {
    closeDrawer();
    var uni = getUniverse();
    if (!uni) return;
    var targetScale = scale || "galaxy";
    if (!uni.isOpen()) {
      uni.open({ galaxyId: galId || "milkyway", scale: targetScale, pilotMode: true });
    } else if (targetScale === "localgroup") {
      uni.setScale("localgroup");
    } else {
      uni.jumpToGalaxy(galId || "milkyway");
    }
    updateButtonPosition();
    showToast(targetScale === "localgroup" ? "🌌 Grupo Local (6 Galaxias)" : "🌀 Galaxia: " + (galId || "Vía Láctea"));
    emitHostState();
  }

  function toggleCleanUI(forceVal) {
    state.cleanUI = typeof forceVal === "boolean" ? forceVal : !state.cleanUI;
    document.body.classList.toggle("uni-clean-ui", state.cleanUI);
    try { if (window.localStorage) window.localStorage.setItem(STORAGE_CLEAN, state.cleanUI ? "1" : "0"); } catch (_) {}
    if (dom.cleanBtn) dom.cleanBtn.classList.toggle("active", state.cleanUI);
    showToast(state.cleanUI ? "✨ Interfaz minimalista activada" : "🧭 Interfaz completa activada", 1800);
  }

  /* ==================== RENDER DEL MENÚ HAMBURGUESA ==================== */
  var dom = {};

  function buildUI() {
    injectStyles();

    var btn = document.createElement("button");
    btn.id = "uni-hub-btn";
    btn.type = "button";
    btn.title = "Menú Universal: Tierra, Civilizaciones, Mundos Habitables, Zeta Reticuli y Galaxias [U]";
    btn.innerHTML = '<span class="uh-ico">☰</span><span>Mundos</span>';
    btn.addEventListener("click", function () {
      if (state.open) closeDrawer();
      else openDrawer();
    });
    document.body.appendChild(btn);

    var backdrop = document.createElement("div");
    backdrop.id = "uni-hub-backdrop";
    backdrop.addEventListener("click", closeDrawer);
    document.body.appendChild(backdrop);

    var drawer = document.createElement("aside");
    drawer.id = "uni-hub-drawer";
    drawer.setAttribute("aria-label", "Menú Universal de Mundos y Civilizaciones");
    drawer.innerHTML =
      '<div class="uh-head">' +
        '<div class="uh-brand"><h3>☰ Universo &amp; Civilizaciones 3D</h3><small>Portal Unificado · 11 Civs GLB+LOD</small></div>' +
        '<div class="uh-head-acts">' +
          '<a class="uh-pill" href="index.html" title="Ir al Portal Unificado">🏠 Portal</a>' +
          '<a class="uh-pill" href="Edicion-Unificada.html" title="Jugar Edición Unificada: Reloj Cósmico y Éxodo">⏳ Éxodo</a>' +
          '<button type="button" class="uh-pill" id="uh-clean-btn" title="Oculta paneles secundarios para vista limpia">✨ Limpio</button>' +
          '<button type="button" class="uh-pill" id="uh-close-btn" aria-label="Cerrar">✕</button>' +
        '</div>' +
      '</div>' +
      '<div class="uh-tabs" role="tablist">' +
        '<button type="button" class="uh-tab active" data-tab="tierra">🌍 Tierra</button>' +
        '<button type="button" class="uh-tab" data-tab="habitables">🪐 Habitables</button>' +
        '<button type="button" class="uh-tab" data-tab="sistemas">☀️ Zeta / Sol</button>' +
        '<button type="button" class="uh-tab" data-tab="galaxias">🌌 Galaxias</button>' +
      '</div>' +
      '<div class="uh-body" id="uh-body"></div>';
    document.body.appendChild(drawer);

    dom.btn = btn;
    dom.backdrop = backdrop;
    dom.drawer = drawer;
    dom.body = drawer.querySelector("#uh-body");
    dom.cleanBtn = drawer.querySelector("#uh-clean-btn");
    dom.tabs = drawer.querySelectorAll(".uh-tab");

    drawer.querySelector("#uh-close-btn").addEventListener("click", closeDrawer);
    dom.cleanBtn.addEventListener("click", function () { toggleCleanUI(); });

    for (var i = 0; i < dom.tabs.length; i++) {
      dom.tabs[i].addEventListener("click", function (e) {
        state.tab = e.currentTarget.getAttribute("data-tab");
        renderDrawerBody();
      });
    }

    if (state.cleanUI) {
      document.body.classList.add("uni-clean-ui");
      dom.cleanBtn.classList.add("active");
    }
  }

  function updateButtonPosition() {
    if (!dom.btn) return;
    var uni = getUniverse();
    var uniOpen = !!(uni && typeof uni.isOpen === "function" && uni.isOpen());
    dom.btn.classList.toggle("hidden", uniOpen);
    var inCity = typeof API.getActiveMode === "function" && API.getActiveMode() === "city";
    dom.btn.classList.toggle("in-city", inCity && !uniOpen);
  }

  function renderDrawerBody() {
    if (!dom.body) return;
    for (var i = 0; i < dom.tabs.length; i++) {
      dom.tabs[i].classList.toggle("active", dom.tabs[i].getAttribute("data-tab") === state.tab);
    }

    if (state.tab === "tierra") renderTabTierra();
    else if (state.tab === "habitables") renderTabHabitables();
    else if (state.tab === "sistemas") renderTabSistemas();
    else renderTabGalaxias();
  }

  function renderTabTierra() {
    var civs = API.CIVILIZATIONS || [];
    var html = '<div class="uh-sec-title">Planeta Tierra · 11 Civilizaciones GLB+LOD</div><div class="uh-list">';
    html += '<button type="button" class="uh-item" data-act="globe"><div class="uh-item-main"><div class="uh-item-title">🌍 Globo Terrestre 3D</div><div class="uh-item-sub">Vista orbital interactiva con ciclo día/noche y descenso cinematográfico</div></div></button>';

    for (var i = 0; i < civs.length; i++) {
      var c = civs[i];
      var isPilot = (c.id === "atlantis" || c.id === "egypt");
      var badge = c.id === "atlantis"
        ? '<span class="uh-badge">4 Métodos · Apogeo/Inundada</span>'
        : (c.id === "egypt" ? '<span class="uh-badge teal">26 GLB+LOD</span>' : '<span class="uh-badge teal">GLB+LOD</span>');
      html +=
        '<button type="button" class="uh-item' + (isPilot ? ' featured' : '') + '" data-civ="' + c.id + '">' +
          '<div class="uh-item-main">' +
            '<div class="uh-item-title">' + (c.name || c.id) + ' ' + badge + '</div>' +
            '<div class="uh-item-sub">' + (c.era || c.region || "Civilización reconstruida") + '</div>' +
          '</div>' +
        '</button>';
    }
    html += '</div>';
    dom.body.innerHTML = html;

    dom.body.querySelector('[data-act="globe"]').addEventListener("click", goToEarthGlobe);
    var btns = dom.body.querySelectorAll("[data-civ]");
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener("click", function (e) {
        goToCiv(e.currentTarget.getAttribute("data-civ"));
      });
    }
  }

  function renderTabHabitables() {
    var data = getData();
    var featured = [
      { name: "Próxima Centauri b", tag: "4,24 al · Cúpula ciclónica 3D y aterrizaje libre", badge: "Nubes 3D" },
      { name: "Gliese 667 C c", tag: "Ciudad Utopía Solarpunk · 3 Soles", badge: "28 GLB+LOD" },
      { name: "Kepler-442 b", tag: "Enana Naranja K · Segundo Horizonte", badge: "30 GLB+LOD" },
      { name: "Arenis", tag: "Sgr A* · Mundo cálido árido + nave platinada", badge: "44 GLB+LOD" },
      { name: "TRAPPIST-1 e", tag: "Civilización Vórtice Orgánico · 7 Mundos", badge: "Orgánico" },
      { name: "K2-18 b", tag: "Mundo Hicéano Oceánico · Espejo de Atlántida", badge: "Hicéano" },
      { name: "Kepler-47 c", tag: "Planeta Circumbinario · 2 Soles", badge: "Binario" }
    ];

    var html = '<div class="uh-sec-title">Mundos Destacados (Entrada Atmosférica + Superficie)</div><div class="uh-list">';
    for (var i = 0; i < featured.length; i++) {
      var f = featured[i];
      html +=
        '<div class="uh-item featured">' +
          '<div class="uh-item-main">' +
            '<div class="uh-item-title">' + f.name + ' <span class="uh-badge teal">' + f.badge + '</span></div>' +
            '<div class="uh-item-sub">' + f.tag + '</div>' +
          '</div>' +
          '<div class="uh-mini-acts">' +
            '<button type="button" class="uh-mini-btn" data-p-orb="' + f.name + '">Órbita</button>' +
            '<button type="button" class="uh-mini-btn" data-p-surf="' + f.name + '">Aterrizar</button>' +
          '</div>' +
        '</div>';
    }
    html += '</div>';

    // Catálogo de 45 Mundos Habitables con barra de flujo (portado de Mundos-Habitables.html)
    html += '<div class="uh-sec-title">Catálogo NASA · Zona Habitable (ESI y Flujo Estelar)</div>';
    html += '<input type="search" id="uh-exo-search" class="uh-search" placeholder="Buscar exoplaneta (ej: Kepler, TRAPPIST, Gliese, TOI…)" value="' + (state.exoQuery || "").replace(/"/g, "&quot;") + '" />';
    html += '<div class="uh-list" id="uh-exo-list"></div>';
    dom.body.innerHTML = html;

    var orbBtns = dom.body.querySelectorAll("[data-p-orb]");
    for (var a = 0; a < orbBtns.length; a++) {
      orbBtns[a].addEventListener("click", function (e) { goToPlanet(e.currentTarget.getAttribute("data-p-orb"), "orbit"); });
    }
    var surfBtns = dom.body.querySelectorAll("[data-p-surf]");
    for (var b = 0; b < surfBtns.length; b++) {
      surfBtns[b].addEventListener("click", function (e) { goToPlanet(e.currentTarget.getAttribute("data-p-surf"), "surface"); });
    }

    var searchEl = dom.body.querySelector("#uh-exo-search");
    var listEl = dom.body.querySelector("#uh-exo-list");

    function renderExoRows() {
      if (!data || !Array.isArray(data.PLANETS)) {
        listEl.innerHTML = '<div class="uh-item-sub">Catálogo cargando…</div>';
        return;
      }
      var q = (state.exoQuery || "").trim().toLowerCase();
      var rows = data.PLANETS.filter(function (p) {
        if (!p || p.galaxyId !== "milkyway" || p.systemId === "sol" || p.systemId === "sgr-a") return false;
        if (q && (p.name || "").toLowerCase().indexOf(q) < 0 && (p.systemId || "").toLowerCase().indexOf(q) < 0) return false;
        return true;
      }).sort(function (x, y) { return (y.esi || 0) - (x.esi || 0); }).slice(0, 32);

      var out = "";
      for (var k = 0; k < rows.length; k++) {
        var p = rows[k];
        var esiPct = Math.round((p.esi || 0.5) * 100);
        var flux = p.flux != null ? p.flux : 1.0;
        var fluxWidth = Math.max(6, Math.min(100, Math.round((flux / 2.0) * 100)));
        out +=
          '<div class="uh-item">' +
            '<div class="uh-item-main">' +
              '<div class="uh-item-title">' + p.name + ' <span class="uh-badge">ESI ' + esiPct + '%</span></div>' +
              '<div class="uh-flux-wrap"><span>' + flux.toFixed(2) + ' S⊕</span><div class="uh-flux-bar"><div class="uh-flux-fill" style="width:' + fluxWidth + '%"></div><div class="uh-flux-earth" title="Tierra = 1.0 S⊕"></div></div><span>' + (p.tempC != null ? p.tempC + '°C' : '') + '</span></div>' +
            '</div>' +
            '<div class="uh-mini-acts">' +
              '<button type="button" class="uh-mini-btn" data-exo-surf="' + p.name + '">Ir</button>' +
            '</div>' +
          '</div>';
      }
      listEl.innerHTML = out || '<div class="uh-item-sub">Sin coincidencias.</div>';
      var goBtns = listEl.querySelectorAll("[data-exo-surf]");
      for (var m = 0; m < goBtns.length; m++) {
        goBtns[m].addEventListener("click", function (e) {
          goToPlanet(e.currentTarget.getAttribute("data-exo-surf"), "surface");
        });
      }
    }

    searchEl.addEventListener("input", function () {
      state.exoQuery = searchEl.value;
      renderExoRows();
    });
    renderExoRows();
  }

  function renderTabSistemas() {
    var stars = [
      { id: "sol", label: "Sol", ly: 0, ang: 0, col: "#ffd97a", r: 5.5 },
      { id: "proxima-centauri", label: "Próxima (4,2 al)", ly: 4.24, ang: -35, col: "#ff6b5b", r: 4 },
      { id: "barnard", label: "Barnard (6,0 al)", ly: 5.96, ang: 48, col: "#ff8566", r: 4 },
      { id: "epsilon-eridani", label: "ε Eridani (10,5 al)", ly: 10.5, ang: 145, col: "#fbbf24", r: 4 },
      { id: "tau-ceti", label: "Tau Ceti (11,9 al)", ly: 11.9, ang: -125, col: "#fde68a", r: 4 },
      { id: "gliese-667-c", label: "Gliese 667 C (23,6 al)", ly: 23.6, ang: 20, col: "#34d399", r: 4.5 },
      { id: "zeta-reticuli", label: "Zeta Reticuli (39,3 al)", ly: 39.3, ang: -155, col: "#7dd3fc", r: 4.5 },
      { id: "trappist-1", label: "TRAPPIST-1 (39,5 al)", ly: 39.5, ang: 105, col: "#f472b6", r: 4.5 }
    ];

    var cx = 175, cy = 105, maxR = 88;
    var rings = [
      { ly: 5, rad: 20 },
      { ly: 10, rad: 38 },
      { ly: 20, rad: 60 },
      { ly: 40, rad: 86 }
    ];
    var svg = '<svg class="uh-radar-svg" viewBox="0 0 350 210" role="img" aria-label="Mapa Radial del Vecindario Solar">';
    for (var r = 0; r < rings.length; r++) {
      svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + rings[r].rad + '" fill="none" stroke="rgba(148,186,255,0.22)" stroke-dasharray="3 3" />';
      svg += '<text x="' + (cx + rings[r].rad + 3) + '" y="' + (cy - 2) + '" class="uh-radar-lbl" opacity="0.65">' + rings[r].ly + ' al</text>';
    }
    for (var s = 0; s < stars.length; s++) {
      var st = stars[s];
      var dist = st.ly === 0 ? 0 : Math.min(maxR, (Math.log(1 + st.ly) / Math.log(41)) * maxR);
      var rad = st.ang * Math.PI / 180;
      var x = cx + Math.cos(rad) * dist;
      var y = cy + Math.sin(rad) * dist;
      svg += '<circle class="uh-radar-dot" data-sys="' + st.id + '" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + st.r + '" fill="' + st.col + '" stroke="#fff" stroke-width="1"><title>' + st.label + '</title></circle>';
      svg += '<text x="' + (x + 7).toFixed(1) + '" y="' + (y + 3).toFixed(1) + '" class="uh-radar-lbl">' + st.label + '</text>';
    }
    svg += '</svg>';

    var systems = [
      { id: "sol", title: "Sistema Solar", sub: "Sol + 8 planetas con superficies caminables", badge: "8 confirmados", cls: "teal" },
      { id: "zeta-reticuli", title: "Zeta Reticuli (Binario ζ¹ & ζ²)", sub: "39,3 al · Disco de escombros real · Sin planetas confirmados", badge: "0 confirmados", cls: "warn" },
      { id: "barnard", title: "Estrella de Barnard", sub: "5,96 al · 4 planetas terrestres confirmados (MAROON-X / ESPRESSO 2025)", badge: "4 confirmados", cls: "teal" },
      { id: "proxima-centauri", title: "Próxima Centauri", sub: "4,24 al · Enana Roja más cercana al Sol (b y d confirmados)", badge: "2 confirmados", cls: "teal" },
      { id: "epsilon-eridani", title: "Epsilon Eridani (Ran)", sub: "10,5 al · Gigante Ægir b + cinturones de polvo", badge: "1 confirmado", cls: "teal" },
      { id: "tau-ceti", title: "Tau Ceti", sub: "11,9 al · Estrella solar con disco de escombros (candidatos no confirmados)", badge: "0 confirmados", cls: "warn" }
    ];

    var html = '<div class="uh-sec-title">Mapa Radial 2D del Vecindario Solar (clic para saltar)</div>';
    html += '<div class="uh-radar-box">' + svg + '</div>';
    html += '<div class="uh-sec-title">Sistemas Cercanos (Rigor Científico)</div><div class="uh-list">';
    for (var i = 0; i < systems.length; i++) {
      var item = systems[i];
      html +=
        '<button type="button" class="uh-item" data-sys="' + item.id + '">' +
          '<div class="uh-item-main">' +
            '<div class="uh-item-title">' + item.title + ' <span class="uh-badge ' + item.cls + '">' + item.badge + '</span></div>' +
            '<div class="uh-item-sub">' + item.sub + '</div>' +
          '</div>' +
        '</button>';
    }
    html += '</div>';
    dom.body.innerHTML = html;

    var sysEls = dom.body.querySelectorAll("[data-sys]");
    for (var j = 0; j < sysEls.length; j++) {
      sysEls[j].addEventListener("click", function (e) {
        goToSystem(e.currentTarget.getAttribute("data-sys"));
      });
    }
  }

  function renderTabGalaxias() {
    var data = getData();
    var galaxies = (data && data.GALAXIES) || [];
    var html = '<div class="uh-sec-title">Núcleo Galáctico · Agujero Negro Supermasivo</div><div class="uh-list">';
    html +=
      '<button type="button" class="uh-item featured" data-sys="sgr-a">' +
        '<div class="uh-item-main">' +
          '<div class="uh-item-title">🕳️ Sagitario A* (4,3M M☉) <span class="uh-badge">4 Mundos Extremos</span></div>' +
          '<div class="uh-item-sub">Disco de acreción, horizonte de sucesos + Oceanus, Ignis, Arenis y Glacies</div>' +
        '</div>' +
      '</button>' +
      '<button type="button" class="uh-item" data-lg="1">' +
        '<div class="uh-item-main">' +
          '<div class="uh-item-title">🌌 Grupo Local 3D (6 Galaxias)</div>' +
          '<div class="uh-item-sub">Vuelo intergaláctico entre la Vía Láctea, Andrómeda M31, Triángulo y Nubes de Magallanes</div>' +
        '</div>' +
      '</button>';
    html += '</div><div class="uh-sec-title">Galaxias Explorables</div><div class="uh-list">';

    for (var i = 0; i < galaxies.length; i++) {
      var g = galaxies[i];
      html +=
        '<button type="button" class="uh-item" data-gal="' + g.id + '">' +
          '<div class="uh-item-main">' +
            '<div class="uh-item-title">🌀 ' + g.name + ' <span class="uh-badge teal">' + (g.distLabel || "") + '</span></div>' +
            '<div class="uh-item-sub">' + (g.type || "") + ' · ' + (g.starsText || "") + '</div>' +
          '</div>' +
        '</button>';
    }
    html += '</div>';
    dom.body.innerHTML = html;

    var sgr = dom.body.querySelector('[data-sys="sgr-a"]');
    if (sgr) sgr.addEventListener("click", function () { goToSystem("sgr-a"); });
    var lg = dom.body.querySelector('[data-lg="1"]');
    if (lg) lg.addEventListener("click", function () { goToGalaxy("milkyway", "localgroup"); });
    var gBtns = dom.body.querySelectorAll("[data-gal]");
    for (var j = 0; j < gBtns.length; j++) {
      gBtns[j].addEventListener("click", function (e) {
        goToGalaxy(e.currentTarget.getAttribute("data-gal"), "galaxy");
      });
    }
  }

  /* ==================== DEEP-LINKING, PUENTE IFRAME Y VISIBILITY ==================== */
  function emitHostState() {
    try {
      if (!window.parent || window.parent === window) return;
      var uni = getUniverse();
      var payload = {
        type: "od:state",
        universeOpen: !!(uni && uni.isOpen && uni.isOpen()),
        mode: typeof API.getActiveMode === "function" ? API.getActiveMode() : "earth",
        civId: (typeof API.getActiveCiv === "function" && API.getActiveCiv()) ? API.getActiveCiv().id : null,
        universe: (uni && uni.getCurrentState) ? uni.getCurrentState() : null
      };
      window.parent.postMessage(payload, "*");
    } catch (_) {}
  }

  function applyQueryParams() {
    try {
      var params = new URLSearchParams(window.location.search || "");
      var civId = params.get("civ");
      var enter = params.get("enter") === "1";
      var planet = params.get("planet");
      var system = params.get("system");
      var galaxy = params.get("galaxy");
      var scale = params.get("scale");
      var mode = params.get("mode");

      if (params.get("clean") === "1") toggleCleanUI(true);

      if (planet) {
        setTimeout(function () { goToPlanet(planet, mode || "surface"); }, 350);
      } else if (system) {
        setTimeout(function () { goToSystem(system); }, 350);
      } else if (galaxy || scale === "localgroup") {
        setTimeout(function () { goToGalaxy(galaxy || "milkyway", scale || "galaxy"); }, 350);
      } else if (civId) {
        setTimeout(function () { goToCiv(civId, enter); }, 350);
      }
    } catch (_) {}
  }

  window.addEventListener("message", function (ev) {
    var msg = ev && ev.data;
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "od:pause") {
      API.paused = !!msg.paused;
    } else if (msg.type === "od:navigate") {
      if (msg.planet) goToPlanet(msg.planet, msg.mode || "surface");
      else if (msg.system) goToSystem(msg.system);
      else if (msg.galaxy || msg.scale === "localgroup") goToGalaxy(msg.galaxy || "milkyway", msg.scale || "galaxy");
      else if (msg.civId) goToCiv(msg.civId, !!msg.enter);
      else if (msg.earth) goToEarthGlobe();
    }
  });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      state.wasPausedBeforeHidden = !!API.paused;
      API.paused = true;
    } else if (state.wasPausedBeforeHidden !== null) {
      var uni = getUniverse();
      var uniOpen = !!(uni && uni.isOpen && uni.isOpen());
      if (!uniOpen) API.paused = state.wasPausedBeforeHidden;
      state.wasPausedBeforeHidden = null;
    }
  });

  window.addEventListener("keydown", function (e) {
    var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "";
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    if (e.key === "Escape" && state.open) {
      closeDrawer();
      return;
    }
    if (e.key && e.key.toLowerCase() === "u" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      var uni = getUniverse();
      if (uni && uni.isOpen && uni.isOpen()) return;
      if (state.open) closeDrawer();
      else openDrawer();
    }
  });

  /* ==================== ARRANQUE ==================== */
  buildUI();

  if (Array.isArray(API.onCityEnter)) {
    API.onCityEnter.push(function () { updateButtonPosition(); emitHostState(); });
  } else if (typeof API.onCityEnter === "function") {
    API.onCityEnter(function () { updateButtonPosition(); emitHostState(); });
  }
  if (Array.isArray(API.onCityExit)) {
    API.onCityExit.push(function () { updateButtonPosition(); emitHostState(); });
  } else if (typeof API.onCityExit === "function") {
    API.onCityExit(function () { updateButtonPosition(); emitHostState(); });
  }
  var uniRef = getUniverse();
  if (uniRef && typeof uniRef.onStateChange === "function") {
    uniRef.onStateChange(function () { updateButtonPosition(); emitHostState(); });
  }
  updateButtonPosition();
  applyQueryParams();

  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "od:ready", version: "unified-hub-1.1" }, "*");
    }
  } catch (_) {}

  window.UnifiedHub = {
    open: openDrawer,
    close: closeDrawer,
    goToEarthGlobe: goToEarthGlobe,
    goToCiv: goToCiv,
    goToSystem: goToSystem,
    goToPlanet: goToPlanet,
    goToGalaxy: goToGalaxy,
    toggleCleanUI: toggleCleanUI,
    showToast: showToast
  };
})();
