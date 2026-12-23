/**
 * Llegada pilotada a un planeta: cruce de la atmósfera, vuelo libre, aterrizaje o choque, y salida a pie.
 * universo.js crea un vuelo por visita y le cede cada fotograma mientras la nave manda.
 *
 * Cada planeta se da de alta en PLANETAS y su mundo ofrece (en userData de su grupo):
 *   listo(), fallo(), altura(x,z), agua, hondo(x,z) (>0 en el agua), libre(x,z), choque(x,y,z) (nombre de lo tocado o null)
 */
(function () {
  "use strict";
  var PLANETAS = {
    "gliese-667-c-c": {
      llegada: { x: 285, y: 128, z: 318, yaw: 0.80, pitch: -0.19 }, // lejos y en alto: río y pradera delante, ciudad al fondo y sierra con la cascada a la izquierda
      limite: 1050, techo: 540, pisable: 256, copas: 13,
      tierra: [[0.075, 0.12, 0.03], [0.20, 0.19, 0.10]], mar: [0.008, 0.055, 0.085], aire: [0.28, 0.55, 0.95], nube: [0.86, 0.90, 0.92]
    }
  };
  var CRUCERO = 38, TURBO = 85, ROCE = 1.95; // m/s, m/s y altura del tren bajo el centro de la nave
  var MAX_V = 11, MAX_H = 20, MAX_GOLPE = 16; // lo que aguanta: caída, arrastre y golpe contra algo
  var CRUCE_MIN = 11; // segundos
  function lim(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function suave(a, b, x) { var t = lim((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  // ---------- cruce de la atmósfera: se dibuja en su propia escena, ligera, mientras el planeta se monta ----------
  var RUIDO = [
    "float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }",
    "float rr(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }",
    "float fb(vec2 p){ float a=0.,w=.5; for(int i=0;i<4;i++){ a+=w*rr(p); p=p*2.03+17.; w*=.5; } return a/.9375; }"
  ].join("\n");
  function crearCruce(THREE, P, nave, entorno) {
    var V = function (a) { return new THREE.Vector3(a[0], a[1], a[2]); }, escena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(55, 1, 0.1, 400);
    var u = { p: { value: 0 }, t: { value: 0 }, asp: { value: 1 }, giro: { value: 0 }, gu: { value: 0 }, ti1: { value: V(P.tierra[0]) }, ti2: { value: V(P.tierra[1]) }, mar: { value: V(P.mar) }, aire: { value: V(P.aire) }, nube: { value: V(P.nube) } };
    var fondo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: u, depthTest: false, depthWrite: false, vertexShader: "varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,1.,1.); }",
      fragmentShader: "uniform float p,t,asp,giro,gu; uniform vec3 ti1,ti2,mar,aire,nube; varying vec2 v;\n" + RUIDO + [
        "float zoom(vec2 q,float L){ float f=floor(L), k=L-f; return mix(fb(q*exp2(f)),fb(q*exp2(f+1.)),k); }", // el detalle crece al acercarse
        "void main(){",
        "  vec2 s=v*vec2(asp,1.)*.52; float cg=cos(giro), sg=sin(giro); s=mat2(cg,-sg,sg,cg)*s;",
        "  float h=mix(.42,.0012,pow(smoothstep(-.12,.80,p),.55)), inc=mix(.50,.16,smoothstep(0.,.75,p)); vec3 d=normalize(vec3(s.x+gu,s.y,-1.)); d=vec3(d.x,d.y*cos(inc)+d.z*sin(inc),d.z*cos(inc)-d.y*sin(inc));",
        "  float R=1.+h, b=R*d.y, c=R*R-1., q=b*b-c; vec3 sol=normalize(vec3(.45,.42,-.8)); float dens=exp(-h/.045), cs=max(dot(d,sol),0.);",
        "  vec3 col=vec3(0.); vec2 e=floor(vec2(atan(d.x,-d.z),asin(d.y))*230.); float es=step(.9965,hh(e))*hh(e+3.); col+=vec3(.8,.9,1.)*es*(1.-smoothstep(.0,.5,dens));",
        "  bool hit=q>0.&&b<0.; float ha=hit?0.:max(length(vec3(0.,R,0.)+d*max(-b,0.))-1.,0.);",
        "  col+=aire*(exp(-ha/.010)*1.1+exp(-ha/.035)*.42)*(.55+.9*cs)*(hit?0.:1.); col=mix(col,mix(aire*1.25+.12,aire*.42,smoothstep(0.,.55,d.y)),dens*(hit?0.:1.));",
        "  col+=vec3(1.5,1.1,.75)*(pow(cs,900.)*8.+pow(cs,40.)*.25)*(hit?0.:1.);",
        "  if(hit){ float tt=-b-sqrt(q); vec3 n=vec3(0.,R,0.)+d*tt; vec2 g=vec2(n.x,n.z-t*.012*(h+.02)*6.); float L=clamp(log2(1.6/h),1.,11.);",
        "    float co=fb(g*2.6+4.), re=zoom(g,L), r2=zoom(g+3.,L+2.), ti=smoothstep(.47,.53,co+(re-.5)*.22);",
        "    vec3 k=mix(mar*(.8+r2*.5),mix(ti1,ti2,smoothstep(.42,.68,re))*(.55+r2*.9),ti); float nb=smoothstep(.50,.72,zoom(g*1.7+vec2(t*.003,9.),L-.6)*.62+co*.2+zoom(g*1.7+7.,L+1.5)*.22);",
        "    float lz=max(dot(n,sol),0.); k=k*(.25+1.5*lz); k+=vec3(1.,.8,.55)*pow(max(dot(reflect(d,n),sol),0.),60.)*(1.-ti)*(1.-nb)*.9; k=mix(k,nube*(.55+.75*lz)*(.82+.3*r2),nb*.94);",
        "    float ai=1.-exp(-tt*(.55+dens*2.2)); col=mix(k,aire*(.75+.3*cs)+.10*dens,clamp(ai+pow(1.-max(dot(-d,n),0.),5.)*.6,0.,1.)); }",
        // plasma que el aire arranca del morro
        "  float ca=smoothstep(.10,.26,p)*(1.-smoothstep(.46,.62,p)); if(ca>0.){ vec2 w=v*vec2(asp,1.)-vec2(0.,-.12); float r=length(w), lo=log(r+.02); vec2 di=w/(r+.001); float f=rr(di*7.+vec2(lo*1.3-t*4.,lo-t*3.))*.6+rr(di*23.+vec2(lo*2.-t*8.,-lo*1.5+t*7.))*.4;",
        "    col+=ca*(vec3(2.6,.75,.16)*pow(f,3.)*smoothstep(.25,1.1,r)*.50+vec3(1.4,.36,.07)*exp(-r*2.4)*.16); }",
        // mar de nubes: se entra, se atraviesa y se queda ahí hasta que el planeta está montado
        "  float bl=smoothstep(.62,.80,p); if(bl>0.){ vec2 w=v*vec2(asp,1.)-vec2(0.,.05); float r=length(w)+.03, an=atan(w.y,w.x)*1.2732; float z=1.1/r+t*1.7; float f=fb(vec2(cos(an*.7854)*2.4+3.,z*.8))*.5+fb(vec2(sin(an*.7854)*2.4+9.,z*1.7+5.))*.5; f=mix(f,.62,smoothstep(2.,14.,1./r));",
        "    vec3 nu=mix(nube*vec3(.50,.58,.66),nube*1.06,smoothstep(.28,.72,f)); nu+=vec3(.20,.13,.05)*pow(cs,6.); col=mix(col,nu,bl*mix(smoothstep(.36,.60,f+bl*.42),1.,smoothstep(.72,.84,p))); }",
        "  gl_FragColor=vec4(col*smoothstep(0.,.05,p),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}"
      ].join("\n")
    }));
    fondo.frustumCulled = false; fondo.renderOrder = -10; escena.add(fondo);
    escena.environment = entorno; escena.add(new THREE.HemisphereLight(0xcfe4ff, 0x4a5a50, 1.6)); var sol = new THREE.DirectionalLight(0xfff0da, 3.2); sol.position.set(4, 6, -5); escena.add(sol);
    var brasa = new THREE.PointLight(0xff7a2a, 0, 30, 1.4); brasa.position.set(0, -2.4, -20); escena.add(brasa);
    nave.scale.setScalar(1.0); escena.add(nave);
    // onda de choque: capa de plasma que envuelve la nave
    var pf = []; for (var i = 0; i <= 16; i++) { var k = i / 16; pf.push(new THREE.Vector2(0.05 + Math.sqrt(k) * 3.1, -3.9 + k * 10)); }
    var onda = new THREE.Mesh(new THREE.LatheGeometry(pf, 48).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { t: u.t, ca: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: "varying vec2 q; varying vec3 n,w; void main(){ q=uv; n=normalize(normalMatrix*normal); vec4 m=modelViewMatrix*vec4(position,1.); w=normalize(-m.xyz); gl_Position=projectionMatrix*m; }",
      fragmentShader: "uniform float t,ca; varying vec2 q; varying vec3 n,w;\n" + RUIDO + "\nvoid main(){ float a=q.x*6.2831, k=q.y; vec2 c=vec2(cos(a),sin(a))*3.; float f=rr(vec2(c.x*2.+c.y,k*5.-t*11.))*.6+rr(vec2(c.y*4.-c.x,k*14.-t*23.))*.4, bo=pow(1.-abs(dot(n,w)),1.6); float I=ca*(1.-smoothstep(.15,1.,k))*(bo*.8+.12)*smoothstep(.25,.75,f); gl_FragColor=vec4(mix(vec3(1.5,.32,.05),vec3(2.2,1.5,.9),pow(1.-k,5.))*I*.45,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}"
    }));
    escena.add(onda);
    return {
      escena: escena, cam: cam,
      mover: function (p, t, giro, guino, asp) {
        var ca = suave(0.10, 0.26, p) * (1 - suave(0.46, 0.62, p)), tie = ca * 0.10 + suave(0.62, 0.8, p) * 0.03;
        u.p.value = p; u.t.value = t; u.asp.value = asp; u.giro.value = -giro * 0.35; u.gu.value = guino; onda.material.uniforms.ca.value = ca; brasa.intensity = ca * 90 * (0.8 + 0.2 * Math.sin(t * 31));
        nave.position.set(Math.sin(t * 0.7) * 0.25 - giro * 1.4 + Math.sin(t * 47) * tie, -1.5 + Math.sin(t * 0.9) * 0.18 + Math.cos(t * 53) * tie, -12.5); nave.rotation.set(0.10 + ca * 0.16 + Math.sin(t * 39) * tie * 0.12, -guino * 0.7, giro + Math.sin(t * 1.1) * 0.05, "YXZ");
        onda.position.copy(nave.position); onda.rotation.copy(nave.rotation);
        cam.position.set(Math.sin(t * 43) * tie * 0.6, Math.cos(t * 37) * tie * 0.6, 0); cam.aspect = asp; cam.updateProjectionMatrix();
      },
      cerrar: function () { escena.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
    };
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
   *      construir() (monta la superficie y devuelve { mundo, nave, raiz }), orbita() }
   */
  function iniciar(c) {
    var THREE = c.THREE, P = PLANETAS[c.id], S = c.state, dom = c.dom, cam = c.camera, W = null, nave = null, raiz = null, humo = null;
    var fase = "cruce", t = 0, p = 0, cuadro = 0, v = 0, vel = new THREE.Vector3(), pos = new THREE.Vector3(P.llegada.x, P.llegada.y, P.llegada.z), giro = 0, yaw = P.llegada.yaw, inc = P.llegada.pitch, guino = 0;
    var tf = 0, velo = 0, camP = new THREE.Vector3(), mira = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), eu = new THREE.Euler(0, 0, 0, "YXZ"), normal = new THREE.Vector3(0, 1, 0), rota = false, humea = 0, cartel = null, avisado = 0, mandos = 0, primera = true;
    var cruce = crearCruce(THREE, P, c.crearNave(1, false), c.entorno);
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
      nave.position.copy(pos); nave.rotation.copy(eu);
      var cerca = W && pos.y - suelo(pos.x, pos.z) < 45; nave.userData.tren.forEach(function (o) { o.visible = cerca || fase !== "vuelo"; });
      var e = fase === "vuelo" ? 0.35 + v / 45 : 0.12; nave.userData.thrusters.forEach(function (o, i) { o.visible = fase === "vuelo"; o.material.opacity = i % 2 ? 0.95 : 0.6; o.scale.set(0.9, e + Math.sin(t * 27 + i) * 0.08, 0.9); });
    }
    function entrar() { // el mundo está listo: aparece lejos y en alto
      fase = "vuelo"; tf = 0; velo = 1; v = CRUCERO; S.surfYaw = yaw; S.surfPitch = inc; S.surfScrollVel = 0; /* montar la superficie los cambia */ cruce.cerrar(); cruce = null; dom.vrHud.style.display = "none"; cam.near = 0.8; cam.fov = 58; cam.updateProjectionMatrix(); primera = true; cartel.style.display = ""; mandos = t;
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
      var antes = yaw; yaw += (S.surfYaw - yaw) * (1 - Math.exp(-dt * 4.5)); inc += (S.surfPitch - inc) * (1 - Math.exp(-dt * 4.5));
      giro += (lim((yaw - antes) / Math.max(dt, 1e-3) * 0.55, -0.75, 0.75) - giro) * (1 - Math.exp(-dt * 5));
      var alto = pos.y - ROCE - suelo(pos.x, pos.z), fuerza = sube > 0 ? 16 + Math.max(0, alto) * 0.08 : Math.min(26, 2.5 + Math.max(0, alto) * 0.45); // al bajar con Q la nave frena sola cerca del suelo
      vel.set(-Math.sin(yaw) * Math.cos(inc) * v, Math.sin(inc) * v, -Math.cos(yaw) * Math.cos(inc) * v); guino += (sube * fuerza - guino) * (1 - Math.exp(-dt * 3.5)); if (sube < 0) guino = Math.max(guino, -fuerza); vel.y += guino;
      eu.set(inc * lim(Math.abs(v) / 14, 0, 1), yaw, giro);
      var n = Math.max(1, Math.ceil(vel.length() * dt / 0.9)), paso = dt / n;
      for (var i = 0; i < n; i++) {
        b.copy(pos); pos.addScaledVector(vel, paso);
        var r = Math.hypot(pos.x, pos.z); if (r > P.limite) { pos.x *= P.limite / r; pos.z *= P.limite / r; if (t - avisado > 6) { avisado = t; c.aviso("Límite de la zona explorada", "Da la vuelta hacia la ciudad"); } }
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
      var y = fase === "vuelo" ? yaw : S.surfYaw, x = fase === "vuelo" ? inc : S.surfPitch, d = 14.5 + v * 0.05 + (fase === "estrellada" ? 5 + tf * 2 : 0), lejos = Math.cos(x) * d;
      a.set(pos.x + Math.sin(y) * lejos, pos.y + 4.0 - Math.sin(x) * d, pos.z + Math.cos(y) * lejos); if (W) a.y = Math.max(a.y, suelo(a.x, a.z) + 1.4);
      for (var i = 0; W && i < 8 && fase !== "vuelo" && W.choque(a.x, a.y, a.z); i++) a.lerp(pos, 0.12);
      b.set(pos.x - Math.sin(y) * 26, pos.y + 1.6 + Math.sin(x) * 26, pos.z - Math.cos(y) * 26); if (fase === "estrellada") a.y += 5; if (fase !== "vuelo") b.lerp(pos, 0.75).y += 0.8;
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
          var k = tecla(), lado = k("a", "arrowleft") - k("d", "arrowright"); giro += (lado * 0.5 - giro) * Math.min(1, dt * 2.5); guino = lim(guino - lado * dt * 0.12, -0.3, 0.3);
          if (++cuadro === 3) { var r = c.construir(); W = r.mundo; nave = r.nave; raiz = r.raiz; humo = crearHumo(THREE); raiz.add(humo.malla); eu.set(0, yaw, 0); ponerNave(); camara(0.016); S.surfPos.copy(pos); return; } // el planeta se monta por tramos detrás del cruce
          var listo = W && (W.listo() || W.fallo()); p = Math.min(p + dt / CRUCE_MIN * (listo || p < 0.86 ? 1 : 0.15), listo ? 1 : 0.97); // sigue bajando mientras se monta, sin quedarse quieta
          if (W) { cam.position.copy(camP); cam.lookAt(mira); }
          var km = 0.3 + 118 * Math.pow(1 - Math.min(p, 0.97) / 0.97, 2.6);
          dom.vrHud.innerHTML = (p < 0.12 ? "APROXIMACIÓN A " : p < 0.60 ? "ENTRADA EN LA ATMÓSFERA · " : "ATRAVESANDO LAS NUBES · ") + "<b>" + c.nombre.toUpperCase() + "</b> · ALTURA " + (km >= 10 ? Math.round(km) : km.toFixed(1)) + " km" + (p >= 0.86 && !listo ? " · buscando un claro " + Math.round(100 * (W && W.avance ? W.avance() : 0)) + " %" : "");
          if (p >= 1 && listo) entrar(); // sin fundido: la bajada sigue sin corte
          return;
        }
        if (velo > 0) velo = Math.max(0, velo - dt / 2.2);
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
      render: function (R) { cruce.mover(p, t, giro, guino, cam.aspect); R.setRenderTarget(null); R.render(cruce.escena, cruce.cam); },
      accion: function () { // lo que ofrece la tecla E
        if (fase === "posada") return { type: "gameplay", text: "[Espacio] despegar", btn: "Bajar [E]", run: function () { aPie(); c.aviso("Explora a pie", "Vuelve a la nave y pulsa [E] para pilotarla de nuevo"); } };
        if (fase !== "pie" || Math.hypot(S.surfPos.x - pos.x, S.surfPos.z - pos.z) > 17) return null;
        if (rota) return { type: "gameplay", text: "La nave está dañada", btn: "Reparar [E]", run: function () { rota = false; eu.set(0, yaw, 0); pos.y = suelo(pos.x, pos.z) + ROCE; normal.set(0, 1, 0); ponerNave(); for (var i = 0; i < 26; i++) { b.set(Math.random() - 0.5, Math.random(), Math.random() - 0.5).multiplyScalar(9); humo.echar(pos, b, [0.5, 2.4, 3], 0.7, 0.5, 0.2, 0.9, 5); } c.aviso("Nave reparada", "Pulsa [E] para volver a pilotarla"); } };
        return { type: "gameplay", text: "Horizonte-I", btn: "Pilotar [E]", run: abordar };
      },
      cerrar: function () { volando(false); if (cruce) cruce.cerrar(); cartel.remove(); dom.vrHud.style.display = ""; cam.near = 0.1; cam.fov = 58; cam.updateProjectionMatrix(); velar(0); dom.entryFx.classList.remove("show"); }
    };
  }
  window.VueloPlaneta = { PLANETAS: PLANETAS, iniciar: iniciar };
})();
