// audio.js — tiny WebAudio synth: engine hum tied to speed, countdown beeps,
// a finish jingle and scrape noise. No audio files, everything is generated.
// Browsers require a user gesture first, so the context starts on the first
// key press or click; M toggles mute.

export class RaceAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  ensureStarted() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    try {
      this.ctx = new AudioContext();
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      this.engineOsc.connect(filter).connect(this.engineGain).connect(this.ctx.destination);
      this.engineOsc.start();
    } catch {
      this.ctx = null;
    }
  }

  setEngine(speedKmhValue, running) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const freq = 55 + speedKmhValue * 1.15;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    const level = this.muted || !running ? 0 : 0.035 + Math.min(0.05, speedKmhValue / 4000);
    this.engineGain.gain.setTargetAtTime(level, t, 0.08);
  }

  beep(freq, seconds, when = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  countdownBeeps() {
    this.beep(440, 0.16, 0);
    this.beep(440, 0.16, 1);
    this.beep(440, 0.16, 2);
    this.beep(880, 0.45, 3);
  }

  finishJingle() {
    [523, 659, 784, 1047].forEach((f, i) => this.beep(f, 0.22, i * 0.14));
  }

  scrape() {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * 0.12;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.12;
    src.connect(gain).connect(this.ctx.destination);
    src.start(t0);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
