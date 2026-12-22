/* ===== EGIPTO_RECREACION — ENSAMBLAJE MAESTRO DE GUIZA (4 MÓDULOS SWARM GLB + LOD) =====
 * Ensambla en una sola ciudad coherente las 4 zonas creadas por los 4 agentes de referencia:
 *   1. mod_piramides_ciudad.js   (x ∈ [-118, 18]): 3 Pirámides Tura+Oro, Templo Mortuorio, Calzada de chevrones, Barrios y 96 ciudadanos
 *   2. mod_puerta_guardianes.js  (x ∈ [18, 48]):   Puerta Monumental de Guardianes + 16 Columnas Estriadas Hipóstilas (pasillo libre z ∈ [-5, 5])
 *   3. mod_pilono_colosos.js     (x ∈ [47, 62]):   Gran Pílono Policromado + Disco Solar Alado + 4 Mástiles + 4 Colosos Pintados de Faraón
 *   4. mod_eje_esfinge.js        (x ∈ [27, 145]):  Gran Esfinge Pintada (estado perfecto), Portal Monolítico, 2 Obeliscos, Estanques Turquesa, Nilo, Felucas y Palmeras ribereñas
 *
 * Incluye:
 *   - Terreno desértico PBR con ondulaciones de arena + polvo cálido muy leve a ras de arena
 *   - Luz dorada de atardecer coherente y sombras suaves en toda la escena
 *   - Transición suave de entrada (modelo gris → color fotorrealista) sin cambiar la cámara
 *   - Cámara en un solo vuelo continuo sin cortes ni colisiones (Nilo → Palmeras → Pílono → Columnas/Guardianes → Calzada → Esfinge → Vista Aérea)
 *   - Vuelo libre y 4 POIs preservados. Solo afecta a Egipto.
 */
(function () {
  "use strict";

  var API = window.GameAPI;
  if (!API || !API.THREE) {
    console.warn("[egipto_recreacion] window.GameAPI.THREE no disponible.");
    return;
  }
  var THREE = API.THREE;

  var ASSET_BASE = "assets/blender/egipto/";

  function clamp(v, mn, mx) { return Math.max(mn, Math.min(mx, v)); }
  function smoothstep(a, b, x) {
    var t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  /* ==================== TEXTURA PBR DE ARENA CON ONDULACIONES ==================== */
  var _desertMat = null;
  function getDesertMaterial() {
    if (_desertMat) return _desertMat;
    var S = 512;
    var cCol = document.createElement("canvas"); cCol.width = cCol.height = S;
    var cBmp = document.createElement("canvas"); cBmp.width = cBmp.height = S;
    var gC = cCol.getContext("2d"), gB = cBmp.getContext("2d");

    gC.fillStyle = "#d8bd8d"; gC.fillRect(0, 0, S, S);
    gB.fillStyle = "#808080"; gB.fillRect(0, 0, S, S);

    // Ondulaciones suaves de arena esculpidas por el viento
    for (var y = 0; y < S; y += 2) {
      var wave = Math.sin((y / S) * Math.PI * 24) * 0.5 + 0.5;
      gC.fillStyle = wave > 0.5 ? "rgba(248,230,192,0.16)" : "rgba(170,136,84,0.16)";
      gC.fillRect(0, y, S, 2);
      var bVal = Math.round(104 + wave * 48);
      gB.fillStyle = "rgb(" + bVal + "," + bVal + "," + bVal + ")";
      gB.fillRect(0, y, S, 2);
    }
    for (var i = 0; i < 2400; i++) {
      var gx = (i * 97) % S, gy = (i * 53) % S;
      gC.fillStyle = (i % 2 === 0) ? "rgba(255,244,218,0.12)" : "rgba(148,116,72,0.12)";
      gC.fillRect(gx, gy, 3, 2);
    }

    var map = new THREE.CanvasTexture(cCol);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    var bump = new THREE.CanvasTexture(cBmp);
    [map, bump].forEach(function (t) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(36, 36);
    });

    _desertMat = new THREE.MeshStandardMaterial({
      map: map,
      bumpMap: bump,
      bumpScale: 0.12,
      roughness: 0.94,
      metalness: 0.0
    });
    return _desertMat;
  }

  /* ==================== POLVO CÁLIDO MUY LEVE A RAS DE ARENA ==================== */
  function buildSandDust(root) {
    var count = 260;
    var pos = new Float32Array(count * 3);
    var seed = 4099;
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    for (var i = 0; i < count; i++) {
      pos[i * 3]     = -90 + rnd() * 175;
      pos[i * 3 + 1] = 0.45 + rnd() * 2.8;
      pos[i * 3 + 2] = -70 + rnd() * 140;
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    var mat = new THREE.PointsMaterial({
      color: 0xf4cfa0,
      size: 0.42,
      transparent: true,
      opacity: 0.22,
      depthWrite: false
    });
    var pts = new THREE.Points(geo, mat);
    pts.name = "Egipto_PolvoArena";
    root.add(pts);
    return function (dt, elapsed) {
      var arr = geo.attributes.position.array;
      for (var j = 0; j < count; j++) {
        arr[j * 3] += dt * 0.65;
        arr[j * 3 + 1] = 0.45 + ((arr[j * 3 + 1] + Math.sin(elapsed * 0.7 + j) * dt * 0.12) % 2.8);
        if (arr[j * 3] > 85) arr[j * 3] = -90;
      }
      geo.attributes.position.needsUpdate = true;
    };
  }

  /* ==================== ESTADO DEL PILOTO UNIFICADO ==================== */
  var state = {
    phase: 4,
    active: false,
    cameraActive: false,
    t: 0,
    duration: 20.0,
    colorTransitionSec: 3.6,
    updaters: [],
    posCurve: null,
    lookCurve: null,
    root: null,
    tmpPos: new THREE.Vector3(),
    tmpLook: new THREE.Vector3(),
    tmpEuler: new THREE.Euler(0, 0, 0, "YXZ")
  };

  function applyColorTransition(tSec) {
    var cv = document.getElementById("gl-canvas");
    if (!cv) return;
    if (!state.active) {
      cv.style.filter = "";
      return;
    }
    var f = smoothstep(0.0, state.colorTransitionSec, tSec);
    if (f >= 0.999) {
      cv.style.filter = "";
    } else {
      // Nace en modelo gris y cobra color progresivamente sin cortar la cámara
      var sat = (0.06 + 0.94 * f).toFixed(3);
      var con = (1.06 - 0.06 * f).toFixed(3);
      cv.style.filter = "saturate(" + sat + ") contrast(" + con + ")";
    }
  }

  function applyCameraAt(tSec) {
    if (!state.posCurve || !state.lookCurve || !API.cityCamera) return;
    var u = clamp(tSec / state.duration, 0, 1);
    var uSmooth = u * u * (3 - 2 * u);
    var uMix = 0.74 * u + 0.26 * uSmooth;

    state.posCurve.getPointAt(uMix, state.tmpPos);
    state.lookCurve.getPointAt(uMix, state.tmpLook);

    // Nunca atravesar suelo
    if (state.tmpPos.y < 2.6) state.tmpPos.y = 2.6;

    var cam = API.cityCamera;
    cam.position.copy(state.tmpPos);
    cam.lookAt(state.tmpLook);

    if (API.playerState) {
      API.playerState.x = cam.position.x;
      API.playerState.y = cam.position.y - 1.7;
      API.playerState.z = cam.position.z;
      state.tmpEuler.setFromQuaternion(cam.quaternion, "YXZ");
      API.playerState.yaw = state.tmpEuler.y;
      API.playerState.pitch = clamp(state.tmpEuler.x, -1.35, 1.35);
    }
  }

  /* ==================== CONSTRUCCIÓN UNIFICADA DE TODA LA CIUDAD ==================== */
  function buildEgyptUnifiedCity(root, h) {
    state.root = root;
    state.updaters = [];
    state.t = 0;
    state.active = true;
    state.cameraActive = true;
    root.userData = root.userData || {};
    root.userData.egyptUpdaters = [];

    // 1) Terreno desértico PBR con ondulaciones de arena (oeste del Nilo: x <= 80 para no tapar agua en x >= 78)
    var desert = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), getDesertMaterial());
    desert.rotation.x = -Math.PI / 2;
    desert.position.set(-80, -0.02, 0);
    desert.receiveShadow = true;
    desert.name = "Egipto_TerrenoDesierto";
    root.add(desert);

    // 2) Contexto compartido para los 4 módulos Swarm (todos usan GLTFLoader + LOD)
    var sharedLoader = THREE.GLTFLoader ? new THREE.GLTFLoader() : null;
    var ctx = {
      THREE: THREE,
      gltfLoader: sharedLoader,
      loader: sharedLoader,
      assetBase: ASSET_BASE,
      assetBasePath: ASSET_BASE,
      blenderBasePath: ASSET_BASE,
      egyptAssetsPath: ASSET_BASE,
      glbBasePath: ASSET_BASE,
      basePath: ASSET_BASE,
      lodDistance: 62,
      enableShadows: true,
      getHeightAt: function () { return 0; },
      registerUpdater: function (fn) {
        if (typeof fn === "function") state.updaters.push(fn);
      }
    };

    var mods = window.EgyptModules || {};
    var builtGroups = [];

    // Módulo 1 (agente-piramides): Pirámides de Tura+Oro, Templo Mortuorio, Calzada de chevrones y Barrios
    if (typeof mods.buildPyramidsAndCity === "function") {
      try {
        var g1 = mods.buildPyramidsAndCity(root, ctx);
        if (g1) builtGroups.push(g1);
      } catch (e1) { console.error("[egipto_recreacion] buildPyramidsAndCity:", e1); }
    }

    // Módulo 2 (agente-guardianes): Puerta Monumental de Guardianes + 16 Columnas Estriadas Hipóstilas
    if (typeof mods.buildGuardianGateAndColumns === "function") {
      try {
        var g2 = mods.buildGuardianGateAndColumns(root, ctx);
        if (g2) builtGroups.push(g2);
      } catch (e2) { console.error("[egipto_recreacion] buildGuardianGateAndColumns:", e2); }
    }

    // Módulo 3 (agente-pilono): Gran Pílono Policromado + Disco Solar Alado + 4 Colosos Pintados de Faraón
    if (typeof mods.buildPolychromePylon === "function") {
      try {
        var g3 = mods.buildPolychromePylon(root, ctx);
        if (g3) builtGroups.push(g3);
      } catch (e3) { console.error("[egipto_recreacion] buildPolychromePylon:", e3); }
    }

    // Módulo 4 (agente-eje-esfinge): Gran Esfinge Pintada, Portal Monolítico, Obeliscos, Estanques, Nilo, Felucas y Palmeras
    if (typeof mods.buildSphinxAxis === "function") {
      try {
        var g4 = mods.buildSphinxAxis(root, ctx);
        if (g4) builtGroups.push(g4);
      } catch (e4) { console.error("[egipto_recreacion] buildSphinxAxis:", e4); }
    }

    // Recoger updaters de grupos y de root.userData.egyptUpdaters
    builtGroups.forEach(function (g) {
      if (g && g.userData && typeof g.userData.update === "function") {
        state.updaters.push(g.userData.update);
      }
    });
    if (Array.isArray(root.userData.egyptUpdaters)) {
      root.userData.egyptUpdaters.forEach(function (fn) {
        if (typeof fn === "function" && state.updaters.indexOf(fn) === -1) {
          state.updaters.push(fn);
        }
      });
    }

    // 3) Polvo cálido muy leve a ras de arena
    state.updaters.push(buildSandDust(root));

    // 4) Zonas caminables (meseta completa + calzada en rampa)
    if (h && h.addWalkZone) {
      h.addWalkZone(-130, 80, -110, 110, 0);
      h.addWalkZone(18, 66, -16, 16, 0.04);
      h.addWalkZone(-12, 0, -12, 12, 2.2);
    }

    // 5) CÁMARA EN UN SOLO VUELO CONTINUO SIN CORTES (20 segundos, 0 colisiones con muros/columnas/suelo):
    // Nilo + felucas -> entre palmeras ribereñas -> frente al Gran Pílono y 4 Colosos -> atraviesa portal (z=0) ->
    // nave central de Columnas Estriadas y Puerta de Guardianes -> calzada de chevrones -> rodea Esfinge Pintada -> vista aérea amplia de Guiza
    state.posCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(108, 4.2, -26.0), // 0.00 Bajo sobre el Nilo turquesa junto a las felucas
      new THREE.Vector3(75,  4.4,  -3.2), // 0.14 Entre las palmeras de la ribera (pasillo libre z∈[-5,5])
      new THREE.Vector3(64,  4.8,   0.0), // 0.26 Entre los 2 obeliscos y los 4 Colosos Pintados del Pílono
      new THREE.Vector3(52,  5.0,   0.0), // 0.36 Cruzando el portal del Gran Pílono Policromado
      new THREE.Vector3(34,  4.8,   0.0), // 0.48 Nave central de la Sala Hipóstila de Columnas Estriadas
      new THREE.Vector3(20,  4.6,   0.0), // 0.58 A través de la Puerta Monumental de Guardianes
      new THREE.Vector3(10,  5.6,   0.0), // 0.66 Sobre la calzada ceremonial de chevrones mirando a Keops
      new THREE.Vector3(52,  5.4,  26.5), // 0.78 Rodeando la Gran Esfinge Pintada de frente (nemes azul y oro)
      new THREE.Vector3(84, 28.0,  54.0), // 0.90 Elevación panorámica sobre Guiza
      new THREE.Vector3(124, 62.0, 86.0)  // 1.00 Vista aérea amplia de toda la ciudad de Guiza
    ], false, "catmullrom", 0.5);

    state.lookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(64,  6.5,  -2.0),
      new THREE.Vector3(55,  7.0,   0.0),
      new THREE.Vector3(54,  6.5,   0.0),
      new THREE.Vector3(34,  5.5,   0.0),
      new THREE.Vector3(18,  5.2,   0.0),
      new THREE.Vector3(-12, 8.0,   0.0),
      new THREE.Vector3(-48, 18.0,  0.0),
      new THREE.Vector3(36,  4.6,  22.0),
      new THREE.Vector3(18, 10.0,  10.0),
      new THREE.Vector3(12, 10.0,   6.0)
    ], false, "catmullrom", 0.5);

    applyColorTransition(0);
  }

  /* ==================== HOOKS DEL MOTOR ==================== */
  if (API.on) {
    API.on("onCityEnter", function (civ) {
      if (civ && civ.id === "egypt") {
        state.active = true;
        state.cameraActive = true;
        state.t = 0;
        if (API.setCityPlayMode) API.setCityPlayMode("fly");
        if (API.applyCityTimeOfDay) API.applyCityTimeOfDay("sunset");
        applyColorTransition(0);
        applyCameraAt(0);
      } else {
        state.active = false;
        state.cameraActive = false;
        applyColorTransition(99);
      }
    });

    API.on("onCityExit", function () {
      state.active = false;
      state.cameraActive = false;
      applyColorTransition(99);
    });

    API.on("onTick", function (dt, elapsed, mode) {
      if (mode !== "city" || !state.active) return;
      var activeCiv = API.getActiveCiv ? API.getActiveCiv() : null;
      if (!activeCiv || activeCiv.id !== "egypt") return;

      state.t += dt;
      applyColorTransition(state.t);

      for (var i = 0; i < state.updaters.length; i++) {
        try { state.updaters[i](dt, elapsed); } catch (_) {}
      }

      if (state.cameraActive) {
        applyCameraAt(state.t);
        if (state.t >= state.duration) {
          state.cameraActive = false;
        }
      }
    });
  }

  window.addEventListener("keydown", function (e) {
    if (!state.cameraActive) return;
    var k = (e.key || "").toLowerCase();
    if (k === "w" || k === "a" || k === "s" || k === "d" || k === "arrowup" || k === "arrowdown") {
      state.cameraActive = false;
      applyColorTransition(99);
    }
  });

  /* ==================== API PÚBLICA ==================== */
  window.EgyptReconstruction = {
    build: buildEgyptUnifiedCity
  };

  window.EgyptPilot = {
    getPhase: function () { return state.phase; },
    getDuration: function () { return state.duration; },
    getState: function () {
      return {
        phase: state.phase,
        active: state.active,
        cameraActive: state.cameraActive,
        t: state.t,
        updatersCount: state.updaters.length
      };
    },
    setTime: function (tSec, lockCamera) {
      state.t = clamp(tSec, 0, 999);
      if (lockCamera !== undefined) state.cameraActive = !!lockCamera;
      applyColorTransition(state.t);
      if (state.cameraActive) applyCameraAt(state.t);
    },
    setFullColor: function () {
      applyColorTransition(99);
    },
    replayIntro: function () {
      state.t = 0;
      state.cameraActive = true;
      applyColorTransition(0);
      applyCameraAt(0);
    },
    stopCamera: function () {
      state.cameraActive = false;
      applyColorTransition(99);
    }
  };
})();
