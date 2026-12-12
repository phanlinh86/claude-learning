# Miu's Kitchen Band · Ban Nhạc Nhà Bếp Của Mèo Miu (education game, 2026-12-12)

## Goal
Kitchen-band music learning game for ages 3–7 (default 4) with Miu the little kitten baker in a bakery kitchen; the weather
outside the arched windows goes sunny → breezy → rain → rainbow (one per chapter); EN/VI voice. Requirement:
`REQUIREMENT.md`. Mechanic family *music*: tap the asked enamel pot standing on a little wall shelf (it squashes, hops,
lands; the lid jumps and clatters, the shelf springs, flour puffs); a right note lights a cookie fairy light; counting at
ages ≤ 4 = beat the big stock pot N times (recipe card with chocolate-chip dots); singing farm animals (cow, duck, pig,
frog, sheep, hen, mouse); then the song wave + the copper frying pan "BONG".

## Stack
- HTML5 canvas + plain JS on `window.KB` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Forked from `../penguin-ice-band/` (namespace `IB → KB`, storage prefix `kb:`); the bakery backdrop (window-pane clip,
  RECIPE tables, `envLayout()`) is ported from `../puppy-bakery-peekaboo/`. `docs/DESIGN.md` §K is this game's contract and
  overrides §0 (ice band) and the inherited cloud-drums body.
- Internal names kept from the drum games: `drum` = a pot, `cushion` = wall shelf + pot holder (`dent` = plank spring,
  `rip` = flour puff), `lanterns`/`garland` = cookie fairy lights, `cymbal` = frying pan on a utensil stand, `card` =
  recipe card, `splash` event = lid clatter on landing, `lamb` = chick, `bird` = robin, `fireflies` = soap bubbles (rise from
  the sink, `world.setSink`). Weather particles with `pane: true` (rain streaks, glass beads) are drawn only inside the
  window panes and spawn inside them (`weather.setPanes(E.panes)`).
- Art: original SVG from generators in `tools/` (`art_miu.py` → Miu frames, chick, robin, icon; `art_env.js` → kitchen
  layers + particles; `env_scenes.js` = the env RECIPE mirrored at the top of `render.js`; `check_kitchen.js` = the layout
  invariant); canvas art (pots, shelves, lights, pan, card, farm animals, bubbles) in `drum_art.js`; icons via
  `tools/render_icons.js`; sheets in `docs/art/`.
- Script order: rng, i18n, content, world, weather, bot, storage, assets, audio, voice, input, drum_art, render, ui, main.

## Rules
- Keep all code inside this folder; `docs/MECHANICS.md` holds the tuned numbers (`KB.CONFIG`), events and render contract,
  `docs/VOICE.md` the event → line table main.js follows.
- Kid-friendly and original only; no fail states; brushes, soft taps, frying-pan taps and band presses are never mistakes.
  Exactly one matching pot per ask (content self-checks). Beat steps can't be wrong. An assisted round gets ≤ 2★.
- Colour pairs below age 5: never blue+purple, red+green, yellow+orange, green+orange, red+orange in one round.
- Every text key in both `en` and `vi` with identical `{params}`; the helper is "Miu" (VI titles "Mèo Miu"); no ice / sea /
  penguin / drum wording (the i18n test bans it). Pot = "pot" / "nồi".
- URL test flags never saved; storage prefix `kb:`. Loud audio chain + volume setting; all sound synthesized.
- Prompts are protected (`speakPrompt`); the beat listen window restarts when the beat prompt starts speaking
  (`world.beatPromptStarted()`); ages ≤ 4 get no "Next one!" opener; surprise lines wait until Miu is free.
- Shelves and pots must stay between the counter and the light cord in every viewport: run `node tools/check_kitchen.js`
  after layout changes.
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/drum_art.test.js && node tests/e2e/smoke.js`
  (full: `node tests/e2e/functional.js`, visual: `node tests/visual/screens.js`, sims: `tests/sim/`).
