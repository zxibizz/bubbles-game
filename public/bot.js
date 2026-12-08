// The bot: for the tests (every level can be cleared), the menu's demo and ?bot. It tries the angles a finger could
// give and takes the shot that pops and drops the most; with nothing to pop, one that puts the bubble next to its own
// colour, high up. It swaps to the next bubble when that one does clearly better.
import { MIN_ANGLE, cloneGrid, settle, isColor, neighbours, at, trace, RAINBOW } from './core.js';

function score(g, top, color, angle) {
  const p = trace(g, top, angle), [r, c] = p.cell;
  const res = settle(cloneGrid(g), r, c, color, () => 0);
  if (res.popped.length) return res.popped.length * 10 + res.fell.length * 14;
  let same = 0;
  for (const [rr, cc] of neighbours(r, c)) if (at(g, rr, cc) === res.color) same++;
  return same * 3 - r * 0.6 - (isColor(color) ? 0 : 5);
}
// skill below 1 — a casual player (the tests of the levels' pace): sometimes any shot that pops, sometimes any at all
function best(game, color, rand, skill, STEPS) {
  let b = { s: -Infinity, angle: Math.PI / 2 };
  const pops = [];
  for (let i = 0; i <= STEPS; i++) {
    const angle = MIN_ANGLE + (Math.PI - 2 * MIN_ANGLE) * (i / STEPS);
    const s = score(game.grid, game.top, color, angle) + rand() * 0.5;
    if (s >= 10) pops.push({ s, angle });
    if (s > b.s) b = { s, angle };
  }
  if (skill < 1 && rand() > skill) {
    if (pops.length && rand() < 0.7) return pops[Math.floor(rand() * pops.length)];
    const angle = MIN_ANGLE + (Math.PI - 2 * MIN_ANGLE) * rand();
    return { s: score(game.grid, game.top, color, angle), angle };
  }
  return b;
}
// → { angle, swap }
export function botChoose(game, rand = Math.random, skill = 1, steps = 150) {
  const now = best(game, game.current, rand, skill, steps);
  if (skill < 1 || game.next === game.current || game.current === RAINBOW) return { angle: now.angle, swap: false };
  const other = best(game, game.next, rand, skill, steps);
  return other.s > now.s + 2 ? { angle: other.angle, swap: true } : { angle: now.angle, swap: false };
}
