"""The sheet of the toys' art: pwpy tools/toys-sheet.py [view ...]   (all the views by default)

Shoots tools/toys-sheet.html into ~/work/bubbles/v4/art at DPR 2, the views at the same time: the heads laid out as the
approved sheet, their states (the key's sides and turns, blinking), the balls and bonuses, the things, a full 390x844
level with four of the toys. `cost` measures a warmed-up frame, alone, after the shots, without a GPU.
"""
import asyncio
import functools
import http.server
import pathlib
import sys
import threading

from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = pathlib.Path.home() / 'work/bubbles/v4/art'
VIEWS = {'heads': 'v=heads', 'states': 'v=states', 'balls': 'v=balls', 'things': 'v=things',
         **{f'frame-{toy}': f'v=frame&toy={toy}' for toy in ('lion', 'owl', 'unicorn', 'bunny')}}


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
        b = await p.chromium.launch(args=['--disable-gpu', '--disable-dev-shm-usage'])

        async def sheet(query):
            page = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
            await page.goto(f'http://127.0.0.1:{srv.server_port}/tools/toys-sheet.html?{query}')
            await page.wait_for_function('window.ready', timeout=40000)
            return page

        async def shoot(name):
            page = await sheet(VIEWS[name])
            await page.locator('canvas').screenshot(path=str(OUT / f'{name}.png'))
            await page.close()

        await asyncio.gather(*(shoot(n) for n in want if n in VIEWS))
        if 'cost' in want:
            page = await sheet('v=frame')
            print('ms (no GPU): the first frame, a warm one, with the ground copied; sprites, drops:', await page.evaluate('cost()'))
        await b.close()
    srv.shutdown()
    print('errors:', errors, '->', OUT)
    return bool(errors)


sys.exit(asyncio.run(main()))
