// COUNTERWEIGHT — synthesized sound. No audio assets: every effect is a small
// WebAudio graph (oscillator + noise buffer + envelope) built on first user
// gesture, so the game stays silent until played and ships zero files.
export class Synth {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
  }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = .22;
      this.master.connect(this.ctx.destination);
    } catch { this.ctx = null; }
  }
  tone(freq, dur, type = 'sine', vol = .5, slideTo = null) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + .02);
  }
  noise(dur, vol = .4, lowpass = 1200) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = lowpass;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t);
  }
  click() { this.tone(660, .06, 'square', .18); }
  place() { this.tone(220, .09, 'triangle', .4, 180); this.noise(.05, .15, 2400); }
  snap() { this.noise(.18, .5, 900); this.tone(140, .22, 'sawtooth', .3, 60); }
  creak(stress) { this.tone(90 + stress * 120, .12, 'sawtooth', .12 + stress * .2, 70); }
  boom() { this.noise(.7, .7, 500); this.tone(70, .6, 'sine', .6, 28); }
  chime() { this.tone(523, .25, 'sine', .35); this.tone(784, .4, 'sine', .3); this.tone(1046, .5, 'sine', .25); }
  thud(strength) { this.noise(.08, Math.min(.5, strength), 700); }
  toggle() { this.enabled = !this.enabled; return this.enabled; }
}
