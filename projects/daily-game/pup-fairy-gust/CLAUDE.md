# Ziggy's Windy Wood (daily game, 2026-12-15)

## Goal
A family-friendly one-button flyer (no pipes) in a fairy forest. Ziggy the little robot pup (maple-seed propeller) catches the fairies' gems past hanging bluebells, nests and firefly lanterns, stump/toadstool/stone/log stacks and puffball mushrooms that lift her. The twist: wind gusts that change direction (up, down, headwind, tailwind), announced by pinwheel flowers spinning up, blinking glow-caps and a HUD sign; the gems drift with the wind. Four weather levels with a crossfade + banner: Sunny Glade, Rainy Hollow, Windy Ridge (windiest), Snowy Moonwood (night, nose lamp). Requirement: `REQUIREMENT.md`. Made with `/build-game random`, forked from `../fox-factory-flight`.

## Status
v1.0, built and tested on 2026-12-15.
- **QA:** unit 35/35, smoke, functional 381/381 (`docs/reports/functional.md`), visual review (`docs/reports/visual.md`, no P1), playtest (`docs/reports/playtest.md`), `test_extras.js`.
- **Applied after QA:** forest background slot name; share description; How-to fits at 1280×720 and iPhone SE; iPad-portrait game-over card no longer covers Ziggy; HUD + pause/mute sit just above the play area on tall iPads (`--hud-top`); soft puffball lift column; gust arrow clear of "+N". Playtest: Normal battery every 45 gems (casual adult reaches Windy Ridge 59 % → 50 %); Easy on target (4-year-old clears Sunny Glade 81 %).
- **Open (visual P3s):** "in N gems" hint shows on game over; night nose-lamp glow is faint; custom wall hides the glow-cap lamps (the HUD sign stays); banner can overlap a hanging bluebell; 6.5 s to the first gem on Easy.
- **Not yet verified:** a real iPhone or iPad, the music by ear, and the exe on Windows.

## Stack
- HTML5 canvas and plain JavaScript on `window.ZWW` in `game/`.
- `world.js` is headless and deterministic: stage 960×540 px, y down, fixed 1/120 s steps, Ziggy's home x 260 (drifts ±40 px in side winds), obstacles spawn at x 1240. Wind: `w.wind` (phase calm/warn/gust, dir, k, gx, gy, fan, fanPh), per-level table `CONFIG.gustZone`; gem drift `gemWind`/`gemWindX`/`gemDrag`.
- `render.js` fits the stage (contain) and fills the letterbox with the tileable layers (outside 0.08, forest wall 0.35, fairies 0.55, floor 1.0). Wall tile 1200 px: openings x 300–600 and 900–1200, pinwheel hollows at x 150/750 y 300, glow-caps y 228.
- Internal names kept from the fork: `vent` = puffball, `robot_*` = decorative fairy, `room/wall` = forest layer, `room/counter` = forest floor, `room/fan` = pinwheel flower.
- The Go + WebView2 wrapper in `app/` builds `dist/ZiggysWindyWood.exe` on ports 49713/49723/49733/49743. JS bridge: `rawStoreAll/rawStoreSet/rawStoreDel/rawFullscreen/rawQuit` (names kept from the fork).
- Original SVG art from `tools/art-*/gen.py`; sound synthesized with WebAudio.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract between modules.
- Kid-friendly: the forest is friendly, bumps are boings and giggles, the night is cozy; original art and sound only. Ziggy is "she".
- Storage keys use the `zww:` prefix, because all the games share one GitHub Pages origin.
- `app/web/`, `build/`, `dist/`, `tests/out/`, `tests/sim/out/` and the art `out/` folders are build outputs and are gitignored.
