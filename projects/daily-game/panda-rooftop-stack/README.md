# Tofu's Cupcake Skyline

Daily game for 2026-12-12, made with `/build-game random`. Tofu the panda baker floats over the city rooftops at night in her little striped hot-air balloon, a bakery box dangling from a hook. Zib, a friendly little alien from the planets, is hungry for cupcakes, so Tofu stacks bakery boxes into a tower tall enough to reach his saucer. **Tap to drop** the box: land it in the middle for **Perfect!** (a fairy light is hung on that box); too far over the edge and it tumbles off. Cupcakes float in the night air: drop boxes through them to catch them. Grab the floating **magnet** and the next three boxes turn magnetic: they curve toward the middle of the tower as they fall and pull nearby cupcakes in.

## Play
- **iPhone / iPad (portrait or landscape) and any browser:** https://phanlinh86.github.io/claude-learning/projects/daily-game/panda-rooftop-stack/game/
  On iPhone/iPad: Safari → Share → **Add to Home Screen** for a full-screen app icon. You can also open `game/index.html` straight from disk.
- **Windows:** run `bash tools/build.sh` to make `dist/TofusCupcakeSkyline.exe`, a portable exe that uses WebView2. Saves go to `%APPDATA%\TofusCupcakeSkyline\data`.

| Action | Keyboard | Touch / mouse |
|---|---|---|
| Drop the box | Space / ↓ / Enter | tap / click anywhere |
| Pause / sound / full screen | Esc or P / M / F11 | buttons at the top right |

**Rules:**
- Every box that stays: +10. Perfect (close to the centre): +10 × combo (up to ×5).
- Floating cupcakes: drop a box through them. +5 each, **+10 when caught by a magnetic box**. Every 5 cupcakes Tofu bakes a birthday cake: **+1 heart**.
- **Magnet:** every few boxes a horseshoe magnet floats in the air. Catch it with a falling box → **3 magnetic drops** (dots in the top bar and around Tofu's hook). A magnetic box is pulled gently toward the middle of the tower (up to one box width, as a smooth curve) and cupcakes near it fly in.
- A box whose centre lands past the edge tumbles off; if the boxes above any box lean past its edge (centre of mass), the top part topples. Either costs a heart. No hearts left → game over. Each new planet gives one heart back.
- Box goals 10 / 12 / 13 / 15 on The Moon → Mars → Saturn → Neptune. Zib flies down in his saucer, waves and takes the cupcakes; goal bonus 100 × planet × round. After Neptune the trip starts again, a little faster.
- The first run starts on **Easy** (6 hearts, slow swing, wide boxes, magnets twice as often, a coloured drop guide); change it in Settings.
- Change Pictures: Tofu, the box, the cupcake and each planet's background can be your own photos or drawings.

## Build and test
```bash
node tests/unit/run.js            # mechanics unit tests (32)
node tests/e2e/smoke.js           # boot + taps + bot run + every planet + magnet + goal show + game over, no console errors
node tests/e2e/functional.js      # functional suite: menus, input, rules, magnet, pictures, layouts, long run (~12 min, 470 checks)
node tests/visual/capture.js      # screenshot tour for visual QA → tests/out/visual/
node tests/sim/magnet.js          # magnet balance sim; tests/sim/playtest.js = the full playtest grid
node tools/art-characters/gen.js && node tools/art-environment/gen.js   # regenerate the SVG art
node tools/render_mobile_icons.js # home-screen icons
GOPROXY=direct GOSUMDB=off bash tools/build.sh   # Windows exe (cross-compiles from Linux; needs network for Go modules)
```
Shared mobile layer check (from the repo root): `node shared/daily-mobile/test_extras.js projects/daily-game/panda-rooftop-stack`.

**URL switches:** `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`. For tests, `window.TCS.debug` exposes the game state (`drop()`, `giveMagnet()`, `gotoLevel(i)`, `setBot(on, skill)`, `getState()`).

## Layout
- `game/`: the HTML5 game (classic scripts on `window.TCS`), original SVG art in `assets/default/`.
- `app/`: the Go + WebView2 Windows wrapper (port 47647, single instance).
- `tools/`: the art generators, icon rendering and `build.sh`.
- `docs/`: the design spec (`DESIGN.md`), `MECHANICS.md`, art contact sheets and QA reports.
- `tests/`: unit, e2e, visual and sim tests.
