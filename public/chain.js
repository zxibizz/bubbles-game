// The rules of the wind-up toy: no drawing, no page — the tests and the bot run them in Node.
//
// A toy crawls along a groove (tracks.js): its head, then a body of coloured balls. The chain is pushed from behind:
// only the last piece drives, the pieces ahead of a gap stand until it catches them up. The cannon at the bottom shoots
// a ball along a straight line bouncing off the side walls; a ball it touches lets the new one into the chain beside
// it, and three or more of one colour in a row pop. When the two edges of a gap are of one colour, the piece ahead
// rolls back, clacks into the one behind and pops again if that makes three (a chain reaction). A head left with no
// balls before the gap rolls back to the body by itself.
//
// The spring: popped balls unwind it (chain reactions more). While it is wound, new balls come out of the groove's
// start, a little quicker while the toy is short; when it runs down, the tail comes out last. No balls left after that —
// won; the head at the groove's end — failed. Now and then a ball comes out of the box with a bonus (slow, back, bomb,
// rainbow) and carries it until it pops; there is never more than one on the toy.
//
// Calm on purpose: after the drive out the last piece changes its speed only gradually and is never quick.
import { LEVELS, makeTrack, W, H, CANNON } from './tracks.js';

export { LEVELS, W, H, CANNON };
export const DT = 1 / 120;                     // the fixed step of the physics
export const MIN_ANGLE = 9 * Math.PI / 180;    // the aim, from the horizontal
export const SPEED = 24;                       // the shot, units a second
export const RELOAD = 0.25;                    // seconds between shots
export const HIT = 0.85;                       // a shot touches a ball this close to its centre
export const HEAD_W = 1.75;                    // the head's width in balls
export const HEAD_HIT = 1.2;                   // a shot touches the head this close to its centre
const HEAD_AT = (1 + HEAD_W) / 2;            // where the head stands just out of the box: room for one ball behind
export const CRUISE_MAX = 1.2;                 // after the drive out the last piece is never quicker, units a second
export const COLORS = 6, RAINBOW = 12;
export const BONUSES = ['slow', 'back', 'bomb', 'rainbow'];
export const BONUS_GAP = 18;                   // balls out of the box from one bonus to the next, at least about

const GROW = 0.14;            // seconds for the neighbours to make room for a new ball
const RUSH = 8;               // the quick start, units a second
const RUSH_BRAKE = 5;         // how softly it ends: units a second, every second
const RUSH_END = 1.1;         // the speed the quick start ends with
const ACC = 1, BRAKE = 1.6;   // how fast the last piece may speed up and slow down after that
const BACK_ACC = 5;           // the same into and out of the crawl back
const DANGER = 0.8;           // the last fifth of the groove: slower
const DANGER_SPEED = 0.55;
const ROLL_DELAY = 0.22, ROLL_ACC = 18, ROLL_MAX = 8;    // the piece ahead of a gap rolling back
const HEAD_ROLL = 5;          // a bare head rolling back to the body
const KNOCK = 0.22, KNOCK_SPEED = 2;     // the knock of a clack: units back (more in a chain reaction), how fast
export const SLOW = 0.35;
const SLOW_TIME = 6, BACK_TIME = 2.2, BACK_SPEED = 1.15;
const BOMB_R = 2.2;           // a bomb pops the balls this close
const PAIR = 0.6;             // how often a single ball out of the box gets a twin
const GAP_WIND = 2;           // a shot through a gap unwinds like this many balls
const EPS = 2e-3;

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// the distance two neighbours in the chain keep (w — a ball's width: it grows from 0 as it gets in)
const need = (a, b) => (a.w + b.w) / 2;
const touching = (a, b) => a.s - b.s <= need(a, b) + EPS;
const isBall = (it) => it.kind === 'ball';

// options: def — a level of one's own (tests): besides a level's fields, start — the colours of the balls from the head
// as digits ("00112"), headAt — where the head is, bonuses: false
export class ToyGame {
  constructor(level, seed = 1, { def = LEVELS[level] } = {}) {
    this.level = level;
    this.def = def;
    this.toy = def.toy || 'lion';
    this.track = def.track || makeTrack(def.points);
    this.rand = rng(seed);
    this.time = 0;
    this.acc = 0;
    this.ids = 0;
    this.state = 'aim';               // aim, won, failed
    this.angle = Math.PI / 2;
    this.spring = def.wind === 0 ? 0 : 1;
    this.danger = 0;
    this.combo = 0;                   // the longest chain reaction so far
    this.fired = 0;
    this.shots = [];                  // { id, x, y, dx, dy, color, through }
    this.events = [];
    this.reload = 0;
    this.slowT = 0;
    this.backT = 0;
    this.rushTo = (def.intro ?? 0.3) * this.track.length;
    const head = this.item('head', def.headAt ?? HEAD_AT);
    head.w = HEAD_W;
    this.items = [head];              // the head, the balls from it back, the tail once it is out
    for (const ch of def.start || '') {
      const prev = this.items[this.items.length - 1], it = this.item('ball', 0, Number(ch));
      it.s = prev.s - need(prev, it);
      this.items.push(it);
    }
    if (def.start) this.rushTo = 0;
    this.v = def.speed;               // how fast the last piece goes now
    this.driven = head.s;             // how much of the groove the quick start has filled
    this.maxHead = head.s;
    this.queue = [this.newColor(), this.newColor()];
    this.bonusIn = Math.round(BONUS_GAP / 2 + this.rand() * 4);   // balls until a bonus; the first one comes sooner
  }

  item(kind, s, color = -1) { return { id: ++this.ids, kind, color, s, w: 1, bonus: null, gap: false, depth: 0, roll: null, knock: 0, anchor: null, side: 0, fresh: false }; }
  get balls() { return this.items.filter(isBall); }
  get head() {
    const [h, next] = this.items;
    return { s: h.s, alone: !!next && !touching(h, next) };
  }
  get tail() {
    const t = this.items[this.items.length - 1];
    return t.kind === 'tail' ? { s: t.s } : null;
  }
  get current() { return this.queue[0]; }
  get next() { return this.queue[1]; }
  get over() { return this.state !== 'aim'; }
  get stars() {
    const k = this.maxHead / this.track.length;
    return k < 0.62 ? 3 : k < DANGER ? 2 : 1;
  }
  // the colours on the toy (before any ball is out — the level's)
  colors() {
    const set = new Set();
    for (const it of this.items) if (isBall(it)) set.add(it.color);
    if (!set.size) for (let i = 0; i < this.def.colors; i++) set.add(i);
    return [...set].sort((a, b) => a - b);
  }
  newColor() {
    const cs = this.colors();
    return cs[Math.floor(this.rand() * cs.length)];
  }
  emit(type, x, y, more) { this.events.push({ type, x, y, ...more }); }
  emitAt(type, s, more) { const p = this.track.at(s); this.emit(type, p.x, p.y, more); }

  // ---------- the player ----------
  aim(angle) { this.angle = Math.max(MIN_ANGLE, Math.min(Math.PI - MIN_ANGLE, angle)); }
  swap() {
    if (this.over || this.queue[0] === this.queue[1]) return false;
    this.queue.reverse();
    this.emit('swap', CANNON.x, CANNON.y);
    return true;
  }
  fire() {
    if (this.over || this.reload > 0) return false;
    const color = this.queue.shift();
    this.queue.push(this.newColor());
    this.shots.push({ id: ++this.ids, x: CANNON.x, y: CANNON.y, dx: Math.cos(this.angle), dy: -Math.sin(this.angle), color, through: false });
    this.reload = RELOAD;
    this.fired++;
    this.emit('fire', CANNON.x, CANNON.y, { color });
    return true;
  }
  // what a shot can touch
  targets() {
    const out = [];
    for (const it of this.items) {
      if (it.s < 0 || it.kind === 'tail') continue;
      const p = this.track.at(it.s);
      out.push({ it, x: p.x, y: p.y, angle: p.angle });
    }
    return out;
  }
  // the aim line: the corners (the start, every bounce, the end) and where the shot would get in:
  // hit { x, y, id, ahead } — beside which ball (ahead: on the head's side of it), or null when it flies away
  path(angle = this.angle, targets = this.targets()) {
    const a = Math.max(MIN_ANGLE, Math.min(Math.PI - MIN_ANGLE, angle));
    const m = { x: CANNON.x, y: CANNON.y, dx: Math.cos(a), dy: -Math.sin(a) };
    const pts = [[m.x, m.y]];
    const hit = march(m, 200, targets, pts);
    pts.push([m.x, m.y]);
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return { pts, len, hit: hit ? { x: m.x, y: m.y, id: hit.it.id, ahead: aheadOf(hit, m) } : null };
  }

  // ---------- time ----------
  advance(dt) {
    this.acc += Math.min(dt, 0.25);
    while (this.acc >= DT - 1e-9 && !this.over) { this.acc -= DT; this.step(); }
  }
  step() {
    this.time += DT;
    this.reload = Math.max(0, this.reload - DT);
    this.slowT = Math.max(0, this.slowT - DT);
    this.grow();
    this.drive();
    this.spawn();
    this.settle();
    this.fly();
    this.popGrown();
    this.look();
  }

  // a new ball swells beside its anchor
  grow() {
    for (const it of this.items) {
      if (it.w >= 1) continue;
      it.w = Math.min(1, it.w + DT / GROW);
      if (it.anchor) it.s = it.anchor.s + it.side * need(it, it.anchor);
    }
  }
  // how fast the last piece goes
  pace() { return this.v; }
  // how fast it is to go: the quick start brakes softly; after it — the level's speed, hurried a little by the spring
  want() {
    const head = this.items[0], L = this.track.length, speed = this.def.speed;
    if (this.backT > 0) return -BACK_SPEED;   // (a crawl back popped during the quick start works too)
    if (this.rushTo) {
      const left = this.rushTo - this.driven;
      if (left > 0) return Math.max(speed, Math.min(RUSH, Math.sqrt(RUSH_END ** 2 + 2 * RUSH_BRAKE * left)));
      this.rushTo = 0;
    }
    let v = speed, k = this.haste();
    if (head.s > DANGER * L) v *= DANGER_SPEED;
    // a long way behind the rest: hurry
    for (let i = this.items.length - 1; i > 0; i--) {
      const a = this.items[i - 1], b = this.items[i];
      if (touching(a, b)) continue;
      if (a.kind !== 'head') k = Math.max(k, 1 + Math.min(8, Math.max(0, a.s - b.s - 4)) * 0.5);
      break;
    }
    const q = Math.min(v * k, Math.max(CRUISE_MAX, v));
    return this.slowT > 0 ? q * SLOW : q;   // on the end: neither the hurry nor its ceiling swallows the bonus
  }
  // the spring hurries a short toy: how many times quicker than its speed the last piece goes. fill — the share of the
  // groove the toy is to take up, rush — the most it hurries; at the fill and beyond, by the chest and with the spring
  // run down — 1, no hurry
  haste() {
    const items = this.items, L = this.track.length, { fill = 0, rush = 1 } = this.def;
    if (this.spring <= 0 || !fill || items[0].s > DANGER * L) return 1;
    let i = items.length - 1;
    while (i > 0 && touching(items[i - 1], items[i])) i--;   // the front of the piece that drives
    const short = Math.max(0, Math.min(1, 1 - items[i].s / (fill * L)));
    return 1 + (rush - 1) * short * (2 - short);
  }
  drive() {
    const items = this.items, n = items.length, last = items[n - 1];
    const want = this.want();
    this.backT = Math.max(0, this.backT - DT);
    // the quick start follows its own soft braking; later the speed changes gradually
    const back = want < 0 || this.v < 0;
    const up = this.rushTo ? 16 : back ? BACK_ACC : ACC, down = this.rushTo ? 16 : back ? BACK_ACC : BRAKE;
    this.v += Math.max(-down * DT, Math.min(up * DT, want - this.v));
    if (this.v < 0) {
      // everything crawls back, but not into the hole it came from
      const d = Math.min(-this.v * DT, Math.max(0, items[0].s - 0.15 * this.track.length));
      for (const it of items) it.s -= d;
    } else if (n > 1) {
      last.s += this.v * DT;
      if (this.rushTo) this.driven += this.v * DT;
    }
    // the knock of a clack: the piece goes back, not into the one behind
    for (let i = 0; i < items.length; i++) {
      if (!items[i].knock) continue;
      let a = i, b = i;
      while (a > 0 && touching(items[a - 1], items[a])) a--;
      while (b < items.length - 1 && touching(items[b], items[b + 1])) b++;
      let d = Math.min(items[i].knock, KNOCK_SPEED * DT);
      items[i].knock -= d;
      if (items[i].knock < 1e-6) items[i].knock = 0;
      if (b < items.length - 1) d = Math.min(d, items[b].s - items[b + 1].s - need(items[b], items[b + 1]));
      d = Math.max(0, Math.min(d, items[a].s - 1));
      for (let k = a; k <= b; k++) items[k].s -= d;
    }
    this.push();
    this.rollBack();
  }
  // no two closer than they should be: the ones ahead give way
  push() {
    const items = this.items;
    for (let i = items.length - 2; i >= 0; i--) items[i].s = Math.max(items[i].s, items[i + 1].s + need(items[i], items[i + 1]));
  }
  rollBack() {
    const items = this.items;
    for (let i = 0; i < items.length; i++) {
      const a = items[i], b = items[i + 1];
      const gap = !!b && !touching(a, b);
      // a bare head (or a head with nothing behind it at all) goes back to the body
      if (a.kind === 'head') {
        if (gap) a.s = Math.max(b.s + need(a, b), a.s - HEAD_ROLL * DT);
        else if (!b) a.s = Math.max(HEAD_AT, a.s - HEAD_ROLL * DT);
        continue;
      }
      if (!gap || !isBall(a) || !isBall(b) || a.color !== b.color) { a.roll = null; continue; }
      if (!a.roll) a.roll = { t: 0, v: 0 };
      a.roll.t += DT;
      if (a.roll.t < ROLL_DELAY) continue;
      if (!a.roll.v) this.emitAt('rollback', a.s, { color: a.color });
      a.roll.v = Math.min(ROLL_MAX, a.roll.v + ROLL_ACC * DT);
      const d = Math.min(a.roll.v * DT, a.s - b.s - need(a, b));
      // the whole piece: from item i up to the next gap towards the head
      let j = i;
      while (j > 0 && touching(items[j - 1], items[j])) j--;
      for (let k = j; k <= i; k++) items[k].s -= d;
    }
  }

  spawn() {
    const items = this.items, last = items[items.length - 1];
    if (last.kind === 'tail') return;
    const room = last.s - (last.w + 1) / 2;   // (what comes out is a ball wide)
    if (room < 0) return;
    const s = room < 0.12 ? room : 0;
    if (this.spring <= 0) { items.push(this.item('tail', s)); return; }
    const it = this.item('ball', s, this.boxColor());
    this.giveBonus(it);
    items.push(it);
  }
  // colours mostly in twos, never three in a row out of the box
  boxColor() {
    const cs = [...Array(this.def.colors).keys()];
    const prev = this.items[this.items.length - 1], before = this.items[this.items.length - 2];
    const any = (list) => list[Math.floor(this.rand() * list.length)];
    if (!isBall(prev)) return any(cs);
    const pair = !!before && isBall(before) && before.color === prev.color;
    if (!pair && this.rand() < PAIR) return prev.color;
    return any(pair ? cs.filter((c) => c !== prev.color) : cs);
  }
  // a bonus is only ever given to a ball still in the box
  giveBonus(it) {
    const kinds = this.def.bonuses;
    if (!kinds?.length) return;
    if (--this.bonusIn > 0 || this.items.some((o) => o.bonus)) return;
    it.bonus = kinds[Math.floor(this.rand() * kinds.length)];
    this.bonusIn = Math.round(BONUS_GAP + this.rand() * 6 - 2);
  }

  // pieces that have just met
  settle() {
    const items = this.items;
    for (let i = 0; i < items.length - 1; i++) {
      const a = items[i], b = items[i + 1];
      if (!touching(a, b)) { a.gap = true; continue; }
      if (!a.gap) continue;
      a.gap = false;
      const rolled = !!a.roll?.v;
      a.roll = null;
      this.emitAt('clack', (a.s + b.s) / 2);
      if (!isBall(a) || !isBall(b) || a.color !== b.color) continue;
      const run = this.run(i);
      const depth = (a.depth || 1) + 1;
      a.depth = 0;
      if (rolled) a.knock += KNOCK * Math.min(3, depth - 1);
      if (run.length >= 3) this.pop(run, depth);
      return;   // (the list has changed; the rest next step)
    }
  }
  // the balls of one colour in a row through item i
  run(i) {
    const items = this.items, color = items[i].color;
    let a = i, b = i;
    while (a > 0 && isBall(items[a - 1]) && items[a - 1].color === color && touching(items[a - 1], items[a])) a--;
    while (b < items.length - 1 && isBall(items[b + 1]) && items[b + 1].color === color && touching(items[b], items[b + 1])) b++;
    return items.slice(a, b + 1);
  }

  // take the balls out: the bonuses on them work, the spring unwinds
  pop(list, depth = 1) {
    const gone = new Set(list), bonuses = [];
    for (const it of gone) {   // (a set grows while being walked: a bomb takes more, and their bombs more still)
      if (!it.bonus) continue;
      const p = this.track.at(it.s);
      bonuses.push({ type: it.bonus, x: p.x, y: p.y });
      if (it.bonus !== 'bomb') continue;
      for (const o of this.items) {
        if (!isBall(o) || gone.has(o) || o.s < 0) continue;
        const q = this.track.at(o.s);
        if (Math.hypot(q.x - p.x, q.y - p.y) <= BOMB_R) gone.add(o);
      }
    }
    let i = 0;
    for (const it of gone) this.emitAt('pop', it.s, { color: it.color, i: i++, n: gone.size, depth });
    // every hole is a gap behind the item ahead of it
    const rest = [];
    let hole = false;
    for (const it of this.items) {
      if (gone.has(it)) {
        if (!hole) { const a = rest[rest.length - 1]; a.gap = true; a.depth = depth; a.roll = null; hole = true; }
      } else { rest.push(it); hole = false; }
      if (gone.has(it.anchor)) it.anchor = null;
    }
    this.items = rest;
    if (depth > 1) { this.combo = Math.max(this.combo, depth); this.emitAt('chain', list[0].s, { n: depth }); }
    for (const b of bonuses) {
      if (b.type === 'slow') this.slowT = SLOW_TIME;
      else if (b.type === 'back') this.backT = BACK_TIME;
      else if (b.type === 'rainbow') this.queue[0] = RAINBOW;
      this.emit('bonus', b.x, b.y, { bonus: b.type });
    }
    this.unwind(gone.size * (1 + 0.5 * (depth - 1)));
    const cs = this.colors();
    for (let k = 0; k < this.queue.length; k++) if (this.queue[k] !== RAINBOW && !cs.includes(this.queue[k])) this.queue[k] = this.newColor();
  }
  unwind(n) {
    if (this.spring <= 0) return;
    this.spring = Math.max(0, this.spring - n / this.def.wind);
    if (this.spring < 1e-9) { this.spring = 0; this.emitAt('springOut', this.items[0].s); }
  }

  fly() {
    if (!this.shots.length) return;
    for (const shot of this.shots.slice()) {
      const hit = march(shot, SPEED * DT, this.targets(), null);
      if (hit) {
        this.shots.splice(this.shots.indexOf(shot), 1);
        this.insert(shot, hit);
      } else if (shot.y < -0.5) this.shots.splice(this.shots.indexOf(shot), 1);
      else if (!shot.through && this.inGap(shot.x, shot.y)) shot.through = true;
    }
  }
  // is the point in the groove inside a gap of the toy
  inGap(x, y) {
    const items = this.items;
    for (let i = 0; i < items.length - 1; i++) {
      const a = items[i], b = items[i + 1];
      if (a.s - b.s < need(a, b) + 0.7) continue;
      for (let s = Math.max(0, b.s + b.w / 2 + 0.25); s <= a.s - a.w / 2 - 0.25; s += 0.3) {
        const p = this.track.at(s);
        if ((p.x - x) ** 2 + (p.y - y) ** 2 < 0.2) return true;
      }
    }
    return false;
  }
  // the shot gets into the chain beside the ball it touched
  insert(shot, hit) {
    const items = this.items, at = hit.it;
    let i = items.indexOf(at);
    const ahead = at.kind !== 'head' && aheadOf(hit, shot);   // nothing goes before the head
    const k = ahead ? i : i + 1;
    let color = shot.color;
    if (color === RAINBOW) color = this.rainbowColor(k);
    const it = this.item('ball', at.s, color);
    it.w = 0;
    it.fresh = true;
    it.anchor = at;
    it.side = ahead ? 1 : -1;
    it.from = { x: shot.x, y: shot.y };
    it.s = at.s + it.side * need(it, at);
    if (!ahead) {   // the gap behind the ball touched is now behind the new one
      it.gap = at.gap; it.depth = at.depth; it.roll = at.roll;
      at.gap = false; at.roll = null;
    }
    items.splice(k, 0, it);
    this.emit('insert', shot.x, shot.y, { color, id: it.id });
    if (shot.through) {
      this.emit('gap', shot.x, shot.y);
      this.unwind(GAP_WIND);
    }
  }
  // the colour of a neighbour that makes the longest row at place k
  rainbowColor(k) {
    const items = this.items;
    let best = null, n = 0;
    for (const j of [k - 1, k]) {
      const o = items[j];
      if (!o || !isBall(o)) continue;
      let len = 0;
      for (let m = k - 1; m >= 0 && items[m].color === o.color; m--) len++;
      for (let m = k; m < items.length && items[m].color === o.color; m++) len++;
      if (len > n) { n = len; best = o.color; }
    }
    return best ?? this.newColor();
  }
  // a ball that has got fully in pops its row
  popGrown() {
    for (const it of this.items) {
      if (!it.fresh || it.w < 1) continue;
      it.fresh = false;
      it.anchor = null;
      const run = this.run(this.items.indexOf(it));
      if (run.length >= 3) { this.pop(run, 1); return; }
    }
  }

  // the end of the groove, the last ball
  look() {
    const head = this.items[0], L = this.track.length;
    this.maxHead = Math.max(this.maxHead, Math.min(head.s, L));
    const d = Math.max(0, Math.min(1, (head.s - DANGER * L) / ((1 - DANGER) * L)));
    if (d > 0 && !this.danger) this.emitAt('danger', head.s);
    this.danger = d;
    if (this.spring <= 0 && !this.items.some(isBall)) return this.end('won', head.s, { stars: this.stars });
    if (head.s >= L) return this.end('failed', L);
  }
  end(state, s, more) {
    this.state = state;
    this.shots = [];
    this.emitAt(state, s, more);
  }
}

// Move a shot { x, y, dx, dy } by dist, bouncing off the side walls (the bounce points go into pts); stops at the first
// target it touches and returns it, or null (also when it has left the top of the field).
function march(m, dist, targets, pts) {
  while (dist > 1e-9) {
    const wall = m.dx > 1e-9 ? (W - 0.5 - m.x) / m.dx : m.dx < -1e-9 ? (0.5 - m.x) / m.dx : Infinity;
    const top = m.dy < 0 ? (-0.5 - 1e-6 - m.y) / m.dy : Infinity;
    const run = Math.max(0, Math.min(dist, wall, top));
    let best = null, bt = run;
    for (const c of targets) {
      const r = c.it.kind === 'head' ? HEAD_HIT : HIT;
      const ex = c.x - m.x, ey = c.y - m.y, b = ex * m.dx + ey * m.dy, q = ex * ex + ey * ey - r * r;
      const disc = b * b - q;
      if (disc < 0 || b < 0) continue;
      const t = Math.max(0, b - Math.sqrt(disc));
      if (t <= bt) { bt = t; best = c; }
    }
    m.x += m.dx * bt; m.y += m.dy * bt;
    if (best) return best;
    dist -= run;
    if (run === top) { m.y = Math.min(m.y, -0.5 - 1e-6); return null; }
    if (run === wall) { m.dx = -m.dx; pts?.push([m.x, m.y]); }
  }
  return null;
}
// which side of the touched ball the shot came to: towards the head or towards the tail
const aheadOf = (target, p) => (p.x - target.x) * Math.cos(target.angle) + (p.y - target.y) * Math.sin(target.angle) > 0;
