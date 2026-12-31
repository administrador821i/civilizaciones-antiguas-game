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

  var TIEMPO = { value: 0 }; // lo mueve tick() desde el bucle de cada fotograma
  function cargarLava(THREE, grupo) {
    var mat = new THREE.MeshStandardMaterial({ color: 0x140704, roughness: 0.85 });
    // costra oscura y grietas incandescentes que se desplazan (sin mapas nuevos)
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.uT = TIEMPO;
      sh.vertexShader = "varying vec3 vM;\nvarying vec3 vNM;\n" + sh.vertexShader.replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\n  vM = (modelMatrix * vec4(transformed, 1.0)).xyz; vNM = normalize(mat3(modelMatrix) * objectNormal);");
      sh.fragmentShader = "uniform float uT;\nvarying vec3 vM;\nvarying vec3 vNM;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\n  float g = sin(vM.x * 0.11 + uT * 0.5) * cos(vM.z * 0.09 - uT * 0.35) + 0.5 * sin((vM.x - vM.z) * 0.27 + uT * 0.9);\n" +
        "  float grieta = smoothstep(0.42, 0.0, abs(g));\n  float nucleo = pow(grieta, 4.0);\n" +
        "  totalEmissiveRadiance = mix(vec3(0.16, 0.04, 0.02), vec3(1.0, 0.36, 0.05), grieta) * (0.14 + 2.4 * grieta) + vec3(1.0, 0.85, 0.3) * nucleo * 1.4;\n" +
        "  totalEmissiveRadiance *= mix(0.12, 1.0, smoothstep(0.3, 0.8, abs(normalize(vNM).y))); // cortes verticales del río: se apagan para que la orilla no sea una línea recta");
    };
    new THREE.GLTFLoader().load(BASE + "lava.glb", function (g) {
      g.scene.updateMatrixWorld(true);
      g.scene.traverse(function (o) {
        if (!o.isMesh) return;
        o.material = mat;
        // nada flotando: fuera de la rejilla, o con la base más de 4 m sobre el terreno que tiene debajo
        var caja = new THREE.Box3().setFromObject(o), c = caja.getCenter(new THREE.Vector3());
        if (Math.abs(c.x) > 1020 || c.z < -4080 || c.z > -10 || caja.min.y - altura(c.x, c.z) > 4) o.visible = false;
      });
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

  function tick(t) { TIEMPO.value = t; }

  window.Gliese163B = { precargar: precargar, altura: altura, cargarLava: cargarLava, tick: tick, listo: function () { return listo; }, mundo: mundo };
})();
