# Rivet's Treasure Catch

Daily game for 2026-12-04, made with `/build-game random`. Captain Patch's jolly pirate crew is sharing out their treasure the pirate way: *boom!* the ship's cannon pops coins high over the beach. Rivet, a little robot pup with spring legs and a woven basket on his back, scoots along the sand to catch them. A treasure-map **X** on the sand shows where the next coin will come down. Rare **golden doubloons** are worth 5. Sometimes the ship's cheeky monkey loads a **coconut** instead (a dashed brown ring on the sand): catch it and Rivet goes *bonk* (one heart). Fill the **treasure chest** to move through four weather levels: Sunny Cove, Rainy Harbour (wet coins fall faster), Windy Point (gusts push the coins, the X slides) and Snowy Bay (Rivet slides on the frosty sand). After snow the weather loops, a bit busier.

## Play
- **iPhone / iPad (portrait or landscape) and any browser:** https://phanlinh86.github.io/claude-learning/projects/daily-game/pup-pirate-catch/game/
  On iPhone/iPad: Safari → Share → **Add to Home Screen** for a full-screen app icon. You can also open `game/index.html` straight from disk.
- **Windows:** run `bash tools/build.sh` to make `dist/RivetsTreasureCatch.exe`, a portable exe that uses WebView2. Saves go to `%APPDATA%\RivetsTreasureCatch\data`.

| Action | Keyboard / mouse | Touch |
|---|---|---|
| Move | ← → / A D, or move the mouse | hold a finger where Rivet should go |
| Spring Hop | Space / ↑ / W / Enter / right-click | spring button or a second finger |
| Pause / sound / full screen | Esc or P / M / F11 | buttons at the top right |

**How the treasure flies:** the cannon glows for about 0.6 s while the X appears, then the coin flies up in a real arc (gravity + light air drag), reaching the top of the sky and coming down on the X about 2.6 s later. In Windy Point the gusts push the coin and the X glides to the new spot.

**Spring Hop:** Rivet's spring legs pop him up about 100 px for about 0.7 s, to catch a coin early. It recharges in about 2.5 s after landing (the meter next to the hearts).

**Scoring:** a coin is worth 10 × the streak multiplier, a golden doubloon 50 ×. The streak gives ×2 at 8 coins in a row and ×3 at 20. A coin that lands in the sand ends the streak (no heart lost). Clearing a level gives 100 per heart left. Medals: bronze 700, silver 2500, gold 8000, platinum 13000.

**Settings:** sound, music, volume, difficulty (Easy: 5 hearts, a wider basket, longer aim; Normal; Hard), level length, full screen. **Change Pictures** swaps Rivet, the coin, the coconut and each weather's sky for your own pictures.

**On iPhone and iPad:** the canvas fills the screen in portrait and landscape; the beach scene stays anchored to the bottom and the sky, sea and sand stretch to fit. The HUD and spring button keep clear of the notch and home bar, and the ship only aims where Rivet can reach. One finger steers; a second finger hops. Sound starts on the first tap; switching apps pauses the game; zoom gestures are blocked.

## Build and test
```bash
node tests/unit/run.js            # mechanics unit tests (32)
node tests/e2e/smoke.js           # boot + title + bot at speed 8 + game over, no console errors
node tests/e2e/functional.js      # full functional suite, 406 checks (≈6 min)
node tests/e2e/mobile.js          # iPhone / iPad portrait + landscape with real touch (104 checks)
node tests/e2e/mobile_qa.js       # mobile essentials (63 checks)
node tests/visual/capture.js      # screenshots and motion sheets → tests/out/visual/
node tests/visual/closeups.js     # 3× close-ups of Rivet, items and the ship
node tests/sim/players.js         # human-like player models
node tests/sim/playtest.js        # high-speed playtest (--overrides, --tag)
node tools/art-characters/gen.js && node tools/art-environment/gen.js   # regenerate the art
node tools/render_mobile_icons.js # home-screen icons
GOPROXY=direct GOSUMDB=off bash tools/build.sh   # Windows exe (cross-compiles from Linux)
```
**URL switches:** `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`. For tests, `window.RT.debug` exposes `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i) }`.

## Layout
- `game/`: the HTML5 game (classic scripts on `window.RT`), original SVG art in `assets/default/` (characters, `zones/<weather>/` layers, `particles/`).
- `app/`: the Go + WebView2 Windows wrapper.
- `tools/`: art generators, icon rendering and `build.sh`.
- `docs/`: `DESIGN.md` (the contract between modules), `MECHANICS.md`, art contact sheets and the QA / playtest reports.
- `tests/`: unit, e2e, visual and sim tests.
