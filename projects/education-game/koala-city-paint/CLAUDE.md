# Kiki Paints the City · Koala Kiki Tô Màu Thành Phố (education game, 2026-11-29)

## Goal
Tap-to-paint game for ages 3–7 (default 4) with Kiki the little koala painter on a busy city sidewalk, times of day
(morning → noon → sunset → starry night), EN/VI voice. Requirement: `REQUIREMENT.md`. Mechanic family *trace*: tap a
part of a line drawing — a paint blob flies from Kiki's brush, splats and the colour fills inside the lines; colours
are paint-by-dot (`matchDot`); the finished picture comes alive (drive / hop / fly / float / glow).

## Stack
- HTML5 canvas + plain JS on `window.KC` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Fork of `../turtle-sea-paint/` (state machine, voice, input, storage, loud audio with volume, ui, main, tests),
  namespace `KC`, storage prefix `kc:`. New: matchDot steps + paint dots, ballistic paint blobs (`w.blobs`), city
  `pictures.js` / `paint_art.js` (wooden easel, paint cans, dots, blobs), city `content.js` (one spare choice per ask),
  times-of-day `weather.js`, pigeon + flower-pot surprises.
- Render (`render.js`): env recipe from `tools/env_scenes.js` (sky gradient → stars → sun/moon → clouds → far → mid →
  ground + road fill → night lamp glows), easel → pot → Kiki (in front of the easel legs) → picture (w.pic transform
  about its bottom-centre, glow overlay) → cans → splats → blobs → pigeon → brush (Kiki's paw, `docs/art/kiki_hand.json`)
  → hint hand → particles. Title: Kiki waving + a painted bus; done: the session gallery.
- Script order: rng, i18n, pictures, content, world, weather, bot, storage, assets, audio, voice, input, paint_art, render, ui, main.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` the tuned numbers (`KC.CONFIG`),
  `docs/VOICE.md` the event → line table main.js follows.
- Kid-friendly and original only; no fail states; needPaint / notThis / already are never mistakes; kind words name what
  was tapped, then the goal. Every colour / animal ask keeps ≥ 1 spare choice (playtest P1).
- Every text key in both `en` and `vi`; the helper is "Kiki" (VI titles "Koala Kiki"; TTS says "Ki Ki" in Vietnamese).
- URL test flags never saved; storage prefix `kc:`. Loud audio chain + volume setting (skill rule); all sound synthesized.
- Prompts are protected; feedback may interrupt, praise / hints queue; the roundDone praise only on a chapter's last 3★ picture.
- Taps reach the world only through `KC.Input` (HUD, bubble and menus never reach the canvas).
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/pictures.test.js && node tests/e2e/smoke.js`.
