// The levels: a shape of the honeycomb as text — x a bubble of a colour, S a stone, B a bomb, . empty; an even row 9
// cells, an odd row 8 (shifted half a bubble right) — and the colours to paint it with. The colours go on in small
// groups (as in the genre: a shot onto a pair pops three), from the level's own seed, so a level is the same every time.
// Short: 25–50 bubbles, from three colours to five, a few rows so the ceiling has room to come down. lamps — misses
// before the ceiling comes down; pity — misses in a row before a rainbow bubble; group — the biggest group of one
// colour on the start. Everything must hang from the top row (the test checks).
import { neighbours, rng } from './hex.js';

const L = (colors, lamps, pity, group, ...shape) => ({ colors, lamps, pity, group, shape });
const DEFS = [
  // 1–4: three colours, learning to aim, bounce and drop
  L('ryg', 7, 3, 3, 'xxxxxxxxx', 'xxxxxxxx', 'xxxxxxxxx'),
  L('ryg', 7, 3, 3, 'xxxxxxxxx', 'xxxxxxxx', '.xxxxxxx.', '..xxxx..'),
  L('ryg', 7, 3, 3, 'xxxxxxxxx', 'xxx..xxx', '.xx...xx.', '.x....x.'),
  L('ryg', 7, 3, 3, '....x....', '...xx...', '..xxxxx..', '.xxxxxx.', '.xxxxxxx.', '.xxxxxx.', '..xxxxx..'),
  // 5–8: four colours; stones
  L('rygb', 7, 3, 3, 'xxxxxxxxx', 'xxxxxxxx', 'xxxxxxxxx', 'xxxxxxxx', '.xxxxxxx.'),
  L('rygb', 7, 3, 3, 'xxxxxxxxx', 'xxxxxxxx', 'xxx...xxx', 'xx....xx', 'xx.....xx', 'x......x'),
  L('rygb', 7, 3, 3, '.x.....x.', 'xx....xx', 'xxx...xxx', 'xxx..xxx', 'xxxx.xxxx', '.xxx.xxx', '..xx.xx..'),
  L('rygb', 7, 3, 3, 'xxxSSSxxx', 'xxxxxxxx', 'SxxxxxxxS', 'xxxxxxxx', '..xxxxx..'),
  // 9–16: bombs; five colours
  L('rygb', 6, 3, 3, 'xxxxBxxxx', 'xxxBBxxx', 'xxxxBxxxx', 'xxxxxxxx', '..xxxxx..'),
  L('rygb', 6, 3, 3, '...xxx...', '..xxxx..', '..xxxxx..', '.xxxxxx.', '.xxxxxxx.', '.xxxxxx.', '..xxxxx..'),
  L('rygbp', 6, 3, 3, 'xxxxxxxxx', 'xxxxxxxx', 'xxxxxxxxx', 'xxxxxxxx', 'xxxxxxxxx', '.xxxxxx.'),
  L('rygbp', 6, 3, 3, 'xx..x..xx', 'xx.xx.xx', '..xxxxx..', '.xxxxxx.', '.xxxxxxx.', '.xxxxxx.', '..xxxxx..'),
  L('rygbp', 6, 3, 3, 'SxxxSxxxS', 'xxxxxxxx', 'xxxxxxxxx', 'xxxxxxxx', 'xxxxxxxxx', '.xxxxxx.'),
  L('rygbp', 6, 3, 3, 'xxxxBxxxx', 'xxxxxxxx', 'xBxxxxxBx', 'xxxxxxxx', '..xxxxx..'),
  L('rygbp', 6, 3, 2, '...xSx...', '...xx...', '..xxxxx..', '.xxxxxx.', 'xxxxxxxxx', 'xxxxxxxx', '.xxxxxxx.', '..xxxx..'),
  L('rygbp', 6, 3, 3, 'xxxxxxxxx', 'xxxxxxxx', 'xxxxxxxxx', 'xxxxxxxx', 'xxxxxxxxx', '.xxxxxx.'),
  // 17–24: everything
  L('rygbp', 6, 3, 3, 'xxxSxSxxx', 'xxxxxxxx', 'xSxxxxxSx', 'xxxxxxxx', '.xxxxxx..'),
  L('rygbp', 6, 3, 3, 'xxxxxxxxx', 'xxxxxxxx', 'xxxxxxxxx', 'xxxBBxxx', 'xxxxBxxxx', 'xxxxxxxx', '.xxxxxxx.'),
  L('rygbp', 6, 3, 2, '.S.....S.', 'xx....xx', 'xxx...xxx', 'xxxx.xxx', 'xxxx.xxxx', '.xxx.xx.', '..xx.xx..'),
  L('rygbp', 6, 3, 2, 'xxxxxxxxx', 'BxxxxxxB', 'xxxxxxxxx', 'xxxBBxxx', 'xxxxxxxxx', '.xxxxxx.'),
  L('rygbp', 6, 3, 3, 'xxxxxxxxx', 'xxxxxxxx', 'xxxxxxxxx', 'xxxxxxxx', 'xxxxxxxxx', 'xxxxxxxx', '.xxxxxx..'),
  L('rygbp', 6, 3, 2, 'SxxxSxxxS', 'xxxBBxxx', 'xxxxxxxxx', 'xxBxxBxx', '..xxxxx..', '..xxxx..'),
  L('rygbp', 6, 3, 2, '....S....', '...xx...', '...xxx...', '..xxxx..', '..xxxxx..', '.xxxxxx.', '.xxxxxxx.', 'xxxxxxxx'),
  L('rygbp', 6, 3, 2, 'BxxxSxxxB', 'xxxxxxxx', 'xxxxBxxxx', 'xxxxxxxx', 'SxxxBxxxS', '.xxxxxx.', '..xxxxx..'),
];

// paint a shape: each bubble likes the colour of a painted neighbour (a pair, a three), never making a group bigger
// than `group`; → rows of letters for core.js `parse`
export function paint(def, seed) {
  const rand = rng(seed), rows = def.shape.map((s) => [...s]);
  const colorOf = (r, c) => (rows[r] && 'rygbpo'.includes(rows[r][c]) ? rows[r][c] : null);
  const sizeWith = (r, c, k) => {   // the group (r, c) would make painted k
    const seen = new Set([r * 16 + c]), stack = [[r, c]];
    while (stack.length) {
      const [r0, c0] = stack.pop();
      for (const [rr, cc] of neighbours(r0, c0)) {
        const key = rr * 16 + cc;
        if (!seen.has(key) && colorOf(rr, cc) === k) { seen.add(key); stack.push([rr, cc]); }
      }
    }
    return seen.size;
  };
  rows.forEach((row, r) => row.forEach((ch, c) => {
    if (ch !== 'x') return;
    const near = new Set(neighbours(r, c).map(([rr, cc]) => colorOf(rr, cc)).filter(Boolean));
    const w = [...def.colors].map((k) => {
      const n = sizeWith(r, c, k);
      if (n > def.group) return 0;
      return near.has(k) ? 3.2 : 1;
    });
    let sum = w.reduce((a, b) => a + b, 0), pick = rand() * sum, i = 0;
    if (!sum) { row[c] = def.colors[Math.floor(rand() * def.colors.length)]; return; }
    while (pick > w[i]) pick -= w[i++];
    row[c] = def.colors[i];
  }));
  return rows.map((row) => row.join(''));
}

export const LEVELS = DEFS.map((d, i) => ({ lamps: d.lamps, pity: d.pity, rows: paint(d, 1000 + i * 37) }));
