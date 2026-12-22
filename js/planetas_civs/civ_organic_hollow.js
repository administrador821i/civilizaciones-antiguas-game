(function () {
  "use strict";

  window.PlanetCivilizations = window.PlanetCivilizations || {};

  window.PlanetCivilizations["sgr-oceanus"] = function (root, THREE, planet, getHeightAt) {
    // -------------------------------------------------------------------------
    // 1. UTILIDADES DETERMINISTAS, RUIDO ORGÁNICO Y ESCULPIDO DE VÉRTICES
    // -------------------------------------------------------------------------
    function hAt(x, z) {
      if (typeof getHeightAt === "function") {
        var v = getHeightAt(x, z);
        return Number.isFinite(v) ? v : 0;
      }
      return 0;
    }

    var baseY = hAt(0, 0);

    // Generador pseudoaleatorio determinista (Mulberry32)
    function createRng(seed) {
      var a = seed >>> 0;
      return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        var t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    var rng = createRng(2026042);

    // Ruido trigonométrico FBM 3D rápido y suave para esculpir rocas, islas y copas
    function hashSin(x, y, z) {
      return (
        Math.sin(x * 1.27 + y * 0.91 + z * 1.13) * 0.5 +
        Math.cos(x * 0.73 - y * 1.41 + z * 0.89) * 0.5
      );
    }

    function fbm3(x, y, z) {
      var sum = 0;
      var amp = 0.55;
      var freq = 1.0;
      for (var i = 0; i < 4; i++) {
        sum += amp * hashSin(x * freq + i * 1.7, y * freq - i * 2.3, z * freq + i * 3.1);
        freq *= 2.03;
        amp *= 0.48;
      }
      return sum;
    }

    // Esculpe cualquier geometría orgánica desplazando vértices a lo largo de su normal/dirección
    function sculptOrganic(geo, opts) {
      var o = opts || {};
      var freq = o.freq !== undefined ? o.freq : 0.7;
      var amp = o.amp !== undefined ? o.amp : 0.25;
      var seedX = o.seedX || 0;
      var seedY = o.seedY || 0;
      var seedZ = o.seedZ || 0;
      var scaleX = o.scaleX !== undefined ? o.scaleX : 1.0;
      var scaleY = o.scaleY !== undefined ? o.scaleY : 1.0;
      var scaleZ = o.scaleZ !== undefined ? o.scaleZ : 1.0;
      var customFn = o.customFn || null;

      var pos = geo.attributes.position;
      var v = new THREE.Vector3();
      for (var i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        var len = v.length() || 1.0;
        var nx = v.x / len;
        var ny = v.y / len;
        var nz = v.z / len;

        var n = fbm3(v.x * freq + seedX, v.y * freq + seedY, v.z * freq + seedZ);
        v.x = (v.x + nx * n * amp) * scaleX;
        v.y = (v.y + ny * n * amp) * scaleY;
        v.z = (v.z + nz * n * amp) * scaleZ;

        if (customFn) {
          customFn(v, n);
        }
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
      return geo;
    }

    // Colecciones de uniformes y actores para root.userData.update
    var shaderUniforms = [];
    var floatingIslands = [];
    var flyingWhales = [];
    var flyingDragons = [];
    var jellyfishes = [];
    var pulsingCrystals = [];
    var driftingBoats = [];
    var sunOrbitRings = [];

    // -------------------------------------------------------------------------
    // 2. MATERIALES COMPARTIDOS (ORGÁNICOS, DORADOS, BIOLUMINISCENTES)
    // -------------------------------------------------------------------------
    var rockDarkMat = new THREE.MeshStandardMaterial({
      color: 0x2d3238,
      roughness: 0.92,
      metalness: 0.08,
      flatShading: true
    });

    var rockWarmMat = new THREE.MeshStandardMaterial({
      color: 0x4b4239,
      roughness: 0.88,
      metalness: 0.06,
      flatShading: true
    });

    var mossMat = new THREE.MeshStandardMaterial({
      color: 0x2f6e44,
      roughness: 0.85,
      metalness: 0.04
    });

    var jungleLightMat = new THREE.MeshStandardMaterial({
      color: 0x3f8f53,
      roughness: 0.82,
      metalness: 0.04
    });

    var jungleDeepMat = new THREE.MeshStandardMaterial({
      color: 0x1e5638,
      roughness: 0.86,
      metalness: 0.05
    });

    var trunkMat = new THREE.MeshStandardMaterial({
      color: 0x4f3827,
      roughness: 0.92,
      metalness: 0.03
    });

    var vineMat = new THREE.MeshStandardMaterial({
      color: 0x2e6b3d,
      roughness: 0.85,
      metalness: 0.04
    });

    var goldStoneMat = new THREE.MeshStandardMaterial({
      color: 0xd9b36c,
      roughness: 0.36,
      metalness: 0.62,
      emissive: 0x3b2408,
      emissiveIntensity: 0.35
    });

    var goldBrightMat = new THREE.MeshStandardMaterial({
      color: 0xffd57a,
      roughness: 0.24,
      metalness: 0.82,
      emissive: 0x6b410a,
      emissiveIntensity: 0.45
    });

    var warmWindowMat = new THREE.MeshStandardMaterial({
      color: 0xffe4a3,
      roughness: 0.2,
      metalness: 0.1,
      emissive: 0xffb347,
      emissiveIntensity: 1.45
    });

    var bridgeRopeMat = new THREE.MeshStandardMaterial({
      color: 0x7a5734,
      roughness: 0.88,
      metalness: 0.08
    });

    var amethystCrystalMat = new THREE.MeshStandardMaterial({
      color: 0xb666ff,
      emissive: 0x6b21a8,
      emissiveIntensity: 0.95,
      roughness: 0.14,
      metalness: 0.22,
      transparent: true,
      opacity: 0.86
    });

    var cyanCrystalMat = new THREE.MeshStandardMaterial({
      color: 0x38e8ff,
      emissive: 0x0e7490,
      emissiveIntensity: 1.05,
      roughness: 0.12,
      metalness: 0.25,
      transparent: true,
      opacity: 0.86
    });

    var bioBlossomMat = new THREE.MeshStandardMaterial({
      color: 0x7ef9ff,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.25,
      roughness: 0.3,
      metalness: 0.1
    });

    // -------------------------------------------------------------------------
    // 3. SHADERS GLSL (OCÉANO TURQUESA, SOL INTERNO, HALO, CASCADAS, BRUMA, ESPORAS)
    // -------------------------------------------------------------------------

    // 3A. Océano Turquesa Interior Luminoso
    var oceanUniforms = {
      uTime: { value: 0 },
      uSunPos: { value: new THREE.Vector3(0, baseY + 24, 0) }
    };
    shaderUniforms.push(oceanUniforms);

    var oceanMat = new THREE.ShaderMaterial({
      uniforms: oceanUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: [
        "uniform float uTime;",
        "varying vec2 vUv;",
        "varying vec3 vWorldPos;",
        "void main() {",
        "  vUv = uv;",
        "  vec3 p = position;",
        "  float dist = length(p.xy);",
        "  float wave = sin(p.x * 0.22 + uTime * 1.4) * cos(p.y * 0.19 - uTime * 1.1) * 0.18;",
        "  wave += sin(dist * 0.35 - uTime * 2.0) * 0.08;",
        "  p.z += wave;",
        "  vec4 wp = modelMatrix * vec4(p, 1.0);",
        "  vWorldPos = wp.xyz;",
        "  gl_Position = projectionMatrix * viewMatrix * wp;",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform float uTime;",
        "varying vec2 vUv;",
        "varying vec3 vWorldPos;",
        "float caustic(vec2 p, float t) {",
        "  float a = sin(p.x * 0.45 + t * 1.1 + sin(p.y * 0.35 - t * 0.8));",
        "  float b = cos(p.y * 0.48 - t * 0.9 + cos(p.x * 0.38 + t * 0.7));",
        "  float c = sin((p.x + p.y) * 0.32 + t * 1.3);",
        "  return pow(clamp((a * b + c) * 0.35 + 0.5, 0.0, 1.0), 3.0);",
        "}",
        "void main() {",
        "  vec2 centered = (vUv - 0.5) * 2.0;",
        "  float r = length(centered);",
        "  if (r > 1.0) discard;",
        "  float c1 = caustic(vWorldPos.xz * 0.42, uTime);",
        "  float c2 = caustic(vWorldPos.xz * 0.85 + vec2(4.2, -2.7), -uTime * 0.75);",
        "  float caus = clamp(c1 * 0.65 + c2 * 0.45, 0.0, 1.0);",
        "  vec3 deepCol = vec3(0.02, 0.16, 0.28);",
        "  vec3 turqCol = vec3(0.06, 0.62, 0.72);",
        "  vec3 glowCol = vec3(0.38, 0.96, 1.0);",
        "  vec3 sunRefl = vec3(1.0, 0.78, 0.36);",
        "  vec3 col = mix(deepCol, turqCol, clamp(0.35 + caus * 0.75, 0.0, 1.0));",
        "  col += glowCol * pow(caus, 2.2) * 0.55;",
        "  // Reflejo cálido del Sol Interno en el centro del mar",
        "  float sunGlow = exp(-r * r * 5.2);",
        "  float shimmer = 0.75 + 0.25 * sin(r * 24.0 - uTime * 2.6 + caus * 5.0);",
        "  col += sunRefl * sunGlow * shimmer * 0.68;",
        "  // Borde bioluminiscente cerca de las orillas de cristales",
        "  float shoreRing = smoothstep(0.45, 0.82, r) * (1.0 - smoothstep(0.82, 0.98, r));",
        "  col += vec3(0.18, 0.85, 0.95) * shoreRing * (0.28 + 0.22 * caus);",
        "  float alpha = (1.0 - smoothstep(0.78, 1.0, r)) * 0.86;",
        "  gl_FragColor = vec4(col, alpha);",
        "}"
      ].join("\n")
    });

    var oceanGeo = new THREE.PlaneGeometry(156, 156, 64, 64);
    var oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.rotation.x = -Math.PI * 0.5;
    oceanMesh.position.set(0, baseY + 0.45, 0);
    root.add(oceanMesh);

    // 3B. Núcleo del Sol Interno (Plasma Solar GLSL)
    var sunUniforms = {
      uTime: { value: 0 }
    };
    shaderUniforms.push(sunUniforms);

    var sunCoreMat = new THREE.ShaderMaterial({
      uniforms: sunUniforms,
      vertexShader: [
        "uniform float uTime;",
        "varying vec3 vNormal;",
        "varying vec3 vPos;",
        "varying vec3 vViewDir;",
        "void main() {",
        "  vec3 p = position;",
        "  float pulse = sin(p.x * 1.4 + uTime * 2.1) * cos(p.y * 1.4 - uTime * 1.7) * sin(p.z * 1.4 + uTime * 1.3);",
        "  p += normal * pulse * 0.14;",
        "  vPos = p;",
        "  vNormal = normalize(normalMatrix * normal);",
        "  vec4 mvPos = modelViewMatrix * vec4(p, 1.0);",
        "  vViewDir = normalize(-mvPos.xyz);",
        "  gl_Position = projectionMatrix * mvPos;",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform float uTime;",
        "varying vec3 vNormal;",
        "varying vec3 vPos;",
        "varying vec3 vViewDir;",
        "float plasma(vec3 p, float t) {",
        "  float v = 0.0;",
        "  v += sin(p.x * 1.1 + t * 1.3) * cos(p.y * 1.2 - t * 1.0);",
        "  v += sin(p.y * 2.1 + p.z * 1.9 + t * 1.8) * 0.55;",
        "  v += cos(p.z * 3.1 - p.x * 2.7 - t * 2.4) * 0.3;",
        "  return v * 0.5 + 0.5;",
        "}",
        "void main() {",
        "  float pl = plasma(vPos * 0.72, uTime);",
        "  float pl2 = plasma(vPos * 1.45 + vec3(2.3, -1.7, 3.1), -uTime * 0.85);",
        "  float mixVal = clamp(pl * 0.65 + pl2 * 0.45, 0.0, 1.0);",
        "  vec3 deepAmber = vec3(0.95, 0.34, 0.06);",
        "  vec3 warmGold = vec3(1.0, 0.74, 0.22);",
        "  vec3 whiteHot = vec3(1.0, 0.98, 0.86);",
        "  vec3 col = mix(deepAmber, warmGold, smoothstep(0.18, 0.65, mixVal));",
        "  col = mix(col, whiteHot, smoothstep(0.62, 0.96, mixVal));",
        "  float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 2.2);",
        "  col += vec3(1.0, 0.86, 0.45) * fresnel * 0.95;",
        "  gl_FragColor = vec4(col, 1.0);",
        "}"
      ].join("\n")
    });

    // 3C. Halo Aditivo del Sol Interno
    function createSolarHaloMaterial(colorHex, intensity, power) {
      var u = {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(colorHex) },
        uIntensity: { value: intensity },
        uPower: { value: power }
      };
      shaderUniforms.push(u);
      return new THREE.ShaderMaterial({
        uniforms: u,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        vertexShader: [
          "varying vec3 vNormal;",
          "varying vec3 vViewDir;",
          "void main() {",
          "  vNormal = normalize(normalMatrix * normal);",
          "  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);",
          "  vViewDir = normalize(-mvPos.xyz);",
          "  gl_Position = projectionMatrix * mvPos;",
          "}"
        ].join("\n"),
        fragmentShader: [
          "uniform float uTime;",
          "uniform vec3 uColor;",
          "uniform float uIntensity;",
          "uniform float uPower;",
          "varying vec3 vNormal;",
          "varying vec3 vViewDir;",
          "void main() {",
          "  float ndotv = clamp(dot(normalize(-vNormal), normalize(vViewDir)), 0.0, 1.0);",
          "  float glow = pow(ndotv, uPower);",
          "  float breathe = 0.92 + 0.08 * sin(uTime * 1.9);",
          "  gl_FragColor = vec4(uColor * uIntensity * breathe, glow * 0.78);",
          "}"
        ].join("\n")
      });
    }

    // 3D. Material GLSL de Cascadas Animadas
    var waterfallUniforms = {
      uTime: { value: 0 }
    };
    shaderUniforms.push(waterfallUniforms);

    var waterfallMat = new THREE.ShaderMaterial({
      uniforms: waterfallUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: [
        "uniform float uTime;",
        "varying vec2 vUv;",
        "void main() {",
        "  vUv = uv;",
        "  vec3 p = position;",
        "  // Curvatura natural de caída libre y ondulación suave",
        "  float fall = 1.0 - uv.y;",
        "  p.z += sin(uv.x * 6.2831 + uTime * 2.2) * 0.14 * fall;",
        "  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform float uTime;",
        "varying vec2 vUv;",
        "void main() {",
        "  float flow1 = sin(vUv.x * 26.0 + sin(vUv.y * 9.0 + uTime * 4.5)) * 0.5 + 0.5;",
        "  float flow2 = cos(vUv.x * 42.0 - vUv.y * 14.0 - uTime * 6.2) * 0.5 + 0.5;",
        "  float streaks = smoothstep(0.28, 0.86, flow1 * 0.6 + flow2 * 0.5);",
        "  float foam = smoothstep(0.65, 0.95, flow1 * flow2 + (1.0 - vUv.y) * 0.25);",
        "  vec3 aqua = vec3(0.22, 0.82, 0.95);",
        "  vec3 whiteFoam = vec3(0.88, 0.98, 1.0);",
        "  vec3 warmTint = vec3(1.0, 0.92, 0.75);",
        "  vec3 col = mix(aqua, whiteFoam, clamp(streaks * 0.65 + foam * 0.55, 0.0, 1.0));",
        "  col = mix(col, warmTint, 0.14 * vUv.y);",
        "  float edgeX = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));",
        "  float edgeY = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.92, 1.0, vUv.y));",
        "  float alpha = edgeX * edgeY * (0.48 + streaks * 0.36 + foam * 0.16);",
        "  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));",
        "}"
      ].join("\n")
    });

    // 3E. Material GLSL de Bruma Brillante en el Impacto de Cascadas
    var mistUniforms = {
      uTime: { value: 0 }
    };
    shaderUniforms.push(mistUniforms);

    var mistMat = new THREE.ShaderMaterial({
      uniforms: mistUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: [
        "varying vec2 vUv;",
        "void main() {",
        "  vUv = uv;",
        "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform float uTime;",
        "varying vec2 vUv;",
        "void main() {",
        "  vec2 c = (vUv - 0.5) * 2.0;",
        "  float r = length(c);",
        "  if (r > 1.0) discard;",
        "  float ang = atan(c.y, c.x);",
        "  float ripple = 0.5 + 0.5 * sin(r * 14.0 - uTime * 3.4 + sin(ang * 4.0) * 0.8);",
        "  float fade = pow(1.0 - r, 1.9);",
        "  vec3 col = mix(vec3(0.32, 0.88, 0.98), vec3(0.95, 0.98, 1.0), ripple * 0.65);",
        "  gl_FragColor = vec4(col, fade * (0.35 + ripple * 0.35));",
        "}"
      ].join("\n")
    });

    // -------------------------------------------------------------------------
    // 4. SOL INTERNO / NÚCLEO DORADO RADIANTE (y = baseY + 24)
    // -------------------------------------------------------------------------
    var sunGroup = new THREE.Group();
    sunGroup.position.set(0, baseY + 24, 0);
    root.add(sunGroup);

    var sunCore = new THREE.Mesh(new THREE.SphereGeometry(4.4, 44, 32), sunCoreMat);
    sunGroup.add(sunCore);

    var sunHaloInner = new THREE.Mesh(
      new THREE.SphereGeometry(7.2, 32, 24),
      createSolarHaloMaterial(0xffb84d, 1.25, 2.2)
    );
    sunGroup.add(sunHaloInner);

    var sunHaloOuter = new THREE.Mesh(
      new THREE.SphereGeometry(13.5, 28, 20),
      createSolarHaloMaterial(0xff8c2b, 0.65, 3.2)
    );
    sunGroup.add(sunHaloOuter);

    // Anillos sutiles de plasma solar girando suavemente alrededor del núcleo
    for (var sr = 0; sr < 2; sr++) {
      var ringGeo = new THREE.TorusGeometry(6.1 + sr * 1.8, 0.08 + sr * 0.03, 12, 64);
      var ringMat = new THREE.MeshBasicMaterial({
        color: sr === 0 ? 0xffd27d : 0xff9b42,
        transparent: true,
        opacity: sr === 0 ? 0.42 : 0.25,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      var ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI * (0.35 + sr * 0.22);
      ringMesh.rotation.y = sr * 1.1;
      sunGroup.add(ringMesh);
      sunOrbitRings.push({ mesh: ringMesh, speed: (sr === 0 ? 0.28 : -0.19) });
    }

    // Luz cálida principal del Sol Interno
    var sunLight = new THREE.PointLight(0xffbe6b, 4.4, 140, 1.25);
    sunLight.position.set(0, baseY + 24, 0);
    root.add(sunLight);

    // -------------------------------------------------------------------------
    // 5. GRAN ARCO NATURAL DE BÓVEDA CAVERNOSA CON VEGETACIÓN COLGANTE
    // -------------------------------------------------------------------------
    var vaultGroup = new THREE.Group();
    root.add(vaultGroup);

    // Arco principal monumental que enmarca el Sol Interno como cúpula hueca
    var mainArchPoints = [
      new THREE.Vector3(-56, baseY - 2, -16),
      new THREE.Vector3(-48, baseY + 24, -24),
      new THREE.Vector3(-28, baseY + 46, -30),
      new THREE.Vector3(0, baseY + 54, -32),
      new THREE.Vector3(28, baseY + 45, -28),
      new THREE.Vector3(48, baseY + 23, -20),
      new THREE.Vector3(56, baseY - 2, -12)
    ];
    var mainArchCurve = new THREE.CatmullRomCurve3(mainArchPoints);
    var mainArchGeo = new THREE.TubeGeometry(mainArchCurve, 56, 6.2, 14, false);
    sculptOrganic(mainArchGeo, {
      freq: 0.14,
      amp: 2.4,
      seedX: 3.1,
      seedY: 1.7,
      seedZ: -2.4,
      customFn: function (v, n) {
        // Estalactitas orgánicas colgando de la parte inferior del arco
        if (v.y > baseY + 18 && n < -0.15) {
          v.y -= Math.abs(n) * 3.4;
        }
      }
    });
    var mainArchMesh = new THREE.Mesh(mainArchGeo, rockWarmMat);
    vaultGroup.add(mainArchMesh);

    // Costilla secundaria de la bóveda cavernosa que abraza el flanco noreste-oeste
    var sideArchPoints = [
      new THREE.Vector3(-52, baseY - 1, 18),
      new THREE.Vector3(-46, baseY + 22, 6),
      new THREE.Vector3(-24, baseY + 44, -14),
      new THREE.Vector3(6, baseY + 52, -26),
      new THREE.Vector3(36, baseY + 38, -8),
      new THREE.Vector3(52, baseY + 14, 14),
      new THREE.Vector3(55, baseY - 2, 24)
    ];
    var sideArchCurve = new THREE.CatmullRomCurve3(sideArchPoints);
    var sideArchGeo = new THREE.TubeGeometry(sideArchCurve, 48, 4.3, 12, false);
    sculptOrganic(sideArchGeo, {
      freq: 0.16,
      amp: 1.9,
      seedX: -4.2,
      seedY: 2.9,
      seedZ: 5.1
    });
    var sideArchMesh = new THREE.Mesh(sideArchGeo, rockDarkMat);
    vaultGroup.add(sideArchMesh);

    // Pilares rocosos esculpidos anclando la bóveda al terreno
    var buttressCoords = [
      { x: -55, z: -15, r: 10.5, sy: 1.5 },
      { x: 55, z: -12, r: 10.2, sy: 1.45 },
      { x: -52, z: 18, r: 8.8, sy: 1.3 },
      { x: 54, z: 22, r: 9.0, sy: 1.35 }
    ];
    for (var bIdx = 0; bIdx < buttressCoords.length; bIdx++) {
      var bc = buttressCoords[bIdx];
      var bGeo = new THREE.IcosahedronGeometry(bc.r, 2);
      sculptOrganic(bGeo, {
        freq: 0.28,
        amp: 2.1,
        seedX: bIdx * 4.3,
        seedY: bIdx * 1.9,
        scaleY: bc.sy
      });
      var bMesh = new THREE.Mesh(bGeo, rockDarkMat);
      bMesh.position.set(bc.x, baseY + bc.r * 0.45, bc.z);
      vaultGroup.add(bMesh);
    }

    // Vegetación frondosa sobre la cresta del arco + 26 lianas colgantes orgánicas
    for (var vIdx = 0; vIdx < 26; vIdx++) {
      var t = 0.12 + (vIdx / 25) * 0.76;
      var pt = mainArchCurve.getPoint(t);

      // Copas frondosas en la parte superior del arco
      if (vIdx % 2 === 0) {
        var topBushGeo = new THREE.IcosahedronGeometry(2.8 + rng() * 2.4, 1);
        sculptOrganic(topBushGeo, {
          freq: 0.65,
          amp: 0.65,
          seedX: vIdx * 1.7,
          scaleY: 0.58
        });
        var topBush = new THREE.Mesh(topBushGeo, vIdx % 4 === 0 ? jungleLightMat : mossMat);
        topBush.position.set(
          pt.x + (rng() - 0.5) * 4.5,
          pt.y + 4.2 + rng() * 1.8,
          pt.z + (rng() - 0.5) * 4.5
        );
        vaultGroup.add(topBush);
      }

      // Lianas curvas colgantes bajo la bóveda
      var vineLen = 7.5 + rng() * 12.0;
      var vx = pt.x + (rng() - 0.5) * 6.0;
      var vy = pt.y - 3.6;
      var vz = pt.z + (rng() - 0.5) * 5.0;
      var vineCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(vx, vy, vz),
        new THREE.Vector3(vx + (rng() - 0.5) * 1.6, vy - vineLen * 0.36, vz + (rng() - 0.5) * 1.6),
        new THREE.Vector3(vx + (rng() - 0.5) * 2.2, vy - vineLen * 0.72, vz + (rng() - 0.5) * 2.0),
        new THREE.Vector3(vx + (rng() - 0.5) * 1.4, vy - vineLen, vz + (rng() - 0.5) * 1.4)
      ]);
      var vineGeo = new THREE.TubeGeometry(vineCurve, 12, 0.13 + rng() * 0.08, 5, false);
      vaultGroup.add(new THREE.Mesh(vineGeo, vineMat));

      // Brotes bioluminiscentes al final de algunas lianas
      if (vIdx % 3 === 0) {
        var tip = vineCurve.getPoint(1.0);
        var bloom = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), bioBlossomMat);
        bloom.position.copy(tip);
        vaultGroup.add(bloom);
      }
    }

    // -------------------------------------------------------------------------
    // 6. HELPERS ORGÁNICOS: ÁRBOLES FRONDOSOS, MINI-PALACIOS DORADOS Y CASCADAS
    // -------------------------------------------------------------------------

    function buildOrganicTree(scale, seedOffset) {
      var tree = new THREE.Group();
      var h = (3.4 + rng() * 2.2) * scale;

      // Tronco orgánico torneado con raíces acampanadas (LatheGeometry)
      var trunkPts = [
        new THREE.Vector2(0.46 * scale, 0),
        new THREE.Vector2(0.28 * scale, h * 0.25),
        new THREE.Vector2(0.22 * scale, h * 0.65),
        new THREE.Vector2(0.14 * scale, h)
      ];
      var trunkGeo = new THREE.LatheGeometry(trunkPts, 8);
      var trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.rotation.z = (rng() - 0.5) * 0.16;
      trunk.rotation.x = (rng() - 0.5) * 0.16;
      tree.add(trunk);

      // Copa tipo paraguas / selva tropical con 3 lóbulos esculpidos
      var canopyMatChoice = rng() > 0.45 ? jungleLightMat : jungleDeepMat;
      var mainR = (1.9 + rng() * 0.9) * scale;
      var mainCanopyGeo = new THREE.IcosahedronGeometry(mainR, 2);
      sculptOrganic(mainCanopyGeo, {
        freq: 0.9,
        amp: 0.36 * scale,
        seedX: seedOffset,
        seedY: seedOffset * 0.7,
        scaleY: 0.48
      });
      var mainCanopy = new THREE.Mesh(mainCanopyGeo, canopyMatChoice);
      mainCanopy.position.set(0, h + mainR * 0.12, 0);
      tree.add(mainCanopy);

      for (var c = 0; c < 2; c++) {
        var subR = mainR * (0.58 + rng() * 0.22);
        var subGeo = new THREE.IcosahedronGeometry(subR, 1);
        sculptOrganic(subGeo, {
          freq: 1.1,
          amp: 0.24 * scale,
          seedX: seedOffset + c * 3.1,
          scaleY: 0.52
        });
        var subMesh = new THREE.Mesh(subGeo, c === 0 ? mossMat : jungleLightMat);
        var ang = c * Math.PI + rng() * 1.4;
        subMesh.position.set(
          Math.cos(ang) * mainR * 0.58,
          h - 0.2 * scale + c * 0.32 * scale,
          Math.sin(ang) * mainR * 0.58
        );
        tree.add(subMesh);
      }

      return tree;
    }

    function buildGoldenSpireTower(radius, height) {
      var tower = new THREE.Group();
      // Perfil orgánico de torre élfica/dorada con cúpula de loto (LatheGeometry)
      var pts = [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(radius * 1.25, 0),
        new THREE.Vector2(radius * 1.05, height * 0.12),
        new THREE.Vector2(radius * 0.82, height * 0.22),
        new THREE.Vector2(radius * 0.74, height * 0.56),
        new THREE.Vector2(radius * 0.98, height * 0.63),
        new THREE.Vector2(radius * 0.88, height * 0.72),
        new THREE.Vector2(radius * 0.52, height * 0.84),
        new THREE.Vector2(radius * 0.16, height * 0.93),
        new THREE.Vector2(0.02, height)
      ];
      var towerGeo = new THREE.LatheGeometry(pts, 14);
      tower.add(new THREE.Mesh(towerGeo, goldStoneMat));

      // Anillo de luz cálida en la galería superior
      var galleryRing = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 0.84, radius * 0.11, 8, 18),
        warmWindowMat
      );
      galleryRing.rotation.x = Math.PI * 0.5;
      galleryRing.position.y = height * 0.62;
      tower.add(galleryRing);

      // Pináculo brillante en la cúspide
      var finial = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.2, 10, 10), goldBrightMat);
      finial.position.y = height * 0.97;
      tower.add(finial);

      return tower;
    }

    function buildMiniGoldenPalace(scale) {
      var palace = new THREE.Group();

      // Base circular escalonada (LatheGeometry, cero BoxGeometry)
      var basePts = [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(3.1 * scale, 0),
        new THREE.Vector2(2.85 * scale, 0.45 * scale),
        new THREE.Vector2(2.35 * scale, 0.55 * scale),
        new THREE.Vector2(2.15 * scale, 0.95 * scale),
        new THREE.Vector2(0.01, 0.95 * scale)
      ];
      palace.add(new THREE.Mesh(new THREE.LatheGeometry(basePts, 18), goldStoneMat));

      // Torre central con cúpula dorada
      var central = buildGoldenSpireTower(1.15 * scale, 5.4 * scale);
      central.position.y = 0.8 * scale;
      palace.add(central);

      // 4 torrecillas periféricas conectadas por arcos curvos
      for (var t = 0; t < 4; t++) {
        var ang = (t / 4) * Math.PI * 2 + 0.4;
        var tx = Math.cos(ang) * 2.05 * scale;
        var tz = Math.sin(ang) * 2.05 * scale;
        var miniTower = buildGoldenSpireTower(0.46 * scale, 3.1 * scale);
        miniTower.position.set(tx, 0.55 * scale, tz);
        palace.add(miniTower);

        // Arco curvo elegante hacia el centro
        var archCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(tx, 1.5 * scale, tz),
          new THREE.Vector3(tx * 0.5, 2.35 * scale, tz * 0.5),
          new THREE.Vector3(0, 1.8 * scale, 0)
        ]);
        var archMesh = new THREE.Mesh(
          new THREE.TubeGeometry(archCurve, 10, 0.1 * scale, 6, false),
          goldBrightMat
        );
        palace.add(archMesh);
      }

      return palace;
    }

    function createWaterfallCurtain(startPos, dropHeight, width, outwardDir) {
      var wfGroup = new THREE.Group();
      var wfGeo = new THREE.PlaneGeometry(width, dropHeight, 10, 24);
      var pos = wfGeo.attributes.position;
      for (var i = 0; i < pos.count; i++) {
        var py = pos.getY(i);
        var normY = (py + dropHeight * 0.5) / dropHeight; // 1 arriba, 0 abajo
        var curveOut = Math.sin((1.0 - normY) * Math.PI * 0.5) * 2.4;
        var spread = 1.0 + (1.0 - normY) * 0.42;
        pos.setX(i, pos.getX(i) * spread);
        pos.setZ(i, pos.getZ(i) + curveOut);
      }
      pos.needsUpdate = true;
      wfGeo.computeVertexNormals();

      var wfMesh = new THREE.Mesh(wfGeo, waterfallMat);
      wfMesh.position.set(startPos.x, startPos.y - dropHeight * 0.5, startPos.z);
      wfMesh.rotation.y = Math.atan2(outwardDir.x, outwardDir.z);
      wfGroup.add(wfMesh);

      // Disco de bruma brillante en el impacto sobre el mar turquesa
      var splashX = startPos.x + outwardDir.x * 2.4;
      var splashZ = startPos.z + outwardDir.z * 2.4;
      var mistDisc = new THREE.Mesh(new THREE.PlaneGeometry(width * 3.1, width * 3.1), mistMat);
      mistDisc.rotation.x = -Math.PI * 0.5;
      mistDisc.position.set(splashX, baseY + 0.62, splashZ);
      wfGroup.add(mistDisc);

      // Nube de vapor vertical suave sobre la salpicadura
      var mistPuff = new THREE.Mesh(
        new THREE.SphereGeometry(width * 0.95, 14, 10),
        new THREE.MeshBasicMaterial({
          color: 0xa6f3ff,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      mistPuff.scale.set(1.25, 0.55, 1.25);
      mistPuff.position.set(splashX, baseY + 1.15, splashZ);
      wfGroup.add(mistPuff);

      return wfGroup;
    }

    // -------------------------------------------------------------------------
    // 7. 6 ISLAS SELVÁTICAS FLOTANTES CON CASCADAS ANIMADAS Y PUENTES COLGANTES
    // -------------------------------------------------------------------------
    var islandSpecs = [
      { x: -23, y: baseY + 24, z: -13, r: 8.8, hasPalace: true, palaceScale: 0.95, trees: 7, waterfalls: 2 },
      { x: 24, y: baseY + 26, z: -11, r: 8.4, hasPalace: true, palaceScale: 0.88, trees: 6, waterfalls: 2 },
      { x: -29, y: baseY + 17, z: 12, r: 7.4, hasPalace: true, palaceScale: 0.68, trees: 6, waterfalls: 1 },
      { x: 28, y: baseY + 19, z: 13, r: 7.8, hasPalace: true, palaceScale: 0.72, trees: 6, waterfalls: 1 },
      { x: -13, y: baseY + 13, z: 25, r: 6.2, hasPalace: false, palaceScale: 0, trees: 5, waterfalls: 1 },
      { x: 3, y: baseY + 28, z: -24, r: 7.2, hasPalace: true, palaceScale: 0.76, trees: 5, waterfalls: 1 }
    ];

    var islandAnchors = [];

    for (var iIdx = 0; iIdx < islandSpecs.length; iIdx++) {
      var sp = islandSpecs[iIdx];
      var isleGroup = new THREE.Group();
      isleGroup.position.set(sp.x, sp.y, sp.z);
      root.add(isleGroup);

      // Cuerpo rocoso invertido esculpido (cono orgánico con estalactitas debajo y meseta arriba)
      var rockGeo = new THREE.IcosahedronGeometry(sp.r, 3);
      sculptOrganic(rockGeo, {
        freq: 0.34,
        amp: sp.r * 0.22,
        seedX: iIdx * 7.1,
        seedY: iIdx * 3.7,
        seedZ: iIdx * 5.3,
        customFn: function (v, n) {
          if (v.y > 0) {
            // Meseta selvática superior suave
            v.y = v.y * 0.24 + Math.max(0, n) * 0.45;
          } else {
            // Peñasco invertido afilado hacia abajo
            var depthRatio = Math.min(1.0, Math.abs(v.y) / sp.r);
            var taper = Math.max(0.14, 1.0 - depthRatio * 0.82);
            v.x *= taper;
            v.z *= taper;
            v.y *= 1.48;
          }
        }
      });
      var isleRock = new THREE.Mesh(rockGeo, iIdx % 2 === 0 ? rockWarmMat : rockDarkMat);
      isleGroup.add(isleRock);

      // Manto de musgo y hierba selvática coronando la isla
      var capGeo = new THREE.IcosahedronGeometry(sp.r * 0.96, 2);
      sculptOrganic(capGeo, {
        freq: 0.42,
        amp: 0.55,
        seedX: iIdx * 9.3,
        scaleY: 0.19
      });
      var capMesh = new THREE.Mesh(capGeo, mossMat);
      capMesh.position.y = sp.r * 0.14;
      isleGroup.add(capMesh);

      // Manantial turquesa luminoso en la cima de la isla
      var springPool = new THREE.Mesh(
        new THREE.CircleGeometry(sp.r * 0.32, 20),
        new THREE.MeshBasicMaterial({
          color: 0x3ee8ff,
          transparent: true,
          opacity: 0.78
        })
      );
      springPool.rotation.x = -Math.PI * 0.5;
      springPool.position.set(0, sp.r * 0.26, 0);
      isleGroup.add(springPool);

      // Fragmentos rocosos flotantes orbitando debajo de la punta
      for (var sh = 0; sh < 3; sh++) {
        var shGeo = new THREE.IcosahedronGeometry(0.85 + rng() * 0.8, 1);
        sculptOrganic(shGeo, { freq: 0.9, amp: 0.35, seedX: sh * 4.1 + iIdx });
        var shMesh = new THREE.Mesh(shGeo, rockDarkMat);
        var shAng = (sh / 3) * Math.PI * 2 + iIdx;
        shMesh.position.set(
          Math.cos(shAng) * (sp.r * 0.38),
          -sp.r * (1.28 + rng() * 0.45),
          Math.sin(shAng) * (sp.r * 0.38)
        );
        isleGroup.add(shMesh);
      }

      // Mini-palacio dorado en las islas principales
      if (sp.hasPalace) {
        var palace = buildMiniGoldenPalace(sp.palaceScale);
        palace.position.set(0, sp.r * 0.22, 0);
        palace.rotation.y = rng() * Math.PI * 2;
        isleGroup.add(palace);
      }

      // Árboles frondosos orgánicos alrededor del borde
      for (var tr = 0; tr < sp.trees; tr++) {
        var tAng = (tr / sp.trees) * Math.PI * 2 + rng() * 0.5;
        var tRad = sp.r * (sp.hasPalace ? 0.56 + rng() * 0.26 : 0.22 + rng() * 0.56);
        var tree = buildOrganicTree(0.75 + rng() * 0.45, iIdx * 13 + tr * 3.7);
        tree.position.set(Math.cos(tAng) * tRad, sp.r * 0.2, Math.sin(tAng) * tRad);
        isleGroup.add(tree);
      }

      // Lianas colgando del borde inferior de cada isla
      for (var lv = 0; lv < 4; lv++) {
        var lvAng = (lv / 4) * Math.PI * 2 + rng() * 0.8;
        var lx = Math.cos(lvAng) * sp.r * 0.78;
        var lz = Math.sin(lvAng) * sp.r * 0.78;
        var lLen = 4.5 + rng() * 5.5;
        var lCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(lx, 0, lz),
          new THREE.Vector3(lx * 0.94, -lLen * 0.5, lz * 0.94),
          new THREE.Vector3(lx * 0.88 + (rng() - 0.5), -lLen, lz * 0.88 + (rng() - 0.5))
        ]);
        isleGroup.add(new THREE.Mesh(new THREE.TubeGeometry(lCurve, 8, 0.08, 5, false), vineMat));
      }

      // Cascadas GLSL cayendo desde el borde de la isla hasta el océano interior
      var toCenter = new THREE.Vector3(-sp.x, 0, -sp.z).normalize();
      for (var wf = 0; wf < sp.waterfalls; wf++) {
        var wfAngleOffset = wf === 0 ? 0 : (wf % 2 === 1 ? 0.85 : -0.85);
        var dir = toCenter.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), wfAngleOffset);
        var startWorld = new THREE.Vector3(
          sp.x + dir.x * (sp.r * 0.86),
          sp.y + sp.r * 0.12,
          sp.z + dir.z * (sp.r * 0.86)
        );
        var dropH = Math.max(4.0, startWorld.y - (baseY + 0.35));
        var wfWidth = 2.0 + rng() * 1.4;
        var waterfall = createWaterfallCurtain(startWorld, dropH, wfWidth, dir);
        root.add(waterfall);
      }

      islandAnchors.push(new THREE.Vector3(sp.x, sp.y + sp.r * 0.2, sp.z));
      floatingIslands.push({
        group: isleGroup,
        baseY: sp.y,
        phase: iIdx * 1.15,
        amp: 0.38 + (iIdx % 3) * 0.12,
        speed: 0.65 + (iIdx % 2) * 0.18
      });
    }

    // 2 Cascadas altas desde la bóveda cavernosa hacia el mar
    var archWfTs = [0.24, 0.76];
    for (var aw = 0; aw < archWfTs.length; aw++) {
      var aPt = mainArchCurve.getPoint(archWfTs[aw]);
      var aDir = new THREE.Vector3(-aPt.x, 0, -aPt.z).normalize();
      var aStart = new THREE.Vector3(aPt.x, aPt.y - 2.5, aPt.z);
      var aDrop = Math.max(10, aStart.y - (baseY + 0.35));
      root.add(createWaterfallCurtain(aStart, aDrop, 3.2, aDir));
    }

    // 4 Puentes Colgantes Curvos (CatmullRomCurve3 + TubeGeometry) entre islas
    var bridgePairs = [
      [0, 5],
      [5, 1],
      [0, 2],
      [1, 3]
    ];
    for (var bp = 0; bp < bridgePairs.length; bp++) {
      var pA = islandAnchors[bridgePairs[bp][0]];
      var pB = islandAnchors[bridgePairs[bp][1]];
      var dirAB = new THREE.Vector3().subVectors(pB, pA);
      var distAB = dirAB.length();
      var normAB = dirAB.clone().normalize();
      var rA = islandSpecs[bridgePairs[bp][0]].r * 0.82;
      var rB = islandSpecs[bridgePairs[bp][1]].r * 0.82;

      var startP = pA.clone().addScaledVector(normAB, rA);
      var endP = pB.clone().addScaledVector(normAB, -rB);
      var midP = startP.clone().lerp(endP, 0.5);
      midP.y -= Math.min(5.2, distAB * 0.16);

      var deckCurve = new THREE.CatmullRomCurve3([startP, midP, endP]);
      var deckMesh = new THREE.Mesh(
        new THREE.TubeGeometry(deckCurve, 26, 0.34, 7, false),
        bridgeRopeMat
      );
      deckMesh.scale.y = 0.42;
      root.add(deckMesh);

      // Barandales curvos con cuerdas colgantes y faroles dorados
      var sideVec = new THREE.Vector3(-normAB.z, 0, normAB.x).multiplyScalar(0.55);
      for (var s = -1; s <= 1; s += 2) {
        var rStart = startP.clone().addScaledVector(sideVec, s).add(new THREE.Vector3(0, 0.9, 0));
        var rMid = midP.clone().addScaledVector(sideVec, s).add(new THREE.Vector3(0, 0.72, 0));
        var rEnd = endP.clone().addScaledVector(sideVec, s).add(new THREE.Vector3(0, 0.9, 0));
        var railCurve = new THREE.CatmullRomCurve3([rStart, rMid, rEnd]);
        root.add(new THREE.Mesh(new THREE.TubeGeometry(railCurve, 22, 0.06, 5, false), goldStoneMat));
      }

      // Faroles cálidos colgando a lo largo del puente
      for (var l = 1; l <= 4; l++) {
        var lt = l / 5;
        var lPos = deckCurve.getPoint(lt);
        var lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), warmWindowMat);
        lantern.position.set(lPos.x, lPos.y + 0.82, lPos.z);
        root.add(lantern);
      }
    }

    // -------------------------------------------------------------------------
    // 8. 8 CÚMULOS DE CRISTALES BIOLUMINISCENTES Y TERRAZAS DORADAS JUNTO AL AGUA
    // -------------------------------------------------------------------------
    function createFacetedCrystalGeometry(radius, height) {
      // Cristal hexagonal afilado creado con LatheGeometry (6 caras)
      var pts = [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(radius * 0.92, 0),
        new THREE.Vector2(radius * 1.0, height * 0.18),
        new THREE.Vector2(radius * 0.86, height * 0.76),
        new THREE.Vector2(radius * 0.02, height)
      ];
      return new THREE.LatheGeometry(pts, 6);
    }

    var crystalClusterSpecs = [
      { angle: 0.25, radius: 44, palette: "amethyst" },
      { angle: 0.95, radius: 47, palette: "cyan" },
      { angle: 1.72, radius: 42, palette: "mixed" },
      { angle: 2.48, radius: 46, palette: "amethyst" },
      { angle: 3.25, radius: 45, palette: "cyan" },
      { angle: 4.02, radius: 48, palette: "mixed" },
      { angle: 4.82, radius: 43, palette: "amethyst" },
      { angle: 5.58, radius: 46, palette: "cyan" }
    ];

    for (var cIdx = 0; cIdx < crystalClusterSpecs.length; cIdx++) {
      var cs = crystalClusterSpecs[cIdx];
      var cx = Math.cos(cs.angle) * cs.radius;
      var cz = Math.sin(cs.angle) * cs.radius;
      var cy = Math.max(baseY + 0.1, hAt(cx, cz));

      var clusterGroup = new THREE.Group();
      clusterGroup.position.set(cx, cy, cz);
      root.add(clusterGroup);

      // Orilla rocosa esculpida de donde brotan los cristales
      var outcropGeo = new THREE.IcosahedronGeometry(5.6 + rng() * 2.2, 2);
      sculptOrganic(outcropGeo, {
        freq: 0.35,
        amp: 1.5,
        seedX: cIdx * 5.7,
        scaleY: 0.56
      });
      var outcrop = new THREE.Mesh(outcropGeo, rockDarkMat);
      outcrop.position.y = 0.6;
      clusterGroup.add(outcrop);

      // 8 a 10 agujas de cristal translúcido en abanico orgánico
      var shardCount = 8 + (cIdx % 3);
      for (var k = 0; k < shardCount; k++) {
        var isMain = k === 0;
        var crR = isMain ? 1.15 + rng() * 0.35 : 0.45 + rng() * 0.55;
        var crH = isMain ? 8.5 + rng() * 3.8 : 3.2 + rng() * 4.8;
        var matUse;
        if (cs.palette === "amethyst") {
          matUse = k % 4 === 0 ? cyanCrystalMat : amethystCrystalMat;
        } else if (cs.palette === "cyan") {
          matUse = k % 4 === 0 ? amethystCrystalMat : cyanCrystalMat;
        } else {
          matUse = k % 2 === 0 ? amethystCrystalMat : cyanCrystalMat;
        }

        var shard = new THREE.Mesh(createFacetedCrystalGeometry(crR, crH), matUse);
        var sAng = (k / shardCount) * Math.PI * 2 + rng() * 0.4;
        var sDist = isMain ? 0.4 : 1.4 + rng() * 2.6;
        shard.position.set(Math.cos(sAng) * sDist, 0.8, Math.sin(sAng) * sDist);
        shard.rotation.x = (rng() - 0.5) * (isMain ? 0.25 : 0.72);
        shard.rotation.z = (rng() - 0.5) * (isMain ? 0.25 : 0.72);
        shard.rotation.y = rng() * Math.PI;
        clusterGroup.add(shard);
      }

      // Halo suave en la base del cúmulo de cristales
      var crystalGlow = new THREE.Mesh(
        new THREE.SphereGeometry(4.2, 14, 12),
        new THREE.MeshBasicMaterial({
          color: cs.palette === "cyan" ? 0x22d3ee : 0xa855f7,
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      crystalGlow.position.y = 3.2;
      clusterGroup.add(crystalGlow);
      pulsingCrystals.push({ mesh: crystalGlow, phase: cIdx * 0.9, baseOpacity: 0.16 });
    }

    // 3 Luces suaves bioluminiscentes para bañar las cavernas de cristales y el agua
    var bioLightSpecs = [
      { angle: 0.45, r: 42, color: 0xb666ff, intensity: 2.3 },
      { angle: 2.55, r: 42, color: 0x22d3ee, intensity: 2.4 },
      { angle: 4.65, r: 42, color: 0x9b5de5, intensity: 2.2 }
    ];
    for (var bl = 0; bl < bioLightSpecs.length; bl++) {
      var bls = bioLightSpecs[bl];
      var pLight = new THREE.PointLight(bls.color, bls.intensity, 62, 1.5);
      pLight.position.set(Math.cos(bls.angle) * bls.r, baseY + 8.5, Math.sin(bls.angle) * bls.r);
      root.add(pLight);
    }

    // Terrazas de Ciudad Dorada junto al agua (3 calas luminosas estilo imágenes 1 y 3)
    var terraceSpecs = [
      { angle: 0.62, r: 35, scale: 1.05 },
      { angle: 2.12, r: 34, scale: 0.92 },
      { angle: 3.72, r: 36, scale: 0.98 }
    ];

    for (var tc = 0; tc < terraceSpecs.length; tc++) {
      var ts = terraceSpecs[tc];
      var tx = Math.cos(ts.angle) * ts.r;
      var tz = Math.sin(ts.angle) * ts.r;
      var ty = baseY + 0.5;

      var cityGroup = new THREE.Group();
      cityGroup.position.set(tx, ty, tz);
      cityGroup.lookAt(0, ty, 0);
      root.add(cityGroup);

      // 3 niveles escalonados orgánicos en semiluna (LatheGeometry parcial)
      for (var tier = 0; tier < 3; tier++) {
        var trRad = (9.5 - tier * 2.2) * ts.scale;
        var tierH = 1.45 * ts.scale;
        var tierPts = [
          new THREE.Vector2(trRad * 0.72, 0),
          new THREE.Vector2(trRad, 0),
          new THREE.Vector2(trRad * 0.96, tierH),
          new THREE.Vector2(trRad * 0.72, tierH)
        ];
        var tierGeo = new THREE.LatheGeometry(tierPts, 18, -Math.PI * 0.55, Math.PI * 1.1);
        var tierMesh = new THREE.Mesh(tierGeo, goldStoneMat);
        tierMesh.position.y = tier * tierH * 0.92;
        cityGroup.add(tierMesh);

        // Franja de ventanas doradas iluminadas a lo largo de cada terraza
        var glowBand = new THREE.Mesh(
          new THREE.TorusGeometry(trRad * 0.97, 0.14 * ts.scale, 6, 20, Math.PI * 1.05),
          warmWindowMat
        );
        glowBand.rotation.x = Math.PI * 0.5;
        glowBand.rotation.z = -Math.PI * 0.025;
        glowBand.position.y = tier * tierH * 0.92 + tierH * 0.58;
        cityGroup.add(glowBand);
      }

      // Agujas doradas elegantes coronando las terrazas
      var spireOffsets = [
        { x: 0, z: -2.2, r: 1.05, h: 7.4, y: 3.6 },
        { x: -3.8, z: -1.2, r: 0.65, h: 5.2, y: 2.3 },
        { x: 3.8, z: -1.2, r: 0.65, h: 5.0, y: 2.3 },
        { x: -6.4, z: 0.6, r: 0.48, h: 3.6, y: 1.2 },
        { x: 6.4, z: 0.6, r: 0.48, h: 3.6, y: 1.2 }
      ];
      for (var spI = 0; spI < spireOffsets.length; spI++) {
        var so = spireOffsets[spI];
        var spTower = buildGoldenSpireTower(so.r * ts.scale, so.h * ts.scale);
        spTower.position.set(so.x * ts.scale, so.y * ts.scale, so.z * ts.scale);
        cityGroup.add(spTower);
      }

      // Barcas doradas orgánicas flotando frente a la terraza
      var boatGroup = new THREE.Group();
      var hullGeo = new THREE.SphereGeometry(1.15, 14, 10, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52);
      hullGeo.scale(0.55, 0.55, 1.85);
      boatGroup.add(new THREE.Mesh(hullGeo, goldStoneMat));
      var boatLantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), warmWindowMat);
      boatLantern.position.set(0, 0.52, 1.35);
      boatGroup.add(boatLantern);

      var bOrbitR = ts.r - 11.5;
      var bAngle = ts.angle + 0.12;
      boatGroup.position.set(Math.cos(bAngle) * bOrbitR, baseY + 0.62, Math.sin(bAngle) * bOrbitR);
      root.add(boatGroup);
      driftingBoats.push({
        group: boatGroup,
        radius: bOrbitR,
        baseAngle: bAngle,
        speed: 0.055 + tc * 0.014,
        phase: tc * 2.1
      });
    }

    // -------------------------------------------------------------------------
    // 9. FAUNA MÍTICA VIVA: 3 BALLENAS VOLADORAS GIGANTES (LatheGeometry + COLA ARTICULADA)
    // -------------------------------------------------------------------------
    var whaleBodyMat = new THREE.MeshStandardMaterial({
      color: 0x264866,
      roughness: 0.34,
      metalness: 0.18,
      emissive: 0x0a2538,
      emissiveIntensity: 0.45
    });

    var whaleBellyMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      roughness: 0.3,
      metalness: 0.15,
      emissive: 0x164e63,
      emissiveIntensity: 0.6
    });

    function buildFlyingWhale(scale) {
      var whale = new THREE.Group();

      // Cuerpo orgánico hidrodinámico (LatheGeometry rotado a lo largo del eje +Z)
      var profile = [
        new THREE.Vector2(0.02, 5.4),
        new THREE.Vector2(0.95, 4.9),
        new THREE.Vector2(1.55, 3.8),
        new THREE.Vector2(1.78, 2.2),
        new THREE.Vector2(1.68, 0.5),
        new THREE.Vector2(1.32, -1.4),
        new THREE.Vector2(0.84, -3.2),
        new THREE.Vector2(0.42, -4.6)
      ];
      var bodyGeo = new THREE.LatheGeometry(profile, 22);
      bodyGeo.rotateX(Math.PI * 0.5);
      bodyGeo.scale(0.88 * scale, 0.74 * scale, 1.0 * scale);
      var bodyMesh = new THREE.Mesh(bodyGeo, whaleBodyMat);
      whale.add(bodyMesh);

      // Puntos bioluminiscentes a lo largo de los costados de la ballena
      for (var sp = 0; sp < 6; sp++) {
        var zPos = (2.6 - sp * 1.15) * scale;
        var latX = (1.32 - Math.abs(sp - 1.5) * 0.18) * scale;
        for (var side = -1; side <= 1; side += 2) {
          var spot = new THREE.Mesh(new THREE.SphereGeometry(0.14 * scale, 8, 8), bioBlossomMat);
          spot.position.set(side * latX, 0.08 * scale, zPos);
          whale.add(spot);
        }
      }

      // Aletas pectorales amplias y elegantes (articuladas)
      var finGeo = new THREE.SphereGeometry(1.0, 14, 10);
      finGeo.scale(2.8 * scale, 0.14 * scale, 0.85 * scale);
      // Desplazar pivote hacia la base del hombro
      finGeo.translate(2.1 * scale, 0, -0.35 * scale);

      var leftFinPivot = new THREE.Group();
      leftFinPivot.position.set(1.1 * scale, -0.32 * scale, 1.35 * scale);
      leftFinPivot.add(new THREE.Mesh(finGeo, whaleBellyMat));
      whale.add(leftFinPivot);

      var rightFinGeo = new THREE.SphereGeometry(1.0, 14, 10);
      rightFinGeo.scale(2.8 * scale, 0.14 * scale, 0.85 * scale);
      rightFinGeo.translate(-2.1 * scale, 0, -0.35 * scale);
      var rightFinPivot = new THREE.Group();
      rightFinPivot.position.set(-1.1 * scale, -0.32 * scale, 1.35 * scale);
      rightFinPivot.add(new THREE.Mesh(rightFinGeo, whaleBellyMat));
      whale.add(rightFinPivot);

      // Cola articulada en 2 segmentos + aleta caudal en media luna
      var tailSeg1 = new THREE.Group();
      tailSeg1.position.set(0, 0, -4.4 * scale);
      whale.add(tailSeg1);

      var peduncleGeo = new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.44 * scale, 0),
          new THREE.Vector2(0.28 * scale, 2.2 * scale)
        ],
        12
      );
      peduncleGeo.rotateX(-Math.PI * 0.5);
      tailSeg1.add(new THREE.Mesh(peduncleGeo, whaleBodyMat));

      var tailSeg2 = new THREE.Group();
      tailSeg2.position.set(0, 0, -2.1 * scale);
      tailSeg1.add(tailSeg2);

      // Aleta caudal en media luna (2 lóbulos curvos orgánicos)
      for (var fl = -1; fl <= 1; fl += 2) {
        var flukeGeo = new THREE.SphereGeometry(1.0, 12, 8);
        flukeGeo.scale(1.85 * scale, 0.11 * scale, 0.72 * scale);
        var fluke = new THREE.Mesh(flukeGeo, whaleBellyMat);
        fluke.position.set(fl * 1.45 * scale, 0, -0.45 * scale);
        fluke.rotation.y = fl * 0.36;
        tailSeg2.add(fluke);
      }

      return {
        group: whale,
        leftFin: leftFinPivot,
        rightFin: rightFinPivot,
        tailSeg1: tailSeg1,
        tailSeg2: tailSeg2
      };
    }

    var whaleOrbitSpecs = [
      { rx: 19, rz: 15, y: baseY + 21, speed: 0.14, phase: 0.0, scale: 1.15, dir: 1 },
      { rx: 27, rz: 21, y: baseY + 30, speed: 0.11, phase: 2.2, scale: 0.95, dir: -1 },
      { rx: 14, rz: 18, y: baseY + 13.5, speed: 0.16, phase: 4.3, scale: 0.82, dir: 1 }
    ];

    for (var wIdx = 0; wIdx < whaleOrbitSpecs.length; wIdx++) {
      var ws = whaleOrbitSpecs[wIdx];
      var whaleRig = buildFlyingWhale(ws.scale);
      root.add(whaleRig.group);
      flyingWhales.push({
        rig: whaleRig,
        rx: ws.rx,
        rz: ws.rz,
        y: ws.y,
        speed: ws.speed,
        phase: ws.phase,
        dir: ws.dir
      });
    }

    // -------------------------------------------------------------------------
    // 10. 3 DRAGONES / CRIATURAS ALADAS (CatmullRomCurve3 + TubeGeometry + ALAS)
    // -------------------------------------------------------------------------
    var dragonBodyMat = new THREE.MeshStandardMaterial({
      color: 0x6b3a2c,
      roughness: 0.45,
      metalness: 0.25,
      emissive: 0x2a0f08,
      emissiveIntensity: 0.4
    });

    var dragonWingMat = new THREE.MeshStandardMaterial({
      color: 0xc26d3a,
      roughness: 0.5,
      metalness: 0.15,
      emissive: 0x5c2309,
      emissiveIntensity: 0.38,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    });

    function buildDragon(scale) {
      var dragon = new THREE.Group();

      // Cuerpo serpentino elegante con cuello arqueado y cola látigo
      var spineCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.35 * scale, 2.8 * scale),
        new THREE.Vector3(0, 0.12 * scale, 1.4 * scale),
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -0.08 * scale, -1.8 * scale),
        new THREE.Vector3(0, 0.16 * scale, -3.6 * scale),
        new THREE.Vector3(0, -0.1 * scale, -5.2 * scale)
      ]);
      var spineGeo = new THREE.TubeGeometry(spineCurve, 26, 0.32 * scale, 9, false);
      // Afilar cola hacia atrás
      var sPos = spineGeo.attributes.position;
      for (var i = 0; i < sPos.count; i++) {
        var pz = sPos.getZ(i);
        if (pz < -0.5 * scale) {
          var t = Math.min(1.0, Math.abs(pz + 0.5 * scale) / (4.8 * scale));
          var shrink = Math.max(0.18, 1.0 - t * 0.82);
          sPos.setX(i, sPos.getX(i) * shrink);
          sPos.setY(i, sPos.getY(i) * shrink);
        }
      }
      sPos.needsUpdate = true;
      spineGeo.computeVertexNormals();
      dragon.add(new THREE.Mesh(spineGeo, dragonBodyMat));

      // Cabeza orgánica esculpida y cuernos curvos
      var headGeo = new THREE.IcosahedronGeometry(0.42 * scale, 1);
      headGeo.scale(0.85, 0.72, 1.55);
      var head = new THREE.Mesh(headGeo, dragonBodyMat);
      head.position.set(0, 0.42 * scale, 3.15 * scale);
      dragon.add(head);

      for (var hSide = -1; hSide <= 1; hSide += 2) {
        var hornCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(hSide * 0.2 * scale, 0.62 * scale, 2.95 * scale),
          new THREE.Vector3(hSide * 0.42 * scale, 0.95 * scale, 2.4 * scale),
          new THREE.Vector3(hSide * 0.52 * scale, 1.12 * scale, 1.85 * scale)
        ]);
        dragon.add(new THREE.Mesh(new THREE.TubeGeometry(hornCurve, 8, 0.06 * scale, 5, false), goldBrightMat));
      }

      // Alas articuladas (hueso curvo + membrana orgánica esculpida)
      function createWing(side) {
        var pivot = new THREE.Group();
        pivot.position.set(side * 0.28 * scale, 0.12 * scale, 0.6 * scale);

        var boneCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(side * 1.6 * scale, 0.45 * scale, 0.55 * scale),
          new THREE.Vector3(side * 3.4 * scale, 0.15 * scale, -0.35 * scale),
          new THREE.Vector3(side * 4.5 * scale, -0.22 * scale, -1.25 * scale)
        ]);
        pivot.add(new THREE.Mesh(new THREE.TubeGeometry(boneCurve, 12, 0.09 * scale, 6, false), dragonBodyMat));

        var wingShape = new THREE.Shape();
        wingShape.moveTo(0, 0);
        wingShape.quadraticCurveTo(side * 1.7 * scale, 0.85 * scale, side * 4.4 * scale, -1.1 * scale);
        wingShape.quadraticCurveTo(side * 2.8 * scale, -1.45 * scale, side * 1.9 * scale, -2.1 * scale);
        wingShape.quadraticCurveTo(side * 0.9 * scale, -1.55 * scale, 0, -1.9 * scale);
        wingShape.closePath();

        var memGeo = new THREE.ShapeGeometry(wingShape, 10);
        memGeo.rotateX(Math.PI * 0.5);
        pivot.add(new THREE.Mesh(memGeo, dragonWingMat));

        return pivot;
      }

      var leftWing = createWing(1);
      var rightWing = createWing(-1);
      dragon.add(leftWing);
      dragon.add(rightWing);

      return {
        group: dragon,
        leftWing: leftWing,
        rightWing: rightWing
      };
    }

    var dragonSpecs = [
      { rx: 32, rz: 24, y: baseY + 37, speed: 0.34, phase: 0.4, scale: 1.05, dir: 1 },
      { rx: 24, rz: 30, y: baseY + 42, speed: 0.29, phase: 2.6, scale: 0.92, dir: -1 },
      { rx: 36, rz: 19, y: baseY + 33, speed: 0.38, phase: 4.8, scale: 0.86, dir: 1 }
    ];

    for (var dIdx = 0; dIdx < dragonSpecs.length; dIdx++) {
      var ds = dragonSpecs[dIdx];
      var dragonRig = buildDragon(ds.scale);
      root.add(dragonRig.group);
      flyingDragons.push({
        rig: dragonRig,
        rx: ds.rx,
        rz: ds.rz,
        y: ds.y,
        speed: ds.speed,
        phase: ds.phase,
        dir: ds.dir
      });
    }

    // -------------------------------------------------------------------------
    // 11. 14 MEDUSAS BIOLUMINISCENTES FLOTANDO SOBRE EL MAR Y LAS CAVERNAS
    // -------------------------------------------------------------------------
    var jellyColors = [0x38f2ff, 0xc084fc, 0x67e8f9, 0xf472b6];

    function buildJellyfish(colorHex, scale) {
      var jGroup = new THREE.Group();

      // Campana orgánica translúcida (LatheGeometry)
      var bellPts = [
        new THREE.Vector2(0.01, 0.95 * scale),
        new THREE.Vector2(0.45 * scale, 0.88 * scale),
        new THREE.Vector2(0.92 * scale, 0.52 * scale),
        new THREE.Vector2(1.08 * scale, 0.1 * scale),
        new THREE.Vector2(0.95 * scale, -0.08 * scale)
      ];
      var bellMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.95,
        roughness: 0.2,
        metalness: 0.1,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide
      });
      var bell = new THREE.Mesh(new THREE.LatheGeometry(bellPts, 16), bellMat);
      jGroup.add(bell);

      // Núcleo brillante interior
      var core = new THREE.Mesh(
        new THREE.SphereGeometry(0.32 * scale, 10, 8),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.75,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      core.position.y = 0.35 * scale;
      jGroup.add(core);

      // 5 tentáculos ondulantes (CatmullRomCurve3 + TubeGeometry)
      var tentMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      for (var t = 0; t < 5; t++) {
        var tAng = (t / 5) * Math.PI * 2;
        var tx = Math.cos(tAng) * 0.46 * scale;
        var tz = Math.sin(tAng) * 0.46 * scale;
        var tLen = (2.1 + rng() * 1.4) * scale;
        var tCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(tx, 0.05 * scale, tz),
          new THREE.Vector3(tx * 1.15, -tLen * 0.35, tz * 0.85),
          new THREE.Vector3(tx * 0.75, -tLen * 0.7, tz * 1.2),
          new THREE.Vector3(tx * 1.05, -tLen, tz * 0.9)
        ]);
        jGroup.add(new THREE.Mesh(new THREE.TubeGeometry(tCurve, 10, 0.045 * scale, 4, false), tentMat));
      }

      return { group: jGroup, bell: bell };
    }

    for (var jIdx = 0; jIdx < 14; jIdx++) {
      var jAng = (jIdx / 14) * Math.PI * 2 + rng() * 0.3;
      var jRad = 14 + rng() * 26;
      var jY = baseY + 4.5 + rng() * 14.0;
      var jScale = 0.65 + rng() * 0.65;
      var jRig = buildJellyfish(jellyColors[jIdx % jellyColors.length], jScale);
      jRig.group.position.set(Math.cos(jAng) * jRad, jY, Math.sin(jAng) * jRad);
      root.add(jRig.group);

      jellyfishes.push({
        rig: jRig,
        baseX: jRig.group.position.x,
        baseY: jY,
        baseZ: jRig.group.position.z,
        phase: rng() * Math.PI * 2,
        speed: 0.75 + rng() * 0.55
      });
    }

    // -------------------------------------------------------------------------
    // 12. ESPORAS BIOLUMINISCENTES Y POLVO DORADO EN SUSPENSIÓN (GLSL Points)
    // -------------------------------------------------------------------------
    var sporeCount = 280;
    var sporePos = new Float32Array(sporeCount * 3);
    var sporeCol = new Float32Array(sporeCount * 3);
    var sporePhase = new Float32Array(sporeCount);
    var paletteColors = [
      new THREE.Color(0xffd27d),
      new THREE.Color(0x38f2ff),
      new THREE.Color(0xc084fc)
    ];

    for (var p = 0; p < sporeCount; p++) {
      var pAng = rng() * Math.PI * 2;
      var pRad = 5 + rng() * 52;
      sporePos[p * 3] = Math.cos(pAng) * pRad;
      sporePos[p * 3 + 1] = baseY + 2 + rng() * 44;
      sporePos[p * 3 + 2] = Math.sin(pAng) * pRad;

      var cChoice = paletteColors[p % 3];
      sporeCol[p * 3] = cChoice.r;
      sporeCol[p * 3 + 1] = cChoice.g;
      sporeCol[p * 3 + 2] = cChoice.b;
      sporePhase[p] = rng() * Math.PI * 2;
    }

    var sporeGeo = new THREE.BufferGeometry();
    sporeGeo.setAttribute("position", new THREE.BufferAttribute(sporePos, 3));
    sporeGeo.setAttribute("color", new THREE.BufferAttribute(sporeCol, 3));
    sporeGeo.setAttribute("aPhase", new THREE.BufferAttribute(sporePhase, 1));

    var sporeUniforms = { uTime: { value: 0 } };
    shaderUniforms.push(sporeUniforms);

    var sporeMat = new THREE.ShaderMaterial({
      uniforms: sporeUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      vertexShader: [
        "uniform float uTime;",
        "attribute float aPhase;",
        "varying vec3 vColor;",
        "varying float vAlpha;",
        "void main() {",
        "  vColor = color;",
        "  vec3 p = position;",
        "  p.y += sin(uTime * 0.45 + aPhase) * 1.4;",
        "  p.x += cos(uTime * 0.32 + aPhase * 1.3) * 0.9;",
        "  p.z += sin(uTime * 0.28 + aPhase * 0.9) * 0.9;",
        "  vAlpha = 0.45 + 0.55 * sin(uTime * 1.8 + aPhase * 2.0);",
        "  vec4 mvPos = modelViewMatrix * vec4(p, 1.0);",
        "  gl_PointSize = clamp(150.0 / max(-mvPos.z, 1.0), 2.0, 9.0);",
        "  gl_Position = projectionMatrix * mvPos;",
        "}"
      ].join("\n"),
      fragmentShader: [
        "varying vec3 vColor;",
        "varying float vAlpha;",
        "void main() {",
        "  float d = length(gl_PointCoord - vec2(0.5));",
        "  if (d > 0.5) discard;",
        "  float glow = pow(1.0 - d * 2.0, 2.0);",
        "  gl_FragColor = vec4(vColor, glow * vAlpha * 0.85);",
        "}"
      ].join("\n")
    });

    root.add(new THREE.Points(sporeGeo, sporeMat));

    // -------------------------------------------------------------------------
    // 13. BUCLE DE ANIMACIÓN VIVA (root.userData.update)
    // -------------------------------------------------------------------------
    var tmpNextPos = new THREE.Vector3();

    root.userData.update = function (elapsed, dt) {
      var t = Number.isFinite(elapsed) ? elapsed : 0;

      // 1. Actualizar todos los shaders GLSL (Sol, Océano, Cascadas, Bruma, Esporas)
      for (var u = 0; u < shaderUniforms.length; u++) {
        shaderUniforms[u].uTime.value = t;
      }

      // Rotación suave del Sol Interno y sus anillos de plasma
      sunCore.rotation.y = t * 0.14;
      for (var sr = 0; sr < sunOrbitRings.length; sr++) {
        sunOrbitRings[sr].mesh.rotation.z = t * sunOrbitRings[sr].speed;
      }

      // 2. Flotación orgánica suave de las 6 islas selváticas
      for (var i = 0; i < floatingIslands.length; i++) {
        var fi = floatingIslands[i];
        fi.group.position.y = fi.baseY + Math.sin(t * fi.speed + fi.phase) * fi.amp;
      }

      // 3. Pulso sutil de los cúmulos de cristales bioluminiscentes
      for (var c = 0; c < pulsingCrystals.length; c++) {
        var pc = pulsingCrystals[c];
        pc.mesh.material.opacity = pc.baseOpacity * (0.78 + 0.35 * Math.sin(t * 1.4 + pc.phase));
      }

      // 4. Barcas doradas deslizándose serenamente junto a las terrazas
      for (var b = 0; b < driftingBoats.length; b++) {
        var db = driftingBoats[b];
        var angB = db.baseAngle + Math.sin(t * db.speed + db.phase) * 0.38;
        var bx = Math.cos(angB) * db.radius;
        var bz = Math.sin(angB) * db.radius;
        db.group.position.set(bx, baseY + 0.62 + Math.sin(t * 1.8 + db.phase) * 0.08, bz);
        db.group.rotation.y = -angB + (Math.cos(t * db.speed + db.phase) >= 0 ? 0 : Math.PI);
      }

      // 5. 3 Ballenas Voladoras Gigantes nadando en la niebla alrededor del Sol Interno
      for (var w = 0; w < flyingWhales.length; w++) {
        var fw = flyingWhales[w];
        var angW = t * fw.speed * fw.dir + fw.phase;
        var nextAngW = angW + 0.06 * fw.dir;

        var wx = Math.cos(angW) * fw.rx;
        var wz = Math.sin(angW) * fw.rz;
        var wy = fw.y + Math.sin(t * 0.65 + fw.phase) * 2.2;

        tmpNextPos.set(
          Math.cos(nextAngW) * fw.rx,
          fw.y + Math.sin((t + 0.35) * 0.65 + fw.phase) * 2.2,
          Math.sin(nextAngW) * fw.rz
        );

        fw.rig.group.position.set(wx, wy, wz);
        fw.rig.group.lookAt(tmpNextPos);
        fw.rig.group.rotateZ(fw.dir * -0.14);

        // Ondulación articulada de cola y aletas pectorales
        var swimWave = t * 2.4 + fw.phase;
        fw.rig.tailSeg1.rotation.x = Math.sin(swimWave) * 0.24;
        fw.rig.tailSeg2.rotation.x = Math.sin(swimWave - 0.85) * 0.38;
        var finBeat = Math.sin(swimWave * 0.5) * 0.22;
        fw.rig.leftFin.rotation.z = finBeat;
        fw.rig.rightFin.rotation.z = -finBeat;
      }

      // 6. 3 Dragones / Criaturas Aladas batiendo alas en círculos altos
      for (var d = 0; d < flyingDragons.length; d++) {
        var fd = flyingDragons[d];
        var angD = t * fd.speed * fd.dir + fd.phase;
        var nextAngD = angD + 0.08 * fd.dir;

        var dx = Math.cos(angD) * fd.rx;
        var dz = Math.sin(angD) * fd.rz;
        var dy = fd.y + Math.sin(t * 1.1 + fd.phase) * 2.6;

        tmpNextPos.set(
          Math.cos(nextAngD) * fd.rx,
          fd.y + Math.sin((t + 0.22) * 1.1 + fd.phase) * 2.6,
          Math.sin(nextAngD) * fd.rz
        );

        fd.rig.group.position.set(dx, dy, dz);
        fd.rig.group.lookAt(tmpNextPos);
        fd.rig.group.rotateZ(fd.dir * -0.28);

        // Aleteo dinámico con cadencia orgánica
        var flap = Math.sin(t * 5.2 + fd.phase * 2.0) * 0.62;
        fd.rig.leftWing.rotation.z = flap;
        fd.rig.rightWing.rotation.z = -flap;
      }

      // 7. 14 Medusas bioluminiscentes pulsando y flotando suavemente
      for (var j = 0; j < jellyfishes.length; j++) {
        var jf = jellyfishes[j];
        var pulse = Math.sin(t * jf.speed * 2.2 + jf.phase);
        jf.rig.group.position.set(
          jf.baseX + Math.sin(t * 0.35 + jf.phase) * 1.1,
          jf.baseY + Math.sin(t * jf.speed + jf.phase) * 1.35,
          jf.baseZ + Math.cos(t * 0.32 + jf.phase) * 1.1
        );
        jf.rig.group.rotation.y = t * 0.25 + jf.phase;
        var radial = 1.0 + pulse * 0.14;
        var vertical = 1.0 - pulse * 0.12;
        jf.rig.bell.scale.set(radial, vertical, radial);
      }
    };
  };
})();
