/**
 * Modulo Planeta: Proxima Centauri b (`proxima-centauri-b`)
 * Inspirado fielmente en la referencia de entrada atmosferica y canon volcanico:
 *   - Canon serpenteante con rio oscuro reflectante (shader GLSL con reflejo solar ambar-dorado)
 *   - 320 cantos rodados de basalto + 64 lajas estratificadas en acantilados (InstancedMesh, anclaje 5 puntos)
 *   - Cupula 3D de nubes ciclonicas volumetricas animadas (remolino retroiluminado por la enana roja)
 *   - 64 volutas de nubes 3D para atravesar en el descenso + 16 bandas de niebla dorada baja en el valle
 */
(function () {
  "use strict";

  window.PlanetCivilizations = window.PlanetCivilizations || {};

  // Eje compartido del rio serpenteante (tambien usado por terrainY en universo.js)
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

  function makeBasaltPBR(THREE) {
    var S = 256;
    var cAl = document.createElement("canvas"); cAl.width = cAl.height = S;
    var ctx = cAl.getContext("2d");
    var cBm = document.createElement("canvas"); cBm.width = cBm.height = S;
    var bCtx = cBm.getContext("2d");

    var img = ctx.createImageData(S, S), d = img.data;
    var bImg = bCtx.createImageData(S, S), bd = bImg.data;
    for (var y = 0; y < S; y++) {
      var strata = Math.sin(y * 0.19) * 14 + Math.sin(y * 0.07) * 10;
      for (var x = 0; x < S; x++) {
        var n1 = seededRand(x * 1.7 + y * 31.3);
        var n2 = Math.sin(x * 0.09 + Math.cos(y * 0.06) * 2.4) * 12;
        var v = 64 + strata + n2 + (n1 - 0.5) * 24;
        var idx = (y * S + x) * 4;
        d[idx] = Math.max(24, Math.min(185, v * 1.06));
        d[idx + 1] = Math.max(22, Math.min(162, v * 0.92));
        d[idx + 2] = Math.max(20, Math.min(144, v * 0.80));
        d[idx + 3] = 255;

        var bv = Math.max(0, Math.min(255, 110 + strata * 3 + n2 * 2 + (n1 - 0.5) * 60));
        bd[idx] = bd[idx + 1] = bd[idx + 2] = bv;
        bd[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    bCtx.putImageData(bImg, 0, 0);
    var map = new THREE.CanvasTexture(cAl);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 2);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    var bumpMap = new THREE.CanvasTexture(cBm);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(2, 2);
    return { map: map, bumpMap: bumpMap };
  }

  function makeCraggyBoulderGeo(THREE, seed, flattenY) {
    // IcosahedronGeometry es no-indexada: usar SOLO funciones espaciales puras de (x,y,z) para rocas solidas sin grietas ni fragmentos
    var geo = new THREE.IcosahedronGeometry(1, 2);
    var pos = geo.attributes.position;
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      var ridge = Math.sin(x * 2.8 + seed) * Math.cos(z * 2.6 - seed * 0.5) * 0.17;
      var ridge2 = Math.sin(y * 3.4 - x * 2.1 + seed * 0.7) * Math.cos(z * 3.9 + y * 1.7) * 0.10;
      var step = Math.sin(y * 6.5 + seed * 1.3) * 0.06;
      var k = 0.84 + ridge + ridge2 + step;
      pos.setXYZ(i, x * k, y * k * (flattenY || 0.64), z * k);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function makeCloudPuffTex(THREE, isWarm) {
    var S = 256;
    var cv = document.createElement("canvas"); cv.width = cv.height = S;
    var ctx = cv.getContext("2d");
    // Varios lobulos solapados para silueta de nube esponjosa realista (nunca circulo plano)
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

      if (i < segs) {
        indices.push(v0, v1, v0 + 2, v1, v1 + 2, v0 + 2);
      }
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
        uDeepCol: { value: new THREE.Color(0x161414) },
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
        "  float flow = vUv.y * 2.4 - uTime * 0.85;",
        "  float r1 = sin(vW.x * 0.55 + flow * 3.1) * cos(vW.z * 0.42 - uTime * 1.1);",
        "  float r2 = sin((vW.x - vW.z) * 1.15 - uTime * 1.8) * 0.45;",
        "  vec3 N = normalize(vec3((r1 + r2) * 0.06, 1.0, (r1 - r2) * 0.06));",
        "  vec3 V = normalize(cameraPosition - vW);",
        "  vec3 L = normalize(uSunDir);",
        "  vec3 H = normalize(L + V);",
        "  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.2);",
        "  float specTight = pow(max(dot(N, H), 0.0), 140.0);",
        "  float specSoft = pow(max(dot(N, H), 0.0), 22.0);",
        "  float bank = smoothstep(0.0, 0.14, min(vUv.x, 1.0 - vUv.x));",
        "  vec3 col = mix(uDeepCol, uSkyCol * 0.48, fres * 0.78);",
        "  col += uSunCol * (specSoft * 0.42 + specTight * 1.9);",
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
        // Abertura suave sobre el centro del canon para dejar pasar la luz dorada al aterrizar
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
    grp.name = "Proxima_Centauri_b_Canyon";
    root.add(grp);

    var sunDir = new THREE.Vector3(0.06, 0.24, -0.96).normalize();
    var pbr = makeBasaltPBR(THREE);

    // 1) Rio oscuro serpenteante con reflejo solar ambar-dorado
    var river = buildWindingRiver(THREE, sunDir);
    grp.add(river.mesh);

    // 2) Cantos rodados de basalto solidos en riberas y llanura del canon (pendiente suave, anclaje profundo 5 puntos)
    var boulderGeo = makeCraggyBoulderGeo(THREE, 17.3, 0.58);
    var boulderMat = new THREE.MeshStandardMaterial({
      color: 0x3b3029,
      map: pbr.map,
      bumpMap: pbr.bumpMap,
      bumpScale: 0.22,
      roughness: 0.88,
      metalness: 0.06
    });
    var nBoulders = 290;
    var boulders = new THREE.InstancedMesh(boulderGeo, boulderMat, nBoulders);
    boulders.castShadow = true;
    boulders.receiveShadow = true;
    var dummy = new THREE.Object3D();
    var placedB = 0, guardB = 0;
    while (placedB < nBoulders && guardB++ < 2600) {
      var bz = (seededRand(guardB * 3.1) - 0.5) * 520;
      var rx = proximaRiverX(bz);
      var offSide = seededRand(guardB * 7.7) < 0.5 ? -1 : 1;
      var bankDist = seededRand(guardB * 11.3) < 0.58
        ? (seededRand(guardB * 13.9) * 14.0 - 2.0)
        : (10.0 + Math.pow(seededRand(guardB * 17.1), 1.5) * 18.0);
      var bx = rx + offSide * bankDist;
      var hC = safeY(getHeightAt, bx, bz);
      var hSlope = Math.max(
        Math.abs(safeY(getHeightAt, bx + 2.0, bz) - hC),
        Math.abs(safeY(getHeightAt, bx - 2.0, bz) - hC),
        Math.abs(safeY(getHeightAt, bx, bz + 2.0) - hC),
        Math.abs(safeY(getHeightAt, bx, bz - 2.0) - hC)
      );
      if (hSlope > 0.85) continue; // Solo llanura y riberas suaves (cero rocas colgando)
      var sc = bankDist < 10 ? (0.55 + seededRand(guardB * 5.3) * 1.45) : (0.95 + seededRand(guardB * 5.3) * 2.1);
      var by = sampleMinY(getHeightAt, bx, bz, sc * 0.95, sc * 0.52);
      if (bankDist < 9) by = Math.max(-0.85, by);
      dummy.position.set(bx, by + sc * 0.04, bz);
      dummy.rotation.set(0, seededRand(guardB * 9.3) * Math.PI * 2, 0);
      dummy.scale.set(sc * (0.9 + seededRand(guardB * 6.1) * 0.55), sc * (0.48 + seededRand(guardB * 8.3) * 0.42), sc * (0.85 + seededRand(guardB * 2.9) * 0.45));
      dummy.updateMatrix();
      boulders.setMatrixAt(placedB++, dummy.matrix);
    }
    boulders.count = placedB;
    grp.add(boulders);

    // 3) Lajas estratificadas asentadas en la base de las paredes del canon (muy enterradas, cero flotacion)
    var slabGeo = makeCraggyBoulderGeo(THREE, 41.9, 0.44);
    var slabMat = new THREE.MeshStandardMaterial({
      color: 0x4c372a,
      map: pbr.map,
      bumpMap: pbr.bumpMap,
      bumpScale: 0.30,
      roughness: 0.92,
      metalness: 0.04
    });
    var nSlabs = 56;
    var slabs = new THREE.InstancedMesh(slabGeo, slabMat, nSlabs);
    slabs.castShadow = true;
    slabs.receiveShadow = true;
    for (var si = 0; si < nSlabs; si++) {
      var sz = -250 + (si / nSlabs) * 500 + (seededRand(si * 4.1) - 0.5) * 12;
      var side = si % 2 === 0 ? -1 : 1;
      var sx = proximaRiverX(sz) + side * (19 + seededRand(si * 8.7) * 9);
      var sy = sampleMinY(getHeightAt, sx, sz, 6.0, 2.8);
      var sw = 5.0 + seededRand(si * 6.3) * 5.8;
      var sh = 3.2 + seededRand(si * 9.1) * 4.6;
      dummy.position.set(sx, sy + sh * 0.14, sz);
      dummy.rotation.set(0, seededRand(si * 3.3) * 0.6 - 0.3, 0);
      dummy.scale.set(sw, sh, sw * (0.72 + seededRand(si * 5.7) * 0.45));
      dummy.updateMatrix();
      slabs.setMatrixAt(si, dummy.matrix);
    }
    grp.add(slabs);

    // 4) Cupula ciclonica 3D y 64 volutas de nubes para atravesar en el descenso
    var canopy = buildSwirlingCloudCanopy(THREE, sunDir);
    grp.add(canopy.mesh);

    var puffWarmTex = makeCloudPuffTex(THREE, true);
    var puffDarkTex = makeCloudPuffTex(THREE, false);
    var cloudSprites = [];
    for (var ci = 0; ci < 68; ci++) {
      var isEye = ci < 32;
      var ang = (ci / (isEye ? 32 : 36)) * Math.PI * 2 + seededRand(ci * 2.7) * 0.4;
      var rad = isEye ? (16 + seededRand(ci * 5.9) * 86) : (88 + seededRand(ci * 7.3) * 240);
      var cx = Math.cos(ang) * rad;
      var cz = (isEye ? 28 : -40) + Math.sin(ang) * rad;
      var cy = isEye ? (48 + seededRand(ci * 9.1) * 58) : (64 + seededRand(ci * 11.7) * 48);
      var useWarm = Math.sin(ang) < 0.25 || seededRand(ci * 3.9) < 0.55;
      var spMat = new THREE.SpriteMaterial({
        map: useWarm ? puffWarmTex : puffDarkTex,
        transparent: true,
        opacity: isEye ? 0.62 : 0.48,
        depthWrite: false,
        fog: true
      });
      var sp = new THREE.Sprite(spMat);
      sp.position.set(cx, cy, cz);
      var scl = isEye ? (38 + seededRand(ci * 13.1) * 44) : (68 + seededRand(ci * 15.3) * 65);
      sp.scale.set(scl * 1.45, scl * 0.72, 1);
      grp.add(sp);
      cloudSprites.push({ sp: sp, baseX: cx, baseZ: cz, ang: ang, rad: rad, cy: cy, isEye: isEye, phase: ci * 0.7 });
    }

    // 5) Bandas suaves de niebla dorada-cobre a ras del canon lejano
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

    // Actualizacion viva cuadro a cuadro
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
