/* ===== PLANET_MAPS_SOL: Mapas Circulares de Superficie del Sistema Solar (8 Planetas + 4 Lunas) ===== */
(function () {
  "use strict";

  window.CircularMapBlueprints = window.CircularMapBlueprints || {};
  window.CircularMapBlueprints.planets = window.CircularMapBlueprints.planets || {};

  var planets = window.CircularMapBlueprints.planets;

  function register(primaryId, aliases, spec) {
    planets[primaryId] = spec;
    if (aliases && aliases.length) {
      for (var i = 0; i < aliases.length; i++) {
        planets[aliases[i]] = spec;
      }
    }
  }

  /* ==================== 1. MERCURIO ==================== */
  register("mercurio", ["sol-mercury", "mercury"], {
    id: "mercurio",
    name: "Mercurio",
    biome: "rocky_cratered",
    radiusM: 115,
    bgColor: "#1a1715",
    terrainColor: "#7d756d",
    waterColor: "#4a433e",
    accentColor: "#ffb833",
    features: [
      { kind: "basin", shape: "circle", x: -48, z: -42, r: 34, color: "#5e564f", label: "Cuenca Caloris" },
      { kind: "crater", shape: "ring", x: -48, z: -42, r: 36, color: "#9c938a" },
      { kind: "crater", shape: "circle", x: 56, z: 38, r: 19, color: "#524a44", label: "Cráter Rachmaninoff" },
      { kind: "crater", shape: "circle", x: -64, z: 46, r: 15, color: "#4e4741" },
      { kind: "crater", shape: "circle", x: 44, z: -58, r: 22, color: "#585049" },
      { kind: "canyon", shape: "river", points: [[-82, 14], [-44, 24], [-18, 48], [16, 72]], w: 4, color: "#3b3530", label: "Discovery Rupes" },
      { kind: "landmark", shape: "ring", x: 0, z: 0, r: 21.5, color: "#d99b30", label: "Muralla Heliópolis" },
      { kind: "landmark", shape: "circle", x: 0, z: 0, r: 18, color: "#2b2630", label: "Plaza Heliópolis" },
      { kind: "landmark", shape: "circle", x: 0, z: -16.5, r: 7.4, color: "#ffd86b", label: "Gran Espejo Solar" }
    ]
  });

  /* ==================== 2. VENUS ==================== */
  register("venus", ["sol-venus"], {
    id: "venus",
    name: "Venus",
    biome: "greenhouse_clouds",
    radiusM: 115,
    bgColor: "#3d240b",
    terrainColor: "#c98e3e",
    waterColor: "#9c5c1e",
    accentColor: "#ffd166",
    features: [
      { kind: "band", shape: "rect", x: 0, z: -64, w: 220, d: 28, color: "#b37328", label: "Banda Sulfúrica Norte" },
      { kind: "band", shape: "rect", x: 0, z: 54, w: 220, d: 32, color: "#a66820", label: "Corriente Superrotación" },
      { kind: "storm", shape: "circle", x: -58, z: -18, r: 24, color: "#e6b05c", label: "Vórtice Polar" },
      { kind: "volcano", shape: "circle", x: 66, z: 32, r: 22, color: "#8c4a16", label: "Maxwell Montes" },
      { kind: "landmark", shape: "ring", x: 0, z: 0, r: 28, color: "#9aa6b8", label: "Anillo Orbital" },
      { kind: "landmark", shape: "circle", x: 0, z: 0, r: 10.5, color: "#ffd166", label: "Plataforma Afrodita" },
      { kind: "landmark", shape: "circle", x: -14.5, z: -14.5, r: 5.4, color: "#f5e3be" },
      { kind: "landmark", shape: "circle", x: 14.5, z: -14.5, r: 5.4, color: "#f5e3be" },
      { kind: "landmark", shape: "circle", x: -14.5, z: 14.5, r: 5.4, color: "#f5e3be" },
      { kind: "landmark", shape: "circle", x: 14.5, z: 14.5, r: 5.4, color: "#f5e3be" },
      { kind: "landmark", shape: "circle", x: -46, z: -54, r: 3.5, color: "#38bdf8", label: "Aguja Estratosférica" },
      { kind: "landmark", shape: "circle", x: 52, z: -48, r: 3.5, color: "#38bdf8" }
    ]
  });

  /* ==================== 3. TIERRA ==================== */
  register("tierra", ["sol-earth", "earth"], {
    id: "tierra",
    name: "Tierra",
    biome: "terrestrial_oceanic",
    radiusM: 115,
    bgColor: "#071b33",
    terrainColor: "#368644",
    waterColor: "#1652a4",
    accentColor: "#5eead4",
    features: [
      { kind: "ocean", shape: "circle", x: 0, z: 0, r: 112, color: "#1652a4", label: "Océano Global" },
      { kind: "land", shape: "poly", points: [[-75, -45], [-28, -62], [12, -38], [6, 12], [-42, 24], [-78, -8]], color: "#368644", label: "Continente Boreal" },
      { kind: "land", shape: "poly", points: [[28, -18], [78, -32], [88, 22], [54, 58], [22, 34]], color: "#3e944e", label: "Meseta Oriental" },
      { kind: "land", shape: "poly", points: [[-56, 48], [-12, 42], [4, 78], [-44, 86]], color: "#8c7b56", label: "Cordillera Austral" },
      { kind: "ice_cap", shape: "circle", x: 0, z: -96, r: 24, color: "#e8f4fc", label: "Casquete Ártico" },
      { kind: "ice_cap", shape: "circle", x: 0, z: 98, r: 22, color: "#e8f4fc", label: "Casquete Antártico" },
      { kind: "river", shape: "river", points: [[-58, -32], [-34, -18], [-14, -4], [6, 4]], w: 3.5, color: "#38bdf8", label: "Cuenca Fluvial" },
      { kind: "landmark", shape: "ring", x: 0, z: 0, r: 8, color: "#5eead4", label: "Base Horizonte-I" }
    ]
  });

  /* ==================== 4. MARTE ==================== */
  register("marte", ["sol-mars", "mars"], {
    id: "marte",
    name: "Marte",
    biome: "desert_canyon",
    radiusM: 115,
    bgColor: "#2e1109",
    terrainColor: "#ba5834",
    waterColor: "#0fc4ba",
    accentColor: "#f2b844",
    features: [
      { kind: "volcano", shape: "circle", x: -64, z: -48, r: 26, color: "#8f3b20", label: "Monte Olimpo" },
      { kind: "crater", shape: "ring", x: -64, z: -48, r: 9, color: "#d97a54" },
      { kind: "canyon", shape: "river", points: [[-48, 38], [-10, 44], [32, 36], [76, 52]], w: 9, color: "#5c2012", label: "Valles Marineris" },
      { kind: "crater", shape: "circle", x: 64, z: -44, r: 20, color: "#943e22", label: "Cráter Jezero" },
      { kind: "ice_cap", shape: "circle", x: 0, z: -98, r: 20, color: "#f5ebe4", label: "Casquete Polar Norte" },
      { kind: "ice_cap", shape: "circle", x: 0, z: 100, r: 16, color: "#f5ebe4", label: "Casquete Polar Sur" },
      { kind: "canal", shape: "river", points: [[-22, -16], [-4.5, -2.5]], w: 2.2, color: "#0fc4ba", label: "Acueducto Oeste" },
      { kind: "canal", shape: "river", points: [[22, -16], [4.5, -2.5]], w: 2.2, color: "#0fc4ba", label: "Acueducto Este" },
      { kind: "landmark", shape: "circle", x: 0, z: 0, r: 12.5, color: "#9e4328", label: "Terraza Tharsis" },
      { kind: "landmark", shape: "circle", x: 0, z: 0, r: 4.8, color: "#0fc4ba" },
      { kind: "landmark", shape: "circle", x: 0, z: -14.5, r: 4.2, color: "#f2b844", label: "Obelisco Astronómico" },
      { kind: "landmark", shape: "circle", x: -11.5, z: -5.5, r: 4.8, color: "#3eff8b", label: "Domo Hidropónico" },
      { kind: "landmark", shape: "circle", x: 11.5, z: -5.5, r: 4.8, color: "#3eff8b" },
      { kind: "landmark", shape: "circle", x: -12.5, z: 8.5, r: 3.7, color: "#3eff8b" },
      { kind: "landmark", shape: "circle", x: 12.5, z: 8.5, r: 3.7, color: "#3eff8b" },
      { kind: "landmark", shape: "circle", x: 0, z: 13.5, r: 4.2, color: "#3eff8b" }
    ]
  });

  /* ==================== 5. JÚPITER ==================== */
  register("jupiter", ["sol-jupiter"], {
    id: "jupiter",
    name: "Júpiter",
    biome: "gas_giant_storms",
    radiusM: 115,
    bgColor: "#2b180e",
    terrainColor: "#c4986c",
    waterColor: "#9a5332",
    accentColor: "#ff9933",
    features: [
      { kind: "band", shape: "rect", x: 0, z: -72, w: 220, d: 22, color: "#8c4e2e", label: "Cinturón Templado N" },
      { kind: "band", shape: "rect", x: 0, z: -34, w: 220, d: 26, color: "#e2c6a0", label: "Zona Ecuatorial" },
      { kind: "band", shape: "rect", x: 0, z: 26, w: 220, d: 28, color: "#b06a44", label: "Cinturón Ecuatorial S" },
      { kind: "band", shape: "rect", x: 0, z: 74, w: 220, d: 22, color: "#7d4528" },
      { kind: "storm", shape: "circle", x: -48, z: 42, r: 24, color: "#c84626", label: "Gran Mancha Roja" },
      { kind: "storm", shape: "ring", x: -48, z: 42, r: 27, color: "#f59e0b" },
      { kind: "storm", shape: "circle", x: 58, z: -50, r: 12, color: "#f3e2c7", label: "Óvalo Blanco" },
      { kind: "landmark", shape: "ring", x: 0, z: 0, r: 32.5, color: "#e6a145", label: "Anillo Exterior" },
      { kind: "landmark", shape: "ring", x: 0, z: 0, r: 21.5, color: "#ff9933" },
      { kind: "landmark", shape: "circle", x: 0, z: 0, r: 13.5, color: "#66402a", label: "Ciudadela Tormentas" }
    ]
  });

  /* ==================== 6. SATURNO ==================== */
  register("saturno", ["sol-saturn", "saturn"], {
    id: "saturno",
    name: "Saturno",
    biome: "gas_giant_rings",
    radiusM: 115,
    bgColor: "#292010",
    terrainColor: "#d4ba86",
    waterColor: "#b59155",
    accentColor: "#f2c14e",
    features: [
      { kind: "band", shape: "rect", x: 0, z: -62, w: 220, d: 24, color: "#bfa065" },
      { kind: "band", shape: "rect", x: 0, z: -20, w: 220, d: 28, color: "#ecd6a2", label: "Banda Ecuatorial" },
      { kind: "band", shape: "rect", x: 0, z: 36, w: 220, d: 30, color: "#ab8a4f" },
      { kind: "ring_shadow", shape: "rect", x: 0, z: 68, w: 220, d: 16, color: "rgba(30,22,10,0.45)", label: "Sombra de Anillos" },
      { kind: "storm", shape: "circle", x: 0, z: -84, r: 18, color: "#9c7b3e", label: "Hexágono Polar" },
      { kind: "landmark", shape: "ring", x: 0, z: 0, r: 35, color: "#ffb84d", label: "Anillo Agujas Ext." },
      { kind: "landmark", shape: "ring", x: 0, z: 0, r: 25, color: "#f2c14e" },
      { kind: "landmark", shape: "circle", x: 0, z: 0, r: 19, color: "#c99b49", label: "Catedral Hexagonal" }
    ]
  });

  /* ==================== 7. URANO ==================== */
  register("urano", ["sol-uranus", "uranus"], {
    id: "urano",
    name: "Urano",
    biome: "ice_giant_cyan",
    radiusM: 115,
    bgColor: "#072730",
    terrainColor: "#6ec4d0",
    waterColor: "#3a95a8",
    accentColor: "#8ef9ff",
    features: [
      { kind: "band", shape: "rect", x: -58, z: 0, w: 26, d: 220, color: "#52aebc", label: "Banda Inclinada 98°" },
      { kind: "band", shape: "rect", x: 54, z: 0, w: 24, d: 220, color: "#8cdbe3" },
      { kind: "storm", shape: "circle", x: -72, z: -24, r: 16, color: "#bae6fd", label: "Bruma Metano" },
      { kind: "ring_shadow", shape: "ring", x: 0, z: 0, r: 86, color: "rgba(142,249,255,0.22)", label: "Anillos Oscuros" },
      { kind: "landmark", shape: "circle", x: 0, z: 0, r: 16.5, color: "#2a7a8c", label: "Palacio de Cristal" },
      { kind: "landmark", shape: "circle", x: -18, z: 10, r: 9.5, color: "#8ef9ff", label: "Plataforma Oeste" },
      { kind: "landmark", shape: "circle", x: 18, z: -10, r: 9.5, color: "#8ef9ff", label: "Plataforma Este" }
    ]
  });

  /* ==================== 8. NEPTUNO ==================== */
  register("neptuno", ["sol-neptune", "neptune"], {
    id: "neptuno",
    name: "Neptuno",
    biome: "ice_giant_supersonic",
    radiusM: 115,
    bgColor: "#04102b",
    terrainColor: "#2a54c6",
    waterColor: "#0f3285",
    accentColor: "#4de1ff",
    features: [
      { kind: "band", shape: "rect", x: 0, z: -56, w: 220, d: 24, color: "#1d4ed8", label: "Vientos Supersónicos" },
      { kind: "band", shape: "rect", x: 0, z: 42, w: 220, d: 28, color: "#1e3a8a" },
      { kind: "storm", shape: "circle", x: 52, z: 36, r: 21, color: "#0b1d4d", label: "Gran Mancha Oscura" },
      { kind: "storm", shape: "rect", x: -42, z: -24, w: 38, d: 5, color: "#bae6fd", label: "Cirros de Metano" },
      { kind: "landmark", shape: "ring", x: 0, z: 0, r: 19.5, color: "#4de1ff", label: "Turbinas Eólicas" },
      { kind: "landmark", shape: "circle", x: 0, z: 0, r: 15.5, color: "#0f3285", label: "Criociudadela Zafiro" },
      { kind: "landmark", shape: "circle", x: -16, z: 0, r: 3.0, color: "#4de1ff", label: "Baliza Oeste" },
      { kind: "landmark", shape: "circle", x: 16, z: 0, r: 3.0, color: "#4de1ff", label: "Baliza Este" }
    ]
  });

  /* ==================== 9. LA LUNA (TIERRA) ==================== */
  register("luna", ["sol-moon", "moon"], {
    id: "luna",
    name: "La Luna",
    biome: "airless_regolith",
    radiusM: 115,
    bgColor: "#121316",
    terrainColor: "#9e9b95",
    waterColor: "#4a4946",
    accentColor: "#e2e8f0",
    features: [
      { kind: "basin", shape: "circle", x: -34, z: -38, r: 38, color: "#4a4946", label: "Mare Imbrium" },
      { kind: "basin", shape: "circle", x: 42, z: 18, r: 30, color: "#52504d", label: "Mare Tranquillitatis" },
      { kind: "crater", shape: "circle", x: -24, z: 56, r: 18, color: "#706d68", label: "Cráter Tycho" },
      { kind: "crater", shape: "ring", x: -24, z: 56, r: 22, color: "#d6d3cd" },
      { kind: "crater", shape: "circle", x: -58, z: 14, r: 14, color: "#686560", label: "Cráter Copérnico" },
      { kind: "crater", shape: "circle", x: 54, z: -52, r: 16, color: "#6b6863" },
      { kind: "canyon", shape: "river", points: [[-10, -54], [6, -32], [18, -14]], w: 5, color: "#b5b2ac", label: "Montes Apenninus" },
      { kind: "landmark", shape: "ring", x: 0, z: 0, r: 8, color: "#e2e8f0", label: "Base Lunar" }
    ]
  });

  /* ==================== 10. ÍO (JÚPITER) ==================== */
  register("io", ["sol-io"], {
    id: "io",
    name: "Ío",
    biome: "volcanic_sulfur",
    radiusM: 115,
    bgColor: "#261704",
    terrainColor: "#e6c856",
    waterColor: "#ff5500",
    accentColor: "#ffaa22",
    features: [
      { kind: "volcano", shape: "circle", x: -46, z: -32, r: 22, color: "#ff5500", label: "Loki Patera" },
      { kind: "volcano", shape: "ring", x: -46, z: -32, r: 26, color: "#b91c1c" },
      { kind: "volcano", shape: "circle", x: 52, z: 38, r: 16, color: "#ea580c", label: "Volcán Pele" },
      { kind: "volcano", shape: "ring", x: 52, z: 38, r: 30, color: "#c2410c", label: "Anillo de Azufre" },
      { kind: "river", shape: "river", points: [[-42, -26], [-18, -8], [4, 6]], w: 3.5, color: "#fb923c", label: "Flujo de Lava" },
      { kind: "crater", shape: "circle", x: 34, z: -56, r: 14, color: "#b45309", label: "Caldera Tvashtar" },
      { kind: "land", shape: "circle", x: -56, z: 54, r: 24, color: "#fef08a", label: "Llanura SO₂" }
    ]
  });

  /* ==================== 11. EUROPA (JÚPITER) ==================== */
  register("europa", ["sol-europa"], {
    id: "europa",
    name: "Europa",
    biome: "icy_ocean_crust",
    radiusM: 115,
    bgColor: "#0b1d2e",
    terrainColor: "#dbeafe",
    waterColor: "#0284c7",
    accentColor: "#38bdf8",
    features: [
      { kind: "fracture", shape: "river", points: [[-86, -42], [-24, -14], [48, 22], [92, 46]], w: 3.2, color: "#9a5b3c", label: "Lineae Tectónicas" },
      { kind: "fracture", shape: "river", points: [[-64, 62], [-12, 18], [38, -28], [78, -68]], w: 2.8, color: "#8c4e32" },
      { kind: "fracture", shape: "river", points: [[-38, -84], [-10, -24], [14, 34], [32, 86]], w: 2.5, color: "#a16244" },
      { kind: "ocean", shape: "circle", x: 46, z: 36, r: 24, color: "#0284c7", label: "Conamara Chaos" },
      { kind: "crater", shape: "circle", x: -52, z: -38, r: 12, color: "#bae6fd", label: "Cráter Pwyll" },
      { kind: "ice_cap", shape: "circle", x: 0, z: 0, r: 14, color: "#f0f9ff", label: "Llanura Glacial" }
    ]
  });

  /* ==================== 12. TITÁN (SATURNO) ==================== */
  register("titan", ["sol-titan"], {
    id: "titan",
    name: "Titán",
    biome: "methane_lakes_haze",
    radiusM: 115,
    bgColor: "#2b1c08",
    terrainColor: "#c98e42",
    waterColor: "#1e3a5f",
    accentColor: "#f59e0b",
    features: [
      { kind: "ocean", shape: "poly", points: [[-62, -74], [-12, -82], [18, -52], [-16, -26], [-58, -42]], color: "#1e3a5f", label: "Kraken Mare" },
      { kind: "ocean", shape: "circle", x: 48, z: -56, r: 20, color: "#1d4ed8", label: "Ligeia Mare" },
      { kind: "dune", shape: "rect", x: -18, z: 38, w: 94, d: 24, color: "#784b1a", label: "Dunas Shangri-La" },
      { kind: "land", shape: "circle", x: 54, z: 24, r: 28, color: "#e8a852", label: "Meseta Xanadu" },
      { kind: "volcano", shape: "circle", x: -56, z: 48, r: 15, color: "#93c5fd", label: "Doom Mons (Criovolcán)" }
    ]
  });
})();
