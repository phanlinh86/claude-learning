# Bloop's Reef Reel

Daily game for 2026-12-03, made with `/build-game random`. Bloop the little yellow submarine is climbing the **Reef Tower**, a coral tower full of fishy neighbours. On every floor Bloop hovers on a coral balcony and lowers a **claw on a line** through a hatch into the floor's shell garden, where pretty **seashells** float by inside air bubbles. **Hold** to let the claw sink, **let go** to let it float up, and touch a shell to grab it. Then **reel it in** with well-timed taps on the reel meter. Reel **5 good taps in a row** and **Inky the baby octopus** swims over to help for 20 seconds: a bigger green zone, grumpy pufferfish shooed away, and +10 for every shell. Bump a pufferfish while roaming and *pfff, boing!* the line snaps. Now and then a **golden shell** sparkles past, worth 5 pink ones. Four floors: Sandy Cellar, Kelp Lobby, Bubble Library and Sunlit Rooftop.

## Play
- **iPhone / iPad (portrait or landscape) and any browser:** https://phanlinh86.github.io/claude-learning/projects/daily-game/sub-reef-reel/game/
  On iPhone/iPad: Safari → Share → **Add to Home Screen** for a full-screen app icon. You can also open `game/index.html` straight from disk.
- **Windows:** run `bash tools/build.sh` to make `dist/BloopsReefReel.exe`, a portable exe that uses WebView2. Saves go to `%APPDATA%\BloopsReefReel\data`.

| Action | Keyboard | Touch / mouse |
|---|---|---|
| Sink the claw (hold) / float up (let go) | hold Space / ↓ / S / Enter | hold anywhere |
| Reel tap (when the needle is in the green) | press Space / ↓ / S / Enter | tap anywhere |
| Pause / sound / full screen | Esc or P / M / F11 | buttons at the top right |

**Rules:**
- Pink scallop (shallow) 10, mint snail shell (middle) 20, purple spiral shell (deep) 30, golden shell 50. Each Perfect reel tap (gold middle of the meter) adds 5 and pulls the shell up two steps; a Good tap pulls one step.
- Three taps outside the green and the shell floats free. Mashing the button doesn't work.
- **Combo + Inky:** every Good or Perfect tap fills one of the five combo bubbles on the balcony; a slip, an escape or a snap empties them. At 5, Inky arrives for 20 s (a ring round Inky's face shows the time left): the green zone is 1.5× wider, pufferfish near the line turn away (no snaps), and every shell is worth +10. Inky leaves early if the combo breaks, and comes back the next time you reach 5.
- A gentle current sways the line a little on each floor (stronger on the rooftop).
- Bumping a pufferfish while roaming snaps the line; you have 3 lines. Clearing a floor (6 / 8 / 10 shells on Easy / Normal / Hard) gives one back. After the Sunlit Rooftop the tower keeps going, a bit faster.
- The first run starts on **Easy** (wide green zone, slow needle, few pufferfish); change it in Settings.
- **Change Pictures:** replace Bloop, the shell, the pufferfish and each floor's background with your own pictures (saved on this device).

## Build and test
```bash
export NODE_PATH=$(npm root -g)
node tests/unit/run.js            # mechanics unit tests (world, current, combo + Inky, weather, bot)
node tests/e2e/smoke.js           # boot + bot run + every floor + Inky + game over, no console errors
node tests/e2e/functional.js      # functional suite: menus, input, touch, rules, Inky, pictures, layouts (~5 min)
node tests/visual/capture.js      # screenshots and motion sheets → tests/out/visual_*
node tests/sim/run.js             # player-model balance sim (kid, adult, spam)
node tests/sim/pacing.js          # bot pacing per difficulty
node tools/art-characters/gen.js && node tools/art-environment/gen.js   # regenerate the SVG art
node tools/render_mobile_icons.js # home-screen icons
GOPROXY=direct GOSUMDB=off bash tools/build.sh   # Windows exe (cross-compiles from Linux)
```
**URL switches:** `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`. For tests, `window.PR.debug` exposes the game state (`press()`, `release()`, `gotoLevel(i)`, `spawnGold()`, `helper()`).

## Layout
- `game/`: the HTML5 game (classic scripts on `window.PR`), original SVG art in `assets/default/`.
- `app/`: the Go + WebView2 Windows wrapper (port 47637, single instance).
- `tools/`: the art generators, icon rendering and `build.sh`.
- `docs/`: the design spec (`DESIGN.md`), `MECHANICS.md`, art contact sheets and the QA reports.
- `tests/`: unit, e2e, visual and sim tests.
