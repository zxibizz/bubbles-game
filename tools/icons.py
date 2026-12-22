"""Draws the game's icons with the game's own toys (toys.js): pwpy tools/icons.py [game-kit checkout]

The duck's head with three balls on the groove, on the table, full bleed (the icons are maskable: the picture keeps
inside the middle 80 %, which every launcher shape keeps). Writes public/icons/*.png.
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
  const T = await import('./toys.js');
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const ctx = cv.getContext('2d'), u = (size * inner) / 2;
  T.table(ctx, size, size, size / 256);
  ctx.translate(size / 2, size / 2);
  const at = (x, y, f) => { ctx.save(); ctx.translate(x * u, y * u); f(); ctx.restore(); };
  // the groove comes in from the left, turns and brings the duck to the middle
  const way = []; for (let i = 0; i <= 60; i++) { const t = -2.6 + i / 60 * 3.6; way.push([(0.1 + Math.cos(t) * 1.0) * u, (0.28 + Math.sin(t) * 0.86) * u]); }
  T.groove(ctx, way, u * 0.3);
  [[-2.5, 0], [-1.86, 3], [-1.22, 2]].forEach(([t, c]) => at(0.1 + Math.cos(t), 0.28 + Math.sin(t) * 0.86, () => T.ball(ctx, u * 0.3, c)));
  at(0.12, 0.2, () => T.head(ctx, u * 0.52, 'duck', { t: 0.25 }));
  return cv.toDataURL('image/png');
}'''

with sync_playwright() as p, serve(GAME) as base:
    page = p.chromium.launch().new_page()
    page.goto(base + '/manifest.webmanifest')   # a page of the origin at its root, for the modules
    for name, size, inner in [('icon-512.png', 512, 0.74), ('icon-192.png', 192, 0.74), ('apple-touch-icon.png', 180, 0.84), ('favicon-64.png', 64, 1.0)]:
        url = page.evaluate(JS, [size, inner])
        (GAME / 'public/icons' / name).write_bytes(base64.b64decode(url.split(',', 1)[1]))
        print(name)
