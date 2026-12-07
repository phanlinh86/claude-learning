# Tobi's Chalk Dots · Nhím Tobi Nối Chấm Phấn (education game, 2026-12-07)

## Goal
Connect-the-dots game for ages 3–7 (default 4) with Tobi the little hedgehog and his café A-frame chalkboard on a busy
city street, times of day (morning → noon → sunset → starry night), EN/VI voice. Requirement: `REQUIREMENT.md`.
Mechanic family *trace*: tap the next dot or draw a chalk line to it from the pen dot; the hidden picture's outline grows
line by line, the closing line makes it bloom into full colour, then it comes alive and leaves the board (drive / hop /
fly / float / glow). Seq mode (count, letters): every dot numbered / lettered, in order. Pick mode (all other topics): the
next dot shows the asked label among 1–3 decoys.
Play: https://phanlinh86.github.io/claude-learning/projects/education-game/hedgehog-chalk-dots/game/

## Stack
- HTML5 canvas + plain JS on `window.TC` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Fork of `../koala-city-paint/` (state machine, rounds / chapters / Talk time, hints / idle / assist, voice, input,
  storage, loud audio with volume, ui, main, tests), namespace `TC`, storage prefix `tc:`. New: dots / lines / drag /
  chalk world (`world.js`), outlines + `simplify` in `pictures.js`, `chalk_art.js` (board, dots, chalk lines, chalk
  stick, reveal wipe, dust), city `content.js` (seq + pick rounds), ladybug surprise.
- Script order: rng, i18n, pictures, content, world, weather, bot, storage, assets, audio, voice, input, paint_art,
  chalk_art, render, ui, main.
- Render (`render.js`): env recipe from `tools/env_scenes.js` (sky gradient → stars → sun/moon → clouds → far → mid →
  ground + road fill → night lamp glows) → `ChalkArt.drawBoard` (legs, frame, slate, tray, string lights lit at night) →
  Tobi (in front of the board legs; mood frames, blink, talk flaps) → ghost outline right of the sponge band + `drawWipe`
  → chalk lines (`lineAlpha`) → live / retracting finger line → dots (done / pen / future under active / decoy) → the
  picture (`drawReveal` during reveal, then the `w.pic` alive transform about the board's bottom-centre) → ladybug →
  pigeon → the chalk (Tobi's paw when `chalk.state === 'home'`, grip table from `docs/art/tobi_hand.json`, else at
  `w.chalk`) → hint hand → particles (incl. chalk dust) → banner. Title: Tobi waving beside a board with a finished
  chalk star, sunset. Done: the session's pictures parade along the street, confetti.
- Audio (`audio.js`, all synthesized): chalk scratch (band-passed noise + gritty AM), dot tik, connect chime rising with
  n, boing, not-yet hum, close whoosh, reveal glissando, sponge swish, ladybug buzz + "wheee", alive sounds, pigeon,
  music per mood, street ambience. Loud chain: `audioSession 'playback'`, compressor −18 dB / knee 12 / ratio 4 /
  4 ms / 180 ms, ×1.6 makeup × volume.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` the tuned numbers (`TC.CONFIG`),
  `docs/VOICE.md` the event → line table main.js follows (feedback interrupts, praise / hints queue, prompts protected).
- Kid-friendly and original only; no fail states; notYet / already / dragCancel are never mistakes; a seq number out of
  order and a decoy are (they cost a star); kind words name what was tapped, then the goal.
- Every text key in both `en` and `vi`; the helper is "Tobi" (VI titles "Nhím Tobi"; TTS says "Tô Bi" in Vietnamese).
- URL test flags never saved; storage prefix `tc:`. Loud audio chain + volume setting (skill rule); all sound synthesized.
- Touches reach the world only through `TC.Input` (HUD, bubble and menus never reach the canvas).
- `TC.debug` points (`answer()`, `dotScreen`, `penScreen`, `bugScreen`, `pigeonScreen`, `tobiScreen`) are CSS px.
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/pictures.test.js && node tests/e2e/smoke.js`,
  then `node tests/e2e/functional.js` (≈ 20 min — run it alone / in the background, or by groups: `node tests/e2e/functional.js
  pick drag`) and `node tests/e2e/qa/run_all.js` (real CDP touch, ≈ 8 min). Generated output (`tests/out/`, sim `out/`,
  `docs/reports/visual/`) is git-ignored. Fix-pass screenshots: `node tests/visual/fixes.js` → `docs/reports/fixes/`.
