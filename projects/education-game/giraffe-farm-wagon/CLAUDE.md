# Nana's Hay Wagon Puzzle · Hươu Nana Ghép Tranh Nông Trại (education game, 2026-12-06)

## Goal
Jigsaw learning game for ages 3–7 (default 4) with Nana the little giraffe calf on a sunny farm, moods sunny → breezy →
rain → rainbow, EN/VI voice. Requirement: `REQUIREMENT.md`. Mechanic family *build* (pull the asked piece out of the hay of a
tractor-pulled wagon train — pieces stand in the hay as damped inverted spring-pendulums and wobble when the train brakes — and
drag it into its shadow on the watercolour picture on the farm sign: magnet snap + click; the finished picture comes alive, the
page turns, the train drives away, a pumpkin seed flies into the patch and a pumpkin grows; the session ends with the pumpkins
wobble-hopping and a giant prize pumpkin rising, swelling and winning a blue rosette).

## Stack
- HTML5 canvas + plain JS on `window.FW` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Started as a copy of `../monkey-rain-garden/` (Toto's Rainy Garden Puzzle) with `RG → FW`, `Toto → Nana`, `snail → chick`,
  `banana → egg`, storage prefix `fw:`. `docs/DESIGN.md` §0 lists everything that changed. Internal names kept on purpose:
  `w.lines` (= the trains), `flowers` (= pumpkins), `bloom` (= the prize pumpkin), `fish` (= the piglet), `ooh` (= Nana's hum),
  `peg` event (= back in the hay).
- Art: original SVG from generators in `tools/` (`art_nana.py` → Nana frames, leaf umbrella, chick, icon; `art_env.js` →
  farm layers, apple trees, windmill wheel, particles; `env_scenes.js` = the env RECIPE copied into `render.js`); canvas art in
  `game/js/puzzle_art.js` (pieces, shadows, farm pictures on the sign + posts, train, hay tufts, pumpkins, prize pumpkin, seed,
  piglet); icons via `tools/render_icons.js`; sheets in `docs/art/`.
- Render order: sky → sun → rainbow → clouds → far (hills, barn, silo, windmill tower) → windmill wheel → mid → ground (farm
  track) → trees → back particles → sign posts → pumpkin patch → picture board with shadows + placed pieces → trains → standing
  pieces each with hay tufts in front → Nana (+ leaf umbrella in the rain) → moving pieces → seed → chick → piglet → bubbles →
  hint hand → the HELD piece → front particles → fx → banner.
- Script order: rng, i18n, content, world, weather, bot, storage, assets, audio, voice, input, puzzle_art, render, ui, main.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` the tuned numbers (`FW.CONFIG`)
  and the render contract (§3) + events (§7), `docs/VOICE.md` the event → line table main.js follows.
- Kid-friendly and original only; no fail states; near misses, taps, drops off the board and soft presses are never
  mistakes; kind words name what was dropped, then the goal. Exactly one matching piece per ask (content self-checks).
- Colour pairs below age 5: never blue+purple, red+green, yellow+orange, green+orange, red+orange in one round.
- Every text key in both `en` and `vi` with identical `{params}`; the helper is "Nana" (VI "Hươu Nana" in titles, "Nana" in lines; she is a girl).
- No old-theme words anywhere (monkey / washing line / peg / flower bed / sunflower / snail / frog / banana / pirate …; the i18n test and functional `old_words_*` scan for them). The toy tractor was dropped as an answer (it looked like the real tractor): the milk `churn` replaced it.
- URL test flags never saved; storage prefix `fw:`. Loud audio chain (compressor, × 1.6 makeup, audioSession 'playback') +
  volume setting (skill rule); all sound synthesized. `FW.Voice.unlock()` + `FW.Audio.unlock()` run synchronously inside
  the Play tap.
- Prompts are protected (`speakPrompt` in main.js); the count run is never cut; tapping Nana never restarts a prompt that
  is still being spoken; `plant` / `rollup` / `ooh` lines are spoken only when nothing else is.
- Touches reach the world only through `FW.Input` (`down/move/up(x, y, ev)` — two numbers, never a point object; HUD,
  bubble and menus never reach the canvas). The DOM bubble sits exactly at `world.layout.bubble`.
- `sx/sy` of a piece already include the lift scale; standing pieces' `x, y, rot` include the wobble and the train; slots and placed pieces
  are in board-rest coordinates (render applies the board transform).
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/puzzle_art.test.js && node tests/e2e/smoke.js`;
  then `node tests/e2e/functional.js` and look at `node tests/visual/moods.js` screenshots.
