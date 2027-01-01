# Toto's Snow Globes · Mèo Toto Tìm Đôi Quả Cầu Tuyết (education game, 2026-12-28)

## Goal
Memory learning game for ages 3–7 (default 4): snow globes stand on the snowy ledges of a carved arctic ice wall. Every round the
globes POP UP out of the snow (springy overshoot, powder puff). A tapped globe hops and its snow SETTLES (frost clears top-down,
the picture shows inside the dome); on a mismatch both shiver, frost creeps back and they SHAKE shut ("shhk-shhk"). Found pairs glow
gold, an ice crystal grows beside each and a glittering snowflake twirls up; a finished wall → a snow goose swings Toto (a kitten in a
teal knitted beanie) on a scarf rope to the next wall; sunny → breezy → rain → rainbow. EN/VI voice. Requirement: `REQUIREMENT.md`.

## Stack
- HTML5 canvas + plain JS on `window.FD` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Forked from `../turtle-jungle-blooms/` (namespace `JB → FD`, storage prefix `fd:`); internal ids keep old names
  (card/clam/stone/leaf/bud = snow globe, ledge/branch = snowy ledge, tree/building = ice wall, fern = ice crystal, butterfly =
  twirling snowflake, bao = Toto, ptero = snow goose, vine/liana = scarf rope, ptero_baby = baby seal, trike = arctic hare,
  dragonfly = puffin, JUNGLE/SEA = ARCTIC). Script order: rng, i18n, content, world, weather, bot, storage, assets, audio, voice,
  input, toto_art, door_art, render, ui, main.
- Owners (DESIGN §4): mechanics `rng/content/world/weather/bot` (+ `MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*`);
  voice & input `i18n/voice/input` (+ `VOICE.md`); artist A `toto_art.js` + `characters/*`, `ui/*`, `icon.svg`
  (`tools/art_toto.py`); artist B `door_art.js` (`tools/door_sheet.js`); environment `env/*`, `particles/*`, `items/*`
  (`tools/art_env.js`, `tools/env_scenes.js`); lead `storage/assets/audio/render/ui/main`, `index.html`, `style.css`,
  `tests/e2e/*`, `tests/visual/*`.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` (wins where they differ) the
  world's real API / `FD.CONFIG` / events / renderer contract, `docs/VOICE.md` the event → line table.
- Kid-friendly and original only; no fail states; every round solvable (content self-checks). Toto never covers a globe; closed
  globes are pixel-identical (no memory cue); the picture only shows once the snow settles.
- Every text key in both `en` and `vi` with identical `{params}`; "Toto" is spoken unchanged in both languages; no user-visible
  word from the DESIGN header ban list (Bin, turtle, jungle, flower, bud, bloom, hornbill, card, season names …; unit + functional
  tests check this). "sea" and "tree" are allowed (whale ↔ sea, owl ↔ pine tree).
- Arctic friends (`FD.ARCTIC`, `FD.ARCTIC_HOMES`; `FD.JUNGLE*` / `FD.SEA*` are aliases) for the animals / size / homes topics;
  the land `FD.ANIMALS` / `FD.WORDS` only for the letter topics. Moods are `sunny, breezy, rain, rainbow` (env file names too).
- URL test flags never saved; storage prefix `fd:`. Loud audio chain + volume setting; all sound synthesized.
- Session soft limit 330 s (`sessionSoftLimit`, playtest 2026-12-28) so a slow 3-year-old stays ≤ 8 min.
- A tap on a globe that can't open right now (mismatch display, peek, deal) still gets a tiny squash + "tk" (main.js `busyNudge`).
- Tests: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/door_art.test.js &&
  node tests/unit/toto_art.test.js && node tests/e2e/smoke.js`; full `node tests/e2e/functional.js`; visual
  `node tests/visual/capture.js <section>`; playtest `node tests/sim/pt_toto.js`.
