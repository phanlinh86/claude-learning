# Kiko's Volcano Lagoon

Daily game for 2026-12-02, made with `/build-game random`. On a tiny volcano island, Old Puff the friendly volcano sneezes wish stars into the warm lagoon. Kiko, a little sea otter with a flower behind her ear, paddles loops around the water gathering them, and every star she gathers bobs along behind her in a star parade that follows her exact path (a smooth, touch-friendly take on Snake). The twist: **Kiko can only gather stars the same colour as her flower**. Wrong colours just go *boop* and skid away. Every few stars Old Puff puffs a new colour. Finish each level's song and the weather changes: Sunny Beach, Rainy Lagoon, Windy Cove (with wind gusts) and Snowy Hot Spring.

## Play
- **iPhone / iPad (portrait or landscape) and any browser:** https://phanlinh86.github.io/claude-learning/projects/daily-game/otter-volcano-lagoon/game/
  On iPhone/iPad: Safari → Share → **Add to Home Screen** for a full-screen app icon. You can also open `game/index.html` straight from disk.
- **Windows:** run `bash tools/build.sh` to make `dist/KikosVolcanoLagoon.exe`, a portable exe that uses WebView2. Saves go to `%APPDATA%\KikosVolcanoLagoon\data`.

| Action | Keyboard / mouse | Touch |
|---|---|---|
| Swim | arrow keys / WASD point Kiko that way, or move the mouse | hold a finger where Kiko should swim |
| Dive (swim under your parade) | Space / Enter / right-click | round Dive button or a second finger |
| Pause / sound / full screen | Esc or P / M / F11 | buttons at the top right |

**Rules:**
- The badge next to the hearts shows the star colour Kiko needs (her flower has the same colour). Each colour also has its own white pattern (dots, stripes, ring, tip caps), so colour-blind players can play too.
- A matching star is worth 10 + 2 × the parade length and plays the next note of the level's tune. After 4 matching stars (Easy and Hard 3) Old Puff puffs a new colour.
- A wrong-colour star goes *boop*: it skids away sideways and Kiko wobbles. No heart is lost (Hard: −10 points, never below 0).
- Bumping into your parade (past the first few stars) costs a heart and breaks it. The loose stars (dashed ring) can be grabbed back for a few seconds, whatever their colour.
- The shore is soft: Kiko bounces off it, no damage. In Windy Cove the gusts (watch the windsock) gently push Kiko and the stars.
- Finishing a level's song gives 100 points per heart left and +1 heart. After the Snowy Hot Spring the island loops a little faster.

**On iPhone and iPad** (same mobile layer as the other daily games): the canvas fills the screen and keeps clear of the notch and home bar; stars never appear under the Dive button; sound starts on the first tap (loud "playback" audio on iOS, Volume slider in Settings); switching apps pauses; zoom gestures and scroll bounce are blocked; the game-over screen has a Score Card to share.

## Build and test
```bash
node tests/unit/run.js            # mechanics unit tests
node tests/e2e/smoke.js           # boot + bot run + game over, no console errors
node tests/e2e/functional.js      # functional suite: menus, input, colours, weather, pictures, layouts
node tests/e2e/mobile.js          # iPhone / iPad emulation
node tests/visual/capture.js      # screenshots and motion sheets → tests/out/visual/
node tests/sim/players.js quick 30 8   # kid / casual / spam player models
node tests/sim/fairness.js        # playtest fairness probes (see docs/reports/playtest.md)
(cd ../../.. && node shared/daily-mobile/test_extras.js projects/daily-game/otter-volcano-lagoon)   # Volume slider + Score Card
node tools/art-characters/gen.js && node tools/art-environment/gen.js   # regenerate the SVG art
node tools/render_mobile_icons.js # home-screen icons
GOPROXY=direct GOSUMDB=off bash tools/build.sh   # Windows exe (cross-compiles from Linux)
```
**URL switches:** `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N`. For tests, `window.VL.debug` exposes the game state (`setColor(k)` forces Kiko's colour).

## Layout
- `game/`: the HTML5 game (classic scripts on `window.VL`), with original SVG art in `assets/default/`.
- `app/`: the Go + WebView2 Windows wrapper (port 47636).
- `tools/`: art generators, icon rendering and `build.sh`.
- `docs/`: the design spec (`DESIGN.md`), `MECHANICS.md`, QA reports and art contact sheets.
- `tests/`: unit, e2e, visual and sim tests.

## How it looks and sounds
- Top-down view of the lagoon water, ringed by the island shore; a soft sun shimmer on the water; Old Puff the smiling volcano on the top shore (snow-capped in the last level) puffs coloured smoke when the colour changes.
- Weather: sun glints and floating hibiscus petals; rain drops with spreading ripple rings; tumbling leaves, wind streaks and a windsock that swings with the gusts; snow in depth layers and steam curling off the warm water.
- Kiko tilts toward where she swims (never upside down), bobs, paddles harder on tight turns, leaves ripples, and dives under the water (smaller, see-through, bluish) with a splash.
- All sound is synthesized: kalimba-like plucks sing each level's tune, a soft "boop" for wrong colours, a "pff" + sparkle for a new colour, a gentle whoosh for gusts, a "boing" for bonks, and a generative music loop per weather.
