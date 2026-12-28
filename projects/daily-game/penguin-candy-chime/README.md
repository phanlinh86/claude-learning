# Bonbon's Candy Chime Tower

Daily game for 2026-12-28, made with `/build-game random`. Bonbon the little penguin rides a gumdrop gondola that slides along a striped candy-cane rail high above candy land, a candy block dangling from her lollipop hook. **Tap to drop** the block: land it in the middle for **Perfect!** (a jingle bell is hung on that block); too far over the edge and it tumbles off. Every block that stays rings like a xylophone key and **plays the next note of the season's song**, so a good tower plays the whole tune. Music notes float in the air: drop blocks through them to catch them. Now and then a rare **golden note** loops by on a lazy figure-8: catch it and it counts as **5 notes**.

## Play
- **iPhone / iPad (portrait or landscape) and any browser:** https://phanlinh86.github.io/claude-learning/projects/daily-game/penguin-candy-chime/game/
  On iPhone/iPad: Safari → Share → **Add to Home Screen** for a full-screen app icon. You can also open `game/index.html` straight from disk.
- **Windows:** run `bash tools/build.sh` to make `dist/BonbonsCandyChime.exe`, a portable exe that uses WebView2. Saves go to `%APPDATA%\BonbonsCandyChime\data`.

| Action | Keyboard | Touch / mouse |
|---|---|---|
| Drop the block | Space / ↓ / Enter | tap / click anywhere |
| Pause / sound / full screen | Esc or P / M / F11 | buttons at the top right |

**Rules:**
- Every block that stays: +10, and the next note of the song. Perfect (close to the centre): +10 × combo (up to ×5).
- Floating music notes: drop a block through them, +5 each. Every **10 notes** is an **Encore: +1 heart**.
- **Golden note** (rare, about once per season): worth 5 notes (+25 points, +5 towards the encore). It loops on a figure-8, so time the drop; it floats away after 2 more blocks.
- A block whose centre lands past the edge tumbles off; if the blocks above any block lean past its edge (centre of mass), the top part topples. Either costs a heart. No hearts left → game over. Each new season gives one heart back.
- Block goals 10 / 12 / 13 / 15 in Spring · Strawberry Meadow → Summer · Lemonade Lagoon → Autumn · Caramel Orchard → Winter · Peppermint Peaks. Trill the songbird flies in and sings your song back; goal bonus 100 × season × round. After winter the year starts again, a little faster.
- The first run starts on **Easy** (6 hearts, slow swing, wide blocks, a coloured drop guide); change it in Settings.
- Change Pictures: Bonbon, the block, the note and each season's background can be your own photos or drawings.

## Build and test
```bash
node tests/unit/run.js            # mechanics unit tests (34)
node tests/e2e/smoke.js           # boot + taps + bot run + every season + golden note + goal show + game over, no console errors
node tests/e2e/functional.js      # functional suite: menus, input, rules, golden note, melody, pictures, layouts, long run (~8 min)
node tests/visual/capture.js      # screenshot tour for visual QA → tests/out/visual/
node tests/sim/playtest.js        # balance sim; tests/sim/playtester.js = independent player models (kids, adults, exploits)
node tools/art-characters/gen.js && node tools/art-environment/gen.js   # regenerate the SVG art
node tools/render_mobile_icons.js # home-screen icons
GOPROXY=direct GOSUMDB=off bash tools/build.sh   # Windows exe (cross-compiles from Linux; needs network for Go modules)
```
Shared mobile layer check (from the repo root): `node shared/daily-mobile/test_extras.js projects/daily-game/penguin-candy-chime`.

**URL switches:** `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`. For tests, `window.BCC.debug` exposes the game state (`drop()`, `spawnGold()`, `gotoLevel(i)`, `setBot(on, skill)`, `getState()`).

## Layout
- `game/`: the HTML5 game (classic scripts on `window.BCC`), original SVG art in `assets/default/`.
- `app/`: the Go + WebView2 Windows wrapper (port 47701, single instance).
- `tools/`: the art generators, icon rendering and `build.sh`.
- `docs/`: the design spec (`DESIGN.md`), `MECHANICS.md`, art contact sheets and QA reports.
- `tests/`: unit, e2e, visual and sim tests.
