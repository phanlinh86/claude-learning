# Popo's Star Pods · Voi Popo Tìm Đôi Tàu Sao (education game, 2026-12-10)

## Goal
Memory learning game for ages 3–7 (default 4): the cards are round space pods floating in zero-g above docking pads on a
little space station; a tapped pod puffs its thrusters, floats up and twirls about its VERTICAL axis, settling with a soft
spring; its open porthole shows the picture. Popo the baby elephant astronaut leans and points; found pairs glow starlight
gold, a little star sprouts above each docking pad and a shooting sparkle zips up; a finished station → Popo somersaults and
a little rocket swings him on a tether to the next planet; four planets spring → summer → autumn → winter. EN/VI voice.
Requirement: `REQUIREMENT.md`.

## Stack
- HTML5 canvas + plain JS on `window.KC` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Forked from `../panda-dino-stones/` (namespace `BS → KC`, storage prefix `kc:`); pods, station, Popo, rocket, satellite,
  moon bunny, comet, planets, texts and sounds are new; internal ids keep Bao's names (stone/ledge/bao/ptero/trike/dragonfly). Script order: rng, i18n, content, world,
  weather, bot, storage, assets, audio, voice, input, kiki_art, card_art, render, ui, main.
- Owners (DESIGN §4): mechanics `rng/content/world/weather/bot` (+ `MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*`);
  voice & input `i18n/voice/input` (+ `VOICE.md`); artist A `kiki_art.js` + `characters/*`, `ui/*`, `icon.svg`
  (`tools/art_kiki.py`); artist B `card_art.js` (`tools/card_sheet.js`); environment `env/*`, `particles/*`, `items/*`
  (`tools/art_env.js`, `tools/env_scenes.js`); lead `storage/assets/audio/render/ui/main`, `index.html`, `style.css`,
  `tests/e2e/*`, `tests/visual/*`.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` (wins where they differ) the
  world's real API / `KC.CONFIG` / events / renderer contract, `docs/VOICE.md` the event → line table.
- Kid-friendly and original only; no fail states; every round solvable (content self-checks). Popo's arm and body never cover
  a pod; the hatch side of every pod of a station is identical (no memory cue); answer faces only inside the porthole.
- Every text key in both `en` and `vi` with identical `{params}`; bubble "Popo" (vi-VN TTS is sent "Pô Pô"); no user-visible Bao/stone/dino/dig/valley words.
- URL test flags never saved; storage prefix `kc:`. Loud audio chain + volume setting; all sound synthesized.
- Speech: the prompt is protected from when it is queued until it has been spoken (`speakPrompt`); peek / hide / cheer /
  swing lines only when Popo is quiet; the bubble stays hidden during the rocket swing.
- Tests: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/card_art.test.js &&
  node tests/unit/kiki_art.test.js && node tests/e2e/smoke.js`; full `node tests/e2e/functional.js`.
