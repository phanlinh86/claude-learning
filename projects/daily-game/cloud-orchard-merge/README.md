# Drizzle's Deep Orchard

Game of the day for 2026-12-27, made with `/build-game random`. Drizzle the little cloud sprite and Mo the mole are planting a magic orchard that grows deeper and deeper under the farm. Tap a soil square and Drizzle rains a seed onto it. Put three of the same side by side and they hop together and grow: seeds → sprout → sapling → apple tree, which shakes its apples into the basket and makes room. Fill the basket to dig down to the next zone.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/cloud-orchard-merge/game/ (iPhone, iPad — upright or sideways — and desktop browsers). On iPhone/iPad, tap Share → Add to Home Screen for a full-screen icon.

## How to play
- **Plant:** tap or click an empty soil square (keyboard: arrows choose a square, Space / Enter plants). Moving the mouse, or sliding a finger, glides Drizzle over that column: a dotted rain line shows where the drop falls, the square glows, and pieces that would join get a white ring and an arrow. On a touch screen the piece is planted where you lift your finger.
- **Grow:** 3 or more of the same piece touching side by side (not diagonally) merge into the next one **on the square you just planted**, and can chain: 3 seeds → sprout, 3 sprouts → sapling, 3 saplings → apple tree. The little badge on the glowing square shows what it will grow into. The bubble on the right shows the **next** piece.
- **Apples:** an apple tree shakes 5 apples into the basket (+2 for every extra sapling in the group) and its square empties. Fill the basket to dig down.
- **The combo vine (the twist):** every merge grows the vine one leaf; every 3 leaves a flower opens and your points are multiplied ×2 … ×5. A new flower also gives Drizzle a **rainbow drop**, which joins any group. Three plantings in a row without a merge wilt a flower (the 3 water drops under the ×N badge count down).
- **Pebbles** (from zone 2): 3 pebbles together turn into a shiny crystal that pops for a bonus. On Normal and Hard a pebble can tumble out of the soil after a planting.
- **Full board:** the game ends when every square is taken. Mo the mole digs a few small pieces away first: once per zone on Easy, once per game on Normal, never on Hard. The board glows red when 4 or fewer squares are left.
- **Zones:** Sunny Orchard → Rabbit Burrows → Root Cellar → Glow-worm Grotto, then round 2 with bigger goals.
- **Change Pictures:** use your own picture for Drizzle, the apple or any of the four zones (saved on this device only).
- **Settings:** sound, music, volume, difficulty (Easy is the default), full screen, reset best scores. Game over has a **Score Card** to share.

## Build and test
- Windows exe: `bash tools/build.sh` → `dist/DrizzlesDeepOrchard.exe` (Go, Node with Playwright, Python with Pillow; retries with `GOPROXY=direct GOSUMDB=off` if the Go proxy is blocked). Player data: `%APPDATA%\DrizzlesDeepOrchard\data`.
- Unit tests: `node tests/unit/run.js` (`--stats` adds the tuning table)
- Smoke test: `node tests/e2e/smoke.js`
- Functional tests: `node tests/e2e/functional.js` (`--quick` for a shorter soak)
- Mobile layer: `node shared/daily-mobile/test_extras.js projects/daily-game/cloud-orchard-merge` from the repo root
- Visual capture: `node tests/visual/capture.js`; playtest simulation: `node tests/sim/playtest.js --patch base`
- Art generators: `node tools/art-characters/gen.js`, `node tools/art-environment/gen.js`; home-screen icons: `node tools/render_mobile_icons.js`

## URL switches (for testing)
`?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N` — never saved into the settings.
Test hooks: `DDO.debug.place(c, r)`, `set(c, r, kind, tier)`, `clear()`, `fill(leave)`, `gift()`, `gotoLevel(i)`, `setBot(on, skill)`, `setSpeed(n)`, `cellToClient(c, r)`, `getState()`.

## Layout
- `game/` — the web game: plain JavaScript on `window.DDO`, no build step.
  - `world.js` — the board rules, Drizzle's glide, the falling raindrop, the hops (no drawing); `bot.js` — the autopilot; `weather.js` — ambient particles per zone.
  - `render.js` — the zones, garden bed, pieces, Drizzle, Mo, vine, basket, juice and HUD; `main.js` — input and modes; `ui.js` — menus; `audio.js` — WebAudio sounds and music; `extras.js` — shared volume slider and Score Card.
- `app/` — the Go + WebView2 Windows wrapper. `tools/` — build script, icon tools, art generators.
- `docs/` — `DESIGN.md` (the contract), `MECHANICS.md`, QA reports in `reports/`. `tests/` — unit, e2e, visual and simulation tests.
