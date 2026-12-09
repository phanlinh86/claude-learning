# Lala's Little Digger · Máy Xúc Nhỏ Của Koala Lala (education game, 2026-12-09)

## Goal
Lakeshore-dig learning game for ages 3–7 (default 4) with Lala the baby koala camping by a mountain lake, morning → noon →
sunset → starry night, EN/VI voice. Requirement: `REQUIREMENT.md`. Mechanic family *seek* (tap a sand pile → the wooden
toy digger drives over and digs; a right find is lifted in the bucket and floats to the camp bunting; the hole grows a pine
sapling; round end = the bunting swings, Lala rides the digger's wheelie and it honks).

## Stack
- HTML5 canvas + plain JS on `window.KD` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Started as a copy of `../fox-oasis-dig/` (`FO → KD`, `fo: → kd:`, `sasa → lala`, `meerkat → chipmunk`, `dove → robin`,
  moods → morning/noon/sunset/night). New: `w.digger` (drive with spring physics, scoop/dump with ballistic clods, lift,
  party at `w._partyAt`) in `world.js`; camp `content.js` (mugs, scout badges, pinecones, plush forest animals, trail
  signs); `dig_art.js` (mounds, saplings, the IK toy digger + `diggerArm`, bunting); camp `weather.js` (mist, fire glow,
  fireflies); lake mist / campfire + tent glows in `render.js`.
- Art: original SVG from generators in `tools/` (`art_lala.py` → Lala, chipmunk, robin, icon; `art_env.js` → camp layers +
  particles; `env_scenes.js` = the env RECIPE copied into `render.js`); icons via `tools/render_icons.js`; contact sheets in
  `docs/art/`.
- Script order: rng, i18n, content, world, weather, bot, storage, assets, audio, voice, input, dig_art, render, ui, main.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` the tuned numbers
  (`KD.CONFIG`), `docs/VOICE.md` the event → line table main.js follows.
- Kid-friendly and original only; no fail states; already / busy / sand / digger taps are never mistakes. Exactly one
  matching pile per find ask (content self-checks). Bear and beaver never share a round.
- Colour pairs: below age 5 never blue+purple, red+green, yellow+orange, green+orange, red+orange; at night never
  red+pink, blue+purple, red+orange. Lala, sand, the digger, plants and pinecones never use an answer colour.
- The digger never covers the bubble/HUD, Lala, or a buried clue while it rests; World and DigArt share the arm geometry
  (keep `CONFIG` pivot/seat/cup numbers in sync with `DigArt.DIGGER`).
- Every text key in both `en` and `vi`; the helper is "Lala" (VI titles "Koala Lala"; VI TTS reads "La La", "gấu túi").
- URL test flags never saved; storage prefix `kd:`. Loud audio chain + volume setting (skill rule); all sound synthesized.
- Taps reach the world only through `KD.Input` (HUD, bubble and menus never reach the canvas).
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/dig_art.test.js && node tests/e2e/smoke.js && node tests/e2e/functional.js`.
