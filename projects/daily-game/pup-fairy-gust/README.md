# Ziggy's Windy Wood

Game of the day for 2026-11-28, made with `/build-game random`. Ziggy is a little pup with a propeller backpack. The friendly robots of the Windy Wood were sorting the forest's winter gems when a big fan sneezed and blew them all over the factory! Tap to puff Ziggy up, glide past swinging robot claws, magnets, gem buckets and crate stacks, and catch every gem. Watch the fans: when their lamps blink, the wind is about to change.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/pup-factory-flight/game/ (iPhone, iPad, desktop browser). On iPhone or iPad, choose "Add to Home Screen" to play full screen.

## How to play
- **Fly:** tap or click anywhere (or `Space`, `↑`, `W`) to puff up; let go and Ziggy glides down. The first tap starts the flight.
- **Points:** each gem +1, each obstacle passed +1, a chapter with no bumps +5.
- **Batteries:** a bump (claw, magnet, bucket, crate stack, air vent or the conveyor floor) costs a battery and Ziggy blinks safely for a moment. Gems charge batteries back. Easy: 4 batteries, one back every 6 gems; Normal: 3 / every 35; Hard: 3 / every 30. No batteries left: Ziggy takes a nap (game over).
- **Wind (the twist):** the big wall fans change direction. Their lamps blink amber and a sign under the score shows the arrow 1.5 s before the push: **Lift!** (up), **Push!** (down), **Slow!** (headwind: the factory slows and Ziggy drifts back) or **Whoosh!** (tailwind: everything speeds up). Each gust blows a new way. Air **vents** lift Ziggy gently.
- **Four storybook chapters** (about 60 s each, with a page turn between them): The Sorting Hall (morning, gentle up/down gusts) → The Paint Shop (noon drizzle, side winds join) → The Gear Garden (sunset, stronger gusts) → The Moonlit Dock (night, Ziggy's headlamp lights the way). Then round 2, a little faster.
- **Keyboard:** `Esc`/`P` pause, `M` sound, `F11` full screen.
- **Change Pictures:** use your own picture for Ziggy, the gems or the factory wall. Pictures are saved on this device only.

## Build and test
- Windows exe: `bash tools/build.sh` → `dist/ZiggysWindyWood.exe`. Needs Go, Node with Playwright, and Python with Pillow. If the Go proxy is blocked, run it with `GOPROXY=direct GOSUMDB=off`. Player data is saved in `%APPDATA%\ZiggysWindyWood\data`.
- Unit tests: `node tests/unit/run.js`
- Smoke test: `node tests/e2e/smoke.js`
- Functional tests: `node tests/e2e/functional.js` (`--only=menus,wind,layout,…`)
- Mobile layer: `node shared/daily-mobile/test_extras.js projects/daily-game/pup-factory-flight` (from the repo root)
- Visual capture: `node tests/visual/capture.js`
- Playtest simulations: `node tests/sim/run.js --quick`, `node tests/sim/sweep.js`, `node tests/sim/dirstats.js`
- Art generators: `python3 tools/art-characters/gen.py` and `python3 tools/art-environment/gen.py`

## URL switches (for testing)
`?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N`
These flags are never saved into the settings, and runs that use them never save a best score.

## Layout
- `game/` — the web game: plain JavaScript on `window.ZWW`, no build step.
  - `world.js` — the rules, motion and wind (no drawing); `bot.js` — the autopilot; `weather.js` — particles.
  - `render.js` — drawing (parallax factory, fans and lamps, page turn, night headlamp); `main.js` — input and modes; `ui.js` — menus; `audio.js` — WebAudio sounds and music; `extras.js` — volume slider and Score Card (shared mobile layer).
- `app/` — the Go + WebView2 Windows wrapper.
- `tools/` — the build script, the icon tools and the art generators.
- `docs/` — `DESIGN.md` (the contract between modules), `MECHANICS.md`, and the QA reports in `reports/`.
- `tests/` — unit, end-to-end, visual and simulation tests.
