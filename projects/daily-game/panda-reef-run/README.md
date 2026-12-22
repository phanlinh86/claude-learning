# Suki's Cupcake Reef

Daily game for 2026-12-22, made with `/build-game random`. A family **3-lane runner** on a coral reef: it's Grandpa Ollo the octopus's
birthday and the party cupcakes are floating away down the reef road, so Suki the little panda puts on her snorkel and flippers and
swims after them. Swim-hop over barnacle logs and bouncy pufferfish, swim around coral towers and sponge stacks. The twist: grab the
**magnet** and for a few seconds every cupcake nearby, even in the other lanes, swirls in to Suki.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/panda-reef-run/game/ (iPhone, iPad and desktop browsers; add it to the Home Screen for full screen).

## How to play
- Swipe left/right (or tap the left/right third of the screen, or ← → / A D) to change lanes.
- Swipe up (or tap the middle, or ↑ / W / Space) to swim-hop over logs and pufferfish. Swim around the tall coral and sponges.
- Collect cupcakes (+10; every 10 in a row = a chime). Grab the red magnet in its bubble: for 7 s (Easy 9, Hard 6) cupcakes from all
  three lanes swirl in; a red timer under the score shows the time left and blinks at the end.
- Swim through the party arch to reach the next time of day (bonus + a heart back): Rosy Dawn → Sunny Noon → Golden Sunset → Glowing
  Night, then a new day dawns a bit faster. 3 hearts (Easy 6). Esc/P pause, M sound, F11 full screen.

## Run locally
Open `game/index.html` in a browser (no build step). Windows exe: `bash tools/build.sh` → `dist/SukisCupcakeReef.exe` (Go + WebView2; data in
`%APPDATA%\SukisCupcakeReef\data`). If proxy.golang.org is unreachable: `GOPROXY=direct GOSUMDB=off bash tools/build.sh`.

## Test
- `node tests/unit/run.js` — world/bot/weather unit tests (swim-hop, collisions, light curves, magnet cadence/safety/pull paths, determinism, bots)
- `node tests/e2e/smoke.js` — boot → play → magnet → every time of day → game over
- `node tests/e2e/functional.js [--quick] [--only=group]` — full functional suite (incl. a `magnet` group)
- `node tests/e2e/mobile.js`, `node tests/e2e/mobile_qa.js` — iPhone/iPad touch + layout checks
- `node tests/visual/capture.js [group]` — screenshots for visual QA
- `node tests/sim/playtest.js [--quick]`, `node tests/sim/magnet.js` — headless player-model sims (`docs/reports/playtest.md`)
- `node shared/daily-mobile/test_extras.js projects/daily-game/panda-reef-run` (from the repo root) — Volume + Score Card

URL switches: `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`;
`SR.debug.giveMagnet()` starts a magnet while playing.

## Layout
`game/` web game (`js/`: rng, world, weather, bot, storage, assets, audio, render, ui, main, extras) · `app/` Windows wrapper · `tools/` art
generators, icon + build scripts · `docs/` DESIGN, MECHANICS, art previews, QA reports · `tests/`.
