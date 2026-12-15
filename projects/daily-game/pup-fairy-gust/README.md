# Ziggy's Windy Wood

Game of the day for 2026-12-15, made with `/build-game random`. Ziggy is a little robot pup with a maple-seed propeller. The fairies dropped their gems all over the Windy Wood, and the wind keeps blowing them around! Tap to puff Ziggy up, glide under hanging bluebells, nests and firefly lanterns, over stumps, toadstools and mossy stones, and catch every gem. When the pinwheel flowers spin up and their glow-caps blink, the wind is about to change — and the gems drift with it.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/pup-fairy-gust/game/ (iPhone, iPad, desktop browser). On iPhone or iPad, choose "Add to Home Screen" to play full screen.

## How to play
- **Fly:** tap or click anywhere (or `Space`, `↑`, `W`) to puff up; let go and Ziggy glides down. The first tap starts the flight.
- **Points:** each gem +1, each obstacle passed +1, a weather level with no bumps +5.
- **Batteries:** a bump (bluebell, nest, lantern, a stump/toadstool/stone/log stack, a puffball or the forest floor) costs a battery and Ziggy blinks safely for a moment. Gems charge batteries back. Easy: 4 batteries, one back every 6 gems; Normal: 3 / every 45; Hard: 3 / every 30. No batteries left: Ziggy takes a nap (game over).
- **Wind (the twist):** the pinwheel flowers in the tree trunks spin up and their glow-caps blink amber, and a sign under the score shows the arrow 1.5 s before the push: **Lift!** (up), **Push!** (down), **Slow!** (headwind: the forest slows and Ziggy drifts back) or **Whoosh!** (tailwind). Each gust blows a new way, and the floating gems drift with it. **Puffball mushrooms** blow a soft column of air that lifts Ziggy.
- **Four weather levels** (about 60 s each, with a soft crossfade and a banner): Sunny Glade (gentle up/down gusts) → Rainy Hollow (side winds join, puffballs appear) → Windy Ridge (the windiest: frequent, strong gusts, leaves and dandelion seeds) → Snowy Moonwood (night, Ziggy's nose lamp lights the way). Then round 2, a little faster.
- **Keyboard:** `Esc`/`P` pause, `M` sound, `F11` full screen.
- **Change Pictures:** use your own picture for Ziggy, the gems or the forest background. Pictures are saved on this device only.

## Build and test
- Windows exe: `bash tools/build.sh` → `dist/ZiggysWindyWood.exe`. Needs Go, Node with Playwright, and Python with Pillow. Player data is saved in `%APPDATA%\ZiggysWindyWood\data`.
- Unit tests: `node tests/unit/run.js`
- Smoke test: `node tests/e2e/smoke.js`
- Functional tests: `node tests/e2e/functional.js` (`--only=menus,wind,weather,gemwind,layout,…`)
- Mobile layer: `node shared/daily-mobile/test_extras.js projects/daily-game/pup-fairy-gust` (from the repo root)
- Visual capture: `node tests/visual/capture.js`, `node tests/visual/extra.js`
- Playtest simulations: `node tests/sim/run.js --quick`, `node tests/sim/sweep.js`
- Art generators: `python3 tools/art-characters/gen.py` and `python3 tools/art-environment/gen.py`

## URL switches (for testing)
`?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N`
These flags are never saved into the settings, and runs that use them never save a best score.

## Layout
- `game/` — the web game: plain JavaScript on `window.ZWW`, no build step.
  - `world.js` — the rules, motion, wind and wind-blown gems (no drawing); `bot.js` — the autopilot; `weather.js` — weather particles.
  - `render.js` — drawing (parallax forest, pinwheel flowers and glow-caps, weather crossfade, night nose lamp); `main.js` — input and modes; `ui.js` — menus; `audio.js` — WebAudio sounds and music; `extras.js` — volume slider and Score Card (shared mobile layer).
- `app/` — the Go + WebView2 Windows wrapper.
- `tools/` — the build script, the icon tools and the art generators.
- `docs/` — `DESIGN.md` (the contract between modules), `MECHANICS.md`, and the QA reports in `reports/`.
- `tests/` — unit, end-to-end, visual and simulation tests.
