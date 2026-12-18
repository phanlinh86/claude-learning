# Fen's Kite Kingdom: Functional QA report (2026-12-18)

QA was report-only for game code: nothing in `game/`, `tools/` or `app/` was changed. Only `tests/e2e/functional.js` and `tests/e2e/mobile.js` were updated for the new game, plus this report.

## Results

| Suite | Command | Result |
|---|---|---|
| Unit | `node tests/unit/run.js` | **27 passed, 0 failed** (19 s) |
| Smoke | `node tests/e2e/smoke.js` | **pass** (no console errors; bot 130 points, level 3) |
| Shared extras | `node ../../../shared/daily-mobile/test_extras.js .` | **EXTRAS PASSED** (29 PASS: volume slider, Score Card, 4 device sizes) |
| Functional e2e | `node tests/e2e/functional.js` (full, 60 s long run) | **436 passed, 3 failed** |
| Mobile e2e | `node tests/e2e/mobile.js` (full: 180 s 16× run + 40 s loudness) | **120 passed, 1 failed** |

All 4 failures come from 2 real game issues (P2-1 and P2-2 below). They are not test-assumption failures.

Some figures from the runs:
- **Long bot run, 16×, 180 s, iPhone landscape:** reached level 67, about 2900 s of game time, with 0 runtime errors.
  - Particles peaked at 76 and fx at 23.
  - Gust events: 380 `gustwarn` and 370 `gust`. Every gust was announced.
- **Functional long run, 60 s:** 130 warnings and 124 gusts.
  - No gust ever came without its warning first.
  - Fen and the gems never left the arena.
- **Loudness:** RMS −24.1 dBFS, peak −4.7 dBFS, no clipping.

## What the updated suites cover

**functional.js** (`--only=boot,keyboard,mouse,touch,ghost,scoring,wind,pause,settings,custom,layout,focus,flags,long`, `--quick`):
- **Removed features stay removed.**
  - `FK.debug.gustNow` exists; `goldNow` and `setColor` are gone.
  - No colour, boop or gold keys are left in CONFIG or any difficulty.
  - 30 s of play never emits gold, wrong or colour events.
  - The UI wording says Hop, Fen, gems, kite tail and Breezy, with no Dive, Kiko, lagoon or colour wording.
- **Wind twist, for each of the 4 planets:**
  - 2–4 gusts in 24 s.
  - Every `gust` is preceded by a `gustwarn` with the same direction and strength, about 1.5 s earlier.
  - Successive gusts turn by at least 60°.
  - Gust strength stays within windMin..1 × the planet's base, and the wind eases instead of snapping (Δ per step stays inside the analytic bound).
  - Fen never leaves the arena.
  - Breezy and the windsocks are drawn without errors.
  - The planet's own particles show up.
  - Base strengths rise from Moon to Neptune and stay ≤ 25 % of Fen's speed.
- **Twist end to end** (`gustNow(π)`):
  - A warning starts at once, with windNext pointing left.
  - The HUD badge blinks a yellow arrow at 180°.
  - Breezy switches to `breezy_blow` and turns left.
  - A "Whoosh!" pill appears with an arrow, and the `gustwarn` sound plays.
  - The gust lands 1.5 s later and the target becomes the announced wind. The wind eases (not snaps), Breezy puffs smoke and wind lines, and the `gust` sound plays.
  - After the gust, the badge shows the current wind in white.
- **Gust clock:**
  - No gusts during "ready".
  - A pending warning is cancelled when the planet is cleared, and no gust fires during the celebration.
  - The clock is frozen while paused.
  - After the last heart, the wind eases to calm.
- **Kite tail and hop:**
  - The tail streams downwind (tip further out than the first gem) and stays ≤ flutterMax.
  - The kite string is drawn through every gem.
  - A real `action()` hop peaks at about jumpHeight, emits flip then land, and allows no second hop while recharging.
  - No bonk happens above airZ.
  - The hop recharges in flipRecharge, with a `flipready` event.
- **Scoring:**
  - 10 + 2 × tail, checked at tail lengths 0, 5 and 12 (34 points).
  - All 4 gem kinds can be caught.
  - Re-grab gives 5 points.
  - Clearing a planet gives hearts × 100 and +1 heart.
  - Planet changes go through all 4 planets and into lap 2 via `gotoLevel`.
  - Each new planet starts with a breeze, and its first gust comes 2–3 s after "go".
- **Already covered and still passing:**
  - Pause, blur and visibility handling.
  - Game Over stats (Gems, Wind changes, Longest kite tail, Planet).
  - Best score per difficulty.
  - Settings persistence under the `fck:` prefix.
  - Customisation with generated images through the file chooser: hero, gem, all 4 planet backgrounds, a non-image file, a corrupt PNG, a 4000×3000 image, reset one, reset all, reload.
  - Layout at 8 sizes and DPRs, with rotation.
  - Touch, ghost clicks, and the focus and double-trigger cases.
- **New `flags` test:** test URL flags are never written to storage, and a plain reload goes back to normal while keeping the chosen difficulty.
- **New icon check:** the PWA and home-screen icons must not be byte-identical to the scaffold's.

**mobile.js** (served over http, safe-area insets simulated): 844×390@3, 390×844@3, 1024×768@2 and 1366×1024@2, with touch and isMobile on.
- **Layout:** panels fit or scroll, and the HUD and wind badge sit inside the safe area, clear of the Hop button.
- **New:**
  - At every size, a gust warning leads to a gust without errors.
  - Breezy must be drawn blowing.
  - In the long run, every gust must be announced and gusts must keep coming.
- **Unchanged:** HUD taps, restart lock, real `setInputFiles` uploads (6000×4000 image, corrupt file, text file), storage, the long 16× run and loudness.

## Issues

### P2-1: Breezy is never drawn in portrait (iPhone and iPad), so the twist's main warning cue is missing
- **Repro:** open the game at 390×844 (iPhone portrait) or 820×1180 (iPad portrait) and play. Then run `FK.debug.gustNow(0)`. Neither `breezy` nor `breezy_blow` is ever drawn; only the HUD badge blinks. Failing tests:
  - `mobile.js` "iPhone portrait 390x844@3: Breezy is drawn…"
  - `functional.js` "layout iPhone portrait…" and "layout iPad portrait… gust warning draws Breezy blowing".
- **Cause:** `game/js/render.js:272` reads `if (W > 700) out.push([... 'v' ...])`. A portrait arena is 504 px wide on a phone and 664 px on an iPad, so `_volc` stays `null`, and `drawBreezy` (`render.js:622`) returns early. `blow()` falls back to puffing from the badge.
  - DESIGN §6 says: "narrow screens: next to the wind badge, small".
  - REQUIREMENT says the child should *see Breezy turn and puff his cheeks*.
- **Fix:** when `W <= 700`, still create `_volc` at a small size next to the badge. For example, in `resize()` after `_measureHud()`: `this._volcSmall = true`, and in `drawBreezy` draw at `(this._badgeAt.x + bs*0.9, this._badgeAt.y + 4)` with `s ≈ 54`. Alternatively, put Breezy on the top bank at `ar.x0 + W*0.5` with `s*0.7` when there is room between the badge and the pause button. Make sure `blow()` uses the same spot.

### P2-2: Home-screen and PWA icons are still the otter game's
- **Repro:** "Add to Home Screen" on an iPhone shows Kiko the otter with the volcano and sea stars. The three icon files are byte-identical to the scaffold's:
  - `game/assets/icons/apple-touch-icon.png`
  - `game/assets/icons/icon-192.png`
  - `game/assets/icons/icon-512.png`

  They match `../otter-volcano-lagoon/game/assets/icons/`. Failing test: `functional.js` "icons: … regenerated for Fen".
- **Cause:** they are referenced by `game/index.html:13` (apple-touch-icon) and `game/manifest.webmanifest` (icons). The new `assets/default/icon.svg` was never rasterised into these PNGs.
- **Fix:** re-render `assets/default/icon.svg` to 180, 192 and 512 px PNGs (opaque background, no transparency for apple-touch). Use the same step the scaffold used, e.g. Playwright `page.setContent('<img src=icon.svg>')` plus a screenshot, or the build-game skill's icon step.

### P2-3: README.md and CLAUDE.md still describe the otter game
- **Repro:** read `README.md`.
  - Line 3 is the otter, flower-colour pitch.
  - Line 6 is the play link `…/otter-volcano-lagoon/game/`.
  - Lines 12–22 have controls and rules about Kiko, colours and boops.
  - Line 35 points `test_extras` at the otter folder.
  - Line 40 mentions `setColor(k)`.
- **Repro:** read `CLAUDE.md`.
  - Lines 1–9 say "daily game, 2026-12-02", give the otter goal and otter play link, and say "golden star switched off".
  - Line 15 lists the art as "Kiko, flower, stars, volcano" with `biomes/sunny|rain|wind|snow`.
- **Impact:** CLAUDE.md is the per-project instruction file for later agents, and the README is what the player and parent see. Both give the wrong link and wrong rules.
- **Fix:**
  - Rewrite both from REQUIREMENT.md and DESIGN.md: Fen, gems, kite tail, Breezy, wind in every planet, Hop, and the 4 planets.
  - Use the play link `…/projects/daily-game/fox-cloud-kite/game/`.
  - Use the hooks `gustNow(angle)`.
  - Use the test commands `node ../../../shared/daily-mobile/test_extras.js .` and `node tests/e2e/functional.js` / `mobile.js`.

### P3-1: main.js keeps colour and gold bookkeeping, and the gust count is stored as `colors`
- `game/js/main.js:8` and `:27`: `run` and `stats` still have `golds`, `wrongs` and `colors`.
- `:137` and `:143` copy them around.
- `:283` still picks the sound `'gold'` when `e.gold` is set.
- `:289` counts gusts as `this.run.colors++`, which `ui.js:118` shows as "Wind changes".
- **Behaviour:** correct (Game Over shows the number of wind changes), but misleading for the next integrator.
- **Fix:** rename `colors` to `gusts` in `newRun`, `gameOver` and `showGameOver`. Drop `golds` and `wrongs`. Make the note sound `A.play(e.regrab ? 'regrab' : 'note', …)`.

### P3-2: Stale asset streaming split in assets.js
- `game/js/assets.js:118`: `later = k => /^(rain|wind|snow)_/.test(k)` still uses the scaffold's level names.
- With `moon`, `mars`, `saturn` and `neptune`, nothing is deferred. All 4 planets' art blocks start-up, and `restDone` is set at once.
- **Impact:** functionally harmless (tests pass), but the title screen waits for all the planet SVGs on a slow mobile connection. The comment at `:115` is also stale.
- **Fix:** use `/^(mars|saturn|neptune)_/`.

### P3-3: Dead code from the otter and puffin scaffold
These are never reached in this game:
- **audio.js:** sound cases `gold` (`audio.js:168`), `goldspawn` (`:178`), `goldhide` (`:182`), `wrong` (`:196`), `color` (`:201`) and `recolor` (`:205`).
- **render.js:**
  - `goldFx` (`render.js:305`), `goldFlash` and `GOLD`.
  - `_hide` ("golden-star id").
  - `bubbles` (`:372`) and `makeCaustics` (`:32`).
  - `drawOtterFallback` (`:596`). This is the procedural fallback, so if the fox SVG ever fails to load the game draws a brown **otter**.
- **Comments:** the CSS comment "lagoon theme" (`style.css:281`) and `tools/build.sh:5` (otter path comment).
- **Fix:**
  - Delete the dead cases and helpers.
  - Change the fallback to a simple orange fox-on-cloud shape, or just the cloud.

### P3-4: app/go.mod module name is the otter game's
- `app/go.mod:1` has `module kikosvolcanolagoon`.
- **Fix:** `module fenskitekingdom`. Nothing imports the module path, so it is a one-line change.

The rest of `app/main.go` is clean:
- Title, message boxes, `%APPDATA%\FensKiteKingdom`, the WebView2 data path and the manifest name are all updated.
- Port 47652 is not used by any other daily game (checked all `*/app/main.go`).

### Note, not a bug: hop pressed while already touching the tail
If Hop is pressed on the exact step Fen is already overlapping a tail gem, the bonk still happens on take-off. z is about 1.4 px on the first sub-step, below `airZ` 6. This matches MECHANICS §2 (only z > airZ passes over), and the bot hops 0.32 s early, so this is design-consistent. It is mentioned in case the playtest wants a short grace window, for example ignoring bonks for 0.05 s after `action()`.

## Test assumptions corrected (not game bugs)
- **Old scaffold assertions removed:** the colour, boop and gold checks (`setColor`, `goldNow`, `w.color`, `colorLeft`, `matchOnField`, `_goldNext`, `hero.oops`, the colour badge with dots, the "New colour" call-out, recolour, the volcano sprite) were deleted.
- **Planet checks:** "wind only in Windy Cove" became "wind in every planet". Slot ids are now `bg_moon|mars|saturn|neptune`, and the card titles are Fen / Gem / planets.
- **Game Over stats regex:** now expects Gems, Wind changes, Longest kite tail, Planet.
- **`T.isolate()`:** now also freezes gusts and calms the wind, unless `{wind: true}` is passed, so the steering checks are not drifted. It also resets `_songRaw`.
- **`addTrail`:** now gives tail items `sx`/`sy`. Notes get `worth: 1`.
- **Tail-12 score check:** this first failed because 12 gems is more than the Moon's song of 10, so the planet was cleared and the 300 bonus was added. The test now raises `songTarget` for that check.
- **"Whoosh!" check:** this first read a stale call-out left over from an earlier planet loop, because the frozen renderer was never updated. The test now clears `R.texts`.
- **Hop test:** this first expected zero bonks during a hop that started while already touching the tail. It now asserts "no bonk above airZ" (see the note above).
- **Windsock direction:** in a portrait screenshot it looked like the sock might stream against the wind. This was checked directly: `drawSocks` mirrors the sock correctly (scale −0.86 for a left wind, +0.86 for a right wind), so this is not a bug.

Screenshots: `tests/out/functional/` (09w_planet_0..3, 09x_gust, 13_/14_/15_ layouts) and `tests/out/mobile/` (lay_*).
