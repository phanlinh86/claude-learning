# Bizzy's Frosty Kitchen (daily game, 2026-11-29)

## Goal
A family-friendly top-down collector with gentle chasers. Bizzy the bee flies around a cozy winter kitchen catching the snowflakes that Frostie the friendly ice-maker puffs out (each flake rings the next note of the zone's song). Every 10th flake blows a bubble shield that bounces off one jelly (the twist). Slow, wobbly raspberry jellies cost a heart if they bump Bizzy without a bubble. Four depth zones (Countertop → Fridge Shelf → Freezer Drawer → Ice Cellar), then the trip loops. Requirement: `REQUIREMENT.md`. Made with `/build-game random`, forked from `../panda-volcano-melody` (same genre).

## Status
v1.0, built and tested on 2026-11-29.
- **QA results:** unit 31/31; smoke passes; functional 398/398 (`docs/reports/functional.md`); `test_extras` 28/28; visual review `docs/reports/visual.md`; playtest `docs/reports/playtest.md`; performance `docs/reports/performance.md`.
- **Applied after QA:**
  - Playtest (config): `pickR` 34 → 40, Easy `flakeLife` 14 → 20, Normal jellies 1/1/2/3.
  - Performance: `perf.patch` (shield drawn from one cached raster and scaled; next zone's ground rasterized in 4 idle bands).
  - Visual: HUD groups fade to 30 % while Bizzy or a high flake is behind them; banners/ribbons start on the half of the screen away from Bizzy; popups ("+N", Ouch, honey, bubble) sit well above her face or below her near the top; jelly gait wobble; stronger shield meter (HUD colour, bright dots); meter label 15 px; cool shadow colour; the bubble pops on contact with its rim (`shieldReach` 14); a shield earned on the last flake of a zone is named in the clear banner.
- **Open (not done):** portrait HUD is still the landscape HUD scaled down (small on phones held upright); a ribbon that started while Bizzy was low stays at the top if she flies up under it (≤1.6 s); first title frame at 4× CPU ≈ 1.6–2 s; zone crossfade at 4× CPU 50–80 ms frames.
- **Not yet verified:** a real iPhone/iPad, Safari/WebKit performance, the songs by ear, and the exe on Windows (built on Linux).

## Stack
- HTML5 canvas + plain JavaScript on `window.BKF` in `game/`.
- `world.js` is headless and deterministic: 960×540 logical px, y down, fixed 1/120 s steps; ground points with z for things in the air. Bizzy hovers (z 26 ± 4 bob), glides a little (brake 1100 px/s²), banks; flakes puff up from the spout then fall with air drag (terminal 62 px/s) and pendulum sway to a planned landing spot, catchable below z 70, melt on the floor; jellies seek/wander with obstacle sliding and a squash spring; the shield: `bubble {on,t,popT}`, `toShield`, events `shieldUp/shieldPop/shieldBonus`.
- `render.js` fits the stage (contain), fills the letterbox with the tileable floor tiles, y-sorts props/characters/flakes, interpolates with `world.alpha`, pre-rasterizes layers in idle time.
- `audio.js` synthesizes everything; caught flakes ring the zone's song on a celesta voice (`Audio.songNote`).
- Go + WebView2 wrapper in `app/` builds `dist/BizzysFrostyKitchen.exe` on ports 49013/49023/49033/49043. JS bridge: `bkStoreAll/bkStoreSet/bkStoreDel/bkFullscreen/bkQuit`.
- Original SVG art from `tools/art-characters/gen.py` and `tools/art-environment/gen.py`.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract between modules.
- Kid-friendly: the bee has no stinger; Frostie is sleepy and happy; jellies are grumpy-but-cute and a bump is a "boing", never scary. Original art and sound only.
- Storage keys use the `bkf:` prefix (all the games share one GitHub Pages origin).
- `app/web/`, `build/`, `dist/`, `tests/out/`, `tests/sim/out/`, `tests/perf/out|scratch/`, `tests/visual/out/` and the art `out/` folders are build outputs and are gitignored.
