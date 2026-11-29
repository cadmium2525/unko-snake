// ゲームの中身（描画や音とは独立したロジック）
import { COLS, POOP_MIN, MIN_LEN, MODES, POOP_TIERS, tierFor, ITEM_DEFS } from './data.js';
import { makeRng } from './rng.js';

export const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
export const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
const DIRV = Object.values(DIRS);

let uid = 1;

function weighted(table, rng) {
  const list = table.filter(([, w]) => w > 0);
  const total = list.reduce((a, [, w]) => a + w, 0);
  if (total <= 0) return null;
  let r = rng() * total;
  for (const [k, w] of list) {
    r -= w;
    if (r < 0) return k;
  }
  return list[list.length - 1][0];
}

const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export class Game {
  constructor(opts = {}) {
    const { mode = 'normal', rows = 21, seed = (Math.random() * 2 ** 31) | 0, onEvent = null, demo = false } = opts;
    this.modeId = mode;
    this.mode = MODES[mode];
    this.cols = COLS;
    this.rows = rows;
    this.seed = seed;
    this.rng = makeRng(seed);
    this.emit = onEvent || (() => {});
    this.demo = demo;
    this.beforeStep = null;
    this.init();
  }

  idx(x, y) {
    return y * this.cols + x;
  }

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.cols && y < this.rows;
  }

  // 隣のマス（壁すりぬけモードなら反対側へ）
  neighbor(x, y, d) {
    let nx = x + d.x;
    let ny = y + d.y;
    if (this.inBounds(nx, ny)) return { x: nx, y: ny };
    if (!this.mode.wrap) return null;
    nx = (nx + this.cols) % this.cols;
    ny = (ny + this.rows) % this.rows;
    return { x: nx, y: ny };
  }

  init() {
    const cx = Math.floor(this.cols / 2);
    const cy = this.rows - 7;
    this.body = [];
    for (let i = 0; i < 4; i++) this.body.push({ x: cx, y: cy + i });
    this.prevBody = this.body.map((p) => ({ ...p }));
    this.dir = 'up';
    this.queue = [];
    this.grow = 0;
    this.pendingDrops = 0;
    this.dropMeta = null;
    this.poops = [];
    this.poopMap = new Map();
    this.items = [];
    this.rocks = new Map();
    this.flies = [];
    this.toilet = null;
    this.beetle = null;
    this.rain = 0;
    this.bulges = [];
    this.gauge = 0;
    this.holding = false;
    this.holdT = 0;
    this.score = 0;
    this.level = 1;
    this.levelFoods = 0;
    this.combo = 0;
    this.comboT = 0;
    this.fx = { star: 0, spicy: 0, confuse: 0, golden: false, relief: 0, shame: 0, happy: 0 };
    this.time = 0;
    this.tickAcc = 0;
    this.ticks = 0;
    this.state = 'ready';
    this.deathCause = null;
    this.deathAt = null;
    this.timers = { special: 7, toilet: 15, event: 38 };
    this.stats = {
      foods: 0, poops: 0, toilets: 0, forced: 0, nearMiss: 0, flies: 0, maxLen: this.body.length,
      maxCombo: 0, golden: 0, coins: 0, crashed: 0, maxHoldPoop: 0, mushrooms: 0,
    };
    if (this.mode.daily) this.setupDaily();
    this.spawnFood();
    // 開始前から見えるように出現アニメは済ませておく
    for (const it of this.items) it.born = -1;
  }

  setupDaily() {
    const cx = Math.floor(this.cols / 2);
    const avoid = (x, y) => (Math.abs(x - cx) <= 2 && y >= this.rows - 12) || x === 0 || y === 0 || x === this.cols - 1 || y === this.rows - 1;
    for (let i = 0; i < 9; i++) {
      const c = this.freeCell(avoid, false);
      if (c) this.rocks.set(this.idx(c.x, c.y), c);
    }
    for (let i = 0; i < 3; i++) {
      const c = this.freeCell(avoid, true);
      if (c) this.addPoop(c.x, c.y, { size: 0.9, old: true });
    }
  }

  // ---- 速度 ----
  interval() {
    let iv = this.mode.baseInterval - (this.level - 1) * this.mode.levelStep;
    iv = Math.max(this.mode.minInterval, iv);
    if (this.holding) iv *= 0.85;
    return iv;
  }

  progress() {
    return Math.min(1, this.tickAcc / this.interval());
  }

  // ---- 入力 ----
  turn(d) {
    if (this.state === 'dead') return;
    if (this.fx.confuse > 0) d = OPP[d];
    const last = this.queue.length ? this.queue[this.queue.length - 1] : this.dir;
    if (d === last || d === OPP[last]) return;
    if (this.queue.length < 2) this.queue.push(d);
  }

  // ---- 空きマス探し ----
  reachableMask() {
    const mask = new Uint8Array(this.cols * this.rows);
    const h = this.body[0];
    const stack = [this.idx(h.x, h.y)];
    mask[stack[0]] = 1;
    while (stack.length) {
      const k = stack.pop();
      const x = k % this.cols;
      const y = (k / this.cols) | 0;
      for (const d of DIRV) {
        const n = this.neighbor(x, y, d);
        if (!n) continue;
        const nk = this.idx(n.x, n.y);
        if (mask[nk] || this.poopMap.has(nk) || this.rocks.has(nk)) continue;
        mask[nk] = 1;
        stack.push(nk);
      }
    }
    return mask;
  }

  freeCell(avoidFn = null, reachableOnly = true) {
    const occ = new Set();
    for (const b of this.body) occ.add(this.idx(b.x, b.y));
    for (const k of this.poopMap.keys()) occ.add(k);
    for (const k of this.rocks.keys()) occ.add(k);
    for (const it of this.items) occ.add(this.idx(it.x, it.y));
    if (this.toilet) occ.add(this.idx(this.toilet.x, this.toilet.y));
    // 頭の目の前には出さない（理不尽防止）
    const h = this.body[0];
    const d = DIRS[this.dir];
    let p = h;
    for (let i = 0; i < 3; i++) {
      p = this.neighbor(p.x, p.y, d);
      if (!p) break;
      occ.add(this.idx(p.x, p.y));
    }
    const mask = reachableOnly ? this.reachableMask() : null;
    const cells = [];
    const fallback = [];
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const k = this.idx(x, y);
        if (occ.has(k)) continue;
        if (avoidFn && avoidFn(x, y)) continue;
        fallback.push({ x, y });
        if (!mask || mask[k]) cells.push({ x, y });
      }
    }
    const list = cells.length ? cells : fallback;
    if (!list.length) return null;
    return list[this.rng.int(list.length)];
  }

  // ---- 出現 ----
  spawnFood() {
    const c = this.freeCell();
    if (!c) return null;
    const it = { id: uid++, type: 'food', x: c.x, y: c.y, emoji: this.rng.pick(ITEM_DEFS.food.emoji), born: this.time, life: 0 };
    this.items.push(it);
    return it;
  }

  spawnItem(type) {
    const c = this.freeCell();
    if (!c) return null;
    const def = ITEM_DEFS[type];
    const it = { id: uid++, type, x: c.x, y: c.y, emoji: def.emoji, born: this.time, life: def.life || 0 };
    this.items.push(it);
    this.emit('spawn', it);
    return it;
  }

  spawnSpecial() {
    const L = this.level;
    const np = this.poops.length;
    const type = weighted([
      ['curry', 20],
      ['spicy', L >= 2 ? 11 : 0],
      ['pill', this.gauge >= 40 ? 14 : 4],
      ['star', L >= 2 ? (np >= 6 ? 10 : 5) : 0],
      ['paper', np >= 3 ? 16 : 0],
      ['mushroom', L >= 3 ? 9 : 0],
      ['gbanana', L >= 2 && !this.fx.golden ? 6 : 0],
    ], this.rng);
    if (type) this.spawnItem(type);
  }

  spawnToilet() {
    const h = this.body[0];
    const c = this.freeCell((x, y) => manhattan({ x, y }, h) < 4);
    if (!c) return;
    this.toilet = { x: c.x, y: c.y, born: this.time, life: 13 };
    this.emit('toiletSpawn', this.toilet);
  }

  spawnBeetle() {
    const side = this.rng.int(4);
    let x;
    let y;
    if (side === 0) { x = -1; y = this.rng.int(this.rows); }
    else if (side === 1) { x = this.cols; y = this.rng.int(this.rows); }
    else if (side === 2) { x = this.rng.int(this.cols); y = -1; }
    else { x = this.rng.int(this.cols); y = this.rows; }
    this.beetle = { x, y, px: x, py: y, moveT: 0.4, moveStart: this.time, carried: 0, state: 'seek', face: 1 };
  }

  triggerEvent() {
    const np = this.poops.length;
    const ev = weighted([
      ['rain', np >= 6 ? 10 : 0],
      ['beetle', np >= 3 && !this.beetle ? 11 : 0],
      ['lunch', 8],
    ], this.rng);
    if (ev === 'rain') {
      this.rain = 4;
    } else if (ev === 'beetle') {
      this.spawnBeetle();
    } else if (ev === 'lunch') {
      for (let i = 0; i < 5; i++) this.spawnFood();
    }
    if (ev) this.emit('event', { type: ev });
  }

  // ---- うんこ ----
  addPoop(x, y, meta = {}) {
    const k = this.idx(x, y);
    if (this.poopMap.has(k) || this.rocks.has(k)) return null;
    if (this.toilet && this.toilet.x === x && this.toilet.y === y) return null;
    let buriedFood = false;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.x === x && it.y === y) {
        if (it.type === 'food') buriedFood = true;
        this.items.splice(i, 1);
      }
    }
    const p = {
      id: uid++, x, y,
      born: meta.old ? this.time - 30 : this.time,
      size: meta.size || 0.9,
      golden: !!meta.golden,
      forced: !!meta.forced,
      flip: Math.random() < 0.5,
      hasFly: false,
    };
    this.poops.push(p);
    this.poopMap.set(k, p);
    if (buriedFood && !this.items.some((i) => i.type === 'food')) this.spawnFood();
    return p;
  }

  removePoop(p) {
    this.poopMap.delete(this.idx(p.x, p.y));
    const i = this.poops.indexOf(p);
    if (i >= 0) this.poops.splice(i, 1);
    for (const f of this.flies) if (f.home === p) f.home = null;
  }

  canPoop() {
    return this.state === 'playing' && this.gauge >= POOP_MIN;
  }

  doPoop(forced = false) {
    if (this.state !== 'playing') return false;
    if (!forced && this.gauge < POOP_MIN) {
      this.emit('poopFail', { x: this.body[0].x, y: this.body[0].y });
      return false;
    }
    const tier = forced ? POOP_TIERS[POOP_TIERS.length - 1] : tierFor(this.gauge);
    const golden = this.fx.golden;
    this.fx.golden = false;
    const holdT = this.holding ? this.holdT : 0;
    const tail = { ...this.body[this.body.length - 1] };
    const tiles = forced ? 4 : tier.tiles;
    const meta = { size: forced ? 1 : tier.size, golden, forced };
    const n = Math.min(tiles, Math.max(0, this.body.length - MIN_LEN));
    const placed = [];
    for (let i = 0; i < n; i++) {
      const t = this.body.pop();
      const p = this.addPoop(t.x, t.y, meta);
      if (p) placed.push(p);
    }
    this.pendingDrops += tiles - n;
    this.dropMeta = meta;
    if (forced) {
      // 飛び散る
      const around = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = tail.x + dx;
          const y = tail.y + dy;
          if (!this.inBounds(x, y)) continue;
          const k = this.idx(x, y);
          if (this.poopMap.has(k) || this.rocks.has(k)) continue;
          if (this.body.some((b) => manhattan(b, { x, y }) === 0)) continue;
          if (manhattan(this.body[0], { x, y }) <= 2) continue;
          around.push({ x, y });
        }
      }
      for (let i = 0; i < 2 && around.length; i++) {
        const c = around.splice(this.rng.int(around.length), 1)[0];
        const p = this.addPoop(c.x, c.y, { size: 0.7, forced: true });
        if (p) placed.push(p);
      }
    }
    this.gauge = 0;
    this.holding = false;
    this.holdT = 0;
    let pts = 0;
    if (forced) {
      this.stats.forced++;
      this.combo = 0;
      this.comboT = 0;
      this.fx.shame = 3;
      this.fx.relief = 0;
    } else {
      pts = this.addScore(tier.pts + Math.floor(holdT * 40) + (golden ? 200 : 0), tail.x, tail.y);
      if (holdT > this.stats.maxHoldPoop) this.stats.maxHoldPoop = holdT;
      this.fx.relief = 1.4;
    }
    if (golden) this.stats.golden++;
    this.stats.poops++;
    this.emit('poop', { tier, forced, golden, x: tail.x, y: tail.y, holdT, pts, placed });
    return true;
  }

  useToilet() {
    const t = this.toilet;
    if (this.gauge < POOP_MIN) {
      this.emit('toiletEarly', t);
      return;
    }
    const tier = tierFor(this.gauge);
    const holdT = this.holding ? this.holdT : 0;
    const shrink = Math.min(tier.tiles + 1, Math.max(0, this.body.length - MIN_LEN));
    this.body.length -= shrink;
    const golden = this.fx.golden;
    this.fx.golden = false;
    this.gauge = 0;
    this.holding = false;
    this.holdT = 0;
    this.stats.toilets++;
    if (holdT > this.stats.maxHoldPoop) this.stats.maxHoldPoop = holdT;
    const pts = this.addScore((tier.pts + Math.floor(holdT * 40)) * 3 + 50 + (golden ? 300 : 0), t.x, t.y, 'トイレ×3!');
    this.fx.relief = 1.6;
    this.toilet = null;
    this.timers.toilet = this.rng.range(16, 26);
    this.emit('toilet', { x: t.x, y: t.y, tier, pts, golden });
  }

  cleanNearest(n) {
    const h = this.body[0];
    const list = [...this.poops].sort((a, b) => manhattan(a, h) - manhattan(b, h)).slice(0, n);
    for (const p of list) {
      this.removePoop(p);
      this.emit('clean', p);
    }
  }

  washPoops() {
    const list = this.poops.filter((p) => !p.golden);
    for (let i = list.length - 1; i > 0; i--) {
      const j = this.rng.int(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    const n = Math.ceil(list.length * 0.4);
    for (let i = 0; i < n; i++) {
      this.removePoop(list[i]);
      this.emit('wash', list[i]);
    }
    this.emit('rainEnd', { n });
  }

  // ---- 得点・ゲージ ----
  addScore(pts, x, y, label) {
    const v = Math.round(pts * (this.fx.spicy > 0 ? 2 : 1));
    this.score += v;
    this.emit('score', { pts: v, x, y, label });
    return v;
  }

  addGauge(v) {
    const before = this.gauge;
    this.gauge = Math.min(100, this.gauge + v * this.mode.gaugeMul);
    if (before < POOP_MIN && this.gauge >= POOP_MIN) this.emit('canPoop');
    for (const th of [50, 75]) if (before < th && this.gauge >= th) this.emit('growl', { level: th });
  }

  feed(pts, x, y) {
    this.combo = this.comboT > 0 ? this.combo + 1 : 1;
    this.comboT = 3.2;
    if (this.combo > this.stats.maxCombo) this.stats.maxCombo = this.combo;
    const mul = 1 + Math.min(this.combo - 1, 6) * 0.5;
    this.addScore(pts * mul, x, y);
    if (this.combo >= 2) this.emit('combo', { n: this.combo, x, y });
    this.stats.foods++;
    this.levelFoods++;
    if (this.levelFoods >= 6) {
      this.levelFoods = 0;
      this.level++;
      this.emit('levelup', { level: this.level });
    }
    this.bulges.push({ x, y });
    this.fx.happy = 0.35;
  }

  applyItem(it) {
    const { x, y } = it;
    switch (it.type) {
      case 'food':
        this.grow += 1;
        this.addGauge(12);
        this.feed(10, x, y);
        break;
      case 'curry':
        this.grow += 2;
        this.addGauge(28);
        this.feed(30, x, y);
        if (this.rng() < 0.5) this.emit('fart', this.body[this.body.length - 1]);
        break;
      case 'spicy':
        this.addGauge(40);
        this.fx.spicy = 8;
        this.feed(20, x, y);
        if (this.rng() < 0.5) this.emit('fart', this.body[this.body.length - 1]);
        break;
      case 'pill':
        this.gauge = Math.max(0, this.gauge - 50);
        this.holding = false;
        this.holdT = 0;
        this.addScore(10, x, y, 'スーッ…');
        break;
      case 'star':
        this.fx.star = 7;
        this.addScore(30, x, y, 'むてき!');
        break;
      case 'paper':
        this.cleanNearest(4);
        this.addScore(20, x, y, 'おそうじ!');
        break;
      case 'mushroom':
        this.fx.confuse = 6;
        this.queue = [];
        this.stats.mushrooms++;
        this.feed(50, x, y);
        break;
      case 'gbanana':
        this.grow += 1;
        this.addGauge(15);
        this.fx.golden = true;
        this.feed(50, x, y);
        break;
      case 'coin':
        this.stats.coins++;
        this.addScore(300, x, y, 'コイン!');
        break;
      default:
        break;
    }
    this.emit('item', it);
  }

  eatFly(i) {
    const f = this.flies.splice(i, 1)[0];
    this.stats.flies++;
    this.addGauge(4);
    this.addScore(20, f.x, f.y, 'パクッ');
    this.emit('eatFly', f);
  }

  collect(x, y) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.x === x && it.y === y) {
        this.items.splice(i, 1);
        this.applyItem(it);
      }
    }
    for (let i = this.flies.length - 1; i >= 0; i--) {
      const f = this.flies[i];
      if (f.x === x && f.y === y) this.eatFly(i);
    }
    if (this.toilet && this.toilet.x === x && this.toilet.y === y) this.useToilet();
  }

  checkNearMiss(x, y) {
    let c = 0;
    for (const d of DIRV) {
      const n = this.neighbor(x, y, d);
      if (n && this.poopMap.has(this.idx(n.x, n.y))) c++;
    }
    if (c > 0) {
      this.stats.nearMiss++;
      this.score += 2 * c * (this.fx.spicy > 0 ? 2 : 1);
      this.emit('nearMiss', { x, y, c });
    }
  }

  die(cause, x, y) {
    this.state = 'dead';
    this.deathCause = cause;
    this.deathAt = { x, y };
    this.prevBody = this.body.map((b) => ({ ...b }));
    this.tickAcc = 0;
    this.emit('die', { cause, x, y });
  }

  // ---- 1マス進む ----
  step() {
    if (this.beforeStep) this.beforeStep(this);
    if (this.queue.length) this.dir = this.queue.shift();
    const d = DIRS[this.dir];
    const h = this.body[0];
    const n = this.neighbor(h.x, h.y, d);
    if (!n) return this.die('wall', h.x + d.x, h.y + d.y);
    const { x: nx, y: ny } = n;
    const k = this.idx(nx, ny);
    const star = this.fx.star > 0;
    const p = this.poopMap.get(k);
    if (p) {
      if (!star) return this.die('poop', nx, ny);
      this.removePoop(p);
      this.stats.crashed++;
      this.addScore(50, nx, ny, 'クラッシュ!');
      this.emit('crash', { x: nx, y: ny, golden: p.golden });
    }
    if (this.rocks.has(k)) {
      if (!star) return this.die('rock', nx, ny);
      this.rocks.delete(k);
      this.addScore(80, nx, ny, 'ゴツン!');
      this.emit('crash', { x: nx, y: ny, rock: true });
    }
    if (!star) {
      const len = this.grow > 0 ? this.body.length : this.body.length - 1;
      for (let i = 0; i < len; i++) {
        const b = this.body[i];
        if (b.x === nx && b.y === ny) return this.die('self', nx, ny);
      }
    }

    this.prevBody = this.body.map((b) => ({ x: b.x, y: b.y }));
    this.body.unshift({ x: nx, y: ny });
    if (this.grow > 0) {
      this.grow--;
    } else {
      const t = this.body.pop();
      if (this.pendingDrops > 0 && !(t.x === nx && t.y === ny)) {
        this.pendingDrops--;
        this.addPoop(t.x, t.y, this.dropMeta || {});
      }
    }
    this.ticks++;
    if (this.bulges.length) {
      this.bulges = this.bulges.filter((bg) => this.body.some((b, i) => i > 0 && b.x === bg.x && b.y === bg.y));
    }
    this.collect(nx, ny);
    if (this.state !== 'playing') return undefined;
    this.checkNearMiss(nx, ny);
    if (this.body.length > this.stats.maxLen) this.stats.maxLen = this.body.length;
    return undefined;
  }

  updateFlies(dt) {
    if (this.flies.length < 5) {
      for (const p of this.poops) {
        if (!p.hasFly && !p.golden && this.time - p.born > 10 && this.rng() < dt * 0.12) {
          p.hasFly = true;
          this.flies.push({ id: uid++, x: p.x, y: p.y, px: p.x, py: p.y, home: p, moveT: 0.3, moveStart: this.time });
          this.emit('flySpawn', p);
          break;
        }
      }
    }
    const h = this.body[0];
    for (let i = this.flies.length - 1; i >= 0; i--) {
      const f = this.flies[i];
      f.moveT -= dt;
      if (f.moveT > 0) continue;
      f.moveT = 0.5 + this.rng() * 0.45;
      if (!f.home) {
        this.flies.splice(i, 1);
        this.emit('flyAway', f);
        continue;
      }
      const opts = [];
      for (const d of DIRV) {
        const nx = f.x + d.x;
        const ny = f.y + d.y;
        if (!this.inBounds(nx, ny)) continue;
        if (Math.abs(nx - f.home.x) + Math.abs(ny - f.home.y) > 2) continue;
        const k = this.idx(nx, ny);
        if (this.poopMap.has(k) || this.rocks.has(k)) continue;
        opts.push({ x: nx, y: ny });
      }
      if (opts.length) {
        const o = this.rng.pick(opts);
        f.px = f.x;
        f.py = f.y;
        f.x = o.x;
        f.y = o.y;
        f.moveStart = this.time;
      }
      if (f.x === h.x && f.y === h.y) this.eatFly(i);
    }
  }

  updateBeetle(dt) {
    const b = this.beetle;
    if (!b) return;
    b.moveT -= dt;
    if (b.moveT > 0) return;
    b.moveT = 0.3;
    let target = null;
    if (b.state === 'seek') {
      const list = this.poops.filter((p) => !p.golden);
      if (b.carried >= 3 || !list.length) {
        b.state = 'leave';
        this.emit('beetleLeave', b);
      } else {
        target = list.reduce((a, p) => (manhattan(p, b) < manhattan(a, b) ? p : a), list[0]);
      }
    }
    if (b.state === 'leave') {
      if (!this.inBounds(b.x, b.y)) {
        this.beetle = null;
        return;
      }
      const opts = [
        { x: -1, y: b.y, d: b.x + 1 },
        { x: this.cols, y: b.y, d: this.cols - b.x },
        { x: b.x, y: -1, d: b.y + 1 },
        { x: b.x, y: this.rows, d: this.rows - b.y },
      ];
      target = opts.reduce((a, o) => (o.d < a.d ? o : a), opts[0]);
    }
    if (!target) return;
    const dx = Math.sign(target.x - b.x);
    const dy = Math.sign(target.y - b.y);
    b.px = b.x;
    b.py = b.y;
    if (dx !== 0 && (Math.abs(target.x - b.x) >= Math.abs(target.y - b.y) || dy === 0)) b.x += dx;
    else b.y += dy;
    if (b.x !== b.px) b.face = b.x > b.px ? 1 : -1;
    b.moveStart = this.time;
    if (b.state === 'seek' && this.inBounds(b.x, b.y)) {
      const p = this.poopMap.get(this.idx(b.x, b.y));
      if (p && !p.golden) {
        this.removePoop(p);
        b.carried++;
        this.emit('beetleTake', p);
      }
    }
  }

  // ---- 毎フレーム ----
  update(dt) {
    if (this.state !== 'playing') return;
    this.time += dt;
    const fx = this.fx;
    for (const key of ['star', 'spicy', 'confuse', 'relief', 'shame', 'happy']) {
      if (fx[key] > 0) {
        fx[key] = Math.max(0, fx[key] - dt);
        if (fx[key] === 0 && (key === 'star' || key === 'spicy' || key === 'confuse')) this.emit('fxEnd', { key });
      }
    }
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }
    if (fx.spicy > 0 && this.gauge < 100) this.addGauge(dt * 3);
    if (this.gauge >= 100) {
      if (!this.holding) {
        this.holding = true;
        this.holdT = 0;
        this.emit('holdStart');
      }
      this.holdT += dt;
      if (this.holdT >= this.mode.holdTime) this.doPoop(true);
    }

    // 出現タイマー
    this.timers.special -= dt;
    if (this.timers.special <= 0) {
      this.timers.special = this.rng.range(6, 11) - Math.min(3, this.level * 0.3);
      const specials = this.items.filter((i) => ITEM_DEFS[i.type].special).length;
      if (specials < 2) this.spawnSpecial();
    }
    if (!this.toilet) {
      this.timers.toilet -= dt * (this.gauge >= 75 ? 2 : 1);
      if (this.timers.toilet <= 0) {
        this.timers.toilet = this.rng.range(16, 26);
        this.spawnToilet();
      }
    } else if (this.time - this.toilet.born > this.toilet.life) {
      this.emit('toiletGone', this.toilet);
      this.toilet = null;
    }
    if (this.level >= 2 || this.time > 45) {
      this.timers.event -= dt;
      if (this.timers.event <= 0) {
        this.timers.event = this.rng.range(38, 60);
        this.triggerEvent();
      }
    }

    // 寿命
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.life && this.time - it.born > it.life) {
        this.items.splice(i, 1);
        this.emit('expire', it);
      }
    }
    if (!this.items.some((i) => i.type === 'food')) this.spawnFood();

    // 金のうんこ → コイン
    for (const p of this.poops.slice()) {
      if (p.golden && this.time - p.born > 8) {
        this.removePoop(p);
        const def = ITEM_DEFS.coin;
        this.items.push({ id: uid++, type: 'coin', x: p.x, y: p.y, emoji: def.emoji, born: this.time, life: def.life });
        this.emit('coinify', p);
      }
    }

    this.updateFlies(dt);
    this.updateBeetle(dt);
    if (this.rain > 0) {
      this.rain -= dt;
      if (this.rain <= 0) {
        this.rain = 0;
        this.washPoops();
      }
    }

    this.tickAcc += dt * 1000;
    let iv = this.interval();
    while (this.tickAcc >= iv && this.state === 'playing') {
      this.tickAcc -= iv;
      this.step();
      iv = this.interval();
    }
  }
}
