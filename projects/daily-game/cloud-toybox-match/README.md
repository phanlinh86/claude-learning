# Nimbi's Toybox Tunes

Game of the day for 2027-01-01, made with `/build-game random`. The music box's notes got all mixed up in the toy chest! Nimbi, a little puffy cloud sprite, bounces across toy cards to find the twin musical notes, and every pair flies in a real arc into Tinka, the wind-up music box, who plays it as the next note of the zone's song. The deeper you go into the chest, the stranger the gravity: **floaty** in the Block Bin, **heavy** in the Plushie Pile and **moon-floaty** at the starry Treasure Bottom. The cards fall onto the board, Nimbi bounces and the notes fly — all following the zone's gravity.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/cloud-toybox-match/game/ (iPhone, iPad, desktop browser). On iPhone or iPad, choose "Add to Home Screen" to play full screen.

## How to play
- **Touch / mouse:** tap a card to flip it; tap a second to find its twin. Nimbi bounces to every card you tap.
- **Keyboard:** arrow keys / WASD move the highlight, Space or Enter flips; Esc/P pause; M sound; F11 full screen.
- A match = **10 points** and a few seconds on the wind-up timer. Match again while the last notes are still flying: **Chord! +5** (easier in the floaty zones).
- A wrong pair is free if both cards were new. If you had seen one before, it costs a few seconds.
- Clear the board for a time bonus; a perfect zone is +50. Zones: Top Shelf 4×3 (1× gravity) → Block Bin 4×4 (0.7×) → Plushie Pile 5×4 (1.3×) → Treasure Bottom 6×4 (0.5×), then back up to the top shelf, a little faster.
- **Change Pictures** lets you use your own photo or drawing for Nimbi, a note (it becomes a pair on every board) and the toy chest.

## Difficulty
Easy (default) is for 4–6-year-olds: generous time and a long "Remember!" peek. Normal suits 6–8-year-olds; Hard is an adult mode.

## Build (portable Windows exe)
```
bash tools/build.sh      # → dist/NimbisToyboxTunes.exe (PE32+ GUI x86-64)
```
Needs Go 1.22+, Node + Playwright (icon render only) and Python 3 + Pillow. If the Go proxy is blocked, use `GOPROXY=direct GOSUMDB=off bash tools/build.sh`. On Windows, SmartScreen may warn on first run → **More info → Run anyway**. Saves settings/best score under `%APPDATA%\NimbisToyboxTunes\data`.

## Test / dev URL switches
`?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`
- `node tests/unit/run.js` — simulation unit tests.
- `node tests/e2e/smoke.js` — Playwright smoke.
- `node tests/e2e/functional.js` — full functional suite.
- `node tests/sim/run.js` / `node tests/sim/playtest.js` — high-speed playtest harness.
- `node ../../../shared/daily-mobile/test_extras.js .` — volume slider + Score Card.

## Layout
`game/` the game (plain JS on `window.NTT`) · `app/` Go + WebView2 wrapper · `tools/art-*` SVG generators and the build/icon scripts · `docs/` DESIGN.md, MECHANICS.md and QA reports · `tests/` unit, e2e, sim, visual.

Made with `/build-game random`. Browsers cache for ~10 minutes — hard-refresh (Ctrl/Cmd+Shift+R) to see an update.
