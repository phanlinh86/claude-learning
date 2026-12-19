# Gizmo's Apple Splash

Daily game for 2026-12-19, made with `/build-game random` (fishing with a timing reel · volcano island · a robot pup · apples · gentle gravity changes per level · floors of a building). Gizmo the little robot pup lives in the **Ember Lighthouse** on a tropical island next to Old Ember, a sleepy, friendly volcano. Every floor has a warm, bubbly pool where **apples** drift by inside shiny bubbles. **Hold** to let Gizmo's claw sink, **let go** to let it float up, and touch an apple to grab it. Then **reel it in** with well-timed taps on the reel meter, and Gizmo tosses it into his basket. Bump a grumpy **Snippy crab** and *snip, boing!* the line is cut. The twist: **every floor has its own gravity**. On a floaty floor the claw glides down slowly, apples bob high and lazy, bubbles drift up and Gizmo's toss is a slow, high lob. On the heavy floor everything drops and zips.

| Floor | Gravity | Feel |
|---|---|---|
| Lagoon Dock | 1× | sunny morning lagoon, normal |
| Banana Loft | 0.7× | leafy, floaty |
| Hot-Spring Terrace | 1.3× | warm sunset and steam, heavy |
| Starry Lookout | 0.5× | night on the lighthouse top, moon-floaty |

## Play
- **iPhone / iPad (portrait or landscape) and any browser:** https://phanlinh86.github.io/claude-learning/projects/daily-game/pup-volcano-reel/game/
  On iPhone/iPad: Safari → Share → **Add to Home Screen** for a full-screen app icon. You can also open `game/index.html` straight from disk.
- **Windows:** run `bash tools/build.sh` to make `dist/GizmosAppleSplash.exe`, a portable exe that uses WebView2. Saves go to `%APPDATA%\GizmosAppleSplash\data`.

| Action | Keyboard | Touch / mouse |
|---|---|---|
| Sink the claw (hold) / float up (let go) | hold Space / ↓ / S / Enter | hold anywhere |
| Reel tap (when the needle is in the green) | press Space / ↓ / S / Enter | tap anywhere |
| Pause / sound / full screen | Esc or P / M / F11 | buttons at the top right |

**Rules:**
- Red apple (shallow) 10, green apple (middle) 20, yellow apple (deep) 30, golden apple 50. Dots under each apple show its value too (1, 2, 3 dots, a star for gold). Each Perfect reel tap (gold middle) adds 5 and pulls the apple up two steps; a Good tap pulls one step.
- Three taps outside the green and the apple floats away. Mashing doesn't work. If nobody taps for 6 s, a "Tap, tap!" reminder pulses.
- The gravity gauge on the balcony shows this floor's gravity; a "Gravity shift!" sign appears on each new floor, and the gravity changes smoothly over 2.5 s. The reel rules are the same on every floor.
- Bumping a crab while roaming cuts the line; you have 3 lines. Clearing a floor (8 apples; 10 on Hard) gives one back. After the Starry Lookout the lighthouse keeps going, a bit faster.
- The first run starts on **Easy** (wide green zone, slow needle, few crabs, none in the first 10 s); change it in Settings.
- **Change Pictures:** replace Gizmo, the apple, the crab and each floor's background with your own pictures (saved on this device).

## Build and test
```bash
node tests/unit/run.js            # mechanics unit tests (world, gravity, tosses, weather, bot)
node tests/e2e/smoke.js           # boot + bot run + every floor + gravity + game over, no console errors
node tests/e2e/functional.js      # functional suite: menus, input, touch, rules, gravity, tosses, pictures, layouts (~5 min)
node ../../../shared/daily-mobile/test_extras.js .   # volume slider + Score Card
node tests/visual/capture.js      # screenshots and motion boards → docs/reports/visual/
node tests/sim/playtest.js main   # player-model balance sim; tests/sim/qa_playtest.js for the QA matrix
node tests/sim/pacing.js          # bot pacing per difficulty
node tools/art-characters/gen.js && node tools/art-environment/gen.js   # regenerate the SVG art
node tools/render_mobile_icons.js # home-screen icons
GOPROXY=direct GOSUMDB=off bash tools/build.sh   # Windows exe (cross-compiles from Linux)
```
**URL switches:** `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`. For tests, `window.PR.debug` exposes the game state (`press()`, `release()`, `gotoLevel(i)`, `spawnGold()`, `getState()` with `gravity`).

## Layout
- `game/`: the HTML5 game (classic scripts on `window.PR`), original SVG art in `assets/default/`.
- `app/`: the Go + WebView2 Windows wrapper (port 47697, single instance).
- `tools/`: the art generators, icon rendering and `build.sh`.
- `docs/`: the design spec (`DESIGN.md`), `MECHANICS.md`, art contact sheets and the QA reports.
- `tests/`: unit, e2e, visual and sim tests.
