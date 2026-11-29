// 端末内（localStorage）への保存

const KEY = 'unko-snake-v1';

const defaults = () => ({
  settings: { control: 'swipe', sound: true, bgm: true, vibe: true },
  best: { normal: 0, easy: 0, daily: {} },
  totals: { plays: 0, poops: 0, toilets: 0, forced: 0, golden: 0, coins: 0, flies: 0, foods: 0, mushrooms: 0, score: 0 },
  achievements: {},
  skin: 'green',
  tutorialDone: false,
});

function merge(base, over) {
  for (const k of Object.keys(over || {})) {
    const v = over[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object') {
      base[k] = merge(base[k], v);
    } else {
      base[k] = v;
    }
  }
  return base;
}

export function loadStore() {
  const d = defaults();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return merge(d, JSON.parse(raw));
  } catch (e) {
    /* 読めなくても遊べるようにする */
  }
  return d;
}

export function saveStore(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch (e) {
    /* プライベートモードなどでは保存できない */
  }
}

export function resetStore() {
  try {
    localStorage.removeItem(KEY);
  } catch (e) {
    /* noop */
  }
  return defaults();
}
