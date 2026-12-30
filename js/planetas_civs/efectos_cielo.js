/**
 * Efectos de cielo compartidos por los planetas: nubes en movimiento que dan la vuelta al jugador y se funden
 * en el horizonte. Es la versión parametrizada de crearNubes (gliese_trozo.js), que no se exporta. Se usa solo
 * si no existe window.EfectosVDB (las nubes volumétricas de ese módulo las sustituyen).
 */
(function () {
  "use strict";
  // semilla fija: cada planeta reparte sus nubes igual en cada visita
  function semilla(s) { return function () { var t = s += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function suave(a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  var VERT = "attribute vec4 aN; attribute vec3 aC; varying vec2 vU; varying vec3 vP; varying float vF;\n" +
    "void main(){ vec3 f=normalize(cameraPosition-aN.xyz), r=normalize(cross(vec3(0.,1.,0.),f)), u=cross(f,r);\n" +
    " vP=aN.xyz+(r*position.x+u*position.y)*aN.w; vec2 q=uv; if(aC.y>.5) q.x=1.-q.x;\n" +
    " vU=(q*vec2(.98,.96)+vec2(.01,.02)+vec2(mod(aC.x,2.),floor(aC.x*.5)))*.5; vF=aC.z;\n" +
    " gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }";
  var FRAG = "uniform sampler2D tC; uniform vec3 uSolDir, uTinte; uniform float uOpa; varying vec2 vU; varying vec3 vP; varying float vF;\n" +
    "void main(){ vec4 t=texture2D(tC,vU); vec3 d=vP-cameraPosition; float D=length(d), c=max(dot(d/D,uSolDir),0.);\n" +
    " float a=t.a*vF*smoothstep(8.,90.,D)*uOpa; if(a<.004) discard;\n" +
    " vec3 k=t.rgb*mix(vec3(1.02,1.,.98),vec3(1.30,.96,.66),pow(c,2.))*uTinte;\n" +
    " k+=vec3(1.2,.68,.32)*pow(c,10.)*(1.-t.a)*1.6*uOpa;\n" +
    " k=mix(k,mix(vec3(.50,.58,.58),vec3(1.05,.72,.44),pow(c,3.)),1.-exp(-D*.00062));\n" +
    " gl_FragColor=vec4(k,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}";

  /** o: { textura, n, radio, y0, y1, vel, sol (Vector3 que el planeta actualiza), semilla } */
  function nubes(THREE, o) {
    o = o || {};
    var N = o.n || 26, R = semilla(o.semilla || 77), rad = o.radio || 1300, y0 = o.y0 || 305, y1 = o.y1 || 415, vel = o.vel == null ? 1 : o.vel, L = [];
    var base = new THREE.PlaneGeometry(1, 0.5), g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.setAttribute("position", base.attributes.position); g.setAttribute("uv", base.attributes.uv);
    for (var i = 0; i < N; i++) L.push({ x: (R() - 0.5) * 2 * rad, z: (R() - 0.5) * 2 * rad, y: y0 + R() * (y1 - y0), t: 190 + R() * 230, c: Math.floor(R() * 4), v: R() < 0.5 ? 0 : 1, w: 6.5 + R() * 4 });
    var A = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
    g.setAttribute("aN", A); g.setAttribute("aC", B); g.instanceCount = N;
    var mat = new THREE.ShaderMaterial({
      uniforms: { tC: { value: o.textura }, uSolDir: { value: o.sol || new THREE.Vector3(0, 1, 0) }, uTinte: { value: new THREE.Color(1, 1, 1) }, uOpa: { value: 0.5 } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false
    });
    var m = new THREE.Mesh(g, mat);
    m.frustumCulled = false; m.renderOrder = 4; m.name = "efecto_nubes";
    var activas = N;
    // las nubes se reordenan lejos->cerca cada cuadro; las más lejanas se apagan si hay menos activas
    m.userData.mover = function (dt, cam) {
      L.forEach(function (n) {
        n.x += n.w * dt * vel; if (n.x - cam.position.x > rad) n.x -= 2 * rad; else if (n.x - cam.position.x < -rad) n.x += 2 * rad;
        if (n.z - cam.position.z > rad) n.z -= 2 * rad; else if (n.z - cam.position.z < -rad) n.z += 2 * rad;
        n.d = Math.hypot(n.x - cam.position.x, n.y - cam.position.y, n.z - cam.position.z);
      });
      L.sort(function (a, b) { return b.d - a.d; }).forEach(function (n, i) {
        var b = Math.max(Math.abs(n.x - cam.position.x), Math.abs(n.z - cam.position.z));
        var visible = i >= N - activas ? 1 : 0; // el salto de un lado al otro ocurre ya desvanecido
        A.setXYZW(i, n.x, n.y, n.z, n.t); B.setXYZ(i, n.c, n.v, visible * (1 - suave(rad * 0.8, rad, b)));
      });
      A.needsUpdate = B.needsUpdate = true;
    };
    /** fija cuántas nubes se ven, su opacidad y su tinte (el planeta lo llama con su hora y su clima) */
    m.userData.fijar = function (f) {
      if (f.opacidad != null) mat.uniforms.uOpa.value = f.opacidad;
      if (f.tinte) mat.uniforms.uTinte.value.copy(f.tinte);
      if (f.n != null) activas = Math.max(0, Math.min(N, Math.round(f.n)));
    };
    return m;
  }

  window.EfectosCielo = { nubes: nubes };
})();
