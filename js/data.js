// ゲームの定義データ（モード・アイテム・称号・スキンなど）

export const COLS = 15;
export const DAILY_ROWS = 21;
export const POOP_MIN = 25; // これ以上たまったらうんこできる
export const MIN_LEN = 3; // 体の最短の長さ

export const MODES = {
  normal: {
    id: 'normal', name: 'ふつう', icon: '💩',
    desc: '王道ルール。壁・体・うんこにぶつかるとアウト',
    baseInterval: 165, minInterval: 88, levelStep: 7, holdTime: 5, wrap: false, gaugeMul: 1,
  },
  easy: {
    id: 'easy', name: 'やさしい', icon: '🐣',
    desc: 'ゆっくり＆壁をすりぬけ。ガマンも長め',
    baseInterval: 215, minInterval: 130, levelStep: 5, holdTime: 8, wrap: true, gaugeMul: 0.85,
  },
  daily: {
    id: 'daily', name: 'デイリー', icon: '📅',
    desc: '今日だけのステージ。岩と先客うんこに注意！',
    baseInterval: 160, minInterval: 88, levelStep: 7, holdTime: 5, wrap: false, gaugeMul: 1, daily: true,
  },
};

// 便意ゲージによるうんこの大きさ
export const POOP_TIERS = [
  { min: 25, key: 's', name: 'ちょびうんこ', short: 'ちょび', tiles: 1, pts: 10, size: 0.72, onoma: 'ぷりっ' },
  { min: 50, key: 'm', name: 'ふつううんこ', short: 'ふつう', tiles: 1, pts: 30, size: 0.92, onoma: 'ぶりっ' },
  { min: 75, key: 'l', name: 'でかうんこ', short: 'でか', tiles: 2, pts: 70, size: 1.0, onoma: 'ぶりぶりっ' },
  { min: 100, key: 'xl', name: '極太うんこ', short: '極太!!', tiles: 3, pts: 120, size: 1.08, onoma: 'ブリブリブリッ!!' },
];

export function tierFor(g) {
  let t = null;
  for (const x of POOP_TIERS) if (g >= x.min) t = x;
  return t;
}

export const ITEM_DEFS = {
  food: { emoji: ['🍎', '🍙', '🍓', '🍇', '🍑', '🍩'], name: 'エサ', desc: '体が1のびる。おなかがたまる', special: false },
  curry: { emoji: '🍛', name: 'カレー', desc: '体が2のびて、おなかが一気にたまる', special: true, life: 10, glow: '#FF9A3C' },
  spicy: { emoji: '🌶️', name: '激辛とうがらし', desc: 'おなかピーピー！8秒間スコア2倍', special: true, life: 9, glow: '#FF4D4D' },
  pill: { emoji: '💊', name: '整腸剤', desc: '便意がスーッとひく', special: true, life: 9, glow: '#5CD6FF' },
  star: { emoji: '⭐', name: 'スター', desc: '7秒間むてき。うんこも岩もこわせる', special: true, life: 8, glow: '#FFE14D' },
  paper: { emoji: '🧻', name: 'トイレットペーパー', desc: '近くのうんこを4つおそうじ', special: true, life: 10, glow: '#FFFFFF' },
  mushroom: { emoji: '🍄', name: '毒キノコ', desc: '操作があべこべに！（でも高得点）', special: true, life: 9, glow: '#C77DFF' },
  gbanana: { emoji: '🍌', name: '金のバナナ', desc: '次のうんこが金色に。8秒たつとコインに！', special: true, life: 8, glow: '#FFC400' },
  coin: { emoji: '🪙', name: '金のうんこコイン', desc: '拾うと+300点', special: false, life: 10, glow: '#FFC400' },
};

export const EXTRA_HELP = [
  { emoji: '🚽', name: 'トイレ', desc: 'ときどき出現。入るとうんこが残らず、得点3倍！' },
  { emoji: '🪰', name: 'ハエ', desc: '古いうんこにたかる。食べると+20点' },
  { emoji: '🪲', name: 'フンコロガシ', desc: 'たまにやってきて、うんこを運んでくれる' },
  { emoji: '🌧️', name: '大雨', desc: 'うんこがいくつか流される' },
  { emoji: '🍱', name: '給食タイム', desc: 'エサが大量発生。食べすぎ注意！' },
  { emoji: '🪨', name: '岩', desc: 'デイリーモードに登場。ぶつかるとアウト' },
];

export const ACHIEVEMENTS = [
  { id: 'first_poop', icon: '💩', name: 'はじめてのうんこ', desc: 'うんこをする', test: (s, T) => T.poops + T.toilets >= 1 },
  { id: 'toilet_debut', icon: '🚽', name: 'トイレデビュー', desc: 'トイレでうんこする', test: (s, T) => T.toilets >= 1 },
  { id: 'first_forced', icon: '😳', name: 'おもらしデビュー', desc: 'ガマンできずにもらす', test: (s, T) => T.forced >= 1 },
  { id: 'hold_master', icon: '🧘', name: 'ガマンの達人', desc: '限界から3.5秒以上ガマンして出す', test: (s) => s.maxHoldPoop >= 3.5 },
  { id: 'golden', icon: '🌟', name: '黄金伝説', desc: '金のうんこを出す', test: (s, T) => T.golden >= 1 },
  { id: 'coin', icon: '🪙', name: 'うんこは金なり', desc: '金のうんこコインを拾う', test: (s, T) => T.coins >= 1 },
  { id: 'fly_hunter', icon: '🪰', name: 'ハエハンター', desc: '1回のプレイでハエを10匹食べる', test: (s) => s.flies >= 10 },
  { id: 'thrill', icon: '😎', name: 'スリル中毒', desc: '1回のプレイでニアミス50回', test: (s) => s.nearMiss >= 50 },
  { id: 'big_eater', icon: '🍙', name: '大食い', desc: '1回のプレイで40個食べる', test: (s) => s.foods >= 40 },
  { id: 'long', icon: '🐍', name: 'ながすぎる', desc: '体長25になる', test: (s) => s.maxLen >= 25 },
  { id: 'toilet_god', icon: '👼', name: 'トイレの神様', desc: '1回のプレイでトイレ5回', test: (s) => s.toilets >= 5 },
  { id: 'clean', icon: '✨', name: '潔癖スネーク', desc: 'うんこを1つも残さず300点', test: (s) => s.poops === 0 && s.score >= 300 },
  { id: 'combo5', icon: '🔥', name: 'コンボ職人', desc: '5コンボする', test: (s) => s.maxCombo >= 5 },
  { id: 'crasher', icon: '💥', name: 'うんこクラッシャー', desc: '1回のプレイでスター中にうんこを5個こわす', test: (s) => s.crashed >= 5 },
  { id: 'mushroom', icon: '🍄', name: 'あべこべ上等', desc: '毒キノコを食べる', test: (s, T) => T.mushrooms >= 1 },
  { id: 'daily', icon: '📅', name: '毎日うんこ', desc: 'デイリーで遊ぶ', test: (s) => s.mode === 'daily' && s.foods >= 1 },
  { id: 'plays_10', icon: '🔁', name: 'うんこ中毒', desc: '10回あそぶ', test: (s, T) => T.plays >= 10 },
  { id: 'poop_100', icon: '🏭', name: 'うんこ工場', desc: '累計100回うんこする', test: (s, T) => T.poops + T.toilets >= 100 },
  { id: 'score_1000', icon: '🥉', name: '1000点の壁', desc: '1回のプレイで1000点', test: (s) => s.score >= 1000 },
  { id: 'score_3000', icon: '🥈', name: '3000点の境地', desc: '1回のプレイで3000点', test: (s) => s.score >= 3000 },
  { id: 'score_5000', icon: '🥇', name: 'うんこレジェンド', desc: '1回のプレイで5000点', test: (s) => s.score >= 5000 },
];

export const SKINS = [
  { id: 'green', name: 'わかば', outline: '#3F7F2A', head: '#7DCB55', colors: ['#7DCB55', '#71BE4A'], unlock: null },
  { id: 'pink', name: 'さくら', outline: '#C24E7E', head: '#FF9CC2', colors: ['#FF9CC2', '#F98BB5'], unlock: 'first_poop' },
  { id: 'sky', name: 'そらいろ', outline: '#2D78A8', head: '#7CCBF5', colors: ['#7CCBF5', '#6ABBE9'], unlock: 'toilet_debut' },
  { id: 'ghost', name: 'おばけ', outline: '#8E9BC4', head: '#F4F6FF', colors: ['#F4F6FF', '#E3E8FA'], unlock: 'first_forced', alpha: 0.82 },
  { id: 'night', name: 'よぞら', outline: '#1E1748', head: '#5546AE', colors: ['#5546AE', '#463A99'], unlock: 'plays_10' },
  { id: 'bee', name: 'ハチ', outline: '#3A2E12', head: '#FFCF3A', colors: ['#FFCF3A', '#4A3B1A'], unlock: 'score_1000' },
  { id: 'choco', name: 'チョコ', outline: '#4A2A12', head: '#A86F3E', colors: ['#A86F3E', '#986133'], unlock: 'poop_100' },
  { id: 'gold', name: 'ゴールド', outline: '#A87800', head: '#FFD84A', colors: ['#FFD84A', '#F3C432'], unlock: 'golden' },
  { id: 'rainbow', name: 'にじいろ', outline: '#6B4C9A', head: '#FFFFFF', colors: null, rainbow: true, unlock: 'score_5000' },
];

export const RANKS = [
  { min: 0, name: '便秘ぎみ', emoji: '😶' },
  { min: 150, name: 'うんこ見習い', emoji: '🐣' },
  { min: 400, name: '快便スネーク', emoji: '🐍' },
  { min: 800, name: 'ベテラン排泄師', emoji: '🧻' },
  { min: 1500, name: 'うんこマイスター', emoji: '🎖️' },
  { min: 3000, name: '快便王', emoji: '👑' },
  { min: 5000, name: 'うんこ神', emoji: '🌈' },
];

export function rankFor(score) {
  let r = RANKS[0];
  for (const x of RANKS) if (score >= x.min) r = x;
  return r;
}

// プレイ内容にあわせたひとこと称号
export function playTitle(s) {
  if (s.forced >= 3) return 'おもらし常習犯';
  if (s.toilets >= 4) return 'トイレの申し子';
  if (s.golden >= 2) return '黄金の排泄師';
  if (s.poops === 0 && s.toilets === 0 && s.foods >= 10) return '鉄の括約筋';
  if (s.nearMiss >= 40) return 'スリルジャンキー';
  if (s.poops >= 15) return 'うんこ製造機';
  if (s.flies >= 8) return 'ハエの天敵';
  if (s.maxCombo >= 6) return 'コンボの鬼';
  if (s.crashed >= 5) return '破壊神';
  return null;
}

export const DEATH_MSG = {
  poop: ['自分のうんこに顔からダイブ…', 'うんこに突っこんだ！くさい！', 'それ、きみのうんこだよ…'],
  wall: ['壁にゴツン！', '前を見て！壁だよ！'],
  self: ['自分のしっぽをかんじゃった', 'からまっちゃった…'],
  rock: ['岩にゴツン！いたい！'],
};
