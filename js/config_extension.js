// Los id son los de CIVILIZATIONS (Tierra-Civilizaciones-Antiguas-3D.html): cada ciudad tiene su pin y su recreación a pie.
export const ASENTAMIENTOS_INICIALES = [
  { id: 'babylon', nombre: 'Babilonia', lat: 32.5422, lon: 44.4211, era: 2, modelo: 'Era2_Zigurat' },
  { id: 'egypt', nombre: 'Meseta de Guiza', lat: 29.9792, lon: 31.1342, era: 2, modelo: 'Era2_Zigurat' },
  { id: 'inca', nombre: 'Machu Picchu', lat: -13.1631, lon: -72.5450, era: 1, modelo: 'Era1_Monolito' },
  { id: 'chichen', nombre: 'Chichén Itzá', lat: 20.6843, lon: -88.5678, era: 2, modelo: 'Era4_Observatorio' }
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
