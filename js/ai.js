// タイトル画面のデモプレイ用の簡単なAI
import { DIRS, OPP } from './game.js';

const DIR_NAMES = Object.keys(DIRS);

function blockedMask(g) {
  const m = new Uint8Array(g.cols * g.rows);
  for (const k of g.poopMap.keys()) m[k] = 1;
  for (const k of g.rocks.keys()) m[k] = 1;
  for (let i = 0; i < g.body.length - 1; i++) m[g.idx(g.body[i].x, g.body[i].y)] = 1;
  return m;
}

function floodSize(g, start, blocked, limit) {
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

export function aiThink(g) {
  const h = g.body[0];
  const blocked = blockedMask(g);
  blocked[g.idx(h.x, h.y)] = 1;
  const targets = new Set();
  for (const it of g.items) if (it.type !== 'mushroom') targets.add(g.idx(it.x, it.y));
  if (g.toilet && g.gauge >= 40) targets.add(g.idx(g.toilet.x, g.toilet.y));

  const candidates = [];
  for (const dn of DIR_NAMES) {
    if (dn === OPP[g.dir]) continue;
    const n = g.neighbor(h.x, h.y, DIRS[dn]);
    if (!n) continue;
    const k = g.idx(n.x, n.y);
    if (blocked[k]) continue;
    candidates.push({ dn, n, k, space: floodSize(g, n, blocked, g.body.length * 2 + 10) });
  }
  if (!candidates.length) return;

  // 幅優先探索で一番近いエサへ
  let best = null;
  const seen = new Uint8Array(g.cols * g.rows);
  const queue = [];
  for (const c of candidates) {
    if (c.space < g.body.length + 2) continue;
    seen[c.k] = 1;
    queue.push({ k: c.k, x: c.n.x, y: c.n.y, first: c.dn });
  }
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
  if (!best) {
    candidates.sort((a, b) => b.space - a.space);
    best = candidates[0].dn;
  }
  g.queue = [best];

  if (g.gauge >= 55 && Math.random() < 0.2 && !(g.toilet && g.gauge < 100)) g.doPoop();
}
