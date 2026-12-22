# Bibo's City Rocket · Tên Lửa Thành Phố Của Thỏ Bibo (education game, 2026-12-22)

## Goal
Rocket-flight learning game for ages 3–7 (default 4) with Bibo the little cream bunny and her tin toy rocket on the roof of her
apartment building on a busy city street, spring → summer → autumn → winter, EN/VI voice. Requirement: `REQUIREMENT.md`. Mechanic family *path*: 2–3 floating rooftop isles rise up behind the
shop roofs; the child taps the ONE right isle; the tin rocket aims ("Three, two, one, go!"), flies a smooth curve and docks
beside it on the pad's rim (`landSideK` 0.42·S; one tap, nothing to hold); the other isles sink, the thing floats into a paper lantern on the string from Bibo's balcony (collected in order) and the
isle becomes a glowing stepping stone; the rocket hops on from there, leaving a sparkle trail. Finale: the trail lights up
stop by stop while the lanterns are counted, Bibo loops-the-loop home, sparkles burst; a season wipe (petals / sun sparkles / leaves / snowflakes) clears the round.

## Stack
- HTML5 canvas + plain JS on `window.BC` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Started as a copy of `../bear-jungle-rocket/` (Bobo's Jungle Rocket, itself from `../duckling-camp-rocket/`), namespace
  `BJ → BC`, storage prefix `bc:`; re-themed to the city (DESIGN §0 CITY DELTA has the name map: toucan → pigeon, gibbon →
  squirrel, fireflies surprise → winter snowflakes, coconuts → carrots, mushroom → umbrella, CanopyArt → CityArt, moods →
  seasons). Internal names `canopyY`, `vine`, `isle`, `lianas` are kept and mean the shop roofline, the lantern cord, the
  rooftop isle and the overhead street wires.
- Modules by owner (DESIGN §5): mechanics engineer `rng.js` / `content.js` / `world.js` / `weather.js` / `bot.js`
  (+ `MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*`); voice & input engineer `i18n.js` / `voice.js` / `input.js`
  (+ `VOICE.md`, `tests/unit/i18n_voice.test.js`); character artist A `characters/*` / `icon.svg` / `bibo_points.js`
  (`tools/art_bibo.py`); character artist B `isle_art.js` (`BC.IsleArt`, + `tests/unit/isle_art.test.js`); environment
  artist `env/*` / `particles/*` / `city_art.js` (`BC.CityArt`, `tools/art_env.js`, `tools/env_scenes.js` = the env
  RECIPE copied verbatim into `render.js`); **integrator** `storage.js` / `assets.js` / `audio.js` / `render.js` / `ui.js` /
  `main.js` / `index.html` / `style.css` / `manifest.webmanifest` / `tests/e2e/*`.
- Render order (`render.js`): sky → stars → sun / moon → clouds → far → mid (mood crossfade) → overhead wires (not on the title) → back particles →
  trail (+ finale spark) → isles + stones back-to-front by y (rising ones emerge from behind the shops) → street + Bibo's building
  (CityArt) → platform → vine + lanterns → home badges → pigeon / squirrel / snowflakes → flying thing → aim curve → puffs →
  rocket (flame → rocket_back → Bibo ride frame → rocket_front, sizes from `layout.rocketS`) → hint hand → front particles →
  fx → season wipe → banner.
- Script order: rng, i18n, content, bibo_points, world, weather, bot, storage, assets, audio, voice, input, isle_art,
  city_art, render, ui, main.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` (wins where they differ) the
  world's real API, `BC.CONFIG`, events and render contract, `docs/VOICE.md` the event → line table main.js follows;
  integration decisions in `docs/reports/integration.md`.
- Kid-friendly and original only; no fail states; soft taps, surprise taps and Bibo taps are never mistakes; a wrong isle
  wobbles, kind words name what was tapped, then the goal. Exactly one target per flight (content self-checks), a new picture
  per flight (age-3 animals: a new distractor each flight). An assisted round (4 no-progress presses) gets ≤ 2★; a soft press
  ≤ 70 px from a surprise is no no-progress press. The rocket docks BESIDE the thing (`world.landPt`); during collect the thing
  is drawn after the rocket and hops 0.45·itemH.
- Colour pairs below age 5: never blue+purple, red+green, yellow+orange, green+orange, red+orange in one round; no pink.
  Bibo (cream bunny, cream helmet, caramel scarf), the city, the tin rocket and the isles never use an answer colour.
- Every text key in both `en` and `vi` with identical `{params}`; the helper is "Bibo", a girl bunny (VI "Thỏ Bibo"); the floating isles are "rooftops" / "mái nhà" only.
- URL test flags never saved; storage prefix `bc:`. Loud audio chain + volume setting (skill rule); all sound synthesized.
- Speech policy (VOICE §3): prompts and `next` reminders protected (`speakPrompt`; the question the child just answered loses its
  guard at `right`); at `aim` ONLY the countdown through `Voice.sayLiftoff` (noCut, may cut the answered prompt, stale after 1.0 s;
  the rocket leaves 1.3 s later); the name line ("A red kite!") at `dock` (not in countSel), never cut; the bubble shows a line
  when it really starts (`Voice.onStart`); count
  lines (countSel collect `sayCountUp(n, 'carrots')`, finale `sayCountUp(n, 'lanterns')` / a chapter's first `sayFinale`)
  ONE line each, queued + never cut; no lantern line while another flight or the finale follows; `rise` / `dock` / `loop` /
  `wipe` / surprises rare and droppable; `weather.windSource = world`.
- Touches reach the world only through `BC.Input` (`down/move/up(x, y, ev)` — two numbers in logical px; HUD, speech bubble
  and menus never reach the canvas); one active finger, no `rapidTaps`. The DOM speech bubble sits exactly at
  `world.layout.bubble`; it (and the HUD) steps back whenever the rocket is under it (flying or docked).
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/isle_art.test.js && node tests/e2e/smoke.js`
  (full: `node tests/e2e/functional.js` and `node tests/e2e/theme_voice.js` (surprises with sound on) — 4 device shapes + 10 bot sessions, ages 3–7 × EN/VI, every tap a real CDP touch;
  visual QA: `node tests/e2e/screens.js`; playtest sims: `tests/sim/`).
