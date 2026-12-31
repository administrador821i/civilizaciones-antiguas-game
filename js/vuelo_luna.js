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
    var LIM = L.LADO / 2 - 12;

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
    window.addEventListener("mousemove", mm); window.addEventListener("mouseup", mu);
    if (c.canvas) c.canvas.addEventListener("mousedown", md);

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
      fase: function () { return fase; },
      cerrar: function () {
        window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku);
        window.removeEventListener("mousemove", mm); window.removeEventListener("mouseup", mu);
        if (c.canvas) c.canvas.removeEventListener("mousedown", md);
      }
    };
  }
  window.VueloLuna = { iniciar: iniciar };
})();
