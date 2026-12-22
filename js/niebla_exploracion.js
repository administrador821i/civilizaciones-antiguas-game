import * as THREE from 'three';

export const RELIQUIAS_OCULTAS = [
  {
    id: 'gobekli',
    nombre: 'Göbekli Tepe',
    lat: 37.2232,
    lon: 38.9224,
    modelo: 'Era1_Monolito',
    era: 1,
    pistaAstronomica: 'Alineación con Deneb y el meridiano de Anatolia'
  },
  {
    id: 'caral',
    nombre: 'Ciudad Sagrada de Caral',
    lat: -10.8931,
    lon: -77.5203,
    modelo: 'Era2_Zigurat',
    era: 2,
    pistaAstronomica: 'Solsticio austral sobre el valle de Supe'
  },
  {
    id: 'mohenjo',
    nombre: 'Mohenjo-Daro',
    lat: 27.3242,
    lon: 68.1357,
    modelo: 'Era2_Zigurat',
    era: 3,
    pistaAstronomica: 'Orto helíaco de las Pléyades en el Indo'
  },
  {
    id: 'tiwanaku',
    nombre: 'Puerta del Sol (Tiwanaku)',
    lat: -16.5547,
    lon: -68.6739,
    modelo: 'Era4_Observatorio',
    era: 3,
    pistaAstronomica: 'Equinoccio andino a 3.850 m de altitud'
  }
];

const PUNTOS_ARCO = 96;

export class SistemaNieblaYExpediciones {
  constructor(scene, radioTierra, motorCivilizaciones, onDescubrimiento = null) {
    this.scene = scene;
    this.radioTierra = radioTierra;
    this.motorCiv = motorCivilizaciones;
    this.onDescubrimiento = onDescubrimiento;

    this.anchoTex = 1024;
    this.altoTex = 512;
    this.expedicionesActivas = [];
    this.reliquiasDescubiertas = new Set(
      JSON.parse(localStorage.getItem('civ_reliquias_v1') || '[]')
    );

    this._inicializarCapaNiebla();
  }

  _inicializarCapaNiebla() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.anchoTex;
    this.canvas.height = this.altoTex;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });

    this.ctx.fillStyle = '#ffffff';
    this.ctx.fillRect(0, 0, this.anchoTex, this.altoTex);

    this.texturaMascara = new THREE.CanvasTexture(this.canvas);
    this.texturaMascara.wrapS = THREE.RepeatWrapping;
    this.texturaMascara.wrapT = THREE.ClampToEdgeWrapping;

    const geoNiebla = new THREE.SphereGeometry(this.radioTierra * 1.012, 96, 64);
    this.matNiebla = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uMascara: { value: this.texturaMascara },
        uTiempo: { value: 0 },
        uColorPergamino: { value: new THREE.Color(0xd6c39c) },
        uColorTinta: { value: new THREE.Color(0x5c4628) }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        void main() {
          vUv = uv;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMascara;
        uniform float uTiempo;
        uniform vec3 uColorPergamino;
        uniform vec3 uColorTinta;
        varying vec2 vUv;
        varying vec3 vNormalView;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        float ruidoSuave(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          float oculto = texture2D(uMascara, vUv).r;
          if (oculto < 0.04) discard;

          float grano = ruidoSuave(vUv * 45.0) * 0.6 + ruidoSuave(vUv * 12.0 + uTiempo * 0.015) * 0.4;
          float meridiano = smoothstep(0.96, 1.0, abs(sin(vUv.x * 3.14159265 * 24.0)));
          float paralelo  = smoothstep(0.96, 1.0, abs(sin(vUv.y * 3.14159265 * 12.0)));
          float reticula  = max(meridiano, paralelo) * 0.35;

          vec3 colorBase = mix(uColorPergamino * (0.85 + 0.25 * grano), uColorTinta, reticula);
          float borde = smoothstep(0.0, 0.35, abs(vNormalView.z));

          gl_FragColor = vec4(colorBase, oculto * 0.92 * borde);
        }
      `
    });

    this.mallaNiebla = new THREE.Mesh(geoNiebla, this.matNiebla);
    this.mallaNiebla.renderOrder = 2;
    this.scene.add(this.mallaNiebla);
  }

  reiniciar() {
    this.ctx.fillStyle = '#ffffff';
    this.ctx.fillRect(0, 0, this.anchoTex, this.altoTex);
    this.texturaMascara.needsUpdate = true;
    this.expedicionesActivas.forEach((e) => this.scene.remove(e.marcador, e.lineaRuta));
    this.expedicionesActivas = [];
  }

  revelarZona(lat, lon, radioGrados = 14) {
    const cx = ((lon + 180) / 360) * this.anchoTex;
    const cy = ((90 - lat) / 180) * this.altoTex;
    const rx = (radioGrados / 360) * this.anchoTex;
    const ry = (radioGrados / 180) * this.altoTex;

    const dibujarGradiente = (offsetX) => {
      this.ctx.save();
      this.ctx.globalCompositeOperation = 'multiply';
      this.ctx.translate(cx + offsetX, cy);
      this.ctx.scale(1, ry / Math.max(rx, 0.001));

      const grad = this.ctx.createRadialGradient(0, 0, rx * 0.25, 0, 0, rx);
      grad.addColorStop(0.0, 'rgba(0, 0, 0, 1)');
      grad.addColorStop(0.65, 'rgba(40, 40, 40, 1)');
      grad.addColorStop(1.0, 'rgba(255, 255, 255, 1)');

      this.ctx.fillStyle = grad;
      this.ctx.beginPath();
      this.ctx.arc(0, 0, rx, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.restore();
    };

    dibujarGradiente(0);
    if (cx - rx < 0) dibujarGradiente(this.anchoTex);
    if (cx + rx > this.anchoTex) dibujarGradiente(-this.anchoTex);

    this.texturaMascara.needsUpdate = true;
  }

  obtenerPorcentajeExplorado() {
    const datos = this.ctx.getImageData(0, 0, this.anchoTex, this.altoTex).data;
    let acumuladoOscuro = 0;
    const paso = 16;
    let muestras = 0;

    for (let i = 0; i < datos.length; i += paso) {
      acumuladoOscuro += 255 - datos[i];
      muestras++;
    }
    return Math.min(100, Math.round((acumuladoOscuro / (muestras * 255)) * 1000) / 10);
  }

  _latLonAVectorNormal(lat, lon) {
    const phi = THREE.MathUtils.degToRad(90 - lat);
    const theta = THREE.MathUtils.degToRad(lon + 180);
    return new THREE.Vector3(
      -Math.sin(phi) * Math.cos(theta),
       Math.cos(phi),
       Math.sin(phi) * Math.sin(theta)
    ).normalize();
  }

  _vectorNormalALatLon(vec) {
    const v = vec.clone().normalize();
    const lat = 90 - THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(v.y, -1, 1)));
    const lon = THREE.MathUtils.radToDeg(Math.atan2(v.z, -v.x)) - 180;
    return { lat, lon: ((lon + 540) % 360) - 180 };
  }

  despacharExpedicion(origen, destinoReliquia, duracionSeg = 7.5) {
    if (this.expedicionesActivas.some((e) => e.destino.id === destinoReliquia.id)) return;
    const vInicio = this._latLonAVectorNormal(origen.lat, origen.lon);
    const vFin = this._latLonAVectorNormal(destinoReliquia.lat, destinoReliquia.lon);

    const geoMarcador = new THREE.OctahedronGeometry(0.14, 0);
    const matMarcador = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const marcador = new THREE.Mesh(geoMarcador, matMarcador);
    this.scene.add(marcador);

    const matRuta = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.75
    });
    // Arco completo de antemano: un BufferGeometry no puede crecer, solo se amplía lo que se dibuja.
    const arco = Array.from({ length: PUNTOS_ARCO }, (_, i) => vInicio.clone()
      .lerp(vFin, i / (PUNTOS_ARCO - 1)).normalize().multiplyScalar(this.radioTierra * 1.018));
    const lineaRuta = new THREE.Line(new THREE.BufferGeometry().setFromPoints(arco), matRuta);
    lineaRuta.geometry.setDrawRange(0, 0);
    this.scene.add(lineaRuta);

    this.expedicionesActivas.push({
      origen,
      destino: destinoReliquia,
      vInicio,
      vFin,
      marcador,
      lineaRuta,
      progreso: 0,
      duracionSeg
    });
  }

  actualizar(deltaSeg, listaAsentamientosGlobal) {
    this.matNiebla.uniforms.uTiempo.value += deltaSeg;

    for (let i = this.expedicionesActivas.length - 1; i >= 0; i--) {
      const exp = this.expedicionesActivas[i];
      exp.progreso = Math.min(exp.progreso + deltaSeg / exp.duracionSeg, 1.0);

      const dirActual = new THREE.Vector3().lerpVectors(exp.vInicio, exp.vFin, exp.progreso).normalize();
      const posSuperficie = dirActual.clone().multiplyScalar(this.radioTierra * 1.018);

      exp.marcador.position.copy(posSuperficie);
      exp.marcador.rotation.y += deltaSeg * 3.0;

      exp.lineaRuta.geometry.setDrawRange(0, Math.ceil(exp.progreso * PUNTOS_ARCO));

      const coords = this._vectorNormalALatLon(dirActual);
      this.revelarZona(coords.lat, coords.lon, 9);

      if (exp.progreso >= 1.0) {
        this.revelarZona(exp.destino.lat, exp.destino.lon, 18);
        this.scene.remove(exp.marcador);
        this.scene.remove(exp.lineaRuta);

        if (exp.destino.id && !this.reliquiasDescubiertas.has(exp.destino.id)) {
          this.reliquiasDescubiertas.add(exp.destino.id);
          localStorage.setItem('civ_reliquias_v1', JSON.stringify([...this.reliquiasDescubiertas]));

          listaAsentamientosGlobal.push({
            id: exp.destino.id,
            nombre: exp.destino.nombre,
            lat: exp.destino.lat,
            lon: exp.destino.lon,
            modelo: exp.destino.modelo,
            era: exp.destino.era,
            recursos: { sustento: 60, piedra: 55, astronomia: 35, estabilidad: 90 },
            tecnologias: new Set(['calendario_solar']),
            enRuinas: false,
            cronicasDesbloqueadas: [`Descubrimiento arqueológico de ${exp.destino.nombre}.`]
          });

          if (typeof this.onDescubrimiento === 'function') {
            this.onDescubrimiento(exp.destino);
          }
        }
        this.expedicionesActivas.splice(i, 1);
      }
    }
  }
}

export function sincronizarConGmaps3D(civilizacion, instanciaGmaps3D) {
  if (instanciaGmaps3D && typeof instanciaGmaps3D.centrarEnCoordenadas === 'function') {
    instanciaGmaps3D.centrarEnCoordenadas({
      lat: civilizacion.lat,
      lng: civilizacion.lon,
      tilt: 67.5,
      range: 1400,
      titulo: civilizacion.nombre
    });
  }
}
