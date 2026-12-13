// audio.js — every sound is synthesized live with WebAudio; there are no audio files.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  tone(freq, { type = 'sine', dur = 0.18, gain = 0.16, slide = 0, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  step() { this.tone(190 + Math.random() * 60, { type: 'triangle', dur: 0.07, gain: 0.045 }); }
  bump() { this.tone(95, { type: 'square', dur: 0.09, gain: 0.05, slide: -35 }); }
  shard(count) {
    const base = [880, 1108, 1318][Math.min(2, count - 1)] || 880;
    this.tone(base, { dur: 0.35, gain: 0.16 });
    this.tone(base * 1.5, { dur: 0.4, gain: 0.10, delay: 0.07 });
    this.tone(base * 2, { dur: 0.5, gain: 0.07, delay: 0.14 });
  }
  flare() { this.tone(520, { type: 'sawtooth', dur: 0.45, gain: 0.05, slide: 900 }); }
  shadeHit() {
    this.tone(220, { type: 'sawtooth', dur: 0.4, gain: 0.14, slide: -150 });
    this.tone(110, { type: 'square', dur: 0.45, gain: 0.10, slide: -60, delay: 0.05 });
  }
  thorn() { this.tone(340, { type: 'square', dur: 0.16, gain: 0.08, slide: -180 }); }
  hint() { this.tone(660, { dur: 0.22, gain: 0.10 }); this.tone(990, { dur: 0.3, gain: 0.09, delay: 0.1 }); }
  gateOpen() { [523, 659, 784].forEach((f, i) => this.tone(f, { dur: 0.4, gain: 0.12, delay: i * 0.09 })); }
  win() {
    [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) =>
      this.tone(f, { type: 'triangle', dur: 0.5, gain: 0.15, delay: i * 0.13 }));
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
