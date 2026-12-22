/* ===== CONFIG: Sistema de Configuración, Audio Procedural, Carga, Pausa y Gamepad ===== */
(function () {
  "use strict";

  var API = window.GameAPI;
  if (!API) {
    console.warn("[Config] window.GameAPI no está disponible.");
    return;
  }

  /* ==================== 1. CONSTANTES Y ALMACENAMIENTO ==================== */
  var STORAGE_KEY = "tierra_civ_config_v1";
  var DEFAULT_KEYS = {
    interact: "e",
    flyToggle: "v",
    compare: "m",
    journal: "j",
    pause: "escape"
  };

  var DEFAULT_SETTINGS = {
    quality: "auto", // auto | bajo | medio | alto | ultra
    resMode: "nativa", // nativa | 4k | dinamica (GameGraphics.setResolutionMode)
    haptics: true,
    masterVol: 0.75,
    musicVol: 0.55,
    sfxVol: 0.80,
    muted: false,
    mouseSens: 1.0,
    lang: "es",
    showFps: false,
    keys: Object.assign({}, DEFAULT_KEYS)
  };

  function safeStorageGet(key) {
    try {
      return window.localStorage ? window.localStorage.getItem(key) : null;
    } catch (_) {
      return null;
    }
  }
  function safeStorageSet(key, val) {
    try {
      if (window.localStorage) window.localStorage.setItem(key, val);
    } catch (_) {}
  }

  function loadSettings() {
    var raw = safeStorageGet(STORAGE_KEY);
    var merged = Object.assign({}, DEFAULT_SETTINGS, { keys: Object.assign({}, DEFAULT_KEYS) });
    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          Object.keys(DEFAULT_SETTINGS).forEach(function (k) {
            if (k === "keys" && parsed.keys && typeof parsed.keys === "object") {
              merged.keys = Object.assign({}, DEFAULT_KEYS, parsed.keys);
            } else if (parsed[k] !== undefined) {
              merged[k] = parsed[k];
            }
          });
        }
      } catch (_) {}
    }
    return merged;
  }

  var settings = loadSettings();
  function saveSettings() {
    safeStorageSet(STORAGE_KEY, JSON.stringify(settings));
  }

  /* ==================== 2. INTERNACIONALIZACIÓN (ES / EN) ==================== */
  var I18N = {
    es: {
      loadingTitle: "Tierra · Civilizaciones Antiguas 3D",
      loadingSub: "Preparando motor gráfico, paisaje sonoro y crónicas históricas…",
      loadingDone: "¡Listo para explorar!",
      pauseTitle: "Juego en Pausa",
      pauseSub: "La exploración 3D está detenida temporalmente",
      btnResume: "▶ Reanudar Exploración",
      btnSettings: "⚙️ Ajustes",
      btnJournal: "📖 Diario de Expedición",
      btnFullscreen: "⛶ Pantalla Completa",
      btnExitFullscreen: "⛶ Salir de Pantalla Completa",
      btnBackGlobe: "🌍 Volver al Planeta",
      settingsTitle: "Ajustes del Juego",
      tabGraphics: "Gráficos",
      tabAudio: "Audio",
      tabControls: "Controles",
      tabSave: "Partida",
      lblQuality: "Calidad Gráfica",
      lblQualityAuto: "Automática",
      lblRes: "Resolución de render",
      rNativa: "Nativa",
      r4k: "4K",
      rDinamica: "Dinámica (auto FPS)",
      lblHaptics: "Vibración del mando",
      qBajo: "Bajo",
      qMedio: "Medio",
      qAlto: "Alto",
      qUltra: "Ultra",
      lblGpuInfo: "Hardware detectado",
      lblShowFps: "Mostrar contador de FPS",
      lblLang: "Idioma de interfaz",
      lblMasterVol: "Volumen Maestro",
      lblMusicVol: "Música y Ambiente",
      lblSfxVol: "Efectos (SFX)",
      lblMute: "Silenciar todo el audio",
      lblTestAudio: "🔊 Probar sonido",
      lblMouseSens: "Sensibilidad del ratón",
      lblKeybinds: "Atajos de teclado (clic para reasignar)",
      lblPressKey: "Pulsa una tecla…",
      lblResetKeys: "Restaurar teclas",
      keyInteract: "Interactuar / Inspeccionar",
      keyFlyToggle: "Alternar A Pie / Vuelo",
      keyCompare: "Comparar Apogeo vs. Hoy",
      keyJournal: "Abrir Diario de Expedición",
      keyPause: "Menú de Pausa",
      lblGamepadHint: "Mando (Gamepad): Stick Izq. mover · Stick Der. cámara · A saltar · X interactuar · Y volar · Start pausa.",
      lblSaveStatus: "Progreso de la campaña",
      lblResetSave: "🗑️ Reiniciar progreso de historia",
      lblResetConfirm: "¿Seguro? Clic de nuevo para confirmar",
      lblResetDone: "Progreso reiniciado correctamente.",
      btnClose: "Cerrar",
      hudSettingsBtn: "⚙️ Ajustes",
      toastGamepadOn: "🎮 Mando conectado",
      toastGamepadOff: "🎮 Mando desconectado",
      toastContextLost: "Se perdió el contexto gráfico WebGL. Intentando recuperar…",
      toastContextRestored: "Contexto gráfico WebGL restaurado."
    },
    en: {
      loadingTitle: "Earth · Ancient Civilizations 3D",
      loadingSub: "Preparing 3D engine, procedural soundscape & historical chronicles…",
      loadingDone: "Ready to explore!",
      pauseTitle: "Game Paused",
      pauseSub: "3D exploration is temporarily paused",
      btnResume: "▶ Resume Exploration",
      btnSettings: "⚙️ Settings",
      btnJournal: "📖 Expedition Journal",
      btnFullscreen: "⛶ Fullscreen",
      btnExitFullscreen: "⛶ Exit Fullscreen",
      btnBackGlobe: "🌍 Return to Planet",
      settingsTitle: "Game Settings",
      tabGraphics: "Graphics",
      tabAudio: "Audio",
      tabControls: "Controls",
      tabSave: "Save Data",
      lblQuality: "Graphics Quality",
      lblQualityAuto: "Automatic",
      lblRes: "Render resolution",
      rNativa: "Native",
      r4k: "4K",
      rDinamica: "Dynamic (auto FPS)",
      lblHaptics: "Gamepad vibration",
      qBajo: "Low",
      qMedio: "Medium",
      qAlto: "High",
      qUltra: "Ultra",
      lblGpuInfo: "Detected Hardware",
      lblShowFps: "Show FPS Counter",
      lblLang: "Interface Language",
      lblMasterVol: "Master Volume",
      lblMusicVol: "Music & Ambience",
      lblSfxVol: "Sound Effects (SFX)",
      lblMute: "Mute all audio",
      lblTestAudio: "🔊 Test sound",
      lblMouseSens: "Mouse Sensitivity",
      lblKeybinds: "Keybindings (click to remap)",
      lblPressKey: "Press a key…",
      lblResetKeys: "Reset keys",
      keyInteract: "Interact / Inspect",
      keyFlyToggle: "Toggle Walk / Fly",
      keyCompare: "Compare Peak vs. Today",
      keyJournal: "Open Expedition Journal",
      keyPause: "Pause Menu",
      lblGamepadHint: "Gamepad: Left Stick move · Right Stick look · A jump · X interact · Y fly · Start pause.",
      lblSaveStatus: "Campaign Progress",
      lblResetSave: "🗑️ Reset Story Progress",
      lblResetConfirm: "Sure? Click again to confirm",
      lblResetDone: "Story progress reset.",
      btnClose: "Close",
      hudSettingsBtn: "⚙️ Settings",
      toastGamepadOn: "🎮 Gamepad connected",
      toastGamepadOff: "🎮 Gamepad disconnected",
      toastContextLost: "WebGL graphics context lost. Attempting recovery…",
      toastContextRestored: "WebGL graphics context restored."
    }
  };

  function t(key) {
    var dict = I18N[settings.lang] || I18N.es;
    return dict[key] !== undefined ? dict[key] : (I18N.es[key] || key);
  }

  /* ==================== 3. DETECCIÓN DE CAPACIDADES WEBGL ==================== */
  function detectHardware() {
    var profile = {
      webgl2: false,
      renderer: "Desconocido",
      vendor: "Desconocido",
      maxTextureSize: 2048,
      cores: (navigator && navigator.hardwareConcurrency) || 4,
      memoryGB: (navigator && navigator.deviceMemory) || 4,
      isTouch: ("ontouchstart" in window) || ((navigator && navigator.maxTouchPoints) > 0),
      recommendedQuality: "medio"
    };

    try {
      var gl = API.renderer && typeof API.renderer.getContext === "function" ? API.renderer.getContext() : null;
      if (gl) {
        profile.webgl2 = (typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext);
        if (typeof gl.getParameter === "function") {
          profile.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
          var ext = typeof gl.getExtension === "function" ? gl.getExtension("WEBGL_debug_renderer_info") : null;
          if (ext) {
            profile.renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || "WebGL");
            profile.vendor = String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) || "");
          } else {
            profile.renderer = String(gl.getParameter(gl.RENDERER) || "WebGL");
          }
        }
      }
    } catch (_) {}

    var rLow = profile.renderer.toLowerCase();
    var isSoftware = /swiftshader|llvmpipe|software|microsoft basic|angle \(microsoft/.test(rLow);
    var isHighEnd = /rtx|rx 6\d\d\d|rx 7\d\d\d|radeon pro|gtx 1080|gtx 1660|apple m[1-4]|geforce rtx/.test(rLow);
    var isIntegrated = /intel|uhd|iris|mali|adreno|powervr|apple gpu/.test(rLow);

    if (isSoftware || !profile.webgl2 || profile.cores <= 2 || profile.memoryGB <= 2) {
      profile.recommendedQuality = "bajo";
    } else if (isHighEnd && profile.maxTextureSize >= 8192 && profile.cores >= 6) {
      profile.recommendedQuality = "ultra";
    } else if (!isIntegrated && profile.maxTextureSize >= 4096 && profile.cores >= 4) {
      profile.recommendedQuality = "alto";
    } else {
      profile.recommendedQuality = "medio";
    }

    return profile;
  }

  var hwProfile = detectHardware();

  function getEffectiveQuality() {
    if (settings.quality === "auto") return hwProfile.recommendedQuality;
    return settings.quality;
  }

  function applyQualitySetting() {
    var q = getEffectiveQuality();
    if (window.GameGraphics && typeof window.GameGraphics.setQuality === "function") {
      try {
        window.GameGraphics.setQuality(q);
      } catch (err) {
        console.warn("[Config] Error aplicando calidad:", err);
      }
    }
    applyResolutionSetting();
    try {
      window.dispatchEvent(new CustomEvent("game:qualitychange", { detail: { quality: q, mode: settings.quality } }));
    } catch (_) {}
  }

  // Resolución de render: nativa | 4k | dinamica (contrato con GameGraphics, ver tablero #12)
  function applyResolutionSetting() {
    var G = window.GameGraphics;
    if (!G || typeof G.setResolutionMode !== "function") return;
    try {
      G.setResolutionMode(settings.resMode);
    } catch (err) {
      console.warn("[Config] Error aplicando resolución:", err);
    }
  }

  // Vibración del mando (Gamepad Haptics), solo si hay mando con actuador
  function rumble(strong, weak, ms) {
    if (!settings.haptics || !navigator || typeof navigator.getGamepads !== "function") return;
    try {
      var pads = navigator.getGamepads() || [];
      for (var i = 0; i < pads.length; i++) {
        var gp = pads[i];
        var act = gp && (gp.vibrationActuator || (gp.hapticActuators && gp.hapticActuators[0]));
        if (act && typeof act.playEffect === "function") {
          act.playEffect("dual-rumble", { duration: ms, strongMagnitude: strong, weakMagnitude: weak });
          return;
        }
      }
    } catch (_) {}
  }

  /* ==================== 4. MOTOR DE AUDIO PROCEDURAL (WEB AUDIO API) ==================== */
  var AudioEngine = (function () {
    var ctx = null;
    var masterGain = null;
    var musicGain = null;
    var sfxGain = null;
    var noiseBuffer = null;
    var ambientNodes = [];
    var melodyTimer = null;
    var currentBiome = null;
    var unlocked = false;

    // Escalas musicales en Hz por civilización/modo
    var SCALES = {
      globe:       [130.81, 196.00, 261.63, 329.63, 392.00, 523.25], // C mayor espacial
      atlantis:    [261.63, 293.66, 329.63, 369.99, 392.00, 440.00, 493.88, 523.25], // Lidio etéreo
      egypt:       [220.00, 233.08, 277.18, 293.66, 329.63, 349.23, 392.00, 440.00], // Frigio dominante
      inca:        [293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25], // Pentatónica andina
      babylon:     [196.00, 207.65, 246.94, 261.63, 293.66, 311.13, 392.00],
      athens:      [246.94, 293.66, 329.63, 369.99, 440.00, 493.88],
      rome:        [196.00, 220.00, 246.94, 293.66, 329.63, 392.00],
      chichen:     [261.63, 311.13, 349.23, 392.00, 466.16, 523.25],
      tenochtitlan:[220.00, 261.63, 293.66, 329.63, 392.00, 440.00],
      angkor:      [261.63, 293.66, 329.63, 392.00, 440.00, 523.25],
      changan:     [293.66, 329.63, 369.99, 440.00, 493.88, 587.33],
      petra:       [220.00, 233.08, 277.18, 293.66, 329.63, 440.00]
    };

    function ensureContext() {
      if (ctx) return true;
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      try {
        ctx = new AudioCtx();
        masterGain = ctx.createGain();
        musicGain = ctx.createGain();
        sfxGain = ctx.createGain();
        musicGain.connect(masterGain);
        sfxGain.connect(masterGain);
        masterGain.connect(ctx.destination);

        // Crear buffer de ruido rosa/marrón de 3 segundos para viento, olas y pasos
        var sr = ctx.sampleRate;
        var len = sr * 3;
        noiseBuffer = ctx.createBuffer(1, len, sr);
        var data = noiseBuffer.getChannelData(0);
        var lastOut = 0;
        for (var i = 0; i < len; i++) {
          var white = Math.random() * 2 - 1;
          data[i] = (lastOut + 0.04 * white) / 1.04;
          lastOut = data[i];
          data[i] *= 2.8;
        }
        updateGains();
        return true;
      } catch (_) {
        return false;
      }
    }

    function updateGains() {
      if (!ctx || !masterGain) return;
      var now = ctx.currentTime;
      var m = settings.muted ? 0 : settings.masterVol;
      masterGain.gain.setTargetAtTime(m, now, 0.06);
      musicGain.gain.setTargetAtTime(settings.musicVol * 0.45, now, 0.08);
      sfxGain.gain.setTargetAtTime(settings.sfxVol * 0.65, now, 0.04);
    }

    function stopAmbient() {
      if (melodyTimer) {
        clearInterval(melodyTimer);
        melodyTimer = null;
      }
      ambientNodes.forEach(function (node) {
        try {
          if (node.stop) node.stop();
          if (node.disconnect) node.disconnect();
        } catch (_) {}
      });
      ambientNodes = [];
    }

    function startAmbient(biome) {
      currentBiome = biome;
      if (!unlocked || !ensureContext()) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(function () {});
      }
      stopAmbient();

      // 1. Capa de ambiente continuo (olas / viento / espacio)
      var noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;

      var filter = ctx.createBiquadFilter();
      var ambGain = ctx.createGain();

      if (biome === "atlantis") {
        // Olas oceánicas con LFO lento
        filter.type = "lowpass";
        filter.frequency.value = 420;
        filter.Q.value = 1.2;
        ambGain.gain.value = 0.28;
        var waveLfo = ctx.createOscillator();
        var waveDepth = ctx.createGain();
        waveLfo.frequency.value = 0.14;
        waveDepth.gain.value = 260;
        waveLfo.connect(waveDepth);
        waveDepth.connect(filter.frequency);
        waveLfo.start();
        ambientNodes.push(waveLfo, waveDepth);
      } else if (biome === "egypt" || biome === "petra" || biome === "mesopotamia") {
        // Viento cálido del desierto
        filter.type = "bandpass";
        filter.frequency.value = 540;
        filter.Q.value = 2.6;
        ambGain.gain.value = 0.22;
        var windLfo = ctx.createOscillator();
        var windDepth = ctx.createGain();
        windLfo.frequency.value = 0.09;
        windDepth.gain.value = 190;
        windLfo.connect(windDepth);
        windDepth.connect(filter.frequency);
        windLfo.start();
        ambientNodes.push(windLfo, windDepth);
      } else if (biome === "inca") {
        // Brisa andina de alta montaña
        filter.type = "bandpass";
        filter.frequency.value = 780;
        filter.Q.value = 3.2;
        ambGain.gain.value = 0.18;
      } else if (biome === "globe") {
        // Espacio profundo + drone cálido
        filter.type = "lowpass";
        filter.frequency.value = 160;
        ambGain.gain.value = 0.14;
      } else {
        // Brisa suave general
        filter.type = "lowpass";
        filter.frequency.value = 360;
        ambGain.gain.value = 0.16;
      }

      noise.connect(filter);
      filter.connect(ambGain);
      ambGain.connect(musicGain);
      noise.start();
      ambientNodes.push(noise, filter, ambGain);

      // 2. Drone armónico sutil
      var scale = SCALES[biome] || SCALES.globe;
      var droneOsc = ctx.createOscillator();
      var droneFilter = ctx.createBiquadFilter();
      var droneGain = ctx.createGain();
      droneOsc.type = biome === "globe" ? "sine" : "triangle";
      droneOsc.frequency.value = scale[0] * 0.5;
      droneFilter.type = "lowpass";
      droneFilter.frequency.value = 260;
      droneGain.gain.value = biome === "globe" ? 0.16 : 0.09;
      droneOsc.connect(droneFilter);
      droneFilter.connect(droneGain);
      droneGain.connect(musicGain);
      droneOsc.start();
      ambientNodes.push(droneOsc, droneFilter, droneGain);

      // 3. Notas generativas suaves por civilización
      var noteInterval = biome === "globe" ? 3600 : (biome === "atlantis" ? 1900 : 2300);
      melodyTimer = setInterval(function () {
        if (!ctx || ctx.state !== "running" || settings.muted || API.paused) return;
        playGenerativeNote(biome, scale);
      }, noteInterval);
    }

    function playGenerativeNote(biome, scale) {
      if (!ctx || !musicGain) return;
      var now = ctx.currentTime;
      var freq = scale[Math.floor(Math.random() * scale.length)];
      var osc = ctx.createOscillator();
      var env = ctx.createGain();
      var lp = ctx.createBiquadFilter();

      if (biome === "atlantis") {
        // Arpa cristalina
        osc.type = "triangle";
        lp.frequency.value = 1800;
        env.gain.setValueAtTime(0.0001, now);
        env.gain.exponentialRampToValueAtTime(0.14, now + 0.03);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
      } else if (biome === "inca") {
        // Quena andina con ataque respirado y vibrato suave
        osc.type = "sine";
        lp.frequency.value = 1400;
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.12, now + 0.25);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);
      } else if (biome === "egypt" || biome === "petra") {
        // Cuerda pulsada tipo laúd/oud
        osc.type = "sawtooth";
        lp.frequency.setValueAtTime(1600, now);
        lp.frequency.exponentialRampToValueAtTime(340, now + 1.4);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.exponentialRampToValueAtTime(0.11, now + 0.02);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
      } else {
        // Pad suave
        osc.type = "sine";
        lp.frequency.value = 1100;
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.10, now + 0.45);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
      }

      osc.frequency.setValueAtTime(freq, now);
      lp.type = "lowpass";
      osc.connect(lp);
      lp.connect(env);
      env.connect(musicGain);
      osc.start(now);
      osc.stop(now + 2.9);
    }

    function playSfx(name) {
      if (name === "relic") rumble(0.7, 0.9, 260);
      else if (name === "interact") rumble(0.3, 0.5, 90);
      else if (name === "jump") rumble(0.15, 0.25, 60);
      if (!unlocked || settings.muted || !ensureContext()) return;
      if (ctx.state === "suspended") ctx.resume().catch(function () {});
      var now = ctx.currentTime;

      if (name === "step") {
        var src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        var flt = ctx.createBiquadFilter();
        flt.type = "lowpass";
        flt.frequency.value = 260 + Math.random() * 140;
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        src.connect(flt);
        flt.connect(g);
        g.connect(sfxGain);
        src.start(now, Math.random() * 2, 0.1);
      } else if (name === "jump") {
        var o = ctx.createOscillator();
        var g2 = ctx.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(150, now);
        o.frequency.exponentialRampToValueAtTime(320, now + 0.14);
        g2.gain.setValueAtTime(0.15, now);
        g2.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        o.connect(g2);
        g2.connect(sfxGain);
        o.start(now);
        o.stop(now + 0.17);
      } else if (name === "click") {
        var o3 = ctx.createOscillator();
        var g3 = ctx.createGain();
        o3.type = "triangle";
        o3.frequency.setValueAtTime(640, now);
        o3.frequency.exponentialRampToValueAtTime(420, now + 0.05);
        g3.gain.setValueAtTime(0.12, now);
        g3.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        o3.connect(g3);
        g3.connect(sfxGain);
        o3.start(now);
        o3.stop(now + 0.065);
      } else if (name === "interact") {
        [523.25, 659.25].forEach(function (f, idx) {
          var oi = ctx.createOscillator();
          var gi = ctx.createGain();
          oi.type = "sine";
          oi.frequency.setValueAtTime(f, now + idx * 0.06);
          gi.gain.setValueAtTime(0.14, now + idx * 0.06);
          gi.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.35);
          oi.connect(gi);
          gi.connect(sfxGain);
          oi.start(now + idx * 0.06);
          oi.stop(now + idx * 0.06 + 0.36);
        });
      } else if (name === "relic") {
        [392.0, 493.88, 587.33, 783.99].forEach(function (f, idx) {
          var or = ctx.createOscillator();
          var gr = ctx.createGain();
          or.type = "triangle";
          or.frequency.setValueAtTime(f, now + idx * 0.08);
          gr.gain.setValueAtTime(0.18, now + idx * 0.08);
          gr.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.85);
          or.connect(gr);
          gr.connect(sfxGain);
          or.start(now + idx * 0.08);
          or.stop(now + idx * 0.08 + 0.9);
        });
      } else if (name === "fire") {
        var fs = ctx.createBufferSource();
        fs.buffer = noiseBuffer;
        var ff = ctx.createBiquadFilter();
        ff.type = "bandpass";
        ff.frequency.value = 1400 + Math.random() * 900;
        var fg = ctx.createGain();
        fg.gain.setValueAtTime(0.05, now);
        fg.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        fs.connect(ff);
        ff.connect(fg);
        fg.connect(sfxGain);
        fs.start(now, Math.random() * 2, 0.06);
      }
    }

    function unlock() {
      if (unlocked) return;
      unlocked = true;
      if (ensureContext()) {
        if (ctx.state === "suspended") ctx.resume().catch(function () {});
        startAmbient(currentBiome || "globe");
      }
    }

    return {
      unlock: unlock,
      startAmbient: startAmbient,
      stopAmbient: stopAmbient,
      updateGains: updateGains,
      playSfx: playSfx
    };
  })();

  ["pointerdown", "keydown", "touchstart"].forEach(function (ev) {
    window.addEventListener(ev, function () { AudioEngine.unlock(); }, { once: true, passive: true });
  });

  window.addEventListener("game:sfx", function (e) {
    if (e && e.detail && e.detail.name) AudioEngine.playSfx(e.detail.name);
  });

  /* ==================== 5. ESTILOS CSS INYECTADOS ==================== */
  function injectStyles() {
    if (document.getElementById("cfg-styles")) return;
    var st = document.createElement("style");
    st.id = "cfg-styles";
    st.textContent = [
      "/* ===== CONFIG UI STYLES ===== */",
      "#cfg-loader{position:fixed;inset:0;z-index:9999;background:radial-gradient(circle at 50% 38%,#121c30 0%,#05080f 75%);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;color:#e8eaed;transition:opacity .55s ease,visibility .55s ease;}",
      "#cfg-loader.hide{opacity:0;visibility:hidden;pointer-events:none;}",
      ".cfg-loader-emblem{width:64px;height:64px;border-radius:50%;border:2px solid rgba(244,196,84,.55);display:grid;place-items:center;font-size:30px;box-shadow:0 0 32px rgba(244,196,84,.25),inset 0 0 18px rgba(138,180,248,.22);animation:cfgPulse 2.2s ease-in-out infinite;}",
      "@keyframes cfgPulse{0%,100%{transform:scale(1);}50%{transform:scale(1.06);}}",
      ".cfg-loader-title{font-size:20px;font-weight:800;letter-spacing:.03em;text-align:center;color:#f4c454;}",
      ".cfg-loader-sub{font-size:12.5px;color:#9aa0a6;text-align:center;max-width:420px;padding:0 16px;}",
      ".cfg-loader-bar-wrap{width:min(340px,80vw);height:6px;border-radius:999px;background:rgba(255,255,255,.1);overflow:hidden;border:1px solid rgba(255,255,255,.08);}",
      ".cfg-loader-bar{height:100%;width:12%;background:linear-gradient(90deg,#1a73e8,#5eead4,#f4c454);border-radius:999px;transition:width .28s ease;}",
      ".cfg-loader-meta{font-family:'IBM Plex Mono',monospace;font-size:10.5px;color:#8ab4f8;opacity:.85;}",
      ".cfg-overlay{position:fixed;inset:0;z-index:200;background:rgba(4,7,14,.74);backdrop-filter:blur(14px);display:none;align-items:center;justify-content:center;padding:16px;}",
      ".cfg-overlay.show{display:flex;}",
      ".cfg-card{width:min(540px,94vw);max-height:88vh;overflow-y:auto;background:rgba(20,24,33,.96);border:1px solid rgba(255,255,255,.14);border-radius:18px;box-shadow:0 18px 60px rgba(0,0,0,.72);color:#e8eaed;padding:20px 22px;display:flex;flex-direction:column;gap:14px;}",
      ".cfg-card-sm{width:min(380px,92vw);}",
      ".cfg-head{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid rgba(255,255,255,.1);padding-bottom:10px;}",
      ".cfg-head h3{margin:0;font-size:18px;font-weight:800;color:#f4c454;}",
      ".cfg-head small{display:block;font-size:11.5px;color:#9aa0a6;margin-top:2px;}",
      ".cfg-x{width:32px;height:32px;border-radius:50%;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:#fff;font-size:14px;}",
      ".cfg-x:hover{background:rgba(255,255,255,.16);}",
      ".cfg-menu-btn{width:100%;padding:12px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#e8eaed;font-size:13.5px;font-weight:700;text-align:left;display:flex;align-items:center;justify-content:space-between;transition:background .15s,border-color .15s,transform .12s;}",
      ".cfg-menu-btn:hover{background:rgba(138,180,248,.16);border-color:#8ab4f8;transform:translateX(2px);}",
      ".cfg-menu-btn.primary{background:linear-gradient(135deg,#1a73e8,#2b86f8);border-color:#8ab4f8;color:#fff;}",
      ".cfg-menu-btn.danger{border-color:rgba(242,139,130,.45);color:#f28b82;}",
      ".cfg-menu-btn.danger:hover{background:rgba(242,139,130,.15);}",
      ".cfg-tabs{display:flex;gap:6px;flex-wrap:wrap;}",
      ".cfg-tab{flex:1;min-width:90px;padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);color:#9aa0a6;font-size:12px;font-weight:700;}",
      ".cfg-tab.active{background:rgba(26,115,232,.28);border-color:#8ab4f8;color:#fff;}",
      ".cfg-panel{display:none;flex-direction:column;gap:12px;}",
      ".cfg-panel.active{display:flex;}",
      ".cfg-row{display:flex;align-items:center;justify-content:space-between;gap:12px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.07);border-radius:12px;padding:10px 12px;}",
      ".cfg-row label{font-size:12.5px;font-weight:600;color:#e8eaed;}",
      ".cfg-row .val{font-family:'IBM Plex Mono',monospace;font-size:11.5px;color:#5eead4;min-width:44px;text-align:right;}",
      ".cfg-q-group{display:flex;gap:5px;flex-wrap:wrap;}",
      ".cfg-q-btn{padding:6px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#d2d6dc;font-size:11.5px;font-weight:700;}",
      ".cfg-q-btn.active{background:#f4c454;color:#141000;border-color:#f4c454;}",
      ".cfg-range{width:160px;accent-color:#5eead4;}",
      ".cfg-hw-box{font-family:'IBM Plex Mono',monospace;font-size:11px;color:#9aa0a6;background:rgba(0,0,0,.28);border:1px solid rgba(255,255,255,.07);border-radius:10px;padding:9px 11px;line-height:1.5;}",
      ".cfg-key-btn{min-width:84px;padding:6px 10px;border-radius:8px;border:1px solid rgba(138,180,248,.45);background:rgba(138,180,248,.12);color:#fff;font-family:'IBM Plex Mono',monospace;font-size:11.5px;font-weight:700;text-transform:uppercase;}",
      ".cfg-key-btn.listening{border-color:#f4c454;background:rgba(244,196,84,.22);color:#f4c454;}",
      "#cfg-fps-badge{position:fixed;bottom:36px;left:50%;transform:translateX(-50%);z-index:160;pointer-events:none;background:rgba(10,14,22,.82);border:1px solid rgba(94,234,212,.35);border-radius:999px;padding:4px 12px;font-family:'IBM Plex Mono',monospace;font-size:11px;color:#5eead4;display:none;backdrop-filter:blur(8px);}",
      "#cfg-fps-badge.show{display:block;}",
      "#cfg-toast{position:fixed;top:68px;left:50%;transform:translateX(-50%) translateY(-10px);z-index:260;pointer-events:none;background:rgba(16,22,34,.94);border:1px solid rgba(244,196,84,.55);border-radius:999px;padding:8px 16px;font-size:12.5px;font-weight:700;color:#f4c454;box-shadow:0 8px 26px rgba(0,0,0,.55);opacity:0;transition:opacity .25s ease,transform .25s ease;}",
      "#cfg-toast.show{opacity:1;transform:translateX(-50%) translateY(0);}"
    ].join("\n");
    document.head.appendChild(st);
  }

  /* ==================== 6. UI: PANTALLA DE CARGA, PAUSA, AJUSTES, FPS Y TOAST ==================== */
  var toastTimer = null;
  function showToast(msg) {
    var el = document.getElementById("cfg-toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove("show");
    }, 2800);
  }

  function createLoader() {
    var el = document.createElement("div");
    el.id = "cfg-loader";
    el.innerHTML =
      '<div class="cfg-loader-emblem">🌍</div>' +
      '<div class="cfg-loader-title" id="cfg-ld-title">' + t("loadingTitle") + '</div>' +
      '<div class="cfg-loader-sub" id="cfg-ld-sub">' + t("loadingSub") + '</div>' +
      '<div class="cfg-loader-bar-wrap"><div class="cfg-loader-bar" id="cfg-ld-bar"></div></div>' +
      '<div class="cfg-loader-meta" id="cfg-ld-meta">WebGL' + (hwProfile.webgl2 ? "2" : "1") + ' · ' + getEffectiveQuality().toUpperCase() + '</div>';
    document.body.appendChild(el);

    var bar = document.getElementById("cfg-ld-bar");
    var sub = document.getElementById("cfg-ld-sub");
    setTimeout(function () { if (bar) bar.style.width = "48%"; }, 120);
    setTimeout(function () {
      if (bar) bar.style.width = "84%";
      applyQualitySetting();
    }, 360);
    setTimeout(function () {
      if (bar) bar.style.width = "100%";
      if (sub) sub.textContent = t("loadingDone");
    }, 620);
    setTimeout(function () {
      el.classList.add("hide");
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 600);
    }, 920);
  }

  var pauseOverlay = null;
  var settingsOverlay = null;
  var fpsBadge = null;
  var remappingAction = null;
  var resetArmed = false;

  function buildModalsAndButtons() {
    // Toast y badge FPS
    var toast = document.createElement("div");
    toast.id = "cfg-toast";
    document.body.appendChild(toast);

    fpsBadge = document.createElement("div");
    fpsBadge.id = "cfg-fps-badge";
    fpsBadge.textContent = "60 FPS";
    document.body.appendChild(fpsBadge);

    // Botón ⚙️ en HUD de ciudad (.game-toolbar)
    var toolbar = document.querySelector("#city-ui .game-toolbar");
    if (toolbar && !document.getElementById("cfg-hud-btn")) {
      var hudBtn = document.createElement("button");
      hudBtn.type = "button";
      hudBtn.id = "cfg-hud-btn";
      hudBtn.className = "g-btn";
      hudBtn.textContent = t("hudSettingsBtn");
      hudBtn.addEventListener("click", function () {
        AudioEngine.playSfx("click");
        openPause();
      });
      toolbar.appendChild(hudBtn);
    }

    // Botón ⚙️ en controles del Globo (.ge-tool-stack)
    var globeTools = document.querySelector("#globe-ui .ge-tool-stack");
    if (globeTools && !document.getElementById("cfg-globe-btn")) {
      var gBtn = document.createElement("button");
      gBtn.type = "button";
      gBtn.id = "cfg-globe-btn";
      gBtn.className = "ge-fab";
      gBtn.title = t("settingsTitle");
      gBtn.textContent = "⚙️";
      gBtn.addEventListener("click", function () {
        AudioEngine.playSfx("click");
        openSettings();
      });
      globeTools.appendChild(gBtn);
    }

    // Modal de Pausa
    pauseOverlay = document.createElement("div");
    pauseOverlay.id = "cfg-pause-overlay";
    pauseOverlay.className = "cfg-overlay";
    pauseOverlay.setAttribute("role", "dialog");
    pauseOverlay.setAttribute("aria-modal", "true");
    pauseOverlay.innerHTML =
      '<div class="cfg-card cfg-card-sm">' +
        '<div class="cfg-head">' +
          '<div><h3 id="cfg-p-title"></h3><small id="cfg-p-sub"></small></div>' +
          '<button type="button" class="cfg-x" id="cfg-p-close" aria-label="Cerrar">✕</button>' +
        '</div>' +
        '<button type="button" class="cfg-menu-btn primary" id="cfg-p-resume"></button>' +
        '<button type="button" class="cfg-menu-btn" id="cfg-p-settings"></button>' +
        '<button type="button" class="cfg-menu-btn" id="cfg-p-journal"></button>' +
        '<button type="button" class="cfg-menu-btn" id="cfg-p-fullscreen"></button>' +
        '<button type="button" class="cfg-menu-btn danger" id="cfg-p-globe"></button>' +
      '</div>';
    document.body.appendChild(pauseOverlay);

    // Modal de Ajustes
    settingsOverlay = document.createElement("div");
    settingsOverlay.id = "cfg-settings-overlay";
    settingsOverlay.className = "cfg-overlay";
    settingsOverlay.setAttribute("role", "dialog");
    settingsOverlay.setAttribute("aria-modal", "true");
    settingsOverlay.innerHTML =
      '<div class="cfg-card">' +
        '<div class="cfg-head">' +
          '<div><h3 id="cfg-s-title"></h3></div>' +
          '<button type="button" class="cfg-x" id="cfg-s-close" aria-label="Cerrar">✕</button>' +
        '</div>' +
        '<div class="cfg-tabs">' +
          '<button type="button" class="cfg-tab active" data-cfg-tab="graphics" id="cfg-tab-graphics"></button>' +
          '<button type="button" class="cfg-tab" data-cfg-tab="audio" id="cfg-tab-audio"></button>' +
          '<button type="button" class="cfg-tab" data-cfg-tab="controls" id="cfg-tab-controls"></button>' +
          '<button type="button" class="cfg-tab" data-cfg-tab="save" id="cfg-tab-save"></button>' +
        '</div>' +
        '<div class="cfg-panel active" data-cfg-panel="graphics">' +
          '<div class="cfg-row" style="flex-direction:column;align-items:stretch;">' +
            '<label id="cfg-lbl-quality"></label>' +
            '<div class="cfg-q-group" id="cfg-q-group">' +
              '<button type="button" class="cfg-q-btn" data-q="auto" id="cfg-q-auto"></button>' +
              '<button type="button" class="cfg-q-btn" data-q="bajo" id="cfg-q-bajo"></button>' +
              '<button type="button" class="cfg-q-btn" data-q="medio" id="cfg-q-medio"></button>' +
              '<button type="button" class="cfg-q-btn" data-q="alto" id="cfg-q-alto"></button>' +
              '<button type="button" class="cfg-q-btn" data-q="ultra" id="cfg-q-ultra"></button>' +
            '</div>' +
          '</div>' +
          '<div class="cfg-row" style="flex-direction:column;align-items:stretch;">' +
            '<label id="cfg-lbl-res"></label>' +
            '<div class="cfg-q-group" id="cfg-res-group">' +
              '<button type="button" class="cfg-q-btn" data-res="nativa" id="cfg-res-nativa"></button>' +
              '<button type="button" class="cfg-q-btn" data-res="4k" id="cfg-res-4k"></button>' +
              '<button type="button" class="cfg-q-btn" data-res="dinamica" id="cfg-res-dinamica"></button>' +
            '</div>' +
          '</div>' +
          '<div class="cfg-row">' +
            '<label for="cfg-chk-fps" id="cfg-lbl-fps"></label>' +
            '<input type="checkbox" id="cfg-chk-fps" />' +
          '</div>' +
          '<div class="cfg-row">' +
            '<label id="cfg-lbl-lang"></label>' +
            '<div class="cfg-q-group">' +
              '<button type="button" class="cfg-q-btn" data-lang="es">ES</button>' +
              '<button type="button" class="cfg-q-btn" data-lang="en">EN</button>' +
            '</div>' +
          '</div>' +
          '<div class="cfg-hw-box" id="cfg-hw-box"></div>' +
        '</div>' +
        '<div class="cfg-panel" data-cfg-panel="audio">' +
          '<div class="cfg-row"><label id="cfg-lbl-mvol"></label><input type="range" class="cfg-range" id="cfg-mvol" min="0" max="100" /><span class="val" id="cfg-mvol-v"></span></div>' +
          '<div class="cfg-row"><label id="cfg-lbl-musvol"></label><input type="range" class="cfg-range" id="cfg-musvol" min="0" max="100" /><span class="val" id="cfg-musvol-v"></span></div>' +
          '<div class="cfg-row"><label id="cfg-lbl-sfxvol"></label><input type="range" class="cfg-range" id="cfg-sfxvol" min="0" max="100" /><span class="val" id="cfg-sfxvol-v"></span></div>' +
          '<div class="cfg-row"><label for="cfg-chk-mute" id="cfg-lbl-mute"></label><input type="checkbox" id="cfg-chk-mute" /></div>' +
          '<button type="button" class="cfg-menu-btn" id="cfg-btn-test-audio"></button>' +
        '</div>' +
        '<div class="cfg-panel" data-cfg-panel="controls">' +
          '<div class="cfg-row"><label id="cfg-lbl-sens"></label><input type="range" class="cfg-range" id="cfg-sens" min="30" max="250" /><span class="val" id="cfg-sens-v"></span></div>' +
          '<div class="cfg-row"><label for="cfg-chk-haptics" id="cfg-lbl-haptics"></label><input type="checkbox" id="cfg-chk-haptics" /></div>' +
          '<div style="font-size:11.5px;color:#9aa0a6;" id="cfg-lbl-keybinds"></div>' +
          '<div id="cfg-keybind-list" style="display:flex;flex-direction:column;gap:6px;"></div>' +
          '<button type="button" class="cfg-menu-btn" id="cfg-btn-reset-keys"></button>' +
          '<div class="cfg-hw-box" id="cfg-gamepad-hint"></div>' +
        '</div>' +
        '<div class="cfg-panel" data-cfg-panel="save">' +
          '<div class="cfg-hw-box" id="cfg-save-status"></div>' +
          '<button type="button" class="cfg-menu-btn danger" id="cfg-btn-reset-save"></button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(settingsOverlay);

    bindUIEvents();
    refreshUITexts();
    syncInputsFromSettings();
  }

  function refreshUITexts() {
    var setTxt = function (id, txt) {
      var el = document.getElementById(id);
      if (el) el.textContent = txt;
    };
    setTxt("cfg-hud-btn", t("hudSettingsBtn"));
    setTxt("cfg-p-title", t("pauseTitle"));
    setTxt("cfg-p-sub", t("pauseSub"));
    setTxt("cfg-p-resume", t("btnResume"));
    setTxt("cfg-p-settings", t("btnSettings"));
    setTxt("cfg-p-journal", t("btnJournal"));
    setTxt("cfg-p-fullscreen", document.fullscreenElement ? t("btnExitFullscreen") : t("btnFullscreen"));
    setTxt("cfg-p-globe", t("btnBackGlobe"));

    setTxt("cfg-s-title", t("settingsTitle"));
    setTxt("cfg-tab-graphics", t("tabGraphics"));
    setTxt("cfg-tab-audio", t("tabAudio"));
    setTxt("cfg-tab-controls", t("tabControls"));
    setTxt("cfg-tab-save", t("tabSave"));

    setTxt("cfg-lbl-quality", t("lblQuality"));
    setTxt("cfg-q-auto", t("lblQualityAuto") + " (" + t("q" + cap(hwProfile.recommendedQuality)) + ")");
    setTxt("cfg-q-bajo", t("qBajo"));
    setTxt("cfg-q-medio", t("qMedio"));
    setTxt("cfg-q-alto", t("qAlto"));
    setTxt("cfg-q-ultra", t("qUltra"));
    setTxt("cfg-lbl-fps", t("lblShowFps"));
    setTxt("cfg-lbl-lang", t("lblLang"));
    setTxt("cfg-lbl-res", t("lblRes"));
    setTxt("cfg-res-nativa", t("rNativa"));
    setTxt("cfg-res-4k", t("r4k"));
    setTxt("cfg-res-dinamica", t("rDinamica"));
    setTxt("cfg-lbl-haptics", t("lblHaptics"));

    var hwBox = document.getElementById("cfg-hw-box");
    if (hwBox) {
      hwBox.textContent =
        t("lblGpuInfo") + ": " + hwProfile.renderer +
        " · WebGL" + (hwProfile.webgl2 ? "2" : "1") +
        " · CPU " + hwProfile.cores + "h · MaxTex " + hwProfile.maxTextureSize;
    }

    setTxt("cfg-lbl-mvol", t("lblMasterVol"));
    setTxt("cfg-lbl-musvol", t("lblMusicVol"));
    setTxt("cfg-lbl-sfxvol", t("lblSfxVol"));
    setTxt("cfg-lbl-mute", t("lblMute"));
    setTxt("cfg-btn-test-audio", t("lblTestAudio"));

    setTxt("cfg-lbl-sens", t("lblMouseSens"));
    setTxt("cfg-lbl-keybinds", t("lblKeybinds"));
    setTxt("cfg-btn-reset-keys", t("lblResetKeys"));
    setTxt("cfg-gamepad-hint", t("lblGamepadHint"));

    renderKeybinds();
    refreshSaveStatus();
  }

  function cap(s) {
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
  }

  function renderKeybinds() {
    var list = document.getElementById("cfg-keybind-list");
    if (!list) return;
    var items = [
      { action: "interact", label: t("keyInteract") },
      { action: "flyToggle", label: t("keyFlyToggle") },
      { action: "compare", label: t("keyCompare") },
      { action: "journal", label: t("keyJournal") },
      { action: "pause", label: t("keyPause") }
    ];
    list.innerHTML = "";
    items.forEach(function (it) {
      var row = document.createElement("div");
      row.className = "cfg-row";
      var lbl = document.createElement("label");
      lbl.textContent = it.label;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cfg-key-btn" + (remappingAction === it.action ? " listening" : "");
      btn.textContent = remappingAction === it.action ? t("lblPressKey") : String(settings.keys[it.action] || "").toUpperCase();
      btn.addEventListener("click", function () {
        remappingAction = it.action;
        renderKeybinds();
      });
      row.appendChild(lbl);
      row.appendChild(btn);
      list.appendChild(row);
    });
  }

  function refreshSaveStatus() {
    var box = document.getElementById("cfg-save-status");
    var rstBtn = document.getElementById("cfg-btn-reset-save");
    if (rstBtn) {
      rstBtn.textContent = resetArmed ? t("lblResetConfirm") : t("lblResetSave");
    }
    if (!box) return;
    if (window.GameStory && typeof window.GameStory.getProgress === "function") {
      try {
        var prog = window.GameStory.getProgress();
        box.textContent = t("lblSaveStatus") + ": " + JSON.stringify(prog);
        return;
      } catch (_) {}
    }
    box.textContent = t("lblSaveStatus") + ": localStorage (" + STORAGE_KEY + ")";
  }

  function syncInputsFromSettings() {
    document.querySelectorAll("#cfg-q-group [data-q]").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-q") === settings.quality);
    });
    document.querySelectorAll("[data-lang]").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-lang") === settings.lang);
    });
    document.querySelectorAll("#cfg-res-group [data-res]").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-res") === settings.resMode);
    });
    var hapChk = document.getElementById("cfg-chk-haptics");
    if (hapChk) hapChk.checked = !!settings.haptics;
    var setVal = function (id, v) { var el = document.getElementById(id); if (el) el.value = v; };
    var setTxt = function (id, v) { var el = document.getElementById(id); if (el) el.textContent = v; };
    var setChk = function (id, v) { var el = document.getElementById(id); if (el) el.checked = !!v; };

    setChk("cfg-chk-fps", settings.showFps);
    if (fpsBadge) fpsBadge.classList.toggle("show", !!settings.showFps);

    setVal("cfg-mvol", Math.round(settings.masterVol * 100));
    setTxt("cfg-mvol-v", Math.round(settings.masterVol * 100) + "%");
    setVal("cfg-musvol", Math.round(settings.musicVol * 100));
    setTxt("cfg-musvol-v", Math.round(settings.musicVol * 100) + "%");
    setVal("cfg-sfxvol", Math.round(settings.sfxVol * 100));
    setTxt("cfg-sfxvol-v", Math.round(settings.sfxVol * 100) + "%");
    setChk("cfg-chk-mute", settings.muted);

    setVal("cfg-sens", Math.round(settings.mouseSens * 100));
    setTxt("cfg-sens-v", settings.mouseSens.toFixed(2) + "x");
    API.mouseSens = settings.mouseSens;
    AudioEngine.updateGains();
  }

  function bindUIEvents() {
    // Tabs
    settingsOverlay.querySelectorAll(".cfg-tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        AudioEngine.playSfx("click");
        var target = tab.getAttribute("data-cfg-tab");
        settingsOverlay.querySelectorAll(".cfg-tab").forEach(function (x) {
          x.classList.toggle("active", x === tab);
        });
        settingsOverlay.querySelectorAll(".cfg-panel").forEach(function (p) {
          p.classList.toggle("active", p.getAttribute("data-cfg-panel") === target);
        });
        if (target === "save") {
          resetArmed = false;
          refreshSaveStatus();
        }
      });
    });

    // Pause buttons
    document.getElementById("cfg-p-close").addEventListener("click", closeAll);
    document.getElementById("cfg-p-resume").addEventListener("click", function () {
      AudioEngine.playSfx("click");
      closeAll();
    });
    document.getElementById("cfg-p-settings").addEventListener("click", function () {
      AudioEngine.playSfx("click");
      pauseOverlay.classList.remove("show");
      openSettings();
    });
    document.getElementById("cfg-p-journal").addEventListener("click", function () {
      AudioEngine.playSfx("click");
      closeAll();
      if (window.GameStory && typeof window.GameStory.openJournal === "function") {
        window.GameStory.openJournal();
      }
    });
    document.getElementById("cfg-p-fullscreen").addEventListener("click", function () {
      AudioEngine.playSfx("click");
      toggleFullscreen();
    });
    document.getElementById("cfg-p-globe").addEventListener("click", function () {
      AudioEngine.playSfx("click");
      closeAll();
      if (API.getActiveMode() === "city") API.exitCityToEarth();
    });

    // Settings close
    document.getElementById("cfg-s-close").addEventListener("click", closeAll);
    settingsOverlay.addEventListener("click", function (e) {
      if (e.target === settingsOverlay) closeAll();
    });
    pauseOverlay.addEventListener("click", function (e) {
      if (e.target === pauseOverlay) closeAll();
    });

    // Quality buttons
    document.getElementById("cfg-q-group").addEventListener("click", function (e) {
      var btn = e.target.closest("[data-q]");
      if (!btn) return;
      AudioEngine.playSfx("click");
      settings.quality = btn.getAttribute("data-q");
      saveSettings();
      syncInputsFromSettings();
      applyQualitySetting();
    });

    // Resolución (nativa / 4K / dinámica) y vibración
    document.getElementById("cfg-res-group").addEventListener("click", function (e) {
      var btn = e.target.closest("[data-res]");
      if (!btn) return;
      AudioEngine.playSfx("click");
      settings.resMode = btn.getAttribute("data-res");
      saveSettings();
      syncInputsFromSettings();
      applyResolutionSetting();
    });
    document.getElementById("cfg-chk-haptics").addEventListener("change", function () {
      settings.haptics = !!this.checked;
      saveSettings();
      if (settings.haptics) rumble(0.5, 0.5, 140);
    });

    // Language buttons
    settingsOverlay.querySelectorAll("[data-lang]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        AudioEngine.playSfx("click");
        settings.lang = btn.getAttribute("data-lang");
        saveSettings();
        refreshUITexts();
        syncInputsFromSettings();
      });
    });

    // FPS checkbox
    document.getElementById("cfg-chk-fps").addEventListener("change", function () {
      settings.showFps = !!this.checked;
      saveSettings();
      syncInputsFromSettings();
    });

    // Volume & Sensitivity sliders
    document.getElementById("cfg-mvol").addEventListener("input", function () {
      settings.masterVol = Number(this.value) / 100;
      saveSettings();
      syncInputsFromSettings();
    });
    document.getElementById("cfg-musvol").addEventListener("input", function () {
      settings.musicVol = Number(this.value) / 100;
      saveSettings();
      syncInputsFromSettings();
    });
    document.getElementById("cfg-sfxvol").addEventListener("input", function () {
      settings.sfxVol = Number(this.value) / 100;
      saveSettings();
      syncInputsFromSettings();
    });
    document.getElementById("cfg-chk-mute").addEventListener("change", function () {
      settings.muted = !!this.checked;
      saveSettings();
      syncInputsFromSettings();
    });
    document.getElementById("cfg-btn-test-audio").addEventListener("click", function () {
      AudioEngine.unlock();
      AudioEngine.playSfx("relic");
    });
    document.getElementById("cfg-sens").addEventListener("input", function () {
      settings.mouseSens = Number(this.value) / 100;
      saveSettings();
      syncInputsFromSettings();
    });

    // Reset keys
    document.getElementById("cfg-btn-reset-keys").addEventListener("click", function () {
      AudioEngine.playSfx("click");
      settings.keys = Object.assign({}, DEFAULT_KEYS);
      remappingAction = null;
      saveSettings();
      renderKeybinds();
    });

    // Reset story save
    document.getElementById("cfg-btn-reset-save").addEventListener("click", function () {
      AudioEngine.playSfx("click");
      if (!resetArmed) {
        resetArmed = true;
        refreshSaveStatus();
        return;
      }
      resetArmed = false;
      if (window.GameStory && typeof window.GameStory.resetSave === "function") {
        window.GameStory.resetSave();
      }
      showToast(t("lblResetDone"));
      refreshSaveStatus();
    });
  }

  function openPause() {
    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
    if (API.getActiveMode() === "city") {
      API.paused = true;
      var jBtn = document.getElementById("cfg-p-journal");
      if (jBtn) jBtn.style.display = (window.GameStory && typeof window.GameStory.openJournal === "function") ? "flex" : "none";
      var gBtn = document.getElementById("cfg-p-globe");
      if (gBtn) gBtn.style.display = "flex";
      refreshUITexts();
      pauseOverlay.classList.add("show");
    } else {
      openSettings();
    }
  }

  function openSettings() {
    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
    if (API.getActiveMode() === "city") API.paused = true;
    resetArmed = false;
    remappingAction = null;
    refreshUITexts();
    syncInputsFromSettings();
    settingsOverlay.classList.add("show");
  }

  function closeAll() {
    remappingAction = null;
    resetArmed = false;
    if (pauseOverlay) pauseOverlay.classList.remove("show");
    if (settingsOverlay) settingsOverlay.classList.remove("show");
    API.paused = false;
  }

  function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(function () {});
        }
      } else if (document.exitFullscreen) {
        document.exitFullscreen().catch(function () {});
      }
    } catch (_) {}
  }

  document.addEventListener("fullscreenchange", function () {
    refreshUITexts();
  });

  /* ==================== 7. TECLADO, PAUSA CON ESC Y REMAPEO ==================== */
  document.addEventListener("keydown", function (e) {
    var k = e.key.toLowerCase();

    // Captura de remapeo activo
    if (remappingAction) {
      e.preventDefault();
      e.stopPropagation();
      settings.keys[remappingAction] = k;
      remappingAction = null;
      saveSettings();
      renderKeybinds();
      AudioEngine.playSfx("click");
      return;
    }

    // Cerrar modales propios o abrir pausa
    if (k === settings.keys.pause || k === "escape") {
      if (settingsOverlay && settingsOverlay.classList.contains("show")) {
        e.preventDefault();
        closeAll();
        return;
      }
      if (pauseOverlay && pauseOverlay.classList.contains("show")) {
        e.preventDefault();
        closeAll();
        return;
      }
      if (API.getActiveMode() === "city") {
        var poiModal = document.getElementById("poi-modal");
        var cmpModal = document.getElementById("compare-modal");
        var modalWasOpen = (poiModal && poiModal.classList.contains("show")) ||
                           (cmpModal && cmpModal.classList.contains("show"));
        if (!modalWasOpen) {
          openPause();
        }
      }
      return;
    }

    if (API.paused || API.getActiveMode() !== "city") return;

    // Sonido de salto en Espacio
    if (k === " " && API.getCityPlayMode() === "walk" && API.playerState.grounded) {
      AudioEngine.playSfx("jump");
    }

    // Ejecutar teclas remapeadas si difieren de la tecla por defecto
    if (k === settings.keys.flyToggle && k !== "v") {
      API.setCityPlayMode(API.getCityPlayMode() === "walk" ? "fly" : "walk");
    } else if (k === settings.keys.compare && k !== "m") {
      API.openCompareModal();
    } else if (k === settings.keys.journal && k !== "j") {
      if (window.GameStory && typeof window.GameStory.openJournal === "function") {
        window.GameStory.openJournal();
      }
    } else if (k === settings.keys.interact && k !== "e") {
      // Simular interacción
      var evt = new KeyboardEvent("keydown", { key: "e", bubbles: true });
      document.dispatchEvent(evt);
    }
  }, true);

  /* ==================== 8. SOPORTE BÁSICO DE GAMEPAD + PASOS + FPS ==================== */
  var lastStepSin = 0;
  var fireSfxTimer = 0;
  var fpsFrames = 0;
  var fpsAccum = 0;
  var gpPrevButtons = [];

  window.addEventListener("gamepadconnected", function () {
    showToast(t("toastGamepadOn"));
  });
  window.addEventListener("gamepaddisconnected", function () {
    showToast(t("toastGamepadOff"));
  });

  function pollGamepad(dt, mode) {
    if (!navigator || typeof navigator.getGamepads !== "function") return;
    var pads = navigator.getGamepads();
    if (!pads) return;
    var gp = null;
    for (var i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i].connected) { gp = pads[i]; break; }
    }
    if (!gp) return;

    var pressed = function (idx) {
      var cur = !!(gp.buttons[idx] && gp.buttons[idx].pressed);
      var prev = !!gpPrevButtons[idx];
      gpPrevButtons[idx] = cur;
      return cur && !prev;
    };

    // Start (9) → Pausa
    if (pressed(9)) {
      if (pauseOverlay.classList.contains("show") || settingsOverlay.classList.contains("show")) closeAll();
      else openPause();
      return;
    }

    if (mode !== "city" || API.paused) return;

    var dead = 0.18;
    var lx = Math.abs(gp.axes[0] || 0) > dead ? gp.axes[0] : 0;
    var ly = Math.abs(gp.axes[1] || 0) > dead ? gp.axes[1] : 0;
    var rx = Math.abs(gp.axes[2] || 0) > dead ? gp.axes[2] : 0;
    var ry = Math.abs(gp.axes[3] || 0) > dead ? gp.axes[3] : 0;

    // Alimentar joystick virtual suavemente si hay entrada de mando
    if (lx !== 0 || ly !== 0) {
      API.playerState.joyX = lx;
      API.playerState.joyY = ly;
    } else if (API.playerState._gpActive) {
      API.playerState.joyX = 0;
      API.playerState.joyY = 0;
    }
    API.playerState._gpActive = (lx !== 0 || ly !== 0);

    // Cámara con stick derecho
    var sens = API.mouseSens || 1.0;
    if (rx !== 0) API.playerState.yaw -= rx * 2.2 * sens * dt;
    if (ry !== 0) {
      API.playerState.pitch = Math.max(-1.25, Math.min(1.25, API.playerState.pitch - ry * 1.7 * sens * dt));
    }

    // LB/RB (4/5) → Sprint
    API.playerState.runBtn = !!((gp.buttons[4] && gp.buttons[4].pressed) || (gp.buttons[5] && gp.buttons[5].pressed));

    // A (0) → Saltar
    if (pressed(0) && API.getCityPlayMode() === "walk" && API.playerState.grounded) {
      API.playerState.vy = 8.4;
      API.playerState.grounded = false;
      AudioEngine.playSfx("jump");
    }
    // X (2) → Interactuar
    if (pressed(2)) {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "e", bubbles: true }));
    }
    // Y (3) → Vuelo / A pie
    if (pressed(3)) {
      API.setCityPlayMode(API.getCityPlayMode() === "walk" ? "fly" : "walk");
    }
  }

  /* ==================== 9. HOOKS DE GAMEAPI Y MANEJO DE CONTEXTO WEBGL ==================== */
  API.on("onCityEnter", function (civ) {
    AudioEngine.startAmbient(civ ? civ.id : "globe");
    applyQualitySetting();
  });

  API.on("onCityExit", function () {
    closeAll();
    AudioEngine.startAmbient("globe");
  });

  API.on("onPOIModal", function () {
    AudioEngine.playSfx("interact");
  });

  API.on("onTick", function (dt, elapsed, mode) {
    // Contador FPS
    if (settings.showFps && fpsBadge) {
      fpsFrames++;
      fpsAccum += dt;
      if (fpsAccum >= 0.45) {
        var fps = Math.round(fpsFrames / fpsAccum);
        var qLbl = getEffectiveQuality().toUpperCase();
        var extra = "";
        if (window.GameGraphics && typeof window.GameGraphics.getStats === "function") {
          try {
            var st = window.GameGraphics.getStats();
            var dc = st ? (st.drawCalls !== undefined ? st.drawCalls : st.calls) : undefined;
            if (dc !== undefined) extra = " · DC " + dc;
          } catch (_) {}
        }
        fpsBadge.textContent = fps + " FPS · " + qLbl + extra;
        fpsFrames = 0;
        fpsAccum = 0;
      }
    }

    // Pasos sincronizados con walkPhase y fuego cercano en modo ciudad
    if (mode === "city" && !API.paused) {
      if (API.getCityPlayMode() === "walk" && API.playerState.grounded) {
        var curSin = Math.sin(API.playerState.walkPhase || 0);
        if (lastStepSin <= 0 && curSin > 0) {
          AudioEngine.playSfx("step");
        }
        lastStepSin = curSin;
      }

      // Crepitar de braseros cercanos
      fireSfxTimer += dt;
      if (fireSfxTimer > 0.35) {
        fireSfxTimer = 0;
        var fires = API.getCityFireLights ? API.getCityFireLights() : [];
        for (var i = 0; i < fires.length; i++) {
          var fl = fires[i];
          if (fl && fl.position) {
            var d = Math.hypot(fl.position.x - API.playerState.x, fl.position.z - API.playerState.z);
            if (d < 9.5) {
              if (Math.random() < 0.45) AudioEngine.playSfx("fire");
              break;
            }
          }
        }
      }
    }

    pollGamepad(dt, mode);
  });

  // Manejo amigable de pérdida de contexto WebGL
  if (API.renderer && API.renderer.domElement) {
    API.renderer.domElement.addEventListener("webglcontextlost", function (e) {
      e.preventDefault();
      showToast(t("toastContextLost"));
    });
    API.renderer.domElement.addEventListener("webglcontextrestored", function () {
      showToast(t("toastContextRestored"));
      applyQualitySetting();
    });
  }

  /* ==================== 10. INICIALIZACIÓN Y API PÚBLICA ==================== */
  injectStyles();
  createLoader();
  buildModalsAndButtons();
  applyQualitySetting();

  window.GameConfig = {
    openSettings: openSettings,
    openPause: openPause,
    closeAll: closeAll,
    getSettings: function () { return Object.assign({}, settings, { keys: Object.assign({}, settings.keys) }); },
    setSetting: function (key, val) {
      if (key in DEFAULT_SETTINGS) {
        settings[key] = val;
        saveSettings();
        syncInputsFromSettings();
        if (key === "quality") applyQualitySetting();
        if (key === "lang") refreshUITexts();
      }
    },
    setLanguage: function (lang) {
      if (I18N[lang]) {
        settings.lang = lang;
        saveSettings();
        refreshUITexts();
        syncInputsFromSettings();
      }
    },
    playSfx: function (name) { AudioEngine.playSfx(name); },
    getHardwareProfile: function () { return Object.assign({}, hwProfile); },
    toggleFullscreen: toggleFullscreen
  };
})();
