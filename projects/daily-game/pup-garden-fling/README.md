# Tinker's Puddle Fling

Game of the day for 2026-12-09, made with `/build-game random`. Tinker is a little ginger rocket kitten in a bubble helmet. You fling him from a candy-cane slingshot across four candy planets. He grabs shells in mid-air and tries to land on the wobbly jelly landing pad. Every planet pulls differently: floaty on Gumdrop Planet, heavy on Cocoa Planet, so the same pull flies a different arc on each one.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/pup-garden-fling/game/ (iPhone, iPad, desktop browser). On iPhone or iPad, choose "Add to Home Screen" to play full screen.

## How to play
- **Fling:** drag back anywhere on the screen and let go. The dots show where Tinker will fly on this planet's gravity.
- **Zoom:** while Tinker is in the air, tap once for a little rocket zoom upwards. You get one zoom per fling.
- **Gravity (the twist):** each planet has its own gravity, shown by the badge under the shell counter (feather = floaty, anchor = heavy):
  - Sprinkle Moon 0.85 g, Gumdrop Planet 0.6 g (floaty: pull less, long hang time), Cocoa Planet 1.3 g (heavy: pull harder, quick steep arcs), Cotton-Candy Nebula 1.0 g.
- **Points:**
  - each shell +1 (golden shell +3);
  - landing on the jelly pad +2;
  - the white star in the middle +3 more;
  - each landing in a row adds +1 more, up to +4.
- **Hearts:** missing the pad costs a heart (Easy 6, Normal 3, Hard 3 hearts). Shells give hearts back: every 8 on Easy, 20 on Normal, 25 on Hard.
- **Planets:** land 6 (Easy) / 9 (Normal) / 9 (Hard) times to fly on: Sprinkle Moon → Gumdrop Planet (the pad drifts) → Cocoa Planet (a sleepy marshmallow cloudlet) → Cotton-Candy Nebula (two cloudlets, smallest pad). Then the planets loop, a little harder each round. Easy has one cloudlet fewer.
- **Keyboard:** `←` `→` power, `↑` `↓` angle, `Space` fling (again in the air = zoom), `Esc` pause, `M` sound, `F11` full screen.
- **Change Pictures:** use your own picture for Tinker, the shell or any of the four planets. Pictures are saved on this device only.

## Build and test
- Windows exe: `bash tools/build.sh` → `dist/TinkersPuddleFling.exe` (Go, Node + Playwright, Python + Pillow; if the Go proxy is blocked use `GOPROXY=direct GOSUMDB=off`). Data is saved in `%APPDATA%\TinkersPuddleFling\data`.
- Unit tests: `node tests/unit/run.js`
- Smoke test: `node tests/e2e/smoke.js`
- Functional tests: `node tests/e2e/functional.js` (`--quick` for a shorter run)
- Mobile extras: `node shared/daily-mobile/test_extras.js projects/daily-game/pup-garden-fling` (from the repo root)
- Visual capture: `node tests/visual/capture.js`
- Playtest simulations: `node tests/sim/playtest.js`, `node tests/sim/extra.js`
- Art generators: `node tools/art-characters/gen.js`, `node tools/art-environment/gen.js` (contact sheets: `sheet.js` next to them)

## URL switches (for testing)
`?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N`
These flags are never saved into the settings.

## Layout
- `game/` — the web game: plain JavaScript on `window.PGF`, no build step.
  - `world.js` — rules and physics (no drawing): one step function for flight, preview, bot and shell arcs; gravity per planet.
  - `bot.js` — the autopilot; `weather.js` — planet particles and bursts.
  - `render.js` — drawing; `main.js` — input and game modes; `ui.js` — menus; `audio.js` — WebAudio sounds and music; `extras.js` — volume slider + Score Card (shared daily-mobile layer).
- `app/` — the Go + WebView2 Windows wrapper.
- `tools/` — build script, icon tools, art generators.
- `docs/` — `DESIGN.md` (contract), `MECHANICS.md`, QA reports in `reports/`, contact sheets in `art/`.
- `tests/` — unit, end-to-end, visual and simulation tests.
