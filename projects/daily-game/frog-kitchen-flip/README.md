# Mochi's Snowy Kitchen

Daily game for 2026-12-20, made with `/build-game random` (gravity-flip runner · cozy kitchen (swapped from haunted-but-cute castle, which would repeat 2026-12-05) · a frog · snowflakes · combo meter that grows the score multiplier · times of day). It's the first snowy day of winter, and snowflakes are swirling in through the open kitchen window. Mochi the little tree frog wants to catch them all in her **snow jar** for the first snow-cone of the year. She has sticky toes: **tap and Mochi swooshes up to run upside-down under the shelf, tap again to drop back to the countertop.** Flip over the sink and around mixing bowls, a sleepy teapot, hanging pots and a snoozing mouse in a teacup. Every 4 snowflakes in a row add a scoop to the jar (×2 … ×6), but if she stops catching, the top scoop melts. The day goes from Dawn breakfast to a Midnight snack.

## Play
- **iPhone / iPad (portrait or landscape) and any browser:** https://phanlinh86.github.io/claude-learning/projects/daily-game/frog-kitchen-flip/game/
  On iPhone/iPad: Safari → Share → **Add to Home Screen** for a full-screen app icon. You can also open `game/index.html` straight from disk.
- **Windows:** run `bash tools/build.sh` to make `dist/MochisSnowyKitchen.exe`, a portable exe that uses WebView2. Saves go to `%APPDATA%\MochisSnowyKitchen\data`.

| Action | Keyboard | Touch / mouse |
|---|---|---|
| Flip gravity | Space / ↑ / ↓ / Enter | tap / click anywhere |
| Pause / sound / full screen | Esc or P / M / F11 | buttons at the top right |

**Rules:**
- Snowflake: +10 × jar multiplier. Every 4 snowflakes in a row add a scoop (×1 … ×6). If Mochi catches nothing for the melt window (Easy 8 s, Normal 5 s, Hard 4.5 s; the bar under the jar), the top scoop melts. The track always offers snowflakes in time; some sit on the other surface, so you choose whether to flip for them.
- Each time of day finished at the pantry door: 500 × level × day, and one heart back.
- Bumping a kitchen thing or falling into the sink (Puffy the steam cloud floats in and carries Mochi back up) costs a heart and empties the jar (on Easy it halves it). No hearts → game over.
- Times of day: Dawn · Breakfast → Noon · Baking Time → Sunset · Teatime (the under-shelf lights come on) → Night · Midnight Snack, then a new day starts, a bit faster.
- At sunset and night the kitchen lights, small amber "!" lights on every prop and gap edge, and Mochi's hat headlamp keep every hazard visible in time; it is never darker than 45 % light.
- The first run starts on **Easy** (5 hearts, slower, more space between hazards, a forgiving hit box); change it in Settings.
- Change Pictures: Mochi, the snowflake and each time of day's background can be your own photos or drawings.

## Build and test
```bash
node tests/unit/run.js            # mechanics unit tests (33)
node tests/e2e/smoke.js           # boot + clicks + bot run + every time of day (light and dark) + game over, no console errors
node tests/e2e/functional.js      # functional suite: menus, input, rules, light, pictures, layouts, snow jar, long run (~5 min, 419 checks)
node tests/e2e/extra_qa.js        # extra QA checks (63)
node tests/e2e/kitchen_qa.js      # kitchen re-theme checks (31): no castle words, lights, sink, round icon, double taps, storage
node tests/visual/kitchen_qa.js   # visual QA contact sheets → docs/reports/vq_*.jpg
node tests/visual/capture.js      # screenshots and motion sheets → tests/out/visual/ (only=screens,zones,… views=small,phone)
node tests/sim/run.js             # player-model pacing sims (kid, casual adult, spam, never-tap, bots)
node tests/sim/twist.js           # snow jar (twist) sims; tests/sim/lantern.js, supply-check.js, ch1-kids.js
node tools/art-characters/gen.js && node tools/art-environment/gen.js   # regenerate the SVG art
node tools/render_mobile_icons.js # home-screen icons
bash tools/build.sh               # Windows exe (cross-compiles from Linux; if the Go proxy is blocked: GOPROXY=direct GOSUMDB=off)
(cd ../../.. && node shared/daily-mobile/test_extras.js projects/daily-game/frog-kitchen-flip)   # volume + Score Card layer
```
**URL switches:** `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard&maxpx=N&adaptive=0`. For tests, `window.MK.debug` exposes the game state (`world`, `weather`, `mode`, `stats`, `getState()`, `setSpeed(n)`, `startGame()`, `setBot(on, skill)`, `setAutoRestart(on)`, `gotoLevel(i)`, `flip()`). Test flags are never saved.

## Layout
- `game/`: the HTML5 game (classic scripts on `window.MK`), original SVG art in `assets/default/`.
  - `world.js` (headless, deterministic mechanics), `weather.js` (particles), `bot.js` (autoplayer) — see `docs/MECHANICS.md`.
  - `render.js` (scene, darkness layer, page turn, juice, HUD with the snow jar), `assets.js`, `audio.js` (synthesized SFX + music), `ui.js`, `main.js`, `storage.js` (`fkf:` prefix), `extras.js` (shared volume + Score Card layer).
- `app/`: the Go + WebView2 Windows wrapper (port 47698, single instance).
- `tools/`: the art generators, icon rendering and `build.sh`.
- `docs/`: the design spec (`DESIGN.md`), `MECHANICS.md`, art contact sheets (`art/`) and QA reports (`reports/`).
- `tests/`: unit, e2e, visual and sim tests.
