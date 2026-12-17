# Pim's Leaf Factory

Daily game for 2026-12-17, made with `/build-game random`. In a cheerful robot factory, Bolt the leaf-press robot puffs shiny tin leaves out of his chute **on the beat**. Each leaf sways down like a real leaf (air drag + a pendulum swing that crosses its centre line on every beat) and lands on one of three springy pads **on a later beat**. Pim the little penguin bonks the pad just as it lands: *boing!* Keep catching in a row and **Pim grows bigger** (the twist): ×2, ×3, ×4 points, a deeper boing, a heavier waddle. Work the Dawn, Noon, Sunset (breezy, wide swings) and Night (glowing leaves) shifts.

## Play
- **iPhone / iPad (portrait or landscape) and any browser:** https://phanlinh86.github.io/claude-learning/projects/daily-game/penguin-factory-beat/game/
  On iPhone/iPad: Safari → Share → **Add to Home Screen** for a full-screen app icon. You can also open `game/index.html` straight from disk.
- **Windows:** run `bash tools/build.sh` to make `dist/PimsLeafFactory.exe`, a portable exe that uses WebView2 (local server on port 47641). Saves go to `%APPDATA%\PimsLeafFactory\data`.

| Action | Keyboard | Touch / mouse |
|---|---|---|
| Left pad | ← / A / J / 1 | tap or click the left pad's column |
| Middle pad | ↓ / ↑ / S / K / 2 | the middle column |
| Right pad | → / D / L / 3 | the right column |
| Pad Pim is at | Space / Enter | |
| Easy mode (one button) | any letter or digit key, the arrows, Space or Enter | tap anywhere |
| Pause / sound / full screen | Esc or P / M / F11 | buttons at the top right |

**Rules:**
- A ring shrinks onto the target pad; it meets the pad edge exactly when the leaf lands.
- Perfect = 100, Good = 50, × Pim's size. Pim grows one size every 4 (Easy) / 8 (Normal) / 10 (Hard) catches in a row, up to ×4, and shrinks one size on a miss (Easy: only on the second miss in a row). A bigger Pim gets a slightly wider timing window (+8 ms per size). The golden leaf is worth 3×.
- The spark meter (battery) fills with catches and drains with misses; when it is empty the factory takes a nap and the game is over.
- Tapping too early, or the wrong pad while a leaf lands on another, counts as a miss (so mashing doesn't work). On Normal shift 1 a tap that catches nothing costs a tiny bit. Easy shift 1 can't be lost.
- **Medal:** bronze for finishing shift 1; silver, gold and platinum by score (Easy 5k / 25k / 90k, Normal 10k / 40k / 160k, Hard 35k / 110k / 300k). The **Score Card** button makes a picture to share.
- Settings has a **Timing** slider for Bluetooth headphones and a volume control; **Change Pictures** lets you use your own photos for Pim, the leaf, Bolt and the four shifts.

## Build and test
```bash
node tests/unit/run.js            # mechanics unit tests (leaf fall, chart, judging, growing, weather)
node tests/e2e/smoke.js           # boot + bot run + game over, no console errors
node tests/e2e/functional.js      # functional suite: menus, input, judging, growing, shifts, pictures, layouts
node tests/e2e/mobile.js          # iPhone / iPad suite: sizes, touch columns, two-finger chord, rotation, notch
(cd ../../.. && node shared/daily-mobile/test_extras.js projects/daily-game/penguin-factory-beat)   # shared volume + Score Card checks
node tests/visual/capture.js      # screenshots and motion sheets → tests/visual/out/
node tests/sim/playtest.js --runs 100   # player-model playtest (toddler … veteran, exploits)
node tests/sim/hispeed.js         # high-speed playtest with before/after config variants
node tools/art-characters/gen.js && node tools/art-environment/gen.js   # regenerate the SVG art
node tools/render_mobile_icons.js # home-screen icons
GOPROXY=direct GOSUMDB=off bash tools/build.sh   # Windows exe (cross-compiles from Linux)
```
**URL switches:** `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard&maxpx=N&adaptive=0`. `?mute=1` and `?diff=` are never saved.
For tests, `window.PB.debug` exposes the game: `world`, `weather`, `mode`, `stats`, `getState()`, `setSpeed(n)`, `startGame()`, `tap(lane)`, `setBot(on, skill)`, `setAutoRestart(on)` and `gotoLevel(i)`.

## Layout
- `game/`: the HTML5 game (classic scripts on `window.PB`: `world.js` mechanics + leaf physics, `render.js`, `weather.js`, `audio.js`, `ui.js`, `main.js`, shared `extras.js`), original SVG art in `assets/default/`.
- `app/`: the Go + WebView2 Windows wrapper (port 47641, single instance; falls back to the default browser).
- `tools/`: the art generators, icon rendering and `build.sh`.
- `docs/`: the design spec (`DESIGN.md`), `MECHANICS.md`, art contact sheets, and the functional, visual and playtest reports.
- `tests/`: unit, e2e (smoke, functional, mobile), visual and sim tests.
