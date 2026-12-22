// A strong player passes everything, but always has something to shoot at, and the later levels come near the chest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../public/chain.js';
import { SEEDS, play } from './balance.js';

LEVELS.forEach((_, i) => test(`a strong player, level ${i + 1}`, () => {
  const { won, empty, head } = play(i, 'strong');
  assert.ok(won >= SEEDS * 0.9, `won ${won}`);
  assert.ok(empty <= 0.35, `few balls ${empty}`);
  if (i >= 3) assert.ok(head >= 0.6, `the head at ${head}`);
}));
