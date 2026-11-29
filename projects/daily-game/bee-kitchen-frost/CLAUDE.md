# Bizzy's Frosty Kitchen (daily game, 2026-11-14)

## Goal
A family-friendly top-down collector with gentle chasers. Bizzy the panda walks around a friendly maker island catching the musical flakes the maker puffs out (each flake plays the next flake of the zone's song); combo 5 brings Coco the parrot as a helper; slow pebble jellies cost a heart if they pinch. Four zones (spring, summer, autumn, winter), then the year loops. Requirement: `REQUIREMENT.md`. Made with `/build-game random`.

## Status
v1.0, built and tested on 2026-11-14.
- **QA results:** unit 27/27; smoke passes; functional 357/357 (`docs/reports/functional.md`); visual review `docs/reports/visual.md`; playtest `docs/reports/playtest.md`; performance `docs/reports/performance.md`.
- **Applied after QA:**
  - Playtest retune (config only): longer songs (Easy 12/14/16/18, Normal 24–30, Hard 25–30), fewer pop-ups (`popDelay` 3.6), smaller blows, slower jellies, Easy `comboWindow` 6, Coco 7 s / 200 px, `invulnTime` 2.5, `hitForgive` 10, honeys more useful. Plus `wanderPinch: false` on Easy (only a chasing jelly pinches) and `loopJellies` (one more jelly per year from year 3 on Normal/Hard, max +2).
  - Performance: `perf.patch` applied — no sea fill under the opaque ground, idle pre-rasterizing incl. particle sizes that match the draw, stand-in sprites on resize, adaptive quality counts seconds not frames (frame time −38 % at 4× CPU).
  - Visual: jars/maker turn see-through when Bizzy walks behind them; new props grow in with the zone crossfade; Coco orbits higher and flatter (never on Bizzy's face); jellies doze away from the napping Bizzy; Bizzy's nap is shown beside the game-over panel; combo badge layout; buns no longer clipped; custom meadow photos are softened; portrait HUD at the top of the screen; soft blend between the island picture's sea and the tiled sea.
  - Functional: `?bot=1` always starts a real game.
- **Open (P3, not done):** see `docs/reports/visual.md` (flakes flying under the HUD, "+N" over Bizzy's face, half-flake hollow for greyscale, summer vs spring meadow similarity, Coco HUD icon unexplained). On a slow iPad, adaptive quality stops at 0.67× sharpness.
- **Not yet verified:** a real iPhone/iPad, the music and song flakes by ear, and the exe on Windows (built on Linux).

## Stack
- HTML5 canvas + plain JavaScript on `window.BKF` in `game/`.
- `world.js` is headless and deterministic: logical stage 960×540 px, y down, fixed 1/120 s steps; top-down ground points with z for things in the air; Bizzy accelerates towards the wanted velocity and slides around circle obstacles; maker flakes fly on ballistic arcs with one bounce; jellies seek/wander with obstacle steering; Coco steers with a damped spring.
- `render.js` fits the stage (contain), fills the letterbox with the tileable sea, y-sorts props/characters/flakes, interpolates with `world.alpha`, and pre-rasterizes layers and sprites in idle time.
- `audio.js` synthesizes everything; caught flakes play the zone's song (`Audio.songNote`).
- The Go + WebView2 wrapper in `app/` builds `dist/BizzysFrostyKitchen.exe` on ports 49013/49023/49033/49043. JS bridge: `bkStoreAll/bkStoreSet/bkStoreDel/bkFullscreen/bkQuit`.
- Original SVG art from `tools/art-*/gen.py`.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract between modules.
- Kid-friendly: a friendly sleepy-faced maker (no fire), grumpy-but-cute jellies, a "boing" pinch, never scary; original art and sound only.
- Storage keys use the `bkf:` prefix (all the games share one GitHub Pages origin).
- `app/web/`, `build/`, `dist/`, `tests/out/`, `tests/sim/out/`, `tests/perf/out|scratch/` and the art `out/` folders are build outputs and are gitignored.
