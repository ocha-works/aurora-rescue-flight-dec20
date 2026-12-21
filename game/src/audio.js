// Synthesised sound with WebAudio: twin-engine drone that follows the throttle,
// wind rush with airspeed, stall horn, radio-style success chimes and splashes.
// No audio files; everything is oscillators and filtered noise. M toggles mute.

export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineGain = null;
    this.engineOsc = [];
    this.windGain = null;
  }

  // Browsers require a user gesture before audio can start.
  ensureStarted() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a low-pass, plus exhaust noise.
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineFilter.connect(this.engineGain).connect(this.master);
    for (const detune of [-7, 5]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 62;
      osc.detune.value = detune;
      osc.connect(this.engineFilter);
      osc.start();
      this.engineOsc.push(osc);
    }
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = 31;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.7;
    sub.connect(subGain).connect(this.engineFilter);
    sub.start();
    this.engineOsc.push(sub);

    // Wind: looping noise buffer through a band-pass.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
    const wind = ctx.createBufferSource();
    wind.buffer = buffer;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    wind.connect(windFilter).connect(this.windGain).connect(this.master);
    wind.start();
  }

  update(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 0.25 + throttle * 0.75 : 0;
    this.engineGain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.11 : 0, t, 0.12);
    this.engineFilter.frequency.setTargetAtTime(300 + throttle * 750, t, 0.15);
    this.engineOsc[0].frequency.setTargetAtTime(48 + rpm * 74, t, 0.1);
    this.engineOsc[1].frequency.setTargetAtTime(48 + rpm * 74, t, 0.1);
    this.engineOsc[2].frequency.setTargetAtTime(24 + rpm * 37, t, 0.1);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.09, speed / 900) : 0, t, 0.25);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
    return this.muted;
  }

  blip(freq, dur = 0.14, type = 'sine', gain = 0.16, when = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  ringChime() { this.blip(880, 0.16, 'sine', 0.18); this.blip(1318, 0.24, 'sine', 0.15, 0.09); }
  dropWhistle() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1200, t);
    osc.frequency.exponentialRampToValueAtTime(320, t + 0.7);
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + 0.8);
  }
  splash(big = false) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(big ? 900 : 1500, t);
    filter.frequency.exponentialRampToValueAtTime(220, t + 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(big ? 0.34 : 0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t); src.stop(t + 0.6);
  }
  stallHorn() { this.blip(392, 0.2, 'square', 0.05); }
  thud() { this.blip(58, 0.3, 'sine', 0.4); this.splash(true); }
  success() { [523, 659, 784, 1046].forEach((f, i) => this.blip(f, 0.3, 'triangle', 0.17, i * 0.13)); }
  fail() { [392, 330, 262].forEach((f, i) => this.blip(f, 0.34, 'triangle', 0.15, i * 0.17)); }
}
