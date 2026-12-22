/**
 * Modulo Integrador Planeta: Gliese 667 C c (Bioma Tipo Tierra — Hemisferio Completo 360°, r = 0..295 m)
 *
 * Firma corregida para universo.js:
 *   window.PlanetCivilizations["gliese-667-c-c"] = function(root, THREE, planet, getHeightAt)
 *   (tambien compatible con llamada (root, ctx)).
 *
 * Puebla TODO el planeta con los 14 activos Blender 5.3 GLB+LOD:
 *   - 3 Eco-Ciudades (Capital + Enclave NO + Enclave SE) con torres arbol, cupulas geodesicas, bloques verdes y puentes
 *   - Rio turquesa extendido de 560 m serpenteando por el planeta + 6 cascadas musgosas
 *   - Bosque denso 360° hasta el horizonte: 170 arboles + 130 arbustos + 58 formaciones rocosas musgosas
 *   - 12 ciervos moteados animados (Walk), 12 aves esmeralda (Flap_Glide) y 3 naves Tipo Tierra
 */
(function () {
  "use strict";

  window.PlanetCivilizations = window.PlanetCivilizations || {};

  var ASSET_BASE = "assets/blender/gliese_667/";

  function seededRand(seed) {
    var s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return s - Math.floor(s);
  }

  function safeY(getHeightAt, x, z) {
    if (typeof getHeightAt !== "function") return 0;
    var h = getHeightAt(x, z);
    return Number.isFinite(h) ? h : 0;
  }

  function sampleMinY(getHeightAt, x, z, radius, sink) {
    var r = radius || 1.5;
    var s = sink || 0.0;
    return Math.min(
      safeY(getHeightAt, x, z),
      safeY(getHeightAt, x + r, z),
      safeY(getHeightAt, x - r, z),
      safeY(getHeightAt, x, z + r),
      safeY(getHeightAt, x, z - r)
    ) - s;
  }

  function configureGLB(scene, isFar) {
    scene.traverse(function (node) {
      if (!node.isMesh) return;
      node.castShadow = !isFar;
      node.receiveShadow = true;
      node.frustumCulled = true;
    });
    return scene;
  }

  /** une por material las mallas fijas de un GLB, para dibujar cada material de una vez */
  function fusionar(THREE, escena) {
    var porMat = new Map(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
    escena.updateMatrixWorld(true);
    escena.traverse(function (o) {
      if (!o.isMesh) return;
      var d = porMat.get(o.material); if (!d) porMat.set(o.material, d = { pos: [], nor: [], uv: [], idx: [] });
      var a = o.geometry.attributes, ix = o.geometry.index, k0 = d.pos.length / 3; nm.getNormalMatrix(o.matrixWorld);
      for (var i = 0; i < a.position.count; i++) {
        v.fromBufferAttribute(a.position, i).applyMatrix4(o.matrixWorld); d.pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize(); d.nor.push(v.x, v.y, v.z);
        d.uv.push(a.uv ? a.uv.getX(i) : 0, a.uv ? a.uv.getY(i) : 0);
      }
      for (var j = 0, n = ix ? ix.count : a.position.count; j < n; j++) d.idx.push(k0 + (ix ? ix.getX(j) : j));
    });
    return Array.from(porMat, function (e) {
      var g = new THREE.BufferGeometry(), d = e[1];
      g.setAttribute("position", new THREE.Float32BufferAttribute(d.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(d.nor, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(d.uv, 2)); g.setIndex(d.idx);
      return { geo: g, mat: e[0] };
    });
  }

  function cloneSkinned(THREE, scene) {
    if (THREE.SkeletonUtils && typeof THREE.SkeletonUtils.clone === "function") {
      return THREE.SkeletonUtils.clone(scene);
    }
    if (window.SkeletonUtils && typeof window.SkeletonUtils.clone === "function") {
      return window.SkeletonUtils.clone(scene);
    }
    return scene.clone(true);
  }

  function buildFullTurquoiseRiver(THREE, getHeightAt, conTrozo) {
    var g = new THREE.Group();
    g.name = "Rio_Turquesa_Planeta_Gliese667";

    var size = 256;
    var canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    var c = canvas.getContext("2d");
    var grad = c.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, "#249fa0");
    grad.addColorStop(0.5, "#3ac4bc");
    grad.addColorStop(1, "#1f8c9a");
    c.fillStyle = grad;
    c.fillRect(0, 0, size, size);
    c.lineWidth = 1.6;
    for (var i = 0; i < 32; i++) {
      var y = (i / 32) * size;
      c.strokeStyle = "rgba(220, 252, 250, 0.18)";
      c.beginPath();
      for (var x = 0; x <= size; x += 16) {
        var dy = Math.sin((x / size) * Math.PI * 4 + i) * 3.0;
        if (x === 0) c.moveTo(x, y + dy);
        else c.lineTo(x, y + dy);
      }
      c.stroke();
    }
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(24, 2);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;

    var waterMat = new THREE.MeshStandardMaterial({
      color: 0x22a8a2,
      map: tex,
      roughness: 0.34,
      metalness: 0.05,
      envMapIntensity: 0.22,
      transparent: true,
      opacity: 0.90
    });

    var waterY = sampleMinY(getHeightAt, 0, 36, 12, 0.0) + 0.08;
    // con el trozo de prueba, el río antiguo solo queda a ambos lados (x < -100 y x > 100)
    (conTrozo ? [[190, -195], [190, 195]] : [[580, 0]]).forEach(function (r) {
      var river = new THREE.Mesh(new THREE.PlaneGeometry(r[0], 20), waterMat);
      river.rotation.x = -Math.PI / 2;
      river.position.set(r[1], waterY, 36);
      river.receiveShadow = true;
      g.add(river);
    });

    // Lago secundario junto al enclave Noroeste
    var lakeNW = new THREE.Mesh(new THREE.CircleGeometry(28, 32), waterMat);
    lakeNW.rotation.x = -Math.PI / 2;
    lakeNW.position.set(-142, sampleMinY(getHeightAt, -142, -82, 10, 0.0) + 0.08, -82);
    lakeNW.receiveShadow = true;
    g.add(lakeNW);

    return { group: g, tex: tex };
  }

  window.PlanetCivilizations["gliese-667-c-c"] = function (root, arg2, arg3, arg4) {
    var THREE, getHeightAt;
    if (arg2 && typeof arg2.Group === "function") {
      THREE = arg2;
      getHeightAt = arg4;
    } else {
      var ctx = arg2 || {};
      THREE = ctx.THREE || window.THREE;
      getHeightAt = ctx.getHeightAt || ctx.getTerrainHeight || ctx.sampleHeight;
    }
    if (!THREE || !root) return null;

    var group = new THREE.Group();
    group.name = "Gliese_667_Cc_FullPlanet";
    root.add(group);

    var loader = THREE.GLTFLoader ? new THREE.GLTFLoader() : null;
    if (!loader) return group;

    // Trozo de prueba 200 x 200 m con acabado final (gliese_trozo.js): dentro de él no se coloca nada del kit
    var trozo = window.GlieseTrozo ? window.GlieseTrozo.crear(THREE, group, getHeightAt) : null;
    function fueraDelTrozo(pl) { return !trozo || pl.enTrozo || !window.GlieseTrozo.dentro(pl.x, pl.z, -4); }

    var riverData = buildFullTurquoiseRiver(THREE, getHeightAt, !!trozo);
    group.add(riverData.group);

    var mixers = [];
    var deerActors = [];
    var birdActors = [];
    var patrolShips = [];
    var cache = {};
    var lotes = [], camLotes = null; // modelos fijos instanciados y posición de cámara del último reparto de detalle

    /** reparte cada ejemplar entre el modelo detallado y el sencillo según su distancia a la cámara */
    function repartirLotes(cam) {
      if (camLotes && camLotes.distanceToSquared(cam) < 9) return;
      camLotes = (camLotes || new THREE.Vector3()).copy(cam);
      lotes.forEach(function (l) {
        l.niveles.forEach(function (ims) { ims.forEach(function (im) { im.count = 0; }); });
        l.m.forEach(function (m) {
          var e = m.elements, lejos = l.niveles.length > 1 && Math.hypot(e[12] - cam.x, e[13] - cam.y, e[14] - cam.z) >= l.dist;
          l.niveles[lejos ? 1 : 0].forEach(function (im) { im.setMatrixAt(im.count++, m); });
        });
        l.niveles.forEach(function (ims) { ims.forEach(function (im) { im.visible = im.count > 0; im.instanceMatrix.needsUpdate = true; }); });
      });
    }

    function loadPair(baseName) {
      if (cache[baseName]) return cache[baseName];
      cache[baseName] = Promise.all([
        new Promise(function (res, rej) {
          loader.load(ASSET_BASE + baseName + "_lod0.glb", res, undefined, rej);
        }),
        new Promise(function (res) {
          loader.load(ASSET_BASE + baseName + "_lod1.glb", res, undefined, function () { res(null); });
        })
      ]).catch(function (err) {
        console.warn("[civ_gliese_667_kit] Error " + baseName + ":", err);
        return null;
      });
      return cache[baseName];
    }

    function placeStaticModel(baseName, placements, lodDist, defaultRadius) {
      placements = placements.filter(fueraDelTrozo);
      loadPair(baseName).then(function (pair) {
        if (!pair || !pair[0]) return;
        var s0 = pair[0].scene;
        var s1 = pair[1] ? pair[1].scene : null;
        var fijos = placements.filter(function (pl) { return !pl.enTrozo; }), eje = new THREE.Vector3(0, 1, 0);
        placements = placements.filter(function (pl) { return pl.enTrozo; });
        if (fijos.length) {
          lotes.push({
            dist: lodDist,
            m: fijos.map(function (pl) {
              var y = sampleMinY(getHeightAt, pl.x, pl.z, pl.r !== undefined ? pl.r : defaultRadius, pl.sink !== undefined ? pl.sink : 0.16) + (pl.yOff || 0), e = pl.s || 1.0;
              return new THREE.Matrix4().compose(new THREE.Vector3(pl.x, y, pl.z), new THREE.Quaternion().setFromAxisAngle(eje, pl.rot || 0), new THREE.Vector3(e, e, e));
            }),
            niveles: (s1 ? [s0, s1] : [s0]).map(function (sc, nv) {
              return fusionar(THREE, sc).map(function (pt) {
                var im = new THREE.InstancedMesh(pt.geo, pt.mat, fijos.length);
                im.name = baseName + "_lod" + nv; im.count = 0; im.visible = false; im.receiveShadow = true;
                im.frustumCulled = false; // rodean toda la escena: siempre hay alguno a la vista
                group.add(im); return im;
              });
            })
          });
          camLotes = null; // obliga a repartir de nuevo
        }
        for (var i = 0; i < placements.length; i++) {
          var pl = placements[i];
          var isFar = Math.hypot(pl.x, pl.z) > 105;
          var gy = sampleMinY(getHeightAt, pl.x, pl.z, pl.r !== undefined ? pl.r : defaultRadius, pl.sink !== undefined ? pl.sink : 0.16);
          var lod = new THREE.LOD();
          lod.name = baseName + "_" + i;
          lod.position.set(pl.x, gy + (pl.yOff || 0), pl.z);
          lod.rotation.y = pl.rot || 0;
          lod.scale.setScalar(pl.s || 1.0);
          lod.addLevel(configureGLB(s0.clone(true), isFar), 0);
          if (s1) lod.addLevel(configureGLB(s1.clone(true), true), lodDist);
          group.add(lod);
        }
      });
    }

    // 3 Eco-Ciudades distribuidas en todo el hemisferio
    var hubs = [
      { x: 0,    z: -20, rClear: 56 },
      { x: -142, z: -110, rClear: 46 },
      { x: 145,  z: 108,  rClear: 46 }
    ];
    function nearHub(x, z, pad) {
      for (var i = 0; i < hubs.length; i++) {
        if (Math.hypot(x - hubs[i].x, z - hubs[i].z) < hubs[i].rClear + (pad || 0)) return true;
      }
      return false;
    }

    var towers = [], domes = [], blocks = [], bridges = [];
    hubs.forEach(function (hb, hi) {
      towers.push({ x: hb.x, z: hb.z, s: hi === 0 ? 1.0 : 0.92, rot: hi * 0.9, r: 7.5, sink: 0.35 });
      towers.push({ x: hb.x - 28, z: hb.z - 14, s: 0.86, rot: 1.2 + hi, r: 6.5, sink: 0.35 });
      if (hi === 0) towers.push({ x: hb.x + 28, z: hb.z - 12, s: 0.90, rot: -0.9, r: 6.5, sink: 0.35 });

      domes.push({ x: hb.x, z: hb.z + 30, s: hi === 0 ? 1.0 : 0.88, rot: hi, r: 8.5, sink: 0.30 });
      domes.push({ x: hb.x - 24, z: hb.z + 24, s: 0.84, rot: 0.8, r: 7.5, sink: 0.30 });
      domes.push({ x: hb.x + 24, z: hb.z + 26, s: 0.86, rot: 2.2, r: 7.5, sink: 0.30 });

      blocks.push({ x: hb.x - 42, z: hb.z + 6, s: 0.96, rot: 0.35, r: 6.0, sink: 0.30 });
      blocks.push({ x: hb.x + 42, z: hb.z + 8, s: 0.96, rot: -0.35, r: 6.0, sink: 0.30 });
      blocks.push({ x: hb.x - 16, z: hb.z - 30, s: 0.94, rot: 0.1, r: 5.8, sink: 0.30 });
      blocks.push({ x: hb.x + 16, z: hb.z - 30, s: 0.94, rot: -0.1, r: 5.8, sink: 0.30 });
      if (hi === 0) {
        blocks.push({ x: -40, z: 12, s: 0.92, rot: 0.7, r: 5.5, sink: 0.30 });
        blocks.push({ x: 40, z: 14, s: 0.94, rot: -0.7, r: 5.5, sink: 0.30 });
      }
    });
    bridges.push({ x: 0, z: 36, s: 1.0, rot: Math.PI * 0.5, r: 8.0, sink: 0.25 });
    bridges.push({ x: -58, z: 36, s: 0.92, rot: Math.PI * 0.5, r: 7.5, sink: 0.25 });
    bridges.push({ x: 118, z: 36, s: 0.96, rot: Math.PI * 0.5, r: 7.8, sink: 0.25 });
    bridges.push({ x: -135, z: 36, s: 0.94, rot: Math.PI * 0.5, r: 7.6, sink: 0.25 });

    placeStaticModel("torre_arbol", towers, 125, 7.0);
    placeStaticModel("cupula_cristal", domes, 105, 8.0);
    placeStaticModel("bloque_residencial_verde", blocks, 105, 6.0);
    placeStaticModel("puente_verde", bridges, 105, 8.0);

    // Bosque denso en todo el planeta (360°, r = 34..290 m): 170 arboles + 130 arbustos
    var heroTrees = [], matureTrees = [], shrubs = [];
    for (var ti = 0; ti < 170; ti++) {
      var ta = seededRand(ti * 17.1) * Math.PI * 2;
      var td = 36 + Math.pow(seededRand(ti * 29.3), 0.78) * 252;
      var tx = Math.cos(ta) * td, tz = Math.sin(ta) * td;
      if (Math.abs(tz - 36) < 13) continue; // Respetar cauce del rio
      if (Math.hypot(tx, tz - 10) < 22 || Math.hypot(tx, tz + 20) < 22) continue;
      if (nearHub(tx, tz, -12)) continue;
      var spec = { x: tx, z: tz, s: 0.85 + seededRand(ti * 11.7) * 0.65, rot: seededRand(ti * 5.3) * Math.PI * 2, r: 1.3, sink: 0.20 };
      if (ti % 2 === 0) heroTrees.push(spec); else matureTrees.push(spec);
    }
    for (var si = 0; si < 130; si++) {
      var sa = seededRand(si * 37.2) * Math.PI * 2;
      var sd = 20 + Math.pow(seededRand(si * 43.7), 0.8) * 255;
      var sx = Math.cos(sa) * sd, sz = Math.sin(sa) * sd;
      if (Math.abs(sz - 36) < 11) continue;
      shrubs.push({ x: sx, z: sz, s: 0.8 + seededRand(si * 7.9) * 0.75, rot: seededRand(si * 13.3) * Math.PI * 2, r: 0.6, sink: 0.14 });
    }
    placeStaticModel("arbol_hero_tierra", heroTrees, 82, 1.3);
    placeStaticModel("arbol_maduro_tierra", matureTrees, 82, 1.3);
    placeStaticModel("arbusto_tierra", shrubs, 60, 0.6);

    // Formaciones rocosas musgosas y cascadas rodeando todo el horizonte (360°)
    var needles = [], arches = [], cliffs = [];
    for (var ni = 0; ni < 24; ni++) {
      var na = (ni / 24) * Math.PI * 2 + seededRand(ni * 3.1) * 0.16;
      var nd = 78 + seededRand(ni * 9.7) * 205;
      needles.push({ x: Math.cos(na) * nd, z: Math.sin(na) * nd, s: 1.05 + seededRand(ni * 2.2) * 0.85, rot: na, r: 4.5, sink: 0.55 });
    }
    for (var ai = 0; ai < 14; ai++) {
      var aa = (ai / 14) * Math.PI * 2 + 0.25;
      var ad = 64 + seededRand(ai * 6.4) * 195;
      arches.push({ x: Math.cos(aa) * ad, z: Math.sin(aa) * ad, s: 1.05 + seededRand(ai * 4.4) * 0.65, rot: aa + 0.5, r: 4.5, sink: 0.45 });
    }
    for (var ci = 0; ci < 20; ci++) {
      var ca = (ci / 20) * Math.PI * 2;
      var cd = 205 + seededRand(ci * 12.1) * 75;
      cliffs.push({ x: Math.cos(ca) * cd, z: Math.sin(ca) * cd, s: 1.55 + seededRand(ci * 5.9) * 0.85, rot: -ca + Math.PI * 0.5, r: 5.5, sink: 0.65 });
    }
    placeStaticModel("roca_musgo_aguja", needles, 120, 4.5);
    placeStaticModel("roca_musgo_arco", arches, 110, 4.5);
    placeStaticModel("roca_musgo_acantilado", cliffs, 135, 5.5);

    placeStaticModel("cascada_tierra", [
      { x: -46, z: 44, s: 1.18, rot: 0.18, r: 3.5, sink: 0.25 },
      { x: 44,  z: 44, s: 1.15, rot: -0.22, r: 3.5, sink: 0.25 },
      { x: -120, z: 44, s: 1.32, rot: 0.1, r: 3.5, sink: 0.30 },
      { x: 132, z: 44, s: 1.28, rot: -0.1, r: 3.5, sink: 0.30 },
      { x: -146, z: -60, s: 1.20, rot: 0.4, r: 3.5, sink: 0.30 },
      { x: 185, z: 44, s: 1.35, rot: -0.2, r: 3.5, sink: 0.30 }
    ], 110, 3.5);

    // 1 Nave estacionada + 2 patrullando amplias rutas planetarias
    placeStaticModel("nave_tipo_tierra", [trozo
      ? { x: window.GlieseTrozo.NAVE.x, z: window.GlieseTrozo.NAVE.z, s: 0.8, rot: window.GlieseTrozo.NAVE.rot, r: 3.5, sink: 0.0, yOff: -0.19, enTrozo: true }
      : { x: 16, z: 18, s: 0.8, rot: -0.6, r: 3.5, sink: 0.0, yOff: 0.65 }], 110, 3.5);
    loadPair("nave_tipo_tierra").then(function (pair) {
      if (!pair || !pair[0]) return;
      [
        { rx: 85, rz: 62, y: 42, sp: 0.13, ph: 0.0 },
        { rx: 195, rz: 155, y: 58, sp: -0.09, ph: 2.6 }
      ].forEach(function (cfg, idx) {
        var shipLOD = new THREE.LOD();
        shipLOD.name = "Nave_Tipo_Tierra_Patrulla_" + idx;
        shipLOD.addLevel(configureGLB(pair[0].scene.clone(true), false), 0);
        if (pair[1]) shipLOD.addLevel(configureGLB(pair[1].scene.clone(true), true), 140);
        group.add(shipLOD);
        patrolShips.push({ mesh: shipLOD, cfg: cfg });
      });
    });

    // Fauna animada en 360°: 12 ciervos moteados + 12 aves esmeralda
    loadPair("ciervo_tierra").then(function (pair) {
      if (!pair || !pair[0]) return;
      var baseScene = configureGLB(pair[0].scene, false);
      var clip = pair[0].animations && pair[0].animations[0];
      for (var i = 0; i < 12; i++) {
        var hb = hubs[i % hubs.length];
        var deer = i === 0 ? baseScene : cloneSkinned(THREE, baseScene);
        deer.scale.setScalar(0.92 + (i % 3) * 0.10);
        group.add(deer);
        if (clip && THREE.AnimationMixer) {
          var mx = new THREE.AnimationMixer(deer);
          var act = mx.clipAction(clip);
          act.time = i * 0.4;
          act.play();
          mixers.push(mx);
        }
        var prado = trozo && hb === hubs[0] ? window.GlieseTrozo.PRADOS[i % 2] : null;
        deerActors.push({
          mesh: deer,
          cx: prado ? prado.x : hb.x + ((i % 2 === 0 ? -1 : 1) * 26),
          cz: prado ? prado.z : hb.z + 18,
          r: prado ? 5 + (i % 4) * 2 : 8 + (i % 4) * 3,
          angle: i * 1.1,
          speed: 0.16 + (i % 3) * 0.03
        });
      }
    });

    loadPair("ave_esmeralda_tierra").then(function (pair) {
      if (!pair || !pair[0]) return;
      var baseScene = configureGLB(pair[0].scene, false);
      var clip = pair[0].animations && pair[0].animations[0];
      for (var i = 0; i < 12; i++) {
        var hb = hubs[i % hubs.length];
        var bird = i === 0 ? baseScene : cloneSkinned(THREE, baseScene);
        bird.scale.setScalar(0.92 + (i % 3) * 0.14);
        group.add(bird);
        if (clip && THREE.AnimationMixer) {
          var mx = new THREE.AnimationMixer(bird);
          var act = mx.clipAction(clip);
          act.time = i * 0.5;
          act.play();
          mixers.push(mx);
        }
        birdActors.push({
          mesh: bird,
          cx: hb.x,
          cz: hb.z,
          r: (trozo && hb === hubs[0] ? 50 : 32) + (i % 4) * 14,
          y: 22 + (i % 5) * 6,
          angle: i * 0.85,
          speed: (i % 2 === 0 ? 1 : -1) * (0.20 + (i % 3) * 0.04)
        });
      }
    });

    // Firma exacta que espera universo.js: civUpdate(elapsed, dt, camera)
    root.userData = root.userData || {};
    if (trozo) {
      root.userData.ajustarEscena = trozo.ajustarEscena;
      root.userData.getWalkHeight = trozo.alturaPaseo;
      root.userData.libre = trozo.libre;
      root.userData.altura = trozo.altura;
      root.userData.listo = trozo.listo;
    }
    root.userData.update = function (elapsed, dt, camara) {
      if (trozo) trozo.update(elapsed, dt, camara);
      var step = Math.min(Number.isFinite(dt) && dt > 0 ? dt : 0.016, 0.05);
      var t = Number.isFinite(elapsed) ? elapsed : performance.now() * 0.001;

      if (riverData.tex) riverData.tex.offset.x = (riverData.tex.offset.x + step * 0.05) % 1.0;
      if (camara) {
        repartirLotes(camara.position);
        deerActors.concat(birdActors).forEach(function (a) { a.mesh.visible = a.mesh.position.distanceToSquared(camara.position) < 130 * 130; });
      }
      for (var mi = 0; mi < mixers.length; mi++) if (mixers[mi].getRoot().visible) mixers[mi].update(step);

      for (var di = 0; di < deerActors.length; di++) {
        var d = deerActors[di];
        d.angle += d.speed * step;
        var dx = d.cx + Math.cos(d.angle) * d.r;
        var dz = d.cz + Math.sin(d.angle) * d.r;
        d.mesh.position.set(dx, safeY(trozo ? trozo.altura : getHeightAt, dx, dz), dz);
        d.mesh.rotation.y = -d.angle - Math.PI * 0.5;
      }

      for (var bi = 0; bi < birdActors.length; bi++) {
        var b = birdActors[bi];
        b.angle += b.speed * step;
        var bx = b.cx + Math.cos(b.angle) * b.r;
        var bz = b.cz + Math.sin(b.angle) * b.r;
        b.mesh.position.set(bx, b.y + Math.sin(t * 0.8 + bi) * 2.2, bz);
        b.mesh.rotation.y = -b.angle - Math.PI * 0.5;
        b.mesh.rotation.x = 0.22;
      }

      for (var si = 0; si < patrolShips.length; si++) {
        var ps = patrolShips[si];
        var sa = t * ps.cfg.sp + ps.cfg.ph;
        ps.mesh.position.set(
          Math.cos(sa) * ps.cfg.rx,
          ps.cfg.y + Math.sin(t * 0.5 + si) * 3.2,
          Math.sin(sa) * ps.cfg.rz
        );
        ps.mesh.rotation.y = ps.cfg.sp > 0 ? -sa : -sa + Math.PI;
        ps.mesh.rotation.z = ps.cfg.sp > 0 ? 0.14 : -0.14;
      }
    };

    return group;
  };
})();
