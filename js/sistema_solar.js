import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RADIOS_PLANETAS, RUTAS_ASSETS } from './config_extension.js';

const PLANETAS = ['sol', 'mercurio', 'venus', 'luna', 'marte', 'jupiter', 'saturno'];

// Pone el sistema solar alrededor del globo de la página, que no se mueve de su sitio: `cuerpos.tierra`
// es un ancla que orbita y gira con el Reloj Cósmico, y anclar() mueve el resto para que coincida con el globo.
export async function crearSistemaSolar(escena, globo) {
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath(RUTAS_ASSETS.dracoDecoderCDN);
  const gltfLoader = new THREE.GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);

  const manifiesto = await (await fetch(`${RUTAS_ASSETS.dirPlanetasDraco}manifiesto_planetas.json`)).json();
  const sistema = new THREE.Group();
  sistema.matrixAutoUpdate = false;
  const cuerpos = { tierra: new THREE.Group() };

  await Promise.all(PLANETAS.map(async (nombre) => {
    const { scene: modelo } = await gltfLoader.loadAsync(`${RUTAS_ASSETS.dirPlanetasDraco}${nombre}.glb`);
    for (const nodo of modelo.children) { // sin la posición ni la inclinación de la escena de Blender
      nodo.position.set(0, 0, 0);
      nodo.quaternion.identity();
    }
    modelo.scale.setScalar(RADIOS_PLANETAS[nombre] / manifiesto[nombre].radioOriginal);
    cuerpos[nombre] = new THREE.Group().add(modelo);
  }));
  cuerpos.saturno.rotation.order = 'ZYX'; // gira sobre su eje inclinado
  cuerpos.saturno.rotation.z = THREE.MathUtils.degToRad(26.7);
  sistema.add(...Object.values(cuerpos));
  escena.add(sistema);

  // La misma luz de sol del globo, pero saliendo del Sol: así cada planeta tiene su fase correcta.
  cuerpos.sol.add(new THREE.PointLight(globo.luzSol.color, globo.luzSol.intensity, 0, 0));
  globo.luzSol.visible = false;

  const direccionSol = globo.atmosfera.uniforms.sunDir.value;
  return {
    cuerpos,
    direccionSol,
    anclar() {
      cuerpos.tierra.updateMatrix();
      sistema.matrix.copy(cuerpos.tierra.matrix).invert();
      sistema.updateMatrixWorld(true);
      cuerpos.sol.getWorldPosition(direccionSol).normalize();
    }
  };
}
