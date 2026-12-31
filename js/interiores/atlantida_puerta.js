/* Puerta de oricalco de la Atlántida: el paso de la muralla de plata y estaño (anillo medio, R ≈ 55) entre dos torres gemelas.
 * Se recorre a pie desde dentro del anillo hasta el borde del canal. Mismo marco que la ciudad: y = 0 es el nivel de la tierra.
 * x: este (+) a oeste (-); z: sur (+) a norte (-). */
(function () {
  "use strict";
  if (!window.Interiores) return;

  var PASO = 7.4, TORRE = 10.2, Z0 = 52.9, Z1 = 55.6, MURO = [54.4, 55.9];  // hueco del paso y torres (m)

  function construir(k) {
    var T = k.THREE, escena = k.escena, cal = new k.Acopio(2.4), metal = new k.Acopio(1.6);
    escena.background = new T.Color(0x9fcbe0);
    escena.add(new T.AmbientLight(0xffe7c2, 0.55));
    var sol = new T.DirectionalLight(0xfff0d0, 1.1); sol.position.set(-30, 60, 40); escena.add(sol);

    // Anillo de tierra (suelo a y = 0) y muro con su paso
    cal.caja(-18, 18, -0.6, 0, 38, 62, 0.9);
    cal.caja(-18, -PASO, 0, 4.4, MURO[0], MURO[1], 0.85);
    cal.caja(PASO, 18, 0, 4.4, MURO[0], MURO[1], 0.85);
    cal.caja(-PASO, PASO, 4.4, 6.2, MURO[0], MURO[1], 0.8);   // dintel del paso
    // Torres gemelas a cada lado del paso, con revestimiento de oricalco en la cima
    [[PASO, TORRE], [-TORRE, -PASO]].forEach(function (t) {
      cal.caja(t[0], t[1], 0, 8.6, Z0, Z1, 0.9);
      metal.caja(t[0] - 0.1, t[1] + 0.1, 8.6, 9.2, Z0 - 0.1, Z1 + 0.1, 1.0);
    });
    escena.add(cal.malla(k.piedra("caliza")));
    escena.add(metal.malla(new T.MeshStandardMaterial({ color: 0xd9824a, metalness: 0.7, roughness: 0.32 })));

    var luz = new T.PointLight(0xffc690, 0, 18, 1.6); luz.position.set(0, 5.5, 54); escena.add(luz);
    return { luces: [luz] };
  }

  window.Interiores.registrar({
    id: "puerta_oricalco", civ: "atlantis", nombre: "Puerta de oricalco", monumentos: ["Torres y Puertas de Oricalco"], paso: 2.0, construir: construir,
    puntos: [
      { p: [0, 0, 43], mira: [0, 2, 60], nombre: "El anillo de plata", texto: "Dentro del muro de plata y estaño, el paseo de ronda queda a la altura de la tierra. Las casas con pórtico se ven a la izquierda." },
      { p: [0, 0, 50] },
      { p: [0, 0, 55.2], mira: [0, 3.5, 62], nombre: "La puerta de oricalco", texto: "Dos torres gemelas flanquean el paso de quince metros. Sus remates de oricalco brillan como fuego cuando da el sol." },
      { p: [0, 0, 58.5], mira: [0, 1.5, 80], nombre: "Hacia el canal", texto: "Más allá del paso está el canal que separa este anillo del siguiente. Desde aquí se ve la muralla exterior." }
    ]
  });
})();
