// The drawing: the layout of the field on the screen, the cached backdrop, the bubbles as sprites at the canvas's
// density, the aim line with its bounces and the ghost bubble where the shot will stay, the cannon, the pops, falls and
// scraps. All of it is cut paper (paper.js): the sea and its floor, a sea creature on every bubble. The rules are in
// core.js; this file only shows them.
//
// - Two canvases (the Bounce lesson, "washed out" and "blurry"): the backdrop and the field's walls are drawn once
//   per size and screen on the lower one; the upper one is cleared and drawn every frame, at full density (client.js).
// - A sheet of paper costs a few blurred shadows, so nothing in a frame draws one: every sheet that moves is a sprite.
// - Popped and fallen bubbles leave the field in the rules at once; here they stay until their turn in the cascade:
//   a pop goes STEP seconds after the one before it, what falls goes after the last pop.
// - No garbage in a frame: particles live in a fixed pool, colours are strings made once.
// - Nothing in the backdrop looks like a bubble (the owner's rule for the family games: nothing like a game object
//   behind the game): wavy sheets of sea, sand and weeds, no circles or dots.
import { W, H, RH, LINE_Y, CANNON, COLORS, STONE, BOMB, RAINBOW, EMPTY, cellX, cellY, rowLen, lowest, LIMIT } from './core.js';
import { TAU, CREAM, PAPERS, FUSE, canvas, sheet, circle, round, star, bubble, bubbleMini, fuseStar, seaFloor, backdrop } from './paper.js';

export const STEP = 0.05;   // seconds between the pops of a cascade
const SAND = '#f0c887', TEAL = '#5fb7c9', CORAL = '#e98a6a';
const BAR = 0.45, UP = 0.6;  // the bar the ceiling unrolls from, in bubbles: its height, its top over the field
const FALL_G = 34;          // units per second²
const MAXP = 420;           // particles

const kindOf = (v) => (v === STONE ? 'stone' : v === BOMB ? 'bomb' : v === RAINBOW ? 'rainbow' : v);
// one bubble, centred at (0, 0), in a cell of radius r (device pixels), on a 2D context
export const paintBubble = (g, r, v) => bubble(g, r * 0.965, kindOf(v));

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
    g.save(); g.translate(ox + cellX(r, c) * u, cellY(r) * u); bubbleMini(g, u * 0.47, kindOf(v)); g.restore();
  }));
}

export function createView() {
  const L = { u: 40, fx: 0, fy: 0, w: 0, h: 0, cannon: { x: 0, y: 0 }, nextAt: { x: 0, y: 0, r: 0 } };
  let dpr = 1, key = '', builtOn = null, bgc = null;
  const sprites = new Map();   // name → a canvas with its middle at (ox, oy), device pixels
  let sea = null;              // the backdrop without the field, kept for both screens
  let scene = 'home';          // home — the sea alone, play — with the field's walls and the cup
  const nest = { r: 0, list: [] };   // the home screen's bubbles
  let shownTop = 0;            // the ceiling as drawn: it slides down to the rules' top
  let recoil = -9, rainbowAt = -9, swapAt = -9, wonAt = -9;
  const pops = [];             // { x, y, v, t } — waiting for their turn, then popping
  const falls = [];            // { x, y, vx, vy, v, t, i }
  const floats = [];           // { x, y, text, t }
  const pushes = [];           // { x, y, t } — a bubble that stuck nudges its neighbours
  const P = Array.from({ length: MAXP }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, t: 0, turn: 0, life: 1, r: 0.1, c: '#fff', kind: 0 }));
  let pNext = 0;
  let onLand = () => {};
  const NEXT_DX = -2.35, NEXT_DY = 0.38, NEXT_R = 0.36;

  // ---------- layout ----------
  function layout(c, win, back) {
    dpr = c.dpr; bgc = back;
    const top = win.top + 58 * win.ui, bottom = win.h - win.insets.b;
    const rail = 0.2;     // the least room for a wall
    const availW = win.w - win.insets.l - win.insets.r - 10;
    // the finger's room under the cannon: on a tall phone at least a thumb's height
    const finger = Math.min(110, Math.max(36, (bottom - top) * 0.1));
    const availH = bottom - top - finger;
    L.w = win.w; L.h = win.h;
    L.u = Math.min(availW / (W + rail * 2), availH / (H + UP), 66);
    L.fx = Math.round((win.w - W * L.u) / 2);
    L.fy = Math.round(top + UP * L.u + Math.max(0, (availH - (H + UP) * L.u) * 0.25));
    L.cannon.x = L.fx + CANNON.x * L.u; L.cannon.y = L.fy + CANNON.y * L.u;
    L.nextAt.x = L.fx + (CANNON.x + NEXT_DX) * L.u; L.nextAt.y = L.fy + (CANNON.y + NEXT_DY) * L.u; L.nextAt.r = L.u * 0.95;
    const k = [L.u.toFixed(3), c.dpr, c.W, c.H, L.fx, L.fy].join();
    if (k !== key || back.cv !== builtOn) { key = k; builtOn = back.cv; sprites.clear(); sea = null; build(); }
  }
  function setScene(name) { if (scene !== name) { scene = name; if (bgc) build(); } }
  const X = (x) => L.fx + x * L.u, Y = (y) => L.fy + y * L.u;

  // a sprite of half-sizes w and h (CSS px), drawn in device pixels round its middle; made once per size
  function sprite(name, w, h, paint) {
    let s = sprites.get(name);
    if (!s) {
      const pad = Math.ceil(8 * dpr * Math.max(1, L.u / 40, Math.min(w, h) / 20));   // room for the shadow
      s = canvas(2 * Math.ceil(w * dpr + pad), 2 * Math.ceil(h * dpr + pad));
      const g = s.getContext('2d');
      g.translate(s.width / 2, s.height / 2);
      paint(g);
      sprites.set(name, s);
    }
    return s;
  }
  function put(g, s, x, y, k = 1, turn = 0) {
    const w = s.width / dpr * k, h = s.height / dpr * k;
    // on whole device pixels at its own size: sharper, and a plain copy for the browser
    if (!turn && k === 1) { g.drawImage(s, Math.round((x - w / 2) * dpr) / dpr, Math.round((y - h / 2) * dpr) / dpr, w, h); return; }
    if (!turn) { g.drawImage(s, x - w / 2, y - h / 2, w, h); return; }
    g.save(); g.translate(x, y); g.rotate(turn); g.drawImage(s, -w / 2, -h / 2, w, h); g.restore();
  }
  const bubbleOf = (v, r) => sprites.get(r === L.u / 2 ? v : -1 - v) || sprite(r === L.u / 2 ? v : -1 - v, r, r, (g) => paintBubble(g, r * dpr, v));
  function drawBubble(g, v, x, y, k = 1, alpha = 1) {
    if (alpha !== 1) g.globalAlpha = alpha;
    put(g, bubbleOf(v, L.u / 2), x, y, k);
    if (alpha !== 1) g.globalAlpha = 1;
  }

  // the lower canvas, in device pixels
  function build() {
    const g = bgc.ctx, w = bgc.W, h = bgc.H, d = bgc.dpr;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (!sea) {
      sea = canvas(w, h);
      const s = sea.getContext('2d');
      backdrop(s, w, h, d);
      seaFloor(s, w, h, d * Math.max(0.45, Math.min(1.35, L.h / 844)), d);
    }
    g.drawImage(sea, 0, 0);
    if (scene === 'home') return;
    const u = L.u * d, z = u / 40, fx = L.fx * d, fy = L.fy * d, fw = W * u;
    // the walls: strips of sand paper down to the bottom, out to the screen's edge on a phone
    const gap = 3 * z, wall = fx < u * 0.6 ? fx + 20 * d : u * 0.34;
    for (const x of [fx - gap - wall, fx + fw + gap]) sheet(g, round(x, fy - u * 0.3, wall, h - fy + u, 5 * z), SAND, 4 * z, d);
    // the line at the bottom
    g.save(); g.setLineDash([11 * z, 11 * z]); g.lineWidth = 3 * z; g.lineCap = 'round'; g.strokeStyle = '#ff9d86';
    g.beginPath(); g.moveTo(fx + 8 * z, Y(LINE_Y) * d); g.lineTo(fx + fw - 6 * z, Y(LINE_Y) * d); g.stroke(); g.restore();
    // the next bubble's cup, the swap arrows round it
    const nx = L.nextAt.x * d, ny = L.nextAt.y * d;
    sheet(g, circle(nx, ny, 26 * z), CREAM, 3 * z, d);
    g.fillStyle = '#c4d9dc'; g.fill(circle(nx, ny, 21 * z));
    g.save(); g.translate(nx, ny); g.strokeStyle = CREAM; g.lineWidth = 3 * z; g.lineCap = g.lineJoin = 'round';
    for (let i = 0; i < 2; i++) {
      const r = 34 * z, ax = Math.cos(-0.3) * r, ay = Math.sin(-0.3) * r;
      g.beginPath(); g.arc(0, 0, r, -1.2, -0.3); g.stroke();
      g.beginPath(); g.moveTo(ax - 7 * z, ay - 3 * z); g.lineTo(ax + 0.5 * z, ay + z); g.lineTo(ax + 4 * z, ay - 7 * z); g.stroke();
      g.rotate(Math.PI);
    }
    g.restore();
  }

  // the ceiling: an awning of scalloped paper that unrolls from the bar a row at a time. The sprite is all of it, its
  // lowest edge at the bottom; a frame shows as much as has come down
  function awning() {
    let s = sprites.get('awning');
    if (s) return s;
    const u = L.u * dpr, z = u / 40, w = W * u + 6 * z, h = (LIMIT + 1) * RH * u;
    s = canvas(w, h + 10 * z); s.edge = h;
    const g = s.getContext('2d'), n = 13, q = w / n;
    const strip = (y, color, shift) => {
      const p = new Path2D(), x0 = -q * (1 + shift);
      p.moveTo(x0, y - RH * u * 1.2); p.lineTo(x0, y);
      for (let i = 0; i < n + 3; i++) { p.quadraticCurveTo(x0 + (i + 0.5) * q, y + 7 * z, x0 + (i + 1) * q, y); }
      p.lineTo(x0 + (n + 3) * q, y - RH * u * 1.2); p.closePath();
      sheet(g, p, color, 3 * z, dpr);
    };
    for (let r = 0; r <= LIMIT; r++) { strip(h - 1.5 * z - r * RH * u, r % 2 ? '#4aa3b8' : TEAL, 0); strip(h - 8.5 * z - r * RH * u, CREAM, 0.5); }
    sprites.set('awning', s);
    return s;
  }
  function drawCeiling(g, top) {
    const u = L.u, s = awning(), from = L.fy - u * 0.3, high = Y(top) - from, sy = s.edge - high * dpr;
    const cut = Math.max(0, sy), y = from + (cut - sy) / dpr;
    g.drawImage(s, 0, cut, s.width, s.height - cut, L.fx + W * u / 2 - s.width / dpr / 2, y, s.width / dpr, (s.height - cut) / dpr);
    const half = L.fx < u * 0.6 ? L.w / 2 + 6 : W * u / 2 + u * 0.5;
    put(g, sprite('bar', half, u * BAR / 2, (b) => sheet(b, round(-half * dpr, -u * BAR / 2 * dpr, half * 2 * dpr, u * BAR * dpr, 6 * dpr), CREAM, 3 * dpr * u / 40, dpr)), L.fx + W * u / 2, L.fy - u * (UP - BAR / 2));
  }

  // ---------- particles ----------
  function spawn(x, y, vx, vy, life, r, c, kind = 0) {
    const p = P[pNext]; pNext = (pNext + 1) % MAXP;
    p.on = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.t = 0; p.life = life; p.turn = Math.random() * TAU; p.r = r; p.c = c; p.kind = kind;
  }
  function splash(x, y, v, n = 9, speed = 5) {
    const pair = v === STONE ? ['#c9c3ba', '#9a938c'] : v === BOMB ? ['#f7bd2b', '#f0823a'] : PAPERS[v === RAINBOW ? Math.floor(Math.random() * COLORS) : v];
    const c = pair[1], c2 = pair[0];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, s = speed * (0.6 + Math.random() * 0.6);
      spawn(x, y, Math.cos(a) * s, Math.sin(a) * s - 1.5, 0.45 + Math.random() * 0.25, 0.09 + Math.random() * 0.07, i % 2 ? c : c2, 0);
    }
    spawn(x, y, 0, 0, 0.28, 0.5, CREAM, 1);   // the ring
  }

  // ---------- events from the rules ----------
  function onEvents(game, events, time) {
    for (const e of events) {
      switch (e.type) {
        case 'fire': recoil = time; break;
        case 'wall': for (let i = 0; i < 4; i++) spawn(e.x, e.y, (e.x < W / 2 ? 1 : -1) * (1 + Math.random() * 2), (Math.random() - 0.5) * 3, 0.25, 0.06, CREAM, 2); break;
        case 'stick': pushes.push({ x: e.x, y: e.y, t: time }); if (pushes.length > 4) pushes.shift(); break;
        case 'pop': pops.push({ x: e.x, y: e.y, v: e.v, t: time + e.step * STEP, done: false }); break;
        case 'boom': pops.push({ x: e.x, y: e.y, v: -2, t: time + e.step * STEP, done: false }); break;
        case 'fall': {
          const t0 = time + (e.after + 1) * STEP + 0.05;
          e.list.forEach((b, i) => falls.push({ x: b.x, y: b.y, v: b.v, t: t0 + (i % 5) * 0.012, vx: (Math.random() - 0.5) * 2.4, vy: -1.5 - Math.random() * 2.5, i }));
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
  function draw(c, game, { time, hint = false }) {
    const dt = Math.min(0.05, Math.max(0, time - lastTime)); lastTime = time;
    const g = c.ctx, u = L.u;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.W, c.H);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    lastTop = game.top;
    shownTop += (game.top - shownTop) * Math.min(1, dt * 9);
    if (Math.abs(game.top - shownTop) < 0.002) shownTop = game.top;
    const top = shownTop;
    // the line glows when the field is near it
    const low = lowest(game.grid);
    if (low >= 0 && low + game.drops >= LIMIT - 2) {
      const k = 0.5 + 0.5 * Math.sin(time * 7);
      g.fillStyle = `rgba(255,125,100,${0.16 + 0.2 * k})`;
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
        if (v === BOMB) spark(g, X(x), Y(yy), time + r * 0.37 + cc);
      }
    }
    // pops: still there until their turn, then a quick swell and burst
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i], age = time - p.t;
      if (p.v === -2) {   // a bomb's blast
        if (age < 0) continue;
        if (!p.done) { p.done = true; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; spawn(p.x, p.y, Math.cos(a) * 9, Math.sin(a) * 9, 0.4, 0.13, k % 2 ? '#f7bd2b' : '#e2483d', 0); } spawn(p.x, p.y, 0, 0, 0.35, 1.6, CREAM, 1); }
        if (age > 0.3) pops.splice(i, 1);
        else { g.globalAlpha = 1 - age / 0.3; put(g, blast(), X(p.x), Y(p.y), 0.35 + age * 2.2, age); g.globalAlpha = 1; }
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
    drawCeiling(g, top);
    // the aim line, the ghost where the shot will stay
    if (game.state === 'aim') drawAim(g, game, time);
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
      g.lineWidth = size * 0.3; g.strokeStyle = CREAM; g.lineJoin = 'round'; g.strokeText(f.text, x, y);
      g.fillStyle = f.big ? '#e2483d' : '#2f7f9f'; g.fillText(f.text, x, y);
      g.globalAlpha = 1;
    }
    if (hint) drawHint(g, time);
  }

  // the star on a bomb's fuse, flickering over the painted one
  function spark(g, x, y, t) {
    const r = L.u * 0.4825, s = sprite('fuse', r * 0.4, r * 0.4, (b) => fuseStar(b, r * dpr, L.u * dpr / 40));
    put(g, s, x + r * FUSE.x, y + r * FUSE.y, 1.08 + 0.22 * Math.sin(t * 23) * Math.sin(t * 7.3), t * 1.5);
  }
  const blast = () => sprite('blast', L.u * 2, L.u * 2, (b) => { const r = L.u * 2 * dpr, z = L.u * dpr / 40; sheet(b, star(0, 0, r, 12, 0.7), '#f7bd2b', 3 * z, dpr); sheet(b, star(0, 0, r * 0.66, 12, 0.7, 0.2), CREAM, 2 * z, dpr); });

  // the aim's path, traced again only when the aim or the field changed
  let aimKey = '', aimPath = null, aimGame = null;
  function drawAim(g, game, time) {
    const k = game.angle + ':' + game.shots + ':' + game.drops;
    if (k !== aimKey || aimGame !== game) { aimKey = k; aimGame = game; aimPath = game.path(); }
    const p = aimPath, u = L.u, pts = p.pts;
    // slips of paper along the path, drifting outwards
    const slip = sprite('slip', u * 0.13, u * 0.07, (b) => sheet(b, round(-u * 0.13 * dpr, -u * 0.07 * dpr, u * 0.26 * dpr, u * 0.14 * dpr, u * 0.07 * dpr), CREAM, 1.2 * dpr * u / 40, dpr));
    const gap = 0.46, phase = (time * 1.6) % gap;
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    let d = 1.55 + phase, seg = 1, segStart = 0;
    while (d < total - 0.6 && seg < pts.length) {
      let l = Math.hypot(pts[seg][0] - pts[seg - 1][0], pts[seg][1] - pts[seg - 1][1]);
      while (d > segStart + l && seg < pts.length - 1) { segStart += l; seg++; l = Math.hypot(pts[seg][0] - pts[seg - 1][0], pts[seg][1] - pts[seg - 1][1]); }
      const k = l ? (d - segStart) / l : 0;
      const x = pts[seg - 1][0] + (pts[seg][0] - pts[seg - 1][0]) * k, y = pts[seg - 1][1] + (pts[seg][1] - pts[seg - 1][1]) * k;
      const fade = 1 - (d / total) * 0.35;
      g.globalAlpha = fade;
      put(g, slip, X(x), Y(y), 1 - 0.25 * d / total, Math.atan2(pts[seg][1] - pts[seg - 1][1], pts[seg][0] - pts[seg - 1][0]) || 0.0001);
      d += gap;
    }
    g.globalAlpha = 1;
    // the ghost
    const [r, c] = p.cell, gx = X(cellX(r, c)), gy = Y(cellY(r, shownTop));
    const pulse = 0.5 + 0.5 * Math.sin(time * 6);
    g.fillStyle = hexA(game.current === RAINBOW ? CREAM : PAPERS[game.current][1], 0.42);
    g.beginPath(); g.arc(gx, gy, u * 0.46, 0, Math.PI * 2); g.fill();
    g.lineWidth = Math.max(2, u * 0.07); g.strokeStyle = CREAM; g.globalAlpha = 0.75 + 0.25 * pulse;
    g.setLineDash([u * 0.16, u * 0.1]); g.lineDashOffset = -time * u * 0.6;
    g.beginPath(); g.arc(gx, gy, u * 0.46, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]); g.lineDashOffset = 0; g.globalAlpha = 1;
  }

  function drawCannon(g, game, time) {
    const u = L.u, cx = L.cannon.x, cy = L.cannon.y;
    const a = game.angle, rk = Math.max(0, 1 - (time - recoil) / 0.18), back = rk * u * 0.22;
    // the barrel along the aim, the dome over its root
    const z = u / 40 * dpr, half = u * 1.45;
    const barrel = sprite('barrel', half, u * 0.65, (b) => {
      const p = new Path2D();
      p.moveTo(0, -13 * z); p.lineTo(34 * z, -13 * z); p.quadraticCurveTo(44 * z, -14 * z, 52 * z, -22 * z); p.lineTo(52 * z, 22 * z); p.quadraticCurveTo(44 * z, 14 * z, 34 * z, 13 * z); p.lineTo(0, 13 * z); p.closePath();
      sheet(b, p, '#f7bd2b', 4 * z, dpr); sheet(b, round(48 * z, -25 * z, 9 * z, 50 * z, 4.5 * z), CREAM, 2.5 * z, dpr); sheet(b, round(27 * z, -15 * z, 6 * z, 30 * z, 3 * z), CREAM, 1.5 * z, dpr);
    });
    put(g, barrel, cx - Math.cos(a) * back, cy + Math.sin(a) * back, 1, -a || 0.0001);
    put(g, sprite('dome', u * 1.17, u * 1.17, (b) => {
      const arch = (r) => { const p = new Path2D(); p.arc(0, 38 * z, r, Math.PI, 0); p.closePath(); return p; };
      sheet(b, arch(40 * z), CORAL, 5 * z, dpr); sheet(b, arch(29 * z), '#f6b79c', 1.5 * z, dpr); sheet(b, round(-46 * z, 33 * z, 92 * z, 13 * z, 6.5 * z), CREAM, 3 * z, dpr);
    }), cx, cy);
    // the bubble in the cannon (it pops up after a shot)
    const load = Math.min(1, (time - recoil) / 0.22);
    if (game.state !== 'won' && game.state !== 'failed') drawBubble(g, game.current, cx, cy, 0.4 + 0.6 * easeOut(load));
    // the next one in its cup; a rainbow shines; a swap spins
    const sw = Math.min(1, (time - swapAt) / 0.2);
    const nk = 0.8 * (0.5 + 0.5 * easeOut(sw));
    if (game.next !== undefined && !game.over) drawBubble(g, game.next, L.nextAt.x, L.nextAt.y, nk);
    if (game.next === RAINBOW || game.current === RAINBOW) {
      const age = time - rainbowAt, at = game.next === RAINBOW ? L.nextAt : L.cannon;
      for (let k = 0; k < 6; k++) {
        const an = time * 1.8 + k * Math.PI / 3, rad = u * (0.62 + 0.06 * Math.sin(time * 5 + k));
        g.fillStyle = PAPERS[k][1];
        twinkle(g, at.x + Math.cos(an) * rad, at.y + Math.sin(an) * rad, u * (0.08 + (age < 0.6 ? 0.1 * (1 - age / 0.6) : 0)));
      }
    }
    // the lamps: misses before the ceiling comes down
    const n = game.lamps, lit = game.misses, lx = cx + u * 1.5, ly = cy + u * 0.62;
    const wide = (n - 1) * u * 0.34 + u * 0.5;
    put(g, sprite('lamps' + n, wide / 2, u * 0.235, (b) => {
      sheet(b, round(-wide / 2 * dpr, -9.5 * z, wide * dpr, 19 * z, 9.5 * z), CREAM, 2 * z, dpr);
      b.fillStyle = '#c4d9dc'; for (let i = 0; i < n; i++) b.fill(circle((i - (n - 1) / 2) * 0.34 * u * dpr, 0, 4.6 * z));
    }), lx + (n - 1) * u * 0.17, ly);
    const lamp = sprite('lamp', u * 0.12, u * 0.12, (b) => sheet(b, circle(0, 0, 4.7 * z), '#e2483d', z, dpr));
    for (let i = 0; i < lit; i++) put(g, lamp, lx + i * u * 0.34, ly);
    if (lit === n - 1) { g.strokeStyle = '#e2483d'; g.globalAlpha = 0.5 + 0.5 * Math.sin(time * 8); g.lineWidth = u * 0.05; g.beginPath(); g.arc(lx + lit * u * 0.34, ly, u * 0.15, 0, TAU); g.stroke(); g.globalAlpha = 1; }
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
      // a scrap of paper, turning
      const q = u * p.r * (1 - k * 0.4), a = p.turn + p.t * 7, co = Math.cos(a) * q, si = Math.sin(a) * q, x = X(p.x), y = Y(p.y);
      g.beginPath(); g.moveTo(x + co * 1.5, y + si * 1.5); g.lineTo(x - si, y + co); g.lineTo(x - co * 1.2, y - si * 1.2); g.lineTo(x + si, y - co); g.fill();
    }
    g.globalAlpha = 1;
  }

  // the first level: a finger sliding under the cannon, arrows both ways
  function drawHint(g, time) {
    const u = L.u, y = Math.min(L.h - u * 0.9, L.cannon.y + u * 1.9), k = Math.sin(time * 2.2);
    const x = L.cannon.x + k * u * 1.6;
    g.globalAlpha = 0.85;
    g.strokeStyle = CREAM; g.lineWidth = Math.max(2, u * 0.08); g.lineCap = 'round';
    for (const s of [-1, 1]) {
      const ax = L.cannon.x + s * u * 2.7;
      g.beginPath(); g.moveTo(ax - s * u * 0.3, y - u * 0.28); g.lineTo(ax, y); g.lineTo(ax - s * u * 0.3, y + u * 0.28); g.stroke();
    }
    g.globalAlpha = 0.95;
    put(g, sprite('finger', u * 0.4, u * 0.4, (b) => { const r = u * 0.4 * dpr; sheet(b, circle(0, 0, r), CREAM, 3 * dpr * u / 40, dpr); b.fillStyle = '#c4d9dc'; b.fill(circle(0, 0, r * 0.55)); }), x, y);
    g.globalAlpha = 1;
  }

  // ---------- the home screen ----------
  // a bunch of big bubbles between the name and the play button; on a low screen — two smaller ones beside the button.
  // (y0, y1: the free height, CSS pixels)
  function layoutHome(y0, y1) {
    const ROWS = [[0, 1, 2, 3], [4, 5, 0], [2, 1]];
    let r = Math.min((y1 - y0) / 6, L.w / 10.4, 62), at = [L.w / 2], cy = (y0 + y1) / 2;
    if (r < 20) { r = Math.min(L.h * 0.085, L.w * 0.032); at = [L.w * 0.19, L.w * 0.81]; cy = L.h * 0.52; }
    if (r !== nest.r) for (const k of [...sprites.keys()]) if (typeof k === 'number' && k < 0) sprites.delete(k);
    nest.r = r; nest.list.length = 0;
    for (const x of at) ROWS.forEach((row, j) => row.forEach((v, i) => nest.list.push({ v, x: x + (i - (row.length - 1) / 2) * r * 2, y: cy + (j - 1) * r * 1.732 })));
  }
  function drawHome(c, time) {
    const g = c.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.W, c.H); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    nest.list.forEach((b, i) => put(g, bubbleOf(b.v, nest.r), b.x, b.y + Math.sin(time * 1.5 + b.x * 0.012) * nest.r * 0.09, 1, Math.sin(time * 1.1 + i * 1.7) * 0.07 || 0.0001));
  }

  return {
    L, layout, draw, setScene, layoutHome, drawHome, onEvents, busy, clear,
    set onLand(fn) { onLand = fn; },
    // the cup of the next bubble: a tap there swaps
    onNext: (px, py) => Math.hypot(px - L.nextAt.x, py - L.nextAt.y) < L.nextAt.r,
    // a screen point → the angle from the cannon (a mouse aims at it)
    angleTo: (px, py) => Math.atan2(L.cannon.y - py, px - L.cannon.x),
  };
}

function easeOut(k) { return 1 - (1 - k) * (1 - k); }
function twinkle(g, x, y, r) {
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
