// An average player: sure of the first level, not of the later ones; a level is one to two minutes, the field is rarely thin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../public/chain.js';
import { SEEDS, play } from './balance.js';

LEVELS.forEach((_, i) => test(`an average player, level ${i + 1}`, () => {
  const { won, time, empty } = play(i, 'average');
  if (i === 0) assert.ok(won >= SEEDS * 0.9, `won ${won}`);
  if (i >= 3) assert.ok(won >= SEEDS * 0.4 && won <= SEEDS * 0.8, `won ${won}`);
  assert.ok(time >= 60 && time <= 120, `${time} s`);
  assert.ok(empty <= 0.25, `few balls ${empty}`);
}));
