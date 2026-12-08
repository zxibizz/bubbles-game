import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, parse, orphans, neighbours, trace, settle, cloneGrid, rowLen, colorsOn, RAINBOW, BOMB, STONE, EMPTY, LIMIT, RH, rng } from '../public/core.js';
import { LEVELS } from '../public/levels.js';
import { botChoose } from '../public/bot.js';

test('every level parses and hangs from the top row', () => {
  assert.equal(LEVELS.length, 24);
  LEVELS.forEach((lv, i) => {
    const g = parse(lv.rows);
    assert.equal(orphans(g).length, 0, `level ${i + 1}`);
    assert.ok(g.length <= LIMIT - 4, `level ${i + 1}: ${g.length} rows`);
    assert.ok(colorsOn(g).length >= 3, `level ${i + 1}: colours`);
  });
});

test('neighbours of a cell are six inside the field', () => {
  assert.equal(neighbours(2, 4).length, 6);
  assert.equal(neighbours(1, 3).length, 6);
  assert.deepEqual(neighbours(0, 0).sort(), [[0, 1], [1, 0]].sort());
});

test('three of a colour pop and what hangs on them falls', () => {
  const g = parse(['rr.......', 'y.......', 'b........']);
  // a red next to the two reds pops them; the yellow and blue hung on the reds
  const res = settle(g, 0, 2, 0);
  assert.equal(res.popped.length, 3);
  assert.equal(res.fell.length, 2);
  assert.equal(g.length, 0);
});

test('two of a colour stay; a rainbow takes the biggest group', () => {
  const g = parse(['r........', 'y........'.slice(0, 8)]);
  const res = settle(g, 0, 1, 0);
  assert.equal(res.popped.length, 0);
  const g2 = parse(['yy.r.....', '........']);
  const r2 = settle(g2, 0, 2, RAINBOW);
  assert.equal(r2.color, 1);
  assert.equal(r2.popped.length, 3);
});

test('a bomb touched by the shot blows up its neighbours, stones too, and chains', () => {
  const g = parse(['SBSB.....', 'rrrr....']);
  const res = settle(g, 0, 4, 3);   // a blue next to the second bomb
  assert.ok(res.booms.length >= 1);
  assert.ok(res.popped.some((p) => p.v === STONE));
});

test('the shot bounces off a wall and stops under a bubble', () => {
  const g = parse(['rrrrrrrrr']);
  const p = trace(g, 0, Math.PI / 2);
  assert.equal(p.pts.length, 2);
  assert.deepEqual(p.cell, [1, 3]);   // straight up from x 4.5: row 1 (odd) x 4 or 5
  const b = trace(g, 0, 0.35);
  assert.ok(b.pts.length >= 3, 'a bounce');
  assert.equal(b.cell[0], 1);
});

test('lamps bring the ceiling down, then the line ends the level', () => {
  const g = new Game(0, 1, { def: { lamps: 2, pity: 99, rows: ['rgbrgbrgb', 'gbrgbrgb'] } });
  let guard = 0;
  while (!g.over && guard++ < 200) {
    g.aim(Math.PI / 2);
    g.fire();
    while (g.state === 'fly') g.advance(1 / 60);
  }
  assert.equal(g.state, 'failed');
  assert.ok(g.drops >= 1);
});

test('the cannon only holds colours on the field', () => {
  const g = new Game(0, 3);
  const cs = colorsOn(g.grid);
  assert.ok(cs.includes(g.current) && cs.includes(g.next));
});

test('the bot clears every level', () => {
  const stats = [];
  LEVELS.forEach((_, i) => {
    for (const seed of [1, 2, 3]) {
      const g = new Game(i, seed), rand = rng(seed * 7 + i);
      let guard = 0;
      while (!g.over && guard++ < 300) {
        const m = botChoose(g, rand);
        if (m.swap) g.swap();
        g.aim(m.angle);
        g.fire();
        while (g.state === 'fly') g.advance(1 / 60);
      }
      assert.equal(g.state, 'won', `level ${i + 1} seed ${seed}: ${g.state} after ${g.shots} shots`);
      stats.push(`${i + 1}:${g.shots}/${g.stars}`);
    }
  });
  console.log(stats.join(' '));
});
