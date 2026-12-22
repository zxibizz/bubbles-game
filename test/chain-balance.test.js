// The balance of the levels, on 20 seeds each, with the bot as the player.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ToyGame, LEVELS, rng } from '../public/chain.js';
import { playBot } from '../public/chain-bot.js';

const SEEDS = 20;
const PLAYERS = {
  idle: { every: 0 },
  weak: { every: 2.5, miss: 0.35, error: 0.05 },
  average: { every: 2, miss: 0.2, error: 0.035 },
  strong: { every: 1.2, error: 0.015 },
  careless: { every: 1.2, miss: 1 },
};
function play(level, who) {
  const res = [];
  for (let seed = 1; seed <= SEEDS; seed++) res.push(playBot(new ToyGame(level, seed), { ...PLAYERS[who], rand: rng(seed * 101 + level) }));
  const won = res.filter((r) => r.state === 'won').length;
  const avg = (k) => res.reduce((s, r) => s + r[k], 0) / res.length;
  console.log(`level ${level + 1} ${who}: won ${won}/${SEEDS}, ${avg('time').toFixed(0)} s, ${avg('fired').toFixed(0)} shots, stars ${avg('stars').toFixed(1)}`);
  return { won, res, time: avg('time') };
}

test('without a shot every level is lost', () => {
  LEVELS.forEach((_, i) => {
    const { res } = play(i, 'idle');
    assert.ok(res.every((r) => r.state === 'failed'), `level ${i + 1}`);
  });
});

test('a weak player passes the first level', () => {
  const { won } = play(0, 'weak');
  assert.ok(won >= SEEDS * 0.9, `${won}`);
});

test('the first level takes an average player a minute to a minute and a half', () => {
  const { time } = play(0, 'average');
  assert.ok(time >= 60 && time <= 90, `${time} s`);
});

test('a strong player passes every level', () => {
  LEVELS.forEach((_, i) => {
    const { won } = play(i, 'strong');
    assert.ok(won >= SEEDS * 0.9, `level ${i + 1}: ${won}`);
  });
});

test('careless shooting does not pass the later levels', () => {
  for (const i of [3, 4, 5]) {
    const { won } = play(i, 'careless');
    assert.ok(won <= SEEDS * 0.2, `level ${i + 1}: ${won}`);
  }
});
