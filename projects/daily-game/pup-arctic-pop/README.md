# Sprocket's Aurora Pop

Daily game for 2026-12-06, made with `/build-game random`. Far up north, bubbles from the warm springs under the sea ice
pop up through the ice holes, and every bubble carries a sparkly **ice gem**. Sprocket, a little orange robot pup on a
snowboard, slides across the ice and does big boingy spring-leg jumps (his propeller tail lets him float down slowly) to
**pop** the bubbles. Pop one in the air and you bounce again: chain pops for big points. **Every 10th gem** blows Sprocket
a **shield bubble** that stops the next sleepy snowball. Fill the gem crate to move from **Spring Thaw** to
**Midnight-Sun Summer**, **Autumn Tundra** and the **Polar Night** with the northern lights; then it loops, a bit busier.

## Play
- **iPhone / iPad (portrait or landscape) and any browser:** https://phanlinh86.github.io/claude-learning/projects/daily-game/pup-arctic-pop/game/
  On iPhone/iPad: Safari → Share → **Add to Home Screen** for a full-screen app icon. `game/index.html` also opens straight from disk.
- **Windows:** `bash tools/build.sh` makes `dist/SprocketsAuroraPop.exe`, a portable exe using WebView2. Saves go to `%APPDATA%\SprocketsAuroraPop\data`.

| Action | Keyboard / mouse | Touch |
|---|---|---|
| Slide | ← → / A D, or move the mouse | hold a finger where Sprocket should slide |
| Jump | Space / ↑ / W / Enter / a click | jump button, a quick tap, or a second finger |
| Pause / sound / full screen | Esc or P / M / F11 | buttons at the top right |

**Scoring:** a pop is worth 10 × height (low ×1, high ×2, sky ×3) × the streak multiplier (×2 at 8 pops in a row, ×3 at 20),
plus +10 per extra pop in the same jump (chain). An escaped bubble ends the streak; only a snowball bonk costs a heart.
**Shield:** every 10th gem (Easy 8th, Hard 14th) wraps Sprocket in a shield bubble (the ring next to the hearts fills up);
it absorbs one snowball, then the ring starts again. A 10th gem while shielded gives +50 × streak instead.
Clearing a season gives 100 per heart left (and one heart back in the first loop).

**Settings:** sound, music, volume, difficulty (Easy: 5 hearts, slower bubbles, longer warnings, fewer snowballs, shields
sooner; Normal; Hard), level length (Short / Normal / Long), full screen. **Change Pictures** swaps Sprocket, the gem, the
snowball and each season's background.

## Build and test
```bash
node tests/unit/run.js                       # mechanics unit tests (23)
node tests/e2e/smoke.js                      # boot, play with the bot at ×8, game over, zero console errors
node tests/e2e/functional.js [--quick]       # functional suite (340 checks)
node tests/e2e/mobile.js                     # 9 emulated phones/tablets (146 checks)
node tests/e2e/mobile_qa.js                  # iPhone / iPad layer (67 checks)
node shared/daily-mobile/test_extras.js projects/daily-game/pup-arctic-pop   # run from the repo root
node tests/sim/playtest.js                   # player-model sims (slow); tests/sim/shieldsim.js = shield metrics
node tests/visual/qa_shield.js               # visual QA screenshots → tests/out/visual/
bash tools/build.sh                          # Windows exe → dist/ (GOPROXY=direct GOSUMDB=off if the Go proxy is blocked)
node tools/art-characters/gen.js; node tools/art-environment/gen.js   # regenerate the SVG art
```

URL switches: `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`
(test-URL runs don't save best scores unless `&savebest=1`). `window.AP.debug` exposes the world, weather and helpers.

## Layout
- `game/` the web game (`js/world.js` mechanics, `weather.js` seasonal particles, `bot.js` autopilot, `render.js`, `main.js`, `ui.js`, `audio.js`, `assets.js`, `storage.js`, `extras.js` shared Volume + Score Card).
- `game/assets/default/` original SVG art; `tools/art-*` generate it.
- `app/` Go + WebView2 wrapper. `docs/` DESIGN (contract), MECHANICS (numbers), `reports/` (QA), `art/` contact sheets.
- `tests/` unit, e2e, sim and visual scripts.
