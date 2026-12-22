(function () {
  "use strict";

  window.PlanetCivilizations = window.PlanetCivilizations || {};

  // ===========================================================================
  // Helpers: Deterministic Noise, Safe Height, Vertex Sculpting & PBR Textures
  // ===========================================================================

  function safeHeight(getHeightAt, x, z) {
    if (typeof getHeightAt !== "function") return 0;
    var h = getHeightAt(x, z);
    return Number.isFinite(h) ? h : 0;
  }

  function hash3(x, y, z) {
    var n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function valueNoise3D(x, y, z) {
    var ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    var fx = smoothstep(x - ix);
    var fy = smoothstep(y - iy);
    var fz = smoothstep(z - iz);

    var n000 = hash3(ix, iy, iz);
    var n100 = hash3(ix + 1, iy, iz);
    var n010 = hash3(ix, iy + 1, iz);
    var n110 = hash3(ix + 1, iy + 1, iz);
    var n001 = hash3(ix, iy, iz + 1);
    var n101 = hash3(ix + 1, iy, iz + 1);
    var n011 = hash3(ix, iy + 1, iz + 1);
    var n111 = hash3(ix + 1, iy + 1, iz + 1);

    var nx00 = lerp(n000, n100, fx);
    var nx10 = lerp(n010, n110, fx);
    var nx01 = lerp(n001, n101, fx);
    var nx11 = lerp(n011, n111, fx);

    var nxy0 = lerp(nx00, nx10, fy);
    var nxy1 = lerp(nx01, nx11, fy);

    return lerp(nxy0, nxy1, fz);
  }

  function fbm3(x, y, z, octaves) {
    var sum = 0;
    var amp = 0.5;
    var freq = 1.0;
    var count = octaves || 3;
    for (var i = 0; i < count; i++) {
      sum += (valueNoise3D(x * freq, y * freq, z * freq) * 2 - 1) * amp;
      freq *= 2.03;
      amp *= 0.5;
    }
    return sum;
  }

  function makeSeededRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Sculpt an organic hill, cliff bluff, or mossy rock mass using FBM vertex
   * displacement and lush height/slope-based vertex colors.
   */
  function createSculptedHillGeometry(THREE, radius, detail, opts) {
    var geo = new THREE.IcosahedronGeometry(radius, detail);
    var pos = geo.attributes.position;
    var colors = new Float32Array(pos.count * 3);

    var sx = opts.scaleX || 1;
    var sy = opts.scaleY || 0.65;
    var sz = opts.scaleZ || 1;
    var freq = opts.noiseFreq || 0.22;
    var amp = opts.noiseAmp || 0.24;
    var seedX = opts.seedX || 0;
    var seedZ = opts.seedZ || 0;
    var flatTop = opts.flatTop || 0;
    var cliffSteep = opts.cliffSteep || false;

    var cGrassTop = new THREE.Color(opts.topColor || 0x4b8f3b);
    var cGrassSun = new THREE.Color(opts.sunColor || 0x7cb342);
    var cRock = new THREE.Color(opts.rockColor || 0x4a524c);
    var cDarkRock = new THREE.Color(opts.darkRockColor || 0x2f3834);
    var tmp = new THREE.Color();

    for (var i = 0; i < pos.count; i++) {
      var vx = pos.getX(i);
      var vy = pos.getY(i);
      var vz = pos.getZ(i);

      var nx = vx / radius;
      var ny = vy / radius;
      var nz = vz / radius;

      // Flatten underside so it sits cleanly into the valley floor
      var yFactor = ny < -0.15 ? -0.15 + (ny + 0.15) * 0.25 : ny;

      // Optional flat mesa top for waterfall cliffs
      if (flatTop > 0 && yFactor > flatTop) {
        yFactor = flatTop + (yFactor - flatTop) * 0.16;
      }

      var n = fbm3((vx + seedX) * freq, vy * freq * 1.15, (vz + seedZ) * freq, 3);
      var ridge = cliffSteep ? Math.abs(fbm3((vx + seedX) * freq * 1.8, vy * freq * 0.5, (vz + seedZ) * freq * 1.8, 2)) : 0;
      var disp = 1.0 + n * amp - ridge * (cliffSteep ? 0.16 : 0);

      var fx = vx * sx * disp;
      var fy = yFactor * radius * sy * (1.0 + n * amp * 0.65);
      var fz = vz * sz * disp;

      pos.setXYZ(i, fx, fy, fz);

      // Height + noise driven vertex coloring (lush mossy canopy on top, wet stone on cliff faces)
      var topMask = Math.max(0, Math.min(1, (yFactor - 0.12) / 0.52));
      if (cliffSteep) {
        topMask = Math.max(0, Math.min(1, (yFactor - (flatTop - 0.14)) / 0.18));
      }
      var rockMix = Math.max(0, Math.min(1, 0.5 + n * 0.8));
      tmp.copy(cDarkRock).lerp(cRock, rockMix);
      var grassMix = Math.max(0, Math.min(1, 0.45 + n * 0.9 + (nx * 0.25)));
      var lush = cGrassTop.clone().lerp(cGrassSun, grassMix);
      tmp.lerp(lush, topMask);

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  /**
   * Procedural PBR CanvasTexture for sleek solarpunk pearl-silver cladding
   * and glass-band skyscraper facades.
   */
  function createSolarpunkFacadeTextures(THREE) {
    var size = 256;
    var cCanvas = document.createElement("canvas");
    cCanvas.width = size;
    cCanvas.height = size;
    var ctx = cCanvas.getContext("2d");

    var bCanvas = document.createElement("canvas");
    bCanvas.width = size;
    bCanvas.height = size;
    var bctx = bCanvas.getContext("2d");

    // Pearlescent white-silver base gradient
    var grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, "#f2f7fa");
    grad.addColorStop(0.5, "#dce8ef");
    grad.addColorStop(1, "#c8dae4");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    bctx.fillStyle = "#808080";
    bctx.fillRect(0, 0, size, size);

    // Horizontal cyan-tinted glass window ribbons & vertical silver ribs
    for (var y = 8; y < size; y += 16) {
      ctx.fillStyle = "rgba(92, 168, 198, 0.42)";
      ctx.fillRect(0, y, size, 6);
      ctx.fillStyle = "rgba(255, 246, 214, 0.25)";
      ctx.fillRect(0, y + 1, size, 2);

      bctx.fillStyle = "#484848";
      bctx.fillRect(0, y, size, 6);
    }

    for (var x = 0; x < size; x += 32) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
      ctx.fillRect(x, 0, 3, size);
      bctx.fillStyle = "#c8c8c8";
      bctx.fillRect(x, 0, 3, size);
    }

    var map = new THREE.CanvasTexture(cCanvas);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 4);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;

    var bumpMap = new THREE.CanvasTexture(bCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(2, 4);

    return { map: map, bumpMap: bumpMap };
  }

  /**
   * Procedural texture for the cylindrical glass observation tower with
   * vertical silver mullions and warm lit observation decks.
   */
  function createGlassTowerTexture(THREE) {
    var size = 256;
    var canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext("2d");

    var grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, "rgba(180, 232, 248, 0.72)");
    grad.addColorStop(0.5, "rgba(130, 205, 224, 0.65)");
    grad.addColorStop(1, "rgba(220, 214, 170, 0.78)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Warm golden floor rings
    for (var y = 12; y < size; y += 24) {
      ctx.fillStyle = "rgba(255, 234, 168, 0.55)";
      ctx.fillRect(0, y, size, 4);
      ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
      ctx.fillRect(0, y + 4, size, 2);
    }

    // Fine vertical silver mullions
    for (var x = 0; x < size; x += 16) {
      ctx.fillStyle = "rgba(235, 246, 252, 0.65)";
      ctx.fillRect(x, 0, 2, size);
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * High-resolution 512x512 PBR Nature (Mossy Cliff Rock & Sunlit Grass)
   * with real Sobel Normal Map & Roughness Map to eliminate plastic/low-poly look.
   */
  function createNaturePBRMaps(THREE) {
    var S = 256;
    var cCv = document.createElement("canvas"); cCv.width = cCv.height = S;
    var cCtx = cCv.getContext("2d"), cImg = cCtx.createImageData(S, S), cd = cImg.data;
    var nCv = document.createElement("canvas"); nCv.width = nCv.height = S;
    var nCtx = nCv.getContext("2d"), nImg = nCtx.createImageData(S, S), nd = nImg.data;
    var rCv = document.createElement("canvas"); rCv.width = rCv.height = S;
    var rCtx = rCv.getContext("2d"), rImg = rCtx.createImageData(S, S), rd = rImg.data;
    var hBuf = new Float32Array(S * S);

    for (var y = 0; y < S; y++) {
      var v = y / S;
      for (var x = 0; x < S; x++) {
        var u = x / S;
        // Tileable multi-octave organic rock & moss micro-relief
        var angU = u * Math.PI * 2, angV = v * Math.PI * 2;
        var nx = Math.cos(angU) * 1.6, ny = Math.sin(angU) * 1.6;
        var nz = Math.cos(angV) * 1.6, nw = Math.sin(angV) * 1.6;
        var n1 = fbm3(nx * 1.4 + 3.1, ny * 1.4 + nz * 0.8, nw * 1.4 + 1.7, 4);
        var n2 = fbm3(nx * 4.5 + 11.2, ny * 4.5 - nw * 2.1, nz * 4.5 + 5.4, 3);
        var ridge = 1.0 - Math.abs(n2);
        var h = 0.5 + n1 * 0.38 + ridge * 0.22;
        hBuf[y * S + x] = h;

        var shade = Math.max(0.68, Math.min(1.18, 0.78 + h * 0.36));
        var idx = (y * S + x) * 4;
        cd[idx]     = Math.min(255, Math.round(212 * shade));
        cd[idx + 1] = Math.min(255, Math.round(224 * shade));
        cd[idx + 2] = Math.min(255, Math.round(206 * shade));
        cd[idx + 3] = 255;

        var rVal = Math.max(120, Math.min(245, Math.round(230 - ridge * 68)));
        rd[idx] = rd[idx + 1] = rd[idx + 2] = rVal;
        rd[idx + 3] = 255;
      }
    }
    // Sobel Normal Map
    var st = 4.8;
    for (var y2 = 0; y2 < S; y2++) {
      var ym = (y2 - 1 + S) % S, yp = (y2 + 1) % S;
      for (var x2 = 0; x2 < S; x2++) {
        var xm = (x2 - 1 + S) % S, xp = (x2 + 1) % S;
        var dx = (hBuf[ym * S + xp] + 2 * hBuf[y2 * S + xp] + hBuf[yp * S + xp]) -
                 (hBuf[ym * S + xm] + 2 * hBuf[y2 * S + xm] + hBuf[yp * S + xm]);
        var dy = (hBuf[yp * S + xm] + 2 * hBuf[yp * S + x2] + hBuf[yp * S + xp]) -
                 (hBuf[ym * S + xm] + 2 * hBuf[ym * S + x2] + hBuf[ym * S + xp]);
        var gx = -dx * st, gy = -dy * st, gz = 1.0;
        var inv = 1.0 / (Math.hypot(gx, gy, gz) || 1.0);
        var i2 = (y2 * S + x2) * 4;
        nd[i2]     = Math.round((gx * inv * 0.5 + 0.5) * 255);
        nd[i2 + 1] = Math.round((gy * inv * 0.5 + 0.5) * 255);
        nd[i2 + 2] = Math.round((gz * inv * 0.5 + 0.5) * 255);
        nd[i2 + 3] = 255;
      }
    }
    cCtx.putImageData(cImg, 0, 0);
    nCtx.putImageData(nImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    var map = new THREE.CanvasTexture(cCv);
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(4, 4);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    var normalMap = new THREE.CanvasTexture(nCv);
    normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping; normalMap.repeat.set(4, 4);
    var roughnessMap = new THREE.CanvasTexture(rCv);
    roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping; roughnessMap.repeat.set(4, 4);
    return { map: map, normalMap: normalMap, roughnessMap: roughnessMap };
  }

  /**
   * Dappled sunlit botanical foliage texture + bump map so tree canopies look organic & lush.
   */
  function createFoliageLeafMaps(THREE) {
    var S = 256;
    var cv = document.createElement("canvas"); cv.width = cv.height = S;
    var ctx = cv.getContext("2d");
    ctx.fillStyle = "#35782e";
    ctx.fillRect(0, 0, S, S);
    var bCv = document.createElement("canvas"); bCv.width = bCv.height = S;
    var bCtx = bCv.getContext("2d");
    bCtx.fillStyle = "#505050";
    bCtx.fillRect(0, 0, S, S);
    var lrng = makeSeededRng(42429);
    var palette = ["#2b6a27", "#3f8d34", "#55a43d", "#74bd46", "#8fcf54", "#245721"];
    for (var i = 0; i < 650; i++) {
      var lx = lrng() * S, ly = lrng() * S;
      var rx = 5 + lrng() * 11, ry = 3 + lrng() * 6;
      var rot = lrng() * Math.PI * 2;
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(rot);
      ctx.fillStyle = palette[Math.floor(lrng() * palette.length)];
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      bCtx.save(); bCtx.translate(lx, ly); bCtx.rotate(rot);
      var bv = Math.round(115 + lrng() * 130);
      bCtx.fillStyle = "rgb(" + bv + "," + bv + "," + bv + ")";
      bCtx.beginPath(); bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); bCtx.fill();
      bCtx.restore();
    }
    var map = new THREE.CanvasTexture(cv);
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(2, 2);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    var bumpMap = new THREE.CanvasTexture(bCv);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping; bumpMap.repeat.set(2, 2);
    return { map: map, bumpMap: bumpMap };
  }

  // ===========================================================================
  // Custom GLSL Shaders: Animated Waterfalls & Crystal Turquoise River
  // ===========================================================================

  function createWaterfallMaterial(THREE, uniforms) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: uniforms.uTime,
        uSpeed: { value: 1.35 },
        uColorTop: { value: new THREE.Color(0xcff8ff) },
        uColorMid: { value: new THREE.Color(0x52d6e0) },
        uColorFoam: { value: new THREE.Color(0xffffff) }
      },
      vertexShader: [
        "varying vec2 vUv;",
        "uniform float uTime;",
        "void main() {",
        "  vUv = uv;",
        "  vec3 p = position;",
        "  float wave = sin(uv.y * 14.0 + uTime * 5.0 + uv.x * 8.0) * 0.14;",
        "  p.z += wave * sin(uv.y * 3.14159);",
        "  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);",
        "}"
      ].join("\n"),
      fragmentShader: [
        "varying vec2 vUv;",
        "uniform float uTime;",
        "uniform float uSpeed;",
        "uniform vec3 uColorTop;",
        "uniform vec3 uColorMid;",
        "uniform vec3 uColorFoam;",
        "",
        "float hash(vec2 p) {",
        "  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);",
        "}",
        "float noise(vec2 p) {",
        "  vec2 i = floor(p);",
        "  vec2 f = fract(p);",
        "  f = f * f * (3.0 - 2.0 * f);",
        "  return mix(",
        "    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),",
        "    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),",
        "    f.y",
        "  );",
        "}",
        "void main() {",
        "  vec2 uv1 = vec2(vUv.x * 9.0, vUv.y * 3.5 + uTime * uSpeed);",
        "  vec2 uv2 = vec2(vUv.x * 18.0 + 2.3, vUv.y * 6.0 + uTime * uSpeed * 1.45);",
        "  float n1 = noise(uv1);",
        "  float n2 = noise(uv2);",
        "  float streaks = smoothstep(0.28, 0.85, n1 * 0.65 + n2 * 0.45);",
        "  float edgeFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);",
        "  float topCrest = smoothstep(0.82, 1.0, vUv.y);",
        "  float bottomSplash = smoothstep(0.24, 0.0, vUv.y);",
        "  vec3 col = mix(uColorMid, uColorTop, vUv.y * 0.65 + streaks * 0.35);",
        "  col = mix(col, uColorFoam, clamp(streaks * 0.55 + topCrest * 0.75 + bottomSplash * 0.85, 0.0, 1.0));",
        "  float alpha = edgeFade * clamp(0.45 + streaks * 0.45 + bottomSplash * 0.35 + topCrest * 0.3, 0.0, 0.94);",
        "  gl_FragColor = vec4(col, alpha);",
        "}"
      ].join("\n"),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
  }

  function createTurquoiseRiverMaterial(THREE, uniforms) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: uniforms.uTime,
        uDeepColor: { value: new THREE.Color(0x0b7b8a) },
        uShallowColor: { value: new THREE.Color(0x3ad5cf) },
        uSunColor: { value: new THREE.Color(0xfff4cf) }
      },
      vertexShader: [
        "varying vec2 vUv;",
        "varying vec3 vWorldPos;",
        "uniform float uTime;",
        "void main() {",
        "  vUv = uv;",
        "  vec3 p = position;",
        "  float ripple = sin(p.x * 0.45 + uTime * 1.6) * cos(p.z * 0.35 - uTime * 1.2) * 0.06;",
        "  p.y += ripple;",
        "  vec4 wp = modelMatrix * vec4(p, 1.0);",
        "  vWorldPos = wp.xyz;",
        "  gl_Position = projectionMatrix * viewMatrix * wp;",
        "}"
      ].join("\n"),
      fragmentShader: [
        "varying vec2 vUv;",
        "varying vec3 vWorldPos;",
        "uniform float uTime;",
        "uniform vec3 uDeepColor;",
        "uniform vec3 uShallowColor;",
        "uniform vec3 uSunColor;",
        "",
        "float hash(vec2 p) {",
        "  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);",
        "}",
        "float noise(vec2 p) {",
        "  vec2 i = floor(p);",
        "  vec2 f = fract(p);",
        "  f = f * f * (3.0 - 2.0 * f);",
        "  return mix(",
        "    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),",
        "    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),",
        "    f.y",
        "  );",
        "}",
        "void main() {",
        "  vec2 flow1 = vWorldPos.xz * 0.14 + vec2(uTime * 0.12, -uTime * 0.24);",
        "  vec2 flow2 = vWorldPos.xz * 0.28 + vec2(-uTime * 0.16, uTime * 0.18);",
        "  float n1 = noise(flow1);",
        "  float n2 = noise(flow2);",
        "  float caustic = smoothstep(0.45, 0.85, n1 * 0.55 + n2 * 0.55);",
        "  float shoreMask = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);",
        "  float edgeFoam = (1.0 - shoreMask) * (0.55 + 0.45 * n2);",
        "  vec3 col = mix(uShallowColor, uDeepColor, shoreMask * 0.72);",
        "  col += uSunColor * caustic * 0.28;",
        "  col = mix(col, vec3(0.92, 0.99, 1.0), clamp(edgeFoam * 0.7, 0.0, 0.85));",
        "  float glint = pow(max(0.0, n1 * n2), 3.0) * 1.1;",
        "  col += uSunColor * glint;",
        "  float alpha = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x) * 0.88;",
        "  gl_FragColor = vec4(col, alpha);",
        "}"
      ].join("\n"),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
  }

  // ===========================================================================
  // Organic Architecture & Ecological Builders
  // ===========================================================================

  /**
   * Build a curved ribbon mesh along a CatmullRomCurve3 (used for the turquoise
   * river, terraced solarpunk highways, and suspension bridge decks).
   */
  function createCurveRibbonGeometry(THREE, curve, segments, halfWidthFn) {
    var positions = [];
    var uvs = [];
    var indices = [];
    var up = new THREE.Vector3(0, 1, 0);
    var tangent = new THREE.Vector3();
    var side = new THREE.Vector3();

    for (var i = 0; i <= segments; i++) {
      var t = i / segments;
      var pt = curve.getPointAt(t);
      curve.getTangentAt(t, tangent);
      side.crossVectors(tangent, up);
      if (side.lengthSq() < 0.0001) {
        side.set(1, 0, 0);
      } else {
        side.normalize();
      }
      var hw = typeof halfWidthFn === "function" ? halfWidthFn(t) : halfWidthFn;

      positions.push(
        pt.x - side.x * hw, pt.y, pt.z - side.z * hw,
        pt.x + side.x * hw, pt.y, pt.z + side.z * hw
      );
      uvs.push(0, t, 1, t);

      if (i < segments) {
        var row = i * 2;
        indices.push(row, row + 1, row + 2);
        indices.push(row + 1, row + 3, row + 2);
      }
    }

    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  /**
   * Build one of the 4 Transparent Geodesic Glass Domes with delicate silver
   * geodesic lattice, warm interior golden glow, and lush miniature forest.
   */
  function buildGeodesicDome(THREE, x, y, z, radius, mats, rng) {
    var group = new THREE.Group();
    group.position.set(x, y, z);

    // Sculpted organic green plinth & pearlescent promenade ring
    var baseGeo = new THREE.CylinderGeometry(radius * 1.06, radius * 1.24, 1.8, 32);
    var baseMesh = new THREE.Mesh(baseGeo, mats.pearl);
    baseMesh.position.y = -0.7;
    group.add(baseMesh);

    var ringGeo = new THREE.TorusGeometry(radius * 1.03, 0.22, 12, 48);
    var ringMesh = new THREE.Mesh(ringGeo, mats.silverFrame);
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = 0.12;
    group.add(ringMesh);

    // Warm luminous golden promenade collar
    var glowRingGeo = new THREE.TorusGeometry(radius * 0.96, 0.1, 8, 42);
    var glowRing = new THREE.Mesh(glowRingGeo, mats.warmGlow);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.16;
    group.add(glowRing);

    // Interior lush garden floor
    var gardenGeo = new THREE.CylinderGeometry(radius * 0.94, radius * 0.98, 0.35, 28);
    var gardenMesh = new THREE.Mesh(gardenGeo, mats.lushGrass);
    gardenMesh.position.y = 0.05;
    group.add(gardenMesh);

    // Miniature organic forest & golden pavilion inside the dome
    var treeCount = Math.max(8, Math.floor(radius * 2.4));
    for (var i = 0; i < treeCount; i++) {
      var ang = (i / treeCount) * Math.PI * 2 + rng() * 0.4;
      var dist = (0.2 + rng() * 0.56) * radius;
      var tx = Math.cos(ang) * dist;
      var tz = Math.sin(ang) * dist;
      var maxDomeH = Math.sqrt(Math.max(0.2, radius * radius - dist * dist));
      var th = Math.min(maxDomeH * 0.62, 0.9 + rng() * (radius * 0.35));

      var trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.14, th * 0.55, 6),
        mats.bark
      );
      trunk.position.set(tx, 0.2 + th * 0.27, tz);
      group.add(trunk);

      var canopy = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.42 + rng() * (radius * 0.14), 1),
        i % 3 === 0 ? mats.canopyGold : mats.canopyEmerald
      );
      canopy.scale.set(1.25, 0.72, 1.25);
      canopy.position.set(tx, 0.25 + th * 0.6, tz);
      group.add(canopy);
    }

    // Central warm glowing conservatory spire inside the dome
    var coreProfile = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(radius * 0.22, 0.1),
      new THREE.Vector2(radius * 0.14, radius * 0.25),
      new THREE.Vector2(radius * 0.08, radius * 0.45),
      new THREE.Vector2(0.01, radius * 0.55)
    ];
    var coreMesh = new THREE.Mesh(new THREE.LatheGeometry(coreProfile, 16), mats.warmGlowSoft);
    coreMesh.position.y = 0.2;
    group.add(coreMesh);

    // Transparent curved glass hemisphere
    var glassGeo = new THREE.SphereGeometry(radius, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.52);
    var glassMesh = new THREE.Mesh(glassGeo, mats.domeGlass);
    group.add(glassMesh);

    // Delicate silver geodesic wireframe lattice (upper hemisphere)
    var icoGeo = new THREE.IcosahedronGeometry(radius * 1.006, 2);
    var icoPos = icoGeo.attributes.position;
    for (var v = 0; v < icoPos.count; v++) {
      var py = icoPos.getY(v);
      if (py < 0) {
        icoPos.setY(v, 0);
      }
    }
    var wireGeo = new THREE.WireframeGeometry(icoGeo);
    var wireLines = new THREE.LineSegments(wireGeo, mats.geodesicWire);
    group.add(wireLines);

    return { group: group, glowRing: glowRing, coreMesh: coreMesh };
  }

  /**
   * Build an arched suspension eco-bridge over the turquoise river using
   * CatmullRomCurve3 + TubeGeometry (no BoxGeometry).
   */
  function buildArchedBridge(THREE, startPt, endPt, archHeight, width, mats) {
    var group = new THREE.Group();
    var mid = new THREE.Vector3().addVectors(startPt, endPt).multiplyScalar(0.5);
    mid.y += archHeight;

    var q1 = new THREE.Vector3().lerpVectors(startPt, endPt, 0.25);
    q1.y += archHeight * 0.72;
    var q3 = new THREE.Vector3().lerpVectors(startPt, endPt, 0.75);
    q3.y += archHeight * 0.72;

    var deckCurve = new THREE.CatmullRomCurve3([startPt, q1, mid, q3, endPt]);
    var deckGeo = createCurveRibbonGeometry(THREE, deckCurve, 28, width * 0.5);
    var deckMesh = new THREE.Mesh(deckGeo, mats.pearl);
    deckMesh.userData.walkable = true;
    group.add(deckMesh);

    // Underside structural arch spine
    var spineCurve = new THREE.CatmullRomCurve3([
      startPt.clone().add(new THREE.Vector3(0, -0.35, 0)),
      q1.clone().add(new THREE.Vector3(0, -0.25, 0)),
      mid.clone().add(new THREE.Vector3(0, -0.22, 0)),
      q3.clone().add(new THREE.Vector3(0, -0.25, 0)),
      endPt.clone().add(new THREE.Vector3(0, -0.35, 0))
    ]);
    var spineMesh = new THREE.Mesh(
      new THREE.TubeGeometry(spineCurve, 28, 0.26, 8, false),
      mats.silverFrame
    );
    group.add(spineMesh);

    // Side suspension arches & graceful piers
    var dir = new THREE.Vector3().subVectors(endPt, startPt).normalize();
    var side = new THREE.Vector3(-dir.z, 0, dir.x).normalize();

    [-1, 1].forEach(function (sgn) {
      var offset = side.clone().multiplyScalar(sgn * width * 0.48);
      var archPts = [
        startPt.clone().add(offset),
        q1.clone().add(offset).add(new THREE.Vector3(0, archHeight * 0.65, 0)),
        mid.clone().add(offset).add(new THREE.Vector3(0, archHeight * 1.15, 0)),
        q3.clone().add(offset).add(new THREE.Vector3(0, archHeight * 0.65, 0)),
        endPt.clone().add(offset)
      ];
      var archCurve = new THREE.CatmullRomCurve3(archPts);
      var archTube = new THREE.Mesh(
        new THREE.TubeGeometry(archCurve, 24, 0.11, 6, false),
        mats.silverFrame
      );
      group.add(archTube);

      // Vertical suspender cables
      for (var c = 1; c <= 7; c++) {
        var ct = c / 8;
        var pBottom = deckCurve.getPointAt(ct).add(offset);
        var pTop = archCurve.getPointAt(ct);
        var cableH = Math.max(0.2, pTop.y - pBottom.y);
        var cable = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03, 0.03, cableH, 5),
          mats.silverFrame
        );
        cable.position.set(pBottom.x, pBottom.y + cableH * 0.5, pBottom.z);
        group.add(cable);
      }
    });

    // Tapered organic piers into the river
    [0.22, 0.5, 0.78].forEach(function (ptT) {
      var p = deckCurve.getPointAt(ptT);
      var pier = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.42, archHeight + 3.2, 10),
        mats.pearl
      );
      pier.position.set(p.x, p.y - (archHeight + 3.2) * 0.5 - 0.15, p.z);
      group.add(pier);
    });

    return group;
  }

  /**
   * Build one of the 7 aerodynamic white/silver horizon spires using smooth
   * LatheGeometry profiles (zero BoxGeometry).
   */
  function buildAerodynamicSpire(THREE, x, y, z, height, baseRadius, styleIdx, mats) {
    var group = new THREE.Group();
    group.position.set(x, y, z);

    var pts = [];
    var steps = 20;
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var r;
      if (styleIdx % 3 === 0) {
        // Tapered organic tulip-needle spire
        r = baseRadius * Math.pow(1 - t, 0.85) * (0.85 + 0.25 * Math.sin(t * Math.PI * 1.5));
      } else if (styleIdx % 3 === 1) {
        // Bulging aerodynamic teardrop tower
        r = baseRadius * (0.65 + 0.55 * Math.sin(t * Math.PI * 0.85)) * Math.pow(1 - t, 0.72);
      } else {
        // Sleek concave needle skyscraper
        r = baseRadius * Math.pow(1 - t, 1.35) * (1.0 + 0.12 * Math.sin(t * Math.PI * 4.0));
      }
      pts.push(new THREE.Vector2(Math.max(0.04, r), t * height));
    }
    pts.push(new THREE.Vector2(0.01, height * 1.08));

    var bodyGeo = new THREE.LatheGeometry(pts, 20);
    var body = new THREE.Mesh(bodyGeo, mats.spireFacade);
    group.add(body);

    // Sculpted silver fins along the tower silhouette
    for (var f = 0; f < 3; f++) {
      var ang = (f / 3) * Math.PI * 2;
      var finCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ang) * baseRadius * 0.95, 0, Math.sin(ang) * baseRadius * 0.95),
        new THREE.Vector3(Math.cos(ang) * baseRadius * 0.75, height * 0.45, Math.sin(ang) * baseRadius * 0.75),
        new THREE.Vector3(Math.cos(ang) * baseRadius * 0.22, height * 0.86, Math.sin(ang) * baseRadius * 0.22)
      ]);
      var fin = new THREE.Mesh(
        new THREE.TubeGeometry(finCurve, 14, baseRadius * 0.08, 6, false),
        mats.silverFrame
      );
      group.add(fin);
    }

    // Glowing sky-garden / observation collar
    var collarY = height * 0.62;
    var collarR = baseRadius * 0.48;
    var collar = new THREE.Mesh(
      new THREE.TorusGeometry(collarR, 0.14, 8, 24),
      mats.cyanGlow
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = collarY;
    group.add(collar);

    // Antenna pinnacle
    var antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.09, height * 0.18, 8),
      mats.silverFrame
    );
    antenna.position.y = height * 1.08 + height * 0.09;
    group.add(antenna);

    return group;
  }

  /**
   * Build the iconic Cylindrical Glass Observation Tower on the front-right
   * terraced hill with green botanical rings and flared lattice crown.
   */
  function buildObservationTower(THREE, x, y, z, mats) {
    var group = new THREE.Group();
    group.position.set(x, y, z);

    // Multi-tiered organic terraced podium
    for (var p = 0; p < 3; p++) {
      var pr = 5.4 - p * 1.15;
      var py = p * 0.95;
      var pod = new THREE.Mesh(
        new THREE.CylinderGeometry(pr, pr * 1.1, 0.85, 32),
        mats.pearl
      );
      pod.position.y = py;
      pod.userData.walkable = true;
      group.add(pod);

      var rim = new THREE.Mesh(
        new THREE.TorusGeometry(pr * 0.96, 0.24, 8, 32),
        mats.canopyEmerald
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = py + 0.45;
      group.add(rim);
    }

    // Main translucent glass cylinder shaft (open-ended & DoubleSide so player can see out from inside!)
    var towerH = 16.5;
    var towerR = 2.35;
    var glassCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(towerR, towerR * 1.04, towerH, 32, 1, true),
      mats.obsGlass
    );
    glassCyl.position.y = 2.4 + towerH * 0.5;
    group.add(glassCyl);

    // Walkable panoramic top observation deck inside the glass crown
    var topDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(towerR * 1.38, towerR * 1.25, 0.35, 32),
      mats.pearl
    );
    topDeck.position.y = 2.4 + towerH - 0.2;
    topDeck.userData.walkable = true;
    group.add(topDeck);

    // Luminous open entrance archway facing the terraced road (-X / +Z)
    var doorArch = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.14, 10, 20, Math.PI),
      mats.cyanGlow
    );
    doorArch.position.set(-towerR * 0.96, 2.55, 0.95);
    doorArch.rotation.y = Math.PI * 0.35;
    group.add(doorArch);

    // Warm luminous interior core column
    var coreCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(towerR * 0.52, towerR * 0.62, towerH * 0.96, 20),
      mats.warmGlowSoft
    );
    coreCyl.position.y = 2.4 + towerH * 0.5;
    group.add(coreCyl);

    // Botanical green balcony rings & silver structural hoops along the cylinder
    for (var b = 0; b < 5; b++) {
      var by = 4.5 + b * 2.95;
      var ring = new THREE.Mesh(
        new THREE.TorusGeometry(towerR * 1.08, 0.14, 10, 32),
        mats.silverFrame
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = by;
      group.add(ring);

      var greenRing = new THREE.Mesh(
        new THREE.TorusGeometry(towerR * 1.03, 0.22, 8, 28),
        b % 2 === 0 ? mats.canopyEmerald : mats.canopyGold
      );
      greenRing.rotation.x = Math.PI / 2;
      greenRing.position.y = by + 0.14;
      group.add(greenRing);
    }

    // Flared filigree lattice crown at the top (matching reference image)
    var crownPts = [
      new THREE.Vector2(towerR * 1.02, 0),
      new THREE.Vector2(towerR * 1.15, 1.4),
      new THREE.Vector2(towerR * 1.38, 3.0),
      new THREE.Vector2(towerR * 1.45, 3.6)
    ];
    var crownGeo = new THREE.LatheGeometry(crownPts, 18);
    var crownWire = new THREE.LineSegments(
      new THREE.WireframeGeometry(crownGeo),
      mats.geodesicWire
    );
    crownWire.position.y = 2.4 + towerH;
    group.add(crownWire);

    var crownHalo = new THREE.Mesh(
      new THREE.TorusGeometry(towerR * 1.44, 0.12, 8, 32),
      mats.silverFrame
    );
    crownHalo.rotation.x = Math.PI / 2;
    crownHalo.position.y = 2.4 + towerH + 3.6;
    group.add(crownHalo);

    return group;
  }

  /**
   * Build the Ultra-Tall Space Elevator Spire (h = 110) piercing the sky
   * toward the moons, with an animated orbital climber pod.
   */
  function buildSpaceElevator(THREE, x, y, z, mats) {
    var group = new THREE.Group();
    group.position.set(x, y, z);

    var totalH = 110;

    // Sculpted aerodynamic anchor base (LatheGeometry)
    var basePts = [
      new THREE.Vector2(4.6, 0),
      new THREE.Vector2(3.4, 3.5),
      new THREE.Vector2(2.0, 9.0),
      new THREE.Vector2(1.05, 18.0),
      new THREE.Vector2(0.55, 32.0),
      new THREE.Vector2(0.28, 55.0),
      new THREE.Vector2(0.14, totalH)
    ];
    var spireMesh = new THREE.Mesh(new THREE.LatheGeometry(basePts, 20), mats.spireFacade);
    group.add(spireMesh);

    // 4 curving buttress ribs anchoring the base
    for (var i = 0; i < 4; i++) {
      var ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      var ribCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ang) * 5.8, -1.0, Math.sin(ang) * 5.8),
        new THREE.Vector3(Math.cos(ang) * 2.8, 7.5, Math.sin(ang) * 2.8),
        new THREE.Vector3(Math.cos(ang) * 0.9, 22.0, Math.sin(ang) * 0.9)
      ]);
      var rib = new THREE.Mesh(
        new THREE.TubeGeometry(ribCurve, 16, 0.24, 8, false),
        mats.silverFrame
      );
      group.add(rib);
    }

    // Subtle glowing energy guide filament running all the way to h = 110
    var beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.16, totalH, 10),
      mats.elevatorBeam
    );
    beam.position.y = totalH * 0.5;
    group.add(beam);

    // Animated orbital climber pod ring
    var climber = new THREE.Group();
    var podBody = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.22, 10, 24),
      mats.cyanGlow
    );
    podBody.rotation.x = Math.PI / 2;
    climber.add(podBody);

    var podShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 14, 10),
      mats.pearl
    );
    podShell.scale.set(1.2, 1.9, 1.2);
    climber.add(podShell);
    climber.position.y = 24;
    group.add(climber);

    return { group: group, climber: climber, totalH: totalH };
  }

  /**
   * Build an aerodynamic White Space Shuttle with sculpted fuselage, swept
   * delta wings, glass cockpit canopy, engine glow, and luminous contrail.
   */
  function buildSpaceShuttle(THREE, mats) {
    var group = new THREE.Group();

    // Fuselage sculpted with LatheGeometry aligned along +Z
    var fusePts = [
      new THREE.Vector2(0.01, 2.3),
      new THREE.Vector2(0.28, 1.5),
      new THREE.Vector2(0.52, 0.4),
      new THREE.Vector2(0.56, -0.8),
      new THREE.Vector2(0.42, -1.7),
      new THREE.Vector2(0.22, -2.0)
    ];
    var fuseGeo = new THREE.LatheGeometry(fusePts, 16);
    fuseGeo.rotateX(Math.PI / 2);
    var fuselage = new THREE.Mesh(fuseGeo, mats.pearl);
    fuselage.scale.set(1.15, 0.72, 1.0);
    group.add(fuselage);

    // Swept delta wings via ExtrudeGeometry (curved organic airfoil planform)
    var wingShape = new THREE.Shape();
    wingShape.moveTo(0, 1.15);
    wingShape.quadraticCurveTo(0.85, 0.2, 2.25, -1.25);
    wingShape.quadraticCurveTo(1.4, -1.6, 0, -1.55);
    wingShape.quadraticCurveTo(-1.4, -1.6, -2.25, -1.25);
    wingShape.quadraticCurveTo(-0.85, 0.2, 0, 1.15);

    var wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.06,
      bevelSegments: 2
    });
    wingGeo.rotateX(Math.PI / 2);
    var wings = new THREE.Mesh(wingGeo, mats.pearl);
    wings.position.y = -0.05;
    group.add(wings);

    // Swept vertical tail fin
    var finShape = new THREE.Shape();
    finShape.moveTo(0, -0.4);
    finShape.quadraticCurveTo(0, 0.5, -0.95, 1.15);
    finShape.lineTo(-1.35, 1.05);
    finShape.quadraticCurveTo(-1.05, 0.2, -1.3, -0.4);
    finShape.closePath();

    var finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2
    });
    finGeo.rotateY(Math.PI / 2);
    var fin = new THREE.Mesh(finGeo, mats.silverFrame);
    fin.position.set(-0.035, 0.22, -0.5);
    group.add(fin);

    // Sleek dark-cyan cockpit canopy
    var canopy = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 14, 10),
      mats.cockpitGlass
    );
    canopy.scale.set(0.85, 0.55, 1.85);
    canopy.position.set(0, 0.26, 0.72);
    group.add(canopy);

    // Twin cyan thruster nozzles & luminous contrail cone
    [-0.22, 0.22].forEach(function (ex) {
      var nozzle = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 10, 8),
        mats.cyanGlow
      );
      nozzle.position.set(ex, -0.02, -2.02);
      group.add(nozzle);
    });

    var trailGeo = new THREE.ConeGeometry(0.28, 7.5, 10, 1, true);
    trailGeo.rotateX(-Math.PI / 2);
    var trail = new THREE.Mesh(trailGeo, mats.contrail);
    trail.position.set(0, -0.02, -5.8);
    group.add(trail);

    return { group: group, trail: trail };
  }

  /**
   * Build a sleek curved white eco-boat gliding along the turquoise river.
   */
  function buildEcoBoat(THREE, mats) {
    var group = new THREE.Group();

    var hullPts = [
      new THREE.Vector2(0.01, 1.2),
      new THREE.Vector2(0.32, 0.6),
      new THREE.Vector2(0.42, -0.1),
      new THREE.Vector2(0.34, -0.85),
      new THREE.Vector2(0.01, -1.05)
    ];
    var hullGeo = new THREE.LatheGeometry(hullPts, 14);
    hullGeo.rotateX(Math.PI / 2);
    var hull = new THREE.Mesh(hullGeo, mats.pearl);
    hull.scale.set(1.0, 0.42, 1.0);
    group.add(hull);

    var cabin = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 8),
      mats.cockpitGlass
    );
    cabin.scale.set(0.95, 0.55, 1.55);
    cabin.position.set(0, 0.18, -0.08);
    group.add(cabin);

    // Luminous V-wake trailing behind the boat
    var wakeGeo = new THREE.ConeGeometry(0.46, 2.8, 8, 1, true);
    wakeGeo.rotateX(-Math.PI / 2);
    var wake = new THREE.Mesh(wakeGeo, mats.wakeMat);
    wake.scale.set(1.0, 0.15, 1.0);
    wake.position.set(0, -0.05, -2.25);
    group.add(wake);

    return group;
  }

  // ===========================================================================
  // Main Civilization Registration: Gliese 667 C c — Organic Solarpunk Utopia
  // ===========================================================================

  window.PlanetCivilizations["gliese-667-c-c"] = function (root, THREE, planet, getHeightAt) {
    var rng = makeSeededRng(6672026);
    var baseY = safeHeight(getHeightAt, 0, 0);
    var waterY = baseY + 0.35;

    var sharedUniforms = {
      uTime: { value: 0 }
    };

    // --- Materials Palette (High-Realism PBR Solarpunk with Normal/Roughness Maps & HDRI Reflections) ---
    var facadeTex = createSolarpunkFacadeTextures(THREE);
    var towerTex = createGlassTowerTexture(THREE);
    var naturePBR = createNaturePBRMaps(THREE);
    var leafPBR = createFoliageLeafMaps(THREE);

    var mats = {
      terrain: new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: naturePBR.map,
        normalMap: naturePBR.normalMap,
        normalScale: new THREE.Vector2(1.45, 1.45),
        roughnessMap: naturePBR.roughnessMap,
        roughness: 0.88,
        metalness: 0.04,
        envMapIntensity: 0.9
      }),
      pearl: new THREE.MeshStandardMaterial({
        color: 0xd0dce4,
        bumpMap: facadeTex.bumpMap,
        bumpScale: 0.04,
        roughness: 0.38,
        metalness: 0.22,
        envMapIntensity: 0.55
      }),
      silverFrame: new THREE.MeshStandardMaterial({
        color: 0xbcccd8,
        roughness: 0.28,
        metalness: 0.72,
        envMapIntensity: 0.70
      }),
      spireFacade: new THREE.MeshStandardMaterial({
        map: facadeTex.map,
        bumpMap: facadeTex.bumpMap,
        bumpScale: 0.14,
        color: 0xd8e6f0,
        roughness: 0.32,
        metalness: 0.42,
        envMapIntensity: 0.65
      }),
      domeGlass: new THREE.MeshPhysicalMaterial
        ? new THREE.MeshPhysicalMaterial({
            color: 0xb2e2f2,
            roughness: 0.10,
            metalness: 0.08,
            transparent: true,
            opacity: 0.34,
            clearcoat: 0.75,
            clearcoatRoughness: 0.12,
            reflectivity: 0.75,
            envMapIntensity: 0.80,
            depthWrite: false,
            side: THREE.DoubleSide
          })
        : new THREE.MeshStandardMaterial({
            color: 0xb2e2f2,
            roughness: 0.12,
            metalness: 0.18,
            transparent: true,
            opacity: 0.34,
            envMapIntensity: 0.70,
            depthWrite: false,
            side: THREE.DoubleSide
          }),
      obsGlass: new THREE.MeshStandardMaterial({
        map: towerTex,
        color: 0xb8e4f2,
        roughness: 0.16,
        metalness: 0.30,
        transparent: true,
        opacity: 0.68,
        envMapIntensity: 0.72,
        side: THREE.DoubleSide
      }),
      geodesicWire: new THREE.LineBasicMaterial({
        color: 0xeaf4fa,
        transparent: true,
        opacity: 0.72
      }),
      cockpitGlass: new THREE.MeshStandardMaterial({
        color: 0x164a62,
        roughness: 0.1,
        metalness: 0.85
      }),
      warmGlow: new THREE.MeshStandardMaterial({
        color: 0xe8c47a,
        emissive: 0xd68c28,
        emissiveIntensity: 0.65,
        roughness: 0.38
      }),
      warmGlowSoft: new THREE.MeshStandardMaterial({
        color: 0xe6d09c,
        emissive: 0xd09638,
        emissiveIntensity: 0.45,
        roughness: 0.45,
        transparent: true,
        opacity: 0.76
      }),
      cyanGlow: new THREE.MeshStandardMaterial({
        color: 0x6cd0de,
        emissive: 0x1ea4be,
        emissiveIntensity: 0.65,
        roughness: 0.28
      }),
      elevatorBeam: new THREE.MeshBasicMaterial({
        color: 0xc2f6ff,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }),
      contrail: new THREE.MeshBasicMaterial({
        color: 0xe6fbff,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      }),
      wakeMat: new THREE.MeshBasicMaterial({
        color: 0xd9ffff,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        side: THREE.DoubleSide
      }),
      mistMat: new THREE.MeshBasicMaterial({
        color: 0xe8fbff,
        transparent: true,
        opacity: 0.32,
        depthWrite: false
      }),
      lushGrass: new THREE.MeshStandardMaterial({
        color: 0x5aa444,
        map: leafPBR.map,
        bumpMap: leafPBR.bumpMap,
        bumpScale: 0.09,
        roughness: 0.84,
        metalness: 0.02
      }),
      bark: new THREE.MeshStandardMaterial({
        color: 0x5c4632,
        normalMap: naturePBR.normalMap,
        normalScale: new THREE.Vector2(1.2, 1.2),
        roughness: 0.92
      }),
      canopyEmerald: new THREE.MeshStandardMaterial({
        color: 0xb8e89e,
        map: leafPBR.map,
        bumpMap: leafPBR.bumpMap,
        bumpScale: 0.14,
        roughness: 0.74,
        metalness: 0.02
      }),
      canopyGold: new THREE.MeshStandardMaterial({
        color: 0xd4f096,
        map: leafPBR.map,
        bumpMap: leafPBR.bumpMap,
        bumpScale: 0.14,
        roughness: 0.72
      }),
      goldBrass: new THREE.MeshStandardMaterial({
        color: 0xf0c25e,
        bumpMap: facadeTex.bumpMap,
        bumpScale: 0.06,
        roughness: 0.18,
        metalness: 0.90,
        emissive: 0x6b450e,
        emissiveIntensity: 0.24,
        envMapIntensity: 1.8
      }),
      cloudMat: new THREE.MeshStandardMaterial({
        color: 0xf6fbff,
        emissive: 0xdceeff,
        emissiveIntensity: 0.18,
        roughness: 0.92,
        metalness: 0.0,
        transparent: true,
        opacity: 0.86
      }),
      waterfall: createWaterfallMaterial(THREE, sharedUniforms),
      river: createTurquoiseRiverMaterial(THREE, sharedUniforms)
    };

    // =========================================================================
    // 1. VALLE VERDE, ACANTILADOS DE CASCADAS Y RÍO TURQUESA CRISTALINO
    // =========================================================================

    var valleyGroup = new THREE.Group();
    root.add(valleyGroup);
    var terrainMeshes = [];

    // Sculpted Western Waterfall Cliffs (-X)
    var cliffSpecs = [
      { x: -31, z: -2, r: 12.5, sx: 1.15, sy: 1.12, sz: 1.25, flatTop: 0.56, seedX: 11, seedZ: 4 },
      { x: -29, z: 12, r: 10.5, sx: 1.1, sy: 0.92, sz: 1.15, flatTop: 0.52, seedX: 27, seedZ: 19 },
      { x: -26, z: -18, r: 13.5, sx: 1.25, sy: 1.25, sz: 1.2, flatTop: 0.58, seedX: 43, seedZ: 8 },
      { x: -19, z: 22, r: 9.2, sx: 1.2, sy: 0.65, sz: 0.95, flatTop: 0.44, seedX: 59, seedZ: 31 }
    ];

    cliffSpecs.forEach(function (c) {
      var geo = createSculptedHillGeometry(THREE, c.r, 4, {
        scaleX: c.sx,
        scaleY: c.sy,
        scaleZ: c.sz,
        flatTop: c.flatTop,
        cliffSteep: true,
        noiseFreq: 0.16,
        noiseAmp: 0.22,
        seedX: c.seedX,
        seedZ: c.seedZ,
        topColor: 0x3e8234,
        sunColor: 0x82b846,
        rockColor: 0x4c5450,
        darkRockColor: 0x2c3431
      });
      var mesh = new THREE.Mesh(geo, mats.terrain);
      mesh.position.set(c.x, baseY - 0.8, c.z);
      mesh.userData.walkable = true;
      mesh.updateMatrixWorld(true);
      valleyGroup.add(mesh);
      terrainMeshes.push(mesh);
    });

    // Sculpted Eastern & Foreground Terraced Hills (+X) and Distant Mountain Ridge (-Z)
    var hillSpecs = [
      { x: 24, z: 6, r: 13.5, sx: 1.25, sy: 0.55, sz: 1.35, seedX: 71, seedZ: 12 },
      { x: 28, z: -12, r: 14.0, sx: 1.2, sy: 0.68, sz: 1.3, seedX: 89, seedZ: 25 },
      { x: 16, z: 20, r: 11.5, sx: 1.3, sy: 0.46, sz: 1.1, seedX: 103, seedZ: 37 },
      { x: -14, z: -38, r: 18.0, sx: 1.5, sy: 0.88, sz: 1.15, seedX: 117, seedZ: 48 },
      { x: 24, z: -48, r: 22.0, sx: 1.6, sy: 1.05, sz: 1.25, seedX: 131, seedZ: 63 },
      { x: 4, z: -56, r: 24.0, sx: 1.8, sy: 1.12, sz: 1.2, seedX: 149, seedZ: 79 }
    ];

    hillSpecs.forEach(function (h) {
      var geo = createSculptedHillGeometry(THREE, h.r, 4, {
        scaleX: h.sx,
        scaleY: h.sy,
        scaleZ: h.sz,
        noiseFreq: 0.14,
        noiseAmp: 0.24,
        seedX: h.seedX,
        seedZ: h.seedZ,
        topColor: 0x4b943a,
        sunColor: 0x8cc64b,
        rockColor: 0x566257,
        darkRockColor: 0x354038
      });
      var mesh = new THREE.Mesh(geo, mats.terrain);
      mesh.position.set(h.x, baseY - 1.2, h.z);
      mesh.userData.walkable = true;
      mesh.updateMatrixWorld(true);
      valleyGroup.add(mesh);
      terrainMeshes.push(mesh);
    });

    // Winding Turquoise River & Lagoon (CatmullRomCurve3 + custom ribbon + GLSL shader)
    var riverCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-12, waterY, 28),
      new THREE.Vector3(-5, waterY, 17),
      new THREE.Vector3(-10, waterY, 5),
      new THREE.Vector3(-3, waterY, -7),
      new THREE.Vector3(-9, waterY, -20),
      new THREE.Vector3(2, waterY, -34),
      new THREE.Vector3(8, waterY, -44)
    ]);

    var riverGeo = createCurveRibbonGeometry(THREE, riverCurve, 80, function (t) {
      return 7.2 + Math.sin(t * Math.PI * 3.0) * 2.6 + (t > 0.72 ? (t - 0.72) * 22.0 : 0);
    });
    var riverMesh = new THREE.Mesh(riverGeo, mats.river);
    valleyGroup.add(riverMesh);

    // Extra turquoise splash lagoon beneath the western waterfall cliffs
    var lagoonGeo = new THREE.CircleGeometry(11.5, 36);
    lagoonGeo.rotateX(-Math.PI / 2);
    var lagoonMesh = new THREE.Mesh(lagoonGeo, mats.river);
    lagoonMesh.position.set(-18.5, waterY - 0.02, 7.5);
    valleyGroup.add(lagoonMesh);

    // Animated GLSL Waterfall Curtains pouring down the western cliffs
    var waterfallSpecs = [
      { x: -20.8, yTop: baseY + 8.6, z: -1.5, w: 3.4, rotY: Math.PI * 0.44 },
      { x: -19.6, yTop: baseY + 8.2, z: 2.2, w: 2.4, rotY: Math.PI * 0.42 },
      { x: -19.8, yTop: baseY + 6.8, z: 11.4, w: 3.0, rotY: Math.PI * 0.36 },
      { x: -17.2, yTop: baseY + 5.2, z: 16.5, w: 2.6, rotY: Math.PI * 0.28 },
      { x: -15.4, yTop: baseY + 4.8, z: 19.2, w: 2.1, rotY: Math.PI * 0.22 }
    ];

    var mistPuffs = [];
    waterfallSpecs.forEach(function (wf, idx) {
      var h = wf.yTop - waterY + 0.6;
      var wfGeo = new THREE.PlaneGeometry(wf.w, h, 8, 16);
      // Curve the waterfall slightly outward as it falls
      var wp = wfGeo.attributes.position;
      for (var i = 0; i < wp.count; i++) {
        var py = wp.getY(i);
        var normY = (py + h * 0.5) / h; // 0 bottom, 1 top
        var archOut = Math.sin((1 - normY) * Math.PI * 0.5) * 1.15;
        wp.setZ(i, wp.getZ(i) + archOut);
      }
      wfGeo.computeVertexNormals();

      var wfMesh = new THREE.Mesh(wfGeo, mats.waterfall);
      wfMesh.position.set(wf.x, waterY + h * 0.5 - 0.3, wf.z);
      wfMesh.rotation.y = wf.rotY;
      valleyGroup.add(wfMesh);

      // Soft splash mist puffs at waterfall base
      for (var m = 0; m < 3; m++) {
        var puff = new THREE.Mesh(
          new THREE.IcosahedronGeometry(1.1 + m * 0.35, 1),
          mats.mistMat
        );
        var bx = wf.x + Math.sin(wf.rotY) * 1.4 + (m - 1) * 0.85;
        var bz = wf.z + Math.cos(wf.rotY) * 1.4 + (m - 1) * 0.45;
        puff.position.set(bx, waterY + 0.45, bz);
        puff.scale.set(1.4, 0.65, 1.4);
        valleyGroup.add(puff);
        mistPuffs.push({
          mesh: puff,
          baseY: waterY + 0.45,
          phase: idx * 1.3 + m * 2.1
        });
      }
    });

    // 3 Arched / Suspension Bridges crossing the turquoise river
    var bridge1 = buildArchedBridge(
      THREE,
      new THREE.Vector3(-12.5, waterY + 0.8, 15.2),
      new THREE.Vector3(3.5, waterY + 1.1, 13.8),
      2.3,
      2.0,
      mats
    );
    var bridge2 = buildArchedBridge(
      THREE,
      new THREE.Vector3(-13.8, waterY + 0.7, 1.6),
      new THREE.Vector3(1.8, waterY + 0.9, 2.8),
      2.0,
      1.65,
      mats
    );
    var bridge3 = buildArchedBridge(
      THREE,
      new THREE.Vector3(-12.2, waterY + 0.7, -11.5),
      new THREE.Vector3(2.8, waterY + 0.85, -10.2),
      1.85,
      1.5,
      mats
    );
    valleyGroup.add(bridge1, bridge2, bridge3);

    // =========================================================================
    // 2. 4 DOMOS GEODÉSICOS DE CRISTAL TRANSPARENTE CON BOSQUES INTERIORES
    // =========================================================================

    var domesGroup = new THREE.Group();
    root.add(domesGroup);

    var domeSpecs = [
      { x: -13.5, y: waterY + 1.1, z: 7.2, r: 5.5 },   // West riverside hero dome
      { x: 6.2,   y: waterY + 1.0, z: 4.8, r: 5.2 },   // East riverside hero dome
      { x: 18.2,  y: baseY + 3.2,  z: -4.2, r: 4.0 },  // Mid-eastern hillside dome
      { x: 23.5,  y: baseY + 4.4,  z: -11.2, r: 3.6 }  // Upper-eastern hillside dome
    ];

    var animatedDomes = [];
    domeSpecs.forEach(function (d, idx) {
      var domeObj = buildGeodesicDome(THREE, d.x, d.y, d.z, d.r, mats, rng);
      domesGroup.add(domeObj.group);
      animatedDomes.push({
        glowRing: domeObj.glowRing,
        coreMesh: domeObj.coreMesh,
        phase: idx * 1.4
      });
    });

    // Warm golden interior lights for the two hero riverside domes
    var domeLight1 = new THREE.PointLight(0xffd080, 2.2, 26, 1.6);
    domeLight1.position.set(-13.5, waterY + 3.5, 7.2);
    root.add(domeLight1);

    var domeLight2 = new THREE.PointLight(0xffd68c, 2.2, 26, 1.6);
    domeLight2.position.set(6.2, waterY + 3.4, 4.8);
    root.add(domeLight2);

    // =========================================================================
    // 3. HORIZONTE DE 7 AGUJAS PLATEADAS, TORRE CILÍNDRICA Y ASCENSOR ESPACIAL
    // =========================================================================

    var skylineGroup = new THREE.Group();
    root.add(skylineGroup);

    // 7 Aerodynamic White/Silver Skyscrapers (LatheGeometry) in the northern valley
    var spireSpecs = [
      { x: -3.5, z: -34.0, h: 22.0, r: 1.55, style: 0 },
      { x: 1.2,  z: -36.5, h: 31.0, r: 1.85, style: 1 },
      { x: 5.4,  z: -35.0, h: 38.5, r: 2.05, style: 2 }, // Tallest hero spire
      { x: 9.2,  z: -37.2, h: 27.5, r: 1.70, style: 0 },
      { x: 12.8, z: -34.5, h: 21.0, r: 1.45, style: 1 },
      { x: -7.4, z: -36.8, h: 18.5, r: 1.40, style: 2 },
      { x: 3.0,  z: -41.0, h: 25.0, r: 1.60, style: 0 }
    ];

    spireSpecs.forEach(function (sp) {
      var sy = Math.max(baseY - 0.4, waterY - 0.1);
      var spire = buildAerodynamicSpire(THREE, sp.x, sy, sp.z, sp.h, sp.r, sp.style, mats);
      skylineGroup.add(spire);
    });

    // Cylindrical Glass Observation Tower on the front-right terraced hill
    var obsTower = buildObservationTower(THREE, 23.5, baseY + 4.8, 5.2, mats);
    root.add(obsTower);

    var towerLight = new THREE.PointLight(0xffe0a3, 1.8, 28, 1.6);
    towerLight.position.set(23.5, baseY + 13.5, 5.2);
    root.add(towerLight);

    // Sweeping Curved Terraced Highways / Promenades wrapping the right hillside
    var terraceCurves = [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(6.5, baseY + 1.4, 21.5),
        new THREE.Vector3(14.5, baseY + 3.2, 16.5),
        new THREE.Vector3(21.5, baseY + 4.4, 11.8),
        new THREE.Vector3(27.5, baseY + 5.1, 4.5),
        new THREE.Vector3(26.0, baseY + 4.6, -4.5)
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(9.5, baseY + 2.6, 17.5),
        new THREE.Vector3(17.2, baseY + 4.2, 12.5),
        new THREE.Vector3(23.0, baseY + 5.2, 7.2),
        new THREE.Vector3(25.2, baseY + 4.8, -0.5)
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(12.8, baseY + 1.8, 23.0),
        new THREE.Vector3(21.5, baseY + 2.9, 17.8),
        new THREE.Vector3(28.5, baseY + 3.8, 10.5)
      ])
    ];

    terraceCurves.forEach(function (curve, idx) {
      var hw = 1.15 - idx * 0.16;
      var roadGeo = createCurveRibbonGeometry(THREE, curve, 40, hw);
      var roadMesh = new THREE.Mesh(roadGeo, mats.pearl);
      roadMesh.userData.walkable = true;
      root.add(roadMesh);

      // Sleek silver railing tube along outer edge
      var railTube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 40, 0.14, 6, false),
        mats.silverFrame
      );
      railTube.position.y = 0.18;
      root.add(railTube);
    });

    // Ultra-Tall Space Elevator Spire (h = 110) on the distant mountain ridge
    var elevatorObj = buildSpaceElevator(THREE, 14.5, baseY + 6.5, -52.0, mats);
    root.add(elevatorObj.group);

    // =========================================================================
    // 3B. DETALLES SOLARPUNK DE REFERENCIA (COL_Detalles_Utopia) +
    //     CIUDAD COMPLETA + CLIMA ORBITAL DE GLIESE 667 C c (SISTEMA TRIPLE)
    // =========================================================================

    var utopiaDetailsGroup = new THREE.Group();
    root.add(utopiaDetailsGroup);

    // --- 3B.0 Clima Orbital Real de Gliese 667 C c (0.125 UA · Enana Roja M1.5V + Binaria A/B) ---
    // Luz solar cálida dorada-ámbar de Gliese 667 C (relleno muy sutil para no sobreexponer)
    var glieseSunLight = new THREE.DirectionalLight(0xffb86c, 0.20);
    glieseSunLight.position.set(48, 28, -92);
    root.add(glieseSunLight);

    // Luz de relleno del par estelar naranja Gliese 667 A & B (cuadrante opuesto a ~230 UA)
    var glieseABLight = new THREE.DirectionalLight(0xffb878, 0.12);
    glieseABLight.position.set(-46, 56, -86);
    root.add(glieseABLight);

    // Disco solar gigante de Gliese 667 C + corona atmosférica en el cielo
    var sunCGroup = new THREE.Group();
    sunCGroup.position.set(46, baseY + 54, -124);
    var sunCDisk = new THREE.Mesh(
      new THREE.SphereGeometry(11.5, 28, 20),
      new THREE.MeshBasicMaterial({ color: 0xffb366 })
    );
    var sunCCorona = new THREE.Mesh(
      new THREE.SphereGeometry(16.8, 24, 18),
      new THREE.MeshBasicMaterial({
        color: 0xffd299,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    sunCGroup.add(sunCDisk, sunCCorona);
    utopiaDetailsGroup.add(sunCGroup);

    // Par binario brillante Gliese 667 A (K3V) y Gliese 667 B (K5V) visibles en el cielo
    var sunADisk = new THREE.Mesh(
      new THREE.SphereGeometry(3.2, 20, 14),
      new THREE.MeshBasicMaterial({ color: 0xffcf88 })
    );
    sunADisk.position.set(-42, baseY + 62, -120);
    var sunAHalo = new THREE.Mesh(
      new THREE.SphereGeometry(5.6, 16, 12),
      new THREE.MeshBasicMaterial({
        color: 0xffbc6e,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    sunAHalo.position.copy(sunADisk.position);

    var sunBDisk = new THREE.Mesh(
      new THREE.SphereGeometry(2.3, 18, 12),
      new THREE.MeshBasicMaterial({ color: 0xffb86c })
    );
    sunBDisk.position.set(-34, baseY + 66, -122);
    var sunBHalo = new THREE.Mesh(
      new THREE.SphereGeometry(4.2, 16, 12),
      new THREE.MeshBasicMaterial({
        color: 0xffa654,
        transparent: true,
        opacity: 0.25,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    sunBHalo.position.copy(sunBDisk.position);
    utopiaDetailsGroup.add(sunADisk, sunAHalo, sunBDisk, sunBHalo);

    // Vientos Alisios de la Zona Terminadora: Nubes altas deslizándose + Bruma del valle + Rayos solares
    var orbitalClouds = [];
    var orbitalCloudSpecs = [
      { x: -34, y: baseY + 32, z: -26, sx: 11.0, sy: 2.0, sz: 5.5, sp: 0.55 },
      { x: -8,  y: baseY + 36, z: -44, sx: 14.0, sy: 2.4, sz: 6.5, sp: 0.42 },
      { x: 24,  y: baseY + 34, z: -30, sx: 12.5, sy: 2.2, sz: 5.8, sp: 0.48 },
      { x: 42,  y: baseY + 38, z: -50, sx: 15.0, sy: 2.6, sz: 7.0, sp: 0.36 },
      { x: -46, y: baseY + 35, z: 6,   sx: 12.0, sy: 2.1, sz: 5.2, sp: 0.52 },
      { x: 12,  y: baseY + 30, z: 16,  sx: 10.5, sy: 1.8, sz: 4.8, sp: 0.60 }
    ];
    orbitalCloudSpecs.forEach(function (cs, idx) {
      var cMesh = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.0, 2),
        mats.cloudMat
      );
      cMesh.scale.set(cs.sx, cs.sy, cs.sz);
      cMesh.position.set(cs.x, cs.y, cs.z);
      utopiaDetailsGroup.add(cMesh);
      orbitalClouds.push({
        mesh: cMesh,
        baseX: cs.x,
        baseY: cs.y,
        speed: cs.sp,
        phase: idx * 1.15
      });
    });

    // Rayos de sol dorados suaves filtrándose por la atmósfera húmeda de Gliese 667 C c
    var sunBeamMat = new THREE.MeshBasicMaterial({
      color: 0xffe4b8,
      transparent: true,
      opacity: 0.032,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    var sunBeams = [];
    [
      { x: -12, y: baseY + 18, z: -12, r: 6.5, h: 42 },
      { x: 10,  y: baseY + 19, z: -18, r: 7.5, h: 44 },
      { x: 22,  y: baseY + 17, z: 2,   r: 5.8, h: 38 }
    ].forEach(function (sb, idx) {
      var beam = new THREE.Mesh(
        new THREE.CylinderGeometry(sb.r * 0.45, sb.r * 1.35, sb.h, 14, 1, true),
        sunBeamMat
      );
      beam.position.set(sb.x, sb.y, sb.z);
      beam.rotation.z = 0.28;
      beam.rotation.x = 0.14;
      utopiaDetailsGroup.add(beam);
      sunBeams.push({ mesh: beam, phase: idx * 1.9 });
    });

    // --- 3B.0b Distrito Urbano Completo: 14 Torres Orgánicas Medias + 5 Puentes Aéreos + 4 Muelles ---
    var midTowerCoords = [
      { x: -11.5, z: -31.5, r: 1.25, h: 12.5 },
      { x: -6.0,  z: -32.2, r: 1.35, h: 14.8 },
      { x: -1.2,  z: -30.5, r: 1.20, h: 13.2 },
      { x: 3.4,   z: -31.0, r: 1.30, h: 15.5 },
      { x: 7.8,   z: -31.8, r: 1.25, h: 14.2 },
      { x: 11.6,  z: -30.2, r: 1.18, h: 12.8 },
      { x: 15.4,  z: -32.5, r: 1.22, h: 13.6 },
      { x: -10.8, z: -38.5, r: 1.30, h: 15.0 },
      { x: -3.2,  z: -40.2, r: 1.40, h: 17.0 },
      { x: 7.2,   z: -41.0, r: 1.35, h: 16.2 },
      { x: 14.2,  z: -38.8, r: 1.25, h: 14.4 },
      { x: 19.2,  z: -24.5, r: 1.15, h: 11.5 },
      { x: 12.5,  z: -22.8, r: 1.10, h: 10.8 },
      { x: -14.2, z: -26.5, r: 1.18, h: 11.8 }
    ];
    midTowerCoords.forEach(function (mt, idx) {
      var tg = new THREE.Group();
      var baseH = Math.max(baseY - 0.2, waterY + 0.1);
      tg.position.set(mt.x, baseH, mt.z);

      var lower = new THREE.Mesh(
        new THREE.CylinderGeometry(mt.r * 0.82, mt.r, mt.h * 0.55, 16),
        mats.pearl
      );
      lower.position.y = mt.h * 0.275;
      tg.add(lower);

      var upper = new THREE.Mesh(
        new THREE.CylinderGeometry(mt.r * 0.56, mt.r * 0.80, mt.h * 0.45, 16),
        mats.obsGlass
      );
      upper.position.y = mt.h * 0.775;
      tg.add(upper);

      var greenRing = new THREE.Mesh(
        new THREE.TorusGeometry(mt.r * 0.86, 0.14, 8, 20),
        mats.lushGrass
      );
      greenRing.rotation.x = Math.PI / 2;
      greenRing.position.y = mt.h * 0.55;
      tg.add(greenRing);

      var glowCollar = new THREE.Mesh(
        new THREE.TorusGeometry(mt.r * 0.62, 0.08, 8, 18),
        idx % 2 === 0 ? mats.warmGlow : mats.cyanGlow
      );
      glowCollar.rotation.x = Math.PI / 2;
      glowCollar.position.y = mt.h * 0.96;
      tg.add(glowCollar);

      var cap = new THREE.Mesh(
        new THREE.ConeGeometry(mt.r * 0.42, mt.h * 0.22, 12),
        mats.silverFrame
      );
      cap.position.y = mt.h * 1.11;
      tg.add(cap);

      utopiaDetailsGroup.add(tg);
    });

    // 5 Puentes Aéreos Luminosos (Skybridges) enlazando el horizonte urbano
    [
      [new THREE.Vector3(-3.5, baseY + 13.5, -34.0), new THREE.Vector3(1.2, baseY + 15.2, -36.5)],
      [new THREE.Vector3(1.2, baseY + 16.5, -36.5), new THREE.Vector3(5.4, baseY + 18.0, -35.0)],
      [new THREE.Vector3(5.4, baseY + 15.0, -35.0), new THREE.Vector3(9.2, baseY + 14.0, -37.2)],
      [new THREE.Vector3(9.2, baseY + 12.2, -37.2), new THREE.Vector3(12.8, baseY + 11.5, -34.5)],
      [new THREE.Vector3(-7.4, baseY + 10.5, -36.8), new THREE.Vector3(-3.5, baseY + 11.8, -34.0)]
    ].forEach(function (pair) {
      var mid = pair[0].clone().lerp(pair[1], 0.5);
      mid.y += 1.4;
      var sbCurve = new THREE.CatmullRomCurve3([pair[0], mid, pair[1]]);
      var sbTube = new THREE.Mesh(
        new THREE.TubeGeometry(sbCurve, 18, 0.26, 8, false),
        mats.obsGlass
      );
      var sbGlow = new THREE.Mesh(
        new THREE.TubeGeometry(sbCurve, 18, 0.08, 6, false),
        mats.warmGlow
      );
      sbGlow.position.y = -0.22;
      utopiaDetailsGroup.add(sbTube, sbGlow);
    });

    // 4 Muelles Fluviales Luminosos junto al río turquesa
    [
      { x: -1.8, z: 12.5, rot: 0.3 },
      { x: -11.2, z: -2.0, rot: -0.4 },
      { x: 2.2, z: -8.5, rot: 0.5 },
      { x: -3.2, z: -22.0, rot: -0.2 }
    ].forEach(function (pr) {
      var pier = new THREE.Mesh(
        new THREE.CylinderGeometry(1.65, 1.85, 0.35, 18),
        mats.pearl
      );
      pier.scale.set(1.45, 1.0, 0.82);
      pier.position.set(pr.x, waterY + 0.16, pr.z);
      pier.rotation.y = pr.rot;

      var pierRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.62, 0.07, 8, 20),
        mats.cyanGlow
      );
      pierRing.rotation.x = Math.PI / 2;
      pierRing.scale.set(1.45, 0.82, 1.0);
      pierRing.position.set(pr.x, waterY + 0.35, pr.z);
      pierRing.rotation.z = -pr.rot;

      utopiaDetailsGroup.add(pier, pierRing);
    });

    // --- 3B.1 Torre Dorada Escalonada (Stepped Golden Pagoda Tower) ---
    var pagodaGroup = new THREE.Group();
    pagodaGroup.position.set(15.2, baseY + 2.8, -13.5);

    // Sculpted stone & gold stepped pedestal
    var pagBase = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 4.4, 1.4, 24),
      mats.pearl
    );
    pagBase.position.y = 0.7;
    pagodaGroup.add(pagBase);

    var pagBaseRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.55, 0.18, 10, 32),
      mats.goldBrass
    );
    pagBaseRing.rotation.x = Math.PI / 2;
    pagBaseRing.position.y = 1.38;
    pagodaGroup.add(pagBaseRing);

    var pagTierY = 1.4;
    var pagTierRadii = [2.85, 2.38, 1.94, 1.54, 1.18, 0.86];
    var pagTierHeights = [2.3, 2.1, 1.9, 1.7, 1.5, 1.3];
    for (var pt = 0; pt < pagTierRadii.length; pt++) {
      var pr = pagTierRadii[pt];
      var ph = pagTierHeights[pt];

      // Luminous turquoise-glass core drum
      var coreDrum = new THREE.Mesh(
        new THREE.CylinderGeometry(pr * 0.76, pr * 0.82, ph, 16),
        mats.obsGlass
      );
      coreDrum.position.y = pagTierY + ph * 0.5;
      pagodaGroup.add(coreDrum);

      // Warm golden glowing core band
      var glowBand = new THREE.Mesh(
        new THREE.TorusGeometry(pr * 0.81, 0.08, 8, 24),
        mats.warmGlow
      );
      glowBand.rotation.x = Math.PI / 2;
      glowBand.position.y = pagTierY + ph * 0.55;
      pagodaGroup.add(glowBand);

      // Curved cantilevered golden pagoda eave (LatheGeometry)
      var eavePts = [
        new THREE.Vector2(pr * 0.72, 0.0),
        new THREE.Vector2(pr * 1.18, 0.18),
        new THREE.Vector2(pr * 1.32, 0.44),
        new THREE.Vector2(pr * 1.05, 0.54),
        new THREE.Vector2(pr * 0.68, 0.36)
      ];
      var eaveMesh = new THREE.Mesh(
        new THREE.LatheGeometry(eavePts, 20),
        mats.goldBrass
      );
      eaveMesh.position.y = pagTierY + ph - 0.15;
      pagodaGroup.add(eaveMesh);

      // 6 Slender golden corner ribs around each tier
      for (var rib = 0; rib < 6; rib++) {
        var rAng = (rib / 6) * Math.PI * 2;
        var ribCol = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.08, ph, 6),
          mats.goldBrass
        );
        ribCol.position.set(
          Math.cos(rAng) * pr * 0.86,
          pagTierY + ph * 0.5,
          Math.sin(rAng) * pr * 0.86
        );
        pagodaGroup.add(ribCol);
      }

      pagTierY += ph;
    }

    // Golden solar finial spire
    var pagFinial = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 3.6, 16),
      mats.goldBrass
    );
    pagFinial.position.y = pagTierY + 1.8;
    pagodaGroup.add(pagFinial);

    var pagCrownOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 14, 12),
      mats.warmGlow
    );
    pagCrownOrb.position.y = pagTierY + 3.85;
    pagodaGroup.add(pagCrownOrb);

    var pagodaLight = new THREE.PointLight(0xffcb66, 2.1, 24, 1.5);
    pagodaLight.position.set(15.2, baseY + 11.5, -13.5);
    root.add(pagodaLight);
    utopiaDetailsGroup.add(pagodaGroup);

    // --- 3B.2 Ciudadela Blanca sobre las Nubes (Cloud-Piercing Citadel) ---
    var citadelGroup = new THREE.Group();
    citadelGroup.position.set(22.0, baseY + 14.5, -42.0);

    // Sculpted cloud bank cradling the citadel base
    var citadelClouds = [];
    for (var cc = 0; cc < 11; cc++) {
      var cAng = (cc / 11) * Math.PI * 2;
      var cDist = cc === 0 ? 0 : (3.4 + (cc % 3) * 1.5);
      var cRad = cc === 0 ? 4.2 : (2.1 + (cc % 4) * 0.55);
      var cPuff = new THREE.Mesh(
        new THREE.IcosahedronGeometry(cRad, 2),
        mats.cloudMat
      );
      cPuff.scale.set(1.55, 0.52, 1.45);
      cPuff.position.set(
        Math.cos(cAng) * cDist,
        -0.6 + Math.sin(cc * 1.9) * 0.5,
        Math.sin(cAng) * cDist
      );
      citadelGroup.add(cPuff);
      citadelClouds.push({
        mesh: cPuff,
        baseX: cPuff.position.x,
        baseY: cPuff.position.y,
        phase: cc * 0.85
      });
    }

    // Tiered pearlescent citadel drum & golden dome crown
    var citBase = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 4.4, 2.2, 24),
      mats.pearl
    );
    citBase.position.y = 1.1;
    citadelGroup.add(citBase);

    var citMid = new THREE.Mesh(
      new THREE.CylinderGeometry(2.5, 3.1, 3.6, 24),
      mats.pearl
    );
    citMid.position.y = 4.0;
    citadelGroup.add(citMid);

    var citGlowRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.65, 0.14, 10, 28),
      mats.warmGlow
    );
    citGlowRing.rotation.x = Math.PI / 2;
    citGlowRing.position.y = 5.6;
    citadelGroup.add(citGlowRing);

    var citDome = new THREE.Mesh(
      new THREE.SphereGeometry(2.45, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
      mats.goldBrass
    );
    citDome.position.y = 5.7;
    citadelGroup.add(citDome);

    var citSpire = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 6.4, 14),
      mats.pearl
    );
    citSpire.position.y = 11.2;
    citadelGroup.add(citSpire);

    // 4 Flanking alabaster minarets around the citadel
    for (var cm = 0; cm < 4; cm++) {
      var mAng = (cm / 4) * Math.PI * 2 + Math.PI * 0.25;
      var minaret = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.58, 7.2, 12),
        mats.pearl
      );
      minaret.position.set(Math.cos(mAng) * 3.8, 3.6, Math.sin(mAng) * 3.8);
      citadelGroup.add(minaret);

      var mCap = new THREE.Mesh(
        new THREE.ConeGeometry(0.44, 1.8, 12),
        mats.goldBrass
      );
      mCap.position.set(Math.cos(mAng) * 3.8, 8.1, Math.sin(mAng) * 3.8);
      citadelGroup.add(mCap);
    }
    utopiaDetailsGroup.add(citadelGroup);

    // --- 3B.3 3 Pabellones Luminosos en el Borde del Acantilado Oeste ---
    var cliffPavilionSpecs = [
      { x: -23.8, y: baseY + 8.4, z: -2.2, s: 1.05 },
      { x: -22.2, y: baseY + 6.7, z: 11.2, s: 0.92 },
      { x: -18.4, y: baseY + 4.8, z: 19.6, s: 0.82 }
    ];
    var pavilionLanterns = [];
    cliffPavilionSpecs.forEach(function (cp, idx) {
      var pav = new THREE.Group();
      pav.position.set(cp.x, cp.y, cp.z);
      pav.scale.setScalar(cp.s);

      // Circular stone terrace platform
      var plat = new THREE.Mesh(
        new THREE.CylinderGeometry(2.1, 2.4, 0.45, 20),
        mats.pearl
      );
      plat.position.y = 0.22;
      pav.add(plat);

      // 6 Slender curved alabaster columns
      for (var col = 0; col < 6; col++) {
        var cAng = (col / 6) * Math.PI * 2;
        var pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.11, 2.2, 8),
          mats.pearl
        );
        pillar.position.set(Math.cos(cAng) * 1.55, 1.5, Math.sin(cAng) * 1.55);
        pav.add(pillar);
      }

      // Organic lotus-curved pagoda canopy (LatheGeometry)
      var roofPts = [
        new THREE.Vector2(0.01, 1.35),
        new THREE.Vector2(0.55, 0.92),
        new THREE.Vector2(1.45, 0.45),
        new THREE.Vector2(2.35, 0.12),
        new THREE.Vector2(2.55, 0.24),
        new THREE.Vector2(1.9, 0.0)
      ];
      var roof = new THREE.Mesh(
        new THREE.LatheGeometry(roofPts, 24),
        mats.pearl
      );
      roof.position.y = 2.55;
      pav.add(roof);

      var goldTrim = new THREE.Mesh(
        new THREE.TorusGeometry(2.28, 0.07, 8, 24),
        mats.goldBrass
      );
      goldTrim.rotation.x = Math.PI / 2;
      goldTrim.position.y = 2.68;
      pav.add(goldTrim);

      // Glowing amber sanctuary lantern core
      var lantern = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 14, 12),
        mats.warmGlow
      );
      lantern.position.y = 1.65;
      pav.add(lantern);
      pavilionLanterns.push({ mesh: lantern, phase: idx * 1.7 });

      utopiaDetailsGroup.add(pav);
    });

    // --- 3B.4 Terrazas de Vidrio Curvas en la Ladera Este ---
    var glassTerraceSpecs = [
      { x: 16.5, y: baseY + 3.4, z: 12.2, rotY: -0.58, len: 6.2, r: 1.55 },
      { x: 21.8, y: baseY + 4.3, z: 13.8, rotY: -0.92, len: 5.4, r: 1.35 }
    ];
    glassTerraceSpecs.forEach(function (gt) {
      var tg = new THREE.Group();
      tg.position.set(gt.x, gt.y, gt.z);
      tg.rotation.y = gt.rotY;

      // Curved glass barrel vault roof (half-cylinder)
      var vaultGeo = new THREE.CylinderGeometry(
        gt.r, gt.r, gt.len, 18, 1, true, 0, Math.PI
      );
      vaultGeo.rotateZ(Math.PI / 2);
      var vault = new THREE.Mesh(vaultGeo, mats.domeGlass);
      vault.position.y = 0.25;
      tg.add(vault);

      // Silver structural ribs over the glass vault
      for (var sr = -2; sr <= 2; sr++) {
        var ribArc = new THREE.Mesh(
          new THREE.TorusGeometry(gt.r + 0.04, 0.06, 6, 18, Math.PI),
          mats.silverFrame
        );
        ribArc.position.set(sr * (gt.len * 0.22), 0.25, 0);
        ribArc.rotation.y = Math.PI / 2;
        tg.add(ribArc);
      }

      // Warm glowing interior promenade strip
      var strip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, gt.len * 0.88, 8),
        mats.warmGlowSoft
      );
      strip.rotation.z = Math.PI / 2;
      strip.position.y = 0.45;
      tg.add(strip);

      utopiaDetailsGroup.add(tg);
    });

    // --- 3B.5 Planetas Monumentales en el Horizonte Celeste ---
    var horizonPlanetBig = new THREE.Mesh(
      new THREE.SphereGeometry(22.0, 32, 24),
      new THREE.MeshStandardMaterial({
        color: 0xd4eaf7,
        emissive: 0x3b6e94,
        emissiveIntensity: 0.35,
        roughness: 0.72,
        metalness: 0.05
      })
    );
    horizonPlanetBig.position.set(42.0, baseY + 62.0, -118.0);
    utopiaDetailsGroup.add(horizonPlanetBig);

    var horizonPlanetMoon = new THREE.Mesh(
      new THREE.SphereGeometry(7.2, 24, 18),
      new THREE.MeshStandardMaterial({
        color: 0xebe4d8,
        emissive: 0x526478,
        emissiveIntensity: 0.28,
        roughness: 0.8,
        metalness: 0.04
      })
    );
    horizonPlanetMoon.position.set(14.0, baseY + 52.0, -112.0);
    utopiaDetailsGroup.add(horizonPlanetMoon);

    // =========================================================================
    // 4. BOSQUE DENSO ANCLADO AL TERRENO (Muestreo 5 puntos + AO + 3 Niveles LOD)
    // =========================================================================

    // Pre-sample river centerline for exact channel clearance
    var riverSamples = [];
    for (var rs = 0; rs <= 48; rs++) {
      var rt = rs / 48;
      var rp = riverCurve.getPointAt(rt);
      var rw = 7.2 + Math.sin(rt * Math.PI * 3.0) * 2.6 + (rt > 0.72 ? (rt - 0.72) * 22.0 : 0);
      riverSamples.push({ x: rp.x, z: rp.z, halfW: rw + 1.4 });
    }
    function isInsideRiverOrLagoon(x, z) {
      if (Math.hypot(x + 18.5, z - 7.5) < 12.2) return true;
      for (var i = 0; i < riverSamples.length; i++) {
        var r = riverSamples[i];
        if (Math.hypot(x - r.x, z - r.z) < r.halfW) return true;
      }
      return false;
    }

    // Exact downward raycaster against sculpted valley hills/cliffs + base terrain
    var groundRay = new THREE.Raycaster();
    var downDir = new THREE.Vector3(0, -1, 0);
    var rayOrigin = new THREE.Vector3();

    function sampleSingleHeight(x, z) {
      var hBase = safeHeight(getHeightAt, x, z);
      var bestY = hBase;
      var bestNy = 1.0;
      rayOrigin.set(x, 120, z);
      groundRay.set(rayOrigin, downDir);
      var hits = groundRay.intersectObjects(terrainMeshes, false);
      if (hits.length > 0 && hits[0].point.y > bestY) {
        bestY = hits[0].point.y;
        if (hits[0].face && hits[0].face.normal) {
          bestNy = Math.abs(hits[0].face.normal.y);
        }
      }
      return { y: bestY, ny: bestNy };
    }

    // 5-point root/canopy footprint sampler: center + 4 cardinal perimeter points
    function sampleTreeAnchor5Point(x, z, footR) {
      var c = sampleSingleHeight(x, z);
      var e = sampleSingleHeight(x + footR, z);
      var w = sampleSingleHeight(x - footR, z);
      var n = sampleSingleHeight(x, z - footR);
      var s = sampleSingleHeight(x, z + footR);
      var minY = Math.min(c.y, e.y, w.y, n.y, s.y);
      var maxY = Math.max(c.y, e.y, w.y, n.y, s.y);
      var minNy = Math.min(c.ny, e.ny, w.ny, n.ny, s.ny);
      var slope = (maxY - minY) / Math.max(0.2, footR * 2.0);
      var nx = (w.y - e.y) / Math.max(0.2, footR * 2.0);
      var nz = (n.y - s.y) / Math.max(0.2, footR * 2.0);
      var nLen = Math.hypot(nx, 1.0, nz) || 1.0;
      return {
        centerY: c.y,
        minY: minY,
        maxY: maxY,
        slope: slope,
        minNy: minNy,
        normalX: nx / nLen,
        normalY: 1.0 / nLen,
        normalZ: nz / nLen
      };
    }

    // Procedural high-res Foliage Card texture (512x512, alphaTest leaves & twigs)
    function createFoliageCardTexture() {
      var S = 512;
      var cv = document.createElement("canvas");
      cv.width = S; cv.height = S;
      var ctx = cv.getContext("2d");
      ctx.clearRect(0, 0, S, S);
      var frng = makeSeededRng(40491);

      ctx.strokeStyle = "rgba(42, 33, 22, 0.92)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(S * 0.5, S * 0.92);
      ctx.quadraticCurveTo(S * 0.48, S * 0.55, S * 0.52, S * 0.16);
      ctx.stroke();
      for (var b = 0; b < 8; b++) {
        var by = S * (0.24 + b * 0.08);
        var side = (b % 2 === 0 ? 1 : -1);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(S * 0.5, by);
        ctx.quadraticCurveTo(S * (0.5 + side * 0.18), by - 16, S * (0.5 + side * 0.34), by - 28);
        ctx.stroke();
      }

      var leafPalette = [
        "#16381b", "#1d4721", "#235225", "#2b5e2a",
        "#356b2e", "#447a32", "#588b37", "#769c3d"
      ];
      for (var i = 0; i < 340; i++) {
        var ang = frng() * Math.PI * 2;
        var rad = Math.sqrt(frng()) * (S * 0.40);
        var lx = S * 0.5 + Math.cos(ang) * rad * 1.05;
        var ly = S * 0.48 + Math.sin(ang) * rad * 0.96;
        var heightBias = Math.max(0, Math.min(1, 1.0 - (ly / S)));
        var palIdx = Math.min(
          leafPalette.length - 1,
          Math.floor((heightBias * 0.65 + frng() * 0.35) * leafPalette.length)
        );
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(frng() * Math.PI * 2);
        var lw = 14 + frng() * 20;
        var lh = 7 + frng() * 11;
        ctx.fillStyle = leafPalette[palIdx];
        ctx.beginPath();
        ctx.ellipse(0, 0, lw, lh, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      var tex = new THREE.CanvasTexture(cv);
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    }

    // Procedural Far Tree Impostor Billboard texture (512x512, bottom anchored at v=0)
    function createTreeImpostorTexture() {
      var S = 512;
      var cv = document.createElement("canvas");
      cv.width = S; cv.height = S;
      var ctx = cv.getContext("2d");
      ctx.clearRect(0, 0, S, S);
      var irng = makeSeededRng(81823);

      var tGrad = ctx.createLinearGradient(S * 0.45, S * 0.55, S * 0.55, S);
      tGrad.addColorStop(0, "#3b2c1e");
      tGrad.addColorStop(1, "#251b12");
      ctx.fillStyle = tGrad;
      ctx.beginPath();
      ctx.moveTo(S * 0.47, S * 0.48);
      ctx.lineTo(S * 0.53, S * 0.48);
      ctx.lineTo(S * 0.56, S);
      ctx.lineTo(S * 0.44, S);
      ctx.closePath();
      ctx.fill();

      var cols = ["#133318", "#1a421e", "#225124", "#2c612a", "#3d7231", "#5a8938", "#7da043"];
      for (var tier = 0; tier < 6; tier++) {
        var ty = S * (0.14 + tier * 0.115);
        var spread = S * (0.14 + tier * 0.052);
        var count = 34 + tier * 10;
        for (var k = 0; k < count; k++) {
          var ox = (irng() - 0.5) * 2.0 * spread;
          var oy = (irng() - 0.5) * (S * 0.11);
          var sunMask = Math.max(0, Math.min(1, (1.0 - tier / 6.0) * 0.65 + (ox > 0 ? 0.2 : 0) + irng() * 0.25));
          ctx.fillStyle = cols[Math.min(cols.length - 1, Math.floor(sunMask * cols.length))];
          ctx.beginPath();
          ctx.ellipse(S * 0.5 + ox, ty + oy, 16 + irng() * 18, 10 + irng() * 12, irng() * Math.PI, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      var tex = new THREE.CanvasTexture(cv);
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    }

    // Soft radial Contact Shadow (AO / Blob Shadow) texture
    function createContactShadowTexture() {
      var S = 128;
      var cv = document.createElement("canvas");
      cv.width = S; cv.height = S;
      var ctx = cv.getContext("2d");
      var g = ctx.createRadialGradient(S * 0.5, S * 0.5, S * 0.06, S * 0.5, S * 0.5, S * 0.5);
      g.addColorStop(0.0, "rgba(8, 16, 10, 0.68)");
      g.addColorStop(0.45, "rgba(10, 20, 12, 0.36)");
      g.addColorStop(0.8, "rgba(12, 22, 14, 0.10)");
      g.addColorStop(1.0, "rgba(12, 22, 14, 0.0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
      var tex = new THREE.CanvasTexture(cv);
      tex.needsUpdate = true;
      return tex;
    }

    // Furrowed bark texture (256x256)
    function createBarkTexture() {
      var S = 256;
      var cv = document.createElement("canvas");
      cv.width = S; cv.height = S;
      var ctx = cv.getContext("2d");
      ctx.fillStyle = "#3c2e22";
      ctx.fillRect(0, 0, S, S);
      var brng = makeSeededRng(19191);
      for (var i = 0; i < 160; i++) {
        ctx.fillStyle = brng() > 0.5 ? "rgba(24,18,12,0.45)" : "rgba(88,72,54,0.32)";
        ctx.fillRect(brng() * S, 0, 2 + brng() * 5, S);
      }
      var tex = new THREE.CanvasTexture(cv);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    // Merge multiple intersecting foliage cards into one BufferGeometry with soft outward spherical normals
    function buildFoliageCardsGeometry(cardCount, seedOffset) {
      var crng = makeSeededRng(73100 + seedOffset);
      var positions = [];
      var normals = [];
      var uvs = [];
      var indices = [];
      var vOff = 0;
      var canopyCenterY = 2.65;

      for (var c = 0; c < cardCount; c++) {
        var frac = c / Math.max(1, cardCount - 1);
        var tierY = 1.65 + frac * 2.15 + (crng() - 0.5) * 0.25;
        var ringR = (1.0 - frac * 0.58) * (0.45 + crng() * 0.65);
        var ang = c * 2.39996 + (crng() - 0.5) * 0.35;
        var cx = Math.cos(ang) * ringR;
        var cz = Math.sin(ang) * ringR;
        var cardW = (1.65 - frac * 0.55) * (0.88 + crng() * 0.28);
        var cardH = cardW * (0.85 + crng() * 0.22);

        var rotY = ang + Math.PI * 0.5 + (crng() - 0.5) * 0.7;
        var tiltX = (crng() - 0.5) * 0.65;
        var cosY = Math.cos(rotY), sinY = Math.sin(rotY);
        var cosT = Math.cos(tiltX), sinT = Math.sin(tiltX);

        var corners = [
          [-cardW * 0.5, -cardH * 0.5, 0, 0],
          [ cardW * 0.5, -cardH * 0.5, 1, 0],
          [ cardW * 0.5,  cardH * 0.5, 1, 1],
          [-cardW * 0.5,  cardH * 0.5, 0, 1]
        ];
        for (var k = 0; k < 4; k++) {
          var lx = corners[k][0];
          var ly = corners[k][1];
          var ty = ly * cosT;
          var tz = ly * sinT;
          var wx = cx + lx * cosY + tz * sinY;
          var wy = tierY + ty;
          var wz = cz - lx * sinY + tz * cosY;
          positions.push(wx, wy, wz);
          var nx = wx;
          var ny = (wy - canopyCenterY) * 1.1 + 0.45;
          var nz = wz;
          var nl = Math.hypot(nx, ny, nz) || 1.0;
          normals.push(nx / nl, ny / nl, nz / nl);
          uvs.push(corners[k][2], corners[k][3]);
        }
        indices.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
        vOff += 4;
      }

      var g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(indices);
      return g;
    }

    // Build tapered trunk with flared root base extending slightly below 0 for slope anchoring
    function buildAnchoredTrunkGeo(segs) {
      var geo = new THREE.CylinderGeometry(0.11, 0.34, 2.5, segs, 4);
      var p = geo.attributes.position;
      for (var i = 0; i < p.count; i++) {
        var y = p.getY(i) + 1.15;
        var flare = y < 0.45 ? (1.0 + Math.pow(Math.max(0, (0.45 - y) / 0.55), 1.6) * 0.42) : 1.0;
        p.setXYZ(i, p.getX(i) * flare, y, p.getZ(i) * flare);
      }
      geo.computeVertexNormals();
      return geo;
    }

    // Sample candidate forest locations with strict 5-point anchoring & slope rejection
    var treeRecords = [];
    var maxAttempts = 950;
    var targetTrees = 320;
    for (var ti = 0; ti < maxAttempts && treeRecords.length < targetTrees; ti++) {
      var tx = (rng() - 0.5) * 96;
      var tz = (rng() - 0.5) * 94 - 6;

      if (isInsideRiverOrLagoon(tx, tz)) continue;
      if (Math.hypot(tx + 13.5, tz - 7.2) < 6.4) continue;
      if (Math.hypot(tx - 6.2, tz - 4.8) < 6.1) continue;
      if (Math.hypot(tx - 18.2, tz + 4.2) < 4.8) continue;
      if (Math.hypot(tx - 23.5, tz + 11.2) < 4.4) continue;
      if (Math.hypot(tx - 23.5, tz - 5.2) < 5.6) continue;
      if (Math.hypot(tx - 15.2, tz + 13.5) < 5.0) continue;
      if (Math.hypot(tx + 14.5, tz - 27.0) < 5.5) continue;
      if (Math.hypot(tx + 9.5, tz - 22.5) < 5.0) continue;
      if (tz < -30 && tx > -12 && tx < 18) continue;

      var tScale = 0.72 + rng() * 1.18;
      var footR = 0.65 * tScale;
      var samp = sampleTreeAnchor5Point(tx, tz, footR);

      if (samp.minY < waterY + 0.32) continue;
      if (samp.slope > 0.72 || samp.minNy < 0.68) continue;

      var embed = 0.18 + rng() * 0.10;
      var anchorY = samp.minY - embed;

      treeRecords.push({
        x: tx,
        y: anchorY,
        shadowY: samp.centerY + 0.045,
        z: tz,
        scale: tScale,
        rotY: rng() * Math.PI * 2,
        normal: new THREE.Vector3(samp.normalX, samp.normalY, samp.normalZ),
        tint: rng()
      });
    }

    var treeCount = treeRecords.length;
    var treeLodState = null;

    if (treeCount > 0) {
      var foliageTex = createFoliageCardTexture();
      var impostorTex = createTreeImpostorTexture();
      var aoShadowTex = createContactShadowTexture();
      var barkTex = createBarkTexture();

      var trunkMat = new THREE.MeshStandardMaterial({
        map: barkTex,
        color: 0x5c4938,
        roughness: 0.94,
        metalness: 0.0
      });
      var foliageMat = new THREE.MeshStandardMaterial({
        map: foliageTex,
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        roughness: 0.84,
        metalness: 0.02
      });
      var impostorMat = new THREE.MeshStandardMaterial({
        map: impostorTex,
        alphaTest: 0.38,
        side: THREE.DoubleSide,
        roughness: 0.86,
        metalness: 0.0
      });
      var aoShadowMat = new THREE.MeshBasicMaterial({
        map: aoShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
        polygonOffset: true,
        polygonOffsetFactor: -1
      });

      var trunkNearGeo = buildAnchoredTrunkGeo(7);
      var cardsNearGeo = buildFoliageCardsGeometry(14, 1);
      var trunkMidGeo = buildAnchoredTrunkGeo(5);
      var cardsMidGeo = buildFoliageCardsGeometry(6, 2);
      var impostorGeo = new THREE.PlaneGeometry(3.4, 4.4);
      impostorGeo.translate(0, 2.2, 0);
      var aoGeo = new THREE.CircleGeometry(1.55, 12);
      aoGeo.rotateX(-Math.PI / 2);

      var trunkNearInst = new THREE.InstancedMesh(trunkNearGeo, trunkMat, treeCount);
      var cardsNearInst = new THREE.InstancedMesh(cardsNearGeo, foliageMat, treeCount);
      var trunkMidInst = new THREE.InstancedMesh(trunkMidGeo, trunkMat, treeCount);
      var cardsMidInst = new THREE.InstancedMesh(cardsMidGeo, foliageMat, treeCount);
      var impostorInst = new THREE.InstancedMesh(impostorGeo, impostorMat, treeCount);
      var aoInst = new THREE.InstancedMesh(aoGeo, aoShadowMat, treeCount);

      [trunkNearInst, cardsNearInst, trunkMidInst, cardsMidInst, impostorInst, aoInst].forEach(function (im) {
        im.frustumCulled = false;
      });

      var cDeep = new THREE.Color(0x6e8c68);
      var cMidG = new THREE.Color(0x88a878);
      var cWarm = new THREE.Color(0xa6bd7c);
      var tmpC = new THREE.Color();
      var dummyT = new THREE.Object3D();
      var upAxis = new THREE.Vector3(0, 1, 0);
      var qSlope = new THREE.Quaternion();

      for (var ak = 0; ak < treeCount; ak++) {
        var trA = treeRecords[ak];
        qSlope.setFromUnitVectors(upAxis, trA.normal);
        dummyT.position.set(trA.x, trA.shadowY, trA.z);
        dummyT.quaternion.copy(qSlope);
        dummyT.scale.setScalar(trA.scale);
        dummyT.updateMatrix();
        aoInst.setMatrixAt(ak, dummyT.matrix);

        if (trA.tint < 0.45) tmpC.copy(cDeep).lerp(cMidG, trA.tint / 0.45);
        else tmpC.copy(cMidG).lerp(cWarm, (trA.tint - 0.45) / 0.55);
        trA.color = tmpC.clone();
      }
      aoInst.instanceMatrix.needsUpdate = true;

      root.add(aoInst, trunkNearInst, cardsNearInst, trunkMidInst, cardsMidInst, impostorInst);

      var frustum = new THREE.Frustum();
      var projScreenMatrix = new THREE.Matrix4();
      var testSphere = new THREE.Sphere();
      var lastCamPos = new THREE.Vector3(9999, 9999, 9999);
      var lastCamQuat = new THREE.Quaternion();

      function updateForestLOD(cam, force) {
        var camPos = cam ? cam.position : new THREE.Vector3(-14.5, 5.0, 27.0);
        if (!force && cam) {
          var moved = camPos.distanceToSquared(lastCamPos);
          var turned = 1.0 - Math.abs(cam.quaternion.dot(lastCamQuat));
          if (moved < 0.04 && turned < 0.00025) return;
          lastCamPos.copy(camPos);
          lastCamQuat.copy(cam.quaternion);
        }
        var useFrustum = !!(cam && cam.projectionMatrix && cam.matrixWorldInverse);
        if (useFrustum) {
          projScreenMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
          frustum.setFromProjectionMatrix(projScreenMatrix);
        }

        var nNear = 0, nMid = 0, nFar = 0;
        var D_NEAR_START = 28.0, D_NEAR_END = 36.0;
        var D_MID_START = 66.0, D_MID_END = 76.0;
        var D_MAX = 190.0;

        for (var i = 0; i < treeCount; i++) {
          var tr = treeRecords[i];
          var dx = camPos.x - tr.x;
          var dz = camPos.z - tr.z;
          var dist = Math.hypot(dx, dz);
          if (dist > D_MAX) continue;

          if (useFrustum) {
            testSphere.center.set(tr.x, tr.y + 2.4 * tr.scale, tr.z);
            testSphere.radius = 3.2 * tr.scale;
            if (!frustum.intersectsSphere(testSphere)) continue;
          }

          var wNear = dist < D_NEAR_START ? 1.0 : (dist < D_NEAR_END ? 1.0 - (dist - D_NEAR_START) / (D_NEAR_END - D_NEAR_START) : 0.0);
          var wMid = 0.0;
          if (dist >= D_NEAR_START && dist < D_MID_END) {
            var fadeIn = dist < D_NEAR_END ? (dist - D_NEAR_START) / (D_NEAR_END - D_NEAR_START) : 1.0;
            var fadeOut = dist > D_MID_START ? 1.0 - (dist - D_MID_START) / (D_MID_END - D_MID_START) : 1.0;
            wMid = fadeIn * fadeOut;
          }
          var wFar = dist >= D_MID_START ? (dist < D_MID_END ? (dist - D_MID_START) / (D_MID_END - D_MID_START) : 1.0) : 0.0;

          if (wNear > 0.02) {
            dummyT.position.set(tr.x, tr.y, tr.z);
            dummyT.rotation.set(0, tr.rotY, 0);
            dummyT.scale.setScalar(tr.scale * (0.35 + 0.65 * wNear));
            dummyT.updateMatrix();
            trunkNearInst.setMatrixAt(nNear, dummyT.matrix);
            cardsNearInst.setMatrixAt(nNear, dummyT.matrix);
            if (cardsNearInst.setColorAt) cardsNearInst.setColorAt(nNear, tr.color);
            nNear++;
          }
          if (wMid > 0.02) {
            dummyT.position.set(tr.x, tr.y, tr.z);
            dummyT.rotation.set(0, tr.rotY, 0);
            dummyT.scale.setScalar(tr.scale * (0.35 + 0.65 * wMid));
            dummyT.updateMatrix();
            trunkMidInst.setMatrixAt(nMid, dummyT.matrix);
            cardsMidInst.setMatrixAt(nMid, dummyT.matrix);
            if (cardsMidInst.setColorAt) cardsMidInst.setColorAt(nMid, tr.color);
            nMid++;
          }
          if (wFar > 0.02) {
            var yawToCam = Math.atan2(dx, dz);
            dummyT.position.set(tr.x, tr.y, tr.z);
            dummyT.rotation.set(0, yawToCam, 0);
            dummyT.scale.setScalar(tr.scale * (0.35 + 0.65 * wFar));
            dummyT.updateMatrix();
            impostorInst.setMatrixAt(nFar, dummyT.matrix);
            if (impostorInst.setColorAt) impostorInst.setColorAt(nFar, tr.color);
            nFar++;
          }
        }

        trunkNearInst.count = nNear;
        cardsNearInst.count = nNear;
        trunkMidInst.count = nMid;
        cardsMidInst.count = nMid;
        impostorInst.count = nFar;

        trunkNearInst.instanceMatrix.needsUpdate = true;
        cardsNearInst.instanceMatrix.needsUpdate = true;
        trunkMidInst.instanceMatrix.needsUpdate = true;
        cardsMidInst.instanceMatrix.needsUpdate = true;
        impostorInst.instanceMatrix.needsUpdate = true;
        if (cardsNearInst.instanceColor) cardsNearInst.instanceColor.needsUpdate = true;
        if (cardsMidInst.instanceColor) cardsMidInst.instanceColor.needsUpdate = true;
        if (impostorInst.instanceColor) impostorInst.instanceColor.needsUpdate = true;
      }

      updateForestLOD(null, true);
      treeLodState = { update: updateForestLOD };
    }

    // =========================================================================
    // 5. VIDA Y TRÁFICO AÉREO/FLUVIAL ANIMADO (2 Lanzaderas + 4 Embarcaciones)
    // =========================================================================

    // 2 Aerodynamic White Space Shuttles soaring smoothly over the valley
    var shuttleCurve1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(36, baseY + 28, -28),
      new THREE.Vector3(16, baseY + 24, -6),
      new THREE.Vector3(-8, baseY + 22, 16),
      new THREE.Vector3(-34, baseY + 26, 4),
      new THREE.Vector3(-22, baseY + 31, -28),
      new THREE.Vector3(10, baseY + 33, -40)
    ], true);

    var shuttleCurve2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-28, baseY + 36, -34),
      new THREE.Vector3(4, baseY + 32, -18),
      new THREE.Vector3(30, baseY + 26, 12),
      new THREE.Vector3(12, baseY + 29, 28),
      new THREE.Vector3(-20, baseY + 34, 14)
    ], true);

    var shuttle1 = buildSpaceShuttle(THREE, mats);
    shuttle1.group.scale.setScalar(1.35);
    root.add(shuttle1.group);

    var shuttle2 = buildSpaceShuttle(THREE, mats);
    shuttle2.group.scale.setScalar(1.05);
    root.add(shuttle2.group);

    var shuttles = [
      { obj: shuttle1, curve: shuttleCurve1, speed: 0.022, offset: 0.0 },
      { obj: shuttle2, curve: shuttleCurve2, speed: 0.017, offset: 0.48 }
    ];

    // 4 Eco-Boats gliding along the turquoise river
    var boats = [];
    for (var bi = 0; bi < 4; bi++) {
      var boat = buildEcoBoat(THREE, mats);
      boat.scale.setScalar(0.85 + (bi % 2) * 0.2);
      root.add(boat);
      boats.push({
        mesh: boat,
        offset: bi * 0.24,
        speed: 0.018 + (bi % 2) * 0.006,
        dir: bi % 2 === 0 ? 1 : -1,
        laneOffset: (bi % 2 === 0 ? 1.4 : -1.4)
      });
    }

    // Floating sunlit pollen / golden eco-motes drifting over the valley
    var moteCount = 90;
    var motePositions = new Float32Array(moteCount * 3);
    for (var mi = 0; mi < moteCount; mi++) {
      motePositions[mi * 3] = (rng() - 0.5) * 58;
      motePositions[mi * 3 + 1] = waterY + 1.5 + rng() * 18;
      motePositions[mi * 3 + 2] = (rng() - 0.5) * 52;
    }
    var moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePositions, 3));
    var moteMat = new THREE.PointsMaterial({
      color: 0xfff3b8,
      size: 0.28,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var motes = new THREE.Points(moteGeo, moteMat);
    root.add(motes);

    // =========================================================================
    // 6. REAL-TIME ANIMATION LOOP: root.userData.update(elapsed, dt)
    // =========================================================================

    var tmpPos = new THREE.Vector3();
    var tmpNext = new THREE.Vector3();
    var tmpTan = new THREE.Vector3();
    var tmpSide = new THREE.Vector3();
    var upVec = new THREE.Vector3(0, 1, 0);

    root.userData.update = function (elapsed, dt, cam) {
      var t = Number.isFinite(elapsed) ? elapsed : (sharedUniforms.uTime.value + (dt || 0.016));
      sharedUniforms.uTime.value = t;
      if (treeLodState && cam) treeLodState.update(cam, false);

      // 1. Animate 2 Aerodynamic Space Shuttles along smooth 3D trajectories
      for (var s = 0; s < shuttles.length; s++) {
        var sh = shuttles[s];
        var u = (t * sh.speed + sh.offset) % 1.0;
        var uNext = (u + 0.004) % 1.0;
        sh.curve.getPointAt(u, tmpPos);
        sh.curve.getPointAt(uNext, tmpNext);
        sh.obj.group.position.copy(tmpPos);
        sh.obj.group.lookAt(tmpNext);
        // Subtle aerodynamic banking roll
        sh.obj.group.rotateZ(Math.sin(u * Math.PI * 4.0) * 0.22);
        // Pulse contrail length gently
        sh.obj.trail.scale.z = 0.85 + Math.sin(t * 6.0 + s * 2.0) * 0.18;
      }

      // 2. Animate Eco-Boats gliding along the turquoise river
      for (var b = 0; b < boats.length; b++) {
        var bt = boats[b];
        var raw = (t * bt.speed + bt.offset) % 1.0;
        var uRiver = bt.dir > 0 ? (0.06 + raw * 0.82) : (0.88 - raw * 0.82);
        var uLook = Math.max(0.01, Math.min(0.99, uRiver + bt.dir * 0.012));

        riverCurve.getPointAt(uRiver, tmpPos);
        riverCurve.getPointAt(uLook, tmpNext);
        riverCurve.getTangentAt(uRiver, tmpTan);
        tmpSide.crossVectors(tmpTan, upVec).normalize();

        bt.mesh.position.set(
          tmpPos.x + tmpSide.x * bt.laneOffset,
          waterY + 0.1 + Math.sin(t * 3.0 + b * 1.7) * 0.04,
          tmpPos.z + tmpSide.z * bt.laneOffset
        );
        bt.mesh.lookAt(
          tmpNext.x + tmpSide.x * bt.laneOffset,
          waterY + 0.1,
          tmpNext.z + tmpSide.z * bt.laneOffset
        );
      }

      // 3. Animate Waterfall Mist Puffs softly rising & pulsing
      for (var m = 0; m < mistPuffs.length; m++) {
        var mp = mistPuffs[m];
        var pulse = Math.sin(t * 1.8 + mp.phase);
        mp.mesh.position.y = mp.baseY + (pulse * 0.5 + 0.5) * 0.65;
        var sc = 1.25 + pulse * 0.25;
        mp.mesh.scale.set(sc * 1.2, 0.55 + (pulse * 0.5 + 0.5) * 0.25, sc * 1.2);
      }

      // 4. Animate Space Elevator Climber ascending & descending the h=110 spire
      var climbPhase = (Math.sin(t * 0.16) * 0.5 + 0.5);
      elevatorObj.climber.position.y = 14 + climbPhase * (elevatorObj.totalH - 24);
      elevatorObj.climber.rotation.y = t * 0.9;

      // 5. Gentle warm breathing glow on Geodesic Domes & drifting eco-motes
      for (var d = 0; d < animatedDomes.length; d++) {
        var ad = animatedDomes[d];
        ad.coreMesh.scale.y = 1.0 + Math.sin(t * 1.4 + ad.phase) * 0.04;
      }
      domeLight1.intensity = 2.05 + Math.sin(t * 1.2) * 0.25;
      domeLight2.intensity = 2.05 + Math.cos(t * 1.1) * 0.25;

      motes.rotation.y = t * 0.015;
      motes.position.y = Math.sin(t * 0.4) * 0.45;

      // 6. Animate new COL_Detalles_Utopia landmarks (Pagoda orb, Citadel clouds, Cliff lanterns)
      pagCrownOrb.scale.setScalar(0.95 + Math.sin(t * 2.6) * 0.12);
      pagodaLight.intensity = 1.95 + Math.sin(t * 2.2) * 0.3;

      for (var ci2 = 0; ci2 < citadelClouds.length; ci2++) {
        var cl = citadelClouds[ci2];
        cl.mesh.position.x = cl.baseX + Math.sin(t * 0.35 + cl.phase) * 0.55;
        cl.mesh.position.y = cl.baseY + Math.cos(t * 0.45 + cl.phase) * 0.18;
      }

      for (var pi2 = 0; pi2 < pavilionLanterns.length; pi2++) {
        var pl = pavilionLanterns[pi2];
        pl.mesh.scale.setScalar(0.92 + Math.sin(t * 2.4 + pl.phase) * 0.12);
      }

      horizonPlanetBig.rotation.y = t * 0.012;
      horizonPlanetMoon.rotation.y = -t * 0.02;

      // 7. Animate Gliese 667 C c orbital climate (terminator trade-wind clouds, triple-star corona, sunbeams)
      for (var oc = 0; oc < orbitalClouds.length; oc++) {
        var ocl = orbitalClouds[oc];
        var drift = ((t * ocl.speed + ocl.phase * 7.0) % 90) - 45;
        ocl.mesh.position.x = ocl.baseX + drift * 0.38;
        ocl.mesh.position.y = ocl.baseY + Math.sin(t * 0.35 + ocl.phase) * 0.45;
      }
      sunCCorona.scale.setScalar(1.0 + Math.sin(t * 0.9) * 0.05);
      for (var sb2 = 0; sb2 < sunBeams.length; sb2++) {
        var beamObj = sunBeams[sb2];
        beamObj.mesh.rotation.z = 0.28 + Math.sin(t * 0.25 + beamObj.phase) * 0.03;
      }
    };

    // =========================================================================
    // 7. SUPERFICIES CAMINABLES (MONTAÑAS, PUENTES, CARRETERAS) Y PORTALES A TORRES
    // =========================================================================

    // Añadir pisos caminables y arcos de entrada luminosos en Domos, Pagoda Dorada y Aguja Central
    var portalStructures = new THREE.Group();
    root.add(portalStructures);

    // Pisos interiores caminables en los 2 domos geodésicos principales + arcos de entrada
    [
      { x: -13.5, y: waterY + 1.15, z: 7.2, r: 5.1, doorX: -9.0, doorZ: 10.0, rotY: 0.6 },
      { x: 6.2,   y: waterY + 1.05, z: 4.8, r: 4.8, doorX: 2.2,  doorZ: 7.4,  rotY: -0.6 }
    ].forEach(function (dm) {
      var dFloor = new THREE.Mesh(
        new THREE.CylinderGeometry(dm.r, dm.r, 0.25, 28),
        mats.lushGrass
      );
      dFloor.position.set(dm.x, dm.y, dm.z);
      dFloor.userData.walkable = true;
      portalStructures.add(dFloor);

      var dArch = new THREE.Mesh(
        new THREE.TorusGeometry(1.15, 0.12, 8, 18, Math.PI),
        mats.warmGlow
      );
      dArch.position.set(dm.doorX, dm.y + 0.15, dm.doorZ);
      dArch.rotation.y = dm.rotY;
      portalStructures.add(dArch);
    });

    // Balcón panorámico caminable + arco de entrada en la Torre Dorada Escalonada (Pagoda)
    var pagDeckTop = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.3, 0.35, 24),
      mats.goldBrass
    );
    pagDeckTop.position.set(15.2, baseY + 15.2, -13.5);
    pagDeckTop.userData.walkable = true;
    portalStructures.add(pagDeckTop);

    var pagArch = new THREE.Mesh(
      new THREE.TorusGeometry(1.25, 0.15, 10, 20, Math.PI),
      mats.warmGlow
    );
    pagArch.position.set(12.2, baseY + 3.4, -10.6);
    pagArch.rotation.y = Math.PI * 0.25;
    portalStructures.add(pagArch);

    // Galería panorámica de Skybridges en la Aguja Central (5.4, -35.0)
    var spireAtrium = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 3.8, 0.4, 24),
      mats.pearl
    );
    spireAtrium.position.set(5.4, Math.max(baseY, waterY) + 0.2, -35.0);
    spireAtrium.userData.walkable = true;
    portalStructures.add(spireAtrium);

    var spireSkyDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 3.2, 0.35, 24),
      mats.pearl
    );
    spireSkyDeck.position.set(5.4, baseY + 18.0, -35.0);
    spireSkyDeck.userData.walkable = true;
    portalStructures.add(spireSkyDeck);

    var spireArch = new THREE.Mesh(
      new THREE.TorusGeometry(1.35, 0.16, 10, 20, Math.PI),
      mats.cyanGlow
    );
    spireArch.position.set(5.4, Math.max(baseY, waterY) + 0.45, -32.2);
    portalStructures.add(spireArch);

    // Recolectar TODAS las mallas caminables (montañas, acantilados, puentes, carreteras, podios, pisos de torres y domos)
    root.updateMatrixWorld(true);
    var walkableMeshes = [];
    root.traverse(function (obj) {
      if (obj.isMesh && obj.userData && obj.userData.walkable) {
        obj.updateMatrixWorld(true);
        walkableMeshes.push(obj);
      }
    });

    var walkRay = new THREE.Raycaster();
    var walkDown = new THREE.Vector3(0, -1, 0);
    var walkOrig = new THREE.Vector3();

    // Altura exacta caminable: permite subir montañas, cruzar puentes y caminar dentro de torres sin saltar al techo
    root.userData.getWalkHeight = function (x, z, curY) {
      var refY = Number.isFinite(curY) ? curY : 4.0;
      var maxStepUp = 2.6;
      walkOrig.set(x, refY + maxStepUp, z);
      walkRay.set(walkOrig, walkDown);
      walkRay.far = 90;
      var hits = walkRay.intersectObjects(walkableMeshes, false);
      var bestY = safeHeight(getHeightAt, x, z);
      if (hits.length > 0) {
        for (var i = 0; i < hits.length; i++) {
          var hy = hits[i].point.y;
          if (hy <= refY + maxStepUp && hy > bestY) {
            bestY = hy;
            break;
          }
        }
      }
      return Math.max(waterY - 0.12, bestY);
    };

    // Portales interactivos (Entrar a torres, ascensores panorámicos, domos y skybridges con tecla [E])
    var obsLobbyY = baseY + 7.2;
    var obsTopY = baseY + 23.6;
    var pagLobbyY = baseY + 4.3;
    var pagTopY = baseY + 15.5;
    var spireBaseY = Math.max(baseY, waterY) + 0.45;
    var spireTopY = baseY + 18.25;

    var interactivePortals = [
      {
        x: 20.8, y: baseY + 6.5, z: 7.4, r: 6.2,
        label: "🏛️ [E] Entrar a la Torre de Observación (Lobby)",
        target: { x: 23.5, y: obsLobbyY, z: 5.8, yaw: 0.4 }
      },
      {
        x: 23.5, y: obsLobbyY, z: 5.2, r: 4.5,
        label: "🛗 [E] Subir al Mirador Panorámico (+24 m)",
        target: { x: 23.5, y: obsTopY, z: 7.4, yaw: 0.65 }
      },
      {
        x: 23.5, y: obsTopY, z: 5.2, r: 5.2,
        label: "🛗 [E] Bajar a la Plaza de la Torre de Observación",
        target: { x: 19.2, y: baseY + 5.2, z: 8.8, yaw: 0.6 }
      },
      {
        x: 12.2, y: baseY + 3.4, z: -10.6, r: 6.5,
        label: "🏯 [E] Entrar y Subir a la Torre Dorada (Pagoda)",
        target: { x: 15.2, y: pagTopY, z: -11.8, yaw: 0.35 }
      },
      {
        x: 15.2, y: pagTopY, z: -13.5, r: 4.8,
        label: "🏯 [E] Bajar de la Torre Dorada",
        target: { x: 11.4, y: baseY + 3.0, z: -9.6, yaw: -0.5 }
      },
      {
        x: 5.4, y: spireBaseY, z: -32.2, r: 7.0,
        label: "🏙️ [E] Entrar a la Aguja Central · Subir a Skybridges (+18 m)",
        target: { x: 5.4, y: spireTopY, z: -33.2, yaw: 3.14 }
      },
      {
        x: 5.4, y: spireTopY, z: -35.0, r: 5.2,
        label: "🏙️ [E] Bajar al Atrio de la Aguja Central",
        target: { x: 5.4, y: spireBaseY, z: -30.5, yaw: 0.0 }
      },
      {
        x: -9.0, y: waterY + 1.2, z: 10.0, r: 4.6,
        label: "🌿 [E] Entrar al Biodomo Geodésico Oeste",
        target: { x: -13.5, y: waterY + 1.4, z: 7.2, yaw: -0.4 }
      },
      {
        x: 2.2, y: waterY + 1.1, z: 7.4, r: 4.6,
        label: "🌿 [E] Entrar al Biodomo Geodésico Este",
        target: { x: 6.2, y: waterY + 1.3, z: 4.8, yaw: 0.5 }
      }
    ];

    root.userData.getNearbyPortal = function (x, y, z) {
      var best = null;
      var bestD = Infinity;
      for (var i = 0; i < interactivePortals.length; i++) {
        var pt = interactivePortals[i];
        var dHoriz = Math.hypot(x - pt.x, z - pt.z);
        var dVert = Math.abs(y - pt.y);
        if (dHoriz <= pt.r && dVert <= 4.2) {
          var score = dHoriz + dVert * 1.5;
          if (score < bestD) {
            bestD = score;
            best = pt;
          }
        }
      }
      return best;
    };
  };
})();
