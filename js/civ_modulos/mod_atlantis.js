/**
 * Modulo Civilizacion: La Atlantida · Metropolis de Poseidon
 * Agente: agente-eje-esfinge
 *
 * Basado en Critias de Platon:
 *   - 3 anillos concentricos de mar turquesa y tierra firme (acropolis central + 2 anillos de tierra + 3 zonas de mar)
 *   - Murallas concentricas relucientes: Oricalco igneo (acropolis), Plata/Estano (anillo medio), Bronce (anillo exterior)
 *   - 8 puentes arqueados navegables (4 cardinales sobre canal interior + 4 sobre canal medio)
 *   - Gran Templo de Poseidon con cupula de marfil/oro + Estatua Colosal dorada de Poseidon con tridente
 *   - Manantiales sagrados (frio y caliente) + 6 Trirremes atlantes navegando suavemente por los anillos
 *
 * Activos GLB (LOD0 + LOD1) en assets/blender/atlantis/:
 *   - templo_poseidon_lod0/1.glb
 *   - estatua_poseidon_lod0/1.glb
 *   - puente_atlante_lod0/1.glb
 *   - trirreme_atlante_lod0/1.glb
 */
(function () {
  "use strict";

  window.CivModules = window.CivModules || {};

  var DEFAULT_BASE = "assets/blender/atlantis/";

  function resolveBasePath(helpers) {
    var base =
      (helpers && (helpers.assetBasePath || helpers.blenderBasePath)) || DEFAULT_BASE;
    if (base.charAt(base.length - 1) !== "/") base += "/";
    return base;
  }

  function resolveLoader(THREE, helpers) {
    if (helpers && helpers.gltfLoader) return helpers.gltfLoader;
    if (helpers && helpers.loader && typeof helpers.loader.load === "function") return helpers.loader;
    if (THREE && typeof THREE.GLTFLoader === "function") return new THREE.GLTFLoader();
    if (typeof window.GLTFLoader === "function") return new window.GLTFLoader();
    return null;
  }

  function configureGLB(scene) {
    scene.traverse(function (node) {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;
      node.frustumCulled = true;
    });
    return scene;
  }

  function loadGLB(loader, url) {
    return new Promise(function (resolve, reject) {
      loader.load(
        url,
        function (gltf) {
          resolve(gltf.scene || (gltf.scenes && gltf.scenes[0]));
        },
        undefined,
        reject
      );
    });
  }

  function makeLOD(THREE, lod0, lod1, dist, name) {
    var lod = new THREE.LOD();
    lod.name = name;
    lod.autoUpdate = true;
    if (lod0) lod.addLevel(lod0, 0);
    if (lod1) lod.addLevel(lod1, dist);
    return lod;
  }

  function safeAddWalkZone(helpers, x, z, r, y) {
    if (!helpers || typeof helpers.addWalkZone !== "function") return;
    try {
      helpers.addWalkZone({ x: x, z: z, radius: r, y: y || 0 });
    } catch (_) {
      try {
        helpers.addWalkZone(x - r, x + r, z - r, z + r, y || 0);
      } catch (__) {
        // Ignore incompatible signature
      }
    }
  }

  function makeTurquoiseSeaTexture(THREE) {
    var size = 256;
    var canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    var c = canvas.getContext("2d");

    var g = c.createRadialGradient(128, 128, 10, 128, 128, 128);
    g.addColorStop(0, "#24c8d8");
    g.addColorStop(0.55, "#14a4bc");
    g.addColorStop(1, "#0d84a4");
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);

    c.lineWidth = 1.5;
    for (var i = 0; i < 36; i++) {
      var y = (i / 36) * size;
      c.strokeStyle = "rgba(195, 252, 255, 0.14)";
      c.beginPath();
      for (var x = 0; x <= size; x += 16) {
        var dy = Math.sin((x / size) * Math.PI * 4 + i) * 3.2;
        if (x === 0) c.moveTo(x, y + dy);
        else c.lineTo(x, y + dy);
      }
      c.stroke();
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(10, 10);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildSegmentedRingWall(THREE, radius, height, thickness, mat, gateHalfAngle) {
    var group = new THREE.Group();
    // 4 quadrants leaving cardinal gateways open at 0, pi/2, pi, 3pi/2
    for (var q = 0; q < 4; q++) {
      var startA = q * Math.PI * 0.5 + gateHalfAngle;
      var arcLen = Math.PI * 0.5 - gateHalfAngle * 2;
      if (arcLen <= 0.05) continue;

      var wallGeom = new THREE.CylinderGeometry(
        radius,
        radius,
        height,
        18,
        1,
        true,
        startA,
        arcLen
      );
      var wallOut = new THREE.Mesh(wallGeom, mat);
      wallOut.position.y = height * 0.5;
      wallOut.castShadow = true;
      wallOut.receiveShadow = true;
      group.add(wallOut);

      var innerGeom = new THREE.CylinderGeometry(
        radius - thickness,
        radius - thickness,
        height,
        18,
        1,
        true,
        startA,
        arcLen
      );
      innerGeom.scale(-1, 1, 1);
      var wallIn = new THREE.Mesh(innerGeom, mat);
      wallIn.position.y = height * 0.5;
      group.add(wallIn);

      // Top parapet cap
      var capGeom = new THREE.RingGeometry(radius - thickness, radius, 18, 1, startA - Math.PI * 0.5, arcLen);
      capGeom.rotateX(-Math.PI / 2);
      var cap = new THREE.Mesh(capGeom, mat);
      cap.position.y = height;
      cap.receiveShadow = true;
      group.add(cap);

      // Twin gateway towers flanking each opening
      for (var endIdx = 0; endIdx < 2; endIdx++) {
        var ta = endIdx === 0 ? startA : startA + arcLen;
        // CylinderGeometry theta=0 is +Z, theta=pi/2 is +X
        var tx = Math.sin(ta) * (radius - thickness * 0.5);
        var tz = Math.cos(ta) * (radius - thickness * 0.5);
        var tower = new THREE.Mesh(
          new THREE.CylinderGeometry(thickness * 0.95, thickness * 1.15, height + 2.4, 10),
          mat
        );
        tower.position.set(tx, (height + 2.4) * 0.5, tz);
        tower.castShadow = true;
        tower.receiveShadow = true;
        group.add(tower);
      }
    }
    return group;
  }

  function buildLandRing(THREE, rIn, rOut, height, topMat, rimMat) {
    var g = new THREE.Group();
    if (rIn <= 0.01) {
      var cyl = new THREE.Mesh(new THREE.CylinderGeometry(rOut, rOut + 1.2, height, 48), rimMat);
      cyl.position.y = -height * 0.5;
      cyl.receiveShadow = true;
      g.add(cyl);

      var disk = new THREE.Mesh(new THREE.CircleGeometry(rOut - 0.1, 48), topMat);
      disk.rotation.x = -Math.PI / 2;
      disk.position.y = 0.01;
      disk.receiveShadow = true;
      g.add(disk);
    } else {
      var ringTop = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, 56), topMat);
      ringTop.rotation.x = -Math.PI / 2;
      ringTop.position.y = 0.01;
      ringTop.receiveShadow = true;
      g.add(ringTop);

      var outerQuay = new THREE.Mesh(
        new THREE.CylinderGeometry(rOut, rOut + 0.9, height, 56, 1, true),
        rimMat
      );
      outerQuay.position.y = -height * 0.5;
      outerQuay.receiveShadow = true;
      g.add(outerQuay);

      var innerQuayGeom = new THREE.CylinderGeometry(rIn, rIn - 0.9, height, 56, 1, true);
      innerQuayGeom.scale(-1, 1, 1);
      var innerQuay = new THREE.Mesh(innerQuayGeom, rimMat);
      innerQuay.position.y = -height * 0.5;
      g.add(innerQuay);
    }
    return g;
  }

  function buildSacredSpringFountain(THREE, x, z, isHot) {
    var fg = new THREE.Group();
    fg.position.set(x, 0, z);
    var marbleMat = new THREE.MeshStandardMaterial({ color: 0xf2ece0, roughness: 0.44, metalness: 0.04 });
    var waterColor = isHot ? 0x38e4d8 : 0x1cb8e8;
    var waterMat = new THREE.MeshPhysicalMaterial({
      color: waterColor,
      roughness: 0.08,
      metalness: 0.15,
      emissive: isHot ? 0x165e64 : 0x0b4464,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.88,
    });

    var basin = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.85, 20), marbleMat);
    basin.position.y = 0.35;
    basin.castShadow = true;
    basin.receiveShadow = true;
    fg.add(basin);

    var pool = new THREE.Mesh(new THREE.CircleGeometry(2.85, 20), waterMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.78;
    fg.add(pool);

    var spout = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 2.2, 12), marbleMat);
    spout.position.y = 1.4;
    spout.castShadow = true;
    fg.add(spout);

    var jet = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.6, 12), waterMat);
    jet.position.y = 3.2;
    fg.add(jet);

    return { group: fg, jet: jet };
  }

  function makeTravertinePavingTexture(THREE) {
    var size = 512;
    var canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    var c = canvas.getContext("2d");
    c.fillStyle = "#e6dfd0";
    c.fillRect(0, 0, size, size);
    var rows = 12, cols = 8;
    var rh = size / rows, cw = size / cols;
    for (var r = 0; r < rows; r++) {
      var off = (r % 2) * (cw * 0.5);
      for (var k = -1; k <= cols; k++) {
        var tone = 224 + (((r * 19 + k * 37) & 15) - 7) * 2;
        c.fillStyle = "rgb(" + (tone + 6) + "," + (tone + 1) + "," + (tone - 11) + ")";
        c.fillRect(k * cw + off + 2, r * rh + 2, cw - 3, rh - 3);
      }
    }
    // Subtle limestone grain
    for (var i = 0; i < 2400; i++) {
      var gx = (i * 97) % size;
      var gy = (i * 53 + Math.floor(i / 40) * 17) % size;
      c.fillStyle = i % 2 === 0 ? "rgba(155,142,120,0.12)" : "rgba(255,252,244,0.14)";
      c.fillRect(gx, gy, 2, 2);
    }
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(9, 9);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function buildMediterraneanFlora(THREE) {
    // Organic Mediterranean cypresses (multi-tier foliage clusters, NO toy cones), palm trees & olive shrubs
    var g = new THREE.Group();
    g.name = "Vegetacion_Mediterranea_Atlantida";
    var trunkMat = new THREE.MeshStandardMaterial({ color: 0x6c523a, roughness: 0.88, metalness: 0.02 });
    var cypressMatA = new THREE.MeshStandardMaterial({ color: 0x244625, roughness: 0.78, metalness: 0.0 });
    var cypressMatB = new THREE.MeshStandardMaterial({ color: 0x30582c, roughness: 0.76, metalness: 0.0 });
    var palmLeafMat = new THREE.MeshStandardMaterial({ color: 0x3b6e32, roughness: 0.68, metalness: 0.0, side: THREE.DoubleSide });
    var oliveMat = new THREE.MeshStandardMaterial({ color: 0x4f6d42, roughness: 0.74, metalness: 0.0 });

    function addOrganicCypress(x, z, sc, seed) {
      var cg = new THREE.Group();
      cg.position.set(x, -0.15, z);
      var tr = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * sc, 0.22 * sc, 2.2 * sc, 7), trunkMat);
      tr.position.y = 1.1 * sc;
      tr.castShadow = true;
      cg.add(tr);
      // 6 irregular layered organic foliage clusters tapering upward
      var tiers = [
        { y: 2.2, r: 0.88, sy: 1.35 },
        { y: 3.3, r: 0.80, sy: 1.40 },
        { y: 4.4, r: 0.68, sy: 1.38 },
        { y: 5.4, r: 0.54, sy: 1.35 },
        { y: 6.3, r: 0.38, sy: 1.30 },
        { y: 7.0, r: 0.22, sy: 1.25 },
      ];
      for (var ti = 0; ti < tiers.length; ti++) {
        var t = tiers[ti];
        var puff = new THREE.Mesh(new THREE.DodecahedronGeometry(t.r * sc, 1), ti % 2 === 0 ? cypressMatA : cypressMatB);
        var ang = seed * 2.1 + ti * 1.4;
        puff.position.set(Math.cos(ang) * 0.08 * sc, t.y * sc, Math.sin(ang) * 0.08 * sc);
        puff.scale.set(0.92, t.sy, 0.96);
        puff.rotation.set(0.12 * ti, ang, 0.08 * ti);
        puff.castShadow = true;
        puff.receiveShadow = true;
        cg.add(puff);
      }
      g.add(cg);
    }

    function addMediterraneanPalm(x, z, sc, seed) {
      var pg = new THREE.Group();
      pg.position.set(x, -0.15, z);
      var leanX = Math.cos(seed * 3.1) * 0.65 * sc;
      var leanZ = Math.sin(seed * 3.1) * 0.65 * sc;
      // Segmented gently curved palm trunk
      var segs = 5;
      var hStep = (5.4 * sc) / segs;
      for (var si = 0; si < segs; si++) {
        var f = si / (segs - 1);
        var seg = new THREE.Mesh(
          new THREE.CylinderGeometry((0.22 - f * 0.07) * sc, (0.26 - f * 0.06) * sc, hStep * 1.08, 7),
          trunkMat
        );
        seg.position.set(leanX * f * f, hStep * (si + 0.5), leanZ * f * f);
        seg.rotation.z = -leanX * 0.04;
        seg.rotation.x = leanZ * 0.04;
        seg.castShadow = true;
        pg.add(seg);
      }
      var topX = leanX, topY = 5.35 * sc, topZ = leanZ;
      // 9 arched palm fronds
      for (var fi = 0; fi < 9; fi++) {
        var fa = (fi / 9) * Math.PI * 2 + seed;
        var frond = new THREE.Group();
        frond.position.set(topX, topY, topZ);
        frond.rotation.y = fa;
        var bladeA = new THREE.Mesh(new THREE.BoxGeometry(0.42 * sc, 0.06 * sc, 1.85 * sc), palmLeafMat);
        bladeA.position.set(0, 0.22 * sc, 0.92 * sc);
        bladeA.rotation.x = -0.22;
        bladeA.castShadow = true;
        var bladeB = new THREE.Mesh(new THREE.BoxGeometry(0.28 * sc, 0.05 * sc, 1.65 * sc), palmLeafMat);
        bladeB.position.set(0, -0.22 * sc, 2.32 * sc);
        bladeB.rotation.x = 0.42;
        bladeB.castShadow = true;
        frond.add(bladeA, bladeB);
        pg.add(frond);
      }
      g.add(pg);
    }

    function addOliveTree(x, z, sc, seed) {
      var og = new THREE.Group();
      og.position.set(x, -0.14, z);
      var tr = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * sc, 0.28 * sc, 1.9 * sc, 7), trunkMat);
      tr.position.y = 0.95 * sc;
      tr.castShadow = true;
      og.add(tr);
      for (var k = 0; k < 4; k++) {
        var ka = (k / 4) * Math.PI * 2 + seed;
        var c = new THREE.Mesh(new THREE.DodecahedronGeometry((1.05 + (k % 2) * 0.25) * sc, 1), k % 2 === 0 ? oliveMat : cypressMatB);
        c.position.set(Math.cos(ka) * 0.65 * sc, (2.35 + (k % 2) * 0.35) * sc, Math.sin(ka) * 0.65 * sc);
        c.scale.set(1.25, 0.72, 1.15);
        c.castShadow = true;
        c.receiveShadow = true;
        og.add(c);
      }
      g.add(og);
    }

    // Scatter grounded Mediterranean trees strictly on Ring 1 (R=45..52) & Ring 2 (R=74..83), avoiding cardinal bridges
    var ringSpecs = [
      { r: 46.5, count: 18 },
      { r: 77.5, count: 26 },
    ];
    for (var ri = 0; ri < ringSpecs.length; ri++) {
      var rs = ringSpecs[ri];
      for (var i = 0; i < rs.count; i++) {
        var a = (i / rs.count) * Math.PI * 2 + 0.16;
        var mod = Math.abs(((a + Math.PI / 4) % (Math.PI / 2)) - Math.PI / 4);
        if (mod < 0.20) continue;
        var jitterR = rs.r + ((i % 3) - 1) * 2.2;
        var tx = Math.cos(a) * jitterR;
        var tz = Math.sin(a) * jitterR;
        var sc = 0.85 + ((i * 29) % 9) * 0.04;
        if (i % 3 === 0) addOrganicCypress(tx, tz, sc, i + ri * 17);
        else if (i % 3 === 1) addMediterraneanPalm(tx, tz, sc * 0.95, i + ri * 23);
        else addOliveTree(tx, tz, sc * 0.9, i + ri * 31);
      }
    }
    // 6 framing cypresses & palms on the Acropolis terraces (grounded at y = 0)
    var acroTrees = [
      [-18.5, 11.5, 0], [18.5, 11.5, 0],
      [-18.5, -11.5, 1], [18.5, -11.5, 1],
      [-11.5, 18.5, 2], [11.5, 18.5, 2],
    ];
    for (var ai = 0; ai < acroTrees.length; ai++) {
      var at = acroTrees[ai];
      if (at[2] === 0) addOrganicCypress(at[0], at[1], 0.95, ai + 7);
      else if (at[2] === 1) addMediterraneanPalm(at[0], at[1], 0.85, ai + 11);
      else addOliveTree(at[0], at[1], 0.8, ai + 13);
    }
    return g;
  }

  function buildMediterraneanCityDistricts(THREE, stoneMat, roofMat, goldMat) {
    // Classical limestone villas with terracotta roofs, fortified towers & radial aqueduct arches (Refs 1, 3, 4)
    var g = new THREE.Group();
    g.name = "Ciudad_Mediterranea_Atlantida";

    // 1. Classical Limestone Villas & Portico Houses on Ring 1 (R=47.5) & Ring 2 (R=78.5)
    var rings = [{ r: 48.0, n: 22 }, { r: 79.0, n: 34 }];
    for (var ri = 0; ri < rings.length; ri++) {
      var R = rings[ri].r, N = rings[ri].n;
      for (var i = 0; i < N; i++) {
        var a = (i / N) * Math.PI * 2 + 0.08;
        var mod = Math.abs(((a + Math.PI / 4) % (Math.PI / 2)) - Math.PI / 4);
        if (mod < 0.17) continue; // Keep cardinal avenues & bridges clear
        var hx = Math.cos(a) * R;
        var hz = Math.sin(a) * R;
        var w = 4.2 + (i % 3) * 1.4;
        var d = 3.6 + ((i + 1) % 3) * 1.1;
        var h = 3.6 + (i % 4) * 1.15;

        var house = new THREE.Group();
        house.position.set(hx, 0, hz);
        house.rotation.y = -a + Math.PI * 0.5;

        var body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
        body.position.y = h * 0.5;
        body.castShadow = true;
        body.receiveShadow = true;
        house.add(body);

        // Pitched terracotta tile roof
        var roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 1.55, 4), roofMat);
        roof.position.y = h + 0.75;
        roof.rotation.y = Math.PI * 0.25;
        roof.castShadow = true;
        house.add(roof);

        // Occasional golden-domed civic pavilion (Refs 1 & 3)
        if (i % 7 === 0) {
          var dome = new THREE.Mesh(new THREE.SphereGeometry(w * 0.34, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), goldMat);
          dome.position.y = h + 0.15;
          house.add(dome);
        }
        g.add(house);
      }
    }

    // 2. Fortified Limestone Watchtowers along Outer Ring Wall (R = 87.2, Ref 1)
    for (var ti = 0; ti < 12; ti++) {
      var ta = (ti / 12) * Math.PI * 2;
      var tw = new THREE.Mesh(new THREE.BoxGeometry(5.2, 11.2, 5.2), stoneMat);
      tw.position.set(Math.cos(ta) * 87.2, 5.4, Math.sin(ta) * 87.2);
      tw.rotation.y = -ta;
      tw.castShadow = true;
      tw.receiveShadow = true;
      g.add(tw);
      var cap = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.75, 5.7), stoneMat);
      cap.position.set(Math.cos(ta) * 87.2, 11.2, Math.sin(ta) * 87.2);
      cap.rotation.y = -ta;
      g.add(cap);
    }

    // 3. Elevated Classical Aqueducts with Arches on Diagonal Axes (Refs 1 & 4)
    var diagAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (var di = 0; di < diagAngles.length; di++) {
      var da = diagAngles[di];
      var aq = new THREE.Group();
      aq.rotation.y = -da;
      // Span from R=26 to R=86
      var deck = new THREE.Mesh(new THREE.BoxGeometry(60.0, 1.2, 2.6), stoneMat);
      deck.position.set(56.0, 9.2, 0);
      deck.castShadow = true;
      deck.receiveShadow = true;
      aq.add(deck);
      for (var pi = 0; pi < 8; pi++) {
        var px = 28.5 + pi * 7.8;
        var pier = new THREE.Mesh(new THREE.BoxGeometry(1.5, 10.6, 2.4), stoneMat);
        pier.position.set(px, 4.1, 0);
        pier.castShadow = true;
        pier.receiveShadow = true;
        aq.add(pier);
      }
      g.add(aq);
    }

    // 4. Terraced Cascade Waterfall pouring from Acropolis South Plaza into Inner Canal (Ref 2)
    var fallMat = (window.GameGraphics && window.GameGraphics.createFluidWaterMaterial)
      ? window.GameGraphics.createFluidWaterMaterial(true, { flowX: 0.0, flowZ: 1.0, flowSpeed: 3.4, waveAmp: 0.04, deepColor: 0x1ca8c0, shallowColor: 0xdff8ff, opacity: 0.88 })
      : new THREE.MeshStandardMaterial({ color: 0xbef2ff, roughness: 0.12, transparent: true, opacity: 0.85 });
    var fall = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.8, 12, 12), fallMat);
    fall.position.set(0, 0.25, 26.25);
    fall.rotation.x = -0.28;
    fall.name = "Cascada_Acropolis_Atlantida";
    g.add(fall);

    return g;
  }

  // ===========================================================================
  // ENTRYPOINT: window.CivModules["atlantis"]
  // ===========================================================================

  window.CivModules["atlantis"] = function (root, helpers) {
    var THREE = (helpers && helpers.THREE) || window.THREE;
    if (!THREE || !root) return null;

    var group = new THREE.Group();
    group.name = "Civilizacion_Atlantida";
    root.add(group);

    var basePath = resolveBasePath(helpers);
    var loader = resolveLoader(THREE, helpers);

    // 1. Shimmering Turquoise Fluid Ocean Plane (R = 138 m, y = -0.45, radial rings for 3D wave swell)
    var seaTex = makeTurquoiseSeaTexture(THREE);
    var seaOpts = { flowX: 0.28, flowZ: -0.42, flowSpeed: 1.15, waveAmp: 0.12, deepColor: 0x064860, shallowColor: 0x1cc8d0, opacity: 0.94 };
    var seaMat = (window.GameGraphics && window.GameGraphics.createFluidWaterMaterial)
      ? window.GameGraphics.createFluidWaterMaterial(true, seaOpts)
      : new THREE.MeshPhysicalMaterial({
          color: 0x18b0c8,
          map: seaTex,
          roughness: 0.08,
          metalness: 0.18,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
          transparent: true,
          opacity: 0.94,
        });
    var seaMesh = new THREE.Mesh(new THREE.RingGeometry(0.2, 138, 72, 22), seaMat);
    seaMesh.rotation.x = -Math.PI / 2;
    seaMesh.position.y = -0.45;
    seaMesh.receiveShadow = false;
    seaMesh.name = "Mar_Turquesa_Atlantida";
    seaMesh.userData._gfxWaterKind = "turq";
    seaMesh.userData._gfxWaterOpts = seaOpts;
    group.add(seaMesh);

    // 2. Three Concentric Land Zones in Bright Mediterranean Travertine Limestone (Refs 1-4)
    var pbrBase = "assets/textures/pbr_real/";
    var tlQuay = new THREE.TextureLoader();
    var mkQuayTex = function(f, srgb, rep){
      var tx = tlQuay.load(pbrBase + f);
      tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
      tx.repeat.set(rep, rep);
      if (srgb && THREE.SRGBColorSpace) tx.colorSpace = THREE.SRGBColorSpace;
      else if (srgb && THREE.sRGBEncoding) tx.encoding = THREE.sRGBEncoding;
      return tx;
    };
    var travertineTex = makeTravertinePavingTexture(THREE);
    var stoneNorm = mkQuayTex("rock020_normal.png", false, 8);
    var acropolisTopMat = new THREE.MeshStandardMaterial({
      color: 0xf4eee0,
      map: travertineTex,
      normalMap: stoneNorm,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: 0.62,
      metalness: 0.03
    });
    var ring1TopMat = new THREE.MeshStandardMaterial({
      color: 0xebe3d2,
      map: travertineTex,
      normalMap: stoneNorm,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.66,
      metalness: 0.03
    });
    var ring2TopMat = new THREE.MeshStandardMaterial({
      color: 0xe3dac6,
      map: travertineTex,
      normalMap: stoneNorm,
      normalScale: new THREE.Vector2(0.36, 0.36),
      roughness: 0.70,
      metalness: 0.03
    });
    var quayMat = new THREE.MeshStandardMaterial({
      color: 0xdcd2be,
      map: travertineTex,
      normalMap: stoneNorm,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.76,
      metalness: 0.03
    });

    group.add(buildLandRing(THREE, 0, 26.0, 2.2, acropolisTopMat, quayMat));
    group.add(buildLandRing(THREE, 40.0, 56.0, 2.2, ring1TopMat, quayMat));
    group.add(buildLandRing(THREE, 70.0, 88.0, 2.2, ring2TopMat, quayMat));

    // Register walk zones for Acropolis & Concentric Land Rings
    safeAddWalkZone(helpers, 0, 0, 25.5, 0);
    safeAddWalkZone(helpers, 0, 0, 88.0, 0);

    // 3. Classical Limestone Fortified Ring Walls (NO orange toy walls! Inspired by Refs 1-4)
    var matLimestoneWall = new THREE.MeshStandardMaterial({
      color: 0xe4dcc8,
      map: travertineTex,
      normalMap: stoneNorm,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.72,
      metalness: 0.04,
    });
    var matTerracottaRoof = new THREE.MeshStandardMaterial({
      color: 0xb96846,
      roughness: 0.78,
      metalness: 0.02,
    });
    var matGoldAccent = new THREE.MeshStandardMaterial({
      color: 0xd9ad4a,
      roughness: 0.32,
      metalness: 0.35,
    });

    group.add(buildSegmentedRingWall(THREE, 25.4, 3.6, 1.2, matLimestoneWall, 0.24));
    group.add(buildSegmentedRingWall(THREE, 55.2, 4.4, 1.35, matLimestoneWall, 0.16));
    group.add(buildSegmentedRingWall(THREE, 87.2, 6.2, 1.6, matLimestoneWall, 0.12));

    // 4. Sacred Springs + Mediterranean Villas/Aqueducts/Waterfall + Organic Flora (Cypresses, Palms, Olives)
    var fountains = [
      buildSacredSpringFountain(THREE, -15.5, 13.5, true),
      buildSacredSpringFountain(THREE, +15.5, 13.5, false),
    ];
    for (var fi = 0; fi < fountains.length; fi++) {
      group.add(fountains[fi].group);
    }
    group.add(buildMediterraneanCityDistricts(THREE, matLimestoneWall, matTerracottaRoof, matGoldAccent));
    group.add(buildMediterraneanFlora(THREE));

    // 5. Load Blender 5.3 GLB Assets with THREE.GLTFLoader + THREE.LOD
    var templeHolder = new THREE.Group();
    var statueHolder = new THREE.Group();
    var bridgesHolder = new THREE.Group();
    var shipsHolder = new THREE.Group();
    group.add(templeHolder, statueHolder, bridgesHolder, shipsHolder);

    var animatedShips = [];
    var shipOrbits = [
      { radius: 33.0, angle: 0.4, speed: 0.14, dir: 1, scale: 0.88 },
      { radius: 33.0, angle: 3.6, speed: 0.14, dir: 1, scale: 0.85 },
      { radius: 63.0, angle: 1.1, speed: 0.09, dir: -1, scale: 1.02 },
      { radius: 63.0, angle: 4.3, speed: 0.09, dir: -1, scale: 0.98 },
      { radius: 98.0, angle: 0.7, speed: 0.065, dir: 1, scale: 1.15 },
      { radius: 98.0, angle: 3.9, speed: 0.065, dir: 1, scale: 1.12 },
    ];

    var loadPromises = [];
    if (loader) {
      // A. Grand Temple of Poseidon at (0, 0, 0)
      loadPromises.push(
        Promise.all([
          loadGLB(loader, basePath + "templo_poseidon_lod0.glb"),
          loadGLB(loader, basePath + "templo_poseidon_lod1.glb").catch(function () { return null; }),
        ]).then(function (res) {
          var lod = makeLOD(THREE, configureGLB(res[0]), res[1] ? configureGLB(res[1]) : null, 85, "Templo_Poseidon_LOD");
          templeHolder.add(lod);
        }).catch(function (e) { console.warn("[mod_atlantis] templo_poseidon:", e); })
      );

      // B. Colossal Golden Statue of Poseidon at (0, 0, 20.5)
      loadPromises.push(
        Promise.all([
          loadGLB(loader, basePath + "estatua_poseidon_lod0.glb"),
          loadGLB(loader, basePath + "estatua_poseidon_lod1.glb").catch(function () { return null; }),
        ]).then(function (res) {
          var lod = makeLOD(THREE, configureGLB(res[0]), res[1] ? configureGLB(res[1]) : null, 70, "Estatua_Poseidon_LOD");
          lod.position.set(0, 0, 20.5);
          statueHolder.add(lod);
        }).catch(function (e) { console.warn("[mod_atlantis] estatua_poseidon:", e); })
      );

      // C. 8 Navigable Arched Bridges (4 across Canal 1 at R=33, 4 across Canal 2 at R=63)
      loadPromises.push(
        Promise.all([
          loadGLB(loader, basePath + "puente_atlante_lod0.glb"),
          loadGLB(loader, basePath + "puente_atlante_lod1.glb").catch(function () { return null; }),
        ]).then(function (res) {
          var b0 = configureGLB(res[0]);
          var b1 = res[1] ? configureGLB(res[1]) : null;
          var bridgeRadii = [33.0, 63.0];
          var idx = 0;
          for (var ri = 0; ri < bridgeRadii.length; ri++) {
            var R = bridgeRadii[ri];
            for (var q = 0; q < 4; q++) {
              var ang = q * Math.PI * 0.5;
              var lod = makeLOD(
                THREE,
                idx === 0 ? b0 : b0.clone(true),
                b1 ? (idx === 0 ? b1 : b1.clone(true)) : null,
                80,
                "Puente_Atlante_" + idx
              );
              lod.position.set(Math.cos(ang) * R, 0, Math.sin(ang) * R);
              lod.rotation.y = -ang;
              bridgesHolder.add(lod);
              idx++;
            }
          }
        }).catch(function (e) { console.warn("[mod_atlantis] puente_atlante:", e); })
      );

      // D. 6 Atlantean Triremes gliding around the concentric sea rings
      loadPromises.push(
        Promise.all([
          loadGLB(loader, basePath + "trirreme_atlante_lod0.glb"),
          loadGLB(loader, basePath + "trirreme_atlante_lod1.glb").catch(function () { return null; }),
        ]).then(function (res) {
          var t0 = configureGLB(res[0]);
          var t1 = res[1] ? configureGLB(res[1]) : null;
          // Soft contact shadow texture under floating triremes (pilar 5: soft shadows -> boat feels floating)
          var shCan = document.createElement("canvas");
          shCan.width = 128; shCan.height = 128;
          var shCtx = shCan.getContext("2d");
          var shGrad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
          shGrad.addColorStop(0.0, "rgba(2, 18, 28, 0.56)");
          shGrad.addColorStop(0.55, "rgba(4, 24, 36, 0.28)");
          shGrad.addColorStop(1.0, "rgba(4, 24, 36, 0.0)");
          shCtx.fillStyle = shGrad;
          shCtx.fillRect(0, 0, 128, 128);
          var boatShadowMat = new THREE.MeshBasicMaterial({
            map: new THREE.CanvasTexture(shCan),
            transparent: true,
            depthWrite: false
          });
          for (var i = 0; i < shipOrbits.length; i++) {
            var so = shipOrbits[i];
            var lod = makeLOD(
              THREE,
              i === 0 ? t0 : t0.clone(true),
              t1 ? (i === 0 ? t1 : t1.clone(true)) : null,
              75,
              "Trirreme_Atlante_" + i
            );
            lod.scale.setScalar(so.scale);
            var shPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 12.5), boatShadowMat);
            shPlane.rotation.x = -Math.PI / 2;
            shPlane.position.y = 0.04;
            lod.add(shPlane);
            shipsHolder.add(lod);
            animatedShips.push({
              mesh: lod,
              radius: so.radius,
              angle: so.angle,
              speed: so.speed,
              dir: so.dir,
            });
          }
        }).catch(function (e) { console.warn("[mod_atlantis] trirreme_atlante:", e); })
      );
    }

    // 6. Continuous Animation Updater (Sea shimmer, Fountain jets, Orbiting Triremes)
    var updateFn = function (dt, elapsed) {
      var step = Number.isFinite(dt) && dt > 0 && dt < 0.25 ? dt : 0.016;
      var t = Number.isFinite(elapsed) ? elapsed : performance.now() * 0.001;

      if (seaTex) {
        seaTex.offset.x = (seaTex.offset.x + step * 0.015) % 1.0;
        seaTex.offset.y = (seaTex.offset.y + step * 0.012) % 1.0;
      }

      for (var fi2 = 0; fi2 < fountains.length; fi2++) {
        fountains[fi2].jet.scale.y = 0.88 + Math.sin(t * 4.5 + fi2 * 1.6) * 0.16;
      }

      for (var si = 0; si < animatedShips.length; si++) {
        var s = animatedShips[si];
        s.angle += s.dir * s.speed * step;
        var sx = Math.cos(s.angle) * s.radius;
        var sz = Math.sin(s.angle) * s.radius;
        var heave = Math.sin(t * 1.9 + si * 1.3) * 0.08 + Math.cos(t * 1.15 - si) * 0.035;
        s.mesh.position.set(sx, -0.40 + heave, sz);
        // Tangent heading + coupled wave pitch & roll
        s.mesh.rotation.y = -s.angle + (s.dir > 0 ? 0 : Math.PI);
        s.mesh.rotation.x = Math.cos(t * 1.7 + si * 1.1) * 0.032;
        s.mesh.rotation.z = Math.sin(t * 1.45 + si * 0.9) * 0.052;
      }
    };

    group.userData.update = updateFn;
    group.userData.ready = Promise.all(loadPromises).then(function () {
      if (window.GameGraphics && typeof window.GameGraphics.applyWetStone === "function") {
        window.GameGraphics.applyWetStone(group, "atlantis");
      }
    });
    root.userData = root.userData || {};
    root.userData.civUpdaters = root.userData.civUpdaters || [];
    root.userData.civUpdaters.push(updateFn);
    if (helpers && typeof helpers.registerUpdater === "function") {
      helpers.registerUpdater(updateFn);
    }

    return group;
  };
})();
