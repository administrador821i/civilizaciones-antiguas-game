/* ===== MAPAS CIRCULARES TOPOGRÁFICOS · ORIENTE, ASIA Y GLOBO TERRÁQUEO =====
 * Registra en window.CircularMapBlueprints.civs[id] los planos topográficos de:
 *   - egypt (Guiza · Antiguo Egipto)
 *   - babylon (Babilonia Imperial)
 *   - angkor (Angkor Wat · Imperio Jemer)
 *   - changan (Chang'an · Palacio Daming Tang)
 *   - petra (Petra Real · Oasis Nabateo)
 * Y en window.CircularMapBlueprints.earthGlobe los continentes simplificados y las 11 ubicaciones lat/lon.
 */
(function () {
  "use strict";

  var root = window.CircularMapBlueprints = window.CircularMapBlueprints || {};
  root.civs = root.civs || {};
  root.planets = root.planets || {};

  root.civs.egypt = {
    id: "egypt",
    name: "Guiza · Antiguo Egipto",
    shortName: "Antiguo Egipto",
    era: "2560 a.C. · IV Dinastía",
    lat: 29.9792,
    lon: 31.1342,
    radiusM: 140,
    bgColor: "#2b2113",
    waterColor: "#1d8fb3",
    landColor: "#d9ba82",
    accentColor: "#f4c454",
    spawn: { x: 46, z: 24 },
    features: [
      { kind: "valley", label: "Valle fértil del Nilo", shape: "rect", x: 65, z: 0, w: 48, d: 280, color: "#458b3c" },
      { kind: "river", label: "Río Nilo", shape: "river", w: 38, color: "#1d8fb3", points: [[95, -140], [92, -60], [96, 20], [94, 140]] },
      { kind: "quay", label: "Muelle de caliza", shape: "rect", x: 75, z: 0, w: 4.5, d: 240, color: "#f4efe2" },
      { kind: "pyramid", label: "Gran Pirámide de Keops", shape: "rect", x: -46, z: -25, w: 62, d: 62, color: "#f4efe2", strokeColor: "#f7cb45" },
      { kind: "pyramid", label: "Pirámide de Kefrén", shape: "rect", x: -82, z: 48, w: 52, d: 52, color: "#f4efe2", strokeColor: "#f7cb45" },
      { kind: "pyramid", label: "Pirámide de Micerinos", shape: "rect", x: -34, z: 64, w: 26, d: 26, color: "#f4efe2", strokeColor: "#f7cb45" },
      { kind: "road", label: "Calzada de Chevrones", shape: "rect", x: 10, z: -4, w: 72, d: 12, color: "#efe4cb", strokeColor: "#d99d30" },
      { kind: "temple", label: "Templo del Valle", shape: "rect", x: 37, z: -4, w: 22, d: 20, color: "#b05f4a", strokeColor: "#f4c454" },
      { kind: "pylon", label: "Gran Pílono Policromado", shape: "rect", x: 52, z: 0, w: 8, d: 22, color: "#d99d30", strokeColor: "#1d5db8" },
      { kind: "monument", label: "Gran Esfinge", shape: "rect", x: 36, z: 22, w: 18, d: 8, color: "#d6a66a", strokeColor: "#1d5db8" },
      { kind: "obelisk", label: "Obelisco Norte", shape: "circle", x: 56, z: -14, r: 2.2, color: "#f7cb45" },
      { kind: "obelisk", label: "Obelisco Sur", shape: "circle", x: 56, z: 14, r: 2.2, color: "#f7cb45" }
    ],
    zones: [
      { name: "Meseta de las Pirámides", x: -55, z: 18, r: 58 },
      { name: "Eje Sagrado y Esfinge", x: 42, z: 6, r: 30 },
      { name: "Ribera del Nilo", x: 86, z: 0, r: 34 }
    ]
  };

  root.civs.babylon = {
    id: "babylon",
    name: "Babilonia Imperial",
    shortName: "Babilonia",
    era: "580 a.C. · Nabucodonosor II",
    lat: 32.5422,
    lon: 44.4211,
    radiusM: 130,
    bgColor: "#261e14",
    waterColor: "#1d8fb3",
    landColor: "#d8c398",
    accentColor: "#4285f4",
    spawn: { x: 0, z: 64 },
    features: [
      { kind: "river", label: "Río Éufrates", shape: "river", w: 54, color: "#1d8fb3", points: [[-86, -130], [-84, -40], [-85, 40], [-86, 130]] },
      { kind: "quay", label: "Muelles del Éufrates", shape: "rect", x: -54, z: 0, w: 5, d: 240, color: "#e2c99d" },
      { kind: "road", label: "Vía Procesional", shape: "rect", x: 0, z: 16, w: 18, d: 140, color: "#c9c0ae", strokeColor: "#1146a8" },
      { kind: "wall", label: "Muro de Ishtar Oeste", shape: "rect", x: -11, z: 22, w: 2.6, d: 92, color: "#1146a8", strokeColor: "#f4c44e" },
      { kind: "wall", label: "Muro de Ishtar Este", shape: "rect", x: 11, z: 22, w: 2.6, d: 92, color: "#1146a8", strokeColor: "#f4c44e" },
      { kind: "gate", label: "Puerta de Ishtar", shape: "rect", x: 0, z: 32, w: 32, d: 12, color: "#1146a8", strokeColor: "#f4c44e" },
      { kind: "ziggurat", label: "Gran Zigurat Etemenanki", shape: "rect", x: 0, z: -48, w: 58, d: 58, color: "#b72c22", strokeColor: "#f7cb45" },
      { kind: "ziggurat_tier", label: "Terrazas Etemenanki", shape: "rect", x: 0, z: -48, w: 36, d: 36, color: "#1146a8", strokeColor: "#f7cb45" },
      { kind: "sanctuary", label: "Esagila de Marduk", shape: "rect", x: 0, z: -48, w: 13, d: 13, color: "#f7cb45" },
      { kind: "stairs", label: "Escalinata del Zigurat", shape: "rect", x: 0, z: -20, w: 7.2, d: 24, color: "#ece2ce" },
      { kind: "garden", label: "Jardines Colgantes", shape: "rect", x: 46, z: -10, w: 38, d: 34, color: "#458b3c", strokeColor: "#26c6c4" },
      { kind: "water", label: "Cascada de los Jardines", shape: "rect", x: 24, z: -10, w: 8, d: 14, color: "#26c6c4" }
    ],
    zones: [
      { name: "Vía Procesional e Ishtar", x: 0, z: 32, r: 28 },
      { name: "Recinto del Zigurat", x: 0, z: -48, r: 34 },
      { name: "Jardines Colgantes", x: 46, z: -10, r: 24 }
    ]
  };

  root.civs.angkor = {
    id: "angkor",
    name: "Angkor Wat · Imperio Jemer",
    shortName: "Angkor Wat",
    era: "1150 d.C. · Suryavarman II",
    lat: 13.4125,
    lon: 103.8670,
    radiusM: 125,
    bgColor: "#142617",
    waterColor: "#1d8fb3",
    landColor: "#2e6f35",
    accentColor: "#f4c454",
    spawn: { x: 0, z: 74 },
    features: [
      { kind: "moat", label: "Gran Foso (Baray)", shape: "rect", x: 0, z: -14, w: 152, d: 146, color: "#1d8fb3", strokeColor: "#5eead4" },
      { kind: "island", label: "Isla Sagrada", shape: "rect", x: 0, z: -20, w: 82, d: 82, color: "#e2c99d" },
      { kind: "causeway", label: "Calzada de las Serpientes Naga", shape: "rect", x: 0, z: 48, w: 12, d: 76, color: "#e2c99d", strokeColor: "#f7cb45" },
      { kind: "terrace", label: "Galería Exterior", shape: "rect", x: 0, z: -22, w: 64, d: 64, color: "#d4b483", strokeColor: "#8f6b2c" },
      { kind: "terrace", label: "Galería Interior", shape: "rect", x: 0, z: -22, w: 42, d: 42, color: "#c9a255" },
      { kind: "tower", label: "Torre Central (Monte Meru)", shape: "circle", x: 0, z: -22, r: 6.5, color: "#f7cb45", strokeColor: "#fff4d2" },
      { kind: "tower", label: "Torre Noroeste", shape: "circle", x: -17, z: -39, r: 4.8, color: "#f7cb45" },
      { kind: "tower", label: "Torre Noreste", shape: "circle", x: 17, z: -39, r: 4.8, color: "#f7cb45" },
      { kind: "tower", label: "Torre Suroeste", shape: "circle", x: -17, z: -5, r: 4.8, color: "#f7cb45" },
      { kind: "tower", label: "Torre Sureste", shape: "circle", x: 17, z: -5, r: 4.8, color: "#f7cb45" }
    ],
    zones: [
      { name: "Quincuncio del Monte Meru", x: 0, z: -22, r: 34 },
      { name: "Calzada Naga", x: 0, z: 48, r: 24 },
      { name: "Foso Ceremonial Baray", x: 46, z: 22, r: 28 }
    ]
  };

  root.civs.changan = {
    id: "changan",
    name: "Chang'an · Palacio Daming (Tang)",
    shortName: "Chang'an (China Tang)",
    era: "712 d.C. · Dinastía Tang",
    lat: 34.2890,
    lon: 108.9630,
    radiusM: 130,
    bgColor: "#221a18",
    waterColor: "#26c6c4",
    landColor: "#c9c0ae",
    accentColor: "#e86452",
    spawn: { x: 0, z: 56 },
    features: [
      { kind: "wall", label: "Muralla Perimetral Tang", shape: "rect", x: 0, z: 0, w: 176, d: 156, color: "transparent", strokeColor: "#b72c22" },
      { kind: "grid", label: "Eje Imperial Norte-Sur", shape: "rect", x: 0, z: 8, w: 14, d: 136, color: "#dfd8c8" },
      { kind: "grid", label: "Avenida Transversal", shape: "rect", x: 0, z: 44, w: 150, d: 10, color: "#dfd8c8" },
      { kind: "grid", label: "Corredor Oeste", shape: "rect", x: -48, z: 0, w: 8, d: 136, color: "#b7ae9c" },
      { kind: "grid", label: "Corredor Este", shape: "rect", x: 48, z: 0, w: 8, d: 136, color: "#b7ae9c" },
      { kind: "canal", label: "Canal Imperial y Lago Taiye", shape: "rect", x: 0, z: 24, w: 220, d: 22, color: "#26c6c4" },
      { kind: "bridge", label: "Puente de Mármol Central", shape: "rect", x: 0, z: 24, w: 14, d: 24, color: "#fbf8f1", strokeColor: "#e2aa1e" },
      { kind: "palace", label: "Terrazas Salón Hanyuan", shape: "rect", x: 0, z: -28, w: 68, d: 40, color: "#fbf8f1", strokeColor: "#e2aa1e" },
      { kind: "palace_roof", label: "Gran Salón Hanyuan", shape: "rect", x: 0, z: -28, w: 48, d: 24, color: "#b72c22", strokeColor: "#ffd452" },
      { kind: "tower", label: "Torre de la Campana", shape: "rect", x: -42, z: 44, w: 14, d: 14, color: "#b72c22", strokeColor: "#ffd452" },
      { kind: "tower", label: "Torre del Tambor", shape: "rect", x: 42, z: 44, w: 14, d: 14, color: "#b72c22", strokeColor: "#ffd452" }
    ],
    zones: [
      { name: "Gran Salón Hanyuan", x: 0, z: -28, r: 34 },
      { name: "Puente y Canal Taiye", x: 0, z: 24, r: 24 },
      { name: "Plaza de las Torres", x: 0, z: 44, r: 30 }
    ]
  };

  root.civs.petra = {
    id: "petra",
    name: "Petra Real · Oasis de los Nabateos",
    shortName: "Petra (Nabateos)",
    era: "50 d.C. · Reinado de Aretas IV",
    lat: 30.3285,
    lon: 35.4444,
    radiusM: 120,
    bgColor: "#2d1914",
    waterColor: "#26c6c4",
    landColor: "#e0b394",
    accentColor: "#f28b82",
    spawn: { x: 0, z: 58 },
    features: [
      { kind: "cliff", label: "Acantilado Norte (Jebel)", shape: "rect", x: 0, z: -56, w: 180, d: 32, color: "#ba5f48" },
      { kind: "cliff", label: "Acantilado Oeste", shape: "rect", x: -56, z: 20, w: 34, d: 170, color: "#cc7259" },
      { kind: "cliff", label: "Acantilado Este", shape: "rect", x: 56, z: 20, w: 34, d: 170, color: "#cc7259" },
      { kind: "canyon", label: "Cañón del Siq", shape: "river", w: 10, color: "#e8ad8e", points: [[0, 108], [4, 92], [-3, 76], [0, 58]] },
      { kind: "temple", label: "El Tesoro (Al-Khazneh)", shape: "rect", x: 0, z: -34, w: 30, d: 14, color: "#e49a80", strokeColor: "#f7cb45" },
      { kind: "oasis", label: "Estanque Paradeisos", shape: "rect", x: 0, z: 18, w: 32, d: 26, color: "#26c6c4", strokeColor: "#458b3c" },
      { kind: "pavilion", label: "Pabellón-Fuente Central", shape: "rect", x: 0, z: 18, w: 8, d: 8, color: "#fbf8f1", strokeColor: "#f7cb45" },
      { kind: "aqueduct", label: "Acueducto Nabateo", shape: "rect", x: -26, z: 24, w: 2.4, d: 66, color: "#1d8fb3" },
      { kind: "road", label: "Calle de las Columnas", shape: "rect", x: 0, z: 52, w: 14, d: 44, color: "#c9c0ae", strokeColor: "#f4c454" }
    ],
    zones: [
      { name: "Al-Khazneh y Cámara Real", x: 0, z: -32, r: 22 },
      { name: "Oasis Paradeisos", x: 0, z: 18, r: 22 },
      { name: "Calle de las Columnas y Siq", x: 0, z: 56, r: 24 }
    ]
  };

  root.earthGlobe = {
    id: "earthGlobe",
    name: "Planeta Tierra · Siglo de Oro",
    bgColor: "#041226",
    waterColor: "#0d3c7a",
    landColor: "#386b42",
    accentColor: "#8ab4f8",
    continents: [
      {
        name: "América del Norte",
        points: [[-168, 65], [-140, 70], [-95, 74], [-65, 60], [-55, 52], [-70, 41], [-81, 25], [-97, 26], [-90, 21], [-83, 10], [-78, 8], [-92, 14], [-105, 19], [-117, 32], [-125, 49], [-150, 60]]
      },
      {
        name: "Groenlandia",
        points: [[-52, 60], [-34, 68], [-18, 77], [-25, 83], [-50, 82], [-70, 77]]
      },
      {
        name: "América del Sur",
        points: [[-78, 9], [-68, 11], [-51, 2], [-35, -6], [-41, -22], [-53, -34], [-67, -50], [-69, -55], [-74, -52], [-72, -35], [-78, -12], [-81, -5]]
      },
      {
        name: "Europa y Mediterráneo",
        points: [[-9, 37], [-9, 43], [3, 43], [13, 45], [20, 40], [28, 41], [36, 46], [40, 42], [35, 36], [25, 31], [11, 33], [10, 37], [-5, 36]]
      },
      {
        name: "África",
        points: [[-6, 35], [11, 37], [32, 31], [40, 15], [51, 12], [40, -4], [35, -24], [18, -35], [12, -12], [2, 6], [-17, 15], [-11, 29]]
      },
      {
        name: "Eurasia",
        points: [[5, 59], [18, 70], [60, 70], [105, 77], [165, 68], [162, 55], [140, 44], [128, 35], [121, 31], [109, 11], [100, 13], [90, 22], [78, 8], [68, 23], [56, 26], [44, 13], [34, 28], [26, 41], [20, 54]]
      },
      {
        name: "Japón",
        points: [[130, 32], [141, 38], [145, 44], [140, 45], [131, 34]]
      },
      {
        name: "Australia",
        points: [[114, -22], [132, -12], [142, -11], [153, -26], [150, -37], [132, -32], [115, -34]]
      },
      {
        name: "Antártida",
        points: [[-180, -72], [-62, -64], [0, -70], [120, -67], [180, -72], [180, -90], [-180, -90]]
      },
      {
        name: "La Atlántida",
        points: [[-31.2, 29.6], [-28.4, 29.2], [-25.6, 29.8], [-25.2, 31.6], [-26.4, 33.1], [-29.2, 33.3], [-31.4, 32.0]]
      }
    ],
    locations: [
      { id: "atlantis", name: "La Atlántida · Metrópolis de Poseidón", shortName: "La Atlántida", region: "med", era: "9600 a.C.", lat: 31.20, lon: -28.40, icon: "🔱", accent: "#00e5ff" },
      { id: "egypt", name: "Guiza · Antiguo Egipto", shortName: "Antiguo Egipto", region: "orient", era: "2560 a.C.", lat: 29.9792, lon: 31.1342, icon: "🏺", accent: "#f4c454" },
      { id: "inca", name: "Machu Picchu · Imperio Inca", shortName: "Machu Picchu", region: "americas", era: "1470 d.C.", lat: -13.1631, lon: -72.5450, icon: "🦙", accent: "#f4c454" },
      { id: "babylon", name: "Babilonia Imperial", shortName: "Babilonia", region: "orient", era: "580 a.C.", lat: 32.5422, lon: 44.4211, icon: "🦁", accent: "#4285f4" },
      { id: "rome", name: "Roma Imperial · Coliseo y Foro", shortName: "Roma Imperial", region: "med", era: "117 d.C.", lat: 41.8902, lon: 12.4922, icon: "🏛️", accent: "#e86452" },
      { id: "athens", name: "Atenas · La Acrópolis Clásica", shortName: "Atenas (Acrópolis)", region: "med", era: "432 a.C.", lat: 37.9715, lon: 23.7257, icon: "🦉", accent: "#8ab4f8" },
      { id: "tenochtitlan", name: "Tenochtitlán · Capital Mexica", shortName: "Tenochtitlán", region: "americas", era: "1518 d.C.", lat: 19.4326, lon: -99.1332, icon: "🦅", accent: "#5eead4" },
      { id: "chichen", name: "Chichén Itzá · Esplendor Maya", shortName: "Chichén Itzá (Maya)", region: "americas", era: "850 d.C.", lat: 20.6843, lon: -88.5678, icon: "🐍", accent: "#81c995" },
      { id: "angkor", name: "Angkor Wat · Imperio Jemer", shortName: "Angkor Wat", region: "asia", era: "1150 d.C.", lat: 13.4125, lon: 103.8670, icon: "🪷", accent: "#f4c454" },
      { id: "changan", name: "Chang'an · Palacio Daming (Tang)", shortName: "Chang'an (China Tang)", region: "asia", era: "712 d.C.", lat: 34.2890, lon: 108.9630, icon: "🏮", accent: "#e86452" },
      { id: "petra", name: "Petra Real · Oasis de los Nabateos", shortName: "Petra (Nabateos)", region: "orient", era: "50 d.C.", lat: 30.3285, lon: 35.4444, icon: "🏜️", accent: "#f28b82" }
    ]
  };
})();
