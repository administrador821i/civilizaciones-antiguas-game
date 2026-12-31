/**
 * Modulo integrador Planeta: Gliese 163 d (mundo frio, polar).
 *
 * Firma igual que civ_gliese_667_kit.js:
 *   window.PlanetCivilizations["gliese-163-d"] = function(root, THREE, planet, getHeightAt)
 *   (tambien compatible con llamada (root, ctx)).
 *
 * El terreno, la ciudad y las utilidades de colision los pone gliese_163d_mundo.js
 * (window.Gliese163D.crear). Aqui se anaden la nave en la plataforma, la poblacion
 * (personas, vehiculos y fauna) y sus rutas.
 *
 * Toda la colocacion se calcula al cargar con libre(), altura(), hondo(), alturaPaseo()
 * y DISPOSICION: el plano del planeta cambia (islas, puentes, muelles), asi que no hay
 * coordenadas fijas. Cada animal o persona nace en un punto validado; si no hay punto
 * valido para un grupo, ese grupo se omite.
 *
 * Presupuesto de dibujo (vista mas cargada): cada persona o animal cercano usa su
 * malla animada (pocas, con un pool); el resto va en InstancedMesh con LOD1 de un
 * material. Los vehiculos son mallas de un material.
 */
(function () {
  "use strict";

  window.PlanetCivilizations = window.PlanetCivilizations || {};

  var ASSET_BASE = "assets/blender/gliese_163d/";
  var AGUA = -0.30;
  var VEL_BUEY = 0.633;          // m/s: Lg * 4A / T del clip Walk de buey_lanudo (21_fauna.py)
  var VEL_ZORRO = 0.50;          // velocidad del clip Walk de zorro_rig (0,793 patinaba)
  var VEL_AVE = 9.0;             // m/s de vuelo en circulo
  var VEL_HUMANO = 0.8;          // m/s: ZANCADA / (0,6 * T) del clip Walk de habitante_* (22_habitantes.py)
  var VEL_ORUGA = 4.0;
  var VEL_BARCO = 3.0;
  var VEL_NAVE = 14.0;

  // distancias de vision (m) y de animacion: <60 animado completo, 60-120 cadencia reducida, mas lejos instanciado
  var VISTA = { buey: 350, ave: 350, zorro: 200, humano: 250, fauna: 250 };
  var ANIM_CERCA = 60;
  var ANIM_MEDIA = 120;
  var POOL_HUMANO = 3;           // mallas animadas por variante (1 dibujo cada una)
  var POOL_ANIMAL = 1;           // mallas animadas por especie

  var VARIANTES = ["paseante", "tecnico", "investigador"];
  // habitantes de la lámina «Habitantes inteligentes»: gliesano_* (Walk e Idle) sustituyen a habitante_*
  var HABITANTE_GLB = { paseante: "gliesano_explorador", tecnico: "gliesano_natural", investigador: "gliesano_erudito" };
  var ESPECIES = {
    buey:  { glb: "buey_lanudo", lod: "buey_lanudo_lod1", clip: "Walk", vel: VEL_BUEY, vista: VISTA.buey, manadas: 4, por: 4, radio: 10 },
    zorro: { glb: "zorro_artico", lod: "zorro_artico_lod1", clip: "Walk", vel: VEL_ZORRO, vista: VISTA.zorro, manadas: 1, por: 1, radio: 8 },
    ave:   { glb: "ave_polar", lod: "ave_polar_lod1", clip: "Flap", vel: VEL_AVE, vista: VISTA.ave, bandadas: 3, por: 10, radio: 42, aire: true },
    // fauna de la lámina «Xenobiología y fauna»: sin esqueleto, sin clip; se mueve por código (ver montar) y va instanciada
    kryo:  { glb: "gliesfauna_kryo_estrider", lod: "gliesfauna_kryo_estrider_lod1", clip: null, vel: 0.9, vista: VISTA.fauna, manadas: 1, por: 2, radio: 9 },
    deslizador: { glb: "gliesfauna_deslizador_ventisca", lod: "gliesfauna_deslizador_ventisca_lod1", clip: null, vel: 1.4, vista: VISTA.fauna, manadas: 1, por: 3, radio: 12, flota: 2.4 },
    taladrador: { glb: "gliesfauna_taladrador_subterraneo", lod: "gliesfauna_taladrador_subterraneo_lod1", clip: null, vel: 0.5, vista: VISTA.fauna, manadas: 1, por: 2, radio: 5 },
    tripodo: { glb: "gliesfauna_tripodopodo_escarcha", lod: "gliesfauna_tripodopodo_escarcha_lod1", clip: null, vel: 0.7, vista: VISTA.fauna, manadas: 1, por: 3, radio: 6 },
    cryo:  { glb: "gliesfauna_cryo_sifido", lod: "gliesfauna_cryo_sifido_lod1", clip: null, vel: 1.0, vista: VISTA.fauna, manadas: 1, por: 3, radio: 6, flota: 2.2 },
    // ave polar de suelo (la clave «ave» es la bandada de vuelo): un ejemplar junto al lago de la lámina
    avep:  { glb: "ave_polar", lod: "ave_polar_lod1", clip: null, vel: 0.3, vista: VISTA.fauna, manadas: 1, por: 1, radio: 0.8 }
  };
  var SIN_PASO = /^(plataforma|oruga|ascensor|torre_ventilacion|estacion_orugas)$/;

  // generador determinista: el mismo planeta sale igual en cada carga
  function prng(semilla) {
    var s = semilla >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function distSeg(x, z, s) {
    var ax = s[0], az = s[1], bx = s[2], bz = s[3];
    var dx = bx - ax, dz = bz - az;
    var t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / Math.max(1e-9, dx * dx + dz * dz)));
    return Math.hypot(ax + dx * t - x, az + dz * t - z);
  }

  function cargarGLB(THREE, loader, nombre) {
    return new Promise(function (res, rej) {
      loader.load(ASSET_BASE + nombre + ".glb", res, undefined, rej);
    }).catch(function (err) {
      console.warn("[civ_gliese_163d_kit] No se pudo cargar " + nombre + ":", err);
      return null;
    });
  }

  function primeraMalla(scene) {
    var m = null;
    scene.traverse(function (n) { if (!m && n.isMesh) m = n; });
    return m;
  }

  function configurarSombras(scene, lejos) {
    scene.traverse(function (n) {
      if (!n.isMesh) return;
      n.castShadow = !lejos;
      n.receiveShadow = true;
    });
    return scene;
  }

  function clonarSkin(THREE, scene) {
    if (THREE.SkeletonUtils && typeof THREE.SkeletonUtils.clone === "function") return THREE.SkeletonUtils.clone(scene);
    if (window.SkeletonUtils && typeof window.SkeletonUtils.clone === "function") return window.SkeletonUtils.clone(scene);
    console.warn("[civ_gliese_163d_kit] Sin SkeletonUtils: los clones pierden el esqueleto");
    return scene.clone(true);
  }

  function clip(animaciones, nombre) {
    if (!animaciones || !animaciones.length) return null;
    for (var i = 0; i < animaciones.length; i++) if (animaciones[i].name === nombre) return animaciones[i];
    return animaciones[0];
  }

  function fabricar(agujero) {
    return function (root, arg2, arg3, arg4) {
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
      var mundo = window.Gliese163D.crear(THREE, group, getHeightAt, { agujero: agujero });
      var NAVE = window.Gliese163D.NAVE || { x: 26, z: 42, rot: 0 };
      var PISTA = window.Gliese163D.PISTA || { y: 0 };
      var PUENTE = window.Gliese163D.PUENTE || null;
      var DISP = window.Gliese163D.DISPOSICION || {};
      var altura = (mundo && typeof mundo.altura === "function") ? mundo.altura : (getHeightAt || function () { return 0; });
      var libreF = (mundo && typeof mundo.libre === "function") ? mundo.libre : function () { return true; };
      var hondoF = (mundo && typeof mundo.hondo === "function") ? mundo.hondo : function (x, z) { return (AGUA - altura(x, z)) * 3; };
      var alturaPaseo = (mundo && typeof mundo.alturaPaseo === "function") ? mundo.alturaPaseo : altura;
  
      // ---------- plano: puntos validos, puentes y costa (todo se calcula al cargar) ----------
      var rnd = prng(7163);
      var EDIF = (DISP.EDIF || []).filter(function (e) { return !SIN_PASO.test(e.m); });
      var TORRES = (DISP.EDIF || []).filter(function (e) { return /^torre_/.test(e.m); });
      var ASCENSOR = (DISP.EDIF || []).filter(function (e) { return e.m === "ascensor"; })[0] || null;
  
      // tramo de cubierta sobre el que se puede caminar aunque libre() sea falso
      var TRAMOS_PUENTE = [];
      if (PUENTE) TRAMOS_PUENTE.push([PUENTE.x, PUENTE.z - 15, PUENTE.x, PUENTE.z + 15]);
  
      // lejos del centro (más de 700 m) libre() no conoce el terreno: allí basta con que sea tierra seca
      function pisa(x, z) { return (libreF(x, z) || Math.hypot(x, z) > 700) && altura(x, z) > AGUA + 0.25; }
      var andar = mundo && mundo.andar;
      /** piso visible (muelles, puentes, terrazas) junto a la altura y */
      function pisoEn(x, z, y) { return andar ? Math.max(andar.piso(x, z, (y || alturaPaseo(x, z)) + 0.8), AGUA) : alturaPaseo(x, z); }
      function sobrePuente(x, z) {
        for (var i = 0; i < TRAMOS_PUENTE.length; i++) {
          if (distSeg(x, z, TRAMOS_PUENTE[i]) < 2.2 && alturaPaseo(x, z) > AGUA + 0.6) return true;
        }
        return false;
      }
      function pisable(x, z) { return pisa(x, z) || sobrePuente(x, z); }
  
      function rutaOK(a, b, paso, f) {
        var d = Math.hypot(b.x - a.x, b.z - a.z);
        var n = Math.max(1, Math.ceil(d / paso));
        for (var i = 0; i <= n; i++) {
          var t = i / n;
          if (!f(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false;
        }
        return true;
      }
  
      // puntos a pie: anillos alrededor de cada edificio que estan en tierra firme
      var CANDIDATOS = [];
      EDIF.forEach(function (e) {
        for (var k = 0; k < 8; k++) {
          var a = k * Math.PI / 4 + rnd() * 0.3;
          var rr = e.r + 3.0;
          var x = e.x + Math.cos(a) * rr, z = e.z + Math.sin(a) * rr;
          if (pisable(x, z)) CANDIDATOS.push({ x: x, z: z });
        }
      });
  
      // pares de puntos con un trayecto libre: rutas para peatones, orugas y boteros
      function buscarRutas(pts, cuantas, dmin, dmax, paso, f, intentos) {
        var out = [];
        if (pts.length < 2) return out;
        for (var i = 0; i < (intentos || 2000) && out.length < cuantas; i++) {
          var a = pts[Math.floor(rnd() * pts.length)], b = pts[Math.floor(rnd() * pts.length)];
          var d = Math.hypot(b.x - a.x, b.z - a.z);
          if (d < dmin || d > dmax) continue;
          if (rutaOK(a, b, paso, f)) out.push({ A: a, B: b, L: d, dx: (b.x - a.x) / d, dz: (b.z - a.z) / d, s: d * rnd(), sent: 1 });
        }
        return out;
      }
  
      // ---------- nave posada en la plataforma ----------
      var loader = THREE.GLTFLoader ? new THREE.GLTFLoader() : null;
      var cache = {};
      function cargar(nombre) {
        if (!loader) return Promise.resolve(null);
        if (!cache[nombre]) cache[nombre] = cargarGLB(THREE, loader, nombre);
        return cache[nombre];
      }
      if (!loader) return group;
  
      // nave posada en la plataforma (la de siempre, con su color de vertice desactivado: salia magenta)
      cargar("nave_polar").then(function (gltf) {
        if (!gltf) return;
        var nave = configurarSombras(gltf.scene.clone(true), false);
        nave.traverse(function (n) {
          if (n.isMesh) [].concat(n.material).forEach(function (m) { if (m) { m.vertexColors = false; m.needsUpdate = true; } });
        });
        nave.name = "nave_polar_0";
        nave.position.set(NAVE.x, PISTA.y, NAVE.z);
        nave.rotation.y = NAVE.rot;
        group.add(nave);
        if (andar) { // a pie no se atraviesa
          nave.updateMatrix(); var partes = [], inv = new THREE.Matrix4();
          nave.updateMatrixWorld(true); inv.copy(nave.matrixWorld).invert();
          nave.traverse(function (n) { if (n.isMesh) partes.push({ geo: n.geometry, mat: "nave", matriz: new THREE.Matrix4().multiplyMatrices(inv, n.matrixWorld) }); });
          andar.solido(partes, NAVE.x, PISTA.y, NAVE.z, NAVE.rot, 1);
        }
      });
  
      // ---------- personas ----------
      var humanos = [];
      function nuevoPaseo(v, ruta, s0, sent) {
        return { v: v, modo: "paseo", A: ruta.A, dx: ruta.dx, dz: ruta.dz, L: ruta.L, s: s0, sent: sent, x: 0, z: 0, y: 0, yaw: 0, andando: true, enPool: null };
      }
      function nuevoCirculo(v, cx, cz, R, th, sent) {
        return { v: v, modo: "circulo", cx: cx, cz: cz, R: R, th: th, sent: sent, x: 0, z: 0, y: 0, yaw: 0, andando: true };
      }
      function nuevoParado(v, x, z, yaw) {
        return { v: v, modo: "parado", x: x, z: z, y: 0, yaw: yaw, andando: false };
      }
  
      // bienvenida: en el mirador del punto de llegada, dos personas miran la bahía, otra conversa y dos pasean
      var INI = window.Gliese163D.INICIO;
      if (INI) {
        [[3.4, -5.6, Math.PI], [4.7, -5.4, Math.PI - 0.5], [5.2, -4.2, -2.4]].forEach(function (q, i) {
          if (pisa(INI.x + q[0], INI.z + q[1])) humanos.push(nuevoParado(i, INI.x + q[0], INI.z + q[1], q[2]));
        });
        [[-14, -2, 16, -3], [-10, 6, 18, 12]].forEach(function (q, i) {
          var a = { x: INI.x + q[0], z: INI.z + q[1] }, b = { x: INI.x + q[2], z: INI.z + q[3] }, d = Math.hypot(b.x - a.x, b.z - a.z);
          if (rutaOK(a, b, 1, pisa)) humanos.push(nuevoPaseo(i + 1, { A: a, L: d, dx: (b.x - a.x) / d, dz: (b.z - a.z) / d }, d * (0.2 + 0.5 * i), 1));
        });
      }
  
      // peatones por la ciudad y la costa
      var rutasPeaton = buscarRutas(CANDIDATOS, 20, 10, 55, 1.0, pisable, 3000);
      for (var p = 0; p < 30 && rutasPeaton.length; p++) {
        var r = rutasPeaton[p % rutasPeaton.length];
        var s0 = r.L * ((p * 0.37) % 1);
        humanos.push(nuevoPaseo(Math.floor(rnd() * 3), r, s0, p % 2 === 0 ? 1 : -1));
      }
  
      // muelle: puntos de tierra junto al agua
      var ORILLA = CANDIDATOS.filter(function (c) {
        return hondoF(c.x + 3, c.z) > 0.3 || hondoF(c.x - 3, c.z) > 0.3 || hondoF(c.x, c.z + 3) > 0.3 || hondoF(c.x, c.z - 3) > 0.3;
      });
      var rutasMuelle = buscarRutas(ORILLA, 4, 8, 30, 1.0, pisable, 1500);
      for (var m = 0; m < 6 && rutasMuelle.length; m++) {
        var rm = rutasMuelle[m % rutasMuelle.length];
        humanos.push(nuevoPaseo(Math.floor(rnd() * 3), rm, rm.L * rnd(), m % 2 === 0 ? 1 : -1));
      }
  
      // plataforma de la nave: circulo alrededor de la nave, fuera de su huella
      var RP = null;
      [7.9, 7.5, 6.9].some(function (R) {
        for (var k = 0; k < 24; k++) {
          var a = k / 24 * Math.PI * 2;
          var x = NAVE.x + Math.cos(a) * R, z = NAVE.z + Math.sin(a) * R;
          if (Math.abs(alturaPaseo(x, z) - PISTA.y) > 0.6) return false;
        }
        RP = R;
        return true;
      });
      if (RP) {
        for (var q = 0; q < 5; q++) {
          humanos.push(nuevoCirculo(Math.floor(rnd() * 3), NAVE.x, NAVE.z, RP, q * Math.PI * 2 / 5, q % 2 === 0 ? 1 : -1));
        }
      }
  
      // de pie junto a modulos y cupulas, mirando el edificio
      EDIF.forEach(function (e) {
        if (!/^(modulo_|cupula)/.test(e.m)) return;
        for (var k = 0; k < 8; k++) {
          var a = k * Math.PI / 4;
          var rr = e.r + 2.5;
          var x = e.x + Math.cos(a) * rr, z = e.z + Math.sin(a) * rr;
          if (pisable(x, z)) {
            humanos.push(nuevoParado(Math.floor(rnd() * 3), x, z, Math.atan2(e.x - x, e.z - z)));
            return;
          }
        }
      });
  
      // grupos de dos o tres conversando
      var usados = [];
      for (var g = 0; g < 3 && CANDIDATOS.length; g++) {
        var c = CANDIDATOS[Math.floor(rnd() * CANDIDATOS.length)];
        if (usados.some(function (u) { return Math.hypot(u.x - c.x, u.z - c.z) < 30; })) continue;
        usados.push(c);
        var n = 2 + (g % 2);
        var miembros = [];
        for (var j = 0; j < n; j++) {
          var ang = j * Math.PI * 2 / n;
          var mx = c.x + Math.cos(ang) * 1.0, mz = c.z + Math.sin(ang) * 1.0;
          if (pisable(mx, mz)) miembros.push({ x: mx, z: mz });
        }
        miembros.forEach(function (mb) {
          var yaw = Math.atan2(c.x - mb.x, c.z - mb.z);
          humanos.push(nuevoParado(Math.floor(rnd() * 3), mb.x, mb.z, yaw));
        });
      }
      humanos = humanos.slice(0, 60);
      // y por todo lo construido: caminos, rampa y pasarelas entre islas
      (DISP.SENDAS || []).concat(DISP.PUENTES_PASARELA || []).forEach(function (P, i) {
        var L = 0; for (var k = 1; k < P.length; k++) L += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
        for (var j = 0, n = Math.max(1, Math.min(4, Math.round(L / 45))); j < n; j++) humanos.push({ v: (i + j) % 3, modo: "senda", P: P, L: L, s: L * (j + rnd()) / n, sent: j % 2 ? -1 : 1, lado: j % 2 ? -0.7 : 0.7, x: P[0][0], z: P[0][1], y: 0, yaw: 0, andando: true });
      });
  
      // ---------- vehiculos ----------
      var orugas = buscarRutas(CANDIDATOS, 3, 40, 110, 2.0, pisa, 1500);
  
      // bahia: agua a menos de 35 m de tierra firme
      var agua = [];
      if (CANDIDATOS.length) {
        var minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
        CANDIDATOS.forEach(function (c) { minx = Math.min(minx, c.x); maxx = Math.max(maxx, c.x); minz = Math.min(minz, c.z); maxz = Math.max(maxz, c.z); });
        for (var bx = minx - 80; bx <= maxx + 80; bx += 10) {
          for (var bz = minz - 80; bz <= maxz + 80; bz += 10) {
            if (hondoF(bx, bz) < 0.6) continue;
            var cerca = CANDIDATOS.some(function (c) { return Math.hypot(c.x - bx, c.z - bz) < 35; });
            if (cerca) agua.push({ x: bx, z: bz });
          }
        }
      }
      var barcos = buscarRutas(agua, 3, 40, 120, 3.0, function (x, z) { return hondoF(x, z) > 0.4; }, 1500);
  
      // naves voladoras: orbitas sobre la ciudad, lejos del ascensor
      var naves = [];
      if (TORRES.length) {
        var cxT = 0, czT = 0;
        TORRES.forEach(function (t) { cxT += t.x; czT += t.z; });
        cxT /= TORRES.length; czT /= TORRES.length;
        [170, 205, 240, 270].forEach(function (R) {
          if (naves.length >= 4) return;
          var lejos = true, suelo = -Infinity;
          for (var k = 0; k < 36; k++) {
            var a = k / 36 * Math.PI * 2;
            var x = cxT + Math.cos(a) * R, z = czT + Math.sin(a) * R;
            suelo = Math.max(suelo, altura(x, z));
            if (ASCENSOR && Math.hypot(x - ASCENSOR.x, z - ASCENSOR.z) < ASCENSOR.r + 40) lejos = false;
          }
          if (lejos) naves.push({ cx: cxT, cz: czT, R: R, fase: naves.length * 1.7, alt: Math.max(suelo, 0) + 100 });
        });
      }
  
      // y dos como en la lámina: una baja sobre la bahía, entre la cúpula y el barrio del frente, y otra alta a la derecha
      if (window.Gliese163D && window.Gliese163D.DISPOSICION) naves.push({ cx: 12, cz: -42, R: 34, fase: 1.1, alt: 33 }, { cx: 170, cz: -120, R: 60, fase: 3.6, alt: 95 });
  
      // ---------- fauna: manadas en tierra firme, bandadas en el aire ----------
      var especies = {};
      Object.keys(ESPECIES).forEach(function (k) { especies[k] = []; });
      if (/[?&]captura=1/.test(location.search)) window.__animales = especies; // solo para capturas: lista viva de animales
      function centroValido(cx, cz, r) {
        for (var k = 0; k < 12; k++) {
          var a = k / 12 * Math.PI * 2;
          if (!pisa(cx + Math.cos(a) * r, cz + Math.sin(a) * r)) return false;
        }
        return true;
      }
      var primeras = [], manadas = [];
      /** al explorar lejos, las manadas que se quedaron atrás (fuera de la vista) reaparecen en un llano por delante */
      function acercarManadas() {
        manadas.forEach(function (m) {
          var a = m.actores[0]; if (!a || Math.hypot(a.cx - camaraPos.x, a.cz - camaraPos.z) < 420) return;
          for (var i = 0; i < 6; i++) {
            var q = Math.random() * 6.283, d = 130 + Math.random() * 90, x = camaraPos.x + Math.cos(q) * d, z = camaraPos.z + Math.sin(q) * d, h = altura(x, z), llano = centroValido(x, z, m.r);
            for (var k = 0; k < 4 && llano; k++) llano = Math.abs(altura(x + (k % 2 ? m.r : -m.r), z + (k > 1 ? m.r : -m.r)) - h) < 2.5;
            if (llano && !manadas.some(function (o) { return o !== m && Math.hypot(o.actores[0].cx - x, o.actores[0].cz - z) < 45; })) { m.actores.forEach(function (b) { b.cx = x; b.cz = z; }); return; }
          }
        });
      }
      function buscarManadas(clave, cuantas, r, por, desplaz) {
        var cs = [];
        // la primera manada, a la vista desde el punto de llegada
        if (INI) (desplaz || [[-14, -1], [-20, 8], [-26, 14], [-34, 20], [16, 20]]).some(function (q) {
          var x = INI.x + q[0], z = INI.z + q[1];
          if (!centroValido(x, z, r) || primeras.some(function (u) { return Math.hypot(u.x - x, u.z - z) < r + 8; })) return false;
          primeras.push({ x: x, z: z }); cs.push({ x: x, z: z }); return true;
        });
        for (var i = 0; i < CANDIDATOS.length * 3 && cs.length < cuantas; i++) {
          var c = CANDIDATOS[Math.floor(rnd() * CANDIDATOS.length)];
          var cx = c.x + (rnd() - 0.5) * 30, cz = c.z + (rnd() - 0.5) * 30;
          if (!centroValido(cx, cz, r)) continue;
          if (cs.some(function (u) { return Math.hypot(u.x - cx, u.z - cz) < 45; })) continue;
          cs.push({ x: cx, z: cz });
        }
        // si el anillo completo no cabe en ningún sitio, basta con un centro en tierra firme
        for (var q = 0; q < 400 && cs.length < cuantas && CANDIDATOS.length; q++) {
          var c3 = CANDIDATOS[Math.floor(rnd() * CANDIDATOS.length)];
          if (pisa(c3.x, c3.z) && !cs.some(function (u) { return Math.hypot(u.x - c3.x, u.z - c3.z) < 45; })) cs.push({ x: c3.x, z: c3.z });
        }
        cs.forEach(function (cc) {
          var grupoM = { r: r, actores: [] }; manadas.push(grupoM);
          for (var j = 0; j < por; j++) {
            var rad = r * (0.45 + 0.15 * (j % 3));
            // velocidad angular con signo: el sentido se invierte al chocar con el borde
            var w = (ESPECIES[clave].vel / rad) * (j % 2 === 0 ? 1 : -1);
            especies[clave].push({ esp: clave, cx: cc.x, cz: cc.z, r: rad, theta: j / por * Math.PI * 2, omega: w, alt: 0 });
            grupoM.actores.push(especies[clave][especies[clave].length - 1]);
          }
        });
      }
      buscarManadas("zorro", ESPECIES.zorro.manadas, ESPECIES.zorro.radio, ESPECIES.zorro.por);
      buscarManadas("buey", ESPECIES.buey.manadas, ESPECIES.buey.radio, ESPECIES.buey.por);
      // fauna nueva: otros puntos de llegada, para no pisar a buey y zorro
      var DESPLAZ_FAUNA = [[-8, -14], [-12, -20], [-4, -26], [-18, -28], [10, -16], [-40, -4], [-44, 6], [6, -34]];
      // cada especie nueva en un punto en tierra firme junto a una manada de buey o zorro (o la primera de la llegada)
      var OFFS_FAUNA = [[12, -10], [-10, 12], [16, 14], [-16, -14], [20, 2]];
      ["kryo", "deslizador", "taladrador", "tripodo", "cryo"].forEach(function (k, i) {
        var base = primeras.length ? primeras[i % primeras.length] : null;
        if (!base) return;
        var cx = base.x + OFFS_FAUNA[i][0], cz = base.z + OFFS_FAUNA[i][1];
        if (!pisa(cx, cz)) return;
        var r = ESPECIES[k].radio, por = ESPECIES[k].por, grupoF = { r: r, actores: [] }; manadas.push(grupoF); // registrada para acercarManadas
        for (var j = 0; j < por; j++) {
          var rad = r * (0.6 + 0.2 * (j % 2));
          especies[k].push({ esp: k, cx: cx, cz: cz, r: rad, theta: j / por * Math.PI * 2, omega: (ESPECIES[k].vel / rad) * (j % 2 === 0 ? 1 : -1), alt: ESPECIES[k].flota || 0 });
          grupoF.actores.push(especies[k][especies[k].length - 1]);
        }
      });
  
      // ejemplares junto al lago de la pose de la lámina (-5, 110): zorro y ave polar de suelo, si el terreno lo permite
      if (agujero) [["zorro", -12, 103, 2.5], ["avep", 3, 104, 0.8]].forEach(function (pz) {
        if (pisa(pz[1], pz[2])) especies[pz[0]].push({ esp: pz[0], cx: pz[1], cz: pz[2], r: pz[3], theta: 0, omega: ESPECIES[pz[0]].vel / pz[3], alt: 0 });
      });

      // bandadas: lejos de las torres y del ascensor, a 13–17 m sobre el terreno
      var bandadas = [];
      if (/[?&]captura=1/.test(location.search)) window.__bandadas = bandadas; // solo para capturas
      var intentosAve = 0;
      while (bandadas.length < ESPECIES.ave.bandadas && intentosAve++ < 400 && CANDIDATOS.length) {
        var c2 = CANDIDATOS[Math.floor(rnd() * CANDIDATOS.length)];
        var bx2 = c2.x + (rnd() - 0.5) * 120, bz2 = c2.z + (rnd() - 0.5) * 120;
        var libreAve = (DISP.EDIF || []).every(function (e) { return e.h <= 17 || Math.hypot(e.x - bx2, e.z - bz2) > e.r + 20; }); // solo lo que llega a 13–17 m
        if (!libreAve) continue;
        if (bandadas.some(function (u) { return Math.hypot(u.x - bx2, u.z - bz2) < 90; })) continue;
        bandadas.push({ x: bx2, z: bz2 });
      }
      if (!bandadas.length && CANDIDATOS.length) bandadas.push({ x: CANDIDATOS[0].x, z: CANDIDATOS[0].z }); // nunca cero aves
      bandadas.forEach(function (bd) {
        var suelo = -Infinity;
        for (var k = 0; k < 12; k++) suelo = Math.max(suelo, altura(bd.x + Math.cos(k / 12 * 6.283) * 44, bd.z + Math.sin(k / 12 * 6.283) * 44));
        for (var j = 0; j < ESPECIES.ave.por; j++) {
          especies.ave.push({ esp: "ave", cx: bd.x, cz: bd.z, r: 44 * (0.8 + 0.1 * (j % 4)), theta: j / ESPECIES.ave.por * Math.PI * 2,
            omega: (VEL_AVE / (44 * (0.8 + 0.1 * (j % 4)))) * (j % 2 === 0 ? 1 : -1), alt: Math.max(suelo, 0) + 13 + (j % 3) * 2 });   // 13–17 m sobre el terreno, a la vista del jugador
        }
      });
  
      // ---------- carga de mallas y montaje ----------
      var nombres = [];
      VARIANTES.forEach(function (v) { nombres.push(HABITANTE_GLB[v], HABITANTE_GLB[v] + "_lod1"); });
      Object.keys(ESPECIES).forEach(function (k) { if (ESPECIES[k].clip) nombres.push(ESPECIES[k].glb); nombres.push(ESPECIES[k].lod); }); // sin clip solo hace falta el LOD
      nombres.push("oruga_ligera", "barco", "nave_ligera");
  
      var sueltos = {};
      Promise.all(nombres.map(function (n) { return cargar(n).then(function (g) { sueltos[n] = g; }); })).then(function () {
        montar();
      });
  
      var escena = null;
      var uTiempo = { value: 0 };
      var instancias = [];   // InstancedMesh a actualizar cada cuadro
      var pool = {};         // malla animada reutilizable por clave (variante o especie)
  
      function animada(clave, gltf, nombreClip, n) {
        var lista = [];
        for (var i = 0; i < n; i++) {
          var obj = clonarSkin(THREE, gltf.scene);
          configurarSombras(obj, false);
          obj.visible = false;
          group.add(obj);
          var mixer = new THREE.AnimationMixer(obj);
          var acts = {};
          gltf.animations.forEach(function (a) { acts[a.name] = mixer.clipAction(a); });
          var principal = acts[nombreClip] || mixer.clipAction(clip(gltf.animations, nombreClip));
          lista.push({ obj: obj, mixer: mixer, acts: acts, principal: principal, dueno: null, estado: "" });
        }
        pool[clave] = lista;
      }
  
      function instanciada(gltfLod, n, balanceo) {
        var mesh = primeraMalla(gltfLod.scene);
        if (!mesh) return null;
        var mat = mesh.material.clone();
        if (balanceo) {
          // balanceo sencillo en el vertice: el cuerpo se mece con la altura, mas en la punta
          mat.onBeforeCompile = function (shader) {
            shader.uniforms.uTiempo = uTiempo;
            shader.vertexShader = "uniform float uTiempo;\n" + shader.vertexShader.replace("#include <begin_vertex>",
              "#include <begin_vertex>\n#ifdef USE_INSTANCING\n" +
              "transformed.x += sin(uTiempo * 1.6 + instanceMatrix[3][2] * 0.21) * 0.03 * position.y;\n" +
              "#endif\n");
          };
        }
        var im = new THREE.InstancedMesh(mesh.geometry, mat, Math.max(1, n));
        im.frustumCulled = false;
        im.castShadow = false;
        im.receiveShadow = true;
        group.add(im);
        instancias.push(im);
        return im;
      }
  
      var mZero = new THREE.Matrix4().makeScale(0, 0, 0);
      var mTmp = new THREE.Matrix4();
      var vUp = new THREE.Vector3(0, 1, 0);
      var vPos = new THREE.Vector3(), vEsc = new THREE.Vector3(1, 1, 1), qRot = new THREE.Quaternion();
      function matriz(x, y, z, yaw) {
        vPos.set(x, y, z);
        qRot.setFromAxisAngle(vUp, yaw);
        return mTmp.compose(vPos, qRot, vEsc);
      }
  
      // mallas instanciadas de humanos y fauna
      var lodHumano = {};
      var lodAnimal = {};
  
      function montar() {
        // humanos: pool animado por variante y LOD1 instanciado (sin balanceo: estan de pie o andando)
        VARIANTES.forEach(function (v) {
          var base = sueltos[HABITANTE_GLB[v]];
          var lod = sueltos[HABITANTE_GLB[v] + "_lod1"];
          var n = humanos.filter(function (h) { return h.v === VARIANTES.indexOf(v); }).length;
          if (base) animada(v, base, "Walk", POOL_HUMANO);
          if (lod) lodHumano[v] = instanciada(lod, n, false);
        });
        // fauna: pool animado y LOD1 instanciado con balanceo en el vertice
        Object.keys(ESPECIES).forEach(function (k) {
          var base = sueltos[ESPECIES[k].glb];
          var lod = sueltos[ESPECIES[k].lod];
          if (base && ESPECIES[k].clip) animada(k, base, ESPECIES[k].clip, POOL_ANIMAL); // sin clip: solo instanciada
          if (lod && especies[k].length) { lodAnimal[k] = instanciada(lod, especies[k].length, true); if (lodAnimal[k]) lodAnimal[k].name = "fauna_" + k; }
        });
        // vehiculos: mallas de un material, una por vehiculo
        if (sueltos.oruga_ligera) orugas.forEach(function (r, i) {
          var o = configurarSombras(sueltos.oruga_ligera.scene.clone(true), false);
          o.name = "oruga_" + i; group.add(o); r.obj = o;
        });
        if (sueltos.barco) barcos.forEach(function (r, i) {
          var b = configurarSombras(sueltos.barco.scene.clone(true), false);
          b.name = "barco_" + i; group.add(b); r.obj = b;
          b.scale.setScalar(2); crearEstela(b);
        });
        if (sueltos.nave_ligera) naves.forEach(function (nv, i) {
          var s = configurarSombras(sueltos.nave_ligera.scene.clone(true), false);
          crearChorro(s);
          s.name = "nave_volando_" + i; group.add(s); nv.obj = s;
        });
      }
  
      /** dos chorros azules que se apagan hacia atrás (popa en -Z) */
      function crearChorro(nave) {
        var pos = [], col = [];
        [-1.6, 1.6].forEach(function (x) {
          [[0.35, 0], [0, 0.35]].forEach(function (d) {
            pos.push(x - d[0], 1 - d[1], -5.5, x + d[0], 1 + d[1], -5.5, x, 1, -34);
            col.push(0.45, 0.8, 1, 0.45, 0.8, 1, 0, 0, 0);
          });
        });
        var geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
        nave.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })));
      }
  
      function crearEstela(barco) {
        var n = 8, pos = [], idx = [];
        for (var i = 0; i <= n; i++) {
          var z = -2.6 - i * 0.9, w = 0.7 + i * 0.22;
          pos.push(-w, 0.05, z, w, 0.05, z);
        }
        for (var k = 0; k < n; k++) idx.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2);
        var geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        geo.setIndex(idx);
        var mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false });
        var mesh = new THREE.Mesh(geo, mat);
        mesh.renderOrder = 2;
        barco.add(mesh);
        return mesh;
      }
  
      // ---------- actualizacion por cuadro ----------
      var acumulado = 0;
      var cuadro = 0;
      var camaraPos = { x: 0, z: 0 };
  
      function moverHumano(h, paso) {
        var cerca = Math.hypot(h.x - camaraPos.x, h.z - camaraPos.z) < 4.5;
        if (h.modo === "parado") {
          h.andando = false;
        } else if (h.modo === "circulo") {
          h.andando = !cerca;
          if (h.andando) h.th += h.sent * (VEL_HUMANO / h.R) * paso;
          h.x = h.cx + Math.cos(h.th) * h.R;
          h.z = h.cz + Math.sin(h.th) * h.R;
          h.yaw = Math.atan2(-Math.sin(h.th) * h.sent, Math.cos(h.th) * h.sent);
        } else if (h.modo === "senda") {
          h.andando = !cerca;
          if (h.andando) h.s += h.sent * VEL_HUMANO * paso;
          if (h.s >= h.L) { h.s = h.L; h.sent = -1; }
          if (h.s <= 0) { h.s = 0; h.sent = 1; }
          for (var k = 1, r = h.s, l; k < h.P.length; k++) { l = Math.hypot(h.P[k][0] - h.P[k - 1][0], h.P[k][1] - h.P[k - 1][1]); if (r <= l || k === h.P.length - 1) break; r -= l; }
          var ux = (h.P[k][0] - h.P[k - 1][0]) / l, uz = (h.P[k][1] - h.P[k - 1][1]) / l;
          h.x = h.P[k - 1][0] + ux * r - uz * h.lado; h.z = h.P[k - 1][1] + uz * r + ux * h.lado;
          h.yaw = Math.atan2(ux * h.sent, uz * h.sent);
        } else {
          h.andando = !cerca;
          if (h.andando) h.s += h.sent * VEL_HUMANO * paso;
          if (h.s >= h.L) { h.s = h.L; h.sent = -1; }
          if (h.s <= 0) { h.s = 0; h.sent = 1; }
          h.x = h.A.x + h.dx * h.s;
          h.z = h.A.z + h.dz * h.s;
          h.yaw = Math.atan2(h.dx * h.sent, h.dz * h.sent);
        }
        h.y = pisoEn(h.x, h.z, h.y);
      }
  
      function moverAnimal(a, paso, t) {
        var cerca = Math.hypot(a.cx - camaraPos.x, a.cz - camaraPos.z);
        if (a.esp === "ave") {
          a.theta += a.omega * paso;
          a.x = a.cx + Math.cos(a.theta) * a.r;
          a.z = a.cz + Math.sin(a.theta) * a.r;
          a.y = altura(a.x, a.z) + a.alt + Math.sin(t * 0.9 + a.theta) * 2.0;
          a.yaw = Math.atan2(-Math.sin(a.theta) * a.omega, Math.cos(a.theta) * a.omega);
          return;
        }
        // suelo: el paso angular se acepta si el punto siguiente sigue en tierra firme
        var dth = a.omega * paso;
        var nx = a.cx + Math.cos(a.theta + dth) * a.r;
        var nz = a.cz + Math.sin(a.theta + dth) * a.r;
        if (!pisa(nx, nz)) a.omega = -a.omega;
        else a.theta += dth;
        var sg = a.omega >= 0 ? 1 : -1;
        a.x = a.cx + Math.cos(a.theta) * a.r;
        a.z = a.cz + Math.sin(a.theta) * a.r;
        // especies que flotan (alt > 0): suben sobre el suelo con un balanceo suave
        a.y = altura(a.x, a.z) + (a.alt ? a.alt + Math.sin(t * 0.9 + a.theta) * 0.3 : 0);
        a.yaw = Math.atan2(-Math.sin(a.theta) * sg, Math.cos(a.theta) * sg);
      }
  
      function moverVehiculo(r, paso, velocidad) {
        r.s += r.sent * velocidad * paso;
        if (r.s >= r.L) { r.s = r.L; r.sent = -1; }
        if (r.s <= 0) { r.s = 0; r.sent = 1; }
        r.x = r.A.x + r.dx * r.s;
        r.z = r.A.z + r.dz * r.s;
        r.yaw = Math.atan2(r.dx * r.sent, r.dz * r.sent);
      }
  
      // el jugador: un explorador con el mismo esqueleto y pasos que los habitantes; solo se ve cuando se va a pie
      var yo = null;
      function moverPersonaje(camara, paso) {
        if (!andar) return;
        if (!yo && sueltos[HABITANTE_GLB.investigador]) {
          yo = { obj: configurarSombras(clonarSkin(THREE, sueltos[HABITANTE_GLB.investigador].scene), false), estado: "" };
          yo.obj.name = "jugador_a_pie"; group.add(yo.obj); yo.mixer = new THREE.AnimationMixer(yo.obj); yo.acts = {};
          yo.obj.traverse(function (n) { n.frustumCulled = false; });
          sueltos[HABITANTE_GLB.investigador].animations.forEach(function (a) { yo.acts[a.name] = yo.mixer.clipAction(a); });
        }
        if (!yo) return;
        yo.obj.visible = andar.activo && andar.dist > 0.9; // con la cámara pegada a la espalda taparía la vista
        if (!andar.activo) return;
        andar.activo = false; // lo vuelve a poner universo.js en cada cuadro a pie
        yo.obj.position.copy(andar.pos); yo.obj.rotation.set(andar.enSuelo ? Math.min(0.16, andar.vel * 0.012) : 0.1, andar.rumbo, 0, "YXZ");
        var e = andar.vel > 0.3 || !andar.enSuelo ? "Walk" : "Idle";
        if (yo.estado !== e && yo.acts[e]) { if (yo.actual) yo.actual.fadeOut(0.15); yo.actual = yo.acts[e].reset().fadeIn(0.15).play(); yo.estado = e; }
        yo.mixer.update(paso * (e === "Idle" ? 1 : andar.enSuelo ? Math.max(1, Math.min(3.4, andar.vel / VEL_HUMANO * 0.5)) : 0.25));
      }
  
      // el pool animado va a los mas cercanos dentro del radio; al alejarse, su malla vuelve a instanciado
      function actualizarPool(clave, vivos, radio) {
        var slots = pool[clave];
        if (!slots) return;
        slots.forEach(function (s) {
          if (s.dueno && s.dueno.d >= radio) {
            s.dueno.enPool = null; s.dueno = null; s.obj.visible = false; s.estado = "";
          }
        });
        vivos.filter(function (o) { return o.d < radio && !o.enPool; })
          .sort(function (a, b) { return a.d - b.d; })
          .forEach(function (o) {
            var libre = slots.filter(function (s) { return !s.dueno; })[0];
            if (!libre) return;
            libre.dueno = o; o.enPool = libre; libre.obj.visible = true; libre.estado = "";
          });
      }
  
      root.userData = root.userData || {};
      root.userData.ajustarEscena = mundo && mundo.ajustarEscena;
      root.userData.getWalkHeight = alturaPaseo;
      root.userData.andar = andar;
      // fauna nueva también choca con el jugador (sus radios se fijan como el buey)
      var faunaNueva = ["kryo", "deslizador", "taladrador", "tripodo", "cryo"].reduce(function (a, k) { return a.concat(especies[k]); }, []);
      if (andar) andar.moviles = humanos.concat(especies.buey.map(function (b) { b.radio = 1.1; return b; }), especies.zorro, faunaNueva.map(function (b) { b.radio = 1.1; return b; }), especies.avep.map(function (b) { b.radio = 0.8; return b; }));
  
      // las cúpulas están cerradas: junto a su base se entra al jardín, y desde el cristal se vuelve a salir por donde se entró
      var CUPULAS = (DISP.EDIF || []).filter(function (e) { return /^cupula/.test(e.m); }), salida = null;
      root.userData.getNearbyPortal = function (x, y, z) {
        for (var i = 0; i < CUPULAS.length && andar; i++) {
          var e = CUPULAS[i], R = (e.m === "cupula" ? 11 : 14) * e.esc, dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz) || 1, y0 = altura(e.x, e.z) + 2.8 * e.esc;
          if (d > R + 9 * e.esc || y > y0 + 3) { if (d > R || y > y0 + R) continue; }
          if (d < R) {
            if (d < R * 0.76) return null;
            var s = salida || { x: e.x + dx / d * (R + 1.2 * e.esc), z: e.z + dz / d * (R + 1.2 * e.esc), y: y0 };
            return { label: "Salir de la cúpula", btn: "🚪 Salir [E]", target: { x: s.x, y: s.y, z: s.z, yaw: Math.atan2(-dx, -dz) } };
          }
          var X = e.x + dx / d * R * 0.82, Z = e.z + dz / d * R * 0.82, dentro = { x: X, y: andar.piso(X, Z, y0 + R * 0.25), z: Z, yaw: Math.atan2(dx, dz) };
          salida = { x: x, y: y, z: z };
          return { label: "Jardín de la cúpula", btn: "🚪 Entrar [E]", target: dentro };
        }
        return null;
      };
      root.userData.libre = libreF;
      root.userData.altura = altura;
      root.userData.listo = mundo && mundo.listo;
      root.userData.fallo = mundo && mundo.fallo;
      root.userData.avance = mundo && mundo.avance;
      root.userData.agua = mundo && mundo.agua;
      root.userData.hondo = hondoF;
      root.userData.choque = mundo && mundo.choque;
  
      var mundoUpdate = mundo && typeof mundo.update === "function" ? mundo.update : null;
      root.userData.update = function (elapsed, dt, camara) {
        if (mundoUpdate) mundoUpdate(elapsed, dt, camara);
        var paso = Math.min(Number.isFinite(dt) && dt > 0 ? dt : 0.016, 0.05);
        var t = Number.isFinite(elapsed) ? elapsed : performance.now() * 0.001;
        uTiempo.value = t;
        if (camara) { camaraPos.x = camara.position.x; camaraPos.z = camara.position.z; }
        cuadro++;
        if (andar && cuadro % 90 === 0) acercarManadas();
        moverPersonaje(camara, paso);
  
        // humanos: movimiento CPU, pool animado cerca y instanciado el resto
        humanos.forEach(function (h) { moverHumano(h, paso); h.d = Math.hypot(h.x - camaraPos.x, h.z - camaraPos.z); });
        VARIANTES.forEach(function (v, vi) {
          var grupo = humanos.filter(function (h) { return h.v === vi; });
          if (pool[v]) {
            if (cuadro % 15 === 0) actualizarPool(v, grupo, ANIM_CERCA);
            pool[v].forEach(function (slot) {
              if (!slot.dueno) return;
              var h = slot.dueno;
              slot.obj.position.set(h.x, h.y, h.z);
              slot.obj.rotation.set(0, h.yaw, 0);
              var estado = h.andando ? "Walk" : "Idle";
              if (slot.estado !== estado) {
                var nuevo = slot.acts[estado] || slot.principal;
                if (slot.actual) slot.actual.fadeOut(0.2);
                nuevo.reset().fadeIn(0.2).play();
                slot.actual = nuevo; slot.estado = estado;
              }
              slot.mixer.update(paso);
            });
          }
          var im = lodHumano[v];
          if (im) {
            grupo.forEach(function (h, i) {
              var enPool = !!h.enPool;
              var visible = h.d < VISTA.humano && !enPool;
              im.setMatrixAt(i, visible ? matriz(h.x, h.y, h.z, h.yaw) : mZero);
            });
            im.count = grupo.length;
            im.instanceMatrix.needsUpdate = true;
          }
        });
  
        // fauna: CPU por actor, pool animado para el mas cercano, instanciado para el resto
        Object.keys(ESPECIES).forEach(function (k) {
          var lista = especies[k];
          lista.forEach(function (a) {
            moverAnimal(a, paso, t);
            a.d = Math.hypot(a.x - camaraPos.x, a.z - camaraPos.z);
          });
          if (pool[k]) {
            if (cuadro % 15 === 0) actualizarPool(k, lista, ANIM_MEDIA);
            pool[k].forEach(function (slot) {
              if (!slot.dueno) return;
              var a = slot.dueno;
              slot.obj.position.set(a.x, a.y, a.z);
              slot.obj.rotation.set(0, a.yaw, 0);
              // paso completo por debajo de 60 m; cadencia reducida (1 de cada 4) entre 60 y 120 m
              if (a.d < ANIM_CERCA) slot.mixer.update(paso);
              else if (cuadro % 4 === 0) slot.mixer.update(paso * 4);
              if (!slot.principal.isRunning()) slot.principal.reset().play();
            });
          }
          var im = lodAnimal[k];
          if (im) {
            lista.forEach(function (a, i) {
              var visible = a.d < ESPECIES[k].vista && !a.enPool;
              im.setMatrixAt(i, visible ? matriz(a.x, a.y, a.z, a.yaw) : mZero);
            });
            im.instanceMatrix.needsUpdate = true;
          }
        });
  
        // vehiculos
        orugas.forEach(function (r) {
          if (!r.obj) return;
          moverVehiculo(r, paso, VEL_ORUGA);
          r.obj.position.set(r.x, altura(r.x, r.z), r.z);
          r.obj.rotation.set(0, r.yaw, 0);
        });
        barcos.forEach(function (r) {
          if (!r.obj) return;
          moverVehiculo(r, paso, VEL_BARCO);
          r.obj.position.set(r.x, AGUA + 0.12, r.z);
          r.obj.rotation.set(0, r.yaw, 0);
        });
        naves.forEach(function (nv) {
          if (!nv.obj) return;
          var a = t * VEL_NAVE / nv.R + nv.fase;
          var x = nv.cx + Math.cos(a) * nv.R, z = nv.cz + Math.sin(a) * nv.R;
          nv.obj.position.set(x, nv.alt + Math.sin(t * 0.5 + nv.fase) * 3, z);
          nv.obj.rotation.set(0, Math.atan2(-Math.sin(a), Math.cos(a)), 0.28); // inclinada hacia dentro del giro
        });
      };
  
      return group;
    };
  }
  window.PlanetCivilizations["gliese-163-d"] = fabricar(null);
  // Sgr A* Glacies: mismo mundo; el disco del agujero negro de Sagitario A* (skyPos de universo_data.js) en el cielo
  window.PlanetCivilizations["sgr-a-glacies"] = fabricar([0.18, 0.34, -0.92]);
})();
