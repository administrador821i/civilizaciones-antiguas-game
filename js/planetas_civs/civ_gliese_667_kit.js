/**
 * Modulo Integrador Planeta: Gliese 667 C c (Bioma Tipo Tierra — Hemisferio Completo 360°, r = 0..295 m)
 *
 * Firma corregida para universo.js:
 *   window.PlanetCivilizations["gliese-667-c-c"] = function(root, THREE, planet, getHeightAt)
 *   (tambien compatible con llamada (root, ctx)).
 *
 * El terreno, el agua, las 3 eco-ciudades, las rocas y la vegetación los pone gliese_trozo.js.
 * Aquí se añade lo que se mueve: 12 ciervos (Walk), 12 aves (Flap_Glide), 1 nave posada.
 */
(function () {
  "use strict";

  window.PlanetCivilizations = window.PlanetCivilizations || {};

  var ASSET_BASE = "assets/blender/gliese_667/";
  var UTOPIA_BASE = "assets/blender/utopia/";

  /** busca un cuadrado de `lado` metros en tierra firme, llano y fuera de la capital; devuelve su centro o null */
  function buscarSitio(mundo, lado) {
    var h = lado / 2, paso = 8, mejor = null;
    // la capital (x -100..100, z -110..90) queda fuera, con 15 m de margen
    for (var z = -300; z <= 300; z += paso) for (var x = -300; x <= 300; x += paso) {
      if (x + h > -85 && x - h < 115 && z + h > -125 && z - h < 105) continue;
      var ok = true, hmin = Infinity, hmax = -Infinity, suma = 0;
      for (var j = -2; j <= 2 && ok; j++) for (var i = -2; i <= 2 && ok; i++) {
        var px = x + i * h / 2, pz = z + j * h / 2;
        if (!mundo.libre(px, pz)) { ok = false; break; }
        var y = mundo.altura(px, pz); hmin = Math.min(hmin, y); hmax = Math.max(hmax, y); suma += y;
      }
      if (!ok) continue;
      var dispersion = hmax - hmin;
      if (dispersion < 4) return { x: x, z: z, y: suma / 25, dispersion: dispersion };
      if (!mejor || dispersion < mejor.dispersion) mejor = { x: x, z: z, y: suma / 25, dispersion: dispersion };
    }
    // sin un sitio llano: el que menos desnivel tiene, asentado en su altura media
    if (mejor) console.warn("[civ_gliese_667_kit] Utopía en el sitio menos llano, desnivel " + mejor.dispersion.toFixed(1) + " m");
    return mejor;
  }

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
    var nave = null;
    var birdActors = [];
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

    // centros de vuelo de las aves
    var hubs = [
      { x: 0,    z: -20 },
      { x: -142, z: -110 },
      { x: 145,  z: 108 }
    ];
    loadPair("nave_tipo_tierra").then(function (pair) {
      if (!pair || !pair[0]) return;
      var posada = configureGLB(pair[0].scene.clone(true), false), N = window.GlieseTrozo.NAVE;
      posada.name = "nave_tipo_tierra_0"; posada.position.set(N.x, 0, N.z); posada.rotation.y = N.rot; posada.scale.setScalar(0.8); group.add(posada);
      nave = posada;
    });

    // Ciudad de Utopía (modelo ligero, 1 unidad = 1 m) en una zona libre, lejos de la capital
    loader.load(UTOPIA_BASE + "utopia_ciudad_ligero.glb", function (gltf) {
      var ciudad = gltf.scene;
      var caja = new THREE.Box3().setFromObject(ciudad), centro = caja.getCenter(new THREE.Vector3());
      var sitio = buscarSitio(mundo, Math.max(caja.max.x - caja.min.x, caja.max.z - caja.min.z));
      if (!sitio) return console.warn("[civ_gliese_667_kit] sin sitio libre para Utopía");
      ciudad.name = "utopia_ciudad";
      ciudad.position.set(sitio.x - centro.x, sitio.y - caja.min.y, sitio.z - centro.z);
      group.add(ciudad);
    }, undefined, function (err) { console.warn("[civ_gliese_667_kit] Error utopia_ciudad:", err); });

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
        var prado = window.GlieseTrozo.PRADOS[i % window.GlieseTrozo.PRADOS.length];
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
    root.userData.fallo = mundo.fallo;
    root.userData.avance = mundo.avance;
    root.userData.agua = mundo.agua;
    root.userData.hondo = mundo.hondo;
    root.userData.choque = mundo.choque;
    root.userData.update = function (elapsed, dt, camara) {
      mundo.update(elapsed, dt, camara);
      var step = Math.min(Number.isFinite(dt) && dt > 0 ? dt : 0.016, 0.05);
      var t = Number.isFinite(elapsed) ? elapsed : performance.now() * 0.001;

      if (camara) {
        deerActors.concat(birdActors).forEach(function (a) { a.mesh.visible = a.mesh.position.distanceToSquared(camara.position) < 130 * 130; });
      }
      if (nave) nave.position.y = window.GlieseTrozo.PISTA.y - 0.17; // la plataforma se asienta cuando el terreno está listo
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
    };

    return group;
  };
})();
