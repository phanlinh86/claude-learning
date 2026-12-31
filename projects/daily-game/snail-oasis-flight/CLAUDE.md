# Nutmeg's Oasis Orbit (daily game, 2026-12-31)

## Goal
A family-friendly one-button flyer (no pipes) through desert oases on four tiny planets. Nutmeg the jetpack snail catches fluttering leaves past hanging lanterns, date bunches and water gourds, sandstone/pot/pillar/rug stacks and oasis fountains that lift her. The twist: a combo meter that grows the score multiplier — 4 leaves in a row grow a sprout on her shell (×2 … ×5); a missed leaf empties the pips (Normal/Hard: −1 step), a bump −1 step. Planets with a starry warp + banner: Honey Dune, Rosy Rock, Ringed Sand, Twin-Moon (night, antenna lamp). Requirement: `REQUIREMENT.md`. Made with `/build-game random`, forked from `../pup-fairy-gust`.

## Status
v1.0, built and tested on 2026-12-31.
- **QA:** unit tests, smoke, functional (`docs/reports/functional.md`), visual review (`docs/reports/visual.md`), playtest (`docs/reports/playtest.md`), `test_extras.js`.
- **Applied after QA:** home-screen icons re-rendered (were the old pup); Oasis background preview; planet banner moved onto the sand strip; warp streaks wider on the front layer; crown sprouts spread out + golden bud at ×5; visible antenna lamp and a brighter night glow; planet sky above the stage on tall iPads; heart hint only while playing; title demo on Easy; Normal heart back every 30 leaves (playtest).
- **Open (P3s):** see `docs/reports/visual.md`.
- **Not yet verified:** a real iPhone or iPad, the music by ear, and the exe on Windows.

## Stack
- HTML5 canvas and plain JavaScript on `window.NOO` in `game/`.
- `world.js` is headless and deterministic: stage 960×540 px, y down, fixed 1/120 s steps, Nutmeg's home x 260, obstacles spawn at x 1240. Combo: `w.combo = {pips, mult, pipsPerStep, multMax, flash, lastDir}`; events `leaf{score,mult}`, `combo`, `multUp`, `multDown{why}`, `comboMiss`. `w.wind` is a calm stub (only `fan` = windcatcher spin, follows the multiplier).
- `render.js` fits the stage (contain) and fills the letterbox with the tileable layers (outside 0.08, oasis arches 0.35, meerkats 0.55, sand 1.0); tall screens get the planet's sky above.
- Internal names kept from the fork: `pup_*` = Nutmeg, `batteries` = hearts, `vent` = fountain, `hang_bell/nest/lantern` = lantern/dates/gourd, `stack_stump/shroom/stone/log` = sandstone/pot/pillar/rug, `robot_*` = meerkat, `room/fan` = windcatcher.
- The Go + WebView2 wrapper in `app/` builds `dist/NutmegsOasisOrbit.exe` on ports 50913/50923/50933/50943.
- Original SVG art from `tools/art-*/gen.py`; sound synthesized with WebAudio.

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract between modules.
- Kid-friendly: bumps are boings and giggles, the night is cozy; original art and sound only. Nutmeg is "she".
- Storage keys use the `noo:` prefix, because all the games share one GitHub Pages origin.
- `app/web/`, `build/`, `dist/`, `tests/out/`, `tests/sim/out/` and the art `out/` folders are build outputs and are gitignored.
