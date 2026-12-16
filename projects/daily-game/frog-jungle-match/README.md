# Mango's Firefly Match

Game of the day for 2026-12-16, made with `/build-game random`. The jungle's magic apples got all mixed up! Mango, a little lime-green tree frog, hops across the leaf cards to find the twin painted apples, and every pair tumbles into the basket of Lulu, a sleepy baby elephant. Each board is one jungle day: as the sun-clock runs down the sky turns from morning to sunset to night and the board gets dark — only Glim, Mango's firefly friend, lights the cards around him. But at night the **fireflies come out** and land on face-down cards, giving a glowing peek at the apple underneath. Every pair brings the sun back up a little.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/frog-jungle-match/game/ (iPhone, iPad, desktop browser). On iPhone or iPad, choose "Add to Home Screen" to play full screen.

## How to play
- **Touch / mouse:** tap a card to flip it; tap a second to find its twin. Mango hops to every card you tap.
- **Keyboard:** arrow keys / WASD move the highlight, Space or Enter flips; Esc/P pause; M sound; F11 full screen.
- A match = **10 points** and a few seconds on the sun-clock; at night it is worth **+5 moonlight bonus**.
- A wrong pair is free if both cards were new. If you had seen one before (a firefly peek counts), it costs a few seconds.
- Clear the board for a time bonus; a perfect season is +50. Seasons: Blossom Season 4×3 → Monsoon Rains 4×4 → Falling Leaves 5×4 → Misty Season 6×4, then the year starts again, a little faster.
- **Change Pictures** lets you use your own photo or drawing for Mango, an apple (it becomes a pair on every board) and the jungle.

## Difficulty
Easy (default) is for 4–6-year-olds: generous time and a long "Remember!" peek. Normal suits 6–8-year-olds (they see sunset and night in most seasons); Hard is an adult mode where the night always comes.

## Build (portable Windows exe)
```
bash tools/build.sh      # → dist/MangosFireflyMatch.exe (PE32+ GUI x86-64)
```
Needs Go 1.22+, Node + Playwright (icon render only) and Python 3 + Pillow. If the Go proxy is blocked, use `GOPROXY=direct GOSUMDB=off bash tools/build.sh`. On Windows, SmartScreen may warn on first run → **More info → Run anyway**. Saves settings/best score under `%APPDATA%\MangosFireflyMatch\data`.

## Test / dev URL switches
`?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard&night=1` (`night=1` slides each board into the night after the peek)
- `node tests/unit/run.js` — simulation unit tests (41).
- `node tests/e2e/smoke.js` — Playwright smoke.
- `node tests/e2e/functional.js` — full functional suite (≈740 checks, ~15 min).
- `node tests/sim/run.js` / `node tests/sim/playtest.js` — high-speed playtest harness.

## Layout
`game/` the game (plain JS on `window.MFM`) · `app/` Go + WebView2 wrapper · `tools/art-*` SVG generators and the build/icon scripts · `docs/` DESIGN.md, MECHANICS.md and QA reports · `tests/` unit, e2e, sim, visual.

Made with `/build-game random`. Browsers cache for ~10 minutes — hard-refresh (Ctrl/Cmd+Shift+R) to see an update.
