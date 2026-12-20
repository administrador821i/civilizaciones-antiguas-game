/* ===== UNIVERSO_DATA: Catálogo Unificado Científico de Galaxias, Sistemas Solares y Exoplanetas ===== */
(function () {
  "use strict";

  function hashStr(s) {
    var h = 2166136261;
    s = String(s || "");
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function esiOf(r, f) {
    var er = 1 - Math.abs(r - 1) / (r + 1);
    var ef = 1 - Math.abs(f - 1) / (f + 1);
    return Math.sqrt(Math.max(0, er) * Math.max(0, ef));
  }

  function zoneOf(f) {
    return (f >= 0.36 && f <= 1.11) ? "cons" : "opt";
  }

  // Relación física aproximada Masa-Radio y Gravedad superficial (g / g_Tierra)
  function estimateGravityG(radiusRe, massMe, gasGiant) {
    if (!radiusRe || radiusRe <= 0) return 1.0;
    if (massMe != null) return massMe / (radiusRe * radiusRe);
    if (gasGiant) return 1.15;
    // Relación rocosa/subneptuno: M ≈ R^3.65 para rocosos (<1.6 R⊕), más volátil arriba
    var estM = radiusRe <= 1.6 ? Math.pow(radiusRe, 3.4) : Math.pow(radiusRe, 2.2) * 1.6;
    return estM / (radiusRe * radiusRe);
  }

  // Temperatura de equilibrio aproximada (K y °C) suponiendo albedo tipo Tierra (~0.3)
  function estimateTempC(fluxSe) {
    var teqK = 255 * Math.pow(Math.max(0.0005, fluxSe), 0.25);
    return Math.round(teqK - 273.15);
  }

  /* ==================== 1. GRUPO LOCAL DE GALAXIAS (6 GALAXIAS 3D) ==================== */
  var GALAXIES = [
    {
      id: "milkyway",
      name: "Vía Láctea",
      shortName: "Vía Láctea",
      type: "Espiral barrada (SBbc)",
      distLabel: "0 al · Tu galaxia",
      distMly: 0,
      diameterLy: 105000,
      starsText: "100.000–400.000 millones",
      color: "#ffd98a",
      armColor: "#8fb4e8",
      bulgeColor: "#ffd9a0",
      pos: [0, 0, 0],
      radius: 20,
      tilt: [0.42, 0.0, 0.18],
      kind: "spiral_barred",
      hasConfirmed: true,
      blackHole: "Sagitario A* (4,3 millones M☉)",
      skyPartner: "andromeda",
      desc: "Nuestra galaxia espiral barrada de 105.000 años luz. Alberga el Sistema Solar en el Brazo de Orión, los sistemas vecinos (Próxima, Barnard, Zeta Reticuli, Epsilon Eridani, Tau Ceti) y los mundos habitables confirmados del catálogo NASA."
    },
    {
      id: "andromeda",
      name: "Andrómeda (M31)",
      shortName: "Andrómeda",
      type: "Espiral gigante (SA(s)b)",
      distLabel: "2,54 millones al",
      distMly: 2.54,
      diameterLy: 152000,
      starsText: "~1 billón de estrellas",
      color: "#93c5fd",
      armColor: "#a8c8ff",
      bulgeColor: "#ffe9c4",
      pos: [-110, 22, -68],
      radius: 28,
      tilt: [0.95, 0.2, 0.32],
      kind: "spiral",
      hasConfirmed: false,
      blackHole: "Núcleo doble M31* (~140 millones M☉)",
      satellites: [
        { name: "Satélite M32", pos: [26, 6, 14], radius: 4.5, color: "#fde68a" },
        { name: "Satélite M110", pos: [-30, -9, -18], radius: 5.5, color: "#cbd5e1" }
      ],
      skyPartner: "triangulum",
      desc: "La mayor galaxia del Grupo Local, acercándose a la Vía Láctea a 110 km/s y escoltada por sus galaxias satélite M32 y M110. A 2,54 millones de años luz solo existen eventos de microlente sin confirmar (como PA-99-N2); aquí cartografiamos sectores de frontera exploratoria."
    },
    {
      id: "triangulum",
      name: "Galaxia del Triángulo (M33)",
      shortName: "Triángulo M33",
      type: "Espiral floculenta (SA(s)cd)",
      distLabel: "2,73 millones al",
      distMly: 2.73,
      diameterLy: 61000,
      starsText: "~40.000 millones",
      color: "#5eead4",
      armColor: "#7de8d8",
      bulgeColor: "#d8f4ee",
      pos: [-138, -24, 46],
      radius: 15,
      tilt: [0.35, -0.15, 0.22],
      kind: "spiral",
      hasConfirmed: false,
      blackHole: "Super-Nebulosa NGC 604 (1.500 al)",
      nebulaHighlight: { name: "Nebulosa NGC 604", pos: [20, 1.0, 16], color: "#ff7ac6", size: 12 },
      skyPartner: "andromeda",
      desc: "La tercera gran espiral del Grupo Local, famosa por la super-nebulosa NGC 604 (cuarenta veces mayor que Orión). En los cielos nocturnos de sus planetas brilla el disco gigante de Andrómeda."
    },
    {
      id: "lmc",
      name: "Gran Nube de Magallanes",
      shortName: "Gran Nube Mag.",
      type: "Irregular barrada (SB(s)m)",
      distLabel: "163.000 años luz",
      distMly: 0.163,
      diameterLy: 14000,
      starsText: "~10.000 millones",
      color: "#fdba74",
      armColor: "#ffc8a0",
      bulgeColor: "#ffedd5",
      pos: [46, -14, 28],
      radius: 9.5,
      tilt: [0.25, 0.3, -0.1],
      kind: "irregular",
      hasConfirmed: false,
      blackHole: "Nebulosa de la Tarántula · SN 1987A",
      nebulaHighlight: { name: "Nebulosa de la Tarántula", pos: [14, 1.2, -12], color: "#ff6699", size: 15 },
      skyPartner: "milkyway",
      desc: "La mayor galaxia satélite de la Vía Láctea, hogar de la Nebulosa de la Tarántula. Desde sus mundos la Vía Láctea cruza el cielo como un inmenso arco espiral luminoso."
    },
    {
      id: "smc",
      name: "Pequeña Nube de Magallanes",
      shortName: "Peq. Nube Mag.",
      type: "Irregular enana (dIrr)",
      distLabel: "200.000 años luz",
      distMly: 0.20,
      diameterLy: 7000,
      starsText: "~3.000 millones",
      color: "#e879f9",
      armColor: "#f0abfc",
      bulgeColor: "#fae8ff",
      pos: [66, -24, 44],
      radius: 6.5,
      tilt: [-0.2, 0.1, 0.3],
      kind: "irregular",
      hasConfirmed: false,
      blackHole: "Puente Magallánico de gas hacia LMC",
      nebulaHighlight: { name: "Corriente Puente Magallánico", pos: [12, 0.8, 12], color: "#a78bfa", size: 13 },
      skyPartner: "milkyway",
      desc: "Compañera de la Gran Nube de Magallanes, unida a ella por un puente gravitatorio de hidrógeno y estrellas jóvenes. Desde sus planetas se contemplan tanto la Vía Láctea como la Gran Nube."
    },
    {
      id: "sagittarius",
      name: "Enana de Sagitario",
      shortName: "Enana Sagitario",
      type: "Enana esferoidal (dSph)",
      distLabel: "70.000 años luz",
      distMly: 0.07,
      diameterLy: 10000,
      starsText: "~400 millones",
      color: "#cbd5e1",
      armColor: "#9db0c8",
      bulgeColor: "#e2e8f0",
      pos: [-26, 12, -22],
      radius: 5.8,
      tilt: [0.6, 0.4, 0.1],
      kind: "dwarf",
      hasConfirmed: false,
      blackHole: "Cúmulo globular M54 + Corriente de Marea",
      skyPartner: "milkyway",
      desc: "Galaxia satélite actualmente absorbida por el halo de la Vía Láctea. Al estar sobrevolando el polo galáctico, el disco espiral completo de la Vía Láctea domina el cielo de sus mundos."
    }
  ];

  /* ==================== 2. LOS MUNDOS HABITABLES (NASA / HWC) ==================== */
  // [name, star, distLy, radiusRe, massMe, fluxSe, periodDays, year, method, starType, status]
  var RAW_HZ_PLANETS = [
    ["Próxima Centauri b", "Próxima Centauri", 4.24, 1.07, 1.07, 0.65, 11.2, 2016, "Velocidad radial", "M"],
    ["TRAPPIST-1 e", "TRAPPIST-1", 39.46, 0.92, 0.69, 0.66, 6.10, 2017, "Tránsito", "M"],
    ["TRAPPIST-1 f", "TRAPPIST-1", 39.46, 1.04, 1.04, 0.38, 9.21, 2017, "Tránsito", "M"],
    ["TRAPPIST-1 g", "TRAPPIST-1", 39.46, 1.13, 1.32, 0.26, 12.35, 2017, "Tránsito", "M"],
    ["TRAPPIST-1 d", "TRAPPIST-1", 39.46, 0.78, 0.39, 1.12, 4.05, 2016, "Tránsito", "M"],
    ["Teegarden b", "Estrella de Teegarden", 12.50, 1.02, 1.05, 1.15, 4.91, 2019, "Velocidad radial", "M"],
    ["Teegarden c", "Estrella de Teegarden", 12.50, 1.04, null, 0.37, 11.41, 2019, "Velocidad radial", "M"],
    ["GJ 1061 d", "GJ 1061", 11.98, 1.16, null, 0.69, 13.03, 2019, "Velocidad radial", "M"],
    ["Ross 128 b", "Ross 128", 11.03, 1.10, null, 1.35, 9.87, 2017, "Velocidad radial", "M"],
    ["Luyten b (GJ 273 b)", "Estrella de Luyten", 12.20, 1.47, null, 1.06, 18.65, 2017, "Velocidad radial", "M"],
    ["Wolf 1061 c", "Wolf 1061", 13.82, 1.60, null, 0.60, 17.87, 2015, "Velocidad radial", "M"],
    ["Tau Ceti e", "Tau Ceti", 11.91, 1.59, null, 1.60, 162.9, 2012, "Velocidad radial", "G", "cand"],
    ["Tau Ceti f", "Tau Ceti", 11.91, 1.83, null, 0.78, 636.1, 2012, "Velocidad radial", "G", "cand"],
    ["Kapteyn b", "Estrella de Kapteyn", 12.83, 1.60, null, 0.43, 48.62, 2014, "Velocidad radial", "M", "cand"],
    ["Gliese 667 C c", "Gliese 667 C", 23.62, 1.54, null, 0.88, 28.14, 2011, "Velocidad radial", "M"],
    ["HD 40307 g", "HD 40307", 41.86, 1.80, null, 0.67, 197.8, 2012, "Velocidad radial", "K"],
    ["Gliese 163 c", "Gliese 163", 48.94, 1.83, null, 0.66, 25.63, 2012, "Velocidad radial", "M"],
    ["LHS 1140 b", "LHS 1140", 48.80, 1.73, 5.60, 0.43, 24.74, 2017, "Tránsito", "M"],
    ["TOI 700 d", "TOI 700", 101.4, 1.19, null, 0.87, 37.42, 2020, "Tránsito", "M"],
    ["TOI 700 e", "TOI 700", 101.4, 0.95, null, 1.27, 27.81, 2023, "Tránsito", "M"],
    ["TOI 715 b", "TOI 715", 137.0, 1.55, null, 0.67, 19.29, 2024, "Tránsito", "M"],
    ["K2-3 d", "K2-3", 137.0, 1.51, null, 1.00, 44.56, 2015, "Tránsito", "M"],
    ["K2-18 b", "K2-18", 124.0, 2.61, 8.63, 1.00, 32.94, 2015, "Tránsito", "M"],
    ["Kepler-186 f", "Kepler-186", 582, 1.17, null, 0.32, 129.9, 2014, "Tránsito", "M"],
    ["Kepler-452 b", "Kepler-452", 1403, 1.63, null, 1.11, 384.8, 2015, "Tránsito", "G"],
    ["Kepler-442 b", "Kepler-442", 1206, 1.34, null, 0.64, 112.3, 2015, "Tránsito", "K"],
    ["Kepler-1649 c", "Kepler-1649", 302, 1.06, null, 0.75, 75.16, 2020, "Tránsito", "M"],
    ["Kepler-62 f", "Kepler-62", 990, 1.41, null, 0.39, 267.3, 2013, "Tránsito", "K"],
    ["Kepler-62 e", "Kepler-62", 990, 1.61, null, 1.20, 122.4, 2013, "Tránsito", "K"],
    ["Kepler-1229 b", "Kepler-1229", 870, 1.40, null, 0.32, 86.83, 2016, "Tránsito", "M"],
    ["Kepler-1544 b", "Kepler-1544", 1138, 1.78, null, 0.84, 168.8, 2016, "Tránsito", "K"],
    ["Kepler-296 e", "Kepler-296", 737, 1.75, null, 1.22, 34.14, 2014, "Tránsito", "M"],
    ["Kepler-296 f", "Kepler-296", 737, 1.69, null, 0.34, 63.34, 2014, "Tránsito", "M"],
    ["Kepler-1652 b", "Kepler-1652", 822, 1.60, null, 0.84, 140.3, 2017, "Tránsito", "M"],
    ["Kepler-705 b", "Kepler-705", 903, 1.90, null, 0.64, 56.06, 2016, "Tránsito", "M"],
    ["Kepler-438 b", "Kepler-438", 640, 1.12, null, 1.40, 35.23, 2015, "Tránsito", "M"],
    ["Kepler-440 b", "Kepler-440", 851, 1.86, null, 1.40, 101.1, 2015, "Tránsito", "K"],
    ["Kepler-174 d", "Kepler-174", 1269, 2.19, null, 0.59, 247.4, 2014, "Tránsito", "K"],
    ["Kepler-283 c", "Kepler-283", 1741, 1.82, null, 0.89, 92.74, 2014, "Tránsito", "K"],
    ["Kepler-298 d", "Kepler-298", 1554, 2.50, null, 0.84, 77.47, 2014, "Tránsito", "K"],
    ["Kepler-309 c", "Kepler-309", 1775, 2.51, null, 0.87, 105.6, 2014, "Tránsito", "M"],
    ["Kepler-69 c", "Kepler-69", 1938, 1.71, null, 0.95, 242.5, 2013, "Tránsito", "G"],
    ["Kepler-61 b", "Kepler-61", 1063, 2.15, null, 1.07, 59.88, 2013, "Tránsito", "K"],
    ["GJ 3293 d", "GJ 3293", 58.9, 1.90, null, 0.60, 48.13, 2017, "Velocidad radial", "M"],
    ["Kepler-1638 b", "Kepler-1638", 2867, 1.87, null, 1.39, 259.3, 2016, "Tránsito", "K"]
  ];

  var RAW_COMPANIONS = {
    "Próxima Centauri": [["Próxima Centauri d", 5.12, 0.70, ""], ["Próxima Centauri c", 1928, null, "cand"]],
    "TRAPPIST-1": [["TRAPPIST-1 b", 1.51, 1.12, ""], ["TRAPPIST-1 c", 2.42, 1.10, ""], ["TRAPPIST-1 h", 18.77, 0.77, ""]],
    "Estrella de Teegarden": [["Teegarden d", 26.13, null, ""]],
    "GJ 1061": [["GJ 1061 b", 3.20, null, ""], ["GJ 1061 c", 6.69, null, ""]],
    "Estrella de Luyten": [["Luyten c (GJ 273 c)", 4.72, null, ""]],
    "Wolf 1061": [["Wolf 1061 b", 4.89, null, ""], ["Wolf 1061 d", 67.27, null, ""]],
    "Tau Ceti": [["Tau Ceti g", 20.0, null, "cand"], ["Tau Ceti h", 49.4, null, "cand"]],
    "Estrella de Kapteyn": [["Kapteyn c", 121.5, null, "cand"]],
    "Gliese 667 C": [["Gliese 667 C b", 7.20, null, ""]],
    "HD 40307": [["HD 40307 b", 4.31, null, ""], ["HD 40307 c", 9.62, null, ""], ["HD 40307 d", 20.43, null, ""], ["HD 40307 e", 34.62, null, ""], ["HD 40307 f", 51.76, null, ""]],
    "Gliese 163": [["Gliese 163 b", 8.63, null, ""], ["Gliese 163 d", 604, null, ""]],
    "LHS 1140": [["LHS 1140 c", 3.78, 1.28, ""]],
    "TOI 700": [["TOI 700 b", 9.98, 1.07, ""], ["TOI 700 c", 16.05, 2.65, ""]],
    "K2-3": [["K2-3 b", 10.05, 2.18, ""], ["K2-3 c", 24.65, 1.77, ""]],
    "K2-18": [["K2-18 c", 9.21, null, ""]],
    "Kepler-186": [["Kepler-186 b", 3.89, 1.07, ""], ["Kepler-186 c", 7.27, 1.25, ""], ["Kepler-186 d", 13.34, 1.40, ""], ["Kepler-186 e", 22.41, 1.27, ""]],
    "Kepler-1649": [["Kepler-1649 b", 8.69, 1.02, ""]],
    "Kepler-62": [["Kepler-62 b", 5.71, 1.31, ""], ["Kepler-62 c", 12.44, 0.54, ""], ["Kepler-62 d", 18.16, 1.95, ""]],
    "Kepler-296": [["Kepler-296 c", 5.84, 2.00, ""], ["Kepler-296 b", 10.86, 1.61, ""], ["Kepler-296 d", 19.85, 2.09, ""]],
    "Kepler-174": [["Kepler-174 b", 13.98, null, ""], ["Kepler-174 c", 44.0, null, ""]],
    "Kepler-283": [["Kepler-283 b", 11.18, null, ""]],
    "Kepler-298": [["Kepler-298 b", 16.99, null, ""], ["Kepler-298 c", 22.93, null, ""]],
    "Kepler-309": [["Kepler-309 b", 5.92, 1.56, ""]],
    "Kepler-69": [["Kepler-69 b", 13.72, null, ""]],
    "GJ 3293": [["GJ 3293 e", 13.25, null, ""], ["GJ 3293 b", 30.60, null, ""], ["GJ 3293 c", 122.62, null, ""]]
  };

  /* Metadatos astrofísicos reales para sistemas multi-estelares confirmados (binarios / triples) */
  var MULTI_STAR_META = {
    "Próxima Centauri": {
      binaryMode: "triple_wide",
      stars: [
        { name: "Próxima Centauri", type: "M", spectral: "Enana roja M5,5 V", relRadius: 0.42, role: "primary", skySize: 1.45, skyPos: [0.35, 0.28, -0.89] },
        { name: "Alfa Centauri A", type: "G", spectral: "Enana amarilla G2 V (0,21 al)", relRadius: 1.05, role: "distant_companion", skySize: 0.16, skyPos: [-0.42, 0.52, -0.74] },
        { name: "Alfa Centauri B", type: "K", spectral: "Enana naranja K1 V (0,21 al)", relRadius: 0.88, role: "distant_companion", skySize: 0.12, skyPos: [-0.39, 0.50, -0.77] }
      ],
      extraDesc: "Sistema triple real (α Centauri AB + Próxima). Desde la superficie de Próxima b verás el gran sol rojo de Próxima Centauri y, en otro sector del cielo, a Alfa Centauri A y B brillando como un deslumbrante par estelar gemelo."
    },
    "Gliese 667 C": {
      binaryMode: "triple_wide",
      stars: [
        { name: "Gliese 667 C", type: "M", spectral: "Enana roja M1,5 V", relRadius: 0.55, role: "primary", skySize: 1.25, skyPos: [0.38, 0.34, -0.86] },
        { name: "Gliese 667 A", type: "K", spectral: "Enana naranja K3 V (230 UA)", relRadius: 0.82, role: "wide_companion", skySize: 0.36, skyPos: [-0.36, 0.46, -0.81] },
        { name: "Gliese 667 B", type: "K", spectral: "Enana naranja K5 V (230 UA)", relRadius: 0.72, role: "wide_companion", skySize: 0.28, skyPos: [-0.30, 0.49, -0.82] }
      ],
      extraDesc: "Famoso sistema triple real: el planeta habitable Gliese 667 C c orbita la enana roja C mientras las dos brillantes estrellas naranjas Gliese 667 A y B giran juntas a ~230 UA. ¡Desde su superficie se ven 3 soles en el cielo!"
    },
    "Kepler-296": {
      binaryMode: "wide_binary",
      stars: [
        { name: "Kepler-296 A", type: "M", spectral: "Enana roja M2 V", relRadius: 0.62, role: "primary", skySize: 1.15, skyPos: [0.34, 0.36, -0.87] },
        { name: "Kepler-296 B", type: "M", spectral: "Enana roja M3 V (~80 UA)", relRadius: 0.48, role: "wide_companion", skySize: 0.42, skyPos: [-0.35, 0.44, -0.82] }
      ],
      extraDesc: "Sistema binario confirmado de dos enanas rojas: desde Kepler-296 e y f se contemplan dos soles rojizos en el cielo."
    }
  };

  /* ==================== 3. CONSTRUCCIÓN DE SISTEMAS SOLARES UNIFICADOS ==================== */
  var SYSTEMS = [];
  var ALL_PLANETS = [];
  var systemById = {};
  var systemByStar = {};

  function makeSlug(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }

  var CUSTOM_PLANET_OVERRIDES = {
    "Próxima Centauri b": {
      customPalette: { ocean: [18, 56, 98], land: [74, 86, 62], high: [152, 134, 108], ice: true, cloud: 0.68 },
      desc: "Planeta rocoso de tamaño cercano a la Tierra (1,07 R⊕) en la Zona Habitable de Próxima Centauri. Corteza basáltica y continental con océanos oscuros, densos bancos de nubes, manto silicatado caliente y núcleo metálico."
    },
    "Próxima Centauri d": {
      radius: 0.81, mass: 0.26, noAtm: true, planetClass: "airless",
      customPalette: { ocean: [42, 36, 34], land: [72, 60, 52], high: [168, 146, 124], ice: false, cloud: 0.0, dry: true },
      desc: "Planeta rocoso sub-terrestre de baja masa (~0,26 M⊕) muy cercano a Próxima Centauri: corteza basáltica oscura fracturada y polvorienta sin atmósfera, con núcleo metálico diferenciado."
    },
    "Próxima Centauri c": {
      radius: 1.78, mass: 7.0, planetClass: "ice_world",
      customPalette: { ocean: [38, 76, 128], land: [132, 166, 206], high: [228, 238, 248], ice: true, cloud: 0.35 },
      desc: "Candidato frío lejano (modelo hipotético): super-Tierra rocosa recubierta de gruesas capas de hielo azul y volátiles congelados sobre un manto silicatado y núcleo metálico."
    },
    "Gliese 667 C c": {
      customPalette: { ocean: [22, 168, 184], land: [68, 152, 64], high: [238, 245, 250], ice: true, cloud: 0.45 },
      classLabel: "Ciudad Utopía Solarpunk · ZH",
      desc: "Hogar de Ciudad Utopía Solarpunk en el valle templado del terminador (0,125 UA, año de 28,1 días). Iluminado por 3 soles reales (la enana roja cálida Gliese 667 C y el par binario naranja Gliese 667 A y B), combina ríos turquesa, cascadas, biodomos geodésicos, agujas aerodinámicas, pagoda dorada, ciudadela en las nubes y ascensor espacial."
    }
  };

  function classifyAndBuildLayers(cfg, r, f, gas, locked, noAtm, tempC) {
    var name = cfg.name || "";
    var pClass = cfg.planetClass || "";
    if (!pClass) {
      if (name === "Kepler-47 c") pClass = "water_cloud_giant";
      else if (name === "K2-18 b" || (!gas && r >= 2.05 && f <= 1.5)) pClass = "hycean";
      else if (gas && (tempC < -145 || (r >= 2.2 && r <= 3.1))) pClass = "ice_giant";
      else if (gas) pClass = "gas_giant";
      else if (noAtm) pClass = "airless";
      else if (name === "Venus" || (f > 1.75 && f <= 3.6)) pClass = "greenhouse";
      else if (f > 3.6) pClass = "lava_world";
      else if (locked && cfg.habitable) pClass = "eyeball";
      else if (r >= 1.35) pClass = "super_earth";
      else pClass = "terrestrial";
    }

    if (pClass === "ice_world" || pClass === "sgr_ocean_ice") {
      return {
        planetClass: pClass,
        classLabel: pClass === "sgr_ocean_ice" ? "Mundo Helado con Océano Subterráneo" : "Mundo Rocoso Helado / Volátiles",
        hasLightning: false,
        convectiveStyle: "aqua_plasma",
        layers: [
          { name: "Capa de Hielo y Corteza Rocosa", depthLabel: "0 – 120 km", tempK: Math.max(80, tempC + 273), pressure: "0,5 – 4 bar", colorHex: "#bae6fd", glowHex: "#60a5fa", rOuter: 1.00, rInner: 0.88, desc: "Atmósfera fría y corteza mixta de glaciares fracturados, basalto oscuro y depósitos volátiles." },
          { name: "Océano Subterráneo (Agua / Supercrítica)", depthLabel: "120 – 1.400 km", tempK: 340, pressure: "0,15 Mbar", colorHex: "#0284c7", glowHex: "#38bdf8", rOuter: 0.88, rInner: 0.70, desc: "Hidrosfera interna turquesa protegida de la radiación por la corteza superior, calentada por mareas." },
          { name: "Manto Rocoso de Silicatos y Minerales", depthLabel: "1.400 – 4.200 km", tempK: 2600, pressure: "1,1 Mbar", colorHex: "#92400e", glowHex: "#ea580c", rOuter: 0.70, rInner: 0.31, desc: "Manto mineral denso y fracturado rico en silicatos de hierro y magnesio." },
          { name: "Núcleo Metálico (Hierro y Níquel)", depthLabel: "Centro planetario", tempK: 5800, pressure: "3,8 Mbar", colorHex: "#f59e0b", glowHex: "#fef08a", rOuter: 0.31, rInner: 0.00, desc: "Núcleo metálico incandescente que genera calor geotérmico y campo magnético." }
        ]
      };
    }

    if (pClass === "water_cloud_giant") {
      return {
        planetClass: pClass,
        classLabel: "Gigante de Nubes de Agua (ZH)",
        hasLightning: true,
        convectiveStyle: "aqua_plasma",
        layers: [
          { name: "Troposfera Ciclónica de Vapor H₂O", depthLabel: "0 – 450 km", tempK: 285, pressure: "1 – 25 bar", colorHex: "#dbeafe", glowHex: "#818cf8", rOuter: 1.00, rInner: 0.88, desc: "Vórtices espirales blancos de vapor de agua condensado en la Zona Habitable, cruzados por intensos relámpagos azul-violeta." },
          { name: "Envoltura de H₂/He Comprimido", depthLabel: "450 – 5.200 km", tempK: 1450, pressure: "0,05 – 0,8 Mbar", colorHex: "#1d4ed8", glowHex: "#3b82f6", rOuter: 0.88, rInner: 0.68, desc: "Fluido supercrítico azul cobalto donde el hidrógeno molecular se mezcla con vapor denso a presiones extremas." },
          { name: "Manto Convectivo de Agua Superiónica", depthLabel: "5.200 – 21.000 km", tempK: 4200, pressure: "1 – 4,5 Mbar", colorHex: "#0891b2", glowHex: "#2dd4bf", rOuter: 0.68, rInner: 0.28, desc: "Océano exótico turquesa de hielo superiónico conductor que genera corrientes magnéticas turbulentas." },
          { name: "Núcleo Incandescente Rocoso-Metálico", depthLabel: "21.000 – 29.400 km", tempK: 9600, pressure: "12 Mbar", colorHex: "#f59e0b", glowHex: "#fef08a", rOuter: 0.28, rInner: 0.00, desc: "Corazón fundido de silicatos, hierro y níquel incandescente que irradia calor primordial hacia el manto." }
        ]
      };
    }
    if (pClass === "ice_giant") {
      return {
        planetClass: pClass,
        classLabel: "Gigante Helado",
        hasLightning: true,
        convectiveStyle: "aqua_plasma",
        layers: [
          { name: "Cubierta de Bruma y Cristales de Metano", depthLabel: "0 – 380 km", tempK: Math.max(55, tempC + 273), pressure: "1 – 20 bar", colorHex: "#7dd3fc", glowHex: "#38bdf8", rOuter: 1.00, rInner: 0.89, desc: "Bandas heladas cian-azuladas azotadas por los vientos supersónicos más veloces del sistema." },
          { name: "Atmósfera de H₂, He y CH₄", depthLabel: "380 – 4.600 km", tempK: 1100, pressure: "0,2 Mbar", colorHex: "#1e40af", glowHex: "#60a5fa", rOuter: 0.89, rInner: 0.70, desc: "Transición gaseosa densa hacia fluidos iónicos bajo compresión gravitatoria." },
          { name: "Manto de Hielos Superiónicos (H₂O·NH₃·CH₄)", depthLabel: "4.600 – 17.500 km", tempK: 3800, pressure: "3,5 Mbar", colorHex: "#0d9488", glowHex: "#5eead4", rOuter: 0.70, rInner: 0.26, desc: "Fluido caliente y eléctricamente conductor donde el carbono cristaliza en lluvia de diamantes." },
          { name: "Núcleo de Silicatos y Hierro", depthLabel: "Centro planetario", tempK: 7200, pressure: "8 Mbar", colorHex: "#fb923c", glowHex: "#fde68a", rOuter: 0.26, rInner: 0.00, desc: "Núcleo rocoso-metálico de alta densidad calentado a más de 7.000 K." }
        ]
      };
    }
    if (pClass === "gas_giant") {
      return {
        planetClass: pClass,
        classLabel: "Gigante Gaseoso Joviano",
        hasLightning: true,
        convectiveStyle: "metallic_h",
        layers: [
          { name: "Bandas Ciclónicas de Amoníaco", depthLabel: "0 – 600 km", tempK: Math.max(110, tempC + 273), pressure: "1 – 40 bar", colorHex: "#fed7aa", glowHex: "#f59e0b", rOuter: 1.00, rInner: 0.90, desc: "Corrientes en chorro opuestas, óvalos anticiclónicos y megatormentas eléctricas profundas." },
          { name: "Océano de Hidrógeno Molecular", depthLabel: "600 – 14.000 km", tempK: 3200, pressure: "1,5 Mbar", colorHex: "#9a3412", glowHex: "#fb923c", rOuter: 0.90, rInner: 0.72, desc: "Hidrógeno comprimido hasta comportarse como un denso fluido hirviente sin superficie sólida." },
          { name: "Manto de Hidrógeno Metálico Líquido", depthLabel: "14.000 – 55.000 km", tempK: 11500, pressure: "20 Mbar", colorHex: "#0284c7", glowHex: "#38bdf8", rOuter: 0.72, rInner: 0.22, desc: "Mar de protones y electrones libres que actúa como una colosal dinamo magnética." },
          { name: "Núcleo Primordial Denso", depthLabel: "Centro planetario", tempK: 20000, pressure: "45 Mbar", colorHex: "#facc15", glowHex: "#fef9c3", rOuter: 0.22, rInner: 0.00, desc: "Núcleo difuso hipercaliente de roca y elementos pesados a ~20.000 K." }
        ]
      };
    }
    if (pClass === "hycean") {
      return {
        planetClass: pClass,
        classLabel: "Mundo Hicéano Oceánico",
        hasLightning: true,
        convectiveStyle: "aqua_plasma",
        layers: [
          { name: "Atmósfera Rica en H₂ y Vapor de Agua", depthLabel: "0 – 260 km", tempK: Math.max(260, tempC + 273), pressure: "1 – 15 bar", colorHex: "#bae6fd", glowHex: "#38bdf8", rOuter: 1.00, rInner: 0.90, desc: "Envoltura templada de hidrógeno con densos cúmulos acuosos y tormentas marinas." },
          { name: "Océano Global Profundo", depthLabel: "260 – 1.800 km", tempK: 390, pressure: "0,08 Mbar", colorHex: "#0369a1", glowHex: "#0ea5e9", rOuter: 0.90, rInner: 0.71, desc: "Océano planetario líquido cientos de veces más profundo que las fosas terrestres." },
          { name: "Manto de Hielo de Alta Presión (Hielo VII)", depthLabel: "1.800 – 7.800 km", tempK: 2100, pressure: "1,2 Mbar", colorHex: "#0f766e", glowHex: "#2dd4bf", rOuter: 0.71, rInner: 0.32, desc: "Agua solidificada por presión extrema sobre el manto de silicatos." },
          { name: "Núcleo de Silicatos y Hierro", depthLabel: "Centro planetario", tempK: 6800, pressure: "6 Mbar", colorHex: "#f59e0b", glowHex: "#fef08a", rOuter: 0.32, rInner: 0.00, desc: "Núcleo rocoso-metálico caliente que impulsa chimeneas hidrotermales abisales." }
        ]
      };
    }
    if (pClass === "airless") {
      var bigCore = cfg.name === "Mercurio" ? 0.56 : 0.34;
      return {
        planetClass: pClass,
        classLabel: "Mundo Rocoso sin Atmósfera",
        hasLightning: false,
        convectiveStyle: "magma",
        layers: [
          { name: "Corteza Basáltica Craterizada", depthLabel: "0 – 45 km", tempK: Math.max(120, tempC + 273), pressure: "0 bar (Vacío)", colorHex: "#94a3b8", glowHex: "#cbd5e1", rOuter: 1.00, rInner: 0.92, desc: "Regolito antiguo expuesto directamente al viento estelar y micrometeoritos." },
          { name: "Litosfera Rígida de Silicatos", depthLabel: "45 – 420 km", tempK: 980, pressure: "0,12 Mbar", colorHex: "#64748b", glowHex: "#94a3b8", rOuter: 0.92, rInner: 0.74, desc: "Capa rocosa fría fracturada por escarpes de contracción térmica." },
          { name: "Manto Profundo", depthLabel: "420 – 950 km", tempK: 1950, pressure: "0,35 Mbar", colorHex: "#9a3412", glowHex: "#f97316", rOuter: 0.74, rInner: bigCore, desc: "Manto mineral denso de olivino y piroxeno sobre el núcleo metálico." },
          { name: "Núcleo Masivo de Hierro-Níquel", depthLabel: "Centro planetario", tempK: 3900, pressure: "0,9 Mbar", colorHex: "#f59e0b", glowHex: "#fef08a", rOuter: bigCore, rInner: 0.00, desc: "Núcleo rico en hierro parcialmente fundido en su frontera exterior." }
        ]
      };
    }
    if (pClass === "lava_world" || pClass === "greenhouse") {
      return {
        planetClass: pClass,
        classLabel: pClass === "greenhouse" ? "Mundo Invernadero Extremo" : "Mundo Rocoso Incandescente",
        hasLightning: pClass === "greenhouse",
        convectiveStyle: "magma",
        layers: [
          { name: pClass === "greenhouse" ? "Atmósfera Supercrítica de CO₂" : "Corteza Volcánica y Fisuras de Lava", depthLabel: "0 – 90 km", tempK: Math.max(650, tempC + 273), pressure: pClass === "greenhouse" ? "92 bar" : "0,2 bar", colorHex: "#d97706", glowHex: "#fbbf24", rOuter: 1.00, rInner: 0.90, desc: pClass === "greenhouse" ? "Nubes densas de ácido sulfúrico con intensas descargas eléctricas sobre llanuras basálticas." : "Superficie parcialmente fundida por la cercanía extrema a su estrella anfitriona." },
          { name: "Litosfera Basáltica Caliente", depthLabel: "90 – 750 km", tempK: 1850, pressure: "0,3 Mbar", colorHex: "#9a3412", glowHex: "#f97316", rOuter: 0.90, rInner: 0.72, desc: "Roca plástica atravesada por plumas volcánicas ascendentes." },
          { name: "Manto Convectivo de Magma", depthLabel: "750 – 2.900 km", tempK: 3600, pressure: "1,4 Mbar", colorHex: "#dc2626", glowHex: "#fb923c", rOuter: 0.72, rInner: 0.34, desc: "Corrientes vigorosas de silicatos fundidos a alta temperatura." },
          { name: "Núcleo de Hierro Líquido", depthLabel: "Centro planetario", tempK: 5600, pressure: "3,4 Mbar", colorHex: "#facc15", glowHex: "#fef9c3", rOuter: 0.34, rInner: 0.00, desc: "Núcleo metálico incandescente sometido a intensas fuerzas de marea." }
        ]
      };
    }
    // Terrestre, Super-Tierra o Planeta Ojo habitable
    var labelMap = {
      eyeball: "Mundo Ojo (Rotación Síncrona · ZH)",
      super_earth: "Super-Tierra Templada",
      terrestrial: "Planeta Rocoso Templado"
    };
    return {
      planetClass: pClass,
      classLabel: labelMap[pClass] || "Planeta Rocoso Templado",
      hasLightning: !!cfg.habitable,
      convectiveStyle: "magma",
      layers: [
        { name: pClass === "eyeball" ? "Corteza Diurna Oceánica / Faz Glacial" : "Corteza Continental, Océanos y Troposfera", depthLabel: "0 – 75 km", tempK: Math.max(230, tempC + 273), pressure: "1 bar", colorHex: "#2563eb", glowHex: "#60a5fa", rOuter: 1.00, rInner: 0.91, desc: pClass === "eyeball" ? "Mar líquido permanente hacia el sol rojo, anillo templado en el terminador y glaciares eternos en el lado nocturno." : "Hidrosfera líquida, placas continentales de silicatos y atmósfera respirable con ciclos de nubes." },
        { name: "Manto Superior de Silicatos", depthLabel: "75 – 950 km", tempK: 1700, pressure: "0,35 Mbar", colorHex: "#7c2d12", glowHex: "#ea580c", rOuter: 0.91, rInner: 0.73, desc: "Roca rica en olivino y magnesio que impulsa el reciclaje tectónico de carbono." },
        { name: "Manto Inferior Convectivo", depthLabel: "950 – 2.900 km", tempK: 3400, pressure: "1,35 Mbar", colorHex: "#b91c1c", glowHex: "#f97316", rOuter: 0.73, rInner: 0.34, desc: "Perovskita de silicato sometida a convección térmica lenta que alimenta el vulcanismo." },
        { name: "Núcleo de Hierro-Níquel (Dinamo)", depthLabel: "Centro planetario", tempK: 5500, pressure: "3,6 Mbar", colorHex: "#f59e0b", glowHex: "#fef08a", rOuter: 0.34, rInner: 0.00, desc: "Núcleo externo líquido conductor y núcleo interno sólido que blindan la atmósfera con una magnetosfera." }
      ]
    };
  }

  function makePlanetObj(cfg) {
    var ov = CUSTOM_PLANET_OVERRIDES[cfg.name];
    if (ov) cfg = Object.assign({}, cfg, ov);
    var r = cfg.radius || 1.2;
    var f = cfg.flux != null ? cfg.flux : 0.7;
    var gas = cfg.gasGiant != null ? !!cfg.gasGiant : (r >= 3.2);
    var starType = cfg.starType || "M";
    var locked = cfg.tidallyLocked != null
      ? !!cfg.tidallyLocked
      : (!gas && starType === "M" && (cfg.period || 30) <= 45);
    var noAtm = !!cfg.noAtm;
    var gravity = estimateGravityG(r, cfg.mass, gas);
    var tempC = cfg.tempC != null ? cfg.tempC : estimateTempC(f);
    var struct = classifyAndBuildLayers(cfg, r, f, gas, locked, noAtm, tempC);

    var p = {
      id: cfg.id || makeSlug(cfg.name),
      name: cfg.name,
      star: cfg.star,
      systemId: cfg.systemId,
      galaxyId: cfg.galaxyId || "milkyway",
      dist: cfg.dist != null ? cfg.dist : 0,
      radius: r,
      mass: cfg.mass != null ? cfg.mass : null,
      flux: f,
      period: cfg.period || 30,
      year: cfg.year || 2020,
      method: cfg.method || "Tránsito",
      starType: starType,
      status: cfg.status || "conf", // "conf" | "cand" | "frontier"
      habitable: !!cfg.habitable,
      gasGiant: gas,
      planetClass: struct.planetClass,
      classLabel: struct.classLabel,
      hasLightning: struct.hasLightning,
      convectiveStyle: struct.convectiveStyle,
      layers: struct.layers,
      hasRings: !!cfg.hasRings,
      hasMoon: !!cfg.hasMoon || !!(cfg.moons && cfg.moons.length),
      moons: cfg.moons || (cfg.hasMoon ? [{ name: "Luna", radius: 0.27, dist: 2.2, color: 0xc2beb6 }] : []),
      isEarth: !!cfg.isEarth,
      tidallyLocked: locked,
      noAtm: noAtm,
      axialTilt: cfg.axialTilt != null ? cfg.axialTilt : (locked ? 0.03 : (((hashStr(cfg.name) % 28) / 100))),
      gravityG: gravity,
      tempC: tempC,
      customPalette: cfg.customPalette || null,
      desc: cfg.desc || "",
      esi: cfg.esi != null ? cfg.esi : esiOf(r, f),
      zone: cfg.habitable ? zoneOf(f) : "out",
      density: (cfg.mass != null && r > 0) ? cfg.mass / Math.pow(r, 3) : (r <= 1.6 ? 1.0 : (gas ? 0.24 : 0.72)),
      seed: hashStr(cfg.name)
    };
    ALL_PLANETS.push(p);
    return p;
  }

  // A) SISTEMA SOLAR (SOL + 8 PLANETAS REALES + LUNAS + ANILLOS + CINTURÓN ASTEROIDES + KUIPER)
  (function addSolarSystem() {
    var sys = {
      id: "sol",
      name: "Sistema Solar",
      star: "El Sol",
      galaxyId: "milkyway",
      sector: "Brazo de Orión · Tu hogar",
      dist: 0,
      starType: "G",
      spectral: "Enana amarilla G2 V",
      binaryMode: "single",
      stars: [{ name: "El Sol", type: "G", spectral: "Enana amarilla G2 V (5.772 K)", relRadius: 1.0, role: "primary", skySize: 0.55, skyPos: [0.42, 0.36, -0.83] }],
      hasDebrisDisk: false,
      hasAsteroidBelts: true,
      confirmed: true,
      galPos: [30.0, 0.8, 32.0],
      desc: "Tu sistema solar en el Brazo de Orión, a 26.000 años luz de Sagitario A*. Alberga 8 planetas confirmados, la Luna, lunas jovianas, Saturno con sus anillos, el cinturón de asteroides y el cinturón de Kuiper.",
      planets: []
    };
    var solPlanets = [
      { name: "Mercurio", radius: 0.38, mass: 0.055, flux: 6.67, period: 88, year: 0, method: "Observación directa", habitable: false, noAtm: true, tempC: 167, axialTilt: 0.01, customPalette: { ocean: [92, 86, 82], land: [138, 130, 122], high: [176, 168, 158], ice: false, cloud: 0.0, dry: true }, desc: "El mundo más cercano al Sol, sin atmósfera: desde su superficie el cielo es negro estrellado incluso con el Sol enorme brillando encima." },
      { name: "Venus", radius: 0.95, mass: 0.815, flux: 1.91, period: 224.7, year: 0, method: "Observación directa", habitable: false, tempC: 464, axialTilt: 3.09, customPalette: { ocean: [188, 132, 62], land: [216, 168, 92], high: [242, 206, 132], ice: false, cloud: 0.94, dry: true }, desc: "Atmósfera densísima de CO₂ y nubes de ácido sulfúrico: efecto invernadero extremo (464 °C) bajo un cielo ocre espeso." },
      { name: "Tierra", radius: 1.00, mass: 1.00, flux: 1.00, period: 365.25, year: 0, method: "Nuestro planeta", habitable: true, isEarth: true, hasMoon: true, esi: 1.0, tempC: 15, axialTilt: 0.41, customPalette: { ocean: [22, 82, 164], land: [54, 134, 68], high: [168, 152, 118], ice: true, cloud: 0.58 }, desc: "Nuestro hogar azul, con océanos líquidos, Luna visible y 11 civilizaciones antiguas explorables." },
      { name: "Marte", radius: 0.53, mass: 0.107, flux: 0.43, period: 687, year: 0, method: "Observación directa", habitable: false, tempC: -63, axialTilt: 0.44, customPalette: { ocean: [148, 66, 38], land: [186, 88, 52], high: [220, 136, 94], ice: true, cloud: 0.08, dry: true }, desc: "El planeta rojo: desiertos de óxido de hierro, casquetes polares, cielo anaranjado polvoriento y un Sol más pequeño en el horizonte." },
      { name: "Júpiter", radius: 4.1, mass: 317.8, flux: 0.037, period: 4333, year: 0, method: "Observación directa", habitable: false, gasGiant: true, tempC: -110, axialTilt: 0.05, moons: [{ name: "Ío", radius: 0.24, dist: 4.9, color: 0xe6c856 }, { name: "Europa", radius: 0.22, dist: 5.7, color: 0xdbeafe }], customPalette: { ocean: [196, 152, 108], land: [226, 198, 160], high: [176, 106, 68], ice: false, cloud: 0.85 }, desc: "El gigante gaseoso rey del Sistema Solar, escoltado por lunas galileanas y tormentas colosales sin suelo sólido." },
      { name: "Saturno", radius: 3.6, mass: 95.2, flux: 0.011, period: 10759, year: 0, method: "Observación directa", habitable: false, gasGiant: true, hasRings: true, tempC: -140, axialTilt: 0.47, moons: [{ name: "Titán", radius: 0.30, dist: 6.4, color: 0xe8a852 }], customPalette: { ocean: [212, 186, 134], land: [236, 214, 162], high: [192, 162, 112], ice: false, cloud: 0.72 }, desc: "Gigante gaseoso rodeado de majestuosos anillos helados (visibles cruzando el cielo desde sus capas altas) y la luna Titán." },
      { name: "Urano", radius: 2.6, mass: 14.5, flux: 0.0027, period: 30687, year: 0, method: "Observación directa", habitable: false, gasGiant: true, hasRings: true, tempC: -195, axialTilt: 1.71, customPalette: { ocean: [110, 196, 208], land: [144, 218, 224], high: [186, 236, 240], ice: false, cloud: 0.55 }, desc: "Gigante helado cian que rota literalmente tumbado sobre su órbita (98°) con tenues anillos oscuros." },
      { name: "Neptuno", radius: 2.5, mass: 17.1, flux: 0.0011, period: 60190, year: 0, method: "Observación directa", habitable: false, gasGiant: true, tempC: -201, axialTilt: 0.49, customPalette: { ocean: [42, 84, 198], land: [64, 118, 228], high: [128, 174, 248], ice: false, cloud: 0.62 }, desc: "El mundo más lejano del Sistema Solar, azul profundo bajo un Sol lejano que brilla como un punto deslumbrante." }
    ];
    solPlanets.forEach(function (sp) {
      sp.star = sys.star; sp.systemId = sys.id; sp.galaxyId = sys.galaxyId; sp.dist = 0; sp.starType = "G";
      sys.planets.push(makePlanetObj(sp));
    });
    SYSTEMS.push(sys);
    systemById[sys.id] = sys;
    systemByStar[sys.star] = sys;
  })();

  // B) ZETA RETICULI (SISTEMA BINARIO ζ¹ & ζ² + DISCO DE ESCOMBROS REAL)
  (function addZetaReticuli() {
    var sys = {
      id: "zeta-reticuli",
      name: "Zeta Reticuli (Binario)",
      star: "ζ¹ y ζ² Reticuli",
      galaxyId: "milkyway",
      sector: "Vecindario Solar (< 50 al)",
      dist: 39.3,
      starType: "G",
      spectral: "Binaria G3 V + G2 V",
      binaryMode: "wide_pair",
      stars: [
        { name: "ζ¹ Reticuli", type: "G", spectral: "Enana amarilla G3 V (0,91 R☉)", relRadius: 0.91, role: "binary_1", skySize: 0.55, skyPos: [-0.3, 0.35, -0.88] },
        { name: "ζ² Reticuli", type: "G", spectral: "Enana amarilla G2 V (0,99 R☉)", relRadius: 0.99, role: "binary_2", skySize: 0.60, skyPos: [0.3, 0.38, -0.87] }
      ],
      hasDebrisDisk: true,
      confirmed: true,
      galPos: [36.5, 2.2, 26.8],
      desc: "Dos soles casi gemelos al nuestro orbitando un baricentro común a 39,3 años luz (~3.750 UA de separación). Estado científico real: 0 planetas confirmados; posee un disco de escombros confirmado alrededor de ζ².",
      planets: []
    };
    SYSTEMS.push(sys);
    systemById[sys.id] = sys;
    systemByStar[sys.star] = sys;
  })();

  // C) ESTRELLA DE BARNARD (4 ROCOSOS CONFIRMADOS EN 2025)
  (function addBarnard() {
    var sys = {
      id: "barnard",
      name: "Estrella de Barnard",
      star: "Estrella de Barnard",
      galaxyId: "milkyway",
      sector: "Vecindario Solar (< 50 al)",
      dist: 5.96,
      starType: "M",
      spectral: "Enana roja M4 V",
      binaryMode: "single",
      stars: [{ name: "Estrella de Barnard", type: "M", spectral: "Enana roja M4 V (0,19 R☉)", relRadius: 0.48, role: "primary", skySize: 1.55, skyPos: [0.35, 0.25, -0.90] }],
      confirmed: true,
      galPos: [28.4, 1.8, 34.2],
      desc: "Segunda estrella más cercana al Sistema Solar (5,96 años luz). En 2025 se confirmaron 4 sub-Tierras rocosas calientes (Barnard d, b, c y e) muy pegadas a su estrella roja.",
      planets: []
    };
    [
      { name: "Barnard d", radius: 0.65, mass: 0.26, flux: 6.2, period: 2.34, year: 2025, method: "Velocidad radial", noAtm: true, customPalette: { ocean: [80, 42, 32], land: [130, 74, 52], high: [195, 118, 72], ice: false, cloud: 0.0, dry: true } },
      { name: "Barnard b", radius: 0.72, mass: 0.30, flux: 4.1, period: 3.15, year: 2024, method: "Velocidad radial", noAtm: true, customPalette: { ocean: [74, 48, 42], land: [122, 82, 66], high: [176, 128, 102], ice: false, cloud: 0.0, dry: true } },
      { name: "Barnard c", radius: 0.74, mass: 0.34, flux: 2.9, period: 4.12, year: 2025, method: "Velocidad radial", customPalette: { ocean: [92, 62, 54], land: [136, 98, 78], high: [184, 146, 118], ice: false, cloud: 0.15, dry: true } },
      { name: "Barnard e", radius: 0.62, mass: 0.19, flux: 1.5, period: 6.74, year: 2025, method: "Velocidad radial", customPalette: { ocean: [86, 72, 68], land: [128, 110, 96], high: [176, 158, 140], ice: false, cloud: 0.22, dry: true } }
    ].forEach(function (bp) {
      bp.star = sys.star; bp.systemId = sys.id; bp.galaxyId = sys.galaxyId; bp.dist = sys.dist; bp.starType = "M"; bp.habitable = false;
      sys.planets.push(makePlanetObj(bp));
    });
    SYSTEMS.push(sys);
    systemById[sys.id] = sys;
    systemByStar[sys.star] = sys;
  })();

  // D) EPSILON ERIDANI (RAN + GIGANTE GASEOSO ÆGIR + DISCO)
  (function addEpsilonEridani() {
    var sys = {
      id: "epsilon-eridani",
      name: "Epsilon Eridani (Ran)",
      star: "Epsilon Eridani",
      galaxyId: "milkyway",
      sector: "Vecindario Solar (< 50 al)",
      dist: 10.5,
      starType: "K",
      spectral: "Enana naranja joven K2 V",
      binaryMode: "single",
      stars: [{ name: "Epsilon Eridani (Ran)", type: "K", spectral: "Enana naranja K2 V (0,74 R☉)", relRadius: 0.84, role: "primary", skySize: 0.45, skyPos: [0.40, 0.34, -0.85] }],
      hasDebrisDisk: true,
      confirmed: true,
      galPos: [32.8, -1.5, 29.4],
      desc: "Estrella joven similar al Sol en su juventud (10,5 años luz) rodeada por dos cinturones de asteroides/polvo y el gigante gaseoso confirmado Ægir (ε Eri b).",
      planets: []
    };
    sys.planets.push(makePlanetObj({
      name: "Ægir (ε Eridani b)",
      star: sys.star, systemId: sys.id, galaxyId: sys.galaxyId,
      dist: 10.5, radius: 3.8, mass: 289, flux: 0.03, period: 2688, year: 2000,
      method: "Velocidad radial", starType: "K", habitable: false, gasGiant: true, hasRings: true,
      customPalette: { ocean: [198, 146, 94], land: [228, 184, 132], high: [162, 102, 64], ice: false, cloud: 0.8 },
      desc: "Gigante gaseoso análogo a Júpiter confirmado a 3,52 UA de Epsilon Eridani, con bandas de amoníaco bajo una estrella naranja distante."
    }));
    SYSTEMS.push(sys);
    systemById[sys.id] = sys;
    systemByStar[sys.star] = sys;
  })();

  // E) KEPLER-47 (SISTEMA CIRCUMBINARIO REAL CON 2 SOLES EN EL CENTRO Y 3 PLANETAS CONFIRMADOS)
  (function addKepler47() {
    var sys = {
      id: "kepler-47",
      name: "Kepler-47 (Binaria · 2 Soles)",
      star: "Kepler-47 AB",
      galaxyId: "milkyway",
      sector: "Frontera Kepler (> 500 al)",
      dist: 3440,
      starType: "G",
      spectral: "Binaria cercana G2 V + M4 V (2 soles)",
      binaryMode: "close",
      stars: [
        { name: "Kepler-47 A", type: "G", spectral: "Estrella amarilla G (0,96 R☉)", relRadius: 0.96, role: "close_1", skySize: 0.72, skyPos: [0.30, 0.34, -0.89] },
        { name: "Kepler-47 B", type: "M", spectral: "Enana roja M (0,35 R☉)", relRadius: 0.56, role: "close_2", skySize: 0.44, skyPos: [0.43, 0.30, -0.85] }
      ],
      confirmed: true,
      galPos: [-52, 1.4, -26],
      desc: "¡El sistema circumbinario real tipo 'Tatooine' más famoso de la NASA! Dos soles (una estrella amarilla tipo Sol y una enana roja) giran muy juntos en el centro cada 7,45 días, y 3 planetas orbitan alrededor de ambos soles a la vez.",
      planets: []
    };
    [
      { name: "Kepler-47 b", radius: 2.98, mass: 8.4, flux: 6.2, period: 49.5, year: 2012, habitable: false, gasGiant: false, planetClass: "hycean", customPalette: { ocean: [52, 92, 168], land: [110, 152, 214], high: [208, 226, 250], ice: false, cloud: 0.78 }, desc: "Subneptuno cálido interior orbitando el par binario Kepler-47 AB cada 49,5 días." },
      { name: "Kepler-47 d", radius: 7.04, mass: 19.0, flux: 0.95, period: 187.3, year: 2019, habitable: false, gasGiant: true, planetClass: "ice_giant", hasRings: true, customPalette: { ocean: [68, 126, 198], land: [164, 206, 244], high: [224, 240, 255], ice: true, cloud: 0.88 }, desc: " Super-Neptuno de baja densidad descubierto entre las órbitas de Kepler-47 b y c alrededor de ambos soles." },
      { name: "Kepler-47 c", radius: 4.62, mass: 23.0, flux: 0.69, period: 303.2, year: 2012, habitable: true, gasGiant: true, planetClass: "water_cloud_giant", moons: [{ name: "Kepler-47 c I (Exoluna HZ)", radius: 0.34, dist: 5.2, color: 0x60a5fa }], customPalette: { ocean: [42, 114, 208], land: [236, 246, 255], high: [132, 188, 246], ice: true, cloud: 0.95 }, desc: "Gigante de nubes de agua tipo Neptuno (4,62 R⊕) en plena Zona Habitable del sistema binario Kepler-47: cubierto por ciclones espirales blancos, relámpagos violetas, manto de agua superiónica y escoltado por su exoluna templada bajo dos soles (G amarillo + M rojo)." }
    ].forEach(function (kp) {
      kp.star = sys.star; kp.systemId = sys.id; kp.galaxyId = sys.galaxyId; kp.dist = sys.dist; kp.starType = "G"; kp.method = "Tránsito circumbinario";
      sys.planets.push(makePlanetObj(kp));
    });
    SYSTEMS.push(sys);
    systemById[sys.id] = sys;
    systemByStar[sys.star] = sys;
  })();

  // E2) SAGITARIO A* (AGUJERO NEGRO SUPERMASIVO EN EL CENTRO DE LA VÍA LÁCTEA + 4 MUNDOS HIPOTÉTICOS EXTREMOS)
  (function addSagittariusAStar() {
    var sys = {
      id: "sgr-a-star",
      name: "Sagitario A* (Agujero Negro)",
      star: "Sagitario A*",
      galaxyId: "milkyway",
      sector: "Centro Galáctico (26.000 al)",
      dist: 26000,
      starType: "K",
      spectral: "Agujero Negro Supermasivo · 4,3 millones M☉",
      binaryMode: "black_hole",
      stars: [
        { name: "Sagitario A* (Disco de Acreción)", type: "K", spectral: "Agujero Negro Supermasivo 4,3M M☉", relRadius: 1.45, role: "black_hole", skySize: 1.65, skyPos: [0.18, 0.34, -0.92] }
      ],
      confirmed: false,
      galPos: [0, 0, 0],
      desc: "El agujero negro supermasivo en el corazón de la Vía Láctea (26.000 años luz). Su disco de acreción relativista ilumina 4 arquetipos extremos de mundos hipotéticos: volcánico, desértico, oceánico subterráneo y helado.",
      planets: []
    };
    [
      { name: "Sgr A* Ignis", radius: 1.28, mass: 2.1, flux: 4.8, period: 42, year: 2026, habitable: false, gasGiant: false, planetClass: "lava_world", tempC: 390, status: "frontier", customPalette: { ocean: [34, 24, 22], land: [54, 46, 44], high: [122, 82, 62], ice: false, cloud: 0.18, dry: true }, desc: "Mundo volcánico extremo calentado por fuerzas de marea cerca de Sagitario A*: llanuras de basalto negro fracturado cruzadas por ríos de lava incandescente." },
      { name: "Sgr A* Arenis", radius: 1.08, mass: 1.15, flux: 1.75, period: 118, year: 2026, habitable: false, gasGiant: false, planetClass: "terrestrial", tempC: 68, status: "frontier", customPalette: { ocean: [84, 52, 34], land: [148, 92, 54], high: [206, 152, 98], ice: false, cloud: 0.12, dry: true }, desc: "Mundo desértico de cañones ferrosos y dunas ocres barrido por vientos estelares intensos bajo el resplandor dorado del disco de acreción." },
      { name: "Sgr A* Oceanus", radius: 1.42, mass: 2.8, flux: 0.82, period: 290, year: 2026, habitable: true, gasGiant: false, planetClass: "sgr_ocean_ice", tempC: 12, status: "frontier", hasMoon: true, customPalette: { ocean: [16, 66, 118], land: [78, 72, 62], high: [198, 186, 168], ice: true, cloud: 0.62 }, desc: "Mundo rocoso con océanos superficiales y un vasto océano subterráneo turquesa bajo su corteza de hielo y rocas, protegido por un manto de silicatos y núcleo metálico activo." },
      { name: "Sgr A* Glacies", radius: 1.35, mass: 2.3, flux: 0.14, period: 740, year: 2026, habitable: false, gasGiant: false, planetClass: "ice_world", tempC: -175, status: "frontier", moons: [{ name: "Glacies Mayor", radius: 0.42, dist: 3.1, color: 0x93c5fd }], customPalette: { ocean: [32, 58, 102], land: [112, 148, 196], high: [232, 244, 255], ice: true, cloud: 0.25 }, desc: "Mundo helado en las órbitas exteriores de Sagitario A*: picos glaciares azules afilados, una luna gigantesca en el cielo y un océano subglacial profundo." }
    ].forEach(function (sp) {
      sp.star = sys.star; sp.systemId = sys.id; sp.galaxyId = sys.galaxyId; sp.dist = sys.dist; sp.starType = "K"; sp.method = "Modelo Astrofísico Horizonte-I";
      sys.planets.push(makePlanetObj(sp));
    });
    SYSTEMS.push(sys);
    systemById[sys.id] = sys;
    systemByStar[sys.star] = sys;
  })();

  // F) TODOS LOS SISTEMAS HABITABLES DE LA VÍA LÁCTEA (45 MUNDOS + COMPAÑEROS)
  var spectralByType = { M: "Enana roja M", K: "Enana naranja K", G: "Enana amarilla G" };

  function computeGalacticPos(starName, distLy, idx) {
    var h = hashStr(starName);
    var a1 = ((h % 3600) / 3600) * Math.PI * 2;
    var yOff = (((h >>> 8) % 100) / 100 - 0.5) * 6.0;
    if (distLy < 50) {
      var rNear = 3.5 + (distLy / 50) * 11.0;
      return [30 + Math.cos(a1) * rNear, 0.8 + yOff * 0.45, 32 + Math.sin(a1) * rNear];
    }
    if (distLy < 500) {
      var rMid = 14 + ((distLy - 50) / 450) * 18.0;
      return [30 + Math.cos(a1) * rMid, 0.6 + yOff * 0.7, 32 + Math.sin(a1) * rMid];
    }
    var armBase = (idx % 4) * (Math.PI * 0.5) + 0.55;
    var t = Math.min(1, (distLy - 500) / 2500);
    var rFar = 22 + t * 50;
    var ang = armBase + t * 1.9 + (((h % 100) / 100) - 0.5) * 0.25;
    return [Math.cos(ang) * rFar, yOff, Math.sin(ang) * rFar];
  }

  RAW_HZ_PLANETS.forEach(function (row, idx) {
    var pName = row[0], star = row[1], distLy = row[2], rad = row[3], mass = row[4],
        flux = row[5], period = row[6], year = row[7], method = row[8], starType = row[9], status = row[10] || "conf";
    var sys = systemByStar[star];
    if (!sys) {
      var sid = makeSlug(star);
      var sector = distLy < 50 ? "Vecindario Solar (< 50 al)" : (distLy <= 500 ? "Brazo de Orión (50–500 al)" : "Frontera Kepler (> 500 al)");
      var mMeta = MULTI_STAR_META[star];
      var defaultSkySize = starType === "M" ? 1.35 : (starType === "K" ? 0.78 : 0.55);
      sys = {
        id: sid,
        name: mMeta ? (star + " (" + mMeta.stars.length + " Soles)") : star,
        star: star,
        galaxyId: "milkyway",
        sector: sector,
        dist: distLy,
        starType: starType,
        spectral: mMeta ? (mMeta.stars.map(function (st) { return st.type; }).join("+") + " · Sistema múltiple") : (spectralByType[starType] || "Estrella tipo " + starType),
        binaryMode: mMeta ? mMeta.binaryMode : "single",
        stars: mMeta ? mMeta.stars : [{ name: star, type: starType, spectral: spectralByType[starType], relRadius: 1.0, role: "primary", skySize: defaultSkySize, skyPos: [0.38, 0.34, -0.86] }],
        hasDebrisDisk: star === "Tau Ceti",
        confirmed: true,
        galPos: computeGalacticPos(star, distLy, idx),
        desc: mMeta
          ? mMeta.extraDesc
          : ("Sistema estelar real en la Vía Láctea a " + distLy + " años luz de la Tierra (" + (spectralByType[starType] || starType) + ")."),
        planets: []
      };
      SYSTEMS.push(sys);
      systemById[sys.id] = sys;
      systemByStar[star] = sys;
    }
    sys.planets.push(makePlanetObj({
      name: pName, star: star, systemId: sys.id, galaxyId: "milkyway",
      dist: distLy, radius: rad, mass: mass, flux: flux, period: period,
      year: year, method: method, starType: starType, status: status, habitable: true
    }));
  });

  // Planetas compañeros conocidos sin duplicar
  Object.keys(RAW_COMPANIONS).forEach(function (star) {
    var sys = systemByStar[star];
    if (!sys) return;
    var refHz = sys.planets[0];
    RAW_COMPANIONS[star].forEach(function (c) {
      var cName = c[0], cPeriod = c[1], cRad = c[2], cFlag = c[3];
      if (sys.planets.some(function (p) { return p.name === cName; })) return;
      var fluxC = refHz ? Math.min(30, Math.max(0.02, refHz.flux * Math.pow(refHz.period / cPeriod, 4 / 3))) : 1.0;
      sys.planets.push(makePlanetObj({
        name: cName, star: star, systemId: sys.id, galaxyId: "milkyway",
        dist: sys.dist, radius: cRad || 1.25, mass: null, flux: fluxC, period: cPeriod,
        year: refHz ? refHz.year : 2018, method: refHz ? refHz.method : "Tránsito",
        starType: sys.starType, status: cFlag === "cand" ? "cand" : "conf", habitable: false
      }));
    });
  });

  // G) SISTEMAS DE FRONTERA EXPLORATORIA EN LAS OTRAS 5 GALAXIAS DEL GRUPO LOCAL
  var FRONTIER_SYSTEMS = [
    {
      id: "andromeda-pa99", name: "Sector PA-99-N2", star: "Estrella PA-99 (M31)", galaxyId: "andromeda",
      sector: "Brazo Norte · Andrómeda", dist: 2540000, starType: "G", spectral: "Enana amarilla G · Microlente",
      binaryMode: "single",
      stars: [{ name: "PA-99 (M31)", type: "G", spectral: "Enana amarilla G", relRadius: 1.0, role: "primary", skySize: 0.62, skyPos: [0.40, 0.36, -0.84] }],
      galPos: [26, 1.4, -18], desc: "Región del evento de microlente gravitatoria PA-99-N2 en Andrómeda, primer candidato extragaláctico estudiado. Sector de frontera exploratoria.",
      planets: [
        { name: "Andrómeda Prime (PA-99 b)", radius: 1.32, mass: 2.1, flux: 0.92, period: 310, habitable: true, hasMoon: true, status: "frontier", desc: "Mundo oceánico templado en el brazo espiral exterior de Andrómeda, con una gran luna y el núcleo de M31 visible en el cielo." },
        { name: "Velo de M31 c", radius: 3.4, mass: 120, flux: 0.08, period: 1840, habitable: false, gasGiant: true, hasRings: true, status: "frontier" }
      ]
    },
    {
      id: "andromeda-aurelia", name: "Aurelia M31", star: "Aurelia Mayor", galaxyId: "andromeda",
      sector: "Disco Central · Andrómeda", dist: 2538000, starType: "K", spectral: "Enana naranja K1 V · Frontera",
      binaryMode: "single",
      stars: [{ name: "Aurelia Mayor", type: "K", spectral: "Enana naranja K1 V", relRadius: 0.85, role: "primary", skySize: 0.78, skyPos: [0.36, 0.34, -0.87] }],
      galPos: [-32, -1.8, 22], desc: "Sistema naranja de larga vida en el disco de Andrómeda con anillos de hielo y super-Tierras templadas.",
      planets: [
        { name: "Aurelia-IV", radius: 1.48, mass: 2.9, flux: 0.74, period: 142, habitable: true, hasRings: true, status: "frontier", desc: "Super-Tierra anillada: desde sus océanos los arcos helados de su anillo cruzan el cielo naranja." },
        { name: "Aurelia-V", radius: 0.96, mass: 0.88, flux: 0.41, period: 295, habitable: true, status: "frontier" }
      ]
    },
    {
      id: "andromeda-kronos", name: "Binaria M32-Alpha (2 Soles)", star: "Binaria M32-Alpha", galaxyId: "andromeda",
      sector: "Satélite M32 · Andrómeda", dist: 2490000, starType: "G", spectral: "Binaria cercana G2 V + K3 V (2 soles)",
      binaryMode: "close",
      stars: [
        { name: "M32-Alpha A", type: "G", spectral: "Estrella amarilla G2 V", relRadius: 1.0, role: "close_1", skySize: 0.72, skyPos: [0.28, 0.36, -0.89] },
        { name: "M32-Alpha B", type: "K", spectral: "Estrella naranja K3 V", relRadius: 0.76, role: "close_2", skySize: 0.54, skyPos: [0.43, 0.31, -0.84] }
      ],
      hasDebrisDisk: true,
      galPos: [26, 6.2, 14], desc: "Sistema binario cercano (sol amarillo + sol naranja) en la galaxia satélite M32, rodeado por un cinturón de escombros y orbitado por un único mundo habitable: Solis-M32 b.",
      planets: [
        { name: "Solis-M32 b", radius: 1.15, mass: 1.4, flux: 1.04, period: 240, habitable: true, hasMoon: true, status: "frontier", desc: "Único planeta habitable orbitando el par binario M32-Alpha: en su cielo lucen ambos soles —amarillo y naranja— junto con el disco gigante de Andrómeda." }
      ]
    },
    {
      id: "triangulum-ngc604", name: "Nebulosa NGC 604", star: "Cúmulo NGC 604-A", galaxyId: "triangulum",
      sector: "Super-Nebulosa · Triángulo", dist: 2730000, starType: "G", spectral: "Estrella joven G0 · Frontera",
      binaryMode: "single", hasDebrisDisk: true,
      stars: [{ name: "NGC 604-A", type: "G", spectral: "Estrella joven G0 V", relRadius: 1.05, role: "primary", skySize: 0.65, skyPos: [0.42, 0.38, -0.82] }],
      galPos: [20, 1.0, 16], desc: "Junto a la mayor guardería estelar del Grupo Local (NGC 604), donde cielos con filamentos rosados y turquesas iluminan mundos jóvenes.",
      planets: [
        { name: "Triangulum-e", radius: 1.24, mass: 1.8, flux: 0.85, period: 198, habitable: true, status: "frontier" },
        { name: "Triangulum-g", radius: 2.9, mass: 18, flux: 0.14, period: 890, habitable: false, gasGiant: true, hasRings: true, status: "frontier" }
      ]
    },
    {
      id: "triangulum-cygnus", name: "Espiral M33-Sur", star: "M33-K7", galaxyId: "triangulum",
      sector: "Brazo Sur · Triángulo", dist: 2735000, starType: "K", spectral: "Enana naranja K4 V · Frontera",
      binaryMode: "single",
      stars: [{ name: "M33-K7", type: "K", spectral: "Enana naranja K4 V", relRadius: 0.78, role: "primary", skySize: 0.82, skyPos: [0.38, 0.33, -0.86] }],
      galPos: [-24, -1.2, -18], desc: "Sistema sereno en el brazo sur de la Galaxia del Triángulo con vista directa al disco gigante de Andrómeda.",
      planets: [
        { name: "Veridia M33", radius: 1.09, mass: 1.22, flux: 0.96, period: 164, habitable: true, status: "frontier" }
      ]
    },
    {
      id: "lmc-tarantula", name: "Borde de la Tarántula", star: "Doradus-30 West", galaxyId: "lmc",
      sector: "Nebulosa Tarántula · LMC", dist: 163000, starType: "K", spectral: "Binaria K0 V + M2 V · Frontera",
      binaryMode: "close", hasDebrisDisk: true,
      stars: [
        { name: "Doradus-30 A", type: "K", spectral: "Estrella naranja K0 V", relRadius: 0.88, role: "close_1", skySize: 0.72, skyPos: [0.31, 0.35, -0.88] },
        { name: "Doradus-30 B", type: "M", spectral: "Enana roja M2 V", relRadius: 0.54, role: "close_2", skySize: 0.48, skyPos: [0.46, 0.29, -0.84] }
      ],
      galPos: [14, 1.2, -12], desc: "Sistema binario a las afueras de la Nebulosa de la Tarántula en la Gran Nube de Magallanes, iluminado por dos soles y el resplandor de la gran nebulosa.",
      planets: [
        { name: "Magallanes-I", radius: 1.38, mass: 2.3, flux: 0.78, period: 155, habitable: true, status: "frontier", desc: "Mundo templado bañado por luz naranja-rojiza doble bajo las nubes estelares de la Tarántula y la Vía Láctea." },
        { name: "Doradus-II", radius: 3.2, mass: 68, flux: 0.12, period: 1120, habitable: false, gasGiant: true, hasRings: true, status: "frontier" }
      ]
    },
    {
      id: "lmc-aurora", name: "Barra de Magallanes", star: "Nube-Alpha", galaxyId: "lmc",
      sector: "Barra Central · LMC", dist: 162500, starType: "M", spectral: "Enana roja M1 V · Frontera",
      binaryMode: "single",
      stars: [{ name: "Nube-Alpha", type: "M", spectral: "Enana roja M1 V", relRadius: 0.55, role: "primary", skySize: 1.25, skyPos: [0.36, 0.31, -0.88] }],
      galPos: [-16, -0.8, 14], desc: "Estrella longeva en la barra central de la Gran Nube, con vista completa al disco de la Vía Láctea cruzando el cielo nocturno.",
      planets: [
        { name: "Australis b", radius: 1.05, mass: 1.12, flux: 0.68, period: 22.4, habitable: true, status: "frontier" }
      ]
    },
    {
      id: "smc-bridge", name: "Puente Magallánico", star: "Tucana-Bridge", galaxyId: "smc",
      sector: "Puente de Gas · SMC", dist: 200000, starType: "K", spectral: "Enana naranja K3 V · Frontera",
      binaryMode: "single",
      stars: [{ name: "Tucana-Bridge", type: "K", spectral: "Enana naranja K3 V", relRadius: 0.80, role: "primary", skySize: 0.78, skyPos: [0.39, 0.34, -0.86] }],
      galPos: [12, 0.8, 12], desc: "Estrella nacida en el Puente Magallánico que une ambas Nubes de Magallanes frente a la Vía Láctea.",
      planets: [
        { name: "Puente-IV", radius: 1.21, mass: 1.65, flux: 0.81, period: 132, habitable: true, status: "frontier" }
      ]
    },
    {
      id: "sgr-stream", name: "Corriente de Sagitario", star: "Sgr-M54 Halo", galaxyId: "sagittarius",
      sector: "Corriente de Marea · Sagitario", dist: 70000, starType: "K", spectral: "Estrella antigua K2 V · Frontera",
      binaryMode: "single",
      stars: [{ name: "Sgr-M54 Halo", type: "K", spectral: "Estrella antigua K2 V", relRadius: 0.82, role: "primary", skySize: 0.76, skyPos: [0.35, 0.32, -0.88] }],
      galPos: [8, 1.5, -10], desc: "Estrella antiquísima sobrevolando el polo galáctico de la Vía Láctea: desde su planeta toda nuestra galaxia espiral brilla en el cielo.",
      planets: [
        { name: "Mirador de Sagitario b", radius: 1.14, mass: 1.35, flux: 0.72, period: 148, habitable: true, status: "frontier", desc: "Desde su superficie podrás alzar la vista y ver el disco espiral entero de la Vía Láctea colgando en el firmamento." }
      ]
    }
  ];

  FRONTIER_SYSTEMS.forEach(function (fs) {
    var sys = {
      id: fs.id,
      name: fs.name,
      star: fs.star,
      galaxyId: fs.galaxyId,
      sector: fs.sector,
      dist: fs.dist,
      starType: fs.starType,
      spectral: fs.spectral,
      binaryMode: fs.binaryMode || "single",
      stars: fs.stars,
      hasDebrisDisk: !!fs.hasDebrisDisk,
      confirmed: false,
      galPos: fs.galPos,
      desc: fs.desc,
      planets: []
    };
    fs.planets.forEach(function (fp) {
      fp.star = sys.star; fp.systemId = sys.id; fp.galaxyId = sys.galaxyId;
      fp.dist = sys.dist; fp.starType = sys.starType; fp.year = 2026;
      fp.method = "Exploración Horizonte-I";
      sys.planets.push(makePlanetObj(fp));
    });
    SYSTEMS.push(sys);
    systemById[sys.id] = sys;
    systemByStar[sys.star] = sys;
  });

  // Ordenar planetas dentro de cada sistema por periodo orbital y asignar flag rápido `binary`
  SYSTEMS.forEach(function (sys) {
    sys.binary = sys.stars && sys.stars.length > 1;
    sys.planets.sort(function (a, b) { return a.period - b.period; });
    sys.habitableCount = sys.planets.filter(function (p) { return p.habitable; }).length;
  });

  function norm(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  }

  function findPlanet(query) {
    if (!query) return null;
    var q = norm(query);
    for (var i = 0; i < ALL_PLANETS.length; i++) {
      if (norm(ALL_PLANETS[i].name) === q || norm(ALL_PLANETS[i].id) === q) return ALL_PLANETS[i];
    }
    for (var j = 0; j < ALL_PLANETS.length; j++) {
      if (norm(ALL_PLANETS[j].name).indexOf(q) >= 0) return ALL_PLANETS[j];
    }
    return null;
  }

  function findSystem(query) {
    if (!query) return null;
    var q = norm(query);
    if (systemById[q]) return systemById[q];
    for (var i = 0; i < SYSTEMS.length; i++) {
      if (norm(SYSTEMS[i].id) === q || norm(SYSTEMS[i].name) === q || norm(SYSTEMS[i].star) === q) return SYSTEMS[i];
    }
    for (var j = 0; j < SYSTEMS.length; j++) {
      if (norm(SYSTEMS[j].name).indexOf(q) >= 0 || norm(SYSTEMS[j].star).indexOf(q) >= 0) return SYSTEMS[j];
    }
    return null;
  }

  function findGalaxy(id) {
    for (var i = 0; i < GALAXIES.length; i++) {
      if (GALAXIES[i].id === id) return GALAXIES[i];
    }
    return GALAXIES[0];
  }

  window.UniverseData = {
    GALAXIES: GALAXIES,
    SYSTEMS: SYSTEMS,
    PLANETS: ALL_PLANETS,
    findPlanet: findPlanet,
    findSystem: findSystem,
    findGalaxy: findGalaxy,
    systemsInGalaxy: function (galId) {
      return SYSTEMS.filter(function (s) { return s.galaxyId === galId; });
    },
    hashStr: hashStr,
    norm: norm
  };
})();
