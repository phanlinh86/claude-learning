# Tutu's Mushroom Band · Ban Nhạc Nấm Của Cú Tutu (education game, 2026-12-18)

## Goal
Garden-band music learning game for ages 3–7 (default 4) with Tutu the little owl in an outdoor back garden; the weather
goes sunny → breezy → rain → rainbow (one per chapter); EN/VI voice. Requirement: `REQUIREMENT.md`. Mechanic family *music*:
tap the asked spotted mushroom standing on a mossy tree stump (the cap springs like a trampoline, it hops and lands, dew
drops fly); a right note opens a bluebell on the vine; counting at ages ≤ 4 = beat the big brown mushroom N times (wooden
plant label with seed dots); singing garden animals (frog, duck, cat, dog, hen, mouse, bee); then the song wave + the
watering can "CLANG".

## Stack
- HTML5 canvas + plain JS on `window.TB` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Forked from `../kitten-kitchen-band/` (namespace `KB → TB`, storage prefix `tb:`); the outdoor rain is ported from
  `../penguin-ice-band/`. `docs/DESIGN.md` §T is this game's contract and overrides §K (kitchen band), §0 (ice band) and the
  inherited cloud-drums body.
- Internal names kept from the drum games: `drum` = a mushroom, `cushion` = mossy stump (`dent` = moss squish, `rip` = dew
  spray), `skin`/`skinPh` = cap bounce, `lanterns`/`garland` = bluebells on a vine between bean poles, `cymbal` = watering can
  on a shepherd's crook, `card` = plant label (hangs from the vine in portrait `above` mode), `splash` event = dew patter on
  landing, `lamb` = hedgehog (`ball`, `roll`), `bird` = robin, `fireflies` = butterflies (rise from the flower bed,
  `world.setSink`). Rain falls over the whole screen and splashes on the lawn band (`weather.setShore(E.lawn.y0, E.lawn.y1)`).
- Art: original SVG from generators in `tools/` (`art_tutu.py` → Tutu frames, hedgehog, robin, icon; `art_env.js` → garden
  layers + particles; `env_scenes.js` = the env RECIPE mirrored at the top of `render.js`; `check_garden.js` = the layout
  invariant); canvas art (mushrooms, stumps, vine, watering can, label, animals, butterflies) in `drum_art.js`; icons via
  `tools/render_icons.js`; sheets in `docs/art/`.
- Script order: rng, i18n, content, world, weather, bot, storage, assets, audio, voice, input, drum_art, render, ui, main.

## Rules
- Keep all code inside this folder; `docs/MECHANICS.md` holds the tuned numbers (`TB.CONFIG`), events and render contract,
  `docs/VOICE.md` the event → line table main.js follows.
- Kid-friendly and original only; no fail states; brushes, soft taps, watering-can taps and band presses are never mistakes.
  Exactly one matching mushroom per ask (content self-checks); `initial` rounds never hold two animals with the same initial
  (EN dog/duck, VI chó/chuột). Beat steps can't be wrong. An assisted round gets ≤ 2★.
- Colour pairs below age 5: never blue+purple, red+green, yellow+orange, green+orange, red+orange in one round.
- Every text key in both `en` and `vi` with identical `{params}`; the helper is "Tutu" (VI titles "Cú Tutu"); no kitchen /
  pot / cookie / frying pan / kitten / drum / ice wording (the i18n test bans it). Mushroom = "mushroom" / "cây nấm".
- URL test flags never saved; storage prefix `tb:`. Loud audio chain + volume setting; all sound synthesized.
- Prompts are protected (`speakPrompt`); a surprise line that just started is not cut by the next praise; when the child
  starts the song only the queued song ask is dropped (`Voice.dropQueuedText`), never the praise.
- Stumps and mushrooms must stand on the lawn and below the vine in every viewport: run `node tools/check_garden.js`
  after layout changes.
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/drum_art.test.js && node tests/e2e/smoke.js`
  (full: `node tests/e2e/functional.js`, visual: `node tests/visual/screens.js`, sims: `tests/sim/`).
