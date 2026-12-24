/**
 * Efectos de agua reutilizables: olas (GLSL y JS con la misma tabla de trenes), mar cercano con malla
 * radial que sigue a la cámara, espuma de orilla y placas de hielo, y cascadas con gotas y bruma.
 * No depende de ningún planeta: cada planeta pasa sus funciones de altura, calma y hielo al montar.
 * Expone window.EfectosAgua.
 */
(function () {
  "use strict";

  // trenes de olas: [longitud de onda (m), amplitud (m), desvío respecto al viento (rad)]
  // Hs = 4·√(ΣA²/2) ≈ 1,2 m con esta tabla; el oleaje fuerte la multiplica (ver fijarOleaje)
  var TRENES = [[60, 0.30, 0.00], [34, 0.22, 0.35], [20, 0.16, -0.30], [12, 0.11, 0.55], [7.5, 0.07, -0.60], [4.8, 0.04, 0.20], [3.0, 0.03, -0.15]];
  var G = 9.81;
  var TK = TRENES.map(function (t) { var k = 2 * Math.PI / t[0]; return { k: k, w: Math.sqrt(G * k), A: t[1], off: t[2] }; });
  var RADIO_CERCA = 190, PASO_TEX = 1.5625, TAM_CERCA = 400, S_CERCA = 256, TAM_LEJOS = 640, S_LEJOS = 128;

  function suave(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function snap(v, paso) { return Math.round(v / paso) * paso; }

  // ---------- olas: altura y pendiente ----------
  /** altura de la superficie (m) en (x,z) y tiempo t; p = {esc, ang}. Misma fórmula que olaCampo del GLSL */
  function alturaOla(x, z, t, p) {
    var esc = p && p.esc != null ? p.esc : U.uOlaEsc.value, ang = p && p.ang != null ? p.ang : U.uOlaAng.value, s = 0;
    for (var i = 0; i < TK.length; i++) {
      var T = TK[i], a = ang + T.off;
      s += T.A * Math.sin(T.k * (Math.cos(a) * x + Math.sin(a) * z) - T.w * t);
    }
    return esc * s;
  }
  function fl(v) { var s = v.toPrecision(8); return s.indexOf(".") < 0 && s.indexOf("e") < 0 ? s + "." : s; }
  /** GLSL con los mismos trenes: devuelve vec3(altura, dh/dx, dh/dz) ya escalado por uOlaEsc */
  function glslOla() {
    var c = ["vec3 olaCampo(vec2 p, float t){ float h=0.; vec2 g=vec2(0.); float a,ph,s,c; vec2 d;"];
    TK.forEach(function (T) {
      c.push("a=uOlaAng+" + fl(T.off) + "; d=vec2(cos(a),sin(a)); ph=" + fl(T.k) + "*dot(d,p)-" + fl(T.w) + "*t; s=sin(ph); c=cos(ph);" +
        " h+=" + fl(T.A) + "*s; g+=" + fl(T.A * T.k) + "*d*c;");
    });
    c.push("return vec3(h*uOlaEsc, g*uOlaEsc); }");
    return c.join("\n");
  }
  var RUIDO = "float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }\n" +
    "float rr(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }";

  // ---------- uniformes compartidos (GT.U del planeta se enlaza con enlazar()) ----------
  var U = {
    uT: { value: 0 }, uAlto: { value: 700 }, uNie: { value: 0.0034 },
    uSolDir: { value: null }, uSolCol: { value: null },
    uOlaEsc: { value: 1 }, uOlaAng: { value: 0.9 }, uLuz: { value: null }, uNieC: { value: null }, // uLuz: luz ambiente (blanco de día; el planeta la baja de noche); uNieC: color de la niebla de la escena
    uRadio: { value: 0 }, uCentro: { value: null },
    uOrigenCerca: { value: null }, uTamCerca: { value: TAM_CERCA }, uMapaCerca: { value: null },
    uOrigenLejos: { value: null }, uTamLejos: { value: TAM_LEJOS }, uMapaLejos: { value: null }
  };
  /** comparte con el planeta sus uniformes de tiempo, sol y niebla (mismos objetos, sin copiar) */
  function enlazar(otros) { ["uT", "uAlto", "uNie", "uSolDir", "uSolCol"].forEach(function (k) { if (otros[k]) U[k] = otros[k]; }); }
  /** oleaje 0..1: 0 = mar abierto de 1,2 m; 1 = tormenta de unos 3 m */
  function fijarOleaje(v) { U.uOlaEsc.value = 1 + 1.5 * Math.max(0, Math.min(1, v || 0)); }
  function fijarViento(ang) { U.uOlaAng.value = ang; }
  /** 0 en la orilla (sin ola), 1 con la ola completa a 3 m o más de profundidad */
  function factorProfundidad(prof) { return suave(0.3, 4, prof); }

  // ---------- materiales del agua ----------
  var AGUA_VERT = [
    "attribute float aProf; varying float vProf; varying vec3 vW; varying vec4 vR; varying float vCal, vCub, vH; uniform mat4 uMR;",
    "uniform float uT, uOlaEsc, uOlaAng, uRadio; uniform vec2 uCentro, uOrigenCerca; uniform float uTamCerca; uniform sampler2D uMapaCerca;",
    RUIDO,
    glslOla(),
    "void main(){",
    "  vec4 w=modelMatrix*vec4(position,1.);",
    "#ifdef CERCA",
    "  vec2 uvM=(w.xz-uOrigenCerca)/uTamCerca+.5; vec4 mf=texture2D(uMapaCerca,uvM);",
    // fuera del mapa (vuelo rápido, mientras se rellena el siguiente) se supone mar abierto
    "  if(max(abs(uvM.x-.5),abs(uvM.y-.5))>.5) mf=vec4(1.,0.,.05,1.);",
    "  float pr=mf.r*12.-6.; vProf=pr; vCal=mf.g; vCub=mf.b;",
    // la ola se apaga en la orilla, sobre el hielo y en la zona en calma; cerca del borde de la malla va a cero
    "  float e=1.-smoothstep(uRadio-40.,uRadio,length(position.xz));",
    "  float ac=smoothstep(0.3,4.,pr)*(1.-.6*mf.g)*(1.-.45*mf.b)*e;",
    "  vec3 o=olaCampo(w.xz,uT);",
    // en la orilla la cresta no puede subir hasta el muelle (plataforma a 1,25 m del agua)
    "  float hy=min(o.x*ac, mix(.85,9.,smoothstep(2.5,6.,pr)));",
    "  w.y+=hy; vH=hy;",
    "#else",
    "  vProf=aProf; vH=0.; vCal=0.; vCub=0.;",
    "#endif",
    "  vW=w.xyz; vR=uMR*w; gl_Position=projectionMatrix*viewMatrix*w;",
    "}"
  ].join("\n");

  var AGUA_FRAG = [
    "uniform vec3 uLuz, uNieC; uniform float uT, uNie, uOlaEsc, uOlaAng, uRadio; uniform vec2 uCentro; uniform vec2 uOrigenLejos; uniform float uTamLejos; uniform sampler2D uMapaLejos;",
    "uniform vec3 uSolDir, uSolCol; uniform sampler2D tR; varying float vProf, vCal, vCub, vH; varying vec3 vW; varying vec4 vR;",
    RUIDO,
    glslOla(),
    // placas de hielo flotante: Voronoi a la deriva; la frontera entre las dos celdas más cercanas da el contorno
    "vec2 gr(vec2 q){ float h=rr(q); return vec2(rr(q+vec2(.12,0.))-h,rr(q+vec2(0.,.12))-h)/.12; }", // pendiente del ruido
    "vec4 placa(vec2 p){ vec2 i=floor(p), f=fract(p); float d1=9.,d2=9.; vec2 c1=vec2(0.),c2=vec2(0.); float h1=0.;",
    "  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 o=vec2(hh(i+g),hh(i+g+17.)); o=.5+.35*sin(uT*.05+6.2831*o); vec2 q=g+o-f; float d=dot(q,q); vec2 c=i+g+o;",
    "    if(d<d1){ d2=d1; c2=c1; d1=d; c1=c; h1=hh(i+g+3.1); } else if(d<d2){ d2=d; c2=c; } }",
    "  return vec4(sqrt(d2)-sqrt(d1),h1,normalize(c2-c1+1e-5)); }",
    "vec4 capa(vec2 p, float esc, float dens, vec2 sol, float gmax){",
    "  vec4 v=placa(p*esc); float e=v.x, h=v.y; vec2 n=v.zw;",
    // borde roto: el ruido muerde el contorno del Voronoi para que no salgan polígonos lisos
    "  float gap=gmax*fract(h*7.3)+.10+(rr(p*.55)-.5)*.26+(rr(p*2.1+h*9.)-.5)*.14+(rr(p*6.)-.5)*.05;",
    "  float hay=step(h,dens);",
    "  float aa=max(fwidth(e)*1.6,.015), t=e-gap;",
    "  float a=smoothstep(-aa,aa,t)*hay;",
    "  vec3 nieve=mix(vec3(.80,.87,.95),vec3(.88,.91,.95),smoothstep(.35,.8,rr(p*2.3)))*.86;",
    "  nieve=mix(nieve,vec3(.60,.74,.88),.30*smoothstep(.5,.9,rr(p*.6+h*3.)))*(.95+.05*rr(p*13.));",
    "  nieve=mix(nieve,vec3(.16,.30,.42),(1.-smoothstep(-.12,.12,dot(n,sol)))*(1.-smoothstep(0.,.10,t))*.55);",
    // canto de hielo azul y halo turquesa del hielo sumergido
    "  nieve=mix(vec3(.30,.62,.74),nieve,smoothstep(.0,.07,t));",
    "  float halo=smoothstep(-.12,0.,t)*hay*.38; return vec4(mix(vec3(.06,.40,.46),nieve,a),max(a,halo)); }",
    "void main(){",
    "  vec3 V=cameraPosition-vW; float D=length(V); V/=D; vec2 p=vW.xz;",
    "  float dist=length(p-uCentro);",
    "#ifdef CERCA",
    "  float pr=vProf, cal=vCal, cub=vCub;",
    "  float ef=1.-smoothstep(uRadio-40.,uRadio,dist);",
    "#else",
    "  if(uRadio>0. && dist<uRadio-.5) discard;", // dentro del disco lo pinta la malla cercana
    "  vec2 uvL=(p-uOrigenLejos)/uTamLejos+.5; float fuera=step(.5,max(abs(uvL.x-.5),abs(uvL.y-.5)));",
    "  vec4 ml=texture2D(uMapaLejos,clamp(uvL,.001,.999));",
    "  float pr=vProf, cal=ml.g*(1.-fuera), cub=ml.b*(1.-fuera);",
    // la lámina plana lejana arranca sus normales de ola en el borde del disco (sin escalón con la malla)
    "  float ef=smoothstep(uRadio,uRadio+60.,dist);",
    "#endif",
    "  if(pr<-.6) discard;",
    "  float fz=smoothstep(0.3,4.,pr);",
    "  float fd=1.-smoothstep(160.,520.,D);",
    "  float fdist=mix(1.,.12,smoothstep(50.,300.,D));",
    "  vec3 o=olaCampo(p,uT);",
    "  float wN=2.6*fz*(1.-.6*cal)*fdist*ef;",
    "  vec3 N=normalize(vec3(-o.y*wN,1.,-o.z*wN));",
    "  vec2 dir=vec2(cos(uOlaAng),sin(uOlaAng)), perp=vec2(-dir.y,dir.x);",
    "  float hN=clamp(o.x/(.6*uOlaEsc)*.5+.5,0.,1.);",
    // oleaje corto y rizo de viento: cuatro escalas cruzadas de ruido en marcha; cada una se apaga antes de parpadear
    "  vec2 riz=gr(p*.42+dir*uT*.55)*.30*exp(-D*.006)+gr(p*vec2(1.05,.9)-perp*uT*.35+dir*uT*.6)*.26*exp(-D*.014)+gr(p*2.7+dir*uT*1.3+perp*uT*.4)*.17*exp(-D*.035)+gr(p*6.5+dir*uT*2.2)*.09*exp(-D*.09);",
    "  N=normalize(N+vec3(riz.x,0.,riz.y)*(.35+.65*fz)*(1.-.45*cal));",
    "  float Fr=.02+.98*pow(1.-max(dot(N,V),0.),5.);",
    // reflejo plano: fuera del render target se usa un azul fijo
    "  vec2 uv=vR.xy/vR.w-N.xz*.10; vec2 fu=max(abs(uv-.5)-.5,vec2(0.)); float en=1.-smoothstep(0.,.01,max(fu.x,fu.y));",
    "  vec3 R=mix(vec3(.28,.42,.56),texture2D(tR,clamp(uv,.002,.998)).rgb,en);",
    "  vec3 H=normalize(V+uSolDir);",
    // cuerpo del agua: azul noche en lo hondo y turquesa donde el fondo está cerca
    "  vec3 fondo=mix(vec3(.035,.22,.27),vec3(.022,.064,.094),smoothstep(.2,2.8,pr));",
    "  fondo*=(.75+.5*clamp(dot(N,uSolDir),0.,1.))*uLuz;",
    "  float nh=max(dot(N,H),0.);",
    "  vec3 col=mix(fondo,R*vec3(.62,.78,.95),Fr)+uSolCol*(pow(nh,420.)*.8*exp(-D*.016)+pow(nh,60.)*.10*exp(-D*.004));",
    // color turquesa en la cresta a contraluz
    "  float sss=pow(clamp(dot(-V,uSolDir)*.5+.5,0.,1.),3.)*smoothstep(.55,.95,hN)*fz*(1.-.5*cal);",
    "  col+=uLuz*vec3(.03,.26,.27)*(sss*.9+.22*smoothstep(.55,1.,hN)*fz*ef);",
    // espuma: crestas rotas en encaje fino y la línea de rompiente de la orilla que avanza y se retira
    "  float enc=rr(p*1.6+uT*.25)*.34+rr(p*5.3-uT*.3)*.33+rr(p*17.+uT*.5)*.33;",
    "  float fo=smoothstep(.74,1.,hN)*smoothstep(.52,.72,enc)*fz*(.55+.45*smoothstep(1.,2.5,uOlaEsc))*exp(-D*.004);",
    "  float alc=.5+.6*sin(uT*.5+rr(p*.15)*5.)+.3*rr(p*.7+uT*.1);",
    "  float rompe=smoothstep(alc-.35,alc,pr)*(1.-smoothstep(alc,alc+.4,pr))*smoothstep(.3,.7,rr(p*2.1+uT*.3));",
    "  float lavado=(1.-smoothstep(0.,.5,pr))*step(0.,pr)*.7*rr(p*3.+uT*.4);",
    "  float espuma=clamp(max(fo,max(rompe,lavado)*smoothstep(.30,.62,enc))*(1.-.5*cal),0.,.9);",
    "  col=mix(col,vec3(.93,.96,.98)*uLuz,espuma);",
    // placas de hielo: van con la ola porque se pintan sobre la posición ya desplazada
    "  float dz=cub;",
    "  if(dz>.003){",
    "    vec2 sol2=normalize(uSolDir.xz+vec2(1e-5));",
    "    vec4 p2=capa(p+vec2(31.7,-12.3),.42,dz*.42,sol2,.30); p2.a*=1.-smoothstep(50.,170.,D); col=mix(col,p2.rgb*uLuz,clamp(p2.a,0.,1.));",
    "    vec4 p1=capa(p,.13,dz*.50,sol2,.40); p1.a*=fd; col=mix(col,p1.rgb*uLuz,clamp(p1.a,0.,1.));",
    "  }",
    "  col=mix(col,vec3(.062,.118,.168)*uLuz,.9*smoothstep(110.,700.,D));",
    "  col=mix(col,uNieC,min(1.,(1.-exp(-uNie*uNie*D*D))*smoothstep(.0006,.0030,uNie)+.97*smoothstep(150.,1750.,D)*(1.-smoothstep(.0016,.0045,uNie))));", // con buen tiempo solo se funde el horizonte; en la tormenta, todo
    "#ifdef CERCA",
    "  float a=smoothstep(-.2,.3,pr);",
    "#else",
    "  float a=smoothstep(0.,.06,pr);",
    "#endif",
    "  gl_FragColor=vec4(col,a);",
    "  #include <tonemapping_fragment>",
    "  #include <colorspace_fragment>",
    "}"
  ].join("\n");

  /** material del agua: sin CERCA es la lámina plana (atributo aProf); con CERCA es la malla radial que sigue a la cámara */
  function material(THREE, o) {
    o = o || {};
    if (!U.uLuz.value) U.uLuz.value = new THREE.Color(1, 1, 1);
    if (!U.uNieC.value) U.uNieC.value = new THREE.Color(0.42, 0.50, 0.57);
    return new THREE.ShaderMaterial({
      uniforms: {
        uT: U.uT, uLuz: U.uLuz, uNie: U.uNie, uNieC: U.uNieC, uOlaEsc: U.uOlaEsc, uOlaAng: U.uOlaAng, uRadio: U.uRadio, uCentro: U.uCentro, uTamCerca: U.uTamCerca, uOrigenCerca: U.uOrigenCerca, uMapaCerca: U.uMapaCerca,
        uOrigenLejos: U.uOrigenLejos, uTamLejos: U.uTamLejos, uMapaLejos: U.uMapaLejos,
        uSolDir: U.uSolDir, uSolCol: U.uSolCol, tR: { value: o.rt.texture }, uMR: { value: o.MR }
      },
      defines: o.cerca ? { CERCA: 1 } : {},
      vertexShader: AGUA_VERT, fragmentShader: AGUA_FRAG, transparent: true, depthWrite: false,
      side: THREE.DoubleSide
    });
  }

  // ---------- mapas de profundidad: fino y móvil alrededor de la cámara; grueso y fijo para la lámina lejana ----------
  /** muestra del planeta en (x,z) -> RGBA: R = profundidad (-6..6 m), G = calma 0..1, B = hielo 0..1 */
  function muestrear(o, x, z, arr, k) {
    var prof = o.nivel - o.altura(x, z);
    arr[k] = Math.max(0, Math.min(255, Math.round((prof + 6) / 12 * 255)));
    arr[k + 1] = Math.round(255 * Math.max(0, Math.min(1, o.calma ? o.calma(x, z) : 0)));
    arr[k + 2] = Math.round(255 * Math.max(0, Math.min(1, o.hielo ? o.hielo(x, z) : 0)));
    arr[k + 3] = 255;
  }
  /** rellena una fila j de un mapa cuadrado de S texeles que cubre tam metros centrados en origen */
  function filaMapa(o, arr, S, tam, origen, j) {
    var h = tam / S;
    for (var i = 0; i < S; i++) muestrear(o, origen[0] - tam / 2 + (i + 0.5) * h, origen[1] - tam / 2 + (j + 0.5) * h, arr, (j * S + i) * 4);
  }
  function texturaDatos(THREE, S) {
    var t = new THREE.DataTexture(new Uint8Array(S * S * 4), S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.needsUpdate = true;
    return t;
  }

  // ---------- malla radial del mar cercano ----------
  /** paso de la rejilla según la distancia a la cámara: 1 m cerca, 6 m en el borde */
  function paso(r) { return r < 30 ? 1 : r < 60 ? 2 : r < 120 ? 4 : 6; }
  /** geometría polar fija (se desplaza con la cámara): anillos de paso creciente y un empalme entre anillos */
  function geometriaRadial(THREE, R) {
    var anillos = [{ r: 0, N: 1 }], r = 0;
    while (r < R - 1e-6) { r = Math.min(R, r + paso(r)); anillos.push({ r: r, N: Math.max(8, Math.round(2 * Math.PI * r / paso(r))) }); }
    var pos = [], base = 0, bases = [];
    anillos.forEach(function (A) {
      bases.push(pos.length / 3);
      for (var i = 0; i < A.N; i++) { var a = i / A.N * 2 * Math.PI; pos.push(Math.cos(a) * A.r, 0, Math.sin(a) * A.r); }
    });
    var idx = [];
    function vert(j, i) { return bases[j] + (i % anillos[j].N); }
    for (var j = 0; j + 1 < anillos.length; j++) {
      var Na = anillos[j].N, Nb = anillos[j + 1].N, i = 0, k = 0;
      while (i < Na || k < Nb) {
        var avanzaB = i >= Na || (k < Nb && (k + 1) / Nb <= (i + 1) / Na);
        if (avanzaB) { idx.push(vert(j, i), vert(j + 1, k), vert(j + 1, k + 1)); k++; }
        else { idx.push(vert(j, i), vert(j + 1, k), vert(j, i + 1)); i++; }
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aProf", new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(1), 1));
    g.setIndex(idx);
    return g;
  }

  /**
   * mar cercano + lámina lejana. o = {nivel, altura(x,z), calma(x,z)?, hielo(x,z)?, rt, MR}
   * devuelve { lejos, cerca, malla, preparar(getCamara) (generador por tramos), actualizar(camara), triangulos }
   */
  function crearMar(THREE, o) {
    var M = { lejos: material(THREE, { rt: o.rt, MR: o.MR, cerca: false }), cerca: material(THREE, { rt: o.rt, MR: o.MR, cerca: true }) };
    U.uRadio.value = RADIO_CERCA; U.uCentro.value = new THREE.Vector2(0, 0);
    U.uOrigenLejos.value = new THREE.Vector2(0, 0); U.uOrigenCerca.value = new THREE.Vector2(0, 0);
    var geo = geometriaRadial(THREE, RADIO_CERCA);
    M.triangulos = geo.index.count / 3;
    if (M.triangulos > 60000) console.warn("[efectos_agua] malla cercana con " + M.triangulos + " triángulos");
    M.malla = new THREE.Mesh(geo, M.cerca); M.malla.name = "efectos_mar_cerca"; M.malla.frustumCulled = false;
    var lejosArr = new Uint8Array(S_LEJOS * S_LEJOS * 4);
    var buf = [texturaDatos(THREE, S_CERCA), texturaDatos(THREE, S_CERCA)], datos = [new Uint8Array(S_CERCA * S_CERCA * 4), new Uint8Array(S_CERCA * S_CERCA * 4)];
    buf[0].image.data = datos[0]; buf[1].image.data = datos[1];
    var estado = { atras: 1, origen: null, nuevo: null, fila: 0, construyendo: false, lejos: null };
    U.uMapaCerca.value = buf[0]; U.uMapaLejos.value = null;
    var mapaLejos = texturaDatos(THREE, S_LEJOS); mapaLejos.image.data = lejosArr; U.uMapaLejos.value = mapaLejos;
    M.mapaLejos = mapaLejos;

    /** montaje por tramos: mapa lejano (una vez) y mapa cercano en el origen de la cámara */
    M.preparar = function* (getCamara) {
      for (var j = 0; j < S_LEJOS; j++) { if (j % 8 === 0) yield; filaMapa(o, lejosArr, S_LEJOS, TAM_LEJOS, [0, 0], j); }
      mapaLejos.needsUpdate = true;
      var c = getCamara ? getCamara() : null, orig = c ? [snap(c.x, 40), snap(c.z, 40)] : [0, 0];
      for (var k = 0; k < S_CERCA; k++) { if (k % 8 === 0) yield; filaMapa(o, datos[0], S_CERCA, TAM_CERCA, orig, k); }
      buf[0].needsUpdate = true; U.uOrigenCerca.value.set(orig[0], orig[1]);
      M.triangulos = geo.index.count / 3;
      return true;
    };

    M.liberar = function () { buf.forEach(function (b) { b.dispose(); }); mapaLejos.dispose(); };

    /** cada cuadro: centra la malla en la cámara (salto de 1 m) y reparte un trozo del mapa cercano nuevo */
    M.actualizar = function (camara) {
      if (!camara) return;
      var cx = snap(camara.position.x, 1), cz = snap(camara.position.z, 1);
      M.malla.position.set(cx, o.nivel, cz); U.uCentro.value.set(cx, cz);
      var og = U.uOrigenCerca.value;
      if (!estado.construyendo && Math.max(Math.abs(cx - og.x), Math.abs(cz - og.y)) > 24) {
        estado.construyendo = true; estado.fila = 0; estado.origen = [snap(cx, 40), snap(cz, 40)];
      }
      if (!estado.construyendo) return;
      var arr = datos[estado.atras];
      for (var n = 0; n < 3 && estado.fila < S_CERCA; n++, estado.fila++) filaMapa(o, arr, S_CERCA, TAM_CERCA, estado.origen, estado.fila);
      if (estado.fila >= S_CERCA) { // cambio de mapa: la malla sigue leyendo el anterior hasta que el nuevo está completo
        buf[estado.atras].needsUpdate = true;
        U.uMapaCerca.value = buf[estado.atras]; U.uOrigenCerca.value.set(estado.origen[0], estado.origen[1]);
        estado.atras = 1 - estado.atras; estado.construyendo = false;
      }
    };
    return M;
  }

  // ---------- cascadas: lámina de agua que cae, gotas y bruma ----------
  var CASCADA_VERT = "varying vec2 vU; varying float vD; void main(){ vU=uv; vec4 p=modelViewMatrix*vec4(position,1.); vD=-p.z; gl_Position=projectionMatrix*p; }";
  var CASCADA_FRAG = "uniform float uT,uNie; uniform vec3 uCol,uLuz,uAmb,uNieC; varying vec2 vU; varying float vD;\n" + RUIDO + "\n" +
    "void main(){ float hi=floor(vU.x/3.7+.001), ux=vU.x-hi*3.7; float x=vU.x*9.; float f=rr(vec2(x*2.6,vU.y*.20-uT*1.5))*.45+rr(vec2(x*6.1+3.,vU.y*.42-uT*2.6))*.35+rr(vec2(x*.8,vU.y*.5-uT*2.2))*.2; float le=smoothstep(50.,190.,vD); f=mix(f,.16+.50*rr(vec2(x*.42,vU.y*.035-uT*.9))+.28*rr(vec2(x*1.1+7.,vU.y*.06-uT*1.3)),le);" +
    " float bo=(rr(vec2(vU.x*7.,vU.y*.18-uT*.35))-.5)*.34; float b=smoothstep(.02,.24,ux+bo)*smoothstep(.98,.76,ux+bo)*smoothstep(0.,1.2,vU.y);" +
    " vec3 c=mix(uCol,uLuz,smoothstep(.28,.68,f)); float a=b*mix(mix(.35,.95,smoothstep(.2,.6,f)),.35+.6*smoothstep(.22,.5,f),le);" +
    " float n=1.-exp(-vD*vD*uNie*uNie); c=mix(c*uAmb,uNieC,n); gl_FragColor=vec4(c,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}";
  /** lámina de la cascada: ancho y alto en m; (x,z) es la cara del muro; (nx,nz) apunta hacia el mar; base = altura del agua */
  function crearCascada(THREE, o) {
    var n = Math.max(1, Math.round(o.ancho / 3)), tx = -o.nz, tz = o.nx, ps = [], us = [], ix = [];
    var top = o.base + o.alto;
    for (var s = 0; s < n; s++) {
      var c0 = -o.ancho / 2 + (s + 0.5) * o.ancho / n, w = o.ancho / n * (o.solape || 1.15), b0 = ps.length / 3, L = 0;
      for (var t = 0; t <= 14; t++) {
        var q = t / 14, y = top - (top - o.base) * q, out = 0.2 + 1.5 * q * q;
        if (o.labio && t < 2) { y = top; out = -o.labio * (1 - t / 2); } // el agua llega por encima del borde antes de caer
        if (t) L += (top - o.base) / 14;
        for (var j = 0; j <= 8; j++) {
          var u = j / 8 - 0.5, lat = c0 + u * w * (0.8 + 0.35 * q);
          ps.push(o.x + o.nx * out + tx * lat, y, o.z + o.nz * out + tz * lat); us.push(u + 0.5 + (o.labio ? s * 3.7 : 0), L);
          if (t && j) { var k = t * 9 + j; ix.push(b0 + k - 10, b0 + k - 1, b0 + k - 9, b0 + k - 9, b0 + k - 1, b0 + k); }
        }
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(us, 2)); geo.setIndex(ix);
    var mat = new THREE.ShaderMaterial({ uniforms: { uT: U.uT, uNie: U.uNie, uAmb: U.uLuz, uNieC: U.uNieC, uCol: { value: new THREE.Color(o.color != null ? o.color : 0x6b8a8c) }, uLuz: { value: new THREE.Color(o.luz != null ? o.luz : 0xe6e6d9) } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: CASCADA_VERT, fragmentShader: CASCADA_FRAG });
    var m = new THREE.Mesh(geo, mat); m.renderOrder = 3; m.name = "efectos_cascada"; m.frustumCulled = false;
    var g = new THREE.Group(); g.name = "efectos_cascada_grupo"; g.add(m); return g;
  }
  var GOTAS_VERT = "attribute vec4 aS; uniform float uT,uAlto,uNie; uniform vec2 uDir; varying float vA,vG,vR; void main(){ float v=fract(uT*mix(.16,.62,aS.y)+aS.x), an=aS.w*6.2831, k=aS.z; vec2 lat=vec2(-uDir.y,uDir.x); vec3 d=vec3(uDir*(.5+.5*cos(an))+lat*sin(an)*.9,1.); vec3 p=position+mix(d*vec3(1.6,1.1,1.6)*k*sqrt(v)+vec3(uDir.x,0.,uDir.y)*.8*v*v*k, d*vec3(1.1,1.5,1.1)*k*v-vec3(0.,1.6*k*v*v,0.), aS.y); vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; float D=-m.z; gl_PointSize=min(mix(mix(.8,3.0,v)*k,.10*sqrt(k),aS.y)*uAlto/max(D,.5),420.); vA=mix(.17,.75,aS.y)*smoothstep(0.,.12,v)*(1.-v)*exp(-D*D*uNie*uNie)*smoothstep(.6,3.,D); vG=aS.y; vR=aS.w*40.; }";
  var GOTAS_FRAG = "uniform vec3 uAmb; varying float vA,vG,vR;\n" + RUIDO + "\nvoid main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2.; float a=vA*smoothstep(1.,mix(.05,.5,vG),r+(rr(q*4.+vR)-.5)*.6*(1.-vG)); if(a<.004) discard; gl_FragColor=vec4(vec3(.93,.94,.95)*uAmb,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}";
  /** gotas al pie de la cascada; o = {x, z, nx, nz, ancho, base, alto, bruma (true por defecto)} */
  function crearSalpicaduras(THREE, o) {
    var R = o.semilla != null ? semilla(o.semilla) : Math.random, P = [], A = [], n = Math.max(12, Math.round(o.ancho * 20));
    for (var i = 0; i < n; i++) {
      var gota = i % 3 === 0, lat = (R() - 0.5) * o.ancho * 0.85, fo = R() * 1.2;
      P.push(o.x + o.nx * fo + (-o.nz) * lat, o.base + 0.1, o.z + o.nz * fo + o.nx * lat);
      A.push(R(), gota ? 1 : 0, o.ancho / 5, R());
    }
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("aS", new THREE.Float32BufferAttribute(A, 4));
    var m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uAmb: U.uLuz, uT: U.uT, uNie: U.uNie, uAlto: U.uAlto, uDir: { value: new THREE.Vector2(o.nx, o.nz) } },
      transparent: true, depthWrite: false, vertexShader: GOTAS_VERT, fragmentShader: GOTAS_FRAG }));
    m.frustumCulled = false; m.renderOrder = 4; m.name = "efectos_gotas";
    var grupo = new THREE.Group(); grupo.name = "efectos_salpicaduras"; grupo.add(m);
    if (o.bruma !== false) grupo.add(crearBruma(THREE, o));
    return grupo;
  }
  var BRUMA_VERT = "attribute vec4 aS; uniform float uT,uSube,uAlto; varying float vA; void main(){ float f=fract(uT*(.35+aS.w*.5)+aS.x); vec3 p=position+vec3(sin(f*5.+aS.y*6.)*(.6+f*1.6)+f*(aS.z-.5)*2.,f*uSube,cos(f*4.+aS.z*6.)*(.6+f*1.6)); vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=(.5+aS.y*.7+f*1.5)*uAlto/max(-mv.z,.5); vA=(1.-f)*(1.-f)*.55; }";
  var BRUMA_FRAG = "varying float vA; uniform vec3 uCol,uAmb; void main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2.; float a=vA*(1.-smoothstep(.3,1.,r)); if(a<.004) discard; gl_FragColor=vec4(uCol*uAmb,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}";
  /** bruma sencilla al pie: puntos que suben despacio; se quita con bruma:false */
  function crearBruma(THREE, o) {
    var R = o.semilla != null ? semilla(o.semilla + 1) : Math.random, P = [], A = [], n = Math.max(6, Math.round(o.ancho * 3));
    for (var i = 0; i < n; i++) {
      var lat = (R() - 0.5) * o.ancho, fo = R() * 2;
      P.push(o.x + o.nx * fo - o.nz * lat, o.base + 0.3, o.z + o.nz * fo + o.nx * lat);
      A.push(R(), R(), R(), R());
    }
    var g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("aS", new THREE.Float32BufferAttribute(A, 4));
    var m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uAmb: U.uLuz, uT: U.uT, uSube: { value: 2.0 }, uAlto: U.uAlto, uCol: { value: new THREE.Color(o.colorBruma != null ? o.colorBruma : 0xf2f6fa) } },
      transparent: true, depthWrite: false, vertexShader: BRUMA_VERT, fragmentShader: BRUMA_FRAG }));
    m.frustumCulled = false; m.renderOrder = 4; m.name = "efectos_bruma"; return m;
  }
  function semilla(s) { var x = s; return function () { x = (x * 16807) % 2147483647; return x / 2147483647; }; }

  window.EfectosAgua = {
    TRENES: TRENES, RADIO_CERCA: RADIO_CERCA, U: U,
    enlazar: enlazar, fijarOleaje: fijarOleaje, fijarViento: fijarViento, factorProfundidad: factorProfundidad,
    alturaOla: alturaOla, glslOla: glslOla, material: material, crearMar: crearMar,
    crearCascada: crearCascada, crearSalpicaduras: crearSalpicaduras, crearBruma: crearBruma
  };
})();
