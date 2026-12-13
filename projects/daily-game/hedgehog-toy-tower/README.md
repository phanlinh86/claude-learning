# Quill's Toy Tower

Game of the day for 2026-12-13, made with `/build-game random` (whack-a-critter · toy room · a hedgehog on a skateboard · coins · gentle gravity changes per level · floors of a building). Quill the little hedgehog skateboards around the Toy Tower, a toy shop four floors tall. Wind-up toys (a teddy bear, a tin robot and a plush bunny) pop out of toy boxes holding coins for his piggy bank. Tap a toy and Quill ollies over in a real gravity arc for a high-five. But some toys are napping: shh, don't wake them! Every floor has its own gravity.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/hedgehog-toy-tower/game/ (iPhone, iPad, desktop browser). On iPhone or iPad, choose "Add to Home Screen" to play full screen.

## How to play
- **Catch coins:** tap or click a toy holding a coin (the whole toy box counts). Keys `1`–`9` tap the boxes, back row first. Quill ollies over in a real gravity arc, lands on the toy's head, high-fives it, and the coin flips into his piggy bank.
- **Gravity per floor (the twist):** Block Workshop 1×, Plushie Loft 0.7× (floaty), Marble Run Room 1.3× (heavy), Starry Attic 0.5× (moon). Quill's ollies, the toys' springy pop, the coin flip and the falling feathers and confetti all follow it. The gauge at the top shows it; a "Gravity shift!" sign appears on every new floor.
- **Sky trick:** tap the next coin while Quill is still in the air for +10 × multiplier. Floaty floors give the most air time, so they are the trick floors; they also bring more star coins.
- **Star coin:** a rare pink coin, a little quicker, worth 5 times the points.
- **Nappers:** toys wearing a nightcap, with closed eyes and little "z"s, are napping. Waking one makes Quill dizzy, resets the combo and costs a heart.
- **Points:** coin +10 × multiplier (×2 from combo 5, ×3 from combo 10); star coin +50 × multiplier; floor finished +50.
- **Hearts:** start with 5 (max 5), +1 every 12 coins. On Normal and Hard, a coin toy that ducks away un-tapped also costs a heart (never on Easy). No hearts left: closing time.
- **No mashing:** 3 taps on empty boxes within a second make Quill take a little nap (no heart lost).
- **Floors:** 15 coins fill the piggy bank's ring and the elevator rides up a floor. After the attic the tower starts again, a bit faster.
- **Keyboard:** `1`–`9` tap, `Esc`/`P` pause, `M` sound, `F11` full screen.
- **Change Pictures:** use your own picture for Quill, the toys or any of the four floors. Pictures are saved on this device only.

## Build and test
- Windows exe: `bash tools/build.sh` → `dist/QuillsToyTower.exe`. Needs Go, Node with Playwright, and Python with Pillow. It fetches Go modules straight from their repos (`GOPROXY=direct`). Player data is saved in `%APPDATA%\QuillsToyTower\data`.
- Unit tests: `node tests/unit/run.js`
- Smoke test: `node tests/e2e/smoke.js`
- Functional tests: `node tests/e2e/functional.js` (`SOAK=20` for a shorter bot soak, `ONLY=` to run one group)
- Visual capture: `node tests/visual/capture.js [screens|moments|motion|cvd|custom]`
- Playtest simulations: `node tests/sim/run.js`, `node tests/sim/floors.js` and `node tests/sim/speedplay.js` (`--quick` for fewer seeds)
- Art generators: `node tools/art-characters/gen.js` and `node tools/art-environment/gen.js` (contact sheets: `sheet.js`)

## URL switches (for testing)
`?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N`
These flags are never saved into the settings, and runs that use them never save a best score.

## Layout
- `game/` — the web game: plain JavaScript on `window.QTT`, no build step.
  - `world.js` — the game rules and motion (no drawing); `bot.js` — the autopilot; `weather.js` — floor particles (planes, feathers, bubbles, confetti, steam, stars, balloons) that fall with the floor's gravity.
  - `render.js` — drawing (elevator transitions, floor signs, piggy-bank and gravity-gauge HUD, coin flips); `main.js` — input and game modes; `ui.js` — menus; `audio.js` — WebAudio sounds and music; `extras.js` — volume slider and Score Card (shared layer).
- `app/` — the Go + WebView2 Windows wrapper.
- `tools/` — the build script, the icon tools and the art generators.
- `docs/` — `DESIGN.md` (the contract between modules), `MECHANICS.md`, art contact sheets in `art/`, and the QA reports in `reports/`.
- `tests/` — unit, end-to-end, visual and simulation tests.
