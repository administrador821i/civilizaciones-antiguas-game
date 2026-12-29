/**
 * Modulo Civilizacion: Chang'an · Palacio Daming de la Dinastia Tang (663 d.C.)
 * Agente: agente-eje-esfinge
 *
 * Composicion fiel al Palacio Daming:
 *   - Pabellon Hanyuan (Hanyuandian) en (0, 0, -24) sobre terraza escalonada Longwei Dao,
 *     columnas bermellon, mensulas dougong y tejado curvo vidriado con remates chiwei
 *   - Galerias laterales elevadas y pabellones gemelos flanqueantes (Xiangluan y Qifeng)
 *   - Estanque Imperial de Lotos (Taiye) en (0, 0, +28) con agua reflectante, lotos flotantes
 *     y Puente Arqueado de Marmol Blanco cruzando el eje ceremonial
 *   - Pabellones octogonales de jardin (Ting), sauces llorones (GLB LOD) y bosquecillos de bambu
 *     estrictamente apoyados en el suelo (y = 0, cero flotacion)
 *
 * Activos GLB (LOD0 + LOD1) en assets/blender/changan/:
 *   - pabellon_hanyuan_lod0/1.glb
 *   - pabellon_jardin_tang_lod0/1.glb
 *   - puente_marmol_tang_lod0/1.glb
 *   - sauce_bambu_tang_lod0/1.glb
 */
(function () {
  "use strict";

  window.CivModules = window.CivModules || {};

  var DEFAULT_BASE = "assets/blender/changan/";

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

  function seededRand(seed) {
    var s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return s - Math.floor(s);
  }

  function makeCourtyardTexture(THREE) {
    var size = 256;
    var canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    var c = canvas.getContext("2d");

    c.fillStyle = "#e2d5be";
    c.fillRect(0, 0, size, size);

    var n = 8;
    var step = size / n;
    for (var r = 0; r < n; r++) {
      for (var col = 0; col < n; col++) {
        var v = Math.floor(216 + seededRand(r * 23 + col * 11) * 20);
        c.fillStyle = "rgb(" + v + "," + Math.floor(v * 0.94) + "," + Math.floor(v * 0.83) + ")";
        c.fillRect(col * step + 1, r * step + 1, step - 2, step - 2);
      }
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeLotusPondTexture(THREE) {
    var size = 256;
    var canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    var c = canvas.getContext("2d");

    var g = c.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, "#1c8f8a");
    g.addColorStop(0.5, "#26a89c");
    g.addColorStop(1, "#187d7a");
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);

    c.lineWidth = 1.4;
    for (var i = 0; i < 28; i++) {
      var y = (i / 28) * size;
      c.strokeStyle = "rgba(198, 250, 238, 0.14)";
      c.beginPath();
      for (var x = 0; x <= size; x += 16) {
        var dy = Math.sin((x / size) * Math.PI * 4 + i * 0.9) * 3.0;
        if (x === 0) c.moveTo(x, y + dy);
        else c.lineTo(x, y + dy);
      }
      c.stroke();
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 2.5);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildWingGalleries(THREE) {
    // Elevated Tang wing corridors connecting Hanyuan Hall (0,0,-24) to flanking towers (±31, 0, -14)
    var g = new THREE.Group();
    g.name = "Galerias_Laterales_Hanyuan";

    var marbleMat = new THREE.MeshStandardMaterial({ color: 0xefe8dc, roughness: 0.48, metalness: 0.04 });
    var vermilionMat = new THREE.MeshStandardMaterial({ color: 0xc23624, roughness: 0.48, metalness: 0.04 });
    var roofMat = new THREE.MeshStandardMaterial({ color: 0x2a886c, roughness: 0.34, metalness: 0.06 });

    for (var side = -1; side <= 1; side += 2) {
      // Raised marble gallery base extending outward in X then angling forward to flanking pavilion
      var seg1 = new THREE.Mesh(new THREE.BoxGeometry(16.0, 4.4, 5.2), marbleMat);
      seg1.position.set(side * 24.0, 2.1, -24.0);
      seg1.castShadow = true;
      seg1.receiveShadow = true;
      g.add(seg1);

      var seg2 = new THREE.Mesh(new THREE.BoxGeometry(5.4, 4.4, 14.0), marbleMat);
      seg2.position.set(side * 31.0, 2.1, -18.5);
      seg2.castShadow = true;
      seg2.receiveShadow = true;
      g.add(seg2);

      // Raised square plinth for flanking Xiangluan / Qifeng pavilion
      var towerBase = new THREE.Mesh(new THREE.BoxGeometry(11.5, 4.8, 11.5), marbleMat);
      towerBase.position.set(side * 31.0, 2.3, -11.5);
      towerBase.castShadow = true;
      towerBase.receiveShadow = true;
      g.add(towerBase);

      // Vermilion gallery columns & glazed roof over corridor
      for (var c = 0; c < 4; c++) {
        var cx = side * (18.5 + c * 3.6);
        for (var rz = -1; rz <= 1; rz += 2) {
          var col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 4.2, 8), vermilionMat);
          col.position.set(cx, 6.4, -24.0 + rz * 1.9);
          col.castShadow = true;
          g.add(col);
        }
      }
      var corrRoof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 2.2, 4), roofMat);
      corrRoof.rotation.y = Math.PI / 4;
      corrRoof.scale.set(2.8, 1.0, 1.0);
      corrRoof.position.set(side * 24.0, 9.4, -24.0);
      corrRoof.castShadow = true;
      g.add(corrRoof);
    }

    return g;
  }

  function buildTaiyeLotusPond(THREE) {
    var g = new THREE.Group();
    g.name = "Estanque_Taiye_Lotos";
    var pondZ = 28.0;
    var pondW = 48.0;
    var pondD = 18.0;

    var pondTex = makeLotusPondTexture(THREE);
    var pondOpts = { flowX: 0.25, flowZ: 0.15, flowSpeed: 0.55, waveAmp: 0.035, deepColor: 0x0d5d58, shallowColor: 0x28b5a4, opacity: 0.90 };
    var waterMat = (window.GameGraphics && window.GameGraphics.createFluidWaterMaterial)
      ? window.GameGraphics.createFluidWaterMaterial(true, pondOpts)
      : new THREE.MeshPhysicalMaterial({
          color: 0x24a89e,
          map: pondTex,
          roughness: 0.08,
          metalness: 0.16,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
          transparent: true,
          opacity: 0.90,
        });
    var stoneMat = new THREE.MeshStandardMaterial({ color: 0xe8dfd0, roughness: 0.56, metalness: 0.04 });

    // Reflective jade-turquoise fluid water surface
    var water = new THREE.Mesh(new THREE.PlaneGeometry(pondW, pondD, 24, 12), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, -0.18, pondZ);
    water.name = "Estanque_Taiye_Agua";
    water.userData._gfxWaterKind = "turq";
    water.userData._gfxWaterOpts = pondOpts;
    water.receiveShadow = false;
    g.add(water);

    // Carved marble coping walls framing Taiye Pond
    var rimN = new THREE.Mesh(new THREE.BoxGeometry(pondW + 1.4, 0.45, 0.75), stoneMat);
    rimN.position.set(0, 0.08, pondZ - pondD * 0.5 - 0.35);
    rimN.receiveShadow = true;
    g.add(rimN);

    var rimS = rimN.clone();
    rimS.position.z = pondZ + pondD * 0.5 + 0.35;
    g.add(rimS);

    var rimE = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, pondD), stoneMat);
    rimE.position.set(pondW * 0.5 + 0.35, 0.08, pondZ);
    g.add(rimE);

    var rimW = rimE.clone();
    rimW.position.x = -(pondW * 0.5 + 0.35);
    g.add(rimW);

    // Floating Lotus Pads & Pink Lotus Blossoms (InstancedMesh)
    var padGeom = new THREE.CylinderGeometry(0.68, 0.68, 0.04, 12);
    var padMat = new THREE.MeshStandardMaterial({ color: 0x2d8a42, roughness: 0.58 });
    var flowerGeom = new THREE.ConeGeometry(0.28, 0.34, 7);
    flowerGeom.rotateX(Math.PI);
    var flowerMat = new THREE.MeshStandardMaterial({
      color: 0xf7a4bc,
      roughness: 0.45,
      emissive: 0x642236,
      emissiveIntensity: 0.14,
    });

    var lotusCoords = [];
    for (var i = 0; i < 64; i++) {
      var lx = (seededRand(i * 17.3) - 0.5) * (pondW - 5.0);
      if (Math.abs(lx) < 3.6) continue; // Keep marble bridge span clear
      var lz = pondZ + (seededRand(i * 29.1) - 0.5) * (pondD - 3.6);
      lotusCoords.push({ x: lx, z: lz, s: 0.65 + seededRand(i * 7.7) * 0.65, hasFlower: i % 3 === 0 });
    }

    var pads = new THREE.InstancedMesh(padGeom, padMat, lotusCoords.length);
    var flowers = new THREE.InstancedMesh(flowerGeom, flowerMat, lotusCoords.length);
    var dummy = new THREE.Object3D();
    for (var k = 0; k < lotusCoords.length; k++) {
      var lc = lotusCoords[k];
      dummy.position.set(lc.x, -0.15, lc.z);
      dummy.rotation.set(0, k * 1.4, 0);
      dummy.scale.setScalar(lc.s);
      dummy.updateMatrix();
      pads.setMatrixAt(k, dummy.matrix);

      dummy.position.set(lc.x, lc.hasFlower ? -0.02 : -2.0, lc.z);
      dummy.scale.setScalar(lc.hasFlower ? lc.s : 0.001);
      dummy.updateMatrix();
      flowers.setMatrixAt(k, dummy.matrix);
    }
    pads.instanceMatrix.needsUpdate = true;
    flowers.instanceMatrix.needsUpdate = true;
    g.add(pads, flowers);

    return { group: g, pondTex: pondTex };
  }

  function buildBambooGrovesAndLanterns(THREE) {
    var g = new THREE.Group();
    g.name = "Bambu_Y_Faroles_Tang";

    // Grounded Bamboo Groves flanking the Taiye pond & outer garden walls (y = 0, base at -0.08)
    var stalkGeom = new THREE.CylinderGeometry(0.06, 0.09, 5.8, 6);
    stalkGeom.translate(0, 2.82, 0);
    var bambooMat = new THREE.MeshStandardMaterial({ color: 0x4b8f38, roughness: 0.52, metalness: 0.02 });

    var groveCenters = [
      { x: -34, z: 18 }, { x: 34, z: 18 },
      { x: -35, z: 38 }, { x: 35, z: 38 },
      { x: -46, z: -6 }, { x: 46, z: -6 },
      { x: -44, z: 26 }, { x: 44, z: 26 },
    ];
    var stalks = [];
    for (var gi = 0; gi < groveCenters.length; gi++) {
      var gc = groveCenters[gi];
      for (var k = 0; k < 14; k++) {
        var ang = (k / 14) * Math.PI * 2 + gi;
        var rad = 0.6 + seededRand(gi * 41 + k * 7) * 2.8;
        stalks.push({
          x: gc.x + Math.cos(ang) * rad,
          z: gc.z + Math.sin(ang) * rad,
          s: 0.72 + seededRand(gi * 13 + k * 19) * 0.55,
          tilt: (seededRand(gi * 5 + k) - 0.5) * 0.14,
        });
      }
    }

    var bambooInst = new THREE.InstancedMesh(stalkGeom, bambooMat, stalks.length);
    bambooInst.castShadow = true;
    bambooInst.receiveShadow = true;
    var dummy = new THREE.Object3D();
    for (var si = 0; si < stalks.length; si++) {
      var st = stalks[si];
      dummy.position.set(st.x, 0, st.z);
      dummy.rotation.set(st.tilt, si * 0.9, -st.tilt * 0.6);
      dummy.scale.set(st.s, st.s, st.s);
      dummy.updateMatrix();
      bambooInst.setMatrixAt(si, dummy.matrix);
    }
    bambooInst.instanceMatrix.needsUpdate = true;
    g.add(bambooInst);

    // Ceremonial Tang Imperial Red Silk Lanterns along central approach (x = ±6.5, z = 4..16 and 40..54)
    var poleMat = new THREE.MeshStandardMaterial({ color: 0xb83020, roughness: 0.50, metalness: 0.04 });
    var lanternMat = new THREE.MeshStandardMaterial({
      color: 0xff5432,
      roughness: 0.35,
      emissive: 0xff6b26,
      emissiveIntensity: 0.85,
    });
    var lanternZs = [4.0, 12.0, 42.0, 50.0];
    var lanterns = [];
    for (var li = 0; li < lanternZs.length; li++) {
      for (var sx = -1; sx <= 1; sx += 2) {
        var lg = new THREE.Group();
        lg.position.set(sx * 7.2, 0, lanternZs[li]);
        var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.13, 4.4, 8), poleMat);
        pole.position.y = 2.15;
        pole.castShadow = true;
        lg.add(pole);

        var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), lanternMat);
        bulb.scale.set(1.0, 1.32, 1.0);
        bulb.position.y = 4.45;
        lg.add(bulb);
        g.add(lg);
        lanterns.push(bulb);
      }
    }

    return { group: g, lanterns: lanterns };
  }

  // ===========================================================================
  // ENTRYPOINT: window.CivModules["changan"]
  // ===========================================================================

  window.CivModules["changan"] = function (root, helpers) {
    var THREE = (helpers && helpers.THREE) || window.THREE;
    if (!THREE || !root) return null;

    var group = new THREE.Group();
    group.name = "Civilizacion_Changan_Tang";
    root.add(group);

    var basePath = resolveBasePath(helpers);
    var loader = resolveLoader(THREE, helpers);

    // 1. Imperial Daming Courtyard Pavement (y = 0) + Garden Lawn Strips
    var courtTex = makeCourtyardTexture(THREE);
    var courtMat = new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.72, metalness: 0.02 });
    var court = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), courtMat);
    court.rotation.x = -Math.PI / 2;
    court.position.y = 0.005;
    court.receiveShadow = true;
    group.add(court);

    // Register walk zones across imperial plaza & garden
    safeAddWalkZone(helpers, 0, 10, 68.0, 0);

    // 2. Flanking Wing Galleries & Twin Tower Plinths
    group.add(buildWingGalleries(THREE));

    // 3. Taiye Imperial Lotus Pond
    var pondData = buildTaiyeLotusPond(THREE);
    group.add(pondData.group);

    // 4. Bamboo Groves & Ceremonial Tang Lanterns
    var decorData = buildBambooGrovesAndLanterns(THREE);
    group.add(decorData.group);

    // 5. Load Blender 5.3 GLB Assets with THREE.GLTFLoader + THREE.LOD
    var hanyuanHolder = new THREE.Group();
    var pavilionsHolder = new THREE.Group();
    var bridgeHolder = new THREE.Group();
    var willowsHolder = new THREE.Group();
    group.add(hanyuanHolder, pavilionsHolder, bridgeHolder, willowsHolder);

    var loadPromises = [];
    if (loader) {
      // A. Hanyuan Hall (Hanyuandian) at (0, 0, -24) facing South (+Z)
      loadPromises.push(
        Promise.all([
          loadGLB(loader, basePath + "pabellon_hanyuan_lod0.glb"),
          loadGLB(loader, basePath + "pabellon_hanyuan_lod1.glb").catch(function () { return null; }),
        ]).then(function (res) {
          var lod = makeLOD(THREE, configureGLB(res[0]), res[1] ? configureGLB(res[1]) : null, 85, "Pabellon_Hanyuan_LOD");
          lod.position.set(0, 0, -24.0);
          hanyuanHolder.add(lod);
        }).catch(function (e) { console.warn("[mod_changan] pabellon_hanyuan:", e); })
      );

      // B. 4 Octagonal Tang Pavilions: 2 flanking Hanyuan Towers (Xiangluan/Qifeng) + 2 Taiye Pond Garden Ting
      loadPromises.push(
        Promise.all([
          loadGLB(loader, basePath + "pabellon_jardin_tang_lod0.glb"),
          loadGLB(loader, basePath + "pabellon_jardin_tang_lod1.glb").catch(function () { return null; }),
        ]).then(function (res) {
          var p0 = configureGLB(res[0]);
          var p1 = res[1] ? configureGLB(res[1]) : null;
          var specs = [
            { x: -31.0, y: 4.7, z: -11.5, s: 1.28, name: "Pabellon_Xiangluan" },
            { x: +31.0, y: 4.7, z: -11.5, s: 1.28, name: "Pabellon_Qifeng" },
            { x: -29.5, y: 0.0, z: +28.0, s: 0.96, name: "Pabellon_Jardin_Oeste" },
            { x: +29.5, y: 0.0, z: +28.0, s: 0.96, name: "Pabellon_Jardin_Este" },
          ];
          for (var i = 0; i < specs.length; i++) {
            var sp = specs[i];
            var lod = makeLOD(
              THREE,
              i === 0 ? p0 : p0.clone(true),
              p1 ? (i === 0 ? p1 : p1.clone(true)) : null,
              75,
              sp.name + "_LOD"
            );
            lod.position.set(sp.x, sp.y, sp.z);
            lod.scale.setScalar(sp.s);
            pavilionsHolder.add(lod);
          }
        }).catch(function (e) { console.warn("[mod_changan] pabellon_jardin_tang:", e); })
      );

      // C. Arched White-Marble Bridge spanning Taiye Lotus Pond at (0, 0, +28) along North-South axis
      loadPromises.push(
        Promise.all([
          loadGLB(loader, basePath + "puente_marmol_tang_lod0.glb"),
          loadGLB(loader, basePath + "puente_marmol_tang_lod1.glb").catch(function () { return null; }),
        ]).then(function (res) {
          var lod = makeLOD(THREE, configureGLB(res[0]), res[1] ? configureGLB(res[1]) : null, 75, "Puente_Marmol_Tang_LOD");
          lod.position.set(0, 0, 28.0);
          lod.rotation.y = Math.PI * 0.5;
          bridgeHolder.add(lod);
        }).catch(function (e) { console.warn("[mod_changan] puente_marmol_tang:", e); })
      );

      // D. 14 Weeping Willows strictly grounded at y = 0 framing Taiye Pond & Imperial Gardens
      loadPromises.push(
        Promise.all([
          loadGLB(loader, basePath + "sauce_bambu_tang_lod0.glb"),
          loadGLB(loader, basePath + "sauce_bambu_tang_lod1.glb").catch(function () { return null; }),
        ]).then(function (res) {
          var w0 = configureGLB(res[0]);
          var w1 = res[1] ? configureGLB(res[1]) : null;
          var willowCoords = [
            { x: -16.0, z: 16.5, s: 1.02, r: 0.4 },
            { x: +16.0, z: 16.5, s: 0.98, r: 2.2 },
            { x: -24.5, z: 17.0, s: 1.12, r: 1.3 },
            { x: +24.5, z: 17.0, s: 1.08, r: 4.1 },
            { x: -15.5, z: 39.5, s: 0.95, r: 3.0 },
            { x: +15.5, z: 39.5, s: 1.04, r: 5.2 },
            { x: -25.0, z: 39.0, s: 1.15, r: 0.9 },
            { x: +25.0, z: 39.0, s: 1.06, r: 2.7 },
            { x: -39.0, z: 10.0, s: 1.10, r: 1.8 },
            { x: +39.0, z: 10.0, s: 1.05, r: 3.9 },
            { x: -40.0, z: 32.0, s: 0.94, r: 4.8 },
            { x: +40.0, z: 32.0, s: 0.96, r: 0.2 },
            { x: -22.0, z: 48.0, s: 1.02, r: 2.1 },
            { x: +22.0, z: 48.0, s: 1.00, r: 5.5 },
          ];
          for (var i = 0; i < willowCoords.length; i++) {
            var wc = willowCoords[i];
            var lod = makeLOD(
              THREE,
              i === 0 ? w0 : w0.clone(true),
              w1 ? (i === 0 ? w1 : w1.clone(true)) : null,
              70,
              "Sauce_Tang_" + i + "_LOD"
            );
            lod.position.set(wc.x, 0, wc.z);
            lod.rotation.y = wc.r;
            lod.scale.setScalar(wc.s);
            willowsHolder.add(lod);
          }
        }).catch(function (e) { console.warn("[mod_changan] sauce_bambu_tang:", e); })
      );
    }

    // 6. Continuous Animation Updater (Lotus Pond shimmer + warm lantern pulse)
    var updateFn = function (dt, elapsed) {
      var step = Number.isFinite(dt) && dt > 0 && dt < 0.25 ? dt : 0.016;
      var t = Number.isFinite(elapsed) ? elapsed : performance.now() * 0.001;

      if (pondData.pondTex) {
        pondData.pondTex.offset.x = (pondData.pondTex.offset.x + step * 0.012) % 1.0;
        pondData.pondTex.offset.y = Math.sin(t * 0.35) * 0.025;
      }
      var lts = decorData.lanterns;
      for (var i = 0; i < lts.length; i++) {
        lts[i].position.x = Math.sin(t * 1.6 + i * 0.9) * 0.05;
      }
    };

    group.userData.update = updateFn;
    group.userData.ready = Promise.all(loadPromises);
    root.userData = root.userData || {};
    root.userData.civUpdaters = root.userData.civUpdaters || [];
    root.userData.civUpdaters.push(updateFn);
    if (helpers && typeof helpers.registerUpdater === "function") {
      helpers.registerUpdater(updateFn);
    }

    return group;
  };
})();
