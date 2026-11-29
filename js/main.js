// 画面・入力・演出をつなぐメイン
import {
  COLS, DAILY_ROWS, MODES, POOP_MIN, POOP_TIERS, tierFor, ITEM_DEFS, EXTRA_HELP,
  ACHIEVEMENTS, SKINS, rankFor, playTitle, DEATH_MSG,
} from './data.js';
import { Game } from './game.js';
import { Renderer, FONT } from './render.js';
import { Sound } from './audio.js';
import { aiThink } from './ai.js';
import { loadStore, saveStore, resetStore } from './storage.js';
import { todayKey, todayLabel, todaySeed } from './rng.js';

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
  chips: $('#chips'), banner: $('#banner'), toast: $('#toast'),
};

const OVERLAYS = {
  title: '#scrTitle', modes: '#scrModes', howto: '#scrHowto', achv: '#scrAchv', skins: '#scrSkins',
  settings: '#scrSettings', tutorial: '#scrTutorial', pause: '#scrPause', result: '#scrResult',
};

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

const currentSkin = () => SKINS.find((s) => s.id === store.skin && isSkinUnlocked(s)) || SKINS[0];
const isSkinUnlocked = (s) => !s.unlock || !!store.achievements[s.unlock];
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
  } else if (name === 'skins') {
    buildSkins();
  } else if (name === 'settings') {
    buildSettings();
  }
  if (['howto', 'settings'].includes(name)) backTo = 'title';
  screen = name;
  showOverlay(name);
}

$$('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));

// ---------- バナー・トースト ----------
function banner(html, cls = '') {
  const b = el.banner;
  b.className = '';
  b.innerHTML = html;
  void b.offsetWidth;
  b.className = `show ${cls}`;
}

const toastQueue = [];
let toastBusy = false;
function toast(text) {
  toastQueue.push(text);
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
    setTimeout(nextToast, 380);
  }, 2000);
}

// ---------- ゲーム開始 ----------
function startGame(m) {
  modeId = m;
  const rows = m === 'daily' ? DAILY_ROWS : calcRows();
  const seed = m === 'daily' ? todaySeed() : (Math.random() * 2 ** 31) | 0;
  game = new Game({ mode: m, rows, seed, onEvent: (t, d) => onEvent(game, t, d) });
  demo = null;
  runNewAch = [];
  cardBlob = null;
  renderer.reset();
  layout();
  el.best.textContent = bestFor(m);
  if (!store.tutorialDone) {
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
    banner(`📅 ${todayLabel()}のステージ<small>${Math.ceil(cdT)}</small>`, 'big');
  } else {
    banner(String(Math.ceil(cdT)), 'big');
  }
  sound.play('count', 0);
}

$('#btnTutOk').addEventListener('click', () => {
  store.tutorialDone = true;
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
  sound.tempo = 1;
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
          banner('🌶️ 辛ッ!!<small>8秒間スコア2倍 / おなかピーピー</small>', 'warn');
          R.burst(p.x, p.y, { n: 18, colors: ['#FF5A1F', '#FFB020', '#FF2D2D'], speed: 5, life: 0.6, size: 0.12, gravity: -3 });
          vibe(30);
          break;
        case 'pill':
          sound.play('pill');
          R.burst(p.x, p.y, { n: 12, type: 'star', colors: ['#BDF3FF', '#FFFFFF'], speed: 3, life: 0.6, size: 0.12, gravity: 0 });
          break;
        case 'star':
          sound.play('star');
          banner('⭐ むてき!<small>うんこも岩もこわせる！</small>', 'gold');
          break;
        case 'paper':
          sound.play('clean');
          break;
        case 'mushroom':
          sound.play('mushroom');
          banner('🍄 あべこべ!!<small>操作が逆になった</small>', 'warn');
          vibe(30);
          break;
        case 'gbanana':
          sound.play('coin');
          banner('🍌 金のバナナ!<small>次のうんこが金色に</small>', 'gold');
          break;
        case 'coin':
          sound.play('coin');
          R.burst(p.x, p.y, { n: 14, type: 'star', colors: ['#FFE14D', '#FFFFFF'], speed: 4, life: 0.6, size: 0.13, gravity: 0 });
          vibe(20);
          break;
        default:
          break;
      }
      break;
    }
    case 'combo':
      R.floater(d.x + 0.5, d.y - 1.6, `${d.n}コンボ!`, { color: '#FF6FA5', size: 0.48 + Math.min(d.n, 8) * 0.03 });
      if (live) sound.play('combo', d.n);
      break;
    case 'levelup':
      if (live) {
        banner(`Lv.${d.level}<small>スピードアップ！</small>`, 'good');
        sound.play('levelup');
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
        banner('限界!!<small>ガマンするほどボーナス！でも…</small>', 'warn');
        sound.play('holdStart');
        vibe([60, 40, 60]);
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
          banner('もらした…<small>コンボ消滅＆うんこ飛び散り</small>', 'warn');
          vibe([120, 60, 200]);
        } else if (d.golden) {
          sound.play('golden');
          banner('🌟 金のうんこ!<small>8秒後にコインになるよ</small>', 'gold');
          vibe(40);
        } else {
          sound.play('poop', POOP_TIERS.indexOf(d.tier));
          vibe(15 + 10 * d.tier.tiles);
          if (d.holdT >= 0.5) R.floater(p.x, p.y - 2, `ガマン +${Math.floor(d.holdT * 40)}`, { color: '#FFE14D', size: 0.46, life: 1.2 });
        }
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
        banner('🚽 トイレでできたね!<small>得点3倍＆うんこが残らない</small>', 'good');
        vibe(40);
      }
      break;
    case 'toiletEarly':
      R.floater(d.x + 0.5, d.y - 0.5, 'まだ出ないよ', { color: '#BDF3FF', size: 0.42 });
      break;
    case 'toiletSpawn':
      R.burst(d.x + 0.5, d.y + 0.5, { n: 12, type: 'star', colors: ['#BDF3FF', '#FFFFFF'], speed: 3, life: 0.6, size: 0.12, gravity: 0 });
      if (live) {
        sound.play('pinpon');
        toast('🚽 トイレ出現！入ると得点3倍');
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
        banner(`${m[0]}<small>${m[1]}</small>`, 'good');
        sound.play(d.type === 'rain' ? 'rain' : 'event');
        if (d.type === 'rain') sound.play('event');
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
      R.floater(hx, hy - 1.2, d.cause === 'poop' ? 'くさっ!!' : 'いたっ!!', { color: '#fff', stroke: '#E0243A', size: 0.7, life: 1.4 });
      if (live) {
        sound.play('die');
        vibe([200]);
        screen = 'dead';
        deadT = 0;
        sound.tempo = 1;
      } else {
        demoDeadT = 0.001;
      }
      break;
    }
    default:
      break;
  }
}

// ---------- 称号 ----------
function mergedTotals() {
  const T = { ...store.totals };
  if (!game) return T;
  const s = game.stats;
  T.poops += s.poops;
  T.toilets += s.toilets;
  T.forced += s.forced;
  T.golden += s.golden;
  T.coins += s.coins;
  T.flies += s.flies;
  T.foods += s.foods;
  T.mushrooms += s.mushrooms;
  return T;
}

function checkAchievements(final) {
  if (!game) return;
  const s = { ...game.stats, score: game.score, mode: game.modeId };
  const T = final ? store.totals : mergedTotals();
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
    runNewAch.push(a);
    saveStore(store);
    if (!final) {
      toast(`🏆 称号ゲット！「${a.name}」`);
      sound.play('unlock');
    }
    const sk = SKINS.find((k) => k.unlock === a.id);
    if (sk && !final) toast(`🎨 新スキン「${sk.name}」が使えるように！`);
  }
}

// ---------- 結果 ----------
function finishRun() {
  const g = game;
  const s = g.stats;
  const score = g.score;
  const T = store.totals;
  T.plays++;
  T.poops += s.poops;
  T.toilets += s.toilets;
  T.forced += s.forced;
  T.golden += s.golden;
  T.coins += s.coins;
  T.flies += s.flies;
  T.foods += s.foods;
  T.mushrooms += s.mushrooms;
  T.score += score;
  let prevBest;
  if (g.modeId === 'daily') {
    const k = todayKey();
    prevBest = store.best.daily[k] || 0;
    if (score > prevBest) store.best.daily[k] = score;
    const keys = Object.keys(store.best.daily).sort();
    while (keys.length > 30) delete store.best.daily[keys.shift()];
  } else {
    prevBest = store.best[g.modeId] || 0;
    if (score > prevBest) store.best[g.modeId] = score;
  }
  const isRecord = score > prevBest && score > 0;
  checkAchievements(true);
  saveStore(store);
  lastResult = {
    mode: g.modeId, score, stats: { ...s }, cause: g.deathCause, rank: rankFor(score), ptitle: playTitle(s),
    best: Math.max(prevBest, score), isRecord, newAch: runNewAch.slice(),
    msg: pick(DEATH_MSG[g.deathCause] || ['おしまい']),
  };
  renderResult(lastResult);
  screen = 'result';
  showOverlay('result');
  if (isRecord) {
    sound.play('record');
    for (let i = 0; i < 4; i++) {
      setTimeout(() => {
        renderer.burst(Math.random() * g.cols, -0.5, { n: 18, colors: ['#FF6FA5', '#FFE14D', '#7CCBF5', '#7DCB55'], speed: 6, life: 1.6, size: 0.14, gravity: 7, angle: Math.PI / 2, spread: 1.6 });
      }, i * 180);
    }
  } else if (runNewAch.length) {
    sound.play('unlock');
  }
  prepareCard(g, lastResult);
}

function renderResult(r) {
  const s = r.stats;
  const causeEmoji = { poop: '💩', wall: '🧱', self: '🐍', rock: '🪨' }[r.cause] || '💥';
  const stat = (e, v, k) => `<div class="stat"><div class="se">${e}</div><div class="sv">${v}</div><div class="sk">${k}</div></div>`;
  const ach = r.newAch.length
    ? `<div class="new-achv"><b>🏆 新しい称号！</b>${r.newAch.map((a) => {
      const sk = SKINS.find((k) => k.unlock === a.id);
      return `<div>${a.icon} ${esc(a.name)}${sk ? ` <small>（スキン「${esc(sk.name)}」解放）</small>` : ''}</div>`;
    }).join('')}</div>`
    : '';
  $('#resultPanel').innerHTML = `
    <div class="cause"><span class="cause-e">${causeEmoji}</span> ${esc(r.msg)}</div>
    ${r.mode === 'daily' ? `<div class="best">📅 ${todayLabel()}のデイリー</div>` : `<div class="best">${MODES[r.mode].icon} ${MODES[r.mode].name}モード</div>`}
    <div class="score">${r.score}<small>点</small></div>
    ${r.isRecord ? '<div><span class="record">🎉 NEW RECORD!</span></div>' : `<div class="best">ベスト ${r.best}点</div>`}
    <div class="rank"><small>ランク</small><span class="re">${r.rank.emoji}</span> ${esc(r.rank.name)}</div>
    ${r.ptitle ? `<div class="ptitle">今回の称号：${esc(r.ptitle)}</div>` : ''}
    <button class="btn big primary" id="btnRetry">↻ もう一回</button>
    <div class="share-row">
      <button class="btn x" id="btnShareX">𝕏 ポスト</button>
      <button class="btn line" id="btnShareLine">LINE</button>
      <button class="btn img" id="btnShareImg">📸 画像</button>
    </div>
    <div class="stats">
      ${stat('🍎', s.foods, '食べた')}
      ${stat('💩', s.poops, 'うんこ')}
      ${stat('🚽', s.toilets, 'トイレ')}
      ${stat('😳', s.forced, 'おもらし')}
      ${stat('🐍', s.maxLen, '最長')}
      ${stat('🔥', s.maxCombo, 'コンボ')}
      ${stat('😎', s.nearMiss, 'ニアミス')}
      ${stat('🪰', s.flies, 'ハエ')}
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
}

// ---------- シェア ----------
function siteUrl() {
  return location.origin + location.pathname.replace(/index\.html$/, '');
}

function shareText(r) {
  const lines = [];
  if (r.mode === 'daily') lines.push(`📅今日のうんこスネーク(${todayLabel()})`);
  lines.push(`💩うんこスネークで${r.score}点！`);
  lines.push(`ランク「${r.rank.name}」${r.ptitle ? `／${r.ptitle}` : ''}`);
  lines.push(`💩×${r.stats.poops} 🚽×${r.stats.toilets} 🐍最長${r.stats.maxLen}`);
  lines.push('食えば食うほど、逃げ場がなくなる。');
  lines.push('#うんこスネーク');
  return lines.join('\n');
}

function shareX() {
  if (!lastResult) return;
  sound.play('click');
  const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText(lastResult))}&url=${encodeURIComponent(siteUrl())}`;
  window.open(url, '_blank', 'noopener');
}

function shareLine() {
  if (!lastResult) return;
  sound.play('click');
  const url = `https://line.me/R/share?text=${encodeURIComponent(`${shareText(lastResult)}\n${siteUrl()}`)}`;
  window.open(url, '_blank', 'noopener');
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
      await navigator.share({ files: [file], text: `${shareText(lastResult)}\n${siteUrl()}` });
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
    br.draw(g, { now: 1.5, skin: currentSkin(), deadT: 5, card: true });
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
    c.fillText(r.mode === 'daily' ? `📅 ${todayLabel()}のデイリー` : `${MODES[r.mode].name}モード`, W / 2, y0 + 20);
    stroked(`${r.score}点`, W / 2, y0 + 96, 108, '#FF8A3D', '#fff', 0.16);
    c.font = `900 42px ${FONT}`;
    c.fillStyle = '#4A2C17';
    c.fillText(`ランク「${r.rank.name}」`, W / 2, y0 + 180);
    c.font = `800 28px ${FONT}`;
    c.fillStyle = '#7A5233';
    c.fillText(`💩×${r.stats.poops}  🚽×${r.stats.toilets}  🐍最長${r.stats.maxLen}  🔥${r.stats.maxCombo}コンボ`, W / 2, y0 + 232);
    c.font = `800 26px ${FONT}`;
    c.fillStyle = '#B08560';
    c.fillText(`▶ ${siteUrl().replace(/^https?:\/\//, '').replace(/\/$/, '')}`, W / 2, H - 116);
    c.fillStyle = '#4A2C17';
    roundRect(c, W / 2 - 330, H - 82, 660, 56, 28);
    c.fill();
    c.fillStyle = '#fff';
    c.font = `800 28px ${FONT}`;
    c.fillText('食えば食うほど、逃げ場がなくなる。', W / 2, H - 54);
    cardBlob = await new Promise((res) => cv.toBlob(res, 'image/png'));
  } catch (e) {
    cardBlob = null;
  }
}

// ---------- メニュー画面 ----------
function refreshTitle() {
  const got = ACHIEVEMENTS.filter((a) => store.achievements[a.id]).length;
  $('#achvCount').textContent = `${got}/${ACHIEVEMENTS.length}`;
  const b = store.best;
  const parts = [];
  if (b.normal) parts.push(`ふつう ${b.normal}`);
  if (b.easy) parts.push(`やさしい ${b.easy}`);
  const dk = b.daily[todayKey()];
  if (dk) parts.push(`今日のデイリー ${dk}`);
  $('#titleBest').textContent = parts.length ? `🏅 ベスト：${parts.join(' ／ ')}` : '';
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  $('#installHint').style.display = standalone ? 'none' : '';
}

function buildModes() {
  const list = $('#modeList');
  list.innerHTML = '';
  for (const m of ['normal', 'easy', 'daily']) {
    const def = MODES[m];
    const best = bestFor(m);
    const btn = document.createElement('button');
    btn.className = `mode-card ${m}`;
    btn.innerHTML = `<span class="mi">${def.icon}</span><span><div class="mt">${def.name}${m === 'daily' ? ` <small>${todayLabel()}</small>` : ''}</div><div class="md">${def.desc}</div><div class="mb">${best ? `ベスト ${best}点` : 'まだ記録なし'}</div></span>`;
    btn.addEventListener('click', () => {
      sound.play('click');
      startGame(m);
    });
    list.appendChild(btn);
  }
}

function buildHowto() {
  const row = (e, n, d) => `<div class="item-row"><span class="ie">${e}</span><span><div class="in">${esc(n)}</div><div class="id">${esc(d)}</div></span></div>`;
  const items = Object.entries(ITEM_DEFS).map(([k, d]) => (k === 'food'
    ? row(d.emoji[0], `${d.name}（${d.emoji.join('')}）`, d.desc)
    : row(d.emoji, d.name, d.desc)));
  const extra = EXTRA_HELP.map((d) => row(d.emoji, d.name, d.desc));
  $('#itemList').innerHTML = items.join('') + extra.join('');
  $('#tierList').innerHTML = POOP_TIERS.map((t) => row('💩', `${t.name}（${t.min}%〜）`, `うんこ${t.tiles}マス・${t.pts}点`)).join('')
    + row('😳', 'おもらし', 'ガマンの限界をこえると4マス＋飛び散り。得点なし');
}

function buildAchv() {
  const got = ACHIEVEMENTS.filter((a) => store.achievements[a.id]).length;
  $('#achvProg').textContent = `${got}/${ACHIEVEMENTS.length}`;
  $('#achvList').innerHTML = ACHIEVEMENTS.map((a) => {
    const ok = !!store.achievements[a.id];
    return `<div class="achv ${ok ? '' : 'locked'}"><span class="ae">${a.icon}</span><span><div class="an">${ok ? esc(a.name) : '？？？'}</div><div class="ad">${esc(a.desc)}</div></span></div>`;
  }).join('');
  const T = store.totals;
  $('#totalsBox').innerHTML = `📊 これまでの記録<br>プレイ ${T.plays}回 ／ うんこ ${T.poops}回 ／ トイレ ${T.toilets}回<br>おもらし ${T.forced}回 ／ 食べた ${T.foods}個 ／ ハエ ${T.flies}匹 ／ 金のうんこ ${T.golden}個`;
}

function drawSkinPreview(canvas, skin) {
  const r = new Renderer(canvas);
  r.setGrid(6, 4);
  r.fit(84, 56, Math.min(window.devicePixelRatio || 1, 2));
  const body = [{ x: 4, y: 1 }, { x: 3, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 2 }];
  const fake = {
    body, prevBody: body, dir: 'right', state: 'ready', fx: { star: 0, golden: false, shame: 0, relief: 0, confuse: 0, happy: 0 },
    gauge: 0, holding: false, mode: { wrap: false }, bulges: [], cols: 6, rows: 4,
  };
  const ctx = r.ctx;
  ctx.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
  ctx.drawImage(r.bgSprite(), 0, 0, r.W, r.H);
  r.drawSnake(ctx, fake, 1, 1.0, skin);
}

function buildSkins() {
  const list = $('#skinList');
  list.innerHTML = '';
  for (const sk of SKINS) {
    const ok = isSkinUnlocked(sk);
    const cond = sk.unlock ? ACHIEVEMENTS.find((a) => a.id === sk.unlock) : null;
    const div = document.createElement('button');
    div.className = `skin ${ok ? '' : 'locked'} ${currentSkin().id === sk.id ? 'sel' : ''}`;
    div.innerHTML = `<canvas></canvas><div class="sn">${ok ? '' : '🔒'}${esc(sk.name)}</div><div class="sl">${ok ? (currentSkin().id === sk.id ? 'つかっている' : 'タップで変更') : `称号「${esc(cond ? cond.name : '')}」`}</div>`;
    list.appendChild(div);
    drawSkinPreview(div.querySelector('canvas'), sk);
    div.addEventListener('click', () => {
      if (!ok) {
        sound.play('fail');
        toast(`🔒 ${cond ? cond.desc : ''}で解放`);
        return;
      }
      sound.play('click');
      store.skin = sk.id;
      saveStore(store);
      buildSkins();
    });
  }
}

function buildSettings() {
  const s = store.settings;
  $$('#setControl button').forEach((b) => b.classList.toggle('on', b.dataset.v === s.control));
  $('#setSound').classList.toggle('on', s.sound);
  $('#setBgm').classList.toggle('on', s.bgm);
  $('#setVibe').classList.toggle('on', s.vibe);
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
$('#btnReset').addEventListener('click', () => {
  // eslint-disable-next-line no-alert
  if (!window.confirm('ハイスコア・称号・設定をすべて消します。いいですか？')) return;
  store = resetStore();
  sound.sfxOn = store.settings.sound;
  sound.setBgm(store.settings.bgm);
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

el.poopBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  unlockAudio();
  inputPoop();
});

$$('#dpad button').forEach((b) => {
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    unlockAudio();
    inputDir(b.dataset.dir);
    b.classList.add('on');
    setTimeout(() => b.classList.remove('on'), 110);
  });
});

let sw = null;
app.addEventListener('pointerdown', (e) => {
  if (screen !== 'play' && screen !== 'countdown') return;
  if (e.target.closest('button')) return;
  sw = { x: e.clientX, y: e.clientY, id: e.pointerId };
});
app.addEventListener('pointermove', (e) => {
  if (!sw || e.pointerId !== sw.id) return;
  const dx = e.clientX - sw.x;
  const dy = e.clientY - sw.y;
  const th = 16;
  if (Math.abs(dx) < th && Math.abs(dy) < th) return;
  const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  inputDir(d);
  sw.x = e.clientX;
  sw.y = e.clientY;
});
const endSwipe = (e) => {
  if (sw && e.pointerId === sw.id) sw = null;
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
    } else if (screen === 'result' && e.code === 'Enter') {
      startGame(modeId);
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
  if (game) setText(el.best, 'best', String(Math.max(bestFor(modeId), g.score)));
  const gauge = g.gauge;
  const tier = tierFor(gauge);
  let face;
  let label;
  let color;
  if (g.holding) {
    face = '😱';
    label = `限界!! ${Math.max(0, g.mode.holdTime - g.holdT).toFixed(1)}`;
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
  el.gaugeRow.classList.toggle('hold', g.holding);
  const can = gauge >= POOP_MIN && g.state === 'playing';
  const cls = `${can ? 'ready' : 'disabled'}${tier && tier.tiles >= 2 ? ' lv3' : ''}${g.holding ? ' hold' : ''}`;
  if (hudCache.pcls !== cls) {
    hudCache.pcls = cls;
    el.poopBtn.classList.remove('ready', 'disabled', 'lv3', 'hold');
    cls.split(' ').forEach((c) => c && el.poopBtn.classList.add(c));
  }
  setText(el.poopTxt, 'ptxt', g.holding ? 'もれる!!' : tier ? tier.short : 'まだ');
  setText(el.poopCount, 'pc', `💩×${g.poops.length}`);
  setText(el.lenCount, 'lc', `🐍 ${g.body.length}`);

  const chips = [];
  if (g.fx.star > 0) chips.push(['⭐', `むてき ${Math.ceil(g.fx.star)}`]);
  if (g.fx.spicy > 0) chips.push(['🌶️', `×2 ${Math.ceil(g.fx.spicy)}`]);
  if (g.fx.confuse > 0) chips.push(['🍄', `あべこべ ${Math.ceil(g.fx.confuse)}`]);
  if (g.fx.golden) chips.push(['🌟', '次は金']);
  if (g.combo >= 2 && g.comboT > 0) chips.push(['🔥', `${g.combo}コンボ`]);
  const key = chips.map((c) => c.join('')).join('|');
  if (key !== chipsKey) {
    chipsKey = key;
    el.chips.innerHTML = chips.map(([e, t]) => `<span class="chip"><span class="e">${e}</span> ${t}</span>`).join('');
  }
}

// ---------- ループ ----------
let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, Math.max(0, (nowMs - last) / 1000));
  last = nowMs;
  const now = nowMs / 1000;

  if (game) {
    if (screen === 'countdown') {
      const prev = Math.ceil(cdT);
      cdT -= dt;
      const cur = Math.ceil(cdT);
      if (cdT <= 0) {
        screen = 'play';
        if (game.state === 'ready') game.state = 'playing';
        banner('GO!', 'big');
        sound.play('count', 1);
      } else if (cur !== prev) {
        banner(String(cur), 'big');
        sound.play('count', 0);
      }
    } else if (screen === 'play') {
      game.update(dt);
      nearMsgT -= dt;
      achvT -= dt;
      if (achvT <= 0) {
        achvT = 0.3;
        checkAchievements(false);
      }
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
  } else if (demo) {
    if (demo.state === 'playing') demo.update(dt);
    else {
      demoDeadT += dt;
      if (demoDeadT > 1.4) newDemo();
    }
  }

  renderer.update(dt);
  const g = activeGame();
  if (g) {
    renderer.draw(g, { now, skin: currentSkin(), deadT: game ? deadT : demoDeadT });
    updateHUD(g);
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
refreshTitle();
newDemo();
layout();
requestAnimationFrame(frame);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => renderer.cache.clear());

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
