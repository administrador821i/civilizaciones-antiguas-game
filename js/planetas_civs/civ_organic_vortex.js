(function () {
  "use strict";

  window.PlanetCivilizations = window.PlanetCivilizations || {};

  window.PlanetCivilizations["trappist-1-e"] = function (root, THREE, planet, getHeightAt) {
    if (!root || !THREE) return;

    // -------------------------------------------------------------------------
    // 1. DETERMINISTIC NOISE & ORGANIC SCULPTING UTILITIES (ZERO BoxGeometry)
    // -------------------------------------------------------------------------
    function safeHeight(x, z) {
      if (typeof getHeightAt === "function") {
        var h = getHeightAt(x, z);
        if (Number.isFinite(h)) return h;
      }
      return 0;
    }

    var baseY = safeHeight(0, 0);
    var waterY = baseY + 0.25;

    // Deterministic pseudo-random generator
    var rngSeed = 133791;
    function rand() {
      rngSeed = (rngSeed * 1664525 + 1013904223) >>> 0;
      return rngSeed / 4294967296;
    }
    function randRange(a, b) {
      return a + (b - a) * rand();
    }

    // Smooth 3D value noise & FBM for organic vertex sculpting
    function hash3(ix, iy, iz) {
      var n = Math.sin(ix * 127.1 + iy * 311.7 + iz * 74.7) * 43758.5453123;
      return n - Math.floor(n);
    }

    function noise3(x, y, z) {
      var ix = Math.floor(x);
      var iy = Math.floor(y);
      var iz = Math.floor(z);
      var fx = x - ix;
      var fy = y - iy;
      var fz = z - iz;
      var ux = fx * fx * (3 - 2 * fx);
      var uy = fy * fy * (3 - 2 * fy);
      var uz = fz * fz * (3 - 2 * fz);

      var n000 = hash3(ix, iy, iz);
      var n100 = hash3(ix + 1, iy, iz);
      var n010 = hash3(ix, iy + 1, iz);
      var n110 = hash3(ix + 1, iy + 1, iz);
      var n001 = hash3(ix, iy, iz + 1);
      var n101 = hash3(ix + 1, iy, iz + 1);
      var n011 = hash3(ix, iy + 1, iz + 1);
      var n111 = hash3(ix + 1, iy + 1, iz + 1);

      var nx00 = n000 + (n100 - n000) * ux;
      var nx10 = n010 + (n110 - n010) * ux;
      var nx01 = n001 + (n101 - n001) * ux;
      var nx11 = n011 + (n111 - n011) * ux;

      var nxy0 = nx00 + (nx10 - nx00) * uy;
      var nxy1 = nx01 + (nx11 - nx01) * uy;

      return nxy0 + (nxy1 - nxy0) * uz;
    }

    function fbm3(x, y, z, octaves) {
      var value = 0;
      var amp = 0.5;
      var freq = 1.0;
      var count = octaves || 4;
      for (var i = 0; i < count; i++) {
        value += amp * (noise3(x * freq, y * freq, z * freq) * 2 - 1);
        freq *= 2.04;
        amp *= 0.5;
      }
      return value;
    }

    // Displace geometry organically using 3D FBM + optional stratification & vertex coloring
    function sculptOrganicGeometry(geom, opts) {
      var o = opts || {};
      var freq = o.freq || 0.35;
      var amp = o.amp || 0.28;
      var seed = o.seed || 0;
      var scaleX = o.scaleX || 1;
      var scaleY = o.scaleY || 1;
      var scaleZ = o.scaleZ || 1;
      var flattenTop = o.flattenTop || 0;
      var flattenBottom = o.flattenBottom || 0;
      var strata = o.strata || 0;
      var ridged = !!o.ridged;

      var pos = geom.attributes.position;
      var colors = o.colorTop && o.colorBottom ? new Float32Array(pos.count * 3) : null;
      var cTop = o.colorTop ? new THREE.Color(o.colorTop) : null;
      var cMid = o.colorMid ? new THREE.Color(o.colorMid) : null;
      var cBot = o.colorBottom ? new THREE.Color(o.colorBottom) : null;
      var tmpColor = new THREE.Color();

      var minY = Infinity;
      var maxY = -Infinity;
      var i, x, y, z, n, len, disp;

      for (i = 0; i < pos.count; i++) {
        x = pos.getX(i);
        y = pos.getY(i);
        z = pos.getZ(i);

        len = Math.sqrt(x * x + y * y + z * z) || 1;
        var nx = x / len;
        var ny = y / len;
        var nz = z / len;

        n = fbm3(x * freq + seed, y * freq * 1.2 + seed * 0.7, z * freq - seed * 0.5, o.octaves || 4);
        if (ridged) {
          n = 1.0 - Math.abs(n) * 1.45;
        }
        disp = 1.0 + n * amp;

        if (strata > 0) {
          disp += Math.sin(y * strata + n * 2.2) * (amp * 0.22);
        }

        x = x * disp * scaleX;
        y = y * disp * scaleY;
        z = z * disp * scaleZ;

        if (flattenTop > 0 && ny > 0.35) {
          var tTop = Math.min(1, (ny - 0.35) / 0.65);
          y *= 1.0 - tTop * flattenTop;
        }
        if (flattenBottom > 0 && ny < -0.25) {
          var tBot = Math.min(1, (-ny - 0.25) / 0.75);
          y *= 1.0 - tBot * flattenBottom;
        }

        pos.setXYZ(i, x, y, z);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }

      if (colors) {
        var spanY = Math.max(0.001, maxY - minY);
        for (i = 0; i < pos.count; i++) {
          x = pos.getX(i);
          y = pos.getY(i);
          z = pos.getZ(i);
          var t = (y - minY) / spanY;
          var micro = fbm3(x * 0.6 + seed, y * 0.6, z * 0.6, 2) * 0.14;
          var tt = Math.max(0, Math.min(1, t + micro));
          if (cMid) {
            if (tt < 0.55) {
              tmpColor.copy(cBot).lerp(cMid, tt / 0.55);
            } else {
              tmpColor.copy(cMid).lerp(cTop, (tt - 0.55) / 0.45);
            }
          } else {
            tmpColor.copy(cBot).lerp(cTop, tt);
          }
          colors[i * 3] = tmpColor.r;
          colors[i * 3 + 1] = tmpColor.g;
          colors[i * 3 + 2] = tmpColor.b;
        }
        geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      }

      pos.needsUpdate = true;
      geom.computeVertexNormals();
      return geom;
    }

    // Create a tapered organic tube along a CatmullRomCurve3
    function createTaperedTube(points, tubularSegments, radialSegments, radiusFn) {
      var curve = new THREE.CatmullRomCurve3(points);
      var frames = curve.computeFrenetFrames(tubularSegments, false);
      var positions = [];
      var normals = [];
      var uvs = [];
      var indices = [];

      var P = new THREE.Vector3();
      var N = new THREE.Vector3();
      var B = new THREE.Vector3();
      var vertex = new THREE.Vector3();
      var normal = new THREE.Vector3();

      for (var i = 0; i <= tubularSegments; i++) {
        var u = i / tubularSegments;
        curve.getPointAt(u, P);
        N.copy(frames.normals[i]);
        B.copy(frames.binormals[i]);

        for (var j = 0; j <= radialSegments; j++) {
          var v = j / radialSegments;
          var theta = v * Math.PI * 2;
          var sin = Math.sin(theta);
          var cos = -Math.cos(theta);

          var r = typeof radiusFn === "function" ? radiusFn(u, theta, i, j) : radiusFn;
          normal.set(
            cos * N.x + sin * B.x,
            cos * N.y + sin * B.y,
            cos * N.z + sin * B.z
          ).normalize();

          vertex.copy(P).addScaledVector(normal, r);
          positions.push(vertex.x, vertex.y, vertex.z);
          normals.push(normal.x, normal.y, normal.z);
          uvs.push(u, v);
        }
      }

      var stride = radialSegments + 1;
      for (var seg = 0; seg < tubularSegments; seg++) {
        for (var rad = 0; rad < radialSegments; rad++) {
          var a = seg * stride + rad;
          var b = (seg + 1) * stride + rad;
          var c = (seg + 1) * stride + (rad + 1);
          var d = seg * stride + (rad + 1);
          indices.push(a, b, d);
          indices.push(b, c, d);
        }
      }

      var geom = new THREE.BufferGeometry();
      geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geom.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
      geom.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      geom.setIndex(indices);
      geom.computeVertexNormals();
      return geom;
    }

    // Master container for this civilization
    var civGroup = new THREE.Group();
    civGroup.name = "trappist-1-e-organic-vortex";
    root.add(civGroup);

    // Animation registries
    var shaderUniforms = [];
    var mantaControllers = [];
    var seaCreatureControllers = [];
    var herdControllers = [];
    var boatControllers = [];
    var vineMeshes = [];
    var mistSystems = [];
    var skyFlock = [];
    var vortexObjects = [];

    // -------------------------------------------------------------------------
    // 2. SHARED MATERIALS
    // -------------------------------------------------------------------------
    var rockMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.05
    });

    var citadelStoneMat = new THREE.MeshStandardMaterial({
      color: 0xc99a67,
      roughness: 0.68,
      metalness: 0.18
    });

    var goldenDomeMat = new THREE.MeshStandardMaterial({
      color: 0xf4c462,
      emissive: 0x543108,
      emissiveIntensity: 0.35,
      roughness: 0.28,
      metalness: 0.78
    });

    var warmLanternMat = new THREE.MeshBasicMaterial({
      color: 0xffd27d
    });

    var trunkMat = new THREE.MeshStandardMaterial({
      color: 0x4b3828,
      roughness: 0.92,
      metalness: 0.03
    });

    var vineMat = new THREE.MeshStandardMaterial({
      color: 0x3b6e38,
      roughness: 0.85,
      metalness: 0.02
    });

    var canopyMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.04
    });

    // Warm sunset accent light near the citadel & bay
    var citadelWarmLight = new THREE.PointLight(0xffb454, 2.2, 65, 1.5);
    citadelWarmLight.position.set(22, baseY + 11, -14);
    civGroup.add(citadelWarmLight);

    var bayBiolumLight = new THREE.PointLight(0x3ce8d5, 1.4, 48, 1.6);
    bayBiolumLight.position.set(-2, waterY + 4, -14);
    civGroup.add(bayBiolumLight);

    // -------------------------------------------------------------------------
    // 3. ELEMENT 1: GIANT LUMINOUS SPIRAL VORTEX IN THE SKY (y = baseY + 58)
    // -------------------------------------------------------------------------
    (function buildSkyVortex() {
      var vortexGroup = new THREE.Group();
      vortexGroup.position.set(2, baseY + 58, -32);
      vortexGroup.rotation.x = Math.PI * 0.36;
      vortexGroup.rotation.z = -0.12;
      civGroup.add(vortexGroup);

      // GLSL ShaderMaterial for giant swirling volumetric cloud spiral
      var vortexUniforms = {
        uTime: { value: 0 }
      };
      shaderUniforms.push(vortexUniforms);

      var vortexVert = [
        "varying vec2 vUv;",
        "varying vec3 vPos;",
        "void main() {",
        "  vUv = uv;",
        "  vec3 p = position;",
        "  float r = length(uv - 0.5) * 2.0;",
        "  p.z -= (1.0 - clamp(r, 0.0, 1.0)) * 7.5;",
        "  vPos = p;",
        "  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);",
        "}"
      ].join("\n");

      var vortexFrag = [
        "uniform float uTime;",
        "varying vec2 vUv;",
        "float hash21(vec2 p) {",
        "  p = fract(p * vec2(123.34, 456.21));",
        "  p += dot(p, p + 45.32);",
        "  return fract(p.x * p.y);",
        "}",
        "float noise2(vec2 p) {",
        "  vec2 i = floor(p);",
        "  vec2 f = fract(p);",
        "  vec2 u = f * f * (3.0 - 2.0 * f);",
        "  return mix(",
        "    mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),",
        "    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),",
        "    u.y",
        "  );",
        "}",
        "float fbm(vec2 p) {",
        "  float v = 0.0;",
        "  float a = 0.5;",
        "  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);",
        "  for (int i = 0; i < 5; i++) {",
        "    v += a * noise2(p);",
        "    p = rot * p * 2.02;",
        "    a *= 0.5;",
        "  }",
        "  return v;",
        "}",
        "void main() {",
        "  vec2 uv = (vUv - 0.5) * 2.0;",
        "  float r = length(uv);",
        "  if (r > 1.0) discard;",
        "  float angle = atan(uv.y, uv.x);",
        "  float swirl = angle + 4.8 * log(r + 0.08) - uTime * 0.22;",
        "  vec2 spiralCoord = vec2(cos(swirl), sin(swirl)) * (r * 3.4);",
        "  float n1 = fbm(spiralCoord * 1.5 + vec2(uTime * 0.04, -uTime * 0.03));",
        "  float n2 = fbm(spiralCoord * 3.2 - vec2(uTime * 0.06, uTime * 0.05));",
        "  float arms = 0.5 + 0.5 * sin(swirl * 3.0 + n1 * 3.6);",
        "  float cloudDensity = smoothstep(0.18, 0.88, arms * 0.62 + n1 * 0.48 + n2 * 0.22);",
        "  float eyeGlow = exp(-r * r * 14.0);",
        "  float edgeFade = smoothstep(1.0, 0.38, r);",
        "  vec3 deepIndigo = vec3(0.12, 0.20, 0.38);",
        "  vec3 silverBlue = vec3(0.56, 0.68, 0.84);",
        "  vec3 warmCream  = vec3(0.98, 0.92, 0.82);",
        "  vec3 sunsetGold = vec3(1.00, 0.74, 0.44);",
        "  vec3 col = mix(deepIndigo, silverBlue, smoothstep(0.15, 0.75, cloudDensity));",
        "  col = mix(col, warmCream, smoothstep(0.52, 0.96, cloudDensity + eyeGlow * 0.6));",
        "  float sunSide = smoothstep(-0.3, 0.9, uv.x - uv.y * 0.35);",
        "  col = mix(col, sunsetGold, sunSide * 0.34 * cloudDensity);",
        "  col += vec3(1.0, 0.95, 0.85) * eyeGlow * 0.75;",
        "  float alpha = clamp((cloudDensity * 0.88 + eyeGlow * 0.85) * edgeFade, 0.0, 0.95);",
        "  gl_FragColor = vec4(col, alpha);",
        "}"
      ].join("\n");

      var vortexMat = new THREE.ShaderMaterial({
        uniforms: vortexUniforms,
        vertexShader: vortexVert,
        fragmentShader: vortexFrag,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide
      });

      var vortexDisc = new THREE.Mesh(new THREE.PlaneGeometry(116, 116, 48, 48), vortexMat);
      vortexGroup.add(vortexDisc);

      // 3D volumetric spiral cloud ribbons beneath the vortex disc for true parallax depth
      var ribbonMat = new THREE.MeshBasicMaterial({
        color: 0xeaf2ff,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });

      for (var arm = 0; arm < 3; arm++) {
        var armPts = [];
        var baseAng = (arm * Math.PI * 2) / 3;
        for (var s = 0; s <= 28; s++) {
          var t = s / 28;
          var rad = 4.5 + t * 44;
          var ang = baseAng + t * Math.PI * 3.1;
          var zLift = -(1 - t) * 6.5 + Math.sin(t * Math.PI * 3) * 0.8;
          armPts.push(new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad, zLift));
        }
        var armGeom = createTaperedTube(armPts, 52, 7, function (u) {
          return Math.sin(u * Math.PI) * 2.2 + 0.25;
        });
        var armMesh = new THREE.Mesh(armGeom, ribbonMat);
        vortexGroup.add(armMesh);
        vortexObjects.push({ mesh: armMesh, speed: 0.08 + arm * 0.015 });
      }

      // Glowing atmospheric vortex eye core
      var eyeCore = new THREE.Mesh(
        new THREE.SphereGeometry(5.5, 20, 16),
        new THREE.MeshBasicMaterial({
          color: 0xfff3d8,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      eyeCore.position.set(0, 0, -7.2);
      vortexGroup.add(eyeCore);

      // Distant crescent moon & warm horizon sunset halo matching the reference sky
      var moonMesh = new THREE.Mesh(
        new THREE.SphereGeometry(2.1, 20, 16),
        new THREE.MeshBasicMaterial({ color: 0xdce8ff })
      );
      moonMesh.position.set(28, baseY + 48, -68);
      civGroup.add(moonMesh);

      var sunsetHalo = new THREE.Mesh(
        new THREE.SphereGeometry(6.5, 20, 16),
        new THREE.MeshBasicMaterial({
          color: 0xffb366,
          transparent: true,
          opacity: 0.35,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      sunsetHalo.position.set(44, baseY + 12, -74);
      civGroup.add(sunsetHalo);
    })();

    // -------------------------------------------------------------------------
    // 4. TURQUOISE BAY WATER (ANIMATED GLSL SHADER)
    // -------------------------------------------------------------------------
    (function buildTurquoiseBay() {
      var waterUniforms = {
        uTime: { value: 0 }
      };
      shaderUniforms.push(waterUniforms);

      var waterVert = [
        "uniform float uTime;",
        "varying vec2 vUv;",
        "varying vec3 vWorldPos;",
        "void main() {",
        "  vUv = uv;",
        "  vec3 p = position;",
        "  float w1 = sin(p.x * 0.28 + uTime * 1.4) * cos(p.y * 0.24 - uTime * 1.1);",
        "  float w2 = sin((p.x - p.y) * 0.45 + uTime * 2.1);",
        "  p.z += (w1 * 0.14 + w2 * 0.06);",
        "  vec4 wp = modelMatrix * vec4(p, 1.0);",
        "  vWorldPos = wp.xyz;",
        "  gl_Position = projectionMatrix * viewMatrix * wp;",
        "}"
      ].join("\n");

      var waterFrag = [
        "uniform float uTime;",
        "varying vec2 vUv;",
        "varying vec3 vWorldPos;",
        "void main() {",
        "  vec2 c = (vUv - 0.5) * 2.0;",
        "  float r = length(c);",
        "  if (r > 1.0) discard;",
        "  float r1 = sin(vWorldPos.x * 0.75 + uTime * 1.8) * cos(vWorldPos.z * 0.65 - uTime * 1.5);",
        "  float r2 = sin(vWorldPos.x * 1.9 - vWorldPos.z * 1.6 + uTime * 2.6);",
        "  float shimmer = smoothstep(0.55, 1.0, r1 * 0.5 + r2 * 0.5);",
        "  vec3 deepTeal = vec3(0.05, 0.34, 0.46);",
        "  vec3 brightTurquoise = vec3(0.14, 0.68, 0.74);",
        "  vec3 goldSun = vec3(1.0, 0.78, 0.46);",
        "  vec3 col = mix(brightTurquoise, deepTeal, smoothstep(0.12, 0.85, r));",
        "  col += vec3(0.28, 0.55, 0.58) * shimmer * 0.42;",
        "  float sunPath = exp(-pow((vWorldPos.x - 17.0) * 0.09, 2.0)) * smoothstep(-2.0, -32.0, vWorldPos.z);",
        "  col = mix(col, goldSun, clamp(sunPath * (0.35 + shimmer * 0.55), 0.0, 0.72));",
        "  float foamEdge = smoothstep(0.76, 0.96, r) * (0.45 + 0.55 * sin(r * 26.0 - uTime * 2.4));",
        "  col = mix(col, vec3(0.88, 0.98, 0.99), foamEdge * 0.5);",
        "  float alpha = smoothstep(1.0, 0.84, r) * 0.92;",
        "  gl_FragColor = vec4(col, alpha);",
        "}"
      ].join("\n");

      var bayGeom = new THREE.PlaneGeometry(72, 68, 56, 56);
      var bayMesh = new THREE.Mesh(
        bayGeom,
        new THREE.ShaderMaterial({
          uniforms: waterUniforms,
          vertexShader: waterVert,
          fragmentShader: waterFrag,
          transparent: true,
          depthWrite: false
        })
      );
      bayMesh.rotation.x = -Math.PI / 2;
      bayMesh.position.set(5, waterY, -18);
      civGroup.add(bayMesh);
    })();

    // -------------------------------------------------------------------------
    // 5. ANIMATED GLSL WATERFALL HELPER + FOAM & MIST
    // -------------------------------------------------------------------------
    var waterfallUniforms = {
      uTime: { value: 0 }
    };
    shaderUniforms.push(waterfallUniforms);

    var waterfallMat = new THREE.ShaderMaterial({
      uniforms: waterfallUniforms,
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
        "float hash(vec2 p) {",
        "  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);",
        "}",
        "float vnoise(vec2 p) {",
        "  vec2 i = floor(p);",
        "  vec2 f = fract(p);",
        "  vec2 u = f * f * (3.0 - 2.0 * f);",
        "  return mix(",
        "    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),",
        "    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),",
        "    u.y",
        "  );",
        "}",
        "void main() {",
        "  vec2 flow1 = vec2(vUv.x * 7.5, vUv.y * 4.2 + uTime * 2.1);",
        "  vec2 flow2 = vec2(vUv.x * 15.0, vUv.y * 8.5 + uTime * 3.4);",
        "  float s1 = vnoise(flow1);",
        "  float s2 = vnoise(flow2);",
        "  float streaks = smoothstep(0.24, 0.86, s1 * 0.62 + s2 * 0.45);",
        "  float edgeMask = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);",
        "  float topFoam = smoothstep(0.78, 1.0, vUv.y);",
        "  float bottomSplash = smoothstep(0.26, 0.0, vUv.y);",
        "  vec3 aqua = vec3(0.32, 0.82, 0.88);",
        "  vec3 foam = vec3(0.95, 0.99, 1.00);",
        "  vec3 col = mix(aqua, foam, clamp(streaks * 0.78 + topFoam * 0.55 + bottomSplash * 0.82, 0.0, 1.0));",
        "  float alpha = edgeMask * clamp(0.45 + streaks * 0.48 + bottomSplash * 0.35, 0.0, 0.94);",
        "  gl_FragColor = vec4(col, alpha);",
        "}"
      ].join("\n"),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    function createWaterfall(topPos, bottomPos, width) {
      var segX = 12;
      var segY = 22;
      var positions = [];
      var uvs = [];
      var indices = [];

      var dir = new THREE.Vector3().subVectors(bottomPos, topPos);
      var horiz = new THREE.Vector3(dir.x, 0, dir.z);
      if (horiz.lengthSq() < 0.001) horiz.set(-1, 0, 1);
      horiz.normalize();
      var right = new THREE.Vector3(-horiz.z, 0, horiz.x).normalize();

      for (var iy = 0; iy <= segY; iy++) {
        var v = 1 - iy / segY; // 1 at top, 0 at bottom
        var fallT = iy / segY;
        // Parabolic water arc
        var arcOut = Math.sin(fallT * Math.PI * 0.5) * 1.15;
        var y = topPos.y + (bottomPos.y - topPos.y) * (fallT * fallT * 0.35 + fallT * 0.65);
        var cx = topPos.x + (bottomPos.x - topPos.x) * fallT + horiz.x * arcOut;
        var cz = topPos.z + (bottomPos.z - topPos.z) * fallT + horiz.z * arcOut;
        var curW = width * (0.85 + fallT * 0.42);

        for (var ix = 0; ix <= segX; ix++) {
          var u = ix / segX;
          var offset = (u - 0.5) * curW;
          var bow = Math.sin(u * Math.PI) * 0.35;
          positions.push(
            cx + right.x * offset + horiz.x * bow,
            y,
            cz + right.z * offset + horiz.z * bow
          );
          uvs.push(u, v);
        }
      }

      var row = segX + 1;
      for (var r = 0; r < segY; r++) {
        for (var c = 0; c < segX; c++) {
          var a = r * row + c;
          var b = (r + 1) * row + c;
          var d = r * row + c + 1;
          var e = (r + 1) * row + c + 1;
          indices.push(a, b, d);
          indices.push(b, e, d);
        }
      }

      var geom = new THREE.BufferGeometry();
      geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geom.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      geom.setIndex(indices);
      geom.computeVertexNormals();

      var mesh = new THREE.Mesh(geom, waterfallMat);
      civGroup.add(mesh);

      // Splash foam ring & rising mist puffs at the waterfall base
      var foamRing = new THREE.Mesh(
        new THREE.TorusGeometry(width * 0.58, 0.28, 8, 20),
        new THREE.MeshBasicMaterial({
          color: 0xe6fbff,
          transparent: true,
          opacity: 0.62,
          depthWrite: false
        })
      );
      foamRing.rotation.x = Math.PI / 2;
      foamRing.position.set(bottomPos.x, waterY + 0.08, bottomPos.z);
      civGroup.add(foamRing);

      // Rising mist particles
      var puffCount = 16;
      var puffPositions = new Float32Array(puffCount * 3);
      var puffPhases = [];
      for (var p = 0; p < puffCount; p++) {
        var ph = rand();
        puffPhases.push({
          phase: ph,
          ox: (rand() - 0.5) * width * 1.4,
          oz: (rand() - 0.5) * width * 1.1,
          speed: 0.35 + rand() * 0.35,
          maxH: 2.2 + rand() * 2.4
        });
        puffPositions[p * 3] = bottomPos.x + puffPhases[p].ox;
        puffPositions[p * 3 + 1] = waterY + ph * puffPhases[p].maxH;
        puffPositions[p * 3 + 2] = bottomPos.z + puffPhases[p].oz;
      }
      var mistGeom = new THREE.BufferGeometry();
      mistGeom.setAttribute("position", new THREE.BufferAttribute(puffPositions, 3));
      var mistMat = new THREE.PointsMaterial({
        color: 0xe6fbff,
        size: 2.6,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      var mistPoints = new THREE.Points(mistGeom, mistMat);
      civGroup.add(mistPoints);

      mistSystems.push({
        points: mistPoints,
        foamRing: foamRing,
        origin: bottomPos.clone(),
        phases: puffPhases
      });
    }

    // -------------------------------------------------------------------------
    // 6. ELEMENT 2: GOLDEN CITADEL ON SCULPTED CLIFFS (x: 24, z: -18) + BOATS
    // -------------------------------------------------------------------------
    (function buildGoldenCitadel() {
      var citadelGroup = new THREE.Group();
      citadelGroup.position.set(24, baseY, -18);
      civGroup.add(citadelGroup);

      // Sculpted organic cliff masses forming the terraced headland
      var cliffSpecs = [
        { x: 0, y: 5.5, z: 0, r: 10.5, sx: 1.35, sy: 1.05, sz: 1.15, seed: 11, flatTop: 0.45 },
        { x: 7.5, y: 8.5, z: -3.5, r: 9.2, sx: 1.15, sy: 1.35, sz: 1.1, seed: 23, flatTop: 0.32 },
        { x: -7.2, y: 3.6, z: 2.8, r: 7.6, sx: 1.25, sy: 0.85, sz: 1.05, seed: 37, flatTop: 0.5 },
        { x: 3.5, y: 2.8, z: 7.5, r: 6.4, sx: 1.2, sy: 0.72, sz: 1.0, seed: 49, flatTop: 0.45 },
        { x: -11.5, y: 2.4, z: -4.2, r: 6.2, sx: 1.1, sy: 0.8, sz: 1.1, seed: 61, flatTop: 0.42 },
        { x: 11.5, y: 12.2, z: -7.5, r: 8.5, sx: 0.95, sy: 1.65, sz: 0.95, seed: 73, flatTop: 0.15 }
      ];

      cliffSpecs.forEach(function (c) {
        var g = new THREE.IcosahedronGeometry(c.r, 3);
        sculptOrganicGeometry(g, {
          freq: 0.22,
          amp: 0.26,
          seed: c.seed,
          scaleX: c.sx,
          scaleY: c.sy,
          scaleZ: c.sz,
          flattenTop: c.flatTop,
          flattenBottom: 0.35,
          strata: 1.3,
          colorBottom: 0x5c3c28,
          colorMid: 0x9b6b43,
          colorTop: 0x5e7d3c
        });
        var m = new THREE.Mesh(g, rockMat);
        m.position.set(c.x, c.y, c.z);
        m.castShadow = true;
        m.receiveShadow = true;
        citadelGroup.add(m);
      });

      // Helper to build ornate golden dome towers & spires using LatheGeometry
      function createGoldenSpire(height, baseRadius, hasOnionDome) {
        var towerGroup = new THREE.Group();
        var pts = [
          new THREE.Vector2(0.01, 0),
          new THREE.Vector2(baseRadius * 1.18, 0),
          new THREE.Vector2(baseRadius * 1.02, height * 0.12),
          new THREE.Vector2(baseRadius * 0.84, height * 0.32),
          new THREE.Vector2(baseRadius * 0.78, height * 0.62),
          new THREE.Vector2(baseRadius * 0.94, height * 0.68),
          new THREE.Vector2(baseRadius * 0.72, height * 0.72)
        ];
        if (hasOnionDome) {
          pts.push(
            new THREE.Vector2(baseRadius * 0.98, height * 0.80),
            new THREE.Vector2(baseRadius * 0.76, height * 0.89),
            new THREE.Vector2(baseRadius * 0.22, height * 0.96),
            new THREE.Vector2(0.02, height * 1.12)
          );
        } else {
          pts.push(
            new THREE.Vector2(baseRadius * 0.42, height * 0.84),
            new THREE.Vector2(baseRadius * 0.14, height * 0.98),
            new THREE.Vector2(0.01, height * 1.16)
          );
        }

        var bodyGeom = new THREE.LatheGeometry(pts, 20);
        var bodyMesh = new THREE.Mesh(bodyGeom, citadelStoneMat);
        bodyMesh.castShadow = true;
        towerGroup.add(bodyMesh);

        // Golden dome cap overlay
        var domePts = [
          new THREE.Vector2(baseRadius * 0.74, height * 0.71),
          new THREE.Vector2(baseRadius * 1.02, height * 0.80),
          new THREE.Vector2(baseRadius * 0.78, height * 0.90),
          new THREE.Vector2(baseRadius * 0.20, height * 0.97),
          new THREE.Vector2(0.01, height * 1.16)
        ];
        var domeMesh = new THREE.Mesh(new THREE.LatheGeometry(domePts, 20), goldenDomeMat);
        towerGroup.add(domeMesh);

        // Glowing golden lantern ring
        var ring = new THREE.Mesh(
          new THREE.TorusGeometry(baseRadius * 0.86, 0.11, 8, 20),
          warmLanternMat
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = height * 0.68;
        towerGroup.add(ring);

        return towerGroup;
      }

      // Grand Central Golden Palace + Flanking Spires & Terraced Rotundas
      var spires = [
        { x: 1.5, y: 11.4, z: -1.0, h: 12.5, r: 2.9, dome: true },
        { x: 6.2, y: 14.0, z: -3.2, h: 13.8, r: 2.2, dome: true },
        { x: -3.2, y: 10.6, z: 1.4, h: 9.8, r: 1.9, dome: true },
        { x: 4.0, y: 12.2, z: 2.5, h: 10.5, r: 1.4, dome: false },
        { x: -1.2, y: 11.8, z: -4.2, h: 11.8, r: 1.5, dome: false },
        { x: 9.4, y: 15.2, z: -5.2, h: 12.0, r: 1.6, dome: false },
        { x: -6.5, y: 7.4, z: 3.4, h: 7.5, r: 1.7, dome: true },
        { x: 2.5, y: 6.2, z: 7.2, h: 6.8, r: 1.5, dome: true },
        { x: -9.8, y: 6.0, z: -3.2, h: 6.6, r: 1.4, dome: false }
      ];

      spires.forEach(function (s) {
        var sp = createGoldenSpire(s.h, s.r, s.dome);
        sp.position.set(s.x, s.y, s.z);
        citadelGroup.add(sp);
      });

      // Curved Aqueducts & Arched Bridges (CatmullRomCurve3 + TubeGeometry + Lathe piers)
      function addCurvedAqueduct(startVec, midVec, endVec, deckRadius, archCount) {
        var curve = new THREE.CatmullRomCurve3([startVec, midVec, endVec]);
        var deckGeom = new THREE.TubeGeometry(curve, 36, deckRadius, 10, false);
        var deckMesh = new THREE.Mesh(deckGeom, citadelStoneMat);
        deckMesh.castShadow = true;
        citadelGroup.add(deckMesh);

        // Golden trim rail along top
        var railPts = [
          startVec.clone().add(new THREE.Vector3(0, deckRadius * 1.15, 0)),
          midVec.clone().add(new THREE.Vector3(0, deckRadius * 1.15, 0)),
          endVec.clone().add(new THREE.Vector3(0, deckRadius * 1.15, 0))
        ];
        var railMesh = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), 32, deckRadius * 0.22, 6, false),
          goldenDomeMat
        );
        citadelGroup.add(railMesh);

        // Sculpted curved arches & piers beneath
        for (var i = 0; i < archCount; i++) {
          var t0 = i / archCount;
          var t1 = (i + 1) / archCount;
          var p0 = curve.getPointAt(t0);
          var p1 = curve.getPointAt(t1);
          var pm = curve.getPointAt((t0 + t1) * 0.5);

          // Pier column via LatheGeometry
          var pierH = Math.max(2.5, p0.y - 0.2);
          var pierProfile = [
            new THREE.Vector2(0.01, 0),
            new THREE.Vector2(deckRadius * 1.1, 0),
            new THREE.Vector2(deckRadius * 0.72, pierH * 0.25),
            new THREE.Vector2(deckRadius * 0.62, pierH * 0.88),
            new THREE.Vector2(deckRadius * 0.95, pierH)
          ];
          var pier = new THREE.Mesh(new THREE.LatheGeometry(pierProfile, 12), citadelStoneMat);
          pier.position.set(p0.x, 0, p0.z);
          citadelGroup.add(pier);

          // Vaulted arch curve under each span
          var archMid = pm.clone();
          archMid.y -= deckRadius * 0.3;
          var archLeft = p0.clone();
          archLeft.y -= deckRadius * 2.4;
          var archRight = p1.clone();
          archRight.y -= deckRadius * 2.4;
          var archCurve = new THREE.CatmullRomCurve3([archLeft, archMid, archRight]);
          var archMesh = new THREE.Mesh(
            new THREE.TubeGeometry(archCurve, 14, deckRadius * 0.34, 8, false),
            citadelStoneMat
          );
          citadelGroup.add(archMesh);

          // Warm glowing lantern under arch crest
          var lantern = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), warmLanternMat);
          lantern.position.set(pm.x, pm.y - deckRadius * 0.85, pm.z);
          citadelGroup.add(lantern);
        }
      }

      // Main waterfront arched aqueduct spanning across the waterfalls
      addCurvedAqueduct(
        new THREE.Vector3(-10.5, 7.6, -1.5),
        new THREE.Vector3(-3.2, 8.4, 5.4),
        new THREE.Vector3(5.2, 7.2, 8.2),
        0.72,
        5
      );
      // Upper citadel sky-bridge
      addCurvedAqueduct(
        new THREE.Vector3(-3.8, 12.4, 0.8),
        new THREE.Vector3(1.8, 13.6, 1.5),
        new THREE.Vector3(6.4, 14.2, -2.8),
        0.52,
        3
      );

      // Warm waterfront terrace lanterns glowing near the bay
      var lanternCoords = [
        [-7.5, 2.4, 6.2], [-4.2, 3.2, 7.6], [-0.8, 2.8, 8.5],
        [3.4, 2.5, 9.2], [-9.4, 3.8, 2.2], [6.5, 6.2, 5.4],
        [-2.2, 6.6, 5.8], [1.4, 9.2, 3.2]
      ];
      lanternCoords.forEach(function (lc) {
        var glow = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), warmLanternMat);
        glow.position.set(lc[0], lc[1], lc[2]);
        citadelGroup.add(glow);
      });

      // 4 Main Animated Waterfalls plunging from the Citadel cliffs & aqueducts into the bay
      createWaterfall(
        new THREE.Vector3(24 - 6.8, baseY + 7.8, -18 + 4.8),
        new THREE.Vector3(24 - 9.2, waterY, -18 + 7.2),
        3.2
      );
      createWaterfall(
        new THREE.Vector3(24 - 2.4, baseY + 8.2, -18 + 6.4),
        new THREE.Vector3(24 - 4.0, waterY, -18 + 9.4),
        2.8
      );
      createWaterfall(
        new THREE.Vector3(24 - 10.6, baseY + 6.8, -18 - 1.2),
        new THREE.Vector3(24 - 13.4, waterY, -18 - 0.5),
        2.6
      );
      createWaterfall(
        new THREE.Vector3(24 + 2.8, baseY + 6.8, -18 + 8.0),
        new THREE.Vector3(24 + 2.2, waterY, -18 + 10.8),
        2.4
      );

      // Distant terraced cliff & waterfall across the left-back bay (matching reference midground)
      var farCliff = new THREE.Mesh(
        sculptOrganicGeometry(new THREE.IcosahedronGeometry(9.5, 3), {
          freq: 0.24,
          amp: 0.25,
          seed: 91,
          scaleX: 1.5,
          scaleY: 0.72,
          scaleZ: 1.0,
          flattenTop: 0.65,
          colorBottom: 0x4d3a2c,
          colorMid: 0x6f5a40,
          colorTop: 0x46733b
        }),
        rockMat
      );
      farCliff.position.set(-15, baseY + 3.2, -26);
      civGroup.add(farCliff);

      createWaterfall(
        new THREE.Vector3(-12.5, baseY + 6.4, -21.5),
        new THREE.Vector3(-11.2, waterY, -18.8),
        4.4
      );
    })();

    // Boats gliding in the turquoise bay below the Golden Citadel
    (function buildHarborBoats() {
      var hullMat = new THREE.MeshStandardMaterial({
        color: 0x6c4223,
        roughness: 0.72,
        metalness: 0.12
      });
      var sailMat = new THREE.MeshStandardMaterial({
        color: 0xf6e6c8,
        roughness: 0.85,
        side: THREE.DoubleSide
      });

      function createOrganicBoat(scale) {
        var boat = new THREE.Group();
        // Curved organic skiff hull using LatheGeometry squashed along Z
        var hullPts = [
          new THREE.Vector2(0.01, -0.35),
          new THREE.Vector2(0.55, -0.22),
          new THREE.Vector2(0.75, 0.12),
          new THREE.Vector2(0.62, 0.28),
          new THREE.Vector2(0.45, 0.18)
        ];
        var hullGeom = new THREE.LatheGeometry(hullPts, 14);
        hullGeom.scale(0.68, 1.0, 2.25);
        var hull = new THREE.Mesh(hullGeom, hullMat);
        boat.add(hull);

        // Curved golden prow & stern tips
        var prowCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.1, 1.3),
          new THREE.Vector3(0, 0.55, 1.75),
          new THREE.Vector3(0, 0.95, 1.55)
        ]);
        var prow = new THREE.Mesh(new THREE.TubeGeometry(prowCurve, 10, 0.06, 6, false), goldenDomeMat);
        boat.add(prow);

        // Curved mast & billowing crescent sail
        var mastCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.1, 0),
          new THREE.Vector3(0.06, 1.1, -0.05),
          new THREE.Vector3(0.14, 2.0, -0.15)
        ]);
        var mast = new THREE.Mesh(new THREE.TubeGeometry(mastCurve, 8, 0.045, 6, false), hullMat);
        boat.add(mast);

        var sailGeom = new THREE.SphereGeometry(0.95, 10, 10, 0, Math.PI * 0.65, Math.PI * 0.15, Math.PI * 0.65);
        var sail = new THREE.Mesh(sailGeom, sailMat);
        sail.position.set(-0.22, 1.15, -0.05);
        sail.rotation.y = Math.PI * 0.35;
        boat.add(sail);

        // Warm bow lantern
        var lantern = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), warmLanternMat);
        lantern.position.set(0, 0.72, 1.62);
        boat.add(lantern);

        boat.scale.setScalar(scale);
        return boat;
      }

      var boatConfigs = [
        { cx: 14, cz: -7.5, rx: 2.2, rz: 1.4, speed: 0.24, phase: 0.2, scale: 0.95 },
        { cx: 18, cz: -5.5, rx: 1.8, rz: 1.8, speed: 0.18, phase: 1.7, scale: 0.82 },
        { cx: 11.5, cz: -10.5, rx: 2.6, rz: 1.6, speed: 0.21, phase: 3.1, scale: 0.88 },
        { cx: 16.5, cz: -12.5, rx: 1.5, rz: 2.1, speed: 0.16, phase: 4.5, scale: 0.76 },
        { cx: 21.5, cz: -6.2, rx: 1.4, rz: 1.2, speed: 0.20, phase: 5.4, scale: 0.72 }
      ];

      boatConfigs.forEach(function (bc) {
        var b = createOrganicBoat(bc.scale);
        b.position.set(bc.cx, waterY + 0.12, bc.cz);
        civGroup.add(b);
        boatControllers.push({
          mesh: b,
          cx: bc.cx,
          cz: bc.cz,
          rx: bc.rx,
          rz: bc.rz,
          speed: bc.speed,
          phase: bc.phase
        });
      });
    })();

    // -------------------------------------------------------------------------
    // 7. ELEMENT 3: NATURAL SEA ARCHES & UMBRELLA-TREE JUNGLE + BIOLUM FLORA
    // -------------------------------------------------------------------------
    (function buildSeaArches() {
      function createSeaArch(cx, cz, span, height, thickness, rotY, seed) {
        var archGroup = new THREE.Group();
        archGroup.position.set(cx, waterY - 0.6, cz);
        archGroup.rotation.y = rotY;
        civGroup.add(archGroup);

        // Sculpted curved rock arch using variable-radius TubeGeometry + FBM displacement
        var pts = [
          new THREE.Vector3(-span * 0.52, -0.5, 0),
          new THREE.Vector3(-span * 0.44, height * 0.58, 0.35),
          new THREE.Vector3(-span * 0.15, height * 0.96, -0.15),
          new THREE.Vector3(span * 0.18, height * 0.92, 0.25),
          new THREE.Vector3(span * 0.45, height * 0.52, -0.25),
          new THREE.Vector3(span * 0.54, -0.5, 0.1)
        ];

        var archGeom = createTaperedTube(pts, 36, 12, function (u, theta) {
          var baseR = thickness * (1.28 - 0.45 * Math.sin(u * Math.PI));
          var crag = 1.0 + 0.22 * Math.sin(u * 18.0 + seed) * Math.cos(theta * 3.0);
          return baseR * crag;
        });

        sculptOrganicGeometry(archGeom, {
          freq: 0.42,
          amp: 0.18,
          seed: seed,
          colorBottom: 0x3b3532,
          colorMid: 0x8a6a4f,
          colorTop: 0x4d6b3c
        });

        var archMesh = new THREE.Mesh(archGeom, rockMat);
        archMesh.castShadow = true;
        archMesh.receiveShadow = true;
        archGroup.add(archMesh);

        // Sea-stack boulders at both feet
        [-span * 0.5, span * 0.52].forEach(function (fx, idx) {
          var stackG = new THREE.IcosahedronGeometry(thickness * 1.45, 3);
          sculptOrganicGeometry(stackG, {
            freq: 0.35,
            amp: 0.32,
            seed: seed + idx * 17,
            scaleX: 1.1,
            scaleY: 1.35,
            scaleZ: 1.1,
            colorBottom: 0x2e2d2d,
            colorMid: 0x7b5d44,
            colorTop: 0x557542
          });
          var stackM = new THREE.Mesh(stackG, rockMat);
          stackM.position.set(fx, thickness * 0.6, 0);
          archGroup.add(stackM);
        });
      }

      // Dramatic twin sea arches rising from the turquoise bay
      createSeaArch(3.5, -31, 10.5, 11.5, 1.65, 0.22, 103);
      createSeaArch(-5.5, -34, 8.2, 8.8, 1.35, -0.35, 137);
    })();

    // Foreground & left lush jungle hillside + Giant Umbrella Trees + Bioluminescent Flora
    (function buildJungleAndMeadow() {
      // Sculpted foreground & western grassy hills
      var hillSpecs = [
        { x: -16, y: baseY + 1.2, z: 10, r: 12.5, sx: 1.45, sy: 0.42, sz: 1.25, seed: 201 },
        { x: -24, y: baseY + 3.4, z: -2, r: 11.0, sx: 1.25, sy: 0.68, sz: 1.35, seed: 217 },
        { x: -7, y: baseY + 0.5, z: 12, r: 9.5, sx: 1.3, sy: 0.32, sz: 1.1, seed: 233 },
        { x: -26, y: baseY + 6.2, z: -15, r: 10.2, sx: 1.15, sy: 0.95, sz: 1.2, seed: 251 }
      ];

      hillSpecs.forEach(function (h) {
        var g = new THREE.IcosahedronGeometry(h.r, 3);
        sculptOrganicGeometry(g, {
          freq: 0.22,
          amp: 0.22,
          seed: h.seed,
          scaleX: h.sx,
          scaleY: h.sy,
          scaleZ: h.sz,
          flattenTop: 0.55,
          flattenBottom: 0.4,
          colorBottom: 0x4b3c2a,
          colorMid: 0x4f6d32,
          colorTop: 0x6e8f3b
        });
        var m = new THREE.Mesh(g, rockMat);
        m.position.set(h.x, h.y, h.z);
        m.receiveShadow = true;
        civGroup.add(m);
      });

      // Giant Umbrella-Canopy Jungle Trees with hanging lianas
      function createUmbrellaTree(x, y, z, height, canopyRadius, seed) {
        var tree = new THREE.Group();
        tree.position.set(x, y, z);
        civGroup.add(tree);

        // Gnarled buttressed trunk via LatheGeometry
        var trunkPts = [
          new THREE.Vector2(0.01, 0),
          new THREE.Vector2(height * 0.14, 0),
          new THREE.Vector2(height * 0.085, height * 0.18),
          new THREE.Vector2(height * 0.068, height * 0.55),
          new THREE.Vector2(height * 0.075, height * 0.85),
          new THREE.Vector2(height * 0.13, height * 0.98),
          new THREE.Vector2(0.01, height)
        ];
        var trunkGeom = new THREE.LatheGeometry(trunkPts, 14);
        // Subtle organic bend to the trunk
        var tPos = trunkGeom.attributes.position;
        for (var i = 0; i < tPos.count; i++) {
          var ty = tPos.getY(i);
          var bend = Math.sin((ty / height) * Math.PI) * 0.65;
          tPos.setX(i, tPos.getX(i) + bend * Math.cos(seed));
          tPos.setZ(i, tPos.getZ(i) + bend * Math.sin(seed));
        }
        trunkGeom.computeVertexNormals();
        var trunkMesh = new THREE.Mesh(trunkGeom, trunkMat);
        trunkMesh.castShadow = true;
        tree.add(trunkMesh);

        // Spreading organic boughs under the umbrella canopy
        for (var b = 0; b < 5; b++) {
          var ang = (b * Math.PI * 2) / 5 + seed * 0.3;
          var bPts = [
            new THREE.Vector3(0, height * 0.78, 0),
            new THREE.Vector3(Math.cos(ang) * canopyRadius * 0.42, height * 0.90, Math.sin(ang) * canopyRadius * 0.42),
            new THREE.Vector3(Math.cos(ang) * canopyRadius * 0.78, height * 0.97, Math.sin(ang) * canopyRadius * 0.78)
          ];
          var bough = new THREE.Mesh(
            createTaperedTube(bPts, 10, 6, function (u) {
              return (1 - u * 0.65) * height * 0.036;
            }),
            trunkMat
          );
          tree.add(bough);
        }

        // Wide flattened organic umbrella canopy (displaced SphereGeometry)
        var capGeom = new THREE.SphereGeometry(canopyRadius, 22, 14);
        sculptOrganicGeometry(capGeom, {
          freq: 0.45,
          amp: 0.16,
          seed: seed + 5,
          scaleX: 1.05,
          scaleY: 0.28,
          scaleZ: 1.0,
          flattenBottom: 0.48,
          colorBottom: 0x1c4529,
          colorMid: 0x2f6e36,
          colorTop: 0x72a33a
        });
        var capMesh = new THREE.Mesh(capGeom, canopyMat);
        capMesh.position.y = height * 1.02;
        capMesh.castShadow = true;
        tree.add(capMesh);

        // Secondary upper foliage tuft
        var capTopGeom = new THREE.SphereGeometry(canopyRadius * 0.68, 16, 10);
        sculptOrganicGeometry(capTopGeom, {
          freq: 0.55,
          amp: 0.18,
          seed: seed + 13,
          scaleX: 1.0,
          scaleY: 0.26,
          scaleZ: 1.0,
          colorBottom: 0x2b6432,
          colorMid: 0x4e8c3a,
          colorTop: 0x91ba44
        });
        var capTop = new THREE.Mesh(capTopGeom, canopyMat);
        capTop.position.set(0.3, height * 1.12, -0.2);
        tree.add(capTop);

        // Hanging lianas / vines draping from the canopy rim
        var vineCount = 6;
        for (var v = 0; v < vineCount; v++) {
          var vang = (v / vineCount) * Math.PI * 2 + seed;
          var vr = canopyRadius * (0.58 + rand() * 0.34);
          var vLen = height * (0.36 + rand() * 0.34);
          var vx = Math.cos(vang) * vr;
          var vz = Math.sin(vang) * vr;
          var vPts = [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0.22 * Math.cos(vang), -vLen * 0.38, 0.22 * Math.sin(vang)),
            new THREE.Vector3(-0.18 * Math.sin(vang), -vLen * 0.72, 0.18 * Math.cos(vang)),
            new THREE.Vector3(0.08, -vLen, -0.08)
          ];
          var vineMesh = new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vPts), 10, 0.055, 5, false),
            vineMat
          );
          vineMesh.position.set(vx, height * 0.96, vz);
          tree.add(vineMesh);
          vineMeshes.push({ mesh: vineMesh, phase: rand() * Math.PI * 2 });
        }
      }

      var umbrellaTrees = [
        { x: -23, y: baseY + 5.6, z: -2, h: 13.5, r: 6.4, seed: 301 },
        { x: -27, y: baseY + 4.8, z: 7, h: 15.2, r: 7.2, seed: 311 },
        { x: -19, y: baseY + 3.2, z: -11, h: 11.2, r: 5.2, seed: 323 },
        { x: -25, y: baseY + 7.2, z: -13, h: 12.6, r: 5.8, seed: 337 },
        { x: -15, y: baseY + 2.4, z: -18, h: 9.8, r: 4.5, seed: 349 },
        { x: -20, y: baseY + 4.2, z: 14, h: 11.8, r: 5.6, seed: 367 }
      ];

      umbrellaTrees.forEach(function (t) {
        createUmbrellaTree(t.x, t.y, t.z, t.h, t.r, t.seed);
      });

      // Bioluminescent Flora & Vibrant Wildflower Clusters on the foreground hillside
      var biolumPalette = [0x3ef7e6, 0x62a8ff, 0xe86dff, 0xffd263, 0xff7b5c];
      var sharedPetalGeom = new THREE.SphereGeometry(0.24, 8, 6);
      sharedPetalGeom.scale(1.0, 0.55, 1.0);

      for (var f = 0; f < 34; f++) {
        var fx = randRange(-23, -3.5);
        var fz = randRange(-8, 17);
        var fy = Math.max(baseY + 0.8, safeHeight(fx, fz)) + (fx < -14 ? 2.4 : 1.2);
        var colHex = biolumPalette[f % biolumPalette.length];

        var flowerMat = new THREE.MeshStandardMaterial({
          color: colHex,
          emissive: colHex,
          emissiveIntensity: f % 2 === 0 ? 0.72 : 0.35,
          roughness: 0.45
        });

        var cluster = new THREE.Group();
        cluster.position.set(fx, fy, fz);
        civGroup.add(cluster);

        var blossoms = 3 + (f % 3);
        for (var b = 0; b < blossoms; b++) {
          var ox = (rand() - 0.5) * 1.1;
          var oz = (rand() - 0.5) * 1.1;
          var sh = 0.45 + rand() * 0.75;
          var stemCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(ox, 0, oz),
            new THREE.Vector3(ox * 1.15, sh * 0.55, oz * 1.15),
            new THREE.Vector3(ox * 1.3, sh, oz * 1.3)
          ]);
          var stem = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 6, 0.035, 5, false), vineMat);
          cluster.add(stem);

          var cap = new THREE.Mesh(sharedPetalGeom, flowerMat);
          cap.position.set(ox * 1.3, sh, oz * 1.3);
          cap.scale.setScalar(0.75 + rand() * 0.85);
          cluster.add(cap);
        }
      }
    })();

    // -------------------------------------------------------------------------
    // 8. ELEMENT 4A: 5 CELESTIAL FLYING MANTAS (SINUSOIDAL WING FLAP + RIBBON TAILS)
    // -------------------------------------------------------------------------
    (function buildFlyingMantas() {
      var mantaBodyMat = new THREE.MeshStandardMaterial({
        color: 0x264b9e,
        emissive: 0x10224f,
        emissiveIntensity: 0.32,
        roughness: 0.38,
        metalness: 0.22
      });

      var mantaWingMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        emissive: 0x16336e,
        emissiveIntensity: 0.28,
        roughness: 0.42,
        metalness: 0.15,
        side: THREE.DoubleSide
      });

      var mantaTailMat = new THREE.MeshBasicMaterial({
        color: 0xaad4ff,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide
      });

      function createManta(scale) {
        var manta = new THREE.Group();

        // Fusiform aerodynamic body using LatheGeometry oriented along +Z
        var bodyPts = [
          new THREE.Vector2(0.01, -2.1),
          new THREE.Vector2(0.24, -1.4),
          new THREE.Vector2(0.58, -0.5),
          new THREE.Vector2(0.74, 0.45),
          new THREE.Vector2(0.62, 1.35),
          new THREE.Vector2(0.32, 1.95),
          new THREE.Vector2(0.01, 2.25)
        ];
        var bodyGeom = new THREE.LatheGeometry(bodyPts, 14);
        bodyGeom.rotateX(Math.PI / 2);
        bodyGeom.scale(1.0, 0.58, 1.0);
        var bodyMesh = new THREE.Mesh(bodyGeom, mantaBodyMat);
        manta.add(bodyMesh);

        // Swept graceful head crests / antennae
        [-1, 1].forEach(function (side) {
          var crestCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.22, 0.28, 1.4),
            new THREE.Vector3(side * 0.55, 0.65, 0.8),
            new THREE.Vector3(side * 0.85, 0.92, -0.2)
          ]);
          var crest = new THREE.Mesh(
            createTaperedTube(crestCurve.points, 10, 5, function (u) {
              return (1 - u * 0.8) * 0.06;
            }),
            mantaTailMat
          );
          manta.add(crest);
        });

        // Curved manta wings with dynamic vertex buffer for real sinusoidal flapping
        var segSpan = 16; // across X (-span..+span)
        var segChord = 8; // along Z
        var halfSpan = 4.6;
        var positions = [];
        var basePositions = [];
        var colors = [];
        var indices = [];

        var cCobalt = new THREE.Color(0x1f4396);
        var cIvory = new THREE.Color(0xeef5ff);
        var cSky = new THREE.Color(0x7cb8ff);
        var tmpC = new THREE.Color();

        for (var ix = 0; ix <= segSpan; ix++) {
          var u = (ix / segSpan) * 2 - 1; // -1..+1
          var absU = Math.abs(u);
          var x = u * halfSpan;
          // Swept-back manta wing silhouette
          var chordLen = 2.6 * (1 - absU * 0.72) + 0.32;
          var sweepZ = -absU * absU * 1.45;

          for (var iz = 0; iz <= segChord; iz++) {
            var v = iz / segChord; // 0 = trailing edge, 1 = leading edge
            var z = sweepZ + (v - 0.35) * chordLen;
            var camberY = Math.sin(v * Math.PI) * 0.22 * (1 - absU * 0.5);
            positions.push(x, camberY, z);
            basePositions.push(x, camberY, z);

            // Cobalt-blue inner wing fading to luminous ivory-white outer tips & leading edge
            var mixT = Math.min(1, absU * 0.85 + (1 - v) * 0.25);
            tmpC.copy(cCobalt).lerp(cSky, Math.min(1, mixT * 1.1)).lerp(cIvory, Math.max(0, (mixT - 0.35) * 1.4));
            colors.push(tmpC.r, tmpC.g, tmpC.b);
          }
        }

        var stride = segChord + 1;
        for (var gx = 0; gx < segSpan; gx++) {
          for (var gz = 0; gz < segChord; gz++) {
            var a = gx * stride + gz;
            var b = (gx + 1) * stride + gz;
            var c = gx * stride + gz + 1;
            var d = (gx + 1) * stride + gz + 1;
            indices.push(a, b, c);
            indices.push(b, d, c);
          }
        }

        var wingGeom = new THREE.BufferGeometry();
        wingGeom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        wingGeom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
        wingGeom.setIndex(indices);
        wingGeom.computeVertexNormals();
        var wingMesh = new THREE.Mesh(wingGeom, mantaWingMat);
        manta.add(wingMesh);

        // 3 long trailing ribbon tails per manta
        var tailRibbons = [];
        var tailOffsets = [
          { x: 0, len: 6.2, amp: 0.45 },
          { x: -0.55, len: 5.0, amp: 0.55 },
          { x: 0.55, len: 5.0, amp: 0.55 }
        ];
        tailOffsets.forEach(function (to) {
          var tPts = [];
          for (var k = 0; k <= 12; k++) {
            var tk = k / 12;
            tPts.push(new THREE.Vector3(to.x * (1 + tk * 0.6), -tk * 0.4, -1.8 - tk * to.len));
          }
          var tGeom = createTaperedTube(tPts, 14, 4, function (u) {
            return (1 - u * 0.82) * 0.085;
          });
          var tMesh = new THREE.Mesh(tGeom, mantaTailMat);
          manta.add(tMesh);
          tailRibbons.push({ mesh: tMesh, offset: to });
        });

        manta.scale.setScalar(scale);
        return {
          group: manta,
          wingGeom: wingGeom,
          basePositions: basePositions,
          halfSpan: halfSpan,
          tailRibbons: tailRibbons
        };
      }

      var mantaSpecs = [
        { cx: -4, cy: baseY + 24, cz: -8, rx: 22, rz: 16, speed: 0.22, phase: 0.4, scale: 1.25, flapSpeed: 2.4 },
        { cx: 6, cy: baseY + 29, cz: -18, rx: 26, rz: 18, speed: 0.19, phase: 1.9, scale: 0.96, flapSpeed: 2.7 },
        { cx: 14, cy: baseY + 34, cz: -26, rx: 20, rz: 15, speed: 0.25, phase: 3.3, scale: 0.82, flapSpeed: 3.0 },
        { cx: -12, cy: baseY + 31, cz: -20, rx: 24, rz: 19, speed: 0.17, phase: 4.7, scale: 0.90, flapSpeed: 2.5 },
        { cx: 0, cy: baseY + 38, cz: -28, rx: 28, rz: 20, speed: 0.15, phase: 5.6, scale: 0.78, flapSpeed: 2.2 }
      ];

      mantaSpecs.forEach(function (ms) {
        var built = createManta(ms.scale);
        civGroup.add(built.group);
        mantaControllers.push({
          group: built.group,
          wingGeom: built.wingGeom,
          basePositions: built.basePositions,
          halfSpan: built.halfSpan,
          tailRibbons: built.tailRibbons,
          spec: ms
        });
      });

      // Small distant sky-glider flock near the vortex & cliffs for atmospheric scale
      var gliderGeom = new THREE.ConeGeometry(0.28, 1.1, 4);
      gliderGeom.rotateX(Math.PI / 2);
      gliderGeom.scale(2.8, 0.25, 1.0);
      var gliderMat = new THREE.MeshBasicMaterial({ color: 0xe68a5c });
      for (var g = 0; g < 12; g++) {
        var gm = new THREE.Mesh(gliderGeom, gliderMat);
        civGroup.add(gm);
        skyFlock.push({
          mesh: gm,
          cx: randRange(-14, 24),
          cy: baseY + randRange(22, 42),
          cz: randRange(-36, -12),
          r: randRange(6, 15),
          speed: randRange(0.35, 0.62),
          phase: rand() * Math.PI * 2
        });
      }
    })();

    // -------------------------------------------------------------------------
    // 9. ELEMENT 4B: 3 LONG-NECKED SEA CREATURES IN THE TURQUOISE BAY
    // -------------------------------------------------------------------------
    (function buildSeaCreatures() {
      var seaBodyMat = new THREE.MeshStandardMaterial({
        color: 0x1b4f6e,
        emissive: 0x0b2a3e,
        emissiveIntensity: 0.35,
        roughness: 0.32,
        metalness: 0.24
      });

      var seaCrestMat = new THREE.MeshStandardMaterial({
        color: 0x5be8df,
        emissive: 0x269999,
        emissiveIntensity: 0.55,
        roughness: 0.35
      });

      function createSeaCreature(scale) {
        var creature = new THREE.Group();

        // Emerging arched back hump
        var humpPts = [
          new THREE.Vector3(0, -0.4, -2.6),
          new THREE.Vector3(0, 0.95, -1.6),
          new THREE.Vector3(0, 0.15, -0.5)
        ];
        var hump = new THREE.Mesh(
          createTaperedTube(humpPts, 14, 10, function (u) {
            return 0.42 + Math.sin(u * Math.PI) * 0.45;
          }),
          seaBodyMat
        );
        creature.add(hump);

        // Graceful S-curved long neck & crested head
        var neckGroup = new THREE.Group();
        creature.add(neckGroup);

        var neckPts = [
          new THREE.Vector3(0, -0.2, 0.2),
          new THREE.Vector3(0, 1.35, 0.65),
          new THREE.Vector3(0, 2.75, 0.35),
          new THREE.Vector3(0, 3.25, 0.95),
          new THREE.Vector3(0, 2.95, 1.85)
        ];
        var neckGeom = createTaperedTube(neckPts, 22, 10, function (u) {
          if (u > 0.82) return 0.42 * (1 - (u - 0.82) * 3.8);
          return 0.56 - u * 0.24;
        });
        var neckMesh = new THREE.Mesh(neckGeom, seaBodyMat);
        neckGroup.add(neckMesh);

        // Luminous swept head fin / crest
        var crestCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 3.2, 0.8),
          new THREE.Vector3(0, 3.55, 0.1),
          new THREE.Vector3(0, 3.35, -0.65)
        ]);
        var crest = new THREE.Mesh(
          createTaperedTube(crestCurve.points, 10, 6, function (u) {
            return (1 - u * 0.78) * 0.14;
          }),
          seaCrestMat
        );
        neckGroup.add(crest);

        // Water ripple halo around neck entry
        var ripple = new THREE.Mesh(
          new THREE.TorusGeometry(1.15, 0.09, 6, 20),
          new THREE.MeshBasicMaterial({
            color: 0xbef9ff,
            transparent: true,
            opacity: 0.52,
            depthWrite: false
          })
        );
        ripple.rotation.x = Math.PI / 2;
        ripple.position.set(0, 0.08, 0.2);
        creature.add(ripple);

        creature.scale.setScalar(scale);
        return { group: creature, neckGroup: neckGroup, ripple: ripple };
      }

      var seaSpecs = [
        { x: -5.5, z: -13.5, rotY: 0.75, scale: 1.15, phase: 0.2 },
        { x: -1.8, z: -15.2, rotY: 0.55, scale: 1.0, phase: 1.9 },
        { x: 2.2, z: -14.4, rotY: 0.38, scale: 0.92, phase: 3.7 }
      ];

      seaSpecs.forEach(function (ss) {
        var built = createSeaCreature(ss.scale);
        built.group.position.set(ss.x, waterY - 0.05, ss.z);
        built.group.rotation.y = ss.rotY;
        civGroup.add(built.group);
        seaCreatureControllers.push({
          group: built.group,
          neckGroup: built.neckGroup,
          ripple: built.ripple,
          baseX: ss.x,
          baseZ: ss.z,
          baseRotY: ss.rotY,
          phase: ss.phase
        });
      });
    })();

    // -------------------------------------------------------------------------
    // 10. ELEMENT 4C: HERD OF HORNED STAG-BEASTS & ORGANIC SAUROPODS
    // -------------------------------------------------------------------------
    (function buildHillsideHerd() {
      var stagMat = new THREE.MeshStandardMaterial({
        color: 0x5c4a3e,
        roughness: 0.78,
        metalness: 0.08
      });
      var stagBackMat = new THREE.MeshStandardMaterial({
        color: 0x2d4e78,
        roughness: 0.65,
        metalness: 0.14
      });
      var antlerMat = new THREE.MeshStandardMaterial({
        color: 0xd8c3a2,
        roughness: 0.62
      });
      var sauropodMat = new THREE.MeshStandardMaterial({
        color: 0x4f5a46,
        roughness: 0.82,
        metalness: 0.05
      });

      function createOrganicCreature(isSauropod, scale) {
        var animal = new THREE.Group();
        var bodyMat = isSauropod ? sauropodMat : stagMat;

        // Sculpted organic torso
        var torsoGeom = new THREE.SphereGeometry(isSauropod ? 1.05 : 0.82, 14, 12);
        torsoGeom.scale(0.75, 0.82, isSauropod ? 1.65 : 1.55);
        var torso = new THREE.Mesh(torsoGeom, bodyMat);
        torso.position.y = isSauropod ? 1.85 : 1.55;
        torso.castShadow = true;
        animal.add(torso);

        // Iridescent blue-tinted saddle fur on stag-beasts
        if (!isSauropod) {
          var mantleGeom = new THREE.SphereGeometry(0.78, 12, 10);
          mantleGeom.scale(0.78, 0.65, 1.38);
          var mantle = new THREE.Mesh(mantleGeom, stagBackMat);
          mantle.position.set(0, 1.76, -0.05);
          animal.add(mantle);
        }

        // 4 tapered organic legs via TubeGeometry
        var legCoords = [
          [-0.42, 0.72], [0.42, 0.72],
          [-0.42, -0.78], [0.42, -0.78]
        ];
        var legH = isSauropod ? 1.85 : 1.55;
        legCoords.forEach(function (lc) {
          var lPts = [
            new THREE.Vector3(lc[0], legH, lc[1]),
            new THREE.Vector3(lc[0] * 1.08, legH * 0.48, lc[1] - 0.12),
            new THREE.Vector3(lc[0] * 0.96, 0, lc[1] + 0.04)
          ];
          var leg = new THREE.Mesh(
            createTaperedTube(lPts, 8, 6, function (u) {
              return (isSauropod ? 0.24 : 0.16) * (1 - u * 0.48);
            }),
            bodyMat
          );
          animal.add(leg);
        });

        // Articulated neck & head group for grazing / breathing animation
        var neckGroup = new THREE.Group();
        neckGroup.position.set(0, legH + 0.12, isSauropod ? 1.15 : 0.92);
        animal.add(neckGroup);

        var neckPts = isSauropod
          ? [
              new THREE.Vector3(0, 0, 0),
              new THREE.Vector3(0, 1.15, 0.72),
              new THREE.Vector3(0, 2.35, 1.15),
              new THREE.Vector3(0, 2.75, 1.65)
            ]
          : [
              new THREE.Vector3(0, 0, 0),
              new THREE.Vector3(0, 0.68, 0.36),
              new THREE.Vector3(0, 1.25, 0.56),
              new THREE.Vector3(0, 1.32, 1.08)
            ];

        var neckMesh = new THREE.Mesh(
          createTaperedTube(neckPts, 14, 8, function (u) {
            if (u > 0.82) return (isSauropod ? 0.28 : 0.26) * (1 - (u - 0.82) * 2.8);
            return (isSauropod ? 0.42 : 0.34) * (1 - u * 0.45);
          }),
          bodyMat
        );
        neckGroup.add(neckMesh);

        // Sweeping branching antlers on the horned stag-beasts
        if (!isSauropod) {
          [-1, 1].forEach(function (side) {
            var aPts = [
              new THREE.Vector3(side * 0.12, 1.38, 0.58),
              new THREE.Vector3(side * 0.42, 1.88, 0.35),
              new THREE.Vector3(side * 0.72, 2.38, 0.08)
            ];
            var mainAntler = new THREE.Mesh(
              createTaperedTube(aPts, 8, 5, function (u) {
                return (1 - u * 0.72) * 0.065;
              }),
              antlerMat
            );
            neckGroup.add(mainAntler);

            var tinePts = [
              new THREE.Vector3(side * 0.38, 1.82, 0.38),
              new THREE.Vector3(side * 0.52, 2.18, 0.56)
            ];
            var tine = new THREE.Mesh(
              createTaperedTube(tinePts, 6, 4, function (u) {
                return (1 - u * 0.7) * 0.04;
              }),
              antlerMat
            );
            neckGroup.add(tine);
          });
        }

        // Long sinuous tail
        var tailGroup = new THREE.Group();
        tailGroup.position.set(0, legH + 0.02, isSauropod ? -1.4 : -1.12);
        animal.add(tailGroup);

        var tailPts = [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, -0.32, -0.85),
          new THREE.Vector3(0, -0.68, -1.75),
          new THREE.Vector3(0, -0.85, -2.55)
        ];
        var tailMesh = new THREE.Mesh(
          createTaperedTube(tailPts, 10, 6, function (u) {
            return (1 - u * 0.85) * 0.18;
          }),
          bodyMat
        );
        tailGroup.add(tailMesh);

        animal.scale.setScalar(scale);
        return {
          group: animal,
          torso: torso,
          neckGroup: neckGroup,
          tailGroup: tailGroup
        };
      }

      var herdSpecs = [
        // Hero foreground antlered stag-beast overlooking the bay
        { x: -13.5, z: 11.8, rotY: 1.05, sauropod: false, scale: 1.15, phase: 0.0 },
        { x: -10.2, z: 13.4, rotY: 0.65, sauropod: false, scale: 0.76, phase: 1.4 },
        { x: -7.5, z: 10.6, rotY: 0.85, sauropod: false, scale: 0.82, phase: 2.8 },
        // Organic long-necked sauropods grazing on the meadow ridge
        { x: -5.8, z: 8.2, rotY: 0.55, sauropod: true, scale: 0.92, phase: 0.9 },
        { x: -8.6, z: 7.4, rotY: 1.25, sauropod: true, scale: 0.78, phase: 2.3 },
        { x: -3.6, z: 9.4, rotY: 0.35, sauropod: true, scale: 0.72, phase: 4.1 }
      ];

      herdSpecs.forEach(function (hs) {
        var built = createOrganicCreature(hs.sauropod, hs.scale);
        var hy = Math.max(baseY + 2.1, safeHeight(hs.x, hs.z) + (hs.x < -11 ? 3.8 : 2.3));
        built.group.position.set(hs.x, hy, hs.z);
        built.group.rotation.y = hs.rotY;
        civGroup.add(built.group);
        herdControllers.push({
          torso: built.torso,
          neckGroup: built.neckGroup,
          tailGroup: built.tailGroup,
          phase: hs.phase
        });
      });
    })();

    // -------------------------------------------------------------------------
    // 11. LIVING ANIMATION LOOP (root.userData.update)
    // -------------------------------------------------------------------------
    var prevMantaPos = new THREE.Vector3();
    var nextMantaPos = new THREE.Vector3();

    root.userData.update = function (elapsed, dt) {
      var t = Number.isFinite(elapsed) ? elapsed : performance.now() * 0.001;

      // Update GLSL shaders (sky vortex, turquoise bay, cascading waterfalls)
      for (var s = 0; s < shaderUniforms.length; s++) {
        shaderUniforms[s].uTime.value = t;
      }

      // Rotate 3D volumetric vortex cloud ribbons
      for (var v = 0; v < vortexObjects.length; v++) {
        vortexObjects[v].mesh.rotation.z = -t * vortexObjects[v].speed;
      }

      // Animate 5 Celestial Flying Mantas (soaring orbits + real sinusoidal wing flap + tail undulation)
      for (var m = 0; m < mantaControllers.length; m++) {
        var mc = mantaControllers[m];
        var sp = mc.spec;
        var ang = t * sp.speed + sp.phase;
        var angNext = ang + 0.04;

        prevMantaPos.set(
          sp.cx + Math.cos(ang) * sp.rx,
          sp.cy + Math.sin(ang * 2.0) * 2.2,
          sp.cz + Math.sin(ang) * sp.rz
        );
        nextMantaPos.set(
          sp.cx + Math.cos(angNext) * sp.rx,
          sp.cy + Math.sin(angNext * 2.0) * 2.2,
          sp.cz + Math.sin(angNext) * sp.rz
        );

        mc.group.position.copy(prevMantaPos);
        mc.group.lookAt(nextMantaPos);
        mc.group.rotateZ(Math.sin(ang) * 0.24);

        // Real sinusoidal traveling wave along wingspan
        var posAttr = mc.wingGeom.attributes.position;
        var baseArr = mc.basePositions;
        var flapPhase = t * sp.flapSpeed + sp.phase * 2.0;
        for (var vi = 0; vi < posAttr.count; vi++) {
          var bx = baseArr[vi * 3];
          var by = baseArr[vi * 3 + 1];
          var bz = baseArr[vi * 3 + 2];
          var normSpan = Math.abs(bx) / mc.halfSpan;
          var wave = Math.sin(flapPhase - normSpan * 2.2) * (0.18 + normSpan * normSpan * 1.45);
          posAttr.setXYZ(vi, bx, by + wave, bz);
        }
        posAttr.needsUpdate = true;
        mc.wingGeom.computeVertexNormals();

        // Trailing ribbon tail sway
        for (var tr = 0; tr < mc.tailRibbons.length; tr++) {
          var rib = mc.tailRibbons[tr];
          rib.mesh.rotation.x = Math.sin(flapPhase - 0.8 + tr) * 0.14;
          rib.mesh.rotation.y = Math.cos(flapPhase * 0.7 + tr) * 0.16;
        }
      }

      // Animate distant sky-glider flock
      for (var g = 0; g < skyFlock.length; g++) {
        var gl = skyFlock[g];
        var ga = t * gl.speed + gl.phase;
        gl.mesh.position.set(
          gl.cx + Math.cos(ga) * gl.r,
          gl.cy + Math.sin(ga * 1.5) * 1.2,
          gl.cz + Math.sin(ga) * gl.r * 0.65
        );
        gl.mesh.rotation.y = -ga;
        gl.mesh.rotation.z = Math.sin(t * 5.0 + gl.phase) * 0.25;
      }

      // Animate 3 Long-Necked Sea Creatures undulating in the turquoise bay
      for (var sc = 0; sc < seaCreatureControllers.length; sc++) {
        var c = seaCreatureControllers[sc];
        var ph = t * 1.15 + c.phase;
        c.group.position.y = waterY - 0.08 + Math.sin(ph) * 0.22;
        c.group.position.x = c.baseX + Math.sin(ph * 0.45) * 0.48;
        c.group.rotation.y = c.baseRotY + Math.sin(ph * 0.5) * 0.16;
        c.neckGroup.rotation.x = Math.sin(ph * 1.1) * 0.14;
        c.neckGroup.rotation.z = Math.cos(ph * 0.8) * 0.10;
        var ripScale = 1.0 + 0.18 * Math.sin(ph * 1.6);
        c.ripple.scale.set(ripScale, ripScale, 1);
      }

      // Animate hillside horned stag-beasts & sauropods (gentle breathing & grazing)
      for (var h = 0; h < herdControllers.length; h++) {
        var hc = herdControllers[h];
        var hp = t * 1.25 + hc.phase;
        var breath = 1.0 + Math.sin(hp * 1.6) * 0.028;
        hc.torso.scale.set(breath, breath, 1.0);
        hc.neckGroup.rotation.x = Math.sin(hp * 0.65) * 0.16;
        hc.neckGroup.rotation.y = Math.cos(hp * 0.42) * 0.18;
        hc.tailGroup.rotation.y = Math.sin(hp * 1.9) * 0.22;
      }

      // Animate harbor boats gently bobbing & gliding
      for (var b = 0; b < boatControllers.length; b++) {
        var bc = boatControllers[b];
        var ba = t * bc.speed + bc.phase;
        var nx = bc.cx + Math.cos(ba) * bc.rx;
        var nz = bc.cz + Math.sin(ba) * bc.rz;
        bc.mesh.position.set(nx, waterY + 0.12 + Math.sin(t * 2.2 + bc.phase) * 0.08, nz);
        bc.mesh.rotation.y = -ba + Math.PI * 0.5;
        bc.mesh.rotation.z = Math.sin(t * 1.9 + bc.phase) * 0.06;
      }

      // Animate hanging jungle vines swaying in the breeze
      for (var vi2 = 0; vi2 < vineMeshes.length; vi2++) {
        var vm = vineMeshes[vi2];
        vm.mesh.rotation.z = Math.sin(t * 1.1 + vm.phase) * 0.065;
        vm.mesh.rotation.x = Math.cos(t * 0.85 + vm.phase) * 0.045;
      }

      // Animate rising waterfall mist & churning foam rings
      for (var ms = 0; ms < mistSystems.length; ms++) {
        var sys = mistSystems[ms];
        var mPos = sys.points.geometry.attributes.position;
        for (var p = 0; p < sys.phases.length; p++) {
          var pf = sys.phases[p];
          var prog = (pf.phase + t * pf.speed) % 1.0;
          mPos.setXYZ(
            p,
            sys.origin.x + pf.ox + Math.sin(t * 1.3 + p) * 0.35,
            waterY + prog * pf.maxH,
            sys.origin.z + pf.oz + Math.cos(t * 1.1 + p) * 0.35
          );
        }
        mPos.needsUpdate = true;
        var fScale = 1.0 + Math.sin(t * 3.2 + ms) * 0.12;
        sys.foamRing.scale.set(fScale, fScale, 1);
      }

      // Subtle warm glow pulse on citadel light
      citadelWarmLight.intensity = 2.1 + Math.sin(t * 2.4) * 0.22;
    };
  };
})();
