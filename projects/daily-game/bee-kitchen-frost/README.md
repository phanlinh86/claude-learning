# Bizzy's Frosty Kitchen

Game of the day for 2026-11-29, made with `/build-game random`. It's a snowy morning and Frostie, the kitchen's chubby old ice-maker, is humming and puffing out **sparkly snowflakes**. Fly Bizzy the bee around to catch them before they melt; every snowflake rings the next note of the zone's little song. Every **10th snowflake** blows a **bubble shield** around Bizzy that bounces off one wobbly jelly. Dodge the grumpy-but-harmless jellies, finish each song and fly deeper into the cold: Countertop → Fridge Shelf → Freezer Drawer → Ice Cellar.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/bee-kitchen-frost/game/ (iPhone, iPad, desktop browser). On iPhone or iPad, choose "Add to Home Screen" to play full screen.

## How to play
- **Touch / mouse:** press and hold — Bizzy flies towards your finger. Let go to hover.
- **Keyboard:** arrows / WASD (8 directions). Esc/P pause, M sound, F11 full screen.
- A snowflake = **10 + 2 × your combo** (up to +20). Catch the next one quickly to keep the combo going.
- Frostie's snowflakes puff up and flutter down, swaying — the soft ring on the floor shows where each one will land. You can catch them in the air. Flakes on the floor melt after a while.
- Every 10th snowflake: a **bubble shield** (lasts until a jelly bumps it — no heart lost). Already have one? +25 instead. The dots under the score count up to the next bubble.
- A jelly bump without a bubble costs a heart (then Bizzy blinks safe for a moment). A honey pot gives a heart back. No hearts left → Bizzy curls up for a nap.
- **Change Pictures** lets you use your own photo or drawing for Bizzy, the snowflake and the kitchen floor.

## Difficulty
Easy (default) is for ages 3–6: 5 hearts, slow jellies that only bump when they really chase, long-lasting flakes, a long combo window. Normal suits older kids and casual adults; Hard is an adult mode. After the Ice Cellar the trip starts again, a little faster.

## Build (portable Windows exe)
```
bash tools/build.sh      # → dist/BizzysFrostyKitchen.exe (PE32+ GUI x86-64)
```
Needs Go 1.22+, Node + Playwright (icon render only) and Python 3 + Pillow. If the Go proxy is blocked, use `GOPROXY=direct GOSUMDB=off bash tools/build.sh`. On Windows, SmartScreen may warn on first run → **More info → Run anyway**. Saves settings/best score under `%APPDATA%\BizzysFrostyKitchen\data`.

## Test / dev URL switches
`?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`
- `node tests/unit/run.js` — simulation unit tests (31).
- `node tests/e2e/smoke.js` — Playwright smoke.
- `node tests/e2e/functional.js` — full functional suite (398 checks, ~5 min).
- `node tests/visual/capture.js` — screenshots + motion contact sheets for art review.
- `node tests/sim/run.js`, `node tests/sim/playtest.js` — high-speed playtest harnesses (bots, kid models, exploit players).
- `node tests/perf/measure.js --suite quick`, `node tests/perf/frost.js` — frame-time and draw-cost measurements.
- Art: `python3 tools/art-characters/gen.py`, `python3 tools/art-environment/gen.py`.

## Layout
`game/` the game (plain JS on `window.BKF`) · `app/` Go + WebView2 wrapper · `tools/art-*` SVG generators and the build/icon scripts · `docs/` DESIGN.md, MECHANICS.md and QA reports · `tests/` unit, e2e, sim, visual, perf.

Browsers cache for ~10 minutes — hard-refresh (Ctrl/Cmd+Shift+R) to see an update.
