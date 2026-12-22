import { ASENTAMIENTOS_INICIALES, RADIOS_PLANETAS, RUTAS_ASSETS } from './config_extension.js';
import { crearSistemaSolar } from './sistema_solar.js';
import { MotorPlanetaYCivilizaciones } from './motor_civilizaciones.js';
import { MotorArqueoastronomia } from './arqueoastronomia.js';
import { configurarShaderTierraEvolutiva } from './shader_tierra_eras.js';
import { MotorExodoEspacial } from './exodo_espacial.js';
import { SistemaNieblaYExpediciones } from './niebla_exploracion.js';
import { MotorHistoriaYEstrategia } from './historia_estrategia.js';
import { MotorAudioWeb } from './audio_espacial.js';
import { registrarControlesDesktop } from './atajos_teclado.js';
import { ControladorHUDCodice } from './ui_codice.js';
import { GestorPartidasJSON } from './gestor_partidas.js';
import { PantallaInicioSelector } from './pantalla_inicio.js';

// La partida se juega sobre el globo de Tierra-Civilizaciones-Antiguas-3D.html (window.GameAPI).
export async function iniciarJuegoUnificado() {
  const api = window.GameAPI;
  const { globo, globeScene: scene } = api;
  const radioTierra = RADIOS_PLANETAS.tierra;
  const asentamientos = structuredClone(ASENTAMIENTOS_INICIALES);
  api.geState.maxAlt = 400; // para alejarse hasta ver las órbitas
  if (sateliteAbierto()) window.GameMaps3D.setMode('offline');

  // 1. Audio Web procedural
  const motorAudio = new MotorAudioWeb();
  window.addEventListener('pointerdown', () => motorAudio.inicializar(), { once: true });

  // 2. Sistema solar alrededor del globo y ciudades del globo
  const motorCiv = new MotorPlanetaYCivilizaciones(api);
  motorCiv.cerrarFicha();
  const [sistemaSolar, piezas] = await Promise.all([
    crearSistemaSolar(scene, globo),
    motorCiv.cargarMonumentos(RUTAS_ASSETS.glbMonumentos)
  ]);
  const cuerposCelestes = sistemaSolar.cuerpos;
  motorCiv.actualizarCiudades(asentamientos);

  // 3. Luces nocturnas sobre el material del globo
  const shaderTierra = configurarShaderTierraEvolutiva(globo.malla.material, sistemaSolar.direccionSol);

  // 4. Motor de estrategia, recursos, tecnologías y crisis paleoclimáticas
  let hud = null;
  const motorHistoria = new MotorHistoriaYEstrategia(asentamientos, {
    onCambioEstado: () => hud?.refrescarPaneles(),
    onCrisisDisparada: (crisis, civ) => {
      hud?.mostrarAviso(`¡ALERTA EN ${civ.nombre.toUpperCase()}: ${crisis.titulo}!`);
      motorCiv.volarACivilizacion(civ.lat, civ.lon);
      hud?.refrescarPaneles();
    },
    onEvolucionModelo: () => {
      motorCiv.actualizarCiudades(asentamientos);
    }
  });

  // 5. Niebla cartográfica y expediciones
  const motorNiebla = new SistemaNieblaYExpediciones(globo.tierra, radioTierra, sistemaSolar.direccionSol, (reliquia) => {
    motorCiv.actualizarCiudades(asentamientos);
    hud?.mostrarAviso(`¡Descubrimiento arqueológico: ${reliquia.nombre}!`);
    hud?.refrescarPaneles();
  });

  asentamientos.forEach((civ) => motorNiebla.revelarZona(civ.lat, civ.lon, 15));

  // 6. Motor de arqueoastronomía
  const motorCosmos = new MotorArqueoastronomia(scene, cuerposCelestes, (evento) => {
    const civ = asentamientos.find((c) => c.id === evento.civilizacionId);
    if (civ) {
      civ.era = evento.eraDesbloqueada;
      civ.modelo = evento.modeloRecompensa;
      motorCiv.actualizarCiudades(asentamientos);
      motorCiv.volarACivilizacion(civ.lat, civ.lon);
    }
    motorAudio.reproducirAcordeResonancia();
    hud?.mostrarAviso(`Alineación completada: ${evento.titulo}`);
    hud?.refrescarPaneles();
  });

  motorCiv.alVolar = (lon) => motorCosmos.ponerDeDia(lon); // ninguna ciudad se visita a oscuras

  // 7. Motor de éxodo espacial
  const motorExodo = new MotorExodoEspacial(scene, cuerposCelestes, piezas, RADIOS_PLANETAS);

  // 8. HUD diegético y atajos de escritorio
  hud = new ControladorHUDCodice({
    asentamientos,
    motorCosmos,
    motorCivilizaciones: motorCiv,
    motorNiebla,
    motorExodo,
    motorHistoria,
    motorAudio,
    onAbrirGmaps3D: (civ) => {
      motorCiv.cerrarFicha();
      window.GameMaps3D.setMode('free3d');
      window.GameMaps3D.flyToCiv(civ.id);
    }
  });

  registrarControlesDesktop({
    asentamientos,
    motorCiv,
    motorCosmos,
    motorAudio,
    hud,
    enPartida: () => partidaIniciada && !sateliteAbierto() && api.getActiveMode() === 'globe'
  });

  // 9. Persistencia JSON y Pantalla de Inicio
  const gestorPartidas = new GestorPartidasJSON();
  let fundadoraActualId = 'babylon';

  const revelarOriginal = motorNiebla.revelarZona.bind(motorNiebla);
  motorNiebla.revelarZona = (lat, lon, radioGrados = 14) => {
    gestorPartidas.registrarZonaRevelada(lat, lon, radioGrados);
    revelarOriginal(lat, lon, radioGrados);
  };

  const barraCosmica = document.querySelector('.barra-cosmica');
  if (barraCosmica) {
    const grupoArchivo = document.createElement('div');
    grupoArchivo.style.cssText = 'display:flex; gap:6px; align-items:center;';
    grupoArchivo.innerHTML = `
      <button id="hud-btn-exportar" class="btn-hud">Guardar JSON</button>
      <label class="btn-hud" style="cursor:pointer;">
        Cargar JSON
        <input id="hud-input-importar" type="file" accept=".json,application/json" hidden>
      </label>
      <button id="hud-btn-reiniciar" class="btn-hud" style="border-color:#94a3b8; color:#cbd5e1;">Nueva</button>
    `;
    barraCosmica.appendChild(grupoArchivo);

    document.getElementById('hud-btn-exportar')?.addEventListener('click', () => {
      const snap = gestorPartidas.crearInstantanea({
        civilizacionFundadoraId: fundadoraActualId,
        asentamientos,
        motorCosmos,
        motorNiebla,
        motorExodo
      });
      gestorPartidas.guardarEnLocalStorage(snap);
      gestorPartidas.exportarArchivoJSON(snap);
      hud.mostrarAviso('Crónica exportada en formato JSON.');
    });

    document.getElementById('hud-input-importar')?.addEventListener('change', async (e) => {
      const archivo = e.target.files?.[0];
      try {
        const datos = await gestorPartidas.importarDesdeArchivo(archivo);
        fundadoraActualId = datos.civilizacionFundadoraId || fundadoraActualId;
        await gestorPartidas.aplicarInstantaneaAMotores(datos, {
          asentamientos,
          motorCosmos,
          motorHistoria,
          motorNiebla,
          motorCiv,
          motorExodo
        });
        hud.refrescarPaneles();
        hud.mostrarAviso('Partida cargada correctamente desde JSON.');
      } catch (err) {
        hud.mostrarAviso(err.message);
      }
    });

    document.getElementById('hud-btn-reiniciar')?.addEventListener('click', () => {
      gestorPartidas.eliminarAutoguardado();
      localStorage.removeItem('civ_historia_progreso_v1');
      localStorage.removeItem('civ_reliquias_v1');
      localStorage.removeItem('civilizaciones_exodo_v1');
      window.location.reload();
    });
  }

  let partidaIniciada = false;
  let diasUltimoAutoguardado = 0;

  function autoguardar() {
    diasUltimoAutoguardado = motorCosmos.tiempoSimuladoDias;
    gestorPartidas.guardarEnLocalStorage(gestorPartidas.crearInstantanea({
      civilizacionFundadoraId: fundadoraActualId,
      asentamientos,
      motorCosmos,
      motorNiebla,
      motorExodo
    }));
  }
  window.addEventListener('exodo:coloniaEstablecida', autoguardar);

  const hudEl = document.getElementById('hud-universo');
  if (hudEl) hudEl.style.display = 'none';

  motorCosmos.velocidadTiempo = 0; // la partida, nueva o cargada, trae la suya
  const selector = new PantallaInicioSelector({
    gestorPartidas,
    motorCiv,
    onIniciarNuevaPartida: async (fundadora) => {
      fundadoraActualId = fundadora.id;
      // Partida limpia: sin esto heredaría recursos, reliquias y colonias de la anterior.
      await gestorPartidas.aplicarInstantaneaAMotores({
        cosmos: { tiempoSimuladoDias: 0, velocidadTiempo: 2 },
        asentamientos: ASENTAMIENTOS_INICIALES.map((c) => ({
          ...c,
          recursos: { sustento: 65, piedra: 50, astronomia: 20, estabilidad: 85 },
          cronicasDesbloqueadas: [`Fundación de ${c.nombre}: primeros registros del horizonte celeste.`]
        }))
      }, {
        asentamientos, motorCosmos, motorHistoria, motorNiebla, motorCiv, motorExodo
      });
      localStorage.removeItem('civ_reliquias_v1');
      partidaIniciada = true;
      const civ = asentamientos.find((c) => c.id === fundadora.id);
      if (civ) {
        civ.era = fundadora.eraInicial;
        civ.modelo = fundadora.modeloInicial;
        civ.recursos = { ...fundadora.bonoRecursos };
        if (fundadora.techInicial) civ.tecnologias.add(fundadora.techInicial);

        const radioInicial = fundadora.id === 'inca' ? 22 : 16;
        motorNiebla.revelarZona(civ.lat, civ.lon, radioInicial);
        motorCiv.actualizarCiudades(asentamientos);
        motorCiv.volarACivilizacion(civ.lat, civ.lon, 2, 12); // el globo entero, con la ciudad en el centro
      }
      if (hudEl) hudEl.style.display = 'grid';
      hud.refrescarPaneles();
      hud.mostrarAviso(`Has fundado ${fundadora.nombre}`);
    },
    onCargarPartida: async (datos) => {
      fundadoraActualId = datos.civilizacionFundadoraId || 'babylon';
      await gestorPartidas.aplicarInstantaneaAMotores(datos, {
        asentamientos,
        motorCosmos,
        motorHistoria,
        motorNiebla,
        motorCiv,
        motorExodo
      });
      partidaIniciada = true;
      if (hudEl) hudEl.style.display = 'grid';
      hud.refrescarPaneles();
      const fundadora = asentamientos.find((c) => c.id === fundadoraActualId);
      if (fundadora) {
        motorCiv.volarACivilizacion(fundadora.lat, fundadora.lon, 2, 12);
      }
      hud.mostrarAviso('Crónica restaurada. El Reloj Cósmico continúa.');
    }
  });
  selector.mostrar();

  document.getElementById('estado-partida').remove();

  // 10. Un paso por fotograma del globo. A pie en una ciudad o con el satélite abierto, la partida está en pausa.
  api.on('onTick', (delta, _transcurrido, modo) => {
    if (modo !== 'globe' || sateliteAbierto()) return;

    const diasAnteriores = motorCosmos.tiempoSimuladoDias;
    const telemetria = motorCosmos.actualizar(delta, true);
    sistemaSolar.anclar();

    motorHistoria.actualizar(motorCosmos.tiempoSimuladoDias - diasAnteriores);
    hud.actualizarTelemetria(telemetria);

    motorNiebla.actualizar(delta, asentamientos);
    motorExodo.actualizar(delta);
    shaderTierra.actualizar(delta, asentamientos);

    const eraMaxima = asentamientos.reduce((max, c) => Math.max(max, c.era || 1), 1);
    motorAudio.actualizar(api.geState.alt, motorCosmos.velocidadTiempo, eraMaxima);

    if (motorCosmos.tiempoSimuladoDias - diasUltimoAutoguardado >= 30) {
      autoguardar();
    }
  });
}

function sateliteAbierto() {
  return document.getElementById('gm3d-host').classList.contains('active');
}
