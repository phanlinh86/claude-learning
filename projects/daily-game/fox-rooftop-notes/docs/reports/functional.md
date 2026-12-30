# Functional QA — Juni's Rooftop Serenade (2026-12-30)

Report-only. No game code was changed. Suite: `node tests/e2e/functional.js` (rewritten from the panda-oasis-magnet fork: the magnet checks were replaced by Hoot the owl, the seasons and the new names). Screenshots are in `tests/out/functional/`.

## Totals
| Suite | Result |
|---|---|
| `tests/e2e/functional.js` (full, 3 full runs, same result each time) | **531 PASS / 4 FAIL**. All 4 failures come from 2 real bugs; none are flaky |
| `node shared/daily-mobile/test_extras.js projects/daily-game/fox-rooftop-notes` | 28 PASS / 0 FAIL (EXTRAS PASSED) |
| `node tests/unit/run.js` (sanity) | 42 PASS / 0 FAIL |

What the suite covers:
- **Boot.** No leftover magnet, panda or oasis words; four seasons; zero console errors.
- **Every menu.** Title, How to Play, Settings, Change Pictures, Pause, Game over. Each one opens, goes back, and closes with Esc and P.
- **Input:**
  - Mouse hold, drag, release and the right button.
  - Touch with CDP touch events: a 2nd finger tapping Pause, no ghost clicks.
  - Arrows, WASD and diagonals; Esc, P and M.
  - Window blur and visibilitychange.
- **Scoring:** a note is worth 10 + 2·min(10, combo).
- **Hoot:**
  - She comes at combo 5, never at combos 6–9, and comes back at 15 after her rest.
  - She enters from above the top edge and reaches 'help' within 1.4 s.
  - She leaves notes that are near Juni alone, and fetches far ones within her speed and acceleration limits.
  - Her catches score like Juni's and keep the combo (+1).
  - Juni can still take a note Hoot has claimed.
  - A pinch ends the combo but not her visit.
  - When her time is up she leaves ('time'), then rests for 10 s (cooldown).
  - If combo 5 lands on the last note of a season, she waits for the next season's Go.
  - She keeps helping across a season change. At game over she leaves ('over'). reset() clears her.
  - She helps 15 s on Easy and 12 s on Hard.
  - HUD: the feather dots fill, she has a draining bar, then the dots come back; her catches pop "+N Hoot!".
- **Cocoa** gives a heart back, never above the maximum, and Hoot ignores it.
- **Seasons.** The banner and ribbon names for all four seasons, the calendar flip frames, the ambience for each season, and the year loop.
- **Pause rules.** Pausing during the flip freezes it. Esc, blur and pause() do nothing on the death frame or during the nap.
- **Settings persistence** with `frn:` keys, including volume.
- **Test flags.** `?mute=1` and `?diff=hard` are never saved. The best score is never saved for runs with bot, speed, level or diff flags, or after `debug.setSpeed`.
- **Best score.** Kept per difficulty, and saved under the difficulty the run started with. Reset needs two taps. A corrupted saved value shows 0.
- **Change Pictures** via the file chooser and `setInputFiles`:
  - a transparent PNG, a JPEG photo and a 4000×3000 JPEG (downscaled to ≤1600 px);
  - bad files (text, a broken PNG, 0 bytes) show a friendly message;
  - the shape toggle, surviving a reload, drawing in game across the season flip, Reset and Reset all.
- **Score Card.**
- **Layout** at 1280×720, 844×390, 390×844, 1024×768 and 1366×1024, with DPR 2–3, hasTouch/isMobile and simulated safe areas:
  - HUD, arena and panels stay on screen; nothing overlaps (including the combo badge vs the Hoot meter);
  - the rotate prompt appears only during play on an upright phone, stays away once dismissed, and hides when the phone turns sideways;
  - rotating re-fits the canvas.
- **Focus and double triggers.** Space/Enter on a focused HUD mute button, the Resume button, Play, the secondary buttons, Done, Play Again, Menu and the Score Card. The 0.7 s restart lock.
- **Long bot runs** at speed 16:
  - Normal, skill 1, 60 s: 16 seasons, 25 Hoot visits.
  - Hard, skill 0.15, autorestart: 13 games.
  - Checked during the runs: no frozen world, every intro, clear, nap and Hoot 'leave' ends, no NaN positions, bounded particles, caches, entities and heap, no console errors, no best score written.

## Issues

### P2-1 — Hoot catches notes from about 55 px above them (the swoop never happens)
- **What:** MECHANICS §5 / DESIGN §5 say Hoot "swoops down to ≈18 px over the last ~80 px" to catch a note. In practice her height at the catch is **z ≈ 54 px (median), max 62 px**, while the note hovers at 6–9 px. On screen she grabs a note that is about 50 px below her feet, so the catch does not look physical.
- **Measured:**
  - rules test: her z at the catch = 60.6 px;
  - bot runs: Hoot's height above the note at the catch, median 53.9 px over 105 catches on Normal and 53.4 px over 46 catches on Hard.
- **Repro:** `node tests/e2e/functional.js --only=rules`, check "hoot: she swoops down low…". Or bring Hoot in with combo 5, put a note more than 200 px from Juni, and log `hoot.z` when the `note {helper:true}` event fires.
- **Cause:**
  - `game/js/world.js:1033`: the swoop target `zT` only starts to drop 80 px out (`hootSwoopR`), on a smoothstep.
  - `game/js/world.js:1049-1053`: the height spring (ω = `hootZW` 7, |vz| ≤ 140) lags far behind. She covers the last 80 px in about 0.45 s.
  - `game/js/world.js:1071`: the catch checks only the ground distance (< 24 px) and `note.z < 60`. **Hoot's own height is never checked.**
- **Fix (two parts):**
  1. Gate the catch on her height. In `world.js:1071` add `&& H.z - n.z < 26` (or a new `CONFIG.hootReachZ: 26`). Her arrive profile already slows her to 0 over the note, so she settles down onto it. `hootGiveUp` (4 s) still stops any orbiting.
  2. Start the swoop earlier and make it quicker: `hootSwoopR: 140` and `hootZW: 12` in `world.js` CONFIG (around lines 128 and 130). A sim with 6 seeds and the skill-1 bot on Normal (a test-side config only) gave a median gap at the catch of **29.6 px (p90 35)**, with the same number of catches (110 vs 110). With the gate from part 1, the gap will be ≤ 26 px.

  Then re-run `tests/unit/run.js` (Hoot timing tests) and `tests/sim/playtest.js` (Hoot's share of the notes may drop a little).

### P2-2 — On an upright phone, all banners and ribbons are drawn ×1.42, shifted down, and land on Juni
- **What:** On iPhone portrait (390×844, HUD scale k = 1.42), "Hoot is here!", "<Season> · <Place>", "Go!", "<Season> is done!" and "Nap time!" are all drawn 1.42× bigger and about 269 logical px lower than intended. The ribbon that should sit near the top of the roof (y 127) lands at the bottom of the arena, right on top of Juni at her spawn point. See `tests/out/functional/layout_iphone_port_390x844_game.png`: only Juni's tail shows behind "Hoot is here!".
- **More effects:**
  - the "fade to 35 % while Juni is under it" rule (`side()`, `render.js:793-797`) uses the unscaled y, so it does not fire;
  - `_napBeside()` (`render.js:362`) is drawn in the scaled space as well.
- **Repro:** `node tests/e2e/functional.js --only=layout`, check "iphone_port_390x844: banners … are drawn unscaled". The transform at `_banners` is scale 1.42 with dy +269, when it should be 1 / 0 / 0.
- **Cause:** `game/js/render.js:690`. `_hud()` applies `g.translate/scale(L.k)` for the upright HUD and never undoes it. `draw()` (`render.js:359-362`) then calls `_banners()` and `_napBeside()` in that scaled transform.
- **Fix:** In `draw()`, wrap the HUD: `if (mode !== 'title' && w) { g.save(); this._hud(w); g.restore(); g.globalAlpha = 1; }`. Or reset the transform again after `_hud`: `g.setTransform(p, 0, 0, p, this.ox * p, this.oy * p);`. The landscape, iPad and desktop layouts are not affected (k = 1).

### P3-1 — Settings shows the saved difficulty while a `?diff=` test flag is in force (info)
With `?diff=hard`, the run plays on Hard, but Settings → Difficulty highlights the saved value ("Easy"). This is a developer flag only, and nothing is saved wrongly (the test checks that). If you want it tidy: in `ui.js` `syncSettings()`, highlight `this.game.difficulty()` and disable the segment while `game.urlDiff` is set.

### `app/main.go` review (Go + WebView2 wrapper): no functional bugs found
- **Store:**
  - the key regex lets every key the game uses through (`settings`, `best_*`, `img_*`, `shape_*`, `volume`);
  - writes are atomic (tmp file + rename; on Windows, rename replaces the existing file);
  - there is a 12 MB cap per value (custom pictures are ≤ about 1.5 MB);
  - `All()` skips `.tmp` files and invalid names.
- **Single instance:** a mutex plus FindWindow on the same title as `document.title`; it only un-minimizes the old window.
- **Ports:** 50113/50123/50133/50143, then any free port, so saved browser data keeps a stable origin. If the WebView2 runtime is missing, the game opens in the browser instead.
- **Small nits (no action needed):**
  - the `http.Serve` error is ignored;
  - `frnFullscreen` returns `on` before the dispatched change has happened (the JS only uses it to fire and forget);
  - when the app is in full screen, Esc pauses but does not leave full screen (F11 or the Settings toggle does). That is consistent with the browser build.

## Notes for the lead
- Changing the Hoot constants (P2-1) affects `tests/unit/run.js` timing expectations and the sim numbers in MECHANICS.md ("Hoot notes" share). Re-run both.
- After the fixes, `node tests/e2e/functional.js` should pass all 535 checks. The two bot-run Hoot gap checks (median ≤ 30 px) and the rules swoop check (z ≤ 35 px at the catch) are the acceptance tests for P2-1. The portrait banner-transform check is the acceptance test for P2-2.

## Fixes applied (lead, 2026-12-30)
- **P2-1 fixed:** Hoot only catches when she is within `hootCatchDZ` 26 px above the note; `hootSwoopR` 80 → 140, `hootZW` 7 → 12; the swoop height is latched (only goes down per target). Unit test "swoop is one smooth dip" now allows 2 vz reversals (a climb out of the last catch, then the dip).
- **P2-2 fixed:** `render.js` wraps `_hud()` in `save()/restore()`, so banners and the nap are no longer scaled on an upright iPhone.
- **P3-1 deferred** (developer flag only, nothing saved wrongly).
- Re-run: functional 535/535, unit 42/42, smoke pass, extras pass.
