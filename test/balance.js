// The bot as players of different skill, for the balance tests (each file is a process of its own: they run at once).
import { ToyGame, rng } from '../public/chain.js';
import { playBot } from '../public/chain-bot.js';

export const SEEDS = 20;
const PLAYERS = {
  idle: { every: 0 },
  weak: { every: 2.5, miss: 0.35, error: 0.05 },
  average: { every: 2, miss: 0.2, error: 0.035 },
  strong: { every: 1.2, error: 0.015 },
  careless: { every: 1.2, miss: 1 },
};
// → won, the means over the seeds: time; head — the furthest it got (a share of the groove); empty — the share of the
// time from the 8th second until the spring runs down with 8 balls or fewer on the field
export function play(level, who, seeds = SEEDS) {
  const res = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const g = new ToyGame(level, seed), advance = g.advance.bind(g);
    let n = 0, few = 0;
    g.advance = (dt) => { advance(dt); if (g.time > 8 && g.spring > 0) { n++; if (g.balls.length <= 8) few++; } };
    res.push({ ...playBot(g, { ...PLAYERS[who], rand: rng(seed * 101 + level) }), empty: few / (n || 1) });
  }
  const avg = (k) => res.reduce((s, r) => s + r[k], 0) / res.length, won = res.filter((r) => r.state === 'won').length;
  const out = { won, time: avg('time'), empty: avg('empty'), head: avg('head') };
  console.log(`level ${level + 1} ${who}: won ${won}/${seeds}, ${out.time.toFixed(0)} s, few balls ${(out.empty * 100).toFixed(0)}%, head ${(out.head * 100).toFixed(0)}%, stars ${avg('stars').toFixed(1)}`);
  return out;
}
