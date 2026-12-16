# Mango's Firefly Match

Game of the day for 2026-11-30, made with `/build-game random`. A gust of wind has scattered the Cloud Kingdom's painted eggs! Sora, a little lavender baby dragon, flutters over the cloud cards to find the twin eggs, and every pair floats into Puffle's nest (Puffle is a big, sleepy, friendly cloud). Every 10th egg blows Sora a shimmering **shield bubble** that forgives one wrong guess. Beat the sun-clock through spring blossoms, summer rainbows, autumn kites and winter snow.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/dragon-cloud-match/game/ (iPhone, iPad, desktop browser). On iPhone or iPad, choose "Add to Home Screen" to play full screen.

## How to play
- **Touch / mouse:** tap a card to flip it; tap a second to find its twin.
- **Keyboard:** arrow keys / WASD move the highlight, Space or Enter flips; Esc/P pause; M sound; F11 full screen.
- A match = **10 points** (+5 "brave bonus" while Sora has a bubble) and a few seconds on the sun-clock.
- A wrong pair is free if both cards were new. If you had seen one before, it costs a few seconds — unless Sora's **bubble** pops instead.
- Every 10 eggs (5 pairs) = a new bubble (or +3 s if she already has one). Clear the board for a time bonus; a perfect season is +50.
- **Change Pictures** lets you use your own photo or drawing for Sora, an egg (it becomes a pair on every board) and the sky terrace.

## Difficulty
Easy (default) is for 4–6-year-olds: generous time and a long "Remember!" peek. Normal suits older kids and casual adults; Hard is an adult mode. After winter the year starts again, a little faster.

## Build (portable Windows exe)
```
bash tools/build.sh      # → dist/MangosFireflyMatch.exe (PE32+ GUI x86-64)
```
Needs Go 1.22+, Node + Playwright (icon render only) and Python 3 + Pillow. If the Go proxy is blocked, use `GOPROXY=direct GOSUMDB=off bash tools/build.sh`. On Windows, SmartScreen may warn on first run → **More info → Run anyway**. Saves settings/best score under `%APPDATA%\MangosFireflyMatch\data`.

## Test / dev URL switches
`?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`
- `node tests/unit/run.js` — simulation unit tests (40).
- `node tests/e2e/smoke.js` — Playwright smoke.
- `node tests/e2e/functional.js` — full functional suite (≈560 checks).
- `node tests/sim/run.js` / `node tests/sim/playtest.js` — high-speed playtest harness.

## Layout
`game/` the game (plain JS on `window.MFM`) · `app/` Go + WebView2 wrapper · `tools/art-*` SVG generators and the build/icon scripts · `docs/` DESIGN.md, MECHANICS.md and QA reports · `tests/` unit, e2e, sim, visual, perf.

Made with `/build-game random`. Browsers cache for ~10 minutes — hard-refresh (Ctrl/Cmd+Shift+R) to see an update.
