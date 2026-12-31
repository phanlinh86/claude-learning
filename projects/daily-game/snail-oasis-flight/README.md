# Nutmeg's Oasis Orbit

Game of the day for 2026-12-31, made with `/build-game random`. Nutmeg is a little snail with a silver jetpack who hops from planet to planet visiting their desert oases. A breeze has shaken the palm trees and their leaves are fluttering everywhere! Tap to puff her jetpack, float under hanging lanterns, date bunches and water gourds, over sandstone blocks, clay pots, pillars and rolled rugs, and catch the leaves. Catch them in a row and her shell grows a leafy crown that multiplies every leaf: ×2, ×3, ×4, ×5.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/snail-oasis-flight/game/ (iPhone, iPad, desktop browser). On iPhone or iPad, choose "Add to Home Screen" to play full screen.

## How to play
- **Fly:** tap or click anywhere (or `Space`, `↑`, `W`) to puff up; let go and Nutmeg floats down. The first tap starts the flight.
- **Points:** each leaf +1 × the multiplier, each obstacle passed +1, a planet with no bumps +5.
- **Leafy crown (the twist):** the meter under the score has 4 leaf pips. 4 leaves in a row grow a sprout on Nutmeg's shell and the multiplier goes up one step, up to ×5 (a golden bud blooms). Letting a leaf flutter past empties the pips (on Normal and Hard it also drops a step); a bump drops a step. The windcatchers spin faster and the lamps glow warmer as the crown grows.
- **Hearts:** a bump (a lantern, date bunch, gourd, stack, fountain or the sand) costs a heart and Nutmeg blinks safely for a moment. Leaves win hearts back. Easy: 4 hearts, one back every 6 leaves; Normal: 3 / every 30; Hard: 3 / every 30. No hearts left: Nutmeg takes a nap (game over). **Oasis fountains** splash a soft column of spray that lifts her.
- **Four planets** (about 60 s each, with a starry warp and a banner): Honey Dune Planet → Rosy Rock Planet (fountains appear) → Ringed Sand Planet → Twin-Moon Planet (night: her antenna lamp lights the way and the leaves glow). Then round 2, a little faster.
- **Keyboard:** `Esc`/`P` pause, `M` sound, `F11` full screen.
- **Change Pictures:** use your own picture for Nutmeg, the leaves or the oasis background. Pictures are saved on this device only.

## Build and test
- Windows exe: `bash tools/build.sh` → `dist/NutmegsOasisOrbit.exe`. Needs Go, Node with Playwright, and Python with Pillow. Player data is saved in `%APPDATA%\NutmegsOasisOrbit\data`.
- Unit tests: `node tests/unit/run.js`
- Smoke test: `node tests/e2e/smoke.js`
- Functional tests: `node tests/e2e/functional.js`
- Mobile layer: `node shared/daily-mobile/test_extras.js projects/daily-game/snail-oasis-flight` (from the repo root)
- Visual capture: `node tests/visual/capture.js`, `node tests/visual/extra.js`
- Playtest simulations: `node tests/sim/run.js`, `node tests/sim/sweep.js`
- Art generators: `python3 tools/art-characters/gen.py` and `python3 tools/art-environment/gen.py`; home-screen icons: `node tools/render_mobile_icons.js`

## URL switches (for testing)
`?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N`
These flags are never saved into the settings, and runs that use them never save a best score.

## Layout
- `game/` — the web game: plain JavaScript on `window.NOO`, no build step.
  - `world.js` — the rules, motion, combo meter and fluttering leaves (no drawing); `bot.js` — the autopilot; `weather.js` — planet ambience and the warp.
  - `render.js` — drawing (parallax oasis, windcatchers and combo lamps, the leafy crown, HUD meter, planet crossfade, night antenna lamp); `main.js` — input and modes; `ui.js` — menus; `audio.js` — WebAudio sounds and music; `extras.js` — volume slider and Score Card (shared mobile layer).
- `app/` — the Go + WebView2 Windows wrapper.
- `tools/` — the build script, the icon tools and the art generators.
- `docs/` — `DESIGN.md` (the contract between modules), `MECHANICS.md`, and the QA reports in `reports/`.
- `tests/` — unit, end-to-end, visual and simulation tests.
