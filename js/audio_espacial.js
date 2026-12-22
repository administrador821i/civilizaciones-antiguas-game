export class MotorAudioWeb {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.inicializado = false;
    this.silenciado = false;

    this.droneGain = null;
    this.droneOsc1 = null;
    this.droneOsc2 = null;
    this.droneFilter = null;

    this.vientoGain = null;
    this.vientoFilter = null;

    this.tiempoSiguienteNota = 0;
    this.frecuenciasAntiguas = [146.83, 155.56, 185.00, 196.00, 220.00, 233.08, 293.66, 311.13, 369.99];
  }

  inicializar() {
    if (this.inicializado) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContext();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.35;
    this.masterGain.connect(this.ctx.destination);

    this._crearCapaOrbital();
    this._crearCapaAtmosferica();
    this.inicializado = true;
  }

  _crearCapaOrbital() {
    this.droneOsc1 = this.ctx.createOscillator();
    this.droneOsc2 = this.ctx.createOscillator();
    this.droneOsc1.type = 'sine';
    this.droneOsc2.type = 'triangle';
    this.droneOsc1.frequency.value = 55.0;
    this.droneOsc2.frequency.value = 82.41;

    this.droneFilter = this.ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 180;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.25;

    this.droneOsc1.connect(this.droneFilter);
    this.droneOsc2.connect(this.droneFilter);
    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.masterGain);

    this.droneOsc1.start();
    this.droneOsc2.start();
  }

  _crearCapaAtmosferica() {
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const fuenteRuido = this.ctx.createBufferSource();
    fuenteRuido.buffer = buffer;
    fuenteRuido.loop = true;

    this.vientoFilter = this.ctx.createBiquadFilter();
    this.vientoFilter.type = 'bandpass';
    this.vientoFilter.frequency.value = 420;
    this.vientoFilter.Q.value = 2.8;

    this.vientoGain = this.ctx.createGain();
    this.vientoGain.gain.value = 0.0;

    fuenteRuido.connect(this.vientoFilter);
    this.vientoFilter.connect(this.vientoGain);
    this.vientoGain.connect(this.masterGain);

    fuenteRuido.start();
  }

  actualizar(distanciaSuperficie, velocidadTiempo = 1, eraActiva = 1) {
    if (!this.inicializado || this.silenciado) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const ahora = this.ctx.currentTime;
    const factorOrbita = Math.min(Math.max((distanciaSuperficie - 0.8) / 14.0, 0), 1);

    const freqCorte = 130 + Math.min(velocidadTiempo * 6, 320);
    this.droneFilter.frequency.setTargetAtTime(freqCorte, ahora, 0.15);
    this.droneGain.gain.setTargetAtTime(0.12 + factorOrbita * 0.22, ahora, 0.2);

    const intensidadViento = Math.sin(factorOrbita * Math.PI) * 0.14 + (1 - factorOrbita) * 0.05;
    this.vientoGain.gain.setTargetAtTime(intensidadViento, ahora, 0.25);
    this.vientoFilter.frequency.setTargetAtTime(320 + (1 - factorOrbita) * 380, ahora, 0.25);

    if (factorOrbita < 0.45 && ahora >= this.tiempoSiguienteNota) {
      this._tocarNotaCivilizacion(eraActiva);
      this.tiempoSiguienteNota = ahora + (1.8 + Math.random() * 2.4);
    }
  }

  _tocarNotaCivilizacion(era) {
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    osc.type = era >= 3 ? 'triangle' : 'sine';
    const idx = Math.floor(Math.random() * this.frecuenciasAntiguas.length);
    osc.frequency.value = this.frecuenciasAntiguas[idx];

    const ahora = this.ctx.currentTime;
    env.gain.setValueAtTime(0.0001, ahora);
    env.gain.exponentialRampToValueAtTime(0.065, ahora + 0.12);
    env.gain.exponentialRampToValueAtTime(0.0001, ahora + 2.2);

    osc.connect(env);
    env.connect(this.masterGain);

    osc.start(ahora);
    osc.stop(ahora + 2.3);
  }

  reproducirAcordeResonancia() {
    if (!this.inicializado || this.silenciado) return;
    const notas = [293.66, 369.99, 440.00, 587.33];
    const ahora = this.ctx.currentTime;

    notas.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;

      const inicio = ahora + i * 0.08;
      env.gain.setValueAtTime(0.0001, inicio);
      env.gain.exponentialRampToValueAtTime(0.08, inicio + 0.25);
      env.gain.exponentialRampToValueAtTime(0.0001, inicio + 3.0);

      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(inicio);
      osc.stop(inicio + 3.1);
    });
  }

  alternarSilencio() {
    this.silenciado = !this.silenciado;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.silenciado ? 0 : 0.35, this.ctx.currentTime, 0.1);
    }
    return this.silenciado;
  }
}
