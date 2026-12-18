# Fen's Kite Kingdom

Daily game for 2026-12-18, made with `/build-game random`. High above the clouds, the Kite Kingdom floats past the planets. Fen, a little red fox, rides her puffy cloud across the sky and catches sparkly kite gems. Every gem clips onto her kite string and flutters behind her as a glittering kite tail that follows her exact path (a smooth, touch-friendly take on Snake). The twist: **the wind keeps changing direction**. Breezy the wind cloud turns and puffs his cheeks 1.5 s before every change, then blows: the wind pushes Fen, makes the gems drift and the kite tail stream downwind. Fill each planet's song to fly on: Moon Meadow, Mars Sunset, Saturn Rings and Neptune Night (gentle → strongest wind).

## Play
- **iPhone / iPad (portrait or landscape) and any browser:** https://phanlinh86.github.io/claude-learning/projects/daily-game/fox-cloud-kite/game/
  On iPhone/iPad: Safari → Share → **Add to Home Screen** for a full-screen app icon. You can also open `game/index.html` straight from disk.
- **Windows:** run `bash tools/build.sh` to make `dist/FensKiteKingdom.exe`, a portable exe that uses WebView2. Saves go to `%APPDATA%\FensKiteKingdom\data`.

| Action | Keyboard / mouse | Touch |
|---|---|---|
| Fly | arrow keys / WASD point Fen that way, or move the mouse | hold a finger where Fen should fly |
| Hop (over your kite tail) | Space / Enter / right-click | round Hop button or a second finger |
| Pause / sound / full screen | Esc or P / M / F11 | buttons at the top right |

**Rules:**
- A gem is worth 10 + 2 × the kite-tail length and plays the next note of the planet's tune. The four gems also differ in shape (round, square, rhombus, hexagon), so colour-blind players can tell them apart.
- Bumping into your kite tail (past the first few gems) costs a heart and snaps it. The loose gems (dashed ring) can be grabbed back for a few seconds.
- The cloud banks are soft: Fen bounces off them, no damage.
- The wind badge next to the hearts shows where the wind blows; it turns yellow and shows the new direction during Breezy's warning.
- Finishing a planet's song gives 100 points per heart left and +1 heart (not on Hard). After Neptune the kingdom loops a little faster.

**On iPhone and iPad** (same mobile layer as the other daily games): the canvas fills the screen and keeps clear of the notch and home bar; gems never appear under the Hop button, Breezy or the planet; sound starts on the first tap (loud "playback" audio on iOS, Volume slider in Settings); switching apps pauses; zoom gestures and scroll bounce are blocked; the game-over screen has a Score Card to share.

## Build and test
```bash
node tests/unit/run.js            # mechanics unit tests (wind, flutter, hop, bonks, bot)
node tests/e2e/smoke.js           # boot + bot run + game over, no console errors
node tests/e2e/functional.js      # functional suite: menus, input, wind twist, planets, pictures, layouts
node tests/e2e/mobile.js          # iPhone / iPad emulation + loudness
node tests/visual/capture.js      # screenshots → tests/out/visual/
node tests/sim/deep.js            # playtest harness (player models × difficulties; see docs/reports/playtest.md)
(cd ../../.. && node shared/daily-mobile/test_extras.js projects/daily-game/fox-cloud-kite)   # Volume slider + Score Card
node tools/art-characters/gen.js && node tools/art-environment/gen.js   # regenerate the SVG art
node tools/render_mobile_icons.js # home-screen icons
GOPROXY=direct GOSUMDB=off bash tools/build.sh   # Windows exe (cross-compiles from Linux)
```
**URL switches:** `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N`. For tests, `window.FK.debug` exposes the game state (`gustNow(angle)` starts a gust warning now).

## Layout
- `game/`: the HTML5 game (classic scripts on `window.FK`), with original SVG art in `assets/default/`.
- `app/`: the Go + WebView2 Windows wrapper (port 47652).
- `tools/`: art generators, icon rendering and `build.sh`.
- `docs/`: the design spec (`DESIGN.md`), `MECHANICS.md`, QA reports and art contact sheets.
- `tests/`: unit, e2e, visual and sim tests.

## How it looks and sounds
- Top-down view of a calm patch of sky ringed by puffy cloud banks with castle turrets, balloons, lanterns and the level's smiling planet.
- Weather per planet, all blowing with the wind: star dust and little cloud wisps (Moon), pink dust and dandelion fluff (Mars), icy ring bits (Saturn), ice crystals in depth layers under an aurora (Neptune); wind streaks and windsocks everywhere.
- Fen tilts toward where she flies (never upside down), bobs on her cloud and hops up (bigger, shadow sliding away) over her tail; the kite tail flutters downwind on a white string.
- All sound is synthesized: music-box plucks sing each planet's tune, Breezy's breath and whoosh announce gusts, a springy "boing-up" for hops, a soft "boing" for bonks, and a generative music loop per planet.
