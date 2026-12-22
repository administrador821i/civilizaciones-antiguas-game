export const ASENTAMIENTOS_INICIALES = [
  { id: 'ur', nombre: 'Ur (Sumeria)', lat: 30.9625, lon: 46.1031, era: 2, modelo: 'Era2_Zigurat', escala: 0.18, azimut: 0.4 },
  { id: 'giza', nombre: 'Meseta de Guiza', lat: 29.9792, lon: 31.1342, era: 2, modelo: 'Era2_Zigurat', escala: 0.22, azimut: 0.0 },
  { id: 'stonehenge', nombre: 'Salisbury', lat: 51.1789, lon: -1.8262, era: 1, modelo: 'Era1_Monolito', escala: 0.15, azimut: 1.1 },
  { id: 'chichen', nombre: 'Chichén Itzá', lat: 20.6843, lon: -88.5678, era: 2, modelo: 'Era4_Observatorio', escala: 0.19, azimut: 0.7 }
];

export const RADIOS_PLANETAS = {
  sol: 14.0,
  mercurio: 1.9,
  venus: 4.7,
  tierra: 10.0,
  luna: 2.7,
  marte: 5.3,
  jupiter: 11.2,
  saturno: 9.4,
  urano: 4.0,
  neptuno: 3.9,
  pluton: 1.2
};

export const RUTAS_ASSETS = {
  glbMonumentos: 'assets/monumentos/civilizaciones_modulares.glb',
  dirPlanetasDraco: 'assets/planetas_draco/',
  dracoDecoderCDN: 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/'
};
