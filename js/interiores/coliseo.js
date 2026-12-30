/* Interior del Coliseo a escala real, en el año 117.
 * La fachada es el mismo GLB de la ciudad (coliseo_roma_lod0), ampliado; el graderío macizo del modelo se
 * sustituye por gradas, túnel, hipogeo y palco. x: eje mayor; z: eje menor (palco en -z); y = 0: arena. */
(function () {
  "use strict";
  if (!window.Interiores) return;

  var ESC = 2.13, ESCY = 1.85;                       // GLB -> metros: arena de 83 x 60 m y fachada de 48 m
  var A = 41.5, B = 29.8, FONDO = 29.5;              // semiejes de la arena y fondo del graderío
  var PODIO = 4, HIP = -6.2, X_RAMPA = [-2, -14.5], X_ASC = -27;
  var elipse = function (r, t) { return [(A + r) * Math.cos(t), (B + r) * Math.sin(t)]; };

  /* Perfil del graderío: [distancia a la arena, altura] */
  var perfil = [[0, 0], [0, PODIO + 0.9], [0.45, PODIO + 0.9], [0.45, PODIO], [3, PODIO]];
  (function () {
    var r = 3, y = PODIO;
    function gradas(n, ancho, alto) { for (var i = 0; i < n; i++) { y += alto; perfil.push([r, y]); r += ancho; perfil.push([r, y]); } }
    function muro(alto, pasillo) { y += alto; perfil.push([r, y]); r += pasillo; perfil.push([r, y]); }
    gradas(8, 0.72, 0.42); muro(1.4, 1.3); gradas(16, 0.66, 0.44); muro(3.6, 1.3); gradas(5, 0.66, 0.46);
    muro(0.9, FONDO - r); perfil.push([FONDO, y + 7.5]);
  })();
  var ALTO_FIN = perfil[perfil.length - 2][1];
  var altura = function (r) { // perfil como función: la cota del último tramo horizontal que cubre r
    var y = PODIO;
    for (var i = 4; i < perfil.length - 1; i++) if (perfil[i][0] <= r + 1e-6) y = Math.max(y, perfil[i][1]);
    return y;
  };
  /** Escalera: envolvente del perfil con pendiente máxima 1, para salvar también los muros entre sectores. */
  var escalera = function (r) {
    var y = altura(r);
    for (var q = r; q < Math.min(FONDO - 0.6, r + 6); q += 0.1) y = Math.max(y, altura(q) - (q - r));
    return y;
  };

  function construir(k) {
    var T = k.THREE, v3 = k.v3, escena = k.escena, API = k.API, lamparas = [], llamas = [];
    var X = k.X, Y = k.Y, Z = k.Z, menosZ = v3(0, 0, -1);

    // Cielo, sol y luz ambiente tomada del propio cielo (los interiores reciben solo una fracción)
    var cielo = new T.Sky(); cielo.scale.setScalar(4500);
    var dir = new T.Vector3().setFromSphericalCoords(1, 40 * Math.PI / 180, 62 * Math.PI / 180), u = cielo.material.uniforms;
    u.turbidity.value = 3.2; u.rayleigh.value = 1.3; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82;
    if (u.cloudCoverage) { u.cloudCoverage.value = 0.38; u.cloudDensity.value = 0.42; }
    u.sunPosition.value.copy(dir).multiplyScalar(400000);
    var CIELO = 0.19; // el cielo está en unidades de Sky, muy por encima del blanco
    var solo = new T.Scene(); solo.add(cielo);
    var rebote = new T.Mesh(new T.CircleGeometry(900, 32), new T.MeshBasicMaterial({ color: new T.Color(3.4, 2.6, 1.7) })); // la arena y la piedra al sol devuelven luz cálida
    rebote.rotation.x = -Math.PI / 2; rebote.position.y = -60; solo.add(rebote);
    var env = API.pmrem.fromScene(solo, 0, 1, 10000);
    escena.add(cielo);
    escena.fog = new T.FogExp2(0xcdd8e4, 0.0009);
    var sol = new T.DirectionalLight(0xfff1d8, 3.1);
    sol.position.copy(dir).multiplyScalar(170); sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.12;
    Object.assign(sol.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 20, far: 340 });
    escena.add(sol);

    // El túnel y la rampa se abren recortando la malla: se descarta solo lo que cae dentro de la caja
    var caja = function (x0, x1, y0, y1, z0, z1) {
      return [new T.Plane(v3(1, 0, 0), -x1), new T.Plane(v3(-1, 0, 0), x0), new T.Plane(v3(0, 1, 0), -y1), new T.Plane(v3(0, -1, 0), y0), new T.Plane(v3(0, 0, 1), -z1), new T.Plane(v3(0, 0, -1), z0)];
    };
    var TUN = 1.8, CLAVE = 3.7;                      // túnel de la puerta: medio ancho y altura
    var sinTunel = { clippingPlanes: caja(A - 1, A + FONDO + 1, -1, CLAVE, -TUN, TUN), clipIntersection: true, clipShadows: true };
    var sinRampa = { clippingPlanes: caja(X_RAMPA[1], X_RAMPA[0], -1, 1, -1.5, 1.5), clipIntersection: true };
    var aire = function (n, op) { return k.piedra(n, Object.assign({ envMap: env.texture, envMapIntensity: 0.75 * CIELO }, op)); };
    var dentro = function (n, op) { return k.piedra(n, Object.assign({ envMap: env.texture, envMapIntensity: 0.2 * CIELO }, op)); };

    /* ---- Suelos ---- */
    var plano = function (geo, m, mpt) { // uv en metros a partir de x, z
      var p = geo.attributes.position, uv = geo.attributes.uv, c = new Float32Array(p.count * 3).fill(1);
      for (var i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / mpt, p.getY(i) / mpt);
      geo.setAttribute("color", new T.BufferAttribute(c, 3));
      var q = new T.Mesh(geo, m); q.rotation.x = -Math.PI / 2; q.receiveShadow = true; escena.add(q); return q;
    };
    var fArena = new T.Shape(); fArena.absellipse(0, 0, A + 0.1, B + 0.1, 0, Math.PI * 2);
    plano(new T.ShapeGeometry(fArena, 96), aire("arena", Object.assign({ color: 0xffe2b4, roughness: 0.95 }, sinRampa)), 3.2);
    var fCalle = new T.Shape(); fCalle.absellipse(0, 0, 420, 420, 0, Math.PI * 2);
    var h = new T.Path(); h.absellipse(0, 0, A + 1, B + 1, 0, Math.PI * 2); fCalle.holes.push(h);
    plano(new T.ShapeGeometry(fCalle, 96), aire("travertino", { color: 0xe9dcc6 }), 4).position.y = -0.03;

    /* ---- Graderío: el perfil recorre la elipse ---- */
    var gradas = new k.Acopio(3), N = 144, corte = perfil.concat([[FONDO, 0]]); // con la cara trasera
    for (var i = 0; i < N; i++) {
      var t0 = i / N * Math.PI * 2, t1 = (i + 1) / N * Math.PI * 2, arco = 0;
      for (var j = 0; j < corte.length - 1; j++) {
        var p = corte[j], q = corte[j + 1], a0 = elipse(p[0], t0), a1 = elipse(p[0], t1), b0 = elipse(q[0], t0), b1 = elipse(q[0], t1);
        var L = Math.hypot(q[0] - p[0], q[1] - p[1]), s0 = t0 * 62, s1 = t1 * 62;
        var sube = q[1] > p[1], ab = sube ? 0.62 : (j > 4 ? 0.7 : 1), ar = 1; // el pie de cada grada, en sombra
        gradas.cara([v3(a0[0], p[1], a0[1]), v3(b0[0], q[1], b0[1]), v3(b1[0], q[1], b1[1]), v3(a1[0], p[1], a1[1])],
          [[s0, arco], [s0, arco + L], [s1, arco + L], [s1, arco]], sube ? [ab, ar, ar, ab] : [ar, ab, ab, ar]);
        arco += L;
      }
    }
    var mGradas = gradas.malla(aire("travertino", Object.assign({ color: 0xfff2dd, roughness: 0.7, side: T.DoubleSide }, sinTunel)));
    mGradas.castShadow = mGradas.receiveShadow = true; escena.add(mGradas);

    // Escaleras entre cuñas: una losa por peldaño
    var losa = new T.BoxGeometry(1, 1, 1), peld = [], M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), P = new T.Vector3();
    var lisa = { color: 0xd8c7a6, roughness: 0.75, envMap: env.texture, envMapIntensity: 0.75 * CIELO }, piedraLisa = new T.MeshStandardMaterial(lisa);
    var cunas = 24;
    for (var c = 0; c < cunas; c++) {
      var t = Math.PI / 2 * 3 + c / cunas * Math.PI * 2, giro = Math.atan2(Math.cos(t) / A, Math.sin(t) / B);
      for (var r = 3; r < FONDO - 4.2; r += 0.33) {
        var e = elipse(r + 0.165, t), y = escalera(r + 0.05);
        if (y > altura(r + 0.16) + 0.02 || r % 0.66 < 0.34) peld.push([e[0], y, e[1], giro]);
      }
    }
    var mPeld = new T.InstancedMesh(losa, new T.MeshStandardMaterial(Object.assign({}, lisa, sinTunel)), peld.length);
    peld.forEach(function (d, n) {
      Q.setFromAxisAngle(Y, d[3]); M.compose(P.set(d[0], d[1] - 0.5 + 0.02, d[2]), Q, S.set(1.15, 1, 0.36)); mPeld.setMatrixAt(n, M);
    });
    mPeld.receiveShadow = true; escena.add(mPeld);

    // Vomitorios: bocas oscuras en los dos muros entre sectores
    var boca = new T.Shape(); boca.moveTo(-0.7, 0); boca.lineTo(0.7, 0); boca.lineTo(0.7, 1.25); boca.absarc(0, 1.25, 0.7, 0, Math.PI, false); boca.lineTo(-0.7, 0);
    var muros = []; for (j = 5; j < perfil.length - 2; j++) if (perfil[j + 1][1] - perfil[j][1] > 1.2) muros.push(perfil[j]);
    var mBoca = new T.InstancedMesh(new T.ShapeGeometry(boca, 8), new T.MeshBasicMaterial({ color: 0x0b0806 }), muros.length * cunas), nb = 0;
    muros.forEach(function (w, f) {
      for (var c = 0; c < cunas; c++) {
        var t = (c + 0.5) / cunas * Math.PI * 2, e = elipse(w[0] - 0.03, t);
        Q.setFromAxisAngle(Y, Math.atan2(-Math.cos(t) / A, -Math.sin(t) / B));
        M.compose(P.set(e[0], w[1] + 0.02, e[1]), Q, S.set(1, f ? 1.35 : 0.68, 1)); mBoca.setMatrixAt(nb++, M);
      }
    });
    escena.add(mBoca);

    /* ---- Público: toga blanca abajo, ropa parda arriba ---- */
    var perfilP = [[0.26, 0], [0.21, 0.6], [0.07, 0.72], [0.11, 0.84], [0, 0.99]].map(function (q) { return new T.Vector2(q[0], q[1]); });
    var gente = [], piel = new T.Color(0xb98563), tela = new T.Color(), geoP = new T.LatheGeometry(perfilP, 5);
    var cp = new Float32Array(geoP.attributes.position.count * 3);
    for (i = 0; i < geoP.attributes.position.count; i++) { var cab = geoP.attributes.position.getY(i) > 0.7; cp[i * 3] = cab ? 0.9 : 1; cp[i * 3 + 1] = cab ? 0.68 : 1; cp[i * 3 + 2] = cab ? 0.52 : 1; }
    geoP.setAttribute("color", new T.BufferAttribute(cp, 3));
    for (j = 4; j < perfil.length - 3; j++) {
      var g0 = perfil[j], g1 = perfil[j + 1], an = g1[0] - g0[0];
      if (g1[1] !== g0[1] || an < 0.6 || an > 0.8) continue;
      var n = 190 + Math.round(g0[0] * 3);
      for (i = 0; i < n; i++) {
        t = (i + k.azar() * 0.5) / n * Math.PI * 2;
        var enEsc = Math.abs(((t - Math.PI * 1.5) / (Math.PI * 2) * cunas) % 1), borde = Math.min(enEsc, 1 - enEsc);
        if (borde < 0.075 || k.azar() < 0.2) continue;
        gente.push([g0[0] + an * 0.6, t, g0[1], g0[0]]);
      }
    }
    var mGente = new T.InstancedMesh(geoP, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMap: env.texture, envMapIntensity: 0.7 * CIELO }), gente.length);
    var ropa = [0x8a5a3a, 0x6f5b45, 0xa8743f, 0x7d3b2c, 0x5c6350, 0x9c8b6a, 0xc9b28a];
    gente.forEach(function (d, n) {
      var e = elipse(d[0], d[1]), s = 0.92 + k.azar() * 0.18;
      Q.setFromAxisAngle(Y, k.azar() * 6); M.compose(P.set(e[0], d[2], e[1]), Q, S.set(s, s, s)); mGente.setMatrixAt(n, M);
      if (k.azar() < 1.05 - d[3] / 24) tela.setHex(0xf0e8d8); else tela.setHex(ropa[Math.floor(k.azar() * ropa.length)]);
      mGente.setColorAt(n, tela);
    });
    mGente.receiveShadow = true; escena.add(mGente);

    /* ---- Pórtico alto ---- */
    var col = new T.LatheGeometry([[0.42, 0], [0.42, 0.25], [0.32, 0.4], [0.27, 5.3], [0.34, 5.5], [0.46, 5.95], [0.46, 6.1]].map(function (q) { return new T.Vector2(q[0], q[1]); }), 12);
    var nc = 72, mCol = new T.InstancedMesh(col, piedraLisa, nc), dintel = new k.Acopio(3);
    for (i = 0; i < nc; i++) { var ec = elipse(FONDO - 3.4, (i + 0.5) / nc * Math.PI * 2); mCol.setMatrixAt(i, M.makeTranslation(ec[0], ALTO_FIN, ec[1])); }
    mCol.castShadow = true; escena.add(mCol);
    for (i = 0; i < N; i++) {
      t0 = i / N * Math.PI * 2; t1 = (i + 1) / N * Math.PI * 2;
      var ri = FONDO - 3.9, re = FONDO, ya = ALTO_FIN + 6.1, yb = ya + 0.9, yc = ya + 2;
      [[ri, ya, ri, yb], [re, ya, ri, ya], [ri, yb, re, yc]].forEach(function (w, f) {
        var a = elipse(w[0], t0), b = elipse(w[2], t0), c2 = elipse(w[2], t1), d2 = elipse(w[0], t1), u0 = t0 * 60, u1 = t1 * 60;
        dintel.cara([v3(a[0], w[1], a[1]), v3(b[0], w[3], b[1]), v3(c2[0], w[3], c2[1]), v3(d2[0], w[1], d2[1])], [[u0, 0], [u0, 1.4], [u1, 1.4], [u1, 0]], f === 1 ? 0.6 : 1);
      });
    }
    var mDin = dintel.malla(aire("travertino", { color: 0xf3e2c6, side: T.DoubleSide })); mDin.castShadow = true; escena.add(mDin);

    /* ---- Velarium: paños de lona tensados hacia un anillo central ---- */
    var lona = new T.BufferGeometry(), vp = [], vc = [], NV = 72, claro = new T.Color(0xe9cfa0), rojo = new T.Color(0xa8392c);
    for (i = 0; i < NV; i++) {
      t0 = (i + 0.03) / NV * Math.PI * 2; t1 = (i + 0.97) / NV * Math.PI * 2;
      var tono = i % 2 ? claro : rojo;
      for (j = 0; j < 6; j++) {
        var z = [j / 6, (j + 1) / 6].map(function (w) { return { r: FONDO + 3 - w * 30, y: 47.5 - 5.5 * w - 2.4 * Math.sin(w * Math.PI) }; });
        var q0 = elipse(z[0].r, t0), q1 = elipse(z[0].r, t1), q2 = elipse(z[1].r, t1), q3 = elipse(z[1].r, t0);
        vp.push(q0[0], z[0].y, q0[1], q1[0], z[0].y, q1[1], q2[0], z[1].y, q2[1], q0[0], z[0].y, q0[1], q2[0], z[1].y, q2[1], q3[0], z[1].y, q3[1]);
        for (var w6 = 0; w6 < 6; w6++) vc.push(tono.r, tono.g, tono.b);
      }
    }
    lona.setAttribute("position", new T.Float32BufferAttribute(vp, 3)); lona.setAttribute("color", new T.Float32BufferAttribute(vc, 3)); lona.computeVertexNormals();
    // La lona deja pasar parte del sol: se ve encendida desde abajo
    var mLona = new T.Mesh(lona, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.9, envMap: env.texture, envMapIntensity: 0.9 * CIELO }));
    mLona.material.onBeforeCompile = function (s) { s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.3;"); };
    mLona.castShadow = true; escena.add(mLona);

    /* ---- Fachada: el GLB de la ciudad ---- */
    var montada = false, espera = new Promise(function (listo) {
      new T.GLTFLoader(k.carga).load("assets/blender/rome/coliseo_roma_lod0.glb", function (g) {
        var trav = aire("travertino", { color: 0xfff0da, side: T.DoubleSide }), marmol = aire("travertino", { color: 0xffffff, roughness: 0.5 });
        var oro = new T.MeshStandardMaterial({ color: 0xc8963c, metalness: 0.85, roughness: 0.35, envMap: env.texture, envMapIntensity: CIELO }), bronce = oro.clone(); bronce.color.setHex(0x7a5a34);
        var tabla = { Mat_Travertine: trav, Mat_Carrara_Marble: marmol, Mat_Roman_Gold: oro, Mat_Roman_Bronze: bronce }, porMat = {};
        g.scene.updateMatrixWorld(true);
        g.scene.traverse(function (o) {
          if (!o.isMesh || /Cavea|Arena|Base/.test(o.name)) return;
          var geo = o.geometry.clone().applyMatrix4(o.matrixWorld).scale(ESC, ESCY, ESC);
          geo = geo.index ? geo.toNonIndexed() : geo;
          geo.computeVertexNormals();
          var p = geo.attributes.position, nn = geo.attributes.normal, uv = new Float32Array(p.count * 2), cc = new Float32Array(p.count * 3).fill(1);
          for (var i = 0; i < p.count; i += 3) { // uv en metros: arco x altura en los muros, x-z en los suelos
            var tapa = Math.abs(nn.getY(i)) > 0.7, a0 = Math.atan2(p.getZ(i) / 67, p.getX(i) / 81);
            for (var v = i; v < i + 3; v++) {
              var a = Math.atan2(p.getZ(v) / 67, p.getX(v) / 81); a = a0 + Math.atan2(Math.sin(a - a0), Math.cos(a - a0));
              var radial = Math.hypot(p.getX(v), p.getZ(v));
              uv[v * 2] = tapa ? p.getX(v) / 3 : (a * 74 + radial) / 3; uv[v * 2 + 1] = (tapa ? p.getZ(v) : p.getY(v)) / 3;
            }
          }
          var limpio = new T.BufferGeometry();
          limpio.setAttribute("position", p); limpio.setAttribute("normal", nn);
          limpio.setAttribute("uv", new T.BufferAttribute(uv, 2)); limpio.setAttribute("color", new T.BufferAttribute(cc, 3));
          (porMat[o.material.name] = porMat[o.material.name] || []).push(limpio);
        });
        Object.keys(porMat).forEach(function (n) {
          var m = new T.Mesh(T.BufferGeometryUtils.mergeGeometries(porMat[n]), tabla[n] || trav);
          m.castShadow = m.receiveShadow = true; escena.add(m);
        });
        montada = true; listo();
      }, undefined, function (e) { console.warn("[coliseo] fachada", e); listo(); });
    });

    /* ---- Arcos entre los pilares de la fachada (el modelo trae los vanos rectos) ---- */
    var arcos = [], PA = 36.6 * ESC, PB = 30.2 * ESC;
    [[0.9, 5.8], [7.1, 12], [13.2, 18.2]].forEach(function (piso) {
      var yb = piso[0] * ESCY - 0.1, H = (piso[1] - piso[0]) * ESCY + 0.3;
      for (var i = 0; i < 36; i++) {
        var a = (i + 0.5) / 36 * Math.PI * 2, m = Math.PI / 36, p0 = [PA * Math.cos(a - m), PB * Math.sin(a - m)], p1 = [PA * Math.cos(a + m), PB * Math.sin(a + m)];
        var w = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / 2, ra = w - 2.1, s = new T.Shape();
        s.moveTo(-w, 0); s.lineTo(-w, H); s.lineTo(w, H); s.lineTo(w, 0); s.lineTo(ra, 0); s.lineTo(ra, H - ra - 0.9); s.absarc(0, H - ra - 0.9, ra, 0, Math.PI, false); s.lineTo(-ra, 0);
        var g = new T.ExtrudeGeometry(s, { depth: 2.4, bevelEnabled: false, curveSegments: 9 }), q = g.attributes.uv;
        for (var v = 0; v < q.count; v++) q.setXY(v, (q.getX(v) + i * 2.3) / 3, q.getY(v) / 3);
        g.translate(0, 0, -1.4).rotateY(Math.atan2(-(p1[1] - p0[1]), p1[0] - p0[0]) + Math.PI).translate((p0[0] + p1[0]) / 2, yb, (p0[1] + p1[1]) / 2);
        g.setAttribute("color", new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
        arcos.push(g);
      }
    });
    var mArcos = new T.Mesh(T.BufferGeometryUtils.mergeGeometries(arcos), aire("travertino", { color: 0xfff0da }));
    mArcos.castShadow = mArcos.receiveShadow = true; escena.add(mArcos);

    /* ---- Galería anular abovedada, tras los arcos de fachada ---- */
    var lad = new k.Acopio(2.2), tra = new k.Acopio(3), GA = 74.5, GB = 61, RG = 3.1, ARR = 6.6; // eje de la galería, radio de la bóveda y arranque
    var anillo = function (d, y, t) { return v3((GA + d) * Math.cos(t), y, (GB + d) * Math.sin(t)); };
    for (i = 0; i < N; i++) {
      t0 = i / N * Math.PI * 2; t1 = (i + 1) / N * Math.PI * 2;
      for (j = 0; j < 10; j++) {
        var f0 = j / 10 * Math.PI, f1 = (j + 1) / 10 * Math.PI, u2 = t0 * 68, u3 = t1 * 68;
        lad.cara([anillo(Math.cos(f0) * RG, ARR + Math.sin(f0) * RG, t0), anillo(Math.cos(f1) * RG, ARR + Math.sin(f1) * RG, t0), anillo(Math.cos(f1) * RG, ARR + Math.sin(f1) * RG, t1), anillo(Math.cos(f0) * RG, ARR + Math.sin(f0) * RG, t1)],
          [[u2, f0 * RG], [u2, f1 * RG], [u3, f1 * RG], [u3, f0 * RG]], 1);
      }
      // muro interior de la galería (cara trasera del graderío), con una pilastra cada tramo
      tra.cara([anillo(-RG, 0, t0), anillo(-RG, ARR, t0), anillo(-RG, ARR, t1), anillo(-RG, 0, t1)], [[t0 * 65, 0], [t0 * 65, ARR], [t1 * 65, ARR], [t1 * 65, 0]], [0.6, 1, 1, 0.6]);
    }
    var mLad = lad.malla(dentro("ladrillo", Object.assign({ side: T.DoubleSide, envMapIntensity: 0.6 * CIELO }))), mTra = tra.malla(dentro("travertino", Object.assign({ side: T.DoubleSide, envMapIntensity: 0.65 * CIELO }, sinTunel)));
    mLad.castShadow = mLad.receiveShadow = mTra.receiveShadow = true; escena.add(mLad, mTra);

    /* ---- Túnel de la puerta: muros de travertino y bóveda de ladrillo ---- */
    var tT = new k.Acopio(3), tL = new k.Acopio(2.2), x0 = A - 0.35, x1 = GA - RG + 0.2, arr = CLAVE - TUN, largo = x1 - x0;
    tT.muro(v3(x0, 0, -TUN), X, Y, largo, arr, { alto: 0.6, largo: 1.3, ao: 0.5 });
    tT.muro(v3(x1, 0, TUN), v3(-1, 0, 0), Y, largo, arr, { alto: 0.6, largo: 1.3, ao: 0.5 });
    tT.muro(v3(x0, 0.004, -TUN), Z, X, TUN * 2, largo, { alto: 1.2, largo: 1.2, ao: 0, luz: 0.8 });
    for (j = 0; j < 14; j++) {
      f0 = j / 14 * Math.PI; f1 = (j + 1) / 14 * Math.PI;
      var y0 = arr + Math.sin(f0) * TUN, y1 = arr + Math.sin(f1) * TUN, z0 = Math.cos(f0) * TUN, z1 = Math.cos(f1) * TUN;
      tL.cara([v3(x0, y0, z0), v3(x1, y0, z0), v3(x1, y1, z1), v3(x0, y1, z1)], [[0, f0 * TUN], [largo, f0 * TUN], [largo, f1 * TUN], [0, f1 * TUN]], 1);
    }
    escena.add(tT.malla(dentro("travertino", { side: T.DoubleSide })), tL.malla(dentro("ladrillo", { side: T.DoubleSide })));
    // Portadas: tapan el recorte recto de la grada alrededor del arco
    var portada = new T.Shape(); portada.moveTo(-3.2, 0); portada.lineTo(-3.2, PODIO + 0.95); portada.lineTo(3.2, PODIO + 0.95); portada.lineTo(3.2, 0); portada.lineTo(TUN, 0); portada.lineTo(TUN, arr); portada.absarc(0, arr, TUN, 0, Math.PI, false); portada.lineTo(-TUN, 0);
    var gPor = new T.ExtrudeGeometry(portada, { depth: 0.55, bevelEnabled: false, curveSegments: 18 }), uvP = gPor.attributes.uv;
    for (i = 0; i < uvP.count; i++) uvP.setXY(i, uvP.getX(i) / 3, uvP.getY(i) / 3);
    gPor.setAttribute("color", new T.BufferAttribute(new Float32Array(gPor.attributes.position.count * 3).fill(1), 3));
    [[A - 0.75, 1], [GA - RG - 0.2, 1]].forEach(function (d) {
      var m = new T.Mesh(gPor, aire("travertino", { color: 0xfff6e8, envMapIntensity: (d[0] > A ? 0.4 : 0.75) * CIELO })); m.rotation.y = Math.PI / 2; m.position.x = d[0]; m.castShadow = m.receiveShadow = true; escena.add(m);
    });

    /* ---- Hipogeo: pasillo central, muros con arcos, jaulas y ascensor ---- */
    var hL = new k.Acopio(2.2), hT = new k.Acopio(3), mad = new k.Acopio(1.6), hx0 = -34, hx1 = 2;
    [[-1.5, 1], [1.5, -1]].forEach(function (w) { // muros del pasillo, con un vano cada 4 m
      var huecos = [];
      for (var x = hx0 + 2; x < hx1 - 2; x += 4) huecos.push(w[1] > 0 ? [x - hx0, x - hx0 + 1.7, 0, 2.5] : [hx1 - x - 1.7, hx1 - x, 0, 2.5]);
      hL.muro(w[1] > 0 ? v3(hx0, HIP, w[0]) : v3(hx1, HIP, w[0]), v3(w[1], 0, 0), Y, hx1 - hx0, -HIP - 0.25, { alto: 6, largo: 40, ao: 1.4, bisel: 0.004, huecos: huecos });
      for (x = hx0 + 2; x < hx1 - 2; x += 4) { // cada vano da a una celda de 2,6 m
        var za = w[0], zb = w[0] - w[1] * 2.6, zMin = Math.min(za, zb), zMax = Math.max(za, zb), hu = {};
        hu[w[1] > 0 ? "n" : "s"] = [[x, x + 1.7, HIP, HIP + 2.5]];
        hL.sala(x - 0.5, x + 2.2, HIP, HIP + 3, zMin, zMax, { alto: 3, largo: 9, ao: 0.8, bisel: 0.004, huecos: hu, techo: true });
        for (var b = 0; b < 8; b++) mad.caja(x + 0.1 + b * 0.21, x + 0.15 + b * 0.21, HIP, HIP + 2.5, za - w[1] * 0.12 - 0.025, za - w[1] * 0.12 + 0.025, 0.7); // reja
        mad.caja(x - 0.12, x + 1.82, HIP + 2.5, HIP + 2.72, za - 0.09, za + 0.09, 0.8);
      }
    });
    hL.muro(v3(hx0, HIP, 1.5), menosZ, Y, 3, -HIP, { alto: 6, largo: 9, ao: 1, bisel: 0.004 });
    hL.muro(v3(hx1, HIP, -1.5), Z, Y, 3, -HIP, { alto: 6, largo: 9, ao: 1, bisel: 0.004 });
    hT.muro(v3(hx0, HIP, -1.5), Z, X, 3, hx1 - hx0, { alto: 1.2, largo: 1.0, ao: 0, luz: 0.7 });
    // Tarima de la arena vista desde abajo, con los huecos de la rampa y del ascensor
    var vig = function (a, b) { for (var x = a; x < b - 0.05; x += 0.34) mad.caja(x, Math.min(b, x + 0.32), -0.3, -0.12, -1.6, 1.6, 0.75); };
    vig(hx0, X_ASC - 1.25); vig(X_ASC + 1.25, X_RAMPA[1]); vig(X_RAMPA[0], hx1);
    for (var x = hx0 + 0.8; x < hx1; x += 3.2) if ((x < X_RAMPA[1] || x > X_RAMPA[0]) && Math.abs(x - X_ASC) > 1.6) mad.caja(x, x + 0.26, -0.62, -0.3, -1.5, 1.5, 0.65);
    var na = 26, lx = X_RAMPA[0] - X_RAMPA[1]; // rampa de tablones
    for (i = 0; i < na; i++) { var rx = X_RAMPA[0] - (i + 1) * lx / na, ry = HIP * (i + 0.5) / na; mad.caja(rx, rx + lx / na + 0.03, ry - 0.12, ry, -1.45, 1.45, 0.75 + 0.25 * (i % 2)); }
    [-1.62, 1.5].forEach(function (z) { mad.caja(X_RAMPA[1] - 0.12, X_RAMPA[0] + 0.12, -0.3, 0.05, z, z + 0.12, 0.9); });
    // Ascensor: guías, cabrestante y plataforma que sube con el visitante
    [[-1.2, -1.2], [1.1, -1.2], [-1.2, 1.1], [1.1, 1.1]].forEach(function (e) { mad.caja(X_ASC + e[0], X_ASC + e[0] + 0.12, HIP, -0.3, e[1], e[1] + 0.12, 0.7); });
    var plat = new k.Acopio(1.6); for (i = 0; i < 7; i++) plat.caja(-1.05 + i * 0.3, -0.77 + i * 0.3, -0.14, -0.01, -1.05, 1.05, 0.9);
    var mPlat = plat.malla(dentro("madera", { envMapIntensity: 0.5 * CIELO })); mPlat.position.set(X_ASC, HIP + 0.02, 0); escena.add(mPlat);
    var trampa = new k.Acopio(1.6); trampa.caja(-1.25, 0, -0.06, 0.03, -1.25, 1.25, 0.9); trampa.caja(0, 1.25, -0.06, 0.03, -1.25, 1.25, 0.9);
    var cuerda = new T.MeshStandardMaterial({ color: 0x9a7b4c, roughness: 1 });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (e) { var m = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, 6, 6), cuerda); m.position.set(X_ASC + e[0], HIP + 3, e[1]); escena.add(m); });
    escena.add(hL.malla(dentro("ladrillo", { envMapIntensity: 0.1 * CIELO })), hT.malla(dentro("travertino", { envMapIntensity: 0.1 * CIELO })));
    var mMad = mad.malla(dentro("madera", { envMapIntensity: 0.3 * CIELO })); mMad.receiveShadow = true; escena.add(mMad);
    // La arena tapa el hipogeo por arriba, salvo rampa y ascensor
    var tapa = new T.Mesh(new T.PlaneGeometry(2.3, 2.3), new T.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.9, envMap: env.texture, envMapIntensity: 0.6 * CIELO }));
    tapa.rotation.x = -Math.PI / 2; tapa.position.set(X_ASC, 0.012, 0); tapa.receiveShadow = true; escena.add(tapa);

    /* ---- Palco imperial en el eje menor ---- */
    var pal = new k.Acopio(3), zP = -B, purpura = new T.MeshStandardMaterial({ color: 0x6d1230, roughness: 0.75, side: T.DoubleSide, envMap: env.texture, envMapIntensity: 0.8 * CIELO });
    var dorado = new T.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.9, roughness: 0.3, envMap: env.texture, envMapIntensity: CIELO });
    pal.caja(-6, 6, 0, PODIO + 0.05, zP - 8.2, zP + 3.1, 1);
    pal.caja(-6, 6, PODIO + 0.05, PODIO + 0.95, zP + 2.85, zP + 3.1, 1); // antepecho
    pal.caja(-6, -5.75, PODIO, PODIO + 0.95, zP - 3, zP + 3.1, 1);
    pal.caja(-2.4, 2.4, PODIO, PODIO + 0.3, zP - 4.4, zP - 1.6, 1); pal.caja(-1.6, 1.6, PODIO, PODIO + 0.55, zP - 4.4, zP - 2.2, 1);
    pal.caja(-6, 6, PODIO, 12, zP - 8.4, zP - 5.6, 0.9);
    for (i = 0; i < 14; i++) pal.caja(6 + i * 0.42, 6.44 + i * 0.42, 0, PODIO - i * PODIO / 14, zP + 1.7, zP + 3.1, 0.92); // escalera desde la arena
    var mPal = pal.malla(aire("travertino", { color: 0xffffff, roughness: 0.42 })); mPal.castShadow = mPal.receiveShadow = true; escena.add(mPal);
    [[-5.4, 2.2], [5.4, 0.9], [-5.4, -5], [5.4, -5]].forEach(function (e) { var m = new T.Mesh(col, piedraLisa); m.scale.set(0.8, 0.85, 0.8); m.position.set(e[0], PODIO + 0.05, zP + e[1]); m.castShadow = true; escena.add(m); });
    var toldo = new T.PlaneGeometry(11.6, 8, 12, 8), tp = toldo.attributes.position;
    for (i = 0; i < tp.count; i++) tp.setZ(i, -0.55 * Math.cos(tp.getX(i) / 5.8 * Math.PI / 2) * Math.cos(tp.getY(i) / 4 * Math.PI / 2));
    toldo.computeVertexNormals();
    var mT = new T.Mesh(toldo, purpura); mT.rotation.x = -Math.PI / 2; mT.position.set(0, PODIO + 5.25, zP - 1.4); mT.castShadow = true; escena.add(mT);
    [-1, 1].forEach(function (s) { var c = new T.Mesh(new T.PlaneGeometry(1.5, 4.6, 10, 1), purpura), q = c.geometry.attributes.position; for (var i = 0; i < q.count; i++) q.setZ(i, 0.09 * Math.sin(q.getX(i) * 14)); c.geometry.computeVertexNormals(); c.position.set(s * 4.4, PODIO + 2.6, zP - 5.4); escena.add(c); });
    var trono = new k.Acopio(1.6), yT = PODIO + 0.55; trono.caja(-0.45, 0.45, yT, yT + 0.45, zP - 3.9, zP - 3.1, 1); trono.caja(-0.45, 0.45, yT, yT + 1.6, zP - 4.05, zP - 3.9, 1); trono.caja(-0.52, -0.4, yT, yT + 0.72, zP - 3.9, zP - 3.1, 1); trono.caja(0.4, 0.52, yT, yT + 0.72, zP - 3.9, zP - 3.1, 1);
    var mTr = trono.malla(dorado); mTr.castShadow = true; escena.add(mTr);
    var coj = new T.Mesh(new T.BoxGeometry(0.76, 0.12, 0.7), purpura); coj.position.set(0, yT + 0.5, zP - 3.48); escena.add(coj);

    /* ---- Lámparas ---- */
    function antorcha(x, y, z, i) {
      var m = new T.Mesh(new T.CylinderGeometry(0.07, 0.03, 0.5, 8), dorado); m.position.set(x, y, z); escena.add(m);
      var f = k.llama(x, y + 0.24, z, 0.5); escena.add(f); llamas.push(f); lamparas.push({ p: [x, y + 0.45, z], i: i || 9, r: 15 });
    }
    for (i = 0; i < 4; i++) { antorcha(A + 5 + i * 7, 1.75, i % 2 ? 1.62 : -1.62, 7); }
    for (i = 0; i < 6; i++) { if (Math.abs(hx0 + 4.8 + i * 4 - X_ASC) > 1.4) antorcha(hx0 + 4.8 + i * 4, HIP + 2.1, i % 2 ? 1.34 : -1.34, 9); }
    // Claridad que baja por la rampa
    lamparas.push({ p: [-9, -1.4, 0], i: 10, r: 13, c: 0xfff0dc });

    return {
      lamparas: lamparas, llamas: llamas, espera: espera, exposicion: 0.92,
      cerrar: function () { env.dispose(); },
      tick: function (dt, t, cam, m) {
        if (u.time) u.time.value = t * 25;
        if (sol.shadow.autoUpdate && montada) { sol.shadow.autoUpdate = false; sol.shadow.needsUpdate = true; } // nada se mueve: una sola sombra
        // el ascensor sube con el visitante y se queda abajo cuando no está
        var enAsc = Math.abs(m.x - X_ASC) < 1.3 && Math.abs(m.z) < 1.3;
        if (enAsc) mPlat.position.y = m.y + 0.02;
        tapa.visible = !enAsc;
      }
    };
  }

  /* Del palco al pórtico: pasillo del podio y escalera de la cuña siguiente (a 15 grados del eje) */
  var CUNA = Math.PI * 1.5 + Math.PI / 12, subida = [];
  var enElipse = function (r, t, y) { var e = elipse(r, t); return { p: [e[0], y, e[1]] }; };
  subida.push(enElipse(1.8, Math.PI * 1.5 + 0.17, PODIO), enElipse(1.8, CUNA, PODIO));
  for (var r = 2.7; r < FONDO - 4.6; r += 1.1) subida.push(enElipse(r, CUNA, escalera(r + 0.3)));

  window.Interiores.registrar({
    id: "coliseo", civ: "rome", nombre: "Coliseo", monumentos: ["El Coliseo Intacto", "Arena Interior del Coliseo"], paso: 3.4, construir: construir,
    puntos: [
      { p: [128, 0, 34], mira: [72, 17, 6], nombre: "La fachada", texto: "Tres pisos de arcos y un ático de travertino, casi 49 metros. El público entraba por arcos numerados con una ficha que decía puerta, sector y grada. Los del eje mayor eran para los combatientes." },
      { p: [92, 0, 1] }, { p: [79, 0, 0] },
      { p: [74.5, 0, 0], mira: [70, 4.6, 24], nombre: "La galería de entrada", texto: "Un anillo abovedado rodea todo el edificio y reparte a la gente hacia las escaleras. Con unas 80 puertas, el edificio podía llenarse y vaciarse en poco tiempo." },
      { p: [70, 0, 0] },
      { p: [50, 0, 0], mira: [30, 2.0, 0], nombre: "El túnel de los gladiadores", texto: "Por el eje mayor se salía directamente a la arena. Un pasadizo bajo tierra unía además el anfiteatro con el Ludus Magnus, la escuela de gladiadores de al lado." },
      { p: [38, 0, 0] },
      { p: [12, 0, 3], mira: [-30, 13, -22], nombre: "En la arena", texto: "Una tarima de madera de más de 80 metros de largo, cubierta de arena para empapar la sangre. De ahí viene la palabra: «harena» es arena en latín. Alrededor cabían unas 50.000 personas, cada una sentada según su clase." },
      { p: [2, 0, 1] }, { p: [X_RAMPA[0] + 0.4, 0, 0] }, { p: [X_RAMPA[1], HIP, 0] },
      { p: [-18, HIP, 0], mira: [-30, HIP + 1.7, -0.4], nombre: "El hipogeo", texto: "Dos plantas de pasillos bajo la arena, añadidas por Domiciano. Aquí esperaban fieras, decorados y gladiadores, a la luz de las lámparas, hasta que los subían de golpe ante el público." },
      { p: [X_ASC, HIP, 0], mira: [X_ASC - 6, HIP + 2.6, 0], nombre: "El ascensor de fieras", texto: "Plataformas movidas por esclavos con cabrestantes y contrapesos. Al llegar arriba se abría una trampilla y el animal aparecía en mitad de la arena. Sube tú ahora." },
      { p: [X_ASC, 0, 0] }, { p: [X_ASC + 3, 0, -1] }, { p: [9, 0, -21] }, { p: [12.6, 0, -B + 2.4] }, { p: [6, PODIO + 0.05, -B + 2.4] },
      { p: [3.0, PODIO + 0.05, -B + 1.4], mira: [-22, 5.6, 14], nombre: "El palco imperial", texto: "En el eje menor, con la mejor vista. Desde aquí presidía el emperador. La escalera desde la arena es una licencia del recorrido: él llegaba por un pasadizo propio." }
    ].concat(subida, [
      { p: enElipse(FONDO - 3.9, CUNA, ALTO_FIN).p, mira: [6, 12, 10], nombre: "Lo más alto del graderío", texto: "Bajo el pórtico superior se sentaban las mujeres y los más pobres. Encima, el velarium: lonas tensadas desde mástiles por marineros de la flota para dar sombra a las gradas." }
    ])
  });
  window.Interiores.coliseo = { perfil: perfil, altura: altura, escalera: escalera };
})();
