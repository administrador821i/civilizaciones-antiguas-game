/* Interior de la Gran Pirámide de Keops, a escala real (cotas de Petrie, redondeadas):
 * entrada, corredores descendente y ascendente, Cámara de la Reina, Gran Galería, antecámara y Cámara del Rey.
 * x: este (-) a oeste (+); z: norte (+) a sur (-); y: altura sobre la base. */
(function () {
  "use strict";
  if (!window.Interiores) return;

  var ANCHO = 1.05, ALTO = 1.34;              // corredores bajos: 1,20 m en perpendicular
  var E = [0, 16.5, 0], J = [0, 4, -25], K = [0, 4, -27.4];  // entrada y cruce de corredores
  var G0 = [0, 21.2, -62.7];                  // pie de la Gran Galería
  var PEND = 20.5 / 41.9, zCorte = G0[2] - 5, zPaso = G0[2] - 40.4, zFin = zPaso - 1.57;
  var suelo = function (z) { return G0[1] + (G0[2] - z) * PEND; };
  var yRey = suelo(zPaso) + 0.9;              // el gran escalón
  var zA0 = zFin - 1.32, zA1 = zA0 - 2.96, zR1 = zA1 - 2.55, zR0 = zR1 - 5.23; // antecámara y Cámara del Rey
  var zQ1 = G0[2] - 38.7, zQ0 = zQ1 - 5.23, yQ = G0[1];
  var AG = 1.0;                                // ojos al ir agachado

  function construir(k) {
    var T = k.THREE, v3 = k.v3, cal = new k.Acopio(2.4), gra = new k.Acopio(1.0), mad = new k.Acopio(1.6), osc = new k.Acopio(1.0);
    var lamparas = [], llamas = [], escena = k.escena, X = k.X, Y = k.Y, Z = k.Z, menosX = v3(-1, 0, 0), menosZ = v3(0, 0, -1);
    escena.background = new T.Color(0x000000);
    escena.add(new T.AmbientLight(0xffdcb8, 0.42));

    // Corredor descendente, cruce y corredor ascendente
    cal.tunel(E, J, ANCHO, ALTO, { alto: 0.67, largo: 1.6, ao: 0.25 });
    cal.sala(-0.85, 0.85, 4, 6.3, K[2], J[2], { alto: 0.75, largo: 1.0, huecos: { n: [[-ANCHO / 2, ANCHO / 2, 4, 4 + ALTO]], s: [[-ANCHO / 2, ANCHO / 2, 4, 4 + ALTO]] } });
    cal.tunel(K, G0, ANCHO, ALTO, { alto: 0.67, largo: 1.6, ao: 0.25 });

    // Gran Galería: banquetas, muro y siete hiladas en voladizo
    var Lz = G0[2] - zFin, t = v3(0, PEND, -1), L = t.length() * Lz; t.normalize();
    var top = 2.4 + 7 * 0.87;
    [-1, 1].forEach(function (s) {
      var pared = function (x, y, alto, op) { // paño inclinado que mira hacia el eje
        if (s < 0) cal.muro(v3(-x, G0[1] + y, G0[2]), t, Y, L, alto, op);
        else cal.muro(v3(x, suelo(zFin) + y, zFin), t.clone().negate(), Y, L, alto, op);
      };
      pared(ANCHO / 2, -2.6, 3.2, { alto: 0.8, largo: 1.8, ao: 0, luz: 0.8 });
      pared(1.03, 0.6, 1.8, { alto: 0.9, largo: 1.7, ao: 0.35 });
      for (var h = 0; h < 7; h++) {
        var x = 1.03 - (h + 1) * 0.072;
        pared(x, 2.4 + h * 0.87, 0.87, { alto: 0.87, largo: 1.5, ao: 0.3 });
        var p = v3(s * (x + 0.072), G0[1] + 2.4 + h * 0.87, G0[2]); // cara inferior del voladizo
        if (s < 0) cal.muro(p, t, X, L, 0.072, { alto: 0.072, largo: 9, ao: 0, luz: 0.35, bisel: 0.004 });
        else cal.muro(p.clone().add(v3(-0.072, 0, 0)), t, X, L, 0.072, { alto: 0.072, largo: 9, ao: 0, luz: 0.35, bisel: 0.004 });
      }
      cal.muro(v3(s < 0 ? -1.03 : ANCHO / 2, G0[1] + 0.6, G0[2]), X, t, 0.505, L, { alto: 1.8, largo: 0.6, ao: 0 }); // banqueta
    });
    cal.muro(v3(-0.55, G0[1] + top, G0[2]), t, X, L, 1.1, { alto: 1.1, largo: 1.25, ao: 0, luz: 0.7 });
    var hueco = (G0[2] - zCorte) * t.length() / Math.abs(t.z);
    cal.muro(v3(-ANCHO / 2, suelo(zCorte), zCorte), X, t, ANCHO, L - hueco, { alto: 1.4, largo: ANCHO, ao: 0, luz: 0.85 });
    cal.muro(v3(-ANCHO / 2, yQ, zCorte), Z, X, G0[2] - zCorte, ANCHO, { alto: ANCHO, largo: 1.4, ao: 0, luz: 0.8 });
    cal.muro(v3(-ANCHO / 2, yQ, zCorte), X, Y, ANCHO, suelo(zCorte) - yQ, { ao: 0, huecos: [[0, ANCHO, 0, 1.2]] });
    cal.muro(v3(1.04, yQ, G0[2]), menosX, Y, 2.08, top + 0.2, { alto: 0.87, huecos: [[1.04 - ANCHO / 2, 1.04 + ANCHO / 2, 0, ALTO]] });
    cal.caja(-1.03, 1.03, suelo(zPaso) - 0.4, yRey, zFin, zPaso, 0.95);
    cal.muro(v3(-1.04, yRey, zFin), X, Y, 2.08, top + 0.3, { alto: 0.87, huecos: [[1.04 - ANCHO / 2, 1.04 + ANCHO / 2, 0, 1.12]] });

    // Cámara de la Reina: techo a dos aguas y nicho en el muro este
    cal.tunel([0, yQ, zCorte], [0, yQ, zQ1], ANCHO, 1.2, { alto: 0.6, largo: 1.6, ao: 0.25 });
    var x0 = -0.62, x1 = 5.13, zN = (zQ0 + zQ1) / 2;
    cal.sala(x0, x1, yQ, yQ + 6.3, zQ0, zQ1, { alto: 0.78, largo: 1.5, ao: 0.7, techo: false, huecos: { n: [[-ANCHO / 2, ANCHO / 2, yQ, yQ + 1.2]], e: [[zN - 0.78, zN + 0.78, yQ, yQ + 1.7], [zN - 0.55, zN + 0.55, yQ + 1.7, yQ + 3.2], [zN - 0.3, zN + 0.3, yQ + 3.2, yQ + 4.6]] } });
    [[0.78, 0, 1.7], [0.55, 1.7, 3.2], [0.3, 3.2, 4.6]].forEach(function (q) {
      cal.sala(x0 - 1.04, x0, yQ + q[1], yQ + q[2], zN - q[0], zN + q[0], { alto: 0.75, largo: 1.1, suelo: q[1] === 0, huecos: { o: [[zN - q[0], zN + q[0], yQ + q[1], yQ + q[2]]] } });
    });
    var ag = v3(0, 1.56, 2.615), La = ag.length(); ag.normalize();
    cal.muro(v3(x0, yQ + 4.7, zQ0), X, ag, x1 - x0, La, { alto: La, largo: 1.2, ao: 0.5, luz: 0.85 });
    var ag2 = v3(0, 1.56, -2.615).normalize();
    cal.muro(v3(x1, yQ + 4.7, zQ1), menosX, ag2, x1 - x0, La, { alto: La, largo: 1.2, ao: 0.5, luz: 0.85 });

    // Antecámara y Cámara del Rey: granito de Asuán
    gra.tunel([0, yRey, zFin], [0, yRey, zA0], ANCHO, 1.12, { alto: 1.12, largo: 1.4, ao: 0.25 });
    gra.sala(-0.55, 1.1, yRey, yRey + 3.8, zA1, zA0, { alto: 1.0, largo: 1.4, huecos: { n: [[-ANCHO / 2, ANCHO / 2, yRey, yRey + 1.12]], s: [[-ANCHO / 2, ANCHO / 2, yRey, yRey + 1.12]] } });
    gra.caja(-0.55, 1.1, yRey + 1.25, yRey + 2.5, zA0 - 0.75, zA0 - 0.35, 0.95); // la «hoja de granito»
    [0, 1, 2].forEach(function (i) { var z = zA0 - 1.1 - i * 0.62; gra.caja(0.98, 1.1, yRey, yRey + 2.8, z - 0.1, z, 0.9); }); // guías de los rastrillos
    gra.tunel([0, yRey, zA1], [0, yRey, zR1], ANCHO, 1.12, { alto: 1.12, largo: 1.5, ao: 0.25 });
    var r0 = -0.62, r1 = r0 + 10.47;
    gra.sala(r0, r1, yRey, yRey + 5.82, zR0, zR1, { alto: 1.164, largo: 1.9, ao: 0.9, losa: 1.163, huecos: {
      n: [[-ANCHO / 2, ANCHO / 2, yRey, yRey + 1.12], [2.4, 2.62, yRey + 0.95, yRey + 1.1]], s: [[2.4, 2.62, yRey + 0.95, yRey + 1.1]] } });
    // Sarcófago: caja de una pieza con la tapa corrida
    var sx = r1 - 2.35, sz = zR0 + 2.6, g = 0.15;
    osc.caja(sx, sx + 0.98, yRey, yRey + 0.2, sz - 1.14, sz + 1.14, 1);
    osc.caja(sx, sx + g, yRey, yRey + 1.05, sz - 1.14, sz + 1.14, 1); osc.caja(sx + 0.98 - g, sx + 0.98, yRey, yRey + 1.05, sz - 1.14, sz + 1.14, 1);
    osc.caja(sx, sx + 0.98, yRey, yRey + 1.05, sz - 1.14, sz - 1.14 + g, 1); osc.caja(sx, sx + 0.98, yRey, yRey + 1.05, sz + 1.14 - g, sz + 1.14, 1);
    osc.caja(sx + 0.02, sx + 1.0, yRey + 1.052, yRey + 1.25, sz - 1.75, sz + 0.5, 1.05);

    // Ajuar: cofres y vasijas
    [[r0 + 1.9, zR0 + 0.5, 0.9], [r0 + 3.1, zR0 + 0.45, 0.7], [r1 - 0.7, zR1 - 0.9, 0.8]].forEach(function (c) {
      mad.caja(c[0] - c[2] / 2, c[0] + c[2] / 2, yRey + 0.06, yRey + 0.5, c[1] - 0.24, c[1] + 0.24, 0.8);
      mad.caja(c[0] - c[2] / 2 - 0.03, c[0] + c[2] / 2 + 0.03, yRey + 0.5, yRey + 0.56, c[1] - 0.27, c[1] + 0.27, 1);
    });
    var barro = new T.MeshStandardMaterial({ color: 0xa8623c, roughness: 0.8 });
    var perfil = [[0.02, 0], [0.09, 0.02], [0.17, 0.2], [0.19, 0.36], [0.13, 0.52], [0.075, 0.6], [0.1, 0.66], [0.07, 0.66]].map(function (q) { return new T.Vector2(q[0], q[1]); });
    var vasija = new T.InstancedMesh(new T.LatheGeometry(perfil, 20), barro, 9), M = new T.Matrix4();
    for (var i = 0; i < 9; i++) {
      var enRey = i < 6, e = 0.75 + k.azar() * 0.5;
      M.makeScale(e, e, e).setPosition(enRey ? r0 + 4.2 + i * 0.42 : x1 - 0.4 - (i - 6) * 0.45, enRey ? yRey : yQ, enRey ? zR0 + 0.35 + (i % 2) * 0.2 : zQ0 + 0.4);
      vasija.setMatrixAt(i, M);
    }
    escena.add(vasija);

    // Lámparas de aceite de barro
    var cuenco = new T.LatheGeometry([[0, 0], [0.06, 0], [0.11, 0.05], [0.1, 0.055], [0.05, 0.02], [0, 0.02]].map(function (q) { return new T.Vector2(q[0], q[1]); }), 14);
    function lampara(x, y, z, i) {
      var m = new T.Mesh(cuenco, barro); m.position.set(x, y, z); escena.add(m);
      var f = k.llama(x, y + 0.03, z, 0.2); escena.add(f); llamas.push(f);
      lamparas.push({ p: [x, y + 0.14, z], i: (i || 2.2) * 1.5, r: 16 });
    }
    lampara(0.65, 4, J[2] - 0.35); lampara(-0.65, 4, K[2] + 0.35);
    [0.25, 0.5, 0.75].forEach(function (f) {
      lampara(0.42, E[1] + (J[1] - E[1]) * f, J[2] * f, 0.9);
      lampara(-0.42, K[1] + (G0[1] - K[1]) * f, K[2] + (G0[2] - K[2]) * f, 0.9);
      lampara(0.42, yQ, zCorte + (zQ1 - zCorte) * f, 0.9);
    });
    for (var n = 0; n < 9; n++) { var z = G0[2] - 1.2 - n * 4.7; lampara(n % 2 ? 0.92 : -0.92, suelo(z) + 0.6, z, 4.2); }
    lampara(-0.9, yRey, zFin + 0.2, 2.6); lampara(0.9, yRey, zFin + 0.2, 2.6);
    lampara(0.85, yRey, zA0 - 2.6, 1.8);
    lampara(x1 - 0.35, yQ, zQ1 - 0.35, 4); lampara(x0 + 0.3, yQ, zQ0 + 0.3, 4); lampara(x0 - 0.5, yQ, zN + 0.6, 1.4);
    lampara(r0 + 0.3, yRey, zR0 + 0.3, 7); lampara(r1 - 0.35, yRey, zR0 + 0.35, 7); lampara(sx - 0.7, yRey, zR1 - 0.3, 7); lampara(r0 + 4, yRey, zR1 - 0.3, 7);

    // Exterior de la entrada: cara norte revestida, plataforma y cielo. Sin luces: el sol va pintado, para que no se cuele dentro.
    var fuera = new k.Acopio(2.4), sube = v3(0, 1.272, -1).normalize(), alturaBoca = ALTO / (1 + 0.5 / 1.272) / sube.y;
    fuera.muro(v3(-30, 16.5 - 16.5, 16.5 / 1.272), X, sube, 60, 70, { alto: 1.25, largo: 2.2, ao: 0, bisel: 0.02, huecos: [[30 - ANCHO / 2, 30 + ANCHO / 2, 16.5 / sube.y, 16.5 / sube.y + alturaBoca]] });
    var sol = new T.MeshBasicMaterial({ map: k.textura("caliza", true), vertexColors: true, color: 0xfff0d8 });
    escena.add(fuera.malla(sol));
    var tabla = new k.Acopio(1.6); tabla.caja(-1.6, 1.6, 16.35, 16.5, -0.02, 12, 0.9);
    escena.add(tabla.malla(new T.MeshBasicMaterial({ map: k.textura("madera", true), vertexColors: true, color: 0xe8d2b0 })));
    var cielo = new T.Mesh(new T.SphereGeometry(400, 24, 12), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false,
      vertexShader: "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: "varying vec3 d;void main(){float h=max(d.y,0.);vec3 c=mix(vec3(.86,.78,.62),vec3(.20,.42,.75),pow(h,.45));if(d.y<0.)c=mix(vec3(.80,.66,.44),vec3(.72,.57,.36),min(1.,-d.y*4.));gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
    escena.add(cielo);
    lamparas.push({ p: [0, 17.6, -0.4], i: 5, r: 9, c: 0xfff0d6 }); // claridad del día en la boca

    escena.add(cal.malla(k.piedra("caliza", { roughness: 0.88 })));
    escena.add(gra.malla(k.piedra("granito", { roughness: 0.42 })));
    escena.add(osc.malla(k.piedra("granito", { roughness: 0.3, color: 0x8a6a60 })));
    escena.add(mad.malla(k.piedra("madera", { roughness: 0.7 })));

    // La antorcha del visitante
    var antorcha = new T.PointLight(0xffd0a0, 1.5, 11, 1.1); escena.add(antorcha);
    return {
      lamparas: lamparas, llamas: llamas, exposicion: 1.15,
      tick: function (dt, t, cam, m, ps) {
        antorcha.position.set(m.x + Math.cos(ps.yaw) * 0.22, m.y + m.ojo * 0.95, m.z - Math.sin(ps.yaw) * 0.22);
        antorcha.intensity = (m.z > -1 ? 0 : 2.2) * (0.92 + 0.08 * Math.sin(t * 9) * Math.sin(t * 5.7));
        cielo.visible = m.z > -5; // desde dentro no hay cielo que pintar
        cielo.position.copy(cam.position);
      }
    };
  }

  window.Interiores.registrar({
    id: "piramide", civ: "egypt", nombre: "Gran Pirámide", monumentos: ["Gran Pirámide"], paso: 2.4, construir: construir,
    puntos: [
      { p: [0, 16.5, 9], mira: [0, 17.6, 0], nombre: "La entrada, en la cara norte", texto: "A unos 17 metros sobre la base se abre un hueco de poco más de un metro. Por aquí se bajaba al interior: después se cerraba y quedaba oculto tras el revestimiento de caliza de Tura." },
      { p: [0, 16.5, 1.2], ojo: 1.5 }, { p: [0, 16.5, -0.4], ojo: AG },
      { p: [0, 4, J[2]], ojo: AG }, { p: [0, 4, -26.2], ojo: 1.6, mira: [0, 5.1, -29], nombre: "El cruce de corredores", texto: "El corredor baja 28 metros con 26 grados de pendiente y solo 1,20 m de alto: hay que ir agachado. Aquí arranca el corredor ascendente, que se selló con grandes tapones de granito." },
      { p: K, ojo: AG }, { p: [0, G0[1], G0[2]], ojo: AG }, { p: [0, yQ, G0[2] - 0.9] },
      { p: [0, yQ, G0[2] - 1.6], mira: [0, yQ + 4.4, G0[2] - 14], nombre: "Al pie de la Gran Galería", texto: "El techo se dispara de 1,20 a 8,6 metros. Las siete hiladas altas avanzan unos 7 centímetros cada una hasta casi tocarse. Enfrente, a ras de suelo, sigue el pasillo a la Cámara de la Reina." },
      { p: [0, yQ, zCorte + 0.9], ojo: 1.3 }, { p: [0, yQ, zCorte], ojo: 0.95 }, { p: [0, yQ, zQ1], ojo: 0.95 }, { p: [0.4, yQ, zQ1 - 1] },
      { p: [3.2, yQ, zN(0.4)], mira: [-0.9, yQ + 1.9, zN(0)], nombre: "Cámara de la Reina", texto: "El nombre se lo pusieron siglos después: no hay prueba de que enterraran aquí a ninguna reina. Techo a dos aguas de caliza y un nicho escalonado de más de 4 metros en el muro este, de uso discutido." },
      { p: [0.4, yQ, zQ1 - 1] }, { p: [0, yQ, zQ1], ojo: 0.95 }, { p: [0, yQ, zCorte], ojo: 0.95 }, { p: [0, yQ, zCorte + 0.9], ojo: 1.3 }, { p: [0, yQ, G0[2] - 1.0] },
      { p: [0.76, suelo(G0[2] - 1.5) + 0.6, G0[2] - 1.5] }, { p: [0.76, suelo(zCorte - 0.4) + 0.6, zCorte - 0.4] }, { p: [0, suelo(zCorte - 1.6), zCorte - 1.6] },
      { p: [0, suelo(G0[2] - 20), G0[2] - 20], mira: [0, suelo(G0[2] - 34) + 2.2, G0[2] - 34], nombre: "La Gran Galería", texto: "Casi 47 metros de subida entre muros de caliza pulida. En las banquetas laterales hay huecos tallados a intervalos regulares, quizá para sujetar los bloques de granito que cerrarían el paso." },
      { p: [0, suelo(zPaso + 0.6), zPaso + 0.6] }, { p: [0, yRey, zPaso - 0.4] },
      { p: [0, yRey, zFin + 0.5], ojo: 1.4 }, { p: [0, yRey, zFin], ojo: 0.9 }, { p: [0, yRey, zA0], ojo: 0.9 }, { p: [0, yRey, zA0 - 0.95], ojo: 0.95 },
      { p: [0.1, yRey, zA0 - 2.45], mira: [0.45, yRey + 1.75, zA0 - 0.6], nombre: "La antecámara", texto: "Desde aquí todo es granito rojo de Asuán, traído por el Nilo desde unos 800 kilómetros. Las ranuras de los muros guiaban tres losas que caían como rastrillos para sellar la cámara." },
      { p: [0, yRey, zA1 + 0.4], ojo: 1.2 }, { p: [0, yRey, zA1], ojo: 0.9 }, { p: [0, yRey, zR1], ojo: 0.9 }, { p: [0.4, yRey, zR1 - 1.2] },
      { p: [2.6, yRey, zR1 - 2.3], mira: [8.0, yRey + 1.1, zR0 + 0.9], nombre: "Cámara del Rey", texto: "10,47 por 5,23 metros, a 43 metros de altura, con nueve losas en el techo de decenas de toneladas. El sarcófago de Keops es más ancho que el pasillo de entrada: lo colocaron antes de cerrar la cámara. Cofres y vasijas son una recreación: no se conserva el ajuar." }
    ]
  });
  function zN(d) { return (zQ0 + zQ1) / 2 + d; }
})();
