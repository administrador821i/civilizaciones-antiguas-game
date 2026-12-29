export function registrarControlesDesktop({ asentamientos, motorCiv, motorCosmos, motorAudio, hud, enPartida }) {
  let velocidadPrevia = motorCosmos.velocidadTiempo || 2.0;

  window.addEventListener('keydown', (e) => {
    if (!enPartida()) return; // en la ciudad a pie y en el satélite las teclas son de la página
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
        motorCiv.verCiudad(civ.id);
        hud.mostrarAviso(`Enfocando: ${civ.nombre} (Era ${civ.era || 1})`);
      }
    }
  });
}
