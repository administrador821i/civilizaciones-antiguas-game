/**
 * Caminar, correr y saltar sobre lo que de verdad se ve en un planeta: terreno, puentes, muelles, terrazas, rocas y hielo.
 * Cada modelo se da de alta con sus mallas; el piso y las paredes salen de sus triángulos, sin cajas a mano.
 * Lo usan gliese_163d_mundo.js (da de alta el planeta), civ_gliese_163d_kit.js (personaje) y universo.js (paso por cuadro).
 *
 * AndarMundo.crear({ suelo(x,z), agua, ola(x,z), limite }) -> { solido, cilindro, piso, mover, tramo, paso, moviles }
 */
(function () {
  "use strict";
  var RADIO = 0.35, ALTO = 1.8, ESCALON = 0.6, TREPA = 2.6, G = 20, SALTO = 8.4, PENDIENTE = 1.25;
  var HUNDE = 1.15;       // lo que se hunde el cuerpo al nadar: la cabeza queda fuera
  var ANDA = 5, CORRE = 12, CASILLA = 32;
  var SIN_PARED = /jardin|^luz|agua|hojas|flor/; // tarjetas de plantas, brillos y láminas de agua: no frenan

  /** triángulos de un modelo repartidos en una rejilla local (x, z); se hace una vez por modelo, al acercarse */
  function indexar(partes) {
    if (partes.indice) return partes.indice;
    var n = 0, k = 0, i, j, c, x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    partes.forEach(function (p) { n += (p.geo.index ? p.geo.index.count : p.geo.attributes.position.count) / 3; });
    var T = new Float32Array(n * 9), pared = new Uint8Array(n), piso = new Uint8Array(n);
    partes.forEach(function (p) {
      var a = p.geo.attributes.position, ix = p.geo.index, m = ix ? ix.count : a.count, e = p.matriz && p.matriz.elements;
      for (var q = 0; q < m; q += 3, k++) {
        for (c = 0; c < 3; c++) {
          var v = ix ? ix.getX(q + c) : q + c, x = a.getX(v), y = a.getY(v), z = a.getZ(v), o = k * 9 + c * 3;
          if (e) { var X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13]; z = e[2] * x + e[6] * y + e[10] * z + e[14]; x = X; y = Y; }
          T[o] = x; T[o + 1] = y; T[o + 2] = z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
        }
        var t = k * 9, ux = T[t + 3] - T[t], uy = T[t + 4] - T[t + 1], uz = T[t + 5] - T[t + 2], wx = T[t + 6] - T[t], wy = T[t + 7] - T[t + 1], wz = T[t + 8] - T[t + 2];
        var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz);
        if (l < 1e-9) continue;
        piso[k] = Math.abs(ny) > 0.55 * l ? 1 : 0; pared[k] = SIN_PARED.test(p.mat || "") ? 0 : 1;
      }
    });
    var N = Math.max(2, Math.min(128, Math.ceil(Math.sqrt(n / 3)))), s = Math.max(x1 - x0, z1 - z0, 0.01) / N * 1.0001, cuenta = new Uint32Array(N * N + 1), ids;
    function celdas(f) {
      for (k = 0; k < n; k++) {
        if (!piso[k] && !pared[k]) continue;
        var o = k * 9, i0 = Math.floor((Math.min(T[o], T[o + 3], T[o + 6]) - x0) / s), i1 = Math.floor((Math.max(T[o], T[o + 3], T[o + 6]) - x0) / s);
        var j0 = Math.floor((Math.min(T[o + 2], T[o + 5], T[o + 8]) - z0) / s), j1 = Math.floor((Math.max(T[o + 2], T[o + 5], T[o + 8]) - z0) / s);
        for (j = j0; j <= j1; j++) for (i = i0; i <= i1; i++) f(j * N + i);
      }
    }
    celdas(function (q) { cuenta[q + 1]++; });
    for (i = 0; i < N * N; i++) cuenta[i + 1] += cuenta[i];
    ids = new Uint32Array(cuenta[N * N]); var pon = cuenta.slice();
    celdas(function (q) { ids[pon[q]++] = k; });
    return (partes.indice = { T: T, pared: pared, piso: piso, N: N, s: s, x0: x0, z0: z0, ini: cuenta, ids: ids });
  }

  /** punto más alto del modelo en (x, z) que no pase de tope; -Infinity si no hay */
  function alturaEn(I, x, z, tope) {
    var i = Math.floor((x - I.x0) / I.s), j = Math.floor((z - I.z0) / I.s), alto = -Infinity, T = I.T;
    if (i < 0 || j < 0 || i >= I.N || j >= I.N) return alto;
    for (var q = I.ini[j * I.N + i], f = I.ini[j * I.N + i + 1]; q < f; q++) {
      var k = I.ids[q]; if (!I.piso[k]) continue;
      var o = k * 9, ax = T[o], az = T[o + 2], bx = T[o + 3] - ax, bz = T[o + 5] - az, cx = T[o + 6] - ax, cz = T[o + 8] - az, d = bx * cz - cx * bz;
      if (Math.abs(d) < 1e-9) continue;
      var u = ((x - ax) * cz - cx * (z - az)) / d, v = (bx * (z - az) - (x - ax) * bz) / d;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0002) continue;
      var y = T[o + 1] + u * (T[o + 4] - T[o + 1]) + v * (T[o + 7] - T[o + 1]);
      if (y > alto && y <= tope) alto = y;
    }
    return alto;
  }
  /** primer triángulo que corta el segmento a->b (locales): deja t en h.t y la normal en h.nx, h.ny, h.nz */
  function cortar(I, ax, ay, az, bx, by, bz, soloPared, h) {
    var T = I.T, dx = bx - ax, dy = by - ay, dz = bz - az, toca = false;
    var i0 = Math.max(0, Math.floor((Math.min(ax, bx) - I.x0) / I.s)), i1 = Math.min(I.N - 1, Math.floor((Math.max(ax, bx) - I.x0) / I.s));
    var j0 = Math.max(0, Math.floor((Math.min(az, bz) - I.z0) / I.s)), j1 = Math.min(I.N - 1, Math.floor((Math.max(az, bz) - I.z0) / I.s));
    for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) for (var q = I.ini[j * I.N + i], f = I.ini[j * I.N + i + 1]; q < f; q++) {
      var k = I.ids[q]; if (!I.pared[k] || (soloPared && I.piso[k])) continue;
      var o = k * 9, e1x = T[o + 3] - T[o], e1y = T[o + 4] - T[o + 1], e1z = T[o + 5] - T[o + 2], e2x = T[o + 6] - T[o], e2y = T[o + 7] - T[o + 1], e2z = T[o + 8] - T[o + 2];
      var px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-10) continue;
      var sx = ax - T[o], sy = ay - T[o + 1], sz = az - T[o + 2], u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue;
      var qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) / det; if (v < 0 || u + v > 1) continue;
      var t = (e2x * qx + e2y * qy + e2z * qz) / det; if (t < 0 || t >= h.t) continue;
      h.t = t; h.nx = e1y * e2z - e1z * e2y; h.ny = e1z * e2x - e1x * e2z; h.nz = e1x * e2y - e1y * e2x; toca = true;
    }
    return toca;
  }

  function crear(o) {
    var mapa = new Map(), golpe = { t: 1, nx: 0, ny: 0, nz: 0 }, dist = 4.2;
    var A = { activo: false, moviles: null, vel: 0, rumbo: 0, enSuelo: true, nadando: false };
    function clave(i, j) { return (i + 4096) * 8192 + j + 4096; }
    function guardar(s) {
      for (var i = Math.floor((s.x - s.r) / CASILLA); i <= Math.floor((s.x + s.r) / CASILLA); i++) for (var j = Math.floor((s.z - s.r) / CASILLA); j <= Math.floor((s.z + s.r) / CASILLA); j++) {
        var k = clave(i, j), l = mapa.get(k); if (l) l.push(s); else mapa.set(k, [s]);
      }
      return s;
    }
    function cerca(x, z) { return mapa.get(clave(Math.floor(x / CASILLA), Math.floor(z / CASILLA))) || []; }
    /** alta de un modelo: partes [{geo, mat, matriz?}] y su colocación (giro en Y, escala número o [x, y, z]) */
    A.solido = function (partes, x, y, z, rot, esc) {
      if (!partes || !partes.length) return null;
      if (!partes.caja) {
        var m = 0; partes.forEach(function (p) {
          var a = p.geo.attributes.position, e = p.matriz && p.matriz.elements;
          for (var i = 0; i < a.count; i++) { var X = a.getX(i), Y = a.getY(i), Z = a.getZ(i); m = Math.max(m, e ? Math.hypot(e[0] * X + e[4] * Y + e[8] * Z + e[12], e[2] * X + e[6] * Y + e[10] * Z + e[14]) : Math.hypot(X, Z)); }
        });
        partes.caja = m;
      }
      var E = esc && esc.length ? esc : [esc || 1, esc || 1, esc || 1];
      return guardar({ p: partes, x: x, y: y, z: z, c: Math.cos(rot || 0), s: Math.sin(rot || 0), ex: E[0], ey: E[1], ez: E[2], r: partes.caja * Math.max(E[0], E[2]) });
    };
    /** alta de un tronco o poste */
    A.cilindro = function (x, y, z, r, alto) { return guardar({ x: x, y: y, z: z, r: r, h: alto }); };

    /** piso más alto en (x, z) que no pase de y (terreno incluido, que siempre sostiene) */
    A.piso = function (x, z, y) {
      var h = o.suelo(x, z), L = cerca(x, z);
      for (var i = 0; i < L.length; i++) {
        var s = L[i]; if (!s.p) continue;
        var dx = x - s.x, dz = z - s.z; if (dx * dx + dz * dz > s.r * s.r) continue;
        var v = alturaEn(indexar(s.p), (s.c * dx - s.s * dz) / s.ex, (s.s * dx + s.c * dz) / s.ez, (y - s.y) / s.ey) * s.ey + s.y;
        if (v > h) h = v;
      }
      return h;
    };
    /** ¿algo sólido corta el segmento? devuelve el primer corte {t, nx, ny, nz} o null */
    A.tramo = function (ax, ay, az, bx, by, bz, soloPared) {
      golpe.t = 1; var toca = null, L = [], visto = new Set(), ts = [0, 1];
      // parámetros donde el tramo cruza una línea de casilla: entre dos de ellos está en una sola casilla
      function cruces(a, b) { if (a === b) return; var lo = Math.floor(Math.min(a, b) / CASILLA), hi = Math.floor(Math.max(a, b) / CASILLA); for (var k = lo + 1; k <= hi; k++) { var t = (k * CASILLA - a) / (b - a); if (t > 0 && t < 1) ts.push(t); } }
      cruces(ax, bx); cruces(az, bz); ts.sort(function (p, q) { return p - q; });
      for (var k2 = 0; k2 + 1 < ts.length; k2++) {
        var tm = (ts[k2] + ts[k2 + 1]) / 2, C = cerca(ax + (bx - ax) * tm, az + (bz - az) * tm);
        for (var c0 = 0; c0 < C.length; c0++) if (!visto.has(C[c0])) { visto.add(C[c0]); L.push(C[c0]); }
      }
      for (var i = 0; i < L.length; i++) {
        var s = L[i]; if (!s.p) continue;
        var dx = ax - s.x, dz = az - s.z, ex = bx - s.x, ez = bz - s.z, m = s.r + Math.hypot(bx - ax, bz - az); if (dx * dx + dz * dz > m * m) continue;
        if (cortar(indexar(s.p), (s.c * dx - s.s * dz) / s.ex, (ay - s.y) / s.ey, (s.s * dx + s.c * dz) / s.ez, (s.c * ex - s.s * ez) / s.ex, (by - s.y) / s.ey, (s.s * ex + s.c * ez) / s.ez, soloPared, golpe)) {
          var lx = golpe.nx / s.ex, ly = golpe.ny / s.ey, lz = golpe.nz / s.ez, l = Math.hypot(lx, ly, lz) || 1;
          toca = { t: golpe.t, nx: (s.c * lx + s.s * lz) / l, ny: ly / l, nz: (-s.s * lx + s.c * lz) / l };
        }
      }
      return toca;
    };

    /** pared en el camino: seis segmentos cortos (rodilla y pecho, centro y hombros); devuelve la normal en planta */
    function pared(p, dx, dz) {
      var l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, mejor = null;
      for (var a = 0; a < 2; a++) for (var b = -1; b <= 1; b++) {
        var y = p.y + (a ? 1.5 : ESCALON + 0.05), x = p.x - uz * b * 0.26, z = p.z + ux * b * 0.26, t = A.tramo(x, y, z, x + ux * (l + RADIO), y, z + uz * (l + RADIO), true);
        if (t && (!mejor || t.t < mejor.t)) mejor = t;
      }
      if (!mejor) return null;
      var n = Math.hypot(mejor.nx, mejor.nz) || 1, s = mejor.nx * ux + mejor.nz * uz > 0 ? -1 : 1;
      return { x: mejor.nx / n * s, z: mejor.nz / n * s };
    }
    /** ¿se puede estar en (x, z) viniendo de p? null si sí; si no, la normal de lo que lo impide */
    function cuesta(p, x, z, nada) {
      var h = o.suelo(x, z), d = Math.hypot(x - p.x, z - p.z);
      if (h - p.y <= (nada ? TREPA : 0.12 + PENDIENTE * d)) return null;
      var gx = o.suelo(x + 0.4, z) - o.suelo(x - 0.4, z), gz = o.suelo(x, z + 0.4) - o.suelo(x, z - 0.4), l = Math.hypot(gx, gz) || 1;
      return { x: -gx / l, z: -gz / l };
    }
    /** mueve p (con p.vy) dx, dz metros resbalando por las paredes, y lo deja caer o saltar */
    A.mover = function (p, dx, dz, salta, dt) {
      var agua = o.agua + (o.ola ? o.ola(p.x, p.z) : 0) - HUNDE, nada = p.y < agua + 0.3 && o.suelo(p.x, p.z) < agua, l = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(l / 0.3)), y0 = p.y;
      var sube = nada ? TREPA : ESCALON;
      for (var i = 0; i < n && l > 1e-6; i++) {
        var mx = dx / n, mz = dz / n;
        for (var v = 0; v < 3; v++) {
          var libre = Math.hypot(mx, mz) > 1e-5, N = libre ? pared(p, mx, mz) || cuesta(p, p.x + mx, p.z + mz, nada) : null;
          if (N && nada) { // desde el agua se trepa a un borde bajo
            var bo = A.piso(p.x + mx * 3, p.z + mz * 3, p.y + TREPA); if (bo > p.y + 0.3 && bo <= p.y + TREPA) N = null;
          }
          if (!libre) { mx = mz = 0; break; }
          if (!N) break;
          var c = mx * N.x + mz * N.z; if (v === 2 || c >= 0) { mx = mz = 0; break; }
          mx -= N.x * c * 1.02; mz -= N.z * c * 1.02;
        }
        p.x += mx; p.z += mz;
        var r = Math.hypot(p.x, p.z); if (r > o.limite) { p.x *= o.limite / r; p.z *= o.limite / r; }
        var L = cerca(p.x, p.z), q, ex, ez, d, R;
        for (q = 0; q < L.length; q++) if (!L[q].p && p.y < L[q].y + L[q].h && p.y + ALTO > L[q].y) apartar(p, L[q].x, L[q].z, L[q].r + RADIO);
        if (A.moviles) A.moviles.forEach(function (M) { if (Math.abs(M.y - p.y) < 1.8) apartar(p, M.x, M.z, (M.radio || 0.3) + RADIO); });
        if (A.enSuelo) { var hp = A.piso(p.x, p.z, p.y + sube); if (hp > p.y || p.y - hp < 0.45) p.y = Math.max(hp, nada ? agua : -1e9); }
      }
      function apartar(p, x, z, R) { ex = p.x - x; ez = p.z - z; d = Math.hypot(ex, ez); if (d < R && d > 1e-4) { p.x += ex / d * (R - d); p.z += ez / d * (R - d); } }
      // vertical
      var piso = Math.max(A.piso(p.x, p.z, Math.max(p.y, y0) + sube), agua), flota = piso === agua;
      if (salta && p.y - piso < 0.12) { p.vy = SALTO; A.enSuelo = false; }
      else if (p.y <= piso + 0.02) { p.y = flota ? p.y + (piso - p.y) * Math.min(1, dt * 6) : piso; p.vy = 0; A.enSuelo = true; }
      if (p.y > piso + 0.02 || p.vy > 0) {
        p.vy = Math.max(-45, p.vy - G * dt); var dy = p.vy * dt;
        if (dy > 0 && A.tramo(p.x, p.y + 1, p.z, p.x, p.y + ALTO + dy, p.z)) { p.vy = 0; dy = 0; } // techo
        p.y += dy; A.enSuelo = false;
        if (p.y <= piso && p.vy <= 0) { p.y = piso; p.vy = 0; A.enSuelo = true; }
      }
      A.nadando = flota && p.y < agua + 0.3;
      return p;
    };

    /** sitio donde bajar de la nave: el más cercano, a su altura, seco y sin nada en medio; null si no hay */
    A.sitio = function (x, y, z, r0, r1) {
      for (var r = r0; r < r1; r += 1.5) for (var i = 0; i < 16; i++) {
        var q = i * 0.3927, X = x + Math.cos(q) * r, Z = z + Math.sin(q) * r, h = A.piso(X, Z, y + 2.5);
        if (h < o.agua + 0.3 || Math.abs(h - y) > 3 || Math.abs(A.piso(X + 1, Z, h + 1) - h) > 0.8 || Math.abs(A.piso(X, Z + 1, h + 1) - h) > 0.8) continue;
        if (!A.tramo(x, y + 1.5, z, X, h + 1.5, Z) && !A.tramo(X - 0.5, h + 1, Z - 0.5, X + 0.5, h + 1, Z + 0.5) && !A.tramo(X - 0.5, h + 1, Z + 0.5, X + 0.5, h + 1, Z - 0.5)) return { x: X, y: h, z: Z };
      }
      return null;
    };

    /** un cuadro a pie: teclas -> movimiento, y la cámara detrás del personaje; devuelve el texto del marcador */
    A.paso = function (S, e, dt, cam) {
      dt = Math.min(dt, 0.1);
      var p = S.surfPos, sy = Math.sin(S.surfYaw), cy = Math.cos(S.surfYaw), vx = -sy * e.ad + cy * e.la, vz = -cy * e.ad - sy * e.la, l = Math.hypot(vx, vz), rueda = Math.abs(S.surfScrollVel) > 0.15 ? S.surfScrollVel : 0;
      var v = l ? (e.corre ? CORRE : ANDA) * (e.mult || 1) * (A.nadando ? 0.6 : 1) : 0;
      if (l) { vx *= v / l; vz *= v / l; } else if (rueda) { vx = -sy * rueda; vz = -cy * rueda; }
      S.surfScrollVel *= Math.pow(0.08, dt);
      var x0 = p.x, z0 = p.z, yCam = p.y; p.vy = S.surfVy || 0; A.mover(p, vx * dt, vz * dt, e.salta, dt); S.surfVy = p.vy;
      A.vel = Math.hypot(p.x - x0, p.z - z0) / Math.max(dt, 1e-3); A.activo = true; A.pos = p;
      if (Math.hypot(vx, vz) > 0.2) { var g = Math.atan2(vx, vz) - A.rumbo; A.rumbo += Math.atan2(Math.sin(g), Math.cos(g)) * Math.min(1, dt * 12); }
      // cámara: detrás y sobre el hombro; se acerca si hay pared, techo o suelo en medio
      A.yCam = A.yCam == null || Math.abs(A.yCam - p.y) > 6 ? p.y : A.yCam + (p.y - A.yCam) * Math.min(1, dt * 12);
      var cp = Math.cos(S.surfPitch), bx = sy * cp, by = -Math.sin(S.surfPitch), bz = cy * cp, hx = p.x + cy * 0.45, hy = A.yCam + 1.75, hz = p.z - sy * 0.45, D = 4.2;
      if (A.tramo(p.x, hy, p.z, hx, hy, hz)) { hx = p.x; hz = p.z; }
      var t = A.tramo(hx, hy, hz, hx + bx * D, hy + by * D, hz + bz * D); if (t) D = Math.max(0.3, D * t.t - 0.25);
      for (var q = 0.5; q <= D; q += 0.5) if (Math.max(o.suelo(hx + bx * q, hz + bz * q), o.agua) + 0.3 > hy + by * q) { D = Math.max(0.3, q - 0.5); break; }
      dist = D < dist ? D : dist + (D - dist) * Math.min(1, dt * 5);
      cam.position.set(hx + bx * dist, hy + by * dist, hz + bz * dist); A.dist = dist;
      return A.nadando ? "Nadando" : !A.enSuelo ? "En el aire" : A.vel > 0.3 ? Math.round(A.vel) + " m/s" : "A pie";
    };
    return A;
  }
  window.AndarMundo = { crear: crear, indexar: indexar, alturaEn: alturaEn };
})();
