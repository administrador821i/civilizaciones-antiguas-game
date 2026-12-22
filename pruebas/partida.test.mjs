// node --test pruebas/partida.test.mjs   (Node 22.15 o posterior, sin instalar nada)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ // estas pruebas no dibujan: three se sustituye por un módulo vacío
  resolve: (nombre, contexto, siguiente) => nombre === 'three'
    ? { url: 'data:text/javascript,', shortCircuit: true }
    : siguiente(nombre, contexto)
});
const almacen = new Map();
globalThis.localStorage = { getItem: (k) => almacen.get(k) ?? null, setItem: (k, v) => almacen.set(k, String(v)) };

const { GestorPartidasJSON } = await import('../js/gestor_partidas.js');
const { MotorExodoEspacial } = await import('../js/exodo_espacial.js');
const { MotorHistoriaYEstrategia, ARBOL_TECNOLOGICO } = await import('../js/historia_estrategia.js');

const partida = () => ({
  version: 1,
  cosmos: { tiempoSimuladoDias: 10, velocidadTiempo: 2, eventosCompletados: [] },
  exploracion: { zonasReveladas: [{ lat: 1, lon: 2, radioGrados: 15 }] },
  exodo: { coloniasCompletadas: [{ planeta: 'marte', civilizacion: 'Ur' }] },
  asentamientos: [{
    id: 'ur', nombre: 'Ur', lat: 30, lon: 46, era: 2, tecnologias: [],
    recursos: { sustento: 1, piedra: 1, astronomia: 1, estabilidad: 1 }
  }]
});

test('valida la partida importada', () => {
  const g = new GestorPartidasJSON();
  assert.equal(g.validarEsquema(partida()), true);
  const mala = (cambio) => { const p = partida(); cambio(p); return g.validarEsquema(p); };
  assert.equal(mala((p) => { p.asentamientos[0].nombre = '<img src=x>'; }), false);
  assert.equal(mala((p) => { p.asentamientos[0].recursos.piedra = '1'; }), false);
  assert.equal(mala((p) => { p.exodo.coloniasCompletadas[0].planeta = 'toString'; }), false);
  assert.equal(mala((p) => { p.exploracion.zonasReveladas = [null]; }), false);
});

test('cada éxodo va a un destino nuevo y exige arquitectura_arcas', () => {
  const civ = { id: 'ur', nombre: 'Ur', era: 4, tecnologias: new Set(Object.keys(ARBOL_TECNOLOGICO)) };
  const historia = new MotorHistoriaYEstrategia([civ]);
  const exodo = new MotorExodoEspacial(null, {}, {}, {});
  const eventos = new Set(['oposicion_marte_sumeria', 'ciclo_venus_maya']);
  assert.equal(exodo.puedeIniciarExodo(civ, eventos, historia).planetaId, 'marte');
  exodo.coloniasCompletadas.push({ planeta: 'marte' });
  assert.equal(exodo.puedeIniciarExodo(civ, eventos, historia).planetaId, 'venus');
  civ.tecnologias.delete('arquitectura_arcas');
  assert.equal(exodo.puedeIniciarExodo(civ, eventos, historia), null);
});
