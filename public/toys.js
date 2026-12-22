// Tin wind-up toys: the enamel balls of the body, the heads and the tails with the key, the cannon, the chest, the box
// the toy drives out of, the table and the groove.
// r is always the radius of one ball in the units of ctx (draw in device pixels, or scale ctx: the ball sprites look at
// its scale). Everything is centred at (0, 0) of ctx; the light comes from above on the left whatever way a thing faces,
// so a facing is given as `angle` (radians, 0 = right, PI / 2 = down), never by turning ctx.
export const TAU = Math.PI * 2;
export const COLORS = ['red', 'yellow', 'green', 'blue', 'purple'];   // the order of the rules' colours
export const BONUSES = ['slow', 'back', 'bomb', 'rainbow'];
export const TOYS = ['duck', 'dragon'];
export const MOODS = ['calm', 'surprised', 'danger', 'eat', 'alone'];

// light, main, deep, the darkest edge, the sign on it
export const ENAMEL = {
  red: ['#ff9a80', '#ee2f33', '#a80f28', '#6d0620', '#fff6e2'],
  yellow: ['#fff7a6', '#ffd51f', '#f5a200', '#a85c00', '#7a2b12'],
  green: ['#b9f27c', '#2fb344', '#0c7a3c', '#054a2c', '#fff6e2'],
  blue: ['#9be4ff', '#1f8df0', '#0b4fb8', '#062c78', '#fff6e2'],
  purple: ['#dba4ff', '#8436cf', '#4f1690', '#2d0a5c', '#fff6e2'],
};
const BRASS = ['#fff2b8', '#f2bd4a', '#b87318', '#6e3d0c'];
const INK = '#2b1420', CREAM = '#fff6e2', SH = '52,20,24';

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const seeded = (s) => () => ((s = (s * 16807 + 11) % 2147483647) / 2147483647);
const circle = (x, y, r) => { const p = new Path2D(); p.arc(x, y, r, 0, TAU); return p; };
const oval = (x, y, a, b, t = 0) => { const p = new Path2D(); p.ellipse(x, y, a, b, t, 0, TAU); return p; };
function round(x, y, w, h, r) {
  const p = new Path2D(), q = Math.max(0, Math.min(r, w / 2, h / 2));
  p.moveTo(x + q, y); p.arcTo(x + w, y, x + w, y + h, q); p.arcTo(x + w, y + h, x, y + h, q);
  p.arcTo(x, y + h, x, y, q); p.arcTo(x, y, x + w, y, q); p.closePath();
  return p;
}
function poly(pts, soft = 0) {   // a closed polygon, its corners rounded by `soft`
  const p = new Path2D(), n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (!soft) { pts.forEach(([x, y]) => p.lineTo(x, y)); p.closePath(); return p; }
  p.moveTo(...mid(pts[n - 1], pts[0]));
  pts.forEach((c, i) => { p.arcTo(c[0], c[1], ...mid(c, pts[(i + 1) % n]), soft); });
  p.closePath();
  return p;
}
const starPts = (r, n = 5, k = 0.5, turn = 0) => Array.from({ length: n * 2 }, (_, i) => { const a = -TAU / 4 + turn + i * Math.PI / n, q = i % 2 ? r * k : r; return [Math.cos(a) * q, Math.sin(a) * q]; });
const stops = (g, list) => { list.forEach(([at, c]) => g.addColorStop(at, c)); return g; };
// enamel on a bulging form: the light spot at (lx, ly) from its centre
const bulge = (ctx, x, y, R, pal, lx = -0.36, ly = -0.42) => stops(ctx.createRadialGradient(x + lx * R, y + ly * R, 0, x + lx * R * 0.3, y + ly * R * 0.3, R * 1.12), [[0, pal[0]], [0.46, pal[1]], [0.86, pal[2]], [1, pal[3]]]);
const brass = (ctx, x0, y0, x1, y1) => stops(ctx.createLinearGradient(x0, y0, x1, y1), [[0, BRASS[0]], [0.32, BRASS[1]], [0.6, BRASS[2]], [0.8, BRASS[1]], [1, BRASS[3]]]);
function shadow(ctx, P, blur, y, a = 0.4, x = y * 0.45) {   // offsets are in device pixels: they fall the same way however ctx is turned
  ctx.save(); ctx.shadowColor = `rgba(${SH},${a})`; ctx.shadowBlur = blur; ctx.shadowOffsetX = x; ctx.shadowOffsetY = y;
  ctx.fillStyle = `rgb(${SH})`; ctx.fill(P); ctx.restore();
}
const scaleOf = (ctx) => { const m = ctx.getTransform(); return Math.hypot(m.a, m.b) || 1; };
function rivet(ctx, x, y, q) {
  ctx.fillStyle = BRASS[3]; ctx.fill(circle(x + q * 0.14, y + q * 0.2, q * 1.12));
  ctx.fillStyle = BRASS[1]; ctx.fill(circle(x, y, q));
  ctx.fillStyle = BRASS[0]; ctx.fill(circle(x - q * 0.28, y - q * 0.3, q * 0.42));
}

// ---- the balls ----
// a colour's sign, in units of the ball's radius: known by its shape alone
const SIGNS = {
  red: () => circle(0, 0, 0.42),
  yellow: () => poly(starPts(0.62, 5, 0.5), 0.05),
  green: () => poly([[0, -0.6], [0.58, 0.42], [-0.58, 0.42]], 0.12),
  blue: () => poly([[0, -0.6], [0.5, 0], [0, 0.6], [-0.5, 0]], 0.08),
  purple: () => { const p = new Path2D(); for (const t of [0, 1]) { const q = round(-0.56, -0.19, 1.12, 0.38, 0.12); p.addPath(q, new DOMMatrix().rotate(45 + t * 90)); } return p; },
};
const sprites = new Map();
export const cache = { drops: 0, get size() { return sprites.size; }, clear() { sprites.clear(); } };   // (drops — how often it overflowed: must stay 0)
function sprite(key, size, paint) {   // a square of `size` device pixels, painted once with (0, 0) in its middle
  let c = sprites.get(key);
  if (!c) {
    if (sprites.size > 160) { sprites.clear(); cache.drops++; }
    c = canvas(size, size);
    const x = c.getContext('2d');
    x.translate(c.width / 2, c.height / 2); paint(x);
    sprites.set(key, c);
  }
  return c;
}
const IN = 0.86;   // the enamel inside the brass rim

function paintBody(x, R, color) {
  shadow(x, circle(0, 0, R * 0.96), R * 0.3, R * 0.16, 0.55);
  x.fillStyle = BRASS[3]; x.fill(circle(0, 0, R));
  x.fillStyle = brass(x, -R * 0.7, -R * 0.7, R * 0.7, R * 0.7); x.fill(circle(0, 0, R * 0.975));
  x.fillStyle = 'rgba(60,20,10,.75)'; x.fill(circle(0, 0, R * (IN + 0.02)));
  if (color === 'rainbow') {
    const q = COLORS.length;
    x.save(); x.clip(circle(0, 0, R * IN));
    COLORS.forEach((c, i) => { const a = i / q * TAU - TAU / 4; x.fillStyle = ENAMEL[c][1]; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R, a, a + TAU / q + 0.02); x.fill(); });
    x.fillStyle = stops(x.createRadialGradient(-R * 0.3, -R * 0.36, 0, -R * 0.1, -R * 0.1, R), [[0, 'rgba(255,255,255,.5)'], [0.45, 'rgba(255,255,255,0)'], [0.75, 'rgba(50,0,40,.12)'], [1, 'rgba(50,0,40,.6)']]);
    x.fillRect(-R, -R, R * 2, R * 2); x.restore();
  } else { x.fillStyle = bulge(x, 0, 0, R * IN, ENAMEL[color]); x.fill(circle(0, 0, R * IN)); }
}
function paintRim(x, R) {   // the notches of the brass rim
  x.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6, c = Math.cos(a), s = Math.sin(a);
    x.strokeStyle = BRASS[3]; x.lineWidth = R * 0.1; x.beginPath(); x.moveTo(c * R * 0.9, s * R * 0.9); x.lineTo(c * R * 0.95, s * R * 0.95); x.stroke();
  }
}
function paintGloss(x, R) {
  x.save(); x.clip(circle(0, 0, R * IN));
  // the light the table throws back from below
  x.lineCap = 'round'; x.strokeStyle = 'rgba(255,232,190,.17)'; for (const w of [0.15, 0.08]) { x.lineWidth = R * w; x.beginPath(); x.arc(0, 0, R * 0.75, 0.45, 1.35); x.stroke(); }
  x.restore();
  x.fillStyle = stops(x.createLinearGradient(0, -R * 0.78, 0, -R * 0.2), [[0, 'rgba(255,255,255,.88)'], [1, 'rgba(255,255,255,.04)']]);
  x.fill(oval(-R * 0.2, -R * 0.5, R * 0.46, R * 0.22, -0.4));
}
function paintSign(x, R, color, dark) {
  const P = new Path2D(); P.addPath(SIGNS[color](), new DOMMatrix([R, 0, 0, R, 0, 0]));
  const c = ENAMEL[color];
  x.lineJoin = 'round'; x.lineWidth = R * 0.12; x.strokeStyle = c[3]; x.globalAlpha = dark ? 0.35 : 0.5; x.translate(0, R * 0.03); x.stroke(P); x.translate(0, -R * 0.03); x.globalAlpha = 1;
  x.fillStyle = c[4]; x.fill(P);
}
// what a bonus does, on a cream enamel badge
const ICONS = {
  slow(x, R) {   // a clock
    x.strokeStyle = INK; x.lineWidth = R * 0.13; x.lineCap = x.lineJoin = 'round';
    x.stroke(circle(0, 0, R * 0.44)); x.beginPath(); x.moveTo(0, -R * 0.25); x.lineTo(0, 0.02 * R); x.lineTo(R * 0.19, R * 0.12); x.stroke();
  },
  back(x, R) {   // two arrows back
    x.fillStyle = '#c8152c';
    for (const d of [-0.4, 0.06]) x.fill(poly([[d * R - R * 0.09, 0], [d * R + R * 0.4, -R * 0.42], [d * R + R * 0.4, R * 0.42]], R * 0.05));
  },
  bomb(x, R) {
    x.strokeStyle = '#9c5200'; x.lineWidth = R * 0.12; x.lineCap = 'round';
    x.beginPath(); x.moveTo(R * 0.18, -R * 0.2); x.quadraticCurveTo(R * 0.24, -R * 0.5, R * 0.42, -R * 0.4); x.stroke();
    x.fillStyle = INK; x.fill(circle(-R * 0.06, R * 0.12, R * 0.39));
    x.fillStyle = '#fff'; x.fill(oval(-R * 0.19, 0, R * 0.1, R * 0.07, -0.6));
    x.translate(R * 0.42, -R * 0.36); x.fillStyle = '#ff5a1f'; x.fill(poly(starPts(R * 0.25, 6, 0.45)));
  },
};
function paintBadge(x, R, bonus, color) {
  if (bonus === 'rainbow') { x.fillStyle = CREAM; x.strokeStyle = 'rgba(60,10,40,.6)'; x.lineWidth = R * 0.1; x.lineJoin = 'round'; const P = poly(starPts(R * 0.56, 5, 0.52), R * 0.05); x.stroke(P); x.fill(P); return; }
  x.fillStyle = ENAMEL[color] ? ENAMEL[color][3] : INK; x.fill(circle(0, R * 0.03, R * 0.72));
  x.fillStyle = CREAM; x.fill(circle(0, 0, R * 0.67));
  ICONS[bonus](x, R * 0.95);
}
// one ball. color: 0..4, a name or 'rainbow'; roll: how far it has rolled, in radians (the way / r), towards `dir`;
// bonus: 'slow' | 'back' | 'bomb' | 'rainbow'
// zoom: how much ctx is scaled for a moment (a ball swelling, a trail): the sprites of the plain size are stretched,
// not painted anew for every size
export function ball(ctx, r, color, { roll = 0, dir = 0, bonus = null, zoom = 1 } = {}) {
  const k = scaleOf(ctx) / zoom, R = Math.max(2, Math.round(r * k * 2) / 2), name = typeof color === 'number' ? COLORS[color] : color;
  const S = Math.ceil(R * 1.5) * 2, put = (c) => ctx.drawImage(c, -c.width / 2 / k, -c.height / 2 / k, c.width / k, c.height / k);
  const base = bonus === 'rainbow' ? 'rainbow' : name, c = Math.cos(dir), d = Math.sin(dir), swing = Math.sin(roll);
  put(sprite(`body${base}${R}`, S, (x) => paintBody(x, R, base)));
  // the rolling: the notches of the rim go round, a soft light runs over the enamel from the front to the back
  ctx.save(); ctx.rotate(roll % TAU); put(sprite(`rim${R}`, Math.ceil(R) * 2 + 2, (x) => paintRim(x, R))); ctx.restore();
  const light = sprite(`light${R}`, Math.ceil(R * 0.5) * 2, (x) => { x.fillStyle = stops(x.createRadialGradient(0, 0, 0, 0, 0, R * 0.5), [[0, 'rgba(255,255,255,.6)'], [1, 'rgba(255,255,255,0)']]); x.fillRect(-R, -R, R * 2, R * 2); });
  const over = Math.cos(roll) < 0 ? -1 : 1, far = -swing * over * r * 0.46, a = ctx.globalAlpha;
  ctx.globalAlpha = a * Math.abs(Math.cos(roll)); ctx.save(); ctx.translate(c * far, d * far); put(light); ctx.restore(); ctx.globalAlpha = a;
  // the sign never leaves the middle, it only rocks: a colour is known at any moment
  ctx.save(); ctx.translate(c * swing * r * 0.06, d * swing * r * 0.06); ctx.rotate(swing * 0.15);
  if (bonus || name === 'rainbow') put(sprite(`badge${bonus}${name}${R}`, Math.ceil(R * 0.8) * 2, (x) => paintBadge(x, R, bonus || 'rainbow', name)));
  else put(sprite(`sign${name}${R}`, Math.ceil(R * 0.75) * 2, (x) => paintSign(x, R, name, name === 'yellow')));
  ctx.restore();
  put(sprite(`gloss${R}`, Math.ceil(R * 0.9) * 2, (x) => paintGloss(x, R)));
}

// ---- the heads ----
const SKIN = {
  duck: ['#fff7a8', '#ffd21c', '#f59a06', '#b35c00'],
  dragon: ['#c2ffd2', '#1fd0a0', '#0a9a8c', '#065260'],
};
const BILL = ['#ffd08a', '#ff8a1c', '#e04e08', '#8f2604'], CORAL = ['#ffb39a', '#ff4f4a', '#c81c3c', '#7a0c2c'];
const GOLD = ['#fff6c0', '#ffce3a', '#dd8a10', '#8a4a08'];

// how a thing that looks towards `angle` stands: turned, and mirrored when it looks left, so it is never upside down.
// flip: 1 or -1 to choose the side (a head on a vertical run: keep the last one), in between while turning over
export function facing(angle, flip) {
  const f = flip === undefined ? (Math.cos(angle) < -1e-6 ? -1 : 1) : flip, m = f < 0 ? -1 : 1;
  return { flip: f, turn: m > 0 ? Math.atan2(Math.sin(angle), Math.cos(angle)) : Math.atan2(-Math.sin(angle), -Math.cos(angle)) };
}
function stand(ctx, angle, flip) {   // -> the light's direction inside
  const f = facing(angle, flip), w = Math.abs(f.flip) < 0.12 ? 0.12 * (f.flip < 0 ? -1 : 1) : f.flip;
  ctx.rotate(f.turn); ctx.scale(w, 1);
  const c = Math.cos(-f.turn), s = Math.sin(-f.turn), lx = -0.36, ly = -0.42;
  return [(lx * c - ly * s) * (f.flip < 0 ? -1 : 1), lx * s + ly * c];
}
const part = (ctx, P, x, y, R, pal, L, line = 0.05) => {   // one pressed tin part: enamel, a dark seam round it
  ctx.lineJoin = 'round'; ctx.lineWidth = line * 2; ctx.strokeStyle = pal[3]; ctx.stroke(P);
  ctx.fillStyle = bulge(ctx, x, y, R, pal, L[0], L[1]); ctx.fill(P);
};

// an eye; open 0..1, lid: how much the upper lid hangs, slant: the brow's side
function eye(ctx, x, y, R, { open, pupil, look, slant = 0, lid = 0, low = 0, skin, glad, L, wet }) {
  ctx.save(); ctx.translate(x, y);
  if (glad || open < 0.12) {   // shut: a happy arc, or a blink's line
    ctx.strokeStyle = INK; ctx.lineWidth = R * 0.24; ctx.lineCap = 'round'; ctx.beginPath();
    if (glad) ctx.arc(0, R * 0.42, R * 0.72, Math.PI * 1.1, Math.PI * 1.9); else ctx.arc(0, -R * 0.35, R * 0.8, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke(); ctx.restore(); return;
  }
  const W = oval(0, 0, R * 0.93, R);
  ctx.fillStyle = skin[3]; ctx.fill(oval(R * 0.02, R * 0.04, R * 1.06, R * 1.12));
  ctx.fillStyle = stops(ctx.createLinearGradient(0, -R, 0, R), [[0, '#dfe6f2'], [0.35, '#ffffff'], [1, '#ffffff']]); ctx.fill(W);
  ctx.save(); ctx.clip(W);
  const px = clamp(look[0], -1, 1) * R * (0.86 - pupil) * 0.8, py = clamp(look[1], -1, 1) * R * (0.9 - pupil) * 0.8;
  ctx.fillStyle = INK; ctx.fill(oval(px, py, R * pupil * 0.94, R * pupil));
  ctx.fillStyle = stops(ctx.createLinearGradient(0, py, 0, py + R * pupil), [[0, 'rgba(120,60,40,0)'], [1, 'rgba(190,96,52,.95)']]); ctx.fill(oval(px, py + R * pupil * 0.1, R * pupil * 0.74, R * pupil * 0.78));
  ctx.fillStyle = '#fff'; ctx.fill(circle(px + L[0] * R * pupil * 0.95, py + L[1] * R * pupil * 0.95, R * pupil * 0.34)); ctx.fill(circle(px - L[0] * R * pupil * 1.1, py - L[1] * R * pupil * 0.9, R * pupil * 0.15));
  if (wet) { ctx.fillStyle = 'rgba(120,205,255,.75)'; ctx.fill(oval(0, R * 1.02, R * 0.95, R * 0.36)); }
  const down = 1 - open * (1 - lid);
  if (down > 0.02) {   // the upper lid, slanting with the mood
    ctx.rotate(slant); const y0 = -R * 1.5, y1 = -R + down * R * 1.7;
    ctx.fillStyle = skin[3]; ctx.fillRect(-R * 2, y0, R * 4, y1 - y0 + R * 0.13);
    ctx.fillStyle = skin[1]; ctx.fillRect(-R * 2, y0, R * 4, y1 - y0); ctx.rotate(-slant);
  }
  if (low) { ctx.fillStyle = skin[3]; ctx.fill(oval(0, R * (1.62 - low), R * 1.3, R * 0.74)); ctx.fillStyle = skin[1]; ctx.fill(oval(0, R * (1.72 - low), R * 1.3, R * 0.74)); }
  ctx.restore(); ctx.restore();
}
const brow = (ctx, x, y, w, tilt, color, q = 0.1) => { ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.strokeStyle = color; ctx.lineWidth = q; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-w, w * 0.18); ctx.quadraticCurveTo(0, -w * 0.4, w, w * 0.18); ctx.stroke(); ctx.restore(); };

// the face of each mood: pupil size, lid, brows, mouth
const FACE = {
  calm: { pupil: 0.66, lid: 0, slant: 0, brow: 0, up: 0, jaw: 0.2, look: [0.45, 0.02], low: 0.1 },
  surprised: { pupil: 0.36, lid: 0, slant: 0, brow: -0.1, up: 0.16, jaw: 0.75, look: [0.45, -0.1], big: 1.16 },
  danger: { pupil: 0.55, lid: 0.27, slant: 0.34, brow: 0.42, up: -0.04, jaw: 0.42, look: [0.85, 0.2], low: 0.16 },
  eat: { pupil: 0.6, lid: 0, slant: 0, brow: 0, up: 0.08, jaw: 0.5, look: [0.5, 0], glad: true },
  alone: { pupil: 0.68, lid: 0.12, slant: -0.34, brow: -0.5, up: 0.06, jaw: 0.02, look: [-0.6, 0.25], wet: true },
};

function collar(ctx, L) {   // the brass ring the head is set in, the body's side
  ctx.fillStyle = BRASS[3]; ctx.fill(oval(-0.8, 0.1, 0.36, 0.83, -0.08));
  ctx.fillStyle = brass(ctx, -0.8 + L[0], 0.1 + L[1] * 1.6, -0.8 - L[0], 0.1 - L[1] * 1.6); ctx.fill(oval(-0.8, 0.1, 0.32, 0.79, -0.08));
  for (const [x, y] of [[-1.0, -0.36], [-1.05, 0.12], [-0.96, 0.58]]) rivet(ctx, x, y, 0.065);
}
const shine = (ctx, x, y, a, b, t, k = 0.8) => { ctx.fillStyle = `rgba(255,255,255,${k})`; ctx.fill(oval(x, y, a, b, t)); };

function duck(ctx, F, L, t, jaw, blink, look) {
  const S = SKIN.duck, lift = F === FACE.surprised ? 0.22 : F === FACE.alone ? -0.3 : Math.sin(t * 5) * 0.05, big = F.big || 1;
  // the tuft: three curls that answer the mood
  for (const [a, l] of [[-0.62, 0.52], [-0.05, 0.66], [0.42, 0.44]]) {
    ctx.save(); ctx.translate(-0.12 + a * 0.12, -0.86); ctx.rotate(a - 0.25 + (a - 0.1) * lift * 1.4 - (lift < 0 ? 0.5 : 0));
    const h = l * (1 + lift * 0.6), P = new Path2D(); P.moveTo(-0.14, 0.12); P.bezierCurveTo(-0.24, -h * 0.55, -0.1, -h, 0.16, -h); P.bezierCurveTo(0.05, -h * 0.7, 0.18, -h * 0.35, 0.15, 0.12); P.closePath();
    part(ctx, P, 0, -h * 0.4, 0.5, S, L, 0.045); ctx.restore();
  }
  const skull = new Path2D('M-.95 .12C-1 -.62-.52-1.02 .02-1.02C.62-1.02 .98-.6 .98-.06C.98 .56 .56 .98-.04 .98C-.6 .98-.92 .62-.95 .12Z');
  part(ctx, skull, 0, 0, 1.12, S, L);
  ctx.save(); ctx.clip(skull);
  ctx.strokeStyle = 'rgba(179,92,0,.45)'; ctx.lineWidth = 0.035; ctx.beginPath(); ctx.ellipse(-0.36, 0, 0.3, 1.05, 0, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();   // the seam of the two halves
  ctx.strokeStyle = 'rgba(255,255,220,.5)'; ctx.lineWidth = 0.025; ctx.translate(0.035, 0); ctx.stroke(); ctx.restore();
  rivet(ctx, -0.62, -0.42, 0.06); rivet(ctx, -0.6, 0.52, 0.06);
  // the far eye looks out from behind the bill
  const e = { pupil: F.pupil, lid: F.lid, slant: F.slant, low: F.low, look, open: 1 - blink, skin: S, glad: F.glad, L, wet: F.wet };
  gloss(ctx, L);
  eye(ctx, F.glad ? 0.68 : 0.72, -0.4, (F.glad ? 0.25 : 0.31) * big, { ...e, slant: -F.slant });
  // the bill
  const hinge = [0.42, 0.3], open = jaw * 0.62;
  ctx.save(); ctx.translate(...hinge); ctx.rotate(F === FACE.alone ? 0.1 : open);
  const lower = new Path2D('M-.05-.08C.3-.04 .7 0 1.02-.06C1.14 .06 1 .24 .72 .3C.4 .37 .04 .32-.05-.08Z');
  part(ctx, lower, 0.45, 0.1, 0.62, BILL, L); ctx.restore();
  if (open > 0.05) {
    const c = Math.cos(open), s = Math.sin(open), at = (x, y) => [hinge[0] + x * c - y * s, hinge[1] + x * s + y * c];
    const M = new Path2D(); M.moveTo(hinge[0] - 0.04, hinge[1] - 0.1); M.lineTo(hinge[0] + 0.98, hinge[1] - 0.14); M.lineTo(...at(0.93, 0)); M.quadraticCurveTo(...at(0.4, 0.14), ...at(-0.02, 0.02)); M.closePath();
    ctx.fillStyle = '#6b0a22'; ctx.fill(M); ctx.save(); ctx.clip(M);
    ctx.fillStyle = '#ff6f7d'; ctx.fill(oval(...at(0.45, 0.06), 0.42, 0.17, open)); ctx.restore();
  }
  const puff = F.glad ? 0.05 : 0, up = open * 0.22;
  ctx.save(); ctx.translate(0.4, 0.2); ctx.rotate(F === FACE.alone ? 0.16 : -up);
  const upper = new Path2D('M-.12 .06C-.1-.2 .16-.36 .4-.32C.62-.28 .74-.16 1.02-.2C1.24-.22 1.32-.02 1.2 .1C1.04 .24 .62 .2 .36 .22C.12 .24-.08 .24-.12 .06Z');
  part(ctx, upper, 0.42, 0, 0.78, BILL, L);
  ctx.fillStyle = BILL[3]; ctx.fill(oval(0.62, -0.13, 0.075, 0.04, 0.25));
  ctx.save(); ctx.clip(upper); shine(ctx, 0.3, -0.2, 0.2, 0.06, -0.12, 0.7); shine(ctx, 1.0, -0.1, 0.12, 0.045, -0.1, 0.6); ctx.restore();
  if (F !== FACE.alone && F !== FACE.surprised) { ctx.strokeStyle = BILL[3]; ctx.lineWidth = 0.06; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(-0.1, 0.02, 0.14, Math.PI * 0.55, Math.PI * 1.2); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = stops(ctx.createRadialGradient(0.08, 0.5, 0, 0.08, 0.5, 0.3 + puff), [[0, 'rgba(255,84,60,.75)'], [0.55, 'rgba(255,96,50,.5)'], [1, 'rgba(255,110,40,0)']]); ctx.fill(circle(0.08, 0.5, 0.32 + puff));
  eye(ctx, F.glad ? 0.06 : 0.12, -0.36, (F.glad ? 0.38 : 0.42) * big, e);
  if ((F.brow || F.up) && !F.glad) { brow(ctx, 0.1, -0.9 - F.up * 0.6, 0.27, F.brow, S[3], 0.1); brow(ctx, 0.76, -0.84 - F.up * 0.6, 0.18, -F.brow, S[3], 0.09); }
}
function gloss(ctx, L, k = 1) {   // the window's light on the crown
  const a = Math.atan2(L[1], L[0]), d = 0.8 * k; ctx.save(); ctx.translate(Math.cos(a) * d - 0.02, Math.sin(a) * d); ctx.rotate(a + TAU / 4); shine(ctx, 0, 0, 0.27, 0.085, 0, 0.75); shine(ctx, 0.38, 0.09, 0.06, 0.05, 0, 0.75); ctx.restore();
}

function dragon(ctx, F, L, t, jaw, blink, look) {
  const S = SKIN.dragon, big = F.big || 1, sway = Math.sin(t * 5) * 0.06, droop = F === FACE.alone ? 0.7 : F === FACE.surprised ? -0.35 : 0;
  // the crest
  for (const [x, y, a, l] of [[-0.86, -0.42, -1.0, 0.42], [-0.6, -0.76, -0.66, 0.52], [-0.24, -0.96, -0.3, 0.56]]) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a + sway - (droop > 0 ? 0.35 : 0)); part(ctx, poly([[-0.24, 0.14], [-0.06, -l], [0.24, 0.14]], 0.07), 0, -0.1, 0.5, CORAL, L, 0.045); ctx.restore();
  }
  // the far horn
  const horn = new Path2D('M-.17 .08C-.2-.24-.24-.5-.42-.72C-.02-.66 .22-.3 .19 .08C.14 .22-.12 .22-.17 .08Z');
  ctx.save(); ctx.translate(0.5, -0.8); ctx.scale(0.8, 0.8); part(ctx, horn, -0.05, -0.2, 0.55, GOLD, L); ctx.restore();
  // the jaw under the snout
  const hinge = [0.1, 0.42], open = jaw * 0.6;
  ctx.save(); ctx.translate(...hinge); ctx.rotate(open);
  const lower = new Path2D('M-.3-.06C.2 0 .8 .04 1.24-.04C1.36 .1 1.26 .32 .98 .38C.6 .48 0 .52-.3 .3Z');
  part(ctx, lower, 0.45, 0.14, 0.8, ['#fffbe0', '#ffe39a', '#eda63c', '#8a4a08'], L); ctx.restore();
  if (open > 0.05) {
    const c = Math.cos(open), s = Math.sin(open), at = (x, y) => [hinge[0] + x * c - y * s, hinge[1] + x * s + y * c];
    const M = new Path2D(); M.moveTo(hinge[0] - 0.05, hinge[1] - 0.12); M.lineTo(hinge[0] + 1.25, hinge[1] - 0.12); M.lineTo(...at(1.18, 0)); M.quadraticCurveTo(...at(0.5, 0.14), ...at(0, 0)); M.closePath();
    ctx.fillStyle = '#6b0a22'; ctx.fill(M); ctx.save(); ctx.clip(M); ctx.fillStyle = '#ff6f7d'; ctx.fill(oval(...at(0.55, 0.08), 0.5, 0.2, open)); ctx.restore();
    ctx.fillStyle = '#fff'; if (open > 0.2) for (const x of [0.78, 1.04]) { const a = at(x - 0.09, 0.02), b = at(x + 0.09, 0.01), q = at(x, -0.17); ctx.fill(poly([a, q, b])); }
    for (const x of [0.62, 0.9, 1.17]) ctx.fill(poly([[x - 0.1, 0.36], [x + 0.1, 0.36], [x, 0.4 + Math.min(0.16, open * 0.7)]]));
  }
  // the skull runs into the snout
  const head = new Path2D('M-.96 .1C-1-.6-.56-1 .02-1C.5-1 .78-.72 .86-.36C1.02-.34 1.12-.42 1.28-.42C1.56-.42 1.68-.16 1.6 .1C1.54 .34 1.3 .44 1.02 .44C.7 .44 .5 .5 .3 .66C.1 .84-.12 .9-.34 .86C-.76 .8-.94 .5-.96 .1Z');
  ctx.save(); ctx.translate(0, 0); ctx.rotate(-open * 0.12); part(ctx, head, 0.05, 0, 1.3, S, L);
  ctx.save(); ctx.clip(head);
  ctx.fillStyle = 'rgba(255,255,255,.12)'; for (const [x, y] of [[-0.62, 0.02], [-0.42, 0.28], [-0.66, 0.42], [-0.4, 0.6]]) ctx.fill(circle(x, y, 0.09));
  ctx.fillStyle = stops(ctx.createRadialGradient(1.2 + L[0] * 0.3, L[1] * 0.45, 0, 1.2, 0.02, 0.62), [[0, S[0]], [0.4, S[1]], [0.8, 'rgba(31,208,160,.35)'], [1, 'rgba(31,208,160,0)']]); ctx.fill(circle(1.2, 0, 0.62));
  shine(ctx, 1.2, -0.31, 0.2, 0.055, 0.02, 0.7); ctx.restore();
  ctx.fillStyle = S[3]; ctx.fill(oval(1.36, -0.16, 0.085, 0.11, 0.3)); ctx.fill(oval(1.08, -0.2, 0.06, 0.09, 0.3));
  if (jaw < 0.3) { ctx.strokeStyle = S[3]; ctx.lineWidth = 0.06; ctx.lineCap = 'round'; ctx.beginPath(); if (F === FACE.alone) ctx.arc(0.42, 0.72, 0.2, Math.PI * 1.1, Math.PI * 1.6); else { ctx.moveTo(0.98, 0.43); ctx.quadraticCurveTo(0.5, 0.52, 0.28, 0.3); } ctx.stroke(); ctx.fillStyle = '#fff'; if (F !== FACE.alone && open <= 0.05) ctx.fill(poly([[1.06, 0.41], [1.26, 0.4], [1.17, 0.6]], 0.02)); }
  ctx.fillStyle = stops(ctx.createRadialGradient(0.02, 0.36, 0, 0.02, 0.36, 0.28), [[0, 'rgba(255,120,110,.8)'], [0.5, 'rgba(255,120,110,.5)'], [1, 'rgba(255,120,110,0)']]); ctx.fill(circle(0.02, 0.36, 0.3));
  const e = { pupil: F.pupil, lid: F.lid, slant: F.slant, low: F.low, look, open: 1 - blink, skin: S, glad: F.glad, L, wet: F.wet };
  gloss(ctx, L);
  eye(ctx, F.glad ? 0.64 : 0.66, -0.5, (F.glad ? 0.24 : 0.3) * big, { ...e, slant: -F.slant });
  eye(ctx, F.glad ? 0.06 : 0.12, -0.36, (F.glad ? 0.38 : 0.41) * big, e);
  if ((F.brow || F.up) && !F.glad) { brow(ctx, 0.1, -0.88 - F.up * 0.6, 0.27, F.brow, S[3], 0.1); brow(ctx, 0.68, -0.88 - F.up * 0.6, 0.18, -F.brow, S[3], 0.09); }
  // the near horn and the ear fin
  ctx.save(); ctx.translate(-0.3, -0.84); part(ctx, horn, -0.05, -0.2, 0.6, GOLD, L);
  ctx.strokeStyle = GOLD[2]; ctx.lineWidth = 0.05; ctx.beginPath(); ctx.moveTo(-0.17, -0.12); ctx.quadraticCurveTo(0, -0.03, 0.15, -0.12); ctx.moveTo(-0.22, -0.34); ctx.quadraticCurveTo(-0.08, -0.26, 0.06, -0.36); ctx.stroke(); ctx.restore();
  ctx.save(); ctx.translate(-0.42, 0.02); ctx.rotate(sway - droop * 0.9);
  part(ctx, new Path2D('M.14-.1C-.06-.4-.4-.56-.74-.56Q-.6-.36-.66-.2Q-.5-.06-.6 .14Q-.42 .2-.44 .4C-.2 .4 .06 .3 .14 .12C.2 .04 .2-.04 .14-.1Z'), -0.2, 0, 0.7, CORAL, L, 0.045);
  ctx.strokeStyle = CORAL[2]; ctx.lineWidth = 0.05; ctx.lineCap = 'round'; ctx.beginPath(); for (const [x, y] of [[-0.52, -0.42], [-0.44, -0.08], [-0.32, 0.24]]) { ctx.moveTo(-0.08, 0); ctx.lineTo(x, y); } ctx.stroke(); rivet(ctx, 0.02, 0.01, 0.075); ctx.restore();
  ctx.restore();
}

// the head: about 3.5 r across; the ball behind it is best 2.4 r away, on the brass collar. t: seconds, for what sways by itself;
// jaw 0..1 and look [x, y] (-1..1, along the way and across it) replace the mood's own; blink 0..1
export function head(ctx, r, toy, { mood = 'calm', t = 0, jaw, blink = 0, look, angle = 0, flip } = {}) {
  const F = FACE[mood] || FACE.calm, k = scaleOf(ctx);
  ctx.save();
  const L = stand(ctx, angle, flip);
  const hop = mood === 'eat' ? Math.abs(Math.sin(t * 9)) : 0;
  ctx.scale(r * 1.3, r * 1.3);
  shadow(ctx, circle(-0.05, 0, 0.78), r * k * 0.6, r * k * 0.28, 0.5);
  collar(ctx, L);
  ctx.translate(0, -hop * 0.05); ctx.rotate(Math.sin(t * 2.4) * 0.025);
  const J = jaw === undefined ? (mood === 'eat' ? 0.12 + (1 - hop) * 0.6 : F.jaw) : jaw;
  (toy === 'dragon' ? dragon : duck)(ctx, F, L, t, clamp(J), clamp(blink), look || F.look);
  if (mood === 'alone') {   // a tear
    const q = (t * 0.7) % 1, x = -0.04, y = 0.06 + q * 0.62; ctx.globalAlpha = Math.min(1, (1 - q) * 3);
    const T = new Path2D(); T.moveTo(x, y - 0.2); T.bezierCurveTo(x + 0.04, y - 0.06, x + 0.13, y, x + 0.12, y + 0.08); T.arc(x, y + 0.08, 0.12, 0, Math.PI); T.bezierCurveTo(x - 0.13, y, x - 0.04, y - 0.06, x, y - 0.2);
    ctx.fillStyle = '#58bdf5'; ctx.fill(T); shine(ctx, x - 0.04, y + 0.06, 0.03, 0.05, 0, 0.9);
  }
  ctx.restore();
}

// the last piece: the toy's tail, as big as a ball, and the key 2.5 r behind it. turn: the key's angle in radians
export function tail(ctx, r, toy, { turn = 0, angle = 0, flip } = {}) {
  const k = scaleOf(ctx), S = SKIN[toy] || SKIN.duck;
  ctx.save();
  const L = stand(ctx, angle, flip);
  ctx.scale(r, r);
  // the key, turning about its shaft: the bow gets narrow and wide again
  const w = Math.cos(turn), h = Math.max(0.14, Math.abs(w));
  const bow = new Path2D();
  for (const s of [-1, 1]) { bow.addPath(oval(-2.02, s * 0.56 * h, 0.44, 0.5 * h + 0.05)); bow.addPath(oval(-2.02, s * 0.58 * h, 0.2, 0.24 * h)); }
  ctx.save(); ctx.shadowColor = `rgba(${SH},.45)`; ctx.shadowBlur = r * k * 0.25; ctx.shadowOffsetY = r * k * 0.22; ctx.shadowOffsetX = r * k * 0.1;
  ctx.fillStyle = BRASS[3]; ctx.fill(bow, 'evenodd'); ctx.restore();
  ctx.fillStyle = BRASS[3]; ctx.fill(round(-2.0, -0.17, 1.4, 0.34, 0.1));
  ctx.fillStyle = brass(ctx, 0, -0.16, 0, 0.16); ctx.fill(round(-2.0, -0.13, 1.4, 0.26, 0.1));
  ctx.strokeStyle = BRASS[3]; ctx.lineWidth = 0.1; ctx.stroke(bow);
  ctx.fillStyle = brass(ctx, -2.02 + L[0], L[1] * 1.8, -2.02 - L[0], -L[1] * 1.8); ctx.fill(bow, 'evenodd');
  ctx.fillStyle = BRASS[1]; ctx.fill(circle(-2.02, 0, 0.17)); ctx.fillStyle = BRASS[0]; ctx.fill(circle(-2.06, -0.05, 0.07));
  // the piece itself
  if (toy === 'dragon') {
    for (const [x, y, a] of [[-0.62, -0.6, -0.75], [0, -0.86, 0]]) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); part(ctx, poly([[-0.36, 0.2], [-0.1, -0.62], [0.36, 0.2]], 0.07), 0, 0, 0.5, CORAL, L, 0.05); ctx.restore(); }
  } else for (const [a, l] of [[-0.95, 0.85], [-0.55, 1.05], [-0.15, 0.8]]) {
    ctx.save(); ctx.translate(-0.4, -0.5); ctx.rotate(a); const P = new Path2D(); P.moveTo(-0.26, 0.2); P.bezierCurveTo(-0.36, -l * 0.5, -0.2, -l * 0.8, 0.1, -l); P.bezierCurveTo(0.12, -l * 0.6, 0.34, -l * 0.3, 0.26, 0.2); P.closePath(); part(ctx, P, 0, -0.2, 0.7, S, L, 0.05); ctx.restore();
  }
  shadow(ctx, circle(0, 0, 0.94), r * k * 0.3, r * k * 0.16, 0.45);
  ctx.fillStyle = BRASS[3]; ctx.fill(circle(0, 0, 1)); ctx.fillStyle = brass(ctx, L[0] * 1.9, L[1] * 1.9, -L[0] * 1.9, -L[1] * 1.9); ctx.fill(circle(0, 0, 0.97));
  part(ctx, circle(0, 0, 0.84), 0, 0, 0.84, S, L, 0.03);
  for (const a of [0.7, 2.44, 5.58]) rivet(ctx, Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.075);
  ctx.save(); ctx.scale(0.9, 0.9); gloss(ctx, L, 0.84); ctx.restore();
  ctx.restore();
}

// ---- the cannon ----
// a pop-gun on a turntable. angle: the way it shoots (-PI / 2 = up); recoil 0..1; color: the ball in the barrel,
// next: the one waiting in the turntable
export function cannon(ctx, r, { angle = -Math.PI / 2, color = null, next = null, recoil = 0 } = {}) {
  const k = scaleOf(ctx), P = ENAMEL.blue;
  ctx.save();
  const base = circle(0, 0, r * 2.3);
  shadow(ctx, base, r * k * 0.7, r * k * 0.34, 0.45);
  ctx.fillStyle = BRASS[3]; ctx.fill(base);
  ctx.fillStyle = brass(ctx, -r * 1.7, -r * 1.7, r * 1.7, r * 1.7); ctx.fill(circle(0, 0, r * 2.25));
  ctx.fillStyle = BRASS[3]; ctx.fill(circle(0, 0, r * 1.99));
  ctx.fillStyle = bulge(ctx, 0, 0, r * 2.2, ENAMEL.red); ctx.fill(circle(0, 0, r * 1.94));
  ctx.save(); ctx.clip(circle(0, 0, r * 1.94)); ctx.fillStyle = 'rgba(255,246,226,.92)';   // a circus roundel, turning with the barrel
  for (let i = 0; i < 8; i++) { const a = angle + (i + 0.25) * TAU / 8; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r * 2, a, a + TAU / 16); ctx.fill(); }
  ctx.fillStyle = stops(ctx.createRadialGradient(-r * 0.7, -r * 0.8, 0, 0, 0, r * 2), [[0, 'rgba(255,255,255,.25)'], [0.5, 'rgba(90,10,20,0)'], [0.8, 'rgba(120,20,30,.1)'], [1, 'rgba(90,10,20,.42)']]); ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4);
  ctx.restore();
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) * TAU / 8; rivet(ctx, Math.cos(a) * r * 2.12, Math.sin(a) * r * 2.12, r * 0.085); }
  // the barrel
  ctx.save(); ctx.rotate(angle); ctx.translate(-recoil * r * 0.7, 0);
  const c = Math.cos(angle), s = Math.sin(angle), side = (-0.36 * -s + -0.42 * c) < 0 ? 1 : -1;   // which side of the barrel is lit
  const barrel = new Path2D(); barrel.moveTo(-r * 1.1, -r * 1.1); barrel.lineTo(r * 2.5, -r * 1.2); barrel.lineTo(r * 2.5, r * 1.2); barrel.lineTo(-r * 1.1, r * 1.1); barrel.arc(-r * 1.1, 0, r * 1.1, TAU / 4, TAU * 0.75); barrel.closePath();
  shadow(ctx, barrel, r * k * 0.5, r * k * 0.24, 0.5);
  const tube = (p) => stops(ctx.createLinearGradient(0, -side * r * 1.25, 0, side * r * 1.25), [[0, p[2]], [0.14, p[1]], [0.27, p[0]], [0.44, p[1]], [0.78, p[2]], [1, p[3]]]);
  ctx.lineWidth = r * 0.12; ctx.strokeStyle = P[3]; ctx.lineJoin = 'round'; ctx.stroke(barrel); ctx.fillStyle = tube(P); ctx.fill(barrel);
  const band = (x, w, h) => { const q = round(x * r, -h * r, w * r, h * 2 * r, r * 0.12); ctx.strokeStyle = BRASS[3]; ctx.lineWidth = r * 0.08; ctx.stroke(q); ctx.fillStyle = tube(BRASS); ctx.fill(q); };
  band(-1.02, 0.26, 1.18); band(2.24, 0.42, 1.36);
  // the cradle: an open slot the ball lies in
  ctx.fillStyle = P[3]; ctx.fill(round(-r * 0.62, -r * 0.92, r * 2.72, r * 1.84, r * 0.9));
  ctx.fillStyle = '#1a1238'; ctx.fill(round(-r * 0.56, -r * 0.84, r * 2.6, r * 1.72, r * 0.86));
  ctx.strokeStyle = BRASS[1]; ctx.lineWidth = r * 0.1; ctx.lineJoin = 'round'; ctx.beginPath();   // the spring, pressed by the recoil
  const n = 3, from = -0.4, to = 0.5 - recoil * 0.45; for (let i = 0; i <= n * 2; i++) ctx.lineTo((from + (to - from) * i / n / 2) * r, (i % 2 ? 0.52 : -0.52) * r); ctx.stroke();
  ctx.restore();
  if (color !== null) { ctx.save(); const d = r * (1.28 - recoil * 0.7); ctx.translate(c * d, s * d); ball(ctx, r * 0.98, color); ctx.restore(); }
  if (next !== null) {   // the next one, in a cup behind the barrel
    ctx.save(); ctx.translate(r * 2.35, r * 1.3); shadow(ctx, circle(0, 0, r * 0.86), r * k * 0.3, r * k * 0.16, 0.45);
    ctx.fillStyle = BRASS[3]; ctx.fill(circle(0, 0, r * 0.93)); ctx.fillStyle = brass(ctx, -r * 0.6, -r * 0.6, r * 0.6, r * 0.6); ctx.fill(circle(0, 0, r * 0.89)); ctx.fillStyle = '#1a1238'; ctx.fill(circle(0, 0, r * 0.74));
    ball(ctx, r * 0.68, next); ctx.restore();
  }
  ctx.restore();
}

// ---- the chest at the end of the groove ----
// about 5 r wide; open 0..1, shake -1..1
export function chest(ctx, r, { open = 0, shake = 0 } = {}) {
  const k = scaleOf(ctx), P = ENAMEL.red, W = 2.4 * r, top = -0.35 * r, bot = 1.75 * r;
  ctx.save(); ctx.translate(shake * r * 0.12, 0); ctx.rotate(shake * 0.05);
  shadow(ctx, round(-W, top, W * 2, bot - top, r * 0.3), r * k * 0.7, r * k * 0.34, 0.5);
  const up = open * 1.25 * r;
  const trims = (y0, y1, list, w) => { for (const x of list) { ctx.fillStyle = BRASS[3]; ctx.fillRect((x - w) * r - r * 0.05, y0, w * 2 * r + r * 0.1, y1 - y0); ctx.fillStyle = stops(ctx.createLinearGradient((x - w) * r, 0, (x + w) * r, 0), [[0, BRASS[1]], [0.3, BRASS[0]], [0.6, BRASS[1]], [1, BRASS[2]]]); ctx.fillRect((x - w) * r, y0, w * 2 * r, y1 - y0); } };
  if (open > 0.02) {   // the lid thrown back shows its lining, the gold shines under it
    const lid = round(-W, top - r * 0.5 - up, W * 2, up + r, r * 0.7);
    ctx.fillStyle = P[3]; ctx.fill(lid); ctx.lineWidth = r * 0.16; ctx.strokeStyle = brass(ctx, -W, -r * 2, W, r); ctx.stroke(lid);
    ctx.save(); ctx.clip(lid);
    ctx.fillStyle = stops(ctx.createRadialGradient(0, top, 0, 0, top, W * 1.1), [[0, 'rgba(255,240,150,1)'], [0.45, 'rgba(255,180,40,.75)'], [1, 'rgba(255,120,20,0)']]); ctx.fillRect(-W, -r * 4, W * 2, r * 5); ctx.restore();
    const R = seeded(9);
    ctx.save(); ctx.beginPath(); ctx.rect(-W + r * 0.12, -r * 5, W * 2 - r * 0.24, r * 5 + top + r * 0.3); ctx.clip();
    for (let i = 0; i < 17; i++) { const x = (i / 16 * 2 - 1) * 2.05 * r, y = top + r * 0.32 - Math.cos(x / W * 1.4) * r * 0.62 * open + (R() - 0.5) * r * 0.24; ctx.fillStyle = GOLD[3]; ctx.fill(oval(x, y + r * 0.05, r * 0.33, r * 0.27, R() - 0.5)); ctx.fillStyle = GOLD[1]; ctx.fill(oval(x, y, r * 0.3, r * 0.24, R() - 0.5)); ctx.fillStyle = GOLD[0]; ctx.fill(oval(x - r * 0.06, y - r * 0.05, r * 0.13, r * 0.08, -0.4)); }
    ctx.restore();
  }
  const body = round(-W, top, W * 2, bot - top, r * 0.3);
  ctx.lineWidth = r * 0.12; ctx.strokeStyle = P[3]; ctx.stroke(body);
  ctx.fillStyle = stops(ctx.createLinearGradient(0, top, 0, bot), [[0, '#d3202f'], [0.35, P[1]], [1, P[2]]]); ctx.fill(body);
  ctx.save(); ctx.clip(body); trims(top, bot, [-1.75, 1.75], 0.24);
  ctx.fillStyle = BRASS[3]; ctx.fillRect(-W, bot - r * 0.36, W * 2, r); ctx.fillStyle = brass(ctx, 0, bot - r * 0.4, 0, bot + r * 0.1); ctx.fillRect(-W, bot - r * 0.3, W * 2, r * 0.3);
  ctx.fillStyle = BRASS[3]; ctx.fillRect(-W, top, W * 2, r * 0.32); ctx.fillStyle = stops(ctx.createLinearGradient(0, top, 0, top + r * 0.28), [[0, BRASS[0]], [0.5, BRASS[1]], [1, BRASS[2]]]); ctx.fillRect(-W, top, W * 2, r * 0.25);
  ctx.restore();
  for (const x of [-1.75, 1.75]) for (const y of [0.35, 1.1]) rivet(ctx, x * r, y * r, r * 0.1);
  if (open < 0.98) {   // the lid's front: gets lower as it goes back
    ctx.save(); ctx.translate(0, top - up * 0.9); ctx.scale(1, 1 - open);
    const lid = new Path2D(); lid.moveTo(-W * 1.03, r * 0.06); lid.bezierCurveTo(-W * 1.05, -r * 1.75, -W * 0.7, -r * 1.75, -W * 0.5, -r * 1.75); lid.lineTo(W * 0.5, -r * 1.75); lid.bezierCurveTo(W * 0.7, -r * 1.75, W * 1.05, -r * 1.75, W * 1.03, r * 0.06); lid.closePath();
    ctx.strokeStyle = P[3]; ctx.lineWidth = r * 0.12; ctx.stroke(lid);
    ctx.fillStyle = stops(ctx.createLinearGradient(0, -r * 1.75, 0, 0), [[0, '#f0584e'], [0.25, P[0]], [0.5, P[1]], [1, P[2]]]); ctx.fill(lid);
    ctx.save(); ctx.clip(lid); trims(-r * 2, r, [-1.75, 1.75], 0.24);
    ctx.fillStyle = BRASS[3]; ctx.fillRect(-W * 1.1, -r * 0.3, W * 2.2, r); ctx.fillStyle = stops(ctx.createLinearGradient(0, -r * 0.24, 0, r * 0.06), [[0, BRASS[0]], [0.5, BRASS[1]], [1, BRASS[2]]]); ctx.fillRect(-W * 1.1, -r * 0.24, W * 2.2, r);
    shine(ctx, 0, -r * 1.36, r * 1.15, r * 0.1, 0, 0.5); ctx.restore();
    ctx.restore();
  }
  // the lock
  const lock = round(-r * 0.5, top - r * 0.12, r, r * 1.12, r * 0.24);
  ctx.strokeStyle = BRASS[3]; ctx.lineWidth = r * 0.1; ctx.stroke(lock); ctx.fillStyle = brass(ctx, -r * 0.4, top, r * 0.5, top + r); ctx.fill(lock);
  ctx.fillStyle = INK; ctx.fill(circle(0, top + r * 0.38, r * 0.17)); ctx.fill(poly([[-r * 0.08, top + r * 0.4], [r * 0.08, top + r * 0.4], [r * 0.14, top + r * 0.78], [-r * 0.14, top + r * 0.78]]));
  ctx.restore();
}

// ---- the box the toy drives out of ----
// key: false — without the key on the label (boxKey, to be drawn turning).
// About 4.4 r wide, seen from above; it covers the start of the groove, its dark gate towards `angle`
export function boxKey(ctx, r) {
  const K = new Path2D(); ctx.fillStyle = CREAM;
  for (const s of [-1, 1]) { K.addPath(oval(s * r * 0.36, -r * 0.32, r * 0.35, r * 0.3)); K.addPath(oval(s * r * 0.38, -r * 0.32, r * 0.16, r * 0.13)); }
  ctx.fill(K, 'evenodd'); ctx.fill(round(-r * 0.12, -r * 0.42, r * 0.24, r * 1.22, r * 0.06)); ctx.fill(round(-r * 0.1, r * 0.42, r * 0.4, r * 0.28, r * 0.05));
}
export function box(ctx, r, { angle = 0, key = true } = {}) {
  const k = scaleOf(ctx), W = 1.95 * r;
  ctx.save();
  ctx.save(); ctx.rotate(angle);
  const gate = round(0, -r * 1.42, W + r * 0.62, r * 2.84, r * 0.4);
  shadow(ctx, gate, r * k * 0.4, r * k * 0.2, 0.45);
  ctx.fillStyle = BRASS[3]; ctx.fill(gate); ctx.fillStyle = Math.cos(angle) + Math.sin(angle) > 0 ? BRASS[2] : BRASS[1]; ctx.fill(round(0, -r * 1.36, W + r * 0.56, r * 2.72, r * 0.36));
  ctx.fillStyle = '#1a1030'; ctx.fillRect(W - r * 0.2, -r * 1.04, r * 0.84, r * 2.08);
  ctx.restore();
  const B = round(-W, -W, W * 2, W * 2, r * 0.42);
  shadow(ctx, B, r * k * 0.8, r * k * 0.42, 0.5);
  ctx.lineWidth = r * 0.12; ctx.strokeStyle = '#5c1a2a'; ctx.stroke(B);
  ctx.fillStyle = '#fff1d2'; ctx.fill(B);
  ctx.save(); ctx.clip(B);
  ctx.fillStyle = '#1aa7a0'; for (let i = -3; i <= 3; i++) ctx.fillRect(i * W * 0.4 - W * 0.1, -W, W * 0.2, W * 2);
  ctx.fillStyle = stops(ctx.createLinearGradient(-W, -W, W, W), [[0, 'rgba(255,255,255,.35)'], [0.4, 'rgba(255,255,255,0)'], [1, 'rgba(110,30,30,.35)']]); ctx.fillRect(-W, -W, W * 2, W * 2);
  ctx.restore();
  const E = round(-W + r * 0.14, -W + r * 0.14, (W - r * 0.14) * 2, (W - r * 0.14) * 2, r * 0.32);
  ctx.strokeStyle = BRASS[3]; ctx.lineWidth = r * 0.28; ctx.stroke(E); ctx.strokeStyle = brass(ctx, -W, -W, W, W); ctx.lineWidth = r * 0.2; ctx.stroke(E);
  for (const x of [-1, 1]) for (const y of [-1, 1]) rivet(ctx, x * (W - r * 0.24), y * (W - r * 0.24), r * 0.12);
  // the label: a key
  shadow(ctx, circle(0, 0, r * 1.05), r * k * 0.2, r * k * 0.08, 0.3);
  ctx.fillStyle = BRASS[3]; ctx.fill(circle(0, 0, r * 1.14)); ctx.fillStyle = bulge(ctx, 0, 0, r * 1.2, ENAMEL.red); ctx.fill(circle(0, 0, r * 1.08));
  if (key) { ctx.save(); ctx.rotate(-0.6); boxKey(ctx, r); ctx.restore(); }
  ctx.restore();
}

// ---- the table and the groove: draw once into an offscreen canvas ----
export function table(ctx, W, H, u) {   // u: device pixels in a CSS one
  const R = seeded(21);
  ctx.save();
  ctx.fillStyle = '#f3c98d'; ctx.fillRect(0, 0, W, H);
  const n = 5, w = W / n;
  for (let i = 0; i < n; i++) {   // wide boards, hardly told apart
    ctx.fillStyle = `rgba(${R() < 0.5 ? '255,236,196' : '206,146,88'},${0.04 + R() * 0.06})`; ctx.fillRect(i * w, 0, w, H);
    ctx.save(); ctx.beginPath(); ctx.rect(i * w, 0, w, H); ctx.clip(); ctx.lineWidth = 1.4 * u;
    for (let j = 0; j < 9; j++) { const x = i * w + R() * w, b = (R() - 0.5) * 14 * u; ctx.strokeStyle = `rgba(176,112,58,${0.04 + R() * 0.06})`; ctx.beginPath(); ctx.moveTo(x, -9); ctx.bezierCurveTo(x + b, H * 0.3, x - b, H * 0.6, x + b * 0.6, H + 9); ctx.stroke(); }
    ctx.restore();
    if (i) { ctx.fillStyle = 'rgba(130,72,34,.2)'; ctx.fillRect(i * w - 0.6 * u, 0, 1.2 * u, H); ctx.fillStyle = 'rgba(255,246,220,.4)'; ctx.fillRect(i * w + 0.6 * u, 0, u, H); }
  }
  const m = Math.max(W, H);
  ctx.fillStyle = stops(ctx.createRadialGradient(W * 0.25, H * 0.12, 0, W * 0.4, H * 0.4, m * 0.85), [[0, 'rgba(255,240,200,.55)'], [0.5, 'rgba(255,236,196,0)'], [1, 'rgba(150,62,36,.42)']]); ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// points: [[x, y] | {x, y}, ...], dense enough to look smooth; r: a ball's radius. 2.5 r wide with the rims
export function groove(ctx, points, r) {
  const k = scaleOf(ctx), P = new Path2D(), n = (p) => (Array.isArray(p) ? p : [p.x, p.y]);
  points.forEach((p) => P.lineTo(...n(p)));
  ctx.save(); ctx.lineJoin = ctx.lineCap = 'round';
  const line = (w, c, dx = 0, dy = 0) => { ctx.save(); ctx.translate(dx * r, dy * r); ctx.lineWidth = w * r; ctx.strokeStyle = c; ctx.stroke(P); ctx.restore(); };
  ctx.save(); ctx.shadowColor = `rgba(${SH},.45)`; ctx.shadowBlur = r * k * 0.4; ctx.shadowOffsetY = r * k * 0.18; ctx.shadowOffsetX = r * k * 0.08; line(2.46, BRASS[3]); ctx.restore();
  line(2.42, BRASS[2]); line(2.36, BRASS[1], -0.02, -0.03); line(2.24, BRASS[0], -0.03, -0.04); line(2.2, BRASS[1], 0.02, 0.03);
  line(2.12, BRASS[3]); line(2.06, '#2a1c44'); line(1.9, '#40305f', 0.05, 0.08); line(1.4, '#4b3a6c', 0.05, 0.08);
  ctx.setLineDash([r * 0.16, r * 0.34]); ctx.lineCap = 'butt'; line(0.5, 'rgba(26,16,48,.55)');   // the rack the toy's wheels run on
  ctx.restore();
}
