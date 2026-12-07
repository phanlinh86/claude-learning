# Functional QA — Tansy's Dino Egg Dash (2026-12-07)

Report-only pass. The game code (`game/`) was not changed; only `tests/` was updated.

## Totals

| Suite | Result |
|---|---|
| `node tests/e2e/functional.js` (full) | **396 PASS, 0 FAIL, 5 WARN** (13 groups) |
| `node tests/e2e/functional.js --quick` | 370 PASS, 0 FAIL, 5 WARN (after the test-harness fix below; the first run had 2 flaky FAILs in `lifecycle`) |
| `node tests/e2e/mobile.js` | **209 PASS, 0 FAIL, 1 WARN** (7 devices + 2 simulated notches) |
| `node tests/e2e/mobile_qa.js` | **145 PASS, 0 FAIL, 3 WARN** |
| `node tests/unit/run.js` | **27/27** |
| `node shared/daily-mobile/test_extras.js projects/daily-game/fox-dino-run` | **EXTRAS PASSED** |
| `node tests/e2e/smoke.js` | no console errors |

**Issues: 0 × P1, 2 × P2, 6 × P3.** Gameplay, the day-to-night twist, input, menus, persistence and layout all work. The P2s are
leftovers from the fork in the README / CLAUDE.md and in the Windows wrapper.

### What the suites now cover (updated from the Otto fork)
- **boot**: title demo bot, Misty Dawn start values (light/vis/lantern, gk 1), no fork words in the DOM, asset table (`tod_0..3`,
  `log.svg`, `puffball.svg`, no `grav_*`/`blocks.svg`/`ball.svg`), noon/sunset/night art streams in later.
- **menus**: title, How to Play (lanes, eggs, jump, mist, night, lantern; no Otto/gravity/biome/acorn), Settings, Change Pictures
  (6 slots: Tansy, Egg, Misty Dawn, Sunny Noon, Golden Sunset, Starry Night), pause (Esc/P/HUD), pause→Settings→back, Restart,
  Main Menu, game over ("Sleepy time", stats, "Reached: Misty Dawn", Score Card button), Play Again, Menu.
- **input**: arrows/A/D/W/Space, auto-repeat, jump buffer, keys ignored while paused, mouse and touch (hasTouch/isMobile + CDP)
  taps by thirds, swipes, double swipe/tap, long hold, slow drag, right-click, HUD buttons never steer, second finger on Pause.
- **scoring**: eggs +10 (3 kinds), combo, missed/skipped rows, logs / rocks / puffballs, invulnerability, level change with heart and
  bonus, "Level N" banner, day 2 (bonus 400, goal × 1.1), game over, medals, Easy 5 hearts, Settings difficulty, bot level-up at ×12.
- **light** (new group, replaces `gravity`): DESIGN §5.1 table at progress 0 and 1 for all 4 levels; monotonic curves; lantern lit
  at progress 0.5 and full by about 0.68; fairness `vis ≥ speed·(react+0.45)+2` for every difficulty, day ≤ 4 and progress; live game
  per level (state, renderer/music zone, HUD "Level N · Misty/Clear/Dimming/Lantern", banner, `fade()` = 0 beyond vis, jump apex
  1.01 u / 0.66 s, no `gravity` events, night lantern pool and fireflies); dawn→noon blend without jumps; exactly one
  `lantern {on:true}` at sunset 0.5 with "Lantern on!" text and sound; next day gives `lantern {on:false}` and eases up from night;
  `gotoLevel(3)` snaps on; **bot ×16 runs a full natural day (levelUp 1,2,3,0; lantern on→off; 0 bumps) in 17 s.**
- **best / lifecycle / focus / settings / storage**: best per difficulty (`tdd:best_*`), NEW!, Reset (needs 2 taps), blur and
  visibilitychange auto-pause, no pause on the death frame, 0.7 s restart lock, Space/Enter on focused buttons (Play, Resume,
  Restart, Settings, difficulty, toggles, Score Card modal), settings + volume persistence (`tdd:settings`, `tdd:volume`), **Volume
  slider** (input + track click), corrupt storage, `?mute=1` / `?diff=` never saved, native store contract.
- **pictures**: setInputFiles for hero, egg and all 4 backgrounds (`bg_dawn/noon/sunset/night`); Round / Whole picture; huge
  6000×4000 JPEG downscaled in under 8 s; portrait photo; non-image, broken and 0-byte files; SVG; storage full; custom art drawn in
  play (dawn + night background); a changed picture is not stale; reset one slot / reset all; persists across reload.
- **layout**: 844×390@3, 390×844@3, 1024×768@2, 1366×1024@2, 1280×720, 667×375@2. Checks: canvas fills the screen, backing
  store cap, every screen fits or scrolls, buttons not covered, HUD buttons ≥ 30 px and clickable, hearts/eggs/level pills not
  overlapping each other or Pause/Sound, the night level pill clear, jump apex in the edge lanes on screen, pause/game over fit,
  live rotation. Safe areas are checked in `mobile.js` (simulated notch in landscape and portrait).
- **soak**: ×16 bot for 75 s: 17 level-ups (more than 4 full days), lantern on/off ×4, light/vis/lantern always inside each level's
  range, objects ≤ 29, particles ≤ 92, caches bounded, 0 errors; Hard ×16 autorestart: several games, `best_hard` = max score.

### Test-harness fixes made (tests only)
- `functional.js` lifecycle: the "Enter spam / Play Again within 0.7 s" checks were flaky under load, because CDP round trips used up
  the 0.7 s lock. Each check now re-arms `TD.Game.overAt` first, so the result no longer depends on machine speed. The game is fine.
- `mobile.js`: touch gestures sometimes missed the game's 350 ms swipe / 450 ms tap window at DPR 2–3 on a loaded machine (a
  different check failed on each run). Each gesture now gets one retry, and a pass on the retry is reported as WARN.
- The eggs HUD pill in the overlap checks is 196 px wide here (the fork's was 156). The jump-apex checks use
  `TD.World.jumpProfile(1).apex` instead of the moon apex (1.25 u).

---

## Issues

### P2-1 — README.md and CLAUDE.md still describe Otto's Playroom Dash (the Play link points to the other game)
- **Where:** `README.md:1-5, 24` (title, description, **Play URL `…/otter-toyroom-run/game/`**, test command with
  `otter-toyroom-run`); `CLAUDE.md` (whole file: Goal, Status, Rules), especially `CLAUDE.md:36`:
  `python3 shared/daily-mobile/apply.py otter-toyroom-run`.
- **Repro:** open `README.md`. Its "Play" link opens Otto's game. Following the CLAUDE.md rule after an `audio.js` change would
  re-patch **the other game's** files.
- **Fix:** rewrite both for Tansy: twist = day → night visibility (light/vis/lantern), Play URL
  `https://phanlinh86.github.io/claude-learning/projects/daily-game/fox-dino-run/game/`, test command
  `node shared/daily-mobile/test_extras.js projects/daily-game/fox-dino-run`, rule
  `python3 shared/daily-mobile/apply.py fox-dino-run`. Remove the gravity, moon-ball and acorn rules. Add the eggs rule (shape
  AND colour), the visibility fairness rule, and the test totals from this report.

### P2-2 — Windows wrapper shows "Otto's Playroom Dash" (window title, dialogs, manifest)
- **Where:** `app/main.go:3` (comment), `app/main.go:183` (FindWindow title used to bring the running copy to the front),
  `app/main.go:208`, `:224` (error dialogs), `:245` (`Title: "Otto's Playroom Dash"`), `:255` (browser-fallback dialog text);
  `app/app.manifest:4` (`<description>`).
- **Repro:** build `dist/TansysDinoDash.exe` and start it. The window title bar and any error or fallback dialog say
  "Otto's Playroom Dash". The single-instance code still works only because both line 183 and line 245 use the same wrong string.
- **Fix:** add `const appTitle = "Tansy's Dino Egg Dash"` and use it at lines 183, 208, 224, 245 and 255 (the dialog text at 255
  becomes `appTitle + " opened in your web browser…"`). Set `app.manifest` `<description>` to `Tansy's Dino Egg Dash`. Everything
  else is already right: mutex `Local\TansysDinoDash.SingleInstance`, `%APPDATA%\TansysDinoDash`, WebView2 data path, ports
  49113/49123/49133/49143 (no other game uses them), go.mod `tansysdinodash`, `tools/build.sh` → `TansysDinoDash.exe`.

### P3-1 — Game over says "(round 2)" while the banner says "day 2"
- **Where:** `game/js/main.js:127` — `' (round ' + (w.loop + 1) + ')'`; the banner (`render.js:671`) says `day N`.
- **Repro:** `?autostart=1&level=4`, lose all hearts. The game over screen reads "Reached: Misty Dawn (round 2)".
- **Fix:** `reached: names[(w.zone || 0) % 4] + ((w.loop || 0) > 0 ? ' (day ' + (w.loop + 1) + ')' : '')`. The functional check
  `scoring › game over Reached says "day 2"` (WARN now) then passes.

### P3-2 — iPhone SE portrait (375×667): Change Pictures "Done" is below the fold
- **Where:** `game/css/style.css` (`#scrCustom` rules around lines 157 and 241). Found by `mobile.js › iphone-se-portrait: scrCustom`
  (WARN): the panel scrolls, and Done/Reset all are only reachable by scrolling.
- **Repro:** 375×667 touch, Title → Change Pictures. Tansy/Egg cards are tall (Whole picture / Round / Choose / Reset stacked) and
  the Starry Night card plus the Done row are off screen.
- **Fix:** make the menu row sticky at short portrait heights:
  `@media (orientation:portrait) and (max-height:700px){#scrCustom .menu{position:sticky;bottom:0;background:inherit;padding-top:6px}}`,
  or put Whole picture / Round side by side (`.slot .shape{display:flex;gap:4px}`) so the grid fits in 2 rows.

### P3-3 — A second finger cancels a swipe in progress (inherited)
- **Where:** `game/js/main.js:200`. `pointerdown` overwrites `this._swipe` for any new pointer.
- **Repro:** `mobile_qa.js` "finger 1 still swipes after a second finger tapped" (WARN on 3 devices). Finger 1 down, finger 2 taps
  the left third, then finger 1 swipes right. The result is lane −1 (the swipe is lost).
- **Fix:** keep the swipe per pointer: `this._swipes = new Map()`; set `this._swipes.set(e.pointerId, {...})` in pointerdown,
  read and delete by `e.pointerId` in pointermove/up, and clear the map where `_swipe = null` is set today.

### P3-4 — Native store rollback edge cases (inherited, exe only)
- **Where:** `game/js/storage.js` set/del. `storage` WARNs: (a) two failed writes that finish out of order leave the cache on the
  first attempted value (`'1'`) instead of the last saved one (`'0'`); (b) a failed delete still removes the key from memory.
- **Fix:** keep `this._saved[k]` (the last value confirmed on disk). On a failure, roll back to `_saved[k]` when no newer write is
  pending. In `del`, delete from the cache only after `ffStoreDel` resolves true.

### P3-5 — Level hints differ from the DESIGN contract
- **Where:** `game/js/render.js:19-22` vs `docs/DESIGN.md` §4.4 (e.g. dawn "The mist hides the far trail. Watch closely!" vs
  "Swipe to change lanes! The mist hides the far trail."; noon "Sunny and clear! Jump over the logs!" vs "Jump over the logs!";
  sunset "…puffballs bounce across!" vs "…Tansy lights her lantern!").
- **Fix:** pick one and sync the other. The in-game text is arguably better (sunset puffballs are new there), so update DESIGN §4.4.

### P3-6 — `?diff=` test flag: clicking another difficulty in Settings keeps the URL difficulty highlighted
- **Where:** `game/js/ui.js` syncSettings uses `game.difficulty()` (URL flag first). It only affects test URLs, and nothing wrong
  is saved (the check `?diff= flag is never saved` passes).
- **Fix (optional):** highlight `game.settings.difficulty` in the segment and show the URL override as a small note.

### Notes (no action)
- Night screenshot (`tests/out/functional/light_L4.png`): the lantern pool, fireflies, sleeping triceratops and level pill
  "Level 4 · Lantern" all render. The banner looks faded only because the shot was taken during its fade-out.
- The soak never hit a game over at skill 0.8 (WARN, expected). The Hard / skill 0.1 run covers autorestart.
