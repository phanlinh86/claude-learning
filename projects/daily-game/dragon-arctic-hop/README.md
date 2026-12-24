# Ember's Aurora Hop

Game of the day for 2026-12-24, made with `/build-game random`. Ember the baby dragon is too little to fly far, but she can hop! Hop across ice floes, ice blocks, snowbanks, ice pillars and a bouncy sleepy seal over the icy water of four frosty planets, and catch the musical notes: each one rings the next note of the planet's tune on ice-chime bells. Every planet spins at its own speed, so the sun sets and rises while you play. At night it gets dark: Ember's tummy glows warm, the ice lanterns twinkle, and the notes glow (and count double).

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/dragon-arctic-hop/game/ (iPhone, iPad, desktop browser). On iPhone or iPad, choose "Add to Home Screen" to play full screen.

## How to play
- **Hop:** tap or click anywhere (or `Space`, `↑`, `W`). Tap again in the air and Ember **flaps her wings** for a smaller double hop. The first tap starts the run; the snowy land then scrolls by itself.
- **Points:** each note +1 (**+2 at night**, when notes glow), each new platform landed on +1, a planet with no splashes +5.
- **Hearts:** falling in the icy water costs a heart; Ember boings back out ("brr!") and blinks safely for a moment. Notes bring hearts back. No hearts left: Ember curls up for a nap on an ice floe (game over).
- **Platforms:** ice floes (dip and bob), ice blocks, snowbanks, fish crates, ice pillars, tall ice stacks, and a **sleepy seal** whose round tummy bounces you high.
- **Day and night (the twist):** the day dial under the score shows the sun or moon and the time of day. At night only Ember's glow, the lanterns and the glowing notes light the way; the next platform always shows up at least a second before you need to hop.
- **Four planets** (about 60 s each, a warp between them): Snowball Moon (a slow sunny day, ends at dusk) → Glacier Planet (one full turn: sunset, a short night, sunrise) → Aurora Planet (spins fast; two auroras) → Starlight Planet (a long starry night, sunrise at the end). Then round 2, a little faster.
- **Keyboard:** `Esc`/`P` pause, `M` sound, `F11` full screen.
- **Change Pictures:** use your own picture for Ember, the notes or the background. Pictures are saved on this device only.

## Build and test
- Windows exe: `bash tools/build.sh` → `dist/EmbersAuroraHop.exe`. Needs Go, Node with Playwright, and Python with Pillow. If the Go proxy is blocked, run it with `GOPROXY=direct GOSUMDB=off`. Player data is saved in `%APPDATA%\EmbersAuroraHop\data`.
- Unit tests: `node tests/unit/run.js`
- Smoke test: `node tests/e2e/smoke.js`
- Functional tests: `node tests/e2e/functional.js`
- Mobile layer: `node shared/daily-mobile/test_extras.js projects/daily-game/dragon-arctic-hop` (from the repo root)
- Visual capture: `node tests/visual/capture.js [screens|extras|bursts|debug|custom]`
- Playtest simulations: `node tests/sim/playtest.js` (see `docs/reports/playtest.md`)
- Art generators: `python3 tools/art-characters/gen.py` and `python3 tools/art-environment/gen.py`

## URL switches (for testing)
`?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N`
These flags are never saved into the settings, and runs that use them never save a best score.

## Layout
- `game/` — the web game: plain JavaScript on `window.EAH`, no build step.
  - `world.js` — hop physics, fair platform generator, the day/night cycle and scoring (no drawing); `bot.js` — the autopilot; `weather.js` — snow, ice crystals, glow motes, splashes.
  - `render.js` — drawing (parallax planets, night sky with stars, aurora, sun and moon, the darkness with light holes, lantern posts, warp); `main.js` — input and modes; `ui.js` — menus; `audio.js` — WebAudio sounds, the ice-chime planet tunes and music; `extras.js` — volume slider and Score Card (shared mobile layer).
- `app/` — the Go + WebView2 Windows wrapper.
- `tools/` — the build script, the icon tools and the art generators.
- `docs/` — `DESIGN.md` (the contract between modules), `MECHANICS.md`, the art sheets in `art/` and the QA reports in `reports/`.
- `tests/` — unit, end-to-end, visual and simulation tests.
