/**
 * Gliese 667 C c: terreno, agua, vegetación, arquitectura, rocas y cielo de todo el planeta (640 x 640 m).
 * La capital (x -100..100, z -110..90) está compuesta a mano; el resto sale de las listas del plano y de siembra con semilla.
 * Los modelos y texturas se generan con blender_scripts/gliese_trozo/.
 *
 * Lo usan civ_gliese_667_kit.js (colocación), universo.js (luz y cielo) y planeta_juego.js (sitios libres).
 */
(function () {
  "use strict";

  var BASE = "assets/blender/gliese_667/trozo/";
  var X0 = -100, X1 = 100, Z0 = -110, Z1 = 90;
  var AGUA = -0.30;

  var UTOPIA_LADO = 176; // huella cuadrada de la ciudad de Utopía (135 x 168 m); se allana bajo ella
  var UTOPIA = null; // {x, z, h} de la ciudad de Utopía en este planeta: la vegetación y las construcciones la evitan
  var LADO = 320, FX = [-LADO, -210, X0, X1, 210, LADO], FZ = [-LADO, -215, Z0, Z1, 205, LADO]; // losetas de suelo; la central es la capital

  // ---------- plano del planeta ----------
  var EDIFICIOS = [
    { m: "torre_a", x: 0, z: -20, s: 1.0, rot: 0.4, r: 9.8 },
    { m: "torre_b", x: -28, z: -34, s: 1.0, rot: 1.2, r: 8.2 },
    { m: "torre_c", x: 28, z: -32, s: 0.95, rot: -0.9, r: 8.8 },
    { m: "cupula", x: 0, z: 7.5, s: 0.92, rot: 0, r: 10.4 },
    { m: "cupula", x: -24, z: 4, s: 0.88, rot: 0.25, r: 10.0 },
    { m: "cupula", x: 24, z: 6, s: 0.95, rot: -0.3, r: 10.8 },
    { m: "bloque_a", x: -40, z: 12, s: 0.95, rot: 0.7, r: 8.4 },
    { m: "bloque_a", x: 40, z: 14, s: 1.05, rot: -0.7, r: 9.2 },
    { m: "bloque_b", x: -42, z: -14, s: 1.0, rot: 0.35, r: 9.2 },
    { m: "bloque_b", x: 42, z: -12, s: 1.0, rot: -0.35, r: 9.2 },
    { m: "bloque_c", x: -16, z: -50, s: 1.0, rot: 0.1, r: 8.2 },
    { m: "bloque_c", x: 16, z: -50, s: 1.0, rot: -0.1, r: 8.2 },
    // barrios del norte: una sola ciudad, más densa
    { m: "cupula", x: -38, z: -58, s: 0.86, rot: 0.6, r: 9.8 }, { m: "cupula", x: 40, z: -57, s: 0.88, rot: 2.0, r: 10 },
    { m: "torre_b", x: 0, z: -75, s: 1.12, rot: 0.9, r: 9.2 }, { m: "torre_c", x: -61, z: -68, s: 0.88, rot: 2.2, r: 8.2 },
    { m: "bloque_a", x: -21, z: -78, s: 0.96, rot: -0.35, r: 8.5 }, { m: "bloque_c", x: 22, z: -78, s: 1.0, rot: 0.1, r: 8.2 },
    { m: "bloque_b", x: -64, z: -40, s: 0.96, rot: 0.35, r: 8.9 }, { m: "bloque_a", x: 64, z: -37, s: 0.92, rot: 0.35, r: 8.2 },
    { m: "bloque_b", x: 62, z: -66, s: 0.94, rot: 0.1, r: 8.7 }, { m: "bloque_c", x: -41, z: -85, s: 1.0, rot: -0.35, r: 8.2 }, { m: "bloque_a", x: 42, z: -84, s: 0.94, rot: 2.4, r: 8.4 }
  ];
  var CAPITAL = 12; // los primeros edificios son los de la capital
  var PUENTES = [{ x: 0, z: 36 }, { x: -58, z: 36 }];
  var PUENTE_L = 31, PUENTE_H = 3.3;
  var NAVE = { x: 16.5, z: 23.5, r: 8.6, rot: -1.0 };
  var PISTA = { y: 0.2 };
  var HORIZONTE = { x: -24, z: 58, r: 7.5 };
  var CRISTAL = { x: 2.0, z: 57.6, r: 1.5 };
  var PRADOS = [{ x: 68, z: -2, r: 13 }, { x: -72, z: -2, r: 13 }, { x: -58, z: 104, r: 15 }, { x: -92, z: 92, r: 12 }, { x: 108, z: -34, r: 15 }, { x: 128, z: 92, r: 14 }]; // los ciervos pastan aquí
  /** 1 en las dos praderas abiertas (al este y al sur del río), 0 donde manda el bosque */
  function pradera(x, z) { return Math.max(suave(50, 105, x) * suave(-215, -130, z) * suave(250, 170, z), 1 - suave(36, 66, Math.hypot((x + 66) * 0.75, z - 104))); }
  function espesura(x, z) { return ruido(x * 0.022 + 3, z * 0.022 + 5) - 0.27 * pradera(x, z); } // dónde hay bosque, en manchas
  var CAMINOS = [
    [[-24, 58], [-14, 59.5], [-5, 56.5], [0, 53.5]],
    [[0, 18.7], [8, 20], [15.5, 21], [22, 19.5], [27, 18]],
    [[0, 18.7], [-10, 18], [-20, 16], [-30, 18], [-46, 21], [-58, 19]],
    [[27, 18], [33, 3], [30, -14], [14, -10], [13, 5], [9, 20]],
    [[30, -14], [28, -22]], [[14, -10], [11, -16]],
    [[-20, 16], [-13, -3], [-14, -18], [-24, -26]],
    [[-14, -18], [-6, -38], [-14, -42]], [[-6, -38], [14, -42]],
    [[-58, 53], [-44, 58], [-24, 58]],
    [[-58, 19], [-76, 17], [-98, 24], [-122, 33], [-150, 36], [-176, 27]], // mirador de la gran cascada
    [[-58, 53], [-68, 66], [-76, 80], [-100, 112], [-128, 128]],
    [[33, 3], [48, -2], [57, 12], [80, 15], [101, 18], [122, 30], [150, 38]],
    [[-14, -42], [-20, -62], [-10, -64], [10, -64], [20, -62], [14, -42]], [[-20, -62], [-30, -72], [-50, -76]], [[20, -62], [31, -71], [51, -76]], [[-24, -26], [-44, -34], [-52, -52]], [[28, -22], [46, -28], [52, -50]]
  ];
  // ríos a ambos lados del lago de la capital: eje [x, z, semiancho]
  var RIOS = [
    [[-84, 36, 9], [-108, 43, 10], [-132, 53, 11], [-160, 56, 12], [-190, 45, 13], [-226, 31, 16], [-250, 38, 12], [-285, 46, 11], [-330, 37, 12]],
    [[84, 38, 9], [104, 44, 10], [126, 58, 12], [154, 66, 14], [184, 57, 13], [212, 38, 11], [244, 27, 11], [282, 30, 12], [330, 35, 12]]
  ];
  // orilla: norte de oeste a este y sur de este a oeste
  var ORILLA = [
    [-96, 34], [-89, 26], [-80, 25], [-55, 24], [-38, 25], [-22, 22.8], [-10, 24], [0, 24.5], [9, 32], [14, 33], [19, 35], [25, 37.5],
    [32, 38], [42, 37], [55, 33], [70, 28], [86, 27], [95, 34], [94, 44], [84, 51], [60, 60], [36, 68], [22, 69], [13, 65.5],
    [8.5, 61.9], [5.9, 61], [4.1, 59.4], [3.9, 57.3], [5.6, 55.4], [5.0, 52.8], [0, 51.6], [-6, 52.2], [-14, 53], [-30, 50],
    [-60, 48], [-85, 46]
  ];

  // pies de cascada [x, z, ancho]
  var CASCADAS = [];

  // ---------- utilidades ----------
  function azar(semilla) {
    var a = semilla | 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function suave(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function mezcla(a, b, t) { return a + (b - a) * t; }
  function h2(i, j) { var s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); }
  function ruido(x, z) {
    var i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    return mezcla(mezcla(h2(i, j), h2(i + 1, j), u), mezcla(h2(i, j + 1), h2(i + 1, j + 1), u), v);
  }
  function aSegmento(x, z, a, b) {
    var dx = b[0] - a[0], dz = b[1] - a[1], t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
  }
  function curva(P, cerrada, n) {
    var o = [], m = P.length, fin = cerrada ? m : m - 1;
    function q(i) { return cerrada ? P[(i + m) % m] : P[Math.max(0, Math.min(m - 1, i))]; }
    for (var i = 0; i < fin; i++) for (var k = 0; k < n; k++) {
      var t = k / n, a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2), p = [];
      for (var e = 0; e < 2; e++) p.push(0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t));
      o.push(p);
    }
    if (!cerrada) o.push(P[m - 1]);
    return o;
  }
  function conCaja(P) { // guarda la caja de cada trazado para descartarlo sin recorrerlo
    P.caja = [1e9, -1e9, 1e9, -1e9]; P.forEach(function (p) { P.caja = [Math.min(P.caja[0], p[0]), Math.max(P.caja[1], p[0]), Math.min(P.caja[2], p[1]), Math.max(P.caja[3], p[1])]; }); return P;
  }
  function aCaja(x, z, c) { return Math.hypot(Math.max(c[0] - x, 0, x - c[1]), Math.max(c[2] - z, 0, z - c[3])); }
  var BORDE = conCaja(curva(ORILLA, true, 5));
  var SENDAS = CAMINOS.map(function (c) { return conCaja(curva(c, false, 5)); });
  RIOS.forEach(function (P, i) { [380, 440, 500].forEach(function (x) { P.push([i ? x : -x, rioLejos(x), 13]); }); conCaja(P); }); // enlaza con el río de la lejanía

  function charca(P, x, z) {
    var f = aCaja(x, z, P.caja); if (f > 78) return -f;
    var d = 1e9, dentro = false, n = P.length;
    for (var i = 0, j = n - 1; i < n; j = i++) {
      var a = P[i], b = P[j];
      d = Math.min(d, aSegmento(x, z, a, b));
      if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) dentro = !dentro;
    }
    d += (ruido(x * 0.9, z * 0.9) - 0.5) * 0.7; // orilla irregular
    return dentro ? d : -d;
  }
  function rio(P, x, z) {
    var f = aCaja(x, z, P.caja); if (f > 92) return 12 - f;
    var m = -1e9;
    for (var i = 1; i < P.length; i++) {
      var a = P[i - 1], b = P[i], t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / (Math.pow(b[0] - a[0], 2) + Math.pow(b[1] - a[1], 2))));
      m = Math.max(m, mezcla(a[2], b[2], t) - Math.hypot(x - mezcla(a[0], b[0], t), z - mezcla(a[1], b[1], t)));
    }
    return m + (ruido(x * 0.9, z * 0.9) - 0.5) * 0.7 + (ruido(x * 0.13, z * 0.13 + 8) - 0.5) * 3;
  }
  /** distancia a la orilla: positiva dentro del agua, negativa en tierra */
  function lago(x, z) { return Math.max(charca(BORDE, x, z), rio(RIOS[0], x, z), rio(RIOS[1], x, z)); }
  function aSenda(x, z) {
    var d = 1e9;
    for (var s = 0; s < SENDAS.length; s++) if (aCaja(x, z, SENDAS[s].caja) < d) for (var i = 1; i < SENDAS[s].length; i++) d = Math.min(d, aSegmento(x, z, SENDAS[s][i - 1], SENDAS[s][i]));
    return d;
  }
  function dentroTrozo(x, z, m) { m = m || 0; return x > X0 + m && x < X1 - m && z > Z0 + m && z < Z1 - m; }
  /** distancia libre hasta la construcción más cercana (negativa dentro) */
  function aObra(x, z, sinRoca) {
    var d = 1e9, i;
    for (i = 0; i < EDIFICIOS.length; i++) d = Math.min(d, Math.hypot(x - EDIFICIOS[i].x, z - EDIFICIOS[i].z) - EDIFICIOS[i].r);
    if (!sinRoca) for (i = 0; i < FORMACIONES.length; i++) d = Math.min(d, Math.hypot(x - FORMACIONES[i].x, z - FORMACIONES[i].z) - FORMACIONES[i].r);
    if (!sinRoca) d = Math.min(d, Math.max(Math.abs(x - MACIZO.x) - 64, Math.abs(z - MACIZO.z + 21) - 32));
    for (i = 0; i < PUENTES.length; i++) d = Math.min(d, Math.max(Math.abs(x - PUENTES[i].x) - 4.2, Math.abs(z - PUENTES[i].z) - 17.4));
    if (UTOPIA) d = Math.min(d, Math.max(Math.abs(x - UTOPIA.x) - UTOPIA.h, Math.abs(z - UTOPIA.z) - UTOPIA.h));
    return Math.min(d, Math.hypot(x - NAVE.x, z - NAVE.z) - NAVE.r, Math.hypot(x - HORIZONTE.x, z - HORIZONTE.z) - HORIZONTE.r, Math.hypot(x - CRISTAL.x, z - CRISTAL.z) - CRISTAL.r);
  }

  // rocas: coronas alrededor de la capital, solo en la montaña del noroeste, corridas si pisan agua, senderos o edificios
  var MACIZO = { m: "macizo", x: -253, z: 11.5, s: 1.35, rot: 0, r: -99 }, FORMACIONES = [MACIZO]; // sierra con arco y la gran cascada, que cae al río
  (function () {
    var R = azar(41);
    CASCADAS.push([MACIZO.x + 20 * MACIZO.s, MACIZO.z + 4.5 * MACIZO.s, 17]);
    function corona(m, n, r0, dr, s0, ds, radio) {
      for (var i = 0; i < n; i++) {
        var a = (i + R() * 0.6) / n * Math.PI * 2, d = r0 + R() * dr, s = s0 + R() * ds, giro = R() * 0.8;
        for (var k = 0; k < 14; k++) {
          var x = Math.cos(a) * d, z = Math.sin(a) * d, r = radio * s;
          if (x < -120 && z < 8 && !dentroTrozo(x, z, -r) && Math.max(Math.abs(x), Math.abs(z)) < 300 && lago(x, z) < -r - 1 && aSenda(x, z) > r + 2 && aObra(x, z) > r + 3 && !PRADOS.some(function (p) { return Math.hypot(x - p.x, z - p.z) < p.r + r; })) {
            FORMACIONES.push({ m: m, x: x, z: z, s: s, rot: -a + (m === "acantilado" ? -Math.PI / 2 : giro), r: r }); break;
          }
          a += 0.045; d += 3;
        }
      }
    }
    corona("acantilado", 20, 205, 60, 1.45, 0.8, 7.6); corona("aguja", 24, 100, 170, 0.8, 0.75, 4.2); corona("arco", 14, 105, 150, 0.9, 0.55, 7.8);
  })();

  // río que sigue hacia el horizonte por los dos lados; la misma cuenta va en el sombreado de la lejanía
  function rioLejos(x) { var a = Math.abs(x); return 36 + Math.sin((a - 330) * 0.006) * 55 * suave(330, 700, a); }
  function alturaLejos(x, z) {
    var b = Math.max(Math.abs(x), Math.abs(z)), n = ruido(x * 0.0035 + 5, z * 0.0035) * 0.6 + ruido(x * 0.009, z * 0.009 + 3) * 0.3 + ruido(x * 0.024, z * 0.024) * 0.1;
    var h = 4 + Math.max(0, n - 0.30) * (150 + 130 * suave(200, 1100, -x)) * suave(330, 900, b);
    var cresta = 1 - Math.abs(ruido(x * 0.0062 + 9, z * 0.0062 + 2) * 2 - 1); h += Math.pow(cresta, 3) * 95 * suave(260, 800, -x) * suave(330, 700, b);
    var v = Math.abs(z - rioLejos(x)); return mezcla(AGUA, h, suave(11, 120, v));
  }
  function crearAltura(alturaPlaneta, meseta) {
    var cerca = function (x, z) {
      var s = lago(x, z);
      var base = Math.hypot(x, z) < 66 ? 0 : Math.max(0, alturaPlaneta(x, z) + 0.15);
      base *= suave(5, mezcla(28, 75, suave(110, 230, x)), -s); // valle ancho y suave al este
      var libre = suave(0, 5, aObra(x, z)) * suave(1, 5, Math.hypot(x - 8, z - 64));
      var tierra = base + ((ruido(x * 0.11 + 9, z * 0.11) - 0.45) * 0.42 + (ruido(x * 0.7, z * 0.7 + 5) - 0.5) * 0.09) * libre;
      var h; tierra = Math.max(tierra, AGUA + 0.18); // más abajo el sombreado lo daría por mojado
      if (s < 0) h = mezcla(AGUA + 0.01, tierra, Math.pow(suave(0, 2.6, -s), 0.8));
      else h = AGUA - 1.75 * (1 - Math.exp(-s * 0.16)) + (ruido(x * 0.5, z * 0.5) - 0.5) * 0.25 * suave(0.3, 3, s);
      return h;
    };
    var natural = function (x, z) {
      var b = Math.max(Math.abs(x), Math.abs(z)); if (b <= LADO + 5) return cerca(x, z);
      return b >= 480 ? alturaLejos(x, z) : mezcla(cerca(x, z), alturaLejos(x, z), suave(LADO + 5, 480, b));
    };
    // meseta para una construcción grande: plana bajo su huella, con 25 m de transición al relieve de alrededor
    return function (x, z) {
      var h = natural(x, z);
      if (meseta && meseta.y != null) {
        var dx = Math.max(Math.abs(x - meseta.x) - meseta.h, 0), dz = Math.max(Math.abs(z - meseta.z) - meseta.h, 0);
        h = mezcla(meseta.y, h, suave(0, 25, Math.hypot(dx, dz)));
      }
      return h;
    };
  }

  /** sitio llano y libre para una construcción cuadrada de `lado` metros, dentro del disco del planeta y fuera de la capital; el más cercano a la capital. Devuelve centro y altura media, o null */
  function buscarSitio(altura, lado) {
    var h = lado / 2, paso = 8, llano = null, menos = null;
    for (var z = -300; z <= 300; z += paso) for (var x = -300; x <= 300; x += paso) {
      if (Math.hypot(x, z) > 240) continue; // centro dentro del disco del planeta (r = 295 m): la huella cabe fuera de la capital
      if (x + h + 25 > -100 && x - h - 25 < 100 && z + h + 25 > -110 && z - h - 25 < 90) continue; // capital con 25 m de margen, lo que cubre la transición
      var ok = true, hmin = Infinity, hmax = -Infinity, suma = 0;
      for (var j = -3; j <= 3 && ok; j++) for (var i = -3; i <= 3 && ok; i++) {
        var px = x + i * h / 3, pz = z + j * h / 3;
        if (!(lago(px, pz) < -3 && aObra(px, pz) > 4 && aSenda(px, pz) > 2)) { ok = false; break; }
        var y = altura(px, pz); hmin = Math.min(hmin, y); hmax = Math.max(hmax, y); suma += y;
      }
      if (!ok) continue;
      var desnivel = hmax - hmin, cand = { x: x, z: z, y: suma / 49, desnivel: desnivel };
      if (desnivel < 4 && (!llano || Math.hypot(x, z) < Math.hypot(llano.x, llano.z))) llano = cand;
      if (!menos || desnivel < menos.desnivel) menos = cand;
    }
    return llano || menos;
  }

  // ---------- sombreado común ----------
  var U = {
    uT: { value: 0 }, uAlto: { value: 700 }, uNie: { value: 0.0034 }, uNubes: { value: 1 }, uPen: { value: 1 }, uSolDir: { value: null }, uSolCol: { value: null }, uAgua: { value: AGUA }
  };
  // lo que asoma sobre el horizonte se funde con el azul del cielo que tiene detrás, no con la bruma clara del suelo
  var NIEBLA = "#ifdef USE_FOG\n { float nf=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth); vec3 dv=normalize(vMundo-cameraPosition); float so=max(dot(dv,uSolDir),0.); gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(fogColor,mix(vec3(.16,.33,.45),fogColor,max(so*so,max(smoothstep(.0042,.0075,fogDensity),1.-smoothstep(.03,.12,fogColor.b)))),smoothstep(-.03,.16,dv.y)),nf); }\n#endif";
  var RUIDO_GLSL = [
    "float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }",
    "float rr(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }"
  ].join("\n");
  // luz que se pierde entre la superficie del agua y el fondo, con cáusticas cerca de la orilla
  var AGUA_GLSL = [
    "uniform float uT, uAgua, uNubes; uniform vec3 uSolDir, uSolCol; varying vec3 vMundo; varying vec3 vAO;",
    RUIDO_GLSL,
    "float sombraNube(vec2 p){ p=p*.0075-uT*vec2(.042,.014); return mix(1.,.46,uNubes*smoothstep(.50,.68,rr(p)*.7+rr(p*2.7+3.)*.3)); }", // las nubes que pasan oscurecen el suelo
    "float caustica(vec2 p){ float t=uT*.55; vec2 q=p*.95+vec2(rr(p*.8+t*.6),rr(p*.8-t*.5+7.))*1.4;",
    "  float a=abs(rr(q+t*.4)-.5), b=abs(rr(q*1.7-t*.5+3.)-.5); return pow(1.-clamp(min(a,b)*4.2,0.,1.),5.); }",
    "vec3 bajoAgua(vec3 c){ float d=uAgua-vMundo.y; if(d<=0.||cameraPosition.y<uAgua) return c;",
    "  vec3 v=normalize(cameraPosition-vMundo); float L=d*(1./sqrt(1.-(1.-v.y*v.y)/1.77)+.9);",
    "  c*=.42+caustica(vMundo.xz)*.6*smoothstep(0.,.2,d)*exp(-d*1.6-length(cameraPosition-vMundo)*.17);",
    "  return c*exp(-vec3(1.45,.50,.52)*L)+vec3(.004,.046,.056)*(1.-exp(-.60*L)); }"
  ].join("\n");

  // PCSS: la sombra es nítida junto al objeto que la da y se difumina con la distancia. El mapa solo admite comparaciones,
  // así que la distancia al obstáculo se estima comparando a tres alturas
  function sombraSuave(THREE) {
    var c = THREE.ShaderChunk.shadowmap_pars_fragment, a = "float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;";
    if (c.indexOf(a) < 0) return c; // otra versión de three: se queda la sombra normal
    return c.replace(a, a + [
      "", "if(uPen>.5){ float o0=0.,o1=0.,o2=0.; vec2 e=texelSize*11.; vec2 d0=vogelDiskSample(1,4,phi)*e, d1=vogelDiskSample(3,4,phi)*e;",
      " o0=2.-texture(shadowMap,vec3(shadowCoord.xy+d0,shadowCoord.z))-texture(shadowMap,vec3(shadowCoord.xy+d1,shadowCoord.z));",
      " if(o0>.01){ o1=2.-texture(shadowMap,vec3(shadowCoord.xy+d0,shadowCoord.z-.0055))-texture(shadowMap,vec3(shadowCoord.xy+d1,shadowCoord.z-.0055));",
      "  o2=2.-texture(shadowMap,vec3(shadowCoord.xy+d0,shadowCoord.z-.022))-texture(shadowMap,vec3(shadowCoord.xy+d1,shadowCoord.z-.022)); radius=texelSize.x*(1.1+(o1*1.7+o2*2.0)/o0); } }"
    ].join("\n")).replace(") * 0.2;", ") * 0.2; if(radius>texelSize.x*1.8) for(int i=0;i<6;i++) shadow+=(texture(shadowMap,vec3(shadowCoord.xy+vogelDiskSample(i,6,phi+1.3)*radius*.85,shadowCoord.z))-shadow)/float(i+2);");
  }
  function vestir(THREE, mat, o) {
    o = o || {};
    mat.onBeforeCompile = function (sh) {
      for (var k in U) sh.uniforms[k] = U[k];
      for (k in (o.uniforms || {})) sh.uniforms[k] = o.uniforms[k];
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec3 aAO; varying vec3 vAO; varying vec3 vMundo; uniform float uT;" + (o.vCab || ""))
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n vAO=aAO; vec4 mw=vec4(transformed,1.);\n#ifdef USE_INSTANCING\n mw=instanceMatrix*mw;\n#endif\n vMundo=(modelMatrix*mw).xyz;" +
          (o.viento ? "\n { float f=vMundo.x*.35+vMundo.z*.28; transformed.xz+=vec2(sin(uT*1.3+f)+.5*sin(uT*3.1+f*3.),cos(uT*1.1+f*1.3))*aAO.g*" + o.viento.toFixed(3) + "; }" : "") + (o.vCue || ""));
      var f = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uPen;\n" + AGUA_GLSL + (o.cab || "")).replace("#include <shadowmap_pars_fragment>", sombraSuave(THREE)).replace("#include <fog_fragment>", NIEBLA);
      if (o.hoja) {
        f = f.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace(/normal \*= faceDirection;/g, ""));
        f = f.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n { vec3 sv=normalize((viewMatrix*vec4(uSolDir,0.)).xyz); float tr=pow(max(dot(normalize(-vViewPosition),sv),0.),3.)*" + (o.trans || 0.30).toFixed(2) + "+.10;\n reflectedLight.directSpecular*=.18; reflectedLight.indirectSpecular*=.5; reflectedLight.directDiffuse*=.72;\n reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.0,1.1,.35)*uSolCol*tr*vAO.r*vAO.r; }");
      }
      if (o.color) f = f.replace("#include <color_fragment>", "#include <color_fragment>\n" + o.color);
      f = f.replace("#include <aomap_fragment>", "float oc=" + (o.ao || "vAO.r") + "; reflectedLight.indirectDiffuse*=oc; reflectedLight.indirectSpecular*=oc*oc; reflectedLight.directDiffuse*=mix(1.,oc,.45); { float sn=sombraNube(vMundo.xz); reflectedLight.directDiffuse*=sn; reflectedLight.directSpecular*=sn; } if(vMundo.y<uAgua){ reflectedLight.directSpecular=vec3(0.); reflectedLight.indirectSpecular=vec3(0.); }");
      if (o.normal) f = f.replace("#include <normal_fragment_maps>", o.normal);
      if (o.rug) f = f.replace("#include <roughnessmap_fragment>", o.rug);
      f = f.replace(/(?<!varying vec3 )vAO/g, "clamp(vAO,0.,1.)").replace("#include <opaque_fragment>", (o.antes || "") + "\noutgoingLight=max(bajoAgua(outgoingLight),vec3(0.));\n" + (o.salida || "#include <opaque_fragment>"));
      sh.fragmentShader = f;
    };
    mat.customProgramCacheKey = function () { return "trozo-" + (o.id || "base"); };
    return mat;
  }

  // ---------- carga (una sola vez por sesión) ----------
  var texturas = {};
  function textura(THREE, n, o) {
    o = o || {};
    if (texturas[n]) return texturas[n];
    var t = texturas[n] = new THREE.TextureLoader().load(BASE + n + ".webp", undefined, undefined, function () { console.warn("[gliese_trozo] falta textura", n); });
    if (!o.dato) t.colorSpace = THREE.SRGBColorSpace;
    if (o.repite) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.flipY = !!o.flip;
    t.anisotropy = o.aniso || 4;
    return t;
  }
  var modelos = null;
  function cargarModelos(THREE) {
    if (modelos) return modelos;
    var L = new THREE.GLTFLoader();
    var nombres = ["torre_a", "torre_b", "torre_c", "bloque_a", "bloque_b", "bloque_c", "cupula", "puente", "vegetacion", "aguja", "arco", "acantilado", "cascada", "macizo"];
    modelos = Promise.all(nombres.map(function (n) {
      return Promise.all([
        new Promise(function (si, no) { L.load(BASE + n + ".glb", si, undefined, no); }),
        /^(vege|aguja|arco|acan|casc|maci)/.test(n) ? null : fetch(BASE + n + ".json").then(function (r) { return r.json(); })
      ]);
    })).then(function (rs) {
      var out = {};
      rs.forEach(function (r, i) {
        var partes = [];
        r[0].scene.updateMatrixWorld(true);
        r[0].scene.traverse(function (o) {
          if (!o.isMesh) return;
          var g = o.geometry; g.applyMatrix4(o.matrixWorld);
          var c = g.getAttribute("color"), n = g.getAttribute("position").count, a = new Float32Array(n * 3);
          for (var k = 0; k < n; k++) { a[k * 3] = c ? c.getX(k) : 1; a[k * 3 + 1] = c ? c.getY(k) : 0; }
          g.setAttribute("aAO", new THREE.BufferAttribute(a, 3)); g.deleteAttribute("color");
          partes.push({ nombre: o.name, mat: o.material.name.replace(/\.\d+$/, "").replace(/_\d{3}$/, ""), geo: g });
        });
        out[nombres[i]] = { partes: partes, anclas: r[1] };
      });
      return out;
    });
    modelos.catch(function () { modelos = null; }); // permite reintentar al volver a aterrizar
    return modelos;
  }

  // ---------- terreno ----------
  function ejes(a, b, c0, c1, fino, grueso) {
    var o = [], p = a;
    while (p < b - 1e-6) { o.push(p); p += (p >= c0 && p < c1) ? fino : grueso; }
    o.push(b); return o;
  }
  /** ejecuta un generador en trozos cortos y cede el hilo entre uno y otro: la imagen no se congela mientras se monta el planeta */
  function porTramos(gen, vivo) {
    return new Promise(function (si, no) {
      var fin = performance.now();
      (function sigue() {
        if (!vivo()) return; // el jugador ya se fue: no hace falta terminar
        // con fotogramas lentos, tramos más largos
        try { var t0 = performance.now(), tramo = Math.min(t0 - fin > 120 ? 120 : 16, Math.max(7, t0 - fin)), q; do q = gen.next(); while (!q.done && performance.now() - t0 < tramo); fin = performance.now(); } catch (e) { no(e); return; }
        if (q.done) si(q.value); else setTimeout(sigue, 0);
      })();
    });
  }
  function* rejilla(THREE, xs, zs, altura, incluir) {
    var nx = xs.length, nz = zs.length, pos = new Float32Array(nx * nz * 3), idx = [], ok = new Uint8Array(nx * nz);
    for (var j = 0; j < nz; j++) { yield; for (var i = 0; i < nx; i++) {
      var k = j * nx + i; pos[k * 3] = xs[i]; pos[k * 3 + 2] = zs[j]; pos[k * 3 + 1] = altura(xs[i], zs[j], k);
      ok[k] = !incluir || incluir(k) ? 1 : 0;
    } }
    for (j = 0; j < nz - 1; j++) for (i = 0; i < nx - 1; i++) {
      var a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      if (ok[a] || ok[b] || ok[c] || ok[d]) idx.push(a, c, b, b, c, d);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    return g;
  }
  /** loseta de suelo; el anillo exterior de vértices da normales continuas con la vecina y luego hace de faldón que tapa la junta */
  function* loseta(THREE, altura, xs, zs) {
    xs = [2 * xs[0] - xs[1]].concat(xs, 2 * xs[xs.length - 1] - xs[xs.length - 2]); zs = [2 * zs[0] - zs[1]].concat(zs, 2 * zs[zs.length - 1] - zs[zs.length - 2]);
    var g = yield* rejilla(THREE, xs, zs, altura); g.computeVertexNormals(); yield;
    var nx = xs.length, nz = zs.length, p = g.attributes.position, nm = g.attributes.normal, n = p.count, ao = new Float32Array(n * 3), peso = new Float32Array(n * 4);
    for (var i = 0; i < n; i++) {
      if (i % 256 === 0) yield;
      var x = p.getX(i), z = p.getZ(i), s = lago(x, z), ob = aObra(x, z, true), se = aSenda(x, z);
      var nr = ruido(x * 0.8 + 3, z * 0.8);
      var senda = 1 - suave(0.7, 1.7, se + (nr - 0.5) * 0.9);
      senda = Math.max(senda, 1 - suave(-1.2, 1.6, Math.hypot(x - NAVE.x, z - NAVE.z) - 5.5 + (nr - 0.5) * 3), 0.8 * (1 - suave(-2, 1.5, Math.hypot(x - HORIZONTE.x, z - HORIZONTE.z) - HORIZONTE.r + (nr - 0.5) * 2)));
      if (!dentroTrozo(x, z)) senda = Math.max(senda, suave(0.12, 0.3, 1 - nm.getY(i) + (nr - 0.5) * 0.12)); // la ladera empinada enseña la grava
      var guij = suave(-1.1, 0.0, s + (nr - 0.5) * 1.8), musgo = suave(0.35, 0.65, ruido(x * 0.17, z * 0.17 + 40));
      senda = Math.max(senda, 0.85 * suave(-6, -1.5, s + (nr - 0.5) * 3 + (ruido(x * 0.12 + 7, z * 0.12) - 0.5) * 6) * suave(26, 60, Math.hypot(x - 8, z - 64))); // playa de arena y grava
      senda *= 1 - guij;
      var resto = (1 - guij) * (1 - senda);
      peso[i * 4] = resto * (1 - musgo); peso[i * 4 + 1] = resto * musgo; peso[i * 4 + 2] = guij; peso[i * 4 + 3] = senda;
      ao[i * 3] = s > 0 ? 1 : mezcla(0.38, 1, suave(-0.4, 3.2, ob)); // sombra de contacto junto a las construcciones
      for (var u = 0; u < PUENTES.length; u++) if (Math.abs(x - PUENTES[u].x) < 3.4 && Math.abs(z - PUENTES[u].z) < 15) ao[i * 3] = 0.45;
    }
    for (i = 0; i < n; i++) {
      var c = i % nx, f = (i / nx) | 0; if (c && f && c < nx - 1 && f < nz - 1) continue;
      p.setXYZ(i, xs[Math.max(1, Math.min(nx - 2, c))], p.getY(i) - 1.2, zs[Math.max(1, Math.min(nz - 2, f))]);
    }
    g.setAttribute("aAO", new THREE.BufferAttribute(ao, 3));
    g.setAttribute("aPeso", new THREE.BufferAttribute(peso, 4)); g.computeBoundingSphere();
    return g;
  }
  /** suelo de todo el planeta */
  function* crearSuelo(THREE, altura, grupo) {
    var un = {}, capas = ["hierba", "musgo", "guijarros", "grava"];
    capas.forEach(function (c) {
      un["t_" + c] = { value: textura(THREE, c, { repite: 1, aniso: 8, flip: 1 }) };
      un["n_" + c] = { value: textura(THREE, c + "_n", { repite: 1, aniso: 4, dato: 1, flip: 1 }) };
    });
    var mat = vestir(THREE, new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.55 }), {
      id: "suelo", uniforms: un,
      vCab: "attribute vec4 aPeso; varying vec4 vPeso;", vCue: "vPeso=aPeso;",
      cab: "varying vec4 vPeso; " + capas.map(function (c) { return "uniform sampler2D t_" + c + ",n_" + c + ";"; }).join("") + [
        "vec4 gC; vec4 gN; vec2 gX; vec2 gY;",
        // dos lecturas con giro y escala distintos, elegidas por ruido y altura: la baldosa nunca se ve repetida
        "void capa(sampler2D t,sampler2D n,vec2 p,float e,float k,out vec4 c,out vec4 m){",
        "  mat2 R=mat2(.80,.60,-.60,.80); vec2 a=p*e, b=R*p*e*.71+vec2(.37,.71), ax=gX*e, ay=gY*e, bx=R*ax*.71, by=R*ay*.71;",
        "  vec4 A=textureGrad(t,a,ax,ay),B=textureGrad(t,b,bx,by); float w=smoothstep(.38,.62,k+(B.a-A.a)*.45);",
        "  vec4 Na=textureGrad(n,a,ax,ay),Nb=textureGrad(n,b,bx,by); Nb.xy=(Nb.xy*2.-1.)*R*.5+.5; c=mix(A,B,w); m=mix(Na,Nb,w); }"
      ].join("\n"),
      color: [
        "vec2 P=vMundo.xz; float prof=max(0.,uAgua-vMundo.y);",
        "if(prof>0.) P+=(vec2(rr(P*1.6+uT*.7),rr(P*1.6-uT*.6+9.))-.5)*min(prof,.8)*.22;", // refracción de la superficie
        "float k=rr(P*.62)*.65+rr(P*1.9+4.)*.35, mA=rr(P*.085+2.), mB=rr(P*.31+8.);",
        "vec4 c0=vec4(0.),c1=c0,c2=c0,c3=c0,m0=c0,m1=c0,m2=c0,m3=c0; gX=dFdx(P); gY=dFdy(P);", // solo se leen las capas presentes en el punto
        "if(vPeso.x>.01) capa(t_hierba,n_hierba,P,.46,k,c0,m0); if(vPeso.y>.01) capa(t_musgo,n_musgo,P,.40,k,c1,m1); if(vPeso.z>.01) capa(t_guijarros,n_guijarros,P,.52,k,c2,m2); if(vPeso.w>.01) capa(t_grava,n_grava,P,.50,k,c3,m3);",
        "c0.rgb*=vec3(.50,.80,.30); c1.rgb*=vec3(.44,.74,.28); c3.rgb=mix(vec3(dot(c3.rgb,vec3(.33))),c3.rgb,.6)*vec3(1.25,1.2,1.08);",
        "vec4 w=vPeso*(vec4(c0.a,c1.a,c2.a,c3.a)+.25); float mx=max(max(w.x,w.y),max(w.z,w.w)); w=max(w-mx*.72,0.); w/=dot(w,vec4(1.));",
        "gC=c0*w.x+c1*w.y+c2*w.z+c3*w.w; gN=m0*w.x+m1*w.y+m2*w.z+m3*w.w;",
        "gC.rgb*=mix(.72,1.18,mA)*mix(.86,1.12,mB); gC.rgb*=mix(vec3(1.06,1.,.86),vec3(.90,1.02,.98),mB);",
        "float moj=1.-smoothstep(.0,.16,vMundo.y-uAgua); gC.rgb*=mix(1.,.55,moj*step(0.,vMundo.y-uAgua));",
        "gC.rgb=mix(gC.rgb,vec3(.20,.21,.15),smoothstep(.35,1.5,prof)*.75); diffuseColor.rgb=gC.rgb;"
      ].join("\n"),
      rug: "float roughnessFactor=mix(gN.b,.28,moj*.7);",
      normal: "{ vec2 q=(gN.xy*2.-1.)*1.25; vec3 nw=normalize((vec4(normal,0.)*viewMatrix).xyz); nw=normalize(nw+vec3(q.x,0.,q.y)); normal=normalize((viewMatrix*vec4(nw,0.)).xyz); }",
      ao: "vAO.r*mix(.55,1.,smoothstep(.1,.6,gC.a))",
      antes: "outgoingLight-=reflectedLight.directSpecular*.8*(1.-moj);" // a contraluz la hierba seca brillaba como arena
    });
    function* pon(xs, zs) { var m = new THREE.Mesh(yield* loseta(THREE, altura, xs, zs), mat); m.receiveShadow = true; grupo.add(m); }
    yield* pon(ejes(X0, X1, -14, 30, 0.4, 1.0), ejes(Z0, Z1, 18, 74, 0.45, 1.25));
    function partes(a, b, paso) { var n = Math.ceil((b - a) / paso), o = []; for (var i = 0; i <= n; i++) o.push(a + (b - a) * i / n); return o; }
    for (var i = 0; i < 5; i++) for (var j = 0; j < 5; j++) if (i !== 2 || j !== 2) {
      var x0 = FX[i], x1 = FX[i + 1], z0 = FZ[j], z1 = FZ[j + 1], fina = false; // solo hace falta detalle donde hay orilla, sendero o edificio
      for (var x = x0; x <= x1; x += 6) for (var z = z0; z <= z1; z += 6) if (lago(x, z) > -7 || aSenda(x, z) < 6) fina = true;
      yield* pon(partes(x0, x1, fina ? 1.6 : 4), partes(z0, z1, fina ? 1.6 : 4));
    }
  }

  // ---------- agua con reflejo plano real ----------
  /** el agua baja de oeste a este, más rápida por el centro del cauce; al pie de cada cascada se abre en abanico */
  function corriente(x, z, o, k) {
    var fx = 0.10, fz = 0.03, es = 0;
    RIOS.forEach(function (P) {
      for (var i = 1; i < P.length; i++) {
        var a = P[i - 1], b = P[i], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (L * L)));
        var w = mezcla(a[2], b[2], t), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (d > w + 3) continue;
        var v = (0.35 + 0.9 * suave(1, 0.15, d / w)) * 10 / w * (dx < 0 ? -1 : 1), p = Math.pow(Math.max(0, 1 - d / (w + 3)), 0.5); fx += v * dx / L * p * 0.5; fz += v * dz / L * p * 0.5;
      }
    });
    CASCADAS.forEach(function (c) { var dx = x - c[0], dz = z - c[1], d = Math.hypot(dx, dz) || 1, q = suave(c[2] * 1.7, c[2] * 0.3, d); fx = mezcla(fx, dx / d * 1.5, q); fz = mezcla(fz, dz / d * 1.5, q); es = Math.max(es, q); });
    o[k] = Math.max(-2, Math.min(2, fx)); o[k + 1] = Math.max(-2, Math.min(2, fz)); o[k + 2] = es;
  }

  function crearAgua(THREE) {
    function* lamina(altura, xs, zs) {
      var prof = [], g = yield* rejilla(THREE, xs, zs, function (x, z) { var l = Math.abs(x) - LADO; prof.push(l > 0 ? (15 - Math.abs(z - rioLejos(x))) * 0.1 : AGUA - altura(x, z)); return AGUA + Math.max(0, l) * 0.002; }, function (k) { return prof[k] > -0.03; });
      g.setAttribute("aProf", new THREE.BufferAttribute(new Float32Array(prof), 1));
      var p = g.attributes.position, fl = new Float32Array(p.count * 3); // mapa de corriente: dirección, rapidez y espuma
      for (var i = 0; i < p.count; i++) { if (i % 400 === 0) yield; corriente(p.getX(i), p.getZ(i), fl, i * 3); }
      g.setAttribute("aFlu", new THREE.BufferAttribute(fl, 3)); return g;
    }
    var rt = new THREE.WebGLRenderTarget(1024, 576, { type: THREE.HalfFloatType, samples: 0 });
    var MR = new THREE.Matrix4();
    var mat = new THREE.ShaderMaterial({
      uniforms: { uT: U.uT, uSolDir: U.uSolDir, uSolCol: U.uSolCol, tR: { value: rt.texture }, uMR: { value: MR } },
      vertexShader: "attribute float aProf; attribute vec3 aFlu; varying vec3 vFl; varying float vProf; varying vec3 vW; varying vec4 vR; uniform mat4 uMR; void main(){ vProf=aProf; vFl=aFlu; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vR=uMR*w; gl_Position=projectionMatrix*viewMatrix*w; }",
      fragmentShader: [
        "uniform float uT; uniform vec3 uSolDir,uSolCol; uniform sampler2D tR; varying float vProf; varying vec3 vW,vFl; varying vec4 vR;",
        RUIDO_GLSL,
        "vec2 gr(vec2 p){ const float e=.06; float a=rr(p); return vec2(rr(p+vec2(e,0.))-a,rr(p+vec2(0.,e))-a)/e; }",
        "void main(){",
        "  vec3 V=cameraPosition-vW; float D=length(V); V/=D; vec2 p=vW.xz; float t=uT;",
        "  vec2 g=gr(p*vec2(.42,.60)+vec2(t*.22,t*.13))*.045;",
        // cada fase arrastra el dibujo con la corriente y se releva con la otra antes de deformarse demasiado
        "  float fa=fract(t*.42), fb=fract(t*.42+.5), wa=1.-abs(2.*fa-1.), wb=1.-wa; vec2 pa=p-vFl.xy*(fa-.5)*2.4, pb=p-vFl.xy*(fb-.5)*2.4+vec2(3.7,8.1); float ve=length(vFl.xy);",
        "  g+=(gr(pa*vec2(1.1,1.5)+5.)*wa+gr(pb*vec2(1.1,1.5)+5.)*wb)*(.050+.03*min(ve,1.5)); g+=(gr(pa*vec2(2.9,3.6)+11.)*wa+gr(pb*vec2(2.9,3.6)+11.)*wb)*.060*exp(-D*.025);",
        "  g+=gr(p*vec2(7.5,8.5)+vec2(t*1.1,t*.9))*.030*exp(-D*.09);",
        "  g*=mix(.45,1.,smoothstep(0.,.6,vProf));",
        "  vec3 N=normalize(vec3(-g.x,1.,-g.y)); float F=.02+.98*pow(1.-max(dot(N,V),0.),5.);",
        "  vec2 uv=vR.xy/vR.w+vec2(-g.x*.10,-g.y*.22)*(.35+.65*smoothstep(1.,14.,D));",
        "  vec3 R=texture2D(tR,clamp(uv,.002,.998)).rgb; R=min(R,vec3(1.9,1.35,.95)); R=mix(R,vec3(dot(R,vec3(.33)))*vec3(.82,1.,1.05),.18);",
        "  vec3 H=normalize(V+uSolDir); float sp=pow(max(dot(N,H),0.),700.)*2.5;",
        "  float esp=(1.-smoothstep(0.,.055,vProf+(rr(p*5.+t*.4)-.5)*.05))*smoothstep(-.02,.012,vProf)*.22;", // hilo húmedo en la orilla
        "  float e1=(rr(pa*1.7+rr(pa*4.)*.8)*.45+rr(pa*4.6)*.33+rr(pa*11.)*.22)*wa+(rr(pb*1.7+rr(pb*4.)*.8)*.45+rr(pb*4.6)*.33+rr(pb*11.)*.22)*wb; e1=mix(.5,e1,1.35); float or=smoothstep(.9,.0,vProf)*smoothstep(.5,1.1,ve)*.5; esp=max(esp,smoothstep(.66-vFl.z*.50-or*.35,1.0-vFl.z*.35,e1)*min(1.,vFl.z*1.4+or+smoothstep(.95,1.5,ve)*.35)*.7);", // espuma que la corriente estira
        "  float a=clamp(F*1.12+.015,0.,1.); float b=smoothstep(-.005,.05,vProf)*(1.-smoothstep(480.,630.,abs(vW.x)));",
        "  gl_FragColor=vec4((R*a+uSolCol*sp*F*2.2+vec3(.55,.62,.6)*esp)*b, max(a,esp)*b);",
        "  #include <tonemapping_fragment>",
        "  #include <colorspace_fragment>",
        "}"
      ].join("\n"),
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
    });
    var m = new THREE.Group(), marca = -1; // todas las láminas están a la misma altura y comparten un solo reflejo
    m.name = "trozo_agua"; m.userData.ocultar = []; m.userData.cada = 1; m.userData.rt = rt; var cuadro = 0;
    var cam = new THREE.PerspectiveCamera(), plano = new THREE.Plane(), v4 = new THREE.Vector4(), q = new THREE.Vector4(), dir = new THREE.Vector3(), ojo = new THREE.Vector3(), rot = new THREE.Matrix4(), dentro = false;
    function reflejar(R, escena, camara) {
      if (marca === m.userData.cuadro) return; marca = m.userData.cuadro;
      ojo.setFromMatrixPosition(camara.matrixWorld);
      if (dentro || !camara.isPerspectiveCamera || ojo.y <= AGUA) return;
      if (cuadro++ % m.userData.cada) return; // en equipos lentos se reutiliza el último reflejo
      dentro = true;
      rot.extractRotation(camara.matrixWorld);
      dir.set(0, 0, -1).applyMatrix4(rot).add(ojo);
      cam.position.set(ojo.x, 2 * AGUA - ojo.y, ojo.z);
      cam.up.set(0, 1, 0).applyMatrix4(rot); cam.up.y *= -1;
      cam.lookAt(dir.x, 2 * AGUA - dir.y, dir.z);
      cam.far = camara.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(camara.projectionMatrix);
      MR.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      // plano cercano oblicuo: lo sumergido no entra en el reflejo
      plano.set(dir.set(0, 1, 0), -AGUA + 0.02).applyMatrix4(cam.matrixWorldInverse);
      v4.set(plano.normal.x, plano.normal.y, plano.normal.z, plano.constant);
      var e = cam.projectionMatrix.elements;
      q.set((Math.sign(v4.x) + e[8]) / e[0], (Math.sign(v4.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      v4.multiplyScalar(2 / v4.dot(q));
      e[2] = v4.x; e[6] = v4.y; e[10] = v4.z + 1; e[14] = v4.w;
      var antes = R.getRenderTarget(), sombra = R.shadowMap.autoUpdate, oc = m.userData.ocultar, vis = oc.map(function (o) { var w = o.visible; o.visible = false; return w; });
      m.visible = false; R.shadowMap.autoUpdate = false;
      R.setRenderTarget(rt); R.clear(); R.render(escena, cam);
      R.shadowMap.autoUpdate = sombra; R.setRenderTarget(antes); m.visible = true;
      oc.forEach(function (o, i) { o.visible = vis[i]; });
      if (camara.viewport) R.state.viewport(camara.viewport);
      dentro = false;
    }
    m.userData.montar = function* (altura) {
      var L = [[ejes(-98, 98, -16, 32, 0.6, 1.4), ejes(18, 72, 18, 72, 0.6, 0.6)], [ejes(-LADO, -98, 0, 0, 1, 1.4), ejes(10, 74, 0, 0, 1, 0.9)], [ejes(98, LADO, 0, 0, 1, 1.4), ejes(8, 86, 0, 0, 1, 0.9)], [ejes(-640, -LADO, 0, 0, 10, 10), ejes(0, 120, 0, 0, 3, 3)], [ejes(LADO, 640, 0, 0, 10, 10), ejes(0, 120, 0, 0, 3, 3)]]; // las dos últimas siguen por la lejanía
      for (var i = 0; i < L.length; i++) { var l = new THREE.Mesh(yield* lamina(altura, L[i][0], L[i][1]), mat); l.renderOrder = 1; l.onBeforeRender = reflejar; m.add(l); }
    };
    return m;
  }

  /** mechón de briznas curvas de geometría maciza: nítido de cerca y sin transparencias que ordenar */
  function crearCesped(THREE, semilla, n, radio, alto, ancho) {
    var R = azar(semilla), pos = [], nor = [], uv = [], ao = [], idx = [];
    for (var b = 0; b < n; b++) {
      var a = R() * 6.283, d = Math.sqrt(R()) * radio, x = Math.cos(a) * d, z = Math.sin(a) * d, h = alto * (0.45 + R() * 0.75), g = R() * 6.283, cae = h * (0.15 + R() * 0.7), an = (0.007 + R() * 0.007) * (ancho || 1), k0 = pos.length / 3, tono = R();
      for (var k = 0; k < 4; k++) {
        var t = k / 3, c = cae * t * t, w = an * (1 - t * t * 0.9), px = x + Math.cos(g) * c, pz = z + Math.sin(g) * c, y = h * t * (1 - 0.25 * t * cae / h);
        for (var l = -1; l < 2; l += 2) { pos.push(px - Math.sin(g) * w * l, y, pz + Math.cos(g) * w * l); nor.push(Math.cos(a) * 0.35, 0.9, Math.sin(a) * 0.35); uv.push(tono, t); ao.push(0.30 + 0.75 * t, t * t, 0); }
        if (k) { var q = k0 + k * 2; idx.push(q - 2, q - 1, q, q, q - 1, q + 1); }
      }
    }
    var G = new THREE.BufferGeometry();
    G.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    G.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); G.setAttribute("aAO", new THREE.Float32BufferAttribute(ao, 3)); G.setIndex(idx);
    return [{ nombre: "cesped", mat: "brizna", geo: G }];
  }

  /** versión lejana de una planta de tarjetas: cada tarjeta curva de 9 vértices pasa a ser un rectángulo de 2 triángulos */
  function simplificarHojas(THREE, geo, unaDeCada) {
    var a = geo.attributes, idx = [], n = a.position.count, ix = geo.index, i0 = ix.getX(0), i1 = ix.getX(1), i2 = ix.getX(2), u = a.uv;
    var giro = (u.getX(i1) - u.getX(i0)) * (u.getY(i2) - u.getY(i0)) - (u.getY(i1) - u.getY(i0)) * (u.getX(i2) - u.getX(i0)) > 0; // mismo lado que el original
    for (var k = 0; k < n; k += 9 * (unaDeCada || 1)) {
      var c = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(function (s) { // esquinas de la tarjeta, por sus coordenadas de textura
        var m = -1e9, q = k; for (var i = k; i < k + 9; i++) { var v = a.uv.getX(i) * s[0] + a.uv.getY(i) * s[1]; if (v > m) { m = v; q = i; } } return q;
      });
      if (giro) idx.push(c[0], c[1], c[2], c[2], c[1], c[3]); else idx.push(c[0], c[2], c[1], c[2], c[3], c[1]);
    }
    var g = conIndice(THREE, geo, idx);
    if (unaDeCada > 1) { // menos tarjetas, pero más grandes: la copa conserva el volumen
      var p = a.position.clone(), f = Math.sqrt(unaDeCada) - 1;
      for (k = 0; k < n; k += 9) for (var j = 0; j < 9; j++) p.setXYZ(k + j, p.getX(k + j) + (a.position.getX(k + j) - a.position.getX(k + 4)) * f, p.getY(k + j) + (a.position.getY(k + j) - a.position.getY(k + 4)) * f, p.getZ(k + j) + (a.position.getZ(k + j) - a.position.getZ(k + 4)) * f);
      g.setAttribute("position", p);
    }
    return g;
  }
  function conIndice(THREE, geo, idx) {
    var a = geo.attributes, g = new THREE.BufferGeometry(); Object.keys(a).forEach(function (q) { g.setAttribute(q, a[q]); }); g.setIndex(idx); return g;
  }
  /** versión lejana del ramaje: solo el tronco y las ramas más largas, que son las que asoman entre la copa */
  function podar(THREE, geo, parte) {
    var ix = geo.index.array, p = geo.attributes.position, raiz = [], cajas = {};
    function f(i) { while (raiz[i] !== i) i = raiz[i] = raiz[raiz[i]]; return i; }
    for (var i = 0; i < p.count; i++) raiz.push(i);
    for (i = 0; i < ix.length; i += 3) { raiz[f(ix[i + 1])] = f(ix[i]); raiz[f(ix[i + 2])] = f(ix[i]); }
    for (i = 0; i < p.count; i++) { var k = f(i); (cajas[k] || (cajas[k] = new THREE.Box3())).expandByPoint(new THREE.Vector3().fromBufferAttribute(p, i)); }
    var orden = Object.keys(cajas).sort(function (a, b) { return cajas[b].min.distanceTo(cajas[b].max) - cajas[a].min.distanceTo(cajas[a].max); }), queda = {};
    orden.slice(0, Math.ceil(orden.length * parte)).forEach(function (q) { queda[q] = 1; });
    var idx = []; for (i = 0; i < ix.length; i += 3) if (queda[f(ix[i])]) idx.push(ix[i], ix[i + 1], ix[i + 2]);
    return conIndice(THREE, geo, idx);
  }

  /** versión lejana de una roca: junta los vértices que caen en la misma celda de una rejilla */
  function agrupar(THREE, geo, celdas) {
    geo.computeBoundingBox();
    var p = geo.attributes.position, b = geo.boundingBox, t = b.getSize(new THREE.Vector3()), paso = Math.max(t.x, t.y, t.z) / celdas, repre = {}, r = [], ix = geo.index.array, idx = [];
    for (var i = 0; i < p.count; i++) {
      var k = Math.round((p.getX(i) - b.min.x) / paso) + "," + Math.round((p.getY(i) - b.min.y) / paso) + "," + Math.round((p.getZ(i) - b.min.z) / paso);
      r.push(k in repre ? repre[k] : (repre[k] = i));
    }
    for (i = 0; i < ix.length; i += 3) { var x = r[ix[i]], y = r[ix[i + 1]], z = r[ix[i + 2]]; if (x !== y && y !== z && x !== z) idx.push(x, y, z); }
    return conIndice(THREE, geo, idx);
  }

  // ---------- materiales ----------
  function materiales(THREE) {
    var M = {}, D = THREE.DoubleSide;
    function planta(n, tx, o) {
      M[n] = vestir(THREE, new THREE.MeshStandardMaterial({
        map: textura(THREE, tx, { aniso: 4 }), alphaTest: 0.38, alphaToCoverage: true, side: D, roughness: 0.62, metalness: 0, envMapIntensity: 0.5, color: o.color || 0xffffff
      }), { id: "hoja" + o.viento, hoja: true, viento: o.viento });
    }
    planta("hoja", "hojas", { viento: 0.07 });
    ["fern_02", "weed_plant_02", "anthurium_botany_01", "shrub_sorrel_01", "dandelion_01"].forEach(function (n) { planta(n, n, { viento: 0.03 }); });
    planta("grass_medium_01", "grass_medium_01", { viento: 0.05, color: 0xc8e08a });
    M.brizna = vestir(THREE, new THREE.MeshStandardMaterial({ side: D, roughness: 0.85, envMapIntensity: 0.4 }), {
      id: "brizna", hoja: true, viento: 0.05, trans: 0.22, vCab: "varying vec2 vB;", vCue: "vB=uv;", cab: "varying vec2 vB;",
      color: "diffuseColor.rgb*=mix(mix(vec3(.050,.105,.018),vec3(.15,.27,.045),vB.y),vec3(.26,.27,.07),smoothstep(.78,1.,vB.x)*vB.y*.7);"
    });
    M.corteza = vestir(THREE, new THREE.MeshStandardMaterial({ color: 0xb3a18e, map: textura(THREE, "corteza", { repite: 1 }), roughness: 0.92, envMapIntensity: 0.4 }), { id: "corteza", viento: 0.0001 });
    ["rock_moss_set_01", "rock_moss_set_02"].forEach(function (n) {
      M[n] = vestir(THREE, new THREE.MeshStandardMaterial({ map: textura(THREE, n), normalMap: textura(THREE, n + "_n", { dato: 1 }), roughness: 0.85, envMapIntensity: 0.5 }), { id: "roca", color: "diffuseColor.rgb*=1.5*mix(.62,1.,smoothstep(-.02,.10,vMundo.y-uAgua));" });
    });
    var grano = "{ float a=rr(vMundo.xz*3.1+vMundo.y*2.3), b=rr(vec2(vMundo.x+vMundo.z,vMundo.y)*.55); diffuseColor.rgb*=mix(.90,1.05,a)*mix(.88,1.04,b); float ch=(1.-smoothstep(0.,1.6,vMundo.y))*rr(vMundo.xz*1.4+vMundo.y*3.); diffuseColor.rgb*=mix(vec3(1.),vec3(.74,.76,.66),ch*.7); }";
    M.blanco = vestir(THREE, new THREE.MeshPhysicalMaterial({ color: 0xf5ead6, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.35, envMapIntensity: 1.35 }), { id: "blanco", color: grano });
    M.piedra = vestir(THREE, new THREE.MeshStandardMaterial({ color: 0xe3c69c, roughness: 0.72, envMapIntensity: 1.1 }), {
      id: "piedra", ao: "mix(.55,1.,vAO.r)", color: grano + "{ float v=abs(rr(vMundo.xz*vec2(1.2,5.)+rr(vMundo.xz*2.)*2.)-.5); diffuseColor.rgb*=mix(.86,1.,smoothstep(0.,.12,v)); }"
    });
    // roca grande: textura proyectada por los tres ejes y musgo en todo lo que mira hacia arriba
    M.risco = vestir(THREE, new THREE.MeshStandardMaterial({ roughness: 0.92, envMapIntensity: 1.0 }), {
      id: "risco", uniforms: { tRo: { value: textura(THREE, "roca", { repite: 1, flip: 1 }) }, tRn: { value: textura(THREE, "roca_n", { repite: 1, dato: 1, flip: 1 }) }, tMu: { value: textura(THREE, "musgo", { repite: 1, aniso: 8, flip: 1 }) } },
      vCab: "varying vec3 vNm;", vCue: "\n#ifdef USE_INSTANCING\n vNm=normalize(mat3(instanceMatrix)*normal);\n#else\n vNm=normal;\n#endif\n", cab: "varying vec3 vNm; uniform sampler2D tRo,tRn,tMu; vec3 gNr;",
      color: "vec3 nn=normalize(vNm), pw=pow(abs(nn),vec3(5.)); pw.y*=.6; pw/=pw.x+pw.y+pw.z; vec2 ux=vMundo.zy*.21, uz=vMundo.xy*.21, uy=vMundo.xz*.21; vec3 ro=texture2D(tRo,ux).rgb*pw.x+texture2D(tRo,uz).rgb*pw.z+texture2D(tRo,uy).rgb*pw.y;"
        + " vec3 nx=texture2D(tRn,ux).rgb*2.-1., nz=texture2D(tRn,uz).rgb*2.-1.; gNr=vec3(0.,nx.y,nx.x)*pw.x+vec3(nz.x,nz.y,0.)*pw.z;"
        + " float ve=rr(vMundo.xz*.55+vMundo.y*.4), mu=smoothstep(.30,.62,nn.y+(ve-.5)*.75+(rr(vMundo.xz*2.7)-.5)*.2); vec3 mc=texture2D(tMu,vMundo.xz*.4+vMundo.y*.2).rgb*vec3(.50,.78,.30);"
        + " ro*=mix(.72,1.12,ve)*mix(vec3(.80,.90,.70),vec3(1.),smoothstep(.0,3.5,vMundo.y-uAgua)); gNr*=1.-mu*.8; diffuseColor.rgb=mix(mix(vec3(dot(ro,vec3(.33))),ro,.6)*1.35,mc,mu);",
      normal: "normal=normalize(normal+(viewMatrix*vec4(gNr*.9,0.)).xyz);"
    });
    M.metal = vestir(THREE, new THREE.MeshStandardMaterial({ color: 0xdfe3e2, roughness: 0.35, metalness: 0.55, envMapIntensity: 1.3 }), { id: "metal", ao: "mix(.6,1.,vAO.r)" });
    M.tierra = vestir(THREE, new THREE.MeshStandardMaterial({ color: 0x2a3216, roughness: 1, envMapIntensity: 0.4 }), { id: "tierra", color: "diffuseColor.rgb*=.6+.9*rr(vMundo.xz*4.)*rr(vMundo.xz*11.);" });
    M.luz = vestir(THREE, new THREE.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffd9a0, emissiveIntensity: 1.6 }), {});
    var fa = textura(THREE, "fachada", { repite: 1, flip: 1, aniso: 8 }), fe = textura(THREE, "fachada_e", { repite: 1, flip: 1, aniso: 8 });
    fa.repeat.set(0.1, 1 / 3); fe.repeat.set(0.1, 1 / 3);
    M.fachada = vestir(THREE, new THREE.MeshStandardMaterial({ color: new THREE.Color(1.0, 1.25, 1.3), map: fa, emissiveMap: fe, emissive: 0xffc27a, emissiveIntensity: 1.5, roughness: 0.12, metalness: 0.55, envMapIntensity: 1.7, side: D }), { id: "fachada", ao: "mix(.6,1.,vAO.r)",
      antes: "{ float pl=rr(floor(vMundo.y/3.3)*vec2(3.1,7.7)+vMundo.xz*.33); outgoingLight+=vec3(.16,.105,.055)*smoothstep(.45,.85,pl)+vec3(.012,.022,.022); }" });
    // vidrio fino: transmite lo que hay detrás y solo suma el reflejo según el ángulo (Fresnel)
    M.vidrio = vestir(THREE, new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.05, metalness: 0, side: D, transparent: true, depthWrite: false, envMapIntensity: 1.5,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
    }), {
      id: "vidrio", ao: "1.",
      salida: "{ float fr=.05+.95*pow(1.-abs(dot(normalize(vViewPosition),normal)),4.); vec3 es=min(reflectedLight.directSpecular,vec3(.30,.21,.13))+reflectedLight.indirectSpecular;\n gl_FragColor=vec4(es*1.15+vec3(.016,.030,.030), clamp(.07+fr*.55,0.,.8)); }"
    });
    return M;
  }

  // ---------- siembra ----------
  function* sembrar(THREE, V, altura) {
    var R = azar(667), lotes = {}, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
    var S = {
      pon: function (tipo, x, y, z, s, ry, inc, sy) {
        var l = lotes[tipo] || (lotes[tipo] = { tipo: tipo, m: [], c: [] });
        e.set((R() - 0.5) * (inc || 0), ry, (R() - 0.5) * (inc || 0)); q.setFromEuler(e);
        m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s * (sy || 1), s));
        l.m.push(m4.clone());
        var v = 0.8 + R() * 0.38; c.setRGB(v * (0.94 + R() * 0.16), v, v * (0.86 + R() * 0.16)); l.c.push(c.clone());
      }, lotes: lotes, R: R
    };
    S.resiembra = function (semilla) { S.R = R = azar(semilla); }; // la capital conserva su reparto aunque cambie el resto
    var arboles = [], T = Math.PI * 2;
    function lejosDeArboles(x, z, d) { for (var i = 0; i < arboles.length; i++) if (Math.hypot(x - arboles[i][0], z - arboles[i][1]) < d) return false; return true; }
    function prado(x, z) { return PRADOS.some(function (p) { return Math.hypot(x - p.x, z - p.z) < p.r; }); }
    function arbol(x, z, s, t, ry) {
      arboles.push([x, z]); S.pon("arbol_" + t, x, altura(x, z) - 0.05, z, s, ry == null ? R() * T : ry, 0.06);
      for (var i = 0; i < 6; i++) { // cobertura al pie
        var a = R() * T, d = 0.7 + R() * 1.8, u = x + Math.cos(a) * d, w = z + Math.sin(a) * d;
        if (lago(u, w) < -0.6 && aSenda(u, w) > 1.4 && aObra(u, w) > 0.3) S.pon(i % 2 ? "helecho" : "mata", u, altura(u, w), w, i % 2 ? 1.6 + R() : 0.6 + R() * 0.5, R() * T, 0.2);
      }
    }
    // árbol del primer plano: su copa enmarca la esquina superior derecha, como en la imagen objetivo
    arbol(13.6, 66.3, 1.12, "b", 2.65);
    // rama baja sobre el agua, vista desde el punto de llegada (8, 64)
    var ojo = new THREE.Vector3(8, 1.82, 64), fr = new THREE.Vector3(-0.1395, 0, -0.9902), de = new THREE.Vector3(0.9902, 0, -0.1395);
    for (var ra = 0; ra < 105; ra++) {
      var sx = 0.63 + R() * 0.47, sy = (sx - 0.58) * 0.62 * R() - 0.05, dd = 3.9 + R() * 2.4, pr3 = ojo.clone().addScaledVector(fr, dd).addScaledVector(de, (2 * sx - 1) * 0.985 * dd);
      S.pon(ra % 3 ? "mata" : "arbusto", pr3.x, ojo.y + (1 - 2 * sy) * 0.554 * dd, pr3.z, ra % 3 ? 0.34 + R() * 0.2 : 0.24 + R() * 0.12, R() * T, 1.6);
    }
    var i, x, z, s, o, y;
    for (i = 0; i < 5200 && arboles.length < 175; i++) {
      if (i % 64 === 0) yield;
      x = mezcla(X0 + 4, X1 - 4, R()); z = mezcla(Z0 + 4, Z1 - 4, R()); s = lago(x, z); o = aObra(x, z);
      if (s > -2.6 || o < 4.6 || aSenda(x, z) < 3 || prado(x, z)) continue;
      if (x > -20 && x < 34 && z > 14 && z < 80) continue;                      // vista despejada hacia el puente y la nave
      if (Math.abs(x) < 46 && z > -4 && z < 24 && R() < 0.75) continue;
      var bosque = ruido(x * 0.045 + 3, z * 0.045) - 0.27 * pradera(x, z), sep = bosque > 0.52 ? 4.6 : 9;
      if (bosque < 0.34 || !lejosDeArboles(x, z, sep)) continue;
      arbol(x, z, 0.62 + R() * 0.62, "abc"[Math.floor(R() * 3)]);
    }
    // arbustos y helechos en manchas: orillas y pies de edificio densos, senderos limpios
    for (i = 0; i < 15000; i++) {
      if (i % 256 === 0) yield;
      x = mezcla(X0 + 3, X1 - 3, R()); z = mezcla(Z0 + 3, Z1 - 3, R()); s = lago(x, z);
      if (s > -0.7) continue; o = aObra(x, z);
      if (o < 0.5 || aSenda(x, z) < 1.7) continue;
      var orilla = 1 - suave(1.5, 7, -s), pie = 1 - suave(1, 6, o), man = suave(0.42, 0.7, ruido(x * 0.16 + 20, z * 0.16)), lej = Math.hypot(x - 8, z - 64);
      var d = Math.max(orilla * 0.75, pie * 0.8, 0.12) * (0.25 + man); if (prado(x, z)) d *= 0.12;
      if (lej < 4.5 || R() > d) continue;
      if (lej < 9) { S.pon(R() < 0.6 ? "helecho" : "anturio", x, altura(x, z) - 0.02, z, 0.8 + R() * 0.7, R() * T, 0.2); continue; }
      if (x > -7 && x < 8 && z > 50 && z < 66 && R() < 0.6) continue;
      y = altura(x, z) - 0.03; var g = R();
      if (g < 0.24) S.pon("arbusto", x, y + 0.1, z, 0.45 + R() * 0.5, R() * T, 0.2);
      else if (g < 0.40) S.pon("arbusto_fino", x, y + 0.1, z, 0.4 + R() * 0.5, R() * T, 0.2);
      else if (g < 0.60) S.pon("mata", x, y + 0.05, z, 0.45 + R() * 0.55, R() * T, 0.2);
      else if (g < 0.86) S.pon("helecho", x, y, z, 1.3 + R() * 1.3, R() * T, 0.25);
      else S.pon("anturio", x, y, z, 0.9 + R() * 0.7, R() * T, 0.2);
    }
    // detalle cercano: hierba, hierbas bajas, flores y tréboles
    var paso = 0.28;
    for (x = -34; x < 40; x += paso) for (z = 18; z < 84; z += paso) {
      if (z === 18) yield;
      var u = x + (R() - 0.5) * paso * 1.6, w = z + (R() - 0.5) * paso * 1.6, cer = Math.hypot(u - 8, w - 64);
      var pr = cer < 11 ? 1 : cer < 26 ? 0.34 : 0.15;
      if (R() > pr) continue; s = lago(u, w); if (s > -0.25) continue;
      var se = aSenda(u, w); if (se < 1.1 || aObra(u, w) < 0.1) continue;
      var ma = ruido(u * 0.55 + 7, w * 0.55); if (ma < (cer < 11 ? 0.12 : 0.24) + (s > -0.9 ? 0.22 : 0)) continue;
      y = altura(u, w) - 0.01; g = R();
      if (g < (cer < 10 ? 0.52 : 0.74)) S.pon(R() < 0.5 ? "cesped_a" : "cesped_b", u, y, w, 0.75 + R() * 0.7, R() * T, 0.15, 0.8 + R() * 0.6);
      else if (g < (cer < 10 ? 0.72 : 0.80)) S.pon("hierba_" + Math.floor(R() * 4), u, y, w, 1.3 + R() * 1.1, R() * T, 0.2);
      else if (g < 0.88) S.pon("maleza_" + Math.floor(R() * 3), u, y, w, 1.5 + R() * 1.2, R() * T, 0.2);
      else if (g < 0.97) S.pon("trebol_" + Math.floor(R() * 3), u, y, w, 2.4 + R() * 1.6, R() * T, 0.1);
      else S.pon("flor_" + Math.floor(R() * 2), u, y, w, 1.2 + R() * 0.7, R() * T, 0.1);
    }
    // hierba alta del resto del trozo, más suelta
    for (i = 0; i < 26000; i++) {
      if (i % 256 === 0) yield;
      x = mezcla(X0 + 2, X1 - 2, R()); z = mezcla(Z0 + 2, Z1 - 2, R());
      if (x > -34 && x < 40 && z > 18 && z < 84) continue;
      s = lago(x, z); if (s > -0.4 || aSenda(x, z) < 1.3 || aObra(x, z) < 0.2) continue;
      if (ruido(x * 0.3, z * 0.3 + 60) < 0.42) continue;
      S.pon(R() < 0.5 ? "cesped_a" : "cesped_b", x, altura(x, z) - 0.02, z, 1.2 + R() * 0.9, R() * T, 0.15, 0.9 + R() * 0.6);
    }
    // rocas de orilla en grupos, medio enterradas
    for (i = 0; i < BORDE.length * 9; i++) {
      var b = BORDE[i % BORDE.length], a = R() * T, rd = Math.pow(R(), 1.6) * 2.6; x = b[0] + Math.cos(a) * rd; z = b[1] + Math.sin(a) * rd;
      if (ruido(x * 0.28 + 50, z * 0.28) < 0.46) continue;
      if (aObra(x, z) < 0.5 || aSenda(x, z) < 1.5 || !dentroTrozo(x, z, 4)) continue; s = lago(x, z); if (s > 1.6 || s < -2.4) continue;
      var tr = 0.18 + Math.pow(R(), 2.6) * 1.35; if (Math.hypot(x - 8, z - 64) < 5) tr = Math.min(tr, 0.42);
      S.pon("roca_" + Math.floor(R() * 7), x, altura(x, z) - tr * 0.10, z, tr, R() * T, 0.35, 0.8 + R() * 0.4);
    }
    // piedras sueltas y helechos del primer plano
    [[3.4, 60.6, 0.5], [2.4, 61.6, 0.34], [4.6, 62.4, 0.26], [0.6, 60.4, 0.42], [5.9, 62.1, 0.22], [3.7, 56.2, 0.4], [-0.6, 58.8, 0.3], [6.7, 62.6, 0.16], [3.1, 63.2, 0.2]].forEach(function (a, i) {
      S.pon("roca_" + i % 7, a[0], altura(a[0], a[1]) - a[2] * 0.12, a[1], a[2], i * 1.7, 0.3);
      S.pon(i % 2 ? "helecho" : "maleza_" + i % 3, a[0] - a[2] * 0.8, altura(a[0] - a[2] * 0.8, a[1]) - 0.02, a[1] - a[2] * 0.4, i % 2 ? 0.9 : 2.6, i, 0.2);
    });
    [[1.2, 61.8, 1.2], [-0.8, 60.6, 1.4], [0.4, 62.6, 1.1], [2.9, 62.4, 0.8], [-2.2, 58.6, 1.5], [3.6, 59.4, 0.9], [2.2, 60.2, 1.0], [-1.6, 62.2, 1.3], [1.6, 63.6, 0.9]].forEach(function (a, i) { S.pon("helecho", a[0], altura(a[0], a[1]) - 0.02, a[1], a[2], i * 2.1, 0.2); });
    S.resto = function* () {
      S.resiembra(6671); var n0 = arboles.length;
      function fuera(x, z) { return !dentroTrozo(x, z); }
      for (i = 0; i < 9000 && arboles.length < n0 + 1150; i++) {
        if (i % 64 === 0) yield;
        x = mezcla(-300, 300, R()); z = mezcla(-300, 300, R()); if (!fuera(x, z)) continue;
        var bq = espesura(x, z); if (bq < 0.36) continue; // bosques con claros
        if (lago(x, z) > -2.8 || aObra(x, z) < 4.2 || aSenda(x, z) < 3 || prado(x, z) || !lejosDeArboles(x, z, bq > 0.5 ? 5.2 : 11)) continue;
        arbol(x, z, 0.7 + R() * 0.75, "abc"[Math.floor(R() * 3)]);
      }
      for (i = 0; i < 26000; i++) { if (i % 256 === 0) yield; // sotobosque: orillas, pies de edificio y de roca
        x = mezcla(-290, 290, R()); z = mezcla(-290, 290, R()); if (!fuera(x, z)) continue;
        s = lago(x, z); if (s > -0.7) continue; o = aObra(x, z); if (o < 0.5 || aSenda(x, z) < 1.7) continue;
        d = Math.max((1 - suave(1.5, 8, -s)) * 0.95, (1 - suave(1, 6, o)) * 0.9, 0.10) * (0.3 + suave(0.42, 0.7, ruido(x * 0.16 + 20, z * 0.16))); if (prado(x, z)) d *= 0.12;
        if (R() > d) continue; y = altura(x, z) - 0.03; g = R();
        S.pon(g < 0.35 ? "arbusto" : g < 0.6 ? "arbusto_fino" : "mata", x, y + 0.08, z, 0.55 + R() * 0.7, R() * T, 0.2);
      }
      for (i = 0; i < 9000; i++) { if (i % 256 === 0) yield; // rocas de orilla
        x = mezcla(-300, 300, R()); z = mezcla(10, 86, R()); if (!fuera(x, z)) continue;
        s = lago(x, z); if (s > 1.4 || s < -2.4 || ruido(x * 0.28 + 50, z * 0.28) < 0.44 || aObra(x, z) < 0.5 || aSenda(x, z) < 1.5) continue;
        var t2 = 0.22 + Math.pow(R(), 2.4) * 1.5; S.pon("roca_" + Math.floor(R() * 7), x, altura(x, z) - t2 * 0.10, z, t2, R() * T, 0.35, 0.8 + R() * 0.4);
      }
    };
    /** hierba, flores y helechos de una casilla de `lado` metros; se siembra al acercarse la cámara */
    S.casilla = function (cx, cz, lado) {
      var antes = lotes; lotes = {}; S.resiembra(cx * 7349 + cz * 911 + 5);
      for (var i = 0; i < 420; i++) {
        var x = (cx + R()) * lado, z = (cz + R()) * lado; if (dentroTrozo(x, z, 2)) continue;
        var s = lago(x, z); if (s > -0.35 || aSenda(x, z) < 1.3 || aObra(x, z) < 0.2) continue;
        var hum = 1 - suave(1, 7, -s); if (ruido(x * 0.3, z * 0.3 + 60) < 0.40 - hum * 0.2) continue;
        var y = altura(x, z) - 0.02, g = R();
        if (g < 0.80) S.pon(R() < 0.5 ? "cesped_a" : "cesped_b", x, y, z, 0.8 + R() * 1.0, R() * T, 0.15, 0.7 + R() * 0.6);
        else if (g < 0.88) S.pon("hierba_" + Math.floor(R() * 4), x, y, z, 1.4 + R() * 1.2, R() * T, 0.2);
        else if (g < 0.91) S.pon("maleza_" + Math.floor(R() * 3), x, y, z, 1.5 + R() * 1.2, R() * T, 0.2);
        else if (g < 0.95 - hum * 0.02) S.pon("trebol_" + Math.floor(R() * 3), x, y, z, 2.4 + R() * 1.6, R() * T, 0.1);
        else if (g < 0.965 - hum * 0.02) S.pon("flor_" + Math.floor(R() * 2), x, y, z, 1.2 + R() * 0.7, R() * T, 0.1);
        else S.pon("helecho", x, y, z, 1.2 + R() * 1.4, R() * T, 0.25);
      }
      var o = lotes; lotes = antes; return o;
    };
    return S;
  }

  /** agrupa los ejemplares de un tipo en casillas, para descartar de golpe las que no se ven */
  function encasillar(l, lado) {
    var C = {};
    l.m.forEach(function (m, i) { var e = m.elements, k = Math.floor(e[12] / lado) + "," + Math.floor(e[14] / lado); (C[k] || (C[k] = [])).push(i); });
    return Object.keys(C).map(function (k) {
      var ix = C[k], n = ix.length, q = k.split(","), c = { x: (+q[0] + 0.5) * lado, z: (+q[1] + 0.5) * lado, n: n, m: new Float32Array(n * 16), c: new Float32Array(n * 3), tam: new Float32Array(n) };
      ix.forEach(function (i, j) { var e = l.m[i].elements; l.m[i].toArray(c.m, j * 16); l.c[i].toArray(c.c, j * 3); c.tam[j] = Math.hypot(e[0], e[1], e[2]); });
      return c;
    });
  }
  var CASILLA = 16;

  function* construir(THREE, grupo, G, M, altura, agua, estado) {
    var S = yield* sembrar(THREE, G.vegetacion, altura), T = Math.PI * 2, eje = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3();
    var TIPO_ANCLA = ["mata", "cortina", "arbolito", "helecho", "arbusto", "hiedra"];
    function pieza(nombre, x, y, z, s, rot, muestreo) {
      var g = new THREE.Group(); g.name = "trozo_" + nombre; g.position.set(x, y, z); g.rotation.y = rot; g.scale.setScalar(s);
      G[nombre].partes.forEach(function (pt) {
        var m = new THREE.Mesh(pt.geo, M[pt.mat]); m.name = pt.nombre; m.userData.cerca = pt.geo;
        m.userData.lejos = pt.lejos || (pt.lejos = /^(blanco|metal)$/.test(pt.mat) && nombre !== "cupula" ? agrupar(THREE, pt.geo, pt.mat === "metal" ? 70 : 90) : pt.geo); var vid = pt.mat === "vidrio";
        m.castShadow = !vid && pt.mat !== "luz"; m.receiveShadow = !vid; if (vid) m.renderOrder = 2; g.add(m);
      });
      grupo.add(g); estado.edificios.push(g);
      G[nombre].anclas.forEach(function (a) {
        p.set(a[1], a[2], a[3]).multiplyScalar(s).applyAxisAngle(eje, rot);
        var alta = /^(torre|bloque)/.test(nombre);
        var t = TIPO_ANCLA[a[0]], ry = a[0] === 1 || a[0] === 5 ? -a[5] + rot : a[5] * 7.3 + rot, e = a[4] * s;
        if (alta) e *= t === "arbolito" ? 0.55 : 1.18;
        if (nombre === "puente") e *= 1.1 + S.R() * 0.65;
        if (t === "arbolito") t = "arbol_" + "abc"[Math.floor(S.R() * 3)]; else if (t === "helecho") e *= 1.7; else if (t === "mata") e *= 1.05;
        S.pon(t, x + p.x, y + p.y, z + p.z, e, ry, a[0] === 1 ? 0.05 : 0.25);
      });
    }
    function edificio(b) { pieza(b.m, b.x, 0.02, b.z, b.s, b.rot); }
    function puente(b) { pieza("puente", b.x, 0.0, b.z, 1, 0); }
    for (var e = 0; e < CAPITAL; e++) { edificio(EDIFICIOS[e]); yield; }
    PUENTES.slice(0, 2).forEach(puente); yield* S.resto();
    for (e = CAPITAL; e < EDIFICIOS.length; e++) { edificio(EDIFICIOS[e]); yield; }
    PUENTES.slice(2).forEach(puente);
    FORMACIONES.forEach(function (f) {
      var y = 1e9; for (var a = 0; a < 8; a++) y = Math.min(y, altura(f.x + Math.cos(a * 0.785) * f.r * 0.6, f.z + Math.sin(a * 0.785) * f.r * 0.6)); y = f === MACIZO ? AGUA : Math.max(y, AGUA) - 0.2; var gran = f === MACIZO;
      S.pon(f.m, f.x, y, f.z, f.s, f.rot, 0);
      var g = G[f.m].partes[0].geo, ps = g.attributes.position, ns = g.attributes.normal; // la vegetación arraiga en las repisas de la roca
      for (var i = 0, puestas = 0; i < (gran ? 9000 : 500) && puestas < (gran ? 330 : 34); i++) {
        var k = Math.floor(S.R() * ps.count); if (ns.getY(k) < 0.72 || ps.getY(k) < 1 || (f.m === "cascada" && Math.abs(ps.getX(k)) < 1.7) || (gran && ps.getZ(k) > -9 && ps.getX(k) > 9 && ps.getX(k) < 30)) continue;
        p.fromBufferAttribute(ps, k).multiplyScalar(f.s).applyAxisAngle(eje, f.rot); var q = S.R(); puestas++;
        if (gran && q > 0.62 && ps.getY(k) < 34 && ps.getZ(k) < -9) { S.pon("arbol_" + "abc"[puestas % 3], f.x + p.x, y + p.y - 0.4, f.z + p.z, 0.45 + S.R() * 0.55, S.R() * T, 0.1); continue; }
        S.pon(q < 0.45 ? "mata" : q < 0.75 ? "arbusto_fino" : q < 0.9 ? "arbusto" : "helecho", f.x + p.x, y + p.y - 0.08, f.z + p.z, (q < 0.9 ? 0.45 : 1.2) + S.R() * 0.6, S.R() * T, 0.4);
      }
    });
    grupo.add(crearSaltos(THREE), crearFaroles(THREE, altura, M), crearPista(THREE, altura, M));
    if (window.EfectosVDB) { estado.bruma = crearBrumaVdb(THREE); estado.bruma.forEach(function (m) { grupo.add(m); agua.userData.ocultar.push(m); }); }

    // piezas de cada tipo de planta
    var P = {}, V = G.vegetacion.partes;
    function de(pref) { return V.filter(function (v) { return v.nombre.indexOf(pref) === 0; }); }
    function por(mat) { return V.filter(function (v) { return v.mat === mat; }); }
    ["arbol_a", "arbol_b", "arbol_c", "cortina", "hiedra"].forEach(function (n) { P[n] = de(n); });
    P.cesped_a = crearCesped(THREE, 1, 40, 0.22, 0.20); P.cesped_b = crearCesped(THREE, 2, 28, 0.20, 0.32);
    P.cesped_a[0].b = crearCesped(THREE, 1, 13, 0.22, 0.20, 2.4)[0].geo; P.cesped_b[0].b = crearCesped(THREE, 2, 9, 0.20, 0.32, 2.4)[0].geo;
    for (var iv = 0; iv < V.length; iv++) { yield; var v = V[iv]; // b: a media distancia; c: de lejos y para la sombra
      if (v.mat === "hoja") { v.b = simplificarHojas(THREE, v.geo); v.c = simplificarHojas(THREE, v.geo, 2); v.d = simplificarHojas(THREE, v.geo, 10); }
      else if (v.mat === "corteza") { v.b = podar(THREE, v.geo, 0.3); v.c = podar(THREE, v.geo, 0.12); v.d = podar(THREE, v.geo, 0.03); }
      else if (/^rock/.test(v.mat)) { v.b = agrupar(THREE, v.geo, 16); v.c = agrupar(THREE, v.geo, 9); }
      else if (/^(weed|dandelion|fern)/.test(v.mat)) v.b = agrupar(THREE, v.geo, 11);
      else if (/^(grass|shrub)/.test(v.mat)) v.b = podar(THREE, v.geo, 0.55);
    }
    P.mata = V.filter(function (v) { return /^mata/.test(v.nombre); });
    P.arbusto_fino = de("arbusto_fino"); P.arbusto = de("arbusto").filter(function (v) { return P.arbusto_fino.indexOf(v) < 0; });
    P.helecho = [por("fern_02")[1]]; P.anturio = [por("anthurium_botany_01")[0]];
    por("grass_medium_01").forEach(function (v, i) { P["hierba_" + i] = [v]; });
    por("weed_plant_02").forEach(function (v, i) { P["maleza_" + i] = [v]; });
    por("shrub_sorrel_01").forEach(function (v, i) { P["trebol_" + i] = [v]; });
    por("dandelion_01").forEach(function (v, i) { P["flor_" + i] = [v]; });
    por("rock_moss_set_01").concat(por("rock_moss_set_02")).forEach(function (v, i) { P["roca_" + i] = [v]; });

    var rama = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[13.7, 3.4, 66.2], [13.2, 5.0, 63.8], [12.1, 5.2, 61], [11.2, 4.75, 59.2], [10.1, 4.6, 58.4]].map(function (a) { return new THREE.Vector3(a[0], a[1], a[2]); })), 24, 0.055, 7);
    rama.setAttribute("aAO", new THREE.BufferAttribute(new Float32Array(rama.attributes.position.count * 3).fill(0.8), 3));
    var mr = new THREE.Mesh(rama, M.corteza); mr.castShadow = true; grupo.add(mr);

    ["aguja", "arco", "acantilado", "cascada", "macizo"].forEach(function (n) { P[n] = G[n].partes; P[n][0].b = n === "macizo" ? P[n][0].geo : agrupar(THREE, P[n][0].geo, 20); }); estado.arboles = [P.arbol_a, P.arbol_b, P.arbol_c];

    var RESERVA = { cesped_a: 5200, cesped_b: 5200, helecho: 320 }; // hueco para las casillas que se siembran sobre la marcha
    estado.sembrador = S; estado.casillas = {};
    function montarLote(k) {
      var l = S.lotes[k], partes = (P[l.tipo] || []).filter(Boolean), n = l.m.length;
      var menuda = /^(cesped|hierba|maleza|trebol|flor|helecho|anturio)/.test(k), arbol = /^arbol_/.test(k), roca = /^roca/.test(k), risco = /^(aguja|arco|acan|casc|maci)/.test(k);
      var cupo = n + (RESERVA[k] || (menuda && k !== "anturio" ? 480 : 0));
      function malla(geos, cupo) { // una malla instanciada por pieza; todas comparten las matrices
        var im0 = null;
        return partes.map(function (pt, i) {
          var im = new THREE.InstancedMesh(geos(pt), M[pt.mat], cupo);
          if (im0) im.instanceMatrix = im0.instanceMatrix; else im0 = im;
          if (pt.mat !== "corteza") im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cupo * 3), 3);
          im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.name = "trozo_" + k; grupo.add(im); return im;
        });
      }
      var niveles = [{ d: arbol ? 22 : /^cesped/.test(k) || menuda ? 11 : roca ? 8 : risco ? 70 : 12, im: malla(function (pt) { return pt.geo; }, cupo) }];
      if (partes[0].b) niveles.push({ d: arbol || /^(mata|arbusto)/.test(k) ? 55 : roca ? 24 : Infinity, im: malla(function (pt) { return pt.b; }, cupo) });
      if (partes[0].c && niveles[1].d < Infinity) niveles.push({ d: arbol ? 105 : Infinity, im: malla(function (pt) { return pt.c; }, cupo) });
      if (arbol) niveles.push({ d: Infinity, im: malla(function (pt) { return pt.d; }, cupo) });
      niveles[niveles.length - 1].d = Infinity;
      if (arbol || roca || /^arbusto/.test(k)) agua.userData.ocultar.push.apply(agua.userData.ocultar, niveles[niveles.length - 1].im); // en el reflejo no se distingue lo lejano
      if (menuda) niveles.forEach(function (nv) { agua.userData.ocultar.push.apply(agua.userData.ocultar, nv.im); });
      var lote = { tipo: k, cupo: cupo, casillas: encasillar(l, 24), vivas: [], niveles: niveles, roca: roca, menuda: menuda, guarda: arbol ? 25 : menuda ? 7 : 14,
        alcance: /^cesped/.test(k) ? 48 : /^(helecho|anturio)/.test(k) ? 38 : /^(trebol|flor)/.test(k) ? 26 : menuda ? 34 : /^(mata|cortina|hiedra|arbusto)/.test(k) ? 200 : Infinity };
      if (arbol || roca || risco || /^(arbusto|mata)/.test(k)) {
        lote.sombra = malla(function (pt) { return pt.c || pt.b || pt.geo; }, n);
        lote.sombra.forEach(function (im) {
          // la sombra usa todos los ejemplares de alrededor: no puede depender de hacia dónde se mira
          im.castShadow = true; im.onBeforeShadow = function () { im.count = lote.nSombra || 0; }; im.onAfterShadow = function () { im.count = 0; };
        });
      }
      return lote;
    }
    var lotes = [], tipos = Object.keys(S.lotes);
    for (var it = 0; it < tipos.length; it++) { yield; lotes.push(montarLote(tipos[it])); }
    return lotes;
  }

  /** la sombra cubre 184 m alrededor de un centro que sigue a la cámara a saltos; entre salto y salto no se recalcula */
  function moverSombra(estado, cam) {
    var e = cam.matrixWorld.elements, c = estado.centro, x = e[12], z = e[14], sol = estado.sol;
    if (estado.sombreado && Math.hypot(x - c.x, z - c.z) < 63) return;
    if (estado.sombreado) { var h = Math.hypot(e[8], e[10]) || 1; c.x = Math.round((x - e[8] / h * 38) / 8) * 8; c.z = Math.round((z - e[10] / h * 38) / 8) * 8; }
    estado.sombreado = true;
    sol.target.position.set(c.x, 0, c.z); sol.position.copy(estado.luz).multiplyScalar(190).add(sol.target.position); sol.target.updateMatrixWorld(); sol.updateMatrixWorld();
    estado.lotes.forEach(function (l) {
      if (!l.sombra) return; var o = 0, a = l.sombra[0].instanceMatrix;
      l.casillas.forEach(function (q) { if (Math.hypot(q.x - c.x, q.z - c.z) < 125) { a.array.set(q.m, o * 16); o += q.n; } });
      l.nSombra = o; if (o) { a.clearUpdateRanges(); a.addUpdateRange(0, o * 16); a.needsUpdate = true; }
    });
    estado.edificios.forEach(function (g) { var cerca = Math.hypot(g.position.x - c.x, g.position.z - c.z) < 135; g.children.forEach(function (m) { if (m.userData.proyecta == null) m.userData.proyecta = m.castShadow; m.castShadow = cerca && m.userData.proyecta; }); });
    estado.sombra.needsUpdate = true;
  }

  /** siembra una casilla de hierba por fotograma cerca de la cámara y olvida las lejanas */
  function sembrarCerca(estado, cam) {
    var e = cam.matrixWorld.elements, px = e[12], pz = e[14], R = 50, i0 = Math.floor((px - R) / CASILLA), i1 = Math.floor((px + R) / CASILLA), j0 = Math.floor((pz - R) / CASILLA), j1 = Math.floor((pz + R) / CASILLA), mejor = null, dm = R + 10;
    if (e[13] > 60) return;
    for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++) {
      if (estado.casillas[i + "," + j]) continue;
      var d = Math.hypot((i + 0.5) * CASILLA - px, (j + 0.5) * CASILLA - pz); if (d < dm) { dm = d; mejor = [i, j]; }
    }
    if (!mejor) { if (estado.brotes) { estado.brotes = 0; estado.vista = null; } return; }
    var k = mejor.join(","), nuevos = estado.sembrador.casilla(mejor[0], mejor[1], CASILLA);
    estado.casillas[k] = { x: (mejor[0] + 0.5) * CASILLA, z: (mejor[1] + 0.5) * CASILLA };
    estado.lotes.forEach(function (l) { if (nuevos[l.tipo]) encasillar(nuevos[l.tipo], CASILLA).forEach(function (q) { q.k = k; l.vivas.push(q); }); });
    if (++estado.brotes % 6) return; estado.vista = null;
    Object.keys(estado.casillas).forEach(function (q) {
      var c = estado.casillas[q]; if (Math.hypot(c.x - px, c.z - pz) < 95) return; delete estado.casillas[q];
      estado.lotes.forEach(function (l) { if (l.vivas.length) l.vivas = l.vivas.filter(function (v) { return v.k !== q; }); });
    });
  }

  /** elige qué plantas se dibujan y con cuánto detalle; se rehace solo cuando la cámara se mueve o gira lo bastante */
  function repartir(estado, cam) {
    var e = cam.matrixWorld.elements, px = e[12], py = e[13], pz = e[14], fx = -e[8], fz = -e[10], h = Math.hypot(fx, fz) || 1, u = estado.vista;
    fx /= h; fz /= h;
    if (u && u.fov === cam.fov && u.asp === cam.aspect && u.alc === estado.alcance && Math.hypot(px - u.x, py - u.y, pz - u.z) < 1.5 && fx * u.fx + fz * u.fz > 0.99 && Math.abs(e[9] - u.i) < 0.08) return;
    estado.vista = { x: px, y: py, z: pz, fx: fx, fz: fz, i: e[9], fov: cam.fov, asp: cam.aspect, alc: estado.alcance };
    var medio = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect) + 0.24, cono = Math.abs(e[9]) > 0.5 ? -2 : Math.cos(Math.min(medio, Math.PI)); // mirando muy arriba o abajo no se recorta
    estado.edificios.forEach(function (g) {
      var lejos = Math.hypot(g.position.x - px, g.position.z - pz) > 115 ? "lejos" : "cerca"; if (g.userData.nivel === lejos) return;
      g.userData.nivel = lejos; g.children.forEach(function (m) { m.geometry = m.userData[lejos]; });
    });
    estado.lotes.forEach(function (l) {
      var N = l.niveles, g2 = l.guarda * l.guarda, alc = l.alcance * (l.menuda ? estado.alcance : 1), a2 = alc * alc;
      N.forEach(function (nv) { nv.n = 0; });
      l.casillas.concat(l.vivas).forEach(function (q) {
        var cx = q.x - px, cz = q.z - pz, ch = Math.hypot(cx, cz);
        if (ch - 18 > alc || (ch > l.guarda + 18 && cx * fx + cz * fz + 18 < cono * (ch - 18))) return;
        for (var i = 0; i < q.n; i++) {
          var k = i * 16, dx = q.m[k + 12] - px, dy = q.m[k + 13] - py, dz = q.m[k + 14] - pz, dh2 = dx * dx + dz * dz, d2 = dh2 + dy * dy;
          if (d2 > a2 || (l.roca && d2 > 12100 * q.tam[i] * q.tam[i])) continue;
          if (dh2 > g2 && dx * fx + dz * fz < cono * Math.sqrt(dh2)) continue;
          var t = 0; while (d2 > N[t].d * N[t].d) t++;
          var nv = N[t]; if (nv.n >= l.cupo) continue;
          var im = nv.im[0].instanceMatrix.array, o = nv.n * 16;
          for (var j = 0; j < 16; j++) im[o + j] = q.m[k + j];
          for (j = 0; j < nv.im.length; j++) if (nv.im[j].instanceColor) { var c = nv.im[j].instanceColor.array, w = nv.n * 3; c[w] = q.c[i * 3]; c[w + 1] = q.c[i * 3 + 1]; c[w + 2] = q.c[i * 3 + 2]; }
          nv.n++;
        }
      });
      N.forEach(function (nv) {
        nv.im.forEach(function (im) {
          im.count = nv.n; im.visible = nv.n > 0; if (!nv.n) return;
          [[im.instanceMatrix, 16], [im.instanceColor, 3]].forEach(function (b) { if (b[0]) { b[0].clearUpdateRanges(); b[0].addUpdateRange(0, nv.n * b[1]); b[0].needsUpdate = true; } });
        });
      });
    });
  }

  /** agua de las cascadas: una lámina que sigue la pared y la bruma del pie */
  function crearSaltos(THREE) {
    var g = new THREE.Group();
    function mat(cuerpo) {
      return new THREE.ShaderMaterial({ uniforms: { uT: U.uT, uNie: U.uNie }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: "varying vec2 vU; varying float vD; void main(){ vU=uv; vec4 p=modelViewMatrix*vec4(position,1.); vD=-p.z; gl_Position=projectionMatrix*p; }",
        fragmentShader: "uniform float uT, uNie; varying vec2 vU; varying float vD;\n" + RUIDO_GLSL + "\nvoid main(){ " + cuerpo + " float n=1.-exp(-vD*vD*uNie*uNie); c=mix(c,vec3(.44,.52,.45),n); gl_FragColor=vec4(c,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" });
    }
    var salto = mat("float x=vU.x*9., f=rr(vec2(x*2.6,vU.y*.20-uT*1.5))*.45+rr(vec2(x*6.1+3.,vU.y*.42-uT*2.6))*.35+rr(vec2(x*.8,vU.y*.5-uT*2.2))*.2; float bo=(rr(vec2(vU.x*7.,vU.y*.18-uT*.35))-.5)*.34; float b=smoothstep(.02,.24,vU.x+bo)*smoothstep(.98,.76,vU.x+bo)*smoothstep(0.,1.2,vU.y); vec3 c=mix(vec3(.42,.54,.55),vec3(.90,.90,.85),smoothstep(.28,.68,f)); float a=b*mix(.45,.96,smoothstep(.2,.6,f));");
    g.add(crearSalpicaduras(THREE));
    // gran cascada: tres ramales que caen de la cresta del macizo al río
    var caida = []; for (var t = 0; t <= 14; t++) { var q = t / 14; caida.push([-3.5 + 6.4 * Math.pow(Math.min(1, q * 1.3), 0.6) + q * 1.6, 29.6 - 30.6 * q * q - (q > 0 ? 0.3 : 0)]); }
    [[-6.6, 4.6], [0.2, 6.4], [6.8, 4.2]].forEach(function (c, i) {
      var ps = [], us = [], ix = [], L = 0; caida.forEach(function (q, k) {
        if (k) L += Math.hypot(q[0] - caida[k - 1][0], q[1] - caida[k - 1][1]);
        for (var j = 0; j <= 8; j++) { var u = j / 8 - 0.5; ps.push(20 + c[0] + u * c[1] * mezcla(0.8, 1.15, k / 14), q[1], q[0] + (0.25 - u * u) * 1.8 + i % 2 * 0.5); us.push(u + 0.5, L); if (k && j) { var w = k * 9 + j; ix.push(w - 10, w - 1, w - 9, w - 9, w - 1, w); } }
      });
      var gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); gg.setAttribute("uv", new THREE.Float32BufferAttribute(us, 2)); gg.setIndex(ix);
      var m = new THREE.Mesh(gg, salto); m.position.set(MACIZO.x, AGUA, MACIZO.z); m.scale.setScalar(MACIZO.s); m.renderOrder = 3; g.add(m);
    });
    return g;
  }

  /** bruma de agua de atlas al pie de cada cascada, con los pies bajo el agua y tamaños desiguales (máx. 8 carteles) */
  function crearBrumaVdb(THREE) {
    var cS = new THREE.Color(), cC = new THREE.Color(), gris = new THREE.Color();
    var lista = CASCADAS.map(function (c) {
      var x = c[0], z = c[1], y = AGUA - 0.1, P = [];
      [[-9, 1.1], [0, 1.15], [9, 1.05]].forEach(function (q) { P.push([x + q[0], y, z + 2, q[1]]); }); // fila adelantada, bajo los tres ramales
      [[-4.5, 0.85], [0, 1.0], [4.5, 0.8]].forEach(function (q) { P.push([x + q[0], y, z - 1, q[1]]); }); // fila de atrás
      [[-15, 0.6], [15, 0.65]].forEach(function (q) { P.push([x + q[0], y, z + 1, q[1]]); }); // extremos, más pequeños
      return EfectosVDB.crear(THREE, "bruma", { posiciones: P, tamaño: c[2] * 0.9, viento: [0.5, 0.2] });
    });
    /** colores sin crear objetos por fotograma: sol casi neutro con la misma luminancia, cielo claro y ligeramente frío */
    lista.actualizar = function (t, camara) {
      var sol = U.uSolCol.value; if (!sol) return;
      var L = 0.2126 * sol.r + 0.7152 * sol.g + 0.0722 * sol.b;
      cS.copy(sol).lerp(gris.setRGB(L, L, L), 0.75).multiplyScalar(0.7); // 0.7: que no tape la base de los chorros
      cC.setRGB(0.78, 0.86, 0.96);
      lista.forEach(function (m) { m.update(t, camara, U.uSolDir.value, cS, cC); });
    };
    return lista;
  }

  /** gotas y bruma al pie de las cascadas: todo el movimiento lo calcula la tarjeta gráfica */
  function crearSalpicaduras(THREE) {
    var R = azar(5), P = [], A = [];
    CASCADAS.forEach(function (c) {
      for (var i = 0, n = c[2] > 8 ? 230 : 46; i < n; i++) { var gota = i % 3 === 0; if (window.EfectosVDB && !gota) continue; P.push(c[0] + (R() - 0.5) * c[2] * 1.7, AGUA + 0.1, c[1] + (R() - 0.5) * c[2] * 0.4); A.push(R(), gota ? 1 : 0, c[2] / 5, R()); }
    });
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("aS", new THREE.Float32BufferAttribute(A, 4));
    var m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uT: U.uT, uNie: U.uNie, uAlto: U.uAlto }, transparent: true, depthWrite: false,
      vertexShader: "attribute vec4 aS; uniform float uT,uAlto,uNie; varying float vA,vG,vR; void main(){ float v=fract(uT*mix(.16,.62,aS.y)+aS.x), an=aS.w*6.2831, k=aS.z; vec3 d=vec3(cos(an)*.9,1.,sin(an)*.8+.5); vec3 p=position+mix(d*vec3(1.6,1.1,1.6)*k*sqrt(v)+vec3(.8,0.,.2)*v*v*k, d*vec3(1.1,1.5,1.1)*k*v-vec3(0.,1.6*k*v*v,0.), aS.y); vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; float D=-m.z; gl_PointSize=min(mix(mix(.8,3.0,v)*k,.10*sqrt(k),aS.y)*uAlto/max(D,.5),420.); vA=mix(.17,.75,aS.y)*smoothstep(0.,.12,v)*(1.-v)*exp(-D*D*uNie*uNie)*smoothstep(.6,3.,D); vG=aS.y; vR=aS.w*40.; }",
      fragmentShader: "varying float vA,vG,vR;\n" + RUIDO_GLSL + "\nvoid main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2.; float a=vA*smoothstep(1.,mix(.05,.5,vG),r+(rr(q*4.+vR)-.5)*.6*(1.-vG)); if(a<.004) discard; gl_FragColor=vec4(vec3(.93,.92,.87),a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
    m.frustumCulled = false; m.renderOrder = 4; m.name = "trozo_salpicaduras"; return m;
  }

  /** la única plataforma del planeta: disco de piedra con dos anillos, bajo la nave posada */
  function crearPista(THREE, altura, M) {
    var h = 0, i; for (i = 0; i < 24; i++) h = Math.max(h, altura(NAVE.x + Math.cos(i * 0.2618) * 6, NAVE.z + Math.sin(i * 0.2618) * 6)); PISTA.y = h + 0.12;
    var p = [[0, 0], [3.0, 0], [3.05, -0.05], [3.25, -0.05], [3.3, 0], [6.2, 0], [6.25, -0.05], [6.45, -0.05], [6.5, 0], [7.1, 0], [7.25, -0.08], [7.3, -1.1]].reverse().map(function (q) { return new THREE.Vector2(q[0], q[1]); });
    var g = new THREE.LatheGeometry(p, 72), a = new Float32Array(g.attributes.position.count * 3).fill(1); for (i = 0; i < a.length / 3; i++) if (g.attributes.position.getY(i) < -0.01) a[i * 3] = 0.35;
    g.setAttribute("aAO", new THREE.BufferAttribute(a, 3)); var m = new THREE.Mesh(g, M.piedra); m.position.set(NAVE.x, PISTA.y, NAVE.z); m.receiveShadow = m.castShadow = true; m.name = "trozo_pista"; return m;
  }

  /** faroles a los lados de los caminos; el globo brilla por encima del umbral del resplandor */
  function crearFaroles(THREE, altura, M) {
    var S = [], n = 0; SENDAS.forEach(function (P) {
      var L = 5; for (var i = 1; i < P.length; i++) {
        var a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); L += l; if (L < 13) continue;
        var s = n++ % 2 ? 1 : -1, x = b[0] - (b[1] - a[1]) / l * 1.9 * s, z = b[1] + (b[0] - a[0]) / l * 1.9 * s; if (lago(x, z) > -0.8 || aObra(x, z) < 0.6 || aSenda(x, z) < 1.2) continue; L = 0; S.push([x, altura(x, z), z]);
      }
    });
    var perfil = [[0.0, 0], [0.15, 0], [0.13, 0.10], [0.055, 0.22], [0.040, 1.9], [0.075, 2.0], [0.13, 2.06], [0.0, 2.07]].map(function (q) { return new THREE.Vector2(q[0], q[1]); }), tapa = [[0.0, 2.52], [0.03, 2.50], [0.17, 2.40], [0.17, 2.37], [0.0, 2.38]].map(function (q) { return new THREE.Vector2(q[0], q[1]); });
    var g = new THREE.Group(), luz = new THREE.MeshBasicMaterial({ color: new THREE.Color(5.2, 2.9, 1.15), fog: false }), m4 = new THREE.Matrix4();
    [[new THREE.LatheGeometry(perfil, 10), M.metal, 0], [new THREE.LatheGeometry(tapa.reverse(), 12), M.metal, 0], [new THREE.SphereGeometry(0.12, 12, 8), luz, 2.22]].forEach(function (q) {
      q[0].setAttribute("aAO", new THREE.BufferAttribute(new Float32Array(q[0].attributes.position.count * 3).fill(0.9), 3));
      var im = new THREE.InstancedMesh(q[0], q[1], S.length); S.forEach(function (p, i) { im.setMatrixAt(i, m4.makeTranslation(p[0], p[1] + q[2] - 0.03, p[2])); }); im.castShadow = im.receiveShadow = !q[2]; im.computeBoundingSphere(); im.name = "trozo_farol"; g.add(im);
    });
    return g;
  }

  // ---------- cielo ----------
  function crearCielo(THREE) {
    return new THREE.ShaderMaterial({
      uniforms: { uT: U.uT, uSolDir: { value: new THREE.Vector3() }, tN: { value: textura(THREE, "nubes", { repite: 1, flip: 1, aniso: 4 }) }, uEnv: { value: 0 } },
      vertexShader: "varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: [
        "uniform float uT,uEnv; uniform vec3 uSolDir; uniform sampler2D tN; varying vec3 vD;",
        "void main(){",
        "  vec3 d=normalize(vD); float y=max(d.y,0.), c=max(dot(d,uSolDir),0.), az=dot(normalize(d.xz+1e-5),normalize(uSolDir.xz))*.5+.5;",
        "  vec3 col=mix(vec3(.30,.47,.52),vec3(.085,.255,.40),smoothstep(0.,.32,y)); col=mix(col,vec3(.030,.125,.27),smoothstep(.25,.95,y));", // verde azulado
        "  vec3 cal=mix(vec3(.52,.50,.43),vec3(1.05,.62,.30),pow(az,5.)); col=mix(col,cal,exp(-y*mix(11.,6.5,az))*mix(.45,.92,pow(az,3.)));",
        "  col+=vec3(1.,.55,.24)*(pow(c,9.)*.16+pow(c,60.)*.32);",
        "  float u=atan(d.x,-d.z)/6.2831853, el=asin(clamp(d.y,-1.,1.));",
        "  vec4 n=texture2D(tN,vec2(u*2.+.455+uT*.0021,clamp(el/.86,.004,.995)));",
        "  float ev=texture2D(tN,vec2(u*3.+.2-uT*.0012,clamp(el/.7,.004,.995))).a;", // una segunda lectura a otro ritmo va cambiando la forma
        "  float a=n.a*mix(.55,1.,smoothstep(.05,.6,ev))*smoothstep(.0,.05,y);",
        "  vec3 luz=mix(vec3(1.10,1.0,.88),vec3(1.7,1.12,.66),pow(az,6.)), som=mix(vec3(.30,.37,.44),vec3(.62,.44,.34),pow(az,6.));",
        "  vec3 nu=mix(som,luz,smoothstep(.12,.95,n.r)); nu+=vec3(1.5,.85,.4)*pow(c,24.)*(1.-a*.7);",
        "  nu=mix(nu,cal*1.05,exp(-y*9.)*.55); col=mix(col,nu,a*.94);",
        "  float an=acos(clamp(dot(d,uSolDir),-1.,1.)); col+=vec3(9.,5.2,2.3)*(1.-smoothstep(.027,.034,an))*(1.-uEnv)*(1.-a*.5)+vec3(1.3,.62,.22)*exp(-an/.045)*.7;",
        "  if(d.y<0.) col=mix(col,mix(vec3(.30,.36,.34),vec3(.06,.10,.05),uEnv),(1.-smoothstep(-.12,0.,d.y)));",
        "  gl_FragColor=vec4(col,1.);",
        "}"
      ].join("\n"),
      side: THREE.BackSide, depthWrite: false, fog: false
    });
  }

  /** colinas boscosas y río desde el borde del planeta detallado hasta el horizonte */
  function claroLejos(x, z) { return suave(0.50, 0.60, ruido(x * 0.009 + 30, z * 0.009) * 0.7 + ruido(x * 0.035, z * 0.035) * 0.3); }
  function* crearLejania(THREE, altura, grupo) {
    var NA = 288, radios = [], r = LADO - 4; while (r < 3200) { radios.push(r); r *= 1.045; }
    var n = (NA + 1) * radios.length, pos = new Float32Array(n * 3), ao = new Float32Array(n * 3).fill(1), idx = [];
    for (var j = 0; j < radios.length; j++) {
      yield;
      for (var i = 0; i <= NA; i++) {
        var a = i / NA * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = j < 14 ? 1 / Math.max(Math.abs(c), Math.abs(s)) : 1; // los primeros anillos siguen el borde cuadrado
        q = mezcla(1 / Math.max(Math.abs(c), Math.abs(s)), 1, suave(6, 26, j)); var x = c * radios[j] * q, z = s * radios[j] * q, k = j * (NA + 1) + i;
        pos[k * 3] = x; pos[k * 3 + 2] = z; pos[k * 3 + 1] = altura(x, z) - (j < 1 ? 0.6 : 0.05); ao[k * 3 + 1] = claroLejos(x, z);
        if (j && i) idx.push(k - NA - 2, k - NA - 1, k - 1, k - 1, k - NA - 1, k);
      }
    }
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aAO", new THREE.BufferAttribute(ao, 3)); g.setIndex(idx); g.computeVertexNormals(); for (k = 0; k < n; k++) ao[k * 3 + 2] = suave(0.90, 0.74, g.attributes.normal.getY(k));
    var m = new THREE.Mesh(g, vestir(THREE, new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.5 }), {
      id: "lejos", ao: "cop.z",
      cab: "vec3 cop=vec3(0.,0.,1.); float agL; float zr(float x){ float a=abs(x); return 36.+sin((a-330.)*.006)*55.*smoothstep(330.,700.,a); }",
      color: [
        "vec2 P=vMundo.xz*.15, ci=floor(P); float d1=9., te=0.; vec2 dd=vec2(0.);", // cada celda es la copa de un árbol
        "for(int i=-1;i<2;i++) for(int j=-1;j<2;j++){ vec2 c=ci+vec2(i,j), o=c+.15+.7*vec2(hh(c),hh(c+17.))-P; float l=dot(o,o); if(l<d1){ d1=l; dd=o; te=hh(c+5.); } }",
        "float leja=smoothstep(900.,200.,length(cameraPosition-vMundo)); cop=vec3(-dd*1.1*leja,mix(.75,mix(.30,1.,smoothstep(.62,.10,d1))*mix(.7,1.1,te),leja));",
        "float ma=rr(vMundo.xz*.011+4.), cl=vAO.g, pe=smoothstep(.35,.65,vAO.b+(rr(vMundo.xz*.06+vMundo.y*.05)-.5)*.9); agL=1.-smoothstep(11.,14.,abs(vMundo.z-zr(vMundo.x))+(rr(vMundo.xz*.05)-.5)*8.); float are=1.-smoothstep(13.,22.,abs(vMundo.z-zr(vMundo.x))+(rr(vMundo.xz*.05)-.5)*8.);",
        "vec3 bo=mix(vec3(.026,.052,.012),vec3(.075,.105,.024),te*.6+ma*.4), pr=mix(vec3(.070,.118,.021),vec3(.110,.140,.034),rr(vMundo.xz*.2)*.5+rr(vMundo.xz*.03)*.5);",
        "cop=mix(cop,vec3(0.,0.,1.),max(cl,are)); diffuseColor.rgb=mix(mix(bo,pr,cl),vec3(.27,.25,.17),are); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.215,.18)*mix(.45,1.15,rr(vec2(vMundo.x+vMundo.z,vMundo.y*.35)*.22)*.6+rr(vMundo.xz*.4)*.4),pe); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.004,.035,.055),agL);"
      ].join("\n"),
      normal: "normal=normalize(normal+(viewMatrix*vec4(cop.x,0.,cop.y,0.)).xyz);",
      antes: "{ vec3 v=normalize(cameraPosition-vMundo); outgoingLight=mix(outgoingLight,outgoingLight*.5+vec3(.36,.48,.50)*(.012+.9*pow(1.-v.y,5.)),agL); }"
    }));
    m.name = "trozo_lejania"; grupo.add(m); return m;
  }

  /** retrata los tres árboles, a contraluz y con el sol detrás, para poblar la lejanía con tarjetas */
  async function retratarArboles(THREE, estado, espera) {
    var R = estado.renderer, E = estado.escena, L = 512, rt = new THREE.WebGLRenderTarget(L * 3, L * 2, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
    // el juego sigue dibujando entre árbol y árbol: cada toma pone su luz y su aire y los devuelve
    function toma(fn) {
      var antes = { rt: R.getRenderTarget(), c: R.getClearColor(new THREE.Color()), a: R.getClearAlpha(), fondo: E.background, nie: E.fog.density, au: R.shadowMap.autoUpdate }, luces = [], q;
      E.traverse(function (o) { if (o.isLight) { luces.push(o); o.layers.enable(5); } });
      R.setClearColor(0x0b1606, 0); E.background = null; E.fog.density = U.uNie.value = 0; U.uNubes.value = 0; R.setRenderTarget(rt); q = fn();
      luces.forEach(function (o) { o.layers.disable(5); }); R.setRenderTarget(antes.rt); R.setClearColor(antes.c, antes.a); E.background = antes.fondo; E.fog.density = U.uNie.value = antes.nie; U.uNubes.value = 1; R.shadowMap.autoUpdate = antes.au; return q;
    }
    var vacia = new THREE.OrthographicCamera(), medidas = [], az = Math.atan2(U.uSolDir.value.x, U.uSolDir.value.z); vacia.layers.set(5);
    toma(function () { R.render(E, vacia); estado.sombra.needsUpdate = true; }); rt.scissorTest = true; // crea el mapa de sombras: sin él los materiales no pueden dibujarse
    for (var i = 0; i < estado.arboles.length; i++) {
      var g = new THREE.Group(), caja = new THREE.Box3(); g.position.y = 1;
      estado.arboles[i].forEach(function (p) { var m = new THREE.Mesh(p.geo, estado.M[p.mat]); m.layers.set(5); g.add(m); p.geo.computeBoundingBox(); caja.union(p.geo.boundingBox); }); g.updateMatrixWorld(true);
      var lado = Math.max(caja.max.x - caja.min.x, caja.max.z - caja.min.z, caja.max.y) * 1.08, cy = caja.max.y / 2, cam = new THREE.OrthographicCamera(-lado / 2, lado / 2, lado / 2, -lado / 2, 1, 200); cam.layers.set(5);
      await toma(function () { return R.compileAsync(g, cam, E); }); await espera();
      for (var f = 0; f < 2; f++) {
        toma(function () {
          var a = az + (f ? 0 : Math.PI); cam.position.set(Math.sin(a) * 60, cy + 21, Math.cos(a) * 60); cam.lookAt(0, cy + 1, 0); cam.updateMatrixWorld(); R.shadowMap.autoUpdate = false; E.add(g);
          rt.viewport.set(i * L, f * L, L, L); rt.scissor.copy(rt.viewport); R.setRenderTarget(rt); R.clear(); R.render(E, cam); E.remove(g);
        }); await espera();
      }
      medidas.push([lado, cy]);
    }
    return { tex: rt.texture, medidas: medidas };
  }

  /** bosque de tarjetas: el de la lejanía y el que tupe de lejos los bosques del planeta, que mengua al acercarse */
  function* crearBosque(THREE, altura, foto, lotes) {
    var R = azar(88), A = [], B = [];
    function pon(x, y, z, s, cerca) { var t = Math.floor(R() * 3), m = foto.medidas[t]; A.push(x, y + m[1] * s, z, m[0] * s); B.push(t, 0.75 + R() * 0.5, cerca, R() < 0.5 ? 0 : 1); }
    for (var i = 0; i < 60000 && A.length < 4 * 13000; i++) {
      if (i % 128 === 0) yield; var d = 285 + Math.pow(R(), 1.35) * 1000, a = R() * Math.PI * 2, x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.max(Math.abs(x), Math.abs(z)) < 302) continue;
      if (claroLejos(x, z) > 0.15 + R() * 0.7 || (Math.abs(x) > LADO ? 13 - Math.abs(z - rioLejos(x)) : lago(x, z)) > -9) continue;
      var y = altura(x, z); if (Math.abs(altura(x + 4, z) - y) + Math.abs(altura(x, z + 4) - y) > 4.6 || y > 45 && y - (altura(x + 18, z) + altura(x - 18, z) + altura(x, z + 18) + altura(x, z - 18)) / 4 > 5) continue; pon(x, y - 0.4, z, 0.95 + R() * 0.8 + d * 0.0006, 0);
    }
    var pies = []; lotes.forEach(function (l) { if (/^arbol_/.test(l.tipo)) l.casillas.forEach(function (q) { for (var i = 0; i < q.n; i++) pies.push([q.m[i * 16 + 12], q.m[i * 16 + 14]]); }); });
    for (i = 0; i < 14000; i++) {
      if (i % 128 === 0) yield; var p = pies[Math.floor(R() * pies.length)]; a = R() * 6.283; d = 3.5 + R() * 9; x = p[0] + Math.cos(a) * d; z = p[1] + Math.sin(a) * d;
      if (lago(x, z) > -4 || aObra(x, z) < 6 || aSenda(x, z) < 4 || PRADOS.some(function (q) { return Math.hypot(x - q.x, z - q.z) < q.r + 3; }) || espesura(x, z) < 0.38) continue;
      pon(x, altura(x, z) - 0.3, z, 0.6 + R() * 0.7, 1);
    }
    var base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute("position", base.attributes.position); g.setAttribute("uv", base.attributes.uv);
    g.setAttribute("aA", new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute("aB", new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.instanceCount = A.length / 4;
    var m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      fog: true, side: THREE.DoubleSide, uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), { tA: { value: foto.tex }, uT: U.uT, uAgua: U.uAgua, uNubes: U.uNubes, uSolDir: U.uSolDir, uSolCol: U.uSolCol }),
      vertexShader: "attribute vec4 aA,aB; varying vec2 vU; varying vec3 vMundo,vAO; varying float vTi;\n#include <fog_pars_vertex>\nvoid main(){ vec3 f=cameraPosition-aA.xyz; float D=length(f), e=aA.w*mix(1.,smoothstep(115.,190.,D),aB.z); f/=D; vec3 r=normalize(cross(vec3(0.,1.,0.),f)), u=cross(f,r); vMundo=aA.xyz+(r*position.x+u*position.y)*e; vec2 q=uv; if(aB.w>.5) q.x=1.-q.x; vU=vec2((q.x*.98+.01+aB.x)/3.,q.y*.49+.005); vAO=vec3(q.y); vTi=aB.y; vec4 mvPosition=viewMatrix*vec4(vMundo,1.); gl_Position=projectionMatrix*mvPosition; if(e<.01) gl_Position=vec4(2.,2.,2.,1.);\n#include <fog_vertex>\n}",
      fragmentShader: "uniform sampler2D tA; varying vec2 vU; varying float vTi;\n#include <common>\n#include <fog_pars_fragment>\n" + AGUA_GLSL + "\nvoid main(){ vec3 v=normalize(vMundo-cameraPosition); float w=smoothstep(-.6,.6,dot(normalize(v.xz),normalize(uSolDir.xz))); vec4 t=mix(texture2D(tA,vU+vec2(0.,.5)),texture2D(tA,vU),w); if(t.a<.42) discard; vec3 c=t.rgb/max(t.a,.5); float lu=dot(c,vec3(.3,.6,.1)); c=mix(c,vec3(.50,.78,.20)*lu,smoothstep(.05,.45,lu)*.7); c*=.86/(1.+lu*.8); c*=vTi*mix(vec3(1.08,1.,.8),vec3(.9,1.,1.),fract(vTi*7.))*mix(.42,1.,smoothstep(.1,.75,vAO.y))*sombraNube(vMundo.xz); gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n" + NIEBLA + "\n}"
    }));
    m.frustumCulled = false; m.name = "trozo_bosque"; return m;
  }

  /** cúmulos con volumen (atlas de Blender) que el viento arrastra; se atraviesan al bajar */
  function crearNubes(THREE) {
    var N = 26, R = azar(77), g = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(1, 0.5), L = [];
    g.index = base.index; g.setAttribute("position", base.attributes.position); g.setAttribute("uv", base.attributes.uv);
    for (var i = 0; i < N; i++) L.push({ x: (R() - 0.5) * 2600, z: (R() - 0.5) * 2600, y: 305 + R() * 110, t: 190 + R() * 230, c: Math.floor(R() * 4), v: R() < 0.5 ? 0 : 1, w: 6.5 + R() * 4 });
    var A = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); g.setAttribute("aN", A); g.setAttribute("aC", B); g.instanceCount = N;
    var m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { tC: { value: textura(THREE, "cumulos", { flip: 1, aniso: 2 }) }, uSolDir: U.uSolDir }, transparent: true, depthWrite: false,
      vertexShader: "attribute vec4 aN; attribute vec3 aC; varying vec2 vU; varying vec3 vP; varying float vF; void main(){ vec3 f=normalize(cameraPosition-aN.xyz), r=normalize(cross(vec3(0.,1.,0.),f)), u=cross(f,r); vP=aN.xyz+(r*position.x+u*position.y)*aN.w; vec2 q=uv; if(aC.y>.5) q.x=1.-q.x; vU=(q*vec2(.98,.96)+vec2(.01,.02)+vec2(mod(aC.x,2.),floor(aC.x*.5)))*.5; vF=aC.z; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }",
      fragmentShader: "uniform sampler2D tC; uniform vec3 uSolDir; varying vec2 vU; varying vec3 vP; varying float vF; void main(){ vec4 t=texture2D(tC,vU); vec3 d=vP-cameraPosition; float D=length(d), c=max(dot(d/D,uSolDir),0.); float a=t.a*vF*smoothstep(8.,90.,D); if(a<.004) discard;"
        + " vec3 k=t.rgb*mix(vec3(1.02,1.,.98),vec3(1.30,.96,.66),pow(c,2.)); k+=vec3(1.2,.68,.32)*pow(c,10.)*(1.-t.a)*1.6; k=mix(k,mix(vec3(.50,.58,.58),vec3(1.05,.72,.44),pow(c,3.)),1.-exp(-D*.00062)); gl_FragColor=vec4(k,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}"
    }));
    m.frustumCulled = false; m.renderOrder = 4; m.name = "trozo_nubes";
    m.userData.mover = function (dt, cam) {
      L.forEach(function (n) { n.x += n.w * dt; if (n.x - cam.position.x > 1300) n.x -= 2600; else if (n.x - cam.position.x < -1300) n.x += 2600; if (n.z - cam.position.z > 1300) n.z -= 2600; else if (n.z - cam.position.z < -1300) n.z += 2600; n.d = Math.hypot(n.x - cam.position.x, n.y - cam.position.y, n.z - cam.position.z); });
      L.sort(function (a, b) { return b.d - a.d; }).forEach(function (n, i) { // el salto de un lado al otro ocurre ya desvanecida
        var b = Math.max(Math.abs(n.x - cam.position.x), Math.abs(n.z - cam.position.z)); A.setXYZW(i, n.x, n.y, n.z, n.t); B.setXYZ(i, n.c, n.v, 1 - suave(1050, 1300, b));
      });
      A.needsUpdate = B.needsUpdate = true;
    };
    return m;
  }

  /** ocupación por metro cúbico de cada modelo, para saber si la nave toca algo; respeta el hueco de arcos y puentes */
  function* crearChoque(THREE, G, lotes) {
    var V = {}, piezas = EDIFICIOS.concat(FORMACIONES, PUENTES.map(function (p) { return { m: "puente", x: p.x, z: p.z, s: 1, rot: 0 }; })), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    function clave(x, y, z) { return (Math.round(x) + 64) * 65536 + (Math.round(y) + 32) * 256 + Math.round(z) + 64; }
    for (var i = 0; i < piezas.length; i++) {
      var n = piezas[i].m; if (V[n]) continue; var o = V[n] = { s: new Set(), r: 0, h: 0 };
      for (var k = 0; k < G[n].partes.length; k++) {
        var g = G[n].partes[k].geo, p = g.attributes.position, ix = g.index.array;
        for (var t = 0; t < ix.length; t += 3) {
          if (t % 3000 === 0) yield; a.fromBufferAttribute(p, ix[t]); b.fromBufferAttribute(p, ix[t + 1]).sub(a); c.fromBufferAttribute(p, ix[t + 2]).sub(a);
          var m = Math.max(1, Math.ceil(Math.max(b.length(), c.length()) / 0.8));
          for (var u = 0; u <= m; u++) for (var v = 0; v <= m - u; v++) { var x = a.x + (b.x * u + c.x * v) / m, y = a.y + (b.y * u + c.y * v) / m, z = a.z + (b.z * u + c.z * v) / m; o.s.add(clave(x, y, z)); o.r = Math.max(o.r, Math.hypot(x, z)); o.h = Math.max(o.h, y); }
        }
      }
    }
    piezas.forEach(function (q) { q.co = Math.cos(q.rot); q.se = Math.sin(q.rot); });
    var T = new Map(); lotes.forEach(function (l) { // troncos, en casillas de 4 m
      if (/^arbol_/.test(l.tipo)) l.casillas.forEach(function (q) { for (var i = 0; i < q.n; i++) if (q.tam[i] > 0.6) T.set(Math.round(q.m[i * 16 + 12] / 4) * 4096 + Math.round(q.m[i * 16 + 14] / 4), [q.m[i * 16 + 12], q.m[i * 16 + 13] + 6 * q.tam[i], q.m[i * 16 + 14]]); });
    });
    return function (x, y, z) {
      for (var tx = -1; tx < 2; tx++) for (var tz = -1; tz < 2; tz++) { var a = T.get((Math.round(x / 4) + tx) * 4096 + Math.round(z / 4) + tz); if (a && y < a[1] && y > a[1] - 9 && Math.hypot(x - a[0], z - a[2]) < 1.1) return "arbol"; }
      for (var i = 0; i < piezas.length; i++) {
        var q = piezas[i], o = V[q.m], dx = x - q.x, dz = z - q.z, R = o.r * q.s + 1; if (dx * dx + dz * dz > R * R || y > o.h * q.s + 1) continue;
        if (o.s.has(clave((dx * q.co - dz * q.se) / q.s, y / q.s, (dx * q.se + dz * q.co) / q.s))) return q.m;
      }
      return null;
    };
  }

  /** universo.js la llama al terminar de montar la superficie: luz, cielo y terreno antiguo */
  function ajustarEscena(THREE, c, estado) {
    var dir = c.sunDir.clone().normalize();
    var luz = new THREE.Vector3(dir.x, 0.34, dir.z).normalize(); // algo más alta que el disco: la luz llega al primer plano
    U.uSolDir.value = dir.clone(); U.uSolCol.value = new THREE.Color(1.0, 0.70, 0.42);
    var cielo = crearCielo(THREE); cielo.uniforms.uSolDir.value.copy(dir);
    c.skyMesh.material.dispose(); c.skyMesh.material = cielo; c.skyStars.visible = false;
    c.scene.fog = new THREE.FogExp2(0xb4c0b4, 0.0034); estado.escena = c.scene; estado.camara = c.camera; estado.vigente = c.vigente;
    c.renderer.toneMappingExposure = 0.98;
    c.renderer.domElement.style.filter = "contrast(1.07) saturate(1.08)"; // el filtro general del universo apaga un 20 % los blancos
    c.sun.color.setRGB(1.0, 0.74, 0.47); c.sun.intensity = 4.4;
    estado.sol = c.sun; estado.luz = luz; estado.centro = { x: 0, z: 4 }; c.worldRoot.add(c.sun.target);
    var sc = c.sun.shadow; sc.mapSize.set(4096, 4096); sc.camera.left = -92; sc.camera.right = 92; sc.camera.top = 92; sc.camera.bottom = -92; sc.camera.near = 20; sc.camera.far = 380; sc.camera.updateProjectionMatrix();
    sc.bias = -0.0004; sc.normalBias = 0.06; sc.radius = 1.6; sc.autoUpdate = false; sc.needsUpdate = true; estado.sombra = sc; estado.composer = c.composer; estado.bloom = c.bloomPass; estado.renderer = c.renderer;
    c.hemi.color.set(0xbfe0ee); c.hemi.groundColor.set(0x4d5a34); c.hemi.intensity = 1.0;
    if (c.bloomPass) { c.bloomPass.strength = 0.09; c.bloomPass.radius = 0.45; c.bloomPass.threshold = 1.3; }
    if (c.composer) [c.composer.renderTarget1, c.composer.renderTarget2].forEach(function (r) { if (r && r.samples !== 4) { r.samples = 4; r.dispose(); } });
    // reflejos del entorno a partir de este mismo cielo, cuando la textura de nubes esté lista
    estado.entorno = async function (espera) {
      var img = cielo.uniforms.tN.value.image; if (!img || !img.width) return false;
      var es = new THREE.Scene(), pm = new THREE.PMREMGenerator(c.renderer), esfera = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 20), cielo);
      es.add(esfera); esfera.updateMatrixWorld();
      if (pm._allocateTargets) { // sus programas, compilados aparte para no parar la imagen
        pm._setSize(256); var tmp = pm._allocateTargets(), es2 = new THREE.Scene(); if (pm._ggxMaterial) es2.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pm._ggxMaterial));
        for (var x of [es, es2]) { var pr = c.renderer.getRenderTarget(); c.renderer.setRenderTarget(tmp); var hecho = c.renderer.compileAsync(x, c.camera); c.renderer.setRenderTarget(pr); await hecho; await espera(); } tmp.dispose();
      }
      var rt, R = c.renderer, porPasos = pm._applyGGXFilter && pm._applyPMREM && pm._lodMeshes; if (porPasos) pm._applyPMREM = function () {};
      function pinta(fn) { var ant = R.getRenderTarget(), lim = R.autoClear; R.autoClear = false; cielo.uniforms.uEnv.value = 1; fn(); cielo.uniforms.uEnv.value = 0; R.autoClear = lim; R.setRenderTarget(ant); }
      if (!porPasos) pinta(function () { rt = pm.fromScene(es, 0, 0.1, 1200); });
      else { // cada cara del cielo y cada nivel de desenfoque en su fotograma: todo junto paraba la imagen un segundo
        rt = pm.fromScene(new THREE.Scene(), 0, 0.1, 1200);
        var ojo = new THREE.PerspectiveCamera(90, 1, 0.1, 1200), caras = [[1, 0, 1, 0, 0], [0, -1, 0, 1, 0], [1, 0, 0, 0, 1], [1, 0, -1, 0, 0], [0, 1, 0, -1, 0], [1, 0, 0, 0, -1]], lado = pm._cubeSize;
        for (var k = 0; k < 6; k++) { await espera(); var q = caras[k]; // [up y, up z, mirada]
           ojo.up.set(0, q[0], q[1]); ojo.lookAt(q[2], q[3], q[4]); rt.viewport.set(k % 3 * lado, k > 2 ? lado : 0, lado, lado); pinta(function () { R.setRenderTarget(rt); R.render(es, ojo); }); }
        for (var n = 1; n < pm._lodMeshes.length; n++) { await espera(); pinta(function () { pm._applyGGXFilter(rt, n - 1, n); }); }
        rt.viewport.set(0, 0, rt.width, rt.height); rt.scissor.set(0, 0, rt.width, rt.height);
      }
      if (c.vigente()) c.scene.environment = rt.texture; pm.dispose(); esfera.geometry.dispose(); return true;
    };
    if (c.composer) crearAmbiente(THREE, estado);
    suavizar(estado); U.uPen.value = 1; for (var ni = nivelInicial(c.renderer); ni > 0; ni--) bajarNivel(estado);
    c.surfMesh.visible = false; // el suelo nuevo cubre todo el planeta
    c.worldRoot.children.forEach(function (o) { // sin relámpagos en un cielo despejado; la sierra antigua la sustituye crearLejania
      if (o.isLine) o.material.visible = false; else if (o.isPointLight && o.color.getHex() === 0x818cf8) o.visible = false;
      else if (o.isMesh && o.geometry && o.geometry.type === "RingGeometry" && !o.material.transparent) o.visible = false;
    });
    c.worldRoot.children.forEach(function (o) { // lunas y planetas hermanos: mismo tamaño aparente, pero lejos de verdad para quien llega volando
      if (o.isMesh && o.geometry && o.geometry.type === "SphereGeometry" && o !== c.skyMesh && o.material.fog === false && o.position.length() < 400) { o.position.multiplyScalar(12); o.scale.multiplyScalar(12); }
    });
    montar(THREE, estado);
  }

  /** termina de montar el planeta por tramos y deja compilados los sombreadores y subidas las mallas antes de enseñarlo */
  async function montar(THREE, estado) {
    var R = estado.renderer, G = estado.grupo, vivo = estado.vigente, RT = estado.composer ? estado.composer.renderTarget1 : null;
    function pausa() { return new Promise(function (si) { setTimeout(si, 0); }); }
    async function espera() { // deja que la gráfica termine lo pedido y se vea un fotograma; sin esto el trabajo se le acumula y para la imagen
      for (var gl = R.getContext(), va = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), z = 0; z < 240; z++) { gl.flush(); await new Promise(function (si) { requestAnimationFrame(si); }); if (gl.getSyncParameter(va, gl.SYNC_STATUS) === gl.SIGNALED) break; }
      gl.deleteSync(va);
    }
    function paso() { estado.avance += 0.002; return espera(); }
    try {
      var modelos = cargarModelos(THREE); modelos.catch(function () {});
      var M = estado.M = materiales(THREE), nubes = estado.nubes = crearNubes(THREE);
      await porTramos(crearSuelo(THREE, estado.altura, estado.suelo), vivo); estado.avance = 0.25;
      await porTramos(estado.agua.userData.montar(estado.altura), vivo); await porTramos(crearLejania(THREE, estado.altura, G), vivo); G.add(nubes); estado.avance = 0.35;
      var g = await modelos; estado.avance = 0.45;
      var lotes = await porTramos(construir(THREE, G, g, M, estado.altura, estado.agua, estado), vivo); estado.avance = 0.65;
      estado.choque = await porTramos(crearChoque(THREE, g, lotes), vivo); estado.avance = 0.7;
      var nt = Object.keys(texturas);
      for (var i = 0; i < nt.length; i++) {
        var t = texturas[nt[i]]; for (var k = 0; k < 200 && !(t.image && t.image.width); k++) await new Promise(function (si) { setTimeout(si, 50); });
        if (!vivo()) return; if (!t.image || !t.image.width) continue; // la que falte se verá sin textura, pero el planeta abre
        if (t.image.decode) await t.image.decode().catch(function () {});
        R.initTexture(t); await espera(); estado.avance = 0.7 + 0.05 * i / nt.length;
      }
      if (estado.entorno && await estado.entorno(paso)) estado.entorno = null; await espera(); if (!vivo()) return;
      var bosque = await porTramos(crearBosque(THREE, estado.altura, await retratarArboles(THREE, estado, paso), lotes), vivo); G.add(bosque); estado.agua.userData.ocultar.push(bosque, nubes);
      var piezas = []; estado.escena.traverseVisible(function (o) { if ((o.isMesh || o.isPoints) && o.layers.mask === 1) piezas.push(o); }); // también la nave, la fauna y el cielo
      var vistos = {}, unas = piezas.filter(function (o) { var q = o.material.uuid + !!o.isInstancedMesh + !!o.instanceColor + o.receiveShadow; return vistos[q] ? false : (vistos[q] = true); });
      for (i = 0; i < unas.length; i++) { // de uno en uno: todos a la vez llenan el procesador y la imagen va a tirones
        if (!vivo()) return; var previo = R.getRenderTarget(); R.setRenderTarget(RT); var hecho = R.compileAsync(unas[i], estado.camara, estado.escena); R.setRenderTarget(previo); await hecho; await espera(); estado.avance = 0.8 + 0.1 * i / unas.length; }
      if (estado.ambiente) await estado.ambiente.compilar(R); var salida = estado.composer && estado.composer.passes.filter(function (q) { return q.isOutputPass; })[0];
      if (salida) { var es2 = new THREE.Scene(); es2.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), salida.material)); await R.compileAsync(es2, estado.camara); }
      if (!vivo()) return;
      var mini = RT || new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }), luces = []; // en el lienzo definitivo, para que la gráfica prepare justo lo que usará
      estado.escena.traverse(function (o) { if (o.isLight) { luces.push(o); o.layers.enable(5); } });
      piezas = piezas.filter(function (o) { return !estado.agua.children.includes(o); });
      // ensayo de lo que solo ocurre al enseñar el planeta (mallas, sombras y efectos de imagen), un paso por fotograma, para que su primera imagen no se atasque
      var pasos = [], sc = estado.sombra, C = estado.composer, cada = estado.agua.userData.cada; estado.lotes = lotes; estado.agua.userData.cada = 1; // ya con las piezas repartidas para la cámara de la llegada
      if (C) C.passes.forEach(function (_, i) {
        pasos.push(function () { // con la escena vacía y sin tocar la pantalla
          var activos = C.passes.map(function (q) { return q.enabled; }), capas = estado.camara.layers.mask, aPantalla = C.renderToScreen, pr = R.getRenderTarget();
          C.passes.forEach(function (q, j) { q.enabled = activos[j] && j <= i; }); C.renderToScreen = false; estado.camara.layers.set(5); R.shadowMap.autoUpdate = false; C.render(0);
          C.passes.forEach(function (q, j) { q.enabled = activos[j]; }); C.renderToScreen = aPantalla; estado.camara.layers.mask = capas; R.shadowMap.autoUpdate = true; R.setRenderTarget(pr);
        });
      });
      function deVerdad(tanda) { return function () { // el planeta tal como se verá, sombras y reflejo incluidos, pero solo con unas pocas piezas nuevas cada vez
        var pr = R.getRenderTarget(), q = C ? C.renderToScreen : 0, rec = tanda.map(function (o) { var w = o.frustumCulled; o.frustumCulled = false; return w; });
        if (tanda.length) piezas.forEach(function (o) { o.layers.set(7); }); tanda.forEach(function (o) { o.layers.set(0); }); if (sc) sc.needsUpdate = true; estado.agua.userData.cuadro++;
        if (C) { C.renderToScreen = false; C.render(0); C.renderToScreen = q; } else { R.setRenderTarget(mini); R.render(estado.escena, estado.camara); }
        R.setRenderTarget(pr); piezas.forEach(function (o) { o.layers.set(0); }); tanda.forEach(function (o, i) { o.frustumCulled = rec[i]; });
      }; }
      for (i = 0; i < piezas.length; i += 4) pasos.push(deVerdad(piezas.slice(i, i + 4))); pasos.push(deVerdad([]));
      for (i = 0; i < pasos.length; i++) { estado.avance = 0.9 + 0.1 * i / pasos.length; await espera(); if (!vivo()) return; pasos[i](); }
      if (sc) sc.needsUpdate = true;
      luces.forEach(function (o) { o.layers.disable(5); }); if (!RT) mini.dispose(); if (!vivo()) return; estado.visto = 0;
      estado.agua.userData.cada = cada; estado.avance = 1; estado.listo = true;
    } catch (e) { estado.fallo = true; console.warn("[gliese_trozo] no se pudo montar el planeta", e); }
  }

  // ---------- oclusión ambiental y rayos de sol, a media resolución y a partir de la profundidad ----------
  function crearAmbiente(THREE, estado) {
    var c = estado.composer, cam = estado.camara, rt = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }), sol = new THREE.Vector3();
    var u = { tP: { value: null }, iP: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 }, uSol: { value: new THREE.Vector3() }, uAsp: { value: 1 }, uAO: { value: 1 } };
    var quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: "varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }",
      fragmentShader: [
        "uniform sampler2D tP; uniform mat4 iP; uniform vec2 uPx; uniform vec3 uSol; uniform float uK,uAsp,uAO; varying vec2 v;",
        "vec3 pos(vec2 p){ vec4 q=iP*vec4(vec3(p,texture2D(tP,p).r)*2.-1.,1.); return q.xyz/q.w; }",
        "void main(){ vec3 P=pos(v); float D=-P.z, ao=0., luz=0.; vec2 bq=mod(floor(gl_FragCoord.xy),4.), b2=mod(bq,2.), b1=floor(bq*.5); float az=(4.*(2.*b2.x+3.*b2.y-4.*b2.x*b2.y)+2.*b1.x+3.*b1.y-4.*b1.x*b1.y+.5)/16.;",
        "  if(uAO>.5&&D<75.){ vec3 dx=dFdx(P), dy=dFdy(P); vec3 px=pos(v+vec2(uPx.x,0.))-P, mx=P-pos(v-vec2(uPx.x,0.)), py=pos(v+vec2(0.,uPx.y))-P, my=P-pos(v-vec2(0.,uPx.y)); dx=abs(px.z)<abs(mx.z)?px:mx; dy=abs(py.z)<abs(my.z)?py:my;",
        "    vec3 N=normalize(cross(dx,dy)), V=normalize(-P); float R=1.5, k=clamp(R*uK/D,3.*uPx.y,.16);", // GTAO abreviado: horizonte a ambos lados de dos cortes
        "    for(int i=0;i<2;i++){ float a=(float(i)+az)*1.5708; vec2 d=vec2(cos(a)/uAsp,sin(a))*k; for(int s=-1;s<2;s+=2){ float h=.08; for(int j=1;j<4;j++){ vec3 q=pos(v+d*float(s)*(float(j)-.5+az*.5)/3.)-P; float l=length(q); h=max(h,dot(q/l,N)*smoothstep(R*1.6,R*.4,l)); } ao+=h-.08; } }",
        "    ao=ao*.25*1.55*(1.-smoothstep(45.,75.,D)); }",
        "  if(uSol.z>0.){ vec2 d=(uSol.xy-v)/14.; vec2 p=v+d*az; for(int i=0;i<14;i++){ if(p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.) luz+=step(.99995,texture2D(tP,p).r)*(1.-float(i)*.03); p+=d; }",
        "    vec2 e=(uSol.xy-v)*vec2(uAsp,1.); luz=luz/14.*uSol.z*exp(-dot(e,e)*2.6)*(1.-exp(-D*D*.0006)); }",
        "  gl_FragColor=vec4(1.-clamp(ao,0.,.85),clamp(luz,0.,1.),0.,1.); }"
      ].join("\n") }));
    var esc = new THREE.Scene(), ojo = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; esc.add(quad);
    var pase = { enabled: true, needsSwap: false, clear: false, renderToScreen: false, esAmbiente: true, compilar: function (R) { return R.compileAsync(esc, ojo); },
      setSize: function (w, h) { rt.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1)); u.uPx.value.set(2 / w, 2 / h); }, dispose: function () { rt.dispose(); },
      render: function (R, w, leido) {
        estado.visto = performance.now();
        u.tP.value = leido.depthTexture; if (!leido.depthTexture) return; if (pase.apagar) { u.uAO.value = 0; pase.enabled = false; } // último pase: deja la textura neutra
        u.iP.value.copy(cam.projectionMatrixInverse); u.uAsp.value = cam.aspect; u.uK.value = cam.projectionMatrix.elements[5] * 0.5;
        sol.copy(U.uSolDir.value).multiplyScalar(1000).add(cam.position).project(cam); cam.getWorldDirection(v3); u.uSol.value.set(sol.x * 0.5 + 0.5, sol.y * 0.5 + 0.5, pase.apagar ? 0 : suave(0.25, 0.75, v3.dot(U.uSolDir.value)));
        R.setRenderTarget(rt); R.render(esc, ojo);
      } }, v3 = new THREE.Vector3();
    var t2 = c.renderTarget2; [c.renderTarget1, t2].forEach(function (r) { r.depthTexture = new THREE.DepthTexture(r.width, r.height); r.depthTexture.type = THREE.UnsignedIntType; r.dispose(); });
    c.insertPass(pase, 1); pase.setSize(t2.width, t2.height); estado.ambiente = pase; estado.ambienteU = u; estado.ambienteTex = rt.texture;
    pase.quitar = function () { c.removePass(pase); [c.renderTarget1, t2].forEach(function (r) { if (r.depthTexture) { r.depthTexture.dispose(); r.depthTexture = null; r.dispose(); } }); rt.dispose(); };
  }

  /** sin MSAA los bordes quedan dentados: el pase de salida los suaviza en la propia lectura (FXAA abreviado); universo.js lo deshace al salir */
  function suavizar(estado, fxaa) {
    var pase = estado.composer && estado.composer.passes.filter(function (q) { return q.isOutputPass; })[0]; if (!pase) return;
    var AMB = "uniform sampler2D tAm; uniform vec2 uAm; vec3 ambiente(vec3 c){ vec2 a=(texture2D(tAm,vUv-uAm).rg+texture2D(tAm,vUv+uAm).rg+texture2D(tAm,vUv+uAm*vec2(1.,-1.)).rg+texture2D(tAm,vUv+uAm*vec2(-1.,1.)).rg)*.25; return c*mix(vec3(a.r),vec3(1.),smoothstep(.5,2.5,max(c.r,c.g))*.6)+vec3(1.,.70,.40)*a.g*.42; }";
    var m = pase.material, lee = "gl_FragColor = texture2D( tDiffuse, vUv );", cv = estado.renderer.domElement;
    if (!m.userData.original) m.userData.original = m.fragmentShader;
    if (!fxaa) { // el borde de las hojas llega con opacidad parcial y el lienzo lo pintaba como puntos negros
      m.fragmentShader = m.userData.original.replace(lee, "gl_FragColor = vec4(ambiente(texture2D( tDiffuse, vUv ).rgb), 1.);").replace("void main() {", AMB + "\nvoid main() {"); m.uniforms.tAm = { value: estado.ambienteTex }; m.uniforms.uAm = { value: estado.ambienteU.uPx.value }; m.needsUpdate = true;
    } else if (!m.uniforms.uPx) {
      m.uniforms.uPx = { value: [0, 0] };
      m.fragmentShader = m.userData.original.replace("void main() {", [
        "uniform vec2 uPx;", AMB,
        "vec3 lee(vec2 d){ vec3 c=texture2D(tDiffuse,vUv+d*uPx).rgb; return c/(1.+max(c.r,max(c.g,c.b))); }", // comprimido, para que un brillo no domine la mezcla
        "float lu(vec3 c){ return sqrt(dot(c,vec3(.299,.587,.114))); }",
        "vec4 suave(){ vec3 c=lee(vec2(0.)); float a=lu(lee(vec2(-1.,-1.))),b=lu(lee(vec2(1.,-1.))),d=lu(lee(vec2(-1.,1.))),e=lu(lee(vec2(1.,1.))),m=lu(c);",
        "  float mn=min(m,min(min(a,b),min(d,e))),mx=max(m,max(max(a,b),max(d,e)));",
        "  if(mx-mn>max(.04,mx*.12)){ vec2 v=vec2((d+e)-(a+b),(a+d)-(b+e)); v=clamp(v/(min(abs(v.x),abs(v.y))+max((a+b+d+e)*.03,.008)),-6.,6.);",
        "    vec3 A=.5*(lee(v*-.1667)+lee(v*.1667)),B=A*.5+.25*(lee(v*-.5)+lee(v*.5)); float l=lu(B); c=(l<mn||l>mx)?A:B; }",
        "  return vec4(ambiente(c/max(1.-max(c.r,max(c.g,c.b)),.002)),1.); }",
        "void main() {"
      ].join("\n")).replace(lee, "gl_FragColor = suave();");
      m.needsUpdate = true;
    }
    if (m.uniforms.uPx) m.uniforms.uPx.value = [1 / estado.composer.renderTarget1.width, 1 / estado.composer.renderTarget1.height];
  }

  /** baja el coste por pasos si el equipo no llega a 28 fps; de más caro y menos visible a menos caro */
  function aligerar(estado) {
    var a = performance.now(), d = a - (estado.previo || a); estado.previo = a;
    if (!estado.listo || estado.entorno || estado.nivel >= 3) return;
    if (a - (estado.visto || 0) > 500 || d > 3000) { estado.cuadros = estado.ms = 0; return; } // pestaña oculta o carga
    estado.cuadros++; estado.ms += d;
    if (estado.ms < 2000 || estado.cuadros < 5) return;
    var fps = estado.cuadros * 1000 / estado.ms; estado.cuadros = estado.ms = 0;
    if (!estado.asentado) { estado.asentado = true; return; } // la primera ventana incluye compilar sombreadores
    if (fps >= 28) return;
    estado.asentado = false; bajarNivel(estado); try { localStorage.setItem("gliese_nivel", estado.nivel); } catch (_) {} // la próxima visita empieza ya en este nivel
  }
  function bajarNivel(estado) {
    estado.nivel++;
    if (estado.nivel === 1) {
      if (estado.composer) [estado.composer.renderTarget1, estado.composer.renderTarget2].forEach(function (r) { r.samples = 0; r.dispose(); });
      estado.cadaSombra = 600; // casi todo es fijo: basta con refrescarla de vez en cuando
      estado.agua.userData.cada = 2; suavizar(estado, true);
    } else if (estado.nivel === 2) { U.uPen.value = 0; if (estado.ambienteU) estado.ambienteU.uAO.value = 0; estado.agua.userData.cada = 3; if (estado.agua.userData.rt.width > 640) estado.agua.userData.rt.setSize(640, 360); estado.alcance = 0.7; }
    else { if (estado.ambiente) estado.ambiente.apagar = true; if (estado.composer) estado.composer.setPixelRatio(estado.renderer.getPixelRatio() * 0.75); // el lienzo no cambia de tamaño: rehacerlo congela la imagen
      if (estado.bloom) estado.bloom.setSize(estado.renderer.domElement.width * 0.375, estado.renderer.domElement.height * 0.375); suavizar(estado, true); }
  }
  /** calidad con la que se empieza: cambiarla en pleno vuelo congela la imagen, porque la gráfica rehace sus programas */
  function nivelInicial(R) {
    var n = 0; try { n = +localStorage.getItem("gliese_nivel") || 0; } catch (_) {}
    var gl = R.getContext(), x = gl.getExtension("WEBGL_debug_renderer_info"), g = x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : "";
    return Math.min(3, Math.max(n, /Intel(?!.*Arc)|UHD|Iris|Radeon\(TM\) Graphics|Mali|Adreno|PowerVR/i.test(g) ? 2 : 0)); // gráficas integradas
  }

  /** ámbar translúcido con vetas para el cristal del primer plano */
  function cristal(THREE) {
    var m = new THREE.MeshPhysicalMaterial({ color: 0xff7a18, roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, transparent: true, opacity: 0.9, flatShading: true, envMapIntensity: 1.2 });
    m.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vL;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvL=(modelMatrix*vec4(transformed,1.)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vL;" + RUIDO_GLSL)
        .replace("#include <color_fragment>", "float ve=abs(rr(vL.xy*3.1+vL.z*2.3)-.5)*2., nb=rr(vL.zy*1.7+vL.x*2.1); diffuseColor.rgb=mix(vec3(.62,.075,.002),vec3(.95,.22,.012),nb); diffuseColor.rgb=mix(vec3(1.,.52,.16),diffuseColor.rgb,smoothstep(0.,.05,ve));")
        .replace("#include <opaque_fragment>", "float fc=abs(dot(normalize(vViewPosition),normal)); outgoingLight+=vec3(.85,.20,.015)*(.10+.26*fc*nb); diffuseColor.a=mix(.97,.80,fc);\n#include <opaque_fragment>");
    };
    m.customProgramCacheKey = function () { return "trozo-cristal"; };
    return m;
  }

  window.GlieseTrozo = {
    cristal: cristal,
    NAVE: NAVE, PISTA: PISTA, PRADOS: PRADOS, CRISTAL: CRISTAL,
    /** descarga y descodifica modelos y texturas mientras el jugador aún está en el espacio */
    precargar: function (THREE) { cargarModelos(THREE); materiales(THREE); ["hierba", "musgo", "guijarros", "grava"].forEach(function (c) { textura(THREE, c, { repite: 1, aniso: 8, flip: 1 }); textura(THREE, c + "_n", { repite: 1, aniso: 4, dato: 1, flip: 1 }); }); textura(THREE, "nubes", { repite: 1, flip: 1, aniso: 4 }); textura(THREE, "cumulos", { flip: 1, aniso: 2 }); },
    /** monta el planeta en `grupo` y devuelve los ganchos que usa el planeta */
    crear: function (THREE, grupo, alturaPlaneta) {
      UTOPIA = null;
      var meseta = {}, altura = crearAltura(alturaPlaneta, meseta), estado = { n: 0, nivel: 0, cuadros: 0, ms: 0, cadaSombra: 3, alcance: 1, edificios: [], brotes: 0 }, g = new THREE.Group();
      g.name = "Gliese_trozo_prueba"; grupo.add(g);
      var sitio = buscarSitio(altura, UTOPIA_LADO); if (sitio) { meseta.x = sitio.x; meseta.z = sitio.z; meseta.y = sitio.y; meseta.h = UTOPIA_LADO / 2; UTOPIA = { x: sitio.x, z: sitio.z, h: UTOPIA_LADO / 2 }; }
      estado.grupo = g; estado.altura = altura; estado.avance = 0; estado.suelo = new THREE.Group(); estado.suelo.name = "trozo_suelo"; estado.agua = crearAgua(THREE);
      estado.agua.userData.ocultar.push(estado.suelo); g.add(estado.suelo, estado.agua); // el resto lo pone montar()
      return {
        nivel: function () { return estado.nivel; },
        listo: function () { return !!estado.listo; }, fallo: function () { return !!estado.fallo; }, avance: function () { return estado.avance; },
        choque: function (x, y, z) { return estado.choque ? estado.choque(x, y, z) : null; },
        agua: AGUA, hondo: function (x, z) { return Math.max(Math.abs(x), Math.abs(z)) > LADO ? 12 - Math.abs(z - rioLejos(x)) : lago(x, z); },
        altura: altura,
        /** sitio de la ciudad de Utopía: centro x, z y altura plana; null si no hay sitio */
        utopia: function () { return sitio ? { x: sitio.x, z: sitio.z, y: sitio.y, lado: UTOPIA_LADO } : null; },
        ajustarEscena: function (c) { ajustarEscena(THREE, c, estado); },
        /** sitio válido para objetos del juego: en tierra y lejos de construcciones */
        libre: function (x, z) { return lago(x, z) < -3 && aObra(x, z) > 4 && aSenda(x, z) > 2; },
        alturaPaseo: function (x, z, y) {
          var h = Math.max(altura(x, z), AGUA - 0.85); // se vadea la orilla sin hundirse
          if (Math.hypot(x - NAVE.x, z - NAVE.z) < 7.2) h = Math.max(h, PISTA.y);
          for (var i = 0; i < PUENTES.length; i++) {
            var u = (z - PUENTES[i].z) / (PUENTE_L / 2);
            if (Math.abs(x - PUENTES[i].x) < 2.5 && Math.abs(u) <= 1) { var t = PUENTE_H * (1 - u * u); if (y == null || y > t - 1.1) return Math.max(h, t); }
          }
          return h;
        },
        update: function (t, dt, camara) {
          U.uT.value = t; if (camara && estado.renderer) U.uAlto.value = estado.renderer.domElement.height * camara.projectionMatrix.elements[5] * 0.5; estado.agua.userData.cuadro = estado.n++; aligerar(estado);
          if (estado.sombra && estado.n % estado.cadaSombra === 0) estado.sombra.needsUpdate = true;
          if (camara) { // desde lo alto el aire es más limpio y se ve lejos
            var alto = suave(6, 140, camara.position.y); estado.escena.fog.density = U.uNie.value = mezcla(0.0028, 0.00042, alto); estado.escena.fog.color.setRGB(mezcla(0.456, 0.33, alto), mezcla(0.527, 0.45, alto), mezcla(0.456, 0.52, alto));
            if (estado.nubes) estado.nubes.userData.mover(dt || 0, camara);
            if (estado.bruma) estado.bruma.actualizar(U.uT.value, camara);
          }
          if (camara && estado.lotes) { camara.updateMatrixWorld(); sembrarCerca(estado, camara); repartir(estado, camara); if (estado.sombra) moverSombra(estado, camara); }
        }
      };
    },
    /** utilidades genéricas que reutiliza gliese_163d_mundo.js (no dependen de la geografía de Gliese 667) */
    util: {
      azar: azar, suave: suave, mezcla: mezcla, h2: h2, ruido: ruido, aSegmento: aSegmento, curva: curva, ejes: ejes, rejilla: rejilla, porTramos: porTramos,
      vestir: vestir, U: U, RUIDO_GLSL: RUIDO_GLSL, AGUA_GLSL: AGUA_GLSL, NIEBLA: NIEBLA, agrupar: agrupar, encasillar: encasillar,
      moverSombra: moverSombra, repartir: repartir, crearAmbiente: crearAmbiente, suavizar: suavizar, aligerar: aligerar
    }
  };
})();
