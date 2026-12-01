# Zuzu's Treehouse Beat

Daily game for 2026-12-01, made with `/build-game random`. Deep in the jungle stands a tall treehouse where the animals hold a music party every evening. Bongo the monkey sits on his branch and tosses shiny coins **on the beat**. They fly in real gravity arcs and land on one of three leaf drums **on a later beat**. Zuzu the bee zips to the right drum and taps it just as the coin lands: "boom!", and the coin bounces up into her honey jar. Every floor has its own gravity: normal in Root Hollow, floaty in the Vine Lounge, heavy (quick, low arcs) on the Rain Deck and very floaty moon arcs on the Moon Lookout.

## Play
- **iPhone / iPad (portrait or landscape) and any browser:** https://phanlinh86.github.io/claude-learning/projects/daily-game/bee-jungle-beat/game/
  On iPhone/iPad: Safari → Share → **Add to Home Screen** for a full-screen app icon. You can also open `game/index.html` straight from disk.
- **Windows:** run `bash tools/build.sh` to make `dist/ZuzusTreehouseBeat.exe`, a portable exe that uses WebView2 (local server on port 47634). Saves go to `%APPDATA%\ZuzusTreehouseBeat\data`.

| Action | Keyboard | Touch / mouse |
|---|---|---|
| Left drum | ← / A / J / 1 | tap or click the left drum's column |
| Middle drum | ↓ / ↑ / S / K / 2 | the middle column |
| Right drum | → / D / L / 3 | the right column |
| Drum Zuzu is at | Space / Enter | |
| Easy mode (one button) | any letter or digit key, the arrows, Space or Enter | tap anywhere |
| Pause / sound / full screen | Esc or P / M / F11 | buttons at the top right |

**Rules:**
- A ring shrinks onto the target drum; it meets the skin edge exactly when the coin lands.
- Perfect = 100, Good = 50, × the combo multiplier (×2/×3/×4 every 10 catches in a row). The orange sun coin is worth 3×.
- The honey jar (buzz meter) fills with catches and drains with misses; when it is empty Zuzu needs a nap and the game is over.
- Tapping too early, or the wrong drum while a coin lands on another, counts as a miss (so mashing doesn't work). On Normal floor 1 a tap that catches nothing costs a tiny bit of honey. Easy floor 1 can't be lost.
- Chords (two coins landing together on two drums) come on Normal from the second climb, on Hard from floor 2, never on Easy.
- **Medal:** bronze for finishing floor 1; silver, gold and platinum by score (Easy 5k / 20k / 75k, Normal 10k / 35k / 120k, Hard 35k / 110k / 300k). The **Score Card** button makes a picture to share.
- Settings has a **Timing** slider for Bluetooth headphones and a volume control; **Change Pictures** lets you use your own photos for Zuzu, the coin, Bongo and the four floors.

## Build and test
```bash
node tests/unit/run.js            # mechanics unit tests (world, physics, chart, judging, weather)
node tests/e2e/smoke.js           # boot + bot run + game over, no console errors
node tests/e2e/functional.js      # functional suite: menus, input, judging, chords, floors, pictures, layouts (~6 min)
node tests/e2e/mobile.js          # iPhone / iPad suite: sizes, touch columns, two-finger chord, rotation, notch
(cd ../../.. && node shared/daily-mobile/test_extras.js projects/daily-game/bee-jungle-beat)   # shared volume + Score Card checks
node tests/visual/capture.js      # screenshots, motion sheets and contrast metrics → tests/out/visual/
node tests/sim/playtest.js --runs 100   # high-speed player-model playtest (4-year-old … veteran, exploits)
node tests/sim/gravity.js         # each floor played on its own (the gravity twist)
node tools/art-characters/gen.js && node tools/art-environment/gen.js   # regenerate the SVG art
node tools/render_mobile_icons.js # home-screen icons
GOPROXY=direct GOSUMDB=off bash tools/build.sh   # Windows exe (cross-compiles from Linux)
```
**URL switches:** `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard&maxpx=N&adaptive=0`. `?mute=1` and `?diff=` are never saved.
For tests, `window.JB.debug` exposes the game: `world`, `weather`, `mode`, `stats`, `getState()`, `setSpeed(n)`, `startGame()`, `tap(lane)`, `setBot(on, skill)`, `setAutoRestart(on)` and `gotoLevel(i)`.

## Layout
- `game/`: the HTML5 game (classic scripts on `window.JB`: `world.js` mechanics + physics, `render.js`, `weather.js`, `audio.js`, `ui.js`, `main.js`, shared `extras.js`), original SVG art in `assets/default/`.
- `app/`: the Go + WebView2 Windows wrapper (port 47634, single instance; falls back to the default browser).
- `tools/`: the art generators, icon rendering and `build.sh`.
- `docs/`: the design spec (`DESIGN.md`), `MECHANICS.md`, art contact sheets, and the functional, visual, playtest and performance reports.
- `tests/`: unit, e2e (smoke, functional, mobile), visual and sim tests.
