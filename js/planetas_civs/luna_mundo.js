/* Luna: superficie procedural (cráteres, mares suaves, regolito y rocas), globo lejano y cielo con la Tierra.
   Unidades en metros. El origen es el punto de aterrizaje; el centro de la Luna está en (0, -RADIO, 0).
   window.Luna.altura(x, z) da la altura local; sueloEn(x, z) suma la curvatura del parche. */
(function () {
  "use strict";
  var RADIO = 1737400, LADO = 1800, SEG = 520, LUZ_DIR = [-0.484, 0.222, 0.847], TIERRA_DIR = [0.5, 0.45, -0.7];
  var semilla = 12345;
  function azar() { semilla = (semilla * 16807) % 2147483647; return (semilla - 1) / 2147483646; }
  function normal(v) { var l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }

  // cráteres deterministas: pocos grandes y muchos pequeños
  var CRATERES = [];
  for (var i = 0; i < 900; i++) {
    var r = 2.5 + Math.pow(azar(), 2.4) * 70;
    CRATERES.push({ x: (azar() - 0.5) * (LADO + 240), z: (azar() - 0.5) * (LADO + 240), r: r, d: Math.min(7, r * (0.2 + azar() * 0.12)) }); // cráteres grandes: poco hondos y con borde bajo
  }

  function hash(i, j) { var h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); }
  function ruido(x, z) {
    var i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
    var u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    var a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, z) {
    var s = 0, a = 0.5, f = 1;
    for (var k = 0; k < 4; k++) { s += a * ruido(x * f, z * f); a *= 0.5; f *= 2.03; }
    return s / 0.9375;
  }

  for (var j = 0; j < 1200; j++) { // cráteres pequeños: dan textura al suelo que se pisa
    var rs = 0.8 + Math.pow(azar(), 3) * 5;
    CRATERES.push({ x: (azar() - 0.5) * (LADO + 240), z: (azar() - 0.5) * (LADO + 240), r: rs, d: rs * (0.25 + azar() * 0.1) });
  }
  // cráteres cercanos (0,5–6 m): se ven desde el suelo; cuenco -p(1-(r/R)²) y borde elevado
  var CERCA = [];
  for (var n = 0; n < 250; n++) CERCA.push({ x: (azar() - 0.5) * 120, z: (azar() - 0.5) * 120, R: 0.5 + Math.pow(azar(), 2.5) * 5.5 });
  // rejilla de cráteres por celdas de 100 m: cada consulta mira solo 5x5 celdas
  var CELDA = 100, NCEL = Math.ceil((LADO + 400) / CELDA), REJILLA = [];
  for (var q = 0; q < NCEL * NCEL; q++) REJILLA.push([]);
  CRATERES.forEach(function (c) {
    var ix = Math.floor((c.x + LADO / 2 + 200) / CELDA), iz = Math.floor((c.z + LADO / 2 + 200) / CELDA);
    if (ix >= 0 && iz >= 0 && ix < NCEL && iz < NCEL) REJILLA[iz * NCEL + ix].push(c);
  });

  /** altura local (m) del terreno sobre el plano tangente del aterrizaje */
  function altura(x, z) {
    var h = 0, c, dx, dz, s, rim, q, ix = Math.floor((x + LADO / 2 + 200) / CELDA), iz = Math.floor((z + LADO / 2 + 200) / CELDA);
    for (var j = iz - 2; j <= iz + 2; j++) for (var i = ix - 2; i <= ix + 2; i++) {
      if (i < 0 || j < 0 || i >= NCEL || j >= NCEL) continue;
      var lista = REJILLA[j * NCEL + i];
      for (var k = 0; k < lista.length; k++) {
        c = lista[k]; dx = x - c.x; dz = z - c.z;
        if (Math.abs(dx) > 2.4 * c.r || Math.abs(dz) > 2.4 * c.r) continue;
        s = Math.sqrt(dx * dx + dz * dz) / c.r;
        rim = c.d * 0.3;
        if (s < 1) h += -c.d + (c.d + rim) * s * s;          // cuenco con borde a 'rim'
        else if (s < 2.4) { q = 1 - (s - 1) / 1.4; h += rim * q * q; } // eyecciones que se pierden
      }
    }
    for (var m = 0; m < CERCA.length; m++) {
      var cc = CERCA[m], ex = x - cc.x, ez = z - cc.z;
      if (Math.abs(ex) > 3 * cc.R || Math.abs(ez) > 3 * cc.R) continue;
      var p = 0.2 * cc.R, s2 = (ex * ex + ez * ez) / (cc.R * cc.R);
      if (s2 < 1) h += -p * (1 - s2);
      else { var rr = Math.sqrt(s2) * cc.R; h += 0.25 * p * Math.exp(-Math.pow((rr - cc.R) / (0.25 * cc.R), 2)); }
    }
    h += (fbm(x * 0.008, z * 0.008) - 0.5) * 1.6;  // ondulación amplia (mares casi llanos)
    h += (ruido(x * 0.35, z * 0.35) - 0.5) * 0.35; // grano fino
    // el punto de aterrizaje es llano: los cráteres se suavizan dentro de 45 m
    var r0 = Math.sqrt(x * x + z * z), llano = r0 <= 6 ? 0 : r0 >= 45 ? 1 : (r0 - 6) / 39;
    return h * llano * llano * (3 - 2 * llano);
  }
  /** altura sobre el origen del suelo real: suma la caída de la curvatura de la Luna */
  var H0 = altura(0, 0); // el punto de aterrizaje queda justo en y = 0
  var ALT = null; // alturas de la malla, para que lo que se pisa sea lo que se ve
  /* analítico: el suelo no baja de -2.6 m (el globo está en -3 m) y, más allá de 900 m, se funde con el globo */
  function suelo(x, z) {
    var r2 = x * x + z * z, f = Math.max(0, Math.min(1, (Math.sqrt(r2) - 700) / 200));
    f = f * f * (3 - 2 * f);
    return Math.max(altura(x, z) - H0, -2.6) * (1 - f) - 3 * f - r2 / (2 * RADIO);
  }
  /* shortcut: el suelo de la malla es lineal entre vértices de 3,46 m (los cráteres menores quedan planos), vuelve a 3 m si hace falta */
  var DET = { lado: 120, seg: 300 }, ALT_DET = null; // detalle a 0,4 m alrededor del aterrizaje
  function muestra(G, lado, seg, x, z) {
    var h = lado / 2, cel = lado / seg, S = seg + 1;
    var fx = (x + h) / cel, fz = (z + h) / cel, i = Math.min(seg - 1, Math.floor(fx)), k = Math.min(seg - 1, Math.floor(fz)), u = fx - i, v = fz - k;
    var a = G[k * S + i], b = G[k * S + i + 1], c = G[(k + 1) * S + i], d = G[(k + 1) * S + i + 1];
    // mismo corte de cada celda que PlaneGeometry: triángulos (a,b,d) y (b,c,d)
    return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
  }
  function sueloEn(x, z) {
    if (ALT_DET && Math.abs(x) <= DET.lado / 2 && Math.abs(z) <= DET.lado / 2) return muestra(ALT_DET, DET.lado, DET.seg, x, z);
    if (!ALT || Math.abs(x) > LADO / 2 || Math.abs(z) > LADO / 2) return suelo(x, z);
    return muestra(ALT, LADO, SEG, x, z);
  }
  function albedo(x, z) { return 0.3 + 0.08 * fbm(x * 0.05 + 9, z * 0.05 + 3) + 0.05 * (ruido(x * 1.7, z * 1.7) - 0.5); }

  /* grano del regolito: ruido de lienzo repetido sobre el suelo (detalle fino, barato en la GPU) */
  function grano(THREE) {
    var c = lienzo(256, 256), x = c.getContext("2d"), im = x.createImageData(256, 256);
    for (var i = 0; i < im.data.length; i += 4) { var v = 96 + azar() * 160; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    x.putImageData(im, 0, 0);
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(LADO / 76.8, LADO / 76.8); // 256 texels = 76,8 m: unos 0,3 m por texel, sin rayado
    return t;
  }

  function crearSuelo(THREE) {
    var g = new THREE.PlaneGeometry(LADO, LADO, SEG, SEG);
    g.rotateX(-Math.PI / 2);
    var p = g.attributes.position, col = new Float32Array(p.count * 3), cel = LADO / SEG, S = SEG + 1;
    ALT = new Float32Array(S * S);
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), z = p.getZ(i), y = suelo(x, z);
      p.setY(i, y);
      ALT[Math.round((z + LADO / 2) / cel) * S + Math.round((x + LADO / 2) / cel)] = y;
      var a = albedo(x, z);
      col[i * 3] = a; col[i * 3 + 1] = a; col[i * 3 + 2] = a * 0.98;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    // dentro de la malla de detalle el parche base no se dibuja: no hay dos suelos que se atraviesan
    var idx = g.index.array, keep = [], mitad = DET.lado / 2;
    for (var t = 0; t < idx.length; t += 3) {
      var cx = (p.getX(idx[t]) + p.getX(idx[t + 1]) + p.getX(idx[t + 2])) / 3, cz = (p.getZ(idx[t]) + p.getZ(idx[t + 1]) + p.getZ(idx[t + 2])) / 3;
      if (Math.abs(cx) < mitad && Math.abs(cz) < mitad) continue;
      keep.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1));
    g.computeVertexNormals();
    // regolito: mapa de normales y de oclusión de un azulejo de 8 m (generado de antemano, ver assets/luna/)
    var cargador = new THREE.TextureLoader(), ruta = "assets/luna/", rep8 = LADO / 12; // azulejo de 12 m (regolito_*.png)
    var normal = cargador.load(ruta + "regolito_normal.png"), oclusion = cargador.load(ruta + "regolito_oclusion.png");
    [normal, oclusion].forEach(function (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep8, rep8); t.rotation = 0.5; t.center.set(0.5, 0.5); }); // girado: no se ve la rejilla del azulejo
    var mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0, normalMap: normal, normalScale: new THREE.Vector2(0.4, 0.4), aoMap: oclusion, aoMapIntensity: 1 });
    var m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    // detalle: 120 m a 0,4 m, a la misma altura que el suelo
    var dg = new THREE.PlaneGeometry(DET.lado, DET.lado, DET.seg, DET.seg), dS = DET.seg + 1;
    dg.rotateX(-Math.PI / 2);
    var dp = dg.attributes.position, dcol = new Float32Array(dp.count * 3), dcel = DET.lado / DET.seg;
    ALT_DET = new Float32Array(dS * dS);
    for (var j = 0; j < dp.count; j++) {
      var dx = dp.getX(j), dz = dp.getZ(j), dy = suelo(dx, dz);
      dp.setY(j, dy);
      ALT_DET[Math.round((dz + DET.lado / 2) / dcel) * dS + Math.round((dx + DET.lado / 2) / dcel)] = dy;
      var da = albedo(dx, dz); dcol[j * 3] = da; dcol[j * 3 + 1] = da; dcol[j * 3 + 2] = da * 0.98;
    }
    dg.setAttribute("color", new THREE.BufferAttribute(dcol, 3)); dg.computeVertexNormals();
    // el detalle gana en los bordes de solape (polygonOffset) y proyecta y recibe sombra
    var matD = mat.clone(); matD.polygonOffset = true; matD.polygonOffsetFactor = -2; matD.polygonOffsetUnits = -2;
    var detalle = new THREE.Mesh(dg, matD); detalle.receiveShadow = true; detalle.castShadow = true;
    var grupo = new THREE.Group(); grupo.add(m, detalle);
    return grupo;
  }

  /* normales suaves: promedia las normales de las caras que comparten una posición */
  function suavizar(geo) {
    var p = geo.attributes.position, n = new Float32Array(p.count * 3), acum = {}, a = new Float32Array(3), b = new Float32Array(3), c = new Float32Array(3);
    function clave(i) { return Math.round(p.getX(i) * 1e4) + "," + Math.round(p.getY(i) * 1e4) + "," + Math.round(p.getZ(i) * 1e4); }
    for (var t = 0; t < p.count; t += 3) {
      var u = [p.getX(t + 1) - p.getX(t), p.getY(t + 1) - p.getY(t), p.getZ(t + 1) - p.getZ(t)], v = [p.getX(t + 2) - p.getX(t), p.getY(t + 2) - p.getY(t), p.getZ(t + 2) - p.getZ(t)];
      var fn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (var k = 0; k < 3; k++) { var key = clave(t + k); var acc = acum[key] || (acum[key] = [0, 0, 0]); acc[0] += fn[0]; acc[1] += fn[1]; acc[2] += fn[2]; }
    }
    for (var i = 0; i < p.count; i++) { var m = acum[clave(i)], l = Math.hypot(m[0], m[1], m[2]) || 1; n[i * 3] = m[0] / l; n[i * 3 + 1] = m[1] / l; n[i * 3 + 2] = m[2] / l; }
    geo.setAttribute("normal", new THREE.BufferAttribute(n, 3));
  }

  function crearRocas(THREE) {
    var geo = new THREE.IcosahedronGeometry(1, 2), q = geo.attributes.position;
    for (var i = 0; i < q.count; i++) { // el ruido depende solo de la posición: los vértices repetidos se mueven igual
      var vx = q.getX(i), vy = q.getY(i), vz = q.getZ(i), f = 0.85 + 0.3 * ruido(vx * 3 + 17, vz * 3 + vy * 3 + 5);
      q.setXYZ(i, vx * f, vy * f * 0.8, vz * f);
    }
    suavizar(geo);
    var N = 2400, malla = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x55534e, roughness: 0.95 }), N), m = new THREE.Matrix4(), pos = new THREE.Vector3(), esc = new THREE.Vector3(), rot = new THREE.Quaternion(), e = new THREE.Euler();
    for (var k = 0; k < N; k++) {
      var x = (azar() - 0.5) * 1700, z = (azar() - 0.5) * 1700;
      if (Math.abs(x) < 4 && Math.abs(z) < 4) continue;
      var s = 0.05 + Math.pow(azar(), 2.5) * 1.2;
      pos.set(x, sueloEn(x, z) - s * 0.25, z); // hundida: asoma poco más de la mitad
      esc.set(s, s * (0.6 + azar() * 0.4), s * (0.8 + azar() * 0.4));
      e.set(azar() * 6.28, azar() * 6.28, azar() * 6.28); rot.setFromEuler(e);
      m.compose(pos, rot, esc); malla.setMatrixAt(k, m);
    }
    malla.instanceMatrix.needsUpdate = true; malla.castShadow = true; malla.receiveShadow = true;
    return malla;
  }

  function lienzo(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }

  /* globo lejano con el mapa real de la Luna (NASA SVS, color LROC y relieve LOLA) */
  function crearGlobo(THREE) {
    var cargador = new THREE.TextureLoader(), ruta = "assets/luna/";
    var mapa = cargador.load(ruta + "lroc_color_2k.jpg"); mapa.colorSpace = THREE.SRGBColorSpace; mapa.anisotropy = 4;
    var relieve = cargador.load(ruta + "ldem_3_8bit.jpg");
    // globo 3 m bajo el parche: evita parpadeo en la unión
    var g = new THREE.SphereGeometry(RADIO - 3, 256, 128); g.rotateX(Math.PI / 2);
    var mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: mapa, bumpMap: relieve, bumpScale: 4, roughness: 1, metalness: 0 }));
    mesh.position.set(0, -RADIO, 0);
    return mesh;
  }

  function crearTierra(THREE) {
    var c = lienzo(1024, 512), x = c.getContext("2d");
    x.fillStyle = "#1c4f8c"; x.fillRect(0, 0, 1024, 512);
    for (var i = 0; i < 70; i++) { x.fillStyle = azar() < 0.6 ? "#3d7a3a" : "#8a7a4c"; x.beginPath(); x.ellipse(azar() * 1024, azar() * 512, 20 + azar() * 80, 12 + azar() * 50, azar() * 3, 0, 6.2832); x.fill(); }
    for (var k = 0; k < 90; k++) { x.fillStyle = "rgba(255,255,255,0.8)"; x.beginPath(); x.ellipse(azar() * 1024, azar() * 512, 15 + azar() * 60, 6 + azar() * 20, azar() * 3, 0, 6.2832); x.fill(); }
    var tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    var d = normal(TIERRA_DIR), k = 3.844e8, esfera = new THREE.Mesh(new THREE.SphereGeometry(6.371e6, 96, 64), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
    esfera.position.set(d[0] * k, d[1] * k, d[2] * k);
    return esfera;
  }

  function crearEstrellas(THREE) {
    var N = 4000, pos = new Float32Array(N * 3);
    for (var i = 0; i < N; i++) { var u = azar() * 2 - 1, t = azar() * 6.2832, s = Math.sqrt(1 - u * u); pos.set([s * Math.cos(t) * 5e8, u * 5e8, s * Math.sin(t) * 5e8], i * 3); }
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ color: 0x4a4f57, size: 1, sizeAttenuation: false }));
  }

  /** monta la escena de la Luna en `escena` y devuelve luces y lo que hay que actualizar */
  function montar(THREE, escena) {
    var sol = normal(LUZ_DIR), luz = new THREE.DirectionalLight(0xffffff, 5.0);
    luz.castShadow = true; luz.shadow.mapSize.set(2048, 2048);
    var cam = luz.shadow.camera; cam.left = -90; cam.right = 90; cam.top = 90; cam.bottom = -90; cam.near = 150; cam.far = 450; cam.updateProjectionMatrix(); // la luz va a ~300 m del jugador: rango corto para que el sesgo sea de centímetros
    luz.shadow.bias = -0.0002; luz.shadow.normalBias = 0.03;
    luz.position.set(sol[0] * 1e6, sol[1] * 1e6, sol[2] * 1e6);
    escena.add(luz, luz.target);
    var tierraLuz = new THREE.HemisphereLight(0x000000, 0x000000, 0);
    escena.add(tierraLuz);
    var suelo = crearSuelo(THREE), rocas = crearRocas(THREE);
    escena.add(crearGlobo(THREE), suelo, rocas, crearTierra(THREE), crearEstrellas(THREE));
    return {
      luz: luz,
      /** sigue la sombra al jugador: la zona de sombra siempre está donde se mira */
      seguir: function (x, y, z) { luz.target.position.set(x, y, z); luz.position.set(x + sol[0] * 300, y + sol[1] * 300, z + sol[2] * 300); luz.target.updateMatrixWorld(); },
      sol: sol
    };
  }

  window.Luna = { RADIO: RADIO, LADO: LADO, TIERRA_DIR: normal(TIERRA_DIR), LUZ_DIR: normal(LUZ_DIR), altura: altura, sueloEn: sueloEn, montar: montar };
})();
