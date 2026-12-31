/* ===== MAPAS CIRCULARES: MUNDOS ORGÁNICOS Y CIUDAD UTOPÍA SOLARPUNK ===== */
(function () {
  "use strict";

  window.CircularMapBlueprints = window.CircularMapBlueprints || {};
  window.CircularMapBlueprints.planets = window.CircularMapBlueprints.planets || {};

  // ---------------------------------------------------------------------------
  // 1. TRAPPIST-1 e — Vórtice Orgánico, Bahía Turquesa y Ciudadela Dorada
  // ---------------------------------------------------------------------------
  var trappist1e = {
    id: "trappist-1-e",
    name: "TRAPPIST-1 e",
    biome: "Vórtice Orgánico · Bahía Turquesa y Ciudadela Dorada",
    radiusM: 60,
    bgColor: "#0b162c",
    terrainColor: "#4e6d36",
    waterColor: "#189ba8",
    accentColor: "#f4c462",
    zones: [
      { id: "sky-vortex", name: "Vórtice Espiral Celeste", x: 2, z: -32, r: 28, color: "#93c5fd" },
      { id: "turquoise-bay", name: "Bahía Turquesa", x: 5, z: -18, r: 30, color: "#22d3ee" },
      { id: "golden-citadel", name: "Ciudadela Dorada", x: 24, z: -18, r: 15, color: "#f4c462" },
      { id: "umbrella-jungle", name: "Selva de Árboles Paraguas", x: -21, z: 1, r: 16, color: "#5e8f3a" }
    ],
    features: [
      // Bahía Turquesa principal
      {
        kind: "water",
        shape: "circle",
        x: 5,
        z: -18,
        r: 31,
        color: "#148394",
        stroke: "#5eead4",
        lineWidth: 1.4,
        alpha: 0.72,
        label: "Bahía Turquesa"
      },
      // Espirales del Vórtice Celeste (proyección atmosférica sobre la bahía)
      {
        kind: "vortex",
        shape: "ring",
        x: 2,
        z: -32,
        r: 26,
        color: "rgba(147, 197, 253, 0.22)",
        stroke: "#7dd3fc",
        lineWidth: 1.2,
        dashed: true
      },
      {
        kind: "vortex",
        shape: "ring",
        x: 2,
        z: -32,
        r: 17,
        color: "rgba(224, 242, 254, 0.28)",
        stroke: "#bae6fd",
        lineWidth: 1.2
      },
      {
        kind: "vortex",
        shape: "ring",
        x: 2,
        z: -32,
        r: 8.5,
        color: "rgba(255, 243, 216, 0.36)",
        stroke: "#fde68a",
        lineWidth: 1.5
      },
      // 3 brazos espirales del vórtice
      {
        kind: "vortex-arm",
        shape: "river",
        points: [
          [2, -32], [8, -29], [14, -22], [10, -13], [-2, -11], [-14, -18]
        ],
        w: 2.2,
        color: "rgba(224, 242, 254, 0.45)"
      },
      {
        kind: "vortex-arm",
        shape: "river",
        points: [
          [2, -32], [-4, -36], [-12, -33], [-16, -24], [-9, -15], [3, -13]
        ],
        w: 2.2,
        color: "rgba(147, 197, 253, 0.42)"
      },
      {
        kind: "vortex-arm",
        shape: "river",
        points: [
          [2, -32], [5, -39], [13, -43], [21, -37], [20, -27], [12, -21]
        ],
        w: 2.0,
        color: "rgba(253, 230, 138, 0.38)"
      },
      // Acantilados de la Ciudadela Dorada (Este)
      { kind: "terrain", shape: "circle", x: 24, z: -18, r: 12.5, color: "#7b5c3d", stroke: "#c99a67", lineWidth: 1.2 },
      { kind: "terrain", shape: "circle", x: 31.5, z: -21.5, r: 9.8, color: "#6d5036" },
      { kind: "terrain", shape: "circle", x: 16.8, z: -15.2, r: 8.0, color: "#74583c" },
      { kind: "terrain", shape: "circle", x: 27.5, z: -10.5, r: 6.8, color: "#6c5238" },
      { kind: "terrain", shape: "circle", x: 35.5, z: -25.5, r: 8.5, color: "#5f4934" },
      // Acueductos curvos y puente aéreo de la Ciudadela
      {
        kind: "canal",
        shape: "river",
        points: [[13.5, -19.5], [20.8, -12.6], [29.2, -9.8]],
        w: 1.6,
        color: "#e6c382"
      },
      {
        kind: "bridge",
        shape: "river",
        points: [[20.2, -17.2], [25.8, -16.5], [30.4, -20.8]],
        w: 1.2,
        color: "#ffd27d"
      },
      // 4 Cascadas de la Ciudadela hacia la bahía
      { kind: "waterfall", shape: "circle", x: 14.8, z: -10.8, r: 2.2, color: "#e6fbff", stroke: "#38bdf8", lineWidth: 1.2 },
      { kind: "waterfall", shape: "circle", x: 20.0, z: -8.6, r: 2.0, color: "#e6fbff", stroke: "#38bdf8", lineWidth: 1.2 },
      { kind: "waterfall", shape: "circle", x: 10.6, z: -18.5, r: 1.9, color: "#e6fbff", stroke: "#38bdf8", lineWidth: 1.2 },
      { kind: "waterfall", shape: "circle", x: 26.2, z: -7.2, r: 1.8, color: "#e6fbff", stroke: "#38bdf8", lineWidth: 1.2 },
      // Cúpulas doradas principales de la Ciudadela
      { kind: "monument", shape: "circle", x: 25.5, z: -19.0, r: 3.1, color: "#f4c462", stroke: "#fff3c4", lineWidth: 1.4, label: "Palacio Dorado" },
      { kind: "monument", shape: "circle", x: 30.2, z: -21.2, r: 2.4, color: "#f4c462" },
      { kind: "monument", shape: "circle", x: 20.8, z: -16.6, r: 2.0, color: "#f4c462" },
      { kind: "monument", shape: "circle", x: 28.0, z: -15.5, r: 1.6, color: "#ffd27d" },
      { kind: "monument", shape: "circle", x: 17.5, z: -14.6, r: 1.8, color: "#f4c462" },
      // Acantilado remoto y cascada Noroeste
      { kind: "terrain", shape: "circle", x: -15, z: -26, r: 10.5, color: "#4d6b3b", stroke: "#6f5a40", lineWidth: 1.2 },
      { kind: "waterfall", shape: "circle", x: -11.2, z: -18.8, r: 2.6, color: "#e6fbff", stroke: "#38bdf8", lineWidth: 1.2 },
      // Arcos marinos naturales en la bahía norte
      { kind: "landmark", shape: "rect", x: 3.5, z: -31, w: 10.5, d: 2.8, rot: 0.22, color: "#8a6a4f", stroke: "#d4b483", lineWidth: 1.1, label: "Arco Marino" },
      { kind: "landmark", shape: "rect", x: -5.5, z: -34, w: 8.2, d: 2.4, rot: -0.35, color: "#8a6a4f", stroke: "#d4b483", lineWidth: 1.1 },
      // Colinas selváticas occidentales y pradera bioluminiscente
      { kind: "terrain", shape: "circle", x: -16, z: 10, r: 14.5, color: "#4f6d32" },
      { kind: "terrain", shape: "circle", x: -24, z: -2, r: 12.5, color: "#476630" },
      { kind: "terrain", shape: "circle", x: -7, z: 12, r: 10.5, color: "#608338" },
      { kind: "terrain", shape: "circle", x: -26, z: -15, r: 11.0, color: "#466330" },
      // 6 Árboles paraguas gigantes
      { kind: "flora", shape: "circle", x: -23, z: -2, r: 5.8, color: "#2f6e36", stroke: "#91ba44", lineWidth: 1.2, label: "Árboles Paraguas" },
      { kind: "flora", shape: "circle", x: -27, z: 7, r: 6.4, color: "#2f6e36", stroke: "#91ba44", lineWidth: 1.2 },
      { kind: "flora", shape: "circle", x: -19, z: -11, r: 4.8, color: "#357838", stroke: "#72a33a", lineWidth: 1.0 },
      { kind: "flora", shape: "circle", x: -25, z: -13, r: 5.2, color: "#2b6432", stroke: "#72a33a", lineWidth: 1.0 },
      { kind: "flora", shape: "circle", x: -15, z: -18, r: 4.2, color: "#2f6e36" },
      { kind: "flora", shape: "circle", x: -20, z: 14, r: 5.0, color: "#357838", stroke: "#91ba44", lineWidth: 1.0 },
      // Barcos del puerto en la bahía
      { kind: "vessel", shape: "circle", x: 14, z: -7.5, r: 1.1, color: "#f6e6c8" },
      { kind: "vessel", shape: "circle", x: 18, z: -5.5, r: 1.0, color: "#f6e6c8" },
      { kind: "vessel", shape: "circle", x: 11.5, z: -10.5, r: 1.0, color: "#f6e6c8" },
      { kind: "vessel", shape: "circle", x: 16.5, z: -12.5, r: 0.9, color: "#f6e6c8" },
      { kind: "vessel", shape: "circle", x: 21.5, z: -6.2, r: 0.9, color: "#f6e6c8" }
    ]
  };

  // ---------------------------------------------------------------------------
  // 2. SGR A* OCEANUS — Mundo Hueco (Sol Interno, Anillos, Islas Flotantes y Cristales)
  // ---------------------------------------------------------------------------
  var sgrOceanus = {
    id: "sgr-oceanus",
    name: "Sgr A* Oceanus",
    biome: "Mundo Hueco · Sol Interno, Islas Flotantes y Bóveda de Cristales",
    radiusM: 65,
    bgColor: "#081b2e",
    terrainColor: "#2f6e44",
    waterColor: "#1496b8",
    accentColor: "#ffd57a",
    zones: [
      { id: "inner-sun", name: "Sol Interno Radiante", x: 0, z: 0, r: 12, color: "#ffb84d" },
      { id: "hollow-ocean", name: "Océano Turquesa Subterráneo", x: 0, z: 0, r: 52, color: "#0e7490" },
      { id: "crystal-ring", name: "Anillo de Cristales Bioluminiscentes", x: 0, z: 0, r: 46, color: "#b666ff" },
      { id: "vault-arch", name: "Bóveda Cavernosa", x: 0, z: -26, r: 56, color: "#4b4239" }
    ],
    features: [
      // Océano turquesa interior completo
      {
        kind: "water",
        shape: "circle",
        x: 0,
        z: 0,
        r: 56,
        color: "#0c5c75",
        stroke: "#22d3ee",
        lineWidth: 1.5,
        alpha: 0.78,
        label: "Océano Interior"
      },
      // Anillos de la caverna hueca y bóveda
      {
        kind: "ring",
        shape: "ring",
        x: 0,
        z: 0,
        r: 52,
        color: "rgba(75, 66, 57, 0.25)",
        stroke: "#6b5d50",
        lineWidth: 2.2
      },
      {
        kind: "ring",
        shape: "ring",
        x: 0,
        z: 0,
        r: 45,
        color: "rgba(56, 232, 255, 0.08)",
        stroke: "#38e8ff",
        lineWidth: 1.0,
        dashed: true
      },
      // Arco principal de la bóveda cavernosa y costilla secundaria
      {
        kind: "vault",
        shape: "river",
        points: [[-56, -16], [-48, -24], [-28, -30], [0, -32], [28, -28], [48, -20], [56, -12]],
        w: 5.5,
        color: "rgba(75, 66, 57, 0.75)",
        label: "Gran Arco de Bóveda"
      },
      {
        kind: "vault",
        shape: "river",
        points: [[-52, 18], [-46, 6], [-24, -14], [6, -26], [36, -8], [52, 14], [55, 24]],
        w: 3.8,
        color: "rgba(45, 50, 56, 0.68)"
      },
      // 4 Pilares rocosos de la bóveda
      { kind: "terrain", shape: "circle", x: -55, z: -15, r: 7.5, color: "#2d3238", stroke: "#4b4239", lineWidth: 1.2 },
      { kind: "terrain", shape: "circle", x: 55, z: -12, r: 7.2, color: "#2d3238", stroke: "#4b4239", lineWidth: 1.2 },
      { kind: "terrain", shape: "circle", x: -52, z: 18, r: 6.5, color: "#2d3238", stroke: "#4b4239", lineWidth: 1.2 },
      { kind: "terrain", shape: "circle", x: 54, z: 22, r: 6.8, color: "#2d3238", stroke: "#4b4239", lineWidth: 1.2 },
      // Anillos orbitales y núcleo del Sol Interno
      {
        kind: "sun-halo",
        shape: "ring",
        x: 0,
        z: 0,
        r: 13.5,
        color: "rgba(255, 140, 43, 0.16)",
        stroke: "#ff9b42",
        lineWidth: 1.0,
        dashed: true
      },
      {
        kind: "sun-orbit",
        shape: "ring",
        x: 0,
        z: 0,
        r: 7.8,
        color: "rgba(255, 210, 125, 0.22)",
        stroke: "#ffd27d",
        lineWidth: 1.2
      },
      {
        kind: "sun",
        shape: "circle",
        x: 0,
        z: 0,
        r: 4.5,
        color: "#ffd57a",
        stroke: "#fffbeb",
        lineWidth: 1.8,
        label: "Sol Interno"
      },
      // Puentes colgantes entre las islas flotantes
      { kind: "bridge", shape: "river", points: [[-23, -13], [3, -24]], w: 1.1, color: "#d9b36c" },
      { kind: "bridge", shape: "river", points: [[3, -24], [24, -11]], w: 1.1, color: "#d9b36c" },
      { kind: "bridge", shape: "river", points: [[-23, -13], [-29, 12]], w: 1.1, color: "#d9b36c" },
      { kind: "bridge", shape: "river", points: [[24, -11], [28, 13]], w: 1.1, color: "#d9b36c" },
      // 6 Islas selváticas flotantes con manantiales y mini-palacios dorados
      { kind: "island", shape: "circle", x: -23, z: -13, r: 8.8, color: "#2f6e44", stroke: "#ffd57a", lineWidth: 1.3, label: "Isla Palacio NO" },
      { kind: "monument", shape: "circle", x: -23, z: -13, r: 2.6, color: "#ffd57a" },
      { kind: "island", shape: "circle", x: 24, z: -11, r: 8.4, color: "#2f6e44", stroke: "#ffd57a", lineWidth: 1.3, label: "Isla Palacio NE" },
      { kind: "monument", shape: "circle", x: 24, z: -11, r: 2.4, color: "#ffd57a" },
      { kind: "island", shape: "circle", x: -29, z: 12, r: 7.4, color: "#3f8f53", stroke: "#d9b36c", lineWidth: 1.1 },
      { kind: "monument", shape: "circle", x: -29, z: 12, r: 1.9, color: "#ffd57a" },
      { kind: "island", shape: "circle", x: 28, z: 13, r: 7.8, color: "#3f8f53", stroke: "#d9b36c", lineWidth: 1.1 },
      { kind: "monument", shape: "circle", x: 28, z: 13, r: 2.0, color: "#ffd57a" },
      { kind: "island", shape: "circle", x: -13, z: 25, r: 6.2, color: "#2f6e44", stroke: "#3ee8ff", lineWidth: 1.2, label: "Isla Manantial" },
      { kind: "water", shape: "circle", x: -13, z: 25, r: 2.0, color: "#3ee8ff" },
      { kind: "island", shape: "circle", x: 3, z: -24, r: 7.2, color: "#2f6e44", stroke: "#ffd57a", lineWidth: 1.2 },
      { kind: "monument", shape: "circle", x: 3, z: -24, r: 2.1, color: "#ffd57a" },
      // 3 Terrazas de Ciudad Dorada junto al agua (r: 34..36)
      { kind: "platform", shape: "circle", x: 28.5, z: 20.3, r: 5.5, color: "#d9b36c", stroke: "#ffe4a3", lineWidth: 1.3, label: "Terraza Dorada E" },
      { kind: "platform", shape: "circle", x: -17.8, z: 29.0, r: 5.0, color: "#d9b36c", stroke: "#ffe4a3", lineWidth: 1.3, label: "Terraza Dorada SO" },
      { kind: "platform", shape: "circle", x: -30.1, z: -19.7, r: 5.2, color: "#d9b36c", stroke: "#ffe4a3", lineWidth: 1.3, label: "Terraza Dorada NO" },
      // 8 Cúmulos de Cristales Bioluminiscentes en el anillo exterior (r: 42..48)
      { kind: "crystal", shape: "circle", x: 42.6, z: 10.9, r: 3.2, color: "#b666ff", stroke: "#e9d5ff", lineWidth: 1.1 },
      { kind: "crystal", shape: "circle", x: 27.3, z: 38.2, r: 3.2, color: "#38e8ff", stroke: "#cffafe", lineWidth: 1.1 },
      { kind: "crystal", shape: "circle", x: -6.2, z: 41.5, r: 3.2, color: "#a855f7", stroke: "#38e8ff", lineWidth: 1.1 },
      { kind: "crystal", shape: "circle", x: -36.3, z: 28.3, r: 3.2, color: "#b666ff", stroke: "#e9d5ff", lineWidth: 1.1 },
      { kind: "crystal", shape: "circle", x: -44.7, z: -4.9, r: 3.2, color: "#38e8ff", stroke: "#cffafe", lineWidth: 1.1 },
      { kind: "crystal", shape: "circle", x: -30.6, z: -36.9, r: 3.2, color: "#a855f7", stroke: "#38e8ff", lineWidth: 1.1 },
      { kind: "crystal", shape: "circle", x: 4.6, z: -42.8, r: 3.2, color: "#b666ff", stroke: "#e9d5ff", lineWidth: 1.1 },
      { kind: "crystal", shape: "circle", x: 35.1, z: -29.7, r: 3.2, color: "#38e8ff", stroke: "#cffafe", lineWidth: 1.1 }
    ]
  };

  // ---------------------------------------------------------------------------
  // 3. GLIESE 667 C c — Ciudad Utopía Solarpunk (Distritos, Canales y Plataformas)
  // ---------------------------------------------------------------------------
  var gliese667cc = {
    id: "gliese-667-c-c",
    name: "Gliese 667 C c · Ciudad Utopía",
    biome: "Ciudad Utopía Solarpunk · Valle del Terminador (3 Soles)",
    radiusM: 65,
    bgColor: "#122e38",
    terrainColor: "#4b943a",
    waterColor: "#25b8c8",
    accentColor: "#f0c25e",
    zones: [
      { id: "canal-valle", name: "Río Turquesa y Laguna Oeste", x: -7, z: 2, r: 24, color: "#3ad5cf" },
      { id: "distrito-domos", name: "Distrito de Biodomos Geodésicos", x: -2, z: 6, r: 16, color: "#b2e2f2" },
      { id: "distrito-agujas", name: "Horizonte de Agujas y Skybridges", x: 3, z: -35, r: 18, color: "#d8e6f0" },
      { id: "ciudadela-nubes", name: "Ciudadela Blanca y Ascensor Espacial", x: 18, z: -46, r: 14, color: "#f0c25e" },
      { id: "ladera-terrazas", name: "Terrazas Solarpunk Este", x: 21, z: 7, r: 14, color: "#7cb342" }
    ],
    features: [
      // Acantilados occidentales de cascadas (-X) y colinas orientales (+X / -Z)
      { kind: "terrain", shape: "circle", x: -31, z: -2, r: 12.5, color: "#3e8234", stroke: "#4c5450", lineWidth: 1.4 },
      { kind: "terrain", shape: "circle", x: -29, z: 12, r: 10.5, color: "#3e8234", stroke: "#4c5450", lineWidth: 1.3 },
      { kind: "terrain", shape: "circle", x: -26, z: -18, r: 13.5, color: "#3e8234", stroke: "#4c5450", lineWidth: 1.4 },
      { kind: "terrain", shape: "circle", x: -19, z: 22, r: 9.2, color: "#4b943a" },
      { kind: "terrain", shape: "circle", x: 24, z: 6, r: 13.5, color: "#5aa444" },
      { kind: "terrain", shape: "circle", x: 28, z: -12, r: 14.0, color: "#4b943a" },
      { kind: "terrain", shape: "circle", x: 16, z: 20, r: 11.5, color: "#5aa444" },
      { kind: "terrain", shape: "circle", x: 4, z: -54, r: 22.0, color: "#354038" },
      // Laguna turquesa bajo los acantilados de cascadas
      {
        kind: "water",
        shape: "circle",
        x: -18.5,
        z: 7.5,
        r: 11.5,
        color: "#22b8c8",
        stroke: "#cff8ff",
        lineWidth: 1.3,
        label: "Laguna Oeste"
      },
      // Canal / Río Turquesa serpenteante (de Sur a Norte)
      {
        kind: "river",
        shape: "river",
        points: [[-12, 28], [-5, 17], [-10, 5], [-3, -7], [-9, -20], [2, -34], [8, -44]],
        w: 9.5,
        color: "#1ea8b8",
        stroke: "#7ef9ff",
        label: "Río Turquesa"
      },
      // 5 Cascadas de los acantilados occidentales
      { kind: "waterfall", shape: "circle", x: -20.8, z: -1.5, r: 2.1, color: "#e8fbff", stroke: "#52d6e0", lineWidth: 1.2 },
      { kind: "waterfall", shape: "circle", x: -19.6, z: 2.2, r: 1.8, color: "#e8fbff", stroke: "#52d6e0", lineWidth: 1.1 },
      { kind: "waterfall", shape: "circle", x: -19.8, z: 11.4, r: 2.0, color: "#e8fbff", stroke: "#52d6e0", lineWidth: 1.2 },
      { kind: "waterfall", shape: "circle", x: -17.2, z: 16.5, r: 1.8, color: "#e8fbff", stroke: "#52d6e0", lineWidth: 1.1 },
      { kind: "waterfall", shape: "circle", x: -15.4, z: 19.2, r: 1.6, color: "#e8fbff", stroke: "#52d6e0", lineWidth: 1.0 },
      // 3 Puentes ecológicos arqueados sobre el río
      { kind: "bridge", shape: "river", points: [[-12.5, 15.2], [3.5, 13.8]], w: 1.8, color: "#e6eff5" },
      { kind: "bridge", shape: "river", points: [[-13.8, 1.6], [1.8, 2.8]], w: 1.6, color: "#e6eff5" },
      { kind: "bridge", shape: "river", points: [[-12.2, -11.5], [2.8, -10.2]], w: 1.5, color: "#e6eff5" },
      // 3 Paseos / Autovías en terrazas curvas (Ladera Este)
      {
        kind: "road",
        shape: "river",
        points: [[6.5, 21.5], [14.5, 16.5], [21.5, 11.8], [27.5, 4.5], [26.0, -4.5]],
        w: 1.4,
        color: "#dce8ef"
      },
      {
        kind: "road",
        shape: "river",
        points: [[9.5, 17.5], [17.2, 12.5], [23.0, 7.2], [25.2, -0.5]],
        w: 1.2,
        color: "#dce8ef"
      },
      {
        kind: "road",
        shape: "river",
        points: [[12.8, 23.0], [21.5, 17.8], [28.5, 10.5]],
        w: 1.0,
        color: "#dce8ef"
      },
      // 4 Muelles fluviales luminosos
      { kind: "platform", shape: "rect", x: -1.8, z: 12.5, w: 3.2, d: 1.8, rot: 0.3, color: "#d0dce4", stroke: "#6cd0de", lineWidth: 1.1 },
      { kind: "platform", shape: "rect", x: -11.2, z: -2.0, w: 3.2, d: 1.8, rot: -0.4, color: "#d0dce4", stroke: "#6cd0de", lineWidth: 1.1 },
      { kind: "platform", shape: "rect", x: 2.2, z: -8.5, w: 3.2, d: 1.8, rot: 0.5, color: "#d0dce4", stroke: "#6cd0de", lineWidth: 1.1 },
      { kind: "platform", shape: "rect", x: -3.2, z: -22.0, w: 3.2, d: 1.8, rot: -0.2, color: "#d0dce4", stroke: "#6cd0de", lineWidth: 1.1 },
      // 4 Domos Geodésicos de Cristal Transparente
      { kind: "dome", shape: "circle", x: -13.5, z: 7.2, r: 5.5, color: "rgba(178, 226, 242, 0.45)", stroke: "#ffd27d", lineWidth: 1.5, label: "Biodomo Oeste" },
      { kind: "dome", shape: "circle", x: 6.2, z: 4.8, r: 5.2, color: "rgba(178, 226, 242, 0.45)", stroke: "#ffd27d", lineWidth: 1.5, label: "Biodomo Este" },
      { kind: "dome", shape: "circle", x: 18.2, z: -4.2, r: 4.0, color: "rgba(178, 226, 242, 0.42)", stroke: "#eaf4fa", lineWidth: 1.2 },
      { kind: "dome", shape: "circle", x: 23.5, z: -11.2, r: 3.6, color: "rgba(178, 226, 242, 0.42)", stroke: "#eaf4fa", lineWidth: 1.2 },
      // 3 Pabellones luminosos en el borde del acantilado oeste
      { kind: "platform", shape: "circle", x: -23.8, z: -2.2, r: 2.2, color: "#f0c25e", stroke: "#ffffff", lineWidth: 1.0 },
      { kind: "platform", shape: "circle", x: -22.2, z: 11.2, r: 2.0, color: "#f0c25e", stroke: "#ffffff", lineWidth: 1.0 },
      { kind: "platform", shape: "circle", x: -18.4, z: 19.6, r: 1.8, color: "#f0c25e", stroke: "#ffffff", lineWidth: 1.0 },
      // Terrazas de vidrio curvas en la ladera este
      { kind: "platform", shape: "rect", x: 16.5, z: 12.2, w: 6.2, d: 2.6, rot: -0.58, color: "rgba(178, 226, 242, 0.55)", stroke: "#bcccd8", lineWidth: 1.0 },
      { kind: "platform", shape: "rect", x: 21.8, z: 13.8, w: 5.4, d: 2.4, rot: -0.92, color: "rgba(178, 226, 242, 0.55)", stroke: "#bcccd8", lineWidth: 1.0 },
      // Torre Dorada Escalonada (Pagoda) y Torre de Observación Cilíndrica
      { kind: "monument", shape: "circle", x: 15.2, z: -13.5, r: 3.8, color: "#f0c25e", stroke: "#fff4cf", lineWidth: 1.5, label: "Pagoda Dorada" },
      { kind: "monument", shape: "circle", x: 23.5, z: 5.2, r: 3.0, color: "#b8e4f2", stroke: "#ffffff", lineWidth: 1.4, label: "Torre Mirador" },
      // 7 Agujas Aerodinámicas Plateadas + Skybridges en el distrito norte
      { kind: "bridge", shape: "river", points: [[-7.4, -36.8], [-3.5, -34.0], [1.2, -36.5], [5.4, -35.0], [9.2, -37.2], [12.8, -34.5]], w: 0.9, color: "#6cd0de" },
      { kind: "tower", shape: "circle", x: -3.5, z: -34.0, r: 1.7, color: "#dce8ef", stroke: "#6cd0de", lineWidth: 1.0 },
      { kind: "tower", shape: "circle", x: 1.2, z: -36.5, r: 2.0, color: "#dce8ef", stroke: "#6cd0de", lineWidth: 1.1 },
      { kind: "tower", shape: "circle", x: 5.4, z: -35.0, r: 2.4, color: "#f2f7fa", stroke: "#f0c25e", lineWidth: 1.4, label: "Aguja Central" },
      { kind: "tower", shape: "circle", x: 9.2, z: -37.2, r: 1.8, color: "#dce8ef", stroke: "#6cd0de", lineWidth: 1.0 },
      { kind: "tower", shape: "circle", x: 12.8, z: -34.5, r: 1.6, color: "#dce8ef", stroke: "#6cd0de", lineWidth: 1.0 },
      { kind: "tower", shape: "circle", x: -7.4, z: -36.8, r: 1.5, color: "#dce8ef", stroke: "#6cd0de", lineWidth: 1.0 },
      { kind: "tower", shape: "circle", x: 3.0, z: -41.0, r: 1.7, color: "#dce8ef", stroke: "#6cd0de", lineWidth: 1.0 },
      // Ciudadela Blanca sobre las Nubes y Ascensor Espacial
      { kind: "monument", shape: "circle", x: 22.0, z: -42.0, r: 4.8, color: "#f6fbff", stroke: "#f0c25e", lineWidth: 1.5, label: "Ciudadela Nubes" },
      { kind: "monument", shape: "circle", x: 14.5, z: -52.0, r: 3.6, color: "#c2f6ff", stroke: "#ffffff", lineWidth: 1.6, label: "Ascensor Espacial" }
    ]
  };

  window.CircularMapBlueprints.planets["trappist-1-e"] = trappist1e;
  window.CircularMapBlueprints.planets["sgr-oceanus"] = sgrOceanus;
  window.CircularMapBlueprints.planets["sgr-a-oceanus"] = sgrOceanus;
  window.CircularMapBlueprints.planets["gliese-667-c-c"] = gliese667cc;
})();
