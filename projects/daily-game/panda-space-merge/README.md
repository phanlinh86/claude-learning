# Bao's Comet Nursery

Game of the day for 2026-12-10, made with `/build-game random`. Bao, a round little panda astronaut in a bubble helmet, jets above a cosy glass nursery pod on the Moon and drops cosmic eggs. Two eggs of the same kind that touch merge into a bigger, fancier egg, all the way up to the Golden Sun Egg. Two golden eggs hatch a baby moon-chick! Every kind of space weather has its own **gravity**: floaty in the Meteor Drizzle, heavy in the Solar Breeze.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/panda-space-merge/game/ (iPhone, iPad, desktop browser; portrait or landscape). On iPhone or iPad, choose "Add to Home Screen" to play full screen.

## How to play
- **Move and drop:** slide your finger (or move the mouse) to move Bao, let go (or click) to drop the egg. A tap moves Bao there and drops. The dotted guide shows where the egg will land, with this level's gravity.
- **Merge:** two matching eggs that touch become the next kind: Stardust → Comet → Bubblegum Moon → Ringed → Nebula → Mars → Galaxy → Golden Sun. New kinds give 1, 3, 6, 10, 15, 21, 28, 36 points. Two Golden Sun eggs hatch for +100.
- **Combo:** merges within 0.8 s of each other chain into a combo (+1 per step).
- **Gravity:** the gauge shows the pull. Sunny Moonbase 1 g → Meteor Drizzle 0.6 g (floaty, bouncier) → Solar Breeze 1.3 g (heavy, quick drops) → Comet Snow 0.45 g (very floaty). At each level change a "Gravity shift!" banner appears and the pull eases in over 1.5 s; on a lighter shift the eggs in the pod do a little hop. Easy softens the differences.
- **The star-light line:** if eggs stay above it for 2.5 s the game ends. Beep the helper robot rescues you first (takes the top eggs): twice on Easy, once on Normal.
- **Levels:** reach the score goal to move on (eggs stay in the pod); Comet Snow then loops with higher goals.
- **Keyboard:** `←` `→` move, `Space` / `↓` drop, `Esc` pause, `M` sound, `F11` full screen.
- **Change Pictures:** use your own picture for Bao, the eggs (each kind keeps its colour ring and size) or any of the four levels. Pictures are saved on this device only.

## Build and test
- Windows exe: `bash tools/build.sh` → `dist/BaosCometNursery.exe` (Go, Node + Playwright, Python + Pillow; if the Go proxy is blocked use `GOPROXY=direct GOSUMDB=off GOFLAGS=-mod=mod`).
- Unit tests: `node tests/unit/run.js`
- Smoke test: `node tests/e2e/smoke.js`
- Functional tests: `node tests/e2e/functional.js` (`--quick` for a shorter run)
- Mobile extras: `node shared/daily-mobile/test_extras.js projects/daily-game/panda-space-merge` (from the repo root)
- Playtest simulations: `node tests/sim/playtest.js`, `node tests/sim/hispeed.js`, `node tests/sim/feel.js`
- Visual capture: `node tests/visual/capture.js`
- Art generators: `node tools/art-characters/gen.js`, `node tools/art-environment/gen.js`

## URL switches (for testing)
`?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N`
These flags are never saved into the settings. `PSM.debug.setGravity(g, instant)` changes the pull by hand.

## Layout
- `game/` — the web game: plain JavaScript on `window.PSM`, no build step.
  - `world.js` — rules and physics (no drawing): circle eggs, merges, gravity per level (eased), danger/rescue, levels; `predictDrop()` shares the egg step physics.
  - `bot.js` — the autopilot; `weather.js` — space-weather particles and bursts.
  - `render.js` — drawing (gravity gauge, banner, guide); `main.js` — input and game modes; `ui.js` — menus; `audio.js` — WebAudio sounds and music; `extras.js` — volume slider + Score Card (shared daily-mobile layer).
- `app/` — the Go + WebView2 Windows wrapper (port 49613).
- `tools/` — build script, icon tools, art generators.
- `docs/` — `DESIGN.md` (contract), `MECHANICS.md`, QA reports in `reports/`.
- `tests/` — unit, end-to-end, visual and simulation tests.
