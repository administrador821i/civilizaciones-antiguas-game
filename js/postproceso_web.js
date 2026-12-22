import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export function configurarPostProcesoWeb(renderer, scene, camera) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const tamano = new THREE.Vector2(window.innerWidth, window.innerHeight);
  const composer = new EffectComposer(renderer);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(tamano, 0.55, 0.65, 0.82);
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
  });

  return composer;
}

export function registrarControlesDesktop({ asentamientos, motorCiv, motorCosmos, motorAudio, hud }) {
  let velocidadPrevia = motorCosmos.velocidadTiempo || 2.0;

  window.addEventListener('keydown', (e) => {
    if (document.getElementById('pantalla-inicio-civ')) return;
    if (e.target.type !== 'range' && e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    if (e.code === 'Space') {
      e.preventDefault();
      if (motorCosmos.velocidadTiempo > 0) {
        velocidadPrevia = motorCosmos.velocidadTiempo;
        motorCosmos.velocidadTiempo = 0;
        hud.mostrarAviso('Reloj Cósmico en pausa');
      } else {
        motorCosmos.velocidadTiempo = velocidadPrevia;
        hud.mostrarAviso(`Reloj Cósmico reanudado (${velocidadPrevia.toFixed(1)} d/s)`);
      }
      hud.refrescarPaneles();
    }

    if (e.code === 'KeyH') {
      const hudEl = document.getElementById('hud-universo');
      if (hudEl) {
        const oculto = hudEl.style.opacity === '0';
        hudEl.style.opacity = oculto ? '1' : '0';
      }
    }

    if (e.code === 'KeyS') {
      motorAudio.inicializar();
      const mute = motorAudio.alternarSilencio();
      hud.mostrarAviso(mute ? 'Audio silenciado' : 'Audio procedural activado');
    }

    if (e.code.startsWith('Digit')) {
      const idx = parseInt(e.code.replace('Digit', ''), 10) - 1;
      const civ = asentamientos[idx];
      if (civ) {
        motorCiv.volarACivilizacion(civ.lat, civ.lon, 0.85, 1.9);
        hud.mostrarAviso(`Enfocando: ${civ.nombre} (Era ${civ.era || 1})`);
      }
    }
  });
}
