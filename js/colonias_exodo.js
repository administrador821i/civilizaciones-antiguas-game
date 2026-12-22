/* Colonias fundadas en la partida (Tierra-Civilizaciones-Antiguas-3D.html?partida), dibujadas en Mundos-Habitables.html.
   Script clásico: usa el THREE global de three.min.js. */
(function () {
  "use strict";

  var RADIO = 4;
  var MUNDOS = {
    marte: { x: -14, nombre: "Marte", color: 0xb5623c, cupula: 0x38bdf8, modelo: "Era2_Zigurat" },
    venus: { x: 0, nombre: "Venus", color: 0xd9b36c, cupula: 0xfbbf24, modelo: "Era4_Observatorio" },
    luna: { x: 14, nombre: "Luna", color: 0x9a9a9a, cupula: 0xa78bfa, modelo: "Era1_Monolito" }
  };

  function leerColonias() {
    try {
      var lista = JSON.parse(localStorage.getItem("civilizaciones_exodo_v1") || "[]");
      return lista.filter(function (c) {
        return c && Object.prototype.hasOwnProperty.call(MUNDOS, c.planeta) &&
          Number.isFinite(c.lat) && Number.isFinite(c.lon) && typeof c.civilizacion === "string";
      });
    } catch (_) {
      return [];
    }
  }

  function crearCupula(color) {
    return new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: new THREE.Color(color) } },
        vertexShader: "varying vec3 vN; varying vec3 vP; void main(){ vec4 p=modelViewMatrix*vec4(position,1.0); vP=-p.xyz; vN=normalMatrix*normal; gl_Position=projectionMatrix*p; }",
        fragmentShader: "uniform vec3 uColor; varying vec3 vN; varying vec3 vP; void main(){ float b=pow(1.0-abs(dot(normalize(vN),normalize(vP))),2.2); gl_FragColor=vec4(uColor,0.12+b*0.72); }"
      })
    );
  }

  // Sustituye la esfera lisa por el planeta de Blender (sin servidor local se queda la esfera).
  function cargarPlaneta(clave, esfera) {
    new THREE.GLTFLoader().load("assets/planetas/" + clave + ".glb", function (gltf) {
      var malla;
      gltf.scene.traverse(function (n) { if (n.isMesh && !malla) malla = n; });
      malla.geometry.computeBoundingSphere();
      malla.position.set(0, 0, 0);
      malla.quaternion.identity();
      malla.scale.setScalar(RADIO / malla.geometry.boundingSphere.radius);
      esfera.parent.add(malla);
      esfera.removeFromParent();
    }, undefined, function () {});
  }

  /* Devuelve { grupo, total } o null si la partida no ha fundado ninguna colonia. */
  window.crearColoniasExodo = function (etiqueta) {
    var colonias = leerColonias();
    if (!colonias.length) return null;

    var grupo = new THREE.Group(), planetas = {}, bases = [];
    colonias.forEach(function (c) {
      var mundo = MUNDOS[c.planeta], planeta = planetas[c.planeta];
      if (!planeta) {
        planeta = planetas[c.planeta] = new THREE.Group();
        planeta.position.x = mundo.x;
        var esfera = new THREE.Mesh(
          new THREE.SphereGeometry(RADIO, 48, 32),
          new THREE.MeshStandardMaterial({ color: mundo.color, roughness: 1 })
        );
        planeta.add(esfera);
        cargarPlaneta(c.planeta, esfera);
        var rotulo = etiqueta(mundo.nombre + " · " + c.civilizacion);
        rotulo.position.set(mundo.x, RADIO + 2.6, 0);
        grupo.add(planeta, rotulo);
      }
      var phi = (90 - c.lat) * Math.PI / 180, theta = (c.lon + 180) * Math.PI / 180;
      var normal = new THREE.Vector3(-Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta));
      var base = new THREE.Group();
      base.position.copy(normal).multiplyScalar(RADIO);
      base.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
      base.add(crearCupula(mundo.cupula));
      base.userData.modelo = mundo.modelo;
      planeta.add(base);
      bases.push(base);
    });

    new THREE.GLTFLoader().load("assets/monumentos/civilizaciones_modulares.glb", function (gltf) {
      bases.forEach(function (base) {
        var monumento = gltf.scene.getObjectByName(base.userData.modelo).clone();
        monumento.scale.setScalar(0.4);
        base.add(monumento);
      });
    }, undefined, function () {});

    return { grupo: grupo, total: colonias.length };
  };
})();
