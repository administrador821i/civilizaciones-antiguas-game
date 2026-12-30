/**
 * Gliese 163 d: mundo polar frío. Nieve y hielo, mar abierto al norte con placas de hielo y témpanos,
 * glaciar al oeste con tres cascadas, ciudad sobre pilotes con su trinchera y bosques nevados.
 * Lo usan civ_gliese_163d_kit.js (crear, NAVE, PISTA) y universo.js (precargar, altura, terrainY).
 * Reutiliza las utilidades genéricas de gliese_trozo.js (window.GlieseTrozo.util).
 * Modelos y texturas: assets/blender/gliese_163d/ (sin Draco; COLOR_0: R=AO, G=flexibilidad, B=nieve).
 */
(function () {
  "use strict";
  var GT = window.GlieseTrozo && window.GlieseTrozo.util;
  if (!GT) { console.warn("[gliese_163d] falta gliese_trozo.js"); return; }
  var BASE = "assets/blender/gliese_163d/";
  var AGUA = -0.30, LADO = 320;
  var U = GT.U, suave = GT.suave, mezcla = GT.mezcla, ruido = GT.ruido, aSegmento = GT.aSegmento;
  var EA = window.EfectosAgua; // olas, mar cercano y cascadas reutilizables (efectos_agua.js, antes de este archivo)
  if (!EA) { console.warn("[gliese_163d] falta efectos_agua.js"); return; }
  EA.enlazar(U);
  var AM = window.AndarMundo; // piso y paredes para ir a pie (andar_mundo.js, antes de este archivo)

  // ---------- plano del planeta (x derecha, z hacia el espectador) ----------
  // La bahía de la lámina, medida sobre ella con una cámara en (-5, 62, 110) que mira al norte: base y nave en lo alto
  // del acantilado (al sur), cúpulas a la izquierda, ciudad en islas al fondo, ascensor detrás y torre mirador a la derecha.
  // MAR: contorno del mar. Cada punto lleva la etiqueta del tramo que sale de él: g pared de glaciar, r glaciar que baja
  // a la playa, p playa baja, e acantilado de hielo, x lejos (no es costa).
  var MAR = [[-1200, -6000, "x"], [1500, -6000, "x"], [2600, -1500, "p"], [1100, -520, "p"], [620, -190, "p"], [400, -96, "e"], [240, -84, "e"], [150, -76, "e"], [112, -58, "e"], [96, -44, "p"], [86, -28, "e"], [72, -8, "e"], [56, 0, "e"], [52, 12, "e"], [50, 21, "e"], [54, 30, "e"], [58, 39, "e"], [50, 47, "e"], [36, 54, "e"],
    [23, 60, "e"], [12, 66, "e"], [-28, 71, "e"], [-42, 63, "e"], [-57, 47, "e"], [-76, 28, "e"], [-98, 6, "g"], [-113, -30, "g"], [-130, -76, "g"], [-146, -114, "g"], [-184, -150, "g"], [-228, -196, "g"], [-236, -262, "g"], [-198, -332, "g"], [-240, -400, "r"], [-420, -600, "p"], [-1200, -3000, "x"]];
  function circulo(cx, cz, r) { var o = [], i; for (i = 0; i < 24; i++) { var a = i / 24 * 2 * Math.PI; o.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); } return o; }
  // islas: ciudad, barrio de la cúpula verde, barrio del este, isla pequeña del frente, las dos cúpulas y el ascensor
  var CENTRO = [[44, -170], [62, -152], [104, -148], [146, -156], [168, -182], [170, -226], [150, -262], [116, -284], [78, -278], [52, -252], [40, -212]];
  var VERDE = [[-34, -132], [-14, -112], [14, -108], [34, -124], [36, -158], [22, -186], [-8, -194], [-32, -176], [-40, -152]];
  var ESTE = [[84, -134], [96, -108], [126, -98], [156, -106], [166, -128], [146, -142], [112, -140]];
  var FRENTE = [[34, -26], [38, -12], [56, -10], [67, -13], [80, -34], [78, -48], [62, -52], [44, -46]];
  // plataformas bajas de hielo a los lados de la bahía, con un puente que las une a la ciudad
  var LLANOS = [[[-112, -172], [-118, -188], [-142, -198], [-172, -190], [-176, -174], [-146, -164]], [[276, -190], [300, -232], [350, -250], [420, -236], [420, -150], [330, -130], [286, -150]]];
  var ISLAS = [CENTRO, VERDE, ESTE, FRENTE, circulo(-38, -26, 31.5), circulo(-86, -62, 20), circulo(-62, -400, 50)].concat(LLANOS);
  // tramos de costa: t es la etiqueta de MAR o "i" para las islas; segCosta indexa esta lista
  var SEGS = [];
  for (var si = 0; si < MAR.length; si++) { var sa = MAR[si], sb = MAR[(si + 1) % MAR.length]; if (sa[2] !== "x") SEGS.push({ a: [sa[0], sa[1]], b: [sb[0], sb[1]], t: sa[2] }); }
  ISLAS.forEach(function (I) { for (var i = 0; i < I.length; i++) SEGS.push({ a: I[i], b: I[(i + 1) % I.length], t: "i" }); });
  // sin río: el cauce desaparece dentro de la bahía
  var RIO = [];
  var CASCADAS = [[-116, -38, 14], [-222, -288, 16]];
  var GLACIARES = muroGlaciar(); // [nombre, x, z, escala, giro opcional]
  // témpanos: [modelo, x, z, escala]; los grandes del fondo están medidos sobre la lámina
  var TEMPANOS = [["a", 14, 9, 0.78], ["b", 29, -9, 0.3], ["b", 2, -62, 0.35], ["a", -141, -325, 2.3], ["b", -96, -110, 0.5], ["a", 30, -760, 3], ["b", 214, -110, 0.7], ["a", 398, -330, 3.4], ["b", 180, -330, 1], ["b", -12, 6, 0.32], ["a", -150, -345, 1.2], ["b", 62, 4, 0.25]];
  // banquisa: repisas de hielo marino agrietado [x, z, giro, escala] al pie de los acantilados, como en el primer plano de la lámina
  var PLACAS = [["banquisa", -56, 24, -0.3, 1], ["banquisa", -26, 44, 0.25, 0.7], ["banquisa", -92, -4, 0.9, 0.55], ["banquisa", 40, 18, -1.1, 0.62], ["banquisa", 44, 2, 0.4, 0.4], ["banquisa", -126, -140, 0.6, 0.8], ["banquisa", -192, -238, 1.1, 1.1], ["banquisa", -104, -168, -0.5, 0.6], ["banquisa", 268, -168, 1.3, 0.8]];
  var NAVE = { x: 24, z: 96, r: 8.6, rot: 0.6 }; // plataforma única con la nave posada
  var INICIO = { x: -6, z: 82 }; // inicio a pie: al borde del acantilado, con la bahía delante
  var PISTA = { y: 0 };
  var PUENTE = { x: 100, z: -145 }; // puente entre el barrio del este y la ciudad
  var TRINCHERA = { x: 104, z: 128, hx: 20.5, hz: 10.8 }; // foso interior de trinchera.glb; su reborde de nieve llega a 24 x 14 m
  var VENT = { x: 172, z: 118 }; // torre de ventilación (su GLB mide 19 x 18 m)
  var CAMINOS = [
    [[-6, 82], [6, 98], [24, 108], [48, 104], [78, 96]],
    [[48, 104], [66, 70], [74, 46], [90, 34], [80, 22]], // sendero al mirador
    [[90, 34], [126, 12], [164, -20], [158, -50], [120, -42], [92, -30], [84, -28]], // y rampa al barrio del acantilado
    [[-6, -118], [0, -150], [20, -172]], [[58, -170], [84, -190], [92, -240], [104, -268]], [[84, -190], [126, -178], [150, -206]]
  ];
  var RAMPA = [[160, -26, 27], [158, -50, 24], [120, -42, 11], [92, -31, 1.2], [84, -28, 1]];
  var SENDAS = CAMINOS.map(function (c) { return GT.curva(c, false, 4); });
  // edificios y sitios que se asientan sobre terreno llano: r = radio de la huella
  var EDIF = [
    { m: "torre_a", x: 100, z: -214, r: 26, h: 108, rot: 0.4, esc: [1.4, 1, 1.4], f1: 1.1 },
    { m: "cupula", x: 0, z: -138, r: 17, h: 12, rot: 0, esc: 1.1, f0: 1, f1: 1.1 }, // cúpula verde entre edificios
    { m: "ascensor", x: -62, z: -400, r: 50, h: 955, rot: 0.2, esc: 2.45, f0: 1, f1: 1.04 },
    { m: "torre_control", x: 69, z: 14, r: 7, h: 34, rot: 0, esc: 0.72 }, // mirador sobre el acantilado de la derecha
    // las cúpulas cubren casi toda su isla, como si flotaran en la bahía
    { m: "cupula_grande", x: -38, z: -26, r: 35, h: 24, rot: 0.3, esc: 1.9, f0: 0.98, f1: 1.02 }, { m: "cupula", x: -86, z: -62, r: 22, h: 16, rot: 0, esc: 1.45, f0: 1, f1: 1.04 },
    // base del acantilado
    { m: "modulo_a", x: 60, z: 90, r: 9.5, h: 8, rot: 0 }, { m: "modulo_a", x: 80, z: 92, r: 9.5, h: 8, rot: 0 },
    { m: "modulo_b", x: 62, z: 118, r: 10, h: 8, rot: 0 }, { m: "modulo_b", x: 62, z: 138, r: 10, h: 8, rot: 0 },
    { m: "torre_ventilacion", x: VENT.x, z: VENT.z, r: 9.5, h: 60, rot: 0 },
    { m: "estacion_orugas", x: 24, z: 134, r: 14, h: 7, rot: 0 },
    { m: "plataforma", x: NAVE.x, z: NAVE.z, r: 9, h: 1, rot: 0 },
    { m: "oruga", x: 6, z: 116, r: 5, h: 4, rot: 0 }, { m: "oruga", x: 44, z: 122, r: 5, h: 4, rot: 0.8 },
    // isla del frente
    { m: "torre_c", x: 44, z: -23, r: 4, h: 18, rot: 0.3, esc: 0.3, f1: 1.1 }, { m: "torre_c", x: 56, z: -31, r: 4, h: 18, rot: 2, esc: 0.3, f1: 1.1 }, { m: "torre_c", x: 71, z: -39, r: 4, h: 18, rot: 1, esc: 0.28, f1: 1.1 }
  ].concat(rellenarCiudad());
  /** llena las islas de la ciudad: torres altas hacia el centro y bloques bajos hacia los muelles, sin que se toquen */
  function rellenarCiudad() {
    // tipo: radio y alto del GLB a escala 1
    var T = { torre_b: [12.5, 79], torre_c: [12, 61], bloque_a: [8.6, 24.1], bloque_b: [8.2, 16.1], barrio: [17.5, 18] }, R = GT.azar(1637), out = [];
    var FIJOS = [[100, -214, 24], [0, -138, 19], [PUENTE.x, PUENTE.z, 9]];
    [[CENTRO, 100, -214, 80, [["torre_b", 11, 0.5, 0.8], ["torre_c", 12, 0.42, 0.8], ["barrio", 5, 0.6, 0.75], ["bloque_a", 55, 0.4, 1.05], ["bloque_b", 190, 0.28, 0.7]]],
      [VERDE, 4, -170, 60, [["torre_c", 7, 0.45, 0.62], ["torre_b", 3, 0.42, 0.55], ["bloque_a", 16, 0.4, 0.9], ["bloque_b", 80, 0.27, 0.62]]],
      [FRENTE, 58, -30, 28, [["bloque_a", 7, 0.3, 0.42], ["bloque_b", 34, 0.26, 0.4]]],
      [ESTE, 126, -122, 44, [["torre_c", 5, 0.5, 0.68], ["torre_b", 2, 0.5, 0.6], ["bloque_a", 12, 0.4, 0.9], ["bloque_b", 70, 0.27, 0.62]]]].forEach(function (I) {
      I[4].forEach(function (t) {
        var alta = /^torre/.test(t[0]);
        for (var n = 0, k = 0; n < t[1] && k < 2500; k++) {
          var a = R() * 6.2832, d = I[3] * (alta ? 0.72 * Math.sqrt(R()) : Math.sqrt(R())), x = I[1] + Math.cos(a) * d, z = I[2] + Math.sin(a) * d;
          var e = mezcla(t[3], t[2], Math.min(1, d / I[3] + R() * 0.25)), r = T[t[0]][0] * e;
          if (!dentroPoligono(I[0], x, z) || borde(I[0], x, z) < r + 2.5) continue;
          if (FIJOS.some(function (f) { return Math.hypot(f[0] - x, f[1] - z) < f[2] + r; }) || aSenda(x, z) < r + 1) continue;
          FIJOS.push([x, z, r]); n++;
          out.push({ m: t[0], x: +x.toFixed(1), z: +z.toFixed(1), r: +r.toFixed(1), h: T[t[0]][1] * e, rot: alta ? (R() - 0.5) * 2.4 : R() * 6.28, esc: e, f1: 1.1 }); // el cristal de las torres está en +z: casi todas miran a la bahía
        }
      });
    });
    return out;
  }
  /** distancia al borde de un polígono */
  function borde(P, x, z) { var d = 1e9; for (var i = 0; i < P.length; i++) d = Math.min(d, aSegmento(x, z, P[i], P[(i + 1) % P.length])); return d; }
  // puente en arco sobre el río: ya no hay cauce en la bahía; se mantiene la lista vacía para DISPOSICION
  var PUENTES_ARCO = [];
  // pasarelas de 10 m sobre el agua: [A, B]; el tablero queda a 1,1 m (alturaPaseo)
  var PUENTES_PASARELA = [[[-26, -56], [-10, -114]], [[-60, -42.5], [-73, -52]], [[29, -150], [53, -174]], [[68, -40], [100, -117]], [[-36, -158], [-118, -180]], [[-41, -358], [-12, -186]], [[66, -27], [92, -31]], [[165, -205], [285, -196]]];
  // orillas con muelle de hormigón: todo el contorno de las islas habitadas
  var MUELLES = [CENTRO, VERDE, ESTE, FRENTE].map(function (I) { return I.concat([I[0]]); });
  // tramos de 10 m entre módulos: [x, z, ax, az, bx, bz] (extremos de la unión); giran hacia el eje de los módulos
  var PASARELAS = [[70, 91, 60, 90, 80, 92], [62, 128, 62, 118, 62, 138]];
  // disposición expuesta para comprobar solapes con los GLB reales (no la usa el juego)
  var DISPOSICION = { EDIF: EDIF, PASARELAS: PASARELAS, PUENTES_ARCO: PUENTES_ARCO, PUENTES_PASARELA: PUENTES_PASARELA, PUENTE: PUENTE, ISLAS: ISLAS, SENDAS: SENDAS, NAVE: NAVE, INICIO: INICIO, PIEZAS: piezas };

  // ---------- utilidades del terreno ----------
  var segCosta = 0;
  /** caja [x0, z0, x1, z1] de unos puntos con margen m: lejos de ella no se miran sus islas ni sus edificios (el terreno lejano se generaba 4 veces más lento) */
  function caja(P, m) { return [Math.min.apply(null, P.map(function (p) { return p[0]; })) - m, Math.min.apply(null, P.map(function (p) { return p[1]; })) - m, Math.max.apply(null, P.map(function (p) { return p[0]; })) + m, Math.max.apply(null, P.map(function (p) { return p[1]; })) + m]; }
  function fueraDe(c, x, z) { return x < c[0] || z < c[1] || x > c[2] || z > c[3]; }
  var CAJA_ISLAS = caja([].concat.apply([], ISLAS), 60), CAJA_OBRA = caja(EDIF.map(function (e) { return [e.x, e.z]; }), 120);
  /** distancia con signo a la orilla: positiva en el mar; deja en segCosta el tramo más cercano */
  function costaD(x, z) {
    var d = 1e9, i;
    for (i = 0; i < SEGS.length; i++) { if (SEGS[i].t === "i" && fueraDe(CAJA_ISLAS, x, z)) continue; var q = aSegmento(x, z, SEGS[i].a, SEGS[i].b); if (q < d) { d = q; segCosta = i; } }
    // dentro del mar: dentro del contorno y fuera de todas las islas
    var dentro = dentroPoligono(MAR, x, z);
    for (i = 0; dentro && i < ISLAS.length; i++) if (dentroPoligono(ISLAS[i], x, z)) dentro = false;
    d += (ruido(x * 0.07 + 3, z * 0.07) - 0.5) * 5; // la orilla no es una recta
    return dentro ? d : -d;
  }
  /** ray casting: true si (x,z) cae dentro del polígono P (puntos [x, z, ...]) */
  function dentroPoligono(P, x, z) {
    var dentro = false;
    for (var i = 0, j = P.length - 1; i < P.length; j = i++) {
      var a = P[i], b = P[j];
      if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) dentro = !dentro;
    }
    return dentro;
  }
  /** posición 0..1 a lo largo del tramo de costa más cercano (llamar justo después de costaD) */
  function tramoT(x, z) {
    var s = SEGS[segCosta], a = s.a, b = s.b, dx = b[0] - a[0], dz = b[1] - a[1];
    return Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  }
  /** peso de glaciar del tramo más cercano (llamar justo después de costaD): pared 1, tramo que baja a la playa en rampa */
  function pesoG(x, z) { var t = SEGS[segCosta].t; return t === "g" ? 1 : t === "r" ? 1 - suave(0, 1, tramoT(x, z)) : 0; }
  function aSenda(x, z) {
    var d = 1e9;
    for (var s = 0; s < SENDAS.length; s++) for (var i = 1; i < SENDAS[s].length; i++) d = Math.min(d, aSegmento(x, z, SENDAS[s][i - 1], SENDAS[s][i]));
    return d;
  }
  /** distancia libre hasta el edificio más cercano (negativa dentro) */
  function aObra(x, z) {
    var d = 1e9;
    for (var i = 0; i < EDIF.length; i++) d = Math.min(d, Math.hypot(x - EDIF[i].x, z - EDIF[i].z) - EDIF[i].r);
    d = Math.min(d, Math.max(Math.abs(x - TRINCHERA.x) - TRINCHERA.hx, Math.abs(z - TRINCHERA.z) - TRINCHERA.hz));
    return Math.min(d, Math.max(Math.abs(x - PUENTE.x) - 3, Math.abs(z - PUENTE.z) - 16));
  }
  /** sierra nevada: aristas de ruido doblado, 4 octavas con deformación de dominio (0..1) */
  function cresta(x, z) {
    var X = x + (ruido(x * 0.006 + 4, z * 0.006 + 8) - 0.5) * 180, Z = z + (ruido(x * 0.006 + 1, z * 0.006 + 6) - 0.5) * 180, a = 0, w = 0.5, f = 0.011, s = 0;
    for (var o = 0; o < 4; o++) { var v = 1 - Math.abs(2 * ruido(X * f + o * 7.3, Z * f - o * 3.1) - 1); a += w * v * v; s += w; w *= 0.5; f *= 2.03; }
    return a / s;
  }
  /** cordilleras al este (x>240), al sur (z>230) y al oeste (x<-300), de 60 a 120 m; meseta de 30-38 m del glaciar hasta x≈-330 */
  function montana(x, z, meseta, tierra) {
    var pk = Math.max(suave(-300, -360, x), suave(240, 330, x), suave(230, 300, z));
    // "tierra" sube de 0 en la orilla a 1 tierra adentro: sin ella las cordilleras caían al mar en escalones verticales
    return Math.max(pk * tierra > 0 ? pk * tierra * (42 + 115 * Math.pow(cresta(x, z), 1.5)) : 0, meseta * (1 - pk) > 0 ? meseta * (1 - pk) * (33 + 4 * ruido(x * 0.03 + 2, z * 0.03)) : 0);
  }
  /** peso de zona alpina: roca en pendientes y pie de monte (sin el término norte: el mar no lleva tierra) */
  function pesoMontana(x, z) { return Math.max(suave(190, 300, Math.abs(x)), suave(170, 300, z)); }
  var PICOS = [[-398, -430, 108, 120], [-330, -452, 72, 90], [-500, -420, 88, 120], [-450, -520, 84, 130]]; // [x, z, cima, radio]
  /** distancia con signo al eje del río: positiva dentro del cauce */
  function rioM(x, z) {
    var m = -1e9;
    for (var i = 1; i < RIO.length; i++) {
      var a = RIO[i - 1], b = RIO[i], dx = b[0] - a[0], dz = b[1] - a[1], t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      m = Math.max(m, mezcla(a[2], b[2], t) - Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
    }
    return m + (ruido(x * 0.9, z * 0.9) - 0.5) * 0.7;
  }
  function tablero(u) { return 1.0 + 1.6 * (1 - u * u); } // altura del tablero del puente (u de -1 a 1 a lo largo de Z)
  function alturaBase(x, z) {
    var dm = costaD(x, z), seg = segCosta;
    if (dm > 0) return AGUA - 0.02 - 5.98 * (1 - Math.exp(-dm / 9)) + (ruido(x * 0.2 + 9, z * 0.2) - 0.5) * 0.25 * suave(0, 3, dm);
    var dl = -dm;
    var base = 0.85 + (ruido(x * 0.02 + 11, z * 0.02 + 3) - 0.5) * 0.9 + (ruido(x * 0.09, z * 0.09 + 4) - 0.5) * 0.22; // altiplano y ciudad, llanos
    var h = mezcla(AGUA + 0.22, base, suave(0, 9, dl + (ruido(x * 0.3 + 1, z * 0.3) - 0.5) * 1.5)); // playa helada
    // pared de hielo del oeste: se desvanece sobre el tramo 6 (fin del glaciar) para no dejar una pared vertical
    var wG = pesoG(x, z);
    var isla = SEGS[seg].t === "i";
    // meseta de 27 m: rodea la bahía por el sur y el este y cae en acantilado; se baja a pie por una rampa labrada detrás del acantilado derecho
    var enMeseta = isla ? 0 : Math.max(suave(-4, 12, z), suave(46, 54, x));
    if (enMeseta > 0) h = Math.max(h, (27 + 2.4 * (ruido(x * 0.03, z * 0.03 + 5) - 0.5) + 1.1 * (ruido(x * 0.13 + 8, z * 0.13) - 0.5)) * suave(3, 9, dl) * enMeseta);
    var dr = 1e9, tr = 0;
    if (x > 60 && x < 190 && z < 0 && z > -80) for (var ri = 1; ri < RAMPA.length; ri++) { // [x, z, altura]
      var ra = RAMPA[ri - 1], rb = RAMPA[ri], rx = rb[0] - ra[0], rz = rb[1] - ra[1], rt = Math.max(0, Math.min(1, ((x - ra[0]) * rx + (z - ra[1]) * rz) / (rx * rx + rz * rz)));
      var rd = Math.hypot(x - ra[0] - rx * rt, z - ra[1] - rz * rt); if (rd < dr) { dr = rd; tr = mezcla(ra[2], rb[2], rt); }
    }
    if (dr < 13 && !isla) h = mezcla(tr, h, suave(4.5, 13, dr));
    if (z > 0 && z < 230 && !isla) wG = Math.max(wG, suave(-84, -112, x) * suave(0, 24, z)); // sin escalón entre el glaciar y la meseta de la base
    if (wG > 0) {
      var Hg = mezcla(40 + 4 * ruido(z * 0.02 + 2, 1.7), 29, suave(-34, 14, z)); // repisas de la lámina: 42 m al fondo, 29 m junto a la cámara
      // pie del glaciar en talud de nieve: 24 m de subida suave, no una pared vertical de 13 m
      var corte = suave(0, 24, dl + (ruido(x * 0.25 + 5, z * 0.25) - 0.5) * 3);
      var hg = AGUA + 0.3 + (Hg - AGUA - 0.3) * Math.pow(corte, 0.8) + Math.max(0, dl - 13) * 0.2 + (ruido(x * 0.4, z * 0.4) - 0.5) * 1.6 * corte;
      h = mezcla(h, Math.max(h, hg), wG);
    }
    h = Math.max(h, montana(x, z, wG * suave(0, 30, dl), suave(0, 110, dl))); // cordilleras y meseta del glaciar
    for (var pi = 0, crP = -1; pi < PICOS.length; pi++) { // picos nevados con roca tras el acantilado izquierdo
      var P = PICOS[pi], pd = Math.hypot(x - P[0], (z - P[1]) * 1.2) / P[3];
      if (pd < 1) h = Math.max(h, mezcla(38, P[2], Math.pow(1 - pd, 1.15) * (0.62 + 0.76 * (crP < 0 ? (crP = cresta(x * 1.7, z * 1.7)) : crP))));
    }
    var mr = rioM(x, z); // cauce glacial: lecho bajo el agua y bancos a ambos lados
    if (mr > -1.6) h = mezcla(AGUA - 1.1, h, 1 - suave(-1.6, 1.2, mr));
    return h;
  }
  /** piezas del muro glaciar: una cada 44 m (solape con piezas de 63 m) desde (-104,-6) hasta (-240,-330), alternando a y b */
  function muroGlaciar() {
    // cada línea: escala, ancho relativo, paso (m) y puntos de la costa
    var LINEAS = [[1.18, 1, 46, [-98, 6], [-113, -30], [-130, -76], [-146, -114], [-184, -150], [-228, -196], [-236, -262], [-198, -332], [-240, -400]],
      [0.9, 0.42, 17, [-22, 71], [-42, 63], [-57, 47], [-76, 28], [-98, 6]], [0.84, 0.34, 13, [72, -8], [56, 0], [52, 12], [50, 21], [54, 30], [58, 39], [50, 47], [36, 54], [23, 60], [8, 67]],
      [0.86, 1, 38, [108, -56], [150, -76], [240, -84], [400, -96]]], out = [], R = GT.azar(9);
    LINEAS.forEach(function (P) {
      var es = P.shift(), an = P.shift(), paso = P.shift(), L = [0], T, s, k, t, i;
      for (i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      T = L[L.length - 1];
      for (s = paso * 0.4; s <= T + 1e-6; s += paso) {
        k = 1; while (k < L.length - 1 && L[k] < s) k++;
        t = (s - L[k - 1]) / (L[k] - L[k - 1]);
        var e = es * (0.96 + R() * 0.1);
        out.push([an < 0.7 ? "glaciar_c" : "glaciar_" + (out.length % 2 ? "b" : "a"), P[k - 1][0] + (P[k][0] - P[k - 1][0]) * t, P[k - 1][1] + (P[k][1] - P[k - 1][1]) * t, [e * an * (an < 0.7 ? 0.85 + R() * 0.5 : 1), e, e * (an < 1 ? 0.62 : 1)]]);
      }
    });
    // plataformas de hielo en el horizonte, como en la lámina
    // [x, z, giro, escala, metros hundidos]: dos mesetas sueltas a la derecha y una a la izquierda, de altura y frente desiguales
    [[392, -640, 0.25, 0.9, 14], [446, -652, -0.1, 1.1, 17], [502, -640, -0.3, 0.95, 13], [470, -470, 0.15, 0.95, 10], [524, -458, -0.2, 1.1, 14], [578, -440, -0.35, 1.0, 9], [-230, -620, 0.35, 1.1, 14], [-176, -640, 0.05, 1.0, 18], [-126, -652, 0.2, 0.75, 13]].forEach(function (q, i) { out.push([i % 2 ? "glaciar_b" : "glaciar_a", q[0], q[1], q[3], q[2], q[4]]); });
    return out;
  }
  /** muro de glaciar listo para colocar: [modelo, x, y, z, giro, escala]; mira al mar y se mete 3 m en tierra */
  function piezas() {
    return GLACIARES.map(function (q) {
      if (q.length > 4) return [q[0], q[1], Math.max(AGUA - 5, alturaBase(q[1], q[2] + 16) - 4) - (q[5] || 0), q[2], q[4], q[3]];
      // la cornisa queda a ras de la nieve de detrás: la pieza mide 36 m a escala 1
      var n = normalMar(q[1], q[2]), es = q[3], f = 9 + 9 * (es[2] / 1.18);
      var me = es[0] < 0.7 ? 0.5 : 3;
      return [q[0], q[1] - n.x * me, altura(q[1] - n.x * f, q[2] - n.z * f) - 35.6 * es[1], q[2] - n.z * me, Math.atan2(n.x, n.z), es];
    });
  }
  var SITIOS = null;
  function sitios() {
    // f0..f1: anillo de aplanado en múltiplos de r; las piezas nuevas (f1 1,12) no suben el terreno hasta el mar
    if (!SITIOS) SITIOS = EDIF.map(function (e) { return { x: e.x, z: e.z, r: e.r, pen: e.pen || 0, f0: e.f0 || 1.05, f1: e.f1 || (e.pen ? 2.6 : 1.7), y: alturaBase(e.x, e.z) + (e.pen || 0) }; });
    return SITIOS;
  }
  /** altura final: alturaBase con la trinchera hundida y los sitios de edificio aplanados */
  function altura(x, z) {
    var h = alturaBase(x, z), dq = Math.max(Math.abs(x - TRINCHERA.x) - TRINCHERA.hx, Math.abs(z - TRINCHERA.z) - TRINCHERA.hz);
    h = mezcla(h, h - 5, 1 - suave(0.2, 2.6, dq)); // más hondo que la solera (-4,5 m)
    var S = sitios();
    if (!fueraDe(CAJA_OBRA, x, z)) for (var i = 0; i < S.length; i++) {
      if (Math.abs(x - S[i].x) > S[i].f1 * S[i].r) continue;
      var d = Math.hypot(x - S[i].x, z - S[i].z) / S[i].r;
      if (d < S[i].f1) h = mezcla(h, S[i].y, 1 - suave(S[i].f0, S[i].f1, d));
    }
    // más allá de 650 m el terreno se funde con la forma lejana (gliese_163d_lejos.js); dentro no cambia
    return window.Gliese163DLejos ? window.Gliese163DLejos.mezcla(h, x, z) : h;
  }
  PISTA.y = altura(NAVE.x, NAVE.z) + 0.12;

  // ---------- carga (una sola vez por sesión) ----------
  var NOMBRES = ["glaciar_c", "cupula", "cupula_grande", "torre_a", "torre_b", "torre_c", "bloque_a", "bloque_b", "ascensor", "torre_control", "modulo_a", "modulo_b", "pasarela", "barrio", "trinchera", "farola_hielo", "oruga", "roca_filo", "roca_cluster", "arbol_desnudo_lod1", "torre_ventilacion", "estacion_orugas", "puente", "plataforma", "glaciar_a", "glaciar_b", "iceberg_a", "iceberg_b", "banquisa", "abeto_a", "abeto_b", "abeto_c", "arbol_desnudo", "matorral_a", "matorral_b", "flor_algodon", "roca_a", "roca_b", "roca_c", "roca_d", "aguja_hielo", "bloque_hielo"];
  var CON_LOD1 = ["abeto_a", "abeto_b", "abeto_c"];
  var texturas = {}, glbs = null;
  function textura(THREE, n, o) {
    o = o || {};
    if (texturas[n]) return texturas[n];
    var t = texturas[n] = new THREE.TextureLoader().load(BASE + n + ".webp", undefined, undefined, function () { console.warn("[gliese_163d] falta la textura " + n); });
    if (!o.dato) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = o.aniso || 4;
    return t;
  }
  function partesDe(THREE, gltf) {
    var out = []; gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(function (o) {
      if (!o.isMesh) return;
      var g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
      var c = g.getAttribute("color"), n = g.getAttribute("position").count, a = new Float32Array(n * 3);
      for (var k = 0; k < n; k++) { a[k * 3] = c ? c.getX(k) : 1; a[k * 3 + 1] = c ? c.getY(k) : 0; a[k * 3 + 2] = c ? c.getZ(k) : 0; }
      g.setAttribute("aAO", new THREE.BufferAttribute(a, 3)); g.deleteAttribute("color");
      out.push({ nombre: o.name, mat: (o.material && o.material.name || "hormigon").replace(/\.\d+$/, "").replace(/_\d{3}$/, ""), geo: g });
    });
    return out;
  }
  function cargarModelos(THREE) {
    if (glbs) return glbs;
    var L = new THREE.GLTFLoader(), todos = NOMBRES.concat(CON_LOD1.map(function (n) { return n + "_lod1"; }));
    glbs = Promise.all(todos.map(function (n) {
      return new Promise(function (si) {
        L.load(BASE + n + ".glb", function (g) { si(partesDe(THREE, g)); }, undefined, function () { console.warn("[gliese_163d] falta el modelo " + n + ".glb"); si(null); });
      });
    })).then(function (ps) { var out = {}; ps.forEach(function (p, i) { out[todos[i]] = p; }); return out; });
    glbs.catch(function () { glbs = null; });
    return glbs;
  }

  // ---------- materiales ----------
  var BRILLO_NIEVE = "{ float gl=step(.9955,hh(floor(vMundo.xz*44.)+floor(vMundo.y*9.))); diffuseColor.rgb+=vec3(.5,.6,.7)*gl*.5; diffuseColor.rgb=min(diffuseColor.rgb,vec3(.74)); }";
  var NIEVE_EN_ROCA = "{ float sn=smoothstep(.42,.72,vAO.b+(rr(vMundo.xz*2.3)-.5)*.35)*smoothstep(.5,.9,vNW.y); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.70,.74),sn); }";
  var NIEVE_EDIF = "{ float sb=smoothstep(.35,.7,vAO.b); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.66,.70),sb*.85); }";
  /** reconstruye la normal desde RG (el canal B de *_n.webp es rugosidad) */
  var NORMAL_RG = "{ vec3 mN=vec3(texture2D(normalMap,vNormalMapUv).rg*2.-1.,0.); mN.z=sqrt(max(1.-dot(mN.xy,mN.xy),0.)); normal=normalize(tbn*mN); }";
  var HIELO_COLOR = "float gcv=smoothstep(.2,.65,1.-clamp(vAO.r,0.,1.)); float gup=smoothstep(.55,.9,vNW.y)*smoothstep(20.,32.,vMundo.y); float gest=rr(vec2(vMundo.y*.55+rr(vMundo.xz*.09)*5.,rr(vMundo.xz*.2)*3.)); vec3 gcl=mix(vec3(.47,.62,.70),vec3(.74,.82,.86),gest); gcl=mix(gcl,vec3(.24,.50,.58),.5*(1.-smoothstep(-.3,5.,vMundo.y+gest*3.))); diffuseColor.rgb=mix(gcl,vec3(.16,.43,.54),gcv*.8)*(.92+.16*rr(vMundo.xz*4.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.90,.94),max(gup*.9,smoothstep(.62,.9,vNW.y)*smoothstep(.0,.5,vMundo.y)*.95));";
  var HIELO_DISP = "float gdv=smoothstep(.2,.65,1.-clamp(vAO.r,0.,1.)); outgoingLight+=vec3(.01,.10,.18)*gdv*max(dot(normalize(vNW),normalize(uSolDir)),0.);";
  function materiales(THREE) {
    var M = {}, D = THREE.DoubleSide, V = GT.vestir;
    function nv(n, mat, o) { M[n] = V(THREE, mat, o); }
    var vN = { vCab: "varying vec3 vNW;", vCue: "vNW=normalize(mat3(modelMatrix)*normal);", cab: "varying vec3 vNW;" };
    function con(o) { var r = {}; Object.keys(vN).forEach(function (k) { r[k] = vN[k]; }); Object.keys(o).forEach(function (k) { r[k] = o[k]; }); return r; }
    nv("nieve", new THREE.MeshStandardMaterial({ color: new THREE.Color(0.95, 0.98, 1), map: textura(THREE, "nieve"), normalMap: textura(THREE, "nieve_n", { dato: 1 }), roughness: 0.6, envMapIntensity: 0.7 }), con({ id: "c163nieve", color: BRILLO_NIEVE, normal: NORMAL_RG }));
    nv("roca", new THREE.MeshStandardMaterial({ color: 0xc9ccd0, map: textura(THREE, "roca"), normalMap: textura(THREE, "roca_n", { dato: 1 }), roughness: 0.9, envMapIntensity: 0.45 }), con({ id: "c163roca", color: NIEVE_EN_ROCA, normal: NORMAL_RG }));
    nv("hielo", new THREE.MeshStandardMaterial({ color: 0xffffff, map: textura(THREE, "hielo"), normalMap: textura(THREE, "hielo_n", { dato: 1 }), roughness: 0.42, envMapIntensity: 0.55 }), con({ id: "c163hielo", color: HIELO_COLOR, antes: HIELO_DISP, normal: NORMAL_RG.replace("*2.-1.,0.)", "*2.-1.,0.)*mix(.45,.12,smoothstep(.55,.9,vNW.y))") }));
    nv("panel", new THREE.MeshStandardMaterial({ color: 0xffffff, map: textura(THREE, "panel"), normalMap: textura(THREE, "panel_n", { dato: 1 }), roughness: 0.42, metalness: 0.05, envMapIntensity: 0.8 }), con({ id: "c163panel", ao: "mix(.6,1.,vAO.r)", color: "diffuseColor.rgb*=.96+.04*rr(vMundo.xz*3.);" + NIEVE_EDIF, normal: NORMAL_RG }));
    nv("metal", new THREE.MeshStandardMaterial({ color: 0xffffff, map: textura(THREE, "metal"), normalMap: textura(THREE, "metal_n", { dato: 1 }), roughness: 0.32, metalness: 0.6, envMapIntensity: 1.2 }), con({ id: "c163metal", ao: "mix(.6,1.,vAO.r)", color: NIEVE_EDIF, normal: NORMAL_RG }));
    nv("metal_osc", new THREE.MeshStandardMaterial({ color: 0xffffff, map: textura(THREE, "metal_osc"), normalMap: textura(THREE, "metal_osc_n", { dato: 1 }), roughness: 0.35, metalness: 0.5, envMapIntensity: 1.0 }), con({ id: "c163metalosc", ao: "mix(.6,1.,vAO.r)", color: NIEVE_EDIF, normal: NORMAL_RG }));
    nv("hormigon", new THREE.MeshStandardMaterial({ color: 0xffffff, map: textura(THREE, "hormigon"), normalMap: textura(THREE, "hormigon_n", { dato: 1 }), roughness: 0.92, envMapIntensity: 0.4 }), con({ id: "c163hormigon", color: NIEVE_EDIF, normal: NORMAL_RG }));
    // muelle: hormigón gris claro (el hormigón de los edificios salía pardo) con nieve en la cubierta, en parches
    nv("hormigon_claro", new THREE.MeshStandardMaterial({ color: 0xe4e8ee, map: textura(THREE, "hormigon"), normalMap: textura(THREE, "hormigon_n", { dato: 1 }), roughness: 0.9, envMapIntensity: 0.4 }), con({ id: "c163muelle", normal: NORMAL_RG, color: "{ float tp=smoothstep(.85,.93,vAO.r); float sn=tp*smoothstep(.25,.6,rr(vMundo.xz*1.3)+.35); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.92,.94,.97),sn); }" }));
    nv("fachada", new THREE.MeshStandardMaterial({ color: 0xffffff, map: textura(THREE, "fachada"), normalMap: textura(THREE, "fachada_n", { dato: 1 }), emissive: 0xffffff, emissiveMap: textura(THREE, "fachada_e"), emissiveIntensity: 0.5, metalness: 0.25, roughness: 0.3, envMapIntensity: 0.9 }), con({ id: "c163fachada",
      // ventanas encendidas: el clima sube emissive de 0,5 (día) a 1,4 (noche); se enciende el cristal, por oficinas de 2,4 x 3 m
      antes: "{ float nc=clamp((emissive.r-.5)/.9,0.,1.); if(nc>.01){ vec2 of=vec2((abs(vNW.x)>abs(vNW.z)?vMundo.z:vMundo.x)/2.4,vMundo.y/3.); float en=step(.52,hh(floor(of)+floor(vMundo.xz/14.))); float vi=1.-smoothstep(.10,.26,dot(diffuseColor.rgb,vec3(.33))); vi=max(vi,.75*smoothstep(50.,170.,length(vViewPosition))); outgoingLight+=mix(vec3(1.,.62,.28),vec3(.75,.88,1.),step(.86,hh(floor(of)+3.)))*en*vi*nc*1.1; } }", ao: "mix(.7,1.,vAO.r)", normal: NORMAL_RG }));   // la oclusión horneada (0.15 en el cristal encajado) apagaba el cristal   // poco metal: las caras planas reflejaban el suelo oscuro y se veían negras
    // vidrio: casi invisible de frente, espejo del cielo hacia el borde, y el brillo del sol siempre se ve
    M.vidrio = new THREE.MeshStandardMaterial({ color: 0x9fc4cf, transparent: true, roughness: 0.09, metalness: 0, depthWrite: false, envMapIntensity: 2.2 });
    M.vidrio.onBeforeCompile = function (sh) {
      sh.fragmentShader = sh.fragmentShader.replace("#include <opaque_fragment>", "float fv=pow(1.-abs(dot(normal,normalize(vViewPosition))),1.7); float br=dot(reflectedLight.directSpecular,vec3(.4)); outgoingLight=mix(outgoingLight,vec3(.42,.58,.66)*min(1.,fogColor.b*1.6),.45)+reflectedLight.directSpecular; diffuseColor.a=clamp(.16+.72*fv+br,0.,1.);\n#include <opaque_fragment>");
    };
    M.vidrio.customProgramCacheKey = function () { return "c163vidrio"; };
    nv("selva", new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, envMapIntensity: 0.4 }), { id: "c163selva", color: "{ vec2 p=vMundo.xz; float a=rr(p*.9)*.6+rr(p*3.1)*.4, b=rr(p*.23+4.); diffuseColor.rgb=mix(vec3(.020,.045,.012),vec3(.085,.135,.030),a); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.105,.028),smoothstep(.62,.80,b)*.7); }" });
    M.agua_dulce = new THREE.MeshStandardMaterial({ color: 0x3f8f9c, roughness: 0.12, envMapIntensity: 1.2 });
    M.ventana = V(THREE, new THREE.MeshStandardMaterial({ color: 0x0f2437, emissive: 0xf2b879, emissiveIntensity: 0.3, roughness: 0.12, metalness: 0.35 }), { id: "c163ventana" });
    M.luz = new THREE.MeshBasicMaterial({ color: 0xffd7a0 });
    M.luz_azul = new THREE.MeshBasicMaterial({ color: 0x8fe0ff });
    M.naranja = new THREE.MeshStandardMaterial({ color: 0xe0772a, roughness: 0.45, metalness: 0.1, envMapIntensity: 0.6 });   // línea fina de los módulos (sin textura)
    nv("jardin", new THREE.MeshStandardMaterial({ map: textura(THREE, "jardin", { aniso: 8 }), alphaTest: 0.4, side: D, roughness: 0.7 }), { id: "c163jardin" });
    nv("conifera", new THREE.MeshStandardMaterial({ map: textura(THREE, "conifera", { aniso: 8 }), alphaTest: 0.42, side: D, roughness: 0.8, color: 0xffffff }),{ id: "c163conifera", viento: 0.02, hoja: true, trans: 0.12 });
    nv("corteza", new THREE.MeshStandardMaterial({ color: 0x6b5e52, roughness: 0.9 }), { id: "c163corteza" });
    nv("escarcha", new THREE.MeshStandardMaterial({ map: textura(THREE, "escarcha", { aniso: 8 }), alphaTest: 0.4, side: D, roughness: 0.6 }), { id: "c163escarcha", viento: 0.03, hoja: true, trans: 0.2 });
    return M;
  }
  function mat(M, n) { return M[n] || M.hormigon; }

  // ---------- suelo: nieve: nieve, roca en pendientes, hielo en la orilla y nieve pisada en los caminos ----------
  var SUELO_COLOR = [
    "vec2 P=vMundo.xz;",
    "vec4 cn=lee(tN,P,.23), cr=lee(tR,P,.14), ch=lee(tH,P,.18); ch.rgb=mix(ch.rgb,vec3(.62,.72,.78),.72);",
    // la roca se repetía en manchas ovaladas cada 7 m: en otra zona de frecuencia y con peso irregular se rompe el patrón
    "cr=mix(cr,lee(tR,P,.047),smoothstep(.42,.62,rr(P*.063+2.)));",
    "float wn=vPeso.x, wr=vPeso.y, wh=vPeso.z, wc=vPeso.w; float ws=max(wn+wr+wh+wc,1e-3); wn/=ws; wr/=ws; wh/=ws; wc/=ws;",
    "wr*=.7+.6*rr(P*.31+5.)*(.6+.4*rr(P*.9));",
    "float tri=1.-smoothstep(.55,.85,vNW.y);",
    "if(tri>.01){ vec3 bw=pow(abs(vNW),vec3(4.)); bw/=bw.x+bw.y+bw.z; cr=mix(cr,bw.x*texture2D(tR,vMundo.zy*.12)+bw.y*texture2D(tR,vMundo.xz*.12)+bw.z*texture2D(tR,vMundo.xy*.12),tri); }",
    "float sn=smoothstep(.3,.55,vNW.y+(rr(P*.5)-.5)*.5);",
    "float vet=smoothstep(.64,.80,rr(vec2(P.x*.9+P.y*.3,P.y*2.1)))*(1.-tri);",
    "vec3 alb=cn.rgb*wn*.92+cn.rgb*wc*vec3(.66,.78,.96)*.95+cr.rgb*wr*.85+ch.rgb*wh*.85;",
    "alb=mix(alb,vec3(.66,.69,.73),wr*(sn*.7+vet*.5+.35)*(1.-tri*.5));", // la roca se cubre de nieve en parte: menos manchas negras
    "diffuseColor.rgb=min(alb*mix(.94,1.05,rr(P*.45))*mix(1.,1.34,wn),vec3(.88));",
    "diffuseColor.rgb+=vec3(.5,.6,.7)*step(.9965,hh(floor(P*38.)))*wn*.25;", // destellos de cristal de hielo
    "gSn=wn; vec2 nn=leeN(nN,P,.23)*wn+leeN(nR,P,.14)*wr+leeN(nH,P,.18)*wh;",
    "float sa=sin(dot(P,vec2(.8,.6))*2.2+rr(P*.25)*3.)*.5+.5; gNr=(nn*.9+vec2(.8,.6)*(sa-.5)*.10*wn)*mix(1.,.3,smoothstep(40.,190.,length(vMundo-cameraPosition)));", // sastrugi: surcos del viento
    "float moj=1.-smoothstep(.0,.25,vMundo.y-uAgua); diffuseColor.rgb*=mix(1.,.8,moj*step(0.,vMundo.y-uAgua));"
  ].join("\n");
  var LEE_GLSL = [
    "vec4 lee(sampler2D t,vec2 p,float e){ float k=rr(p*.31)*.6+rr(p*1.3+4.)*.4; vec2 a=p*e, b=mat2(.8,.6,-.6,.8)*p*e*.71+vec2(.37,.71); return mix(texture2D(t,a),texture2D(t,b),smoothstep(.38,.62,k)); }",
    "vec2 leeN(sampler2D t,vec2 p,float e){ float k=rr(p*.31)*.6+rr(p*1.3+4.)*.4; vec2 a=p*e, b=mat2(.8,.6,-.6,.8)*p*e*.71+vec2(.37,.71); vec2 na=texture2D(t,a).rg*2.-1., nb=mat2(.8,.6,-.6,.8)*(texture2D(t,b).rg*2.-1.); return mix(na,nb,smoothstep(.38,.62,k)); }"
  ].join("\n");

  function* suelo(THREE, estado) {
    var un = {
      tN: { value: textura(THREE, "nieve", { aniso: 8 }) }, nN: { value: textura(THREE, "nieve_n", { dato: 1, aniso: 8 }) },
      tR: { value: textura(THREE, "roca", { aniso: 8 }) }, nR: { value: textura(THREE, "roca_n", { dato: 1, aniso: 8 }) },
      tH: { value: textura(THREE, "hielo", { aniso: 8 }) }, nH: { value: textura(THREE, "hielo_n", { dato: 1, aniso: 8 }) }
    };
    var mat = GT.vestir(THREE, new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, envMapIntensity: 0.6 }), {
      id: "c163suelo", uniforms: un,
      vCab: "attribute vec4 aPeso; varying vec4 vPeso; varying vec3 vNW;", vCue: "vPeso=aPeso; vNW=normalize(mat3(modelMatrix)*normal);",
      cab: "varying vec4 vPeso; varying vec3 vNW; uniform sampler2D tN,nN,tR,nR,tH,nH; vec2 gNr; float gSn;\n" + LEE_GLSL,
      color: SUELO_COLOR,
      normal: "{ vec3 nw=normalize((vec4(normal,0.)*viewMatrix).xyz); nw=normalize(nw+vec3(gNr.x,0.,gNr.y)); normal=normalize((viewMatrix*vec4(nw,0.)).xyz); }",
      rug: "float roughnessFactor=mix(mix(.55,.9,vPeso.y),.22,vPeso.z);",
      ao: "mix(.45,1.,vAO.r)"
    });
    var m = new THREE.Mesh(yield* losetas(THREE, mat), mat); m.receiveShadow = true; m.name = "frio_suelo";
    estado.suelo.add(m); estado.grupo.add(estado.suelo); estado.mallaSuelo = [{ geo: m.geometry }]; AM.indexar(estado.mallaSuelo);
  }
  /** pesos del suelo por vértice: x nieve, y roca (pendiente), z hielo (orilla y pie del glaciar), w nieve pisada (caminos) */
  function* losetas(THREE, mat) {
    var FX = [-LADO, -260, -200, -140, -110, -50, 10, 70, 120, 170, 230, LADO], FZ = [-LADO, -260, -200, -150, -100, -50, 0, 50, 100, 140, 210, LADO]; // losetas de ~60 m: solo la orilla va fina
    var geos = [];
    function tramo(a, b, paso) { var n = Math.max(1, Math.ceil((b - a) / paso)), o = []; for (var i = 0; i <= n; i++) o.push(a + (b - a) * i / n); return o; }
    for (var i = 0; i < FX.length - 1; i++) for (var j = 0; j < FZ.length - 1; j++) {
      var x0 = FX[i], x1 = FX[i + 1], z0 = FZ[j], z1 = FZ[j + 1], fina = false, orilla = false;
      for (var x = x0; x <= x1; x += 8) for (var z = z0; z <= z1; z += 8) { if (Math.abs(costaD(x, z)) < 12 || Math.max(Math.abs(x - TRINCHERA.x) - TRINCHERA.hx, Math.abs(z - TRINCHERA.z) - TRINCHERA.hz) < 0) orilla = true; if (aObra(x, z) < 12 || aSenda(x, z) < 6) fina = true; }
      var monte = false; for (x = x0; x <= x1 && !monte; x += 16) for (z = z0; z <= z1 && !monte; z += 16) if (pesoMontana(x, z) > 0.02) monte = true;
      var paso = orilla ? 2 : fina ? 4 : monte ? 6 : 9; // orilla 2 m, ciudad 4 m (con la ciudad densa, 3 m superaba el presupuesto de triángulos), monte 6 m, llano lejano 9 m
      geos.push(yield* losetaSuelo(THREE, tramo(x0, x1, paso), tramo(z0, z1, paso)));
    }
    return geos.length === 1 ? geos[0] : fundir(THREE, geos);
  }
  /** une geometrías no indexadas o indexadas con los mismos atributos */
  function fundir(THREE, geos) {
    var pos = [], nor = [], ao = [], pe = [], idx = [], base = 0;
    geos.forEach(function (g) {
      var p = g.attributes.position, n = g.attributes.normal, a = g.attributes.aAO, w = g.attributes.aPeso;
      for (var k = 0; k < p.count; k++) { pos.push(p.getX(k), p.getY(k), p.getZ(k)); nor.push(n.getX(k), n.getY(k), n.getZ(k)); ao.push(a.getX(k), a.getY(k), a.getZ(k)); pe.push(w.getX(k), w.getY(k), w.getZ(k), w.getW(k)); }
      var ix = g.index.array; for (k = 0; k < ix.length; k++) idx.push(ix[k] + base); base += p.count;
    });
    var o = new THREE.BufferGeometry();
    o.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    o.setAttribute("aAO", new THREE.Float32BufferAttribute(ao, 3)); o.setAttribute("aPeso", new THREE.Float32BufferAttribute(pe, 4)); o.setIndex(idx);
    return o;
  }
  function* losetaSuelo(THREE, xs, zs) {
    xs = [2 * xs[0] - xs[1]].concat(xs, 2 * xs[xs.length - 1] - xs[xs.length - 2]); zs = [2 * zs[0] - zs[1]].concat(zs, 2 * zs[zs.length - 1] - zs[zs.length - 2]);
    var g = yield* GT.rejilla(THREE, xs, zs, altura); g.computeVertexNormals(); yield;
    var nx = xs.length, nz = zs.length, p = g.attributes.position, nm = g.attributes.normal, n = p.count, ao = new Float32Array(n * 3), peso = new Float32Array(n * 4);
    for (var i = 0; i < n; i++) {
      if (i % 256 === 0) yield;
      var x = p.getX(i), z = p.getZ(i), dm = costaD(x, z), seg = segCosta, ny = nm.getY(i), dl = -dm;
      var nr = ruido(x * 0.8 + 3, z * 0.8), wG = pesoG(x, z);
      var roca = suave(0.66, 0.36, ny + (nr - 0.5) * 0.12) * (dl > -1.5 ? 1 : 0.6); // roca solo en aristas empinadas; el resto del monte, nieve
      // hielo solo en la orilla: el pie del glaciar en tierra es nieve (antes una lona azul de 22 m)
      var hielo = Math.max(1 - suave(-0.5, 3.5, Math.abs(dm) + (nr - 0.5) * 2), wG * suave(0, 3, dl) * (1 - suave(4, 9, dl)));
      // las paredes de la bahía son hielo; la roca queda para los montes
      var alp = pesoMontana(x, z); hielo = Math.max(hielo, roca * 0.95 * (1 - alp)); roca *= mezcla(0.12, 1, alp);
      var camino = 1 - suave(1.2, 2.4, aSenda(x, z) + (nr - 0.5) * 0.8);
      var nieve = Math.max(0.05, 1 - roca * 0.9);
      peso[i * 4] = nieve * (1 - hielo) * (1 - camino * 0.4); peso[i * 4 + 1] = roca * (1 - hielo); peso[i * 4 + 2] = hielo; peso[i * 4 + 3] = camino * (1 - hielo * 0.5);
      var ob = aObra(x, z);
      ao[i * 3] = mezcla(0.72, 1, suave(-2, 8, ob)) * (dl > 0 ? 1 : 0.8); // sombra de contacto que se extiende a los edificios
      ao[i * 3 + 1] = 0; ao[i * 3 + 2] = 0;
    }
    for (i = 0; i < n; i++) { // el faldón exterior tapa la junta con la loseta vecina
      var c = i % nx, f = (i / nx) | 0;
      if (c && f && c < nx - 1 && f < nz - 1) continue;
      // baja desde el vértice real más cercano: si el de relleno cae fuera de un sitio aplanado, dejaba un escalón
      var src = Math.max(1, Math.min(nz - 2, f)) * nx + Math.max(1, Math.min(nx - 2, c));
      p.setXYZ(i, p.getX(src), p.getY(src) - 1.2, p.getZ(src));
    }
    g.setAttribute("aAO", new THREE.BufferAttribute(ao, 3)); g.setAttribute("aPeso", new THREE.BufferAttribute(peso, 4)); g.computeBoundingSphere();
    return g;
  }

  // ---------- anillos: suelo y mar más allá de la caja de 640 m, hasta 3200 m ----------
  function* anillos(THREE, fn, r0, r1, NA, plano) {
    // anillos finos hasta 1000 m, donde están las montañas (con 96 divisiones salían conos); más separados lejos
    var radios = []; for (var r = r0; r < r1; r *= plano ? 1.12 : r < 700 ? 1.025 : r < 1000 ? 1.05 : 1.12) radios.push(r);
    var n = NA * radios.length, pos = new Float32Array(n * 3), prof = new Float32Array(n), idx = [];
    for (var j = 0; j < radios.length; j++) {
      yield;
      for (var i = 0; i < NA; i++) { // la vuelta se cierra con índices: sin costura de normales en el ángulo 0
        var a = i / NA * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = mezcla(1 / Math.max(Math.abs(c), Math.abs(s)), 1, suave(6, 26, j));
        var x = c * radios[j] * q, z = s * radios[j] * q, k = j * NA + i, h = plano ? AGUA : fn(x, z);
        pos[k * 3] = x; pos[k * 3 + 2] = z; pos[k * 3 + 1] = plano ? AGUA : h - (j < 1 ? 0.6 : 0.05); prof[k] = plano ? 1 : AGUA - h;
        if (j) { var i1 = (i + 1) % NA; idx.push((j - 1) * NA + i, (j - 1) * NA + i1, k, k, (j - 1) * NA + i1, j * NA + i1); }
      }
    }
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aProf", new THREE.BufferAttribute(prof, 1)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  function* lejania(THREE, estado) {
    // el terreno lejano son casillas de gliese_163d_lejos.js que se generan por turnos alrededor de la cámara
    var tierraMat = GT.vestir(THREE, new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.5 }), {
      id: "c163lejos", vCab: "attribute vec2 aBanda; varying vec2 vBanda; varying vec3 vNW;", vCue: "vBanda=aBanda; vNW=normalize(mat3(modelMatrix)*normal);", cab: "varying vec2 vBanda; varying vec3 vNW;",
      // normal por píxel: relieve fino con gradiente de ruido, más marcado en laderas (la malla lejana tiene 3-4 m de paso)
      normal: "{ vec2 q=vMundo.xz*.9; float e=.15; float h0=rr(q); vec2 gq=vec2(rr(q+vec2(e,0.))-h0,rr(q+vec2(0.,e))-h0)/e; float st=1.-smoothstep(.75,.95,normalize(vNW).y); float dc=exp(-length(vMundo-cameraPosition)*.004); vec2 qs=vec2(dot(vMundo.xz,vec2(.8,.6))*.05,dot(vMundo.xz,vec2(-.6,.8))*.32); float s0=rr(qs); gq=gq*(1.+2.*dc)+vec2(-.6,.8)*(rr(qs+vec2(0.,.2))-s0)*14.*dc*(1.-st); vec3 nw=normalize((vec4(normal,0.)*viewMatrix).xyz); nw=normalize(nw+vec3(gq.x,0.,gq.y)*(.012+.03*st)); normal=normalize((viewMatrix*vec4(nw,0.)).xyz); }",
      // acantilado de hielo azul con estrías verticales al pie; roca oscura solo en las paredes de los picos; el resto, nieve
      color: "float nv=normalize(vNW).y; float rn=rr(vMundo.xz*.03)*.7+rr(vMundo.xz*.11)*.3; float al=vMundo.y;" +
        "float rf=rr(vMundo.xz*vec2(.31,.23)+al*.21)*.6+rr(vMundo.xz*.83+al*.4)*.4; float pared=1.-smoothstep(.62,.80,nv+(rn-.5)*.25+(rf-.5)*.55), pico=smoothstep(44.,72.,al+rn*22.);" +
        "vec3 an=abs(normalize(vNW)); float qx=smoothstep(-.15,.15,an.z-an.x), t0=mix(vMundo.z,vMundo.x,qx); float est=rr(vec2(t0*.11,al*.015))*.55+rr(vec2(t0*.38,al*.04))*.3+rr(vec2(t0*.05,al*.35))*.15;" +
        "vec3 hielo=mix(vec3(.16,.42,.55),vec3(.62,.80,.88),smoothstep(.25,.75,est)*.7+.3*smoothstep(0.,34.,al));" +
        "vec3 roca=mix(vec3(.10,.12,.15),vec3(.27,.30,.34),est*.6+rf*.4);" +
        "vec3 nieve=mix(vec3(.60,.68,.78),vec3(.78,.81,.85),smoothstep(.3,.7,rn));" +
        "diffuseColor.rgb=mix(nieve,mix(hielo,roca,pico),pared);",
        // las caras que miran al sol de frente y al lado en sombra se leían grises: relleno de cielo solo lejos (sin corte con el suelo)
        // la casilla nueva aparece ya fundida con la bruma (vBanda: distancias de fundido de su nivel)
        antes: "{ float lf=smoothstep(240.,640.,length(vMundo-cameraPosition)); outgoingLight+=diffuseColor.rgb*vec3(.34,.37,.42)*lf*min(1.,fogColor.b*1.7); } { float fd=.9*smoothstep(vBanda.x,vBanda.y,length(vMundo-cameraPosition)); outgoingLight=mix(outgoingLight,fogColor,fd); }"
    });
    if (window.Gliese163DLejos) estado.lejos = window.Gliese163DLejos.crear(THREE, estado, altura, tierraMat);
    // el mar llega a 6,4 km: la cámara puede alejarse del centro sin ver el borde del disco
    var mar = new THREE.Mesh(yield* anillos(THREE, null, LADO - 4, 6400, 200, true), estado.matAgua); mar.renderOrder = 1; mar.onBeforeRender = estado.reflejar; mar.name = "frio_mar_lejos";
    estado.agua.add(mar);
  }

  // ---------- agua: mar y río con reflejo plano a baja resolución y placas de hielo ----------
  /** calma del mar: el río y el estrecho frente a la ciudad casi no tienen ola (0..1) */
  function calmaMar(x, z) {
    var rio = suave(-1, 4, rioM(x, z)), est = 0.8 * (1 - suave(110, 330, Math.hypot(x, z + 110)));
    return Math.max(rio * 0.9, est);
  }
  /** hielo flotante del mar (0..1): más junto a la orilla, al glaciar y en el estrecho; con un parche de ruido grande */
  function hieloMar(x, z) {
    var orilla = 1 - suave(0, 6, AGUA - altura(x, z));
    var gl = 0.8 * (1 - suave(6, 60, Math.abs(x + 112 + Math.min(0, z + 26) * -0.36))), est = 0.35 * (1 - suave(20, 90, Math.hypot(x - 20, z - 10)));
    var parche = suave(0.02, 0.45, ruido(x * 0.012 + 5, z * 0.012 + 9));
    return (0.03 + 0.55 * Math.max(Math.max(orilla, gl), est)) * parche;
  }
  /** material de la lámina plana lejana (sin CERCA): reflejo, espuma y placas; el atributo aProf sigue siendo el contrato */
  function materialAgua(THREE, rt, MR) { return EA.material(THREE, { rt: rt, MR: MR, cerca: false }); }
  /** caja de agua: rejilla de 2,5 m solo en los triángulos con algo mojado */
  function* aguaCaja(THREE, estado) {
    var xs = []; for (var v = -LADO; v <= LADO + 1e-6; v += 5) xs.push(v); // 5 m: el agua es plana y el reflejo la suaviza
    var nx = xs.length, pos = new Float32Array(nx * nx * 3), prof = new Float32Array(nx * nx), idx = [];
    for (var j = 0; j < nx; j++) {
      yield;
      for (var i = 0; i < nx; i++) {
        var k = j * nx + i, x = xs[i], z = xs[j], h = altura(x, z);
        pos[k * 3] = x; pos[k * 3 + 1] = AGUA; pos[k * 3 + 2] = z; prof[k] = AGUA - h;
      }
    }
    for (j = 0; j < nx - 1; j++) for (i = 0; i < nx - 1; i++) {
      var a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      if (prof[a] > -0.05 || prof[b] > -0.05 || prof[c] > -0.05 || prof[d] > -0.05) idx.push(a, c, b, b, c, d);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aProf", new THREE.BufferAttribute(prof, 1)); g.setIndex(idx);
    var m = new THREE.Mesh(g, estado.matAgua); m.renderOrder = 1; m.onBeforeRender = estado.reflejar; m.name = "frio_mar";
    estado.agua.add(m);
  }
  /** reflejo plano del mar y del río: 512 x 288, cada dos cuadros; solo los objetos grandes (lo pequeño va en userData.ocultar) */
  function crearReflejo(THREE, estado, rt, MR) {
    var cam = new THREE.PerspectiveCamera(), plano = new THREE.Plane(), v4 = new THREE.Vector4(), q = new THREE.Vector4(), dir = new THREE.Vector3(), ojo = new THREE.Vector3(), rot = new THREE.Matrix4(), dentro = false, marca = -1, cuadro = 0;
    return function reflejar(R, escena, camara) {
      var ud = estado.agua.userData;
      if (marca === ud.cuadro) return; marca = ud.cuadro;
      ojo.setFromMatrixPosition(camara.matrixWorld);
      if (dentro || !camara.isPerspectiveCamera || ojo.y <= AGUA) return;
      if (cuadro++ % ud.cada) return;
      dentro = true;
      rot.extractRotation(camara.matrixWorld);
      dir.set(0, 0, -1).applyMatrix4(rot).add(ojo);
      cam.position.set(ojo.x, 2 * AGUA - ojo.y, ojo.z);
      cam.up.set(0, 1, 0).applyMatrix4(rot); cam.up.y *= -1;
      cam.lookAt(dir.x, 2 * AGUA - dir.y, dir.z);
      cam.far = camara.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(camara.projectionMatrix);
      MR.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      // plano cercano oblicuo: lo que está bajo el agua no entra en el reflejo
      plano.set(dir.set(0, 1, 0), -AGUA + 0.02).applyMatrix4(cam.matrixWorldInverse);
      v4.set(plano.normal.x, plano.normal.y, plano.normal.z, plano.constant);
      var e = cam.projectionMatrix.elements;
      q.set((Math.sign(v4.x) + e[8]) / e[0], (Math.sign(v4.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      v4.multiplyScalar(2 / v4.dot(q));
      e[2] = v4.x; e[6] = v4.y; e[10] = v4.z + 1; e[14] = v4.w;
      var antes = R.getRenderTarget(), sombra = R.shadowMap.autoUpdate, oc = ud.ocultar, vis = oc.map(function (o) { var w = o.visible; o.visible = false; return w; });
      estado.agua.visible = false; R.shadowMap.autoUpdate = false;
      // el gigante y sus anillos no entran en el reflejo: su disco pardo, teñido por el agua, dejaba una cuña oscura
      var pl = estado.cielo ? estado.cielo.uniforms.uPlaneta : null; if (pl) pl.value = 0;
      R.setRenderTarget(rt); R.clear(); R.render(escena, cam);
      if (pl) pl.value = estado.agujero ? 0 : 1; // Sgr A* Glacies: sin gigante anillado en el cielo
      R.shadowMap.autoUpdate = sombra; R.setRenderTarget(antes); estado.agua.visible = true;
      oc.forEach(function (o, i) { o.visible = vis[i]; });
      if (camara.viewport) R.state.viewport(camara.viewport);
      dentro = false;
    };
  }

  // ---------- glaciar: cascadas de agua animada con bruma ----------
  var BRUMA_VERT = "attribute vec4 aS; uniform float uT,uSube,uAlto; varying float vA; void main(){ float f=fract(uT*(.35+aS.w*.5)+aS.x); vec3 p=position+vec3(sin(f*5.+aS.y*6.)*(.6+f*1.6)+f*(aS.z-.5)*2.,f*uSube,cos(f*4.+aS.z*6.)*(.6+f*1.6)); vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=(.5+aS.y*.7+f*1.5)*uAlto/max(-mv.z,.5); vA=(1.-f)*(1.-f)*.55; }";
  var BRUMA_FRAG = "varying float vA; uniform vec3 uCol; void main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2.; float a=vA*(1.-smoothstep(.3,1.,r)); if(a<.004) discard; gl_FragColor=vec4(uCol,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}";
  function bruma(THREE, pos, subida, col, n) {
    var A = [], R = GT.azar(n || 9), g = new THREE.BufferGeometry();
    for (var i = 0; i < pos.length / 3; i++) A.push(R(), R(), R(), R());
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aS", new THREE.Float32BufferAttribute(A, 4));
    var m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uT: U.uT, uSube: { value: subida }, uAlto: U.uAlto, uCol: { value: new THREE.Color(col) } }, transparent: true, depthWrite: false, vertexShader: BRUMA_VERT, fragmentShader: BRUMA_FRAG }));
    m.frustumCulled = false; m.renderOrder = 4; return m;
  }
  /** normal del litoral hacia el mar, y el punto de la costa más cercano */
  function normalMar(x, z) {
    costaD(x, z); var a = SEGS[segCosta].a, b = SEGS[segCosta].b, tx = b[0] - a[0], tz = b[1] - a[1], L = Math.hypot(tx, tz);
    var nx = -tz / L, nz = tx / L;
    if (costaD(x + nx * 3, z + nz * 3) > 0) return { x: nx, z: nz, tx: tx / L, tz: tz / L };
    return { x: -nx, z: -nz, tx: tx / L, tz: tz / L };
  }
  /** cascadas del glaciar: lámina, gotas y bruma con el efecto común; la posición sale de CASCADAS al montar */
  function crearCascadas(THREE, estado) {
    var g = new THREE.Group(); g.name = "frio_cascadas"; estado.brumas = [];
    var rayo = new THREE.Raycaster(), muros = estado.edificios.filter(function (e) { return /glaciar/.test(e.name); });
    estado.grupo.updateMatrixWorld(true);
    CASCADAS.forEach(function (c) {
      var n = normalMar(c[0], c[1]), sale = 0, cima = -1e9, o0 = new THREE.Vector3(), dir = new THREE.Vector3(-n.x, 0, -n.z), ancho = c[2] || 8.5;
      function toca(x, y, z, d) { o0.set(x, y, z); estado.grupo.localToWorld(o0); rayo.set(o0, d); rayo.far = 60; return rayo.intersectObjects(muros, true)[0]; }
      // cuánto sobresale el hielo en el ancho del salto, y a qué altura queda el borde: el agua cae por delante, no dentro
      for (var l = -1; l <= 1; l += 0.5) for (var y = 6; y < 40; y += 5) { var hc = toca(c[0] + n.x * 40 - n.z * l * ancho * 0.5, y, c[1] + n.z * 40 + n.x * l * ancho * 0.5, dir); if (hc) sale = Math.max(sale, 40 - hc.distance); }
      var F = { x: c[0] + n.x * (sale + 0.3), z: c[1] + n.z * (sale + 0.3) }, abajo = new THREE.Vector3(0, -1, 0);
      for (l = 1; l < 5; l++) { var ha = toca(F.x - n.x * l, 60, F.z - n.z * l, abajo); if (ha) cima = Math.max(cima, 60 - ha.distance); }
      if (cima < 0) cima = 40;
      var o = { x: F.x, z: F.z, nx: n.x, nz: n.z, ancho: ancho, alto: cima + 0.35 - AGUA + 0.5, labio: 5, solape: 2.1, base: AGUA - 0.5, color: 0xa9c8d8, luz: 0xfafdff };
      if (window.EfectosVDB) { // bruma volumétrica (OpenVDB) al pie; si el archivo falta, la de puntos
        o.bruma = false;
        var P = []; for (var i = 0; i < 7; i++) P.push([o.x + n.x * (2 + i % 3) - n.z * (i / 6 - 0.5) * 17, AGUA, o.z + n.z * (2 + i % 3) + n.x * (i / 6 - 0.5) * 17, 0.8 + 0.25 * (i % 2)]);
        var b = window.EfectosVDB.crear(THREE, "bruma", { posiciones: P, "tamaño": 13, color: 0xf2f7fb, viento: [n.x * 0.6 + 0.3, n.z * 0.6] });
        estado.brumas.push(b); g.add(b); estado.agua.userData.ocultar.push(b);
      }
      g.add(EA.crearCascada(THREE, o), EA.crearSalpicaduras(THREE, o));
    });
    estado.grupo.add(g);
  }

  // ---------- ciudad: edificios, pasarelas, puente, trinchera y plataforma ----------
  function ponerModelo(THREE, M, GLB, estado, m, x, y, z, rot, esc) {
    var partes = GLB[m]; if (!partes) return null;
    var g = new THREE.Group(); g.name = "c163_" + m; g.position.set(x, y, z); g.rotation.y = rot; if (esc && esc.length) g.scale.fromArray(esc); else g.scale.setScalar(esc || 1);
    partes.forEach(function (pt) {
      var mesh = new THREE.Mesh(pt.geo, mat(M, pt.mat)); mesh.name = pt.nombre;
      // a media distancia una torre con 40 celdas se deshilacha: celdas de 0,6 m para torres y barrios
      if (!pt.lejos) pt.lejos = pt.geo.index ? GT.agrupar(THREE, pt.geo, /^(torre|barrio)/.test(m) ? 160 : 40) : pt.geo;
      // el ascensor (703 m) se corta si pasa a la versión agrupada de lejos: se queda la malla completa
      mesh.userData.cerca = pt.geo; mesh.userData.lejos = /^(ascensor|cupula|glaciar)/.test(m) ? pt.geo : pt.lejos; // y las cúpulas perdían su malla de hexágonos
      mesh.castShadow = !/^(vidrio|luz)/.test(pt.mat); mesh.receiveShadow = m !== "banquisa"; // la sombra del acantilado dejaba las placas de hielo casi negras
      g.add(mesh);
    });
    estado.grupo.add(g); estado.edificios.push(g); g.userData.solido = estado.andar.solido(partes, x, y, z, rot, esc); return g;
  }
  /** modelos que se repiten en la ciudad: van en InstancedMesh (construirCiudadLotes), no como grupos sueltos */
  var INSTANCIADOS = { torre_b: 1, torre_c: 1, bloque_a: 1, bloque_b: 1, bloque_habitacional: 1, barrio: 1 };
  function* ciudad(THREE, M, GLB, estado) {
    var R = GT.azar(4242), i;
    EDIF.forEach(function (e, k) {
      if (INSTANCIADOS[e.m]) return;
      if (e.m === "plataforma") { ponerModelo(THREE, M, GLB, estado, e.m, e.x, altura(e.x, e.z) + 0.02, e.z, 0); return; }
      // altura() ya eleva cada sitio a su plataforma (el peñasco de pen incluido)
      ponerModelo(THREE, M, GLB, estado, e.m, e.x, altura(e.x, e.z) + 0.02, e.z, e.rot, e.esc);
    });
    yield;
    PASARELAS.forEach(function (p) { ponerModelo(THREE, M, GLB, estado, "pasarela", p[0], altura(p[0], p[1]), p[1], -Math.atan2(p[5] - p[3], p[4] - p[2])); });
    // pasarelas entre islas: piezas de 10 m en serie, con el eje X de la pieza hacia B (base en y 0: el tablero queda a 1,1 m)
    PUENTES_PASARELA.forEach(function (p) {
      var L = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), n = Math.ceil(L / 10.1), th = -Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]);
      for (var k = 0; k < n; k++) { var t = (k + 0.5) / n; ponerModelo(THREE, M, GLB, estado, "pasarela", p[0][0] + (p[1][0] - p[0][0]) * t, 0, p[0][1] + (p[1][1] - p[0][1]) * t, th); }
    });
    // placas de hielo roto en primer plano, flotando en el agua
    PLACAS.forEach(function (q) { ponerModelo(THREE, M, GLB, estado, q[0], q[1], AGUA, q[2], q[3], q[4]); });
    ponerModelo(THREE, M, GLB, estado, "puente", PUENTE.x, 0, PUENTE.z, 0);
    PUENTES_ARCO.forEach(function (p) { ponerModelo(THREE, M, GLB, estado, "puente_arco", p.x, 0, p.z, p.rot); });
    ponerModelo(THREE, M, GLB, estado, "trinchera", TRINCHERA.x, alturaBase(TRINCHERA.x, TRINCHERA.z) + 0.15, TRINCHERA.z, 0);
    piezas().forEach(function (q) { ponerModelo.apply(null, [THREE, M, GLB, estado].concat(q)); });
    // sin bloques de roca alrededor del peñasco de la torre de control: se leían como cajas negras; el peñasco es terreno
    // témpanos: se mecen despacio sobre el mar
    estado.tempanos = [];
    TEMPANOS.forEach(function (t) {
      if (costaD(t[1], t[2]) < 3) return;
      var g = ponerModelo(THREE, M, GLB, estado, "iceberg_" + t[0], t[1], AGUA, t[2], R() * 6.28, t[3]);
      if (g) estado.tempanos.push({ g: g, x: t[1], z: t[2], r: g.rotation.y, f: 0.2 + R() * 0.2, p: R() * 6.28 });
    });
    yield;
    // torre de ventilación: vapor de la chimenea
    var vx = VENT.x, vz = VENT.z, yv = altura(vx, vz) + 58, vapor = bruma(THREE, [vx, yv, vz, vx + 0.5, yv, vz - 0.5, vx - 0.5, yv + 1, vz + 0.5, vx, yv - 1, vz + 0.3, vx + 1, yv + 0.5, vz - 0.4, vx - 1, yv, vz + 0.8, vx + 0.2, yv - 0.5, vz + 0.1, vx - 0.2, yv + 0.5, vz - 0.1], 18, 0xe8eef3, 33);
    vapor.name = "frio_vapor"; estado.grupo.add(vapor);
    estado.bruma = vapor;
    estado.luces = [];
    MUELLES.forEach(function (poly) { muelle(THREE, M, estado, poly); });
    // de noche: balizas en los muelles, en las pasarelas y en lo alto de las torres (una sola llamada de dibujo)
    PUENTES_PASARELA.forEach(function (p) { var L = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]); for (var s = 4; s < L; s += 9) estado.luces.push(p[0][0] + (p[1][0] - p[0][0]) * s / L, 4.9, p[0][1] + (p[1][1] - p[0][1]) * s / L); });
    EDIF.forEach(function (e) { if (/^torre|ascensor/.test(e.m)) estado.luces.push(e.x, altura(e.x, e.z) + e.h + 1, e.z); });
    var gl = new THREE.BufferGeometry(); gl.setAttribute("position", new THREE.Float32BufferAttribute(estado.luces, 3));
    M.luces = new THREE.ShaderMaterial({ uniforms: { uAlto: U.uAlto, uN: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: "uniform float uAlto; varying float vAl; void main(){ vAl=position.y; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(1.5*uAlto/max(-mv.z,1.),2.5,40.); }",
      fragmentShader: "uniform float uN; varying float vAl; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=pow(max(1.-r,0.),2.2)*uN; if(a<.004) discard; gl_FragColor=vec4((vAl>12.?vec3(1.,.22,.14):vec3(1.,.72,.38))*1.6,a); }" });
    var pl = new THREE.Points(gl, M.luces); pl.name = "frio_luces"; pl.frustumCulled = false; pl.renderOrder = 5; estado.grupo.add(pl);
    return true;
  }

  /** repetidos de la ciudad: InstancedMesh por pieza con la malla completa (sin LOD); repartir() elige cuáles dibujar */
  function mallaCiudad(THREE, M, partes, cupo, tono) {
    var im0 = null;
    return partes.map(function (pt) {
      var im = new THREE.InstancedMesh(pt.geo, mat(M, pt.mat), cupo);
      if (im0) im.instanceMatrix = im0.instanceMatrix; else im0 = im;
      if (tono) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cupo * 3), 3);
      im.count = 0; im.frustumCulled = false; im.name = "c163_lote_" + pt.nombre;
      return im;
    });
  }
  function construirCiudadLotes(THREE, M, GLB, estado) {
    var lotes = [], g = estado.grupo, mt = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), grupos = {}, RT = GT.azar(77);
    EDIF.forEach(function (d) { if (INSTANCIADOS[d.m] && GLB[d.m]) (grupos[d.m] || (grupos[d.m] = [])).push(d); });
    Object.keys(grupos).forEach(function (t) {
      var lista = grupos[t], partes = GLB[t], mArr = [], cArr = [], n = lista.length;
      lista.forEach(function (d) {
        e.set(0, d.rot || 0, 0); q.setFromEuler(e); p.set(d.x, altura(d.x, d.z) + 0.02, d.z); s.setScalar(d.esc || 1); estado.andar.solido(partes, d.x, p.y, d.z, d.rot, d.esc);
        mt.compose(p, q, s); mArr.push(mt.clone()); var v = 0.76 + 0.24 * RT(), cal = RT() < 0.22 ? 0.05 : -0.03; // tono propio: blancos, grises azulados y algún crema
        cArr.push(/^torre/.test(t) ? new THREE.Color(1, 1, 1).multiplyScalar(0.9 + 0.1 * RT()) : new THREE.Color(v + cal, v, v - cal));
      });
      var lote = { tipo: t, cupo: n, casillas: GT.encasillar({ m: mArr, c: cArr }, 24), vivas: [], roca: false, menuda: false, guarda: 60, alcance: 900 };
      lote.niveles = [{ d: Infinity, im: mallaCiudad(THREE, M, partes, n, true) }];
      // fuera del reflejo del agua: la ciudad ocupa casi todo el presupuesto de triángulos y el reflejo la dibujaba otra vez
      lote.niveles[0].im.forEach(function (im) { im.receiveShadow = true; g.add(im); estado.agua.userData.ocultar.push(im); });
      // sombra: las mismas piezas; moverSombra() llena las casillas cercanas al sol y onBeforeShadow fija el número
      // la sombra no se ve de cerca: usa la malla agrupada (celdas de 60) para no pagar dos veces los triángulos
      var partesSombra = partes.map(function (pt) { return { nombre: pt.nombre, mat: pt.mat, geo: pt.sombra || (pt.sombra = pt.geo.index ? GT.agrupar(THREE, pt.geo, 60) : pt.geo) }; });
      lote.sombra = mallaCiudad(THREE, M, partesSombra, n);
      lote.sombra.forEach(function (im, j) {
        im.castShadow = !/^(vidrio|luz)/.test(partes[j].mat); im.receiveShadow = true;
        im.onBeforeShadow = function () { im.count = lote.nSombra || 0; }; im.onAfterShadow = function () { im.count = 0; }; g.add(im);
      });
      lotes.push(lote);
    });
    return lotes;
  }
  /** muelle: borde de hormigón de 1,5 m sobre el agua pegado a la orilla real (no a la polilínea) y pantalanes */
  function muelle(THREE, M, estado, poly) {
    var TOP = AGUA + 1.5, BOT = AGUA - 3, PL = AGUA + 1.25, pos = [], nor = [], ao = [], uv = [], S = [], i, k;
    // orilla suave: Catmull-Rom sobre la polilínea del sur del mar (del glaciar a la punta de la ciudad)
    var C = GT.curva(poly, false, 16);
    C.forEach(function (c0) {
      // se pega al cero de costaD: el ruido de la costa aparta la línea real hasta ±2,5 m
      var n = normalMar(c0[0], c0[1]), lo = -6, hi = 6;
      if (costaD(c0[0] + n.x * lo, c0[1] + n.z * lo) < 0 && costaD(c0[0] + n.x * hi, c0[1] + n.z * hi) > 0) {
        for (k = 0; k < 14; k++) { var mid = (lo + hi) / 2; if (costaD(c0[0] + n.x * mid, c0[1] + n.z * mid) < 0) lo = mid; else hi = mid; }
        S.push({ x: c0[0] + n.x * (lo + hi) / 2, z: c0[1] + n.z * (lo + hi) / 2, nx: n.x, nz: n.z, rio: rioM(c0[0], c0[1]) });
      }
    });
    // contorno suave: promedio de 5 puntos y normal recalculada por la tangente (los codos de la costa no dejan picos)
    // cuatro pasadas de ventana ±3: con dos quedaban codos visibles en el tramo del glaciar
    for (var pas = 0; pas < 4; pas++) {
      var T0 = S.map(function (p) { return { x: p.x, z: p.z, rio: p.rio }; });
      for (i = 0; i < S.length; i++) {
        var a0 = T0[Math.max(0, i - 3)], a1 = T0[Math.min(S.length - 1, i + 3)];
        S[i].x = (a0.x + a1.x + T0[i].x * 2 + T0[Math.max(0, i - 1)].x + T0[Math.min(S.length - 1, i + 1)].x) / 6;
        S[i].z = (a0.z + a1.z + T0[i].z * 2 + T0[Math.max(0, i - 1)].z + T0[Math.min(S.length - 1, i + 1)].z) / 6;
      }
    }
    for (i = 0; i < S.length; i++) {
      var ta = S[Math.max(0, i - 1)], tb = S[Math.min(S.length - 1, i + 1)], tl = Math.hypot(tb.x - ta.x, tb.z - ta.z) || 1;
      var nx0 = -(tb.z - ta.z) / tl, nz0 = (tb.x - ta.x) / tl;
      if (costaD(S[i].x + nx0 * 2, S[i].z + nz0 * 2) < 0) { nx0 = -nx0; nz0 = -nz0; } // hacia el mar
      S[i].nx = nx0; S[i].nz = nz0;
    }
    function tri(a, b, c3, want, ambiente) { // el orden de los vértices sigue a la normal pedida: la cara de fuera es la que se ve
      var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c3[0] - a[0], vy = c3[1] - a[1], vz = c3[2] - a[2];
      var cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      if (cx * want[0] + cy * want[1] + cz * want[2] < 0) { var t = b; b = c3; c3 = t; }
      var pared = Math.abs(want[1]) < 0.5; // UV en metros/4: (x+z, y) en paredes y (x, z) en cubiertas
      [a, b, c3].forEach(function (p) {
        pos.push(p[0], p[1], p[2]); nor.push(want[0], want[1], want[2]); ao.push(ambiente, 0, 0);
        uv.push(pared ? (p[0] + p[2]) / 4 : p[0] / 4, pared ? p[1] / 4 : p[2] / 4);
      });
    }
    function quad(a, b, c3, d, want, ambiente) { tri(a, b, c3, want, ambiente); tri(a, c3, d, want, ambiente); }
    var tramos = [];
    // tramos continuos: se corta donde desemboca el río, para que el cauce siga abierto
    var cur = [];
    for (i = 0; i < S.length; i++) {
      if (S[i].rio > -4) { if (cur.length > 1) tramos.push(cur); cur = []; continue; }
      cur.push(S[i]);
    }
    if (cur.length > 1) tramos.push(cur);
    tramos.forEach(function (T) {
      for (i = 0; i < T.length - 1; i++) {
        var A = T[i], B = T[i + 1];
        // cara superior: del borde de tierra (1,2 m) al del mar (1 m)
        var aL = [A.x - A.nx * 1.2, TOP, A.z - A.nz * 1.2], aS = [A.x + A.nx * 1.0, TOP, A.z + A.nz * 1.0];
        var bL = [B.x - B.nx * 1.2, TOP, B.z - B.nz * 1.2], bS = [B.x + B.nx * 1.0, TOP, B.z + B.nz * 1.0];
        quad(aL, bL, bS, aS, [0, 1, 0], 0.95);
        // cara del mar: hasta el fondo; la AO baja la hace parecer apoyada en el agua
        quad(aS, bS, [bS[0], BOT, bS[2]], [aS[0], BOT, aS[2]], [A.nx, 0, A.nz], 0.7);
        // cara de tierra: solo se ve donde el terreno queda por debajo de la cubierta
        quad(bL, aL, [aL[0], BOT, aL[2]], [bL[0], BOT, bL[2]], [-A.nx, 0, -A.nz], 0.6);
      }
    });
    // pantalanes: 8 como mucho, repartidos a lo largo de la orilla y fuera de la desembocadura del río
    for (i = 0; i < S.length; i += 3) estado.luces.push(S[i].x, TOP + 0.5, S[i].z);
    var npan = 0, paso = Math.max(1, Math.floor(S.length / 9));
    for (i = 0; i < S.length && npan < 8; i += paso) {
      var P0 = S[i]; if (P0.rio > -6) continue;
      var Lq = 9, W = 1.2, ex = P0.nx * Lq, ez = P0.nz * Lq, tx = -P0.nz * W, tz = P0.nx * W; // t: dirección del ancho
      var q1 = [P0.x - tx, PL, P0.z - tz], q2 = [P0.x + tx, PL, P0.z + tz], q3 = [P0.x + ex + tx, PL, P0.z + ez + tz], q4 = [P0.x + ex - tx, PL, P0.z + ez - tz];
      quad(q1, q2, q3, q4, [0, 1, 0], 0.95);
      // costados (-t y +t) y testero (hacia el mar); el lado de tierra queda dentro del muro
      var fondo = function (p) { return [p[0], AGUA - 0.5, p[2]]; };
      quad(q1, q4, fondo(q4), fondo(q1), [-tx / W, 0, -tz / W], 0.6);
      quad(q2, q3, fondo(q3), fondo(q2), [tx / W, 0, tz / W], 0.6);
      quad(q4, q3, fondo(q3), fondo(q4), [P0.nx, 0, P0.nz], 0.6);
      npan++;
    }
    if (!pos.length) return;
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute("aAO", new THREE.Float32BufferAttribute(ao, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    var m = new THREE.Mesh(geo, M.hormigon_claro); m.receiveShadow = true; m.name = "frio_muelle"; estado.andar.solido([{ geo: geo }], 0, 0, 0, 0, 1);
    estado.grupo.add(m);
  }

  // ---------- naturaleza: siembra, casillas y LOD ----------
  var CFG_VEG = {
    // alcance 260: con la versión lejana (lod1, 54 triángulos) se ven desde la vista alta; cerca usan la malla completa
    abeto_a: { cupo: 70, d0: 18, alc: 260, sombra: true }, abeto_b: { cupo: 70, d0: 18, alc: 260, sombra: true }, abeto_c: { cupo: 70, d0: 18, alc: 260, sombra: true },
    arbol_desnudo: { cupo: 30, d0: 18, alc: 260, sombra: true },
    matorral_a: { cupo: 90, d0: 12, alc: 40, menuda: true }, matorral_b: { cupo: 90, d0: 12, alc: 40, menuda: true },
    flor_algodon: { cupo: 60, d0: 10, alc: 30, menuda: true },
    roca_a: { cupo: 40, d0: 30, alc: 80, roca: true }, roca_b: { cupo: 40, d0: 30, alc: 80, roca: true }, roca_c: { cupo: 40, d0: 30, alc: 80, roca: true }, roca_d: { cupo: 40, d0: 30, alc: 80, roca: true },
    aguja_hielo: { cupo: 30, d0: 60, alc: 120, roca: true }, bloque_hielo: { cupo: 30, d0: 60, alc: 110, roca: true },
    roca_filo: { cupo: 30, d0: 30, alc: 80, roca: true }, roca_cluster: { cupo: 30, d0: 30, alc: 80, roca: true },
    farola_hielo: { cupo: 40, d0: 40, alc: 120 },
    arbol_verde: { cupo: 1100, d0: 0, alc: 420 }
  };
  var ROCAS_COSTA = ["roca_a", "roca_b", "roca_c", "roca_d", "roca_filo", "roca_cluster"];
  /** casillas de siembra: bosques en manchas al sur y al este, matorral y rocas en la orilla y al pie de los montes */
  function* sembrar() {
    var R = GT.azar(163), L = {}, ocup = {};
    function lejos(x, z, d) { var cx = Math.floor(x / d), cz = Math.floor(z / d); for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) { var a = ocup[(cx + i) + "," + (cz + j)]; if (a) for (var k = 0; k < a.length; k++) if (Math.hypot(a[k][0] - x, a[k][1] - z) < d) return false; } return true; }
    function marca(x, z, d) { var k = Math.floor(x / d) + "," + Math.floor(z / d); (ocup[k] || (ocup[k] = [])).push([x, z]); }
    function pon(t, x, z, h, s, tono) { (L[t] || (L[t] = [])).push({ x: x, y: h, z: z, s: s, ry: R() * 6.283, tono: tono }); }
    var i, x, z, dm, h;
    // bosquecillos de abetos (centro y radio): tierra firme, fuera de edificios, caminos y del campo de visión central
    // [38,92] a la derecha abajo de la vista objetivo; [-72,16] detrás de la cúpula grande, fuera del cono de la vista glaciar
    // solo en tierra firme: el altiplano del sur (detrás de la bahía) y el acantilado del este; el agua y las islas no cuentan
    var BOSQUES = [[40, 165, 22], [-60, 172, 20], [150, 170, 24], [236, 40, 14]];
    for (var b = 0; b < BOSQUES.length; b++) {
      var cuenta = 0;
      for (i = 0; i < 4000 && cuenta < 40; i++) {
        if (i % 400 === 0) yield;
        var rad = BOSQUES[b][2] * Math.sqrt(R()), ang = R() * 6.2832;
        x = BOSQUES[b][0] + rad * Math.cos(ang); z = BOSQUES[b][1] + rad * Math.sin(ang);
        if (Math.abs(x + 5) < 14 && z > 40 && z < 140) continue;
        dm = costaD(x, z); if (dm > -4) continue;
        h = altura(x, z); if (h > 40 || h < 0.5) continue;
        if (aObra(x, z) < 6 || aSenda(x, z) < 4 || rioM(x, z) > -6 || !lejos(x, z, 4.6)) continue;
        marca(x, z, 4.6); cuenta++;
        var t = R() < 0.4 ? "abeto_a" : R() < 0.5 ? "abeto_b" : "abeto_c"; if (R() < 0.12) t = "arbol_desnudo";
        pon(t, x, z, h, 0.8 + R() * 0.6);
      }
    }
    for (i = 0; i < 12000; i++) {
      if (i % 400 === 0) yield;
      x = mezcla(-300, 300, R()); z = mezcla(-300, 300, R()); dm = costaD(x, z); h = altura(x, z);
      if (dm > 0 || h > 44 || aObra(x, z) < 3 || aSenda(x, z) < 2.5 || rioM(x, z) > -2) continue;
      var pie = pesoMontana(x, z), orilla = dm > -7 && dm < -0.5;
      if (orilla || pie > 0.12) {
        if (R() > (orilla ? 0.05 : 0.04)) continue;
        if (!lejos(x, z, 6)) continue; marca(x, z, 6);
        pon(ROCAS_COSTA[Math.floor(R() * ROCAS_COSTA.length)], x, z, h, 0.5 + R() * 1.6); continue;
      }
      if (dm < -4 && dm > -40 && h < 30 && ruido(x * 0.03 + 9, z * 0.03) > 0.55 && R() < 0.02 && lejos(x, z, 6)) { marca(x, z, 6); pon("bloque_hielo", x, z, h - 0.1, 0.6 + R() * 0.8); continue; }
      if (dm < -6 && dm > -40 && h > 4 && h < 40 && z < -40 && pesoMontana(x, z) < 0.05 && R() < 0.02 && lejos(x, z, 6)) { marca(x, z, 6); pon("aguja_hielo", x, z, h - 0.4, 0.8 + R() * 1.4); continue; }
      if (dm < -3 && h > 0.5 && (h < 2.4 || h > 26 && z > 60) && ruido(x * 0.03 + 9, z * 0.03) > 0.42 && R() < 0.05 && lejos(x, z, 3)) {
        marca(x, z, 3); pon(R() < 0.7 ? "matorral_" + (R() < 0.5 ? "a" : "b") : "flor_algodon", x, z, h, 0.7 + R() * 0.7); continue;
      }
    }
    // parques de las islas (arbolado de hoja entre los edificios y junto a los muelles) y selva de las dos cúpulas
    for (b = 0; b < 4; b++) {
      var P = ISLAS[b], cx = 0, cz = 0; P.forEach(function (p) { cx += p[0] / P.length; cz += p[1] / P.length; });
      for (i = 0; i < 2600; i++) {
        if (i % 200 === 0) yield;
        x = cx + (R() - 0.5) * 140; z = cz + (R() - 0.5) * 150;
        if (!dentroPoligono(P, x, z) || borde(P, x, z) < 4 || aObra(x, z) < 1.2 || aSenda(x, z) < 4 || !lejos(x, z, 2.6)) continue;
        marca(x, z, 2.6); pon("arbol_verde", x, z, altura(x, z), 0.3 + R() * 0.42, [0.75, 0.85, 0.65]);
      }
    }
    EDIF.forEach(function (e) {
      if (!/^cupula/.test(e.m)) return;
      // loma y casquete: las mismas fórmulas que 10_ciudad_cupulas.py (colina, ALT)
      var Rc = (e.m === "cupula" ? 11 : 14) * e.esc, y0 = altura(e.x, e.z) + 2.8 * e.esc;
      for (var n = 0; n < Rc * 11; n++) {
        var an = R() * 6.2832, rr = Math.sqrt(R()) * Rc * 0.92, k2 = 1 - rr * rr / Rc / Rc, loma = 0.3 * Rc * Math.max(0, 1 - Math.pow(rr / Rc / 0.95, 2)), techo = Rc * 0.66 * Math.sqrt(k2) - loma;
        var w = R(), zona = ruido(e.x + Math.cos(an) * rr * 0.16, e.z + Math.sin(an) * rr * 0.16);
        var tono = zona > 0.62 && w < 0.7 ? [1.75, 0.95, 0.42] : w < 0.10 ? [1.9, 1.25, 0.4] : w < 0.55 ? [0.62, 0.78, 0.62] : [0.95, 1.05, 0.8];
        pon("arbol_verde", e.x + Math.cos(an) * rr, e.z + Math.sin(an) * rr, y0 + loma - 0.2, Math.min(techo * 0.8 / 6, 0.34 + R() * 0.5), tono);
      }
    });
    // farolas: una cada 14 m a un lado de cada camino, en tierra firme y fuera de los edificios
    for (var c = 0; c < CAMINOS.length; c++) for (var k = 0; k < CAMINOS[c].length - 1; k++) {
      var a = CAMINOS[c][k], b = CAMINOS[c][k + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
      for (var s = 7; s < len; s += 14) {
        x = a[0] + (b[0] - a[0]) * s / len + nx * 2.6; z = a[1] + (b[1] - a[1]) * s / len + nz * 2.6;
        if (costaD(x, z) > -3 || aObra(x, z) < 2.5) continue;
        pon("farola_hielo", x, z, altura(x, z), 1);
      }
    }
    return L;
  }
  /** árbol de hoja de 6 m: 9 tarjetas del atlas jardin (18 triángulos), con normales hacia fuera para que la copa se lea redonda */
  function arbolVerde(THREE) {
    var P = [], N = [], T = [], A = [], I = [];
    [[0, 0, 5.4, 4.6], [1.05, 0, 5.4, 4.6], [2.1, 0, 5.4, 4.6], [0.5, 1.9, 4.4, 3.6], [1.55, 1.9, 4.4, 3.6], [2.6, 1.9, 4.4, 3.6], [0.2, 3.4, 2.8, 2.6], [1.25, 3.4, 2.8, 2.6], [2.3, 3.4, 2.8, 2.6]].forEach(function (q, k) {
      var c = Math.cos(q[0]), s = Math.sin(q[0]), n = P.length / 3, u0 = k % 2 * 0.5;
      [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]].forEach(function (e) {
        var x = c * e[0] * q[2], z = s * e[0] * q[2], y = q[1] + e[1] * q[3], l = Math.hypot(x, y - 1.5, z) || 1, ao = 0.45 + 0.55 * Math.min(1, y / 4.5);
        P.push(x, y, z); N.push(x / l, Math.max(0.35, (y - 1.5) / l), z / l); T.push(u0 + 0.01 + (e[0] + 0.5) * 0.48, 0.505 + e[1] * 0.49); A.push(ao, 0, 0);
      });
      I.push(n, n + 1, n + 2, n, n + 2, n + 3);
    });
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(T, 2)); g.setAttribute("aAO", new THREE.Float32BufferAttribute(A, 3)); g.setIndex(I);
    return [{ nombre: "arbol_verde", mat: "jardin", geo: g }];
  }
  /** lo que frena al que va a pie: las rocas y el hielo con su malla; de los árboles y farolas, el tronco */
  function obstaculo(estado, tipo, partes, x, y, z, rot, s) {
    if (/^(roca|aguja|bloque|iceberg)/.test(tipo)) estado.andar.solido(partes, x, y, z, rot, s);
    else if (/^(abeto|arbol_desnudo)/.test(tipo)) estado.andar.cilindro(x, y, z, 0.3 * s, 6 * s);
    else if (tipo === "farola_hielo") estado.andar.cilindro(x, y, z, 0.15, 4);
  }
  /** instancia cada tipo en niveles de detalle y lo registra como lote de repartir() */
  function construirLotes(THREE, M, GLB, estado, L) {
    var lotes = [], g = estado.grupo, mt = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
    function malla(partes, cupo) {
      var im0 = null;
      return partes.map(function (pt) {
        var im = new THREE.InstancedMesh(pt.geo, mat(M, pt.mat), cupo);
        if (im0) im.instanceMatrix = im0.instanceMatrix; else im0 = im;
        if (pt.mat !== "corteza") im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cupo * 3), 3);
        im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.name = "frio_veg"; g.add(im); estado.agua.userData.ocultar.push(im); return im;
      });
    }
    Object.keys(CFG_VEG).forEach(function (t) {
      var lista = L[t], c = CFG_VEG[t], p0 = GLB[t], p1 = GLB[t + "_lod1"];
      if (!lista || !lista.length || !p0) return;
      var mArr = [], cArr = [];
      lista.forEach(function (v) {
        e.set(0, v.ry, 0); q.setFromEuler(e); p.set(v.x, v.y - 0.05, v.z); s.set(v.s, v.s, v.s);
        mt.compose(p, q, s); mArr.push(mt.clone()); obstaculo(estado, t, p0, v.x, v.y - 0.05, v.z, v.ry, v.s);
        var k = 0.82 + Math.random() * 0.3; col.setRGB(k * 0.95, k, k * 1.02); if (v.tono) col.setRGB(k * v.tono[0], k * v.tono[1], k * v.tono[2]); cArr.push(col.clone());
      });
      var niveles = p1 ? [{ d: c.d0, im: malla(p0, c.cupo) }, { d: Infinity, im: malla(p1, c.cupo) }] : [{ d: Infinity, im: malla(p0, c.cupo) }];
      var lote = { tipo: t, cupo: c.cupo, casillas: GT.encasillar({ m: mArr, c: cArr }, 24), vivas: [], niveles: niveles, roca: !!c.roca, menuda: !!c.menuda, guarda: 25, alcance: c.alc };
      if (c.sombra && p1) { // sombras de los árboles con su malla de lejos, con lo que la sombra cuesta poco
        lote.sombra = malla(p1, mArr.length);
        lote.sombra.forEach(function (im) { im.castShadow = true; im.onBeforeShadow = function () { im.count = lote.nSombra || 0; }; im.onAfterShadow = function () { im.count = 0; }; });
      }
      if (c.menuda || c.roca) niveles.forEach(function (nv) { estado.agua.userData.ocultar.push.apply(estado.agua.userData.ocultar, nv.im); });
      lotes.push(lote);
    });
    return lotes;
  }

  // ---------- choque y ayudas del juego ----------
  var ARBOLES = {}; // tronco por casilla de 10 m, lo rellena la siembra
  function choqueArbol(x, y, z) {
    var cx = Math.floor(x / 10), cz = Math.floor(z / 10);
    for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) {
      var a = ARBOLES[(cx + i) + "," + (cz + j)]; if (!a) continue;
      for (var k = 0; k < a.length; k++) {
        var t = a[k], dy = y - t.y; if (dy < 0 || dy > 16 * t.s) continue;
        var r = (3.4 * (1 - dy / (16 * t.s)) + 0.5) * t.s;
        if (Math.hypot(x - t.x, z - t.z) < r) return true;
      }
    }
    return false;
  }
  function choque(x, y, z) {
    if (Math.abs(x - PUENTE.x) < 2.6 && Math.abs(z - PUENTE.z) < 15.2 && Math.abs(y - tablero((z - PUENTE.z) / 15)) < 1.2) return "puente";
    for (var i = 0; i < EDIF.length; i++) {
      var e = EDIF[i]; if (e.m === "plataforma" || e.m === "modulo_a" || e.m === "modulo_b") continue;
      if (Math.hypot(x - e.x, z - e.z) < e.r * 0.9 && y < altura(e.x, e.z) + e.h && y > altura(e.x, e.z) - 1) return e.m;
    }
    if (choqueArbol(x, y, z)) return "arbol";
    if (altura(x, z) > y + 1.5) return "acantilado";
    return null;
  }
  function hondo(x, z) { return (AGUA - altura(x, z)) * 3; } // positiva en el agua
  function libre(x, z) { return costaD(x, z) < -3 && aObra(x, z) > 4 && aSenda(x, z) > 2; }
  function alturaPaseo(x, z, y) {
    var h = Math.max(altura(x, z), AGUA - 0.85); // se vadea la orilla sin hundirse
    if (Math.hypot(x - NAVE.x, z - NAVE.z) < 7.2) h = Math.max(h, PISTA.y);
    if (Math.abs(x - PUENTE.x) < 2.6 && Math.abs(z - PUENTE.z) < 15) { var t = tablero((z - PUENTE.z) / 15); if (y == null || y > t - 1.1) return Math.max(h, t); }
    // pasarelas entre islas: tablero a 1,1 m sobre la base de las piezas (y 0)
    for (var b = 0; b < PUENTES_PASARELA.length; b++) {
      var P = PUENTES_PASARELA[b], dx = P[1][0] - P[0][0], dz = P[1][1] - P[0][1], L = Math.hypot(dx, dz);
      var s = ((x - P[0][0]) * dx + (z - P[0][1]) * dz) / L, u = (-(x - P[0][0]) * dz + (z - P[0][1]) * dx) / L;
      if (s >= -1 && s <= L + 1 && Math.abs(u) < 1.8) h = Math.max(h, 1.1);
    }
    return h;
  }

  // ---------- cielo: crepúsculo polar, aurora, gigante anillado y lunas ----------
  var CIELO_FRAG = [
    "uniform float uT, uPlaneta, uLunas; uniform vec3 uSolDir; uniform sampler2D tNube, tLuna, tGig; varying vec3 vD;",
    // noche, atardecer, cielo cubierto y color del brillo solar: los maneja gliese_163d_clima.js (en el día valen 0, 0, 0 y blanco cálido)
    "uniform float uNoche, uOcaso, uCub; uniform vec3 uGlare;",
    // agujero negro (Glacies de Sagitario A): uAgu=0 lo apaga; uBH es su direccion en el cielo
    "uniform float uAgu; uniform vec3 uBH;",
    GT.RUIDO_GLSL,
    "float fbm(vec2 p){ float a=0.,w=.5; for(int i=0;i<4;i++){ a+=w*rr(p); p=p*2.03+vec2(17.1,9.3); w*=.5; } return a/.9375; }",
    "float hsh(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }",
    // luna como disco con la textura ya iluminada (luz rasante del render de luna.webp): la cara en sombra es azul
    // del cielo y no se vuelve a sombrear aquí. El borde se funde un poco con el azul
    "vec4 lunaFoto(vec3 d, vec3 C, float R){ float f=step(0.,dot(d,C)); vec3 e1=normalize(cross(C,vec3(0.,1.,0.))), e2=-normalize(cross(C,e1));",
    "  vec2 p=vec2(dot(d,e1),dot(d,e2))/R; float rp=length(p); if(rp>1.02||f<.5) return vec4(0.);",
    "  float m=1.-smoothstep(.96,1.,rp);",
    "  vec3 lc=textureLod(tLuna,p*.5+.5,0.).rgb;",
    // luna diurna: solo se ve lo iluminado, en creciente desde arriba a la derecha; la sombra es el propio cielo
    "  lc=mix(vec3(dot(lc,vec3(.333))),vec3(.62,.70,.78),.45);",
    "  float cr=smoothstep(-.45,.75,p.x*.62+p.y*.45+sqrt(max(1.-rp*rp,0.))*.35);",
    "  return vec4(lc*(.55+.6*cr),m*mix(.10,.92,cr)); }",
    "vec4 luna(vec3 d, vec3 C, float R, float s){ float f=step(0.,dot(d,C)); vec3 e1=normalize(cross(C,vec3(0.,1.,0.))), e2=-normalize(cross(C,e1));",
    "  vec2 p=vec2(dot(d,e1),dot(d,e2))/R; float rp=length(p); if(rp>1.02||f<.5) return vec4(0.);",
    "  float m=1.-smoothstep(.96,1.,rp);",
    "  vec3 n=p.x*e1+p.y*e2-sqrt(max(1.-min(rp*rp,1.),0.))*C; float sh=smoothstep(-.12,.22,dot(n,normalize(uSolDir)));",
    "  vec2 gc=p*9.+s, ci=floor(gc), cf=gc-ci; float cr=0., bo=0.;",
    "  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 o=vec2(float(i),float(j)); float ha=hh(ci+o+.3); if(ha>.55) continue;",
    "    vec2 dv=o+vec2(hh(ci+o+5.1),hh(ci+o+9.7))*.8+.1-cf; float r=.22+.2*ha; float dd=length(dv);",
    "    cr+=(1.-smoothstep(0.,r,dd))*.5; bo+=smoothstep(r*.75,r,dd)*(1.-smoothstep(r,r*1.3,dd))*.6; }",
    "  vec3 lc=vec3(.66,.66,.68)*(.14+.95*sh)*(1.-min(cr,.8)*(.6+.4*sh))+vec3(.30,.30,.30)*bo*sh;",
    "  lc=mix(lc,vec3(.36,.52,.68),smoothstep(.75,1.,rp)*.45*(1.-.5*sh));",
    "  return vec4(lc,m*mix(.45,1.,sh)); }",
    "void main(){",
    "  vec3 d=normalize(vD); float y=d.y; vec3 sol=normalize(uSolDir); float cs=max(dot(d,sol),0.);",
    // gradiente en lineal (el pase de salida lo convierte): horizonte, medio y alto
    // azul acero oscuro en el cenit y bruma gris azulada en el horizonte (medido en la lámina)
    "  vec3 H=vec3(.47,.58,.67), M=vec3(.085,.185,.315), A=vec3(.014,.028,.046);",
    "  vec3 col=mix(H,M,smoothstep(-.02,.30,y)); col=mix(col,A,smoothstep(.20,.62,y));",
    "  col+=uGlare*(pow(cs,900.)*8.+pow(cs,40.)*.22)*(1.-uNoche)*(1.-uCub);",
    "  if(uAgu>.5){ float ab=acos(clamp(dot(d,normalize(uBH)),-1.,1.)); float rs=.085;",
    "    col+=vec3(.5,.28,.10)*exp(-ab/(rs*3.))*.22;",
    "    col+=vec3(1.,.55,.18)*(exp(-pow((ab-rs*1.55)/(rs*.22),2.))*1.6+exp(-pow((ab-rs*2.3)/(rs*.6),2.))*.35);",
    "    col*=1.-smoothstep(rs*1.02,rs*.9,ab); }",
    "  float an=atan(d.x,-d.z);",
    // aurora: cortinas verde-violeta a la derecha-centro, entre y .25 y .6
    "  float zona=smoothstep(-.1,.4,an)*(1.-smoothstep(1.1,1.7,an));",
    "  float vy=smoothstep(.22,.32,y)*(1.-smoothstep(.52,.64,y));",
    // Glacies: la aurora cubre todo el horizonte visible, como en la lámina (Gliese 163 d no cambia)
    "  if(uAgu>.5){ zona=1.-smoothstep(.9,1.6,abs(an)); vy=smoothstep(.16,.26,y)*(1.-smoothstep(.62,.78,y)); }",
    // sin bandas verticales: el ruido de la cortina es de baja frecuencia en azimut
    "  float cur=smoothstep(.34,.80,fbm(vec2(an*3.+uT*.02,y*2.)))*(.7+.3*rr(vec2(an*5.,y*3.-uT*.05)));",
    "  vec3 ac=mix(vec3(.047,.72,.43),vec3(.25,.20,1.0),smoothstep(.3,.55,y+.2*rr(vec2(an*2.,uT*.03))));",
    "  col+=ac*cur*zona*vy*(.05+.55*uNoche+.9*uAgu);",
    // cirros finos y blancos, más arriba; van detrás del gigante
    "  float ci=smoothstep(.62,.88,fbm(vec2(an*2.2,y*14.)+vec2(uT*.02,0.)))*smoothstep(.12,.35,y)*(1.-smoothstep(.5,.75,y))*.42;",
    "  col=mix(col,vec3(.96,.97,1.),ci);",
    // gigante anillado: centro en G, radio .30 rad. Bandas finas inclinadas como los anillos, remolinos hacia el limbo,
    // mancha oval marrón con anillos concéntricos abajo a la derecha y velo azul solo en el tercio inferior
    "  vec3 G=normalize(vec3(-.215,.305,-.928));",
    "  vec3 e1=normalize(cross(G,vec3(0.,1.,0.))), e2=-normalize(cross(G,e1));",
    "  vec2 q=vec2(dot(d,e1),dot(d,e2))/.27; float rq=length(q);",
    "  float vis=step(0.,dot(d,G))*uPlaneta;",
    "  vec3 nP=q.x*e1+q.y*e2-sqrt(max(1.-min(rq*rq,1.),0.))*G;",
    "  float lit=smoothstep(-.35,.75,dot(nP,sol));",
    // disco: gigante.webp (bandas, remolinos y mancha horneados en Blender-numpy, script 12_gigante.py) proyectado como
    // esfera sobre el eje inclinado de los anillos; el visible va de -90 a 90 grados de longitud, así que no cruza la costura de la textura
    "  vec3 eb=normalize(e2*.914-e1*.407), ea=normalize(e1*.914+e2*.407);",
    "  float la=asin(clamp(dot(nP,eb),-1.,1.)), lo=atan(dot(nP,ea),dot(nP,-G));",
    "  vec3 pc=textureLod(tGig,vec2(lo*.1591549+.5,la*.3183099+.5),0.).rgb; pc=mix(pc,vec3(.72,.68,.61),.45)*1.55;",
    // limbo oscurecido y bruma del aire: abajo el disco se pierde en el azul
    "  pc*=.42+.58*pow(clamp(dot(nP,-G),0.,1.),.5);",
    "  pc*=.62+.38*lit;",
    "  float velo=clamp(smoothstep(.25,-.95,q.y)*.62+smoothstep(.15,1.05,q.x*.8-q.y*.45)*.75,0.,.88);",
    // el aire vela el lado en sombra: el disco se disuelve en el cielo por abajo y por la derecha, como en la lámina
    "  pc=mix(pc,col+pc*.10,velo);",
    "  float disco=(1.-smoothstep(.965,1.,rq))*vis;",
    // anillos: bandas suaves de distinta anchura y opacidad, crema, con una división oscura (Cassini).
    // Los surcos finos se funden con fwidth para que no hagan muaré al alejarse
    "  vec2 qr=vec2(q.x*.914+q.y*.407,-q.x*.407+q.y*.914); float rg=length(vec2(qr.x,qr.y*6.5));",
    // varias cintas finas de densidad variable (no cuatro bloques): surcos suaves y translúcidos; la división se mantiene
    "  float w=fwidth(rg)+.003;",
    "  float dentro=smoothstep(1.22-w,1.26+w,rg)*(1.-smoothstep(2.0-w,2.04+w,rg));",
    "  float tramo=.55+.45*sin(rg*13.+1.3)*sin(rg*5.1);",
    "  float surco=.5+.5*sin(rg*74.); surco=mix(.5,surco,1.-smoothstep(.2,.45,fwidth(rg)*74.));",
    "  float cs2=smoothstep(1.72-w,1.72+w,rg)*(1.-smoothstep(1.76-w,1.76+w,rg));",
    // opacidad ~.75 donde la cinta es densa y ~.4 en los surcos; la división es crema claro, sin trazos negros
    "  float dens=clamp(tramo*(.7+.3*surco)-cs2*.35,0.,1.);",
    "  float anillo=clamp(dentro*(.40+.35*dens)*vis,0.,.75);",
    "  vec3 anC=mix(vec3(.86,.81,.71),vec3(.64,.60,.54),cs2)*(.55+.45*lit);",
    // sombra de los anillos sobre el disco: la banda se proyecta hacia el lado contrario al sol
    "  vec2 sp=vec2(dot(sol,e1),dot(sol,e2)); vec2 qs=q-sp*.35;",
    "  vec2 qsr=vec2(qs.x*.914+qs.y*.407,-qs.x*.407+qs.y*.914); float rgs=length(vec2(qsr.x,qsr.y*6.5));",
    "  float sombra=smoothstep(1.22,1.26,rgs)*(1.-smoothstep(2.0,2.04,rgs))*.32;",
    "  pc*=1.-sombra;",
    "  col=mix(col,anC,anillo*step(0.,qr.y));",
    "  col=mix(col,pc,disco);",
    "  col=mix(col,anC*(.9+.1*lit),anillo*step(qr.y,0.));",
    // de noche el cielo pasa a azul marino y el gigante se atenúa; al atardecer el horizonte se tiñe de dorado y rosa
    "  vec3 colN=mix(vec3(.022,.045,.095),vec3(.004,.010,.030),smoothstep(-.02,.55,y));",
    "  col=mix(col,colN,uNoche*(.92-.45*clamp(disco+anillo,0.,1.)));",
    "  vec3 colO=mix(vec3(.80,.36,.14),vec3(.36,.18,.36),smoothstep(0.,.35,y));",
    "  col=mix(col,colO,uOcaso*.8*(1.-smoothstep(.1,.42,y)));",
    // nubes fotográficas (banda 360 x 0..45 grados con alfa). Van delante del gigante y los anillos solo en su parte
    // baja: sobre el disco alto del gigante la alfa se corta para que el planeta quede delante. El azimut se gira con
    // el desplazamiento .294 para que el montón alto quede a la izquierda (tapa los anillos) y otro a la derecha
    "  float vN=asin(clamp(y,-1.,1.))/.7853982;",
    "  vec4 nb=textureLod(tNube,vec2(an*.1591549+.294,clamp(vN,.001,.999)),0.);",
    "  float lumN=dot(nb.rgb,vec3(.333));",
    // nubes de volumen (42_nubes_volumen.py): el gris es la luz recibida y el alfa, la opacidad
    "  vec3 nC=mix(vec3(.30,.38,.48),vec3(.86,.89,.93),smoothstep(.10,.95,lumN));",
    "  nC=mix(nC,H,(1.-smoothstep(0.,.16,y))*.45);",
    "  nC=mix(nC,vec3(1.,.62,.45)*lumN,uOcaso*.55)*mix(vec3(1.),vec3(.085,.11,.17),uNoche);", // al atardecer se doran; de noche, solo luz de luna
    "  float na=nb.a*smoothstep(-.005,.03,y);",
    "  col=mix(col,nC,na*mix(.55,.90,smoothstep(.25,.9,nb.a)));",
    // lunas: la grande arriba a la derecha, a 19 grados de altura, por encima de la torre de la pose objetivo;
    // la pequeña a su izquierda y más abajo (14 grados, 8 de altura) queda en el cielo libre sobre el mar
    "  vec4 l1=lunaFoto(d,normalize(vec3(.500,.305,-.810)),.125); col=mix(col,l1.rgb,l1.a);",
    // luna mediana a la derecha del gigante y pequeña arriba a la izquierda, como en la lámina
    "  vec4 l4=lunaFoto(d,normalize(vec3(.366,.205,-.908)),.030); col=mix(col,l4.rgb,l4.a);",
    "  vec4 l5=lunaFoto(d,normalize(vec3(-.615,.292,-.769)),.022); col=mix(col,l5.rgb,l5.a);",
    "  vec4 l2=luna(d,normalize(vec3(-.62,.33,-.71)),.018,4.2); col=mix(col,l2.rgb,l2.a*uLunas);",
    "  vec4 l3=luna(d,normalize(vec3(.30,.55,-.78)),.022,6.1); col=mix(col,l3.rgb,l3.a*uLunas);",
    // estrellas solo muy tenues y por encima de y .6 (de día no deben verse grandes)
    // cielo cubierto: tapa sol, planeta y luna; de noche, estrellas dispersas por todo el cielo
    "  vec3 ovc=mix(vec3(.62,.67,.72),colN,uNoche)*(.9+.1*smoothstep(-.05,.5,y));",
    "  col=mix(col,ovc,uCub*.94);",
    "  float st=(step(.9992,hsh(floor(d*200.)))*smoothstep(.6,.95,y)*.12+step(.9986,hsh(floor(d*380.)+7.))*smoothstep(.02,.35,y)*uNoche*.9)*(1.-uCub)*(1.-clamp(na+disco,0.,1.)); col+=st;",
    "  gl_FragColor=vec4(col,1.);",
    "}"
  ].join("\n");
  function crearCielo(THREE, sol, agujero) {
    // la banda de nubes da la vuelta en azimut: sin mipmaps evitamos la costura de atan en el filtrado (la imagen
    // se amplía en pantalla, así que no hace falta mip). Antes de llegar la textura, three samplea negro transparente
    var nubes = textura(THREE, "nubes"); nubes.generateMipmaps = false; nubes.minFilter = THREE.LinearFilter;
    return new THREE.ShaderMaterial({
      uniforms: { uT: U.uT, uSolDir: { value: sol }, uPlaneta: { value: agujero ? 0 : 1 }, uLunas: { value: 1 }, tNube: { value: nubes }, tLuna: { value: textura(THREE, "luna") }, tGig: { value: textura(THREE, "gigante") }, uNoche: { value: 0 }, uOcaso: { value: 0 }, uCub: { value: 0 }, uGlare: { value: new THREE.Vector3(1, 0.90, 0.78) }, uAgu: { value: agujero ? 1 : 0 }, uBH: { value: agujero ? new THREE.Vector3().fromArray(agujero) : new THREE.Vector3(0, 0, -1) } },
      vertexShader: "varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: CIELO_FRAG, side: THREE.BackSide, depthWrite: false, fog: false
    });
  }

  // ---------- ajuste de la escena: luz de día polar, cielo, niebla y sombras ----------
  function ajustarEscena(THREE, c, estado) {
    // sol fijo, detrás y a la derecha de quien mira al norte: ilumina el glaciar y la ciudad (c.sunDir se ignora)
    var sol = new THREE.Vector3(0.55, 0.48, 0.62).normalize();
    U.uSolDir.value = sol.clone(); U.uSolCol.value = new THREE.Color(1.0, 0.90, 0.78); estado.luzSol = new THREE.Color();
    var cielo = crearCielo(THREE, sol, estado.agujero);
    // la luna pequeña blanca moteada del cielo (l2 y l3 del shader) no encaja aquí: se apaga solo en este planeta
    cielo.uniforms.uLunas.value = 0;
    c.skyMesh.material.dispose(); c.skyMesh.material = cielo; c.skyStars.visible = false; estado.cielo = cielo;
    estado.domo = c.skyMesh; c.skyMesh.renderOrder = -10; // se pinta primero: hay terreno más allá de su radio (1080 m)
    // bruma aérea: lo lejano se aclara y enfría hacia el gris azulado del horizonte de la lámina
    c.scene.fog = new THREE.FogExp2(new THREE.Color(0.47, 0.57, 0.65), 0.0015);
    estado.escena = c.scene; estado.camara = c.camera; estado.vigente = c.vigente; estado.renderer = c.renderer; estado.composer = c.composer;
    // exposición y contraste medidos contra la lámina: nieve de la parte baja más azulada y menos blanca plana
    c.renderer.toneMappingExposure = 0.72;
    c.renderer.domElement.style.filter = "contrast(1.10) saturate(0.94)";
    c.sun.color.setRGB(1.0, 0.95, 0.88); c.sun.intensity = 2.6;
    estado.sol = c.sun; estado.luz = sol; estado.centro = { x: 0, z: 40 }; c.worldRoot.add(c.sun.target);
    var sc = c.sun.shadow; sc.mapSize.set(2048, 2048); sc.camera.left = -92; sc.camera.right = 92; sc.camera.top = 92; sc.camera.bottom = -92; sc.camera.near = 20; sc.camera.far = 380; sc.camera.updateProjectionMatrix();
    sc.bias = -0.0005; sc.normalBias = 0.06; sc.radius = 1.6; sc.autoUpdate = false; sc.needsUpdate = true; estado.sombra = sc;
    c.hemi.color.setRGB(0.55, 0.72, 1.0); c.hemi.groundColor.setRGB(0.35, 0.42, 0.5); c.hemi.intensity = 0.45;
    if (c.bloomPass) { c.bloomPass.strength = 0.08; c.bloomPass.radius = 0.4; c.bloomPass.threshold = 1.2; }
    if (c.composer) [c.composer.renderTarget1, c.composer.renderTarget2].forEach(function (r) { if (r && r.samples !== 4) { r.samples = 4; r.dispose(); } });
    c.worldRoot.children.forEach(function (o) { // sin relámpagos ni anillos de horizonte ajenos al planeta
      if (o.isLine) o.material.visible = false; else if (o.isPointLight && o.color.getHex() === 0x818cf8) o.visible = false;
      else if (o.isMesh && o.geometry && o.geometry.type === "RingGeometry" && !o.material.transparent) o.visible = false;
      // la bola amarilla (planeta hermano) y la luna moteada que universo.js pone en el cielo de todos los planetas:
      // aquí no encajan. Se ocultan solo en este planeta; clearWorld() las elimina al salir y se recrean al entrar en otro
      else if (o.isMesh && o.geometry && o.geometry.type === "SphereGeometry" && o !== c.skyMesh && o.material.fog === false && o.position.length() < 400) o.visible = false;
    });
    c.surfMesh.visible = false;
    // reflejos del entorno: el mismo cielo, una vez (se deja en scene.environment; universo.js lo restaura al salir)
    var es = new THREE.Scene(), pm = new THREE.PMREMGenerator(c.renderer), esfera = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 20), cielo);
    es.add(esfera); var rt = estado.rtCielo = pm.fromScene(es, 0, 0.1, 1200);
    if (c.vigente()) c.scene.environment = rt.texture; pm.dispose(); esfera.geometry.dispose();
    if (c.composer) GT.crearAmbiente(THREE, estado);
    GT.suavizar(estado);
    // hora y clima (gliese_163d_clima.js): lee la luz, la niebla y el cielo de arriba tal como quedan aquí
    if (window.Gliese163DClima) window.Gliese163DClima.montar(THREE, { escena: c.scene, camara: c.camera, renderer: c.renderer, sol: c.sun, hemi: c.hemi, bloom: c.bloomPass, worldRoot: c.worldRoot, cielo: cielo, luz: sol, viejas: function () { return estado.particulas; }, listo: function () { return !!estado.listo; }, M: function () { return estado.M; } });
    montar(THREE, estado);
  }

  // ---------- montaje por tramos ----------
  function nieveVuela(THREE, estado) {
    var N = 600, A = [], P = [];
    for (var i = 0; i < N; i++) { P.push((Math.random() - 0.5) * 60, Math.random() * 30 - 3, (Math.random() - 0.5) * 60); A.push(Math.random(), Math.random(), Math.random(), Math.random()); }
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("aS", new THREE.Float32BufferAttribute(A, 4));
    var m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uT: U.uT, uAlto: U.uAlto }, transparent: true, depthWrite: false,
      vertexShader: "attribute vec4 aS; uniform float uT,uAlto; varying float vA; void main(){ vec3 p=position; p.y=mod(p.y-uT*(.8+aS.w*.8)+3.,30.)-3.; p.x=mod(p.x+uT*.4*(.5+aS.x)+30.,60.)-30.; p.z+=sin(uT*.5+aS.z*20.)*.6; vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=clamp((.3+aS.y*.4)*uAlto/max(-mv.z,.5),1.,5.); vA=smoothstep(1.5,4.,-mv.z)*(1.-smoothstep(16.,24.,-mv.z))*.85; }",
      fragmentShader: "varying float vA; void main(){ vec2 q=gl_PointCoord-.5; float a=vA*(1.-smoothstep(.2,.5,length(q))); if(a<.01) discard; gl_FragColor=vec4(.96,.97,1.,a); }" }));
    m.frustumCulled = false; m.renderOrder = 6; m.name = "frio_nieve";
    estado.particulas = m; estado.grupo.add(m);
  }
  async function montar(THREE, estado) {
    var R = estado.renderer, G = estado.grupo, vivo = estado.vigente;
    try {
      var modelos = cargarModelos(THREE);
      estado.M = materiales(THREE);
      await GT.porTramos(suelo(THREE, estado), vivo); estado.avance = 0.2;
      await GT.porTramos(aguaCaja(THREE, estado), vivo);
      await GT.porTramos(estado.mar.preparar(function () { return estado.camara ? estado.camara.position : null; }), vivo); // mapas de profundidad
      await GT.porTramos(lejania(THREE, estado), vivo); estado.avance = 0.3;
      if (!vivo()) return;
      var GLB = await modelos; estado.avance = 0.4;
      if (estado.lejos) estado.lejos.preparar(GLB, estado.M, function (m, x, y, z, rot, s) { obstaculo(estado, m, GLB[m], x, y, z, rot, s); }); // reserva de abetos, rocas e icebergs del terreno lejano
      await GT.porTramos(ciudad(THREE, estado.M, GLB, estado), vivo);
      crearCascadas(THREE, estado);
      nieveVuela(THREE, estado); estado.avance = 0.5;
      var L = await GT.porTramos(sembrar(), vivo); estado.avance = 0.7;
      Object.keys(L).forEach(function (t) { L[t].forEach(function (v) { var k = Math.floor(v.x / 10) + "," + Math.floor(v.z / 10); (ARBOLES[k] || (ARBOLES[k] = [])).push({ x: v.x, y: v.y, z: v.z, s: v.s }); }); });
      GLB.arbol_verde = arbolVerde(THREE); estado.lotes = construirLotes(THREE, estado.M, GLB, estado, L).concat(construirCiudadLotes(THREE, estado.M, GLB, estado)); estado.avance = 0.8;
      estado.agua.userData.ocultar.push(estado.particulas, estado.bruma);
      for (var t = 0; t < 40; t++) { // espera breve a las texturas; lo que falte se ve sin ella
        var pend = Object.keys(texturas).filter(function (k) { return !(texturas[k].image && texturas[k].image.width); });
        if (!pend.length) break;
        await new Promise(function (si) { setTimeout(si, 50); });
      }
      if (!vivo()) return;
      await R.compileAsync(G, estado.camara, estado.escena); estado.avance = 1;
      if (!vivo()) return;
      estado.listo = true;
    } catch (e) { estado.fallo = true; console.warn("[gliese_163d] no se pudo montar el planeta", e); }
  }

  /** precarga de modelos y texturas mientras el jugador aún está en el espacio */
  function precargar(THREE) {
    cargarModelos(THREE);
    ["nieve", "nieve_n", "roca", "roca_n", "hielo", "hielo_n", "nubes", "luna"].forEach(function (n) { textura(THREE, n, { dato: /_n$/.test(n) }); });
  }

  window.Gliese163D = {
    /** fuerza del oleaje 0..1: 0 = mar abierto de ~1,2 m; 1 = tormenta de ~3 m (lo sube el módulo del clima) */
    oleaje: 0,
    NAVE: NAVE, INICIO: INICIO, PISTA: PISTA, PUENTE: PUENTE, DISPOSICION: DISPOSICION, TRINCHERA: TRINCHERA, precargar: precargar, altura: altura, hondo: hondo,
    /** monta el planeta en grupo y devuelve los ganchos que usa el planeta (mismo contrato que gliese_trozo) */
    crear: function (THREE, grupo, alturaExt, opc) {
      ARBOLES = {};
      var estado = { n: 0, nivel: 0, cuadros: 0, ms: 0, cadaSombra: 3, alcance: 1, edificios: [], brotes: 0, avance: 0, previo: 0, matAgua: null, lotes: null, agujero: opc && opc.agujero || null };
      var rt = new THREE.WebGLRenderTarget(512, 288, { type: THREE.HalfFloatType, samples: 0 }), MR = new THREE.Matrix4();
      estado.agua = new THREE.Group(); estado.agua.name = "frio_agua";
      estado.agua.userData = { ocultar: [], cada: 2, rt: rt, cuadro: 0 };
      estado.matAgua = materialAgua(THREE, rt, MR);
      // al salir, universo.js solo libera materiales y geometrías: los destinos de dibujo se sueltan con el agua
      estado.matAgua.addEventListener("dispose", function () { rt.dispose(); if (estado.rtCielo) estado.rtCielo.dispose(); if (estado.mar.liberar) estado.mar.liberar(); });
      estado.mar = EA.crearMar(THREE, { nivel: AGUA, altura: altura, calma: calmaMar, hielo: hieloMar, rt: rt, MR: MR });
      estado.reflejar = crearReflejo(THREE, estado, rt, MR);
      estado.mar.malla.onBeforeRender = estado.reflejar; estado.mar.malla.renderOrder = 1;
      estado.agua.add(estado.mar.malla);
      /** el suelo que se ve: la malla cercana, las casillas lejanas o, mientras no están, la fórmula */
      function sueloVisto(x, z) {
        if (Math.max(Math.abs(x), Math.abs(z)) >= LADO) return estado.lejos ? estado.lejos.suelo(x, z) : altura(x, z);
        var h = estado.mallaSuelo ? AM.alturaEn(estado.mallaSuelo.indice, x, z, Infinity) : -Infinity;
        return h > -Infinity ? h : altura(x, z);
      }
      estado.andar = AM.crear({ suelo: sueloVisto, agua: AGUA, ola: function (x, z) { return EA.alturaOla(x, z, U.uT.value); }, limite: 5000 });
      estado.suelo = new THREE.Group(); estado.suelo.name = "frio_suelo_grupo";
      var g = new THREE.Group(); g.name = "Gliese_163d_mundo"; grupo.add(g);
      estado.grupo = g; g.add(estado.agua);
      return {
        nivel: function () { return estado.nivel; },
        listo: function () { return !!estado.listo; }, fallo: function () { return !!estado.fallo; }, avance: function () { return estado.avance; },
        choque: choque, agua: AGUA, hondo: hondo, altura: sueloVisto, andar: estado.andar, libre: libre, alturaPaseo: alturaPaseo,
        ajustarEscena: function (c) { ajustarEscena(THREE, c, estado); },
        update: function (t, dt, camara) {
          U.uT.value = t;
          if (camara && estado.renderer) U.uAlto.value = estado.renderer.domElement.height * camara.projectionMatrix.elements[5] * 0.5;
          estado.agua.userData.cuadro = estado.n++; GT.aligerar(estado);
          if (estado.sombra && estado.n % estado.cadaSombra === 0) estado.sombra.needsUpdate = true;
          EA.fijarOleaje(window.Gliese163D.oleaje);
          if (estado.mar && camara) estado.mar.actualizar(camara);
          if (!estado.escena || !camara) return;
          var alto = suave(6, 140, camara.position.y);
          estado.escena.fog.density = U.uNie.value = mezcla(0.0015, 0.0007, alto);
          if (window.Gliese163DClima) window.Gliese163DClima.actualizar(t, dt, camara); // después de la niebla de arriba: la tormenta la sube
          if (estado.brumas) estado.brumas.forEach(function (b) { b.update(t, camara, U.uSolDir.value, estado.luzSol.copy(U.uSolCol.value).multiply(EA.U.uLuz.value), EA.U.uLuz.value); });
          if (estado.lejos) estado.lejos.actualizar(camara, dt);
          if (estado.particulas) estado.particulas.position.copy(camara.position);
          if (estado.bruma) estado.bruma.position.set(0, 0, 0);
          // témpanos: suben y bajan con la misma ola que ve el mar; se inclinan según la pendiente en su punto
          if (estado.tempanos) estado.tempanos.forEach(function (ti) {
            ti.g.position.y = AGUA + EA.alturaOla(ti.x, ti.z, t); if (ti.g.userData.solido) ti.g.userData.solido.y = ti.g.position.y;
            ti.g.rotation.z = Math.atan((EA.alturaOla(ti.x + 1, ti.z, t) - EA.alturaOla(ti.x - 1, ti.z, t)) * 0.5) * 0.6;
          });
          if (estado.lotes) { camara.updateMatrixWorld(); GT.repartir(estado, camara); GT.moverSombra(estado, camara); }
        }
      };
    }
  };
})();
