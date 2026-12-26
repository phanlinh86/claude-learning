# Bubu's Teacup Boat · Thuyền Tách Trà Của Koala Bubu (education game, 2026-12-26)

## Goal
"Maze ride" learning game (mechanic family *path*) for ages 3–7 (default 4): Bubu the baby koala baker steers a teacup boat
along a branching milk canal on a bakery counter, from the milk jug to the right cupcake house. Four chapters = sunny →
breezy → rain → rainbow (seen in the bakery window), floating boat motion, EN/VI voice. Requirement: `REQUIREMENT.md`.

## Stack
- HTML5 canvas + plain JS on `window.KB` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Started as a copy of `../fox-space-rover/` (namespace `MR → KB`, `rin → bubu`, storage prefix `kb:`); code identifiers
  kept (cart = teacup boat, wheel = biscuit paddle wheel, road = milk canal, house = cupcake house, table = counter, wall = back
  wall + window, bakery = milk-jug dock, cookies = counting strawberries, mouse = hamster in a tea tin, bird = sparrow,
  snow = milk bubbles in the rainbow chapter) — see DESIGN §0. Mood keys are `sunny|breezy|rain|rainbow`.
- Modules by owner (DESIGN §5): mechanics `rng.js` / `content.js` / `world.js` (+ `KB.Roads` map generator) / `weather.js` /
  `bot.js`; voice & input `i18n.js` / `voice.js` / `input.js`; character artist A `characters/*`, `icon.svg`, `bubu_points.js`
  (`tools/art_bubu.py`); character artist B `house_art.js` (`KB.HouseArt`); environment artist `env/*`, `particles/*`,
  `table_art.js` (`KB.TableArt`: counter, milk canal, back wall + window, jug dock); integrator `storage.js` / `assets.js` / `audio.js` /
  `render.js` / `ui.js` / `main.js` / `index.html` / `style.css` / `tests/e2e/*`.
- Script order: rng, i18n, content, bubu_points, world, weather, bot, storage, assets, audio, voice, input, house_art,
  table_art, render, ui, main.

## Rules
- `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` (wins where they differ) the world's real API, `docs/VOICE.md` the
  event → line table main.js follows.
- No fail states; the boat never leaves the canal; a wrong house shakes its head kindly and the boat backs up to the fork;
  taps on the boat toot (never a drive); every order matches exactly one house (content self-checks).
- Colour pairs below age 5: never blue+purple, red+green, yellow+orange, green+orange, red+orange; no pink. Counter, canal,
  Bubu, boat and jug dock never use an answer colour.
- Every text key in both `en` and `vi` with identical `{params}`. URL test flags never saved. Loud audio chain + volume.
- Touches reach the world only through `KB.Input` (two numbers in logical px; HUD / bubble / menus never reach the canvas).
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/house_art.test.js && node tests/e2e/smoke.js`
  (full: `node tests/e2e/functional.js`).
