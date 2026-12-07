// audio.js — every sound the game makes is synthesized with WebAudio.
// No audio files ship with the game: a kick is a filtered thump, the whistle is
// two detuned square waves, the crowd is looped noise through a band-pass, and
// the goal horn is a little brass chord. Nothing here touches the network.

export class SoundBank {
  constructor() {
    this.context = null;
    this.muted = false;
    this.master = null;
    this.crowdGain = null;
    this.crowdSource = null;
    this.crowdLevel = 0.05;
  }

  // Browsers only let audio start after a gesture, so the first key or click
  // calls this; until then every play() is a silent no-op.
  unlock() {
    if (this.context) {
      if (this.context.state === 'suspended') void this.context.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.context.destination);
    this.startCrowdBed();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  now() {
    return this.context ? this.context.currentTime : 0;
  }

  // The crowd never stops: a quiet looped bed of noise that swells on goals.
  startCrowdBed() {
    const ctx = this.context;
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 480;
    filter.Q.value = 0.6;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = this.crowdLevel;
    source.connect(filter);
    filter.connect(this.crowdGain);
    this.crowdGain.connect(this.master);
    source.start();
    this.crowdSource = source;
  }

  // Lift or drop the crowd bed over a short ramp.
  crowdSwell(level, seconds = 1.2) {
    if (!this.context || !this.crowdGain) return;
    this.crowdLevel = level;
    this.crowdGain.gain.setTargetAtTime(level, this.now(), seconds / 3);
  }

  // A short low thump: sine pitch falling fast, like a boot on a ball.
  kick(power = 0.6) {
    if (!this.context || this.muted) return;
    const t = this.now();
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150 + power * 90, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    gain.gain.setValueAtTime(0.55 * power + 0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  // The referee's whistle: two sharp blasts for a goal, one for full time.
  whistle(blasts = 1) {
    if (!this.context || this.muted) return;
    const t0 = this.now();
    for (let b = 0; b < blasts; b++) {
      const t = t0 + b * 0.45;
      for (const freq of [2350, 2480]) {
        const osc = this.context.createOscillator();
        const gain = this.context.createGain();
        osc.type = 'square';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
        gain.gain.setValueAtTime(0.12, t + 0.3);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(t);
        osc.stop(t + 0.4);
      }
    }
  }

  // A goal horn: three brass-ish notes rising, then the crowd roars.
  goalHorn() {
    if (!this.context || this.muted) return;
    const t0 = this.now();
    const notes = [233.08, 293.66, 369.99];
    notes.forEach((freq, i) => {
      const t = t0 + i * 0.09;
      const osc = this.context.createOscillator();
      const gain = this.context.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1400;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.16, t + 0.05);
      gain.gain.setValueAtTime(0.16, t + 0.5);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.75);
    });
    this.crowdSwell(0.34, 0.4);
    window.setTimeout(() => this.crowdSwell(0.05, 3), 2600);
  }

  // A soft wooden knock for the ball hitting a post.
  post() {
    if (!this.context || this.muted) return;
    const t = this.now();
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, t);
    osc.frequency.exponentialRampToValueAtTime(220, t + 0.09);
    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  // One UI blip for menu moves.
  blip() {
    if (!this.context || this.muted) return;
    const t = this.now();
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.07);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.12);
  }
}
