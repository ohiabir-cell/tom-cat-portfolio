/* Small synthesised sound kit: piano, meows, UI ticks.
   No audio files. The context is only created after a user gesture. */

export class SoundEngine {
  constructor() {
    this.enabled = false;
    this.ctx = null;
    this.master = null;
    this.reverb = null;
    this.noiseBuffer = null;
  }

  async enable() {
    if (!this.ctx) this.build();
    this.enabled = true;
    if (this.ctx.state === "suspended") await this.ctx.resume();
    this.tick(520, 0.04, 0.12);
  }

  disable() {
    this.enabled = false;
    if (this.ctx && this.ctx.state === "running") this.ctx.suspend();
  }

  async toggle() {
    if (this.enabled) {
      this.disable();
      return false;
    }
    await this.enable();
    return true;
  }

  build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;

    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 24;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.25;

    this.master.connect(comp);
    comp.connect(this.ctx.destination);

    // a short algorithmic room
    const seconds = 1.5;
    const rate = this.ctx.sampleRate;
    const impulse = this.ctx.createBuffer(2, Math.floor(rate * seconds), rate);
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2.4) * 0.6;
      }
    }
    const convolver = this.ctx.createConvolver();
    convolver.buffer = impulse;
    this.reverb = this.ctx.createGain();
    this.reverb.gain.value = 0.18;
    this.reverb.connect(convolver);
    convolver.connect(this.master);

    const len = Math.floor(rate * 0.4);
    this.noiseBuffer = this.ctx.createBuffer(1, len, rate);
    const noise = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) noise[i] = Math.random() * 2 - 1;
  }

  get live() {
    return this.enabled && this.ctx && this.ctx.state === "running";
  }

  tone({ type = "sine", from, to = from, duration = 0.2, gain = 0.1, delay = 0, filter = null, bus = null }) {
    if (!this.live) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, from), t0);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + duration);

    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    let node = osc;
    if (filter) {
      const biquad = this.ctx.createBiquadFilter();
      biquad.type = filter.type || "lowpass";
      biquad.frequency.value = filter.frequency || 1200;
      biquad.Q.value = filter.q || 1;
      node.connect(biquad);
      node = biquad;
    }
    node.connect(amp);
    amp.connect(bus || this.master);
    if (bus) amp.connect(this.reverb);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  piano(freq, velocity = 1, delay = 0) {
    if (!this.live) return;
    const t0 = this.ctx.currentTime + delay;
    const notes = [
      { type: "triangle", mult: 1, gain: 0.16 },
      { type: "sine", mult: 2, gain: 0.055 },
      { type: "sine", mult: 3.01, gain: 0.018 }
    ];
    const bus = this.ctx.createGain();
    bus.gain.value = Math.max(0.2, Math.min(1, velocity));
    bus.connect(this.master);
    bus.connect(this.reverb);

    for (const n of notes) {
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();
      osc.type = n.type;
      osc.frequency.value = freq * n.mult;
      osc.detune.value = (Math.random() - 0.5) * 4;
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.exponentialRampToValueAtTime(n.gain, t0 + 0.006);
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.15);
      osc.connect(amp);
      amp.connect(bus);
      osc.start(t0);
      osc.stop(t0 + 1.25);
    }
  }

  meow() {
    if (!this.live) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    const band = this.ctx.createBiquadFilter();

    osc.type = "sawtooth";
    osc2.type = "sine";
    osc.frequency.setValueAtTime(420, t0);
    osc.frequency.exponentialRampToValueAtTime(760, t0 + 0.09);
    osc.frequency.exponentialRampToValueAtTime(480, t0 + 0.31);
    osc2.frequency.setValueAtTime(840, t0);
    osc2.frequency.exponentialRampToValueAtTime(510, t0 + 0.3);

    band.type = "bandpass";
    band.frequency.setValueAtTime(900, t0);
    band.frequency.exponentialRampToValueAtTime(1500, t0 + 0.1);
    band.Q.value = 2.2;

    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(0.16, t0 + 0.03);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);

    osc.connect(band);
    osc2.connect(band);
    band.connect(amp);
    amp.connect(this.master);
    amp.connect(this.reverb);
    osc.start(t0); osc2.start(t0);
    osc.stop(t0 + 0.38); osc2.stop(t0 + 0.38);

    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const nf = this.ctx.createBiquadFilter();
      nf.type = "highpass";
      nf.frequency.value = 1800;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t0);
      ng.gain.exponentialRampToValueAtTime(0.025, t0 + 0.02);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
      noise.connect(nf); nf.connect(ng); ng.connect(this.master);
      noise.start(t0); noise.stop(t0 + 0.2);
    }
  }

  tick(freq = 600, duration = 0.035, gain = 0.05) {
    this.tone({ type: "sine", from: freq, duration, gain });
  }

  miss() {
    if (!this.live) return;
    this.tone({ type: "sine", from: 150, to: 75, duration: 0.18, gain: 0.09, filter: { type: "lowpass", frequency: 500 } });
    this.tone({ type: "triangle", from: 220, to: 110, duration: 0.12, gain: 0.035 });
  }

  hit(combo = 0) {
    this.tick(680 + Math.min(combo, 12) * 22, 0.05, 0.035);
  }

  win() {
    if (!this.live) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this.piano(f, 0.8, i * 0.12));
  }

  lose() {
    if (!this.live) return;
    const notes = [392, 349.23, 293.66];
    notes.forEach((f, i) => this.piano(f, 0.7, i * 0.16));
  }

  squeak() {
    if (!this.live) return;
    this.tone({ type: "sine", from: 880, to: 1480, duration: 0.09, gain: 0.07 });
    this.tone({ type: "sine", from: 1240, to: 760, duration: 0.08, gain: 0.05, delay: 0.08 });
  }

  whoosh() {
    if (!this.live) return;
    this.tone({ type: "sawtooth", from: 720, to: 170, duration: 0.2, gain: 0.07, filter: { type: "bandpass", frequency: 950, Q: 1.1 } });
  }

  thud() {
    if (!this.live) return;
    this.tone({ type: "sine", from: 140, to: 52, duration: 0.18, gain: 0.14, filter: { type: "lowpass", frequency: 420 } });
  }

  pop() {
    if (!this.live) return;
    this.tone({ type: "sine", from: 980, to: 520, duration: 0.07, gain: 0.08 });
    this.tick(1180, 0.04, 0.05);
  }
}
