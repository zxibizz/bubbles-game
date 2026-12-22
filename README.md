# Bubbles (bubbles-game)

A family game of the marble-chain kind on [game-kit](https://github.com/zxibizz/game-kit): no ads, works offline,
13 languages. A paper wind-up toy — the head of one of eight (lion cub, owl, dragon, kitten, robot, bear, unicorn, bunny)
with a body of coloured balls — crawls along a groove to the chest; the cannon shoots balls into it, and three or more of one colour in a row pop.

## The game

- **The chain** is pushed from behind. A popped row leaves a gap; when its two edges are of one colour the front piece
  rolls back, clacks into the rest and may pop again: ×2, ×3…
- **The spring** (the gauge at the top) unwinds with every popped ball, more in a chain reaction or for a shot through a
  gap. While it is wound it gently hurries a short toy (`fill`, `rush` in `tracks.js`), so the field does not stand empty.
  When it has run down no more balls come; pop the rest to win. The head at the chest: failed.
- **Stars** by how far the head ever got. **Bonuses**: now and then a
  ball comes out of the box with one and keeps it till popped, one on the toy at a time — slow, back, bomb, rainbow (a
  ball for any colour); each level says which (`bonuses` in `tracks.js`).
- **Aiming** (the owner's request): the finger goes down anywhere and moving it sideways turns the cannon; letting go
  shoots. The line shows the bounces, a ring with a plus —
  where the ball touches the chain. A tap on the next ball swaps the two. A
  mouse aims at the pointer; the arrows turn, Space shoots, Shift swaps.
- The game stops by itself when the page is hidden or loses focus.

## Files

- `public/`
  - `chain.js` — the rules (`ToyGame`, its events), `tracks.js` — the grooves and the eight levels, `chain-bot.js` — the
    bot; none of them touches the page;
  - `toys.js` — how the toys, balls, cannon, chest, table and card look (cut paper, painted once into sprites);
    `view.js` — the layout, the frame, what flies, the home screen, the levels' pictures; `client.js` — screens and input; `sounds.js`, `sfx/` — the sounds;
  - `lang.js`, `lang/<code>.js` — the words; `hubnav.js` — "back" inside the hub (a copy, the same in every game);
  - `version.js`, `sw.js` — the version and the offline cache (`tools/release.mjs` writes both);
  - `kit/` — the shell from game-kit. **Not edited here**: change it in game-kit and run `tools/kit-sync.mjs`.
- `server/` — Node 22 without dependencies: static files and `/healthz`.
- `test/` — the rules, the balance of the levels; `kit.test.js` comes from game-kit.
- `e2e/play.py` — the game in Chromium (`pwpy e2e/play.py`); the shell — `pwpy ../game-kit/e2e/shell.py .`.
- `tools/toys-sheet.py` — sheets of the art; `tools/icons.py` — the icons; `CREDITS.md` — the sources of the recordings.

The progress is kept under `bubbles.toys`; the one of the old bubble shooter (`bubbles.save`) is not read.

## Develop

```sh
npm start                      # http://localhost:8080
node --test test/*.test.js
node tools/release.mjs --assets   # after adding or removing a file in public/
```

`?bot` — the bot plays; `?level=N` — the play button starts level N; `?seed=N` — the same cannon colours every time;
`?perf` — frame times.

## Release

Every change in `public/` needs a new version, or devices stay on the old one:

```sh
node tools/release.mjs X.Y.Z   # version.js, sw.js, package.json and the offline file list
git commit -am "release: X.Y.Z" && git tag vX.Y.Z && git push origin main vX.Y.Z
```

The tag builds `ghcr.io/zxibizz/bubbles-game:X.Y.Z` (GitHub Actions, after the tests).

## game-kit

`kit.lock.json` records the version of game-kit and the hashes of its files. To move to another version:

```sh
node tools/kit-sync.mjs ../game-kit --ref vX.Y.Z
node --test test/*.test.js && node tools/release.mjs <next version>
```
