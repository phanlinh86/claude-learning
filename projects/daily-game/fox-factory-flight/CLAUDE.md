# Rusty's Acorn Works (daily game, 2026-11-28)

## Goal
A family-friendly one-button flyer (no pipes) in a friendly robot factory. Rusty the little fox (propeller backpack) catches the forest's acorns past swinging claws, magnets, acorn buckets, crate stacks and air vents. The twist: wall fans make wind gusts that change direction (up, down, headwind, tailwind) in every chapter, announced by blinking lamps and a HUD sign. Four storybook chapters with a page turn: The Sorting Hall, The Paint Shop, The Gear Garden, The Moonlit Dock (dark, headlamp). Requirement: `REQUIREMENT.md`. Made with `/build-game random`, forked from `../pup-kitchen-flight`.

## Status
v1.0, built and tested on 2026-11-28.
- **QA:** unit tests, smoke test, functional suite (`docs/reports/functional.md`), visual review (`docs/reports/visual.md`), playtest (`docs/reports/playtest.md`), `test_extras.js`.
- **Applied after QA:** game-over title "Nap time, Rusty!"; Bonk/Boing/Zzz follow Rusty and never cover her; "+N" above her in score orange; fan lamps amber (warn) / cyan with an arrow (gust) and shine through the night; wider HUD wind sign and a yellow arrow near Rusty; visible vent lift column; calm riveted band above and a machine base below the stage on tall screens; page turn wider with "Chapter N" on the page back; Change Pictures wall preview shows the window view; phone Settings fits; teal DOM overlays instead of the kitchen green. Playtest: Easy conveyor bounce −520 → −600 (4-year-old clears chapter 1 70 % → 78 %), Normal battery every 35 acorns (casual adult reaches chapter 3 64 % → 50 %).
- **Open:** visual P3s (custom wall loses the fan lamps — the HUD sign stays; garden gear trees near Rusty's orange; How-to fox icon size); Easy obstacle-ignoring play still survives (needs a rule change, e.g. no refill credit while blinking); the skill-1 bot bumps a little in up gusts.
- **Not yet verified:** a real iPhone or iPad, the music by ear, and the exe on Windows.

## Stack
- HTML5 canvas and plain JavaScript on `window.RAW` in `game/`.
- `world.js` is headless and deterministic: stage 960×540 px, y down, fixed 1/120 s steps, Rusty's home x 260 (drifts ±40 px in side winds), obstacles spawn at x 1240. Wind: `w.wind` (phase calm/warn/gust, dir, k, gx, gy, fan, fanPh), per-chapter table `CONFIG.gustZone`.
- `render.js` fits the stage (contain) and fills the letterbox with the tileable layers (outside 0.08, wall 0.35, robots 0.55, conveyor 1.0). Wall tile 1200 px: windows x 300–600 and 900–1200, fans at x 150/750 y 300, lamps y 228.
- The Go + WebView2 wrapper in `app/` builds `dist/RustysAcornWorks.exe` on ports 48913/48923/48933/48943. JS bridge: `rawStoreAll/rawStoreSet/rawStoreDel/rawFullscreen/rawQuit`.
- Original SVG art from `tools/art-*/gen.py`; sound synthesized with WebAudio.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract between modules.
- Kid-friendly: the robots are friendly, bumps are boings and giggles, the night is cozy; original art and sound only. Rusty is "she".
- Storage keys use the `raw:` prefix, because all the games share one GitHub Pages origin.
- `app/web/`, `build/`, `dist/`, `tests/out/`, `tests/sim/out/` and the art `out/` folders are build outputs and are gitignored.
