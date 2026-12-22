// The drawing of the game: the layout, the cached table with the groove, the toy, the aim, the cannon, what flies and
// sparkles, the spring gauge, the home screen and the levels' pictures. How the toys themselves look is in toys.js, the
// rules are in chain.js; this file only shows them.
//
// - Two canvases: the table and the groove are drawn once per size and level on the lower one; the upper one is cleared
//   and drawn every frame. The chest and the box are sprites too: their shadows are too dear for a frame.
// - Popped balls leave the rules at once; here they stay for their turn in the row (STEP seconds each).
// - Particles live in a fixed pool. The screen never shakes (on a phone it reads as lag).
import { W, H, CANNON, RAINBOW, LEVELS } from './chain.js';
import { makeTrack } from './tracks.js';
import * as T from './toys.js';

const { TAU, ENAMEL } = T;
export const STEP = 0.045;     // seconds between the pops of a row
const CREAM = '#fff6e2', INK = '#4a1c14', GOLD = ['#ffe9a0', '#f2bd4a', '#b87318', '#6e3d0c'];
const HEAD_ON = 0.2;           // the head stands this much further: its collar meets the first ball
const MAXP = 360;
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const nameOf = (c) => (c === RAINBOW ? 'rainbow' : c);
const mainOf = (c) => (c === RAINBOW ? CREAM : ENAMEL[T.COLORS[c]][1]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOut = (k) => 1 - (1 - k) * (1 - k);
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
// which side a head or a tail faces: a vertical run keeps the last one, a change turns it over smoothly
function turner() {
  let to = 1, v = 1;
  return {
    set(angle) { const c = Math.cos(angle); if (Math.abs(c) > 0.3) to = c < 0 ? -1 : 1; v = to; },
    step(angle, dt) { const c = Math.cos(angle); if (Math.abs(c) > 0.3) to = c < 0 ? -1 : 1; v += clamp(to - v, -dt * 9, dt * 9); return v; },
    get side() { return to; },
  };
}

// a level's picture for the map: its groove, the toy on its way, the chest. The width is w CSS px
export function paintThumb(cv, level, w, dpr) {
  const def = LEVELS[level], track = trackOf(level), u = w / (W + 0.4), h = Math.round(u * 11.8), r = u / 2;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  cv.style.width = w + 'px'; cv.style.height = h + 'px';
  const g = cv.getContext('2d');
  T.table(g, cv.width, cv.height, dpr);
  g.scale(dpr, dpr); g.translate(u * 0.2, u * 0.15);
  g.save(); g.scale(u, u); T.groove(g, groovePoints(track), 0.5); g.restore();
  const at = (p, f) => { g.save(); g.translate(p.x * u, p.y * u); f(p); g.restore(); };
  at(chestAt(track), () => T.chest(g, r * 1.25));
  const s0 = track.length * 0.6;
  for (let i = 9; i >= 1; i--) at(track.at(s0 - i - 0.6), () => T.ball(g, r, Math.floor(i * 1.7 + i / 3) % def.colors));
  at(track.at(s0), (p) => T.head(g, r * 1.5, def.toy, { angle: p.angle }));
}

// the spring gauge of the top row. k: how much is still wound, 0..1
export function paintSpring(cv, w, h, dpr, k) {
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
  const g = cv.getContext('2d'), m = h / 2, x0 = h * 0.95, x1 = w - h * 0.45, end = x0 + (x1 - x0) * k;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.lineCap = g.lineJoin = 'round';
  const bar = (q, c, dy = 0) => { g.strokeStyle = c; g.lineWidth = q; g.beginPath(); g.moveTo(h * 0.5, m + dy); g.lineTo(w - h * 0.5, m + dy); g.stroke(); };
  bar(h * 0.86, 'rgba(52,20,24,.3)', h * 0.06); bar(h * 0.8, GOLD[3]); bar(h * 0.74, GOLD[1]); bar(h * 0.56, '#2a1c44');
  // the coil: every turn a dark back and a bright front
  const step = h * 0.24, a = h * 0.19;
  for (const [c, q, d] of [[GOLD[3], 0.17, 0.03], [GOLD[1], 0.12, 0], [GOLD[0], 0.045, -0.03]]) {
    g.strokeStyle = c; g.lineWidth = h * q; g.beginPath();
    for (let x = x0; x < end - step * 0.5; x += step) { g.moveTo(x - step * 0.25, m + a + d * h); g.lineTo(x + step * 0.35, m - a + d * h); }
    g.stroke();
  }
  // the knob at its free end, the key at the fixed one
  const knob = (x, q, pal) => { g.fillStyle = pal[3]; g.beginPath(); g.arc(x, m, q * 1.14, 0, TAU); g.fill(); g.fillStyle = pal[1]; g.beginPath(); g.arc(x, m, q, 0, TAU); g.fill(); g.fillStyle = pal[0]; g.beginPath(); g.arc(x - q * 0.3, m - q * 0.35, q * 0.36, 0, TAU); g.fill(); };
  knob(end, h * 0.25, ENAMEL.red);
  knob(h * 0.5, h * 0.4, ENAMEL.red);
  g.strokeStyle = CREAM; g.lineWidth = h * 0.075;
  for (const s of [-1, 1]) { g.beginPath(); g.arc(h * 0.5 + s * h * 0.115, m - h * 0.09, h * 0.095, 0, TAU); g.stroke(); }
  g.beginPath(); g.moveTo(h * 0.5, m - h * 0.02); g.lineTo(h * 0.5, m + h * 0.24); g.stroke();
}

// the game's name: enamel letters with a cream edge
export function nameCanvas(cv, text, size, family, u) {
  const g = cv.getContext('2d'), s = size * u, font = `900 ${s}px ${family}`, chars = [...text], pad = s * 0.24;
  g.font = font;
  const ws = chars.map((ch) => g.measureText(ch).width + s * 0.025), w = ws.reduce((a, b) => a + b, 0);
  cv.width = Math.ceil(w + pad * 2); cv.height = Math.ceil(s * 1.5);
  cv.style.width = cv.width / u + 'px'; cv.style.height = cv.height / u + 'px';
  g.font = font; g.lineJoin = 'round';
  const run = (f) => { let x = pad; chars.forEach((ch, i) => { g.save(); g.translate(x + ws[i] / 2, s * (i % 2 ? 1.05 : 1)); g.rotate(i % 2 ? 0.035 : -0.04); f(ch, -ws[i] / 2, ENAMEL[T.COLORS[i % 5]]); g.restore(); x += ws[i]; }); };
  g.save(); g.shadowColor = 'rgba(52,20,24,.45)'; g.shadowBlur = s * 0.08; g.shadowOffsetY = s * 0.06;
  g.lineWidth = s * 0.34; g.strokeStyle = GOLD[3]; run((ch, x) => g.strokeText(ch, x, 0)); g.restore();
  g.lineWidth = s * 0.29; g.strokeStyle = GOLD[1]; run((ch, x) => g.strokeText(ch, x, 0));
  g.lineWidth = s * 0.22; g.strokeStyle = CREAM; run((ch, x) => g.strokeText(ch, x, 0));
  run((ch, x, c) => {
    g.lineWidth = s * 0.05; g.strokeStyle = c[3]; g.strokeText(ch, x, 0);
    const f = g.createLinearGradient(0, -s * 0.78, 0, s * 0.12); f.addColorStop(0, c[0]); f.addColorStop(0.35, c[1]); f.addColorStop(1, c[2]);
    g.fillStyle = f; g.fillText(ch, x, 0);
  });
}

export function createView() {
  const L = { u: 40, fx: 0, fy: 0, w: 0, h: 0, cannon: { x: 0, y: 0 }, nextAt: { x: 0, y: 0, r: 0 } };
  let dpr = 1, bgc = null, wood = null, dirty = true;
  let scene = 'home', track = null, chest = { x: 0, y: 0 }, gate = { x: 0, y: 0, angle: 0, k: 1 };
  const sprites = new Map();
  const X = (x) => L.fx + x * L.u, Y = (y) => L.fy + y * L.u;

  // ---------- layout ----------
  function layout(c, win, back) {
    dpr = c.dpr; bgc = back;
    const top = win.top + 58 * win.ui, bottom = win.h - win.insets.b;
    const availW = win.w - win.insets.l - win.insets.r - 8;
    // the finger's room under the cannon: on a tall phone at least a thumb's height
    const finger = Math.min(110, Math.max(20, (bottom - top) * 0.09)), availH = bottom - top - finger;
    L.w = win.w; L.h = win.h;
    L.u = Math.min(availW / W, availH / H, 66);
    L.fx = Math.round((win.w - W * L.u) / 2);
    L.fy = Math.round(top + Math.max(0, (availH - H * L.u) * 0.3));
    L.cannon.x = X(CANNON.x); L.cannon.y = Y(CANNON.y);
    L.nextAt.x = L.cannon.x + L.u * 1.175; L.nextAt.y = L.cannon.y + L.u * 0.65; L.nextAt.r = Math.max(26, L.u * 0.7);
    sprites.clear(); T.cache.clear(); wood = null; dirty = true;
    if (track) places();
  }
  function setScene(name, game) {
    scene = name; dirty = true;
    if (game) { track = game.track; places(); }
  }
  function places() {
    chest = chestAt(track);
    // the box covers the groove's start; off the screen's edge it peeks in by a half
    const p = track.at(0), inner = p.x > 2 && p.y > 2;
    gate = { x: Math.max(p.x, -L.fx / L.u + 0.12), y: Math.max(p.y, 0.45), angle: p.angle, k: inner ? 0.62 : 1 };
    gate.s = Math.max(0, (gate.x - p.x) * Math.cos(p.angle) + (gate.y - p.y) * Math.sin(p.angle));   // what is before it is still in the box
  }
  function build() {
    dirty = false;
    const g = bgc.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (!wood) { wood = T.canvas(bgc.W, bgc.H); T.table(wood.getContext('2d'), bgc.W, bgc.H, dpr); }
    g.drawImage(wood, 0, 0);
    if (scene === 'home') {
      if (home.track) { g.setTransform(dpr, 0, 0, dpr, 0, 0); T.groove(g, home.pts, home.r); }
      return;
    }
    const k = L.u * dpr;
    g.setTransform(k, 0, 0, k, L.fx * dpr, L.fy * dpr);
    T.groove(g, groovePoints(track), 0.5);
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
  function drawChest(g, x, y, r, open, shake) {
    const q = Math.round(clamp(open, 0, 1) * 8);
    g.save(); g.translate(x + shake * r * 0.12, y); g.rotate(shake * 0.05);
    put(g, sprite(`chest${q}:${r.toFixed(1)}`, r * 3.2, r * 3.6, (b) => T.chest(b, r, { open: q / 8 })));
    g.restore();
  }
  const drawBall = (g, x, y, color, opt, k = 1) => { g.save(); g.translate(x, y); if (k !== 1) g.scale(k, k); T.ball(g, L.u / 2, nameOf(color), k === 1 ? opt : { ...opt, zoom: k }); g.restore(); };

  // ---------- what flies ----------
  // kind: 0 — a chip of enamel, 1 — a ring, 2 — a spark, 3 — confetti, 4 — a coin, 5 — a flash
  const P = Array.from({ length: MAXP }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, t: 0, turn: 0, life: 1, r: 0.1, c: '#fff', kind: 0 }));
  let pNext = 0;
  function spawn(x, y, vx, vy, life, r, c, kind = 0) {
    const p = P[pNext]; pNext = (pNext + 1) % MAXP;
    p.on = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.t = 0; p.life = life; p.turn = Math.random() * TAU; p.r = r; p.c = c; p.kind = kind;
  }
  function chips(x, y, color, n = 9) {
    const pal = color === RAINBOW ? [CREAM, GOLD[1], GOLD[2]] : ENAMEL[T.COLORS[color]];
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + Math.random() * 0.6, v = 3.4 + Math.random() * 4;
      spawn(x, y, Math.cos(a) * v, Math.sin(a) * v - 2, 0.42 + Math.random() * 0.25, 0.11 + Math.random() * 0.09, i % 4 === 3 ? GOLD[1] : pal[i % 3]);
    }
    spawn(x, y, 0, 0, 0.16, 0.8, '#fff', 5);
    spawn(x, y, 0, 0, 0.3, 0.5, pal[0], 1);
  }
  function sparks(x, y, n, v) {
    for (let i = 0; i < n; i++) { const a = i / n * TAU + Math.random() * 0.5, q = v * (0.6 + Math.random() * 0.7); spawn(x, y, Math.cos(a) * q, Math.sin(a) * q, 0.18 + Math.random() * 0.16, 0.05, i % 2 ? '#fff3b0' : '#ffb52e', 2); }
  }
  function confetti() {
    for (let i = 0; i < 90; i++) spawn(Math.random() * W, -1 - Math.random() * 7, (Math.random() - 0.5) * 2, 4 + Math.random() * 3, 3.4, 0.13 + Math.random() * 0.08, ENAMEL[T.COLORS[i % 5]][1], 3);
  }
  function drawParticles(g, dt) {
    const u = L.u;
    for (const p of P) {
      if (!p.on) continue;
      p.t += dt;
      if (p.t >= p.life) { p.on = false; continue; }
      const k = p.t / p.life;
      if (p.kind === 1) {
        g.strokeStyle = p.c; g.globalAlpha = 1 - k; g.lineWidth = Math.max(1, u * 0.12 * (1 - k));
        g.beginPath(); g.arc(X(p.x), Y(p.y), u * p.r * (0.7 + easeOut(k) * 1.1), 0, TAU); g.stroke(); continue;
      }
      if (p.kind === 5) { g.fillStyle = p.c; g.globalAlpha = 0.85 * (1 - k); g.beginPath(); g.arc(X(p.x), Y(p.y), u * p.r * (0.5 + 0.5 * k), 0, TAU); g.fill(); continue; }
      p.vy += [16, 0, 0, 0.6, 20][p.kind] * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const x = X(p.x), y = Y(p.y), q = u * p.r;
      g.globalAlpha = p.kind === 3 ? Math.min(1, (1 - k) * 4) : 1 - k * k;
      if (p.kind === 2) { g.strokeStyle = p.c; g.lineWidth = q; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x - p.vx * u * 0.045, y - p.vy * u * 0.045); g.stroke(); continue; }
      if (p.kind === 4) {
        const w = q * Math.max(0.2, Math.abs(Math.cos(p.turn + p.t * 9)));
        g.fillStyle = GOLD[2]; g.beginPath(); g.ellipse(x, y + q * 0.15, w, q, 0, 0, TAU); g.fill(); g.fillStyle = '#ffce3a'; g.beginPath(); g.ellipse(x, y, w * 0.9, q * 0.9, 0, 0, TAU); g.fill(); continue;
      }
      const a = p.turn + p.t * (p.kind === 3 ? 3 : 9), flat = p.kind === 3 ? Math.cos(p.turn + p.t * 7) : 0.8, c = Math.cos(a) * q, s = Math.sin(a) * q;
      g.fillStyle = p.c; g.beginPath(); g.moveTo(x + c * 1.3, y + s * 1.3); g.lineTo(x - s * flat, y + c * flat); g.lineTo(x - c, y - s); if (p.kind === 3) g.lineTo(x + s * flat, y - c * flat); g.fill();
    }
    g.globalAlpha = 1;
  }

  // ---------- events from the rules ----------
  const pops = [];      // { x, y, c, t } — popped, waiting for their turn
  const ripples = [];   // { x, y, t, a } — the chain springs about this place
  const floats = [];    // { x, y, text, t, n }
  const seen = new Map();   // id → { s, v } of the last frame: what rolls back leaves a trail
  const headTurn = turner(), tailTurn = turner();
  let recoil = -9, swapAt = -9, startled = -9, clock = 0, lid = 0, winding = 0, rolling = false, end = null, blinkAt = 2, chomp = 0, started = false;
  const ripple = (x, y, t, a) => { ripples.push({ x, y, t, a }); if (ripples.length > 5) ripples.shift(); };
  function onEvents(game, events, time) {
    for (const e of events) switch (e.type) {
      case 'fire': recoil = time; for (let i = 0; i < 5; i++) spawn(CANNON.x + Math.cos(game.angle) * 1.3, CANNON.y - Math.sin(game.angle) * 1.3, Math.cos(game.angle) * 5 + (Math.random() - 0.5) * 4, -Math.sin(game.angle) * 5 + (Math.random() - 0.5) * 4, 0.2, 0.05, '#fff3b0', 2); break;
      case 'swap': swapAt = time; break;
      case 'insert': ripple(e.x, e.y, time, 0.1); break;
      case 'pop': {
        pops.push({ x: e.x, y: e.y, c: e.color, t: time + e.i * STEP });
        if (e.i === 0) { ripple(e.x, e.y, time + e.n * STEP, 0.2); startled = time; }
        break;
      }
      case 'rollback': spawn(e.x, e.y, 0, 0, 0.3, 0.6, mainOf(e.color), 1); break;
      case 'clack': sparks(e.x, e.y, rolling ? 16 : 7, rolling ? 9 : 5); if (rolling) { spawn(e.x, e.y, 0, 0, 0.18, 0.7, '#fff3b0', 5); ripple(e.x, e.y, time, 0.24); } break;
      case 'chain': floats.push({ x: clamp(e.x, 1.2, W - 1.2), y: Math.max(1.2, e.y - 0.7), text: `×${e.n}`, n: e.n, t: time + 0.06 }); break;
      case 'gap': spawn(e.x, e.y, 0, 0, 0.4, 0.8, CREAM, 1); sparks(e.x, e.y, 8, 6); break;
      case 'bonus':
        if (e.bonus === 'bomb') { spawn(e.x, e.y, 0, 0, 0.22, 2.2, '#ffe08a', 5); spawn(e.x, e.y, 0, 0, 0.4, 1.6, '#ff8a1c', 1); sparks(e.x, e.y, 18, 13); } else spawn(e.x, e.y, 0, 0, 0.5, 1.2, CREAM, 1);
        break;
      case 'springOut': startled = time; break;
      case 'won': {
        const t = game.tail && game.track.at(game.tail.s);
        if (t) { sparks(t.x, t.y, 12, 8); for (let i = 0; i < 8; i++) spawn(t.x, t.y, (Math.random() - 0.5) * 8, -3 - Math.random() * 4, 0.7, 0.14, GOLD[i % 3], 0); }
        end = { won: true, t: time, x: e.x, y: e.y, side: headTurn.side, landed: 0 }; confetti(); break;
      }
      case 'failed': end = { won: false, t: time, x: e.x, y: e.y, side: chest.x < e.x - 0.1 ? -1 : chest.x > e.x + 0.1 ? 1 : headTurn.side }; chomp = 0; break;
    }
  }
  function clear() {
    pops.length = ripples.length = floats.length = 0; seen.clear();
    for (const p of P) p.on = false;
    recoil = swapAt = startled = -9; lid = winding = 0; end = null; rolling = false; started = false;
  }

  // ---------- the frame ----------
  let last = 0;
  function begin(c, time) {
    if (dirty) build();
    const g = c.ctx, dt = clamp(time - last, 0, 0.05); last = time; clock = time;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, c.W, c.H); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return dt;
  }
  const blink = (time) => { if (time > blinkAt + 0.16) blinkAt = time + 1.6 + Math.random() * 2.8; return time < blinkAt ? 0 : Math.sin(clamp((time - blinkAt) / 0.16, 0, 1) * Math.PI); };
  // the place of an item, with the springing of the chain
  function place(s, time) {
    let p = track.at(s), ds = 0;
    for (const q of ripples) {
      const age = time - q.t; if (age < 0 || age > 0.6) continue;
      const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy); if (d > 3.2) continue;
      ds += q.a * Math.exp(-age * 7) * Math.sin(age * 27) * (1 - d / 3.2) * (dx * Math.cos(p.angle) + dy * Math.sin(p.angle) < 0 ? -1 : 1);
    }
    if (ds) p = track.at(s + ds);
    return p;
  }

  function draw(c, game, { time, hint = false }) {
    const dt = begin(c, time), g = c.ctx, u = L.u, r = u / 2, items = game.items;
    const headItem = items[0], over = game.over;
    // the chest gets uneasy as the toy comes near
    const want = end && !end.won ? 1 : game.danger > 0 ? 0.25 + game.danger * 0.5 : 0;
    lid += clamp(want - lid, -dt * 2.5, dt * (end ? 7 : 2.5));
    const shake = end && !end.won ? (time - end.t < 1.7 ? Math.sin(time * 30) * 0.8 : 0) : game.danger > 0.35 ? Math.sin(time * 26) * Math.max(0, Math.sin(time * 4)) * 0.7 : 0;
    if (game.danger > 0 && !end) {
      const k = 0.5 + 0.5 * Math.sin(time * (5 + game.danger * 6));
      const glow = sprite('glow', u * 2.4, u * 2.4, (b) => { const f = b.createRadialGradient(0, 0, u, 0, 0, u * 2.4); f.addColorStop(0, 'rgba(255,60,30,.75)'); f.addColorStop(1, 'rgba(255,60,30,0)'); b.fillStyle = f; b.fillRect(-u * 2.4, -u * 2.4, u * 4.8, u * 4.8); });
      g.save(); g.globalAlpha = 0.35 + 0.6 * k; g.translate(X(chest.x), Y(chest.y)); put(g, glow); g.restore();
    }
    drawChest(g, X(chest.x), Y(chest.y), r, lid, shake);

    // two edges of one colour pull at each other through the gap
    for (let i = 0; i < items.length - 1; i++) {
      const a = items[i], b = items[i + 1];
      if (!a.roll || a.s - b.s < 1.3) continue;
      g.fillStyle = mainOf(a.color); g.globalAlpha = 0.55 + 0.4 * Math.sin(time * 22);
      const n = Math.min(40, Math.floor((a.s - b.s - 1) / 0.42)), run = (time * 5) % 1;
      for (let k = 0; k < n; k++) { const p = track.at(a.s - 0.6 - (k + run) * 0.42); g.beginPath(); g.arc(X(p.x), Y(p.y), u * 0.09, 0, TAU); g.fill(); }
      g.globalAlpha = 1;
    }
    // the toy from its tail to its head; the balls getting in are drawn over the rest
    rolling = false;
    const inward = [];
    for (let i = items.length - 1; i >= 1; i--) {
      const it = items[i];
      if (it.s < gate.s - 0.4) continue;
      const was = seen.get(it.id), v = was && dt > 0 ? (it.s - was.s) / dt : 0;
      if (was) was.s = it.s; else seen.set(it.id, { s: it.s });
      if (it.kind === 'tail') {
        if (end && end.won) continue;
        const p = place(it.s, time);
        g.save(); g.translate(X(p.x), Y(p.y)); T.tail(g, r, game.toy, { turn: time * (game.slowT > 0 ? 1.4 : 4), angle: p.angle, flip: tailTurn.step(p.angle, dt) }); g.restore();
        continue;
      }
      if (it.w < 1 && it.from) { inward.push(it); continue; }
      const p = place(it.s, time), opt = { roll: it.s * 2, dir: p.angle, bonus: it.bonus };
      if (v < -1.8) {   // rolling back: a trail where it has just been
        rolling = true;
        for (const [d, a] of [[0.75, 0.14], [0.5, 0.22], [0.25, 0.34]]) { const q = track.at(it.s + d); g.globalAlpha = a; drawBall(g, X(q.x), Y(q.y), it.color, opt); }
        g.globalAlpha = 1;
      }
      const fading = it.bonus && it.bonusT < 2.5 && Math.sin(time * 14) > 0.2;   // the bonus is about to go
      if (fading) opt.bonus = null;
      drawBall(g, X(p.x), Y(p.y), it.color, opt);
      if (it.bonus && !fading) { g.strokeStyle = CREAM; g.globalAlpha = 0.45 + 0.4 * Math.sin(time * 6 + it.id); g.lineWidth = u * 0.06; g.beginPath(); g.arc(X(p.x), Y(p.y), u * 0.53, 0, TAU); g.stroke(); g.globalAlpha = 1; }
    }
    for (const it of inward) { const p = track.at(it.s), k = easeOut(it.w); drawBall(g, X(it.from.x + (p.x - it.from.x) * k), Y(it.from.y + (p.y - it.from.y) * k), it.color, { roll: it.s * 2, dir: p.angle }); }
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i], age = time - p.t;
      if (age < 0) { drawBall(g, X(p.x), Y(p.y), p.c, {}, 1 + 0.12 * Math.max(0, 1 + age / 0.09)); continue; }
      pops.splice(i, 1); chips(p.x, p.y, p.c);
    }
    const inside = !end && game.rushTo > 0 && headItem.s < gate.s + 2.2;   // driving out: under the box's gate
    if (inside) drawHead(g, game, headItem, time, dt);
    // the box over the start; it hops while the toy rushes out
    {
      const hop = game.rushTo > 0 && !over ? Math.sin(time * 34) * u * 0.02 : 0, q = r * gate.k;
      g.save(); g.translate(X(gate.x) + hop, Y(gate.y) - hop);
      put(g, sprite(`box${q.toFixed(2)}:${gate.angle.toFixed(3)}`, q * 3.4, q * 3.4, (b) => T.box(b, q, { angle: gate.angle, key: false })));
      // its key turns as quick as the spring drives: a short toy is hurried, and that is seen here
      winding = (winding + dt * (over ? 0 : game.backT > 0 ? -5 : Math.min(13, 1 + game.haste() * 1.1) * (game.slowT > 0 ? 0.35 : 1) * (game.spring > 0 ? 1 : 0))) % TAU;
      g.rotate(winding - 0.6); put(g, sprite(`key${q.toFixed(2)}`, q, q, (b) => T.boxKey(b, q))); g.restore();
    }
    if (!end && !inside) drawHead(g, game, headItem, time, dt);

    if (!over) drawAim(g, game, time);
    for (const s of game.shots) {
      for (let k = 3; k >= 1; k--) { g.globalAlpha = 0.24 / k; drawBall(g, X(s.x - s.dx * 0.34 * k), Y(s.y - s.dy * 0.34 * k), s.color, {}, 1 - k * 0.12); }
      g.globalAlpha = 1; drawBall(g, X(s.x), Y(s.y), s.color, { roll: s.y * 1.4, dir: Math.atan2(s.dy, s.dx) });
    }
    drawCannon(g, game, time);
    drawBonus(g, game, time);
    if (end) drawEnd(g, game, time);
    drawParticles(g, dt);
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i], age = time - f.t;
      if (age < 0) continue;
      if (age > 0.95) { floats.splice(i, 1); continue; }
      const pop = age < 0.12 ? age / 0.12 * 1.25 : 1 + 0.25 * Math.max(0, 1 - (age - 0.12) / 0.12), size = u * Math.min(1.9, 0.8 + f.n * 0.2);
      g.save(); g.translate(X(f.x), Y(f.y) - easeOut(age / 0.95) * u * 1.1); g.scale(pop, pop); g.rotate(-0.08);
      g.globalAlpha = age > 0.6 ? 1 - (age - 0.6) / 0.35 : 1;
      g.font = `900 ${size.toFixed(1)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = size * 0.34; g.strokeStyle = INK; g.strokeText(f.text, 0, 0); g.lineWidth = size * 0.2; g.strokeStyle = CREAM; g.strokeText(f.text, 0, 0);
      g.fillStyle = f.n > 3 ? '#8436cf' : f.n > 2 ? '#ee2f33' : '#f08300'; g.fillText(f.text, 0, 0); g.restore();
    }
    if (hint) drawHint(g, time);
  }

  function drawHead(g, game, it, time, dt) {
    const p = place(it.s + HEAD_ON, time);
    if (!started) { started = true; headTurn.set(p.angle); }
    const alone = game.head.alone || game.items.length < 2 || game.items[1].kind === 'tail';
    const since = time - startled, mood = since < 0.8 ? 'surprised' : game.danger > 0 ? 'danger' : alone && it.s > 2 ? 'alone' : 'calm';
    const look = mood === 'surprised' && since > 0.12 ? [-0.95, 0.1] : mood === 'calm' ? [0.45 + 0.4 * Math.sin(time * 0.9), 0.25 * Math.sin(time * 1.3)] : undefined;
    const opt = { mood, t: time, blink: mood === 'surprised' ? 0 : blink(time), look, angle: p.angle, flip: headTurn.step(p.angle, dt) };
    if (mood === 'danger') opt.jaw = 0.3 + 0.35 * Math.abs(Math.sin(time * 5));
    g.save(); g.translate(X(p.x), Y(p.y)); T.head(g, L.u / 2, game.toy, opt); g.restore();
  }

  // won: the head hops away on its spring; failed: it jumps on the chest and munches the gold
  function drawEnd(g, game, time) {
    const u = L.u, r = u / 2, age = time - end.t, side = end.side;
    if (end.won) {
      const HOP = 0.52, n = Math.floor(age / HOP), k = (age % HOP) / HOP, air = 4 * k * (1 - k);
      const x = end.x + side * (age * 2.6 + age * age * 0.9), y = end.y - air * 1.7, floor = end.y + 0.75;
      if (n > end.landed) { end.landed = n; sparks(x, floor, 6, 4); onHop(n); }
      if (X(x) < -u * 3 || X(x) > L.w + u * 3) return;
      const len = 0.42 + 0.75 * Math.min(1, air * 1.6), sq = air < 0.25 ? 1 - (0.25 - air) * 0.7 : 1;
      g.fillStyle = `rgba(52,20,24,${0.3 - air * 0.18})`; g.beginPath(); g.ellipse(X(x), Y(floor), u * (0.7 - air * 0.25), u * 0.18, 0, 0, TAU); g.fill();
      // the spring that was hidden in its neck
      const top = Y(y) + r * 0.9, h = len * u;
      g.lineCap = g.lineJoin = 'round';
      for (const [c, w] of [[GOLD[3], 0.17], [GOLD[1], 0.11], [GOLD[0], 0.035]]) { g.strokeStyle = c; g.lineWidth = u * w; g.beginPath(); for (let i = 0; i <= 8; i++) g.lineTo(X(x) + (i % 2 ? 0.34 : -0.34) * u, top + h * i / 8); g.stroke(); }
      g.save(); g.translate(X(x), Y(y)); g.scale(2 - sq, sq); g.rotate(side * (0.12 - 0.3 * k) + (n % 2 ? 0.1 : -0.1));
      T.head(g, r * 1.1, game.toy, { mood: 'eat', t: 0, jaw: 0.35 + 0.4 * air, angle: side < 0 ? Math.PI : 0, flip: side }); g.restore();
      return;
    }
    const k = Math.min(1, age / 0.38), e = easeOut(k), tx = chest.x - side * 0.35, ty = chest.y - 0.95;
    const x = end.x + (tx - end.x) * e, y = end.y + (ty - end.y) * e - Math.sin(k * Math.PI) * 1.1, n = Math.floor((age - 0.38) / 0.35);
    if (k === 1 && n >= chomp && chomp < 5) { chomp = n + 1; for (let i = 0; i < 6; i++) spawn(chest.x + (Math.random() - 0.5) * 1.4, chest.y - 0.5, (Math.random() - 0.5) * 7, -5 - Math.random() * 5, 0.9, 0.19, GOLD[1], 4); onChomp(n); }
    g.save(); g.translate(X(x), Y(y)); T.head(g, r * (1 + 0.18 * e), game.toy, { mood: 'eat', t: time, angle: side < 0 ? Math.PI - 0.3 : 0.3, flip: side }); g.restore();
  }
  let onHop = () => {}, onChomp = () => {};

  // the line of the aim in the colour of the ball, and the place in the chain where it gets in
  function drawAim(g, game, time) {
    const u = L.u, { pts, len, hit } = game.path(), color = game.current;
    const dot = sprite(`dot${color}`, u * 0.16, u * 0.16, (b) => { b.fillStyle = 'rgba(74,28,20,.55)'; b.beginPath(); b.arc(0, u * 0.015, u * 0.14, 0, TAU); b.fill(); b.fillStyle = CREAM; b.beginPath(); b.arc(0, 0, u * 0.12, 0, TAU); b.fill(); b.fillStyle = color === RAINBOW ? '#ff5aa0' : mainOf(color); b.beginPath(); b.arc(0, 0, u * 0.085, 0, TAU); b.fill(); });
    const gap = 0.5, far = hit ? len - 0.45 : Math.min(len, 20);   // a shot that flies away: only the beginning of its way
    let d = 1.75 + (time * 1.7) % gap, from = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay);
      for (; d < Math.min(from + l, far); d += gap) { const k = (d - from) / l; g.save(); if (!hit) g.globalAlpha = 1 - d / far; g.translate(X(ax + (bx - ax) * k), Y(ay + (by - ay) * k)); put(g, dot); g.restore(); }
      from += l;
    }
    if (!hit) return;
    const i = game.items.findIndex((it) => it.id === hit.id), it = game.items[i], ahead = hit.ahead && it.kind !== 'head';
    g.globalAlpha = 0.5; drawBall(g, X(hit.x), Y(hit.y), color, {}, 0.92); g.globalAlpha = 1;
    // a bright wedge across the groove between the two balls
    const p = track.at(it.s + (ahead ? 0.5 : -0.5)), pulse = 0.5 + 0.5 * Math.sin(time * 9), h = u * (0.6 + 0.05 * pulse);
    g.save(); g.translate(X(p.x), Y(p.y)); g.rotate(p.angle);
    g.lineCap = 'round';
    for (const [c, w] of [[INK, 0.26], [CREAM, 0.18], [color === RAINBOW ? '#ff5aa0' : mainOf(color), 0.09]]) { g.strokeStyle = g.fillStyle = c; g.lineWidth = u * w; g.beginPath(); g.moveTo(0, -h); g.lineTo(0, h); g.stroke(); for (const s of [-1, 1]) { g.beginPath(); g.arc(0, s * h, u * (w * 0.5 + 0.05), 0, TAU); g.fill(); } }
    g.restore();
  }

  function drawCannon(g, game, time) {
    const r = L.u / 2, back = Math.max(0, 1 - (time - recoil) / 0.2), swap = (time - swapAt) / 0.18, angle = -game.angle, moving = swap < 1;
    const idle = game.over || moving;
    g.save(); g.translate(L.cannon.x, L.cannon.y);
    T.cannon(g, r, { angle, recoil: back, color: idle || time - recoil < 0.07 ? null : nameOf(game.current), next: game.over || moving ? null : nameOf(game.next) });
    if (moving && !game.over) {   // the two change places
      const e = easeOut(clamp(swap, 0, 1)), a = [Math.cos(angle) * r * 1.28, Math.sin(angle) * r * 1.28], b = [r * 2.35, r * 1.3];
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
      const u = L.u, x = L.cannon.x - u * (2.3 + i * 1.6), y = L.cannon.y + u * 0.2, r = u * 0.66;
      g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = u * 0.24; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
      g.strokeStyle = GOLD[1]; g.lineWidth = u * 0.14; g.beginPath(); g.arc(x, y, r, -TAU / 4, -TAU / 4 + TAU * clamp(left / all, 0.01, 1)); g.stroke();
      drawBall(g, x, y, color, { bonus });
      const size = u * 0.52; g.font = `900 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = size * 0.3; g.strokeStyle = CREAM; g.strokeText(String(Math.ceil(left)), x, y - u * 1.08); g.fillStyle = INK; g.fillText(String(Math.ceil(left)), x, y - u * 1.08);
    });
  }
  // the first level: a finger sliding under the cannon, arrows both ways
  function drawHint(g, time) {
    const u = L.u, y = Math.min(L.h - u * 0.6, L.cannon.y + u * 1.85), x = L.cannon.x + Math.sin(time * 2.2) * u * 1.6;
    g.lineCap = g.lineJoin = 'round';
    for (const [c, w] of [[INK, 0.24], [CREAM, 0.13]]) {
      g.strokeStyle = c; g.lineWidth = u * w; g.beginPath();
      for (const s of [-1, 1]) { const a = L.cannon.x + s * u * 2.7; g.moveTo(a - s * u * 0.25, y - u * 0.25); g.lineTo(a, y); g.lineTo(a - s * u * 0.25, y + u * 0.25); }
      g.stroke();
    }
    g.fillStyle = INK; g.beginPath(); g.arc(x, y, u * 0.42, 0, TAU); g.fill(); g.fillStyle = CREAM; g.beginPath(); g.arc(x, y, u * 0.36, 0, TAU); g.fill(); g.fillStyle = '#f2bd4a'; g.beginPath(); g.arc(x, y, u * 0.2, 0, TAU); g.fill();
  }

  // ---------- the home screen ----------
  // a ring of a groove between the name and the play button: the duck and the dragon chase each other round the chest.
  // On a low screen only their heads, beside the button. (y0, y1: the free height, CSS px)
  const home = { track: null, pts: [], r: 16, cy: 0, turns: [turner(), turner(), turner(), turner()] };
  function layoutHome(y0, y1) {
    const h = y1 - y0 - 16, w = Math.min(L.w - 34, 460, h * 1.5);
    home.cy = (y0 + y1) / 2; dirty = true;
    if (h < 150) { home.track = null; home.r = clamp(L.h * 0.06, 14, 34); return; }
    const r = clamp(Math.min(w, h * 1.1) / 19, 9, 22), a = w / 2 - r * 1.4, b = Math.min(h / 2, w * 0.46) - r * 1.4, pts = [];
    for (let i = -2; i <= 34; i++) { const t = i / 32 * TAU, q = 1 - 0.09 * Math.cos(4 * t) - 0.05; pts.push([L.w / 2 + Math.cos(t) * a * q * 1.1, home.cy + Math.sin(t) * b * q * 1.1]); }
    home.r = r; home.track = makeTrack(pts);
    const all = home.track.length; let s = 0, e = all;   // the two spare steps at both ends: the ring closes from step 2 to step 34
    const near = (p, q) => Math.hypot(p.x - q[0], p.y - q[1]) < 1.5;
    while (s < all && !near(home.track.at(s), pts[2])) s += 0.5;
    while (e > 0 && !near(home.track.at(e), pts[34])) e -= 0.5;
    home.from = s; home.len = e - s; home.pts = [];
    for (let q = s; q <= e + 2; q += 2) { const p = home.track.at(q); home.pts.push([p.x, p.y]); }
  }
  function drawHome(c, time) {
    const dt = begin(c, time), g = c.ctx, r = home.r;
    if (!home.track) {
      T.TOYS.forEach((toy, i) => { g.save(); g.translate(L.w * (i ? 0.8 : 0.2), L.h * 0.52); T.head(g, r, toy, { t: time, blink: blink(time + i * 0.7), angle: i ? Math.PI : 0 }); g.restore(); });
      return;
    }
    const at = (s) => home.track.at(home.from + ((s % home.len) + home.len) % home.len);
    const n = Math.max(3, Math.floor((home.len / 2 / r - 8.6) / 2));   // balls in each, a little way left between the two
    drawChest(g, L.w / 2, home.cy + r * 0.4, r * 1.35, 0.5 + 0.5 * Math.sin(time * 0.8), 0);
    T.TOYS.forEach((toy, i) => {
      const s0 = time * r * 1.5 + i * home.len / 2, one = (s, f) => { const p = at(s); g.save(); g.translate(p.x, p.y); f(p); g.restore(); };
      const te = s0 - r * (2.4 + n * 2);
      one(te, (p) => T.tail(g, r, toy, { turn: time * 4, angle: p.angle, flip: home.turns[i + 2].step(p.angle, dt) }));
      for (let k = n - 1; k >= 0; k--) one(s0 - r * (2.4 + k * 2), (p) => T.ball(g, r, (k * 2 + (k >> 2) + i) % 5, { roll: s0 / r - k * 2, dir: p.angle }));
      one(s0, (p) => T.head(g, r, toy, { t: time, blink: i ? 0 : blink(time), angle: p.angle, flip: home.turns[i].step(p.angle, dt), look: [0.5 + 0.4 * Math.sin(time + i), 0.2 * Math.sin(time * 1.4)] }));
    });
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
