# Toto's Barn Doors · Voi Toto Tìm Đôi Cửa Nhà Kho (education game, 2027-01-01)

## Goal
Memory learning game for ages 3–7 (default 4): little barn hatches with two swing doors stand on the window sills of a big red
barn wall. Every round the hatches POP UP out of the straw (springy overshoot, hay puff). A tapped hatch hops, the latch lifts and
BOTH DOORS SWING OPEN (overshoot + creak) to show the picture in a warm hay nook; on a mismatch both droop half-shut and shiver,
then swing shut with a wooden clack. Found pairs glow gold, a sunflower grows beside each and a butterfly flutters up; a finished
barn → the doors clap, Toto (a baby elephant in a straw hat) trumpets "Pa-oo!" and a stork swings him on a rope swing to the next
barn; sunny → breezy → rain → rainbow. EN/VI voice. Requirement: `REQUIREMENT.md`.

## Stack
- HTML5 canvas + plain JS on `window.FD` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Forked from `../kitten-arctic-globes/` (namespace `YG → FD`, storage prefix `fd:`); internal ids keep old names
  (card/clam/globe/leaf/bud = barn hatch, ledge/branch = window sill, tree/building = barn wall, fern = sunflower, butterfly =
  butterfly, bao = Toto, ptero = stork, vine/liana = rope swing, ptero_baby = piglet, trike = lamb, dragonfly = ladybird,
  ARCTIC/JUNGLE/SEA = aliases of FARM). Script order: rng, i18n, content, world, weather, bot, storage, assets, audio, voice,
  input, toto_art, door_art, render, ui, main.
- Owners (DESIGN §4): mechanics `rng/content/world/weather/bot` (+ `MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*`);
  voice & input `i18n/voice/input` (+ `VOICE.md`); artist A `toto_art.js` + `characters/*`, `ui/*`, `icon.svg`
  (`tools/art_toto.py`); artist B `door_art.js` (`tools/door_sheet.js`); environment `env/*`, `particles/*`, `items/*`
  (`tools/art_env.js`, `tools/env_scenes.js`); lead `storage/assets/audio/render/ui/main`, `index.html`, `style.css`,
  `tests/e2e/*`, `tests/visual/*`.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` (wins where they differ) the
  world's real API / `FD.CONFIG` / events / renderer contract, `docs/VOICE.md` the event → line table.
- Kid-friendly and original only; no fail states; every round solvable (content self-checks). Toto never covers a hatch; closed
  hatches are pixel-identical (no memory cue); the picture only shows once the doors are open (open ≥ 0.35).
- Every text key in both `en` and `vi` with identical `{params}`; "Toto" is spoken unchanged in both languages; no user-visible
  word from the DESIGN header ban list (Yuki, kitten, globe, snow, ice, arctic, penguin, card, season names …; unit + functional
  tests check this). "flower", "sunflower", "butterfly", "tree" are allowed.
- Farm friends (`FD.FARM` cow, pig, hen, duck, dog, rabbit; `FD.FARM_HOMES` barn, mud, coop, pond, kennel, hutch) for the animals /
  size / homes topics; `FD.THINGS` tractor, bucket, boot, ball, kite, can; `FD.ANIMALS` / `FD.WORDS` only for the letter topics.
  Moods are `sunny, breezy, rain, rainbow` (env file names too).
- URL test flags never saved; storage prefix `fd:`. Loud audio chain + volume setting; all sound synthesized.
- Session soft limit 330 s with `sessionMinRounds 1` and `thirdTapAfter 1.45` (playtest 2027-01-01).
- Critters stand on something: the piglet perches on the barn roof, else on the grass line (no spots in the air; visual QA P1).
- Tests: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/door_art.test.js &&
  node tests/unit/toto_art.test.js && node tests/e2e/smoke.js`; full `node tests/e2e/functional.js`; visual
  `node tests/visual/capture.js <section>`; playtest `node tests/sim/pt_toto.js`, reveal timing `node tests/sim/pt_reveal.js`.
