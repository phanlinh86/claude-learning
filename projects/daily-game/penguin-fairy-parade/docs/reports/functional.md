# Tuck's Egg Parade — functional QA report (2027-01-02)

Tester: functional QA agent. Scope: `game/` (read only), `app/main.go` (review), e2e suites in `tests/e2e/`.
Environment: Linux, headless Chromium (Playwright), touch / iPhone / iPad emulated (hasTouch + isMobile, DPR 2–3).

## What changed in the tests

`tests/e2e/functional.js` and `tests/e2e/mobile.js` still tested the fox-cloud-kite scaffold (wind badge, gusts, `gustNow`, Breezy,
windsocks, Fen, gems, planets). They now test this game:

- **Removed:** every wind, gust, Breezy, windsock, wind-badge and kite-flutter check, plus the `isolate()` / `addTrail()` helpers' wind fields.
- **Golden egg (new `gold` test group):**
  - the clock: first egg at `goldFirst`, warning `goldLead` earlier; the clock is frozen in ready, cleared and pause; a pending warning is cancelled by a chapter clear or by death.
  - `TE.debug.goldNow(true)` sends `goldwarn`. The spot is ≥ `goldMinDist` from Tuck, ≥ `goldEdge` inside the clearing and outside the avoid zones.
  - Lumi flies from the nest, hovers and waves (`fairy_wave`) over the sparkle ring, with its sound.
  - `goldspawn` happens at the announced spot. The egg goes 'spawn' → 'flee', then rolls away from Tuck with eased turns and a capped speed. The "Golden egg!" call-out is not over Tuck.
  - Catching it gives +`goldWorth` to the lullaby and (10 + 2 × parade) × `goldMul` points. It fires the `note{gold}` and `gold` events, adds 1 to `golds` (world and run), joins the parade as a gold egg, plays the chime and shows a "+5!" pop-up. The HUD counter goes from ×0 (faded) to ×1.
  - If not caught, it blinks only in its last `goldBlink` seconds, then hides: `goldhide`, it cannot be caught while hiding, it is removed after `goldHideTime` and `goldMissed` goes up by 1.
  - A cut-off golden parade egg stays gold and worth 5; grabbing it back scores `regrabPoints`. A golden egg that overfills the lullaby still clears the chapter.
- **Hatch:** the order is songdone → hatch{eggs} → cleared, with every parade egg listed. There is one hatch effect per egg, shells crack and `chick` / `chick_fly` are drawn.
- **Page turn:** `renderer.vis` goes from prev 0 to cur 1 with t < 1. `drawPageTurn` runs only while t < 1.
- **Chapters:**
  - the four names in `TE.BIOMES`.
  - the banner says "Chapter 1" and "The Mushroom Ring".
  - each chapter has its own ambient particles (petal/pollen, bluepetal/dew, leaf/pollen, firefly/glint).
  - Game Over shows "Chapter: The Honey Hollow", and a lap-2 run shows "Chapter: The Bluebell Brook (again ×2)".
  - Game Over shows Eggs / Golden eggs / Longest parade / Bonks.
- **Other:**
  - the How to Play, title and Hop text mention Tuck, eggs, egg parade, Lumi, golden egg, 5, hatch and chapter, with no fox / gem / wind words left.
  - the Change Pictures slots are hero, note, bg_ring, bg_brook, bg_hollow and bg_glade.
  - the icons are compared against both scaffolds (fox and otter).
  - the manifest is checked.
  - the egg parade rocks within `rockMax` and the waddle phase advances.
  - pausing during Lumi's wave must not make the effect list grow (this check finds bug B1).
- **Layout (8 viewports in functional.js, 4 in mobile.js with safe areas):**
  - Lumi's warning spot stays in the clearing and out of the avoid zones.
  - Lumi flies on screen and the nest is drawn.
  - on phones: warning → egg → catch → HUD ×1 → hatch → page turn to chapter 2.
  - the golden-egg counter sits inside the safe area and does not overlap the buttons.
- **Long runs:**
  - Lumi announces every `goldspawn` with a `goldwarn` first.
  - the bot catches golden eggs, and caught + hidden never exceeds spawned.
  - chapters hatch.
  - Tuck and the eggs stay inside the arena.
  - fx and particles stay bounded.
- **Kept as before:** boot, every menu and its Back / Esc, keys, mouse, touch, the Hop button, the second finger, ghost clicks, pause / blur / visibilitychange, death-frame guards, the restart lock, settings persistence, best score per difficulty, custom pictures (generated PNG, JPEG, huge 4000×3000 and 6000×4000, corrupt file, non-image, reset one / reset all, reload), the `tep:` storage prefix, URL flags never saved, focus / double-trigger checks and loudness.

## Results

| Suite | Result |
|---|---|
| `node tests/e2e/functional.js` (full, 60 s bot run at 16×) | **443 passed, 2 failed**. Both failures are real game bugs: B1 and B2 |
| `node tests/e2e/mobile.js` (full, 180 s bot run at 16× on iPhone landscape, 40 s loudness) | **129 passed, 0 failed** after one test fix (see T1) |
| `node tests/e2e/smoke.js` | pass: 1 game, levels [3], no console errors |
| `node shared/daily-mobile/test_extras.js projects/daily-game/penguin-fairy-parade` | EXTRAS PASSED (27/27) |
| `node tests/unit/run.js` (extra) | 30 passed, 0 failed |

Key numbers:
- **Long runs:** 180 s at 16× (≈ 2900 s of world time) reached level 75 with every chapter visited. 126 golden eggs were announced and spawned (113 caught, 11 hidden), 75 chapters hatched, and there were 0 runtime errors. Peaks: 97 particles, 55 fx.
- **Loudness:** RMS −24.0 dBFS and peak −4.8 dBFS, with no clipping.
- **Custom pictures:** the 6000×4000 JPEG was downscaled to ≤ 1280×720 in under 6 s.

## Game bugs (real)

### B1 (P2): wand sparkles pile up while the game is paused during Lumi's wave
- **File:** `game/js/render.js:718` (`drawFairy`).
- **Repro:**
  1. Start a game.
  2. Run `TE.debug.goldNow(true)` or wait for a golden egg warning.
  3. Pause while Lumi hovers and waves (Esc, the HUD pause button, or switching apps on an iPad).
  4. Check `TE.Game.renderer.fx.length`: it went 5 → 125 in 2 s in the test, and 13 → 186 in 3 s in a manual run.
- **Why:** `drawFairy()` pushes a sparkle into `this.fx` from inside `draw()`. `draw()` runs every frame while paused, but `update()` does not, so the sparkles never age. The 400 cap only applies in `update()`. Because the renderer clock is frozen, `Math.floor(t * 20) % 3 === 0` is either true on every paused frame or never true, so about 1 pause in 3 leaks.
- **Effect:** the list grows by 60 per second without limit, and every paused frame draws all of them. If a child leaves the iPad paused for an hour, that is about 200k sprite draws per frame: battery drain, jank, and possibly the tab being killed. On resume the cap trims the list to 400 in one go.
- **Side effect:** the sparkle rate also depends on the frame rate (twice as many on 120 Hz iPads).
- **Fix:** move the sparkle emission out of `draw()` into `_lumiUpdate(dt)` (called from `update()`), using a time accumulator:
  ```js
  // in _lumiUpdate(dt), after the mode handling:
  const waving = L.wave > 0 || L.mode === 'hover';
  if (waving && (L._spark = (L._spark || 0) + dt) >= 0.05) { L._spark = 0; /* compute tip like drawFairy and this.fx.push(...) */ }
  ```
  Then remove line 718 from `drawFairy`. The test `pause: paused during Lumi's golden-egg wave, the effect list does not grow` will then pass.

### B2 (P2): the web app manifest still describes the fox game
- **File:** `game/manifest.webmanifest:4`.
- **Text:** `"description": "Fly with Fen the little fox through a windy cloud kingdom and grow a glittering kite tail of gems!"`
- **Where it shows:** in install / Add to Home Screen prompts and store-like listings.
- **Repro:** open the manifest. The test `manifest: name + description are Tuck's Egg Parade …` fails.
- **Fix:** `"description": "Waddle with Tuck the penguin through a fairy forest, gather a wobbly egg parade and catch Lumi's golden egg!"`

### B3 (P3): the golden-egg counter pops for normal eggs but not for a golden catch
- **File:** `game/js/render.js:354` (the `note` case sets `_badgePop` for non-gold eggs; line 349 breaks out early for gold). The `_badgePop` pulse is only used by the golden-egg counter (render.js:817).
- **Effect:** every normal egg makes the gold counter wobble, but catching a golden egg does not.
- **Repro:** catch a normal egg and watch the ×0 counter pulse; catch a golden egg and it does not.
- **Fix:** delete the `_badgePop` line in the `note` case and add `this._badgePop = 1;` to `goldFx()` (or to `case 'gold':` at line 377).

### B4 (P3): Lumi can be sent home early by a stale `backIn` timer
- **File:** `game/js/render.js:357` (the `goldwarn` case).
- **Why:** `goldspawn` / `goldhide` set `L.backIn` (0.35 / 0.77 s). If a new `goldwarn` arrives before that timer runs out, Lumi flies to the new spot and then turns back before the egg appears.
- **Reachability:** in normal play the gap is ≥ 16 s, so this cannot happen. It does happen in tests and with `goldNow(true)` right after a spawn or hide (it is what first failed the twist check; the test now sets `backIn = 0` first).
- **Fix:** add `if (this._lumi) this._lumi.backIn = 0;` at the start of the `goldwarn` case.

### B5 (P3): the HUD golden-egg counter is always shown
- **File:** `game/js/render.js:814–822`.
- **Why:** DESIGN §6 says the counter "appears after the first catch". It is always drawn, as a faded "×0".
- **Fix:** either wrap the block in `if (w.golds > 0 || this._badgePop > 0)`, or update DESIGN §6 to say "faded ×0 until the first catch". This is a product decision; the test accepts the current behaviour and checks ×0 faded → ×1 full.

### B6 (P3): leftover scaffold text in the docs and a build comment
These are not game code, but they are wrong or misleading:
- **`CLAUDE.md`** (Goal, Status, Stack, Layout notes, and line 9 "Play: …/fox-cloud-kite/game/") still describes Fen, the wind, Breezy and the planets.
- **`README.md`** (whole description, play link on line 6, `test_extras` path on line 33, `gustNow(angle)` on line 38) is the fox game's README.
- **`tools/build.sh:5`** has the comment `# projects/daily-game/otter-volcano-lagoon`.
- **`game/js/main.js:289`:** `goldspawn` adds 1 to `run.colors`, a leftover counter that is never shown. It is harmless; rename it to `goldSpawns` or drop it.
- **Fix:** rewrite CLAUDE.md and README.md from REQUIREMENT.md / DESIGN.md with the link `…/projects/daily-game/penguin-fairy-parade/game/`, and fix the comment.

## Test-assumption problems (not game bugs), fixed in the tests

- **T1:** mobile `long` reported one `goldspawn` without a prior `goldwarn`. The event hook was installed after boot at 16×, so a warning that had already gone out before the hook was missed. The hook now starts with `pending = !!world.goldWarn`; the re-run is 126/126 with 0 bad. A 60-seed × 10-minute headless sim on desktop and phone arenas never found an unannounced egg.
- **T2:** several first-draft checks were wrong, not the game:
  - `goldNow(true)` / `spawnGold(true)` with an instant spawn also emits its own `goldwarn` (lead 0), which is by design.
  - calling `w._collide()` directly leaves its events in the world queue, so they are not logged.
  - a golden egg that has just spawned may first roll toward Tuck: it turns with an eased, capped rate, so it needs more than 1 s to reverse.
  - on iPad portrait, Tuck sometimes catches the egg before the check; "caught" is now accepted.
  - a `\d` inside the helper template literal lost its backslash.
- **T3:** `hop: hop pressed while ALREADY touching the parade still bonks at take-off`. This is an info line, not a failure (z 1.42 ≤ airZ 6), the same as in the scaffold. A hop only protects once Tuck is above `airZ`, which is acceptable.

## Go wrapper review (`app/main.go`)

No functional bugs found:
- **Name, port, folders:** the names match the game. The fixed loopback port 47702 is unique among the daily games (fox-cloud-kite uses 47652) and falls back to any free port. The `%APPDATA%\TucksEggParade\data` store and the `%LOCALAPPDATA%\TucksEggParade\WebView2` data path are separate per game.
- **Store:** keys are checked (`^[a-zA-Z0-9_\-]{1,64}$`, so no path traversal), values are capped at 12 MB, and writes are atomic (tmp file + rename) behind a mutex.
- **Other:** `ffFullscreen` runs on the UI thread through `Dispatch`. There is a browser fallback without `app=1`, so no dead Quit button appears there.

Nits:
- **P3:** `go http.Serve(ln, mux)` ignores its error. It is harmless but could be logged.
- **P3:** the browser fallback loses storage when port 47702 is taken (the random port gives a new origin). This is already stated in the message box.
- **Not verified:** the exe was not built or run here (Linux without Windows). `GOOS=windows go vet` was not run.

## How to run

```
node tests/e2e/functional.js [--quick] [--only=boot,keyboard,mouse,touch,ghost,scoring,gold,pause,settings,custom,layout,focus,flags,long]
node tests/e2e/mobile.js     [--quick] [--only=layout,input,lock,custom,storage,long,loud]
node tests/e2e/smoke.js
(cd ../../.. && node shared/daily-mobile/test_extras.js projects/daily-game/penguin-fairy-parade)
```
Screenshots are in `tests/out/functional/` and `tests/out/mobile/`.
