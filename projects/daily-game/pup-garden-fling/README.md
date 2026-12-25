# Tinker's Puddle Fling

Game of the day for 2026-12-25, made with `/build-game random`. Tinker is a little robot pup with orange floppy ears and red rubber boots. You fling him from a garden slingshot (a forked apple branch with a green garden-hose band) up the four rainy floors of Puddle Tower. He grabs seashells in mid-air and tries to land on a soft moss pot. The twist is a **magnet power-up**: fly through the blue magnet bubble and for the next 3 flings nearby shells curve in and zip to Tinker.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/pup-garden-fling/game/ (iPhone, iPad, desktop browser). On iPhone or iPad, choose "Add to Home Screen" to play full screen.

## How to play
- **Fling:** drag back anywhere on the screen and let go. The dots show where Tinker will fly (they turn blue on a magnet fling).
- **Umbrella:** once Tinker starts falling, tap once to pop his red umbrella for a little lift and a soft float. One umbrella per fling.
- **Magnet (the twist):** a magnet bubble hangs on a good flight path every few shots (Easy every 3rd, Normal 4th, Hard 5th). Fly through it: for 3 flings every shell near Tinker curves in to him. The badge under the shell counter shows the flings left.
- **Points:**
  - each shell +1 (golden shell +3);
  - landing on the moss pot +2;
  - the white daisy in the middle +3 more;
  - each landing in a row adds +1 more, up to +4.
- **Hearts:** a puddle splash costs a heart (Easy 6, Normal 3, Hard 3 hearts). Shells give hearts back: every 8 on Easy, 20 on Normal, 25 on Hard. Landing on the crates under the sling is a free retry.
- **Floors:** land 6 (Easy) / 9 (Normal) / 9 (Hard) times to take the lift up: Potting Shed (still pot) → Fern Glasshouse (the pot slides) → Lily Pond Balcony (a sleepy rain cloud) → Rooftop Rain Garden (two clouds, smallest pot). Then the floors loop, a little harder each round. Easy has no clouds and a wider pot.
- **Keyboard:** `←` `→` power, `↑` `↓` angle, `Space` fling (again in the air = umbrella), `Esc` pause, `M` sound, `F11` full screen.
- **Change Pictures:** use your own picture for Tinker, the shell or any of the four floors. Pictures are saved on this device only.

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
  - `world.js` — rules and physics (no drawing): one step function for flight, preview, bot and shell arcs (magnet pull included).
  - `bot.js` — the autopilot; `weather.js` — rain, mist, petals and bursts per floor.
  - `render.js` — drawing; `main.js` — input and game modes; `ui.js` — menus; `audio.js` — WebAudio sounds and music; `extras.js` — volume slider + Score Card (shared daily-mobile layer).
- `app/` — the Go + WebView2 Windows wrapper.
- `tools/` — build script, icon tools, art generators.
- `docs/` — `DESIGN.md` (contract), `MECHANICS.md`, QA reports in `reports/`, contact sheets in `art/`.
- `tests/` — unit, end-to-end, visual and simulation tests.
