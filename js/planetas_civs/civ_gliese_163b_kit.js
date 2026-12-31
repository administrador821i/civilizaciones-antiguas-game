/**
 * Módulo Planeta: Gliese 163 b (`gliese-163-b`). Pone la lava; el terreno lo da gliese_163b_mundo.js (universo.js terrainY).
 */
(function () {
  "use strict";
  window.PlanetCivilizations = window.PlanetCivilizations || {};
  window.PlanetCivilizations["gliese-163-b"] = function (root, THREE) {
    if (!window.Gliese163B) { console.warn("[gliese_163b] falta gliese_163b_mundo.js"); return; }
    root.userData = window.Gliese163B.mundo(); // el vuelo y la superficie leen los hooks de aquí
    window.Gliese163B.precargar().then(function () { window.Gliese163B.cargarLava(THREE, root); });
  };
})();
