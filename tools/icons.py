"""Draws the game's icons with the game's own bubbles (view.js): pwpy tools/icons.py [game-kit checkout]

A small honeycomb of bubbles with a shot coming up under it, on the game's violet night, full bleed (the icons are
maskable: the picture keeps inside the middle 80 %, which every launcher shape keeps). Writes public/icons/*.png.
"""
import base64
import pathlib
import sys

KIT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2] / 'game-kit')
sys.path.insert(0, str(KIT / 'e2e'))
from common import serve  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

GAME = pathlib.Path(__file__).resolve().parents[1]
JS = '''async ([size, inner]) => {
  const { paintBubble } = await import('./view.js');
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, size * 0.3, size);
  bg.addColorStop(0, '#3a2170'); bg.addColorStop(0.55, '#1f1d55'); bg.addColorStop(1, '#0d2c44');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, size, size);
  const u = (size * inner) / 2, X = (x) => size / 2 + x * u, Y = (y) => size / 2 + y * u;
  const r = u * 0.3, dy = r * 2 * Math.sqrt(3) / 2;
  // a honeycomb: three, then two, then one hanging — and a gap where the shot will land
  const cells = [[-2, 0, 0], [0, 0, 1], [2, 0, 3], [-1, 1, 2], [1, 1, 4]];
  for (const [cx, row, v] of cells) {
    if (v === null) continue;
    const x = X(cx * r / u), y = Y(-0.66) + row * dy;
    ctx.save(); ctx.translate(x, y); paintBubble(ctx, r, v); ctx.restore();
  }
  // the shot: a green bubble rising into the gap, with a short trail
  const sx = X(0), sy = Y(-0.66) + 2 * dy + r * 0.75;
  for (let i = 3; i >= 1; i--) { ctx.globalAlpha = 0.28 / i; ctx.save(); ctx.translate(sx, sy + i * r * 0.5); paintBubble(ctx, r * (1 - i * 0.1), 2); ctx.restore(); }
  ctx.globalAlpha = 1;
  ctx.save(); ctx.translate(sx, sy); paintBubble(ctx, r, 2); ctx.restore();
  return cv.toDataURL('image/png');
}'''

with sync_playwright() as p, serve(GAME) as base:
    page = p.chromium.launch().new_page()
    page.goto(base + '/manifest.webmanifest')   # a page of the origin at its root, for the modules
    for name, size, inner in [('icon-512.png', 512, 0.74), ('icon-192.png', 192, 0.74), ('apple-touch-icon.png', 180, 0.84), ('favicon-64.png', 64, 1.0)]:
        url = page.evaluate(JS, [size, inner])
        (GAME / 'public/icons' / name).write_bytes(base64.b64decode(url.split(',', 1)[1]))
        print(name)
