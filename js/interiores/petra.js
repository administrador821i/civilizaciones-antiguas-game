/* Petra: dos entradas en primera persona, a escala aproximada (sin planos de partida):
 * la sala tras la fachada de Al-Khazneh y el teatro nabateo excavado en la roca.
 * Khazneh: la fachada mira a +z; y = 0 es el suelo de la sala. Teatro: el escenario mira a +z; y = 0 es la orquesta. */
(function () {
  "use strict";
  if (!window.Interiores) return;

  /* ---------- Al-Khazneh: sala principal y cámara del fondo ---------- */
  function khazneh(k) {
    var T = k.THREE, v3 = k.v3, escena = k.escena, roca = new k.Acopio(2.2), lamparas = [];
    escena.background = new T.Color(0x0c0907);
    escena.add(new T.AmbientLight(0xffd2b0, 0.65));

    // Sala principal (x ±6, z ±6, altura 8,5) con la puerta en el frente y un vano hacia la cámara del fondo
    roca.sala(-6, 6, 0, 8.5, -6, 6, { alto: 1.2, largo: 2.4, ao: 0.5, luz: 0.9, huecos: { n: [[-1.3, 1.3, 0, 4.2]], s: [[-2.5, 2.5, 0, 5]] } });
    roca.sala(-4, 4, 0, 6, -12, -6, { alto: 1.2, largo: 2.4, ao: 0.5, luz: 0.85, huecos: { n: [[-2.5, 2.5, 0, 5]] } });
    roca.caja(-5.9, -5.0, 0, 0.5, -4, 4, 0.9); // bancos de piedra a lo largo de los muros
    roca.caja(5.0, 5.9, 0, 0.5, -4, 4, 0.9);
    escena.add(roca.malla(k.piedra("arena", { color: 0xe9a07e, roughness: 0.9 })));

    // Luz que entra por la puerta, con una mancha de sol en el suelo
    lamparas.push({ p: [0, 7.5, 4.5], i: 14, r: 18, c: 0xfff0d6 });
    lamparas.push({ p: [0, 6.5, -2], i: 6, r: 14 });
    lamparas.push({ p: [0, 4.5, -9], i: 5, r: 11 });
    var mancha = new T.Mesh(new T.PlaneGeometry(2.6, 5.2), new T.MeshBasicMaterial({ color: 0xffd8a0, transparent: true, opacity: 0.16, depthWrite: false, blending: T.AdditiveBlending }));
    mancha.rotation.x = -Math.PI / 2; mancha.position.set(0, 0.02, 1.4);
    escena.add(mancha);

    return { lamparas: lamparas, llamas: [], exposicion: 1.2 };
  }

  /* ---------- Teatro nabateo: gradas en semicírculo, orquesta y escena ---------- */
  function teatro(k) {
    var T = k.THREE, v3 = k.v3, escena = k.escena, API = k.API;
    var R0 = 9, DH = 0.42, DT = 0.9, NF = 36, SEG = 28, RMAX = R0 + NF * DT; // orquesta de 9 m; 36 gradas de 42 cm y 90 cm de huella
    var alzada = function (j) { return DH * (j + 1); };
    var P = function (r, y, f) { return v3(r * Math.sin(f), y, -r * Math.cos(f)); }; // f = 0 mira al fondo de la cavea
    var fs = [];
    for (var s = 0; s <= SEG; s++) fs.push(-Math.PI / 2 + Math.PI * s / SEG);

    // Gradas: huella (tread) y contrahuella (riser) por cada fila
    var gradas = new k.Acopio(1.2);
    for (var j = 0; j < NF; j++) {
      var r = R0 + j * DT, y = alzada(j), yAnt = j ? alzada(j - 1) : 0;
      for (var q = 0; q < SEG; q++) {
        var a = fs[q], b = fs[q + 1];
        var pt = [P(r, y, a), P(r, y, b), P(r + DT, y, b), P(r + DT, y, a)];
        gradas.cara(pt, pt.map(function (p) { return [p.x, p.z]; }), 1);
        var pr = [P(r, yAnt, a), P(r, yAnt, b), P(r, y, b), P(r, y, a)];
        gradas.cara(pr, pr.map(function (p) { return [p.x + p.z, p.y]; }), 0.8);
      }
    }
    escena.add(gradas.malla(k.piedra("caliza", { color: 0xe7a382, roughness: 0.86, side: T.DoubleSide })));

    // Muro exterior de la roca detrás de las gradas
    var roca = new k.Acopio(2.2), Rw = RMAX + 0.6, Yt = alzada(NF - 1) + 3;
    for (var t = 0; t < SEG; t++) {
      var c = fs[t], d = fs[t + 1];
      roca.cara([P(Rw, 0, c), P(Rw, 0, d), P(Rw, Yt, d), P(Rw, Yt, c)], [[c, 0], [d, 0], [d, Yt], [c, Yt]].map(function (u) { return [u[0] * Rw, u[1]]; }), 0.7);
    }
    escena.add(roca.malla(k.piedra("arena", { color: 0xc98868, roughness: 0.92, side: T.DoubleSide })));

    // Orquesta: semicírculo llano al pie de las gradas
    var fOrq = new T.CircleGeometry(R0, 48, 0, Math.PI);
    fOrq.rotateX(-Math.PI / 2);
    var pOrq = fOrq.attributes.position, uvOrq = fOrq.attributes.uv, colOrq = new Float32Array(pOrq.count * 3).fill(1);
    for (var i = 0; i < pOrq.count; i++) uvOrq.setXY(i, pOrq.getX(i) / 3.2, pOrq.getZ(i) / 3.2);
    fOrq.setAttribute("color", new T.BufferAttribute(colOrq, 3));
    var orq = new T.Mesh(fOrq, k.piedra("arena", { color: 0xf0b48e, roughness: 0.9 }));
    orq.receiveShadow = true; escena.add(orq);

    // Escena: frente de columnas con tres puertas, a 6 metros del centro de la orquesta
    var fachada = new k.Acopio(2.0);
    fachada.muro(v3(12, 0, 6), v3(-1, 0, 0), v3(0, 1, 0), 24, 10, { alto: 1.2, largo: 2.4, ao: 0.4, huecos: [[15, 19, 0, 6], [10, 14, 0, 7.5], [5, 9, 0, 6]] });
    [-9.5, -5, 5, 9.5].forEach(function (x) { fachada.caja(x - 0.6, x + 0.6, 0, 9, 4.3, 6, 0.9); });
    fachada.caja(-12.4, 12.4, 9, 10.8, 4.0, 6.4, 0.9);
    var suelo = new k.Acopio(3.2);
    suelo.cara([v3(-12, 0, 0), v3(12, 0, 0), v3(12, 0, 8), v3(-12, 0, 8)], [[-12, 0], [12, 0], [12, 8], [-12, 8]], 0.9);
    var fondo = new k.Acopio(2.0); // lo que se ve por las puertas: el tras-escena, en sombra
    fondo.cara([v3(12, 0, 7.6), v3(-12, 0, 7.6), v3(-12, 10, 7.6), v3(12, 10, 7.6)], [[12, 0], [-12, 0], [-12, 10], [12, 10]], 0.8);
    escena.add(fondo.malla(k.piedra("granito", { color: 0x9a7262, roughness: 0.9, emissive: 0x4a2f24, emissiveIntensity: 1 })));
    escena.add(fachada.malla(k.piedra("caliza", { color: 0xf1d2b3, roughness: 0.8 })));
    escena.add(suelo.malla(k.piedra("arena", { color: 0xf0b48e, roughness: 0.9, side: T.DoubleSide })));

    // Cielo abierto y sol alto: el teatro está al aire libre
    var cielo = new T.Sky(); cielo.scale.setScalar(4500);
    var dir = new T.Vector3().setFromSphericalCoords(1, 52 * Math.PI / 180, 30 * Math.PI / 180), u = cielo.material.uniforms;
    u.turbidity.value = 3; u.rayleigh.value = 1.2; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8;
    u.sunPosition.value.copy(dir).multiplyScalar(400000);
    var solo = new T.Scene(); solo.add(cielo);
    var env = API.pmrem.fromScene(solo, 0, 1, 10000);
    escena.add(cielo);
    var sol = new T.DirectionalLight(0xfff1d8, 2.9);
    sol.position.copy(dir).multiplyScalar(120);
    escena.add(sol);
    escena.add(new T.HemisphereLight(0xcfe6ff, 0xc89a70, 0.6));

    return {
      lamparas: [], llamas: [], exposicion: 0.9,
      cerrar: function () { env.dispose(); },
      tick: function (dt, t, cam) { cielo.position.copy(cam.position); }
    };
  }

  /* Recorridos: la cámara sigue el raíl; «Seguir» avanza de parada en parada */
  window.Interiores.registrar({
    id: "khazneh", civ: "petra", nombre: "Al-Khazneh", monumentos: ["El Tesoro (Al-Khazneh) Intacto", "Cámara Real Interior"], paso: 2.2, construir: khazneh,
    puntos: [
      { p: [0, 0, 7.6], mira: [0, 3.5, -6], nombre: "La puerta de la fachada", texto: "La fachada, de la roca rosa, tiene frontón partido, columnas corintias y el tholos con su urna. Los nabateos la cortaron de arriba abajo, sin levantar piedras. Se entra por una puerta a nivel del suelo." },
      { p: [0, 0, 4.2], mira: [0, 4, -6], nombre: "La sala de entrada", texto: "Una sala cuadrada tallada en la misma roca que la fachada. Los muros son lisos: el trabajo se concentró en la parte exterior." },
      { p: [0, 0, -1], mira: [0, 3, -6] },
      { p: [0, 0, -5.2], mira: [0, 4.5, -11], nombre: "La cámara del fondo", texto: "Un espacio menor al que se pasa por un vano. Los arqueólogos piensan que fue una cámara funeraria o de culto. La urna de arriba dio pie a la leyenda de un tesoro." },
      { p: [0, 0, -10.5], mira: [0, 3, -16] }
    ]
  });

  window.Interiores.registrar({
    id: "teatro", civ: "petra", nombre: "Teatro nabateo", monumentos: [], paso: 3.0, construir: teatro,
    puntos: (function () {
      var R0 = 9, DT = 0.9, NF = 36, DH = 0.42, z = function (j) { return -(R0 + j * DT + DT / 2); }, y = function (j) { return DH * (j + 1); };
      var lista = [
        { p: [0, y(NF - 1), z(NF - 1)], mira: [0, 4, 0], nombre: "Lo alto del teatro", texto: "Las gradas se tallaron en la ladera y se apoyan en la montaña. Cabían entre cuatro y siete mil espectadores, según las estimaciones." }
      ];
      for (var j = NF - 2; j >= 2; j -= 2) {
        var par = null;
        if (j === 28) par = { nombre: "Las gradas altas", texto: "Cada grada es un escalón de arenisca. Desde aquí el público veía la escena sin que nadie le tapara la vista." };
        if (j === 12) par = { nombre: "Las gradas medias", texto: "Un corredor de escalones sube por el centro, desde la orquesta hasta la cima." };
        if (j === 2) par = { nombre: "Las filas bajas", texto: "Las de abajo eran las más cercanas a la escena. Las gradas siguen bajando hasta la orquesta." };
        var pt = { p: [0, y(j), z(j)] };
        if (par) { pt.nombre = par.nombre; pt.texto = par.texto; pt.mira = [0, y(j) + 3, 8]; } // siempre mira a la escena
        lista.push(pt);
      }
      lista.push({ p: [0, 0, -(R0 - 1.5)], mira: [0, 2.4, 8], nombre: "La orquesta", texto: "Un semicírculo llano entre el público y la escena. Aquí se colocaban los músicos y el coro." });
      lista.push({ p: [0, 0, -1], mira: [0, 3, 8], nombre: "La escena", texto: "Detrás se levanta un frente de columnas con tres puertas. Por ellas entraban los actores al escenario." });
      return lista;
    })()
  });
})();
