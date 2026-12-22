"""The game in Chromium: pwpy e2e/play.py [game-kit checkout] [scene ...]

The scenes run at the same time, a page each:
- touch: a finger turns the cannon by its sideways movement and shoots when let go; a tap on the next ball's cup swaps;
  the recordings decode; the pause and a lost focus stop the toy; the map shows every level, all but the first locked;
- bot: ?bot passes level 1 (the frames by hand, so quicker than life): the card with the stars, the next level opens;
- failed: nobody shoots: the toy reaches the chest, the card, once more;
- sizes: the field fits phones upright and on their side, a tablet and a desktop; on phones neither the box nor the head
  gets under the buttons of the top row on any level.
- old_save: a save with the six levels of before all passed goes on to the seventh, the stars are kept;
- next_level: the box of a level is the same after another level as at once; turned: the screen turns in the pause.
The shell itself (offline, update, iPhone window, languages) is checked by game-kit's e2e/shell.py.
Screenshots: ~/tmp/e2e/bubbles/.
"""
import asyncio
import pathlib
import sys

ARGS = sys.argv[1:]
KIT = pathlib.Path(ARGS.pop(0) if ARGS and '/' in ARGS[0] else pathlib.Path.home() / 'repos/game-kit')
sys.path.insert(0, str(KIT / 'e2e'))
from common import Check, serve, shots  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

GAME = pathlib.Path(__file__).resolve().parents[1]
OUT = shots(GAME)
errors = []


async def open_page(b, base, query, w=390, h=844, **more):
    ctx = await b.new_context(viewport={'width': w, 'height': h}, **more)
    page = await ctx.new_page()
    page.set_default_timeout(15000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    await page.goto(f'{base}/?lang=ru&{query}')
    await page.wait_for_selector('#home:not([hidden])')
    return ctx, page


async def touch(c, b, base):
    ctx, page = await open_page(b, base, 'seed=5', device_scale_factor=2, has_touch=True)
    await page.wait_for_timeout(600)
    await page.screenshot(path=str(OUT / 'home.png'))
    await page.click('#btnPlay')
    await page.wait_for_timeout(1500)
    game = lambda what: page.evaluate(f'__bubbles.game.{what}')
    c.ok(await game('level') == 0 and await game('state') == 'aim', 'play: level 1')
    c.ok(await page.text_content('#hudLevel') == 'Уровень 1', 'the pill of the level says its number')
    bad = await page.evaluate('''async () => { const ctx = new AudioContext(), bad = [];
      for (const id of ['pop1', 'pop2', 'pop3', 'pop4', 'pop5', 'plop', 'shoot', 'stick', 'wall', 'ceiling', 'rainbow', 'swap', 'boom'])
        try { const b = await ctx.decodeAudioData(await (await fetch(`sfx/${id}.wav`)).arrayBuffer()); if (b.duration < 0.01) bad.push(id); } catch (e) { bad.push(id); }
      return bad; }''')
    c.ok(not bad, 'the recordings load and decode: ' + ', '.join(bad))
    cdp = await ctx.new_cdp_session(page)
    finger = lambda kind, x=0, y=0: cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if kind == 'touchEnd' else [{'x': x, 'y': y}]})
    L = await page.evaluate('__bubbles.L')
    x, y = L['cannon']['x'], 824
    a0 = await game('angle')
    await finger('touchStart', x, y)
    for i in range(1, 6):
        await finger('touchMove', x + i * 12, y)
    await page.wait_for_timeout(100)
    a1 = await game('angle')
    c.ok(a1 < a0 - 0.1, f'a finger moving right turns the cannon right ({a0:.2f} -> {a1:.2f})')
    c.ok(await game('fired') == 0, 'turning does not shoot')
    await page.screenshot(path=str(OUT / 'aim.png'))
    await finger('touchEnd')
    await page.wait_for_timeout(100)
    c.ok(await game('fired') == 1, 'letting go shoots')
    await page.wait_for_timeout(1200)
    await page.evaluate('__bubbles.game.queue = [0, 1]')
    n = L['nextAt']
    await finger('touchStart', n['x'], n['y'])
    await finger('touchEnd')
    await page.wait_for_timeout(100)
    c.ok(await game('queue') == [1, 0] and await game('fired') == 1, 'a tap on the cup swaps, no shot')
    # it stops by itself and by the button
    await page.evaluate('dispatchEvent(new Event("blur"))')
    c.ok(await page.is_visible('#pause'), 'a lost focus pauses')
    t0 = await game('time')
    await page.wait_for_timeout(400)
    c.ok(await game('time') == t0, 'the toy stands in the pause')
    await page.click('#btnResume')
    await page.wait_for_timeout(300)
    c.ok(await game('time') > t0, 'and goes on after it')
    await page.click('#btnPause')
    c.ok(await page.is_visible('#pause'), 'the pause button')
    await page.click('#btnHome')
    c.ok(await page.text_content('#homeLevel') == 'Уровень 1', 'home: the level to play, a tap opens the map')
    await page.click('#btnLevels')
    await page.wait_for_timeout(400)
    await page.screenshot(path=str(OUT / 'levels.png'))
    n = await page.evaluate(LEVELS)
    c.ok([await page.locator(q).count() for q in ('.levels button', '.levels button[disabled]')] == [n, n - 1], f'the map: {n} levels, only the first is open')
    c.ok(await page.evaluate("import('./toys.js').then((T) => T.cache.drops)") == 0, 'the sprites do not overflow')


async def bot(c, b, base):
    page = await (await b.new_context(viewport={'width': 390, 'height': 844})).new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    await page.add_init_script(CLOCK)
    await page.goto(f'{base}/?lang=ru&bot&seed=3')
    await page.wait_for_function('window.__bubbles')
    await page.evaluate('__bubbles.startLevel(0)')
    for _ in range(60):   # up to 5 minutes of the game, 5 seconds at a time
        await page.evaluate('__tick(300)')
        if await page.locator('#won:not([hidden]), #failed:not([hidden])').count():
            break
    await page.wait_for_timeout(900)
    await page.screenshot(path=str(OUT / 'won.png'))
    c.ok(await page.evaluate('__bubbles.mode') == 'won', f"the bot passes level 1 ({await page.evaluate('__bubbles.game.time'):.0f} s)")
    c.ok(await page.evaluate('__bubbles.progress.stars[0] >= 1 && __bubbles.progress.at === 1'), 'the stars are kept, the next level is next')
    await page.click('#btnNext')
    c.ok(await page.evaluate('__bubbles.game.level') == 1, 'the next level')


async def failed(c, b, base):
    _, page = await open_page(b, base, 'seed=5')
    await page.click('#btnPlay')
    # the way to the chest at once, its last steps as they are
    await page.evaluate('() => { const g = __bubbles.game; while (g.danger < 0.93 && !g.over) { g.advance(1 / 60); g.events.length = 0; } }')
    await page.wait_for_selector('#failed:not([hidden])', timeout=30000)
    await page.screenshot(path=str(OUT / 'failed.png'))
    c.ok(await page.evaluate('__bubbles.mode') == 'failed', 'without shots the toy gets to the chest')
    await page.click('#btnRetry')
    c.ok(await page.evaluate('__bubbles.game.state === "aim" && __bubbles.game.time < 1'), 'once more')


async def size(c, b, base, name, w, h, level):
    ctx, page = await open_page(b, base, f'level={level}', w, h)
    await page.click('#btnPlay')
    await page.wait_for_timeout(1500)
    L = await page.evaluate('__bubbles.L')
    c.ok(await page.evaluate('__bubbles.game.level') == level - 1 and L['fx'] >= 0 and L['fx'] + 9 * L['u'] <= w and L['fy'] + 15.6 * L['u'] <= h, f'{name}: level {level}, the field and the cannon fit')
    await page.screenshot(path=str(OUT / f'{name}.png'))
    await ctx.close()


async def sizes(c, b, base):
    for one in [('phone-side', 844, 390, 2), ('tablet', 820, 1180, 4), ('desktop', 1440, 900, 6), ('small', 360, 640, 3)]:
        await size(c, b, base, *one)


async def top_row(c, b, base, w, h):
    ctx, page = await open_page(b, base, '', w, h)
    low = await page.evaluate('''async () => { const B = __bubbles, out = [], n = (await import('./chain.js')).LEVELS.length;
      for (let i = 0; i < n; i++) {
        B.startLevel(i);
        const bar = Math.max(...['btnPause', 'hudSpring'].map((id) => document.getElementById(id).getBoundingClientRect().bottom)), L = B.L, t = B.game.track, g = B.view.gate;
        let y = g.y - 1.03 * g.k;   // the box; the head with its key, ears or horns reaches 1.3 above its middle
        for (let s = 1; s <= t.length; s += 0.1) y = Math.min(y, t.at(s).y - 1.3);
        out.push(Math.round(L.fy + y * L.u - bar));
      }
      return out; }''')
    c.ok(min(low) >= 0, f'{w}x{h}: the box and the head are below the top row on every level (px to spare: {low})')
    await ctx.close()


LEVELS = "import('./chain.js').then((m) => m.LEVELS.length)"
# the frames by hand: the same number of them gives the same picture
CLOCK = '''{ let q = [], t = 0; window.requestAnimationFrame = (f) => q.push(f); performance.now = () => t;
  window.__tick = (n) => { while (n--) { t += 1000 / 60; const l = q; q = []; l.forEach((f) => f(t)); } }; }'''
BOX = '''() => { const B = __bubbles, L = B.L, g = B.view.gate, cv = document.getElementById('cv'), d = cv.width / innerWidth, h = 0.6 * L.u;
  return [...cv.getContext('2d').getImageData((L.fx + g.x * L.u - h) * d, (L.fy + g.y * L.u - h) * d, 2 * h * d, 2 * h * d).data]; }'''


async def next_level(c, b, base):
    shots = []
    for name, levels in (('direct', [2]), ('after', [1, 2])):
        ctx = await b.new_context(viewport={'width': 390, 'height': 844})
        page = await ctx.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        await page.add_init_script(CLOCK)
        await page.goto(f'{base}/?lang=ru&seed=5')
        await page.wait_for_function('window.__bubbles')
        for i in levels:
            await page.evaluate('(i) => { __bubbles.startLevel(i); __tick(240); }', i)
        shots.append(await page.evaluate(BOX))
        await page.screenshot(path=str(OUT / f'box-{name}.png'))
        await ctx.close()
    diff = sum(abs(x - y) for x, y in zip(*shots)) / len(shots[0])
    c.ok(len(shots[0]) == len(shots[1]) and diff < 1, f'the box of level 3 after level 2 is the same as at once (differs by {diff:.2f} of 255)')


async def turned(c, b, base):
    ctx, page = await open_page(b, base, 'seed=5')
    await page.click('#btnPlay')
    await page.wait_for_timeout(300)
    await page.click('#btnPause')
    wide = '(() => { const h = document.getElementById("hudSpring"); return [h.clientWidth, h.firstElementChild.clientWidth]; })()'
    before = await page.evaluate(wide)
    await page.set_viewport_size({'width': 844, 'height': 390})
    await page.wait_for_timeout(900)
    after = await page.evaluate(wide)
    c.ok(after[0] == after[1] != before[1] and await page.is_visible('#pause'), f'turned in the pause: the spring gauge fits at once ({before} -> {after})')
    await ctx.close()


async def old_save(c, b, base):
    for stars, at, level, total in (([3, 2, 1, 1, 2, 3], 5, 7, 12), ([3, 2], 1, 3, 5), ([3, 0, 1], 2, 3, 4)):   # (the last one: a gap before the level — it stays where it was)
        ctx = await b.new_context(viewport={'width': 390, 'height': 844})
        page = await ctx.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        await page.add_init_script(f"localStorage.setItem('bubbles.toys', JSON.stringify({{ f: 1, v: {{ stars: {stars}, at: {at} }} }}))")
        await page.goto(f'{base}/?lang=ru')
        await page.wait_for_selector('#home:not([hidden])')
        got = [await page.text_content('#homeLevel'), await page.text_content('#starsN')]
        c.ok(got == [f'Уровень {level}', str(total)], f'a save {stars}, at level {at + 1}: the button goes to level {level}, {total} stars ({got})')
        await ctx.close()


SCENES = {f.__name__: f for f in (touch, bot, failed, sizes, next_level, turned, old_save)}
unknown = [a for a in ARGS if a not in SCENES and a != 'top_row']
if unknown:
    sys.exit(f"no such scene: {', '.join(unknown)}; there are: {', '.join([*SCENES, 'top_row'])}")


async def main():
    c = Check('bubbles: play')
    with serve(GAME) as base:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            runs = [scene(c, b, base) for name, scene in SCENES.items() if not ARGS or name in ARGS]
            if not ARGS or 'top_row' in ARGS:
                runs += [top_row(c, b, base, 390, 844), top_row(c, b, base, 360, 640)]
            await asyncio.gather(*runs)
            c.ok(not errors, 'no errors on the page: ' + '; '.join(errors[:3]))
            await b.close()
    c.done()


asyncio.run(main())
