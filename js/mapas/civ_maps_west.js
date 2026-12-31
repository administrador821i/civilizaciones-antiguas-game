/* ============================================================================
 * MAPAS TOPOGRÁFICOS CIRCULARES — CIVILIZACIONES OCCIDENTALES Y AMERICANAS
 * Registra en window.CircularMapBlueprints.civs[id] los planos en coordenadas
 * reales (metros X/Z) extraídas de los constructores 3D de index.html y
 * atlantida_piloto.js:
 *   - atlantis (La Atlántida)
 *   - rome (Roma Imperial)
 *   - athens / greece (Atenas · Acrópolis Clásica)
 *   - inca (Machu Picchu · Imperio Inca)
 *   - tenochtitlan / aztec (Tenochtitlán · Capital Mexica)
 *   - chichen / maya (Chichén Itzá · Esplendor Maya)
 * ============================================================================ */
(function () {
  "use strict";

  var root = window.CircularMapBlueprints = window.CircularMapBlueprints || {};
  root.civs = root.civs || {};

  var atlantisMap = {
    id: "atlantis",
    name: "La Atlántida · Metrópolis de Poseidón",
    radiusM: 110,
    bgColor: "#061b2e",
    waterColor: "#0ea5c6",
    landColor: "#d6d1c4",
    accentColor: "#00e5ff",
    zones: [
      "Acrópolis de Oricalco",
      "Anillo de Plata",
      "Anillo de Bronce y Puerto Real",
      "Canales Concéntricos"
    ],
    features: [
      { kind: "water", shape: "circle", x: 0, z: 0, r: 96, color: "#0c4a6e", label: "Laguna Atlante" },
      { kind: "ring", shape: "ring", x: 0, z: 0, rIn: 56, rOut: 72, color: "#c9c0ae", stroke: "#cf8e34", label: "Anillo de Bronce" },
      { kind: "ring", shape: "ring", x: 0, z: 0, rIn: 34, rOut: 46, color: "#d5dce3", stroke: "#eaf1f8", label: "Anillo de Plata" },
      { kind: "land", shape: "circle", x: 0, z: 0, r: 24, color: "#3d7a47", label: "Acrópolis Central" },
      { kind: "plaza", shape: "circle", x: 0, z: 0, r: 18.2, color: "#eae5d9" },
      { kind: "wall", shape: "ring", x: 0, z: 0, rIn: 22.7, rOut: 23.7, color: "#ff8c38", label: "Muralla de Oricalco" },
      { kind: "bridge", shape: "rect", x: 0, z: 29, w: 7.6, d: 10.5, color: "#f5f1e8", stroke: "#ff8c38", label: "Puente Sur Interior" },
      { kind: "bridge", shape: "rect", x: 0, z: 51, w: 7.6, d: 10.5, color: "#f5f1e8", stroke: "#ff8c38", label: "Puente Sur Exterior" },
      { kind: "bridge", shape: "rect", x: 0, z: -29, w: 7.6, d: 10.5, color: "#f5f1e8", stroke: "#ff8c38" },
      { kind: "bridge", shape: "rect", x: 0, z: -51, w: 7.6, d: 10.5, color: "#f5f1e8", stroke: "#ff8c38" },
      { kind: "bridge", shape: "rect", x: 29, z: 0, w: 10.5, d: 7.6, color: "#f5f1e8", stroke: "#ff8c38" },
      { kind: "bridge", shape: "rect", x: 51, z: 0, w: 10.5, d: 7.6, color: "#f5f1e8", stroke: "#ff8c38" },
      { kind: "bridge", shape: "rect", x: -29, z: 0, w: 10.5, d: 7.6, color: "#f5f1e8", stroke: "#ff8c38" },
      { kind: "bridge", shape: "rect", x: -51, z: 0, w: 10.5, d: 7.6, color: "#f5f1e8", stroke: "#ff8c38" },
      { kind: "temple", shape: "rect", x: 0, z: 0, w: 24, d: 30, color: "#f7cb45", stroke: "#ff8c38", label: "Templo de Poseidón" },
      { kind: "water", shape: "circle", x: -14, z: -14, r: 4.0, color: "#ffaa44", label: "Manantial Cálido" },
      { kind: "water", shape: "circle", x: 14, z: -14, r: 4.0, color: "#38bdf8", label: "Manantial Frío" },
      { kind: "mountain", shape: "circle", x: 0, z: -102, r: 22, color: "#2d5a36", label: "Macizo Norte" }
    ]
  };

  var romeMap = {
    id: "rome",
    name: "Roma Imperial · Coliseo y Foro",
    radiusM: 105,
    bgColor: "#1c1814",
    waterColor: "#26c6c4",
    landColor: "#c9c0ae",
    accentColor: "#e86452",
    zones: [
      "Anfiteatro Flavio (Coliseo)",
      "Vía Sacra",
      "Arco de Tito",
      "Templo de Júpiter y Roma"
    ],
    features: [
      { kind: "plaza", shape: "rect", x: 0, z: 20, w: 160, d: 180, color: "#3b352e" },
      { kind: "road", shape: "rect", x: 0, z: 30, w: 20, d: 150, color: "#ece2ce", label: "Vía Sacra" },
      { kind: "temple", shape: "ring", x: 0, z: -35, rIn: 21, rOut: 42, rx: 42, rz: 34, color: "#ece2ce", stroke: "#9e1c24", label: "Coliseo Flavio" },
      { kind: "plaza", shape: "circle", x: 0, z: -35, r: 20, rx: 21, rz: 18, color: "#e6cf9e", label: "Arena" },
      { kind: "temple", shape: "rect", x: 0, z: 36, w: 14.6, d: 4.6, color: "#fbf8f1", stroke: "#f7cb45", label: "Arco de Tito" },
      { kind: "temple", shape: "rect", x: -54, z: 20, w: 24, d: 34, color: "#cf8e34", stroke: "#fbf8f1", label: "Templo de Júpiter" },
      { kind: "water", shape: "circle", x: 32, z: 22, r: 5.0, color: "#26c6c4", stroke: "#fbf8f1", label: "Fuente Imperial" }
    ]
  };

  var greeceMap = {
    id: "athens",
    name: "Atenas · La Acrópolis Clásica",
    radiusM: 90,
    bgColor: "#1c1a16",
    waterColor: "#26c6c4",
    landColor: "#ddd4c0",
    accentColor: "#8ab4f8",
    zones: [
      "El Partenón",
      "El Erecteión",
      "Explanada de Atenea Prómacos",
      "Los Propileos"
    ],
    features: [
      { kind: "plaza", shape: "rect", x: 0, z: 0, w: 110, d: 140, color: "#c9c0ae", stroke: "#eae5d9", label: "Meseta de la Acrópolis" },
      { kind: "temple", shape: "rect", x: 10, z: -24, w: 28, d: 52, color: "#fbf8f1", stroke: "#1c4eb8", label: "El Partenón" },
      { kind: "water", shape: "rect", x: 10, z: -26, w: 7.5, d: 11, color: "#26c6c4" },
      { kind: "temple", shape: "rect", x: -28, z: -26, w: 16, d: 22, color: "#f2ecdd", stroke: "#a82d23", label: "El Erecteión" },
      { kind: "temple", shape: "circle", x: -14, z: 12, r: 3.2, color: "#cf8e34", label: "Atenea Prómacos" },
      { kind: "wall", shape: "rect", x: -2, z: 44, w: 32, d: 8.4, color: "#fbf8f1", stroke: "#1c4eb8", label: "Propileos" },
      { kind: "land", shape: "circle", x: -38, z: -18, r: 2.5, color: "#458b3c", label: "Olivo Sagrado" }
    ]
  };

  var incaMap = {
    id: "inca",
    name: "Machu Picchu · Imperio Inca",
    radiusM: 105,
    bgColor: "#13261b",
    waterColor: "#1d8fb3",
    landColor: "#458b3c",
    accentColor: "#f4c454",
    zones: [
      "Plaza Sagrada",
      "Templo del Sol",
      "Pirámide del Intihuatana",
      "Andenes Agrícolas"
    ],
    features: [
      { kind: "river", shape: "river", points: [[-105, -80], [-65, -95], [0, -100], [70, -88], [105, -65]], w: 14, color: "#1d8fb3", label: "Río Urubamba" },
      { kind: "plaza", shape: "rect", x: 0, z: -4, w: 96, d: 92, color: "#458b3c", label: "Plaza Sagrada" },
      { kind: "terrace", shape: "rect", x: 0, z: 46, w: 94, d: 6.8, color: "#4f9932", stroke: "#cbc8bf", label: "Andenes Agrícolas" },
      { kind: "terrace", shape: "rect", x: 0, z: 53.5, w: 94, d: 6.8, color: "#4f9932", stroke: "#cbc8bf" },
      { kind: "terrace", shape: "rect", x: 0, z: 61, w: 94, d: 6.8, color: "#4f9932", stroke: "#cbc8bf" },
      { kind: "terrace", shape: "rect", x: 0, z: 68.5, w: 94, d: 6.8, color: "#4f9932", stroke: "#cbc8bf" },
      { kind: "terrace", shape: "rect", x: 0, z: 76, w: 94, d: 6.8, color: "#4f9932", stroke: "#cbc8bf" },
      { kind: "road", shape: "rect", x: 0, z: 60.75, w: 6.5, d: 37.5, color: "#cbc8bf" },
      { kind: "water", shape: "rect", x: -8, z: -4, w: 1.8, d: 86, color: "#26c6c4", label: "Canal Hidráulico" },
      { kind: "temple", shape: "circle", x: 18, z: -6, r: 7.5, color: "#b58d46", stroke: "#f7cb45", label: "Templo del Sol" },
      { kind: "temple", shape: "rect", x: -16, z: -14, w: 14, d: 14, color: "#cbc8bf", stroke: "#f7cb45", label: "Intihuatana" },
      { kind: "temple", shape: "rect", x: -26, z: 14, w: 11, d: 16, color: "#b58d46", label: "Tres Ventanas" },
      { kind: "temple", shape: "rect", x: 24, z: 16, w: 12, d: 18, color: "#b58d46", label: "Gran Kallanka" },
      { kind: "temple", shape: "rect", x: 0, z: -30, w: 22, d: 10, color: "#b58d46", stroke: "#f7cb45", label: "Palacio Real" }
    ]
  };

  var aztecMap = {
    id: "tenochtitlan",
    name: "Tenochtitlán · Capital Mexica",
    radiusM: 115,
    bgColor: "#0b3d4a",
    waterColor: "#26c6c4",
    landColor: "#f5f1e8",
    accentColor: "#5eead4",
    zones: [
      "Recinto Sagrado",
      "Huey Teocalli (Templo Mayor)",
      "Calzada de Iztapalapa",
      "Chinampas del Lago"
    ],
    features: [
      { kind: "water", shape: "circle", x: 0, z: 0, r: 115, color: "#0e6e78", label: "Lago de Texcoco" },
      { kind: "plaza", shape: "rect", x: 0, z: -6, w: 112, d: 108, color: "#f5f1e8", stroke: "#b72c22", label: "Recinto Sagrado" },
      { kind: "road", shape: "rect", x: 0, z: 80, w: 16, d: 120, color: "#f5f1e8", label: "Calzada de Iztapalapa" },
      { kind: "temple", shape: "rect", x: 0, z: -24, w: 44, d: 36, color: "#b72c22", stroke: "#1e88b8", label: "Templo Mayor" },
      { kind: "temple", shape: "circle", x: 0, z: 18, r: 10.2, color: "#b58d46", stroke: "#b72c22", label: "Templo de Ehécatl" },
      { kind: "plaza", shape: "rect", x: -34, z: 8, w: 26, d: 34, color: "#b72c22", stroke: "#f5f1e8", label: "Juego de Pelota" },
      { kind: "temple", shape: "rect", x: 38, z: 10, w: 18, d: 28, color: "#f5f1e8", stroke: "#b72c22", label: "Palacio de Moctezuma" },
      { kind: "land", shape: "rect", x: -42, z: 62, w: 14, d: 24, color: "#458b3c", label: "Chinampas" },
      { kind: "land", shape: "rect", x: -24, z: 62, w: 14, d: 24, color: "#458b3c" },
      { kind: "land", shape: "rect", x: 26, z: 62, w: 14, d: 24, color: "#458b3c" },
      { kind: "land", shape: "rect", x: 44, z: 62, w: 14, d: 24, color: "#458b3c" },
      { kind: "land", shape: "rect", x: -72, z: 16, w: 14, d: 24, color: "#458b3c" },
      { kind: "land", shape: "rect", x: 74, z: 14, w: 14, d: 24, color: "#458b3c" }
    ]
  };

  var mayaMap = {
    id: "chichen",
    name: "Chichén Itzá · Esplendor Maya",
    radiusM: 95,
    bgColor: "#183b21",
    waterColor: "#26c6c4",
    landColor: "#f5f1e8",
    accentColor: "#81c995",
    zones: [
      "Gran Plaza Sacbé",
      "Templo de Kukulkán",
      "Templo de los Guerreros",
      "Observatorio El Caracol",
      "Cenote Sagrado"
    ],
    features: [
      { kind: "plaza", shape: "rect", x: 0, z: 0, w: 136, d: 136, color: "#e8e0cf", label: "Gran Plaza Sacbé" },
      { kind: "temple", shape: "rect", x: 0, z: -18, w: 40, d: 40, color: "#b72c22", stroke: "#2b8a57", label: "Templo de Kukulkán" },
      { kind: "temple", shape: "rect", x: 42, z: 18, w: 28, d: 28, color: "#1e88b8", stroke: "#b72c22", label: "Templo de los Guerreros" },
      { kind: "plaza", shape: "rect", x: 23.5, z: 18, w: 10.5, d: 28, color: "#f5f1e8", stroke: "#b72c22" },
      { kind: "temple", shape: "circle", x: -42, z: 20, r: 9.0, color: "#1e88b8", stroke: "#b72c22", label: "El Caracol" },
      { kind: "water", shape: "circle", x: 54, z: -34, r: 19, color: "#26c6c4", stroke: "#f5f1e8", label: "Cenote Sagrado" }
    ]
  };

  root.civs.atlantis = atlantisMap;
  root.civs.rome = romeMap;
  root.civs.athens = greeceMap;
  root.civs.greece = greeceMap;
  root.civs.inca = incaMap;
  root.civs.tenochtitlan = aztecMap;
  root.civs.aztec = aztecMap;
  root.civs.chichen = mayaMap;
  root.civs.maya = mayaMap;
})();
