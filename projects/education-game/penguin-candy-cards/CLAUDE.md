# Kiki's Candy Cards · Cánh Cụt Kiki Lật Thẻ Kẹo (education game, 2026-12-14)

## Goal
Memory learning game for ages 3–7 (default 4): square sugar-cookie cards stand on wafer shelves in a Candy Village shop
window. Every round Kiki the little candy-maker penguin deals the cards (ballistic arcs, spin, slap). A touched card flips
WHERE IT WAS TOUCHED (side → about the vertical axis, top/bottom → about the horizontal axis), with real gravity: hop, land
"tock", squash, rock. Found pairs glow candy-gold, a lollipop pops up beside each and a wrapped sweet zips up; a finished
shelf → Kiki belly-flops and cotton-candy balloons swing her to the next shop; seasons spring → summer → autumn → winter.
EN/VI voice. Requirement: `REQUIREMENT.md`.

## Stack
- HTML5 canvas + plain JS on `window.KC` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Forked from `../elephant-space-pods/` (namespace `SP → KC`, storage prefix `kc:`); internal ids keep the old names
  (stone/pod = card, ledge/rail = shelf, bao = Kiki, ptero = balloons, ptero_baby = bluebird, trike = lamb, dragonfly =
  lollipop butterfly). Script order: rng, i18n, content, world, weather, bot, storage, assets, audio, voice, input, kiki_art,
  card_art, render, ui, main.
- Owners (DESIGN §4): mechanics `rng/content/world/weather/bot` (+ `MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*`);
  voice & input `i18n/voice/input` (+ `VOICE.md`); artist A `kiki_art.js` + `characters/*`, `ui/*`, `icon.svg`
  (`tools/art_kiki.py`); artist B `card_art.js` (`tools/card_sheet.js`); environment `env/*`, `particles/*`, `items/*`
  (`tools/art_env.js`, `tools/env_scenes.js`); lead `storage/assets/audio/render/ui/main`, `index.html`, `style.css`,
  `tests/e2e/*`, `tests/visual/*`.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` (wins where they differ) the
  world's real API / `KC.CONFIG` / events / renderer contract, `docs/VOICE.md` the event → line table.
- Kid-friendly and original only; no fail states; every round solvable (content self-checks). Kiki never covers a card; the
  back of every card is identical (no memory cue); faces only on the cream front panel.
- Every text key in both `en` and `vi` with identical `{params}`; bubble "Kiki" (vi-VN TTS is sent "Ki Ki"); no
  user-visible Popo/pod/planet/space/rocket/station words (unit + functional tests check this).
- URL test flags never saved; storage prefix `kc:`. Loud audio chain + volume setting; all sound synthesized.
- Speech: the prompt is protected from when it is queued until it has been spoken (`speakPrompt`); deal / peek / hide /
  cheer / swing lines only when Kiki is quiet; the bubble stays hidden during the balloon swing.
- Tests: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/card_art.test.js &&
  node tests/unit/kiki_art.test.js && node tests/e2e/smoke.js`; full `node tests/e2e/functional.js`.
