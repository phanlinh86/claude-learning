# Pebble's Dino Catch

Daily game for 2026-12-23, made with `/build-game random`. Mama Hadro, a gentle duck-billed dinosaur, is moving house: she carries her big nest of eggs on her back along the far side of the stream and, with a happy *hup!*, bounces each egg up over the water. Pebble, a little green frog with a mossy basket on his back, hops along the meadow to catch them. A dino **footprint** on the grass shows where the next egg will come down. Rare **golden eggs** are worth 5. Sometimes a **pinecone** gets bounced over instead (a dashed brown ring on the grass, and you can see it peek out of the nest): catch it and Pebble goes *bonk* (one heart). Catch **5 eggs in a row** and **Sprout**, Mama's baby long-neck, trots in to help with the far-away eggs for up to 14 s. Fill the **new nest** to move through four seasons: Spring Blossom, Summer Showers (wet eggs fall faster), Autumn Breeze (gusts push the eggs, the footprint slides) and Winter Snow (Pebble slides on the frosty grass). After winter the seasons loop, a bit busier.

## Play
- **iPhone / iPad (portrait or landscape) and any browser:** https://phanlinh86.github.io/claude-learning/projects/daily-game/frog-dino-catch/game/
  On iPhone/iPad: Safari → Share → **Add to Home Screen** for a full-screen app icon. You can also open `game/index.html` straight from disk.
- **Windows:** run `bash tools/build.sh` to make `dist/PebblesDinoCatch.exe`, a portable exe that uses WebView2. Saves go to `%APPDATA%\PebblesDinoCatch\data`.

| Action | Keyboard / mouse | Touch |
|---|---|---|
| Move | ← → / A D, or move the mouse | hold a finger where Pebble should go |
| Frog Hop | Space / ↑ / W / Enter / right-click | lily-pad button or a second finger |
| Pause / sound / full screen | Esc or P / M / F11 | buttons at the top right |

**How the eggs fly:** Mama crouches for about 0.6 s while the footprint appears and the egg (or pinecone) wobbles up out of the nest, then she bounces it out in a real arc (gravity + light air drag); it tumbles down onto the footprint about 2.5 s later. In Autumn Breeze the gusts push the egg and the footprint glides to the new spot. A missed egg bounces softly on the grass and rolls a little; eggs never crack.

**Sprout (the helper):** at a streak of 5 she walks in from the side farther from Pebble and catches eggs that land more than 230 px from him (never pinecones; a pinecone just boings off her leaf). Her catches count for the streak and the nest. She leaves when the streak breaks or after 14 s (Easy 16, Hard 12) and can come back at the next streak multiple of 5 after a 12 s rest. A timer under the hearts shows how long she stays.

**Frog Hop:** Pebble leaps about 100 px for about 0.7 s to catch an egg early. It recharges in about 2.5 s after landing (the meter next to the hearts).

**Scoring:** an egg is worth 10 × the streak multiplier, a golden egg 50 ×. The streak gives ×2 at 8 eggs in a row and ×3 at 20. An egg that lands in the grass ends the streak (no heart lost). Clearing a season gives 100 per heart left. Medals: bronze 700, silver 3000, gold 8500, platinum 14000.

**Settings:** sound, music, volume, difficulty (Easy: 5 hearts, a wider basket, longer telegraph; Normal; Hard), season length, full screen. **Change Pictures** swaps Pebble, the egg, the pinecone and each season's sky for your own pictures.

**On iPhone and iPad:** the canvas fills the screen in portrait and landscape; the valley scene stays anchored to the bottom and the sky, hills and meadow stretch to fit. The HUD and hop button keep clear of the notch and home bar, and Mama only aims where Pebble can reach. One finger steers; a second finger hops. Sound starts on the first tap; switching apps pauses the game; zoom gestures are blocked.

## Build and test
```bash
node tests/unit/run.js            # mechanics unit tests (39)
node tests/e2e/smoke.js           # boot + title + bot at speed 8 + game over, no console errors
node tests/e2e/functional.js      # full functional suite, 458 checks (≈8 min)
node tests/e2e/mobile.js          # iPhone / iPad portrait + landscape with real touch (104 checks)
node tests/e2e/mobile_qa.js       # mobile essentials (63 checks)
node tests/visual/capture.js      # screenshots and motion sheets → tests/out/visual/
node tests/visual/closeups.js     # close-ups (scaffold script, may need updating)
node tests/sim/players.js         # human-like player models
node tests/sim/playtest.js        # high-speed playtest (--overrides, --tag)
node tools/art-characters/gen.js && node tools/art-environment/gen.js   # regenerate the art
node tools/render_mobile_icons.js # home-screen icons
GOPROXY=direct GOSUMDB=off bash tools/build.sh   # Windows exe (cross-compiles from Linux)
```
**URL switches:** `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`. For tests, `window.PD.debug` exposes `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i) }`.

## Layout
- `game/`: the HTML5 game (classic scripts on `window.PD`), original SVG art in `assets/default/` (characters, `zones/<season>/` layers, `particles/`).
- `app/`: the Go + WebView2 Windows wrapper.
- `tools/`: art generators, icon rendering and `build.sh`.
- `docs/`: `DESIGN.md` (the contract between modules), `MECHANICS.md`, art contact sheets and the QA / playtest reports.
- `tests/`: unit, e2e, visual and sim tests.
