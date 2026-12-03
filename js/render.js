// Canvas描画（ヘビ・うんこ・アイテム・エフェクト）
import { ITEM_DEFS, STAGES, RIVAL_SKIN } from './data.js';

export const FONT = '"M PLUS Rounded 1c","Hiragino Maru Gothic ProN","Hiragino Sans","Yu Gothic","Meiryo",sans-serif';
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Segoe UI Symbol",sans-serif';

const TAU = Math.PI * 2;
const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const DIRV = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const DIR_ANG = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

export function skinColor(skin, i, now) {
  if (skin.rainbow) return `hsl(${(((i * 26 - now * 90) % 360) + 360) % 360},85%,66%)`;
  return skin.colors[i % skin.colors.length];
}

const POOP_PAL = {
  brown: { base: '#8B5A2B', mid: '#9A6634', top: '#A8723C', hi: 'rgba(255,220,170,.55)', line: '#5A3516' },
  gold: { base: '#F2B620', mid: '#FFCD3C', top: '#FFDE6E', hi: 'rgba(255,255,235,.9)', line: '#A87500' },
  mess: { base: '#76482A', mid: '#80502C', top: '#8C5A33', hi: 'rgba(255,220,170,.4)', line: '#432611' },
  rival: { base: '#6E4699', mid: '#7D54AB', top: '#9168BF', hi: 'rgba(235,215,255,.55)', line: '#33184F' },
};

export function drawPoopShape(c, s, kind, pal = null) {
  const P = pal || POOP_PAL[kind];
  c.save();
  c.translate(0.1 * s, 0.1 * s);
  const lw = Math.max(1, s * 0.055);
  c.lineWidth = lw;
  c.strokeStyle = P.line;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const ell = (cx, cy, rx, ry, fill) => {
    c.beginPath();
    c.ellipse(cx * s, cy * s, rx * s, ry * s, 0, 0, TAU);
    c.fillStyle = fill;
    c.fill();
    c.stroke();
  };
  if (kind === 'mess') {
    // べちゃっと平たい
    c.fillStyle = P.base;
    for (const [x, y, r] of [[0.08, 0.86, 0.06], [0.93, 0.8, 0.05], [0.16, 0.62, 0.04], [0.86, 0.6, 0.035]]) {
      c.beginPath();
      c.arc(x * s, y * s, r * s, 0, TAU);
      c.fill();
    }
    ell(0.5, 0.82, 0.42, 0.15, P.base);
    ell(0.48, 0.68, 0.28, 0.12, P.mid);
    c.beginPath();
    c.moveTo(0.38 * s, 0.64 * s);
    c.quadraticCurveTo(0.5 * s, 0.4 * s, 0.6 * s, 0.5 * s);
    c.quadraticCurveTo(0.56 * s, 0.58 * s, 0.6 * s, 0.66 * s);
    c.closePath();
    c.fillStyle = P.top;
    c.fill();
    c.stroke();
    c.strokeStyle = P.hi;
    c.beginPath();
    c.ellipse(0.5 * s, 0.82 * s, 0.32 * s, 0.09 * s, 0, Math.PI * 1.1, Math.PI * 1.45);
    c.stroke();
    // ぐるぐる目
    c.strokeStyle = '#fff';
    c.lineWidth = Math.max(1, s * 0.035);
    for (const ex of [0.4, 0.57]) {
      c.beginPath();
      c.arc(ex * s, 0.69 * s, 0.045 * s, 0, Math.PI * 1.6);
      c.stroke();
    }
    c.restore();
    return;
  }
  // とんがり
  c.beginPath();
  c.moveTo(0.4 * s, 0.37 * s);
  c.quadraticCurveTo(0.47 * s, 0.07 * s, 0.63 * s, 0.13 * s);
  c.quadraticCurveTo(0.55 * s, 0.24 * s, 0.62 * s, 0.37 * s);
  c.closePath();
  c.fillStyle = P.top;
  c.fill();
  c.stroke();
  ell(0.5, 0.8, 0.44, 0.17, P.base);
  ell(0.5, 0.6, 0.34, 0.15, P.mid);
  ell(0.5, 0.42, 0.23, 0.12, P.top);
  // ハイライト
  c.strokeStyle = P.hi;
  c.lineWidth = Math.max(1, s * 0.05);
  c.beginPath();
  c.ellipse(0.5 * s, 0.8 * s, 0.34 * s, 0.1 * s, 0, Math.PI * 1.08, Math.PI * 1.42);
  c.stroke();
  c.beginPath();
  c.ellipse(0.5 * s, 0.6 * s, 0.25 * s, 0.08 * s, 0, Math.PI * 1.1, Math.PI * 1.42);
  c.stroke();
  c.beginPath();
  c.ellipse(0.5 * s, 0.42 * s, 0.15 * s, 0.06 * s, 0, Math.PI * 1.1, Math.PI * 1.45);
  c.stroke();
  if (kind === 'rival') {
    // ツノ
    c.fillStyle = '#FF4F7B';
    for (const sd of [-1, 1]) {
      c.beginPath();
      c.moveTo((0.5 + sd * 0.13) * s, 0.36 * s);
      c.lineTo((0.5 + sd * 0.27) * s, 0.16 * s);
      c.lineTo((0.5 + sd * 0.22) * s, 0.4 * s);
      c.closePath();
      c.fill();
      c.stroke();
    }
    // おこった顔
    c.fillStyle = '#fff';
    for (const ex of [0.4, 0.6]) {
      c.beginPath();
      c.ellipse(ex * s, 0.59 * s, 0.065 * s, 0.06 * s, 0, 0, TAU);
      c.fill();
    }
    c.fillStyle = '#1C0A2E';
    for (const ex of [0.41, 0.59]) {
      c.beginPath();
      c.arc(ex * s, 0.6 * s, 0.035 * s, 0, TAU);
      c.fill();
    }
    c.strokeStyle = '#1C0A2E';
    c.lineWidth = Math.max(1, s * 0.04);
    c.beginPath();
    c.moveTo(0.31 * s, 0.5 * s);
    c.lineTo(0.46 * s, 0.55 * s);
    c.moveTo(0.69 * s, 0.5 * s);
    c.lineTo(0.54 * s, 0.55 * s);
    c.stroke();
    c.beginPath();
    c.arc(0.5 * s, 0.71 * s, 0.06 * s, 1.15 * Math.PI, 1.85 * Math.PI);
    c.stroke();
    c.restore();
    return;
  }
  // かお
  c.fillStyle = '#fff';
  for (const ex of [0.4, 0.6]) {
    c.beginPath();
    c.ellipse(ex * s, 0.575 * s, 0.065 * s, 0.075 * s, 0, 0, TAU);
    c.fill();
  }
  c.fillStyle = '#2B1608';
  for (const ex of [0.41, 0.61]) {
    c.beginPath();
    c.arc(ex * s, 0.59 * s, 0.037 * s, 0, TAU);
    c.fill();
  }
  c.strokeStyle = '#2B1608';
  c.lineWidth = Math.max(1, s * 0.035);
  c.beginPath();
  c.arc(0.5 * s, 0.63 * s, 0.06 * s, 0.2 * Math.PI, 0.8 * Math.PI);
  c.stroke();
  c.fillStyle = 'rgba(255,120,120,.45)';
  for (const ex of [0.3, 0.7]) {
    c.beginPath();
    c.ellipse(ex * s, 0.66 * s, 0.05 * s, 0.03 * s, 0, 0, TAU);
    c.fill();
  }
  if (kind === 'gold') {
    c.fillStyle = '#fff';
    star4(c, 0.78 * s, 0.3 * s, 0.09 * s);
    star4(c, 0.2 * s, 0.45 * s, 0.06 * s);
  }
  c.restore();
}

function star4(c, x, y, r) {
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x, y, x + r, y);
  c.quadraticCurveTo(x, y, x, y + r);
  c.quadraticCurveTo(x, y, x - r, y);
  c.quadraticCurveTo(x, y, x, y - r);
  c.fill();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cols = 15;
    this.rows = 21;
    this.cell = 20;
    this.dpr = 1;
    this.W = 300;
    this.H = 420;
    this.cache = new Map();
    this.particles = [];
    this.floaters = [];
    this.shakeMag = 0;
    this.flash = 0;
    this.flashColor = '#fff';
    this.poopStyle = null;
    this.curStage = null;
    this.prevStage = null;
    this.stageFade = 0;
  }

  setPoopStyle(style) {
    this.poopStyle = style && style.pal ? style : null;
  }

  setGrid(cols, rows) {
    this.cols = cols;
    this.rows = rows;
  }

  fit(availW, availH, dprOverride) {
    const cell = Math.max(6, Math.floor(Math.min(availW / this.cols, availH / this.rows)));
    const dpr = dprOverride || Math.min(window.devicePixelRatio || 1, 2);
    const W = cell * this.cols;
    const H = cell * this.rows;
    if (cell === this.cell && dpr === this.dpr && W === this.W && H === this.H && this.canvas.width === Math.round(W * dpr)) return;
    this.cell = cell;
    this.dpr = dpr;
    this.W = W;
    this.H = H;
    this.canvas.width = Math.round(W * dpr);
    this.canvas.height = Math.round(H * dpr);
    if (this.canvas.style) {
      this.canvas.style.width = `${W}px`;
      this.canvas.style.height = `${H}px`;
    }
    this.cache.clear();
  }

  reset() {
    this.particles = [];
    this.floaters = [];
    this.shakeMag = 0;
    this.flash = 0;
    this.curStage = null;
    this.prevStage = null;
    this.stageFade = 0;
  }

  // ---- キャッシュ ----
  sprite(key, w, h, fn) {
    let s = this.cache.get(key);
    if (!s) {
      s = document.createElement('canvas');
      s.width = Math.max(1, Math.ceil(w * this.dpr));
      s.height = Math.max(1, Math.ceil(h * this.dpr));
      const c = s.getContext('2d');
      c.scale(this.dpr, this.dpr);
      fn(c, w, h);
      this.cache.set(key, s);
    }
    return s;
  }

  bgSprite(si = 0) {
    const st = STAGES[si] || STAGES[0];
    return this.sprite(`bg:${st.id}`, this.W, this.H, (c, w, h) => {
      const s = this.cell;
      for (let y = 0; y < this.rows; y++) {
        for (let x = 0; x < this.cols; x++) {
          c.fillStyle = (x + y) % 2 ? st.b : st.a;
          c.fillRect(x * s, y * s, s, s);
        }
      }
      let seed = 7 + si * 131;
      const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const area = this.cols * this.rows;
      c.lineCap = 'round';
      if (st.deco === 'grass') {
        c.strokeStyle = st.id === 'sunset' ? 'rgba(205,120,70,0.28)' : 'rgba(110,165,70,0.28)';
        c.lineWidth = Math.max(1, s * 0.05);
        for (let i = 0; i < area * 0.22; i++) {
          const gx = r() * w;
          const gy = r() * h;
          c.beginPath();
          c.moveTo(gx, gy);
          c.lineTo(gx - s * 0.08, gy - s * 0.18);
          c.moveTo(gx, gy);
          c.lineTo(gx + s * 0.07, gy - s * 0.2);
          c.stroke();
        }
        if (st.id === 'sunset') {
          c.fillStyle = 'rgba(255,170,90,0.35)';
          for (let i = 0; i < area * 0.03; i++) {
            c.beginPath();
            c.arc(r() * w, r() * h, s * 0.09, 0, TAU);
            c.fill();
          }
        }
      } else if (st.deco === 'shell') {
        c.fillStyle = 'rgba(190,150,90,0.3)';
        for (let i = 0; i < area * 0.5; i++) {
          c.beginPath();
          c.arc(r() * w, r() * h, s * (0.02 + r() * 0.03), 0, TAU);
          c.fill();
        }
        for (let i = 0; i < area * 0.035; i++) {
          const x = r() * w;
          const y = r() * h;
          const rr = s * (0.12 + r() * 0.06);
          c.fillStyle = r() < 0.5 ? 'rgba(255,190,170,0.75)' : 'rgba(255,240,225,0.85)';
          c.beginPath();
          c.moveTo(x, y);
          c.arc(x, y, rr, Math.PI * 1.1, Math.PI * 1.9);
          c.closePath();
          c.fill();
          c.strokeStyle = 'rgba(200,130,110,0.5)';
          c.lineWidth = Math.max(0.8, s * 0.025);
          for (let k = 0; k < 3; k++) {
            const a = Math.PI * (1.25 + k * 0.25);
            c.beginPath();
            c.moveTo(x, y);
            c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
            c.stroke();
          }
        }
      } else if (st.deco === 'petal') {
        for (let i = 0; i < area * 0.14; i++) {
          const x = r() * w;
          const y = r() * h;
          c.save();
          c.translate(x, y);
          c.rotate(r() * TAU);
          c.fillStyle = r() < 0.6 ? 'rgba(255,150,190,0.55)' : 'rgba(255,200,220,0.7)';
          c.beginPath();
          c.ellipse(0, 0, s * 0.12, s * 0.07, 0, 0, TAU);
          c.fill();
          c.restore();
        }
      } else if (st.deco === 'snow') {
        for (let i = 0; i < area * 0.3; i++) {
          c.fillStyle = r() < 0.7 ? 'rgba(255,255,255,0.9)' : 'rgba(170,200,235,0.45)';
          c.beginPath();
          c.arc(r() * w, r() * h, s * (0.03 + r() * 0.06), 0, TAU);
          c.fill();
        }
      } else if (st.deco === 'star') {
        for (let i = 0; i < area * 0.12; i++) {
          c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.75)' : 'rgba(255,240,170,0.7)';
          star4(c, r() * w, r() * h, s * (0.06 + r() * 0.08));
        }
        if (st.id === 'space') {
          for (let i = 0; i < 3; i++) {
            const x = r() * w;
            const y = r() * h;
            const rr = s * (0.5 + r() * 0.5);
            c.fillStyle = ['rgba(255,170,200,0.35)', 'rgba(150,210,255,0.35)', 'rgba(255,220,140,0.35)'][i];
            c.beginPath();
            c.arc(x, y, rr, 0, TAU);
            c.fill();
            c.strokeStyle = 'rgba(255,255,255,0.35)';
            c.lineWidth = Math.max(1, s * 0.06);
            c.beginPath();
            c.ellipse(x, y, rr * 1.6, rr * 0.4, -0.35, 0, TAU);
            c.stroke();
          }
        }
      }
      c.fillStyle = 'rgba(255,255,255,0.35)';
      for (let i = 0; i < area * 0.05; i++) {
        c.beginPath();
        c.arc(r() * w, r() * h, s * 0.05, 0, TAU);
        c.fill();
      }
    });
  }

  poopSprite(kind, style = null) {
    const s = this.cell;
    const pal = style && (kind === 'brown' || kind === 'mess') ? style.pal : null;
    return this.sprite(`poop:${kind}:${pal ? style.id : ''}`, s * 1.2, s * 1.2, (c) => drawPoopShape(c, s, kind, pal));
  }

  emojiSprite(e, size) {
    const sz = Math.max(4, Math.round(size));
    return this.sprite(`e:${e}:${sz}`, sz * 1.3, sz * 1.3, (c, w, h) => {
      c.font = `${sz}px ${EMOJI_FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(e, w / 2, h / 2 + sz * 0.07);
    });
  }

  glowSprite(color) {
    const s = this.cell;
    return this.sprite(`glow:${color}`, s * 2, s * 2, (c, w) => {
      const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, color);
      g.addColorStop(0.45, `${color}88`);
      g.addColorStop(1, `${color}00`);
      c.fillStyle = g;
      c.fillRect(0, 0, w, w);
    });
  }

  drawEmoji(ctx, e, cx, cy, size, alpha = 1) {
    const sp = this.emojiSprite(e, size);
    const w = Math.max(4, Math.round(size)) * 1.3;
    if (alpha !== 1) ctx.globalAlpha = alpha;
    ctx.drawImage(sp, cx - w / 2, cy - w / 2, w, w);
    if (alpha !== 1) ctx.globalAlpha = 1;
  }

  // ---- エフェクト ----
  shake(mag) {
    this.shakeMag = Math.max(this.shakeMag, mag);
  }

  doFlash(color = '#fff', a = 0.6) {
    this.flashColor = color;
    this.flash = Math.max(this.flash, a);
  }

  // x, y はマス単位（中心は +0.5）
  burst(x, y, opts = {}) {
    const { n = 10, colors = ['#fff'], speed = 4, life = 0.6, size = 0.1, gravity = 6, type = 'dot', emoji = null, spread = TAU, angle = 0, grow = 0 } = opts;
    for (let i = 0; i < n; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const sp = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        g: gravity,
        life: life * (0.6 + Math.random() * 0.6),
        max: 0,
        size: size * (0.6 + Math.random() * 0.8),
        color: colors[(Math.random() * colors.length) | 0],
        type, emoji, grow,
        rot: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 8,
      });
    }
    for (const p of this.particles) if (!p.max) p.max = p.life;
    if (this.particles.length > 400) this.particles.splice(0, this.particles.length - 400);
  }

  floater(x, y, text, opts = {}) {
    const { color = '#fff', stroke = '#4A2C17', size = 0.55, life = 0.9, vy = -1.4 } = opts;
    this.floaters.push({ x, y, text, color, stroke, size, life, max: life, vy });
    if (this.floaters.length > 30) this.floaters.shift();
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98;
      p.rot += p.vr * dt;
      p.size += p.grow * dt;
    }
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.floaters.splice(i, 1);
        continue;
      }
      f.y += f.vy * dt;
      f.vy *= 0.94;
    }
    this.stageFade = Math.max(0, this.stageFade - dt * 0.7);
    this.shakeMag *= Math.pow(0.002, dt);
    if (this.shakeMag < 0.05) this.shakeMag = 0;
    this.flash = Math.max(0, this.flash - dt * 2.5);
  }

  // ---- 描画本体 ----
  draw(g, opts = {}) {
    const { now = performance.now() / 1000, skin, deadT = 0, card = false, hat = null } = opts;
    const t = g.state === 'playing' ? g.progress() : 1;
    const si = g.stage || 0;
    if (this.curStage == null) this.curStage = si;
    if (si !== this.curStage) {
      this.prevStage = this.curStage;
      this.curStage = si;
      this.stageFade = 1;
    }
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.W, this.H);
    let mag = this.shakeMag;
    if (g.holding && g.state === 'playing') mag = Math.max(mag, 0.8 + g.holdT * 0.7);
    const sx = mag ? (Math.random() * 2 - 1) * mag : 0;
    const sy = mag ? (Math.random() * 2 - 1) * mag : 0;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.drawImage(this.bgSprite(si), 0, 0, this.W, this.H);
    if (this.stageFade > 0 && this.prevStage != null && this.prevStage !== si) {
      ctx.globalAlpha = this.stageFade;
      ctx.drawImage(this.bgSprite(this.prevStage), 0, 0, this.W, this.H);
      ctx.globalAlpha = 1;
    }
    this.drawRocks(ctx, g);
    this.drawToilet(ctx, g, now);
    this.drawPoops(ctx, g, now);
    this.drawItems(ctx, g, now);
    this.drawRival(ctx, g, now);
    this.drawSnake(ctx, g, t, now, skin, deadT, g, { hat, lift: g.airLift ? g.airLift() : 0 });
    this.drawFlies(ctx, g, now);
    this.drawBeetle(ctx, g);
    this.drawParticles(ctx);
    if (g.rain > 0) this.drawRain(ctx, g, now);
    ctx.restore();

    const W = this.W;
    const H = this.H;
    if (g.holding && g.state === 'playing') {
      const a = 0.22 + 0.14 * Math.sin(now * 14);
      const grad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
      grad.addColorStop(0, 'rgba(255,40,40,0)');
      grad.addColorStop(1, `rgba(255,40,40,${a})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }
    if (g.fx.star > 0) {
      ctx.lineWidth = 5;
      ctx.strokeStyle = `hsl(${(now * 300) % 360},90%,60%)`;
      ctx.strokeRect(2.5, 2.5, W - 5, H - 5);
    }
    if (g.fx.confuse > 0) {
      ctx.fillStyle = `rgba(170,90,255,${0.08 + 0.05 * Math.sin(now * 6)})`;
      ctx.fillRect(0, 0, W, H);
    }
    this.drawFloaters(ctx);
    if (this.flash > 0) {
      ctx.globalAlpha = this.flash;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    if (g.state === 'dead' && !card) {
      ctx.fillStyle = `rgba(60,30,10,${Math.min(0.4, deadT * 0.45)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  drawRocks(ctx, g) {
    const c = this.cell;
    for (const r of g.rocks.values()) this.drawEmoji(ctx, '🪨', (r.x + 0.5) * c, (r.y + 0.5) * c, c * 0.85);
  }

  drawToilet(ctx, g, now) {
    const t = g.toilet;
    if (!t) return;
    const c = this.cell;
    const cx = (t.x + 0.5) * c;
    const cy = (t.y + 0.5) * c;
    const age = g.time - t.born;
    const left = t.life - age;
    const pulse = 1 + 0.12 * Math.sin(now * 6);
    const gl = this.glowSprite('#4FD8FF');
    const gs = c * 2 * pulse;
    ctx.drawImage(gl, cx - gs / 2, cy - gs / 2, gs, gs);
    ctx.lineWidth = Math.max(2, c * 0.1);
    ctx.strokeStyle = 'rgba(255,255,255,.9)';
    ctx.beginPath();
    ctx.arc(cx, cy, c * 0.62, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(left / t.life, 0, 1));
    ctx.stroke();
    const sc = age < 0.4 ? easeOutBack(age / 0.4) : 1;
    const blink = left < 3 && Math.floor(now * 8) % 2 === 0;
    this.drawEmoji(ctx, '🚽', cx, cy - c * 0.04, c * 0.92 * sc, blink ? 0.35 : 1);
  }

  drawPoops(ctx, g, now) {
    const c = this.cell;
    for (const p of g.poops) {
      const age = g.time - p.born;
      const sc = age < 0.35 ? Math.max(0.01, easeOutBack(age / 0.35)) : 1;
      const kind = p.golden ? 'gold' : p.rival ? 'rival' : p.forced ? 'mess' : 'brown';
      const sp = this.poopSprite(kind, this.poopStyle);
      const k = p.size * sc;
      const cx = (p.x + 0.5) * c;
      const by = (p.y + 0.97) * c;
      const w = 1.2 * c * k;
      if (p.flip) {
        ctx.save();
        ctx.translate(cx, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(sp, -0.6 * c * k, by - 1.07 * c * k, w, w);
        ctx.restore();
      } else {
        ctx.drawImage(sp, cx - 0.6 * c * k, by - 1.07 * c * k, w, w);
      }
      if (p.golden) {
        ctx.fillStyle = '#FFFBE0';
        const ph = (now * 2 + p.id) % 1;
        star4(ctx, cx + Math.cos(p.id + now) * c * 0.4, (p.y + 0.3) * c - ph * c * 0.3, c * 0.1 * (1 - ph));
        if (age > 6 && Math.floor(now * 8) % 2 === 0) {
          ctx.globalAlpha = 0.5;
          ctx.drawImage(this.glowSprite('#FFE14D'), cx - c, (p.y + 0.5) * c - c, c * 2, c * 2);
          ctx.globalAlpha = 1;
        }
      } else if (age < 2.5 && age > 0.2) {
        this.wavyLines(ctx, cx, (p.y + 0.15) * c, now * 1.6 + p.id * 0.3, 'rgba(255,255,255,', 0.8, c);
      } else if (age > 12) {
        this.wavyLines(ctx, cx, (p.y + 0.1) * c, now * 0.7 + p.id * 0.37, 'rgba(120,150,40,', 0.5, c);
      }
    }
  }

  wavyLines(ctx, cx, cy, phase, rgba, maxA, c) {
    ctx.lineWidth = Math.max(1, c * 0.07);
    ctx.lineCap = 'round';
    for (let k = 0; k < 2; k++) {
      const ph = (phase + k * 0.5) % 1;
      const a = Math.sin(ph * Math.PI) * maxA;
      const x = cx + (k ? 0.18 : -0.18) * c;
      const y = cy - ph * c * 0.5;
      ctx.strokeStyle = `${rgba}${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(x, y + c * 0.12);
      ctx.bezierCurveTo(x + c * 0.1, y + c * 0.06, x - c * 0.1, y - c * 0.04, x, y - c * 0.12);
      ctx.stroke();
    }
  }

  drawItems(ctx, g, now) {
    const c = this.cell;
    for (const it of g.items) {
      const def = ITEM_DEFS[it.type];
      const age = g.time - it.born;
      const cx = (it.x + 0.5) * c;
      const cy = (it.y + 0.5) * c + Math.sin(now * 4 + it.id) * c * 0.05;
      const sc = age < 0.3 ? Math.max(0.01, easeOutBack(age / 0.3)) : 1;
      let alpha = 1;
      if (it.life && it.life - age < 2.5) alpha = Math.floor(now * 8) % 2 ? 0.35 : 1;
      if (def.glow) {
        const gs = c * 1.7 * (1 + 0.08 * Math.sin(now * 5 + it.id));
        ctx.globalAlpha = 0.75 * alpha;
        ctx.drawImage(this.glowSprite(def.glow), cx - gs / 2, cy - gs / 2, gs, gs);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = 'rgba(80,120,40,.18)';
        ctx.beginPath();
        ctx.ellipse(cx, (it.y + 0.88) * c, c * 0.3, c * 0.09, 0, 0, TAU);
        ctx.fill();
      }
      this.drawEmoji(ctx, it.emoji, cx, cy, c * 0.82 * sc, alpha);
      if (it.type === 'gbanana' || it.type === 'coin') {
        ctx.fillStyle = '#fff';
        const ph = (now * 1.5 + it.id * 0.3) % 1;
        star4(ctx, cx + c * 0.32, cy - c * 0.3, c * 0.12 * Math.sin(ph * Math.PI));
      }
    }
  }

  // ---- ライバル ----
  drawRival(ctx, g, now) {
    const r = g.rival;
    if (!r) return;
    const c = this.cell;
    if (r.state === 'warn') {
      const e = r.entry;
      const cx = (e.x + 0.5) * c;
      const cy = (e.y + 0.5) * c;
      const blink = Math.floor(now * 7) % 2 === 0;
      const gs = c * 2.2 * (1 + 0.15 * Math.sin(now * 12));
      ctx.globalAlpha = blink ? 0.9 : 0.5;
      ctx.drawImage(this.glowSprite('#FF3D6E'), cx - gs / 2, cy - gs / 2, gs, gs);
      ctx.globalAlpha = 1;
      this.drawEmoji(ctx, '😈', cx, cy, c * (blink ? 0.9 : 0.75));
      // 進んでくる方向の矢印
      const d = DIRV[e.dir];
      this.drawArrow(ctx, cx + d.x * c, cy + d.y * c, e.dir, `rgba(255,61,110,${blink ? 0.85 : 0.4})`);
      return;
    }
    if (r.state !== 'alive' || !r.body.length) return;
    const t = g.state === 'playing' ? r.progress() : 1;
    let alpha = 1;
    if (r.left < 3 && Math.floor(now * 8) % 2 === 0) alpha = 0.4;
    // 次に進むマスを矢印で予告（読めば避けられる・罠にはめられる）
    if (g.state === 'playing') {
      const cells = r.planCells();
      const pulse = 0.75 + 0.25 * Math.sin(now * 10);
      cells.forEach((p, i) => {
        const a = (i === 0 ? 0.8 : 0.4) * pulse;
        this.drawArrow(ctx, (p.x + 0.5) * c, (p.y + 0.5) * c, p.dir, `rgba(255,61,110,${a.toFixed(2)})`, i === 0 ? 1 : 0.8);
      });
    }
    this.drawSnake(ctx, g, t, now, RIVAL_SKIN, 0, r, { rival: true, alpha });
    if (r.poopNext && r.body.length > 1) {
      const tl = r.body[r.body.length - 1];
      const bob = Math.abs(Math.sin(now * 8)) * c * 0.15;
      this.drawEmoji(ctx, '💩', (tl.x + 0.5) * c, (tl.y - 0.15) * c - bob, c * 0.5, 0.85);
    }
  }

  drawArrow(ctx, x, y, dir, color, scale = 1) {
    const c = this.cell * scale;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(DIR_ANG[dir]);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(c * 0.3, 0);
    ctx.lineTo(-c * 0.18, -c * 0.26);
    ctx.lineTo(-c * 0.06, 0);
    ctx.lineTo(-c * 0.18, c * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ---- ヘビ ----
  snakeChain(sn, t, cols, rows) {
    const body = sn.body;
    const prev = sn.prevBody;
    const n = body.length;
    const norm = (d, size) => (d > 1 ? d - size : d < -1 ? d + size : d);
    const p0 = prev[0] || body[0];
    const hdx = norm(body[0].x - p0.x, cols);
    const hdy = norm(body[0].y - p0.y, rows);
    const chain = [{ x: body[0].x - hdx * (1 - t), y: body[0].y - hdy * (1 - t) }];
    const U = [{ x: body[0].x, y: body[0].y }];
    for (let i = 1; i < n; i++) {
      U.push({ x: U[i - 1].x + norm(body[i].x - body[i - 1].x, cols), y: U[i - 1].y + norm(body[i].y - body[i - 1].y, rows) });
      chain.push(U[i]);
    }
    const pt = prev[n - 1] || body[n - 1];
    const tdx = norm(body[n - 1].x - pt.x, cols);
    const tdy = norm(body[n - 1].y - pt.y, rows);
    chain.push({ x: U[n - 1].x - tdx * (1 - t), y: U[n - 1].y - tdy * (1 - t) });
    return chain;
  }

  // sn: 描くヘビ（プレイヤーなら g 自身、ライバルなら g.rival）
  drawSnake(ctx, g, t, now, skin, deadT = 0, sn = g, opts = {}) {
    if (!sn.body.length || !skin) return;
    const chain = this.snakeChain(sn, t, g.cols, g.rows);
    const offsets = [[0, 0]];
    if (g.mode.wrap) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const p of chain) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      }
      for (const ox of [-g.cols, 0, g.cols]) {
        for (const oy of [-g.rows, 0, g.rows]) {
          if (!ox && !oy) continue;
          if (maxX + ox < -1 || minX + ox > g.cols || maxY + oy < -1 || minY + oy > g.rows) continue;
          offsets.push([ox, oy]);
        }
      }
    }
    const dead = sn.state === 'dead';
    const blinkOut = dead && deadT < 0.9 && Math.floor(deadT * 10) % 2 === 0;
    ctx.save();
    let a = skin.alpha || 1;
    if (opts.alpha != null) a *= opts.alpha;
    if (blinkOut) a = 0.45;
    if (a !== 1) ctx.globalAlpha = a;
    for (const [ox, oy] of offsets) this.drawSnakeAt(ctx, sn, chain, ox, oy, now, skin, opts);
    ctx.restore();
  }

  drawSnakeAt(ctx, sn, chain, ox, oy, now, skin, opts = {}) {
    const c = this.cell;
    const lift = opts.lift || 0;
    const P = chain.map((p, i) => ({
      x: (p.x + ox + 0.5) * c,
      y: (p.y + oy + 0.5) * c - (lift ? lift * c * 0.6 * Math.max(0, 1 - i / 5) : 0),
    }));
    if (lift > 0) {
      // 空中にいる間の影
      const hx = (chain[0].x + ox + 0.5) * c;
      const hy = (chain[0].y + oy + 0.85) * c;
      ctx.fillStyle = `rgba(40,30,20,${0.18 + 0.1 * (1 - lift)})`;
      ctx.beginPath();
      ctx.ellipse(hx, hy, c * 0.42 * (1 - lift * 0.35), c * 0.14 * (1 - lift * 0.35), 0, 0, TAU);
      ctx.fill();
    }
    const star = sn.fx.star > 0;
    const colorAt = (i) => (star ? `hsl(${(((i * 30 - now * 400) % 360) + 360) % 360},90%,65%)` : skinColor(skin, i, now));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(P[0].x, P[0].y);
      for (let i = 1; i < P.length; i++) ctx.lineTo(P[i].x, P[i].y);
    };
    ctx.strokeStyle = skin.outline;
    ctx.lineWidth = c * 0.84;
    path();
    ctx.stroke();
    const bulgeIdx = [];
    for (const b of sn.bulges) {
      const i = sn.body.findIndex((q, k) => k > 0 && q.x === b.x && q.y === b.y);
      if (i > 0 && i < P.length) bulgeIdx.push(i);
    }
    ctx.fillStyle = skin.outline;
    for (const i of bulgeIdx) {
      ctx.beginPath();
      ctx.arc(P[i].x, P[i].y, c * 0.54, 0, TAU);
      ctx.fill();
    }
    ctx.lineWidth = c * 0.7;
    for (let i = P.length - 2; i >= 0; i--) {
      ctx.strokeStyle = colorAt(i);
      ctx.beginPath();
      ctx.moveTo(P[i + 1].x, P[i + 1].y);
      ctx.lineTo(P[i].x, P[i].y);
      ctx.stroke();
    }
    for (const i of bulgeIdx) {
      ctx.fillStyle = colorAt(i);
      ctx.beginPath();
      ctx.arc(P[i].x, P[i].y, c * 0.45, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = c * 0.2;
    path();
    ctx.stroke();
    // しっぽの先
    const tl = P[P.length - 1];
    ctx.fillStyle = skin.outline;
    ctx.beginPath();
    ctx.arc(tl.x, tl.y, c * 0.2, 0, TAU);
    ctx.fill();
    if (sn.fx.golden) {
      ctx.fillStyle = '#FFF4A0';
      const ph = (now * 3) % 1;
      star4(ctx, tl.x + Math.cos(now * 5) * c * 0.3, tl.y + Math.sin(now * 5) * c * 0.3, c * 0.18 * Math.sin(ph * Math.PI));
    }
    this.drawHead(ctx, sn, P[0].x, P[0].y, now, skin, colorAt(0), opts);
  }

  faceState(g, now, opts = {}) {
    if (opts.rival) return g.poopNext ? 'strain' : now % 2.7 < 0.12 ? 'blink' : 'angry';
    if (g.state === 'dead') return 'dead';
    if (opts.lift > 0.05) return 'happy';
    if (g.fx.shame > 0) return 'shame';
    if (g.holding) return 'panic';
    if (g.fx.relief > 0) return 'relief';
    if (g.fx.confuse > 0) return 'dizzy';
    if (g.fx.happy > 0) return 'happy';
    if (g.gauge >= 75) return 'strain';
    if (now % 3.2 < 0.13) return 'blink';
    return 'normal';
  }

  drawHead(ctx, g, x, y, now, skin, color, opts = {}) {
    const c = this.cell;
    const d = DIRV[g.dir];
    const face = this.faceState(g, now, opts);
    if (opts.rival) {
      // ツノ
      for (const s of [-1, 1]) {
        ctx.fillStyle = skin.outline;
        ctx.beginPath();
        ctx.moveTo(x + s * c * 0.16, y - c * 0.4);
        ctx.lineTo(x + s * c * 0.42, y - c * 0.82);
        ctx.lineTo(x + s * c * 0.44, y - c * 0.28);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FF4F7B';
        ctx.beginPath();
        ctx.moveTo(x + s * c * 0.21, y - c * 0.4);
        ctx.lineTo(x + s * c * 0.4, y - c * 0.72);
        ctx.lineTo(x + s * c * 0.4, y - c * 0.33);
        ctx.closePath();
        ctx.fill();
      }
    }
    // 舌
    if (face === 'normal' && now % 2.6 < 0.22) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(DIR_ANG[g.dir]);
      ctx.strokeStyle = '#FF4B6E';
      ctx.lineWidth = Math.max(1.5, c * 0.07);
      ctx.beginPath();
      ctx.moveTo(c * 0.35, 0);
      ctx.lineTo(c * 0.72, 0);
      ctx.lineTo(c * 0.86, -c * 0.1);
      ctx.moveTo(c * 0.72, 0);
      ctx.lineTo(c * 0.86, c * 0.1);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = skin.outline;
    ctx.beginPath();
    ctx.arc(x, y, c * 0.56, 0, TAU);
    ctx.fill();
    ctx.fillStyle = skin.rainbow || g.fx.star > 0 ? color : skin.head;
    ctx.beginPath();
    ctx.arc(x, y, c * 0.48, 0, TAU);
    ctx.fill();
    if (face === 'panic' || face === 'dead') {
      ctx.fillStyle = face === 'dead' ? 'rgba(120,120,140,.35)' : `rgba(90,140,255,${0.3 + 0.1 * Math.sin(now * 20)})`;
      ctx.beginPath();
      ctx.arc(x, y, c * 0.48, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath();
    ctx.ellipse(x - c * 0.16, y - c * 0.22, c * 0.14, c * 0.08, -0.5, 0, TAU);
    ctx.fill();

    const fx = x + d.x * c * 0.1;
    const fy = y + d.y * c * 0.1;
    const ex = c * 0.19;
    const eyY = fy - c * 0.06;
    const ink = '#2B1608';
    const lw = Math.max(1.2, c * 0.06);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // ほっぺ
    ctx.fillStyle = face === 'shame' ? 'rgba(255,70,90,.75)' : 'rgba(255,110,130,.45)';
    const chR = face === 'shame' ? c * 0.12 : c * 0.085;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(fx + s * c * 0.3, fy + c * 0.13, chR, chR * 0.65, 0, 0, TAU);
      ctx.fill();
    }
    const eyeWhite = (r) => {
      ctx.fillStyle = '#fff';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(fx + s * ex, eyY, r, 0, TAU);
        ctx.fill();
      }
    };
    const pupils = (r, ox, oy) => {
      ctx.fillStyle = ink;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(fx + s * ex + ox, eyY + oy, r, 0, TAU);
        ctx.fill();
      }
    };
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    switch (face) {
      case 'dead':
        for (const s of [-1, 1]) {
          const cx = fx + s * ex;
          const r = c * 0.09;
          ctx.beginPath();
          ctx.moveTo(cx - r, eyY - r);
          ctx.lineTo(cx + r, eyY + r);
          ctx.moveTo(cx + r, eyY - r);
          ctx.lineTo(cx - r, eyY + r);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.ellipse(fx, fy + c * 0.17, c * 0.07, c * 0.05, 0, 0, TAU);
        ctx.stroke();
        break;
      case 'happy':
      case 'relief':
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(fx + s * ex, eyY + c * 0.04, c * 0.09, Math.PI * 1.15, Math.PI * 1.85);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(fx, fy + c * 0.1, c * 0.09, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
        break;
      case 'strain':
        for (const s of [-1, 1]) {
          const cx = fx + s * ex;
          const r = c * 0.08;
          ctx.beginPath();
          ctx.moveTo(cx - s * r, eyY - r);
          ctx.lineTo(cx + s * r * 0.6, eyY);
          ctx.lineTo(cx - s * r, eyY + r);
          ctx.stroke();
        }
        this.wavyMouth(ctx, fx, fy + c * 0.17, c);
        break;
      case 'panic': {
        eyeWhite(c * 0.15);
        const j = Math.sin(now * 40) * c * 0.02;
        pupils(c * 0.045, j, 0);
        this.wavyMouth(ctx, fx, fy + c * 0.18, c);
        break;
      }
      case 'shame':
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(fx + s * ex, eyY - c * 0.02, c * 0.08, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
        }
        ctx.lineWidth = Math.max(1, c * 0.035);
        ctx.strokeStyle = 'rgba(200,30,60,.7)';
        for (const s of [-1, 1]) {
          for (let k = -1; k <= 1; k++) {
            const bx = fx + s * c * 0.3 + k * c * 0.06;
            ctx.beginPath();
            ctx.moveTo(bx + c * 0.03, fy + c * 0.08);
            ctx.lineTo(bx - c * 0.03, fy + c * 0.18);
            ctx.stroke();
          }
        }
        break;
      case 'dizzy':
        for (const s of [-1, 1]) {
          const cx = fx + s * ex;
          ctx.beginPath();
          for (let a = 0; a < TAU * 1.6; a += 0.3) {
            const r = (a / (TAU * 1.6)) * c * 0.11;
            const px = cx + Math.cos(a + now * 6 * s) * r;
            const py = eyY + Math.sin(a + now * 6 * s) * r;
            if (a === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
        break;
      case 'blink':
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(fx + s * ex - c * 0.08, eyY);
          ctx.lineTo(fx + s * ex + c * 0.08, eyY);
          ctx.stroke();
        }
        break;
      case 'angry':
        eyeWhite(c * 0.13);
        pupils(c * 0.07, d.x * c * 0.04, d.y * c * 0.04 + c * 0.02);
        ctx.lineWidth = Math.max(1.5, c * 0.075);
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(fx + s * (ex + c * 0.13), eyY - c * 0.19);
          ctx.lineTo(fx + s * (ex - c * 0.1), eyY - c * 0.08);
          ctx.stroke();
        }
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(fx - c * 0.13, fy + c * 0.16);
        ctx.quadraticCurveTo(fx, fy + c * 0.24, fx + c * 0.13, fy + c * 0.13);
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.moveTo(fx + c * 0.04, fy + c * 0.19);
        ctx.lineTo(fx + c * 0.09, fy + c * 0.18);
        ctx.lineTo(fx + c * 0.07, fy + c * 0.26);
        ctx.closePath();
        ctx.fill();
        break;
      default:
        eyeWhite(c * 0.14);
        pupils(c * 0.078, d.x * c * 0.04, d.y * c * 0.04);
        ctx.fillStyle = '#fff';
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(fx + s * ex + d.x * c * 0.04 - c * 0.025, eyY + d.y * c * 0.04 - c * 0.03, c * 0.028, 0, TAU);
          ctx.fill();
        }
        break;
    }
    // 汗
    if (face === 'panic' || face === 'strain') {
      const ph = (now * (face === 'panic' ? 2.5 : 1.2)) % 1;
      ctx.globalAlpha = 1 - ph;
      ctx.fillStyle = '#7FD3FF';
      const sx = x + c * 0.42;
      const sy = y - c * 0.38 + ph * c * 0.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy - c * 0.14);
      ctx.quadraticCurveTo(sx + c * 0.1, sy, sx, sy + c * 0.04);
      ctx.quadraticCurveTo(sx - c * 0.1, sy, sx, sy - c * 0.14);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (face === 'dizzy') {
      ctx.fillStyle = '#FFE14D';
      for (let k = 0; k < 3; k++) {
        const a = now * 4 + (k * TAU) / 3;
        star4(ctx, x + Math.cos(a) * c * 0.45, y - c * 0.55 + Math.sin(a) * c * 0.15, c * 0.12);
      }
    }
    // きせかえ
    if (opts.hat && opts.hat.emoji) {
      if (opts.hat.eyes) this.drawEmoji(ctx, opts.hat.emoji, fx, eyY + c * 0.02, c * 0.6);
      else this.drawEmoji(ctx, opts.hat.emoji, x + c * 0.04, y - c * 0.56, c * 0.62);
    }
    if (g.fx.star > 0 && Math.random() < 0.35) {
      this.burst(x / c, y / c, { n: 1, colors: ['#FFF59D', '#FFFFFF', '#FFD1F0'], speed: 1.5, life: 0.5, size: 0.12, gravity: 0, type: 'star' });
    }
    if (g.fx.spicy > 0 && g.state === 'playing' && Math.random() < 0.4) {
      this.burst((x + d.x * c * 0.5) / c, (y + d.y * c * 0.5) / c, {
        n: 1, colors: ['#FF5A1F', '#FFB020', '#FF2D2D'], speed: 2.2, life: 0.35, size: 0.12, gravity: -2,
        angle: Math.atan2(d.y, d.x), spread: 0.9,
      });
    }
  }

  wavyMouth(ctx, x, y, c) {
    ctx.beginPath();
    const w = c * 0.14;
    ctx.moveTo(x - w, y);
    ctx.quadraticCurveTo(x - w / 2, y - c * 0.05, x, y);
    ctx.quadraticCurveTo(x + w / 2, y + c * 0.05, x + w, y);
    ctx.stroke();
  }

  drawFlies(ctx, g, now) {
    const c = this.cell;
    for (const f of g.flies) {
      const k = clamp((g.time - f.moveStart) / 0.25, 0, 1);
      const x = f.px + (f.x - f.px) * k;
      const y = f.py + (f.y - f.py) * k;
      const jx = Math.sin(now * 23 + f.id) * c * 0.06;
      const jy = Math.cos(now * 19 + f.id * 2) * c * 0.06;
      this.drawEmoji(ctx, '🪰', (x + 0.5) * c + jx, (y + 0.4) * c + jy, c * 0.55);
    }
  }

  drawBeetle(ctx, g) {
    const b = g.beetle;
    if (!b) return;
    const c = this.cell;
    const k = clamp((g.time - b.moveStart) / 0.3, 0, 1);
    const x = (b.px + (b.x - b.px) * k + 0.5) * c;
    const y = (b.py + (b.y - b.py) * k + 0.5) * c;
    if (b.carried > 0) {
      const r = c * (0.18 + b.carried * 0.07);
      const bx = x + b.face * c * 0.42;
      const by = y + c * 0.12;
      ctx.fillStyle = '#5A3516';
      ctx.beginPath();
      ctx.arc(bx, by, r + c * 0.04, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#8B5A2B';
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,220,170,.5)';
      ctx.beginPath();
      ctx.arc(bx - r * 0.3, by - r * 0.35, r * 0.3, 0, TAU);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(x, y);
    if (b.face < 0) ctx.scale(-1, 1);
    this.drawEmoji(ctx, '🪲', 0, 0, c * 0.8);
    ctx.restore();
  }

  drawRain(ctx, g, now) {
    const W = this.W;
    const H = this.H;
    const a = Math.min(1, g.rain, 4 - g.rain + 0.3);
    ctx.fillStyle = `rgba(80,130,200,${0.15 * a})`;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = `rgba(200,230,255,${0.7 * a})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 70; i++) {
      const x = ((i * 97.3 + now * 60) % (W + 40)) - 20;
      const y = ((i * 53.7 + now * 700) % (H + 40)) - 20;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4, y + 14);
    }
    ctx.stroke();
  }

  drawParticles(ctx) {
    const c = this.cell;
    for (const p of this.particles) {
      const a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = a;
      const x = p.x * c;
      const y = p.y * c;
      const r = Math.max(0.5, p.size * c);
      if (p.type === 'emoji') {
        this.drawEmoji(ctx, p.emoji, x, y, r * 2, a);
      } else if (p.type === 'star') {
        ctx.fillStyle = p.color;
        star4(ctx, x, y, r * 1.4);
      } else if (p.type === 'cloud') {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = a * 0.6;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawFloaters(ctx) {
    const c = this.cell;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const f of this.floaters) {
      const k = 1 - f.life / f.max;
      const pop = k < 0.15 ? 0.6 + (k / 0.15) * 0.5 : k < 0.25 ? 1.1 - ((k - 0.15) / 0.1) * 0.1 : 1;
      const size = Math.max(9, f.size * c * pop);
      ctx.globalAlpha = clamp(f.life / (f.max * 0.35), 0, 1);
      ctx.font = `900 ${size}px ${FONT}`;
      const x = clamp(f.x * c, size * f.text.length * 0.3, this.W - size * f.text.length * 0.3);
      const y = clamp(f.y * c, size * 0.6, this.H - size * 0.6);
      ctx.lineWidth = size * 0.28;
      ctx.strokeStyle = f.stroke;
      ctx.strokeText(f.text, x, y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, x, y);
    }
    ctx.globalAlpha = 1;
  }
}
