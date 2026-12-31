/* Interior del Gran Templo de Poseidón, a escala de la ciudad: usa el mismo GLB de la Atlántida (templo_poseidon_lod0).
 * El recorrido sale de la acrópolis, cruza el pórtico entre columnas y llega al centro bajo la cúpula.
 * x: este (+) a oeste (-); z: sur (+) a norte (-); y = 0: nivel del mar. */
(function () {
  "use strict";
  if (!window.Interiores) return;

  var SUELO = 3.4;                                   // estilóbato interior: columnas de 3,4 a 14,4 m

  function construir(k) {
    var T = k.THREE, escena = k.escena, lamparas = [], llamas = [];

    // Cielo y mar: sin nubes, luz de mediodía en el Egeo
    var cielo = new T.Mesh(new T.SphereGeometry(400, 24, 12), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false,
      vertexShader: "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: "varying vec3 d;void main(){float h=max(d.y,0.);vec3 c=mix(vec3(.80,.90,.96),vec3(.22,.50,.82),pow(h,.45));if(d.y<0.)c=vec3(.10,.45,.55);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
    escena.add(cielo);
    var mar = new T.Mesh(new T.CircleGeometry(380, 64), new T.MeshStandardMaterial({ color: 0x1b9fb0, roughness: 0.2, metalness: 0.05 }));
    mar.rotation.x = -Math.PI / 2; mar.position.y = 0; escena.add(mar);
    var acropolis = new T.Mesh(new T.CylinderGeometry(24, 24.5, 2.4, 48), new T.MeshStandardMaterial({ color: 0x8fae6a, roughness: 0.9 }));
    acropolis.position.y = 1.2; escena.add(acropolis);

    escena.add(new T.AmbientLight(0xfff2e0, 0.9));
    var sol = new T.DirectionalLight(0xfff1d8, 2.2); sol.position.set(-120, 170, 60); escena.add(sol);

    // El templo: el GLB de la ciudad tal cual, con las dos caras de cada pieza visibles (la cúpula se ve por dentro)
    var espera = new Promise(function (listo) {
      new T.GLTFLoader(k.carga).load("assets/blender/atlantis/templo_poseidon_lod0.glb", function (g) {
        g.scene.traverse(function (o) {
          if (!o.isMesh) return;
          [].concat(o.material).forEach(function (m) { m.side = T.DoubleSide; });
        });
        escena.add(g.scene); listo();
      }, undefined, function (e) { console.warn("[templo] GLB", e); listo(); });
    });

    // Luz del día por la linterna y lámparas de aceite junto al centro
    lamparas.push({ p: [0, 20, 0], i: 4, r: 30, c: 0xfff0d6 });
    lamparas.push({ p: [2.2, 4.6, 0], i: 3, r: 12, c: 0xffc690 }, { p: [-2.2, 4.6, 0], i: 3, r: 12, c: 0xffc690 });
    lamparas.push({ p: [0, 4.6, 2.2], i: 3, r: 12, c: 0xffc690 }, { p: [0, 4.6, -2.2], i: 3, r: 12, c: 0xffc690 });
    llamas.push(k.llama(1.6, SUELO + 0.1, 0, 0.9), k.llama(-1.6, SUELO + 0.1, 0, 0.9));
    llamas.forEach(function (f) { escena.add(f); });

    return {
      lamparas: lamparas, llamas: llamas, espera: espera, exposicion: 1.0,
      cerrar: function () {}
    };
  }

  window.Interiores.registrar({
    id: "templo_poseidon", civ: "atlantis", nombre: "Templo de Poseidón",
    monumentos: ["Gran Templo de Poseidón y Clito"], paso: 2.4, construir: construir,
    puntos: [
      { p: [22.5, 2.4, 2.5], mira: [0, 7, 2.5], nombre: "La acrópolis", texto: "Una isla de 48 metros de diámetro en medio de los anillos de agua. El templo se levanta sobre tres gradas de piedra blanca, negra y roja." },
      { p: [16.5, 2.3, 2.5] },
      { p: [13.6, SUELO, 2.5], mira: [0, 8, 2.5], nombre: "El pórtico", texto: "Dieciséis columnas de mármol de 11 metros, con capiteles de oricalco, rodean la cella. Entre ellas queda un paso libre hacia el interior." },
      { p: [9.5, SUELO, 1.0] },
      { p: [5.8, SUELO, 0.6], mira: [-6, 6, -6], nombre: "Los recintos de oricalco", texto: "Cuatro recintos de oricalco ocupan los ángulos de la sala. El metal brilla como fuego, y por eso la ciudad lo usaba en sus murallas y torres." },
      { p: [0, SUELO, 0], mira: [0, 14, 0], nombre: "El centro, bajo la cúpula", texto: "Sobre la cabeza, la cúpula de marfil y oro. La linterna de turquesa, a unos 24 metros, remata el techo. La gran estatua de Poseidón estaba frente al templo, no dentro." },
      { p: [-6, SUELO, 0.2] },
      { p: [-11, SUELO, 2.5], mira: [-20, 6, 2.5], nombre: "Hacia el puerto", texto: "Desde aquí se ven los puentes sobre el canal y los barcos de la flota atlante dando vueltas por los anillos." },
      { p: [-22, 2.4, 2.5], mira: [-40, 4, 2.5] }
    ]
  });
})();
