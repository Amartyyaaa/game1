// All sounds are synthesised with WebAudio: no audio files to load.
// There is a little generative music loop too (toggle it in Settings).

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class Sound {
  constructor() {
    this.ctx = null;
    this.volume = 0.8;
    this.musicOn = true;
    this.musicMood = 'day';
  }

  /** Must be called from a click / key press (browsers require a gesture). */
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.ctx.destination);
        this.sfx = this.ctx.createGain();
        this.sfx.connect(this.master);
        this.music = this.ctx.createGain();
        this.music.gain.value = this.musicOn ? 0.5 : 0;
        // a soft echo for the music
        this.delay = this.ctx.createDelay(1);
        this.delay.delayTime.value = 0.36;
        const fb = this.ctx.createGain();
        fb.gain.value = 0.32;
        const lp = this.ctx.createBiquadFilter();
        lp.frequency.value = 2200;
        this.delay.connect(lp).connect(fb).connect(this.delay);
        this.delay.connect(this.music);
        this.music.connect(this.master);
        this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        this.startMusic();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  setMusic(on) {
    this.musicOn = on;
    if (this.music) this.music.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.2);
  }

  tone({ type = 'sine', f0 = 440, f1 = null, dur = 0.15, gain = 0.15, attack = 0.005, at = 0, dest = null, curve = 'exp' }) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) {
      if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      else o.frequency.linearRampToValueAtTime(f1, t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest || this.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noise({ dur = 0.2, gain = 0.2, type = 'lowpass', f0 = 800, f1 = null, q = 1, at = 0 }) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + at;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.sfx);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }

  play(name, k = 1) {
    if (!this.ctx) return;
    switch (name) {
      case 'jump':
        this.tone({ type: 'triangle', f0: 300, f1: 640, dur: 0.13, gain: 0.12 });
        break;
      case 'doublejump':
        this.tone({ type: 'triangle', f0: 450, f1: 950, dur: 0.14, gain: 0.11 });
        this.tone({ type: 'sine', f0: 1300, f1: 1900, dur: 0.1, gain: 0.05, at: 0.05 });
        break;
      case 'land':
        this.noise({ dur: 0.09, gain: 0.12 * k, f0: 500 });
        break;
      case 'bounce':
        this.tone({ type: 'sine', f0: 160, f1: 820, dur: 0.32, gain: 0.22 });
        this.tone({ type: 'triangle', f0: 320, f1: 1200, dur: 0.22, gain: 0.06 });
        break;
      case 'boost':
        this.tone({ type: 'sawtooth', f0: 260, f1: 980, dur: 0.24, gain: 0.04 });
        this.noise({ dur: 0.3, gain: 0.06, type: 'bandpass', f0: 600, f1: 3000, q: 2 });
        break;
      case 'coin':
        this.tone({ type: 'triangle', f0: 1046, dur: 0.07, gain: 0.1 });
        this.tone({ type: 'triangle', f0: 1568, dur: 0.22, gain: 0.1, at: 0.06 });
        break;
      case 'checkpoint':
        [523, 659, 784, 1046].forEach((f, i) => this.tone({ type: 'triangle', f0: f, dur: 0.18, gain: 0.1, at: i * 0.07 }));
        break;
      case 'die':
        this.tone({ type: 'square', f0: 440, f1: 90, dur: 0.45, gain: 0.06 });
        this.noise({ dur: 0.35, gain: 0.12, f0: 1200, f1: 200 });
        break;
      case 'win':
        [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone({ type: 'triangle', f0: f, dur: 0.25, gain: 0.1, at: i * 0.09 }));
        [523, 659, 784].forEach((f) => this.tone({ type: 'sine', f0: f * 2, dur: 1.2, gain: 0.06, at: 0.5, attack: 0.05 }));
        break;
      case 'place':
        this.tone({ type: 'square', f0: 190, f1: 120, dur: 0.05, gain: 0.05 });
        this.noise({ dur: 0.05, gain: 0.08, type: 'highpass', f0: 2000 });
        break;
      case 'break':
        this.noise({ dur: 0.13, gain: 0.18, type: 'bandpass', f0: 900, f1: 300, q: 1.5 });
        break;
      case 'crumble':
        this.noise({ dur: 0.35, gain: 0.16, f0: 600, f1: 120 });
        break;
      case 'click':
        this.tone({ type: 'sine', f0: 880, f1: 660, dur: 0.05, gain: 0.05 });
        break;
      case 'error':
        this.tone({ type: 'square', f0: 160, dur: 0.14, gain: 0.05 });
        break;
      case 'portal':
        this.noise({ dur: 0.7, gain: 0.14, type: 'bandpass', f0: 300, f1: 2400, q: 3 });
        this.tone({ type: 'sine', f0: 200, f1: 700, dur: 0.6, gain: 0.1 });
        break;
      case 'buy':
        [784, 988, 1318].forEach((f, i) => this.tone({ type: 'triangle', f0: f, dur: 0.2, gain: 0.1, at: i * 0.06 }));
        break;
      case 'chat':
        this.tone({ type: 'sine', f0: 1320, dur: 0.06, gain: 0.04 });
        break;
      case 'tick':
        this.tone({ type: 'square', f0: 1200, dur: 0.03, gain: 0.03 });
        break;
      case 'bop':
        this.tone({ type: 'square', f0: 220, f1: 90, dur: 0.12, gain: 0.08 * k });
        this.noise({ dur: 0.1, gain: 0.18 * k, type: 'bandpass', f0: 1400, f1: 500, q: 1.2 });
        break;
      case 'pop':
        this.tone({ type: 'sine', f0: 700, f1: 1500, dur: 0.12, gain: 0.12 });
        this.noise({ dur: 0.08, gain: 0.1, type: 'highpass', f0: 3000 });
        break;
      case 'round':
        [659, 880].forEach((f, i) => this.tone({ type: 'triangle', f0: f, dur: 0.16, gain: 0.1, at: i * 0.1 }));
        break;
      case 'count':
        this.tone({ type: 'triangle', f0: 660, dur: 0.12, gain: 0.1 });
        break;
      case 'go':
        this.tone({ type: 'triangle', f0: 1046, dur: 0.35, gain: 0.12 });
        this.tone({ type: 'sine', f0: 1318, dur: 0.35, gain: 0.06, at: 0.02 });
        break;
      case 'whoosh':
        this.noise({ dur: 0.35, gain: 0.14 * k, type: 'bandpass', f0: 500, f1: 2600, q: 1.5 });
        break;
      case 'ring':
        [988, 1318, 1760].forEach((f, i) => this.tone({ type: 'sine', f0: f, dur: 0.22, gain: 0.08, at: i * 0.05 }));
        break;
      case 'explode':
        this.noise({ dur: 0.9, gain: 0.32 * k, type: 'lowpass', f0: 1200, f1: 60 });
        this.tone({ type: 'sine', f0: 90, f1: 30, dur: 0.6, gain: 0.25 * k });
        break;
      case 'thunder':
        this.noise({ dur: 1.6, gain: 0.35, type: 'lowpass', f0: 700, f1: 40 });
        this.noise({ dur: 0.15, gain: 0.25, type: 'highpass', f0: 2500 });
        break;
      case 'rumble':
        this.noise({ dur: 1.2, gain: 0.22, type: 'lowpass', f0: 180, f1: 60 });
        break;
      case 'wind':
        this.noise({ dur: 1.4, gain: 0.12, type: 'bandpass', f0: 300, f1: 900, q: 0.8 });
        break;
      case 'alarm':
        [0, 0.28].forEach((at) => this.tone({ type: 'square', f0: 880, f1: 660, dur: 0.22, gain: 0.05, at }));
        break;
      case 'cash':
        this.tone({ type: 'triangle', f0: 1318, dur: 0.06, gain: 0.08 });
        this.tone({ type: 'triangle', f0: 1760, dur: 0.16, gain: 0.08, at: 0.05 });
        break;
      case 'mine':
        this.noise({ dur: 0.06, gain: 0.14, type: 'bandpass', f0: 2200, q: 2 });
        this.tone({ type: 'square', f0: 300 + Math.random() * 80, dur: 0.04, gain: 0.03 });
        break;
      case 'crack':
        this.noise({ dur: 0.2, gain: 0.2, type: 'bandpass', f0: 1600, f1: 400, q: 1.4 });
        break;
      case 'bite':
        this.tone({ type: 'sine', f0: 520, f1: 760, dur: 0.1, gain: 0.12 });
        this.tone({ type: 'sine', f0: 520, f1: 760, dur: 0.1, gain: 0.12, at: 0.14 });
        break;
      case 'reel':
        this.tone({ type: 'square', f0: 1800 + Math.random() * 300, dur: 0.02, gain: 0.015 });
        break;
      case 'catch':
        [784, 988, 1175, 1568].forEach((f, i) => this.tone({ type: 'triangle', f0: f, dur: 0.22, gain: 0.1, at: i * 0.07 }));
        break;
      case 'snap':
        this.noise({ dur: 0.12, gain: 0.2, type: 'highpass', f0: 1800 });
        this.tone({ type: 'sawtooth', f0: 400, f1: 80, dur: 0.25, gain: 0.05 });
        break;
      case 'ghost':
        this.tone({ type: 'sine', f0: 330, f1: 220, dur: 1.0, gain: 0.06, attack: 0.2 });
        this.tone({ type: 'sine', f0: 335, f1: 226, dur: 1.0, gain: 0.05, attack: 0.25 });
        break;
      case 'hurt':
        this.tone({ type: 'square', f0: 300, f1: 120, dur: 0.22, gain: 0.07 });
        this.noise({ dur: 0.18, gain: 0.12, f0: 900, f1: 200 });
        break;
      case 'splash':
        this.noise({ dur: 0.45, gain: 0.2 * k, type: 'lowpass', f0: 2600, f1: 300 });
        this.tone({ type: 'sine', f0: 420, f1: 140, dur: 0.18, gain: 0.06 * k });
        break;
      default:
        break;
    }
  }

  // ------------------------------------------------------------ music
  setMood(mood) {
    this.musicMood = mood;
  }

  startMusic() {
    if (this._musicTimer) return;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.3;
    this.melodyNote = 72;
    this._musicTimer = setInterval(() => this.scheduleMusic(), 40);
  }

  scheduleMusic() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const night = this.musicMood === 'night';
    const tense = this.musicMood === 'tense';
    const bpm = night ? 84 : tense ? 128 : 100;
    const eighth = 60 / bpm / 2;
    // I - vi - IV - V (or a minor loop at night)
    const prog = night ? [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]] : [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
    const scale = night ? [57, 60, 62, 64, 67, 69, 72, 74, 76] : [60, 62, 64, 67, 69, 72, 74, 76, 79];
    while (this.nextTime < c.currentTime + 0.2) {
      const s = this.step;
      const chord = prog[Math.floor(s / 16) % prog.length];
      const t = this.nextTime - c.currentTime;
      if (s % 16 === 0) {
        for (const n of chord) this.tone({ type: 'sine', f0: NOTE(n), dur: eighth * 15, gain: 0.025, attack: 0.4, at: t, dest: this.music });
      }
      if (s % 4 === 0) this.tone({ type: 'triangle', f0: NOTE(chord[0] - 24), dur: eighth * 1.8, gain: 0.07, at: t, dest: this.music });
      if (tense && s % 2 === 1) this.tone({ type: 'triangle', f0: NOTE(chord[0] - 12), dur: eighth * 0.8, gain: 0.03, at: t, dest: this.music });
      if (Math.random() < (night ? 0.28 : 0.42)) {
        let i = scale.indexOf(this.melodyNote);
        if (i < 0) i = 3;
        i = Math.max(0, Math.min(scale.length - 1, i + Math.floor(Math.random() * 5) - 2));
        if (s % 4 === 0 && Math.random() < 0.6) {
          // land on a chord tone on the beat
          const target = chord[Math.floor(Math.random() * 3)] + 12;
          const j = scale.indexOf(target);
          if (j >= 0) i = j;
        }
        this.melodyNote = scale[i];
        this.tone({ type: 'triangle', f0: NOTE(this.melodyNote), dur: eighth * 1.6, gain: 0.045, at: t, dest: this.music });
        this.tone({ type: 'sine', f0: NOTE(this.melodyNote), dur: eighth * 1.6, gain: 0.03, at: t, dest: this.delay });
      }
      this.step++;
      this.nextTime += eighth;
    }
  }
}
