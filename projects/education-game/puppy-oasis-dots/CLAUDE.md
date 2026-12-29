# Coco's Oasis Dots · Cún Coco Nối Chấm Ốc Đảo (education game, 2026-12-29)

## Goal
Connect-the-dots game for ages 3–7 (default 4) with Coco the puppy (cream with cocoa patches, straw sun hat with a
dusty-teal band) and her **tile wall** (deep-teal glazed tiles in a carved sandstone arch on two pillars) at a desert
oasis, seasons spring → summer → autumn → winter, EN/VI voice. Requirement: `REQUIREMENT.md`. Mechanic family *trace*:
tap the next pebble or draw a water stream to it from the pen pebble (Zip the dragonfly darts along the stream); the
hidden picture's outline grows line by line, the closing stream makes it bloom into full colour, then it comes alive
(drive / hop / fly / float / glow — glow stays on the wall). Seq mode (count, letters): every pebble numbered / lettered,
in order. Pick mode (all other topics): the next pebble shows the asked label among 1–3 decoys. Surprises: a jerboa
hopping along the top rail, a hoopoe that perches when there is room.
Play: https://phanlinh86.github.io/claude-learning/projects/education-game/puppy-oasis-dots/game/

## Stack
- HTML5 canvas + plain JS on `window.OD` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Fork of `../fox-mountain-stars/` (Kiko's Star Camp, itself a fork of `../hedgehog-chalk-dots/`) — engine, rounds /
  chapters / Talk time, hints / idle / assist, voice, input, storage, loud audio, ui, main, tests — namespace `OD`, storage
  prefix `od:`. Internal ids kept from the forks: `w.chalk` = Zip, `w.bug` / `bugTap` / `surprise.ladybug` = jerboa,
  `w.pigeon` / `pigeonTap` = hoopoe, `SandArt` keeps the ChalkArt API (`drawChalk` draws Zip, `drawChalkLine` the water
  stream, `drawDot` the pebbles, `drawBoard` the tile wall, `drawDust` droplet sparkles). Mood ids spring|summer|autumn|winter.
- `docs/DESIGN.md` §00 is what changed versus the fox game (art, palette, pictures, animals); `docs/MECHANICS.md` the
  tuned numbers (Zip dart + hover, jerboa hops, hoopoe flare + safe after-tap plan); `docs/VOICE.md` the line table.
- Script order: rng, i18n, pictures, content, world, weather, bot, storage, assets, audio, voice, input, paint_art,
  sand_art, render, ui, main.
- Pictures (`pictures.js`, `parts` templates with outlines): warm-ups tent, pyramid, pennant, watermelon; jeep, well,
  canoe, sailboat, balloon, kite, lantern, cactus, fish, palm, campfire, jug, hat, carpet (readable at 4 dots: kite,
  canoe, sailboat, hat, carpet). Desert animals: camel, fennec, lizard, tortoise, meerkat, frog, duck, bird.
- Audio (`audio.js`, all synthesized): water-trickle stream, pebble "plip", connect chime rising with n, hoopoe
  hoop-hoop, jerboa squeaks + boing, desert breeze + pool ripples (spring birds, summer cicadas, autumn palm rustle,
  winter crickets), music per season. Loud chain: `audioSession 'playback'`, compressor −18 dB / knee 12 / ratio 4 /
  4 ms / 180 ms, ×1.6 makeup × volume.
- Art generators: `tools/art_coco.py` (Coco, jerboa, hoopoe, icon), `tools/art_env.js` + `tools/env_scenes.js` (oasis),
  `tools/pictures_sheet.js` (outlines, vivid pictures, animal icons), `tools/render_icons.js` (home-screen PNGs).

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` the tuned numbers (`OD.CONFIG`),
  `docs/VOICE.md` the event → line table main.js follows (feedback interrupts, praise / hints queue, prompts protected).
- Kid-friendly and original only; no fail states; notYet / already / dragCancel are never mistakes; a seq number out of
  order and a decoy are (they cost a star); kind words name what was tapped, then the goal.
- Every text key in both `en` and `vi`; the helper is "Coco", a she (VI titles "Cún Coco"; Vietnamese TTS says "Cô Cô",
  "Zip" → "Díp", "meerkat" → "mia-cát"; the jeep is "xe địa hình" in VI so it never sounds like Zip).
- Zip never rests on Coco's face: render `ZIP_HOME` (raised-paw frames) + world `layout.brush` at her chest.
- URL test flags never saved; storage prefix `od:`. Loud audio chain + volume setting (skill rule); all sound synthesized.
- Touches reach the world only through `OD.Input` (HUD, bubble and menus never reach the canvas).
- `OD.debug` points (`answer()`, `dotScreen`, `penScreen`, `bugScreen`, `pigeonScreen`, `cocoScreen`) are CSS px.
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/pictures.test.js && node tests/e2e/smoke.js`,
  then `node tests/e2e/functional.js` (≈ 20 min — run it alone / in the background, or by groups: `node tests/e2e/functional.js
  pick drag`) and `node tests/e2e/qa/run_all.js` (real CDP touch, ≈ 8 min). Generated output (`tests/out/`, sim `out/`,
  `docs/reports/visual/`) is git-ignored. Fix-pass screenshots: `node tests/visual/fixes.js` → `docs/reports/fixes/`.
