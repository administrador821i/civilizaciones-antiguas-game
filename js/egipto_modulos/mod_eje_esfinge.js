/**
 * Modulo Antiguo Egipto (Guiza en estado perfecto):
 *   Eje Axial de la Gran Esfinge Pintada, Portal Monolitico (Trilito),
 *   2 Obeliscos Monumentales (h=20m), Estanques Turquesa con Reflejo,
 *   Ribera del Nilo con Muelles, Felucas navegando y Vegetacion de Ribera.
 *
 * Agente: agente-eje-esfinge
 *
 * Contrato de Coordenadas Maestro (Este = +X hacia Nilo, Oeste = -X hacia Piramides, suelo y = 0):
 *   - Zona asignada: x in [30, 130] (rio Nilo hasta x = 145)
 *   - Pasillo central de camara DESPEJADO: z in [-5.0, 5.0]
 *   - Gran Esfinge Pintada en (36, 0, 22) mirando al Este (+X), h ≈ 8.5 m
 *   - Portal Monolitico (Trilito) en (50, 0, 22) frente a la Esfinge
 *   - 2 Obeliscos Monumentales (h = 20 m) en (66, 0, ±10.5)
 *   - 2 Estanques Turquesa Rectangulares en (62, 0, ±17.5)
 *   - Rio Nilo turquesa reflectante en x in [78, 145], muelles de madera, felucas navegando
 *   - Palmeras / juncos / cultivos EXCLUSIVAMENTE en x in [66, 78], apoyados en el suelo (cero flotacion)
 *
 * Activos Blender 5.3 GLB (LOD0 + LOD1) en assets/blender/egipto/:
 *   - esfinge_perfecta_lod0.glb / esfinge_perfecta_lod1.glb
 *   - obelisco_guiza_lod0.glb   / obelisco_guiza_lod1.glb
 *   - palmera_nilo_lod0.glb     / palmera_nilo_lod1.glb
 */
(function () {
  "use strict";

  window.EgyptModules = window.EgyptModules || {};

  var ZONE_BOUNDS = {
    xMin: 27.0,
    xMax: 145.0,
    zMin: -96.0,
    zMax: 96.0,
    vegetationXMin: 66.0,
    vegetationXMax: 78.0,
    nileXMin: 78.0,
    nileXMax: 145.0,
    corridorClearZ: 5.0,
  };

  function resolveBasePath(ctx) {
    var base =
      (ctx && (ctx.assetBasePath || ctx.blenderBasePath || ctx.egyptAssetsPath)) ||
      "assets/blender/egipto/";
    if (base.charAt(base.length - 1) !== "/") base += "/";
    return base;
  }

  function resolveGroundY(ctx, x, z) {
    if (ctx && typeof ctx.getHeightAt === "function") {
      var h = ctx.getHeightAt(x, z);
      if (Number.isFinite(h)) return h;
    }
    return 0;
  }

  function resolveLoader(THREE, ctx) {
    if (ctx && ctx.gltfLoader) return ctx.gltfLoader;
    if (ctx && ctx.loader && typeof ctx.loader.load === "function") return ctx.loader;
    if (THREE && typeof THREE.GLTFLoader === "function") return new THREE.GLTFLoader();
    if (typeof window.GLTFLoader === "function") return new window.GLTFLoader();
    return null;
  }

  function configureLoadedScene(scene, maxAniso) {
    var aniso = Math.min(maxAniso || 4, 8);
    scene.traverse(function (node) {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;
      node.frustumCulled = true;
      var mats = Array.isArray(node.material) ? node.material : [node.material];
      for (var i = 0; i < mats.length; i++) {
        var m = mats[i];
        if (!m) continue;
        if (m.map) m.map.anisotropy = aniso;
        if (m.normalMap) m.normalMap.anisotropy = aniso;
        if (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) {
          if (m.envMapIntensity === undefined || m.envMapIntensity === 1) {
            m.envMapIntensity = 0.95;
          }
        }
      }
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
        function (err) {
          reject(err);
        }
      );
    });
  }

  function buildLODNode(THREE, lod0Obj, lod1Obj, switchDistance, name) {
    var lod = new THREE.LOD();
    lod.name = name;
    lod.autoUpdate = true;
    if (lod0Obj) lod.addLevel(lod0Obj, 0);
    if (lod1Obj) lod.addLevel(lod1Obj, switchDistance);
    return lod;
  }

  // Deterministic pseudo-random helper so placements are 100% reproducible
  function seededRand(seed) {
    var s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453123;
    return s - Math.floor(s);
  }

  // ===========================================================================
  // PROCEDURAL CANVAS TEXTURES (WATER RIPPLES, LIMESTONE PAVING, BASALT)
  // ===========================================================================

  function makeWaterTexture(THREE, isPool) {
    var size = 256;
    var canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    var c = canvas.getContext("2d");

    var grad = c.createLinearGradient(0, 0, size, size);
    if (isPool) {
      grad.addColorStop(0, "#19a8b8");
      grad.addColorStop(0.5, "#28c2cc");
      grad.addColorStop(1, "#1490a6");
    } else {
      grad.addColorStop(0, "#0f8298");
      grad.addColorStop(0.5, "#199eb0");
      grad.addColorStop(1, "#0d748c");
    }
    c.fillStyle = grad;
    c.fillRect(0, 0, size, size);

    // Subtle sunlit caustic & ripple bands
    c.lineWidth = 1.6;
    for (var i = 0; i < 42; i++) {
      var y = (i / 42) * size;
      var alpha = 0.08 + 0.09 * Math.sin(i * 1.7);
      c.strokeStyle = "rgba(185, 248, 255, " + alpha.toFixed(3) + ")";
      c.beginPath();
      for (var x = 0; x <= size; x += 16) {
        var dy = Math.sin((x / size) * Math.PI * 4 + i * 0.8) * 3.5;
        if (x === 0) c.moveTo(x, y + dy);
        else c.lineTo(x, y + dy);
      }
      c.stroke();
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(isPool ? 2 : 5, isPool ? 1.5 : 14);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeStonePavingTexture(THREE, rx, ry) {
    var size = 256;
    var canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    var c = canvas.getContext("2d");

    c.fillStyle = "#c9b28a";
    c.fillRect(0, 0, size, size);

    var rows = 6;
    var cols = 4;
    var rh = size / rows;
    var cw = size / cols;
    for (var r = 0; r < rows; r++) {
      var off = (r % 2) * (cw * 0.5);
      for (var col = -1; col <= cols; col++) {
        var rnd = seededRand(r * 19 + col * 37 + 11);
        var v = Math.floor(204 + rnd * 24);
        c.fillStyle = "rgb(" + v + "," + Math.floor(v * 0.89) + "," + Math.floor(v * 0.70) + ")";
        c.fillRect(col * cw + off + 1.5, r * rh + 1.5, cw - 3, rh - 3);
      }
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx || 4, ry || 4);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // ===========================================================================
  // 1. PORTAL MONOLITICO (TRILITO) FRENTE A LA ESFINGE EN (50, 0, 22)
  // ===========================================================================

  function buildMonolithicTrilithon(THREE, ctx) {
    var group = new THREE.Group();
    group.name = "Portal_Monolitico_Esfinge";

    var gx = 50.0;
    var gz = 22.0;
    var gy = resolveGroundY(ctx, gx, gz);

    var basaltMat = new THREE.MeshStandardMaterial({
      color: 0x4b4a48,
      roughness: 0.72,
      metalness: 0.08,
    });
    var trimMat = new THREE.MeshStandardMaterial({
      color: 0x3b3a38,
      roughness: 0.65,
      metalness: 0.12,
    });
    var goldMat = new THREE.MeshStandardMaterial({
      color: 0xe8b92e,
      roughness: 0.24,
      metalness: 0.88,
      emissive: 0x442d05,
      emissiveIntensity: 0.15,
    });
    var stoneMat = new THREE.MeshStandardMaterial({
      color: 0xd4be96,
      roughness: 0.78,
      metalness: 0.02,
    });

    // Threshold stone slab seated in ground
    var baseSlab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 5.6), stoneMat);
    baseSlab.position.set(0, 0.07, 0);
    baseSlab.receiveShadow = true;
    baseSlab.castShadow = true;
    group.add(baseSlab);

    // Two massive slightly-tapered monolithic dark-stone jamb piers (z = ±1.72)
    var pierH = 6.2;
    var pierGeom = new THREE.CylinderGeometry(0.46, 0.56, pierH, 4, 1);
    pierGeom.rotateY(Math.PI / 4);
    for (var s = -1; s <= 1; s += 2) {
      var pier = new THREE.Mesh(pierGeom, basaltMat);
      pier.scale.set(1.18, 1.0, 1.02);
      pier.position.set(0, 0.18 + pierH * 0.5, s * 1.72);
      pier.castShadow = true;
      pier.receiveShadow = true;
      group.add(pier);

      // Molded plinth under each pier
      var plinth = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.36, 1.18), trimMat);
      plinth.position.set(0, 0.34, s * 1.72);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);
    }

    // Heavy monolithic lintel beam spanning both piers
    var lintel = new THREE.Mesh(new THREE.BoxGeometry(1.24, 1.12, 4.95), basaltMat);
    lintel.position.set(0, 0.18 + pierH + 0.54, 0);
    lintel.castShadow = true;
    lintel.receiveShadow = true;
    group.add(lintel);

    // Upper stepped cornice cap
    var cornice = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.28, 5.22), trimMat);
    cornice.position.set(0, 0.18 + pierH + 1.20, 0);
    cornice.castShadow = true;
    cornice.receiveShadow = true;
    group.add(cornice);

    // Carved Golden Solar Disk + Winged Frieze on East (+X) face of lintel
    var disk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 18), goldMat);
    disk.rotation.z = Math.PI / 2;
    disk.position.set(0.64, 0.18 + pierH + 0.56, 0);
    group.add(disk);

    var wingBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 2.45), goldMat);
    wingBar.position.set(0.63, 0.18 + pierH + 0.56, 0);
    group.add(wingBar);

    group.position.set(gx, gy, gz);
    return group;
  }

  // ===========================================================================
  // 2. ESTANQUES TURQUESA RECTANGULARES CON REFLEJO EN (62, 0, ±17.5)
  // ===========================================================================

  function buildTurquoisePools(THREE, ctx) {
    var group = new THREE.Group();
    group.name = "Estanques_Turquesa";

    var poolWaterTex = makeWaterTexture(THREE, true);
    var copingMat = new THREE.MeshStandardMaterial({
      color: 0xdfd0b2,
      roughness: 0.62,
      metalness: 0.04,
    });
    var basinMat = new THREE.MeshStandardMaterial({
      color: 0x106a78,
      roughness: 0.55,
      metalness: 0.05,
    });
    var waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x22c4d4,
      map: poolWaterTex,
      roughness: 0.07,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 0.95,
      transparent: true,
      opacity: 0.88,
    });

    var lenX = 9.0; // x in [57.5, 66.5]
    var lenZ = 4.4; // |z| in [15.3, 19.7]
    var rimW = 0.48;
    var rimH = 0.34;

    var poolCenters = [
      { x: 62.0, z: -17.5, name: "Estanque_Sur" },
      { x: 62.0, z: +17.5, name: "Estanque_Norte" },
    ];

    for (var i = 0; i < poolCenters.length; i++) {
      var pc = poolCenters[i];
      var py = resolveGroundY(ctx, pc.x, pc.z);
      var pGroup = new THREE.Group();
      pGroup.name = pc.name;
      pGroup.position.set(pc.x, py, pc.z);

      // Recessed turquoise basin floor
      var floor = new THREE.Mesh(new THREE.PlaneGeometry(lenX, lenZ), basinMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.18;
      floor.receiveShadow = true;
      pGroup.add(floor);

      // Reflective turquoise fluid water surface (subdivided for live wave swell)
      var poolMat = (window.GameGraphics && window.GameGraphics.createFluidWaterMaterial)
        ? window.GameGraphics.createFluidWaterMaterial(true, { flowX: 0.15, flowZ: 0.12, flowSpeed: 0.45, waveAmp: 0.025, deepColor: 0x0b6c7a, shallowColor: 0x26d2dc })
        : waterMat;
      var water = new THREE.Mesh(new THREE.PlaneGeometry(lenX - 0.12, lenZ - 0.12, 16, 10), poolMat);
      water.rotation.x = -Math.PI / 2;
      water.position.y = 0.17;
      water.name = "Estanque_Sagrado_Agua_" + i;
      water.userData._gfxWaterKind = "turq";
      water.receiveShadow = true;
      pGroup.add(water);

      // 4 Limestone coping walls framing the rectangular pool
      var sideN = new THREE.Mesh(new THREE.BoxGeometry(lenX + rimW * 2, rimH, rimW), copingMat);
      sideN.position.set(0, rimH * 0.5 - 0.04, (lenZ + rimW) * 0.5);
      sideN.castShadow = true;
      sideN.receiveShadow = true;
      pGroup.add(sideN);

      var sideS = sideN.clone();
      sideS.position.z = -(lenZ + rimW) * 0.5;
      pGroup.add(sideS);

      var sideE = new THREE.Mesh(new THREE.BoxGeometry(rimW, rimH, lenZ), copingMat);
      sideE.position.set((lenX + rimW) * 0.5, rimH * 0.5 - 0.04, 0);
      sideE.castShadow = true;
      sideE.receiveShadow = true;
      pGroup.add(sideE);

      var sideW = sideE.clone();
      sideW.position.x = -(lenX + rimW) * 0.5;
      pGroup.add(sideW);

      // Stepped stone walkway apron around pool
      var apron = new THREE.Mesh(
        new THREE.BoxGeometry(lenX + rimW * 2 + 1.2, 0.08, lenZ + rimW * 2 + 1.2),
        copingMat
      );
      apron.position.y = -0.02;
      apron.receiveShadow = true;
      pGroup.add(apron);

      group.add(pGroup);
    }

    return { group: group, waterTex: poolWaterTex };
  }

  // ===========================================================================
  // 3. RIO NILO TURQUESA REFLECTANTE (x in [78, 145]), MUELLES Y FELUCAS
  // ===========================================================================

  function buildNileAndDocks(THREE, ctx) {
    var group = new THREE.Group();
    group.name = "Ribera_Del_Nilo";

    var nileTex = makeWaterTexture(THREE, false);
    var riverW = 67.0; // x in [78, 145]
    var riverL = 192.0; // z in [-96, 96]

    // Sloped fertile silt & wet sand western riverbank (x in [75.0, 81.0])
    var bankMat = new THREE.MeshStandardMaterial({
      color: 0x8a7554,
      roughness: 0.88,
      metalness: 0.02,
    });
    var bankGeom = new THREE.PlaneGeometry(7.2, riverL, 6, 1);
    bankGeom.rotateX(-Math.PI / 2);
    var posAttr = bankGeom.attributes.position;
    for (var vi = 0; vi < posAttr.count; vi++) {
      var lx = posAttr.getX(vi); // -3.6 .. +3.6
      var t = (lx + 3.6) / 7.2; // 0 at west (x=74.8) -> 1 at east (x=82.0)
      posAttr.setY(vi, 0.02 - t * 1.45);
    }
    bankGeom.computeVertexNormals();
    var bankMesh = new THREE.Mesh(bankGeom, bankMat);
    bankMesh.position.set(78.4, 0, 0);
    bankMesh.receiveShadow = true;
    group.add(bankMesh);

    // Fertile green-silt strip along x in [66.5, 76.2] where palms & crops grow
    var fertileMat = new THREE.MeshStandardMaterial({
      color: 0x5c6b3b,
      roughness: 0.92,
      metalness: 0.0,
    });
    // Two fertile strips leaving central ceremonial plaza z in [-14, 14] paved in limestone
    var stripSpecs = [
      { x: 71.5, z: -48.0, w: 9.8, l: 68.0 },
      { x: 71.5, z: +48.0, w: 9.8, l: 68.0 },
    ];
    for (var si = 0; si < stripSpecs.length; si++) {
      var st = stripSpecs[si];
      var strip = new THREE.Mesh(new THREE.PlaneGeometry(st.w, st.l), fertileMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(st.x, 0.015, st.z);
      strip.receiveShadow = true;
      group.add(strip);
    }

    // Ceremonial limestone paving apron around obelisks & Sphinx axis (keeping corridor clear)
    var pavingTex = makeStonePavingTexture(THREE, 5, 8);
    var pavingMat = new THREE.MeshStandardMaterial({
      map: pavingTex,
      roughness: 0.78,
      metalness: 0.02,
    });
    var obeliskApron = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 28.0), pavingMat);
    obeliskApron.rotation.x = -Math.PI / 2;
    obeliskApron.position.set(69.0, 0.018, 0.0);
    obeliskApron.receiveShadow = true;
    group.add(obeliskApron);

    var sphinxApron = new THREE.Mesh(new THREE.PlaneGeometry(26.5, 8.6), pavingMat);
    sphinxApron.rotation.x = -Math.PI / 2;
    sphinxApron.position.set(39.5, 0.018, 22.0);
    sphinxApron.receiveShadow = true;
    group.add(sphinxApron);

    // Reflective Turquoise Fluid Nile Water Surface (x in [78, 145], y = -0.35, subdivided for 3D current)
    var nileOpts = { flowX: 0.04, flowZ: -1.0, flowSpeed: 1.85, waveAmp: 0.095, deepColor: 0x0a5e70, shallowColor: 0x1fc3cf, opacity: 0.93 };
    var nileMat = (window.GameGraphics && window.GameGraphics.createFluidWaterMaterial)
      ? window.GameGraphics.createFluidWaterMaterial(true, nileOpts)
      : new THREE.MeshPhysicalMaterial({
          color: 0x16a2b8,
          map: nileTex,
          roughness: 0.09,
          metalness: 0.22,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
          reflectivity: 0.92,
          transparent: true,
          opacity: 0.92,
        });
    var nileMesh = new THREE.Mesh(new THREE.PlaneGeometry(riverW, riverL, 32, 64), nileMat);
    nileMesh.rotation.x = -Math.PI / 2;
    nileMesh.position.set(78.0 + riverW * 0.5, -0.35, 0);
    nileMesh.receiveShadow = false;
    nileMesh.name = "Rio_Nilo_Agua";
    nileMesh.userData._gfxWaterKind = "river";
    nileMesh.userData._gfxWaterOpts = nileOpts;
    group.add(nileMesh);

    // Subtle shimmering shoreline foam strip along x = 78.1
    var foamMat = new THREE.MeshBasicMaterial({
      color: 0xdff8fb,
      transparent: true,
      opacity: 0.34,
    });
    var foam = new THREE.Mesh(new THREE.PlaneGeometry(0.65, riverL), foamMat);
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(78.35, -0.33, 0);
    group.add(foam);

    // Wooden Docks / Jetties extending from riverbank (x=75.8..85.6)
    var woodMat = new THREE.MeshStandardMaterial({
      color: 0x7b5434,
      roughness: 0.82,
      metalness: 0.04,
    });
    var darkWoodMat = new THREE.MeshStandardMaterial({
      color: 0x543822,
      roughness: 0.88,
      metalness: 0.04,
    });
    var clayMat = new THREE.MeshStandardMaterial({
      color: 0xb9683c,
      roughness: 0.72,
      metalness: 0.04,
    });

    var dockPositionsZ = [-9.2, +9.2, +22.0];
    for (var di = 0; di < dockPositionsZ.length; di++) {
      var dz = dockPositionsZ[di];
      var dGroup = new THREE.Group();
      dGroup.name = "Muelle_Nilo_" + di;
      var dockLen = 9.8;
      var dockW = di === 2 ? 3.4 : 2.6;
      var deckY = 0.14;

      // Deck planks
      var nPlanks = 18;
      for (var p = 0; p < nPlanks; p++) {
        var px = 75.8 + (p + 0.5) * (dockLen / nPlanks);
        var plank = new THREE.Mesh(
          new THREE.BoxGeometry(dockLen / nPlanks - 0.05, 0.10, dockW),
          woodMat
        );
        plank.position.set(px, deckY, dz);
        plank.castShadow = true;
        plank.receiveShadow = true;
        dGroup.add(plank);
      }

      // Two longitudinal support beams
      for (var bs = -1; bs <= 1; bs += 2) {
        var beam = new THREE.Mesh(new THREE.BoxGeometry(dockLen, 0.16, 0.18), darkWoodMat);
        beam.position.set(75.8 + dockLen * 0.5, deckY - 0.12, dz + bs * (dockW * 0.38));
        beam.castShadow = true;
        dGroup.add(beam);
      }

      // Wooden pilings driven deep into riverbed (y = -2.2 .. +0.62)
      for (var pxIdx = 0; pxIdx < 4; pxIdx++) {
        var pileX = 76.6 + pxIdx * 2.85;
        for (var ps = -1; ps <= 1; ps += 2) {
          var pileH = 2.85;
          var pile = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, pileH, 8), darkWoodMat);
          pile.position.set(pileX, -2.2 + pileH * 0.5, dz + ps * (dockW * 0.44));
          pile.castShadow = true;
          dGroup.add(pile);
        }
      }

      // Clay amphorae resting cleanly on the dock deck
      for (var a = 0; a < 2; a++) {
        var amp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.62, 10), clayMat);
        amp.position.set(78.2 + a * 0.55, deckY + 0.36, dz + (a === 0 ? -0.82 : -0.58));
        amp.castShadow = true;
        dGroup.add(amp);
      }

      group.add(dGroup);
    }

    // 6 Traditional Egyptian Feluccas gliding smoothly on the Nile (x in [89, 134])
    var feluccas = [];
    var hullMat = new THREE.MeshStandardMaterial({ color: 0x734424, roughness: 0.74, metalness: 0.04 });
    var deckMat = new THREE.MeshStandardMaterial({ color: 0x9b6e44, roughness: 0.80, metalness: 0.02 });
    var sailMat = new THREE.MeshStandardMaterial({
      color: 0xf6ebd2,
      roughness: 0.68,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    var stripeMat = new THREE.MeshStandardMaterial({
      color: 0xb83824,
      roughness: 0.72,
      side: THREE.DoubleSide,
    });

    // Build shared sculpted lateen sail geometry (curved billowing triangular sail)
    var sailGeom = new THREE.BufferGeometry();
    var sVerts = new Float32Array([
      0.0, 1.3, -1.8,
      0.42, 3.6, -0.3,
      0.0, 6.2, 1.9,
      0.0, 1.3, -1.8,
      0.42, 3.6, -0.3,
      0.10, 1.5, 2.2,
      0.42, 3.6, -0.3,
      0.0, 6.2, 1.9,
      0.10, 1.5, 2.2,
    ]);
    sailGeom.setAttribute("position", new THREE.BufferAttribute(sVerts, 3));
    sailGeom.computeVertexNormals();

    var feluccaConfigs = [
      { x: 91.0, z: -38.0, speed: 1.15, dir: 1, scale: 1.08, phase: 0.0 },
      { x: 98.5, z: 14.0, speed: 0.92, dir: -1, scale: 0.96, phase: 1.4 },
      { x: 108.0, z: -12.0, speed: 1.28, dir: 1, scale: 1.15, phase: 2.7 },
      { x: 117.5, z: 42.0, speed: 0.85, dir: -1, scale: 1.0, phase: 4.1 },
      { x: 125.0, z: -56.0, speed: 1.05, dir: 1, scale: 1.12, phase: 5.2 },
      { x: 133.5, z: 26.0, speed: 0.98, dir: -1, scale: 0.92, phase: 3.3 },
    ];

    for (var fi = 0; fi < feluccaConfigs.length; fi++) {
      var fc = feluccaConfigs[fi];
      var boat = new THREE.Group();
      boat.name = "Feluca_" + fi;

      // Curved double-ended Egyptian hull
      var hull = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.55, 5.2, 10), hullMat);
      hull.rotation.x = Math.PI / 2;
      hull.scale.set(1.15, 1.0, 0.52);
      hull.position.y = 0.22;
      hull.castShadow = true;
      hull.receiveShadow = true;
      boat.add(hull);

      // Raised curved prow & stern stems
      var prow = new THREE.Mesh(new THREE.ConeGeometry(0.56, 1.55, 8), hullMat);
      prow.rotation.x = Math.PI * 0.42;
      prow.position.set(0, 0.52, 2.85);
      prow.castShadow = true;
      boat.add(prow);

      var stern = new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.35, 8), hullMat);
      stern.rotation.x = -Math.PI * 0.44;
      stern.position.set(0, 0.46, -2.75);
      stern.castShadow = true;
      boat.add(stern);

      // Wooden deck + small cabin canopy
      var deck = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.10, 3.8), deckMat);
      deck.position.set(0, 0.48, -0.1);
      boat.add(deck);

      var canopy = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.65, 1.25), stripeMat);
      canopy.position.set(0, 0.85, -1.15);
      canopy.castShadow = true;
      boat.add(canopy);

      // Mast & angled lateen yard spar
      var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 5.2, 7), darkWoodMat);
      mast.position.set(0, 2.95, 0.35);
      mast.castShadow = true;
      boat.add(mast);

      var yard = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 6.4, 6), darkWoodMat);
      yard.rotation.x = 0.64;
      yard.position.set(0, 3.75, 0.15);
      boat.add(yard);

      // Billowing lateen sail
      var sail = new THREE.Mesh(sailGeom, sailMat);
      sail.castShadow = true;
      boat.add(sail);

      boat.scale.setScalar(fc.scale);
      boat.position.set(fc.x, -0.36, fc.z);
      boat.rotation.y = fc.dir > 0 ? 0 : Math.PI;
      group.add(boat);

      feluccas.push({
        mesh: boat,
        baseX: fc.x,
        z: fc.z,
        speed: fc.speed,
        dir: fc.dir,
        phase: fc.phase,
      });
    }

    return { group: group, nileTex: nileTex, feluccas: feluccas };
  }

  // ===========================================================================
  // 4. VEGETACION DE RIBERA (JUNCOS/PAPIROS Y CULTIVOS) ESTRICTAMENTE EN x in [66, 78]
  // ===========================================================================

  function buildReedsAndCrops(THREE, ctx) {
    var group = new THREE.Group();
    group.name = "Juncos_Y_Cultivos_Nilo";

    // A. Papyrus Reeds (InstancedMesh) strictly along water edges x in [75.8, 77.9] & pool rims x in [66.2, 67.6]
    var reedStalkGeom = new THREE.CylinderGeometry(0.025, 0.045, 1.75, 5);
    reedStalkGeom.translate(0, 0.82, 0); // bottom at -0.055 -> rooted firmly in earth!
    var reedMat = new THREE.MeshStandardMaterial({
      color: 0x2f6b28,
      roughness: 0.72,
      metalness: 0.0,
    });

    var reedPositions = [];
    // Along Nile shoreline (leaving central camera corridor z in [-5.8, 5.8] clear)
    for (var i = 0; i < 160; i++) {
      var z = -76.0 + (i / 159) * 152.0;
      if (Math.abs(z) < 6.2) continue;
      // Skip directly inside dock footprints
      if (Math.abs(z + 9.2) < 1.9 || Math.abs(z - 9.2) < 1.9 || Math.abs(z - 22.0) < 2.2) continue;
      var rx = 75.9 + seededRand(i * 7.3) * 1.95;
      var rz = z + (seededRand(i * 13.1) - 0.5) * 0.9;
      reedPositions.push({ x: rx, z: rz, s: 0.75 + seededRand(i * 3.7) * 0.65 });
    }
    // Around east corners of the turquoise pools (x in [66.4, 67.5])
    var poolCorners = [
      { x: 66.8, z: -15.0 }, { x: 66.9, z: -20.0 },
      { x: 66.8, z: +15.0 }, { x: 66.9, z: +20.0 },
    ];
    for (var ci = 0; ci < poolCorners.length; ci++) {
      for (var k = 0; k < 6; k++) {
        var ang = (k / 6) * Math.PI * 2;
        reedPositions.push({
          x: poolCorners[ci].x + Math.cos(ang) * 0.42,
          z: poolCorners[ci].z + Math.sin(ang) * 0.42,
          s: 0.62 + seededRand(ci * 23 + k) * 0.35,
        });
      }
    }

    var reedInst = new THREE.InstancedMesh(reedStalkGeom, reedMat, reedPositions.length);
    reedInst.castShadow = true;
    reedInst.receiveShadow = true;
    var dummy = new THREE.Object3D();
    for (var ri = 0; ri < reedPositions.length; ri++) {
      var rp = reedPositions[ri];
      var ry = resolveGroundY(ctx, rp.x, rp.z);
      // Follow gentle bank slope if x > 75.5
      if (rp.x > 75.5) ry -= ((rp.x - 75.5) / 6.5) * 0.45;
      dummy.position.set(rp.x, ry - 0.04, rp.z);
      dummy.rotation.set(
        (seededRand(ri * 5.1) - 0.5) * 0.22,
        seededRand(ri * 9.7) * Math.PI * 2,
        (seededRand(ri * 11.3) - 0.5) * 0.22
      );
      dummy.scale.set(rp.s, rp.s, rp.s);
      dummy.updateMatrix();
      reedInst.setMatrixAt(ri, dummy.matrix);
    }
    reedInst.instanceMatrix.needsUpdate = true;
    group.add(reedInst);

    // B. Irrigated Nile Crop Plots (x in [68.2, 74.6], z in [-52, -25] and [28, 55])
    var siltMat = new THREE.MeshStandardMaterial({ color: 0x3f3324, roughness: 0.94 });
    var canalMat = new THREE.MeshStandardMaterial({ color: 0x1eaab8, roughness: 0.14, metalness: 0.15 });
    var cropMat = new THREE.MeshStandardMaterial({ color: 0x7da032, roughness: 0.78 });

    var cropPatches = [
      { x: 71.2, z: -32.0, w: 5.6, l: 10.0 },
      { x: 71.2, z: -45.0, w: 5.6, l: 10.0 },
      { x: 71.2, z: +34.0, w: 5.6, l: 10.0 },
      { x: 71.2, z: +47.0, w: 5.6, l: 10.0 },
    ];

    var cropTuftGeom = new THREE.ConeGeometry(0.24, 0.72, 5);
    cropTuftGeom.translate(0, 0.34, 0);
    var cropMatrixList = [];

    for (var pi = 0; pi < cropPatches.length; pi++) {
      var cp = cropPatches[pi];
      var py = resolveGroundY(ctx, cp.x, cp.z);

      var soil = new THREE.Mesh(new THREE.BoxGeometry(cp.w, 0.08, cp.l), siltMat);
      soil.position.set(cp.x, py + 0.02, cp.z);
      soil.receiveShadow = true;
      group.add(soil);

      // Narrow irrigation canal running through the center of each plot
      var canal = new THREE.Mesh(new THREE.BoxGeometry(cp.w + 0.6, 0.04, 0.45), canalMat);
      canal.position.set(cp.x + 0.3, py + 0.05, cp.z);
      group.add(canal);

      // Rows of wheat/flax seated directly on the soil
      for (var row = -4; row <= 4; row++) {
        if (row === 0) continue; // canal gap
        for (var col = -2; col <= 2; col++) {
          cropMatrixList.push({
            x: cp.x + col * 1.05 + (seededRand(pi * 97 + row * 11 + col) - 0.5) * 0.2,
            y: py + 0.04,
            z: cp.z + row * 1.05,
            s: 0.85 + seededRand(pi * 31 + row * 7 + col * 3) * 0.35,
          });
        }
      }
    }

    var cropInst = new THREE.InstancedMesh(cropTuftGeom, cropMat, cropMatrixList.length);
    cropInst.castShadow = true;
    cropInst.receiveShadow = true;
    for (var ci2 = 0; ci2 < cropMatrixList.length; ci2++) {
      var cm = cropMatrixList[ci2];
      dummy.position.set(cm.x, cm.y, cm.z);
      dummy.rotation.set(0, seededRand(ci2 * 5.7) * Math.PI * 2, 0);
      dummy.scale.set(cm.s, cm.s, cm.s);
      dummy.updateMatrix();
      cropInst.setMatrixAt(ci2, dummy.matrix);
    }
    cropInst.instanceMatrix.needsUpdate = true;
    group.add(cropInst);

    return group;
  }

  // ===========================================================================
  // 5. FALLBACKS LIGERO-PROCEDURALES (SI ALGUN GLB FALLA O TARDA EN CARGAR)
  // ===========================================================================

  function buildFallbackObelisk(THREE) {
    var g = new THREE.Group();
    var stone = new THREE.MeshStandardMaterial({ color: 0xdec086, roughness: 0.62 });
    var gold = new THREE.MeshStandardMaterial({ color: 0xf7ca36, roughness: 0.2, metalness: 0.92 });
    var base = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.2, 2.8), stone);
    base.position.y = 1.1;
    var shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.92, 15.6, 4), stone);
    shaft.rotation.y = Math.PI / 4;
    shaft.position.y = 10.0;
    var tip = new THREE.Mesh(new THREE.ConeGeometry(0.86, 2.2, 4), gold);
    tip.rotation.y = Math.PI / 4;
    tip.position.y = 18.9;
    g.add(base, shaft, tip);
    return g;
  }

  function buildFallbackPalm(THREE) {
    var g = new THREE.Group();
    var bark = new THREE.MeshStandardMaterial({ color: 0x6b4b2a, roughness: 0.88 });
    var leaf = new THREE.MeshStandardMaterial({ color: 0x2e5e22, roughness: 0.62, side: THREE.DoubleSide });
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.34, 9.4, 8), bark);
    trunk.position.y = 4.6;
    g.add(trunk);
    for (var i = 0; i < 8; i++) {
      var a = (i / 8) * Math.PI * 2;
      var frond = new THREE.Mesh(new THREE.ConeGeometry(0.65, 3.6, 4), leaf);
      frond.position.set(Math.cos(a) * 1.45, 9.1, Math.sin(a) * 1.45);
      frond.rotation.z = -Math.cos(a) * 1.15;
      frond.rotation.x = Math.sin(a) * 1.15;
      g.add(frond);
    }
    return g;
  }

  // ===========================================================================
  // PALM PLACEMENT TABLE — STRICTLY IN x in [66, 78], ZERO FLOATING, CORRIDOR CLEAR
  // ===========================================================================

  function getPalmPlacements() {
    return [
      // Framing the turquoise pools (x in [66.6, 69.2])
      { x: 67.2, z: -21.2, s: 0.96, r: 0.4 },
      { x: 67.2, z: +21.2, s: 0.98, r: 2.1 },
      { x: 68.8, z: -14.2, s: 0.92, r: 1.2 },
      { x: 68.8, z: +14.2, s: 0.94, r: 3.5 },
      // Nile riverbank grove — South side (z < -6.5, x in [71.5, 76.8])
      { x: 74.2, z: -7.0, s: 1.05, r: 0.8 },
      { x: 75.6, z: -14.5, s: 1.12, r: 2.4 },
      { x: 73.2, z: -20.5, s: 0.95, r: 4.1 },
      { x: 75.8, z: -26.5, s: 1.08, r: 1.7 },
      { x: 75.4, z: -34.0, s: 0.92, r: 5.0 },
      { x: 76.0, z: -42.0, s: 1.15, r: 0.3 },
      { x: 75.2, z: -51.5, s: 1.00, r: 3.1 },
      { x: 73.8, z: -59.0, s: 0.88, r: 2.0 },
      { x: 69.5, z: -25.5, s: 0.86, r: 4.7 },
      { x: 68.5, z: -38.5, s: 0.94, r: 1.1 },
      // Nile riverbank grove — North side (z > +6.5, x in [71.5, 76.8])
      { x: 74.2, z: +7.0, s: 1.04, r: 3.8 },
      { x: 75.6, z: +14.5, s: 1.10, r: 5.4 },
      { x: 73.8, z: +19.5, s: 0.90, r: 1.9 },
      { x: 75.5, z: +26.8, s: 1.08, r: 0.5 },
      { x: 75.8, z: +34.5, s: 0.96, r: 2.8 },
      { x: 76.2, z: +42.5, s: 1.14, r: 4.3 },
      { x: 75.0, z: +52.0, s: 1.02, r: 1.4 },
      { x: 73.6, z: +60.0, s: 0.88, r: 3.6 },
      { x: 69.5, z: +26.5, s: 0.87, r: 5.9 },
      { x: 68.5, z: +40.5, s: 0.95, r: 2.2 },
    ];
  }

  // ===========================================================================
  // PUBLIC MODULE ENTRYPOINT: window.EgyptModules.buildSphinxAxis(root, ctx)
  // ===========================================================================

  window.EgyptModules.buildSphinxAxis = function (root, ctx) {
    var THREE = (ctx && ctx.THREE) || window.THREE;
    if (!THREE || !root) {
      console.warn("[mod_eje_esfinge] THREE o root no disponibles.");
      return null;
    }

    var group = new THREE.Group();
    group.name = "Egypt_Sphinx_Axis_And_Nile";
    root.add(group);

    var basePath = resolveBasePath(ctx);
    var loader = resolveLoader(THREE, ctx);
    var maxAniso =
      (ctx && ctx.renderer && ctx.renderer.capabilities && ctx.renderer.capabilities.getMaxAnisotropy)
        ? ctx.renderer.capabilities.getMaxAnisotropy()
        : 4;

    // 1. Portal Monolitico (Trilito) frente a la Esfinge en (50, 0, 22)
    var trilithon = buildMonolithicTrilithon(THREE, ctx);
    group.add(trilithon);

    // 2. Estanques Turquesa Rectangulares con Reflejo en (62, 0, ±17.5)
    var poolsData = buildTurquoisePools(THREE, ctx);
    group.add(poolsData.group);

    // 3. Ribera del Nilo, Muelles y Felucas navegando
    var nileData = buildNileAndDocks(THREE, ctx);
    group.add(nileData.group);

    // 4. Juncos/Papiros y Cultivos estrictamente en x in [66, 78]
    var floraGroup = buildReedsAndCrops(THREE, ctx);
    group.add(floraGroup);

    // Containers for GLB LOD assets
    var sphinxHolder = new THREE.Group();
    sphinxHolder.name = "Gran_Esfinge_Holder";
    sphinxHolder.position.set(36.0, resolveGroundY(ctx, 36.0, 22.0), 22.0);
    group.add(sphinxHolder);

    var obelisksHolder = new THREE.Group();
    obelisksHolder.name = "Obeliscos_Guiza_Holder";
    group.add(obelisksHolder);

    var palmsHolder = new THREE.Group();
    palmsHolder.name = "Palmeras_Nilo_Holder";
    group.add(palmsHolder);

    var obeliskCoords = [
      { x: 66.0, z: -10.5, name: "Obelisco_Sur" },
      { x: 66.0, z: +10.5, name: "Obelisco_Norte" },
    ];
    var palmPlacements = getPalmPlacements();

    // Load GLB assets with THREE.GLTFLoader + THREE.LOD
    var loadPromises = [];

    if (loader) {
      // A. Gran Esfinge Pintada (LOD0 + LOD1)
      var pSphinx = Promise.all([
        loadGLB(loader, basePath + "esfinge_perfecta_lod0.glb"),
        loadGLB(loader, basePath + "esfinge_perfecta_lod1.glb").catch(function () { return null; }),
      ])
        .then(function (res) {
          var s0 = configureLoadedScene(res[0], maxAniso);
          var s1 = res[1] ? configureLoadedScene(res[1], maxAniso) : null;
          var lod = buildLODNode(THREE, s0, s1, 65, "Gran_Esfinge_LOD");
          sphinxHolder.add(lod);
        })
        .catch(function (err) {
          console.warn("[mod_eje_esfinge] Error cargando esfinge_perfecta GLB:", err);
        });
      loadPromises.push(pSphinx);

      // B. 2 Obeliscos Monumentales (h = 20 m, LOD0 + LOD1) en (66, 0, ±10.5)
      var pObelisk = Promise.all([
        loadGLB(loader, basePath + "obelisco_guiza_lod0.glb"),
        loadGLB(loader, basePath + "obelisco_guiza_lod1.glb").catch(function () { return null; }),
      ])
        .then(function (res) {
          var o0 = configureLoadedScene(res[0], maxAniso);
          var o1 = res[1] ? configureLoadedScene(res[1], maxAniso) : null;
          for (var i = 0; i < obeliskCoords.length; i++) {
            var oc = obeliskCoords[i];
            var lod = buildLODNode(
              THREE,
              i === 0 ? o0 : o0.clone(true),
              o1 ? (i === 0 ? o1 : o1.clone(true)) : null,
              75,
              oc.name + "_LOD"
            );
            lod.position.set(oc.x, resolveGroundY(ctx, oc.x, oc.z), oc.z);
            obelisksHolder.add(lod);
          }
        })
        .catch(function (err) {
          console.warn("[mod_eje_esfinge] Error cargando obelisco_guiza GLB, usando fallback:", err);
          for (var i = 0; i < obeliskCoords.length; i++) {
            var oc = obeliskCoords[i];
            var fb = buildFallbackObelisk(THREE);
            fb.position.set(oc.x, resolveGroundY(ctx, oc.x, oc.z), oc.z);
            obelisksHolder.add(fb);
          }
        });
      loadPromises.push(pObelisk);

      // C. 24 Palmeras del Nilo (LOD0 + LOD1) EXCLUSIVAMENTE en x in [66, 78], apoyadas en el suelo
      var pPalm = Promise.all([
        loadGLB(loader, basePath + "palmera_nilo_lod0.glb"),
        loadGLB(loader, basePath + "palmera_nilo_lod1.glb").catch(function () { return null; }),
      ])
        .then(function (res) {
          var p0 = configureLoadedScene(res[0], maxAniso);
          var p1 = res[1] ? configureLoadedScene(res[1], maxAniso) : null;
          for (var i = 0; i < palmPlacements.length; i++) {
            var pp = palmPlacements[i];
            var gy = resolveGroundY(ctx, pp.x, pp.z);
            // Match gentle bank slope near x > 75.5 so trunk base is always seated in soil
            if (pp.x > 75.5) gy -= ((pp.x - 75.5) / 6.5) * 0.25;
            var lod = buildLODNode(
              THREE,
              i === 0 ? p0 : p0.clone(true),
              p1 ? (i === 0 ? p1 : p1.clone(true)) : null,
              65,
              "Palmera_Nilo_" + i + "_LOD"
            );
            lod.position.set(pp.x, gy, pp.z);
            lod.rotation.y = pp.r;
            lod.scale.setScalar(pp.s);
            palmsHolder.add(lod);
          }
        })
        .catch(function (err) {
          console.warn("[mod_eje_esfinge] Error cargando palmera_nilo GLB, usando fallback:", err);
          for (var i = 0; i < palmPlacements.length; i++) {
            var pp = palmPlacements[i];
            var gy = resolveGroundY(ctx, pp.x, pp.z);
            var fb = buildFallbackPalm(THREE);
            fb.position.set(pp.x, gy, pp.z);
            fb.rotation.y = pp.r;
            fb.scale.setScalar(pp.s);
            palmsHolder.add(fb);
          }
        });
      loadPromises.push(pPalm);
    } else {
      // No GLTFLoader available -> clean procedural fallbacks
      for (var oi = 0; oi < obeliskCoords.length; oi++) {
        var oc2 = obeliskCoords[oi];
        var fbO = buildFallbackObelisk(THREE);
        fbO.position.set(oc2.x, resolveGroundY(ctx, oc2.x, oc2.z), oc2.z);
        obelisksHolder.add(fbO);
      }
      for (var pi = 0; pi < palmPlacements.length; pi++) {
        var pp2 = palmPlacements[pi];
        var fbP = buildFallbackPalm(THREE);
        fbP.position.set(pp2.x, resolveGroundY(ctx, pp2.x, pp2.z), pp2.z);
        fbP.rotation.y = pp2.r;
        fbP.scale.setScalar(pp2.s);
        palmsHolder.add(fbP);
      }
    }

    // Continuous smooth animation updater: Nile current, pool shimmer, felucca sailing & wave bobbing
    var updateFn = function (dt, elapsed) {
      var step = Number.isFinite(dt) && dt > 0 && dt < 0.25 ? dt : 0.016;
      var t = Number.isFinite(elapsed) ? elapsed : performance.now() * 0.001;

      if (nileData.nileTex) {
        nileData.nileTex.offset.y = (nileData.nileTex.offset.y + step * 0.06) % 1.0;
        nileData.nileTex.offset.x = Math.sin(t * 0.35) * 0.02;
      }
      if (poolsData.waterTex) {
        poolsData.waterTex.offset.x = Math.sin(t * 0.45) * 0.03;
        poolsData.waterTex.offset.y = Math.cos(t * 0.38) * 0.03;
      }

      var feluccas = nileData.feluccas;
      for (var i = 0; i < feluccas.length; i++) {
        var f = feluccas[i];
        f.z += f.dir * f.speed * step;
        if (f.z > 84.0) f.z = -84.0;
        if (f.z < -84.0) f.z = 84.0;
        f.mesh.position.z = f.z;
        f.mesh.position.x = f.baseX + Math.sin(t * 0.35 + f.phase) * 0.65;
        f.mesh.position.y = -0.36 + Math.sin(t * 1.45 + f.phase) * 0.055;
        f.mesh.rotation.z = Math.sin(t * 1.2 + f.phase) * 0.045;
        f.mesh.rotation.x = Math.cos(t * 0.9 + f.phase) * 0.025;
      }
    };

    group.userData.update = updateFn;
    group.userData.bounds = ZONE_BOUNDS;
    group.userData.ready = Promise.all(loadPromises);

    root.userData = root.userData || {};
    root.userData.egyptUpdaters = root.userData.egyptUpdaters || [];
    root.userData.egyptUpdaters.push(updateFn);
    if (ctx && typeof ctx.registerUpdater === "function") {
      ctx.registerUpdater(updateFn);
    }

    return group;
  };
})();
