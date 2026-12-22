// The page: screens and input; the rules are in chain.js, the drawing in view.js. The shell (window, canvas, sound,
// saving, updates, languages, settings) comes from kit/.
//
// Aiming (the owner: "a finger on the screen with a line, not a stick; the finger must not cover the field"): the
// finger goes down anywhere — under the cannon is the natural place — and moving it sideways turns the cannon, the
// line and the mark in the chain show where the shot will get in; letting go shoots. The turn is relative to where the
// finger went down, so no part of the field has to be touched. A tap on the next ball's cup swaps the two. A mouse aims at
// the pointer and shoots on a click; the arrows turn, Space shoots, Shift or Down swaps.
//
// The toy crawls in real time, so the game stops whenever nobody looks: the pause, a hidden page, a lost focus.
import { IN_HUB } from './lang.js';   // first: it puts the words into the page
import { initNav, toHub } from './hubnav.js';
import { VERSION } from './version.js';
import { t } from './kit/i18n.js';
import { initShell, makeCanvas, loop, Quality, view as win } from './kit/shell.js';
import { initAudio } from './kit/audio.js';
import { load, save, loadSettings } from './kit/store.js';
import { initUpdate, home as updateHome } from './kit/update.js';
import { addIcons } from './kit/icons.js';
import { $, on, sheet, langSheet, settingsSheet, anySheetOpen, closeTopSheet, versionLabel } from './kit/ui.js';
import { perfStrip } from './kit/perf.js';
import { ToyGame, LEVELS, MIN_ANGLE, RAINBOW, W, rng } from './chain.js';
import { botChoose } from './chain-bot.js';
import { createView, paintThumb, paintSpring, nameCanvas, STEP } from './view.js';
import { sfx } from './sounds.js';

addIcons({
  burst: 'M12 2l1.8 4.3L18 4l-1.2 4.6L21.5 10l-4 2.6 2.8 3.9-4.8-.4-.6 4.8L12 18l-2.9 2.9-.6-4.8-4.8.4 2.8-3.9-4-2.6L7.2 8.6 6 4l4.2 2.3z',
});
const SET_KEY = 'bubbles.settings', SAVE_KEY = 'bubbles.toys';
const settings = loadSettings(SET_KEY, { vol: 0.7, music: 0, haptic: true });
// stars: the best of every level (0 — not passed); at: the level the play button starts
const progress = { stars: [], at: 0, ...load(SAVE_KEY, 1, {}) };
const saveSettings = () => save(SET_KEY, settings);
const saveProgress = () => save(SAVE_KEY, progress);
initAudio(settings);
const query = new URLSearchParams(location.search);
const WON_CARD = 2.3, FAILED_CARD = 2.1;   // seconds from the end to the card
const TURN = (Math.PI - 2 * MIN_ANGLE) / 300;   // radians a CSS pixel of the finger: 300 px sweep the whole fan
const KEY_TURN = 1.5;                     // radians a second with the arrows
const bot = query.has('bot');
const starsOf = (i) => progress.stars[i] || 0;
const unlocked = (i) => i === 0 || starsOf(i - 1) > 0 || starsOf(i) > 0;
// a save that had passed every level there was: levels added since — the play button goes on to the first of them
{ const open = LEVELS.findIndex((_, i) => !starsOf(i)); if (open > progress.at) progress.at = open; }
const totalStars = () => progress.stars.reduce((a, b) => a + (b || 0), 0);
const newSeed = () => (query.has('seed') ? Number(query.get('seed')) : Math.floor(Math.random() * 4294967296)) >>> 0;
if (query.has('level')) progress.at = Math.max(0, Math.min(LEVELS.length - 1, Number(query.get('level')) - 1));

// ---------- the game ----------
// home; play; pause; won and failed: the end, the card is coming or shown
let mode = 'home', game = null, time = 0, endAt = 0, keys = 0, queued = false;
let drag = null;   // { id, x0, a0, t0, moved, mouse }

let shownSpring = 1, paintedSpring = -1;   // the gauge: as shown, as last painted

// ---------- screen ----------
let c = null, back = null, fresh = true;
const view = createView(), L = view.L;
// Full density on phones (an iPhone is 3×; Bounce and Fruit were "blurry" at 2–2.5×), up to 4 Mpx; a phone too slow
// for it steps down for the rest of the visit (Quality, kit/shell.js).
const quality = new Quality();
function resize() {
  const density = { maxDpr: 3, maxPx: 4e6, quality: quality.value };
  c = makeCanvas(document.body, c, density);
  back = makeCanvas(document.body, back, { ...density, id: 'back' });   // (the first time it goes first in the page: under)
  view.layout(c, win, back);
  paintedSpring = -1;
  layHome();
  fresh = true;
}
// the name: drawn as enamel letters, its size from the styles by the number of its letters
{
  const h = document.querySelector('#home h1'), name = t('app.name');
  h.style.setProperty('--n', Math.max(6, [...name].reduce((n, ch) => n + (ch > '\u2e7f' ? 1.4 : 1), 0))); h.setAttribute('aria-label', name);
  h.replaceChildren(document.createElement('canvas'));
}
// the home screen: the name and the toys between it and the play button
function layHome() {
  if ($('home').hidden) return;
  const h = document.querySelector('#home h1'), st = getComputedStyle(h);
  nameCanvas(h.firstChild, t('app.name'), parseFloat(st.fontSize), st.fontFamily, c.dpr);
  const o = c.cv.getBoundingClientRect().top;
  view.layoutHome(h.getBoundingClientRect().bottom - o, $('btnPlay').getBoundingClientRect().top - o, LEVELS[progress.at].toy);
}
initShell({ resize });
const perf = perfStrip();

// the top row: the level and the spring, painted again only while it unwinds
function hud(dt = 0) {
  const lv = `${t('a11y.level')} ${game.level + 1}`;
  if ($('hudLevel').textContent !== lv) $('hudLevel').textContent = lv;
  shownSpring += (game.spring - shownSpring) * Math.min(1, dt * 7);
  if (Math.abs(shownSpring - game.spring) < 0.002) shownSpring = game.spring;
  if (shownSpring === paintedSpring) return;
  const host = $('hudSpring'), w = host.clientWidth;
  if (!w) return;
  paintedSpring = shownSpring;
  paintSpring(host.firstElementChild, w, host.clientHeight, Math.min(3, devicePixelRatio || 1), shownSpring);
  host.setAttribute('aria-valuenow', String(Math.round(game.spring * 100)));
}
view.onHop = (n) => sfx.hop(n);
view.onChomp = (n) => sfx.chomp(n);
let rolledAt = -9, tockAt = 0, tickAt = 0;
const flying = new Map();   // the shots of the last frame: a turn of dx is a knock on the wall
function events(g) {
  view.onEvents(g, g.events, time);
  for (const e of g.events) {
    switch (e.type) {
      case 'fire': sfx.shoot(); break;
      case 'insert': sfx.stick(e.x); break;
      case 'pop': if (e.i < 14) sfx.pop(e.i + (e.depth - 1) * 2, e.i * STEP, e.x); break;
      case 'rollback': rolledAt = time; sfx.rollback(e.x); break;
      case 'clack': sfx.clack(e.x, time - rolledAt < 1.5); rolledAt = -9; break;
      case 'chain': sfx.chain(e.n); break;
      case 'gap': sfx.gap(); break;
      case 'bonus': sfx.bonus(e.bonus); break;
      case 'swap': sfx.swap(); break;
      case 'springOut': sfx.springOut(); break;
      case 'danger': tockAt = 0; break;
      case 'failed': mode = 'failed'; endAt = time; drag = null; sfx.failed(); break;
      case 'won': mode = 'won'; endAt = time; drag = null; sfx.won(); finish(); break;
    }
  }
  g.events.length = 0;
  for (const s of g.shots) { const was = flying.get(s.id); if (was !== undefined && was * s.dx < 0) sfx.wall(s.x); flying.set(s.id, s.dx); }
  if (!g.shots.length) flying.clear();
  // the toy runs well over its own speed: the spring's ticks run, softly; at its slow pace — silence
  if (!g.over && g.time > 3 && time > tickAt) { const k = g.pace() / g.def.speed; if (k > 3) { tickAt = time + Math.max(0.11, 0.8 / k); sfx.tick(); } }
  // a clock by the chest, quicker as the toy comes nearer
  if (g.danger > 0 && !g.over && time > tockAt) { tockAt = time + 0.85 - 0.5 * g.danger; sfx.tock(g.danger); }
}

// The bot's hand: it picks a shot, turns the cannon there at a finger's pace, waits a moment and shoots (?bot).
function botHand() {
  let target = null, wait = 0, of = null;
  const rand = rng(7);
  return (g, dt) => {
    if (of !== g) { of = g; target = null; wait = 0.8; }
    wait -= dt;
    if (g.over || wait > 0) return;
    if (target === null) {
      const m = botChoose(g, rand);
      if (m.swap) g.swap();
      target = m.angle;
    }
    const d = target - g.angle, step = 5 * dt;
    if (Math.abs(d) > step) { g.aim(g.angle + Math.sign(d) * step); return; }
    g.aim(target);
    if (g.fire()) { target = null; wait = 0.55; }
  };
}
const botPlay = botHand();

loop((dt, now) => {
  const t0 = performance.now(), prev = loop.prev ?? now;
  loop.prev = now;
  if (mode === 'pause' && !fresh) return;   // nothing moves
  if (mode !== 'pause') time += dt;
  if (mode === 'play' || mode === 'won' || mode === 'failed') {
    if (mode === 'play') {
      if (bot) botPlay(game, dt);
      else if (keys) game.aim(game.angle - keys * KEY_TURN * dt);
      if (queued && game.fire()) queued = false;
      game.advance(dt);
    }
    events(game);
    hud(dt);
    if (mode === 'won' && time - endAt > WON_CARD && $('won').hidden) showWon();
    if (mode === 'failed' && time - endAt > FAILED_CARD && $('failed').hidden) showFailed();
  }
  if (mode === 'pause') hud();   // (the screen turned in the pause: the gauge has a new width)
  fresh = false;
  // the map's pictures, ahead of time on the home screen or behind the sheet opened earlier than that
  if (mode !== 'play' && time > 0.2 && (mode === 'home' || anySheetOpen())) levels.paint();
  const hint = mode === 'play' && game.level === 0 && totalStars() === 0 && game.fired < 2 && !drag && !bot;
  if (mode === 'home') view.drawHome(c, time);
  else view.draw(c, game, { time, hint });
  if (perf) perf.draw(c.ctx, c.W, c.H, c.dpr, `v${VERSION} ${c.dpr.toFixed(2)}x`);
  const work = performance.now() - t0;
  if (perf) perf.frame(now, work);
  if (mode === 'play' && quality.watch(now - prev, work)) resize();
});

// ---------- input ----------
// a mouse aims at the pointer; under the cannon it keeps to the side the pointer is on
function mouseAngle(e) {
  let a = view.angleTo(e.clientX, e.clientY);
  if (a < MIN_ANGLE) a = e.clientX < L.cannon.x && a < 0 ? Math.PI : Math.max(a, 0);
  return a;
}
document.addEventListener('pointerdown', (e) => {
  if (mode !== 'play' || bot || drag || e.target !== c.cv || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const mouse = e.pointerType === 'mouse', swap = view.onNext(e.clientX, e.clientY);
  drag = { id: e.pointerId, x0: e.clientX, a0: game.angle, t0: performance.now(), moved: 0, mouse, swap };
  if (mouse && !swap) game.aim(mouseAngle(e));
});
document.addEventListener('pointermove', (e) => {
  if (mode !== 'play' || bot) return;
  if (drag && drag.id === e.pointerId) {
    const dx = e.clientX - drag.x0;
    if (drag.swap && Math.abs(dx) < 14) return;
    drag.swap = false;   // not a tap on the cup: the finger aims
    drag.moved = Math.max(drag.moved, Math.abs(dx));
    if (drag.mouse) game.aim(mouseAngle(e));
    else game.aim(drag.a0 - dx * TURN);
  } else if (!drag && e.pointerType === 'mouse' && e.target === c.cv) game.aim(mouseAngle(e));
});
function shoot() { if (!game.fire()) queued = true; }   // (still loading: as soon as it can)
function up(e) {
  if (!drag || drag.id !== e.pointerId) return;
  const d = drag;
  drag = null;
  if (mode !== 'play') return;
  if (d.swap) { game.swap(); return; }
  shoot();
}
document.addEventListener('pointerup', up);
document.addEventListener('pointercancel', (e) => { if (drag && drag.id === e.pointerId) drag = null; });
const LEFT = new Set(['ArrowLeft', 'KeyA']), RIGHT = new Set(['ArrowRight', 'KeyD']);
const held = new Set();
function keySum() { keys = 0; for (const k of held) keys += LEFT.has(k) ? -1 : RIGHT.has(k) ? 1 : 0; keys = Math.sign(keys); }
document.addEventListener('keyup', (e) => { held.delete(e.code); keySum(); });
addEventListener('blur', () => { held.clear(); keySum(); drag = null; if (!bot) pause(); });
document.addEventListener('keydown', (e) => {
  if (anySheetOpen()) return;
  if (LEFT.has(e.code) || RIGHT.has(e.code)) { held.add(e.code); keySum(); return; }
  if (e.repeat) return;
  if (e.code === 'Escape' || e.code === 'KeyP') { if (mode === 'play') pause(); else if (mode === 'pause') resume(); }
  else if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'ArrowDown' || e.code === 'KeyS') && mode === 'play') game.swap();
  else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp') {
    if (document.activeElement?.tagName === 'BUTTON') return;   // the button takes it
    if (mode === 'play') shoot();
    else if (mode === 'home') startLevel(progress.at);
    else if (mode === 'pause') resume();
    else if (mode === 'won' && !$('won').hidden) next();
    else if (mode === 'failed' && !$('failed').hidden) startLevel(game.level);
  }
});

// ---------- screens ----------
const screens = ['home', 'pause', 'won', 'failed'];
function show(id) { for (const s of screens) $(s).hidden = s !== id; $('hud').hidden = id === 'home'; }
function showHome() {
  mode = 'home'; drag = null;
  show('home');
  $('starsN').textContent = String(totalStars());
  $('homeLevel').textContent = `${t('a11y.level')} ${progress.at + 1}`;
  view.clear();
  view.setScene('home');
  layHome();
  updateHome();
}
function startLevel(i) {
  levels.close();
  mode = 'play'; drag = null; queued = false;
  game = new ToyGame(i, newSeed());
  progress.at = i; saveProgress();
  view.clear();
  view.setScene('play', game);
  rolledAt = -9; tockAt = tickAt = 0; flying.clear(); shownSpring = 1; paintedSpring = -1;
  show(null);
  hud();
}
// a level passed: its stars are kept (the best), the next one opens
function finish() {
  const i = game.level, s = game.stars;
  if (s > starsOf(i)) { while (progress.stars.length <= i) progress.stars.push(0); progress.stars[i] = s; }
  const open = LEVELS.findIndex((_, k) => starsOf(k) === 0);
  progress.at = open < 0 ? Math.min(LEVELS.length - 1, i + 1) : open;
  saveProgress();
}
function showWon() {
  $('wonLevel').textContent = String(game.level + 1);
  const st = $('wonStars').children;
  for (let k = 0; k < 3; k++) st[k].classList.toggle('on', k < game.stars);
  for (let k = 0; k < game.stars; k++) setTimeout(() => { if (!$('won').hidden) sfx.star(k); }, 250 * k + 120);
  show('won');
}
function showFailed() { $('failedLevel').textContent = String(game.level + 1); show('failed'); }
function next() { startLevel(game.level + 1 < LEVELS.length ? game.level + 1 : 0); }
function pause() {
  if (mode !== 'play') return;
  mode = 'pause'; drag = null; queued = false; fresh = true; show('pause');
}
function resume() { mode = 'play'; show(null); }

// ---------- the levels sheet: the map — every groove with its toy, the stars, locks ----------
const levels = (() => {
  const s = sheet('levels', { label: t('a11y.levels'), cls: 'levels-sheet' });
  const grid = document.createElement('div');
  grid.className = 'levels';
  const done = document.createElement('button');
  done.className = 'ob'; done.setAttribute('aria-label', t('kit.done'));
  done.innerHTML = '<svg aria-hidden="true"><use href="#i-done"/></svg>';
  done.addEventListener('click', () => s.close());
  s.card.append(grid, done);
  const buttons = LEVELS.map((lv, i) => {
    const b = document.createElement('button');
    b.dataset.i = String(i);
    b.setAttribute('aria-label', `${t('a11y.level')} ${i + 1}`);
    const cv = document.createElement('canvas');
    b.append(cv);
    b.insertAdjacentHTML('beforeend', `<span class="n num">${i + 1}</span><span class="st"></span><span class="lk" hidden><svg aria-hidden="true"><use href="#i-lock"/></svg></span>`);
    grid.append(b);
    cv.width = 96; cv.height = 121;   // (its shape, until it is painted)
    return { b, cv, painted: false };
  });
  grid.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-i]');
    if (!b || b.disabled) return;
    sfx.tap();
    startLevel(Number(b.dataset.i));
  });
  const star = (lit) => `<svg class="${lit ? 'on' : ''}" aria-hidden="true"><use href="#i-star"/></svg>`;
  return {
    open() {
      const cur = mode === 'home' ? progress.at : game ? game.level : progress.at;
      buttons.forEach((o, i) => {
        const open = unlocked(i), n = starsOf(i);
        o.b.disabled = !open;
        o.b.classList.toggle('cur', i === cur);
        o.b.querySelector('.lk').hidden = open;
        o.b.querySelector('.st').innerHTML = star(n > 0) + star(n > 1) + star(n > 2);
      });
      s.show();
      buttons[cur]?.b.scrollIntoView({ block: 'nearest' });
    },
    close: () => s.close(),
    // one picture a call: all of them at once would hold the sheet back for a third of a second
    paint() {
      const i = buttons.findIndex((o) => !o.painted);
      if (i < 0) return;
      paintThumb(buttons[i].cv, i, 96, Math.min(3, devicePixelRatio || 1));
      buttons[i].painted = true;
    },
  };
})();

on('btnPlay', () => startLevel(query.has('level') || unlocked(progress.at) ? progress.at : 0));
on('btnLevels', () => levels.open());
on('btnPause', pause);
on('btnResume', resume);
on('btnHome', showHome);
on('btnAgain', () => startLevel(game.level));
on('btnNext', next);
on('btnWonHome', showHome);
on('btnWonAgain', () => startLevel(game.level));
on('btnWonLevels', () => levels.open());
on('btnRetry', () => startLevel(game.level));
on('btnFailedHome', showHome);
on('btnFailedLevels', () => levels.open());
const langs = langSheet({ beforeReload: () => saveProgress() });
const sets = settingsSheet(settings, { save: saveSettings, preview: () => sfx.pop(0, 0, W / 2) });
on('btnLang', () => langs.open());
$('btnHub').hidden = !IN_HUB;   // a button back to the hub when opened inside it
$('btnHub').addEventListener('click', (e) => { e.preventDefault(); toHub(); });
// the phone's "back": in a level — the pause, on the home screen — out to the hub (hubnav.js)
// (on the card of a level's end — home; on the pause card — nothing, the hub's rule)
initNav({ inside: () => mode !== 'home' || anySheetOpen(), back: () => { if (closeTopSheet()) return; if (mode === 'play') pause(); else if ((mode === 'won' || mode === 'failed') && (!$('won').hidden || !$('failed').hidden)) showHome(); } });
on('btnSet', () => sets.open());
on('btnPauseSet', () => sets.open());
// leaving the page pauses the level
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play' && !bot) pause(); });
addEventListener('pagehide', () => saveProgress());
initUpdate({ button: $('btnUpdate'), idle: () => mode === 'home' && !anySheetOpen() });
versionLabel($('home'), VERSION);
document.title = t('app.name');
showHome();
window.__bubbles = { get mode() { return mode; }, get game() { return game; }, progress, L, view, startLevel, botChoose, RAINBOW };   // for the browser checks
