# Cogsy's Firefly Farm: functional QA report (2026-12-11)

Tester: functional QA agent. This was a report-only pass: the only files changed are `tests/e2e/functional.js` and this report.

## Totals

| Suite | Command | Result |
|---|---|---|
| Unit | `node tests/unit/run.js` | **48/48 PASS** (1.8 s) |
| Smoke | `node tests/e2e/smoke.js` | **PASS** (exit 0) |
| Mobile extras | `node shared/daily-mobile/test_extras.js projects/daily-game/pup-farm-bounce` (from the repo root) | **EXTRAS PASSED**: volume persists, Score Card on iPhone and iPad in landscape and portrait, zero console errors |
| Functional (full) | `node tests/e2e/functional.js` | **363/364 PASS, 1 FAIL** (exit 1). 22 sections. The soak ran 486 s of game time at speed 16 |
| Functional (quick) | `node tests/e2e/functional.js --quick` | Same checks with an 8 s soak (134 s of game time). The only failure was the same HUD one |

Run over the whole game: zero console errors and zero page errors in every section.
Soak (skill 0.8, speed 16, 30 s real time): reached level 6 (round 2), score 6160. Peaks: 80 particles (cap 90), 42 fx, ball speed 10.63 u/s (`V_MAX` is 26). The ball, score and hearts stayed valid the whole time. The bot never saved a best score, and it caught fireflies and used lanterns.

## Changes to the test suite (`tests/e2e/functional.js`)
- **Fork leftovers fixed:**
  - Slot map now uses `bg_orchard`, `bg_meadow`, `bg_patch` and `bg_pond`.
  - The soak speed check now uses `CFF.World.CONFIG.V_MAX`; it was 16.
  - The bridge check regex now matches `window.cf*`. It was `window.wr*`, so it matched nothing and passed vacuously.
  - The custom-hero check now looks for `pup_*` frames (was `wisp_*`), and the falling-item check for `firefly_*`.
  - Check names now use Cogsy, glow-ball, firefly, lantern and biome.
- **New section "gravity per biome, gravity event, HUD gauge word"** (levels 1–5, including round 2). It checks:
  - `ZONE_G` and `ZONES`;
  - the `gravity` event at reset, and after `levelUp` on every `gotoLevel`, with the right `{g, mult, label, zone}`;
  - target = gBase·mult·tempo²;
  - g starts at the previous biome's value, sits between the old and new value at about 0.5 s, and equals the target after 1 s;
  - `getState().g` and `gLabel`;
  - the HUD gauge word (Normal, Floaty, Heavy, Moon) and the "Floaty gravity!" banner.
- **New section "previewArc and the real serve / release":**
  - In all 4 biomes at speed 1, `previewArc()` starts at the waiting ball.
  - The real serve (Space key in the orchard, `debug.serve` elsewhere) stays within 0.1 u of the preview for 0.5 s.
  - The same check runs for a release of a ball held by the lantern. Every case passed; the worst deviation was about 1e-6 u.
- **New section "aim arc only during serve / held ball":**
  - Instruments `drawAim` and counts the `previewArc` calls made inside it.
  - The arc is drawn during serve (after the banner) and while the lantern holds the ball.
  - It is never drawn while the ball is in flight, during the biome-clear trot, or in the first 1.2 s while the banner shows.
- **Rules section:**
  - A real biome clear emits `gravity {floaty, 0.6, zone 1}` after `levelUp`.
  - The trot `descend()` runs once and lands on the meadow scene.
- **Change Pictures:**
  - All 4 backgrounds are uploaded (solid colours generated in the page), all 7 slots persist after a reload, and each biome draws its own custom background after `gotoLevel`. The canvas pixels are checked.
  - Bad file, broken PNG, huge image (4000×3000 downscaled to 1600 for backgrounds and 512 for characters), storage full, reset one and reset all are still covered.
- **Layout sizes:** 1280×720, 1920×1080, 1024×768, 1366×1024, 768×1024, 844×390 (DPR 3), 390×844 (DPR 3: rotate card, then "Play upright anyway") and 2732×2048.
  - The new check records the rectangles of every canvas HUD pill and text and maps them to CSS px.
  - It compares them with `#btnPause` and `#btnMuteHud` in every biome and round 2, in the worst case: 5 hearts, a 6-digit score and the lantern timer.

## Issues

### P2-1: Portrait phone ("Play upright anyway"): the HUD score pill runs under the Pause and Mute buttons
- **Where:** `game/js/render.js:673-684` (`drawHud`). The width of the main pill (`W`) is never checked against `this._btnL`. Only the biome pill is moved to a second row (`zRight`).
- **Repro:**
  1. Open a 390×844 iPhone (DPR 3, touch) and press Play.
  2. Tap "Play upright anyway".
  3. Catch a lantern while you have 4 hearts, or while the score has 4 digits.
- **Measured (CSS px; Pause starts at x 292):**

  | State | Pill right edge |
  |---|---|
  | 3 hearts, score 1240, lantern on | 292 |
  | 4 hearts, score 990, lantern on | 304 |
  | 5 hearts, score 123456, lantern on | 343 |

  The lantern timer and the "n/10" firefly counter end up behind the Pause button (seen in a probe screenshot at 390×844). At 320×568 it starts even earlier: the worst case reaches 282 and Pause starts at 223.
- **Test:** "390x844 portrait HUD pills + gravity gauge clear of the pause/mute buttons" (the only FAIL).
- **Fix:** in `drawHud`, after computing `W`, shrink the HUD to fit:
  `const maxW = (this._btnL || this.VW) - x0 - 6; if (W > maxW) { const f = maxW / W; s *= f; /* recompute tw, heartsW, gemW, magW, W with the new s */ }`.
  Alternatively, when `x0 + W > _btnL`, move the firefly counter and lantern timer into the second row with the biome pill. All other tested sizes have at least 290 px of clearance.

### P2-2: A serve during the first second of a biome launches with the half-eased gravity. The arc misses the promised apex and the preview is wrong
- **Where:** `game/js/world.js:404` (`serve()`, which calls `_launch`), together with `_launch` at `world.js:289-290`. `vy = sqrt(2·g·H)` uses the eased `gravity.g` at the moment of the tap, and g keeps changing in flight. MECHANICS §1 says "every arc peaks at APEX_Y" and §2 says previewArc is "the arc serve() will fly". Both are false for the first 1.0 s (`GRAV_EASE`) after every `levelUp`.
- **Repro** (headless, a free field; the same happens in game):
  - Normal: finish the orchard, then tap within 0.05 s of the meadow start. The ball rises to y 8.37 (APEX_Y 7.87) and touches the ceiling. It is still 0.65 u off `previewArc()` 1.2 s later.
  - The pond serve does the same (1.29 u off).
  - Pumpkin Patch (g easing up from 4.5 to 10.5): the apex is only 5.80, so it barely reaches the blocks, and it is 1.85 u off the preview.
  - A child tapping as the trot ends (the phase is `serve` right after `levelUp`) hits this. The banner hides the arc for 1.2 s, so the wrong preview is never seen, but the flight is wrong.
- **Fix:** in `World.prototype.serve` (and `_release`), finish the ease before launching:
  `if (this.gEaseT < CONFIG.GRAV_EASE) { this.gEaseT = CONFIG.GRAV_EASE; this._updateGravity(0); }`.
  Another option is to ignore `serve()` until `gEaseT >= GRAV_EASE`, which also matches the 1.2 s banner. Add a unit test: a serve at t = 0.05 s after `gotoLevel(1)` peaks at APEX_Y ± 2 %.

### P3-1: The `gravity` event sets `renderer.gravPulse`, but nothing reads it or lets it fade
- **Where:** `game/js/render.js:289`. `grep gravPulse` finds only this line.
- **Effect:** the HUD gravity gauge never pulses when the gravity changes, so the cue the design asks for is missing.
- **Fix:** let it fade in `update()` (`this.gravPulse = Math.max(0, (this.gravPulse||0) - dt*1.5)`). In the gauge block at `render.js:719-731`, scale the icon and bar by `1 + 0.3*this.gravPulse`. Also reset it in `attach()`.

### P3-2: Names left over from the fork in the Windows wrapper and build files
- `app/go.mod:1`: `module wispsrooftopbounce`. Fix: `module cogsysfireflyfarm`.
- `tools/build.sh:5`: the comment says `# projects/daily-game/cloud-rooftop-bounce`. Fix: `pup-farm-bounce`.
- `tools/render_mobile_icons.js:14`: the comment mentions "Wisp + pearl". Fix: "Cogsy + glow-ball".
- `game/css/style.css:314`: the comment says "Bolt's Rooftop Flip QA fixes". Rename it.
- `CLAUDE.md` (the whole file) still describes Wisp, rooftops, depth zones, the 2.3 s "descend" and the 2026-11-26 status. Rewrite it from DESIGN.md and MECHANICS.md.
- `app/main.go` itself is clean. Title, mutex, AppData folder and manifest are all "Cogsy's Firefly Farm" / `CogsysFireflyFarm`. Ports are 49413/49423/49433/49443, then `127.0.0.1:0`, on loopback only. Bridges are exactly `cfStoreAll/cfStoreSet/cfStoreDel/cfFullscreen/cfQuit`. Keys are checked against `keyRe` in Set and Del. Every `cff:` key the game wrote passes the Go key rule.
- Internal names such as `drawWisp`, `WISP_*` in `render.js` and the `descend()` method name are kept on purpose (DESIGN says internal names stay), so they are not counted as bugs.

### P3-3 (test-suite note, fixed in the tests): the fork's bridge check could never fail
- **Where:** `tests/e2e/functional.js`, section "app/main.go wrapper review". It looked for `window.wr*` calls, found none and passed vacuously.
- **Fix (done):** the regex is now `window\.(cf[A-Z]\w+)`. It now finds all 5 bridges and they are all bound.

## What passed (highlights)
- **Menus:** How to Play, Settings, Change Pictures, Pause (and Settings opened from Pause), Restart, Main Menu, Game over (Menu and Play Again).
- **Esc behaviour:** Esc closes How to Play, Settings and Change Pictures, does nothing on the title and on game over, and toggles pause.
- **Focus and double triggers:**
  - Space or Enter on a focused Play starts exactly one game and does not serve.
  - Enter or Space on a focused Resume does not serve.
  - Play Again is locked for 0.7 s after game over, then restarts exactly once.
  - Enter on a focused Menu button goes to the title.
- **Input:**
  - Mouse: moving with no button held steers; hovering the HUD does not steer; a field click serves.
  - Clicking the HUD Pause or Mute buttons never serves or steers.
  - Keys: ←/→/A/D move with a short glide; holding ← and → together cancels out; Space and Enter serve; a key released while paused does not stick; auto-serve happens at about 3 s.
  - Touch: a slide moves Cogsy without serving; a tap serves; sliding aims a held ball and a tap releases it in place; tapping Pause or Mute does not serve; a second finger can tap Pause.
- **Rules:** scoring, tough blocks, the firefly jar, firefly catch (+25), hearts, the Easy hay-net (12 saves on Easy, 1 on Normal, 0 on Hard), the lantern (12/10/8 s, pull, hold, release, auto-release, warn and end), biome clear (bonus, +1 heart, net refill), the trot, and game over.
- **Gravity:** g per biome and in round 2, the ease, the event, getState, the gauge word and the banner.
- **Arcs:** previewArc matches the real serve and the lantern release to about 1e-6 u, and the aim arc shows only during serve or while the lantern holds the ball.
- **Best score:** kept per difficulty; bots, a lower score, a mid-run difficulty change and `?diff=` never overwrite it or the settings; resetting needs two taps.
- **Pause:** pause, blur and visibility auto-pause, no time jump on resume, and game over is not blocked by a blur.
- **Settings:** sound, music, difficulty and mute are saved under `cff:settings`; `?mute=1` is never saved; corrupt or unknown values fall back to defaults.
- **Layout:** at every size, all menus fit; touch buttons are at least 44 px; the canvas fills the screen; the pointer-to-world mapping hits both walls; there is no rotate card on iPad portrait; the phone portrait card shows and hides on rotate, and "Play upright anyway" works.
