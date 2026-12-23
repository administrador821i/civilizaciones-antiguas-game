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
    },
    "gliese-163-d": { // llegada alta hacia el sur-sureste: ciudad y mar, glaciar a la izquierda
      llegada: { x: 200, y: 128, z: 260, yaw: 0.31, pitch: -0.19 },
      limite: 6000, techo: 540, pisable: 6000, copas: 0, llano: true, // sin límite de 1050 m: el terreno lejano llega a 5 km

      tierra: [[0.22, 0.25, 0.30], [0.12, 0.15, 0.20]], mar: [0.03, 0.10, 0.16], aire: [0.18, 0.45, 1.0], nube: [0.97, 0.92, 0.90],
      // ciudad vista desde el espacio: a (centro de la ciudad, unitario), n0/nf (ángulo de la nadir hacia atrás/llegada), escala = radio en unidades de escena
      // tilt: la cámara cabecea con la altura para que el horizonte quede en el tercio alto (inc = ángulo del horizonte + tilt)
      // zoom: tamaño de la ciudad por tramos (p → factor). Se aplica sobre su centro; el sombreador de la placa y las nubes usan el mismo tamaño
      ciudad: { a: [0.20, 0.96, -0.20], n0: 0.22, nf: 0.05, hf: 0.03, desp: 0.68, tilt: 0.17, escala: 9, duracion: 14, K: 0.03, zoom: [[0.05, 1.8], [0.2, 1.8], [0.35, 1.75], [0.5, 1.5], [0.65, 1.55], [0.72, 1.45], [0.95, 1.45]] }
    }
  };
  var CRUCERO = 38, TURBO = 85, ROCE = 1.95; // m/s, m/s y altura del tren bajo el centro de la nave
  var MAX_V = 11, MAX_H = 20, MAX_GOLPE = 16; // lo que aguanta: caída, arrastre y golpe contra algo
  var CRUCE_MIN = 11; // segundos
  function lim(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function suave(a, b, x) { var t = lim((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  // la normal de la placa forma 67,5 grados con la dirección hacia la cámara: la placa se ve 22,5 grados sobre su plano
  var INCL_CIUDAD = 67.5 * Math.PI / 180;
  var NUBE_MEDIA = "#bdc1c4"; // color medio de la nube: funde el paso al mundo (0,8 s)
  function envolver(x) { return x - 2 * Math.PI * Math.round(x / (2 * Math.PI)); }
  function zoomCiudad(Z, p) { // tramos lineales de [p, factor]
    for (var i = 1; i < Z.length; i++) if (p <= Z[i][0]) { var a = Z[i - 1], b = Z[i]; return a[1] + (b[1] - a[1]) * lim((p - a[0]) / (b[0] - a[0]), 0, 1); }
    return Z[Z.length - 1][1];
  }

  // ---------- cruce de la atmósfera: se dibuja en su propia escena, ligera, mientras el planeta se monta ----------
  var RUIDO = [
    "float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }",
    "float rr(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }",
    "float fb(vec2 p){ float a=0.,w=.5; for(int i=0;i<4;i++){ a+=w*rr(p); p=p*2.03+17.; w*=.5; } return a/.9375; }"
  ].join("\n");
  // Ciudad orbital (gliese-163-d): modelo de Blender precargado una vez. Radio de placa 1, origen en el centro, Y arriba.
  // Se pasa 1) cielo y planeta (sombreador), 2) la ciudad como geometría opaca, 3) mar de nubes por delante, y la nave en su propia pasada.
  var CIUDAD_GLB = "assets/blender/gliese_163d/orbital_ciudad.glb", ciudadGlb = null;
  function precargarCiudad(THREE) {
    if (!ciudadGlb) ciudadGlb = new Promise(function (res) {
      if (!THREE.GLTFLoader) return res(null);
      new THREE.GLTFLoader().load(CIUDAD_GLB, function (gltf) { res(gltf.scene); }, undefined, function (err) { console.warn("[vuelo_planeta] sin ciudad orbital:", err); res(null); });
    });
    precargarNubes(THREE); // el mar de nubes llega junto con la ciudad; mientras, la capa queda vacía
    return ciudadGlb;
  }
  // mar de nubes horneado (blender_scripts/gliese_163d/41_mar_nubes.py): R densidad, G luz directa, B oclusión. Datos lineales, sin sRGB
  var NUBES_TEX = "assets/blender/gliese_163d/mar_nubes.webp", nubesTex = null;
  function precargarNubes(THREE) {
    if (!nubesTex) nubesTex = new Promise(function (res) {
      new THREE.TextureLoader().load(NUBES_TEX, function (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.colorSpace = THREE.NoColorSpace; res(t); }, undefined, function (err) { console.warn("[vuelo_planeta] sin mar de nubes:", err); res(null); });
    });
    return nubesTex;
  }
  // el color de vértice R guarda la oclusión horneada; se multiplica sobre el color base
  function ajustarAO(m) {
    if (m.userData.aoR) return; m.userData.aoR = true; m.vertexColors = true;
    var previo = m.onBeforeCompile;
    m.onBeforeCompile = function (sh) { if (previo) previo(sh); sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", "#if defined( USE_COLOR )\n  diffuseColor.rgb *= vColor.r;\n#endif"); };
    m.needsUpdate = true;
  }
  function crearCiudad(THREE, C) {
    var K = C.K;
    var V = function (x, y, z) { return new THREE.Vector3(x, y, z); }, A = V(C.a[0], C.a[1], C.a[2]).normalize();
    var B = new THREE.Vector3().crossVectors(A, V(0, 0, 1)).normalize(), T = new THREE.Vector3().crossVectors(A, B).normalize();
    var Q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), SC = new THREE.Vector3(K, K, K), uSol = { value: V(0, 1, 0) };
    var g = new THREE.Group(); g.name = "ciudad_3d"; g.matrixAutoUpdate = false;
    var sitio = null;
    return {
      g: g, A: A, B: B, T: T, sol: uSol,
      // el centro de la placa va en A con Y hacia la normal; se coloca cuando el GLB llega, aunque el cruce ya vaya
      poner: function (modelo) {
        if (sitio) return;
        Q.setFromUnitVectors(V(0, 1, 0), A); M4.compose(A, Q, SC);
        sitio = modelo.clone(true); sitio.matrixAutoUpdate = false; sitio.matrix.copy(M4);
        sitio.traverse(function (o) { if (o.isMesh) [].concat(o.material).forEach(function (m) { if (m) ajustarAO(m); }); });
        g.add(sitio);
      },
      cerrar: function () { g.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); }
    };
  }

  // Pasada 1 (ciudad): cielo, plasma, planeta con la placa de la ciudad y los discos del planeta rosado y la luna.
  // Presupuesto de fbm por píxel: suelo 1 + plasma 1 (nunca a la vez con las nubes) y nubes 4 = 6 como máximo.
  var CIUDAD_FONDO_FS = [
    "uniform float p,t,asp,giro,gu,uh,uinc,uK; uniform vec3 er,eu,ef,sol,uB,uT,ti1,ti2,mar,aire,nube; varying vec2 v;",
    RUIDO,
    "void main(){",
    "  vec2 s=v*vec2(asp,1.)*.52; float cg=cos(giro), sg=sin(giro); s=mat2(cg,-sg,sg,cg)*s;",
    "  float h=uh, R=1.+h; vec3 dl=normalize(vec3(s.x+gu,s.y,-1.)); vec3 d=dl.x*er+(dl.y*cos(uinc)+dl.z*sin(uinc))*eu+(dl.z*cos(uinc)-dl.y*sin(uinc))*ef;",
    "  float b=R*dot(d,eu), c=R*R-1., q=b*b-c; vec3 C0=R*eu; float hm=(q>0.&&b<0.)?1.:0.;",
    "  float cs=max(dot(d,sol),0.), dens=exp(-h/.045);",
    "  vec3 col=vec3(0.);",
    // estrellas redondas: un disco pequeño dentro de cada celda, no un cuadrado de un píxel
    "  vec2 se=vec2(atan(d.x,-d.z),asin(d.y))*230.; vec2 ce=floor(se); float es=step(.9965,hh(ce))*(1.-smoothstep(.16,.30,length(fract(se)-.5-(vec2(hh(ce+3.),hh(ce+7.))-.5)*.5)));",
    "  col+=vec3(.8,.9,1.)*es*1.4*(1.-smoothstep(0.,.5,dens));",
    "  float ha=hm>.5?0.:max(length(C0+d*max(-b,0.))-1.,0.);",
    "  col+=aire*(exp(-ha/.010)*1.1+exp(-ha/.035)*.42)*(.55+.9*cs)*(1.-hm); col+=vec3(.16,.52,1.)*exp(-ha/.0065)*1.7*(1.-hm);",
    "  col=mix(col,mix(aire*1.25+.12,aire*.42,smoothstep(0.,.55,d.y)),dens*(1.-hm));",
    "  col+=vec3(1.5,1.1,.75)*(pow(cs,900.)*8.+pow(cs,40.)*.25)*(1.-hm);",
    // plasma: el aire se arranca del morro; al centro (donde está la nave) casi no tapa
    "  float ca_=smoothstep(.10,.26,p)*(1.-smoothstep(.46,.62,p));",
    "  if(ca_>0.){ vec2 w=v*vec2(asp,1.)-vec2(0.,-.12); float r=length(w), lo=log(r+.02); vec2 di=w/(r+.001); float f=rr(di*7.+vec2(lo*1.3-t*4.,lo-t*3.));",
    "    col+=ca_*(vec3(2.6,.75,.16)*pow(f,3.)*smoothstep(.25,1.1,r)*.07+vec3(1.4,.36,.07)*exp(-r*2.4)*.02*smoothstep(.12,.6,r)); }",
    "  if(hm>.5){ float tt=-b-sqrt(q); vec3 n=C0+d*tt;",
    "    float lz=max(dot(n,sol),0.); vec2 gl=n.xz;",
    "    float tie=rr(gl*4.+vec2(3.,8.)); float tierra=smoothstep(.46,.54,tie+(hh(floor(gl*240.))-.5)*.06);",
    "    vec3 k=mix(mar*(.7+.5*lz),mix(ti1,ti2,smoothstep(.42,.7,tie))*(.4+.9*lz),tierra);",
    "    vec2 g=vec2(dot(n,uB),dot(n,uT))/uK; float rq=length(g), aq=atan(g.y,g.x);",
    "    float zona=(1.-smoothstep(.93,1.02,rq))*(1.-smoothstep(.6,.7,p));", // el suelo bajo la placa se apaga al acercarse: la ciudad 3D lo sustituye y no deja franjas oscuras entre nubes
    "    float an=0.; for(int i=0;i<3;i++){ an=max(an,1.-smoothstep(0.,.008,abs(rq-(.30+float(i)*.27)))); }",
    "    float av=(1.-smoothstep(0.,.012,abs(fract(aq*2.5465+.5)-.5)*.3927*max(rq,.03)))*zona;",
    "    float man=step(.93,hh(floor(g*90.)+1.)), col2=step(.5,hh(floor(g*90.)+9.));",
    "    k=mix(k,vec3(.10,.12,.15)*(.5+.6*lz),zona*.8);",
    "    k+=mix(vec3(1.,.64,.34),vec3(.42,.95,1.),col2)*man*zona*(1.-.5*lz)*.9;",
    "    k+=vec3(.42,.95,1.)*an*zona*(.4+.8*(1.-lz))+vec3(1.,.72,.42)*av*(.4+.9*(1.-lz));",
    "    float ai=1.-exp(-tt*(.55+dens*2.2));",
    "    col=mix(k,aire*(.75+.3*cs)+.10*dens,clamp(ai+pow(1.-max(dot(-d,n),0.),5.)*.6,0.,1.)); }",
    // planeta rosado en fase (asoma arriba a la izquierda) y luna pequeña: discos con sombreado de esfera
    "  vec2 mv=v*vec2(asp,1.);",
    // planeta triple de grande (radio .51), cortado por el horizonte; terminador suave y bandas tenues
    // grande y a la izquierda: el borde iluminado mira al sol de la izquierda; el resto cae en penumbra marrón violácea
    "  vec2 bp=(mv-vec2(-.80,.30))/.80; float rb=length(bp); vec3 nb=vec3(bp,sqrt(max(1.-rb*rb,.0001)));",
    "  float lb=max(dot(nb,normalize(vec3(-.80,.25,.55))),0.);",
    "  float ban=.9+.1*sin(bp.y*20.+sin(bp.x*3.)*1.3);",
    "  vec3 pl=mix(vec3(.16,.09,.14),mix(vec3(.80,.44,.50),vec3(1.,.78,.70),smoothstep(.5,1.,lb)),smoothstep(.10,.62,lb))*mix(1.,ban,.6);",
    "  col=mix(col,pl,(1.-smoothstep(.985,1.01,rb))*(1.-hm));",
    "  vec2 bm=(mv-vec2(.58,.60))/.03; float rm=length(bm); vec3 nm=vec3(bm,sqrt(max(1.-rm*rm,.0001)));",
    "  float lm=max(dot(nm,normalize(vec3(.75,-.45,.5))),0.);",
    "  col=mix(col,vec3(.45,.48,.56)*(.08+.92*lm),(1.-smoothstep(.97,1.02,rm))*(1.-hm));",
    "  gl_FragColor=vec4(col*smoothstep(0.,.05,p),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}"
  ].join("\n");
  // Pasada 3 (ciudad): capa de nubes en una cáscara a 0.014 sobre el suelo. Densidad con deformación de dominio
  // (4 octavas en total: 1 deformación, 2 de forma y 1 muestra hacia el sol para el sombreado propio).
  var CIUDAD_NUBES_FS = [
    "uniform float p,t,asp,giro,gu,uh,uinc,cov,cb,rb,uK,hu; uniform vec3 er,eu,ef,sol,aire,uB,uT; uniform sampler2D nub; varying vec2 v;",
    "mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }",
    // mar de nubes horneado: tres escalas con giros distintos (el mosaico no se ve); Z acerca el detalle al bajar
    "vec3 mar(vec2 g, float Z){",
    "  vec3 a=texture2D(nub,rot(.31)*g*(.42*Z)+vec2(.13,.71)).rgb;",
    "  vec3 b=texture2D(nub,rot(1.27)*g*(1.3*Z)+vec2(.42,.08)).rgb;",
    "  vec3 c=texture2D(nub,rot(2.06)*g*(3.9*Z)+vec2(.77,.35)).rgb;",
    "  return a*.56+b*.29+c*.15; }",
    // una capa a radio Rk: la cobertura cv sube o baja el umbral; R densidad, G luz con sombras, B oclusión
    "vec4 capa(vec3 n, vec3 d, float Rk, float tt, float cv, float Z, float vel){",
    // a la izquierda más muestras por radio: la nube sale nítida donde da el sol de amanecer
    "  vec2 g=vec2(dot(n,uB),dot(n,uT)); float Rr=1.+uh, bq=Rr*dot(d,eu), qs=max(bq*bq-(Rr*Rr-1.),0.); vec3 ns=normalize(Rr*eu+d*(-bq-sqrt(qs))); float rc=length(vec2(dot(ns,uB),dot(ns,uT)))/uK;", // distancia al centro de la placa, en radios de placa
    "  vec3 m=mar(g+vec2(t*vel,-t*vel*.6),Z); float th=.56-.34*cv, a=smoothstep(th,th+.22,m.r);",
    // claro del tamaño de la placa: la nube la rodea y tapa su borde en jirones (el ruido de la nube rompe el borde)
    "  a*=mix(1.,mix(.06,1.,smoothstep(.96,1.12,rc+(m.r-.5)*.5)),hu);",
    // de 1,6 km en adelante la nube es un manto blanco sin huecos: jirones suaves, nunca agujeros oscuros
    "  a=mix(a,smoothstep(.2,.7,m.r+.25),smoothstep(.74,.86,p));",
    "  if(a<.002) return vec4(0.);",
    // amanecer crema y rosado en la luz de la izquierda; azul petróleo a la derecha; blanco al final
    // corte crema/petróleo ancho y roto por la nube (no línea vertical)
    "  float iz=smoothstep(.7,-.7,dot(d,er)+(m.r-.5)*.9);",
    "  vec3 cI=mix(mix(vec3(.36,.26,.32),vec3(.86,.56,.56),smoothstep(0.,.55,m.g)),vec3(1.,.88,.76),smoothstep(.55,1.,m.g));",
    "  vec3 cD=mix(mix(vec3(.08,.18,.23),vec3(.16,.37,.43),smoothstep(0.,.55,m.g)),vec3(.30,.52,.56),smoothstep(.55,1.,m.g));",
    "  vec3 cl=mix(cD,cI,iz)*(.55+.45*m.b);",
    "  cl=mix(cl,vec3(.93,.95,.97)*(.62+.38*m.g)*(.75+.25*m.b),smoothstep(.74,.88,p));",
    "  float cs=max(dot(d,sol),0.);",
    "  cl+=vec3(.30,.14,.06)*pow(cs,6.);",
    "  cl=mix(cl,aire*1.1,1.-exp(-tt*.2));",
    "  return vec4(cl,clamp(a*1.2,0.,1.));",
    "}",
    "void main(){",
    "  vec2 s=v*vec2(asp,1.)*.52; float cg=cos(giro), sg=sin(giro); s=mat2(cg,-sg,sg,cg)*s;",
    "  vec3 dl=normalize(vec3(s.x+gu,s.y,-1.)); vec3 d=dl.x*er+(dl.y*cos(uinc)+dl.z*sin(uinc))*eu+(dl.z*cos(uinc)-dl.y*sin(uinc))*ef;",
    "  float R=1.+uh, Z=mix(2.4,3.4,smoothstep(.30,.04,uh)), b=R*dot(d,eu);", // muestreo alto también lejos: la nube no se ve ampliada
    // capa baja (1.014): la niebla de nubes sobre el mar, siempre
    "  vec4 A=vec4(0.);",
    "  float qa=b*b-(R*R-1.014*1.014);",
    "  if(qa>0.&&b<0.){ float tt=-b-sqrt(qa); vec3 n=normalize(R*eu+d*tt); A=capa(n,d,1.014,tt,cov,Z,.006); }",
    // capa alta (rb): jirones que pasan junto a la cámara; solo mientras el planeta se acerca
    "  vec4 B=vec4(0.);",
    "  if(cb>0.){ float qb=b*b-(R*R-rb*rb); if(qb>0.&&b<0.){ float tb=-b-sqrt(qb); vec3 nb=normalize(R*eu+d*tb);",
    "    B=capa(nb,d,rb,tb,cb,Z*.7,.02); } }",
    // composición de atrás adelante: la capa alta va por delante
    "  float al=B.a+A.a*(1.-B.a); vec3 cc=al>0.?(B.rgb*B.a+A.rgb*A.a*(1.-B.a))/al:vec3(0.);",
    "  gl_FragColor=vec4(cc,al);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}"
  ].join("\n");

  function crearCruce(THREE, P, nave, entorno) {
    var V = function (a) { return new THREE.Vector3(a[0], a[1], a[2]); }, escena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(55, 1, 0.1, 400);
    var C = P.ciudad, ciudad = C ? crearCiudad(THREE, C) : null;
    var u = { p: { value: 0 }, t: { value: 0 }, asp: { value: 1 }, giro: { value: 0 }, gu: { value: 0 }, ti1: { value: V(P.tierra[0]) }, ti2: { value: V(P.tierra[1]) }, mar: { value: V(P.mar) }, aire: { value: V(P.aire) }, nube: { value: V(P.nube) },
      eu: { value: new THREE.Vector3(0, 1, 0) }, ef: { value: new THREE.Vector3(0, 0, 1) }, er: { value: new THREE.Vector3(1, 0, 0) }, uh: { value: 0 }, uinc: { value: 0 }, ca: { value: new THREE.Vector2() },
      uK: { value: C ? C.K : 1 }, cov: { value: 1 }, sol: ciudad ? ciudad.sol : { value: new THREE.Vector3(0, 1, 0) }, uB: { value: ciudad ? ciudad.B : new THREE.Vector3(1, 0, 0) }, uT: { value: ciudad ? ciudad.T : new THREE.Vector3(0, 0, 1) }, cb: { value: 0 }, rb: { value: 1.02 }, hu: { value: 1 },
      nub: { value: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) } }; // hasta que llega el mar de nubes, la capa queda vacía
    if (C) precargarNubes(THREE).then(function (t) { if (t && sigue) u.nub.value = t; });
    var fondo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: u, depthTest: false, depthWrite: false, vertexShader: "varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,1.,1.); }",
      fragmentShader: C ? CIUDAD_FONDO_FS : "#ifdef CIUDAD\nuniform vec3 er,eu,ef; uniform float uh,uinc; uniform vec2 ca;\n#define CEN (R*eu)\n#else\n#define CEN vec3(0.,R,0.)\n#endif\n" +
        "uniform float p,t,asp,giro,gu; uniform vec3 ti1,ti2,mar,aire,nube; varying vec2 v;\n" + RUIDO + [
        "float zoom(vec2 q,float L){ float f=floor(L), k=L-f; return mix(fb(q*exp2(f)),fb(q*exp2(f+1.)),k); }", // el detalle crece al acercarse
        "void main(){",
        "  vec2 s=v*vec2(asp,1.)*.52; float cg=cos(giro), sg=sin(giro); s=mat2(cg,-sg,sg,cg)*s;",
        "#ifdef CIUDAD",
        "  float h=uh, inc=uinc; vec3 dl=normalize(vec3(s.x+gu,s.y,-1.)); vec3 d=dl.x*er+(dl.y*cos(inc)+dl.z*sin(inc))*eu+(dl.z*cos(inc)-dl.y*sin(inc))*ef;",
        "#else",
        "  float h=mix(.42,.0012,pow(smoothstep(-.12,.80,p),.55)), inc=mix(.50,.16,smoothstep(0.,.75,p)); vec3 d=normalize(vec3(s.x+gu,s.y,-1.)); d=vec3(d.x,d.y*cos(inc)+d.z*sin(inc),d.z*cos(inc)-d.y*sin(inc));",
        "#endif",
        "#ifdef CIUDAD",
        "  float R=1.+h, b=R*dot(d,eu), c=R*R-1., q=b*b-c; vec3 sol=normalize(-.85*er+.2*eu-.5*ef); float dens=exp(-h/.045), cs=max(dot(d,sol),0.);",
        "#else",
        "  float R=1.+h, b=R*d.y, c=R*R-1., q=b*b-c; vec3 sol=normalize(vec3(.45,.42,-.8)); float dens=exp(-h/.045), cs=max(dot(d,sol),0.);",
        "#endif",
        "  vec3 col=vec3(0.); vec2 e=floor(vec2(atan(d.x,-d.z),asin(d.y))*230.); float es=step(.9965,hh(e))*hh(e+3.); col+=vec3(.8,.9,1.)*es*(1.-smoothstep(.0,.5,dens));",
        "  bool hit=q>0.&&b<0.; float ha=hit?0.:max(length(CEN+d*max(-b,0.))-1.,0.);",
        "  col+=aire*(exp(-ha/.010)*1.1+exp(-ha/.035)*.42)*(.55+.9*cs)*(hit?0.:1.); col=mix(col,mix(aire*1.25+.12,aire*.42,smoothstep(0.,.55,d.y)),dens*(hit?0.:1.));",
        "#ifdef CIUDAD",
        "  col+=vec3(.16,.52,1.)*exp(-ha/.007)*1.4*(hit?0.:1.);", // limbo azul, saturado y fino
        "#endif",
        "  col+=vec3(1.5,1.1,.75)*(pow(cs,900.)*8.+pow(cs,40.)*.25)*(hit?0.:1.);",
        "  if(hit){ float tt=-b-sqrt(q); vec3 n=CEN+d*tt;",
        "#ifdef CIUDAD",
        "    vec2 g=n.xz; float L=clamp(log2(1.6/h),1.,11.);", // ancla fija: la ciudad no resbala con t
        "#else",
        "    vec2 g=vec2(n.x,n.z-t*.012*(h+.02)*6.); float L=clamp(log2(1.6/h),1.,11.);",
        "#endif",
        "    float co=fb(g*2.6+4.), re=zoom(g,L), r2=zoom(g+3.,L+2.), ti=smoothstep(.47,.53,co+(re-.5)*.22);",
        "    vec3 k=mix(mar*(.8+r2*.5),mix(ti1,ti2,smoothstep(.42,.68,re))*(.55+r2*.9),ti); float nb=smoothstep(.50,.72,zoom(g*1.7+vec2(t*.003,9.),L-.6)*.62+co*.2+zoom(g*1.7+7.,L+1.5)*.22);",
        "    float lz=max(dot(n,sol),0.); k=k*(.25+1.5*lz); k+=vec3(1.,.8,.55)*pow(max(dot(reflect(d,n),sol),0.),60.)*(1.-ti)*(1.-nb)*.9;",
        "#ifdef CIUDAD",
        "    vec2 q2=g-ca; float rq=length(q2), aq=atan(q2.y,q2.x);",
        "    float zona=1.-smoothstep(.030,.040,rq), av=(1.-smoothstep(0.,.0016,abs(fract(aq*2.5465+.5)-.5)*.3927*rq))*zona;", // 16 avenidas radiales
        "    float an=0.; for(int i=1;i<=5;i++){ an=max(an,1.-smoothstep(0.,.0017,abs(rq-float(i)*.0065))); }", // 5 anillos concéntricos
        "    float c1=hh(floor(q2*900.)), c2=hh(floor(q2*2400.)+5.);",
        "    vec3 luz=mix(vec3(1.,.64,.34),vec3(.42,.95,1.),step(.5,c2))*step(.70,c1)*zona*smoothstep(1.4,3.2,L)*(1.-av*.6)*(.55+.45*c2)*1.6;", // manzanas iluminadas
        "    k=mix(k,vec3(.20,.22,.26)*(.45+.7*lz),zona*.65);",
        "    k+=vec3(.10,.22,.42)*(1.-lz)*.35;", // penumbra azul a la derecha
        "    k+=vec3(1.,.55,.25)*max(dot(n,sol),0.)*.40*zona;", // amanecer rasante a la izquierda
        "    k=mix(k,vec3(.7,.9,1.)*(.35+.9*lz),max(av,an)*.75*(1.-nb));",
        "    k+=luz*(1.-nb);",
        "    k=mix(k,mix(vec3(.26,.44,.50),vec3(1.,.74,.68),smoothstep(0.,.7,lz+.15))*(.55+.75*lz)*(.82+.3*r2),nb*.45);",
        "#else",
        "    k=mix(k,nube*(.55+.75*lz)*(.82+.3*r2),nb*.94);",
        "#endif",
        "    float ai=1.-exp(-tt*(.55+dens*2.2)); col=mix(k,aire*(.75+.3*cs)+.10*dens,clamp(ai+pow(1.-max(dot(-d,n),0.),5.)*.6,0.,1.)); }",
        // plasma que el aire arranca del morro
        "  float ca_=smoothstep(.10,.26,p)*(1.-smoothstep(.46,.62,p)); if(ca_>0.){ vec2 w=v*vec2(asp,1.)-vec2(0.,-.12); float r=length(w), lo=log(r+.02); vec2 di=w/(r+.001); float f=rr(di*7.+vec2(lo*1.3-t*4.,lo-t*3.))*.6+rr(di*23.+vec2(lo*2.-t*8.,-lo*1.5+t*7.))*.4;",
        "    col+=ca_*(vec3(2.6,.75,.16)*pow(f,3.)*smoothstep(.25,1.1,r)*.50+vec3(1.4,.36,.07)*exp(-r*2.4)*.16); }",
        // mar de nubes: se entra, se atraviesa y se queda ahí hasta que el planeta está montado
        "  float bl=smoothstep(.62,.80,p); if(bl>0.){ vec2 w=v*vec2(asp,1.)-vec2(0.,.05); float r=length(w)+.03, an=atan(w.y,w.x)*1.2732; float z=1.1/r+t*1.7; float f=fb(vec2(cos(an*.7854)*2.4+3.,z*.8))*.5+fb(vec2(sin(an*.7854)*2.4+9.,z*1.7+5.))*.5; f=mix(f,.62,smoothstep(2.,14.,1./r));",
        "#ifdef CIUDAD",
        "    vec3 nu=mix(vec3(.20,.40,.46),vec3(1.,.72,.64),smoothstep(.28,.72,f));",
        "#else",
        "    vec3 nu=mix(nube*vec3(.50,.58,.66),nube*1.06,smoothstep(.28,.72,f));",
        "#endif",
        "    nu+=vec3(.20,.13,.05)*pow(cs,6.); col=mix(col,nu,bl*mix(smoothstep(.36,.60,f+bl*.42),1.,smoothstep(.72,.84,p))); }",
        "#ifdef CIUDAD",
        // lunas: una creciente grande a la izquierda (iluminada por el amanecer) y otra pequeña
        "  vec2 mv=v*vec2(asp,1.); float m1=length(mv-vec2(-.50,.40))-.16, m2=length(mv-vec2(-.40,.49))-.15;",
        "  float lun=smoothstep(.004,-.004,m1)*(1.-smoothstep(-.006,.006,m2)), m3=smoothstep(.010,-.004,length(mv-vec2(.56,.62))-.028);",
        "  col+=(vec3(.82,.86,.94)*lun+vec3(.58,.62,.74)*m3)*(hit?0.:1.);",
        "#endif",
        "  gl_FragColor=vec4(col*smoothstep(0.,.05,p),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}"
      ].join("\n")
    }));
    fondo.frustumCulled = false; fondo.renderOrder = -10; escena.add(fondo);
    if (C) { // nubes por delante de la ciudad: se dibujan después de la ciudad opaca
      var nubes = new THREE.Mesh(fondo.geometry, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false, vertexShader: fondo.material.vertexShader, fragmentShader: CIUDAD_NUBES_FS }));
      nubes.frustumCulled = false; nubes.renderOrder = 10; escena.add(nubes);
    }
    // con ciudad, la nave y su onda van en una pasada aparte, tras borrar el fondo: nunca quedan tapadas por la ciudad
    var nav = C ? new THREE.Scene() : escena;
    nav.environment = entorno; nav.add(new THREE.HemisphereLight(0xcfe4ff, 0x4a5a50, 1.6)); var sol = new THREE.DirectionalLight(0xfff0da, 3.2); sol.position.set(4, 6, -5); nav.add(sol);
    var brasa = new THREE.PointLight(0xff7a2a, 0, 30, 1.4); brasa.position.set(0, -2.4, -20); nav.add(brasa);
    nave.scale.setScalar(1.0); nav.add(nave);
    var sunC = null, sigue = true;
    if (ciudad) { // ciudad: luz rasante cálida desde la izquierda, relleno azul y bruma azul con la distancia
      escena.add(ciudad.g); sunC = new THREE.DirectionalLight(0xffe2c4, 4.2); escena.add(sunC, new THREE.HemisphereLight(0xbcd6ff, 0x3a4658, 1.9)); // la placa va blanca y crema, no azul uniforme
      escena.fog = new THREE.Fog(new THREE.Color(P.aire[0], P.aire[1], P.aire[2]), 6, 60);
      precargarCiudad(THREE).then(function (m) { if (m && sigue) ciudad.poner(m); }); // si no está lista, el cruce sigue sin ciudad y la añade al llegar
    }
    // onda de choque: capa de plasma que envuelve la nave
    var pf = []; for (var i = 0; i <= 16; i++) { var k = i / 16; pf.push(new THREE.Vector2(0.05 + Math.sqrt(k) * 3.1, -3.9 + k * 10)); }
    var onda = new THREE.Mesh(new THREE.LatheGeometry(pf, 48).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { t: u.t, ca: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: "varying vec2 q; varying vec3 n,w; void main(){ q=uv; n=normalize(normalMatrix*normal); vec4 m=modelViewMatrix*vec4(position,1.); w=normalize(-m.xyz); gl_Position=projectionMatrix*m; }",
      fragmentShader: "uniform float t,ca; varying vec2 q; varying vec3 n,w;\n" + RUIDO + "\nvoid main(){ float a=q.x*6.2831, k=q.y; vec2 c=vec2(cos(a),sin(a))*3.; float f=rr(vec2(c.x*2.+c.y,k*5.-t*11.))*.6+rr(vec2(c.y*4.-c.x,k*14.-t*23.))*.4, bo=pow(1.-abs(dot(n,w)),1.6); float I=ca*(1.-smoothstep(.15,1.,k))*(bo*.8+.12)*smoothstep(.25,.75,f); gl_FragColor=vec4(mix(vec3(1.5,.32,.05),vec3(2.2,1.5,.9),pow(1.-k,5.))*I*.45,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}"
    }));
    nav.add(onda);
    var G = new THREE.Matrix4(), Ti = new THREE.Matrix4(), Tm = new THREE.Matrix4(), Fm = new THREE.Matrix4(), Rx = new THREE.Matrix4(), Rz = new THREE.Matrix4(), Sc = new THREE.Matrix4(), Sh = new THREE.Matrix4(), G2 = new THREE.Matrix4(), N = new THREE.Vector3(), EF = new THREE.Vector3(), ER = new THREE.Vector3();
    return {
      escena: escena, cam: cam,
      pintar: function (R) { // fondo y ciudad; luego la nave sobre una profundidad limpia
        R.render(escena, cam);
        if (nav !== escena) { var ac = R.autoClear; R.autoClear = false; R.clearDepth(); R.render(nav, cam); R.autoClear = ac; }
      },
      mover: function (p, t, giro, guino, asp) {
        var ca = suave(0.10, 0.26, p) * (1 - suave(0.46, 0.62, p)), tie = ca * 0.10 + suave(0.62, 0.8, p) * 0.03;
        // la ciudad empieza a la izquierda del centro y se acerca a él; la nave no la tapa al principio
        var gu = guino + (C ? C.desp * (1 - suave(-0.12, 0.8, p)) : 0); // nubes: entran hacia 6.9 km, tapan la ciudad de 1.6 a 0.3 km y se abren al final; los jirones altos se van al acercarse
        // cobertura alta de 103 a 18 km (0.78); se abre al final
        u.hu.value = 1 - suave(0.66, 0.74, p); // claro sobre la placa (del tamaño de la placa) hasta casi 4 km: la ciudad asoma sobre las nubes a 7 km
        // jirones de 103 a 7 km; se cierran de 5 a 1,6 km y ya no se abren hasta el mundo
        u.cov.value = C ? 0.78 + 0.5 * suave(0.6, 0.76, p) : 1; u.cb.value = C ? 0.45 * suave(0.45, 0.6, p) * (1 - suave(0.8, 0.9, p)) : 0; u.p.value = p; u.t.value = t; u.asp.value = asp; u.giro.value = -giro * 0.35; u.gu.value = gu; onda.material.uniforms.ca.value = ca * (C ? 0.35 : 1); brasa.intensity = ca * 90 * (0.8 + 0.2 * Math.sin(t * 31));
        nave.position.set(Math.sin(t * 0.7) * 0.25 - giro * 1.4 + Math.sin(t * 47) * tie, -1.5 + Math.sin(t * 0.9) * 0.18 + Math.cos(t * 53) * tie, -12.5); nave.rotation.set(0.10 + ca * 0.16 + Math.sin(t * 39) * tie * 0.12, -guino * 0.7, giro + Math.sin(t * 1.1) * 0.05, "YXZ");
        onda.position.copy(nave.position); onda.rotation.copy(nave.rotation);
        cam.position.set(Math.sin(t * 43) * tie * 0.6, Math.cos(t * 37) * tie * 0.6, 0); cam.aspect = asp; cam.updateProjectionMatrix();
        if (C) { // marco de la ciudad: la nadir se acerca a ella y la cámara mira hacia ella
          var e = suave(-0.12, 0.8, p), h = 0.42 + (C.hf - 0.42) * Math.pow(e, 0.55), inc = Math.acos(1 / (1 + h)) + C.tilt, th = C.n0 + (C.nf - C.n0) * e;
          // al bajar, la ciudad se aleja del centro de la vista: la cámara se inclina hacia ella para que siga en el tercio bajo
          var phi = Math.atan2(Math.sin(th), 1 + h - Math.cos(th)); inc = inc + (phi - 0.12 - inc) * e;
          var A = ciudad.A, B = ciudad.B, cs = Math.cos(th), sn = Math.sin(th), R = 1 + h;
          N.copy(A).multiplyScalar(cs).addScaledVector(B, sn); EF.copy(B).multiplyScalar(cs).addScaledVector(A, -sn); ER.crossVectors(N, EF);
          u.uh.value = h; u.rb.value = 1 + 0.6 * h; u.uinc.value = inc; u.eu.value.copy(N); u.ef.value.copy(EF); u.er.value.copy(ER);
          ciudad.sol.value.copy(ER).multiplyScalar(-0.85).addScaledVector(N, 0.2).addScaledVector(EF, -0.5).normalize();
          // Y = S·Rz(-g)·Rx(-inc)·F·T(-R·N): el mismo rayo que el sombreador para cada punto del planeta
          Tm.makeTranslation(-R * N.x, -R * N.y, -R * N.z);
          Fm.set(ER.x, ER.y, ER.z, 0, N.x, N.y, N.z, 0, EF.x, EF.y, EF.z, 0, 0, 0, 0, 1);
          var ci = Math.cos(inc), si = Math.sin(inc);
          Rx.set(1, 0, 0, 0, 0, ci, -si, 0, 0, si, ci, 0, 0, 0, 0, 1);
          Rz.makeRotationZ(-u.giro.value); var esc = C.escala * (1 + 0.35 * suave(0.55, 0.7, p)); Sc.makeScale(esc, esc, esc); // la ciudad crece hasta ~60 % del ancho hacia 6.9 km
          // zoom y vuelco alrededor del centro c0 de la placa (marco de cámara, antes de Rx): la normal queda a 67,5 grados del rayo, la torre se ve de perfil
          var zm = zoomCiudad(C.zoom, p), c0y = A.dot(N) - R, c0z = A.dot(EF), dn = envolver(Math.atan2(-sn, cs) - Math.atan2(-c0z, -c0y));
          var fi = envolver((dn < 0 ? -INCL_CIUDAD : INCL_CIUDAD) - dn), cf = Math.cos(fi), sf = Math.sin(fi);
          Ti.set(zm, 0, 0, 0, 0, zm * cf, -zm * sf, c0y - zm * (cf * c0y - sf * c0z), 0, zm * sf, zm * cf, c0z - zm * (sf * c0y + cf * c0z), 0, 0, 0, 1);
          u.uK.value = C.K * zm; // placa del sombreador y claro de las nubes: el mismo tamaño que la ciudad
          G.copy(Sc).multiply(Rz).multiply(Rx).multiply(Ti).multiply(Fm).multiply(Tm);
          // desplazamiento del marco (igual que s.x+gu del sombreador) como cizalla de la ciudad: la nave sigue centrada
          Sh.set(1, 0, gu, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); G.premultiply(Sh);
          ciudad.g.matrix.copy(G); ciudad.g.matrixWorldNeedsUpdate = true;
          ciudad.g.visible = p < 0.78; // cuando la nube la cubre del todo, la ciudad no vuelve a aparecer
          // la luz de la ciudad es el mismo sol que el sombreador del fondo, pasado a coordenadas de escena
          G2.copy(Rz).multiply(Rx).multiply(Fm); sunC.position.copy(ciudad.sol.value).applyMatrix4(G2).multiplyScalar(10);
        }
      },
      cerrar: function () { sigue = false; [escena, nav].forEach(function (s) { s.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }); }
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
    var tf = 0, velo = 0, fundido = 0, camP = new THREE.Vector3(), mira = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), eu = new THREE.Euler(0, 0, 0, "YXZ"), normal = new THREE.Vector3(0, 1, 0), rota = false, humea = 0, cartel = null, avisado = 0, mandos = 0, primera = true;
    var cruce = crearCruce(THREE, P, c.crearNave(1, false), c.entorno);
    cartel = document.createElement("div"); cartel.id = "uni-vuelo";
    cartel.style.cssText = "position:absolute;left:50%;bottom:46px;transform:translateX(-50%);z-index:18;pointer-events:none;display:none;padding:5px 14px;border-radius:12px;background:rgba(4,9,20,.62);border:1px solid rgba(94,234,212,.4);font:11.5px/1.45 ui-monospace,Consolas,monospace;color:#e0f2fe;text-align:center;width:max-content;max-width:min(860px,94vw);box-sizing:border-box";
    dom.root.appendChild(cartel);
    dom.entryPlasma.style.opacity = 0; dom.entryMist.style.opacity = 0; dom.entryMist.style.background = "#e4eaec"; dom.entryFx.classList.add("show"); dom.vrHud.style.display = "";
    S.surfYaw = yaw; S.surfPitch = inc; S.surfScrollVel = 0;

    function volando(si) { document.documentElement.classList.toggle("uni-volando", si); } // oculta los paneles de ir a pie
    volando(true);
    function suelo(x, z) { return Math.max(W.altura(x, z), W.agua); }
    function planoBajo(x, z) { return Math.abs(W.altura(x + 4, z) - W.altura(x - 4, z)) + Math.abs(W.altura(x, z + 4) - W.altura(x, z - 4)) < 1.2; }
    function tecla() { var k = c.teclas(); return function () { for (var i = 0; i < arguments.length; i++) if (k[arguments[i]]) return 1; return 0; }; }
    function ponerNave() {
      nave.position.copy(pos); nave.rotation.copy(eu);
      var cerca = W && pos.y - suelo(pos.x, pos.z) < 45; nave.userData.tren.forEach(function (o) { o.visible = cerca || fase !== "vuelo"; });
      var e = fase === "vuelo" ? 0.35 + v / 45 : 0.12; nave.userData.thrusters.forEach(function (o, i) { o.visible = fase === "vuelo"; o.material.opacity = i % 2 ? 0.95 : 0.6; o.scale.set(0.9, e + Math.sin(t * 27 + i) * 0.08, 0.9); });
    }
    function entrar() { // el mundo está listo: aparece lejos y en alto
      if (P.ciudad) { fundido = 0.8; velar(1, NUBE_MEDIA); } // la nube se abre sobre el mundo: sin salto, con un fundido del color medio de la nube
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
          pos.y = g + ROCE; if (mojado || fuera || (P.llano && !planoBajo(pos.x, pos.z))) { guino = Math.max(guino, 1); v *= 0.9; if (mojado && sube < 0 && vh < 6) { aterrizar(true); return; } } else { aterrizar(false); return; }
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
          var listo = W && (W.listo() || W.fallo()); p = Math.min(p + dt / ((P.ciudad && P.ciudad.duracion) || CRUCE_MIN), listo ? 1 : 0.86);
          if (W) { cam.position.copy(camP); cam.lookAt(mira); }
          var km = 0.3 + 118 * Math.pow(1 - Math.min(p, 0.97) / 0.97, 2.6);
          dom.vrHud.innerHTML = (p < 0.12 ? "APROXIMACIÓN A " : p < 0.60 ? "ENTRADA EN LA ATMÓSFERA · " : "ATRAVESANDO LAS NUBES · ") + "<b>" + c.nombre.toUpperCase() + "</b> · ALTURA " + (km >= 10 ? Math.round(km) : km.toFixed(1)) + " km" + (p >= 0.86 && !listo ? " · buscando un claro " + Math.round(100 * (W && W.avance ? W.avance() : 0)) + " %" : "");
          if (!P.ciudad) velar(suave(0.94, 1, p)); // sin velo blanco a pantalla completa: el mundo se ve al abrirse las nubes
          if (p >= 1 && listo) entrar();
          return;
        }
        if (velo > 0) { velo = Math.max(0, velo - dt / 2.2); if (!P.ciudad) velar(velo * velo); }
        if (fundido > 0) { fundido = Math.max(0, fundido - dt); velar(fundido / 0.8); }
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
      render: function (R) { cruce.mover(p, t, giro, guino, cam.aspect); R.setRenderTarget(null); cruce.pintar(R); },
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
