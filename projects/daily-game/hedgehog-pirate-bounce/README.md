# Pip's Windy Treasure

Game of the day for 2026-12-26, made with `/build-game random`. Pip is a little hedgehog who skateboards along the boardwalks of the Breezy Isles. He holds a springy, striped bounce-sail over his spikes: skate left and right, bounce the beach ball up in big curving arcs, break the crates, barrels and ice blocks, and catch the coins that tumble free. The sea wind keeps turning: watch the ship's flag, because a gust pushes the ball and the coins sideways.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/hedgehog-pirate-bounce/game/ (iPhone, iPad, desktop browser). On iPhone/iPad, tap Share → Add to Home Screen for a full-screen icon.

## How to play
- **Move:** slide a finger anywhere (or move the mouse, or ← →) and Pip skates there.
- **Serve:** tap or click (Space/Enter). The ball also serves by itself after 3 seconds. Before every serve a **dotted arc** shows where the ball will fly with the wind blowing right now.
- **Aim:** where the ball lands on the sail sets the arc: the middle sends it straight up, the edges send it in a wide curve.
- **The wind (the twist):** every island has a wind that changes direction every few seconds. It pushes the ball while it flies and makes the coins drift. A change is always announced 1.5 s ahead: Gusty the little cloud floats in and puffs, the flag turns, the HUD says "Wind coming!" and a whoosh plays. The new wind eases in over a second.
- **Score:**
  - crate +10 (big ones take 2 hits, +10 each);
  - every crate after the 2nd before the ball comes back to Pip: +5 combo;
  - coin caught +25 (crates drop coins now and then, treasure chests always);
  - island cleared +100, plus +20 per heart.
- **Hearts:** you start with 3 (max 5). The ball falling past Pip costs one. You get +1 for every 10 coins and +1 for every island. On Easy a rope-net saves the ball up to 16 times per island (once on Normal, never on Hard).
- **The lucky compass:** compass blocks drop a golden compass in a bubble. Catch it and for 12 s (Easy; 10 Normal, 8 Hard) coins curve toward Pip and the ball waits on his sail when it lands: slide to aim, tap to let go.
- **Islands:** Palm Beach (gentle breezes, starts calm) → Jungle Cove (breezier) → Windy Cliffs (the windiest) → Frosty Isle (chilly gusts that turn often), then round 2, a little faster.
- **Change Pictures:** use your own picture for Pip, the ball, the coin or any of the four islands. Pictures are saved on this device only.
- **Settings:** sound, music, volume, difficulty (Easy is the default), full screen, reset best scores. Game over has a **Score Card** to share.

## Build and test
- Windows exe: `bash tools/build.sh` → `dist/PipsWindyTreasure.exe`. Needs Go, Node with Playwright, and Python with Pillow. If the Go module proxy is blocked, the script retries with `GOPROXY=direct GOSUMDB=off` by itself. Player data is saved in `%APPDATA%\PipsWindyTreasure\data`.
- Unit tests: `node tests/unit/run.js`
- Smoke test: `node tests/e2e/smoke.js`
- Functional tests: `node tests/e2e/functional.js`
- Mobile layer (volume + Score Card): `node shared/daily-mobile/test_extras.js projects/daily-game/hedgehog-pirate-bounce` from the repo root
- Visual capture: `node tests/visual/capture.js` and `node tests/visual/extra.js` (`ONLY=<section>`)
- Playtest simulations: `node tests/sim/hispeed.js --n 40`, `node tests/sim/windfeel.js`, `node tests/sim/cmpwind.js`
- Art generators: `node tools/art-characters/gen.js` and `node tools/art-environment/gen.js`; home-screen icons: `node tools/render_mobile_icons.js`
- The browser tests serve `game/` over a local http server (`tests/e2e/serve.js`), like GitHub Pages.

## URL switches (for testing)
`?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N`
These flags are never saved into the settings. `debug=1` draws the hit boxes.
Test hooks (internal names: gem = coin, magnet = compass, paddle = Pip): `PWT.debug.setWind(ax)`, `giveMagnet()`, `drop('gem'|'magnet')`, `gotoLevel(i)`, `clearBricks(n)`, `setBot(on, skill)`, `setSpeed(n)`.

## Layout
- `game/` — the web game: plain JavaScript on `window.PWT`, no build step.
  - `world.js` — the game rules, the ball's gravity arcs and the wind, including `previewArc()` for the aim guide (no drawing).
  - `bot.js` — the autopilot (title demo and tests).
  - `weather.js` — the ambient particles per island (petals, sand, leaves, sea spray, snow), all drifting with the wind.
  - `render.js` — drawing: the islands, Pip, the ball, coins, the compass, the flag, Gusty, the dotted arc, the sail transition, the HUD with the wind gauge.
  - `main.js` — input and game modes. `ui.js` — menus. `audio.js` — sounds and music, made with WebAudio.
  - `extras.js` — the shared volume slider and Score Card (from `shared/daily-mobile/`).
- `app/` — the Go + WebView2 Windows wrapper.
- `tools/` — the build script, the icon tools and the art generators.
- `docs/` — `DESIGN.md` (the contract between modules), `MECHANICS.md`, and the QA reports in `reports/`.
- `tests/` — unit, end-to-end, visual and simulation tests.
