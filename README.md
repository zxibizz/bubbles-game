# Bubbles (bubbles-game)

A family bubble shooter on [game-kit](https://github.com/zxibizz/game-kit): no ads, works offline, 13 languages.
A honeycomb of coloured bubbles hangs from the ceiling; the cannon at the bottom shoots one bubble at a time, straight
or off the side walls. Three or more of one colour touching pop, and everything that hung only on them falls.

## The genre, and what is taken from it

Only the mechanics of the classic bubble shooter (an arcade puzzle of the mid-1990s and its many phone descendants);
the name, the look and the levels are this game's own.

- **The core loop.** Aim, see where the bubble goes, shoot; a pair of one colour is a promise, the third bubble pops it.
  The best shots are not the pops but the drops: popping the few bubbles a big cluster hangs on brings it all down.
- **Fair colours.** The bubble in the cannon is always of a colour still on the field (a colour gone is replaced in
  the cannon too), so the end of a level speeds up instead of dragging.
- **Pressure.** A shot that pops nothing lights a lamp; when all the lamps are lit the ceiling comes down a row. A bubble
  below the line at the bottom ends the level. Stars: three with the ceiling never down, two with it down once.
- **An even pace of rewards** (for a child of about five): a ghost bubble shows exactly where the shot will stay; a run
  of shots that pop nothing gives a rainbow bubble (it joins any colour), and so does a cascade of ten or more. Levels
  are short — 20–60 bubbles, a minute or two — and every pop is a sound up the scale with a splash.
- **Aiming** (the owner's request): the finger goes down anywhere — under the cannon is the natural place — and moving
  it sideways turns the cannon; letting go shoots. The finger never has to cover the field. A tap on the next bubble's
  cup swaps the two. A mouse aims at the pointer; the arrows turn, Space shoots, Shift swaps.
- 24 levels: three colours first, then four and five; stones (pop only from a bomb, or fall) from level 8, bombs (blow
  up their neighbours when the shot or a pop touches them) from level 9.

## Layout

- `public/` — the game, served as it is (no build step):
  - `core.js` — the rules (the honeycomb, the shot's path, pops, falls, lamps, stars), `hex.js` — the honeycomb's
    shape, `levels.js` — the levels (shapes painted in small groups from a seed), `bot.js` — the bot (tests, `?bot`);
  - `paper.js` — the cut paper: sheets with shadows, the bubbles with their sea creatures, the sea floor, the name;
    `view.js` — the layout and the drawing, `sounds.js` — the sounds (`sfx/*.wav`, `CREDITS.md`), `client.js` —
    screens and input; `lang.js` and `lang/<code>.js` — the game's words in 13 languages; `hubnav.js` — "back" inside
    the hub (a copy, the same in every game);
  - `version.js`, `sw.js` — the version and the offline cache (`tools/release.mjs` writes both);
  - `kit/` — the shell from game-kit. **Not edited here**: change it in game-kit and run `tools/kit-sync.mjs`.
- `server/` — Node 22 without dependencies: static files and `/healthz`.
- `test/` — `node --test test/*.test.js` (the rules; the bot clears every level); `kit.test.js` comes from game-kit.
- `e2e/play.py` — the game in Chromium (`pwpy e2e/play.py`); the shell — `pwpy ../game-kit/e2e/shell.py .`.
- `tools/icons.py` — the icons, drawn with the game's bubbles; `CREDITS.md` — the sources of the recordings.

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
