// The grooves the toys crawl along, and the levels. A groove is a list of control points smoothed into a curve with a
// table of lengths: at(s) → { x, y, angle } at s units from its start. The unit is a ball's diameter, x runs 0..W from
// the left wall, y down from the top; the cannon sits at the bottom. A groove starts far from the cannon and ends
// nearer to it, so the head — the part that matters — is never hidden behind the rest of the toy.

export const W = 9, H = 15.6;
export const CANNON = { x: W / 2, y: 14.3 };

const SAMPLES = 16;   // pieces of the polyline between two control points

// a centripetal Catmull–Rom spline through the points
export function makeTrack(points) {
  const n = points.length;
  const mirror = (a, b) => [2 * a[0] - b[0], 2 * a[1] - b[1]];
  const p = [mirror(points[0], points[1]), ...points, mirror(points[n - 1], points[n - 2])];
  const xs = [points[0][0]], ys = [points[0][1]], ls = [0];
  for (let i = 1; i < n; i++) {
    const q = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    const t = [0];
    for (let k = 1; k < 4; k++) t.push(t[k - 1] + Math.sqrt(Math.hypot(q[k][0] - q[k - 1][0], q[k][1] - q[k - 1][1]) || 1e-6));
    for (let j = 1; j <= SAMPLES; j++) {
      const u = t[1] + (t[2] - t[1]) * (j / SAMPLES);
      const mix = (a, b, ta, tb) => [0, 1].map((d) => a[d] + (b[d] - a[d]) * ((u - ta) / (tb - ta)));
      const a1 = mix(q[0], q[1], t[0], t[1]), a2 = mix(q[1], q[2], t[1], t[2]), a3 = mix(q[2], q[3], t[2], t[3]);
      const [x, y] = mix(mix(a1, a2, t[0], t[2]), mix(a2, a3, t[1], t[3]), t[1], t[2]);
      ls.push(ls[ls.length - 1] + Math.hypot(x - xs[xs.length - 1], y - ys[ys.length - 1]));
      xs.push(x); ys.push(y);
    }
  }
  const length = ls[ls.length - 1];
  return {
    length,
    points,
    // before the start and past the end the groove goes on straight
    at(s) {
      let lo = 0, hi = ls.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ls[m] <= s) lo = m; else hi = m; }
      const k = (s - ls[lo]) / (ls[hi] - ls[lo] || 1);
      const dx = xs[hi] - xs[lo], dy = ys[hi] - ys[lo];
      return { x: xs[lo] + dx * k, y: ys[lo] + dy * k, angle: Math.atan2(dy, dx) };
    },
  };
}

// ---------- the shapes ----------
// rows from the top down, joined by half circles; from — where the first row starts, to — where the last one ends
function serpentine(rows, from, to, wave = 0) {
  const r = (rows[1] - rows[0]) / 2, left = 0.75 + r, right = W - 0.75 - r, pts = [];
  rows.forEach((y, i) => {
    const dir = i % 2 ? -1 : 1;
    const a = i === 0 ? from : dir > 0 ? left : right, b = i === rows.length - 1 ? to : dir > 0 ? right : left;
    const steps = Math.max(2, Math.ceil(Math.abs(b - a) / 1.3));
    for (let k = 0; k <= steps; k++) {
      const x = a + (b - a) * (k / steps);
      // (the wave dies out towards the turns)
      const calm = Math.max(0, Math.min(1, (x - left) / 1.2, (right - x) / 1.2));
      pts.push([x, y + wave * calm * Math.sin(x * 1.7)]);
    }
    if (i < rows.length - 1) {
      const cx = dir > 0 ? right : left, cy = y + r;
      for (let k = 1; k < 6; k++) {
        const t = -Math.PI / 2 + Math.PI * (k / 6);
        pts.push([cx + dir * r * Math.cos(t), cy + r * Math.sin(t)]);
      }
    }
  });
  return pts;
}
// columns from left to right, the first one coming down out of the box (all of it lower than the buttons of the top row)
function columns(xs, top, bottom, to) {
  const r = (xs[1] - xs[0]) / 2, pts = [];
  xs.forEach((x, i) => {
    const dir = i % 2 ? -1 : 1;
    const a = i === 0 ? 1.05 : dir > 0 ? top + r : bottom - r, b = i === xs.length - 1 ? to : dir > 0 ? bottom - r : top + r;
    const steps = Math.max(2, Math.ceil(Math.abs(b - a) / 1.4));
    for (let k = 0; k <= steps; k++) pts.push([x, a + (b - a) * (k / steps)]);
    if (i < xs.length - 1) {
      const cx = x + r, cy = dir > 0 ? bottom - r : top + r;
      for (let k = 1; k < 6; k++) {
        const t = Math.PI - Math.PI * (k / 6);
        pts.push([cx + r * Math.cos(t), cy + dir * r * Math.sin(t)]);
      }
    }
  });
  return pts;
}
// from the middle outwards, ending under the middle (nearest to the cannon); sy stretches it downwards
function spiral(cx, cy, r0, r1, turns, sy) {
  const pts = [], steps = Math.ceil(turns * 14), end = Math.PI / 2;
  for (let i = 0; i <= steps; i++) {
    const k = i / steps, t = end - (1 - k) * turns * 2 * Math.PI, r = r0 + (r1 - r0) * k;
    pts.push([cx + r * Math.cos(t), cy + r * sy * Math.sin(t)]);
  }
  return pts;
}

// ---------- the levels ----------
// toy — who crawls; colors — how many; speed — units a second after the quick start; intro — the part of the groove the
// toy rushes out to; wind — how many popped balls unwind the spring
// fill — the share of the groove the spring wants the toy to take up: a shorter one it hurries, up to rush times
export const LEVELS = [
  { toy: 'duck', colors: 3, speed: 0.19, intro: 0.34, wind: 56, fill: 0.4, rush: 17, points: serpentine([1.6, 3.9, 6.2, 8.5], -1, 3.2) },
  { toy: 'duck', colors: 3, speed: 0.25, intro: 0.32, wind: 80, fill: 0.42, rush: 12, points: serpentine([1.4, 3.4, 5.4, 7.4, 9.4], -1, 3.6) },
  { toy: 'dragon', colors: 4, speed: 0.23, intro: 0.34, wind: 80, fill: 0.46, rush: 13, points: spiral(4.5, 5.6, 0.9, 3.75, 2, 1.2) },
  { toy: 'duck', colors: 4, speed: 0.26, intro: 0.32, wind: 86, fill: 0.5, rush: 13, points: columns([1.2, 3.4, 5.6, 7.8], 1.1, 10.7, 6.2) },
  { toy: 'dragon', colors: 5, speed: 0.25, intro: 0.32, wind: 80, fill: 0.5, rush: 14, points: spiral(4.5, 5.6, 0.7, 3.75, 2.2, 1.3) },
  { toy: 'dragon', colors: 5, speed: 0.27, intro: 0.3, wind: 85, fill: 0.54, rush: 14, points: serpentine([1.4, 3.5, 5.6, 7.7, 9.8], -1, 4.5, 0.3) },
];
