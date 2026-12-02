# Toto's Rainy Garden Puzzle · Khỉ Toto Ghép Tranh Vườn Mưa (education game, 2026-12-02)

## Goal
Jigsaw learning game for ages 3–7 (default 4) with Toto the little monkey in a cosy back garden, moods sunny → breezy →
rain → rainbow, EN/VI voice. Requirement: `REQUIREMENT.md`. Mechanic family *build* (pull the asked piece off the washing
line — it hangs from a wooden peg and swings like a pendulum — and drag it into its shadow on the watercolour painting on the
easel: magnet snap + click; the finished picture comes alive, the page turns, a seed flies into the flower bed and a flower
grows; the session ends with the whole bed blooming and a giant sunflower rising and opening).

## Stack
- HTML5 canvas + plain JS on `window.RG` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Started as a copy of `../puppy-pirate-map/` (Mit's Treasure Map) with `TM → RG`, `Mit → Toto`, `crab → snail`,
  `woof → ooh`, `palm → tree`, `coin → banana`, `chest → bloom`, storage prefix `rg:`. `docs/DESIGN.md` §0 lists everything
  that changed (theme, content ids, washing line, page turn, seed + flowers, sunflower, moods, voice).
- Art: original SVG from generators in `tools/` (`art_toto.py` → Toto frames, leaf umbrella, snail, icon; `art_env.js` →
  garden layers, trees, rainbow, particles; `env_scenes.js` = the env RECIPE copied verbatim into `render.js`); canvas art in
  `game/js/puzzle_art.js` (pieces, shadows, easel paintings + legs, rope / posts / pegs, flowers, sunflower, seed, frog);
  icons via `tools/render_icons.js`; sheets in `docs/art/` (`toto_hand.json` = per-frame anchors incl. the umbrella).
- Render order: sky → sun → rainbow → clouds → far (hills, cottage, greenhouse) → meadow fill → mid (fence, shed, hedges) →
  lawn → trees (bend with `ambient.wind`) → back particles → easel legs → Toto (+ leaf umbrella behind him in the rain) →
  flower bed → painting (paper wipe-in / page turn) with shadows + placed pieces → washing line (grass shadow, posts, rope) →
  hanging pieces each with its peg → empty pegs → moving pieces → seed → snail → frog → bubbles → hint hand → the HELD piece →
  front particles → fx (sparkles, rain drops off the pieces, stars) → banner. Done screen: sunflower (world animates rise /
  open / sway, render picks the spot clear of the panel + gallery) → flower bed → Toto → gallery.
- main.js calls `world.setWind(weather.ambient.wind)` every frame (pieces swing in the same gusts the trees bend in).
- Script order: rng, i18n, content, world, weather, bot, storage, assets, audio, voice, input, puzzle_art, render, ui, main.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` the tuned numbers (`RG.CONFIG`)
  and the render contract (§3) + events (§7), `docs/VOICE.md` the event → line table main.js follows.
- Kid-friendly and original only; no fail states; near misses, taps, drops off the board and soft presses are never
  mistakes; kind words name what was dropped, then the goal. Exactly one matching piece per ask (content self-checks).
- Colour pairs below age 5: never blue+purple, red+green, yellow+orange, green+orange, red+orange in one round.
- Every text key in both `en` and `vi` with identical `{params}`; the helper is "Toto" (VI "Khỉ Toto" in titles, "Toto" in lines).
- No old-theme words anywhere (pirate / treasure / map / sea / scroll / coin / chest …; the i18n test scans for them).
- URL test flags never saved; storage prefix `rg:`. Loud audio chain (compressor, × 1.6 makeup, audioSession 'playback') +
  volume setting (skill rule); all sound synthesized. `RG.Voice.unlock()` + `RG.Audio.unlock()` run synchronously inside
  the Play tap.
- Prompts are protected (`speakPrompt` in main.js); the count run is never cut; tapping Toto never restarts a prompt that
  is still being spoken; `plant` / `rollup` / `ooh` lines are spoken only when nothing else is.
- Touches reach the world only through `RG.Input` (`down/move/up(x, y, ev)` — two numbers, never a point object; HUD,
  bubble and menus never reach the canvas). The DOM bubble sits exactly at `world.layout.bubble`.
- `sx/sy` of a piece already include the lift scale; hanging pieces' `x, y, rot` include the swing; slots and placed pieces
  are in board-rest coordinates (render applies the board transform).
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/puzzle_art.test.js && node tests/e2e/smoke.js`;
  then `node tests/e2e/functional.js` and look at `node tests/visual/moods.js` screenshots.
