// Procedural WebAudio: engine hum, wind rush, ring chime, drop whistle,
// touchdown thump and a little title arpeggio. No audio files, no network.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineOsc.frequency.value = 72;
    const sub = ctx.createOscillator();
    sub.type = "square";
    sub.frequency.value = 36;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter); sub.connect(filter);
    filter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); sub.start();
    this.subOsc = sub;
    // Wind: filtered noise, level follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass"; band.frequency.value = 700; band.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(band); band.connect(this.windGain); this.windGain.connect(this.master);
    noise.start();
  }

  setFlight(throttle, speed, flying) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 58 + throttle * 88 + speed * 0.08 : 0;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.subOsc.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    this.engineGain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.055 : 0, t, 0.1);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.11, speed / 1600) : 0, t, 0.15);
  }

  tone(freq, dur, type = "sine", vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  ring() { this.tone(880, 0.22, "sine", 0.18); this.tone(1318, 0.34, "sine", 0.14, null, 0.07); }
  drop() { this.tone(1200, 0.7, "sine", 0.1, 320); }
  thump(hard) { this.tone(hard ? 62 : 92, 0.32, "sine", 0.3, 40); }
  stall() { this.tone(1560, 0.12, "square", 0.05); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, "triangle", 0.16, null, i * 0.11)); }
  sad() { [392, 330, 262].forEach((f, i) => this.tone(f, 0.4, "triangle", 0.14, null, i * 0.16)); }
  click() { this.tone(660, 0.06, "triangle", 0.1); }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
