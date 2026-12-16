# Mango's Firefly Match (daily game, 2026-11-30)

## Goal
A family-friendly memory-match game in the Cloud Kingdom. Sora the lavender baby dragon flutters over cloud cards to find twin painted eggs; each pair floats on a soft arc into Puffle's nest (Puffle is a big sleepy cloud). Twist: every 10th egg (= every 5th pair) gives Sora a **shield bubble** that forgives one costly miss. Four seasons (Spring 4×3, Summer 4×4, Autumn 5×4, Winter 6×4), a sun-clock timer, then the year loops faster. Requirement: `REQUIREMENT.md`. Made with `/build-game random`; forked from `../kitten-gem-factory` (memory-match engine), with new art, mechanics twist, HUD, sound and scenery.

## Status
v1.0, built and tested on 2026-11-30.
- **QA results:** unit 40/40; smoke passes; test_extras passes; functional suite `tests/e2e/functional.js` (≈560 checks, `docs/reports/functional.md`); visual review `docs/reports/visual.md`; playtest `docs/reports/playtest.md`; performance `docs/reports/performance.md`.
- **Applied after QA:**
  - Performance: `perf.patch` — the shield is one 104 px sprite sized by transform (was a fresh SVG raster every animated frame + growing cache); old-scale sprites/layers stay on screen while new ones build in idle time on resize/rotate; prewarm covers the bench at the right width, bubble particles, Sora/Puffle/HUD icons; cloud-floor band cached; flip/lift/shield/squash interpolated with `w.alpha`.
  - Playtest: Easy missTime 1.5 s, time 145/220/295/370; Normal time 70/95/120/145, loop 0.75 (min 0.6).
  - Visual: Sora hovers on the side she came from (mid-height), drawn at 0.66 over the board and fades to 0.4 over a face-up egg; "+Ns" / red "−Ns" pop inside the sun-clock bar; "Pop! Saved!" stays below the HUD; honeycomb egg redrawn (outlined hexes) so it is distinct in greyscale; game-over title "Puffle is sleepy!".
  - Functional: settings grid `minmax(0,1fr)` + full-width volume row (no sideways scroll at 667×375); clear banner shows the real time bonus; time pops show only seconds really gained.
- **Open (P3):** a proper portrait layout (upright phones give ~36 px cards), HUD pills opacity, falling-asleep sprite (`docs/reports/visual.md`). `_bandTop` could be cached like `_bandBottom`.
- **Not yet verified:** a real iPhone/iPad, Safari, the music by ear, and the exe on Windows (built on Linux).

## Stack
- HTML5 canvas + plain JavaScript on `window.MFM` in `game/`.
- `world.js` is headless and deterministic: 960×540 px, y down, fixed 1/120 s steps; Sora steers with a damped spring and flaps (`flap`, `wingPh`); eggs fly a ballistic arc with a wobble; shield `shieldScale`/`shieldWob` springs; Puffle `squash` spring.
- `render.js` fits the stage (contain) and fills the letterbox with the tileable layers; card plates, bench and sprites are pre-rasterized/cached.
- The Go + WebView2 wrapper in `app/` builds `dist/MangosFireflyMatch.exe` on ports 49801/49811/49821/49831. JS bridge: `mfStoreAll/mfStoreSet/mfStoreDel/mfFullscreen/mfQuit`.
- Original SVG art from `tools/art-characters/gen.py` and `tools/art-environment/gen.py`; sound synthesized with WebAudio.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract between modules.
- Kid-friendly: soft chimes, a woody "tok" and Puffle's coo, a bubble "bloop", a sleepy lullaby on game over; never scary; original art and sound only.
- Storage keys use the `mfm:` prefix (all the games share one GitHub Pages origin).
- `app/web/`, `build/`, `dist/`, `tests/out/`, `tests/sim/out/`, `tests/visual/out/` and the art `out/` folders are build outputs and are gitignored.
