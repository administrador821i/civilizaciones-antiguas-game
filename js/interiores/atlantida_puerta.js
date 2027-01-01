/* Puerta de oricalco de la Atlántida: el paso de la muralla de plata y estaño (anillo medio, R ≈ 55) entre dos torres gemelas.
 * Se recorre a pie desde dentro del anillo hasta el borde del canal. Mismo marco que la ciudad: y = 0 es el nivel de la tierra.
 * x: este (+) a oeste (-); z: sur (+) a norte (-). */
(function () {
  "use strict";
  if (!window.Interiores) return;

  var MURO_C = 54.5;  // centro del paso en z (m); la portada del GLB mide unos 21 m de muro a cada lado

  // Entorno de reflejos: cielo claro arriba, horizonte cálido y suelo oscuro. Da brillo al metal sin cargar texturas.
  function entorno(T) {
    var c = document.createElement("canvas"); c.width = 512; c.height = 256;
    var g = c.getContext("2d"), r = g.createLinearGradient(0, 0, 0, 256);
    r.addColorStop(0, "#dfeefa"); r.addColorStop(0.48, "#ffe2b8"); r.addColorStop(0.52, "#8a6a4a"); r.addColorStop(1, "#2a2118");
    g.fillStyle = r; g.fillRect(0, 0, 512, 256);
    g.fillStyle = "rgba(255,255,255,.9)"; g.fillRect(90, 60, 40, 60); g.fillRect(330, 40, 24, 90); // destellos
    var t = new T.CanvasTexture(c); t.mapping = T.EquirectangularReflectionMapping; t.colorSpace = T.SRGBColorSpace;
    return t;
  }

  // Fondo: cielo de atardecer con el anillo exterior de la ciudad al fondo
  function cielo(T) {
    var c = document.createElement("canvas"); c.width = 4; c.height = 256;
    var g = c.getContext("2d"), r = g.createLinearGradient(0, 0, 0, 256);
    r.addColorStop(0, "#5f9fc8"); r.addColorStop(0.6, "#bfe0ee"); r.addColorStop(1, "#f2dcb0");
    g.fillStyle = r; g.fillRect(0, 0, 4, 256);
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    return t;
  }

  function construir(k) {
    var T = k.THREE, escena = k.escena;
    var cal = new k.Acopio(2.4), ciudad = new k.Acopio(3);
    var env = entorno(T);
    escena.background = cielo(T);
    escena.add(new T.HemisphereLight(0xdcecff, 0x8a6a4a, 0.6));
    escena.add(new T.AmbientLight(0xffffff, 0.8));
    var sol = new T.DirectionalLight(0xfff0d0, 1.4); sol.position.set(-30, 60, 40); escena.add(sol);

    // Anillo de tierra (suelo a y = 0). La portada, el muro de plata y las columnas vienen del GLB de Blender.
    cal.caja(-18, 18, -0.6, 0, 38, 62, 0.9);
    escena.add(cal.malla(k.piedra("caliza")));

    // Portada: el GLB tal cual, con el paso a lo largo de z y su centro en el paso (z = 54.5)
    var espera = new Promise(function (listo) {
      new T.GLTFLoader(k.carga).load("assets/blender/atlantis/puerta_oricalco_lod0.glb", function (g) {
        g.scene.position.set(0, 0, MURO_C);
        // Los metales del GLB necesitan reflejos para no salir negros; el resto de materiales queda tal cual
        g.scene.traverse(function (o) {
          if (!o.isMesh) return;
          [].concat(o.material).forEach(function (m) {
            if (m.metalness > 0.5) { m.envMap = env; m.envMapIntensity = 1.2; m.needsUpdate = true; }
          });
        });
        escena.add(g.scene); listo();
      }, undefined, function (e) { console.warn("[puerta] GLB", e); listo(); });
    });

    // Canal: agua al otro lado del paso y el anillo siguiente, más lejos
    var agua = new T.MeshStandardMaterial({ color: 0x0f5a70, metalness: 0.1, roughness: 0.12, envMap: env, envMapIntensity: 0.35, transparent: true, opacity: 0.92 });
    var canal = new T.Mesh(new T.PlaneGeometry(90, 70), agua);
    canal.rotation.x = -Math.PI / 2; canal.position.set(0, -0.6, 97); escena.add(canal);
    for (var i = -6; i <= 6; i++) {
      var h = 6 + ((i * 7) % 5) * 3;
      ciudad.caja(i * 9 - 3, i * 9 + 3, -0.6, h, 118, 126, 1.0);
    }
    escena.add(ciudad.malla(k.piedra("travertino")));

    return { lamparas: [{ p: [0, 4.0, 54], i: 6, r: 18, c: 0xffc690 }, { p: [0, 3.0, 46], i: 3, r: 12, c: 0xffe2b0 }], espera: espera };
  }

  window.Interiores.registrar({
    id: "puerta_oricalco", civ: "atlantis", nombre: "Puerta de oricalco", monumentos: ["Torres y Puertas de Oricalco"], paso: 2.0, construir: construir,
    puntos: [
      { p: [0, 0, 43], mira: [0, 2, 60], nombre: "El anillo de plata", texto: "Dentro del muro de plata y estaño, el paseo de ronda queda a la altura de la tierra, a nivel del mar." },
      { p: [0, 0, 50] },
      { p: [0, 0, 55.2], mira: [0, 3.5, 62], nombre: "La puerta de oricalco", texto: "Dos torres de granito flanquean el paso de quince metros. Sus remates de cobre reflejan la luz del sol." },
      { p: [0, 0, 58.5], mira: [0, 1.5, 80], nombre: "Hacia el canal", texto: "Más allá del paso se ve el agua del canal y, al otro lado, el siguiente anillo de edificios." }
    ]
  });
})();
