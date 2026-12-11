# Bibi's Rain Trails · Vịt Bibi Dẫn Nước Tưới Vườn (education game, 2026-12-11)

## Goal
Choose-by-tracing game for ages 3–7 (default 4) with Bibi the little duckling in a rainy back garden, times of day
(morning drizzle → noon rain shower → sunset rainbow → starry night), EN/VI voice. Requirement: `REQUIREMENT.md`.
Mechanic family *trace*: 1–4 glowing raindrop paths on a sandy garden bed; the child traces the right one (water runs
under the finger, sprouts pop) — a slide along a wrong path is the mistake, a tap on a start only names it. Rewards: a bud
opens (colours), a shape pond fills (shapes), N flowers pop along the numeral, counted aloud (count), a garden animal hops
(animals); each ask plants a flower in the flower box; each bed ends with Bibi's puddle splash.
Play: https://phanlinh86.github.io/claude-learning/projects/education-game/duckling-rain-trails/game/

## Stack
- HTML5 canvas + plain JS on `window.RT` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Fork of `../panda-bakery-icing/` (trace engine, state machine, voice, input, storage, loud audio, ui, main, tests),
  namespace `RT`, storage prefix `rt:`; outdoor env recipe + weather API from `../hedgehog-chalk-dots/`.
- Script order: rng, i18n, trace, content, world, weather, bot, storage, assets, audio, voice, input, garden_art, render, ui, main.
- Render (`render.js`): env recipe copied verbatim from `tools/env_scenes.js` (sky → stars → sun/moon → clouds + rain
  clouds → rainbow → far / mid / ground tiles crossfading per mood → gate lanterns at night → tint) → back particles →
  flower box (one planter per slot row) + planted flowers → molehill + mole → bed (`GardenArt.drawBed`) → bed layer in
  picture px (column plates, ponds, water, guides, sprouts, goals, count flowers, picture, raindrop head) → Bibi (mood
  frames, blink, talk flaps, splash jump + squash) → flying flower → butterfly → ghost hand → front particles (rain) → fx →
  banner. Guides get `screenScale` in CSS px per picture px so the start drop / dots have a minimum size on phones.
- Audio (`audio.js`, all synthesized): water trickle loop while `world.flowing` (+ bubbly blips), plip, sprout pip, bloom,
  pond bloop, count chime, animal calls, boing, plant pat, splash, flutter, mole, rain ambience by `ambient.rain`, night
  crickets, music per time of day. Loud chain: `audioSession 'playback'`, compressor −18 dB / knee 12 / ratio 4 / 4 ms /
  180 ms, ×1.6 makeup × volume.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` the tuned numbers + events
  (`RT.CONFIG`), `docs/VOICE.md` the event → line table main.js follows.
- Kid-friendly and original only; no fail states; nameTap / offTap / offPath / soft are never mistakes; only a slide of
  ≥ `wrongSlide` along a wrong path (measured from where the finger landed) costs a star. main.js sets
  `world.cfg.nameTapMove` / `wrongSlide` from CSS px after every resize (phones have tiny logical px).
- Every text key in both `en` and `vi`; the helper is "Bibi" (VI titles "Vịt Bibi"; TTS says "Bi Bi" in Vietnamese).
- Count chapter: traceDone praise is bubble-only (voice stopped) so every count word is heard.
- URL test flags never saved; storage prefix `rt:`. Touches reach the world only through `RT.Input`.
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/garden_art.test.js &&
  node tests/unit/weather.test.js && node tests/e2e/smoke.js`, then `node tests/e2e/functional.js` (≈ 7 min; groups by
  name). Screenshots `node tests/visual/screens.js` (→ `docs/reports/visual/`, git-ignored). Playtest
  `node tests/sim/hs_playtest.js`.
