# Cogsy's Firefly Farm

Game of the day for 2026-12-11, made with `/build-game random`. Cogsy is a little robot pup who helps out on Granny Clover's farm. He carries a springy bounce-mat on his back: slide him left and right, bounce the glow-ball up in big gravity arcs, break the crates, flower boxes, pumpkins and lily pads, and catch the fireflies that flutter free. Every part of the farm has its own gravity.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/pup-farm-bounce/game/ (iPhone, iPad, desktop browser). On iPhone/iPad, tap Share → Add to Home Screen for a full-screen icon.

## How to play
- **Move:** slide a finger anywhere (or move the mouse, or ← →) and Cogsy follows.
- **Serve:** tap or click (Space/Enter). The ball also serves by itself after 3 seconds. Before every serve a **dotted arc** shows exactly where the ball will fly under this biome's gravity.
- **Aim:** where the ball lands on the mat sets the arc: the middle sends it straight up, the edges send it in a wide curve. Every arc reaches the same height; lighter gravity just makes it slower.
- **Score:**
  - block +10 (big blocks take 2 hits, +10 each);
  - every block after the 2nd before the ball comes back to Cogsy: +5 combo;
  - firefly caught +25 (blocks free fireflies now and then, glass jars always);
  - biome cleared +100, plus +20 per heart.
- **Hearts:** you start with 3 (max 5). The ball falling past Cogsy costs one. You get +1 for every 10 fireflies and +1 for every biome. On Easy a hay-net saves the ball up to 16 times per biome (once on Normal, never on Hard).
- **The lantern:** lantern blocks drop a little lantern. Catch it and for 12 s (Easy; 10 Normal, 8 Hard) fireflies curve toward Cogsy and the ball waits on his mat when it lands: slide to aim the arc, tap to let go.
- **Biomes and gravity (the twist):** Apple Orchard (normal, 1 g) → Dandelion Meadow (floaty, 0.75 g) → Pumpkin Patch (heavy, 1.15 g) → Moonlit Duck Pond (moon, 0.45 g), then round 2, a little faster. The gravity eases in at each biome start, with a banner, a slide-whistle and a gauge in the HUD.
- **Change Pictures:** use your own picture for Cogsy, the ball, the firefly or any of the four biomes. Pictures are saved on this device only.
- **Settings:** sound, music, volume, difficulty (Easy is the default), full screen, reset best scores. Game over has a **Score Card** to share.

## Build and test
- Windows exe: `bash tools/build.sh` → `dist/CogsysFireflyFarm.exe`. Needs Go, Node with Playwright, and Python with Pillow. If the Go module proxy is blocked, the script retries with `GOPROXY=direct GOSUMDB=off` by itself. Player data is saved in `%APPDATA%\CogsysFireflyFarm\data`.
- Unit tests: `node tests/unit/run.js`
- Smoke test: `node tests/e2e/smoke.js`
- Functional tests: `node tests/e2e/functional.js` (add `--quick` for a shorter run)
- Mobile layer (volume + Score Card): `node shared/daily-mobile/test_extras.js projects/daily-game/pup-farm-bounce` from the repo root
- Visual capture: `node tests/visual/capture.js` (`ONLY=screens,zones,magnet,bursts,hud,cb,custom`)
- Playtest simulations: `node tests/sim/playtest.js`, and the big one `node tests/sim/hispeed.js --n 100`
- Art generators: `node tools/art-characters/gen.js` and `node tools/art-environment/gen.js`; home-screen icons: `node tools/render_mobile_icons.js`
- The browser tests serve `game/` over a local http server (`tests/e2e/serve.js`), like GitHub Pages.

## URL switches (for testing)
`?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N`
These flags are never saved into the settings. `debug=1` draws the hit boxes (blocks, ball, Cogsy's bounce line, the firefly catch box).
Test hooks (internal names: gem = firefly, magnet = lantern): `CFF.debug.giveMagnet()`, `CFF.debug.drop('gem'|'magnet')`, `gotoLevel(i)`, `clearBricks(n)`, `setBot(on, skill)`, `setSpeed(n)`.

## Layout
- `game/` — the web game: plain JavaScript on `window.CFF`, no build step.
  - `world.js` — the game rules and the gravity physics, including `previewArc()` for the aim guide (no drawing).
  - `bot.js` — the autopilot (title demo and tests).
  - `weather.js` — the ambient particles per biome (petals, sun motes, dandelion seeds, tumbling leaves, fireflies, mist).
  - `render.js` — drawing: the biome backgrounds, Cogsy, the ball, fireflies, the lantern, the dotted arc, the trot transition, the HUD with the gravity gauge.
  - `main.js` — input and game modes.
  - `ui.js` — menus.
  - `audio.js` — sounds and music, made with WebAudio.
  - `extras.js` — the shared volume slider and Score Card (from `shared/daily-mobile/`).
- `app/` — the Go + WebView2 Windows wrapper.
- `tools/` — the build script, the icon tools and the art generators.
- `docs/` — `DESIGN.md` (the contract between modules), `MECHANICS.md`, and the QA reports in `reports/`.
- `tests/` — unit, end-to-end, visual and simulation tests.
