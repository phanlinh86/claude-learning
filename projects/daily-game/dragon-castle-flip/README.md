# Smidge's Castle Flip

Daily game for 2026-12-05, made with `/build-game random` (gravity-flip runner · haunted-but-cute castle · a baby dragon · fireflies · combo meter that grows the score multiplier · chapters of a storybook). Smidge the baby dragon lives in Moonbeam Castle, and tonight the castle's fireflies have flown out of their lantern. His wings are too small to fly, but his magic flips which way is "down": **tap and Smidge swooshes up to run upside-down along the ceiling beams, tap again to drop back to the floor.** Flip over open trapdoors and around pumpkin piles, book stacks, candle chandeliers and a sleepy bat in a nightcap, and catch the glowing fireflies. Every firefly fills Smidge's **firefly lantern**: every 4 raise the multiplier (×2 … ×6) and Smidge glows brighter, but the lantern dims a step if you stop catching. Each part of the castle is a chapter of the storybook, and a page turns between them.

## Play
- **iPhone / iPad (portrait or landscape) and any browser:** https://phanlinh86.github.io/claude-learning/projects/daily-game/dragon-castle-flip/game/
  On iPhone/iPad: Safari → Share → **Add to Home Screen** for a full-screen app icon. You can also open `game/index.html` straight from disk.
- **Windows:** run `bash tools/build.sh` to make `dist/SmidgesCastleFlip.exe`, a portable exe that uses WebView2. Saves go to `%APPDATA%\SmidgesCastleFlip\data`.

| Action | Keyboard | Touch / mouse |
|---|---|---|
| Flip gravity | Space / ↑ / ↓ / Enter | tap / click anywhere |
| Pause / sound / full screen | Esc or P / M / F11 | buttons at the top right |

**Rules:**
- Firefly: +10 × lantern multiplier. Every 4 fireflies in a row fill the lantern one step (×1 … ×6). If Smidge catches nothing for the lantern window (Easy 8 s, Normal 5 s, Hard 4.5 s; the bar under the lantern), the lantern dims one step. The track always offers fireflies in time; some sit on the other surface, so you choose whether to flip for them.
- Each chapter finished at the chapter door: 500 × chapter × round, and one heart back.
- Bumping a prop or falling through a trapdoor (Boo the little ghost floats in and carries Smidge back) costs a heart and empties the lantern (on Easy it halves it). No hearts → game over.
- Chapters: 1 The Courtyard Hall (evening) → 2 The Portrait Gallery (twilight) → 3 The Spellbook Library (dusk, the candles light up) → 4 The Moonlit Tower (night), then the story starts again, a bit faster.
- In the darker chapters the candles, small warning lights on every prop and trapdoor edge, and Smidge's little nose flame keep every hazard visible in time; it is never darker than 45 % light.
- The first run starts on **Easy** (5 hearts, slower, more space between hazards, a forgiving hit box); change it in Settings.
- Change Pictures: Smidge, the firefly and each chapter's background can be your own photos or drawings.

## Build and test
```bash
node tests/unit/run.js            # mechanics unit tests (31)
node tests/e2e/smoke.js           # boot + clicks + bot run + every chapter (light and dark) + game over, no console errors
node tests/e2e/functional.js      # functional suite: menus, input, rules, light, pictures, layouts, lantern, long run (~5 min, 416 checks)
node tests/e2e/extra_qa.js        # extra QA checks (63)
node tests/visual/castle_qa.js    # visual QA screenshots / contact sheets
node tests/visual/capture.js      # screenshots and motion sheets → tests/out/visual/ (only=screens,zones,… views=small,phone)
node tests/sim/run.js             # player-model pacing sims (kid, casual adult, spam, never-tap, bots)
node tests/sim/twist.js           # lantern (twist) before/after sims; tests/sim/lantern.js, supply-check.js, ch1-kids.js
node tools/art-characters/gen.js && node tools/art-environment/gen.js   # regenerate the SVG art
node tools/render_mobile_icons.js # home-screen icons
bash tools/build.sh               # Windows exe (cross-compiles from Linux; if the Go proxy is blocked: GOPROXY=direct GOSUMDB=off)
(cd ../../.. && node shared/daily-mobile/test_extras.js projects/daily-game/dragon-castle-flip)   # volume + Score Card layer
```
**URL switches:** `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard&maxpx=N&adaptive=0`. For tests, `window.SF.debug` exposes the game state (`world`, `weather`, `mode`, `stats`, `getState()`, `setSpeed(n)`, `startGame()`, `setBot(on, skill)`, `setAutoRestart(on)`, `gotoLevel(i)`, `flip()`). Test flags are never saved.

## Layout
- `game/`: the HTML5 game (classic scripts on `window.SF`), original SVG art in `assets/default/`.
  - `world.js` (headless, deterministic mechanics), `weather.js` (particles), `bot.js` (autoplayer) — see `docs/MECHANICS.md`.
  - `render.js` (scene, darkness layer, page turn, juice, HUD with the firefly lantern), `assets.js`, `audio.js` (synthesized SFX + music), `ui.js`, `main.js`, `storage.js` (`dcf:` prefix), `extras.js` (shared volume + Score Card layer).
- `app/`: the Go + WebView2 Windows wrapper (port 47695, single instance).
- `tools/`: the art generators, icon rendering and `build.sh`.
- `docs/`: the design spec (`DESIGN.md`), `MECHANICS.md`, art contact sheets (`art/`) and QA reports (`reports/`).
- `tests/`: unit, e2e, visual and sim tests.
