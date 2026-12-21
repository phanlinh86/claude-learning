# Mumu's Cloud Puzzle · Gấu Trúc Mumu Ghép Tranh Mây (education game, 2026-12-21)

## Goal
Jigsaw learning game for ages 3–7 (default 4) with Mumu the baby panda explorer in Rainbow Cloud Land, moods sunny → breezy →
rain → rainbow, EN/VI voice. Requirement: `REQUIREMENT.md`. Mechanic family *build* (pull the asked piece out of a fluffy cloud
puff — a little hot-air balloon tows the puffs in; pieces stand in the fluff as damped inverted spring-pendulums and wobble when
the convoy floats to a stop — and drag it into its shadow on the watercolour picture in the cloud frame: magnet snap + click;
the finished picture comes alive, the page turns, the balloon floats away, a bamboo seed flies to the cloud meadow and a bamboo
shoot grows; the session ends with the bamboo swaying in a wave and a giant bamboo shoot rising and winning a gold star ribbon).

## Stack
- HTML5 canvas + plain JS on `window.PC` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Started as a copy of `../giraffe-farm-wagon/` (Nana's Hay Wagon Puzzle) with `FW → PC`, `Nana → Mumu`, storage prefix `pc:`.
  `docs/DESIGN.md` §C lists everything that changed and the internal names kept on purpose: `w.lines` (= the balloon-tug
  convoys), `line.tractor` (= the balloon tug box), `line.wagons` (= the cloud puffs), `wheelA` (= drift phase), `piece.hay` /
  `hayPuff` (= cloud fluff), `peg` event (= back in the cloud), `flowers` (= bamboo patch), `bloom` (= giant bamboo shoot),
  `fish` (= the baby sky whale), `chick` (= the cloud lamb), thing kind `eggs` (= raindrops), `ooh` (= Mumu's "wheee").
- Art: original SVG from generators in `tools/` (`art_mumu.py` → Mumu frames, bamboo-leaf umbrella, cloud lamb, icon;
  `art_env.js` → cloud-land layers, trees, castle pinwheel, particles; `env_scenes.js` = the env RECIPE copied into
  `render.js`); canvas art in `game/js/puzzle_art.js` (pieces, shadows, cloud-land pictures in the cloud frame + cloud pillar,
  balloon tug + cloud puffs, fluff tufts, bamboo, giant bamboo, seed, sky whale); icons via `tools/render_icons.js`; sheets in
  `docs/art/`.
- Script order: rng, i18n, content, world, weather, bot, storage, assets, audio, voice, input, puzzle_art, render, ui, main.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` §C is the contract, `docs/MECHANICS.md` the tuned numbers (`PC.CONFIG`)
  and the render contract, `docs/VOICE.md` the event → line table main.js follows.
- Kid-friendly and original only; no fail states; near misses, taps, drops off the board and soft presses are never
  mistakes; kind words name what was dropped, then the goal. Exactly one matching piece per ask (content self-checks).
- Colour pairs below age 5: never blue+purple, red+green, yellow+orange, green+orange, red+orange in one round.
- Every text key in both `en` and `vi` with identical `{params}`; the helper is "Mumu" (VI "Gấu Trúc Mumu" in titles, "Mumu"
  in lines; she is a girl). VI bamboo lines say "măng tre" / "tre", never "mầm" (that is a child's name).
- No old-theme words anywhere (farm / giraffe / hay / wagon / tractor / pumpkin / egg / barn / windmill / piglet / chick …;
  the i18n test `FARM_EN/FARM_VI` and functional `old_words_*` scan for them).
- URL test flags never saved; storage prefix `pc:`. Loud audio chain (compressor, × 1.6 makeup, audioSession 'playback') +
  volume setting; all sound synthesized. `PC.Voice.unlock()` + `PC.Audio.unlock()` run synchronously inside the Play tap.
- Prompts are protected (`speakPrompt` in main.js); the count run is never cut; tapping Mumu never restarts a prompt that
  is still being spoken.
- Touches reach the world only through `PC.Input` (`down/move/up(x, y, ev)` — two numbers, never a point object; HUD,
  bubble and menus never reach the canvas). The DOM bubble sits exactly at `world.layout.bubble`.
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/puzzle_art.test.js && node tests/e2e/smoke.js`;
  then `node tests/e2e/functional.js` (slow machines: `ONLY=<device>`, `BOT_ONLY=1`) and `node tests/sim/hs_playtest.js`.
