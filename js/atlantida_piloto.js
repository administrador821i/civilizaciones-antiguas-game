/* ============================================================================
 * ATLÁNTIDA PILOTO — MOTOR DE LOS 4 MÉTODOS UNIDOS EN THREE.JS
 * 1. Simon Zhang:     Columnata circular cerrada de 24 columnas+arcos (Array),
 *                     estatua central, agua plana reflectante (Apogeo / Inundada),
 *                     hiedra en piedra y rayos de sol entre columnas.
 * 2. Keanu Visuals:   Bloques de color por categoría (azul/naranja/verde/turquesa/morado),
 *                     intro build-up bloque a bloque y vuelo continuo sin cortes.
 * 3. Tiarnan:         Carga GLB con LOD (LOD0/LOD1) desde Blender sin cambiar motor.
 * 4. Extraordinary3D: Vegetación en 3 capas con 5 verdes variados pegada al suelo,
 *                     musgo solo donde hay humedad, niebla baja y transición gris→color.
 *
 * También expone window.CivPilotFramework para reutilizar el mismo pipeline en
 * Atenas, Roma y Machu Picchu.
 * ============================================================================ */
(function () {
  "use strict";

  var API = window.GameAPI;
  if (!API || !API.THREE) {
    console.warn("[atlantida_piloto] Falta window.GameAPI.THREE");
    return;
  }
  var THREE = API.THREE;

  /* ==================== PALETAS KEANU Y ARCILLA (EXTRAORDINARY3D) ==================== */
  var KEANU_COLORS = {
    estructura: 0x2563eb, // Azul: piedra, columnas, arcos, muros
    techo_oro:  0xea580c, // Naranja: techos, oricalco, madera, cornisas
    vegetacion: 0x16a34a, // Verde: musgo, hiedra, arbustos, cipreses
    agua:       0x06b6d4, // Turquesa: canales, estanque, inundación
    acentos:    0x9333ea  // Morado: estatua central, estandartes, braseros
  };

  var keanuMats = {};
  Object.keys(KEANU_COLORS).forEach(function (k) {
    keanuMats[k] = new THREE.MeshStandardMaterial({
      color: KEANU_COLORS[k],
      roughness: k === "agua" ? 0.15 : 0.62,
      metalness: k === "techo_oro" ? 0.15 : 0.05,
      transparent: k === "agua",
      opacity: k === "agua" ? 0.85 : 1.0
    });
  });

  var clayMat = new THREE.MeshStandardMaterial({
    color: 0x8f969e,
    roughness: 0.78,
    metalness: 0.04
  });

  var clayWaterMat = new THREE.MeshStandardMaterial({
    color: 0x6f7882,
    roughness: 0.25,
    metalness: 0.08,
    transparent: true,
    opacity: 0.82
  });

  /* ==================== TEXTURAS PBR PROCEDURALES (MÁRMOL, MUSGO, AGUA GLSL) ==================== */
  function seededRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makePBRStoneTexture(baseHex, veinHex, mossAmt, seed) {
    var S = 256;
    var cCv = document.createElement("canvas"); cCv.width = cCv.height = S;
    var bCv = document.createElement("canvas"); bCv.width = bCv.height = S;
    var gC = cCv.getContext("2d"), gB = bCv.getContext("2d");
    gC.fillStyle = baseHex; gC.fillRect(0, 0, S, S);
    gB.fillStyle = "#808080"; gB.fillRect(0, 0, S, S);
    var rnd = seededRng(seed || 777);

    // Grano mineral + vetas de mármol/caliza
    for (var i = 0; i < 1800; i++) {
      var x = rnd() * S, y = rnd() * S, w = 2 + rnd() * 14, h = 1 + rnd() * 3;
      gC.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.08)" : veinHex;
      gC.fillRect(x, y, w, h);
      var bv = rnd() > 0.5 ? 148 : 108;
      gB.fillStyle = "rgb(" + bv + "," + bv + "," + bv + ")";
      gB.fillRect(x, y, w, h);
    }
    // Juntas de sillería clásica
    gC.strokeStyle = "rgba(70,65,55,0.28)"; gC.lineWidth = 1.5;
    gB.strokeStyle = "#454545"; gB.lineWidth = 2;
    for (var r = 0; r < 6; r++) {
      var yy = (r / 6) * S;
      gC.beginPath(); gC.moveTo(0, yy); gC.lineTo(S, yy); gC.stroke();
      gB.beginPath(); gB.moveTo(0, yy); gB.lineTo(S, yy); gB.stroke();
    }
    // Parches de musgo húmedo en la parte inferior si mossAmt > 0
    if (mossAmt > 0) {
      for (var m = 0; m < 450 * mossAmt; m++) {
        var mx = rnd() * S;
        var my = S * (0.42 + rnd() * 0.58);
        var mr = 3 + rnd() * 11;
        gC.fillStyle = rnd() > 0.4 ? "rgba(42,88,36,0.36)" : "rgba(62,108,42,0.28)";
        gC.beginPath(); gC.arc(mx, my, mr, 0, Math.PI * 2); gC.fill();
        gB.fillStyle = "rgba(180,180,180,0.25)";
        gB.beginPath(); gB.arc(mx, my, mr * 0.8, 0, Math.PI * 2); gB.fill();
      }
    }

    var map = new THREE.CanvasTexture(cCv);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 2);
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    var bump = new THREE.CanvasTexture(bCv);
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(2, 2);
    return { map: map, bumpMap: bump };
  }

  function createAtlantisWaterShader(uniforms) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: uniforms.uTime,
        uFloodMix: uniforms.uFloodMix, // 0 = Apogeo turquesa cristalino, 1 = Inundada verde turbia Simon Zhang
        uSunDir: uniforms.uSunDir,
        uSkyColor: uniforms.uSkyColor,
        uSunColor: uniforms.uSunColor,
        uClayMix: uniforms.uClayMix,
        uBlockMix: uniforms.uBlockMix
      },
      vertexShader: [
        "varying vec3 vWorldPos;",
        "uniform float uTime;",
        "void main() {",
        "  vec3 p = position;",
        "  float w = sin(p.x * 0.25 + uTime * 1.4) * cos(p.z * 0.22 - uTime * 1.1) * 0.035;",
        "  p.y += w;",
        "  vec4 wp = modelMatrix * vec4(p, 1.0);",
        "  vWorldPos = wp.xyz;",
        "  gl_Position = projectionMatrix * viewMatrix * wp;",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform float uTime, uFloodMix, uClayMix, uBlockMix;",
        "uniform vec3 uSunDir, uSkyColor, uSunColor;",
        "varying vec3 vWorldPos;",
        "float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }",
        "float noise(vec2 p){",
        "  vec2 i = floor(p), f = fract(p);",
        "  f = f * f * (3.0 - 2.0 * f);",
        "  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);",
        "}",
        "void main() {",
        "  vec2 p1 = vWorldPos.xz * 0.18 + vec2(uTime * 0.14, -uTime * 0.11);",
        "  vec2 p2 = vWorldPos.xz * 0.36 + vec2(-uTime * 0.10, uTime * 0.16);",
        "  float n1 = noise(p1), n2 = noise(p2);",
        "  float rip = (n1 * 0.6 + n2 * 0.4) - 0.5;",
        "  vec3 N = normalize(vec3(rip * 0.16, 1.0, (n2 - n1) * 0.16));",
        "  vec3 V = normalize(cameraPosition - vWorldPos);",
        "  vec3 L = normalize(uSunDir);",
        "  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);",
        "  vec3 H = normalize(L + V);",
        "  float spec = pow(max(dot(N, H), 0.0), 96.0);",
        "  // Apogeo: turquesa mediterráneo limpio | Inundada (Simon Zhang): verde esmeralda turbio con reflejo",
        "  vec3 colPeak = mix(vec3(0.03, 0.28, 0.42), vec3(0.08, 0.56, 0.62), n1 * 0.6 + 0.2);",
        "  vec3 colFlood = mix(vec3(0.04, 0.18, 0.15), vec3(0.11, 0.30, 0.23), n2 * 0.65 + 0.15);",
        "  vec3 baseCol = mix(colPeak, colFlood, uFloodMix);",
        "  float caustic = smoothstep(0.55, 0.88, n1 * 0.55 + n2 * 0.55) * (1.0 - uFloodMix * 0.45);",
        "  vec3 col = mix(baseCol, uSkyColor * 0.88, clamp(fresnel * 0.72 + 0.08, 0.0, 0.82));",
        "  col += uSunColor * (spec * 1.15 + caustic * 0.18);",
        "  // Transiciones Keanu (turquesa plano) y Extraordinary3D (gris arcilla)",
        "  col = mix(col, vec3(0.45, 0.49, 0.53), uClayMix);",
        "  col = mix(col, vec3(0.024, 0.714, 0.831), uBlockMix);",
        "  float alpha = mix(0.86, 0.92, uFloodMix);",
        "  gl_FragColor = vec4(col, alpha);",
        "}"
      ].join("\n"),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
  }

  /* ==================== ESTADO DEL PILOTO LA ATLÁNTIDA ==================== */
  var state = {
    active: false,
    era: "flooded",         // "peak" (Apogeo intacto) | "flooded" (Recién inundada Simon Zhang)
    targetFlood: 1.0,
    floodMix: 1.0,
    visualMode: "real",     // "blocks" (Keanu) | "clay" (Extraordinary3D) | "real" (Fotorrealista)
    introPlaying: false,
    introTime: 0,
    introDur: 9.2,
    tourActive: false,
    tourTime: 0,
    tourDur: 24.0,
    root: null,
    buildItems: [],         // { obj, baseY, order, category, origMats }
    taggedMeshes: [],       // { mesh, category, origMat, wetAltMat }
    waterMesh: null,
    waterUniforms: null,
    floodOnlyGroup: null,   // Hiedra densa, musgo húmedo en columnas, rayos de sol y niebla baja
    peakOnlyGroup: null,    // Cúpula dorada intacta, braseros encendidos y barcos reales
    godRays: [],
    mistPuffs: [],
    lodGroup: null,
    tourCurve: null,
    tourLookCurve: null,
    barEl: null,
    statusEl: null
  };

  /* ==================== HELPER: MALLA CON CATEGORÍA KEANU + BUILD-UP ==================== */
  function registerTagged(obj, category, buildOrder, wetAltMat, onlyHumidBase) {
    state.buildItems.push({
      obj: obj,
      baseY: obj.position.y,
      baseScaleY: obj.scale.y || 1,
      order: buildOrder
    });
    obj.traverse(function (ch) {
      if (ch.isMesh && ch.material) {
        ch.castShadow = !ch.material.transparent;
        ch.receiveShadow = true;
        var isHumid = !onlyHumidBase || (ch.position.y <= 4.2);
        var isMetallicAccent = (ch.material.metalness && ch.material.metalness > 0.5);
        state.taggedMeshes.push({
          mesh: ch,
          category: isMetallicAccent ? "techo_oro" : category,
          origMat: ch.material,
          wetAltMat: (wetAltMat && isHumid && !isMetallicAccent) ? wetAltMat : null
        });
      }
    });
  }

  /* ==================== CONSTRUCCIÓN DE LA ATLÁNTIDA (4 MÉTODOS UNIDOS) ==================== */
  function buildAtlantisPilot(root) {
    state.root = root;
    state.buildItems = [];
    state.taggedMeshes = [];
    state.godRays = [];
    state.mistPuffs = [];

    var MAT = API.getMAT();
    var addWalkZone = function (x0, x1, z0, z1, y) {
      API.getWalkZones().push({ x0: x0, x1: x1, z0: z0, z1: z1, y: y });
    };

    // Texturas PBR realistas (mármol limpio vs piedra húmeda con musgo en base)
    var marbleTex = makePBRStoneTexture("#e7e2d6", "rgba(170,160,142,0.18)", 0.0, 101);
    var mossyTex = makePBRStoneTexture("#c8c5b6", "rgba(110,108,96,0.22)", 1.0, 202);

    var matMarble = new THREE.MeshStandardMaterial({
      color: 0xe6e1d5, map: marbleTex.map, bumpMap: marbleTex.bumpMap, bumpScale: 0.08,
      roughness: 0.36, metalness: 0.04, envMapIntensity: 0.55
    });
    var matMarbleWet = new THREE.MeshStandardMaterial({
      color: 0xc2c6b4, map: mossyTex.map, bumpMap: mossyTex.bumpMap, bumpScale: 0.14,
      roughness: 0.44, metalness: 0.05, envMapIntensity: 0.65
    });
    var matStoneDark = new THREE.MeshStandardMaterial({
      color: 0x3b4046, map: mossyTex.map, bumpMap: mossyTex.bumpMap, bumpScale: 0.12,
      roughness: 0.65, metalness: 0.08
    });
    var matOrichalcum = new THREE.MeshStandardMaterial({
      color: 0xdf9e42, roughness: 0.24, metalness: 0.88, envMapIntensity: 0.75
    });
    var matGold = new THREE.MeshStandardMaterial({
      color: 0xe8bd52, roughness: 0.22, metalness: 0.90, envMapIntensity: 0.78
    });
    var matBronzeStatue = new THREE.MeshStandardMaterial({
      color: 0x4c6858, roughness: 0.32, metalness: 0.80, envMapIntensity: 0.72
    });

    // 5 tonos variados de verde natural (regla Extraordinary3D: nunca un solo verde!)
    var greenMats = [
      new THREE.MeshStandardMaterial({ color: 0x224f24, roughness: 0.86 }), // Musgo profundo húmedo
      new THREE.MeshStandardMaterial({ color: 0x2f682c, roughness: 0.80 }), // Hiedra oscura
      new THREE.MeshStandardMaterial({ color: 0x427c32, roughness: 0.78 }), // Helecho / arbusto
      new THREE.MeshStandardMaterial({ color: 0x558d3b, roughness: 0.76 }), // Brote soleado
      new THREE.MeshStandardMaterial({ color: 0x1d4026, roughness: 0.84 })  // Ciprés mediterráneo
    ];

    // -------------------------------------------------------------------------
    // 1. FONDO MARINO + ANILLOS CONCÉNTRICOS DE LA ATLÁNTIDA (Estilóbato + 2 Anillos)
    // -------------------------------------------------------------------------
    var seabed = new THREE.Mesh(
      new THREE.CircleGeometry(190, 64),
      new THREE.MeshStandardMaterial({ color: 0x1e3836, roughness: 0.95 })
    );
    seabed.rotation.x = -Math.PI / 2;
    seabed.position.y = -1.2;
    seabed.receiveShadow = true;
    root.add(seabed);

    // Estilóbato circular central de 3 gradas (radio 22 -> 19.6 m, altura superior 2.55 m)
    var stylobateGrp = new THREE.Group();
    [
      { r: 22.6, h: 1.15, y: 0.55, wet: true },
      { r: 21.1, h: 0.85, y: 1.50, wet: true },
      { r: 19.7, h: 0.70, y: 2.22, wet: false }
    ].forEach(function (g) {
      var m = new THREE.Mesh(
        new THREE.CylinderGeometry(g.r - 0.15, g.r, g.h, 64),
        g.wet ? matMarbleWet : matMarble
      );
      m.position.y = g.y;
      stylobateGrp.add(m);
    });
    // Pavimento concéntrico de mármol blanco y obsidiana
    var floorInner = new THREE.Mesh(new THREE.CylinderGeometry(17.2, 17.2, 0.12, 48), matMarble);
    floorInner.position.y = 2.58;
    stylobateGrp.add(floorInner);
    var floorRing = new THREE.Mesh(new THREE.RingGeometry(8.5, 11.2, 48), matStoneDark);
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 2.66;
    stylobateGrp.add(floorRing);
    root.add(stylobateGrp);
    registerTagged(stylobateGrp, "estructura", 0.05, matMarbleWet);
    addWalkZone(-19, 19, -19, 19, 2.65);

    // Anillos concéntricos exteriores (Anillo de Plata r=40, Anillo de Bronce r=64)
    function buildRingIsland(rIn, rOut, yTop, matTop, order) {
      var g = new THREE.Group();
      var shape = new THREE.Shape();
      shape.absarc(0, 0, rOut, 0, Math.PI * 2, false);
      var hole = new THREE.Path();
      hole.absarc(0, 0, rIn, 0, Math.PI * 2, true);
      shape.holes.push(hole);
      var ext = new THREE.ExtrudeGeometry(shape, { depth: yTop + 1.1, bevelEnabled: false, curveSegments: 56 });
      ext.rotateX(-Math.PI / 2);
      var mesh = new THREE.Mesh(ext, matTop);
      mesh.position.y = -1.1;
      g.add(mesh);
      root.add(g);
      registerTagged(g, "estructura", order, matMarbleWet);
      return g;
    }
    buildRingIsland(34.5, 45.5, 1.85, matMarble, 0.12);
    buildRingIsland(57.5, 70.5, 1.65, matMarble, 0.18);

    // 4 Puentes monumentales (N, S, E, O) cruzando los canales anulares
    var bridgesGrp = new THREE.Group();
    [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].forEach(function (ang) {
      [28.5, 51.5].forEach(function (rad) {
        var bg = new THREE.Group();
        bg.rotation.y = ang;
        var deck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.75, 14.5), matMarble);
        deck.position.set(0, 2.35, rad);
        bg.add(deck);
        [-3.3, 3.3].forEach(function (px) {
          var rail = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.95, 14.5), matOrichalcum);
          rail.position.set(px, 3.1, rad);
          bg.add(rail);
        });
        bridgesGrp.add(bg);
      });
    });
    root.add(bridgesGrp);
    registerTagged(bridgesGrp, "estructura", 0.24, matMarbleWet);
    addWalkZone(-4, 4, -72, 72, 2.65);
    addWalkZone(-72, 72, -4, 4, 2.65);

    // -------------------------------------------------------------------------
    // 2. SIMON ZHANG: 1 MÓDULO MAESTRO (COLUMNA + ARCO) REPETIDO 24x EN CÍRCULO (r = 18 m)
    //    Columnata circular 100% cerrada sin huecos + 24 arcos + cornisa de Oricalco
    // -------------------------------------------------------------------------
    var NUM_COLS = 24;
    var COL_R = 18.0;
    var ARC_SPAN = (2 * Math.PI * COL_R) / NUM_COLS; // 4.712 m exactos!

    var colonnadeGrp = new THREE.Group();
    colonnadeGrp.name = "Columnata_Circular_Array24";

    // Geometrías compartidas (1 sola columna + 1 solo arco reutilizados 24 veces!)
    var plinthGeo = new THREE.BoxGeometry(1.62, 0.48, 1.62);
    var torusBaseGeo = new THREE.CylinderGeometry(0.62, 0.76, 0.42, 18);
    var shaftGeo = new THREE.CylinderGeometry(0.50, 0.58, 7.6, 20);
    var echinusGeo = new THREE.CylinderGeometry(0.76, 0.52, 0.52, 18);
    var abacusGeo = new THREE.BoxGeometry(1.66, 0.34, 1.66);
    var archBeamGeo = new THREE.BoxGeometry(ARC_SPAN + 0.28, 1.05, 1.65);

    // Arco de medio punto curvado (ExtrudeGeometry) entre cada par de columnas
    var archOuterR = ARC_SPAN * 0.52;
    var archInnerR = ARC_SPAN * 0.36;
    var archShape = new THREE.Shape();
    archShape.moveTo(-archOuterR, 0);
    archShape.lineTo(-archOuterR, archOuterR * 0.92);
    archShape.lineTo(archOuterR, archOuterR * 0.92);
    archShape.lineTo(archOuterR, 0);
    archShape.absarc(0, 0, archInnerR, 0, Math.PI, false);
    archShape.closePath();
    var archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 1.28, bevelEnabled: false, curveSegments: 16 });
    archGeo.translate(0, 0, -0.64);

    for (var i = 0; i < NUM_COLS; i++) {
      var a = (i / NUM_COLS) * Math.PI * 2;
      var aNext = ((i + 1) / NUM_COLS) * Math.PI * 2;
      var aMid = 0.5 * (a + aNext);

      var unit = new THREE.Group();
      var cx = Math.sin(a) * COL_R;
      var cz = Math.cos(a) * COL_R;

      var mPlinth = new THREE.Mesh(plinthGeo, matMarbleWet);
      mPlinth.position.set(cx, 2.82, cz);
      mPlinth.rotation.y = a;
      unit.add(mPlinth);

      var mBase = new THREE.Mesh(torusBaseGeo, matMarbleWet);
      mBase.position.set(cx, 3.24, cz);
      unit.add(mBase);

      var mShaft = new THREE.Mesh(shaftGeo, matMarble);
      mShaft.position.set(cx, 7.22, cz);
      unit.add(mShaft);

      var mEch = new THREE.Mesh(echinusGeo, matOrichalcum);
      mEch.position.set(cx, 11.24, cz);
      unit.add(mEch);

      var mAbac = new THREE.Mesh(abacusGeo, matMarble);
      mAbac.position.set(cx, 11.66, cz);
      mAbac.rotation.y = a;
      unit.add(mAbac);

      // Arco y entablamento cerrando exactamente hasta la columna siguiente (0 huecos!)
      var mx = Math.sin(aMid) * (COL_R * Math.cos(Math.PI / NUM_COLS));
      var mz = Math.cos(aMid) * (COL_R * Math.cos(Math.PI / NUM_COLS));

      var mArch = new THREE.Mesh(archGeo, matMarble);
      mArch.position.set(mx, 11.78, mz);
      mArch.rotation.y = aMid;
      unit.add(mArch);

      var mEnt = new THREE.Mesh(archBeamGeo, matMarble);
      mEnt.position.set(mx, 14.32, mz);
      mEnt.rotation.y = aMid;
      unit.add(mEnt);

      colonnadeGrp.add(unit);
      registerTagged(unit, "estructura", 0.30 + (i / NUM_COLS) * 0.25, matMarbleWet, true);
    }
    root.add(colonnadeGrp);

    // Cornisa superior de Oricalco dorado cerrando la corona del templo
    var corniceGrp = new THREE.Group();
    var upperCornice = new THREE.Mesh(
      new THREE.TorusGeometry(COL_R, 0.42, 12, 72),
      matOrichalcum
    );
    upperCornice.rotation.x = Math.PI / 2;
    upperCornice.position.y = 14.95;
    corniceGrp.add(upperCornice);
    root.add(corniceGrp);
    registerTagged(corniceGrp, "techo_oro", 0.58, null);

    // Anillo exterior de 32 arcos y pabellones en el Anillo de Plata (r = 40)
    var outerCityGrp = new THREE.Group();
    for (var oi = 0; oi < 24; oi++) {
      var oa = (oi / 24) * Math.PI * 2;
      // Dejar pasos limpios en los 4 ejes cardinales y en la ruta de entrada de la cámara (7.5°)
      if (Math.abs(Math.sin(oa)) < 0.20 || Math.abs(Math.cos(oa)) < 0.20) continue;
      var ox = Math.sin(oa) * 40.2, oz = Math.cos(oa) * 40.2;
      var villa = new THREE.Group();
      villa.position.set(ox, 1.85, oz);
      villa.rotation.y = oa;
      var body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.4, 5.0), matMarble);
      body.position.y = 2.2;
      villa.add(body);
      var roof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 2.2, 4), matOrichalcum);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 5.4;
      villa.add(roof);
      outerCityGrp.add(villa);
    }
    root.add(outerCityGrp);
    registerTagged(outerCityGrp, "estructura", 0.62, matMarbleWet);

    // -------------------------------------------------------------------------
    // 3. ESTATUA CENTRAL MONUMENTAL DE POSEIDÓN EN EL CENTRO DEL TEMPLO (0, 0)
    // -------------------------------------------------------------------------
    var statueGrp = new THREE.Group();
    var ped1 = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.8, 1.6, 32), matMarbleWet);
    ped1.position.y = 3.35;
    statueGrp.add(ped1);
    var ped2 = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 1.4, 32), matMarble);
    ped2.position.y = 4.75;
    statueGrp.add(ped2);
    var pedRing = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.14, 10, 32), matOrichalcum);
    pedRing.rotation.x = Math.PI / 2;
    pedRing.position.y = 5.45;
    statueGrp.add(pedRing);

    // Escultura de Poseidón (túnica, torso, hombros, cabeza, corona y tridente alzado)
    var robe = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.55, 4.4, 20), matBronzeStatue);
    robe.position.y = 7.6;
    statueGrp.add(robe);
    var chest = new THREE.Mesh(new THREE.SphereGeometry(1.18, 18, 14), matBronzeStatue);
    chest.scale.set(1.25, 0.85, 0.78);
    chest.position.y = 10.1;
    statueGrp.add(chest);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12), matBronzeStatue);
    head.position.y = 11.45;
    statueGrp.add(head);
    var crown = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.08, 8, 18), matGold);
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 11.88;
    statueGrp.add(crown);

    // Brazos esculpidos + Tridente monumental de Oricalco
    var armR = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 2.2, 10), matBronzeStatue);
    armR.position.set(1.2, 10.4, 0.2);
    armR.rotation.z = -0.85;
    statueGrp.add(armR);
    var staff = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 8.6, 10), matGold);
    staff.position.set(1.85, 9.6, 0.3);
    statueGrp.add(staff);
    var triBar = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.18, 0.18), matGold);
    triBar.position.set(1.85, 13.75, 0.3);
    statueGrp.add(triBar);
    [-0.65, 0, 0.65].forEach(function (tx) {
      var prong = new THREE.Mesh(new THREE.ConeGeometry(0.085, 1.45, 8), matGold);
      prong.position.set(1.85 + tx, 14.55, 0.3);
      statueGrp.add(prong);
    });
    root.add(statueGrp);
    registerTagged(statueGrp, "acentos", 0.68, null);

    // -------------------------------------------------------------------------
    // 4. ELEMENTOS EXCLUSIVOS DE ÉPOCA: APOGEO INTACTO VS RECIÉN INUNDADA (SIMON ZHANG)
    // -------------------------------------------------------------------------
    // 4A. Solo en APOGEO INTACTO: Cúpula calada de oro + braseros encendidos
    var peakGrp = new THREE.Group();
    var domeRibs = new THREE.Mesh(
      new THREE.SphereGeometry(COL_R - 0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
      new THREE.MeshStandardMaterial({ color: 0xe8bd52, roughness: 0.24, metalness: 0.88, wireframe: true })
    );
    domeRibs.position.y = 14.8;
    peakGrp.add(domeRibs);
    var oculusRing = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.35, 10, 32), matGold);
    oculusRing.rotation.x = Math.PI / 2;
    oculusRing.position.y = 29.8;
    peakGrp.add(oculusRing);
    for (var bf = 0; bf < 8; bf++) {
      var ba = (bf / 8) * Math.PI * 2 + Math.PI / 8;
      API.addBrazier(peakGrp, Math.sin(ba) * 13.8, 2.62, Math.cos(ba) * 13.8, 1.0);
    }
    root.add(peakGrp);
    state.peakOnlyGroup = peakGrp;
    registerTagged(peakGrp, "techo_oro", 0.72, null);

    // 4B. Solo en RECIÉN INUNDADA (Simon Zhang + Extraordinary3D):
    //     Musgo húmedo SOLO cerca del agua + Hiedra trepadora pegada a columnas +
    //     Rayos de sol entrando entre columnas + Niebla baja
    var floodGrp = new THREE.Group();
    var rng = seededRng(202604);

    // Musgo húmedo en la base de las 24 columnas (donde toca el agua) + hiedra pegada a la piedra
    for (var ci = 0; ci < NUM_COLS; ci++) {
      var ca = (ci / NUM_COLS) * Math.PI * 2;
      var kx = Math.sin(ca) * COL_R;
      var kz = Math.cos(ca) * COL_R;

      // Musgo húmedo pegado al estilóbato (y = 2.88, justo sobre el agua inundada!)
      var mossPatch = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 1), greenMats[0]);
      mossPatch.scale.set(1.15, 0.32, 1.15);
      mossPatch.position.set(kx, 2.92, kz);
      floodGrp.add(mossPatch);

      // Hiedra trepadora densa pegada al fuste y colgando de los arcos (sin flotar!)
      if (ci % 2 === 0 || rng() > 0.35) {
        var vineCount = 6 + Math.floor(rng() * 4);
        for (var vi = 0; vi < vineCount; vi++) {
          var vAng = ca + (vi - 2) * 0.032;
          var vy = 3.25 + vi * 1.35;
          var vRad = COL_R - 0.52 + (vi % 2 === 0 ? -0.06 : 0.08);
          var leaf = new THREE.Mesh(
            new THREE.IcosahedronGeometry(0.42 + rng() * 0.24, 1),
            greenMats[1 + (vi % 3)]
          );
          leaf.scale.set(0.85, 1.35, 0.75);
          leaf.position.set(Math.sin(vAng) * vRad, vy, Math.cos(vAng) * vRad);
          floodGrp.add(leaf);
        }
        // Cortina de hiedra colgando desde el arco superior
        for (var hi = 0; hi < 3; hi++) {
          var hang = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55 - hi * 0.1, 1), greenMats[1 + (hi % 2)]);
          hang.scale.set(0.65, 1.6, 0.65);
          var ha = ca + (Math.PI / NUM_COLS);
          hang.position.set(Math.sin(ha) * (COL_R - 0.15), 13.6 - hi * 1.15, Math.cos(ha) * (COL_R - 0.15));
          floodGrp.add(hang);
        }
      }
    }

    // Rayos de sol volumétricos (God-Rays) entrando en diagonal entre las columnas (Simon Zhang!)
    var rayMat = new THREE.MeshBasicMaterial({
      color: 0xffe4b0,
      transparent: true,
      opacity: 0.095,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    for (var ri = 0; ri < 7; ri++) {
      var ra = 0.65 + ri * 0.28;
      var ray = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 2.6, 22, 12, 1, true), rayMat);
      ray.position.set(Math.sin(ra) * 9.5, 9.2, Math.cos(ra) * 9.5);
      ray.rotation.z = 0.42;
      ray.rotation.x = 0.26;
      floodGrp.add(ray);
      state.godRays.push({ mesh: ray, phase: ri * 1.1 });
    }

    // Niebla baja suave sobre el agua (Extraordinary3D: nunca tapa la ciudad ni la estatua!)
    var mistMat = new THREE.MeshBasicMaterial({
      color: 0xdaf2ec,
      transparent: true,
      opacity: 0.13,
      depthWrite: false
    });
    for (var mi = 0; mi < 12; mi++) {
      var ma = (mi / 12) * Math.PI * 2;
      var mr = 14 + (mi % 3) * 11;
      var puff = new THREE.Mesh(new THREE.IcosahedronGeometry(4.2, 1), mistMat);
      puff.scale.set(2.2, 0.24, 1.8);
      puff.position.set(Math.sin(ma) * mr, 3.35, Math.cos(ma) * mr);
      floodGrp.add(puff);
      state.mistPuffs.push({ mesh: puff, baseAng: ma, rad: mr, phase: mi * 0.9 });
    }

    root.add(floodGrp);
    state.floodOnlyGroup = floodGrp;
    registerTagged(floodGrp, "vegetacion", 0.84, null);

    // -------------------------------------------------------------------------
    // 5. VEGETACIÓN EN 3 CAPAS PEGADA AL SUELO (EXTRAORDINARY3D + LOD POR DISTANCIA)
    //    Capa 1: Musgo/helechos suelo | Capa 2: Arbustos | Capa 3: Cipreses/árboles
    // -------------------------------------------------------------------------
    var vegGrp = new THREE.Group();
    function sampleRingGroundY(r) {
      if (r < 20.5) return 2.60;
      if (r >= 35.0 && r <= 45.0) return 1.85;
      if (r >= 58.0 && r <= 70.0) return 1.65;
      return -1.0;
    }

    var trunkMat = new THREE.MeshStandardMaterial({ color: 0x4c3a28, roughness: 0.92 });
    [
      { rMin: 36.2, rMax: 44.2, count: 44 },
      { rMin: 59.0, rMax: 68.8, count: 52 }
    ].forEach(function (ring) {
      for (var t = 0; t < ring.count; t++) {
        var ta = (t / ring.count) * Math.PI * 2 + (rng() - 0.5) * 0.08;
        // Mantener despejados los puentes cardinales y el corredor sur de la cámara
        if (Math.abs(Math.sin(ta)) < 0.14 || Math.abs(Math.cos(ta)) < 0.14) continue;
        var tr = ring.rMin + rng() * (ring.rMax - ring.rMin);
        var gy = sampleRingGroundY(tr);
        if (gy < 0) continue; // Nada nace del agua profunda ni flotando!
        var tx = Math.sin(ta) * tr;
        var tz = Math.cos(ta) * tr;

        // LOD por distancia: detalle completo cerca (<55 m), silueta limpia lejos
        var lod = new THREE.LOD();
        lod.position.set(tx, gy, tz);

        var hi = new THREE.Group();
        // Capa 1 (suelo): helecho / musgo pegado exactamente a y = 0 local (gy mundial)
        var fern = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), greenMats[0]);
        fern.scale.set(1.3, 0.35, 1.3);
        fern.position.y = 0.15;
        hi.add(fern);
        // Capa 2 (media): arbusto variado pegado al suelo
        var bush = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), greenMats[2 + (t % 2)]);
        bush.scale.set(1.1, 0.78, 1.0);
        bush.position.set(0.55, 0.65, -0.35);
        hi.add(bush);
        // Capa 3 (alta): ciprés / árbol de copa orgánica con 5 tonos variados de verde
        var treeH = 5.2 + rng() * 4.4;
        var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, treeH * 0.38, 7), trunkMat);
        trunk.position.y = treeH * 0.19;
        hi.add(trunk);
        var crownMat = greenMats[1 + (t % 4)];
        var crown = new THREE.Mesh(new THREE.ConeGeometry(1.35 + rng() * 0.55, treeH * 0.82, 10), crownMat);
        crown.position.y = treeH * 0.58;
        hi.add(crown);

        var lo = new THREE.Mesh(new THREE.ConeGeometry(1.4, treeH * 0.85, 6), crownMat);
        lo.position.y = treeH * 0.45;

        lod.addLevel(hi, 0);
        lod.addLevel(lo, 62);
        vegGrp.add(lod);
      }
    });
    root.add(vegGrp);
    registerTagged(vegGrp, "vegetacion", 0.78, null);

    // -------------------------------------------------------------------------
    // 6. AGUA PLANA REFLECTANTE GLSL (Apogeo: y=0.05 | Inundada: y=2.85)
    // -------------------------------------------------------------------------
    state.waterUniforms = {
      uTime: { value: 0 },
      uFloodMix: { value: state.floodMix },
      uSunDir: { value: new THREE.Vector3(0.55, 0.42, 0.65).normalize() },
      uSkyColor: { value: new THREE.Color(0x9bc8e4) },
      uSunColor: { value: new THREE.Color(0xffe6b8) },
      uClayMix: { value: 0.0 },
      uBlockMix: { value: 0.0 }
    };
    var waterMat = createAtlantisWaterShader(state.waterUniforms);
    var waterMesh = new THREE.Mesh(new THREE.CircleGeometry(185, 96), waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.y = state.era === "flooded" ? 2.85 : 0.05;
    root.add(waterMesh);
    state.waterMesh = waterMesh;

    // -------------------------------------------------------------------------
    // 7. TIARNAN: CARGA OPCIONAL DE ASSETS GLB CON LOD DESDE BLENDER (SIN CAMBIAR MOTOR)
    // -------------------------------------------------------------------------
    if (THREE.GLTFLoader && window.location && window.location.protocol !== "file:") {
      try {
        var loader = new THREE.GLTFLoader();
        var lod = new THREE.LOD();
        lod.name = "Atlantida_Blender_LOD";
        var prep = function (sc) {
          sc.traverse(function (o) {
            if (o.isMesh) {
              o.castShadow = true;
              o.receiveShadow = true;
              if (o.material && typeof o.material.envMapIntensity === "number") o.material.envMapIntensity = 0.55;
            }
          });
          return sc;
        };
        loader.load("assets/blender/atlantida/atlantida_templo_lod0.glb?v=1", function (g0) {
          lod.addLevel(prep(g0.scene), 0);
          root.add(lod);
          colonnadeGrp.visible = false;
          statueGrp.visible = false;
          state.lodGroup = lod;
          updateStatusBadge("🏗️ GLB LOD0/LOD1 de Blender activo");
        }, undefined, function () {});
        loader.load("assets/blender/atlantida/atlantida_templo_lod1.glb?v=1", function (g1) {
          lod.addLevel(prep(g1.scene), 44);
        }, undefined, function () {});
      } catch (_) {}
    }

    // -------------------------------------------------------------------------
    // 8. KEANU: RUTA DE CÁMARA CONTINUA SIN CORTES (DESCRITA EN TEXTO)
    //    "Entrar bajo sobre el canal sur → cruzar limpio entre dos columnas
    //     sin tocar paredes → rodear la estatua central → subir y revelar la ciudad"
    // -------------------------------------------------------------------------
    var gapAngle = Math.PI / NUM_COLS; // 7.5°: centro exacto del arco entre columna 0 y columna 1!
    state.tourCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.sin(gapAngle) * 52, 4.8, Math.cos(gapAngle) * 52),  // 1. Entrada baja sobre el canal
      new THREE.Vector3(Math.sin(gapAngle) * 28, 4.6, Math.cos(gapAngle) * 28),  // 2. Aproximación al arco
      new THREE.Vector3(Math.sin(gapAngle) * 18, 5.2, Math.cos(gapAngle) * 18),  // 3. Cruce limpio entre columnas
      new THREE.Vector3(Math.sin(gapAngle) * 10.5, 5.8, Math.cos(gapAngle) * 10.5),
      new THREE.Vector3(-10.5, 7.2, 6.5),                                        // 4. Rodeo alrededor de Poseidón
      new THREE.Vector3(-11.5, 9.5, -7.5),
      new THREE.Vector3(9.5, 13.5, -11.0),
      new THREE.Vector3(24.0, 21.5, 16.0),                                       // 5. Ascenso en espiral
      new THREE.Vector3(0.0, 34.0, 56.0)                                         // 6. Revelación completa de la ciudad
    ]);
    state.tourLookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 7.2, 0),
      new THREE.Vector3(0, 8.0, 0),
      new THREE.Vector3(0, 8.6, 0),
      new THREE.Vector3(0, 8.8, 0),
      new THREE.Vector3(0, 8.4, 0),
      new THREE.Vector3(0, 7.5, 0),
      new THREE.Vector3(0, 5.8, 0)
    ]);

    // Barcas doradas en los canales (en modo Apogeo) + ciudadanos
    for (var bi = 0; bi < 4; bi++) {
      API.addBoat(peakGrp, 0, 0.05, 0, 8.5, MAT.gold, null, { orbitR: 29, speed: 0.22, phase: bi * (Math.PI / 2) });
    }
    API.addCitizen(root, 0, 2.65, 14, 0x00bcd4, 6, 2, 0.45, 0);

    applyVisualMode("real");
    applyEraInstant(state.era);
  }

  /* ==================== MODOS VISUALES (BLOQUES KEANU / GRIS / REAL) ==================== */
  function applyVisualMode(mode) {
    state.visualMode = mode;
    for (var i = 0; i < state.taggedMeshes.length; i++) {
      var rec = state.taggedMeshes[i];
      if (mode === "blocks") {
        rec.mesh.material = keanuMats[rec.category] || keanuMats.estructura;
      } else if (mode === "clay") {
        rec.mesh.material = rec.category === "agua" ? clayWaterMat : clayMat;
      } else {
        if (state.era === "flooded" && rec.wetAltMat) {
          rec.mesh.material = rec.wetAltMat;
        } else {
          rec.mesh.material = rec.origMat;
        }
      }
    }
    if (state.waterUniforms) {
      state.waterUniforms.uBlockMix.value = mode === "blocks" ? 1.0 : 0.0;
      state.waterUniforms.uClayMix.value = mode === "clay" ? 1.0 : 0.0;
    }
    syncButtonsUI();
  }

  function applyEraInstant(era) {
    state.era = era;
    state.targetFlood = era === "flooded" ? 1.0 : 0.0;
    state.floodMix = state.targetFlood;
    if (state.waterMesh) state.waterMesh.position.y = era === "flooded" ? 2.85 : 0.05;
    if (state.waterUniforms) state.waterUniforms.uFloodMix.value = state.floodMix;
    if (state.floodOnlyGroup) state.floodOnlyGroup.visible = (era === "flooded");
    if (state.peakOnlyGroup) state.peakOnlyGroup.visible = (era === "peak");
    if (state.visualMode === "real") applyVisualMode("real");
    // Ajustar niebla baja en modo inundada (sin tapar la ciudad!)
    var sc = API.getCityScene();
    if (sc && sc.fog) {
      sc.fog.density = era === "flooded" ? 0.0034 : 0.0017;
    }
    syncButtonsUI();
  }

  function setEra(era) {
    state.era = era;
    state.targetFlood = era === "flooded" ? 1.0 : 0.0;
    if (state.floodOnlyGroup) state.floodOnlyGroup.visible = (era === "flooded");
    if (state.peakOnlyGroup) state.peakOnlyGroup.visible = (era === "peak");
    if (state.visualMode === "real") applyVisualMode("real");
    var sc = API.getCityScene();
    if (sc && sc.fog) sc.fog.density = era === "flooded" ? 0.0034 : 0.0017;
    updateStatusBadge(era === "flooded" ? "🌊 Época: Recién inundada (Simon Zhang)" : "🏛️ Época: Apogeo intacto");
    syncButtonsUI();
  }

  /* ==================== INTRO AUTOMÁTICA: BLOQUES → GRIS → FOTORREALISTA ==================== */
  function startFourMethodIntro() {
    state.introPlaying = true;
    state.introTime = 0;
    state.tourActive = true;
    state.tourTime = 0;
    API.setCityPlayMode("tour");
    applyVisualMode("blocks");
    updateStatusBadge("🧱 Fase 1/3 · Bloques de color y build-up (Keanu)");
    syncButtonsUI();
  }

  function toggleContinuousTour() {
    state.tourActive = !state.tourActive;
    if (state.tourActive) {
      state.tourTime = 0;
      API.setCityPlayMode("tour");
      updateStatusBadge("🎥 Vuelo continuo sin cortes: canal → columnas → estatua → ciudad");
    } else {
      state.introPlaying = false;
      API.setCityPlayMode("walk");
      // Asegurar que todos los bloques queden en su posición final respetando la época activa
      for (var i = 0; i < state.buildItems.length; i++) {
        var b = state.buildItems[i];
        b.obj.position.y = b.baseY;
        b.obj.scale.y = b.baseScaleY;
        if (b.obj === state.peakOnlyGroup) b.obj.visible = (state.era === "peak");
        else if (b.obj === state.floodOnlyGroup) b.obj.visible = (state.era === "flooded");
        else b.obj.visible = true;
      }
      applyVisualMode("real");
      updateStatusBadge("🥾 Modo libre activo · Explora el templo a pie");
    }
    syncButtonsUI();
  }

  /* ==================== HUD COMPACTO DE 1 SOLA LÍNEA PARA EL PILOTO ==================== */
  function ensureUI() {
    if (state.barEl) return;
    var st = document.createElement("style");
    st.textContent = [
      "#atl-pilot-bar{position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:26;display:none;align-items:center;gap:6px;flex-wrap:wrap;justify-content:center;padding:6px 10px;border-radius:12px;background:rgba(12,16,24,0.86);border:1px solid rgba(94,234,212,0.38);backdrop-filter:blur(10px);box-shadow:0 8px 26px rgba(0,0,0,0.5);font-family:Inter,system-ui,sans-serif;}",
      "#atl-pilot-bar.show{display:flex;}",
      ".atl-btn{border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.06);color:#e8eaed;font-size:11.5px;font-weight:700;padding:5px 9px;border-radius:8px;cursor:pointer;transition:all .15s;white-space:nowrap;}",
      ".atl-btn:hover{border-color:#5eead4;color:#fff;}",
      ".atl-btn.active{background:linear-gradient(135deg,#0ea5e9,#14b8a6);color:#04181e;border-color:transparent;}",
      ".atl-btn.gold{background:linear-gradient(135deg,#f4c454,#e59a24);color:#141820;border-color:transparent;}",
      "#atl-pilot-status{font-size:11px;color:#9ee8dc;font-weight:600;padding:0 4px;}"
    ].join("\n");
    document.head.appendChild(st);

    var bar = document.createElement("div");
    bar.id = "atl-pilot-bar";
    bar.innerHTML = [
      '<button type="button" class="atl-btn gold" id="atl-btn-intro">🎬 Intro 4 Métodos</button>',
      '<button type="button" class="atl-btn" id="atl-btn-peak">🏛️ Apogeo</button>',
      '<button type="button" class="atl-btn" id="atl-btn-flood">🌊 Inundada</button>',
      '<button type="button" class="atl-btn" id="atl-btn-tour">🎥 Vuelo Continuo</button>',
      '<button type="button" class="atl-btn" id="atl-btn-blocks">🧱 Bloques</button>',
      '<button type="button" class="atl-btn" id="atl-btn-clay">🪨 Gris</button>',
      '<button type="button" class="atl-btn" id="atl-btn-real">✨ Real</button>',
      '<span id="atl-pilot-status">Piloto Atlántida · 4 Métodos</span>'
    ].join("");
    document.body.appendChild(bar);
    state.barEl = bar;
    state.statusEl = bar.querySelector("#atl-pilot-status");

    bar.querySelector("#atl-btn-intro").addEventListener("click", startFourMethodIntro);
    bar.querySelector("#atl-btn-peak").addEventListener("click", function () { setEra("peak"); });
    bar.querySelector("#atl-btn-flood").addEventListener("click", function () { setEra("flooded"); });
    bar.querySelector("#atl-btn-tour").addEventListener("click", toggleContinuousTour);
    bar.querySelector("#atl-btn-blocks").addEventListener("click", function () { state.introPlaying = false; applyVisualMode("blocks"); updateStatusBadge("🧱 Vista Bloques Keanu (proporciones)"); });
    bar.querySelector("#atl-btn-clay").addEventListener("click", function () { state.introPlaying = false; applyVisualMode("clay"); updateStatusBadge("🪨 Vista Gris Arcilla (luz y volumen)"); });
    bar.querySelector("#atl-btn-real").addEventListener("click", function () { state.introPlaying = false; applyVisualMode("real"); updateStatusBadge("✨ Acabado Fotorrealista Vivo"); });
  }

  function updateStatusBadge(txt) {
    if (state.statusEl) state.statusEl.textContent = txt;
  }

  function syncButtonsUI() {
    if (!state.barEl) return;
    var q = function (id, on) {
      var el = state.barEl.querySelector(id);
      if (el) el.classList.toggle("active", !!on);
    };
    q("#atl-btn-peak", state.era === "peak");
    q("#atl-btn-flood", state.era === "flooded");
    q("#atl-btn-tour", state.tourActive);
    q("#atl-btn-blocks", state.visualMode === "blocks");
    q("#atl-btn-clay", state.visualMode === "clay");
    q("#atl-btn-real", state.visualMode === "real");
  }

  /* ==================== BUCLE EN TIEMPO REAL (HOOK onTick) ==================== */
  var _tmpPos = new THREE.Vector3();
  var _tmpLook = new THREE.Vector3();

  API.on("onCityEnter", function (civ) {
    ensureUI();
    state.active = !!(civ && civ.id === "atlantis");
    if (state.barEl) state.barEl.classList.toggle("show", state.active);
    if (state.active) {
      // Al entrar en La Atlántida, arranca automáticamente la intro Bloques → Gris → Color con vuelo continuo!
      startFourMethodIntro();
    } else {
      state.introPlaying = false;
      state.tourActive = false;
    }
  });

  API.on("onCityExit", function () {
    state.active = false;
    state.introPlaying = false;
    state.tourActive = false;
    if (state.barEl) state.barEl.classList.remove("show");
  });

  API.on("onTick", function (dt, elapsed, mode) {
    if (!state.active || mode !== "city") return;

    // 1. Transición suave de nivel de agua y paleta (Apogeo ↔ Recién Inundada)
    if (Math.abs(state.floodMix - state.targetFlood) > 0.002) {
      state.floodMix += (state.targetFlood - state.floodMix) * Math.min(1, dt * 2.4);
      if (state.waterMesh) state.waterMesh.position.y = 0.05 + state.floodMix * 2.80;
    }

    // 2. Actualizar shader del agua reflectante
    if (state.waterUniforms) {
      state.waterUniforms.uTime.value = elapsed;
      state.waterUniforms.uFloodMix.value = state.floodMix;
      var sun = API.getCitySunLight();
      if (sun) {
        state.waterUniforms.uSunDir.value.copy(sun.position).normalize();
        state.waterUniforms.uSunColor.value.copy(sun.color);
      }
      var hemi = API.getCityHemiLight();
      if (hemi) state.waterUniforms.uSkyColor.value.copy(hemi.color);
    }

    // 3. Animar rayos de sol entre columnas y niebla baja sobre el agua
    for (var ri = 0; ri < state.godRays.length; ri++) {
      var gr = state.godRays[ri];
      gr.mesh.material.opacity = 0.075 + Math.sin(elapsed * 0.9 + gr.phase) * 0.025;
    }
    for (var mi = 0; mi < state.mistPuffs.length; mi++) {
      var mp = state.mistPuffs[mi];
      var a = mp.baseAng + elapsed * 0.03;
      mp.mesh.position.x = Math.sin(a) * mp.rad;
      mp.mesh.position.z = Math.cos(a) * mp.rad;
      mp.mesh.position.y = 3.25 + Math.sin(elapsed * 0.6 + mp.phase) * 0.25;
    }

    // 4. Secuencia Intro 4 Métodos: Bloques Build-up (0..3.8s) -> Gris Arcilla (3.8..6.2s) -> Fotorrealista (6.2..9.2s)
    if (state.introPlaying) {
      state.introTime += dt;
      var t = state.introTime;
      if (t < 3.8) {
        if (state.visualMode !== "blocks") applyVisualMode("blocks");
        var prog = t / 3.6;
        for (var bi = 0; bi < state.buildItems.length; bi++) {
          var it = state.buildItems[bi];
          if (it.obj === state.peakOnlyGroup && state.era !== "peak") { it.obj.visible = false; continue; }
          if (it.obj === state.floodOnlyGroup && state.era !== "flooded") { it.obj.visible = false; continue; }
          var local = Math.max(0, Math.min(1, (prog - it.order * 0.72) / 0.28));
          var ease = 1 - Math.pow(1 - local, 3);
          it.obj.visible = local > 0.001;
          it.obj.position.y = it.baseY + (1 - ease) * 14.0;
          it.obj.scale.y = Math.max(0.01, it.baseScaleY * ease);
        }
      } else if (t < 6.2) {
        for (var bi2 = 0; bi2 < state.buildItems.length; bi2++) {
          var it2 = state.buildItems[bi2];
          it2.obj.position.y = it2.baseY;
          it2.obj.scale.y = it2.baseScaleY;
          if (it2.obj === state.peakOnlyGroup) it2.obj.visible = (state.era === "peak");
          else if (it2.obj === state.floodOnlyGroup) it2.obj.visible = (state.era === "flooded");
          else it2.obj.visible = true;
        }
        if (state.visualMode !== "clay") {
          applyVisualMode("clay");
          updateStatusBadge("🪨 Fase 2/3 · Maqueta Gris Arcilla (Extraordinary3D)");
        }
      } else {
        if (state.visualMode !== "real") {
          applyVisualMode("real");
          updateStatusBadge("✨ Fase 3/3 · Acabado Fotorrealista Vivo (4 Métodos)");
        }
        if (t >= state.introDur) {
          state.introPlaying = false;
        }
      }
    }

    // 5. Cámara de Vuelo Continuo sin cortes (sobrescribe el círculo genérico en modo tour)
    if (state.tourActive && API.getCityPlayMode() === "tour" && state.tourCurve && state.tourLookCurve) {
      state.tourTime = (state.tourTime + dt / state.tourDur) % 1.0;
      state.tourCurve.getPointAt(state.tourTime, _tmpPos);
      state.tourLookCurve.getPointAt(state.tourTime, _tmpLook);
      API.cityCamera.position.copy(_tmpPos);
      API.cityCamera.lookAt(_tmpLook);
    } else if (state.tourActive && API.getCityPlayMode() !== "tour") {
      // El usuario cambió manualmente a Caminar o Vuelo libre
      state.tourActive = false;
      syncButtonsUI();
    }
  });

  /* ==================== REGISTRAR PILOTO Y FRAMEWORK REUTILIZABLE ==================== */
  API.CITY_BUILDERS.atlantis = buildAtlantisPilot;

  window.CivPilotFramework = {
    version: "1.0",
    KEANU_COLORS: KEANU_COLORS,
    makePBRStoneTexture: makePBRStoneTexture,
    createAtlantisWaterShader: createAtlantisWaterShader,
    startAtlantisIntro: startFourMethodIntro,
    setAtlantisEra: setEra,
    setAtlantisVisualMode: applyVisualMode,
    toggleAtlantisTour: toggleContinuousTour
  };
})();
