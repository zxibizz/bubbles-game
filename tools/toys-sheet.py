"""The sheet of the toys' art: pwpy tools/toys-sheet.py [view ...]   (all the views by default)

Shoots tools/toys-sheet.html into ~/work/bubbles/art, the views at the same time: the heads in every mood, the balls
and bonuses, the cannon, chest, box and tails, the heads turned every way, a full 390x844 frame with each toy, and the
frame in greys. `cost` measures a frame, alone, after the shots.
"""
import asyncio
import functools
import http.server
import pathlib
import sys
import threading

from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = pathlib.Path.home() / 'work/bubbles/art'
VIEWS = {'heads': 'v=heads', 'balls': 'v=balls', 'things': 'v=things', 'turns': 'v=turns', 'frame-duck': 'v=frame',
         'frame-dragon': 'v=frame&toy=dragon&mood=danger&t=0.6', 'frame-grey': 'v=frame&t=0.6'}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


async def main():
    want = sys.argv[1:] or [*VIEWS, 'cost']
    OUT.mkdir(parents=True, exist_ok=True)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch()

        async def sheet(query):
            page = await b.new_page(viewport={'width': 1060, 'height': 900}, device_scale_factor=2)
            page.on('pageerror', lambda e: errors.append(str(e)))
            await page.goto(f'http://127.0.0.1:{srv.server_port}/tools/toys-sheet.html?{query}')
            await page.wait_for_function('window.ready', timeout=15000)
            return page

        async def shoot(name):
            page = await sheet(VIEWS[name])
            if name == 'frame-grey':
                await page.add_style_tag(content='canvas{filter:grayscale(1)}')
            await page.locator('canvas').screenshot(path=str(OUT / f'{name}.png'))
            await page.close()

        await asyncio.gather(*(shoot(n) for n in want if n in VIEWS))
        if 'cost' in want:
            page = await sheet('v=frame')
            print('ms a frame (software canvas), 0, 35 and 60 balls:', await page.evaluate('[cost(0), cost(35), cost(60)]'))
        await b.close()
    srv.shutdown()
    print('errors:', errors, '->', OUT)
    return bool(errors)


sys.exit(asyncio.run(main()))
