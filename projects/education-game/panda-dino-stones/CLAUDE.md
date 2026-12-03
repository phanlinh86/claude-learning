# Bao's Dino Stones · Gấu Trúc Bảo Tìm Đôi Đá Khủng Long (education game, 2026-12-03)

## Goal
Memory learning game for ages 3–7 (default 4): the cards are round fossil stones resting on rock ledges of a dinosaur dig;
a tapped stone hops, somersaults about its horizontal axis, lands with dust and rocks; inside is a geode with the picture.
Bao the little panda explorer leans and points; found pairs glow amber, a fern unfurls and a dragonfly zips off; a finished
dig site → Bao somersaults and a pterosaur swings him on a rope to the next dig; seasons spring → summer → autumn → winter.
EN/VI voice. Requirement: `REQUIREMENT.md`.

## Stack
- HTML5 canvas + plain JS on `window.BS` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Forked from `../monkey-jungle-leaves/` (namespace `LL → BS`, storage prefix `bs:`); stones, dig site, Bao, dinos, valley,
  content (topic `homes`, from `../giraffe-city-windows/`) and sounds are new. Script order: rng, i18n, content, world,
  weather, bot, storage, assets, audio, voice, input, bao_art, stone_art, render, ui, main.
- Owners (DESIGN §4): mechanics `rng/content/world/weather/bot` (+ `MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*`);
  voice & input `i18n/voice/input` (+ `VOICE.md`); artist A `bao_art.js` + `characters/*`, `ui/*`, `icon.svg`
  (`tools/art_bao.py`); artist B `stone_art.js` (`tools/stone_sheet.js`); environment `env/*`, `particles/*`, `items/*`
  (`tools/art_env.js`, `tools/env_scenes.js`); lead `storage/assets/audio/render/ui/main`, `index.html`, `style.css`,
  `tests/e2e/*`, `tests/visual/*`.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` (wins where they differ) the
  world's real API / `BS.CONFIG` / events / renderer contract, `docs/VOICE.md` the event → line table.
- Kid-friendly and original only; no fail states; every round solvable (content self-checks). Bao's arm and body never cover
  a stone; the top side of every stone of a site is identical (no memory cue); answer faces only inside the geode.
- Every text key in both `en` and `vi` with identical `{params}`; bubble "Bao" / "Bảo".
- URL test flags never saved; storage prefix `bs:`. Loud audio chain + volume setting; all sound synthesized.
- Speech: the prompt is protected from when it is queued until it has been spoken (`speakPrompt`); peek / hide / cheer /
  swing lines only when Bao is quiet.
- Tests: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/stone_art.test.js &&
  node tests/unit/bao_art.test.js && node tests/e2e/smoke.js`; full `node tests/e2e/functional.js`.
