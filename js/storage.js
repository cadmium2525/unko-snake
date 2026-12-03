// 端末内（localStorage）への保存

const KEY = 'unko-snake-v1';

const defaults = () => ({
  settings: { control: 'swipe', sound: true, bgm: true, vibe: true, caster: true },
  best: { normal: 0, easy: 0, hard: 0, daily: {} },
  totals: {
    plays: 0, poops: 0, toilets: 0, forced: 0, golden: 0, coins: 0, flies: 0, foods: 0, mushrooms: 0, score: 0,
    jumps: 0, dodges: 0, clutch: 0, rivals: 0, rivalByPoop: 0, rivalByBody: 0,
    missionDays: 0, challengeWins: 0, buys: 0, earned: 0,
  },
  achievements: {},
  skin: 'green',
  wallet: 0, // うんコイン
  owned: { hats: ['none'], poops: ['brown'] },
  equip: { hat: 'none', poop: 'brown' },
  missions: null,
  tutorialDone: false,
  tutorial2Done: false,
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
