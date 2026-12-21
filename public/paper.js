// Cut paper: the sheets everything in the game is made of, the bubbles with their sea creatures, the sea floor, the name.
// Everything is in device pixels (u: device pixels in a CSS one); the light comes from above, so a sheet's shadow
// lies below it.
export const TAU = Math.PI * 2;
export const CREAM = '#fff8ea';
const SH = '6,24,48';   // the shadows: a deep blue, not black
const GROUND = ['#2f7f9f', '#256d90', '#1c597d', '#154768'];   // the backdrop's sheets from the middle out

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}
// a small random source: the same shapes every time
const seeded = (s) => () => ((s = (s * 16807 + 11) % 2147483647) / 2147483647);

// the grain of the paper: specks and short fibres, one tile for all, laid at the screen's scale u
let weave = null;
export function grain(ctx, u) {
  if (!weave) {
    weave = canvas(256, 256);
    const x = weave.getContext('2d'), R = seeded(5);
    for (let i = 0; i < 6500; i++) { x.fillStyle = R() < 0.5 ? `rgba(60,40,20,${R() * 0.08})` : `rgba(255,255,255,${R() * 0.17})`; x.fillRect(R() * 256, R() * 256, 1 + R() * 1.6, 1 + R()); }
    x.lineWidth = 0.8;
    for (let i = 0; i < 80; i++) { x.strokeStyle = R() < 0.5 ? 'rgba(60,40,20,.05)' : 'rgba(255,255,255,.13)'; const a = R() * 256, b = R() * 256; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + 6, b + 4, a + R() * 16 - 4, b + R() * 14 - 7); x.stroke(); }
  }
  const p = ctx.createPattern(weave, 'repeat');
  p.setTransform(new DOMMatrix([u / 2, 0, 0, u / 2, 0, 0]));
  return p;
}

// one sheet: a soft shadow and a tight one (z: how high it lies), the colour, the grain, the lit cut edge
export function sheet(ctx, P, color, z, u, { rule = 'nonzero', edge = 0.5, a = 0.3 } = {}) {
  ctx.save();
  ctx.fillStyle = color;
  if (z) for (const [blur, y, k] of [[z * 2.4, z, a], [z * 0.5, z * 0.3, a * 0.9]]) {
    ctx.shadowColor = `rgba(${SH},${k})`; ctx.shadowBlur = blur; ctx.shadowOffsetY = y; ctx.shadowOffsetX = y * 0.25;
    ctx.fill(P, rule);
  }
  ctx.shadowColor = 'transparent';
  ctx.fill(P, rule);
  ctx.fillStyle = grain(ctx, u); ctx.fill(P, rule);
  ctx.clip(P, rule);
  ctx.lineWidth = 1.6 * u;
  ctx.translate(0, -0.7 * u); ctx.strokeStyle = 'rgba(40,20,20,.16)'; ctx.stroke(P);
  ctx.translate(0.2 * u, 1.6 * u); ctx.strokeStyle = `rgba(255,255,255,${edge})`; ctx.stroke(P);
  ctx.restore();
}
export const circle = (x, y, r) => { const p = new Path2D(); p.arc(x, y, r, 0, TAU); return p; };
// roundRect is missing before Safari 16: the same shape by arcs
export function round(x, y, w, h, r) {
  const p = new Path2D(), q = Math.max(0, Math.min(r, w / 2, h / 2));
  p.moveTo(x + q, y); p.arcTo(x + w, y, x + w, y + h, q); p.arcTo(x + w, y + h, x, y + h, q);
  p.arcTo(x, y + h, x, y, q); p.arcTo(x, y, x + w, y, q); p.closePath();
  return p;
}
// a star of n points, the outer radius r, the inner r * k
export function star(x, y, r, n = 5, k = 0.46, turn = 0) {
  const p = new Path2D();
  for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + turn + i * Math.PI / n, q = i % 2 ? r * k : r; p.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  p.closePath();
  return p;
}

// ---- the bubbles ----
// a colour's papers: the sheet, the pale rim, the deep middle. In the order of the rules' colours (core.js)
export const PAPERS = [
  ['#e2483d', '#f9a79b', '#b52f2a'],   // red: a crab
  ['#f7bd2b', '#fde59a', '#d6930c'],   // yellow: a fish
  ['#3f9f5c', '#a5dba6', '#27733f'],   // green: a turtle
  ['#3a6fd0', '#a3c6f5', '#274e9f'],   // blue: a whale
  ['#8055c0', '#cfb3ee', '#5b3798'],   // purple: an octopus
  ['#f0823a', '#fcc79b', '#c65c18'],   // orange: a starfish
];
const STONE_P = ['#9a938c', '#c9c3ba', '#6d6761'], BOMB_P = ['#3a3d4c', '#767b90', '#23252f'];
const rgbOf = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const mix = (a, b, k) => { const B = rgbOf(b); return `rgb(${rgbOf(a).map((v, i) => Math.round(v + (B[i] - v) * k))})`; };
const el = (p, x, y, a, b, t = 0) => { const q = new Path2D(); q.ellipse(x, y, a, b, t, 0, TAU); p.addPath(q); };
// the creatures, a silhouette each, so a colour is known by its shape too: [shape, eyes] in units of the bubble's radius
const PETS = [
  () => { const p = new Path2D(); el(p, 0, 0.1, 0.36, 0.25); for (const s of [-1, 1]) { el(p, s * 0.42, -0.24, 0.17, 0.14, s * -0.7); el(p, s * 0.38, -0.04, 0.06, 0.17, s * 0.5); el(p, s * 0.38, 0.3, 0.05, 0.13, s * -0.9); el(p, s * 0.13, -0.18, 0.075, 0.12); } return [p, [[-0.13, -0.21], [0.13, -0.21]]]; },
  () => { const p = new Path2D(); el(p, -0.08, 0, 0.4, 0.27); p.addPath(new Path2D('M.2 0L.56-.27Q.44 0 .56 .27Z')); p.addPath(new Path2D('M-.22-.2Q0-.52 .16-.2Z')); return [p, [[-0.28, -0.05]]]; },
  () => { const p = new Path2D(); el(p, 0.04, 0, 0.36, 0.3); el(p, -0.45, 0, 0.16, 0.13); el(p, -0.2, -0.33, 0.12, 0.2, -0.6); el(p, -0.2, 0.33, 0.12, 0.2, 0.6); el(p, 0.32, -0.29, 0.09, 0.15, 0.7); el(p, 0.32, 0.29, 0.09, 0.15, -0.7); return [p, [[-0.48, -0.05], [-0.48, 0.05]]]; },
  () => [new Path2D('M-.52 .08C-.52-.38 .12-.38 .24 0Q.34 .08 .4-.12 .22-.2 .24-.38 .42-.36 .45-.22 .52-.36 .66-.34 .66-.16 .52-.1C.5 .34 .2 .36-.1 .36-.4 .36-.52 .26-.52 .08Z'), [[-0.32, 0.02]]],
  () => { const p = new Path2D(); el(p, 0, -0.18, 0.33, 0.34); for (const x of [-0.36, -0.13, 0.13, 0.36]) el(p, x, 0.24, 0.095, 0.27, -x * 0.9); return [p, [[-0.12, -0.14], [0.12, -0.14]]]; },
  () => { const p = new Path2D(); for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - TAU / 4; el(p, Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0.31, 0.135, a); } el(p, 0, 0, 0.22, 0.22); return [p, [[-0.09, -0.03], [0.09, -0.03]]]; },
];
const scaled = (P, r) => { const q = new Path2D(); q.addPath(P, new DOMMatrix([r, 0, 0, r, 0, 0])); return q; };
const wedge = (r, i, n) => { const p = new Path2D(), a = i / n * TAU - TAU / 4; p.moveTo(0, 0); p.arc(0, 0, r, a, a + TAU / n); p.closePath(); return p; };
// what shines on a bomb's fuse; drawn live over the bomb too (view.js)
export const FUSE = { x: 0.64, y: -0.6 };
export function fuseStar(ctx, r, u) { sheet(ctx, star(0, 0, r * 0.37, 8, 0.48), '#f7bd2b', 1.2 * u, u); ctx.fillStyle = '#e2483d'; ctx.fill(circle(0, 0, r * 0.13)); }

// one bubble centred at (0, 0), r in device pixels: rings of layered paper, its creature on the middle one
export function bubble(ctx, r, kind) {
  const u = r / 19.5, [main, pale, deep] = kind === 'stone' ? STONE_P : kind === 'bomb' ? BOMB_P : PAPERS[kind] || ['#fff8ea', '#fff8ea', '#5b3798'];
  sheet(ctx, circle(0, 0, r), mix(main, pale, 0.62), 3 * u, u, { a: 0.5 });
  if (kind === 'rainbow') {   // six wedges of the colours, a shell in the middle
    ['#e2483d', '#f0823a', '#f7bd2b', '#3f9f5c', '#3a6fd0', '#8055c0'].forEach((c, i, all) => { ctx.fillStyle = c; ctx.fill(wedge(r * 0.88, i, all.length)); });
    ctx.fillStyle = grain(ctx, u); ctx.fill(circle(0, 0, r * 0.88));
    const p = new Path2D();
    p.moveTo(-r * 0.14, r * 0.48);
    for (let i = 0; i <= 5; i++) { const a = -Math.PI + i * Math.PI / 5, x = Math.cos(a) * r * 0.52, y = Math.sin(a) * r * 0.5 + r * 0.05; if (!i) p.lineTo(x, y); else { const m = a - Math.PI / 10; p.quadraticCurveTo(Math.cos(m) * r * 0.7, Math.sin(m) * r * 0.68 + r * 0.05, x, y); } }
    p.lineTo(r * 0.14, r * 0.48); p.closePath();
    sheet(ctx, p, CREAM, 1.6 * u, u, { a: 0.5 });
    ctx.save(); ctx.strokeStyle = '#d99a86'; ctx.lineWidth = r * 0.055; ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 1; i < 5; i++) { const a = -Math.PI + i * Math.PI / 5; ctx.moveTo(Math.cos(a) * r * 0.1, r * 0.34); ctx.lineTo(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.4 + r * 0.05); }
    ctx.stroke(); ctx.restore();
    return;
  }
  sheet(ctx, circle(0, 0, r * 0.88), main, 0.8 * u, u, { edge: 0.4 });
  ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
  if (kind === 'stone') { ctx.strokeStyle = deep; ctx.lineWidth = r * 0.11; ctx.stroke(scaled(new Path2D('M-.1-.6L.1-.2-.16 .12 .08 .52M.1-.2L.42-.06'), r)); ctx.restore(); return; }
  sheet(ctx, circle(0, 0, r * 0.7), mix(main, deep, kind === 1 ? 0.28 : 0.42), 0.6 * u, u, { edge: 0.25 });
  if (kind === 'bomb') {
    ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = r * 0.12; ctx.stroke(scaled(new Path2D('M.28-.28Q.4-.6 .6-.58'), r)); ctx.restore();
    ctx.save(); ctx.translate(r * FUSE.x, r * FUSE.y); fuseStar(ctx, r, u); ctx.restore();
    return;
  }
  const [P, eyes] = PETS[kind](), Q = scaled(P, r * 1.08);
  ctx.shadowColor = `rgba(${SH},.5)`; ctx.shadowBlur = r * 0.16; ctx.shadowOffsetY = r * 0.08; ctx.fillStyle = CREAM; ctx.fill(Q);
  ctx.shadowColor = 'transparent'; ctx.fillStyle = grain(ctx, u); ctx.fill(Q);
  ctx.fillStyle = mix(main, deep, 0.9); for (const [x, y] of eyes) ctx.fill(circle(x * r, y * r, r * 0.055));
  ctx.restore();
}
// the same for a tiny picture: two flat rings
export function bubbleMini(ctx, r, kind) {
  const [main, pale] = kind === 'stone' ? STONE_P : kind === 'bomb' ? BOMB_P : PAPERS[kind] || [CREAM, '#d9c8ef'];
  ctx.fillStyle = mix(main, pale, 0.62); ctx.fill(circle(0, 0, r));
  ctx.fillStyle = main; ctx.fill(circle(0, 0, r * 0.78));
  if (kind === 'bomb') { ctx.fillStyle = '#f7bd2b'; ctx.fill(circle(r * 0.5, -r * 0.5, r * 0.36)); }
}

// ---- the sea floor ----
function weed(ctx, x, y, h, color, k, s, u) {
  const p = new Path2D(), L = [], R = [], mid = (t) => x + Math.sin(t * 5 + s * 2) * 9 * k;
  for (let i = 0; i <= 40; i++) { const t = i / 40, w = ((7 * (1 - t) + 1.5) + Math.abs(Math.sin(t * Math.PI * 7)) * 7 * (1 - t * 0.6)) * k; L.push([mid(t) - w, y - h * t]); R.push([mid(t) + w, y - h * t]); }
  for (const [a, b] of [...L, ...R.reverse()]) p.lineTo(a, b);
  p.closePath(); sheet(ctx, p, color, 3 * u, u);
}
// two dunes along the bottom, weeds at the sides, a starfish; k: device pixels in a pixel of a phone's screen
export function seaFloor(ctx, W, H, k, u) {
  const Y = (y) => H - (844 - y) * k;
  for (const [x, s] of [[42 * k, 1], [W - 46 * k, 2]]) weed(ctx, x, Y(830), (s === 1 ? 170 : 205) * k, '#2f8f83', k, s, u);
  for (const [x, s] of [[72 * k, 4], [W - 76 * k, 3]]) weed(ctx, x, Y(840), 112 * k, '#56b08c', k, s, u);
  for (const [y, color, a, w] of [[782, '#d9a566', 15, 0], [812, '#f0c887', -13, 1.4]]) {
    const p = new Path2D(), n = 60;
    p.moveTo(-9 * u, H + 9 * u);
    for (let i = -1; i <= n + 1; i++) { const x = i / n * W; p.lineTo(x, Y(y) + Math.sin(x / (62 * k) + w) * -a * 0.6 * k + Math.sin(x / (109 * k) + w) * a * 0.5 * k); }
    p.lineTo(W + 9 * u, H + 9 * u); p.closePath(); sheet(ctx, p, color, 5 * u, u);
  }
  sheet(ctx, star(W * 0.29, Y(824), 14 * k, 5, 0.55, 0.2), '#e98a6a', 2 * u, u);
}

// the backdrop: sheets with wavy holes, one behind another, the outer one the nearest
export function backdrop(ctx, W, H, u, tones = GROUND) {
  ctx.fillStyle = tones[0]; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = grain(ctx, u); ctx.fillRect(0, 0, W, H);
  const n = tones.length - 1, m = 60 * u;
  for (let i = 1; i <= n; i++) {
    const R = seeded(7 + (n - i + 1) * 13), a = R() * 6, b = R() * 6, P = new Path2D();
    const rx = (216 + i * 46) / 390 * W, ry = (238 + i * 62) / 844 * H;
    P.rect(-m, -m, W + m * 2, H + m * 2);
    const hole = new Path2D();
    for (let k = 0; k <= 160; k++) { const t = (k / 160) * TAU, q = 1 + 0.045 * Math.sin(3 * t + a) + 0.03 * Math.sin(5 * t + b); hole.lineTo(W / 2 + Math.cos(t) * rx * q, H * 0.5 + Math.sin(t) * ry * q); }
    hole.closePath(); P.addPath(hole);
    sheet(ctx, P, tones[i], 5 * u, u, { rule: 'evenodd', edge: 0.25, a: 0.32 });
  }
}

// the game's name: letters of coloured paper on one cream sheet, on a canvas of the name's size; size: CSS px
export const LETTERS = ['#e2483d', '#e59a14', '#3f9b76', '#7a58b8', '#2f86c0'];
export function nameCanvas(cv, text, size, family, u) {
  const ctx = cv.getContext('2d'), s = size * u, font = `900 ${s}px ${family}`, chars = [...text], pad = s * 0.27;
  ctx.font = font;
  const ws = chars.map((ch) => ctx.measureText(ch).width + s * 0.01), w = ws.reduce((a, b) => a + b, 0);
  cv.width = Math.ceil(w + pad * 2); cv.height = Math.ceil(s * 1.5);
  cv.style.width = cv.width / u + 'px'; cv.style.height = cv.height / u + 'px';
  ctx.font = font;
  const run = (c, f) => { let x = pad; chars.forEach((ch, i) => { c.save(); c.translate(x + ws[i] / 2, s * (i % 2 ? 1.05 : 1)); c.rotate(i % 2 ? 0.035 : -0.04); f(ch, -ws[i] / 2, i); c.restore(); x += ws[i]; }); };
  // the sheet on a canvas of its own: one shadow for the whole of it
  const under = canvas(cv.width, cv.height), low = under.getContext('2d');
  low.font = font; low.lineJoin = 'round'; low.lineWidth = s * 0.37; low.strokeStyle = low.fillStyle = CREAM;
  run(low, (ch, x) => { low.strokeText(ch, x, 0); low.fillText(ch, x, 0); });
  low.globalCompositeOperation = 'source-atop'; low.fillStyle = grain(low, u); low.fillRect(0, 0, cv.width, cv.height);
  ctx.save(); ctx.shadowColor = `rgba(${SH},.42)`; ctx.shadowBlur = s * 0.1; ctx.shadowOffsetY = s * 0.06; ctx.drawImage(under, 0, 0); ctx.restore();
  run(ctx, (ch, x, i) => {
    ctx.save(); ctx.shadowColor = `rgba(${SH},.45)`; ctx.shadowBlur = s * 0.04; ctx.shadowOffsetY = s * 0.035; ctx.fillStyle = LETTERS[i % LETTERS.length]; ctx.fillText(ch, x, 0); ctx.restore();
    ctx.fillStyle = grain(ctx, u); ctx.fillText(ch, x, 0);
  });
}
