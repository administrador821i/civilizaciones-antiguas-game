import * as THREE from 'three';

export const DESTINOS_EXODO = {
  marte: {
    planetaId: 'marte',
    nombreMision: 'Operación Nergal (Terraformación Marciana)',
    requisitoAlineacion: 'oposicion_marte_sumeria',
    modeloBase: 'Era2_Zigurat',
    colorCupula: 0x38bdf8,
    latAterrizaje: 18.65,
    lonAterrizaje: -133.8
  },
  venus: {
    planetaId: 'venus',
    nombreMision: 'Ciudadela Aerostática Kukulcán',
    requisitoAlineacion: 'ciclo_venus_maya',
    modeloBase: 'Era4_Observatorio',
    colorCupula: 0xfbbf24,
    latAterrizaje: -4.2,
    lonAterrizaje: 72.5
  },
  luna: {
    planetaId: 'luna',
    nombreMision: 'Santuario Selenita de Helio-3',
    requisitoAlineacion: 'gran_sicigia_exterior',
    modeloBase: 'Era1_Monolito',
    colorCupula: 0xa78bfa,
    latAterrizaje: -43.3,
    lonAterrizaje: -11.2
  }
};

export class MotorExodoEspacial {
  constructor(scene, cuerposCelestes, arquetiposMonumentos, radiosPlanetas) {
    this.scene = scene;
    this.cuerpos = cuerposCelestes;
    this.arquetipos = arquetiposMonumentos;
    this.radios = radiosPlanetas;
    this.misionesActivas = [];
    this.gruposColonias = [];
    this.coloniasCompletadas = this._cargarEstadoPersistente();
  }

  _cargarEstadoPersistente() {
    try {
      return JSON.parse(localStorage.getItem('civilizaciones_exodo_v1') || '[]');
    } catch {
      return [];
    }
  }

  _guardarEstadoPersistente() {
    localStorage.setItem('civilizaciones_exodo_v1', JSON.stringify(this.coloniasCompletadas));
  }

  puedeIniciarExodo(civilizacion, eventosAstronomicosCompletados, motorHistoria = null) {
    if (motorHistoria && !motorHistoria.estaListaParaExodo(civilizacion)) {
      return null;
    }
    const destino = Object.values(DESTINOS_EXODO).find(
      (d) => eventosAstronomicosCompletados.has(d.requisitoAlineacion)
        && !this.coloniasCompletadas.some((c) => c.planeta === d.planetaId)
        && !this.misionesActivas.some((m) => m.configDestino === d)
    );
    if (!destino) return null;
    if ((civilizacion.era || 1) < 4) return null;
    return destino;
  }

  lanzarMisionExodo(civilizacion, claveDestino, alAterrizar = null) {
    const configDestino = DESTINOS_EXODO[claveDestino];
    const tierra = this.cuerpos.tierra;
    const planetaDestino = this.cuerpos[configDestino?.planetaId];
    if (!configDestino || !tierra || !planetaDestino) return;

    const geoArca = new THREE.ConeGeometry(0.16, 0.55, 8);
    geoArca.rotateX(Math.PI / 2);
    const matArca = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const mallaArca = new THREE.Mesh(geoArca, matArca);
    this.scene.add(mallaArca);

    const matLinea = new THREE.LineDashedMaterial({
      color: configDestino.colorCupula,
      dashSize: 0.6,
      gapSize: 0.35,
      transparent: true,
      opacity: 0.85
    });
    const lineaTrayectoria = new THREE.Line(new THREE.BufferGeometry(), matLinea);
    lineaTrayectoria.frustumCulled = false;
    this.scene.add(lineaTrayectoria);

    this.misionesActivas.push({
      civilizacion,
      configDestino,
      mallaArca,
      lineaTrayectoria,
      progreso: 0,
      duracionSeg: 6.0,
      alAterrizar
    });
  }

  _coordenadaSuperficieLocal(radio, lat, lon) {
    const phi = THREE.MathUtils.degToRad(90 - lat);
    const theta = THREE.MathUtils.degToRad(lon + 180);
    return new THREE.Vector3(
      -radio * Math.sin(phi) * Math.cos(theta),
       radio * Math.cos(phi),
       radio * Math.sin(phi) * Math.sin(theta)
    );
  }

  desplegarColoniaEnPlaneta(configDestino, nombreCivilizacion, guardar = true) {
    const planeta = this.cuerpos[configDestino.planetaId];
    const radio = this.radios[configDestino.planetaId] || 5.0;
    const baseModelo = this.arquetipos[configDestino.modeloBase];
    if (!planeta || !baseModelo) return;

    const grupoColonia = new THREE.Group();
    const posLocal = this._coordenadaSuperficieLocal(
      radio,
      configDestino.latAterrizaje,
      configDestino.lonAterrizaje
    );
    const normal = posLocal.clone().normalize();

    grupoColonia.position.copy(posLocal);
    grupoColonia.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);

    const monumento = new THREE.Mesh(baseModelo.geometry, baseModelo.material);
    monumento.scale.setScalar(0.22);
    grupoColonia.add(monumento);

    const geoCupula = new THREE.SphereGeometry(0.34, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    const matCupula = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(configDestino.colorCupula) }
      },
      vertexShader: `
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          float borde = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vViewPos))), 2.2);
          gl_FragColor = vec4(uColor, 0.12 + borde * 0.72);
        }
      `
    });
    const cupula = new THREE.Mesh(geoCupula, matCupula);
    grupoColonia.add(cupula);

    planeta.add(grupoColonia);
    this.gruposColonias.push(grupoColonia);

    if (guardar) {
      const registro = {
        civilizacion: nombreCivilizacion,
        planeta: configDestino.planetaId,
        mision: configDestino.nombreMision,
        lat: configDestino.latAterrizaje,
        lon: configDestino.lonAterrizaje,
        timestamp: Date.now()
      };
      this.coloniasCompletadas.push(registro);
      this._guardarEstadoPersistente();
      window.dispatchEvent(new CustomEvent('exodo:coloniaEstablecida', { detail: registro }));
    }
  }

  // Sustituye las colonias en escena por las de una partida cargada (lista vacía = partida nueva).
  restaurarColonias(lista) {
    this.gruposColonias.forEach((g) => g.removeFromParent());
    this.gruposColonias = [];
    this.misionesActivas.forEach((m) => this.scene.remove(m.mallaArca, m.lineaTrayectoria));
    this.misionesActivas = [];
    this.coloniasCompletadas = [...lista];
    for (const c of lista) this.desplegarColoniaEnPlaneta(DESTINOS_EXODO[c.planeta], c.civilizacion, false);
    this._guardarEstadoPersistente();
  }

  actualizar(deltaSeg) {
    for (let i = this.misionesActivas.length - 1; i >= 0; i--) {
      const m = this.misionesActivas[i];
      m.progreso = Math.min(m.progreso + deltaSeg / m.duracionSeg, 1.0);

      const pInicio = new THREE.Vector3();
      const pFin = new THREE.Vector3();
      this.cuerpos.tierra.getWorldPosition(pInicio);
      this.cuerpos[m.configDestino.planetaId].getWorldPosition(pFin);

      const pMedio = pInicio.clone().lerp(pFin, 0.5);
      pMedio.y += pInicio.distanceTo(pFin) * 0.28;

      const curva = new THREE.QuadraticBezierCurve3(pInicio, pMedio, pFin);
      const posActual = curva.getPoint(m.progreso);
      const tangente = curva.getTangent(m.progreso);

      m.mallaArca.position.copy(posActual);
      m.mallaArca.lookAt(posActual.clone().add(tangente));

      m.lineaTrayectoria.geometry.setFromPoints(curva.getPoints(48));
      m.lineaTrayectoria.computeLineDistances();

      if (m.progreso >= 1.0) {
        this.scene.remove(m.mallaArca);
        this.scene.remove(m.lineaTrayectoria);
        this.desplegarColoniaEnPlaneta(m.configDestino, m.civilizacion.nombre, true);
        if (typeof m.alAterrizar === 'function') m.alAterrizar(m.configDestino);
        this.misionesActivas.splice(i, 1);
      }
    }
  }
}
