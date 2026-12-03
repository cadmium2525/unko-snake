// 効果音とBGM（Web Audioで全部その場で合成。音源ファイルなし）

const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

// 8分音符 × 64ステップ（8小節）のオリジナル曲
const MEL = [
  72, 0, 76, 79, 76, 0, 72, 0, 74, 0, 77, 81, 79, 77, 76, 74,
  72, 0, 76, 79, 84, 0, 79, 76, 77, 76, 74, 71, 72, 0, 0, 0,
  81, 0, 79, 77, 76, 0, 72, 0, 74, 76, 77, 79, 77, 0, 74, 0,
  76, 0, 79, 84, 83, 0, 79, 0, 77, 0, 74, 71, 72, 0, 67, 0,
];
const BAS = [
  48, 0, 55, 0, 48, 0, 55, 0, 50, 0, 57, 0, 50, 0, 57, 0,
  48, 0, 55, 0, 45, 0, 52, 0, 53, 0, 55, 0, 48, 0, 43, 0,
  53, 0, 60, 0, 53, 0, 60, 0, 50, 0, 57, 0, 55, 0, 50, 0,
  48, 0, 55, 0, 52, 0, 55, 0, 55, 0, 50, 0, 48, 0, 43, 0,
];

export class Sound {
  constructor() {
    this.ctx = null;
    this.sfxOn = true;
    this.bgmOn = true;
    this.tempo = 1;
    this.key = 0;
    this.tension = false;
    this.bgmPlaying = false;
    this.step = 0;
    this.nextTime = 0;
    this.timer = null;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
      } catch (e) {
        return false;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(this.ctx.destination);
      this.sfx = this.ctx.createGain();
      this.sfx.gain.value = 0.9;
      this.sfx.connect(this.master);
      this.music = this.ctx.createGain();
      this.music.gain.value = 0.2;
      this.music.connect(this.master);
      const len = Math.floor(this.ctx.sampleRate * 1.5);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return true;
  }

  get ready() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  // ---- 部品 ----
  osc({ type = 'square', f = 440, f2 = null, dur = 0.1, vol = 0.2, at = 0, attack = 0.005, dest = null, vib = 0, vibF = 0, glide = 'exp' }) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (f2) {
      if (glide === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t0 + dur);
      else o.frequency.linearRampToValueAtTime(f2, t0 + dur);
    }
    if (vib) {
      const l = ctx.createOscillator();
      const lg = ctx.createGain();
      l.frequency.value = vibF;
      lg.gain.value = vib;
      l.connect(lg);
      lg.connect(o.frequency);
      l.start(t0);
      l.stop(t0 + dur + 0.05);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(dest || this.sfx);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  noise({ dur = 0.2, vol = 0.2, type = 'lowpass', f = 1000, f2 = null, q = 1, at = 0, attack = 0.005, dest = null }) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const fl = ctx.createBiquadFilter();
    fl.type = type;
    fl.frequency.setValueAtTime(f, t0);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    fl.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(fl);
    fl.connect(g);
    g.connect(dest || this.sfx);
    src.start(t0, Math.random());
    src.stop(t0 + dur + 0.05);
  }

  // ぶぅ～（おなら）
  fart(len = 0.5, pitch = 1, vol = 0.3, at = 0) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + at;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(120 * pitch, t0);
    o.frequency.linearRampToValueAtTime(65 * pitch, t0 + len);
    const l = ctx.createOscillator();
    l.type = 'square';
    l.frequency.setValueAtTime(18, t0);
    l.frequency.linearRampToValueAtTime(28, t0 + len);
    const lg = ctx.createGain();
    lg.gain.value = 30 * pitch;
    l.connect(lg);
    lg.connect(o.frequency);
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = 700;
    fl.Q.value = 4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.03);
    g.gain.setValueAtTime(vol, t0 + len * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    o.connect(fl);
    fl.connect(g);
    g.connect(this.sfx);
    o.start(t0);
    l.start(t0);
    o.stop(t0 + len + 0.05);
    l.stop(t0 + len + 0.05);
    this.noise({ dur: len, vol: vol * 0.25, type: 'bandpass', f: 350, q: 2, at });
  }

  // ---- 効果音 ----
  play(name, arg = 0) {
    if (!this.sfxOn || !this.ready) return;
    switch (name) {
      case 'eat': {
        const k = 1 + Math.min(arg, 8) * 0.07;
        this.osc({ type: 'square', f: 520 * k, f2: 900 * k, dur: 0.07, vol: 0.11 });
        this.osc({ type: 'square', f: 1040 * k, dur: 0.06, vol: 0.07, at: 0.05 });
        break;
      }
      case 'fly':
        this.osc({ type: 'sawtooth', f: 260, dur: 0.12, vol: 0.06, vib: 60, vibF: 70 });
        this.osc({ type: 'square', f: 880, f2: 1320, dur: 0.06, vol: 0.08, at: 0.08 });
        break;
      case 'poop': {
        // arg: 0..3 大きさ
        const n = arg + 1;
        for (let i = 0; i < n; i++) {
          const at = i * 0.11;
          this.osc({ type: 'sawtooth', f: 170 - i * 10, f2: 60, dur: 0.14, vol: 0.18, at });
          this.noise({ dur: 0.09, vol: 0.2, f: 900, f2: 200, at });
        }
        this.osc({ type: 'sine', f: 320, f2: 70, dur: 0.16, vol: 0.32, at: n * 0.11 });
        break;
      }
      case 'golden':
        this.play('poop', 1);
        [1319, 1568, 2093].forEach((f, i) => this.osc({ type: 'triangle', f, dur: 0.25, vol: 0.12, at: 0.25 + i * 0.07 }));
        break;
      case 'forced':
        for (let i = 0; i < 5; i++) this.noise({ dur: 0.12, vol: 0.22, f: 1000, f2: 150, at: i * 0.09 });
        this.fart(0.9, 0.8, 0.32, 0.05);
        break;
      case 'fart':
        this.fart(0.35 + Math.random() * 0.25, 1 + Math.random() * 0.4, 0.2);
        break;
      case 'fail':
        this.osc({ type: 'sine', f: 220, f2: 160, dur: 0.12, vol: 0.18 });
        break;
      case 'growl':
        this.osc({ type: 'sawtooth', f: 70, f2: 95, dur: 0.6, vol: 0.12, vib: 25, vibF: 9, glide: 'lin' });
        this.noise({ dur: 0.6, vol: 0.06, f: 300, q: 3 });
        break;
      case 'canPoop':
        this.osc({ type: 'triangle', f: 660, dur: 0.08, vol: 0.12 });
        this.osc({ type: 'triangle', f: 990, dur: 0.12, vol: 0.12, at: 0.08 });
        break;
      case 'alarm':
        this.osc({ type: 'square', f: 880 + arg * 120, dur: 0.07, vol: 0.07 });
        break;
      case 'holdStart':
        [988, 784, 988, 784].forEach((f, i) => this.osc({ type: 'square', f, dur: 0.09, vol: 0.09, at: i * 0.1 }));
        break;
      case 'flush':
        this.noise({ dur: 1.3, vol: 0.22, type: 'bandpass', f: 2200, f2: 300, q: 1.5, attack: 0.05 });
        this.osc({ type: 'sine', f: 700, f2: 180, dur: 1.0, vol: 0.1, vib: 40, vibF: 12, at: 0.1 });
        [1047, 1319, 1568, 2093].forEach((f, i) => this.osc({ type: 'triangle', f, dur: 0.2, vol: 0.1, at: 0.9 + i * 0.07 }));
        break;
      case 'pinpon':
        this.osc({ type: 'sine', f: 784, dur: 0.35, vol: 0.18 });
        this.osc({ type: 'sine', f: 622, dur: 0.5, vol: 0.18, at: 0.25 });
        break;
      case 'coin':
        this.osc({ type: 'square', f: 988, dur: 0.08, vol: 0.1 });
        this.osc({ type: 'square', f: 1319, dur: 0.3, vol: 0.1, at: 0.08 });
        break;
      case 'star':
        [1047, 1319, 1568, 2093, 1568, 2093].forEach((f, i) => this.osc({ type: 'square', f, dur: 0.08, vol: 0.07, at: i * 0.06 }));
        break;
      case 'pill':
        this.noise({ dur: 0.45, vol: 0.08, type: 'highpass', f: 3000, f2: 7000 });
        this.osc({ type: 'sine', f: 800, f2: 1400, dur: 0.3, vol: 0.1 });
        break;
      case 'mushroom':
        this.osc({ type: 'sine', f: 500, f2: 250, dur: 0.6, vol: 0.14, vib: 80, vibF: 9 });
        break;
      case 'spicy':
        this.noise({ dur: 0.35, vol: 0.14, type: 'bandpass', f: 1200, f2: 4000, q: 2 });
        this.osc({ type: 'sawtooth', f: 300, f2: 900, dur: 0.25, vol: 0.08 });
        break;
      case 'clean':
        this.osc({ type: 'sine', f: 1500, f2: 3200, dur: 0.22, vol: 0.1 });
        this.osc({ type: 'triangle', f: 2400, dur: 0.15, vol: 0.06, at: 0.12 });
        break;
      case 'crash':
        this.noise({ dur: 0.18, vol: 0.2, f: 2000, f2: 200 });
        this.osc({ type: 'square', f: 240, f2: 60, dur: 0.15, vol: 0.1 });
        break;
      case 'levelup':
        [523, 659, 784, 1047].forEach((f, i) => this.osc({ type: 'triangle', f, dur: 0.14, vol: 0.14, at: i * 0.07 }));
        break;
      case 'event':
        this.osc({ type: 'triangle', f: 784, dur: 0.1, vol: 0.14 });
        this.osc({ type: 'triangle', f: 1047, dur: 0.18, vol: 0.14, at: 0.1 });
        break;
      case 'rain':
        this.noise({ dur: 4, vol: 0.05, type: 'highpass', f: 2500, attack: 0.5 });
        break;
      case 'beetle':
        for (let i = 0; i < 3; i++) this.osc({ type: 'triangle', f: 600 + i * 100, dur: 0.05, vol: 0.08, at: i * 0.07 });
        break;
      case 'near':
        this.osc({ type: 'sine', f: 1800, dur: 0.04, vol: 0.04 });
        break;
      case 'combo':
        this.osc({ type: 'triangle', f: 660 * (1 + arg * 0.08), dur: 0.1, vol: 0.08, at: 0.06 });
        break;
      case 'die':
        this.noise({ dur: 0.35, vol: 0.25, f: 1500, f2: 100 });
        this.osc({ type: 'square', f: 440, f2: 90, dur: 0.6, vol: 0.14, at: 0.05 });
        break;
      case 'count':
        this.osc({ type: 'square', f: arg ? 1047 : 523, dur: arg ? 0.3 : 0.12, vol: 0.1 });
        break;
      case 'record':
        [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.osc({ type: 'square', f, dur: 0.16, vol: 0.08, at: i * 0.09 }));
        break;
      case 'click':
        this.osc({ type: 'sine', f: 1200, dur: 0.04, vol: 0.08 });
        break;
      case 'unlock':
        [784, 988, 1175, 1568].forEach((f, i) => this.osc({ type: 'triangle', f, dur: 0.18, vol: 0.12, at: i * 0.08 }));
        break;
      case 'jump':
        this.fart(0.32, 1.35, 0.26);
        this.osc({ type: 'sine', f: 300, f2: 1100, dur: 0.22, vol: 0.12, at: 0.04 });
        break;
      case 'fartFail':
        this.noise({ dur: 0.08, vol: 0.08, type: 'bandpass', f: 500, q: 3 });
        break;
      case 'land':
        this.osc({ type: 'sine', f: 180, f2: 70, dur: 0.1, vol: 0.18 });
        break;
      case 'dodge':
        this.osc({ type: 'sine', f: 180, f2: 70, dur: 0.1, vol: 0.18 });
        [1319, 1760, 2349].forEach((f, i) => this.osc({ type: 'square', f, dur: 0.07, vol: 0.07, at: 0.05 + i * 0.05 }));
        break;
      case 'rivalWarn':
        [0, 0.28].forEach((at) => this.osc({ type: 'sawtooth', f: 233, f2: 207, dur: 0.22, vol: 0.1, at }));
        break;
      case 'rivalSpawn':
        [392, 370, 311].forEach((f, i) => this.osc({ type: 'square', f, dur: i === 2 ? 0.45 : 0.14, vol: 0.09, at: i * 0.15, vib: i === 2 ? 12 : 0, vibF: 7 }));
        this.osc({ type: 'triangle', f: 98, dur: 0.6, vol: 0.2, at: 0.3 });
        break;
      case 'rivalEat':
        this.osc({ type: 'square', f: 300, f2: 180, dur: 0.08, vol: 0.08 });
        this.osc({ type: 'square', f: 240, f2: 140, dur: 0.08, vol: 0.06, at: 0.07 });
        break;
      case 'rivalPoop':
        this.osc({ type: 'sawtooth', f: 120, f2: 50, dur: 0.16, vol: 0.14 });
        this.noise({ dur: 0.1, vol: 0.14, f: 700, f2: 150 });
        this.osc({ type: 'square', f: 330, f2: 290, dur: 0.18, vol: 0.05, at: 0.12 });
        break;
      case 'rivalKill':
        this.noise({ dur: 0.4, vol: 0.28, f: 3000, f2: 120 });
        this.osc({ type: 'square', f: 200, f2: 50, dur: 0.3, vol: 0.12 });
        [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.osc({ type: 'square', f, dur: 0.12, vol: 0.08, at: 0.2 + i * 0.06 }));
        this.osc({ type: 'triangle', f: 2093, dur: 0.4, vol: 0.1, at: 0.56 });
        break;
      case 'rivalLeave':
        [392, 330, 262].forEach((f, i) => this.osc({ type: 'triangle', f, dur: 0.12, vol: 0.08, at: i * 0.1 }));
        break;
      case 'stage':
        this.noise({ dur: 0.6, vol: 0.1, type: 'bandpass', f: 600, f2: 4000, q: 1, attack: 0.1 });
        [[523, 659, 784], [587, 740, 880], [659, 831, 988]].forEach((ch, i) => ch.forEach((f) => this.osc({ type: 'triangle', f, dur: 0.3, vol: 0.06, at: 0.15 + i * 0.16 })));
        break;
      case 'clutch':
        [1568, 2093, 2637, 3136].forEach((f, i) => this.osc({ type: 'square', f, dur: 0.1, vol: 0.07, at: 0.18 + i * 0.05 }));
        this.osc({ type: 'sine', f: 1200, f2: 300, dur: 0.25, vol: 0.12 });
        break;
      case 'buy':
        [988, 1319, 1568, 1976].forEach((f, i) => this.osc({ type: 'square', f, dur: 0.1, vol: 0.08, at: i * 0.06 }));
        break;
      case 'mission':
        [784, 1047, 1319].forEach((f, i) => this.osc({ type: 'triangle', f, dur: 0.12, vol: 0.12, at: i * 0.08 }));
        this.osc({ type: 'triangle', f: 1568, dur: 0.35, vol: 0.12, at: 0.26 });
        break;
      default:
        break;
    }
  }

  // ---- BGM ----
  startBgm() {
    if (!this.bgmOn || !this.ctx || this.bgmPlaying) return;
    this.bgmPlaying = true;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 30);
  }

  stopBgm() {
    this.bgmPlaying = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  setBgm(on) {
    this.bgmOn = on;
    if (on) this.startBgm();
    else this.stopBgm();
  }

  schedule() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    if (this.nextTime < ctx.currentTime - 0.2) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + 0.15) {
      const spb = 60 / (132 * this.tempo) / 2;
      const s = this.step % MEL.length;
      const at = this.nextTime - ctx.currentTime;
      const m = MEL[s];
      const b = BAS[s];
      const k = this.key;
      const t = Math.max(0, at);
      if (m) this.osc({ type: 'square', f: mtof(m + k), dur: spb * 0.9, vol: 0.05, at: t, dest: this.music });
      if (b) this.osc({ type: 'triangle', f: mtof(b + k), dur: spb * 1.7, vol: 0.2, at: t, dest: this.music });
      if (s % 4 === 0) this.osc({ type: 'sine', f: 150, f2: 45, dur: 0.12, vol: 0.28, at: t, dest: this.music });
      if (s % 8 === 4) this.noise({ dur: 0.09, vol: 0.09, type: 'bandpass', f: 1800, q: 0.8, at: t, dest: this.music });
      if (s % 2 === 1 || this.tension) this.noise({ dur: 0.03, vol: 0.035, type: 'highpass', f: 7000, at: t, dest: this.music });
      if (this.tension && s % 2 === 0) {
        // ライバルがいる間はベースが刻んで緊張感アップ
        this.osc({ type: 'sawtooth', f: mtof((BAS[s - (s % 8)] || 48) + k - 12), dur: spb * 0.5, vol: 0.06, at: t, dest: this.music });
      }
      this.nextTime += spb;
      this.step++;
    }
  }
}
