// The honeycomb's shape, shared by the rules (core.js) and the levels (levels.js): COLS bubbles in an even row, one less
// in an odd row (shifted half a bubble right); the six neighbours of a cell; a small seeded random.
export const COLS = 9;
export const rowLen = (r) => (r % 2 ? COLS - 1 : COLS);

export function neighbours(r, c) {
  const out = [], odd = r % 2;
  const add = (rr, cc) => { if (rr >= 0 && cc >= 0 && cc < rowLen(rr)) out.push([rr, cc]); };
  add(r, c - 1); add(r, c + 1);
  const a = odd ? c : c - 1, b = odd ? c + 1 : c;
  add(r - 1, a); add(r - 1, b); add(r + 1, a); add(r + 1, b);
  return out;
}

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
