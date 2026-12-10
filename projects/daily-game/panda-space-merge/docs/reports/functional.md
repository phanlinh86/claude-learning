# Functional QA — Bao's Comet Nursery (2026-12-10)

Suite: `tests/e2e/functional.js` (ported from the wind fork to the gravity twist). It prints PASS/FAIL per check, writes `tests/out/functional.json` and exits 1 on any failure; `--quick` = 15 s soak + layouts 960×540, 844×390, 390×844, 1024×768, 1366×1024.

## Totals
| Run | Result |
|---|---|
| `node tests/e2e/functional.js` (full, 60 s soak at ×16) | **252 / 254** (2 FAIL, both from the same P2 bug below) |
| `node tests/e2e/functional.js --quick` (run 3×) | **230 / 232** each time (same 2 FAIL) |
| `node tests/unit/run.js` | **31 / 31** |
| `node shared/daily-mobile/test_extras.js projects/daily-game/panda-space-merge` | **EXTRAS PASSED** (zero console errors) |
| `app/main.go` review | no code bugs found; the built exe is out of date (P1 below) |

Fix the P2 string and the suite should pass in full. The P1 is about the exe, which the browser suite does not test.

## What the suite covers now
- **Boot:** zero console, page or request errors; every DESIGN §6 hook including `setGravity`; `getState().grav` and `.g`; wind removed everywhere (`setWind`, `wind`, `windDrops`); zone keys, names and g values; egg names Stardust … Golden Sun; `gauge.svg` loads.
- **Menus:** title, How to Play, Settings, Change Pictures, Pause (and Settings opened from Pause), Game over, Play Again, Main Menu. Esc and Back work on each. Menu text is checked for names left over from the fork.
- **Inputs:** mouse hover, click and cooldown; HUD buttons never drop an egg; ← and → keys; Space, ↓ and Enter drop; holding Space drops only once; Esc and P pause; M mutes (the setting is saved). Touch: press, slide, release, tap Pause or Resume, and a second finger on Pause.
- **Rules (through `spawnEgg`):** merge (+3), chain combo (3 + 6 + 1), hatch (+100), different kinds never merge, danger, Beep rescues (Easy 2, Normal 1, Hard 0), then game over.
- **Gravity twist:**
  - Falling time follows g: 1 g 1.02 s, 0.6 g 1.32 s, 1.3 g 0.90 s, 0.45 g 1.53 s.
  - The guide (`predictDrop`) matches the live landing at every g, both in an empty pod and on a pile. Error is ≤ 0.063 u and 0 steps, and it also holds in the middle of a gravity shift.
  - A settled pile stays perfectly still at every g.
  - A shift to lighter gravity makes resting eggs hop and settle back. A shift to heavier gravity causes no hop. Setting the same g again sends no event.
  - Easy softens gravity by 25 %. The danger grace for floaty drops scales with 1/√g.
  - `gotoLevel` and a level-up from score both keep the eggs and start one gravity shift.
  - In real time, g eases to 0.6 in **1.41 s**, moving in one direction only. The "Meteor Drizzle" banner, the "Gravity shift! Floaty eggs!" note, the "0.6 g floaty" label and the needle angle (within 0.001 rad) are all correct.
- **Saving:** settings, M and best score per difficulty are kept under `psm:` keys. `?mute=1` and `?diff=` are never saved. Bot runs never save a best score. Reset needs two taps.
- **Change Pictures:** every slot (hero, egg, bg_sunny/meteor/breeze/comet) via `setInputFiles`. A text file renamed .png is rejected, a .txt is rejected, and a 4000×3000 image is shrunk (backgrounds to ≤ 1600 px, the hero to ≤ 512 px). Reset one slot and Reset all work, and pictures persist after a reload.
- **Layout (`hasTouch` + `isMobile`, DPR 2–3, simulated safe-area insets):** at 844×390, 390×844, 1024×768 and 1366×1024, plus 3 desktop sizes:
  - HUD buttons sit inside the safe area and are ≥ 44 px.
  - Pod and Bao are fully visible.
  - **The gravity gauge is inside the safe area and does not cover the HUD, the Next bubble or the pod.**
  - Every panel fits or scrolls.
  - A touch slide and drop works.
- **Soak** (`?speed=16&bot=1&autorestart=1`, 60 s):
  - 3 games, best level 5, max kind 8, 6 rescues.
  - Particles peak at exactly 160, the cap. Effects peak at 10.
  - No NaN values, no eggs escaping the pod, no stalls, no errors.
  - `grav.target` always matches the current zone's g.
- **Focus and double-trigger:**
  - Space on a focused Play button starts exactly one game.
  - Enter or Space on a focused Settings or Menu button does what that button does and never starts a game.
  - A restart within 0.7 s of game over is ignored, for both Enter and a click.
  - Space while the HUD sound button has focus drops an egg and does not toggle the sound again.
  - Space on the focused Resume button resumes and does not drop an egg.

## Issues

### P1-1: the Windows exe and `app/web` still contain the old wind/dragon fork
- **Where:** `dist/BaosCometNursery.exe` and `app/web/` (both built at 03:52). `game/` was edited after that (for example `render.js` at 04:12).
- **Evidence:**
  - `app/web/js/world.js` has 3× `setWind`.
  - `strings dist/BaosCometNursery.exe | grep -c "setWind\|windsock"` → 19.
  - `app/web/assets/default/` has `windsock.svg` and `levels/spring|summer|autumn|winter`, and no `gauge.svg`.
  - 8 of the 11 `js/` files differ from `game/js`.
- **Repro:** `diff -rq game app/web`.
- **Fix:** after the last change to `game/`, run `bash tools/build.sh`. It runs `rm -rf app/web && cp -r game app/web` and then rebuilds the exe. Then check:
  - `grep -c setWind app/web/js/world.js` → 0
  - `strings dist/BaosCometNursery.exe | grep -c "Sunny Moonbase"` → > 0

### P2-1: the game-over panel says "Fairy rescues" (a name from the fork)
- **Where:** `game/js/ui.js:131`
- **Repro:** finish a game on Easy or Normal after Beep has rescued at least once. The stats line reads "… · Fairy rescues: 2". The helper in this game is Beep the robot.
- **Fix:** in `ui.js:131`, change `` ` · Fairy rescues: <b>${info.rescues}</b>` `` to `` ` · Beep rescues: <b>${info.rescues}</b>` ``. This makes both `menus` FAILs pass.

### P3-1: on Easy, the gauge label shows odd numbers ("0.59 g floaty", "1.23 g heavy")
- **Where:** `game/js/render.js:376-379` (`gravLabel`) is called with `grav.target`. On Easy that is the softened value (0.7 / 1.225 / 0.5875).
- **Repro:** `?diff=easy`, then `PSM.debug.gotoLevel(3)`. The pill reads "0.59 g floaty", which is hard for a 6-year-old to read.
- **Fix:** round to one decimal in `gravLabel`: `const v = Math.round(gk * 10) / 10` (giving 0.7 / 1.2 / 0.6). Another option is to show the zone's nominal `LEVELS[zone].g` on the label.

### P3-2: the needle's scale differs from DESIGN §4
- **Where:** `game/js/render.js:384`. `tgt = clamp((g − 1) / 0.6, −1, 1) · 120°` uses ±0.6 g on both sides, so 1.3 g points at +60°. The DESIGN `gauge.svg` row says 0.4 g → −120° and 1.4 g → +120°, which would put 1.3 g at +90°. As it stands, heavy gravity reads only halfway toward the anvil icon.
- **Fix:** `const d = gr.g - 1, tgt = clamp(d >= 0 ? d / 0.4 : d / 0.6, -1, 1) * (2 * Math.PI / 3);`. If you make this change, update the needle-angle check in the suite to match. The `want` value in the rules section is currently the 0.6 g angle, which is the same under both formulas.

### P3-3: documentation and comments have drifted from the code
- `HOP_VY` is 2.5 in `game/js/world.js:96`, but 1.2 in `docs/DESIGN.md:79` and `docs/MECHANICS.md:38,72`. Measured hop at 1 → 0.45 g: 0.13 u. Update the docs, or the constant if 1.2 was intended.
- `CLAUDE.md` still describes the 11-25 dragon/wind game: Goal, Status, "Golden Dragon", and the rule "Wind pushes only eggs with `falling = true`". Rewrite it for the gravity twist; the rule should become "gravity acts only through gravParams()/integrateEgg()".
- Stale comments: `render.js:111` sets `_windHinted`, which is never used; `render.js:334` says "windsock"; `render.js:428/551/579/585` mention a fairy or a baby dragon; `ui.js:126` says "seasons". These are cosmetic.

### P3-4: Esc does not leave full screen in the exe (known, carried over from the fork)
- **Where:** `game/js/main.js:179-183`. The Escape branch never calls `setFullscreen(false)`. WebView2 has no browser chrome, so the exe stays borderless.
- **Fix:** at the top of the Escape branch, add `if (this.fullscreen && typeof window.ffFullscreen === 'function' && this.mode !== 'playing') { this.setFullscreen(false); PSM.UI.syncSettings(); }`. Alternatively, leave full screen on Esc from the title or pause screen.

### Notes (not bugs)
- **Float rounding:** at Comet Snow, `world._levelG()` returns 0.44999999999999996 (`world.js:225`). The label still rounds correctly, and the tests use a tolerance.
- **Crop at the bottom:** on 844×390 and 1024×768, the decorative pod base below y −0.3 u is cropped by the bottom inset. The playable frame is fully visible.
- **Guide and moving eggs:** `predictDrop` assumes the pile is not moving. If you drop while an egg is still rolling, the landing can differ by about 0.3 u. This is by design. The suite now lets the pile settle between guide checks.
- **`?level=N`:** starts at score 0 (for example level 2 at score 0). This only affects tests.

## `app/main.go` review
Nothing obviously wrong:
- The port fallback (49613/49623/49633/49643, then any free port) and the single-instance mutex with FindWindow are fine.
- Store keys match `^[a-zA-Z0-9_-]{1,64}$`. `PSM.Storage` sends keys without the `psm:` prefix (`settings`, `best_easy`, `img_hero`, `shape_egg`, `volume`), so they all pass. Writes are atomic (tmp file, then rename) and capped at 12 MB.
- Leaving full screen restores the saved WINDOWPLACEMENT. The fallback when WebView2 is missing opens the URL without `?app=1`, which is correct.

Minor points:
- Lines 214–216 repeat the same comment twice.
- The error from `go http.Serve(ln, mux)` is ignored.

The only real problem is the stale embedded `web/` folder (P1-1).

## Suite changes made (tests/ only)
- `HELPERS.fresh()` now uses `setGravity(1, true)`. Added `_h.dropLand(w, kind, x)`, which drops with vx = 0, steps until the egg's own `land` event, and returns the prediction next to the live landing.
- Removed every wind call and check (`setWind`, windsock, `_windStrength`). Added the gravity checks listed above. Renamed everything to the new names: zones, `bg_*` slots, eggs, Beep and pod.
- Layout: added the gauge-box checks (safe area, and no overlap with the HUD, Next bubble or pod). `--quick` now includes 1366×1024.
- Soak: added a check that the gravity target matches the zone.
- Fixed two flaky checks:
  - The iPad touch drop now waits up to 1.5 s for Bao to arrive before the drop fires.
  - The full soak now needs ≥ 1 finished game and > 200 drops instead of ≥ 2 games. A strong bot game reached level 12 with 4281 points and took most of the 60 s.
