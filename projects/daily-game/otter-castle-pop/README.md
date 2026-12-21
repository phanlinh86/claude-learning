# Tilly's Firefly Tower

Daily game for 2026-12-21, made with `/build-game random`. On the night of the castle's winter party, the tower's fireflies
floated off inside soap bubbles! **Tilly**, a little otter who sleds on a silver serving tray across the polished castle
floors, slides and does big floaty tail-hops (her little red cape puffs up) to **pop** the bubbles and bring every firefly
home to her lantern jar. Pop one in the air and you bounce again: chain pops for big points. Now and then a **magnet
bubble** floats up: pop it and for a few seconds the bubbles nearby **curve in toward Tilly**. Fill the jar to climb the
tower: **Candle Cellar**, **Banquet Hall**, **Clockwork Attic** and the snowy **Moonlit Belfry**; then it loops, a bit
busier. Watch out for the sleepy pumpkins rolling off the rafters.

## Play
- **iPhone / iPad (portrait or landscape) and any browser:** https://phanlinh86.github.io/claude-learning/projects/daily-game/otter-castle-pop/game/
  On iPhone/iPad: Safari → Share → **Add to Home Screen** for a full-screen app icon. `game/index.html` also opens straight from disk.
- **Windows:** `bash tools/build.sh` makes `dist/TillysFireflyTower.exe`, a portable exe using WebView2. Saves go to `%APPDATA%\TillysFireflyTower\data`.

| Action | Keyboard / mouse | Touch |
|---|---|---|
| Slide | ← → / A D, or move the mouse | hold a finger where Tilly should slide |
| Jump | Space / ↑ / W / Enter / a click | jump button, a quick tap, or a second finger |
| Pause / sound / full screen | Esc or P / M / F11 | buttons at the top right |

**Scoring:** a pop is worth 10 × height (low ×1, high ×2, sky ×3) × the streak multiplier (×2 at 8 pops in a row, ×3 at 20),
plus +10 per extra pop in the same jump (chain). An escaped bubble ends the streak; only a pumpkin bonk costs a heart.
**Magnet:** a magnet bubble (red ring, a horseshoe magnet inside) comes up about every 25 s. Pop it and for 7 s (Easy 9,
Hard 6) every firefly bubble within reach is pulled toward Tilly on a smooth curve, also while she is in the air, so a jump
into the gathered bubbles makes a long chain. A ring next to the hearts shows the time left.
Clearing a floor gives 100 per heart left and one heart back (Easy and Normal).

**Settings:** sound, music, volume, difficulty (Easy: 5 hearts, slower bubbles, longer warnings, fewer pumpkins, longer
magnet; Normal; Hard), level length (Short / Normal / Long), full screen. **Change Pictures** swaps Tilly, the firefly,
the pumpkin and each floor's background.

## Build and test
```bash
node tests/unit/run.js                       # mechanics unit tests
node tests/e2e/smoke.js                      # boot, play with the bot at ×8, game over, zero console errors
node tests/e2e/functional.js [--quick]       # functional suite
node tests/e2e/mobile.js                     # emulated phones/tablets
node tests/e2e/mobile_qa.js                  # iPhone / iPad layer
node shared/daily-mobile/test_extras.js projects/daily-game/otter-castle-pop   # run from the repo root
node tests/sim/playtest.js                   # player-model sims (slow); tests/sim/magnet.js = magnet value
bash tools/build.sh                          # Windows exe → dist/ (GOPROXY=direct GOSUMDB=off if the Go proxy is blocked)
node tools/art-characters/gen.js; node tools/art-environment/gen.js   # regenerate the SVG art
```

URL switches: `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`
(test-URL runs don't save best scores unless `&savebest=1`). `window.TFT.debug` exposes the world, weather and helpers
(`giveMagnet()`, `gotoLevel(i)`, …).

## Layout
- `game/` the web game (`js/world.js` mechanics, `weather.js` floor particles, `bot.js` autopilot, `render.js`, `main.js`, `ui.js`, `audio.js`, `assets.js`, `storage.js`, `extras.js` shared Volume + Score Card).
- `game/assets/default/` original SVG art; `tools/art-*` generate it.
- `app/` Go + WebView2 wrapper. `docs/` DESIGN (contract), MECHANICS (numbers), `reports/` (QA), `art/` contact sheets.
- `tests/` unit, e2e, sim and visual scripts.
