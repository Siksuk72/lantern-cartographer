// sound-weaver.js — every sound in the galleries, woven from oscillators.
//
// No audio files: footsteps are filtered noise taps, the brass key is a
// two-note chime, gates groan on a low saw, the flare is a breath of noise
// and a rising sine, and a keeper's sting is a minor second that nobody
// enjoys. The context is created lazily on the first user gesture, and the
// whole weaver stays silent (never throws) where WebAudio is unavailable.

export class SoundWeaver {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.lastStep = 0;
  }

  wake() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.startWaterBed();
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, { type = 'sine', gain = 0.16, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, { gain = 0.12, freq = 900, q = 0.8, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, t0);
    env.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    src.connect(filter).connect(env).connect(this.master);
    src.start(t0);
  }

  startWaterBed() {
    // A slow, filtered wash that never quite repeats — the flood, breathing.
    const len = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.055;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain).connect(gain.gain);
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    lfo.start();
  }

  step(inWater) {
    const now = performance.now();
    if (now - this.lastStep < 210) return;
    this.lastStep = now;
    this.noise(0.09, { gain: inWater ? 0.10 : 0.05, freq: inWater ? 620 : 340, q: 1.1 });
  }

  bump() { this.tone(88, 0.12, { type: 'triangle', gain: 0.12, slideTo: 55 }); }
  chalk() { this.noise(0.14, { gain: 0.08, freq: 2400, q: 2.2 }); }
  key() {
    this.tone(1318, 0.22, { gain: 0.14 });
    this.tone(1975, 0.34, { gain: 0.12, delay: 0.09 });
  }
  gateLocked() {
    this.tone(196, 0.16, { type: 'square', gain: 0.05 });
    this.noise(0.1, { gain: 0.07, freq: 500, q: 3 });
  }
  gateOpen() {
    this.tone(98, 0.7, { type: 'sawtooth', gain: 0.07, slideTo: 147 });
    this.noise(0.6, { gain: 0.05, freq: 300, q: 0.7 });
    this.tone(659, 0.4, { gain: 0.1, delay: 0.35 });
  }
  flare() {
    this.noise(0.45, { gain: 0.16, freq: 1100, q: 0.5 });
    this.tone(520, 0.5, { gain: 0.08, slideTo: 1180 });
  }
  oilFont() {
    this.tone(392, 0.3, { type: 'triangle', gain: 0.1 });
    this.tone(587, 0.42, { type: 'triangle', gain: 0.1, delay: 0.12 });
  }
  keeperSting() {
    this.tone(466, 0.5, { type: 'sawtooth', gain: 0.09 });
    this.tone(494, 0.5, { type: 'sawtooth', gain: 0.09 });
    this.noise(0.35, { gain: 0.12, freq: 800, q: 0.6 });
  }
  keeperSpotted() { this.tone(880, 0.18, { type: 'triangle', gain: 0.07, slideTo: 1174 }); }
  exitOpen() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.55, { gain: 0.11, delay: i * 0.13 }));
  }
  galleryDone() {
    [392, 523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.7, { type: 'triangle', gain: 0.12, delay: i * 0.16 }));
  }
  floodReset() {
    this.noise(1.1, { gain: 0.18, freq: 380, q: 0.4 });
    this.tone(220, 1.0, { type: 'triangle', gain: 0.1, slideTo: 110 });
  }
}
