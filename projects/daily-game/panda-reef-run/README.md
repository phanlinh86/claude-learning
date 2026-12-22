# Suki's Dino Cake Dash

Daily game for 2026-12-07, made with `/build-game random`. A family **3-lane runner** down Dino Valley: Suki the little fox collects
dinosaur cakes, jumps fallen logs and bouncing puffball mushrooms, and runs around tall rock stacks and fern trees. The twist: **the day goes
by while you run** — morning mist hides the far trail, noon is clear, sunset grows dark, and at night you see by Suki's lantern, the
glowing cakes and the fireflies.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/fox-dino-run/game/ (iPhone, iPad and desktop browsers; add it to the Home Screen for full screen).

## How to play
- Swipe left/right (or tap the left/right third of the screen, or ← → / A D) to change lanes.
- Swipe up (or tap the middle, or ↑ / W / Space) to jump over logs and puffballs. Go around the tall rocks and fern trees.
- Collect cakes (+10; every 10 in a row = a chime). Run through the stone nest gate to reach the next time of day (bonus + a heart back).
- Misty Dawn → Sunny Noon → Golden Sunset → Starry Night, then a new day dawns a bit faster. 3 hearts (Easy 6). Esc/P pause, M sound, F11 full screen.
- The badge at the top shows the time of day: sunrise, sun, sunset, moon.

## Run locally
Open `game/index.html` in a browser (no build step). Windows exe: `bash tools/build.sh` → `dist/SukisCupcakeReef.exe` (Go + WebView2; data in
`%APPDATA%\SukisCupcakeReef\data`). If proxy.golang.org is unreachable: `GOPROXY=direct GOSUMDB=off bash tools/build.sh`.

## Test
- `node tests/unit/run.js` — world/bot/weather unit tests (light/vis/lantern curves, visibility fairness, determinism, bots)
- `node tests/e2e/smoke.js` — boot → play → every time of day + its light → game over
- `node tests/e2e/functional.js [--quick] [--only=group]` — full functional suite
- `node tests/e2e/mobile.js`, `node tests/e2e/mobile_qa.js` — iPhone/iPad touch + layout checks
- `node tests/visual/capture.js [group]` — screenshots for visual QA
- `node tests/sim/playtest.js` — headless player-model sims (`docs/reports/playtest.md`)
- `node shared/daily-mobile/test_extras.js projects/daily-game/fox-dino-run` (from the repo root) — Volume + Score Card

URL switches: `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`.

## Layout
`game/` web game (`js/`: rng, world, weather, bot, storage, assets, audio, render, ui, main, extras) · `app/` Windows wrapper · `tools/` art
generators, icon + build scripts · `docs/` DESIGN, MECHANICS, art previews, QA reports · `tests/`.
