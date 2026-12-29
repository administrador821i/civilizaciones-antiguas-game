/**
 * Modulo Civilizacion: Tenochtitlan — Capital Mexica en su apogeo
 * Agente: agente-piramides
 * Registra: window.CivModules["tenochtitlan"] = function(root, helpers)
 * GLBs Blender 5.3 con LOD0/LOD1 + texturas PBR luminosas:
 *   templo_mayor_lod0/1.glb, cabeza_serpiente_lod0/1.glb,
 *   canoa_trajinera_lod0/1.glb, sauce_ahuejote_lod0/1.glb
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

  window.CivModules["tenochtitlan"] = function (root, helpers) {
    helpers = helpers || {};
    var THREE = helpers.THREE || window.THREE;
    if (!THREE) return null;

    var GLTFLoaderCtor = helpers.GLTFLoader || THREE.GLTFLoader || window.GLTFLoader || null;
    var assetBase = helpers.assetBase || "assets/blender/tenochtitlan/";
    if (assetBase.charAt(assetBase.length - 1) !== "/") assetBase += "/";
    var enableShadows = helpers.enableShadows !== undefined ? helpers.enableShadows : true;

    var group = new THREE.Group();
    group.name = "Civ_Tenochtitlan_Mexica";
    if (root && typeof root.add === "function") root.add(group);

    // Materiales PBR luminosos (losas mexicas con normal map real Rock020)
    var tenNorm = new THREE.TextureLoader().load("assets/textures/pbr_real/rock020_normal.png");
    tenNorm.wrapS = tenNorm.wrapT = THREE.RepeatWrapping;
    tenNorm.repeat.set(12, 12);
    var tenCan = document.createElement("canvas");
    tenCan.width = 512; tenCan.height = 512;
    var tc = tenCan.getContext("2d");
    tc.fillStyle = "#dfd4be"; tc.fillRect(0, 0, 512, 512);
    for (var tr = 0; tr < 12; tr++) {
      var toff = (tr % 2) * 32;
      for (var tk = -1; tk <= 8; tk++) {
        var tt = 216 + (((tr * 19 + tk * 23) & 15) - 7) * 2;
        tc.fillStyle = "rgb(" + (tt + 8) + "," + (tt + 2) + "," + (tt - 11) + ")";
        tc.fillRect(tk * 64 + toff + 2, tr * 42 + 2, 60, 38);
      }
    }
    var tenSlabTex = new THREE.CanvasTexture(tenCan);
    tenSlabTex.wrapS = tenSlabTex.wrapT = THREE.RepeatWrapping;
    tenSlabTex.repeat.set(10, 10);
    if (THREE.SRGBColorSpace) tenSlabTex.colorSpace = THREE.SRGBColorSpace;
    var matPlaza = new THREE.MeshStandardMaterial({ color: 0xebe1ce, map: tenSlabTex, normalMap: tenNorm, normalScale: new THREE.Vector2(0.42, 0.42), roughness: 0.76, metalness: 0.02 });
    var matCauseway = new THREE.MeshStandardMaterial({ color: 0xe2d5be, map: tenSlabTex, normalMap: tenNorm, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.78, metalness: 0.02 });
    var matChinampa = new THREE.MeshStandardMaterial({ color: 0x4f7d36, roughness: 0.86, metalness: 0.01 });
    var matSoilRim = new THREE.MeshStandardMaterial({ color: 0x7b5c3e, roughness: 0.88, metalness: 0.02 });
    var matWall = new THREE.MeshStandardMaterial({ color: 0xebe2d0, roughness: 0.74, metalness: 0.02 });
    var matRedTrim = new THREE.MeshStandardMaterial({ color: 0xb93026, roughness: 0.66, metalness: 0.04 });
    var matCrop = new THREE.MeshStandardMaterial({ color: 0x6ba03c, roughness: 0.78, metalness: 0.01 });
    var matWater = new THREE.MeshStandardMaterial({
      color: 0x2499a8,
      emissive: 0x0b3a44,
      emissiveIntensity: 0.25,
      roughness: 0.16,
      metalness: 0.22
    });
    var matFlame = new THREE.MeshStandardMaterial({
      color: 0xffa834,
      emissive: 0xff6a14,
      emissiveIntensity: 1.4,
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
      lod.name = opts.name || "TenoLOD";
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
    // 1. LAGO DE TEXCOCO FLUIDO 7 PILARES (y = -0.35, radio 148 m, subdividido)
    // -------------------------------------------------------------------------
    var lakeOpts = { flowX: 0.18, flowZ: -0.25, flowSpeed: 0.85, waveAmp: 0.085, deepColor: 0x074b5a, shallowColor: 0x1eb3b8, opacity: 0.94 };
    var lakeMat = (window.GameGraphics && window.GameGraphics.createFluidWaterMaterial)
      ? window.GameGraphics.createFluidWaterMaterial(true, lakeOpts)
      : matWater;
    var lake = new THREE.Mesh(new THREE.RingGeometry(0.2, 148, 72, 22), lakeMat);
    lake.rotation.x = -Math.PI * 0.5;
    lake.position.y = -0.35;
    lake.name = "Lago_Texcoco_Agua";
    lake.userData._gfxWaterKind = "turq";
    lake.userData._gfxWaterOpts = lakeOpts;
    lake.receiveShadow = false;
    group.add(lake);

    // -------------------------------------------------------------------------
    // 2. ISLA DEL RECINTO SAGRADO + COATEPANTLI + TEMPLO MAYOR GEMELO
    // -------------------------------------------------------------------------
    var island = new THREE.Mesh(new THREE.BoxGeometry(74, 0.85, 72), matPlaza);
    island.position.set(0, -0.425, 0);
    island.receiveShadow = !!enableShadows;
    group.add(island);
    safeAddWalkZone(helpers, 0, 0, 36, 35, 0);

    // Muro perimetral del Coatepantli con pasos abiertos en los 4 ejes cardinales
    var wallSegments = [
      { x: -35, z: -21, w: 1.6, d: 28 }, { x: -35, z: 21, w: 1.6, d: 28 },
      { x: 35, z: -21, w: 1.6, d: 28 },  { x: 35, z: 21, w: 1.6, d: 28 },
      { x: -21, z: -34, w: 28, d: 1.6 }, { x: 21, z: -34, w: 28, d: 1.6 },
      { x: -21, z: 34, w: 28, d: 1.6 },  { x: 21, z: 34, w: 28, d: 1.6 }
    ];
    for (var wi = 0; wi < wallSegments.length; wi++) {
      var ws = wallSegments[wi];
      var wm = new THREE.Mesh(new THREE.BoxGeometry(ws.w, 2.4, ws.d), matWall);
      wm.position.set(ws.x, 1.2, ws.z);
      wm.castShadow = !!enableShadows;
      wm.receiveShadow = !!enableShadows;
      group.add(wm);
      var trim = new THREE.Mesh(new THREE.BoxGeometry(ws.w + 0.15, 0.35, ws.d + 0.15), matRedTrim);
      trim.position.set(ws.x, 2.45, ws.z);
      group.add(trim);
    }

    // Templo Mayor en (12, 0, 0) mirando al Oeste (-X)
    var tmFb = new THREE.Group();
    var tmBase = new THREE.Mesh(new THREE.BoxGeometry(34, 21, 38), matWall);
    tmBase.position.y = 10.5;
    tmFb.add(tmBase);
    spawnLOD({
      name: "Templo_Mayor_Tenochtitlan",
      x: 12, y: 0, z: 0,
      dist: 95,
      lod0: "templo_mayor_lod0.glb",
      lod1: "templo_mayor_lod1.glb",
      fb0: tmFb, fb1: tmFb.clone()
    });

    // Braseros encendidos en la cumbre del Templo Mayor
    var flames = [];
    for (var fi = -1; fi <= 1; fi += 2) {
      var fl = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.8, 7), matFlame);
      fl.position.set(5.8, 23.6, fi * 6.2);
      group.add(fl);
      flames.push(fl);
    }

    // -------------------------------------------------------------------------
    // 3. 4 CALZADAS CARDINALES SOBRE EL LAGO + CABEZAS DE SERPIENTE
    // -------------------------------------------------------------------------
    var causeways = [
      { x: -76, z: 0, w: 82, d: 10.5 },
      { x: 76, z: 0, w: 82, d: 10.5 },
      { x: 0, z: -76, w: 10.5, d: 82 },
      { x: 0, z: 76, w: 10.5, d: 82 }
    ];
    for (var cwi = 0; cwi < causeways.length; cwi++) {
      var cw = causeways[cwi];
      var cmesh = new THREE.Mesh(new THREE.BoxGeometry(cw.w, 0.72, cw.d), matCauseway);
      cmesh.position.set(cw.x, -0.36, cw.z);
      cmesh.receiveShadow = !!enableShadows;
      group.add(cmesh);
      safeAddWalkZone(helpers, cw.x, cw.z, cw.w * 0.5, cw.d * 0.5, 0);
    }

    // 8 Cabezas de serpiente guardianas en las puertas del Coatepantli
    var serpentSpots = [
      { x: -37.5, z: -6.2, rot: 0 }, { x: -37.5, z: 6.2, rot: 0 },
      { x: 37.5, z: -6.2, rot: Math.PI }, { x: 37.5, z: 6.2, rot: Math.PI },
      { x: -6.2, z: -36.5, rot: -Math.PI * 0.5 }, { x: 6.2, z: -36.5, rot: -Math.PI * 0.5 },
      { x: -6.2, z: 36.5, rot: Math.PI * 0.5 }, { x: 6.2, z: 36.5, rot: Math.PI * 0.5 }
    ];
    for (var si = 0; si < serpentSpots.length; si++) {
      var sp = serpentSpots[si];
      spawnLOD({
        name: "Cabeza_Serpiente_" + si,
        x: sp.x, y: 0, z: sp.z, rotY: sp.rot,
        dist: 55,
        lod0: "cabeza_serpiente_lod0.glb",
        lod1: "cabeza_serpiente_lod1.glb"
      });
    }

    // -------------------------------------------------------------------------
    // 4. CHINAMPAS VERDES + CULTIVOS + SAUCES AHUEJOTE (Cero flotacion)
    // -------------------------------------------------------------------------
    var rand = seededRandom(132501);
    var cropPoints = [];
    var quadrants = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    var treeIdx = 0;
    for (var qi = 0; qi < quadrants.length; qi++) {
      var qx = quadrants[qi][0];
      var qz = quadrants[qi][1];
      for (var gx = 0; gx < 3; gx++) {
        for (var gz = 0; gz < 2; gz++) {
          var cx = qx * (54 + gx * 22);
          var cz = qz * (52 + gz * 24);
          var cw2 = 14.5;
          var cd2 = 15.5;
          // Retencion de madera/tierra + cama fertil verde
          var rim = new THREE.Mesh(new THREE.BoxGeometry(cw2 + 0.8, 0.72, cd2 + 0.8), matSoilRim);
          rim.position.set(cx, -0.34, cz);
          rim.receiveShadow = !!enableShadows;
          group.add(rim);
          var bed = new THREE.Mesh(new THREE.BoxGeometry(cw2, 0.16, cd2), matChinampa);
          bed.position.set(cx, 0.04, cz);
          bed.receiveShadow = !!enableShadows;
          group.add(bed);
          safeAddWalkZone(helpers, cx, cz, cw2 * 0.45, cd2 * 0.45, 0.12);

          // Sauces ahuejote anclados en las esquinas de la chinampa (y=0, raiz enterrada -0.25)
          var corners = [[-cw2 * 0.44, -cd2 * 0.44], [cw2 * 0.44, cd2 * 0.44]];
          for (var ti = 0; ti < corners.length; ti++) {
            var scT = 0.85 + rand() * 0.35;
            spawnLOD({
              name: "Sauce_Ahuejote_" + (treeIdx++),
              x: cx + corners[ti][0], y: 0.0, z: cz + corners[ti][1],
              rotY: rand() * Math.PI * 2,
              scale: [scT, scT, scT],
              dist: 65,
              lod0: "sauce_ahuejote_lod0.glb",
              lod1: "sauce_ahuejote_lod1.glb"
            });
          }

          // Filas de maiz/cultivos sobre la chinampa
          for (var mx = -4.5; mx <= 4.5; mx += 3.0) {
            for (var mz = -4.5; mz <= 4.5; mz += 3.0) {
              cropPoints.push({ x: cx + mx, z: cz + mz, s: 0.8 + rand() * 0.4 });
            }
          }
        }
      }
    }

    // InstancedMesh para cultivos de maiz en las chinampas
    var cropGeo = new THREE.ConeGeometry(0.45, 1.35, 5);
    var instCrop = new THREE.InstancedMesh(cropGeo, matCrop, cropPoints.length);
    var dummy = new THREE.Object3D();
    for (var cp = 0; cp < cropPoints.length; cp++) {
      var pt = cropPoints[cp];
      dummy.position.set(pt.x, 0.65 * pt.s, pt.z);
      dummy.scale.set(pt.s, pt.s, pt.s);
      dummy.rotation.set(0, cp * 0.7, 0);
      dummy.updateMatrix();
      instCrop.setMatrixAt(cp, dummy.matrix);
    }
    instCrop.instanceMatrix.needsUpdate = true;
    instCrop.castShadow = !!enableShadows;
    group.add(instCrop);

    // -------------------------------------------------------------------------
    // 5. 14 CANOAS TRAJINERAS NAVEGANDO POR LOS CANALES DEL LAGO
    // -------------------------------------------------------------------------
    var canoes = [];
    var canalTracks = [
      { cx: -65, cz: -38, axis: "x", span: 28, speed: 0.22 },
      { cx: 65, cz: -38, axis: "x", span: 28, speed: 0.19 },
      { cx: -65, cz: 38, axis: "x", span: 28, speed: 0.21 },
      { cx: 65, cz: 38, axis: "x", span: 28, speed: 0.24 },
      { cx: -43, cz: -66, axis: "z", span: 24, speed: 0.18 },
      { cx: 43, cz: -66, axis: "z", span: 24, speed: 0.20 },
      { cx: -43, cz: 66, axis: "z", span: 24, speed: 0.22 },
      { cx: 43, cz: 66, axis: "z", span: 24, speed: 0.17 },
      { cx: -65, cz: -64, axis: "x", span: 24, speed: 0.16 },
      { cx: 65, cz: -64, axis: "x", span: 24, speed: 0.19 },
      { cx: -65, cz: 64, axis: "x", span: 24, speed: 0.21 },
      { cx: 65, cz: 64, axis: "x", span: 24, speed: 0.18 },
      { cx: -87, cz: -18, axis: "z", span: 10, speed: 0.25 },
      { cx: 87, cz: 18, axis: "z", span: 10, speed: 0.23 }
    ];
    for (var bi = 0; bi < canalTracks.length; bi++) {
      var tr = canalTracks[bi];
      var canoeLOD = spawnLOD({
        name: "Canoa_Trajinera_" + bi,
        x: tr.cx, y: -0.32, z: tr.cz,
        rotY: tr.axis === "x" ? 0 : Math.PI * 0.5,
        dist: 60,
        lod0: "canoa_trajinera_lod0.glb",
        lod1: "canoa_trajinera_lod1.glb"
      });
      canoes.push({ obj: canoeLOD, track: tr, phase: bi * 1.15 });
    }

    // -------------------------------------------------------------------------
    // Update loop (canoas, llamas de braseros, reflejo suave de agua y LODs)
    // -------------------------------------------------------------------------
    function update(time, camera) {
      var t = time || 0;
      for (var i = 0; i < canoes.length; i++) {
        var c = canoes[i];
        var tr = c.track;
        var s = Math.sin(t * tr.speed + c.phase);
        var d = Math.cos(t * tr.speed + c.phase);
        if (tr.axis === "x") {
          c.obj.position.x = tr.cx + s * tr.span;
          c.obj.rotation.y = d >= 0 ? 0 : Math.PI;
        } else {
          c.obj.position.z = tr.cz + s * tr.span;
          c.obj.rotation.y = d >= 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        }
        c.obj.position.y = -0.32 + Math.sin(t * 2.1 + c.phase) * 0.04;
      }
      for (var f = 0; f < flames.length; f++) {
        var sc = 0.9 + Math.sin(t * 7.5 + f * 2.1) * 0.16;
        flames[f].scale.set(sc, 0.85 + Math.cos(t * 9.0 + f) * 0.22, sc);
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
