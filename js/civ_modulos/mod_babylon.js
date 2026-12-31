/**
 * Módulo Civilización: Babilonia Imperial (babylon)
 * Agente: agente-guardianes
 *
 * Elementos monumentales (GLB Blender 5.3 LOD0/LOD1 + entorno vivo Three.js):
 *   - Puerta de Ishtar (0, 0, 52) en ladrillo vidriado azul cobalto + toros/dragones dorados
 *   - Vía Procesional pavimentada con muros de leones dorados (z ∈ [10, 62])
 *   - Gran Zigurat Etemenanki de 7 niveles (0, 0, -26) con santuario azul en la cima
 *   - Jardines Colgantes en terrazas abovedadas (42, 0, 8) con cascadas y vegetación pegada al suelo
 *   - Palacio Real occidental (-42, 0, 8), canales del Éufrates, palmeras arraigadas y ciudadanos caminando
 */
(function () {
  "use strict";

  window.CivModules = window.CivModules || {};

  function getTHREE(helpers) {
    return (helpers && helpers.THREE) || window.THREE;
  }

  function getLoader(THREE, helpers) {
    if (helpers && helpers.gltfLoader) return helpers.gltfLoader;
    if (THREE && typeof THREE.GLTFLoader === "function") return new THREE.GLTFLoader();
    if (typeof window.GLTFLoader === "function") return new window.GLTFLoader();
    return null;
  }

  function prepGLBMesh(obj) {
    obj.traverse(function (c) {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
        if (c.material) {
          var mats = Array.isArray(c.material) ? c.material : [c.material];
          for (var i = 0; i < mats.length; i++) {
            var m = mats[i];
            if (m && m.isMeshStandardMaterial) {
              var nm = ((m.name || "") + " " + (c.name || "")).toLowerCase();
              m.envMapIntensity = 0.85;
              m.map = null;
              m.metalnessMap = null;
              m.roughnessMap = null;
              if (/gold|oro|bull|dragon|relief/.test(nm)) {
                m.color.setHex(0xf4c84a); m.metalness = 0.52; m.roughness = 0.26;
                if (m.emissive) { m.emissive.setHex(0x402a00); m.emissiveIntensity = 0.30; }
              } else if (/blue|azul|ishtar|lapis|cobalt|glaze|shrine/.test(nm)) {
                m.color.setHex(0x1f5fb0); m.metalness = 0.08; m.roughness = 0.34;
              } else if (/water|agua|cascad|turq/.test(nm)) {
                m.color.setHex(0x1eb4c4); m.metalness = 0.12; m.roughness = 0.18;
              } else if (/veg|leaf|foliag|green|verde|palm|tree|garden/.test(nm)) {
                m.color.setHex(0x329442); m.metalness = 0.0; m.roughness = 0.78;
              } else {
                m.color.setHex(0xdcb886); m.metalness = 0.04; m.roughness = 0.78;
              }
              m.needsUpdate = true;
            }
          }
        }
      }
    });
  }

  function loadLODPair(THREE, loader, baseUrl, namePrefix, lodDist, fallbackFn) {
    var lod = new THREE.LOD();
    lod.name = "LOD_" + namePrefix;

    var loadOne = function (url) {
      return new Promise(function (resolve, reject) {
        if (!loader) return reject(new Error("No GLTFLoader"));
        loader.load(
          url,
          function (gltf) {
            var s = gltf.scene || (gltf.scenes && gltf.scenes[0]);
            if (!s) return reject(new Error("Empty GLB"));
            prepGLBMesh(s);
            resolve(s);
          },
          undefined,
          reject
        );
      });
    };

    var p = Promise.all([
      loadOne(baseUrl + namePrefix + "_lod0.glb"),
      loadOne(baseUrl + namePrefix + "_lod1.glb").catch(function () { return null; }),
    ])
      .then(function (res) {
        lod.addLevel(res[0], 0);
        if (res[1]) lod.addLevel(res[1], lodDist);
      })
      .catch(function () {
        if (typeof fallbackFn === "function") lod.addLevel(fallbackFn(), 0);
      });

    return { lod: lod, promise: p };
  }

  function addPalmTree(THREE, parent, x, z, scale) {
    var g = new THREE.Group();
    g.position.set(x, 0, z);
    var trunkMat = new THREE.MeshStandardMaterial({ color: 0x8f6b46, roughness: 0.85, metalness: 0.02 });
    var leafMat = new THREE.MeshStandardMaterial({ color: 0x3b8a3e, roughness: 0.68, metalness: 0.0 });
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * scale, 0.36 * scale, 7.2 * scale, 8), trunkMat);
    trunk.position.y = 3.4 * scale; // buried 0.2m into ground (zero floating)
    trunk.castShadow = true;
    g.add(trunk);
    for (var i = 0; i < 8; i++) {
      var a = (i / 8) * Math.PI * 2;
      var frond = new THREE.Mesh(new THREE.BoxGeometry(2.6 * scale, 0.12 * scale, 0.65 * scale), leafMat);
      frond.position.set(Math.cos(a) * 1.15 * scale, 6.8 * scale, Math.sin(a) * 1.15 * scale);
      frond.rotation.set(0, -a, -0.35);
      frond.castShadow = true;
      g.add(frond);
    }
    parent.add(g);
  }

  window.CivModules["babylon"] = function (root, helpers) {
    helpers = helpers || {};
    var THREE = getTHREE(helpers);
    if (!THREE) return null;

    var loader = getLoader(THREE, helpers);
    var baseUrl = (helpers.assetBase || "assets/blender/babylon/");
    if (!baseUrl.endsWith("/")) baseUrl += "/";

    var group = new THREE.Group();
    group.name = "Civilizacion_Babilonia_Imperial";
    root.add(group);

    // 1. Desert & Fertile Euphrates Ground Base (warm ochre sand + Processional Way)
    var groundMat = new THREE.MeshStandardMaterial({ color: 0xd9be8c, roughness: 0.90, metalness: 0.02 });
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    group.add(ground);

    // Processional Way flagstones (z from 8 to 88, width 12 m)
    var wayMat = new THREE.MeshStandardMaterial({ color: 0xe2c79a, roughness: 0.78, metalness: 0.04 });
    var way = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.08, 86.0), wayMat);
    way.position.set(0, 0.04, 46);
    way.receiveShadow = true;
    group.add(way);

    // Flanking Cobalt-Blue Glazed Processional Walls with Golden Lion Relief Bands
    var blueWallMat = new THREE.MeshStandardMaterial({ color: 0x2662b8, roughness: 0.34, metalness: 0.06 });
    var goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xeab946, roughness: 0.32, metalness: 0.50, emissive: 0x3b2a08, emissiveIntensity: 0.2 });
    for (var s = -1; s <= 1; s += 2) {
      var pw = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.2, 26.0), blueWallMat);
      pw.position.set(s * 7.8, 2.6, 30.0);
      pw.castShadow = true;
      pw.receiveShadow = true;
      group.add(pw);

      var trim = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.45, 26.2), goldTrimMat);
      trim.position.set(s * 7.8, 4.9, 30.0);
      group.add(trim);
    }

    // 2. Euphrates Fluid Canal & Reflecting Basins flanking the gardens
    var euphratesOpts = { flowX: 0.0, flowZ: -1.0, flowSpeed: 1.65, waveAmp: 0.075, deepColor: 0x095866, shallowColor: 0x26b9c2, opacity: 0.92 };
    var waterMat = (window.GameGraphics && window.GameGraphics.createFluidWaterMaterial)
      ? window.GameGraphics.createFluidWaterMaterial(true, euphratesOpts)
      : new THREE.MeshStandardMaterial({
          color: 0x2ca9b8,
          roughness: 0.14,
          metalness: 0.15,
          emissive: 0x0b3a44,
          emissiveIntensity: 0.25,
        });
    var canal = new THREE.Mesh(new THREE.PlaneGeometry(24, 190, 14, 48), waterMat);
    canal.rotation.x = -Math.PI / 2;
    canal.position.set(78, 0.06, 0);
    canal.name = "Canal_Eufrates_Agua";
    canal.userData._gfxWaterKind = "river";
    canal.userData._gfxWaterOpts = euphratesOpts;
    group.add(canal);

    // Reflecting garden pool in front of Hanging Gardens
    var gardenPool = new THREE.Mesh(new THREE.PlaneGeometry(22, 10, 14, 8), waterMat);
    gardenPool.rotation.x = -Math.PI / 2;
    gardenPool.position.set(42, 0.07, 27);
    gardenPool.name = "Estanque_Jardines_Agua";
    gardenPool.userData._gfxWaterKind = "turq";
    group.add(gardenPool);

    // 3. Load Hero Blender GLBs (LOD0 + LOD1)
    // 3a. Ishtar Gate at (0, 0, 52)
    var ishtar = loadLODPair(THREE, loader, baseUrl, "ishtar_gate", 75, function () {
      var m = new THREE.Mesh(new THREE.BoxGeometry(20, 15, 8), blueWallMat);
      m.position.y = 7.5;
      return m;
    });
    ishtar.lod.position.set(0, 0, 52);
    group.add(ishtar.lod);

    // 3b. Etemenanki Ziggurat at (0, 0, -26)
    var zigg = loadLODPair(THREE, loader, baseUrl, "ziggurat_etemenanki", 95, function () {
      var m = new THREE.Mesh(new THREE.BoxGeometry(48, 36, 48), wayMat);
      m.position.y = 18;
      return m;
    });
    zigg.lod.position.set(0, 0, -26);
    group.add(zigg.lod);

    // 3c. Hanging Gardens of Babylon at (42, 0, 8)
    var gardens = loadLODPair(THREE, loader, baseUrl, "hanging_gardens", 85, function () {
      var m = new THREE.Mesh(new THREE.BoxGeometry(28, 16, 22), wayMat);
      m.position.y = 8;
      return m;
    });
    gardens.lod.position.set(42, 0, 8);
    group.add(gardens.lod);

    // 3d. Royal Palace Courtyard Wing on West (-42, 0, 8) — warm ochre + blue trim
    var palaceMat = new THREE.MeshStandardMaterial({ color: 0xdcb984, roughness: 0.78, metalness: 0.04 });
    var palMain = new THREE.Mesh(new THREE.BoxGeometry(28, 10, 22), palaceMat);
    palMain.position.set(-42, 5, 8);
    palMain.castShadow = true;
    palMain.receiveShadow = true;
    group.add(palMain);
    var palTrim = new THREE.Mesh(new THREE.BoxGeometry(28.4, 1.2, 22.4), blueWallMat);
    palTrim.position.set(-42, 10.4, 8);
    group.add(palTrim);

    // 4. Grounded Date Palms lining the Processional Way & Euphrates Canal
    var palmCoords = [
      [-12, 24], [12, 24], [-12, 38], [12, 38], [-12, 64], [12, 64],
      [62, -24], [62, -6], [62, 12], [62, 30], [62, 48],
      [28, 28], [56, 28], [-24, -4], [-24, 20],
    ];
    for (var pi = 0; pi < palmCoords.length; pi++) {
      addPalmTree(THREE, group, palmCoords[pi][0], palmCoords[pi][1], 0.9 + (pi % 3) * 0.14);
    }

    // 5. Animated Citizens on the Processional Way & Euphrates Boats
    var citizens = [];
    var robeColors = [0xd94b3d, 0x2c6eb5, 0xe8b948, 0xf0e0c0];
    for (var ci = 0; ci < 12; ci++) {
      var cGroup = new THREE.Group();
      var body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.32, 1.45, 8),
        new THREE.MeshStandardMaterial({ color: robeColors[ci % robeColors.length], roughness: 0.75 })
      );
      body.position.y = 0.725;
      var head = new THREE.Mesh(
        new THREE.SphereGeometry(0.20, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xc9966b, roughness: 0.7 })
      );
      head.position.y = 1.62;
      cGroup.add(body);
      cGroup.add(head);
      var cx = (ci % 2 === 0 ? -2.2 : 2.2) + ((ci % 3) - 1) * 0.7;
      var cz = 14 + ci * 5.2;
      cGroup.position.set(cx, 0.08, cz);
      cGroup.userData = { baseZ: cz, speed: 0.7 + (ci % 3) * 0.25, dir: ci % 2 === 0 ? 1 : -1 };
      group.add(cGroup);
      citizens.push(cGroup);
    }

    // 6. Walk Zones for free exploration
    if (typeof helpers.addWalkZone === "function") {
      helpers.addWalkZone({ xMin: -100, xMax: 100, zMin: -95, zMax: 95, y: 0 });
    }

    // 7. Continuous Animation Updater
    root.userData = root.userData || {};
    root.userData.civUpdaters = root.userData.civUpdaters || [];
    root.userData.civUpdaters.push(function (elapsed, dt) {
      var step = Math.min(dt || 0.016, 0.05);
      waterMat.emissiveIntensity = 0.22 + 0.08 * Math.sin(elapsed * 2.1);
      for (var i = 0; i < citizens.length; i++) {
        var u = citizens[i].userData;
        citizens[i].position.z += u.dir * u.speed * step;
        if (citizens[i].position.z > 76) u.dir = -1;
        if (citizens[i].position.z < 12) u.dir = 1;
        citizens[i].position.y = 0.08 + Math.abs(Math.sin(elapsed * 5.5 + i)) * 0.06;
      }
    });

    return {
      group: group,
      ready: Promise.all([ishtar.promise, zigg.promise, gardens.promise]),
    };
  };
})();
