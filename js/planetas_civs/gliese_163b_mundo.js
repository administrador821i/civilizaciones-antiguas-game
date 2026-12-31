/**
 * Gliese 163 b: mundo volcánico. El terreno sale de altura.f32 (rejilla de alturas) y la lava de lava.glb,
 * ambos generados por blender_scripts/gliese_163b/exportar_juego.py desde la escena de Blender.
 * Lo usan universo.js (precargar, altura) y civ_gliese_163b_kit.js (cargarLava).
 */
(function () {
  "use strict";
  var BASE = "assets/blender/gliese_163b/";
  var M = null, H = null, listo = false, fallido = false, cargando = null;

  function precargar() {
    if (cargando) return cargando;
    cargando = fetch(BASE + "altura.json").then(function (r) { return r.json(); }).then(function (m) {
      M = m;
      return fetch(BASE + "altura.f32").then(function (r) { return r.arrayBuffer(); }).then(function (b) {
        H = new Float32Array(b); listo = true;
      });
    }).catch(function (e) { fallido = true; console.warn("[gliese_163b] no se pudo cargar el terreno", e); });
    return cargando;
  }

  // interpolación bilineal; fuera de la región se queda en el borde
  function altura(x, z) {
    if (!listo) return 0;
    var gx = Math.min(M.nx - 1.001, Math.max(0, (x - M.xmin) / M.celda));
    var gz = Math.min(M.nz - 1.001, Math.max(0, (z - M.zmin) / M.celda));
    var i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, k = j * M.nx + i;
    var a = H[k], b = H[k + 1], c = H[k + M.nx], d = H[k + M.nx + 1];
    return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;
  }

  function cargarLava(THREE, grupo) {
    var mat = new THREE.MeshStandardMaterial({ color: 0x2a0a04, emissive: 0xff4a10, emissiveIntensity: 1.6, roughness: 0.6 });
    new THREE.GLTFLoader().load(BASE + "lava.glb", function (g) {
      g.scene.traverse(function (o) { if (o.isMesh) o.material = mat; });
      grupo.add(g.scene);
    }, undefined, function () { console.warn("[gliese_163b] falta lava.glb"); });
  }

  // Hooks del vuelo continuo (js/vuelo_continuo.js). Sin agua ni colisiones con la lava por ahora.
  // shortcut: sin agua, sin choque con lava y sin hondo; añadir al probar el aterrizaje en la lava
  function mundo() {
    return {
      update: function () {},
      listo: function () { return listo; },
      fallo: function () { return fallido; },
      avance: function () { return listo ? 1 : 0; },
      altura: altura,
      agua: -1e6,
      hondo: function () { return -10; }, // seco: vuelo_continuo.claro() exige < -1.5 para dar un sitio por seco
      libre: function () { return true; },
      choque: function () { return null; }
    };
  }

  window.Gliese163B = { precargar: precargar, altura: altura, cargarLava: cargarLava, listo: function () { return listo; }, mundo: mundo };
})();
