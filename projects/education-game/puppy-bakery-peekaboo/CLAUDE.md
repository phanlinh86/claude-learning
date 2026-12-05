# Pudi's Ice Band · Ban Nhạc Băng Của Cánh Cụt Pudi (education game, 2026-12-04)

## Goal
Ice-drum music learning game for ages 3–7 (default 4) with Pudi the little penguin on an arctic coast, weather sunny →
breezy → rain → rainbow (one per chapter), EN/VI voice. Requirement: `REQUIREMENT.md`. Mechanic family *music*: tap the
asked drum standing on a floating ice floe (it squashes, hops, lands; the floe dips into the sea, bobs and sends ripples);
a right note lights an ice-crystal lantern; counting at ages ≤ 4 = beat the big drum N times; singing arctic animals
(seal, walrus, owl, wolf, bear, fox); then the song wave + cymbal crash.

## Stack
- HTML5 canvas + plain JS on `window.PB` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Forked from `../puppy-cloud-drums/` (namespace `CD → PB`, storage prefix `pb:`). New here: arctic art, floe physics
  (`rip`, `floeTilt`, floating dent spring, `splash` event), wind-driven lantern sway (`world.setWind`), the sea band drawn
  by the renderer (`_sea`, RECIPE `SEA` + `E.sea`), weather ported from `../monkey-rain-garden/` (sunny/breezy/rain/rainbow,
  rain drops + splashes, `ambient.wind/rain/rainbowA`), arctic animal voices + splash + weather ambience in `audio.js`.
- `docs/DESIGN.md` §0 is the ice-band contract and overrides the inherited cloud-drums body below it.
- Art: original SVG from generators in `tools/` (`art_pudi.py` → Pudi frames, seal pup, puffin, icon; `art_env.js` →
  arctic layers + particles; `env_scenes.js` = the env RECIPE mirrored at the top of `render.js`; `check_sea.js` = the
  sea/horizon invariant); canvas drum art in `drum_art.js`; icons via `tools/render_icons.js`; sheets in `docs/art/`.
- Internal surprise names stay `lamb` (seal pup), `bird` (puffin), `fireflies` (glitter snowflakes); the `cushion` API
  draws the ice floe.
- Script order: rng, i18n, content, world, weather, bot, storage, assets, audio, voice, input, drum_art, render, ui, main.

## Rules
- Keep all code inside this folder; `docs/MECHANICS.md` holds the tuned numbers (`PB.CONFIG`), events and render contract,
  `docs/VOICE.md` the event → line table main.js follows.
- Kid-friendly and original only; no fail states; brushes, soft taps, cymbal taps and stage presses are never mistakes.
  Exactly one matching drum per ask (content self-checks). Beat steps can't be wrong. An assisted round gets ≤ 2★.
- Colour pairs below age 5: never blue+purple, red+green, yellow+orange, green+orange, red+orange in one round.
- Every text key in both `en` and `vi` with identical `{params}`; the helper is "Pudi" (VI titles "Cánh Cụt Pudi"); VI wolf
  sound is "a hú" (so it never matches the owl's "hu hu" without diacritics).
- URL test flags never saved; storage prefix `pb:`. Loud audio chain + volume setting; all sound synthesized.
- Prompts are protected (`speakPrompt`); beat count words are skipped while the beat prompt's number is still playing;
  surprise lines wait until Pudi is free (`sayWhenFree`); no wording repeats one of the last 3 of the same key.
- Every floe must sit on the sea below the horizon in every viewport: run `node tools/check_sea.js` after layout changes.
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/drum_art.test.js && node tests/e2e/smoke.js`
  (full: `node tests/e2e/functional.js`, visual: `node tests/visual/screens.js`, sims: `tests/sim/`).
