// 画面・入力・演出をつなぐメイン
import {
  COLS, DAILY_ROWS, MODES, POOP_MIN, POOP_TIERS, tierFor, ITEM_DEFS, EXTRA_HELP, CLUTCH_WINDOW,
  ACHIEVEMENTS, SKINS, HATS, POOP_STYLES, STAGES, CASTER, rankFor, playTitle, DEATH_MSG,
} from './data.js';
import { Game } from './game.js';
import { Renderer, FONT, drawPoopShape } from './render.js';
import { Sound } from './audio.js';
import { aiThink } from './ai.js';
import { loadStore, saveStore, resetStore } from './storage.js';
import { todayKey, todayLabel, todaySeed, seedLabel, isDateSeed } from './rng.js';
import { dailyMissions, missionText, missionProgress, missionDef, ALL_CLEAR_BONUS } from './missions.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const pick = (a) => a[(Math.random() * a.length) | 0];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let store = loadStore();
const sound = new Sound();
sound.sfxOn = store.settings.sound;
sound.bgmOn = store.settings.bgm;

const app = $('#app');
const stage = $('#stage');
const renderer = new Renderer($('#board'));

const el = {
  score: $('#hudScore'), best: $('#hudBest'), level: $('#hudLevel'),
  gaugeRow: $('#gaugeRow'), gaugeFill: $('#gaugeFill'), gaugeFace: $('#gaugeFace'), gaugeLabel: $('#gaugeLabel'),
  poopBtn: $('#btnPoop'), poopTxt: $('#poopTxt'), poopCount: $('#poopCount'), lenCount: $('#lenCount'),
  chips: $('#chips'), banner: $('#banner'), toast: $('#toast'), caster: $('#caster'),
  fartBtn: $('#btnFart'), fartCount: $('#fartCount'), bestBox: $('#hudBestBox'), bestLbl: $('#hudBestLbl'),
  board: $('#board'),
};

const OVERLAYS = {
  title: '#scrTitle', modes: '#scrModes', howto: '#scrHowto', achv: '#scrAchv', shop: '#scrShop',
  missions: '#scrMissions', challenge: '#scrChallenge',
  settings: '#scrSettings', tutorial: '#scrTutorial', pause: '#scrPause', result: '#scrResult',
};

// 累計に足していく記録
const TOTAL_KEYS = ['poops', 'toilets', 'forced', 'golden', 'coins', 'flies', 'foods', 'mushrooms', 'jumps', 'dodges', 'clutch', 'rivals', 'rivalByPoop', 'rivalByBody'];
// ステージごとのBGMのキー（半音）
const STAGE_KEYS = [0, 2, 4, 5, -1, -3, 1];

let screen = 'title';
let game = null;
let demo = null;
let demoDeadT = 0;
let modeId = 'normal';
let cdT = 0;
let deadT = 0;
let nearMsgT = 0;
let alarmT = 0;
let achvT = 0;
let runNewAch = [];
let lastResult = null;
let cardBlob = null;
let backTo = 'title';
let challenge = null; // 挑戦状 { mode, seed, score, rows, won }
let casterT = 0;
let needDraw = true; // メニュー表示中でも1回だけ描き直す
let bestAnnounced = false;
let missionAnnounced = new Set();
let rivalWarnedOnce = false;
let shopTab = 'snake';
let resultAt = 0;
let cardToken = 0;

const currentSkin = () => SKINS.find((s) => s.id === store.skin && isSkinUnlocked(s)) || SKINS[0];
const isSkinUnlocked = (s) => !s.unlock || !!store.achievements[s.unlock];
const ownsHat = (id) => store.owned.hats.includes(id);
const ownsPoop = (id) => store.owned.poops.includes(id);
const currentHat = () => HATS.find((h) => h.id === store.equip.hat && ownsHat(h.id)) || HATS[0];
const currentPoopStyle = () => POOP_STYLES.find((p) => p.id === store.equip.poop && ownsPoop(p.id)) || POOP_STYLES[0];
const runSummary = (g) => ({ ...g.stats, score: g.score, mode: g.modeId });
const vibe = (p) => {
  if (store.settings.vibe && navigator.vibrate) {
    try {
      navigator.vibrate(p);
    } catch (e) {
      /* noop */
    }
  }
};

// ---------- レイアウト ----------
function availSize() {
  const r = stage.getBoundingClientRect();
  return { w: Math.max(60, r.width - 30), h: Math.max(60, r.height - 18) };
}

function calcRows() {
  const { w, h } = availSize();
  if (w > h * 0.95) return 21;
  return Math.max(17, Math.min(25, Math.round(h / (w / COLS))));
}

function activeGame() {
  return game || demo;
}

function layout() {
  const g = activeGame();
  if (!g) return;
  renderer.setGrid(g.cols, g.rows);
  const { w, h } = availSize();
  renderer.fit(w, h);
  needDraw = true;
}

window.addEventListener('resize', () => requestAnimationFrame(layout));
window.addEventListener('orientationchange', () => setTimeout(layout, 300));

// ---------- 画面切り替え ----------
function showOverlay(name) {
  for (const [k, sel] of Object.entries(OVERLAYS)) $(sel).classList.toggle('show', k === name);
}

function go(name) {
  sound.play('click');
  if (name === 'back') name = backTo;
  if (name === 'title') {
    refreshTitle();
  } else if (name === 'modes') {
    buildModes();
  } else if (name === 'howto') {
    buildHowto();
  } else if (name === 'achv') {
    buildAchv();
  } else if (name === 'shop') {
    buildShop();
  } else if (name === 'missions') {
    buildMissions();
  } else if (name === 'settings') {
    buildSettings();
  }
  if (['howto', 'settings'].includes(name)) backTo = 'title';
  screen = name;
  showOverlay(name);
}

$$('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));

// ---------- バナー・トースト ----------
// prio: 3=カウントダウン/大事件 2=ふつうの知らせ 1=おまけ（他の表示中は出さない）
let bannerUntil = 0;
let bannerPrio = 0;
function banner(html, cls = '', prio = 2) {
  const now = performance.now();
  if (now < bannerUntil && (prio < bannerPrio || prio <= 1)) return;
  bannerUntil = now + 1050;
  bannerPrio = prio;
  const b = el.banner;
  b.className = '';
  b.innerHTML = html;
  void b.offsetWidth;
  b.className = `show ${cls}`;
}

const toastQueue = [];
let toastBusy = false;
function toast(text) {
  if (toastQueue.includes(text) || (toastBusy && el.toast.textContent === text)) return;
  toastQueue.push(text);
  while (toastQueue.length > 2) toastQueue.shift(); // 古いのは捨てる
  if (!toastBusy) nextToast();
}
function nextToast() {
  const t = toastQueue.shift();
  if (!t) {
    toastBusy = false;
    return;
  }
  toastBusy = true;
  el.toast.textContent = t;
  el.toast.classList.add('show');
  setTimeout(() => {
    el.toast.classList.remove('show');
    setTimeout(nextToast, 320);
  }, 1600);
}

// ---------- 実況 ----------
function cast(key, force = false) {
  if (!store.settings.caster || !game || screen === 'result') return;
  if (!force && casterT > 0) return;
  if (force && casterT > 4.6) return; // 大事な実況でも連発はしない
  const lines = CASTER[key];
  if (!lines) return;
  casterT = 6;
  const c = el.caster;
  c.classList.remove('show');
  c.textContent = `🎙️ ${pick(lines)}`;
  void c.offsetWidth;
  c.classList.add('show');
}

function setStageLook(si) {
  const st = STAGES[si] || STAGES[0];
  el.board.style.boxShadow = `0 0 0 4px #fff, 0 0 0 7px ${st.ring}, 0 10px 24px rgba(74,44,23,.18)`;
  el.board.style.background = st.a;
}

// ---------- ミッション ----------
function ensureMissions() {
  const k = todayKey();
  const M = store.missions;
  if (!M || M.date !== k || !Array.isArray(M.list) || M.list.some((m) => !missionDef(m.id))) {
    store.missions = dailyMissions(k);
    saveStore(store);
  }
  return store.missions;
}

function missionRows(M, live = null) {
  return M.list.map((m, i) => {
    const d = missionDef(m.id);
    const prog = live ? missionProgress(m, M.prog[i], live) : M.prog[i];
    const done = M.done[i] || prog >= m.goal;
    const pct = Math.min(100, (prog / m.goal) * 100);
    return `<div class="mission ${done ? 'done' : ''}"><span class="me">${d.icon}</span><div class="mm"><div class="mt">${esc(missionText(m))}</div><div class="bar"><i style="width:${pct.toFixed(0)}%"></i></div><div class="mp">${Math.min(prog, m.goal)} / ${m.goal}</div></div><div class="mr">${done ? '✅' : `🪙${m.reward}`}</div></div>`;
  }).join('');
}

function buildMissions() {
  const M = ensureMissions();
  $('#missionDate').textContent = todayLabel();
  $('#missionList').innerHTML = missionRows(M);
  $('#missionBonus').innerHTML = M.bonus
    ? `🎉 全部クリア！ボーナス 🪙${ALL_CLEAR_BONUS} ゲット済み`
    : `3つ全部クリアで ボーナス <b>🪙${ALL_CLEAR_BONUS}</b>`;
}

// プレイ中にミッションを達成したらお知らせ
function checkMissionsLive() {
  if (!game) return;
  const M = ensureMissions();
  const s = runSummary(game);
  M.list.forEach((m, i) => {
    if (M.done[i] || missionAnnounced.has(i)) return;
    if (missionProgress(m, M.prog[i], s) >= m.goal) {
      missionAnnounced.add(i);
      toast(`📋 ミッション達成！「${missionText(m)}」🪙+${m.reward}`);
      sound.play('mission');
      vibe(30);
    }
  });
}

// ---------- 挑戦状 ----------
const MODE_CODE = { normal: 'n', easy: 'e', hard: 'h', daily: 'd' };
const CODE_MODE = { n: 'normal', e: 'easy', h: 'hard', d: 'daily' };

function parseChallenge() {
  let q = null;
  try {
    q = new URLSearchParams(location.search).get('c');
  } catch (e) {
    return null;
  }
  if (!q || !/^[nehd](\.[0-9a-z]{1,7}){3}$/.test(q)) return null;
  const [m, s36, p36, r36] = q.split('.');
  const mode = CODE_MODE[m];
  const seed = parseInt(s36, 36);
  const score = parseInt(p36, 36);
  let rows = parseInt(r36, 36);
  if (!mode || !(seed >= 0 && seed < 2 ** 31) || !(score >= 1 && score <= 1e7)) return null;
  if (mode === 'daily') {
    if (!isDateSeed(seed)) return null;
    rows = DAILY_ROWS;
  }
  if (!(rows >= 17 && rows <= 25)) return null;
  return { mode, seed, score, rows };
}

function challengeUrl(r) {
  return `${siteUrl()}?c=${MODE_CODE[r.mode]}.${r.seed.toString(36)}.${r.score.toString(36)}.${r.rows.toString(36)}`;
}

function showChallenge(c) {
  const def = MODES[c.mode];
  $('#challengePanel').innerHTML = `
    <div class="ch-icon">⚔️</div>
    <h2>挑戦状がとどいた！</h2>
    <div class="ch-mode">${def.icon} ${esc(def.name)}モード${c.mode === 'daily' ? `（${seedLabel(c.seed)}のステージ）` : '（同じスタート）'}</div>
    <div class="ch-score">${c.score}<small>点</small></div>
    <p class="ch-msg">この点数をこえられるか！？</p>
    <button class="btn big primary" id="btnChAccept">受けて立つ！</button>
    <button class="btn ghost" id="btnChLater">あとで</button>`;
  $('#btnChAccept').addEventListener('click', () => {
    sound.play('click');
    startGame(c.mode, { challenge: { ...c, won: false } });
  });
  $('#btnChLater').addEventListener('click', () => go('title'));
  screen = 'challenge';
  showOverlay('challenge');
}

// ---------- ゲーム開始 ----------
function startGame(m, opts = {}) {
  modeId = m;
  if ('challenge' in opts) challenge = opts.challenge;
  if (challenge && challenge.mode !== m) challenge = null;
  let rows = m === 'daily' ? DAILY_ROWS : calcRows();
  let seed = m === 'daily' ? todaySeed() : (Math.random() * 2 ** 31) | 0;
  if (challenge) {
    rows = challenge.rows;
    seed = challenge.seed;
    challenge.won = false;
  }
  game = new Game({ mode: m, rows, seed, onEvent: (t, d) => onEvent(game, t, d) });
  demo = null;
  runNewAch = [];
  cardBlob = null;
  cardToken++;
  bestAnnounced = false;
  missionAnnounced = new Set();
  rivalWarnedOnce = false;
  casterT = 0;
  ensureMissions();
  renderer.reset();
  setStageLook(0);
  sound.key = 0;
  sound.tension = false;
  layout();
  el.bestBox.classList.toggle('target', !!challenge);
  el.bestBox.classList.remove('win');
  el.bestLbl.textContent = challenge ? '🎯 目標' : 'BEST';
  el.best.textContent = challenge ? challenge.score : bestFor(m);
  hudCache.best = null;
  if (!store.tutorialDone || !store.tutorial2Done) {
    screen = 'tutorial';
    showOverlay('tutorial');
    return;
  }
  beginCountdown(3);
}

function beginCountdown(sec) {
  showOverlay(null);
  screen = 'countdown';
  cdT = sec;
  if (game.state === 'ready' && game.mode.daily && sec >= 3) {
    banner(`☀️ ${seedLabel(game.seed)}のステージ<small>${Math.ceil(cdT)}</small>`, 'big', 3);
  } else {
    banner(String(Math.ceil(cdT)), 'big', 3);
  }
  sound.play('count', 0);
}

$('#btnTutOk').addEventListener('click', () => {
  store.tutorialDone = true;
  store.tutorial2Done = true;
  saveStore(store);
  sound.play('click');
  beginCountdown(3);
});

function bestFor(m) {
  if (m === 'daily') return store.best.daily[todayKey()] || 0;
  return store.best[m] || 0;
}

function pauseGame() {
  if (screen !== 'play' && screen !== 'countdown') return;
  screen = 'pause';
  const M = ensureMissions();
  $('#pauseMissions').innerHTML = `<div class="mini-h">📋 今日のミッション</div>${missionRows(M, runSummary(game))}`;
  showOverlay('pause');
}

$('#btnPause').addEventListener('click', () => {
  sound.play('click');
  pauseGame();
});
$('#btnResume').addEventListener('click', () => {
  sound.play('click');
  beginCountdown(2);
});
$('#btnRestart').addEventListener('click', () => {
  sound.play('click');
  startGame(modeId);
});
$('#btnQuit').addEventListener('click', () => {
  sound.play('click');
  toTitle();
});

function toTitle() {
  game = null;
  challenge = null;
  sound.tempo = 1;
  sound.key = 0;
  sound.tension = false;
  newDemo();
  go('title');
}

// ---------- デモ ----------
function newDemo() {
  const rows = calcRows();
  demo = new Game({ mode: 'normal', rows, demo: true, onEvent: (t, d) => onEvent(demo, t, d) });
  demo.beforeStep = aiThink;
  demo.state = 'playing';
  demoDeadT = 0;
  renderer.reset();
  setStageLook(0);
  layout();
}

// ---------- 演出 ----------
function onEvent(g, type, d) {
  const live = !g.demo;
  const R = renderer;
  const H = g.body[0];
  const hx = H.x + 0.5;
  const hy = H.y + 0.5;
  const at = (o) => ({ x: Math.max(0, Math.min(g.cols - 1, o.x)) + 0.5, y: Math.max(0, Math.min(g.rows - 1, o.y)) + 0.5 });
  switch (type) {
    case 'score': {
      if (!d.pts) break;
      const p = at(d);
      R.floater(p.x, p.y - 0.4, `+${d.pts}`, { size: d.pts >= 100 ? 0.72 : 0.52 });
      if (d.label) R.floater(p.x, p.y - 1.1, d.label, { color: '#FFE14D', size: 0.56 });
      break;
    }
    case 'item': {
      const p = at(d);
      R.burst(p.x, p.y, { n: 8, colors: ['#FFFFFF', '#FFE6A8', '#FFB4C8'], speed: 4, life: 0.45, size: 0.09, gravity: 4 });
      if (!live) break;
      switch (d.type) {
        case 'food':
          sound.play('eat', g.combo);
          break;
        case 'curry':
          sound.play('eat', g.combo);
          R.floater(p.x, p.y - 1.6, 'ホカホカ!', { color: '#FFB020', size: 0.5 });
          break;
        case 'spicy':
          sound.play('spicy');
          banner('🌶️ 辛ッ!!<small>8秒間スコア2倍</small>', 'warn', 1);
          R.burst(p.x, p.y, { n: 18, colors: ['#FF5A1F', '#FFB020', '#FF2D2D'], speed: 5, life: 0.6, size: 0.12, gravity: -3 });
          vibe(30);
          break;
        case 'pill':
          sound.play('pill');
          R.burst(p.x, p.y, { n: 12, type: 'star', colors: ['#BDF3FF', '#FFFFFF'], speed: 3, life: 0.6, size: 0.12, gravity: 0 });
          break;
        case 'star':
          sound.play('star');
          banner('⭐ むてき!<small>うんこも岩もこわせる</small>', 'gold');
          break;
        case 'paper':
          sound.play('clean');
          break;
        case 'mushroom':
          sound.play('mushroom');
          banner('🍄 あべこべ!!<small>操作が逆に</small>', 'warn');
          vibe(30);
          break;
        case 'gbanana':
          sound.play('coin');
          R.floater(p.x, p.y - 1.6, '次のうんこが金色に!', { color: '#FFD84A', size: 0.44, life: 1.4 });
          break;
        case 'coin':
          sound.play('coin');
          R.burst(p.x, p.y, { n: 14, type: 'star', colors: ['#FFE14D', '#FFFFFF'], speed: 4, life: 0.6, size: 0.13, gravity: 0 });
          vibe(20);
          break;
        case 'imo':
          sound.play('eat', 2);
          R.burst(p.x, p.y, { n: 8, type: 'cloud', colors: ['#D9C2FF', '#C9A0FF'], speed: 1.5, life: 0.8, size: 0.22, gravity: -0.8, grow: 0.3 });
          break;
        case 'feast':
          sound.play('eat', g.combo + 2);
          break;
        default:
          break;
      }
      if (d.type === 'star') cast('star', true);
      if (d.type === 'mushroom') cast('mushroom', true);
      break;
    }
    case 'combo':
      R.floater(d.x + 0.5, d.y - 1.6, `${d.n}コンボ!`, { color: '#FF6FA5', size: 0.48 + Math.min(d.n, 8) * 0.03 });
      if (live) {
        sound.play('combo', d.n);
        if (d.n === 5 || d.n === 10) cast('combo');
      }
      break;
    case 'levelup':
      if (live) {
        R.floater(hx, hy - 1.6, `Lv.${d.level} スピードアップ!`, { color: '#8CF0FF', stroke: '#2B6A8A', size: 0.5, life: 1.3 });
        sound.play('levelup');
        if (Math.random() < 0.4) cast('levelup');
      }
      break;
    case 'stage': {
      const st = STAGES[d.stage];
      setStageLook(d.stage);
      if (live) {
        banner(`${st.emoji} ステージ${d.stage + 1}<small>「${st.name}」</small>`, 'good');
        sound.play('stage');
        sound.key = STAGE_KEYS[d.stage] || 0;
        cast('stage', true);
      }
      break;
    }
    case 'jump': {
      R.burst(d.x + 0.5, d.y + 0.5, { n: 10, type: 'cloud', colors: ['#C8D67A', '#B5C76A', '#DDE6A0'], speed: 2, life: 0.9, size: 0.28, gravity: -0.6, grow: 0.35 });
      R.floater(d.x + 0.5, d.y - 0.2, 'ぶっ!', { color: '#D5E08A', size: 0.5 });
      R.floater(d.hx + 0.5, d.hy - 1.3, 'ジャンプ!', { color: '#fff', stroke: '#6B8E23', size: 0.46, life: 0.8 });
      if (live) {
        sound.play('jump');
        vibe(25);
        if (Math.random() < 0.4) cast('jump');
      }
      break;
    }
    case 'fartFail':
      if (live && g.air <= 0) {
        R.floater(hx, hy - 1, 'おならが出ない…', { color: '#EEE', size: 0.42 });
        sound.play('fartFail');
        el.fartBtn.classList.remove('nope');
        void el.fartBtn.offsetWidth;
        el.fartBtn.classList.add('nope');
      }
      break;
    case 'land':
      R.burst(d.x + 0.5, d.y + 0.8, { n: 6, colors: ['#E8DCC0', '#FFFFFF'], speed: 2.5, life: 0.35, size: 0.08, gravity: 3 });
      if (live) sound.play('land');
      break;
    case 'dodge':
      R.burst(d.x + 0.5, d.y + 0.5, { n: 14, type: 'star', colors: ['#7CF0C0', '#FFFFFF', '#FFE14D'], speed: 4, life: 0.6, size: 0.13, gravity: 0 });
      if (live) {
        sound.play('dodge');
        vibe(30);
        cast('dodge', true);
      }
      break;
    case 'rivalWarn':
      if (live) {
        if (!rivalWarnedOnce) banner('😈 ライバル接近!!<small>赤い矢印が進む向き</small>', 'warn');
        else banner('😈 ライバル接近!!', 'warn');
        rivalWarnedOnce = true;
        sound.play('rivalWarn');
        vibe([40, 60, 40]);
        cast('rivalWarn', true);
      }
      break;
    case 'rivalSpawn':
      R.burst(d.x + 0.5, d.y + 0.5, { n: 14, type: 'cloud', colors: ['#9B6BDF', '#6E4699', '#C9A0FF'], speed: 2.5, life: 0.8, size: 0.3, gravity: -0.5, grow: 0.3 });
      if (live) {
        sound.play('rivalSpawn');
        cast('rivalSpawn');
      }
      break;
    case 'rivalEat':
      R.burst(d.x + 0.5, d.y + 0.5, { n: 6, colors: ['#C9A0FF', '#FFFFFF'], speed: 3, life: 0.4, size: 0.09, gravity: 3 });
      R.floater(d.x + 0.5, d.y - 0.4, 'よこどり!', { color: '#E2C7FF', stroke: '#3B1F5C', size: 0.4 });
      if (live) sound.play('rivalEat');
      break;
    case 'rivalPoop':
      R.burst(d.x + 0.5, d.y + 0.5, { n: 8, colors: ['#6E4699', '#9168BF'], speed: 3.5, life: 0.5, size: 0.1, gravity: 7 });
      R.floater(d.x + 0.5, d.y - 0.6, 'ブリッ', { color: '#C9A0FF', stroke: '#3B1F5C', size: 0.42 });
      if (live) {
        sound.play('rivalPoop');
        if (Math.random() < 0.5) cast('rivalPoop');
      }
      break;
    case 'rivalDie': {
      for (const c of d.cells) {
        R.burst(c.x + 0.5, c.y + 0.5, { n: 5, type: 'cloud', colors: ['#9B6BDF', '#C9A0FF'], speed: 2, life: 0.7, size: 0.25, gravity: -0.5, grow: 0.3 });
      }
      R.burst(d.x + 0.5, d.y + 0.5, { n: 26, type: 'star', colors: ['#FFE14D', '#FFFFFF', '#C9A0FF'], speed: 7, life: 0.9, size: 0.15, gravity: 0 });
      R.shake(8);
      R.doFlash('#FFFFFF', 0.5);
      if (live) {
        const msg = {
          poop: ['🎯 うんこ撃破!!', 'ごちそう出現', 'gold', 'rivalKillPoop'],
          body: ['🚧 通せんぼ!!', 'ごちそう出現', 'good', 'rivalKillBody'],
          star: ['⭐ スター撃破!!', 'ごちそう出現', 'gold', 'rivalKill'],
          self: ['😈 ライバル自滅!', 'ごちそう出現', 'good', 'rivalKill'],
        }[d.by];
        banner(`${msg[0]}<small>${msg[1]}</small>`, msg[2], 3);
        sound.play('rivalKill');
        vibe([60, 40, 120]);
        cast(msg[3], true);
      }
      break;
    }
    case 'rivalLeave':
      for (const c of d.cells) R.burst(c.x + 0.5, c.y + 0.5, { n: 4, type: 'cloud', colors: ['#FFFFFF', '#E2C7FF'], speed: 1.5, life: 0.7, size: 0.25, gravity: -0.5, grow: 0.3 });
      if (live) {
        toast('😈 ライバルは帰っていった…');
        sound.play('rivalLeave');
        cast('rivalLeave');
      }
      break;
    case 'growl':
      R.floater(hx, hy - 1, d.level >= 75 ? 'ギュルルル…' : 'ゴロゴロ…', { color: '#E8C9A8', size: 0.46, life: 1.3, vy: -0.8 });
      if (live) {
        sound.play('growl');
        vibe(20);
      }
      break;
    case 'canPoop':
      if (live) {
        sound.play('canPoop');
        R.floater(hx, hy - 1.2, 'うんこ出せるよ!', { color: '#fff', stroke: '#8B5A2B', size: 0.46, life: 1.2 });
        el.poopBtn.classList.remove('nope');
      }
      break;
    case 'holdStart':
      if (live) {
        banner('限界!!<small>ギリギリで出すと2倍</small>', 'warn', 3);
        sound.play('holdStart');
        vibe([60, 40, 60]);
        cast('hold', true);
      }
      R.floater(hx, hy - 1.2, 'もれるっ!!', { color: '#FFB4C8', size: 0.55, life: 1.2 });
      break;
    case 'poop': {
      const p = at(d);
      R.burst(p.x, p.y, { n: d.forced ? 30 : 10 + d.tier.tiles * 4, colors: ['#8B5A2B', '#A8723C', '#6E4422'], speed: d.forced ? 7 : 4.5, life: 0.6, size: 0.12, gravity: 8 });
      const txt = d.forced ? 'ブリブリブリブリ!!!' : d.tier.onoma;
      R.floater(p.x, p.y - 1.2, txt, { color: '#C98B4E', stroke: '#fff', size: d.forced ? 0.78 : 0.52 + d.tier.tiles * 0.07, life: 1.1 });
      if (d.forced) {
        R.burst(p.x, p.y, { n: 10, type: 'cloud', colors: ['#B5C76A', '#9FB55A'], speed: 1.5, life: 1, size: 0.35, gravity: -1, grow: 0.4 });
        R.shake(9);
        R.doFlash('#8B5A2B', 0.35);
        R.floater(hx, hy - 1.4, 'はずかしい…', { color: '#FFB4C8', size: 0.5, life: 1.6 });
      } else {
        R.shake(1.5 + d.tier.tiles);
        R.floater(hx, hy - 1.4, pick(['ふぅ…', 'スッキリ!', 'ほっ…', 'でたー!']), { color: '#fff', stroke: '#4FA9DD', size: 0.44, life: 1.2 });
      }
      if (d.golden) R.burst(p.x, p.y, { n: 20, type: 'star', colors: ['#FFE14D', '#FFFFFF'], speed: 5, life: 0.8, size: 0.14, gravity: 0 });
      if (live) {
        if (d.forced) {
          sound.play('forced');
          banner('もらした…<small>うんこ飛び散り</small>', 'warn', 3);
          vibe([120, 60, 200]);
          cast('forced', true);
        } else if (d.golden) {
          sound.play('golden');
          banner('🌟 金のうんこ!<small>8秒後にコインに</small>', 'gold');
          vibe(40);
          cast('golden', true);
        } else {
          sound.play('poop', POOP_TIERS.indexOf(d.tier));
          vibe(15 + 10 * d.tier.tiles);
          if (d.holdT >= 0.5) R.floater(p.x, p.y - 2, `ガマン +${Math.floor(d.holdT * 40)}`, { color: '#FFE14D', size: 0.46, life: 1.2 });
          if (!d.clutch) cast(`poop${POOP_TIERS.indexOf(d.tier)}`);
        }
        if (d.clutch) clutchFx(p);
      }
      break;
    }
    case 'poopFail':
      R.floater(hx, hy - 1, 'まだ出ない…', { color: '#EEE', size: 0.44 });
      if (live) {
        sound.play('fail');
        el.poopBtn.classList.remove('nope');
        void el.poopBtn.offsetWidth;
        el.poopBtn.classList.add('nope');
      }
      break;
    case 'toilet':
      R.burst(d.x + 0.5, d.y + 0.5, { n: 26, colors: ['#4FD8FF', '#BDF3FF', '#FFFFFF'], speed: 6, life: 0.8, size: 0.12, gravity: 7 });
      R.burst(d.x + 0.5, d.y + 0.5, { n: 10, type: 'star', colors: ['#FFFFFF', '#FFF59D'], speed: 3, life: 0.8, size: 0.14, gravity: 0 });
      if (live) {
        sound.play('flush');
        R.floater(d.x + 0.5, d.y - 1.8, 'スッキリ!🚽', { color: '#fff', stroke: '#2B8ACB', size: 0.56, life: 1.3 });
        if (d.mess) R.floater(d.x + 0.5, d.y - 2.6, `うんこ${Math.round(d.mess / 15)}個ボーナス +${d.mess}`, { color: '#BDF3FF', size: 0.4, life: 1.5 });
        vibe(40);
        if (d.clutch) clutchFx({ x: d.x + 0.5, y: d.y + 0.5 });
        else cast('toilet');
      }
      break;
    case 'toiletEarly':
      R.floater(d.x + 0.5, d.y - 0.5, 'まだ出ないよ', { color: '#BDF3FF', size: 0.42 });
      break;
    case 'toiletSpawn':
      R.burst(d.x + 0.5, d.y + 0.5, { n: 12, type: 'star', colors: ['#BDF3FF', '#FFFFFF'], speed: 3, life: 0.6, size: 0.12, gravity: 0 });
      if (live) {
        sound.play('pinpon');
        R.floater(d.x + 0.5, d.y - 0.6, 'トイレ出現!', { color: '#fff', stroke: '#2B8ACB', size: 0.44, life: 1.4 });
      }
      break;
    case 'toiletGone':
      R.burst(d.x + 0.5, d.y + 0.5, { n: 8, colors: ['#FFFFFF'], speed: 2, life: 0.5, size: 0.1, gravity: 0 });
      break;
    case 'crash':
      R.burst(d.x + 0.5, d.y + 0.5, { n: 16, colors: d.rock ? ['#9A9A9A', '#777'] : ['#8B5A2B', '#A8723C'], speed: 6, life: 0.5, size: 0.12, gravity: 6 });
      R.shake(4);
      if (live) sound.play('crash');
      break;
    case 'clean':
    case 'beetleTake':
      R.burst(d.x + 0.5, d.y + 0.5, { n: 10, type: 'star', colors: ['#FFFFFF', '#E0F7FF'], speed: 3, life: 0.6, size: 0.12, gravity: 0 });
      if (type === 'beetleTake') {
        R.floater(d.x + 0.5, d.y - 0.4, 'ころころ～', { color: '#fff', stroke: '#7A5233', size: 0.42 });
        if (live) sound.play('beetle');
      }
      break;
    case 'wash':
      R.burst(d.x + 0.5, d.y + 0.5, { n: 10, colors: ['#7FC8FF', '#C7E8FF'], speed: 4, life: 0.5, size: 0.1, gravity: 6 });
      break;
    case 'rainEnd':
      if (live && d.n) toast(`🌧️ うんこが${d.n}個ながされた！`);
      break;
    case 'event':
      if (live) {
        const m = {
          rain: ['🌧️ 大雨!', 'うんこが流されるかも'],
          beetle: ['🪲 フンコロガシ!', 'うんこを運んでくれるよ'],
          lunch: ['🍱 給食タイム!', 'エサがいっぱい。食べすぎ注意…'],
        }[d.type];
        banner(`${m[0]}<small>${m[1]}</small>`, 'good', 1);
        sound.play(d.type === 'rain' ? 'rain' : 'event');
        if (d.type === 'rain') sound.play('event');
        cast(d.type, true);
      }
      break;
    case 'eatFly':
      R.burst(d.x + 0.5, d.y + 0.5, { n: 6, colors: ['#555', '#9AD'], speed: 3, life: 0.35, size: 0.07, gravity: 0 });
      if (live) sound.play('fly');
      break;
    case 'coinify':
      R.burst(d.x + 0.5, d.y + 0.5, { n: 16, type: 'star', colors: ['#FFE14D', '#FFFFFF'], speed: 4, life: 0.7, size: 0.13, gravity: 0 });
      R.floater(d.x + 0.5, d.y - 0.5, 'コインになった!', { color: '#FFE14D', size: 0.44 });
      if (live) sound.play('coin');
      break;
    case 'expire':
      R.burst(d.x + 0.5, d.y + 0.5, { n: 6, colors: ['#FFFFFF'], speed: 2, life: 0.4, size: 0.1, gravity: 0 });
      break;
    case 'fart':
      if (!d) break;
      R.burst(d.x + 0.5, d.y + 0.5, { n: 7, type: 'cloud', colors: ['#C8D67A', '#B5C76A'], speed: 1.2, life: 0.9, size: 0.25, gravity: -0.6, grow: 0.3 });
      R.floater(d.x + 0.5, d.y - 0.3, 'ぷぅ～', { color: '#D5E08A', size: 0.42 });
      if (live) sound.play('fart');
      break;
    case 'nearMiss':
      if (live && nearMsgT <= 0) {
        R.floater(hx + 0.4, hy - 0.8, 'ニアミス!', { color: '#7CF0C0', size: 0.38, life: 0.6 });
        nearMsgT = 0.9;
        sound.play('near');
        if (Math.random() < 0.15) cast('near');
      }
      break;
    case 'fxEnd':
      if (live && d.key === 'confuse') R.floater(hx, hy - 1, 'もとにもどった', { color: '#fff', size: 0.4 });
      break;
    case 'die': {
      const p = at(d);
      R.burst(p.x, p.y, { n: 22, type: 'star', colors: ['#FFE14D', '#FFFFFF', '#FF8A3D'], speed: 6, life: 0.8, size: 0.15, gravity: 0 });
      R.shake(10);
      R.doFlash('#FFFFFF', 0.7);
      const cry = d.cause === 'poop' || d.cause === 'rpoop' ? 'くさっ!!' : d.cause === 'rival' ? 'がぶっ!!' : 'いたっ!!';
      R.floater(hx, hy - 1.2, cry, { color: '#fff', stroke: '#E0243A', size: 0.7, life: 1.4 });
      if (live) {
        sound.play('die');
        vibe([200]);
        cast('death', true);
        screen = 'dead';
        deadT = 0;
        sound.tempo = 1;
        sound.tension = false;
      } else {
        demoDeadT = 0.001;
      }
      break;
    }
    default:
      break;
  }
}

function clutchFx(p) {
  renderer.burst(p.x, p.y, { n: 24, type: 'star', colors: ['#FF6FA5', '#FFE14D', '#FFFFFF'], speed: 6, life: 0.8, size: 0.15, gravity: 0 });
  renderer.doFlash('#FFF6B0', 0.45);
  banner('😱 ギリギリセーフ!!<small>得点2倍</small>', 'gold', 3);
  sound.play('clutch');
  vibe([30, 30, 80]);
  cast('clutch', true);
}

// ---------- 称号 ----------
function mergedTotals() {
  const T = { ...store.totals };
  if (!game) return T;
  const s = game.stats;
  for (const k of TOTAL_KEYS) T[k] = (T[k] || 0) + (s[k] || 0);
  return T;
}

// 新しくとれた称号を返す。sOverride を渡すとプレイ外（ショップなど）で判定
function checkAchievements(final, sOverride = null) {
  let s;
  let T;
  if (sOverride) {
    s = sOverride;
    T = store.totals;
  } else {
    if (!game) return [];
    s = runSummary(game);
    T = final ? store.totals : mergedTotals();
  }
  const got = [];
  for (const a of ACHIEVEMENTS) {
    if (store.achievements[a.id]) continue;
    let ok = false;
    try {
      ok = a.test(s, T);
    } catch (e) {
      ok = false;
    }
    if (!ok) continue;
    store.achievements[a.id] = Date.now();
    got.push(a);
    if (!sOverride) runNewAch.push(a);
    saveStore(store);
    if (!final) {
      toast(`🏆 称号ゲット！「${a.name}」`);
      sound.play('unlock');
    }
    const sk = SKINS.find((k) => k.unlock === a.id);
    if (sk && !final) toast(`🎨 新しいヘビ「${sk.name}」が使えるように！`);
  }
  return got;
}

// ---------- 結果 ----------
function finishRun() {
  const g = game;
  const s = g.stats;
  const score = g.score;
  const T = store.totals;
  T.plays++;
  for (const k of TOTAL_KEYS) T[k] = (T[k] || 0) + (s[k] || 0);
  T.score += score;
  // ベスト（よその日のデイリー挑戦状は記録しない）
  let prevBest;
  if (g.modeId === 'daily') {
    const k = todayKey();
    prevBest = store.best.daily[k] || 0;
    if (g.seed === todaySeed()) {
      if (score > prevBest) store.best.daily[k] = score;
    } else {
      prevBest = Infinity;
    }
    const keys = Object.keys(store.best.daily).sort();
    while (keys.length > 30) delete store.best.daily[keys.shift()];
  } else {
    prevBest = store.best[g.modeId] || 0;
    if (score > prevBest) store.best[g.modeId] = score;
  }
  const isRecord = score > prevBest && score > 0;
  // 挑戦状
  let chal = null;
  if (challenge) {
    const won = score > challenge.score;
    chal = { target: challenge.score, won, diff: challenge.score - score + 1 };
    if (won) T.challengeWins++;
  }
  // ミッション
  const M = ensureMissions();
  const sum = runSummary(g);
  const missionsDone = [];
  let missionCoins = 0;
  let allClear = false;
  M.list.forEach((m, i) => {
    M.prog[i] = missionProgress(m, M.prog[i], sum);
    if (!M.done[i] && M.prog[i] >= m.goal) {
      M.done[i] = true;
      missionCoins += m.reward;
      missionsDone.push(m);
    }
  });
  if (!M.bonus && M.done.every(Boolean)) {
    M.bonus = true;
    missionCoins += ALL_CLEAR_BONUS;
    T.missionDays++;
    allClear = true;
  }
  // うんコイン
  const coins = { base: Math.floor(score / 40), items: s.coins * 20, missions: missionCoins };
  coins.total = coins.base + coins.items + coins.missions;
  store.wallet += coins.total;
  T.earned += coins.total;
  checkAchievements(true);
  saveStore(store);
  lastResult = {
    mode: g.modeId, seed: g.seed, rows: g.rows, stage: g.stage, score, stats: { ...s }, cause: g.deathCause,
    rank: rankFor(score), ptitle: playTitle(s), best: Math.max(prevBest === Infinity ? 0 : prevBest, score), isRecord,
    newAch: runNewAch.slice(), msg: pick(DEATH_MSG[g.deathCause] || ['おしまい']),
    coins, wallet: store.wallet, missionsDone, allClear, chal,
  };
  renderResult(lastResult);
  screen = 'result';
  resultAt = performance.now();
  showOverlay('result');
  const party = isRecord || (chal && chal.won);
  if (party) {
    sound.play('record');
    for (let i = 0; i < 4; i++) {
      setTimeout(() => {
        renderer.burst(Math.random() * g.cols, -0.5, { n: 18, colors: ['#FF6FA5', '#FFE14D', '#7CCBF5', '#7DCB55'], speed: 6, life: 1.6, size: 0.14, gravity: 7, angle: Math.PI / 2, spread: 1.6 });
      }, i * 180);
    }
  } else if (runNewAch.length || missionsDone.length) {
    sound.play('unlock');
  } else if (coins.total > 0) {
    sound.play('coin');
  }
  prepareCard(g, lastResult);
}

function renderResult(r) {
  const s = r.stats;
  const causeEmoji = { poop: '💩', rpoop: '💩', wall: '🧱', self: '🐍', rock: '🪨', rival: '😈' }[r.cause] || '💥';
  const stat = (e, v, k) => `<div class="stat"><div class="se">${e}</div><div class="sv">${v}</div><div class="sk">${k}</div></div>`;
  const ach = r.newAch.length
    ? `<div class="new-achv"><b>🏆 新しい称号！</b>${r.newAch.map((a) => {
      const sk = SKINS.find((k) => k.unlock === a.id);
      return `<div>${a.icon} ${esc(a.name)}${sk ? ` <small>（ヘビ「${esc(sk.name)}」解放）</small>` : ''}</div>`;
    }).join('')}</div>`
    : '';
  const st = STAGES[r.stage] || STAGES[0];
  const modeLine = r.mode === 'daily' ? `☀️ ${seedLabel(r.seed)}のデイリー` : `${MODES[r.mode].icon} ${MODES[r.mode].name}モード`;
  let chal = '';
  if (r.chal) {
    chal = r.chal.won
      ? `<div class="chal win">⚔️ 挑戦状 <b>WIN!</b> <small>目標 ${r.chal.target}点をこえた！</small></div>`
      : `<div class="chal lose">⚔️ 挑戦状 <b>あと${r.chal.diff}点</b> <small>目標 ${r.chal.target}点</small></div>`;
  }
  const c = r.coins;
  const parts = [`スコア +${c.base}`];
  if (c.items) parts.push(`コイン +${c.items}`);
  if (c.missions) parts.push(`ミッション +${c.missions}`);
  const missions = r.missionsDone.length || r.allClear
    ? `<div class="res-missions">${r.missionsDone.map((m) => `<div>📋 ${esc(missionText(m))} <b>🪙+${m.reward}</b></div>`).join('')}${r.allClear ? `<div class="all">🎉 今日のミッション全部クリア！ <b>🪙+${ALL_CLEAR_BONUS}</b></div>` : ''}</div>`
    : '';
  $('#resultPanel').innerHTML = `
    <div class="cause"><span class="cause-e">${causeEmoji}</span> ${esc(r.msg)}</div>
    <div class="best">${modeLine} ・ ${st.emoji}${esc(st.name)}まで到達</div>
    <div class="score">${r.score}<small>点</small></div>
    ${r.isRecord ? '<div><span class="record">🎉 NEW RECORD!</span></div>' : `<div class="best">ベスト ${r.best}点</div>`}
    ${chal}
    <div class="rank"><small>ランク</small><span class="re">${r.rank.emoji}</span> ${esc(r.rank.name)}</div>
    ${r.ptitle ? `<div class="ptitle">今回の称号：${esc(r.ptitle)}</div>` : ''}
    <button class="btn big primary" id="btnRetry">↻ もう一回</button>
    <div class="share-row">
      <button class="btn x" id="btnShareX">𝕏 ポスト</button>
      <button class="btn line" id="btnShareLine">LINE</button>
      <button class="btn img" id="btnShareImg">📸 画像</button>
    </div>
    <button class="btn duel" id="btnDuel">⚔️ 友だちに挑戦状を送る</button>
    <div class="coin-box"><div class="cb-main">🪙 +${c.total} うんコイン</div><div class="cb-sub">${parts.join(' ／ ')}　所持 🪙${r.wallet}</div></div>
    ${missions}
    <div class="stats">
      ${stat('🍎', s.foods, '食べた')}
      ${stat('💩', s.poops, 'うんこ')}
      ${stat('🚽', s.toilets, 'トイレ')}
      ${stat('😳', s.forced, 'おもらし')}
      ${stat('🐍', s.maxLen, '最長')}
      ${stat('🔥', s.maxCombo, 'コンボ')}
      ${stat('😈', s.rivals, 'ライバル撃破')}
      ${stat('💨', s.dodges, 'よけた')}
      ${stat('😱', s.clutch, 'ギリギリ')}
      ${stat('😎', s.nearMiss, 'ニアミス')}
      ${stat('🪰', s.flies, 'ハエ')}
      ${stat('🍠', s.jumps, 'ジャンプ')}
    </div>
    ${ach}
    <button class="btn ghost" id="btnToTitle">タイトルへ</button>
  `;
  $('#btnRetry').addEventListener('click', () => {
    sound.play('click');
    startGame(modeId);
  });
  $('#btnToTitle').addEventListener('click', () => {
    sound.play('click');
    toTitle();
  });
  $('#btnShareX').addEventListener('click', shareX);
  $('#btnShareLine').addEventListener('click', shareLine);
  $('#btnShareImg').addEventListener('click', shareImage);
  $('#btnDuel').addEventListener('click', sendChallenge);
}

// ---------- シェア ----------
function siteUrl() {
  return location.origin + location.pathname.replace(/index\.html$/, '');
}

function shareText(r) {
  const lines = [];
  if (r.mode === 'daily') lines.push(r.seed === todaySeed() ? `☀️今日のうんこスネーク(${todayLabel()})` : `☀️${seedLabel(r.seed)}のデイリー`);
  else if (r.mode === 'hard') lines.push('🔥げきむずモード');
  lines.push(`💩うんこスネークで${r.score}点！`);
  lines.push(`ランク「${r.rank.name}」${r.ptitle ? `／${r.ptitle}` : ''}`);
  const st = STAGES[r.stage] || STAGES[0];
  const extra = [`💩×${r.stats.poops}`, `🚽×${r.stats.toilets}`, `🐍最長${r.stats.maxLen}`];
  if (r.stats.rivals) extra.push(`😈撃破×${r.stats.rivals}`);
  lines.push(`${extra.join(' ')} ${st.emoji}${st.name}まで`);
  lines.push('この点数、こえられる？⚔️');
  lines.push('#うんこスネーク');
  return lines.join('\n');
}

// シェアするURLはそのまま「挑戦状」になる
function shareUrl(r) {
  return r && r.score > 0 ? challengeUrl(r) : siteUrl();
}

function shareX() {
  if (!lastResult) return;
  sound.play('click');
  const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText(lastResult))}&url=${encodeURIComponent(shareUrl(lastResult))}`;
  window.open(url, '_blank', 'noopener');
}

function shareLine() {
  if (!lastResult) return;
  sound.play('click');
  const url = `https://line.me/R/share?text=${encodeURIComponent(`${shareText(lastResult)}\n${shareUrl(lastResult)}`)}`;
  window.open(url, '_blank', 'noopener');
}

async function sendChallenge() {
  const r = lastResult;
  if (!r) return;
  sound.play('click');
  if (r.score <= 0) {
    toast('0点では挑戦状は送れない…');
    return;
  }
  const url = challengeUrl(r);
  const text = `⚔️うんこスネークの挑戦状！\n${MODES[r.mode].name}モード（同じスタート）で${r.score}点。\nこの点数、こえられる？ #うんこスネーク`;
  if (navigator.share) {
    try {
      await navigator.share({ text, url });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    toast('📋 挑戦状のリンクをコピーしました！');
    return;
  } catch (e) {
    /* コピーできないときはXで */
  }
  window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank', 'noopener');
}

async function shareImage() {
  if (!lastResult) return;
  sound.play('click');
  if (!cardBlob) {
    toast('画像を作っています…');
    return;
  }
  const file = new File([cardBlob], `unko-snake-${lastResult.score}.png`, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: `${shareText(lastResult)}\n${shareUrl(lastResult)}` });
    } catch (e) {
      /* キャンセル */
    }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(cardBlob);
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('画像を保存しました');
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

async function prepareCard(g, r) {
  const token = ++cardToken;
  try {
    if (document.fonts && document.fonts.load) {
      await Promise.race([document.fonts.load(`900 80px "M PLUS Rounded 1c"`), new Promise((res) => setTimeout(res, 800))]);
    }
    const W = 1080;
    const H = 1350;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const c = cv.getContext('2d');
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#FFF1DA');
    bg.addColorStop(1, '#FFE3B8');
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < 40; i++) {
      c.beginPath();
      c.arc((i * 277) % W, (i * 491) % H, 10 + (i % 5) * 6, 0, Math.PI * 2);
      c.fill();
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    const stroked = (text, x, y, size, fill, stroke = '#fff', lw = 0.22) => {
      c.font = `900 ${size}px ${FONT}`;
      c.lineWidth = size * lw;
      c.strokeStyle = stroke;
      c.strokeText(text, x, y);
      c.fillStyle = fill;
      c.fillText(text, x, y);
    };
    c.font = `900 88px ${FONT}`;
    const w1 = c.measureText('うんこ').width;
    const w2 = c.measureText('スネーク').width;
    const tx = (W - w1 - w2 - 16) / 2;
    stroked('うんこ', tx + w1 / 2, 88, 88, '#8B5A2B');
    stroked('スネーク', tx + w1 + 16 + w2 / 2, 88, 88, '#4E9A33');

    // 盤面
    const bc = document.createElement('canvas');
    const br = new Renderer(bc);
    br.setGrid(g.cols, g.rows);
    const cell = Math.floor(Math.min(860 / g.cols, 740 / g.rows));
    br.fit(cell * g.cols, cell * g.rows, 1);
    br.setPoopStyle(currentPoopStyle());
    br.draw(g, { now: 1.5, skin: currentSkin(), deadT: 5, card: true, hat: currentHat() });
    const bx = (W - br.W) / 2;
    const by = 162;
    c.fillStyle = '#fff';
    roundRect(c, bx - 14, by - 14, br.W + 28, br.H + 28, 34);
    c.fill();
    c.save();
    roundRect(c, bx, by, br.W, br.H, 22);
    c.clip();
    c.drawImage(bc, bx, by);
    c.restore();

    const y0 = by + br.H + 30;
    c.fillStyle = '#4A2C17';
    c.font = `800 32px ${FONT}`;
    const st = STAGES[r.stage] || STAGES[0];
    c.fillText(`${r.mode === 'daily' ? `☀️ ${seedLabel(r.seed)}のデイリー` : `${MODES[r.mode].name}モード`} ・ ${st.emoji}${st.name}まで到達`, W / 2, y0 + 20);
    stroked(`${r.score}点`, W / 2, y0 + 96, 108, '#FF8A3D', '#fff', 0.16);
    c.font = `900 42px ${FONT}`;
    c.fillStyle = '#4A2C17';
    c.fillText(`ランク「${r.rank.name}」`, W / 2, y0 + 180);
    c.font = `800 28px ${FONT}`;
    c.fillStyle = '#7A5233';
    const parts = [`💩×${r.stats.poops}`, `🚽×${r.stats.toilets}`, `🐍最長${r.stats.maxLen}`];
    parts.push(r.stats.rivals ? `😈撃破×${r.stats.rivals}` : `🔥${r.stats.maxCombo}コンボ`);
    c.fillText(parts.join('  '), W / 2, y0 + 232);
    c.font = `800 26px ${FONT}`;
    c.fillStyle = '#B08560';
    c.fillText(`▶ ${siteUrl().replace(/^https?:\/\//, '').replace(/\/$/, '')}`, W / 2, H - 116);
    c.fillStyle = '#4A2C17';
    roundRect(c, W / 2 - 330, H - 82, 660, 56, 28);
    c.fill();
    c.fillStyle = '#fff';
    c.font = `800 28px ${FONT}`;
    c.fillText('食えば食うほど、逃げ場がなくなる。', W / 2, H - 54);
    const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
    if (token === cardToken) cardBlob = blob;
  } catch (e) {
    if (token === cardToken) cardBlob = null;
  }
}

// ---------- メニュー画面 ----------
function refreshTitle() {
  const got = ACHIEVEMENTS.filter((a) => store.achievements[a.id]).length;
  $('#achvCount').textContent = `${got}/${ACHIEVEMENTS.length}`;
  const M = ensureMissions();
  $('#missionCount').textContent = `${M.done.filter(Boolean).length}/${M.list.length}`;
  $('#titleWallet').textContent = `🪙 ${store.wallet} うんコイン`;
  const b = store.best;
  const parts = [];
  if (b.normal) parts.push(`ふつう ${b.normal}`);
  if (b.easy) parts.push(`やさしい ${b.easy}`);
  if (b.hard) parts.push(`げきむず ${b.hard}`);
  const dk = b.daily[todayKey()];
  if (dk) parts.push(`今日のデイリー ${dk}`);
  $('#titleBest').textContent = parts.length ? `🏅 ベスト：${parts.join(' ／ ')}` : '';
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  $('#installHint').style.display = standalone ? 'none' : '';
}

function buildModes() {
  const list = $('#modeList');
  list.innerHTML = '';
  for (const m of ['normal', 'easy', 'hard', 'daily']) {
    const def = MODES[m];
    const best = bestFor(m);
    const btn = document.createElement('button');
    btn.className = `mode-card ${m}`;
    btn.innerHTML = `<span class="mi">${def.icon}</span><span><div class="mt">${def.name}${m === 'daily' ? ` <small>${todayLabel()}</small>` : ''}</div><div class="md">${def.desc}</div><div class="mb">${best ? `ベスト ${best}点` : 'まだ記録なし'}</div></span>`;
    btn.addEventListener('click', () => {
      sound.play('click');
      startGame(m, { challenge: null });
    });
    list.appendChild(btn);
  }
}

function buildHowto() {
  const row = (e, n, d) => `<div class="item-row"><span class="ie">${e}</span><span><div class="in">${esc(n)}</div><div class="id">${esc(d)}</div></span></div>`;
  const items = Object.values(ITEM_DEFS).map((d) => (Array.isArray(d.emoji)
    ? row(d.emoji[0], `${d.name}（${d.emoji.join('')}）`, d.desc)
    : row(d.emoji, d.name, d.desc)));
  const extra = EXTRA_HELP.map((d) => row(d.emoji, d.name, d.desc));
  $('#itemList').innerHTML = items.join('') + extra.join('');
  $('#tierList').innerHTML = POOP_TIERS.map((t) => row('💩', `${t.name}（${t.min}%〜）`, `うんこ${t.tiles}マス・${t.pts}点`)).join('')
    + row('😳', 'おもらし', 'ガマンの限界をこえると4マス＋飛び散り。得点なし')
    + row('🗺️', 'ステージ', `レベル3つごとに景色が変わる：${STAGES.map((st) => st.emoji + st.name).join(' → ')}`);
}

function buildAchv() {
  const got = ACHIEVEMENTS.filter((a) => store.achievements[a.id]).length;
  $('#achvProg').textContent = `${got}/${ACHIEVEMENTS.length}`;
  $('#achvList').innerHTML = ACHIEVEMENTS.map((a) => {
    const ok = !!store.achievements[a.id];
    return `<div class="achv ${ok ? '' : 'locked'}"><span class="ae">${a.icon}</span><span><div class="an">${ok ? esc(a.name) : '？？？'}</div><div class="ad">${esc(a.desc)}</div></span></div>`;
  }).join('');
  const T = store.totals;
  $('#totalsBox').innerHTML = `📊 これまでの記録<br>プレイ ${T.plays}回 ／ うんこ ${T.poops}回 ／ トイレ ${T.toilets}回<br>おもらし ${T.forced}回 ／ 食べた ${T.foods}個 ／ ハエ ${T.flies}匹 ／ 金のうんこ ${T.golden}個<br>ライバル撃破 ${T.rivals}回 ／ おならジャンプ ${T.jumps}回 ／ ギリギリ ${T.clutch}回<br>かせいだうんコイン 🪙${T.earned}`;
}

// ---------- きせかえ ----------
function previewRenderer(canvas, cols, rows) {
  const r = new Renderer(canvas);
  r.setGrid(cols, rows);
  r.fit(84, 56, Math.min(window.devicePixelRatio || 1, 2));
  const ctx = r.ctx;
  ctx.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
  return r;
}

function fakeSnake(body, cols, rows) {
  return {
    body, prevBody: body, dir: 'right', state: 'ready', fx: { star: 0, golden: false, shame: 0, relief: 0, confuse: 0, happy: 0 },
    gauge: 0, holding: false, mode: { wrap: false }, bulges: [], cols, rows,
  };
}

function drawSkinPreview(canvas, skin, hat = null) {
  const r = previewRenderer(canvas, 6, 4);
  r.ctx.drawImage(r.bgSprite(0), 0, 0, r.W, r.H);
  const body = [{ x: 4, y: 1 }, { x: 3, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 2 }];
  const fake = fakeSnake(body, 6, 4);
  r.drawSnake(r.ctx, fake, 1, 1.0, skin, 0, fake, { hat });
}

function drawHatPreview(canvas, hat) {
  const r = previewRenderer(canvas, 4, 3);
  r.ctx.drawImage(r.bgSprite(2), 0, 0, r.W, r.H);
  const body = [{ x: 2, y: 1 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: 0, y: 2 }];
  const fake = fakeSnake(body, 4, 3);
  r.drawSnake(r.ctx, fake, 1, 1.0, currentSkin(), 0, fake, { hat });
}

function drawPoopPreview(canvas, style) {
  const r = previewRenderer(canvas, 6, 4);
  r.ctx.drawImage(r.bgSprite(1), 0, 0, r.W, r.H);
  const sz = r.H * 0.8;
  r.ctx.save();
  r.ctx.translate((r.W - sz * 1.2) / 2, (r.H - sz * 1.2) / 2 + 2);
  drawPoopShape(r.ctx, sz, 'brown', style.pal || null);
  r.ctx.restore();
}

function shopCard({ name, status, sel, locked, price, draw, onClick }) {
  const div = document.createElement('button');
  div.className = `skin ${locked ? 'locked' : ''} ${price ? 'buy' : ''} ${sel ? 'sel' : ''}`;
  div.innerHTML = `<canvas></canvas><div class="sn">${esc(name)}</div><div class="sl">${status}</div>`;
  draw(div.querySelector('canvas'));
  div.addEventListener('click', onClick);
  return div;
}

function hideConfirm() {
  const box = $('#shopConfirm');
  box.classList.remove('show');
  box.innerHTML = '';
}

function confirmBuy(kind, item) {
  const box = $('#shopConfirm');
  if (store.wallet < item.price) {
    sound.play('fail');
    hideConfirm();
    toast(`🪙 うんコインが足りない…（あと${item.price - store.wallet}）`);
    return;
  }
  sound.play('click');
  const label = kind === 'hat' ? `${item.emoji} ${item.name}` : `💩 ${item.name}`;
  box.innerHTML = `<div>${esc(label)} を <b>🪙${item.price}</b> で買う？</div><div class="row"><button class="btn primary small" id="btnBuy">買う！</button><button class="btn small" id="btnBuyNo">やめる</button></div>`;
  box.classList.add('show');
  $('#btnBuy').addEventListener('click', () => buy(kind, item));
  $('#btnBuyNo').addEventListener('click', () => {
    sound.play('click');
    hideConfirm();
  });
  box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function buy(kind, item) {
  hideConfirm();
  const owned = kind === 'hat' ? ownsHat(item.id) : ownsPoop(item.id);
  if (owned || store.wallet < item.price) return;
  store.wallet -= item.price;
  if (kind === 'hat') {
    if (!ownsHat(item.id)) store.owned.hats.push(item.id);
    store.equip.hat = item.id;
  } else {
    if (!ownsPoop(item.id)) store.owned.poops.push(item.id);
    store.equip.poop = item.id;
    renderer.setPoopStyle(currentPoopStyle());
  }
  store.totals.buys++;
  const got = checkAchievements(true, {});
  saveStore(store);
  sound.play('buy');
  vibe(30);
  buildShop();
  toast(`🛍️ ${item.name} をゲット！`);
  for (const a of got) toast(`🏆 称号ゲット！「${a.name}」`);
}

function buildShop() {
  $('#shopWallet').textContent = `🪙 ${store.wallet}`;
  $$('#shopTabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === shopTab));
  const list = $('#skinList');
  list.innerHTML = '';
  hideConfirm();
  if (shopTab === 'snake') {
    $('#shopHint').textContent = '称号をあつめると新しいヘビが使えるよ';
    for (const sk of SKINS) {
      const ok = isSkinUnlocked(sk);
      const cond = sk.unlock ? ACHIEVEMENTS.find((a) => a.id === sk.unlock) : null;
      const sel = currentSkin().id === sk.id;
      list.appendChild(shopCard({
        name: `${ok ? '' : '🔒'}${sk.name}`,
        status: ok ? (sel ? 'つかっている' : 'タップで変更') : `称号「${esc(cond ? cond.name : '')}」`,
        sel, locked: !ok,
        draw: (cv) => drawSkinPreview(cv, sk, currentHat()),
        onClick: () => {
          if (!ok) {
            sound.play('fail');
            toast(`🔒 ${cond ? cond.desc : ''}で解放`);
            return;
          }
          sound.play('click');
          store.skin = sk.id;
          saveStore(store);
          buildShop();
        },
      }));
    }
  } else if (shopTab === 'hat') {
    $('#shopHint').textContent = 'うんコインで買えるよ（プレイ・ミッションでたまる）';
    for (const h of HATS) {
      const owned = ownsHat(h.id);
      const sel = currentHat().id === h.id;
      list.appendChild(shopCard({
        name: h.name,
        status: sel ? 'つかっている' : owned ? 'タップでつける' : `🪙 ${h.price}`,
        sel, price: !owned,
        draw: (cv) => drawHatPreview(cv, h),
        onClick: () => {
          if (!owned) {
            confirmBuy('hat', h);
            return;
          }
          sound.play('click');
          store.equip.hat = h.id;
          saveStore(store);
          buildShop();
        },
      }));
    }
  } else {
    $('#shopHint').textContent = 'うんこの色を変えられるよ';
    for (const p of POOP_STYLES) {
      const owned = ownsPoop(p.id);
      const sel = currentPoopStyle().id === p.id;
      list.appendChild(shopCard({
        name: p.name,
        status: sel ? 'つかっている' : owned ? 'タップでつかう' : `🪙 ${p.price}`,
        sel, price: !owned,
        draw: (cv) => drawPoopPreview(cv, p),
        onClick: () => {
          if (!owned) {
            confirmBuy('poop', p);
            return;
          }
          sound.play('click');
          store.equip.poop = p.id;
          renderer.setPoopStyle(currentPoopStyle());
          saveStore(store);
          buildShop();
        },
      }));
    }
  }
}

$$('#shopTabs button').forEach((b) => b.addEventListener('click', () => {
  sound.play('click');
  shopTab = b.dataset.tab;
  buildShop();
}));

function buildSettings() {
  const s = store.settings;
  $$('#setControl button').forEach((b) => b.classList.toggle('on', b.dataset.v === s.control));
  $('#setSound').classList.toggle('on', s.sound);
  $('#setBgm').classList.toggle('on', s.bgm);
  $('#setVibe').classList.toggle('on', s.vibe);
  $('#setCaster').classList.toggle('on', s.caster !== false);
  $('#rowVibe').style.display = navigator.vibrate ? '' : 'none';
}

function applyControlMode() {
  app.classList.toggle('ctl-dpad', store.settings.control === 'dpad');
  app.classList.toggle('ctl-swipe', store.settings.control !== 'dpad');
  requestAnimationFrame(layout);
}

$$('#setControl button').forEach((b) => b.addEventListener('click', () => {
  store.settings.control = b.dataset.v;
  saveStore(store);
  sound.play('click');
  applyControlMode();
  buildSettings();
  if (!game) newDemo();
}));
$('#setSound').addEventListener('click', () => {
  store.settings.sound = !store.settings.sound;
  sound.sfxOn = store.settings.sound;
  saveStore(store);
  sound.play('click');
  buildSettings();
});
$('#setBgm').addEventListener('click', () => {
  store.settings.bgm = !store.settings.bgm;
  sound.setBgm(store.settings.bgm);
  saveStore(store);
  buildSettings();
});
$('#setVibe').addEventListener('click', () => {
  store.settings.vibe = !store.settings.vibe;
  saveStore(store);
  vibe(30);
  buildSettings();
});
$('#setCaster').addEventListener('click', () => {
  store.settings.caster = !store.settings.caster;
  saveStore(store);
  sound.play('click');
  buildSettings();
});
$('#btnReset').addEventListener('click', () => {
  // eslint-disable-next-line no-alert
  if (!window.confirm('ハイスコア・称号・うんコイン・きせかえ・設定をすべて消します。いいですか？')) return;
  store = resetStore();
  sound.sfxOn = store.settings.sound;
  sound.setBgm(store.settings.bgm);
  renderer.setPoopStyle(currentPoopStyle());
  applyControlMode();
  buildSettings();
  toast('データをリセットしました');
});

// ---------- 入力 ----------
function inputDir(d) {
  if (!game || (screen !== 'play' && screen !== 'countdown')) return;
  game.turn(d);
}

function inputPoop() {
  if (!game || screen !== 'play') return;
  el.poopBtn.classList.add('press');
  setTimeout(() => el.poopBtn.classList.remove('press'), 90);
  game.doPoop();
}

function inputFart() {
  if (!game || screen !== 'play') return;
  el.fartBtn.classList.add('press');
  setTimeout(() => el.fartBtn.classList.remove('press'), 90);
  game.fart();
}

// うんこ・おならボタンは「指をはなしたとき」に発動。指が動いたらスワイプとして扱う
for (const b of [el.poopBtn, el.fartBtn]) {
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    unlockAudio();
  });
}

$$('#dpad button').forEach((b) => {
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    unlockAudio();
    lastTapT = 0;
    inputDir(b.dataset.dir);
    b.classList.add('on');
    setTimeout(() => b.classList.remove('on'), 110);
  });
});

let sw = null;
let lastTapT = 0;
let lastTapX = 0;
let lastTapY = 0;
const SWIPE_TH = 16;
app.addEventListener('pointerdown', (e) => {
  if (screen !== 'play' && screen !== 'countdown') return;
  const btn = e.target.closest('button');
  let act = null;
  if (btn) {
    if (btn === el.poopBtn) act = 'poop';
    else if (btn === el.fartBtn) act = 'fart';
    else return;
    btn.classList.add('press');
  }
  sw = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, id: e.pointerId, moved: false, t: performance.now(), act, btn };
});
app.addEventListener('pointermove', (e) => {
  if (!sw || e.pointerId !== sw.id) return;
  const dx = e.clientX - sw.x;
  const dy = e.clientY - sw.y;
  if (Math.abs(dx) < SWIPE_TH && Math.abs(dy) < SWIPE_TH) return;
  const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  inputDir(d);
  if (!sw.moved && sw.btn) sw.btn.classList.remove('press');
  sw.moved = true;
  lastTapT = 0;
  sw.x = e.clientX;
  sw.y = e.clientY;
});
const endSwipe = (e) => {
  if (!sw || e.pointerId !== sw.id) return;
  const cur = sw;
  sw = null;
  if (cur.btn) cur.btn.classList.remove('press');
  if (e.type !== 'pointerup' || cur.moved) {
    lastTapT = 0;
    return;
  }
  if (cur.act === 'poop') {
    lastTapT = 0;
    inputPoop();
    return;
  }
  if (cur.act === 'fart') {
    lastTapT = 0;
    inputFart();
    return;
  }
  // 盤面を動かさずにトン・トン → おならジャンプ
  const now = performance.now();
  if (now - cur.t > 250) {
    lastTapT = 0;
    return;
  }
  if (now - lastTapT < 300 && Math.hypot(cur.x0 - lastTapX, cur.y0 - lastTapY) < 40) {
    lastTapT = 0;
    inputFart();
  } else {
    lastTapT = now;
    lastTapX = cur.x0;
    lastTapY = cur.y0;
  }
};
app.addEventListener('pointerup', endSwipe);
app.addEventListener('pointercancel', endSwipe);

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};
window.addEventListener('keydown', (e) => {
  unlockAudio();
  if (KEYMAP[e.code]) {
    if (screen === 'play' || screen === 'countdown') e.preventDefault();
    inputDir(KEYMAP[e.code]);
  } else if (e.code === 'Space' || e.code === 'Enter') {
    if (screen === 'play') {
      e.preventDefault();
      if (!e.repeat) inputPoop();
    } else if (screen === 'result' && e.code === 'Enter' && !e.repeat && performance.now() - resultAt > 800) {
      startGame(modeId);
    }
  } else if (e.code === 'KeyX' || e.code === 'KeyJ' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    if (screen === 'play' && !e.repeat) {
      e.preventDefault();
      inputFart();
    }
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (screen === 'play' || screen === 'countdown') pauseGame();
    else if (screen === 'pause') beginCountdown(2);
  }
});

document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

function unlockAudio() {
  if (sound.ensure()) {
    if (store.settings.bgm) sound.startBgm();
  }
}
['pointerdown', 'touchend', 'click'].forEach((t) => window.addEventListener(t, unlockAudio, { passive: true }));

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pauseGame();
    sound.suspend();
  } else {
    sound.resume();
  }
});
window.addEventListener('blur', () => pauseGame());

// スマホを横向きにしたら一時停止（縦向きにしてね表示はCSS）
const landscapeMq = window.matchMedia('(orientation: landscape) and (max-height: 500px) and (pointer: coarse)');
const onLandscape = () => {
  if (landscapeMq.matches) pauseGame();
};
if (landscapeMq.addEventListener) landscapeMq.addEventListener('change', onLandscape);
else if (landscapeMq.addListener) landscapeMq.addListener(onLandscape);

// ---------- HUD ----------
const hudCache = {};
function setText(node, key, v) {
  if (hudCache[key] === v) return;
  hudCache[key] = v;
  node.textContent = v;
}

let chipsKey = '';
function updateHUD(g) {
  setText(el.score, 'score', String(g.score));
  setText(el.level, 'level', String(g.level));
  if (game) {
    if (challenge) setText(el.best, 'best', String(challenge.score));
    else setText(el.best, 'best', String(Math.max(bestFor(modeId), g.score)));
  }
  setText(el.fartCount, 'farts', String(g.farts));
  const fcls = `${g.farts > 0 ? '' : 'empty'}${g.air > 0 || g.airLift() > 0 ? ' air' : ''}`;
  if (hudCache.fcls !== fcls) {
    hudCache.fcls = fcls;
    el.fartBtn.classList.toggle('empty', g.farts <= 0);
    el.fartBtn.classList.toggle('air', fcls.includes('air'));
  }
  const gauge = g.gauge;
  const tier = tierFor(gauge);
  let face;
  let label;
  let color;
  const left = g.mode.holdTime - g.holdT;
  const clutchNow = g.holding && left <= CLUTCH_WINDOW && g.state === 'playing';
  if (clutchNow) {
    face = '🤯';
    label = '今だ!! ×2';
    color = '#FFC400';
  } else if (g.holding) {
    face = '😱';
    label = `限界!! ${Math.max(0, left).toFixed(1)}`;
    color = '#FF4D4D';
  } else if (gauge >= 75) {
    face = '😖';
    label = 'やばい！';
    color = '#FF7A3C';
  } else if (gauge >= 50) {
    face = '😣';
    label = 'したい…';
    color = '#FFB23C';
  } else if (gauge >= POOP_MIN) {
    face = '😐';
    label = 'ちょっと…';
    color = '#E9CF3A';
  } else {
    face = '😊';
    label = 'へいき';
    color = '#7DCB55';
  }
  setText(el.gaugeFace, 'face', face);
  setText(el.gaugeLabel, 'glabel', label);
  const gw = `${gauge.toFixed(1)}%`;
  if (hudCache.gw !== gw) {
    hudCache.gw = gw;
    el.gaugeFill.style.width = gw;
    el.poopBtn.style.setProperty('--g', gauge.toFixed(1));
  }
  if (hudCache.gc !== color) {
    hudCache.gc = color;
    el.gaugeFill.style.backgroundColor = color;
    el.poopBtn.style.setProperty('--gc', color);
  }
  el.gaugeRow.classList.toggle('hold', g.holding && !clutchNow);
  el.gaugeRow.classList.toggle('clutch', clutchNow);
  el.poopBtn.classList.toggle('clutch', clutchNow);
  const can = gauge >= POOP_MIN && g.state === 'playing';
  const cls = `${can ? 'ready' : 'disabled'}${tier && tier.tiles >= 2 ? ' lv3' : ''}${g.holding && !clutchNow ? ' hold' : ''}`;
  if (hudCache.pcls !== cls) {
    hudCache.pcls = cls;
    el.poopBtn.classList.remove('ready', 'disabled', 'lv3', 'hold');
    cls.split(' ').forEach((c) => c && el.poopBtn.classList.add(c));
  }
  setText(el.poopTxt, 'ptxt', clutchNow ? '今だ!!' : g.holding ? 'もれる!!' : tier ? tier.short : 'まだ');
  setText(el.poopCount, 'pc', `💩×${g.poops.length}`);
  setText(el.lenCount, 'lc', `🐍 ${g.body.length}`);

  const chips = [];
  if (g.fx.star > 0) chips.push(['⭐', `むてき ${Math.ceil(g.fx.star)}`]);
  if (g.fx.spicy > 0) chips.push(['🌶️', `×2 ${Math.ceil(g.fx.spicy)}`]);
  if (g.fx.confuse > 0) chips.push(['🍄', `あべこべ ${Math.ceil(g.fx.confuse)}`]);
  if (g.fx.golden) chips.push(['🌟', '次は金']);
  if (g.rival) chips.push(['😈', g.rival.state === 'warn' ? '接近中!' : `ライバル ${Math.ceil(g.rival.left)}`]);
  if (g.combo >= 2 && g.comboT > 0) chips.push(['🔥', `${g.combo}コンボ`]);
  const key = chips.map((c) => c.join('')).join('|');
  if (key !== chipsKey) {
    chipsKey = key;
    el.chips.innerHTML = chips.map(([e, t]) => `<span class="chip"><span class="e">${e}</span> ${t}</span>`).join('');
  }
}

// ---------- ループ ----------
let last = performance.now();
// 盤面が動く画面（それ以外はメニューの裏なので描画を止めて電池を節約）
const LIVE_SCREENS = new Set(['title', 'countdown', 'play', 'dead']);
let drawnScreen = '';
let fadeChips = false;
let fadeCaster = false;

function frame(nowMs) {
  const dt = Math.min(0.05, Math.max(0, (nowMs - last) / 1000));
  last = nowMs;
  const now = nowMs / 1000;
  const liveScreen = LIVE_SCREENS.has(screen);
  if (screen !== drawnScreen) {
    drawnScreen = screen;
    needDraw = true;
  }

  if (game) {
    if (screen === 'countdown') {
      const prev = Math.ceil(cdT);
      cdT -= dt;
      const cur = Math.ceil(cdT);
      if (cdT <= 0) {
        screen = 'play';
        const first = game.state === 'ready';
        if (first) game.state = 'playing';
        banner('GO!', 'big', 3);
        sound.play('count', 1);
        if (first) cast('start', true);
      } else if (cur !== prev) {
        banner(String(cur), 'big', 3);
        sound.play('count', 0);
      }
    } else if (screen === 'play') {
      game.update(dt);
      nearMsgT -= dt;
      casterT -= dt;
      achvT -= dt;
      if (achvT <= 0) {
        achvT = 0.3;
        checkAchievements(false);
        checkMissionsLive();
      }
      if (game.state === 'playing') {
        const best = bestFor(modeId);
        if (!bestAnnounced && !challenge && best > 0 && game.score > best) {
          bestAnnounced = true;
          toast('🎉 ベスト更新中！');
          sound.play('levelup');
          cast('record', true);
        }
        if (challenge && !challenge.won && game.score > challenge.score) {
          challenge.won = true;
          el.bestBox.classList.add('win');
          banner('⚔️ 挑戦状クリア!!<small>まだまだのばせ</small>', 'gold', 3);
          sound.play('record');
          vibe([40, 40, 120]);
        }
      }
      sound.tension = !!(game.rival && game.rival.state === 'alive');
      if (game.holding && game.state === 'playing') {
        alarmT -= dt;
        if (alarmT <= 0) {
          sound.play('alarm', game.holdT);
          alarmT = Math.max(0.12, 0.45 - game.holdT * 0.07);
        }
      }
      sound.tempo = game.holding ? 1.35 : 1 + Math.min(10, game.level - 1) * 0.025;
    } else if (screen === 'dead') {
      deadT += dt;
      if (deadT > 1.5) finishRun();
    }
  } else if (demo && liveScreen) {
    if (demo.state === 'playing') demo.update(dt);
    else {
      demoDeadT += dt;
      if (demoDeadT > 1.4) newDemo();
    }
  }

  const g = activeGame();
  if (g && (liveScreen || needDraw)) {
    needDraw = false;
    renderer.update(dt);
    renderer.draw(g, { now, skin: currentSkin(), deadT: game ? deadT : demoDeadT, hat: currentHat() });
    updateHUD(g);
    // 頭が近づいたら上のチップと下の実況をうすくする
    if (game && g === game && g.body.length) {
      const h = g.body[0];
      const fc = h.y <= 1 && h.x <= g.cols * 0.7;
      const fk = h.y >= g.rows - 2;
      if (fc !== fadeChips) el.chips.classList.toggle('faded', (fadeChips = fc));
      if (fk !== fadeCaster) el.caster.classList.toggle('faded', (fadeCaster = fk));
    }
  }
  requestAnimationFrame(frame);
}

// ---------- 起動 ----------
// 動作確認用（コンソールから状態を見られるように）
window.__unko = {
  get game() {
    return game;
  },
  get screen() {
    return screen;
  },
  get card() {
    return cardBlob;
  },
};

applyControlMode();
renderer.setPoopStyle(currentPoopStyle());
refreshTitle();
newDemo();
layout();
requestAnimationFrame(frame);

// 挑戦状リンクから来たとき
const incoming = parseChallenge();
if (incoming) {
  try {
    history.replaceState(null, '', location.pathname);
  } catch (e) {
    /* noop */
  }
  showChallenge(incoming);
}
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => renderer.cache.clear());

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
