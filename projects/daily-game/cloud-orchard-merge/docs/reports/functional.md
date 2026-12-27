# Functional QA — Drizzle's Deep Orchard (2026-12-27)

Suite: `tests/e2e/functional.js` (Playwright, `chromium.launch()` with no options, game served by `tests/e2e/serve.js`).
Run it with `node tests/e2e/functional.js`, or add `--quick` to cut the bot soak from 60 s to 15 s. It uses the `DDO.debug` hooks to set up boards and real mouse, keyboard and touch input (taps, plus a CDP touch slide) to play.

## Summary
| | count |
|---|---|
| checks | 274 |
| **passed** | **269** |
| **failed** | **5** (all real issues, left failing on purpose) |
| `node shared/daily-mobile/test_extras.js projects/daily-game/cloud-orchard-merge` | **EXTRAS PASSED**, exit 0 (volume, audio chain, Score Card, Play Again, card fits at iPhone/iPad sizes, zero console errors) |
| 60 s bot soak at `?speed=16&bot=1&autorestart=1` (Normal) | 2 games (scores 63 475 and 55 990, reached levels 9 and 7), all 4 zones, max 70 weather particles, max 7 fx, 0 errors, no best score saved |

What passed, by area:
- **Boot and menus:** zero console errors and no failed requests in every context. Title, How to Play, Settings, Change Pictures all open and close with their buttons and with Esc. In Settings, sound, music, difficulty, full screen and Reset best work (Reset best needs two taps and clears every difficulty). Settings opened from Pause goes back to Pause (Done and Esc).
- **Pause and restart:** the pause button, Esc and P pause and resume, and the world is frozen while paused. Restart starts a fresh world. Main Menu works. Window blur and a hidden tab both auto-pause.
- **Game over:** the game-over screen shows. Enter and Play Again are ignored inside the 0.7 s lock and restart exactly once after it.
- **Planting:** click or tap on an empty square plants. A click or tap on a filled square, or beside the board, does nothing. Arrows and WASD move the cursor and clamp at the edges; Space and Enter plant. Holding Space (key repeat) plants once. Clicking or tapping the HUD buttons never plants. A second click during a drop is ignored, and a double tap on a square plants once. On touch, a slide shows the hover and lifting plants under the finger. Hover lights the square, `previewMerge` returns the 3-piece group, and Drizzle glides over the column.
- **Rules:** 3 seeds in a row, or in an L, merge at the planted square (neighbours hop in), and 2 do not. Seed → sprout → sapling → tree cascades (chain 3); the tree harvests 5 apples and empties its square. Combo 3 gives ×2, and the new flower gives a rainbow. A rainbow picks the highest tier that merges. Pebbles make a crystal that pops for 150 + 45 points. After dry 1, 2, the 3rd dry planting wilts (combo −3, ×2 → ×1), and a merge resets dry. Re-opening an already-earned flower gives no second rainbow.
- **Zones:** basket full → clear → no planting during the celebration → dig → zone 1 with a fresh board and the new scene.
- **Mo and game over:** Mo rescues on Easy (≤ 5 squares) and comes back each zone. Normal gets 1 rescue per game. Hard has no Mo and ends in game over.
- **Persistence:** settings survive a reload. Every key starts with `ddo:`. `?mute=1` and `?diff=` are never saved. M with `?mute=1` unmutes only for the session. The best score is kept per difficulty, a lower score doesn't overwrite it, and the NEW! badge shows. Neither `?bot=1` nor `setBot(true)` mid-run ever writes a best.
- **Change Pictures:**
  - A cut-out keeps "Whole picture"; a photo becomes a round sticker; the shape buttons work.
  - A `.txt` file shows "Please choose a picture file…" and saves nothing.
  - A 4000×3000 picture is cut down to ≤ 1600 px as a background and ≤ 512 px as a character.
  - Reset on one card and Reset all both work.
  - A custom hero (green pixels where Drizzle is) and a custom background render in the game and survive a reload.
- **Layout** at 7 sizes (1280×720, 1920×1080, 1024×768 DPR 2 touch, 844×390 DPR 3 touch, 390×844 DPR 3 touch, 1366×1024 DPR 2 touch, 768×1024 DPR 2 touch):
  - The board is inside the canvas and the canvas is inside the window.
  - A 6-digit score pill and the pause/sound buttons don't overlap the board, Drizzle or each other.
  - Basket, next, Mo, zone name, vine and ×N stay inside the canvas, off the board and out from under the HUD buttons.
  - Tapping or clicking each corner cell plants exactly that cell.
  - The Pause, Settings, Pictures, How to Play and Game over panels fit the screen.
- **Focus:** Space on the focused Play, Resume or Play Again button triggers exactly once. Space after clicking the sound button plants once and doesn't toggle the sound again. A double tap on Pause stays paused.
- **app/main.go:** binds exactly the 5 bridges the game calls. Loopback only. Ports 50027/50037/50047/50057 are used by no other daily game, with any free port as the fallback. Title, data folder and mutex belong to this game. Keys are checked before touching the disk, and writes are atomic. Every key the game wrote (16) passes the Go key rule.

## Issues

### P2-1 — Double click / double tap on Play plants a stray seed on the board (FAILING ×3)
Failing checks: `double click on Play: one start, nothing planted`, `phone landscape: double tap on Play…`, `iPad: double tap on Play…` (phone portrait passes only because the Play button isn't over the board there).
- **Repro:** title screen at 1280×720 → double-click **Play** (or double-tap it on an 844×390 phone or a 1024×768 iPad). The game starts and a piece is planted right away under the button (`stats.drops` = 1).
- **Cause:** `game/js/main.js:227-236`. The first click starts the game and hides `#scrTitle`. The second click's `pointerdown` then lands on the canvas: the mouse path plants straight away (line 235), and the touch path plants on lift (`up`, lines 244-251). Small children double-tap buttons all the time, so the first planting of the game goes where the child didn't choose.
- **Fix:** add a short input guard after any screen change. In `startGame()` (main.js:105) and `resume()` (main.js:123) set `this.inputAt = performance.now() + 350;`. Then in the `pointerdown` handler, right after `if (!this.playerCanAct() || e.button === 2) return;`, add `if (performance.now() < (this.inputAt || 0)) return;`. The `up` handler needs no change, because no drag starts during the guard.

### P3-1 — iPad portrait: the combo vine sits on Drizzle's head (FAILING)
Failing check: `iPad portrait 768×1024: vine / ×N / panels clear of Drizzle (portrait)`. The vine spans y 292…340 (logical) while Drizzle's body starts at y 317. With Drizzle over column 5, the last flower bud touches her head and the ×N badge is just above her (see `tests/out/functional_layout_iPad_portrait_768_1024.png`).
- **Cause:** `game/js/render.js:137`. `vy = Math.max(L.basket.y + bs*0.36 + 80, Math.min(dTop - 40, …))`: on a short portrait area (768×1024 → 720×960 logical), the basket's bottom + 80 is lower than `dTop - 40`, and the `max` pushes the vine down into Drizzle's lane. Phone portrait (390×844) is fine.
- **Fix:** keep the vine above Drizzle and shrink the basket to fit. Before line 134, work out the room: `const room = dTop - 40 - (L.zone.y + 40) - 80;`. Then use `bs = clamp(Math.min(span*0.36, room / 0.86), 80, 180)`, and change line 137 to `vy = Math.min(dTop - 40, Math.max(L.basket.y + bs*0.36 + 80, …))`, so `dTop - 40` always wins.

### P3-2 — Project `CLAUDE.md` describes the previous game (FAILING)
Failing check: `project CLAUDE.md documents this game and its ports (50027)`.
- `CLAUDE.md` still describes "a family-friendly brick-breaker on friendly pirate islands" with Pip the hedgehog, wind, coins and the compass. It says "v1.0, built 2026-12-26" and gives ports 50013/50023/50033/50043. `app/main.go:222` really uses 50027/50037/50047/50057. Its Stack and Rules sections (wind sign, `gem`/`magnet`/`paddle` names, "sunny friendly pirate islands") don't apply to this game. Only the title line was changed.
- **Fix:** rewrite `CLAUDE.md` for Drizzle's Deep Orchard: the 6×5 grid with u units and y up, the merge rules, the ports above, and the `ddo:` storage rule. Keep the shared rules (storage prefix, test flags never saved, tests use `chromium.launch()`).

### P3-3 — Zone banner says "Tap a square" on desktop (not tested automatically)
`game/js/render.js:19`: the Sunny Orchard banner hint is the fixed text `'Tap a square · 3 the same grow up'`. With a mouse it should say "Click", as the in-board hint already does (render.js:823 checks `isTouch`). **Fix:** in `drawBanner` (render.js:836), replace `Tap` with `Click` when `!DDO.Game.isTouch`, or make the hint `{ touch, mouse }`.

### P3-4 — Change Pictures: 3 of the 4 background cards never show "★ Your picture" (not tested automatically)
`game/css/style.css:151-153` (repeated at 365-369) is CSS left over from the 7-slot game (the comment says "Cogsy, the ball, the firefly"). `.slot:nth-child(n+4) .tag{display:none}` hides the tag on Burrow, Cellar and Grotto but not on Sunny Orchard (the 3rd card). The second row also uses only 9 of 12 grid columns, which leaves a gap. **Fix:** for 6 slots, use `.slot:nth-child(-n+2){grid-column:span 6}` and `.slot:nth-child(n+3){grid-column:span 3}` (2 characters on row 1, 4 backgrounds on row 2), and delete the `.tag{display:none}` rule, or hide the tag on all four background cards.

### Notes (no change needed)
- The How to Play panel at 1280×720 scrolls by about 22 px (scrollHeight 714 vs 692), but the "OK, let's play!" button is fully visible.
- Panels open with a `pop` animation that overshoots the screen edge for about 0.3 s. That's cosmetic, and the layout checks wait 550 ms for it.
- In the bot soak, the skill-1 bot on Normal plays very long games (level 9 in about 8 game-minutes). The suite forces one full board halfway through so autorestart is always tested. Balance is the playtester's call.
- `app/main.go` review found no bugs. Minor: two near-duplicate comments at lines 218-220. `ddFullscreen` returns `on` before the window really changes, which is harmless.
- The CSS still carries a "night-city theme" block from an earlier game (`style.css:371+`). It works, but the visual QA should judge the colours.
