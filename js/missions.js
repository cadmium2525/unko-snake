// デイリーミッション（日付から毎日3つ選ばれる。全員同じ内容）
import { makeRng, todaySeed } from './rng.js';

// kind: sum = 今日の合計 / max = 1回のプレイの最高
export const MISSION_POOL = [
  { id: 'toilet', icon: '🚽', kind: 'sum', goals: [3, 4, 6], reward: 40, text: (g) => `トイレで${g}回うんこする`, val: (s) => s.toilets },
  { id: 'poops', icon: '💩', kind: 'sum', goals: [15, 25, 35], reward: 30, text: (g) => `うんこを${g}回する`, val: (s) => s.poops + s.toilets },
  { id: 'clutch', icon: '😱', kind: 'sum', goals: [2, 3], reward: 60, text: (g) => `ギリギリうんこを${g}回きめる`, val: (s) => s.clutch },
  { id: 'dodge', icon: '💨', kind: 'sum', goals: [2, 3, 5], reward: 50, text: (g) => `おならジャンプで${g}回よける`, val: (s) => s.dodges },
  { id: 'rival', icon: '😈', kind: 'sum', goals: [1, 2, 3], reward: 70, text: (g) => `ライバルを${g}回たおす`, val: (s) => s.rivals },
  { id: 'flies', icon: '🪰', kind: 'sum', goals: [6, 10, 14], reward: 40, text: (g) => `ハエを${g}匹食べる`, val: (s) => s.flies },
  { id: 'foods', icon: '🍙', kind: 'sum', goals: [80, 120, 160], reward: 30, text: (g) => `エサを${g}個食べる`, val: (s) => s.foods },
  { id: 'score', icon: '🏅', kind: 'max', goals: [900, 1400, 2000], reward: 50, text: (g) => `1回のプレイで${g}点とる`, val: (s) => s.score },
  { id: 'len', icon: '🐍', kind: 'max', goals: [16, 19, 22], reward: 40, text: (g) => `体長${g}になる`, val: (s) => s.maxLen },
  { id: 'combo', icon: '🔥', kind: 'max', goals: [5, 6, 7], reward: 40, text: (g) => `${g}コンボする`, val: (s) => s.maxCombo },
  { id: 'stage', icon: '🗺️', kind: 'max', goals: [1, 2], reward: 50, text: (g) => `ステージ${g + 1}まで行く`, val: (s) => s.stage },
  { id: 'near', icon: '😎', kind: 'sum', goals: [40, 60], reward: 30, text: (g) => `ニアミスを${g}回する`, val: (s) => s.nearMiss },
  { id: 'xl', icon: '🏆', kind: 'sum', goals: [2, 3], reward: 50, text: (g) => `極太うんこを${g}回出す`, val: (s) => s.xl },
  { id: 'imo', icon: '🍠', kind: 'sum', goals: [3, 5], reward: 40, text: (g) => `やきいもを${g}本食べる`, val: (s) => s.imo },
  { id: 'clean', icon: '✨', kind: 'max', goals: [600, 900], reward: 60, text: (g) => `もらさずに${g}点とる`, val: (s) => (s.forced === 0 ? s.score : 0) },
  { id: 'daily', icon: '☀️', kind: 'sum', goals: [1], reward: 30, text: () => 'デイリーで1回あそぶ', val: (s) => (s.mode === 'daily' ? 1 : 0) },
];

const BY_ID = Object.fromEntries(MISSION_POOL.map((m) => [m.id, m]));
export const ALL_CLEAR_BONUS = 100;

export function dailyMissions(dateKey, seed = todaySeed()) {
  const rng = makeRng(seed * 7 + 13);
  const pool = MISSION_POOL.slice();
  const list = [];
  while (list.length < 3 && pool.length) {
    const m = pool.splice(rng.int(pool.length), 1)[0];
    const gi = rng.int(m.goals.length);
    list.push({ id: m.id, goal: m.goals[gi], reward: m.reward + gi * 20 });
  }
  return { date: dateKey, list, prog: list.map(() => 0), done: list.map(() => false), bonus: false };
}

export function missionDef(id) {
  return BY_ID[id];
}

export function missionText(m) {
  const d = BY_ID[m.id];
  return d ? d.text(m.goal) : '';
}

// これまでの進み具合 + 今回のプレイの値
export function missionProgress(m, stored, s) {
  const d = BY_ID[m.id];
  if (!d) return stored;
  const v = d.val(s) || 0;
  return d.kind === 'sum' ? stored + v : Math.max(stored, v);
}
