// The drawing: the layout of the field on the screen, the cached background, the bubbles as sprites at the canvas's
// density, the aim line with its bounces and the ghost bubble where the shot will stay, the cannon, the pops, falls and
// sparkles. The rules are in core.js; this file only shows them.
//
// - Two canvases (the Bounce lesson, "washed out" and "blurry"): the background and the field's frame are drawn once
//   per size on the lower one; the upper one is cleared and drawn every frame, at full density (client.js).
// - Popped and fallen bubbles leave the field in the rules at once; here they stay until their turn in the cascade:
//   a pop goes STEP seconds after the one before it, what falls goes after the last pop.
// - No garbage in a frame: particles live in a fixed pool, colours are strings made once.
// - Nothing in the background looks like a bubble (the owner's rule for the family games: nothing like a game object
//   behind the game): soft diagonal light, no circles or dots.
import { W, H, RH, LINE_Y, CANNON, COLORS, STONE, BOMB, RAINBOW, EMPTY, cellX, cellY, rowLen, lowest, LIMIT } from './core.js';

export const STEP = 0.05;   // seconds between the pops of a cascade
// the colours: body, light, deep
export const PALETTE = [
  ['#ff3550', '#ffc0b4', '#8e0a28'],   // red
  ['#ffc414', '#fff4a8', '#b05f00'],   // yellow
  ['#2fcf55', '#c8ffb4', '#0b6e2c'],   // green
  ['#2e86ff', '#bfe4ff', '#0f2f9c'],   // blue
  ['#b14bff', '#efc8ff', '#55139a'],   // purple
  ['#ff8a1c', '#ffdca4', '#a83c06'],   // orange
];
const FALL_G = 34;          // units per second²
const MAXP = 420;           // particles

const rail0 = (u) => Math.max(5, Math.round(u * 0.2));
function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// one bubble, centred at (0, 0), radius r, on a 2D context
export function paintBubble(g, r, v) {
  if (v === STONE) {
    const b = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.05);
    b.addColorStop(0, '#d9dde6'); b.addColorStop(0.45, '#8f97a8'); b.addColorStop(1, '#3b4152');
    g.fillStyle = b; g.beginPath(); g.arc(0, 0, r * 0.97, 0, Math.PI * 2); g.fill();
    // facets: a few darker chips and a crack
    g.strokeStyle = 'rgba(36,40,54,.55)'; g.lineWidth = r * 0.07; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-r * 0.15, -r * 0.75); g.lineTo(r * 0.05, -r * 0.25); g.lineTo(-r * 0.2, r * 0.15); g.lineTo(r * 0.1, r * 0.6); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(-r * 0.38, -r * 0.42, r * 0.28, r * 0.14, -0.6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(20,22,32,.6)'; g.lineWidth = r * 0.06; g.beginPath(); g.arc(0, 0, r * 0.95, 0, Math.PI * 2); g.stroke();
    return;
  }
  let body, light, deep;
  if (v === BOMB) [body, light, deep] = ['#2b3048', '#8d97c4', '#07080f'];
  else if (v === RAINBOW) [body, light, deep] = ['#ffffff', '#ffffff', '#5a3aa0'];
  else [body, light, deep] = PALETTE[v];
  // the body: lit from the top left, deep at the far edge
  if (v === RAINBOW && g.createConicGradient) {
    const cg = g.createConicGradient(0, 0, 0);
    ['#ff3550', '#ff8a1c', '#ffc414', '#2fcf55', '#2e86ff', '#b14bff', '#ff3550'].forEach((c, i, a) => cg.addColorStop(i / (a.length - 1), c));
    g.fillStyle = cg; g.beginPath(); g.arc(0, 0, r * 0.97, 0, Math.PI * 2); g.fill();
    const shade = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.05, 0, 0, r);
    shade.addColorStop(0, 'rgba(255,255,255,.75)'); shade.addColorStop(0.45, 'rgba(255,255,255,.1)'); shade.addColorStop(1, 'rgba(40,10,80,.45)');
    g.fillStyle = shade; g.fill();
  } else {
    const b = g.createRadialGradient(-r * 0.32, -r * 0.38, r * 0.05, -r * 0.08, -r * 0.1, r * 1.12);
    b.addColorStop(0, light); b.addColorStop(0.42, body); b.addColorStop(0.86, deep); b.addColorStop(1, deep);
    g.fillStyle = b; g.beginPath(); g.arc(0, 0, r * 0.97, 0, Math.PI * 2); g.fill();
  }
  // light coming back from below-right, through the body
  const back = g.createRadialGradient(r * 0.35, r * 0.48, 0, r * 0.35, r * 0.48, r * 0.62);
  back.addColorStop(0, v === BOMB ? 'rgba(120,140,220,.35)' : 'rgba(255,255,255,.38)'); back.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = back; g.beginPath(); g.arc(0, 0, r * 0.97, 0, Math.PI * 2); g.fill();
  // the edge
  g.strokeStyle = 'rgba(10,6,30,.38)'; g.lineWidth = r * 0.06; g.beginPath(); g.arc(0, 0, r * 0.94, 0, Math.PI * 2); g.stroke();
  // the window highlight: a soft curved band and a sharp spot
  g.save(); g.translate(-r * 0.33, -r * 0.42); g.rotate(-0.62);
  const hl = g.createLinearGradient(0, -r * 0.2, 0, r * 0.2);
  hl.addColorStop(0, 'rgba(255,255,255,.95)'); hl.addColorStop(1, 'rgba(255,255,255,.15)');
  g.fillStyle = hl; g.beginPath(); g.ellipse(0, 0, r * 0.4, r * 0.21, 0, 0, Math.PI * 2); g.fill();
  g.restore();
  g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(r * 0.38, -r * 0.5, r * 0.07, 0, Math.PI * 2); g.fill();
  if (v === BOMB) {
    // the fuse cap and the fuse; the spark is drawn live
    g.fillStyle = '#c9a25a'; rr(g, -r * 0.22, -r * 1.02, r * 0.44, r * 0.26, r * 0.07); g.fill();
    g.strokeStyle = '#6b4a22'; g.lineWidth = r * 0.12; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, -r * 0.98); g.quadraticCurveTo(r * 0.12, -r * 1.25, r * 0.36, -r * 1.22); g.stroke();
    g.fillStyle = 'rgba(255,90,70,.9)'; g.beginPath(); g.arc(0, r * 0.08, r * 0.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,220,200,.9)'; g.beginPath(); g.arc(-r * 0.05, r * 0.02, r * 0.07, 0, Math.PI * 2); g.fill();
  }
}

// the levels sheet: a small picture of a level's field
export function paintThumb(cv, grid, w, h, dpr) {
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  cv.style.width = w + 'px'; cv.style.height = h + 'px';
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const rows = Math.max(6, grid.length), u = Math.min(w / W, h / (0.5 + rows * RH + 0.5));
  const ox = (w - W * u) / 2;
  grid.forEach((row, r) => row.forEach((v, c) => {
    if (v === EMPTY) return;
    g.save(); g.translate(ox + cellX(r, c) * u, cellY(r) * u); paintBubble(g, u / 2, v); g.restore();
  }));
}

export function createView() {
  const L = { u: 40, fx: 0, fy: 0, w: 0, h: 0, cannon: { x: 0, y: 0 }, nextAt: { x: 0, y: 0, r: 0 } };
  let dpr = 1, key = '', builtOn = null, bgc = null;
  const sprites = new Map();   // colour → canvas
  let shownTop = 0;            // the ceiling as drawn: it slides down to the rules' top
  let recoil = -9, rainbowAt = -9, swapAt = -9, wonAt = -9;
  const pops = [];             // { x, y, v, t } — waiting for their turn, then popping
  const falls = [];            // { x, y, vx, vy, v, t, landed }
  const floats = [];           // { x, y, text, t }
  const pushes = [];           // { x, y, t } — a bubble that stuck nudges its neighbours
  const P = Array.from({ length: MAXP }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, t: 0, life: 1, r: 0.1, c: '#fff', kind: 0 }));
  let pNext = 0;
  let onLand = () => {};
  const NEXT_DX = -2.35, NEXT_DY = 0.38, NEXT_R = 0.36;

  // ---------- layout ----------
  function layout(c, win, back) {
    dpr = c.dpr; bgc = back;
    const top = win.top + 58 * win.ui, bottom = win.h - win.insets.b;
    const rail = 0.2;
    const availW = win.w - win.insets.l - win.insets.r - 10;
    // the finger's room under the cannon: on a tall phone at least a thumb's height
    const finger = Math.min(110, Math.max(36, (bottom - top) * 0.1));
    const availH = bottom - top - finger;
    L.w = win.w; L.h = win.h;
    L.u = Math.min(availW / (W + rail * 2), availH / H, 66);
    L.fx = Math.round((win.w - W * L.u) / 2);
    L.fy = Math.round(top + Math.max(0, (availH - H * L.u) * 0.25));
    L.cannon.x = L.fx + CANNON.x * L.u; L.cannon.y = L.fy + CANNON.y * L.u;
    L.nextAt.x = L.fx + (CANNON.x + NEXT_DX) * L.u; L.nextAt.y = L.fy + (CANNON.y + NEXT_DY) * L.u; L.nextAt.r = L.u * 0.95;
    const k = [L.u.toFixed(3), c.dpr, c.W, c.H, L.fx, L.fy].join();
    if (k !== key || back.cv !== builtOn) { key = k; builtOn = back.cv; sprites.clear(); build(); }
  }
  const X = (x) => L.fx + x * L.u, Y = (y) => L.fy + y * L.u;

  function sprite(v) {
    let s = sprites.get(v);
    if (!s) {
      const r = L.u / 2, px = Math.ceil(r * 2 * 1.32 * dpr) + 2;
      s = document.createElement('canvas'); s.width = s.height = px;
      const g = s.getContext('2d');
      g.translate(px / 2, px / 2); g.scale(dpr, dpr);
      paintBubble(g, r, v);
      sprites.set(v, s);
    }
    return s;
  }
  function drawBubble(g, v, x, y, k = 1, alpha = 1) {
    const s = sprite(v), w = s.width / dpr * k;
    if (alpha !== 1) g.globalAlpha = alpha;
    g.drawImage(s, x - w / 2, y - w / 2, w, w);
    if (alpha !== 1) g.globalAlpha = 1;
  }

  function build() {
    const u = L.u, g = bgc.ctx;
    g.setTransform(bgc.dpr, 0, 0, bgc.dpr, 0, 0);
    // night violet to deep teal, two soft diagonal light bands
    const base = g.createLinearGradient(0, 0, L.w * 0.3, L.h);
    base.addColorStop(0, '#2a1850'); base.addColorStop(0.45, '#1a1d4a'); base.addColorStop(1, '#0b2a3c');
    g.fillStyle = base; g.fillRect(0, 0, L.w, L.h);
    g.save();
    g.translate(L.w / 2, L.h / 2); g.rotate(-0.5);
    for (const [off, wid, col] of [[-0.18, 0.22, 'rgba(255,120,200,.07)'], [0.22, 0.16, 'rgba(90,220,255,.06)']]) {
      const lg = g.createLinearGradient(0, (off - wid) * L.h, 0, (off + wid) * L.h);
      lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(0.5, col); lg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = lg; g.fillRect(-L.w * 1.5, (off - wid) * L.h, L.w * 3, wid * 2 * L.h);
    }
    g.restore();
    const fx = L.fx, fy = L.fy, fw = W * u, fh = L.h - fy + rail0(u);
    // the field: a darker glass with a soft top light
    const fg = g.createLinearGradient(0, fy, 0, fy + fh);
    fg.addColorStop(0, 'rgba(8,4,26,.62)'); fg.addColorStop(0.7, 'rgba(8,6,30,.48)'); fg.addColorStop(1, 'rgba(8,6,30,.3)');
    g.fillStyle = fg; g.fillRect(fx, fy, fw, fh);
    const sh = g.createLinearGradient(0, fy, 0, fy + u * 1.2);
    sh.addColorStop(0, 'rgba(0,0,0,.35)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh; g.fillRect(fx, fy, fw, u * 1.2);
    // the rails: pearl, lit across, down to the bottom of the screen
    const rail = rail0(u);
    const pearl = (x0, y0, x1, y1) => { const m = g.createLinearGradient(x0, y0, x1, y1); m.addColorStop(0, '#5b3f8c'); m.addColorStop(0.25, '#c9b4f0'); m.addColorStop(0.42, '#fbf4ff'); m.addColorStop(0.62, '#a98ad8'); m.addColorStop(1, '#3a2566'); return m; };
    const side = (x) => {
      g.fillStyle = pearl(x, 0, x + rail, 0); rr(g, x, fy - rail, rail, fh + rail, rail / 2); g.fill();
      g.lineWidth = Math.max(1, rail * 0.1); g.strokeStyle = '#25174a'; g.stroke();
    };
    side(fx - rail); side(fx + fw);
    // the line at the bottom: dashed, soft red
    g.save(); g.setLineDash([u * 0.22, u * 0.18]); g.lineWidth = Math.max(1.5, u * 0.05); g.strokeStyle = 'rgba(255,110,140,.42)';
    g.beginPath(); g.moveTo(fx + 2, Y(LINE_Y)); g.lineTo(fx + fw - 2, Y(LINE_Y)); g.stroke(); g.restore();
    // the cannon's stand: a low pearl dome
    const cx = L.cannon.x, cy = L.cannon.y;
    const dome = g.createLinearGradient(0, cy - u * 0.2, 0, cy + u * 1.1);
    dome.addColorStop(0, '#e9dcff'); dome.addColorStop(0.35, '#9d84d6'); dome.addColorStop(1, '#2c1c56');
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(cx, cy + u * 1.0, u * 1.25, u * 0.22, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = dome; g.beginPath(); g.ellipse(cx, cy + u * 0.95, u * 1.1, u * 0.95, 0, Math.PI, 0); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(30,16,60,.6)'; g.lineWidth = Math.max(1, u * 0.04); g.stroke();
    // the next bubble's cup
    const nx = L.nextAt.x, ny = L.nextAt.y;
    const cup = g.createRadialGradient(nx, ny - u * 0.1, u * 0.1, nx, ny, u * 0.62);
    cup.addColorStop(0, 'rgba(10,4,30,.9)'); cup.addColorStop(0.75, 'rgba(30,18,70,.85)'); cup.addColorStop(1, 'rgba(190,170,240,.9)');
    g.fillStyle = cup; g.beginPath(); g.arc(nx, ny, u * 0.56, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(240,230,255,.55)'; g.lineWidth = Math.max(1, u * 0.05); g.stroke();
    // the swap arrows round the cup
    g.strokeStyle = 'rgba(240,230,255,.7)'; g.lineWidth = Math.max(1.5, u * 0.07); g.lineCap = 'round';
    for (const a0 of [-0.3, Math.PI - 0.3]) {
      g.beginPath(); g.arc(nx, ny, u * 0.75, a0 - 0.9, a0); g.stroke();
      const ax = nx + Math.cos(a0) * u * 0.75, ay = ny + Math.sin(a0) * u * 0.75, d = a0 + Math.PI / 2;
      g.beginPath(); g.moveTo(ax + Math.cos(d - 2.5) * u * 0.18, ay + Math.sin(d - 2.5) * u * 0.18); g.lineTo(ax, ay); g.lineTo(ax + Math.cos(d + 2.6) * u * 0.18, ay + Math.sin(d + 2.6) * u * 0.18); g.stroke();
    }
  }

  // ---------- particles ----------
  function spawn(x, y, vx, vy, life, r, c, kind = 0) {
    const p = P[pNext]; pNext = (pNext + 1) % MAXP;
    p.on = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.t = 0; p.life = life; p.r = r; p.c = c; p.kind = kind;
  }
  function splash(x, y, v, n = 9, speed = 5) {
    const c = v === STONE ? '#b8bfcc' : v === BOMB ? '#ffb070' : v === RAINBOW ? PALETTE[Math.floor(Math.random() * 5)][0] : PALETTE[v][1];
    const c2 = v >= 0 && v < COLORS ? PALETTE[v][0] : c;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, s = speed * (0.6 + Math.random() * 0.6);
      spawn(x, y, Math.cos(a) * s, Math.sin(a) * s - 1.5, 0.45 + Math.random() * 0.25, 0.09 + Math.random() * 0.07, i % 2 ? c : c2, 0);
    }
    spawn(x, y, 0, 0, 0.28, 0.5, c, 1);   // the ring
  }

  // ---------- events from the rules ----------
  function onEvents(game, events, time) {
    for (const e of events) {
      switch (e.type) {
        case 'fire': recoil = time; break;
        case 'wall': for (let i = 0; i < 4; i++) spawn(e.x, e.y, (e.x < W / 2 ? 1 : -1) * (1 + Math.random() * 2), (Math.random() - 0.5) * 3, 0.25, 0.06, '#f4ecff', 2); break;
        case 'stick': pushes.push({ x: e.x, y: e.y, t: time }); if (pushes.length > 4) pushes.shift(); break;
        case 'pop': pops.push({ x: e.x, y: e.y, v: e.v, t: time + e.step * STEP, done: false }); break;
        case 'boom': pops.push({ x: e.x, y: e.y, v: -2, t: time + e.step * STEP, done: false }); break;
        case 'fall': {
          const t0 = time + (e.after + 1) * STEP + 0.05;
          e.list.forEach((b, i) => falls.push({ x: b.x, y: b.y, v: b.v, t: t0 + (i % 5) * 0.012, vx: (Math.random() - 0.5) * 2.4, vy: -1.5 - Math.random() * 2.5, landed: false, i }));
          break;
        }
        case 'cascade': {
          const n = e.popped + e.fell;
          if (n >= 4) {
            const ps = pops.filter((p) => p.v !== -2).slice(-e.popped);
            const cx = ps.length ? ps.reduce((a, p) => a + p.x, 0) / ps.length : W / 2, cy = ps.length ? ps.reduce((a, p) => a + p.y, 0) / ps.length : 4;
            floats.push({ x: cx, y: cy, text: '+' + n, t: time + 0.12, big: n >= 10 });
          }
          break;
        }
        case 'rainbow': rainbowAt = time; break;
        case 'swap': swapAt = time; break;
        case 'won': wonAt = time; break;
      }
    }
  }
  const busy = (time) => pops.length > 0 || falls.length > 0 || floats.length > 0 || P.some((p) => p.on) || time - recoil < 0.3 || Math.abs(shownTop - (lastTop || 0)) > 0.001;
  let lastTop = 0;
  function clear() { pops.length = 0; falls.length = 0; floats.length = 0; pushes.length = 0; for (const p of P) p.on = false; wonAt = -9; shownTop = 0; recoil = swapAt = rainbowAt = -9; aimKey = ''; }

  // ---------- the frame ----------
  let lastTime = 0;
  function draw(c, game, { time, aim = true, hint = false, dim = 0 }) {
    const dt = Math.min(0.05, Math.max(0, time - lastTime)); lastTime = time;
    const g = c.ctx, u = L.u;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.W, c.H);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    lastTop = game.top;
    shownTop += (game.top - shownTop) * Math.min(1, dt * 9);
    if (Math.abs(game.top - shownTop) < 0.002) shownTop = game.top;
    const top = shownTop;
    // the ceiling plate, down as far as the ceiling came
    const plateH = Y(top) - L.fy;
    const ph = plateH + u * 0.22;
    const pl = g.createLinearGradient(0, L.fy - 4, 0, L.fy + ph);
    pl.addColorStop(0, '#3a2566'); pl.addColorStop(Math.max(0.01, 1 - u * 0.22 / ph), '#7c62b8'); pl.addColorStop(1, '#e6dcff');
    g.fillStyle = pl; g.fillRect(L.fx, L.fy - Math.max(5, u * 0.2), W * u, ph + Math.max(5, u * 0.2));
    if (plateH > 1) {   // rivets on a plate that came down
      g.fillStyle = 'rgba(255,255,255,.18)';
      for (let k = 1; k <= Math.round(top / RH); k++) for (let x = 0.75; x < W; x += 1.5) { g.beginPath(); g.arc(X(x), Y(k * RH - RH / 2), u * 0.06, 0, Math.PI * 2); g.fill(); }
    }
    // the line glows when the field is near it
    const low = lowest(game.grid);
    if (low >= 0 && low + game.drops >= LIMIT - 2) {
      const k = 0.5 + 0.5 * Math.sin(time * 7);
      g.fillStyle = `rgba(255,70,110,${0.10 + 0.12 * k})`;
      g.fillRect(L.fx, Y(LINE_Y) - u * 0.12, W * u, u * 0.24);
    }
    // the field's bubbles, nudged by a fresh stick
    const grid = game.grid;
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r], y = cellY(r, top);
      for (let cc = 0; cc < rowLen(r); cc++) {
        const v = row[cc];
        if (v === EMPTY) continue;
        let x = cellX(r, cc), yy = y;
        for (let i = 0; i < pushes.length; i++) {
          const p = pushes[i], age = time - p.t;
          if (age > 0.5) continue;
          const dx = x - p.x, dy = yy - p.y, d = Math.hypot(dx, dy);
          if (d < 0.1 || d > 2.6) continue;
          const k = 0.11 * Math.exp(-age * 9) * Math.sin(age * 28) * (1 - d / 2.6) / d;
          x += dx * k; yy += dy * k;
        }
        drawBubble(g, v, X(x), Y(yy));
        if (v === BOMB) spark(g, X(x) + u * 0.18, Y(yy) - u * 0.61, time + r * 0.37 + cc);
      }
    }
    // pops: still there until their turn, then a quick swell and burst
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i], age = time - p.t;
      if (p.v === -2) {   // a bomb's blast
        if (age < 0) continue;
        if (!p.done) { p.done = true; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; spawn(p.x, p.y, Math.cos(a) * 9, Math.sin(a) * 9, 0.4, 0.13, k % 2 ? '#ffd27a' : '#ff7a4a', 0); } spawn(p.x, p.y, 0, 0, 0.35, 1.6, '#ffe2a0', 1); }
        if (age > 0.3) pops.splice(i, 1);
        else { g.fillStyle = `rgba(255,236,190,${0.55 * (1 - age / 0.3)})`; g.beginPath(); g.arc(X(p.x), Y(p.y), u * (0.6 + age * 6), 0, Math.PI * 2); g.fill(); }
        continue;
      }
      if (age < 0) { drawBubble(g, p.v, X(p.x), Y(p.y)); continue; }
      if (!p.done) { p.done = true; splash(p.x, p.y, p.v); }
      if (age > 0.09) { pops.splice(i, 1); continue; }
      drawBubble(g, p.v, X(p.x), Y(p.y), 1 + age * 4, 1 - age / 0.09);
    }
    // falls: hang until the pops are over, then drop and splash at the bottom
    const floor = H + 0.8;
    for (let i = falls.length - 1; i >= 0; i--) {
      const f = falls[i];
      if (time >= f.t) {
        f.vy += FALL_G * dt; f.x += f.vx * dt; f.y += f.vy * dt;
        if (f.x < 0.5) { f.x = 0.5; f.vx = Math.abs(f.vx) * 0.6; } else if (f.x > W - 0.5) { f.x = W - 0.5; f.vx = -Math.abs(f.vx) * 0.6; }
        if (f.y > floor) { splash(f.x, floor, f.v, 7, 4); onLand(f.i, f.x); falls.splice(i, 1); continue; }
      }
      drawBubble(g, f.v, X(f.x), Y(f.y));
    }
    // the aim line, the ghost where the shot will stay
    if (aim && game.state === 'aim') drawAim(g, game, time);
    // the shot in flight, with a short trail
    const s = game.shot;
    if (s) {
      for (let k = 1; k <= 3; k++) {
        const back = 0.32 * k;
        drawBubble(g, s.color, X(s.x - (s.vx || 0) * back), Y(s.y - (s.vy || 0) * back), 1 - k * 0.12, 0.18 / k);
      }
      drawBubble(g, s.color, X(s.x), Y(s.y));
    }
    drawCannon(g, game, time);
    drawParticles(g, dt);
    // numbers over a cascade
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i], age = time - f.t;
      if (age < 0) continue;
      if (age > 1.1) { floats.splice(i, 1); continue; }
      const k = Math.min(1, age / 0.15), a = age > 0.75 ? 1 - (age - 0.75) / 0.35 : 1, size = u * (f.big ? 1.05 : 0.78) * (0.6 + 0.4 * k);
      g.globalAlpha = a;
      g.font = `900 ${size.toFixed(1)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const x = X(f.x), y = Y(f.y) - age * u * 1.1;
      g.lineWidth = size * 0.2; g.strokeStyle = '#2a0f55'; g.lineJoin = 'round'; g.strokeText(f.text, x, y);
      g.fillStyle = f.big ? '#ffe066' : '#ffffff'; g.fillText(f.text, x, y);
      g.globalAlpha = 1;
    }
    if (hint) drawHint(g, time);
    if (dim) { g.fillStyle = `rgba(10,6,30,${dim})`; g.fillRect(0, 0, L.w, L.h); }
  }

  function spark(g, x, y, t) {
    const k = 0.6 + 0.4 * Math.sin(t * 23) * Math.sin(t * 7.3), r = L.u * 0.12 * k;
    const sg = g.createRadialGradient(x, y, 0, x, y, r * 2.2);
    sg.addColorStop(0, 'rgba(255,255,220,1)'); sg.addColorStop(0.35, 'rgba(255,200,80,.9)'); sg.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = sg; g.beginPath(); g.arc(x, y, r * 2.2, 0, Math.PI * 2); g.fill();
  }

  // the aim's path, traced again only when the aim or the field changed
  let aimKey = '', aimPath = null, aimGame = null;
  function drawAim(g, game, time) {
    const k = game.angle + ':' + game.shots + ':' + game.drops;
    if (k !== aimKey || aimGame !== game) { aimKey = k; aimGame = game; aimPath = game.path(); }
    const p = aimPath, u = L.u, pts = p.pts;
    const col = game.current === RAINBOW ? '#ffffff' : PALETTE[game.current][1];
    // dots along the path, drifting outwards
    const gap = 0.44, phase = (time * 1.6) % gap;
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    let d = 0.75 + phase, seg = 1, segStart = 0;
    g.fillStyle = col;
    while (d < total - 0.35 && seg < pts.length) {
      let l = Math.hypot(pts[seg][0] - pts[seg - 1][0], pts[seg][1] - pts[seg - 1][1]);
      while (d > segStart + l && seg < pts.length - 1) { segStart += l; seg++; l = Math.hypot(pts[seg][0] - pts[seg - 1][0], pts[seg][1] - pts[seg - 1][1]); }
      const k = l ? (d - segStart) / l : 0;
      const x = pts[seg - 1][0] + (pts[seg][0] - pts[seg - 1][0]) * k, y = pts[seg - 1][1] + (pts[seg][1] - pts[seg - 1][1]) * k;
      const fade = 1 - (d / total) * 0.55;
      g.globalAlpha = 0.9 * fade;
      g.beginPath(); g.arc(X(x), Y(y), u * (0.12 - 0.04 * d / total), 0, Math.PI * 2); g.fill();
      d += gap;
    }
    g.globalAlpha = 1;
    // the ghost
    const [r, c] = p.cell, gx = X(cellX(r, c)), gy = Y(cellY(r, shownTop));
    const pulse = 0.5 + 0.5 * Math.sin(time * 6);
    g.fillStyle = game.current === RAINBOW ? 'rgba(255,255,255,.22)' : hexA(PALETTE[game.current][0], 0.45);
    g.beginPath(); g.arc(gx, gy, u * 0.46, 0, Math.PI * 2); g.fill();
    g.lineWidth = Math.max(2, u * 0.07); g.strokeStyle = `rgba(255,255,255,${0.7 + 0.3 * pulse})`;
    g.setLineDash([u * 0.16, u * 0.1]); g.lineDashOffset = -time * u * 0.6;
    g.beginPath(); g.arc(gx, gy, u * 0.46, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]); g.lineDashOffset = 0;
  }

  function drawCannon(g, game, time) {
    const u = L.u, cx = L.cannon.x, cy = L.cannon.y;
    const a = game.angle, rk = Math.max(0, 1 - (time - recoil) / 0.18), back = rk * u * 0.22;
    // the barrel: a pearl tube pointing along the aim
    g.save(); g.translate(cx, cy); g.rotate(-a);
    const bl = u * 1.25, bw = u * 0.62;
    const tube = g.createLinearGradient(0, -bw / 2, 0, bw / 2);
    tube.addColorStop(0, '#3a2566'); tube.addColorStop(0.28, '#e8dcff'); tube.addColorStop(0.5, '#b39ae6'); tube.addColorStop(1, '#2a1a52');
    g.fillStyle = tube; rr(g, -back, -bw / 2, bl, bw, bw * 0.3); g.fill();
    g.strokeStyle = 'rgba(25,12,55,.7)'; g.lineWidth = Math.max(1, u * 0.04); g.stroke();
    g.fillStyle = '#ffd86b'; g.fillRect(bl - back - u * 0.16, -bw / 2, u * 0.1, bw);
    g.restore();
    // the bubble in the cannon (it pops up after a shot)
    const load = Math.min(1, (time - recoil) / 0.22);
    if (game.state !== 'won' && game.state !== 'failed') drawBubble(g, game.current, cx, cy, 0.4 + 0.6 * easeOut(load));
    // the next one in its cup; a rainbow shines; a swap spins
    const sw = Math.min(1, (time - swapAt) / 0.2);
    const nk = 0.72 * (0.5 + 0.5 * easeOut(sw));
    if (game.next !== undefined && !game.over) drawBubble(g, game.next, L.nextAt.x, L.nextAt.y, nk);
    if (game.next === RAINBOW || game.current === RAINBOW) {
      const age = time - rainbowAt, at = game.next === RAINBOW ? L.nextAt : L.cannon;
      for (let k = 0; k < 6; k++) {
        const an = time * 1.8 + k * Math.PI / 3, rad = u * (0.62 + 0.06 * Math.sin(time * 5 + k));
        g.fillStyle = PALETTE[k % 5][1]; g.globalAlpha = 0.85;
        star(g, at.x + Math.cos(an) * rad, at.y + Math.sin(an) * rad, u * (0.08 + (age < 0.6 ? 0.1 * (1 - age / 0.6) : 0)));
      }
      g.globalAlpha = 1;
    }
    // the lamps: misses before the ceiling comes down
    const n = game.lamps, lit = game.misses, lx = cx + u * 1.5, ly = cy + u * 0.62;
    for (let i = 0; i < n; i++) {
      const x = lx + i * u * 0.34, y = ly;
      const on = i < lit;
      g.fillStyle = on ? '#ff5470' : 'rgba(255,255,255,.14)';
      g.beginPath(); g.arc(x, y, u * 0.12, 0, Math.PI * 2); g.fill();
      if (on && i === lit - 1 && lit === n - 1) { g.strokeStyle = `rgba(255,84,112,${0.4 + 0.4 * Math.sin(time * 8)})`; g.lineWidth = u * 0.04; g.beginPath(); g.arc(x + u * 0.34, y, u * 0.17, 0, Math.PI * 2); g.stroke(); }
      if (on) { g.fillStyle = 'rgba(255,220,230,.8)'; g.beginPath(); g.arc(x - u * 0.035, y - u * 0.04, u * 0.04, 0, Math.PI * 2); g.fill(); }
    }
  }

  function drawParticles(g, dt) {
    const u = L.u;
    for (const p of P) {
      if (!p.on) continue;
      p.t += dt;
      if (p.t >= p.life) { p.on = false; continue; }
      const k = p.t / p.life;
      if (p.kind === 1) {   // a ring
        g.strokeStyle = p.c; g.globalAlpha = (1 - k) * 0.8; g.lineWidth = Math.max(1, u * 0.08 * (1 - k));
        g.beginPath(); g.arc(X(p.x), Y(p.y), u * p.r * (0.6 + k * 1.2), 0, Math.PI * 2); g.stroke();
        continue;
      }
      p.vy += (p.kind === 2 ? 0 : 14) * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      g.fillStyle = p.c; g.globalAlpha = 1 - k * k;
      g.beginPath(); g.arc(X(p.x), Y(p.y), u * p.r * (1 - k * 0.5), 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
  }

  // the first level: a finger sliding under the cannon, arrows both ways
  function drawHint(g, time) {
    const u = L.u, y = Math.min(L.h - u * 0.9, L.cannon.y + u * 1.9), k = Math.sin(time * 2.2);
    const x = L.cannon.x + k * u * 1.6;
    g.globalAlpha = 0.85;
    g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(2, u * 0.08); g.lineCap = 'round';
    for (const s of [-1, 1]) {
      const ax = L.cannon.x + s * u * 2.7;
      g.beginPath(); g.moveTo(ax - s * u * 0.3, y - u * 0.28); g.lineTo(ax, y); g.lineTo(ax - s * u * 0.3, y + u * 0.28); g.stroke();
    }
    const fg = g.createRadialGradient(x, y, 0, x, y, u * 0.5);
    fg.addColorStop(0, 'rgba(255,255,255,.95)'); fg.addColorStop(0.6, 'rgba(255,255,255,.55)'); fg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fg; g.beginPath(); g.arc(x, y, u * 0.5, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
  }

  return {
    L, layout, draw, onEvents, busy, clear,
    set onLand(fn) { onLand = fn; },
    // the cup of the next bubble: a tap there swaps
    onNext: (px, py) => Math.hypot(px - L.nextAt.x, py - L.nextAt.y) < L.nextAt.r,
    // a screen point → the angle from the cannon (a mouse aims at it)
    angleTo: (px, py) => Math.atan2(L.cannon.y - py, px - L.cannon.x),
  };
}

function easeOut(k) { return 1 - (1 - k) * (1 - k); }
function star(g, x, y, r) {
  g.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rad = i % 2 ? r * 0.38 : r; g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  g.closePath(); g.fill();
}
const hexCache = new Map();
function hexA(hex, a) {
  const k = hex + a;
  let s = hexCache.get(k);
  if (!s) { const n = parseInt(hex.slice(1), 16); s = `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; hexCache.set(k, s); }
  return s;
}
