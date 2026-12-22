import { DESTINOS_EXODO } from './exodo_espacial.js';

const CLAVE_AUTOGUARDADO = 'civilizaciones_antiguas_save_v1';
const VERSION_ESQUEMA = 1;
const RECURSOS = ['sustento', 'piedra', 'astronomia', 'estabilidad'];

const esNumero = Number.isFinite;
// Un JSON importado acaba en innerHTML: no se admiten caracteres de marcado en ningún texto.
const esTexto = (t) => typeof t === 'string' && !/[<>&"']/.test(t);
const esLista = (l, valido) => l === undefined || (Array.isArray(l) && l.every(valido));

function asentamientoValido(c) {
  return Boolean(c) && esTexto(c.id) && esTexto(c.nombre)
    && esNumero(c.lat) && Math.abs(c.lat) <= 90 && esNumero(c.lon) && Math.abs(c.lon) <= 180
    && [1, 2, 3, 4].includes(c.era)
    && Boolean(c.recursos) && RECURSOS.every((r) => esNumero(c.recursos[r]))
    && esLista(c.tecnologias, esTexto);
}

export class GestorPartidasJSON {
  constructor() {
    this.zonasReveladasHistorial = [];
  }

  registrarZonaRevelada(lat, lon, radioGrados) {
    // Una expedición revela en cada fotograma: basta con guardar un punto cada 2 grados.
    const u = this.zonasReveladasHistorial.at(-1);
    if (u && u.radioGrados === radioGrados && Math.hypot(u.lat - lat, u.lon - lon) < 2) return;
    this.zonasReveladasHistorial.push({ lat, lon, radioGrados });
  }

  crearInstantanea({
    civilizacionFundadoraId,
    asentamientos,
    motorCosmos,
    motorNiebla,
    motorExodo
  }) {
    return {
      version: VERSION_ESQUEMA,
      fechaGuardado: new Date().toISOString(),
      civilizacionFundadoraId,
      cosmos: {
        tiempoSimuladoDias: motorCosmos.tiempoSimuladoDias,
        velocidadTiempo: motorCosmos.velocidadTiempo,
        eventosCompletados: [...motorCosmos.eventosCompletados]
      },
      exploracion: {
        reliquiasDescubiertas: [...motorNiebla.reliquiasDescubiertas],
        zonasReveladas: this.zonasReveladasHistorial
      },
      exodo: {
        coloniasCompletadas: motorExodo.coloniasCompletadas
      },
      asentamientos: asentamientos.map((civ) => ({
        id: civ.id,
        nombre: civ.nombre,
        lat: civ.lat,
        lon: civ.lon,
        era: civ.era || 1,
        modelo: civ.modelo,
        escala: civ.escala,
        azimut: civ.azimut,
        enRuinas: Boolean(civ.enRuinas),
        recursos: { ...civ.recursos },
        tecnologias: civ.tecnologias instanceof Set ? [...civ.tecnologias] : [...(civ.tecnologias || [])],
        cronicasDesbloqueadas: [...(civ.cronicasDesbloqueadas || [])]
      }))
    };
  }

  guardarEnLocalStorage(instantanea) {
    try {
      localStorage.setItem(CLAVE_AUTOGUARDADO, JSON.stringify(instantanea));
      return true;
    } catch (err) {
      console.warn('No se pudo escribir el autoguardado:', err);
      return false;
    }
  }

  obtenerAutoguardado() {
    try {
      const raw = localStorage.getItem(CLAVE_AUTOGUARDADO);
      if (!raw) return null;
      const datos = JSON.parse(raw);
      return this.validarEsquema(datos) ? datos : null;
    } catch {
      return null;
    }
  }

  eliminarAutoguardado() {
    localStorage.removeItem(CLAVE_AUTOGUARDADO);
  }

  validarEsquema(datos) {
    if (!datos || typeof datos !== 'object') return false;
    if (datos.version !== VERSION_ESQUEMA) return false;
    if (!Array.isArray(datos.asentamientos) || datos.asentamientos.length === 0) return false;
    if (!datos.asentamientos.every(asentamientoValido)) return false;
    if (!datos.cosmos || !esNumero(datos.cosmos.tiempoSimuladoDias) || !esNumero(datos.cosmos.velocidadTiempo)) return false;
    if (!esLista(datos.exploracion?.zonasReveladas, (z) => [z?.lat, z?.lon, z?.radioGrados].every(esNumero))) return false;
    if (!esLista(datos.exodo?.coloniasCompletadas, (c) => Object.hasOwn(DESTINOS_EXODO, c?.planeta) && esTexto(c.civilizacion))) return false;
    return true;
  }

  exportarArchivoJSON(instantanea) {
    const contenido = JSON.stringify(instantanea, null, 2);
    const blob = new Blob([contenido], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const fechaCorta = new Date().toISOString().slice(0, 10);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `cronica-civilizaciones-${fechaCorta}.json`;
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    URL.revokeObjectURL(url);
  }

  importarDesdeArchivo(archivo) {
    return new Promise((resolve, reject) => {
      if (!archivo) {
        reject(new Error('No se seleccionó ningún archivo.'));
        return;
      }

      const lector = new FileReader();
      lector.onload = (e) => {
        try {
          const datos = JSON.parse(e.target.result);
          if (!this.validarEsquema(datos)) {
            reject(new Error('El archivo JSON no corresponde a una partida válida de Civilizaciones Antiguas.'));
            return;
          }
          this.guardarEnLocalStorage(datos);
          resolve(datos);
        } catch {
          reject(new Error('Error de sintaxis al leer el archivo JSON.'));
        }
      };
      lector.onerror = () => reject(new Error('No se pudo leer el archivo desde el disco.'));
      lector.readAsText(archivo);
    });
  }

  async aplicarInstantaneaAMotores(datos, {
    asentamientos,
    motorCosmos,
    motorHistoria,
    motorNiebla,
    motorCiv,
    motorExodo,
    rutaGlbMonumentos
  }) {
    motorCosmos.tiempoSimuladoDias = datos.cosmos.tiempoSimuladoDias;
    motorCosmos.velocidadTiempo = datos.cosmos.velocidadTiempo;
    motorCosmos.eventosCompletados = new Set(datos.cosmos.eventosCompletados || []);

    asentamientos.length = 0;
    for (const civGuardada of datos.asentamientos) {
      asentamientos.push({
        ...civGuardada,
        tecnologias: new Set(civGuardada.tecnologias || [])
      });
    }

    motorNiebla.reliquiasDescubiertas = new Set(datos.exploracion?.reliquiasDescubiertas || []);
    motorNiebla.reiniciar();
    this.zonasReveladasHistorial = [];
    // revelarZona anota cada zona en el historial: se recorre la lista del archivo, no el historial.
    // Las partidas guardadas ya traen las zonas de sus ciudades; una nueva las estrena aquí.
    const zonas = datos.exploracion?.zonasReveladas
      ?? asentamientos.map((c) => ({ lat: c.lat, lon: c.lon, radioGrados: 15 }));
    for (const z of zonas) {
      motorNiebla.revelarZona(z.lat, z.lon, z.radioGrados);
    }

    await motorCiv.desplegarCivilizaciones(rutaGlbMonumentos, asentamientos);

    motorExodo.restaurarColonias(datos.exodo?.coloniasCompletadas || []);
    motorHistoria.crisisActivas.clear();
    motorHistoria.guardarProgreso();
  }
}
