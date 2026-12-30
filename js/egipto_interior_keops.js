/* ===== EGIPTO · INTERIOR DE LA PIRÁMIDE DE KEOPS (recorrido en primera persona) =====
 * Entrada por la cara norte: pasaje descendente, cámara inferior, Gran Galería ascendente y Cámara del Rey.
 * El recorrido sigue puntos de paso con una sola cámara y sin cortes: desde donde está el jugador
 * hasta la entrada, y de ahí por dentro. Al cruzar el umbral se oculta el cuerpo exterior de Keops.
 * Tecla [I] o botón "Entrar en la pirámide" (solo en Guiza): entra; [I] o el botón en el recorrido: sale.
 * Medidas simplificadas: la forma interior respeta la envolvente de la pirámide (base 72 m, altura 48 m).
 * shortcut: geometría de cajas y luces puntuales, sin relieve de piedra ni jeroglíficos; subir a
 * GLB con texturas PBR cuando el modelo interior esté en assets/blender/egipto/.
 */
(function () {
  "use strict";

  var API = window.GameAPI;
  if (!API || !API.THREE) return;
  var THREE = API.THREE;

  var CX = -48;          // eje norte-sur de Keops
  var BASE_HALF = 36;    // media base
  var ALTURA = 48;
  var VELOCIDAD = 2.2;   // m/s dentro de la pirámide
  var VELOCIDAD_ACERCAMIENTO = 9; // m/s desde la posición actual hasta la entrada
  var OJOS = 1.6;        // altura de la cámara sobre el suelo

  function caraNorte(y) { return -BASE_HALF * (1 - y / ALTURA); }
  function smoothstep01(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  var SARCOFAGO = new THREE.Vector3(CX, 13.0, 22.5);

  // Puntos de paso del interior (suelo de cada tramo). Pendiente del pasaje ~0,5 (unos 27°, como Keops).
  var PUNTOS_INTERIOR = [
    [CX, 14.0, caraNorte(14.0) + 0.2], // 1. Entrada en la cara norte, a 14 m
    [CX, 3.0, -3.0],                   // 2. Pasaje descendente
    [CX, 3.0, 2.0],                    // 3. Cámara inferior
    [CX, 12.0, 20.0],                  // 4. Gran Galería ascendente
    [CX, 13.0, 22.5]                   // 5. Cámara del Rey
  ];

  var COLORES = { caliza: 0xd9c49a, granito: 0x9a8e7d, oscuro: 0x4a3f33 };
  var EXTERIOR_OCULTO = "Piramide_Keops";

  var estado = {
    dentro: false,
    grupo: null,
    curva: null,
    duracion: 0,
    t: 0,
    luces: [],
    ocultado: null
  };

  function materialPiedra(color) {
    return new THREE.MeshStandardMaterial({ color: color, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  }

  // Planos sin tapas: el recorrido no encuentra muros frontales en las uniones
  function plano(ancho, largo, mat) {
    return new THREE.Mesh(new THREE.PlaneGeometry(ancho, largo).rotateX(-Math.PI / 2), mat);
  }

  function paredes(marco, ancho, alto, largo, mat, conFondo) {
    var suelo = plano(ancho, largo, mat); suelo.position.y = -alto / 2;
    var techo = plano(ancho, largo, mat); techo.position.y = alto / 2; techo.rotation.x = Math.PI;
    var izq = new THREE.Mesh(new THREE.PlaneGeometry(largo, alto).rotateY(Math.PI / 2), mat);
    izq.position.x = -ancho / 2;
    var der = izq.clone(); der.position.x = ancho / 2;
    marco.add(suelo, techo, izq, der);
    if (conFondo) {
      var fondo = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), mat);
      fondo.position.z = largo / 2;
      marco.add(fondo);
    }
  }

  function tramo(grupo, a, b, ancho, alto, mat) {
    var pa = new THREE.Vector3(a[0], a[1], a[2]);
    var pb = new THREE.Vector3(b[0], b[1], b[2]);
    var marco = new THREE.Group();
    marco.position.set((pa.x + pb.x) / 2, (pa.y + pb.y) / 2 + alto / 2, (pa.z + pb.z) / 2);
    marco.lookAt(pb.x, pb.y + alto / 2, pb.z); // el eje Z sigue la pendiente real
    paredes(marco, ancho, alto, pa.distanceTo(pb), mat, false);
    grupo.add(marco);
  }

  // Cámara abierta por el lado de la Gran Galería
  function sala(grupo, centro, tam, mat) {
    var marco = new THREE.Group();
    marco.position.set(centro[0], centro[1], centro[2]);
    paredes(marco, tam[0], tam[1], tam[2], mat, true);
    grupo.add(marco);
  }

  function antorcha(grupo, x, y, z) {
    var luz = new THREE.PointLight(0xffb866, 1.4, 14, 1.6);
    luz.position.set(x, y, z);
    grupo.add(luz);
    estado.luces.push(luz);
    var bola = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd08a }));
    bola.position.set(x, y, z);
    grupo.add(bola);
  }

  function construirInterior() {
    var g = new THREE.Group();
    g.name = "Egipto_Interior_Keops";
    var caliza = materialPiedra(COLORES.caliza);
    var granito = materialPiedra(COLORES.granito);
    var oscuro = materialPiedra(COLORES.oscuro);

    // Pasaje descendente y cámara inferior
    tramo(g, PUNTOS_INTERIOR[0], PUNTOS_INTERIOR[1], 1.8, 2.6, caliza);
    tramo(g, PUNTOS_INTERIOR[1], PUNTOS_INTERIOR[2], 1.8, 2.6, caliza);
    // Gran Galería: más alta, con techo en saledizo (falsa bóveda)
    tramo(g, PUNTOS_INTERIOR[2], PUNTOS_INTERIOR[3], 2.6, 4.6, caliza);
    tramo(g, PUNTOS_INTERIOR[3], PUNTOS_INTERIOR[4], 2.6, 4.6, caliza);
    // Cámara del Rey: granito
    sala(g, [CX, 13.6, 22.5], [10.4, 4.2, 5.0], granito);
    sala(g, [CX, 11.4, 22.5], [10.4, 0.4, 5.0], oscuro); // suelo oscuro
    // Sarcófago de granito, sencillo
    sala(g, [CX, 12.2, 22.5], [2.3, 1.0, 1.0], granito);

    // Luz de ambiente cálida para que el interior se lea (solo mientras se está dentro)
    var ambiente = new THREE.AmbientLight(0xc9a878, 0.55);
    g.add(ambiente);

    // Antorchas: entrada, cámara inferior, galería y cámara
    antorcha(g, CX, 13.0, caraNorte(14.0) + 1.2);
    antorcha(g, CX, 3.6, 1.0);
    antorcha(g, CX, 9.0, 13.0);
    antorcha(g, CX, 14.5, 22.5);

    return g;
  }

  function ocultarExterior(ocultar) {
    var root = API.getCityWorldGroup && API.getCityWorldGroup();
    if (!root) return;
    if (ocultar) {
      root.traverse(function (o) {
        if (o.name === EXTERIOR_OCULTO && o.visible) { o.visible = false; estado.ocultado = o; }
      });
    } else if (estado.ocultado) {
      estado.ocultado.visible = true;
      estado.ocultado = null;
    }
  }

  // Recorrido: desde la posición actual de la cámara, a la entrada y por dentro.
  function prepararRecorrido() {
    var cam = API.cityCamera;
    var inicio = new THREE.Vector3(cam.position.x, cam.position.y, cam.position.z);
    var exteriorPaso = new THREE.Vector3(CX, 4.2, caraNorte(14.0) - 14);
    var entrada = new THREE.Vector3(CX, 14.0 + OJOS, caraNorte(14.0) + 0.2);
    var puntos = [inicio, exteriorPaso, entrada];
    for (var i = 1; i < PUNTOS_INTERIOR.length; i++) {
      var p = PUNTOS_INTERIOR[i];
      puntos.push(new THREE.Vector3(p[0], p[1] + OJOS, p[2]));
    }
    estado.curva = new THREE.CatmullRomCurve3(puntos, false, "centripetal");
    // Tiempo: aproximación a la pirámide rápida y recorrido interior a paso humano (cuerdas como longitud)
    var total = 0, hastaEntrada = 0;
    for (var k = 1; k < puntos.length; k++) {
      var d = puntos[k].distanceTo(puntos[k - 1]);
      total += d;
      if (k <= 2) hastaEntrada += d;
    }
    estado.longitud = total;
    estado.aEntrada = hastaEntrada;
    estado.tEntrada = hastaEntrada / VELOCIDAD_ACERCAMIENTO;
    estado.umbral = hastaEntrada / total;
    estado.duracion = estado.tEntrada + (total - hastaEntrada) / VELOCIDAD;
    estado.t = 0;
  }

  function esEgipto() {
    var civ = API.getActiveCiv && API.getActiveCiv();
    return !!(civ && civ.id === "egypt");
  }

  function entrar() {
    if (estado.dentro || !API.cityCamera || !esEgipto()) return;
    if (window.EgyptPilot && window.EgyptPilot.stopCamera) window.EgyptPilot.stopCamera();
    var root = API.getCityWorldGroup && API.getCityWorldGroup();
    if (!root) return;
    if (!estado.grupo) estado.grupo = construirInterior();
    root.add(estado.grupo);
    prepararRecorrido();
    estado.dentro = true;
    if (API.setCityPlayMode) API.setCityPlayMode("fly");
    actualizarBoton();
  }

  function salir() {
    if (!estado.dentro) return;
    estado.dentro = false;
    ocultarExterior(false);
    if (estado.grupo && estado.grupo.parent) estado.grupo.parent.remove(estado.grupo);
    estado.curva = null;
    actualizarBoton();
  }

  // Segundos → fracción de la curva: primero el acercamiento, luego el paso por dentro.
  function fraccionEn(t) {
    var s = t <= estado.tEntrada
      ? t * VELOCIDAD_ACERCAMIENTO
      : estado.aEntrada + (t - estado.tEntrada) * VELOCIDAD;
    return Math.min(s / estado.longitud, 1);
  }

  // Umbral: el cuerpo exterior se oculta cuando la cámara ya está dentro del pasaje.
  function aplicarCamara(u) {
    var cam = API.cityCamera;
    var p = estado.curva.getPointAt(u);
    var mira = estado.curva.getPointAt(Math.min(u + 0.04, 1));
    if (mira.distanceTo(p) < 0.01) mira.set(p.x, p.y, p.z - 1);
    // Al llegar a la cámara, la mirada se asienta sobre el sarcófago
    var fin = smoothstep01((u - 0.9) / 0.1);
    if (fin > 0) mira.lerp(SARCOFAGO, fin);
    cam.position.copy(p);
    cam.lookAt(mira);
    if (API.playerState) {
      API.playerState.x = p.x;
      API.playerState.y = p.y - OJOS;
      API.playerState.z = p.z;
      var e = new THREE.Euler().setFromQuaternion(cam.quaternion, "YXZ");
      API.playerState.yaw = e.y;
      API.playerState.pitch = Math.max(-1.35, Math.min(1.35, e.x));
    }
    // Ocultar el cuerpo exterior al pasar la entrada (fracción de la curva)
    if (!estado.ocultado && u >= estado.umbral) ocultarExterior(true);
  }

  function actualizarBoton() {
    var b = document.getElementById("keops-interior-btn");
    if (!b) return;
    b.textContent = estado.dentro ? "Salir de la pirámide [I]" : "Entrar en la pirámide [I]";
  }

  function crearBoton() {
    if (document.getElementById("keops-interior-btn")) return;
    var b = document.createElement("button");
    b.id = "keops-interior-btn";
    b.type = "button";
    b.style.cssText = "position:fixed;right:18px;bottom:18px;z-index:50;display:none;padding:10px 14px;border:1px solid #d9c49a;background:rgba(30,24,16,.75);color:#f3e7c9;border-radius:6px;font:600 14px system-ui,sans-serif;cursor:pointer;";
    b.addEventListener("click", function () { if (estado.dentro) salir(); else entrar(); });
    document.body.appendChild(b);
    actualizarBoton();
  }

  function mostrarBoton(visible) {
    crearBoton();
    document.getElementById("keops-interior-btn").style.display = visible ? "block" : "none";
  }

  if (API.on) {
    API.on("onCityEnter", function (civ) {
      // enterCity() reconstruye el mundo sin pasar por onCityExit: se limpia todo aquí
      estado.dentro = false;
      estado.curva = null;
      estado.grupo = null;
      estado.ocultado = null;
      estado.luces = [];
      mostrarBoton(!!(civ && civ.id === "egypt"));
    });

    API.on("onCityExit", function () {
      salir();
      mostrarBoton(false);
    });

    API.on("onTick", function (dt) {
      if (!estado.dentro || !estado.curva || API.paused) return;
      estado.t += dt;
      aplicarCamara(fraccionEn(estado.t));
      // Luz de antorchas: leve parpadeo
      var pulso = 1 + 0.06 * Math.sin(estado.t * 9.1);
      for (var i = 0; i < estado.luces.length; i++) estado.luces[i].intensity = 1.4 * pulso;
    });
  }

  // Solo I: Esc ya abre el menú de pausa de la ciudad
  window.addEventListener("keydown", function (e) {
    if ((e.key || "").toLowerCase() !== "i" || e.repeat) return;
    if (estado.dentro) salir(); else entrar();
  });

  window.EgyptKeopsInterior = {
    entrar: entrar,
    salir: salir,
    estado: function () { return { dentro: estado.dentro, t: estado.t, duracion: estado.duracion, umbral: estado.umbral }; },
    // Para revisar un punto del recorrido: salta al segundo indicado (solo si está dentro)
    irA: function (t) { if (estado.dentro) { estado.t = t; aplicarCamara(fraccionEn(t)); } }
  };
})();
