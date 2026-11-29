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
      this.master.gain.value = 0.22;
      this.master.connect(this.ctx.destination);
    } catch { this.ctx = null; }
  }
  tone(freq, dur, type = 'sine', vol = 0.5, slideTo = null) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, vol = 0.4, lowpass = 1200) {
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
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t);
  }
  click() { this.tone(660, 0.06, 'square', 0.18); }
  place() { this.tone(220, 0.09, 'triangle', 0.4, 180); this.noise(0.05, 0.15, 2400); }
  snap() { this.noise(0.18, 0.5, 900); this.tone(140, 0.22, 'sawtooth', 0.3, 60); }
  creak(stress) { this.tone(90 + stress * 120, 0.12, 'sawtooth', 0.12 + stress * 0.2, 70); }
  boom() { this.noise(0.7, 0.7, 500); this.tone(70, 0.6, 'sine', 0.6, 28); }
  chime() { this.tone(523, 0.25, 'sine', 0.35); this.tone(784, 0.4, 'sine', 0.3); this.tone(1046, 0.5, 'sine', 0.25); }
  thud(strength) { this.noise(0.08, Math.min(0.5, strength), 700); }
  toggle() { this.enabled = !this.enabled; return this.enabled; }
}
