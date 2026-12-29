# Hum's Cupcake Moons: functional QA report

Tester: functional QA agent, 2026-12-29. I only reported; nothing in `game/` or `app/` was changed.

## Results

| suite | PASS | FAIL |
|---|---|---|
| `node tests/e2e/functional.js` (existing, full run with SOAK 75) | **475** | **0** |
| `node shared/daily-mobile/test_extras.js projects/daily-game/bee-space-boop` (volume slider, Score Card, 4 device layouts) | **28** | **0** |
| `node tests/e2e/functional_extra.js` (new, SOAK 60) | **64** | **2** |
| **total** | **567** | **2** |

The new file `tests/e2e/functional_extra.js` (about 2.5 min) covers what `functional.js` did not:
- **Big Buzz:** none at size 2. At size 3 (r 165) it catches a neighbour 95 px away and leaves the ones 178 px and 230 px away alone. A napper 105 px away is never caught. Each catch scores 10 × size. The `buzz {hole, x, y, r, n}` event fires. Catches count toward `boops`, `levelBoops` and `stats.buzzes`. At size 5 (r 245) the catches match `buzzTargets` and the distance rule exactly, and the score is 50 × (1 + catches). A critter only 10 % risen is not caught. A buzz that crosses the moon goal clears the moon exactly once, after the catches.
- **Growth and shrink:** `growEvery` is 6 on Easy and 9 on Normal. A gold counts 3, two golds make size 2, and leftover progress carries into the next size. Size 5 is the cap (meter full). A napper at size 5 gives size 4 with grow 0 and a shrink event. A napper at size 1 stays size 1 with no event, and growth progress resets. `boop.mult` equals the size at the tap. Size is kept across moons and resets on a new game.
- **Pause edge cases:** pausing during the whoosh freezes it, and Resume finishes the moon change. Double clicks on Pause or Resume act once. Changing difficulty from Pause → Settings mid-run keeps the run on its difficulty, saves the best under the run's difficulty, and the next run uses the new one. A blur while Settings is open (from Pause) keeps Settings open. Esc, Esc goes Settings → Pause → playing. A number key pressed while paused is dropped.
- **Rotate card (portrait phone):** it covers the whole screen and keys are checked behind it (2 FAILs, see P3-1).
- **Hum at size 5 on 844×390@3, 390×844@3, 1024×768@2, 768×1024@2, 1366×1024@3 with safe-area insets:** she is never under the DOM pause/sound buttons, never over the canvas HUD (score, hearts, honey pot, growth meter), and always inside the safe area. Screenshots are in `tests/out/functional/extra_hum5_*.png`.
- **60 s soak at speed 16 on an iPhone landscape profile (Hard, bot skill 0.15):** 21 games auto-restarted. No broken invariants (Hum on stage, size 1–5, mult = size, hearts 0–5), no errors, and nothing saved to localStorage.

What the existing suite confirmed:
- boot, every menu and Esc path
- mouse, touch, two-finger and keys 1–9 / numpad input, with no repeat on a held key
- scoring 10 × size and gold 50 × size, +1 heart every 12, moon change and layouts, the miss rule per difficulty
- best score per difficulty; bot, speed and URL-flag runs never save a best
- settings saved under the `hcm:` prefix; `?mute=1` and `?diff` never saved; a corrupt settings value falls back to the defaults
- Change Pictures: PNG, JPEG, a 4000×3000 image downscaled to 1600×1200, a .txt file, a broken PNG, quota, reload, Reset, Reset all
- auto-pause on blur and on visibilitychange
- Score Card focus and double-trigger checks
- the 0.7 s restart lock
- layout on 6 devices: nothing behind the HUD, panels fit or scroll, buttons ≥ 44 px
- 20 min (skill 1) and 12 min (skill 0.2) of game time at speed 16 with zero console errors and bounded particles, fx, sprite cache and heap

## Issues

### P2-1: How to Play (and the page description) gives the wrong growth rule
- **Where:** `game/index.html:92` says "Every **5 cupcakes** Hum grows bigger". `game/index.html:12` (meta description) says "Every 5 cupcakes Hum grows a little bigger".
- **Actual:** `world.growEvery` is **6 on Easy and 9 on Normal/Hard** (MECHANICS §2/§7, `world.js:60,110`). A golden cupcake also counts 3 toward growing, and the page does not say so.
- **Repro:** Title → How to Play, read the 3rd card. Then play Easy: the first growth comes on the 6th cupcake. A parent explaining the rule from this screen gets it wrong.
- **Fix:** on the 3rd card, write "Every few cupcakes Hum grows bigger (a golden one counts 3!)…". Another option is to fill the number at runtime from `HCM.World.CONFIG.DIFFICULTY[settings.difficulty].growEvery || CONFIG.GROW_EVERY` in `UI.show('scrHow')`. Change the meta description to "Every few cupcakes…".

### P3-1: Number keys still tap craters behind the "Turn your phone sideways" card
- **Where:** `game/js/main.js:174` (`playerCanAct`) and `main.js:190`. While the card is up the world is frozen (`main.js:308`, `_rotOn`), but `mode` is still `'playing'`, so `tapHole` runs.
- **Repro:** use a 390×844 touch phone with a hardware or Bluetooth keyboard (or `functional_extra.js` → rotate). Press Play and the rotate card appears. Press 1 on a crater with a cupcake holder and it is booped invisibly (boops 0 → 1). Press 2, 3, 4 on empty craters and Hum gets the 1.5 s mash nap (`napT` 1.5) before the child has even seen the moon.
- **Fix:** in `playerCanAct()` add `&& !this._rotOn`, i.e. `return this.mode === 'playing' && this.world && this.world.phase !== 'over' && this.deadT < 0 && !this.bot && !this._rotOn;`.
- **Severity:** low. Touch taps are already blocked because `#rotate` covers the screen and is in `onUi`.

### P3-2: CLAUDE.md is stale: it still describes the hedgehog fork
- **Where:** `CLAUDE.md:4–19`. It describes "Quill the hedgehog", the Toy Tower, coins, piggy bank, floors with gravity, `World.GRAVITY`/`world.g` and the "elevator ride". It lists ports **48917/48927/48937/48947**, but `app/main.go:222` uses **48961/48971/48981/48991**. Those old ports are `hedgehog-toy-tower`'s, so the doc points at another game. The internal-name mapping is also wrong (`pip` = Quill, `firefly` = coin).
- **Fix:** rewrite Goal, Status, Stack and internal names from DESIGN §1/§4b and MECHANICS (Hum the bee, cupcakes, 4 moon biomes, growth twist, Big Buzz, Hermite flights, whoosh between moons), with ports 48961/…/48991.

### P3-3: DESIGN.md still says `GROW_EVERY = 5`
- **Where:** `docs/DESIGN.md` §4b. The live value is 6/9, and MECHANICS §2 notes the change. Tests and the renderer use `getState().growEvery`, so nothing breaks.
- **Fix:** change §4b to "`growEvery` 6 Easy / 9 Normal-Hard (see MECHANICS §7)".

## Notes (no defect found)
- `app/main.go` review: single-instance mutex plus FindWindow/restore, an atomic tmp+rename store with a key regex and a 12 MB cap (custom pictures are ≤ 2.5 MB), no-store caching, a loopback-only listener with fallback to a free port, and a browser fallback when WebView2 is missing. All of these look correct. Store keys are passed without the `hcm:` prefix (`img_bg_meadow`), which matches `keyRe`.
- I could not build or vet the Windows exe here: the Go module proxy is unreachable and `app/web/` is a build output. Esc still does not leave full screen in the app (already listed as open in CLAUDE.md).
- The perfect bot (skill 1, Easy) never loses a game: 20 min of game time, moon 45. This is expected because misses are free on Easy, but it is worth knowing for playtests.
- Touch detection uses `(pointer:coarse)` (`main.js:8`). An iPad with a trackpad attached may report a fine pointer, so the `touch` CSS class and the rotate logic would be off. I could not verify this without a device.
