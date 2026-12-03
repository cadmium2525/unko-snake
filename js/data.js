// ゲームの定義データ（モード・アイテム・称号・スキン・きせかえ・実況など）

export const COLS = 15;
export const DAILY_ROWS = 21;
export const POOP_MIN = 25; // これ以上たまったらうんこできる
export const MIN_LEN = 3; // 体の最短の長さ
export const MAX_FARTS = 3; // おならストックの上限
export const CLUTCH_WINDOW = 0.8; // 限界の何秒前までが「ギリギリ」か

export const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
export const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };

export const MODES = {
  normal: {
    id: 'normal', name: 'ふつう', icon: '💩',
    desc: '王道ルール。壁・体・うんこにぶつかるとアウト',
    baseInterval: 165, minInterval: 88, levelStep: 7, holdTime: 5, wrap: false, gaugeMul: 1, rivalLevel: 3, scoreMul: 1,
  },
  easy: {
    id: 'easy', name: 'やさしい', icon: '🐣',
    desc: 'ゆっくり＆壁をすりぬけ。ガマンも長め',
    baseInterval: 215, minInterval: 130, levelStep: 5, holdTime: 8, wrap: true, gaugeMul: 0.85, rivalLevel: 4, scoreMul: 1,
  },
  hard: {
    id: 'hard', name: 'げきむず', icon: '🔥',
    desc: '速い・すぐ限界・ライバル早めに出現。得点1.5倍',
    baseInterval: 135, minInterval: 72, levelStep: 6, holdTime: 3.5, wrap: false, gaugeMul: 1.25, rivalLevel: 2, scoreMul: 1.5,
  },
  daily: {
    id: 'daily', name: 'デイリー', icon: '☀️',
    desc: '今日だけのステージ。岩と先客うんこに注意！',
    baseInterval: 160, minInterval: 88, levelStep: 7, holdTime: 5, wrap: false, gaugeMul: 1, rivalLevel: 3, scoreMul: 1, daily: true,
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
  imo: { emoji: '🍠', name: 'やきいも', desc: 'おならストック+1。💨でジャンプ！', special: true, life: 10, glow: '#C9A0FF' },
  spicy: { emoji: '🌶️', name: '激辛とうがらし', desc: 'おなかピーピー！8秒間スコア2倍', special: true, life: 9, glow: '#FF4D4D' },
  pill: { emoji: '💊', name: '整腸剤', desc: '便意がスーッとひく', special: true, life: 9, glow: '#5CD6FF' },
  star: { emoji: '⭐', name: 'スター', desc: '7秒間むてき。うんこも岩もライバルもこわせる', special: true, life: 8, glow: '#FFE14D' },
  paper: { emoji: '🧻', name: 'トイレットペーパー', desc: '近くのうんこを3つおそうじ', special: true, life: 10, glow: '#FFFFFF' },
  mushroom: { emoji: '🍄', name: '毒キノコ', desc: '操作があべこべに！（でも高得点）', special: true, life: 9, glow: '#C77DFF' },
  gbanana: { emoji: '🍌', name: '金のバナナ', desc: '次のうんこが金色に。8秒たつとコインに！', special: true, life: 8, glow: '#FFC400' },
  coin: { emoji: '🪙', name: '金のうんこコイン', desc: '拾うと+300点＆うんコイン+20', special: false, life: 10, glow: '#FFC400' },
  feast: { emoji: ['🍖', '🍗', '🍤'], name: 'ごちそう', desc: 'ライバルをたおすと出る。+25点', special: false, life: 9, glow: '#FFB36B' },
};

export const EXTRA_HELP = [
  { emoji: '🚽', name: 'トイレ', desc: 'たまに出現。入るとうんこが残らず得点3倍！盤面のうんこが多いほどボーナス' },
  { emoji: '😈', name: 'ライバルスネーク', desc: 'エサを横取りして、うんこをまき散らす（35秒で乾いて消える）。しっぽ側にうんこを置いたり体で通せんぼしてたおせ！自分からぶつかるとアウト' },
  { emoji: '💨', name: 'おならジャンプ', desc: 'ストックを使って2マス飛びこえる。うんこ・体・ライバルもよけられるけど、便意が少し上がる' },
  { emoji: '😱', name: 'ギリギリうんこ', desc: '限界まぎわ（残り0.8秒・ゲージが「今だ!!」）で出すと得点2倍！' },
  { emoji: '🪰', name: 'ハエ', desc: '古いうんこにたかる。食べると+20点' },
  { emoji: '🪲', name: 'フンコロガシ', desc: 'たまにやってきて、うんこを運んでくれる' },
  { emoji: '🌧️', name: '大雨', desc: 'うんこだらけになると降る。3割くらい流される' },
  { emoji: '🍱', name: '給食タイム', desc: 'エサが大量発生。食べすぎ注意！' },
  { emoji: '🪨', name: '岩', desc: 'デイリーモードに登場。ぶつかるとアウト' },
];

// レベルが上がるとステージ（背景）が変わる
export const STAGES = [
  { id: 'grass', name: '草原', emoji: '🌱', a: '#E6F5D3', b: '#DCEFC6', deco: 'grass', ring: '#CBE3A9' },
  { id: 'beach', name: '砂浜', emoji: '🏖️', a: '#FFF3D6', b: '#FBE8C0', deco: 'shell', ring: '#F1D69C' },
  { id: 'sakura', name: '桜並木', emoji: '🌸', a: '#FFEDF3', b: '#FCE0EA', deco: 'petal', ring: '#F6C3D6' },
  { id: 'sunset', name: '夕焼け', emoji: '🌇', a: '#FFE6D1', b: '#FDD9BE', deco: 'grass', ring: '#F5BF97' },
  { id: 'snow', name: '雪原', emoji: '⛄', a: '#F0F7FF', b: '#E3EFFB', deco: 'snow', ring: '#C4DAF2' },
  { id: 'night', name: '夜の公園', emoji: '🌙', a: '#D4D7F0', b: '#C9CDEA', deco: 'star', ring: '#A6ABD8' },
  { id: 'space', name: 'うちゅう', emoji: '🪐', a: '#DDD2F4', b: '#D2C5F0', deco: 'star', ring: '#B49FE4' },
];
export const LEVELS_PER_STAGE = 3;
export const stageForLevel = (lv) => Math.min(STAGES.length - 1, Math.floor((lv - 1) / LEVELS_PER_STAGE));

export const ACHIEVEMENTS = [
  { id: 'first_poop', icon: '💩', name: 'はじめてのうんこ', desc: 'うんこをする', test: (s, T) => T.poops + T.toilets >= 1 },
  { id: 'toilet_debut', icon: '🚽', name: 'トイレデビュー', desc: 'トイレでうんこする', test: (s, T) => T.toilets >= 1 },
  { id: 'first_forced', icon: '😳', name: 'おもらしデビュー', desc: 'ガマンできずにもらす', test: (s, T) => T.forced >= 1 },
  { id: 'hold_master', icon: '🧘', name: 'ガマンの達人', desc: '限界から3.5秒以上ガマンして出す', test: (s) => s.maxHoldPoop >= 3.5 },
  { id: 'clutch', icon: '😱', name: 'ギリギリの美学', desc: 'ギリギリうんこをきめる', test: (s, T) => T.clutch >= 1 },
  { id: 'golden', icon: '🌟', name: '黄金伝説', desc: '金のうんこを出す', test: (s, T) => T.golden >= 1 },
  { id: 'coin', icon: '🪙', name: 'うんこは金なり', desc: '金のうんこコインを拾う', test: (s, T) => T.coins >= 1 },
  { id: 'dodger', icon: '💨', name: 'おならパイロット', desc: 'おならジャンプで障害物をよける', test: (s, T) => T.dodges >= 1 },
  { id: 'rival_poop', icon: '🎯', name: 'うんこスナイパー', desc: 'ライバルを自分のうんこでたおす', test: (s, T) => T.rivalByPoop >= 1 },
  { id: 'rival_body', icon: '🚧', name: '通せんぼ名人', desc: 'ライバルを体でブロックしてたおす', test: (s, T) => T.rivalByBody >= 1 },
  { id: 'rival_3', icon: '⚔️', name: 'ライバルキラー', desc: '1回のプレイでライバルを3回たおす', test: (s) => s.rivals >= 3 },
  { id: 'fly_hunter', icon: '🪰', name: 'ハエハンター', desc: '1回のプレイでハエを10匹食べる', test: (s) => s.flies >= 10 },
  { id: 'thrill', icon: '😎', name: 'スリル中毒', desc: '1回のプレイでニアミス50回', test: (s) => s.nearMiss >= 50 },
  { id: 'big_eater', icon: '🍙', name: '大食い', desc: '1回のプレイで40個食べる', test: (s) => s.foods >= 40 },
  { id: 'long', icon: '🐍', name: 'ながすぎる', desc: '体長25になる', test: (s) => s.maxLen >= 25 },
  { id: 'toilet_god', icon: '👼', name: 'トイレの神様', desc: '1回のプレイでトイレ5回', test: (s) => s.toilets >= 5 },
  { id: 'clean', icon: '✨', name: '潔癖スネーク', desc: 'うんこを1つも残さず300点', test: (s) => s.poops === 0 && s.score >= 300 },
  { id: 'combo5', icon: '🔥', name: 'コンボ職人', desc: '5コンボする', test: (s) => s.maxCombo >= 5 },
  { id: 'crasher', icon: '💥', name: 'うんこクラッシャー', desc: '1回のプレイでスター中にうんこを5個こわす', test: (s) => s.crashed >= 5 },
  { id: 'mushroom', icon: '🍄', name: 'あべこべ上等', desc: '毒キノコを食べる', test: (s, T) => T.mushrooms >= 1 },
  { id: 'traveler', icon: '🗺️', name: '世界旅行', desc: 'ステージ4（夕焼け）に到達', test: (s) => s.stage >= 3 },
  { id: 'space', icon: '🪐', name: 'うちゅううんこ', desc: '最後のステージ（うちゅう）に到達', test: (s) => s.stage >= STAGES.length - 1 },
  { id: 'daily', icon: '☀️', name: '毎日うんこ', desc: 'デイリーで遊ぶ', test: (s) => s.mode === 'daily' && s.foods >= 1 },
  { id: 'missions_all', icon: '📋', name: '皆勤賞', desc: '1日のミッションを全部クリア', test: (s, T) => T.missionDays >= 1 },
  { id: 'challenger', icon: '🤺', name: '挑戦状に勝利', desc: 'とどいた挑戦状の点数をこえる', test: (s, T) => T.challengeWins >= 1 },
  { id: 'fashion', icon: '🛍️', name: 'おしゃれさん', desc: 'きせかえを買う', test: (s, T) => T.buys >= 1 },
  { id: 'hard_1000', icon: '🌶️', name: 'げきむず1000', desc: 'げきむずで1000点', test: (s) => s.mode === 'hard' && s.score >= 1000 },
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
  { id: 'jet', name: 'ジェット', outline: '#2E3A4A', head: '#B8C7D9', colors: ['#B8C7D9', '#E8505B'], unlock: 'dodger' },
  { id: 'fire', name: 'ほのお', outline: '#9C2A10', head: '#FF7A45', colors: ['#FF7A45', '#FFB238'], unlock: 'clutch' },
  { id: 'night', name: 'よぞら', outline: '#1E1748', head: '#5546AE', colors: ['#5546AE', '#463A99'], unlock: 'plays_10' },
  { id: 'ninja', name: 'ニンジャ', outline: '#111111', head: '#3A3A3A', colors: ['#3A3A3A', '#2C2C2C'], unlock: 'rival_body' },
  { id: 'mint', name: 'ミント', outline: '#2A8C7A', head: '#8FE3CF', colors: ['#8FE3CF', '#7DD6C1'], unlock: 'missions_all' },
  { id: 'bee', name: 'ハチ', outline: '#3A2E12', head: '#FFCF3A', colors: ['#FFCF3A', '#4A3B1A'], unlock: 'score_1000' },
  { id: 'choco', name: 'チョコ', outline: '#4A2A12', head: '#A86F3E', colors: ['#A86F3E', '#986133'], unlock: 'poop_100' },
  { id: 'gold', name: 'ゴールド', outline: '#A87800', head: '#FFD84A', colors: ['#FFD84A', '#F3C432'], unlock: 'golden' },
  { id: 'rainbow', name: 'にじいろ', outline: '#6B4C9A', head: '#FFFFFF', colors: null, rainbow: true, unlock: 'score_5000' },
];

export const RIVAL_SKIN = { id: 'rival', name: 'ライバル', outline: '#3B1F5C', head: '#9B6BDF', colors: ['#9B6BDF', '#8657CC'] };

// うんコインで買えるきせかえ
export const HATS = [
  { id: 'none', name: 'なし', emoji: '', price: 0 },
  { id: 'ribbon', name: 'リボン', emoji: '🎀', price: 80 },
  { id: 'onigiri', name: 'おにぎり', emoji: '🍙', price: 100 },
  { id: 'cap', name: 'キャップ', emoji: '🧢', price: 150 },
  { id: 'flower', name: 'おはな', emoji: '🌻', price: 150 },
  { id: 'paper', name: 'トイレットペーパー', emoji: '🧻', price: 200 },
  { id: 'glasses', name: 'サングラス', emoji: '🕶️', price: 250, eyes: true },
  { id: 'silk', name: 'シルクハット', emoji: '🎩', price: 300 },
  { id: 'helmet', name: 'ヘルメット', emoji: '⛑️', price: 300 },
  { id: 'straw', name: 'むぎわら', emoji: '👒', price: 350 },
  { id: 'unko', name: 'うんこヘッド', emoji: '💩', price: 400 },
  { id: 'crown', name: 'おうかん', emoji: '👑', price: 1000 },
];

export const POOP_STYLES = [
  { id: 'brown', name: 'ノーマル', price: 0 },
  { id: 'strawberry', name: 'いちごミルク', price: 200, pal: { base: '#EF7FA7', mid: '#F598BA', top: '#F9B4CD', hi: 'rgba(255,255,255,.7)', line: '#A8436E' } },
  { id: 'matcha', name: '抹茶', price: 200, pal: { base: '#7FAE3E', mid: '#91BE4D', top: '#A5CC62', hi: 'rgba(240,255,210,.7)', line: '#46661C' } },
  { id: 'soda', name: 'ソーダ', price: 250, pal: { base: '#4FA9E8', mid: '#69BBF0', top: '#88CDF6', hi: 'rgba(255,255,255,.75)', line: '#22609A' } },
  { id: 'choco', name: 'ビターチョコ', price: 250, pal: { base: '#5B3418', mid: '#6A3E1F', top: '#7A4926', hi: 'rgba(255,210,170,.45)', line: '#2E1608' } },
  { id: 'lemon', name: 'レモン', price: 300, pal: { base: '#F2CD2B', mid: '#F6D94F', top: '#FAE577', hi: 'rgba(255,255,255,.8)', line: '#9C7A00' } },
  { id: 'rainbow', name: 'にじいろ', price: 1200, pal: { base: '#FF6B6B', mid: '#FFC93C', top: '#5EC8F2', hi: 'rgba(255,255,255,.8)', line: '#6B4C9A' } },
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
  if (s.rivals >= 2) return 'ライバルハンター';
  if (s.forced >= 3) return 'おもらし常習犯';
  if (s.clutch >= 2) return 'ギリギリ職人';
  if (s.toilets >= 4) return 'トイレの申し子';
  if (s.golden >= 2) return '黄金の排泄師';
  if (s.dodges >= 3) return 'おならパイロット';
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
  rpoop: ['ライバルのうんこにやられた…', '他人のうんこはもっとくさい！'],
  wall: ['壁にゴツン！', '前を見て！壁だよ！'],
  self: ['自分のしっぽをかんじゃった', 'からまっちゃった…'],
  rock: ['岩にゴツン！いたい！'],
  rival: ['ライバルにかみついちゃった…', 'ライバルの体にぶつかった！'],
};

// 実況（イベントごとのセリフ）
export const CASTER = {
  start: ['さあ始まりました、うんこスネーク！', '本日も快便を祈ります！', 'おなかの調子はいかがでしょうか！'],
  poop0: ['ちょびっと出ました！', '控えめなうんこ！謙虚です！'],
  poop1: ['いいうんこです！', 'これは健康的！'],
  poop2: ['でかーい！説明不要！', 'これは大物だー！'],
  poop3: ['極太ーー！！会場どよめく！', '歴史に残るうんこです！'],
  clutch: ['ギリギリセーフ！！心臓に悪い！', '限界ギリギリ！これぞ職人芸！'],
  forced: ['あーっと！もらしたーー！', '放送事故です！！', 'これは恥ずかしい！'],
  toilet: ['トイレイン！美しい！', 'マナー満点！', '流れるようなトイレ！'],
  golden: ['金だ！金のうんこだー！', '黄金伝説、誕生！'],
  near: ['あぶなーい！', '紙一重！', 'スリル満点！'],
  hold: ['限界です！ガマン！ガマン！', '顔色がヤバい！'],
  jump: ['飛んだー！おならジャンプ！', 'おならで空を飛んだ！'],
  dodge: ['華麗なる回避！', 'うんこを飛びこえたー！'],
  rivalWarn: ['なにか来ます…！', '不穏な気配！'],
  rivalSpawn: ['ライバル出現！エサを奪われるぞ！', '因縁のライバル登場！'],
  rivalPoop: ['ライバルが、うんこを！！', 'ライバル、やりたい放題です！'],
  rivalKillPoop: ['うんこで撃破ーー！！', 'うんこトラップ炸裂ー！'],
  rivalKillBody: ['通せんぼ成功！ライバル撃沈！', '体を張ったブロック！'],
  rivalKill: ['ライバル撃破！ごちそうタイム！'],
  rivalLeave: ['ライバルは帰っていきました…'],
  star: ['無敵だー！うんこを蹴散らせ！'],
  mushroom: ['毒キノコ！？あべこべです！'],
  stage: ['ステージが変わりました！', '景色が変わった！'],
  levelup: ['スピードアップ！ついていけるか！'],
  rain: ['雨だー！うんこが流れていく！'],
  beetle: ['フンコロガシさん、ありがとう！'],
  lunch: ['給食の時間です！食べすぎ注意！'],
  combo: ['止まらない！コンボ継続中！'],
  record: ['ベスト更新ペースです！！'],
  death: ['あーっと！試合終了ー！'],
};
