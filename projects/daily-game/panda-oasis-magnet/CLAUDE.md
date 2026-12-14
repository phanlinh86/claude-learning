# Dango's Lucky Oasis (daily game, 2026-12-14)

## Goal
A family-friendly top-down collector with gentle chasers. Dango the panda rides a flying carpet around a storybook oasis catching the lucky coins that Burble, a sleepy tiled fountain, splashes out (each coin plucks the next note of the chapter's tune). Twist: a horseshoe **magnet** appears after every 12th coin; grabbing it pulls nearby coins to Dango for 8 s. Grumpy-but-cute rolling tumbleweeds cost a heart if they bump him. Four chapters (The Palm Spring → The Rug Bazaar → The Windy Dunes → The Starlit Well) with a page turn, then the story loops. Requirement: `REQUIREMENT.md`. Made with `/build-game random`, forked from `../bee-kitchen-frost` (same genre).

## Status
v1.0, built and tested on 2026-12-14.
- **QA results:** unit 38/38; smoke passes; functional 468/468 (`docs/reports/functional.md`); `test_extras` passes; visual review `docs/reports/visual.md` (no P1; all P2s fixed); playtest `docs/reports/playtest.md` (13,000+ simulated rounds, no stuck states).
- **Applied after QA:**
  - Playtest (config): Easy `magnetItemLife` 14 → 20, `chaseFrac` 0.2 → 0.12, `coinLife` 20 → 26 (4-year-old model clears all 4 chapters 89 % → 99 %); Hard `tumbleSpeed` → 62/68/74/80, `chaseFrac` 0.55 → 0.5; tumbleweed bump hops 1.5× higher.
  - Visual: magnet-catch popups fan out and are smaller/shorter; letterbox blend uses the sand colour (no grey band); chapter ribbon fades while Dango is under it; bigger magnet-meter dots and a ×1.4 HUD on upright phones; jade coin lightened (`#44d1b0`) so it is distinct from copper for colour-blind players; sinking-coin shadow shrinks; label/popup placement fixes; thicker carpet under a custom hero picture.
  - Functional: Enter/Space on the Score Card's focused link no longer starts a hidden game; `startGame()` hides the card; `file://` skips `palette.json` and the Score Card falls back to a plain background on a tainted canvas.
- **Open (not done):** on Normal/Hard the magnet is a free pickup rather than a real decision (playtest ideas: splash sooner while it is on, or let it appear past a tumbleweed).
- **Not yet verified:** a real iPhone/iPad, Safari/WebKit performance, the music by ear, and the exe on Windows (built on Linux). No dedicated performance pass this time (the renderer is the bee game's tuned renderer plus the page turn).

## Stack
- HTML5 canvas + plain JavaScript on `window.POM` in `game/`.
- `world.js` is headless and deterministic: 960×540 logical px, y down, fixed 1/120 s steps; ground points with z for things in the air. Dango hovers on his carpet (z 26 ± 4 bob), glides, banks; coins fly closed-form ballistic arcs (gravity 700 px/s², tiny drag) from the jet to a planned rest spot, flip in the air, bounce up to twice (restitution 0.35), settle with a wobble and sink after `coinLife`; tumbleweeds roll (rotation = distance / radius) and hop on bumps and sharp turns; the magnet: `toMagnet`, `magnetItem`, `magnet {on,left,dur,t}`, pull acceleration with sideways damping so coins curve in without orbiting.
- `render.js` fits the stage (contain), fills the letterbox with the tileable sand, y-sorts props/characters/coins, interpolates with `world.alpha`, pre-rasterizes layers in idle time, and turns the storybook page between chapters.
- `audio.js` synthesizes everything; caught coins pluck the chapter's tune on an oud-like voice (`Audio.songNote`); magnet zwoop + hum.
- Go + WebView2 wrapper in `app/` builds `dist/DangosLuckyOasis.exe` on ports 49513/49523/49533/49543. JS bridge: `pomStoreAll/pomStoreSet/pomStoreDel/pomFullscreen/pomQuit`.
- Original SVG art from `tools/art-characters/gen.py` and `tools/art-environment/gen.py`.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract between modules.
- Kid-friendly: Burble is sleepy and happy; tumbleweeds are grumpy-but-cute and a bump is a "boing", never scary. Original art and sound only.
- Storage keys use the `pom:` prefix (all the games share one GitHub Pages origin).
- `app/web/`, `build/`, `dist/`, `tests/out/`, `tests/sim/out/`, `tests/perf/out|scratch/`, `tests/visual/out/` and the art `out/` folders are build outputs and are gitignored.
