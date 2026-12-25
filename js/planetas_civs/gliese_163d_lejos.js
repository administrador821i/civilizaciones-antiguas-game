/**
 * Gliese 163 d: terreno lejano (de 320 m a unos 5 km) que se va creando alrededor de la cámara.
 * alturaLejos(x, z) es la forma del planeta a escala de kilómetros: mar al norte con islas, plataformas
 * de hielo con acantilado, cordilleras nevadas, fiordos y llanos con bosque. mezclarAltura() la funde con
 * la altura detallada de gliese_163d_mundo.js entre 650 y 1000 m del centro; dentro de 650 m no cambia nada.
 * crear() reparte casillas de terreno en tres niveles (160, 320 y 1280 m) que nacen y se generan por turnos.
 * Lo carga gliese_163d_mundo.js (window.Gliese163D). Reutiliza las utilidades de gliese_trozo.js.
 */
(function () {
  "use strict";
  var GT = window.GlieseTrozo && window.GlieseTrozo.util;
  if (!GT) { console.warn("[gliese_163d_lejos] falta gliese_trozo.js"); return; }
  var ruido = GT.ruido, suave = GT.suave, mezcla = GT.mezcla;
  var AGUA = -0.30;
  var R_INI = 650, R_FIN = 1000; // franja de mezcla con la altura detallada
  var PRESUPUESTO_MS = 3;        // generación por cuadro: el resto del cuadro es del juego

  /** ruido fractal de valor: n octavas, 0..1 con media 0,5 */
  function fbm(x, z, n) {
    var a = 0, s = 0, w = 0.5;
    for (var o = 0; o < n; o++) { a += w * ruido(x, z); s += w; w *= 0.5; x = x * 2.03 + 17.1; z = z * 2.03 - 9.3; }
    return a / s;
  }
  /** aristas nevadas: 1 en la cresta, 0 en el valle (ruido doblado en V) */
  function cresta(x, z, n) {
    var a = 0, s = 0, w = 0.5;
    for (var o = 0; o < n; o++) { var r = 1 - Math.abs(2 * ruido(x, z) - 1); a += w * r * r; s += w; w *= 0.5; x = x * 2.03 + 5.7; z = z * 2.03 + 1.9; }
    return a / s;
  }

  /**
   * Altura del planeta lejos del centro (m, nivel del mar AGUA). Función pura y determinista, según la lámina:
   * mar abierto, mesetas de hielo de borde quebrado que caen al agua en un acantilado y picos nevados sobre ellas.
   * c: continente, 0,5 es el borde de la meseta. Al norte domina el mar; al sur, al este y al oeste, la tierra.
   */
  function alturaLejos(x, z) {
    // el dominio se deforma: la costa hace bahías, cabos y grietas en lugar de curvas suaves
    var wx = x + 260 * (ruido(x / 420 + 3, z / 420) - 0.5) + 70 * (ruido(x / 95, z / 95 + 8) - 0.5);
    var wz = z + 260 * (ruido(x / 420 + 60, z / 420 + 21) - 0.5) + 70 * (ruido(x / 95 + 31, z / 95) - 0.5);
    var c = fbm(wx / 1300 + 3.1, wz / 1300 + 7.7, 3) - 0.09 + 0.13 * suave(-700, 900, z) + 0.10 * suave(700, 1500, Math.abs(x));
    var fondo = AGUA - 6 - 24 * suave(0.49, 0.36, c);
    // dos escalones de hielo: el frente, de 20 a 38 m, y otro más atrás; ventisqueros suaves encima
    var alto1 = 20 + 18 * ruido(x / 700 + 2, z / 700 + 6), alto2 = 16 * ruido(x / 500 + 12, z / 500 + 1);
    var h = mezcla(fondo, AGUA + alto1, suave(0.497, 0.503, c)) + alto2 * suave(0.553, 0.559, c);
    h += 5 * (fbm(x / 190, z / 190, 3) - 0.5) * suave(0.505, 0.53, c);
    // picos: aristas afiladas que nacen de la meseta, no antes de 1,3 km para no tapar la ciudad
    var mz = suave(0.57, 0.68, c) * suave(1100, 1900, Math.hypot(x, z));
    if (mz > 0) {
      var k = cresta(wx / 620 + 4, wz / 620 + 13, 5);
      h += mz * (30 + 330 * Math.pow(k, 1.9) * (0.55 + 0.9 * ruido(x / 1500 + 8, z / 1500 + 2)));
    }
    return h;
  }

  /** altura final lejos del centro: la actual dentro de 650 m, alturaLejos más allá de 1000 m */
  function mezclarAltura(h, x, z) {
    var w = suave(R_INI, R_FIN, Math.hypot(x, z));
    return w <= 0 ? h : mezcla(h, alturaLejos(x, z), w);
  }

  // ---------- niveles: casillas cuadradas alineadas con la caja detallada (±320 m) ----------
  // Ri/Ro: anillo cubierto por el nivel (cuadrado de semilado Ri por dentro, Ro por fuera); act: radio de aparición
  // banda: distancias en las que el terreno se funde con la bruma (fd máximo 0,9): al aparecer, la casilla ya es bruma
  var NIVELES = [
    { T: 160, N: 20, Ri: 320, Ro: 640, act: 1160, banda: [900, 1047], veg: true },
    { T: 320, N: 20, Ri: 640, Ro: 1280, act: 1500, banda: [900, 1274], veg: true },
    { T: 1280, N: 20, Ri: 1280, Ro: 5120, act: 3200, banda: [1900, 2295], veg: false }
  ];
  var indicesPorN = {};
  /** triángulos de una casilla: rejilla (N+1)² y faldón de 4N vértices bajo el borde (tapa las juntas entre niveles) */
  function indices(N) {
    if (indicesPorN[N]) return indicesPorN[N];
    var V = N + 1, per = bordes(N), base = V * V, idx = [], a, b, p, q, t;
    for (b = 0; b < N; b++) for (a = 0; a < N; a++) {
      var v00 = b * V + a, v10 = v00 + 1, v01 = v00 + V, v11 = v01 + 1;
      idx.push(v00, v11, v10, v00, v01, v11);
    }
    for (t = 0; t < per.length; t++) {
      p = per[t]; q = per[(t + 1) % per.length];
      var pp = base + t, qq = base + (t + 1) % per.length;
      idx.push(p, q, qq, p, qq, pp);
    }
    return (indicesPorN[N] = new Uint16Array(idx));
  }
  /** vértices del borde en orden: sur (x creciente), este (z creciente), norte (x decreciente), oeste (z decreciente) */
  function bordes(N) {
    var V = N + 1, out = [], a, b;
    for (a = 0; a < N; a++) out.push(a);
    for (b = 0; b < N; b++) out.push(b * V + N);
    for (a = N; a > 0; a--) out.push(N * V + a);
    for (b = N; b > 0; b--) out.push(b * V);
    return out;
  }

  /**
   * Geometría de una casilla: vértices de la rejilla y del faldón, normales por diferencias centrales sobre
   * una corona de un vértice (así las casillas vecinas del mismo nivel dan la misma normal en su borde).
   * Generador: cede cada pocas filas para repartir el coste entre cuadros.
   */
  function* geometriaCasilla(nv, ix, iz, altFn, pos, nor) {
    var N = nv.N, M = N + 3, s = nv.T / N, gx = ix * N, gz = iz * N, H = new Float64Array(M * M), i, j, a, b, k, V = N + 1;
    for (j = 0; j < M; j++) {
      for (i = 0; i < M; i++) H[j * M + i] = altFn((gx + i - 1) * s, (gz + j - 1) * s);
      if (j % 3 === 2) yield;
    }
    for (b = 0; b < V; b++) for (a = 0; a < V; a++) {
      k = b * V + a; var ii = a + 1, jj = b + 1, x = (gx + a) * s, z = (gz + b) * s, h = H[jj * M + ii];
      var dx = (H[jj * M + ii + 1] - H[jj * M + ii - 1]) / (2 * s), dz = (H[(jj + 1) * M + ii] - H[(jj - 1) * M + ii]) / (2 * s), l = Math.hypot(dx, 1, dz);
      pos[3 * k] = x; pos[3 * k + 1] = h; pos[3 * k + 2] = z;
      nor[3 * k] = -dx / l; nor[3 * k + 1] = 1 / l; nor[3 * k + 2] = -dz / l;
    }
    // faldón: copia de cada borde 1,5 celdas más abajo, con la normal del borde
    var per = bordes(N), base = V * V, D = 1.5 * s;
    for (var t = 0; t < per.length; t++) {
      var p = per[t], w = base + t;
      pos[3 * w] = pos[3 * p]; pos[3 * w + 1] = pos[3 * p + 1] - D; pos[3 * w + 2] = pos[3 * p + 2];
      nor[3 * w] = nor[3 * p]; nor[3 * w + 1] = nor[3 * p + 1]; nor[3 * w + 2] = nor[3 * p + 2];
    }
    yield;
  }
  /** versión síncrona para pruebas y para casillas pequeñas */
  function corre(gen) { var q; do q = gen.next(); while (!q.done); return q.value; }

  // ---------- siembra determinista por casilla: abetos, rocas, mesetas de hielo e icebergs ----------
  var VEG = [
    { tipo: "abeto_a", modelo: "abeto_a", lod1: true, cupo: 1200, alc: 1100, guarda: 25, d0: 18 },
    { tipo: "abeto_b", modelo: "abeto_b", lod1: true, cupo: 1200, alc: 1100, guarda: 25, d0: 18 },
    { tipo: "roca_a", modelo: "roca_a", cupo: 400, alc: 800, guarda: 14, roca: true },
    { tipo: "meseta", modelo: "bloque_hielo", cupo: 150, alc: 1000, guarda: 30, roca: true },
    { tipo: "iceberg_a", modelo: "iceberg_a", cupo: 150, alc: 1100, guarda: 30 },
    { tipo: "iceberg_b", modelo: "iceberg_b", cupo: 150, alc: 1100, guarda: 30 }
  ];
  function semilla(ix, iz, nivel) { return ((ix * 73856093) ^ (iz * 19349663) ^ (nivel * 83492791)) >>> 0; }
  /** matriz de columnas (como THREE) de una pieza con giro en Y y escala uniforme */
  function escribirMatriz(m, o, x, y, z, ry, s) {
    var c = Math.cos(ry) * s, sn = Math.sin(ry) * s;
    m[o] = c; m[o + 1] = 0; m[o + 2] = -sn; m[o + 3] = 0;
    m[o + 4] = 0; m[o + 5] = s; m[o + 6] = 0; m[o + 7] = 0;
    m[o + 8] = sn; m[o + 9] = 0; m[o + 10] = c; m[o + 11] = 0;
    m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
  }
  /** casilla con el formato de gliese_trozo (encasillar): n instancias, matrices, colores y escalas */
  function casillaDe(lista, cx, cz) {
    var n = lista.length, m = new Float32Array(n * 16), c = new Float32Array(n * 3), tam = new Float32Array(n);
    lista.forEach(function (it, i) { escribirMatriz(m, i * 16, it.x, it.y, it.z, it.ry, it.s); c[i * 3] = it.c[0]; c[i * 3 + 1] = it.c[1]; c[i * 3 + 2] = it.c[2]; tam[i] = it.s; });
    return { x: cx, z: cz, n: n, m: m, c: c, tam: tam };
  }

  /**
   * Crea las casillas del terreno lejano y la reserva fija de instancias. Las mallas no se crean ni se tiran:
   * cada casilla tiene su geometría desde el principio; actualizar() solo muestra u oculta y rellena por turnos.
   * estado: {grupo, agua}; altFn: altura final (mundo.js); material: el de tierra lejana (con aBanda).
   */
  function crear(THREE, estado, altFn, material) {
    var obstaculo = null, ultima = null, tiles = [], lotesVeg = null, estV = null, listo = false;
    NIVELES.forEach(function (nv, L) {
      var idx = indices(nv.N), nV = (nv.N + 1) * (nv.N + 1) + 4 * nv.N;
      for (var ix = -nv.Ro / nv.T; ix < nv.Ro / nv.T; ix++) for (var iz = -nv.Ro / nv.T; iz < nv.Ro / nv.T; iz++) {
        var x0 = ix * nv.T, z0 = iz * nv.T;
        if (x0 >= -nv.Ri && x0 + nv.T <= nv.Ri && z0 >= -nv.Ri && z0 + nv.T <= nv.Ri) continue; // lo cubre el nivel anterior
        var geo = new THREE.BufferGeometry(), pos = new Float32Array(nV * 3), nor = new Float32Array(nV * 3), ao = new Float32Array(nV * 3), ban = new Float32Array(nV * 2);
        for (var v = 0; v < nV; v++) { ao[3 * v] = 1; ban[2 * v] = nv.banda[0]; ban[2 * v + 1] = nv.banda[1]; }
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
        geo.setAttribute("aAO", new THREE.BufferAttribute(ao, 3)); geo.setAttribute("aBanda", new THREE.BufferAttribute(ban, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
        var mesh = new THREE.Mesh(geo, material); mesh.visible = false; mesh.name = "frio_casilla_" + nv.T + "_" + ix + "_" + iz;
        estado.grupo.add(mesh); if (estado.agua && estado.agua.userData) estado.agua.userData.ocultar.push(mesh); // en el reflejo del agua no se dibujan
        tiles.push({ nv: nv, nivel: L, ix: ix, iz: iz, cx: x0 + nv.T / 2, cz: z0 + nv.T / 2, pos: pos, nor: nor, geo: geo, mesh: mesh, listo: false, vis: false, gen: null, prio: 0 });
      }
    });

    /** reserva de instancias por tipo: un InstancedMesh por pieza y nivel de detalle; las casillas se llenan al generar */
    function preparar(GLB, M, alSembrar) {
      obstaculo = alSembrar;
      var ocultar = estado.agua && estado.agua.userData ? estado.agua.userData.ocultar : [];
      function malla(partes, cupo) {
        var im0 = null;
        return partes.map(function (pt) {
          var im = new THREE.InstancedMesh(pt.geo, M[pt.mat] || M.hormigon, cupo);
          if (im0) im.instanceMatrix = im0.instanceMatrix; else im0 = im;
          if (pt.mat !== "corteza") im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cupo * 3), 3);
          im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.name = "frio_lejos_" + pt.nombre; estado.grupo.add(im); ocultar.push(im);
          return im;
        });
      }
      lotesVeg = [];
      VEG.forEach(function (v) {
        var partes = GLB[v.modelo];
        if (!partes || !partes.length) return;
        var niveles = [{ d: Infinity, im: malla(partes, v.cupo) }];
        if (v.lod1 && GLB[v.modelo + "_lod1"]) niveles = [{ d: v.d0, im: malla(partes, v.cupo) }, { d: Infinity, im: malla(GLB[v.modelo + "_lod1"], v.cupo) }];
        lotesVeg.push({ tipo: v.tipo, cupo: v.cupo, casillas: [], vivas: [], niveles: niveles, roca: !!v.roca, menuda: false, guarda: v.guarda, alcance: v.alc });
      });
      estV = { lotes: lotesVeg, edificios: [], alcance: 1, vista: null };
      listo = true;
    }

    /** sembrado de una casilla de nivel con vegetación: candidatos al azar con semilla = coordenadas */
    function* sembrar(t) {
      var nv = t.nv, T = nv.T, R = GT.azar(semilla(t.ix, t.iz, t.nivel)), K = nv.N * 4, items = {}, i, x, z, h, gx, gz, sl, r, ry;
      function poner(tipo, x2, y, z2, rot, esc, col) { (items[tipo] || (items[tipo] = [])).push({ x: x2, y: y, z: z2, ry: rot, s: esc, c: col }); if (obstaculo) obstaculo(tipo === "meseta" ? "bloque_hielo" : tipo, x2, y, z2, rot, esc); }
      for (i = 0; i < K; i++) {
        if (i % 16 === 15) yield;
        x = t.ix * T + R() * T; z = t.iz * T + R() * T; h = altFn(x, z);
        if (h > AGUA + 75) continue;
        if (h < AGUA - 3) sl = 0; else { gx = (altFn(x + 2, z) - altFn(x - 2, z)) / 4; gz = (altFn(x, z + 2) - altFn(x, z - 2)) / 4; sl = Math.hypot(gx, gz); } // el fondo es casi llano
        r = R(); ry = R() * 6.2832;
        if (h < AGUA - 3) { if (sl < 0.5 && r < 0.07) poner(R() < 0.5 ? "iceberg_a" : "iceberg_b", x, AGUA - 0.4, z, ry, 0.6 + R() * 1.2, [1, 1, 1]); continue; }
        if (h > AGUA + 3 && sl < 0.35 && ruido(x * 0.008 + 3, z * 0.008 + 5) > 0.56 && r < 0.7) {
          var k = 0.84 + R() * 0.26; poner(R() < 0.5 ? "abeto_a" : "abeto_b", x, h - 0.05, z, ry, 0.8 + R() * 0.6, [k * 0.95, k, k * 1.02]); continue;
        }
        if (sl < 0.12 && r < 0.02) { poner("meseta", x, h - 0.4, z, ry, 1.5 + R() * 2.5, [1, 1, 1]); continue; }
        if (sl > 0.55 && h > AGUA + 4 && r < 0.25) { poner("roca_a", x, h - 0.3, z, ry, 0.6 + R() * 1.6, [1, 1, 1]); continue; }
      }
      Object.keys(items).forEach(function (tipo) {
        var lote = lotesVeg.filter(function (l) { return l.tipo === tipo; })[0];
        if (lote) { lote.vivas.push(casillaDe(items[tipo], t.cx, t.cz)); estV.vista = null; }
      });
    }

    var siembras = [];
    /** generador de una casilla: geometría por turnos; deja su vegetación en cola */
    function* generar(t) {
      yield* geometriaCasilla(t.nv, t.ix, t.iz, altFn, t.pos, t.nor);
      t.geo.attributes.position.needsUpdate = true; t.geo.attributes.normal.needsUpdate = true;
      t.geo.computeBoundingSphere();
      if (t.nv.veg && lotesVeg) siembras.push(sembrar(t)); // primero todo el relieve; los árboles van después
    }

    /** cada cuadro: decide qué casillas se ven, genera las que faltan (delante primero) y reparte la vegetación */
    function actualizar(cam, dt) {
      if (!listo) return;
      var tIni = performance.now();
      cam.updateMatrixWorld();
      var e = cam.matrixWorld.elements, px = e[12], pz = e[14], fx = -e[8], fz = -e[10], fl = Math.hypot(fx, fz) || 1;
      fx /= fl; fz /= fl;
      if (estado.domo) estado.domo.position.copy(cam.position); // sin esto, a más de 1 km se salía de la cúpula del cielo
      var pend = [], q, t, dx, dz, d, cerca = 0;
      for (q = 0; q < tiles.length; q++) {
        t = tiles[q]; dx = t.cx - px; dz = t.cz - pz; d = Math.hypot(dx, dz);
        if (t.listo) {
          if (t.vis && d > t.nv.act * 1.08) { t.vis = false; t.mesh.visible = false; }
          else if (!t.vis && d < t.nv.act) { t.vis = true; t.mesh.visible = true; }
        } else if (d < t.nv.act * 1.25) {
          if (d < t.nv.act) cerca++;
          t.prio = d * (1.6 - 0.6 * (dx * fx + dz * fz) / (d || 1)); // delante según el rumbo
          pend.push(t);
        }
      }
      pend.sort(function (a, b) { return a.prio - b.prio; });
      var t0 = performance.now();
      while (pend.length && performance.now() - t0 < PRESUPUESTO_MS) {
        t = pend[0];
        if (!t.gen) t.gen = generar(t);
        if (t.gen.next().done) { t.gen = null; t.listo = true; pend.shift(); }
      }
      while (!pend.length && siembras.length && performance.now() - t0 < PRESUPUESTO_MS) if (siembras[0].next().done) siembras.shift();
      inst.pendCerca = cerca; // casillas que faltaban dentro del radio al empezar el cuadro
      inst.msGen = performance.now() - t0; // para medir el coste por cuadro (depuración)
      if (estV) GT.repartir(estV, cam);
      inst.msTotal = performance.now() - tIni;
    }

    /** altura de la malla que se dibuja, no de la fórmula: con pasos de 8 a 64 m se separan varios metros en los picos */
    function suelo(x, z) {
      var m = Math.max(Math.abs(x), Math.abs(z)), nv = NIVELES.filter(function (n) { return m <= n.Ro; })[0] || NIVELES[NIVELES.length - 1];
      var s = nv.T / nv.N, i = Math.floor(x / s), j = Math.floor(z / s), u = x / s - i, w = z / s - j, c = ultima;
      if (!c || c.i !== i || c.j !== j || c.s !== s) c = ultima = { i: i, j: j, s: s, a: altFn(i * s, j * s), b: altFn((i + 1) * s, j * s), c: altFn(i * s, (j + 1) * s), d: altFn((i + 1) * s, (j + 1) * s) };
      return u >= w ? c.a + u * (c.b - c.a) + w * (c.d - c.b) : c.a + w * (c.c - c.a) + u * (c.d - c.c);
    }
    var inst = { suelo: suelo, preparar: preparar, actualizar: actualizar, casillas: tiles.length, msGen: 0, msTotal: 0, pendientes: function () { return tiles.filter(function (t) { return !t.listo; }).length + siembras.length; }, visibles: function () { return tiles.filter(function (t) { return t.vis; }).length; } };
    window.Gliese163DLejos.instancia = inst;
    return inst;
  }

  window.Gliese163DLejos = {
    alturaLejos: alturaLejos, mezcla: mezclarAltura, NIVELES: NIVELES, PRESUPUESTO_MS: PRESUPUESTO_MS,
    /** para pruebas: geometría de una casilla de nivel (sin vegetación) */
    casilla: function (L, ix, iz, altFn) {
      var nv = NIVELES[L], nV = (nv.N + 1) * (nv.N + 1) + 4 * nv.N, pos = new Float32Array(nV * 3), nor = new Float32Array(nV * 3);
      corre(geometriaCasilla(nv, ix, iz, altFn || alturaLejos, pos, nor));
      return { pos: pos, nor: nor, indices: indices(nv.N), N: nv.N };
    },
    crear: crear
  };
})();
