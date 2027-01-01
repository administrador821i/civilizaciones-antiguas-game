/**
 * Modulo Integrador: Kepler-442 b (`kepler-442-b`) — Bioma Templado-Fresco (Hemisferio Completo 360°, r = 0..295 m)
 *
 * Puebla TODO el planeta con los 15 activos Blender 5.3 GLB+LOD:
 *   - 3 Ciudades-Jardin (Capital + Enclave NO + Enclave SE) con torres de jardines verticales, cupulas invernadero,
 *     pabellones de madera, invernaderos agricolas y puentes peatonales
 *   - Rio del valle extendido (560 m) + 3 lagos alpinos con capas de niebla baja suave
 *   - Bosque mixto 360° hasta el horizonte: 180 arboles (roble/abedul/pino) + 120 helechos + 14 arcos musgosos + 5 cascadas
 *   - 6 lobos (Walk), 6 zorros rojos (Walk), 8 buhos en vuelo (Flap) y 3 naves exploradoras
 */
(function () {
  "use strict";

  window.PlanetCivilizations = window.PlanetCivilizations || {};

  var ASSET_BASE = "assets/blender/kepler_442b/";

  function seededRand(seed) {
    var s = Math.sin(seed * 19.31 + 41.77) * 43758.5453;
    return s - Math.floor(s);
  }

  function safeHeight(getHeightAt, x, z) {
    if (typeof getHeightAt !== "function") return 0;
    var h = getHeightAt(x, z);
    return Number.isFinite(h) ? h : 0;
  }

  function sampleMinY(getHeightAt, x, z, r) {
    var minY = safeHeight(getHeightAt, x, z);
    if (!r || r <= 0) return minY;
    var dirs = [[1,0],[-1,0],[0,1],[0,-1],[0.707,0.707],[-0.707,0.707],[0.707,-0.707],[-0.707,-0.707]];
    for (var i = 0; i < dirs.length; i++) {
      var hy = safeHeight(getHeightAt, x + dirs[i][0] * r, z + dirs[i][1] * r);
      if (hy < minY) minY = hy;
    }
    return minY;
  }

  function resolveLoader(THREE) {
    if (THREE && typeof THREE.GLTFLoader === "function") return new THREE.GLTFLoader();
    if (typeof window.GLTFLoader === "function") return new window.GLTFLoader();
    return null;
  }

  function prepScene(scene, isFar) {
    scene.traverse(function (node) {
      if (!node.isMesh) return;
      node.castShadow = !isFar;
      node.receiveShadow = true;
      node.frustumCulled = true;
    });
    return scene;
  }

  function loadGLTF(loader, url) {
    return new Promise(function (resolve) {
      loader.load(
        url,
        function (gltf) {
          resolve({ scene: gltf.scene || null, animations: gltf.animations || [] });
        },
        undefined,
        function () { resolve({ scene: null, animations: [] }); }
      );
    });
  }

  function loadLODAsset(loader, name, switchDist) {
    return Promise.all([
      loadGLTF(loader, ASSET_BASE + name + "_lod0.glb"),
      loadGLTF(loader, ASSET_BASE + name + "_lod1.glb")
    ]).then(function (pair) {
      return {
        s0: pair[0].scene,
        s1: pair[1].scene,
        animations: pair[0].animations.length ? pair[0].animations : pair[1].animations,
        switchDist: switchDist
      };
    });
  }

  function spawnLOD(THREE, asset, x, y, z, rotY, scale, label) {
    if (!asset || (!asset.s0 && !asset.s1)) return null;
    var isFar = Math.hypot(x, z) > 105;
    var lod = new THREE.LOD();
    lod.name = label;
    lod.autoUpdate = true;
    var c0 = (asset.s0 || asset.s1).clone(true);
    prepScene(c0, isFar);
    lod.addLevel(c0, 0);
    if (asset.s1) {
      var c1 = asset.s1.clone(true);
      prepScene(c1, true);
      lod.addLevel(c1, asset.switchDist);
    }
    lod.position.set(x, y, z);
    lod.rotation.y = rotY || 0;
    if (scale && scale !== 1) lod.scale.setScalar(scale);
    return lod;
  }

  function cloneSkinned(THREE, srcScene) {
    if (THREE.SkeletonUtils && typeof THREE.SkeletonUtils.clone === "function") return THREE.SkeletonUtils.clone(srcScene);
    if (window.SkeletonUtils && typeof window.SkeletonUtils.clone === "function") return window.SkeletonUtils.clone(srcScene);
    return srcScene.clone(true);
  }

  window.PlanetCivilizations["kepler-442-b"] = function (root, THREE, planet, getHeightAt) {
    THREE = THREE || window.THREE;
    if (!THREE || !root) return;

    var kitGroup = new THREE.Group();
    kitGroup.name = "Kepler442b_FullPlanet_Kit";
    root.add(kitGroup);

    var loader = resolveLoader(THREE);
    var mixers = [];
    var roamingAnimals = [];
    var flyingOwls = [];
    var mistLayers = [];
    var patrolShips = [];

    var hubs = [
      { x: 0,    z: 0,    lakeZ: 18,  rClear: 48 },
      { x: -142, z: -110, lakeZ: -92, rClear: 44 },
      { x: 145,  z: 108,  lakeZ: 124, rClear: 44 }
    ];
    function nearHub(x, z, pad) {
      for (var i = 0; i < hubs.length; i++) {
        if (Math.hypot(x - hubs[i].x, z - hubs[i].z) < hubs[i].rClear + (pad || 0)) return true;
      }
      return false;
    }

    // Agua con ondas animadas y niebla radial suave en los 3 lagos + arroyo central extendido (560 m)
    var wCanvas = document.createElement("canvas");
    wCanvas.width = wCanvas.height = 256;
    var wc = wCanvas.getContext("2d");
    var wGrad = wc.createLinearGradient(0, 0, 256, 256);
    wGrad.addColorStop(0, "#114e6b");
    wGrad.addColorStop(0.5, "#1e82a3");
    wGrad.addColorStop(1, "#0f4663");
    wc.fillStyle = wGrad;
    wc.fillRect(0, 0, 256, 256);
    wc.lineWidth = 2.2;
    for (var wi = 0; wi < 30; wi++) {
      var wy = (wi / 30) * 256;
      wc.strokeStyle = "rgba(180, 238, 255, 0.28)";
      wc.beginPath();
      for (var wx = 0; wx <= 256; wx += 16) {
        var wdy = Math.sin((wx / 256) * Math.PI * 4 + wi * 0.9) * 3.2;
        if (wx === 0) wc.moveTo(wx, wy + wdy);
        else wc.lineTo(wx, wy + wdy);
      }
      wc.stroke();
    }
    var waterTex = new THREE.CanvasTexture(wCanvas);
    waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping;
    waterTex.repeat.set(2, 18);
    if (THREE.SRGBColorSpace) waterTex.colorSpace = THREE.SRGBColorSpace;

    var waterMat = new THREE.MeshStandardMaterial({
      color: 0x3d7c86, // agua más apagada: el azul puro se veía plano desde 25 km
      map: waterTex,
      roughness: 0.36,
      metalness: 0.04,
      envMapIntensity: 0.20,
      transparent: true,
      opacity: 0.92
    });

    var lakeTex = waterTex.clone();
    lakeTex.needsUpdate = true;
    lakeTex.repeat.set(1, 1); // una sola vuelta de la textura por estanque: sin cuadrícula repetida
    var lakeWaterMat = waterMat.clone();
    lakeWaterMat.map = lakeTex;

    var mCanvas = document.createElement("canvas");
    mCanvas.width = mCanvas.height = 128;
    var mc = mCanvas.getContext("2d");
    var mGrad = mc.createRadialGradient(64, 64, 4, 64, 64, 62);
    mGrad.addColorStop(0.0, "rgba(226, 241, 248, 0.42)");
    mGrad.addColorStop(0.55, "rgba(218, 236, 246, 0.14)");
    mGrad.addColorStop(1.0, "rgba(210, 232, 245, 0.0)");
    mc.fillStyle = mGrad;
    mc.fillRect(0, 0, 128, 128);
    var mistTex = new THREE.CanvasTexture(mCanvas);
    if (THREE.SRGBColorSpace) mistTex.colorSpace = THREE.SRGBColorSpace;

    var mistMat = new THREE.MeshBasicMaterial({
      map: mistTex,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    var centralLakeY = sampleMinY(getHeightAt, 0, 18, 16) + 0.08;
    // Arroyo solo donde el terreno queda por debajo del agua: tramos de 14 m, sin flotar sobre las laderas
    for (var sz = -280; sz < 280; sz += 14) {
      if (sz + 7 < -84 || sz + 7 > -4) continue;
      var gTramo = sampleMinY(getHeightAt, 0, sz + 7, 9);
      if (gTramo > centralLakeY + 0.3) continue;
      var tramo = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 14.2), waterMat);
      tramo.rotation.x = -Math.PI * 0.5;
      tramo.position.set(0, centralLakeY - 0.02, sz + 7);
      tramo.receiveShadow = true;
      kitGroup.add(tramo);
    }

    var lagos = hubs.map(function (hb, hi) { return { x: hb.x, z: hb.lakeZ, r: hi === 0 ? 22 : 19, ly: centralLakeY }; });
    var kitListo = false, kitFallo = false; // contrato del mundo para el vuelo (js/vuelo_continuo.js)
    // Suelo seco: sobre el terreno, fuera de cualquier estanque y del canal
    function sueloSeco(x, z) {
      if (sampleMinY(getHeightAt, x, z, 4) < centralLakeY + 0.3) return false;
      if (Math.abs(x) < 9 && z > -90 && z < 45) return false;
      return lagos.every(function (lg) { return Math.hypot(x - lg.x, z - lg.z) > lg.r + 3; });
    }
    function buscarSuelo(x0, z0) {
      for (var rr = 0; rr <= 120; rr += 3) {
        var n = Math.max(8, Math.round(2 * Math.PI * rr / 3));
        for (var k = 0; k < n; k++) {
          var an = (k / n) * Math.PI * 2;
          var cx = x0 + Math.cos(an) * rr, cz = z0 + Math.sin(an) * rr;
          if (sueloSeco(cx, cz)) return { x: cx, z: cz };
        }
      }
      return null;
    }

    hubs.forEach(function (hb, hi) {
      var ly = sampleMinY(getHeightAt, hb.x, hb.lakeZ, 16) + 0.08;
      lagos[hi].ly = ly;
      var lake = new THREE.Mesh(new THREE.CircleGeometry(hi === 0 ? 25 : 22, 36), lakeWaterMat);
      lake.rotation.x = -Math.PI * 0.5;
      lake.position.set(hb.x, ly, hb.lakeZ);
      lake.receiveShadow = true;
      kitGroup.add(lake);

      for (var m = 0; m < 4; m++) {
        var mp = new THREE.Mesh(new THREE.PlaneGeometry(24 + m * 6, 24 + m * 6), mistMat);
        mp.rotation.x = -Math.PI * 0.5;
        mp.position.set(hb.x + (m - 1.5) * 6.0, ly + 0.65 + m * 0.45, hb.lakeZ + Math.sin(m * 1.4) * 5.0);
        kitGroup.add(mp);
        mistLayers.push({ mesh: mp, baseX: mp.position.x, phase: m * 1.3 + hi });
      }
    });

    if (loader) {
      var defs = [
        ["cupula_invernadero", 105],
        ["torre_jardin_vertical", 120],
        ["puente_peatonal", 105],
        ["pabellon_madera", 90],
        ["invernadero_agricola", 95],
        ["roca_templada_arco", 95],
        ["nave_templado_fresco", 130],
        ["roble_frondoso", 80],
        ["abedul_claro", 75],
        ["pino_maduro", 82],
        ["helecho_bosque", 48],
        ["cascada_arroyo", 95],
        ["lobo_bosque", 60],
        ["zorro_rojo", 55],
        ["buho_vuelo", 72]
      ];

      Promise.all(defs.map(function (d) { return loadLODAsset(loader, d[0], d[1]); })).then(function (loaded) {
        var A = {};
        for (var i = 0; i < defs.length; i++) A[defs[i][0]] = loaded[i];

        // 1) 3 Ciudades-Jardín distribuidas en todo el hemisferio
        hubs.forEach(function (hb, hi) {
          var domeOffs = hi === 0 ? [[-26,-16],[26,-14],[-34,18]] : [[-24,-12],[24,-10]];
          domeOffs.forEach(function (dm, di) {
            var dx = hb.x + dm[0], dz = hb.z + dm[1];
            var n = spawnLOD(THREE, A.cupula_invernadero, dx, sampleMinY(getHeightAt, dx, dz, 9) - 0.15, dz, di * 0.6 + hi, hi === 0 ? 0.96 : 0.88, "Cupula_" + hi + "_" + di);
            if (n) kitGroup.add(n);
          });

          var towerOffs = hi === 0 ? [[-18,-36],[22,-34],[38,6]] : [[-18,-30],[20,-28]];
          towerOffs.forEach(function (tw, ti) {
            var tx = hb.x + tw[0], tz = hb.z + tw[1];
            var nt = spawnLOD(THREE, A.torre_jardin_vertical, tx, sampleMinY(getHeightAt, tx, tz, 7) - 0.2, tz, ti * 0.7 - hi * 0.4, hi === 0 ? 1.0 : 0.92, "Torre_" + hi + "_" + ti);
            if (nt) kitGroup.add(nt);
          });

          var pp = buscarSuelo(hb.x - 22, hb.z + 10);
          var pv = pp && spawnLOD(THREE, A.pabellon_madera, pp.x, sampleMinY(getHeightAt, pp.x, pp.z, 6) - 0.12, pp.z, 0.4 + hi, 1.0, "Pabellon_" + hi);
          if (pv) kitGroup.add(pv);
          var gh = spawnLOD(THREE, A.invernadero_agricola, hb.x + 34, sampleMinY(getHeightAt, hb.x + 34, hb.z - 22, 8) - 0.15, hb.z - 22, 0.15 + hi, 1.0, "Invernadero_" + hi);
          if (gh) kitGroup.add(gh);
        });

        // Puentes peatonales sobre el río extendido
        // Solo donde el puente cruza agua de verdad: el arroyo tiene terreno bajo el nivel del agua
        var pBz = [-42, -36, -48, -30].find(function (bz) { return sampleMinY(getHeightAt, 0, bz, 4) <= centralLakeY + 0.3; });
        if (pBz !== undefined) {
          var br = spawnLOD(THREE, A.puente_peatonal, 0, centralLakeY + 0.15, pBz, 0, 1.0, "Puente_0");
          if (br) kitGroup.add(br);
        }

        // 14 Arcos de roca musgosa y 5 cascadas repartidos por las colinas y el valle
        for (var ai = 0; ai < 14; ai++) {
          var aa = (ai / 14) * Math.PI * 2 + 0.2;
          var ad = 56 + seededRand(ai * 7.3) * 210;
          var ax = Math.cos(aa) * ad, az = Math.sin(aa) * ad;
          if (Math.abs(ax) < 12) continue;
          var ar = spawnLOD(THREE, A.roca_templada_arco, ax, sampleMinY(getHeightAt, ax, az, 4) - 0.15, az, aa, 1.05 + seededRand(ai * 2.1) * 0.6, "Arco_" + ai);
          if (ar) kitGroup.add(ar);
        }
        [[0, 42, Math.PI], [-128, -78, 0.6], [134, 92, -0.5], [0, -145, 0], [0, 152, Math.PI]].forEach(function (wf, wi) {
          var nw = spawnLOD(THREE, A.cascada_arroyo, wf[0], sampleMinY(getHeightAt, wf[0], wf[1], 3) - 0.12, wf[1], wf[2], 1.32, "Cascada_" + wi);
          if (nw) kitGroup.add(nw);
        });

        // 2) Bosque mixto denso 360° (r = 28..290 m): 180 árboles + 120 helechos
        // 2a) Hierba a pie: 24000 brizas instanciadas en cruz (una draw call), r = 3..263 m; también junto a la nave
        var bladeGeo = new THREE.BufferGeometry();
        bladeGeo.setAttribute("position", new THREE.Float32BufferAttribute([-0.32, 0, 0, 0.32, 0, 0, 0.0, 0.7, 0, 0, 0, -0.32, 0, 0, 0.32, 0, 0.7, 0], 3));
        var grassMat = new THREE.MeshStandardMaterial({ color: 0x8cbc4c, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
        var grassIM = new THREE.InstancedMesh(bladeGeo, grassMat, 24000);
        var grassDummy = new THREE.Object3D(), grassN = 0;
        for (var g = 0; g < 24000; g++) {
          var ga = seededRand(g * 7.7) * Math.PI * 2;
          var gd = 3 + Math.sqrt(seededRand(g * 3.3)) * 260;
          var gx = Math.cos(ga) * gd, gz = Math.sin(ga) * gd;
          if (Math.abs(gx) < 8) continue; // el río central
          var gy = sampleMinY(getHeightAt, gx, gz, 0.8);
          if (lagos.some(function (lg) { return Math.hypot(gx - lg.x, gz - lg.z) < lg.r + 1; })) continue; // sin hierba dentro de los lagos
          var gs = 0.9 + seededRand(g * 5.5) * 1.1;
          grassDummy.position.set(gx, gy, gz);
          grassDummy.rotation.set(0, seededRand(g * 9.1) * Math.PI * 2, 0);
          grassDummy.scale.set(gs, gs * (0.8 + seededRand(g * 2.2) * 0.6), gs);
          grassDummy.updateMatrix();
          grassIM.setMatrixAt(grassN++, grassDummy.matrix);
        }
        grassIM.count = grassN;
        grassIM.frustumCulled = false; // el volumen del triángulo no cubre el campo entero
        grassIM.castShadow = false; // 24.000 sombras serían caras y casi no se notan
        grassIM.instanceMatrix.needsUpdate = true;
        kitGroup.add(grassIM);
        var treeAssets = [A.roble_frondoso, A.abedul_claro, A.pino_maduro];
        for (var t = 0; t < 180; t++) {
          // agrupados: 12 rodales; cada árbol cae cerca de su rodal
          var rodal = t % 12;
          var ang = seededRand(rodal * 41.3) * Math.PI * 2 + (seededRand(t * 23.7) - 0.5) * 0.45;
          var dist = Math.min(288, Math.max(32, 40 + seededRand(rodal * 17.9) * 220 + (seededRand(t * 14.3) - 0.5) * 44));
          var tx = Math.cos(ang) * dist, tz = Math.sin(ang) * dist;
          if (Math.abs(tx) < 10) continue; // Respetar río central
          if (nearHub(tx, tz, -12)) continue;
          var ty = sampleMinY(getHeightAt, tx, tz, 1.3);
          var tree = spawnLOD(THREE, treeAssets[t % 3], tx, ty, tz, seededRand(t * 5.1) * Math.PI * 2, 0.86 + seededRand(t * 9.2) * 0.58, "Arbol_" + t);
          if (tree) kitGroup.add(tree);
        }
        for (var f = 0; f < 120; f++) {
          var fa = seededRand(f * 31.4) * Math.PI * 2;
          var fd = 22 + Math.pow(seededRand(f * 11.9), 0.82) * 245;
          var fx = Math.cos(fa) * fd, fz = Math.sin(fa) * fd;
          if (Math.abs(fx) < 8) continue;
          var fy = sampleMinY(getHeightAt, fx, fz, 0.45);
          var fern = spawnLOD(THREE, A.helecho_bosque, fx, fy, fz, f * 1.1, 0.85 + (f % 3) * 0.2, "Helecho_" + f);
          if (fern) kitGroup.add(fern);
        }

        // 3) Fauna animada en los 3 valles: 6 lobos, 6 zorros rojos, 8 búhos
        function spawnAnimal(asset, cx, cz, rx, rz, sp, ph, label) {
          if (!asset || !asset.s0) return;
          var inst = cloneSkinned(THREE, asset.s0);
          inst.name = label;
          kitGroup.add(inst);
          if (asset.animations && asset.animations.length > 0 && THREE.AnimationMixer) {
            var mx = new THREE.AnimationMixer(inst);
            var act = mx.clipAction(asset.animations[0]);
            act.timeScale = 1.05;
            act.play();
            mixers.push(mx);
          }
          roamingAnimals.push({ obj: inst, cx: cx, cz: cz, rx: rx, rz: rz, angle: ph, speed: sp });
        }
        hubs.forEach(function (hb, hi) {
          spawnAnimal(A.lobo_bosque, hb.x - 32, hb.z + 28, 10, 8, 0.24, hi * 1.5, "Lobo_" + hi + "_a");
          spawnAnimal(A.lobo_bosque, hb.x - 38, hb.z + 32, 12, 9, 0.20, hi * 2.1 + 1, "Lobo_" + hi + "_b");
          spawnAnimal(A.zorro_rojo, hb.x + 28, hb.z - 4, 9, 7, 0.32, hi * 1.2, "Zorro_" + hi + "_a");
          spawnAnimal(A.zorro_rojo, hb.x + 22, hb.z + 22, 8, 7, -0.30, hi * 1.9 + 0.5, "Zorro_" + hi + "_b");
        });

        for (var ow = 0; ow < 8; ow++) {
          if (A.buho_vuelo && A.buho_vuelo.s0) {
            var hb = hubs[ow % hubs.length];
            var owlInst = cloneSkinned(THREE, A.buho_vuelo.s0);
            kitGroup.add(owlInst);
            if (A.buho_vuelo.animations && A.buho_vuelo.animations.length > 0 && THREE.AnimationMixer) {
              var omx = new THREE.AnimationMixer(owlInst);
              omx.clipAction(A.buho_vuelo.animations[0]).play();
              mixers.push(omx);
            }
            flyingOwls.push({ obj: owlInst, cx: hb.x, cz: hb.lakeZ, rad: 22 + (ow % 3) * 10, alt: centralLakeY + 15 + (ow % 4) * 4, angle: ow * 1.4, speed: 0.32 - (ow % 3) * 0.04 });
          }
        }

        // 4) 1 Nave estacionada + 2 exploradoras patrullando el planeta
        var pk = buscarSuelo(14, 4);
        var parked = pk && spawnLOD(THREE, A.nave_templado_fresco, pk.x, sampleMinY(getHeightAt, pk.x, pk.z, 3.5) + 0.45, pk.z, -0.5, 0.85, "Nave_Kepler_Parked");
        if (parked) kitGroup.add(parked);
        [
          { rx: 68, rz: 54, y: centralLakeY + 34, sp: 0.14, ph: 0.0 },
          { rx: 185, rz: 148, y: centralLakeY + 52, sp: -0.09, ph: 2.9 }
        ].forEach(function (cfg, si) {
          var ship = spawnLOD(THREE, A.nave_templado_fresco, cfg.rx, cfg.y, 0, 0, 0.92, "Nave_Kepler_Patrol_" + si);
          if (ship) { kitGroup.add(ship); patrolShips.push({ mesh: ship, cfg: cfg }); }
        });
        kitListo = true;
      }).catch(function (e) { kitFallo = true; console.warn('[kepler] kit', e); });
    } else kitListo = true;

    // Contrato del mundo para el vuelo: el terreno lo pone universo.js, este kit responde por lo suyo
    root.userData = root.userData || {};
    root.userData.listo = function () { return kitListo; };
    root.userData.fallo = function () { return kitFallo; };
    root.userData.avance = function () { return kitListo ? 1 : 0.5; };
    root.userData.altura = function (x, z) { return getHeightAt(x, z); };
    root.userData.agua = -1000; // sin mar global: solo los lagos y el canal tienen agua
    root.userData.hondo = function (x, z) { // >0 dentro del agua (profundidad); <0 en tierra (menos la distancia a la orilla)
      var prof = -Infinity, dmin = Infinity, h = getHeightAt(x, z);
      lagos.forEach(function (lg) {
        var dd = Math.hypot(x - lg.x, z - lg.z) - lg.r;
        if (dd < 0) prof = Math.max(prof, lg.ly - h);
        dmin = Math.min(dmin, dd);
      });
      var enCanal = z > -84 && z < -4, ax = Math.max(Math.abs(x) - 4.75, 0);
      if (enCanal && Math.abs(x) < 4.75) prof = Math.max(prof, centralLakeY - h);
      dmin = Math.min(dmin, enCanal ? ax : Math.hypot(ax, Math.max(-84 - z, z + 4, 0)));
      return prof > 0 ? prof : -Math.max(dmin, 0.5);
    };
    root.userData.libre = function (x, z) { return sueloSeco(x, z) && hubs.every(function (hb) { return Math.hypot(x - hb.x, z - hb.z) > 30; }); };
    root.userData.choque = function () { return null; };

    var prevUpdate = root.userData && typeof root.userData.update === "function" ? root.userData.update : null;
    root.userData = root.userData || {};
    root.userData.update = function (elapsed, dt) {
      if (prevUpdate) prevUpdate(elapsed, dt);
      var step = Math.min(dt || 0.016, 0.05);
      waterTex.offset.y = (waterTex.offset.y + step * 0.08) % 1.0;
      lakeTex.offset.x = (lakeTex.offset.x + step * 0.025) % 1.0;
      for (var m = 0; m < mixers.length; m++) mixers[m].update(step);
      for (var a = 0; a < roamingAnimals.length; a++) {
        var an = roamingAnimals[a];
        an.angle += an.speed * step;
        var nx = an.cx + Math.cos(an.angle) * an.rx;
        var nz = an.cz + Math.sin(an.angle) * an.rz;
        an.obj.rotation.y = Math.atan2(-(nz - an.obj.position.z), nx - an.obj.position.x);
        an.obj.position.set(nx, safeHeight(getHeightAt, nx, nz), nz);
      }
      for (var o = 0; o < flyingOwls.length; o++) {
        var ow = flyingOwls[o];
        ow.angle += ow.speed * step;
        var ox = ow.cx + Math.cos(ow.angle) * ow.rad;
        var oz = ow.cz + Math.sin(ow.angle) * ow.rad;
        ow.obj.rotation.y = Math.atan2(-(oz - ow.obj.position.z), ox - ow.obj.position.x);
        ow.obj.position.set(ox, ow.alt + Math.sin(elapsed * 1.4 + o) * 1.5, oz);
      }
      for (var ms = 0; ms < mistLayers.length; ms++) {
        var ml = mistLayers[ms];
        ml.mesh.position.x = ml.baseX + Math.sin(elapsed * 0.25 + ml.phase) * 3.5;
      }
      for (var si = 0; si < patrolShips.length; si++) {
        var ps = patrolShips[si];
        var sa = elapsed * ps.cfg.sp + ps.cfg.ph;
        var sx = Math.cos(sa) * ps.cfg.rx, sz = Math.sin(sa) * ps.cfg.rz;
        ps.mesh.rotation.y = Math.atan2(sx - ps.mesh.position.x, sz - ps.mesh.position.z);
        ps.mesh.rotation.z = ps.cfg.sp > 0 ? -0.14 : 0.14;
        ps.mesh.position.set(sx, ps.cfg.y + Math.sin(elapsed * 0.7 + si) * 2.8, sz);
      }
    };
  };
})();
