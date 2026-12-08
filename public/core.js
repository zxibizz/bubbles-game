// The rules: no drawing, no page — the tests and the bot run them in Node.
//
// The field is a honeycomb hanging from a ceiling: COLS bubbles in an even row, COLS - 1 in an odd row (shifted half a
// bubble right). The unit is a bubble's diameter; x runs 0..W from the left wall, y down from the top of the field.
// The cannon sits under the field and shoots the current bubble along a straight line that bounces off the side walls;
// the bubble stops at the first bubble it touches (or the ceiling) and takes the nearest free cell there. Three or more
// of one colour touching pop, and everything that no longer hangs from the ceiling falls. A bomb blows up its
// neighbours when the shot or a pop touches it; a stone pops only from a bomb, or falls.
//
// The pressure: a shot that pops nothing lights a lamp; when the level's lamps are all lit the ceiling comes down a row
// and they go out. A bubble below the line at the bottom (LIMIT rows from the top of the field) ends the level. Stars: 3
// with the ceiling never down, 2 with it down once, 1 otherwise.
//
// The rewards, at an even pace (the owner's family plays: a child of about five): the bubble in the cannon is always of
// a colour still on the field (a colour gone is replaced in the cannon too); a run of shots that pop nothing gives a
// rainbow bubble (it joins any colour), and so does a big cascade.
import { LEVELS } from './levels.js';
import { COLS, rowLen, neighbours, rng } from './hex.js';

export { COLS, rowLen, neighbours, rng };
export const W = COLS, RH = Math.sqrt(3) / 2;
export const LIMIT = 12;                       // rows from the top of the field to the line
export const LINE_Y = 0.5 + (LIMIT - 1) * RH + 0.5;   // the line at the bottom of the field
export const CANNON = { x: W / 2, y: LINE_Y + 1.55 };
export const H = CANNON.y + 1.25;              // the world's height: the field and the cannon
export const SPEED = 26;                       // the shot, units a second
export const MIN_ANGLE = 9 * Math.PI / 180;    // the aim, from the horizontal
export const COLORS = 6;                       // red, yellow, green, blue, purple, orange
export const STONE = 10, BOMB = 11, RAINBOW = 12, EMPTY = -1;
const HIT = 0.84;                              // a shot stops this close to a bubble's centre (a diameter is 1)
const BIG = 10;                                // a cascade this big gives a rainbow bubble
const LETTERS = { r: 0, y: 1, g: 2, b: 3, p: 4, o: 5, S: STONE, B: BOMB };

export const cellX = (r, c) => c + (r % 2 ? 1 : 0.5);
export const cellY = (r, top = 0) => top + 0.5 + r * RH;
export const isColor = (v) => v >= 0 && v < COLORS;

// a level's rows as text: a letter a cell (r y g b p o — colours, S — stone, B — bomb, . — empty), spaces ignored;
// an even row COLS cells, an odd row COLS - 1
export function parse(rows) {
  return rows.map((line, r) => {
    const s = line.replace(/\s+/g, '');
    if (s.length !== rowLen(r)) throw new Error(`row ${r} has ${s.length} cells, not ${rowLen(r)}: "${line}"`);
    return [...s].map((ch) => {
      if (ch === '.') return EMPTY;
      if (!(ch in LETTERS)) throw new Error(`unknown cell "${ch}"`);
      return LETTERS[ch];
    });
  });
}

// ---------- the field as a value: a list of rows of cells ----------
export const cloneGrid = (g) => g.map((row) => row.slice());
export const at = (g, r, c) => (r >= 0 && r < g.length && c >= 0 && c < rowLen(r) ? g[r][c] : EMPTY);
function put(g, r, c, v) {
  while (g.length <= r) g.push(new Array(rowLen(g.length)).fill(EMPTY));
  g[r][c] = v;
}
export function count(g, test = (v) => v !== EMPTY) {
  let n = 0;
  for (const row of g) for (const v of row) if (v !== EMPTY && test(v)) n++;
  return n;
}
export function colorsOn(g) {
  const s = new Set();
  for (const row of g) for (const v of row) if (isColor(v)) s.add(v);
  return [...s].sort((a, b) => a - b);
}
// the lowest row with anything in it, or -1
export function lowest(g) {
  for (let r = g.length - 1; r >= 0; r--) if (g[r].some((v) => v !== EMPTY)) return r;
  return -1;
}
// the cells that no longer hang from the ceiling
export function orphans(g) {
  const seen = g.map((row) => row.map(() => false)), stack = [];
  if (g.length) g[0].forEach((v, c) => { if (v !== EMPTY) { seen[0][c] = true; stack.push([0, c]); } });
  while (stack.length) {
    const [r, c] = stack.pop();
    for (const [rr, cc] of neighbours(r, c)) if (!seen[rr]?.[cc] && at(g, rr, cc) !== EMPTY) { seen[rr][cc] = true; stack.push([rr, cc]); }
  }
  const out = [];
  g.forEach((row, r) => row.forEach((v, c) => { if (v !== EMPTY && !seen[r][c]) out.push([r, c]); }));
  return out;
}
// the cells of one colour touching (r, c), with their distance in steps from it
function group(g, r, c, color) {
  const out = [[r, c, 0]], seen = new Set([r * 16 + c]);
  for (let i = 0; i < out.length; i++) {
    const [r0, c0, d] = out[i];
    for (const [rr, cc] of neighbours(r0, c0)) {
      const k = rr * 16 + cc;
      if (!seen.has(k) && at(g, rr, cc) === color) { seen.add(k); out.push([rr, cc, d + 1]); }
    }
  }
  return out;
}

// ---------- the shot's path ----------
// From the cannon at the angle (radians from the right horizontal, up is π/2) with the field's top at `top`: the path's
// corners (the start, every bounce off a wall, the end), the cell where the bubble stays, and the length.
export function trace(g, top, angle) {
  let x = CANNON.x, y = CANNON.y, dx = Math.cos(angle), dy = -Math.sin(angle);
  const pts = [[x, y]], STEP = 0.05;
  let len = 0, hit = null;
  for (let i = 0; i < 4000 && !hit; i++) {
    let nx = x + dx * STEP, ny = y + dy * STEP;
    if (nx < 0.5 || nx > W - 0.5) {   // the wall: the exact point of the bounce, then on
      const wx = nx < 0.5 ? 0.5 : W - 0.5, k = (wx - x) / dx;
      x += dx * k; y += dy * k; len += k;
      pts.push([x, y]);
      dx = -dx;
      continue;
    }
    x = nx; y = ny; len += STEP;
    if (y <= top + 0.5) { y = top + 0.5; hit = 'ceiling'; break; }
    // the bubbles near the point
    const r0 = Math.round((y - top - 0.5) / RH);
    for (let r = Math.max(0, r0 - 1); r <= Math.min(g.length - 1, r0 + 1) && !hit; r++) {
      const cy = cellY(r, top);
      for (let c = 0; c < rowLen(r); c++) {
        if (g[r][c] === EMPTY) continue;
        const ex = cellX(r, c) - x, ey = cy - y;
        if (ex * ex + ey * ey < HIT * HIT) { hit = 'bubble'; break; }
      }
    }
  }
  pts.push([x, y]);
  return { pts, len, cell: snap(g, top, x, y), x, y };
}
// the free cell nearest to where a shot stopped that hangs on something (the ceiling or a bubble)
export function snap(g, top, x, y) {
  const r0 = Math.max(0, Math.round((y - top - 0.5) / RH));
  let best = null, bd = Infinity;
  for (let r = Math.max(0, r0 - 1); r <= r0 + 1; r++) {
    for (let c = 0; c < rowLen(r); c++) {
      if (at(g, r, c) !== EMPTY) continue;
      if (r > 0 && !neighbours(r, c).some(([rr, cc]) => at(g, rr, cc) !== EMPTY)) continue;
      const ex = cellX(r, c) - x, ey = cellY(r, top) - y, d = ex * ex + ey * ey;
      if (d < bd) { bd = d; best = [r, c]; }
    }
  }
  return best || [r0, Math.max(0, Math.min(rowLen(r0) - 1, Math.round(x - (r0 % 2 ? 1 : 0.5))))];
}

// What a bubble of `color` put at (r, c) does to the field g (changed in place): the colour it takes (a rainbow takes
// the colour that makes the biggest group), the cells that pop (with the step at which each goes, for the cascade), the
// bombs that went off, the cells that fall. Popped and fallen cells are emptied.
export function settle(g, r, c, color, pick = () => 0) {
  if (color === RAINBOW) {
    let bestC = -1, bestN = 0;
    for (const [rr, cc] of neighbours(r, c)) {
      const v = at(g, rr, cc);
      if (!isColor(v)) continue;
      put(g, r, c, v);
      const n = group(g, r, c, v).length;
      if (n > bestN) { bestN = n; bestC = v; }
    }
    if (bestC < 0) { const cs = colorsOn(g); bestC = cs.length ? cs[Math.floor(pick() * cs.length)] : 0; }
    color = bestC;
  }
  put(g, r, c, color);
  const popped = [], booms = [], gone = new Set();
  const take = (rr, cc, step, v) => { const k = rr * 16 + cc; if (gone.has(k)) return false; gone.add(k); popped.push({ r: rr, c: cc, v, step }); return true; };
  const grp = group(g, r, c, color);
  if (grp.length >= 3) for (const [rr, cc, d] of grp) take(rr, cc, d, color);
  // bombs: touched by the shot or by a pop, then by each other's blast
  const lit = [];
  const touch = (rr, cc, step) => { for (const [br, bc] of neighbours(rr, cc)) if (at(g, br, bc) === BOMB && !gone.has(br * 16 + bc)) { take(br, bc, step + 1, BOMB); lit.push([br, bc, step + 1]); } };
  touch(r, c, 0);
  for (const p of popped.slice()) if (p.v !== BOMB) touch(p.r, p.c, p.step);
  for (let i = 0; i < lit.length; i++) {
    const [br, bc, step] = lit[i];
    booms.push({ r: br, c: bc, step });
    for (const [rr, cc] of neighbours(br, bc)) {
      const v = at(g, rr, cc);
      if (v === EMPTY) continue;
      if (take(rr, cc, step + 1, v) && v === BOMB) lit.push([rr, cc, step + 1]);
    }
    if (!gone.has(r * 16 + c)) take(r, c, step + 1, color);   // (the shot next to a bomb goes with it)
  }
  for (const p of popped) g[p.r][p.c] = EMPTY;
  const fell = orphans(g).map(([rr, cc]) => { const v = g[rr][cc]; g[rr][cc] = EMPTY; return { r: rr, c: cc, v }; });
  while (g.length && g[g.length - 1].every((v) => v === EMPTY)) g.pop();
  return { color, popped, booms, fell };
}

// ---------- a level being played ----------
// options: endless — the menu's demo (never ends, a cleared field starts over); def — a level of one's own (tests)
export class Game {
  constructor(level, seed = 1, { endless = false, def = LEVELS[level] } = {}) {
    this.level = level;
    this.def = def;
    const levelDef = def;
    this.rand = rng(seed);
    this.endless = endless;
    this.grid = parse(levelDef.rows);
    this.lamps = levelDef.lamps || 6;         // misses before the ceiling comes down
    this.pity = levelDef.pity || 3;           // misses in a row before a rainbow bubble
    this.misses = 0;                          // lamps lit
    this.streak = 0;                          // shots in a row that popped nothing
    this.drops = 0;                           // times the ceiling came down
    this.shots = 0;
    this.state = 'aim';                       // aim, fly, won, failed
    this.angle = Math.PI / 2;
    this.shot = null;                         // { color, pts, len, d, cell } in flight
    this.events = [];
    this.start = count(this.grid);
    this.queue = [this.newColor(), this.newColor()];
    this.over = false;
  }
  get top() { return this.drops * RH; }
  get current() { return this.queue[0]; }
  get next() { return this.queue[1]; }
  get stars() { return this.drops === 0 ? 3 : this.drops === 1 ? 2 : 1; }
  get left() { return count(this.grid); }
  newColor() {
    const cs = colorsOn(this.grid);
    return cs.length ? cs[Math.floor(this.rand() * cs.length)] : 0;
  }
  aim(angle) { this.angle = Math.max(MIN_ANGLE, Math.min(Math.PI - MIN_ANGLE, angle)); }
  path(angle = this.angle) { return trace(this.grid, this.top, angle); }
  swap() {
    if ((this.state !== 'aim' && this.state !== 'fly') || this.queue[0] === this.queue[1]) return false;
    [this.queue[0], this.queue[1]] = [this.queue[1], this.queue[0]];
    this.events.push({ type: 'swap' });
    return true;
  }
  fire() {
    if (this.state !== 'aim') return false;
    const p = this.path();
    this.shot = { color: this.queue.shift(), pts: p.pts, len: p.len, d: 0, cell: p.cell, x: p.pts[0][0], y: p.pts[0][1], bounces: 0 };
    this.queue.push(this.newColor());
    this.shots++;
    this.state = 'fly';
    this.events.push({ type: 'fire', color: this.shot.color });
    return true;
  }
  // where the flying bubble is: along the path's corners (a wall event for each corner passed)
  place(s) {
    let d = s.d, i = 1;
    for (; i < s.pts.length - 1; i++) {
      const l = Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1]);
      if (d <= l) break;
      d -= l;
    }
    const [x0, y0] = s.pts[i - 1], [x1, y1] = s.pts[i], l = Math.hypot(x1 - x0, y1 - y0);
    const k = l ? Math.min(1, d / l) : 1;
    s.x = x0 + (x1 - x0) * k; s.y = y0 + (y1 - y0) * k;
    if (l) { s.vx = (x1 - x0) / l; s.vy = (y1 - y0) / l; }
    while (s.bounces < i - 1) { s.bounces++; this.events.push({ type: 'wall', x: s.pts[s.bounces][0], y: s.pts[s.bounces][1] }); }
  }
  advance(dt) {
    if (this.state !== 'fly') return;
    const s = this.shot;
    s.d = Math.min(s.len, s.d + SPEED * dt);
    this.place(s);
    if (s.d >= s.len) this.land();
  }
  land() {
    const s = this.shot, [r, c] = s.cell;
    this.shot = null;
    const res = settle(this.grid, r, c, s.color, this.rand);
    const top = this.top;
    this.events.push({ type: 'stick', r, c, color: res.color, x: cellX(r, c), y: cellY(r, top), rainbow: s.color === RAINBOW });
    for (const p of res.popped) this.events.push({ type: 'pop', v: p.v, step: p.step, x: cellX(p.r, p.c), y: cellY(p.r, top) });
    for (const b of res.booms) this.events.push({ type: 'boom', step: b.step, x: cellX(b.r, b.c), y: cellY(b.r, top) });
    const fx = res.fell.map((p) => ({ v: p.v, x: cellX(p.r, p.c), y: cellY(p.r, top) }));
    if (fx.length) this.events.push({ type: 'fall', list: fx, after: res.popped.reduce((m, p) => Math.max(m, p.step), 0) });
    const gone = res.popped.length + res.fell.length;
    if (gone) this.events.push({ type: 'cascade', popped: res.popped.length, fell: res.fell.length });
    if (res.popped.length) this.streak = 0;
    else { this.streak++; this.misses++; }
    let reward = false;
    if (gone >= BIG || this.streak >= this.pity) { reward = true; this.streak = 0; }
    // the won field: nothing of a colour left (stones and bombs left fall with the last pop)
    if (!colorsOn(this.grid).length) {
      const rest = [];
      this.grid.forEach((row, rr) => row.forEach((v, cc) => { if (v !== EMPTY) rest.push({ v, x: cellX(rr, cc), y: cellY(rr, top) }); }));
      if (rest.length) this.events.push({ type: 'fall', list: rest, after: 1 });
      this.grid = [];
      if (this.endless) { this.restart(); return; }
      this.state = 'won'; this.over = true;
      this.events.push({ type: 'won', stars: this.stars });
      return;
    }
    if (this.misses >= this.lamps) {
      this.misses = 0; this.drops++;
      this.events.push({ type: 'drop' });
    } else if (!res.popped.length) this.events.push({ type: 'lamp', n: this.misses });
    // the cannon: only colours still on the field
    const cs = colorsOn(this.grid);
    for (let i = 0; i < this.queue.length; i++) if (this.queue[i] !== RAINBOW && !cs.includes(this.queue[i])) this.queue[i] = this.newColor();
    if (reward && !this.queue.includes(RAINBOW)) { this.queue[1] = RAINBOW; this.events.push({ type: 'rainbow' }); }
    if (lowest(this.grid) + this.drops >= LIMIT) {
      if (this.endless) { this.restart(); return; }
      this.state = 'failed'; this.over = true;
      this.events.push({ type: 'failed' });
      return;
    }
    this.state = 'aim';
  }
  restart() {
    this.grid = parse(this.def.rows); this.drops = 0; this.misses = 0; this.streak = 0;
    this.queue = [this.newColor(), this.newColor()];
    this.state = 'aim';
    this.events.push({ type: 'restart' });
  }
}
