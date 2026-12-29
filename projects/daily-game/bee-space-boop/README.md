# Hum's Cupcake Moons

Game of the day for 2026-12-29, made with `/build-game random`. Rolled ingredients: whack-a-critter · outer space · a bee · cupcakes · the hero slowly grows bigger · biomes.

Hum the little space bee buzzes from moon to moon. Friendly moon critters pop out of craters holding cupcakes: a moon mouse, Blip the green alien and a space chick. Tap one and Hum swoops over, hugs it and munches the cupcake. Every few cupcakes she grows a little bigger, and a big Hum makes a Big Buzz that catches the cupcakes next door too. Shh, don't wake the nappers!

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/bee-space-boop/game/ (iPhone, iPad and desktop browsers). On iPhone or iPad, choose "Add to Home Screen" to play full screen.

## How to play
- **Catch cupcakes:** tap or click a critter holding a cupcake (the whole crater counts). Keys `1`–`9` tap the craters, back row first. Hum flies over on a smooth swooping curve, lands on the critter's head and munches the cupcake.
- **Hum grows bigger (the twist):** every 6 cupcakes on Easy (9 on Normal and Hard) she grows one size, from 1 to 5. A golden cupcake counts 3. Her size is the score multiplier (×1 … ×5), shown by the honeycomb meter at the top. A bigger Hum flies a little slower.
- **Big Buzz:** from size 3, a boop also catches every awake cupcake holder in the craters nearby. The ring gets wider with each size. Nappers are never caught.
- **Golden cupcake:** a rare gold cupcake with turning white rays, worth 5 times the points.
- **Nappers:** critters wearing a nightcap, with closed eyes and little "z"s, are napping. Waking one costs a heart, resets the combo and shrinks Hum one size. On Easy she keeps her growth meter.
- **Points:** cupcake +10 × size; golden cupcake +50 × size; moon finished +50.
- **Hearts:** start with 5 (max 5), +1 every 12 cupcakes. On Normal and Hard, a cupcake critter that ducks away untapped also costs a heart (never on Easy). When the hearts run out, it is bedtime on the moon.
- **No mashing:** 3 taps on empty craters within a second make Hum take a little nap (no heart lost).
- **Moons:** fill the honey pot's ring (15 cupcakes on moon 1, then 18, 21 … up to 30) and Hum whooshes to the next moon: Moon Meadow → Crystal Canyon → Comet Ice Fields → Jelly Nebula. After that the trip starts again, a bit faster.
- **Keyboard:** `1`–`9` tap, `Esc`/`P` pause, `M` sound, `F11` full screen.
- **Change Pictures:** use your own picture for Hum, the critters or any of the four moons. Pictures are saved on this device only.

## Build and test
- **Windows exe:** `bash tools/build.sh` → `dist/HumsCupcakeMoons.exe`.
  - Needs Go, Node with Playwright, and Python with Pillow.
  - Go modules come straight from their repos (`GOPROXY=direct`).
  - Player data is saved in `%APPDATA%\HumsCupcakeMoons\data`.
- **Unit tests:** `node tests/unit/run.js`
- **Smoke test:** `node tests/e2e/smoke.js`
- **Functional tests:** `node tests/e2e/functional.js` (`SOAK=20` gives a shorter bot soak, `ONLY=` runs one group) and `node tests/e2e/functional_extra.js` (Big Buzz, growth, pause edge cases, rotate card, size-5 layouts)
- **Shared mobile layer:** `node shared/daily-mobile/test_extras.js projects/daily-game/bee-space-boop`, run from the repo root
- **Visual capture:** `node tests/visual/capture.js` and `node tests/visual/capture_hum.js`
- **Playtest simulations:** `node tests/sim/moons.js` (`--quick` for fewer games), plus `tests/sim/growplay.js`, `run.js` and `speedplay.js`
- **Art generators:** `node tools/art-characters/gen.js` and `node tools/art-environment/gen.js`; `sheet.js` in each folder renders the contact sheets

## URL switches (for testing)
`?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N`

These flags are never saved into the settings, and runs that use them never save a best score. `HCM.debug.setSize(n)` sets Hum's size.

## Layout
- `game/`: the web game, plain JavaScript on `window.HCM` with no build step.
  - `world.js`: the rules and Hum's flight (no drawing).
  - `bot.js`: the autopilot.
  - `weather.js`: the moons' particles (star dust, shooting stars, tumbling pebbles, snowflakes, jelly bubbles, spores, cupcake crumbs).
  - `render.js`: the drawing (Hum's wings, the honey pot and growth meter, the Big Buzz ring, the whoosh between moons, the moon signs).
  - `main.js`: input and game modes. `ui.js`: the menus.
  - `audio.js`: WebAudio sounds and music.
  - `extras.js`: the volume slider and Score Card (a shared layer).
- `app/`: the Go + WebView2 Windows wrapper.
- `tools/`: the build script, the icon tools and the art generators.
- `docs/`: `DESIGN.md` (the contract between modules), `MECHANICS.md`, art contact sheets in `art/`, and the QA reports in `reports/`.
- `tests/`: unit, end-to-end, visual and simulation tests.
