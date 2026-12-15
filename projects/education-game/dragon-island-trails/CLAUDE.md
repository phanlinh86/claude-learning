# Bon's Treasure Trails · Rồng Bon Vẽ Đường Kho Báu (education game, 2026-12-15)

## Goal
Choose-by-tracing game for ages 3–7 (default 4) with Bon the tiny pirate dragon on Dragon Rock cove, weather
sunny → breezy → rain → rainbow, EN/VI voice. Requirement: `REQUIREMENT.md`.
Mechanic family *trace*: 1–4 glowing dashed routes on a parchment treasure map; the child traces the right one while
**Bon flies above the finger** (spring-follow, pendulum tilt) breathing a golden sparkle trail — a slide along a wrong
route is the mistake, a tap on a start star only names it. Rewards: a flag pops up (colours), a shape island fills
(shapes), N gold coins pop along the numeral, counted aloud (count), an island animal jumps (animals); each ask lights a
lantern on the pier rope; each map ends with Bon's loop-the-loop + sparkle firework.
Play: https://phanlinh86.github.io/claude-learning/projects/education-game/dragon-island-trails/game/

## Stack
- HTML5 canvas + plain JS on `window.DT` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Fork of `../duckling-rain-trails/` (trace engine, state machine, voice, input, storage, loud audio, ui, main, tests),
  namespace `DT`, storage prefix `dt:`. Internal names from the fork are KEPT (bed = map, water = sparkle trail,
  sprouts = twinkles, bud/bloom = flag, pond = shape island, border/planted/plant = lantern rope, splash = loop-the-loop,
  butterfly = seagull, mole/molehill = crab/sand hole) — see `docs/DESIGN.md` §0.1.
- Script order: rng, i18n, trace, content, world, weather, bot, storage, assets, audio, voice, input, map_art, render, ui, main.
- Render: env recipe copied verbatim from `tools/env_scenes.js` → lantern rope + lit lanterns → sand hole + crab → map
  (`MapArt.drawBed`) → map layer in picture px → Bon (perched mood frames, or `_bonFly`: breath cone + `bon_fly/fly2` at
  `w.bon.fly`) → sparkle comet → seagull → ghost hand → front particles → fx → banner.
- Audio (synth): sparkle-breath loop while `world.flowing`, wing whoosh on `bonFly`, sea waves always, gusts when breezy,
  rain loop by `ambient.rain`, island animal calls, firework, music per weather. Loud chain as the skill requires.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` the tuned numbers + events
  (`DT.CONFIG`, flight §14), `docs/VOICE.md` the event → line table main.js follows.
- Kid-friendly and original only; no fail states; nameTap / offTap / offPath / soft are never mistakes. Bon breathes
  sparkles, never fire. Flight never blocks input; a flying Bon is never a poke target.
- Every text key in both `en` and `vi`; the helper is "Bon" (VI titles "Rồng Bon").
- URL test flags never saved; storage prefix `dt:`. Touches reach the world only through `DT.Input`.
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/map_art.test.js &&
  node tests/unit/weather.test.js && node tests/e2e/smoke.js`, then `node tests/e2e/functional.js`.
  Screenshots `node tests/visual/screens.js`. Playtest `node tests/sim/hs_playtest.js`.
