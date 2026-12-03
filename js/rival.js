// ライバルスネーク😈：エサを横取りして、うんこをまき散らすジャマ者
import { DIRS, OPP, ITEM_DEFS } from './data.js';
import { chooseDir } from './ai.js';

const DIR_NAMES = Object.keys(DIRS);
const WARN_TIME = 1.6;
const LIFE = 26;
const MAX_LEN = 11;
const PLAN = 2; // 何手先まで決めておくか（矢印で見える）
const EATS = new Set(['food', 'feast', 'curry', 'imo', 'spicy', 'gbanana']);

export class Rival {
  constructor(g, entry) {
    this.g = g;
    this.state = 'warn';
    this.t = 0;
    this.entry = entry; // { x, y, dir }
    this.body = [];
    this.prevBody = [];
    this.dir = entry.dir;
    this.plan = [entry.dir]; // これから進む予定の向き
    this.grow = 2;
    this.gauge = 20;
    this.poopNext = false;
    this.tickAcc = 0;
    this.fx = {};
    this.bulges = [];
    this.eaten = 0;
    this.poops = 0;
  }

  interval() {
    const m = this.g.mode;
    const base = Math.max(m.minInterval, m.baseInterval - (this.g.level - 1) * m.levelStep);
    return base * 1.2;
  }

  get nextDir() {
    return this.plan[0] || this.dir;
  }

  // 予定しているマス（描画とデモAI用）
  planCells() {
    const out = [];
    let c = this.body[0];
    if (!c) return out;
    for (const d of this.plan) {
      const n = this.g.neighbor(c.x, c.y, DIRS[d]);
      if (!n) break;
      out.push({ x: n.x, y: n.y, dir: d });
      c = n;
    }
    return out;
  }

  progress() {
    return Math.min(1, this.tickAcc / this.interval());
  }

  has(x, y) {
    return this.body.some((b) => b.x === x && b.y === y);
  }

  // ライバルにとっての障害物（steps 手先の自分を想定）
  blockedMask(steps = 0) {
    const g = this.g;
    const m = new Uint8Array(g.cols * g.rows);
    for (const k of g.poopMap.keys()) m[k] = 1;
    for (const k of g.rocks.keys()) m[k] = 1;
    // プレイヤーのしっぽ側2マスは「すぐどく」と思いこんでいる（ここにうんこを置くと撃破できる）
    for (let i = 0; i < g.body.length - 2; i++) m[g.idx(g.body[i].x, g.body[i].y)] = 1;
    // プレイヤーの頭のまわりと目の前には割りこまない（理不尽な正面衝突を防ぐ）
    const h = g.body[0];
    for (const dn of DIR_NAMES) {
      const n = g.neighbor(h.x, h.y, DIRS[dn]);
      if (n) m[g.idx(n.x, n.y)] = 1;
    }
    let c = h;
    for (let i = 0; i < 3; i++) {
      c = g.neighbor(c.x, c.y, DIRS[g.dir]);
      if (!c) break;
      m[g.idx(c.x, c.y)] = 1;
    }
    const free = Math.max(0, steps + 1 - this.grow);
    const n = Math.max(0, this.body.length - free);
    for (let i = 0; i < n; i++) m[g.idx(this.body[i].x, this.body[i].y)] = 1;
    if (g.toilet) m[g.idx(g.toilet.x, g.toilet.y)] = 1;
    return m;
  }

  // 予定が PLAN 手になるまで先の手を決める
  think() {
    const g = this.g;
    const targets = new Set();
    for (const it of g.items) if (EATS.has(it.type)) targets.add(g.idx(it.x, it.y));
    let guard = 0;
    while (this.plan.length < PLAN && guard++ < 4) {
      let vh = this.body[0];
      let vdir = this.dir;
      const path = [];
      let ok = true;
      for (const d of this.plan) {
        const n = g.neighbor(vh.x, vh.y, DIRS[d]);
        if (!n) {
          ok = false;
          break;
        }
        path.push(n);
        vh = n;
        vdir = d;
      }
      if (!ok) {
        this.plan = [];
        continue;
      }
      const blocked = this.blockedMask(path.length);
      blocked[g.idx(this.body[0].x, this.body[0].y)] = 1;
      for (const c of path) blocked[g.idx(c.x, c.y)] = 1;
      const { best, candidates } = chooseDir(g, vh, vdir, blocked, targets, this.body.length, g.rng);
      let d;
      if (!best) {
        // どこも行き止まり：とりあえず空いていそうな方へ
        const open = DIR_NAMES.filter((dn) => dn !== OPP[vdir] && g.neighbor(vh.x, vh.y, DIRS[dn]));
        d = open.length ? g.rng.pick(open) : vdir;
      } else {
        // ときどき気まぐれに曲がる
        const safe = candidates.filter((c) => c.space >= this.body.length + 2);
        d = safe.length > 1 && g.rng() < 0.1 ? g.rng.pick(safe).dn : best;
      }
      this.plan.push(d);
    }
  }

  // 自分のせいで進めないマスか（自滅はしないで考え直す）
  selfBlocked(n) {
    const g = this.g;
    const p = g.poopMap.get(g.idx(n.x, n.y));
    if (p && p.rival) return true;
    const len = this.grow > 0 ? this.body.length : this.body.length - 1;
    for (let i = 0; i < len; i++) if (this.body[i].x === n.x && this.body[i].y === n.y) return true;
    return false;
  }

  spawn() {
    const g = this.g;
    const e = this.entry;
    const k = g.idx(e.x, e.y);
    const blocked = g.poopMap.has(k) || g.rocks.has(k) || g.body.some((b) => b.x === e.x && b.y === e.y);
    if (blocked) return false;
    this.body = [{ x: e.x, y: e.y }];
    this.prevBody = [{ x: e.x, y: e.y }];
    this.state = 'alive';
    this.t = 0;
    this.born = g.time;
    this.think();
    g.emit('rivalSpawn', { x: e.x, y: e.y });
    return true;
  }

  // 1マス進む。死んだら原因を返す
  step() {
    const g = this.g;
    if (!this.plan.length) this.think();
    const h = this.body[0];
    let dir = this.plan.shift() || this.dir;
    let n = g.neighbor(h.x, h.y, DIRS[dir]);
    if (!n || this.selfBlocked(n)) {
      this.plan = [];
      this.think();
      dir = this.plan.shift() || dir;
      n = g.neighbor(h.x, h.y, DIRS[dir]);
    }
    this.dir = dir;
    if (!n) return { cause: 'wall', x: h.x + DIRS[this.dir].x, y: h.y + DIRS[this.dir].y };
    const k = g.idx(n.x, n.y);
    const p = g.poopMap.get(k);
    if (p) return { cause: p.rival ? 'rpoop' : 'poop', x: n.x, y: n.y };
    if (g.rocks.has(k)) return { cause: 'rock', x: n.x, y: n.y };
    if (g.body.some((b) => b.x === n.x && b.y === n.y)) return { cause: 'body', x: n.x, y: n.y };
    const len = this.grow > 0 ? this.body.length : this.body.length - 1;
    for (let i = 0; i < len; i++) if (this.body[i].x === n.x && this.body[i].y === n.y) return { cause: 'self', x: n.x, y: n.y };

    this.prevBody = this.body.map((b) => ({ x: b.x, y: b.y }));
    this.body.unshift({ x: n.x, y: n.y });
    if (this.grow > 0) {
      this.grow--;
    } else {
      const t = this.body.pop();
      if (this.poopNext && !(t.x === n.x && t.y === n.y)) {
        const pp = g.addPoop(t.x, t.y, { size: 0.85, rival: true });
        if (pp) {
          this.poopNext = false;
          this.poops++;
          g.emit('rivalPoop', { x: t.x, y: t.y });
        }
      }
    }
    // 食べる
    for (let i = g.items.length - 1; i >= 0; i--) {
      const it = g.items[i];
      if (it.x !== n.x || it.y !== n.y || !EATS.has(it.type)) continue;
      g.items.splice(i, 1);
      this.eaten++;
      if (this.body.length + this.grow < MAX_LEN) this.grow += 1;
      this.gauge += it.type === 'curry' || it.type === 'spicy' ? 60 : 30;
      g.emit('rivalEat', { x: n.x, y: n.y, item: it });
    }
    if (this.gauge >= 100 && this.body.length >= 3) {
      this.gauge = 0;
      this.poopNext = true;
    }
    return null;
  }

  update(dt) {
    const g = this.g;
    this.t += dt;
    if (this.state === 'warn') {
      if (this.t >= WARN_TIME && !this.spawn()) return 'cancel';
      return null;
    }
    if (this.state !== 'alive') return null;
    this.gauge += dt * 3;
    if (this.t >= LIFE) return 'leave';
    this.tickAcc += dt * 1000;
    let iv = this.interval();
    while (this.tickAcc >= iv) {
      this.tickAcc -= iv;
      const hit = this.step();
      if (hit) return { die: hit };
      this.think();
      iv = this.interval();
    }
    return null;
  }

  // 消えるまでの残り時間（表示用）
  get left() {
    return Math.max(0, LIFE - this.t);
  }
}

// 出現位置：プレイヤーから遠い、空いている外周マス
export function pickRivalEntry(g) {
  const h = g.body[0];
  const occ = (x, y) => {
    const k = g.idx(x, y);
    if (g.poopMap.has(k) || g.rocks.has(k)) return true;
    if (g.body.some((b) => b.x === x && b.y === y)) return true;
    if (g.items.some((it) => it.x === x && it.y === y && ITEM_DEFS[it.type])) return true;
    if (g.toilet && g.toilet.x === x && g.toilet.y === y) return true;
    return false;
  };
  const list = [];
  const push = (x, y, dir) => {
    if (occ(x, y)) return;
    const d = DIRS[dir];
    const a = { x: x + d.x, y: y + d.y };
    const b = { x: x + d.x * 2, y: y + d.y * 2 };
    if (!g.inBounds(b.x, b.y) || occ(a.x, a.y) || occ(b.x, b.y)) return;
    let dx = Math.abs(x - h.x);
    let dy = Math.abs(y - h.y);
    if (g.mode.wrap) {
      dx = Math.min(dx, g.cols - dx);
      dy = Math.min(dy, g.rows - dy);
    }
    const dist = dx + dy;
    if (dist < 8) return;
    list.push({ x, y, dir, dist });
  };
  for (let x = 1; x < g.cols - 1; x++) {
    push(x, 0, 'down');
    push(x, g.rows - 1, 'up');
  }
  for (let y = 1; y < g.rows - 1; y++) {
    push(0, y, 'right');
    push(g.cols - 1, y, 'left');
  }
  if (!list.length) return null;
  list.sort((a, b) => b.dist - a.dist);
  const top = list.slice(0, Math.max(4, Math.ceil(list.length / 3)));
  return g.rng.pick(top);
}
