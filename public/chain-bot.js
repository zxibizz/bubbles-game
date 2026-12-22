// The bot of the wind-up toy: for the tests (the balance of the levels) and ?bot. It tries the angles a finger could
// give, takes the ball to get in beside — a row of three first, then a pair, the nearer the head the better — and aims
// with an error. playBot plays a level through: a shot every so often (its reaction), some of them careless.
import { MIN_ANGLE, RAINBOW } from './chain.js';

// what a ball of `color` put beside the item at k would be worth
function score(game, k, color) {
  const items = game.items;
  const same = (j, c) => items[j]?.kind === 'ball' && items[j].color === c;
  const near = (j) => items[j] && items[j - 1] && items[j - 1].s - items[j].s < 1.05;
  if (color === RAINBOW) color = game.rainbowColor(k);
  let a = k, b = k;                       // the row would be items[a..k-1] + the new one + items[k..b-1]
  while (same(a - 1, color) && (a === k || near(a))) a--;
  while (same(b, color) && (b === k || near(b))) b++;
  const n = 1 + b - a;
  if (n >= 3) {
    let v = 100 + n * 10;
    const x = items[a - 1], y = items[b];
    if (x?.kind === 'ball' && y?.kind === 'ball' && x.color === y.color) v += 40;   // the pieces come back together
    for (let j = a; j < b - 1; j++) if (items[j]?.bonus) v += 25;
    return v;
  }
  if (n === 2) return 35;
  // out of place: worse when it splits a pair
  return items[k - 1]?.kind === 'ball' && items[k]?.kind === 'ball' && items[k - 1].color === items[k].color ? -30 : -10;
}

// → { angle, swap, score }
export function botChoose(game, rand = Math.random, { error = 0, steps = 100 } = {}) {
  const targets = game.targets(), at = new Map(game.items.map((it, i) => [it.id, i]));
  // the angles, gathered into runs that reach the same place (the middle of a run forgives the most)
  const runs = [];
  let away = null;
  for (let i = 0; i <= steps; i++) {
    const angle = MIN_ANGLE + (Math.PI - 2 * MIN_ANGLE) * (i / steps);
    const { hit } = game.path(angle, targets);
    const key = hit ? `${hit.id}${hit.ahead}` : '';
    const last = runs[runs.length - 1];
    if (last && last.key === key) last.to = angle;
    else runs.push({ key, hit, from: angle, to: angle });
  }
  const L = game.track.length;
  const best = [null, null];
  for (const run of runs) {
    const angle = (run.from + run.to) / 2;
    if (!run.hit) { if (away === null) away = angle; continue; }
    const i = at.get(run.hit.id), item = game.items[i];
    const k = run.hit.ahead && item.kind !== 'head' ? i : i + 1;
    for (let c = 0; c < 2; c++) {
      const s = score(game, k, game.queue[c]) + (item.s / L) * 30 + Math.min(8, (run.to - run.from) * 40) + rand();
      if (!best[c] || s > best[c].s) best[c] = { s, angle };
    }
  }
  let swap = false, pick = best[0];
  if (best[1] && (!pick || best[1].s > pick.s + 8)) { swap = game.queue[0] !== game.queue[1]; if (swap) pick = best[1]; }
  // nothing good: let the ball fly away
  if (away !== null && (!pick || pick.s < 30)) pick = { s: 0, angle: away };
  const gauss = Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  return { angle: (pick ? pick.angle : Math.PI / 2) + gauss * error, swap, score: pick ? pick.s : 0 };
}

// Play the level to the end. every — seconds between shots (0 — never shoots), miss — the share of careless shots
// (any angle at all), error — the aim's error in radians. → { state, stars, time, fired, head }
export function playBot(game, { every = 1.2, miss = 0, error = 0.015, rand = Math.random, limit = 600 } = {}) {
  let wait = every;
  while (!game.over && game.time < limit) {
    game.advance(0.1);
    game.events.length = 0;
    if (!every || (wait -= 0.1) > 1e-9 || game.over) continue;
    wait += every;
    if (miss && rand() < miss) game.aim(MIN_ANGLE + (Math.PI - 2 * MIN_ANGLE) * rand());
    else {
      const m = botChoose(game, rand, { error });
      if (m.swap) game.swap();
      game.aim(m.angle);
    }
    game.fire();
  }
  return { state: game.state, stars: game.stars, time: game.time, fired: game.fired, head: game.maxHead / game.track.length };
}
