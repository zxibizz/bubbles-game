// The game's sounds. Pops, knocks and thuds are recordings (CC0, OpenGameArt; sources in CREDITS.md), public/sfx/*.wav,
// loaded once on the first sound and played through the kit's effects bus; until they are loaded (or offline before
// the first load) the kit's notes stand in. The short tunes (a level passed, a lost one, the stars) are the kit's notes.
// A cascade climbs: the pops of one shot go up a pentatonic scale one after another, and
// every link of a chain reaction starts higher. Soft and low (the owner on Bounce: "too high, they cut"): a low-pass over all, the
// notes under about 1 kHz.
import { note, knock, semi, vary, haptic, live, fxBus } from './kit/audio.js';

const FILES = ['pop1', 'pop2', 'pop3', 'pop4', 'pop5', 'plop', 'shoot', 'stick', 'wall', 'ceiling', 'rainbow', 'swap', 'boom'];
const POPS = ['pop1', 'pop2', 'pop3', 'pop4', 'pop5'];
const bufs = {};
let loading = false, failedAt = -1e9;
function loadAll(ctx) {
  if (loading || performance.now() - failedAt < 30000) return;
  loading = true;
  const decode = (ab) => new Promise((ok, no) => { const p = ctx.decodeAudioData(ab, ok, no); if (p && p.catch) p.catch(no); });   // old Safari: callbacks only
  Promise.all(FILES.map((id) => fetch(`sfx/${id}.wav`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then(decode).then((b) => { bufs[id] = b; })))
    .catch(() => { failedAt = performance.now(); loading = false; });
}
// the game's own tone: a low-pass at 4 kHz and a little more bottom, before the kit's effects bus
let tone = null, toneCtx = null;
function bus(ctx) {
  if (toneCtx !== ctx) {
    const lp = ctx.createBiquadFilter(), low = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 4000; lp.Q.value = 0.5;
    low.type = 'lowshelf'; low.frequency.value = 220; low.gain.value = 3;
    lp.connect(low); low.connect(fxBus());
    tone = lp; toneCtx = ctx;
  }
  return tone;
}
// a recording, if it is here: rate — its pitch (1 as recorded), vol — 0..1, lp — a darker low-pass of its own, Hz;
// false — not loaded yet (the caller stands in)
function play(id, { rate = 1, vol = 0.6, delay = 0, lp = 0, pan = 0 } = {}) {
  const ctx = live();
  if (!ctx) return true;   // no sound now (muted, hidden): nothing to stand in for
  if (!bufs[id]) { loadAll(ctx); return false; }
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = bufs[id]; src.playbackRate.value = rate;
  g.gain.value = vol;
  let last = src;
  if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = 0.4; last.connect(f); last = f; }
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; last.connect(p); last = p; }
  last.connect(g);
  g.connect(bus(ctx));
  src.start(ctx.currentTime + delay);
  return true;
}

const LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];   // pentatonic, two octaves at most
const now = () => performance.now() / 1000;
let wallAt = 0;
const panOf = (x) => Math.max(-0.6, Math.min(0.6, (x / 9 - 0.5) * 1.2));   // x across the field (0..9)

export const sfx = {
  tap() { note(440, { type: 'triangle', vol: 0.12, dur: 0.1, lp: 1800 }); },
  shoot() { if (!play('shoot', { vol: 0.35, rate: 0.9 * vary(0.03), lp: 2600 })) note(300, { type: 'sine', vol: 0.1, dur: 0.12, to: 520 }); },
  swap() { if (!play('swap', { vol: 0.5, rate: 0.8 })) note(392, { type: 'triangle', vol: 0.08, dur: 0.08, lp: 1600 }); },
  wall(x) { const t = now(); if (t - wallAt < 0.05) return; wallAt = t; if (!play('wall', { rate: 0.85 * vary(0.05), vol: 0.35, lp: 2200, pan: panOf(x) })) knock(0.2, { f: 330 }); },
  // a ball gets into the chain
  stick(x) { if (!play('stick', { vol: 0.55, rate: 0.95 * vary(0.04), lp: 2400, pan: panOf(x) })) knock(0.4, { f: 200 }); },
  // the i-th pop of a shot, `delay` seconds from now: the recording tuned up the scale, a soft round note under it
  pop(i, delay, x) {
    const step = LADDER[Math.min(LADDER.length - 1, i)];
    const ok = play(POPS[Math.floor(Math.random() * POPS.length)], { rate: semi(0.9, step * 0.5) * vary(0.03), vol: 0.75, delay, lp: 3600, pan: panOf(x) });
    const f = semi(330, step);
    note(f, { type: 'sine', vol: ok ? 0.07 : 0.14, a: 0.003, dur: 0.16, delay, to: f * 1.06 });
    if (i === 0) haptic(12);
  },
  // the piece ahead of a gap rolls back: a ratchet running quicker and higher
  rollback(x) {
    let at = 0;
    for (let k = 0; k < 7; k++) { if (!play('swap', { rate: 0.8 + k * 0.09, vol: 0.4, delay: at, lp: 3000, pan: panOf(x) })) knock(0.15, { f: 300 + k * 30, delay: at }); at += 0.085 - k * 0.009; }
  },
  // two pieces meet: tin on tin; hard after a roll back, a light touch when the tail only catches up
  clack(x, hard) {
    if (!play('stick', { rate: hard ? 0.75 : 1.1, vol: hard ? 0.9 : 0.35, lp: 3200, pan: panOf(x) })) knock(hard ? 0.8 : 0.3, { f: 180 });
    if (!hard) return;
    play('wall', { rate: 1.3, vol: 0.6, lp: 4000, pan: panOf(x) });
    note(740, { type: 'triangle', vol: 0.05, dur: 0.2, lp: 2600 });
    haptic(20);
  },
  // the n-th link of a chain reaction: a chord up the scale with it
  chain(n) {
    const base = semi(294, LADDER[Math.min(6, n - 1)]);
    for (const [i, s] of [0, 4, 7].entries()) note(semi(base, s), { type: 'triangle', vol: 0.1, dur: 0.2, delay: 0.05 + i * 0.05, lp: 2200 });
    haptic([12, 20, 12]);
  },
  gap() { for (const [i, n] of [12, 19].entries()) note(semi(330, n), { type: 'sine', vol: 0.07, dur: 0.14, delay: i * 0.07 }); },
  bonus(kind) {
    if (kind === 'bomb') return sfx.boom(0);
    if (kind === 'rainbow') return sfx.rainbow();
    play('rainbow', { vol: 0.5, rate: kind === 'slow' ? 0.6 : 0.8 });
    const up = kind === 'slow' ? [12, 7, 4, 0] : [7, 5, 7, 0];
    for (const [i, n] of up.entries()) note(semi(262, n), { type: 'triangle', vol: 0.08, dur: 0.2, delay: 0.05 + i * (kind === 'slow' ? 0.12 : 0.07), to: semi(262, n - 1), lp: 1800 });
  },
  // the spring has run down: ticks slower and slower
  springOut() { let at = 0; for (let k = 0; k < 6; k++) { play('swap', { rate: 1.1 - k * 0.1, vol: 0.5, delay: at, lp: 2600 }); at += 0.05 + k * 0.035; } note(392, { type: 'sine', vol: 0.09, dur: 0.5, to: 196 }); },
  tick() { play('swap', { rate: 1.25 * vary(0.04), vol: 0.1, lp: 2200 }); },   // (nothing stands in: too small a sound)
  tock(k) { if (!play('wall', { rate: 0.6 + k * 0.25, vol: 0.25 + 0.3 * k, lp: 1600 })) knock(0.2, { f: 220 }); },
  hop(n) { play('plop', { rate: 0.8 + n * 0.1, vol: 0.5, lp: 2600 }); note(semi(262, n * 3), { type: 'sine', vol: 0.12, dur: 0.24, to: semi(262, n * 3 + 9) }); },
  chomp(n) { if (n === 0) play('ceiling', { vol: 0.7, rate: 1.1, lp: 2200 }); play('stick', { rate: 0.8 + (n % 2) * 0.15, vol: 0.6, lp: 2200 }); },
  boom(delay) {
    if (!play('boom', { rate: 0.95 * vary(0.05), vol: 0.75, lp: 1600, delay })) knock(1, { f: 90, delay });
    note(110, { type: 'sine', vol: 0.2, dur: 0.35, to: 45, delay });
    haptic(30);
  },
  rainbow() {
    play('rainbow', { vol: 0.5, rate: 1.05 });
    for (const [i, n] of [0, 4, 7, 12, 16].entries()) note(semi(392, n), { type: 'triangle', vol: 0.07, dur: 0.16, delay: 0.05 + i * 0.05, lp: 2000 });
  },
  failed() {
    for (const [i, n] of [7, 4, 0, -5].entries()) note(semi(330, n), { type: 'triangle', vol: 0.15, a: 0.01, dur: 0.3, delay: i * 0.14, lp: 1800 });
    haptic(60);
  },
  won() {
    for (const [i, n] of [0, 4, 7, 12, 16, 19, 24].entries()) note(semi(262, n), { type: 'triangle', vol: 0.13, dur: 0.28, delay: 0.3 + i * 0.07, lp: 2200 });
    haptic([20, 40, 20, 40, 30]);
  },
  star(i) { note(semi(523, i * 4), { type: 'triangle', vol: 0.14, dur: 0.22, lp: 2000 }); note(semi(262, i * 4), { type: 'sine', vol: 0.06, dur: 0.3 }); },
};
