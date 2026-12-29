import { RELIQUIAS_OCULTAS } from './niebla_exploracion.js';
import { DESTINOS_EXODO } from './exodo_espacial.js';
import { ARBOL_TECNOLOGICO } from './historia_estrategia.js';

export function renderizarTarjetaEstrategica(civ, motorHistoria, eventosAstronomicosCompletados) {
  if (!motorHistoria) return '';
  const r = civ.recursos || { sustento: 0, piedra: 0, astronomia: 0, estabilidad: 100 };
  const crisis = motorHistoria.crisisActivas.get(civ.id);

  const siguienteTech = Object.values(ARBOL_TECNOLOGICO).find(
    (t) => !civ.tecnologias?.has(t.id)
  );
  const puedeInvestigar = siguienteTech
    ? motorHistoria.puedeInvestigar(civ, siguienteTech.id, eventosAstronomicosCompletados)
    : false;

  const bloqueCrisisHTML = crisis
    ? `
      <div style="margin-top:8px; padding:8px; border-radius:6px; background:rgba(239,68,68,0.16); border:1px solid #ef4444;">
        <div style="color:#fca5a5; font-weight:600; font-size:0.78rem;">
          ⚠ ${crisis.titulo} (${Math.ceil(crisis.diasRestantes)} días)
        </div>
        <div style="display:flex; flex-direction:column; gap:4px; margin-top:6px;">
          ${crisis.opciones.map((op) => `
            <button class="btn-hud" style="border-color:#fca5a5; color:#fff; text-align:left;"
              data-crisis-opcion="${civ.id}:${op.id}">
              ${op.etiqueta}
            </button>
          `).join('')}
        </div>
      </div>
    `
    : '';

  const bloqueTechHTML = siguienteTech
    ? `
      <div style="margin-top:7px; padding-top:6px; border-top:1px solid rgba(255,255,255,0.08); font-size:0.75rem;">
        <div style="color:var(--hud-cyan);">Investigación: <strong>${siguienteTech.nombre}</strong></div>
        <div style="color:var(--hud-muted);">
          Coste: ${siguienteTech.coste.sustento}🌾 · ${siguienteTech.coste.piedra}🪨 · ${siguienteTech.coste.astronomia}🔭
        </div>
        <button class="btn-hud" style="margin-top:5px; opacity:${puedeInvestigar ? 1 : 0.45};"
          ${puedeInvestigar ? '' : 'disabled'}
          data-investigar="${civ.id}:${siguienteTech.id}">
          Investigar Tecnología
        </button>
      </div>
    `
    : `<div style="margin-top:6px; color:#86efac; font-size:0.75rem;">✓ Árbol Tecnológico Completado</div>`;

  return `
    <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:4px; margin-top:6px; font-size:0.74rem; text-align:center; background:rgba(0,0,0,0.25); padding:5px; border-radius:6px;">
      <span title="Sustento">🌾 ${Math.floor(r.sustento)}</span>
      <span title="Piedra">🪨 ${Math.floor(r.piedra)}</span>
      <span title="Astronomía">🔭 ${Math.floor(r.astronomia)}</span>
      <span title="Estabilidad" style="color:${r.estabilidad < 35 ? '#f87171' : '#86efac'};">
        ⚖ ${Math.floor(r.estabilidad)}%
      </span>
    </div>
    ${civ.enRuinas
      ? `<button class="btn-hud" style="margin-top:6px; border-color:#f87171;" data-restaurar="${civ.id}">
           Reconstruir Ruinas (50🌾 50🪨)
         </button>`
      : bloqueTechHTML
    }
    ${bloqueCrisisHTML}
  `;
}

function igualarHijos(viejo, nuevo) {
  while (viejo.childNodes.length > nuevo.childNodes.length) viejo.lastChild.remove();
  [...nuevo.childNodes].forEach((n, i) => {
    const v = viejo.childNodes[i];
    if (!v) viejo.append(n);
    else if (v.nodeName !== n.nodeName) v.replaceWith(n);
    else if (n.nodeType !== Node.ELEMENT_NODE) { if (v.data !== n.data) v.data = n.data; }
    else {
      for (const { name } of [...v.attributes]) if (!n.hasAttribute(name)) v.removeAttribute(name);
      for (const { name, value } of n.attributes) if (v.getAttribute(name) !== value) v.setAttribute(name, value);
      igualarHijos(v, n);
    }
  });
}

export class ControladorHUDCodice {
  constructor(opciones) {
    this.asentamientos = opciones.asentamientos;
    this.motorCosmos = opciones.motorCosmos;
    this.motorCivilizaciones = opciones.motorCivilizaciones;
    this.motorNiebla = opciones.motorNiebla;
    this.motorExodo = opciones.motorExodo;
    this.motorHistoria = opciones.motorHistoria || null;
    this.motorAudio = opciones.motorAudio || null;
    this.onAbrirGmaps3D = opciones.onAbrirGmaps3D;

    this._construirDOM();
    this._vincularEventos();
    this.refrescarPaneles();
  }

  _construirDOM() {
    const hud = document.createElement('div');
    hud.id = 'hud-universo';
    hud.innerHTML = `
      <header class="panel-astrolabio barra-cosmica">
        <div class="control-tiempo">
          <strong>Reloj Cósmico</strong>
          <input id="hud-slider-tiempo" type="range" min="0" max="60" step="0.5" value="2">
          <span id="hud-valor-tiempo">2.0 d/s</span>
          <span id="hud-dia-actual" style="color: var(--hud-muted); font-size: 0.8rem;">Día 0</span>
        </div>
        <div id="hud-alineaciones" class="alineaciones-activas"></div>
      </header>

      <main class="zona-central">
        <aside class="panel-astrolabio panel-lateral">
          <h3>Cartografía y Expediciones</h3>
          <div style="font-size: 0.8rem; color: var(--hud-cyan);">
            Superficie revelada: <strong id="hud-porcentaje-mapa">0%</strong>
          </div>
          <div id="hud-lista-expediciones"></div>
        </aside>

        <aside class="panel-astrolabio panel-lateral">
          <h3>Códice Histórico y Éxodo</h3>
          <div id="hud-lista-codice"></div>
        </aside>
      </main>

      <div id="hud-toast" class="notificacion-banner"></div>
    `;
    document.body.appendChild(hud);
  }

  _vincularEventos() {
    // Los recursos crecen con el reloj: sin este refresco, los botones no se habilitarían.
    setInterval(() => { if (!document.hidden) this.refrescarPaneles(); }, 1000);
    const slider = document.getElementById('hud-slider-tiempo');
    const etiqueta = document.getElementById('hud-valor-tiempo');

    slider.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      this.motorCosmos.velocidadTiempo = val;
      etiqueta.textContent = `${val.toFixed(1)} d/s`;
    });

    window.addEventListener('exodo:coloniaEstablecida', (e) => {
      this.mostrarAviso(`Colonia establecida en ${e.detail.planeta.toUpperCase()}: ${e.detail.mision}`);
      this.refrescarPaneles();
    });
  }

  mostrarAviso(texto) {
    const toast = document.getElementById('hud-toast');
    if (!toast) return;
    toast.textContent = texto;
    toast.classList.add('visible');
    clearTimeout(this._timerToast);
    this._timerToast = setTimeout(() => toast.classList.remove('visible'), 4200);
  }

  actualizarTelemetria(telemetriaAlineaciones) {
    const diaEl = document.getElementById('hud-dia-actual');
    if (diaEl) {
      diaEl.textContent = `Año ${Math.floor(this.motorCosmos.tiempoSimuladoDias / 365.25)} · Día ${Math.floor(this.motorCosmos.tiempoSimuladoDias % 365.25)}`;
    }

    const contenedor = document.getElementById('hud-alineaciones');
    if (!contenedor) return;

    const html = telemetriaAlineaciones.map((item) => {
      const pct = Math.round(item.precision * 100);
      const clase = item.errorGrados <= 4.0 ? 'chip-alineacion resonancia' : 'chip-alineacion';
      return `
        <div class="${clase}">
          <div style="display:flex; justify-content:space-between;">
            <span>${item.titulo.split('(')[0].trim()}</span>
            <strong>${item.completado ? '✓' : `${item.errorGrados}°`}</strong>
          </div>
          <div class="barra-progreso"><span style="width:${pct}%"></span></div>
        </div>
      `;
    }).join('');
    if (html !== this._htmlAlineaciones) contenedor.innerHTML = this._htmlAlineaciones = html;
  }

  // Cambia solo lo distinto: los botones siguen siendo los mismos y no se escapan del puntero ni pierden el foco.
  _pintar(lista, html) {
    if (lista._html === html) return;
    lista._html = html;
    const nueva = lista.cloneNode(false);
    nueva.innerHTML = html;
    igualarHijos(lista, nueva);
  }

  refrescarPaneles() {
    const velocidad = this.motorCosmos.velocidadTiempo;
    document.getElementById('hud-slider-tiempo').value = velocidad;
    document.getElementById('hud-valor-tiempo').textContent = `${velocidad.toFixed(1)} d/s`;

    const pctEl = document.getElementById('hud-porcentaje-mapa');
    if (pctEl) pctEl.textContent = `${this.motorNiebla.obtenerPorcentajeExplorado()}%`;

    const listaExp = document.getElementById('hud-lista-expediciones');
    if (listaExp) {
      this._pintar(listaExp, RELIQUIAS_OCULTAS.map((rel) => {
        const descubierta = this.motorNiebla.reliquiasDescubiertas.has(rel.id);
        return `
          <div class="tarjeta-item">
            <strong>${descubierta ? rel.nombre : 'Enigma Cartográfico'}</strong>
            <div style="color: var(--hud-muted); font-size: 0.76rem; margin-top: 3px;">
              ${rel.pistaAstronomica}
            </div>
            <div class="acciones-tarjeta">
              ${descubierta
                ? `<button class="btn-hud" data-ciudad="${rel.id}">Ver ciudad</button>`
                : `<button class="btn-hud" data-expedicion="${rel.id}">Enviar Expedición</button>`
              }
            </div>
          </div>
        `;
      }).join(''));
    }

    const listaCodice = document.getElementById('hud-lista-codice');
    if (listaCodice) {
      this._pintar(listaCodice, this.asentamientos.map((civ) => {
        const destinoExodo = this.motorExodo.puedeIniciarExodo(
          civ,
          this.motorCosmos.eventosCompletados,
          this.motorHistoria
        );
        const clavePlaneta = destinoExodo
          ? Object.keys(DESTINOS_EXODO).find((k) => DESTINOS_EXODO[k] === destinoExodo)
          : null;

        return `
          <div class="tarjeta-item">
            <div style="display:flex; justify-content:space-between;">
              <strong>${civ.nombre}</strong>
              <span style="color: var(--hud-gold);">Era ${civ.era || 1}</span>
            </div>
            <div style="color: var(--hud-muted); font-size: 0.76rem; margin-top: 2px;">
              Lat ${civ.lat.toFixed(1)}°, Lon ${civ.lon.toFixed(1)}°
            </div>
            ${renderizarTarjetaEstrategica(civ, this.motorHistoria, this.motorCosmos.eventosCompletados)}
            <div class="acciones-tarjeta">
              <button class="btn-hud" data-ciudad="${civ.id}">Volar</button>
              <button class="btn-hud" data-entrar="${civ.id}">Entrar a pie</button>
              <button class="btn-hud" data-gmaps="${civ.id}">Terreno 3D</button>
              ${clavePlaneta
                ? `<button class="btn-hud exodo" data-exodo="${civ.id}:${clavePlaneta}">
                     Éxodo a ${clavePlaneta.toUpperCase()}
                   </button>`
                : ''
              }
            </div>
          </div>
        `;
      }).join(''));
    }

    this._enlazarBotonesDinamicos();
  }

  _enlazarBotonesDinamicos() {
    document.querySelectorAll('[data-ciudad]').forEach((btn) => {
      btn.onclick = () => this.motorCivilizaciones.verCiudad(btn.dataset.ciudad);
    });

    document.querySelectorAll('[data-entrar]').forEach((btn) => {
      btn.onclick = () => this.motorCivilizaciones.entrarEnCiudad(btn.dataset.entrar);
    });

    document.querySelectorAll('[data-expedicion]').forEach((btn) => {
      btn.onclick = () => {
        const reliquia = RELIQUIAS_OCULTAS.find((r) => r.id === btn.dataset.expedicion);
        const origen = this.asentamientos[0];
        if (reliquia && origen) {
          this.motorNiebla.despacharExpedicion(origen, reliquia, 6.5);
          this.mostrarAviso(`Expedición partida desde ${origen.nombre}: ${reliquia.pistaAstronomica}`);
        }
      };
    });

    document.querySelectorAll('[data-gmaps]').forEach((btn) => {
      btn.onclick = () => {
        const civ = this.asentamientos.find((c) => c.id === btn.dataset.gmaps);
        if (civ && typeof this.onAbrirGmaps3D === 'function') {
          this.onAbrirGmaps3D(civ);
        }
      };
    });

    document.querySelectorAll('[data-exodo]').forEach((btn) => {
      btn.onclick = () => {
        const [civId, clavePlaneta] = btn.dataset.exodo.split(':');
        const civ = this.asentamientos.find((c) => c.id === civId);
        if (civ) {
          this.motorExodo.lanzarMisionExodo(civ, clavePlaneta);
          this.motorAudio?.reproducirAcordeResonancia();
          this.mostrarAviso(`¡Arca espacial lanzada desde ${civ.nombre} hacia ${clavePlaneta.toUpperCase()}!`);
        }
      };
    });

    document.querySelectorAll('[data-investigar]').forEach((btn) => {
      btn.onclick = () => {
        if (!this.motorHistoria) return;
        const [civId, techId] = btn.dataset.investigar.split(':');
        const res = this.motorHistoria.investigarTecnologia(civId, techId, this.motorCosmos.eventosCompletados);
        this.mostrarAviso(res.mensaje);
        if (res.ok) this.motorAudio?.reproducirAcordeResonancia();
      };
    });

    document.querySelectorAll('[data-crisis-opcion]').forEach((btn) => {
      btn.onclick = () => {
        if (!this.motorHistoria) return;
        const [civId, opcionId] = btn.dataset.crisisOpcion.split(':');
        const res = this.motorHistoria.resolverDecisionCrisis(civId, opcionId);
        this.mostrarAviso(res.mensaje);
      };
    });

    document.querySelectorAll('[data-restaurar]').forEach((btn) => {
      btn.onclick = () => {
        if (!this.motorHistoria) return;
        if (this.motorHistoria.restaurarCivilizacionEnRuinas(btn.dataset.restaurar)) {
          this.mostrarAviso('¡La civilización ha resurgido de sus ruinas!');
        } else {
          this.mostrarAviso('Necesitas 50 de Sustento y 50 de Piedra para reconstruir.');
        }
      };
    });
  }
}
