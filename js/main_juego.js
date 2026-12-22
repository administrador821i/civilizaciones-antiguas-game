import * as THREE from 'three';
import { ASENTAMIENTOS_INICIALES, RADIOS_PLANETAS, RUTAS_ASSETS } from './config_extension.js';
import { MotorPlanetaYCivilizaciones } from './motor_civilizaciones.js';
import { MotorArqueoastronomia } from './arqueoastronomia.js';
import { configurarShaderTierraEvolutiva } from './shader_tierra_eras.js';
import { MotorExodoEspacial } from './exodo_espacial.js';
import { SistemaNieblaYExpediciones, sincronizarConGmaps3D } from './niebla_exploracion.js';
import { MotorHistoriaYEstrategia } from './historia_estrategia.js';
import { MotorAudioWeb } from './audio_espacial.js';
import { configurarPostProcesoWeb, registrarControlesDesktop } from './postproceso_web.js';
import { ControladorHUDCodice } from './ui_codice.js';
import { GestorPartidasJSON } from './gestor_partidas.js';
import { PantallaInicioSelector } from './pantalla_inicio.js';

export async function iniciarJuegoUnificado({ scene, camera, controls, renderer, cuerposCelestes, gmaps3D }) {
  const clock = new THREE.Clock();
  const radioTierra = RADIOS_PLANETAS.tierra;
  const asentamientos = structuredClone(ASENTAMIENTOS_INICIALES);

  // 1. Post-procesado óptico WebGL y Audio Web procedural
  const composer = configurarPostProcesoWeb(renderer, scene, camera);
  const motorAudio = new MotorAudioWeb();
  window.addEventListener('pointerdown', () => motorAudio.inicializar(), { once: true });

  // 2. Motor de monumentos instanciados y atmósfera Fresnel
  const motorCiv = new MotorPlanetaYCivilizaciones(cuerposCelestes.tierra, camera, controls, radioTierra);
  const matAtmosfera = motorCiv.crearAtmosferaFresnel();
  await motorCiv.desplegarCivilizaciones(RUTAS_ASSETS.glbMonumentos, asentamientos);

  // 3. Shader evolutivo en tierra.glb
  const shaderTierra = configurarShaderTierraEvolutiva(cuerposCelestes.tierra);

  // 4. Motor de estrategia, recursos, tecnologías y crisis paleoclimáticas
  let hud = null;
  const motorHistoria = new MotorHistoriaYEstrategia(asentamientos, {
    onCambioEstado: () => hud?.refrescarPaneles(),
    onCrisisDisparada: (crisis, civ) => {
      hud?.mostrarAviso(`¡ALERTA EN ${civ.nombre.toUpperCase()}: ${crisis.titulo}!`);
      motorCiv.volarACivilizacion(civ.lat, civ.lon, 1.1, 2.0);
      hud?.refrescarPaneles();
    },
    onEvolucionModelo: async () => {
      await motorCiv.desplegarCivilizaciones(RUTAS_ASSETS.glbMonumentos, asentamientos);
    }
  });

  // 5. Niebla cartográfica y expediciones
  const motorNiebla = new SistemaNieblaYExpediciones(cuerposCelestes.tierra, radioTierra, motorCiv, async (reliquia) => {
    await motorCiv.desplegarCivilizaciones(RUTAS_ASSETS.glbMonumentos, asentamientos);
    hud?.mostrarAviso(`¡Descubrimiento arqueológico: ${reliquia.nombre}!`);
    hud?.refrescarPaneles();
  });

  asentamientos.forEach((civ) => motorNiebla.revelarZona(civ.lat, civ.lon, 15));

  // 6. Motor de arqueoastronomía
  const motorCosmos = new MotorArqueoastronomia(scene, cuerposCelestes, async (evento) => {
    const civ = asentamientos.find((c) => c.id === evento.civilizacionId);
    if (civ) {
      civ.era = evento.eraDesbloqueada;
      civ.modelo = evento.modeloRecompensa;
      await motorCiv.desplegarCivilizaciones(RUTAS_ASSETS.glbMonumentos, asentamientos);
      motorCiv.volarACivilizacion(civ.lat, civ.lon, 0.8, 2.2);
    }
    motorAudio.reproducirAcordeResonancia();
    hud?.mostrarAviso(`Alineación completada: ${evento.titulo}`);
    hud?.refrescarPaneles();
  });

  // 7. Motor de éxodo espacial
  const arquetipos = {};
  motorCiv.instancedMeshes.forEach((mesh, nombre) => {
    arquetipos[nombre] = { geometry: mesh.geometry, material: mesh.material };
  });
  const motorExodo = new MotorExodoEspacial(scene, cuerposCelestes, arquetipos, RADIOS_PLANETAS);

  // 8. HUD diegético y atajos de escritorio
  hud = new ControladorHUDCodice({
    asentamientos,
    motorCosmos,
    motorCivilizaciones: motorCiv,
    motorNiebla,
    motorExodo,
    motorHistoria,
    motorAudio,
    onAbrirGmaps3D: (civ) => sincronizarConGmaps3D(civ, gmaps3D)
  });

  registrarControlesDesktop({
    asentamientos,
    motorCiv,
    motorCosmos,
    motorAudio,
    hud
  });

  // 9. Persistencia JSON y Pantalla de Inicio
  const gestorPartidas = new GestorPartidasJSON();
  let fundadoraActualId = 'ur';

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
          motorExodo,
          rutaGlbMonumentos: RUTAS_ASSETS.glbMonumentos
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

  let partidaIniciada = false; // con el selector abierto el tiempo no corre ni se autoguarda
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
        asentamientos, motorCosmos, motorHistoria, motorNiebla, motorCiv, motorExodo,
        rutaGlbMonumentos: RUTAS_ASSETS.glbMonumentos
      });
      localStorage.removeItem('civ_reliquias_v1');
      partidaIniciada = true;
      const civ = asentamientos.find((c) => c.id === fundadora.id);
      if (civ) {
        civ.era = fundadora.eraInicial;
        civ.modelo = fundadora.modeloInicial;
        civ.recursos = { ...fundadora.bonoRecursos };
        if (fundadora.techInicial) civ.tecnologias.add(fundadora.techInicial);

        const radioInicial = fundadora.id === 'stonehenge' ? 22 : 16;
        motorNiebla.revelarZona(civ.lat, civ.lon, radioInicial);
        await motorCiv.desplegarCivilizaciones(RUTAS_ASSETS.glbMonumentos, asentamientos);
        motorCiv.volarACivilizacion(civ.lat, civ.lon, 1.05, 2.0);
      }
      if (hudEl) hudEl.style.display = 'grid';
      hud.refrescarPaneles();
      hud.mostrarAviso(`Has fundado ${fundadora.nombre}`);
    },
    onCargarPartida: async (datos) => {
      fundadoraActualId = datos.civilizacionFundadoraId || 'ur';
      await gestorPartidas.aplicarInstantaneaAMotores(datos, {
        asentamientos,
        motorCosmos,
        motorHistoria,
        motorNiebla,
        motorCiv,
        motorExodo,
        rutaGlbMonumentos: RUTAS_ASSETS.glbMonumentos
      });
      partidaIniciada = true;
      if (hudEl) hudEl.style.display = 'grid';
      hud.refrescarPaneles();
      hud.mostrarAviso('Crónica restaurada. El Reloj Cósmico continúa.');
    }
  });
  selector.mostrar();

  // 10. Bucle principal de simulación y renderizado
  function bucle() {
    requestAnimationFrame(bucle);
    const delta = Math.min(clock.getDelta(), 0.1);
    if (document.body.classList.contains('satelite')) return; // tapado por el mapa: partida en pausa

    const diasAnteriores = motorCosmos.tiempoSimuladoDias;
    const telemetria = motorCosmos.actualizar(partidaIniciada ? delta : 0, true);
    const deltaDias = motorCosmos.tiempoSimuladoDias - diasAnteriores;

    motorHistoria.actualizar(deltaDias);
    hud.actualizarTelemetria(telemetria);

    motorNiebla.actualizar(delta, asentamientos);
    motorExodo.actualizar(delta);
    motorCiv.actualizar(delta);

    const posSol = new THREE.Vector3();
    const posTierra = new THREE.Vector3();
    cuerposCelestes.sol?.getWorldPosition(posSol);
    cuerposCelestes.tierra?.getWorldPosition(posTierra);
    matAtmosfera.uniforms.uSunDir.value.copy(posSol).sub(posTierra).normalize();
    shaderTierra.actualizar(delta, posSol, posTierra, asentamientos);

    const distanciaSuperficie = Math.max(0, camera.position.distanceTo(posTierra) - radioTierra);
    const eraMaxima = asentamientos.reduce((max, c) => Math.max(max, c.era || 1), 1);
    motorAudio.actualizar(distanciaSuperficie, motorCosmos.velocidadTiempo, eraMaxima);

    if (motorCosmos.tiempoSimuladoDias - diasUltimoAutoguardado >= 30) {
      autoguardar();
    }

    composer.render();
  }

  bucle();
}
