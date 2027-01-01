/**
 * Llegada pilotada a un planeta: cruce de la atmósfera, vuelo libre, aterrizaje o choque, y salida a pie.
 * universo.js crea un vuelo por visita y le cede cada fotograma mientras la nave manda.
 *
 * Cada planeta se da de alta en PLANETAS y su mundo ofrece (en userData de su grupo):
 *   listo(), fallo(), avance() (0 a 1), altura(x,z), agua, hondo(x,z) (>0 en el agua), libre(x,z), choque(x,y,z) (nombre de lo tocado o null)
 */
(function () {
  "use strict";
  var PLANETAS = {
    "gliese-667-c-c": {
      llegada: { x: 66, y: 128, z: -2, yaw: 1.60, pitch: -0.19 }, // claro llano a 66 m de la ciudad, con 12 m libres alrededor (libre() de gliese_trozo), de cara a la ciudad
      limite: 1050, techo: 540, pisable: 256, copas: 13,
      mapa: "assets/blender/gliese_667/trozo/mapa.webp", ciudad: "assets/blender/gliese_667/trozo/mapa_ciudad.webp", // el mundo real visto desde arriba: 2048 m y 340 m de lado, centrados en la ciudad
      filtro: [1, 1.07, 1.08], exposicion: 0.98, // los mismos que pone el planeta al montarse
      tierra: [[0.020, 0.034, 0.010], [0.060, 0.074, 0.030]], mar: [0.006, 0.040, 0.066], aire: [0.28, 0.55, 0.95], nube: [0.86, 0.90, 0.92]
    },
    "gliese-163-b": {
      llegada: { x: -600, y: 200, z: -2600, yaw: 0, pitch: -0.2 }, // alto sobre el borde norte del cañón (terreno ~ -50 m ahí)
      centro: { x: 0, z: -1646 }, // el mapa de 163 b está centrado en la lava, no en el origen
      limite: 2700, techo: 700, pisable: 4096, copas: 0, // límite desde el centro; techo sobre los 669 m del relieve
      mapa: "assets/blender/gliese_163b/mapa_2048.webp", ciudad: "assets/blender/gliese_163b/ciudad_340.webp",
      sinCiudad: true, filtro: [1, 1, 1], exposicion: 1,
      tierra: [[0.16, 0.11, 0.10], [0.50, 0.42, 0.38]], mar: [1.0, 0.36, 0.09], aire: [0.55, 0.25, 0.12], nube: [0.15, 0.08, 0.06], bruma: [0.24, 0.09, 0.05], bruma2: [0.07, 0.02, 0.01], estrellas: 0, hemi: [0xff8a5a, 0x2a0e06]
    },
    "kepler-442-b": {
      llegada: { x: 62, y: 120, z: -60, yaw: 2.36, pitch: -0.19 }, // claro entre la Capital y el lago norte, fuera de cúpulas, torres y del canal (sueloSeco de la kit)
      limite: 480, techo: 540, pisable: 300, copas: 13,
      mapa: "assets/blender/kepler_442b/mapa.webp", ciudad: "assets/blender/kepler_442b/mapa_ciudad.webp", // mismo convenio que 667 C c: 2048 m y 340 m, centrados en la Capital
      filtro: [1, 1, 1], exposicion: 1.0, torres: 0,
      tierra: [[0.095 * 0.84, 0.197 * 0.73, 0.144 * 0.82], [0.242 * 0.84, 0.404 * 0.73, 0.319 * 0.82]], mar: [0.020, 0.120, 0.180], aire: [0.42, 0.62, 0.86], nube: [0.90, 0.92, 0.92]
    }
  };
  var CRUCERO = 38, TURBO = 85, ROCE = 1.95; // m/s, m/s y altura del tren bajo el centro de la nave
  var MAX_V = 11, MAX_H = 20, MAX_GOLPE = 16; // lo que aguanta: caída, arrastre y golpe contra algo
  /* La bajada es una sola toma: la misma cámara va del espacio a la llegada en las coordenadas del mundo. k va de 0 (espacio) a 1 (llegada).
     El globo es una esfera apoyada en el suelo de la ciudad; su radio crece y su suelo encoge hasta coincidir con el mundo real, que lo releva a partir de RELEVO. */
  var RELEVO = 0.75, LEJOS = Math.log(32), ALTO = 1.08;
  var VEL_BAJADA = 2.2; // veces el crucero en el tramo libre: la bajada de 667 C c tardaba unos 40 s; el tope por montaje del mundo no cambia
  function lim(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function suave(a, b, x) { var t = lim((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  // ---------- cruce de la atmósfera: se dibuja en su propia escena, ligera, mientras el planeta se monta ----------
  var RUIDO = [
    "float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }",
    "float rr(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }",
    "float fb(vec2 p){ float a=0.,w=.5; for(int i=0;i<4;i++){ a+=w*rr(p); p=p*2.03+17.; w*=.5; } return a/.9375; }"
  ].join("\n");
  function crearCruce(THREE, P, nave, entorno) {
    var V = function (a) { return new THREE.Vector3(a[0], a[1], a[2]); }, escena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(58, 1, 0.8, 400);
    var u = { p: { value: 0 }, t: { value: 0 }, asp: { value: 1 }, tf: { value: 0.554 }, R: { value: 5000 }, M: { value: 4 }, cp: { value: new THREE.Vector3() }, base: { value: new THREE.Matrix3() }, conMapa: { value: 0 }, cen: { value: new THREE.Vector2() }, tM: { value: null }, tC: { value: null },
      ti1: { value: V(P.tierra[0]) }, torres: { value: P.torres === undefined ? 5 : P.torres }, ti2: { value: V(P.tierra[1]) }, mar: { value: V(P.mar) }, aire: { value: V(P.aire) }, nube: { value: V(P.nube) }, bruma: { value: V(P.bruma || [0.33, 0.45, 0.52]) }, bruma2: { value: V(P.bruma2 || [0.07, 0.21, 0.38]) }, estr: { value: P.estrellas === undefined ? 1 : P.estrellas } };
    var fondo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: u, depthTest: false, depthWrite: false, vertexShader: "varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,1.,1.); }",
      fragmentShader: "uniform float p,t,asp,tf,R,M,conMapa,torres; uniform vec2 cen; uniform vec3 cp,ti1,ti2,mar,aire,nube,bruma,bruma2; uniform float estr; uniform mat3 base; uniform sampler2D tM,tC; varying vec2 v;\n" + RUIDO + [
        "float zoom(vec2 q,float L){ float f=floor(L), k=L-f; return mix(fb(q*exp2(f)),fb(q*exp2(f+1.)),k); }", // el detalle crece al acercarse
        "void main(){",
        "  vec3 d=normalize(base*vec3(v.x*asp*tf,v.y*tf,-1.)); float u=1.-p, dens=1.-smoothstep(.22,.72,u);",
        "  float b=dot(cp,d)+R*d.y, c=dot(cp,cp)+2.*R*cp.y, q=b*b-c; vec3 sol=normalize(vec3(.62,.62,-.48));", // sin restar números enormes: el globo no tiembla
        "  float cs=max(dot(d,sol),0.); bool hit=q>0.&&b<0.; vec3 col=vec3(0.);",
        "  if(!hit){",
        "    vec2 e=floor(vec2(atan(d.x,-d.z),asin(d.y))*230.); float es=step(.9965,hh(e))*hh(e+3.); col+=vec3(.8,.9,1.)*es*estr*(1.-smoothstep(.0,.5,dens));",
        "    float m=max(-b,0.), ha=max(sqrt(max(c+2.*b*m+m*m+R*R,0.))-R,0.)/R;",
        "    col+=aire*(exp(-ha/.012)*1.0+exp(-ha/.045)*.35)*(.55+.9*cs); col=mix(col,mix(bruma,bruma2,smoothstep(-.02,.42,d.y)),dens);",
        "  } else { float tt=c/(sqrt(q)-b); vec3 o=cp+d*tt; float ro=length(o.xz), s=R*atan(ro,o.y+R); vec2 g=ro>.001?o.xz/ro*s/M:vec2(0.); float r=length(g);", // g: metros reales del suelo
        "    vec3 n=normalize(vec3(o.x,o.y+R,o.z)); float px=tt*.0017/M, L=clamp(log2(1500./(px*60.)),0.,9.);",
        "    vec2 w=g/1500.; float co=fb(w*1.3+4.2), re=zoom(w+11.,L), r2=zoom(w*1.7+3.,L+1.);",
        "    float ti=smoothstep(.47,.53,co+(re-.5)*.25+.55*(1.-smoothstep(700.,2100.,r))+.5*dens), nb=smoothstep(.52,.70,zoom(w*1.5+vec2(t*.004,9.),max(L-1.,0.))*.62+co*.2+r2*.2);",
        "    vec3 k=mix(mar*(.85+r2*.4),mix(ti1,ti2,smoothstep(.40,.64,re))*(.6+r2*.8),ti);",
        "    if(conMapa>.5&&length(vec2(g.x,-g.y)-cen)<1100.){ vec2 h=vec2(g.x,-g.y)-cen; vec3 a=texture2D(tM,h/2048.+.5).rgb; vec2 hc=abs(h)/170.; float bo=max(hc.x,hc.y); if(bo<1.) a=mix(a,texture2D(tC,h/340.+.5).rgb,1.-smoothstep(.8,.98,bo));",
        "      a+=a*smoothstep(.09,.30,dot(a,vec3(.33)))*(1.-smoothstep(85.,125.,length(g-vec2(0.,-10.))))*torres*smoothstep(.22,.55,u);", // las torres destacan de lejos
       
        "      k=mix(k,a,1.-smoothstep(720.,1000.,length(h)+(re-.5)*420.)); }",
        "    float lz=smoothstep(-.25,.55,dot(n,sol)); k*=mix(lz,1.,dens)*(1.+.9*smoothstep(.2,.9,u)); k+=vec3(1.,.8,.55)*pow(max(dot(reflect(d,n),sol),0.),40.)*(1.-ti)*(1.-nb)*.5;",
        "    k+=vec3(1.,.72,.38)*exp(-r*r/9000.)*.42*smoothstep(.30,.85,u);", // las luces de la ciudad, visibles desde el espacio
        "    nb*=smoothstep(230.,520.,r)*smoothstep(.26,.50,u); k=mix(k,nube*(.10+.95*lz)*(.75+.4*r2),nb*.92);", // claro de nubes sobre la ciudad
        "    float ai=1.-exp(-pow(tt*.00024*dens,1.8)); col=mix(k,mix(aire*.8,bruma,dens),clamp(ai+pow(1.-max(dot(-d,n),0.),4.)*.65*(1.-dens),0.,1.)); }",
        "  vec2 w=v*vec2(asp,1.)-vec2(0.,-.05); float r=length(w), lo=log(r+.02); vec2 di=w/(r+.001);",
        // plasma que el aire arranca del morro, solo por los bordes para no tapar la ciudad
        "  float ca=smoothstep(.16,.28,p)*(1.-smoothstep(.40,.54,p)); if(ca>0.){ float f=rr(di*7.+vec2(lo*1.3-t*4.,lo-t*3.))*.6+rr(di*23.+vec2(lo*2.-t*8.,-lo*1.5+t*7.))*.4; col+=ca*vec3(2.0,.62,.15)*pow(f,3.)*smoothstep(.45,1.5,r)*.42; }",
        // jirones que pasan al lado de la nave
        "  float ji=smoothstep(.46,.60,p)*(1.-smoothstep(.70,.86,p)); if(ji>0.){ float z=1.1/(r+.05)+t*1.5; float f=fb(vec2(di.x*2.4+3.,z*.8))*.5+fb(vec2(di.y*2.4+9.,z*1.7+5.))*.5; col=mix(col,nube*.8,ji*.5*smoothstep(.50,.74,f)*smoothstep(.30,1.1,r)); }",
        "  gl_FragColor=vec4(col,1.);\n}"
      ].join("\n")
    }));
    fondo.frustumCulled = false; fondo.renderOrder = -10; escena.add(fondo);
    escena.environment = entorno; var luzCielo = P.hemi || [0xcfe4ff, 0x4a5a50]; escena.add(new THREE.HemisphereLight(luzCielo[0], luzCielo[1], 1.6)); var sol = new THREE.DirectionalLight(0xfff0da, 3.2); sol.position.set(6.2, 6.2, -4.8); escena.add(sol);
    var brasa = new THREE.PointLight(0xff7a2a, 0, 30, 1.4); escena.add(brasa); escena.add(nave);
    // onda de choque: capa de plasma que envuelve la nave
    var pf = []; for (var i = 0; i <= 16; i++) { var k = i / 16; pf.push(new THREE.Vector2(0.05 + Math.sqrt(k) * 5.4, -7.4 + k * 17)); }
    var onda = new THREE.Mesh(new THREE.LatheGeometry(pf, 48).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { t: u.t, ca: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: "varying vec2 q; varying vec3 n,w; void main(){ q=uv; n=normalize(normalMatrix*normal); vec4 m=modelViewMatrix*vec4(position,1.); w=normalize(-m.xyz); gl_Position=projectionMatrix*m; }",
      fragmentShader: "uniform float t,ca; varying vec2 q; varying vec3 n,w;\n" + RUIDO + "\nvoid main(){ float a=q.x*6.2831, k=q.y; vec2 c=vec2(cos(a),sin(a))*3.; float f=rr(vec2(c.x*2.+c.y,k*5.-t*11.))*.6+rr(vec2(c.y*4.-c.x,k*14.-t*23.))*.4, bo=pow(1.-abs(dot(n,w)),1.6); float I=ca*(1.-smoothstep(.15,1.,k))*(bo*.8+.12)*smoothstep(.25,.75,f); gl_FragColor=vec4(mix(vec3(1.5,.32,.05),vec3(2.2,1.5,.9),pow(1.-k,5.))*I*.30,1.);\n}"
    }));
    escena.add(onda);
    // la toma se dibuja en un lienzo aparte y se funde con lo que haya debajo: el sistema solar al salir, el mundo real al llegar
    var lienzo = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 }), tam = new THREE.Vector2(), capa = new THREE.Scene(), ojo = new THREE.Camera();
    var hoja = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { tA: { value: lienzo.texture }, a: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: "varying vec2 q; void main(){ q=uv; gl_Position=vec4(position.xy,0.,1.); }", fragmentShader: "uniform sampler2D tA; uniform float a; varying vec2 q; void main(){ gl_FragColor=vec4(texture2D(tA,q).rgb,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
    hoja.frustumCulled = false; capa.add(hoja);
    var yo = {
      escena: escena, cam: cam, u: u, nave: nave, lista: false,
      preparar: function (R) { // texturas subidas y sombreadores compilados antes de enseñar nada
        function foto(url) { return new Promise(function (si, no) { new THREE.TextureLoader().load(url, function (x) { x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; (x.image.decode ? x.image.decode().catch(function () {}) : Promise.resolve()).then(function () { R.initTexture(x); si(x); }); }, undefined, no); }); }
        u.cen.value.set(P.centro ? P.centro.x : 0, P.centro ? -P.centro.z : 0); var fotos = P.mapa ? Promise.all([foto(P.mapa), foto(P.ciudad)]).then(function (f) { u.tM.value = f[0]; u.tC.value = f[1]; u.conMapa.value = 1; }, function () { console.warn("[vuelo] sin mapa aéreo"); }) : Promise.resolve();
        var previo = R.getRenderTarget(); R.setRenderTarget(lienzo); var x = R.compileAsync(escena, cam); R.setRenderTarget(previo); var y = R.compileAsync(capa, ojo);
        Promise.all([fotos, x, y]).catch(function () {}).then(function () { yo.lista = true; });
      },
      /** v: { p, t, asp, cam (posición), giro (cuaternio), nave (posición), eu, radio, aumento } */
      mover: function (o) {
        var ca = suave(0.16, 0.28, o.p) * (1 - suave(0.40, 0.54, o.p)), tie = ca * 0.05, t = o.t;
        u.p.value = o.p; u.t.value = t; u.asp.value = o.asp; u.R.value = o.radio; u.M.value = o.aumento; u.cp.value.copy(o.cam); onda.material.uniforms.ca.value = ca; onda.visible = ca > 0; brasa.intensity = ca * 60 * (0.8 + 0.2 * Math.sin(t * 31));
        cam.quaternion.copy(o.giro); cam.position.set(Math.sin(t * 43) * tie, Math.cos(t * 37) * tie, 0); cam.aspect = o.asp; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); u.base.value.setFromMatrix4(cam.matrixWorld);
        nave.position.copy(o.nave).sub(o.cam); nave.rotation.copy(o.eu); onda.position.copy(nave.position); onda.rotation.copy(nave.rotation); brasa.position.set(0, -2.4, -9).applyEuler(o.eu).add(nave.position);
      },
      pintar: function (R, alfa) {
        R.getDrawingBufferSize(tam); if (lienzo.width !== tam.x || lienzo.height !== tam.y) lienzo.setSize(tam.x, tam.y);
        var ex = R.toneMappingExposure, ac = R.autoClear; if (P.exposicion) R.toneMappingExposure = P.exposicion;
        R.autoClear = true; R.setRenderTarget(lienzo); R.render(escena, cam); R.setRenderTarget(null); R.autoClear = alfa >= 1; hoja.material.uniforms.a.value = alfa; R.render(capa, ojo);
        R.autoClear = ac; R.toneMappingExposure = ex;
      },
      cerrar: function () { lienzo.dispose(); [u.tM, u.tC].forEach(function (x) { if (x.value) x.value.dispose(); }); [escena, capa].forEach(function (e) { e.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }); }
    };
    return yo;
  }

  // ---------- fuego, humo, polvo y salpicaduras ----------
  function crearHumo(THREE) {
    var N = 220, L = [], g = new THREE.BufferGeometry(), a = { position: 3, aC: 4, aT: 1 }, i = 0;
    Object.keys(a).forEach(function (k) { g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N * a[k]), a[k])); });
    for (var j = 0; j < N; j++) L.push({ v: 1, d: 1, p: new THREE.Vector3(), q: new THREE.Vector3(), c: [0, 0, 0], t0: 1, t1: 1, a: 0, g: 0 });
    var m = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { alto: { value: 700 } },
      vertexShader: "attribute vec4 aC; attribute float aT; uniform float alto; varying vec4 c; void main(){ c=aC; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=aC.a<.004?0.:min(aT*alto/max(-p.z,.5),512.); }",
      fragmentShader: "varying vec4 c;\n" + RUIDO + "\nvoid main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2., f=rr(q*5.+c.rg*9.+c.a*2.); float a=smoothstep(1.,.15,r+(f-.5)*.7)*c.a; if(a<.004) discard; gl_FragColor=vec4(c.rgb*mix(.7,1.2,f),a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}"
    }));
    m.frustumCulled = false; m.renderOrder = 5; m.name = "vuelo_humo";
    return {
      malla: m,
      echar: function (p, vel, color, dur, t0, t1, alfa, grav) { var o = L[i++ % N]; o.v = 0; o.d = dur; o.p.copy(p); o.q.copy(vel); o.c = color; o.t0 = t0; o.t1 = t1; o.a = alfa; o.g = grav || 0; m.visible = true; },
      mover: function (dt, alto) {
        var A = g.attributes, vivas = 0; m.material.uniforms.alto.value = alto;
        L.forEach(function (o, k) {
          if (o.v < 1) { o.v = Math.min(1, o.v + dt / o.d); o.q.y -= o.g * dt; o.q.multiplyScalar(Math.pow(0.35, dt)); o.p.addScaledVector(o.q, dt); vivas++; }
          var al = o.v >= 1 ? 0 : o.a * Math.min(1, o.v * 12) * (1 - o.v); A.position.setXYZ(k, o.p.x, o.p.y, o.p.z); A.aC.setXYZW(k, o.c[0], o.c[1], o.c[2], al); A.aT.setX(k, o.t0 + (o.t1 - o.t0) * Math.sqrt(o.v));
        });
        m.visible = vivas > 0; if (vivas) Object.keys(a).forEach(function (k) { A[k].needsUpdate = true; });
      }
    };
  }

  /**
   * c: { THREE, id, nombre, state, camera, renderer, dom, teclas(), crearNave(escala, posada), aviso(t, s), entorno,
   *      construir() (monta la superficie y devuelve { mundo, nave, raiz }), orbita(),
   *      espacio() (el planeta en el mapa del sistema: { pos, radio, nave }, o null si no se está viendo) }
   */
  function iniciar(c) {
    performance.mark("bajada:inicio");
    var THREE = c.THREE, P = PLANETAS[c.id], S = c.state, dom = c.dom, cam = c.camera, W = null, nave = null, raiz = null, humo = null;
    var fase = "cruce", t = 0, p = 0, v = 0, vel = new THREE.Vector3(), pos = new THREE.Vector3(P.llegada.x, P.llegada.y, P.llegada.z), giro = 0, yaw = P.llegada.yaw, inc = P.llegada.pitch, guino = 0;
    var tf = 0, velo = 0, camP = new THREE.Vector3(), mira = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), eu = new THREE.Euler(0, 0, 0, "YXZ"), normal = new THREE.Vector3(0, 1, 0), rota = false, humea = 0, cartel = null, avisado = 0, mandos = 0, primera = true;
    var casco = c.crearNave(2.2, true); casco.userData.anillo.visible = false; casco.userData.tren.forEach(function (o) { o.visible = false; }); // la misma nave que espera en el mundo
    var cruce = crearCruce(THREE, P, casco, c.entorno), ritmo = 0, sale = null, asoma = 0, releva = 0, qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), mat = new THREE.Matrix4(), cc = new THREE.Vector3(), CERO = new THREE.Vector3(), ARRIBA = new THREE.Vector3(0, 1, 0);
    var L0 = pos.length(), el0 = Math.asin(P.llegada.y / L0), az0 = Math.atan2(P.llegada.x, P.llegada.z); cruce.preparar(c.renderer);
    cartel = document.createElement("div"); cartel.id = "uni-vuelo";
    cartel.style.cssText = "position:absolute;left:50%;bottom:46px;transform:translateX(-50%);z-index:18;pointer-events:none;display:none;padding:5px 14px;border-radius:12px;background:rgba(4,9,20,.62);border:1px solid rgba(94,234,212,.4);font:11.5px/1.45 ui-monospace,Consolas,monospace;color:#e0f2fe;text-align:center;width:max-content;max-width:min(860px,94vw);box-sizing:border-box";
    dom.root.appendChild(cartel);
    dom.entryPlasma.style.opacity = 0; dom.entryMist.style.opacity = 0; dom.entryMist.style.background = "#e4eaec"; dom.entryFx.classList.add("show"); dom.vrHud.style.display = "";
    S.surfYaw = yaw; S.surfPitch = inc; S.surfScrollVel = 0;

    function volando(si) { document.documentElement.classList.toggle("uni-volando", si); } // oculta los paneles de ir a pie
    volando(true);
    function suelo(x, z) { return Math.max(W.altura(x, z), W.agua); }
    function tecla() { var k = c.teclas(); return function () { for (var i = 0; i < arguments.length; i++) if (k[arguments[i]]) return 1; return 0; }; }
    function ponerNave() {
      nave.position.copy(pos); nave.rotation.copy(eu); var aire = fase === "vuelo" || fase === "cruce";
      var cerca = fase === "vuelo" && pos.y - suelo(pos.x, pos.z) < 45; nave.userData.tren.forEach(function (o) { o.visible = cerca || !aire; });
      var e = aire ? 0.35 + (fase === "cruce" ? CRUCERO : v) / 45 : 0.12; nave.userData.thrusters.forEach(function (o, i) { o.visible = aire; o.material.opacity = i % 2 ? 0.95 : 0.6; o.scale.set(0.9, e + Math.sin(t * 27 + i) * 0.08, 0.9); });
    }
    /** coloca la nave en el punto k de la bajada */
    function camino(k) {
      var u = 1 - k, s = suave(0, 1, u), L = L0 * Math.exp(u * LEJOS), el = el0 + (ALTO - el0) * s, az = az0 + 0.9 * s;
      yaw = P.llegada.yaw + 0.9 * s; inc = P.llegada.pitch + (-ALTO - 0.24 - P.llegada.pitch) * s; pos.set(L * Math.sin(az) * Math.cos(el), L * Math.sin(el), L * Math.cos(az) * Math.cos(el));
      eu.set(inc + Math.sin(t * 0.8) * 0.02 * s, yaw, giro + Math.sin(t * 1.1) * 0.05 * s);
    }
    function encuadre(y, x, d) { // a: sitio de la cámara, b: a dónde mira
      var lejos = Math.cos(x) * d; a.set(pos.x + Math.sin(y) * lejos, pos.y + 4.0 - Math.sin(x) * d, pos.z + Math.cos(y) * lejos); b.set(pos.x - Math.sin(y) * 26, pos.y + 1.6 + Math.sin(x) * 26, pos.z - Math.cos(y) * 26);
    }
    /** del mapa del sistema al globo: la cámara vuela hasta ver el planeta con el mismo tamaño y en el mismo sitio que en la bajada */
    function salir(dt) {
      var e = c.espacio(); if (!e) return false;
      if (!sale) { a.copy(cam.position).sub(e.pos); sale = { t: 0, d: Math.max(a.length(), e.radio * 1.3), dir: a.clone().normalize(), q: cam.quaternion.clone(), fov: cam.fov, nave: e.nave.visible ? e.nave.position.clone().sub(cam.position).applyQuaternion(qa.copy(cam.quaternion).invert()) : null, qn: e.nave.quaternion.clone().premultiply(qa.copy(cam.quaternion).invert()) }; }
      sale.t += dt; var k = suave(0, 2.6, sale.t), esc = e.nave.scale.x / 2.2; qc.copy(cruce.cam.quaternion).invert();
      cc.set(0, -cruce.u.R.value, 0).sub(cruce.u.cp.value); var D = e.radio * cc.length() / cruce.u.R.value; cc.normalize().applyQuaternion(qc);
      mat.lookAt(sale.dir, CERO, ARRIBA); qa.setFromRotationMatrix(mat).multiply(qb.setFromUnitVectors(cc, a.set(0, 0, -1)));
      cam.quaternion.copy(sale.q).slerp(qa, k); cam.position.copy(sale.dir).multiplyScalar(sale.d * Math.pow(D / sale.d, k)).add(e.pos); cam.fov = sale.fov + (58 - sale.fov) * k; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      a.copy(cruce.nave.position).sub(cruce.cam.position).applyQuaternion(qc).multiplyScalar(esc); b.copy(sale.nave || b.set(a.x, a.y - 5, a.z + 4)).lerp(a, k); e.nave.visible = true; e.nave.position.copy(b).applyQuaternion(cam.quaternion).add(cam.position);
      qb.setFromEuler(eu).premultiply(qc); e.nave.quaternion.copy(sale.qn).slerp(qb, k).premultiply(cam.quaternion);
      if (P.filtro) dom.canvas.style.filter = "brightness(" + (0.8 + (P.filtro[0] - 0.8) * asoma) + ") contrast(" + (1.06 + (P.filtro[1] - 1.06) * asoma) + ") saturate(" + (1 + (P.filtro[2] - 1) * asoma) + ")";
      if (k > 0.7 && cruce.lista) asoma = Math.min(1, asoma + dt / 1.1);
      return true;
    }
    function bajar(dt) {
      var k = tecla(), lado = k("a", "arrowleft") - k("d", "arrowright"), listo = W && (W.listo() || W.fallo()); giro += (lado * 0.5 * (1 - suave(0.7, 0.95, p)) - giro) * Math.min(1, dt * 2.5);
      if (listo && !window.__ml) { window.__ml = 1; performance.mark("bajada:mundo-listo"); }
      // sigue bajando mientras el mundo se monta: más despacio si va por delante, pero nunca se para
      var cabe = 0.10 + 0.62 * (W && W.avance ? W.avance() : 0), meta = VEL_BAJADA * CRUCERO / (L0 * LEJOS) + 0.085 * suave(0, 0.35, 1 - p);
      if (!listo) meta = Math.min(meta, Math.max((cabe - p) * 0.5, 0.012, 0) * lim((0.90 - p) / 0.15, 0, 1)); if (asoma < 1) meta = 0.012;
      ritmo += (meta - ritmo) * Math.min(1, dt * 1.5); p = Math.min(1, p + ritmo * dt);
      if (W && listo && p >= RELEVO) releva = Math.min(1, releva + dt / 1.6);
      if (W && !releva) { camino(Math.max(p, RELEVO)); encuadre(yaw, inc, 14.5 + CRUCERO * 0.05); cam.position.copy(a); cam.lookAt(b); ponerNave(); } // el mundo se prepara para el punto donde se le verá aparecer
      camino(p); encuadre(yaw, inc, 14.5 + CRUCERO * 0.05); mat.lookAt(a, b, ARRIBA); qa.setFromRotationMatrix(mat);
      if (releva) { cam.position.copy(a); cam.quaternion.copy(qa); ponerNave(); S.surfPos.copy(pos); }
      var u = 1 - p; cruce.mover({ p: p, t: t, asp: cam.aspect, cam: a, giro: qa, nave: pos, eu: eu, radio: 40000 * Math.pow(0.125, suave(0.25, 1, u)), aumento: Math.pow(4, suave(0.25, 1, u)) });
      casco.userData.thrusters.forEach(function (o, i) { o.material.opacity = i % 2 ? 0.95 : 0.6; o.scale.set(0.9, 1.19 + Math.sin(t * 27 + i) * 0.08, 0.9); });
      if (asoma < 1 && !salir(dt) && cruce.lista) asoma = 1; // si se entra directo, sin mapa del sistema, empieza ya en el globo
    }
    function entrar() { // la nave ya está en el mundo real: solo cambia quién la lleva
      performance.mark("bajada:mando"); fase = "vuelo"; tf = 0; v = 0; camino(1); S.surfYaw = yaw; S.surfPitch = inc; S.surfScrollVel = 0; /* montar la superficie los cambia */ cruce.cerrar(); cruce = null; dom.vrHud.style.display = "none"; cam.near = 0.8; cam.fov = 58; cam.updateProjectionMatrix(); primera = true; cartel.style.display = ""; mandos = t;
      c.aviso("Estás pilotando la Horizonte-I", "Lleva la nave hasta la ciudad y aterriza donde quieras");
    }
    function aterrizar(sobreAgua) {
      fase = "posada"; tf = 0; v = 0; vel.set(0, 0, 0); S.surfScrollVel = 0; pos.y = suelo(pos.x, pos.z) + (sobreAgua ? 1.1 : ROCE);
      var h = 2.2, n = W.altura; normal.set(sobreAgua ? 0 : n(pos.x - h, pos.z) - n(pos.x + h, pos.z), 2 * h, sobreAgua ? 0 : n(pos.x, pos.z - h) - n(pos.x, pos.z + h)).normalize();
      polvo(26, sobreAgua ? [0.75, 0.82, 0.84] : [0.50, 0.44, 0.32], 7); c.aviso("Aterrizaje completado", "[E] bajar de la nave · [Espacio] volver a despegar");
    }
    function polvo(n, color, fuerza) { for (var i = 0; i < n; i++) { var q = Math.random() * 6.283; a.set(pos.x + Math.cos(q) * 2.5, suelo(pos.x, pos.z) + 0.3, pos.z + Math.sin(q) * 2.5); b.set(Math.cos(q) * fuerza, 1 + Math.random() * 1.5, Math.sin(q) * fuerza); humo.echar(a, b, color, 1.4 + Math.random(), 1, 5, 0.32); } }
    function estrellar(contra) {
      fase = "estrellada"; tf = 0; rota = true; c.golpe && c.golpe(); vel.multiplyScalar(-0.12); vel.y = Math.max(1.5, vel.y * 0.3); v = 0;
      for (var i = 0; i < 70; i++) { b.set(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).normalize().multiplyScalar(6 + Math.random() * 20); humo.echar(pos, b, i % 3 ? [3.2, 1.0 + Math.random() * 0.6, 0.2] : [5, 3, 1.4], 0.5 + Math.random() * 0.9, 2, 7, 0.9, 2); }
      for (i = 0; i < 40; i++) { b.set(Math.random() - 0.5, Math.random(), Math.random() - 0.5).normalize().multiplyScalar(3 + Math.random() * 8); humo.echar(pos, b, [0.05, 0.048, 0.045], 2.5 + Math.random() * 2.5, 3, 13, 0.75, -1.2); }
      S.surfPitch = -0.12; c.aviso("¡Te has estrellado!", contra);
    }
    var NOMBRE = { arbol: "La nave chocó contra un árbol", puente: "La nave chocó contra un puente", suelo: "La nave llegó al suelo demasiado rápido", agua: "La nave golpeó el agua demasiado rápido" };
    function nombre(q) { return NOMBRE[q] || (/^(aguja|arco|acan|casc|maci)/.test(q) ? "La nave chocó contra la roca" : "La nave chocó contra un edificio"); }
    var SONDAS = [[0, 0, -5.4], [0, 0, 0], [-4.8, 0.2, 1.4], [4.8, 0.2, 1.4], [0, 0.9, 2], [0, -1.2, 0]];
    function toca() { for (var i = 0; i < SONDAS.length; i++) { a.fromArray(SONDAS[i]).applyEuler(eu).add(pos); var q = W.choque(a.x, a.y, a.z); if (q) return q; } return null; }

    function volar(dt) {
      var k = tecla(), gas = k("w", "arrowup") - k("s", "arrowdown"), lado = k("a", "arrowleft") - k("d", "arrowright"), sube = k(" ") - k("q", "c"), turbo = k("shift");
      if (tf < 0.6) gas = Math.max(gas, 0);
      S.surfYaw += lado * dt * (1.05 - 0.4 * suave(30, 85, v)); S.surfPitch = lim(S.surfPitch, -1.0, 0.8);
      var rueda = S.surfScrollVel; S.surfScrollVel *= Math.pow(0.45, dt); if (Math.abs(rueda) < 0.4) rueda = 0;
      var obj = gas > 0 ? (turbo ? TURBO : CRUCERO) : gas < 0 ? -9 : rueda * 2.4; v += (obj - v) * (1 - Math.exp(-dt * (gas > 0 ? 1.3 : gas < 0 ? 2.0 : rueda ? 1.4 : 0.42)));
      if (!gas && !rueda && Math.abs(v) < 0.3) v = 0;
      var altoTope = pos.y - ROCE - suelo(pos.x, pos.z), topeV = 0.5 + 84.5 * suave(12, 40, altoTope); if (altoTope < 40 && Math.abs(v) > topeV) v += (Math.sign(v) * topeV - v) * (1 - Math.exp(-dt * 2.5)); // solo bajo 40 m: el avance se frena cerca del suelo, sin recortar el vuelo normal
      var antes = yaw; yaw += (S.surfYaw - yaw) * (1 - Math.exp(-dt * 4.5)); inc += (S.surfPitch - inc) * (1 - Math.exp(-dt * 4.5));
      giro += (lim((yaw - antes) / Math.max(dt, 1e-3) * 0.55, -0.75, 0.75) - giro) * (1 - Math.exp(-dt * 5));
      var alto = pos.y - ROCE - suelo(pos.x, pos.z), fuerza = sube > 0 ? 16 + Math.max(0, alto) * 0.08 : Math.min(26, 2.5 + Math.max(0, alto) * 0.45); // al bajar con Q la nave frena sola cerca del suelo
      vel.set(-Math.sin(yaw) * Math.cos(inc) * v, Math.sin(inc) * v, -Math.cos(yaw) * Math.cos(inc) * v); guino += (sube * fuerza - guino) * (1 - Math.exp(-dt * 3.5)); if (sube < 0) guino = Math.max(guino, -fuerza); vel.y += guino;
      eu.set(inc * lim(Math.abs(v) / 14, 0, 1), yaw, giro);
      var n = Math.max(1, Math.ceil(vel.length() * dt / 0.9)), paso = dt / n;
      for (var i = 0; i < n; i++) {
        b.copy(pos); pos.addScaledVector(vel, paso);
        var cx = P.centro ? P.centro.x : 0, cz = P.centro ? P.centro.z : 0, dx = pos.x - cx, dz = pos.z - cz; var r = Math.hypot(dx, dz); if (r > P.limite) { pos.x = cx + dx * P.limite / r; pos.z = cz + dz * P.limite / r; if (t - avisado > 6) { avisado = t; c.aviso("Límite de la zona explorada", "Da la vuelta hacia la ciudad"); } }
        var g = suelo(pos.x, pos.z), h = pos.y - ROCE - g, mojado = W.hondo(pos.x, pos.z) > 0, fuera = Math.max(Math.abs(pos.x), Math.abs(pos.z)) > P.pisable, vh = Math.hypot(vel.x, vel.z);
        if (h <= 0) {
          if (vel.y < -MAX_V || vh > MAX_H) { pos.y = g + 1; estrellar(NOMBRE[mojado ? "agua" : "suelo"]); return; }
          pos.y = g + ROCE; if (mojado || fuera) { guino = Math.max(guino, 1); v *= 0.9; if (mojado && sube < 0 && vh < 6) { aterrizar(true); return; } } else { aterrizar(false); return; }
        } else if (fuera && !mojado && h < P.copas) { // bosque cerrado: no hay claro donde posarse
          if (vel.y < -MAX_V || vh > MAX_H) { estrellar(NOMBRE.arbol); return; }
          pos.y = g + ROCE + P.copas; guino = Math.max(guino, 0); if (t - avisado > 6) { avisado = t; c.aviso("Bosque demasiado cerrado", "Busca un claro cerca de la ciudad para aterrizar"); }
        }
        var q = h < 75 ? toca() : null;
        if (q) { if (vel.length() > MAX_GOLPE) { estrellar(nombre(q)); return; } pos.copy(b); v = -v * 0.35; guino = -guino * 0.4 + 0.5; if (t - avisado > 3) { avisado = t; c.aviso("Roce con el casco", nombre(q).replace("chocó contra", "rozó")); } return; }
      }
      if (pos.y > P.techo) { fase = "orbita"; c.orbita(); return; }
      if (alto < 9 && Math.random() < dt * 40) polvo(1, W.hondo(pos.x, pos.z) > 0 ? [0.75, 0.82, 0.84] : [0.50, 0.44, 0.32], 6);
      cartel.innerHTML = "<b style='color:#7ef9ff'>" + Math.round(vel.length() * 3.6) + " km/h</b> · altura <b style='color:" + (alto < 25 && vel.y < -MAX_V ? "#ff7a5c" : "#f4c454") + "'>" + Math.max(0, Math.round(alto)) + " m</b>" + (alto < 18 && (vel.y < -MAX_V || Math.hypot(vel.x, vel.z) > MAX_H) ? " · <b style='color:#ff7a5c'>DEMASIADO RÁPIDO PARA ATERRIZAR</b>" : "")
        + (t - mandos > 16 ? "" : "<br>[W] acelerar · [S] frenar · [A][D] o ratón girar · [Espacio] subir · [Q] bajar y aterrizar · [Mayús] turbo");
    }
    function camara(dt) { // detrás y algo por encima de la nave; al posarse deja mirar alrededor
      var y = fase === "vuelo" ? yaw : S.surfYaw, x = fase === "vuelo" ? inc : S.surfPitch, d = 14.5 + v * 0.05 + (fase === "estrellada" ? 5 + tf * 2 : 0);
      encuadre(y, x, d); if (W) a.y = Math.max(a.y, suelo(a.x, a.z) + 1.4);
      for (var i = 0; W && i < 8 && fase !== "vuelo" && W.choque(a.x, a.y, a.z); i++) a.lerp(pos, 0.12);
      if (fase === "estrellada") a.y += 5; if (fase !== "vuelo") b.lerp(pos, 0.75).y += 0.8;
      if (primera) { camP.copy(a); mira.copy(b); primera = false; } else { camP.lerp(a, 1 - Math.exp(-dt * 7)); mira.lerp(b, 1 - Math.exp(-dt * 10)); }
      if (fase === "vuelo") camP.addScaledVector(vel, dt * 0.55); // sin esto la nave se aleja de la cámara con el turbo
      cam.position.copy(camP); cam.lookAt(mira);
      var f = 58 + suave(40, 85, v) * 14; if (Math.abs(cam.fov - f) > 0.1) { cam.fov += (f - cam.fov) * Math.min(1, dt * 3); cam.updateProjectionMatrix(); }
    }
    function claro(x, z, r0, r1) { // sitio despejado más cercano en espiral
      for (var r = r0; r < r1; r += 1.5) for (var i = 0; i < 16; i++) { var q = i * 0.3927 + r, X = x + Math.cos(q) * r, Z = z + Math.sin(q) * r; if (Math.max(Math.abs(X), Math.abs(Z)) < P.pisable && W.hondo(X, Z) < -1.5 && W.libre(X, Z) && !W.choque(X, W.altura(X, Z) + 1.5, Z)) return { x: X, z: Z }; }
      return { x: 8, z: 64 };
    }
    function aPie() {
      fase = "pie"; volando(false); if (c.pisar) c.pisar(); var q = claro(pos.x, pos.z, 12, 90); S.surfPos.set(q.x, suelo(q.x, q.z), q.z); S.surfYaw = Math.atan2(q.x - pos.x, q.z - pos.z); S.surfPitch = 0.02; S.surfScrollVel = 0; S.surfVy = 0; S.surfFlightMode = false;
      cam.near = 0.1; cam.fov = 58; cam.updateProjectionMatrix(); cam.position.set(q.x, S.surfPos.y + 1.85, q.z); cartel.style.display = "none"; ponerNave(); tf = 0;
    }
    function abordar() { volando(true); fase = "posada"; tf = 0; S.surfYaw = yaw; S.surfPitch = -0.1; primera = true; cam.near = 0.8; cam.updateProjectionMatrix(); cartel.style.display = ""; }
    function velar(x, color) { if (color) dom.entryMist.style.background = color; dom.entryMist.style.opacity = x.toFixed(3); }

    return {
      /** true mientras la nave manda; false cuando se va a pie y universo.js mueve al jugador */
      mandaNave: function () { return fase !== "pie"; },
      cruzando: function () { return fase === "cruce"; },
      fase: function () { return fase; },
      get pos() { return pos; },
      update: function (dt) {
        t += dt; tf += dt;
        if (fase === "cruce") {
          if (asoma >= 1 && !W) { var r = c.construir(); W = r.mundo; nave = r.nave; raiz = r.raiz; humo = crearHumo(THREE); raiz.add(humo.malla); cam.near = 0.8; cam.fov = 58; cam.updateProjectionMatrix(); } // el planeta se monta por tramos detrás del globo
          bajar(dt); var km = pos.y / 1000 * (1 + 9 * suave(0, 1, 1 - p));
          dom.vrHud.innerHTML = (p < 0.16 ? "APROXIMACIÓN A " : p < 0.54 ? "ENTRADA EN LA ATMÓSFERA · " : (P.sinCiudad ? "DESCENSO HACIA LA SUPERFICIE · " : "DESCENSO HACIA LA CIUDAD · ")) + "<b>" + c.nombre.toUpperCase() + "</b> · ALTURA " + (km >= 10 ? Math.round(km) : km.toFixed(1)) + " km";
          if (p >= 1 && releva >= 1) entrar();
          return;
        }
        if (velo > 0) { velo = Math.max(0, velo - dt / 2.2); velar(velo * velo); } // aclara tras el choque
        if (fase === "vuelo") volar(dt);
        else if (fase === "posada") {
          a.set(-Math.sin(yaw), 0, -Math.cos(yaw)); var delante = -(a.x * normal.x + a.z * normal.z) / normal.y, de = (Math.cos(yaw) * normal.x - Math.sin(yaw) * normal.z) / normal.y, s = Math.min(1, dt * 5);
          eu.x += (Math.atan(delante) - eu.x) * s; eu.z += (-Math.atan(de) - eu.z) * s; eu.y = yaw;
          cartel.style.display = "none"; if (tf > 0.6 && tecla()(" ")) { fase = "vuelo"; mandos = t; tf = 0; guino = 9; pos.y += 0.6; cartel.style.display = ""; S.surfYaw = yaw; S.surfPitch = 0; inc = 0; }
        } else if (fase === "estrellada") {
          vel.y -= 14 * dt; b.copy(pos); pos.addScaledVector(vel, dt); if (tf > 0.6 && !W.choque(b.x, b.y - 1, b.z) && W.choque(pos.x, pos.y - 1, pos.z)) { pos.copy(b); vel.set(0, 0, 0); } /* los restos se quedan sobre lo que golpean */ var g = suelo(pos.x, pos.z) + 0.9; if (pos.y < g) { pos.y = g; vel.multiplyScalar(0.2); vel.y = 0; } else if (vel.lengthSq() > 0) { eu.x += dt * 0.9; eu.z += dt * 1.3; }
          if (pos.y <= g) { eu.x += (-0.28 - eu.x) * Math.min(1, dt * 6); eu.z += (0.42 - eu.z) * Math.min(1, dt * 6); } cartel.innerHTML = "La Horizonte-I está dañada";
          if (tf > 3.4) velar(suave(3.4, 4.2, tf), "#05070a");
          if (tf > 4.3) { // los restos quedan en el claro más cercano, para poder repararlos
            var q = claro(pos.x, pos.z, 0, 400); pos.set(q.x, W.altura(q.x, q.z) + 0.9, q.z); eu.set(-0.28, yaw, 0.42); aPie(); velo = 1; c.aviso("Has salido de la nave", "Acércate a ella y pulsa [E] para repararla");
          }
        }
        if (fase !== "pie" && fase !== "orbita") { ponerNave(); camara(dt); S.surfPos.set(pos.x, pos.y, pos.z); }
        if (rota && (humea += dt) > 0.22) { humea = 0; a.copy(pos); a.y += 0.8; b.set(0.8, 2.6 + Math.random(), 0.3); humo.echar(a, b, [0.07, 0.066, 0.062], 3.2, 1, 6, 0.5, -0.5); }
        humo.mover(dt, (dom.canvas.height || 700) * 0.9);
      },
      /** debajo(): dibuja la escena de universo.js (el sistema al salir, el mundo al llegar) */
      render: function (R, debajo) { var alfa = releva ? 1 - releva : asoma; alfa = alfa * alfa * (3 - 2 * alfa); if (alfa < 1) debajo(); if (alfa > 0) cruce.pintar(R, alfa); },
      accion: function () { // lo que ofrece la tecla E
        if (fase === "posada") return { type: "gameplay", text: "[Espacio] despegar", btn: "Bajar [E]", run: function () { aPie(); c.aviso("Explora a pie", "Vuelve a la nave y pulsa [E] para pilotarla de nuevo"); } };
        if (fase !== "pie" || Math.hypot(S.surfPos.x - pos.x, S.surfPos.z - pos.z) > 17) return null;
        if (rota) return { type: "gameplay", text: "La nave está dañada", btn: "Reparar [E]", run: function () { rota = false; eu.set(0, yaw, 0); pos.y = suelo(pos.x, pos.z) + ROCE; normal.set(0, 1, 0); ponerNave(); for (var i = 0; i < 26; i++) { b.set(Math.random() - 0.5, Math.random(), Math.random() - 0.5).multiplyScalar(9); humo.echar(pos, b, [0.5, 2.4, 3], 0.7, 0.5, 0.2, 0.9, 5); } c.aviso("Nave reparada", "Pulsa [E] para volver a pilotarla"); } };
        return { type: "gameplay", text: "Horizonte-I", btn: "Pilotar [E]", run: abordar };
      },
      cerrar: function () { volando(false); if (cruce) cruce.cerrar(); cartel.remove(); dom.vrHud.style.display = ""; cam.near = 0.1; cam.fov = 58; cam.updateProjectionMatrix(); velar(0); dom.entryFx.classList.remove("show"); }
    };
  }
  window.VueloContinuo = { PLANETAS: PLANETAS, iniciar: iniciar };
})();
