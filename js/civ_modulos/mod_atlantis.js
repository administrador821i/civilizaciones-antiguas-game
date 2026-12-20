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

  function buildMediterraneanCypresses(THREE) {
    // Grounded Atlantean cypress trees strictly on land rings (y = 0, root base at -0.15)
    var g = new THREE.Group();
    g.name = "Cipreses_Atlantida";
    var trunkMat = new THREE.MeshStandardMaterial({ color: 0x6e4f34, roughness: 0.86, metalness: 0.02 });
    var leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6c36, roughness: 0.65, metalness: 0.0 });

    var coords = [];
    // Ring 1 (R = 47.5 m) and Ring 2 (R = 78.5 m), avoiding cardinal avenues
    var radii = [47.5, 78.5];
    for (var ri = 0; ri < radii.length; ri++) {
      var R = radii[ri];
      var count = ri === 0 ? 16 : 24;
      for (var i = 0; i < count; i++) {
        var a = (i / count) * Math.PI * 2 + 0.18;
        // Keep cardinal bridge axes clear
        var mod = Math.abs(((a + Math.PI / 4) % (Math.PI / 2)) - Math.PI / 4);
        if (mod < 0.22) continue;
        coords.push({ x: Math.cos(a) * R, z: Math.sin(a) * R, s: 0.85 + ((i * 37) % 10) * 0.035 });
      }
    }

    var trunkGeom = new THREE.CylinderGeometry(0.16, 0.24, 2.4, 6);
    trunkGeom.translate(0, 1.05, 0); // bottom at -0.15 -> seated in earth
    var crownGeom = new THREE.ConeGeometry(1.05, 6.2, 8);
    crownGeom.translate(0, 4.8, 0);

    var trunks = new THREE.InstancedMesh(trunkGeom, trunkMat, coords.length);
    var crowns = new THREE.InstancedMesh(crownGeom, leafMat, coords.length);
    trunks.castShadow = true;
    crowns.castShadow = true;
    crowns.receiveShadow = true;

    var dummy = new THREE.Object3D();
    for (var k = 0; k < coords.length; k++) {
      var c = coords[k];
      dummy.position.set(c.x, 0, c.z);
      dummy.rotation.set(0, k * 1.1, 0);
      dummy.scale.setScalar(c.s);
      dummy.updateMatrix();
      trunks.setMatrixAt(k, dummy.matrix);
      crowns.setMatrixAt(k, dummy.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    g.add(trunks, crowns);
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

    // 1. Shimmering Turquoise Ocean Plane (R = 135 m, y = -0.45)
    var seaTex = makeTurquoiseSeaTexture(THREE);
    var seaMat = new THREE.MeshPhysicalMaterial({
      color: 0x18b0c8,
      map: seaTex,
      roughness: 0.08,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.94,
    });
    var seaMesh = new THREE.Mesh(new THREE.CircleGeometry(138, 64), seaMat);
    seaMesh.rotation.x = -Math.PI / 2;
    seaMesh.position.y = -0.45;
    seaMesh.receiveShadow = true;
    seaMesh.name = "Mar_Turquesa_Atlantida";
    group.add(seaMesh);

    // 2. Three Concentric Land Zones (Acropolis R=26, Ring1 R=40..56, Ring2 R=70..88)
    var acropolisTopMat = new THREE.MeshStandardMaterial({ color: 0xf0e7d6, roughness: 0.56, metalness: 0.04 });
    var ring1TopMat = new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.62, metalness: 0.03 });
    var ring2TopMat = new THREE.MeshStandardMaterial({ color: 0xdccfb6, roughness: 0.66, metalness: 0.03 });
    var quayMat = new THREE.MeshStandardMaterial({ color: 0xd8c6a8, roughness: 0.58, metalness: 0.04 });

    group.add(buildLandRing(THREE, 0, 26.0, 2.2, acropolisTopMat, quayMat));
    group.add(buildLandRing(THREE, 40.0, 56.0, 2.2, ring1TopMat, quayMat));
    group.add(buildLandRing(THREE, 70.0, 88.0, 2.2, ring2TopMat, quayMat));

    // Register walk zones for Acropolis & Concentric Land Rings
    safeAddWalkZone(helpers, 0, 0, 25.5, 0);
    safeAddWalkZone(helpers, 0, 0, 88.0, 0);

    // 3. Three Metallic Concentric Ring Walls (Plato's Critias: Orichalcum, Silver/Tin, Bronze)
    var matOrichalcum = new THREE.MeshStandardMaterial({
      color: 0xf48c3e,
      roughness: 0.28,
      metalness: 0.56,
      emissive: 0xa84810,
      emissiveIntensity: 0.24,
    });
    var matSilver = new THREE.MeshStandardMaterial({
      color: 0xdce4ee,
      roughness: 0.26,
      metalness: 0.52,
      emissive: 0x5c6d82,
      emissiveIntensity: 0.12,
    });
    var matBronze = new THREE.MeshStandardMaterial({
      color: 0xdca54e,
      roughness: 0.30,
      metalness: 0.54,
      emissive: 0x6e4714,
      emissiveIntensity: 0.14,
    });

    group.add(buildSegmentedRingWall(THREE, 25.4, 5.2, 1.3, matOrichalcum, 0.22));
    group.add(buildSegmentedRingWall(THREE, 55.2, 6.2, 1.5, matSilver, 0.14));
    group.add(buildSegmentedRingWall(THREE, 87.2, 7.2, 1.7, matBronze, 0.10));

    // 4. Sacred Hot & Cold Springs on the Acropolis + Grounded Cypress Trees on Land Rings
    var fountains = [
      buildSacredSpringFountain(THREE, -15.5, 13.5, true),
      buildSacredSpringFountain(THREE, +15.5, 13.5, false),
    ];
    for (var fi = 0; fi < fountains.length; fi++) {
      group.add(fountains[fi].group);
    }
    group.add(buildMediterraneanCypresses(THREE));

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
        s.mesh.position.set(sx, -0.42 + Math.sin(t * 1.8 + si) * 0.06, sz);
        // Tangent heading along circular ring
        s.mesh.rotation.y = -s.angle + (s.dir > 0 ? 0 : Math.PI);
        s.mesh.rotation.z = Math.sin(t * 1.4 + si) * 0.04;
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
