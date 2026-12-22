/* ===== GRAFICOS: MOTOR VISUAL AAA / PLAYSTATION 5 PARA TIERRA CIVILIZACIONES ANTIGUAS 3D ===== */
(function(){
  "use strict";

  var API = window.GameAPI;
  if (!API || !API.THREE){
    console.warn("[graficos] window.GameAPI no disponible.");
    return;
  }

  var THREE = API.THREE;
  var renderer = API.renderer;

  /* ===== GRAFICOS: PRESETS DE CALIDAD (BAJO / MEDIO / ALTO / ULTRA) ===== */
  var QUALITY_STORAGE_KEY = "tca_graphics_quality";
  var QUALITY_PRESETS = {
    bajo: {
      id: "bajo",
      label: "Bajo",
      pixelRatioMax: 1.0,
      shadowMapSize: 1024,
      shadowFrustum: 110,
      postProcess: false,
      bloom: false,
      bloomStrength: 0.0,
      bloomRadius: 0.25,
      bloomThreshold: 2.0,
      cinematic: false,
      chromatic: 0.0,
      grain: 0.0,
      godRays: 0.0,
      vignette: 0.0,
      msaaSamples: 0,
      particleScale: 0.35,
      birdCount: 4,
      grassCount: 0,
      fogMult: 1.0,
      envIntensity: 0.78,
      anisotropy: 2,
      rimLight: false,
      extraDetail: false
    },
    medio: {
      id: "medio",
      label: "Medio",
      pixelRatioMax: 1.25,
      shadowMapSize: 1024,
      shadowFrustum: 105,
      postProcess: true,
      bloom: true,
      bloomStrength: 0.09,
      bloomRadius: 0.28,
      bloomThreshold: 1.9,
      cinematic: true,
      chromatic: 0.0,
      grain: 0.004,
      godRays: 0.08,
      vignette: 0.14,
      msaaSamples: 0,
      particleScale: 0.65,
      birdCount: 8,
      grassCount: 220,
      fogMult: 0.95,
      envIntensity: 0.95,
      anisotropy: 4,
      rimLight: true,
      extraDetail: true
    },
    alto: {
      id: "alto",
      label: "Alto",
      pixelRatioMax: 1.5,
      shadowMapSize: 2048,
      shadowFrustum: 95,
      postProcess: true,
      bloom: true,
      bloomStrength: 0.12,
      bloomRadius: 0.32,
      bloomThreshold: 1.85,
      cinematic: true,
      chromatic: 0.00035,
      grain: 0.005,
      godRays: 0.12,
      vignette: 0.16,
      msaaSamples: 0,
      particleScale: 1.0,
      birdCount: 14,
      grassCount: 520,
      fogMult: 0.9,
      envIntensity: 1.05,
      anisotropy: 8,
      rimLight: true,
      extraDetail: true
    },
    ultra: {
      id: "ultra",
      label: "Ultra",
      pixelRatioMax: 2.0,
      shadowMapSize: 4096,
      shadowFrustum: 90,
      postProcess: true,
      bloom: true,
      bloomStrength: 0.15,
      bloomRadius: 0.36,
      bloomThreshold: 1.8,
      cinematic: true,
      chromatic: 0.0005,
      grain: 0.006,
      godRays: 0.16,
      vignette: 0.18,
      msaaSamples: 0,
      particleScale: 1.3,
      birdCount: 20,
      grassCount: 920,
      fogMult: 0.85,
      envIntensity: 1.15,
      anisotropy: 16,
      rimLight: true,
      extraDetail: true
    }
  };

  var currentQuality = "alto";
  try {
    var savedQ = window.localStorage && window.localStorage.getItem(QUALITY_STORAGE_KEY);
    if (savedQ && QUALITY_PRESETS[savedQ]) currentQuality = savedQ;
  } catch (e) {}

  /* ===== GRAFICOS: ESTADO INTERNO Y TELEMETRÍA ===== */
  var state = {
    composer: null,
    composerRT: null,
    renderPass: null,
    bloomPass: null,
    cinematicPass: null,
    outputPass: null,
    composerSceneRef: null,
    materialsUpgraded: false,
    rimLight: null,
    bounceLight: null,
    gfxCityGroup: null,
    particleSystems: [],
    birds: [],
    waterfoamMeshes: [],
    flameHalos: [],
    enhancedWalkers: [],
    cloudBillboards: [],
    activeParticleCount: 0,
    sunRayMult: 0.6,
    fps: 60,
    frameTimeMs: 16.6,
    _fpsFrames: 0,
    _fpsAccum: 0
  };

  /* ===== GRAFICOS: RECURSOS PROCEDURALES COMPARTIDOS ===== */
  var shared = {
    spriteSoft: null,
    spriteSpark: null,
    spriteCloud: null,
    microStoneNormal: null,
    brushedMetalRough: null,
    waterDetailNormal: null,
    foamTex: null,
    grassGeo: null,
    birdWingGeo: null,
    birdBodyGeo: null
  };

  function seededRand(seed){
    var s = seed || 1337;
    return function(){
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function getMaxAniso(limit){
    var cap = (renderer && renderer.capabilities && renderer.capabilities.getMaxAnisotropy)
      ? renderer.capabilities.getMaxAnisotropy() : 4;
    return Math.max(1, Math.min(cap, limit || 8));
  }

  function ensureSharedTextures(){
    if (shared.spriteSoft) return;

    // 1. Sprite circular suave para polvo, bruma y halos de fuego
    (function(){
      var c = document.createElement("canvas"); c.width = c.height = 128;
      var g = c.getContext("2d");
      var gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
      gr.addColorStop(0.0, "rgba(255,255,255,1.0)");
      gr.addColorStop(0.32, "rgba(255,255,255,0.65)");
      gr.addColorStop(0.7, "rgba(255,255,255,0.16)");
      gr.addColorStop(1.0, "rgba(255,255,255,0.0)");
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      shared.spriteSoft = new THREE.CanvasTexture(c);
      shared.spriteSoft.userData = { _gfxShared: true };
    })();

    // 2. Sprite chispa / destello de oricalco y brasas
    (function(){
      var c = document.createElement("canvas"); c.width = c.height = 64;
      var g = c.getContext("2d");
      var gr = g.createRadialGradient(32, 32, 0, 32, 32, 30);
      gr.addColorStop(0.0, "rgba(255,255,255,1.0)");
      gr.addColorStop(0.22, "rgba(255,244,200,0.9)");
      gr.addColorStop(0.55, "rgba(255,190,90,0.28)");
      gr.addColorStop(1.0, "rgba(255,140,40,0.0)");
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      shared.spriteSpark = new THREE.CanvasTexture(c);
      shared.spriteSpark.userData = { _gfxShared: true };
    })();

    // 3. Textura de nube / neblina volumétrica suave
    (function(){
      var c = document.createElement("canvas"); c.width = 256; c.height = 128;
      var g = c.getContext("2d");
      var rnd = seededRand(8821);
      for (var i = 0; i < 18; i++){
        var cx = 48 + rnd() * 160;
        var cy = 36 + rnd() * 56;
        var r = 28 + rnd() * 44;
        var gr = g.createRadialGradient(cx, cy, 4, cx, cy, r);
        gr.addColorStop(0, "rgba(240,248,255,0.22)");
        gr.addColorStop(0.6, "rgba(230,242,255,0.08)");
        gr.addColorStop(1, "rgba(230,242,255,0.0)");
        g.fillStyle = gr;
        g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
      }
      shared.spriteCloud = new THREE.CanvasTexture(c);
      shared.spriteCloud.userData = { _gfxShared: true };
    })();

    // 4. Micro-normal map procedural para piedra, mármol, arenisca y granito
    (function(){
      var S = 256;
      var c = document.createElement("canvas"); c.width = c.height = S;
      var g = c.getContext("2d");
      var img = g.createImageData(S, S);
      var d = img.data;
      var h = new Float32Array(S * S);
      var rnd = seededRand(31415);
      for (var i = 0; i < S * S; i++){
        h[i] = rnd() * 0.55;
      }
      // Suavizar ligeramente para obtener grano mineral natural
      for (var y = 0; y < S; y++){
        var ym = (y - 1 + S) % S, yp = (y + 1) % S;
        for (var x = 0; x < S; x++){
          var xm = (x - 1 + S) % S, xp = (x + 1) % S;
          var dx = (h[y * S + xp] - h[y * S + xm]) * 2.2;
          var dy = (h[yp * S + x] - h[ym * S + x]) * 2.2;
          var nx = -dx, ny = -dy, nz = 1.0;
          var len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          var idx = (y * S + x) * 4;
          d[idx]     = Math.round(((nx / len) * 0.5 + 0.5) * 255);
          d[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
          d[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
          d[idx + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      var tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(6, 6);
      tex.userData = { _gfxShared: true };
      shared.microStoneNormal = tex;
    })();

    // 5. Mapa de rugosidad cepillada para metales (oro, plata, oricalco, bronce)
    (function(){
      var S = 256;
      var c = document.createElement("canvas"); c.width = c.height = S;
      var g = c.getContext("2d");
      g.fillStyle = "#363636"; g.fillRect(0, 0, S, S);
      var rnd = seededRand(7741);
      for (var i = 0; i < 900; i++){
        var v = 35 + Math.floor(rnd() * 48);
        g.fillStyle = "rgb(" + v + "," + v + "," + v + ")";
        g.fillRect(rnd() * S, rnd() * S, 8 + rnd() * 34, 1 + rnd() * 2);
      }
      var tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3, 3);
      tex.userData = { _gfxShared: true };
      shared.brushedMetalRough = tex;
    })();

    // 6. Normal map de oleaje fino de agua
    (function(){
      var S = 256;
      var c = document.createElement("canvas"); c.width = c.height = S;
      var g = c.getContext("2d");
      var img = g.createImageData(S, S);
      var d = img.data;
      var twoPi = Math.PI * 2;
      for (var y = 0; y < S; y++){
        var v = (y / S) * twoPi;
        for (var x = 0; x < S; x++){
          var u = (x / S) * twoPi;
          var dx = Math.cos(u * 3 + v * 2) * 0.25 + Math.cos(u * 7 - v * 5) * 0.14 + Math.cos(u * 11 + v * 9) * 0.08;
          var dy = Math.sin(u * 2 + v * 4) * 0.25 + Math.sin(u * 6 - v * 8) * 0.14 + Math.sin(u * 9 + v * 13) * 0.08;
          var nx = -dx, ny = -dy, nz = 1.0;
          var len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          var idx = (y * S + x) * 4;
          d[idx]     = Math.round(((nx / len) * 0.5 + 0.5) * 255);
          d[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
          d[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
          d[idx + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      var tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(18, 18);
      tex.userData = { _gfxShared: true };
      shared.waterDetailNormal = tex;
    })();

    // 7. Geometría compartida de matas de hierba (cruz de 2 planos para InstancedMesh)
    (function(){
      var g1 = new THREE.BufferGeometry();
      var verts = new Float32Array([
        // Hoja A
        -0.22, 0.0,  0.0,   0.22, 0.0,  0.0,   0.0, 0.58,  0.04,
        // Hoja B cruzada
         0.0,  0.0, -0.22,  0.0,  0.0,  0.22, -0.04, 0.52, 0.0,
        // Hoja C diagonal
        -0.16, 0.0, -0.14,  0.16, 0.0,  0.14,  0.05, 0.44, -0.05
      ]);
      var norms = new Float32Array([
        0, 0.4, 0.9,  0, 0.4, 0.9,  0, 0.9, 0.4,
        0.9, 0.4, 0,  0.9, 0.4, 0,  0.4, 0.9, 0,
        0.6, 0.5, -0.6, 0.6, 0.5, -0.6, 0, 0.95, 0
      ]);
      g1.setAttribute("position", new THREE.BufferAttribute(verts, 3));
      g1.setAttribute("normal", new THREE.BufferAttribute(norms, 3));
      g1.userData = { _gfxShared: true };
      shared.grassGeo = g1;
    })();
  }

  /* ===== GRAFICOS: SHADER CINEMATOGRÁFICO PERSONALIZADO (POST-PROCESO ESTILO PS5) ===== */
  var CinematicShader = {
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0.0 },
      uVignette: { value: 0.26 },
      uChromatic: { value: 0.00065 },
      uGrain: { value: 0.011 },
      uSunPos: { value: new THREE.Vector2(0.5, 0.75) },
      uSunIntensity: { value: 0.0 },
      uSunColor: { value: new THREE.Color(0xffe0a8) },
      uTintShadow: { value: new THREE.Color(0.95, 0.98, 1.04) },
      uTintHighlight: { value: new THREE.Color(1.03, 1.01, 0.97) },
      uSaturation: { value: 1.08 },
      uContrast: { value: 1.05 }
    },
    vertexShader: [
      "varying vec2 vUv;",
      "void main(){",
      "  vUv = uv;",
      "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
      "}"
    ].join("\n"),
    fragmentShader: [
      "uniform sampler2D tDiffuse;",
      "uniform float uTime;",
      "uniform float uVignette;",
      "uniform float uChromatic;",
      "uniform float uGrain;",
      "uniform vec2 uSunPos;",
      "uniform float uSunIntensity;",
      "uniform vec3 uSunColor;",
      "uniform vec3 uTintShadow;",
      "uniform vec3 uTintHighlight;",
      "uniform float uSaturation;",
      "uniform float uContrast;",
      "varying vec2 vUv;",
      "",
      "float hash12(vec2 p){",
      "  vec3 p3 = fract(vec3(p.xyx) * 0.1031);",
      "  p3 += dot(p3, p3.yzx + 33.33);",
      "  return fract((p3.x + p3.y) * p3.z);",
      "}",
      "",
      "void main(){",
      "  vec2 centered = vUv - 0.5;",
      "  float dist2 = dot(centered, centered);",
      "  vec3 col;",
      "  if (uChromatic > 0.00001){",
      "    vec2 off = centered * dist2 * uChromatic * 4.0;",
      "    col.r = texture2D(tDiffuse, vUv + off).r;",
      "    col.g = texture2D(tDiffuse, vUv).g;",
      "    col.b = texture2D(tDiffuse, vUv - off).b;",
      "  } else {",
      "    col = texture2D(tDiffuse, vUv).rgb;",
      "  }",
      "",
      "  // Halo solar atmosférico sutil (nunca vela la escena)",
      "  if (uSunIntensity > 0.005){",
      "    vec2 dSun = vUv - uSunPos;",
      "    dSun.x *= 1.6;",
      "    float sunDist = length(dSun);",
      "    float halo = exp(-sunDist * 4.2) * 0.16 + exp(-sunDist * 11.0) * 0.12;",
      "    float ang = atan(dSun.y, dSun.x);",
      "    float rays = 0.84 + 0.16 * sin(ang * 10.0 + uTime * 0.18) * cos(ang * 6.0 - uTime * 0.11);",
      "    col += uSunColor * halo * rays * uSunIntensity;",
      "  }",
      "",
      "  // Gradación fílmica por luminancia (sombras limpias y luces sin quemar)",
      "  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));",
      "  vec3 grade = mix(uTintShadow, uTintHighlight, smoothstep(0.08, 0.85, lum));",
      "  col *= grade;",
      "",
      "  // Saturación equilibrada sin explotar valores HDR",
      "  float lum2 = dot(col, vec3(0.2126, 0.7152, 0.0722));",
      "  col = max(mix(vec3(lum2), col, uSaturation), vec3(0.0));",
      "",
      "  // Viñeta cinematográfica sutil",
      "  if (uVignette > 0.001){",
      "    float vig = 1.0 - smoothstep(0.24, 0.96, dist2 * 2.15) * uVignette;",
      "    col *= vig;",
      "  }",
      "",
      "  // Grano fílmico microscópico",
      "  if (uGrain > 0.0001){",
      "    float n = hash12(vUv * vec2(1280.0, 720.0) + fract(uTime * 17.3)) - 0.5;",
      "    col += n * uGrain;",
      "  }",
      "",
      "  gl_FragColor = vec4(col, 1.0);",
      "}"
    ].join("\n")
  };

  /* ===== GRAFICOS: PIPELINE DE POST-PROCESADO (EFFECTCOMPOSER) ===== */
  function disposeComposer(){
    if (state.composer){
      try { if (state.composer.dispose) state.composer.dispose(); } catch (e) {}
      state.composer = null;
    }
    if (state.composerRT){
      try { state.composerRT.dispose(); } catch (e) {}
      state.composerRT = null;
    }
    state.renderPass = null;
    state.bloomPass = null;
    state.cinematicPass = null;
    state.outputPass = null;
    state.composerSceneRef = null;
  }

  function canUsePostProcess(){
    return !!(
      THREE.EffectComposer &&
      THREE.RenderPass &&
      THREE.UnrealBloomPass &&
      THREE.ShaderPass &&
      THREE.OutputPass
    );
  }

  function rebuildComposer(){
    disposeComposer();
    var preset = QUALITY_PRESETS[currentQuality];
    var cityScene = API.getCityScene();
    if (!preset || !preset.postProcess || !canUsePostProcess() || !cityScene){
      API.customRender = null;
      return;
    }

    var w = Math.max(1, window.innerWidth || 1280);
    var h = Math.max(1, window.innerHeight || 720);
    var dpr = Math.min(window.devicePixelRatio || 1, preset.pixelRatioMax);

    try {
      var isWebGL2 = !!(renderer.capabilities && renderer.capabilities.isWebGL2);
      var rtOpts = {
        type: (isWebGL2 && THREE.HalfFloatType) ? THREE.HalfFloatType : THREE.UnsignedByteType
      };
      if (isWebGL2 && preset.msaaSamples > 0){
        rtOpts.samples = preset.msaaSamples;
      }
      state.composerRT = new THREE.WebGLRenderTarget(
        Math.max(1, Math.floor(w * dpr)),
        Math.max(1, Math.floor(h * dpr)),
        rtOpts
      );

      var composer = new THREE.EffectComposer(renderer, state.composerRT);
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);

      var renderPass = new THREE.RenderPass(cityScene, API.cityCamera);
      composer.addPass(renderPass);

      var bloomPass = new THREE.UnrealBloomPass(
        new THREE.Vector2(w, h),
        preset.bloomStrength,
        preset.bloomRadius,
        preset.bloomThreshold
      );
      bloomPass.enabled = !!preset.bloom;
      composer.addPass(bloomPass);

      var cinematicPass = new THREE.ShaderPass(CinematicShader);
      cinematicPass.enabled = !!preset.cinematic;
      composer.addPass(cinematicPass);

      var outputPass = new THREE.OutputPass();
      composer.addPass(outputPass);

      state.composer = composer;
      state.renderPass = renderPass;
      state.bloomPass = bloomPass;
      state.cinematicPass = cinematicPass;
      state.outputPass = outputPass;
      state.composerSceneRef = cityScene;

      syncCinematicUniforms(API.getCityTimeMode() || "noon");

      API.customRender = function(scene, camera, dt){
        if (state.composer && scene === state.composerSceneRef){
          if (state.renderPass) state.renderPass.camera = camera;
          state.composer.render(dt);
        } else {
          renderer.render(scene, camera);
        }
      };
    } catch (err) {
      console.warn("[graficos] Fallback a render directo:", err);
      disposeComposer();
      API.customRender = null;
    }
  }

  function syncCinematicUniforms(timeMode){
    var preset = QUALITY_PRESETS[currentQuality];
    if (!preset) return;

    var timeGrades = {
      noon: {
        bloomMult: 0.75,
        threshold: Math.max(2.0, preset.bloomThreshold + 0.15),
        exposure: 1.02,
        shadow: [0.97, 0.99, 1.02],
        highlight: [1.02, 1.01, 0.98],
        sat: 1.06,
        con: 1.0,
        sunCol: 0xfff2cc,
        sunRayMult: 0.35
      },
      sunset: {
        bloomMult: 0.95,
        threshold: Math.max(1.65, preset.bloomThreshold - 0.10),
        exposure: 1.04,
        shadow: [0.96, 0.91, 1.04],
        highlight: [1.08, 0.98, 0.90],
        sat: 1.10,
        con: 1.0,
        sunCol: 0xff9b4a,
        sunRayMult: 0.55
      },
      dawn: {
        bloomMult: 0.85,
        threshold: Math.max(1.75, preset.bloomThreshold - 0.05),
        exposure: 1.02,
        shadow: [0.95, 0.97, 1.05],
        highlight: [1.05, 0.99, 0.96],
        sat: 1.06,
        con: 1.0,
        sunCol: 0xffd1b3,
        sunRayMult: 0.45
      },
      night: {
        bloomMult: 1.35,
        threshold: 1.15,
        exposure: 1.08,
        shadow: [0.88, 0.94, 1.08],
        highlight: [1.08, 1.00, 0.90],
        sat: 1.05,
        con: 1.0,
        sunCol: 0x7ea6e8,
        sunRayMult: 0.15
      }
    };
    var g = timeGrades[timeMode] || timeGrades.noon;
    renderer.toneMappingExposure = g.exposure;

    if (state.bloomPass){
      // Solo activar bloom en modo noche (cuando el cielo HDR diurno está apagado) para evitar velo blanco sobre la ciudad
      state.bloomPass.enabled = !!(preset.bloom && timeMode === "night");
      state.bloomPass.strength = preset.bloomStrength * g.bloomMult;
      state.bloomPass.radius = preset.bloomRadius;
      state.bloomPass.threshold = g.threshold;
    }
    if (state.cinematicPass && state.cinematicPass.uniforms){
      var u = state.cinematicPass.uniforms;
      state.cinematicPass.enabled = !!preset.cinematic;
      u.uVignette.value = preset.vignette;
      u.uChromatic.value = preset.chromatic;
      u.uGrain.value = preset.grain;
      u.uTintShadow.value.setRGB(g.shadow[0], g.shadow[1], g.shadow[2]);
      u.uTintHighlight.value.setRGB(g.highlight[0], g.highlight[1], g.highlight[2]);
      u.uSaturation.value = g.sat;
      u.uContrast.value = g.con;
      u.uSunColor.value.setHex(g.sunCol);
    }
    state.sunRayMult = g.sunRayMult;
  }

  /* ===== GRAFICOS: MEJORA PBR DE MATERIALES Y TEXTURAS ===== */
  function upgradeMaterials(){
    var MAT = API.getMAT();
    if (!MAT) return;
    ensureSharedTextures();

    var preset = QUALITY_PRESETS[currentQuality];
    var aniso = getMaxAniso(preset.anisotropy);

    // Aplicar filtrado anisotrópico a todas las texturas de MAT
    Object.keys(MAT).forEach(function(key){
      var m = MAT[key];
      if (!m) return;
      ["map", "bumpMap", "roughnessMap", "normalMap"].forEach(function(slot){
        if (m[slot] && m[slot].anisotropy !== undefined){
          m[slot].anisotropy = aniso;
          m[slot].needsUpdate = true;
        }
      });
    });

    if (state.materialsUpgraded){
      // Actualizar solo envMapIntensity según calidad
      applyMaterialEnvIntensity(MAT, preset.envIntensity);
      return;
    }
    state.materialsUpgraded = true;

    // 1. Micro-normal en piedras, mármoles y calizas para textura AAA cercana
    var stoneMats = [
      "whiteLimestone", "marble", "travertine", "graniteRed",
      "incaGranite", "khmerSand", "petraPink", "cobble", "stuccoWhite"
    ];
    stoneMats.forEach(function(k){
      var m = MAT[k];
      if (!m) return;
      if (!m.normalMap){
        m.normalMap = shared.microStoneNormal;
        m.normalScale = new THREE.Vector2(k === "marble" ? 0.14 : 0.28, k === "marble" ? 0.14 : 0.28);
      }
      if (m.bumpScale) m.bumpScale = Math.min(0.14, m.bumpScale * 1.25);
      m.needsUpdate = true;
    });

    // 2. Metales nobles con reflejos reales y brillo cepillado
    if (MAT.gold){
      MAT.gold.roughnessMap = shared.brushedMetalRough;
      MAT.gold.roughness = 0.22;
      MAT.gold.metalness = 0.96;
      MAT.gold.emissive = new THREE.Color(0x241600);
      MAT.gold.emissiveIntensity = 0.12;
      MAT.gold.needsUpdate = true;
    }
    if (MAT.orichalcum){
      MAT.orichalcum.roughnessMap = shared.brushedMetalRough;
      MAT.orichalcum.roughness = 0.18;
      MAT.orichalcum.metalness = 0.95;
      MAT.orichalcum.emissive = new THREE.Color(0x6b2200);
      MAT.orichalcum.emissiveIntensity = 0.58;
      MAT.orichalcum.needsUpdate = true;
    }
    if (MAT.silver){
      MAT.silver.roughnessMap = shared.brushedMetalRough;
      MAT.silver.roughness = 0.18;
      MAT.silver.metalness = 0.94;
      MAT.silver.needsUpdate = true;
    }
    if (MAT.bronze){
      MAT.bronze.roughnessMap = shared.brushedMetalRough;
      MAT.bronze.roughness = 0.28;
      MAT.bronze.metalness = 0.88;
      MAT.bronze.needsUpdate = true;
    }
    if (MAT.obsidian){
      MAT.obsidian.roughness = 0.16;
      MAT.obsidian.metalness = 0.26;
      MAT.obsidian.needsUpdate = true;
    }

    // 3. Agua con reflejos especulares, oleaje fino y profundidad
    if (MAT.waterBlue){
      MAT.waterBlue.normalMap = shared.waterDetailNormal;
      MAT.waterBlue.normalScale = new THREE.Vector2(0.55, 0.55);
      MAT.waterBlue.roughness = 0.07;
      MAT.waterBlue.metalness = 0.28;
      MAT.waterBlue.opacity = 0.92;
      MAT.waterBlue.needsUpdate = true;
    }
    if (MAT.waterTurq){
      MAT.waterTurq.normalMap = shared.waterDetailNormal;
      MAT.waterTurq.normalScale = new THREE.Vector2(0.48, 0.48);
      MAT.waterTurq.roughness = 0.06;
      MAT.waterTurq.metalness = 0.22;
      MAT.waterTurq.opacity = 0.90;
      MAT.waterTurq.emissive = new THREE.Color(0x042b30);
      MAT.waterTurq.emissiveIntensity = 0.25;
      MAT.waterTurq.needsUpdate = true;
    }

    // 4. Cerámicas vidriadas (Babilonia y Tang) con reflejo esmaltado
    ["lapisBrick", "ishtarRelief", "tangTile"].forEach(function(k){
      if (MAT[k]){
        MAT[k].roughness = 0.20;
        MAT[k].needsUpdate = true;
      }
    });

    applyMaterialEnvIntensity(MAT, preset.envIntensity);
  }

  function applyMaterialEnvIntensity(MAT, mult){
    if (!MAT) return;
    Object.keys(MAT).forEach(function(k){
      var m = MAT[k];
      if (!m || m.envMapIntensity === undefined) return;
      if (m.userData && m.userData._baseEnv === undefined){
        m.userData._baseEnv = (k === "gold" || k === "orichalcum" || k === "silver") ? 1.55
          : (k === "waterBlue" || k === "waterTurq") ? 1.65
          : (k === "bronze" || k === "tangTile" || k === "lapisBrick") ? 1.3
          : 0.95;
      }
      var base = (m.userData && m.userData._baseEnv) ? m.userData._baseEnv : 1.0;
      m.envMapIntensity = base * mult;
    });
  }

  /* ===== GRAFICOS: ILUMINACIÓN HDR/PBR, LUZ DE RELLENO Y SOMBRAS ESTABLES ===== */
  function ensureCityLights(){
    var cityScene = API.getCityScene();
    if (!cityScene) return;

    if (!state.rimLight){
      state.rimLight = new THREE.DirectionalLight(0x9ec5ff, 0.55);
      state.rimLight.position.set(-90, 55, -80);
      state.rimLight.castShadow = false;
      cityScene.add(state.rimLight);
    }
    if (!state.bounceLight){
      state.bounceLight = new THREE.DirectionalLight(0xffdfb8, 0.28);
      state.bounceLight.position.set(40, -35, 60);
      state.bounceLight.castShadow = false;
      cityScene.add(state.bounceLight);
    }
  }

  function applyLightingForTime(mode){
    var cityScene = API.getCityScene();
    var sun = API.getCitySunLight();
    var preset = QUALITY_PRESETS[currentQuality];
    if (!cityScene || !sun || !preset) return;

    ensureCityLights();

    // Configurar calidad de sombras del sol
    sun.castShadow = true;
    var targetSize = preset.shadowMapSize;
    if (sun.shadow.mapSize.x !== targetSize || sun.shadow.mapSize.y !== targetSize){
      sun.shadow.mapSize.set(targetSize, targetSize);
      if (sun.shadow.map){
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
    }
    var fr = preset.shadowFrustum;
    sun.shadow.camera.left = -fr;
    sun.shadow.camera.right = fr;
    sun.shadow.camera.top = fr;
    sun.shadow.camera.bottom = -fr;
    sun.shadow.camera.near = 8;
    sun.shadow.camera.far = 360;
    sun.shadow.bias = -0.00038;
    sun.shadow.normalBias = 0.035;
    sun.shadow.camera.updateProjectionMatrix();

    // Intensidad del entorno HDR según hora del día
    var envByTime = { noon: 1.05, sunset: 0.88, dawn: 0.82, night: 0.28 };
    if ("environmentIntensity" in cityScene){
      cityScene.environmentIntensity = (envByTime[mode] || 1.0) * preset.envIntensity;
    }

    // Luz de relleno / contraluz (aproximación GI)
    if (state.rimLight && state.bounceLight){
      state.rimLight.visible = !!preset.rimLight;
      state.bounceLight.visible = !!preset.rimLight;
      var rimCfg = {
        noon:   { c: 0xaad2ff, i: 0.55, bc: 0xffe4be, bi: 0.26 },
        sunset: { c: 0x6f7cc7, i: 0.62, bc: 0xff8c42, bi: 0.36 },
        dawn:   { c: 0xffc6a8, i: 0.52, bc: 0x8ea9d8, bi: 0.24 },
        night:  { c: 0x2c4b82, i: 0.42, bc: 0x4a2a14, bi: 0.16 }
      };
      var rc = rimCfg[mode] || rimCfg.noon;
      state.rimLight.color.setHex(rc.c);
      state.rimLight.intensity = rc.i;
      // Posicionar contraluz opuesta al sol
      state.rimLight.position.set(-sun.position.x * 0.7, Math.max(35, sun.position.y * 0.6), -sun.position.z * 0.7);
      state.bounceLight.color.setHex(rc.bc);
      state.bounceLight.intensity = rc.bi;
    }

    // Ajustar niebla atmosférica nítida y despejada (sin velar la ciudad)
    if (cityScene.fog && cityScene.fog.density !== undefined){
      var baseFogByTime = { noon: 0.0007, sunset: 0.00105, dawn: 0.0010, night: 0.00135 };
      var baseFog = baseFogByTime[mode] || 0.0007;
      cityScene.fog.density = baseFog * preset.fogMult;
    }

    // Cielo despejado y nítido con nubes ligeras
    var sky = API.getCitySky();
    if (sky && sky.material && sky.material.uniforms){
      var u = sky.material.uniforms;
      if (u.cloudCoverage) u.cloudCoverage.value = (mode === "sunset" || mode === "dawn") ? 0.28 : 0.20;
      if (u.cloudDensity) u.cloudDensity.value = (mode === "sunset") ? 0.30 : 0.22;
    }

    syncCinematicUniforms(mode);
  }

  /* ===== GRAFICOS: LIMPIEZA DE RECURSOS GPU ===== */
  function cleanupCityGfx(){
    var cityScene = API.getCityScene();
    if (state.gfxCityGroup){
      state.gfxCityGroup.traverse(function(obj){
        if (obj.geometry && !(obj.geometry.userData && obj.geometry.userData._gfxShared)){
          try { obj.geometry.dispose(); } catch (e) {}
        }
        if (obj.material){
          var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(function(mat){
            if (mat && !(mat.userData && mat.userData._gfxShared)){
              try { mat.dispose(); } catch (e) {}
            }
          });
        }
      });
      if (cityScene) cityScene.remove(state.gfxCityGroup);
      state.gfxCityGroup = null;
    }
    state.particleSystems = [];
    state.birds = [];
    state.waterfoamMeshes = [];
    state.flameHalos = [];
    state.enhancedWalkers = [];
    state.cloudBillboards = [];
    state.activeParticleCount = 0;
  }

  /* ===== GRAFICOS: SISTEMA DE PARTÍCULAS ATMOSFÉRICAS POR CIVILIZACIÓN ===== */
  function createParticleLayer(parent, opts){
    var preset = QUALITY_PRESETS[currentQuality];
    var count = Math.max(12, Math.round((opts.count || 160) * preset.particleScale));
    var pos = new Float32Array(count * 3);
    var col = new Float32Array(count * 3);
    var vel = new Float32Array(count * 3);
    var phase = new Float32Array(count);
    var rnd = seededRand(opts.seed || 1001);
    var cA = new THREE.Color(opts.colorA || 0xffffff);
    var cB = new THREE.Color(opts.colorB || opts.colorA || 0xffffff);
    var tmpC = new THREE.Color();

    var minX = opts.minX !== undefined ? opts.minX : -85;
    var maxX = opts.maxX !== undefined ? opts.maxX : 85;
    var minY = opts.minY !== undefined ? opts.minY : 0.8;
    var maxY = opts.maxY !== undefined ? opts.maxY : 24;
    var minZ = opts.minZ !== undefined ? opts.minZ : -85;
    var maxZ = opts.maxZ !== undefined ? opts.maxZ : 85;

    for (var i = 0; i < count; i++){
      pos[i * 3]     = minX + rnd() * (maxX - minX);
      pos[i * 3 + 1] = minY + rnd() * (maxY - minY);
      pos[i * 3 + 2] = minZ + rnd() * (maxZ - minZ);
      vel[i * 3]     = (opts.vx || 0) + (rnd() - 0.5) * (opts.vSpreadX || 0.6);
      vel[i * 3 + 1] = (opts.vy || 0.2) + (rnd() - 0.5) * (opts.vSpreadY || 0.3);
      vel[i * 3 + 2] = (opts.vz || 0) + (rnd() - 0.5) * (opts.vSpreadZ || 0.6);
      phase[i] = rnd() * Math.PI * 2;
      tmpC.copy(cA).lerp(cB, rnd());
      col[i * 3] = tmpC.r; col[i * 3 + 1] = tmpC.g; col[i * 3 + 2] = tmpC.b;
    }

    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));

    var mat = new THREE.PointsMaterial({
      size: opts.size || 0.7,
      map: opts.spark ? shared.spriteSpark : shared.spriteSoft,
      vertexColors: true,
      transparent: true,
      opacity: opts.opacity !== undefined ? opts.opacity : 0.72,
      depthWrite: false,
      blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      sizeAttenuation: true
    });

    var pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    parent.add(pts);

    state.activeParticleCount += count;
    state.particleSystems.push({
      points: pts,
      pos: pos,
      vel: vel,
      phase: phase,
      count: count,
      bounds: { minX: minX, maxX: maxX, minY: minY, maxY: maxY, minZ: minZ, maxZ: maxZ },
      swirl: opts.swirl || 0.35
    });
  }

  function buildCivParticles(parent, civId){
    // 1. Brasas ascendentes en todos los braseros de la ciudad
    var flames = API.getCityFlames();
    if (flames && flames.length){
      var preset = QUALITY_PRESETS[currentQuality];
      var perBrazier = Math.max(3, Math.round(7 * preset.particleScale));
      var total = Math.min(180, flames.length * perBrazier);
      var pos = new Float32Array(total * 3);
      var col = new Float32Array(total * 3);
      var vel = new Float32Array(total * 3);
      var origins = new Float32Array(total * 3);
      var phase = new Float32Array(total);
      var rnd = seededRand(5512);
      for (var i = 0; i < total; i++){
        var fl = flames[i % flames.length];
        var ox = fl.mesh.position.x, oy = fl.baseY, oz = fl.mesh.position.z;
        origins[i * 3] = ox; origins[i * 3 + 1] = oy; origins[i * 3 + 2] = oz;
        pos[i * 3] = ox + (rnd() - 0.5) * 0.5;
        pos[i * 3 + 1] = oy + rnd() * 3.8;
        pos[i * 3 + 2] = oz + (rnd() - 0.5) * 0.5;
        vel[i * 3] = (rnd() - 0.5) * 0.35;
        vel[i * 3 + 1] = 0.8 + rnd() * 1.1;
        vel[i * 3 + 2] = (rnd() - 0.5) * 0.35;
        phase[i] = rnd() * 6.28;
        col[i * 3] = 1.0; col[i * 3 + 1] = 0.55 + rnd() * 0.35; col[i * 3 + 2] = 0.12;
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      var mat = new THREE.PointsMaterial({
        size: 0.42, map: shared.spriteSpark, vertexColors: true,
        transparent: true, opacity: 0.9, depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      var pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      parent.add(pts);
      state.activeParticleCount += total;
      state.particleSystems.push({
        points: pts, pos: pos, vel: vel, origins: origins, phase: phase,
        count: total, isEmber: true, maxRise: 4.5
      });

      // Halos cálidos suaves alrededor de cada llama
      if (QUALITY_PRESETS[currentQuality].extraDetail){
        var haloMat = new THREE.SpriteMaterial({
          map: shared.spriteSpark,
          color: 0xffa63d,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        });
        flames.forEach(function(fl){
          var sp = new THREE.Sprite(haloMat);
          sp.position.set(fl.mesh.position.x, fl.baseY + 0.1, fl.mesh.position.z);
          sp.scale.set(2.3, 2.3, 1);
          parent.add(sp);
          state.flameHalos.push({ sprite: sp, phase: fl.phase });
        });
      }
    }

    // 2. Capas atmosféricas sutiles por civilización (nunca obstruyen la cámara)
    if (civId === "atlantis"){
      // Destellos finos de oricalco flotando en la Acrópolis
      createParticleLayer(parent, {
        count: 95, seed: 201, spark: true, additive: true, size: 0.32, opacity: 0.62,
        colorA: 0xffaa44, colorB: 0x64f0ff,
        minX: -48, maxX: 48, minY: 2.8, maxY: 22, minZ: -48, maxZ: 48,
        vy: 0.35, swirl: 0.55
      });
      // Rocío localizado solo en las dos cascadas lejanas del norte (x = ±28, z = -104)
      [-28, 28].forEach(function(wx, idx){
        createParticleLayer(parent, {
          count: 28, seed: 210 + idx, spark: false, additive: false, size: 1.25, opacity: 0.22,
          colorA: 0xffffff, colorB: 0xbae6fd,
          minX: wx - 4, maxX: wx + 4, minY: 0.4, maxY: 5.5, minZ: -107, maxZ: -99,
          vy: 0.65, vSpreadY: 0.45, swirl: 0.35
        });
      });
    } else if (civId === "egypt"){
      // Finas motas doradas del desierto (sutiles, sin opacar la vista)
      createParticleLayer(parent, {
        count: 95, seed: 301, spark: false, additive: false, size: 0.34, opacity: 0.26,
        colorA: 0xf6d594, colorB: 0xe8b96a,
        minX: -105, maxX: 75, minY: 1.5, maxY: 18, minZ: -80, maxZ: 80,
        vx: 1.8, vy: 0.06, vz: 0.45, swirl: 0.25
      });
      // Motas solares brillantes sobre el Dromos y el Templo del Valle
      createParticleLayer(parent, {
        count: 55, seed: 302, spark: true, additive: true, size: 0.30, opacity: 0.55,
        colorA: 0xffe484, colorB: 0xffb347,
        minX: -30, maxX: 60, minY: 2.2, maxY: 14, minZ: -35, maxZ: 35,
        vx: 0.4, vy: 0.20, swirl: 0.4
      });
    } else if (civId === "inca"){
      // Rocío fino junto a las fuentes litúrgicas Pacchas (x = 11, z = 4..12)
      createParticleLayer(parent, {
        count: 26, seed: 402, spark: false, additive: false, size: 0.65, opacity: 0.28,
        colorA: 0xffffff, colorB: 0xc2f2ff,
        minX: 9, maxX: 13, minY: 1.0, maxY: 3.5, minZ: 3, maxZ: 14,
        vy: 0.35, swirl: 0.3
      });
      // Polen dorado andino sutil
      createParticleLayer(parent, {
        count: 65, seed: 403, spark: true, additive: true, size: 0.28, opacity: 0.50,
        colorA: 0xffe999, colorB: 0xb7f5a3,
        minX: -48, maxX: 48, minY: 2.2, maxY: 14, minZ: -45, maxZ: 75,
        vx: 0.35, vy: 0.16, swirl: 0.4
      });
    } else if (civId === "changan"){
      // Pétalos de cerezo cayendo suavemente
      createParticleLayer(parent, {
        count: 110, seed: 501, spark: false, additive: false, size: 0.42, opacity: 0.72,
        colorA: 0xffb7d0, colorB: 0xffe6f0,
        minX: -70, maxX: 70, minY: 1.5, maxY: 24, minZ: -55, maxZ: 65,
        vx: 0.65, vy: -0.55, vz: 0.3, swirl: 0.7
      });
    } else if (civId === "maya" || civId === "angkor"){
      // Luciérnagas y esporas doradas selváticas
      createParticleLayer(parent, {
        count: 95, seed: 601, spark: true, additive: true, size: 0.34, opacity: 0.65,
        colorA: 0xd8ff78, colorB: 0xffe066,
        minX: -75, maxX: 75, minY: 1.8, maxY: 16, minZ: -75, maxZ: 75,
        vy: 0.15, swirl: 0.6
      });
    } else if (civId === "babylon" || civId === "petra"){
      // Polvo cálido fino de arenisca
      createParticleLayer(parent, {
        count: 85, seed: 701, spark: false, additive: false, size: 0.36, opacity: 0.25,
        colorA: 0xf4c29f, colorB: 0xffe0b2,
        minX: -70, maxX: 70, minY: 1.5, maxY: 20, minZ: -65, maxZ: 75,
        vx: 1.0, vy: 0.08, vz: 0.3, swirl: 0.3
      });
    } else {
      // Roma, Grecia, Tenochtitlán: motas de luz mediterráneas / brisa lacustre
      createParticleLayer(parent, {
        count: 75, seed: 801, spark: true, additive: true, size: 0.30, opacity: 0.48,
        colorA: 0xfff3cc, colorB: 0xc8e8ff,
        minX: -75, maxX: 75, minY: 2.0, maxY: 18, minZ: -75, maxZ: 75,
        vx: 0.4, vy: 0.15, swirl: 0.4
      });
    }
  }

  /* ===== GRAFICOS: VEGETACIÓN INSTANCIADA (INSTANCEDMESH) ===== */
  function buildInstancedGrass(parent, civId){
    var preset = QUALITY_PRESETS[currentQuality];
    if (!preset || preset.grassCount <= 0) return;

    // Definir zonas verdes por civilización para no invadir mármol ni agua
    var zones = null;
    var grassColor = 0x4b943a;
    if (civId === "atlantis"){
      zones = [
        { type: "ring", rIn: 18.6, rOut: 23.0, y: 2.46 },
        { type: "ring", rIn: 35.0, rOut: 45.0, y: 1.82 }
      ];
      grassColor = 0x3f8f45;
    } else if (civId === "inca"){
      zones = [
        { type: "rect", minX: -44, maxX: 44, minZ: -44, maxZ: 39, y: 1.1 },
        { type: "rect", minX: -42, maxX: 42, minZ: 43, maxZ: 76, y: null } // usa getCityGroundHeight
      ];
      grassColor = 0x4c9638;
    } else if (civId === "egypt"){
      zones = [
        { type: "rect", minX: 52, maxX: 60, minZ: -68, maxZ: 68, y: 0.02 }
      ];
      grassColor = 0x5c9434;
    } else if (civId === "maya" || civId === "angkor" || civId === "aztec"){
      zones = [
        { type: "ring", rIn: 56, rOut: 82, y: 0.05 }
      ];
      grassColor = 0x387d34;
    } else {
      return;
    }

    var count = preset.grassCount;
    if (civId === "egypt") count = Math.round(count * 0.45);

    var grassMat = new THREE.MeshStandardMaterial({
      color: grassColor,
      roughness: 0.82,
      metalness: 0.0,
      side: THREE.DoubleSide
    });
    var inst = new THREE.InstancedMesh(shared.grassGeo, grassMat, count);
    inst.receiveShadow = true;
    inst.castShadow = false;

    var dummy = new THREE.Object3D();
    var rnd = seededRand(9191 + civId.length * 37);
    var col = new THREE.Color();
    var placed = 0;

    for (var i = 0; i < count; i++){
      var z = zones[i % zones.length];
      var px, pz, py;
      if (z.type === "ring"){
        var ang = rnd() * Math.PI * 2;
        var rad = z.rIn + rnd() * (z.rOut - z.rIn);
        px = Math.cos(ang) * rad;
        pz = Math.sin(ang) * rad;
        py = z.y;
      } else {
        px = z.minX + rnd() * (z.maxX - z.minX);
        pz = z.minZ + rnd() * (z.maxZ - z.minZ);
        py = z.y !== null ? z.y : API.getCityGroundHeight(px, pz);
      }
      // Evitar centro de caminos principales o templo central en Inca
      if (civId === "inca" && Math.abs(px) < 4.5 && pz > 38) continue;
      if (civId === "atlantis" && (Math.abs(px) < 4.8 || Math.abs(pz) < 4.8)) continue;

      dummy.position.set(px, py, pz);
      dummy.rotation.set(0, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.14);
      var sc = 0.75 + rnd() * 0.85;
      dummy.scale.set(sc, sc * (0.85 + rnd() * 0.5), sc);
      dummy.updateMatrix();
      inst.setMatrixAt(placed, dummy.matrix);
      col.setHex(grassColor).offsetHSL((rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.08);
      if (inst.setColorAt) inst.setColorAt(placed, col);
      placed++;
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    parent.add(inst);
  }

  /* ===== GRAFICOS: AVES VOLANDO EN EL CIELO ===== */
  function buildSkyBirds(parent, civId){
    var preset = QUALITY_PRESETS[currentQuality];
    var count = preset ? preset.birdCount : 10;
    if (count <= 0) return;

    var birdColor = (civId === "inca") ? 0x1e2228
      : (civId === "egypt" || civId === "petra") ? 0xefe7d6
      : (civId === "atlantis") ? 0xf8fbff
      : 0x3b3630;
    var wingSpan = (civId === "inca") ? 1.55 : 0.95; // Cóndores andinos más grandes

    var mat = new THREE.MeshStandardMaterial({ color: birdColor, roughness: 0.75, side: THREE.DoubleSide });
    var bodyGeo = new THREE.ConeGeometry(0.14 * wingSpan, 0.75 * wingSpan, 5);
    bodyGeo.rotateX(Math.PI / 2);
    var wingGeo = new THREE.BoxGeometry(0.95 * wingSpan, 0.04, 0.32 * wingSpan);
    wingGeo.translate(0.45 * wingSpan, 0, 0);

    var rnd = seededRand(6420 + civId.length * 19);
    for (var i = 0; i < count; i++){
      var g = new THREE.Group();
      var body = new THREE.Mesh(bodyGeo, mat);
      g.add(body);

      var lw = new THREE.Mesh(wingGeo, mat);
      lw.scale.x = -1;
      g.add(lw);
      var rw = new THREE.Mesh(wingGeo, mat);
      g.add(rw);

      parent.add(g);
      state.birds.push({
        group: g,
        lw: lw,
        rw: rw,
        cx: (rnd() - 0.5) * 40,
        cz: (rnd() - 0.5) * 40,
        radius: 26 + rnd() * 58,
        baseY: 22 + rnd() * 24,
        speed: (0.14 + rnd() * 0.16) * (rnd() > 0.5 ? 1 : -1),
        phase: rnd() * Math.PI * 2,
        flapSpeed: (civId === "inca" ? 3.2 : 6.2) + rnd() * 2.2
      });
    }
  }

  /* ===== GRAFICOS: DETALLE ARQUITECTÓNICO Y AMBIENTAL EXTRA ===== */
  function buildCivEnvironmentalPolish(parent, civId){
    var preset = QUALITY_PRESETS[currentQuality];
    if (!preset || !preset.extraDetail) return;

    if (civId === "atlantis"){
      // Espuma luminosa en la base de las dos cascadas y bordes de los anillos
      var foamMat = new THREE.MeshBasicMaterial({
        color: 0xdff8ff, transparent: true, opacity: 0.42, depthWrite: false
      });
      [24.4, 33.7, 46.3, 55.7, 72.3].forEach(function(r, idx){
        var ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.55, r + 0.55, 64), foamMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = -0.02;
        parent.add(ring);
        state.waterfoamMeshes.push({ mesh: ring, baseScale: 1, phase: idx * 1.1 });
      });
      // Estanque de espuma bajo las cascadas norte
      [-28, 28].forEach(function(wx, idx){
        var pool = new THREE.Mesh(new THREE.CircleGeometry(6.8, 24), foamMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(wx, -0.02, -102);
        parent.add(pool);
        state.waterfoamMeshes.push({ mesh: pool, baseScale: 1, phase: idx * 2.0 });
      });
      // Aro sagrado de oricalco brillante alrededor del templo de Poseidón
      var glowMat = new THREE.MeshBasicMaterial({
        color: 0xffa040, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false
      });
      var templeHalo = new THREE.Mesh(new THREE.RingGeometry(17.6, 18.2, 64), glowMat);
      templeHalo.rotation.x = -Math.PI / 2;
      templeHalo.position.set(0, 2.52, 0);
      parent.add(templeHalo);
    } else if (civId === "egypt"){
      // Orilla de espuma suave a lo largo del muelle del Nilo
      var nileFoamMat = new THREE.MeshBasicMaterial({
        color: 0xe6f4ff, transparent: true, opacity: 0.35, depthWrite: false
      });
      var nileStrip = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 340), nileFoamMat);
      nileStrip.rotation.x = -Math.PI / 2;
      nileStrip.position.set(53.4, -0.02, 0);
      parent.add(nileStrip);
      state.waterfoamMeshes.push({ mesh: nileStrip, baseScale: 1, phase: 0.5 });

      // Dunas suaves en el horizonte oeste para profundidad de paisaje
      var duneMat = new THREE.MeshStandardMaterial({ color: 0xdfb97a, roughness: 0.92 });
      [[-135, -75, 48, 14], [-145, 20, 56, 17], [-125, 105, 44, 13]].forEach(function(dn){
        var dune = new THREE.Mesh(new THREE.SphereGeometry(dn[2], 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), duneMat);
        dune.scale.set(1.2, dn[3] / dn[2], 1.8);
        dune.position.set(dn[0], -1.0, dn[1]);
        dune.receiveShadow = true;
        parent.add(dune);
      });
    } else if (civId === "inca"){
      // Nubes andinas lejanas solo en el fondo profundo del cañón del Urubamba (nunca tapan la ciudadela)
      var clMat = new THREE.SpriteMaterial({
        map: shared.spriteCloud,
        color: 0xf2f8ff,
        transparent: true,
        opacity: 0.22,
        depthWrite: false
      });
      var positions = [
        [-88, -14, -108, 48, 16], [88, -12, -112, 52, 16], [0, -16, -135, 62, 18]
      ];
      positions.forEach(function(p, idx){
        var sp = new THREE.Sprite(clMat);
        sp.position.set(p[0], p[1], p[2]);
        sp.scale.set(p[3], p[4], 1);
        parent.add(sp);
        state.cloudBillboards.push({ sprite: sp, baseX: p[0], speed: 0.6 + idx * 0.15, span: 14 });
      });
    }
  }

  /* ===== GRAFICOS: PERSONAJES Y PNJ MEJORADOS CON ANIMACIÓN DE CAMINAR ===== */
  function enhanceCitizens(civId){
    var walkers = API.getCityWalkers();
    if (!walkers || !walkers.length) return;

    var styles = {
      atlantis: { sash: 0xff8c38, head: 0xf7cb45, skin: 0xd4a37d },
      egypt:    { sash: 0x1d5db8, head: 0xf4c44e, skin: 0xc6885b },
      inca:     { sash: 0xc93f2b, head: 0xd99d30, skin: 0xbd7f54 },
      rome:     { sash: 0x9e1c24, head: 0x5c361d, skin: 0xd8a884 },
      greece:   { sash: 0x1c4eb8, head: 0x4b3322, skin: 0xd9aa86 },
      babylon:  { sash: 0x1146a8, head: 0x2b221a, skin: 0xc28658 },
      changan:  { sash: 0xe2aa1e, head: 0x1e1e24, skin: 0xdab08c },
      petra:    { sash: 0xb72c22, head: 0xf5f1e8, skin: 0xc78d62 },
      maya:     { sash: 0x2b8a57, head: 0x1e88b8, skin: 0xb87a4e },
      aztec:    { sash: 0xc93f2b, head: 0x2b8a57, skin: 0xb97b50 },
      angkor:   { sash: 0xf4a428, head: 0x26201c, skin: 0xb87e52 }
    };
    var st = styles[civId] || styles.atlantis;

    var sashMat = new THREE.MeshStandardMaterial({ color: st.sash, roughness: 0.65 });
    var headMat = new THREE.MeshStandardMaterial({ color: st.head, roughness: 0.45, metalness: (civId === "atlantis" || civId === "egypt") ? 0.5 : 0.05 });
    var skinMat = new THREE.MeshStandardMaterial({ color: st.skin, roughness: 0.62 });
    var legMat  = new THREE.MeshStandardMaterial({ color: 0x3a2e25, roughness: 0.85 });

    var armGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.58, 6);
    armGeo.translate(0, -0.26, 0);
    var legGeo = new THREE.CylinderGeometry(0.08, 0.065, 0.62, 6);
    legGeo.translate(0, -0.30, 0);

    walkers.forEach(function(w, idx){
      if (!w || !w.mesh) return;
      if (w.mesh.userData._gfxEnhanced){
        if (w.mesh.userData._gfxLimbs) state.enhancedWalkers.push(w.mesh.userData._gfxLimbs);
        return;
      }
      w.mesh.userData._gfxEnhanced = true;

      var g = w.mesh;
      // Elevar ligeramente el torso/cabeza originales para dar paso a piernas reales
      g.children.forEach(function(ch){
        ch.position.y += 0.14;
      });

      // Hombros / manto de la civilización
      var shoulders = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.22, 10), sashMat);
      shoulders.position.y = 1.32;
      shoulders.castShadow = true;
      g.add(shoulders);

      // Cinturón / banda ceremonial
      var belt = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.275, 0.12, 10), headMat);
      belt.position.y = 0.84;
      g.add(belt);

      // Tocado / corona / sombrero según civilización
      var hat = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.20, 0.14, 10), headMat);
      hat.position.y = 1.72;
      g.add(hat);

      // Brazos articulados
      var lArm = new THREE.Mesh(armGeo, skinMat);
      lArm.position.set(-0.30, 1.34, 0);
      lArm.castShadow = true;
      g.add(lArm);

      var rArm = new THREE.Mesh(armGeo, skinMat);
      rArm.position.set(0.30, 1.34, 0);
      rArm.castShadow = true;
      g.add(rArm);

      // Piernas articuladas
      var lLeg = new THREE.Mesh(legGeo, legMat);
      lLeg.position.set(-0.11, 0.62, 0);
      lLeg.castShadow = true;
      g.add(lLeg);

      var rLeg = new THREE.Mesh(legGeo, legMat);
      rLeg.position.set(0.11, 0.62, 0);
      rLeg.castShadow = true;
      g.add(rLeg);

      var limbEntry = {
        walker: w,
        lArm: lArm,
        rArm: rArm,
        lLeg: lLeg,
        rLeg: rLeg,
        phase: (w.phase || 0) + idx * 0.7
      };
      w.mesh.userData._gfxLimbs = limbEntry;
      state.enhancedWalkers.push(limbEntry);
    });
  }

  /* ===== GRAFICOS: CONSTRUCCIÓN COMPLETA DE ESCENA VISUAL AL ENTRAR EN CIUDAD ===== */
  function setupCityVisuals(civ){
    var cityScene = API.getCityScene();
    if (!cityScene || !civ) return;

    ensureSharedTextures();
    upgradeMaterials();
    cleanupCityGfx();

    state.gfxCityGroup = new THREE.Group();
    state.gfxCityGroup.name = "GFX_CityEnhancements";
    cityScene.add(state.gfxCityGroup);

    buildCivParticles(state.gfxCityGroup, civ.id);
    buildInstancedGrass(state.gfxCityGroup, civ.id);
    buildSkyBirds(state.gfxCityGroup, civ.id);
    buildCivEnvironmentalPolish(state.gfxCityGroup, civ.id);
    enhanceCitizens(civ.id);

    applyLightingForTime(API.getCityTimeMode() || "noon");
    rebuildComposer();
  }

  /* ===== GRAFICOS: BUCLE DE ANIMACIÓN POR FRAME (onTick) ===== */
  var tmpSunVec = new THREE.Vector3();
  var tmpCamDir = new THREE.Vector3();
  var tmpSunDir = new THREE.Vector3();

  function onTick(dt, elapsed, mode){
    // Telemetría FPS suave
    if (dt > 0){
      state._fpsFrames++;
      state._fpsAccum += dt;
      if (state._fpsAccum >= 0.4){
        state.fps = Math.round(state._fpsFrames / state._fpsAccum);
        state.frameTimeMs = +(1000 / Math.max(1, state.fps)).toFixed(1);
        state._fpsFrames = 0;
        state._fpsAccum = 0;
      }
    }

    if (mode !== "city") return;

    // 1. Animar oleaje fino de agua
    if (shared.waterDetailNormal){
      shared.waterDetailNormal.offset.x = (shared.waterDetailNormal.offset.x + dt * 0.032) % 1;
      shared.waterDetailNormal.offset.y = (shared.waterDetailNormal.offset.y + dt * 0.021) % 1;
    }

    // 2. Actualizar uniforms de Shader cinematográfico (tiempo y posición solar para God Rays)
    if (state.cinematicPass && state.cinematicPass.enabled){
      var u = state.cinematicPass.uniforms;
      u.uTime.value = elapsed;

      var sun = API.getCitySunLight();
      var preset = QUALITY_PRESETS[currentQuality];
      if (sun && preset && preset.godRays > 0){
        tmpSunVec.copy(sun.position).normalize().multiplyScalar(500).add(API.cityCamera.position);
        tmpSunDir.copy(sun.position).normalize();
        API.cityCamera.getWorldDirection(tmpCamDir);
        var facing = tmpCamDir.dot(tmpSunDir);
        if (facing > 0.12){
          tmpSunVec.project(API.cityCamera);
          u.uSunPos.value.set(tmpSunVec.x * 0.5 + 0.5, tmpSunVec.y * 0.5 + 0.5);
          u.uSunIntensity.value = Math.pow(Math.max(0, (facing - 0.12) / 0.88), 1.6) * preset.godRays * state.sunRayMult;
        } else {
          u.uSunIntensity.value = 0.0;
        }
      } else {
        u.uSunIntensity.value = 0.0;
      }
    }

    // 3. Parpadeo orgánico de antorchas/braseros y halos
    var fireLights = API.getCityFireLights();
    var timeMode = API.getCityTimeMode();
    if (fireLights && fireLights.length && timeMode !== "noon"){
      var baseFire = timeMode === "night" ? 14.0 : (timeMode === "sunset" ? 3.5 : 2.4);
      for (var fi = 0; fi < fireLights.length; fi++){
        var flick = 1.0 + Math.sin(elapsed * 11.3 + fi * 2.1) * 0.12 + Math.sin(elapsed * 23.7 + fi * 4.3) * 0.06;
        fireLights[fi].intensity = baseFire * flick;
      }
    }
    for (var hi = 0; hi < state.flameHalos.length; hi++){
      var hl = state.flameHalos[hi];
      var sc = 2.1 + Math.sin(elapsed * 13.0 + hl.phase) * 0.35;
      hl.sprite.scale.set(sc, sc, 1);
    }

    // 4. Animar partículas atmosféricas y brasas
    for (var ps = 0; ps < state.particleSystems.length; ps++){
      var sys = state.particleSystems[ps];
      var arr = sys.pos, vel = sys.vel, ph = sys.phase;
      if (sys.isEmber){
        var orig = sys.origins;
        for (var i = 0; i < sys.count; i++){
          var i3 = i * 3;
          arr[i3]     += (vel[i3] + Math.sin(elapsed * 3.0 + ph[i]) * 0.25) * dt;
          arr[i3 + 1] += vel[i3 + 1] * dt;
          arr[i3 + 2] += (vel[i3 + 2] + Math.cos(elapsed * 2.7 + ph[i]) * 0.25) * dt;
          if (arr[i3 + 1] > orig[i3 + 1] + sys.maxRise){
            arr[i3]     = orig[i3] + (Math.sin(elapsed * 7.1 + i) * 0.22);
            arr[i3 + 1] = orig[i3 + 1];
            arr[i3 + 2] = orig[i3 + 2] + (Math.cos(elapsed * 6.3 + i) * 0.22);
          }
        }
      } else {
        var b = sys.bounds;
        var sw = sys.swirl;
        for (var j = 0; j < sys.count; j++){
          var j3 = j * 3;
          arr[j3]     += (vel[j3] + Math.sin(elapsed * 0.9 + ph[j]) * sw) * dt;
          arr[j3 + 1] += (vel[j3 + 1] + Math.cos(elapsed * 0.7 + ph[j]) * (sw * 0.25)) * dt;
          arr[j3 + 2] += (vel[j3 + 2] + Math.cos(elapsed * 0.85 + ph[j]) * sw) * dt;

          if (arr[j3] > b.maxX) arr[j3] = b.minX;
          else if (arr[j3] < b.minX) arr[j3] = b.maxX;
          if (arr[j3 + 1] > b.maxY) arr[j3 + 1] = b.minY;
          else if (arr[j3 + 1] < b.minY) arr[j3 + 1] = b.maxY;
          if (arr[j3 + 2] > b.maxZ) arr[j3 + 2] = b.minZ;
          else if (arr[j3 + 2] < b.minZ) arr[j3 + 2] = b.maxZ;
        }
      }
      sys.points.geometry.attributes.position.needsUpdate = true;
    }

    // 5. Animar aves planeando en el cielo
    for (var bi = 0; bi < state.birds.length; bi++){
      var bd = state.birds[bi];
      var ang = elapsed * bd.speed + bd.phase;
      var nx = bd.cx + Math.cos(ang) * bd.radius;
      var nz = bd.cz + Math.sin(ang) * bd.radius;
      var ny = bd.baseY + Math.sin(elapsed * 0.7 + bd.phase) * 2.4;
      bd.group.position.set(nx, ny, nz);
      var vx = -Math.sin(ang) * bd.speed;
      var vz =  Math.cos(ang) * bd.speed;
      bd.group.rotation.y = Math.atan2(vx, vz);
      var flap = Math.sin(elapsed * bd.flapSpeed + bd.phase) * 0.55;
      bd.lw.rotation.z = -flap;
      bd.rw.rotation.z = flap;
    }

    // 6. Animar caminar de PNJ (brazos y piernas)
    for (var wi = 0; wi < state.enhancedWalkers.length; wi++){
      var ew = state.enhancedWalkers[wi];
      var stride = elapsed * (ew.walker.speed || 0.5) * 9.0 + ew.phase;
      var swing = Math.sin(stride) * 0.42;
      ew.lLeg.rotation.x = swing;
      ew.rLeg.rotation.x = -swing;
      ew.lArm.rotation.x = -swing * 0.75;
      ew.rArm.rotation.x = swing * 0.75;
    }

    // 7. Espuma de agua y nubes andinas deslizándose
    for (var fmi = 0; fmi < state.waterfoamMeshes.length; fmi++){
      var fm = state.waterfoamMeshes[fmi];
      fm.mesh.material.opacity = 0.30 + Math.sin(elapsed * 1.8 + fm.phase) * 0.10;
    }
    for (var ci = 0; ci < state.cloudBillboards.length; ci++){
      var cb = state.cloudBillboards[ci];
      cb.sprite.position.x = cb.baseX + Math.sin(elapsed * 0.08 * cb.speed + ci) * cb.span;
    }
  }

  /* ===== GRAFICOS: MONUMENTOS GLB SOBRE EL GLOBO (blender/generar_monumentos_glb.py) ===== */
  var EARTH_R = 10; // mismo radio que el globo del HTML principal
  var ASENTAMIENTOS = [
    { id: "ur",         lat: 30.9625, lon: 46.1031,  modelo: "Era2_Zigurat",      escala: 0.18, azimut: 0.4 },
    { id: "giza",       lat: 29.9792, lon: 31.1342,  modelo: "Era2_Zigurat",      escala: 0.22, azimut: 0.0 },
    { id: "stonehenge", lat: 51.1789, lon: -1.8262,  modelo: "Era1_Monolito",     escala: 0.15, azimut: 1.1 },
    { id: "atenas",     lat: 37.9715, lon: 23.7257,  modelo: "Era3_Templo",       escala: 0.20, azimut: 1.3 },
    { id: "chichen",    lat: 20.6843, lon: -88.5678, modelo: "Era4_Observatorio", escala: 0.19, azimut: 0.7 }
  ];

  function matrizAsentamiento(a){
    var Y = new THREE.Vector3(0, 1, 0);
    var normal = new THREE.Vector3().setFromSphericalCoords(
      1, THREE.MathUtils.degToRad(90 - a.lat), THREE.MathUtils.degToRad(a.lon + 90));
    var quat = new THREE.Quaternion().setFromUnitVectors(Y, normal)
      .multiply(new THREE.Quaternion().setFromAxisAngle(Y, a.azimut));
    return new THREE.Matrix4().compose(
      normal.multiplyScalar(EARTH_R), quat, new THREE.Vector3(a.escala, a.escala, a.escala));
  }

  // Un InstancedMesh (una draw call) por modelo.
  function desplegarMonumentos(gltf){
    var mat = gltf.scene.children[0].material; // compartido por los cuatro modelos
    [mat.map, mat.normalMap, mat.roughnessMap].forEach(function(t){ t.anisotropy = getMaxAniso(8); });
    gltf.scene.children.forEach(function(base){
      var sitios = ASENTAMIENTOS.filter(function(a){ return a.modelo === base.name; });
      if (!sitios.length) return;
      var inst = new THREE.InstancedMesh(base.geometry, base.material, sitios.length);
      inst.name = base.name;
      inst.userData = base.userData; // era y tipo definidos en Blender
      sitios.forEach(function(a, i){ inst.setMatrixAt(i, matrizAsentamiento(a)); });
      API.globeScene.add(inst);
    });
  }

  new THREE.GLTFLoader().load("assets/monumentos/civilizaciones_modulares.glb", desplegarMonumentos, undefined, function(err){
    // Al abrir el HTML con file:// el navegador bloquea la carga; el juego sigue sin monumentos.
    console.warn("[graficos] Monumentos GLB no cargados (hace falta un servidor HTTP).", err);
  });

  /* ===== GRAFICOS: API PÚBLICA window.GameGraphics ===== */
  function setQuality(level){
    var key = String(level || "alto").toLowerCase();
    if (!QUALITY_PRESETS[key]) key = "alto";
    currentQuality = key;
    var preset = QUALITY_PRESETS[key];

    try {
      if (window.localStorage) window.localStorage.setItem(QUALITY_STORAGE_KEY, key);
    } catch (e) {}

    var dpr = Math.min(window.devicePixelRatio || 1, preset.pixelRatioMax);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth || 1280, window.innerHeight || 720);

    if (API.getMAT()) upgradeMaterials();

    if (API.getActiveMode() === "city" && API.getActiveCiv()){
      setupCityVisuals(API.getActiveCiv());
    } else if (API.getCityScene()){
      applyLightingForTime(API.getCityTimeMode() || "noon");
      rebuildComposer();
    }

    try {
      window.dispatchEvent(new CustomEvent("gamegraphics:quality", { detail: { quality: key, preset: preset } }));
    } catch (e) {}

    return key;
  }

  function getQuality(){
    return currentQuality;
  }

  function getStats(){
    var preset = QUALITY_PRESETS[currentQuality];
    var info = renderer && renderer.info ? renderer.info : null;
    return {
      quality: currentQuality,
      qualityLabel: preset ? preset.label : currentQuality,
      fps: state.fps,
      frameTimeMs: state.frameTimeMs,
      drawCalls: info && info.render ? info.render.calls : 0,
      triangles: info && info.render ? info.render.triangles : 0,
      geometries: info && info.memory ? info.memory.geometries : 0,
      textures: info && info.memory ? info.memory.textures : 0,
      particles: state.activeParticleCount,
      postProcessing: !!(state.composer && preset && preset.postProcess),
      shadowMapSize: preset ? preset.shadowMapSize : 2048,
      pixelRatio: renderer && renderer.getPixelRatio ? renderer.getPixelRatio() : 1
    };
  }

  window.GameGraphics = {
    setQuality: setQuality,
    getQuality: getQuality,
    getStats: getStats,
    getPresets: function(){ return ["bajo", "medio", "alto", "ultra"]; },
    presets: QUALITY_PRESETS
  };

  /* ===== GRAFICOS: REGISTRO DE HOOKS EN window.GameAPI ===== */
  API.on("onCityEnter", function(civ){
    setupCityVisuals(civ);
  });

  API.on("onCityExit", function(){
    cleanupCityGfx();
    disposeComposer();
    API.customRender = null;
    renderer.toneMappingExposure = 1.06;
  });

  API.on("onTimeChange", function(mode){
    applyLightingForTime(mode);
  });

  API.on("onTick", onTick);

  API.on("onResize", function(w, h){
    var preset = QUALITY_PRESETS[currentQuality];
    var dpr = Math.min(window.devicePixelRatio || 1, preset ? preset.pixelRatioMax : 1.5);
    renderer.setPixelRatio(dpr);
    if (state.composer){
      state.composer.setPixelRatio(dpr);
      state.composer.setSize(w, h);
    }
    if (state.bloomPass && state.bloomPass.setSize){
      state.bloomPass.setSize(w, h);
    }
  });

  // Aplicar pixelRatio inicial del preset actual
  setQuality(currentQuality);
})();
