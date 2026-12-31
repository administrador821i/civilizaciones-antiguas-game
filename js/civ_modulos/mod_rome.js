/**
 * Modulo: Roma Imperial · Coliseo y Foro (`rome`)
 * Registra window.CivModules["rome"] = function(root, helpers) { ... }
 * Carga activos Blender 5.3 GLB (LOD0 + LOD1) con THREE.GLTFLoader + THREE.LOD:
 *   - coliseo_roma_lod0/1.glb
 *   - panteon_roma_lod0/1.glb
 *   - arco_constantino_lod0/1.glb
 *   - templo_foro_roma_lod0/1.glb
 *   - cipres_roma_lod0/1.glb
 */
(function () {
  "use strict";

  window.CivModules = window.CivModules || {};

  var DEFAULT_BASE = "assets/blender/rome/";

  function resolveBasePath(helpers) {
    var b = (helpers && (helpers.assetBasePath || helpers.romeAssetsPath)) || DEFAULT_BASE;
    if (b.charAt(b.length - 1) !== "/") b += "/";
    return b;
  }

  function resolveLoader(THREE, helpers) {
    if (helpers && helpers.gltfLoader) return helpers.gltfLoader;
    if (helpers && helpers.loader && typeof helpers.loader.load === "function") return helpers.loader;
    if (THREE && typeof THREE.GLTFLoader === "function") return new THREE.GLTFLoader();
    if (typeof window.GLTFLoader === "function") return new window.GLTFLoader();
    return null;
  }

  function safeWalkZone(helpers, x, z, rx, rz) {
    if (!helpers || typeof helpers.addWalkZone !== "function") return;
    try {
      helpers.addWalkZone(x, z, rx, rz, 0);
    } catch (e) {}
  }

  function prepScene(scene, maxAniso) {
    scene.traverse(function (obj) {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = true;
      var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (var i = 0; i < mats.length; i++) {
        var m = mats[i];
        if (!m) continue;
        if (m.map) m.map.anisotropy = Math.min(maxAniso, 8);
      }
    });
    return scene;
  }

  function loadGLB(loader, url) {
    return new Promise(function (resolve) {
      loader.load(
        url,
        function (gltf) {
          resolve(gltf.scene || (gltf.scenes && gltf.scenes[0]) || null);
        },
        undefined,
        function (err) {
          console.warn("[mod_rome] Error cargando " + url, err);
          resolve(null);
        }
      );
    });
  }

  function loadLODPair(THREE, loader, base, name, switchDist, maxAniso) {
    return Promise.all([
      loadGLB(loader, base + name + "_lod0.glb"),
      loadGLB(loader, base + name + "_lod1.glb"),
    ]).then(function (pair) {
      var s0 = pair[0] ? prepScene(pair[0], maxAniso) : null;
      var s1 = pair[1] ? prepScene(pair[1], maxAniso) : null;
      return { s0: s0, s1: s1, switchDist: switchDist };
    });
  }

  function spawnLOD(THREE, pair, x, y, z, rotY, scale, label) {
    if (!pair || (!pair.s0 && !pair.s1)) return null;
    var lod = new THREE.LOD();
    lod.name = label;
    lod.autoUpdate = true;
    var c0 = pair.s0 ? pair.s0.clone(true) : pair.s1.clone(true);
    lod.addLevel(c0, 0);
    if (pair.s1) lod.addLevel(pair.s1.clone(true), pair.switchDist);
    lod.position.set(x, y, z);
    lod.rotation.y = rotY || 0;
    if (scale && scale !== 1) lod.scale.setScalar(scale);
    return lod;
  }

  window.CivModules["rome"] = function (root, helpers) {
    helpers = helpers || {};
    var THREE = helpers.THREE || window.THREE;
    if (!THREE) return null;

    var group = new THREE.Group();
    group.name = "Civ_Rome_Imperial";
    if (root && typeof root.add === "function") root.add(group);

    var base = resolveBasePath(helpers);
    var loader = resolveLoader(THREE, helpers);
    var maxAniso =
      helpers.renderer && helpers.renderer.capabilities && typeof helpers.renderer.capabilities.getMaxAnisotropy === "function"
        ? helpers.renderer.capabilities.getMaxAnisotropy()
        : 4;

    // 1. Pavimento del Foro Romano y Via Sacra (losas travertino PBR + normal map real Rock020)
    var pbrNrm = new THREE.TextureLoader().load("assets/textures/pbr_real/rock020_normal.png");
    pbrNrm.wrapS = pbrNrm.wrapT = THREE.RepeatWrapping;
    pbrNrm.repeat.set(14, 14);
    var pavingCan = document.createElement("canvas");
    pavingCan.width = 512; pavingCan.height = 512;
    var pc = pavingCan.getContext("2d");
    pc.fillStyle = "#d9cdb6"; pc.fillRect(0, 0, 512, 512);
    for (var rr = 0; rr < 12; rr++) {
      var off = (rr % 2) * 32;
      for (var cc = -1; cc <= 8; cc++) {
        var tn = 220 + (((rr * 17 + cc * 31) & 15) - 7) * 2;
        pc.fillStyle = "rgb(" + (tn + 8) + "," + (tn + 2) + "," + (tn - 12) + ")";
        pc.fillRect(cc * 64 + off + 2, rr * 42 + 2, 60, 38);
      }
    }
    var pavingTex = new THREE.CanvasTexture(pavingCan);
    pavingTex.wrapS = pavingTex.wrapT = THREE.RepeatWrapping;
    pavingTex.repeat.set(12, 10);
    if (THREE.SRGBColorSpace) pavingTex.colorSpace = THREE.SRGBColorSpace;
    var forumFloorMat = new THREE.MeshStandardMaterial({
      color: 0xede3cf,
      map: pavingTex,
      normalMap: pbrNrm,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: 0.78,
      metalness: 0.03,
    });
    var viaMat = new THREE.MeshStandardMaterial({
      color: 0xd6cab2,
      map: pavingTex,
      normalMap: pbrNrm,
      normalScale: new THREE.Vector2(0.58, 0.58),
      roughness: 0.82,
      metalness: 0.03,
    });

    // Gran Plaza del Foro Romano
    var forumPlaza = new THREE.Mesh(new THREE.BoxGeometry(108, 0.24, 92), forumFloorMat);
    forumPlaza.position.set(6, -0.10, 4);
    forumPlaza.receiveShadow = true;
    group.add(forumPlaza);

    // Via Sacra ceremonial atravesando el Arco de Constantino hacia el Coliseo y Panteon
    var viaSacra = new THREE.Mesh(new THREE.BoxGeometry(148, 0.28, 12.5), viaMat);
    viaSacra.position.set(2, -0.09, -2);
    viaSacra.receiveShadow = true;
    group.add(viaSacra);

    // Zonas caminables registradas para exploracion libre
    safeWalkZone(helpers, 6, 4, 54, 46);
    safeWalkZone(helpers, -38, -28, 44, 38);
    safeWalkZone(helpers, 44, -26, 30, 30);

    // 2. Braseros ceremoniales de bronce y llama viva a lo largo de la Via Sacra
    var flames = [];
    var bronzeMat = new THREE.MeshStandardMaterial({
      color: 0xb8863e,
      roughness: 0.35,
      metalness: 0.52,
      emissive: 0x3a2408,
      emissiveIntensity: 0.25,
    });
    var flameMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    var brazierCoords = [
      [-14, -9.5], [-14, 5.5], [6, -9.5], [6, 5.5],
      [22, -9.5], [22, 5.5], [22, 20], [-18, 20],
    ];
    for (var b = 0; b < brazierCoords.length; b++) {
      var bx = brazierCoords[b][0];
      var bz = brazierCoords[b][1];
      var stand = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 1.8, 10), bronzeMat);
      stand.position.set(bx, 0.9, bz);
      stand.castShadow = true;
      group.add(stand);

      var fl = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.95, 8), flameMat);
      fl.position.set(bx, 2.15, bz);
      group.add(fl);
      flames.push({ mesh: fl, phase: b * 1.17 });
    }

    // 3. Ciudadanos y Senadores romanos paseando suavemente por el Foro (Instanced/Group)
    var citizens = [];
    var togaMat = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.78, metalness: 0.02 });
    var purpleMat = new THREE.MeshStandardMaterial({ color: 0x8f2438, roughness: 0.72, metalness: 0.03 });
    var skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a27b, roughness: 0.65, metalness: 0.02 });
    for (var c = 0; c < 18; c++) {
      var cg = new THREE.Group();
      var body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.32, 8), c % 3 === 0 ? purpleMat : togaMat);
      body.position.y = 0.68;
      body.castShadow = true;
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 6), skinMat);
      head.position.y = 1.52;
      cg.add(body);
      cg.add(head);
      var ang = (c / 18) * Math.PI * 2;
      var rad = 11 + (c % 4) * 5.5;
      cg.position.set(8 + Math.cos(ang) * rad, 0.02, 10 + Math.sin(ang) * rad * 0.65);
      group.add(cg);
      citizens.push({
        group: cg,
        cx: 8,
        cz: 10,
        rx: rad,
        rz: rad * 0.65,
        angle: ang,
        speed: (c % 2 === 0 ? 1 : -1) * (0.08 + (c % 5) * 0.015),
      });
    }

    // 4. Carga de activos Blender 5.3 GLB con THREE.LOD
    var cypressNodes = [];
    var readyPromise = Promise.resolve();

    if (loader) {
      readyPromise = Promise.all([
        loadLODPair(THREE, loader, base, "coliseo_roma", 120, maxAniso),
        loadLODPair(THREE, loader, base, "panteon_roma", 105, maxAniso),
        loadLODPair(THREE, loader, base, "arco_constantino", 85, maxAniso),
        loadLODPair(THREE, loader, base, "templo_foro_roma", 90, maxAniso),
        loadLODPair(THREE, loader, base, "cipres_roma", 65, maxAniso),
      ]).then(function (assets) {
        var coliseo = assets[0];
        var panteon = assets[1];
        var arco = assets[2];
        var templo = assets[3];
        var cipres = assets[4];

        // Coliseo Imperial (Noroeste del Foro, protagonista monumental)
        var nCol = spawnLOD(THREE, coliseo, -42, 0, -32, 0.18, 1.0, "Coliseo_Roma");
        if (nCol) group.add(nCol);

        // Panteon de Agripa (Noreste mirando hacia el Foro)
        var nPan = spawnLOD(THREE, panteon, 46, 0, -28, Math.PI * 0.72, 1.0, "Panteon_Roma");
        if (nPan) group.add(nPan);

        // Arco Triunfal de Constantino (cruzando la Via Sacra en el eje central)
        var nArc = spawnLOD(THREE, arco, -4, 0, -2, 0, 1.0, "Arco_Constantino");
        if (nArc) group.add(nArc);

        // Templos del Foro Romano (Templo de Saturno y Templo de Julio Cesar)
        var nTmp1 = spawnLOD(THREE, templo, 38, 0, 28, Math.PI, 1.0, "Templo_Saturno");
        if (nTmp1) group.add(nTmp1);
        var nTmp2 = spawnLOD(THREE, templo, -32, 0, 30, 0, 0.92, "Templo_Cesar");
        if (nTmp2) group.add(nTmp2);

        // Cipreses mediterraneos pegados al suelo enmarcado la Via Sacra y plazas
        var treeSpots = [
          [-18, -14, 1.05], [-10, -16, 0.95], [10, -16, 1.0], [18, -14, 1.12],
          [-22, 14, 1.0], [-12, 18, 0.92], [12, 18, 1.08], [24, 14, 0.96],
          [54, 4, 1.15], [58, 16, 1.0], [58, -8, 1.05], [-52, 12, 1.10],
          [-56, 22, 0.95], [16, 42, 1.05], [-8, 42, 1.0], [32, -48, 1.12],
        ];
        for (var t = 0; t < treeSpots.length; t++) {
          var ts = treeSpots[t];
          var tr = spawnLOD(THREE, cipres, ts[0], 0, ts[1], t * 0.7, ts[2], "Cipres_Roma_" + t);
          if (tr) {
            group.add(tr);
            cypressNodes.push({ node: tr, phase: t * 0.9 });
          }
        }
      });
    }

    // 5. Registrar animaciones vivas en root.userData.civUpdaters
    var updater = function (elapsed, dt) {
      var step = Math.min(dt || 0.016, 0.05);
      for (var i = 0; i < flames.length; i++) {
        var f = flames[i];
        var s = 0.88 + Math.sin(elapsed * 7.5 + f.phase) * 0.16;
        f.mesh.scale.set(1, s, 1);
      }
      for (var c = 0; c < citizens.length; c++) {
        var ct = citizens[c];
        ct.angle += ct.speed * step;
        var nx = ct.cx + Math.cos(ct.angle) * ct.rx;
        var nz = ct.cz + Math.sin(ct.angle) * ct.rz;
        ct.group.rotation.y = Math.atan2(nx - ct.group.position.x, nz - ct.group.position.z);
        ct.group.position.set(nx, 0.02 + Math.abs(Math.sin(elapsed * 5.0 + c)) * 0.04, nz);
      }
      for (var t = 0; t < cypressNodes.length; t++) {
        var cn = cypressNodes[t];
        cn.node.rotation.z = Math.sin(elapsed * 1.1 + cn.phase) * 0.015;
      }
    };

    if (root) {
      root.userData = root.userData || {};
      root.userData.civUpdaters = root.userData.civUpdaters || [];
      root.userData.civUpdaters.push(updater);
    }
    group.userData.update = updater;

    return { group: group, ready: readyPromise };
  };
})();
