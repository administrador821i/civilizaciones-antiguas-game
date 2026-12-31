/* ===== PLANET_MAPS_EXO: Mapas Circulares de Superficie para Exoplanetas Habitables y Mundos Extremos de Sagitario A* ===== */
(function () {
  "use strict";

  var CMB = window.CircularMapBlueprints = window.CircularMapBlueprints || {
    civs: {},
    planets: {},
    earthGlobe: null
  };
  CMB.planets = CMB.planets || {};

  function hashStr(str) {
    var s = String(str || "exo");
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function reg(bp) {
    CMB.planets[bp.id] = bp;
    return bp;
  }

  function regAlias(aliasId, bp) {
    var copy = {};
    for (var k in bp) {
      if (Object.prototype.hasOwnProperty.call(bp, k)) {
        copy[k] = bp[k];
      }
    }
    copy.id = aliasId;
    CMB.planets[aliasId] = copy;
  }

  /* -------------------------------------------------------------------------
   * 1. EXOPLANETAS HABITABLES PRINCIPALES (CON CIVILIZACIONES 3D DEDICADAS)
   * ------------------------------------------------------------------------- */

  // 1.1 Próxima Centauri b — Terminador Crepuscular y Ciudadela de Obsidiana
  (function () {
    var features = [
      // Hemisferio diurno (+Z hacia la enana roja) y hemisferio nocturno helado (-Z)
      { shape: "rect", x: 0, z: 38, w: 160, d: 84, color: "#4a1d2c", alpha: 0.35, label: "Zona Diurna (Sol Rojo)" },
      { shape: "rect", x: 0, z: -42, w: 160, d: 76, color: "#0c1e3a", alpha: 0.55, label: "Glaciar Nocturno" },
      // Anillo del terminador crepuscular habitable
      { shape: "ring", x: 0, z: 0, r: 58, stroke: "#ff2a4b", lineWidth: 2, alpha: 0.45, label: "Terminador Crepuscular" },
      // Océano basáltico oscuro en el borde diurno
      { shape: "circle", x: 26, z: 32, r: 22, color: "#123862", alpha: 0.72, label: "Mar Basáltico" },
      { shape: "circle", x: -30, z: 28, r: 16, color: "#123862", alpha: 0.65 },
      // Ciudadela Creciente central (0,0) orientada a +Z
      { shape: "circle", x: 0, z: 0, r: 11.5, color: "#1f1526", stroke: "#ff2a4b", lineWidth: 1.8, label: "Ciudadela del Crepúsculo" },
      { shape: "circle", x: 0, z: 2.5, r: 2.6, color: "#ff2a4b", alpha: 0.9, label: "Núcleo de Plasma" },
      // 2 santuarios crepusculares laterales
      { shape: "circle", x: -17.4, z: 4.5, r: 4.2, color: "#2b1b36", stroke: "#c9184a", lineWidth: 1.2, label: "Santuario Oeste" },
      { shape: "circle", x: 17.4, z: 4.5, r: 4.2, color: "#2b1b36", stroke: "#c9184a", lineWidth: 1.2, label: "Santuario Este" }
    ];
    // 9 pilares de la ciudadela
    for (var p = 0; p < 9; p++) {
      var ang = -Math.PI * 0.6 + (p / 8) * Math.PI * 1.2;
      features.push({
        shape: "circle",
        x: Math.round(Math.sin(ang) * 9.2 * 10) / 10,
        z: Math.round(Math.cos(ang) * 9.2 * 10) / 10,
        r: 1.1,
        color: "#ff2a4b",
        alpha: 0.85
      });
    }
    // Flora bioluminiscente infrarroja
    for (var f = 0; f < 14; f++) {
      var fa = (f / 14) * Math.PI * 2 + 0.25;
      var fr = 14.5 + (f % 3) * 4.2;
      features.push({
        shape: "circle",
        x: Math.round(Math.cos(fa) * fr * 10) / 10,
        z: Math.round(Math.sin(fa) * fr * 10) / 10,
        r: 1.6,
        color: f % 2 === 0 ? "#c9184a" : "#7b2cbf",
        alpha: 0.7
      });
    }
    reg({
      id: "proxima-centauri-b",
      name: "Próxima Centauri b",
      biome: "eyeball_twilight",
      radiusM: 80,
      bgColor: "#0e0814",
      terrainColor: "#2a1b2d",
      waterColor: "#123862",
      accentColor: "#ff2a4b",
      features: features,
      zones: [
        { name: "Anillo del Crepúsculo", x: 0, z: 0, r: 34 },
        { name: "Faz Diurna (Enana Roja)", x: 0, z: 45, r: 28 },
        { name: "Faz Nocturna Helada", x: 0, z: -48, r: 28 }
      ]
    });
  })();

  // 1.2 TRAPPIST-1 e — Templo Astronómico de los Siete Mundos
  (function () {
    var features = [
      // Cuencas mareales y archipiélago rocoso
      { shape: "river", points: [[-65, -24], [-25, -14], [0, 0], [28, 12], [65, 22]], w: 10, color: "#1e4e8c", alpha: 0.65, label: "Canal de Mareas" },
      { shape: "circle", x: -38, z: 32, r: 18, color: "#1e4e8c", alpha: 0.7 },
      { shape: "circle", x: 42, z: -30, r: 16, color: "#1e4e8c", alpha: 0.68 },
      // Anfiteatro escalonado y estanque central
      { shape: "circle", x: 0, z: 0, r: 13.5, color: "#4a5568", stroke: "#f6ad55", lineWidth: 1.6, label: "Anfiteatro Astronómico" },
      { shape: "circle", x: 0, z: 0, r: 6.8, color: "#1e4e8c", stroke: "#60a5fa", lineWidth: 1.2, label: "Estanque Mareal" },
      { shape: "circle", x: 0, z: 0, r: 2.4, color: "#f6ad55", stroke: "#ff6b35", lineWidth: 1.4, label: "Astrolabio Dorado" }
    ];
    // 6 pilares orbitales de los mundos hermanos
    var sibColors = ["#ff595e", "#ffca3a", "#8ac926", "#1982c4", "#6a4c93", "#a8dadc"];
    for (var w = 0; w < 6; w++) {
      var wa = -Math.PI * 0.65 + (w / 5) * Math.PI * 1.3;
      var wr = 18.5 + (w % 2) * 3.0;
      features.push({
        shape: "circle",
        x: Math.round(Math.sin(wa) * wr * 10) / 10,
        z: Math.round(Math.cos(wa) * wr * 10) / 10,
        r: 1.8,
        color: sibColors[w],
        stroke: "#f6ad55",
        lineWidth: 1,
        label: w === 0 ? "Pilares Orbitales (b-h)" : undefined
      });
    }
    // 3 arcos monumentales de piedra mareal
    var archAngles = [0, Math.PI * 0.66, -Math.PI * 0.66];
    for (var a = 0; a < archAngles.length; a++) {
      var aa = archAngles[a];
      features.push({
        shape: "circle",
        x: Math.round(Math.sin(aa) * 15.5 * 10) / 10,
        z: Math.round(Math.cos(aa) * 15.5 * 10) / 10,
        r: 4.2,
        color: "#1e4e8c",
        stroke: "#cbd5e1",
        lineWidth: 1.4
      });
    }
    reg({
      id: "trappist-1-e",
      name: "TRAPPIST-1 e",
      biome: "tidal_archipelago",
      radiusM: 80,
      bgColor: "#0b1526",
      terrainColor: "#3d4a5c",
      waterColor: "#1e4e8c",
      accentColor: "#f6ad55",
      features: features,
      zones: [
        { name: "Templo de los Siete Mundos", x: 0, z: 0, r: 24 },
        { name: "Estuario Mareal", x: -34, z: 26, r: 22 }
      ]
    });
  })();

  // 1.3 K2-18 b — Océano Hicéano Global y Arcología Flotante
  (function () {
    var features = [
      // Corrientes oceánicas profundas y anillos bioluminiscentes
      { shape: "ring", x: 0, z: 0, r: 55, stroke: "#0ea5e9", lineWidth: 1.5, alpha: 0.35, label: "Corriente Hicéana Exterior" },
      { shape: "ring", x: 0, z: 0, r: 25.5, stroke: "#2dd4bf", lineWidth: 1.4, alpha: 0.55, label: "Anillo de Boyas Luminosas" },
      // Cubierta coralina central y cúpula de cristal
      { shape: "circle", x: 0, z: 0, r: 8.5, color: "#0f766e", stroke: "#5eead4", lineWidth: 2, label: "Arcología Coralina" },
      { shape: "circle", x: 0, z: 0, r: 4.2, color: "#a5f3fc", alpha: 0.45, label: "Cúpula Central" }
    ];
    // 6 muelles radiales y cápsulas satélite
    for (var i = 0; i < 6; i++) {
      var ang = (i / 6) * Math.PI * 2;
      var dx = Math.cos(ang);
      var dz = Math.sin(ang);
      features.push({
        shape: "river",
        points: [[Math.round(dx * 8 * 10) / 10, Math.round(dz * 8 * 10) / 10], [Math.round(dx * 18.5 * 10) / 10, Math.round(dz * 18.5 * 10) / 10]],
        w: 2.2,
        color: "#2dd4bf",
        alpha: 0.85
      });
      features.push({
        shape: "circle",
        x: Math.round(dx * 18.5 * 10) / 10,
        z: Math.round(dz * 18.5 * 10) / 10,
        r: 3.4,
        color: "#0f766e",
        stroke: "#a5f3fc",
        lineWidth: 1.4,
        label: i === 0 ? "Cápsula Satélite" : undefined
      });
    }
    // 5 torres coralinas emergentes y 12 boyas
    for (var t = 0; t < 5; t++) {
      var ta = (t / 5) * Math.PI * 2 + 0.52;
      var tr = 12.0 + (t % 2) * 3.5;
      features.push({
        shape: "circle",
        x: Math.round(Math.cos(ta) * tr * 10) / 10,
        z: Math.round(Math.sin(ta) * tr * 10) / 10,
        r: 1.8,
        color: "#5eead4",
        alpha: 0.8
      });
    }
    for (var b = 0; b < 12; b++) {
      var ba = (b / 12) * Math.PI * 2;
      var br = 24.5 + (b % 2) * 2.5;
      features.push({
        shape: "circle",
        x: Math.round(Math.cos(ba) * br * 10) / 10,
        z: Math.round(Math.sin(ba) * br * 10) / 10,
        r: 1.0,
        color: "#00f5d4",
        alpha: 0.9
      });
    }
    reg({
      id: "k2-18-b",
      name: "K2-18 b",
      biome: "hycean_ocean",
      radiusM: 80,
      bgColor: "#04263b",
      terrainColor: "#075985",
      waterColor: "#0369a1",
      accentColor: "#2dd4bf",
      features: features,
      zones: [
        { name: "Arcología Flotante", x: 0, z: 0, r: 26 },
        { name: "Océano Hicéano Global", x: 0, z: 0, r: 74 }
      ]
    });
  })();

  // 1.4 Kepler-442 b — Ciudad Aterrazada del Atardecer Dorado y Metrópoli
  (function () {
    var features = [
      // Terrazas concéntricas de ámbar y oro
      { shape: "circle", x: 0, z: 0, r: 16.5, color: "#b45309", stroke: "#fbbf24", lineWidth: 1.6, label: "Terrazas Ámbar" },
      { shape: "circle", x: 0, z: 0, r: 10.1, color: "#d97706", stroke: "#fbbf24", lineWidth: 1.2 },
      { shape: "circle", x: 0, z: 0, r: 2.6, color: "#ff6b00", stroke: "#fde68a", lineWidth: 1.4, label: "Gran Monolito Naranja" },
      // Sombra/proyección de nave nodriza
      { shape: "ring", x: 0, z: -6, r: 13.6, stroke: "#38bdf8", lineWidth: 1.5, alpha: 0.55, label: "Nave Nodriza (Órbita Baja)" }
    ];
    // 6 velas solares
    for (var s = 0; s < 6; s++) {
      var sa = (s / 6) * Math.PI * 2;
      features.push({
        shape: "circle",
        x: Math.round(Math.cos(sa) * 12.5 * 10) / 10,
        z: Math.round(Math.sin(sa) * 12.5 * 10) / 10,
        r: 1.4,
        color: "#fde68a",
        alpha: 0.85
      });
    }
    // 6 rascacielos cromo-cian al norte
    var towers = [[-22, -26], [-12, -32], [12, -32], [22, -26], [-28, -14], [28, -14]];
    for (var tw = 0; tw < towers.length; tw++) {
      features.push({
        shape: "circle",
        x: towers[tw][0],
        z: towers[tw][1],
        r: 2.8,
        color: "#334155",
        stroke: "#00e5ff",
        lineWidth: 1.5,
        label: tw === 1 ? "Distrito Rascacielos" : undefined
      });
    }
    // Bloques urbanos
    var blocks = [[-20, 12], [20, 12], [-24, 24], [24, 24], [-14, 28], [14, 28]];
    for (var bk = 0; bk < blocks.length; bk++) {
      features.push({
        shape: "rect",
        x: blocks[bk][0],
        z: blocks[bk][1],
        w: 6.5,
        d: 5.2,
        color: "#334155",
        stroke: "#fb923c",
        lineWidth: 1
      });
    }
    // 3 plataformas de lanzamiento cian
    var pads = [[-16, 19], [16, 19], [0, 29]];
    for (var pd = 0; pd < pads.length; pd++) {
      features.push({
        shape: "circle",
        x: pads[pd][0],
        z: pads[pd][1],
        r: 3.6,
        color: "#1e293b",
        stroke: "#38bdf8",
        lineWidth: 1.8,
        label: pd === 2 ? "Puerto Espacial" : undefined
      });
    }
    reg({
      id: "kepler-442-b",
      name: "Kepler-442 b",
      biome: "sunset_terrace",
      radiusM: 80,
      bgColor: "#241205",
      terrainColor: "#78350f",
      waterColor: "#0e7490",
      accentColor: "#fbbf24",
      features: features,
      zones: [
        { name: "Ciudadela del Atardecer", x: 0, z: 0, r: 20 },
        { name: "Metrópoli Cromo-Cian", x: 0, z: -26, r: 24 },
        { name: "Puerto Espacial Sur", x: 0, z: 24, r: 20 }
      ]
    });
  })();

  // 1.5 Kepler-47 c — Gigante de Nubes de Agua y Observatorio Binario
  (function () {
    var features = [
      // Bandas ciclónicas de vapor de agua y tormentas eléctricas violetas
      { shape: "ring", x: 0, z: 0, r: 58, stroke: "#93c5fd", lineWidth: 5, alpha: 0.25, label: "Banda Ciclónica H₂O" },
      { shape: "ring", x: 0, z: 0, r: 42, stroke: "#c084fc", lineWidth: 2, alpha: 0.45, label: "Cinturón de Relámpagos" },
      { shape: "circle", x: -42, z: 26, r: 14, color: "#1d4ed8", stroke: "#c084fc", lineWidth: 1.2, alpha: 0.55, label: "Anticiclón de Vapor" },
      { shape: "circle", x: 46, z: -22, r: 12, color: "#1d4ed8", stroke: "#818cf8", lineWidth: 1.2, alpha: 0.5 },
      // Plataforma flotante del observatorio
      { shape: "circle", x: 0, z: 0, r: 13.5, color: "#cbd5e1", stroke: "#60a5fa", lineWidth: 1.8, label: "Plataforma Observatorio" },
      { shape: "circle", x: 0, z: 0, r: 4.8, color: "#e0e7ff", stroke: "#4f46e5", lineWidth: 1.4, label: "Cúpula Exoluna" },
      // Dos torres espejo (Sol G dorado y Sol M carmesí)
      { shape: "circle", x: -8.5, z: 0, r: 2.3, color: "#fbbf24", stroke: "#ffffff", lineWidth: 1, label: "Torre Espejo G" },
      { shape: "circle", x: 8.5, z: 0, r: 2.3, color: "#f43f5e", stroke: "#ffffff", lineWidth: 1, label: "Torre Espejo M" }
    ];
    // 4 espirales pararrayos violetas
    var coils = [[-6.5, -8.5], [6.5, -8.5], [-6.5, 8.5], [6.5, 8.5]];
    for (var c = 0; c < coils.length; c++) {
      features.push({
        shape: "circle",
        x: coils[c][0],
        z: coils[c][1],
        r: 1.6,
        color: "#c084fc",
        stroke: "#9333ea",
        lineWidth: 1.2,
        label: c === 0 ? "Pararrayos Violeta" : undefined
      });
    }
    reg({
      id: "kepler-47-c",
      name: "Kepler-47 c",
      biome: "water_cloud_giant",
      radiusM: 80,
      bgColor: "#0c1b3a",
      terrainColor: "#1d4ed8",
      waterColor: "#0891b2",
      accentColor: "#c084fc",
      features: features,
      zones: [
        { name: "Observatorio Binario", x: 0, z: 0, r: 18 },
        { name: "Troposfera Ciclónica H₂O", x: 0, z: 0, r: 70 }
      ]
    });
  })();

  /* -------------------------------------------------------------------------
   * 2. MUNDOS EXTREMOS DE SAGITARIO A* (IGNIS, ARENIS, OCEANUS, GLACIES)
   * ------------------------------------------------------------------------- */

  // 2.1 Sgr A* Ignis — Ríos de Lava y Forja de Obsidiana
  (function () {
    var features = [
      // Ríos de lava exteriores y fisuras volcánicas
      { shape: "river", points: [[-70, -40], [-36, -24], [-18, 0], [-38, 30], [-68, 52]], w: 5.5, color: "#ff5500", alpha: 0.78, label: "Río de Magma Oeste" },
      { shape: "river", points: [[72, -48], [40, -18], [22, 12], [44, 42], [70, 60]], w: 5.0, color: "#ff6a00", alpha: 0.75, label: "Río de Magma Este" },
      // 4 canales radiales de lava desde la caldera
      { shape: "rect", x: 17, z: 0, w: 16, d: 3.2, color: "#ff4500", alpha: 0.92 },
      { shape: "rect", x: -17, z: 0, w: 16, d: 3.2, color: "#ff4500", alpha: 0.92 },
      { shape: "rect", x: 0, z: 17, w: 3.2, d: 16, color: "#ff4500", alpha: 0.92 },
      { shape: "rect", x: 0, z: -17, w: 3.2, d: 16, color: "#ff4500", alpha: 0.92 },
      // Caldera central de lava y anillo de obsidiana
      { shape: "circle", x: 0, z: 0, r: 9.8, color: "#ff4500", stroke: "#26202b", lineWidth: 2.4, label: "Caldera de Magma" },
      { shape: "circle", x: 0, z: 0, r: 4.5, color: "#d4882a", stroke: "#ffbe33", lineWidth: 1.5, label: "Crisol de Obsidiana" },
      // Muralla octogonal exterior
      { shape: "ring", x: 0, z: 0, r: 24, stroke: "#ffbe33", lineWidth: 1.4, alpha: 0.65, label: "Muralla Volcánica" }
    ];
    // 4 torres extractoras geotérmicas en las diagonales
    var towers = [[16, 16], [-16, 16], [16, -16], [-16, -16]];
    for (var t = 0; t < towers.length; t++) {
      features.push({
        shape: "circle",
        x: towers[t][0],
        z: towers[t][1],
        r: 2.6,
        color: "#d4882a",
        stroke: "#ff4800",
        lineWidth: 1.5,
        label: t === 0 ? "Extractor Geotérmico" : undefined
      });
    }
    var bp = reg({
      id: "sgr-a-ignis",
      name: "Sgr A* Ignis",
      biome: "volcanic_magma",
      radiusM: 80,
      bgColor: "#140907",
      terrainColor: "#26202b",
      waterColor: "#ff4500",
      accentColor: "#ffbe33",
      features: features,
      zones: [
        { name: "Forja de Obsidiana", x: 0, z: 0, r: 26 },
        { name: "Ríos de Lava Incandescente", x: 38, z: 16, r: 28 }
      ]
    });
    regAlias("sgr-ignis", bp);
  })();

  // 2.2 Sgr A* Arenis — Dunas Doradas y Templos de las Velas de Arena
  (function () {
    var features = [
      // Crestas de dunas ocres barridas por el viento estelar
      { shape: "river", points: [[-72, -36], [-32, -28], [10, -34], [54, -24], [74, -18]], w: 6, color: "#d9a05b", alpha: 0.55, label: "Cordillera de Dunas" },
      { shape: "river", points: [[-74, 24], [-34, 34], [8, 28], [46, 38], [72, 30]], w: 6, color: "#c68642", alpha: 0.55 },
      { shape: "river", points: [[-64, -56], [-18, -48], [32, -54], [66, -44]], w: 4.5, color: "#e0a960", alpha: 0.45 },
      // Santuario central semi-enterrado
      { shape: "circle", x: 0, z: 0, r: 10.5, color: "#9e6324", stroke: "#ffc857", lineWidth: 1.8, label: "Santuario de Arena" },
      { shape: "circle", x: 0, z: 0, r: 3.0, color: "#ffc857", stroke: "#1ae5be", lineWidth: 1.4, label: "Altar Solar" }
    ];
    // 4 arcos de arenisca
    for (var a = 0; a < 4; a++) {
      var aa = (a / 4) * Math.PI * 2 + Math.PI * 0.25;
      features.push({
        shape: "circle",
        x: Math.round(Math.cos(aa) * 11.5 * 10) / 10,
        z: Math.round(Math.sin(aa) * 11.5 * 10) / 10,
        r: 2.2,
        color: "#e0a960",
        stroke: "#ffc857",
        lineWidth: 1
      });
    }
    // 6 velas solares textiles/metálicas
    for (var s = 0; s < 6; s++) {
      var sa = (s / 6) * Math.PI * 2;
      features.push({
        shape: "circle",
        x: Math.round(Math.cos(sa) * 17.5 * 10) / 10,
        z: Math.round(Math.sin(sa) * 17.5 * 10) / 10,
        r: 2.6,
        color: "#ffe8b5",
        stroke: "#ffc857",
        lineWidth: 1.2,
        label: s === 0 ? "Vela de Arena" : undefined
      });
    }
    // 8 obeliscos perimetrales
    for (var o = 0; o < 8; o++) {
      var oa = (o / 8) * Math.PI * 2 + 0.2;
      var or = o % 2 === 0 ? 22.5 : 14.5;
      features.push({
        shape: "circle",
        x: Math.round(Math.cos(oa) * or * 10) / 10,
        z: Math.round(Math.sin(oa) * or * 10) / 10,
        r: 1.2,
        color: "#1ae5be",
        alpha: 0.85
      });
    }
    var bp = reg({
      id: "sgr-a-arenis",
      name: "Sgr A* Arenis",
      biome: "desert_dunes",
      radiusM: 80,
      bgColor: "#2b1708",
      terrainColor: "#8f5522",
      waterColor: "#d9a05b",
      accentColor: "#ffc857",
      features: features,
      zones: [
        { name: "Templo de las Velas", x: 0, z: 0, r: 24 },
        { name: "Mar de Dunas Ocres", x: 0, z: 34, r: 30 }
      ]
    });
    regAlias("sgr-arenis", bp);
  })();

  // 2.3 Sgr A* Oceanus — Cúpulas Abisales Bioluminiscentes
  (function () {
    var features = [
      // Fosa oceánica profunda y dorsal submarina
      { shape: "ring", x: 0, z: 0, r: 52, stroke: "#00bbf9", lineWidth: 2, alpha: 0.3, label: "Dorsal Submarina" },
      // Domo central principal
      { shape: "circle", x: 0, z: 0, r: 7.0, color: "#122b3d", stroke: "#00f5d4", lineWidth: 2.2, label: "Domo Abisal Central" }
    ];
    // 4 domos satélite y tubos luminosos hacia el centro
    var sats = [[15, 8, 4.2], [-15, 8, 4.2], [11, -14, 3.8], [-11, -14, 3.8]];
    for (var s = 0; s < sats.length; s++) {
      var sx = sats[s][0], sz = sats[s][1], sr = sats[s][2];
      features.push({
        shape: "river",
        points: [[0, 0], [sx, sz]],
        w: 1.6,
        color: "#00f5d4",
        alpha: 0.75
      });
      features.push({
        shape: "circle",
        x: sx,
        z: sz,
        r: sr,
        color: "#1b4965",
        stroke: "#00f5d4",
        lineWidth: 1.6,
        label: s === 0 ? "Cúpula Satélite" : undefined
      });
    }
    // 5 agujas hidrotermales
    var vents = [[22, -4], [-22, -4], [0, 21], [20, 18], [-20, 18]];
    for (var v = 0; v < vents.length; v++) {
      features.push({
        shape: "circle",
        x: vents[v][0],
        z: vents[v][1],
        r: 2.0,
        color: "#00f5d4",
        stroke: "#132a3a",
        lineWidth: 1.2,
        label: v === 2 ? "Chimenea Hidrotermal" : undefined
      });
    }
    // 3 faros abisales elevados
    for (var f = 0; f < 3; f++) {
      var fang = (f / 3) * Math.PI * 2 + 0.5;
      features.push({
        shape: "circle",
        x: Math.round(Math.cos(fang) * 24 * 10) / 10,
        z: Math.round(Math.sin(fang) * 24 * 10) / 10,
        r: 1.6,
        color: "#00bbf9",
        alpha: 0.9
      });
    }
    var bp = reg({
      id: "sgr-a-oceanus",
      name: "Sgr A* Oceanus",
      biome: "abyssal_ocean",
      radiusM: 80,
      bgColor: "#04121f",
      terrainColor: "#0c2236",
      waterColor: "#0b525b",
      accentColor: "#00f5d4",
      features: features,
      zones: [
        { name: "Complejo de Cúpulas Abisales", x: 0, z: 0, r: 26 },
        { name: "Océano Subterráneo Turquesa", x: 0, z: 0, r: 72 }
      ]
    });
    regAlias("sgr-oceanus", bp);
  })();

  // 2.4 Sgr A* Glacies — Grietas Glaciares y Catedral de Auroras
  (function () {
    var features = [
      // Grietas glaciares profundas en la corteza de hielo
      { shape: "river", points: [[-70, -18], [-38, -8], [-16, -12], [-28, -42], [-52, -64]], w: 3.5, color: "#0284c7", alpha: 0.8, label: "Grieta Glacial Norte" },
      { shape: "river", points: [[68, -28], [42, -10], [26, 18], [52, 46], [70, 58]], w: 3.8, color: "#0369a1", alpha: 0.8, label: "Falla de Hielo Este" },
      { shape: "river", points: [[-56, 48], [-22, 34], [12, 42], [44, 64]], w: 3.0, color: "#38bdf8", alpha: 0.7 },
      // Coronas de aurora flotante
      { shape: "ring", x: 0, z: 0, r: 14.0, stroke: "#00ff9d", lineWidth: 1.8, alpha: 0.75, label: "Aurora Verde" },
      { shape: "ring", x: 0, z: 0, r: 16.5, stroke: "#9d4edd", lineWidth: 1.5, alpha: 0.7, label: "Aurora Violeta" },
      // Basamento octogonal de la catedral glacial
      { shape: "circle", x: 0, z: 0, r: 10.5, color: "#90e0ef", stroke: "#daf4ff", lineWidth: 2, label: "Catedral Glacial" },
      { shape: "circle", x: 0, z: 0, r: 5.2, color: "#caf0f8", stroke: "#00ff9d", lineWidth: 1.5 }
    ];
    // 8 arbotantes de cristal
    for (var b = 0; b < 8; b++) {
      var ba = (b / 8) * Math.PI * 2;
      features.push({
        shape: "circle",
        x: Math.round(Math.cos(ba) * 11.5 * 10) / 10,
        z: Math.round(Math.sin(ba) * 11.5 * 10) / 10,
        r: 1.1,
        color: "#daf4ff",
        alpha: 0.9
      });
    }
    // 6 prismas proyectores de aurora
    for (var p = 0; p < 6; p++) {
      var pa = (p / 6) * Math.PI * 2 + Math.PI / 6;
      features.push({
        shape: "circle",
        x: Math.round(Math.cos(pa) * 17.5 * 10) / 10,
        z: Math.round(Math.sin(pa) * 17.5 * 10) / 10,
        r: 1.9,
        color: p % 2 === 0 ? "#00ff9d" : "#9d4edd",
        stroke: "#ffffff",
        lineWidth: 1,
        label: p === 0 ? "Prisma de Aurora" : undefined
      });
    }
    var bp = reg({
      id: "sgr-a-glacies",
      name: "Sgr A* Glacies",
      biome: "glacial_crevasse",
      radiusM: 80,
      bgColor: "#06182c",
      terrainColor: "#5aa9c7",
      waterColor: "#0284c7",
      accentColor: "#00ff9d",
      features: features,
      zones: [
        { name: "Catedral de Auroras", x: 0, z: 0, r: 22 },
        { name: "Grietas Glaciares", x: 40, z: 16, r: 28 }
      ]
    });
    regAlias("sgr-glacies", bp);
  })();

  /* -------------------------------------------------------------------------
   * 3. GENERADOR PROCEDURAL DETERMINISTA PARA EL RESTO DE EXOPLANETAS HABITABLES
   * ------------------------------------------------------------------------- */

  function rgbArrToHex(arr, fallback) {
    if (!arr || arr.length < 3) return fallback;
    var r = Math.max(0, Math.min(255, Math.round(arr[0])));
    var g = Math.max(0, Math.min(255, Math.round(arr[1])));
    var b = Math.max(0, Math.min(255, Math.round(arr[2])));
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  function buildExoBlueprintFromData(p) {
    var rng = makeRng(hashStr(p.id || p.name));
    var pClass = p.planetClass || (p.tidallyLocked ? "eyeball" : "terrestrial");
    var pal = p.customPalette || {};

    var accent = "#38bdf8";
    var bg = "#0b1322";
    var terrain = rgbArrToHex(pal.land, "#4b6b52");
    var water = rgbArrToHex(pal.ocean, "#1b4d89");
    var biome = pClass;

    if (pClass === "eyeball") {
      accent = p.starType === "M" ? "#fb7185" : "#fbbf24";
      bg = "#120914";
      terrain = rgbArrToHex(pal.land, "#543a44");
      water = rgbArrToHex(pal.ocean, "#164e78");
    } else if (pClass === "hycean") {
      accent = "#2dd4bf";
      bg = "#042238";
      terrain = "#0e7490";
      water = rgbArrToHex(pal.ocean, "#0369a1");
    } else if (pClass === "super_earth") {
      accent = "#34d399";
      bg = "#0a1f1c";
      terrain = rgbArrToHex(pal.land, "#3f7a58");
      water = rgbArrToHex(pal.ocean, "#1d5b8c");
    } else if (pClass === "ice_world" || pClass === "sgr_ocean_ice") {
      accent = "#7dd3fc";
      bg = "#071a2f";
      terrain = "#7fb3d5";
      water = "#0284c7";
    } else if (pClass === "water_cloud_giant" || pClass === "gas_giant" || pClass === "ice_giant") {
      accent = "#a78bfa";
      bg = "#0e1b38";
      terrain = "#1e40af";
      water = "#0891b2";
    } else {
      accent = p.starType === "K" ? "#fbbf24" : "#38bdf8";
    }

    var features = [];
    var zones = [];

    if (pClass === "eyeball") {
      // Terminador crepuscular + mar subestelar + casquete nocturno
      features.push({ shape: "rect", x: 0, z: 38, w: 160, d: 82, color: water, alpha: 0.48, label: "Océano Subestelar" });
      features.push({ shape: "rect", x: 0, z: -42, w: 160, d: 76, color: "#cbd5e1", alpha: 0.35, label: "Glaciar Nocturno" });
      features.push({ shape: "ring", x: 0, z: 0, r: 54, stroke: accent, lineWidth: 1.8, alpha: 0.5, label: "Anillo del Terminador" });
      zones.push({ name: "Terminador Habitable", x: 0, z: 0, r: 32 });
    } else if (pClass === "hycean") {
      features.push({ shape: "ring", x: 0, z: 0, r: 48, stroke: "#2dd4bf", lineWidth: 1.6, alpha: 0.4, label: "Corriente Hicéana" });
      features.push({ shape: "circle", x: 0, z: 0, r: 10.5, color: "#0f766e", stroke: "#5eead4", lineWidth: 1.6, label: "Plataforma Oceánica" });
      zones.push({ name: "Océano Hicéano Global", x: 0, z: 0, r: 72 });
    } else {
      // Continentes, ríos o archipiélagos procedurales
      var landCount = 2 + Math.floor(rng() * 3);
      for (var c = 0; c < landCount; c++) {
        var ang = rng() * Math.PI * 2;
        var dist = 18 + rng() * 32;
        features.push({
          shape: "circle",
          x: Math.round(Math.cos(ang) * dist),
          z: Math.round(Math.sin(ang) * dist),
          r: Math.round(12 + rng() * 14),
          color: water,
          alpha: 0.62,
          label: c === 0 ? "Cuenca Oceánica" : undefined
        });
      }
      var rAng = rng() * Math.PI;
      features.push({
        shape: "river",
        points: [
          [Math.round(Math.cos(rAng) * -65), Math.round(Math.sin(rAng) * -65)],
          [Math.round((rng() - 0.5) * 18), Math.round((rng() - 0.5) * 18)],
          [Math.round(Math.cos(rAng) * 65), Math.round(Math.sin(rAng) * 65)]
        ],
        w: 4.5,
        color: water,
        alpha: 0.72,
        label: "Río Principal"
      });
      zones.push({ name: "Sector de Aterrizaje", x: 0, z: 0, r: 24 });
    }

    // Asentamiento / núcleo central del mapa
    if (pClass !== "hycean") {
      features.push({
        shape: "circle",
        x: 0,
        z: 0,
        r: 9.5,
        color: "#1e293b",
        stroke: accent,
        lineWidth: 1.6,
        label: "Base Planetaria"
      });
    }

    // Balizas o satélites perimetrales
    var satCount = 4 + Math.floor(rng() * 3);
    var satR = 15 + rng() * 5;
    for (var s = 0; s < satCount; s++) {
      var sa = (s / satCount) * Math.PI * 2 + rng() * 0.25;
      features.push({
        shape: "circle",
        x: Math.round(Math.cos(sa) * satR * 10) / 10,
        z: Math.round(Math.sin(sa) * satR * 10) / 10,
        r: 2.2,
        color: accent,
        alpha: 0.8
      });
    }

    return {
      id: p.id,
      name: p.name,
      biome: biome,
      radiusM: 80,
      bgColor: bg,
      terrainColor: terrain,
      waterColor: water,
      accentColor: accent,
      features: features,
      zones: zones
    };
  }

  // Registrar automáticamente todos los demás exoplanetas habitables del catálogo UniverseData
  // sin sobreescribir los mapas dedicados ni Tierra ni Gliese 667 C c (propiedad de planet_maps_organic.js).
  var EXCLUDE_IDS = {
    "tierra": true,
    "earth": true,
    "gliese-667-c-c": true
  };

  if (window.UniverseData && Array.isArray(window.UniverseData.PLANETS)) {
    var allPlanets = window.UniverseData.PLANETS;
    for (var i = 0; i < allPlanets.length; i++) {
      var pl = allPlanets[i];
      if (!pl || !pl.id) continue;
      if (EXCLUDE_IDS[pl.id] || pl.systemId === "sol") continue;
      if (CMB.planets[pl.id]) continue;
      if (pl.habitable || pl.systemId === "sgr-a-star") {
        reg(buildExoBlueprintFromData(pl));
      }
    }
  }
})();
