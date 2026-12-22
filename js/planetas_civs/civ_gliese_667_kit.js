/**
 * Modulo Integrador Planeta: Gliese 667 C c (Bioma Tipo Tierra — Hemisferio Completo 360°, r = 0..295 m)
 *
 * Firma corregida para universo.js:
 *   window.PlanetCivilizations["gliese-667-c-c"] = function(root, THREE, planet, getHeightAt)
 *   (tambien compatible con llamada (root, ctx)).
 *
 * El terreno, el agua, las 3 eco-ciudades, las rocas y la vegetación los pone gliese_trozo.js.
 * Aquí se añade lo que se mueve: 12 ciervos (Walk), 12 aves (Flap_Glide), 1 nave posada y 2 patrullando.
 */
(function () {
  "use strict";

  window.PlanetCivilizations = window.PlanetCivilizations || {};

  var ASSET_BASE = "assets/blender/gliese_667/";

  function safeY(getHeightAt, x, z) {
    if (typeof getHeightAt !== "function") return 0;
    var h = getHeightAt(x, z);
    return Number.isFinite(h) ? h : 0;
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

  function cloneSkinned(THREE, scene) {
    if (THREE.SkeletonUtils && typeof THREE.SkeletonUtils.clone === "function") {
      return THREE.SkeletonUtils.clone(scene);
    }
    if (window.SkeletonUtils && typeof window.SkeletonUtils.clone === "function") {
      return window.SkeletonUtils.clone(scene);
    }
    return scene.clone(true);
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

    // Terreno, agua, ciudades, rocas y vegetación de todo el planeta; aquí solo quedan naves y fauna
    var mundo = window.GlieseTrozo.crear(THREE, group, getHeightAt);

    var mixers = [];
    var deerActors = [];
    var birdActors = [];
    var patrolShips = [];
    var cache = {};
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

    // 3 Eco-Ciudades distribuidas en todo el hemisferio
    var hubs = [
      { x: 0,    z: -20 },
      { x: -142, z: -110 },
      { x: 145,  z: 108 }
    ];
    // 1 nave posada + 2 patrullando amplias rutas planetarias
    loadPair("nave_tipo_tierra").then(function (pair) {
      if (!pair || !pair[0]) return;
      var posada = configureGLB(pair[0].scene.clone(true), false), N = window.GlieseTrozo.NAVE;
      posada.name = "nave_tipo_tierra_0"; posada.position.set(N.x, mundo.altura(N.x, N.z) - 0.19, N.z); posada.rotation.y = N.rot; posada.scale.setScalar(0.8); group.add(posada);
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
        var prado = window.GlieseTrozo.PRADOS[(i % hubs.length) * 2 + (i % 2)];
        deerActors.push({
          mesh: deer,
          cx: prado.x,
          cz: prado.z,
          r: 5 + (i % 4) * 1.6,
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
          r: (hb === hubs[0] ? 50 : 32) + (i % 4) * 14,
          y: 22 + (i % 5) * 6,
          angle: i * 0.85,
          speed: (i % 2 === 0 ? 1 : -1) * (0.20 + (i % 3) * 0.04)
        });
      }
    });

    // Firma exacta que espera universo.js: civUpdate(elapsed, dt, camera)
    root.userData = root.userData || {};
    root.userData.ajustarEscena = mundo.ajustarEscena;
    root.userData.getWalkHeight = mundo.alturaPaseo;
    root.userData.libre = mundo.libre;
    root.userData.altura = mundo.altura;
    root.userData.listo = mundo.listo;
    root.userData.update = function (elapsed, dt, camara) {
      mundo.update(elapsed, dt, camara);
      var step = Math.min(Number.isFinite(dt) && dt > 0 ? dt : 0.016, 0.05);
      var t = Number.isFinite(elapsed) ? elapsed : performance.now() * 0.001;

      if (camara) {
        deerActors.concat(birdActors).forEach(function (a) { a.mesh.visible = a.mesh.position.distanceToSquared(camara.position) < 130 * 130; });
      }
      for (var mi = 0; mi < mixers.length; mi++) if (mixers[mi].getRoot().visible) mixers[mi].update(step);

      for (var di = 0; di < deerActors.length; di++) {
        var d = deerActors[di];
        d.angle += d.speed * step;
        var dx = d.cx + Math.cos(d.angle) * d.r;
        var dz = d.cz + Math.sin(d.angle) * d.r;
        d.mesh.position.set(dx, safeY(mundo.altura, dx, dz), dz);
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
