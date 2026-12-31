/**
 * Modulo: Atenas · La Acropolis Clasica (`athens`)
 * Registra window.CivModules["athens"] = function(root, helpers) { ... }
 * Carga activos Blender 5.3 GLB (LOD0 + LOD1) con THREE.GLTFLoader + THREE.LOD:
 *   - partenon_atenas_lod0/1.glb
 *   - propileos_atenas_lod0/1.glb
 *   - erecteion_cariatides_lod0/1.glb
 *   - atenea_promacos_lod0/1.glb
 *   - olivo_acropolis_lod0/1.glb
 */
(function () {
  "use strict";

  window.CivModules = window.CivModules || {};

  var DEFAULT_BASE = "assets/blender/athens/";

  function resolveBasePath(helpers) {
    var b = (helpers && (helpers.assetBasePath || helpers.athensAssetsPath)) || DEFAULT_BASE;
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
          console.warn("[mod_athens] Error cargando " + url, err);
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

  window.CivModules["athens"] = function (root, helpers) {
    helpers = helpers || {};
    var THREE = helpers.THREE || window.THREE;
    if (!THREE) return null;

    var group = new THREE.Group();
    group.name = "Civ_Athens_Acropolis";
    if (root && typeof root.add === "function") root.add(group);

    var base = resolveBasePath(helpers);
    var loader = resolveLoader(THREE, helpers);
    var maxAniso =
      helpers.renderer && helpers.renderer.capabilities && typeof helpers.renderer.capabilities.getMaxAnisotropy === "function"
        ? helpers.renderer.capabilities.getMaxAnisotropy()
        : 4;

    // 1. Meseta de roca caliza soleada de la Acropolis y Via Panatenaica (PBR real)
    var athTl = new THREE.TextureLoader();
    var athNorm = athTl.load("assets/textures/pbr_real/rock020_normal.png");
    athNorm.wrapS = athNorm.wrapT = THREE.RepeatWrapping;
    athNorm.repeat.set(14, 14);
    var athSlabC = document.createElement("canvas");
    athSlabC.width = 512; athSlabC.height = 512;
    var ac = athSlabC.getContext("2d");
    ac.fillStyle = "#e6dfd0"; ac.fillRect(0, 0, 512, 512);
    for (var ar = 0; ar < 10; ar++) {
      for (var ak = 0; ak < 8; ak++) {
        var at = 228 + (((ar * 13 + ak * 29) & 15) - 7) * 2;
        ac.fillStyle = "rgb(" + (at + 5) + "," + (at + 2) + "," + (at - 8) + ")";
        ac.fillRect(ak * 64 + 2, ar * 51 + 2, 60, 47);
      }
    }
    var athSlabTex = new THREE.CanvasTexture(athSlabC);
    athSlabTex.wrapS = athSlabTex.wrapT = THREE.RepeatWrapping;
    athSlabTex.repeat.set(10, 10);
    if (THREE.SRGBColorSpace) athSlabTex.colorSpace = THREE.SRGBColorSpace;
    var rockMat = new THREE.MeshStandardMaterial({
      color: 0xeae2d0,
      map: athSlabTex,
      normalMap: athNorm,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.82,
      metalness: 0.02,
    });
    var pathMat = new THREE.MeshStandardMaterial({
      color: 0xf6f0e4,
      map: athSlabTex,
      normalMap: athNorm,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.68,
      metalness: 0.03,
    });

    // Plataforma natural redondeada de la Acropolis (suelo caminable en y = 0)
    var plateau = new THREE.Mesh(new THREE.CylinderGeometry(76, 86, 1.2, 24), rockMat);
    plateau.position.set(4, -0.62, 4);
    plateau.receiveShadow = true;
    group.add(plateau);

    // Via Sacra Panatenaica en marmol pentelico conectando Propileos -> Atenea Promacos -> Partenon
    var sacraWay = new THREE.Mesh(new THREE.BoxGeometry(92, 0.22, 10.0), pathMat);
    sacraWay.position.set(-4, -0.08, 2);
    sacraWay.receiveShadow = true;
    group.add(sacraWay);

    // Zonas caminables registradas
    safeWalkZone(helpers, 4, 4, 72, 68);
    safeWalkZone(helpers, -38, 2, 26, 22);

    // 2. Tripodes de bronce ceremonial con fuego sagrado flanqueando la Via Panatenaica
    var flames = [];
    var bronzeMat = new THREE.MeshStandardMaterial({
      color: 0xc29140,
      roughness: 0.34,
      metalness: 0.52,
      emissive: 0x3b2609,
      emissiveIntensity: 0.22,
    });
    var flameMat = new THREE.MeshBasicMaterial({ color: 0xffc456 });
    var tripodSpots = [
      [-22, -4.8], [-22, 8.8], [-12, -4.8], [-12, 8.8], [6, -4.8], [6, 8.8],
    ];
    for (var b = 0; b < tripodSpots.length; b++) {
      var tx = tripodSpots[b][0];
      var tz = tripodSpots[b][1];
      var trp = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 1.75, 10), bronzeMat);
      trp.position.set(tx, 0.88, tz);
      trp.castShadow = true;
      group.add(trp);

      var fl = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.85, 8), flameMat);
      fl.position.set(tx, 2.08, tz);
      group.add(fl);
      flames.push({ mesh: fl, phase: b * 1.3 });
    }

    // 3. Filosofos y ciudadanos atenienses paseando por la Acropolis
    var citizens = [];
    var chitonWhite = new THREE.MeshStandardMaterial({ color: 0xf6f2e8, roughness: 0.76, metalness: 0.02 });
    var chitonBlue = new THREE.MeshStandardMaterial({ color: 0x2e61a8, roughness: 0.74, metalness: 0.02 });
    var skinMat = new THREE.MeshStandardMaterial({ color: 0xdaa57f, roughness: 0.65, metalness: 0.02 });
    for (var c = 0; c < 14; c++) {
      var cg = new THREE.Group();
      var body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.30, 1.30, 8), c % 3 === 0 ? chitonBlue : chitonWhite);
      body.position.y = 0.66;
      body.castShadow = true;
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), skinMat);
      head.position.y = 1.48;
      cg.add(body);
      cg.add(head);
      var ang = (c / 14) * Math.PI * 2;
      var rad = 9 + (c % 3) * 4.5;
      cg.position.set(-4 + Math.cos(ang) * rad, 0.02, 2 + Math.sin(ang) * rad * 0.7);
      group.add(cg);
      citizens.push({
        group: cg,
        cx: -4,
        cz: 2,
        rx: rad,
        rz: rad * 0.7,
        angle: ang,
        speed: (c % 2 === 0 ? 1 : -1) * (0.07 + (c % 4) * 0.015),
      });
    }

    // 4. Carga de activos Blender 5.3 GLB con THREE.LOD
    var oliveNodes = [];
    var readyPromise = Promise.resolve();

    if (loader) {
      readyPromise = Promise.all([
        loadLODPair(THREE, loader, base, "partenon_atenas", 115, maxAniso),
        loadLODPair(THREE, loader, base, "propileos_atenas", 95, maxAniso),
        loadLODPair(THREE, loader, base, "erecteion_cariatides", 85, maxAniso),
        loadLODPair(THREE, loader, base, "atenea_promacos", 80, maxAniso),
        loadLODPair(THREE, loader, base, "olivo_acropolis", 65, maxAniso),
      ]).then(function (assets) {
        var partenon = assets[0];
        var propileos = assets[1];
        var erecteion = assets[2];
        var atenea = assets[3];
        var olivo = assets[4];

        // Partenon Dorico Policromado (dominando la Acropolis al Sureste)
        var nPar = spawnLOD(THREE, partenon, 24, 0, -16, -0.06, 1.0, "Partenon_Atenas");
        if (nPar) group.add(nPar);

        // Propileos Monumentales (entrada Oeste con escalinata abierta)
        var nProp = spawnLOD(THREE, propileos, -38, 0, 2, 0, 1.0, "Propileos_Atenas");
        if (nProp) group.add(nProp);

        // Erecteion con Portico de 6 Cariatides (lado Norte mirando hacia el Partenon)
        var nEre = spawnLOD(THREE, erecteion, 14, 0, 26, 0, 1.0, "Erecteion_Cariatides");
        if (nEre) group.add(nEre);

        // Estatua Colosal de Atenea Promacos (en el eje sagrado entre Propileos y Partenon)
        var nAth = spawnLOD(THREE, atenea, -10, 0, 2, Math.PI, 1.0, "Atenea_Promacos");
        if (nAth) group.add(nAth);

        // Olivos sagrados de Atenea pegados a la roca de la Acropolis (cero flotacion)
        var oliveSpots = [
          [-2, 26, 1.05], [32, 28, 0.95], [44, 14, 1.10], [52, -4, 1.0],
          [48, -32, 1.08], [14, -36, 0.96], [-12, -32, 1.12], [-26, -24, 0.92],
          [-24, 24, 1.02], [-50, -16, 1.06], [-50, 20, 0.98], [28, 38, 1.05],
        ];
        for (var o = 0; o < oliveSpots.length; o++) {
          var os = oliveSpots[o];
          var ol = spawnLOD(THREE, olivo, os[0], 0, os[1], o * 0.85, os[2], "Olivo_Acropolis_" + o);
          if (ol) {
            group.add(ol);
            oliveNodes.push({ node: ol, phase: o * 0.7 });
          }
        }
      });
    }

    // 5. Registrar animaciones vivas en root.userData.civUpdaters
    var updater = function (elapsed, dt) {
      var step = Math.min(dt || 0.016, 0.05);
      for (var i = 0; i < flames.length; i++) {
        var f = flames[i];
        f.mesh.scale.set(1, 0.88 + Math.sin(elapsed * 7.2 + f.phase) * 0.16, 1);
      }
      for (var c = 0; c < citizens.length; c++) {
        var ct = citizens[c];
        ct.angle += ct.speed * step;
        var nx = ct.cx + Math.cos(ct.angle) * ct.rx;
        var nz = ct.cz + Math.sin(ct.angle) * ct.rz;
        ct.group.rotation.y = Math.atan2(nx - ct.group.position.x, nz - ct.group.position.z);
        ct.group.position.set(nx, 0.02 + Math.abs(Math.sin(elapsed * 4.8 + c)) * 0.04, nz);
      }
      for (var o = 0; o < oliveNodes.length; o++) {
        var on = oliveNodes[o];
        on.node.rotation.z = Math.sin(elapsed * 0.95 + on.phase) * 0.012;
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
