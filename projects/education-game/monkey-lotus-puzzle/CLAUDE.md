# Tibu's Lotus Pond Puzzle · Khỉ Tibu Ghép Tranh Hồ Sen (education game, 2026-12-31)

## Goal
Jigsaw learning game for ages 3–7 (default 4) with Tibu the little monkey boy in a nón lá at a jungle lotus pond, seasons
spring → summer → rainy autumn → misty winter (Tibu wears a scarf in winter), EN/VI voice. Requirement: `REQUIREMENT.md`.
Mechanic family *build* (young lotus leaves rise out of the pond and unfurl, the chunky wooden pieces jump out of the water onto
them and stand as damped inverted spring-pendulums on buoyant, bobbing leaves; the child drags the asked piece into its hole in
the carved teak frame on two bamboo poles: magnet snap + wooden clack; the finished picture comes alive, the page turns, the
leftover leaves furl and sink, a firefly lights a new lotus on the bank; finale: a giant lotus opens with a gold star).

## Stack
- HTML5 canvas + plain JS on `window.LP` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Started as a copy of `../bear-toybox-puzzle/` (Lulu's Toy Box Puzzle) with `TB → LP`, `Lulu → Tibu`, storage prefix `lp:`;
  the jungle, seasons and weather come from `../turtle-jungle-blooms/`. `docs/DESIGN.md` §E lists the internal names kept on
  purpose: `w.lines` (= pond rows), `line.tractor` (= mossy rock + reeds), `line.wagons`, `piece.hay` / `hayPuff` (= ripples),
  `peg` (= back on its leaf), `trainOut` (= leftover leaves sank), `flowers` (= lotus bank), `seed` (= firefly), `bloom`
  (= giant lotus), `fish` (= koi), `chick` (= tree frog), thing kind `eggs` (= mangoes), `ooh` (= "ooh-ooh-aah"); new
  `w.leaves[]`, events `leafRise` / `leafSink`, `PuzzleArt.drawLeaf`.
- Art: original SVG from generators in `tools/` (`art_tibu.py` → Tibu frames, scarf, tree frog, icon; `art_env.js` → jungle
  pond layers × 4 seasons, sun, clouds, particles; `env_scenes.js` = the env layout recipe copied into `render.js`); canvas art in
  `game/js/puzzle_art.js`; icons via `tools/render_icons.js`; sheets in `docs/art/`.
- Script order: rng, i18n, content, world, weather, bot, storage, assets, audio, voice, input, puzzle_art, render, ui, main.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` §E is the contract, `docs/MECHANICS.md` the tuned numbers (`LP.CONFIG`)
  and the render contract, `docs/VOICE.md` the event → line table main.js follows.
- Kid-friendly and original only; no fail states; near misses, taps, drops off the board and soft presses are never
  mistakes; kind words name what was dropped, then the goal. Exactly one matching piece per ask (content self-checks).
- Colour pairs below age 5: never blue+purple, red+green, yellow+orange, green+orange, red+orange in one round.
- Every text key in both `en` and `vi` with identical `{params}`; the helper is "Tibu" (VI "Khỉ Tibu" in titles, "Tibu" in
  lines; he is a boy). The slot is a "hole" / "chỗ trống", never a "shadow". Never "mầm" (that is a child's name).
- No old-theme words anywhere (toy box / chest / teddy / bear / nightcap / button / rug / parade / music box …; the i18n test
  and functional `old_words_*` scan for them).
- URL test flags never saved; storage prefix `lp:`. Loud audio chain (compressor, × 1.6 makeup, audioSession 'playback') +
  volume setting; all sound synthesized. `LP.Voice.unlock()` + `LP.Audio.unlock()` run synchronously inside the Play tap.
- Prompts are protected (`speakPrompt` in main.js); the count run is never cut; tapping Tibu never restarts a prompt that
  is still being spoken.
- Touches reach the world only through `LP.Input` (`down/move/up(x, y, ev)` — two numbers, never a point object; HUD,
  bubble and menus never reach the canvas). The DOM bubble sits exactly at `world.layout.bubble`.
- The board, leaves, pieces and Tibu are drawn above rain and mist (answers never dim).
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/puzzle_art.test.js && node tests/e2e/smoke.js`;
  then `node tests/e2e/functional.js` (slow machines: `ONLY=<device>`, `BOT_ONLY=1`) and `node tests/sim/hs_playtest.js`.
