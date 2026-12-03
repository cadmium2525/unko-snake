// デモプレイ用AIと、ライバルスネークが使う経路探索
import { DIRS, OPP } from './data.js';

const DIR_NAMES = Object.keys(DIRS);

export function floodSize(g, start, blocked, limit) {
  const seen = new Uint8Array(g.cols * g.rows);
  const s = g.idx(start.x, start.y);
  const stack = [s];
  seen[s] = 1;
  let count = 0;
  while (stack.length && count < limit) {
    const k = stack.pop();
    count++;
    const x = k % g.cols;
    const y = (k / g.cols) | 0;
    for (const dn of DIR_NAMES) {
      const n = g.neighbor(x, y, DIRS[dn]);
      if (!n) continue;
      const nk = g.idx(n.x, n.y);
      if (seen[nk] || blocked[nk]) continue;
      seen[nk] = 1;
      stack.push(nk);
    }
  }
  return count;
}

// 安全そうな方向の中から、一番近い目標へ向かう方向を選ぶ
// 戻り値: { best, candidates }（candidates は安全度つきの候補）
export function chooseDir(g, head, dir, blocked, targets, len, rng = Math.random) {
  const candidates = [];
  for (const dn of DIR_NAMES) {
    if (dn === OPP[dir]) continue;
    const n = g.neighbor(head.x, head.y, DIRS[dn]);
    if (!n) continue;
    const k = g.idx(n.x, n.y);
    if (blocked[k]) continue;
    candidates.push({ dn, n, k, space: floodSize(g, n, blocked, len * 2 + 10) });
  }
  if (!candidates.length) return { best: null, candidates };

  let best = null;
  const seen = new Uint8Array(g.cols * g.rows);
  const queue = [];
  for (const c of candidates) {
    if (c.space < len + 2) continue;
    seen[c.k] = 1;
    queue.push({ k: c.k, x: c.n.x, y: c.n.y, first: c.dn });
  }
  // 同じ距離の候補の順番をばらつかせる
  for (let i = queue.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  if (targets.size) {
    for (let qi = 0; qi < queue.length; qi++) {
      const q = queue[qi];
      if (targets.has(q.k)) {
        best = q.first;
        break;
      }
      for (const dn of DIR_NAMES) {
        const n = g.neighbor(q.x, q.y, DIRS[dn]);
        if (!n) continue;
        const nk = g.idx(n.x, n.y);
        if (seen[nk] || blocked[nk]) continue;
        seen[nk] = 1;
        queue.push({ k: nk, x: n.x, y: n.y, first: q.first });
      }
    }
  }
  if (!best) {
    const sorted = [...candidates].sort((a, b) => b.space - a.space);
    best = sorted[0].dn;
  }
  return { best, candidates };
}

function playerBlocked(g) {
  const m = new Uint8Array(g.cols * g.rows);
  for (const k of g.poopMap.keys()) m[k] = 1;
  for (const k of g.rocks.keys()) m[k] = 1;
  for (let i = 0; i < g.body.length - 1; i++) m[g.idx(g.body[i].x, g.body[i].y)] = 1;
  const r = g.rival;
  if (r && r.body.length) {
    for (const b of r.body) m[g.idx(b.x, b.y)] = 1;
    // ライバルの頭の前も避ける
    const n = g.neighbor(r.body[0].x, r.body[0].y, DIRS[r.nextDir || r.dir]);
    if (n) m[g.idx(n.x, n.y)] = 1;
  }
  return m;
}

export function aiThink(g) {
  const h = g.body[0];
  const blocked = playerBlocked(g);
  blocked[g.idx(h.x, h.y)] = 1;
  const targets = new Set();
  for (const it of g.items) if (it.type !== 'mushroom') targets.add(g.idx(it.x, it.y));
  if (g.toilet && g.gauge >= 40) targets.add(g.idx(g.toilet.x, g.toilet.y));
  const { best, candidates } = chooseDir(g, h, g.dir, blocked, targets, g.body.length);
  if (!best) {
    // 逃げ場なし：おならで飛びこえてみる
    if (g.farts > 0 && !g.air) g.fart();
    return;
  }
  const chosen = candidates.find((c) => c.dn === best);
  if (chosen && chosen.space < g.body.length + 2 && g.farts > 0 && !g.air) g.fart();
  g.queue = [best];

  if (g.gauge >= 55 && Math.random() < 0.2 && !(g.toilet && g.gauge < 100)) g.doPoop();
}
