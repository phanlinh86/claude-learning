# Lala's Oasis Dig · Cáo Lala Đào Cát Ốc Đảo (education game, 2026-11-30)

## Goal
Desert-dig learning game for ages 3–7 (default 4) with Lala the fennec fox by a palm oasis, spring → summer → autumn →
winter (starry night), EN/VI voice. Requirement: `REQUIREMENT.md`. Mechanic family *seek* (one tap on a sand dune → a
whirlwind blows the sand away; a right find rides a water spring and floats onto the flying carpet; the hole becomes an
oasis pool; round end = the carpet waves and Lala pounces head-first into the sand).

## Stack
- HTML5 canvas + plain JS on `window.KD` in `game/` (classic scripts, no build step; GitHub Pages serves it as is).
- Started as a copy of `../polar-bear-snow-dig/` (`NK → KD`, `nk: → kd:`, `nuka → lala`, `seal → chipmunk`, `tern → robin`).
  New: whirlwind auto-gusts (`world.js`, `w.shovel` IS the whirlwind), fountain + oasis per right find, pounce in `cheer`
  (moods jump/dive), desert `content.js` (buckets, tiles, shells, plush desert animals, sandstone tablets), `dig_art.js`
  (dunes, oasis pools, whirlwind, fountain, flying carpet), desert `weather.js`, milky band / shooting star / heat shimmer
  in `render.js`.
- Art: original SVG from generators in `tools/` (`art_lala.py` → Lala, chipmunk, robin, icon; `art_env.js` → desert layers +
  particles; `env_scenes.js` = the env RECIPE copied into `render.js`); icons via `tools/render_icons.js`; contact sheets in
  `docs/art/`.
- Script order: rng, i18n, content, world, weather, bot, storage, assets, audio, voice, input, dig_art, render, ui, main.

## Rules
- Keep all code inside this folder; `docs/DESIGN.md` is the contract, `docs/MECHANICS.md` the tuned numbers
  (`KD.CONFIG`), `docs/VOICE.md` the event → line table main.js follows.
- Kid-friendly and original only; no fail states; already / busy / sand taps are never mistakes (but repeated taps on an
  open dune lead to the hint and the assist). Exactly one matching dune per find ask (content self-checks).
- Colour pairs: below age 5 never blue+purple, red+green, yellow+orange, green+orange, red+orange; at night never
  red+pink, blue+purple, red+orange. Lala, sand, water and shells never use an answer colour.
- Every text key in both `en` and `vi`; the helper is "Lala" (VI titles "Cáo Lala"; VI TTS reads "La La").
- URL test flags never saved; storage prefix `kd:`. Loud audio chain + volume setting (skill rule); all sound synthesized.
- Taps reach the world only through `KD.Input` (HUD, bubble and menus never reach the canvas).
- Test: `node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/dig_art.test.js && node tests/e2e/smoke.js && node tests/e2e/functional.js`.
