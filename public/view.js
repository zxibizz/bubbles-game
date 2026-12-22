// The drawing of the game: the layout, the paper table with the card and the groove, the toy, the aim, the cannon, what
// flies, the spring gauge, the home screen and the levels' pictures. How the toys themselves look is in toys.js, the
// rules are in chain.js; this file only shows them.
//
// - Two canvases: the table, the card and the groove are drawn once per size and level on the lower one; the upper one is
//   cleared and drawn every frame. The chest and the box are sprites too.
// - Calm comes first (the owner: too much flickering). On the field only the crawling toy, a shot and one pop move:
//   no springing of the chain, no blinking marks, no flashes, no shaking.
import { W, H, CANNON, RAINBOW, LEVELS } from './chain.js';
import { makeTrack } from './tracks.js';
import * as T from './toys.js';

const { TAU, ENAMEL } = T;
export const STEP = 0.03;      // seconds between the pops of a row: they go almost at once
const POP = 0.16, SCRAP = 0.35;
const CREAM = '#fff9e9', INK = '#493549', AMBER = '#ffb626';
const CARD = { side: 0.21, top: 0.5, bottom: 0.6, r: 0.7 };   // the card round the field, in units
const MAXP = 360;
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const nameOf = (c) => (c === RAINBOW ? 'rainbow' : c);
const mainOf = (c) => (c === RAINBOW ? '#ec5c9b' : ENAMEL[T.COLORS[c]][1]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOut = (k) => 1 - (1 - k) * (1 - k);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const tracks = LEVELS.map(() => null);
const trackOf = (i) => (tracks[i] ??= makeTrack(LEVELS[i].points));

function groovePoints(track, more = 0.7) {
  const out = [];
  for (let s = 0; s <= track.length + more; s += 0.12) { const p = track.at(s); out.push([p.x, p.y]); }
  return out;
}
// where the chest stands: just past the groove's end, inside the field
function chestAt(track) {
  const p = track.at(track.length + 1.15);
  return { x: clamp(p.x, 1.25, W - 1.25), y: p.y };
}
// nothing of the groove goes beyond the card's edge
function clipCard(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, h - 4, r); g.clip(); }

// a level's picture for the map: its groove, the toy on its way, the chest. The width is w CSS px
export function paintThumb(cv, level, w, dpr) {
  const def = LEVELS[level], track = trackOf(level), u = w / (W + 0.4), h = Math.round(u * 11.8), r = u / 2;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  cv.style.width = w + 'px'; cv.style.height = h + 'px';
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  T.card(g, 1, 1, w - 2, h - 4, 12);
  g.save(); clipCard(g, 1, 1, w - 2, h - 4, 10); g.translate(u * 0.2, u * 0.15); g.scale(u, u); T.groove(g, groovePoints(track), 0.5); g.restore();
  g.translate(u * 0.2, u * 0.15);
  const at = (p, f) => { g.save(); g.translate(p.x * u, p.y * u); f(); g.restore(); };
  at(chestAt(track), () => T.chest(g, r * 1.25));
  const s0 = track.length * 0.6;
  for (let i = 9; i >= 1; i--) at(track.at(s0 - i - 0.6), () => T.ball(g, r, Math.floor(i * 1.7 + i / 3) % def.colors, { still: true }));
  at(track.at(s0), () => T.head(g, r * 1.3, def.toy, { side: track.at(s0 - 1).x < track.at(s0).x ? 1 : -1, still: true }));
}

// the spring gauge of the top row: the key and an even bar. k: how much is still wound, 0..1
export function paintSpring(cv, w, h, dpr, k) {
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
  const g = cv.getContext('2d'), m = h / 2, x0 = h * 0.95, x1 = w - h * 0.36, bh = h * 0.32;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bar = (len, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x0, m - bh / 2, len, bh, bh / 2); g.fill(); };
  bar(x1 - x0, '#e4d6bf');
  if (k > 0) bar(Math.max(bh, (x1 - x0) * k), '#52b592');
  g.save(); g.translate(h * 0.53, m); T.key(g, h * 0.46); g.restore();
}

// the game's name: coloured paper letters on a cream backing
const LETTERS = ['#ec5640', '#f39818', '#429e77', '#388ecd', '#9462be', '#ed5940', '#ee9319', '#399575'];
const TILT = [-0.07, 0.06, -0.06, 0.03, -0.04, 0.06, -0.05, 0.05], RISE = [0, 3, 0, -3, 0, -3, 1, 0];
export function nameCanvas(cv, text, size, family, u) {
  const g = cv.getContext('2d'), s = size * u, chars = [...text], pad = s * 0.26;
  const font = (i) => `900 ${s * (i ? 1 : 1.12)}px ${family}`;
  const ws = chars.map((ch, i) => { g.font = font(i); return g.measureText(ch).width + s * 0.03; }), w = ws.reduce((a, b) => a + b, 0);
  cv.width = Math.ceil(w + pad * 2); cv.height = Math.ceil(s * 1.6);
  cv.style.width = cv.width / u + 'px'; cv.style.height = cv.height / u + 'px';
  g.lineJoin = g.lineCap = 'round';
  const run = (dy, f) => { let x = pad; chars.forEach((ch, i) => { g.save(); g.font = font(i); g.translate(x + ws[i] / 2, s * (1.1 + RISE[i % 8] / 56) + dy); g.rotate(TILT[i % 8]); f(ch, -ws[i] / 2, i); g.restore(); x += ws[i]; }); };
  const backing = (c) => (ch, x) => { g.lineWidth = s * 0.33; g.strokeStyle = g.fillStyle = c; g.strokeText(ch, x, 0); g.fillText(ch, x, 0); };
  g.save(); g.shadowColor = 'rgba(67,30,33,.45)'; g.shadowBlur = s * 0.1; g.shadowOffsetY = s * 0.07;
  run(s * 0.07, backing('#af7240')); g.restore();
  run(0, backing(CREAM));
  run(0, (ch, x, i) => { g.lineWidth = s * 0.03; g.strokeStyle = g.fillStyle = LETTERS[i % 8]; g.strokeText(ch, x, 0); g.fillText(ch, x, 0); });
}

export function createView() {
  const L = { u: 40, fx: 0, fy: 0, w: 0, h: 0, card: { x: 0, y: 0, w: 0, h: 0 }, cannon: { x: 0, y: 0 }, nextAt: { x: 0, y: 0, r: 0 } };
  let dpr = 1, bgc = null, paper = null, dirty = true;
  let scene = 'home', playing = null, track = null, chest = { x: 0, y: 0 }, gate = { x: 0, y: 0, angle: 0, k: 1, s: 0 };
  const sprites = new Map();
  const X = (x) => L.fx + x * L.u, Y = (y) => L.fy + y * L.u;

  // ---------- layout ----------
  function layout(c, win, back) {
    dpr = c.dpr; bgc = back;
    const top = win.top + 58 * win.ui, bottom = win.h - win.insets.b;
    const availW = win.w - win.insets.l - win.insets.r - 18;
    // the finger's room under the card: on a tall phone at least a thumb's height
    const finger = Math.min(110, Math.max(20, (bottom - top) * 0.09)), availH = bottom - top - finger;
    const wide = W + CARD.side * 2, tall = H + CARD.top + CARD.bottom;
    L.w = win.w; L.h = win.h;
    L.u = Math.min(availW / wide, availH / tall, 66);
    L.fx = Math.round((win.w - W * L.u) / 2);
    const cardY = Math.round(top + Math.max(2, (availH - tall * L.u) * 0.5));
    L.fy = Math.round(cardY + CARD.top * L.u);
    L.card = { x: L.fx - CARD.side * L.u, y: cardY, w: wide * L.u, h: tall * L.u };
    L.cannon.x = X(CANNON.x); L.cannon.y = Y(CANNON.y);
    L.nextAt.x = L.cannon.x + L.u * 1.72; L.nextAt.y = L.cannon.y + L.u * 0.2; L.nextAt.r = Math.max(26, L.u * 0.7);
    sprites.clear(); T.cache.clear(); paper = null; dirty = true;
    if (track) places();
    if (playing) prepare(playing);
  }
  function setScene(name, game) {
    scene = name; dirty = true; playing = game || null;
    if (game) { track = game.track; places(); prepare(game); }
  }
  function places() {
    chest = chestAt(track);
    // the box covers the groove's start; a start beyond the card: the box stands on the card's edge
    const p = track.at(0), inner = p.x > 2 && p.x < W - 2 && p.y > 2 && p.y < H - 2;
    gate = { x: clamp(p.x, 0.2, W - 0.2), y: clamp(p.y, 0.45, H - 0.45), angle: p.angle, k: inner ? 0.62 : 0.72 };
    gate.s = Math.max(0, (gate.x - p.x) * Math.cos(p.angle) + (gate.y - p.y) * Math.sin(p.angle));   // what is before it is still in the box
  }
  function build() {
    dirty = false;
    const g = bgc.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (!paper) { paper = T.canvas(bgc.W, bgc.H); T.table(paper.getContext('2d'), bgc.W, bgc.H, dpr); }
    g.drawImage(paper, 0, 0);
    if (scene === 'home') return;
    const { x, y, w, h } = L.card, r = CARD.r * L.u;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    T.card(g, x, y, w, h, r);
    g.save(); clipCard(g, x, y, w, h, r);
    const k = L.u * dpr;
    g.setTransform(k, 0, 0, k, L.fx * dpr, L.fy * dpr);
    T.groove(g, groovePoints(track), 0.5);
    g.restore();
  }

  // a sprite of half-sizes w, h (CSS px) round its middle
  function sprite(key, w, h, paint) {
    let s = sprites.get(key);
    if (!s) {
      s = T.canvas(Math.ceil(w * dpr) * 2, Math.ceil(h * dpr) * 2);
      const g = s.getContext('2d');
      g.translate(s.width / 2, s.height / 2); g.scale(dpr, dpr); paint(g);
      sprites.set(key, s);
    }
    return s;
  }
  const put = (g, s) => g.drawImage(s, -s.width / 2 / dpr, -s.height / 2 / dpr, s.width / dpr, s.height / dpr);
  function drawChest(g, x, y, r, open) { g.save(); g.translate(x, y); T.chest(g, r, { open }); g.restore(); }
  const boxSprite = () => { const q = L.u / 2 * gate.k; return sprite(`box${q.toFixed(2)}:${gate.angle.toFixed(3)}`, q * 3.4, q * 3.4, (b) => T.box(b, q, { angle: gate.angle })); };
  const glowSprite = () => { const u = L.u; return sprite('glow', u * 2.4, u * 2.4, (b) => { const f = b.createRadialGradient(0, 0, u * 0.6, 0, 0, u * 2.4); f.addColorStop(0, 'rgba(255,140,30,.75)'); f.addColorStop(1, 'rgba(255,140,30,0)'); b.fillStyle = f; b.fillRect(-u * 2.4, -u * 2.4, u * 4.8, u * 4.8); }); };
  const dotSprite = (color) => { const u = L.u, main = mainOf(color); return sprite(`dot${color}`, u * 0.16, u * 0.16, (b) => { b.fillStyle = 'rgba(67,30,33,.25)'; b.beginPath(); b.arc(0, u * 0.03, u * 0.09, 0, TAU); b.fill(); b.fillStyle = main; b.beginPath(); b.arc(0, 0, u * 0.09, 0, TAU); b.fill(); }); };
  // Everything a level will need is painted ahead, so that no frame of it waits for a sprite: what the first frames show —
  // at once, the rest — one a frame in the first half second (long before the lid moves or a bonus comes out of the box).
  // The sizes are those of the frame
  let later = [];
  function prepare(game) {
    const def = game.def, r = L.u / 2, g = T.canvas(8, 8).getContext('2d'), bonuses = def.bonuses || T.BONUSES;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const colors = Array.from({ length: def.colors }, (_, i) => i);
    for (const c of colors) { T.ball(g, r, nameOf(c)); T.ball(g, r * 0.85, nameOf(c)); }
    T.head(g, r, game.toy); T.head(g, r, game.toy, { mood: 'surprised' });
    T.cannon(g, r); T.chest(g, r); T.tail(g, r, game.toy); boxSprite();
    later = [];
    for (const blink of [0.3, 0.7, 1]) later.push(() => T.head(g, r, game.toy, { blink }));
    later.push(() => glowSprite(), () => T.ball(g, r, 'rainbow'), () => T.ball(g, r * 0.85, 'rainbow'));
    for (const c of [...colors, RAINBOW]) later.push(() => dotSprite(c));
    for (let i = 1; i <= 13; i++) later.push(() => T.chest(g, r, { open: i / 16 }));   // as wide as it gets
    for (const bonus of bonuses) for (const c of colors) later.push(() => T.ball(g, r, nameOf(c), { bonus }));
    // the badges by the cannon, of colours the level may not have
    if (bonuses.includes('slow')) later.push(() => T.ball(g, r, nameOf(3), { bonus: 'slow' }));
    if (bonuses.includes('back')) later.push(() => T.ball(g, r, nameOf(0), { bonus: 'back' }));
  }

  const drawBall = (g, x, y, color, opt, k = 1) => { g.save(); g.translate(x, y); if (k !== 1) g.scale(k, k); T.ball(g, L.u / 2, nameOf(color), k === 1 ? opt : { ...opt, zoom: k }); g.restore(); };

  // ---------- what flies: paper scraps of a popped ball and, after a win, confetti ----------
  const P = Array.from({ length: MAXP }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, t: 0, turn: 0, life: 1, r: 0.1, c: '#fff', fall: 0 }));
  let pNext = 0;
  function spawn(x, y, vx, vy, life, r, c, fall) {
    const p = P[pNext]; pNext = (pNext + 1) % MAXP;
    p.on = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.t = 0; p.life = life; p.turn = Math.random() * TAU; p.r = r; p.c = c; p.fall = fall;
  }
  function scraps(x, y, color) {
    if (still.matches) return;
    for (let i = 0; i < 4; i++) {
      const a = (i + 0.5) * TAU / 4 + Math.random() * 0.7, v = 1.3 + Math.random();
      spawn(x + Math.cos(a) * 0.22, y + Math.sin(a) * 0.22, Math.cos(a) * v, Math.sin(a) * v - 1.2, SCRAP, 0.11 + Math.random() * 0.04, mainOf(color), 11);
    }
  }
  function confetti() {
    if (still.matches) return;
    for (let i = 0; i < 45; i++) spawn(Math.random() * W, -1 - Math.random() * 7, Math.random() - 0.5, 4 + Math.random() * 2, 3.4, 0.13 + Math.random() * 0.06, ENAMEL[T.COLORS[i % 5]][1], 0.4);
  }
  function drawParticles(g, dt) {
    const u = L.u;
    for (const p of P) {
      if (!p.on) continue;
      p.t += dt;
      if (p.t >= p.life) { p.on = false; continue; }
      p.vy += p.fall * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const q = u * p.r;
      g.save(); g.translate(X(p.x), Y(p.y)); g.rotate(p.turn + p.t * 2);
      g.globalAlpha = Math.min(1, (1 - p.t / p.life) * 2); g.fillStyle = p.c;
      g.fillRect(-q, -q * 0.6, q * 2, q * 1.2);
      g.restore();
    }
  }

  // ---------- events from the rules ----------
  const pops = [];      // { x, y, c, t } — popped, waiting for their turn or going
  let boom = null, combo = null;   // one soft circle of a bomb, one "×2"
  let recoil = -9, swapAt = -9, startled = -9, lid = 0, end = null, blinkAt = 2;
  let side = 1, sideTo = 1, wind = 0, started = false;
  function onEvents(game, events, time) {
    for (const e of events) switch (e.type) {
      case 'fire': recoil = time; break;
      case 'swap': swapAt = time; break;
      case 'pop':
        pops.push({ x: e.x, y: e.y, c: e.color, t: time + e.i * STEP, torn: false });
        if (e.i === 0) startled = time;
        break;
      case 'chain': if (e.n >= 2) combo = { x: clamp(e.x, 1, W - 1), y: Math.max(1, e.y - 0.9), n: e.n, t: time + POP }; break;
      case 'bonus': if (e.bonus === 'bomb') boom = { x: e.x, y: e.y, t: time }; break;
      case 'springOut': startled = time; break;
      case 'won': end = { won: true, t: time, x: e.x, y: e.y, side, landed: 0 }; confetti(); break;
      case 'failed': end = { won: false, t: time, x: e.x, y: e.y, side, dived: false }; break;
    }
  }
  function clear() {
    pops.length = 0; boom = combo = null;
    for (const p of P) p.on = false;
    recoil = swapAt = startled = -9; lid = wind = 0; end = null; started = false;
  }

  // ---------- the frame ----------
  let last = 0;
  function begin(c, time) {
    if (dirty) build();
    const g = c.ctx, dt = clamp(time - last, 0, 0.05); last = time;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, c.W, c.H); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return dt;
  }
  // a blink once in 3–6 seconds
  const blink = (time) => { if (time > blinkAt + 0.16 || blinkAt > time + 6) blinkAt = time + 3 + Math.random() * 3; return time < blinkAt ? 0 : Math.sin(clamp((time - blinkAt) / 0.16, 0, 1) * Math.PI); };
  // what is behind the box's middle is still inside it (the caller saves and restores)
  function clipGate(g) {
    const a = track.at(gate.s).angle;
    g.save(); g.translate(X(gate.x), Y(gate.y)); g.rotate(a); g.beginPath(); g.rect(0, -4 * L.u, 40 * L.u, 8 * L.u); g.restore();
    g.clip();
  }

  function draw(c, game, { time, hint = false }) {
    const dt = begin(c, time), g = c.ctx, u = L.u, r = u / 2, items = game.items;
    const headItem = items[0], over = game.over;
    if (later.length) later.shift()();
    // near the chest its lid opens a little over a warm light that breathes slowly; the toy gone in, it closes
    const uneasy = !end && game.danger > 0;
    const want = end ? (!end.won && time - end.t < 1 ? 0.8 : 0) : uneasy ? 0.18 + game.danger * 0.22 : 0;
    lid += clamp(want - lid, -dt * 1.5, dt * (end ? 3 : 0.8));
    if (uneasy) {
      g.save(); g.globalAlpha = Math.min(1, game.danger * 4) * (0.75 + 0.25 * Math.sin(time * TAU / 2.4)); g.translate(X(chest.x), Y(chest.y)); put(g, glowSprite()); g.restore();
    }
    drawChest(g, X(chest.x), Y(chest.y), r, lid);

    // the toy from its tail to its head; the balls getting in are drawn over the rest
    const inward = [];
    for (let i = items.length - 1; i >= 1; i--) {
      const it = items[i];
      if (it.s < gate.s - 0.5 || (it.kind === 'tail' && end && end.won)) continue;
      if (it.w < 1 && it.from) { inward.push(it); continue; }
      const p = track.at(it.s), inBox = it.s < gate.s + 0.6;
      if (inBox) { g.save(); clipGate(g); }
      if (it.kind === 'tail') { g.save(); g.translate(X(p.x), Y(p.y)); T.tail(g, r, game.toy, { turn: it.s * 2, angle: p.angle }); g.restore(); }
      else drawBall(g, X(p.x), Y(p.y), it.color, { bonus: it.bonus });
      if (inBox) g.restore();
    }
    for (const it of inward) { const p = track.at(it.s), k = easeOut(it.w); drawBall(g, X(it.from.x + (p.x - it.from.x) * k), Y(it.from.y + (p.y - it.from.y) * k), it.color, { bonus: it.bonus }); }
    drawPops(g, time);

    const out = clamp((headItem.s - gate.s + 0.3) / 1.4, 0, 1);   // coming out from under the box the head grows
    if (!end && out < 1 && headItem.s > gate.s - 0.4) drawHead(g, game, time, dt, 0.5 + 0.5 * out);
    g.save(); g.translate(X(gate.x), Y(gate.y)); put(g, boxSprite()); g.restore();
    if (!end && out >= 1) drawHead(g, game, time, dt, 1);

    if (!over) drawAim(g, game);
    for (const s of game.shots) drawBall(g, X(s.x), Y(s.y), s.color, {});
    drawCannon(g, game, time);
    drawBonus(g, game);
    if (end) drawEnd(g, game, time);
    drawBoom(g, time);
    drawParticles(g, dt);
    drawCombo(g, time);
    if (hint) drawHint(g, time);
  }

  // a popped ball swells a little and shrinks to nothing, leaving four scraps
  function drawPops(g, time) {
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i], k = (time - p.t) / POP;
      if (k >= 1) { pops.splice(i, 1); continue; }
      if (k >= 0.3 && !p.torn) { p.torn = true; scraps(p.x, p.y, p.c); }
      const size = k < 0 ? 1 : k < 0.35 ? 1 + 0.15 * easeOut(k / 0.35) : 1.15 * (1 - ((k - 0.35) / 0.65) ** 2);
      if (size > 0.05) drawBall(g, X(p.x), Y(p.y), p.c, {}, size);
    }
  }
  function drawBoom(g, time) {
    if (!boom) return;
    const k = (time - boom.t) / 0.4;
    if (k >= 1) { boom = null; return; }
    g.fillStyle = '#fff1d2'; g.globalAlpha = 0.75 * (1 - k); g.beginPath(); g.arc(X(boom.x), Y(boom.y), L.u * (0.6 + 1.5 * easeOut(k)), 0, TAU); g.fill(); g.globalAlpha = 1;
  }
  function drawCombo(g, time) {
    if (!combo) return;
    const age = time - combo.t, size = L.u * 0.85;
    if (age < 0) return;
    if (age > 0.9) { combo = null; return; }
    g.save(); g.globalAlpha = clamp(Math.min(age / 0.12, (0.9 - age) / 0.3), 0, 1); g.translate(X(combo.x), Y(combo.y) - easeOut(age / 0.9) * L.u * 0.4);
    g.font = `900 ${size.toFixed(1)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = size * 0.26; g.strokeStyle = CREAM; g.strokeText(`×${combo.n}`, 0, 0); g.fillStyle = '#ba3540'; g.fillText(`×${combo.n}`, 0, 0);
    g.restore();
  }

  // the key stands on the side away from the body and winds as the spring lets it
  function drawHead(g, game, time, dt, size) {
    const items = game.items, it = items[0], p = track.at(it.s), next = items[1];
    const dx = next && next.kind === 'ball' ? track.at(it.s - 1.4).x - p.x : -Math.cos(p.angle);
    if (Math.abs(dx) > 0.45) sideTo = dx > 0 ? -1 : 1;
    if (!started) { started = true; side = sideTo; }
    side += clamp(sideTo - side, -dt * 8, dt * 8);
    if (!game.over) wind = (wind + dt * (game.backT > 0 ? -1.5 : game.spring > 0 ? (0.5 + 1.8 * game.spring) * (game.slowT > 0 ? 0.4 : 1) : 0)) % TAU;
    const mood = time - startled < 0.6 ? 'surprised' : 'calm';
    g.save(); g.translate(X(p.x), Y(p.y)); if (size !== 1) g.scale(size, size);
    T.head(g, L.u / 2, game.toy, { zoom: size, blink: mood === 'surprised' ? 0 : blink(time), side: side < 0 ? -1 : 1, wind: Math.acos(Math.cos(wind) * Math.abs(side)), k: game.spring, mood });   // changing sides the bow turns edge on
    g.restore();
  }

  // won: the head hops away; failed: it dives calmly into the chest
  function drawEnd(g, game, time) {
    const u = L.u, r = u / 2, age = time - end.t;
    const head = (x, y, size, lean, alpha) => { g.save(); g.globalAlpha = alpha; g.translate(X(x), Y(y)); g.rotate(lean); g.scale(size, size); T.head(g, r, game.toy, { zoom: size, side: end.side, wind, k: game.spring, mood: 'calm' }); g.restore(); };
    if (end.won) {
      const HOP = 0.55, n = Math.floor(age / HOP), k = (age % HOP) / HOP, air = 4 * k * (1 - k);
      const x = end.x + end.side * (age * 2.6 + age * age * 0.9), y = end.y - air * 1.4, floor = end.y + 0.8;
      if (n > end.landed) { end.landed = n; onHop(n); }
      if (X(x) < -u * 3 || X(x) > L.w + u * 3) return;
      g.fillStyle = `rgba(67,30,33,${0.24 - air * 0.14})`; g.beginPath(); g.ellipse(X(x), Y(floor), u * (0.7 - air * 0.25), u * 0.16, 0, 0, TAU); g.fill();
      head(x, y, 1, end.side * 0.1 * air, 1);
      return;
    }
    const k = Math.min(1, age / 0.9), e = k * k * (3 - 2 * k);
    if (k > 0.6 && !end.dived) { end.dived = true; onChomp(0); }
    if (k >= 1) return;
    head(end.x + (chest.x - end.x) * e, end.y + (chest.y - 0.4 - end.y) * e - Math.sin(k * Math.PI) * 0.9, 1 - 0.7 * e * e, 0, Math.min(1, (1 - k) * 3.5));
  }
  let onHop = () => {}, onChomp = () => {};

  // the line of the aim in the colour of the ball and the ring where it touches the chain: it stands still
  function drawAim(g, game) {
    const u = L.u, { pts, len, hit } = game.path(), color = game.current, main = mainOf(color);
    const dot = dotSprite(color);
    const gap = 0.4, far = hit ? len - 0.5 : Math.min(len, 20);   // a shot that flies away: only the beginning of its way
    let d = 1.75, from = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay);
      for (; d < Math.min(from + l, far); d += gap) { const k = (d - from) / l; g.save(); if (!hit) g.globalAlpha = 1 - d / far; g.translate(X(ax + (bx - ax) * k), Y(ay + (by - ay) * k)); put(g, dot); g.restore(); }
      from += l;
      if (i < pts.length - 1 && from < far) { g.fillStyle = CREAM; g.beginPath(); g.arc(X(bx), Y(by), u * 0.25, 0, TAU); g.fill(); g.fillStyle = main; g.beginPath(); g.arc(X(bx), Y(by), u * 0.17, 0, TAU); g.fill(); }
    }
    if (!hit) return;
    const x = X(hit.x), y = Y(hit.y), q = u * 0.45, c = u * 0.15;
    const ring = (w, style) => { g.strokeStyle = style; g.lineWidth = u * w; g.beginPath(); g.arc(x, y, q, 0, TAU); g.stroke(); };
    g.fillStyle = main; g.globalAlpha = 0.28; g.beginPath(); g.arc(x, y, q, 0, TAU); g.fill(); g.globalAlpha = 1;
    ring(0.15, CREAM); ring(0.08, main);
    g.lineCap = 'round'; g.lineWidth = u * 0.06; g.beginPath(); g.moveTo(x - c, y); g.lineTo(x + c, y); g.moveTo(x, y - c); g.lineTo(x, y + c); g.stroke();
  }

  function drawCannon(g, game, time) {
    const r = L.u / 2, back = Math.max(0, 1 - (time - recoil) / 0.2), swap = (time - swapAt) / 0.18, angle = -game.angle, moving = swap < 1;
    const idle = game.over || moving;
    g.save(); g.translate(L.cannon.x, L.cannon.y);
    T.cannon(g, r, { angle, recoil: back, color: idle || time - recoil < 0.07 ? null : nameOf(game.current), next: game.over || moving ? null : nameOf(game.next) });
    if (moving && !game.over) {   // the two change places
      const e = easeOut(clamp(swap, 0, 1)), a = [0, 0], b = [r * 3.44, r * 0.4];   // the barrel's middle and the cup
      for (const [c, p, q, bend] of [[game.next, a, b, -1], [game.current, b, a, 1]]) { const h = Math.sin(e * Math.PI) * r * 0.9 * bend; drawBall(g, p[0] + (q[0] - p[0]) * e + h, p[1] + (q[1] - p[1]) * e - h, c, {}, 0.85); }
    }
    g.restore();
  }
  // the bonus at work: its badge, the ring runs out
  function drawBonus(g, game) {
    const on = [];
    if (game.slowT > 0) on.push(['slow', 3, game.slowT, 6]);
    if (game.backT > 0) on.push(['back', 0, game.backT, 2.2]);
    on.forEach(([bonus, color, left, all], i) => {
      const u = L.u, x = L.cannon.x - u * (2.5 + i * 1.5), y = L.cannon.y + u * 0.2, r = u * 0.64;
      g.lineCap = 'round'; g.strokeStyle = '#e4d6bf'; g.lineWidth = u * 0.14; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
      g.strokeStyle = AMBER; g.beginPath(); g.arc(x, y, r, -TAU / 4, -TAU / 4 + TAU * clamp(left / all, 0.01, 1)); g.stroke();
      drawBall(g, x, y, color, { bonus });
    });
  }
  // the first level: a finger sliding under the cannon, arrows both ways
  function drawHint(g, time) {
    const u = L.u, y = Math.min(L.h - u * 0.6, L.cannon.y + u * 2.3), x = L.cannon.x + Math.sin(time * 1.8) * u * 1.6;
    g.lineCap = g.lineJoin = 'round';
    for (const [c, w] of [[INK, 0.22], [CREAM, 0.12]]) {
      g.strokeStyle = c; g.lineWidth = u * w; g.beginPath();
      for (const s of [-1, 1]) { const a = L.cannon.x + s * u * 2.7; g.moveTo(a - s * u * 0.25, y - u * 0.25); g.lineTo(a, y); g.lineTo(a - s * u * 0.25, y + u * 0.25); }
      g.stroke();
    }
    g.fillStyle = INK; g.beginPath(); g.arc(x, y, u * 0.42, 0, TAU); g.fill(); g.fillStyle = CREAM; g.beginPath(); g.arc(x, y, u * 0.36, 0, TAU); g.fill(); g.fillStyle = AMBER; g.beginPath(); g.arc(x, y, u * 0.2, 0, TAU); g.fill();
  }

  // ---------- the home screen ----------
  // the toy of the level to play, big, with a few of its balls; only its eyes and key move. (y0, y1: the free height, CSS px)
  const home = { toy: T.TOYS[0], x: 0, y: 0, R: 60, low: false };
  function layoutHome(y0, y1, toy) {
    const h = y1 - y0 - 12;
    home.toy = toy; home.low = h < 130;
    if (home.low) { home.R = clamp(L.h * 0.14, 30, 70); home.x = L.w / 2 - Math.min(L.w * 0.27, 230); home.y = L.h * 0.62; return; }
    const R = Math.min(92, L.w / 4.9, h / 3.6);
    home.R = R; home.x = L.w / 2 + R * 0.85; home.y = (y0 + y1) / 2 - R * 0.45;
  }
  function sparkle(g, x, y, q) {
    g.fillStyle = CREAM; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8, d = i % 2 ? q * 0.34 : q; g.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d); }
    g.fill();
  }
  const BALLS = [[-2.6, 1.14, 3], [-1.96, 1.8, 0], [-1.04, 1.9, 2], [0.02, 1.64, 4]];
  function drawHome(c, time) {
    begin(c, time);
    const g = c.ctx, { x, y, R } = home;
    if (!home.low) {
      for (const [sx, sy, q] of [[-2.4, -0.8, 0.14], [1.2, -1.2, 0.11], [1, 1.5, 0.18], [-2.2, 2.5, 0.09]]) sparkle(g, x + sx * R, y + sy * R, q * R);
      for (const [bx, by, color] of BALLS) { g.save(); g.translate(x + bx * R, y + by * R); T.ball(g, R * 0.47, color, { still: true }); g.restore(); }
    }
    g.save(); g.translate(x, y); T.head(g, R / 1.77, home.toy, { blink: blink(time), side: -1, wind: time * 1.1, still: true }); g.restore();
  }

  return {
    L, get gate() { return gate; }, layout, draw, setScene, layoutHome, drawHome, onEvents, clear,
    set onHop(f) { onHop = f; }, set onChomp(f) { onChomp = f; },
    // the cup of the next ball: a tap there swaps
    onNext: (px, py) => Math.hypot(px - L.nextAt.x, py - L.nextAt.y) < L.nextAt.r,
    // a screen point → the angle from the cannon (a mouse aims at it)
    angleTo: (px, py) => Math.atan2(L.cannon.y - py, px - L.cannon.x),
  };
}
