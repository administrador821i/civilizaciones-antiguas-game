/* Atlántida por el agua: el recorrido sale de la orilla y sigue nadando (tramos con agua: true).
 * canal_atlante: cruza el primer canal bajo el puente real hasta el primer anillo de tierra.
 * mar_atlante: sale por el anillo exterior y nada hasta el mar abierto.
 * y = 0: superficie del agua. Los puntos con agua llevan ojo bajo (la cabeza sobre el agua). */
(function () {
  "use strict";
  if (!window.Interiores) return;

  var NADO = { agua: true, ojo: 0.6 };
  var TIERRA = 0x8fae6a, ARENA = 0xd8c7a6;

  function ola(x, z, t) { return Math.sin(x * 0.11 + t * 1.3) * 0.12 + Math.cos(z * 0.09 + t * 0.9) * 0.1; }
  // Mar abierto: tres trenes de onda en direcciones distintas, con más altura y periodo más largo cerca del fondo
  function olaMar(x, z, t) {
    return Math.sin(x * 0.07 + z * 0.05 + t * 1.2) * 0.22 + Math.sin(-x * 0.05 + z * 0.11 + t * 1.7 + 1.0) * 0.12 + Math.sin(x * 0.19 + z * 0.13 + t * 2.6) * 0.05;
  }

  function base(k) {
    var T = k.THREE, escena = k.escena;
    escena.add(new T.AmbientLight(0xe8f6ff, 0.8));
    var sol = new T.DirectionalLight(0xfff4e0, 2.4); sol.position.set(-90, 160, 60); escena.add(sol);
    escena.fog = new T.FogExp2(0x1f8fa0, 0);
    var cielo = new T.Mesh(new T.SphereGeometry(400, 24, 12), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false,
      vertexShader: "varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: "varying vec3 d;void main(){float h=max(d.y,0.);vec3 c=mix(vec3(.80,.90,.96),vec3(.22,.50,.82),pow(h,.45));gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
    escena.add(cielo);
    return { T: T, escena: escena, cielo: cielo };
  }

  function agua(T, escena, tam, segmentos) { // superficie que ondula; sin ondas dentro del canal
    var g = new T.PlaneGeometry(tam, tam, segmentos, segmentos); g.rotateX(-Math.PI / 2);
    var m = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0x1ab3c4, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.86 }));
    escena.add(m);
    return m;
  }

  function ondear(m, t, f) { // f(x, z, t) -> altura; sin f, la superficie queda plana
    var p = m.geometry.attributes.position, o = m.userData.base || (m.userData.base = p.array.slice());
    for (var i = 0; i < p.count; i++) p.setY(i, f ? f(o[i * 3], o[i * 3 + 2], t) : 0);
    p.needsUpdate = true; m.geometry.computeVertexNormals();
  }

  // Gerstner: tres trenes con longitud de onda >= 18 m, que la malla de 7,5 m resuelve. Devuelve [dx, dy, dz].
  var ONDAS = [[60, 0.5, 1, 0.3], [28, 0.22, 0.6, -0.8], [18, 0.08, -0.3, 1]].map(function (w) {
    var k = 2 * Math.PI / w[0], n = Math.hypot(w[2], w[3]);
    return { k: k, a: w[1], dx: w[2] / n, dz: w[3] / n, q: 0.35 / (k * w[1] * 3), om: Math.sqrt(9.8 * k) };
  });
  function desplaza(x, z, t, out) {
    out[0] = out[1] = out[2] = 0;
    for (var j = 0; j < ONDAS.length; j++) {
      var w = ONDAS[j], f = w.k * (w.dx * x + w.dz * z) - w.om * t;
      out[0] += w.q * w.a * w.dx * Math.cos(f); out[1] += w.a * Math.sin(f); out[2] += w.q * w.a * w.dz * Math.cos(f);
    }
    return out;
  }
  function gerstner(m, t) {
    var p = m.geometry.attributes.position, o = m.userData.base || (m.userData.base = p.array.slice()), d = [0, 0, 0];
    for (var i = 0; i < p.count; i++) {
      desplaza(o[i * 3], o[i * 3 + 2], t, d);
      p.setXYZ(i, o[i * 3] + d[0], d[1], o[i * 3 + 2] + d[2]);
    }
    p.needsUpdate = true; m.geometry.computeVertexNormals();
  }

  function tramoTierra(T, escena, rIn, rOut, alto, mat) { // anillo de tierra: tapa y dos caras
    var tapa = new T.Mesh(new T.RingGeometry(rIn, rOut, 96), mat);
    tapa.rotation.x = -Math.PI / 2; tapa.position.y = alto; escena.add(tapa);
    [rIn, rOut].forEach(function (r) {
      var c = new T.Mesh(new T.CylinderGeometry(r, r, alto, 96, 1, true), new T.MeshStandardMaterial({ color: ARENA, roughness: 0.9, side: T.DoubleSide }));
      c.position.y = alto / 2; escena.add(c);
    });
  }

  function canal(k) {
    var b = base(k), T = b.T, escena = b.escena, aguaCanal = agua(T, escena, 500, 2), puente = null;
    var tierra = new T.MeshStandardMaterial({ color: TIERRA, roughness: 0.9 });
    var isla = new T.Mesh(new T.CylinderGeometry(24, 24.5, 2.4, 64), tierra); isla.position.y = 1.2; escena.add(isla);
    tramoTierra(T, escena, 34, 46, 1.8, new T.MeshStandardMaterial({ color: 0xb8a88a, roughness: 0.85 }));
    var espera = new Promise(function (listo) {
      new T.GLTFLoader(k.carga).load("assets/blender/atlantis/puente_atlante_lod0.glb", function (g) {
        g.scene.traverse(function (o) { if (o.isMesh) [].concat(o.material).forEach(function (m) { m.side = T.DoubleSide; }); });
        g.scene.position.set(33, 0, 0); escena.add(g.scene); puente = g.scene; listo();
      }, undefined, function (e) { console.warn("[canal] puente", e); listo(); });
    });
    return {
      lamparas: [], llamas: [], espera: espera, exposicion: 1.0,
      tick: function (dt, t, cam, m) {
        ondear(aguaCanal, t, null);
        escena.fog.density = m.agua ? 0.06 : 0;
        if (m.agua) cam.position.y += ola(m.x, m.z, t) * 0.5;
      }
    };
  }

  function mar(k) {
    var b = base(k), T = b.T, escena = b.escena, oceano = agua(T, escena, 1200, 160), uTiempo = { value: 0 };
    // Rizado fino sin más vértices: normales que se mueven en el fragmento sobre la posición en el mundo
    oceano.material.onBeforeCompile = function (s) {
      s.uniforms.uTiempo = uTiempo;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vWp;\nvarying float vAlt;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xz; vAlt = transformed.y;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vWp;\nvarying float vAlt;\nuniform float uTiempo;")
        .replace("#include <color_fragment>", "#include <color_fragment>\n{ float r = sin(vWp.x * 0.9 + uTiempo * 0.4) * sin(vWp.y * 1.1 - uTiempo * 0.3) * 0.5 + 0.5; float esp = smoothstep(0.42, 0.6, vAlt + (r - 0.5) * 0.12); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.97, 1.0), esp * 0.55); }")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n{ vec2 p = vWp; float a = sin(p.x * 0.9 + p.y * 0.35 + uTiempo * 1.6), b = sin(p.y * 1.2 - p.x * 0.4 + uTiempo * 2.1), c = sin((p.x + p.y) * 2.3 + uTiempo * 3.1); normal = normalize(normal + vec3(a * 0.14 + c * 0.05, 0.0, b * 0.14 - c * 0.05)); }");
    };
    var tierra = new T.MeshStandardMaterial({ color: TIERRA, roughness: 0.9 });
    var forma = new T.Shape(); forma.absarc(0, 0, 88, 0, Math.PI * 2, false);
    var hueco = new T.Path(); hueco.absarc(0, 0, 70, 0, Math.PI * 2, true); forma.holes.push(hueco);
    var geoAnillo = new T.ExtrudeGeometry(forma, { depth: 1.8, bevelEnabled: false, curveSegments: 128 }); geoAnillo.rotateX(-Math.PI / 2);
    escena.add(new T.Mesh(geoAnillo, tierra)); // anillo de tierra: dentro de r70 queda el agua de la ciudad
    return {
      lamparas: [], llamas: [], espera: Promise.resolve(), exposicion: 1.0,
      tick: function (dt, t, cam, m) {
        gerstner(oceano, t); uTiempo.value = t;
        escena.fog.density = m.agua ? 0.004 : 0;
        if (m.agua) cam.position.y += desplaza(m.x, m.z, t, [0, 0, 0])[1] * 0.6;
      }
    };
  }

  window.Interiores.registrar({
    id: "canal_atlante", civ: "atlantis", nombre: "Canal de los anillos", monumentos: ["Anillos Concéntricos y Puentes"], paso: 1.6, construir: canal,
    puntos: [
      { p: [22, 2.4, 2.5], mira: [30, 1, 2.5], nombre: "La orilla de la acrópolis", texto: "Desde la isla central, el primer canal de agua tiene unos 10 metros de ancho. Para llegar al anillo de tierra hay que cruzarlo a nado." },
      { p: [25.5, 0, 2.5], ojo: 0.6, agua: true },
      { p: [30, 0, 2.5], ojo: 0.6, agua: true, mira: [33, 2, 2.5], nombre: "Bajo el puente", texto: "El arco del puente real pasa por encima del canal. Desde el agua se ven las pilas de bronce y los faroles de turquesa sobre el tablero." },
      { p: [38, 0, 2.5], ojo: 0.6, agua: true },
      { p: [43.5, 1.8, 2.5], mira: [60, 2.5, 2.5], nombre: "El anillo de plata", texto: "Al otro lado, el primer anillo de tierra: adoquines y casas con pórticos. Desde aquí se sigue hacia el puerto." }
    ]
  });

  window.Interiores.registrar({
    id: "mar_atlante", civ: "atlantis", nombre: "Mar exterior", monumentos: [], paso: 1.8, construir: mar,
    puntos: [
      { p: [79, 1.8, 0], mira: [90, 1, 0], nombre: "El anillo exterior", texto: "El último anillo de la ciudad. Más allá empieza el mar abierto que Platón describe navegable, con islas al otro lado." },
      { p: [86, 0, 0], ojo: 0.6, agua: true },
      { p: [102, 0, 0], ojo: 0.6, agua: true, mira: [140, 0.5, 0], nombre: "El mar abierto", texto: "Olas bajas y agua turquesa. La ciudad queda a la espalda, y el relato dice que se hundió en un solo día y una sola noche." },
      { p: [130, 0, 0], ojo: 0.6, agua: true, mira: [200, 0.5, 0], nombre: "Hacia el Atlántico", texto: "El fondo se pierde en el azul. Aquí termina el recorrido." }
    ]
  });
})();
