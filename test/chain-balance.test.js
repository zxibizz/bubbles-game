// The balance of the levels: the first level's players, and those who do not really play. The strong and the average one
// on every level are in balance-strong.test.js and balance-average.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ToyGame, LEVELS } from '../public/chain.js';
import { SEEDS, play } from './balance.js';

test('without a shot every level is lost', () => {
  LEVELS.forEach((_, i) => assert.equal(play(i, 'idle').won, 0, `level ${i + 1}`));
});
test('a weak player passes the first level', () => {
  const { won } = play(0, 'weak');
  assert.ok(won >= SEEDS * 0.8, `${won}`);
});
test('careless shooting does not pass the later levels', () => {
  for (const i of [3, 4, 5, 6, 7]) { const { won } = play(i, 'careless'); assert.ok(won <= SEEDS * 0.2, `level ${i + 1}: ${won}`); }
});
test('the spring hurries a short toy, never past the fill, by the chest or run down', () => {
  LEVELS.forEach((def, i) => {
    const g = new ToyGame(i, 1), L = g.track.length, at = (k) => { g.items[0].s = k * L; return g.haste(); };
    let last = Infinity;
    for (let k = 0; k < def.fill; k += 0.02) { const h = at(k); assert.ok(h <= def.rush && h >= 1 && h < last, `level ${i + 1} at ${k}: ${h}`); last = h; }
    for (const k of [def.fill, 0.7, 0.9]) assert.equal(at(k), 1);
    // a piece left standing near the chest: the short one behind it does not hurry either
    g.items.push(g.item('ball', 2, 0)); assert.equal(at(0.9), 1);
    assert.ok(at(0.6) > 1);
    g.spring = 0; assert.equal(at(0.02), 1);
    if (i) assert.ok(def.fill >= LEVELS[i - 1].fill, 'the fill grows');
  });
});
