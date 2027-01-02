# Tuck's Egg Parade

Daily game for 2027-01-02, made with `/build-game random`. Once upon a time, a storm blew the fairy birds' eggs out of their nests. Tuck, a chubby little penguin in a red scarf, waddles through the fairy forest and gathers them. Every egg she finds joins a long, rocking **egg parade** that follows her exact path (a smooth, touch-friendly take on Snake). The twist: **the golden egg, worth 5**. Lumi the fairy flutters down, waves her wand over a sparkle ring and drops a golden egg that rolls away on a lopsided wobble. Fill each chapter's lullaby and the whole parade hatches into chicks that fly home to the nest; then the page turns: The Mushroom Ring, The Bluebell Brook, The Honey Hollow and The Moonlit Glade.

## Play
- **iPhone / iPad (portrait or landscape) and any browser:** https://phanlinh86.github.io/claude-learning/projects/daily-game/penguin-fairy-parade/game/
  On iPhone/iPad: Safari → Share → **Add to Home Screen** for a full-screen app icon. You can also open `game/index.html` straight from disk.
- **Windows:** run `bash tools/build.sh` to make `dist/TucksEggParade.exe`, a portable exe that uses WebView2. Saves go to `%APPDATA%\TucksEggParade\data`.

| Action | Keyboard / mouse | Touch |
|---|---|---|
| Waddle | arrow keys / WASD point Tuck that way, or move the mouse | hold a finger where Tuck should go |
| Hop (over your parade) | Space / Enter / right-click | round Hop button or a second finger |
| Pause / sound / full screen | Esc or P / M / F11 | buttons at the top right |

**Rules:**
- An egg is worth 10 + 2 × the parade length and plays the next note of the chapter's lullaby. The four eggs also differ in pattern (dots, zigzag, stars, stripes), so colour-blind players can tell them apart.
- The golden egg counts as 5 eggs for the lullaby and scores 5× points. It rolls away from Tuck and blinks before Lumi takes it back.
- Bumping into your parade (past the first few eggs) costs a heart and breaks it. The loose eggs (dashed ring) roll away and can be caught again for a few seconds.
- The bushes are soft: Tuck bounces off them, no damage.
- Finishing a chapter gives 100 points per heart left and +1 heart (not on Hard). After chapter 4 the book starts again, a little faster.

**On iPhone and iPad** (same mobile layer as the other daily games): the canvas fills the screen and keeps clear of the notch and home bar; eggs never appear under the Hop button, the nest or the landmark; sound starts on the first tap (loud "playback" audio on iOS, Volume slider in Settings); switching apps pauses; zoom gestures and scroll bounce are blocked; the game-over screen has a Score Card to share.

## Build and test
```bash
node tests/unit/run.js            # mechanics unit tests (golden egg, rocking, rolling, hop, bonks, bot)
node tests/e2e/smoke.js           # boot + bot run + game over, no console errors
node tests/e2e/functional.js      # functional suite: menus, input, golden egg, hatch, page turn, pictures, layouts
node tests/e2e/mobile.js          # iPhone / iPad emulation + loudness
node tests/visual/capture.js      # screenshots → tests/out/visual/
node tests/sim/qa.js              # playtest harness (player models × difficulties; see docs/reports/playtest.md)
(cd ../../.. && node shared/daily-mobile/test_extras.js projects/daily-game/penguin-fairy-parade)   # Volume slider + Score Card
node tools/art-characters/gen.js && node tools/art-environment/gen.js   # regenerate the SVG art
node tools/render_mobile_icons.js # home-screen icons
GOPROXY=direct GOSUMDB=off bash tools/build.sh   # Windows exe (cross-compiles from Linux)
```
**URL switches:** `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N`. For tests, `window.TE.debug` exposes the game state (`goldNow(true)` starts Lumi's golden-egg warning now, `goldNow('now')` drops one at once).

## Layout
- `game/`: the HTML5 game (classic scripts on `window.TE`), with original SVG art in `assets/default/`.
- `app/`: the Go + WebView2 Windows wrapper (port 47702).
- `tools/`: art generators, icon rendering and `build.sh`.
- `docs/`: the design spec (`DESIGN.md`), `MECHANICS.md`, QA reports and art contact sheets.
- `tests/`: unit, e2e, visual and sim tests.

## How it looks and sounds
- Top-down view of a mossy clearing ringed by bushes, ferns and toadstools, with each chapter's landmark (toadstool cottage, stone bridge, honey stump, lantern tree) and the twig nest where Lumi lives.
- Weather per chapter: blossom petals and pollen, bluebell petals and dew glints, autumn leaves tumbling on a pendulum sway, fireflies blinking in depth layers at night.
- Tuck waddles side to side with every step and hops up (bigger, shadow sliding away) over her parade; the eggs lean out on turns and rock like real eggs; loose eggs and the golden egg roll on a lopsided wobble.
- All sound is synthesized: music-box plucks sing each chapter's lullaby, a wand chime for Lumi, crack-and-peep for hatching, a papery swish for the page turn, a soft "boing" for bonks, and a generative music loop per chapter.
