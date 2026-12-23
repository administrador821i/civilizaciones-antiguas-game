/**
 * Modulo integrador Planeta: Gliese 163 d (mundo frio, polar).
 *
 * Firma igual que civ_gliese_667_kit.js:
 *   window.PlanetCivilizations["gliese-163-d"] = function(root, THREE, planet, getHeightAt)
 *   (tambien compatible con llamada (root, ctx)).
 *
 * El terreno, la ciudad y las utilidades de colision los pone gliese_163d_mundo.js
 * (window.Gliese163D.crear). Aqui se anaden la nave posada en la plataforma,
 * 8 bueyes lanudos, 4 zorros articos y 10 aves polares.
 *
 * Supuestos sobre el modulo de mundo: crear() devuelve { altura(x,z), libre(x,z,r),
 * agua(x,z), update(elapsed, dt, camara), ... } y window.Gliese163D expone NAVE {x,z,rot}
 * y PISTA {y}.
 */
(function () {
  "use strict";

  window.PlanetCivilizations = window.PlanetCivilizations || {};

  var ASSET_BASE = "assets/blender/gliese_163d/";
  var DIST_OCULTA = 90;             // la fauna se oculta a mas de 90 m de la camara (presupuesto de triangulos)
  var DIST_OCULTA2 = DIST_OCULTA * DIST_OCULTA;
  var VEL_BUEY = 0.633;             // m/s: Lg * 4A / T del clip Walk (ver 21_fauna.py)
  var VEL_ZORRO = 0.793;
  var VEL_AVE = 9.0;                // m/s de vuelo en circulo

  // Zonas del SPEC (x, z, radio) y cuantos animales por zona
  var ZONAS = {
    buey:  [{ cx: -20, cz: 92, r: 14, n: 4 }, { cx: 40, cz: 104, r: 12, n: 4 }],
    zorro: [{ cx: -60, cz: 66, r: 10, n: 4 }],
    ave:   [{ cx: 0, cz: -40, r: 60, n: 6, alt: 48 }, { cx: -120, cz: -60, r: 40, n: 4, alt: 44 }]
  };

  function safeY(getH, x, z) {
    if (typeof getH !== "function") return 0;
    var h = getH(x, z);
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
    console.warn("[civ_gliese_163d_kit] Sin SkeletonUtils: los animales clonados pierden esqueleto");
    return scene.clone(true);
  }

  function clipPorNombre(animaciones, nombre) {
    if (!animaciones || !animaciones.length) return null;
    for (var i = 0; i < animaciones.length; i++) {
      if (animaciones[i].name === nombre) return animaciones[i];
    }
    return animaciones[0];
  }

  window.PlanetCivilizations["gliese-163-d"] = function (root, arg2, arg3, arg4) {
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
    group.name = "Gliese_163d_Mundo_Frio";
    root.add(group);

    if (!window.Gliese163D || typeof window.Gliese163D.crear !== "function") {
      console.warn("[civ_gliese_163d_kit] Falta window.Gliese163D.crear (gliese_163d_mundo.js)");
      return group;
    }
    var mundo = window.Gliese163D.crear(THREE, group, getHeightAt);
    var NAVE = window.Gliese163D.NAVE || { x: 26, z: 42, rot: 0 };
    var PISTA = window.Gliese163D.PISTA || { y: 0 };
    var altura = (mundo && typeof mundo.altura === "function") ? mundo.altura : getHeightAt;
    var libre = (mundo && typeof mundo.libre === "function") ? mundo.libre : function () { return true; };

    if (!THREE.GLTFLoader) return group;
    var loader = new THREE.GLTFLoader();
    var mixers = [];
    var actores = [];
    var cache = {};

    function cargar(nombre) {
      if (cache[nombre]) return cache[nombre];
      cache[nombre] = new Promise(function (res, rej) {
        loader.load(ASSET_BASE + nombre + ".glb", res, undefined, rej);
      }).catch(function (err) {
        console.warn("[civ_gliese_163d_kit] No se pudo cargar " + nombre + ":", err);
        return null;
      });
      return cache[nombre];
    }

    // Nave posada en la plataforma: las patas apoyan en y = PISTA.y
    cargar("nave_polar").then(function (gltf) {
      if (!gltf) return;
      var nave = configureGLB(gltf.scene.clone(true), false);
      // COLOR_0 del modelo es AO/nieve, no color: sin multiplicarlo (la nave salía magenta)
      nave.traverse(function (n) { if (n.isMesh) [].concat(n.material).forEach(function (m) { if (m) { m.vertexColors = false; m.needsUpdate = true; } }); });
      nave.name = "nave_polar_0";
      nave.position.set(NAVE.x, PISTA.y, NAVE.z);
      nave.rotation.y = NAVE.rot;
      group.add(nave);
    });

    // Anade un animal: clon con su mezclador y su clip en bucle
    function anadir(nombreGLB, clipNombre, tipo, zona, indice, total) {
      return cargar(nombreGLB).then(function (gltf) {
        if (!gltf) return;
        var base = configureGLB(gltf.scene, false);
        var clip = clipPorNombre(gltf.animations, clipNombre);
        var obj = indice === 0 ? base : cloneSkinned(THREE, base);
        obj.name = nombreGLB + "_" + indice;
        group.add(obj);
        var mixer = null;
        if (clip && THREE.AnimationMixer) {
          mixer = new THREE.AnimationMixer(obj);
          var accion = mixer.clipAction(clip);
          accion.time = (indice / Math.max(1, total)) * clip.duration;
          accion.play();
          mixers.push(mixer);
        }
        var fase = (indice / Math.max(1, total)) * Math.PI * 2;
        var actor = { tipo: tipo, obj: obj, mixer: mixer, zona: zona, fase: fase, dir: indice % 2 === 0 ? 1 : -1 };
        if (tipo === "ave") {
          actor.r = zona.r * (0.45 + 0.12 * (indice % 4));
          actor.omega = (VEL_AVE / actor.r) * (indice % 2 === 0 ? 1 : -1);
          actor.alt = zona.alt + (indice % 3) * 4;
        } else {
          var paso = tipo === "buey" ? VEL_BUEY : VEL_ZORRO;
          actor.r = zona.r * (0.4 + 0.15 * (indice % 3));
          actor.v = paso;
          actor.omega = paso / actor.r * actor.dir;
        }
        actor.theta = fase;
        actores.push(actor);
      });
    }

    // Reparto de animales por zona
    function repartir(tipo, nombreGLB, clip) {
      var idx = 0;
      var total = ZONAS[tipo].reduce(function (s, z) { return s + z.n; }, 0);
      ZONAS[tipo].forEach(function (zona) {
        for (var i = 0; i < zona.n; i++) {
          anadir(nombreGLB, clip, tipo, zona, idx, total);
          idx++;
        }
      });
    }
    repartir("buey", "buey_lanudo", "Walk");
    repartir("zorro", "zorro_artico", "Walk");
    repartir("ave", "ave_polar", "Flap");

    // Pendiente del terreno en la direccion de avance y lateral
    function orientarEnTerreno(obj, x, z, yaw) {
      var fx = Math.sin(yaw), fz = Math.cos(yaw);
      var sx = fz, sz = -fx;
      var d = 0.6;
      var pend = (safeY(altura, x + fx * d, z + fz * d) - safeY(altura, x - fx * d, z - fz * d)) / (2 * d);
      var lat = (safeY(altura, x + sx * d, z + sz * d) - safeY(altura, x - sx * d, z - sz * d)) / (2 * d);
      obj.rotation.set(-Math.atan(pend), yaw, Math.atan(lat), "YXZ");
    }

    var mundoUpdate = mundo && typeof mundo.update === "function" ? mundo.update : null;

    root.userData = root.userData || {};
    root.userData.ajustarEscena = mundo && mundo.ajustarEscena;
    root.userData.getWalkHeight = mundo && mundo.alturaPaseo;
    root.userData.libre = mundo && mundo.libre;
    root.userData.altura = mundo && mundo.altura;
    root.userData.listo = mundo && mundo.listo;
    root.userData.fallo = mundo && mundo.fallo;
    root.userData.avance = mundo && mundo.avance;
    root.userData.agua = mundo && mundo.agua;
    root.userData.hondo = mundo && mundo.hondo;
    root.userData.choque = mundo && mundo.choque;
    root.userData.update = function (elapsed, dt, camara) {
      if (mundoUpdate) mundoUpdate(elapsed, dt, camara);
      var paso = Math.min(Number.isFinite(dt) && dt > 0 ? dt : 0.016, 0.05);
      var t = Number.isFinite(elapsed) ? elapsed : performance.now() * 0.001;

      for (var i = 0; i < actores.length; i++) {
        var a = actores[i];
        // visibilidad: fauna oculta a mas de 160 m de la camara
        var visible = !camara || camara.position.distanceToSquared(a.obj.position) < DIST_OCULTA2;
        a.obj.visible = visible;
        if (!visible) continue;

        var c = a.zona;
        if (a.tipo === "ave") {
          a.theta += a.omega * paso;
          var bx = c.cx + Math.cos(a.theta) * a.r;
          var bz = c.cz + Math.sin(a.theta) * a.r;
          a.obj.position.set(bx, safeY(altura, bx, bz) + a.alt + Math.sin(t * 0.9 + i) * 2.0, bz);
          var yawAve = Math.atan2(-Math.sin(a.theta) * a.omega, Math.cos(a.theta) * a.omega);
          a.obj.rotation.set(0.08, yawAve, 0.12 * Math.sin(t * 0.7 + i), "YXZ");
        } else {
          // avance por el circulo; si el siguiente paso no es libre, da media vuelta
          var nx = c.cx + Math.cos(a.theta + a.omega * paso) * a.r;
          var nz = c.cz + Math.sin(a.theta + a.omega * paso) * a.r;
          if (!libre(nx, nz, 1.2) || safeY(altura, nx, nz) < -0.05) {
            a.omega = -a.omega;
          } else {
            a.theta += a.omega * paso;
          }
          var px = c.cx + Math.cos(a.theta) * a.r;
          var pz = c.cz + Math.sin(a.theta) * a.r;
          a.obj.position.set(px, safeY(altura, px, pz), pz);
          var dirX = -Math.sin(a.theta) * (a.omega >= 0 ? 1 : -1);
          var dirZ = Math.cos(a.theta) * (a.omega >= 0 ? 1 : -1);
          var yaw = Math.atan2(dirX, dirZ);
          orientarEnTerreno(a.obj, px, pz, yaw);
        }
        if (a.mixer) a.mixer.update(paso);
      }
    };

    return group;
  };
})();
