/**
 * Efectos volumétricos de atlas (bruma, humo...) horneados en Blender: cada instancia es un cartel que gira hacia la
 * cámara, reproduce la secuencia de fotogramas y recalcula la luz del sol y del cielo en el sombreador.
 * Uso: var m = EfectosVDB.crear(THREE, "bruma", { posiciones: [[x, y_pie, z, escala]], tamaño: 10 }); scene.add(m);
 *      m.update(t, camara, sol, colorSol, colorCielo) en cada fotograma.
 * Añadir un efecto nuevo = añadir una entrada a TIPOS y sus dos atlas: assets/efectos/<tipo>_a.webp y _b.webp.
 * Opciones por tipo (todas opcionales): cerca/lejos: [a, b] en metros del desvanecido; espejo: "azar" (por defecto),
 * "viento" (se espeja según el sentido del viento en pantalla) o "nada"; variantes: cada instancia usa una celda fija
 * del atlas, sin fotogramas ni fundido, y el viento no mueve la parte alta; niebla: multiplicador de la distancia que usa
 * la niebla del planeta (1 por defecto; 0.35 hace que el cúmulo se vea a través de ella); pie: fracción de la altura que se
 * hunde el cartel (lo que el atlas deja vacío por abajo; 0 por defecto). Las opciones van en TIPOS.
 */
(function () {
  "use strict";

  var RUTA = "assets/efectos/";
  var TIPOS = {
    bruma: { columnas: 8, filas: 4, celda: [256, 192], fps: 12, opacidad: 0.6 },
    cumulo: { columnas: 3, filas: 2, celda: [512, 256], variantes: true, opacidad: 0.85, lejos: [2200, 2500], niebla: 0.35 }, // celdas fijas, se ven desde lejos
    nieve: { columnas: 8, filas: 4, celda: [256, 128], fps: 16, opacidad: 0.65, espejo: "viento", pie: 0.055 },
    vapor: { columnas: 8, filas: 4, celda: [128, 256], fps: 10, opacidad: 0.75, pie: 0.07, espejo: "viento" },
    estela: { columnas: 8, filas: 4, celda: [256, 128], fps: 14, opacidad: 0.8, pie: 0.06 }
  };
  var cache = {};
  /** viento global 0..1: refuerza la inclinación y la velocidad de todos los efectos; se puede cambiar en marcha */
  var API = window.EfectosVDB = { viento: 0, TIPOS: TIPOS, crear: crear };

  /** pseudoaleatorio estable por instancia: el reparto es igual en cada carga */
  function azar(i, k) { var s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }

  /** celda fija para la instancia i: distinta de la de la instancia ya colocada más cercana, así no se repiten vecinas */
  function celdaLibre(P, asig, i, N) {
    var j = -1, d = Infinity;
    for (var q = 0; q < i; q++) { var e = Math.hypot(P[q][0] - P[i][0], P[q][2] - P[i][2]); if (e < d) { d = e; j = q; } }
    var c0 = Math.floor(azar(i, 4) * N);
    for (var t = 0; t < N; t++) { var c = (c0 + t) % N; if (j < 0 || asig[j] !== c) return c; }
    return c0;
  }

  /** las dos texturas de un tipo, compartidas por todas sus mallas; la malla no se ve hasta que ambas están decodificadas */
  function cargar(THREE, tipo) {
    if (cache[tipo]) return cache[tipo];
    var E = cache[tipo] = { listas: 0, mallas: [], tex: {} };
    ["a", "b"].forEach(function (k) {
      var t = E.tex[k] = new THREE.TextureLoader().load(RUTA + tipo + "_" + k + ".webp", function (tx) {
        var img = tx.image;
        (img && img.decode ? img.decode() : Promise.resolve()).then(function () {
          if (++E.listas === 2) { E.mallas.forEach(function (m) { m.visible = true; }); E.mallas = []; } // ya no hace falta guardarlas
        }, function () { console.warn("[efectos_vdb] no se pudo decodificar", tipo + "_" + k); });
      }, undefined, function () { console.warn("[efectos_vdb] falta la textura", tipo + "_" + k); });
      t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.flipY = false; // fotograma 0 arriba a la izquierda
    });
    return E;
  }

  var VERT = [
    "uniform float uT, uTam, uAsp, uCols, uRows, uFps, uOpac, uViento, uPie; uniform vec2 uCerca, uLejos;",
    "attribute vec4 aP; attribute vec4 aR; attribute vec2 aV;",
    "varying vec2 vL; varying vec3 vF, vEx, vEy, vEz; varying float vK;",
    "#include <fog_pars_vertex>",
    "void main(){",
    "  vec3 toC=cameraPosition-aP.xyz; float D=length(toC);",
    "  float k=uOpac*smoothstep(uCerca.x,uCerca.y,D)*(1.-smoothstep(uLejos.x,uLejos.y,D));", // se desvanece cerca y lejos
    "  vec3 fh=vec3(toC.x,0.,toC.z); fh=dot(fh,fh)>1e-6?normalize(fh):vec3(0.,0.,1.);",
    "  vec3 cd=toC/max(D,1e-4);",
    "  vec3 fw=normalize(mix(fh,cd,smoothstep(.75,.99,cd.y)*.8));", // desde muy arriba se inclina hacia la cámara
    "  vec3 ri=normalize(cross(vec3(0.,1.,0.),fh)), up=cross(fw,ri);",
    "#ifdef ESPEJO_VIENTO",
    "  float sg=dot(ri,vec3(aV.x,0.,aV.y))<0.?-1.:1.;", // sin espejo al azar: lo decide el sentido del viento en pantalla
    "  float vv=length(aV); if(vv>1e-4) k*=smoothstep(0.,.25,abs(dot(ri.xz,aV))/vv);", // se desvanece al cruzar el eje del viento: no se voltea de golpe
    "#else",
    "  float sg=aR.y;",
    "#endif",
    "  float W=uTam*aP.w*mix(.85,1.15,aR.z), H=W*uAsp;",
    "#ifdef VARIANTES",
    "  vF=vec3(floor(aR.x+.5),0.,0.);", // celda fija: sin fotogramas ni fundido
    "#else",
    "  float N=uCols*uRows, f=uT*uFps+aR.x*N;",
    "  vF=vec3(mod(floor(f),N),mod(floor(f)+1.,N),fract(f));",
    "#endif",
    "  vec2 l=vec2(position.x+.5,1.-position.y); if(sg<0.) l.x=1.-l.x;", // espejo horizontal
    "  vL=l;",
    "#ifdef VARIANTES",
    "  vec3 desp=vec3(0.);", // las variantes no se balancean con el viento
    "#else",
    "  float top=position.y*position.y;", // solo la parte alta se inclina con el viento
    "  vec3 desp=vec3(aV.x,0.,aV.y)*top*(1.+2.2*uViento);",
    "  desp.x+=sin(uT*1.3+aR.x*6.283)*.05*top; desp.z+=cos(uT*1.1+aR.x*6.283)*.04*top;",
    "#endif",
    "  vec3 p=aP.xyz+ri*(position.x*W)+up*((position.y-uPie)*H)+desp;", // pie: hunde el cartel lo que el atlas deja vacío por abajo
    "  vEx=ri*sg; vEy=up; vEz=fw; vK=k;",
    "  vec4 mvPosition=viewMatrix*vec4(p,1.);",
    "  gl_Position=k>.002?projectionMatrix*mvPosition:vec4(2.,2.,2.,1.);", // opacidad 0 o muy lejos: el cartel no se dibuja
    "  #include <fog_vertex>",
    "}"
  ].join("\n");

  var FRAG = [
    "uniform sampler2D tA; uniform sampler2D tB;",
    "uniform float uCols, uRows, uNiebla; uniform vec2 uMg; uniform vec3 uTinte, uColSol, uColCielo, uSol;",
    "varying vec2 vL; varying vec3 vF, vEx, vEy, vEz; varying float vK;",
    "#include <fog_pars_fragment>",
    "void main(){",
    "  vec2 l=clamp(vL,uMg,1.-uMg);", // medio píxel de margen: no sangra la celda vecina
    "  float k0=floor(vF.x+.5), k1=floor(vF.y+.5);",
    "  vec2 c0=vec2(mod(k0,uCols),floor((k0+.5)/uCols)), c1=vec2(mod(k1,uCols),floor((k1+.5)/uCols));",
    "  vec2 u0=(c0+l)/vec2(uCols,uRows);",
    "#ifdef VARIANTES",
    "  vec4 a0=texture2D(tA,u0), b0=texture2D(tB,u0);", // variantes: 2 lecturas
    "  vec3 A=a0.rgb*a0.rgb, B=b0.rgb*b0.rgb; float al=a0.a;",
    "#else",
    "  vec2 u1=(c1+l)/vec2(uCols,uRows);",
    "  vec4 a0=texture2D(tA,u0), a1=texture2D(tA,u1), b0=texture2D(tB,u0), b1=texture2D(tB,u1);", // 4 lecturas en total
    "  float bl=vF.z;",
    "  vec3 A=mix(a0.rgb*a0.rgb,a1.rgb*a1.rgb,bl), B=mix(b0.rgb*b0.rgb,b1.rgb*b1.rgb,bl);", // cada canal es una dirección de luz premultiplicada: _a r=derecha g=arriba b=cámara; _b r=izquierda g=abajo b=detrás
    "  float al=mix(a0.a,a1.a,bl);",
    "#endif",
    "  vec3 d=vec3(dot(uSol,vEx),dot(uSol,vEy),dot(uSol,vEz));",
    "  vec3 dp=max(d,0.), dn=max(-d,0.);",
    "  float s=dot(A,dp*dp)+dot(B,dn*dn);", // escalar: cada canal pesa la dirección de luz que le corresponde
    "  float amb=dot(A+B,vec3(1./6.));", // ambiente: media de las seis direcciones (ya premultiplicada)
    "  vec3 luz=uColSol*s+uColCielo*amb;", // A y B ya salen premultiplicadas por alfa
    "  float a=al*vK;",
    "  if(a<.002) discard;",
    "  vec4 g=vec4(uTinte*luz*vK,a);", // premultiplicado
    "#ifdef USE_FOG",
    "  #ifdef FOG_EXP2",
    "    float ff=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth*uNiebla*uNiebla);",
    "  #else",
    "    float ff=smoothstep(fogNear,fogFar,vFogDepth*uNiebla);",
    "  #endif",
    "  g.rgb=mix(g.rgb,fogColor*g.a,ff);", // niebla sobre premultiplicado: se mezcla con fogColor*alfa
    "#endif",
    "  gl_FragColor=vec4(g.rgb/g.a,g.a);", // el tonemapping va sobre el color sin premultiplicar para no oscurecer los bordes
    "  #include <tonemapping_fragment>",
    "  #include <colorspace_fragment>",
    "  gl_FragColor.rgb*=gl_FragColor.a;",
    "}"
  ].join("\n");

  /** crea la malla de un tipo con sus posiciones (pie del efecto); una sola llamada de dibujo */
  function crear(THREE, tipo, o) {
    var T = TIPOS[tipo];
    if (!T) throw new Error("EfectosVDB: tipo desconocido '" + tipo + "'");
    o = o || {};
    var P = o.posiciones || [], n = P.length, tam = o.tamaño || 1, vel = o.velocidad == null ? 1 : o.velocidad, vien = o.viento || [0, 0];
    var defs = (T.variantes ? "#define VARIANTES\n" : "") + (T.espejo === "viento" ? "#define ESPEJO_VIENTO\n" : "");
    var cerca = T.cerca || [1.5, 6], lejos = T.lejos || [500, 700], N = T.columnas * T.filas, asig = new Float32Array(n);
    var E = cargar(THREE, tipo), base = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    var g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute("position", base.attributes.position); g.setAttribute("uv", base.attributes.uv);
    var aP = new Float32Array(n * 4), aR = new Float32Array(n * 4), aV = new Float32Array(n * 2), cen = new THREE.Vector3(), esc = 0, rad = 0;
    for (var i = 0; i < n; i++) {
      var p = P[i], s = p[3] == null ? 1 : p[3];
      aP.set([p[0], p[1], p[2], s], i * 4);
      asig[i] = T.variantes ? celdaLibre(P, asig, i, N) : azar(i, 1);
      var espejo = T.espejo === "nada" || T.espejo === "viento" ? 1 : (azar(i, 2) < 0.5 ? -1 : 1);
      aR.set([asig[i], espejo, azar(i, 3), 0], i * 4); // fase (o celda fija en variantes), espejo, variación de tamaño
      aV.set(vien, i * 2);
      cen.x += p[0] / n; cen.y += p[1] / n; cen.z += p[2] / n; esc = Math.max(esc, s);
    }
    for (i = 0; i < n; i++) rad = Math.max(rad, Math.hypot(P[i][0] - cen.x, P[i][1] - cen.y, P[i][2] - cen.z));
    g.setAttribute("aP", new THREE.InstancedBufferAttribute(aP, 4)); g.setAttribute("aR", new THREE.InstancedBufferAttribute(aR, 4)); g.setAttribute("aV", new THREE.InstancedBufferAttribute(aV, 2));
    g.instanceCount = n;
    // esfera para el recorte de vista: cubre el cartel más alto y el balanceo del viento (3.2 = 1 + 2.2 con el viento al máximo)
    g.boundingSphere = new THREE.Sphere(cen.clone().add(new THREE.Vector3(0, tam * 0.4, 0)), rad + tam * esc * 1.3 * Math.max(1, T.celda[1] / T.celda[0]) + tam + 3.2 * Math.hypot(vien[0], vien[1]) + 2);

    var uni = Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), {
      tA: { value: E.tex.a }, tB: { value: E.tex.b }, uT: { value: 0 }, uTam: { value: tam }, uAsp: { value: T.celda[1] / T.celda[0] },
      uCols: { value: T.columnas }, uRows: { value: T.filas }, uFps: { value: T.fps || 0 }, uOpac: { value: T.opacidad }, uViento: { value: 0 },
      uCerca: { value: new THREE.Vector2(cerca[0], cerca[1]) }, uPie: { value: T.pie || 0 }, uNiebla: { value: T.niebla || 1 }, uLejos: { value: new THREE.Vector2(lejos[0], lejos[1]) },
      uMg: { value: new THREE.Vector2(0.5 / T.celda[0], 0.5 / T.celda[1]) }, uTinte: { value: new THREE.Color(o.color == null ? 0xffffff : o.color) },
      uSol: { value: new THREE.Vector3(0, 1, 0) }, uColSol: { value: new THREE.Color(1, 0.7, 0.42) }, uColCielo: { value: new THREE.Color(0.5, 0.5, 0.5) }
    });
    var mat = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: defs + VERT, fragmentShader: defs + FRAG, fog: true, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
    var m = new THREE.Mesh(g, mat); m.name = "efecto_" + tipo; m.renderOrder = 4; m.visible = E.listas === 2; if (!m.visible) E.mallas.push(m); // solo se guarda si aún espera a las texturas

    var fase = 0, ult = null, ef = 0;
    /** t: segundos del planeta; camara se admite por firma (el sombreador usa cameraPosition del render) */
    m.update = function (t, camara, sol, colSol, colCielo) {
      var dt = ult == null ? 0 : Math.max(0, Math.min(0.1, t - ult)); ult = t;
      fase += dt * vel * (1 + 0.8 * API.viento); // la fase se acumula: cambiar la velocidad no da saltos
      ef += (API.viento - ef) * Math.min(1, dt * 3); // la inclinación también se suaviza
      uni.uT.value = fase; uni.uViento.value = ef;
      if (sol) uni.uSol.value.copy(sol);
      if (colSol) uni.uColSol.value.copy(colSol);
      if (colCielo) uni.uColCielo.value.copy(colCielo);
    };
    return m;
  }
})();
