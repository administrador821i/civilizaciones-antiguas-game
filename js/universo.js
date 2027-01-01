/* ===== UNIVERSO: Motor 3D Unificado Hiperrealista y Físicamente Coherente (Grupo Local · Galaxias · Sistemas Multi-Estelares · Superficies) ===== */
(function () {
  "use strict";

  var API = window.GameAPI;
  var DATA = window.UniverseData;
  if (!API || !API.THREE || !DATA) {
    console.warn("[universo] Faltan window.GameAPI.THREE o window.UniverseData.");
    return;
  }

  var THREE = API.THREE;

  /* ==================== UTILIDADES Y RUIDO ==================== */
  function mulberry(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeNoise2D(seed) {
    var rnd = mulberry(seed), GS = 64, grid = new Float32Array(GS * GS);
    for (var i = 0; i < GS * GS; i++) grid[i] = rnd();
    function val(x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      var x0 = ((xi % GS) + GS) % GS, y0 = ((yi % GS) + GS) % GS;
      var x1 = (x0 + 1) % GS, y1 = (y0 + 1) % GS;
      var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      var a = grid[y0 * GS + x0], b = grid[y0 * GS + x1];
      var c = grid[y1 * GS + x0], d = grid[y1 * GS + x1];
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    return function (x, y, oct) {
      var s = 0, amp = 0.5, f = 1, n = oct || 4;
      for (var o = 0; o < n; o++) { s += amp * val(x * f, y * f); amp *= 0.5; f *= 2; }
      return s;
    };
  }

  function fmt(n, d) {
    if (n == null || isNaN(n)) return "—";
    return Number(n).toFixed(d == null ? 2 : d).replace(".", ",");
  }

  function fmtDist(ly) {
    if (ly === 0) return "0 al (Tu casa)";
    if (ly >= 1000000) return fmt(ly / 1000000, 2) + " millones al";
    if (ly >= 1000) return Math.round(ly).toLocaleString("es-ES") + " al";
    return fmt(ly, ly < 20 ? 2 : 1) + " al";
  }

  function fmtPeriod(P) {
    if (P >= 730) return fmt(P / 365.25, 1) + " años";
    if (P >= 90) return Math.round(P) + " días";
    return fmt(P, 1) + " días";
  }

  /* ==================== AUDIO PROCEDURAL DE SALTO HIPERESPACIAL ==================== */
  function playWarpAudio(intergalactic) {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ctx = new AC(), now = ctx.currentTime;
      var dur = intergalactic ? 2.2 : 1.5;

      var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
      o1.type = "sawtooth"; o2.type = "sine";
      o1.frequency.setValueAtTime(intergalactic ? 55 : 85, now);
      o1.frequency.exponentialRampToValueAtTime(intergalactic ? 920 : 540, now + dur * 0.72);
      o1.frequency.exponentialRampToValueAtTime(110, now + dur);

      o2.frequency.setValueAtTime(intergalactic ? 110 : 170, now);
      o2.frequency.exponentialRampToValueAtTime(intergalactic ? 1480 : 880, now + dur * 0.75);

      var flt = ctx.createBiquadFilter();
      flt.type = "lowpass";
      flt.frequency.setValueAtTime(320, now);
      flt.frequency.exponentialRampToValueAtTime(3200, now + dur * 0.65);

      g.gain.setValueAtTime(0.005, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.25);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      o1.connect(flt); o2.connect(flt); flt.connect(g); g.connect(ctx.destination);
      o1.start(now); o2.start(now); o1.stop(now + dur); o2.stop(now + dur);
      setTimeout(function () { try { ctx.close(); } catch (_) {} }, (dur + 0.25) * 1000);
    } catch (_) {}
  }

  function playEntryAudio(isAirless, isTakeoff) {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ctx = new AC(), now = ctx.currentTime, dur = isTakeoff ? 2.4 : 4.2;
      var o = ctx.createOscillator(), g = ctx.createGain(), flt = ctx.createBiquadFilter();
      o.type = isAirless ? "sine" : "sawtooth";
      flt.type = "lowpass";
      if (isTakeoff) {
        o.frequency.setValueAtTime(55, now);
        o.frequency.exponentialRampToValueAtTime(240, now + dur * 0.75);
        flt.frequency.setValueAtTime(280, now);
        flt.frequency.exponentialRampToValueAtTime(1600, now + dur * 0.8);
      } else {
        o.frequency.setValueAtTime(isAirless ? 140 : 95, now);
        o.frequency.exponentialRampToValueAtTime(42, now + dur);
        flt.frequency.setValueAtTime(isAirless ? 600 : 1400, now);
        flt.frequency.exponentialRampToValueAtTime(160, now + dur);
      }
      g.gain.setValueAtTime(0.005, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.35);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      o.connect(flt); flt.connect(g); g.connect(ctx.destination);
      o.start(now); o.stop(now + dur);
      setTimeout(function () { try { ctx.close(); } catch (_) {} }, (dur + 0.25) * 1000);
    } catch (_) {}
  }

  /* ==================== TEXTURAS Y SHADERS HIPERREALISTAS ==================== */
  var cachedTexturesSet = new Set();
  function markCachedTex(t) { if (t) cachedTexturesSet.add(t); return t; }

  var _dotTex = null;
  function getDotTex() {
    if (_dotTex) return _dotTex;
    var cv = document.createElement("canvas"); cv.width = cv.height = 64;
    var ctx = cv.getContext("2d");
    var g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.28, "rgba(255,255,255,0.82)");
    g.addColorStop(0.65, "rgba(255,255,255,0.22)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
    _dotTex = markCachedTex(new THREE.CanvasTexture(cv));
    return _dotTex;
  }

  var _glowTexCache = {};
  function makeGlowTex(c0, c1) {
    var key = c0 + "|" + c1;
    if (_glowTexCache[key]) return _glowTexCache[key];
    var cv = document.createElement("canvas"); cv.width = cv.height = 128;
    var ctx = cv.getContext("2d");
    var g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, c0);
    g.addColorStop(0.32, c1);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    var t = markCachedTex(new THREE.CanvasTexture(cv));
    t.colorSpace = THREE.SRGBColorSpace;
    _glowTexCache[key] = t;
    return t;
  }

  var STAR_PALETTE = {
    M: { core: 0xffd2a1, mid: 0xff6b2b, rim: 0x991b1b, light: 0xffa870, glow0: "rgba(255,210,160,1)", glow1: "rgba(255,95,40,0.45)", r: 3.8 },
    K: { core: 0xfff0cc, mid: 0xffaa44, rim: 0xc2410c, light: 0xffd6a0, glow0: "rgba(255,240,200,1)", glow1: "rgba(255,165,60,0.45)", r: 4.7 },
    G: { core: 0xffffff, mid: 0xffe49c, rim: 0xf59e0b, light: 0xfff6e6, glow0: "rgba(255,255,235,1)", glow1: "rgba(255,205,90,0.45)", r: 5.4 }
  };

  var STAR_SKY = {
    M: { top: 0x1a0705, hor: 0xd45b24, sun: 0xff8d42, fog: 0x663018, hemiSky: 0xff9455, hemiGnd: 0x2a120a },
    K: { top: 0x152548, hor: 0xee9c50, sun: 0xffcb82, fog: 0x806240, hemiSky: 0xffd494, hemiGnd: 0x221a12 },
    G: { top: 0x0f3b7d, hor: 0xb7d8f5, sun: 0xfff4dd, fog: 0x92b4d4, hemiSky: 0xc0ddff, hemiGnd: 0x2a3624 }
  };

  // Mapas reales del Sistema Solar: Solar System Scope, CC BY 4.0 (ver assets/texturas_sistema_solar/LICENCIA.md)
  var REAL_SOLAR_FILES = { sol: "2k_sun.jpg", jupiter: "2k_jupiter.jpg", saturno: "2k_saturn.jpg", urano: "1k_uranus.jpg", neptuno: "1k_neptune.jpg", marte: "1k_mars.jpg", mercurio: "1k_mercury.jpg", venus: "1k_venus_atmosphere.jpg", anillosSaturno: "2k_saturn_ring_alpha.png" };
  var realSolarCache = {}, realSolarFail = {};
  // Si la textura no carga (red, ruta), la caché queda en null y quien la esperaba vuelve al material procedural
  function onRealSolarFail(key, fn) { if (realSolarCache[key] === null) fn(); else (realSolarFail[key] = realSolarFail[key] || []).push(fn); }
  function getRealSolarTexture(key) {
    if (!REAL_SOLAR_FILES[key] || (window.location && window.location.protocol === "file:")) return null; // file:// bloquea texturas: queda el material procedural
    if (realSolarCache[key] === undefined) {
      var t = new THREE.TextureLoader().load("assets/texturas_sistema_solar/" + REAL_SOLAR_FILES[key], null, null, function () {
        realSolarCache[key] = null;
        (realSolarFail[key] || []).forEach(function (fn) { fn(); });
      });
      t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
      if (key === "sol") { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } // sin mipmaps: la costura del atan se ve en el Sol
      realSolarCache[key] = markCachedTex(t);
    }
    return realSolarCache[key];
  }

  function createStarShaderMaterial(starType, solar) {
    var sp = STAR_PALETTE[starType] || STAR_PALETTE.G;
    var sunMap = solar ? getRealSolarTexture("sol") : null;
    var uMapOnU = { value: sunMap ? 1.0 : 0.0 };
    if (sunMap) onRealSolarFail("sol", function () { uMapOnU.value = 0.0; });
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCore: { value: new THREE.Color(sp.core) },
        uMid: { value: new THREE.Color(sp.mid) },
        uRim: { value: new THREE.Color(sp.rim) },
        uSunMap: { value: sunMap || getDotTex() },
        uMapOn: uMapOnU
      },
      vertexShader: [
        "varying vec3 vNormal;",
        "varying vec3 vPos;",
        "varying vec3 vViewDir;",
        "void main(){",
        "  vPos = normalize(position);",
        "  vNormal = normalize(normalMatrix * normal);",
        "  vec4 mv = modelViewMatrix * vec4(position, 1.0);",
        "  vViewDir = normalize(-mv.xyz);",
        "  gl_Position = projectionMatrix * mv;",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform float uTime;",
        "uniform vec3 uCore;",
        "uniform vec3 uMid;",
        "uniform vec3 uRim;",
        "varying vec3 vNormal;",
        "varying vec3 vPos;",
        "varying vec3 vViewDir;",
        "float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }",
        "float noise(vec3 x){",
        "  vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);",
        "  return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x),",
        "                 mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),",
        "             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),",
        "                 mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);",
        "}",
        "float fbm(vec3 p){",
        "  float v = 0.0, a = 0.5;",
        "  for(int i=0;i<4;i++){ v += a*noise(p); p *= 2.15; a *= 0.5; }",
        "  return v;",
        "}",
        ...(solar ? [
          "uniform sampler2D uSunMap;",
          "uniform float uMapOn;",
          "void main(){",
          "  float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);",
          "  float gA = noise(vPos * 16.0 + vec3(uTime * 0.10, -uTime * 0.07, uTime * 0.05));",
          "  float gB = noise(vPos * 38.0 - vec3(uTime * 0.23, uTime * 0.18, 0.0));",
          "  float gran = gA * 0.6 + gB * 0.4;",
          "  float n1 = fbm(vPos * 4.5 + vec3(uTime * 0.08, -uTime * 0.05, uTime * 0.06));",
          "  float plasma = clamp(n1 * 0.68 + gran * 0.42, 0.0, 1.0);",
          "  vec3 col = mix(uRim, uMid, smoothstep(0.18, 0.62, plasma));",
          "  col = mix(col, uCore, smoothstep(0.55, 0.92, plasma * pow(ndv, 0.55) + 0.18));",
          "  float spot = smoothstep(0.66, 0.76, fbm(vPos * 3.0 + vec3(0.0, uTime * 0.01, 0.0)));",
          "  col *= 1.0 - 0.42 * spot;",
          "  vec3 nP = normalize(vPos);",
          "  vec2 suv = vec2(atan(nP.z, nP.x) / 6.2831853 + 0.5, asin(clamp(nP.y, -1.0, 1.0)) / 3.14159265 + 0.5);",
          "  col = mix(col, texture2D(uSunMap, suv).rgb * 1.1, 0.5 * uMapOn);", // la mitad procedural conserva el movimiento
          "  col *= mix(0.42, 1.0, pow(ndv, 0.45));",
          "  gl_FragColor = vec4(col * 1.35, 1.0);",
          "}"
        ] : [
        "void main(){",
        "  float n1 = fbm(vPos * 4.5 + vec3(uTime * 0.08, -uTime * 0.05, uTime * 0.06));",
        "  float n2 = fbm(vPos * 11.0 - vec3(uTime * 0.12, uTime * 0.09, 0.0));",
        "  float plasma = clamp(n1 * 0.68 + n2 * 0.42, 0.0, 1.0);",
        "  float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);",
        "  float limb = pow(ndv, 0.55);",
        "  vec3 col = mix(uRim, uMid, smoothstep(0.18, 0.62, plasma));",
        "  col = mix(col, uCore, smoothstep(0.55, 0.92, plasma * limb + 0.18));",
        "  float corona = pow(1.0 - ndv, 2.6) * 0.65;",
        "  col += uMid * corona;",
        "  gl_FragColor = vec4(col * 1.35, 1.0);",
        "}"
        ]),
      ].join("\n")
    });
  }

  // Corona irregular: capa exterior con protuberancias de ruido que se mueven (sustituye al halo liso)
  function createSunCoronaMaterial(sp) {
    return new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uMid: { value: new THREE.Color(sp.mid) } },
      vertexShader: [
        "varying vec3 vNormal;",
        "varying vec3 vPos;",
        "varying vec3 vViewDir;",
        "void main(){",
        "  vPos = normalize(position);",
        "  vNormal = normalize(normalMatrix * normal);",
        "  vec4 mv = modelViewMatrix * vec4(position, 1.0);",
        "  vViewDir = normalize(-mv.xyz);",
        "  gl_Position = projectionMatrix * mv;",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform float uTime;",
        "uniform vec3 uMid;",
        "varying vec3 vNormal;",
        "varying vec3 vPos;",
        "varying vec3 vViewDir;",
        "float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }",
        "float noise(vec3 x){",
        "  vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);",
        "  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),",
        "             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);",
        "}",
        "float fbm(vec3 p){ float v = 0.0, a = 0.5; for(int i=0;i<4;i++){ v += a*noise(p); p *= 2.1; a *= 0.5; } return v; }",
        "void main(){",
        "  float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);",
        "  vec3 d = normalize(vPos);",
        "  float prot = fbm(d * 5.0 + vec3(uTime * 0.05, 0.0, -uTime * 0.03));",
        "  float rays = fbm(d * 13.0 - vec3(0.0, uTime * 0.08, 0.0));",
        "  float shape = smoothstep(0.42, 0.78, prot * 0.6 + rays * 0.55);",
        "  float rs = sqrt(max(0.0, 1.0 - ndv * ndv));", // radio en pantalla de la cáscara: 0 centro, 1 borde exterior
        "  float t = clamp((rs - 0.862) / 0.138, 0.0, 1.0);", // 0 en el borde del disco (1/1.16), 1 en el borde exterior
        "  float a = pow(1.0 - t, 2.0) * (0.25 + 1.1 * shape) * 0.9;",
        "  a *= smoothstep(0.78, 0.862, rs);", // casi nada dentro del disco: la cáscara queda por fuera
        "  gl_FragColor = vec4(uMid * a * 1.6, 1.0);",
        "}"
      ].join("\n"),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
  }

  // Sombras sin shadow maps: el shader traza el rayo hacia el Sol (origen del mundo) y comprueba si corta el anillo o el planeta.
  // role "planet": sombra de los anillos sobre el planeta (+ limbo oscuro si limb). role "ring": sombra del planeta sobre el anillo.
  function addEclipseShadows(mat, role, pr, rin, rout, limb, nightMask, ringKey) {
    mat.onBeforeCompile = function (shader) {
      shader.uniforms.uSunW = { value: new THREE.Vector3(0, 0, 0) };
      shader.uniforms.uNightMask = { value: nightMask ? 1.0 : 0.0 };
      shader.uniforms.uPr = { value: pr };
      shader.uniforms.uRin = { value: rin };
      shader.uniforms.uRout = { value: rout };
      shader.uniforms.uLimb = { value: limb ? 1.0 : 0.0 };
      var ringTex = ringKey ? getRealSolarTexture(ringKey) : null; // división de Cassini real: la alfa del anillo marca la sombra
      shader.uniforms.uRingA = { value: ringTex || getDotTex() };
      shader.uniforms.uUseRingA = { value: ringTex ? 1.0 : 0.0 };
      if (ringKey) onRealSolarFail(ringKey, function () { shader.uniforms.uUseRingA.value = 0.0; });
      var rn = role === "planet" ? "vec3(0.0, 1.0, 0.0)" : "vec3(0.0, 0.0, 1.0)";
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying vec3 vCW; varying vec3 vRN;")
        .replace("#include <project_vertex>", "#include <project_vertex>\n  vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vCW = modelMatrix[3].xyz;\n  vRN = normalize(mat3(modelMatrix) * " + rn + ");");
      var glsl;
      if (role === "planet") {
        glsl = [
          "uniform vec3 uSunW; uniform float uPr; uniform float uRin; uniform float uRout; uniform float uLimb; uniform float uNightMask;",
          "uniform sampler2D uRingA; uniform float uUseRingA;",
          "varying vec3 vWP; varying vec3 vCW; varying vec3 vRN;",
          "float eclipsePlanet(){",
          "  float f = 1.0;",
          "  if (uRout > uRin) {",
          "    vec3 L = normalize(uSunW - vWP);",
          "    float den = dot(L, vRN);",
          "    if (abs(den) > 1e-4) {",
          "      float t = dot(vCW - vWP, vRN) / den;",
          "      if (t > 0.0) {",
          "        float rq = length(vWP + L * t - vCW);",
          "        float tt = (rq - uRin) / (uRout - uRin);",
          "        if (tt > 0.0 && tt < 1.0) {",
          "          float opac = uUseRingA > 0.5 ? texture2D(uRingA, vec2(tt, 0.5)).a : sin(tt * 3.14159) * ((tt > 0.46 && tt < 0.54) ? 0.08 : 1.0);",
          "          f = 1.0 - opac * 0.92 * smoothstep(0.02, 0.25, abs(den));",
          "        }",
          "      }",
          "    }",
          "  }",
          "  if (uLimb > 0.5) {",
          "    float ndv = max(dot(normalize(vWP - vCW), normalize(cameraPosition - vWP)), 0.0);",
          "    f *= mix(0.72, 1.0, pow(ndv, 0.5));",
          "  }",
          "  return f;",
          "}"
        ].join("\n");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\n" + glsl)
          .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance *= mix(1.0, 1.0 - smoothstep(-0.1, 0.1, dot(normalize(vWP - vCW), normalize(uSunW - vCW))), uNightMask);")
          .replace("#include <dithering_fragment>", "#include <dithering_fragment>\n  gl_FragColor.rgb *= eclipsePlanet();");
      } else {
        glsl = [
          "uniform vec3 uSunW; uniform float uPr;",
          "varying vec3 vWP; varying vec3 vCW;",
          "float eclipseRing(){",
          "  vec3 d = vWP - vCW;",
          "  vec3 L = normalize(uSunW - vWP);",
          "  float b = dot(d, L);",
          "  float c = dot(d, d) - uPr * uPr;",
          "  if (c > 0.0 && b < 0.0 && b * b - c > 0.0) return 0.25;",
          "  return 1.0;",
          "}"
        ].join("\n");
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\n" + glsl)
          .replace("#include <dithering_fragment>", "#include <dithering_fragment>\n  gl_FragColor.rgb *= eclipseRing();");
      }
    };
    mat.customProgramCacheKey = function () { return "eclipse-" + role + (limb ? "-limb" : "") + (nightMask ? "-night" : ""); };
  }

  function makeNoise3D(seed) {
    var rnd = mulberry(seed), GS = 16, G3 = GS * GS * GS, grid = new Float32Array(G3);
    for (var i = 0; i < G3; i++) grid[i] = rnd();
    function at(ix, iy, iz) {
      var x = ((ix % GS) + GS) % GS, y = ((iy % GS) + GS) % GS, z = ((iz % GS) + GS) % GS;
      return grid[(z * GS + y) * GS + x];
    }
    function val(x, y, z) {
      var xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
      var xf = x - xi, yf = y - yi, zf = z - zi;
      var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
      var c000 = at(xi, yi, zi), c100 = at(xi + 1, yi, zi);
      var c010 = at(xi, yi + 1, zi), c110 = at(xi + 1, yi + 1, zi);
      var c001 = at(xi, yi, zi + 1), c101 = at(xi + 1, yi, zi + 1);
      var c011 = at(xi, yi + 1, zi + 1), c111 = at(xi + 1, yi + 1, zi + 1);
      var x00 = c000 + (c100 - c000) * u, x10 = c010 + (c110 - c010) * u;
      var x01 = c001 + (c101 - c001) * u, x11 = c011 + (c111 - c011) * u;
      var y0 = x00 + (x10 - x00) * v, y1 = x01 + (x11 - x01) * v;
      return y0 + (y1 - y0) * w;
    }
    return function (x, y, z, oct) {
      var s = 0, amp = 0.5, f = 1, n = oct || 4, norm = 0;
      for (var o = 0; o < n; o++) { s += amp * val(x * f, y * f, z * f); norm += amp; amp *= 0.5; f *= 2.05; }
      return s / (norm || 1);
    };
  }

  function paletteForPlanet(p) {
    if (p.customPalette) return p.customPalette;
    if (p.id === "proxima-centauri-b") return { ocean: [12, 18, 24], land: [72, 48, 36], high: [138, 96, 68], ice: false, cloud: 0.90 };
    var f = p.flux;
    if (p.planetClass === "water_cloud_giant") return { ocean: [42, 114, 208], land: [236, 246, 255], high: [132, 188, 246], ice: true, cloud: 0.95 };
    if (p.name === "K2-18 b" || p.planetClass === "hycean") return { ocean: [22, 88, 156], land: [52, 132, 142], high: [182, 224, 238], ice: false, cloud: 0.82 };
    if (p.planetClass === "ice_giant") return { ocean: [52, 126, 212], land: [138, 204, 238], high: [218, 242, 255], ice: true, cloud: 0.72 };
    if (p.gasGiant) return { ocean: [186, 142, 98], land: [224, 192, 152], high: [148, 92, 62], ice: false, cloud: 0.85 };
    if (f > 1.35) return { ocean: [42, 78, 128], land: [198, 138, 72], high: [236, 202, 144], ice: false, cloud: 0.34 };
    if (f >= 0.88) return { ocean: [20, 84, 168], land: [52, 136, 68], high: [172, 156, 118], ice: true, cloud: 0.58 };
    if (f >= 0.55) return { ocean: [22, 78, 152], land: [72, 124, 78], high: [158, 154, 138], ice: true, cloud: 0.52 };
    if (f >= 0.33) return { ocean: [22, 66, 126], land: [92, 108, 96], high: [208, 214, 222], ice: true, cloud: 0.44 };
    return { ocean: [22, 54, 108], land: [126, 132, 142], high: [234, 240, 248], ice: true, cloud: 0.38 };
  }

  /* ==================== GENERADOR PBR (SOBEL NORMAL MAP + ROCAS + BIOMAS DE SUPERFICIE) ==================== */
  function buildNormalMapFromHeight(hBuf, W, H, strength, tileRepeat) {
    var nCv = document.createElement("canvas"); nCv.width = W; nCv.height = H;
    var nCtx = nCv.getContext("2d"), nImg = nCtx.createImageData(W, H), nd = nImg.data;
    var st = strength || 3.5;
    for (var y = 0; y < H; y++) {
      var ym = (y - 1 + H) % H, yp = (y + 1) % H;
      for (var x = 0; x < W; x++) {
        var xm = (x - 1 + W) % W, xp = (x + 1) % W;
        var tl = hBuf[ym * W + xm], t = hBuf[ym * W + x], tr = hBuf[ym * W + xp];
        var l = hBuf[y * W + xm], r = hBuf[y * W + xp];
        var bl = hBuf[yp * W + xm], b = hBuf[yp * W + x], br = hBuf[yp * W + xp];
        var dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
        var dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
        var nx = -dx * st, ny = -dy * st, nz = 1.0;
        var inv = 1.0 / (Math.hypot(nx, ny, nz) || 1.0);
        var idx = (y * W + x) * 4;
        nd[idx]     = Math.max(0, Math.min(255, Math.round((nx * inv * 0.5 + 0.5) * 255)));
        nd[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * inv * 0.5 + 0.5) * 255)));
        nd[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * inv * 0.5 + 0.5) * 255)));
        nd[idx + 3] = 255;
      }
    }
    nCtx.putImageData(nImg, 0, 0);
    var nTex = markCachedTex(new THREE.CanvasTexture(nCv));
    if (tileRepeat) {
      nTex.wrapS = nTex.wrapT = THREE.RepeatWrapping;
      nTex.repeat.set(tileRepeat, tileRepeat);
    }
    return nTex;
  }

  var _surfPBRCache = {};
  // Kepler-442 b: hierba y tierra a pie. Manchas grandes + brizna fina; se repite cada ~3 m (repeat sobre 640 m).
  var _keplerGroundTex = null;
  function getKeplerGroundTexture() {
    if (_keplerGroundTex) return _keplerGroundTex;
    var S = 512, n1 = makeNoise2D(611), n2 = makeNoise2D(622);
    var cv = document.createElement("canvas"); cv.width = cv.height = S;
    var ctx = cv.getContext("2d"), img = ctx.createImageData(S, S), d = img.data;
    for (var y = 0; y < S; y++) {
      for (var x = 0; x < S; x++) {
        var u = x / S, v = y / S;
        var blot = n1(u * 4, v * 4, 3);
        var blade = n2(u * 64, v * 64, 2);
        var grit = n1(u * 128 + 5, v * 128 + 9, 1);
        var t = 0.5 * blot + 0.3 * blade + 0.2 * grit;
        var tierra = Math.max(0, Math.min(1, (blot - 0.55) * 3));
        var idx = (y * S + x) * 4;
        d[idx] = Math.max(0, Math.min(255, 52 + t * 40 + tierra * 70));
        d[idx + 1] = Math.max(0, Math.min(255, 98 + t * 60 - tierra * 20));
        d[idx + 2] = Math.max(0, Math.min(255, 46 + t * 20 + tierra * 30));
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    _keplerGroundTex = new THREE.CanvasTexture(cv);
    if (THREE.SRGBColorSpace) _keplerGroundTex.colorSpace = THREE.SRGBColorSpace;
    _keplerGroundTex.wrapS = _keplerGroundTex.wrapT = THREE.RepeatWrapping;
    _keplerGroundTex.repeat.set(213, 213); // 640 m / 213 ≈ 3 m por repetición
    _keplerGroundTex.anisotropy = 8;
    return _keplerGroundTex;
  }

  function getSurfacePBRTextures(biome) {
    if (_surfPBRCache[biome]) return _surfPBRCache[biome];
    var S = 256;
    var seedMap = { rock_basalt: 101, volcanic_lava: 202, glacial_ice: 303, desert_ochre: 404, temperate_rock: 505 };
    var n1 = makeNoise2D(seedMap[biome] || 777), n2 = makeNoise2D((seedMap[biome] || 777) ^ 0x5a5a);
    var cv = document.createElement("canvas"); cv.width = cv.height = S;
    var ctx = cv.getContext("2d"), img = ctx.createImageData(S, S), d = img.data;
    var rCv = document.createElement("canvas"); rCv.width = rCv.height = S;
    var rCtx = rCv.getContext("2d"), rImg = rCtx.createImageData(S, S), rd = rImg.data;
    var hBuf = new Float32Array(S * S);

    for (var y = 0; y < S; y++) {
      var v = y / S;
      for (var x = 0; x < S; x++) {
        var u = x / S;
        var base = n1(u * 6, v * 6, 4);
        var ridge = 1.0 - Math.abs(n2(u * 14, v * 14, 3) * 2.0 - 1.0);
        var grit = n1(u * 36 + 7, v * 36 + 13, 2);
        var crack = Math.pow(Math.max(0, 1.0 - ridge), 4.0);
        var hVal = base * 0.45 + ridge * 0.35 + grit * 0.20 - crack * 0.38;
        hBuf[y * S + x] = hVal;

        var cR = 175, cG = 172, cB = 168, rough = 220;
        if (biome === "rock_basalt") {
          var tone = 92 + hVal * 115 - crack * 60;
          cR = tone * 1.04; cG = tone * 0.96; cB = tone * 0.90; rough = 225 - ridge * 40;
        } else if (biome === "volcanic_lava") {
          var obs = 42 + hVal * 65;
          if (crack > 0.34) {
            var glow = Math.min(1, (crack - 0.34) * 3.0);
            cR = 255; cG = 95 + glow * 135; cB = 22 + glow * 35; rough = 70;
          } else {
            cR = obs * 1.06; cG = obs * 0.96; cB = obs * 0.95; rough = 185;
          }
        } else if (biome === "glacial_ice") {
          var iceV = 168 + hVal * 82;
          cR = iceV * 0.88 - crack * 95; cG = iceV * 0.96 - crack * 45; cB = Math.min(255, iceV * 1.08);
          rough = 65 + grit * 55;
        } else if (biome === "desert_ochre") {
          var strata = Math.sin(v * Math.PI * 10 + base * 2.5) * 18;
          var sand = 148 + hVal * 86 + strata;
          cR = sand * 1.12; cG = sand * 0.86; cB = sand * 0.64; rough = 235;
        } else {
          var grn = 132 + hVal * 95 - crack * 45;
          cR = grn * 0.96; cG = grn * 1.03; cB = grn * 0.95; rough = 212;
        }
        var idx = (y * S + x) * 4;
        d[idx] = Math.max(0, Math.min(255, cR));
        d[idx + 1] = Math.max(0, Math.min(255, cG));
        d[idx + 2] = Math.max(0, Math.min(255, cB));
        d[idx + 3] = 255;
        rd[idx] = rd[idx + 1] = rd[idx + 2] = Math.max(20, Math.min(250, Math.round(rough)));
        rd[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    var map = markCachedTex(new THREE.CanvasTexture(cv));
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(22, 22);

    var roughMap = markCachedTex(new THREE.CanvasTexture(rCv));
    roughMap.wrapS = roughMap.wrapT = THREE.RepeatWrapping;
    roughMap.repeat.set(22, 22);

    var normalMap = buildNormalMapFromHeight(hBuf, S, S, biome === "glacial_ice" ? 4.2 : 5.4, 22);
    var rockMap = markCachedTex(new THREE.CanvasTexture(cv));
    rockMap.colorSpace = THREE.SRGBColorSpace;
    rockMap.wrapS = rockMap.wrapT = THREE.RepeatWrapping;
    rockMap.repeat.set(2, 2);
    var rockNormal = buildNormalMapFromHeight(hBuf, S, S, 5.8, 2);

    var pack = { map: map, normalMap: normalMap, roughMap: roughMap, rockMap: rockMap, rockNormal: rockNormal };
    _surfPBRCache[biome] = pack;
    return pack;
  }

  function makeCraggyRockGeo(seed) {
    var geo = new THREE.IcosahedronGeometry(1, 2);
    var pos = geo.attributes.position;
    var rn = makeNoise2D((seed || 11) ^ 0x91e10);
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      var nA = rn(x * 1.4 + 3.1, z * 1.4 + y * 0.9 + 1.7, 3);
      var ridge = 1.0 - Math.abs(rn(x * 2.8 - y * 1.5, z * 2.8 + 5.2, 2) * 2.0 - 1.0);
      var k = 0.72 + nA * 0.36 + ridge * 0.22;
      pos.setXYZ(i, x * k, y * k * 0.82, z * k);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function createBlackHoleGroup(radius, showLabel, labelName) {
    var grp = new THREE.Group();
    var r = radius || 6.5;

    // 1) Horizonte de sucesos negro absoluto
    grp.add(new THREE.Mesh(new THREE.SphereGeometry(r, 44, 32), new THREE.MeshBasicMaterial({ color: 0x000000 })));

    // 2) Anillo de fotones blanco-dorado nítido bordeando la sombra negra
    var photonRing = new THREE.Mesh(
      new THREE.RingGeometry(r * 1.01, r * 1.24, 72),
      new THREE.MeshBasicMaterial({ color: 0xffe8b8, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    grp.add(photonRing);

    // 3) Disco de acreción relativista animado (naranja-dorado incandescente)
    var diskMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: [
        "uniform float uTime; varying vec2 vUv;",
        "void main(){",
        "  vec2 p = vUv * 2.0 - 1.0;",
        "  float rr = length(p);",
        "  if (rr < 0.21 || rr > 1.0) discard;",
        "  float ang = atan(p.y, p.x);",
        "  float spiral = sin(ang * 5.0 - rr * 20.0 + uTime * 2.8) * 0.5 + 0.5;",
        "  float streaks = sin(ang * 14.0 + rr * 34.0 - uTime * 4.2) * 0.35 + 0.65;",
        "  float radial = smoothstep(0.21, 0.31, rr) * smoothstep(1.0, 0.38, rr);",
        "  float hot = pow(max(0.0, 1.0 - (rr - 0.21) / 0.79), 1.7);",
        "  float doppler = 0.78 + 0.34 * cos(ang - 0.6);",
        "  vec3 col = mix(vec3(0.82, 0.18, 0.02), vec3(0.96, 0.68, 0.20), spiral * 0.65 + hot * 0.52);",
        "  col = mix(col, vec3(1.0, 0.94, 0.78), pow(hot, 2.3) * streaks);",
        "  gl_FragColor = vec4(col * 1.12 * doppler, radial * (0.48 + 0.42 * streaks));",
        "}"
      ].join("\n"),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    animData.starShaders.push(diskMat);
    var disk = new THREE.Mesh(new THREE.PlaneGeometry(r * 10.2, r * 10.2), diskMat);
    disk.rotation.x = Math.PI / 2.22;
    grp.add(disk);

    // 4) Arco de lente gravitatoria (plasma curvado por encima y por debajo de la sombra, estilo Interstellar)
    var lensDisk = new THREE.Mesh(new THREE.PlaneGeometry(r * 5.4, r * 5.4), diskMat);
    lensDisk.rotation.x = 0.16;
    grp.add(lensDisk);

    // 5) Chorros relativistas polares (jets de plasma suaves)
    var jetMat = new THREE.MeshBasicMaterial({
      color: 0x6366f1, transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    var jetTop = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, r * 8.5, 18, 1, true), jetMat);
    jetTop.position.y = r * 4.6; jetTop.rotation.x = Math.PI;
    grp.add(jetTop);
    var jetBot = new THREE.Mesh(new THREE.ConeGeometry(r * 0.55, r * 8.5, 18, 1, true), jetMat);
    jetBot.position.y = -r * 4.6;
    grp.add(jetBot);

    var halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeGlowTex("rgba(255,216,150,0.72)", "rgba(210,72,10,0.22)"),
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.48
    }));
    halo.scale.setScalar(r * 6.8);
    grp.add(halo);

    if (showLabel) {
      addTag((labelName || "SAGITARIO A*").toUpperCase() + "<small>AGUJERO NEGRO SUPERMASIVO · 4,3M M☉</small>", "gold", grp, r * 2.4, null);
    }
    return grp;
  }

  /* ==================== ENTORNO ESPACIAL VIVO: RÁFAGAS LUMINOSAS, NEBULOSAS, COMETAS Y BALIZAS ==================== */
  function addSpaceEnvironment(mode, sys) {
    // 1) Ráfagas espaciales / polvo estelar luminoso envolviendo la nave (reacciona a velocidad y scroll)
    var nW = 280;
    var wPos = new Float32Array(nW * 3), wCol = new Float32Array(nW * 3);
    var cCyan = new THREE.Color(0x5eead4), cGold = new THREE.Color(0xfde68a), cWhite = new THREE.Color(0xe0f2fe), cViol = new THREE.Color(0xc084fc);
    for (var i = 0; i < nW; i++) {
      wPos[i * 3] = (Math.random() - 0.5) * 110;
      wPos[i * 3 + 1] = (Math.random() - 0.5) * 90;
      wPos[i * 3 + 2] = (Math.random() - 0.5) * 110;
      var cc = i % 5 === 0 ? cCyan : (i % 7 === 0 ? cGold : (i % 11 === 0 ? cViol : cWhite));
      wCol[i * 3] = cc.r; wCol[i * 3 + 1] = cc.g; wCol[i * 3 + 2] = cc.b;
    }
    var wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute("position", new THREE.BufferAttribute(wPos, 3));
    wGeo.setAttribute("color", new THREE.BufferAttribute(wCol, 3));
    var wMat = new THREE.PointsMaterial({
      size: 0.44, map: getDotTex(), vertexColors: true, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false
    });
    var windPts = new THREE.Points(wGeo, wMat);
    worldRoot.add(windPts);
    animData.spaceWind = { pts: windPts, mat: wMat };

    // 2) Nebulosas sutiles en el horizonte profundo (espacio oscuro realista)
    var nebColors = [
      ["rgba(38,128,186,0.16)", "rgba(10,96,158,0.03)"],
      ["rgba(128,76,184,0.14)", "rgba(78,20,138,0.03)"],
      ["rgba(196,102,42,0.13)", "rgba(148,54,10,0.03)"],
      ["rgba(28,136,126,0.14)", "rgba(8,92,86,0.03)"]
    ];
    for (var ni = 0; ni < 8; ni++) {
      var nc = nebColors[ni % nebColors.length];
      var nSpr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeGlowTex(nc[0], nc[1]), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.14
      }));
      var na = (ni / 8) * Math.PI * 2 + 0.4;
      var nr = mode === "localgroup" ? 360 : (mode === "galaxy" ? 240 : 280);
      nSpr.position.set(Math.cos(na) * nr, (ni % 2 === 0 ? 1 : -1) * (25 + ni * 9), Math.sin(na) * nr);
      nSpr.scale.setScalar(mode === "localgroup" ? 115 : 85);
      worldRoot.add(nSpr);
    }

    // 3) Cometas con cola luminosa y Balizas Espaciales interactivas dentro de sistemas solares
    if (mode === "system") {
      for (var ci = 0; ci < 3; ci++) {
        var cPivot = new THREE.Group();
        cPivot.rotation.set((ci - 1) * 0.35, ci * 2.1, (ci % 2 === 0 ? 0.25 : -0.2));
        worldRoot.add(cPivot);
        var cR = 26 + ci * 24;
        var cHead = new THREE.Mesh(
          new THREE.SphereGeometry(0.42, 12, 10),
          new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
        );
        cHead.position.set(cR, 0, 0);
        cPivot.add(cHead);
        var cTail = new THREE.Mesh(
          new THREE.ConeGeometry(0.95, 9.5, 12, 1, true),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
        );
        cTail.position.set(cR, 0, -4.8);
        cTail.rotation.x = Math.PI / 2;
        cPivot.add(cTail);
        animData.pivots.push({ obj: cPivot, speed: 0.16 / (1 + ci * 0.45) });
      }

      // 3 Balizas / Anomalías luminosas interactivas en el espacio (acércate y pulsa [E])
      var bSeed = sys ? sys.dist * 17 + 9 : 42;
      for (var bi = 0; bi < 3; bi++) {
        var ba = (bi * 2.15) + (bSeed % 3);
        var br = 20 + bi * 22;
        var bGrp = new THREE.Group();
        bGrp.position.set(Math.cos(ba) * br, (bi - 1) * 4.5, Math.sin(ba) * br);
        var bCore = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.9, 0),
          new THREE.MeshStandardMaterial({ color: 0x5eead4, emissive: 0x14b8a6, emissiveIntensity: 0.9, metalness: 0.8, roughness: 0.15 })
        );
        bGrp.add(bCore);
        var bRing = new THREE.Mesh(
          new THREE.TorusGeometry(1.7, 0.08, 8, 28),
          new THREE.MeshBasicMaterial({ color: 0xf4c454, transparent: true, opacity: 0.8 })
        );
        bRing.rotation.x = Math.PI / 2;
        bGrp.add(bRing);
        worldRoot.add(bGrp);
        var bTag = addTag("ANOMALÍA ESPACIAL #" + (bi + 1) + "<small>VUELA CERCA · [E] ESCANEAR (+120 CR)</small>", "hz", bGrp, 2.5, null);
        animData.spaceBeacons.push({ id: "sb-" + bi, grp: bGrp, core: bCore, ring: bRing, tagEl: bTag, scanned: false });
      }
    }
  }

  // Tierra y Luna con texturas reales de dominio público (NASA vía three.js examples, ver assets/texturas_tierra_luna/LICENCIA.md)
  var realEarthMoonCache = null;
  function getRealEarthMoonTextures() {
    if (realEarthMoonCache) return realEarthMoonCache;
    // Con file:// el navegador bloquea las texturas (CORS): se conserva el material procedural en vez de una Tierra negra
    if (window.location && window.location.protocol === "file:") return null;
    var loader = new THREE.TextureLoader();
    var base = "assets/texturas_tierra_luna/";
    function load(file, srgb) {
      var t = loader.load(base + file);
      t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return markCachedTex(t);
    }
    // Especular de la Tierra: blanco = océano (brillo). Se invierte para usarlo como roughnessMap (verde = rugosidad).
    var rough = load("earth_specular_2048.jpg", false);
    loader.load(base + "earth_specular_2048.jpg", function (img) {
      var src = img.image || img; // TextureLoader entrega una Texture; la imagen real está en .image
      var cv = document.createElement("canvas"); cv.width = src.width; cv.height = src.height;
      var cx = cv.getContext("2d"); cx.drawImage(src, 0, 0);
      var d = cx.getImageData(0, 0, cv.width, cv.height), px = d.data;
      for (var i = 0; i < px.length; i += 4) { px[i] = px[i + 1] = px[i + 2] = 255 - px[i]; }
      cx.putImageData(d, 0, 0);
      rough.image = cv; rough.needsUpdate = true;
    });
    realEarthMoonCache = {
      day: load("earth_atmos_2048.jpg", true),
      normal: load("earth_normal_2048.jpg", false),
      rough: rough,
      lights: load("earth_lights_2048.png", true),
      clouds: load("earth_clouds_1024.png", true),
      moon: load("moon_1024.jpg", true)
    };
    return realEarthMoonCache;
  }

  // Caché de texturas PBR HD (ciclones espirales, óvalos de tormenta, crestas tectónicas, cráteres y normalMap Sobel real)
  var texCache = {};
  function getPlanetTextures(p) {
    if (texCache[p.id]) return texCache[p.id];
    var isHeroP = (p.id === "proxima-centauri-b");
    var W = isHeroP ? 1024 : 768, H = isHeroP ? 512 : 384;
    var cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    var ctx = cv.getContext("2d"), img = ctx.createImageData(W, H), d = img.data;

    var rCv = document.createElement("canvas"); rCv.width = W; rCv.height = H;
    var rCtx = rCv.getContext("2d"), rImg = rCtx.createImageData(W, H), rd = rImg.data;
    var hBuf = new Float32Array(W * H);
    var hasLava = p.planetClass === "lava_world";
    var eCv = hasLava ? document.createElement("canvas") : null;
    if (eCv) { eCv.width = W; eCv.height = H; }
    var eCtx = eCv ? eCv.getContext("2d") : null;
    var eImg = eCtx ? eCtx.createImageData(W, H) : null;
    var ed = eImg ? eImg.data : null;

    var n1 = makeNoise2D(p.seed), n2 = makeNoise2D(p.seed ^ 0x9e3779b9);
    var n3a = makeNoise3D(p.seed ^ 0x517cc1b7), n3b = makeNoise3D(p.seed ^ 0x2545f491);
    var vrnd = mulberry(p.seed ^ 0x271828);
    var pal = paletteForPlanet(p);

    if (p.gasGiant || p.planetClass === "water_cloud_giant") {
      var isWaterGiant = p.planetClass === "water_cloud_giant";
      // Gaseosos del sistema solar: bandas con ruido encadenado y coordenadas circulares (sin costura)
      var solarGG = !isWaterGiant && (p.id === "jupiter" || p.id === "saturno" || p.id === "urano" || p.id === "neptuno");
      var vortices = [];
      var vCount = isWaterGiant ? 4 : 3;
      for (var vi = 0; vi < vCount; vi++) {
        vortices.push({
          u: 0.14 + vrnd() * 0.72,
          v: 0.22 + vrnd() * 0.56,
          rx: (isWaterGiant ? 0.085 : 0.075) + vrnd() * 0.055,
          ry: (isWaterGiant ? 0.065 : 0.048) + vrnd() * 0.035,
          spin: (vi % 2 === 0 ? 1 : -1) * (isWaterGiant ? 4.8 : 3.4),
          bright: vi === 0 || isWaterGiant
        });
      }

      for (var y = 0; y < H; y++) {
        var v = y / H;
        var poleFade = Math.sin(v * Math.PI);
        for (var x = 0; x < W; x++) {
          var u = x / W;
          var uu = u, vv = v, stormCore = 0, spiralArm = 0;

          for (var vk = 0; vk < vortices.length; vk++) {
            var vt = vortices[vk];
            var dx = uu - vt.u;
            if (dx > 0.5) dx -= 1; else if (dx < -0.5) dx += 1;
            var dy = vv - vt.v;
            var q2 = (dx * dx) / (vt.rx * vt.rx) + (dy * dy) / (vt.ry * vt.ry);
            if (q2 < 3.2) {
              var wgt = Math.exp(-q2 * 1.15);
              var angV = vt.spin * wgt;
              var ca = Math.cos(angV), sa = Math.sin(angV);
              uu = vt.u + (dx * ca - dy * sa * (vt.rx / vt.ry));
              vv = vt.v + (dx * sa * (vt.ry / vt.rx) + dy * ca);
              var theta = Math.atan2(dy / vt.ry, dx / vt.rx);
              var spWave = Math.sin(theta * 2.0 - Math.sqrt(q2) * 7.5) * 0.5 + 0.5;
              spiralArm = Math.max(spiralArm, wgt * (0.45 + 0.55 * spWave));
              if (q2 < 0.14) stormCore = Math.max(stormCore, (0.14 - q2) / 0.14);
            }
          }

          var cPer = Math.cos(uu * Math.PI * 2), sPer = Math.sin(uu * Math.PI * 2);
          var warp = solarGG
            ? n1(cPer * 1.035, sPer * 1.035 + vv * 13.0, 4) * 0.095 + n2(cPer * 2.86, sPer * 2.86 + vv * 26.0, 3) * 0.038
            : n1(uu * 6.5, vv * 13.0, 4) * 0.095 + n2(uu * 18.0, vv * 26.0, 3) * 0.038;
          // Ruido encadenado: el ruido desplaza las coordenadas de otro ruido (bandas deformadas, no rectas)
          var warp2 = solarGG ? n1(cPer * 0.52 + warp * 5.0, sPer * 0.52 + vv * 6.0 + warp * 3.0, 5) * 0.11 : 0;
          var jet = Math.sin((vv + warp + warp2) * Math.PI * (isWaterGiant ? 9.5 : 12.5)) * 0.5 + 0.5;
          var eddy = solarGG ? n2(cPer * 5.1 + warp * 8, sPer * 5.1 + vv * 22, 3) : n2(uu * 32 + warp * 8, vv * 22, 3);
          // Bordes turbulentos: más ruido fino donde las bandas cambian de tono
          var edgeNoise = solarGG ? n2(cPer * 11.0, sPer * 11.0 + vv * 90.0, 6) * 0.07 * (1 - Math.abs(2 * jet - 1)) : 0;
          var cloudCrest = Math.min(1, Math.max(0, jet * 0.68 + eddy * 0.36 + spiralArm * 0.58 - stormCore * 0.55 + edgeNoise));

          var r, g, b;
          if (isWaterGiant) {
            // Bandas azul cobalto/cerúleo + brazos espirales blancos luminosos de vapor de agua (Kepler-47c)
            var deepR = 26, deepG = 78, deepB = 162;
            var midR = pal.high[0], midG = pal.high[1], midB = pal.high[2];
            var topR = 244, topG = 250, topB = 255;
            if (cloudCrest < 0.48) {
              var kt = cloudCrest / 0.48;
              r = deepR + (midR - deepR) * kt;
              g = deepG + (midG - deepG) * kt;
              b = deepB + (midB - deepB) * kt;
            } else {
              var kt2 = (cloudCrest - 0.48) / 0.52;
              r = midR + (topR - midR) * kt2;
              g = midG + (topG - midG) * kt2;
              b = midB + (topB - midB) * kt2;
            }
            // Ojo oscuro azulado en el centro del huracán
            r *= (1 - stormCore * 0.35); g *= (1 - stormCore * 0.28); b *= (1 - stormCore * 0.12);
          } else {
            r = pal.ocean[0] + (pal.land[0] - pal.ocean[0]) * cloudCrest + (pal.high[0] - pal.land[0]) * (eddy - 0.4) * 0.45;
            g = pal.ocean[1] + (pal.land[1] - pal.ocean[1]) * cloudCrest + (pal.high[1] - pal.land[1]) * (eddy - 0.4) * 0.45;
            b = pal.ocean[2] + (pal.land[2] - pal.ocean[2]) * cloudCrest + (pal.high[2] - pal.land[2]) * (eddy - 0.4) * 0.45;
            // Colores menos saturados (gaseosos reales: crema y ocre apagados)
            if (solarGG) {
              var lumG = 0.3 * r + 0.59 * g + 0.11 * b;
              r = lumG + (r - lumG) * 0.82; g = lumG + (g - lumG) * 0.82; b = lumG + (b - lumG) * 0.82;
            }
          }
          var polarShade = 0.82 + 0.18 * poleFade;
          var idx = (y * W + x) * 4;
          hBuf[y * W + x] = cloudCrest;
          d[idx]     = Math.max(0, Math.min(255, r * polarShade));
          d[idx + 1] = Math.max(0, Math.min(255, g * polarShade));
          d[idx + 2] = Math.max(0, Math.min(255, b * polarShade));
          d[idx + 3] = 255;
          var rgh = Math.round(155 + cloudCrest * 75);
          rd[idx] = rd[idx + 1] = rd[idx + 2] = rgh; rd[idx + 3] = 255;
        }
      }
    } else {
      var sea = pal.dry ? 0.05 : (0.47 - (p.flux > 1.35 ? 0.07 : 0) + (p.name === "K2-18 b" ? -0.34 : 0));
      var craters = [];
      if (p.noAtm || pal.dry || p.planetClass === "airless") {
        for (var ci2 = 0; ci2 < 24; ci2++) {
          craters.push({ u: vrnd(), v: 0.14 + vrnd() * 0.72, r: 0.018 + vrnd() * 0.042 });
        }
      }
      for (var y2 = 0; y2 < H; y2++) {
        var lat = Math.abs(y2 / H - 0.5) * 2;
        var sinLat = Math.sin((y2 / H) * Math.PI);
        for (var x2 = 0; x2 < W; x2++) {
          var u2 = x2 / W, v2 = y2 / H;
          // Ruido 3D isotropico real sobre la esfera unitaria -> CERO costura y CERO estrias verticales
          var lonA = u2 * Math.PI * 2.0;
          var latA = v2 * Math.PI;
          var sLat = Math.sin(latA);
          var sxN = sLat * Math.cos(lonA), syN = Math.cos(latA), szN = sLat * Math.sin(lonA);
          var ridge = 1.0 - Math.abs(n3b(sxN * 3.8 + 2.1, syN * 3.8 + 1.3, szN * 3.8 + 4.7, 3) * 2.0 - 1.0);
          var micro = n3b(sxN * 11.5 + 7.0, syN * 11.5 + 3.0, szN * 11.5 + 5.0, 2);
          var elev = n3a(sxN * 2.3 + 4.0, syN * 2.3 + 2.0, szN * 2.3 + 6.0, 5) * 0.68 + ridge * 0.22 + micro * 0.10;
          for (var ck = 0; ck < craters.length; ck++) {
            var cr = craters[ck];
            var cdx = u2 - cr.u; if (cdx > 0.5) cdx -= 1; else if (cdx < -0.5) cdx += 1;
            var cd = Math.hypot(cdx * 2.0, v2 - cr.v) / cr.r;
            if (cd < 1.25) {
              elev += cd < 0.78 ? -0.18 * (1 - cd / 0.78) : 0.11 * Math.exp(-Math.pow((cd - 0.94) * 5.0, 2));
            }
          }
          var moist = n3a(sxN * 3.2 + 12.0, syN * 3.2 + 9.0, szN * 3.2 + 15.0, 3);
          var r2, g2, b2, rough = 215;

          var subSolar = Math.cos(u2 * Math.PI * 2) * sinLat;

          if (!pal.dry && elev < sea) {
            var depth = (sea - elev) / Math.max(0.01, sea);
            r2 = pal.ocean[0] * (1 - depth * 0.48);
            g2 = pal.ocean[1] * (1 - depth * 0.42);
            b2 = pal.ocean[2] * (1 - depth * 0.24);
            if (depth < 0.16 && p.id !== "proxima-centauri-b") {
              var sh = (0.16 - depth) / 0.16;
              r2 += (64 - r2) * sh * 0.52; g2 += (186 - g2) * sh * 0.52; b2 += (198 - b2) * sh * 0.46;
            }
            rough = p.planetClass === "ice_world" ? 72 : 34;
            hBuf[y2 * W + x2] = sea * 0.92;
          } else {
            var t = Math.min(1, Math.max(0, (elev - sea) / Math.max(0.01, 1 - sea)));
            var lndR = pal.land[0], lndG = pal.land[1], lndB = pal.land[2];
            if (p.starType === "M" && p.habitable && !p.isEarth && !p.customPalette && p.id !== "proxima-centauri-b") {
              lndR = 114; lndG = 46; lndB = 42;
            }
            r2 = lndR + (pal.high[0] - lndR) * t;
            g2 = lndG + (pal.high[1] - lndG) * t;
            b2 = lndB + (pal.high[2] - lndB) * t;
            var dry = Math.max(0, moist - 0.44) * 1.3;
            r2 += (166 - r2) * dry * 0.42; g2 += (136 - g2) * dry * 0.42; b2 += (88 - b2) * dry * 0.42;
            // Contraste micro-rocoso realista (como esfera de Corteza Rocosa en referencia PBR)
            var rockContrast = 0.78 + micro * 0.44;
            r2 *= rockContrast; g2 *= rockContrast; b2 *= rockContrast;
            if (hasLava && ridge > 0.77) {
              r2 = 255; g2 = 122; b2 = 24; rough = 75;
              if (ed) { var ei = (y2 * W + x2) * 4; ed[ei] = 255; ed[ei + 1] = 110; ed[ei + 2] = 18; ed[ei + 3] = 255; }
            } else {
              rough = p.planetClass === "ice_world" ? 85 : 226;
            }
            hBuf[y2 * W + x2] = elev;
          }

          if (p.tidallyLocked && p.habitable) {
            if (subSolar < -0.18 + (elev - 0.5) * 0.15) {
              var iceBlend = Math.min(1, (-0.18 - subSolar) * 2.2);
              r2 = r2 * (1 - iceBlend) + 218 * iceBlend;
              g2 = g2 * (1 - iceBlend) + 230 * iceBlend;
              b2 = b2 * (1 - iceBlend) + 245 * iceBlend;
              rough = 105;
            } else if (subSolar > 0.72 && p.flux >= 0.85) {
              r2 = Math.min(255, r2 + 28);
            }
          } else if (pal.ice && lat > 0.86 - p.flux * 0.05) {
            r2 = 236; g2 = 242; b2 = 250; rough = 115;
          }

          var idx2 = (y2 * W + x2) * 4;
          d[idx2] = Math.max(0, Math.min(255, r2)); d[idx2 + 1] = Math.max(0, Math.min(255, g2)); d[idx2 + 2] = Math.max(0, Math.min(255, b2)); d[idx2 + 3] = 255;
          rd[idx2] = rd[idx2 + 1] = rd[idx2 + 2] = rough; rd[idx2 + 3] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    var map = markCachedTex(new THREE.CanvasTexture(cv));
    map.colorSpace = THREE.SRGBColorSpace;
    var roughMap = markCachedTex(new THREE.CanvasTexture(rCv));
    var normalMap = buildNormalMapFromHeight(hBuf, W, H, p.gasGiant ? 2.1 : 5.2, 0);
    var emissiveMap = null;
    if (eCtx && eImg) {
      eCtx.putImageData(eImg, 0, 0);
      emissiveMap = markCachedTex(new THREE.CanvasTexture(eCv));
      emissiveMap.colorSpace = THREE.SRGBColorSpace;
    }

    var cloudTex = null;
    if ((pal.cloud || 0) > 0.04 && !p.gasGiant && !p.noAtm) {
      var cCv = document.createElement("canvas"); cCv.width = 512; cCv.height = 256;
      var cCtx = cCv.getContext("2d");
      var crnd = mulberry(p.seed ^ 0x51ab42);
      var count = Math.round(62 * pal.cloud);
      for (var c = 0; c < count; c++) {
        var cx = crnd() * 512, cy = crnd() * 256, br = 14 + crnd() * 38;
        for (var k = 0; k < 6; k++) {
          var px = cx + (crnd() - 0.5) * br * 1.55, py = cy + (crnd() - 0.5) * br * 0.36, pr = br * (0.3 + crnd() * 0.45);
          var gr = cCtx.createRadialGradient(px, py, 0, px, py, pr);
          gr.addColorStop(0, "rgba(255,255,255,0.72)");
          gr.addColorStop(1, "rgba(255,255,255,0)");
          cCtx.fillStyle = gr; cCtx.beginPath(); cCtx.arc(px, py, pr, 0, Math.PI * 2); cCtx.fill();
        }
      }
      cloudTex = markCachedTex(new THREE.CanvasTexture(cCv));
      cloudTex.colorSpace = THREE.SRGBColorSpace;
    }

    var res = { map: map, roughMap: roughMap, normalMap: normalMap, emissiveMap: emissiveMap, cloudTex: cloudTex, pal: pal };
    texCache[p.id] = res;
    return res;
  }

  function createLiveCloudShaderMaterial(cloudTex, sunPos, p) {
    var isProxima = p && p.id === "proxima-centauri-b";
    var isMDwarf = p && p.starType === "M" && !p.isEarth;
    var dayTint = isProxima ? new THREE.Color(0xf6dfd0) : (isMDwarf ? new THREE.Color(0xf8cfb8) : new THREE.Color(0xf4f8ff));
    var rimTint = isProxima ? new THREE.Color(0xff7e3b) : (isMDwarf ? new THREE.Color(0xff6b35) : new THREE.Color(0x9bd2ff));
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCloudMap: { value: cloudTex },
        uRealClouds: { value: p && p.isEarth && getRealEarthMoonTextures() ? 1.0 : 0.0 },
        uSunPos: { value: sunPos ? sunPos.clone() : new THREE.Vector3(0, 0, 0) },
        uDayTint: { value: dayTint },
        uRimTint: { value: rimTint },
        uSwirl: { value: isProxima ? 1.0 : (p && p.gasGiant ? 0.75 : 0.45) },
        uOpacity: { value: isProxima ? 0.90 : 0.76 }
      },
      vertexShader: [
        "varying vec3 vLocalDir;",
        "varying vec3 vNormalW;",
        "varying vec3 vWorldPos;",
        "void main(){",
        "  vLocalDir = normalize(position);",
        "  vec4 wp = modelMatrix * vec4(position, 1.0);",
        "  vWorldPos = wp.xyz;",
        "  vNormalW = normalize(mat3(modelMatrix) * normal);",
        "  gl_Position = projectionMatrix * viewMatrix * wp;",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform float uTime, uSwirl, uOpacity, uRealClouds;",
        "uniform sampler2D uCloudMap;",
        "uniform vec3 uSunPos, uDayTint, uRimTint;",
        "varying vec3 vLocalDir;",
        "varying vec3 vNormalW, vWorldPos;",
        // Ruido 3D continuo en esfera unitaria -> CERO costura vertical en meridianos
        "float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }",
        "float n31(vec3 x){",
        "  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);",
        "  return mix(mix(mix(h31(i+vec3(0,0,0)),h31(i+vec3(1,0,0)),f.x),",
        "                 mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),",
        "             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),",
        "                 mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);",
        "}",
        "float fbm3(vec3 p){",
        "  float s = 0.0, a = 0.5;",
        "  for(int i = 0; i < 4; i++){ s += a * n31(p); p *= 2.12; a *= 0.5; }",
        "  return s;",
        "}",
        "void main(){",
        "  vec3 d = normalize(vLocalDir);",
        "  float rot = uTime * 0.04;",
        "  float cr = cos(rot), sr = sin(rot);",
        "  vec3 sp = vec3(d.x * cr - d.z * sr, d.y, d.x * sr + d.z * cr);",
        // Remolino ciclonico 3D sobre el hemisferio superior frontal (sin costuras)
        "  vec3 eyeC = normalize(vec3(0.15, 0.55, 0.82));",
        "  float ed = length(sp - eyeC);",
        "  float swAng = smoothstep(0.65, 0.04, ed) * 3.2 * uSwirl;",
        "  float cs = cos(swAng), ss = sin(swAng);",
        "  sp.xz = vec2(sp.x * cs - sp.z * ss, sp.x * ss + sp.z * cs);",
        "  float w = fbm3(sp * 3.2 + vec3(uTime * 0.03, 0.0, -uTime * 0.02)) * uSwirl;",
        "  float bands = sin(d.y * 12.0 + w * 4.5) * 0.12;",
        "  float live = fbm3(sp * 6.4 + vec3(w * 1.4, -w * 0.9, uTime * 0.04)) + bands;",
        "  float cyclone = smoothstep(0.55, 0.06, ed) * (sin(atan(sp.y - eyeC.y, sp.x - eyeC.x) * 3.0 - ed * 18.0 + uTime * 0.4) * 0.5 + 0.5) * uSwirl * 0.52;",
        "  vec3 dl = normalize(vLocalDir);",
        "  vec2 cuv = vec2(atan(dl.z, dl.x) / 6.2831853 + 0.5, asin(clamp(dl.y, -1.0, 1.0)) / 3.1415927 + 0.5);",
        "  float realC = texture2D(uCloudMap, cuv).a;",
        "  float alpha = clamp((smoothstep(0.36, 0.78, live) * 0.88 + cyclone) * uOpacity * mix(1.0, smoothstep(0.2, 0.65, realC), uRealClouds), 0.0, 0.95);",
        "  vec3 N = normalize(vNormalW);",
        "  vec3 L = normalize(uSunPos - vWorldPos);",
        "  vec3 V = normalize(cameraPosition - vWorldPos);",
        "  float ndl = dot(N, L);",
        "  float day = smoothstep(-0.22, 0.46, ndl);",
        "  float term = exp(-abs(ndl + 0.04) * 7.0);",
        "  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);",
        "  vec3 col = mix(uDayTint * 0.08, uDayTint * (0.72 + 0.30 * live), day);",
        "  col += uRimTint * (term * 0.65 + fres * day * 0.55);",
        "  gl_FragColor = vec4(col, alpha * (0.14 + 0.86 * day));",
        "}"
      ].join("\n"),
      transparent: true,
      depthWrite: false
    });
  }

  function createAtmosphereMaterial(rgb, sunPos, p) {
    var isProxima = p && p.id === "proxima-centauri-b";
    var isAmberRim = isProxima || (p && p.starType === "M" && p.habitable && !p.isEarth);
    var isCyanHalo = p && (p.planetClass === "water_cloud_giant" || p.planetClass === "hycean" || p.planetClass === "ice_giant" || p.isEarth);
    var baseCol = isProxima
      ? new THREE.Color(1.0, 0.46, 0.20)
      : (isAmberRim
        ? new THREE.Color(0.95, 0.44, 0.22)
        : (isCyanHalo
          ? new THREE.Color(0.32, 0.74, 1.0)
          : new THREE.Color(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255)));
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: baseCol },
        uSunPos: { value: sunPos ? sunPos.clone() : new THREE.Vector3(0, 0, 0) },
        uCutaway: { value: 0.0 }
      },
      vertexShader: [
        "varying vec3 vNormalW;",
        "varying vec3 vWorldPos;",
        "varying vec3 vLocal;",
        "void main(){",
        "  vLocal = position;",
        "  vec4 wp = modelMatrix * vec4(position, 1.0);",
        "  vWorldPos = wp.xyz;",
        "  vNormalW = normalize(mat3(modelMatrix) * normal);",
        "  gl_Position = projectionMatrix * viewMatrix * wp;",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform vec3 uColor;",
        "uniform vec3 uSunPos;",
        "uniform float uCutaway;",
        "varying vec3 vNormalW;",
        "varying vec3 vWorldPos;",
        "varying vec3 vLocal;",
        "void main(){",
        "  if (uCutaway > 0.5 && vLocal.x > 0.0 && vLocal.y > 0.0 && vLocal.z > 0.0) discard;",
        "  vec3 V = normalize(cameraPosition - vWorldPos);",
        "  vec3 N = normalize(vNormalW);",
        "  vec3 L = normalize(uSunPos - vWorldPos);",
        "  float ndv = max(dot(-N, V), 0.0);",
        // En BackSide, ndv=0 es el borde externo: desvanecer suavemente a 0 en el limite y brillar intenso junto al limbo planetario
        "  float halo = pow(clamp(ndv, 0.0, 1.0), 2.2) * 1.85;",
        "  float day = smoothstep(-0.32, 0.55, dot(N, L));",
        "  float backGlow = pow(max(dot(-V, L), 0.0), 4.0) * 0.75;",
        "  vec3 col = mix(uColor * 0.25, uColor * 1.48 + vec3(0.32, 0.20, 0.12) * backGlow, day + backGlow * 0.45);",
        "  gl_FragColor = vec4(col, halo * (0.14 + 0.86 * day));",
        "}"
      ].join("\n"),
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false
    });
  }

  /* ==================== RIG DE CORTE ESTRUCTURAL 3D HIPERREALISTA (OCTANTE + 4 CAPAS + RAYOS + NÚCLEO) ==================== */
  function createPlanetCutawayGroup(p, pr, tex, sunPos) {
    var grp = new THREE.Group();
    var layers = (p.layers && p.layers.length >= 4) ? p.layers : [
      { name: "Corteza / Atmósfera", rOuter: 1.00, rInner: 0.89, colorHex: "#93c5fd", glowHex: "#60a5fa" },
      { name: "Manto Superior", rOuter: 0.89, rInner: 0.70, colorHex: "#1d4ed8", glowHex: "#3b82f6" },
      { name: "Manto Profundo", rOuter: 0.70, rInner: 0.28, colorHex: "#0891b2", glowHex: "#2dd4bf" },
      { name: "Núcleo Central", rOuter: 0.28, rInner: 0.00, colorHex: "#f59e0b", glowHex: "#fef08a" }
    ];
    var L0 = layers[0], L1 = layers[1], L2 = layers[2], L3 = layers[3];

    // 1) Esfera exterior recortada en el octante frontal (+X, +Y, +Z) con iluminación solar real y brillo atmosférico
    var extMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex.map },
        uCloudMap: { value: tex.cloudTex || tex.map },
        uHasCloud: { value: tex.cloudTex ? 1.0 : 0.0 },
        uSunPos: { value: sunPos ? sunPos.clone() : new THREE.Vector3(0, 0, 0) },
        uRimCol: { value: new THREE.Color(L0.glowHex || "#60a5fa") },
        uTime: { value: 0 }
      },
      vertexShader: [
        "varying vec2 vUv;",
        "varying vec3 vLocal;",
        "varying vec3 vNormalW;",
        "varying vec3 vWorldPos;",
        "void main(){",
        "  vUv = uv;",
        "  vLocal = position;",
        "  vec4 wp = modelMatrix * vec4(position, 1.0);",
        "  vWorldPos = wp.xyz;",
        "  vNormalW = normalize(mat3(modelMatrix) * normal);",
        "  gl_Position = projectionMatrix * viewMatrix * wp;",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform sampler2D uMap;",
        "uniform sampler2D uCloudMap;",
        "uniform float uHasCloud, uTime;",
        "uniform vec3 uSunPos, uRimCol;",
        "varying vec2 vUv;",
        "varying vec3 vLocal, vNormalW, vWorldPos;",
        "void main(){",
        "  if (vLocal.x > 0.0 && vLocal.y > 0.0 && vLocal.z > 0.0) discard;",
        "  vec3 base = texture2D(uMap, vUv).rgb;",
        "  if (uHasCloud > 0.5) {",
        "    vec4 cl = texture2D(uCloudMap, vec2(fract(vUv.x + uTime * 0.006), vUv.y));",
        "    base = mix(base, vec3(0.96, 0.98, 1.0), cl.a * 0.72);",
        "  }",
        "  vec3 N = normalize(vNormalW);",
        "  vec3 L = normalize(uSunPos - vWorldPos);",
        "  vec3 V = normalize(cameraPosition - vWorldPos);",
        "  float diff = max(dot(N, L), 0.0);",
        "  float wrap = smoothstep(-0.22, 0.85, dot(N, L));",
        "  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.2);",
        "  vec3 H = normalize(L + V);",
        "  float spec = pow(max(dot(N, H), 0.0), 36.0) * 0.22;",
        "  vec3 lit = base * (0.12 + 0.96 * diff + 0.14 * wrap) + uRimCol * fres * (0.25 + 0.75 * wrap) + vec3(spec);",
        "  gl_FragColor = vec4(lit, 1.0);",
        "}"
      ].join("\n")
    });
    animData.cutawayShaders.push(extMat);
    grp.add(new THREE.Mesh(new THREE.SphereGeometry(pr, 56, 40), extMat));

    // 2) Tres paredes perpendiculares del octante con escalones geológicos, manto turbulento y relámpagos violetas en las nubes
    var wallMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCol0: { value: new THREE.Color(L0.colorHex) },
        uGlow0: { value: new THREE.Color(L0.glowHex) },
        uCol1: { value: new THREE.Color(L1.colorHex) },
        uCol2: { value: new THREE.Color(L2.colorHex) },
        uGlow2: { value: new THREE.Color(L2.glowHex) },
        uCoreCol: { value: new THREE.Color(L3.colorHex) },
        uR1: { value: L0.rInner },
        uR2: { value: L1.rInner },
        uCoreR: { value: L2.rInner },
        uHasLightning: { value: p.hasLightning ? 1.0 : 0.0 }
      },
      vertexShader: [
        "varying vec2 vQ;",
        "void main(){",
        "  vQ = uv;",
        "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform float uTime, uR1, uR2, uCoreR, uHasLightning;",
        "uniform vec3 uCol0, uGlow0, uCol1, uCol2, uGlow2, uCoreCol;",
        "varying vec2 vQ;",
        "float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }",
        "float n21(vec2 p){",
        "  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);",
        "  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);",
        "}",
        "float fbm2(vec2 p){",
        "  float s = 0.0, a = 0.5;",
        "  for(int i = 0; i < 4; i++){ s += a * n21(p); p *= 2.12; a *= 0.5; }",
        "  return s;",
        "}",
        "void main(){",
        "  float rn = length(vQ);",
        "  if (rn > 1.0 || rn < uCoreR * 0.94) discard;",
        "  float ang = atan(vQ.y, vQ.x);",
        "  vec3 col = vec3(0.0);",
        "  if (rn >= uR1) {",
        "    float turb = fbm2(vec2(ang * 5.0 + uTime * 0.12, rn * 18.0));",
        "    col = mix(uCol0 * 0.72, vec3(0.97, 0.99, 1.0), turb);",
        "    if (uHasLightning > 0.5) {",
        "      float cell = floor(uTime * 3.6);",
        "      float jag = n21(vec2(rn * 28.0, cell * 1.7)) * 0.14;",
        "      float boltA = abs(sin(ang * 7.0 + jag * 6.0 + cell * 2.3));",
        "      float flash = step(0.55, h21(vec2(cell, floor(ang * 3.0))));",
        "      float arc = smoothstep(0.065, 0.0, boltA) * flash;",
        "      col += vec3(0.62, 0.52, 1.0) * arc * 2.4 + uGlow0 * arc;",
        "    }",
        "    col *= smoothstep(uR1, uR1 + 0.018, rn) * 0.35 + 0.65;",
        "  } else if (rn >= uR2) {",
        "    float band = fbm2(vec2(ang * 4.0 - uTime * 0.05, rn * 12.0));",
        "    float grad = (rn - uR2) / max(0.01, uR1 - uR2);",
        "    col = mix(uCol1 * 0.62, uCol1 * 1.22, grad * 0.65 + band * 0.35);",
        "    float stepEdge = smoothstep(0.016, 0.0, abs(rn - uR1)) + smoothstep(0.016, 0.0, abs(rn - uR2));",
        "    col += vec3(0.32, 0.56, 0.95) * stepEdge * 0.45;",
        "  } else {",
        "    vec2 swirlP = vec2(ang * 3.4 + sin(rn * 10.0 - uTime * 0.65) * 0.55, rn * 9.5 - uTime * 0.42);",
        "    float plume = fbm2(swirlP) * 0.65 + fbm2(swirlP * 2.3 + 4.1) * 0.35;",
        "    col = mix(uCol2 * 0.48, uGlow2 * 1.28, smoothstep(0.24, 0.82, plume));",
        "    float coreHeat = exp(-max(0.0, rn - uCoreR) * 6.2);",
        "    col += uCoreCol * coreHeat * 1.15;",
        "  }",
        "  float seam = smoothstep(0.025, 0.0, min(vQ.x, vQ.y));",
        "  col *= (1.0 - seam * 0.22);",
        "  gl_FragColor = vec4(col, 1.0);",
        "}"
      ].join("\n"),
      side: THREE.DoubleSide
    });
    animData.cutawayShaders.push(wallMat);

    function makeQuarterWall() {
      var g = new THREE.PlaneGeometry(pr, pr, 1, 1);
      g.translate(pr * 0.5, pr * 0.5, 0);
      return new THREE.Mesh(g, wallMat);
    }
    // Pared Z=0 (plano X+ Y+)
    var wXY = makeQuarterWall();
    grp.add(wXY);
    // Pared X=0 (plano Z+ Y+)
    var wZY = makeQuarterWall();
    wZY.rotation.y = -Math.PI / 2;
    grp.add(wZY);
    // Suelo ecuatorial Y=0 (plano X+ Z+)
    var wXZ = makeQuarterWall();
    wXZ.rotation.x = Math.PI / 2;
    grp.add(wXZ);

    // 3) Cavidad volumétrica semitransparente del manto convectivo (efecto 3D profundo tipo cúpula interna)
    var domeMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uGlow: { value: new THREE.Color(L2.glowHex) }
      },
      vertexShader: [
        "varying vec3 vLocal;",
        "varying vec3 vN;",
        "void main(){ vLocal = position; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }"
      ].join("\n"),
      fragmentShader: [
        "uniform float uTime; uniform vec3 uGlow; varying vec3 vLocal; varying vec3 vN;",
        "void main(){",
        "  if (!(vLocal.x > 0.0 && vLocal.y > 0.0 && vLocal.z > 0.0)) discard;",
        "  float wave = sin(vLocal.x * 5.0 + uTime * 1.4) * cos(vLocal.y * 5.0 - uTime * 1.1) * 0.5 + 0.5;",
        "  float rim = pow(1.0 - abs(vN.z), 2.0);",
        "  gl_FragColor = vec4(uGlow * (0.6 + 0.6 * wave), 0.16 * rim);",
        "}"
      ].join("\n"),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    animData.cutawayShaders.push(domeMat);
    grp.add(new THREE.Mesh(new THREE.SphereGeometry(pr * L1.rInner, 32, 24), domeMat));

    // 4) Núcleo 3D incandescente en el centro exacto (0,0,0) con resplandor y luz propia
    var coreR = Math.max(pr * 0.22, pr * (L2.rInner || 0.28));
    var coreMat = createStarShaderMaterial("K");
    animData.starShaders.push(coreMat);
    var coreMesh = new THREE.Mesh(new THREE.SphereGeometry(coreR, 32, 24), coreMat);
    grp.add(coreMesh);

    var coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeGlowTex("rgba(255,245,190,0.98)", "rgba(245,158,11,0.42)"),
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.92
    }));
    coreGlow.scale.setScalar(coreR * 3.4);
    grp.add(coreGlow);

    var coreLight = new THREE.PointLight(0xffa438, 1.8, pr * 3.8, 1.4);
    coreLight.position.set(coreR * 0.5, coreR * 0.5, coreR * 0.5);
    grp.add(coreLight);

    // Marcadores 3D interactivos sobre cada una de las 4 capas del corte
    var pinAnchors = [
      new THREE.Vector3(pr * 0.66, pr * 0.66, 0.04),
      new THREE.Vector3(0.04, pr * 0.56, pr * 0.56),
      new THREE.Vector3(pr * 0.36, 0.04, pr * 0.36),
      new THREE.Vector3(coreR * 0.55, coreR * 0.55, coreR * 0.55)
    ];
    grp.userData.layerAnchors = [];
    for (var li = 0; li < 4; li++) {
      var anchor = new THREE.Object3D();
      anchor.position.copy(pinAnchors[li]);
      grp.add(anchor);
      grp.userData.layerAnchors.push({ anchor: anchor, layer: layers[li], index: li });
    }
    return grp;
  }

  var _ringTexCache = {};
  function makeRingTexture(seed) {
    if (_ringTexCache[seed]) return _ringTexCache[seed];
    var cv = document.createElement("canvas"); cv.width = 256; cv.height = 16;
    var ctx = cv.getContext("2d"), rnd = mulberry(seed ^ 0x7711);
    for (var x = 0; x < 256; x++) {
      var t = x / 255;
      var gap = (t > 0.46 && t < 0.54) ? 0.08 : 1.0;
      var a = Math.sin(t * Math.PI) * (0.38 + rnd() * 0.48) * gap;
      var warm = 195 + Math.round(rnd() * 45);
      ctx.fillStyle = "rgba(" + warm + "," + Math.round(warm * 0.88) + "," + Math.round(warm * 0.68) + "," + a.toFixed(2) + ")";
      ctx.fillRect(x, 0, 1, 16);
    }
    var t2 = markCachedTex(new THREE.CanvasTexture(cv));
    t2.colorSpace = THREE.SRGBColorSpace;
    _ringTexCache[seed] = t2;
    return t2;
  }

  /* ==================== MODELO 3D DE ALTA NITIDEZ DE LA NAVE «HORIZONTE-I» ==================== */
  var _shipHullCache = null;
  function getShipHullPBR() {
    if (_shipHullCache) return _shipHullCache;
    var S = 512;
    var cMap = document.createElement("canvas"); cMap.width = cMap.height = S;
    var cBmp = document.createElement("canvas"); cBmp.width = cBmp.height = S;
    var cRgh = document.createElement("canvas"); cRgh.width = cRgh.height = S;
    var g = cMap.getContext("2d"), gb = cBmp.getContext("2d"), gr = cRgh.getContext("2d");

    var bg = g.createLinearGradient(0, 0, S, S);
    bg.addColorStop(0, "#f4f8fc"); bg.addColorStop(0.5, "#e2ebf4"); bg.addColorStop(1, "#cedbe8");
    g.fillStyle = bg; g.fillRect(0, 0, S, S);
    gb.fillStyle = "#888888"; gb.fillRect(0, 0, S, S);
    gr.fillStyle = "#3a3a3a"; gr.fillRect(0, 0, S, S);

    g.strokeStyle = "#475569"; g.lineWidth = 2;
    gb.strokeStyle = "#222222"; gb.lineWidth = 3;
    for (var y = 0; y < S; y += 64) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke();
      gb.beginPath(); gb.moveTo(0, y); gb.lineTo(S, y); gb.stroke();
      for (var x = (y % 128 === 0 ? 0 : 48); x < S; x += 96) {
        g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 64); g.stroke();
        gb.beginPath(); gb.moveTo(x, y); gb.lineTo(x, y + 64); gb.stroke();
        g.fillStyle = "#64748b";
        g.fillRect(x + 5, y + 5, 3, 3); g.fillRect(x + 86, y + 5, 3, 3);
        g.fillRect(x + 5, y + 56, 3, 3); g.fillRect(x + 86, y + 56, 3, 3);
      }
    }
    g.fillStyle = "#1e293b"; g.fillRect(0, 196, S, 36);
    g.fillStyle = "#f4c44e"; g.fillRect(0, 232, S, 14);
    g.fillStyle = "#38bdf8"; g.fillRect(0, 248, S, 6);
    gr.fillStyle = "#181818"; gr.fillRect(0, 232, S, 14);
    for (var vx = 24; vx < S - 24; vx += 12) {
      g.fillStyle = "#0f172a"; g.fillRect(vx, 204, 6, 20);
      gb.fillStyle = "#111111"; gb.fillRect(vx, 204, 6, 20);
    }

    var map = markCachedTex(new THREE.CanvasTexture(cMap));
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(2, 2); map.anisotropy = 8;
    var bump = markCachedTex(new THREE.CanvasTexture(cBmp));
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(2, 2); bump.anisotropy = 8;
    var rough = markCachedTex(new THREE.CanvasTexture(cRgh));
    rough.wrapS = rough.wrapT = THREE.RepeatWrapping; rough.repeat.set(2, 2);
    _shipHullCache = { map: map, bump: bump, rough: rough };
    return _shipHullCache;
  }

  function createSpaceShipMesh(scale, parkedMode) {
    var g = new THREE.Group();
    var s = scale || 1.0;
    var pbr = getShipHullPBR();

    var hullMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: pbr.map, bumpMap: pbr.bump, bumpScale: 0.035,
      roughnessMap: pbr.rough, roughness: 0.22, metalness: 0.68
    });
    var carbonMat = new THREE.MeshStandardMaterial({ color: 0x162032, roughness: 0.32, metalness: 0.82 });
    var titanMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.26, metalness: 0.88 });
    var goldMat = new THREE.MeshStandardMaterial({ color: 0xf7ca52, roughness: 0.14, metalness: 0.96, emissive: 0x452200, emissiveIntensity: 0.24 });
    var glassMat = new THREE.MeshStandardMaterial({
      color: 0x061b33, emissive: 0x0ea5e9, emissiveIntensity: 0.42, roughness: 0.05, metalness: 0.92, transparent: true, opacity: 0.82
    });
    var hudGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    var glowMat = new THREE.MeshBasicMaterial({ color: 0x7ef9ff });
    var corePlumeMat = new THREE.MeshBasicMaterial({
      color: 0xe0f9ff, transparent: true, opacity: parkedMode ? 0.32 : 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    var plumeMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8, transparent: true, opacity: parkedMode ? 0.22 : 0.72, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });

    // Fuselaje aerodinámico continuo esculpido con LatheGeometry (proa afilada -> cabina -> popa)
    var profile = [
      new THREE.Vector2(0.01, -2.55),
      new THREE.Vector2(0.16, -2.15),
      new THREE.Vector2(0.36, -1.45),
      new THREE.Vector2(0.52, -0.55),
      new THREE.Vector2(0.58,  0.35),
      new THREE.Vector2(0.54,  1.25),
      new THREE.Vector2(0.38,  1.52),
      new THREE.Vector2(0.01,  1.56)
    ];
    var fuseGeo = new THREE.LatheGeometry(profile, 28);
    fuseGeo.rotateX(Math.PI / 2);
    var fuselage = new THREE.Mesh(fuseGeo, hullMat);
    fuselage.scale.set(1.18, 0.66, 1.0);
    g.add(fuselage);

    // Sensor de proa + quilla inferior de carbono-grafito
    var noseTip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.42, 10), goldMat);
    noseTip.rotation.x = -Math.PI / 2; noseTip.position.set(0, 0, -2.72); g.add(noseTip);
    var belly = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 2.55, 16), carbonMat);
    belly.rotation.x = Math.PI / 2; belly.scale.set(1.08, 1.0, 0.42); belly.position.set(0, -0.22, 0.15); g.add(belly);

    // Espina dorsal esculpida de titanio y oro con rejillas emisivas cian
    var spine = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 2.35), carbonMat);
    spine.position.set(0, 0.36, 0.32); g.add(spine);
    var spineGold = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 2.25), goldMat);
    spineGold.position.set(0, 0.38, 0.32); g.add(spineGold);
    for (var vl = 0; vl < 4; vl++) {
      var vent = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.16), hudGlowMat);
      vent.position.set(0, 0.37, 0.25 + vl * 0.3); g.add(vent);
    }

    // Cabina panorámica nítida con consola holográfica interior y marcos estructurales
    var cockpitDash = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.16), hudGlowMat);
    cockpitDash.position.set(0, 0.24, -1.05); cockpitDash.rotation.x = 0.4; g.add(cockpitDash);
    var pilotSeat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.22), carbonMat);
    pilotSeat.position.set(0, 0.24, -0.58); g.add(pilotSeat);

    var canopy = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), glassMat);
    canopy.scale.set(0.92, 0.66, 2.05); canopy.position.set(0, 0.21, -0.78); g.add(canopy);
    var canopyFrame = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.024, 8, 24, Math.PI), carbonMat);
    canopyFrame.scale.set(0.94, 0.68, 1.0); canopyFrame.position.set(0, 0.22, -0.82); g.add(canopyFrame);

    // Alas delta principales biseladas + bordes de ataque en grafito + canards delanteros
    var wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0); wingShape.lineTo(2.05, 0.92); wingShape.lineTo(1.92, 1.46); wingShape.lineTo(0.25, 1.18); wingShape.lineTo(0, 1.04); wingShape.closePath();
    var wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.03, bevelSegments: 2 });
    wingGeo.rotateX(Math.PI / 2);

    var canardShape = new THREE.Shape();
    canardShape.moveTo(0, 0); canardShape.lineTo(0.72, 0.34); canardShape.lineTo(0.64, 0.52); canardShape.lineTo(0, 0.42); canardShape.closePath();
    var canardGeo = new THREE.ExtrudeGeometry(canardShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.015, bevelSegments: 1 });
    canardGeo.rotateX(Math.PI / 2);

    [-1, 1].forEach(function (side) {
      var wMesh = new THREE.Mesh(wingGeo, hullMat);
      wMesh.scale.x = side; wMesh.position.set(side * 0.38, -0.02, -0.22); g.add(wMesh);

      var cMesh = new THREE.Mesh(canardGeo, carbonMat);
      cMesh.scale.x = side; cMesh.position.set(side * 0.32, -0.04, -1.65); g.add(cMesh);

      var edge = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.06, 0.14), carbonMat);
      edge.position.set(side * 1.38, 0.0, 0.22); edge.rotation.y = side * -0.42; g.add(edge);
      var trim = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.09, 0.09), goldMat);
      trim.position.set(side * 1.28, 0.01, 0.55); trim.rotation.y = side * -0.24; g.add(trim);

      var fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.68, 0.82), carbonMat);
      fin.position.set(side * 2.28, 0.28, 0.96); fin.rotation.z = side * -0.28; g.add(fin);
      var finTip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.84), goldMat);
      finTip.position.set(side * 2.38, 0.6, 0.96); g.add(finTip);

      var st = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff3b3b : 0x4ade80 }));
      st.position.set(side * 2.4, 0.66, 0.96); g.add(st);
    });

    // Góndolas de propulsión iónica de precisión con doble cono de plasma
    var thrusters = [];
    [-0.72, 0.72].forEach(function (tx) {
      var pod = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.55, 18), carbonMat);
      pod.rotation.x = Math.PI / 2; pod.position.set(tx, -0.04, 0.82); g.add(pod);
      var cowling = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.25, 0.34, 18), titanMat);
      cowling.rotation.x = Math.PI / 2; cowling.position.set(tx, -0.04, 1.54); g.add(cowling);
      var intake = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.025, 8, 20), goldMat);
      intake.position.set(tx, -0.04, 0.04); g.add(intake);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.036, 10, 22), glowMat);
      ring.position.set(tx, -0.04, 1.72); g.add(ring);

      var outerP = new THREE.Mesh(new THREE.ConeGeometry(0.23, 2.0, 14, 1, true), plumeMat.clone());
      outerP.rotation.x = Math.PI / 2; outerP.position.set(tx, -0.04, 2.72);
      if (parkedMode) outerP.scale.set(0.45, 0.25, 0.45);
      g.add(outerP);
      thrusters.push(outerP);

      var innerP = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.25, 12, 1, true), corePlumeMat.clone());
      innerP.rotation.x = Math.PI / 2; innerP.position.set(tx, -0.04, 2.34);
      if (parkedMode) innerP.scale.set(0.45, 0.25, 0.45);
      g.add(innerP);
      thrusters.push(innerP);
    });

    if (parkedMode) {
      g.userData.tren = [];
      [[0, -1.35], [-0.95, 0.92], [0.95, 0.92]].forEach(function (lp) {
        var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.78, 8), titanMat);
        leg.position.set(lp[0], -0.48, lp[1]); g.add(leg);
        var foot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 0.08, 10), goldMat);
        foot.position.set(lp[0], -0.84, lp[1]); g.add(foot);
        g.userData.tren.push(leg, foot);
      });
      var padRing = new THREE.Mesh(
        new THREE.RingGeometry(2.45, 2.68, 44),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
      );
      padRing.rotation.x = -Math.PI / 2; padRing.position.y = -0.86; g.add(padRing); g.userData.anillo = padRing;
    }

    var shipLight = new THREE.PointLight(0x38bdf8, 2.8, 18, 1.5);
    shipLight.position.set(0, 0.55, 0.5);
    g.add(shipLight);

    g.scale.setScalar(s);
    g.userData.thrusters = thrusters;
    return g;
  }

  /* ==================== CONSTRUCTORES DE GALAXIAS SEGÚN MORFOLOGÍA REAL ==================== */
  function createStarfield(count, rMin, rMax, size) {
    var pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
    var rnd = mulberry(42195 + count);
    for (var i = 0; i < count; i++) {
      var r = rMin + rnd() * (rMax - rMin);
      var th = rnd() * Math.PI * 2, ph = Math.acos(2 * rnd() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph);
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      var c = 0.24 + Math.pow(rnd(), 1.8) * 0.52, pick = rnd();
      col[i * 3] = c * (pick < 0.2 ? 1.0 : 0.88);
      col[i * 3 + 1] = c * (pick < 0.2 ? 0.84 : 0.94);
      col[i * 3 + 2] = c * (pick < 0.2 ? 0.68 : 1.0);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({
      size: size || 1.65, map: getDotTex(), vertexColors: true, transparent: true, opacity: 0.48, depthWrite: false, blending: THREE.AdditiveBlending
    }));
  }

  function createGalaxyObject(gal, radiusOverride, densityScale) {
    var R = radiusOverride || gal.radius;
    var k = densityScale || 1.0;
    var grp = new THREE.Group();
    function gRnd() { return (Math.random() + Math.random() + Math.random()) / 1.5 - 1; }
    function makePts(pos, col, sz, op) {
      var geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      return new THREE.Points(geo, new THREE.PointsMaterial({
        size: sz, map: getDotTex(), vertexColors: true, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending
      }));
    }

    var ac = new THREE.Color(gal.armColor || "#8fb4e8");
    var bc = new THREE.Color(gal.bulgeColor || "#ffd9a0");
    var white = new THREE.Color("#fff7e2"), pink = new THREE.Color("#ff85c0"), cyan = new THREE.Color("#5eead4"), tmp = new THREE.Color();

    if (gal.kind === "irregular") {
      var nIr = Math.round(2800 * k);
      var posI = new Float32Array(nIr * 3), colI = new Float32Array(nIr * 3);
      for (var ii = 0; ii < nIr; ii++) {
        posI[ii * 3] = gRnd() * R * 1.15;
        posI[ii * 3 + 1] = gRnd() * R * 0.42;
        posI[ii * 3 + 2] = gRnd() * R * 0.78;
        var pk = Math.random();
        tmp.copy(pk < 0.16 ? pink : (pk < 0.45 ? white : ac));
        var bi = 0.24 + Math.random() * 0.40;
        colI[ii * 3] = tmp.r * bi; colI[ii * 3 + 1] = tmp.g * bi; colI[ii * 3 + 2] = tmp.b * bi;
      }
      grp.add(makePts(posI, colI, R * 0.030, 0.56));
      var gGlow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeGlowTex("rgba(235,190,160,0.58)", "rgba(215,96,138,0.18)"), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.32
      }));
      gGlow.scale.setScalar(R * 1.22);
      grp.add(gGlow);
      return grp;
    }

    if (gal.kind === "dwarf") {
      var nDw = Math.round(1400 * k);
      var posD = new Float32Array(nDw * 3), colD = new Float32Array(nDw * 3);
      for (var di = 0; di < nDw; di++) {
        var rD = Math.abs(gRnd()) * R, thD = Math.random() * Math.PI * 2, phD = Math.acos(2 * Math.random() - 1);
        posD[di * 3] = rD * Math.sin(phD) * Math.cos(thD) * 1.75; // estela de marea alargada
        posD[di * 3 + 1] = rD * Math.cos(phD) * 0.55;
        posD[di * 3 + 2] = rD * Math.sin(phD) * Math.sin(thD) * 0.85;
        tmp.copy(Math.random() < 0.4 ? bc : ac);
        var bd = 0.22 + Math.random() * 0.34;
        colD[di * 3] = tmp.r * bd; colD[di * 3 + 1] = tmp.g * bd; colD[di * 3 + 2] = tmp.b * bd;
      }
      grp.add(makePts(posD, colD, R * 0.038, 0.48));
      return grp;
    }

    // Espiral o Espiral Barrada — contraste profundo sin saturación aditiva blanca
    var barred = gal.kind === "spiral_barred";
    var nB = Math.round(1800 * k), nA = Math.round(4200 * k);
    var bPos = new Float32Array(nB * 3), bCol = new Float32Array(nB * 3);
    for (var i = 0; i < nB; i++) {
      var r = Math.abs(gRnd()) * R * 0.24 + Math.random() * R * 0.05;
      var th = Math.random() * Math.PI * 2, ph = Math.acos(Math.max(-1, Math.min(1, gRnd())));
      bPos[i * 3] = r * Math.sin(ph) * Math.cos(th) * (barred ? 1.48 : 1.0);
      bPos[i * 3 + 1] = r * Math.cos(ph) * 0.45;
      bPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th) * (barred ? 0.78 : 1.0);
      tmp.copy(Math.random() < 0.55 ? bc : white);
      var b = 0.24 + Math.random() * 0.34;
      bCol[i * 3] = tmp.r * b; bCol[i * 3 + 1] = tmp.g * b; bCol[i * 3 + 2] = tmp.b * b;
    }
    grp.add(makePts(bPos, bCol, R * 0.023, 0.48));

    var aPos = new Float32Array(nA * 3), aCol = new Float32Array(nA * 3);
    for (var j = 0; j < nA; j++) {
      var arm = j % 4;
      var t = Math.pow(Math.random(), 0.78);
      var rad = R * 0.14 + t * R * 0.88;
      var ang = arm * (Math.PI * 0.5) + t * (gal.id === "triangulum" ? 1.85 : 2.55) + gRnd() * (gal.id === "triangulum" ? 0.34 : 0.22 - t * 0.06);
      var thick = R * (0.042 - t * 0.022);
      aPos[j * 3] = Math.cos(ang) * rad + gRnd() * R * 0.025;
      aPos[j * 3 + 1] = gRnd() * thick;
      aPos[j * 3 + 2] = Math.sin(ang) * rad + gRnd() * R * 0.025;
      var pk2 = Math.random();
      tmp.copy(pk2 < 0.09 ? pink : (pk2 < 0.22 ? cyan : (pk2 < 0.5 ? white : ac)));
      var br = 0.25 + Math.random() * 0.40;
      aCol[j * 3] = tmp.r * br; aCol[j * 3 + 1] = tmp.g * br; aCol[j * 3 + 2] = tmp.b * br;
    }
    grp.add(makePts(aPos, aCol, R * 0.021, 0.56));

    var glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeGlowTex("rgba(255,228,176,0.68)", "rgba(210,148,46,0.18)"),
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.34
    }));
    glow.scale.setScalar(R * 0.46);
    grp.add(glow);
    return grp;
  }

  /* ==================== ESTADO DEL MOTOR UNIFICADO ==================== */
  var state = {
    open: false,
    prevPaused: false,
    scale: "system",
    pilotMode: true,
    galaxyId: "milkyway",
    systemId: "proxima-centauri",
    planetId: "proxima-centauri-b",
    shipPos: new THREE.Vector3(0, 12, 34),
    shipYaw: 0,
    shipPitch: -0.1,
    shipRoll: 0,
    shipSpeed: 0,
    scrollThrust: 0,
    surfScrollVel: 0,
    autoEnterCooldown: 0,
    travel: null,
    orbAz: 0.9,
    orbPol: 1.08,
    orbDist: 44,
    orbTarget: new THREE.Vector3(),
    surfPos: new THREE.Vector3(0, 0, 22),
    surfYaw: 0.0,
    surfPitch: 0.04,
    surfFlightMode: false,
    surfNoise: null,
    cutawayMode: false,
    selectedLayerIdx: 0,
    entrySeq: null,
    warpActive: false,
    nearbyAction: null,
    listeners: []
  };

  var renderer = null, camera = null, scene = null;
  var composer = null, bloomPass = null, pmremGen = null, pmremCielo = null, envTexSpace = null, envTexUtopia = null;
  var worldRoot = null, spaceShip = null, shipDocked = null;
  var vuelo = null; // llegada pilotada (vuelo_planeta.js) en los planetas que la tienen
  var animData = {
    starShaders: [],
    planetShaders: [],
    cutawayShaders: [],
    pivots: [],
    clouds: [],
    accretion: null,
    waterMat: null,
    cloudSeaMat: null,
    skyMat: null,
    skySunLights: [],
    skyDualOrbit: false,
    skyBaseSun1: null,
    skyBaseSun2: null,
    stormLight: null,
    lightningBolts: [],
    lightningTimer: 0,
    spaceWind: null,
    spaceBeacons: [],
    labels: [],
    pickables: [],
    planetMeshes: {},
    planetEntries: {}
  };
  var keys = {}, dragging = false, lx = 0, ly = 0, moved = 0;
  var rafId = 0, lastNow = performance.now(), elapsed = 0;

  /* ==================== INTERFAZ UNIFICADA AEROESPACIAL ==================== */
  var dom = {};

  function injectStyles() {
    if (document.getElementById("uni-styles")) return;
    var st = document.createElement("style");
    st.id = "uni-styles";
    st.textContent = [
      "#uni-root{position:fixed;inset:0;z-index:9400;display:none;flex-direction:column;align-items:center;justify-content:center;background:#000103;color:#eef4ff;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;user-select:none;}",
      "#uni-root.show{display:flex;}",
      ".uni-top{position:absolute;top:12px;left:12px;right:12px;display:flex;align-items:center;justify-content:space-between;gap:8px;z-index:22;pointer-events:none;}",
      ".uni-top > *{pointer-events:auto;}",
      ".uni-burger{border:1px solid rgba(244,196,84,0.55);background:rgba(6,11,24,0.84);backdrop-filter:blur(12px);color:#f8fafc;font-size:13px;font-weight:800;padding:8px 13px;border-radius:12px;cursor:pointer;display:inline-flex;align-items:center;gap:7px;box-shadow:0 8px 24px rgba(0,0,0,0.55);transition:all .15s;}",
      ".uni-burger:hover{background:rgba(20,32,58,0.94);border-color:#5eead4;}",
      ".uni-top-right{display:flex;align-items:center;gap:6px;}",
      ".uni-btn{border:1px solid rgba(148,197,255,0.28);background:rgba(6,11,24,0.78);backdrop-filter:blur(10px);color:#e6f0ff;font-size:12px;font-weight:700;padding:7px 10px;border-radius:10px;cursor:pointer;white-space:nowrap;transition:all .15s;display:inline-flex;align-items:center;gap:5px;}",
      ".uni-btn:hover{background:rgba(56,189,248,0.22);border-color:#5eead4;color:#fff;}",
      ".uni-btn.earth{border-color:rgba(94,234,212,0.5);background:rgba(14,165,233,0.22);color:#ccfbf1;}",
      ".uni-btn.gold{border:none;background:linear-gradient(135deg,#f4c454,#e59a24);color:#141820;font-weight:800;}",
      ".uni-btn.gold:hover{filter:brightness(1.08);}",
      ".uni-btn.active{background:linear-gradient(135deg,#0ea5e9,#6366f1);border-color:#93c5fd;color:#fff;}",
      ".uni-scales{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:8px 10px;border-bottom:1px solid rgba(148,197,255,0.14);}",
      ".uni-scales .uni-btn{justify-content:center;padding:6px 8px;font-size:11.5px;}",
      ".uni-scales .uni-btn.active{background:linear-gradient(135deg,#f4c454,#e59a24);color:#141820;border:none;}",
      ".uni-menu-quick{display:grid;grid-template-columns:1fr 1fr;gap:5px;padding:7px 10px;border-bottom:1px solid rgba(148,197,255,0.14);}",
      "#uni-story-slot{padding:6px 10px;border-bottom:1px solid rgba(148,197,255,0.14);display:flex;align-items:center;gap:6px;flex-wrap:wrap;}",
      ".uni-main{position:relative;flex:1;min-height:0;overflow:hidden;background:#000103;}",
      "#uni-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;filter:brightness(0.80) contrast(1.06);}",
      "#uni-labels{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:5;}",
      ".uni-tag{position:absolute;transform:translate(-50%,-125%);font-family:ui-monospace,Consolas,monospace;font-size:10px;font-weight:700;letter-spacing:.05em;color:#f8fafc;background:rgba(5,10,22,0.62);border:1px solid rgba(148,197,255,0.28);border-radius:7px;padding:2px 7px;white-space:nowrap;text-shadow:0 1px 4px #000;pointer-events:auto;cursor:pointer;transition:border-color .15s,background .15s;}",
      ".uni-tag:hover{border-color:#f4c454;background:rgba(20,30,52,0.92);}",
      ".uni-tag.hz{border-color:rgba(94,234,212,0.6);color:#ccfbf1;}",
      ".uni-tag.gold{border-color:rgba(244,196,84,0.7);color:#fde68a;}",
      ".uni-tag small{display:block;font-size:8.5px;color:#93c5fd;font-weight:500;}",
      ".uni-drawer{position:absolute;top:56px;bottom:16px;width:316px;max-width:calc(100vw - 24px);background:rgba(7,12,24,0.92);backdrop-filter:blur(16px);border:1px solid rgba(148,197,255,0.26);border-radius:16px;z-index:21;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 18px 46px rgba(0,0,0,0.72);transition:transform .22s ease,opacity .22s ease;}",
      ".uni-drawer.left{left:12px;}",
      ".uni-drawer.right{right:12px;}",
      ".uni-drawer.closed.left{transform:translateX(-345px);opacity:0;pointer-events:none;}",
      ".uni-drawer.closed.right{transform:translateX(345px);opacity:0;pointer-events:none;}",
      ".uni-dhead{padding:11px 13px;border-bottom:1px solid rgba(148,197,255,0.16);display:flex;align-items:center;justify-content:space-between;gap:8px;}",
      ".uni-dhead h3{margin:0;font-size:13.5px;font-weight:800;color:#f4c454;letter-spacing:.03em;text-transform:uppercase;}",
      ".uni-dtools{padding:9px 11px;border-bottom:1px solid rgba(148,197,255,0.14);display:grid;gap:7px;}",
      ".uni-dtools input,.uni-dtools select{width:100%;background:rgba(255,255,255,0.06);border:1px solid rgba(148,197,255,0.24);color:#eef4ff;border-radius:9px;padding:7px 9px;font-size:12.5px;font-family:inherit;}",
      ".uni-dtools select option{background:#0a1122;color:#eef4ff;}",
      ".uni-dlist{flex:1;overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:6px;scrollbar-width:thin;}",
      ".uni-sys-card{border:1px solid rgba(148,197,255,0.18);background:rgba(255,255,255,0.035);border-radius:11px;padding:8px 10px;transition:all .15s;}",
      ".uni-sys-card.active{border-color:#f4c454;background:rgba(244,196,84,0.09);}",
      ".uni-sys-top{display:flex;justify-content:space-between;align-items:center;gap:6px;cursor:pointer;}",
      ".uni-sys-top b{font-size:13px;color:#fff;}",
      ".uni-sys-top span{font-family:ui-monospace,Consolas,monospace;font-size:10.5px;color:#f4c454;}",
      ".uni-sys-sub{font-size:11px;color:#94a3b8;margin-top:2px;}",
      ".uni-sys-planets{display:flex;flex-wrap:wrap;gap:4px;margin-top:7px;}",
      ".uni-pchip{border:1px solid rgba(148,197,255,0.25);background:rgba(14,165,233,0.1);color:#dbeafe;font-size:10.5px;font-weight:700;padding:3px 7px;border-radius:999px;cursor:pointer;}",
      ".uni-pchip.hz{border-color:rgba(94,234,212,0.55);background:rgba(16,185,129,0.16);color:#a7f3d0;}",
      ".uni-pchip.active{background:#f4c454;color:#141820;border-color:#f4c454;}",
      ".uni-dbody{flex:1;overflow-y:auto;padding:12px 13px;font-size:12.5px;line-height:1.5;color:#cbd5e1;scrollbar-width:thin;}",
      ".uni-dbody h2{margin:0 0 3px;font-size:19px;color:#fff;}",
      ".uni-kicker{font-family:ui-monospace,Consolas,monospace;font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:#5eead4;margin-bottom:3px;}",
      ".uni-badges{display:flex;flex-wrap:wrap;gap:5px;margin:8px 0 10px;}",
      ".uni-badge{font-size:10px;font-weight:800;padding:2px 8px;border-radius:999px;border:1px solid rgba(148,197,255,0.3);color:#bae6fd;}",
      ".uni-badge.hz{background:rgba(16,185,129,0.2);border-color:#5eead4;color:#5eead4;}",
      ".uni-badge.warn{background:rgba(244,196,84,0.16);border-color:#f4c454;color:#fde68a;}",
      ".uni-specs{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:10px 0;}",
      ".uni-spec{background:rgba(255,255,255,0.04);border:1px solid rgba(148,197,255,0.16);border-radius:9px;padding:7px 9px;}",
      ".uni-spec small{display:block;font-size:9.5px;text-transform:uppercase;color:#94a3b8;}",
      ".uni-spec b{font-family:ui-monospace,Consolas,monospace;font-size:13px;color:#fff;}",
      ".uni-actions{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:10px 0;}",
      ".uni-cutaway{display:flex;gap:10px;align-items:center;margin:10px 0;background:rgba(255,255,255,0.03);padding:9px;border-radius:11px;border:1px solid rgba(148,197,255,0.14);}",
      ".uni-layers{display:grid;gap:6px;margin:9px 0;}",
      ".uni-layer-card{padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.038);border:1px solid rgba(148,197,255,0.18);cursor:pointer;transition:all .15s;}",
      ".uni-layer-card:hover,.uni-layer-card.active{border-color:#f4c454;background:rgba(244,196,84,0.11);}",
      ".uni-layer-top{display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:11.5px;font-weight:800;color:#f8fafc;}",
      ".uni-layer-dot{width:9px;height:9px;border-radius:50%;display:inline-block;margin-right:6px;box-shadow:0 0 8px currentColor;}",
      ".uni-layer-meta{font-family:ui-monospace,Consolas,monospace;font-size:10px;color:#5eead4;margin-top:2px;}",
      ".uni-layer-desc{font-size:11px;color:#cbd5e1;margin-top:4px;line-height:1.4;}",
      ".uni-cockpit{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);z-index:15;display:flex;align-items:center;gap:10px;padding:6px 14px;border-radius:999px;background:rgba(6,11,24,0.68);backdrop-filter:blur(10px);border:1px solid rgba(148,197,255,0.24);max-width:94vw;pointer-events:auto;}",
      ".uni-tel{display:flex;align-items:center;gap:10px;font-family:ui-monospace,Consolas,monospace;font-size:11px;color:#bae6fd;}",
      ".uni-tel b{color:#5eead4;}",
      ".uni-tel .gold{color:#f4c454;}",
      "#uni-momentary{position:absolute;left:50%;bottom:54px;transform:translateX(-50%) translateY(8px);z-index:20;max-width:min(480px,90vw);padding:10px 18px;border-radius:14px;background:rgba(7,13,26,0.90);backdrop-filter:blur(12px);border:1px solid rgba(244,196,84,0.45);box-shadow:0 12px 32px rgba(0,0,0,0.65);text-align:center;opacity:0;pointer-events:none;transition:opacity .35s ease,transform .35s ease;}",
      "#uni-momentary.show{opacity:1;transform:translateX(-50%) translateY(0);}",
      "#uni-momentary b{display:block;font-size:13.5px;color:#f4c454;margin-bottom:2px;}",
      "#uni-momentary span{font-size:12px;color:#dbeafe;}",
      "#uni-prox{position:absolute;left:50%;bottom:54px;transform:translateX(-50%);z-index:16;display:none;align-items:center;gap:8px;padding:6px 12px;border-radius:11px;background:rgba(6,16,32,0.88);border:1px solid #5eead4;font-size:12px;font-weight:700;color:#ecfeff;}",
      "#uni-prox.show{display:flex;}",
      "#uni-prox kbd{background:#5eead4;color:#04201a;padding:2px 7px;border-radius:6px;font-weight:900;}",
      "#uni-reticle{position:absolute;left:50%;top:50%;width:42px;height:42px;transform:translate(-50%,-50%);border:1.5px solid rgba(94,234,212,0.55);border-radius:50%;pointer-events:none;z-index:6;display:none;}",
      "#uni-reticle.show{display:block;}",
      ".uni-volando #uni-reticle,.uni-volando #pg-hud,.uni-volando #pg-banner{display:none!important;}", // la nave tiene su propio panel
      "#uni-reticle::before,#uni-reticle::after{content:'';position:absolute;background:rgba(94,234,212,0.75);}",
      "#uni-reticle::before{left:50%;top:-7px;width:2px;height:10px;transform:translateX(-50%);}",
      "#uni-reticle::after{top:50%;left:-7px;height:2px;width:10px;transform:translateY(-50%);}",
      "#uni-warp{position:absolute;inset:0;z-index:25;display:none;pointer-events:none;background:#020512;}",
      "#uni-warp.show{display:block;}",
      "#uni-warp-txt{position:absolute;left:50%;top:46%;transform:translate(-50%,-50%);z-index:26;text-align:center;display:none;pointer-events:none;}",
      "#uni-warp-txt.show{display:block;}",
      "#uni-warp-txt h2{margin:0;font-size:30px;letter-spacing:.12em;color:#f4c454;text-shadow:0 4px 26px rgba(14,165,233,0.9);}",
      "#uni-warp-txt p{margin:6px 0 0;font-size:14px;color:#e0f2fe;}",
      "#uni-entry-fx{position:absolute;inset:0;z-index:19;pointer-events:none;display:none;}",
      "#uni-entry-fx.show{display:block;}",
      "#uni-entry-plasma{position:absolute;inset:0;opacity:0;background:radial-gradient(circle at 50% 50%,transparent 34%,rgba(251,146,60,0.42) 72%,rgba(234,88,12,0.88) 100%);transition:opacity .08s linear;}",
      "#uni-entry-plasma.vacuum{background:radial-gradient(circle at 50% 50%,transparent 42%,rgba(56,189,248,0.28) 78%,rgba(14,165,233,0.68) 100%);}",
      "#uni-entry-mist{position:absolute;inset:0;opacity:0;background:#b7d8f5;transition:opacity .08s linear;}",
      "#uni-vr-hud{position:absolute;top:64px;left:50%;transform:translateX(-50%);padding:7px 16px;border-radius:12px;background:rgba(4,9,20,0.78);backdrop-filter:blur(10px);border:1px solid rgba(94,234,212,0.48);font-family:ui-monospace,Consolas,monospace;font-size:11.5px;color:#e0f2fe;letter-spacing:.06em;text-align:center;box-shadow:0 8px 26px rgba(0,0,0,0.55);}",
      "#uni-vr-hud b{color:#f4c454;}",
      ".uni-credit{position:absolute;right:10px;bottom:6px;font:11px system-ui,sans-serif;color:rgba(255,255,255,.6);z-index:5;}",
      ".uni-credit a{color:inherit;}",
      "@media (max-width:900px){.uni-drawer{width:270px;bottom:112px;}.uni-hint{display:none;}}"
    ].join("\n");
    document.head.appendChild(st);
  }

  function buildDOM() {
    var root = document.createElement("div");
    root.id = "uni-root";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "Universo 3D Unificado — Nave Horizonte-I");
    root.innerHTML = [
      '<div class="uni-main">',
      '  <canvas id="uni-canvas"></canvas>',
      '  <div id="uni-labels"></div>',
      '  <div id="uni-reticle" class="show"></div>',
      '  <div class="uni-credit">Texturas: <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener">Solar System Scope</a>, CC BY 4.0</div>',
      '  <div class="uni-top">',
      '    <button type="button" class="uni-burger" id="uni-tgl-cat">☰ Mundos</button>',
      '    <div class="uni-top-right">',
      '      <button type="button" class="uni-btn" id="uni-btn-reframe" title="Encuadre, FOV y Relación de Aspecto [B]">🎬 Libre</button>',
      '      <button type="button" class="uni-btn" id="uni-btn-flight" title="Alternar vuelo libre / a pie [V]" style="display:none;">🚀 Volar</button>',
      '      <button type="button" class="uni-btn" id="uni-tgl-det" title="Ficha del mundo">ⓘ</button>',
      '      <button type="button" class="uni-btn earth" id="uni-back-earth" title="Volver a la Tierra">🌍 Tierra</button>',
      '    </div>',
      '  </div>',
      '  <aside class="uni-drawer left closed" id="uni-cat-drawer">',
      '    <div class="uni-dhead"><h3>☰ Mundos y Destinos</h3><button type="button" class="uni-btn" id="uni-cat-close" style="padding:3px 8px;">✕</button></div>',
      '    <div class="uni-scales" role="tablist">',
      '      <button type="button" class="uni-btn" data-scale="localgroup">🌀 6 Galaxias</button>',
      '      <button type="button" class="uni-btn" data-scale="galaxy">🌌 Galaxia 3D</button>',
      '      <button type="button" class="uni-btn active" data-scale="system">☀️ Sistema</button>',
      '      <button type="button" class="uni-btn" data-scale="surface">🥾 Superficie</button>',
      '    </div>',
      '    <div class="uni-menu-quick">',
      '      <button type="button" class="uni-btn gold" id="uni-go-bh" style="justify-content:center;">🕳️ Sagitario A*</button>',
      '      <button type="button" class="uni-btn active" id="uni-pilot-tgl" style="justify-content:center;">🕹️ Piloto</button>',
      '      <button type="button" class="uni-btn" id="uni-btn-warp" style="justify-content:center;">⚡ Salto [H]</button>',
      '      <button type="button" class="uni-btn" id="uni-btn-land" style="justify-content:center;">🥾 Aterrizar</button>',
      '    </div>',
      '    <div id="uni-story-slot"></div>',
      '    <div class="uni-dtools">',
      '      <select id="uni-gal-sel"></select>',
      '      <input id="uni-search" type="search" placeholder="Buscar mundo, sol o galaxia…" autocomplete="off" />',
      '      <select id="uni-filter"><option value="all">Todos los destinos</option><option value="hz">Zona Habitable</option><option value="multi">2 o 3 Soles</option><option value="conf">Confirmados NASA</option></select>',
      '    </div>',
      '    <div class="uni-dlist" id="uni-cat-list"></div>',
      '  </aside>',
      '  <aside class="uni-drawer right closed" id="uni-det-drawer">',
      '    <div class="uni-dhead"><h3 id="uni-det-head">📊 Ficha</h3><button type="button" class="uni-btn" id="uni-det-close" style="padding:3px 8px;">✕</button></div>',
      '    <div class="uni-dbody" id="uni-det-body"></div>',
      '  </aside>',
      '  <div id="uni-momentary"><b id="uni-mom-title"></b><span id="uni-mom-sub"></span></div>',
      '  <div id="uni-prox"><kbd>E</kbd><span id="uni-prox-txt">Objetivo cercano</span><button type="button" class="uni-btn gold" id="uni-prox-btn" style="padding:3px 9px;">Ir</button></div>',
      '  <div class="uni-cockpit">',
      '    <div class="uni-tel">',
      '      <span><b class="gold">HORIZONTE-I</b></span>',
      '      <span><b id="uni-tel-spd">Órbita</b></span>',
      '      <span><b id="uni-tel-loc">Sistema Solar</b></span>',
      '    </div>',
      '  </div>',
      '  <div id="uni-entry-fx"><div id="uni-entry-plasma"></div><div id="uni-entry-mist"></div><div id="uni-vr-hud">ENTRADA ATMOSFÉRICA</div></div>',
      '  <canvas id="uni-warp"></canvas>',
      '  <div id="uni-warp-txt"><h2 id="uni-warp-title">SALTO HIPERESPACIAL</h2><p id="uni-warp-sub">Calculando ruta…</p></div>',
      '</div>'
    ].join("");
    document.body.appendChild(root);

    dom.root = root;
    dom.canvas = document.getElementById("uni-canvas");
    dom.labels = document.getElementById("uni-labels");
    dom.reticle = document.getElementById("uni-reticle");
    dom.catDrawer = document.getElementById("uni-cat-drawer");
    dom.detDrawer = document.getElementById("uni-det-drawer");
    dom.galSel = document.getElementById("uni-gal-sel");
    dom.search = document.getElementById("uni-search");
    dom.filter = document.getElementById("uni-filter");
    dom.catList = document.getElementById("uni-cat-list");
    dom.detBody = document.getElementById("uni-det-body");
    dom.prox = document.getElementById("uni-prox");
    dom.proxTxt = document.getElementById("uni-prox-txt");
    dom.proxBtn = document.getElementById("uni-prox-btn");
    dom.telSpd = document.getElementById("uni-tel-spd");
    dom.telLoc = document.getElementById("uni-tel-loc");
    dom.pilotTgl = document.getElementById("uni-pilot-tgl");
    dom.btnReframe = document.getElementById("uni-btn-reframe");
    dom.btnFlight = document.getElementById("uni-btn-flight");
    dom.btnCutaway = null;
    dom.btnLand = document.getElementById("uni-btn-land");
    dom.warpCanvas = document.getElementById("uni-warp");
    dom.warpTxt = document.getElementById("uni-warp-txt");
    dom.warpTitle = document.getElementById("uni-warp-title");
    dom.warpSub = document.getElementById("uni-warp-sub");
    dom.storySlot = document.getElementById("uni-story-slot");
    dom.momentary = document.getElementById("uni-momentary");
    dom.momTitle = document.getElementById("uni-mom-title");
    dom.momSub = document.getElementById("uni-mom-sub");
    dom.entryFx = document.getElementById("uni-entry-fx");
    dom.entryPlasma = document.getElementById("uni-entry-plasma");
    dom.entryMist = document.getElementById("uni-entry-mist");
    dom.vrHud = document.getElementById("uni-vr-hud");

    dom.galSel.innerHTML = DATA.GALAXIES.map(function (g) {
      return '<option value="' + g.id + '">🌀 ' + g.name + ' (' + g.distLabel + ')</option>';
    }).join("");

    document.getElementById("uni-back-earth").addEventListener("click", closeUniverse);
    document.getElementById("uni-tgl-cat").addEventListener("click", function () { dom.catDrawer.classList.toggle("closed"); });
    document.getElementById("uni-cat-close").addEventListener("click", function () { dom.catDrawer.classList.add("closed"); });
    document.getElementById("uni-tgl-det").addEventListener("click", function () { dom.detDrawer.classList.toggle("closed"); });
    document.getElementById("uni-det-close").addEventListener("click", function () { dom.detDrawer.classList.add("closed"); });
    document.getElementById("uni-go-bh").addEventListener("click", function () {
      dom.catDrawer.classList.add("closed");
      warpJump({ systemId: "sgr-a-star", scale: "system" });
    });

    root.querySelectorAll("[data-scale]").forEach(function (b) {
      b.addEventListener("click", function () {
        var sc = b.getAttribute("data-scale");
        if (sc === "surface") {
          var p = getSelectedPlanet();
          setScale(p ? "surface" : "system");
        } else {
          setScale(sc);
        }
      });
    });

    dom.galSel.addEventListener("change", function () {
      var gid = dom.galSel.value;
      if (gid !== state.galaxyId) warpJump({ galaxyId: gid, scale: "galaxy" });
      renderCatalog();
    });
    dom.search.addEventListener("input", renderCatalog);
    dom.filter.addEventListener("change", renderCatalog);
    dom.pilotTgl.addEventListener("click", function () { setPilotMode(!state.pilotMode); });
    if (dom.btnReframe) dom.btnReframe.addEventListener("click", function () {
      if (window.GameReframe && typeof window.GameReframe.cycle === "function") window.GameReframe.cycle();
    });
    if (dom.btnFlight) dom.btnFlight.addEventListener("click", function () {
      if (state.scale === "surface") toggleSurfFlightMode();
    });

    document.getElementById("uni-btn-warp").addEventListener("click", function () {
      if (state.scale === "localgroup") {
        warpJump({ galaxyId: state.galaxyId, scale: "galaxy" });
      } else if (state.scale === "galaxy") {
        warpJump({ systemId: state.systemId, scale: "system" });
      } else {
        var list = DATA.systemsInGalaxy(state.galaxyId);
        var idx = list.findIndex(function (s) { return s.id === state.systemId; });
        var next = list[(idx + 1) % list.length];
        if (next) warpJump({ systemId: next.id, scale: "system" });
      }
    });
    dom.btnLand.addEventListener("click", function () {
      dom.catDrawer.classList.add("closed");
      if (state.scale === "surface") startAtmosphericTakeoff();
      else if (getSelectedPlanet()) startAtmosphericEntry(getSelectedPlanet());
    });
    dom.proxBtn.addEventListener("click", executeNearbyAction);

    bindInput();
  }

  function showMomentary(title, sub, ms) {
    if (!dom.momentary) return;
    if (dom.momTitle) dom.momTitle.textContent = title || "";
    if (dom.momSub) dom.momSub.textContent = sub || "";
    dom.momentary.classList.add("show");
    clearTimeout(showMomentary._t);
    showMomentary._t = setTimeout(function () {
      if (dom.momentary) dom.momentary.classList.remove("show");
    }, ms || 3600);
  }

  function getSelectedGalaxy() { return DATA.findGalaxy(state.galaxyId); }
  function getSelectedSystem() { return DATA.findSystem(state.systemId) || DATA.SYSTEMS[0]; }
  function getSelectedPlanet() {
    var sys = getSelectedSystem();
    if (!sys || !sys.planets.length) return null;
    var todos = sys.planets.concat(sys.satelites || []);
    for (var i = 0; i < todos.length; i++) {
      if (todos[i].id === state.planetId) return todos[i];
    }
    return sys.planets[0];
  }

  /* ==================== CATÁLOGO Y TELEMETRÍA ==================== */
  function renderCatalog() {
    if (!dom.catList) return;
    dom.galSel.value = state.galaxyId;
    var q = DATA.norm(dom.search.value);
    var flt = dom.filter.value;
    var sysList = q ? DATA.SYSTEMS : DATA.systemsInGalaxy(state.galaxyId);

    var filtered = sysList.filter(function (s) {
      if (flt === "conf" && !s.confirmed) return false;
      if (flt === "hz" && s.habitableCount === 0) return false;
      if (flt === "multi" && !(s.stars && s.stars.length > 1)) return false;
      if (q) {
        var hitSys = DATA.norm(s.name).indexOf(q) >= 0 || DATA.norm(s.star).indexOf(q) >= 0 || DATA.norm(s.sector).indexOf(q) >= 0;
        var hitP = s.planets.concat(s.satelites || []).some(function (p) { return DATA.norm(p.name).indexOf(q) >= 0; });
        return hitSys || hitP;
      }
      return true;
    });

    var html = "";
    filtered.forEach(function (s) {
      var isAct = s.id === state.systemId;
      var sCount = s.stars ? s.stars.length : 1;
      var starIcon = sCount === 3 ? "✦✦✦ " : (sCount === 2 ? "✦✦ " : "☀️ ");
      var pHtml = s.planets.concat(s.satelites || []).map(function (p) {
        var actP = p.id === state.planetId ? " active" : "";
        var hzC = p.habitable ? " hz" : "";
        return '<button type="button" class="uni-pchip' + hzC + actP + '" data-jump-planet="' + p.id + '">' + p.name + '</button>';
      }).join("");
      if (!pHtml) {
        pHtml = '<span style="font-size:10.5px;color:#94a3b8;">0 planetas confirmados · Disco de escombros</span>';
      }
      html += [
        '<div class="uni-sys-card' + (isAct ? ' active' : '') + '">',
        '  <div class="uni-sys-top" data-jump-sys="' + s.id + '">',
        '    <b>' + starIcon + s.name + '</b>',
        '    <span>' + fmtDist(s.dist) + '</span>',
        '  </div>',
        '  <div class="uni-sys-sub">' + s.spectral + ' · ' + s.sector + '</div>',
        '  <div class="uni-sys-planets">' + pHtml + '</div>',
        '</div>'
      ].join("");
    });

    if (!html) html = '<p style="font-size:12px;color:#94a3b8;padding:12px;">Sin resultados para ese filtro.</p>';
    dom.catList.innerHTML = html;

    dom.catList.querySelectorAll("[data-jump-sys]").forEach(function (el) {
      el.addEventListener("click", function () {
        dom.catDrawer.classList.add("closed");
        warpJump({ systemId: el.getAttribute("data-jump-sys"), scale: "system" });
      });
    });
    dom.catList.querySelectorAll("[data-jump-planet]").forEach(function (el) {
      el.addEventListener("click", function (ev) {
        ev.stopPropagation();
        dom.catDrawer.classList.add("closed");
        var p = DATA.findPlanet(el.getAttribute("data-jump-planet"));
        if (!p) return;
        if (p.systemId !== state.systemId || state.scale !== "system") {
          warpJump({ systemId: p.systemId, planetId: p.id, scale: "system" });
        } else {
          state.planetId = p.id;
          if (!flyToPlanetInSystem(p)) focusOnPlanet(p);
          renderDetail();
          renderCatalog();
          notifyState();
          showMomentary(p.name, "Acércate con scroll o W para aterrizar automáticamente");
        }
      });
    });
  }

  function renderCutawaySVG(p) {
    var dens = p.density || 1.0;
    var core = Math.min(0.5, Math.max(0.14, 0.30 + (dens - 1) * 0.25));
    var water = p.name === "K2-18 b" ? 0.30 : (p.habitable ? 0.06 : 0);
    var mantle = Math.max(0.2, 1 - core - water - 0.03);
    var R = 42, cx = 48, cy = 48;
    var rC = R * Math.cbrt(core), rM = R * Math.cbrt(core + mantle), rW = R * Math.cbrt(core + mantle + water);
    return [
      '<svg viewBox="0 0 96 96" width="84" height="84" style="flex:none">',
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="#7c6348"/>',
      (water > 0 ? '<circle cx="' + cx + '" cy="' + cy + '" r="' + rW.toFixed(1) + '" fill="#2575c0"/>' : ''),
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + rM.toFixed(1) + '" fill="#a84a28"/>',
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + rC.toFixed(1) + '" fill="#f0c860"/>',
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + (rC * 0.45).toFixed(1) + '" fill="#fff6d0"/>',
      '</svg>'
    ].join("");
  }

  function renderDetail() {
    if (!dom.detBody) return;
    var gal = getSelectedGalaxy();
    var sys = getSelectedSystem();
    var p = getSelectedPlanet();
    var sunCount = sys.stars ? sys.stars.length : 1;

    if (state.scale === "localgroup") {
      dom.detBody.innerHTML = [
        '<div class="uni-kicker">Grupo Local · ' + gal.type + '</div>',
        '<h2>' + gal.name + '</h2>',
        '<div class="uni-badges">',
        '  <span class="uni-badge ' + (gal.hasConfirmed ? 'hz' : 'warn') + '">' + (gal.hasConfirmed ? 'Confirmados NASA' : 'Frontera Exploratoria') + '</span>',
        '  <span class="uni-badge">' + gal.distLabel + '</span>',
        '</div>',
        '<p>' + gal.desc + '</p>',
        '<div class="uni-specs">',
        '  <div class="uni-spec"><small>Diámetro</small><b>' + gal.diameterLy.toLocaleString("es-ES") + ' al</b></div>',
        '  <div class="uni-spec"><small>Estrellas</small><b>' + gal.starsText + '</b></div>',
        '  <div class="uni-spec" style="grid-column:1/-1"><small>Núcleo / Objeto clave</small><b>' + gal.blackHole + '</b></div>',
        '</div>',
        '<div class="uni-actions"><button type="button" class="uni-btn gold" id="det-enter-gal" style="grid-column:1/-1;justify-content:center;">⚡ Saltar dentro de ' + gal.shortName + '</button></div>'
      ].join("");
      var b = document.getElementById("det-enter-gal");
      if (b) b.addEventListener("click", function () { warpJump({ galaxyId: gal.id, scale: "galaxy" }); });
      return;
    }

    if (state.scale === "galaxy") {
      dom.detBody.innerHTML = [
        '<div class="uni-kicker">' + gal.name + ' · ' + sys.sector + '</div>',
        '<h2>' + sys.name + '</h2>',
        '<div class="uni-badges">',
        '  <span class="uni-badge ' + (sys.confirmed ? 'hz' : 'warn') + '">' + (sys.confirmed ? 'Sistema Real NASA' : 'Frontera Exploratoria') + '</span>',
        '  <span class="uni-badge">' + sunCount + (sunCount === 1 ? ' Sol' : ' Soles') + ' · ' + sys.spectral + '</span>',
        '</div>',
        '<p>' + sys.desc + '</p>',
        '<div class="uni-specs">',
        '  <div class="uni-spec"><small>Distancia</small><b>' + fmtDist(sys.dist) + '</b></div>',
        '  <div class="uni-spec"><small>Planetas</small><b>' + sys.planets.length + ' (' + sys.habitableCount + ' ZH)</b></div>',
        '</div>',
        '<div class="uni-actions"><button type="button" class="uni-btn gold" id="det-enter-sys" style="grid-column:1/-1;justify-content:center;">⚡ Entrar en ' + sys.name + '</button></div>'
      ].join("");
      var bs = document.getElementById("det-enter-sys");
      if (bs) bs.addEventListener("click", function () { warpJump({ systemId: sys.id, scale: "system" }); });
      return;
    }

    if (!p) {
      dom.detBody.innerHTML = [
        '<div class="uni-kicker">' + gal.name + ' · ' + sys.sector + '</div>',
        '<h2>' + sys.name + '</h2>',
        '<div class="uni-badges"><span class="uni-badge warn">0 Planetas Confirmados</span><span class="uni-badge">' + sunCount + ' Soles · ' + sys.spectral + '</span></div>',
        '<p>' + sys.desc + '</p>',
        '<div class="uni-specs">',
        '  <div class="uni-spec"><small>Estrella 1</small><b>' + (sys.stars[0] ? sys.stars[0].name : sys.star) + '</b></div>',
        (sys.stars[1] ? '<div class="uni-spec"><small>Estrella 2</small><b>' + sys.stars[1].name + '</b></div>' : ''),
        '  <div class="uni-spec"><small>Distancia</small><b>' + fmtDist(sys.dist) + '</b></div>',
        '  <div class="uni-spec"><small>Objeto Real</small><b>Disco de escombros</b></div>',
        '</div>',
        '<div class="uni-actions"><button type="button" class="uni-btn" id="det-back-gal" style="grid-column:1/-1;justify-content:center;">🌌 Subir a Mapa Galáctico</button></div>'
      ].join("");
      var bg = document.getElementById("det-back-gal");
      if (bg) bg.addEventListener("click", function () { setScale("galaxy"); });
      return;
    }

    var statusLabel = p.status === "frontier" ? "Frontera Exploratoria" : (p.status === "cand" ? "Candidato en disputa" : "Confirmado NASA");
    var envText = p.planetClass === "water_cloud_giant" ? "Nubes H₂O y Ciclones" : (p.gasGiant ? "Sin suelo sólido · Nubes" : (p.noAtm ? "Vacío espacial (sin aire)" : (p.name === "K2-18 b" ? "Océano global · H₂" : "Atmósfera planetaria")));
    var skyNote = sunCount > 1
      ? ("Desde " + p.name + " contemplarás <b>" + sunCount + " soles</b> (" + sys.stars.map(function (st) { return st.name; }).join(" y ") + ") iluminando el horizonte" + (p.hasRings ? " junto con el gran arco de sus anillos." : "."))
      : ("Estrella en el cielo: <b>" + (sys.stars[0] ? sys.stars[0].spectral : sys.spectral) + "</b>" + (p.tidallyLocked ? " · Rotación síncrona (crepúsculo eterno en el terminador)." : ".") + (p.hasRings ? " Sus anillos cruzan el cielo." : ""));

    var layersHtml = "";
    if (p.layers && p.layers.length) {
      layersHtml = '<div style="margin-top:10px;"><div class="uni-kicker">🔬 Estructura Interna 3D (4 Capas)</div><div class="uni-layers">' +
        p.layers.map(function (ly, li) {
          var isSel = state.selectedLayerIdx === li;
          return [
            '<div class="uni-layer-card' + (isSel ? ' active' : '') + '" data-layer-idx="' + li + '">',
            '  <div class="uni-layer-top"><span><i class="uni-layer-dot" style="background:' + ly.colorHex + ';color:' + ly.glowHex + '"></i>' + (li + 1) + '. ' + ly.name + '</span></div>',
            '  <div class="uni-layer-meta">' + ly.depthLabel + ' · ' + ly.tempK + ' K · ' + ly.pressure + '</div>',
            (isSel ? '<div class="uni-layer-desc">' + ly.desc + '</div>' : ''),
            '</div>'
          ].join("");
        }).join("") + '</div></div>';
    }

    dom.detBody.innerHTML = [
      '<div class="uni-kicker">' + gal.name + ' · ' + sys.name + '</div>',
      '<h2>' + p.name + '</h2>',
      '<div class="uni-badges">',
      '  <span class="uni-badge ' + (p.habitable ? 'hz' : '') + '">' + (p.classLabel || (p.habitable ? 'Zona Habitable' : 'Mundo Planetario')) + '</span>',
      '  <span class="uni-badge ' + (p.status === 'conf' ? 'hz' : 'warn') + '">' + statusLabel + '</span>',
      (sunCount > 1 ? '<span class="uni-badge warn">' + sunCount + ' Soles</span>' : ''),
      (p.hasLightning ? '<span class="uni-badge">⚡ Tormentas Eléctricas</span>' : ''),
      (p.tidallyLocked ? '<span class="uni-badge">Rotación Síncrona</span>' : ''),
      (p.hasRings ? '<span class="uni-badge">Anillos</span>' : ''),
      '</div>',
      '<div class="uni-actions">',
      '  <button type="button" class="uni-btn gold" id="det-land-btn" style="grid-column:1/-1;justify-content:center;">' + (state.scale === "surface" ? '🚀 Despegar a Órbita' : (p.gasGiant ? '🛩️ Inmersión Nubes' : '🚀 Entrar y Aterrizar Libremente')) + '</button>',
      '</div>',
      '<div class="uni-specs">',
      '  <div class="uni-spec"><small>Distancia</small><b>' + fmtDist(p.dist) + '</b></div>',
      '  <div class="uni-spec"><small>Radio</small><b>' + fmt(p.radius) + ' R⊕</b></div>',
      '  <div class="uni-spec"><small>Flujo estelar</small><b>' + fmt(p.flux) + ' × Tierra</b></div>',
      '  <div class="uni-spec"><small>Año orbital</small><b>' + fmtPeriod(p.period) + '</b></div>',
      '  <div class="uni-spec"><small>Gravedad est.</small><b>' + fmt(p.gravityG, 2) + ' g</b></div>',
      '  <div class="uni-spec"><small>Temp. eq. est.</small><b>' + p.tempC + ' °C</b></div>',
      '  <div class="uni-spec"><small>Entorno</small><b>' + envText + '</b></div>',
      '  <div class="uni-spec"><small>Densidad</small><b>' + fmt(p.density) + ' × ⊕</b></div>',
      '</div>',
      '<p style="color:#bae6fd;font-size:12px;">' + skyNote + '</p>',
      (p.desc ? '<p>' + p.desc + '</p>' : ''),
      (p.isEarth ? '<button type="button" class="uni-btn earth" id="det-go-civs" style="width:100%;justify-content:center;margin-top:6px;">🏛️ Aterrizar en las 11 Civilizaciones de la Tierra</button>' : '')
    ].join("");

    document.getElementById("det-land-btn").addEventListener("click", function () {
      dom.detDrawer.classList.add("closed");
      if (state.scale === "surface") startAtmosphericTakeoff(); else startAtmosphericEntry(p);
    });
    var gc = document.getElementById("det-go-civs");
    if (gc) gc.addEventListener("click", closeUniverse);
  }

  /* ==================== ENTORNO HDRI PROCEDURAL (PMREM) PARA REFLEJOS PBR REALES ==================== */
  function buildProceduralSkyEnvMap(rend, mode) {
    if (!rend || !THREE.PMREMGenerator) return null;
    try {
      if (!pmremGen) pmremGen = new THREE.PMREMGenerator(rend);
      if (mode === "space" && THREE.RoomEnvironment) {
        return pmremGen.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
      }
      var cv = document.createElement("canvas");
      cv.width = 512; cv.height = 256;
      var ctx = cv.getContext("2d");
      var g = ctx.createLinearGradient(0, 0, 0, 256);
      if (mode === "utopia") {
        g.addColorStop(0.00, "#174d94");
        g.addColorStop(0.28, "#3e8ed0");
        g.addColorStop(0.47, "#bfe6f8");
        g.addColorStop(0.51, "#f7cf9c");
        g.addColorStop(0.56, "#389c9e");
        g.addColorStop(0.75, "#2f6b3a");
        g.addColorStop(1.00, "#1c3b24");
      } else {
        g.addColorStop(0.00, "#050918");
        g.addColorStop(0.48, "#182848");
        g.addColorStop(0.52, "#38506e");
        g.addColorStop(1.00, "#0b1120");
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 256);
      if (mode === "utopia") {
        // Disco solar brillante Gliese 667 C + reflejo especular dorado para cristal y metal
        var sunG = ctx.createRadialGradient(340, 96, 2, 340, 96, 56);
        sunG.addColorStop(0.0, "rgba(255,250,230,1.0)");
        sunG.addColorStop(0.22, "rgba(255,212,140,0.88)");
        sunG.addColorStop(0.60, "rgba(255,180,100,0.28)");
        sunG.addColorStop(1.0, "rgba(255,180,100,0.0)");
        ctx.fillStyle = sunG;
        ctx.fillRect(280, 36, 120, 120);
        // Par binario naranja Gliese 667 A & B en el cuadrante opuesto
        var abG = ctx.createRadialGradient(135, 84, 1, 135, 84, 28);
        abG.addColorStop(0.0, "rgba(255,235,190,0.95)");
        abG.addColorStop(0.45, "rgba(255,175,95,0.35)");
        abG.addColorStop(1.0, "rgba(255,175,95,0.0)");
        ctx.fillStyle = abG;
        ctx.fillRect(105, 54, 60, 60);
      }
      var eqTex = new THREE.CanvasTexture(cv);
      eqTex.mapping = THREE.EquirectangularReflectionMapping;
      if (THREE.SRGBColorSpace) eqTex.colorSpace = THREE.SRGBColorSpace;
      var pm = pmremGen.fromEquirectangular(eqTex);
      eqTex.dispose();
      return pm.texture;
    } catch (_) {
      return null;
    }
  }

  /* ==================== INICIALIZACIÓN Y GESTIÓN DE ESCENAS ==================== */
  function initRenderer() {
    if (renderer) return;
    renderer = new THREE.WebGLRenderer({ canvas: dom.canvas, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.86;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    camera = new THREE.PerspectiveCamera(58, 1, 0.1, 14000);
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000103);

    envTexSpace = buildProceduralSkyEnvMap(renderer, "space");
    envTexUtopia = buildProceduralSkyEnvMap(renderer, "utopia");
    try { // la gráfica prepara aquí el desenfoque de los reflejos a 256 px; si no, se para un segundo a mitad de la bajada a Gliese 667 C c
      pmremCielo = new THREE.PMREMGenerator(renderer); pmremCielo.fromScene(new THREE.Scene()).dispose();
    } catch (e) { pmremCielo = null; }
    if (envTexSpace) scene.environment = envTexSpace;

    // Postprocesado con umbral alto (>1.35) y fuerza sutil para evitar destellos blancos
    if (THREE.EffectComposer && THREE.RenderPass && THREE.UnrealBloomPass) {
      try {
        composer = new THREE.EffectComposer(renderer);
        composer.addPass(new THREE.RenderPass(scene, camera));
        bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(1280, 720), 0.08, 0.25, 1.38);
        composer.addPass(bloomPass);
        if (THREE.OutputPass) composer.addPass(new THREE.OutputPass());
      } catch (_) {
        composer = null;
        bloomPass = null;
      }
    }

    worldRoot = new THREE.Group();
    scene.add(worldRoot);

    spaceShip = createSpaceShipMesh(1.0, false);
    scene.add(spaceShip);

    window.addEventListener("resize", handleResize);
    handleResize();
  }

  function getBaseUniverseFov(boost) {
    var base = boost ? 74 : 58;
    var asp = (camera && camera.aspect) ? camera.aspect : 1.7778;
    if (window.GameReframe && typeof window.GameReframe.getMode === "function") {
      var m = window.GameReframe.getMode();
      return window.GameReframe.computeFov(base, asp, m.fovAdd || 0);
    }
    return base;
  }

  function handleResize() {
    if (!renderer || !dom.root) return;
    var par = dom.canvas.parentElement || dom.canvas.parentNode;
    var box = (window.GameReframe && typeof window.GameReframe.getBox === "function")
      ? window.GameReframe.getBox()
      : { width: window.innerWidth || 1280, height: window.innerHeight || 720, framed: false };
    if (par) {
      par.style.width = box.width + "px";
      par.style.height = box.height + "px";
      par.style.flex = "none";
      par.style.outline = box.framed ? "1px solid rgba(244,196,84,0.32)" : "none";
    }
    if (dom.btnReframe && window.GameReframe && typeof window.GameReframe.getMode === "function") {
      dom.btnReframe.textContent = "🎬 " + (window.GameReframe.getMode().short || "Libre");
    }
    if (!state.open) return;
    renderer.setSize(box.width, box.height, false);
    if (composer) composer.setSize(box.width, box.height);
    if (bloomPass && bloomPass.resolution) bloomPass.resolution.set(box.width, box.height);
    camera.aspect = box.width / Math.max(1, box.height);
    camera.fov = getBaseUniverseFov(false);
    camera.updateProjectionMatrix();
  }

  function clearWorld() {
    if (window.PlanetGameplay && typeof window.PlanetGameplay.cleanup === "function") {
      window.PlanetGameplay.cleanup();
    }
    if (!worldRoot) return; // aún no hay superficie montada: nada que limpiar
    worldRoot.traverse(function (o) {
      if (o.geometry && typeof o.geometry.dispose === "function") o.geometry.dispose();
      if (o.material) {
        var mats = Array.isArray(o.material) ? o.material : [o.material];
        for (var i = 0; i < mats.length; i++) {
          var m = mats[i];
          if (m.map && !cachedTexturesSet.has(m.map) && typeof m.map.dispose === "function") m.map.dispose();
          if (typeof m.dispose === "function") m.dispose();
        }
      }
    });
    while (worldRoot.children.length) worldRoot.remove(worldRoot.children[0]);
    dom.labels.innerHTML = "";
    animData = {
      starShaders: [],
      planetShaders: [],
      cutawayShaders: [],
      pivots: [],
      clouds: [],
      accretion: null,
      waterMat: null,
      cloudSeaMat: null,
      skyMat: null,
      skySunLights: [],
      skyDualOrbit: false,
      skyBaseSun1: null,
      skyBaseSun2: null,
      stormLight: null,
      lightningBolts: [],
      lightningTimer: 0,
      spaceWind: null,
      spaceBeacons: [],
      labels: [],
      pickables: [],
      planetMeshes: {},
      planetEntries: {}
    };
    shipDocked = null;
    scene.fog = null;
    scene.background = new THREE.Color(0x000103);
    if (envTexSpace) scene.environment = envTexSpace;
    if (composer) composer.passes.slice().forEach(function (q) { if (q.quitar) q.quitar(); }); // pases propios de un planeta
    if (composer) [composer.renderTarget1, composer.renderTarget2].forEach(function (r) { if (r.samples) { r.samples = 0; r.dispose(); } });
    if (composer) composer.passes.forEach(function (q) { // un planeta puede haber añadido suavizado de bordes a la salida
      var m = q.material; if (m && m.userData.original) { m.fragmentShader = m.userData.original; delete m.userData.original; delete m.uniforms.uPx; delete m.uniforms.tAm; delete m.uniforms.uAm; m.needsUpdate = true; }
    });
    if (renderer) { // un planeta puede haber bajado la resolución para ganar fluidez
      var pr = Math.min(window.devicePixelRatio || 1, 1.5);
      if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);
      if (composer && composer._pixelRatio !== pr) composer.setPixelRatio(pr);
    }
    dom.canvas.style.filter = ""; // un planeta puede haber puesto el suyo (ajustarEscena)
    if (renderer) renderer.toneMappingExposure = 0.88;
    if (bloomPass) { bloomPass.strength = 0.06; bloomPass.radius = 0.24; bloomPass.threshold = 1.48; }
  }

  function addTag(html, cls, obj, dy, onClick) {
    var el = document.createElement("button");
    el.type = "button";
    el.className = "uni-tag " + (cls || "");
    el.innerHTML = html;
    el.style.display = "none";
    if (onClick) el.addEventListener("click", onClick);
    dom.labels.appendChild(el);
    animData.labels.push({ el: el, obj: obj, dy: dy || 0 });
    return el;
  }

  /* --- ESCALA 1: GRUPO LOCAL (6 GALAXIAS 3D) --- */
  function buildLocalGroupScene() {
    clearWorld();
    scene.background = new THREE.Color(0x000103);
    if (renderer) renderer.toneMappingExposure = 0.78;
    if (bloomPass) { bloomPass.strength = 0.025; bloomPass.threshold = 1.75; }
    worldRoot.add(createStarfield(2200, 420, 1450, 1.65));
    worldRoot.add(new THREE.AmbientLight(0xffffff, 0.28));
    addSpaceEnvironment("localgroup", null);

    DATA.GALAXIES.forEach(function (g) {
      var grp = createGalaxyObject(g, g.radius, 1.0);
      grp.position.set(g.pos[0], g.pos[1], g.pos[2]);
      grp.rotation.set(g.tilt[0], g.tilt[1], g.tilt[2]);
      grp.userData.pickGalaxy = g.id;
      worldRoot.add(grp);
      animData.pivots.push({ obj: grp, speed: 0.045 });

      var hit = new THREE.Mesh(new THREE.SphereGeometry(g.radius * 0.75, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
      hit.userData.pickGalaxy = g.id;
      grp.add(hit);
      animData.pickables.push(hit);

      addTag(g.name.toUpperCase() + '<small>' + g.distLabel + '</small>', g.id === "milkyway" ? "gold" : "hz", grp, g.radius * 0.55, function () {
        if (state.galaxyId === g.id) warpJump({ galaxyId: g.id, scale: "galaxy" });
        else { state.galaxyId = g.id; renderDetail(); renderCatalog(); }
      });
    });

    spaceShip.visible = state.pilotMode;
    spaceShip.scale.setScalar(1.2);
    state.shipPos.set(16, 62, 138);
    state.shipYaw = 0.22; state.shipPitch = -0.38; state.shipSpeed = 0;
    state.orbTarget.set(-25, 0, -5); state.orbDist = 210; state.orbAz = 0.6; state.orbPol = 1.05;
  }

  /* --- ESCALA 2: GALAXIA 3D COMPLETA + SATÉLITES Y NEBULOSAS --- */
  function buildGalaxyScene() {
    clearWorld();
    scene.background = new THREE.Color(0x000103);
    if (renderer) renderer.toneMappingExposure = 0.64;
    if (bloomPass) { bloomPass.strength = 0.02; bloomPass.threshold = 1.80; }
    var gal = getSelectedGalaxy();
    worldRoot.add(createStarfield(2000, 340, 1250, 1.55));
    worldRoot.add(new THREE.AmbientLight(0xffffff, 0.28));

    var R = 82;
    var gxMesh = createGalaxyObject(gal, R, 2.2);
    worldRoot.add(gxMesh);

    // Núcleo galáctico / Agujero Negro Supermasivo visible y clicable
    var coreMarker = new THREE.Object3D();
    worldRoot.add(coreMarker);
    if (gal.kind === "spiral_barred" || gal.kind === "spiral") {
      var galBH = createBlackHoleGroup(4.2, false);
      worldRoot.add(galBH);
    }
    addTag(gal.blackHole.toUpperCase() + '<small>' + (gal.id === "milkyway" ? 'CLIC PARA ENTRAR EN SAGITARIO A*' : ('CORAZÓN DE ' + gal.shortName.toUpperCase())) + '</small>', "gold", coreMarker, 6.2, function () {
      if (gal.id === "milkyway") warpJump({ systemId: "sgr-a-star", scale: "system" });
      else state.orbTarget.set(0, 0, 0);
    });
    addSpaceEnvironment("galaxy", null);

    // Satélites reales de Andrómeda (M32 y M110)
    if (gal.satellites) {
      gal.satellites.forEach(function (sat) {
        var sGrp = createGalaxyObject({ kind: "dwarf", armColor: sat.color, bulgeColor: sat.color }, sat.radius * 2.2, 0.5);
        sGrp.position.set(sat.pos[0] * 1.45, sat.pos[1] * 2.2, sat.pos[2] * 1.45);
        worldRoot.add(sGrp);
        addTag(sat.name.toUpperCase() + '<small>GALAXIA SATÉLITE DE M31</small>', "", sGrp, sat.radius * 1.2, null);
      });
    }

    // Super-nebulosas características (Tarántula en LMC, NGC 604 en Triángulo, Puente en SMC)
    if (gal.nebulaHighlight) {
      var nh = gal.nebulaHighlight;
      var neb = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeGlowTex("rgba(235,175,210,0.68)", "rgba(210,68,140,0.22)"),
        blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.30
      }));
      neb.position.set(nh.pos[0], nh.pos[1], nh.pos[2]);
      neb.scale.setScalar(nh.size * 1.65);
      worldRoot.add(neb);
      addTag(nh.name.toUpperCase() + '<small>REGIÓN DE FORMACIÓN ESTELAR</small>', "hz", neb, nh.size * 0.7, null);
    }

    // Galaxia vecina visible en el horizonte profundo (ej. Vía Láctea vista desde Sagittarius/Nubes, o Andrómeda desde Triángulo)
    if (gal.id !== "milkyway") {
      var partner = DATA.findGalaxy(gal.skyPartner || "milkyway");
      var pGrp = createGalaxyObject(partner, 22, 0.75);
      pGrp.position.set(-190, 62, -210);
      pGrp.rotation.set(0.65, 0.2, 0.28);
      worldRoot.add(pGrp);
      addTag(partner.name.toUpperCase() + '<small>GALAXIA VECINA EN EL HORIZONTE</small>', "gold", pGrp, 14, function () {
        warpJump({ galaxyId: partner.id, scale: "galaxy" });
      });
    }

    // Sistemas solares de esta galaxia como balizas interactivas 3D
    var sysList = DATA.systemsInGalaxy(gal.id);
    sysList.forEach(function (s) {
      var sp = STAR_PALETTE[s.starType] || STAR_PALETTE.G;
      var marker = new THREE.Group();
      marker.position.set(s.galPos[0], s.galPos[1], s.galPos[2]);

      var core = new THREE.Mesh(new THREE.SphereGeometry(s.id === "sol" ? 1.25 : (s.binary ? 0.95 : 0.72), 16, 12), new THREE.MeshBasicMaterial({ color: sp.core }));
      marker.add(core);
      var halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeGlowTex(sp.glow0, sp.glow1), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.42
      }));
      halo.scale.setScalar(s.id === "sol" ? 6.5 : (s.binary ? 5.0 : (s.habitableCount > 0 ? 4.2 : 3.4)));
      marker.add(halo);

      var hitS = new THREE.Mesh(new THREE.SphereGeometry(4.2, 8, 8), new THREE.MeshBasicMaterial({ visible: false }));
      hitS.userData.pickSystem = s.id;
      marker.add(hitS);
      animData.pickables.push(hitS);
      worldRoot.add(marker);

      var keySys = (s.id === "sol" || s.id === "kepler-47" || s.id === "gliese-667-c" || s.id === "proxima-centauri" || s.id === "trappist-1" || s.id === "k2-18" || s.id === "kepler-442" || s.id === "kepler-452" || s.id === "barnard" || s.id === "tau-ceti" || s.id === "epsilon-eridani" || !s.confirmed);
      if (keySys || s.id === state.systemId) {
        addTag(s.name + '<small>' + fmtDist(s.dist) + ' · ' + s.planets.length + ' plan.</small>', s.id === "sol" ? "gold" : (s.habitableCount > 0 ? "hz" : ""), marker, 2.4, function () {
          warpJump({ systemId: s.id, scale: "system" });
        });
      }
    });

    var curSys = getSelectedSystem();
    var p0 = (curSys && curSys.galaxyId === gal.id) ? curSys.galPos : [30, 1, 32];
    spaceShip.visible = state.pilotMode;
    spaceShip.scale.setScalar(0.95);
    state.shipPos.set(p0[0] + 10, p0[1] + 24, p0[2] + 44);
    state.shipYaw = 0.25; state.shipPitch = -0.35; state.shipSpeed = 0;
    state.orbTarget.set(p0[0] * 0.5, 0, p0[2] * 0.5); state.orbDist = 115; state.orbAz = 0.7; state.orbPol = 0.95;
  }

  /* --- ESCALA 3: SISTEMA SOLAR 3D MULTI-ESTELAR Y FÍSICAMENTE COHERENTE --- */
  function buildSolarSystemScene() {
    clearWorld();
    scene.background = new THREE.Color(0x000103);
    if (renderer) renderer.toneMappingExposure = 0.74;
    if (bloomPass) { bloomPass.strength = 0.03; bloomPass.threshold = 1.65; }
    var sys = getSelectedSystem();
    if (window.GlieseTrozo && sys.planets.some(function (p) { return p.id === "gliese-667-c-c"; })) setTimeout(function () { window.GlieseTrozo.precargar(THREE); }, 1200);
    if (window.Gliese163D && sys.planets.some(function (p) { return p.id === "gliese-163-d" || p.id === "sgr-a-glacies"; })) setTimeout(function () { window.Gliese163D.precargar(THREE); }, 1200);
    if (window.Gliese163B && sys.planets.some(function (p) { return p.id === "gliese-163-b"; })) setTimeout(function () { window.Gliese163B.precargar(); }, 1200);
    var gal = getSelectedGalaxy();
    worldRoot.add(createStarfield(3000, 520, 2400, 1.55));

    // Banda difusa muy sutil de la Vía Láctea / galaxia anfitriona sobre el vacío profundo
    var mwDomeMat = new THREE.ShaderMaterial({
      uniforms: { uTint: { value: new THREE.Color(gal.armColor || "#8fb4e8") } },
      vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: [
        "uniform vec3 uTint; varying vec3 vD;",
        "void main(){",
        "  vec3 d = normalize(vD);",
        "  float band = exp(-abs(d.y * 0.85 - d.z * 0.28 + 0.06) * 8.2);",
        "  float dust = sin(d.x * 9.0 + d.z * 6.0) * 0.25 + 0.75;",
        "  vec3 c = mix(vec3(0.0008, 0.0014, 0.0035), uTint * 0.065 + vec3(0.024, 0.019, 0.014), band * dust);",
        "  gl_FragColor = vec4(c, 1.0);",
        "}"
      ].join("\n"),
      side: THREE.BackSide, depthWrite: false
    });
    worldRoot.add(new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 20), mwDomeMat));

    worldRoot.add(new THREE.AmbientLight(0x475569, 0.055));
    worldRoot.add(new THREE.HemisphereLight(0x64748b, 0x04070d, 0.075));

    function makeStarBody(stCfg, showLabel) {
      var stType = stCfg.type || sys.starType || "G";
      var sp = STAR_PALETTE[stType] || STAR_PALETTE.G;
      var stR = sp.r * (stCfg.relRadius || 1.0);
      var isSolarStar = sys.id === "sol";
      var stMat = createStarShaderMaterial(stType, isSolarStar);
      animData.starShaders.push(stMat);
      var stMesh = new THREE.Mesh(new THREE.SphereGeometry(stR, 40, 32), stMat);

      var corona1 = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeGlowTex(sp.glow0, sp.glow1), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.56
      }));
      corona1.scale.setScalar(stR * 4.4);
      stMesh.add(corona1);

      var corona2 = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeGlowTex("rgba(255,245,220,0.45)", sp.glow1), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.16
      }));
      corona2.scale.setScalar(stR * 7.8);
      stMesh.add(corona2);

      if (isSolarStar) {
        var coronaMat = createSunCoronaMaterial(sp);
        animData.starShaders.push(coronaMat);
        stMesh.add(new THREE.Mesh(new THREE.SphereGeometry(stR * 1.16, 48, 36), coronaMat));
      }

      if (showLabel) {
        addTag(stCfg.name.toUpperCase() + '<small>' + stCfg.spectral + '</small>', "gold", stMesh, stR * 1.45, null);
      }
      return { mesh: stMesh, r: stR, lightColor: sp.light };
    }

    // Cálculo físico coherente con amplia separación orbital para explorar cada planeta sin confusiones
    var minOrbitR = sys.binaryMode === "black_hole" ? 44 : (sys.binaryMode === "close" ? 36 : 26);
    var orbitRadii = [];
    if (sys.id === "sol") {
      orbitRadii = [26, 48, 74, 102, 152, 198, 242, 286];
    } else {
      var prevR = minOrbitR - 24;
      sys.planets.forEach(function (p, idx) {
        var rRaw = minOrbitR + Math.pow(p.period, 0.36) * 8.5 + idx * 14.0;
        var r = Math.max(prevR + 24.0, Math.min(275, rRaw));
        orbitRadii.push(r);
        prevR = r;
      });
    }
    var maxPlanetR = orbitRadii.length ? orbitRadii[orbitRadii.length - 1] : 42;

    // 1. ESTRELLAS SEGÚN ARQUITECTURA REAL DEL SISTEMA
    var stars = sys.stars || [{ name: sys.star, type: sys.starType, spectral: sys.spectral, relRadius: 1.0 }];
    var sunPosPrimary = new THREE.Vector3(0, 0, 0);

    if (sys.binaryMode === "black_hole") {
      // Agujero Negro Supermasivo Sagitario A* con disco de acreción relativista y lente gravitatoria
      var bhGrp = createBlackHoleGroup(5.6, true, sys.star);
      bhGrp.add(new THREE.PointLight(0xffb454, 4.8, 0, 0));
      worldRoot.add(bhGrp);
    } else if (sys.binaryMode === "close" && stars.length >= 2) {
      // Dos soles orbitando estrechamente en el baricentro central (ej. Kepler-47, M32-Alpha, Doradus-30)
      var closePivot = new THREE.Group();
      worldRoot.add(closePivot);
      var s1 = makeStarBody(stars[0], true);
      var s2 = makeStarBody(stars[1], true);
      s1.mesh.position.set(-5.6, 0, 0);
      s2.mesh.position.set(5.6, 0, 0);
      var l1 = new THREE.PointLight(s1.lightColor, 3.0, 0, 0); s1.mesh.add(l1);
      var l2 = new THREE.PointLight(s2.lightColor, 2.2, 0, 0); s2.mesh.add(l2);
      closePivot.add(s1.mesh); closePivot.add(s2.mesh);
      animData.pivots.push({ obj: closePivot, speed: 0.45 });
    } else {
      // Estrella principal en el centro (0,0,0) con todos sus planetas orbitándola
      var pStar = makeStarBody(stars[0], true);
      pStar.mesh.add(new THREE.PointLight(pStar.lightColor, 4.4, 0, 0));
      worldRoot.add(pStar.mesh);

      if (sys.hasDebrisDisk) {
        var dN2 = 2000, dPos2 = new Float32Array(dN2 * 3);
        var diskIn = Math.max(26, maxPlanetR + 8), diskSpan = 16;
        for (var dj = 0; dj < dN2; dj++) {
          var da2 = Math.random() * Math.PI * 2, dr2 = diskIn + Math.random() * diskSpan;
          dPos2[dj * 3] = Math.cos(da2) * dr2; dPos2[dj * 3 + 1] = (Math.random() - 0.5) * 1.1; dPos2[dj * 3 + 2] = Math.sin(da2) * dr2;
        }
        var dGeo2 = new THREE.BufferGeometry(); dGeo2.setAttribute("position", new THREE.BufferAttribute(dPos2, 3));
        worldRoot.add(new THREE.Points(dGeo2, new THREE.PointsMaterial({ size: 0.42, map: getDotTex(), color: 0xdcc498, transparent: true, opacity: 0.62, depthWrite: false })));
      }

      // Estrella(s) compañera(s) lejana(s) (ej. Kepler-296 B, Gliese 667 A+B, α Centauri AB)
      if (stars.length >= 2) {
        var compDist = Math.max(76, maxPlanetR + 28);
        var compPivot = new THREE.Group();
        compPivot.rotation.y = 2.15;
        worldRoot.add(compPivot);
        animData.pivots.push({ obj: compPivot, speed: 0.025 });

        var compPts = [];
        for (var ck = 0; ck <= 120; ck++) {
          var ca = (ck / 120) * Math.PI * 2;
          compPts.push(new THREE.Vector3(Math.cos(ca) * compDist, 0, Math.sin(ca) * compDist));
        }
        worldRoot.add(new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(compPts),
          new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.16 })
        ));

        if (stars.length >= 3) {
          // Par binario lejano girando sobre sí mismo (ej. Gliese 667 A+B o Alfa Centauri A+B)
          var pairPivot = new THREE.Group();
          pairPivot.position.set(compDist, 3.0, 0);
          compPivot.add(pairPivot);
          animData.pivots.push({ obj: pairPivot, speed: 0.4 });
          var cA = makeStarBody(stars[1], true); cA.mesh.position.set(-6.5, 0, 0);
          var cB = makeStarBody(stars[2], true); cB.mesh.position.set(6.5, 0, 0);
          cA.mesh.add(new THREE.PointLight(cA.lightColor, 1.5, 0, 0));
          pairPivot.add(cA.mesh); pairPivot.add(cB.mesh);
        } else {
          var cSingle = makeStarBody(stars[1], true);
          cSingle.mesh.position.set(compDist, 2.0, 0);
          cSingle.mesh.add(new THREE.PointLight(cSingle.lightColor, 1.5, 0, 0));
          compPivot.add(cSingle.mesh);
        }
      }
    }

    // Cinturones 3D del Sistema Solar (Cinturón de Asteroides 3D + Cinturón de Kuiper 3D + Esfera de la Nube de Oort)
    if (sys.hasAsteroidBelts) {
      var beltPiv = new THREE.Group();
      worldRoot.add(beltPiv);
      animData.pivots.push({ obj: beltPiv, speed: 0.012 });

      var rockPBR = getSurfacePBRTextures("rock_basalt");
      var icePBR = getSurfacePBRTextures("glacial_ice");
      var astGeo = makeCraggyRockGeo(4242);
      var dummyA = new THREE.Object3D();

      // 1) Cinturón Principal de Asteroides (320 rocas 3D giratorias entre Marte y Júpiter)
      var astMesh = new THREE.InstancedMesh(astGeo, new THREE.MeshStandardMaterial({
        color: 0xb8aa98, map: rockPBR.rockMap, normalMap: rockPBR.rockNormal, normalScale: new THREE.Vector2(1.4, 1.4), roughness: 0.92
      }), 320);
      for (var ai = 0; ai < 320; ai++) {
        var aa = (ai / 320) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
        var ar = 118.0 + Math.random() * 18.0;
        var as = 0.32 + Math.random() * 0.85;
        dummyA.position.set(Math.cos(aa) * ar, (Math.random() - 0.5) * 3.2, Math.sin(aa) * ar);
        dummyA.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        dummyA.scale.set(as * (0.8 + Math.random() * 0.6), as * (0.7 + Math.random() * 0.5), as);
        dummyA.updateMatrix();
        astMesh.setMatrixAt(ai, dummyA.matrix);
      }
      beltPiv.add(astMesh);
      var astTagAnchor = new THREE.Object3D(); astTagAnchor.position.set(127, 3.0, 0); beltPiv.add(astTagAnchor);
      addTag("CINTURÓN DE ASTEROIDES<small>320 ROCAS 3D · VUELA ENTRE ELLAS</small>", "", astTagAnchor, 0.5, null);

      // 2) Cinturón de Kuiper (220 cuerpos helados 3D más allá de Neptuno)
      var kuiperMesh = new THREE.InstancedMesh(astGeo, new THREE.MeshStandardMaterial({
        color: 0xb9d8f4, map: icePBR.rockMap, normalMap: icePBR.rockNormal, roughness: 0.65
      }), 220);
      for (var ki = 0; ki < 220; ki++) {
        var ka = (ki / 220) * Math.PI * 2 + Math.random() * 0.15;
        var kr = 306 + Math.random() * 38;
        var ks = 0.45 + Math.random() * 1.05;
        dummyA.position.set(Math.cos(ka) * kr, (Math.random() - 0.5) * 7.5, Math.sin(ka) * kr);
        dummyA.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        dummyA.scale.set(ks, ks * 0.85, ks * 1.1);
        dummyA.updateMatrix();
        kuiperMesh.setMatrixAt(ki, dummyA.matrix);
      }
      beltPiv.add(kuiperMesh);
      var kTagAnchor = new THREE.Object3D(); kTagAnchor.position.set(-324, 4.0, 0); beltPiv.add(kTagAnchor);
      addTag("CINTURÓN DE KUIPER<small>PLANETESIMALES HELADOS 3D</small>", "", kTagAnchor, 0.5, null);

      // 3) La Nube de Oort (Esfera Exterior de Cometas envolviendo todo el Sistema Solar)
      var oN = 2800, oPos = new Float32Array(oN * 3), oCol = new Float32Array(oN * 3);
      var oc1 = new THREE.Color(0x93c5fd), oc2 = new THREE.Color(0xe0f2fe), oc3 = new THREE.Color(0x5eead4);
      for (var oi = 0; oi < oN; oi++) {
        var uo = Math.random() * 2 - 1;
        var tho = Math.random() * Math.PI * 2;
        var sro = Math.sqrt(Math.max(0, 1 - uo * uo));
        var orad = 395 + Math.random() * 75;
        oPos[oi * 3] = orad * sro * Math.cos(tho);
        oPos[oi * 3 + 1] = orad * uo;
        oPos[oi * 3 + 2] = orad * sro * Math.sin(tho);
        var oc = oi % 5 === 0 ? oc3 : (oi % 2 === 0 ? oc1 : oc2);
        oCol[oi * 3] = oc.r; oCol[oi * 3 + 1] = oc.g; oCol[oi * 3 + 2] = oc.b;
      }
      var oGeo = new THREE.BufferGeometry();
      oGeo.setAttribute("position", new THREE.BufferAttribute(oPos, 3));
      oGeo.setAttribute("color", new THREE.BufferAttribute(oCol, 3));
      worldRoot.add(new THREE.Points(oGeo, new THREE.PointsMaterial({
        size: 1.15, map: getDotTex(), vertexColors: true, transparent: true, opacity: 0.30, blending: THREE.AdditiveBlending, depthWrite: false
      })));
      var oortShell = new THREE.Mesh(
        new THREE.SphereGeometry(430, 36, 24),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.022, wireframe: true, depthWrite: false })
      );
      worldRoot.add(oortShell);
      var oTagAnchor = new THREE.Object3D(); oTagAnchor.position.set(0, 430, 0); worldRoot.add(oTagAnchor);
      addTag("NUBE DE OORT<small>ESFERA EXTERIOR DE COMETAS Y HIELO</small>", "hz", oTagAnchor, 3.5, null);
    }

    addSpaceEnvironment("system", sys);

    // Planetas del sistema + Banda exacta de Zona Habitable
    var hzMin = Infinity, hzMax = 0;
    sys.planets.forEach(function (p, idx) {
      var orbitR = orbitRadii[idx];
      if (p.habitable) {
        hzMin = Math.min(hzMin, orbitR - 2.8);
        hzMax = Math.max(hzMax, orbitR + 2.8);
      }

      var pts = [];
      for (var k = 0; k <= 120; k++) {
        var ang = (k / 120) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(ang) * orbitR, 0, Math.sin(ang) * orbitR));
      }
      worldRoot.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: p.habitable ? 0x5eead4 : 0x64748b, transparent: true, opacity: p.habitable ? 0.44 : 0.22 })
      ));

      var pivot = new THREE.Group();
      pivot.rotation.y = ((p.seed % 628) / 100);
      worldRoot.add(pivot);

      var tiltGrp = new THREE.Group();
      tiltGrp.position.set(orbitR, 0, 0);
      tiltGrp.rotation.z = p.axialTilt || 0;
      pivot.add(tiltGrp);

      var tex = getPlanetTextures(p);
      var real = p.isEarth ? getRealEarthMoonTextures() : null;
      if (real) { tex = Object.assign({}, tex, { map: real.day, normalMap: real.normal, cloudTex: real.clouds, roughMap: real.rough }); }
      var realSolar = getRealSolarTexture(p.id);
      var procTex = tex;
      if (realSolar) { tex = Object.assign({}, tex, { map: realSolar, normalMap: null, roughMap: null }); }
      var pr = p.gasGiant ? Math.min(3.8, 1.8 + p.radius * 0.42) : Math.min(2.6, 0.95 + p.radius * 0.72);
      var mat = new THREE.MeshStandardMaterial({
        map: tex.map,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(p.gasGiant ? 0.55 : 1.55, p.gasGiant ? 0.55 : 1.55),
        roughnessMap: tex.roughMap,
        roughness: real ? 1.0 : 0.88,
        metalness: 0.06,
        emissive: real ? new THREE.Color(0xffc477) : (tex.emissiveMap ? new THREE.Color(0xff5a1f) : new THREE.Color(0x000000)),
        emissiveMap: real ? real.lights : (tex.emissiveMap || null),
        emissiveIntensity: real ? 0.55 : (tex.emissiveMap ? 1.45 : 0.0)
      });
      if (realSolar) onRealSolarFail(p.id, function () { mat.map = procTex.map; mat.normalMap = procTex.normalMap; mat.roughnessMap = procTex.roughMap; mat.needsUpdate = true; });
      var solarP = (p.id === "jupiter" || p.id === "saturno" || p.id === "urano" || p.id === "neptuno");
      var ringIn = p.id === "urano" ? pr * 1.7 : pr * 1.38, ringOut = p.id === "urano" ? pr * 1.95 : pr * 2.42; // Urano: anillos finos
      if (solarP || p.isEarth) addEclipseShadows(mat, "planet", pr, solarP && p.hasRings ? ringIn : 0, solarP && p.hasRings ? ringOut : 0, solarP && !!p.gasGiant, !!p.isEarth, p.id === "saturno" ? "anillosSaturno" : null);
      var mesh = new THREE.Mesh(new THREE.SphereGeometry(pr, 44, 32), mat);
      mesh.userData.pickPlanet = p.id;
      tiltGrp.add(mesh);
      animData.pickables.push(mesh);

      var clMesh = null;
      if (tex.cloudTex) {
        var liveCloudMat = createLiveCloudShaderMaterial(tex.cloudTex, sunPosPrimary, p);
        animData.planetShaders.push(liveCloudMat);
        clMesh = new THREE.Mesh(
          new THREE.SphereGeometry(pr * 1.028, 48, 36),
          liveCloudMat
        );
        mesh.add(clMesh);
        animData.clouds.push(clMesh);
      }

      var atmMat = null;
      if (!p.noAtm && (p.habitable || p.gasGiant || p.name === "Venus" || p.name === "Marte")) {
        atmMat = createAtmosphereMaterial(tex.pal.ocean, sunPosPrimary, p);
        var atmMesh = new THREE.Mesh(
          new THREE.SphereGeometry(pr * (p.id === "proxima-centauri-b" ? 1.20 : 1.16), 48, 36),
          atmMat
        );
        tiltGrp.add(atmMesh);
      }

      if (clMesh && realSolar) { clMesh.visible = false; onRealSolarFail(p.id, function () { clMesh.visible = true; }); }
      if (p.hasRings) {
        var rGeo = new THREE.RingGeometry(ringIn, ringOut, 72);
        var posAttr = rGeo.attributes.position, uvAttr = rGeo.attributes.uv;
        for (var ri = 0; ri < posAttr.count; ri++) {
          var rx = posAttr.getX(ri), ry = posAttr.getY(ri);
          uvAttr.setXY(ri, (Math.hypot(rx, ry) - ringIn) / (ringOut - ringIn), 0.5);
        }
        var realRing = p.id === "saturno" ? getRealSolarTexture("anillosSaturno") : null;
        var ringMat = new THREE.MeshBasicMaterial({
          map: realRing || makeRingTexture(p.seed), transparent: true, side: THREE.DoubleSide, depthWrite: false,
          opacity: p.id === "urano" ? 0.4 : 0.92, color: p.id === "urano" ? 0x5a6670 : 0xffffff
        });
        if (realRing) onRealSolarFail("anillosSaturno", function () { ringMat.map = makeRingTexture(p.seed); ringMat.needsUpdate = true; });
        if (p.id === "saturno" || p.id === "urano" || p.id === "neptuno") addEclipseShadows(ringMat, "ring", pr, 0, 0, false, false);
        var ringMesh = new THREE.Mesh(rGeo, ringMat);
        ringMesh.rotation.x = Math.PI / 2;
        tiltGrp.add(ringMesh);
      }

      // Todas las lunas reales del planeta (La Luna, Ío, Europa, Titán, etc.)
      if (p.moons && p.moons.length) {
        p.moons.forEach(function (mn, mi) {
          var mPiv = new THREE.Group();
          mPiv.rotation.y = mi * 2.1;
          tiltGrp.add(mPiv);
          var mR = Math.max(1.5, pr + (mn.dist || 2.0));
          var esLunaReal = p.isEarth && mn.name === "Luna" && getRealEarthMoonTextures();
          var mMesh = new THREE.Mesh(
            esLunaReal ? new THREE.SphereGeometry(mn.radius || 0.28, 32, 24) : new THREE.SphereGeometry(mn.radius || 0.28, 18, 14),
            esLunaReal
              ? new THREE.MeshStandardMaterial({ map: esLunaReal.moon, bumpMap: esLunaReal.moon, bumpScale: 0.045, roughness: 0.96, metalness: 0 })
              : new THREE.MeshStandardMaterial({ color: mn.color || 0xc2beb6, roughness: 0.92 })
          );
          mMesh.position.set(mR, 0.2 * (mi - 0.5), 0);
          mPiv.add(mMesh);
          if (p.isEarth && mn.name === "Luna") animData.planetMeshes.luna = mMesh; // destino de vuelo y bajada
          animData.pivots.push({ obj: mPiv, speed: 0.65 / (1 + mi * 0.4) });
        });
      }

      // Rotación síncrona (`tidallyLocked`) = 0 rotación propia relativa al pivote (siempre muestra misma cara al sol!)
      var pivEntry = {
        obj: pivot,
        mesh: p.tidallyLocked ? null : mesh,
        baseMesh: p.tidallyLocked ? null : mesh,
        speed: 0.14 / Math.pow(Math.max(1, orbitR / 18), 1.3),
        planetId: p.id
      };
      animData.pivots.push(pivEntry);
      animData.planetMeshes[p.id] = mesh;
      // Gliese 163 d: huella de la ciudad (dos anillos) y ascensor como línea fina, para la órbita previa a la llegada
      var cdd = window.VueloPlaneta && window.VueloPlaneta.PLANETAS[p.id] && window.VueloPlaneta.PLANETAS[p.id].ciudad;
      if (cdd) {
        var aC = new THREE.Vector3().fromArray(cdd.a).normalize(), tC = new THREE.Vector3().crossVectors(aC, new THREE.Vector3(0, 0, 1)).normalize(), sC = new THREE.Vector3().crossVectors(aC, tC);
        var marca = new THREE.Group(), matC = new THREE.LineBasicMaterial({ color: 0x7ef9ff, transparent: true, opacity: 0.85 });
        [0.5, 1].forEach(function (k) {
          var pts = [], rC = pr * 0.0325 * k, cen = aC.clone().multiplyScalar(pr * 1.003);
          for (var j = 0; j <= 40; j++) { var an = j / 40 * Math.PI * 2; pts.push(cen.clone().addScaledVector(tC, Math.cos(an) * rC).addScaledVector(sC, Math.sin(an) * rC)); }
          marca.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), matC));
        });
        marca.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([aC.clone().multiplyScalar(pr), aC.clone().multiplyScalar(pr * 1.6)]), matC));
        mesh.add(marca);
      }
      var cutTex = realSolar ? Object.assign({}, tex, { cloudTex: null }) : tex; // el corte 3D no lleva nubes procedurales sobre la textura real
      if (realSolar) onRealSolarFail(p.id, function () { cutTex.map = procTex.map; cutTex.cloudTex = procTex.cloudTex; });
      animData.planetEntries[p.id] = {
        planet: p,
        pr: pr,
        tex: cutTex,
        pivot: pivot,
        tiltGrp: tiltGrp,
        mesh: mesh,
        clMesh: clMesh,
        atmMat: atmMat,
        sunPos: sunPosPrimary.clone(),
        pivEntry: pivEntry,
        cutawayGrp: null,
        layerTagEls: []
      };

      addTag(p.name + '<small>' + (p.classLabel || (p.habitable ? 'Zona Habitable' : fmtPeriod(p.period))) + '</small>', p.habitable ? "hz" : "", mesh, pr + 1.4, function () {
        state.planetId = p.id;
        if (state.cutawayMode) applyCutawayToSelectedPlanet(true);
        else focusOnPlanet(p);
        renderDetail();
        renderCatalog();
        notifyState();
      });
    });

    if (hzMax > hzMin && hzMin < 500) {
      var hzBand = new THREE.Mesh(
        new THREE.RingGeometry(Math.max(7, hzMin), hzMax, 96),
        new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.032, side: THREE.DoubleSide, depthWrite: false })
      );
      hzBand.rotation.x = -Math.PI / 2; hzBand.position.y = -0.15;
      worldRoot.add(hzBand);
    }

    spaceShip.visible = state.pilotMode;
    spaceShip.scale.setScalar(0.85);
    var selP = getSelectedPlanet();
    if (selP && animData.planetMeshes[selP.id]) {
      scene.updateMatrixWorld(true);
      var wp = new THREE.Vector3();
      animData.planetMeshes[selP.id].getWorldPosition(wp);
      state.shipPos.set(wp.x + 8, wp.y + 4.5, wp.z + 14);
      state.shipYaw = Math.atan2(state.shipPos.x - wp.x, state.shipPos.z - wp.z);
      state.shipPitch = -0.15;
      state.orbTarget.copy(wp); state.orbDist = 14;
    } else {
      state.shipPos.set(0, 18, 52);
      state.shipYaw = 0; state.shipPitch = -0.25;
      state.orbTarget.set(0, 0, 0); state.orbDist = 52;
    }
    state.shipSpeed = 0;
    if (state.cutawayMode) applyCutawayToSelectedPlanet(true);
  }

  function applyCutawayToSelectedPlanet(frameCam) {
    var selP = getSelectedPlanet();
    Object.keys(animData.planetEntries).forEach(function (pid) {
      var ent = animData.planetEntries[pid];
      var active = !!(state.cutawayMode && state.scale === "system" && selP && selP.id === pid);
      ent.mesh.visible = !active;
      if (ent.atmMat) ent.atmMat.uniforms.uCutaway.value = active ? 1.0 : 0.0;
      ent.pivEntry.mesh = active ? null : ent.baseMesh;

      if (active && !ent.cutawayGrp) {
        ent.cutawayGrp = createPlanetCutawayGroup(ent.planet, ent.pr, ent.tex, ent.sunPos);
        ent.tiltGrp.add(ent.cutawayGrp);
        var anchors = ent.cutawayGrp.userData.layerAnchors || [];
        anchors.forEach(function (la) {
          var tEl = addTag(
            (la.index + 1) + ". " + la.layer.name.toUpperCase() + "<small>" + la.layer.tempK + " K · " + la.layer.pressure + "</small>",
            la.index === 3 ? "gold" : "hz",
            la.anchor,
            0.12,
            function () {
              state.selectedLayerIdx = la.index;
              dom.detDrawer.classList.remove("closed");
              renderDetail();
            }
          );
          ent.layerTagEls.push(tEl);
          var lblRec = animData.labels[animData.labels.length - 1];
          if (lblRec) lblRec.ownerCutawayId = pid;
        });
      }
      if (ent.cutawayGrp) ent.cutawayGrp.visible = active;
    });

    if (dom.btnCutaway) dom.btnCutaway.classList.toggle("active", !!(state.cutawayMode && state.scale === "system"));

    if (state.cutawayMode && state.scale === "system" && selP && animData.planetEntries[selP.id]) {
      var targetEnt = animData.planetEntries[selP.id];
      setPilotMode(false);
      if (frameCam) {
        scene.updateMatrixWorld(true);
        targetEnt.mesh.getWorldPosition(state.orbTarget);
        state.orbAz = Math.PI * 0.26 - targetEnt.pivot.rotation.y;
        state.orbPol = 1.15;
        state.orbDist = Math.max(4.4, targetEnt.pr * 3.05);
      }
    }
  }

  function toggleCutawayMode() {
    state.cutawayMode = false;
  }

  function toggleSurfFlightMode(forceVal) {
    if (state.scale !== "surface" || vuelo) return;
    var pCur = getSelectedPlanet();
    if (pCur && pCur.gasGiant) return;
    state.surfFlightMode = (forceVal != null) ? !!forceVal : !state.surfFlightMode;
    if (dom.btnFlight) {
      dom.btnFlight.textContent = state.surfFlightMode ? "🥾 Aterrizar" : "🚀 Volar";
      dom.btnFlight.classList.toggle("active", state.surfFlightMode);
    }
    if (state.surfFlightMode) {
      state.surfPos.y = Math.max(state.surfPos.y, terrainY(state.surfPos.x, state.surfPos.z, pCur) + 9.0);
      showMomentary("🚀 Vuelo libre sobre " + (pCur ? pCur.name : "el planeta"), "[WASD/Scroll] explorar · [Espacio] subir · [Q/C] descender y aterrizar donde quieras");
    } else {
      var gyNow = Math.max(sueloMinimo(pCur), terrainY(state.surfPos.x, state.surfPos.z, pCur));
      state.surfPos.y = gyNow;
      if (shipDocked) {
        shipDocked.visible = true;
        shipDocked.rotation.x = 0;
        shipDocked.position.set(state.surfPos.x + 7.5, gyNow + 1.8, state.surfPos.z + 2.5);
      }
      showMomentary("🥾 Aterrizado en " + (pCur ? pCur.name : "la superficie"), "Nave estacionada aquí · [V] despegar y volar a otra zona");
    }
  }

  /* --- ESCALA 4: SUPERFICIE PLANETARIA CON CIELO MULTI-ESTELAR, ANILLOS, LUNAS Y GALAXIAS --- */
  // shortcut: solo Gliese 163 b admite alturas negativas (cañón); el resto se queda en 0
  function sueloMinimo(p) { return p && p.id === "gliese-163-b" ? -1e6 : 0; }
  function terrainY(x, z, planet) {
    if (!state.surfNoise) return 0;
    var p = planet || getSelectedPlanet();
    if (p && p.gasGiant) return -8;
    if (p && (p.id === "gliese-163-d" || p.id === "sgr-a-glacies") && window.Gliese163D) return window.Gliese163D.altura(x, z);
    if (p && p.id === "gliese-163-b" && window.Gliese163B) return window.Gliese163B.altura(x, z);
    var d = Math.hypot(x, z);
    if (p && p.id === "proxima-centauri-b") {
      // Canon volcanico serpenteante con paredes estratificadas y picos montanosos hacia la enana roja
      var rCx = (typeof window.ProximaRiverX === "function")
        ? window.ProximaRiverX(z)
        : (Math.sin(z * 0.015) * 26.0 + Math.sin(z * 0.006) * 18.0);
      var dxR = Math.abs(x - rCx);
      var baseN = state.surfNoise(x * 0.010 + 9, z * 0.010 + 17, 5);
      var ridgeN = 1.0 - Math.abs(state.surfNoise(x * 0.022 + 3, z * 0.022 + 23, 4) * 2.0 - 1.0);
      var cragN = state.surfNoise(x * 0.055 + 1, z * 0.055 + 5, 3);
      var riverBed = dxR < 10.5 ? -1.6 : (dxR < 24 ? -1.6 + Math.pow((dxR - 10.5) / 13.5, 1.35) * 2.4 : 0.8);
      var wallT = Math.max(0, Math.min(1, (dxR - 20) / 56));
      var strataRaw = wallT * (14.0 + baseN * 34.0 + Math.pow(ridgeN, 1.9) * 38.0 + cragN * 6.0);
      // Terrazas estratificadas de canon
      var strataStep = Math.floor(strataRaw / 7.5) * 7.5;
      var canyonWall = strataRaw * 0.68 + strataStep * 0.32;
      var farPeak = Math.max(0, (d - 165) / 145) * 32.0 * Math.max(0.2, ridgeN);
      return riverBed + canyonWall + farPeak;
    }
    if (p && (p.id === "gliese-667-c-c" || p.id === "kepler-442-b")) {
      // Mirador panorámico suave + valles amplios y cordilleras envolventes en todo el hemisferio (360°)
      var dOverlook = Math.hypot(x + 14.5, z - 27.0);
      if (p.id === "gliese-667-c-c" && dOverlook < 7.5) {
        return 2.6 * Math.cos((dOverlook / 7.5) * Math.PI * 0.5) - 0.15;
      }
      // Cuencas suaves para la capital central y 2 enclaves satélites
      var dSat1 = Math.hypot(x + 142, z + 110);
      var dSat2 = Math.hypot(x - 145, z - 108);
      if (d < 64) return -0.15;
      if (dSat1 < 46) return -0.15;
      if (dSat2 < 46) return -0.15;
      var blendU = Math.min(1, (d - 64) / 36);
      if (dSat1 < 74) blendU = Math.min(blendU, (dSat1 - 46) / 28);
      if (dSat2 < 74) blendU = Math.min(blendU, (dSat2 - 46) / 28);
      var bN = state.surfNoise(x * 0.011 + 27, z * 0.011 + 11, 4);
      var ridgeH = Math.max(0, (d - 190) / 130) * 28.0; // Cordilleras periféricas tipo valle real
      var hKepler = -0.15 * (1 - blendU) + ((bN - 0.36) * 24 + ridgeH * Math.max(0.2, bN)) * blendU;
      if (p.id === "kepler-442-b") {
        // Borde: el terreno cercano se hunde bajo el disco del horizonte con una línea irregular (no recta)
        var dBorde = Math.max(Math.abs(x), Math.abs(z)) + (state.surfNoise(x * 0.02 + 3, z * 0.02 + 9, 3) - 0.5) * 30;
        var wBorde = Math.min(1, Math.max(0, (dBorde - 225) / 93));
        wBorde = wBorde * wBorde * (3 - 2 * wBorde);
        hKepler = hKepler * (1 - wBorde) + (-0.3) * wBorde;
        if (Math.max(Math.abs(x), Math.abs(z)) > 305) hKepler = -2.3; // franja exterior: nada asoma por encima del disco
      }
      return hKepler;
    }
    if (p && p.id === "sgr-a-arenis") {
      // Gran cuenca árida con 3 oasis planos (capital + 2 satélites) y mesetas/cordilleras rojas en 360°
      var aSat1 = Math.hypot(x + 148, z + 112);
      var aSat2 = Math.hypot(x - 152, z - 118);
      if (d < 44 || aSat1 < 38 || aSat2 < 38) return 0.0;
      var blendA = Math.min(1, (d - 44) / 28);
      if (aSat1 < 64) blendA = Math.min(blendA, (aSat1 - 38) / 26);
      if (aSat2 < 64) blendA = Math.min(blendA, (aSat2 - 38) / 26);
      var dNoise = state.surfNoise(x * 0.014 + 13, z * 0.014 + 7, 4);
      var mesaStep = Math.floor(Math.max(0, dNoise - 0.56) * 5.0) * 3.8;
      var outerRim = Math.max(0, (d - 195) / 125) * 24.0 * Math.max(0.25, dNoise);
      return ((dNoise - 0.44) * 14.0 + mesaStep + outerRim) * blendA;
    }
    var flat = Math.min(1, Math.max(0.05, (d - 7) / 16));
    var baseN = state.surfNoise(x * 0.013 + 27, z * 0.013 + 11, 5);
    var ridgeN = 1.0 - Math.abs(state.surfNoise(x * 0.026 + 5, z * 0.026 + 17, 4) * 2.0 - 1.0);
    var detailN = state.surfNoise(x * 0.055 + 3, z * 0.055 + 19, 3);
    var sharpPeak = Math.pow(ridgeN, 2.2) * (p && (p.planetClass === "ice_world" || p.planetClass === "lava_world" || p.planetClass === "sgr_ocean_ice") ? 14.5 : 8.5);
    var h = (baseN * 0.85 + detailN * 0.25 - 0.48) * 24 + sharpPeak * Math.max(0, baseN - 0.32);
    if (p && p.name === "K2-18 b") {
      // Mundo hicéano de océano global profundo: solo islotes basálticos aislados
      h = h * 0.42 - 3.6;
      if (d < 9) return (1 - d / 9) * 0.9 - 0.2;
      return h;
    }
    if (p && p.noAtm) {
      // Cráteres marcados en mundos sin atmósfera (Mercurio / Barnard d, b)
      var cr = Math.sin(x * 0.09) * Math.cos(z * 0.09);
      h -= Math.max(0, cr) * 4.5;
    }
    return h * flat;
  }

  // triplanar para materiales con textura: la roca no se estira en paredes ni en props (163 b)
  function aplicarTriplanar(mat) {
    mat.onBeforeCompile = function (sh) {
      sh.vertexShader = "varying vec3 vWP;\nvarying vec3 vWN;\n" + sh.vertexShader.replace("#include <worldpos_vertex>",
        "#include <worldpos_vertex>\n  vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);");
      sh.fragmentShader = "varying vec3 vWP;\nvarying vec3 vWN;\n" + sh.fragmentShader.replace("#include <map_fragment>",
        "vec3 bw = pow(abs(normalize(vWN)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);\n" +
        "  vec3 tri = texture2D(map, vWP.zy * 0.004).rgb * bw.x + texture2D(map, vWP.xz * 0.004).rgb * bw.y + texture2D(map, vWP.xy * 0.004).rgb * bw.z;\n" +
        "  diffuseColor *= vec4(tri, 1.0);");
    };
    mat.userData.tri = true;
    mat.needsUpdate = true;
  }

  function buildSurfaceScene() {
    clearWorld();
    var p = getSelectedPlanet();
    if (!p) { setScale("system"); return; }
    // la altura de 163 b llega async: esperar antes de muestrear, una sola vez (si falla, sigue sin relieve)
    if (p.id === "gliese-163-b" && window.Gliese163B && !window.Gliese163B.listo() && !state.g163Espero) {
      state.g163Espero = true;
      window.Gliese163B.precargar().then(buildSurfaceScene);
      return;
    }

    var sys = getSelectedSystem();
    var gal = getSelectedGalaxy();
    var isGliese = (p.id === "gliese-667-c-c");
    var isKepler = (p.id === "kepler-442-b");
    var isProxima = (p.id === "proxima-centauri-b");
    var isSolarpunkUtopia = isGliese;
    var isBioWorld = isGliese || isKepler;
    var isCalidoArido = (p.id === "sgr-a-arenis");
    var isFrio = (p.id === "gliese-163-d" || p.id === "sgr-a-glacies") && !!window.Gliese163D;
    var isFullPlanetKit = isBioWorld || isCalidoArido || isProxima || isFrio;

    var sky = isFrio ? { top: 0x0b1d3a, hor: 0xb9cfe0, sun: 0xffd2a8, fog: 0xc4d6e2, hemiSky: 0xdfeeff, hemiGnd: 0x9fb4c4 }
      : isProxima
      ? { top: 0x1b1212, hor: 0xd0834e, sun: 0xffa65c, fog: 0x8b654a, hemiSky: 0xd99b6a, hemiGnd: 0x261c17 }
      : (isGliese
        ? { top: 0x1d5fa8, hor: 0xf4c892, sun: 0xffbe73, fog: 0xaad6eb, hemiSky: 0xd8f0ff, hemiGnd: 0x3b7a36 }
        : (isKepler
          ? { top: 0x2067aa, hor: 0xe6eff4, sun: 0xffcf96, fog: 0xb7d5e2, hemiSky: 0xd9efff, hemiGnd: 0x3c7638 }
          : (isCalidoArido
            ? { top: 0x3a7ca5, hor: 0xf4a261, sun: 0xffd292, fog: 0xd99b6a, hemiSky: 0xa8d8e8, hemiGnd: 0x8a5128 }
            : (STAR_SKY[p.starType] || STAR_SKY.G))));
    var pal = paletteForPlanet(p);
    var stars = sys.stars || [{ name: sys.star, type: p.starType, skySize: 0.7, skyPos: [0.38, 0.34, -0.86] }];

    state.surfNoise = makeNoise2D(p.seed ^ 0x77aa);
    scene.fog = p.noAtm ? null : new THREE.FogExp2(sky.fog, isProxima ? 0.0024 : (p.id === "gliese-163-b" ? 0.0016 : (isKepler ? 0.0011 : (isFullPlanetKit ? 0.00145 : (p.gasGiant ? 0.0085 : 0.0032)))));

    // Configurar hasta 3 soles reales en el cielo del planeta según la arquitectura de su sistema
    var s1Cfg = stars[0] || {};
    var s2Cfg = stars[1] || null;
    var s3Cfg = stars[2] || null;

    var d1 = isProxima
      ? new THREE.Vector3(0.06, 0.24, -0.96).normalize()
      : new THREE.Vector3().fromArray(s1Cfg.skyPos || [0.38, 0.34, -0.86]).normalize();
    if (p.tidallyLocked && !isProxima) d1.y = 0.16; // Sol rojo/bajo eternamente cerca del terminador crepuscular
    d1.normalize();

    var d2 = s2Cfg ? new THREE.Vector3().fromArray(s2Cfg.skyPos || [0.46, 0.28, -0.84]).normalize() : new THREE.Vector3(0, -1, 0);
    var d3 = s3Cfg ? new THREE.Vector3().fromArray(s3Cfg.skyPos || [-0.34, 0.48, -0.81]).normalize() : new THREE.Vector3(0, -1, 0);

    var c1 = new THREE.Color((STAR_SKY[s1Cfg.type] || sky).sun);
    var c2 = s2Cfg ? new THREE.Color((STAR_SKY[s2Cfg.type] || sky).sun) : new THREE.Color(0x000000);
    var c3 = s3Cfg ? new THREE.Color((STAR_SKY[s3Cfg.type] || sky).sun) : new THREE.Color(0x000000);

    // Tamaño angular lógico según distancia (M-dwarfs y close binaries gigantes; planetas lejanos pequeños)
    var fluxScale = Math.max(0.32, Math.min(1.85, Math.sqrt(Math.max(0.05, p.flux))));
    var sz1 = (s1Cfg.skySize || 0.7) * (0.68 + fluxScale * 0.42);
    var sz2 = s2Cfg ? (s2Cfg.skySize || 0.45) * (s2Cfg.role && s2Cfg.role.indexOf("close") === 0 ? (0.68 + fluxScale * 0.42) : 1.0) : 0.0;
    var sz3 = s3Cfg ? (s3Cfg.skySize || 0.22) : 0.0;

    var atmStrength = p.noAtm ? 0.03 : (p.tidallyLocked ? 0.72 : 1.0);
    var galTint = new THREE.Color(gal.armColor || "#8fb4e8");

    var skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: p.noAtm ? new THREE.Color(0x010207) : new THREE.Color(sky.top) },
        uHor: { value: p.noAtm ? new THREE.Color(0x070a14) : new THREE.Color(sky.hor) },
        uAtm: { value: atmStrength },
        uSunCount: { value: stars.length },
        uSun1Dir: { value: d1.clone() }, uSun1Col: { value: c1 }, uSun1Rad: { value: 0.028 * sz1 },
        uSun2Dir: { value: d2.clone() }, uSun2Col: { value: c2 }, uSun2Rad: { value: 0.028 * sz2 },
        uSun3Dir: { value: d3.clone() }, uSun3Col: { value: c3 }, uSun3Rad: { value: 0.028 * sz3 },
        uGalTint: { value: galTint },
        uNebulaMix: { value: (gal.id === "lmc" || gal.id === "triangulum") ? 0.55 : 0.0 }
      },
      vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: [
        "uniform vec3 uTop, uHor, uSun1Dir, uSun1Col, uSun2Dir, uSun2Col, uSun3Dir, uSun3Col, uGalTint;",
        "uniform float uAtm, uSun1Rad, uSun2Rad, uSun3Rad, uNebulaMix;",
        "uniform int uSunCount;",
        "varying vec3 vD;",
        "vec3 addSun(vec3 dir, vec3 sDir, vec3 sCol, float angRad){",
        "  float a = acos(clamp(dot(dir, sDir), -1.0, 1.0));",
        "  float disk = smoothstep(angRad * 1.25, angRad * 0.75, a);",
        "  float corona = exp(-a / max(0.015, angRad * 2.8)) * 0.75;",
        "  float halo = exp(-a / 0.28) * 0.28;",
        "  return sCol * (disk * 3.4 + corona + halo);",
        "}",
        "void main(){",
        "  vec3 dir = normalize(vD);",
        "  float h = clamp(dir.y * 1.45 + 0.14, 0.0, 1.0);",
        "  vec3 atmCol = mix(uHor, uTop, pow(h, 0.7)) * uAtm;",
        // Banda galáctica sutil en el cielo alto o en mundos sin atmósfera
        "  float galPlane = abs(dir.y * 0.75 - dir.x * 0.45 + 0.12);",
        "  float galBand = exp(-galPlane * 7.5) * (0.28 + (1.0 - uAtm) * 0.55 + uNebulaMix * 0.45);",
        "  vec3 col = atmCol + uGalTint * galBand * 0.16;",
        "  if (uNebulaMix > 0.1) {",
        "    float neb = exp(-length(dir - normalize(vec3(-0.4, 0.48, -0.78))) * 3.2);",
        "    col += vec3(0.95, 0.35, 0.65) * neb * uNebulaMix * 0.42;",
        "  }",
        "  col += addSun(dir, normalize(uSun1Dir), uSun1Col, uSun1Rad);",
        "  if (uSunCount >= 2) col += addSun(dir, normalize(uSun2Dir), uSun2Col, uSun2Rad);",
        "  if (uSunCount >= 3) col += addSun(dir, normalize(uSun3Dir), uSun3Col, uSun3Rad);",
        "  gl_FragColor = vec4(col, 1.0);",
        "}"
      ].join("\n"),
      side: THREE.BackSide, depthWrite: false, fog: false
    });
    var skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1080, 40, 26), skyMat);
    worldRoot.add(skyMesh);
    if (p.id === "gliese-163-b") animData.cieloSigue = skyMesh; // 163 b mide 4 km: la cúpula sigue a la cámara o se ve desde fuera
    animData.skyMat = skyMat;
    animData.skyDualOrbit = (sys.binaryMode === "close" && stars.length >= 2);
    animData.skyBaseSun1 = d1.clone();
    animData.skyBaseSun2 = d2.clone();

    // Estrellas en el cielo alto (mucho más visibles si atmósfera fina / sin atmósfera / rotación síncrona)
    var starCount = p.noAtm ? 2200 : 1050;
    var skyStars = createStarfield(starCount, 820, 960, p.noAtm ? 1.65 : 1.25);
    skyStars.material.fog = false;
    skyStars.material.opacity = p.noAtm ? 0.62 : (p.tidallyLocked ? 0.44 : 0.26);
    worldRoot.add(skyStars);

    // Galaxia vecina gigantesca visible en el cielo de planetas extragalácticos (Sagitario, Nubes Magallanes, M33, M31)
    if (gal.id !== "milkyway") {
      var partner = DATA.findGalaxy(gal.skyPartner || "milkyway");
      var skyGal = createGalaxyObject(partner, gal.id === "sagittarius" ? 85 : 48, 0.85);
      skyGal.position.set(-280, 260, -480);
      skyGal.rotation.set(0.75, 0.35, -0.35);
      skyGal.traverse(function (o) { if (o.material) o.material.fog = false; });
      worldRoot.add(skyGal);
      addTag(partner.name.toUpperCase() + '<small>VISIBLE EN EL FIRMAMENTO</small>', "gold", skyGal, 22, null);
    }

    // Agujero Negro Supermasivo Sagitario A* visible en el cielo de sus mundos!
    // Glacies de Sagitario A dibuja su propio agujero en el sombreador del cielo (gliese_163d_mundo.js): no duplicar
    if (sys.binaryMode === "black_hole" && p.id !== "sgr-a-glacies") {
      var skyBH = createBlackHoleGroup(40, true, "Sagitario A* · Horizonte de Sucesos");
      skyBH.position.set(78, 210, -540);
      skyBH.rotation.set(0.28, -0.18, 0.14);
      skyBH.traverse(function (o) { if (o.material) o.material.fog = false; });
      worldRoot.add(skyBH);
    }

    // Arcos de Anillos Planetarios cruzando el cielo cuando el planeta tiene anillos!
    if (p.hasRings) {
      var ringSkyGeo = new THREE.RingGeometry(480, 760, 96);
      var rp = ringSkyGeo.attributes.position, ruv = ringSkyGeo.attributes.uv;
      for (var rki = 0; rki < rp.count; rki++) {
        var rkx = rp.getX(rki), rky = rp.getY(rki);
        ruv.setXY(rki, (Math.hypot(rkx, rky) - 480) / 280, 0.5);
      }
      var ringSky = new THREE.Mesh(ringSkyGeo, new THREE.MeshBasicMaterial({
        map: makeRingTexture(p.seed), transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false, opacity: 0.78
      }));
      ringSky.position.set(0, -18, 0);
      ringSky.rotation.set(1.15, 0.25, -0.3);
      worldRoot.add(ringSky);
    }

    // Lunas propias y planetas hermanos visibles en el cielo (arco natural con fases reales)
    if (p.moons && p.moons.length) {
      p.moons.forEach(function (mn, mi) {
        var mSky = new THREE.Mesh(
          new THREE.SphereGeometry(mn.name === "Luna" ? 11 : 9, 28, 20),
          new THREE.MeshStandardMaterial({ color: mn.color || 0xd4d0c8, roughness: 0.88, fog: false })
        );
        mSky.position.set(-165 + mi * 70, 112 + mi * 22, -135 + mi * 145);
        worldRoot.add(mSky);
        addTag(mn.name.toUpperCase() + '<small>LUNA EN EL CIELO</small>', "", mSky, 13, null);
      });
    }
    if (sys.planets.length > 1) {
      var shown = 0;
      sys.planets.forEach(function (sib, si) {
        if (sib.id === p.id || shown >= 3) return;
        shown++;
        var closeBoost = (sys.id === "trappist-1" || sys.id === "barnard") ? 2.1 : 1.0;
        var sibSz = (3.4 + (si % 3) * 1.4) * closeBoost;
        var sibM = new THREE.Mesh(
          new THREE.SphereGeometry(sibSz, 24, 18),
          new THREE.MeshStandardMaterial({ map: getPlanetTextures(sib).map, roughness: 0.72, fog: false })
        );
        sibM.position.set(-190 + shown * 75, 96 + shown * 24, -180 + shown * 110);
        worldRoot.add(sibM);
        addTag(sib.name + '<small>PLANETA HERMANO</small>', sib.habitable ? "hz" : "", sibM, sibSz + 2.5, function () {
          state.planetId = sib.id; setScale("surface");
        });
      });
    }

    // Luces direccionales físicas balanceadas con sombras suaves (sin deslumbramiento ni sobreexposición)
    if (isBioWorld && envTexUtopia) {
      scene.environment = envTexUtopia;
      if (renderer) renderer.toneMappingExposure = 0.78;
      if (bloomPass) { bloomPass.strength = 0.06; bloomPass.radius = 0.22; bloomPass.threshold = 1.45; }
    } else if (isCalidoArido && envTexUtopia) {
      scene.environment = envTexUtopia;
      if (renderer) renderer.toneMappingExposure = 0.86;
      if (bloomPass) { bloomPass.strength = 0.08; bloomPass.radius = 0.24; bloomPass.threshold = 1.35; }
    }
    var hemiL = new THREE.HemisphereLight(sky.hemiSky, sky.hemiGnd, p.noAtm ? 0.14 : (isKepler ? 1.4 : (isBioWorld ? 0.44 : (isCalidoArido ? 0.54 : 0.56)))); // Kepler: relleno para que el primer plano no quede a oscuras
    worldRoot.add(hemiL);
    var sunL1 = new THREE.DirectionalLight(c1, isKepler ? 1.28 : (isBioWorld ? 1.05 : (isCalidoArido ? 1.32 : 1.45)));
    sunL1.position.copy(d1).multiplyScalar(isFullPlanetKit ? 190 : 180);
    if (!p.gasGiant) {
      sunL1.castShadow = true;
      sunL1.shadow.mapSize.width = 2048;
      sunL1.shadow.mapSize.height = 2048;
      sunL1.shadow.camera.near = 10;
      sunL1.shadow.camera.far = 420;
      var sExt = isFullPlanetKit ? 135 : 95;
      sunL1.shadow.camera.left = -sExt;
      sunL1.shadow.camera.right = sExt;
      sunL1.shadow.camera.top = sExt;
      sunL1.shadow.camera.bottom = -sExt;
      sunL1.shadow.bias = -0.00045;
      sunL1.shadow.normalBias = 0.04;
    }
    worldRoot.add(sunL1);
    animData.skySunLights.push(sunL1);

    if (s2Cfg) {
      var sunL2 = new THREE.DirectionalLight(c2, isBioWorld ? 0.20 : (s2Cfg.role && s2Cfg.role.indexOf("close") === 0 ? 0.95 : 0.38));
      sunL2.position.copy(d2).multiplyScalar(180);
      worldRoot.add(sunL2);
      animData.skySunLights.push(sunL2);
    }

    // Superficie física según tipo de planeta (Hemisferio completo de horizonte a horizonte: 640×640m + faldón curvo y cordillera)
    var SIZE = 640;
    if (p.gasGiant) {
      // Mar volumétrico 3D ondulante de nubes ciclónicas iluminado por los soles del sistema (Kepler-47c / Gigantes)
      var isWG = p.planetClass === "water_cloud_giant" || p.planetClass === "ice_giant";
      var csMat = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: getPlanetTextures(p).map },
          uTime: { value: 0 },
          uSun1Col: { value: c1 },
          uSun1Dir: { value: d1.clone() },
          uSun2Col: { value: c2 },
          uSun2Dir: { value: d2.clone() },
          uSunCount: { value: stars.length },
          uDeepTint: { value: new THREE.Color(isWG ? 0x163e8c : 0x5c3a1e) }
        },
        vertexShader: [
          "uniform float uTime;",
          "varying vec2 vUv;",
          "varying float vWave;",
          "varying vec3 vW;",
          "void main(){",
          "  vUv = uv;",
          "  vec3 pos = position;",
          "  float w = sin(pos.x * 0.055 + uTime * 0.85) * cos(pos.y * 0.05 - uTime * 0.65) * 2.4",
          "          + sin((pos.x + pos.y) * 0.11 - uTime * 1.35) * 0.95;",
          "  pos.z += w;",
          "  vWave = w;",
          "  vec4 wp = modelMatrix * vec4(pos, 1.0);",
          "  vW = wp.xyz;",
          "  gl_Position = projectionMatrix * viewMatrix * wp;",
          "}"
        ].join("\n"),
        fragmentShader: [
          "uniform sampler2D uMap;",
          "uniform float uTime;",
          "uniform vec3 uSun1Col, uSun1Dir, uSun2Col, uSun2Dir, uDeepTint;",
          "uniform int uSunCount;",
          "varying vec2 vUv;",
          "varying float vWave;",
          "varying vec3 vW;",
          "void main(){",
          "  vec2 uvS = vec2(fract(vUv.x * 1.4 + uTime * 0.012), fract(vUv.y * 1.4 + sin(vUv.x * 6.28 + uTime * 0.2) * 0.02));",
          "  vec3 texC = texture2D(uMap, uvS).rgb;",
          "  float crest = clamp((vWave + 3.0) / 6.0, 0.0, 1.0);",
          "  vec3 col = mix(uDeepTint, texC * 1.15, 0.45 + 0.55 * crest);",
          "  col *= (0.55 + 0.55 * max(0.15, uSun1Dir.y)) * 1.05;",
          "  col += uSun1Col * pow(crest, 3.0) * 0.26;",
          "  if (uSunCount >= 2) col += uSun2Col * pow(crest, 2.5) * 0.20;",
          "  float distFade = exp(-length(vW.xz) * 0.0055);",
          "  gl_FragColor = vec4(col, 0.96 * distFade + 0.04);",
          "}"
        ].join("\n"),
        transparent: true
      });
      var clPlane = new THREE.Mesh(new THREE.PlaneGeometry(SIZE * 1.15, SIZE * 1.15, 84, 84), csMat);
      clPlane.rotation.x = -Math.PI / 2; clPlane.position.y = -7.5;
      worldRoot.add(clPlane);
      animData.cloudSeaMat = csMat;

      var puffGlow = isWG
        ? makeGlowTex("rgba(235,246,255,0.82)", "rgba(96,165,250,0.24)")
        : makeGlowTex("rgba(255,244,225,0.75)", "rgba(210,175,130,0.22)");
      for (var ci = 0; ci < 42; ci++) {
        var puff = new THREE.Sprite(new THREE.SpriteMaterial({
          map: puffGlow, transparent: true, opacity: 0.44, depthWrite: false
        }));
        puff.position.set((Math.random() - 0.5) * 190, -5.5 + Math.random() * 14, (Math.random() - 0.5) * 190);
        puff.scale.setScalar(20 + Math.random() * 32);
        worldRoot.add(puff);
        animData.clouds.push(puff);
      }

      spaceShip.visible = false;
      shipDocked = createSpaceShipMesh(2.2, true);
      shipDocked.position.set(0, 1.4, 0);
      worldRoot.add(shipDocked);
      addTag("HORIZONTE-I EN CRUCERO DE NUBES<small>[ESPACIO/Q] SUMERGIRSE EN CAPAS DE PRESIÓN · [E] ÓRBITA</small>", "gold", shipDocked, 3.8, function () { setScale("system"); });
      state.surfPos.set(0, 4.0, 14);
    } else {
      var SEG = (isGliese || isFrio) ? 2 : 152; // Gliese trae su propio suelo: este queda oculto
      var geo = p.id === "gliese-163-b" ? new THREE.PlaneGeometry(2048, 4096, 255, 511) : new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG); geo.rotateX(-Math.PI / 2); // 163 b: la rejilla de su altura (8 m), no el cuadro de 640 m del origen
      if (p.id === "gliese-163-b") geo.translate(0, 0, -2048); // cubre z -4096..0, donde están el cañón y la lava
      var pa = geo.attributes.position, cols = new Float32Array(pa.count * 3);
      var cOcean = isProxima
        ? new THREE.Color(0.08, 0.06, 0.05)
        : new THREE.Color(pal.ocean[0] / 255 * 0.65, pal.ocean[1] / 255 * 0.65, pal.ocean[2] / 255 * 0.78);
      var cSand = new THREE.Color(pal.high[0] / 255, pal.high[1] / 255, pal.high[2] / 255);
      var cLand = new THREE.Color(pal.land[0] / 255, pal.land[1] / 255, pal.land[2] / 255);
      if (p.starType === "M" && p.habitable && !p.isEarth && !isBioWorld) cLand.setRGB(0.38, 0.14, 0.12);
      if (isProxima) { cLand.setRGB(0.28, 0.20, 0.16); cSand.setRGB(0.32, 0.24, 0.19); }
      if (isGliese) cLand.setRGB(0.24, 0.54, 0.22);
      if (isKepler) { cLand.setRGB(0.26, 0.52, 0.25); cSand.setRGB(0.56, 0.58, 0.44); }
      if (isCalidoArido) { cLand.setRGB(0.76, 0.50, 0.28); cSand.setRGB(0.84, 0.64, 0.40); }
      var cRock = isProxima ? new THREE.Color(0.36, 0.25, 0.18) : (isCalidoArido ? new THREE.Color(0.62, 0.28, 0.16) : new THREE.Color(0.30, 0.31, 0.29));
      if (p.id === "gliese-163-b") { cLand.setRGB(0.07, 0.06, 0.06); cSand.setRGB(0.10, 0.08, 0.07); cRock.setRGB(0.05, 0.05, 0.05); } // basalto casi negro: el rojo lo pone la lava
      var cSnow = new THREE.Color(0.92, 0.96, 1.0);
      for (var i = 0; i < pa.count; i++) {
        var x = pa.getX(i), z = pa.getZ(i);
        var h = terrainY(x, z, p);
        pa.setY(i, h);
        var c = h < -1.0 ? ((isKepler && !(z < -60 && Math.abs(x) < 80)) ? cLand : cOcean) : (h < 0.6 ? cSand : (h < 7.5 ? cLand.clone().lerp(cRock, (h - 0.6) / 7.5) : cRock.clone().lerp(cSnow, (isCalidoArido || isProxima) ? 0.0 : Math.min(1, (h - 7.5) / 14))));
        if (isKepler) { // mezcla hacia el verde del disco en la franja exterior, con borde irregular
          var dCol = Math.max(Math.abs(x), Math.abs(z)) + (state.surfNoise(x * 0.02 + 3, z * 0.02 + 9, 3) - 0.5) * 30;
          var wCol = Math.min(1, Math.max(0, (dCol - 190) / 110)); wCol = wCol * wCol * (3 - 2 * wCol);
          if (Math.max(Math.abs(x), Math.abs(z)) > 305) wCol = 1;
          c = c.clone().lerp(new THREE.Color(0.16, 0.36, 0.22), wCol);
        }
        if (isKepler && h > 1.2) { // roca por pendiente: laderas empinadas se ven de piedra, no de hierba
          var sl = Math.max(Math.abs(terrainY(x + 1.5, z, p) - h), Math.abs(terrainY(x, z + 1.5, p) - h)) / 1.5;
          var rk = Math.min(1, Math.max(0, (sl - 0.35) / 0.55));
          c = c.clone().lerp(new THREE.Color(0.34, 0.31, 0.28), rk * 0.85);
        }
        cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
      }
      geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
      geo.computeVertexNormals();
      var surfBiome = p.planetClass === "lava_world" || p.id === "gliese-163-b" ? "volcanic_lava"
        : (p.planetClass === "ice_world" || p.flux < 0.34 ? "glacial_ice"
          : (p.noAtm || p.planetClass === "airless" || isProxima ? "rock_basalt"
            : (pal.dry || isCalidoArido ? "desert_ochre" : "temperate_rock")));
      var sPBR = getSurfacePBRTextures(surfBiome);
      var surfMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: sPBR.map,
        normalMap: sPBR.normalMap,
        normalScale: new THREE.Vector2(p.id === "gliese-163-b" ? 0.875 : (isKepler ? 0.35 : 1.75), p.id === "gliese-163-b" ? 0.875 : (isKepler ? 0.35 : 1.75)), // Kepler: el relieve fuerte del mapa genérico hacía un suelo de ondas
        roughnessMap: sPBR.roughMap,
        roughness: surfBiome === "glacial_ice" ? 0.42 : 0.92,
        metalness: surfBiome === "glacial_ice" ? 0.12 : 0.04
      }));
      surfMesh.receiveShadow = true;
      if (isKepler) { surfMesh.material.map = getKeplerGroundTexture(); surfMesh.material.normalMap = null; surfMesh.material.roughnessMap = null; surfMesh.material.roughness = 0.95; } // hierba y tierra a pie (sustituye temperate_rock)
      if (p.id === "gliese-163-b" && surfMesh.material.map) { // triplanar: la roca de las paredes ya no se estira desde arriba
        surfMesh.material.userData.tri = true;
        surfMesh.material.onBeforeCompile = function (sh) {
          sh.vertexShader = "varying vec3 vWP;\nvarying vec3 vWN;\n" + sh.vertexShader.replace("#include <worldpos_vertex>",
            "#include <worldpos_vertex>\n  vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);");
          sh.fragmentShader = "varying vec3 vWP;\nvarying vec3 vWN;\n" + sh.fragmentShader.replace("#include <map_fragment>",
            "vec3 bw = pow(abs(normalize(vWN)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);\n" +
            "  vec3 tri = texture2D(map, vWP.zy * 0.004).rgb * bw.x + texture2D(map, vWP.xz * 0.004).rgb * bw.y + texture2D(map, vWP.xy * 0.004).rgb * bw.z;\n" +
            "  diffuseColor *= vec4(tri, 1.0);");
        };
      }
      worldRoot.add(surfMesh);

      // Faldón de curvatura planetaria + cordillera de horizonte 360° (elimina el borde cuadrado desde cualquier altura)
      if (p.id === "gliese-163-b" && window.Gliese163B) { // 163 b: anillo más allá del borde de la rejilla (z -4096..0), apoyado en el borde del terreno
        var rg163 = new THREE.RingGeometry(2300, 3400, 160, 10); rg163.rotateX(-Math.PI / 2); rg163.translate(0, 0, -2048);
        var rp163 = rg163.attributes.position;
        for (var r163 = 0; r163 < rp163.count; r163++) {
          var dx163 = rp163.getX(r163), dz163 = rp163.getZ(r163) + 2048, rd = Math.hypot(dx163, dz163), ra = Math.atan2(dz163, dx163);
          // distancia al borde del rectángulo de la rejilla (x ±1024, z ±2048 desde su centro), en la misma dirección
          var cosA = Math.abs(Math.cos(ra)), senA = Math.abs(Math.sin(ra));
          var tBorde = Math.min(cosA > 1e-6 ? 1024 / cosA : Infinity, senA > 1e-6 ? 2048 / senA : Infinity);
          var dist = tBorde + 40 + (rd - 2300); // el anillo empieza 40 m fuera del borde y se ensancha hacia fuera
          rp163.setX(r163, Math.cos(ra) * dist); rp163.setZ(r163, -2048 + Math.sin(ra) * dist);
          var rm = Math.sin(ra * 11 + p.seed) * 30 + Math.cos(ra * 23) * 18 + Math.sin(ra * 5) * 40 + Math.sin(ra * 37 + rd * 0.01) * 8; // cresta irregular
          var baseAnillo = -200, cima = 40 + rm, tAnillo = Math.min(1, Math.max(0, (dist - tBorde - 40) / 300)), suave = tAnillo * tAnillo * (3 - 2 * tAnillo); // faldón: la base queda bajo el mínimo del terreno
          rp163.setY(r163, baseAnillo + (cima - baseAnillo) * suave);
        }
        rg163.computeVertexNormals();
        var anillo163 = new THREE.Mesh(rg163, new THREE.MeshStandardMaterial({ color: 0x2a2220, roughness: 0.95, metalness: 0.02, side: THREE.DoubleSide, flatShading: false }));
        worldRoot.add(anillo163);
      } else {
      var hRingGeo = new THREE.RingGeometry(280, 720, 96, 12);
      hRingGeo.rotateX(-Math.PI / 2);
      var hrPos = hRingGeo.attributes.position;
      for (var hi = 0; hi < hrPos.count; hi++) {
        var hx = hrPos.getX(hi), hz = hrPos.getZ(hi);
        var hd = Math.hypot(hx, hz);
        var ha = Math.atan2(hz, hx);
        var mtn = Math.sin(ha * 11 + p.seed) * 14 + Math.cos(ha * 23 - p.seed * 0.5) * 9 + Math.sin(ha * 5) * 18;
        var band = Math.max(0, Math.min(1, (hd - 280) / 140));
        var curveDrop = -Math.pow(Math.max(0, hd - 340) / 160, 2.0) * 16.0;
        var ridgeEnv = Math.sin(Math.min(1, (hd - 280) / 260) * Math.PI);
        hrPos.setY(hi, -0.8 + (Math.max(0, 18 + mtn) * ridgeEnv * band) + curveDrop);
      }
      hRingGeo.computeVertexNormals();
      var horizonRing = new THREE.Mesh(hRingGeo, new THREE.MeshStandardMaterial({
        color: isProxima ? 0x3b2a20 : (isCalidoArido ? 0xa65a34 : (isBioWorld ? 0x355c3c : cLand.clone().lerp(cRock, 0.45))),
        roughness: 0.94,
        metalness: 0.02,
        side: THREE.DoubleSide
      }));
      horizonRing.receiveShadow = false;
      worldRoot.add(horizonRing);
      }

      // Ríos de lava incandescente en mundos volcánicos (Sgr A* Ignis, Barnard d)
      if (p.planetClass === "lava_world") {
        var lavaMat = new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 } },
          vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
          fragmentShader: [
            "uniform float uTime; varying vec3 vW;",
            "void main(){",
            "  float f1 = sin(vW.x * 0.28 + uTime * 0.7) * cos(vW.z * 0.26 - uTime * 0.55);",
            "  float f2 = sin((vW.x - vW.z) * 0.55 + uTime * 1.1) * 0.5 + 0.5;",
            "  float crust = smoothstep(-0.2, 0.65, f1 * 0.6 + f2 * 0.4);",
            "  vec3 col = mix(vec3(0.18, 0.04, 0.02), vec3(1.0, 0.36, 0.04), crust);",
            "  col = mix(col, vec3(1.0, 0.88, 0.36), pow(crust, 3.0));",
            "  gl_FragColor = vec4(col * 1.45, 0.96);",
            "}"
          ].join("\n"),
          transparent: true
        });
        var lavaPlane = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), lavaMat);
        lavaPlane.rotation.x = -Math.PI / 2; lavaPlane.position.y = -0.35;
        worldRoot.add(lavaPlane);
        animData.waterMat = lavaMat;
      }

      // Agua líquida (con reflejo especular de 1 ó 2 soles!) o manto glacial si planeta muy frío; los kits curados traen sus propios ríos/lagos/oasis
      if (!pal.dry && !p.noAtm && p.planetClass !== "lava_world" && !isFullPlanetKit) {
        var icy = p.flux < 0.34;
        if (icy) {
          var ice = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.22, metalness: 0.1 }));
          ice.rotation.x = -Math.PI / 2; ice.position.y = 0.05; worldRoot.add(ice);
        } else {
          var wMat = new THREE.ShaderMaterial({
            uniforms: {
              uTime: { value: 0 },
              uDeep: { value: new THREE.Color(pal.ocean[0] / 255 * 0.55, pal.ocean[1] / 255 * 0.65, pal.ocean[2] / 255 * 0.85) },
              uSun1Col: { value: c1 }, uSun1Dir: { value: d1.clone() },
              uSun2Col: { value: c2 }, uSun2Dir: { value: d2.clone() },
              uSunCount: { value: stars.length }
            },
            vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
            fragmentShader: [
              "uniform float uTime; uniform vec3 uDeep, uSun1Col, uSun1Dir, uSun2Col, uSun2Dir; uniform int uSunCount; varying vec3 vW;",
              "void main(){",
              "  float w1 = sin(vW.x*0.35 + uTime*1.4) * cos(vW.z*0.32 - uTime*1.1);",
              "  float w2 = sin((vW.x+vW.z)*0.7 - uTime*2.1) * 0.5;",
              "  vec3 N = normalize(vec3((w1+w2)*0.08, 1.0, (w1-w2)*0.08));",
              "  vec3 V = normalize(cameraPosition - vW);",
              "  vec3 H1 = normalize(normalize(uSun1Dir) + V);",
              "  float spec1 = pow(max(dot(N, H1), 0.0), 88.0);",
              "  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);",
              "  vec3 col = mix(uDeep, uSun1Col * 0.62, fres * 0.55) + uSun1Col * spec1 * 1.45;",
              "  if (uSunCount >= 2) {",
              "    vec3 H2 = normalize(normalize(uSun2Dir) + V);",
              "    float spec2 = pow(max(dot(N, H2), 0.0), 75.0);",
              "    col += uSun2Col * spec2 * 1.15;",
              "  }",
              "  gl_FragColor = vec4(col, 0.86);",
              "}"
            ].join("\n"),
            transparent: true
          });
          var water = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), wMat);
          water.rotation.x = -Math.PI / 2; water.position.y = 0.0;
          worldRoot.add(water);
          animData.waterMat = wMat;
        }
      }

      // Rocas PBR fracturadas realistas (omitir en planetas con kit completo Blender GLB+LOD para cero duplicación ni cajas)
      var rnd = mulberry(p.seed ^ 0xbeef), dummy = new THREE.Object3D();
      var rockCount = isFullPlanetKit || p.id === "gliese-163-b" ? 0 : (p.name === "K2-18 b" ? 35 : 220);
      var rockGeo = makeCraggyRockGeo(p.seed);
      var rockTint = surfBiome === "glacial_ice" ? 0xcbe4ff : (surfBiome === "desert_ochre" ? 0xd9a77e : (surfBiome === "volcanic_lava" ? 0x3b3534 : 0xa8a29e));
      var rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({
        color: rockTint,
        map: sPBR.rockMap,
        normalMap: sPBR.rockNormal,
        normalScale: new THREE.Vector2(1.85, 1.85),
        roughness: surfBiome === "glacial_ice" ? 0.35 : 0.92,
        metalness: 0.08
      }), Math.max(1, rockCount));
      var rpPlaced = 0, rGuard = 0;
      while (rpPlaced < rockCount && rGuard++ < 900) {
        var rx = (rnd() - 0.5) * 520, rz = (rnd() - 0.5) * 520;
        if (Math.hypot(rx, rz) < 12) continue;
        var rh = terrainY(rx, rz, p);
        if (p.name === "K2-18 b" && rh < -0.5) continue;
        var sc = 0.35 + rnd() * 1.7;
        dummy.position.set(rx, Math.max(rh, -0.3) + sc * 0.25, rz);
        dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
        dummy.scale.set(sc, sc * (0.6 + rnd() * 0.6), sc);
        dummy.updateMatrix(); rocks.setMatrixAt(rpPlaced++, dummy.matrix);
      }
      rocks.count = rpPlaced;
      if (rockCount > 0) worldRoot.add(rocks);

      if (p.habitable && !p.noAtm && p.name !== "K2-18 b" && !isFullPlanetKit && p.flux >= 0.42 && p.flux <= 1.38) {
        var floraCol = p.starType === "M" ? 0x621c18 : (p.starType === "K" ? 0x4b6a2c : 0x2a6636);
        var flora = new THREE.InstancedMesh(
          new THREE.ConeGeometry(0.55, 2.4, 6),
          new THREE.MeshStandardMaterial({ color: floraCol, roughness: 0.88 }),
          260
        );
        var pl = 0, gd = 0;
        while (pl < 260 && gd++ < 1400) {
          var fx = (rnd() - 0.5) * 500, fz = (rnd() - 0.5) * 500, fh = terrainY(fx, fz, p);
          if (fh < 0.6 || fh > 14.5 || Math.hypot(fx, fz) < 11) continue;
          dummy.position.set(fx, fh + 0.95, fz);
          dummy.rotation.set((rnd() - 0.5) * 0.25, rnd() * 3, (rnd() - 0.5) * 0.25);
          var fs = 0.7 + rnd() * 1.4; dummy.scale.set(fs, fs, fs); dummy.updateMatrix();
          flora.setMatrixAt(pl++, dummy.matrix);
        }
        flora.count = pl; worldRoot.add(flora);
      }

      spaceShip.visible = false;
      shipDocked = createSpaceShipMesh(2.2, true);
      var sy = Math.max(0.2, terrainY(0, 0, p));
      if (isFrio) {
        var nvF = window.Gliese163D.NAVE;
        shipDocked.position.set(nvF.x, window.Gliese163D.PISTA.y + 1.6, nvF.z);
        shipDocked.rotation.y = nvF.rot;
      } else if (isGliese) {
        shipDocked.position.set(-24.0, sy + 1.6, 58.0);
        shipDocked.rotation.y = -0.35;
      } else if (isProxima) {
        var prX = typeof window.ProximaRiverX === "function" ? window.ProximaRiverX(120) : 0;
        var prY = Math.max(0.2, terrainY(prX + 14, 120, p));
        shipDocked.position.set(prX + 14, prY + 1.8, 120);
        shipDocked.rotation.y = 0.28;
      } else if (isCalidoArido) {
        shipDocked.position.set(16, sy + 1.6, 26);
        shipDocked.rotation.y = -0.45;
      } else if (isKepler) {
        shipDocked.position.set(-32.0, sy + 1.6, 52.0);
        shipDocked.rotation.y = -0.35;
      } else {
        shipDocked.position.set(0, sy + 1.8, 0);
      }
      worldRoot.add(shipDocked);
      if (!vuelo) addTag("NAVE HORIZONTE-I<small>ACÉRCATE Y PULSA [E] PARA DESPEGAR</small>", "gold", shipDocked, 3.6, function () { setScale("system"); });
      if (isFrio) {
        var iniF = window.Gliese163D.INICIO;
        state.surfPos.set(iniF.x, window.Gliese163D.altura(iniF.x, iniF.z) + 1.85, iniF.z);
      } else if (isGliese) {
        state.surfPos.set(8.0, sy + 2.0, 64.0);
      } else if (isProxima) {
        var pLookX = typeof window.ProximaRiverX === "function" ? window.ProximaRiverX(132) : 0;
        state.surfPos.set(pLookX, 11.5, 132.0);
      } else if (isCalidoArido) {
        state.surfPos.set(-2.0, sy + 5.2, 42.0);
      } else if (isKepler) {
        state.surfPos.set(-10.0, sy + 2.0, 56.0);
      } else {
        state.surfPos.set(0, sy, 16);
      }
    }
    state.surfYaw = isGliese ? 0.14 : (isProxima ? 0.04 : (isCalidoArido ? 0.05 : (isKepler ? -0.15 : 0.0)));
    state.surfPitch = isProxima ? -0.09 : (isFullPlanetKit ? -0.02 : 0.04);
    if (PRUEBA_PIE) { // shortcut: y se queda la del punto por defecto, no la del terreno en x, z
      var pq = new URLSearchParams(location.search);
      if (pq.has("x")) state.surfPos.x = parseFloat(pq.get("x"));
      if (pq.has("z")) state.surfPos.z = parseFloat(pq.get("z"));
      if (pq.has("yaw")) state.surfYaw = parseFloat(pq.get("yaw"));
      if (pq.has("pitch")) state.surfPitch = parseFloat(pq.get("pitch"));
    }

    // Relámpagos volumétricos 3D azul-violeta en atmósferas tormentosas (Kepler-47c, Júpiter, Saturno, K2-18 b, Venus)
    if (p.hasLightning && !p.noAtm) {
      var stLight = new THREE.PointLight(0x818cf8, 0.0, 180, 1.5);
      stLight.position.set(0, 26, -40);
      worldRoot.add(stLight);
      animData.stormLight = stLight;
      animData.lightningTimer = 1.2;

      for (var lb = 0; lb < 2; lb++) {
        var bPts = [];
        for (var bs = 0; bs < 9; bs++) bPts.push(new THREE.Vector3(0, 30 - bs * 4.2, 0));
        var boltLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(bPts),
          new THREE.LineBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.0 })
        );
        worldRoot.add(boltLine);
        animData.lightningBolts.push({ line: boltLine, life: 0 });
      }
    }
    if (window.PlanetCivilizations) {
      var civBuilder = window.PlanetCivilizations[p.id] || window.PlanetCivilizations._default;
      if (typeof civBuilder === "function") {
        var civGrp = new THREE.Group();
        civGrp.name = "planet-civ-" + p.id;
        var getH = function (x, z) { return terrainY(x, z, p); };
        try {
          civBuilder(civGrp, THREE, p, getH);
          // Activar sombras suaves y reflejos HDRI PBR en todas las mallas de la civilización
          civGrp.traverse(function (obj) {
            if (obj.isMesh) {
              if (obj.material && !obj.material.transparent) {
                obj.castShadow = true;
                obj.receiveShadow = true;
              } else if (obj.material && obj.material.transparent) {
                obj.receiveShadow = true;
              }
              if (obj.material && typeof obj.material.envMapIntensity === "number") {
                var targetEnv = isSolarpunkUtopia ? 0.45 : (isProxima ? 0.35 : 0.70);
                if (obj.material.envMapIntensity > targetEnv) obj.material.envMapIntensity = targetEnv;
              }
            }
          });
          worldRoot.add(civGrp);
          // Un planeta puede traer su propia luz y cielo (hoy solo el trozo de prueba de Gliese 667 C c)
          if (civGrp.userData && typeof civGrp.userData.ajustarEscena === "function" && surfMesh) {
            civGrp.userData.ajustarEscena({
              scene: scene, camera: camera, renderer: renderer, composer: composer, bloomPass: bloomPass, worldRoot: worldRoot,
              skyMesh: skyMesh, skyStars: skyStars, sun: sunL1, sunDir: d1, hemi: hemiL, surfMesh: surfMesh,
              vigente: function () { return civGrp.parent === worldRoot; }
            });
          }
          if (civGrp.userData && typeof civGrp.userData.update === "function") {
            animData.civUpdate = civGrp.userData.update;
            animData.mundo = civGrp.userData;
          }
          if (civGrp.userData && typeof civGrp.userData.getWalkHeight === "function") {
            animData.getWalkHeight = civGrp.userData.getWalkHeight;
          }
          if (civGrp.userData && typeof civGrp.userData.getNearbyPortal === "function") {
            animData.getNearbyPortal = civGrp.userData.getNearbyPortal;
          }
          // Carga real del modelo 3D de Blender (utopia_ciudad.glb) cuando se sirve por http://localhost (INICIAR_JUEGO_HD.bat)
          if (isSolarpunkUtopia && THREE.GLTFLoader && window.location && window.location.search.indexOf("glb=1") >= 0) {
            try {
              var gltfLoader = new THREE.GLTFLoader();
              var glbUrl = "assets/blender/utopia/utopia_ciudad.glb?v=10";
              gltfLoader.load(glbUrl, function (gltf) {
                if (!worldRoot || state.scale !== "surface" || (getSelectedPlanet() && getSelectedPlanet().id !== "gliese-667-c-c")) return;
                var bModel = gltf.scene;
                bModel.name = "blender-utopia-glb";
                // Escala 1:10 de Blender -> encajar limpiamente sobre el valle del juego
                bModel.scale.setScalar(0.55);
                bModel.position.set(0, -0.35, -6);
                bModel.traverse(function (child) {
                  if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                    if (child.material) {
                      var mArr = Array.isArray(child.material) ? child.material : [child.material];
                      mArr.forEach(function (mm) {
                        if (!mm) return;
                        if (typeof mm.envMapIntensity === "number") mm.envMapIntensity = 0.40;
                        if (typeof mm.emissiveIntensity === "number" && mm.emissiveIntensity > 0.7) mm.emissiveIntensity = 0.7;
                      });
                    }
                  }
                });
                worldRoot.add(bModel);
                // Ocultar arquitectura procedural duplicada conservando cielo/soles/río/animaciones
                civGrp.visible = false;
                if (gltf.animations && gltf.animations.length && THREE.AnimationMixer) {
                  var mixer = new THREE.AnimationMixer(bModel);
                  gltf.animations.forEach(function (clip) { mixer.clipAction(clip).play(); });
                  animData.glbMixer = mixer;
                }
                showMomentary("🏗️ Modelo 3D de Blender HD Cargado", "utopia_ciudad.glb con reflejos HDRI, sombras suaves y Bloom");
              }, undefined, function () {
                // Silencioso: se mantiene la escena PBR WebGL HD
              });
            } catch (_) {}
          }
        } catch (err) {
          console.warn("[PlanetCivilizations]", p.id, err);
        }
      }
    }
    if (window.PlanetGameplay && typeof window.PlanetGameplay.initPlanet === "function") {
      window.PlanetGameplay.initPlanet({
        planet: p,
        system: sys,
        galaxy: gal,
        scene: scene,
        worldRoot: worldRoot,
        camera: camera,
        shipDocked: shipDocked,
        terrainY: (civGrp && civGrp.userData.altura) || terrainY,
        libre: civGrp && civGrp.userData.libre,
        addTag: addTag,
        surfPos: state.surfPos,
        getSurfYaw: function () { return state.surfYaw; }
      });
    }
  }

  /* ==================== TRANSICIONES, SALTO HIPERESPACIAL Y PROXIMIDAD ==================== */
  // Salto visual sin corte: estelas sobre la escena actual (fondo transparente), sin pantalla negra
  var _hopStars = null;
  function drawHopStreaks(k) {
    var can = dom.warpCanvas;
    if (!can) return;
    if (k <= 0.001) { can.classList.remove("show"); can.style.background = ""; return; }
    can.style.background = "transparent";
    var par = can.parentElement || can.parentNode;
    var w = (par && par.clientWidth) || window.innerWidth || 1280;
    var h = (par && par.clientHeight) || window.innerHeight || 720;
    if (can.width !== w) can.width = w;
    if (can.height !== h) can.height = h;
    var ctx = can.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    can.classList.add("show");
    if (!_hopStars) {
      _hopStars = [];
      for (var i = 0; i < 320; i++) _hopStars.push({ x: (Math.random() - 0.5) * w * 1.5, y: (Math.random() - 0.5) * h * 1.5, z: Math.random() * 1100 + 80 });
    }
    var spd = 30 + 160 * k;
    ctx.globalAlpha = k;
    for (var j = 0; j < _hopStars.length; j++) {
      var st = _hopStars[j], oz = st.z;
      st.z -= spd;
      if (st.z <= 10) { st.z = 1100; oz = 1100; }
      ctx.strokeStyle = j % 3 === 0 ? "rgba(94,234,212,0.95)" : "rgba(219,234,254,0.95)";
      ctx.lineWidth = (1 + (1 - st.z / 1100) * 2.4) * (0.6 + 0.8 * k);
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + (st.x / oz) * 380, h * 0.5 + (st.y / oz) * 380);
      ctx.lineTo(w * 0.5 + (st.x / st.z) * 380, h * 0.5 + (st.y / st.z) * 380);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Salto sin corte: acelera en la escena del sistema, cambia a la galaxia a mitad de las estelas y sigue
  // target: { kind: "system", sys } desde un sistema, o { kind: "galaxy", gal } desde una galaxia
  function startHop(target) {
    if (!state.pilotMode || state.entrySeq || state.warpActive || state.travel) return false;
    if (target.kind === "system" ? state.scale !== "system" : (state.scale !== "galaxy" && state.scale !== "system")) return false;
    _hopStars = null;
    state.travel = { kind: "hop", target: target, t: 0, dur: 2.4, switched: false };
    state.autoEnterCooldown = 8;
    state.shipSpeed = 0;
    state.scrollThrust = 0;
    var nombre = target.kind === "system" ? target.sys.name : target.gal.name;
    showMomentary("🛰️ Rumbo a " + nombre, "Salto continuo · llegada automática");
    return true;
  }

  // Vuelo continuo en el grupo local hasta una galaxia
  function flyToGalaxy(gal) {
    if (!state.pilotMode || state.scale !== "localgroup" || state.entrySeq || state.warpActive || state.travel) return false;
    var gp = gal.pos, dist = state.shipPos.distanceTo(_travT.set(gp[0], gp[1], gp[2]));
    state.travel = { kind: "galaxy", gal: gal, t: 0, dur: Math.min(6, Math.max(1.6, dist / 60)), from: state.shipPos.clone() };
    state.autoEnterCooldown = 8;
    state.shipSpeed = 0;
    state.scrollThrust = 0;
    showMomentary("🛰️ Rumbo a " + gal.name, "Vuelo continuo entre galaxias · llegada automática");
    return true;
  }

  // Vuelo continuo por la galaxia hasta un sistema (sin salto): al llegar se entra en el sistema
  function flyToSystem(sys) {
    if (!state.pilotMode || state.scale !== "galaxy" || state.entrySeq || state.warpActive || state.travel) return false;
    var gpD = sys.galPos, distD = state.shipPos.distanceTo(_travT.set(gpD[0], gpD[1], gpD[2]));
    state.travel = { kind: "system", sys: sys, t: 0, dur: Math.min(6, Math.max(1.2, distD / 60)), from: state.shipPos.clone() };
    state.autoEnterCooldown = 8;
    state.shipSpeed = 0;
    state.scrollThrust = 0;
    showMomentary("🛰️ Rumbo a " + sys.name, "Vuelo continuo por la galaxia · llegada automática");
    return true;
  }

  // Vuelo continuo por el sistema hasta un planeta (sin salto): la nave se desliza y al llegar entra en la atmósfera
  var _travT = new THREE.Vector3(), _travD = new THREE.Vector3(), _travEnd = new THREE.Vector3();
  function flyToPlanetInSystem(p, entrar) {
    if (!state.pilotMode || state.scale !== "system" || state.entrySeq || state.warpActive || !animData.planetMeshes[p.id]) return false;
    state.travel = { planet: p, t: 0, dur: 4.5, from: state.shipPos.clone(), entrar: entrar !== false };
    state.autoEnterCooldown = 6;
    state.shipSpeed = 0;
    state.scrollThrust = 0;
    showMomentary("🛰️ Viajando a " + p.name, "Vuelo continuo por el sistema solar · llegada automática");
    return true;
  }

  function focusOnPlanet(p) {
    if (!p || !animData.planetMeshes[p.id]) return;
    scene.updateMatrixWorld(true);
    var wp = new THREE.Vector3();
    animData.planetMeshes[p.id].getWorldPosition(wp);
    state.orbTarget.copy(wp);
    state.orbDist = 13;
    if (state.pilotMode && state.scale === "system") {
      state.shipPos.set(wp.x + 8, wp.y + 4, wp.z + 13);
      state.shipYaw = Math.atan2(state.shipPos.x - wp.x, state.shipPos.z - wp.z);
      state.shipPitch = -0.14;
      state.shipSpeed = 0;
    }
  }

  // prueba (sin efecto si no está): ?prueba=pie salta la bajada y arranca a pie; x, z, yaw y pitch opcionales
  var PRUEBA_PIE = new URLSearchParams(location.search).get("prueba") === "pie";
  function esPilotable(p) { return !PRUEBA_PIE && !!(p && window.VueloPlaneta && window.VueloPlaneta.PLANETAS[p.id]); }
  function cerrarVuelo() { if (vuelo) { var propio = vuelo.propio; vuelo.cerrar(); vuelo = null; if (propio) dom.canvas.style.filter = ""; } }

  /** cruce de la atmósfera y vuelo hasta el suelo a los mandos del jugador */
  function iniciarVuelo(planet, precargado) {
    // la altura de 163 b llega async: el vuelo llama a construir() y necesita el relieve ya cargado
    if (planet.id === "gliese-163-b" && window.Gliese163B && !precargado) { window.Gliese163B.precargar().then(function () { iniciarVuelo(planet, true); }); return; }
    cerrarVuelo();
    state.galaxyId = planet.galaxyId || state.galaxyId; state.systemId = planet.systemId || state.systemId; state.planetId = planet.id;
    state.cutawayMode = false; state.scrollThrust = 0; state.shipSpeed = 0; state.nearbyAction = null;
    if (dom.catDrawer) dom.catDrawer.classList.add("closed");
    if (dom.entryPlasma) dom.entryPlasma.classList.remove("vacuum");
    playEntryAudio(false, false);
    dom.canvas.style.filter = planet.esLuna ? "none" : dom.canvas.style.filter; // la Luna va sin el filtro de oscurecer del lienzo
    vuelo = window.VueloPlaneta.iniciar({
      THREE: THREE, id: planet.id, nombre: planet.name, state: state, camera: camera, renderer: renderer, dom: dom, entorno: scene.environment,
      teclas: function () { return keys; }, crearNave: createSpaceShipMesh, aviso: showMomentary,
      construir: function () {
        setScale("surface", { silent: true, vuelo: true });
        shipDocked.userData.anillo.visible = false;
        return { mundo: animData.mundo, nave: shipDocked, raiz: worldRoot };
      },
      espacio: function () {
        var m = state.scale === "system" && animData.planetMeshes[planet.id]; if (!m) return null;
        return { pos: m.getWorldPosition(new THREE.Vector3()), radio: animData.planetEntries[planet.id].pr, nave: spaceShip };
      },
      golpe: function () { playEntryAudio(false, false); },
      orbita: function () { if (planet.esLuna) despegarDeLuna(); else startAtmosphericTakeoff(); }, pisar: function () { notifyState(); }
    });
  }

  /** al despegar de la Luna: la nave vuelve a órbita lunar dentro del sistema solar */
  function despegarDeLuna() {
    cerrarVuelo();
    state.travel = null; state.shipSpeed = 0; state.scrollThrust = 0;
    var m = animData.planetMeshes.luna;
    if (m) {
      // la nave se aleja de la Luna en la dirección contraria a la Tierra, fuera de su radio de entrada
      var c = m.getWorldPosition(new THREE.Vector3()), tierra = m.parent ? m.parent.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
      var away = c.clone().sub(tierra); if (away.lengthSq() < 1e-9) away.set(1, 0, 0); away.normalize();
      var pos = c.clone().addScaledVector(away, 12); pos.y += 1;
      state.shipPos.copy(pos); state.shipYaw = Math.atan2(away.x, away.z); state.shipPitch = -0.1;
      state.autoEnterCooldown = 8; // no volver a entrar en la Tierra al despegar
    }
    showMomentary("🛰️ Órbita lunar", "De vuelta en el sistema solar");
  }

  function startAtmosphericEntry(planet) {
    if (!planet || state.entrySeq || state.warpActive || (vuelo && vuelo.cruzando())) return;
    if (esPilotable(planet)) { iniciarVuelo(planet); return; }
    state.planetId = planet.id;
    state.cutawayMode = false;
    state.scrollThrust = 0;
    state.shipSpeed = 0;
    if (dom.catDrawer) dom.catDrawer.classList.add("closed");

    var pPos = new THREE.Vector3();
    var ent = animData.planetEntries[planet.id];
    var pr = ent ? ent.pr : 2.5;
    if (animData.planetMeshes[planet.id]) {
      scene.updateMatrixWorld(true);
      animData.planetMeshes[planet.id].getWorldPosition(pPos);
    }
    var appDir = camera.position.clone().sub(pPos);
    if (appDir.lengthSq() < 0.01) appDir.set(0.5, 0.35, 0.8);
    appDir.normalize();

    var sky = (planet.id === "gliese-667-c-c")
      ? { hor: 0xbfe8fa }
      : (planet.id === "proxima-centauri-b" ? { hor: 0xd0834e } : (STAR_SKY[planet.starType] || STAR_SKY.G));
    var mistHex = planet.noAtm ? "#060b18" : (planet.planetClass === "water_cloud_giant" ? "#dbeafe" : ("#" + new THREE.Color(sky.hor).getHexString()));
    if (dom.entryMist) dom.entryMist.style.background = mistHex;
    if (dom.entryPlasma) dom.entryPlasma.classList.toggle("vacuum", !!planet.noAtm);
    if (dom.entryFx) dom.entryFx.classList.add("show");

    playEntryAudio(!!planet.noAtm, false);
    state.entrySeq = {
      mode: "enter",
      planet: planet,
      t: 0,
      dur: planet.id === "proxima-centauri-b" ? 6.2 : 4.6,
      switched: false,
      pr: pr,
      appDir: appDir,
      startCamDist: Math.max(pr + 4.5, Math.min(pr + 14, camera.position.distanceTo(pPos))),
      landY: 0.2
    };
  }

  function startAtmosphericTakeoff() {
    if (state.scale !== "surface" || state.entrySeq || state.warpActive || (vuelo && vuelo.cruzando())) return;
    var desde = vuelo ? { x: camera.position.x, z: camera.position.z } : { x: 0, z: 16 }; cerrarVuelo();
    var p = getSelectedPlanet();
    var sky = STAR_SKY[(p && p.starType) || "G"] || STAR_SKY.G;
    if (dom.entryMist) dom.entryMist.style.background = (p && p.noAtm) ? "#050914" : ("#" + new THREE.Color(sky.top).getHexString());
    if (dom.entryPlasma) dom.entryPlasma.classList.add("vacuum");
    if (dom.entryFx) dom.entryFx.classList.add("show");
    playEntryAudio(true, true);
    state.entrySeq = {
      mode: "takeoff",
      planet: p,
      t: 0,
      dur: 2.6,
      switched: false,
      startY: camera.position.y, desde: desde
    };
  }

  function setScale(newScale, opts) {
    if (!(opts && opts.hop)) drawHopStreaks(0); // un cambio de escena manual no deja estelas congeladas
    if (newScale === "surface" && !getSelectedPlanet()) newScale = "system";
    if (newScale === "surface" && !(opts && (opts.vuelo || opts.aPie)) && esPilotable(getSelectedPlanet())) { iniciarVuelo(getSelectedPlanet()); return; }
    if (!(opts && opts.vuelo)) cerrarVuelo();
    if (newScale !== "system") state.cutawayMode = false;
    state.scale = newScale;
    state.travel = null;
    state.autoEnterCooldown = 3.2;
    state.scrollThrust = 0;
    state.surfScrollVel = 0;
    if (dom.catDrawer) dom.catDrawer.classList.add("closed");
    if (dom.btnCutaway) dom.btnCutaway.classList.toggle("active", !!(state.cutawayMode && newScale === "system"));
    dom.root.querySelectorAll("[data-scale]").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-scale") === newScale);
    });
    var curP = getSelectedPlanet();
    state.surfFlightMode = (newScale === "surface" && curP && curP.id === "proxima-centauri-b");
    if (dom.btnFlight) {
      dom.btnFlight.style.display = (newScale === "surface" && curP && !curP.gasGiant && !vuelo) ? "inline-flex" : "none";
      dom.btnFlight.textContent = state.surfFlightMode ? "🥾 Aterrizar" : "🚀 Volar";
      dom.btnFlight.classList.toggle("active", state.surfFlightMode);
    }
    dom.btnLand.textContent = newScale === "surface" ? "🚀 Despegar a Órbita" : (curP && curP.gasGiant ? "🛩️ Nubes" : "🚀 Entrar");
    dom.reticle.classList.toggle("show", state.pilotMode || newScale === "surface");

    if (newScale === "localgroup") buildLocalGroupScene();
    else if (newScale === "galaxy") buildGalaxyScene();
    else if (newScale === "system") buildSolarSystemScene();
    else if (newScale === "surface") buildSurfaceScene();

    renderCatalog();
    renderDetail();
    notifyState();
    if (!(opts && opts.silent)) {
      var pNow = getSelectedPlanet(), sNow = getSelectedSystem(), gNow = getSelectedGalaxy();
      if (newScale === "surface" && pNow) {
        showMomentary((pNow.gasGiant ? "🛩️ Inmersión en " : "🥾 Aterrizaje en ") + pNow.name, "Nave «Horizonte-I» estacionada · Usa scroll o WASD para explorar");
      } else if (newScale === "system" && sNow) {
        showMomentary("☀️ " + sNow.name, "Acércate con scroll o W a cualquier planeta para atravesar su atmósfera");
      } else if (newScale === "galaxy" && gNow) {
        showMomentary("🌌 " + gNow.name, "Vuela hacia cualquier sistema o Sagitario A* para entrar");
      } else if (newScale === "localgroup") {
        showMomentary("🌀 Grupo Local (6 Galaxias)", "Vuela o haz scroll hacia una galaxia para sumergirte en ella");
      }
    }
  }

  function setPilotMode(on) {
    state.pilotMode = !!on;
    state.travel = null;
    drawHopStreaks(0);
    dom.pilotTgl.classList.toggle("active", state.pilotMode);
    dom.pilotTgl.textContent = state.pilotMode ? "🕹️ Piloto Nave" : "🎥 Cámara Orbital";
    if (spaceShip) spaceShip.visible = state.pilotMode && state.scale !== "surface";
    dom.reticle.classList.toggle("show", state.pilotMode || state.scale === "surface");
  }

  function warpJump(opts) {
    if (state.warpActive) return;
    if (state.travel && state.pilotMode) return; // ya hay un vuelo en curso
    var targetGalId = opts.galaxyId || (opts.systemId && DATA.findSystem(opts.systemId) ? DATA.findSystem(opts.systemId).galaxyId : state.galaxyId);
    var intergalactic = targetGalId !== state.galaxyId;
    var targetSys = opts.systemId ? DATA.findSystem(opts.systemId) : null;
    if (!targetSys && targetGalId !== state.galaxyId) {
      var listG = DATA.systemsInGalaxy(targetGalId);
      targetSys = listG[0] || DATA.SYSTEMS[0];
    }
    var targetPlanet = opts.planetId ? DATA.findPlanet(opts.planetId) : (targetSys && targetSys.planets[0] ? targetSys.planets[0] : null);
    var targetScale = opts.scale || "system";
    if (targetPlanet && targetPlanet.esLuna && targetScale === "surface") { targetScale = "system"; opts.entrar = true; } // la Luna siempre llega volando
    if (!opts.planetId && targetSys && targetScale === "system" && targetGalId === state.galaxyId && state.scale === "system" && targetSys.id !== state.systemId && state.pilotMode && !state.travel && !state.entrySeq && !state.warpActive) {
      if (startHop({ kind: "system", sys: targetSys })) return;
    }
    if (!opts.planetId && targetSys && targetScale === "system" && targetGalId === state.galaxyId && flyToSystem(targetSys)) return;
    if (!opts.systemId && opts.galaxyId && targetGalId !== state.galaxyId && state.pilotMode && !state.travel) {
      var gDest = DATA.findGalaxy(opts.galaxyId);
      if (gDest && state.scale === "localgroup" && flyToGalaxy(gDest)) return;
      if (gDest && (state.scale === "galaxy" || state.scale === "system") && startHop({ kind: "galaxy", gal: gDest })) return;
    }
    if (opts.planetId && targetPlanet && targetSys && targetSys.id === state.systemId && targetGalId === state.galaxyId && targetScale === "system" && flyToPlanetInSystem(targetPlanet, !!opts.entrar)) return;

    state.warpActive = true;
    playWarpAudio(intergalactic);

    var galObj = DATA.findGalaxy(targetGalId);
    var galName = galObj ? galObj.name : "Galaxia";
    var galDist = galObj ? galObj.distLabel : "";
    dom.warpTitle.textContent = intergalactic ? "⚡ SALTO INTERGALÁCTICO" : "⚡ SALTO HIPERESPACIAL";
    dom.warpSub.textContent = targetScale === "galaxy"
      ? ("Entrando en " + galName + (galDist ? " (" + galDist + ")" : ""))
      : ("Rumbo: " + (targetSys ? targetSys.name : galName) + (targetPlanet ? " · " + targetPlanet.name : ""));
    dom.warpTxt.classList.add("show");

    var can = dom.warpCanvas;
    var par = can.parentElement || can.parentNode;
    var w = can.width = (par && par.clientWidth) || window.innerWidth || 1280;
    var h = can.height = (par && par.clientHeight) || window.innerHeight || 720;
    var ctx = can.getContext("2d");
    can.classList.add("show");

    var stars = [];
    for (var i = 0; i < 220; i++) {
      stars.push({ x: (Math.random() - 0.5) * w * 1.5, y: (Math.random() - 0.5) * h * 1.5, z: Math.random() * 1100 + 80 });
    }
    var t0 = performance.now(), dur = intergalactic ? 1450 : 1050;
    function frame(now) {
      var p = Math.min(1, (now - t0) / dur);
      ctx.fillStyle = intergalactic ? "rgba(10, 4, 26, 0.34)" : "rgba(2, 6, 18, 0.34)";
      ctx.fillRect(0, 0, w, h);
      var spd = 30 + p * (intergalactic ? 145 : 105);
      for (var j = 0; j < stars.length; j++) {
        var s = stars[j], oz = s.z;
        s.z -= spd;
        if (s.z <= 10) { s.z = 1100; oz = 1100; }
        var x1 = w * 0.5 + (s.x / oz) * 380, y1 = h * 0.5 + (s.y / oz) * 380;
        var x2 = w * 0.5 + (s.x / s.z) * 380, y2 = h * 0.5 + (s.y / s.z) * 380;
        ctx.strokeStyle = intergalactic
          ? (j % 3 === 0 ? "rgba(232,121,249,0.92)" : (j % 2 === 0 ? "rgba(244,196,84,0.9)" : "rgba(94,234,212,0.9)"))
          : (j % 3 === 0 ? "rgba(94,234,212,0.9)" : "rgba(219,234,254,0.9)");
        ctx.lineWidth = 1.2 + (1 - s.z / 1100) * 2.6;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
      if (p < 1) {
        requestAnimationFrame(frame);
      } else {
        can.classList.remove("show");
        dom.warpTxt.classList.remove("show");
        state.warpActive = false;
        state.galaxyId = targetGalId;
        if (targetSys) state.systemId = targetSys.id;
        state.planetId = targetPlanet ? targetPlanet.id : null;
        setScale(targetScale);
        if (opts.entrar && targetPlanet && targetPlanet.esLuna && state.scale === "system") startAtmosphericEntry(targetPlanet); // la Luna llega volando desde cualquier sitio
      }
    }
    requestAnimationFrame(frame);
  }

  function executeNearbyAction() {
    if (!state.nearbyAction) return;
    var act = state.nearbyAction;
    if (act.type === "galaxy") warpJump({ galaxyId: act.id, scale: "galaxy" });
    else if (act.type === "system") warpJump({ systemId: act.id, scale: "system" });
    else if (act.type === "planet") {
      var plObj = DATA.findPlanet(act.id);
      if (plObj) startAtmosphericEntry(plObj);
    }
    else if (act.type === "takeoff") startAtmosphericTakeoff();
    else if (act.type === "gameplay" && typeof act.run === "function") act.run();
  }

  /* ==================== PICKING 3D Y CONTROLES ==================== */
  var raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function handlePick3D(e) {
    if (!camera || !animData.pickables.length || state.scale === "surface" || (vuelo && vuelo.propio)) return;
    var rect = dom.canvas.getBoundingClientRect();
    ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    var hits = raycaster.intersectObjects(animData.pickables, false);
    if (!hits.length) return;
    var ud = hits[0].object.userData;
    if (ud.pickPlanet) {
      var pl = DATA.findPlanet(ud.pickPlanet);
      if (pl) {
        state.planetId = pl.id;
        if (state.cutawayMode) applyCutawayToSelectedPlanet(true);
        else focusOnPlanet(pl);
        renderDetail(); renderCatalog(); notifyState();
      }
    } else if (ud.pickSystem) {
      warpJump({ systemId: ud.pickSystem, scale: "system" });
    } else if (ud.pickGalaxy) {
      if (state.galaxyId === ud.pickGalaxy) warpJump({ galaxyId: ud.pickGalaxy, scale: "galaxy" });
      else { state.galaxyId = ud.pickGalaxy; renderDetail(); renderCatalog(); }
    }
  }

  function bindInput() {
    dom.canvas.addEventListener("pointerdown", function (e) {
      dragging = true; moved = 0; lx = e.clientX; ly = e.clientY;
      try { dom.canvas.setPointerCapture(e.pointerId); } catch (_) {}
    });
    dom.canvas.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      var dx = e.clientX - lx, dy = e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (state.scale === "surface") {
        state.surfYaw -= dx * 0.0042;
        state.surfPitch = Math.max(-1.15, Math.min(1.15, state.surfPitch - dy * 0.0042));
      } else if (state.pilotMode) {
        state.shipYaw -= dx * 0.0042;
        state.shipPitch = Math.max(-1.1, Math.min(1.1, state.shipPitch - dy * 0.004));
      } else {
        state.orbAz -= dx * 0.005;
        state.orbPol = Math.max(0.18, Math.min(2.95, state.orbPol - dy * 0.005));
      }
    });
    dom.canvas.addEventListener("pointerup", function (e) {
      dragging = false;
      if (moved < 6) {
        if (state.scale === "surface") {
          if (window.PlanetGameplay && typeof window.PlanetGameplay.onPrimaryAction === "function") {
            window.PlanetGameplay.onPrimaryAction();
          }
        } else {
          handlePick3D(e);
        }
      }
    });
    dom.canvas.addEventListener("wheel", function (e) {
      if (!state.open) return;
      e.preventDefault();
      var dir = e.deltaY < 0 ? 1 : -1;
      if (state.scale === "surface") {
        // Scroll suave hacia adelante/atrás en superficie o nubes
        state.surfScrollVel = Math.max(-22, Math.min(26, state.surfScrollVel + dir * 7.5));
      } else if (state.pilotMode) {
        // Scroll impulsa la nave Horizonte-I con ráfagas luminosas de velocidad
        state.scrollThrust = Math.max(-36, Math.min(96, state.scrollThrust + dir * 18));
      } else {
        state.orbDist = Math.max(3.4, Math.min(420, state.orbDist * (e.deltaY > 0 ? 1.1 : 0.91)));
        if (state.scale === "system" && !state.cutawayMode && e.deltaY < 0 && state.orbDist <= 3.7 && state.autoEnterCooldown <= 0 && getSelectedPlanet() && !(vuelo && vuelo.propio)) {
          startAtmosphericEntry(getSelectedPlanet());
        }
      }
    }, { passive: false });

    window.addEventListener("keydown", function (e) {
      if (!state.open) return;
      var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "";
      if (tag === "input" || tag === "select" || tag === "textarea") return;
      var k = e.key.toLowerCase();
      if (window.PlanetGameplay && typeof window.PlanetGameplay.handleKeyDown === "function") {
        if (window.PlanetGameplay.handleKeyDown(k)) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
      }
      keys[k] = true;
      if (k === " " || k.indexOf("arrow") === 0) e.preventDefault();
      if (k === "e" && state.nearbyAction) executeNearbyAction();
      else if (k === "b") { if (window.GameReframe && typeof window.GameReframe.cycle === "function") window.GameReframe.cycle(); }
      else if (k === "v") {
        if (state.scale === "surface") toggleSurfFlightMode();
        else setPilotMode(!state.pilotMode);
      }
      else if (k === "h") document.getElementById("uni-btn-warp").click();
      else if (k === "escape") {
        var mpMod = document.getElementById("mp-modal-bg");
        if (mpMod && mpMod.classList.contains("show")) return;
        e.stopImmediatePropagation();
        if (vuelo && vuelo.propio) { despegarDeLuna(); return; }
        if (state.scale === "surface") setScale("system");
        else closeUniverse();
      }
    }, true);
    window.addEventListener("keyup", function (e) { delete keys[e.key.toLowerCase()]; });
    window.addEventListener("blur", function () { keys = {}; });
  }

  /* ==================== BUCLE PRINCIPAL DE RENDER Y FÍSICA ==================== */
  var _tmpV = new THREE.Vector3();
  function animate() {
    if (!state.open) { rafId = 0; return; }
    rafId = requestAnimationFrame(animate);

    var now = performance.now();
    var dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now; elapsed += dt;
    if (state.autoEnterCooldown > 0) state.autoEnterCooldown = Math.max(0, state.autoEnterCooldown - dt);

    for (var i = 0; i < animData.starShaders.length; i++) {
      animData.starShaders[i].uniforms.uTime.value = elapsed;
    }
    for (var ps = 0; ps < animData.planetShaders.length; ps++) {
      animData.planetShaders[ps].uniforms.uTime.value = elapsed;
    }
    for (var cs = 0; cs < animData.cutawayShaders.length; cs++) {
      if (animData.cutawayShaders[cs].uniforms.uTime) animData.cutawayShaders[cs].uniforms.uTime.value = elapsed;
    }
    for (var j = 0; j < animData.pivots.length; j++) {
      var pv = animData.pivots[j];
      pv.obj.rotation.y += dt * pv.speed;
      if (pv.mesh) pv.mesh.rotation.y += dt * 0.12;
    }
    for (var c = 0; c < animData.clouds.length; c++) {
      var cl = animData.clouds[c];
      if (cl.isSprite) {
        cl.position.x += dt * 1.4;
        if (cl.position.x > 95) cl.position.x = -95;
      } else {
        cl.rotation.y += dt * 0.06;
      }
    }
    if (animData.accretion) animData.accretion.rotation.z += dt * 0.35;
    if (animData.waterMat) animData.waterMat.uniforms.uTime.value = elapsed;
    if (window.Gliese163B && window.Gliese163B.tick) window.Gliese163B.tick(elapsed);
    if (animData.cieloSigue && camera) animData.cieloSigue.position.copy(camera.position);
    if (animData.cieloSigue && worldRoot && !animData.triFin && (animData.triFrame = (animData.triFrame || 0) + 1) % 60 === 0) { // props de 163 b: se repasa hasta que dos pasadas seguidas no encuentran materiales nuevos
      var nuevos = 0;
      worldRoot.traverse(function (o) { if (o.isMesh && o.material && o.material.map && !o.material.userData.tri && (o.material.isMeshStandardMaterial || o.material.isMeshPhongMaterial)) { aplicarTriplanar(o.material); nuevos++; } });
      animData.triQuietas = nuevos ? 0 : (animData.triQuietas || 0) + 1;
      if (animData.triQuietas >= 2) animData.triFin = true;
    }
    if (animData.cloudSeaMat) animData.cloudSeaMat.uniforms.uTime.value = elapsed;

    // Descargas eléctricas 3D dinámicas en mundos con tormentas (Kepler-47c, Júpiter, K2-18b, Venus)
    if (state.scale === "surface" && animData.stormLight && animData.lightningBolts.length) {
      animData.lightningTimer -= dt;
      if (animData.lightningTimer <= 0) {
        animData.lightningTimer = 2.4 + Math.random() * 3.8;
        var bx = (Math.random() - 0.5) * 150, bz = (Math.random() - 0.5) * 150;
        animData.stormLight.position.set(bx, 28, bz);
        animData.stormLight.intensity = 5.5;
        var bObj = animData.lightningBolts[Math.floor(Math.random() * animData.lightningBolts.length)];
        var posArr = bObj.line.geometry.attributes.position;
        for (var bi = 0; bi < posArr.count; bi++) {
          var jit = bi === 0 ? 0 : (Math.random() - 0.5) * 6.5;
          posArr.setXYZ(bi, bx + jit, 38 - bi * 5.2, bz + (Math.random() - 0.5) * 6.5);
        }
        posArr.needsUpdate = true;
        bObj.life = 0.28;
        bObj.line.material.opacity = 0.95;
      }
      animData.stormLight.intensity = Math.max(0, animData.stormLight.intensity - dt * 18);
      for (var lbi = 0; lbi < animData.lightningBolts.length; lbi++) {
        var lb2 = animData.lightningBolts[lbi];
        if (lb2.life > 0) {
          lb2.life -= dt;
          lb2.line.material.opacity = Math.max(0, lb2.life * 3.4);
        }
      }
    }

    // Danza orbital suave en tiempo real de dos soles en la bóveda celeste para binarias cercanas (ej. Kepler-47, M32-Alpha)
    if (state.scale === "surface" && animData.skyDualOrbit && animData.skyMat && animData.skyBaseSun1 && animData.skyBaseSun2) {
      var mid = animData.skyBaseSun1.clone().add(animData.skyBaseSun2).multiplyScalar(0.5).normalize();
      var sep = Math.sin(elapsed * 0.14) * 0.07;
      var s1D = animData.skyBaseSun1.clone().add(new THREE.Vector3(Math.cos(elapsed * 0.18) * 0.06, sep, 0)).normalize();
      var s2D = animData.skyBaseSun2.clone().add(new THREE.Vector3(-Math.cos(elapsed * 0.18) * 0.06, -sep, 0)).normalize();
      if (mid.y > 0.1) {
        animData.skyMat.uniforms.uSun1Dir.value.copy(s1D);
        animData.skyMat.uniforms.uSun2Dir.value.copy(s2D);
        if (animData.skySunLights[0]) animData.skySunLights[0].position.copy(s1D).multiplyScalar(180);
        if (animData.skySunLights[1]) animData.skySunLights[1].position.copy(s2D).multiplyScalar(180);
        if (animData.waterMat && animData.waterMat.uniforms.uSun1Dir && animData.waterMat.uniforms.uSun2Dir) {
          animData.waterMat.uniforms.uSun1Dir.value.copy(s1D);
          animData.waterMat.uniforms.uSun2Dir.value.copy(s2D);
        }
        if (animData.cloudSeaMat) {
          animData.cloudSeaMat.uniforms.uSun1Dir.value.copy(s1D);
          animData.cloudSeaMat.uniforms.uSun2Dir.value.copy(s2D);
        }
      }
    }
    if (state.scale === "surface" && typeof animData.civUpdate === "function") {
      try { animData.civUpdate(elapsed, dt, camera); } catch (_) {}
    }
    if (animData.glbMixer) {
      try { animData.glbMixer.update(dt); } catch (_) {}
    }

    state.nearbyAction = null;
    if (vuelo) vuelo.update(dt);
    if (vuelo && vuelo.propio) { // la Luna dibuja su propia escena: solo el aviso de acción y el render
      state.nearbyAction = vuelo.accion();
      if (state.nearbyAction) { dom.proxTxt.textContent = state.nearbyAction.text; dom.proxBtn.textContent = state.nearbyAction.btn; dom.prox.classList.add("show"); }
      else dom.prox.classList.remove("show");
      vuelo.propioRender(renderer);
      return;
    }
    if (vuelo && vuelo.mandaNave()) {
      state.nearbyAction = vuelo.accion();
      dom.telSpd.textContent = "Pilotando"; dom.telLoc.textContent = getSelectedPlanet().name;
    } else if (state.entrySeq) {
      var eq = state.entrySeq;
      eq.t = Math.min(1, eq.t + dt / eq.dur);
      if (eq.mode === "enter") {
        var isProxEntry = eq.planet && eq.planet.id === "proxima-centauri-b";
        if (eq.t < 0.36) {
          // Fase 1 (Órbita -> Limbo atmosférico): planeo sobre el horizonte con la estrella brillando atrás
          var u1 = eq.t / 0.36;
          var e1 = u1 * u1;
          var pW = new THREE.Vector3();
          if (animData.planetMeshes[eq.planet.id]) animData.planetMeshes[eq.planet.id].getWorldPosition(pW);
          var distNow = eq.startCamDist * (1 - e1) + (eq.pr * 1.12) * e1;
          var shake = (0.015 + e1 * 0.08) * (eq.planet.noAtm ? 0.3 : 1.0);
          // Deslizar suavemente hacia la parte superior del limbo para dejar la enana roja detrás del horizonte
          var limbOff = new THREE.Vector3(-eq.appDir.z, 0.28 * e1, eq.appDir.x).normalize();
          camera.position.copy(pW).addScaledVector(eq.appDir, distNow).addScaledVector(limbOff, eq.pr * 0.22 * e1);
          camera.position.x += Math.sin(elapsed * 42) * shake;
          camera.position.y += Math.cos(elapsed * 48) * shake;
          camera.lookAt(pW.x, pW.y + eq.pr * 0.22 * e1, pW.z);
          if (spaceShip) {
            spaceShip.visible = true;
            spaceShip.position.copy(pW).addScaledVector(eq.appDir, Math.max(eq.pr * 1.04, distNow - 3.2));
            spaceShip.lookAt(pW);
          }
          camera.fov = 58 + e1 * 14;
          camera.updateProjectionMatrix();
          var plasmaOp = eq.planet.noAtm ? 0.0 : (e1 * 0.22);
          if (dom.entryPlasma) dom.entryPlasma.style.opacity = plasmaOp.toFixed(2);
          var mistOp = u1 > 0.78 ? ((u1 - 0.78) / 0.22) * 0.42 : 0;
          if (dom.entryMist) dom.entryMist.style.opacity = mistOp.toFixed(2);
          if (dom.vrHud) {
            var altKm = Math.max(18, Math.round(140 * (1 - e1)));
            dom.vrHud.innerHTML = "🌌 APROXIMACIÓN ATMOSFÉRICA · <b>" + eq.planet.name.toUpperCase() + "</b> · ALT " + altKm + " km";
          }
        } else {
          // Fase 2: ruptura real de la capa de nubes 3D -> descenso fluido sobre el cañón/planeta
          if (!eq.switched) {
            eq.switched = true;
            setScale("surface", { silent: true });
            var isUtopia = eq.planet && eq.planet.id === "gliese-667-c-c";
            var pxBase = isProxEntry && typeof window.ProximaRiverX === "function" ? window.ProximaRiverX(132) : 0;
            eq.padX = isUtopia ? -9.5 : (isProxEntry ? pxBase + 14 : 0);
            eq.padZ = isUtopia ? 22.5 : (isProxEntry ? 120 : 0);
            eq.camEndX = isUtopia ? -14.5 : (isProxEntry ? pxBase : 0);
            eq.camEndZ = isUtopia ? 27.0 : (isProxEntry ? 132 : 16);
            eq.landY = eq.planet.gasGiant ? 1.4 : Math.max(0.2, terrainY(eq.padX, eq.padZ, eq.planet));
            var camGround = eq.planet.gasGiant ? 2.15 : Math.max(0.2, terrainY(eq.camEndX, eq.camEndZ, eq.planet));
            if (shipDocked) shipDocked.position.set(eq.padX, eq.landY + (isProxEntry ? 1.8 : 86), eq.padZ + (isProxEntry ? 0 : 36));
            state.surfPos.set(eq.camEndX, isProxEntry ? 11.5 : camGround + 1.85, eq.camEndZ);
            if (isUtopia) { state.surfYaw = -0.28; state.surfPitch = -0.02; }
            if (isProxEntry) { state.surfYaw = 0.04; state.surfPitch = -0.09; state.surfFlightMode = true; }
          }
          var u2 = (eq.t - 0.36) / 0.64;
          var e2 = 1 - Math.pow(1 - u2, 2.6);
          var mistFade = Math.max(0, (1 - u2 * 3.8) * 0.42);
          if (dom.entryMist) dom.entryMist.style.opacity = mistFade.toFixed(2);
          if (dom.entryPlasma) dom.entryPlasma.style.opacity = Math.max(0, (1 - u2 * 3.0) * 0.16).toFixed(2);

          var shake2 = (1 - e2) * 0.14;
          var endCX = eq.camEndX || 0, endCZ = eq.camEndZ || 16;
          var targetCamY = isProxEntry ? 11.5 : (eq.planet.gasGiant ? 4.0 : (Math.max(0.2, terrainY(endCX, endCZ, eq.planet)) + 1.85));
          var camY = targetCamY + (1 - e2) * (isProxEntry ? 136 : 122);
          var camZ = endCZ + (1 - e2) * (isProxEntry ? 92 : 58);
          camera.position.set(endCX + Math.sin(elapsed * 32) * shake2, camY + Math.cos(elapsed * 38) * shake2, camZ);
          camera.fov = 58 + (1 - e2) * 14;
          camera.updateProjectionMatrix();

          if (isProxEntry) {
            // Mirar siempre hacia adelante por el cañón y hacia la enana roja mientras atraviesa las nubes 3D
            camera.lookAt(endCX * 0.5, camY * 0.35 - 4.0, endCZ - 220);
          } else if (shipDocked) {
            var sY = (eq.landY + (eq.planet.gasGiant ? 0 : 1.8)) + (1 - e2) * 84;
            var sZ = (eq.padZ || 0) + (1 - e2) * 34;
            shipDocked.position.set(eq.padX || 0, sY, sZ);
            shipDocked.rotation.x = (1 - e2) * -0.28 + Math.sin(u2 * Math.PI) * 0.14;
            camera.lookAt((eq.padX || 0) * 0.4, sY - (1 - e2) * 12 + 2.5, (eq.planet && eq.planet.id === "gliese-667-c-c") ? -10 : (sZ - 8));
          } else {
            camera.lookAt(0, eq.landY + 2, 0);
          }
          if (dom.vrHud) {
            var altM = Math.max(0, Math.round((1 - e2) * 4200));
            dom.vrHud.innerHTML = (u2 < 0.45 ? "☁️ ATRAVESANDO NUBES · " : "🚀 DESCENDIENDO SOBRE ") + "<b>" + eq.planet.name.toUpperCase() + "</b> · ALT " + altM + " m";
          }
          if (eq.t >= 1) {
            if (shipDocked) { shipDocked.rotation.x = 0; shipDocked.position.set(eq.padX || 0, eq.landY + (eq.planet.gasGiant ? 0 : 1.8), eq.padZ || 0); }
            camera.fov = 58; camera.updateProjectionMatrix();
            if (dom.entryFx) dom.entryFx.classList.remove("show");
            state.entrySeq = null;
            state.autoEnterCooldown = 3.5;
            if (isProxEntry) {
              state.surfFlightMode = true;
              if (dom.btnFlight) { dom.btnFlight.style.display = "inline-flex"; dom.btnFlight.textContent = "🥾 Aterrizar"; dom.btnFlight.classList.add("active"); }
              showMomentary("🚀 Vuelo libre sobre " + eq.planet.name, "[WASD/Scroll] volar · [Q/C] bajar y aterrizar donde quieras · [V] caminar / volar");
            } else {
              showMomentary((eq.planet.gasGiant ? "🛩️ En las nubes de " : "🥾 Aterrizaje completado en ") + eq.planet.name, "[V] volar libremente y aterrizar donde quieras · [WASD/Scroll] explorar");
            }
          }
        }
      } else {
        // Despegue continuo hacia arriba atravesando las nubes hasta órbita
        var ut = eq.t;
        if (ut < 0.62) {
          var v1 = ut / 0.62;
          var ev = v1 * v1;
          var liftY = eq.startY + ev * 150;
          camera.position.set(eq.desde.x + Math.sin(elapsed * 48) * ev * 0.25, liftY, eq.desde.z - ev * 10);
          camera.lookAt(eq.desde.x, liftY + 40, eq.desde.z - 34);
          camera.fov = 58 + ev * 22; camera.updateProjectionMatrix();
          if (shipDocked) shipDocked.position.y = liftY + 2.5;
          if (dom.entryMist) dom.entryMist.style.opacity = Math.max(0, (v1 - 0.55) / 0.45).toFixed(2);
          if (dom.entryPlasma) dom.entryPlasma.style.opacity = (ev * 0.45).toFixed(2);
          if (dom.vrHud) dom.vrHud.innerHTML = "🚀 DESPEGANDO A ÓRBITA · ALT " + Math.round(ev * 120) + " km";
        } else {
          if (!eq.switched) {
            eq.switched = true;
            setScale("system", { silent: true });
            setPilotMode(true);
            var pEnt = eq.planet && animData.planetEntries[eq.planet.id];
            if (pEnt) {
              scene.updateMatrixWorld(true);
              var pOut = new THREE.Vector3();
              pEnt.mesh.getWorldPosition(pOut);
              state.shipPos.set(pOut.x + pEnt.pr + 12, pOut.y + 6, pOut.z + pEnt.pr + 16);
              state.shipYaw = Math.atan2(state.shipPos.x - pOut.x, state.shipPos.z - pOut.z);
              state.shipPitch = -0.1;
            }
          }
          var v2 = (ut - 0.62) / 0.38;
          if (dom.entryMist) dom.entryMist.style.opacity = Math.max(0, 1 - v2 * 2.2).toFixed(2);
          if (dom.entryPlasma) dom.entryPlasma.style.opacity = Math.max(0, (1 - v2) * 0.35).toFixed(2);
          camera.fov = 58 + (1 - v2) * 16; camera.updateProjectionMatrix();
          if (ut >= 1) {
            camera.fov = 58; camera.updateProjectionMatrix();
            if (dom.entryFx) dom.entryFx.classList.remove("show");
            state.entrySeq = null;
            state.autoEnterCooldown = 3.8;
            showMomentary("☀️ En órbita de " + getSelectedSystem().name, "Usa scroll o W para viajar hacia el siguiente planeta");
          }
        }
      }
    } else if (state.scale === "surface") {
      var pCur = getSelectedPlanet();
      var gMult = (window.PlanetGameplay && typeof window.PlanetGameplay.getSpeedMult === "function") ? window.PlanetGameplay.getSpeedMult() : 1;
      var sp = (keys["shift"] ? 16 : 7.5) * gMult;
      var fwd = (keys["w"] || keys["arrowup"] ? 1 : 0) - (keys["s"] || keys["arrowdown"] ? 1 : 0);
      var str = (keys["d"] || keys["arrowright"] ? 1 : 0) - (keys["a"] || keys["arrowleft"] ? 1 : 0);
      var sy = Math.sin(state.surfYaw), cy = Math.cos(state.surfYaw);
      var andar = !state.surfFlightMode && animData.mundo && animData.mundo.andar; // a pie con piso y paredes reales (andar_mundo.js)
      var scrollFwd = !andar && Math.abs(state.surfScrollVel) > 0.15 ? state.surfScrollVel : 0;
      if (scrollFwd) {
        state.surfPos.x = Math.max(-265, Math.min(265, state.surfPos.x - sy * scrollFwd * dt));
        state.surfPos.z = Math.max(-265, Math.min(265, state.surfPos.z - cy * scrollFwd * dt));
        state.surfScrollVel *= Math.pow(0.08, dt);
      }
      var vx = -sy * fwd + cy * str, vz = -cy * fwd - sy * str;
      var vl = Math.hypot(vx, vz) || 1;
      if (!andar && (fwd || str)) {
        state.surfPos.x = Math.max(-265, Math.min(265, state.surfPos.x + (vx / vl) * sp * dt));
        state.surfPos.z = Math.max(-265, Math.min(265, state.surfPos.z + (vz / vl) * sp * dt));
      }
      if (pCur && pCur.gasGiant) {
        var vertG = (keys[" "] ? 1 : 0) - (keys["q"] || keys["c"] ? 1 : 0);
        state.surfPos.y = Math.max(-5.5, Math.min(32.0, state.surfPos.y + vertG * 9.5 * dt));
        camera.position.copy(state.surfPos);
        var altKm = Math.round((state.surfPos.y + 8) * 14);
        var barEst = state.surfPos.y > 14 ? "1,2 bar · Cumbres Ciclónicas" : (state.surfPos.y > 3 ? "18 bar · Zona Eléctrica" : "65 bar · Hidrógeno Denso");
        dom.telSpd.textContent = altKm + " km · " + barEst;
      } else if (state.surfFlightMode) {
        var gyFly = Math.max(sueloMinimo(pCur), terrainY(state.surfPos.x, state.surfPos.z, pCur));
        var flyBoost = keys["shift"] ? 2.1 : 1.25;
        var vertF = (keys[" "] ? 1 : 0) - (keys["q"] || keys["c"] ? 1 : 0);
        if (fwd || str) {
          state.surfPos.x = Math.max(-265, Math.min(265, state.surfPos.x + (vx / vl) * sp * flyBoost * dt));
          state.surfPos.z = Math.max(-265, Math.min(265, state.surfPos.z + (vz / vl) * sp * flyBoost * dt));
        }
        state.surfPos.y = Math.max(gyFly + 0.25, Math.min(148.0, state.surfPos.y + vertF * 22.0 * dt));
        camera.position.lerp(_tmpV.set(state.surfPos.x, state.surfPos.y + 1.4, state.surfPos.z), Math.min(1, dt * 10));
        // Al descender hasta el suelo, aterrizar automaticamente exactamente donde quiera el jugador
        if (vertF < 0 && state.surfPos.y <= gyFly + 0.55) {
          toggleSurfFlightMode(false);
        }
        dom.telSpd.textContent = "Vuelo Libre · " + Math.round(state.surfPos.y - gyFly) + " m";
      } else {
        if (andar) dom.telSpd.textContent = andar.paso(state, { ad: fwd, la: str, corre: keys["shift"], salta: keys[" "], mult: gMult }, dt, camera);
        else {
        var gy = (typeof animData.getWalkHeight === "function")
          ? animData.getWalkHeight(state.surfPos.x, state.surfPos.z, state.surfPos.y)
          : Math.max(sueloMinimo(pCur), terrainY(state.surfPos.x, state.surfPos.z, pCur));
        if (keys[" "] && Math.abs(state.surfPos.y - gy) < 0.35) { state.surfVy = 8.4; }
        if ((state.surfVy || 0) !== 0 || state.surfPos.y > gy + 0.05) {
          state.surfVy = (state.surfVy || 0) - 20.0 * dt;
          state.surfPos.y += state.surfVy * dt;
          if (state.surfPos.y <= gy) { state.surfPos.y = gy; state.surfVy = 0; }
        } else {
          state.surfPos.y += (gy - state.surfPos.y) * Math.min(1, dt * 14);
        }
        var ty = state.surfPos.y + 1.85;
        camera.position.set(state.surfPos.x, camera.position.y + (ty - camera.position.y) * Math.min(1, dt * 12), state.surfPos.z);
        dom.telSpd.textContent = (fwd || str) ? (keys["shift"] ? "16 m/s" : "7 m/s") : "A pie";
        }
        if (typeof animData.getNearbyPortal === "function") {
          var nearP = animData.getNearbyPortal(state.surfPos.x, state.surfPos.y, state.surfPos.z);
          if (nearP) {
            state.nearbyAction = {
              type: "gameplay",
              text: nearP.label,
              btn: nearP.btn || "🏛️ Entrar [E]",
              run: function () {
                state.surfPos.set(nearP.target.x, nearP.target.y, nearP.target.z);
                if (typeof nearP.target.yaw === "number") state.surfYaw = nearP.target.yaw;
                state.surfVy = 0;
                camera.position.set(nearP.target.x, nearP.target.y + 1.85, nearP.target.z);
              }
            };
          }
        }
      }
      camera.lookAt(
        camera.position.x - Math.sin(state.surfYaw) * Math.cos(state.surfPitch),
        camera.position.y + Math.sin(state.surfPitch),
        camera.position.z - Math.cos(state.surfYaw) * Math.cos(state.surfPitch)
      );
      dom.telLoc.textContent = pCur ? pCur.name : "Superficie";

      if (vuelo) state.nearbyAction = vuelo.accion() || state.nearbyAction;
      else if (shipDocked && Math.hypot(state.surfPos.x - shipDocked.position.x, state.surfPos.z - shipDocked.position.z) < 11 && !state.surfFlightMode) {
        state.nearbyAction = { type: "takeoff", text: "Abordar «Horizonte-I» y despegar a órbita", btn: "🚀 Despegar" };
      }
      if (window.PlanetGameplay && typeof window.PlanetGameplay.update === "function") {
        var pgAct = window.PlanetGameplay.update(dt, state);
        if (pgAct && !state.nearbyAction) state.nearbyAction = pgAct;
      }
    } else if (state.pilotMode) {
      var boost = !!keys["shift"];
      var fwdI = (keys["w"] || keys["arrowup"] ? 1 : 0) - (keys["s"] || keys["arrowdown"] ? 1 : 0);
      var turnI = (keys["a"] || keys["arrowleft"] ? 1 : 0) - (keys["d"] || keys["arrowright"] ? 1 : 0);
      var vertI = (keys[" "] ? 1 : 0) - (keys["q"] || keys["c"] ? 1 : 0);

      var scaleMult = state.scale === "localgroup" ? 2.6 : (state.scale === "galaxy" ? 1.8 : 1.55);
      state.shipYaw += turnI * 1.55 * dt;
      state.shipRoll += (turnI * 0.48 - state.shipRoll) * Math.min(1, dt * 6);

      var maxSpd = (boost ? 74 : 28) * scaleMult;
      var targetSpd = fwdI > 0 ? maxSpd : (fwdI < 0 ? -14 * scaleMult : (boost ? maxSpd * 0.85 : state.scrollThrust * scaleMult));
      state.scrollThrust *= Math.pow(0.28, dt);
      if (Math.abs(state.scrollThrust) < 0.2) state.scrollThrust = 0;
      state.shipSpeed += (targetSpd - state.shipSpeed) * Math.min(1, dt * 4.2);

      var fx = -Math.sin(state.shipYaw) * Math.cos(state.shipPitch);
      var fy = Math.sin(state.shipPitch);
      var fz = -Math.cos(state.shipYaw) * Math.cos(state.shipPitch);

      state.shipPos.x += fx * state.shipSpeed * dt;
      state.shipPos.y += (fy * state.shipSpeed + vertI * 20 * scaleMult) * dt;
      state.shipPos.z += fz * state.shipSpeed * dt;

      spaceShip.position.copy(state.shipPos);
      spaceShip.rotation.order = "YXZ";
      spaceShip.rotation.set(state.shipPitch, state.shipYaw, state.shipRoll);

      var plScale = boost ? 2.2 : (Math.abs(state.shipSpeed) > 2 ? 1.15 : 0.35);
      spaceShip.userData.thrusters.forEach(function (th) {
        th.scale.set(boost ? 1.25 : 0.85, plScale + Math.sin(elapsed * 26) * 0.16, boost ? 1.25 : 0.85);
      });

      var targetFov = getBaseUniverseFov(boost);
      if (Math.abs(camera.fov - targetFov) > 0.1) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
        camera.updateProjectionMatrix();
      }
      var aspectPull = camera.aspect < 1.35 ? Math.min(1.48, Math.pow(1.35 / Math.max(0.5, camera.aspect), 0.38)) : 1.0;
      var cDist = (boost ? 10.5 : 8.5) * spaceShip.scale.x * aspectPull;
      var camX = state.shipPos.x + Math.sin(state.shipYaw) * cDist;
      var camY = state.shipPos.y + 2.6 * spaceShip.scale.x - Math.sin(state.shipPitch) * 3.2;
      var camZ = state.shipPos.z + Math.cos(state.shipYaw) * cDist;
      camera.position.lerp(_tmpV.set(camX, camY, camZ), Math.min(1, dt * 8));
      camera.lookAt(state.shipPos.x + fx * 22, state.shipPos.y + 0.5 + fy * 14, state.shipPos.z + fz * 22);

      if (state.travel && state.travel.kind === "hop") {
        var hp = state.travel;
        hp.t += dt;
        var uH = Math.min(1, hp.t / hp.dur);
        var vH = 30 + 220 * uH * uH;
        state.shipPos.x -= Math.sin(state.shipYaw) * vH * dt;
        state.shipPos.z -= Math.cos(state.shipYaw) * vH * dt;
        drawHopStreaks(uH < 0.5 ? uH / 0.5 : 1);
        if (!hp.switched && hp.t >= hp.dur * 0.5) {
          hp.switched = true;
          var keepYaw = state.shipYaw, tg = hp.target, dest, nuevoKind;
          if (tg.kind === "system") {
            var curS = getSelectedSystem();
            setScale("galaxy", { hop: true }); // limpia state.travel: se reasigna abajo
            state.shipPos.set(curS.galPos[0] - Math.sin(keepYaw) * 6, curS.galPos[1] + 2, curS.galPos[2] - Math.cos(keepYaw) * 6);
            dest = tg.sys.galPos; nuevoKind = "system";
          } else {
            var curG = DATA.findGalaxy(state.galaxyId);
            setScale("localgroup", { hop: true });
            state.shipPos.set(curG.pos[0] - Math.sin(keepYaw) * 12, curG.pos[1] + 4, curG.pos[2] - Math.cos(keepYaw) * 12);
            dest = tg.gal.pos; nuevoKind = "galaxy";
          }
          state.shipSpeed = 0;
          var dH = state.shipPos.distanceTo(_travT.set(dest[0], dest[1], dest[2]));
          state.travel = { kind: nuevoKind, sys: tg.sys, gal: tg.gal, t: 0, dur: Math.min(6, Math.max(2.0, dH / 60)), from: state.shipPos.clone(), yaw0: keepYaw, streakT: 0 };
        }
      } else if (state.travel) {
        var tr = state.travel;
        if (tr.streakT !== undefined) {
          tr.streakT += dt;
          drawHopStreaks(Math.max(0, 1 - tr.streakT / 1.4));
        }
        tr.t += dt;
        var uT = Math.min(1, tr.t / tr.dur), eT = uT * uT * (3 - 2 * uT);
        if (tr.kind === "system" || tr.kind === "galaxy") {
          var gp = tr.kind === "system" ? tr.sys.galPos : tr.gal.pos;
          _travT.set(gp[0], gp[1], gp[2]);
        } else {
          animData.planetMeshes[tr.planet.id].getWorldPosition(_travT);
        }
        var entT = tr.kind === "planet" ? animData.planetEntries[tr.planet.id] : null;
        _travD.copy(tr.from).sub(_travT);
        if (_travD.lengthSq() < 1e-6) _travD.set(0, 0, 1);
        _travEnd.copy(_travT).add(_travD.normalize().multiplyScalar(tr.kind === "system" ? 6 : (tr.kind === "galaxy" ? 12 : (entT ? entT.pr : 2.2) + 7)));
        state.shipPos.lerpVectors(tr.from, _travEnd, eT);
        var wantYaw = Math.atan2(state.shipPos.x - _travT.x, state.shipPos.z - _travT.z); // el frente es (-sin, -cos)
        if (tr.yaw0 !== undefined) {
          var dYaw = wantYaw - tr.yaw0;
          dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
          state.shipYaw = tr.yaw0 + dYaw * eT;
        } else {
          state.shipYaw = wantYaw;
        }
        state.shipPitch = -0.05;
        state.shipSpeed = 0;
        if (uT >= 1 && tr.kind === "system") {
          state.travel = null;
          state.systemId = tr.sys.id;
          state.planetId = tr.sys.planets[0] ? tr.sys.planets[0].id : null;
          setScale("system");
          state.shipPos.set(0, 8, 90);
          state.shipYaw = 0; // el frente (-sin, -cos) mira al sol en el origen
          state.shipPitch = -0.05;
          state.autoEnterCooldown = 3.5;
        } else if (uT >= 1 && tr.kind === "galaxy") {
          state.travel = null;
          state.galaxyId = tr.gal.id;
          var g1 = DATA.systemsInGalaxy(tr.gal.id)[0];
          state.systemId = g1 ? g1.id : state.systemId;
          setScale("galaxy");
        } else if (uT >= 1) {
          state.travel = null; if (tr.entrar) startAtmosphericEntry(tr.planet); else focusOnPlanet(tr.planet);
        }
      }

      var absS = Math.abs(state.shipSpeed);
      var movingFwd = state.shipSpeed > 2.5 || state.scrollThrust > 2.0;
      if (state.scale === "localgroup") {
        dom.telSpd.textContent = absS < 1 ? "Estacionaria" : fmt(absS * 450, 0) + " al/s (Warp)";
        dom.telLoc.textContent = "Grupo Local";
        for (var gi = 0; gi < DATA.GALAXIES.length; gi++) {
          var gg = DATA.GALAXIES[gi];
          var dGal = state.shipPos.distanceTo(_tmpV.set(gg.pos[0], gg.pos[1], gg.pos[2]));
          if (dGal < gg.radius + 9 && movingFwd && state.autoEnterCooldown <= 0 && !state.warpActive) {
            warpJump({ galaxyId: gg.id, scale: "galaxy" });
            break;
          }
          if (dGal < gg.radius + 14) {
            state.nearbyAction = { type: "galaxy", id: gg.id, text: "Entrar en " + gg.name, btn: "⚡ Entrar" };
            break;
          }
        }
      } else if (state.scale === "galaxy") {
        dom.telSpd.textContent = absS < 1 ? "Estacionaria" : fmt(absS * 12, 1) + " al/s";
        dom.telLoc.textContent = getSelectedGalaxy().shortName;
        var gSys = DATA.systemsInGalaxy(state.galaxyId);
        for (var si = 0; si < gSys.length; si++) {
          var ss = gSys[si];
          var dSys = state.shipPos.distanceTo(_tmpV.set(ss.galPos[0], ss.galPos[1], ss.galPos[2]));
          if (dSys < 6.8 && movingFwd && state.autoEnterCooldown <= 0 && !state.warpActive) {
            warpJump({ systemId: ss.id, scale: "system" });
            break;
          }
          if (dSys < 9.5) {
            state.nearbyAction = { type: "system", id: ss.id, text: "Entrar en " + ss.name, btn: "☀️ Entrar" };
            break;
          }
        }
      } else {
        dom.telSpd.textContent = absS < 1 ? "Órbita" : (boost ? fmt(absS * 0.14, 1) + " c" : Math.round(absS * 850) + " km/s");
        dom.telLoc.textContent = getSelectedSystem().name;
        var curSys = getSelectedSystem();
        for (var pi = 0; pi < curSys.planets.length; pi++) {
          var pl = curSys.planets[pi], pm = animData.planetMeshes[pl.id];
          if (!pm) continue;
          pm.getWorldPosition(_tmpV);
          var dPl = state.shipPos.distanceTo(_tmpV);
          var ent = animData.planetEntries[pl.id];
          var enterRad = (ent ? ent.pr : 2.2) + 5.8;
          if (dPl < enterRad && movingFwd && state.autoEnterCooldown <= 0) {
            startAtmosphericEntry(pl);
            break;
          }
          if (dPl < enterRad + 4.5) {
            state.nearbyAction = { type: "planet", id: pl.id, text: (pl.gasGiant ? "Descender a " : "Aterrizar en ") + pl.name, btn: pl.gasGiant ? "🛩️ Entrar" : "🥾 Entrar" };
            break;
          }
        }
        // Balizas / Anomalías luminosas interactivas en el espacio
        if (!state.nearbyAction && animData.spaceBeacons.length) {
          for (var sbi = 0; sbi < animData.spaceBeacons.length; sbi++) {
            var sb = animData.spaceBeacons[sbi];
            if (sb.scanned) continue;
            if (state.shipPos.distanceTo(sb.grp.position) < 11.5) {
              state.nearbyAction = {
                type: "gameplay",
                text: "Escanear Anomalía Espacial luminosa (+120 CR)",
                btn: "✨ Escanear",
                run: (function (beacon) {
                  return function () {
                    beacon.scanned = true;
                    beacon.core.material.color.setHex(0xf4c454);
                    if (beacon.tagEl) beacon.tagEl.innerHTML = "ANOMALÍA ESCANEADA ✔<small>+120 CR REGISTRADOS</small>";
                    try {
                      var rawC = window.localStorage && window.localStorage.getItem("horizonte_planet_career_v1");
                      var cObj = rawC ? JSON.parse(rawC) : { credits: 250, xp: 0 };
                      cObj.credits = (cObj.credits || 0) + 120;
                      cObj.xp = (cObj.xp || 0) + 35;
                      if (window.localStorage) window.localStorage.setItem("horizonte_planet_career_v1", JSON.stringify(cObj));
                    } catch (_) {}
                  };
                })(sb)
              };
              break;
            }
          }
        }
      }

      // Animar ráfagas espaciales luminosas pasando alrededor de la nave Horizonte-I
      if (animData.spaceWind && animData.spaceWind.pts) {
        var wpArr = animData.spaceWind.pts.geometry.attributes.position;
        var windBoost = Math.max(4, Math.abs(state.shipSpeed) * 1.4 + (boost ? 35 : 0));
        animData.spaceWind.mat.size = 0.55 + Math.min(1.6, windBoost * 0.014);
        animData.spaceWind.mat.opacity = 0.42 + Math.min(0.5, windBoost * 0.008);
        for (var wi = 0; wi < wpArr.count; wi++) {
          var wx = wpArr.getX(wi), wy = wpArr.getY(wi), wz = wpArr.getZ(wi);
          var dx = wx - state.shipPos.x, dy = wy - state.shipPos.y, dz = wz - state.shipPos.z;
          if (dx > 55) wx -= 110; else if (dx < -55) wx += 110;
          if (dy > 45) wy -= 90;  else if (dy < -45) wy += 90;
          if (dz > 55) wz -= 110; else if (dz < -55) wz += 110;
          wpArr.setXYZ(wi, wx, wy, wz);
        }
        wpArr.needsUpdate = true;
      }
      for (var sbj = 0; sbj < animData.spaceBeacons.length; sbj++) {
        animData.spaceBeacons[sbj].core.rotation.y += dt * 1.8;
        animData.spaceBeacons[sbj].ring.rotation.z += dt * 0.9;
      }
    } else {
      if (state.scale === "system") {
        var focP = getSelectedPlanet();
        if (focP && animData.planetMeshes[focP.id] && state.orbDist < 26) {
          animData.planetMeshes[focP.id].getWorldPosition(state.orbTarget);
        }
      }
      var spP = Math.sin(state.orbPol);
      camera.position.set(
        state.orbTarget.x + state.orbDist * spP * Math.cos(state.orbAz),
        state.orbTarget.y + state.orbDist * Math.cos(state.orbPol),
        state.orbTarget.z + state.orbDist * spP * Math.sin(state.orbAz)
      );
      camera.lookAt(state.orbTarget);
      dom.telSpd.textContent = state.cutawayMode ? "🔬 Escáner Corte 3D" : "Cámara Orbital";
      dom.telLoc.textContent = state.scale === "localgroup" ? "Grupo Local" : (state.scale === "galaxy" ? getSelectedGalaxy().shortName : getSelectedSystem().name);
    }
    if (!state.entrySeq && !(vuelo && vuelo.mandaNave()) && (!state.pilotMode || state.scale === "surface")) {
      var baseFovNow = getBaseUniverseFov(false);
      if (Math.abs(camera.fov - baseFovNow) > 0.15) {
        camera.fov += (baseFovNow - camera.fov) * Math.min(1, dt * 6);
        camera.updateProjectionMatrix();
      }
    }

    if (state.nearbyAction) {
      dom.proxTxt.textContent = state.nearbyAction.text;
      dom.proxBtn.textContent = state.nearbyAction.btn;
      dom.prox.classList.add("show");
    } else {
      dom.prox.classList.remove("show");
    }

    var cw = dom.canvas.clientWidth || 1, ch = dom.canvas.clientHeight || 1;
    var activeCutId = (state.cutawayMode && state.scale === "system" && getSelectedPlanet()) ? getSelectedPlanet().id : null;
    // En vuelo a un planeta se ve solo su etiqueta; en saltos y descensos se ocultan todas. En reposo, las que se pisan se ocultan (gana la más cercana)
    var travMesh = (state.travel && state.travel.planet) ? animData.planetMeshes[state.travel.planet.id] : null;
    var enVuelo = !!state.travel || !!(vuelo && vuelo.cruzando());
    var candidatas = [];
    for (var li = 0; li < animData.labels.length; li++) {
      var L = animData.labels[li];
      if (L.ownerCutawayId && L.ownerCutawayId !== activeCutId) {
        L.el.style.display = "none";
        continue;
      }
      if ((enVuelo && L.obj !== travMesh) || (vuelo && vuelo.mandaNave())) {
        L.el.style.display = "none";
        continue;
      }
      L.obj.getWorldPosition(_tmpV);
      _tmpV.y += L.dy;
      var distL = camera.position.distanceTo(_tmpV);
      _tmpV.project(camera);
      if (_tmpV.z > 1 || _tmpV.z < -1) {
        L.el.style.display = "none";
      } else {
        candidatas.push({ L: L, x: Math.max(48, Math.min(cw - 48, (_tmpV.x * 0.5 + 0.5) * cw)), y: Math.max(24, Math.min(ch - 24, (-_tmpV.y * 0.5 + 0.5) * ch)), d: distL, fijo: L.obj === travMesh });
      }
    }
    candidatas.sort(function (a, b) { return (b.fijo - a.fijo) || (a.d - b.d); });
    var ocupadas = [];
    for (var ci = 0; ci < candidatas.length; ci++) {
      var C = candidatas[ci];
      C.L.el.style.display = "block";
      C.L.el.style.left = C.x + "px";
      C.L.el.style.top = C.y + "px";
      var rc = C.L.el.getBoundingClientRect();
      var solapa = false;
      if (!C.fijo) {
        for (var oi = 0; oi < ocupadas.length && !solapa; oi++) {
          var o = ocupadas[oi];
          solapa = rc.left < o.right + 4 && rc.right + 4 > o.left && rc.top < o.bottom + 4 && rc.bottom + 4 > o.top;
        }
      }
      if (solapa) C.L.el.style.display = "none";
      else ocupadas.push(rc);
    }

    if (vuelo && vuelo.cruzando()) vuelo.render(renderer, pintarEscena);
    else pintarEscena();
  }

  function pintarEscena() { if (composer) composer.render(); else renderer.render(scene, camera); }

  /* ==================== API PÚBLICA window.GameUniverse ==================== */
  function notifyState() {
    var snap = getCurrentState();
    for (var i = 0; i < state.listeners.length; i++) {
      try { state.listeners[i](snap); } catch (_) {}
    }
  }

  function getCurrentState() {
    var gal = getSelectedGalaxy(), sys = getSelectedSystem(), p = getSelectedPlanet();
    return {
      open: state.open,
      scale: state.scale,
      galaxyId: gal ? gal.id : "milkyway",
      galaxyName: gal ? gal.name : "Vía Láctea",
      systemId: sys ? sys.id : "sol",
      systemName: sys ? sys.name : "Sistema Solar",
      planetId: p ? p.id : null,
      planetName: p ? p.name : null,
      mode: state.scale === "surface" ? "surface" : "orbit"
    };
  }

  function openUniverse(opts) {
    opts = opts || {};
    if (document.pointerLockElement && document.exitPointerLock) {
      try { document.exitPointerLock(); } catch (_) {}
    }
    if (!state.open) {
      state.prevPaused = !!API.paused;
      API.paused = true;
      state.open = true;
      dom.root.classList.add("show");
      initRenderer();
    }
    if (opts.galaxyId) state.galaxyId = opts.galaxyId;
    if (opts.planet) {
      var p = DATA.findPlanet(opts.planet);
      if (p) { state.galaxyId = p.galaxyId; state.systemId = p.systemId; state.planetId = p.id; }
    } else if (opts.systemId) {
      var s = DATA.findSystem(opts.systemId);
      if (s) {
        state.galaxyId = s.galaxyId; state.systemId = s.id;
        state.planetId = s.planets[0] ? s.planets[0].id : null;
      }
    }
    setPilotMode(opts.pilotMode != null ? opts.pilotMode : true);
    setScale(opts.scale || (opts.mode === "surface" ? "surface" : "system"), { aPie: opts.aPie });
    handleResize();
    lastNow = performance.now();
    if (!rafId) animate();
  }

  function closeUniverse() {
    drawHopStreaks(0);
    state.open = false;
    state.entrySeq = null;
    cerrarVuelo();
    keys = {};
    if (dom.entryFx) dom.entryFx.classList.remove("show");
    if (window.PlanetGameplay && typeof window.PlanetGameplay.cleanup === "function") {
      window.PlanetGameplay.cleanup();
    }
    dom.root.classList.remove("show");
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    API.paused = state.prevPaused;
    notifyState();
    if (window.GameStory && typeof window.GameStory.refreshHUD === "function") {
      try { window.GameStory.refreshHUD(); } catch (_) {}
    }
  }

  injectStyles();
  buildDOM();
  if (window.GameReframe && typeof window.GameReframe.onChange === "function") {
    window.GameReframe.onChange(function (mode) {
      handleResize();
      if (state.open) showMomentary(mode.label, "Relación de aspecto y FOV Hor+ ajustados sin recortar la escena", 2200);
    });
  }

  window.GameUniverse = {
    open: openUniverse,
    close: closeUniverse,
    isOpen: function () { return state.open; },
    setScale: setScale,
    setPilotMode: setPilotMode,
    toggleCutaway: toggleCutawayMode,
    warpJump: warpJump,
    jumpToGalaxy: function (galId) { warpJump({ galaxyId: galId, scale: "galaxy" }); },
    jumpToSystem: function (sysId) { warpJump({ systemId: sysId, scale: "system" }); },
    jumpToPlanet: function (planetName, mode) {
      var p = DATA.findPlanet(planetName);
      if (!p) return;
      warpJump({ galaxyId: p.galaxyId, systemId: p.systemId, planetId: p.id, scale: mode === "surface" ? "surface" : "system", entrar: mode === "surface" });
    },
    getStorySlot: function () { return dom.storySlot; },
    getCurrentState: getCurrentState,
    onStateChange: function (cb) { if (typeof cb === "function") state.listeners.push(cb); }
  };
})();
