"""Draws the game's icons with the game's own toys (toys.js): pwpy tools/icons.py [game-kit checkout]

The lion cub with its key over three balls, on the honey table, full bleed (the icons are maskable: the picture keeps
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
  const ctx = cv.getContext('2d'), u = size * inner / 100;   // the picture is laid out on 100 x 100
  T.table(ctx, size, size, size / 256);
  ctx.translate(size / 2, size / 2);
  const at = (x, y, f) => { ctx.save(); ctx.translate(x * u, y * u); f(); ctx.restore(); };
  at(-8, -6, () => T.head(ctx, 14 * u, 'lion', { side: 1 }));
  [['red', -24, 24], ['green', -3, 29], ['blue', 18, 24]].forEach(([c, x, y]) => at(x, y, () => T.ball(ctx, 11 * u, c)));
  return cv.toDataURL('image/png');
}'''

with sync_playwright() as p, serve(GAME) as base:
    page = p.chromium.launch().new_page()
    page.goto(base + '/manifest.webmanifest')   # a page of the origin at its root, for the modules
    for name, size, inner in [('icon-512.png', 512, 1.0), ('icon-192.png', 192, 1.0), ('apple-touch-icon.png', 180, 1.1), ('favicon-64.png', 64, 1.22)]:
        url = page.evaluate(JS, [size, inner])
        (GAME / 'public/icons' / name).write_bytes(base64.b64decode(url.split(',', 1)[1]))
        print(name)
