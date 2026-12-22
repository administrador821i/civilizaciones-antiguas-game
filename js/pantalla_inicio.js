export const CIVILIZACIONES_FUNDADORAS = [
  {
    id: 'babylon',
    nombre: 'Mesopotamia (Babilonia)',
    subtitulo: 'Maestros del Zigurat y Efemérides Lunares',
    lat: 32.5422,
    lon: 44.4211,
    modeloInicial: 'Era2_Zigurat',
    eraInicial: 2,
    bonoTexto: '+35 Piedra inicial · Enfoque en Oposición de Marte',
    bonoRecursos: { sustento: 70, piedra: 85, astronomia: 30, estabilidad: 90 },
    techInicial: 'calendario_solar'
  },
  {
    id: 'egypt',
    nombre: 'Imperio Antiguo (Guiza)',
    subtitulo: 'Alineación Cardinal y Arquitectura Monumental',
    lat: 29.9792,
    lon: 31.1342,
    modeloInicial: 'Era2_Zigurat',
    eraInicial: 2,
    bonoTexto: '+40 Sustento inicial · Resistencia temprana a sequías',
    bonoRecursos: { sustento: 105, piedra: 75, astronomia: 25, estabilidad: 92 },
    techInicial: 'calendario_solar'
  },
  {
    id: 'chichen',
    nombre: 'Cultura Maya (Chichén Itzá)',
    subtitulo: 'Astrónomos del Ciclo Sinódico de Venus',
    lat: 20.6843,
    lon: -88.5678,
    modeloInicial: 'Era4_Observatorio',
    eraInicial: 2,
    bonoTexto: '+45 Astronomía inicial · Observatorio celeste activo',
    bonoRecursos: { sustento: 65, piedra: 55, astronomia: 65, estabilidad: 88 },
    techInicial: 'calendario_solar'
  },
  {
    id: 'inca',
    nombre: 'Imperio Inca (Machu Picchu)',
    subtitulo: 'Observadores de Solsticios en el Intihuatana',
    lat: -13.1631,
    lon: -72.5450,
    modeloInicial: 'Era1_Monolito',
    eraInicial: 1,
    bonoTexto: '+25% alcance de expediciones cartográficas iniciales',
    bonoRecursos: { sustento: 75, piedra: 65, astronomia: 40, estabilidad: 95 },
    techInicial: null
  }
];

export class PantallaInicioSelector {
  constructor({ gestorPartidas, motorCiv, onIniciarNuevaPartida, onCargarPartida }) {
    this.gestorPartidas = gestorPartidas;
    this.motorCiv = motorCiv;
    this.onIniciarNuevaPartida = onIniciarNuevaPartida;
    this.onCargarPartida = onCargarPartida;
    this.seleccionadaId = CIVILIZACIONES_FUNDADORAS[0].id;
    this.overlay = null;
  }

  mostrar() {
    this._inyectarEstilos();
    const partidaGuardada = this.gestorPartidas.obtenerAutoguardado();

    this.overlay = document.createElement('section');
    this.overlay.id = 'pantalla-inicio-civ';
    this.overlay.innerHTML = `
      <div class="inicio-contenedor">
        <header class="inicio-cabecera">
          <span class="inicio-etiqueta">ARQUEOASTRONOMÍA Y ÉXODO CÓSMICO</span>
          <h1>Civilizaciones Antiguas 3D</h1>
          <p>Selecciona tu civilización fundadora para cartografiar la Tierra, alinear los astros y proyectar tu legado hacia otros mundos.</p>
        </header>

        <div class="grid-civilizaciones">
          ${CIVILIZACIONES_FUNDADORAS.map((civ, idx) => `
            <article class="card-fundadora ${idx === 0 ? 'activa' : ''}" data-fundadora="${civ.id}">
              <div class="card-topo">
                <span class="badge-era">Era ${civ.eraInicial}</span>
                <span class="coords">${civ.lat.toFixed(1)}°, ${civ.lon.toFixed(1)}°</span>
              </div>
              <h3>${civ.nombre}</h3>
              <p class="subtitulo">${civ.subtitulo}</p>
              <div class="bono">${civ.bonoTexto}</div>
            </article>
          `).join('')}
        </div>

        <footer class="inicio-acciones">
          <button id="btn-comenzar-nueva" class="btn-principal">
            Fundar Civilización
          </button>

          ${partidaGuardada ? `
            <button id="btn-continuar-guardada" class="btn-secundario">
              Continuar Crónica (${new Date(partidaGuardada.fechaGuardado).toLocaleDateString()})
            </button>
          ` : ''}

          <label class="btn-secundario" style="cursor:pointer;">
            Importar JSON
            <input id="input-importar-inicio" type="file" accept=".json,application/json" hidden>
          </label>
        </footer>
        <div id="inicio-error" class="inicio-error"></div>
      </div>
    `;

    document.body.appendChild(this.overlay);
    this._vincularEventos(partidaGuardada);

    const primera = CIVILIZACIONES_FUNDADORAS[0];
    this.motorCiv.volarACivilizacion(primera.lat, primera.lon, 1.8, 14);
  }

  _vincularEventos(partidaGuardada) {
    this.overlay.querySelectorAll('.card-fundadora').forEach((card) => {
      card.addEventListener('click', () => {
        this.overlay.querySelectorAll('.card-fundadora').forEach((c) => c.classList.remove('activa'));
        card.classList.add('activa');
        this.seleccionadaId = card.dataset.fundadora;

        const civ = CIVILIZACIONES_FUNDADORAS.find((c) => c.id === this.seleccionadaId);
        if (civ) {
          this.motorCiv.volarACivilizacion(civ.lat, civ.lon, 1.5, 14);
        }
      });
    });

    document.getElementById('btn-comenzar-nueva')?.addEventListener('click', () => {
      const elegida = CIVILIZACIONES_FUNDADORAS.find((c) => c.id === this.seleccionadaId);
      this.cerrar();
      this.onIniciarNuevaPartida(elegida);
    });

    document.getElementById('btn-continuar-guardada')?.addEventListener('click', () => {
      if (!partidaGuardada) return;
      this.cerrar();
      this.onCargarPartida(partidaGuardada);
    });

    document.getElementById('input-importar-inicio')?.addEventListener('change', async (e) => {
      const archivo = e.target.files?.[0];
      const errorEl = document.getElementById('inicio-error');
      try {
        const datos = await this.gestorPartidas.importarDesdeArchivo(archivo);
        this.cerrar();
        this.onCargarPartida(datos);
      } catch (err) {
        if (errorEl) errorEl.textContent = err.message;
      }
    });
  }

  cerrar() {
    if (!this.overlay) return;
    this.overlay.style.opacity = '0';
    setTimeout(() => {
      this.overlay?.remove();
      this.overlay = null;
    }, 350);
  }

  _inyectarEstilos() {
    if (document.getElementById('estilos-pantalla-inicio')) return;
    const style = document.createElement('style');
    style.id = 'estilos-pantalla-inicio';
    style.textContent = `
      #pantalla-inicio-civ {
        position: fixed;
        inset: 0;
        z-index: 50;
        display: flex;
        align-items: center;
        justify-content: center;
        background: radial-gradient(circle at 50% 35%, rgba(11, 16, 28, 0.45), rgba(6, 9, 18, 0.88));
        backdrop-filter: blur(6px);
        color: #f8fafc;
        font-family: 'Segoe UI', system-ui, sans-serif;
        transition: opacity 0.35s ease;
        padding: 24px;
      }
      .inicio-contenedor {
        max-width: 960px;
        width: 100%;
        background: rgba(13, 19, 34, 0.84);
        border: 1px solid rgba(245, 197, 94, 0.35);
        border-radius: 16px;
        padding: 28px 32px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
      }
      .inicio-cabecera { text-align: center; margin-bottom: 22px; }
      .inicio-etiqueta { font-size: 0.75rem; letter-spacing: 0.16em; color: #f5c55e; font-weight: 600; }
      .inicio-cabecera h1 { margin: 6px 0 8px; font-size: 2rem; font-weight: 700; }
      .inicio-cabecera p { margin: 0 auto; max-width: 640px; color: #cbd5e1; font-size: 0.94rem; }
      .grid-civilizaciones {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(205px, 1fr));
        gap: 14px;
        margin-bottom: 24px;
      }
      .card-fundadora {
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 12px;
        padding: 14px;
        cursor: pointer;
        transition: transform 0.18s ease, border-color 0.18s ease, background 0.18s ease;
      }
      .card-fundadora:hover { transform: translateY(-3px); border-color: rgba(245, 197, 94, 0.6); }
      .card-fundadora.activa {
        background: rgba(245, 197, 94, 0.14);
        border-color: #f5c55e;
        box-shadow: 0 0 20px rgba(245, 197, 94, 0.22);
      }
      .card-topo { display: flex; justify-content: space-between; font-size: 0.74rem; color: #94a3b8; margin-bottom: 6px; }
      .badge-era { color: #f5c55e; font-weight: 600; }
      .card-fundadora h3 { margin: 0 0 6px; font-size: 1.02rem; }
      .card-fundadora .subtitulo { margin: 0 0 10px; font-size: 0.8rem; color: #cbd5e1; line-height: 1.35; }
      .card-fundadora .bono { font-size: 0.76rem; color: #38bdf8; border-top: 1px solid rgba(255, 255, 255, 0.08); padding-top: 8px; }
      .inicio-acciones { display: flex; justify-content: center; gap: 12px; flex-wrap: wrap; }
      .btn-principal {
        background: linear-gradient(135deg, #f5c55e, #d97706);
        color: #0f172a;
        font-weight: 700;
        border: none;
        border-radius: 8px;
        padding: 11px 24px;
        font-size: 0.95rem;
        cursor: pointer;
      }
      .btn-secundario {
        background: rgba(255, 255, 255, 0.07);
        color: #f1f5f9;
        border: 1px solid rgba(255, 255, 255, 0.22);
        border-radius: 8px;
        padding: 11px 18px;
        font-size: 0.9rem;
        cursor: pointer;
      }
      .inicio-error { text-align: center; color: #f87171; font-size: 0.82rem; margin-top: 10px; min-height: 18px; }
    `;
    document.head.appendChild(style);
  }
}
