# Plink's Rain Song

Game of the day for 2026-12-08, made with `/build-game random`. Plink the little frog loves the rain, because every raindrop plays a note! Hop from lily pads to stepping stones, flowerpots and bouncy mushrooms across the puddles of a rainy garden, and catch the musical notes: each one plays the next note of the chapter's tune. Watch the windsock: the wind keeps changing its mind.

**Play:** https://phanlinh86.github.io/claude-learning/projects/daily-game/frog-rain-song/game/ (iPhone, iPad, desktop browser). On iPhone or iPad, choose "Add to Home Screen" to play full screen.

## How to play
- **Hop:** tap or click anywhere (or `Space`, `↑`, `W`). Tap again in the air for a smaller **double hop**. The first tap starts the run; the garden then scrolls by itself.
- **Points:** each note +1 (and it plays the next note of the rain song), each new platform landed on +1, a chapter with no splashes +5.
- **Hearts:** falling in a puddle costs a heart; Plink boings back out and blinks safely for a moment. Notes bring hearts back. Easy: 5 hearts, one back every 12 notes; Normal: 3 / every 60; Hard: 3 / every 80. No hearts left: Plink naps on a lily pad (game over).
- **Platforms:** lily pads (dip and bob), stepping stones, garden beds, buckets, flowerpots, tall pots, and **mushrooms** that bounce you high.
- **Wind (the twist):** the HUD sign, the windsock and a yellow arrow announce a gust 1.5 s ahead: **Whoosh!** (tailwind: longer hops), **Slow!** (headwind: shorter hops), **Floaty!** (updraft: higher hops) or **Heavy!** (downdraft: lower hops). Each gust blows a new way.
- **Four storybook chapters** (60 s each, page turn between them): The Garden Gate (drizzle, side winds only) → The Lily Pond (rain, lily pads, updrafts join) → The Pumpkin Patch (sunset, taller pots and mushrooms, all winds) → The Firefly Night (dark, fireflies and Plink's firefly lantern). Then round 2, a little faster.
- **Keyboard:** `Esc`/`P` pause, `M` sound, `F11` full screen.
- **Change Pictures:** use your own picture for Plink, the notes or the garden. Pictures are saved on this device only.

## Build and test
- Windows exe: `bash tools/build.sh` → `dist/PlinksRainSong.exe`. Needs Go, Node with Playwright, and Python with Pillow. If the Go proxy is blocked, run it with `GOPROXY=direct GOSUMDB=off`. Player data is saved in `%APPDATA%\PlinksRainSong\data`.
- Unit tests: `node tests/unit/run.js`
- Smoke test: `node tests/e2e/smoke.js`
- Functional tests: `node tests/e2e/functional.js`
- Mobile layer: `node shared/daily-mobile/test_extras.js projects/daily-game/frog-rain-song` (from the repo root)
- Visual capture: `node tests/visual/capture.js [screens|extras|bursts|debug|custom]`
- Playtest simulations: `node tests/sim/playtest.js` (see `docs/reports/playtest.md`)
- Art generators: `python3 tools/art-characters/gen.py` and `python3 tools/art-environment/gen.py`

## URL switches (for testing)
`?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N`
These flags are never saved into the settings, and runs that use them never save a best score.

## Layout
- `game/` — the web game: plain JavaScript on `window.PRS`, no build step.
  - `world.js` — hop physics, platform generator (every gap single-hop fair in the worst wind), wind and scoring (no drawing); `bot.js` — the autopilot; `weather.js` — rain, leaves, fireflies, splashes.
  - `render.js` — drawing (parallax garden, windsocks, page turn, night lantern); `main.js` — input and modes; `ui.js` — menus; `audio.js` — WebAudio sounds, the rain songs and music; `extras.js` — volume slider and Score Card (shared mobile layer).
- `app/` — the Go + WebView2 Windows wrapper.
- `tools/` — the build script, the icon tools and the art generators.
- `docs/` — `DESIGN.md` (the contract between modules), `MECHANICS.md`, the art sheets in `art/` and the QA reports in `reports/`.
- `tests/` — unit, end-to-end, visual and simulation tests.
