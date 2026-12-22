import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ToyGame, LEVELS, CANNON, MIN_ANGLE, RAINBOW, W, rng } from '../public/chain.js';
import { makeTrack } from '../public/tracks.js';

const LINE = [[0, 5], [4.5, 5], [9, 5], [13.5, 5]];
const ROWS = [[0.5, 3], [2.5, 3], [4.5, 3], [6.5, 3], [7.8, 4], [6.5, 5], [4.5, 5], [2.5, 5], [0.5, 5]];
// a still toy on a straight groove: start — the colours from the head, the spring run down, nothing moving by itself
const still = (start, more = {}) => new ToyGame(0, 1, { def: { points: LINE, colors: 6, speed: 0, intro: 0, wind: 0, bonuses: false, start, headAt: 8, ...more } });

const colors = (g) => g.balls.map((b) => b.color).join('');
function run(g, seconds) {
  const seen = [];
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) { g.advance(1 / 60); seen.push(...g.events.splice(0)); }
  return seen;
}
// shoot a ball of `color` so that it gets in beside `ball`, the shortest way there
function shoot(g, ball, ahead, color) {
  let best = null;
  for (let i = 0; i <= 2000; i++) {
    const angle = MIN_ANGLE + (Math.PI - 2 * MIN_ANGLE) * (i / 2000), { hit, len } = g.path(angle);
    if (hit && hit.id === ball.id && hit.ahead === ahead && (!best || len < best.len)) best = { angle, len };
  }
  assert.ok(best, 'no angle reaches the ball');
  g.queue[0] = color;
  g.aim(best.angle);
  assert.ok(g.fire());
}
// the head and the balls touch one another (the tail may still be on its way)
const packed = (g) => g.items.filter((it) => it.kind !== 'tail').every((a, i, l) => !i || Math.abs(l[i - 1].s - a.s - 1) < 0.01);
// run until something happens
function until(g, type) {
  for (let i = 0; i < 600; i++) {
    g.advance(1 / 60);
    if (g.events.splice(0).some((e) => e.type === type)) return;
  }
  assert.fail(`no ${type}`);
}

test('the grooves stay in the field, away from the cannon, their loops apart', () => {
  assert.equal(LEVELS.length, 6);
  LEVELS.forEach((lv, n) => {
    const t = makeTrack(lv.points), pts = [];
    for (let s = 0; s <= t.length; s += 0.1) pts.push({ s, ...t.at(s) });
    for (const p of pts) {
      assert.ok(Math.hypot(p.x - CANNON.x, p.y - CANNON.y) >= 2.2, `level ${n + 1}: near the cannon at ${p.s}`);
      // (the entrance may start outside the field)
      if (p.s > 3) assert.ok(p.x >= 0.5 && p.x <= W - 0.5 && p.y >= 0.5, `level ${n + 1}: out of the field at ${p.s.toFixed(1)}: ${p.x.toFixed(2)} ${p.y.toFixed(2)}`);
    }
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 23; j < pts.length; j++) {
        const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
        assert.ok(d >= 1.35, `level ${n + 1}: ${pts[i].s.toFixed(1)} and ${pts[j].s.toFixed(1)} are ${d.toFixed(2)} apart`);
      }
    }
  });
});

test('a shot gets in on either side of a ball, the part ahead makes room', () => {
  for (const [ahead, want] of [[true, '01401'], [false, '01041']]) {
    const g = still('0101');
    shoot(g, g.balls[2], ahead, 4);
    const ev = run(g, 1);
    assert.ok(ev.some((e) => e.type === 'insert'));
    assert.equal(colors(g), want);
    assert.ok(packed(g));
    assert.ok(Math.abs(g.head.s - 9) < 0.01, `head ${g.head.s}`);
  }
});

test('three of a colour pop; unlike edges of the gap stand until the back catches up', () => {
  const g = still('2110');
  shoot(g, g.balls[1], true, 1);
  const ev = run(g, 3);
  assert.equal(ev.filter((e) => e.type === 'pop').length, 3);
  assert.equal(colors(g), '20');
  assert.equal(g.head.s, 9);   // pushed by the new ball, then standing
  assert.ok(g.balls[0].s - g.balls[1].s > 2.5, 'the gap stays');
  g.def.speed = 1;
  const more = run(g, 12);
  assert.ok(more.some((e) => e.type === 'clack'));
  assert.ok(packed(g));
  assert.ok(g.head.s > 9, 'then the back pushes the front');
});

test('like edges of a gap: the front rolls back, pops again — a chain reaction', () => {
  const g = still('001102');
  shoot(g, g.balls[2], true, 1);
  const ev = run(g, 3);
  const types = ev.map((e) => e.type);
  assert.ok(types.indexOf('rollback') > types.indexOf('pop'));
  assert.ok(types.indexOf('clack') > types.indexOf('rollback'));
  assert.equal(ev.find((e) => e.type === 'chain')?.n, 2);
  assert.equal(colors(g), '2');
  assert.ok(!g.head.alone);
});

test('a bare head rolls back to the body', () => {
  const g = still('1102');
  shoot(g, g.balls[0], true, 1);
  until(g, 'pop');
  g.advance(1 / 60);
  assert.ok(g.head.alone);
  run(g, 2);
  assert.ok(!g.head.alone);
  assert.ok(packed(g));
});

test('a bomb takes what is near it', () => {
  const g = still('2311450');
  g.balls[2].bonus = 'bomb';
  g.balls[2].bonusT = 9;
  shoot(g, g.balls[2], true, 1);
  const ev = run(g, 1);
  assert.equal(ev.find((e) => e.type === 'bonus')?.bonus, 'bomb');
  assert.ok(ev.filter((e) => e.type === 'pop').length >= 4);
  assert.ok(!colors(g).includes('1'));
});

test('slow, back and rainbow', () => {
  const act = (bonus) => {
    const g = still('23114', { speed: 0.5 });
    g.balls[2].bonus = bonus;
    g.balls[2].bonusT = 9;
    shoot(g, g.balls[2], true, 1);
    run(g, 0.6);
    return g;
  };
  assert.ok(act('slow').slowT > 4);
  assert.equal(act('rainbow').current, RAINBOW);
  const g = act('back'), s = g.head.s;
  run(g, 1);
  assert.ok(g.head.s < s - 0.8, 'the toy crawls back');
  const h = still('0110');
  shoot(h, h.balls[1], true, RAINBOW);
  run(h, 1);
  assert.equal(colors(h), '00');   // took the 1s' colour, popped, the 0s met
});

test('a shot through a gap is a bonus', () => {
  const g = new ToyGame(0, 1, { def: { points: ROWS, colors: 5, speed: 0, intro: 0, wind: 20, bonuses: false, start: '01234'.repeat(3), headAt: 14.5 } });
  // open the lower row above the cannon
  g.items = g.items.filter((it) => { const p = g.track.at(it.s); return !(p.y > 4.5 && Math.abs(p.x - CANNON.x) < 1.6); });
  g.aim(Math.PI / 2);
  g.fire();
  const ev = run(g, 1);
  assert.ok(ev.some((e) => e.type === 'gap'));
  assert.ok(g.spring < 1);
});

test('the spring: balls come out while it is wound, the tail last', () => {
  const g = new ToyGame(0, 1, { def: { points: LINE, colors: 3, speed: 1, intro: 0, wind: 6, bonuses: false, start: '0110', headAt: 5 } });
  run(g, 3);
  assert.ok(g.balls.length > 4, 'new balls');
  assert.equal(g.tail, null);
  g.pop(g.balls.slice(0, 6));
  assert.equal(g.spring, 0);
  assert.ok(g.events.some((e) => e.type === 'springOut'));
  const n = g.balls.length;
  run(g, 3);
  assert.equal(g.balls.length, n);
  assert.ok(g.tail);
});

test('popped out after the spring — won; the head at the end — failed', () => {
  const w = still('00');
  shoot(w, w.balls[1], false, 0);
  const ev = run(w, 1);
  assert.equal(w.state, 'won');
  assert.equal(ev.find((e) => e.type === 'won').stars, w.stars);
  assert.equal(w.fire(), false);

  const f = still('0101', { speed: 2 });
  const lost = run(f, 8);
  assert.equal(f.state, 'failed');
  assert.ok(lost.some((e) => e.type === 'danger'));
  assert.ok(lost.some((e) => e.type === 'failed'));
  assert.equal(f.stars, 1);
});

test('the cannon: colours on the toy only, a pause between shots, swap', () => {
  const g = still('0011');
  for (let i = 0; i < 20; i++) assert.ok([0, 1].includes(g.newColor()));
  g.queue = [0, 1];
  assert.ok(g.swap());
  assert.deepEqual([g.current, g.next], [1, 0]);
  assert.ok(g.fire());
  assert.equal(g.fire(), false);
  run(g, 0.3);
  assert.ok(g.fire());
});

test('the same game at any frame rate', () => {
  for (const level of [0, 5]) {
    const play = (frames) => {
      const g = new ToyGame(level, 7), rand = rng(3), ev = [];
      for (let i = 0; i < 60; i++) {
        g.aim(rand() * Math.PI);
        g.fire();
        for (const dt of frames) { g.advance(dt); ev.push(...g.events.splice(0).map((e) => e.type)); }
      }
      return JSON.stringify([g.state, g.spring, g.shots.length, g.items.map((b) => [b.color, b.s.toFixed(6), b.bonus]), ev]);
    };
    const a = play(Array(30).fill(1 / 60));   // each plays half a second between shots
    assert.equal(play(Array(72).fill(1 / 144)), a);
    assert.equal(play([0.2, 0.013, 0.187, 0.1]), a);
  }
});
