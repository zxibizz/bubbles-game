// "Paper workshop": the wind-up toys and everything round them, cut out of coloured paper by code, no pictures.
// r is always the radius of one ball in the units of ctx (draw in device pixels, or scale ctx: the sprites look at
// its scale). Everything is centred at (0, 0) of ctx. The shapes are drawn in units where a ball's radius is 19.75
// (B below), the heads in units where their own radius is 100.
export const TAU = Math.PI * 2;
export const COLORS = ['red', 'yellow', 'green', 'blue', 'purple'];   // the order of the rules' colours
export const BONUSES = ['slow', 'back', 'bomb', 'rainbow'];
export const TOYS = ['lion', 'owl', 'dragon', 'cat', 'robot', 'bear', 'unicorn', 'bunny'];

// light, main, deep, the darkest edge
export const ENAMEL = {
  red: ['#ff8d84', '#f45453', '#ba3540', '#7e2030'],
  yellow: ['#ffd36b', '#f3b02f', '#bd7b17', '#82500c'],
  green: ['#7fd3a6', '#49b785', '#26846a', '#165844'],
  blue: ['#73c2ea', '#329cd6', '#246698', '#16436a'],
  purple: ['#bd8ee0', '#9862cb', '#693f98', '#462768'],
};
const INK = '#35222d', TEXT = '#493549', CREAM = '#fff9e9', MILK = '#fff1d2', PINK = '#ff9d98', HONEY = '#ffc245';
const B = 19.75;

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const P = (s) => (typeof s === 'string' ? new Path2D(s) : s);
const E = (x, y, a, b = a, t = 0) => { const p = new Path2D(); p.ellipse(x, y, a, b, t, 0, TAU); return p; };
const R = (x, y, w, h, r = 0) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; };
const scaleOf = (ctx) => { const m = ctx.getTransform(); return Math.hypot(m.a, m.b) || 1; };
function starPath(x, y, r, n = 5, k = 0.52) {
  const p = new Path2D();
  for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, q = r * (i % 2 ? k : 1); p.lineTo(x + q * Math.sin(a), y - q * Math.cos(a)); }
  p.closePath();
  return p;
}
function gearPath(n, A, Bb, hole) {
  const p = new Path2D();
  for (let i = 0; i < n; i++) { const a = i * TAU / n, u = Math.PI / n; for (const [r, k] of [[Bb, -0.95], [A, -0.5], [A, 0.5], [Bb, 0.95]]) p.lineTo(r * Math.cos(a + k * u), r * Math.sin(a + k * u)); }
  p.closePath();
  if (hole) { p.moveTo(hole, 0); p.arc(0, 0, hole, 0, TAU); }
  return p;
}
// a flat piece of card lying on something: b is how high it lies, in the units of ctx
function flat(ctx, path, color, b = 0, width = 0) {
  const k = scaleOf(ctx);
  ctx.save();
  if (b) { ctx.shadowColor = '#431e217d'; ctx.shadowBlur = b * k; ctx.shadowOffsetY = b * k * 0.675; }
  if (width) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(P(path)); } else { ctx.fillStyle = color; ctx.fill(P(path)); }
  ctx.restore();
}

// the grain of the paper: a tile of faint light and dark dots, one dot a device pixel
let tile = null;
function grain(ctx) {
  if (!tile) {
    tile = canvas(128, 128);
    const g = tile.getContext('2d'), d = g.createImageData(128, 128);
    let seed = 12;
    for (let i = 0; i < d.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const v = (seed / 4294967296 - 0.5) * 17;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v > 0 ? 255 : 0; d.data[i + 3] = Math.round(Math.abs(v) * 2);
    }
    g.putImageData(d, 0, 0);
  }
  const p = ctx.createPattern(tile, 'repeat');
  p.setTransform(ctx.getTransform().inverse());
  return p;
}

// ---- the sprites ----
const sprites = new Map(), built = new Map(), asked = new Map();
export const cache = { drops: 0, get size() { return sprites.size; }, clear() { sprites.clear(); built.clear(); asked.clear(); } };   // (drops — how often it overflowed: must stay 0)
// a sprite: { c, x, y } — a canvas and where its corner lies from (0, 0), in device pixels. paint draws with (0, 0) as
// the centre of its shape, `unit` device pixels to its unit, inside `box` ([x0, y0, x1, y1] in its units, or a half
// side). It is painted twice as large and scaled down; edge: the sprite is instead the shape's cream rim, this many
// units wide, with the soft shadow under it
function bake(box, unit, paint, { edge = 0 } = {}) {
  const [bx0, by0, bx1, by1] = typeof box === 'number' ? [-box, -box, box, box] : box;
  const left = Math.floor(bx0 * unit), top = Math.floor(by0 * unit), wide = Math.ceil(bx1 * unit) - left, high = Math.ceil(by1 * unit) - top;
  const ss = Math.max(wide, high) < 800 ? 2 : 1, W = wide * ss, H = high * ss;
  const big = canvas(W, H), g = big.getContext('2d', { willReadFrequently: true });
  g.translate(-left * ss, -top * ss); g.scale(unit * ss, unit * ss); g.lineCap = g.lineJoin = 'round';
  paint(g);
  g.setTransform(1, 0, 0, 1, 0, 0);
  let data = g.getImageData(0, 0, W, H).data;
  if (edge) {
    const d = new ImageData(W, H), a = d.data;   // the shape alone: the soft shadows are not a part of it
    for (let i = 0; i < a.length; i += 4) { a[i] = 255; a[i + 1] = 249; a[i + 2] = 233; a[i + 3] = data[i + 3] > 235 ? 255 : 0; }
    const cut = canvas(W, H); cut.getContext('2d').putImageData(d, 0, 0);
    const rim = canvas(W, H), q = rim.getContext('2d', { willReadFrequently: true }), w = edge * unit * ss;
    for (const [v, n] of [[w, 24], [w * 0.5, 12]]) for (let i = 0; i < n; i++) q.drawImage(cut, Math.cos(i * TAU / n) * v, Math.sin(i * TAU / n) * v);
    g.clearRect(0, 0, W, H);
    g.save(); g.shadowColor = '#2b101ca0'; g.shadowBlur = edge * 1.73 * unit * ss; g.shadowOffsetY = edge * 1.15 * unit * ss; g.drawImage(rim, 0, 0); g.restore();
    data = g.getImageData(0, 0, W, H).data;
  }
  // only what is painted is kept
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0, i = 3; y < H; y++) for (let x = 0; x < W; x++, i += 4) if (data[i] > 2) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) x0 = y0 = x1 = y1 = 0;
  x0 -= x0 % ss; y0 -= y0 % ss;
  const c = canvas(Math.ceil((x1 + 1 - x0) / ss), Math.ceil((y1 + 1 - y0) / ss)), o = c.getContext('2d');
  o.imageSmoothingQuality = 'high';
  o.drawImage(big, x0, y0, c.width * ss, c.height * ss, 0, 0, c.width, c.height);
  o.globalCompositeOperation = 'source-atop'; o.fillStyle = grain(o); o.fillRect(0, 0, c.width, c.height);
  return { c, x: x0 / ss + left, y: y0 / ss + top };
}
function sprite(key, make) {
  let s = sprites.get(key);
  if (!s) {
    if (sprites.size > 600) { cache.clear(); cache.drops++; }
    sprites.set(key, s = make());
  }
  return s;
}
// k: the sprite's pixels in a unit of ctx. Neither turned nor stretched, it goes onto whole device pixels: copying is
// several times cheaper than filtering it in between them, and half a device pixel is not seen
function put(ctx, s, k) {
  const m = ctx.getTransform();
  if (m.b || m.c || Math.abs(m.a - k) > 1e-6 || Math.abs(m.d - k) > 1e-6) { ctx.drawImage(s.c, s.x / k, s.y / k, s.c.width / k, s.c.height / k); return; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(s.c, Math.round(m.e) + s.x, Math.round(m.f) + s.y);
  ctx.setTransform(m);
}
const half = (v) => Math.max(1, Math.round(v * 2) / 2);
// the size to paint a toy's sprites at. While it changes from frame to frame (the last jump) a near one is stretched
function steady(toy, want) {
  let have = built.get(toy);
  if (!have) built.set(toy, have = new Set());
  const same = asked.get(toy) === want;
  asked.set(toy, want);
  if (have.has(want)) return want;
  if (!same) for (const q of have) if (want / q > 0.85 && want / q < 1.2) return q;
  have.add(want);
  return want;
}

// ---- the balls ----
// a colour's sign: known by its shape alone
const SIGNS = {
  red: 'M0 9 Q-14 -1 -8 -7 Q-4 -10 0 -6 Q4 -10 8 -7 Q14 -1 0 9Z',
  yellow: 'M3 -10 C-4 -11 -10 -6 -10 1 C-10 7 -5 11 1 11 C5 11 9 9 10.5 4.5 C4 7 -2 3 -2 -2 C-2 -5 -.5 -8 3 -10Z',
  green: 'M-2 -8 Q0 -11 2 -8 L9 5 Q10 8 7 8 H-7 Q-10 8 -9 5Z',
  blue: 'M0 -10 L8 0 0 10 -8 0Z',
  purple: null,   // a star
};
// what a bonus does, on the cream badge of radius 10
const ICONS = {
  slow(g) { flat(g, E(0, 0, 6.6), TEXT, 0, 2); flat(g, 'M0 -4 V0.3 L3.2 2', TEXT, 0, 2); },
  back(g) { flat(g, 'M-7.5 0 L-.5 -6.5 V-2.8 H6.5 V2.8 H-.5 V6.5Z', '#e2483f'); },
  bomb(g) { flat(g, 'M2 -2.5 Q3 -7 6.5 -5.5', '#9c5a20', 0, 1.6); flat(g, E(-1.2, 1.6, 5.6), TEXT); flat(g, E(-3.2, -0.4, 1.5, 1), '#ffffffb0'); flat(g, starPath(6.4, -5.4, 3.4, 6, 0.45), '#f39512'); },
  rainbow(g) { g.lineCap = 'butt'; [['#e2483f', 7.2], ['#f39818', 5.1], ['#329cd6', 3]].forEach(([c, q]) => { const p = new Path2D(); p.arc(0, 3.4, q, Math.PI, TAU); flat(g, p, c, 0, 2.1); }); },
};
function paintBall(g, name, bonus) {
  const c = ENAMEL[name] || ENAMEL.purple;
  flat(g, E(0, 1, 19.6), c[2], 4);
  if (name === 'rainbow') {
    COLORS.forEach((k, i) => { const a = i / COLORS.length * TAU - TAU / 4, p = new Path2D(); p.moveTo(0, -1); p.arc(0, -1, 19.5, a, a + TAU / COLORS.length + 0.03); flat(g, p, ENAMEL[k][1]); });
  } else flat(g, E(0, -1, 19.5), c[1]);
  const sheen = g.createLinearGradient(-7, -20, 6, 18); sheen.addColorStop(0, '#fff6d832'); sheen.addColorStop(1, '#4009240c');
  flat(g, E(0, -1, 19.5), sheen);
  if (name === 'rainbow') { flat(g, E(0, 0, 6.5), '#693f98'); flat(g, E(0, -1, 6.3), CREAM); }
  else for (const j of [0, 1]) {
    // the pale colour gets a dark sign, the others a cream one
    const ink = name === 'yellow' ? (j ? '#74391b' : '#ffdc85') : j ? CREAM : c[2];
    g.save(); g.translate(0, -1.3 + j * 1.35);
    if (name === 'purple') { const s = starPath(0, 0, 10); flat(g, s, ink); flat(g, s, ink, 0, 1.5); } else flat(g, SIGNS[name], ink);
    g.restore();
  }
  if (bonus && ICONS[bonus]) { flat(g, E(13, -14, 10), CREAM, 2); g.save(); g.translate(13, -14); ICONS[bonus](g); g.restore(); }
}
// one ball. color: 0..4, a name or 'rainbow'; bonus: 'slow' | 'back' | 'bomb' | 'rainbow'. The sign always stands
// upright: the balls never turn. zoom: how much ctx is scaled for a moment (a ball swelling): the sprite of the plain
// size is stretched, not painted anew for every size
export function ball(ctx, r, color, { bonus = null, zoom = 1 } = {}) {
  const k = scaleOf(ctx) / zoom, q = Math.max(2, half(r * k)), name = typeof color === 'number' ? COLORS[color] || 'rainbow' : color;
  put(ctx, sprite(`ball:${name}:${bonus}:${q}`, () => bake(B * 1.6, q / B, (g) => paintBall(g, name, bonus))), k);
}

// ---- the heads ----
// the tools of one paper toy drawn on g: a layer of paper (z: its thickness; hi/lo: the light top and dark bottom)
function paper(g) {
  const sc = scaleOf(g);
  function cut(p, col, z = 0, hi = 0, lo = 0) {
    p = P(p); g.save();
    if (z) { g.translate(0, z); g.shadowColor = '#4a1a2080'; g.shadowBlur = sc * z * 1.3; g.shadowOffsetY = sc * z * 0.8; g.fillStyle = col; g.fill(p, 'evenodd'); g.shadowColor = 'transparent'; g.fillStyle = '#5a1a2278'; g.fill(p, 'evenodd'); g.translate(0, -z); }
    g.fillStyle = col; g.fill(p, 'evenodd');
    if (hi || lo) { g.clip(p, 'evenodd'); const s = g.createLinearGradient(0, -100, 0, 100); s.addColorStop(0, `rgba(255,250,215,${hi})`); s.addColorStop(0.5, 'rgba(255,250,215,0)'); s.addColorStop(0.5, 'rgba(110,20,40,0)'); s.addColorStop(1, `rgba(110,20,40,${lo})`); g.fillStyle = s; g.fillRect(-170, -170, 340, 340); }
    g.restore();
  }
  const inside = (p, f) => { g.save(); g.clip(P(p)); f(); g.restore(); };
  const line = (p, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.stroke(P(p)); };
  const pair = (f) => { g.save(); f(); g.scale(-1, 1); f(); g.restore(); };
  const at = (x, y, a, f) => { g.save(); g.translate(x, y); g.rotate(a); f(); g.restore(); };
  const rivet = (x, y, q = 6) => { cut(E(x, y, q), '#d98a2e', 2); cut(E(x - q * 0.2, y - q * 0.25, q * 0.5), '#ffe09a'); };
  const blush = (x, y, a = 15) => pair(() => cut(E(x, y, a, a * 0.6), '#ff5f6a70'));
  const eyes = (x, y, k) => { pair(() => cut(E(x, y, 12.5 * k, 15.5 * k), INK)); for (const s of [-1, 1]) { cut(E(s * x - 4 * k, y - 6 * k, 4.6 * k, 5 * k), '#fffaf0'); cut(E(s * x + 4 * k, y + 7 * k, 2.4 * k), '#ffffffa0'); } };
  return { g, cut, inside, line, pair, at, rivet, blush, eyes };
}
// each toy: draw(tools, eye size) without the key and the lids; key: [its angle, how far up]; lids: for the left and
// right eye [x, y, a, b, colour, hi, lo] of what closes over them
const eyeLids = (x, y, left, right = left) => [[-x, y, 12.5, 15.5, ...left], [x, y, 12.5, 15.5, ...right]];
const DRAW = {
  lion: { key: [1.08, -134], small: 0.92, lids: eyeLids(36, 2, ['#ffc64d', 0.35, 0.15]), draw({ cut, inside, line, pair, at, blush, eyes }, k) {
    const mane = (n, A, q, o) => { let p = ''; for (let i = 0; i < n; i++) { const a = (i + o) * TAU / n, u = Math.PI / n, f = (d, s) => `${(d * Math.sin(a + s * u)).toFixed(1)} ${(6 - d * Math.cos(a + s * u)).toFixed(1)}`; p += (i ? 'L' : 'M') + f(q, -1) + ` Q${f(A * 1.02, -0.75)} ${f(A, 0)} Q${f(A * 1.02, 0.75)} ${f(q, 1)}`; } return p + 'Z'; };
    cut(mane(14, 124, 98, 0), '#b8482a', 7, 0.2, 0.1);
    cut(mane(14, 108, 84, 0.5), '#e2702f', 4, 0.25, 0.05);
    pair(() => { cut(E(62, -58, 25), '#f6b544', 5, 0.2, 0); cut(E(62, -56, 14), '#d9743a', 1); });
    const f = 'M0 -70 C52 -70 80 -40 82 4 C84 52 48 84 0 84 C-48 84 -84 52 -82 4 C-80 -40 -52 -70 0 -70';
    cut(f, '#ffc64d', 6, 0.35, 0.15);
    inside(f, () => { for (const s of ['M-5 -80 H5 L0 -38Z', 'M-24 -80 H-13 L-15 -46Z', 'M13 -80 H24 L15 -46Z']) cut(s, '#e58a2f'); });
    blush(60, 32, 13); eyes(36, 2, k);
    pair(() => cut(E(17, 42, 24, 20), '#fff3d6', 3)); cut(E(0, 60, 14, 10), '#fff3d6');
    cut('M-17 20 Q0 12 17 20 Q12 36 0 39 Q-12 36 -17 20', '#7a3428', 3); cut(E(-5, 22, 5, 2.6), '#ffffff80');
    line('M0 39 V46 M-18 50 Q-8 60 0 48 Q8 60 18 50', INK, 4.5);
    pair(() => { for (const [x, y] of [[24, 38], [31, 44], [23, 48]]) cut(E(x, y, 2.2), '#c98a4a'); });
    at(0, -84, -0.07, () => { cut('M-36 14 L-44 -30 L-20 -12 L0 -42 L20 -12 L44 -30 L36 14 Q0 4 -36 14', '#ffd84f', 5, 0.3, 0); cut('M-36 14 L-38 3 Q0 -8 38 3 L36 14 Q0 4 -36 14', '#e89a28'); cut(E(0, -10, 7), '#e2483f', 2); pair(() => { cut(E(44, -32, 6), MILK, 2); cut(E(22, -4, 4.5), '#3fa7c4'); }); cut(E(0, -44, 6.5), MILK, 2); });
  } },
  owl: { key: [1.08, -122], lids: [[-41, -8, 22, 22, '#f2a93b', 0.4, 0], [41, -8, 22, 22, '#f2a93b', 0.4, 0]], draw({ g, cut, inside, line, pair, at }, k) {
    pair(() => cut('M70 -10 Q112 10 110 58 L96 50 L94 74 L80 64 L72 84 L48 60Z', '#3b4f78', 5));
    const f = 'M0 -72 C20 -74 40 -86 88 -112 C92 -84 98 -60 98 -20 C104 52 66 98 0 98 C-66 98 -104 52 -98 -20 C-98 -60 -92 -84 -88 -112 C-40 -86 -20 -74 0 -72';
    cut(f, '#5a76a8', 7, 0.3, 0.2);
    inside(f, () => { pair(() => cut('M60 -78 L86 -104 L84 -60Z', '#f0b45a', 1));
      cut(E(0, 84, 66, 50), '#86a0cc'); for (const [y, n] of [[56, 3], [72, 4], [88, 3]]) for (let i = 0; i < n; i++) line(`M${(i - (n - 1) / 2) * 26 - 8} ${y - 4} q8 11 16 0`, '#ffeecb', 5);
    });
    pair(() => { for (let i = 0; i < 14; i++) { const a = i * Math.PI / 7; cut(E(42 + 35 * Math.cos(a), -8 + 35 * Math.sin(a), 11), '#ffeecb'); } cut(E(42, -8, 36), '#ffeecb'); });
    pair(() => { cut(E(41, -8, 28), '#f2a93b', 4, 0.4, 0); cut(E(41, -8, 21), '#fffaf0'); });
    for (const s of [-40, 40]) { cut(E(s, -6, 16 * k), INK); cut(E(s - 5 * k, -6 - 7 * k, 6 * k), '#fffaf0'); cut(E(s + 5 * k, -6 + 8 * k, 3 * k), '#ffffffa0'); }
    cut('M-13 10 Q0 0 13 10 Q10 30 0 38 Q-10 30 -13 10', '#f58a2c', 4, 0.3, 0);
    cut('M0 -72 L16 -46 L0 -24 L-16 -46Z', '#3b4f78', 2);
    at(-8, -78, -0.1, () => { cut('M-30 6 L-34 -46 Q0 -54 34 -46 L30 6Z', '#4a3038', 5, 0.15, 0); cut('M-31 -4 L-32 -16 Q0 -22 32 -16 L31 -4Z', '#e2483f'); cut(R(-50, 0, 100, 12, 6), '#5c3d46', 4); g.save(); g.translate(0, -10); cut(gearPath(8, 14, 10, 4), HONEY, 2); g.restore(); });
  } },
  dragon: { key: [0.98, -108], lids: eyeLids(48, -2, ['#3fc4b0', 0.4, 0.2]), draw({ cut, inside, line, pair, blush, eyes }, k) {
    pair(() => { cut('M62 -6 L132 -62 Q124 -40 128 -26 Q138 -14 130 -2 Q132 14 120 22 Q112 36 98 34 L64 34Z', '#ef6a4a', 5, 0.2, 0.1);
      line('M74 6 L118 -36 M76 14 L118 -6 M76 22 L108 16', '#ffb27a', 5); });
    cut('M-46 -72 L-40 -108 L-18 -94 L0 -134 L18 -94 L40 -108 L46 -72Z', '#ef6a4a', 5, 0.35, 0);
    cut('M-16 -80 L0 -112 L16 -80Z', '#ffb27a', 2);
    pair(() => { cut('M36 -62 Q58 -78 62 -122 Q96 -84 74 -42Z', MILK, 5); line('M50 -76 Q64 -72 76 -62 M59 -94 Q68 -91 78 -84', '#e3b878', 5); });
    const f = 'M0 -88 C64 -88 98 -48 94 -4 C92 24 84 40 78 56 C68 88 36 100 0 100 C-36 100 -68 88 -78 56 C-84 40 -92 24 -94 -4 C-98 -48 -64 -88 0 -88';
    cut(f, '#3fc4b0', 7, 0.4, 0.2);
    inside(f, () => { for (const [x, y] of [[0, -36], [-15, -53], [15, -53], [-30, -71], [0, -71], [30, -71]]) cut(`M${x - 14} ${y - 12} L${x + 14} ${y - 12} C${x + 15} ${y + 6} ${x + 8} ${y + 12} ${x} ${y + 17} C${x - 8} ${y + 12} ${x - 15} ${y + 6} ${x - 14} ${y - 12}`, '#27a596', 2.5);
      pair(() => { cut(E(82, -30, 10), '#239c90'); cut(E(88, -8, 7), '#239c90'); }); });
    eyes(48, -2, k);
    cut('M0 22 C44 18 70 34 68 60 C66 88 34 96 0 96 C-34 96 -66 88 -68 60 C-70 34 -44 18 0 22', '#c9f0b4', 5, 0.2, 0.12);
    pair(() => cut('M16 40 Q24 32 33 40 Q30 50 22 49 Q16 48 16 40', '#2c8a7c'));
    line('M-38 64 Q-20 80 0 72 Q20 80 38 64', '#2a6f68', 5.5);
    pair(() => cut('M22 73 L36 69 L31 83Z', '#fffaf0', 1));
  } },
  cat: { key: [1.12, -120], lids: eyeLids(43, 6, ['#f5a548'], ['#fff0d0', 0.2, 0.12]), draw({ cut, inside, line, pair, at, blush, eyes }, k) {
    pair(() => cut('M18 -62 Q50 -112 84 -128 Q106 -72 92 -6Z', '#fbe3bd', 6));
    cut('M-18 -62 Q-50 -112 -84 -128 Q-106 -72 -92 -6Z', '#f09a3e', 6, 0.2, 0);
    pair(() => cut('M46 -66 Q60 -90 76 -100 Q86 -66 80 -34Z', '#ff9d88', 2));
    const f = 'M0 -82 C58 -82 98 -48 100 6 L118 24 L99 32 L108 50 L88 54 C70 88 36 96 0 96 C-36 96 -70 88 -88 54 L-108 50 L-99 32 L-118 24 L-100 6 C-98 -48 -58 -82 0 -82';
    cut(f, '#fff0d0', 7, 0.2, 0.12);
    inside(f, () => { cut('M-130 -100 H-12 Q-4 -52 -18 -20 Q-34 18 -74 26 Q-104 30 -130 20Z', '#f5a548', 2);
      for (const s of ['M-6 -90 L6 -90 L2 -42Z', 'M-32 -90 L-18 -90 L-20 -50Z', 'M20 -90 L34 -90 L22 -52Z']) cut(s, '#c9682a', 1);
      cut('M-106 -8 L-78 0 L-106 8Z', '#c9682a'); cut('M106 -8 L80 0 L106 8Z', '#e9b877'); });
    eyes(43, 6, k);
    pair(() => cut(E(17, 50, 24, 19), '#fffaf0', 3)); cut('M-12 32 Q0 26 12 32 Q8 44 0 46 Q-8 44 -12 32', '#ef6470', 3);
    line('M0 46 V52 M-16 54 Q-8 64 0 54 Q8 64 16 54', INK, 4.5);
    pair(() => line('M52 44 L98 36 M52 54 L96 60', '#a8694a', 3.5));
    blush(70, 30, 13);
    at(-46, -76, -0.35, () => { pair(() => { cut('M4 0 Q22 -34 46 -26 Q54 0 44 24 Q20 28 4 0', '#e2483f', 5, 0.3, 0); cut('M10 0 Q24 -8 34 -6 Q24 2 10 0', '#a82b35'); }); cut(R(-11, -13, 22, 26, 8), '#ff7a62', 4); });
  } },
  robot: { key: [0.98, -116], lids: [[-36, -10, 20.5, 20.5, '#f2a93b'], [36, -10, 20.5, 20.5, '#f2a93b']], draw({ cut, inside, line, pair, at, rivet, blush }, k) {
    pair(() => at(98, 8, 0, () => { cut(gearPath(9, 34, 25), '#f2a93b', 5, 0.4, 0); cut(E(0, 0, 12), '#b86a26'); }));
    line('M-34 -84 L-44 -116', '#7a5560', 8); cut(E(-46, -122, 16), '#f0503f', 4, 0.5, 0); cut(E(-51, -128, 5), '#ffd2b8');
    cut('M-56 -76 Q-50 -100 0 -100 Q50 -100 56 -76Z', '#2d7488', 4);
    const f = R(-96, -82, 192, 176, 40);
    cut(f, '#4fa9b4', 7, 0.4, 0.2);
    inside(f, () => { cut(R(-96, 54, 192, 44), '#3a8a99', 2); line('M-96 54 H96', '#8fd6d6', 4); });
    pair(() => { rivet(78, -64); rivet(80, 74); });
    cut(R(-78, -54, 156, 92, 30), '#2a4b5e'); cut(R(-72, -48, 144, 82, 26), MILK, 0, 0, 0.1);
    pair(() => { cut(E(36, -10, 25), '#f2a93b', 3); cut(E(36, -10, 19), INK); });
    for (const s of [-36, 36]) { cut(E(s, -10, 13 * k), '#58d3cf'); cut(E(s, -10, 6.5 * k), INK); cut(E(s - 6 * k, -10 - 7 * k, 5 * k), '#fffaf0'); }
    line('M-13 20 Q0 30 13 20', INK, 5);
    cut(R(-42, 60, 84, 22, 10), '#2a4b5e'); for (let i = 0; i < 5; i++) cut(R(-34 + i * 15, 64, 9, 14, 3), '#6d8d99');
    blush(61, 18, 10);
  } },
  bear: { key: [1.08, -126], lids: eyeLids(43, 0, ['#cf8650']), draw({ cut, inside, line, pair, at, blush, eyes }, k) {
    pair(() => { cut(E(74, -62, 37), '#8f4e30', 6, 0.2, 0); cut(E(74, -58, 23), '#f0ab78', 2); });
    const f = 'M-14 -92 L-4 -84 L8 -94 L16 -84 C70 -78 102 -42 102 6 L112 20 L101 28 L106 44 L92 48 C74 86 38 98 0 98 C-38 98 -74 86 -92 48 L-106 44 L-101 28 L-112 20 L-102 6 C-102 -42 -70 -80 -14 -92';
    cut(f, '#b66a3e', 7, 0.35, 0.2);
    inside(f, () => cut('M0 -30 C30 -60 86 -40 84 8 C82 50 50 60 0 60 C-50 60 -82 50 -84 8 C-86 -40 -30 -60 0 -30', '#cf8650'));
    eyes(43, 0, k); blush(72, 32);
    cut('M0 16 C32 14 50 34 48 54 C46 78 24 86 0 86 C-24 86 -46 78 -48 54 C-50 34 -32 14 0 16', '#ffe2b3', 5, 0.2, 0.1);
    cut('M-19 30 Q0 18 19 30 Q16 48 0 50 Q-16 48 -19 30', INK, 3); cut(E(-6, 31, 6, 3.5), '#ffffff90');
    line('M0 50 V58 M-20 60 Q-9 74 0 60 Q9 74 20 60', INK, 5);
    at(-6, -82, -0.1, () => { const h = 'M-40 10 L-32 -54 Q0 -66 32 -54 L40 10 Q0 -4 -40 10'; cut(h, '#d93f45', 5, 0.3, 0);
      inside(h, () => cut('M-60 -14 Q0 -28 60 -14 L60 12 Q0 -8 -60 12Z', HONEY, 1));
      cut(E(0, -56, 32, 8), '#f06a5c'); line('M0 -56 Q34 -66 46 -40', HONEY, 5); cut('M40 -42 H54 L58 -14 H38Z', HONEY, 3); });
  } },
  unicorn: { key: [1.12, -122], lids: eyeLids(46, 0, ['#fffaf0', 0, 0.14]), draw({ cut, inside, line, pair, blush, eyes }, k) {
    for (const [x, y, q, c] of [[-86, -40, 30, '#ff8fa8'], [-104, -4, 28, '#ffc04d'], [-100, 34, 26, '#5cc9bd'], [-84, 64, 22, '#ff8fa8'], [88, -36, 24, '#ffc04d'], [100, 0, 24, '#ff8fa8'], [94, 36, 22, '#5cc9bd']]) cut(E(x, y, q), c, 5, 0.15, 0);
    pair(() => { cut('M34 -62 Q48 -108 84 -122 Q98 -80 76 -36Z', '#fffaf0', 5); cut('M50 -62 Q58 -90 76 -102 Q82 -74 70 -46Z', '#ffb0b0', 1); });
    const horn = 'M-17 -66 L0 -156 L17 -66Z'; cut(horn, '#ffc94f', 5); inside(horn, () => { for (const y of [-134, -112, -90, -68]) line(`M-24 ${y + 8} L24 ${y - 8}`, '#e2902c', 6); });
    const f = 'M0 -84 C58 -84 88 -48 86 -8 C84 24 72 34 70 56 C66 86 36 100 0 100 C-36 100 -66 86 -70 56 C-72 34 -84 24 -86 -8 C-88 -48 -58 -84 0 -84';
    cut(f, '#fffaf0', 7, 0, 0.14);
    cut('M0 30 C44 28 68 42 66 66 C62 92 34 98 0 98 C-34 98 -62 92 -66 66 C-68 42 -44 28 0 30', '#ffd0c4', 4, 0.15, 0.08);
    pair(() => cut(E(24, 56, 5, 6.5), '#c9696c')); line('M-17 74 Q0 88 17 74', INK, 5);
    eyes(46, 0, k); pair(() => line('M58 -8 L70 -14 M60 0 L72 -1', INK, 4.5)); blush(64, 28, 13);
    cut('M4 -92 Q46 -92 50 -58 Q30 -66 16 -56 Q14 -74 -2 -78Z', '#5cc9bd', 4);
    cut('M8 -92 Q-34 -100 -62 -64 Q-74 -44 -66 -22 Q-50 -48 -24 -48 Q-4 -50 8 -92', '#ff8fa8', 5, 0.2, 0);
    cut('M8 -92 Q-14 -92 -28 -72 Q-36 -58 -30 -40 Q-14 -58 2 -58 Q14 -70 8 -92', '#ffc04d', 4, 0.2, 0);
  } },
  bunny: { key: [1.14, -122], lids: eyeLids(43, 2, ['#f7ebda', 0.2, 0.14]), draw({ cut, line, pair, at, blush, eyes }, k) {
    cut('M-66 -48 C-104 -92 -98 -156 -70 -158 C-42 -158 -26 -104 -22 -62Z', '#e9dccb', 6, 0.2, 0);
    cut('M-60 -62 C-84 -94 -82 -138 -69 -140 C-54 -140 -42 -100 -36 -68Z', PINK, 2);
    cut('M26 -60 C28 -108 48 -154 74 -152 C104 -148 102 -92 70 -46Z', '#e9dccb', 6, 0.2, 0); cut('M40 -66 C44 -106 58 -136 72 -134 C88 -130 82 -92 62 -58Z', PINK, 2);
    const f = 'M0 -80 C56 -80 94 -46 98 6 L112 22 L98 30 L106 46 L90 52 C74 86 38 98 0 98 C-38 98 -74 86 -90 52 L-106 46 L-98 30 L-112 22 L-98 6 C-94 -46 -56 -80 0 -80';
    cut(f, '#f7ebda', 7, 0.2, 0.14);
    eyes(43, 2, k); blush(68, 32, 15);
    cut(R(-14, 58, 28, 24, 5), '#fffefa', 2); line('M0 60 V80', '#cdbfae', 3);
    pair(() => cut(E(19, 46, 25, 19), '#fffdf6', 3)); cut('M-13 28 Q0 22 13 28 Q9 42 0 44 Q-9 42 -13 28', '#f0697a', 3);
    line('M0 44 V50 M-17 54 Q-8 63 0 52 Q8 63 17 54', INK, 4.5);
    pair(() => line('M54 42 L96 36 M54 52 L94 58', '#b79c88', 3.5));
    at(4, -76, 0.1, () => { cut('M-32 4 L-38 -58 Q0 -68 38 -58 L32 4Z', '#43303f', 5, 0.2, 0); cut('M-33 -6 L-35 -22 Q0 -29 35 -22 L33 -6Z', '#e2483f'); cut(R(-56, -3, 112, 13, 6), '#58404f', 4); cut(starPath(-14, -14, 12, 5, 5 / 12), '#ffc94f', 2); });
  } },
};

// the wind-up key: its stem (the shaft and the collar) and its bow, pointing up from (0, 0)
const BOW = 'M0 -66 A25 25 0 1 1 0 -32 A25 25 0 1 1 0 -66 M12 -49 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0 M-12 -49 a10 10 0 1 1 -20 0 a10 10 0 1 1 20 0';
const KEYS = {
  stem: { box: [-18, -35, 18, 47], paint(cut) { cut(R(-7, -34, 14, 80, 2), '#c9812b', 5); cut(R(-17, -24, 34, 12, 4), '#ffc95e', 3); } },
  bow: { box: [-45, -76, 45, -22], paint(cut) { cut(BOW, '#f2a93b', 5, 0.5, 0); } },
};
const KEY = 1.15 * 1.05;
// the box round a part of the key: scaled by k, moved up by `up`, turned by `angle`, with a margin for its shadows
function around(angle, up, k, [x0, y0, x1, y1], pad) {
  const c = Math.cos(angle), s = Math.sin(angle), xs = [], ys = [];
  for (const x of [x0 * k, x1 * k]) for (const y of [y0 * k + up, y1 * k + up]) { xs.push(x * c - y * s); ys.push(x * s + y * c); }
  return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
}
const EDGE = 2.6 * 100 / 35;   // the cream rim, in a head's units
const LIDS = [0.55, 0.8, 1];
const HEAD_BOX = [-178, -192, 178, 174];

function lid(T, [x, y, a, b, col, hi = 0, lo = 0], q, k) {
  const { g, cut, inside, line } = T, A = a * k + 1.8, Bb = b * k + 1.8, low = y - Bb + q * Bb * 2;
  inside(E(x, y, A, Bb), () => {
    cut(R(x - A - 2, y - Bb - 2, A * 2 + 4, q < 1 ? low - y + Bb + 2 : Bb * 2 + 4), col, 0, hi, lo);
    if (q < 1) line(`M${x - A} ${low - 2} Q${x} ${low + 3} ${x + A} ${low - 2}`, INK, 4);
  });
  if (q === 1) { g.lineCap = 'round'; line(`M${x - a * 0.95} ${y + 1} Q${x} ${y + b * 0.75} ${x + a * 0.95} ${y + 1}`, INK, 4.8); }
}

// the head: the mockup's size (35 at a ball of 19.75, the lion a little less), in a thin cream rim over a soft shadow.
// It never turns along the way. side: 1 or -1, where the key sticks out; wind: how far the key has turned about its
// shaft, radians; blink 0..1; mood: 'surprised' has wider eyes, all the others are calm; k 0..1: the robot's lights
export function head(ctx, r, toy, { blink = 0, side = 1, wind = 0, k = 1, mood = 'calm' } = {}) {
  const name = DRAW[toy] ? toy : 'lion', D = DRAW[name], sc = scaleOf(ctx), q = steady(name, half(r * sc));
  const s = side < 0 ? -1 : 1, big = mood === 'surprised' ? 1.14 : 1, unit = q * 35 / B / 100 * (D.small || 1);
  const z = sc * q / half(r * sc);   // what the sprites' pixels are divided by
  const [a, up] = D.key, angle = s * a;
  const keyPart = (part, edge) => sprite(`key:${part}:${a}:${up}:${s}:${unit}:${edge}`, () => bake(around(angle, up, KEY, KEYS[part].box, 38), unit, (g) => {
    const T = paper(g); g.rotate(angle); g.translate(0, up); g.scale(KEY, KEY); KEYS[part].paint(T.cut);
  }, { edge }));
  const whole = (calm) => sprite(`head:${name}:${calm}:${unit}`, () => bake(HEAD_BOX, unit, (g) => D.draw(paper(g), calm)));
  const rim = sprite(`rim:${name}:${unit}`, () => bake(HEAD_BOX, unit, (g) => D.draw(paper(g), 1), { edge: EDGE }));
  // the bow turns about the shaft: seen from the side it gets narrow and wide again
  const w = Math.max(0.16, Math.abs(Math.cos(wind)));
  const bow = (sp) => { if (w > 0.999) return put(ctx, sp, z); ctx.save(); ctx.rotate(angle); ctx.scale(w, 1); ctx.rotate(-angle); put(ctx, sp, z); ctx.restore(); };
  put(ctx, keyPart('stem', EDGE), z); bow(keyPart('bow', EDGE)); put(ctx, rim, z);
  put(ctx, keyPart('stem', 0), z); bow(keyPart('bow', 0)); put(ctx, whole(big), z);
  if (name === 'robot') {
    const lit = Math.round(clamp(k) * 5), u = unit / z;
    ctx.fillStyle = HONEY;
    for (let i = 0; i < lit; i++) ctx.fillRect((-33 + i * 15) * u, 65 * u, 7 * u, 12 * u);
  }
  if (blink > 0.15) {
    const n = blink < 0.5 ? 0 : blink < 0.85 ? 1 : 2;
    put(ctx, sprite(`lid:${name}:${big}:${n}:${unit}`, () => bake([-75, -45, 75, 45], unit, (g) => { const T = paper(g); for (const L of D.lids) lid(T, L, LIDS[n], big); })), z);
  }
}

// the last piece: a little cardboard cog on a pin, calm. turn: its angle in radians. angle, if given: the way to the
// ball before it — a rod goes there and hides under that ball
const ACCENT = { lion: '#e2702f', owl: '#5a76a8', dragon: '#3fc4b0', cat: '#f09a3e', robot: '#4fa9b4', bear: '#b66a3e', unicorn: '#ff8fa8', bunny: '#ff9d98' };
export function tail(ctx, r, toy, { turn = 0, angle } = {}) {
  const sc = scaleOf(ctx), q = half(r * sc), col = ACCENT[toy] || ACCENT.lion;
  if (angle !== undefined) { ctx.save(); ctx.rotate(angle); flat(ctx, R(0, -r * 0.16, r * 1.5, r * 0.32, r * 0.16), '#c9812b', r * 0.1); ctx.restore(); }
  const gear = (edge) => sprite(`cog:${col}:${q}:${edge}`, () => bake(B * 1.6, q / B, (g) => { const T = paper(g); T.cut(gearPath(8, 17, 12.5, 0), col, edge ? 3 : 0, 0, 0); if (!edge) { T.cut(E(0, 0, 9), '#00000018'); T.cut(E(0, 0, 8), col); } }, { edge }));
  put(ctx, gear(2.2), sc);
  ctx.save(); ctx.rotate(turn % TAU); put(ctx, gear(0), sc); ctx.restore();
  put(ctx, sprite(`pin:${q}`, () => bake(B, q / B, (g) => { const T = paper(g); T.rivet(0, 0, 4.6); })), sc);
}

// a golden key for the gauge and the menu: about 1.3 r tall
export function key(ctx, r) {
  const sc = scaleOf(ctx), q = half(r * sc);
  put(ctx, sprite(`icon:${q}`, () => bake(120, q / 100, (g) => {
    const T = paper(g); g.translate(0, 20); g.rotate(0.48); g.scale(1.05, 1.05); KEYS.stem.paint(T.cut); KEYS.bow.paint(T.cut);
  })), sc);
}

// ---- the cannon ----
// angle: the way it shoots (-PI / 2 = up); recoil 0..1; color: the ball in the middle, next: the one waiting in the cup
// to the right, at (3.44 r, 0.4 r)
export function cannon(ctx, r, { angle = -Math.PI / 2, color = null, next = null, recoil = 0 } = {}) {
  const sc = scaleOf(ctx), q = half(r * sc), part = (name, box, paint) => put(ctx, sprite(`cannon:${name}:${q}`, () => bake(box, q / B, paint)), sc);
  part('base', [-52, -55, 112, 60], (g) => {
    flat(g, R(0, -14, 94, 52, 26), '#af5a39', 3); flat(g, R(0, -18, 94, 52, 26), '#e38b49', 1);
    flat(g, E(0, 0, 42), '#844431', 6); flat(g, E(0, -3, 41), '#d87140'); flat(g, E(68, 8, 22), '#914135');
  });
  ctx.save(); ctx.rotate(angle + TAU / 4); ctx.translate(0, recoil * r * 0.4);
  part('barrel', [-36, -62, 36, 12], (g) => { flat(g, R(-23, -51, 46, 54, 7), '#315571', 3); flat(g, R(-28, -55, 56, 12, 5), '#5688a0', 2); });
  ctx.restore();
  part('ring', [-40, -40, 40, 42], (g) => { flat(g, E(0, 0, 33), '#ffbf46', 3); flat(g, E(0, 0, 25), '#68444a', 1); });
  if (color !== null) { ctx.save(); ctx.translate(-Math.cos(angle) * recoil * r * 0.3, -Math.sin(angle) * recoil * r * 0.3); ball(ctx, r, color); ctx.restore(); }
  if (next !== null) { ctx.save(); ctx.translate(68 / B * r, 8 / B * r); ball(ctx, r * 0.85, next); ctx.restore(); }
}

// ---- the chest at the end of the groove ----
// about 3 r wide; open 0..1: the lid goes up and back and the gold shows; shake -1..1
function paintChest(g, o) {
  const rim = -7, bottom = rim - o * 18, top = o ? bottom - 20 + o * 6 : -23;
  flat(g, R(-28, -19, 56, 42, 7), '#924435', 4);
  if (o > 0) {
    flat(g, R(-29, top, 58, bottom - top, [10, 10, 3, 3]), o < 0.45 ? '#ea8c4f' : '#a9513a', 3);
    if (o >= 0.45) flat(g, R(-24, top + 4, 48, Math.max(2, bottom - top - 7), [7, 7, 2, 2]), '#7c3830');
    for (const x of [-22, 15]) flat(g, R(x, top + 1, 7, bottom - top - 2, 3), '#ffbf51', 1);
    flat(g, R(-25, bottom - 1, 50, rim - bottom + 6, 3), '#4f2730');
    const from = o < 0.5 ? bottom : rim - 18;   // (under a lid only ajar; heaped once it is thrown back)
    g.save(); g.clip(R(-26, from, 52, rim - from + 4));
    for (const [x, y] of [[-19, 1], [-9, -3], [2, -1], [13, -4], [20, 1], [-14, -6], [-2, -8], [8, -7], [3, -12], [-8, -11]]) {
      const cy = rim + y * o + 1;
      flat(g, E(x, cy, 6.5, 5), '#c9801f', 1); flat(g, E(x, cy - 1.2, 6.2, 4.6), '#ffc245'); flat(g, E(x - 1.5, cy - 2.4, 2.6, 1.6), '#ffe9a6');
    }
    g.restore();
  }
  flat(g, R(-28, o > 0 ? rim : -21, 56, o > 0 ? 28 : 40, o > 0 ? [2, 2, 7, 7] : 7), '#c96b43', o > 0 ? 1 : 0);
  if (!o) flat(g, R(-29, -23, 58, 20, [10, 10, 3, 3]), '#ea8c4f', 3);
  for (const x of [-22, 15]) flat(g, R(x, o > 0 ? rim : -22, 7, o > 0 ? 27 : 42, 3), '#ffbf51', 1);
  flat(g, R(-8, -9, 16, 18, 4), '#ffcf61', 2); flat(g, E(0, -2, 3), INK); flat(g, R(-1.5, -2, 3, 7, 1), INK);
}
export function chest(ctx, r, { open = 0, shake = 0 } = {}) {
  const sc = scaleOf(ctx), q = half(r * sc), n = Math.round(clamp(open) * 16);
  ctx.save(); ctx.translate(shake * r * 0.12, 0); ctx.rotate(shake * 0.05);
  put(ctx, sprite(`chest:${n}:${q}`, () => bake([-40, -52, 40, 36], q / B, (g) => paintChest(g, n / 16))), sc);
  ctx.restore();
}

// ---- the box the toy drives out of ----
// about 4 r square, seen from above; it covers the start of the groove, its dark gate towards `angle` (radians,
// 0 = right). key: false — without the key on the label (boxKey, to be drawn turning: it stays within r)
export function boxKey(ctx, r) {
  const sc = scaleOf(ctx), q = half(r * sc);
  put(ctx, sprite(`boxkey:${q}`, () => bake(75, q / 70, (g) => {
    const T = paper(g); g.translate(0, 13); KEYS.stem.paint(T.cut); KEYS.bow.paint(T.cut);
  })), sc);
}
export function box(ctx, r, { angle = 0, key: label = true } = {}) {
  const sc = scaleOf(ctx), q = half(r * sc);
  put(ctx, sprite(`box:${q}:${angle.toFixed(3)}`, () => bake(B * 3.3, q / B, (g) => {
    const u = B, W = 1.95 * u;
    g.save(); g.rotate(angle);
    flat(g, R(0, -u * 1.42, W + u * 0.62, u * 2.84, u * 0.3), '#a8673a', 6);
    flat(g, R(0, -u * 1.32, W + u * 0.52, u * 2.64, u * 0.24), '#dca268');
    flat(g, R(W - u * 0.2, -u * 1.04, u * 0.84, u * 2.08, u * 0.16), '#4f2f3a');
    g.restore();
    flat(g, R(-W, -W + u * 0.22, W * 2, W * 2, u * 0.4), '#a8673a', 8);
    const top = R(-W, -W, W * 2, W * 2, u * 0.4);
    flat(g, top, '#d99a5b');
    const shade = g.createLinearGradient(0, -W, 0, W); shade.addColorStop(0, 'rgba(255,250,215,.3)'); shade.addColorStop(0.5, 'rgba(255,250,215,0)'); shade.addColorStop(1, 'rgba(110,20,40,.16)');
    flat(g, top, shade);
    for (const s of [-1, 1]) flat(g, R(-W + u * 0.18, s < 0 ? -W + u * 0.18 : u * 0.06, W * 2 - u * 0.36, W - u * 0.24, u * 0.2), '#e8b27466', 1);
    flat(g, R(-u * 0.34, -W, u * 0.68, W * 2), '#ffe2b3', 1);
    flat(g, E(0, 0, u * 1.16), CREAM, 4);
  })), sc);
  if (label) { ctx.save(); ctx.rotate(-0.6); boxKey(ctx, r); ctx.restore(); }
}

// ---- the table, the cards and the groove: draw once into an offscreen canvas ----
export function table(ctx, W, H, u) {   // u: device pixels in a CSS one
  ctx.save();
  ctx.fillStyle = '#b57333'; ctx.fillRect(0, 0, W, H);
  const k = scaleOf(ctx) / u;   // ctx units to CSS pixels
  ['#ce8936', '#e6a941', '#f4c76d', '#ffdf9a'].forEach((col, i) => {
    ctx.shadowColor = '#431e217d'; ctx.shadowBlur = 20 / 2 * u; ctx.shadowOffsetY = 6.75 * u * Math.min(1, k * W / 390 + 0.5);
    ctx.fillStyle = col; ctx.fill(E(W / 2, H * 0.476, W * (396 - i * 41) / 390, H * (496 - i * 67) / 844));
  });
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = grain(ctx); ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
// a cream card with some thickness, over its shadow; r: the corner's radius
export function card(ctx, x, y, w, h, r) {
  const q = Math.min(1.5, r / 28), top = R(x, y, w, h, r);
  ctx.save();
  flat(ctx, R(x, y + 5 * q, w, h, r), '#d2b380', 9 * q);
  flat(ctx, top, CREAM, 4 * q);
  ctx.fillStyle = grain(ctx); ctx.fill(top);
  ctx.restore();
}
// the way cut into the card. points: [[x, y] | {x, y}, ...], dense enough to look smooth; r: a ball's radius
export function groove(ctx, points, r) {
  const pts = points.map((p) => (Array.isArray(p) ? p : [p.x, p.y])), way = new Path2D(), u = r / B;
  for (const p of pts) way.lineTo(p[0], p[1]);
  ctx.save(); ctx.lineJoin = ctx.lineCap = 'round';
  for (const [y, col, w] of [[2, '#fff', 47], [0, '#b79369', 46], [1, '#574453', 44], [4, '#725b60', 39]]) { ctx.save(); ctx.translate(0, y * u); flat(ctx, way, col, 0, w * u); ctx.restore(); }
  ctx.save(); ctx.translate(0, 4 * u); ctx.strokeStyle = grain(ctx); ctx.lineWidth = 39 * u; ctx.stroke(way); ctx.restore();
  // the dots, evenly along the way
  const step = 22.9 * u;
  let left = step * 0.4;
  ctx.fillStyle = '#ffdcb477';
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay);
    for (; left <= l; left += step) ctx.fill(E(ax + (bx - ax) * left / l, ay + (by - ay) * left / l, 2.2 * u));
    left -= l;
  }
  ctx.restore();
}
