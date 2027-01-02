# Mika's Garden Rocket · Tên Lửa Vườn Nhà Của Gấu Túi Mika (education game, 2027-01-02)

## Goal
Rocket-flight learning game for ages 3–7 (default 4) with Mika the little grey koala (flower-pot helmet, teal scarf) and her
zinc watering-can rocket on the tree-stump deck of a cosy rainy-day back garden, spring (showers) → summer → autumn (drizzle)
→ winter (snow), EN/VI voice. Requirement: `REQUIREMENT.md`. Mechanic family *path*: 2–3 giant garden flowers grow up on
springy stems from behind the hedge; the child taps the ONE right flower; the rocket aims ("Three, two, one, go!"), flies a
smooth curve and docks beside the thing on the flower's centre disc (`landSideK` 0.42·S); the other flowers fold up and duck
back, the thing floats into a glass jar lantern on the garden string at the pergola (collected in order) and the visited flower
closes to a half-open glowing bud (stepping stone); the rocket hops on from there, leaving a sparkle trail. Finale: the trail
lights up stop by stop while the jars are counted, Mika loops-the-loop home, sparkles burst; a season wipe clears the round.

## Stack
- HTML5 canvas + plain JS on `window.KG` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Started as a copy of `../bunny-city-rocket/` (Bibo's City Rocket), renamed `BC → KG`, storage prefix `kg:`; re-themed to the
  garden (DESIGN §00 GARDEN DELTA has the name map: Bibo → Mika (koala), pigeon → robin, squirrel → possum, carrots →
  strawberries, CityArt → GardenArt, obj kite → can, drum → boot). Internal names `canopyY`, `vine`, `isle`, `lianas`,
  `lantern`, `stones` are kept and mean the hedge top, the jar string, the giant flower, the washing line, a jar, the buds.
- Flowers: `drawIsle` gets `stem` (render: down to `canopyY + 40`), `fold` (world: 1 → 0 on rise, 0 → 1 on sink, 0.55 stone)
  and `wet`; placement keeps the petals apart (`CONFIG.visK` 0.75, `visPad` 6 at relax levels 0–1) and the hit circle is wider
  (`hitK` 0.75; the last relax level spaces by `sepK` 0.6 and taps go to the nearest flower).
- Rain: `weather.js` rain/splash particles + `ambient.rain` (render `_rainP`, sky dim, GardenArt puddles, audio patter).
- Modules by owner (DESIGN §5): mechanics engineer `rng.js` / `content.js` / `world.js` / `weather.js` / `bot.js`
  (+ `MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*`); voice & input engineer `i18n.js` / `voice.js` / `input.js`
  (+ `VOICE.md`, `tests/unit/i18n_voice.test.js`); character artist A `characters/*` / `icon.svg` / `mika_points.js`
  (`tools/art_mika.py`); character artist B `isle_art.js` (`KG.IsleArt`, + `tests/unit/isle_art.test.js`); environment
  artist `env/*` / `particles/*` / `garden_art.js` (`KG.GardenArt`, `tools/art_env.js`, `tools/env_scenes.js` = the env
  RECIPE copied verbatim into `render.js`); **integrator** `storage.js` / `assets.js` / `audio.js` / `render.js` / `ui.js` /
  `main.js` / `index.html` / `style.css` / `manifest.webmanifest` / `tests/e2e/*`.
- Render order (`render.js`): sky → stars → sun / moon → clouds → far → mid (mood crossfade) → overhead wires (not on the title) → back particles →
  trail (+ finale spark) → isles + stones back-to-front by y (rising flowers grow up from behind the hedge; stems end behind it) → hedge, fence, lawn + Mika's stump, shed and pergola
  (GardenArt) → platform → vine + jars → home badges → robin / possum / snowflakes → flying thing → aim curve → puffs →
  rocket (flame → rocket_back → Mika ride frame → rocket_front, sizes from `layout.rocketS`) → hint hand → front particles →
  fx → season wipe → banner.
- Script order: rng, i18n, content, mika_points, world, weather, bot, storage, assets, audio, voice, input, isle_art,
  garden_art, render, ui, main.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` (wins where they differ) the
  world's real API, `KG.CONFIG`, events and render contract, `docs/VOICE.md` the event → line table main.js follows;
  integration decisions in `docs/reports/integration.md`.
- Kid-friendly and original only; no fail states; soft taps, surprise taps and Mika taps are never mistakes; a wrong isle
  wobbles, kind words name what was tapped, then the goal. Exactly one target per flight (content self-checks), a new picture
  per flight (age-3 animals: a new distractor each flight). An assisted round (4 no-progress presses) gets ≤ 2★; a soft press
  ≤ 70 px from a surprise is no no-progress press. The rocket docks BESIDE the thing (`world.landPt`); during collect the thing
  is drawn after the rocket and hops 0.45·itemH.
- Colour pairs below age 5: never blue+purple, red+green, yellow+orange, green+orange, red+orange in one round; no pink.
  Mika (grey koala, terracotta pot, teal scarf), the garden, the watering-can rocket and the flowers never use an answer colour.
- Every text key in both `en` and `vi` with identical `{params}`; the helper is "Mika", a girl koala (VI "Gấu túi Mika"); the targets are "giant flowers" / "bông hoa khổng lồ", the jars "jars" / "chiếc lọ thủy tinh".
- URL test flags never saved; storage prefix `kg:`. Loud audio chain + volume setting (skill rule); all sound synthesized.
- Speech policy (VOICE §3): prompts and `next` reminders protected (`speakPrompt`; the question the child just answered loses its
  guard at `right`); at `aim` ONLY the countdown through `Voice.sayLiftoff` (noCut, may cut the answered prompt, stale after 1.0 s;
  the rocket leaves 1.3 s later); the name line ("A red watering can!") at `dock` (not in countSel), never cut; the bubble shows a line
  when it really starts (`Voice.onStart`); count
  lines (countSel collect `sayCountUp(n, 'strawberries')`, finale `sayCountUp(n, 'lanterns')` / a chapter's first `sayFinale`)
  ONE line each, queued + never cut; no lantern line while another flight or the finale follows; `rise` / `dock` / `loop` /
  `wipe` / surprises rare and droppable; `weather.windSource = world`.
- Touches reach the world only through `KG.Input` (`down/move/up(x, y, ev)` — two numbers in logical px; HUD, speech bubble
  and menus never reach the canvas); one active finger, no `rapidTaps`. The DOM speech bubble sits exactly at
  `world.layout.bubble`; it (and the HUD) steps back whenever the rocket is under it (flying or docked).
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/isle_art.test.js && node tests/e2e/smoke.js`
  (full: `node tests/e2e/functional.js` and `node tests/e2e/theme_voice.js` (surprises with sound on) — 4 device shapes + 10 bot sessions, ages 3–7 × EN/VI, every tap a real CDP touch;
  visual QA: `node tests/e2e/screens.js`; playtest sims: `tests/sim/`).
