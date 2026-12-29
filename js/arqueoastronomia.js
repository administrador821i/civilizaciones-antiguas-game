import * as THREE from 'three';

// Aleja las órbitas sin cambiar ningún ángulo: con los radios de base, Venus y Marte
// atravesarían la Tierra justo en la conjunción y la oposición que hay que observar.
const ESCALA_ORBITAS = 3;
const GIRO_PLANETAS = 0.05; // rad/s
const GIRO_TIERRA = 0.01; // un día dura unos 10 minutos, vaya como vaya el reloj

export class MotorArqueoastronomia {
  constructor(scene, cuerposCelestes, onEventoDesbloqueado) {
    this.scene = scene;
    this.cuerpos = cuerposCelestes;
    this.onEventoDesbloqueado = onEventoDesbloqueado;

    this.tiempoSimuladoDias = 0;
    this.velocidadTiempo = 2.0;
    this.eventosCompletados = new Set();
    this.giroTierra = 0;
    this.giroPendiente = 0;

    this.orbitas = {
      mercurio: { radio: 18, periodo: 87.97, faseInicial: 0.4 },
      venus:    { radio: 26, periodo: 224.70, faseInicial: 1.8 },
      tierra:   { radio: 36, periodo: 365.25, faseInicial: 0.0 },
      marte:    { radio: 48, periodo: 686.98, faseInicial: 2.7 },
      jupiter:  { radio: 68, periodo: 4332.59, faseInicial: 4.1 },
      saturno:  { radio: 88, periodo: 10759.22, faseInicial: 5.2 },
      luna:     { radio: 5.8, periodo: 27.32, faseInicial: 2.2, centro: 'tierra' } // después de la Tierra
    };

    this.alineacionesObjetivo = [
      {
        id: 'ciclo_venus_maya',
        titulo: 'Conjunción Inferior de Venus (Códice de Dresde)',
        civilizacionId: 'chichen',
        tipo: 'conjuncion_geocentrica',
        astroA: 'sol',
        astroB: 'venus',
        toleranciaGrados: 3.2,
        eraDesbloqueada: 4,
        modeloRecompensa: 'Era4_Observatorio'
      },
      {
        id: 'oposicion_marte_sumeria',
        titulo: 'Oposición de Nergal (Marte en Perigeo)',
        civilizacionId: 'babylon',
        tipo: 'oposicion_geocentrica',
        astroA: 'sol',
        astroB: 'marte',
        toleranciaGrados: 4.0,
        eraDesbloqueada: 3,
        modeloRecompensa: 'Era2_Zigurat'
      },
      {
        id: 'gran_sicigia_exterior',
        titulo: 'Gran Conjunción Júpiter-Saturno',
        civilizacionId: 'egypt',
        tipo: 'conjuncion_geocentrica',
        astroA: 'jupiter',
        astroB: 'saturno',
        toleranciaGrados: 3.5,
        eraDesbloqueada: 4,
        modeloRecompensa: 'Era4_Observatorio'
      }
    ];

    this._crearHazResonancia();
  }

  _crearHazResonancia() {
    const geometria = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3()
    ]);
    const material = new THREE.LineBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.0
    });
    this.lineaResonancia = new THREE.Line(geometria, material);
    this.lineaResonancia.frustumCulled = false;
    this.scene.add(this.lineaResonancia);
  }

  actualizar(deltaSeg, moverOrbitasProceduralmente = true) {
    this.tiempoSimuladoDias += deltaSeg * this.velocidadTiempo;

    if (moverOrbitasProceduralmente) {
      for (const [nombre, orb] of Object.entries(this.orbitas)) {
        const malla = this.cuerpos[nombre];
        if (!malla) continue;

        const angulo = orb.faseInicial + (2 * Math.PI * this.tiempoSimuladoDias) / orb.periodo;
        const centro = this.cuerpos[orb.centro || 'sol']?.position ?? new THREE.Vector3();
        const radio = orb.radio * ESCALA_ORBITAS;
        malla.position.set(
          centro.x + Math.cos(angulo) * radio,
          centro.y,
          centro.z + Math.sin(angulo) * radio
        );
        if (nombre === 'tierra') {
          this._girarTierra(deltaSeg);
          malla.rotation.y = this.giroTierra - angulo; // sin restar la órbita, a 60 d/s el Sol daría vueltas al globo
        } else if (this.velocidadTiempo > 0) {
          malla.rotation.y += deltaSeg * GIRO_PLANETAS;
        }
      }
    }

    return this.evaluarAlineaciones();
  }

  // Lleva el Sol a media mañana de una longitud en lo que dura un vuelo, por el lado corto.
  ponerDeDia(lon) {
    const vuelta = 2 * Math.PI;
    const falta = -THREE.MathUtils.degToRad(lon + 40 + 180) - this.giroTierra;
    this.giroPendiente = falta - vuelta * Math.round(falta / vuelta);
  }

  _girarTierra(deltaSeg) {
    const paso = this.giroPendiente * Math.min(1, deltaSeg * 3);
    this.giroPendiente -= paso;
    this.giroTierra += paso + (this.velocidadTiempo > 0 ? deltaSeg * GIRO_TIERRA : 0);
  }

  calcularElongacionGrados(nombreAstroA, nombreAstroB) {
    const tierra = this.cuerpos.tierra;
    const astroA = this.cuerpos[nombreAstroA];
    const astroB = this.cuerpos[nombreAstroB];
    if (!tierra || !astroA || !astroB) return null;

    const pTierra = new THREE.Vector3();
    const pA = new THREE.Vector3();
    const pB = new THREE.Vector3();

    tierra.getWorldPosition(pTierra);
    astroA.getWorldPosition(pA);
    astroB.getWorldPosition(pB);

    const dirA = pA.clone().sub(pTierra).normalize();
    const dirB = pB.clone().sub(pTierra).normalize();

    const dot = THREE.MathUtils.clamp(dirA.dot(dirB), -1.0, 1.0);
    return THREE.MathUtils.radToDeg(Math.acos(dot));
  }

  calcularElevacionEnMonumento(lat, lon, nombreAstro) {
    const tierra = this.cuerpos.tierra;
    const astro = this.cuerpos[nombreAstro];
    if (!tierra || !astro) return -90;

    const phi = THREE.MathUtils.degToRad(90 - lat);
    const theta = THREE.MathUtils.degToRad(lon + 180);
    const normalLocal = new THREE.Vector3(
      -Math.sin(phi) * Math.cos(theta),
       Math.cos(phi),
       Math.sin(phi) * Math.sin(theta)
    ).normalize();

    const normalMundo = normalLocal.applyQuaternion(tierra.getWorldQuaternion(new THREE.Quaternion()));

    const pTierra = new THREE.Vector3();
    const pAstro = new THREE.Vector3();
    tierra.getWorldPosition(pTierra);
    astro.getWorldPosition(pAstro);

    const dirAstro = pAstro.sub(pTierra).normalize();
    const senoElevacion = THREE.MathUtils.clamp(normalMundo.dot(dirAstro), -1.0, 1.0);
    return THREE.MathUtils.radToDeg(Math.asin(senoElevacion));
  }

  evaluarAlineaciones() {
    const telemetria = [];

    for (const evento of this.alineacionesObjetivo) {
      const angulo = this.calcularElongacionGrados(evento.astroA, evento.astroB);
      if (angulo === null) continue;

      const errorGrados = evento.tipo === 'conjuncion_geocentrica'
        ? angulo
        : Math.abs(180.0 - angulo);

      const precision = Math.max(0, 1 - errorGrados / 25.0);
      telemetria.push({
        id: evento.id,
        titulo: evento.titulo,
        errorGrados: Number(errorGrados.toFixed(2)),
        precision: Number(precision.toFixed(3)),
        completado: this.eventosCompletados.has(evento.id)
      });

      if (errorGrados <= evento.toleranciaGrados) {
        this._mostrarHazEntreAstros(evento.astroA, evento.astroB);

        if (!this.eventosCompletados.has(evento.id)) {
          this.eventosCompletados.add(evento.id);
          if (typeof this.onEventoDesbloqueado === 'function') {
            this.onEventoDesbloqueado(evento);
          }
        }
      }
    }

    const hayActiva = telemetria.some((t) => t.errorGrados <= 4.0);
    if (!hayActiva && this.lineaResonancia.material.opacity > 0) {
      this.lineaResonancia.material.opacity = Math.max(0, this.lineaResonancia.material.opacity - 0.03);
    }

    return telemetria;
  }

  _mostrarHazEntreAstros(nombreA, nombreB) {
    const pTierra = new THREE.Vector3();
    const pA = new THREE.Vector3();
    const pB = new THREE.Vector3();

    this.cuerpos.tierra.getWorldPosition(pTierra);
    this.cuerpos[nombreA].getWorldPosition(pA);
    this.cuerpos[nombreB].getWorldPosition(pB);

    this.lineaResonancia.geometry.setFromPoints([pTierra, pA, pB]);
    this.lineaResonancia.material.opacity = 0.85;
  }
}
