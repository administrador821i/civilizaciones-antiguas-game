import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RUTAS_ASSETS } from './config_extension.js';

const DISTANCIA_ORBITA_BAJA = 4; // en radios terrestres: más cerca, la cámara gira con la Tierra

export class MotorPlanetaYCivilizaciones {
  // grupoTierra: grupo con tierra.glb centrada en su origen; todo lo terrestre cuelga de él.
  constructor(grupoTierra, camera, controls, radioTierra = 10) {
    this.scene = grupoTierra;
    this.camera = camera;
    this.controls = controls;
    this.radioTierra = radioTierra;
    this.instancedMeshes = new Map();
    this.vueloActivo = null;
    this.gltfMonumentos = null;
    grupoTierra.updateWorldMatrix(true, false);
    this._matrizPrevia = grupoTierra.matrixWorld.clone();

    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(RUTAS_ASSETS.dracoDecoderCDN);
    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(dracoLoader);
  }

  latLonAMatriz(lat, lon, escala = 0.18, azimutRad = 0) {
    const phi = THREE.MathUtils.degToRad(90 - lat);
    const theta = THREE.MathUtils.degToRad(lon + 180);

    const pos = new THREE.Vector3(
      -this.radioTierra * Math.sin(phi) * Math.cos(theta),
       this.radioTierra * Math.cos(phi),
       this.radioTierra * Math.sin(phi) * Math.sin(theta)
    );

    const normal = pos.clone().normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      normal
    );

    const rotLocal = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      azimutRad
    );
    quat.multiply(rotLocal);

    const matriz = new THREE.Matrix4();
    matriz.compose(pos, quat, new THREE.Vector3(escala, escala, escala));
    return { matriz, pos, normal };
  }

  async desplegarCivilizaciones(rutaGlb, listaAsentamientos) {
    this.gltfMonumentos ??= this.gltfLoader.loadAsync(rutaGlb);
    const gltf = await this.gltfMonumentos;
    const arquetipos = {};

    gltf.scene.traverse((child) => {
      if (child.isMesh) {
        arquetipos[child.name] = {
          geometry: child.geometry,
          material: child.material
        };
      }
    });

    // Limpiar instancias previas antes de regenerar
    this.instancedMeshes.forEach((mesh) => {
      this.scene.remove(mesh);
      mesh.dispose();
    });
    this.instancedMeshes.clear();

    const grupos = {};
    for (const civ of listaAsentamientos) {
      const clave = civ.modelo || 'Era2_Zigurat';
      if (!grupos[clave]) grupos[clave] = [];
      grupos[clave].push(civ);
    }

    for (const [nombreModelo, items] of Object.entries(grupos)) {
      const base = arquetipos[nombreModelo];
      if (!base) continue;

      const instanced = new THREE.InstancedMesh(base.geometry, base.material, items.length);
      instanced.castShadow = true;
      instanced.receiveShadow = true;

      items.forEach((civ, idx) => {
        const { matriz } = this.latLonAMatriz(
          civ.lat,
          civ.lon,
          civ.escala || 0.16,
          civ.azimut || 0
        );
        instanced.setMatrixAt(idx, matriz);
      });

      instanced.instanceMatrix.needsUpdate = true;
      this.scene.add(instanced);
      this.instancedMeshes.set(nombreModelo, instanced);
    }
  }

  crearAtmosferaFresnel(direccionSol = new THREE.Vector3(1, 0.3, 0.5)) {
    const geoAtmosfera = new THREE.SphereGeometry(this.radioTierra * 1.035, 64, 64);
    const matAtmosfera = new THREE.ShaderMaterial({
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: direccionSol.clone().normalize() },
        uColorDia: { value: new THREE.Color(0x3b82f6) },
        uColorOcaso: { value: new THREE.Color(0xf59e0b) }
      },
      vertexShader: `
        varying vec3 vNormalWorld;
        varying vec3 vViewDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vNormalWorld = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform vec3 uColorDia;
        uniform vec3 uColorOcaso;
        varying vec3 vNormalWorld;
        varying vec3 vViewDir;
        void main() {
          // Cara interior: 0 en el borde exterior del halo y ~0.26 donde toca el limbo terrestre.
          float fresnel = pow(smoothstep(0.0, 0.26, -dot(normalize(vNormalWorld), normalize(vViewDir))), 1.6);
          float factorSol = dot(vNormalWorld, uSunDir);
          float dia = smoothstep(-0.25, 0.45, factorSol);
          float ocaso = smoothstep(-0.35, 0.05, factorSol) * (1.0 - smoothstep(0.05, 0.35, factorSol));
          vec3 colorFinal = mix(uColorDia * dia, uColorOcaso, ocaso * 0.75);
          gl_FragColor = vec4(colorFinal, fresnel * 0.85);
        }
      `
    });

    const mallaAtmosfera = new THREE.Mesh(geoAtmosfera, matAtmosfera);
    mallaAtmosfera.renderOrder = 4;
    this.scene.add(mallaAtmosfera);
    return matAtmosfera;
  }

  volarACivilizacion(lat, lon, altitudFinal = 0.65, duracionSeg = 2.2, alCompletar = null) {
    const { pos, normal } = this.latLonAMatriz(lat, lon);
    // Vista oblicua desde el sur (28° de picado): deja el horizonte y el halo en el tercio superior.
    const sur = new THREE.Vector3(0, -1, 0).projectOnPlane(normal).normalize();
    const destinoCamara = pos.clone()
      .addScaledVector(normal, altitudFinal * 0.47)
      .addScaledVector(sur, altitudFinal * 0.88);
    // El vuelo se calcula en coordenadas de la Tierra, que orbita y rota mientras dura.
    this.scene.updateWorldMatrix(true, false);
    const inicioPos = this.scene.worldToLocal(this.camera.position.clone());
    const puntoControl = inicioPos.clone()
      .lerp(destinoCamara, 0.5)
      .normalize()
      .multiplyScalar(this.radioTierra * 1.85);

    this.vueloActivo = {
      inicioPos,
      controlPos: puntoControl,
      finPos: destinoCamara,
      inicioTarget: this.scene.worldToLocal(this.controls.target.clone()),
      finTarget: pos.clone(),
      tiempo: 0,
      duracion: duracionSeg,
      alCompletar
    };
  }

  // Arrastra la cámara con la Tierra: en órbita baja también gira con ella; de lejos solo se traslada.
  _seguirTierra() {
    this.scene.updateWorldMatrix(true, false);
    const centro = new THREE.Vector3().setFromMatrixPosition(this.scene.matrixWorld);
    const centroPrevio = new THREE.Vector3().setFromMatrixPosition(this._matrizPrevia);
    const cerca = this.camera.position.distanceTo(centroPrevio) < this.radioTierra * DISTANCIA_ORBITA_BAJA;
    const cambio = cerca
      ? this.scene.matrixWorld.clone().multiply(this._matrizPrevia.clone().invert())
      : new THREE.Matrix4().setPosition(centro.clone().sub(centroPrevio));
    this.camera.position.applyMatrix4(cambio);
    this.controls.target.applyMatrix4(cambio);
    this._matrizPrevia.copy(this.scene.matrixWorld);
    return centro;
  }

  actualizar(deltaSeg) {
    const centro = this._seguirTierra();
    if (!this.vueloActivo) {
      this.controls.update();
      const desdeCentro = this.camera.position.clone().sub(centro);
      if (desdeCentro.length() < this.radioTierra * 1.02) {
        this.camera.position.copy(centro).add(desdeCentro.setLength(this.radioTierra * 1.02));
      }
      return;
    }

    const v = this.vueloActivo;
    v.tiempo = Math.min(v.tiempo + deltaSeg, v.duracion);
    const tRaw = v.tiempo / v.duracion;
    const t = tRaw < 0.5 ? 4 * tRaw * tRaw * tRaw : 1 - Math.pow(-2 * tRaw + 2, 3) / 2;

    const p0 = v.inicioPos.clone().multiplyScalar((1 - t) * (1 - t));
    const p1 = v.controlPos.clone().multiplyScalar(2 * (1 - t) * t);
    const p2 = v.finPos.clone().multiplyScalar(t * t);
    const pos = p0.add(p1).add(p2);
    // Entre antípodas la curva aún rozaría la esfera: nunca por debajo de la altura de llegada.
    if (pos.length() < v.finPos.length()) pos.setLength(v.finPos.length());
    this.camera.position.copy(this.scene.localToWorld(pos));

    this.controls.target.copy(
      this.scene.localToWorld(new THREE.Vector3().lerpVectors(v.inicioTarget, v.finTarget, t))
    );
    this.controls.update();

    if (v.tiempo >= v.duracion) {
      const callback = v.alCompletar;
      this.vueloActivo = null;
      if (callback) callback();
    }
  }
}
