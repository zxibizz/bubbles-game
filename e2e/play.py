"""The game in Chromium: pwpy e2e/play.py [game-kit checkout]

- the home screen with the bot's demo behind it; play starts the first level, the cannon aiming;
- a finger turns the cannon by its sideways movement from wherever it goes down (under the cannon, off the field),
  letting go shoots; a tap on the next bubble's cup swaps the two and does not shoot;
- the recordings load and decode; the levels sheet shows every level, the locked ones locked;
- the bot (?bot) clears a level with no errors: the card with the stars, the next level opens;
- the field and the cannon fit phones upright and on their side, a tablet and a desktop.
The shell itself (offline, update, iPhone window, languages) is checked by game-kit's e2e/shell.py.
Screenshots: ~/tmp/e2e/bubbles/.
"""
import math
import pathlib
import sys

KIT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2] / 'game-kit')
sys.path.insert(0, str(KIT / 'e2e'))
from common import Check, serve, shots, watch_errors  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

GAME = pathlib.Path(__file__).resolve().parents[1]
OUT = shots(GAME)
SFX = ['pop1', 'pop2', 'pop3', 'pop4', 'pop5', 'plop', 'shoot', 'stick', 'wall', 'ceiling', 'rainbow', 'swap', 'boom']


def main():
    c = Check('bubbles: play')
    with sync_playwright() as p, serve(GAME) as base:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True)
        page = ctx.new_page()
        errors = watch_errors(page)
        page.goto(base + '/?lang=ru&seed=5')
        page.wait_for_selector('#home:not([hidden])')
        page.wait_for_timeout(1500)
        page.screenshot(path=str(OUT / 'home.png'))
        page.click('#btnPlay')
        page.wait_for_function('__bubbles.mode === "play"')
        page.wait_for_timeout(500)
        page.screenshot(path=str(OUT / 'start.png'))
        c.ok(page.evaluate('__bubbles.game.level') == 0 and page.evaluate('__bubbles.game.state') == 'aim', 'play: level 1, the cannon aiming')
        bad = page.evaluate('''async (ids) => { const ctx = new AudioContext(), bad = [];
          for (const id of ids)
            try { const b = await ctx.decodeAudioData(await (await fetch(`sfx/${id}.wav`)).arrayBuffer()); if (b.duration < 0.01) bad.push(id); } catch (e) { bad.push(id); }
          return bad; }''', SFX)
        c.ok(not bad, 'the recordings load and decode: ' + ', '.join(bad))

        cdp = ctx.new_cdp_session(page)
        touch = lambda kind, px, py: cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if kind == 'touchEnd' else [{'x': px, 'y': py}]})
        L = page.evaluate('__bubbles.L')
        px, py = L['cannon']['x'], min(844 - 20, L['cannon']['y'] + L['u'] * 2.2)   # under the cannon, off the field
        a0 = page.evaluate('__bubbles.game.angle')
        touch('touchStart', px, py)
        for i in range(1, 6):
            touch('touchMove', px + i * 12, py)
        page.wait_for_timeout(100)
        a1 = page.evaluate('__bubbles.game.angle')
        c.ok(a1 < a0 - 0.1, f'a finger moving right turns the cannon right ({math.degrees(a0):.0f} -> {math.degrees(a1):.0f} deg)')
        c.ok(page.evaluate('__bubbles.game.shots') == 0, 'turning does not shoot')
        page.screenshot(path=str(OUT / 'aim.png'))
        touch('touchEnd', 0, 0)
        page.wait_for_timeout(60)
        c.ok(page.evaluate('__bubbles.game.shots') == 1, 'letting go shoots')
        page.wait_for_timeout(900)
        cur, nxt = page.evaluate('[__bubbles.game.current, __bubbles.game.next]')
        n = L['nextAt']
        touch('touchStart', n['x'], n['y'])
        touch('touchEnd', 0, 0)
        page.wait_for_timeout(100)
        c.ok(page.evaluate('[__bubbles.game.current, __bubbles.game.next]') == [nxt, cur] and page.evaluate('__bubbles.game.shots') == 1, 'a tap on the cup swaps, no shot')   # (the same colour twice: nothing to swap)
        # a few of the bot's shots, caught in a cascade
        for k in range(3):
            page.evaluate('''() => { const B = __bubbles, g = B.game; if (g.state !== 'aim') return; const m = B.botChoose(g, Math.random, 1); if (m.swap) g.swap(); g.aim(m.angle); g.fire(); }''')
            page.wait_for_timeout(800 if k < 2 else 450)
        page.screenshot(path=str(OUT / 'cascade.png'))

        page.click('#btnPause')
        c.ok(not page.is_hidden('#pause'), 'the pause card')
        page.click('#btnHome')
        page.click('#btnLevels')
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / 'levels.png'))
        c.ok(page.locator('.levels button[disabled]').count() == 23, 'the levels sheet: only the first is open')
        page.click('#levels .ob')

        # the bot clears level 1
        page.goto(base + '/?lang=ru&bot&seed=3')
        page.wait_for_selector('#home:not([hidden])')
        page.click('#btnPlay')
        page.wait_for_function('__bubbles.mode === "won" || __bubbles.mode === "failed"', timeout=180000)
        page.wait_for_selector('#won:not([hidden]), #failed:not([hidden])')
        page.wait_for_timeout(1200)
        page.screenshot(path=str(OUT / 'won.png'))
        c.ok(page.evaluate('__bubbles.mode') == 'won', 'the bot clears level 1')
        c.ok(page.evaluate('__bubbles.progress.stars[0]') >= 1 and page.evaluate('__bubbles.progress.at') == 1, 'the stars are kept, the next level is next')
        page.click('#btnNext')
        c.ok(page.evaluate('__bubbles.game.level') == 1, 'the next level')

        # sizes
        for name, w, h in [('phone-side', 844, 390), ('tablet', 820, 1180), ('desktop', 1440, 900), ('small', 360, 640)]:
            pg = b.new_page(viewport={'width': w, 'height': h})
            more = watch_errors(pg)
            pg.goto(base + '/?lang=ru')
            pg.wait_for_selector('#home:not([hidden])')
            pg.evaluate('__bubbles.startLevel(12)')
            pg.wait_for_timeout(800)
            L = pg.evaluate('__bubbles.L')
            H = pg.evaluate('import("./core.js").then((m) => m.H)')
            fits = L['fx'] >= 0 and L['fx'] + 9 * L['u'] <= w and L['fy'] + H * L['u'] <= h
            c.ok(fits, f'{name}: the field and the cannon fit')
            pg.screenshot(path=str(OUT / f'{name}.png'))
            errors.extend(more)
            pg.close()
        c.ok(not errors, 'no errors on the page: ' + '; '.join(errors[:3]))
        b.close()
    c.done()


main()
