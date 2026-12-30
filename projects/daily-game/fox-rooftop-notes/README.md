# Juni's Rooftop Serenade

Game of the day for 2026-12-30, made with `/build-game random`. High above a sleepy city, Grammo the old gramophone hums on the middle rooftop and **puffs musical notes** into the night; they float up in soft arcs, sway like little kites and drift down onto the roof. Steer **Juni the little fox** around to catch them — each one plays the next note of the season's song. Dodge the grumpy-but-harmless **soot puffs** that roll out of the chimneys. Catch 5 in a row and **Hoot the owl** swoops in to catch the far-away notes for you. Four seasons, all at night, with a calendar page flip: Spring · Blossom Rooftops → Summer · Lantern Terrace → Autumn · Windy Chimneys → Winter · Snowy Skyline.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/fox-rooftop-notes/game/ (iPhone, iPad, desktop browser). On iPhone or iPad, choose "Add to Home Screen" to play full screen.

## How to play
- **Touch / mouse:** press and hold — Juni trots towards your finger. Let go to stop.
- **Keyboard:** arrows / WASD (8 directions). Esc/P pause, M sound, F11 full screen.
- A note = **10 + 2 × your combo** (up to +20). Catch the next one quickly to keep the combo going.
- Grammo's notes float up in an arc and sway down; the soft ring on the roof shows where each one will land. You can catch them in the air. Notes resting on the roof twinkle away after a while.
- **Hoot the owl:** the feather dots under the score fill with your combo. At 5 in a row Hoot flies in for 12 s (15 s on Easy) and catches the notes that are far from Juni; her catches score and keep the combo going. After a short rest she comes back at the next combo of 5.
- A soot-puff bump costs a heart (then Juni blinks safe for a moment). A mug of cocoa gives a heart back. No hearts left → Juni curls up for a nap, tail over her nose.
- **Change Pictures** lets you use your own photo or drawing for Juni, the note and the rooftop.

## Difficulty
Easy (default) is for ages 3–6: 5 hearts, slow soot puffs that rarely chase, long-lasting notes, a long combo window and a longer Hoot visit. Normal suits older kids and casual adults; Hard is an adult mode. After winter the year starts again, a little faster.

## Build (portable Windows exe)
```
bash tools/build.sh      # → dist/JunisRooftopSerenade.exe (PE32+ GUI x86-64)
```
Needs Go 1.22+, Node + Playwright (icon render only) and Python 3 + Pillow. Modules are fetched straight from their source repos (`GOPROXY=direct`; go.sum pins them). On Windows, SmartScreen may warn on first run → **More info → Run anyway**. Saves settings/best score under `%APPDATA%\JunisRooftopSerenade\data`.

## Test / dev URL switches
`?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`
- `node tests/unit/run.js` — simulation unit tests.
- `node tests/e2e/smoke.js` — Playwright smoke.
- `node tests/e2e/functional.js` — full functional suite.
- `node ../../../shared/daily-mobile/test_extras.js .` — volume slider + Score Card.
- `node tests/visual/capture.js` — screenshots + motion contact sheets for art review.
- `node tests/sim/run.js`, `node tests/sim/audit.js` + `node tests/sim/audit-report.js` — high-speed playtest harnesses (bots, kid models, exploit players, per-frame stuck checks).
- Art: `python3 tools/art-characters/gen.py`, `python3 tools/art-environment/gen.py`.

## Layout
`game/` the game (plain JS on `window.FRN`) · `app/` Go + WebView2 wrapper · `tools/art-*` SVG generators and the build/icon scripts · `docs/` DESIGN.md, MECHANICS.md and QA reports · `tests/` unit, e2e, sim, visual. Forked from `../panda-oasis-magnet` (same genre).

Browsers cache for ~10 minutes — hard-refresh (Ctrl/Cmd+Shift+R) to see an update.
