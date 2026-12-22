/**
 * Modulo Antiguo Egipto — Piramides de Guiza, Templo Mortuorio, Calzada Ceremonial y Barrios Sagrados
 * Agente: agente-piramides
 * Zona Maestro: Oeste x in [-130, 18], Este=+X (hacia Nilo), Oeste=-X (hacia Piramides), suelo y=0
 * Pasillo central de camara z in [-4.25, 4.25] completamente abierto al cielo y transitable en rampa.
 */
(function () {
  "use strict";

  window.EgyptModules = window.EgyptModules || {};

  // ---------------------------------------------------------------------------
  // Helpers deterministicos y utilidades PBR
  // ---------------------------------------------------------------------------
  function seededRandom(seed) {
    var s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function safeHeight(getHeightAt, x, z, baseY) {
    if (typeof getHeightAt === "function") {
      var h = getHeightAt(x, z);
      if (Number.isFinite(h)) return h;
    }
    return baseY || 0;
  }

  /**
   * Altura exacta de la calzada ceremonial elevada en rampa (x in [-2, 18], z in [-4.25, 4.25]).
   * Sube suavemente desde y=0.25 en x=18 (Este) hasta y=2.20 en x=-2 (Templo Mortuorio).
   */
  function getCausewayHeightAt(x, z, baseY) {
    var y0 = baseY || 0;
    if (x >= -2.2 && x <= 18.2 && Math.abs(z) <= 4.15) {
      var t = Math.max(0, Math.min(1, (18.0 - x) / 20.0));
      return y0 + 0.25 + t * (2.20 - 0.25);
    }
    if (x >= -12.2 && x < -2.2 && Math.abs(z) <= 12.2) {
      return y0 + 2.20;
    }
    return null;
  }

  function configureShadows(obj, enableShadows) {
    obj.traverse(function (child) {
      if (child.isMesh) {
        child.castShadow = !!enableShadows;
        child.receiveShadow = !!enableShadows;
        if (child.material) {
          child.material.needsUpdate = true;
        }
      }
    });
  }

  function createStoneCanvasTexture(THREE, mode) {
    var size = 256;
    var canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    var c = canvas.getContext("2d");

    if (mode === "chevron") {
      c.fillStyle = "#a85634";
      c.fillRect(0, 0, size, size);
      var rows = 12;
      var step = size / rows;
      for (var i = -rows; i < rows * 2; i++) {
        c.fillStyle = i % 3 === 0 ? "#8e4a2d" : "#b8623b";
        c.beginPath();
        c.moveTo(0, i * step);
        c.lineTo(size * 0.5, (i + 1.8) * step);
        c.lineTo(size, i * step);
        c.lineTo(size, (i + 0.85) * step);
        c.lineTo(size * 0.5, (i + 2.65) * step);
        c.lineTo(0, (i + 0.85) * step);
        c.closePath();
        c.fill();
      }
      c.fillStyle = "#b99c72";
      c.fillRect(0, 0, size * 0.08, size);
      c.fillRect(size * 0.92, 0, size * 0.08, size);
    } else if (mode === "avenue") {
      c.fillStyle = "#9d8768";
      c.fillRect(0, 0, size, size);
      var r2 = 8;
      var c2 = 6;
      var rh = size / r2;
      var cw = size / c2;
      for (var ry = 0; ry < r2; ry++) {
        var off = (ry % 2) * cw * 0.5;
        for (var cx = -1; cx <= c2; cx++) {
          var tone = 148 + ((ry * 17 + cx * 31) % 24);
          c.fillStyle = "rgb(" + tone + "," + Math.floor(tone * 0.86) + "," + Math.floor(tone * 0.67) + ")";
          c.fillRect(cx * cw + off + 1.5, ry * rh + 1.5, cw - 3, rh - 3);
        }
      }
    } else {
      // Tura limestone fallback
      c.fillStyle = "#c7a675";
      c.fillRect(0, 0, size, size);
      var rows3 = 16;
      var cols3 = 8;
      var rh3 = size / rows3;
      var cw3 = size / cols3;
      for (var y = 0; y < rows3; y++) {
        var stagger = (y % 2) * cw3 * 0.5;
        for (var x = -1; x <= cols3; x++) {
          var v = 188 + ((y * 23 + x * 41) % 26);
          c.fillStyle = "rgb(" + v + "," + Math.floor(v * 0.84) + "," + Math.floor(v * 0.60) + ")";
          c.fillRect(x * cw3 + stagger + 1, y * rh3 + 1, cw3 - 2, rh3 - 2);
        }
      }
    }

    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // ---------------------------------------------------------------------------
  // Fallbacks procedurales ligeros mientras cargan los GLB (o sin servidor HTTP)
  // ---------------------------------------------------------------------------
  function createPyramidFallback(THREE, matStone, matGold) {
    var g = new THREE.Group();
    var body = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, 0.912, 4), matStone);
    body.rotation.y = Math.PI * 0.25;
    body.position.y = 0.456;
    g.add(body);
    var cap = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2 * 0.09, 0.09, 4), matGold);
    cap.rotation.y = Math.PI * 0.25;
    cap.position.y = 0.955;
    g.add(cap);
    return g;
  }

  function createTempleFallback(THREE, matStone, matGold) {
    var g = new THREE.Group();
    var plat = new THREE.Mesh(new THREE.BoxGeometry(12.2, 2.2, 25.0), matStone);
    plat.position.set(-6.1, 1.1, 0);
    g.add(plat);
    for (var s = -1; s <= 1; s += 2) {
      var tower = new THREE.Mesh(new THREE.BoxGeometry(4.8, 11.4, 7.6), matStone);
      tower.position.set(-9.6, 7.9, s * 6.8);
      g.add(tower);
      var wall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 5.2, 24.5), matStone);
      wall.position.set(-10.4, 2.6, s * 24.5);
      g.add(wall);
    }
    var roof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.2, 12.2), matStone);
    roof.position.set(-3.0, 9.1, 0);
    g.add(roof);
    var lintel = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 4.2), matGold);
    lintel.position.set(-0.3, 9.1, 0);
    g.add(lintel);
    return g;
  }

  function createCausewayFallback(THREE, matChevron, matStone) {
    var g = new THREE.Group();
    var len = 20.0;
    var slopeAngle = Math.atan2(2.20 - 0.25, len);
    var ramp = new THREE.Mesh(new THREE.BoxGeometry(len, 1.4, 8.5), matStone);
    ramp.position.set(8.0, 0.55, 0);
    ramp.rotation.z = -slopeAngle;
    g.add(ramp);
    var pave = new THREE.Mesh(new THREE.PlaneGeometry(len, 7.1), matChevron);
    pave.rotation.x = -Math.PI * 0.5;
    pave.rotation.y = slopeAngle;
    pave.position.set(8.0, 1.26, 0);
    g.add(pave);
    return g;
  }

  function createBuildingFallback(THREE, matStone) {
    var g = new THREE.Group();
    var m1 = new THREE.Mesh(new THREE.BoxGeometry(11.0, 5.8, 1.9), matStone);
    m1.position.set(0, 2.9, -3.85);
    g.add(m1);
    var m2 = m1.clone();
    m2.position.z = 3.85;
    g.add(m2);
    var m3 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 5.8, 5.8), matStone);
    m3.position.set(-4.55, 2.9, 0);
    g.add(m3);
    var m4 = m3.clone();
    m4.position.x = 4.55;
    g.add(m4);
    return g;
  }

  // ---------------------------------------------------------------------------
  // Funcion Principal Registrada: window.EgyptModules.buildPyramidsAndCity
  // ---------------------------------------------------------------------------
  window.EgyptModules.buildPyramidsAndCity = function (root, ctx) {
    ctx = ctx || {};
    var THREE = ctx.THREE || window.THREE;
    if (!THREE) {
      console.error("[mod_piramides_ciudad] THREE no disponible.");
      return null;
    }

    var GLTFLoaderCtor =
      ctx.GLTFLoader ||
      THREE.GLTFLoader ||
      window.GLTFLoader ||
      null;

    var assetBase = ctx.assetBase || "assets/blender/egipto/";
    if (assetBase.charAt(assetBase.length - 1) !== "/") assetBase += "/";

    var baseY = Number.isFinite(ctx.baseY) ? ctx.baseY : 0;
    var getHeightAt = ctx.getHeightAt;
    var enableShadows = ctx.enableShadows !== undefined ? ctx.enableShadows : true;

    var group = new THREE.Group();
    group.name = "Egipto_Piramides_Ciudad_Oeste";
    if (root && typeof root.add === "function") {
      root.add(group);
    }

    // Materiales compartidos para fallbacks, columnatas, obeliscos menores y ciudadanos
    var texTura = createStoneCanvasTexture(THREE, "tura");
    texTura.repeat.set(6, 6);
    var texChevron = createStoneCanvasTexture(THREE, "chevron");
    texChevron.repeat.set(1, 3);
    var texAvenue = createStoneCanvasTexture(THREE, "avenue");
    texAvenue.repeat.set(10, 10);

    var matTura = new THREE.MeshStandardMaterial({
      map: texTura,
      color: 0xe8cfa2,
      roughness: 0.74,
      metalness: 0.02
    });
    var matGold = new THREE.MeshStandardMaterial({
      color: 0xf2c23d,
      roughness: 0.18,
      metalness: 0.92
    });
    var matChevron = new THREE.MeshStandardMaterial({
      map: texChevron,
      roughness: 0.68,
      metalness: 0.02
    });
    var matAvenue = new THREE.MeshStandardMaterial({
      map: texAvenue,
      color: 0xd4be98,
      roughness: 0.82,
      metalness: 0.02
    });
    var matColumn = new THREE.MeshStandardMaterial({
      color: 0xd7ba8e,
      roughness: 0.70,
      metalness: 0.04
    });
    var matGranite = new THREE.MeshStandardMaterial({
      color: 0xb97a5b,
      roughness: 0.56,
      metalness: 0.08
    });

    // -------------------------------------------------------------------------
    // Sistema de carga GLB con cache y THREE.LOD
    // -------------------------------------------------------------------------
    var loader = GLTFLoaderCtor ? new GLTFLoaderCtor() : null;
    var glbCache = {};
    var lods = [];

    function loadGLBCached(filename, onReady) {
      if (!loader) return;
      var url = assetBase + filename;
      if (glbCache[url]) {
        if (glbCache[url].scene) {
          onReady(glbCache[url].scene);
        } else {
          glbCache[url].waiters.push(onReady);
        }
        return;
      }
      glbCache[url] = { scene: null, waiters: [onReady] };
      loader.load(
        url,
        function (gltf) {
          var scene = gltf.scene || (gltf.scenes && gltf.scenes[0]);
          if (!scene) return;
          configureShadows(scene, enableShadows);
          glbCache[url].scene = scene;
          var list = glbCache[url].waiters;
          glbCache[url].waiters = [];
          for (var i = 0; i < list.length; i++) {
            list[i](scene);
          }
        },
        undefined,
        function (err) {
          if (ctx.debug) {
            console.warn("[mod_piramides_ciudad] Fallback activo para " + url, err);
          }
        }
      );
    }

    function createLODInstance(opts) {
      var lod = new THREE.LOD();
      lod.name = opts.name || "EgyptLOD";
      lod.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
      if (opts.rotY) lod.rotation.y = opts.rotY;
      if (opts.scale) {
        lod.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
      }

      var holder0 = new THREE.Group();
      var holder1 = new THREE.Group();

      if (opts.fallback0) {
        configureShadows(opts.fallback0, enableShadows);
        holder0.add(opts.fallback0);
      }
      if (opts.fallback1) {
        configureShadows(opts.fallback1, enableShadows);
        holder1.add(opts.fallback1);
      }

      lod.addLevel(holder0, 0);
      lod.addLevel(holder1, opts.lodDist || 65);

      function tuneLoaded(sc) {
        sc.traverse(function (o) {
          if (o.isMesh && o.material) {
            var mats = Array.isArray(o.material) ? o.material : [o.material];
            for (var mi = 0; mi < mats.length; mi++) {
              var m = mats[mi];
              if (m && m.isMeshStandardMaterial && m.metalness > 0.65) {
                m.metalness = 0.52;
                m.roughness = 0.24;
                m.color.setHex(0xf8cf56);
                if (m.emissive) {
                  m.emissive.setHex(0x4a3204);
                  m.emissiveIntensity = 0.35;
                }
                m.needsUpdate = true;
              }
            }
          }
        });
        return sc;
      }

      loadGLBCached(opts.lod0File, function (srcScene) {
        holder0.clear();
        holder0.add(tuneLoaded(srcScene.clone(true)));
      });
      loadGLBCached(opts.lod1File, function (srcScene) {
        holder1.clear();
        holder1.add(tuneLoaded(srcScene.clone(true)));
      });

      group.add(lod);
      lods.push(lod);
      return lod;
    }

    // -------------------------------------------------------------------------
    // 1. LAS 3 PIRAMIDES MONUMENTALES + 2 PIRAMIDES SATELITE SIMETRICAS
    // -------------------------------------------------------------------------
    var pyramidsSpec = [
      { name: "Piramide_Keops", x: -48, z: 0, base: 72, h: 48, lodDist: 140 },
      { name: "Piramide_Kefren", x: -88, z: -56, base: 60, h: 41, lodDist: 150 },
      { name: "Piramide_Micerinos", x: -84, z: 56, base: 52, h: 35, lodDist: 150 },
      { name: "Piramide_Satelite_Norte", x: -34, z: -48, base: 22, h: 15, lodDist: 110 },
      { name: "Piramide_Satelite_Sur", x: -34, z: 48, base: 22, h: 15, lodDist: 110 }
    ];

    for (var pi = 0; pi < pyramidsSpec.length; pi++) {
      var p = pyramidsSpec[pi];
      var py = safeHeight(getHeightAt, p.x, p.z, baseY);
      createLODInstance({
        name: p.name,
        x: p.x,
        y: py,
        z: p.z,
        scale: [p.base, p.h, p.base],
        lodDist: p.lodDist,
        lod0File: "piramide_guiza_lod0.glb",
        lod1File: "piramide_guiza_lod1.glb",
        fallback0: createPyramidFallback(THREE, matTura, matGold),
        fallback1: createPyramidFallback(THREE, matTura, matGold)
      });
    }

    // -------------------------------------------------------------------------
    // 2. TEMPLO MORTUORIO ADOSADO A LA CARA ESTE DE KEOPS (x = -12..0, z = 0)
    // -------------------------------------------------------------------------
    var templeY = safeHeight(getHeightAt, -6, 0, baseY);
    createLODInstance({
      name: "Templo_Mortuorio_Keops",
      x: 0,
      y: templeY,
      z: 0,
      lodDist: 75,
      lod0File: "templo_mortuorio_lod0.glb",
      lod1File: "templo_mortuorio_lod1.glb",
      fallback0: createTempleFallback(THREE, matTura, matGold),
      fallback1: createTempleFallback(THREE, matTura, matGold)
    });

    // -------------------------------------------------------------------------
    // 3. CALZADA CEREMONIAL ELEVADA EN RAMPA (x = -2..18, z = 0, ancho 8.5m)
    // -------------------------------------------------------------------------
    var causewayY = safeHeight(getHeightAt, 8, 0, baseY);
    createLODInstance({
      name: "Calzada_Ceremonial_Rampa",
      x: 0,
      y: causewayY,
      z: 0,
      lodDist: 70,
      lod0File: "calzada_ceremonial_lod0.glb",
      lod1File: "calzada_ceremonial_lod1.glb",
      fallback0: createCausewayFallback(THREE, matChevron, matTura),
      fallback1: createCausewayFallback(THREE, matChevron, matTura)
    });

    // -------------------------------------------------------------------------
    // 4. PAVIMENTO DE AVENIDAS Y BARRIOS SAGRADOS (x in [-18, 16], z in [-44,-12] y [12,44])
    // -------------------------------------------------------------------------
    // Pavimento de losas de piedra a ambos lados de la calzada
    for (var sideP = -1; sideP <= 1; sideP += 2) {
      var plaza = new THREE.Mesh(new THREE.PlaneGeometry(36, 41), matAvenue);
      plaza.rotation.x = -Math.PI * 0.5;
      plaza.position.set(-0.5, baseY + 0.03, sideP * 25.0);
      plaza.receiveShadow = !!enableShadows;
      group.add(plaza);
    }

    // Bloques urbanos simetricos con patios interiores y azoteas almenadas
    // Respeta z in [-12, 12] libre para avenidas y calzada, y x in [-18, 16]
    var cityBlocks = [
      // Sector Norte (z in [-44, -12])
      { x: 11.5, z: -18.5, sx: 0.96, sy: 1.02, sz: 0.96, rot: 0 },
      { x: -1.5, z: -19.2, sx: 0.92, sy: 0.95, sz: 0.92, rot: Math.PI * 0.5 },
      { x: -13.2, z: -20.5, sx: 0.86, sy: 0.90, sz: 0.86, rot: Math.PI },
      { x: 11.0, z: -31.0, sx: 1.04, sy: 1.08, sz: 1.02, rot: Math.PI },
      { x: -2.0, z: -31.5, sx: 0.95, sy: 1.00, sz: 0.98, rot: 0 },
      { x: -13.8, z: -33.0, sx: 0.88, sy: 0.92, sz: 0.88, rot: -Math.PI * 0.5 },
      { x: 9.5, z: -41.5, sx: 0.90, sy: 0.94, sz: 0.86, rot: Math.PI * 0.5 },
      { x: -3.5, z: -41.5, sx: 0.92, sy: 0.96, sz: 0.88, rot: 0 },

      // Sector Sur (z in [12, 44])
      { x: 11.5, z: 18.5, sx: 0.98, sy: 1.05, sz: 0.96, rot: Math.PI },
      { x: -1.5, z: 19.2, sx: 0.92, sy: 0.96, sz: 0.92, rot: -Math.PI * 0.5 },
      { x: -13.2, z: 20.5, sx: 0.86, sy: 0.90, sz: 0.86, rot: 0 },
      { x: 11.0, z: 31.0, sx: 1.06, sy: 1.10, sz: 1.04, rot: 0 },
      { x: -2.0, z: 31.5, sx: 0.96, sy: 1.02, sz: 0.96, rot: Math.PI },
      { x: -13.8, z: 33.0, sx: 0.88, sy: 0.92, sz: 0.88, rot: Math.PI * 0.5 },
      { x: 9.5, z: 41.5, sx: 0.90, sy: 0.95, sz: 0.86, rot: -Math.PI * 0.5 },
      { x: -3.5, z: 41.5, sx: 0.92, sy: 0.96, sz: 0.88, rot: Math.PI }
    ];

    for (var bi = 0; bi < cityBlocks.length; bi++) {
      var b = cityBlocks[bi];
      var by = safeHeight(getHeightAt, b.x, b.z, baseY);
      createLODInstance({
        name: "Edificio_Patio_" + bi,
        x: b.x,
        y: by,
        z: b.z,
        rotY: b.rot,
        scale: [b.sx, b.sy, b.sz],
        lodDist: 58,
        lod0File: "edificio_patio_egipto_lod0.glb",
        lod1File: "edificio_patio_egipto_lod1.glb",
        fallback0: createBuildingFallback(THREE, matTura),
        fallback1: createBuildingFallback(THREE, matTura)
      });
    }

    // -------------------------------------------------------------------------
    // 5. COLUMNATAS LATERALES CON INSTANCEDMESH (flanqueando la calzada)
    // -------------------------------------------------------------------------
    var colPositions = [];
    var colXs = [1.0, 4.0, 7.0, 10.0, 13.0, 16.0];
    var colZs = [-7.8, -11.4, 7.8, 11.4];
    for (var ci = 0; ci < colXs.length; ci++) {
      for (var cz = 0; cz < colZs.length; cz++) {
        colPositions.push({ x: colXs[ci], z: colZs[cz] });
      }
    }

    var colCount = colPositions.length;
    var shaftGeo = new THREE.CylinderGeometry(0.38, 0.46, 5.2, 10);
    var capGeo = new THREE.CylinderGeometry(0.68, 0.40, 0.72, 10);
    var plinthGeo = new THREE.CylinderGeometry(0.62, 0.66, 0.36, 10);
    var ringGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.18, 10);

    var instShaft = new THREE.InstancedMesh(shaftGeo, matColumn, colCount);
    var instCap = new THREE.InstancedMesh(capGeo, matColumn, colCount);
    var instPlinth = new THREE.InstancedMesh(plinthGeo, matColumn, colCount);
    var instRing = new THREE.InstancedMesh(ringGeo, matGold, colCount);

    var dummy = new THREE.Object3D();
    for (var k = 0; k < colCount; k++) {
      var cp = colPositions[k];
      var cy = safeHeight(getHeightAt, cp.x, cp.z, baseY);

      dummy.position.set(cp.x, cy + 0.18, cp.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      instPlinth.setMatrixAt(k, dummy.matrix);

      dummy.position.set(cp.x, cy + 0.36 + 2.6, cp.z);
      dummy.updateMatrix();
      instShaft.setMatrixAt(k, dummy.matrix);

      dummy.position.set(cp.x, cy + 5.65, cp.z);
      dummy.updateMatrix();
      instRing.setMatrixAt(k, dummy.matrix);

      dummy.position.set(cp.x, cy + 6.10, cp.z);
      dummy.updateMatrix();
      instCap.setMatrixAt(k, dummy.matrix);
    }

    [instPlinth, instShaft, instRing, instCap].forEach(function (im) {
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = !!enableShadows;
      im.receiveShadow = !!enableShadows;
      group.add(im);
    });

    // Arquitrabes continuos sobre las columnatas exteriores (z = +-11.4)
    for (var sA = -1; sA <= 1; sA += 2) {
      var beam = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.75, 1.15), matTura);
      beam.position.set(8.5, baseY + 6.82, sA * 11.4);
      beam.castShadow = !!enableShadows;
      beam.receiveShadow = !!enableShadows;
      group.add(beam);
    }

    // -------------------------------------------------------------------------
    // 6. OBELISCOS MENORES CON PUNTA DORADA (InstancedMesh)
    // -------------------------------------------------------------------------
    var obeliskCoords = [
      { x: 15.8, z: -5.8, h: 7.4 },
      { x: 15.8, z: 5.8, h: 7.4 },
      { x: 6.2, z: -13.2, h: 6.8 },
      { x: 6.2, z: 13.2, h: 6.8 },
      { x: -1.6, z: -13.4, h: 7.8 },
      { x: -1.6, z: 13.4, h: 7.8 },
      { x: 13.8, z: -25.0, h: 6.4 },
      { x: 13.8, z: 25.0, h: 6.4 }
    ];

    var obCount = obeliskCoords.length;
    var obBaseGeo = new THREE.BoxGeometry(1.15, 0.8, 1.15);
    var obShaftGeo = new THREE.CylinderGeometry(0.24, 0.44, 1.0, 4);
    var obTipGeo = new THREE.ConeGeometry(0.24, 0.65, 4);

    var instObBase = new THREE.InstancedMesh(obBaseGeo, matTura, obCount);
    var instObShaft = new THREE.InstancedMesh(obShaftGeo, matGranite, obCount);
    var instObTip = new THREE.InstancedMesh(obTipGeo, matGold, obCount);

    for (var oi = 0; oi < obCount; oi++) {
      var ob = obeliskCoords[oi];
      var oy = safeHeight(getHeightAt, ob.x, ob.z, baseY);
      var shaftH = ob.h - 1.45;

      dummy.position.set(ob.x, oy + 0.4, ob.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      instObBase.setMatrixAt(oi, dummy.matrix);

      dummy.position.set(ob.x, oy + 0.8 + shaftH * 0.5, ob.z);
      dummy.rotation.set(0, Math.PI * 0.25, 0);
      dummy.scale.set(1, shaftH, 1);
      dummy.updateMatrix();
      instObShaft.setMatrixAt(oi, dummy.matrix);

      dummy.position.set(ob.x, oy + 0.8 + shaftH + 0.325, ob.z);
      dummy.rotation.set(0, Math.PI * 0.25, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      instObTip.setMatrixAt(oi, dummy.matrix);
    }

    [instObBase, instObShaft, instObTip].forEach(function (im) {
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = !!enableShadows;
      im.receiveShadow = !!enableShadows;
      group.add(im);
    });

    // -------------------------------------------------------------------------
    // 7. FIGURAS HUMANAS EN LAS CALLES Y AVENIDAS (InstancedMesh animado)
    // -------------------------------------------------------------------------
    var rand = seededRandom(202604);
    var citizens = [];
    // 84 ciudadanos en las avenidas laterales + 12 sacerdotes subiendo la calzada
    for (var ci2 = 0; ci2 < 84; ci2++) {
      var sideC = ci2 % 2 === 0 ? -1 : 1;
      var lane = ci2 % 3;
      var cx, cz;
      if (lane === 0) {
        // Avenida principal junto a la calzada (z in [5.4, 10.6])
        cx = -2.0 + rand() * 18.5;
        cz = sideC * (5.6 + rand() * 4.8);
      } else if (lane === 1) {
        // Calle transversal entre bloques (z in [24.2, 26.8])
        cx = -15.0 + rand() * 30.0;
        cz = sideC * (24.5 + rand() * 2.4);
      } else {
        // Paseo entre bloques y columnatas (x in [3.5, 6.2])
        cx = 3.6 + rand() * 2.6;
        cz = sideC * (13.0 + rand() * 26.0);
      }
      citizens.push({
        x: cx,
        z: cz,
        axis: lane === 2 ? "z" : "x",
        dir: rand() > 0.5 ? 1 : -1,
        speed: 0.35 + rand() * 0.45,
        span: 1.8 + rand() * 3.0,
        phase: rand() * Math.PI * 2,
        scale: 0.90 + rand() * 0.22,
        onCauseway: false
      });
    }
    for (var pr = 0; pr < 12; pr++) {
      citizens.push({
        x: 0.5 + rand() * 16.0,
        z: (rand() > 0.5 ? 1 : -1) * (1.2 + rand() * 1.8),
        axis: "x",
        dir: -1,
        speed: 0.32 + rand() * 0.25,
        span: 2.0 + rand() * 2.5,
        phase: rand() * Math.PI * 2,
        scale: 0.98 + rand() * 0.14,
        onCauseway: true
      });
    }

    var citizenCount = citizens.length;
    var matTunic = new THREE.MeshStandardMaterial({ color: 0xf1e8d6, roughness: 0.85, metalness: 0.0 });
    var matSkin = new THREE.MeshStandardMaterial({ color: 0xb67248, roughness: 0.72, metalness: 0.0 });
    var matHair = new THREE.MeshStandardMaterial({ color: 0x1b1714, roughness: 0.88, metalness: 0.0 });

    var tunicGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.05, 7);
    var torsoGeo = new THREE.CylinderGeometry(0.18, 0.15, 0.42, 7);
    var headGeo = new THREE.SphereGeometry(0.135, 8, 6);

    var instTunic = new THREE.InstancedMesh(tunicGeo, matTunic, citizenCount);
    var instTorso = new THREE.InstancedMesh(torsoGeo, matSkin, citizenCount);
    var instHead = new THREE.InstancedMesh(headGeo, matHair, citizenCount);

    function updateCitizens(time) {
      var t = time || 0;
      for (var i = 0; i < citizenCount; i++) {
        var c = citizens[i];
        var walk = Math.sin(t * c.speed + c.phase) * c.span;
        var px = c.axis === "x" ? c.x + walk : c.x;
        var pz = c.axis === "z" ? c.z + walk : c.z;
        var py = c.onCauseway
          ? (getCausewayHeightAt(px, pz, baseY) || safeHeight(getHeightAt, px, pz, baseY))
          : safeHeight(getHeightAt, px, pz, baseY);
        var bob = Math.abs(Math.sin(t * c.speed * 4.5 + c.phase)) * 0.05;
        var s = c.scale;

        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(s, s, s);

        dummy.position.set(px, py + 0.525 * s + bob, pz);
        dummy.updateMatrix();
        instTunic.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, py + 1.22 * s + bob, pz);
        dummy.updateMatrix();
        instTorso.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, py + 1.54 * s + bob, pz);
        dummy.updateMatrix();
        instHead.setMatrixAt(i, dummy.matrix);
      }
      instTunic.instanceMatrix.needsUpdate = true;
      instTorso.instanceMatrix.needsUpdate = true;
      instHead.instanceMatrix.needsUpdate = true;
    }

    updateCitizens(0);
    [instTunic, instTorso, instHead].forEach(function (im) {
      im.castShadow = !!enableShadows;
      im.receiveShadow = !!enableShadows;
      group.add(im);
    });

    // -------------------------------------------------------------------------
    // Update loop para LODs y ciudadanos caminando
    // -------------------------------------------------------------------------
    function update(time, camera) {
      updateCitizens(time);
      if (camera) {
        for (var i = 0; i < lods.length; i++) {
          lods[i].update(camera);
        }
      }
    }

    group.userData.update = update;
    if (root && root.userData) {
      root.userData.egyptUpdaters = root.userData.egyptUpdaters || [];
      root.userData.egyptUpdaters.push(update);
      root.userData.getCausewayHeightAt = function (x, z) {
        return getCausewayHeightAt(x, z, baseY);
      };
    }

    return {
      group: group,
      lods: lods,
      bounds: { minX: -130, maxX: 18, minZ: -88, maxZ: 84 },
      getCausewayHeightAt: function (x, z) {
        return getCausewayHeightAt(x, z, baseY);
      },
      update: update
    };
  };
})();
