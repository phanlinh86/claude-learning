# Pudi's Peekaboo Bakery · Tiệm Bánh Ú Òa Của Cún Pudi (education game, 2026-12-05)

## Goal
Peekaboo learning game for ages 3–7 (default 4) with Pudi the puppy baker in a bakery kitchen; chapters morning → noon →
sunset → starry night through arched windows; EN/VI voice. Requirement: `REQUIREMENT.md`. Mechanic family *seek+pop*:
cookie buddies and farm animals peek out of pots on wall shelves and duck back down; tap the asked one while it is up → it
leaps out with a somersault and a frosting dollop frosts a cupcake on the display shelf; a hidden-pot tap makes it peek up
(neutral); round end = peekaboo party wave + the service bell.

## Stack
- HTML5 canvas + plain JS on `window.PB` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Forked from `../penguin-ice-band/` (namespace `IB → PB`, storage prefix `pb:`). Internal names kept from the drum games:
  `drum` = a peeker, `cushion` = its pot (pad = pot rim centre), `lanterns`/`garland` = cupcakes on the display shelf,
  `note` = frosting dollop, `cymbal` = service bell, `lamb` = hedgehog, `bird` = sparrow, `fireflies` = night twinkle stars;
  beat mode / `card` are never generated.
- `docs/DESIGN.md` §0 is the bakery contract and overrides the inherited cloud-drums body below it.
- Art: original SVG from generators in `tools/` (`art_pudi.py` → Pudi frames, hedgehog, sparrow, icon; `art_env.js` →
  bakery layers + particles; `env_scenes.js` = the env RECIPE mirrored at the top of `render.js` + the sun/moon-in-a-pane
  check); canvas art (cookies, pots, cupcakes, bell, farm animals) in `drum_art.js`; icons via `tools/render_icons.js`.
- Script order: rng, i18n, content, world, weather, bot, storage, assets, audio, voice, input, drum_art, render, ui, main.

## Rules
- Keep all code inside this folder; `docs/MECHANICS.md` holds the tuned numbers (`PB.CONFIG`, incl. `CONFIG.peek`), events
  and render contract (pot back → peeker clipped at `clipY` → pot front; leaping peekers drawn last), `docs/VOICE.md` the
  event → line table main.js follows.
- Kid-friendly and original only; no fail states; hidden-pot taps, brushes, bell taps and band presses are never mistakes.
  The asked friend is up at every ask; at ages ≤ 4 it never ducks; never more than floor(n/2) friends hidden. Exactly one
  matching friend per ask (content self-checks). An assisted round gets ≤ 2★.
- Colour pairs below age 5: never blue+purple, red+green, yellow+orange, green+orange, red+orange in one round.
- Every text key in both `en` and `vi` with identical `{params}`; no ice / drum / penguin wording (the i18n test bans it).
- URL test flags never saved; storage prefix `pb:`. Loud audio chain + volume setting; all sound synthesized.
- Prompts are protected (`speakPrompt`); surprise lines wait until Pudi is free (`sayWhenFree`); no wording repeats one of
  the last 3 of the same key (also prompts / right / wrong lines); the peekTap line at most 1 in 4; no leap line.
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/drum_art.test.js && node tests/e2e/smoke.js`
  (full: `node tests/e2e/functional.js`, visual: `node tests/visual/screens.js`, sims: `tests/sim/`).
