// Fully synthesized audio (WebAudio) — no sample files, no recorded voices.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.envBus = null;
    this.noiseBuf = null;
    this.enabled = true;
    this.musicEnabled = true;
    this.envName = 'off';
    this.env = null;       // { gain, nodes, timers }
    this.beat = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.enabled ? 0.9 : 0.0;
      this.master.connect(ctx.destination);
      this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = 0.9; this.sfxBus.connect(this.master);
      this.envBus = ctx.createGain(); this.envBus.gain.value = this.musicEnabled ? 0.9 : 0.0; this.envBus.connect(this.master);
      // 2s white noise buffer
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      // restore env requested before unlock
      const want = this.envName;
      this.envName = 'off';
      if (want !== 'off') this.setEnv(want);
    } catch (e) { this.ctx = null; }
  }

  setEnabled(v) {
    this.enabled = v;
    if (this.master) this.master.gain.setTargetAtTime(v ? 0.9 : 0.0, this.ctx.currentTime, 0.03);
  }

  setMusicEnabled(v) {
    this.musicEnabled = v;
    if (this.envBus) this.envBus.gain.setTargetAtTime(v ? 0.9 : 0.0, this.ctx.currentTime, 0.05);
  }

  // ------------------------------------------------------------ primitives ---
  _envGain(dest, t0, attack, dur, peak) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + Math.max(0.002, attack));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    g.connect(dest || this.sfxBus);
    return g;
  }

  tone({ freq = 440, to = null, type = 'sine', dur = 0.2, gain = 0.2, attack = 0.005, when = 0, dest = null, filter = null }) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx, t0 = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    const g = this._envGain(dest, t0, attack, dur, gain);
    if (filter) {
      const f = ctx.createBiquadFilter();
      f.type = filter.type || 'lowpass'; f.frequency.value = filter.freq || 800; f.Q.value = filter.q || 0.8;
      o.connect(f); f.connect(g);
    } else o.connect(g);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  noise({ dur = 0.15, gain = 0.25, type = 'bandpass', freq = 1200, to = null, q = 1, attack = 0.004, when = 0, dest = null }) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx, t0 = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (to) f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + dur);
    const g = this._envGain(dest, t0, attack, dur, gain);
    src.connect(f); f.connect(g);
    src.start(t0, Math.random() * 1.5); src.stop(t0 + dur + 0.05);
  }

  // ------------------------------------------------------------------ UI -----
  ui() { this.tone({ freq: 880, to: 1320, type: 'sine', dur: 0.09, gain: 0.07 }); }
  hover() { this.tone({ freq: 1560, type: 'sine', dur: 0.035, gain: 0.025 }); }
  select() { this.tone({ freq: 660, to: 990, type: 'triangle', dur: 0.14, gain: 0.09 }); this.tone({ freq: 1320, type: 'sine', dur: 0.12, gain: 0.04, when: 0.04 }); }
  back() { this.tone({ freq: 520, to: 390, type: 'triangle', dur: 0.12, gain: 0.07 }); }
  error() { this.tone({ freq: 180, to: 120, type: 'square', dur: 0.16, gain: 0.07 }); }

  // ------------------------------------------------------- poomsae sounds ----
  kihap() {
    // energy shout: filtered noise sweep + chesty low thump (no recorded voice)
    this.noise({ dur: 0.34, gain: 0.34, type: 'bandpass', freq: 1100, to: 420, q: 1.1, attack: 0.03 });
    this.noise({ dur: 0.22, gain: 0.18, type: 'bandpass', freq: 2400, to: 900, q: 1.6, attack: 0.02 });
    this.tone({ freq: 150, to: 70, type: 'sine', dur: 0.34, gain: 0.32, attack: 0.02 });
  }
  whoosh(power = 1) {
    this.noise({ dur: 0.2, gain: 0.16 * power, type: 'bandpass', freq: 520, to: 1900, q: 1.4, attack: 0.05 });
  }
  snap(power = 1) {
    this.noise({ dur: 0.06, gain: 0.3 * power, type: 'bandpass', freq: 2300, q: 1.3 });
    this.tone({ freq: 190, to: 90, type: 'sine', dur: 0.09, gain: 0.16 * power });
  }
  kickImpact(power = 1) {
    this.noise({ dur: 0.1, gain: 0.32 * power, type: 'bandpass', freq: 1000, q: 0.9 });
    this.noise({ dur: 0.16, gain: 0.16 * power, type: 'highpass', freq: 3200 });
    this.tone({ freq: 160, to: 55, type: 'sine', dur: 0.18, gain: 0.3 * power });
  }
  drumHit(kind = 'K', when = 0, gain = 1, dest = null) {
    if (kind === 'K') {
      this.tone({ freq: 128, to: 44, type: 'sine', dur: 0.22, gain: 0.5 * gain, when, dest });
      this.noise({ dur: 0.035, gain: 0.14 * gain, type: 'lowpass', freq: 900, when, dest });
    } else if (kind === 'R') {
      this.noise({ dur: 0.05, gain: 0.22 * gain, type: 'bandpass', freq: 1900, q: 2.5, when, dest });
      this.tone({ freq: 420, to: 300, type: 'triangle', dur: 0.05, gain: 0.08 * gain, when, dest });
    } else if (kind === 'H') {
      this.noise({ dur: 0.03, gain: 0.07 * gain, type: 'highpass', freq: 7200, when, dest });
    } else if (kind === 'G') {
      this.tone({ freq: 196, type: 'sine', dur: 1.4, gain: 0.16 * gain, when, dest });
      this.tone({ freq: 294, type: 'sine', dur: 1.1, gain: 0.08 * gain, when, dest });
      this.tone({ freq: 392, type: 'sine', dur: 0.9, gain: 0.05 * gain, when, dest });
    } else if (kind === 'T') {
      this.tone({ freq: 96, to: 52, type: 'sine', dur: 0.32, gain: 0.34 * gain, when, dest });
    }
  }

  // drums loop for the rhythm mode: pattern = array of arrays of kinds per 16th step
  startBeat(bpm, pattern) {
    this.unlock();
    this.stopBeat();
    if (!this.ctx) return null;
    const ctx = this.ctx;
    const stepDur = 60 / bpm / 4;
    const st = {
      start: ctx.currentTime + 0.12, stepDur, step: 0, pattern,
      startPerf: performance.now() + 120,
      timer: null,
    };
    st.timer = setInterval(() => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      let guard = 0;
      while (st.start + st.step * stepDur < now + 0.15 && guard++ < 16) {
        const t = st.start + st.step * stepDur;
        const p = st.pattern[st.step % st.pattern.length];
        if (p) for (const k of p) {
          const when = Math.max(0, t - this.ctx.currentTime);
          this.drumHit(k, when, 0.85);
        }
        st.step++;
      }
    }, 25);
    this.beat = st;
    return st;
  }

  stopBeat() {
    if (this.beat) { clearInterval(this.beat.timer); this.beat = null; }
  }

  // beat clock in ms on the performance.now() timeline
  beatMs() {
    if (!this.beat || !this.ctx) return 0;
    return (this.ctx.currentTime - this.beat.start) * 1000;
  }

  // ------------------------------------------------------- sparring sounds ---
  bell(rep = 1) {
    for (let i = 0; i < rep; i++) {
      const w = i * 0.32;
      this.tone({ freq: 784, type: 'sine', dur: 1.5, gain: 0.2, when: w, attack: 0.004 });
      this.tone({ freq: 1568, type: 'sine', dur: 1.1, gain: 0.1, when: w });
      this.tone({ freq: 2352, type: 'sine', dur: 0.7, gain: 0.05, when: w });
    }
  }
  gong() {
    this.drumHit('G', 0, 1);
    this.tone({ freq: 98, type: 'sine', dur: 2.2, gain: 0.22 });
    this.tone({ freq: 147, type: 'sine', dur: 1.8, gain: 0.1 });
  }
  whistle(long = true) {
    const d = long ? 0.62 : 0.16;
    this.tone({ freq: 2180, type: 'triangle', dur: d, gain: 0.14, attack: 0.02 });
    this.tone({ freq: 2210, type: 'sine', dur: d, gain: 0.12, attack: 0.02 });
    this.noise({ dur: d, gain: 0.05, type: 'bandpass', freq: 2300, q: 5, attack: 0.02 });
  }
  tick(final = false) { this.tone({ freq: final ? 1320 : 880, type: 'sine', dur: final ? 0.3 : 0.08, gain: final ? 0.16 : 0.08 }); }
  cheer(level = 1) {
    this.noise({ dur: 1.4 * level, gain: 0.16 * level, type: 'bandpass', freq: 700, to: 1100, q: 0.6, attack: 0.25 });
    this.noise({ dur: 1.0 * level, gain: 0.08 * level, type: 'bandpass', freq: 1500, q: 0.7, attack: 0.2, when: 0.1 });
  }
  ooh() {
    this.noise({ dur: 0.5, gain: 0.14, type: 'bandpass', freq: 520, to: 300, q: 0.8, attack: 0.08 });
  }
  hitLight() {
    this.noise({ dur: 0.07, gain: 0.24, type: 'bandpass', freq: 1700, q: 1.1 });
    this.tone({ freq: 220, to: 120, type: 'sine', dur: 0.07, gain: 0.12 });
  }
  hitMid() {
    this.noise({ dur: 0.1, gain: 0.34, type: 'bandpass', freq: 900, q: 0.8 });
    this.tone({ freq: 150, to: 58, type: 'sine', dur: 0.16, gain: 0.3 });
  }
  hitHeavy() {
    this.noise({ dur: 0.13, gain: 0.42, type: 'bandpass', freq: 1100, q: 0.7 });
    this.noise({ dur: 0.2, gain: 0.2, type: 'highpass', freq: 2600 });
    this.tone({ freq: 170, to: 46, type: 'sine', dur: 0.26, gain: 0.4 });
  }
  blockHit() {
    this.noise({ dur: 0.09, gain: 0.24, type: 'bandpass', freq: 360, q: 1.4 });
    this.tone({ freq: 120, to: 70, type: 'sine', dur: 0.1, gain: 0.16 });
  }
  scoreChime(points = 2) {
    const base = points >= 4 ? 523.25 : 587.33;
    const notes = points >= 6 ? [base, base * 1.25, base * 1.5, base * 2] : points >= 4 ? [base, base * 1.25, base * 1.5] : [base, base * 1.5];
    notes.forEach((f, i) => this.tone({ freq: f, type: 'triangle', dur: 0.26, gain: 0.12, when: i * 0.055 }));
  }
  gamjeom() {
    this.tone({ freq: 240, to: 140, type: 'sawtooth', dur: 0.3, gain: 0.12, filter: { type: 'lowpass', freq: 700 } });
    this.tone({ freq: 190, to: 120, type: 'square', dur: 0.3, gain: 0.06, when: 0.12, filter: { type: 'lowpass', freq: 600 } });
  }
  perfect() { this.tone({ freq: 1046.5, type: 'sine', dur: 0.18, gain: 0.09 }); this.tone({ freq: 1568, type: 'sine', dur: 0.16, gain: 0.06, when: 0.04 }); }
  good() { this.tone({ freq: 880, type: 'sine', dur: 0.12, gain: 0.07 }); }
  miss() { this.tone({ freq: 196, to: 130, type: 'triangle', dur: 0.16, gain: 0.1 }); }
  fanfare() {
    const seq = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    seq.forEach((f, i) => {
      this.tone({ freq: f, type: 'triangle', dur: 0.5, gain: 0.14, when: i * 0.11 });
      this.tone({ freq: f / 2, type: 'sine', dur: 0.6, gain: 0.08, when: i * 0.11 });
    });
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => this.tone({ freq: f, type: 'sawtooth', dur: 1.6, gain: 0.035, when: 0.58, filter: { type: 'lowpass', freq: 1600 } }));
  }
  defeat() {
    [392, 349.2, 311.1, 261.6].forEach((f, i) => this.tone({ freq: f, type: 'triangle', dur: 0.5, gain: 0.11, when: i * 0.16 }));
  }

  // ----------------------------------------------------------- ambience ------
  setEnv(name) {
    this.envName = name;
    if (!this.ctx) return; // applied at unlock
    this._applyEnv();
  }

  _applyEnv() {
    const ctx = this.ctx;
    if (this.env) {
      const old = this.env;
      old.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4);
      old.timers.forEach((t) => clearInterval(t));
      setTimeout(() => { try { old.nodes.forEach((n) => n.stop && n.stop()); old.gain.disconnect(); } catch (e) { /* already stopped */ } }, 1400);
      this.env = null;
    }
    const name = this.envName;
    if (!ctx || name === 'off') return;
    const gain = ctx.createGain(); gain.gain.value = 0.0001; gain.connect(this.envBus);
    gain.gain.setTargetAtTime(1, ctx.currentTime, 0.5);
    const nodes = []; const timers = [];
    const noiseLayer = (type, freq, q, level, lfoRate = 0, lfoDepth = 0) => {
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = level;
      src.connect(f); f.connect(g); g.connect(gain);
      if (lfoRate) {
        const lfo = ctx.createOscillator(); lfo.frequency.value = lfoRate;
        const lg = ctx.createGain(); lg.gain.value = lfoDepth;
        lfo.connect(lg); lg.connect(g.gain); lfo.start();
        nodes.push(lfo, lg);
      }
      src.start(); nodes.push(src, f, g);
      return g;
    };
    const drone = (freqs, type, filterFreq, level) => {
      for (const fr of freqs) {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = fr;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq;
        const g = ctx.createGain(); g.gain.value = level;
        o.connect(f); f.connect(g); g.connect(gain); o.start();
        nodes.push(o, f, g);
      }
    };
    if (name === 'dojang') {
      noiseLayer('lowpass', 320, 0.5, 0.05);
      noiseLayer('bandpass', 520, 1.1, 0.022, 0.07, 0.012);
      const chime = () => {
        if (!this.ctx || this.envName !== 'dojang') return;
        const f = [1567.98, 2093, 1318.5][Math.floor(Math.random() * 3)];
        this.tone({ freq: f, type: 'sine', dur: 2.4, gain: 0.018, when: 0, dest: gain, attack: 0.01 });
      };
      timers.push(setInterval(chime, 7200));
    } else if (name === 'arena') {
      noiseLayer('bandpass', 620, 0.6, 0.07, 0.13, 0.028);
      noiseLayer('bandpass', 1350, 0.7, 0.028, 0.21, 0.012);
      noiseLayer('lowpass', 220, 0.6, 0.06);
      drone([55, 82.4], 'sawtooth', 240, 0.028);
      drone([164.8, 246.9], 'sine', 500, 0.018);
    } else if (name === 'home') {
      noiseLayer('lowpass', 420, 0.5, 0.035, 0.05, 0.015);
      drone([73.42, 110, 174.61], 'sine', 520, 0.03);
      drone([220, 293.66], 'triangle', 700, 0.009);
    }
    this.env = { gain, nodes, timers };
  }
}

export const audio = new AudioEngine();
