// A strong player passes everything, mostly has something to shoot at, and the later levels come near the chest. (The
// box gives no more than CRUISE_MAX balls a second, so a quick player does see a thin field more than an average one.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../public/chain.js';
import { SEEDS, play } from './balance.js';

LEVELS.forEach((_, i) => test(`a strong player, level ${i + 1}`, () => {
  const { won, empty, head } = play(i, 'strong');
  assert.ok(won >= SEEDS * 0.9, `won ${won}`);
  assert.ok(empty <= 0.45, `few balls ${empty}`);
  if (i >= 3) assert.ok(head >= 0.55, `the head at ${head}`);
}));
