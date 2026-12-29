/* ===== GRAFICOS: MOTOR HIPERREALISTA ESTILO PLAYSTATION 5 / UNREAL ENGINE 5 =====
 * - HDRI Sky/Sun/Ground Baking en tiempo real (PMREMGenerator)
 * - Agua física GLSL (olas multi-octava, Fresnel de Schlick, reflejo solar GGX, cáusticas y espuma)
 * - Cascadas GLSL animadas + Fuego volumétrico GLSL en braseros + Estandartes ondeando al viento
 * - Texturas PBR fotogramétricas procedurales (512-1024px + Normal Map Sobel + Roughness + AO)
 * - Cordilleras y dunas 3D esculpidas con SimplexNoise (reemplaza conos simples)
 * - Cúpula de nubes volumétricas FBM GLSL + Luna realista nocturna + Rayos de sol volumétricos 3D
 * - Riqueza monumental por civilización (Atlántida, Antiguo Egipto, Machu Picchu y otras 8)
 * - Post-procesado fílmico nítido (Unsharp Mask 4K + Gradación ACES + Bloom nocturno selectivo)
 */
(function(){
  "use strict";

  var API = window.GameAPI;
  if (!API || !API.THREE){
    console.warn("[graficos] window.GameAPI no disponible.");
    return;
  }

  var THREE = API.THREE;
  var renderer = API.renderer;

  /* ==================== 1. PRESETS DE CALIDAD (BAJO / MEDIO / ALTO / ULTRA) ==================== */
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
      sharpen: 0.0,
      chromatic: 0.0,
      grain: 0.0,
      vignette: 0.0,
      waterShader: true,
      cloudDome: false,
      sunShafts: false,
      mountainSegs: 28,
      particleScale: 0.35,
      birdCount: 4,
      grassCount: 0,
      fogMult: 1.0,
      envIntensity: 0.85,
      anisotropy: 2,
      rimLight: false,
      extraDetail: false
    },
    medio: {
      id: "medio",
      label: "Medio",
      pixelRatioMax: 1.25,
      shadowMapSize: 2048,
      shadowFrustum: 105,
      postProcess: true,
      bloom: true,
      bloomStrength: 0.14,
      bloomRadius: 0.30,
      bloomThreshold: 1.45,
      cinematic: true,
      sharpen: 0.22,
      chromatic: 0.0,
      grain: 0.003,
      vignette: 0.13,
      waterShader: true,
      cloudDome: true,
      sunShafts: true,
      mountainSegs: 44,
      particleScale: 0.65,
      birdCount: 8,
      grassCount: 380,
      fogMult: 0.95,
      envIntensity: 1.0,
      anisotropy: 4,
      rimLight: true,
      extraDetail: true
    },
    alto: {
      id: "alto",
      label: "Alto",
      pixelRatioMax: 1.5,
      shadowMapSize: 2048,
      shadowFrustum: 96,
      postProcess: true,
      bloom: true,
      bloomStrength: 0.18,
      bloomRadius: 0.34,
      bloomThreshold: 1.35,
      cinematic: true,
      sharpen: 0.32,
      chromatic: 0.00025,
      grain: 0.004,
      vignette: 0.15,
      waterShader: true,
      cloudDome: true,
      sunShafts: true,
      mountainSegs: 64,
      particleScale: 1.0,
      birdCount: 14,
      grassCount: 950,
      fogMult: 0.90,
      envIntensity: 1.12,
      anisotropy: 8,
      rimLight: true,
      extraDetail: true
    },
    ultra: {
      id: "ultra",
      label: "Ultra",
      pixelRatioMax: 2.0,
      shadowMapSize: 4096,
      shadowFrustum: 92,
      postProcess: true,
      bloom: true,
      bloomStrength: 0.22,
      bloomRadius: 0.38,
      bloomThreshold: 1.28,
      cinematic: true,
      sharpen: 0.40,
      chromatic: 0.00038,
      grain: 0.0045,
      vignette: 0.17,
      waterShader: true,
      cloudDome: true,
      sunShafts: true,
      mountainSegs: 84,
      particleScale: 1.35,
      birdCount: 20,
      grassCount: 1650,
      fogMult: 0.85,
      envIntensity: 1.24,
      anisotropy: 16,
      rimLight: true,
      extraDetail: true
    }
  };

  var currentQuality = "alto";
  var RES_MODE_KEY = "tca_graphics_res_mode";
  var resolutionMode = "nativa"; // "nativa" | "4k" | "dinamica"
  var customPixelRatioMax = null;
  var dynamicDprScale = 1.0;
  var dynamicAdaptAccum = 0;

  try {
    var savedQ = window.localStorage && window.localStorage.getItem(QUALITY_STORAGE_KEY);
    if (savedQ && QUALITY_PRESETS[savedQ]) currentQuality = savedQ;
    var savedRes = window.localStorage && window.localStorage.getItem(RES_MODE_KEY);
    if (savedRes === "nativa" || savedRes === "4k" || savedRes === "dinamica") resolutionMode = savedRes;
  } catch (e) {}

  function computeEffectiveDpr(){
    var preset = QUALITY_PRESETS[currentQuality] || QUALITY_PRESETS.alto;
    var baseMax = customPixelRatioMax !== null ? customPixelRatioMax : preset.pixelRatioMax;
    var nativeDpr = Math.max(1, window.devicePixelRatio || 1);
    var w = Math.max(320, window.innerWidth || 1280);
    if (resolutionMode === "4k"){
      var target4k = Math.min(3.0, Math.max(nativeDpr, 3840 / w));
      return Math.min(3.0, customPixelRatioMax !== null ? Math.min(target4k, customPixelRatioMax) : target4k);
    }
    if (resolutionMode === "dinamica"){
      return Math.max(0.65, Math.min(baseMax, nativeDpr * dynamicDprScale));
    }
    return Math.min(nativeDpr, baseMax);
  }

  function applyRenderResolution(){
    var w = Math.max(1, window.innerWidth || 1280);
    var h = Math.max(1, window.innerHeight || 720);
    var dpr = computeEffectiveDpr();
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    if (state.composer){
      state.composer.setPixelRatio(dpr);
      state.composer.setSize(w, h);
    }
    if (state.bloomPass && state.bloomPass.setSize) state.bloomPass.setSize(w, h);
    if (state.cinematicPass && state.cinematicPass.uniforms){
      state.cinematicPass.uniforms.uResolution.value.set(Math.floor(w * dpr), Math.floor(h * dpr));
    }
  }

  /* ==================== 2. ESTADO INTERNO Y RECURSOS COMPARTIDOS ==================== */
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
    skyEnvCache: {},
    waterUniforms: [],
    waterfallUniforms: [],
    fireUniforms: [],
    bannerUniforms: [],
    sunShaftMeshes: [],
    cloudDomeMat: null,
    cloudDomeMesh: null,
    moonGroup: null,
    crystalRings: [],
    particleSystems: [],
    birds: [],
    waterfoamMeshes: [],
    flameHalos: [],
    enhancedWalkers: [],
    grassMatRef: null,
    activeParticleCount: 0,
    fps: 60,
    frameTimeMs: 16.6,
    _fpsFrames: 0,
    _fpsAccum: 0
  };

  var shared = {
    built: false,
    spriteSoft: null,
    spriteSpark: null,
    spriteSmoke: null,
    marbleSet: null,
    limestoneSet: null,
    turfSet: null,
    barkSet: null,
    incaSet: null,
    sandSet: null,
    metalFiligreeNorm: null,
    brushedMetalRough: null,
    plasterNorm: null,
    atlantisMosaicTex: null,
    grassGeo: null,
    flowerGeo: null,
    simplex: null
  };

  function seededRand(seed){
    var s = seed || 1337;
    return function(){
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function getSimplex(){
    if (!shared.simplex && THREE.SimplexNoise){
      shared.simplex = new THREE.SimplexNoise();
    }
    return shared.simplex;
  }

  function fbm2(x, y, octaves){
    var sn = getSimplex();
    var sum = 0, amp = 0.5, freq = 1.0, norm = 0;
    for (var i = 0; i < (octaves || 4); i++){
      var n = sn ? sn.noise(x * freq, y * freq) : (Math.sin(x * freq * 2.1) * Math.cos(y * freq * 2.1));
      sum += n * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.05;
    }
    return norm > 0 ? sum / norm : 0;
  }

  function ridge2(x, y, octaves){
    var sn = getSimplex();
    var sum = 0, amp = 0.55, freq = 1.0, norm = 0;
    for (var i = 0; i < (octaves || 4); i++){
      var n = sn ? sn.noise(x * freq, y * freq) : (Math.sin(x * freq * 1.9) * Math.cos(y * freq * 2.3));
      var r = 1.0 - Math.abs(n);
      r = r * r;
      sum += r * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.12;
    }
    return norm > 0 ? sum / norm : 0;
  }

  function getMaxAniso(limit){
    var cap = (renderer && renderer.capabilities && renderer.capabilities.getMaxAnisotropy)
      ? renderer.capabilities.getMaxAnisotropy() : 4;
    return Math.max(1, Math.min(cap, limit || 8));
  }

  function markShared(tex){
    if (tex) tex.userData = { _gfxShared: true };
    return tex;
  }

  /* ==================== 3. GENERADOR DE NORMAL MAP SOBEL DESDE ALTURA ==================== */
  function heightFieldToNormalTexture(heights, S, strength, repX, repY){
    var c = document.createElement("canvas");
    c.width = c.height = S;
    var g = c.getContext("2d");
    var img = g.createImageData(S, S);
    var d = img.data;
    var st = strength || 3.2;

    for (var y = 0; y < S; y++){
      var ym = (y - 1 + S) % S;
      var yp = (y + 1) % S;
      for (var x = 0; x < S; x++){
        var xm = (x - 1 + S) % S;
        var xp = (x + 1) % S;

        // Filtro Sobel 3x3 para normales limpias y nítidas
        var tl = heights[ym * S + xm], t = heights[ym * S + x], tr = heights[ym * S + xp];
        var l  = heights[y  * S + xm],                         r  = heights[y  * S + xp];
        var bl = heights[yp * S + xm], b = heights[yp * S + x], br = heights[yp * S + xp];

        var dx = (tr + 2.0 * r + br) - (tl + 2.0 * l + bl);
        var dy = (bl + 2.0 * b + br) - (tl + 2.0 * t + tr);
        var nx = -dx * st;
        var ny = -dy * st;
        var nz = 1.0;
        var len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1.0;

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
    tex.repeat.set(repX || 2, repY || 2);
    return markShared(tex);
  }

  /* ==================== 4. SUITE DE TEXTURAS PBR FOTOGRAMÉTRICAS (512-1024px) ==================== */
  function ensureSharedTextures(){
    if (shared.built) return;
    shared.built = true;

    // A. Sprites atmosféricos (suave, chispa dorada, humo de incienso)
    (function(){
      var c = document.createElement("canvas"); c.width = c.height = 128;
      var g = c.getContext("2d");
      var gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
      gr.addColorStop(0.0, "rgba(255,255,255,1.0)");
      gr.addColorStop(0.35, "rgba(255,255,255,0.6)");
      gr.addColorStop(0.72, "rgba(255,255,255,0.14)");
      gr.addColorStop(1.0, "rgba(255,255,255,0.0)");
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      shared.spriteSoft = markShared(new THREE.CanvasTexture(c));
    })();

    (function(){
      var c = document.createElement("canvas"); c.width = c.height = 64;
      var g = c.getContext("2d");
      var gr = g.createRadialGradient(32, 32, 0, 32, 32, 30);
      gr.addColorStop(0.0, "rgba(255,255,255,1.0)");
      gr.addColorStop(0.18, "rgba(255,248,215,0.95)");
      gr.addColorStop(0.5, "rgba(255,195,95,0.32)");
      gr.addColorStop(1.0, "rgba(255,130,30,0.0)");
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      shared.spriteSpark = markShared(new THREE.CanvasTexture(c));
    })();

    (function(){
      var c = document.createElement("canvas"); c.width = c.height = 128;
      var g = c.getContext("2d");
      var rnd = seededRand(4411);
      for (var i = 0; i < 14; i++){
        var cx = 34 + rnd() * 60, cy = 34 + rnd() * 60, r = 18 + rnd() * 26;
        var gr = g.createRadialGradient(cx, cy, 2, cx, cy, r);
        gr.addColorStop(0, "rgba(235,230,225,0.22)");
        gr.addColorStop(1, "rgba(235,230,225,0.0)");
        g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
      }
      shared.spriteSmoke = markShared(new THREE.CanvasTexture(c));
    })();

    // B. MÁRMOL CARRARA / PENTÉLICO CON VETAS ORGÁNICAS DORADAS Y GRISES (512px)
    (function(){
      var S = 512;
      var cCol = document.createElement("canvas"); cCol.width = cCol.height = S;
      var cRgh = document.createElement("canvas"); cRgh.width = cRgh.height = S;
      var gC = cCol.getContext("2d"), gR = cRgh.getContext("2d");
      var imgC = gC.createImageData(S, S), imgR = gR.createImageData(S, S);
      var dC = imgC.data, dR = imgR.data;
      var hArr = new Float32Array(S * S);

      for (var y = 0; y < S; y++){
        for (var x = 0; x < S; x++){
          var u = x / S, v = y / S;
          var warp = fbm2(u * 4.5 + 1.2, v * 4.5 + 3.4, 4);
          var vein = Math.abs(Math.sin((u * 3.0 + v * 1.8 + warp * 2.1) * Math.PI));
          var sharpVein = Math.pow(1.0 - vein, 7.5);
          var goldVein = Math.pow(1.0 - Math.abs(Math.sin((u * 2.0 - v * 2.5 + warp * 1.7) * Math.PI)), 12.0);
          var grain = fbm2(u * 28.0, v * 28.0, 2) * 0.04;

          // Juntas biseladas de losas de mármol (4x4)
          var bx = (x % 128), by = (y % 128);
          var seam = (bx < 2 || by < 2) ? 1.0 : ((bx < 4 || by < 4) ? 0.35 : 0.0);

          var r = 247 - sharpVein * 44 - goldVein * 18 - seam * 38 + grain * 45;
          var g = 243 - sharpVein * 46 - goldVein * 34 - seam * 40 + grain * 42;
          var b = 234 - sharpVein * 40 - goldVein * 72 - seam * 44 + grain * 38;

          var idx = (y * S + x) * 4;
          dC[idx]     = Math.max(0, Math.min(255, r));
          dC[idx + 1] = Math.max(0, Math.min(255, g));
          dC[idx + 2] = Math.max(0, Math.min(255, b));
          dC[idx + 3] = 255;

          var rough = 52 + sharpVein * 45 + seam * 125 + Math.abs(grain) * 180;
          var rv = Math.max(25, Math.min(235, rough));
          dR[idx] = dR[idx + 1] = dR[idx + 2] = rv; dR[idx + 3] = 255;

          hArr[y * S + x] = 0.7 - seam * 0.45 - sharpVein * 0.08 + grain;
        }
      }
      gC.putImageData(imgC, 0, 0); gR.putImageData(imgR, 0, 0);
      var tC = new THREE.CanvasTexture(cCol);
      if (THREE.SRGBColorSpace) tC.colorSpace = THREE.SRGBColorSpace;
      tC.wrapS = tC.wrapT = THREE.RepeatWrapping; tC.repeat.set(3, 3);
      var tR = new THREE.CanvasTexture(cRgh);
      tR.wrapS = tR.wrapT = THREE.RepeatWrapping; tR.repeat.set(3, 3);
      var tN = heightFieldToNormalTexture(hArr, S, 2.6, 3, 3);
      shared.marbleSet = { map: markShared(tC), normalMap: tN, roughnessMap: markShared(tR) };
    })();

    // C. CALIZA PULIDA DE TURA / SILLERÍA CLÁSICA CON AO EN JUNTAS (512px)
    (function(){
      var S = 512;
      var cCol = document.createElement("canvas"); cCol.width = cCol.height = S;
      var cRgh = document.createElement("canvas"); cRgh.width = cRgh.height = S;
      var gC = cCol.getContext("2d"), gR = cRgh.getContext("2d");
      var imgC = gC.createImageData(S, S), imgR = gR.createImageData(S, S);
      var dC = imgC.data, dR = imgR.data;
      var hArr = new Float32Array(S * S);

      var rows = 8, cols = 4, rh = S / rows, cw = S / cols;
      for (var y = 0; y < S; y++){
        var row = Math.floor(y / rh);
        var ly = y - row * rh;
        var off = (row % 2) * (cw * 0.5);
        for (var x = 0; x < S; x++){
          var sx = (x + off) % S;
          var col = Math.floor(sx / cw);
          var lx = sx - col * cw;

          // Variación tonal orgánica por bloque individual
          var blockHash = Math.sin(row * 12.9898 + col * 78.233) * 43758.5453;
          var blockTone = (blockHash - Math.floor(blockHash) - 0.5) * 18.0;

          var strata = fbm2((x / S) * 6.0, (y / S) * 18.0, 3) * 16.0;
          var micro = fbm2((x / S) * 42.0, (y / S) * 42.0, 2) * 10.0;

          var edgeDist = Math.min(lx, cw - lx, ly, rh - ly);
          var bevel = edgeDist < 4.5 ? (1.0 - edgeDist / 4.5) : 0.0;
          var mortar = edgeDist < 2.0 ? 1.0 : 0.0;

          var baseR = 242 + blockTone + strata * 0.65 + micro * 0.45 - bevel * 24 - mortar * 42;
          var baseG = 232 + blockTone * 0.92 + strata * 0.55 + micro * 0.4 - bevel * 25 - mortar * 42;
          var baseB = 208 + blockTone * 0.8 + strata * 0.42 + micro * 0.35 - bevel * 26 - mortar * 38;

          var idx = (y * S + x) * 4;
          dC[idx]     = Math.max(0, Math.min(255, baseR));
          dC[idx + 1] = Math.max(0, Math.min(255, baseG));
          dC[idx + 2] = Math.max(0, Math.min(255, baseB));
          dC[idx + 3] = 255;

          var rv = Math.max(40, Math.min(245, 118 + mortar * 95 + bevel * 30 - strata * 1.4));
          dR[idx] = dR[idx + 1] = dR[idx + 2] = rv; dR[idx + 3] = 255;

          hArr[y * S + x] = 0.72 - bevel * 0.28 - mortar * 0.35 + (strata + micro) * 0.008;
        }
      }
      gC.putImageData(imgC, 0, 0); gR.putImageData(imgR, 0, 0);
      var tC = new THREE.CanvasTexture(cCol);
      if (THREE.SRGBColorSpace) tC.colorSpace = THREE.SRGBColorSpace;
      tC.wrapS = tC.wrapT = THREE.RepeatWrapping; tC.repeat.set(3, 3);
      var tR = new THREE.CanvasTexture(cRgh);
      tR.wrapS = tR.wrapT = THREE.RepeatWrapping; tR.repeat.set(3, 3);
      var tN = heightFieldToNormalTexture(hArr, S, 3.5, 3, 3);
      shared.limestoneSet = { map: markShared(tC), normalMap: tN, roughnessMap: markShared(tR) };
    })();

    // D. TERRENO NATURAL ORGÁNICO (HIERBA, MUSGO, TIERRA Y BRIZNAS — ADIÓS VERDE PLÁSTICO)
    (function(){
      var S = 512;
      var cCol = document.createElement("canvas"); cCol.width = cCol.height = S;
      var gC = cCol.getContext("2d");
      var imgC = gC.createImageData(S, S);
      var dC = imgC.data;
      var hArr = new Float32Array(S * S);

      for (var y = 0; y < S; y++){
        for (var x = 0; x < S; x++){
          var u = x / S, v = y / S;
          var patch = fbm2(u * 5.0 + 3.1, v * 5.0 + 1.7, 4);
          var detail = fbm2(u * 32.0, v * 32.0, 3);
          var blade = fbm2(u * 80.0, v * 48.0, 2);

          var soilMix = Math.max(0, Math.min(1, (-patch - 0.15) * 1.4));
          var r = (54 + patch * 24 + detail * 18 + blade * 14) * (1 - soilMix) + (98 + detail * 18) * soilMix;
          var g = (108 + patch * 34 + detail * 24 + blade * 22) * (1 - soilMix) + (82 + detail * 14) * soilMix;
          var b = (42 + patch * 14 + detail * 12) * (1 - soilMix) + (52 + detail * 10) * soilMix;

          var idx = (y * S + x) * 4;
          dC[idx]     = Math.max(0, Math.min(255, r));
          dC[idx + 1] = Math.max(0, Math.min(255, g));
          dC[idx + 2] = Math.max(0, Math.min(255, b));
          dC[idx + 3] = 255;

          hArr[y * S + x] = 0.5 + detail * 0.25 + blade * 0.22;
        }
      }
      gC.putImageData(imgC, 0, 0);
      var tC = new THREE.CanvasTexture(cCol);
      if (THREE.SRGBColorSpace) tC.colorSpace = THREE.SRGBColorSpace;
      tC.wrapS = tC.wrapT = THREE.RepeatWrapping; tC.repeat.set(8, 8);
      var tN = heightFieldToNormalTexture(hArr, S, 4.2, 8, 8);
      shared.turfSet = { map: markShared(tC), normalMap: tN };
    })();

    // E. ARENA DEL SÁHARA CON ONDULACIONES DEL VIENTO Y DESTELLOS DE CUARZO
    (function(){
      var S = 512;
      var cCol = document.createElement("canvas"); cCol.width = cCol.height = S;
      var cRgh = document.createElement("canvas"); cRgh.width = cRgh.height = S;
      var gC = cCol.getContext("2d"), gR = cRgh.getContext("2d");
      var imgC = gC.createImageData(S, S), imgR = gR.createImageData(S, S);
      var dC = imgC.data, dR = imgR.data;
      var hArr = new Float32Array(S * S);
      var rnd = seededRand(9901);

      for (var y = 0; y < S; y++){
        for (var x = 0; x < S; x++){
          var u = x / S, v = y / S;
          var warp = fbm2(u * 4.0, v * 4.0, 3) * 0.35;
          var ripple = Math.sin((u * 14.0 + v * 3.0 + warp * 4.0) * Math.PI * 2.0) * 0.5 + 0.5;
          var grain = (rnd() - 0.5) * 14.0;
          var sparkle = rnd() > 0.992 ? 1.0 : 0.0;

          var idx = (y * S + x) * 4;
          dC[idx]     = Math.max(0, Math.min(255, 224 + ripple * 18 + grain + sparkle * 30));
          dC[idx + 1] = Math.max(0, Math.min(255, 190 + ripple * 16 + grain * 0.8 + sparkle * 28));
          dC[idx + 2] = Math.max(0, Math.min(255, 134 + ripple * 12 + grain * 0.6 + sparkle * 24));
          dC[idx + 3] = 255;

          var rv = sparkle > 0.5 ? 28 : (205 - ripple * 28);
          dR[idx] = dR[idx + 1] = dR[idx + 2] = rv; dR[idx + 3] = 255;

          hArr[y * S + x] = 0.4 + ripple * 0.35 + grain * 0.008;
        }
      }
      gC.putImageData(imgC, 0, 0); gR.putImageData(imgR, 0, 0);
      var tC = new THREE.CanvasTexture(cCol);
      if (THREE.SRGBColorSpace) tC.colorSpace = THREE.SRGBColorSpace;
      tC.wrapS = tC.wrapT = THREE.RepeatWrapping; tC.repeat.set(16, 16);
      var tR = new THREE.CanvasTexture(cRgh);
      tR.wrapS = tR.wrapT = THREE.RepeatWrapping; tR.repeat.set(16, 16);
      var tN = heightFieldToNormalTexture(hArr, S, 3.0, 16, 16);
      shared.sandSet = { map: markShared(tC), normalMap: tN, roughnessMap: markShared(tR) };
    })();

    // F. CORTEZA DE CEDRO / MADERA ANTIGUA SURCADA
    (function(){
      var S = 256;
      var cCol = document.createElement("canvas"); cCol.width = cCol.height = S;
      var gC = cCol.getContext("2d");
      var imgC = gC.createImageData(S, S);
      var dC = imgC.data;
      var hArr = new Float32Array(S * S);

      for (var y = 0; y < S; y++){
        for (var x = 0; x < S; x++){
          var u = x / S, v = y / S;
          var groove = ridge2(u * 14.0, v * 2.4, 3);
          var fine = fbm2(u * 36.0, v * 8.0, 2);
          var idx = (y * S + x) * 4;
          dC[idx]     = Math.max(0, Math.min(255, 78 + groove * 48 + fine * 16));
          dC[idx + 1] = Math.max(0, Math.min(255, 50 + groove * 34 + fine * 12));
          dC[idx + 2] = Math.max(0, Math.min(255, 32 + groove * 22 + fine * 8));
          dC[idx + 3] = 255;
          hArr[y * S + x] = groove * 0.7 + fine * 0.2;
        }
      }
      gC.putImageData(imgC, 0, 0);
      var tC = new THREE.CanvasTexture(cCol);
      if (THREE.SRGBColorSpace) tC.colorSpace = THREE.SRGBColorSpace;
      tC.wrapS = tC.wrapT = THREE.RepeatWrapping; tC.repeat.set(2, 3);
      var tN = heightFieldToNormalTexture(hArr, S, 4.5, 2, 3);
      shared.barkSet = { map: markShared(tC), normalMap: tN };
    })();

    // G. GRANITO POLIGONAL INCA CON MICA Y MUSGO SUTIL EN JUNTAS (512px)
    (function(){
      var S = 512;
      var cCol = document.createElement("canvas"); cCol.width = cCol.height = S;
      var gC = cCol.getContext("2d");
      var imgC = gC.createImageData(S, S);
      var dC = imgC.data;
      var hArr = new Float32Array(S * S);
      var rnd = seededRand(7171);

      // Puntos Voronoi para sillería poligonal ciclópea
      var cells = [];
      var gx = 5, gy = 6;
      for (var cy = 0; cy < gy; cy++){
        for (var cx = 0; cx < gx; cx++){
          cells.push({
            x: (cx + 0.18 + rnd() * 0.64) / gx,
            y: (cy + 0.18 + rnd() * 0.64) / gy,
            shade: (rnd() - 0.5) * 26
          });
        }
      }

      for (var y = 0; y < S; y++){
        var v = y / S;
        for (var x = 0; x < S; x++){
          var u = x / S;
          var d1 = 99, d2 = 99, bestShade = 0;
          for (var i = 0; i < cells.length; i++){
            var dx = u - cells[i].x; if (dx > 0.5) dx -= 1; else if (dx < -0.5) dx += 1;
            var dy = v - cells[i].y; if (dy > 0.5) dy -= 1; else if (dy < -0.5) dy += 1;
            var dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < d1){ d2 = d1; d1 = dist; bestShade = cells[i].shade; }
            else if (dist < d2){ d2 = dist; }
          }
          var edge = d2 - d1;
          var bevel = edge < 0.022 ? (1.0 - edge / 0.022) : 0.0;
          var seam = edge < 0.008 ? 1.0 : 0.0;
          var gran = fbm2(u * 45.0, v * 45.0, 3) * 18.0;
          var mica = (rnd() > 0.96) ? 26 : 0;
          var moss = (seam > 0.5 && fbm2(u * 12.0, v * 12.0, 2) > 0.1) ? 1.0 : 0.0;

          var r = 192 + bestShade + gran + mica - bevel * 42 - seam * 55 - moss * 35;
          var g = 189 + bestShade + gran + mica - bevel * 40 - seam * 48 + moss * 14;
          var b = 178 + bestShade + gran + mica - bevel * 42 - seam * 55 - moss * 38;

          var idx = (y * S + x) * 4;
          dC[idx]     = Math.max(0, Math.min(255, r));
          dC[idx + 1] = Math.max(0, Math.min(255, g));
          dC[idx + 2] = Math.max(0, Math.min(255, b));
          dC[idx + 3] = 255;

          hArr[y * S + x] = 0.78 - bevel * 0.42 - seam * 0.30 + gran * 0.005;
        }
      }
      gC.putImageData(imgC, 0, 0);
      var tC = new THREE.CanvasTexture(cCol);
      if (THREE.SRGBColorSpace) tC.colorSpace = THREE.SRGBColorSpace;
      tC.wrapS = tC.wrapT = THREE.RepeatWrapping; tC.repeat.set(2, 2);
      var tN = heightFieldToNormalTexture(hArr, S, 4.6, 2, 2);
      shared.incaSet = { map: markShared(tC), normalMap: tN };
    })();

    // H. RELIEVE MARTILLADO Y FILIGRANA PARA METALES NOBLES (ORO, ORICALCO, PLATA, BRONCE)
    (function(){
      var S = 256;
      var hArr = new Float32Array(S * S);
      var cRgh = document.createElement("canvas"); cRgh.width = cRgh.height = S;
      var gR = cRgh.getContext("2d");
      gR.fillStyle = "#2b2b2b"; gR.fillRect(0, 0, S, S);
      var rnd = seededRand(7741);
      for (var i = 0; i < 1200; i++){
        var v = 24 + Math.floor(rnd() * 52);
        gR.fillStyle = "rgb(" + v + "," + v + "," + v + ")";
        gR.fillRect(rnd() * S, rnd() * S, 10 + rnd() * 40, 1 + rnd() * 1.5);
      }
      var tR = new THREE.CanvasTexture(cRgh);
      tR.wrapS = tR.wrapT = THREE.RepeatWrapping; tR.repeat.set(3, 3);
      shared.brushedMetalRough = markShared(tR);

      for (var y = 0; y < S; y++){
        for (var x = 0; x < S; x++){
          var u = x / S, v = y / S;
          var hammer = fbm2(u * 18.0, v * 18.0, 2) * 0.25;
          // Filigrana geométrica clásica en bandas
          var band = Math.abs(Math.sin(v * Math.PI * 4.0));
          var filigree = (band < 0.16) ? (Math.sin(u * Math.PI * 16.0) * 0.22) : 0.0;
          hArr[y * S + x] = 0.5 + hammer + filigree;
        }
      }
      shared.metalFiligreeNorm = heightFieldToNormalTexture(hArr, S, 2.2, 3, 3);
    })();

    // I. MICRO-RELIEVE PARA ESTUCO, TERRACOTA Y ARENISCAS
    (function(){
      var S = 256;
      var hArr = new Float32Array(S * S);
      for (var y = 0; y < S; y++){
        for (var x = 0; x < S; x++){
          hArr[y * S + x] = 0.5 + fbm2((x / S) * 26.0, (y / S) * 26.0, 3) * 0.4;
        }
      }
      shared.plasterNorm = heightFieldToNormalTexture(hArr, S, 2.5, 5, 5);
    })();

    // J. MOSAICO SOLAR ATLANTE EN MÁRMOL, ORO Y LAPISLÁZULI (1024px)
    (function(){
      var S = 1024, c = document.createElement("canvas"); c.width = c.height = S;
      var g = c.getContext("2d");
      var cx = S / 2, cy = S / 2;
      g.fillStyle = "#f2ede0"; g.fillRect(0, 0, S, S);

      // Anillos concéntricos de mármol, azul lapislázuli y oro
      var rings = [
        [490, "#c99636"], [472, "#153d7a"], [440, "#f4efe2"],
        [410, "#e67e22"], [398, "#f4efe2"], [310, "#19528c"],
        [292, "#f0c24b"], [274, "#f4efe2"], [175, "#c99636"], [160, "#123264"]
      ];
      rings.forEach(function(rn){
        g.fillStyle = rn[1];
        g.beginPath(); g.arc(cx, cy, rn[0], 0, Math.PI * 2); g.fill();
      });

      // Estrella solar de 16 puntas en oro y oricalco
      for (var i = 0; i < 16; i++){
        var a = (i / 16) * Math.PI * 2;
        var a1 = a - 0.10, a2 = a + 0.10;
        var rOut = (i % 2 === 0) ? 455 : 375;
        g.fillStyle = (i % 2 === 0) ? "#f4c44e" : "#ff8c38";
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(a1) * 165, cy + Math.sin(a1) * 165);
        g.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
        g.lineTo(cx + Math.cos(a2) * 165, cy + Math.sin(a2) * 165);
        g.closePath();
        g.fill();
      }
      // Núcleo turquesa brillante
      var gr = g.createRadialGradient(cx, cy, 10, cx, cy, 145);
      gr.addColorStop(0, "#64f0ff");
      gr.addColorStop(0.55, "#1585a0");
      gr.addColorStop(1, "#0e2f56");
      g.fillStyle = gr;
      g.beginPath(); g.arc(cx, cy, 145, 0, Math.PI * 2); g.fill();

      var tex = new THREE.CanvasTexture(c);
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      shared.atlantisMosaicTex = markShared(tex);
    })();

    // K. Geometría compartida de matas de hierba frondosa (4 láminas cruzadas)
    (function(){
      var g1 = new THREE.BufferGeometry();
      var verts = new Float32Array([
        -0.24, 0.0,  0.0,   0.24, 0.0,  0.0,   0.02, 0.64,  0.06,
         0.0,  0.0, -0.24,  0.0,  0.0,  0.24, -0.05, 0.58, -0.02,
        -0.18, 0.0, -0.18,  0.18, 0.0,  0.18,  0.06, 0.50, -0.06,
        -0.18, 0.0,  0.18,  0.18, 0.0, -0.18, -0.04, 0.46,  0.05
      ]);
      var norms = new Float32Array([
        0, 0.4, 0.9,  0, 0.4, 0.9,  0, 0.95, 0.3,
        0.9, 0.4, 0,  0.9, 0.4, 0,  0.3, 0.95, 0,
        0.6, 0.5, -0.6,  0.6, 0.5, -0.6,  0, 0.96, 0,
        -0.6, 0.5, -0.6, -0.6, 0.5, -0.6,  0, 0.96, 0
      ]);
      g1.setAttribute("position", new THREE.BufferAttribute(verts, 3));
      g1.setAttribute("normal", new THREE.BufferAttribute(norms, 3));
      g1.userData = { _gfxShared: true };
      shared.grassGeo = g1;
    })();
  }

  /* ==================== 5. HDRI DE CIELO/SOL EN TIEMPO REAL (PMREM) ==================== */
  function getSkyHDRI(timeMode){
    if (!API.pmrem) return API.roomEnvTex;
    if (state.skyEnvCache[timeMode]) return state.skyEnvCache[timeMode];

    try {
      var envScene = new THREE.Scene();
      var palette = {
        noon:   { zen: 0x1d62c4, hor: 0xbfe0ff, gnd: 0x8b7454, sunCol: 0xfff6dd, sunPos: [60, 95, -55], sunScale: 18 },
        sunset: { zen: 0x263468, hor: 0xff8d4c, gnd: 0x523426, sunCol: 0xffb259, sunPos: [-95, 22, -65], sunScale: 24 },
        dawn:   { zen: 0x2b4584, hor: 0xffcbb0, gnd: 0x58464e, sunCol: 0xffdfc2, sunPos: [85, 28, 45], sunScale: 20 },
        night:  { zen: 0x050a18, hor: 0x132240, gnd: 0x0b0e16, sunCol: 0x9ec0ff, sunPos: [55, 80, 45], sunScale: 10 }
      };
      var p = palette[timeMode] || palette.noon;

      // Cúpula degradada HDR
      var domeMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          uZen: { value: new THREE.Color(p.zen) },
          uHor: { value: new THREE.Color(p.hor) },
          uGnd: { value: new THREE.Color(p.gnd) }
        },
        vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: [
          "uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uGnd; varying vec3 vDir;",
          "void main(){",
          "  float h = vDir.y;",
          "  vec3 col = h >= 0.0 ? mix(uHor, uZen, pow(h, 0.55)) : mix(uHor * 0.65, uGnd, clamp(-h * 3.0, 0.0, 1.0));",
          "  gl_FragColor = vec4(col * 1.35, 1.0);",
          "}"
        ].join("\n")
      });
      envScene.add(new THREE.Mesh(new THREE.SphereGeometry(180, 24, 16), domeMat));

      // Disco solar HDR brillante para reflejos especulares nítidos en oro, mármol y agua
      var sunMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(p.sunCol).multiplyScalar(timeMode === "night" ? 2.5 : 8.0) });
      var sunDisk = new THREE.Mesh(new THREE.SphereGeometry(p.sunScale, 16, 12), sunMat);
      sunDisk.position.set(p.sunPos[0], p.sunPos[1], p.sunPos[2]);
      envScene.add(sunDisk);

      var rt = API.pmrem.fromScene(envScene, 0.035);
      domeMat.dispose();
      sunMat.dispose();
      state.skyEnvCache[timeMode] = rt.texture;
      return rt.texture;
    } catch (e) {
      return API.roomEnvTex;
    }
  }

  /* ==================== 6. SHADER DE AGUA FÍSICA FLUIDA GLSL (CORRIENTE, GERSTNER 6 OCTAVAS, FRESNEL, CÁUSTICAS Y ESPUMA) ==================== */
  function createPhysicalWaterMaterial(isTurquoise, opts){
    opts = opts || {};
    var fx = opts.flowX != null ? opts.flowX : (isTurquoise ? 0.35 : 0.22);
    var fz = opts.flowZ != null ? opts.flowZ : (isTurquoise ? -0.85 : -0.45);
    var fSpd = opts.flowSpeed != null ? opts.flowSpeed : (isTurquoise ? 1.35 : 0.95);
    var waveAmp = opts.waveAmp != null ? opts.waveAmp : (isTurquoise ? 0.085 : 0.11);
    var deepHex = opts.deepColor != null ? opts.deepColor : (isTurquoise ? 0x075668 : 0x062544);
    var shallowHex = opts.shallowColor != null ? opts.shallowColor : (isTurquoise ? 0x1fc4c2 : 0x137ca3);

    var uniforms = {
      uTime: { value: 0.0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.78, -0.45).normalize() },
      uSunColor: { value: new THREE.Color(0xfff5dc) },
      uSkyColor: { value: new THREE.Color(0x7fb8f0) },
      uHorizonColor: { value: new THREE.Color(0xd2e8fa) },
      uDeepColor: { value: new THREE.Color(deepHex) },
      uShallowColor: { value: new THREE.Color(shallowHex) },
      uFogColor: { value: new THREE.Color(0xc5ddf5) },
      uFogDensity: { value: 0.00055 },
      uOpacity: { value: opts.opacity != null ? opts.opacity : (isTurquoise ? 0.91 : 0.95) },
      uFlowDir: { value: new THREE.Vector2(fx, fz) },
      uFlowSpeed: { value: fSpd },
      uWaveAmp: { value: waveAmp }
    };

    var mat = new THREE.ShaderMaterial({
      uniforms: uniforms,
      transparent: true,
      vertexShader: [
        "uniform float uTime;",
        "uniform vec2 uFlowDir;",
        "uniform float uFlowSpeed;",
        "uniform float uWaveAmp;",
        "varying vec3 vWorldPos;",
        "varying vec2 vUv;",
        "void main(){",
        "  vUv = uv;",
        "  vec4 wp = modelMatrix * vec4(position, 1.0);",
        "  vec2 p = wp.xz + uFlowDir * (uTime * uFlowSpeed * 0.65);",
        "  float w1 = sin(p.x * 0.16 + p.y * 0.11 + uTime * 1.45) * 0.55;",
        "  float w2 = cos(p.x * -0.11 + p.y * 0.21 - uTime * 1.18) * 0.35;",
        "  float w3 = sin(p.x * 0.34 - p.y * 0.28 + uTime * 2.15) * 0.18;",
        "  wp.y += (w1 + w2 + w3) * uWaveAmp;",
        "  vWorldPos = wp.xyz;",
        "  gl_Position = projectionMatrix * viewMatrix * wp;",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform float uTime;",
        "uniform vec3 uSunDir;",
        "uniform vec3 uSunColor;",
        "uniform vec3 uSkyColor;",
        "uniform vec3 uHorizonColor;",
        "uniform vec3 uDeepColor;",
        "uniform vec3 uShallowColor;",
        "uniform vec3 uFogColor;",
        "uniform float uFogDensity;",
        "uniform float uOpacity;",
        "uniform vec2 uFlowDir;",
        "uniform float uFlowSpeed;",
        "varying vec3 vWorldPos;",
        "varying vec2 vUv;",
        "",
        "float waveH(vec2 p, float t){",
        "  vec2 fp = p + uFlowDir * (t * uFlowSpeed);",
        "  vec2 fp2 = p + uFlowDir * (t * uFlowSpeed * 0.62) + vec2(sin(p.y * 0.22 + t * 0.7), cos(p.x * 0.22 - t * 0.6)) * 0.35;",
        "  float h = 0.0;",
        "  h += sin(fp.x * 0.52 + fp.y * 0.38 + t * 1.55) * 0.32;",
        "  h += sin(fp.x * -0.44 + fp.y * 0.76 + t * 1.95) * 0.25;",
        "  h += sin(fp2.x * 1.25 - fp2.y * 1.18 - t * 2.55) * 0.16;",
        "  h += sin(fp2.x * 2.65 + fp2.y * 2.35 + t * 3.25) * 0.095;",
        "  h += cos(fp.x * 4.90 - fp.y * 4.45 - t * 4.10) * 0.052;",
        "  h += sin(fp2.x * 8.40 + fp2.y * 7.60 + t * 5.20) * 0.026;",
        "  return h;",
        "}",
        "",
        "void main(){",
        "  vec2 p = vWorldPos.xz;",
        "  float eps = 0.15;",
        "  float hC = waveH(p, uTime);",
        "  float hX = waveH(p + vec2(eps, 0.0), uTime);",
        "  float hZ = waveH(p + vec2(0.0, eps), uTime);",
        "  vec3 N = normalize(vec3((hC - hX) * 0.52, 1.0, (hC - hZ) * 0.52));",
        "  vec3 V = normalize(cameraPosition - vWorldPos);",
        "  vec3 L = normalize(uSunDir);",
        "",
        "  // Fresnel de Schlick real",
        "  float NdotV = max(dot(N, V), 0.0);",
        "  float fresnel = 0.035 + 0.965 * pow(1.0 - NdotV, 4.0);",
        "",
        "  // 3 & 4. Refracción (se ve el fondo arenoso a través del agua) + Cáusticas solares bailando en la arena",
        "  vec2 cp = p + uFlowDir * (uTime * uFlowSpeed * 0.85);",
        "  vec2 sandPos = p + N.xz * 2.45;",
        "  float sandRipple = sin(sandPos.x * 1.9 + sin(sandPos.y * 1.1) * 0.8) * 0.5 + 0.5;",
        "  float sandGrain = sin(sandPos.x * 9.5 + sandPos.y * 8.2) * 0.5 + 0.5;",
        "  vec3 sandBed = mix(vec3(0.56, 0.48, 0.34), vec3(0.76, 0.67, 0.48), sandRipple * 0.72 + sandGrain * 0.28);",
        "  vec2 caustP = sandPos + uFlowDir * (uTime * uFlowSpeed * 0.72);",
        "  float cA = sin(caustP.x * 1.85 + uTime * 2.15 + sin(caustP.y * 1.55 - uTime * 1.45));",
        "  float cB = cos(caustP.y * 2.05 - uTime * 1.85 + cos(caustP.x * 1.75 + uTime * 1.35));",
        "  float cC = sin((caustP.x - caustP.y) * 2.65 + uTime * 2.55);",
        "  float caustNet = pow(max(0.0, 1.0 - abs(cA + cB) * 0.65), 4.2) * 0.78 + pow(max(0.0, cC * 0.5 + 0.5), 6.0) * 0.35;",
        "  float sunElev = max(L.y, 0.22);",
        "  vec3 litSand = sandBed * (0.68 + 0.45 * sunElev) + uSunColor * caustNet * 0.88 * sunElev;",
        "  float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));",
        "  float shoreBand = smoothstep(0.095, 0.0, edgeDist);",
        "  float ringNear = smoothstep(0.28, 0.0, abs(fract(length(p) / 34.0) - 0.5));",
        "  float depthFade = clamp(length(vWorldPos.xz) / 140.0 * (1.0 - shoreBand * 0.78) * (1.0 - ringNear * 0.45), 0.04, 1.0);",
        "  float transmittance = exp(-depthFade * 2.35);",
        "  vec3 deepWater = mix(uShallowColor, uDeepColor, depthFade);",
        "  vec3 waterBody = mix(deepWater, litSand, clamp(transmittance * 0.78 + shoreBand * 0.32, 0.08, 0.86));",
        "  waterBody += uShallowColor * caustNet * 0.26 * sunElev;",
        "",
        "  // 6. Reflexión Fresnel realista: cielo + nubes en movimiento + silueta de acantilados/murallas costeras",
        "  vec3 R = reflect(-V, N);",
        "  float ry = clamp(R.y, 0.0, 1.0);",
        "  vec3 skyGrad = mix(uHorizonColor, uSkyColor, pow(ry, 0.52));",
        "  vec2 cloudUv = R.xz / (ry + 0.24) * 0.85 + vec2(uTime * 0.014, -uTime * 0.008);",
        "  float cl1 = sin(cloudUv.x * 2.1 + sin(cloudUv.y * 1.7 + uTime * 0.04)) * 0.5 + 0.5;",
        "  float cl2 = cos(cloudUv.y * 3.4 - cloudUv.x * 1.9 + uTime * 0.03) * 0.5 + 0.5;",
        "  float cl3 = sin((cloudUv.x + cloudUv.y) * 5.2 - uTime * 0.05) * 0.5 + 0.5;",
        "  float cloudMask = smoothstep(0.50, 0.84, cl1 * 0.50 + cl2 * 0.35 + cl3 * 0.15) * smoothstep(0.02, 0.32, ry);",
        "  vec3 cloudCol = mix(vec3(0.92, 0.95, 1.0), uSunColor * 1.06, 0.32);",
        "  vec3 skyAndClouds = mix(skyGrad, cloudCol, cloudMask * 0.72);",
        "  float az = atan(R.z, R.x);",
        "  float cliffH = 0.09 + 0.085 * (sin(az * 4.0 + 0.6) * 0.5 + 0.5) + 0.055 * (cos(az * 9.0 - 1.1) * 0.5 + 0.5);",
        "  float cliffMask = smoothstep(cliffH + 0.035, cliffH - 0.025, ry);",
        "  vec3 cliffColor = mix(vec3(0.14, 0.16, 0.18), vec3(0.36, 0.31, 0.25) * uSunColor, 0.38 + 0.32 * sin(az * 3.0));",
        "  vec3 skyRefl = mix(skyAndClouds, cliffColor, cliffMask * 0.68);",
        "",
        "  // Destello especular GGX del sol bailando sobre las ondas fluidas",
        "  vec3 H = normalize(L + V);",
        "  float specTight = pow(max(dot(N, H), 0.0), 280.0) * 2.2;",
        "  float specBroad = pow(max(dot(N, H), 0.0), 34.0) * 0.32;",
        "  vec3 sunGlitter = uSunColor * (specTight + specBroad) * max(L.y + 0.15, 0.0);",
        "",
        "  // Olas rompientes (waves that break): espuma celular en crestas y rompiente en orillas",
        "  float cellNoise = sin(cp.x * 5.8 + sin(cp.y * 6.4 - uTime * 2.6)) * cos(cp.y * 6.1 - sin(cp.x * 5.2 + uTime * 2.2));",
        "  float foamGrain = smoothstep(-0.15, 0.65, cellNoise);",
        "  float breakingCrest = smoothstep(0.36, 0.78, hC) * (0.45 + 0.55 * foamGrain) * 0.68;",
        "  float shoreWaveCycle = sin(edgeDist * 42.0 - uTime * 3.8 + hC * 3.6) * 0.5 + 0.5;",
        "  float shoreSurge = pow(shoreWaveCycle, 2.2) * (0.55 + 0.45 * foamGrain);",
        "  float shoreFoam = shoreBand * (0.34 + 0.76 * shoreSurge) * 0.88;",
        "  float totalFoam = clamp(breakingCrest + shoreFoam, 0.0, 0.92);",
        "  vec3 foamColor = mix(vec3(0.86, 0.95, 0.98), vec3(1.0, 0.99, 0.97), foamGrain);",
        "  vec3 baseCol = mix(waterBody, skyRefl, clamp(fresnel * 0.92, 0.16, 0.95)) + sunGlitter;",
        "  vec3 col = mix(baseCol, foamColor, totalFoam);",
        "",
        "  // Niebla atmosférica exponencial sincronizada",
        "  float dist = length(cameraPosition - vWorldPos);",
        "  float fogF = 1.0 - exp(-pow(dist * uFogDensity, 2.0));",
        "  col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));",
        "",
        "  gl_FragColor = vec4(col, uOpacity);",
        "}"
      ].join("\n")
    });

    state.waterUniforms.push(uniforms);
    return mat;
  }

  /* ==================== 7. SHADER DE CASCADA GLSL (CHORROS Y ESPUMA DESCENDENTE) ==================== */
  function createWaterfallMaterial(){
    var uniforms = {
      uTime: { value: 0.0 },
      uSunColor: { value: new THREE.Color(0xfff4dc) }
    };
    var mat = new THREE.ShaderMaterial({
      uniforms: uniforms,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: [
        "uniform float uTime; uniform vec3 uSunColor; varying vec2 vUv;",
        "void main(){",
        "  float s1 = sin(vUv.x * 26.0 + sin(vUv.y * 8.0 + uTime * 3.8)) * 0.5 + 0.5;",
        "  float s2 = sin(vUv.x * 54.0 - vUv.y * 16.0 - uTime * 6.5) * 0.5 + 0.5;",
        "  float streak = smoothstep(0.28, 0.88, s1 * 0.6 + s2 * 0.55);",
        "  float baseFoam = smoothstep(0.25, 0.0, vUv.y);",
        "  float edgeFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);",
        "  vec3 col = mix(vec3(0.14, 0.72, 0.86), vec3(0.95, 0.99, 1.0), clamp(streak * 0.78 + baseFoam * 0.85, 0.0, 1.0));",
        "  col *= mix(vec3(0.85), uSunColor, 0.35);",
        "  float alpha = clamp((0.55 + streak * 0.35 + baseFoam * 0.25) * edgeFade, 0.0, 0.94);",
        "  gl_FragColor = vec4(col, alpha);",
        "}"
      ].join("\n")
    });
    state.waterfallUniforms.push(uniforms);
    return mat;
  }

  /* ==================== 8. SHADER DE FUEGO VOLUMÉTRICO GLSL PARA BRASEROS ==================== */
  function createVolumetricFireMaterial(phase){
    var uniforms = {
      uTime: { value: 0.0 },
      uPhase: { value: phase || 0.0 }
    };
    var mat = new THREE.ShaderMaterial({
      uniforms: uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: [
        "uniform float uTime; uniform float uPhase; varying vec2 vUv;",
        "void main(){",
        "  vUv = uv;",
        "  vec3 pos = position;",
        "  float sway = sin(uTime * 8.5 + uPhase + uv.y * 5.0) * 0.09 * uv.y;",
        "  float swayZ = cos(uTime * 7.2 + uPhase * 1.4 + uv.y * 4.5) * 0.07 * uv.y;",
        "  pos.x += sway; pos.z += swayZ;",
        "  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform float uTime; uniform float uPhase; varying vec2 vUv;",
        "void main(){",
        "  float y = vUv.y;",
        "  float x = abs(vUv.x - 0.5) * 2.0;",
        "  float turb = sin(y * 12.0 - uTime * 11.0 + uPhase) * 0.18 + cos(x * 9.0 + y * 8.0 - uTime * 8.0) * 0.12;",
        "  float shape = (1.0 - y) * 1.15 - x * (0.75 + y * 0.75) + turb;",
        "  float alpha = smoothstep(0.05, 0.58, shape) * smoothstep(0.0, 0.14, y);",
        "  vec3 col = mix(vec3(1.0, 0.22, 0.02), vec3(1.0, 0.68, 0.12), smoothstep(0.15, 0.55, shape));",
        "  col = mix(col, vec3(1.0, 0.98, 0.85), smoothstep(0.55, 0.92, shape) * (1.0 - y * 0.65));",
        "  gl_FragColor = vec4(col * 1.45, alpha);",
        "}"
      ].join("\n")
    });
    state.fireUniforms.push(uniforms);
    return mat;
  }

  /* ==================== 9. ESTANDARTES REALES ONDEANDO AL VIENTO (GLSL) ==================== */
  function createWavingBanner(parent, x, y, z, w, h, colorHex, trimHex, rotY){
    var uniforms = {
      uTime: { value: 0.0 },
      uColor: { value: new THREE.Color(colorHex || 0xb72c22) },
      uTrim: { value: new THREE.Color(trimHex || 0xf4c44e) },
      uSunDir: { value: new THREE.Vector3(0.4, 0.8, -0.4).normalize() }
    };
    var mat = new THREE.ShaderMaterial({
      uniforms: uniforms,
      side: THREE.DoubleSide,
      vertexShader: [
        "uniform float uTime; varying vec2 vUv; varying float vWave;",
        "void main(){",
        "  vUv = uv;",
        "  vec3 pos = position;",
        "  float pin = clamp(1.0 - uv.y, 0.0, 1.0);",
        "  float wave = sin(uTime * 3.4 - uv.y * 5.2 + position.x * 1.8) * 0.24 * pin;",
        "  wave += cos(uTime * 5.1 - uv.y * 8.5) * 0.08 * pin;",
        "  pos.z += wave;",
        "  vWave = wave;",
        "  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform vec3 uColor; uniform vec3 uTrim; varying vec2 vUv; varying float vWave;",
        "void main(){",
        "  float border = (vUv.x < 0.12 || vUv.x > 0.88 || vUv.y < 0.09 || vUv.y > 0.92) ? 1.0 : 0.0;",
        "  float emblem = smoothstep(0.16, 0.13, length((vUv - vec2(0.5, 0.56)) * vec2(1.0, 1.8)));",
        "  vec3 col = mix(uColor, uTrim, max(border, emblem));",
        "  float weave = 0.94 + 0.06 * sin(vUv.x * 110.0) * sin(vUv.y * 160.0);",
        "  float shade = 0.84 + vWave * 0.72;",
        "  gl_FragColor = vec4(col * weave * shade, 1.0);",
        "}"
      ].join("\n")
    });
    var geo = new THREE.PlaneGeometry(w, h, 8, 16);
    var mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (rotY) mesh.rotation.y = rotY;
    mesh.castShadow = true;
    parent.add(mesh);
    state.bannerUniforms.push(uniforms);
    return mesh;
  }

  /* ==================== 10. CÚPULA DE NUBES VOLUMÉTRICAS FBM GLSL + LUNA REALISTA ==================== */
  function buildCloudDomeAndMoon(parent){
    var preset = QUALITY_PRESETS[currentQuality];
    if (!preset || !preset.cloudDome) return;

    var cloudMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      uniforms: {
        uTime: { value: 0.0 },
        uSunDir: { value: new THREE.Vector3(0.4, 0.8, -0.4).normalize() },
        uCloudCol: { value: new THREE.Color(0xffffff) },
        uShadowCol: { value: new THREE.Color(0x9fb8d8) },
        uSunCol: { value: new THREE.Color(0xffe6b3) },
        uOpacity: { value: 0.72 }
      },
      vertexShader: [
        "varying vec3 vDir;",
        "void main(){",
        "  vDir = normalize(position);",
        "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform float uTime; uniform vec3 uSunDir; uniform vec3 uCloudCol; uniform vec3 uShadowCol; uniform vec3 uSunCol; uniform float uOpacity;",
        "varying vec3 vDir;",
        "float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }",
        "float noise(vec2 p){",
        "  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);",
        "  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);",
        "}",
        "float fbm(vec2 p){",
        "  float v = 0.0; float a = 0.5;",
        "  for(int i = 0; i < 5; i++){ v += a * noise(p); p *= 2.04; a *= 0.5; }",
        "  return v;",
        "}",
        "void main(){",
        "  if (vDir.y < 0.04) discard;",
        "  vec2 uv = vDir.xz / (vDir.y + 0.16) * 0.75 + vec2(uTime * 0.008, uTime * 0.004);",
        "  float n1 = fbm(uv * 2.1);",
        "  float n2 = fbm(uv * 4.8 - vec2(uTime * 0.012, 0.0));",
        "  float d = smoothstep(0.49, 0.78, n1 * 0.72 + n2 * 0.32);",
        "  float horizonFade = smoothstep(0.04, 0.24, vDir.y);",
        "  float sunDot = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);",
        "  vec3 col = mix(uShadowCol, uCloudCol, smoothstep(0.35, 0.85, n1));",
        "  col += uSunCol * pow(sunDot, 5.0) * 0.55;",
        "  gl_FragColor = vec4(col, d * horizonFade * uOpacity);",
        "}"
      ].join("\n")
    });

    var dome = new THREE.Mesh(new THREE.SphereGeometry(1250, 32, 20), cloudMat);
    dome.renderOrder = -1;
    parent.add(dome);
    state.cloudDomeMat = cloudMat;
    state.cloudDomeMesh = dome;

    // Luna realista nocturna con cráteres procedurales
    var mc = document.createElement("canvas"); mc.width = mc.height = 256;
    var mg = mc.getContext("2d");
    var gr = mg.createRadialGradient(118, 118, 12, 128, 128, 122);
    gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.75, "#e6ecf7"); gr.addColorStop(1, "#9aaec9");
    mg.fillStyle = gr; mg.beginPath(); mg.arc(128, 128, 122, 0, Math.PI * 2); mg.fill();
    var mrnd = seededRand(3844);
    for (var i = 0; i < 32; i++){
      var cx = 42 + mrnd() * 172, cy = 42 + mrnd() * 172, cr = 4 + mrnd() * 16;
      if (Math.hypot(cx - 128, cy - 128) + cr < 116){
        mg.fillStyle = "rgba(120,136,162,0.28)";
        mg.beginPath(); mg.arc(cx, cy, cr, 0, Math.PI * 2); mg.fill();
      }
    }
    var moonTex = new THREE.CanvasTexture(mc);
    if (THREE.SRGBColorSpace) moonTex.colorSpace = THREE.SRGBColorSpace;
    var moonGroup = new THREE.Group();
    var moonSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, transparent: true, fog: false }));
    moonSprite.scale.set(58, 58, 1);
    moonGroup.add(moonSprite);
    var moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: shared.spriteSoft, color: 0x8db8ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, fog: false
    }));
    moonHalo.scale.set(165, 165, 1);
    moonGroup.add(moonHalo);
    moonGroup.position.set(220, 310, 180);
    moonGroup.visible = false;
    parent.add(moonGroup);
    state.moonGroup = moonGroup;
  }

  /* ==================== 11. RAYOS DE SOL VOLUMÉTRICOS 3D (SUTILES Y ÉPICOS) ==================== */
  function buildSunShafts(parent, targets){
    var preset = QUALITY_PRESETS[currentQuality];
    if (!preset || !preset.sunShafts || !targets || !targets.length) return;

    var shaftMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(0xffe7b3) },
        uOpacity: { value: 0.085 }
      },
      vertexShader: [
        "varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;",
        "void main(){",
        "  vUv = uv;",
        "  vec4 mv = modelViewMatrix * vec4(position, 1.0);",
        "  vNormal = normalize(normalMatrix * normal);",
        "  vView = normalize(-mv.xyz);",
        "  gl_Position = projectionMatrix * mv;",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;",
        "void main(){",
        "  float edge = pow(abs(dot(normalize(vNormal), normalize(vView))), 1.75);",
        "  float vFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);",
        "  gl_FragColor = vec4(uColor, edge * vFade * uOpacity);",
        "}"
      ].join("\n")
    });

    targets.forEach(function(t){
      var h = t.h || 62;
      var geo = new THREE.CylinderGeometry(t.rTop || 2.5, t.rBot || 9.5, h, 20, 1, true);
      var mesh = new THREE.Mesh(geo, shaftMat);
      mesh.position.set(t.x, (t.y || 0) + h * 0.45, t.z);
      mesh.rotation.z = t.rz !== undefined ? t.rz : -0.26;
      mesh.rotation.x = t.rx !== undefined ? t.rx : 0.16;
      parent.add(mesh);
      state.sunShaftMeshes.push({ mesh: mesh, mat: shaftMat, baseOp: t.opacity || 0.075 });
    });
  }

  /* ==================== 12. CORDILLERAS Y DUNAS 3D ESCULPIDAS CON SIMPLEXNOISE ==================== */
  function buildSculptedMountain(parent, opts){
    var preset = QUALITY_PRESETS[currentQuality];
    var segs = preset ? preset.mountainSegs : 56;
    var W = opts.width || 110, D = opts.depth || 110, H = opts.height || 68;
    var geo = new THREE.PlaneGeometry(W, D, segs, segs);
    geo.rotateX(-Math.PI / 2);

    var pos = geo.attributes.position;
    var colors = new Float32Array(pos.count * 3);
    var cLow  = new THREE.Color(opts.lowColor  || 0x2f5f32);
    var cMid  = new THREE.Color(opts.midColor  || 0x4b534c);
    var cRock = new THREE.Color(opts.rockColor || 0x5c5b58);
    var cPeak = new THREE.Color(opts.peakColor || 0xeaf1f8);
    var tmpC  = new THREE.Color();

    var seedX = opts.seedX || 1.7, seedZ = opts.seedZ || 2.9;
    var sharpness = opts.sharpness || 1.45;

    for (var i = 0; i < pos.count; i++){
      var vx = pos.getX(i), vz = pos.getZ(i);
      var nx = vx / (W * 0.5), nz = vz / (D * 0.5);
      var rad = Math.sqrt(nx * nx + nz * nz);
      var falloff = Math.max(0, 1.0 - Math.pow(rad, sharpness));
      falloff = falloff * falloff * (3.0 - 2.0 * falloff);

      var r1 = ridge2(vx * 0.022 + seedX, vz * 0.022 + seedZ, 4);
      var f1 = fbm2(vx * 0.055 + seedX * 2.0, vz * 0.055 - seedZ, 3);
      var crag = (r1 * 0.72 + (f1 * 0.5 + 0.5) * 0.28);
      var h = falloff * H * (0.48 + crag * 0.85);
      if (falloff < 0.02) h = -2.0;
      pos.setY(i, h);
    }

    geo.computeVertexNormals();
    var norm = geo.attributes.normal;

    for (var j = 0; j < pos.count; j++){
      var hy = pos.getY(j);
      var ny = norm.getY(j); // 1 = plano, 0 = acantilado vertical
      var altFrac = Math.max(0, Math.min(1, hy / Math.max(1, H * 0.92)));
      var steepness = Math.max(0, Math.min(1, (0.86 - ny) * 2.8));

      tmpC.copy(cLow).lerp(cMid, Math.min(1, altFrac * 1.4));
      tmpC.lerp(cRock, steepness);
      if (opts.snowLine && altFrac > opts.snowLine){
        var snowT = Math.min(1, (altFrac - opts.snowLine) / (1.0 - opts.snowLine) * 1.6) * (1.0 - steepness * 0.65);
        tmpC.lerp(cPeak, Math.max(0, snowT));
      }
      var jitter = fbm2(pos.getX(j) * 0.14, pos.getZ(j) * 0.14, 2) * 0.06;
      colors[j * 3]     = Math.max(0, Math.min(1, tmpC.r + jitter));
      colors[j * 3 + 1] = Math.max(0, Math.min(1, tmpC.g + jitter));
      colors[j * 3 + 2] = Math.max(0, Math.min(1, tmpC.b + jitter));
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    var mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: shared.plasterNorm,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: opts.roughness !== undefined ? opts.roughness : 0.88,
      metalness: 0.02
    });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(opts.x || 0, opts.y || -0.5, opts.z || 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  /* ==================== 13. POST-PROCESADO FÍLMICO NÍTIDO 4K (ZERO NUBLADO) ==================== */
  var CinematicShader = {
    uniforms: {
      tDiffuse: { value: null },
      uResolution: { value: new THREE.Vector2(1280, 720) },
      uTime: { value: 0.0 },
      uSharpen: { value: 0.32 },
      uVignette: { value: 0.15 },
      uChromatic: { value: 0.00025 },
      uGrain: { value: 0.004 },
      uTintShadow: { value: new THREE.Color(0.97, 0.99, 1.03) },
      uTintHighlight: { value: new THREE.Color(1.03, 1.01, 0.97) },
      uSaturation: { value: 1.08 }
    },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: [
      "uniform sampler2D tDiffuse;",
      "uniform vec2 uResolution;",
      "uniform float uTime;",
      "uniform float uSharpen;",
      "uniform float uVignette;",
      "uniform float uChromatic;",
      "uniform float uGrain;",
      "uniform vec3 uTintShadow;",
      "uniform vec3 uTintHighlight;",
      "uniform float uSaturation;",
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
      "    vec2 off = centered * dist2 * uChromatic * 3.5;",
      "    col.r = texture2D(tDiffuse, vUv + off).r;",
      "    col.g = texture2D(tDiffuse, vUv).g;",
      "    col.b = texture2D(tDiffuse, vUv - off).b;",
      "  } else {",
      "    col = texture2D(tDiffuse, vUv).rgb;",
      "  }",
      "",
      "  // Unsharp Mask sutil estilo PS5 para máxima nitidez en piedra, oro y relieves",
      "  if (uSharpen > 0.01){",
      "    vec2 px = 1.0 / max(uResolution, vec2(320.0));",
      "    vec3 blur = (",
      "      texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb +",
      "      texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb +",
      "      texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb +",
      "      texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb",
      "    ) * 0.25;",
      "    vec3 sharpDelta = clamp(col - blur, vec3(-0.35), vec3(0.35));",
      "    col = max(col + sharpDelta * uSharpen, vec3(0.0));",
      "  }",
      "",
      "  // Gradación fílmica limpia (sombras profundas y luces doradas)",
      "  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));",
      "  vec3 grade = mix(uTintShadow, uTintHighlight, smoothstep(0.08, 0.88, lum));",
      "  col *= grade;",
      "  float lum2 = dot(col, vec3(0.2126, 0.7152, 0.0722));",
      "  col = max(mix(vec3(lum2), col, uSaturation), vec3(0.0));",
      "",
      "  if (uVignette > 0.001){",
      "    float vig = 1.0 - smoothstep(0.28, 1.0, dist2 * 2.0) * uVignette;",
      "    col *= vig;",
      "  }",
      "  if (uGrain > 0.0001){",
      "    float n = hash12(vUv * uResolution + fract(uTime * 17.3)) - 0.5;",
      "    col += n * uGrain;",
      "  }",
      "  gl_FragColor = vec4(col, 1.0);",
      "}"
    ].join("\n")
  };

  function disposeComposer(){
    if (state.composer){
      try { if (state.composer.dispose) state.composer.dispose(); } catch (e) {}
      state.composer = null;
    }
    if (state.composerRT){
      try { state.composerRT.dispose(); } catch (e) {}
      state.composerRT = null;
    }
    state.renderPass = state.bloomPass = state.cinematicPass = state.outputPass = state.composerSceneRef = null;
  }

  function canUsePostProcess(){
    return !!(THREE.EffectComposer && THREE.RenderPass && THREE.UnrealBloomPass && THREE.ShaderPass && THREE.OutputPass);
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
    var dpr = computeEffectiveDpr();

    try {
      var isWebGL2 = !!(renderer.capabilities && renderer.capabilities.isWebGL2);
      state.composerRT = new THREE.WebGLRenderTarget(
        Math.max(1, Math.floor(w * dpr)),
        Math.max(1, Math.floor(h * dpr)),
        { type: (isWebGL2 && THREE.HalfFloatType) ? THREE.HalfFloatType : THREE.UnsignedByteType }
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
      noon:   { exposure: 1.03, shadow: [0.97, 0.99, 1.03], highlight: [1.03, 1.01, 0.97], sat: 1.08, bloomMult: 0.7 },
      sunset: { exposure: 1.06, shadow: [0.95, 0.90, 1.06], highlight: [1.10, 0.97, 0.87], sat: 1.13, bloomMult: 1.0 },
      dawn:   { exposure: 1.04, shadow: [0.94, 0.97, 1.06], highlight: [1.06, 0.99, 0.95], sat: 1.08, bloomMult: 0.9 },
      night:  { exposure: 1.12, shadow: [0.85, 0.93, 1.10], highlight: [1.10, 1.00, 0.88], sat: 1.06, bloomMult: 1.45 }
    };
    var g = timeGrades[timeMode] || timeGrades.noon;
    renderer.toneMappingExposure = g.exposure;

    if (state.bloomPass){
      // Solo bloom nocturno para mantener cielo diurno 100% cristalino y sin velo blanco
      state.bloomPass.enabled = !!(preset.bloom && timeMode === "night");
      state.bloomPass.strength = preset.bloomStrength * g.bloomMult;
      state.bloomPass.radius = preset.bloomRadius;
      state.bloomPass.threshold = preset.bloomThreshold;
    }
    if (state.cinematicPass && state.cinematicPass.uniforms){
      var u = state.cinematicPass.uniforms;
      var w = Math.max(1, window.innerWidth || 1280);
      var h = Math.max(1, window.innerHeight || 720);
      var dpr = computeEffectiveDpr();
      state.cinematicPass.enabled = !!preset.cinematic;
      u.uResolution.value.set(Math.floor(w * dpr), Math.floor(h * dpr));
      u.uSharpen.value = preset.sharpen;
      u.uVignette.value = preset.vignette;
      u.uChromatic.value = preset.chromatic;
      u.uGrain.value = preset.grain;
      u.uTintShadow.value.setRGB(g.shadow[0], g.shadow[1], g.shadow[2]);
      u.uTintHighlight.value.setRGB(g.highlight[0], g.highlight[1], g.highlight[2]);
      u.uSaturation.value = g.sat;
    }
    applyEveGrade(timeMode);
  }

  /* ==================== 14. ACTUALIZACIÓN DE MATERIALES PBR DE MAT ==================== */
  function upgradeMaterials(){
    var MAT = API.getMAT();
    if (!MAT) return;
    ensureSharedTextures();

    var preset = QUALITY_PRESETS[currentQuality];
    var aniso = getMaxAniso(preset.anisotropy);

    if (!state.materialsUpgraded){
      state.materialsUpgraded = true;

      // Mármol Carrara con vetas reales
      if (MAT.marble){
        MAT.marble.color.setHex(0xffffff);
        MAT.marble.map = shared.marbleSet.map;
        MAT.marble.normalMap = shared.marbleSet.normalMap;
        MAT.marble.normalScale = new THREE.Vector2(0.45, 0.45);
        MAT.marble.roughnessMap = shared.marbleSet.roughnessMap;
        MAT.marble.roughness = 0.24;
        MAT.marble.metalness = 0.06;
        MAT.marble.bumpMap = null;
        MAT.marble.needsUpdate = true;
      }
      // Caliza blanca de Tura
      if (MAT.whiteLimestone){
        MAT.whiteLimestone.map = shared.limestoneSet.map;
        MAT.whiteLimestone.normalMap = shared.limestoneSet.normalMap;
        MAT.whiteLimestone.normalScale = new THREE.Vector2(0.55, 0.55);
        MAT.whiteLimestone.roughnessMap = shared.limestoneSet.roughnessMap;
        MAT.whiteLimestone.roughness = 0.48;
        MAT.whiteLimestone.bumpMap = null;
        MAT.whiteLimestone.needsUpdate = true;
      }
      // Granito poligonal inca real
      if (MAT.incaGranite){
        MAT.incaGranite.map = shared.incaSet.map;
        MAT.incaGranite.normalMap = shared.incaSet.normalMap;
        MAT.incaGranite.normalScale = new THREE.Vector2(0.85, 0.85);
        MAT.incaGranite.roughness = 0.68;
        MAT.incaGranite.bumpMap = null;
        MAT.incaGranite.needsUpdate = true;
      }
      // Follaje y césped orgánico texturizado (cero plástico)
      if (MAT.foliage){
        MAT.foliage.color.setHex(0x88b87e);
        MAT.foliage.map = shared.turfSet.map;
        MAT.foliage.normalMap = shared.turfSet.normalMap;
        MAT.foliage.normalScale = new THREE.Vector2(0.65, 0.65);
        MAT.foliage.roughness = 0.84;
        MAT.foliage.needsUpdate = true;
      }
      if (MAT.foliageBright){
        MAT.foliageBright.color.setHex(0xaed48c);
        MAT.foliageBright.map = shared.turfSet.map;
        MAT.foliageBright.normalMap = shared.turfSet.normalMap;
        MAT.foliageBright.normalScale = new THREE.Vector2(0.58, 0.58);
        MAT.foliageBright.roughness = 0.80;
        MAT.foliageBright.needsUpdate = true;
      }
      // Corteza y madera de cedro tallada
      ["trunk", "darkTimber"].forEach(function(k){
        if (MAT[k]){
          MAT[k].color.setHex(k === "trunk" ? 0xc29c7c : 0xa67452);
          MAT[k].map = shared.barkSet.map;
          MAT[k].normalMap = shared.barkSet.normalMap;
          MAT[k].normalScale = new THREE.Vector2(0.85, 0.85);
          MAT[k].roughness = 0.82;
          MAT[k].needsUpdate = true;
        }
      });
      // Piedras y estucos con normal map fotogramétrico
      ["travertine", "graniteRed", "khmerSand", "petraPink", "cobble", "stuccoWhite", "terracotta", "cinnabarRed", "mayaBlue", "jadeGreen"].forEach(function(k){
        if (MAT[k]){
          MAT[k].normalMap = shared.plasterNorm;
          MAT[k].normalScale = new THREE.Vector2(0.38, 0.38);
          MAT[k].needsUpdate = true;
        }
      });
      // Metales nobles martillados con filigrana y reflejos HDRI reales
      if (MAT.gold){
        MAT.gold.normalMap = shared.metalFiligreeNorm;
        MAT.gold.normalScale = new THREE.Vector2(0.26, 0.26);
        MAT.gold.roughnessMap = shared.brushedMetalRough;
        MAT.gold.roughness = 0.19;
        MAT.gold.metalness = 0.97;
        MAT.gold.emissive = new THREE.Color(0x2a1800);
        MAT.gold.emissiveIntensity = 0.14;
        MAT.gold.needsUpdate = true;
      }
      if (MAT.orichalcum){
        MAT.orichalcum.normalMap = shared.metalFiligreeNorm;
        MAT.orichalcum.normalScale = new THREE.Vector2(0.32, 0.32);
        MAT.orichalcum.roughnessMap = shared.brushedMetalRough;
        MAT.orichalcum.roughness = 0.16;
        MAT.orichalcum.metalness = 0.96;
        MAT.orichalcum.emissive = new THREE.Color(0x882c00);
        MAT.orichalcum.emissiveIntensity = 0.52;
        MAT.orichalcum.needsUpdate = true;
      }
      if (MAT.silver){
        MAT.silver.normalMap = shared.metalFiligreeNorm;
        MAT.silver.normalScale = new THREE.Vector2(0.22, 0.22);
        MAT.silver.roughnessMap = shared.brushedMetalRough;
        MAT.silver.roughness = 0.15;
        MAT.silver.metalness = 0.96;
        MAT.silver.needsUpdate = true;
      }
      if (MAT.bronze){
        MAT.bronze.normalMap = shared.metalFiligreeNorm;
        MAT.bronze.normalScale = new THREE.Vector2(0.28, 0.28);
        MAT.bronze.roughnessMap = shared.brushedMetalRough;
        MAT.bronze.roughness = 0.26;
        MAT.bronze.metalness = 0.90;
        MAT.bronze.needsUpdate = true;
      }
      if (MAT.obsidian){
        MAT.obsidian.normalMap = shared.plasterNorm;
        MAT.obsidian.normalScale = new THREE.Vector2(0.14, 0.14);
        MAT.obsidian.roughness = 0.12;
        MAT.obsidian.metalness = 0.30;
        MAT.obsidian.needsUpdate = true;
      }
      ["lapisBrick", "ishtarRelief", "tangTile"].forEach(function(k){
        if (MAT[k]){
          MAT[k].roughness = 0.18;
          MAT[k].metalness = Math.max(MAT[k].metalness || 0, 0.18);
          MAT[k].needsUpdate = true;
        }
      });
    }

    // Anisotropía y fuerza de entorno
    Object.keys(MAT).forEach(function(key){
      var m = MAT[key];
      if (!m) return;
      ["map", "bumpMap", "roughnessMap", "normalMap"].forEach(function(slot){
        if (m[slot] && m[slot].anisotropy !== undefined){
          m[slot].anisotropy = aniso;
          m[slot].needsUpdate = true;
        }
      });
      if (m.envMapIntensity !== undefined){
        var base = (key === "gold" || key === "orichalcum" || key === "silver") ? 1.55
          : (key === "bronze" || key === "obsidian" || key === "tangTile" || key === "lapisBrick") ? 1.32
          : (key === "marble") ? 1.15 : 0.85;
        m.envMapIntensity = base * preset.envIntensity;
      }
    });
  }

  /* ==================== 15. ESCANEO Y ACTUALIZACIÓN DE LA GEOMETRÍA BASE DE LA CIUDAD ==================== */
  function upgradeCityBaseMeshes(civId){
    var world = API.getCityWorldGroup();
    var MAT = API.getMAT();
    var preset = QUALITY_PRESETS[currentQuality];
    if (!world || !MAT) return;

    var physWaterBlue = preset.waterShader ? createPhysicalWaterMaterial(false) : null;
    var physWaterTurq = preset.waterShader ? createPhysicalWaterMaterial(true) : null;
    var waterfallMat = preset.waterShader ? createWaterfallMaterial() : null;

    world.traverse(function(obj){
      if (!obj.isMesh || !obj.geometry) return;
      var gType = obj.geometry.type;
      var p = obj.geometry.parameters || {};

      // 1. Reemplazar agua plana por shader físico GLSL (idempotente al cambiar calidad en vivo)
      var wKind = obj.userData._gfxWaterKind;
      if (!wKind && (obj.material === MAT.waterBlue || obj.material === MAT.waterTurq)){
        var isVertical = (gType === "BoxGeometry" && p.height > 4.0);
        wKind = isVertical ? "waterfall" : (obj.material === MAT.waterTurq ? "turq" : "blue");
        obj.userData._gfxWaterKind = wKind;
      }
      if (!wKind && obj.name && /Rio_Nilo_Agua|Mar_Turquesa|Estanque|Canal|Oasis_Agua/i.test(obj.name)){
        wKind = /Mar_Turquesa|Estanque|Oasis/i.test(obj.name) ? "turq" : "river";
        obj.userData._gfxWaterKind = wKind;
      }
      if (wKind){
        if (wKind === "waterfall" && waterfallMat){
          obj.material = waterfallMat;
          obj.castShadow = false;
        } else if (wKind === "river" && preset.waterShader){
          var rOpts = obj.userData._gfxWaterOpts || { flowX: 0.05, flowZ: -1.0, flowSpeed: 1.85, waveAmp: 0.095 };
          obj.material = createPhysicalWaterMaterial(true, rOpts);
          obj.castShadow = false;
          obj.receiveShadow = false;
        } else if (wKind === "blue" && physWaterBlue){
          obj.material = physWaterBlue;
          obj.castShadow = false;
          obj.receiveShadow = false;
        } else if (wKind === "turq" && physWaterTurq){
          obj.material = physWaterTurq;
          obj.castShadow = false;
          obj.receiveShadow = false;
        }
        return;
      }

      // 2. Ocultar conos primitivos de montañas (9 lados) y esferas de neblina planas para sustituirlos por cordilleras 3D esculpidas
      if ((civId === "atlantis" || civId === "inca") && gType === "ConeGeometry" && p.radialSegments === 9 && p.height >= 12){
        obj.visible = false;
        return;
      }
      if (civId === "inca" && gType === "SphereGeometry" && p.radius >= 18 && obj.material && obj.material.transparent){
        obj.visible = false;
        return;
      }

      // 3. Aplicar textura de arena del desierto realista al suelo plano de Egipto, Babilonia y Petra
      if ((civId === "egypt" || civId === "babylon" || civId === "petra") && gType === "BoxGeometry" && p.width >= 300 && p.depth >= 300 && p.height <= 2){
        if (obj.material && !obj.material.map && obj.material.color){
          obj.material.map = shared.sandSet.map;
          obj.material.normalMap = shared.sandSet.normalMap;
          obj.material.normalScale = new THREE.Vector2(0.55, 0.55);
          obj.material.roughnessMap = shared.sandSet.roughnessMap;
          obj.material.roughness = 0.88;
          obj.material.needsUpdate = true;
        }
      }
    });

    // 3b. Piedra mojada oscura y brillante junto a la línea de agua ("wet stone go dark")
    applyWetStoneDarkening(world, civId);
    setTimeout(function(){ applyWetStoneDarkening(world, civId); }, 1800);
    setTimeout(function(){ applyWetStoneDarkening(world, civId); }, 4000);

    // 4. Reemplazar llamas cónicas estáticas por Fuego Volumétrico GLSL animado
    var flames = API.getCityFlames();
    if (flames && flames.length && state.gfxCityGroup){
      flames.forEach(function(fl){
        if (!fl || !fl.mesh) return;
        fl.mesh.visible = false;
        if (fl.core) fl.core.visible = false;

        var fMat = createVolumetricFireMaterial(fl.phase || 0);
        var planeGeo = new THREE.PlaneGeometry(0.95, 1.45, 4, 8);
        var f1 = new THREE.Mesh(planeGeo, fMat);
        f1.position.set(fl.mesh.position.x, fl.baseY + 0.15, fl.mesh.position.z);
        state.gfxCityGroup.add(f1);

        var f2 = new THREE.Mesh(planeGeo, fMat);
        f2.position.copy(f1.position);
        f2.rotation.y = Math.PI / 2;
        state.gfxCityGroup.add(f2);

        if (preset.extraDetail){
          var halo = new THREE.Sprite(new THREE.SpriteMaterial({
            map: shared.spriteSpark, color: 0xffa63d, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending
          }));
          halo.position.set(fl.mesh.position.x, fl.baseY + 0.05, fl.mesh.position.z);
          halo.scale.set(2.2, 2.2, 1);
          state.gfxCityGroup.add(halo);
          state.flameHalos.push({ sprite: halo, phase: fl.phase || 0 });
        }
      });
    }
  }

  /* ==================== 16. RIQUEZA MONUMENTAL Y PAISAJES ESCULPIDOS POR CIVILIZACIÓN ==================== */
  function buildCivMasterpieceDetails(parent, civId){
    var preset = QUALITY_PRESETS[currentQuality];
    var MAT = API.getMAT();

    if (civId === "atlantis"){
      // A. CORDILLERA VOLCÁNICA ESCULPIDA EN EL NORTE (Reemplaza conos primitivos)
      buildSculptedMountain(parent, {
        x: 0, y: -1.5, z: -146, width: 155, depth: 120, height: 74, sharpness: 1.35,
        lowColor: 0x265436, midColor: 0x3b4846, rockColor: 0x343840, peakColor: 0xeef5fc, snowLine: 0.72, seedX: 1.2, seedZ: 2.3
      });
      buildSculptedMountain(parent, {
        x: -88, y: -1.5, z: -124, width: 125, depth: 105, height: 56, sharpness: 1.45,
        lowColor: 0x29593a, midColor: 0x3e4b48, rockColor: 0x393d44, peakColor: 0xe8f1fa, snowLine: 0.78, seedX: 4.5, seedZ: 1.1
      });
      buildSculptedMountain(parent, {
        x: 88, y: -1.5, z: -124, width: 125, depth: 105, height: 58, sharpness: 1.45,
        lowColor: 0x29593a, midColor: 0x3e4b48, rockColor: 0x393d44, peakColor: 0xe8f1fa, snowLine: 0.78, seedX: 7.2, seedZ: 3.8
      });
      // Farallones marinos esculpidos enmarcando el horizonte Atlántico
      [[-122, 65, 42, 22], [126, 52, 46, 25], [-132, -32, 48, 28], [134, -28, 48, 26]].forEach(function(rk, idx){
        buildSculptedMountain(parent, {
          x: rk[0], y: -2.0, z: rk[1], width: rk[2], depth: rk[2], height: rk[3], sharpness: 1.6,
          lowColor: 0x2c4a3e, midColor: 0x3d444a, rockColor: 0x2f353d, seedX: 9.1 + idx * 2.1, seedZ: 5.4 + idx
        });
      });

      // B. GRAN MOSAICO SOLAR ATLANTE EN EL SUELO DE LA ACRÓPOLIS
      var mosaic = new THREE.Mesh(
        new THREE.CircleGeometry(18.15, 64),
        new THREE.MeshStandardMaterial({
          map: shared.atlantisMosaicTex,
          normalMap: shared.marbleSet.normalMap,
          normalScale: new THREE.Vector2(0.18, 0.18),
          roughness: 0.22,
          metalness: 0.25
        })
      );
      mosaic.rotation.x = -Math.PI / 2;
      mosaic.position.set(0, 2.51, 0);
      mosaic.receiveShadow = true;
      parent.add(mosaic);

      // C. CORONA DE ANILLOS ARMILARES DE ORICALCO Y CRISTAL SOLAR FLOTANDO SOBRE EL TEMPLO DE POSEIDÓN (ASOMBRO MONUMENTAL)
      var crownG = new THREE.Group();
      crownG.position.set(0, 23.8, 0);
      var crystalCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.9, 1),
        new THREE.MeshStandardMaterial({
          color: 0x64f0ff, emissive: 0x00d9ff, emissiveIntensity: 1.6, roughness: 0.08, metalness: 0.25
        })
      );
      crownG.add(crystalCore);
      var ring1 = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.16, 14, 48), MAT.orichalcum);
      var ring2 = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.13, 14, 48), MAT.gold);
      ring2.rotation.x = Math.PI * 0.35;
      var ring3 = new THREE.Mesh(new THREE.TorusGeometry(5.8, 0.10, 12, 48), MAT.silver);
      ring3.rotation.y = Math.PI * 0.28; ring3.rotation.x = -Math.PI * 0.22;
      crownG.add(ring1, ring2, ring3);
      parent.add(crownG);
      state.crystalRings.push({ group: crownG, core: crystalCore, r1: ring1, r2: ring2, r3: ring3, baseY: 23.8 });

      // D. ESTANDARTES REALES ONDEANTES + ESPUMA DE CANALES Y CASCADAS + RAYOS DE SOL
      if (preset.extraDetail){
        [[55, 7.2], [23, 8.1], [-23, 8.1], [-55, 7.2]].forEach(function(tp){
          [-5.2, 5.2].forEach(function(tx){
            createWavingBanner(parent, tx, tp[1], tp[0] + (tp[0] > 0 ? 1.75 : -1.75), 1.35, 4.4, 0x0b5ea8, 0xf4c44e, tp[0] > 0 ? 0 : Math.PI);
          });
        });

        var foamMat = new THREE.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.36, depthWrite: false });
        [24.4, 33.7, 46.3, 55.7, 72.3].forEach(function(r, idx){
          var ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.55, r + 0.55, 64), foamMat);
          ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02;
          parent.add(ring);
          state.waterfoamMeshes.push({ mesh: ring, phase: idx * 1.1 });
        });
        [-28, 28].forEach(function(wx, idx){
          var pool = new THREE.Mesh(new THREE.CircleGeometry(7.2, 24), foamMat);
          pool.rotation.x = -Math.PI / 2; pool.position.set(wx, 0.03, -102);
          parent.add(pool);
          state.waterfoamMeshes.push({ mesh: pool, phase: idx * 2.1 });
        });

        buildSunShafts(parent, [
          { x: 0, y: 4, z: 0, rTop: 4.0, rBot: 14.0, h: 68, opacity: 0.075 },
          { x: -14, y: 3, z: -14, rTop: 2.2, rBot: 7.5, h: 52, opacity: 0.055 },
          { x: 14, y: 3, z: -14, rTop: 2.2, rBot: 7.5, h: 52, opacity: 0.055 }
        ]);
      }

    } else if (civId === "egypt"){
      // A. MAR DE DUNAS ESCULPIDAS DEL SÁHARA EN EL HORIZONTE (sin solapar las pirámides)
      [
        { x: -175, z: -78, w: 130, d: 130, h: 25, sx: 2.1, sz: 1.4 },
        { x: -186, z: 48,  w: 135, d: 140, h: 29, sx: 5.3, sz: 2.8 },
        { x: -85,  z: 162, w: 155, d: 110, h: 22, sx: 8.4, sz: 4.1 },
        { x: -75,  z: -158,w: 150, d: 110, h: 24, sx: 3.9, sz: 7.2 }
      ].forEach(function(dn){
        buildSculptedMountain(parent, {
          x: dn.x, y: -1.5, z: dn.z, width: dn.w, depth: dn.d, height: dn.h, sharpness: 1.15,
          lowColor: 0xd9b372, midColor: 0xe4c284, rockColor: 0xc99c58, roughness: 0.92, seedX: dn.sx, seedZ: dn.sz
        });
      });

      // B. ESTANDARTES REALES ONDEANTES EN LOS PILONOS DEL TEMPLO DEL VALLE + JUNCOS DEL NILO + RAYOS SOLARES
      if (preset.extraDetail){
        [-10.5, 2.5].forEach(function(pz){
          createWavingBanner(parent, 50.1, 13.8, pz, 1.5, 5.4, 0xb72c22, 0xf4c44e, Math.PI / 2);
          createWavingBanner(parent, 49.9, 13.2, pz - 2.6, 1.15, 4.4, 0x164ca8, 0xf4c44e, Math.PI / 2);
        });

        // Orilla luminosa del Nilo
        var nileFoam = new THREE.Mesh(
          new THREE.PlaneGeometry(1.5, 340),
          new THREE.MeshBasicMaterial({ color: 0xe6f4ff, transparent: true, opacity: 0.30, depthWrite: false })
        );
        nileFoam.rotation.x = -Math.PI / 2;
        nileFoam.position.set(53.4, 0.02, 0);
        parent.add(nileFoam);
        state.waterfoamMeshes.push({ mesh: nileFoam, phase: 0.4 });

        // Rayos de sol dorados bajando sobre el piramidión de Keops y la Gran Esfinge
        buildSunShafts(parent, [
          { x: -46, y: 24, z: -25, rTop: 3.5, rBot: 16.0, h: 72, opacity: 0.075 },
          { x: 24,  y: 2,  z: 12,  rTop: 2.8, rBot: 11.0, h: 56, opacity: 0.065 }
        ]);
      }

    } else if (civId === "inca"){
      // A. CORDILLERA DE LOS ANDES Y HUAYNA PICCHU ESCULPIDOS EN 3D DE ALTA RESOLUCIÓN
      buildSculptedMountain(parent, {
        x: 0, y: -16, z: -118, width: 145, depth: 125, height: 98, sharpness: 1.55,
        lowColor: 0x26592e, midColor: 0x3b633c, rockColor: 0x5c5b57, peakColor: 0xdbe7f0, snowLine: 0.86, seedX: 2.4, seedZ: 1.7
      });
      buildSculptedMountain(parent, {
        x: -102, y: -20, z: -72, width: 135, depth: 135, height: 84, sharpness: 1.45,
        lowColor: 0x24522b, midColor: 0x365b38, rockColor: 0x575652, seedX: 6.1, seedZ: 3.2
      });
      buildSculptedMountain(parent, {
        x: 106, y: -20, z: -64, width: 135, depth: 135, height: 82, sharpness: 1.45,
        lowColor: 0x24522b, midColor: 0x365b38, rockColor: 0x575652, seedX: 8.8, seedZ: 5.6
      });
      // Montañas lejanas detrás de la cordillera
      buildSculptedMountain(parent, {
        x: -138, y: -24, z: 62, width: 140, depth: 140, height: 74, sharpness: 1.35,
        lowColor: 0x274f30, midColor: 0x3a5440, rockColor: 0x555655, seedX: 11.2, seedZ: 2.1
      });
      buildSculptedMountain(parent, {
        x: 138, y: -24, z: 68, width: 140, depth: 140, height: 76, sharpness: 1.35,
        lowColor: 0x274f30, midColor: 0x3a5440, rockColor: 0x555655, seedX: 14.5, seedZ: 6.9
      });

      // B. ESTANDARTES ANDINOS + RAYOS SOLARES SOBRE EL INTIHUATANA Y EL TORREÓN DEL SOL
      if (preset.extraDetail){
        createWavingBanner(parent, -4.5, 4.8, -24.2, 1.2, 3.6, 0xc93f2b, 0xf4c44e, 0);
        createWavingBanner(parent,  4.5, 4.8, -24.2, 1.2, 3.6, 0x1688a8, 0xf4c44e, 0);

        buildSunShafts(parent, [
          { x: -18, y: 7, z: -14, rTop: 2.6, rBot: 10.5, h: 64, opacity: 0.085 },
          { x: 18,  y: 4, z: -6,  rTop: 2.5, rBot: 9.5,  h: 58, opacity: 0.065 }
        ]);
      }

    } else if (civId === "petra"){
      // Acantilados esculpidos de arenisca rosa-coral alrededor del cañón
      buildSculptedMountain(parent, {
        x: 0, y: -2, z: -115, width: 220, depth: 110, height: 72, sharpness: 1.3,
        lowColor: 0xc9745a, midColor: 0xd98a6f, rockColor: 0xae5640, roughness: 0.88, seedX: 4.4, seedZ: 2.2
      });
      if (preset.extraDetail){
        buildSunShafts(parent, [{ x: 0, y: 2, z: -26, rTop: 3.0, rBot: 11.5, h: 60, opacity: 0.075 }]);
      }
    } else if (preset.extraDetail){
      // Rayos solares sutiles en el monumento principal de las otras 7 civilizaciones
      buildSunShafts(parent, [{ x: 0, y: 4, z: -28, rTop: 3.5, rBot: 13.0, h: 64, opacity: 0.06 }]);
    }

    // CIUDAD DENSA Y VIVA: Mercados policromados, ánforas cerámicas instanciadas y multitud ambiental
    if (preset.extraDetail){
      buildDenseCityProps(parent, civId);
    }
  }

  function buildDenseCityProps(parent, civId){
    var MAT = API.getMAT();
    var rnd = seededRand(8123 + civId.length * 41);
    var awningPalette = (civId === "atlantis") ? [0x0ea5e9, 0xf59e0b, 0xe11d48, 0x14b8a6]
      : (civId === "egypt") ? [0xd97706, 0x1d4ed8, 0xb91c1c, 0xeab308]
      : (civId === "inca")  ? [0xc93f2b, 0xeab308, 0x0d9488, 0x7c2d12]
      : [0xb91c1c, 0xd97706, 0x1d4ed8, 0x15803d];

    var stallSpots = [];
    if (civId === "atlantis"){
      for (var i = 0; i < 8; i++){
        var a = (i / 8) * Math.PI * 2 + 0.35;
        if (Math.abs(Math.sin(a)) < 0.24 || Math.abs(Math.cos(a)) < 0.24) continue;
        stallSpots.push({ x: Math.sin(a) * 60.5, z: Math.cos(a) * 60.5, y: 1.6, ry: a });
      }
    } else if (civId === "egypt"){
      [[-14, -15], [4, -15], [20, -15], [-14, 7], [4, 7], [44, 24], [44, -22]].forEach(function(p){
        stallSpots.push({ x: p[0], z: p[1], y: 0.0, ry: p[1] < 0 ? 0 : Math.PI });
      });
    } else if (civId === "inca"){
      [[-14, 28], [14, 28], [-24, -2], [28, 2], [12, 34]].forEach(function(p){
        stallSpots.push({ x: p[0], z: p[1], y: 1.1, ry: rnd() * Math.PI });
      });
    } else {
      [[-18, 24], [18, 24], [-18, 42], [18, 42], [-24, 8], [24, 8]].forEach(function(p){
        stallSpots.push({ x: p[0], z: p[1], y: API.getCityGroundHeight(p[0], p[1]), ry: p[0] < 0 ? Math.PI / 2 : -Math.PI / 2 });
      });
    }

    var postGeo = new THREE.CylinderGeometry(0.08, 0.09, 2.5, 6);
    var tableGeo = new THREE.BoxGeometry(3.0, 0.85, 1.35);
    var roofGeo = new THREE.BoxGeometry(3.4, 0.14, 2.2);

    stallSpots.forEach(function(sp, idx){
      var g = new THREE.Group();
      g.position.set(sp.x, sp.y, sp.z);
      g.rotation.y = sp.ry || 0;

      var table = new THREE.Mesh(tableGeo, MAT.darkTimber);
      table.position.y = 0.44; table.castShadow = true; table.receiveShadow = true; g.add(table);

      [[-1.4, -0.7], [1.4, -0.7], [-1.4, 0.7], [1.4, 0.7]].forEach(function(c){
        var post = new THREE.Mesh(postGeo, MAT.darkTimber);
        post.position.set(c[0], 1.25, c[1]); post.castShadow = true; g.add(post);
      });

      var awningMat = new THREE.MeshStandardMaterial({ color: awningPalette[idx % awningPalette.length], roughness: 0.68 });
      var awning = new THREE.Mesh(roofGeo, awningMat);
      awning.position.y = 2.52; awning.rotation.x = 0.14; awning.castShadow = true; g.add(awning);

      // Mercancías policromadas (especias, vasijas, telas doradas)
      for (var m = -1; m <= 1; m++){
        var goods = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.28, 0.36, 8),
          m === 0 ? MAT.gold : (m < 0 ? MAT.terracotta : MAT.lapisBrick)
        );
        goods.position.set(m * 0.75, 1.05, 0);
        g.add(goods);
      }
      parent.add(g);
    });

    // Ánforas cerámicas instanciadas (36 piezas repartidas por plazas y esquinas)
    var amphGeo = new THREE.LatheGeometry([
      new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.18, 0.05),
      new THREE.Vector2(0.32, 0.35), new THREE.Vector2(0.26, 0.68),
      new THREE.Vector2(0.12, 0.85), new THREE.Vector2(0.18, 0.96)
    ], 10);
    var amphMat = new THREE.MeshStandardMaterial({
      color: civId === "atlantis" ? 0xd88848 : 0xc8643c,
      normalMap: shared.plasterNorm, normalScale: new THREE.Vector2(0.3, 0.3), roughness: 0.52
    });
    var amphCount = Math.min(40, stallSpots.length * 4 + 12);
    var amphInst = new THREE.InstancedMesh(amphGeo, amphMat, amphCount);
    amphInst.castShadow = true; amphInst.receiveShadow = true;
    var dummy = new THREE.Object3D();
    for (var ai = 0; ai < amphCount; ai++){
      var base = stallSpots[ai % Math.max(1, stallSpots.length)];
      var ax = (base ? base.x : 0) + (rnd() - 0.5) * 6.5;
      var az = (base ? base.z : 0) + (rnd() - 0.5) * 6.5;
      var ay = base ? base.y : API.getCityGroundHeight(ax, az);
      dummy.position.set(ax, ay, az);
      dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
      var sc = 0.75 + rnd() * 0.55;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      amphInst.setMatrixAt(ai, dummy.matrix);
    }
    amphInst.instanceMatrix.needsUpdate = true;
    parent.add(amphInst);
  }

  /* ==================== 17. PARTÍCULAS ATMOSFÉRICAS FINAS Y BRASAS ==================== */
  function createParticleLayer(parent, opts){
    var preset = QUALITY_PRESETS[currentQuality];
    var count = Math.max(10, Math.round((opts.count || 90) * preset.particleScale));
    var pos = new Float32Array(count * 3);
    var col = new Float32Array(count * 3);
    var vel = new Float32Array(count * 3);
    var phase = new Float32Array(count);
    var rnd = seededRand(opts.seed || 1001);
    var cA = new THREE.Color(opts.colorA || 0xffffff);
    var cB = new THREE.Color(opts.colorB || opts.colorA || 0xffffff);
    var tmpC = new THREE.Color();

    var minX = opts.minX !== undefined ? opts.minX : -80, maxX = opts.maxX !== undefined ? opts.maxX : 80;
    var minY = opts.minY !== undefined ? opts.minY : 1.5, maxY = opts.maxY !== undefined ? opts.maxY : 20;
    var minZ = opts.minZ !== undefined ? opts.minZ : -80, maxZ = opts.maxZ !== undefined ? opts.maxZ : 80;

    for (var i = 0; i < count; i++){
      pos[i * 3]     = minX + rnd() * (maxX - minX);
      pos[i * 3 + 1] = minY + rnd() * (maxY - minY);
      pos[i * 3 + 2] = minZ + rnd() * (maxZ - minZ);
      vel[i * 3]     = (opts.vx || 0) + (rnd() - 0.5) * (opts.vSpreadX || 0.5);
      vel[i * 3 + 1] = (opts.vy || 0.2) + (rnd() - 0.5) * (opts.vSpreadY || 0.25);
      vel[i * 3 + 2] = (opts.vz || 0) + (rnd() - 0.5) * (opts.vSpreadZ || 0.5);
      phase[i] = rnd() * Math.PI * 2;
      tmpC.copy(cA).lerp(cB, rnd());
      col[i * 3] = tmpC.r; col[i * 3 + 1] = tmpC.g; col[i * 3 + 2] = tmpC.b;
    }

    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));

    var mat = new THREE.PointsMaterial({
      size: opts.size || 0.35,
      map: opts.smoke ? shared.spriteSmoke : (opts.spark ? shared.spriteSpark : shared.spriteSoft),
      vertexColors: true,
      transparent: true,
      opacity: opts.opacity !== undefined ? opts.opacity : 0.65,
      depthWrite: false,
      blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      sizeAttenuation: true
    });

    var pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    parent.add(pts);

    state.activeParticleCount += count;
    state.particleSystems.push({
      points: pts, pos: pos, vel: vel, phase: phase, count: count,
      bounds: { minX: minX, maxX: maxX, minY: minY, maxY: maxY, minZ: minZ, maxZ: maxZ },
      swirl: opts.swirl || 0.35
    });
  }

  function buildCivParticles(parent, civId){
    // 1. Brasas ascendentes en todos los braseros
    var flames = API.getCityFlames();
    if (flames && flames.length){
      var preset = QUALITY_PRESETS[currentQuality];
      var perBrazier = Math.max(3, Math.round(8 * preset.particleScale));
      var total = Math.min(200, flames.length * perBrazier);
      var pos = new Float32Array(total * 3), col = new Float32Array(total * 3), vel = new Float32Array(total * 3);
      var origins = new Float32Array(total * 3), phase = new Float32Array(total);
      var rnd = seededRand(5512);
      for (var i = 0; i < total; i++){
        var fl = flames[i % flames.length];
        var ox = fl.mesh.position.x, oy = fl.baseY, oz = fl.mesh.position.z;
        origins[i * 3] = ox; origins[i * 3 + 1] = oy; origins[i * 3 + 2] = oz;
        pos[i * 3] = ox + (rnd() - 0.5) * 0.45;
        pos[i * 3 + 1] = oy + rnd() * 4.2;
        pos[i * 3 + 2] = oz + (rnd() - 0.5) * 0.45;
        vel[i * 3] = (rnd() - 0.5) * 0.35;
        vel[i * 3 + 1] = 0.85 + rnd() * 1.15;
        vel[i * 3 + 2] = (rnd() - 0.5) * 0.35;
        phase[i] = rnd() * 6.28;
        col[i * 3] = 1.0; col[i * 3 + 1] = 0.58 + rnd() * 0.35; col[i * 3 + 2] = 0.14;
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      var mat = new THREE.PointsMaterial({
        size: 0.36, map: shared.spriteSpark, vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending
      });
      var pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      parent.add(pts);
      state.activeParticleCount += total;
      state.particleSystems.push({ points: pts, pos: pos, vel: vel, origins: origins, phase: phase, count: total, isEmber: true, maxRise: 4.8 });
    }

    // 2. Partículas finas por civilización (nunca obstruyen la cámara)
    if (civId === "atlantis"){
      createParticleLayer(parent, {
        count: 110, seed: 201, spark: true, additive: true, size: 0.32, opacity: 0.68,
        colorA: 0xffaa44, colorB: 0x64f0ff,
        minX: -48, maxX: 48, minY: 2.8, maxY: 24, minZ: -48, maxZ: 48, vy: 0.35, swirl: 0.55
      });
      [-28, 28].forEach(function(wx, idx){
        createParticleLayer(parent, {
          count: 32, seed: 210 + idx, smoke: true, size: 1.5, opacity: 0.24,
          colorA: 0xffffff, colorB: 0xbae6fd,
          minX: wx - 4, maxX: wx + 4, minY: 0.4, maxY: 6.0, minZ: -107, maxZ: -98, vy: 0.7, swirl: 0.4
        });
      });
    } else if (civId === "egypt"){
      createParticleLayer(parent, {
        count: 95, seed: 301, spark: false, size: 0.30, opacity: 0.26,
        colorA: 0xf6d594, colorB: 0xe8b96a,
        minX: -105, maxX: 75, minY: 1.6, maxY: 18, minZ: -80, maxZ: 80, vx: 1.9, vy: 0.06, vz: 0.45, swirl: 0.25
      });
      createParticleLayer(parent, {
        count: 65, seed: 302, spark: true, additive: true, size: 0.28, opacity: 0.58,
        colorA: 0xffe484, colorB: 0xffb347,
        minX: -35, maxX: 60, minY: 2.2, maxY: 16, minZ: -35, maxZ: 35, vx: 0.4, vy: 0.22, swirl: 0.4
      });
    } else if (civId === "inca"){
      createParticleLayer(parent, {
        count: 30, seed: 402, smoke: true, size: 0.75, opacity: 0.28,
        colorA: 0xffffff, colorB: 0xc2f2ff,
        minX: 9, maxX: 13, minY: 1.0, maxY: 3.6, minZ: 3, maxZ: 14, vy: 0.35, swirl: 0.3
      });
      createParticleLayer(parent, {
        count: 85, seed: 403, spark: true, additive: true, size: 0.28, opacity: 0.55,
        colorA: 0xffe999, colorB: 0xb7f5a3,
        minX: -48, maxX: 48, minY: 2.2, maxY: 16, minZ: -45, maxZ: 75, vx: 0.35, vy: 0.16, swirl: 0.45
      });
    } else if (civId === "changan"){
      createParticleLayer(parent, {
        count: 130, seed: 501, size: 0.42, opacity: 0.76,
        colorA: 0xffb7d0, colorB: 0xffe6f0,
        minX: -70, maxX: 70, minY: 1.5, maxY: 24, minZ: -55, maxZ: 65, vx: 0.65, vy: -0.55, vz: 0.3, swirl: 0.7
      });
    } else if (civId === "chichen" || civId === "angkor"){
      createParticleLayer(parent, {
        count: 110, seed: 601, spark: true, additive: true, size: 0.34, opacity: 0.68,
        colorA: 0xd8ff78, colorB: 0xffe066,
        minX: -75, maxX: 75, minY: 1.8, maxY: 16, minZ: -75, maxZ: 75, vy: 0.15, swirl: 0.6
      });
    } else {
      createParticleLayer(parent, {
        count: 85, seed: 801, spark: true, additive: true, size: 0.28, opacity: 0.52,
        colorA: 0xfff3cc, colorB: 0xc8e8ff,
        minX: -75, maxX: 75, minY: 2.0, maxY: 18, minZ: -75, maxZ: 75, vx: 0.4, vy: 0.15, swirl: 0.4
      });
    }
  }

  /* ==================== 18. HIERBA Y FLORES INSTANCIADAS CON VIENTO ==================== */
  function buildInstancedGrass(parent, civId){
    var preset = QUALITY_PRESETS[currentQuality];
    if (!preset || preset.grassCount <= 0) return;

    var zones = null, grassColor = 0x4b943a, flowerColor = 0xf4c44e;
    if (civId === "atlantis"){
      zones = [
        { type: "ring", rIn: 18.6, rOut: 22.8, y: 2.46 },
        { type: "ring", rIn: 35.2, rOut: 44.8, y: 1.82 }
      ];
      grassColor = 0x3f8f45; flowerColor = 0x64f0ff;
    } else if (civId === "inca"){
      zones = [
        { type: "rect", minX: -44, maxX: 44, minZ: -44, maxZ: 39, y: 1.1 },
        { type: "rect", minX: -42, maxX: 42, minZ: 43, maxZ: 76, y: null }
      ];
      grassColor = 0x4c9638; flowerColor = 0xe84a35; // Flores de Cantuta andinas
    } else if (civId === "egypt"){
      zones = [{ type: "rect", minX: 52.5, maxX: 60.5, minZ: -68, maxZ: 68, y: 0.02 }];
      grassColor = 0x5c9434; flowerColor = 0xfff0a8;
    } else if (civId === "chichen" || civId === "angkor" || civId === "tenochtitlan"){
      zones = [{ type: "ring", rIn: 56, rOut: 82, y: 0.05 }];
      grassColor = 0x387d34; flowerColor = 0xffb74d;
    } else {
      return;
    }

    var count = (civId === "egypt") ? Math.round(preset.grassCount * 0.55) : preset.grassCount;
    var grassMat = new THREE.MeshStandardMaterial({
      color: grassColor, roughness: 0.78, metalness: 0.0, side: THREE.DoubleSide
    });
    var inst = new THREE.InstancedMesh(shared.grassGeo, grassMat, count);
    inst.receiveShadow = true;

    var dummy = new THREE.Object3D();
    var rnd = seededRand(9191 + civId.length * 37);
    var col = new THREE.Color();
    var flCol = new THREE.Color(flowerColor);
    var placed = 0;

    for (var i = 0; i < count; i++){
      var z = zones[i % zones.length];
      var px, pz, py;
      if (z.type === "ring"){
        var ang = rnd() * Math.PI * 2;
        var rad = z.rIn + rnd() * (z.rOut - z.rIn);
        px = Math.cos(ang) * rad; pz = Math.sin(ang) * rad; py = z.y;
      } else {
        px = z.minX + rnd() * (z.maxX - z.minX);
        pz = z.minZ + rnd() * (z.maxZ - z.minZ);
        py = z.y !== null ? z.y : API.getCityGroundHeight(px, pz);
      }
      if (civId === "inca" && Math.abs(px) < 4.8 && pz > 38) continue;
      if (civId === "atlantis" && (Math.abs(px) < 4.8 || Math.abs(pz) < 4.8)) continue;

      dummy.position.set(px, py, pz);
      dummy.rotation.set(0, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.16);
      var sc = (civId === "egypt") ? (1.1 + rnd() * 1.4) : (0.75 + rnd() * 0.95);
      dummy.scale.set(sc, sc * (0.85 + rnd() * 0.55), sc);
      dummy.updateMatrix();
      inst.setMatrixAt(placed, dummy.matrix);

      if (rnd() > 0.89){
        col.copy(flCol);
      } else {
        col.setHex(grassColor).offsetHSL((rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.1);
      }
      if (inst.setColorAt) inst.setColorAt(placed, col);
      placed++;
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    parent.add(inst);
    state.grassMatRef = inst;
  }

  /* ==================== 19. AVES Y CÓNDORES EN EL CIELO ==================== */
  function buildSkyBirds(parent, civId){
    var preset = QUALITY_PRESETS[currentQuality];
    var count = preset ? preset.birdCount : 10;
    if (count <= 0) return;

    var birdColor = (civId === "inca") ? 0x1a1e24
      : (civId === "egypt" || civId === "petra") ? 0xf2ead9
      : (civId === "atlantis") ? 0xf8fbff : 0x3b3630;
    var wingSpan = (civId === "inca") ? 1.75 : 1.0;

    var mat = new THREE.MeshStandardMaterial({ color: birdColor, roughness: 0.72, side: THREE.DoubleSide });
    var bodyGeo = new THREE.ConeGeometry(0.14 * wingSpan, 0.78 * wingSpan, 6);
    bodyGeo.rotateX(Math.PI / 2);
    var wingGeo = new THREE.BoxGeometry(1.0 * wingSpan, 0.04, 0.34 * wingSpan);
    wingGeo.translate(0.48 * wingSpan, 0, 0);

    var rnd = seededRand(6420 + civId.length * 19);
    for (var i = 0; i < count; i++){
      var g = new THREE.Group();
      g.add(new THREE.Mesh(bodyGeo, mat));
      var lw = new THREE.Mesh(wingGeo, mat); lw.scale.x = -1; g.add(lw);
      var rw = new THREE.Mesh(wingGeo, mat); g.add(rw);
      parent.add(g);

      state.birds.push({
        group: g, lw: lw, rw: rw,
        cx: (rnd() - 0.5) * 42, cz: (rnd() - 0.5) * 42,
        radius: 28 + rnd() * 62, baseY: 22 + rnd() * 26,
        speed: (0.14 + rnd() * 0.16) * (rnd() > 0.5 ? 1 : -1),
        phase: rnd() * Math.PI * 2,
        flapSpeed: (civId === "inca" ? 3.0 : 6.2) + rnd() * 2.0
      });
    }
  }

  /* ==================== 20. PNJ CON INDUMENTARIA Y ANIMACIÓN NATURAL ==================== */
  function enhanceCitizens(civId){
    var walkers = API.getCityWalkers();
    if (!walkers || !walkers.length) return;

    var styles = {
      atlantis: { sash: 0xff8c38, head: 0xf7cb45, skin: 0xd4a37d },
      egypt:    { sash: 0x1d5db8, head: 0xf4c44e, skin: 0xc6885b },
      inca:     { sash: 0xc93f2b, head: 0xd99d30, skin: 0xbd7f54 },
      rome:     { sash: 0x9e1c24, head: 0x5c361d, skin: 0xd8a884 },
      athens:   { sash: 0x1c4eb8, head: 0x4b3322, skin: 0xd9aa86 },
      babylon:  { sash: 0x1146a8, head: 0x2b221a, skin: 0xc28658 },
      changan:  { sash: 0xe2aa1e, head: 0x1e1e24, skin: 0xdab08c },
      petra:    { sash: 0xb72c22, head: 0xf5f1e8, skin: 0xc78d62 },
      chichen:  { sash: 0x2b8a57, head: 0x1e88b8, skin: 0xb87a4e },
      tenochtitlan: { sash: 0xc93f2b, head: 0x2b8a57, skin: 0xb97b50 },
      angkor:   { sash: 0xf4a428, head: 0x26201c, skin: 0xb87e52 }
    };
    var st = styles[civId] || styles.atlantis;

    var sashMat = new THREE.MeshStandardMaterial({ color: st.sash, roughness: 0.62 });
    var headMat = new THREE.MeshStandardMaterial({ color: st.head, roughness: 0.35, metalness: (civId === "atlantis" || civId === "egypt") ? 0.65 : 0.1 });
    var skinMat = new THREE.MeshStandardMaterial({ color: st.skin, roughness: 0.60 });
    var legMat  = new THREE.MeshStandardMaterial({ color: 0x3a2e25, roughness: 0.82 });

    var armGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.58, 6); armGeo.translate(0, -0.26, 0);
    var legGeo = new THREE.CylinderGeometry(0.08, 0.065, 0.62, 6); legGeo.translate(0, -0.30, 0);

    walkers.forEach(function(w, idx){
      if (!w || !w.mesh) return;
      // Saltar llamas/alpacas (tienen más de 4 hijos)
      if (w.mesh.children && w.mesh.children.length > 4) return;
      if (w.mesh.userData._gfxEnhanced){
        if (w.mesh.userData._gfxLimbs) state.enhancedWalkers.push(w.mesh.userData._gfxLimbs);
        return;
      }
      w.mesh.userData._gfxEnhanced = true;

      var g = w.mesh;
      g.children.forEach(function(ch){ ch.position.y += 0.14; });

      var shoulders = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.24, 0.22, 10), sashMat);
      shoulders.position.y = 1.32; shoulders.castShadow = true; g.add(shoulders);
      var belt = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.275, 0.12, 10), headMat);
      belt.position.y = 0.84; g.add(belt);

      // Cabeza expresiva (ojos, pupilas, nariz, corona/tocado) + capa ondeante
      var headGroup = new THREE.Group();
      headGroup.position.y = 1.64;
      var hat = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.20, 0.15, 10), headMat);
      hat.position.y = 0.12; headGroup.add(hat);
      var eyeWhite = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.3 });
      var pupilMat = new THREE.MeshStandardMaterial({ color: 0x16161a, roughness: 0.2 });
      [-0.065, 0.065].forEach(function(ex){
        var eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), eyeWhite);
        eye.position.set(ex, 0.02, 0.16); headGroup.add(eye);
        var pup = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), pupilMat);
        pup.position.set(ex, 0.02, 0.182); headGroup.add(pup);
      });
      var nose = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.06, 0.05), skinMat);
      nose.position.set(0, -0.02, 0.175); headGroup.add(nose);
      g.add(headGroup);

      var cape = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.92), new THREE.MeshStandardMaterial({ color: st.sash, roughness: 0.72, side: THREE.DoubleSide }));
      cape.position.set(0, 0.96, -0.24); cape.rotation.x = 0.12; g.add(cape);

      var lArm = new THREE.Mesh(armGeo, skinMat); lArm.position.set(-0.30, 1.34, 0); lArm.castShadow = true; g.add(lArm);
      var rArm = new THREE.Mesh(armGeo, skinMat); rArm.position.set( 0.30, 1.34, 0); rArm.castShadow = true; g.add(rArm);
      var lLeg = new THREE.Mesh(legGeo, legMat);  lLeg.position.set(-0.11, 0.62, 0); lLeg.castShadow = true; g.add(lLeg);
      var rLeg = new THREE.Mesh(legGeo, legMat);  rLeg.position.set( 0.11, 0.62, 0); rLeg.castShadow = true; g.add(rLeg);

      var entry = { walker: w, lArm: lArm, rArm: rArm, lLeg: lLeg, rLeg: rLeg, headGroup: headGroup, cape: cape, phase: (w.phase || 0) + idx * 0.7 };
      w.mesh.userData._gfxLimbs = entry;
      state.enhancedWalkers.push(entry);
    });
  }

  /* ==================== 21. ILUMINACIÓN HDR/PBR Y SINCRONIZACIÓN DE HORA DEL DÍA ==================== */
  function ensureCityLights(){
    var cityScene = API.getCityScene();
    if (!cityScene) return;
    if (!state.rimLight){
      state.rimLight = new THREE.DirectionalLight(0x9ec5ff, 0.55);
      state.rimLight.castShadow = false;
      cityScene.add(state.rimLight);
    }
    if (!state.bounceLight){
      state.bounceLight = new THREE.DirectionalLight(0xffdfb8, 0.30);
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

    // 1. HDRI real del cielo para reflejos PBR hiperrealistas
    var hdri = getSkyHDRI(mode);
    if (hdri) cityScene.environment = hdri;
    var envByTime = { noon: 1.05, sunset: 0.95, dawn: 0.88, night: 0.32 };
    if ("environmentIntensity" in cityScene){
      cityScene.environmentIntensity = (envByTime[mode] || 1.0) * preset.envIntensity;
    }

    // 2. Sombras nítidas PCFSoftShadowMap
    sun.castShadow = true;
    var targetSize = preset.shadowMapSize;
    if (sun.shadow.mapSize.x !== targetSize || sun.shadow.mapSize.y !== targetSize){
      sun.shadow.mapSize.set(targetSize, targetSize);
      if (sun.shadow.map){ sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    var fr = preset.shadowFrustum;
    sun.shadow.camera.left = -fr; sun.shadow.camera.right = fr;
    sun.shadow.camera.top = fr;   sun.shadow.camera.bottom = -fr;
    sun.shadow.camera.near = 8;   sun.shadow.camera.far = 360;
    sun.shadow.bias = -0.00032;
    sun.shadow.normalBias = 0.032;
    sun.shadow.camera.updateProjectionMatrix();

    // 3. Luz de contraluz y rebote GI
    if (state.rimLight && state.bounceLight){
      state.rimLight.visible = !!preset.rimLight;
      state.bounceLight.visible = !!preset.rimLight;
      var rimCfg = {
        noon:   { c: 0x9ecaff, i: 0.58, bc: 0xffe2b8, bi: 0.30 },
        sunset: { c: 0x6f7cc7, i: 0.68, bc: 0xff8c42, bi: 0.42 },
        dawn:   { c: 0xffc6a8, i: 0.55, bc: 0x8ea9d8, bi: 0.28 },
        night:  { c: 0x2c4b82, i: 0.45, bc: 0x4a2a14, bi: 0.18 }
      };
      var rc = rimCfg[mode] || rimCfg.noon;
      state.rimLight.color.setHex(rc.c); state.rimLight.intensity = rc.i;
      state.rimLight.position.set(-sun.position.x * 0.7, Math.max(35, sun.position.y * 0.6), -sun.position.z * 0.7);
      state.bounceLight.color.setHex(rc.bc); state.bounceLight.intensity = rc.bi;
    }

    // 4. Perspectiva aérea cristalina (cero neblina pesada)
    var fogDens = ({ noon: 0.00055, sunset: 0.00085, dawn: 0.00080, night: 0.0012 }[mode] || 0.00055) * preset.fogMult;
    if (cityScene.fog && cityScene.fog.density !== undefined){
      cityScene.fog.density = fogDens;
    }

    // 5. Cielo despejado y sincronización de Agua GLSL + Nubes GLSL + Luna + Rayos de sol
    var sky = API.getCitySky();
    if (sky && sky.material && sky.material.uniforms){
      var u = sky.material.uniforms;
      if (u.cloudCoverage) u.cloudCoverage.value = 0.14;
      if (u.cloudDensity) u.cloudDensity.value = 0.16;
    }

    var sunDir = sun.position.clone().normalize();
    var skyPal = {
      noon:   { sky: 0x3b86d6, hor: 0xcbe4fa, sun: 0xfff5dd, cld: 0xffffff, shd: 0xa0b9d8, cldOp: 0.68, shaft: 1.0 },
      sunset: { sky: 0x3c4b82, hor: 0xff9a58, sun: 0xffa64d, cld: 0xffd2a6, shd: 0x62466e, cldOp: 0.78, shaft: 1.35 },
      dawn:   { sky: 0x5276b8, hor: 0xffd2ba, sun: 0xffdbb8, cld: 0xffe8de, shd: 0x828eb0, cldOp: 0.70, shaft: 1.1 },
      night:  { sky: 0x0b1630, hor: 0x162646, sun: 0x8db4f0, cld: 0x2a3c5e, shd: 0x0c1428, cldOp: 0.36, shaft: 0.25 }
    };
    var sp = skyPal[mode] || skyPal.noon;

    state.waterUniforms.forEach(function(wu){
      wu.uSunDir.value.copy(sunDir);
      wu.uSunColor.value.setHex(sp.sun);
      wu.uSkyColor.value.setHex(sp.sky);
      wu.uHorizonColor.value.setHex(sp.hor);
      if (cityScene.fog) wu.uFogColor.value.copy(cityScene.fog.color);
      wu.uFogDensity.value = fogDens;
    });
    state.waterfallUniforms.forEach(function(wfu){
      wfu.uSunColor.value.setHex(sp.sun);
    });
    if (state.cloudDomeMat){
      state.cloudDomeMat.uniforms.uSunDir.value.copy(sunDir);
      state.cloudDomeMat.uniforms.uCloudCol.value.setHex(sp.cld);
      state.cloudDomeMat.uniforms.uShadowCol.value.setHex(sp.shd);
      state.cloudDomeMat.uniforms.uSunCol.value.setHex(sp.sun);
      state.cloudDomeMat.uniforms.uOpacity.value = sp.cldOp;
    }
    if (state.moonGroup){
      state.moonGroup.visible = (mode === "night");
    }
    state.sunShaftMeshes.forEach(function(sh){
      sh.mat.uniforms.uColor.value.setHex(sp.sun);
      sh.mat.uniforms.uOpacity.value = sh.baseOp * sp.shaft;
      sh.mesh.visible = (mode !== "night");
    });

    syncCinematicUniforms(mode);
  }

  /* ==================== 22. LIMPIEZA GPU Y CONSTRUCCIÓN DE CIUDAD ==================== */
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
    state.waterUniforms = [];
    state.waterfallUniforms = [];
    state.fireUniforms = [];
    state.bannerUniforms = [];
    state.sunShaftMeshes = [];
    state.cloudDomeMat = null;
    state.cloudDomeMesh = null;
    state.moonGroup = null;
    state.crystalRings = [];
    state.particleSystems = [];
    state.birds = [];
    state.waterfoamMeshes = [];
    state.flameHalos = [];
    state.enhancedWalkers = [];
    state.grassMatRef = null;
    state.activeParticleCount = 0;
  }

  function setupCityVisuals(civ){
    var cityScene = API.getCityScene();
    if (!cityScene || !civ) return;

    ensureSharedTextures();
    upgradeMaterials();
    cleanupCityGfx();

    state.gfxCityGroup = new THREE.Group();
    state.gfxCityGroup.name = "GFX_HyperRealPS5";
    cityScene.add(state.gfxCityGroup);

    upgradeCityBaseMeshes(civ.id);
    buildCloudDomeAndMoon(state.gfxCityGroup);
    buildCivMasterpieceDetails(state.gfxCityGroup, civ.id);
    buildCivParticles(state.gfxCityGroup, civ.id);
    buildInstancedGrass(state.gfxCityGroup, civ.id);
    buildSkyBirds(state.gfxCityGroup, civ.id);
    enhanceCitizens(civ.id);

    applyLightingForTime(API.getCityTimeMode() || "noon");
    rebuildComposer();
  }

  /* ==================== 23. BUCLE POR FRAME (onTick) ==================== */
  function onTick(dt, elapsed, mode){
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

    // 1. Shaders GLSL en tiempo real (Agua, Cascadas, Fuego, Estandartes, Nubes, Cine, GI Bounce)
    if (sharedWetTimeUniform) sharedWetTimeUniform.value = elapsed;
    for (var wi = 0; wi < state.waterUniforms.length; wi++) state.waterUniforms[wi].uTime.value = elapsed;
    for (var wfi = 0; wfi < state.waterfallUniforms.length; wfi++) state.waterfallUniforms[wfi].uTime.value = elapsed;
    for (var fi = 0; fi < state.fireUniforms.length; fi++) state.fireUniforms[fi].uTime.value = elapsed;
    for (var bni = 0; bni < state.bannerUniforms.length; bni++) state.bannerUniforms[bni].uTime.value = elapsed;
    if (state.cloudDomeMat) state.cloudDomeMat.uniforms.uTime.value = elapsed;
    if (state.cinematicPass && state.cinematicPass.enabled){
      state.cinematicPass.uniforms.uTime.value = elapsed;
    }

    // 2. Corona armilar de cristal y oricalco en La Atlántida
    for (var ci = 0; ci < state.crystalRings.length; ci++){
      var cr = state.crystalRings[ci];
      cr.group.position.y = cr.baseY + Math.sin(elapsed * 1.4) * 0.45;
      cr.core.rotation.y = elapsed * 0.85;
      cr.r1.rotation.y = elapsed * 0.55; cr.r1.rotation.x = Math.sin(elapsed * 0.4) * 0.35;
      cr.r2.rotation.z = -elapsed * 0.42;
      cr.r3.rotation.y = -elapsed * 0.28; cr.r3.rotation.z = elapsed * 0.22;
    }

    // 3. Parpadeo orgánico de braseros
    var fireLights = API.getCityFireLights();
    var timeMode = API.getCityTimeMode();
    if (fireLights && fireLights.length && timeMode !== "noon"){
      var baseFire = timeMode === "night" ? 15.0 : (timeMode === "sunset" ? 4.2 : 2.6);
      for (var fli = 0; fli < fireLights.length; fli++){
        var flick = 1.0 + Math.sin(elapsed * 11.3 + fli * 2.1) * 0.14 + Math.sin(elapsed * 23.7 + fli * 4.3) * 0.07;
        fireLights[fli].intensity = baseFire * flick;
      }
    }
    for (var hi = 0; hi < state.flameHalos.length; hi++){
      var hl = state.flameHalos[hi];
      var sc = 2.0 + Math.sin(elapsed * 12.5 + hl.phase) * 0.32;
      hl.sprite.scale.set(sc, sc, 1);
    }

    // 4. Partículas y brasas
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
            arr[i3]     = orig[i3] + Math.sin(elapsed * 7.1 + i) * 0.22;
            arr[i3 + 1] = orig[i3 + 1];
            arr[i3 + 2] = orig[i3 + 2] + Math.cos(elapsed * 6.3 + i) * 0.22;
          }
        }
      } else {
        var b = sys.bounds, sw = sys.swirl;
        for (var j = 0; j < sys.count; j++){
          var j3 = j * 3;
          arr[j3]     += (vel[j3] + Math.sin(elapsed * 0.9 + ph[j]) * sw) * dt;
          arr[j3 + 1] += (vel[j3 + 1] + Math.cos(elapsed * 0.7 + ph[j]) * (sw * 0.25)) * dt;
          arr[j3 + 2] += (vel[j3 + 2] + Math.cos(elapsed * 0.85 + ph[j]) * sw) * dt;
          if (arr[j3] > b.maxX) arr[j3] = b.minX; else if (arr[j3] < b.minX) arr[j3] = b.maxX;
          if (arr[j3 + 1] > b.maxY) arr[j3 + 1] = b.minY; else if (arr[j3 + 1] < b.minY) arr[j3 + 1] = b.maxY;
          if (arr[j3 + 2] > b.maxZ) arr[j3 + 2] = b.minZ; else if (arr[j3 + 2] < b.minZ) arr[j3 + 2] = b.maxZ;
        }
      }
      sys.points.geometry.attributes.position.needsUpdate = true;
    }

    // 5. Aves y cóndores planeando
    for (var bi = 0; bi < state.birds.length; bi++){
      var bd = state.birds[bi];
      var ang = elapsed * bd.speed + bd.phase;
      bd.group.position.set(bd.cx + Math.cos(ang) * bd.radius, bd.baseY + Math.sin(elapsed * 0.7 + bd.phase) * 2.4, bd.cz + Math.sin(ang) * bd.radius);
      bd.group.rotation.y = Math.atan2(-Math.sin(ang) * bd.speed, Math.cos(ang) * bd.speed);
      var flap = Math.sin(elapsed * bd.flapSpeed + bd.phase) * 0.55;
      bd.lw.rotation.z = -flap; bd.rw.rotation.z = flap;
    }

    // 6. Caminar expresivo de PNJ (brazos, piernas, capa y cabeza)
    for (var wki = 0; wki < state.enhancedWalkers.length; wki++){
      var ew = state.enhancedWalkers[wki];
      var stride = elapsed * (ew.walker.speed || 0.5) * 9.0 + ew.phase;
      var swing = Math.sin(stride) * 0.42;
      ew.lLeg.rotation.x = swing; ew.rLeg.rotation.x = -swing;
      ew.lArm.rotation.x = -swing * 0.75; ew.rArm.rotation.x = swing * 0.75;
      if (ew.headGroup) ew.headGroup.rotation.y = Math.sin(elapsed * 0.7 + ew.phase) * 0.24;
      if (ew.cape) ew.cape.rotation.x = 0.14 + Math.abs(swing) * 0.35;
    }

    // 7. Espuma de agua pulsante + escalado dinámico de resolución (si modo === "dinamica")
    for (var fmi = 0; fmi < state.waterfoamMeshes.length; fmi++){
      var fm = state.waterfoamMeshes[fmi];
      fm.mesh.material.opacity = 0.26 + Math.sin(elapsed * 1.8 + fm.phase) * 0.10;
    }
    if (resolutionMode === "dinamica" && dt > 0){
      dynamicAdaptAccum += dt;
      if (dynamicAdaptAccum >= 1.5){
        dynamicAdaptAccum = 0;
        var prev = dynamicDprScale;
        if (state.fps < 48) dynamicDprScale = Math.max(0.65, dynamicDprScale - 0.1);
        else if (state.fps > 57) dynamicDprScale = Math.min(1.0, dynamicDprScale + 0.08);
        if (Math.abs(dynamicDprScale - prev) > 0.01) applyRenderResolution();
      }
    }
  }

  /* ==================== 24. API PÚBLICA window.GameGraphics ==================== */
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
    if (document.documentElement.classList.contains("partida")) return; // allí las ciudades son los pines del globo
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

    try { if (window.localStorage) window.localStorage.setItem(QUALITY_STORAGE_KEY, key); } catch (e) {}

    applyRenderResolution();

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

  function getQuality(){ return currentQuality; }

  function setResolutionMode(mode){
    var m = String(mode || "nativa").toLowerCase();
    if (m !== "nativa" && m !== "4k" && m !== "dinamica") m = "nativa";
    resolutionMode = m;
    if (m !== "dinamica") dynamicDprScale = 1.0;
    try { if (window.localStorage) window.localStorage.setItem(RES_MODE_KEY, m); } catch (e) {}
    applyRenderResolution();
    try {
      window.dispatchEvent(new CustomEvent("gamegraphics:resolution", { detail: { mode: m, pixelRatio: computeEffectiveDpr() } }));
    } catch (e) {}
    return m;
  }

  function getResolutionMode(){ return resolutionMode; }

  function setPixelRatioMax(n){
    if (n === null || n === undefined || n === "auto"){
      customPixelRatioMax = null;
    } else {
      var v = parseFloat(n);
      if (!isNaN(v)) customPixelRatioMax = Math.max(0.5, Math.min(3.0, v));
    }
    applyRenderResolution();
    return getPixelRatioMax();
  }

  function getPixelRatioMax(){
    var preset = QUALITY_PRESETS[currentQuality] || QUALITY_PRESETS.alto;
    return customPixelRatioMax !== null ? customPixelRatioMax : preset.pixelRatioMax;
  }

  function getStats(){
    var preset = QUALITY_PRESETS[currentQuality];
    var info = renderer && renderer.info ? renderer.info : null;
    var dpr = renderer && renderer.getPixelRatio ? renderer.getPixelRatio() : 1;
    var rw = Math.round((window.innerWidth || 1280) * dpr);
    var rh = Math.round((window.innerHeight || 720) * dpr);
    return {
      quality: currentQuality,
      qualityLabel: preset ? preset.label : currentQuality,
      resolutionMode: resolutionMode,
      renderWidth: rw,
      renderHeight: rh,
      fps: state.fps,
      frameTimeMs: state.frameTimeMs,
      drawCalls: info && info.render ? info.render.calls : 0,
      triangles: info && info.render ? info.render.triangles : 0,
      geometries: info && info.memory ? info.memory.geometries : 0,
      textures: info && info.memory ? info.memory.textures : 0,
      particles: state.activeParticleCount,
      postProcessing: !!(state.composer && preset && preset.postProcess),
      shadowMapSize: preset ? preset.shadowMapSize : 2048,
      pixelRatio: dpr
    };
  }

  /* ==================== 15b. PIEDRA MOJADA OSCURA Y BRILLANTE (WET STONE GO DARK) ==================== */
  var CIV_WATER_LEVELS = {
    atlantis: -0.45,
    egypt: -0.35,
    babylon: 0.06,
    changan: -0.18,
    petra: 0.58,
    tenochtitlan: -0.35,
    angkor: -0.35
  };

  var sharedWetTimeUniform = { value: 0.0 };

  function patchMaterialWetStone(mat, waterY){
    if (!mat || mat.isShaderMaterial || mat.transparent || mat.userData._wetStonePatched) return;
    if (!mat.isMeshStandardMaterial && !mat.isMeshPhysicalMaterial) return;
    mat.userData._wetStonePatched = true;
    var prevCompile = mat.onBeforeCompile;
    mat.onBeforeCompile = function(shader){
      if (typeof prevCompile === "function") prevCompile(shader);
      shader.uniforms.uWetWaterY = { value: waterY };
      shader.uniforms.uWetTime = sharedWetTimeUniform;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWetWPos;\nvarying vec3 vWetWNorm;")
        .replace(
          "#include <worldpos_vertex>",
          "#include <worldpos_vertex>\nvWetWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWetWNorm = normalize(mat3(modelMatrix) * objectNormal);"
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uWetWaterY;\nuniform float uWetTime;\nvarying vec3 vWetWPos;\nvarying vec3 vWetWNorm;")
        .replace(
          "#include <color_fragment>",
          "#include <color_fragment>\n" +
          "float wetSplash = sin(vWetWPos.x * 0.85 + vWetWPos.z * 0.72) * 0.18 + cos(vWetWPos.x * 1.9 - vWetWPos.z * 1.6) * 0.08;\n" +
          "float wetH = vWetWPos.y - (uWetWaterY + wetSplash);\n" +
          "float dryFactor = smoothstep(0.05, 1.55, wetH);\n" +
          "diffuseColor.rgb *= mix(0.36, 1.0, dryFactor);"
        )
        .replace(
          "#include <roughnessmap_fragment>",
          "#include <roughnessmap_fragment>\n" +
          "float wetSplashR = sin(vWetWPos.x * 0.85 + vWetWPos.z * 0.72) * 0.18 + cos(vWetWPos.x * 1.9 - vWetWPos.z * 1.6) * 0.08;\n" +
          "float dryFactorR = smoothstep(0.05, 1.55, vWetWPos.y - (uWetWaterY + wetSplashR));\n" +
          "roughnessFactor = mix(0.10, roughnessFactor, dryFactorR);"
        )
        .replace(
          "#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\n" +
          "// 7. Global Illumination: rebote luminoso turquesa-dorado del agua iluminando barcos, arcos y muelles\n" +
          "float giH = vWetWPos.y - uWetWaterY;\n" +
          "float giProx = smoothstep(7.2, 0.05, giH) * smoothstep(-0.4, 0.15, giH);\n" +
          "float giFacing = clamp(0.35 - vWetWNorm.y * 0.65, 0.0, 1.0);\n" +
          "float giCaustic = 0.55 + 0.45 * sin(vWetWPos.x * 1.6 + uWetTime * 2.2 + sin(vWetWPos.z * 1.4 - uWetTime * 1.7));\n" +
          "totalEmissiveRadiance += vec3(0.06, 0.24, 0.28) * giProx * giFacing * giCaustic * 0.52;"
        );
    };
    mat.customProgramCacheKey = function(){ return "wet_stone_gi_" + waterY.toFixed(2); };
    mat.needsUpdate = true;
  }

  function applyWetStoneDarkening(rootGroup, civId){
    if (!rootGroup || !(civId in CIV_WATER_LEVELS)) return;
    var wy = CIV_WATER_LEVELS[civId];
    rootGroup.traverse(function(obj){
      if (!obj.isMesh || !obj.material) return;
      if (obj.userData && obj.userData._gfxWaterKind) return;
      if (obj.name && /agua|water|nilo|mar|canal|estanque|oasis|copa|hoja|leaf|foliage|palm|cipres/i.test(obj.name)) return;
      var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (var i = 0; i < mats.length; i++){
        patchMaterialWetStone(mats[i], wy);
      }
    });
  }

  window.GameGraphics = {
    setQuality: setQuality,
    getQuality: getQuality,
    setResolutionMode: setResolutionMode,
    getResolutionMode: getResolutionMode,
    setPixelRatioMax: setPixelRatioMax,
    getPixelRatioMax: getPixelRatioMax,
    getStats: getStats,
    setStyle: function(s){ return setEveStyle(s); },
    getStyle: function(){ return eveStyleName; },
    getPresets: function(){ return ["bajo", "medio", "alto", "ultra"]; },
    createFluidWaterMaterial: createPhysicalWaterMaterial,
    applyWetStone: applyWetStoneDarkening,
    presets: QUALITY_PRESETS
  };

  /* ===== GRAFICOS: ROCAS, GRAVA Y ÁRBOLES REALISTAS INSTANCIADOS (11 CIVILIZACIONES) ===== */
  var nat = { group: null };

  function natNoise(x, y, z){
    return Math.sin(x * 2.1 + Math.sin(y * 1.7 + z * 0.9)) * 0.5 + Math.sin(y * 2.9 + Math.sin(z * 2.3 + x * 1.1)) * 0.3 + Math.sin(z * 3.7 + x * 1.9 + y * 0.7) * 0.2;
  }

  function natMerge(parts){
    var total = 0, i;
    var ng = parts.map(function(p){ var g = p.index ? p.toNonIndexed() : p; total += g.attributes.position.count; return g; });
    var pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3), uv = new Float32Array(total * 2);
    var o = 0;
    ng.forEach(function(g){
      var n = g.attributes.position.count;
      pos.set(g.attributes.position.array, o * 3);
      if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
      if (g.attributes.color) col.set(g.attributes.color.array, o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
      o += n;
    });
    var out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    out.setAttribute("color", new THREE.BufferAttribute(col, 3));
    out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    return out;
  }

  function natColorize(g, fn){
    var p = g.attributes.position, n = p.count, c = new Float32Array(n * 3);
    for (var i = 0; i < n; i++){
      var rgb = fn(p.getX(i), p.getY(i), p.getZ(i), i);
      c[i * 3] = rgb[0]; c[i * 3 + 1] = rgb[1]; c[i * 3 + 2] = rgb[2];
    }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    return g;
  }

  // Roca irregular: icosaedro desplazado por ruido, base aplastada, musgo/polvo en vertex color
  function natRockGeo(seed, detail, mossy, sandy){
    var g = new THREE.IcosahedronGeometry(1, detail);
    var p = g.attributes.position;
    var sx = 0.8 + (seed % 5) * 0.12, sz = 0.7 + (seed % 3) * 0.2;
    for (var i = 0; i < p.count; i++){
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      var k = 1 + natNoise(x * 1.6 + seed, y * 1.6, z * 1.6 - seed) * 0.32 + natNoise(x * 4.2, y * 4.2 + seed, z * 4.2) * 0.09;
      x *= k * sx; y *= k * 0.72; z *= k * sz;
      if (y < -0.45) y = -0.45 + (y + 0.45) * 0.15;
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    var nrm = g.attributes.normal;
    natColorize(g, function(x, y, z, i){
      var up = nrm.getY(i);
      var v = 0.78 + natNoise(x * 5, y * 5, z * 5) * 0.16;
      var r = v, gg = v * 0.98, b = v * 0.94;
      if (mossy && up > 0.55){ r *= 0.62; gg *= 1.04; b *= 0.55; }
      if (sandy && y < -0.1){ r *= 1.12; gg *= 1.0; b *= 0.82; }
      return [r, gg, b];
    });
    return g;
  }

  function natBlob(r, x, y, z, seed, cLo, cHi){
    var g = new THREE.IcosahedronGeometry(r, 1);
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++){
      var px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
      var k = 1 + natNoise(px * 1.4 + seed, py * 1.4, pz * 1.4) * 0.28;
      p.setXYZ(i, px * k + x, py * k * 0.82 + y, pz * k + z);
    }
    g.computeVertexNormals();
    return natColorize(g, function(px, py){
      var t = Math.max(0, Math.min(1, (py - (y - r)) / (r * 1.7)));
      return [cLo[0] + (cHi[0] - cLo[0]) * t, cLo[1] + (cHi[1] - cLo[1]) * t, cLo[2] + (cHi[2] - cLo[2]) * t];
    });
  }

  function natBranch(x0, y0, z0, x1, y1, z1, r0, r1, bark){
    var dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    var g = new THREE.CylinderGeometry(r1, r0, len, 6, 1);
    g.rotateX(Math.PI / 2);
    var m = new THREE.Matrix4().lookAt(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1), new THREE.Vector3(0, 1, 0));
    g.applyMatrix4(m);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return natColorize(g, function(x, y){ var s = 0.8 + natNoise(x * 9, y * 6, 0) * 0.2; return [bark[0] * s, bark[1] * s, bark[2] * s]; });
  }

  function natBroadleafGeo(seed, leafLo, leafHi){
    var bark = [0.36, 0.26, 0.17], parts = [];
    var h = 5.2;
    parts.push(natBranch(0, 0, 0, 0.15, h * 0.62, 0.1, 0.34, 0.16, bark));
    parts.push(natBranch(0.1, h * 0.45, 0.05, 1.5, h * 0.8, 0.5, 0.12, 0.06, bark));
    parts.push(natBranch(0.12, h * 0.5, 0.08, -1.4, h * 0.85, -0.4, 0.12, 0.06, bark));
    parts.push(natBranch(0.14, h * 0.58, 0.1, 0.2, h * 0.92, 1.3, 0.1, 0.05, bark));
    [[0, 5.4, 0, 1.9], [1.5, 4.7, 0.5, 1.4], [-1.5, 4.9, -0.4, 1.5], [0.2, 4.6, 1.5, 1.3], [-0.5, 6.2, 0.2, 1.2], [0.9, 5.7, -1.0, 1.2]].forEach(function(b, i){
      parts.push(natBlob(b[3], b[0], b[1], b[2], seed + i * 1.7, leafLo, leafHi));
    });
    return natMerge(parts);
  }

  function natCypressGeo(seed){
    var g = new THREE.IcosahedronGeometry(1, 2);
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++){
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      var k = 1 + natNoise(x * 2 + seed, y * 2, z * 2) * 0.12;
      var taper = 1 - Math.max(0, y) * 0.45;
      p.setXYZ(i, x * k * 0.85 * taper, y * 4.2 + 4.4, z * k * 0.85 * taper);
    }
    g.computeVertexNormals();
    var leaf = natColorize(g, function(x, y){ var t = Math.max(0, Math.min(1, (y - 0.4) / 8)); return [0.07 + 0.08 * t, 0.2 + 0.16 * t, 0.08 + 0.05 * t]; });
    return natMerge([natBranch(0, 0, 0, 0, 1.6, 0, 0.2, 0.12, [0.3, 0.22, 0.15]), leaf]);
  }

  function natPalmGeo(seed){
    var bark = [0.45, 0.34, 0.22], parts = [], H = 8.5, segs = 7;
    var pts = [];
    for (var s = 0; s <= segs; s++){ var t = s / segs; pts.push([Math.sin(t * 1.4 + seed) * 0.9 * t, H * t, Math.cos(t * 1.1 + seed) * 0.5 * t]); }
    for (s = 0; s < segs; s++){
      var a = pts[s], b = pts[s + 1];
      parts.push(natBranch(a[0], a[1], a[2], b[0], b[1], b[2], 0.3 - s * 0.022, 0.3 - (s + 1) * 0.022, bark));
    }
    var top = pts[segs];
    for (var f = 0; f < 10; f++){
      var ang = f / 10 * Math.PI * 2 + seed;
      var card = new THREE.PlaneGeometry(0.7, 4.2, 1, 6);
      var cp = card.attributes.position;
      for (var i = 0; i < cp.count; i++){
        var y = cp.getY(i) + 2.1, x = cp.getX(i) * (1 - y / 5.2);
        var droop = y * y * 0.11, lift = y * 0.55;
        cp.setXYZ(i, x, lift - droop, y);
      }
      card.computeVertexNormals();
      natColorize(card, function(x, y, z){ var t = Math.max(0, Math.min(1, z / 4.2)); return [0.14 + 0.1 * t, 0.36 + 0.14 * (1 - t), 0.1]; });
      card.rotateY(ang);
      card.translate(top[0], top[1], top[2]);
      parts.push(card);
    }
    return natMerge(parts);
  }

  function natBushGeo(seed, lo, hi){
    return natMerge([natBlob(0.7, 0, 0.45, 0, seed, lo, hi), natBlob(0.5, 0.55, 0.35, 0.2, seed + 2, lo, hi), natBlob(0.45, -0.5, 0.3, -0.2, seed + 4, lo, hi)]);
  }

  function natZonePoint(z, rnd){
    if (z.type === "ring"){
      var a = rnd() * Math.PI * 2, r = z.rIn + rnd() * (z.rOut - z.rIn);
      return [Math.cos(a) * r, Math.sin(a) * r, z.y];
    }
    return [z.minX + rnd() * (z.maxX - z.minX), z.minZ + rnd() * (z.maxZ - z.minZ), z.y];
  }

  function disposeNatGroup(){
    if (!nat.group) return;
    nat.group.traverse(function(o){
      if (o.isInstancedMesh){ try { o.geometry.dispose(); o.material.dispose(); if (o.dispose) o.dispose(); } catch (e) {} }
    });
    if (nat.group.parent) nat.group.parent.remove(nat.group);
    nat.group = null;
  }

  function buildNatureForCiv(civ){
    disposeNatGroup();
    var cs = API.getCityScene();
    if (!cs || !civ) return;
    ensureSharedTextures();
    var preset = QUALITY_PRESETS[currentQuality];
    var scale = ({ bajo: 0.35, medio: 0.7, alto: 1.0, ultra: 1.5 })[currentQuality] || 1.0;
    var id = ({ athens: "greece", tenochtitlan: "aztec", chichen: "maya" })[civ.id] || civ.id;
    nat.group = new THREE.Group(); nat.group.name = "GFX_NatureRocksTrees";
    cs.add(nat.group);

    var rockTint = { atlantis: 0x8c99a6, egypt: 0xcaa874, babylon: 0xb59c78, rome: 0xa59f94, greece: 0xb8b2a4, aztec: 0x8f9084, maya: 0x8a8d7c, angkor: 0x7d7b6e, changan: 0x9b968c, petra: 0xb97a5e, inca: 0x9c9b93 }[id] || 0xa09c92;
    var mossy = (id === "aztec" || id === "maya" || id === "angkor" || id === "inca" || id === "changan");
    var sandy = (id === "egypt" || id === "babylon" || id === "petra");

    var ringOut = [{ type: "ring", rIn: 86, rOut: 138, y: null }];
    var zones = {
      atlantis: {
        rocks: [
          { type: "ring", rIn: 88.4, rOut: 95.5, y: -0.52 },
          { type: "ring", rIn: 56.2, rOut: 57.6, y: -0.56 }
        ],
        trees: [
          { type: "ring", rIn: 43.0, rOut: 53.0, y: -0.08 },
          { type: "ring", rIn: 73.0, rOut: 84.0, y: -0.08 }
        ]
      },
      egypt: { rocks: [{ type: "rect", minX: -150, maxX: -112, minZ: -110, maxZ: 110, y: 0 }, { type: "rect", minX: -20, maxX: 40, minZ: 14, maxZ: 62, y: 0 }], trees: [{ type: "rect", minX: -20, maxX: 40, minZ: 78, maxZ: 135, y: 0 }, { type: "rect", minX: -20, maxX: 40, minZ: -135, maxZ: -78, y: 0 }] },
      inca: { rocks: [{ type: "rect", minX: -46, maxX: 46, minZ: -48, maxZ: 40, y: null }], trees: [{ type: "rect", minX: -46, maxX: -40, minZ: -42, maxZ: 36, y: null }, { type: "rect", minX: 40, maxX: 46, minZ: -42, maxZ: 36, y: null }] }
    };
    var z = zones[id] || { rocks: ringOut, trees: ringOut };

    var rnd = seededRand(31337 + id.length * 97);
    var dummy = new THREE.Object3D();
    var tint = new THREE.Color();

    function place(list, count, cb){
      var placed = 0, tries = 0;
      while (placed < count && tries < count * 6){
        tries++;
        var zn = list[Math.floor(rnd() * list.length)];
        var pt = natZonePoint(zn, rnd);
        var y = pt[2];
        if (y === null){
          y = API.getCityGroundHeight(pt[0], pt[1]);
          if (y > 0.5) continue;
        }
        cb(pt[0], y, pt[1], placed);
        placed++;
      }
      return placed;
    }

    // Rocas fotogramétricas reales ya creadas (Photoscanned GLB assets instanciados desde assets/blender/shared/)
    var sharedGlbBase = "assets/blender/shared/";
    var boulderFile = sandy ? "namaqualand_boulder_02_lod0.glb" : "boulder_01_lod0.glb";
    var rockCount = Math.round(110 * scale);
    var rockTransforms = [];
    place(z.rocks, rockCount, function(x, y, zz){
      var big = rnd() > 0.84;
      var s = big ? 1.05 + rnd() * 1.15 : 0.28 + rnd() * 0.52;
      rockTransforms.push({
        x: x, y: y - 0.08 * s, z: zz,
        rx: (rnd() - 0.5) * 0.35, ry: rnd() * 6.28, rz: (rnd() - 0.5) * 0.35,
        sx: s * (0.85 + rnd() * 0.35), sy: s * (0.75 + rnd() * 0.35), sz: s * (0.85 + rnd() * 0.35)
      });
    });

    // Helper: carga 1 sola vez el GLB fotogramétrico ya creado y lo instancia en GPU (cero recreación desde cero)
    if (!shared._photoscannedBoulders) shared._photoscannedBoulders = {};
    var targetNatGroup = nat.group;
    var mountPhotoscanned = function(asset){
      if (!asset || !asset.geo || !asset.mat || !targetNatGroup || targetNatGroup !== nat.group) return;
      var matClone = asset.mat.clone();
      if (id in CIV_WATER_LEVELS) patchMaterialWetStone(matClone, CIV_WATER_LEVELS[id]);
      var im = new THREE.InstancedMesh(asset.geo, matClone, rockTransforms.length);
      im.name = "Rocas_Fotogrametricas_" + boulderFile;
      im.castShadow = true;
      im.receiveShadow = true;
      for (var ri = 0; ri < rockTransforms.length; ri++){
        var rt = rockTransforms[ri];
        dummy.position.set(rt.x, rt.y, rt.z);
        dummy.rotation.set(rt.rx, rt.ry, rt.rz);
        dummy.scale.set(rt.sx, rt.sy, rt.sz);
        dummy.updateMatrix();
        im.setMatrixAt(ri, dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      targetNatGroup.add(im);
    };

    if (shared._photoscannedBoulders[boulderFile]) {
      mountPhotoscanned(shared._photoscannedBoulders[boulderFile]);
    } else if (THREE.GLTFLoader) {
      var bLoader = new THREE.GLTFLoader();
      bLoader.load(sharedGlbBase + boulderFile, function(gltf){
        var found = null;
        gltf.scene.traverse(function(c){
          if (!found && c.isMesh && c.geometry && c.material) found = c;
        });
        if (found) {
          var asset = { geo: found.geometry, mat: found.material };
          shared._photoscannedBoulders[boulderFile] = asset;
          mountPhotoscanned(asset);
        }
      });
    }

    // Grava: guijarros diminutos con textura real PBR (Rock020 / Boulder01 / Namaqualand02)
    var pbrTexBase = "assets/textures/pbr_real/";
    var texKey = sandy ? "namaq02" : (mossy ? "rock020" : "boulder01");
    if (!shared._realRockSets) shared._realRockSets = {};
    if (!shared._realRockSets[texKey]) {
      var tl = new THREE.TextureLoader();
      var loadT = function(file, isColor){
        var tx = tl.load(pbrTexBase + file);
        tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
        tx.repeat.set(2, 2);
        if (isColor && THREE.SRGBColorSpace) tx.colorSpace = THREE.SRGBColorSpace;
        else if (isColor && THREE.sRGBEncoding) tx.encoding = THREE.sRGBEncoding;
        return tx;
      };
      shared._realRockSets[texKey] = {
        map: loadT(texKey + "_color.jpg", true),
        normalMap: loadT(texKey + "_normal.png", false),
        roughnessMap: loadT(texKey + "_rough.jpg", false)
      };
    }
    var rSet = shared._realRockSets[texKey];
    var rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: rSet.map,
      normalMap: rSet.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: rSet.roughnessMap,
      roughness: 0.92,
      metalness: 0.03
    });
    if (id in CIV_WATER_LEVELS) patchMaterialWetStone(rockMat, CIV_WATER_LEVELS[id]);
    var pebbleGeo = natRockGeo(5, 0, false, sandy);
    var pebbles = new THREE.InstancedMesh(pebbleGeo, rockMat, Math.round(500 * scale));
    pebbles.receiveShadow = true;
    var pn = place(z.rocks, Math.round(500 * scale), function(x, y, zz, i){
      var s = 0.08 + rnd() * 0.16;
      dummy.position.set(x, y + s * 0.2, zz); dummy.rotation.set(rnd() * 3, rnd() * 6.28, rnd() * 3);
      dummy.scale.set(s * 1.3, s * 0.7, s); dummy.updateMatrix(); pebbles.setMatrixAt(i, dummy.matrix);
      tint.setHex(rockTint).offsetHSL(0, 0, (rnd() - 0.5) * 0.2); pebbles.setColorAt(i, tint);
    });
    pebbles.count = pn; pebbles.instanceMatrix.needsUpdate = true; if (pebbles.instanceColor) pebbles.instanceColor.needsUpdate = true;
    nat.group.add(pebbles);

    // Árboles realistas por civilización (troncos con ramas + copas de varias masas + palmeras con frondas curvas)
    var species = {
      atlantis: ["cypress", "bush"], egypt: ["palm", "bush"], babylon: ["palm", "bush"], petra: ["palm", "bush"],
      rome: ["cypress", "olive"], greece: ["cypress", "olive"], aztec: ["ceiba", "palm"], maya: ["ceiba", "palm"],
      angkor: ["ceiba", "palm"], changan: ["blossom", "olive"], inca: ["polylepis", "bush"]
    }[id] || ["ceiba", "bush"];
    var treeBase = Math.round(46 * scale);
    var treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.0, side: THREE.DoubleSide });
    species.forEach(function(sp, si){
      var geo;
      if (sp === "cypress") geo = natCypressGeo(si + 1);
      else if (sp === "palm") geo = natPalmGeo(si + 2);
      else if (sp === "bush") geo = natBushGeo(si + 3, id === "egypt" || id === "petra" || id === "babylon" ? [0.26, 0.28, 0.12] : [0.1, 0.24, 0.08], [0.3, 0.4, 0.16]);
      else if (sp === "olive") geo = natBroadleafGeo(si + 4, [0.2, 0.26, 0.17], [0.42, 0.5, 0.34]);
      else if (sp === "blossom") geo = natBroadleafGeo(si + 5, [0.78, 0.4, 0.5], [1.0, 0.72, 0.8]);
      else if (sp === "polylepis") geo = natBroadleafGeo(si + 6, [0.1, 0.2, 0.1], [0.24, 0.4, 0.18]);
      else geo = natBroadleafGeo(si + 7, [0.07, 0.2, 0.07], [0.22, 0.44, 0.14]);
      var cnt = sp === "bush" ? Math.round(treeBase * 1.5) : treeBase;
      var tim = new THREE.InstancedMesh(geo, treeMat, cnt);
      tim.castShadow = true; tim.receiveShadow = true;
      var tn = place(z.trees, cnt, function(x, y, zz, i){
        var s = (sp === "bush" ? 0.7 : 0.8) + rnd() * 0.7;
        if (sp === "polylepis") s *= 0.55;
        dummy.position.set(x, y, zz); dummy.rotation.set((rnd() - 0.5) * 0.08, rnd() * 6.28, (rnd() - 0.5) * 0.08);
        dummy.scale.set(s, s * (0.9 + rnd() * 0.3), s); dummy.updateMatrix(); tim.setMatrixAt(i, dummy.matrix);
        tint.setRGB(0.9 + rnd() * 0.2, 0.9 + rnd() * 0.2, 0.9 + rnd() * 0.2); tim.setColorAt(i, tint);
      });
      tim.count = tn; tim.instanceMatrix.needsUpdate = true; if (tim.instanceColor) tim.instanceColor.needsUpdate = true;
      nat.group.add(tim);
    });
  }

  API.on("onCityEnter", function(civ){ buildNatureForCiv(civ); });
  API.on("onCityExit", function(){ disposeNatGroup(); });
  window.addEventListener("gamegraphics:quality", function(){
    if (API.getActiveMode() === "city" && API.getActiveCiv()) buildNatureForCiv(API.getActiveCiv());
  });

  /* ===== GRAFICOS: ESTILO VISUAL "EVE ONLINE" (NEBULOSAS, BRILLO EMISIVO, FAROS DE ENERGÍA) ===== */
  var STYLE_KEY = "tca_graphics_style";
  var eveStyleName = "eve"; // "eve" | "clasico"
  try {
    var savedStyle = window.localStorage && window.localStorage.getItem(STYLE_KEY);
    if (savedStyle === "eve" || savedStyle === "clasico") eveStyleName = savedStyle;
  } catch (e) {}

  var eve = {
    globeNebula: null, cityNebula: null,
    cityGroup: null, beacons: [], motes: null, moteGroup: null,
    globeComposer: null, globeRT: null, globeRenderPass: null, globeBloom: null, globePass: null,
    globeFailed: false
  };

  function isEve(){ return eveStyleName === "eve"; }

  function createNebulaMaterial(cfg){
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0.0 },
        uIntensity: { value: cfg.intensity },
        uSeed: { value: cfg.seed || 0.0 },
        uColA: { value: new THREE.Color(cfg.a) },
        uColB: { value: new THREE.Color(cfg.b) },
        uColC: { value: new THREE.Color(cfg.c) }
      },
      vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: [
        "uniform float uTime; uniform float uIntensity; uniform float uSeed;",
        "uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uColC;",
        "varying vec3 vDir;",
        "float hash13(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }",
        "float vnoise(vec3 x){",
        "  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);",
        "  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),",
        "             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);",
        "}",
        "float fbm(vec3 p){ float s = 0.0; float a = 0.5; for (int i = 0; i < 5; i++){ s += vnoise(p) * a; p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }",
        "void main(){",
        "  vec3 d = normalize(vDir);",
        "  vec3 p = d * 2.4 + vec3(uSeed, uSeed * 0.5, -uSeed);",
        "  float drift = uTime * 0.004;",
        "  vec3 warp = vec3(fbm(p * 1.3 + drift), fbm(p * 1.3 + 5.2 - drift), fbm(p * 1.3 + 9.7));",
        "  float n1 = fbm(p + warp * 1.6);",
        "  float n2 = fbm(p * 2.2 + warp * 2.4 + 11.0);",
        "  float dens = smoothstep(0.38, 0.82, n1);",
        "  vec3 col = mix(uColA, uColB, smoothstep(0.25, 0.75, n2)) * dens;",
        "  float fil = pow(clamp(1.0 - abs(n2 - 0.52) * 3.2, 0.0, 1.0), 3.0) * dens;",
        "  col += uColC * fil * 1.3;",
        "  float dust = smoothstep(0.50, 0.72, fbm(p * 1.7 + 20.0));",
        "  col *= 1.0 - 0.65 * dust;",
        "  float star = step(0.9965, hash13(floor(d * 380.0)));",
        "  col += vec3(0.85, 0.92, 1.0) * star * (0.45 + 0.55 * hash13(floor(d * 380.0) + 3.0));",
        "  col *= uIntensity;",
        "  gl_FragColor = vec4(col, 1.0);",
        "  #include <tonemapping_fragment>",
        "  #include <colorspace_fragment>",
        "}"
      ].join("\n"),
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false
    });
  }

  function makeNebulaDome(radius, cfg){
    var mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), createNebulaMaterial(cfg));
    mesh.frustumCulled = false;
    mesh.renderOrder = -100;
    return mesh;
  }

  function ensureGlobeNebula(){
    if (eve.globeNebula || !API.globeScene) return;
    eve.globeNebula = makeNebulaDome(900, { intensity: 0.85, seed: 3.7, a: 0x1b2a8c, b: 0x0e8f9c, c: 0xff8a3a });
    eve.globeNebula.visible = isEve();
    API.globeScene.add(eve.globeNebula);
  }

  function ensureCityNebula(){
    var cs = API.getCityScene();
    if (!cs) return;
    if (eve.cityNebula && eve.cityNebula.parent !== cs){ eve.cityNebula = null; }
    if (eve.cityNebula) return;
    eve.cityNebula = makeNebulaDome(1800, { intensity: 1.0, seed: 11.3, a: 0x2a1470, b: 0x0a7f96, c: 0xff7a2e });
    cs.add(eve.cityNebula);
  }

  function updateEveCityVisibility(){
    var tm = API.getCityTimeMode() || "noon";
    if (eve.cityNebula){
      eve.cityNebula.visible = isEve() && tm === "night";
    }
    if (eve.globeNebula) eve.globeNebula.visible = isEve();
    var beaconMult = ({ noon: 0.30, sunset: 0.65, dawn: 0.55, night: 1.0 })[tm] || 0.4;
    eve.beacons.forEach(function(b){ b.mat.uniforms.uOpacity.value = b.baseOp * beaconMult; });
    if (eve.moteGroup) eve.moteGroup.visible = isEve() && tm !== "noon";
    if (eve.cityGroup) eve.cityGroup.visible = isEve();
  }

  function disposeEveCityGroup(){
    if (!eve.cityGroup) return;
    eve.cityGroup.traverse(function(o){
      if (o.geometry) { try { o.geometry.dispose(); } catch (e) {} }
      if (o.material) { try { o.material.dispose(); } catch (e) {} }
    });
    if (eve.cityGroup.parent) eve.cityGroup.parent.remove(eve.cityGroup);
    eve.cityGroup = null; eve.beacons = []; eve.motes = null; eve.moteGroup = null;
  }

  function buildEveCityGroup(civ){
    disposeEveCityGroup();
    var cs = API.getCityScene();
    if (!cs || !civ) return;
    ensureSharedTextures();
    var preset = QUALITY_PRESETS[currentQuality];
    eve.cityGroup = new THREE.Group();
    eve.cityGroup.name = "GFX_EveStyle";
    cs.add(eve.cityGroup);

    var pal = { atlantis: 0x35e0ff, egypt: 0xffb43a, inca: 0x58ffc0 };
    var beaconHex = pal[civ.id] || 0xffc860;

    // Faros de energía volumétricos sobre cada monumento (aspecto señal de estación EVE)
    if (preset.extraDetail){
      var beaconGeo = new THREE.CylinderGeometry(0.35, 1.0, 34, 20, 1, true);
      var pois = API.getCityPOIs() || [];
      pois.forEach(function(p, i){
        var mat = new THREE.ShaderMaterial({
          uniforms: { uColor: { value: new THREE.Color(beaconHex) }, uOpacity: { value: 0.6 }, uTime: { value: 0.0 } },
          vertexShader: "varying vec3 vN; varying vec3 vV; varying float vH; void main(){ vH = position.y / 34.0 + 0.5; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
          fragmentShader: [
            "uniform vec3 uColor; uniform float uOpacity; uniform float uTime;",
            "varying vec3 vN; varying vec3 vV; varying float vH;",
            "void main(){",
            "  float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);",
            "  float a = f * (1.0 - vH) * uOpacity * (0.82 + 0.18 * sin(vH * 34.0 - uTime * 3.0));",
            "  gl_FragColor = vec4(uColor * 1.8, a);",
            "  #include <tonemapping_fragment>",
            "  #include <colorspace_fragment>",
            "}"
          ].join("\n"),
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false
        });
        var m = new THREE.Mesh(beaconGeo, mat);
        m.position.set(p.x, (p.y || 0) + 17, p.z);
        m.frustumCulled = false;
        eve.cityGroup.add(m);
        eve.beacons.push({ mesh: m, mat: mat, baseOp: 0.55 });
      });
    }

    // Motas de polvo estelar teal/magenta/ámbar que acompañan al jugador
    var count = Math.round(260 * preset.particleScale);
    if (count >= 40 && shared.spriteSpark){
      var pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
      var rnd = seededRand(7077);
      var cols = [new THREE.Color(0x35e0ff), new THREE.Color(0xff5fb0), new THREE.Color(0xffb43a)];
      for (var i = 0; i < count; i++){
        pos[i * 3] = (rnd() - 0.5) * 120; pos[i * 3 + 1] = 0.5 + rnd() * 26; pos[i * 3 + 2] = (rnd() - 0.5) * 120;
        var c = cols[Math.floor(rnd() * cols.length)];
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      eve.motes = new THREE.Points(geo, new THREE.PointsMaterial({
        size: 0.34, map: shared.spriteSpark, vertexColors: true, transparent: true, opacity: 0.8,
        depthWrite: false, blending: THREE.AdditiveBlending
      }));
      eve.motes.frustumCulled = false;
      eve.moteGroup = new THREE.Group();
      eve.moteGroup.add(eve.motes);
      eve.cityGroup.add(eve.moteGroup);
    }
    updateEveCityVisibility();
  }

  /* Gradación EVE: sombras teal, luces ámbar, saturación alta, bloom emisivo al atardecer/noche */
  function applyEveGrade(timeMode){
    if (!isEve()) return;
    var preset = QUALITY_PRESETS[currentQuality];
    if (!preset) return;
    if (state.cinematicPass && state.cinematicPass.uniforms){
      var u = state.cinematicPass.uniforms;
      u.uTintShadow.value.multiply(new THREE.Color(0.93, 1.0, 1.07));
      u.uTintHighlight.value.multiply(new THREE.Color(1.05, 1.0, 0.93));
      u.uSaturation.value *= 1.14;
      u.uVignette.value = Math.min(0.32, u.uVignette.value + 0.06);
    }
    if (state.bloomPass){
      var mult = ({ noon: 0, sunset: 1.5, dawn: 1.3, night: 1.9 })[timeMode] || 0;
      state.bloomPass.enabled = !!(preset.bloom && mult > 0);
      state.bloomPass.strength = preset.bloomStrength * mult;
      state.bloomPass.threshold = timeMode === "night" ? preset.bloomThreshold * 0.78 : preset.bloomThreshold;
    }
  }

  /* Post-proceso del globo (espacio): bloom + gradación, como las vistas orbitales de EVE */
  function disposeGlobeComposer(){
    if (eve.globeComposer){ try { eve.globeComposer.dispose(); } catch (e) {} }
    if (eve.globeRT){ try { eve.globeRT.dispose(); } catch (e) {} }
    eve.globeComposer = eve.globeRT = eve.globeRenderPass = eve.globeBloom = eve.globePass = null;
  }

  function buildGlobeComposer(){
    var preset = QUALITY_PRESETS[currentQuality];
    if (!preset || !preset.postProcess || !canUsePostProcess()) return false;
    try {
      var w = Math.max(1, window.innerWidth || 1280), h = Math.max(1, window.innerHeight || 720);
      var dpr = computeEffectiveDpr();
      var isWebGL2 = !!(renderer.capabilities && renderer.capabilities.isWebGL2);
      var opts = { type: (isWebGL2 && THREE.HalfFloatType) ? THREE.HalfFloatType : THREE.UnsignedByteType };
      if (isWebGL2 && (currentQuality === "alto" || currentQuality === "ultra")) opts.samples = 4;
      eve.globeRT = new THREE.WebGLRenderTarget(Math.floor(w * dpr), Math.floor(h * dpr), opts);
      var comp = new THREE.EffectComposer(renderer, eve.globeRT);
      comp.setPixelRatio(dpr); comp.setSize(w, h);
      eve.globeRenderPass = new THREE.RenderPass(API.globeScene, API.globeCamera);
      comp.addPass(eve.globeRenderPass);
      eve.globeBloom = new THREE.UnrealBloomPass(new THREE.Vector2(w, h), 0.55, 0.8, 0.9);
      comp.addPass(eve.globeBloom);
      eve.globePass = new THREE.ShaderPass(CinematicShader);
      var u = eve.globePass.uniforms;
      u.uResolution.value.set(Math.floor(w * dpr), Math.floor(h * dpr));
      u.uSharpen.value = 0.22; u.uVignette.value = 0.30; u.uChromatic.value = 0.0006; u.uGrain.value = 0.004;
      u.uTintShadow.value.setRGB(0.90, 1.0, 1.10);
      u.uTintHighlight.value.setRGB(1.06, 1.0, 0.94);
      u.uSaturation.value = 1.20;
      comp.addPass(eve.globePass);
      comp.addPass(new THREE.OutputPass());
      eve.globeComposer = comp;
      return true;
    } catch (err) {
      console.warn("[graficos] Globo sin post-proceso:", err);
      disposeGlobeComposer();
      return false;
    }
  }

  API.customGlobeRender = function(scene, camera, dt){
    var preset = QUALITY_PRESETS[currentQuality];
    if (!isEve() || !preset || !preset.postProcess || eve.globeFailed){
      renderer.render(scene, camera);
      return;
    }
    if (!eve.globeComposer && !buildGlobeComposer()){
      eve.globeFailed = true;
      renderer.render(scene, camera);
      return;
    }
    eve.globeRenderPass.scene = scene;
    eve.globeRenderPass.camera = camera;
    eve.globePass.uniforms.uTime.value += dt || 0.016;
    eve.globeComposer.render(dt);
  };

  function setEveStyle(s){
    eveStyleName = (String(s || "eve").toLowerCase() === "clasico") ? "clasico" : "eve";
    try { if (window.localStorage) window.localStorage.setItem(STYLE_KEY, eveStyleName); } catch (e) {}
    eve.globeFailed = false;
    ensureGlobeNebula();
    updateEveCityVisibility();
    if (API.getCityScene()){
      applyLightingForTime(API.getCityTimeMode() || "noon");
      rebuildComposer();
    }
    try { window.dispatchEvent(new CustomEvent("gamegraphics:style", { detail: { style: eveStyleName } })); } catch (e) {}
    return eveStyleName;
  }

  var eveTmpPulse = 0;
  API.on("onTick", function(dt, elapsed, mode){
    if (!isEve()) return;
    if (mode === "globe"){
      ensureGlobeNebula();
      if (eve.globeNebula){
        eve.globeNebula.position.copy(API.globeCamera.position);
        eve.globeNebula.material.uniforms.uTime.value = elapsed;
      }
      return;
    }
    if (eve.cityNebula && eve.cityNebula.visible){
      eve.cityNebula.position.copy(API.cityCamera.position);
      eve.cityNebula.material.uniforms.uTime.value = elapsed;
    }
    var tm = API.getCityTimeMode() || "noon";
    for (var i = 0; i < eve.beacons.length; i++) eve.beacons[i].mat.uniforms.uTime.value = elapsed;
    if (eve.moteGroup && eve.moteGroup.visible && eve.motes){
      var cp = API.cityCamera.position;
      eve.moteGroup.position.set(cp.x, 0, cp.z);
      var arr = eve.motes.geometry.attributes.position.array;
      for (var j = 0; j < arr.length; j += 3){
        arr[j + 1] += Math.sin(elapsed * 0.6 + j) * 0.004;
        arr[j] += Math.cos(elapsed * 0.4 + j * 0.3) * 0.006;
      }
      eve.motes.geometry.attributes.position.needsUpdate = true;
    }
    // Pulso emisivo de oricalco y oro (brillo energético)
    var MAT = API.getMAT();
    if (MAT && MAT.orichalcum && MAT.gold){
      var nightK = tm === "night" ? 1.0 : (tm === "noon" ? 0.0 : 0.6);
      var pulse = 0.5 + 0.5 * Math.sin(elapsed * 1.6);
      MAT.orichalcum.emissiveIntensity = 0.5 + nightK * (0.9 + pulse * 0.6);
      MAT.gold.emissiveIntensity = 0.14 + nightK * (0.25 + pulse * 0.15);
    }
  });

  API.on("onCityEnter", function(civ){
    disposeGlobeComposer();
    ensureCityNebula();
    buildEveCityGroup(civ);
    updateEveCityVisibility();
  });
  API.on("onCityExit", function(){
    disposeEveCityGroup();
    if (eve.cityNebula) eve.cityNebula.visible = false;
    eve.globeFailed = false;
  });
  API.on("onTimeChange", function(){ ensureCityNebula(); updateEveCityVisibility(); });
  API.on("onResize", function(){ disposeGlobeComposer(); });
  window.addEventListener("gamegraphics:quality", function(){
    disposeGlobeComposer(); eve.globeFailed = false;
    if (API.getActiveMode() === "city" && API.getActiveCiv()) buildEveCityGroup(API.getActiveCiv());
  });
  window.addEventListener("gamegraphics:resolution", function(){ disposeGlobeComposer(); });
  ensureGlobeNebula();

  /* ==================== 25. REGISTRO DE HOOKS EN window.GameAPI ==================== */
  API.on("onCityEnter", function(civ){ setupCityVisuals(civ); });
  API.on("onCityExit", function(){
    cleanupCityGfx();
    disposeComposer();
    API.customRender = null;
    renderer.toneMappingExposure = 1.04;
  });
  API.on("onTimeChange", function(mode){ applyLightingForTime(mode); });
  API.on("onTick", onTick);
  API.on("onResize", function(){ applyRenderResolution(); });

  setQuality(currentQuality);
})();
