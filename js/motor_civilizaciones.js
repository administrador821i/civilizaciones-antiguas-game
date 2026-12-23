import * as THREE from 'three';

const ALTITUD_VISTA = 5.4; // el globo entra solo en la ciudad por debajo de 1,25
const INCLINACION_VISTA = 0.56;

// Las ciudades de la partida son las del globo: aquí se muestran sus pines, se vuela a ellas y se entra a pie.
export class MotorPlanetaYCivilizaciones {
  constructor(api) {
    this.api = api;
    this.globo = api.globo;
    this.alVolar = null; // recibe la longitud de destino
  }

  // Piezas de piedra por nombre de modelo, para las colonias del éxodo.
  async cargarMonumentos(ruta) {
    const { scene } = await new THREE.GLTFLoader().loadAsync(ruta);
    const piezas = {};
    scene.traverse((n) => { if (n.isMesh) piezas[n.name] = { geometry: n.geometry, material: n.material }; });
    return piezas;
  }

  // Solo tienen pin las ciudades fundadas o descubiertas, con su era.
  actualizarCiudades(asentamientos) {
    for (const { civ, group, btn } of this.globo.pines) {
      const ciudad = asentamientos.find((a) => a.id === civ.id);
      group.visible = Boolean(ciudad);
      if (ciudad) btn.querySelector('small').textContent = ciudad.enRuinas ? 'En ruinas' : `Era ${ciudad.era || 1}`;
    }
  }

  volarACivilizacion(lat, lon, duracionSeg = 2, altitud = ALTITUD_VISTA) {
    this.alVolar?.(lon);
    this.globo.volar(lat, lon, altitud, INCLINACION_VISTA, duracionSeg);
  }

  // Vuela a la ciudad y abre su ficha, con sus monumentos y la entrada a pie.
  verCiudad(id) {
    this.alVolar?.(this.api.CIVILIZATIONS.find((c) => c.id === id).lon);
    this.globo.seleccionar(id, true);
  }

  cerrarFicha() {
    document.getElementById('ge-card').classList.remove('show');
  }

  entrarEnCiudad(id) {
    this.cerrarFicha();
    const civ = this.api.CIVILIZATIONS.find((c) => c.id === id);
    if (civ) this.api.startDiveToCity(civ, null);
  }
}
