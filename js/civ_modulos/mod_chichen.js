/**
 * Modulo Civilizacion: Chichen Itza — Esplendor Maya en su apogeo
 * Agente: agente-piramides
 * Registra: window.CivModules["chichen"] = function(root, helpers)
 * GLBs Blender 5.3 con LOD0/LOD1 + texturas PBR luminosas:
 *   kukulkan_castillo_lod0/1.glb, juego_pelota_lod0/1.glb,
 *   caracol_observatorio_lod0/1.glb, selva_maya_arbol_lod0/1.glb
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

  window.CivModules["chichen"] = function (root, helpers) {
    helpers = helpers || {};
    var THREE = helpers.THREE || window.THREE;
    if (!THREE) return null;

    var GLTFLoaderCtor = helpers.GLTFLoader || THREE.GLTFLoader || window.GLTFLoader || null;
    var assetBase = helpers.assetBase || "assets/blender/chichen/";
    if (assetBase.charAt(assetBase.length - 1) !== "/") assetBase += "/";
    var enableShadows = helpers.enableShadows !== undefined ? helpers.enableShadows : true;

    var group = new THREE.Group();
    group.name = "Civ_Chichen_Itza_Maya";
    if (root && typeof root.add === "function") root.add(group);

    // Materiales PBR luminosos (Yucatan caliza blanca con normal map real Rock020)
    var chiNorm = new THREE.TextureLoader().load("assets/textures/pbr_real/rock020_normal.png");
    chiNorm.wrapS = chiNorm.wrapT = THREE.RepeatWrapping;
    chiNorm.repeat.set(14, 14);
    var matGrass = new THREE.MeshStandardMaterial({ color: 0x5c8a3b, roughness: 0.88, metalness: 0.01 });
    var matSacbe = new THREE.MeshStandardMaterial({ color: 0xebe2ce, normalMap: chiNorm, normalScale: new THREE.Vector2(0.48, 0.48), roughness: 0.74, metalness: 0.02 });
    var matStone = new THREE.MeshStandardMaterial({ color: 0xe3d8c0, normalMap: chiNorm, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.74, metalness: 0.03 });
    var matMayaRed = new THREE.MeshStandardMaterial({ color: 0xc23a2b, roughness: 0.66, metalness: 0.04 });
    var matMayaBlue = new THREE.MeshStandardMaterial({ color: 0x2282a8, roughness: 0.62, metalness: 0.04 });
    var matFlame = new THREE.MeshStandardMaterial({
      color: 0xffb338,
      emissive: 0xff6e18,
      emissiveIntensity: 1.35,
      roughness: 0.4
    });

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
      lod.name = opts.name || "MayaLOD";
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
    // 1. GRAN EXPLANADA CEREMONIAL Y CALZADAS BLANCAS (SACBE)
    // -------------------------------------------------------------------------
    var ground = new THREE.Mesh(new THREE.CircleGeometry(132, 48), matGrass);
    ground.rotation.x = -Math.PI * 0.5;
    ground.position.y = -0.04;
    ground.receiveShadow = !!enableShadows;
    group.add(ground);

    var plaza = new THREE.Mesh(new THREE.PlaneGeometry(118, 96), matSacbe);
    plaza.rotation.x = -Math.PI * 0.5;
    plaza.position.set(0, 0.02, 2);
    plaza.receiveShadow = !!enableShadows;
    group.add(plaza);
    safeAddWalkZone(helpers, 0, 2, 58, 46, 0);

    // Sacbe Norte hacia el Cenote Sagrado y Sacbe Sur hacia El Caracol
    var sacbeN = new THREE.Mesh(new THREE.PlaneGeometry(11, 68), matSacbe);
    sacbeN.rotation.x = -Math.PI * 0.5;
    sacbeN.position.set(0, 0.03, -64);
    sacbeN.receiveShadow = !!enableShadows;
    group.add(sacbeN);
    safeAddWalkZone(helpers, 0, -64, 5.5, 34, 0);

    // -------------------------------------------------------------------------
    // 2. PIRAMIDE DE KUKULKAN (EL CASTILLO — 9 CUERPOS) EN (0, 0, 0)
    // -------------------------------------------------------------------------
    var kukFb = new THREE.Mesh(new THREE.ConeGeometry(24, 24, 4), matStone);
    kukFb.rotation.y = Math.PI * 0.25;
    kukFb.position.y = 12;
    spawnLOD({
      name: "Piramide_Kukulkan_ElCastillo",
      x: 0, y: 0, z: 0,
      dist: 95,
      lod0: "kukulkan_castillo_lod0.glb",
      lod1: "kukulkan_castillo_lod1.glb",
      fb0: kukFb, fb1: kukFb.clone()
    });

    // -------------------------------------------------------------------------
    // 3. GRAN JUEGO DE PELOTA CON AROS EN (-52, 0, -14)
    // -------------------------------------------------------------------------
    spawnLOD({
      name: "Gran_Juego_de_Pelota",
      x: -52, y: 0, z: -14,
      dist: 80,
      lod0: "juego_pelota_lod0.glb",
      lod1: "juego_pelota_lod1.glb"
    });
    safeAddWalkZone(helpers, -52, -14, 6.2, 20, 0);

    // -------------------------------------------------------------------------
    // 4. TEMPLO DE LOS GUERREROS + GRUPO DE LAS MIL COLUMNAS EN (48, 0, -14)
    // -------------------------------------------------------------------------
    var warriorsGroup = new THREE.Group();
    warriorsGroup.position.set(48, 0, -14);
    // 4 cuerpos escalonados del Templo de los Guerreros
    for (var wt = 0; wt < 4; wt++) {
      var wSize = 24 - wt * 3.2;
      var tier = new THREE.Mesh(new THREE.BoxGeometry(wSize, 2.6, wSize), matStone);
      tier.position.y = 1.3 + wt * 2.6;
      tier.castShadow = !!enableShadows;
      tier.receiveShadow = !!enableShadows;
      warriorsGroup.add(tier);
    }
    // Santuario superior policromado rojo/azul maya + Chac Mool
    var wTop = new THREE.Mesh(new THREE.BoxGeometry(11.5, 4.2, 11.5), matStone);
    wTop.position.y = 12.5;
    wTop.castShadow = !!enableShadows;
    warriorsGroup.add(wTop);
    var wFrieze = new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.9, 12.0), matMayaRed);
    wFrieze.position.y = 14.9;
    warriorsGroup.add(wFrieze);
    var wTrim = new THREE.Mesh(new THREE.BoxGeometry(11.7, 0.45, 11.7), matMayaBlue);
    wTrim.position.y = 15.5;
    warriorsGroup.add(wTrim);
    // Escalinata Oeste mirando hacia El Castillo
    var wStair = new THREE.Mesh(new THREE.BoxGeometry(9.5, 10.4, 7.6), matStone);
    wStair.position.set(-12.2, 4.4, 0);
    wStair.rotation.z = 0.56;
    warriorsGroup.add(wStair);
    group.add(warriorsGroup);

    // Columnata de las Mil Columnas (InstancedMesh: 96 columnas talladas al frente y sur)
    var colPts = [];
    // Columnata frontal Oeste (4 filas x 12 columnas)
    for (var r = 0; r < 4; r++) {
      for (var c = 0; c < 12; c++) {
        colPts.push({ x: 31.5 - r * 2.6, z: -28 + c * 2.6 });
      }
    }
    // Ala Sur de las Mil Columnas (4 filas x 12 columnas)
    for (var r2 = 0; r2 < 4; r2++) {
      for (var c2 = 0; c2 < 12; c2++) {
        colPts.push({ x: 34.0 + c2 * 2.6, z: 4.0 + r2 * 2.6 });
      }
    }
    var colGeo = new THREE.CylinderGeometry(0.32, 0.36, 4.4, 8);
    var colCapGeo = new THREE.BoxGeometry(0.95, 0.35, 0.95);
    var instCol = new THREE.InstancedMesh(colGeo, matStone, colPts.length);
    var instCap = new THREE.InstancedMesh(colCapGeo, matStone, colPts.length);
    var dummy = new THREE.Object3D();
    for (var ci = 0; ci < colPts.length; ci++) {
      var p = colPts[ci];
      dummy.position.set(p.x, 2.2, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      instCol.setMatrixAt(ci, dummy.matrix);
      dummy.position.set(p.x, 4.55, p.z);
      dummy.updateMatrix();
      instCap.setMatrixAt(ci, dummy.matrix);
    }
    instCol.instanceMatrix.needsUpdate = true;
    instCap.instanceMatrix.needsUpdate = true;
    instCol.castShadow = !!enableShadows;
    instCol.receiveShadow = !!enableShadows;
    group.add(instCol);
    group.add(instCap);

    // -------------------------------------------------------------------------
    // 5. OBSERVATORIO EL CARACOL EN (22, 0, 56)
    // -------------------------------------------------------------------------
    spawnLOD({
      name: "Observatorio_El_Caracol",
      x: 22, y: 0, z: 56,
      dist: 80,
      lod0: "caracol_observatorio_lod0.glb",
      lod1: "caracol_observatorio_lod1.glb"
    });

    // -------------------------------------------------------------------------
    // 6. ANILLO DE SELVA MAYA PEGADA AL SUELO (52 Ceibas LOD0/LOD1)
    // -------------------------------------------------------------------------
    var rand = seededRandom(95012);
    var treeCount = 52;
    for (var ti = 0; ti < treeCount; ti++) {
      var ang = (ti / treeCount) * Math.PI * 2 + (rand() - 0.5) * 0.12;
      // Mantener abierto el Sacbe Norte (z < 0, |x| < 12)
      var rad = 82 + rand() * 36;
      var tx = Math.cos(ang) * rad;
      var tz = Math.sin(ang) * rad;
      if (tz < -50 && Math.abs(tx) < 12) continue;
      var sc = 0.85 + rand() * 0.55;
      spawnLOD({
        name: "Selva_Maya_Ceiba_" + ti,
        x: tx, y: 0.0, z: tz,
        rotY: rand() * Math.PI * 2,
        scale: [sc, sc, sc],
        dist: 70,
        lod0: "selva_maya_arbol_lod0.glb",
        lod1: "selva_maya_arbol_lod1.glb"
      });
    }

    // -------------------------------------------------------------------------
    // 7. BRASEROS CEREMONIALES + SACERDOTES/CIUDADANOS EN EL SACBE
    // -------------------------------------------------------------------------
    var flames = [];
    var brazierCoords = [[-22, -22], [22, -22], [-22, 22], [22, 22]];
    for (var bi = 0; bi < brazierCoords.length; bi++) {
      var bx = brazierCoords[bi][0];
      var bz = brazierCoords[bi][1];
      var ped = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 1.4, 8), matStone);
      ped.position.set(bx, 0.7, bz);
      group.add(ped);
      var fl = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.35, 7), matFlame);
      fl.position.set(bx, 2.0, bz);
      group.add(fl);
      flames.push(fl);
    }

    function update(time, camera) {
      var t = time || 0;
      for (var i = 0; i < flames.length; i++) {
        var s = 0.88 + Math.sin(t * 7.2 + i * 1.9) * 0.15;
        flames[i].scale.set(s, 0.85 + Math.cos(t * 8.5 + i) * 0.22, s);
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
