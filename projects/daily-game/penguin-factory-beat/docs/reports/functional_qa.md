# Pim's Leaf Factory: functional QA report (2026-12-17)

Scope: the browser game in `game/` (namespace `PB`, storage prefix `pfb:`), the Windows wrapper `app/main.go` (read only), and the e2e suites. Report-only for game code: nothing in `game/`, `tools/` or `app/` was changed.

## Test results

| Suite | Command (from the project folder) | Result |
|---|---|---|
| Unit (mechanics) | `node tests/unit/run.js` | **33 / 33 pass** |
| Smoke | `node tests/e2e/smoke.js` | **OK**, no console errors (bot: 52 perfect, 0 miss, cleared shift 1) |
| Shared mobile extras | `node ../../../shared/daily-mobile/test_extras.js .` | **29 / 29 pass** (EXTRAS PASSED) |
| Functional e2e | `node tests/e2e/functional.js` | **363 / 363 pass** (about 5 min) |
| Mobile e2e | `node tests/e2e/mobile.js` | **341 / 341 pass** (about 4 min) |

Screens: `tests/out/qa_*.png` and `tests/out/mobile/*.png`.

## What changed in the tests (test-assumption updates, not game bugs)

The two e2e suites had been renamed by search and replace (JB → PB, coin → leaf) but still checked the fork's game (Zuzu's Treehouse Beat). The checks below were rewritten for the new game. Everything that still applied is kept: boot, menus, every input method, judging, pause, persistence, best score, customisation, bad and huge files, reset, layout, the 16× soak, focus and double-trigger bugs, safe areas, and console errors.

- **Names:** floors Root Hollow / Vine Lounge / Rain Deck / Moon Lookout → shifts Dawn / Noon / Sunset / Night (`todKey`). Gravity kinds, `apexY` and `grav` are gone; there is now a check that the world has no `grav / gravKind / apexY` and that `level` events carry no `gravKind`. Custom slots are now `bg_dawn / bg_noon / bg_sunset / bg_night`, with card names checked. "Drum" → "pad", "buzz meter" → "spark meter", game-over text "Shift 1 · Dawn Shift", the "Finish a shift" hint and "Reached: Shift 2 · Noon Shift".
- **Leaf fall (new):** for every leaf of the Normal Dawn chart, `notePos(n, n.tLaunch)` is Bolt's chute (`GEOM.launch`). `notePos(n, n.time)` is exactly its pad centre (vis true). The flight lasts `flightBeats × beatLen`, the leaf is puffed on a beat or half-beat, and it stays inside the box and falls steadily after the pop. `renderer.P(notePos)` at landing equals `layout.pads[lane]`. There is a `puff {id, lane}` event at launch, Bolt shows the `puff` frame, and no `toss` / `multup` events appear.
- **Missed leaf:** skids off the pad, rests on `deckY` 0.97 at least 0.08 P from the pad centre, and fades out by 1.35 s. This replaces the fork's bounce and roll.
- **The twist (new):** `comboStep` is easy 6 / normal 8 / hard 10. Exact taps grow Pim at combo 6/12/18, 8/16/24 and 10/20/30, capped at size 4, with `mult === pim.size` throughout. A `grow {size 2}` event comes right after the 8th hit. Scale eases to 1.15 and settles at 1.45 at size 4. The belly window is `goodWinNow = goodWin + 0.008·(size−1)`. A miss at size 3 gives combo 0 and size 2, with events in the order `combobreak → miss → shrink {2}`. A miss at size 1 keeps size 1 with no `shrink`. Pim keeps size 4 into the Noon Shift. On Easy, 10 one-button catches give size 2. On touch, finger catches grow Pim and the HUD size badge is drawn. In the soak, Pim grew and shrank (shrinks ≤ misses).
- **Shifts:** every shift and lap (levels 0–4 and 7) has the right BPM (+8 per lap), flightBeats 3/3/4/4, `flight / vt` equal to `PB.World.physics`, per-shift sway and drag, renderer and music on that shift, and the HUD `tod_<key>` badge. Sunset has the widest sway. Later laps keep drag and sway but fall faster. Night → day 2 Dawn at 92 BPM.
- **Layout geometry:** Bolt now hangs at the top centre with the chute over the middle pad; the fork had him on the left with a "toss hand". Pim must be fully on screen at size 1 **and size 4** beside every pad. Every leaf path of all four shifts must stay on the canvas and clear of the HUD buttons and the canvas score plate. Bolt's body must be clear of the score plate and HUD. Checked at 667×375, 844×390, 390×844, 768×1024, 1024×768, 1366×1024 and desktop, DPR 1–3, before and after rotation, and with a simulated notch.

## Real game bugs

No functional bugs were found in gameplay, input, judging, persistence, customisation or the wrapper. These are the real defects:

### 1. P2: `CLAUDE.md` and `README.md` still describe the fork (Zuzu's Treehouse Beat)
- Repro: open `projects/daily-game/penguin-factory-beat/CLAUDE.md` and `README.md`.
- `CLAUDE.md:1-30` says "Zuzu's Treehouse Beat", the namespace `window.JB`, the storage prefix **`bjb:`**, `dist/ZuzusTreehouseBeat.exe` on port 47634, and floors with gravity. A future agent following it would write the wrong storage keys and namespace.
- `README.md:1-30` describes Bongo, coins, gravity floors and the honey jar. Its **Play link points to `.../bee-jungle-beat/game/`**, so a parent following the README plays the wrong game. The key table says "drum" and "Zuzu", and the rules say "×2/×3/×4 every 10".
- Fix: rewrite both for Pim's Leaf Factory:
  - namespace `PB`, prefix `pfb:`, `dist/PimsLeafFactory.exe`, port 47641
  - Play URL `https://phanlinh86.github.io/claude-learning/projects/daily-game/penguin-factory-beat/game/`
  - shifts Dawn/Noon/Sunset/Night; spark meter; Pim grows every 6 (Easy) / 8 (Normal) / 10 (Hard) in a row and shrinks one size on a miss
  - Change Pictures slots: Pim, Leaf, Bolt, the four shift walls
  - current test counts (unit 33, functional 363, mobile 341)

### 2. P3: the docs still say Pim grows "every 10", but the code uses 6 / 8 / 10
- Repro: `PB.DIFFICULTY.easy.comboStep === 6` and `normal.comboStep === 8` (`game/js/world.js:128`, `:136`). `REQUIREMENT.md:33`, `docs/DESIGN.md:12`, `:102` and `docs/MECHANICS.md:128`, `:150` say 10. `MECHANICS.md:203` still calls per-difficulty steps an "open design point".
- Effect: the code is right and matches the playtest decision, but the module contract is stale. The in-game How to Play only says "keep catching in a row", which is fine.
- Fix: update the three docs to "every `comboStep` catches (Easy 6 / Normal 8 / Hard 10)" and mark the open point as decided.

### 3. P3: on a portrait iPhone, a grown Pim covers half of his own pad and its approach ring
- Repro: 390×844 (iPhone portrait). Grow Pim to size 3–4 (`PB.debug.world._setSize(4)`) and watch a leaf land on the pad Pim stands at. The ring and the right half of the pad top are hidden behind Pim. Repro URL: `game/index.html?mute=1&seed=4&autostart=1&bot=1&skill=1` in a 390×844 touch viewport, then run `PB.debug.world._setSize(4)` in the console.
- Measured: Pim's sprite left edge minus the pad centre is −1 / −8 / −15 logical px at sizes 2 / 3 / 4 on 390×844. Every other tested size stays ≥ 0. The cause is that `pimDx = 0.095·box.w` (51 px) is fixed while Pim's drawn width grows to `zs·1.45` (133 px).
- File: `game/js/render.js:627` (`pimXY`: `const px = lerp(...) + L.pimDx;`) and `:126` (`pimDx`).
- Fix: in `pimXY` push Pim out with his size, for example `+ Math.max(L.pimDx, L.zs * sc * 0.5)`, keeping the existing right-edge clamp. Or set `pimDx` in `computeLayout` to `Math.max(G.pimDx * box.w, L.zs * 1.45 * 0.5)` for portrait.

### 4. P3: on iPhone SE rotated to portrait (375×667), Bolt's hanger rods poke into the shift-name strip
- Repro: run the mobile suite (`iphone-se-landscape`, rotated step) or open 375×667 in play. Bolt's mount bar and rods (top 12 % of his sprite) overlap the bottom of the "Dawn Shift" strip under the score plate by about 13 logical px. Bolt's body is clear.
- File: `game/js/render.js:116`. Bolt's size is capped by `(ly − I.top + 10)`, which ignores the HUD plate and strip height (`top` from `:102`).
- Fix: cap Bolt so that `bolt.y ≥ plateBottom` when the plate's x-range overlaps him, i.e. use `(ly − (I.top + hudH)) / 152 * 200` on portrait, or nudge `launch` down a little on narrow portrait screens. The mobile test only checks Bolt's body, so it passes; tighten it once this is fixed.

### Notes (not bugs)
- `game/js/ui.js:126` comment still says "finish floor 1" (comment only; the UI text is correct).
- The medal thresholds were carried over from the fork. With Normal `comboStep` now 8 instead of 10, scores run a little higher, so the playtest team may want to re-check silver/gold/platinum.
- The title attract demo builds its world with `config: {}` (CONFIG defaults, comboStep 10), not the Normal overrides. It is only the demo, so nothing to do.

## app/main.go review (read only)

- Fine: fixed loopback port `127.0.0.1:47641` with a `:0` fallback. The single-instance mutex `Local\PimsLeafFactory.SingleInstance` brings the old window to the front. Data lives in `%APPDATA%\PimsLeafFactory\data` and WebView2 data in `%LOCALAPPDATA%\PimsLeafFactory\WebView2`.
- Fine: the store is safe. Keys must match `^[a-zA-Z0-9_\-]{1,64}$`, which every `pfb:` key the game writes satisfies (tested). There is a 12 MB value cap, writes go to a tmp file then rename (atomic on Windows; Go's `os.Rename` replaces), and a mutex guards access. `All()` skips non-`.txt` files and bad names.
- Fine: `ffFullscreen` and `ffQuit` dispatch to the UI thread. Full screen saves and restores `WINDOWPLACEMENT`, so a maximized window comes back right.
- Fine: the app URL has `?app=1`, so the Quit button shows. The browser fallback has no `?app=1`, so it shows no dead Quit button. `Cache-Control: no-store`. `go.mod` module is `pimsleaffactory` and the names are renamed (the `wrapper` section checks these).
- Minor (P3, unchanged from the fork): `go http.Serve(ln, mux)` ignores its error. In the WebView2-missing fallback the server only lives while the message box is open, and the text says so. Neither is a bug.

## Files
- Tests updated: `tests/e2e/functional.js`, `tests/e2e/mobile.js`
- This report: `docs/reports/functional_qa.md`
