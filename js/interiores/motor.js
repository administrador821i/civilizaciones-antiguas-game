/* Interiores: recorrido en primera persona por puntos de paso dentro de una estructura.
 * Cada estructura se registra con Interiores.registrar({ id, civ, monumentos, nombre, puntos, construir }).
 * Mientras se está dentro se dibuja una escena propia, a escala real; la ciudad queda en pausa detrás.
 * La cámara va sobre un raíl: se avanza andando (W/S) o con «Seguir», y se mira con libertad. */
(function (raiz) {
  "use strict";

  /* ---------- Raíl (puro, probado en pruebas/interiores.test.mjs) ---------- */
  function trazar(puntos) {
    var s = [0];
    for (var i = 1; i < puntos.length; i++) {
      var a = puntos[i - 1].p, b = puntos[i].p;
      s.push(s[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    }
    return { puntos: puntos, s: s, largo: s[s.length - 1], paradas: s.filter(function (_, i) { return puntos[i].nombre; }) };
  }

  /** Posición de los pies, altura de los ojos y dirección a `d` metros del inicio. */
  function muestrear(rail, d) {
    d = Math.max(0, Math.min(rail.largo, d));
    var i = 1;
    while (i < rail.s.length - 1 && rail.s[i] < d) i++;
    var a = rail.puntos[i - 1], b = rail.puntos[i], L = rail.s[i] - rail.s[i - 1] || 1, t = (d - rail.s[i - 1]) / L;
    var m = function (k) { return a.p[k] + (b.p[k] - a.p[k]) * t; };
    var oa = a.ojo || 1.65, ob = b.ojo || 1.65;
    return { x: m(0), y: m(1), z: m(2), ojo: oa + (ob - oa) * t, dx: (b.p[0] - a.p[0]) / L, dz: (b.p[2] - a.p[2]) / L, agua: !!(a.agua && b.agua) };
  }

  /** Parada siguiente (dir 1) o anterior (dir -1) a `d`; null si no queda ninguna. */
  function paradaVecina(rail, d, dir) {
    var c = rail.paradas.filter(function (s) { return dir > 0 ? s > d + 0.05 : s < d - 0.05; });
    return c.length ? (dir > 0 ? c[0] : c[c.length - 1]) : null;
  }

  function paradaActual(rail, d) {
    var n = 0;
    rail.paradas.forEach(function (s, i) { if (d >= s - 0.6) n = i; });
    return n;
  }

  var puro = { trazar: trazar, muestrear: muestrear, paradaVecina: paradaVecina, paradaActual: paradaActual };
  if (typeof module !== "undefined" && module.exports) { module.exports = puro; return; }

  var API = raiz.GameAPI, THREE = API && API.THREE;
  if (!THREE) return;

  /* ---------- Cantería: caras sueltas que se funden en una malla por material ---------- */
  function Acopio(metrosPorTextura) {
    this.m = metrosPorTextura || 2;
    this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = [];
  }
  var _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3();
  /** Cuadrilátero antihorario visto de frente; uv en metros; luz = brillo por esquina (o uno solo). */
  Acopio.prototype.cara = function (p, uv, luz) {
    var k = this.pos.length / 3, m = this.m;
    _a.subVectors(p[1], p[0]); _b.subVectors(p[3], p[0]); _n.crossVectors(_a, _b).normalize();
    for (var i = 0; i < 4; i++) {
      var l = luz === undefined ? 1 : (luz.length ? luz[i] : luz);
      this.pos.push(p[i].x, p[i].y, p[i].z); this.nor.push(_n.x, _n.y, _n.z);
      this.uv.push(uv[i][0] / m, uv[i][1] / m); this.col.push(l, l, l);
    }
    this.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  Acopio.prototype.malla = function (material) {
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    return new THREE.Mesh(g, material);
  };

  var semilla = 11;
  function azar() { semilla = (semilla * 16807) % 2147483647; return semilla / 2147483647; }

  function restar(r, h) { // rectángulo menos hueco: hasta 4 trozos
    if (h[0] >= r[1] || h[1] <= r[0] || h[2] >= r[3] || h[3] <= r[2]) return [r];
    var s = [], v0 = Math.max(r[2], h[2]), v1 = Math.min(r[3], h[3]);
    if (h[2] > r[2]) s.push([r[0], r[1], r[2], h[2]]);
    if (h[3] < r[3]) s.push([r[0], r[1], h[3], r[3]]);
    if (h[0] > r[0]) s.push([r[0], h[0], v0, v1]);
    if (h[1] < r[1]) s.push([h[1], r[1], v0, v1]);
    return s;
  }

  /** Paño de sillares con junta y bisel reales. o: esquina; U, V: ejes unitarios; la cara mira hacia U×V.
   *  op: alto y largo del sillar, huecos [[u0,u1,v0,v1]], ao: metros de sombra junto a los bordes en V, luz. */
  Acopio.prototype.muro = function (o, U, V, lu, lv, op) {
    op = op || {};
    var yo = this, alto = op.alto || 0.8, largo = op.largo || 1.4, g = 0.003, b = op.bisel || 0.012;
    var N = new THREE.Vector3().crossVectors(U, V).normalize(), ao = op.ao === undefined ? 0.5 : op.ao, brillo = op.luz || 1;
    var P = function (u, v, d) { return new THREE.Vector3().copy(o).addScaledVector(U, u).addScaledVector(V, v).addScaledVector(N, d); };
    var luz = function (v, k) {
      var t = ao ? Math.min(1, Math.min(v, lv - v) / ao) : 1;
      return brillo * k * (0.4 + 0.6 * t * (2 - t));
    };
    var trozos = function (r) {
      return (op.huecos || []).reduce(function (rs, h) { return [].concat.apply([], rs.map(function (x) { return restar(x, h); })); }, [r]);
    };
    trozos([0, lu, 0, lv]).forEach(function (r) { // fondo oscuro que se ve por las juntas
      var x = b + 0.005, a = r[0] - x, c = r[1] + x, q = r[2] - x, e = r[3] + x, h = -b - 0.004; // solapa para que no entre luz por las esquinas
      yo.cara([P(a, q, h), P(c, q, h), P(c, e, h), P(a, e, h)], [[0, 0], [0, 0], [0, 0], [0, 0]], 0.2);
    });
    var filas = Math.max(1, Math.round(lv / alto)), hv = lv / filas;
    for (var f = 0; f < filas; f++) {
      var u = lu > largo * 1.2 ? -azar() * largo * 0.8 : 0;
      while (u < lu - 0.02) {
        var w = lu > largo * 1.2 ? largo * (0.75 + azar() * 0.5) : lu;
        if (lu - (u + w) < largo * 0.25) w = lu - u;
        var k = 0.82 + azar() * 0.26, du = azar() * 7, dv = azar() * 7, sal = -azar() * 0.005;
        trozos([Math.max(0, u), Math.min(lu, u + w), f * hv, (f + 1) * hv]).forEach(function (r) {
          var a = r[0] + g, c = r[1] - g, d = r[2] + g, e = r[3] - g;
          if (c - a < 3 * b || e - d < 3 * b) return;
          var F = [[a + b, d + b], [c - b, d + b], [c - b, e - b], [a + b, e - b]], T = [[a, d], [c, d], [c, e], [a, e]];
          var uv = function (q) { return [q[0] + du, q[1] + dv]; };
          var p = F.map(function (q) { return P(q[0], q[1], sal); }), t = T.map(function (q) { return P(q[0], q[1], -b); });
          var lF = F.map(function (q) { return luz(q[1], k); });
          yo.cara(p, F.map(uv), lF);
          for (var i = 0; i < 4; i++) {
            var j = (i + 1) % 4;
            yo.cara([t[i], t[j], p[j], p[i]], [uv(T[i]), uv(T[j]), uv(F[j]), uv(F[i])], [lF[i] * 0.55, lF[j] * 0.55, lF[j] * 0.9, lF[i] * 0.9]);
          }
        });
        u += w;
      }
    }
  };

  var X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  var neg = function (v) { return v.clone().negate(); }, v3 = function (x, y, z) { return new THREE.Vector3(x, y, z); };

  /** Pasillo recto de A a B (centro del suelo), con corte vertical en los extremos aunque vaya inclinado. */
  Acopio.prototype.tunel = function (A, B, ancho, alto, op) {
    A = v3.apply(null, A); B = v3.apply(null, B); op = op || {};
    var T = B.clone().sub(A), L = T.length(); T.normalize();
    var R = T.clone().cross(Y).normalize(), o = A.clone().addScaledVector(R, -ancho / 2);
    if (op.suelo !== false) this.muro(o, R, T, ancho, L, { alto: 1.3, largo: ancho, ao: 0, luz: 0.8 });
    if (op.techo !== false) this.muro(o.clone().addScaledVector(Y, alto), T, R, L, ancho, { alto: ancho, largo: 1.5, ao: 0, luz: 0.7 });
    this.muro(o, T, Y, L, alto, op);
    this.muro(B.clone().addScaledVector(R, ancho / 2), neg(T), Y, L, alto, op);
  };

  /** Sala rectangular. Huecos en coordenadas del mundo: { n, s: [[x0,x1,y0,y1]], e, o: [[z0,z1,y0,y1]] }. n = z1, s = z0, e = x0, o = x1. */
  Acopio.prototype.sala = function (x0, x1, y0, y1, z0, z1, op) {
    op = op || {};
    var h = op.huecos || {}, con = function (lista, f) { return Object.assign({}, op, { huecos: (lista || []).map(f) }); };
    var dx = x1 - x0, dz = z1 - z0, H = y1 - y0;
    this.muro(v3(x1, y0, z1), neg(X), Y, dx, H, con(h.n, function (q) { return [x1 - q[1], x1 - q[0], q[2] - y0, q[3] - y0]; }));
    this.muro(v3(x0, y0, z0), X, Y, dx, H, con(h.s, function (q) { return [q[0] - x0, q[1] - x0, q[2] - y0, q[3] - y0]; }));
    this.muro(v3(x1, y0, z0), Z, Y, dz, H, con(h.o, function (q) { return [q[0] - z0, q[1] - z0, q[2] - y0, q[3] - y0]; }));
    this.muro(v3(x0, y0, z1), neg(Z), Y, dz, H, con(h.e, function (q) { return [z1 - q[1], z1 - q[0], q[2] - y0, q[3] - y0]; }));
    if (op.suelo !== false) this.muro(v3(x0, y0, z0), Z, X, dz, dx, { alto: 1.4, largo: 1.6, ao: 0.6, luz: 0.85 });
    if (op.techo !== false) this.muro(v3(x0, y1, z0), X, Z, dx, dz, { alto: dz, largo: op.losa || 1.3, ao: 0.6, luz: 0.8 });
  };

  /** Bloque macizo (6 caras). */
  Acopio.prototype.caja = function (x0, x1, y0, y1, z0, z1, luz) {
    var c = [v3(x0, y0, z1), v3(x1, y0, z1), v3(x1, y1, z1), v3(x0, y1, z1), v3(x0, y0, z0), v3(x1, y0, z0), v3(x1, y1, z0), v3(x0, y1, z0)];
    var yo = this, q = azar() * 5, dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    [[0, 1, 2, 3, dx, dy], [5, 4, 7, 6, dx, dy], [1, 5, 6, 2, dz, dy], [4, 0, 3, 7, dz, dy], [3, 2, 6, 7, dx, dz], [4, 5, 1, 0, dx, dz]].forEach(function (f) {
      yo.cara([c[f[0]], c[f[1]], c[f[2]], c[f[3]]], [[q, q], [q + f[4], q], [q + f[4], q + f[5]], [q, q + f[5]]], luz);
    });
  };

  /* ---------- Materiales y llamas ---------- */
  var BASE = "assets/interiores/", texturas = {};
  function textura(nombre, color) {
    if (texturas[nombre]) return texturas[nombre];
    var t = gestor.textura.load(BASE + nombre + ".webp");
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    return (texturas[nombre] = t);
  }
  function piedra(nombre, op) {
    return new THREE.MeshStandardMaterial(Object.assign({
      map: textura(nombre, true), normalMap: textura(nombre + "_n"), vertexColors: true, roughness: 0.85, metalness: 0
    }, op));
  }
  var gestor = { carga: new THREE.LoadingManager() };
  gestor.textura = new THREE.TextureLoader(gestor.carga);

  var llamaTex = null;
  function llama(x, y, z, alto) {
    if (!llamaTex) {
      var c = document.createElement("canvas"); c.width = 64; c.height = 128;
      var g = c.getContext("2d"), r = g.createRadialGradient(32, 92, 2, 32, 78, 50);
      r.addColorStop(0, "rgba(255,250,225,1)"); r.addColorStop(0.22, "rgba(255,205,110,.95)");
      r.addColorStop(0.5, "rgba(255,120,30,.45)"); r.addColorStop(1, "rgba(255,70,0,0)");
      g.fillStyle = r; g.beginPath(); g.moveTo(32, 0); g.bezierCurveTo(40, 45, 62, 70, 58, 100); g.bezierCurveTo(52, 132, 12, 132, 6, 100); g.bezierCurveTo(2, 70, 24, 45, 32, 0); g.fill();
      llamaTex = new THREE.CanvasTexture(c); llamaTex.colorSpace = THREE.SRGBColorSpace;
    }
    var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: llamaTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.center.set(0.5, 0.1); s.position.set(x, y, z); s.scale.set(alto * 0.5, alto, 1); s.userData.alto = alto;
    return s;
  }

  /* ---------- Estado ---------- */
  var defs = {}, d = null; // d: visita en curso
  var LUCES = 5;

  function el(id) { return document.getElementById(id); }
  function montarHUD() {
    if (el("interior-ui")) return;
    var css = document.createElement("style");
    css.textContent =
      "body.en-interior>*:not(#webgl-stage):not(#interior-ui):not(#interior-velo){visibility:hidden!important}" +
      "body.en-interior>*:not(#webgl-stage):not(#interior-ui):not(#interior-velo) *{visibility:hidden!important}" +
      "#interior-ui{position:fixed;inset:0;z-index:60;pointer-events:none;display:none;color:#fff;box-shadow:inset 0 0 22vmin rgba(0,0,0,.55)}" +
      "body.en-interior #interior-ui{display:block}" +
      "#interior-velo{position:fixed;inset:0;z-index:70;background:#050403;opacity:0;pointer-events:none;transition:opacity .35s;display:grid;place-items:center;color:#d8c9a8;font-size:14px}" +
      "#interior-velo.puesto{opacity:1;pointer-events:auto}" +
      "#interior-salir{position:absolute;top:14px;left:14px;pointer-events:auto}" +
      "#interior-ficha{position:absolute;left:14px;bottom:14px;width:min(430px,calc(100vw - 28px));pointer-events:auto;background:rgba(14,12,9,.78);border:1px solid rgba(244,196,84,.45);border-radius:14px;padding:12px 16px;backdrop-filter:blur(10px)}" +
      "#interior-ficha small{font-family:'IBM Plex Mono',monospace;font-size:11px;color:#f4c454}" +
      "#interior-ficha h3{margin:2px 0 3px;font-size:16px}#interior-ficha p{margin:0 0 9px;font-size:12.5px;line-height:1.45;color:#e2ddd2}" +
      "body.interior-nadando #interior-ui{box-shadow:inset 0 0 26vmin rgba(18,120,140,.75)}" +
      "body.interior-andando #interior-ficha p{display:none}body.interior-andando #interior-ficha h3{margin-bottom:9px}" +
      "#interior-botones{display:flex;gap:8px;align-items:center}#interior-ayuda{position:absolute;right:14px;bottom:14px;font-size:11px;color:#d8d2c4;text-shadow:0 1px 3px #000}" +
      "@media(max-width:760px){#interior-ayuda{display:none}#interior-ficha p{font-size:12px}}";
    document.head.appendChild(css);
    var ui = document.createElement("div");
    ui.id = "interior-ui";
    ui.innerHTML = '<button class="g-btn" id="interior-salir" type="button">✕ Salir a la ciudad</button>' +
      '<div id="interior-ficha" role="region" aria-live="polite"><small id="interior-num"></small><h3 id="interior-tit"></h3><p id="interior-txt"></p>' +
      '<div id="interior-botones"><button class="g-btn" id="interior-atras" type="button">◀ Anterior</button><button class="g-btn gold" id="interior-sigue" type="button">Seguir ▶</button>' +
      "</div></div><div id=\"interior-ayuda\">W/S andar · arrastra para mirar · Shift correr · Esc salir</div>";
    document.body.appendChild(ui);
    var velo = document.createElement("div");
    velo.id = "interior-velo"; velo.textContent = "Entrando…";
    document.body.appendChild(velo);
    el("interior-salir").addEventListener("click", salir);
    el("interior-atras").addEventListener("click", function () { caminar(-1); });
    el("interior-sigue").addEventListener("click", function () { caminar(1); });
  }

  function pintarFicha() {
    var n = paradaActual(d.rail, d.s);
    if (n === d.ficha) return;
    d.ficha = n;
    var p = d.rail.puntos.filter(function (q) { return q.nombre; })[n];
    el("interior-num").textContent = d.def.nombre + " · punto " + (n + 1) + " de " + d.rail.paradas.length;
    el("interior-tit").textContent = p.nombre;
    el("interior-txt").textContent = p.texto;
    el("interior-atras").disabled = n === 0;
    el("interior-sigue").textContent = n === d.rail.paradas.length - 1 ? "Salir ▶" : "Seguir ▶";
  }

  function caminar(dir) {
    if (!d) return;
    var meta = paradaVecina(d.rail, d.s, dir);
    if (meta === null) { if (dir > 0) salir(); return; }
    d.meta = meta;
    d.vel = Math.max(d.def.paso || 2.6, Math.abs(meta - d.s) / 9); // ningún tramo dura más de unos 9 s
    d.mirarSolo = true;
  }

  function mirarA(m, x, y, z) {
    var dx = m[0] - x, dz = m[2] - z;
    return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(m[1] - y, Math.hypot(dx, dz)) };
  }
  function girar(a, b, k) { return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k; }

  var teclas = {};
  function tecla(e) { // en captura: dentro, la ciudad no recibe el teclado
    if (!d) return;
    var k = e.key.toLowerCase();
    if (e.type === "keydown" && !e.repeat) {
      if (k === "escape") salir();
      else if (e.target.tagName === "BUTTON" && (k === "enter" || k === " ")) return;
      else if (k === "e" || k === "enter" || k === " ") caminar(1);
      else if (k === "q") caminar(-1);
    }
    teclas[k] = e.type === "keydown";
    if (k !== "tab") { e.stopImmediatePropagation(); if (k === " " || k.indexOf("arrow") === 0) e.preventDefault(); }
  }
  raiz.addEventListener("keydown", tecla, true);
  raiz.addEventListener("keyup", tecla, true);
  raiz.addEventListener("blur", function () { teclas = {}; });

  function entrar(id) {
    var def = defs[id];
    if (!def || d) return Promise.resolve(false);
    montarHUD();
    el("interior-velo").classList.add("puesto");
    return new Promise(function (r) { setTimeout(r, 380); }).then(function () {
      var escena = new THREE.Scene(), ps = API.playerState;
      var cargado = new Promise(function (r) { gestor.carga.onLoad = r; });
      var pendiente = Object.keys(texturas).length;
      semilla = 11;
      var obra = def.construir({ THREE: THREE, API: API, escena: escena, Acopio: Acopio, piedra: piedra, textura: textura, llama: llama, azar: azar, v3: v3, X: X, Y: Y, Z: Z, carga: gestor.carga });
      var esperar = Object.keys(texturas).length > pendiente ? cargado : Promise.resolve(); // obra.espera ya va en el Promise.all
      var luces = [];
      for (var i = 0; i < LUCES; i++) { var l = new THREE.PointLight(0xffc690, 0, 16, 1.6); escena.add(l); luces.push(l); }
      return Promise.race([Promise.all([esperar, obra.espera]), new Promise(function (r) { setTimeout(r, 20000); })]).then(function () {
        var rail = trazar(def.puntos), render = API.renderer;
        d = {
          def: def, obra: obra, escena: escena, rail: rail, s: 0, meta: null, vel: 0, fase: 0, luces: luces, ficha: -1, mirarSolo: true,
          fuera: { x: ps.x, y: ps.y, z: ps.z, yaw: ps.yaw, pitch: ps.pitch, vy: ps.vy }, exposicion: render.toneMappingExposure, recorte: render.localClippingEnabled,
          modo: API.getCityPlayMode(), dibujo: API.customRender, cerca: API.cityCamera.near
        };
        if (raiz.EgyptPilot) raiz.EgyptPilot.stopCamera();
        API.setCityPlayMode("walk");
        render.localClippingEnabled = true;
        API.cityCamera.near = 0.05; API.cityCamera.updateProjectionMatrix();
        var m = muestrear(rail, 0), v = mirarA(def.puntos[0].mira, m.x, m.y + m.ojo, m.z);
        ps.yaw = d.yaw = v.yaw; ps.pitch = d.pitch = v.pitch;
        document.body.classList.add("en-interior");
        teclas = {};
        pintarFicha();
        el("interior-velo").classList.remove("puesto");
        return true;
      });
    }).catch(function (e) {
      console.error("[interiores]", e);
      el("interior-velo").classList.remove("puesto");
      return false;
    });
  }

  function cerrar() { // deja la ciudad como estaba
    var v = d, ps = API.playerState;
    d = null;
    API.customRender = v.dibujo;
    API.renderer.toneMappingExposure = v.exposicion;
    API.renderer.localClippingEnabled = v.recorte;
    API.cityCamera.near = v.cerca; API.cityCamera.updateProjectionMatrix();
    Object.assign(ps, v.fuera); ps.keys = {};
    API.setCityPlayMode(v.modo);
    document.body.classList.remove("en-interior", "interior-andando", "interior-nadando");
    v.escena.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();
      if (o.isLight && o.shadow) o.dispose();
      if (o.material) o.material.dispose(); // las texturas se quedan para la próxima visita
    });
    if (v.obra.cerrar) v.obra.cerrar();
  }

  function salir() {
    if (!d || d.saliendo) return;
    d.saliendo = true;
    if (document.pointerLockElement) document.exitPointerLock();
    el("interior-velo").classList.add("puesto");
    setTimeout(function () { if (d) cerrar(); el("interior-velo").classList.remove("puesto"); }, 380);
  }

  function dibujar(_, camara) { API.renderer.render(d.escena, camara); }

  API.on("onTick", function (dt, t, modo) {
    if (!d || modo !== "city") return;
    dt = Math.min(dt, 0.1);
    var ps = API.playerState, rail = d.rail, m = muestrear(rail, d.s), antes = d.s;
    // Si el jugador ha movido la vista, manda él hasta el próximo «Seguir».
    if (Math.abs(ps.yaw - d.yaw) + Math.abs(ps.pitch - d.pitch) > 1e-5) d.mirarSolo = false;

    var pulsa = (teclas.w || teclas.arrowup ? 1 : 0) - (teclas.s || teclas.arrowdown ? 1 : 0) - (ps.joyY || 0);
    if (Math.abs(pulsa) > 0.05) {
      d.meta = null;
      var cara = -Math.sin(ps.yaw) * m.dx - Math.cos(ps.yaw) * m.dz; // W va hacia donde se mira
      d.s += pulsa * (cara < -0.15 ? -1 : 1) * (d.def.paso || 2.6) * (m.agua ? 0.6 : 1) * (teclas.shift ? 2.2 : 1) * dt;
    } else if (d.meta !== null) {
      var paso = d.vel * (m.agua ? 0.6 : 1) * (teclas.shift ? 2 : 1) * dt, falta = d.meta - d.s;
      if (Math.abs(falta) <= paso) { d.s = d.meta; d.meta = null; } else d.s += Math.sign(falta) * paso;
    }
    d.s = Math.max(0, Math.min(rail.largo, d.s));
    m = muestrear(rail, d.s);
    var anda = Math.abs(d.s - antes);
    d.fase += Math.min(anda, 0.12) * 2.1;
    var y = m.y + m.ojo + (anda > 1e-4 ? Math.abs(Math.sin(d.fase)) * 0.045 : 0) + (m.agua ? Math.sin(t * 2.1) * 0.04 : 0);

    if (d.mirarSolo) {
      var v, k;
      if (d.meta !== null) {
        var ad = muestrear(rail, d.s + Math.sign(d.meta - d.s) * Math.min(3, Math.abs(d.meta - d.s) + 0.4));
        v = mirarA([ad.x, ad.y + ad.ojo, ad.z], m.x, m.y + m.ojo, m.z); k = 3.2;
        if (Math.hypot(ad.x - m.x, ad.z - m.z) < 0.3) v = { yaw: ps.yaw, pitch: 0.15 };
        v.pitch *= 0.8;
      } else {
        var par = rail.puntos.filter(function (q) { return q.nombre; })[paradaActual(rail, d.s)];
        v = mirarA(par.mira, m.x, y, m.z); k = 1.8;
      }
      k = 1 - Math.exp(-k * dt);
      ps.yaw = girar(ps.yaw, v.yaw, k); ps.pitch += (v.pitch - ps.pitch) * k;
    }
    d.yaw = ps.yaw; d.pitch = ps.pitch;
    ps.x = d.fuera.x; ps.y = d.fuera.y; ps.z = d.fuera.z; ps.vy = 0; // el cuerpo espera en la ciudad

    var cam = API.cityCamera;
    cam.position.set(m.x, y, m.z);
    cam.rotation.order = "YXZ"; cam.rotation.set(ps.pitch, ps.yaw, 0);

    // Las lámparas más cercanas se reparten unas pocas luces reales; la última se apaga sin salto.
    var lam = d.obra.lamparas.map(function (l) { return { l: l, q: Math.hypot(l.p[0] - m.x, l.p[1] - y, l.p[2] - m.z) }; }).sort(function (a, b) { return a.q - b.q; });
    var lim = lam[LUCES] ? lam[LUCES].q : 1e9;
    d.luces.forEach(function (luz, i) {
      if (!lam[i]) { luz.intensity = 0; return; }
      var l = lam[i].l, f = 0.9 + 0.1 * Math.sin(t * 11 + l.p[2] * 3) * Math.sin(t * 7.3 + l.p[0]);
      luz.position.set(l.p[0], l.p[1] + 0.12, l.p[2]);
      luz.color.setHex(l.c || 0xffc690); luz.distance = l.r || 16;
      luz.intensity = (l.i || 6) * f * Math.min(1, (lim - lam[i].q) / 3);
    });
    if (d.obra.llamas) d.obra.llamas.forEach(function (s, i) {
      var h = s.userData.alto * (0.92 + 0.12 * Math.sin(t * 13 + i * 2.1) + 0.05 * Math.sin(t * 29 + i));
      s.scale.set(s.userData.alto * 0.5, h, 1);
    });
    if (d.obra.tick) d.obra.tick(dt, t, cam, m, ps);
    pintarFicha();
    document.body.classList.toggle("interior-andando", d.meta !== null || Math.abs(pulsa) > 0.05); // al andar, la ficha se pliega
    document.body.classList.toggle("interior-nadando", !!m.agua);
    API.renderer.toneMappingExposure = d.obra.exposicion || 1;
    if (API.customRender !== dibujar) { d.dibujo = API.customRender; API.customRender = dibujar; }
  });
  API.on("onCityExit", function () { if (d) cerrar(); });

  /* ---------- Puertas: botón en la barra de la ciudad y en la ficha del monumento ---------- */
  function boton(def) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "tp-chip interior-puerta";
    b.style.cssText = "border-color:var(--ge-gold);color:var(--ge-gold)";
    b.textContent = "🚪 Entrar: " + def.nombre;
    b.addEventListener("click", function () { el("poi-modal").classList.remove("show"); entrar(def.id); });
    return b;
  }
  API.on("onCityEnter", function (civ) {
    if (d) cerrar();
    Object.keys(defs).forEach(function (k) { if (defs[k].civ === civ.id) el("city-tp-bar").prepend(boton(defs[k])); });
  });
  API.on("onPOIModal", function (mon) {
    var viejo = el("poi-modal").querySelector(".interior-puerta");
    if (viejo) viejo.remove();
    Object.keys(defs).forEach(function (k) {
      if (defs[k].monumentos.indexOf(mon.name) < 0) return;
      var b = boton(defs[k]); b.style.marginTop = "10px"; el("poi-modal").appendChild(b);
    });
  });

  raiz.Interiores = {
    registrar: function (def) { defs[def.id] = def; },
    entrar: entrar, salir: salir,
    irA: function (n, avance) { // salto directo a una parada, para capturas y enlaces
      if (!d) return;
      d.s = d.rail.paradas[n] + (avance || 0); d.meta = null; d.mirarSolo = !avance;
      var m = muestrear(d.rail, d.s), f = muestrear(d.rail, d.s + 2.5);
      var v = mirarA(avance ? [f.x, f.y + f.ojo, f.z] : d.rail.puntos.filter(function (q) { return q.nombre; })[n].mira, m.x, m.y + m.ojo, m.z);
      API.playerState.yaw = d.yaw = v.yaw; API.playerState.pitch = d.pitch = v.pitch;
    },
    estado: function () { return d && { id: d.def.id, s: d.s, punto: paradaActual(d.rail, d.s), total: d.rail.paradas.length, andando: d.meta !== null }; }
  };

  // Enlace directo: ?interior=coliseo
  raiz.addEventListener("load", function () {
    var def = defs[new URLSearchParams(location.search).get("interior")];
    if (!def) return;
    API.enterCity(API.CIVILIZATIONS.find(function (c) { return c.id === def.civ; }), null);
    entrar(def.id);
  });
})(typeof window !== "undefined" ? window : globalThis);
