# Bobo's Jungle Rocket · Tên Lửa Rừng Xanh Của Gấu Bobo (education game, 2026-12-01)

## Goal
Rocket-flight learning game for ages 3–7 (default 4) with Bobo the little sun bear in his jungle treehouse, morning → noon →
sunset → starry night, EN/VI voice. Requirement: `REQUIREMENT.md`. Mechanic family *path*: 2–3 sky-isles rise out of the
treetops; the child taps the ONE right isle; the bamboo rocket aims ("Three, two, one, go!"), flies a smooth curve and docks
beside it on the pad's rim (`landSideK` 0.42·S; one tap, nothing to hold); the other isles sink, the thing floats into a leaf lantern on the treehouse vine (collected in order) and the
isle becomes a glowing stepping stone; the rocket hops on from there, leaving a firefly trail. Finale: the trail lights up
stop by stop while the lanterns are counted, Bobo loops-the-loop home, fireflies burst; big leaves wipe the round.

## Stack
- HTML5 canvas + plain JS on `window.BJ` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Started as a copy of `../duckling-camp-rocket/` (state machine, voice, input, storage, loud audio with volume, ui, main,
  tests), namespace `DK → BJ`, storage prefix `bj:`. The camp meadow was replaced by the jungle sky.
- Modules by owner (DESIGN §5): mechanics engineer `rng.js` / `content.js` / `world.js` / `weather.js` / `bot.js`
  (+ `MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*`); voice & input engineer `i18n.js` / `voice.js` / `input.js`
  (+ `VOICE.md`, `tests/unit/i18n_voice.test.js`); character artist A `characters/*` / `icon.svg` / `bobo_points.js`
  (`tools/art_bobo.py`); character artist B `isle_art.js` (`BJ.IsleArt`, + `tests/unit/isle_art.test.js`); environment
  artist `env/*` / `particles/*` / `canopy_art.js` (`BJ.CanopyArt`, `tools/art_env.js`, `tools/env_scenes.js` = the env
  RECIPE copied verbatim into `render.js`); **integrator** `storage.js` / `assets.js` / `audio.js` / `render.js` / `ui.js` /
  `main.js` / `index.html` / `style.css` / `manifest.webmanifest` / `tests/e2e/*`.
- Render order (`render.js`): sky → stars → sun / moon → clouds → far → mid (mood crossfade) → lianas → back particles →
  trail (+ finale spark) → isles + stones back-to-front by y (rising ones emerge from behind the canopy) → canopy + treehouse
  (CanopyArt) → platform → vine + lanterns → home badges → toucan / gibbon / fireflies → flying thing → aim curve → puffs →
  rocket (flame → rocket_back → Bobo ride frame → rocket_front, sizes from `layout.rocketS`) → hint hand → front particles →
  fx → leaf wipe → banner.
- Script order: rng, i18n, content, bobo_points, world, weather, bot, storage, assets, audio, voice, input, isle_art,
  canopy_art, render, ui, main.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` (wins where they differ) the
  world's real API, `BJ.CONFIG`, events and render contract, `docs/VOICE.md` the event → line table main.js follows;
  integration decisions in `docs/reports/integration.md`.
- Kid-friendly and original only; no fail states; soft taps, surprise taps and Bobo taps are never mistakes; a wrong isle
  wobbles, kind words name what was tapped, then the goal. Exactly one target per flight (content self-checks), a new picture
  per flight (age-3 animals: a new distractor each flight). An assisted round (4 no-progress presses) gets ≤ 2★; a soft press
  ≤ 70 px from a surprise is no no-progress press. The rocket docks BESIDE the thing (`world.landPt`); during collect the thing
  is drawn after the rocket and hops 0.45·itemH.
- Colour pairs below age 5: never blue+purple, red+green, yellow+orange, green+orange, red+orange in one round; no pink.
  Bobo (cocoa + cream), the jungle, the rocket and the isles never use an answer colour.
- Every text key in both `en` and `vi` with identical `{params}`; the helper is "Bobo" (VI titles "Gấu Bobo").
- URL test flags never saved; storage prefix `bj:`. Loud audio chain + volume setting (skill rule); all sound synthesized.
- Speech policy (VOICE §3): prompts and `next` reminders protected (`speakPrompt`; the question the child just answered loses its
  guard at `right`); at `aim` ONLY the countdown through `Voice.sayLiftoff` (noCut, may cut the answered prompt, stale after 1.0 s;
  the rocket leaves 1.3 s later); the name line ("A red kite!") at `dock` (not in countSel), never cut; the bubble shows a line
  when it really starts (`Voice.onStart`); count
  lines (countSel collect `sayCountUp(n, 'coconuts')`, finale `sayCountUp(n, 'lanterns')` / a chapter's first `sayFinale`)
  ONE line each, queued + never cut; no lantern line while another flight or the finale follows; `rise` / `dock` / `loop` /
  `wipe` / surprises rare and droppable; `weather.windSource = world`.
- Touches reach the world only through `BJ.Input` (`down/move/up(x, y, ev)` — two numbers in logical px; HUD, speech bubble
  and menus never reach the canvas); one active finger, no `rapidTaps`. The DOM speech bubble sits exactly at
  `world.layout.bubble`; it (and the HUD) steps back whenever the rocket is under it (flying or docked).
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/isle_art.test.js && node tests/e2e/smoke.js`
  (full: `node tests/e2e/functional.js` — 4 device shapes + 10 bot sessions, ages 3–7 × EN/VI, every tap a real CDP touch;
  visual QA: `node tests/e2e/screens.js`; playtest sims: `tests/sim/`).
