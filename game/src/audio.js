// Tiny WebAudio synth: engine hum, drift whine and item jingles. Everything
// is generated, no audio files, and nothing starts until the first input.

export class Sound {
  constructor() {
    this.ctx = null; this.muted = false; this.engineOsc = null; this.engineGain = null;
  }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.engineOsc = this.ctx.createOscillator(); this.engineOsc.type = 'sawtooth';
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 420;
      this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
      this.engineOsc.connect(this.engineFilter).connect(this.engineGain).connect(this.master);
      this.engineOsc.start();
    } catch { this.ctx = null; }
  }
  toggle() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
  }
  engine(speedPct, boosting) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(55 + speedPct * 165 + (boosting ? 45 : 0), t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(320 + speedPct * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(speedPct > 0.02 ? 0.035 + speedPct * 0.03 : 0, t, 0.12);
  }
  tone(freq, dur, type = 'sine', vol = 0.16, slideTo = 0, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(this.master); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  count(n) { this.tone(n === 1 ? 660 : 440, 0.16, 'square', 0.10); }
  go() { this.tone(880, 0.42, 'square', 0.14); this.tone(1320, 0.42, 'sine', 0.10, 0, 0.02); }
  pickup() { this.tone(990, 0.10, 'sine', 0.14); this.tone(1480, 0.16, 'sine', 0.14, 0, 0.07); }
  boost() { this.tone(320, 0.5, 'sawtooth', 0.10, 980); }
  shield() { this.tone(520, 0.3, 'triangle', 0.15, 780); }
  magnet() { [660, 880, 1100].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.12, 0, i * 0.07)); }
  gravity(dir) { this.tone(dir === 0 ? 500 : 300, 0.34, 'triangle', 0.13, dir === 0 ? 500 : dir < 0 ? 180 : 620); }
  drift(charge) { if (Math.random() < 0.25) this.tone(900 + charge * 700, 0.07, 'sawtooth', 0.025); }
  bump() { this.tone(140, 0.18, 'square', 0.16, 80); }
  spin() { this.tone(700, 0.7, 'sawtooth', 0.12, 120); }
  lap() { [784, 988].forEach((f, i) => this.tone(f, 0.16, 'square', 0.09, 0, i * 0.11)); }
  finish() { [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.34, 'square', 0.11, 0, i * 0.15)); }
}
