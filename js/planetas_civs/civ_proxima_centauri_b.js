/**
 * Modulo Planeta: Proxima Centauri b (`proxima-centauri-b`) — Kit Blender 5.3 GLB+LOD (16 GLB)
 * Inspirado fielmente en el video de referencia (00:00-00:09) + 09_proxima_centauri_b_4K.jpg:
 *   - 8 activos geologicos esculpidos en Blender 5.3 con PBR empacado + LOD0/LOD1:
 *     pico_volcanico_hero, acantilado_estratificado, terraza_basalto, bloque_ribera,
 *     laja_canon, arco_basalto, canto_rodado_rio, formacion_aguja
 *   - Canon serpenteante con rio oscuro reflectante (shader GLSL con reflejo solar ambar-dorado)
 *   - Cupula 3D de nubes ciclonicas volumetricas animadas + 68 volutas + 16 bandas de niebla dorada
 */
(function () {
  "use strict";

  window.PlanetCivilizations = window.PlanetCivilizations || {};

  var ASSET_BASE = "assets/blender/proxima_centauri_b/";

  function proximaRiverX(z) {
    return Math.sin(z * 0.015) * 26.0 + Math.sin(z * 0.006) * 18.0;
  }
  window.ProximaRiverX = proximaRiverX;

  function seededRand(seed) {
    var s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return s - Math.floor(s);
  }

  function safeY(getHeightAt, x, z) {
    if (typeof getHeightAt !== "function") return 0;
    var h = getHeightAt(x, z);
    return Number.isFinite(h) ? h : 0;
  }

  function sampleMinY(getHeightAt, x, z, r, sink) {
    return Math.min(
      safeY(getHeightAt, x, z),
      safeY(getHeightAt, x + r, z),
      safeY(getHeightAt, x - r, z),
      safeY(getHeightAt, x, z + r),
      safeY(getHeightAt, x, z - r)
    ) - (sink || 0);
  }

  function resolveLoader(THREE) {
    if (THREE && typeof THREE.GLTFLoader === "function") return new THREE.GLTFLoader();
    if (typeof window.GLTFLoader === "function") return new window.GLTFLoader();
    return null;
  }

  function prepGLB(scene, isFar) {
    scene.traverse(function (node) {
      if (!node.isMesh) return;
      node.castShadow = !isFar;
      node.receiveShadow = true;
      node.frustumCulled = true;
      if (node.material && typeof node.material.envMapIntensity === "number") {
        node.material.envMapIntensity = Math.min(node.material.envMapIntensity, 0.35);
      }
    });
    return scene;
  }

  function makeCloudPuffTex(THREE, isWarm) {
    var S = 256;
    var cv = document.createElement("canvas"); cv.width = cv.height = S;
    var ctx = cv.getContext("2d");
    var puffs = [
      [128, 128, 74, 0.58],
      [92, 134, 54, 0.48],
      [164, 132, 56, 0.48],
      [112, 102, 52, 0.42],
      [148, 104, 50, 0.40],
      [128, 152, 58, 0.36]
    ];
    for (var i = 0; i < puffs.length; i++) {
      var p = puffs[i];
      var g = ctx.createRadialGradient(p[0], p[1], 4, p[0], p[1], p[2]);
      if (isWarm) {
        g.addColorStop(0.0, "rgba(255, 224, 188, " + p[3] + ")");
        g.addColorStop(0.50, "rgba(218, 156, 114, " + (p[3] * 0.52) + ")");
        g.addColorStop(1.0, "rgba(120, 74, 52, 0.0)");
      } else {
        g.addColorStop(0.0, "rgba(232, 198, 170, " + (p[3] * 0.72) + ")");
        g.addColorStop(0.55, "rgba(138, 98, 78, " + (p[3] * 0.38) + ")");
        g.addColorStop(1.0, "rgba(52, 34, 28, 0.0)");
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p[0], p[1], p[2], 0, Math.PI * 2);
      ctx.fill();
    }
    var tex = new THREE.CanvasTexture(cv);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeMistRibbonTex(THREE) {
    var cv = document.createElement("canvas"); cv.width = 256; cv.height = 128;
    var ctx = cv.getContext("2d");
    var g = ctx.createRadialGradient(128, 64, 6, 128, 64, 120);
    g.addColorStop(0.0, "rgba(238, 182, 134, 0.42)");
    g.addColorStop(0.55, "rgba(198, 136, 94, 0.16)");
    g.addColorStop(1.0, "rgba(140, 92, 66, 0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);
    var tex = new THREE.CanvasTexture(cv);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildWindingRiver(THREE, sunDir) {
    var segs = 140;
    var zMin = -310, zMax = 310;
    var halfW = 11.5;
    var positions = new Float32Array((segs + 1) * 2 * 3);
    var uvs = new Float32Array((segs + 1) * 2 * 2);
    var indices = [];

    for (var i = 0; i <= segs; i++) {
      var t = i / segs;
      var z = zMin + (zMax - zMin) * t;
      var cx = proximaRiverX(z);
      var cxN = proximaRiverX(z + 2.0);
      var tx = cxN - cx, tz = 2.0;
      var tl = Math.hypot(tx, tz) || 1;
      var nx = -tz / tl, nz = tx / tl;
      var widen = 1.0 + Math.sin(z * 0.04) * 0.25 + (t < 0.3 ? (0.3 - t) * 1.4 : 0);
      var w = halfW * widen;

      var v0 = i * 2;
      positions[v0 * 3] = cx - nx * w;
      positions[v0 * 3 + 1] = -0.35;
      positions[v0 * 3 + 2] = z - nz * w;
      uvs[v0 * 2] = 0;
      uvs[v0 * 2 + 1] = t * 22;

      var v1 = v0 + 1;
      positions[v1 * 3] = cx + nx * w;
      positions[v1 * 3 + 1] = -0.35;
      positions[v1 * 3 + 2] = z + nz * w;
      uvs[v1 * 2] = 1;
      uvs[v1 * 2 + 1] = t * 22;

      if (i < segs) indices.push(v0, v1, v0 + 2, v1, v1 + 2, v0 + 2);
    }

    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: sunDir.clone() },
        uSunCol: { value: new THREE.Color(0xffb56e) },
        uDeepCol: { value: new THREE.Color(0x141212) },
        uSkyCol: { value: new THREE.Color(0xc48b60) }
      },
      vertexShader: [
        "varying vec2 vUv;",
        "varying vec3 vW;",
        "void main(){",
        "  vUv = uv;",
        "  vec4 w = modelMatrix * vec4(position, 1.0);",
        "  vW = w.xyz;",
        "  gl_Position = projectionMatrix * viewMatrix * w;",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform float uTime;",
        "uniform vec3 uSunDir, uSunCol, uDeepCol, uSkyCol;",
        "varying vec2 vUv;",
        "varying vec3 vW;",
        "void main(){",
        "  float flow = vUv.y * 2.4 - uTime * 1.15;",
        "  float r1 = sin(vW.x * 0.55 + flow * 3.1) * cos(vW.z * 0.42 - uTime * 1.3);",
        "  float r2 = sin((vW.x - vW.z) * 1.25 - uTime * 2.1) * 0.45;",
        "  float r3 = cos((vW.x * 2.1 + vW.z * 1.7) - uTime * 2.8) * 0.22;",
        "  vec3 N = normalize(vec3((r1 + r2 + r3) * 0.065, 1.0, (r1 - r2 + r3) * 0.065));",
        "  vec3 V = normalize(cameraPosition - vW);",
        "  vec3 L = normalize(uSunDir);",
        "  vec3 H = normalize(L + V);",
        "  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.2);",
        "  float specTight = pow(max(dot(N, H), 0.0), 150.0);",
        "  float specSoft = pow(max(dot(N, H), 0.0), 24.0);",
        "  float bank = smoothstep(0.0, 0.14, min(vUv.x, 1.0 - vUv.x));",
        "  vec3 col = mix(uDeepCol, uSkyCol * 0.48, fres * 0.78);",
        "  col += uSunCol * (specSoft * 0.42 + specTight * 1.95);",
        "  float foam = smoothstep(0.14, 0.0, min(vUv.x, 1.0 - vUv.x)) * (0.20 + 0.16 * sin(flow * 6.0));",
        "  col = mix(col, vec3(0.42, 0.32, 0.25), foam * 0.28);",
        "  float distFade = exp(-length(vW - cameraPosition) * 0.0022);",
        "  col = mix(uSkyCol * 0.58, col, distFade);",
        "  gl_FragColor = vec4(col, 0.94 * bank + 0.40);",
        "}"
      ].join("\n"),
      transparent: true
    });

    var mesh = new THREE.Mesh(geo, mat);
    mesh.name = "Rio_Volcanico_Proxima_b";
    return { mesh: mesh, mat: mat };
  }

  function buildSwirlingCloudCanopy(THREE, sunDir) {
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: sunDir.clone() },
        uSunCol: { value: new THREE.Color(0xff9b54) }
      },
      vertexShader: [
        "varying vec2 vUv;",
        "varying vec3 vW;",
        "void main(){",
        "  vUv = uv;",
        "  vec4 w = modelMatrix * vec4(position, 1.0);",
        "  vW = w.xyz;",
        "  gl_Position = projectionMatrix * viewMatrix * w;",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform float uTime;",
        "uniform vec3 uSunDir, uSunCol;",
        "varying vec2 vUv;",
        "varying vec3 vW;",
        "float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }",
        "float noise(vec2 p){",
        "  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);",
        "  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),",
        "             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);",
        "}",
        "float fbm(vec2 p){",
        "  float s = 0.0, a = 0.5;",
        "  for(int i = 0; i < 4; i++){ s += a * noise(p); p *= 2.07; a *= 0.5; }",
        "  return s;",
        "}",
        "void main(){",
        "  vec2 q = (vUv - 0.5) * 2.0;",
        "  float rad = length(q);",
        "  float ang = atan(q.y, q.x);",
        "  vec2 swirl = vec2(cos(ang + rad * 1.4 - uTime * 0.03), sin(ang + rad * 1.4 - uTime * 0.03)) * rad;",
        "  float n1 = fbm(swirl * 3.4 + vec2(uTime * 0.025, -uTime * 0.015));",
        "  float n2 = fbm(swirl * 7.8 - vec2(uTime * 0.04, uTime * 0.02) + n1 * 0.8);",
        "  float cloud = smoothstep(0.32, 0.78, n1 * 0.65 + n2 * 0.45);",
        "  float eyeOpen = smoothstep(0.04, 0.34, rad);",
        "  float edgeFade = smoothstep(1.0, 0.62, rad);",
        "  vec3 dir = normalize(vW - cameraPosition);",
        "  float backLit = pow(max(0.0, dot(dir, normalize(uSunDir))), 3.0);",
        "  vec3 darkTop = vec3(0.20, 0.14, 0.12);",
        "  vec3 warmLit = mix(vec3(0.76, 0.52, 0.36), uSunCol * 1.25, backLit * 0.75);",
        "  vec3 col = mix(darkTop, warmLit, (1.0 - n2 * 0.55) * (0.45 + 0.55 * backLit));",
        "  gl_FragColor = vec4(col, cloud * eyeOpen * edgeFade * 0.82);",
        "}"
      ].join("\n"),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    var canopy = new THREE.Mesh(new THREE.PlaneGeometry(1180, 1180, 1, 1), mat);
    canopy.rotation.x = Math.PI * 0.5;
    canopy.position.set(0, 96, -20);
    canopy.name = "Cupula_Ciclonica_Proxima_b";
    return { mesh: canopy, mat: mat };
  }

  window.PlanetCivilizations["proxima-centauri-b"] = function (root, THREE, planet, getHeightAt) {
    THREE = THREE || window.THREE;
    if (!THREE || !root) return null;

    var grp = new THREE.Group();
    grp.name = "Proxima_Centauri_b_Canyon_GLB";
    root.add(grp);

    var sunDir = new THREE.Vector3(0.06, 0.24, -0.96).normalize();

    // 1) Rio oscuro serpenteante con reflejo solar ambar-dorado
    var river = buildWindingRiver(THREE, sunDir);
    grp.add(river.mesh);

    // 2) Carga asincrona de los 8 activos Blender 5.3 GLB+LOD (16 GLB)
    var loader = resolveLoader(THREE);
    if (loader) {
      var cache = {};
      function loadPair(baseName) {
        if (cache[baseName]) return cache[baseName];
        cache[baseName] = Promise.all([
          new Promise(function (res) {
            loader.load(ASSET_BASE + baseName + "_lod0.glb", function (g) { res(g.scene); }, undefined, function () { res(null); });
          }),
          new Promise(function (res) {
            loader.load(ASSET_BASE + baseName + "_lod1.glb", function (g) { res(g.scene); }, undefined, function () { res(null); });
          })
        ]);
        return cache[baseName];
      }

      function placeLODList(baseName, list, switchDist, footprintR, extraSink) {
        loadPair(baseName).then(function (pair) {
          if (!pair || (!pair[0] && !pair[1])) return;
          var s0 = pair[0] || pair[1];
          var s1 = pair[1];
          for (var i = 0; i < list.length; i++) {
            var pl = list[i];
            var isFar = Math.hypot(pl.x, pl.z) > 125;
            var sc = pl.s || 1.0;
            var yBase = pl.yFixed !== undefined
              ? pl.yFixed
              : sampleMinY(getHeightAt, pl.x, pl.z, (footprintR || 2.0) * sc, (extraSink || 0.4) * sc);
            var lod = new THREE.LOD();
            lod.name = baseName + "_" + i;
            lod.position.set(pl.x, yBase, pl.z);
            lod.rotation.y = pl.rot || 0;
            lod.scale.set(sc * (pl.sx || 1.0), sc * (pl.sy || 1.0), sc * (pl.sz || 1.0));
            lod.addLevel(prepGLB(s0.clone(true), isFar), 0);
            if (s1) lod.addLevel(prepGLB(s1.clone(true), true), switchDist);
            grp.add(lod);
          }
        });
      }

      // A) 18 Picos volcanicos hero coronando los flancos y el horizonte del canon
      var peaks = [];
      for (var pi = 0; pi < 18; pi++) {
        var pz = -265 + (pi / 17) * 510 + (seededRand(pi * 3.1) - 0.5) * 18;
        var pSide = pi % 2 === 0 ? -1 : 1;
        var px = proximaRiverX(pz) + pSide * (68 + seededRand(pi * 7.3) * 58);
        peaks.push({ x: px, z: pz, s: 1.45 + seededRand(pi * 11.7) * 1.15, sy: 1.15 + seededRand(pi * 5.3) * 0.65, rot: seededRand(pi * 13.1) * Math.PI * 2 });
      }
      placeLODList("pico_volcanico_hero", peaks, 150, 8.5, 4.8);

      // B) 28 Acantilados estratificados horizontales flanqueando el valle (como 00:05-00:09)
      var cliffs = [];
      for (var ci = 0; ci < 28; ci++) {
        var cz = -250 + (ci / 27) * 490 + (seededRand(ci * 4.7) - 0.5) * 14;
        var cSide = ci % 2 === 0 ? -1 : 1;
        var cx = proximaRiverX(cz) + cSide * (29 + seededRand(ci * 8.9) * 19);
        cliffs.push({ x: cx, z: cz, s: 1.0 + seededRand(ci * 6.1) * 0.55, sy: 0.95 + seededRand(ci * 9.7) * 0.5, rot: (cSide > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) + (seededRand(ci * 2.3) - 0.5) * 0.35 });
      }
      placeLODList("acantilado_estratificado", cliffs, 130, 6.2, 3.8);

      // C) 18 Terrazas de basalto escalonadas en las laderas medias
      var terraces = [];
      for (var ti = 0; ti < 18; ti++) {
        var tz = -235 + (ti / 17) * 460;
        var tSide = ti % 2 === 0 ? 1 : -1;
        var tx = proximaRiverX(tz) + tSide * (36 + seededRand(ti * 14.3) * 24);
        terraces.push({ x: tx, z: tz, s: 0.95 + seededRand(ti * 5.9) * 0.65, rot: seededRand(ti * 3.7) * Math.PI * 2 });
      }
      placeLODList("terraza_basalto", terraces, 120, 5.2, 3.2);

      // D) 24 Lajas fracturadas asentadas en la base de las paredes del canon
      var slabs = [];
      for (var li = 0; li < 24; li++) {
        var lz = -220 + (li / 23) * 440 + (seededRand(li * 6.3) - 0.5) * 12;
        var lSide = li % 2 === 0 ? -1 : 1;
        var lx = proximaRiverX(lz) + lSide * (17 + seededRand(li * 9.1) * 8);
        slabs.push({ x: lx, z: lz, s: 0.75 + seededRand(li * 4.1) * 0.55, rot: seededRand(li * 7.7) * Math.PI * 2 });
      }
      placeLODList("laja_canon", slabs, 95, 3.4, 1.8);

      // E) 6 Arcos volcanicos naturales en quebradas laterales
      var arches = [];
      for (var ai = 0; ai < 6; ai++) {
        var az = -190 + ai * 76;
        var aSide = ai % 2 === 0 ? -1 : 1;
        var ax = proximaRiverX(az) + aSide * (32 + seededRand(ai * 8.3) * 14);
        arches.push({ x: ax, z: az, s: 1.05 + seededRand(ai * 3.9) * 0.45, rot: (seededRand(ai * 5.1) - 0.5) * 0.7 });
      }
      placeLODList("arco_basalto", arches, 125, 5.5, 3.0);

      // F) 14 Agujas volcanicas gemelas en la cordillera lejana
      var spires = [];
      for (var spi = 0; spi < 14; spi++) {
        var spAng = (spi / 14) * Math.PI * 2 + 0.18;
        var spDist = 145 + seededRand(spi * 11.1) * 115;
        spires.push({ x: Math.cos(spAng) * spDist, z: Math.sin(spAng) * spDist, s: 1.3 + seededRand(spi * 6.7) * 0.95, rot: spAng });
      }
      placeLODList("formacion_aguja", spires, 160, 3.5, 1.8);

      // G) 55 Bloques de ribera (solo pendiente suave junto a la orilla, cero rocas flotando)
      var boulders = [];
      for (var bi = 0; bi < 140 && boulders.length < 55; bi++) {
        var bz = (seededRand(bi * 3.17) - 0.5) * 480;
        var bSide = seededRand(bi * 7.73) < 0.5 ? -1 : 1;
        var bx = proximaRiverX(bz) + bSide * (9.5 + seededRand(bi * 11.3) * 10.5);
        var hC = safeY(getHeightAt, bx, bz);
        var slope = Math.max(
          Math.abs(safeY(getHeightAt, bx + 2.0, bz) - hC),
          Math.abs(safeY(getHeightAt, bx - 2.0, bz) - hC)
        );
        if (slope > 0.95) continue;
        boulders.push({ x: bx, z: bz, s: 0.65 + seededRand(bi * 5.3) * 0.85, rot: seededRand(bi * 9.3) * Math.PI * 2 });
      }
      placeLODList("bloque_ribera", boulders, 80, 1.6, 0.35);

      // H) 68 Cantos rodados humedos asomando directamente del lecho del rio reflectante
      var cobbles = [];
      for (var ri = 0; ri < 68; ri++) {
        var rz = -225 + (ri / 67) * 450 + (seededRand(ri * 4.3) - 0.5) * 10;
        var rx = proximaRiverX(rz) + (seededRand(ri * 8.1) - 0.5) * 18.0;
        cobbles.push({ x: rx, z: rz, yFixed: -0.58 + seededRand(ri * 2.9) * 0.20, s: 0.65 + seededRand(ri * 6.7) * 0.95, rot: seededRand(ri * 12.1) * Math.PI * 2 });
      }
      placeLODList("canto_rodado_rio", cobbles, 70, 1.2, 0.20);
    }

    // 3) Cupula ciclonica 3D y 68 volutas de nubes para atravesar en el descenso
    var canopy = buildSwirlingCloudCanopy(THREE, sunDir);
    grp.add(canopy.mesh);

    var puffWarmTex = makeCloudPuffTex(THREE, true);
    var puffDarkTex = makeCloudPuffTex(THREE, false);
    var cloudSprites = [];
    for (var ci2 = 0; ci2 < 68; ci2++) {
      var isEye = ci2 < 32;
      var ang = (ci2 / (isEye ? 32 : 36)) * Math.PI * 2 + seededRand(ci2 * 2.7) * 0.4;
      var rad = isEye ? (16 + seededRand(ci2 * 5.9) * 86) : (88 + seededRand(ci2 * 7.3) * 240);
      var cx2 = Math.cos(ang) * rad;
      var cz2 = (isEye ? 28 : -40) + Math.sin(ang) * rad;
      var cy2 = isEye ? (48 + seededRand(ci2 * 9.1) * 58) : (64 + seededRand(ci2 * 11.7) * 48);
      var useWarm = Math.sin(ang) < 0.25 || seededRand(ci2 * 3.9) < 0.55;
      var spMat = new THREE.SpriteMaterial({
        map: useWarm ? puffWarmTex : puffDarkTex,
        transparent: true,
        opacity: isEye ? 0.62 : 0.48,
        depthWrite: false,
        fog: true
      });
      var sp = new THREE.Sprite(spMat);
      sp.position.set(cx2, cy2, cz2);
      var scl = isEye ? (38 + seededRand(ci2 * 13.1) * 44) : (68 + seededRand(ci2 * 15.3) * 65);
      sp.scale.set(scl * 1.45, scl * 0.72, 1);
      grp.add(sp);
      cloudSprites.push({ sp: sp, ang: ang, rad: rad, isEye: isEye });
    }

    // 4) Bandas suaves de niebla dorada-cobre a ras del canon lejano
    var mistTex = makeMistRibbonTex(THREE);
    var mistRibbons = [];
    for (var mi = 0; mi < 16; mi++) {
      var mz = -250 + mi * 32;
      var mx = proximaRiverX(mz) + (seededRand(mi * 6.9) - 0.5) * 42;
      var my = Math.max(2.5, safeY(getHeightAt, mx, mz) + 5.5 + seededRand(mi * 3.7) * 6);
      var mSp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: mistTex,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        fog: false
      }));
      mSp.position.set(mx, my, mz);
      mSp.scale.set(78 + seededRand(mi * 8.1) * 44, 18 + seededRand(mi * 2.3) * 10, 1);
      grp.add(mSp);
      mistRibbons.push({ sp: mSp, baseX: mx, phase: mi * 1.1 });
    }

    root.userData = root.userData || {};
    root.userData.update = function (elapsed) {
      var t = Number.isFinite(elapsed) ? elapsed : performance.now() * 0.001;
      river.mat.uniforms.uTime.value = t;
      canopy.mat.uniforms.uTime.value = t;
      for (var i = 0; i < cloudSprites.length; i++) {
        var c = cloudSprites[i];
        var da = t * (c.isEye ? 0.032 : 0.012);
        c.sp.position.x = Math.cos(c.ang + da) * c.rad;
        c.sp.position.z = (c.isEye ? 28 : -40) + Math.sin(c.ang + da) * c.rad;
      }
      for (var j = 0; j < mistRibbons.length; j++) {
        var m = mistRibbons[j];
        m.sp.position.x = m.baseX + Math.sin(t * 0.22 + m.phase) * 7.5;
      }
    };

    return grp;
  };
})();
