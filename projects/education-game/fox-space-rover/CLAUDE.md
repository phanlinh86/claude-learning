# Rin's Moon Rover · Cáo Rin Lái Xe Vũ Trụ (education game, 2026-12-16)

## Goal
"Maze ride" learning game (mechanic family *path*) for ages 3–7 (default 4): Rin the baby fox astronaut drives a moon rover
along a branching moon road from her rocket base to the right dome on a little planet. Four planets = spring → summer →
autumn → winter, low-gravity motion, EN/VI voice. Requirement: `REQUIREMENT.md`.

## Stack
- HTML5 canvas + plain JS on `window.MR` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Started as a copy of `../elephant-bakery-delivery/` (namespace `BD → MR`, `tupi → rin`, storage prefix `mr:`); code
  identifiers kept (cart = rover, house = dome, table = planet ground, wall = sky band, bakery = rocket base, cookies = counting
  stars, mouse = crater robot, bird = shooting star) — see DESIGN §0.
- Modules by owner (DESIGN §5): mechanics `rng.js` / `content.js` / `world.js` (+ `MR.Roads` map generator) / `weather.js` /
  `bot.js`; voice & input `i18n.js` / `voice.js` / `input.js`; character artist A `characters/*`, `icon.svg`, `rin_points.js`
  (`tools/art_rin.py`); character artist B `house_art.js` (`MR.HouseArt`); environment artist `env/*`, `particles/*`,
  `table_art.js` (`MR.TableArt`: planet ground, moon roads, sky band, rocket base); integrator `storage.js` / `assets.js` / `audio.js` /
  `render.js` / `ui.js` / `main.js` / `index.html` / `style.css` / `tests/e2e/*`.
- Script order: rng, i18n, content, rin_points, world, weather, bot, storage, assets, audio, voice, input, house_art,
  table_art, render, ui, main.

## Rules
- `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` (wins where they differ) the world's real API, `docs/VOICE.md` the
  event → line table main.js follows.
- No fail states; the cart never leaves the road; a wrong dome shakes its head kindly and the rover backs up to the fork;
  taps on the rover beep (never a drive); every order matches exactly one house (content self-checks).
- Colour pairs below age 5: never blue+purple, red+green, yellow+orange, green+orange, red+orange; no pink. Ground, roads,
  Rin, rover and base never use an answer colour.
- Every text key in both `en` and `vi` with identical `{params}`. URL test flags never saved. Loud audio chain + volume.
- Touches reach the world only through `MR.Input` (two numbers in logical px; HUD / bubble / menus never reach the canvas).
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/house_art.test.js && node tests/e2e/smoke.js`
  (full: `node tests/e2e/functional.js`).
