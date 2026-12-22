import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ToyGame, LEVELS, CANNON, MIN_ANGLE, RAINBOW, W, rng, HEAD_W, BONUSES, BONUS_GAP, CRUISE_MAX, DT, SLOW } from '../public/chain.js';
import { makeTrack } from '../public/tracks.js';
import { botChoose } from '../public/chain-bot.js';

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
const packed = (g) => g.items.filter((it) => it.kind !== 'tail').every((a, i, l) => !i || Math.abs(l[i - 1].s - a.s - (l[i - 1].w + a.w) / 2) < 0.01);
// run until something happens
function until(g, type) {
  for (let i = 0; i < 600; i++) {
    g.advance(1 / 60);
    if (g.events.splice(0).some((e) => e.type === type)) return;
  }
  assert.fail(`no ${type}`);
}

test('the grooves stay in the field, away from the cannon, their loops apart', () => {
  assert.equal(LEVELS.length, 8);
  assert.deepEqual(LEVELS.map((lv) => lv.toy), ['lion', 'owl', 'dragon', 'cat', 'robot', 'bear', 'unicorn', 'bunny']);
  assert.deepEqual(LEVELS.slice(6).map((lv) => lv.colors), [5, 5]);
  LEVELS.forEach((lv, n) => {
    const t = makeTrack(lv.points), pts = [];
    for (let s = 0; s <= t.length; s += 0.1) pts.push({ s, ...t.at(s) });
    for (const p of pts) {
      assert.ok(Math.hypot(p.x - CANNON.x, p.y - CANNON.y) >= 2.2, `level ${n + 1}: near the cannon at ${p.s}`);
      // (the entrance may start outside the field)
      if (p.s > 3) assert.ok(p.x >= 0.5 && p.x <= W - 0.5 && p.y >= 0.5, `level ${n + 1}: out of the field at ${p.s.toFixed(1)}: ${p.x.toFixed(2)} ${p.y.toFixed(2)}`);
    }
    for (let i = 0; i < pts.length; i++) {
      // parts that are not neighbours along the groove (further apart than a tight turn is long): the head is two balls
      // wide. The spirals (levels 3 and 5) have less room.
      for (let j = i + 34; j < pts.length; j++) {
        const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
        assert.ok(d >= (n === 2 || n === 4 ? 1.75 : 2.05), `level ${n + 1}: ${pts[i].s.toFixed(1)} and ${pts[j].s.toFixed(1)} are ${d.toFixed(2)} apart`);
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

test('a wide head: the first ball keeps further from it, a shot touches it sooner', () => {
  const g = still('01'), [head, a, b] = g.items;
  assert.equal(head.w, HEAD_W);
  assert.ok(Math.abs(head.s - a.s - 1.375) < 1e-9 && Math.abs(a.s - b.s - 1) < 1e-9);
  // straight up, 1.1 beside the head: a ball would be missed, the head is touched
  const h = still('', { points: [[0, 5], [4.5, 5], [9, 5]], headAt: 5.6 });
  assert.equal(h.path(Math.PI / 2).hit?.id, h.items[0].id);
  h.items[0].kind = 'ball';
  assert.equal(h.path(Math.PI / 2).hit, null);
});

test('the bonuses of the levels', () => {
  assert.deepEqual(LEVELS.map((lv) => lv.bonuses), [[], ['slow'], ['slow', 'back'], ['bomb'], ['slow', 'bomb'], BONUSES, BONUSES, BONUSES]);
});

// play every level with the bot and watch each step
function watch(seeds, each) {
  LEVELS.forEach((_, level) => {
    for (let seed = 1; seed <= seeds; seed++) {
      const g = new ToyGame(level, seed), rand = rng(seed * 13 + level), step = g.step.bind(g);
      let now = 0;
      const look = each(g, level);
      g.step = () => { step(); look(); };
      while (!g.over && now < 400) {
        g.advance(0.1);
        g.events.length = 0;
        if ((now += 0.1) % 1.5 >= 0.1) continue;
        const m = botChoose(g, rand, { error: 0.025 });
        if (m.swap) g.swap();
        g.aim(m.angle);
        g.fire();
      }
    }
  });
}

test('a bonus comes out of the box on its ball and stays until it pops; never two at once', () => {
  const given = LEVELS.map(() => 0);
  watch(4, (g, level) => {
    const seen = new Map();   // ball id → its bonus
    let popped = [];
    const emit = g.emitAt.bind(g);
    g.emitAt = (type, s, more) => { if (type === 'pop') popped.push(s); emit(type, s, more); };
    let before = new Map(), out = 0, last = -Infinity;
    return () => {
      const now = new Map(g.items.map((it) => [it.id, it]));
      for (const it of g.items) {
        if (it.kind === 'ball' && !before.has(it.id) && !it.from) out++;
        if (!it.bonus) continue;
        assert.ok(LEVELS[level].bonuses.includes(it.bonus), `level ${level + 1}: ${it.bonus}`);
        if (seen.has(it.id)) { assert.equal(it.bonus, seen.get(it.id)); continue; }
        assert.ok(!before.has(it.id) && !it.from && it.s < 0.2, `level ${level + 1}: a bonus on a ball already out, at ${it.s}`);
        assert.ok(out - last >= BONUS_GAP - 2, `level ${level + 1}: ${out - last} balls after the last one`);
        last = out;
        seen.set(it.id, it.bonus);
        given[level]++;
      }
      assert.ok(g.items.filter((it) => it.bonus).length <= 1, 'two bonuses');
      for (const [id, it] of before) if (it.bonus && !now.has(id)) assert.ok(popped.length, 'a bonus ball gone without a pop');
      for (const id of seen.keys()) if (now.has(id)) assert.ok(now.get(id).bonus, 'a bonus gone off its ball');
      popped = [];
      before = now;
    };
  });
  assert.equal(given[0], 0);
  given.slice(1).forEach((n, i) => assert.ok(n > 0, `level ${i + 2}: no bonus at all`));
});

test('after the drive out the last piece is never quick, and its speed never jumps', () => {
  watch(3, (g, level) => {
    let out = false, v = g.v, tail = null;
    return () => {
      // (the start brakes softly all the way, too)
      const rate = (g.v - v) / DT;
      if (v !== g.def.speed || g.v !== g.def.speed) assert.ok(rate <= 16 + 1e-6 && rate >= -16 - 1e-6, `${rate}`);
      v = g.v;
      const last = g.items[g.items.length - 1];
      if (!g.rushTo) {
        if (out) {
          assert.ok(Math.abs(g.pace()) <= CRUISE_MAX + 0.05, `level ${level + 1}: ${g.pace()}`);
          assert.ok(Math.abs(rate) <= 5 + 1e-6, `level ${level + 1}: the speed jumps, ${rate}`);
          // what is seen: the last ball forwards (a knock or a roll back takes it the other way)
          if (tail?.it === last) assert.ok((last.s - tail.s) / DT <= 1.25, `level ${level + 1}: the tail at ${(last.s - tail.s) / DT}`);
        }
        out = true;
      }
      tail = { it: last, s: last.s };
    };
  });
});

test('slow takes its share of the hurried pace too', () => {
  const same = (g) => {
    g.slowT = 0; const plain = g.want();
    g.slowT = 3; const slowed = g.want();
    assert.ok(Math.abs(slowed - SLOW * plain) < 1e-9, `${slowed} of ${plain}`);
    return plain;
  };
  const g = new ToyGame(1, 1, { def: { ...LEVELS[1], start: '0101010', headAt: 9 } });
  assert.ok(g.haste() > 3, 'a short toy is hurried');
  assert.ok(same(g) > g.def.speed * 3);
  g.items.splice(3, 2);   // the chain breaks: the last piece is far behind
  assert.ok(same(g) > g.def.speed);
});
