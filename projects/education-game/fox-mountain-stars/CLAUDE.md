# Kiko's Star Camp · Cáo Kiko Nối Sao Trên Núi (education game, 2026-12-25)

## Goal
Connect-the-stars game for ages 3–7 (default 4) with Kiko the baby fox (sage knitted beanie) and her indigo felt **star
map** hung on two wooden poles in a mountain campsite, times of day (morning → noon → sunset → starry night), EN/VI voice.
Requirement: `REQUIREMENT.md`. Mechanic family *trace*: tap the next star or draw a star-thread to it from the pen star
(Glim the firefly flies the thread); the hidden picture's outline grows line by line, the closing thread makes it bloom
into full colour, then it comes alive (drive / hop / fly / float / glow — glow stays on the map). Seq mode (count,
letters): every star numbered / lettered, in order. Pick mode (all other topics): the next star shows the asked label
among 1–3 decoys. Surprises: a squirrel on the banner's top dowel, an owl that perches when there is room.
Play: https://phanlinh86.github.io/claude-learning/projects/education-game/fox-mountain-stars/game/

## Stack
- HTML5 canvas + plain JS on `window.KS` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Fork of `../hedgehog-chalk-dots/` (Tobi's Chalk Dots) — engine, rounds / chapters / Talk time, hints / idle / assist,
  voice, input, storage, loud audio, ui, main, tests — namespace `KS`, storage prefix `ks:`. Internal ids kept from the
  fork: `w.chalk` = Glim, `w.bug` / `bugTap` / `surprise.ladybug` = squirrel, `w.pigeon` / `pigeonTap` = owl, `StarArt`
  keeps the ChalkArt API (`drawChalk` draws Glim, `drawChalkLine` the star-thread, `drawDust` sparkles).
- `docs/DESIGN.md` §0 is what changed versus the fork (art, palette, pictures, animals); `docs/MECHANICS.md` the tuned
  numbers (Glim flight, star-map sway `w.sway`, owl perch planning, glow fit); `docs/VOICE.md` the line table.
- Script order: rng, i18n, pictures, content, world, weather, bot, storage, assets, audio, voice, input, paint_art,
  star_art, render, ui, main.
- Pictures (`pictures.js`, `parts` templates with outlines): warm-ups tent, mountain, pennant, watermelon; camper, cabin,
  canoe, sailboat, balloon, kite, lantern, backpack, fish, pine, campfire, mug. Forest animals: bear, owl, deer, squirrel,
  rabbit, frog, duck, bird.
- Audio (`audio.js`, all synthesized): star-thread swish + twinkles, glassy star "ting", connect chime rising with n,
  owl hoo-hoo, squirrel chitter + "wheee", mountain breeze ambience (birds by day, campfire crackle at sunset, crickets at
  night), music per mood. Loud chain: `audioSession 'playback'`, compressor −18 dB / knee 12 / ratio 4 / 4 ms / 180 ms,
  ×1.6 makeup × volume.
- Art generators: `tools/art_kiko.py` (Kiko, squirrel, owl, icon), `tools/art_env.js` + `tools/env_scenes.js` (camp),
  `tools/pictures_sheet.js` (outlines, star buttons, board), `tools/render_icons.js` (home-screen PNGs from icon.svg).

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` the tuned numbers (`KS.CONFIG`),
  `docs/VOICE.md` the event → line table main.js follows (feedback interrupts, praise / hints queue, prompts protected).
- Kid-friendly and original only; no fail states; notYet / already / dragCancel are never mistakes; a seq number out of
  order and a decoy are (they cost a star); kind words name what was tapped, then the goal.
- Every text key in both `en` and `vi`; the helper is "Kiko", a she (VI titles "Cáo Kiko"; TTS says "Ki Cô", "Glim" → "Gờ Lim").
- URL test flags never saved; storage prefix `ks:`. Loud audio chain + volume setting (skill rule); all sound synthesized.
- Touches reach the world only through `KS.Input` (HUD, bubble and menus never reach the canvas).
- `KS.debug` points (`answer()`, `dotScreen`, `penScreen`, `bugScreen`, `pigeonScreen`, `kikoScreen`) are CSS px.
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/pictures.test.js && node tests/e2e/smoke.js`,
  then `node tests/e2e/functional.js` (≈ 20 min — run it alone / in the background, or by groups: `node tests/e2e/functional.js
  pick drag`) and `node tests/e2e/qa/run_all.js` (real CDP touch, ≈ 8 min). Generated output (`tests/out/`, sim `out/`,
  `docs/reports/visual/`) is git-ignored. Fix-pass screenshots: `node tests/visual/fixes.js` → `docs/reports/fixes/`.
