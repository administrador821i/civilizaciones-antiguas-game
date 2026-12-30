/**
 * Gliese 163 d: hora del día (ciclo de 12 min reales), clima (despejado, nublado, nevada, tormenta) y lo que
 * los muestra: luz, niebla, cielo cubierto, nieve en una sola llamada de dibujo y nubes.
 * estadoEn(s) es pura: pruebas/clima163.test.mjs la comprueba sin navegador.
 * Lo monta gliese_163d_mundo.js (ajustarEscena) y lo actualiza desde su update(). Modula a partir de los
 * valores que el planeta deja en la escena al entrar, no de números copiados.
 */
(function () {
  "use strict";
  var COPOS = 9000; // ventisca completa; la nevada usa 2600
  var CICLO = 720, TR = 18, DURACION = 14400;
  var CLIMAS = {
    despejado: { cub: 0, nie: 0, tor: 0, raf: 0 },
    nublado: { cub: 0.75, nie: 0, tor: 0, raf: 0 },
    nevada: { cub: 0.9, nie: 0.6, tor: 0, raf: 0.15 },
    tormenta: { cub: 1, nie: 1, tor: 1, raf: 1 }
  };
  // elevación del sol en grados según la fracción del ciclo (0 = entrada, de día y despejado)
  var CLAVES = [[0, 30], [0.2, 36], [0.4, 28], [0.55, 16], [0.62, 4], [0.66, -3], [0.7, -10], [0.84, -16], [0.92, -6], [0.96, 3], [1, 30]];
  var AZ0 = Math.atan2(0.574, 0.647); // misma dirección que el sol de ajustarEscena
  var LUNA = normal([0.556, 0.326, -0.765]); // la luna grande del cielo
  var CAL = null, FIJADO = null;

  function normal(v) { var l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
  function mezcla(a, b, t) { return a + (b - a) * t; }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function ss(e0, e1, x) { var t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); }
  function semilla(s) { return function () { var t = s += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /** calendario de tiempo: fondo de despejado, nublado y nevada, y tormentas cada 4-6 min de 60-90 s; semilla fija */
  function calendario() {
    if (CAL) return CAL;
    var R = semilla(163), out = [], t = 0, tor = 180 + R() * 60, primera = true;
    var PICK = ["despejado", "despejado", "despejado", "nublado", "nublado", "nevada", "nevada"];
    while (t < DURACION) {
      for (var f = t; f + 60 < tor; f += 50 + R() * 60) {
        out.push({ t: f, tipo: primera ? "despejado" : PICK[Math.floor(R() * PICK.length)] });
        primera = false;
      }
      out.push({ t: tor, tipo: "tormenta" });
      t = tor + 60 + R() * 30;
      tor = tor + 240 + R() * 120;
    }
    return (CAL = out);
  }
  /** valor de clima en s: cada cambio es una rampa lineal de TR segundos (continua) */
  function clima(s) {
    var c = calendario(), i = 0;
    while (i + 1 < c.length && c[i + 1].t <= s) i++;
    var cur = CLIMAS[c[i].tipo], prev = i > 0 ? CLIMAS[c[i - 1].tipo] : cur, a = i > 0 ? ss(0, TR, s - c[i].t) : 1;
    return { cub: mezcla(prev.cub, cur.cub, a), nie: mezcla(prev.nie, cur.nie, a), tor: mezcla(prev.tor, cur.tor, a), raf: mezcla(prev.raf, cur.raf, a), tipo: c[i].tipo };
  }
  function elevacion(f) {
    for (var k = 1; k < CLAVES.length; k++) if (f <= CLAVES[k][0]) { var a = CLAVES[k - 1], b = CLAVES[k]; return mezcla(a[1], b[1], (f - a[0]) / (b[0] - a[0])); }
    return CLAVES[0][1];
  }

  /** estado en el segundo s desde la entrada: hora, sol, luna y clima (función pura) */
  function estadoEn(s) {
    var f = (((s % CICLO) + CICLO) % CICLO) / CICLO, grados = elevacion(f), r = grados * Math.PI / 180;
    var az = AZ0 + 0.22 * Math.sin(2 * Math.PI * f);
    var dia = ss(-6, 8, grados), noche = ss(-1, -9, grados), ocaso = Math.exp(-Math.pow((grados - 1) / 7, 2));
    var sol = [Math.cos(r) * Math.sin(az), Math.sin(r), Math.cos(r) * Math.cos(az)];
    var luz = normal([mezcla(sol[0], LUNA[0], noche), mezcla(sol[1], LUNA[1], noche), mezcla(sol[2], LUNA[2], noche)]);
    var w = clima(s);
    return { hora: f, elevacion: grados, dia: dia, noche: noche, ocaso: ocaso, cub: w.cub, nie: w.nie, tor: w.tor, raf: w.raf, clima: w.tipo, luz: luz };
  }

  var E = null;
  function fijadoEn(o) {
    var s = o.hora != null ? o.hora * CICLO : (E ? E.ultimoS : 0);
    var st = estadoEn(s);
    if (o.clima && CLIMAS[o.clima]) { var c = CLIMAS[o.clima]; st.cub = c.cub; st.nie = c.nie; st.tor = c.tor; st.raf = c.raf; st.clima = o.clima; }
    return st;
  }
  function restaurar() { // universo.js libera los materiales del planeta al salir: aquí se deshace lo que tocamos fuera
    if (!E || E.restaurado) return;
    E.restaurado = true;
    E.escena.environmentIntensity = 1;
    if (window.EfectosVDB) window.EfectosVDB.viento = 0; // el viento global es de los efectos, no del clima
  }

  /** lee los valores de día que el planeta dejó en la escena: la modulación parte de ellos */
  function leerBase(o) {
    return {
      sunI: o.sol.intensity, sunC: o.sol.color.clone(),
      hemiI: o.hemi.intensity, hemiS: o.hemi.color.clone(), hemiG: o.hemi.groundColor.clone(),
      expo: o.renderer.toneMappingExposure, bloom: o.bloom ? o.bloom.strength : 0,
      fogC: o.escena.fog ? o.escena.fog.color.clone() : null, fogD: o.escena.fog ? o.escena.fog.density : 0,
      env: o.escena.environmentIntensity == null ? 1 : o.escena.environmentIntensity,
      sol: o.luz.clone()
    };
  }

  /** o: { escena, camara, renderer, sol, hemi, bloom, worldRoot, cielo, luz, viejas(), listo(), M(), THREE } */
  function montar(THREE, o) {
    var GT = window.GlieseTrozo && window.GlieseTrozo.util, U = GT && GT.U;
    var reducido = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    var cielo = o.cielo;
    E = { THREE: THREE, o: o, U: U, t0: null, ultimoS: 0, base: leerBase(o), reducido: reducido, restaurado: false, sol: new THREE.Vector3(), escena: o.escena };
    E.base.sol = o.luz.clone();
    // nubes: las volumétricas de EfectosVDB si existen; si no, la versión de billboards de efectos_cielo.js
    var VDB = window.EfectosVDB;
    if (!(VDB && VDB.TIPOS.nubes) && window.EfectosCielo) {
      var tex = new THREE.TextureLoader().load("assets/blender/gliese_667/trozo/cumulos.webp");
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 2;
      E.nubes = window.EfectosCielo.nubes(THREE, { textura: tex, n: 26, radio: 1300, y0: 300, y1: 410, vel: reducido ? 0.4 : 1, sol: E.sol });
      o.worldRoot.add(E.nubes.mesh || E.nubes);
      (E.nubes.mesh || E.nubes).material.addEventListener("dispose", restaurar);
    }
    // nieve: un solo Points; los primeros copos son la nevada y todos juntos, la tormenta
    var N = COPOS, P = [], A = [], R = semilla(9);
    for (var i = 0; i < N; i++) { P.push((R() - 0.5) * 36, R() * 18 - 3, (R() - 0.5) * 36); A.push(R(), R(), R(), R()); }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute("aS", new THREE.Float32BufferAttribute(A, 4));
    var mat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uAlto: { value: 700 }, uTor: { value: 0 }, uRaf: { value: 0 }, uViento: { value: 0.8 }, uCol: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: "attribute vec4 aS; uniform float uT,uAlto,uTor,uRaf,uViento; varying float vA;\n" +
        "void main(){ vec3 p=position; float ras=step(.8,aS.z);\n" +
        " float v=(3.2+aS.w*3.4)*(.35+.65*uTor);\n" +
        " vec3 pc=p; pc.y=mod(p.y-uT*v+3.,18.)-3.; pc.x=mod(p.x+uT*uViento*(.6+aS.x)+18.,36.)-18.; pc.z=mod(p.z+uT*uViento*.35+18.,36.)-18.;\n" +
        " vec3 pr=p; pr.y=-2.4+mod(aS.y*2.2+uT*.3*aS.x,2.2); pr.x=mod(p.x+uT*uRaf*(9.+8.*aS.x)+18.,36.)-18.; pr.z=mod(p.z+uT*uRaf*3.+18.,36.)-18.;\n" +
        " p=mix(pc,pr,ras);\n" +
        " vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; float D=-mv.z;\n" +
        " gl_PointSize=clamp((.03+aS.y*.03)*uAlto/max(D,.5),1.5,14.)*(1.+2.2*uTor);\n" +
        " vA=smoothstep(1.5,4.,D)*(1.-smoothstep(12.,18.,D))*.85*mix(1.,uRaf,ras);\n}",
      fragmentShader: "uniform vec3 uCol; uniform float uTor; varying float vA; void main(){ vec2 q=gl_PointCoord-.5; q=vec2(q.x*.93-q.y*.37,q.x*.37+q.y*.93); q.y*=1.+3.5*uTor; float r=length(q)*2.; float a=vA*(1.-smoothstep(.3,1.,r)); if(a<.01) discard; gl_FragColor=vec4(uCol,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
      transparent: true, depthWrite: false
    });
    E.copos = new THREE.Points(geo, mat); E.copos.frustumCulled = false; E.copos.renderOrder = 6; E.copos.visible = false; E.copos.name = "c163_copos";
    E.copos.geometry.setDrawRange(0, 0);
    o.worldRoot.add(E.copos); mat.addEventListener("dispose", restaurar);
  }

  function aplicar(st, t, cam) {
    var o = E.o, b = E.base, L = st.luz, cub = st.cub, nie = st.nie, tor = st.tor, dia = st.dia, noche = st.noche, ocaso = st.ocaso;
    var THREE = E.THREE;
    // dirección del sol (o de la luna de noche): sombras, cielo, agua y nubes la leen
    o.luz.set(L[0], L[1], L[2]); E.sol.set(L[0], L[1], L[2]);
    if (E.U && E.U.uSolDir) E.U.uSolDir.value.copy(E.sol);
    o.cielo.uniforms.uSolDir.value.copy(E.sol);
    o.cielo.uniforms.uNoche.value = noche; o.cielo.uniforms.uOcaso.value = ocaso; o.cielo.uniforms.uCub.value = cub;
    // color del sol: parte del color de día leído al entrar, se dora al atardecer y se enfría con la luna
    var gold = new THREE.Color(1, 0.56, 0.30), luna = new THREE.Color(0.52, 0.64, 0.92);
    var cs = b.sunC.clone().lerp(gold, ocaso * 0.9);
    o.cielo.uniforms.uGlare.value.set(cs.r, cs.g, cs.b); // es un Vector3: copy(Color) lo dejaba en NaN y el bloom lo extendía a toda la imagen
    o.sol.color.copy(cs).lerp(luna, noche);
    // luz: el valor de día (b.sunI) escala con el día y se apaga con la nube y la tormenta
    var luzK = mezcla(0.16, 1, dia) * (1 - 0.45 * cub) * (1 - 0.5 * tor);
    o.sol.intensity = b.sunI * luzK;
    o.hemi.color.copy(b.hemiS).lerp(new THREE.Color(0.86, 0.90, 0.95), 0.8 * Math.max(tor, nie * 0.6)).lerp(new THREE.Color(0.22, 0.32, 0.62), noche);
    o.hemi.intensity = b.hemiI * mezcla(0.62, 1, dia) * (1 - 0.1 * cub) * (1 + 0.55 * tor); // con nieve en el aire la luz llega de todas partes: suelo blanco sin sombras
    o.renderer.toneMappingExposure = b.expo * (1 - 0.12 * tor) * (1 - 0.05 * cub);
    if (o.bloom) o.bloom.strength = mezcla(b.bloom, b.bloom * 3.5, noche);
    o.escena.environmentIntensity = b.env * (1 - 0.6 * noche) * (1 - 0.35 * tor);
    // mar, espuma y placas: no reciben luces de three, así que se les pasa la luz ambiente
    var luzMar = window.EfectosAgua && window.EfectosAgua.U.uLuz.value;
    if (luzMar) luzMar.setRGB(1, 1, 1).lerp(new THREE.Color(0.10, 0.15, 0.26), noche).multiplyScalar(1 - 0.3 * Math.max(tor, 0.5 * cub));
    if (window.EfectosAgua && o.escena.fog) window.EfectosAgua.U.uNieC.value = o.escena.fog.color;
    // niebla: el color de día se apaga de noche y se vuelve blanco con la tormenta
    if (o.escena.fog && b.fogC) {
      var k = clamp01(0.9 * tor + 0.25 * cub * (1 - tor)), fn = new THREE.Color(0.035, 0.06, 0.11), fs = new THREE.Color(0.58, 0.63, 0.68).multiplyScalar(0.45 + 0.55 * dia);
      o.escena.fog.color.copy(b.fogC).lerp(fn, noche).lerp(fs, k);
      var alto = ss(6, 140, cam.position.y), base = o.escena.fog.density;
      var dS = mezcla(0.0095, 0.0020, alto);
      var dens = mezcla(base, Math.max(base, dS), tor);
      o.escena.fog.density = dens; if (E.U) E.U.uNie.value = dens;
    }
    // ventanas y fachadas: emisión que sube de noche
    var M = o.M && o.M();
    if (M) {
      if (M.fachada) M.fachada.emissiveIntensity = mezcla(0.5, 1.4, noche);
      if (M.luces) M.luces.uniforms.uN.value = Math.max(noche, 0.7 * tor);
      if (M.ventana) M.ventana.emissiveIntensity = mezcla(0.3, 1.6, noche);
    }
    // nieve: cuántos copos según el tiempo, en una sola llamada de dibujo
    var c = E.copos, cuantos = Math.round(COPOS * tor + (1 - tor) * 2600 * nie);
    if (c) {
      c.visible = cuantos > 0; c.geometry.setDrawRange(0, cuantos); c.position.copy(cam.position);
      var u = c.material.uniforms;
      u.uT.value = t; u.uAlto.value = o.renderer.domElement.height * cam.projectionMatrix.elements[5] * 0.5;
      u.uTor.value = tor; u.uRaf.value = st.raf * (E.reducido ? 0 : 1); u.uViento.value = 0.8 + 6.5 * tor;
      u.uCol.value.setRGB(mezcla(0.96, 0.36, noche), mezcla(0.97, 0.42, noche), mezcla(1, 0.56, noche));
    }
    var viejas = o.viejas && o.viejas(); if (viejas) viejas.visible = false; // los 600 copos de siempre se callan aquí
    // nubes: cantidad y color por clima y hora
    var tinte = new THREE.Color(mezcla(1, 0.52, cub * 0.7), mezcla(1, 0.58, cub * 0.7), mezcla(1, 0.66, cub * 0.7)).lerp(new THREE.Color(0.12, 0.15, 0.24), noche);
    E.nubesEstado = { cantidad: Math.round(8 + 18 * cub), opacidad: (0.02 + 0.8 * cub) * (1 - Math.max(tor, nie)), color: tinte.clone() };
    var nb = E.nubes && (E.nubes.mesh || E.nubes);
    if (nb && nb.userData.fijar) nb.userData.fijar({ opacidad: E.nubesEstado.opacidad, n: E.nubesEstado.cantidad, tinte: tinte });
    // viento para las nubes volumétricas y oleaje para el agua
    var VDB = window.EfectosVDB;
    if (VDB) VDB.viento = 0.2 + 0.8 * tor;
    if (window.Gliese163D) window.Gliese163D.oleaje = Math.max(tor, 0.25 * cub); // lo lee el update del planeta
  }

  function actualizar(t, dt, cam) {
    if (!E) return;
    if (E.t0 === null) E.t0 = t;
    var s = t - E.t0;
    E.ultimoS = s;
    var st = FIJADO ? fijadoEn(FIJADO) : estadoEn(s);
    if (E.nubes && (E.nubes.mesh || E.nubes).userData.mover) (E.nubes.mesh || E.nubes).userData.mover(dt, cam);
    aplicar(st, t, cam);
  }

  window.Gliese163DClima = {
    CICLO: CICLO, CLIMAS: CLIMAS, estadoEn: estadoEn,
    montar: montar, actualizar: actualizar,
    /** prueba: fijar({hora: 0..1, clima: "tormenta"|"despejado"|"nublado"|"nieve"}); fijar(null) vuelve al ciclo */
    fijar: function (o) { FIJADO = o ? { hora: o.hora, clima: o.clima === "nieve" ? "nevada" : o.clima } : null; },
    /** estado de nubes que se aplicó en el último cuadro (cantidad, opacidad, color) */
    nubes: function () { return E && E.nubesEstado; }
  };
})();
