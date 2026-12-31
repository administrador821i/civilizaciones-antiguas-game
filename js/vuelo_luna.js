/* Vuelo a la Luna: bajada continua desde 420 km hasta el suelo (sin cortes ni fundidos) y paseo a pie.
   Usa window.Luna (js/planetas_civs/luna_mundo.js). c = { THREE, camara, canvas, hud (elemento de texto), seguir(x,y,z) opcional }.
   Devuelve { update(dt), fase(), cerrar() }. */
(function () {
  "use strict";
  var ALT0 = 420000, OFF0 = 30000, DESC = 24, EYE = 1.75, G = 1.62, ANDAR = 3.2, CORRER = 5.5, SALTO = 2.4;

  function suave(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

  function iniciar(c) {
    var THREE = c.THREE, cam = c.camara, L = window.Luna;
    var tv = L.TIERRA_DIR, yaw0 = Math.atan2(-tv[0], -tv[2]); // la cámara mira hacia la Tierra en horizontal
    var fx = -Math.sin(yaw0), fz = -Math.cos(yaw0);
    var t = 0, fase = "bajada", yaw = yaw0, pitch = -1.35, vy = 0, enSuelo = false;
    var pos = new THREE.Vector3(), eu = new THREE.Euler(0, 0, 0, "YXZ"), teclas = {}, arrastre = null;
    var LIM = L.LADO / 2 - 12, joy = c.joy || { x: 0, y: 0 }; // joy: palanca táctil (-1..1)

    function kd(e) { teclas[e.code] = true; if (e.code === "Space" || e.code.indexOf("Arrow") === 0) e.preventDefault(); }
    function ku(e) { teclas[e.code] = false; }
    function md(e) { arrastre = { x: e.clientX, y: e.clientY }; }
    function mm(e) {
      if (!arrastre || fase !== "paseo") return;
      yaw -= (e.clientX - arrastre.x) * 0.003;
      pitch = Math.max(-1.3, Math.min(1.3, pitch - (e.clientY - arrastre.y) * 0.003));
      arrastre = { x: e.clientX, y: e.clientY };
    }
    function mu() { arrastre = null; }
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku);
    window.addEventListener("pointermove", mm); window.addEventListener("pointerup", mu); // ratón y táctil
    if (c.canvas) c.canvas.addEventListener("pointerdown", md);

    function mirar() { eu.set(pitch, yaw, 0); cam.quaternion.setFromEuler(eu); cam.position.copy(pos); if (c.seguir) c.seguir(pos.x, pos.y, pos.z); }

    function bajada(dt) {
      t += dt;
      var s = Math.min(1, t / DESC), e = suave(s), k = Math.pow(1 - e, 2.2);
      var lat = OFF0 * k, alt = EYE + (ALT0 - EYE) * k;
      pos.set(-fx * lat, alt, -fz * lat);
      pitch = -1.35 + 1.45 * suave((s - 0.2) / 0.8);
      yaw = yaw0;
      var km = alt / 1000;
      c.hud.textContent = "BAJADA A LA LUNA · altura " + (km >= 10 ? Math.round(km) : km.toFixed(1)) + " km · Tierra en el cielo";
      if (s >= 1) { fase = "paseo"; pos.set(0, EYE, 0); enSuelo = true; c.hud.textContent = "LUNA · WASD andar · Mayús correr · Espacio saltar · arrastra para mirar"; }
      mirar();
    }

    function paseo(dt) {
      var sx = 0, sz = 0;
      if (teclas.KeyW || teclas.ArrowUp) sz -= 1;
      if (teclas.KeyS || teclas.ArrowDown) sz += 1;
      if (teclas.KeyA || teclas.ArrowLeft) sx -= 1;
      if (teclas.KeyD || teclas.ArrowRight) sx += 1;
      sx += joy.x; sz += joy.y;
      var v = teclas.ShiftLeft || teclas.ShiftRight ? CORRER : ANDAR, n = Math.hypot(sx, sz) || 1;
      if (sx || sz) {
        var fwd = [-Math.sin(yaw), -Math.cos(yaw)], rgt = [Math.cos(yaw), -Math.sin(yaw)];
        var dx = (fwd[0] * -sz + rgt[0] * sx) / n, dz = (fwd[1] * -sz + rgt[1] * sx) / n;
        pos.x = Math.max(-LIM, Math.min(LIM, pos.x + dx * v * dt));
        pos.z = Math.max(-LIM, Math.min(LIM, pos.z + dz * v * dt));
      }
      if (enSuelo && teclas.Space) { vy = SALTO; enSuelo = false; }
      vy -= G * dt; pos.y += vy * dt;
      var suelo = L.sueloEn(pos.x, pos.z) + EYE;
      if (pos.y <= suelo) { pos.y = suelo; vy = 0; enSuelo = true; } else enSuelo = false;
      c.hud.textContent = "LUNA · x " + pos.x.toFixed(0) + " m · z " + pos.z.toFixed(0) + " m · " + (enSuelo ? "en el suelo" : "en el aire");
      mirar();
    }

    mirar();
    return {
      update: function (dt) { dt = Math.min(dt, 0.05); if (fase === "bajada") bajada(dt); else paseo(dt); },
      ir: function (x, z) { if (fase === "paseo") { pos.x = x; pos.z = z; } }, // para pruebas: llevar al jugador a un punto
      mirarA: function (x, z, p) { yaw = Math.atan2(-(x - pos.x), -(z - pos.z)); if (p !== undefined) pitch = p; }, // para pruebas: encuadrar la nave o el suelo
      fase: function () { return fase; },
      cerrar: function () {
        window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku);
        window.removeEventListener("pointermove", mm); window.removeEventListener("pointerup", mu);
        if (c.canvas) c.canvas.removeEventListener("pointerdown", md);
      }
    };
  }
  /* Partida: la Luna dentro del juego. c = la llamada de universo.js (THREE, camera, renderer, canvas, dom, crearNave, orbita, aviso).
     Dibuja su propia escena (propioRender) y la cámara de universo no se toca mientras dura. */
  function iniciarPartida(c) {
    var THREE = c.THREE, L = window.Luna, cam = c.camera || c.camara, canvas = c.canvas || c.renderer.domElement;
    var escena = new THREE.Scene(); escena.background = new THREE.Color(0x000000);
    var luna = L.montar(THREE, escena);
    var nave = c.crearNave(2.2, true);
    if (nave.userData && nave.userData.anillo) nave.userData.anillo.removeFromParent(); // el aro de aparcamiento queda bajo el suelo
    escena.add(nave);
    // la nave se posa: su base queda sobre el punto más alto del suelo que ocupa
    nave.position.set(14, 0, 0); nave.updateMatrixWorld(true);
    var caja = new THREE.Box3().setFromObject(nave), alto = -Infinity;
    for (var dx = -1.5; dx <= 1.5; dx += 1.5) for (var dz = -1.5; dz <= 1.5; dz += 1.5) alto = Math.max(alto, L.sueloEn(14 + dx, dz));
    nave.position.y = alto - caja.min.y + 0.02;
    nave.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.geometry.type === "ConeGeometry" && o.material.transparent) o.visible = false; } if (o.isLight) o.intensity = 0; }); // llamas de motor y luces propias de la nave: apagadas en tierra
    var prev = { near: cam.near, far: cam.far, tipo: c.renderer.shadowMap.type };
    // palanca táctil: solo en pantallas táctiles
    var stick = null, joy = { x: 0, y: 0 };
    if (window.matchMedia && matchMedia("(pointer: coarse)").matches) {
      stick = document.createElement("div");
      stick.style.cssText = "position:absolute;left:16px;bottom:70px;width:132px;height:132px;border-radius:50%;background:rgba(4,9,20,.35);border:2px solid rgba(94,234,212,.45);touch-action:none;z-index:18";
      var mando = document.createElement("div");
      mando.style.cssText = "position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:rgba(94,234,212,.55)";
      stick.appendChild(mando);
      var activo = false;
      var mueve = function (e) {
        if (!activo) return;
        var r = stick.getBoundingClientRect(), dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
        var m = Math.hypot(dx, dy), k = Math.min(1, m) / (m || 1);
        joy.x = dx * k; joy.y = dy * k; mando.style.transform = "translate(" + joy.x * 40 + "px," + joy.y * 40 + "px)";
      };
      var suelta = function () { activo = false; joy.x = 0; joy.y = 0; mando.style.transform = ""; };
      stick.addEventListener("pointerdown", function (e) { activo = true; stick.setPointerCapture(e.pointerId); mueve(e); });
      stick.addEventListener("pointermove", mueve);
      stick.addEventListener("pointerup", suelta); stick.addEventListener("pointercancel", suelta);
      (c.dom && c.dom.root || document.body).appendChild(stick);
    }
    var hud = document.createElement("div");
    hud.style.cssText = "position:absolute;left:50%;bottom:46px;transform:translateX(-50%);z-index:18;pointer-events:none;padding:5px 14px;border-radius:12px;background:rgba(4,9,20,.62);border:1px solid rgba(94,234,212,.4);font:11.5px/1.45 ui-monospace,Consolas,monospace;color:#e0f2fe;white-space:nowrap";
    (c.dom && c.dom.root || document.body).appendChild(hud);
    var prevSombras = c.renderer.shadowMap.enabled;
    c.renderer.shadowMap.enabled = true; c.renderer.shadowMap.type = THREE.PCFShadowMap;
    cam.near = 0.05; cam.far = 1e9; cam.fov = 58; cam.updateProjectionMatrix();
    var v = iniciar({ THREE: THREE, camara: cam, canvas: canvas, hud: hud, seguir: luna.seguir, joy: joy });
    window.__lunaPartida = v; // gancho de pruebas (recorrido.js)
    return {
      propio: true,
      update: function (dt) { v.update(dt); },
      propioRender: function (R) {
        var w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
        if (cam.aspect !== w / h) { cam.aspect = w / h; cam.updateProjectionMatrix(); }
        R.render(escena, cam);
      },
      mandaNave: function () { return true; },
      cruzando: function () { return false; },
      fase: function () { return v.fase(); },
      accion: function () {
        if (v.fase() !== "paseo" || Math.hypot(cam.position.x - 14, cam.position.z) > 9) return null;
        return { type: "gameplay", text: "Despegar [E]", btn: "Despegar [E]", run: function () { if (c.orbita) c.orbita(); } };
      },
      cerrar: function () {
        v.cerrar(); hud.remove(); if (stick) stick.remove();
        c.renderer.shadowMap.enabled = prevSombras; c.renderer.shadowMap.type = prev.tipo;
        cam.near = prev.near; cam.far = prev.far; cam.updateProjectionMatrix();
        escena.remove(nave); // la nave es de universo.js: sus materiales y texturas no se liberan
        nave.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); // sus geometrías se crean en cada visita
        escena.traverse(function (o) {
          if (o.geometry) o.geometry.dispose();
          [].concat(o.material || []).forEach(function (m) { ["map", "normalMap"].forEach(function (k) { if (m[k]) m[k].dispose(); }); m.dispose(); });
        });
        if (luna.luz.shadow.map) luna.luz.shadow.map.dispose();
      }
    };
  }
  window.VueloLuna = { iniciar: iniciar, iniciarPartida: iniciarPartida };
})();
