/**
 * Modulo Civilizacion: Machu Picchu — Imperio Inca en su apogeo
 * Agente: agente-piramides
 * Registra: window.CivModules["inca"] = function(root, helpers)
 * GLBs Blender 5.3 con LOD0/LOD1 + texturas PBR luminosas:
 *   templo_sol_inca_lod0/1.glb, intihuatana_lod0/1.glb,
 *   recinto_inca_ichu_lod0/1.glb, huayna_picchu_lod0/1.glb
 */
(function () {
  "use strict";

  window.CivModules = window.CivModules || {};

  function seededRandom(seed) {
    var s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function safeAddWalkZone(helpers, x, z, halfW, halfD, y) {
    if (helpers && typeof helpers.addWalkZone === "function") {
      try {
        helpers.addWalkZone(x, z, halfW, halfD, y);
      } catch (e) { /* noop */ }
    }
  }

  function prepShadows(obj, enable) {
    obj.traverse(function (ch) {
      if (ch.isMesh) {
        ch.castShadow = !!enable;
        ch.receiveShadow = !!enable;
      }
    });
  }

  window.CivModules["inca"] = function (root, helpers) {
    helpers = helpers || {};
    var THREE = helpers.THREE || window.THREE;
    if (!THREE) return null;

    var GLTFLoaderCtor = helpers.GLTFLoader || THREE.GLTFLoader || window.GLTFLoader || null;
    var assetBase = helpers.assetBase || "assets/blender/inca/";
    if (assetBase.charAt(assetBase.length - 1) !== "/") assetBase += "/";
    var enableShadows = helpers.enableShadows !== undefined ? helpers.enableShadows : true;

    var group = new THREE.Group();
    group.name = "Civ_Machu_Picchu_Inca";
    if (root && typeof root.add === "function") root.add(group);

    // Materiales PBR luminosos andinos
    var matGrass = new THREE.MeshStandardMaterial({ color: 0x4f8434, roughness: 0.86, metalness: 0.01 });
    var matTerraceGrass = new THREE.MeshStandardMaterial({ color: 0x5c943a, roughness: 0.84, metalness: 0.01 });
    var matGranite = new THREE.MeshStandardMaterial({ color: 0xc2c0b6, roughness: 0.76, metalness: 0.03 });
    var matIchu = new THREE.MeshStandardMaterial({ color: 0xc9a356, roughness: 0.86, metalness: 0.02 });
    var matCrop = new THREE.MeshStandardMaterial({ color: 0x72ab3e, roughness: 0.80, metalness: 0.01 });
    var matQuenua = new THREE.MeshStandardMaterial({ color: 0x366929, roughness: 0.80, metalness: 0.01 });
    var matLlama = new THREE.MeshStandardMaterial({ color: 0xe6dac4, roughness: 0.88, metalness: 0.01 });
    var matMist = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false });

    // Cargador GLB con cache + THREE.LOD
    var loader = GLTFLoaderCtor ? new GLTFLoaderCtor() : null;
    var glbCache = {};
    var lods = [];

    function loadGLBCached(file, cb) {
      if (!loader) return;
      var url = assetBase + file;
      if (glbCache[url]) {
        if (glbCache[url].scene) cb(glbCache[url].scene);
        else glbCache[url].waiters.push(cb);
        return;
      }
      glbCache[url] = { scene: null, waiters: [cb] };
      loader.load(url, function (gltf) {
        var sc = gltf.scene || (gltf.scenes && gltf.scenes[0]);
        if (!sc) return;
        prepShadows(sc, enableShadows);
        glbCache[url].scene = sc;
        var w = glbCache[url].waiters;
        glbCache[url].waiters = [];
        for (var i = 0; i < w.length; i++) w[i](sc);
      }, undefined, function () { /* fallback activo */ });
    }

    function spawnLOD(opts) {
      var lod = new THREE.LOD();
      lod.name = opts.name || "IncaLOD";
      lod.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
      if (opts.rotY) lod.rotation.y = opts.rotY;
      if (opts.scale) lod.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
      var h0 = new THREE.Group();
      var h1 = new THREE.Group();
      if (opts.fb0) { prepShadows(opts.fb0, enableShadows); h0.add(opts.fb0); }
      if (opts.fb1) { prepShadows(opts.fb1, enableShadows); h1.add(opts.fb1); }
      lod.addLevel(h0, 0);
      lod.addLevel(h1, opts.dist || 75);
      loadGLBCached(opts.lod0, function (s) { h0.clear(); h0.add(s.clone(true)); });
      loadGLBCached(opts.lod1, function (s) { h1.clear(); h1.add(s.clone(true)); });
      group.add(lod);
      lods.push(lod);
      return lod;
    }

    // -------------------------------------------------------------------------
    // 1. MESETA CENTRAL (PLAZA SAGRADA INTIPAMPA) + ANDENES AGRICOLAS ESCALONADOS
    // -------------------------------------------------------------------------
    var plaza = new THREE.Mesh(new THREE.BoxGeometry(78, 1.2, 82), matGrass);
    plaza.position.set(0, -0.6, 0);
    plaza.receiveShadow = !!enableShadows;
    group.add(plaza);
    safeAddWalkZone(helpers, 0, 0, 38, 40, 0);

    // 7 Andenes agricolas monumentales escalonados en sector Sur (z = 42..86) y Este (x = 40..84)
    var cropPts = [];
    var rand = seededRandom(145001);
    for (var t = 0; t < 7; t++) {
      var yLevel = -t * 2.1;
      // Andenes Sur (cascada hacia el frente)
      var zPos = 45 + t * 6.4;
      var wSouth = 86 - t * 3.5;
      var wallS = new THREE.Mesh(new THREE.BoxGeometry(wSouth, 2.3, 6.2), matGranite);
      wallS.position.set(0, yLevel - 1.15, zPos);
      wallS.castShadow = !!enableShadows;
      wallS.receiveShadow = !!enableShadows;
      group.add(wallS);
      var turfS = new THREE.Mesh(new THREE.BoxGeometry(wSouth - 0.6, 0.14, 5.6), matTerraceGrass);
      turfS.position.set(0, yLevel + 0.05, zPos);
      turfS.receiveShadow = !!enableShadows;
      group.add(turfS);
      safeAddWalkZone(helpers, 0, zPos, wSouth * 0.45, 2.8, yLevel + 0.1);

      for (var mx = -wSouth * 0.42; mx <= wSouth * 0.42; mx += 4.2) {
        cropPts.push({ x: mx, y: yLevel + 0.1, z: zPos + (rand() - 0.5) * 2.0 });
      }

      // Andenes Este (cascada lateral derecha)
      var xPos = 42 + t * 6.2;
      var dEast = 78 - t * 4.0;
      var wallE = new THREE.Mesh(new THREE.BoxGeometry(6.0, 2.3, dEast), matGranite);
      wallE.position.set(xPos, yLevel - 1.15, 0);
      wallE.castShadow = !!enableShadows;
      wallE.receiveShadow = !!enableShadows;
      group.add(wallE);
      var turfE = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.14, dEast - 0.6), matTerraceGrass);
      turfE.position.set(xPos, yLevel + 0.05, 0);
      turfE.receiveShadow = !!enableShadows;
      group.add(turfE);
    }

    // Cultivos andinos (maiz/quinua) sobre los andenes (InstancedMesh)
    var cropGeo = new THREE.ConeGeometry(0.42, 1.05, 5);
    var instCrop = new THREE.InstancedMesh(cropGeo, matCrop, cropPts.length);
    var dummy = new THREE.Object3D();
    for (var ci = 0; ci < cropPts.length; ci++) {
      var cp = cropPts[ci];
      dummy.position.set(cp.x, cp.y + 0.48, cp.z);
      dummy.rotation.set(0, ci * 0.8, 0);
      dummy.scale.set(1, 0.85 + rand() * 0.35, 1);
      dummy.updateMatrix();
      instCrop.setMatrixAt(ci, dummy.matrix);
    }
    instCrop.instanceMatrix.needsUpdate = true;
    group.add(instCrop);

    // -------------------------------------------------------------------------
    // 2. TEMPLO DEL SOL SEMICIRCULAR EN (-24, 0, 14)
    // -------------------------------------------------------------------------
    spawnLOD({
      name: "Templo_del_Sol_Inca",
      x: -24, y: 0, z: 14,
      rotY: 0.35,
      dist: 75,
      lod0: "templo_sol_inca_lod0.glb",
      lod1: "templo_sol_inca_lod1.glb"
    });

    // -------------------------------------------------------------------------
    // 3. INTIHUATANA EN (-22, 0, -24)
    // -------------------------------------------------------------------------
    spawnLOD({
      name: "Intihuatana_Machu_Picchu",
      x: -22, y: 0, z: -24,
      rotY: 0.2,
      dist: 75,
      lod0: "intihuatana_lod0.glb",
      lod1: "intihuatana_lod1.glb"
    });

    // -------------------------------------------------------------------------
    // 4. 14 RECINTOS DE MAMPOSTERIA INCA CON TEJADOS DE ICHU (LOD0/LOD1)
    // -------------------------------------------------------------------------
    var precinctSpots = [
      // Sector Sagrado Oeste (Plaza de las Tres Ventanas)
      { x: -24, z: -4, rot: Math.PI * 0.5, s: 1.05 },
      { x: -12, z: -28, rot: 0, s: 1.0 },
      { x: -26, z: 30, rot: Math.PI * 0.5, s: 0.96 },
      // Sector Urbano Este (Casa del Inca y Kallankas)
      { x: 18, z: -26, rot: 0, s: 1.08 },
      { x: 30, z: -26, rot: 0, s: 0.95 },
      { x: 18, z: -12, rot: Math.PI, s: 1.0 },
      { x: 30, z: -12, rot: Math.PI, s: 0.96 },
      { x: 18, z: 4, rot: 0, s: 1.05 },
      { x: 30, z: 4, rot: 0, s: 0.94 },
      { x: 18, z: 18, rot: Math.PI, s: 1.0 },
      { x: 30, z: 18, rot: Math.PI, s: 0.95 },
      { x: 22, z: 32, rot: 0, s: 1.02 },
      // Guardianes del acceso Norte hacia Huayna Picchu
      { x: -10, z: -37, rot: 0, s: 0.92 },
      { x: 10, z: -37, rot: 0, s: 0.92 }
    ];
    for (var pi = 0; pi < precinctSpots.length; pi++) {
      var ps = precinctSpots[pi];
      var fb = new THREE.Group();
      var fbW = new THREE.Mesh(new THREE.BoxGeometry(10, 3.2, 5.5), matGranite);
      fbW.position.y = 1.6;
      fb.add(fbW);
      var fbR = new THREE.Mesh(new THREE.ConeGeometry(6.2, 3.2, 4), matIchu);
      fbR.rotation.y = Math.PI * 0.25;
      fbR.position.y = 4.6;
      fb.add(fbR);
      spawnLOD({
        name: "Recinto_Inca_" + pi,
        x: ps.x, y: 0, z: ps.z,
        rotY: ps.rot,
        scale: [ps.s, ps.s, ps.s],
        dist: 65,
        lod0: "recinto_inca_ichu_lod0.glb",
        lod1: "recinto_inca_ichu_lod1.glb",
        fb0: fb, fb1: fb.clone()
      });
    }

    // -------------------------------------------------------------------------
    // 5. CUMBRE DEL HUAYNA PICCHU AL FONDO EN (0, -8, -96)
    // -------------------------------------------------------------------------
    spawnLOD({
      name: "Cumbre_Huayna_Picchu",
      x: 0, y: -8, z: -96,
      rotY: 0.15,
      scale: [1.12, 1.08, 1.12],
      dist: 130,
      lod0: "huayna_picchu_lod0.glb",
      lod1: "huayna_picchu_lod1.glb"
    });

    // -------------------------------------------------------------------------
    // 6. VEGETACION ANDINA PEGADA AL SUELO + LLAMAS + NIEBLA ANDINA SUAVE
    // -------------------------------------------------------------------------
    var bushCount = 48;
    var bushGeo = new THREE.DodecahedronGeometry(1.35, 1);
    var instBush = new THREE.InstancedMesh(bushGeo, matQuenua, bushCount);
    for (var bi = 0; bi < bushCount; bi++) {
      var bx = -46 - rand() * 22;
      var bz = -55 + rand() * 115;
      if (bi >= 24) {
        bx = -35 + rand() * 70;
        bz = -48 - rand() * 16;
      }
      var bs = 0.75 + rand() * 0.85;
      // Base apoyada solidamente en y=0 (sin flotar)
      dummy.position.set(bx, bs * 0.72, bz);
      dummy.scale.set(bs * 1.2, bs * 0.85, bs * 1.1);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.updateMatrix();
      instBush.setMatrixAt(bi, dummy.matrix);
    }
    instBush.instanceMatrix.needsUpdate = true;
    instBush.castShadow = !!enableShadows;
    group.add(instBush);

    // 8 Llamas andinas pastando en la Plaza Sagrada (y = 0)
    var llamas = [];
    for (var li = 0; li < 8; li++) {
      var lg = new THREE.Group();
      var body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.55, 0.48), matLlama);
      body.position.y = 0.85;
      lg.add(body);
      var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.78, 6), matLlama);
      neck.position.set(0.48, 1.38, 0);
      lg.add(neck);
      var head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.20), matLlama);
      head.position.set(0.60, 1.76, 0);
      lg.add(head);
      for (var legX = -0.38; legX <= 0.38; legX += 0.76) {
        for (var legZ = -0.15; legZ <= 0.15; legZ += 0.30) {
          var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.62, 5), matLlama);
          leg.position.set(legX, 0.31, legZ);
          lg.add(leg);
        }
      }
      var lx = -6 + rand() * 16;
      var lz = -14 + rand() * 32;
      lg.position.set(lx, 0, lz);
      lg.rotation.y = rand() * Math.PI * 2;
      prepShadows(lg, enableShadows);
      group.add(lg);
      llamas.push({ obj: lg, baseX: lx, baseZ: lz, phase: rand() * Math.PI * 2 });
    }

    // Nubes bajas de niebla andina rodeando el Huayna Picchu
    var mists = [];
    for (var mi = 0; mi < 6; mi++) {
      var m = new THREE.Mesh(new THREE.SphereGeometry(14 + mi * 2, 10, 8), matMist);
      m.scale.set(2.2, 0.35, 1.2);
      var mx = -55 + mi * 22;
      m.position.set(mx, 14 + (mi % 3) * 8, -72 - (mi % 2) * 14);
      group.add(m);
      mists.push({ obj: m, baseX: mx, speed: 0.18 + mi * 0.03 });
    }

    function update(time, camera) {
      var t = time || 0;
      for (var i = 0; i < llamas.length; i++) {
        var lm = llamas[i];
        lm.obj.position.x = lm.baseX + Math.sin(t * 0.22 + lm.phase) * 1.4;
        lm.obj.rotation.y = Math.sin(t * 0.18 + lm.phase) * 0.6;
      }
      for (var j = 0; j < mists.length; j++) {
        var ms = mists[j];
        ms.obj.position.x = ms.baseX + Math.sin(t * ms.speed + j) * 12.0;
      }
      if (camera) {
        for (var l = 0; l < lods.length; l++) lods[l].update(camera);
      }
    }

    group.userData.update = update;
    if (root && root.userData) {
      root.userData.civUpdaters = root.userData.civUpdaters || [];
      root.userData.civUpdaters.push(update);
    }

    return { group: group, lods: lods, update: update };
  };
})();
