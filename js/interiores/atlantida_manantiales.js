/* Manantiales Sagrados de la Atlántida: baños cubiertos alrededor de dos manantiales, uno cálido y otro frío.
 * Se recorre a pie desde la entrada hasta la galería del fondo. Marco propio: suelo a y = 0, entrada al sur (z +).
 * x: este (+) a oeste (-); z: sur (+) a norte (-). */
(function () {
  "use strict";
  if (!window.Interiores) return;

  var CALIDO = [-4, 0, -2], FRIO = [4, 0, -2], RADIO = 2.2;   // centros y radio de las dos piscinas (m)

  function construir(k) {
    var T = k.THREE, escena = k.escena, cal = new k.Acopio(2.4), metal = new k.Acopio(1.6), lamparas = [];
    escena.background = new T.Color(0x9fd6e8);
    escena.add(new T.AmbientLight(0xfff2dc, 0.5));

    // Sala: suelo, cuatro muros y bóveda; la puerta del sur deja un hueco de 3 m
    cal.caja(-8, 8, -0.4, 0, -8, 8, 0.85);
    cal.caja(-8.4, -8, 0, 4.4, -8, 8, 0.8);
    cal.caja(8, 8.4, 0, 4.4, -8, 8, 0.8);
    cal.caja(-8, 8, 0, 4.4, -8.4, -8, 0.8);
    cal.caja(-8, -1.5, 0, 4.4, 8, 8.4, 0.8);
    cal.caja(1.5, 8, 0, 4.4, 8, 8.4, 0.8);
    cal.caja(-1.5, 1.5, 3.2, 4.4, 8, 8.4, 0.8);
    cal.caja(-8, 8, 4.4, 4.9, -8, 8, 0.75);

    // Brocales de las dos piscinas
    [CALIDO, FRIO].forEach(function (c) {
      var x = c[0], z = c[2], R = RADIO, E = RADIO + 0.4;   // cuatro lados del brocal, con la piscina abierta dentro
      cal.caja(x - E, x + E, 0, 0.4, z - E, z - R, 0.9); cal.caja(x - E, x + E, 0, 0.4, z + R, z + E, 0.9);
      cal.caja(x - E, x - R, 0, 0.4, z - R, z + R, 0.9); cal.caja(x + R, x + E, 0, 0.4, z - R, z + R, 0.9);
    });
    escena.add(cal.malla(k.piedra("caliza")));
    escena.add(metal.malla(new T.MeshStandardMaterial({ color: 0xd9824a, metalness: 0.6, roughness: 0.35 })));

    // Agua: cálida (turquesa tibia) y fría (azul profundo)
    [[CALIDO, 0x3fd0c4], [FRIO, 0x2a72b8]].forEach(function (w) {
      var agua = new T.Mesh(new T.CircleGeometry(RADIO, 40), new T.MeshStandardMaterial({ color: w[1], roughness: 0.08, transparent: true, opacity: 0.85 }));
      agua.rotation.x = -Math.PI / 2; agua.position.set(w[0][0], 0.12, w[0][2]); escena.add(agua);
    });

    lamparas.push({ p: [0, 4.0, 0], i: 5, r: 14, c: 0xffe2b0 }, { p: [-4, 3.2, -2], i: 2.5, r: 8, c: 0xffd08a }, { p: [4, 3.2, -2], i: 2.5, r: 8, c: 0xbfe6ff });
    return { lamparas: lamparas };
  }

  window.Interiores.registrar({
    id: "manantiales_atlante", civ: "atlantis", nombre: "Baños de los manantiales", monumentos: ["Manantiales Sagrados (Cálido y Frío)"], paso: 2.2, construir: construir,
    puntos: [
      { p: [0, 0, 7], mira: [0, 1.6, 0], nombre: "La entrada de los baños", texto: "Dos manantiales brotan en la colina central: uno de agua caliente y otro helado. Los canales los llevan a estos baños cubiertos." },
      { p: [0, 0, 3.5] },
      { p: [-4, 0, 3.5], mira: [-4, 0.6, -2], nombre: "El manantial cálido", texto: "El agua sube tibia y turquesa. Sobre el brocal se ve el vapor que sale por la mañana." },
      { p: [4, 0, 3.5], mira: [4, 0.6, -2], nombre: "El manantial frío", texto: "Al otro lado, el agua helada es de un azul profundo. Los atlantes la usaban para despertar tras el baño caliente." },
      { p: [0, 0, -5], mira: [0, 1.6, -9], nombre: "El fondo de la sala", texto: "Desde aquí se cierran los dos caminos de agua. La sala queda en penumbra y solo entra luz por la puerta." }
    ]
  });
})();
