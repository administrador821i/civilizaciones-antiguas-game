export const ARBOL_TECNOLOGICO = {
  calendario_solar: {
    id: 'calendario_solar',
    nombre: 'Calendario Solar y Solsticios',
    eraRequerida: 1,
    rama: 'Astronomía',
    coste: { sustento: 40, piedra: 25, astronomia: 15 },
    requisitosTech: [],
    alineacionRequerida: null,
    descripcion: 'Permite predecir crecidas fluviales y ciclos de siembra mediante alineación megalítica.',
    efecto: {
      bonoSustento: 1.35,
      resistenciaSequia: 0.35
    }
  },
  hidraulica_monumental: {
    id: 'hidraulica_monumental',
    nombre: 'Ingeniería Hidráulica y Canales',
    eraRequerida: 2,
    rama: 'Infraestructura',
    coste: { sustento: 75, piedra: 90, astronomia: 30 },
    requisitosTech: ['calendario_solar'],
    alineacionRequerida: null,
    descripcion: 'Redes de irrigación y embalses escalonados que inmunizan frente a megasequías.',
    efecto: {
      bonoSustento: 1.6,
      bonoPiedra: 1.25,
      resistenciaSequia: 0.85
    }
  },
  efemerides_planetarias: {
    id: 'efemerides_planetarias',
    nombre: 'Tablas de Efemérides Planetarias',
    eraRequerida: 2,
    rama: 'Astronomía',
    coste: { sustento: 60, piedra: 60, astronomia: 85 },
    requisitosTech: ['calendario_solar'],
    alineacionRequerida: 'ciclo_venus_maya',
    descripcion: 'Registro matemático de ciclos sinódicos que acelera el avance de eras.',
    efecto: {
      bonoAstronomia: 1.85,
      mejoraModelo: 'Era4_Observatorio'
    }
  },
  metalurgia_celeste: {
    id: 'metalurgia_celeste',
    nombre: 'Aleaciones Meteóricas y Óptica',
    eraRequerida: 3,
    rama: 'Ciencia',
    coste: { sustento: 120, piedra: 160, astronomia: 140 },
    requisitosTech: ['hidraulica_monumental', 'efemerides_planetarias'],
    alineacionRequerida: 'oposicion_marte_sumeria',
    descripcion: 'Instrumentos de precisión y aleaciones ligeras necesarias para estructuras presurizadas.',
    efecto: {
      bonoPiedra: 1.5,
      bonoAstronomia: 1.5,
      resistenciaImpacto: 0.75
    }
  },
  arquitectura_arcas: {
    id: 'arquitectura_arcas',
    nombre: 'Propulsión Orbital y Cúpulas Biosféricas',
    eraRequerida: 4,
    rama: 'Éxodo',
    coste: { sustento: 220, piedra: 280, astronomia: 260 },
    requisitosTech: ['metalurgia_celeste'],
    alineacionRequerida: 'gran_sicigia_exterior',
    descripcion: 'Desbloquea el lanzamiento de naves arca hacia Marte, Venus o la Luna.',
    efecto: {
      desbloqueaExodo: true
    }
  }
};

export const CATALOGO_CRISIS = [
  {
    id: 'megasequia_42ka',
    titulo: 'Megasequía del Ciclo 4.2 ka',
    descripcion: 'Una anomalía atmosférica reduce drásticamente las lluvias y amenaza las cosechas.',
    drenajePorDia: { sustento: -0.9, estabilidad: -0.35 },
    duracionDias: 45,
    opciones: [
      {
        id: 'activar_canales',
        etiqueta: 'Abrir reservas hidráulicas',
        techRequerida: 'hidraulica_monumental',
        coste: { piedra: 20 },
        impactoInmediato: { sustento: 35, estabilidad: 15 },
        mitigacion: 0.9
      },
      {
        id: 'racionamiento',
        etiqueta: 'Racionamiento estricto y culto solar',
        techRequerida: null,
        coste: { piedra: 35, astronomia: 15 },
        impactoInmediato: { sustento: 15, estabilidad: -8 },
        mitigacion: 0.45
      }
    ]
  },
  {
    id: 'invierno_volcanico',
    titulo: 'Velo de Ceniza Estratosférica',
    descripcion: 'Una erupción distante oscurece el cielo, bloqueando la observación astronómica y enfriando el clima.',
    drenajePorDia: { sustento: -0.55, astronomia: -0.65, estabilidad: -0.25 },
    duracionDias: 38,
    opciones: [
      {
        id: 'calculo_efemerides',
        etiqueta: 'Navegar por tablas de efemérides',
        techRequerida: 'efemerides_planetarias',
        coste: { sustento: 25 },
        impactoInmediato: { astronomia: 30, estabilidad: 12 },
        mitigacion: 0.85
      },
      {
        id: 'refugios_piedra',
        etiqueta: 'Reforzar graneros subterráneos',
        techRequerida: null,
        coste: { piedra: 45 },
        impactoInmediato: { sustento: 20, estabilidad: -5 },
        mitigacion: 0.4
      }
    ]
  },
  {
    id: 'enjambre_meteorico',
    titulo: 'Tormenta de Bólidos Tauridas',
    descripcion: 'Fragmentos cometarios impactan en la región causando pánico y daños estructurales.',
    drenajePorDia: { piedra: -0.8, estabilidad: -0.5 },
    duracionDias: 25,
    opciones: [
      {
        id: 'refuerzo_aleacion',
        etiqueta: 'Blindar observatorios y murallas',
        techRequerida: 'metalurgia_celeste',
        coste: { piedra: 30, astronomia: 20 },
        impactoInmediato: { estabilidad: 20 },
        mitigacion: 0.9
      },
      {
        id: 'reconstruccion_emergencia',
        etiqueta: 'Movilizar mano de obra',
        techRequerida: null,
        coste: { sustento: 40 },
        impactoInmediato: { piedra: 15, estabilidad: -10 },
        mitigacion: 0.5
      }
    ]
  }
];

export class MotorHistoriaYEstrategia {
  constructor(asentamientos, opciones = {}) {
    this.asentamientos = asentamientos;
    this.onCambioEstado = opciones.onCambioEstado || (() => {});
    this.onCrisisDisparada = opciones.onCrisisDisparada || (() => {});
    this.onEvolucionModelo = opciones.onEvolucionModelo || (() => {});

    this.crisisActivas = new Map();
    this.diasAcumulados = 0;
    this.ultimoChequeoCrisis = 0;

    this._inicializarEstadosCivilizaciones();
  }

  _inicializarEstadosCivilizaciones() {
    const guardado = this._cargarPersistencia();

    for (const civ of this.asentamientos) {
      const previo = guardado[civ.id];
      civ.recursos = previo?.recursos || civ.recursos || {
        sustento: 65,
        piedra: 50,
        astronomia: 20,
        estabilidad: 85
      };
      civ.tecnologias = new Set(previo?.tecnologias || (civ.tecnologias ? [...civ.tecnologias] : []));
      civ.enRuinas = Boolean(previo?.enRuinas);
      civ.cronicasDesbloqueadas = previo?.cronicasDesbloqueadas || [
        `Fundación de ${civ.nombre}: primeros registros del horizonte celeste.`
      ];
    }
  }

  _cargarPersistencia() {
    try {
      return JSON.parse(localStorage.getItem('civ_historia_progreso_v1') || '{}');
    } catch {
      return {};
    }
  }

  guardarProgreso() {
    const serializado = {};
    for (const civ of this.asentamientos) {
      serializado[civ.id] = {
        recursos: civ.recursos,
        tecnologias: [...civ.tecnologias],
        enRuinas: civ.enRuinas,
        cronicasDesbloqueadas: civ.cronicasDesbloqueadas
      };
    }
    localStorage.setItem('civ_historia_progreso_v1', JSON.stringify(serializado));
  }

  obtenerMultiplicadores(civ) {
    const eraFactor = 1 + ((civ.era || 1) - 1) * 0.25;
    let mult = {
      sustento: eraFactor,
      piedra: eraFactor,
      astronomia: eraFactor
    };

    for (const techId of civ.tecnologias) {
      const tech = ARBOL_TECNOLOGICO[techId];
      if (!tech) continue;
      if (tech.efecto.bonoSustento) mult.sustento *= tech.efecto.bonoSustento;
      if (tech.efecto.bonoPiedra) mult.piedra *= tech.efecto.bonoPiedra;
      if (tech.efecto.bonoAstronomia) mult.astronomia *= tech.efecto.bonoAstronomia;
    }

    if (civ.enRuinas) {
      mult.sustento *= 0.35;
      mult.piedra *= 0.35;
      mult.astronomia *= 0.2;
    }

    return mult;
  }

  actualizar(deltaDias) {
    if (deltaDias <= 0) return;
    this.diasAcumulados += deltaDias;

    for (const civ of this.asentamientos) {
      const mult = this.obtenerMultiplicadores(civ);

      civ.recursos.sustento += 0.42 * mult.sustento * deltaDias;
      civ.recursos.piedra += 0.34 * mult.piedra * deltaDias;
      civ.recursos.astronomia += 0.28 * mult.astronomia * deltaDias;

      if (civ.recursos.sustento > 40 && !this.crisisActivas.has(civ.id)) {
        civ.recursos.estabilidad = Math.min(100, civ.recursos.estabilidad + 0.12 * deltaDias);
      }

      const crisis = this.crisisActivas.get(civ.id);
      if (crisis) {
        const factorDano = 1 - crisis.mitigacionAplicada;
        civ.recursos.sustento = Math.max(0, civ.recursos.sustento + (crisis.drenajePorDia.sustento || 0) * factorDano * deltaDias);
        civ.recursos.piedra = Math.max(0, civ.recursos.piedra + (crisis.drenajePorDia.piedra || 0) * factorDano * deltaDias);
        civ.recursos.astronomia = Math.max(0, civ.recursos.astronomia + (crisis.drenajePorDia.astronomia || 0) * factorDano * deltaDias);
        civ.recursos.estabilidad = Math.max(0, civ.recursos.estabilidad + (crisis.drenajePorDia.estabilidad || 0) * factorDano * deltaDias);

        crisis.diasRestantes -= deltaDias;

        if (civ.recursos.estabilidad <= 0 && !civ.enRuinas) {
          civ.enRuinas = true;
          civ.modelo = 'Era1_Monolito';
          civ.cronicasDesbloqueadas.push(`Colapso de ${civ.nombre} durante ${crisis.titulo}.`);
          this.onEvolucionModelo(civ);
        }

        if (crisis.diasRestantes <= 0) {
          this.crisisActivas.delete(civ.id);
          civ.cronicasDesbloqueadas.push(`${civ.nombre} superó ${crisis.titulo}.`);
          this.guardarProgreso();
          this.onCambioEstado();
        }
      }
    }

    if (this.diasAcumulados - this.ultimoChequeoCrisis >= 90) {
      this.ultimoChequeoCrisis = this.diasAcumulados;
      this._evaluarNuevaCrisis();
    }
  }

  _evaluarNuevaCrisis() {
    const candidatas = this.asentamientos.filter((c) => !this.crisisActivas.has(c.id) && !c.enRuinas);
    if (candidatas.length === 0 || Math.random() > 0.65) return;

    const objetivo = candidatas[Math.floor(Math.random() * candidatas.length)];
    const plantilla = CATALOGO_CRISIS[Math.floor(Math.random() * CATALOGO_CRISIS.length)];

    const instanciaCrisis = {
      ...structuredClone(plantilla),
      civId: objetivo.id,
      civNombre: objetivo.nombre,
      diasRestantes: plantilla.duracionDias,
      mitigacionAplicada: 0
    };

    this.crisisActivas.set(objetivo.id, instanciaCrisis);
    this.onCrisisDisparada(instanciaCrisis, objetivo);
  }

  resolverDecisionCrisis(civId, opcionId) {
    const crisis = this.crisisActivas.get(civId);
    const civ = this.asentamientos.find((c) => c.id === civId);
    if (!crisis || !civ) return { ok: false, mensaje: 'Crisis no encontrada' };

    const opcion = crisis.opciones.find((o) => o.id === opcionId);
    if (!opcion) return { ok: false, mensaje: 'Opción inválida' };

    if (opcion.techRequerida && !civ.tecnologias.has(opcion.techRequerida)) {
      return { ok: false, mensaje: `Requiere investigar: ${ARBOL_TECNOLOGICO[opcion.techRequerida]?.nombre}` };
    }

    for (const [rec, cantidad] of Object.entries(opcion.coste || {})) {
      if ((civ.recursos[rec] || 0) < cantidad) {
        return { ok: false, mensaje: `Falta ${rec} (${cantidad} requeridos)` };
      }
    }
    for (const [rec, cantidad] of Object.entries(opcion.coste || {})) {
      civ.recursos[rec] -= cantidad;
    }

    for (const [rec, delta] of Object.entries(opcion.impactoInmediato || {})) {
      civ.recursos[rec] = Math.min(1000, Math.max(0, (civ.recursos[rec] || 0) + delta));
    }
    crisis.mitigacionAplicada = Math.max(crisis.mitigacionAplicada, opcion.mitigacion);

    this.guardarProgreso();
    this.onCambioEstado();
    return { ok: true, mensaje: `Respuesta aplicada en ${civ.nombre}: ${opcion.etiqueta}` };
  }

  puedeInvestigar(civ, techId, eventosAstronomicosCompletados) {
    const tech = ARBOL_TECNOLOGICO[techId];
    if (!tech || civ.tecnologias.has(techId) || civ.enRuinas) return false;
    if ((civ.era || 1) < tech.eraRequerida) return false;

    for (const req of tech.requisitosTech) {
      if (!civ.tecnologias.has(req)) return false;
    }
    if (tech.alineacionRequerida && !eventosAstronomicosCompletados.has(tech.alineacionRequerida)) {
      return false;
    }
    for (const [rec, cant] of Object.entries(tech.coste)) {
      if ((civ.recursos[rec] || 0) < cant) return false;
    }
    return true;
  }

  investigarTecnologia(civId, techId, eventosAstronomicosCompletados) {
    const civ = this.asentamientos.find((c) => c.id === civId);
    const tech = ARBOL_TECNOLOGICO[techId];
    if (!civ || !tech) return { ok: false, mensaje: 'Tecnología o civilización inválida' };

    if (!this.puedeInvestigar(civ, techId, eventosAstronomicosCompletados)) {
      return { ok: false, mensaje: 'Requisitos o recursos insuficientes' };
    }

    for (const [rec, cant] of Object.entries(tech.coste)) {
      civ.recursos[rec] -= cant;
    }

    civ.tecnologias.add(techId);
    civ.cronicasDesbloqueadas.push(`Avance científico en ${civ.nombre}: ${tech.nombre}.`);

    if (tech.efecto.mejoraModelo) {
      civ.modelo = tech.efecto.mejoraModelo;
      this.onEvolucionModelo(civ);
    }

    this.guardarProgreso();
    this.onCambioEstado();
    return { ok: true, mensaje: `¡${civ.nombre} ha desarrollado ${tech.nombre}!`, tech };
  }

  restaurarCivilizacionEnRuinas(civId) {
    const civ = this.asentamientos.find((c) => c.id === civId);
    if (!civ || !civ.enRuinas) return false;
    if (civ.recursos.sustento < 50 || civ.recursos.piedra < 50) return false;

    civ.recursos.sustento -= 50;
    civ.recursos.piedra -= 50;
    civ.recursos.estabilidad = 55;
    civ.enRuinas = false;
    civ.modelo = (civ.era || 1) >= 4 ? 'Era4_Observatorio' : 'Era2_Zigurat';
    civ.cronicasDesbloqueadas.push(`Renacimiento de ${civ.nombre} tras reconstruir sus monumentos.`);

    this.guardarProgreso();
    this.onEvolucionModelo(civ);
    this.onCambioEstado();
    return true;
  }

  estaListaParaExodo(civ) {
    return (
      !civ.enRuinas &&
      !this.crisisActivas.has(civ.id) &&
      civ.tecnologias.has('arquitectura_arcas')
    );
  }
}
