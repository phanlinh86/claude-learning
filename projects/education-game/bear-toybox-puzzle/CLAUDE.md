# Lulu's Toy Box Puzzle · Gấu Lulu Ghép Tranh Đồ Chơi (education game, 2026-12-27)

## Goal
Jigsaw learning game for ages 3–7 (default 4) with Lulu the little teddy bear in a cosy toy room, moods morning → noon →
sunset → night (seen through the window; Lulu wears a nightcap at night), EN/VI voice. Requirement: `REQUIREMENT.md`.
Mechanic family *build* (a springy toy chest on the play rug pops chunky wooden pieces out in spinning ballistic arcs; they
land, squash and stand as damped inverted spring-pendulums; the child drags the asked piece into its hole in the wooden
puzzle tray on an easel: magnet snap + wooden clack; the finished picture comes alive, the page turns, the chest lid thunks
shut, a gold star token flies to the floor and a toy joins the toy parade; the session ends with the parade hopping in a wave
and a giant music box opening with a gold star rosette).

## Stack
- HTML5 canvas + plain JS on `window.TB` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Started as a copy of `../panda-cloud-puzzle/` (Mumu's Cloud Puzzle) with `PC → TB`, `Mumu → Lulu`, storage prefix `tb:`.
  `docs/DESIGN.md` §D lists everything that changed and the internal names kept on purpose: `w.lines` (= rug rows with their
  toy chest), `line.tractor` (= the chest box), `line.lid` / `jolt` / `hop`, `line.wagons` (= rug segments), `piece.hay` /
  `hayPuff` (= rug fuzz), `peg` event (= back on the rug), `trainOut` (= the lid thunk), `flowers` (= toy parade), `seed`
  (= gold star token), `bloom` (= music box), `fish` (= toy hippo bubble machine), `chick` (= wind-up mouse), thing kind
  `eggs` (= buttons), `ooh` (= Lulu's "hooray").
- Art: original SVG from generators in `tools/` (`art_lulu.py` → Lulu frames, nightcap, wind-up mouse, icon; `art_env.js` →
  toy-room layers, potted plants, pinwheel, moon, night-light, particles; `env_scenes.js` = the env RECIPE copied into
  `render.js`); canvas art in `game/js/puzzle_art.js` (wooden pieces, holes, toy-room pictures in the maple tray, easel, toy
  chest, stand feet, parade toys, music box, star token, hippo); icons via `tools/render_icons.js`; sheets in `docs/art/`.
- Script order: rng, i18n, content, world, weather, bot, storage, assets, audio, voice, input, puzzle_art, render, ui, main.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` §D is the contract, `docs/MECHANICS.md` the tuned numbers (`TB.CONFIG`)
  and the render contract, `docs/VOICE.md` the event → line table main.js follows.
- Kid-friendly and original only; no fail states; near misses, taps, drops off the board and soft presses are never
  mistakes; kind words name what was dropped, then the goal. Exactly one matching piece per ask (content self-checks).
- Colour pairs below age 5: never blue+purple, red+green, yellow+orange, green+orange, red+orange in one round.
- Every text key in both `en` and `vi` with identical `{params}`; the helper is "Lulu" (VI "Gấu Lulu" in titles, "Lulu" in
  lines; she is a girl). The slot is a "hole" / "chỗ trống", never a "shadow". Never "mầm" (that is a child's name).
- No old-theme words anywhere (cloud / bamboo / panda / whale / lamb / raindrop / balloon / rain / rainbow …; the i18n test
  and functional `old_words_*` scan for them).
- URL test flags never saved; storage prefix `tb:`. Loud audio chain (compressor, × 1.6 makeup, audioSession 'playback') +
  volume setting; all sound synthesized. `TB.Voice.unlock()` + `TB.Audio.unlock()` run synchronously inside the Play tap.
- Prompts are protected (`speakPrompt` in main.js); the count run is never cut; tapping Lulu never restarts a prompt that
  is still being spoken.
- Touches reach the world only through `TB.Input` (`down/move/up(x, y, ev)` — two numbers, never a point object; HUD,
  bubble and menus never reach the canvas). The DOM bubble sits exactly at `world.layout.bubble`.
- The board, pieces and Lulu are drawn above the room tint (answers never dim at night).
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/puzzle_art.test.js && node tests/e2e/smoke.js`;
  then `node tests/e2e/functional.js` (slow machines: `ONLY=<device>`, `BOT_ONLY=1`) and `node tests/sim/hs_playtest.js`.
