# Dango's Lucky Oasis

Game of the day for 2026-12-14, made with `/build-game random`. Once upon a time, in a sunny oasis, Dango the panda floats about on a little flying carpet. Burble, the oasis's sleepy old fountain, gurgles and **splashes lucky coins** high into the air; they spin, tumble down and bounce in the sand. Fly Dango around to catch them — each coin plucks the next note of the chapter's tune. Dodge the grumpy-but-harmless **tumbleweeds**. Every 12th coin a shiny **horseshoe magnet** appears: grab it and for a few seconds every coin nearby slides and hops straight to Dango. Four storybook chapters with a page turn: The Palm Spring → The Rug Bazaar → The Windy Dunes → The Starlit Well.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/panda-oasis-magnet/game/ (iPhone, iPad, desktop browser). On iPhone or iPad, choose "Add to Home Screen" to play full screen.

## How to play
- **Touch / mouse:** press and hold — Dango's carpet flies towards your finger. Let go to hover.
- **Keyboard:** arrows / WASD (8 directions). Esc/P pause, M sound, F11 full screen.
- A coin = **10 + 2 × your combo** (up to +20). Catch the next one quickly to keep the combo going.
- Burble's coins fly up in an arc, flipping over, then bounce and wobble to a stop — the soft ring on the sand shows where each one will land. You can catch them in the air. Coins on the sand sink after a while.
- **Magnet:** the dots under the score count up to the next magnet (every 12th coin). Grab it for 8 s of magnet (10 s on Easy): coins within reach are pulled to Dango. Another magnet while one is on adds time.
- A tumbleweed bump costs a heart (then Dango blinks safe for a moment). A watermelon slice gives a heart back. No hearts left → Dango curls up for a nap on his carpet.
- **Change Pictures** lets you use your own photo or drawing for Dango, the coin and the oasis sand.

## Difficulty
Easy (default) is for ages 3–6: 5 hearts, slow tumbleweeds that rarely chase, long-lasting coins and magnets, a long combo window. Normal suits older kids and casual adults; Hard is an adult mode. After The Starlit Well the story starts again, a little faster.

## Build (portable Windows exe)
```
bash tools/build.sh      # → dist/DangosLuckyOasis.exe (PE32+ GUI x86-64)
```
Needs Go 1.22+, Node + Playwright (icon render only) and Python 3 + Pillow. Modules are fetched straight from their source repos (`GOPROXY=direct`; go.sum pins them). On Windows, SmartScreen may warn on first run → **More info → Run anyway**. Saves settings/best score under `%APPDATA%\DangosLuckyOasis\data`.

## Test / dev URL switches
`?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`
- `node tests/unit/run.js` — simulation unit tests (38).
- `node tests/e2e/smoke.js` — Playwright smoke.
- `node tests/e2e/functional.js` — full functional suite (468 checks, ~6 min).
- `node ../../../shared/daily-mobile/test_extras.js .` — volume slider + Score Card.
- `node tests/visual/capture.js` — screenshots + motion contact sheets for art review.
- `node tests/sim/run.js`, `node tests/sim/audit.js` + `node tests/sim/audit-report.js` — high-speed playtest harnesses (bots, kid models, exploit players, per-frame stuck checks).
- `node tests/perf/measure.js --suite quick` — frame-time measurements.
- Art: `python3 tools/art-characters/gen.py`, `python3 tools/art-environment/gen.py`.

## Layout
`game/` the game (plain JS on `window.POM`) · `app/` Go + WebView2 wrapper · `tools/art-*` SVG generators and the build/icon scripts · `docs/` DESIGN.md, MECHANICS.md and QA reports · `tests/` unit, e2e, sim, visual, perf.

Browsers cache for ~10 minutes — hard-refresh (Ctrl/Cmd+Shift+R) to see an update.
