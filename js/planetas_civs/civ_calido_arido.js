/* ===== PLANETA SGR A* ARENIS (Sagitario A*) — HEMISFERIO COMPLETO CÁLIDO ÁRIDO (r = 0..295 m, 360°) =====
 * Puebla TODO el planeta (no solo un parche central) usando los 22 activos Blender 5.3 GLB+LOD:
 *   - 3 Ciudades Oasis completas (capital central + enclave Oeste + enclave Este) con cúpulas de adobe, oasis y lagos
 *   - Red 360° de cañones rojos, mesetas/buttes, agujas, arcos naturales y acantilados hasta el horizonte (r ≤ 285 m)
 *   - Mar de dunas de barján en los 4 cuadrantes + más de 110 bloques/rocas/clusters anclados al suelo
 *   - Palmeras datileras EXCLUSIVAMENTE junto a los 3 oasis/lagos (con rig de viento); cactus y arbustos por toda la estepa
 *   - 3 manadas de cuadrúpedos acorazados (Walk), 10 aves rapaces (Flap_Glide), nubes cálidas en todo el cielo y
 *     3 naves espaciales en acero platinado metálico laminado (1 aparcada + 2 patrullando amplias órbitas planetarias)
 */
(function () {
  "use strict";

  window.PlanetCivilizations = window.PlanetCivilizations || {};

  var ASSET_BASE = "assets/blender/calido_arido/";

  function createRng(seed) {
    var s = (seed || 90421) >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function sampleAnchoredY(getHeightAt, x, z, radius, sink) {
    if (typeof getHeightAt !== "function") return -(sink || 0);
    var r = radius || 1.2;
    var pts = [
      getHeightAt(x, z),
      getHeightAt(x + r, z),
      getHeightAt(x - r, z),
      getHeightAt(x, z + r),
      getHeightAt(x, z - r)
    ];
    var minY = Infinity;
    for (var i = 0; i < pts.length; i++) {
      if (Number.isFinite(pts[i]) && pts[i] < minY) minY = pts[i];
    }
    return (Number.isFinite(minY) ? minY : 0) - (sink || 0.15);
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

  function prepLoadedScene(sc, isFar) {
    sc.traverse(function (o) {
      if (o.isMesh) {
        o.castShadow = !isFar;
        o.receiveShadow = true;
        if (o.material && o.material.isMeshStandardMaterial) {
          o.material.envMapIntensity = o.material.metalness > 0.5 ? 1.15 : 0.72;
        }
      }
    });
    return sc;
  }

  function buildCalidoAridoPlanet(root, THREE, planet, getHeightAt) {
    THREE = THREE || window.THREE;
    var loader = THREE.GLTFLoader ? new THREE.GLTFLoader() : null;
    if (!loader) {
      console.warn("[civ_calido_arido] THREE.GLTFLoader no disponible.");
      return;
    }

    var mixers = [];
    var dynamicUpdaters = [];
    var cache = {};

    function loadPair(baseName, cb) {
      if (cache[baseName]) {
        cache[baseName].then(cb);
        return;
      }
      var p = Promise.all([
        new Promise(function (res, rej) {
          loader.load(ASSET_BASE + baseName + "_lod0.glb?v=2", function (g) { res(g); }, undefined, rej);
        }),
        new Promise(function (res) {
          loader.load(ASSET_BASE + baseName + "_lod1.glb?v=2", function (g) { res(g); }, undefined, function () { res(null); });
        })
      ]).catch(function (err) {
        console.warn("[civ_calido_arido] Error cargando " + baseName + ":", err);
        return null;
      });
      cache[baseName] = p;
      p.then(cb);
    }

    function placeLOD(baseName, x, z, opts) {
      opts = opts || {};
      var lod = new THREE.LOD();
      lod.name = "CA_" + baseName;
      var y = opts.fixedY !== undefined
        ? opts.fixedY
        : sampleAnchoredY(getHeightAt, x, z, opts.radius || 1.5, opts.sink !== undefined ? opts.sink : 0.18);
      lod.position.set(x, y + (opts.yOffset || 0), z);
      lod.rotation.y = opts.rotY || 0;
      lod.scale.setScalar(opts.scale || 1.0);
      root.add(lod);

      var isFar = Math.hypot(x, z) > 105;
      loadPair(baseName, function (pair) {
        if (!pair || !pair[0]) return;
        var g0 = pair[0];
        var sc0 = opts.playAnim ? cloneSkinned(THREE, g0.scene) : g0.scene.clone(true);
        prepLoadedScene(sc0, isFar);
        lod.addLevel(sc0, 0);
        if (pair[1] && pair[1].scene) {
          var sc1 = opts.playAnim ? cloneSkinned(THREE, pair[1].scene) : pair[1].scene.clone(true);
          prepLoadedScene(sc1, true);
          lod.addLevel(sc1, opts.lodDist || 72);
        }
        if (opts.playAnim && g0.animations && g0.animations.length > 0 && THREE.AnimationMixer) {
          var mixer = new THREE.AnimationMixer(sc0);
          var act = mixer.clipAction(g0.animations[0]);
          act.timeScale = opts.animSpeed || 1.0;
          act.play();
          mixers.push(mixer);
        }
      });
      return lod;
    }

    var rng = createRng(90421);

    // 3 oasis/ciudades distribuidos por el hemisferio
    var hubs = [
      { x: 0,    z: -14, rClear: 20, scale: 1.00 },
      { x: -148, z: -112, rClear: 20, scale: 0.96 },
      { x: 152,  z: 118,  rClear: 20, scale: 0.94 }
    ];

    function nearAnyHub(x, z, extra) {
      for (var i = 0; i < hubs.length; i++) {
        if (Math.hypot(x - hubs[i].x, z - hubs[i].z) < hubs[i].rClear + (extra || 0)) return true;
      }
      return false;
    }

    // =========================================================================
    // 1) 3 CIUDADES OASIS + CÚPULAS DE ADOBE + OASIS + LAGOS + CASCADAS
    // =========================================================================
    hubs.forEach(function (hb, hi) {
      placeLOD("ciudad_oasis_torres", hb.x, hb.z, { scale: hb.scale, rotY: hi * 1.1, radius: 10.0, sink: 0.35, lodDist: 105 });
      placeLOD("oasis_completo", hb.x + 28, hb.z + 18, { scale: 1.08, rotY: hi * 0.8, radius: 6.0, sink: 0.30, lodDist: 95 });
      placeLOD("lago_turquesa", hb.x - 28, hb.z + 24, { scale: 1.22, rotY: hi * 1.6, radius: 5.0, sink: 0.22, lodDist: 95 });
      placeLOD("cascada_oasis_salto", hb.x + 31, hb.z + 11.5, { scale: 1.28, rotY: 0.45 + hi * 0.8, radius: 2.0, sink: 0.25, lodDist: 85 });

      var nDomes = hi === 0 ? 9 : 5;
      for (var di = 0; di < nDomes; di++) {
        var da = (di / nDomes) * Math.PI * 2 + hi * 0.4;
        var dd = 19 + (di % 2) * 8;
        var dx = hb.x + Math.cos(da) * dd;
        var dz = hb.z + Math.sin(da) * dd;
        placeLOD("cupula_adobe", dx, dz, { scale: 0.92 + rng() * 0.22, rotY: rng() * Math.PI * 2, radius: 2.2, sink: 0.25, lodDist: 80 });
      }

      // Palmeras datileras EXCLUSIVAMENTE alrededor de los oasis/lagos de cada asentamiento
      var waterCenters = [
        [hb.x + 28, hb.z + 18, 8.5, 8],
        [hb.x - 28, hb.z + 24, 8.5, 6],
        [hb.x, hb.z, 15.5, 4]
      ];
      waterCenters.forEach(function (wc) {
        for (var pi = 0; pi < wc[3]; pi++) {
          var pa = (pi / wc[3]) * Math.PI * 2 + rng() * 0.35;
          var pr = wc[2] + rng() * 2.5;
          placeLOD("palmera_datilera", wc[0] + Math.cos(pa) * pr, wc[1] + Math.sin(pa) * pr, {
            scale: 0.85 + rng() * 0.32,
            rotY: rng() * Math.PI * 2,
            radius: 0.6,
            sink: 0.24,
            lodDist: 75,
            playAnim: hi === 0,
            animSpeed: 0.82 + rng() * 0.28
          });
        }
      });
    });

    // =========================================================================
    // 2) RED 360° DE CAÑONES, MESETAS, AGUJAS, ARCOS Y ACANTILADOS (HASTA r = 285 m)
    // =========================================================================
    [
      [-74, -56, 0.4], [112, -138, 1.5], [-134, 128, -0.7], [176, -42, 2.3]
    ].forEach(function (c) {
      placeLOD("canon_meandros", c[0], c[1], { scale: 1.25, rotY: c[2], radius: 9.0, sink: 0.55, lodDist: 145 });
    });

    // Anillo interior hero (arcos, agujas y buttes visibles desde la capital)
    placeLOD("roca_arco_natural", -4, -68, { scale: 1.35, rotY: 0.15, radius: 4.5, sink: 0.35, lodDist: 105 });
    for (var ai = 0; ai < 9; ai++) {
      var aa = (ai / 9) * Math.PI * 2 + 0.3;
      var ad = 92 + rng() * 145;
      var ax = Math.cos(aa) * ad, az = Math.sin(aa) * ad;
      if (!nearAnyHub(ax, az, 12)) {
        placeLOD("roca_arco_natural", ax, az, { scale: 1.15 + rng() * 0.6, rotY: rng() * Math.PI * 2, radius: 4.5, sink: 0.40, lodDist: 110 });
      }
    }

    for (var mi = 0; mi < 16; mi++) {
      var ma = (mi / 16) * Math.PI * 2 + rng() * 0.15;
      var md = 62 + rng() * 195;
      var mx = Math.cos(ma) * md, mz = Math.sin(ma) * md;
      if (!nearAnyHub(mx, mz, 14)) {
        placeLOD("roca_meseta_butte", mx, mz, { scale: 1.25 + rng() * 0.85, rotY: rng() * Math.PI * 2, radius: 5.5, sink: 0.50, lodDist: 125 });
      }
    }

    for (var spi = 0; spi < 14; spi++) {
      var sa = (spi / 14) * Math.PI * 2 + rng() * 0.2;
      var sd = 52 + rng() * 210;
      var sx = Math.cos(sa) * sd, sz = Math.sin(sa) * sd;
      if (!nearAnyHub(sx, sz, 10)) {
        placeLOD("roca_aguja_pinaculo", sx, sz, { scale: 1.0 + rng() * 0.9, rotY: rng() * Math.PI * 2, radius: 3.2, sink: 0.45, lodDist: 120 });
      }
    }

    // Corona exterior de acantilados rojos cerrando el horizonte en 360°
    for (var cli = 0; cli < 18; cli++) {
      var ca = (cli / 18) * Math.PI * 2;
      var cd = 215 + rng() * 62;
      placeLOD("roca_acantilado_pared", Math.cos(ca) * cd, Math.sin(ca) * cd, {
        scale: 1.55 + rng() * 0.75,
        rotY: -ca + Math.PI * 0.5,
        radius: 6.0,
        sink: 0.65,
        lodDist: 140
      });
    }

    // Mar de 44 dunas de barján por todo el planeta (360°)
    for (var dni = 0; dni < 44; dni++) {
      var dna = rng() * Math.PI * 2;
      var dnd = 54 + rng() * 225;
      var dnx = Math.cos(dna) * dnd, dnz = Math.sin(dna) * dnd;
      if (nearAnyHub(dnx, dnz, 18)) continue;
      placeLOD("duna_barjan", dnx, dnz, {
        scale: 1.15 + rng() * 0.85,
        rotY: 0.4 + rng() * 0.5, // Alineadas con el viento dominante
        radius: 6.5,
        sink: 0.45,
        lodDist: 120
      });
    }

    // 105 rocas menores, grietas y clusters distribuidos en todo el hemisferio
    var rockTypes = ["roca_bloque_estratificado", "roca_agrietada", "roca_cluster", "roca_pequena_decorativa"];
    for (var ri = 0; ri < 105; ri++) {
      var ra = rng() * Math.PI * 2;
      var rd = 24 + rng() * 245;
      var rx = Math.cos(ra) * rd, rz = Math.sin(ra) * rd;
      if (nearAnyHub(rx, rz, 6)) continue;
      placeLOD(rockTypes[ri % rockTypes.length], rx, rz, {
        scale: 0.85 + rng() * 0.95,
        rotY: rng() * Math.PI * 2,
        radius: 1.5,
        sink: 0.24,
        lodDist: 65
      });
    }

    // 96 cactus columnares y arbustos secos por toda la estepa árida (360°)
    for (var vi = 0; vi < 96; vi++) {
      var va = rng() * Math.PI * 2;
      var vd = 26 + rng() * 240;
      var vx = Math.cos(va) * vd, vz = Math.sin(va) * vd;
      if (nearAnyHub(vx, vz, 6)) continue;
      placeLOD(vi % 2 === 0 ? "cactus_columnar" : "arbusto_seco_estepa", vx, vz, {
        scale: 0.85 + rng() * 0.55,
        rotY: rng() * Math.PI * 2,
        radius: 0.5,
        sink: 0.16,
        lodDist: 60
      });
    }

    // =========================================================================
    // 3) FAUNA EN 360°, NUBES CÁLIDAS POR TODO EL CIELO Y 3 NAVES PLATINADAS
    // =========================================================================
    hubs.forEach(function (hb, hi) {
      for (var qi = 0; qi < (hi === 0 ? 4 : 3); qi++) {
        (function (cx, cz, r, sp, ph) {
          var qLod = placeLOD("cuadrupedo_acorazado", cx + r, cz, {
            scale: 1.0, radius: 0.8, sink: 0.05, lodDist: 55, playAnim: true, animSpeed: 0.95 + rng() * 0.2
          });
          dynamicUpdaters.push(function (elapsed) {
            var a = elapsed * sp + ph;
            var nx = cx + Math.cos(a) * r, nz = cz + Math.sin(a) * r;
            qLod.position.set(nx, sampleAnchoredY(getHeightAt, nx, nz, 0.7, 0.04), nz);
            qLod.rotation.y = -a;
          });
        })(hb.x + (qi % 2 === 0 ? 14 : -14), hb.z + 24, 8 + qi * 2.5, 0.20 + qi * 0.02, qi * 1.7 + hi);
      }
    });

    for (var bi = 0; bi < 10; bi++) {
      (function (idx) {
        var cx = (idx % 3 - 1) * 95;
        var cz = (Math.floor(idx / 3) - 1) * 85;
        var r = 24 + (idx % 4) * 9;
        var alt = 18 + (idx % 5) * 6;
        var sp = (idx % 2 === 0 ? 1 : -1) * (0.24 + (idx % 3) * 0.05);
        var ph = idx * 0.9;
        var bLod = placeLOD("ave_rapaz_desierto", cx + r, cz, {
          fixedY: alt, scale: 1.25, lodDist: 80, playAnim: true, animSpeed: 1.1
        });
        dynamicUpdaters.push(function (elapsed) {
          var a = elapsed * sp + ph;
          var nx = cx + Math.cos(a) * r, nz = cz + Math.sin(a) * r;
          bLod.position.set(nx, alt + Math.sin(elapsed * 0.8 + ph) * 1.6, nz);
          bLod.rotation.y = sp > 0 ? -a : -a + Math.PI;
        });
      })(bi);
    }

    // 6 bancos de nubes cálidas cubriendo todo el cielo del planeta
    var cloudPos = [
      [0, -45, 42, 2.2], [-150, -90, 48, 2.5], [160, 70, 46, 2.4],
      [-120, 140, 52, 2.1], [140, -140, 50, 2.3], [15, 130, 45, 2.0]
    ];
    cloudPos.forEach(function (cp, ci) {
      var cl = placeLOD("nubes_calido_arido", cp[0], cp[1], { fixedY: cp[2], scale: cp[3], lodDist: 220 });
      dynamicUpdaters.push(function (elapsed) {
        cl.position.x = cp[0] + Math.sin(elapsed * 0.025 + ci * 1.2) * 34;
      });
    });

    // Nave espacial platinada metálica laminada (1 aparcada en explanada + 2 patrullando amplias órbitas)
    placeLOD("nave_calido_arido", -14, 16, { scale: 0.72, rotY: 0.65, radius: 4.5, sink: 0.0, yOffset: 0.48, lodDist: 100 });

    [
      { radX: 92, radZ: 74, alt: 30, sp: 0.12, ph: 0.0 },
      { radX: 195, radZ: 165, alt: 46, sp: -0.09, ph: 2.8 }
    ].forEach(function (ps) {
      var pShip = placeLOD("nave_calido_arido", ps.radX, 0, { fixedY: ps.alt, scale: 0.78, lodDist: 140 });
      dynamicUpdaters.push(function (elapsed) {
        var a = elapsed * ps.sp + ps.ph;
        var sx = Math.cos(a) * ps.radX, sz = Math.sin(a) * ps.radZ;
        pShip.position.set(sx, ps.alt + Math.sin(elapsed * 0.6 + ps.ph) * 2.2, sz);
        pShip.rotation.y = ps.sp > 0 ? -a : -a + Math.PI;
        pShip.rotation.z = ps.sp > 0 ? 0.14 : -0.14;
      });
    });

    root.userData.update = function (elapsed, dt) {
      var d = Math.min(dt || 0.016, 0.05);
      for (var i = 0; i < mixers.length; i++) mixers[i].update(d);
      for (var j = 0; j < dynamicUpdaters.length; j++) dynamicUpdaters[j](elapsed, d);
    };
  }

  window.PlanetCivilizations["sgr-arenis"] = buildCalidoAridoPlanet;
  window.PlanetCivilizations["sgr-a-arenis"] = buildCalidoAridoPlanet;
  window.PlanetCivilizations["sgr-a--arenis"] = buildCalidoAridoPlanet;
})();
