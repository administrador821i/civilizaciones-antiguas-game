/**
 * Módulo Civilización: Angkor Wat · Imperio Jemer (angkor)
 * Agente: agente-guardianes
 *
 * Elementos monumentales (GLB Blender 5.3 LOD0/LOD1 + entorno vivo Three.js):
 *   - Templo Central con 5 torres en capullo de loto (quincunce) sobre 3 terrazas
 *     concéntricas y largas galerías columnadas en (0, 0, -14)
 *   - Calzada monumental con balaustradas de serpientes Naga de 7 cabezas en (0, 0, 50)
 *   - Amplio foso perimetral reflectante rodeando el complejo sagrado
 *   - Selva y palmeras jemeres instanciadas desde GLB y apoyadas exactamente en el suelo
 *   - Barcas jemeres navegando suavemente en el foso y flores de loto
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
              if (/gold|oro|spire|finial/.test(nm)) {
                m.color.setHex(0xf2c44e); m.metalness = 0.52; m.roughness = 0.26;
                if (m.emissive) { m.emissive.setHex(0x3d2800); m.emissiveIntensity = 0.28; }
              } else if (/leaf|frond|green|verde|palm_crown|foliag/.test(nm)) {
                m.color.setHex(0x2f8c3c); m.metalness = 0.0; m.roughness = 0.78;
              } else if (/trunk|bark|wood|madera/.test(nm)) {
                m.color.setHex(0x8c6844); m.metalness = 0.02; m.roughness = 0.86;
              } else {
                m.color.setHex(0xd2be9b); m.metalness = 0.04; m.roughness = 0.80;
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
        return res;
      })
      .catch(function () {
        if (typeof fallbackFn === "function") lod.addLevel(fallbackFn(), 0);
        return null;
      });

    return { lod: lod, promise: p };
  }

  window.CivModules["angkor"] = function (root, helpers) {
    helpers = helpers || {};
    var THREE = getTHREE(helpers);
    if (!THREE) return null;

    var loader = getLoader(THREE, helpers);
    var baseUrl = (helpers.assetBase || "assets/blender/angkor/");
    if (!baseUrl.endsWith("/")) baseUrl += "/";

    var group = new THREE.Group();
    group.name = "Civilizacion_Angkor_Wat";
    root.add(group);

    // 1. Lush Tropical Jungle Terrain Base + Sacred Temple Island
    var grassMat = new THREE.MeshStandardMaterial({ color: 0x4b7f40, roughness: 0.88, metalness: 0.02 });
    var ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), grassMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    group.add(ground);

    // 2. Wide Reflecting Perimeter Moat (Foso perimetral fluido 7 pilares)
    // Water ring from radius ~48 to ~82 centered on temple (0, 0, -14)
    var moatOpts = { flowX: 0.14, flowZ: 0.10, flowSpeed: 0.55, waveAmp: 0.045, deepColor: 0x0b4c52, shallowColor: 0x26a6a0, opacity: 0.93 };
    var moatMat = (window.GameGraphics && window.GameGraphics.createFluidWaterMaterial)
      ? window.GameGraphics.createFluidWaterMaterial(true, moatOpts)
      : new THREE.MeshStandardMaterial({
          color: 0x268f94,
          roughness: 0.14,
          metalness: 0.16,
          emissive: 0x0a3438,
          emissiveIntensity: 0.25,
        });
    var moatWater = new THREE.Mesh(new THREE.PlaneGeometry(176, 176, 40, 40), moatMat);
    moatWater.rotation.x = -Math.PI / 2;
    moatWater.position.set(0, 0.06, -14);
    moatWater.name = "Foso_Angkor_Agua";
    moatWater.userData._gfxWaterKind = "turq";
    moatWater.userData._gfxWaterOpts = moatOpts;
    group.add(moatWater);

    // Raised Inner Temple Island rising above moat (92×92 m, y = 0..0.45 m)
    var islandMat = new THREE.MeshStandardMaterial({ color: 0x5c8446, roughness: 0.86, metalness: 0.02 });
    var island = new THREE.Mesh(new THREE.BoxGeometry(92, 0.48, 92), islandMat);
    island.position.set(0, 0.24, -14);
    island.receiveShadow = true;
    group.add(island);

    // Sandstone Courtyard with real Rock020 normal map + Reflecting Lotus Ponds flanking the inner causeway
    var tlAng = new THREE.TextureLoader();
    var angNorm = tlAng.load("assets/textures/pbr_real/rock020_normal.png");
    angNorm.wrapS = angNorm.wrapT = THREE.RepeatWrapping;
    angNorm.repeat.set(10, 10);
    var stoneMat = new THREE.MeshStandardMaterial({ color: 0xd0c0a2, normalMap: angNorm, normalScale: new THREE.Vector2(0.45, 0.45), roughness: 0.76, metalness: 0.04 });
    var court = new THREE.Mesh(new THREE.BoxGeometry(74, 0.12, 74), stoneMat);
    court.position.set(0, 0.50, -14);
    court.receiveShadow = true;
    group.add(court);

    // Twin symmetrical reflecting lotus ponds inside the courtyard
    for (var s = -1; s <= 1; s += 2) {
      var pond = new THREE.Mesh(new THREE.PlaneGeometry(14, 10, 12, 10), moatMat);
      pond.rotation.x = -Math.PI / 2;
      pond.position.set(s * 20, 0.58, 22);
      pond.name = "Estanque_Angkor_" + (s > 0 ? "E" : "O");
      pond.userData._gfxWaterKind = "turq";
      group.add(pond);
    }

    // 3. Load Hero Blender GLBs (LOD0 + LOD1)
    // 3a. Central Quincunx Lotus-Tower Temple at (0, 0.55, -14)
    var quincunx = loadLODPair(THREE, loader, baseUrl, "angkor_quincunce", 100, function () {
      var m = new THREE.Mesh(new THREE.BoxGeometry(52, 28, 52), stoneMat);
      m.position.y = 14;
      return m;
    });
    quincunx.lod.position.set(0, 0.55, -14);
    group.add(quincunx.lod);

    // 3b. Naga Serpent Balustrade Causeway spanning the South moat (0, 0, 52)
    var causeway = loadLODPair(THREE, loader, baseUrl, "angkor_naga_calzada", 85, function () {
      var m = new THREE.Mesh(new THREE.BoxGeometry(10, 1.5, 48), stoneMat);
      m.position.y = 0.75;
      return m;
    });
    causeway.lod.position.set(0, 0, 52);
    group.add(causeway.lod);

    // 3c. Instanced Khmer Palms along the outer moat banks & jungle perimeter (grounded at y = 0!)
    var palmCoords = [
      [-94, -76], [-94, -42], [-94, -8], [-94, 26], [-94, 60], [-94, 86],
      [94, -76], [94, -42], [94, -8], [94, 26], [94, 60], [94, 86],
      [-64, 84], [-34, 84], [-14, 84], [14, 84], [34, 84], [64, 84],
      [-58, -106], [-22, -106], [22, -106], [58, -106],
      [-36, 20], [36, 20], [-36, -48], [36, -48],
    ];
    var palmsPromise = Promise.all([
      new Promise(function (resolve, reject) {
        if (!loader) return reject(new Error("No GLTFLoader"));
        loader.load(baseUrl + "angkor_palmera_lod0.glb", function (g) {
          var o = g.scene || (g.scenes && g.scenes[0]);
          prepGLBMesh(o);
          resolve(o);
        }, undefined, reject);
      }),
      new Promise(function (resolve) {
        if (!loader) return resolve(null);
        loader.load(baseUrl + "angkor_palmera_lod1.glb", function (g) {
          var o = g.scene || (g.scenes && g.scenes[0]);
          prepGLBMesh(o);
          resolve(o);
        }, undefined, function () { resolve(null); });
      }),
    ])
      .then(function (models) {
        var p0 = models[0];
        var p1 = models[1];
        for (var i = 0; i < palmCoords.length; i++) {
          var px = palmCoords[i][0];
          var pz = palmCoords[i][1];
          var isIsland = (Math.abs(px) < 44 && pz > -56 && pz < 28);
          var py = isIsland ? 0.45 : 0.0;
          var pLOD = new THREE.LOD();
          pLOD.position.set(px, py, pz);
          pLOD.rotation.y = (i * 1.37) % (Math.PI * 2);
          var sc = 0.85 + (i % 4) * 0.14;
          pLOD.scale.set(sc, sc, sc);
          pLOD.addLevel(p0.clone(true), 0);
          if (p1) pLOD.addLevel(p1.clone(true), 70);
          group.add(pLOD);
        }
      })
      .catch(function () {
        // Simple fallback palms grounded at y=0
        var tMat = new THREE.MeshStandardMaterial({ color: 0x806040, roughness: 0.85 });
        var lMat = new THREE.MeshStandardMaterial({ color: 0x3b853e, roughness: 0.68 });
        for (var i = 0; i < palmCoords.length; i++) {
          var tr = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, 8, 6), tMat);
          tr.position.set(palmCoords[i][0], 3.8, palmCoords[i][1]);
          var cr = new THREE.Mesh(new THREE.SphereGeometry(2.2, 8, 6), lMat);
          cr.position.set(palmCoords[i][0], 8.2, palmCoords[i][1]);
          group.add(tr);
          group.add(cr);
        }
      });

    // 4. Khmer Wooden Boats gliding gently on the reflecting moat
    var boats = [];
    var boatMat = new THREE.MeshStandardMaterial({ color: 0x8b5a36, roughness: 0.78 });
    var canopyMat = new THREE.MeshStandardMaterial({ color: 0xd9a84e, roughness: 0.72 });
    var boatOrbits = [
      { cx: -66, cz: -14, r: 0, zMin: -62, zMax: 34, speed: 1.4, axis: "z" },
      { cx: 66, cz: -14, r: 0, zMin: -62, zMax: 34, speed: -1.2, axis: "z" },
      { cx: 0, cz: -82, r: 0, xMin: -58, xMax: 58, speed: 1.3, axis: "x" },
    ];
    for (var bi = 0; bi < boatOrbits.length; bi++) {
      var bg = new THREE.Group();
      var hull = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 5.2), boatMat);
      hull.position.y = 0.22;
      var roof = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 2.2), canopyMat);
      roof.position.y = 0.85;
      bg.add(hull);
      bg.add(roof);
      if (boatOrbits[bi].axis === "x") bg.rotation.y = Math.PI / 2;
      bg.position.set(boatOrbits[bi].cx, 0.08, boatOrbits[bi].cz);
      bg.userData = boatOrbits[bi];
      group.add(bg);
      boats.push(bg);
    }

    // 5. Walk Zones (causeway + inner courtyard + outer moat banks)
    if (typeof helpers.addWalkZone === "function") {
      helpers.addWalkZone({ xMin: -100, xMax: 100, zMin: -105, zMax: 95, y: 0 });
    }

    // 6. Continuous Animation Updater
    root.userData = root.userData || {};
    root.userData.civUpdaters = root.userData.civUpdaters || [];
    root.userData.civUpdaters.push(function (elapsed, dt) {
      var step = Math.min(dt || 0.016, 0.05);
      moatMat.emissiveIntensity = 0.22 + 0.07 * Math.sin(elapsed * 1.8);
      for (var i = 0; i < boats.length; i++) {
        var b = boats[i];
        var u = b.userData;
        if (u.axis === "z") {
          b.position.z += u.speed * step;
          if (b.position.z > u.zMax || b.position.z < u.zMin) u.speed *= -1;
        } else {
          b.position.x += u.speed * step;
          if (b.position.x > u.xMax || b.position.x < u.xMin) u.speed *= -1;
        }
        b.position.y = 0.08 + Math.sin(elapsed * 2.4 + i) * 0.04;
      }
    });

    return {
      group: group,
      ready: Promise.all([quincunx.promise, causeway.promise, palmsPromise]),
    };
  };
})();
