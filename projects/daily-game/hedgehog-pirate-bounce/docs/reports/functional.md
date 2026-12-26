# Pip's Windy Treasure: functional QA report (2026-12-26)

Tester: functional QA agent. Report-only pass: the only files changed are `tests/e2e/functional.js` and this report. Nothing in `game/` or `app/` was edited.

## Totals

| Suite | Command | Result |
|---|---|---|
| Unit | `node tests/unit/run.js` | **57/57 PASS** (3.2 s) |
| Smoke | `node tests/e2e/smoke.js` | **PASS** (exit 0) |
| Mobile extras | `node shared/daily-mobile/test_extras.js projects/daily-game/hedgehog-pirate-bounce` (from the repo root) | **EXTRAS PASSED**: volume, Score Card on iPhone/iPad in both orientations, zero console errors |
| Functional | `node tests/e2e/functional.js` | **391/393 PASS, 2 FAIL** (exit 1). 25 sections. Both failures are the same real bug (P2-1 below) |

There were no console errors and no page errors in any browser section.
Soak (skill 0.8, speed 16, 30 s real time): 483 s of game time. The bot reached level 9 (round 3) with score 8175 and never lost a game. Peaks: 75 particles (cap 90), 42 fx, ball speed 10.6 u/s (`V_MAX` 26). The ball, score and hearts stayed valid the whole time. No best score was saved, and the bot caught coins and used compasses.

## Changes to the test suite
- **Gravity checks removed:** `ZONE_G`, `GRAV_EASE`, the `gravity` event, `gLabel`/`G_WORD` and "Floaty gravity!". New checks confirm they are gone: no `ZONE_G`, `GRAV_EASE` or `G_WORD`, no `gravity` events, and no `gLabel` in `getState()`.
- **Three new wind sections, using `PWT.debug`:**
  - **Constants and start events:**
    - `ZONE_WIND` is sane: cliffs is the windiest, beach the gentlest, and every interval is longer than `WIND_WARN`.
    - `WIND_WARN` is 1.5 s and `WIND_EASE` is 1 s. `windK` goes up from Easy to Hard.
    - A reset emits exactly one `wind {start:true, zone 0}`, and the beach starts calm.
    - `getState` returns `windAx`, `windDir`, `windLabel` and `windNext`.
    - `setWind(±0.8, ±0.3, 0)` gives the exact `ax`, the sign as `dir`, the right label for the island scale, and `next` set to a full interval.
    - The wind clock stops while paused.
    - For levels 1–5 (round 2 included), `wind {start:true}` comes right after `levelUp` with the right zone. It is never calm, its strength is 0.5–1 × the island scale, and it eases in from the old wind.
  - **Warning and change:**
    - `windWarn {ax, dir, label, in:1.5, zone}` fires, `wind.pending` holds the announced wind, and Gusty appears with the new direction.
    - The HUD shows "Wind coming!" or "Calm soon" during the warning.
    - The change comes exactly 1.5 s of game time after the warning, it matches what was announced, and `pending` is cleared.
    - The new wind eases in: it is between the old and new values after 0.5 s and reaches the new value after 1 s.
    - Gusty is drawn and puffs.
    - The HUD word is Calm, Breeze or Gust!.
    - The flag hangs limp (`flag_calm`) in a calm, blows right in +0.8 and is mirrored in −0.8, and both flap frames are drawn.
    - `drawFlag`, `drawGusty` and `drawHud` never throw over 5 forced changes.
    - The Jungle Cove banner says "Breezy!".
  - **Aim arc and drift:**
    - The `previewArc()` endpoints for `setWind(+0.8)` and `setWind(−0.8)` differ, and +0.8 ends further right.
    - A straight-up preview leans with the wind and is straight in a calm. With no crates, a 1.6 s preview leans by exactly ax·t²/2 = 1.02 u.
    - Coins drift downwind: `vx` ≈ K·ax/k ≈ 0.88 u/s and has the sign of the wind.
    - Weather gets `windAx`, and the field drift and the mean particle wind speed follow the sign. The drift is 40 px/s per 0.1 u/s².
  - The real serve on Windy Cliffs in a ±0.8 wind follows the wind-bent preview within 0.1 u.
  - A held release in a 0.5 wind follows the preview within 0.1 u.
  - Every preview and serve test now sets the wind with `setWind`, so a random change can't make them flaky.
- **Player-facing text scan (new):** the test looks for the old words (Cogsy, firefly, lantern, gravity, farm, orchard, meadow, pumpkin, trot, glow-ball, hay-net…). It checks `index.html` (outside script, style and comments), the manifest, and the string literals in `game/js/*.js` with comments removed. It also checks the text shown on the game over, How to Play and title screens.
- **Go wrapper review updated:**
  - The bridge regex is now `pw*` (the old `cf*` from the fork matched nothing, so that check always passed).
  - The game must call exactly the 5 bridge functions.
  - The ports must be 50013, 50023, 50033 and 50043 in that order, then any free port.
  - The window title, data folder and single-instance name must be the new game.
- **Fork leftovers:**
  - The slot map is now `bg_beach`, `bg_jungle`, `bg_cliffs` and `bg_frost`.
  - Check names now say Pip, ball, coin, compass, rope-net, sail transition, Palm Beach and Jungle Cove.
  - The game time is now stamped on every event (`World.prototype._emit` spy), so the 1.5 s warning can be timed.
- **Test bug fixed:** the "← and → held together" check failed on some runs. The previous `KeyD` run can leave Easy's wide sail at the right wall, so "releasing ← moves right" had no room to move. The check now starts from x = 8.

All of these areas were checked and pass: boot, every menu (title, How to Play, Settings, Change Pictures, Pause, Game Over), mouse, touch (tap, slide, two fingers, compass aim), keyboard, Space/Enter on focused buttons, the restart lock, the scoring rules, the island change, pause, auto-pause on blur and on a hidden page, settings persistence (`?mute=1` and `?diff=` are never saved), best score per difficulty (bot runs never save), Change Pictures (good PNG/JPEG, text file, broken PNG, 4000×3000 images, a full storage, reset one, reset all, every island background drawn), and layout at 1280×720, 1920×1080, 1024×768, 1366×1024, 768×1024, 844×390 (DPR 3), 390×844 (DPR 3) and 2732×2048. The HUD buttons never trigger gameplay, and the HUD pills plus the wind gauge stay clear of Pause and Mute in every island.

`app/main.go`: binds exactly `pwStoreAll/pwStoreSet/pwStoreDel/pwFullscreen/pwQuit`, which matches what `game/js` calls. It uses ports 50013 → 50023 → 50033 → 50043 → any free port, on loopback only. Keys are checked against `^[a-zA-Z0-9_\-]{1,64}$` before Set and Del (every key the game wrote passes). The title "Pip's Windy Treasure", `%APPDATA%\PipsWindyTreasure` and the single-instance mutex name are correct. No problems found.

## Issues

### P2-1: the game over screen still talks about the farm game ("Clear the Apple Orchard for a medal")
- **Repro:** Play, then lose all hearts before clearing Palm Beach. The medal line under the score says "Clear the Apple Orchard for a medal". The same text goes on the Score Card image (`extras.js` draws `medalName`).
- **Where:** `game/js/ui.js:129`
- **Fix:** use the first island's name instead of a fixed string, so the text can't drift again:
  ```js
  $('medalName').textContent = m === 'none' ? 'Clear ' + PWT.Renderer.ZONE_INFO[0].name + ' for a medal' : …
  ```
  (that gives "Clear Palm Beach for a medal"). Tests: `functional.js` "no farm-game words…" and "game over / how to play / title text…" (the only 2 failures).

### P3-1: CLAUDE.md still describes the farm game
- `CLAUDE.md:4-20` still describes the farm game. The Goal and Status mention Cogsy, the glow-ball, fireflies, the lantern, per-biome gravity and "Apple Orchard 1 g …", with test counts from 12-11. The Stack mentions `ZONE_G[biome]`, "Cogsy's art" and the "trot". The Rules mention "a cosy farm".
- Players never see this, but the next agent reads it first and will be misled.
- **Fix:** rewrite Goal, Status and Stack for Pip, the Breezy Isles and the wind (DESIGN §5). The "trot" is now a sail transition.

### P3-2: DESIGN.md gives the wrong Easy wind factor
- `docs/DESIGN.md:105` says "easy 0.6", but the code (`world.js:135`, `windK: 0.5`) and `docs/MECHANICS.md:32` say 0.5, and MECHANICS explains why.
- **Fix:** change DESIGN to 0.5 and link to MECHANICS §1.

### P3-3: code comments still use the farm names
- Players never see these:
  - `game/js/main.js:239` "moves Cogsy"
  - `main.js:299` "the trot"
  - `render.js:420` "hay-net"
  - `render.js:545` "this biome's gravity"
  - `game/css/style.css:315,365,407` firefly and Cogsy
- **Fix:** reword them when someone is next in those files.

### Note for the playtester (not a bug)
At skill 0.8 on Easy the bot never lost a game in 483 s of game time. It reached round 3. The wind may be too gentle on Easy to change how the game goes, or the bot's wind prediction may simply be very good. The playtest report should check this with a lower skill.
