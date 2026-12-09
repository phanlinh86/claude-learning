# Functional QA — Fizz's Candy Planets (2026-12-09)

Report-only pass. Nothing in `game/` or `app/` was changed; only `tests/e2e/functional.js` was updated.

## Results

| Suite | Result |
|---|---|
| `node tests/e2e/functional.js` (full, 60 s soak, 7 layouts) | **269 / 269 PASS** (214 s) |
| `node tests/e2e/functional.js --quick` (15 s soak, 6 layouts) | **260 / 260 PASS** (166 s) |
| `node tests/unit/run.js` | **26 / 26 PASS** |
| `node tests/e2e/smoke.js` | PASS |
| `node shared/daily-mobile/test_extras.js projects/daily-game/kitten-candy-planets` | PASS (zero console errors) |

Notes from the run: frame work at speed 1 p50 1.1 ms / p95 2.5 ms; the full soak (speed 16, bot skill 0.55) played 12 games, 208 shots, 154 landings, 571 gems, reached levels 0–2, gravity always equal to `levelGK(level)` and in sync with the weather, particles ≤ 160, no stalls, no saved best.

## What `functional.js` now checks (changes from the farm version)
- **Removed:** every growth/size check (slow growth, GROW_FLY/GOLD, cap, grow/big events, pickup radius, shrink on rain, plop squeeze, Big Shower scoring, `?size=` flag, size in the soak, "Biggest Fizz" stats).
- **Added (gravity):** for each planet `gravityK()` = `LEVELS[i].g`, `gravity()` = `G·gK`, `getState().g/gravName`; the `levelUp` event carries `g` + `gravName`; `weather.gK` gets the same g; preview end = `predictShot` end = real flight end for the same pull on every planet; launch speed = `VMAX·gK^VEXP`, zoom lift = `PUFF_VY·√gK`; the same pull gives a different preview on all four planets (floaty Gumdrop apex 3.94 > heavy Cocoa 3.33); loop round 2 pushes gravity further from 1; `setSize()` is a no-op; the HUD gravity badge draws `grav_<name>` and the text `"<g> g <name>"` on three planets; 6 landings on Easy → Gumdrop Planet with gravity 0.85 → 0.6 (world, event and weather); `?level=1` starts on Gumdrop at 0.6 g; `?level=2&diff=hard` → Cocoa, 1.3 g heavy, 2 meteors; `?level=-3` clamps; `?level` never saved; soak asserts gravity = `levelGK(level)` at every sample.
- **Renamed:** seasons → planets (Sprinkle Moon, Gumdrop Planet, Cocoa Planet, Cotton-Candy Nebula), picture slots `bg_sprinkle/gumdrop/cocoa/nebula`, Game Over stats (Gems / Landings / Zooms, no growth words), hay hill → gumdrop hill.
- **Kept:** boot, every menu, mouse / touch (CDP + `hasTouch`) / keyboard / tap-to-zoom, scoring and hearts, pause / resume / blur / hidden-tab auto-pause, `kcp:` persistence, URL flags never saved, best per difficulty, Change Pictures (good PNG, transparent PNG, text file, corrupt PNG, 6000×4000, reset, reset all), layouts 1280×720, 844×390, 667×375, 390×844, 1024×768, 1366×1024 (+1920×1080 in full mode) with safe-area insets, focus / double-trigger and restart lock, zero console errors.

## Issues

No P1 issues were found. All gameplay, input, menu, persistence and layout checks pass.

### P2-1 — README.md is still the farm game's
- **Where:** `README.md:1-20` (whole file).
- **Repro:** open `README.md`. The title is "Nubi's Farm Fling" and it describes the rain cloud, fireflies, the wagon, growth, Big Shower and seasons. The play link points to `cloud-farm-fling/game/`.
- **Fix:** rewrite it for Fizz's Candy Planets. Use the play link `https://phanlinh86.github.io/claude-learning/projects/daily-game/kitten-candy-planets/game/`. Explain how to fling and zoom (one per flight). Give the points: gem +1, golden gem +3, landing +2, star bullseye +3, streak +1…+4. Hearts come back every 12/20/25 gems. Name the planets and their gravity (Sprinkle Moon 0.85, Gumdrop 0.6 floaty, Cocoa 1.3 heavy with 1 meteor, Nebula 1.0 with 2 meteors), with 6/8/9 landings per planet. Add the keyboard keys, Change Pictures, and the exe `dist/FizzsCandyPlanets.exe` built with `tools/build.sh`.

### P2-2 — the project CLAUDE.md is still the farm game's
- **Where:** `CLAUDE.md:1-27`.
- **Repro:** open the file. It says "Nubi's Farm Fling (daily game, 2026-11-24)", namespace `window.CFF`, port 48513, `cff:` storage prefix, "Yellow is reserved for fireflies", `world.nubi.rot`, and `apply.py cloud-farm-fling`. A future session that follows it would touch the wrong project or the wrong prefix.
- **Fix:** rewrite it with the goal (Fizz the rocket kitten, four candy planets, gravity twist), status, stack (`window.KCP`, port 49313/49323/49333/49343, `FizzsCandyPlanets.exe`), and rules (`kcp:` prefix, `world.fizz.rot` world convention, one step function for flight/preview/predictShot/gem arcs, gold reserved for golden gems and HUD stars, `python3 shared/daily-mobile/apply.py kitten-candy-planets`).

### P3-1 — the gravity badge shows "0.8 g" for Sprinkle Moon (g = 0.85)
- **Where:** `game/js/render.js:471`: `g.fillText(gk.toFixed(1) + ' g ' + gn, …)`.
- **Repro:** start a run on Sprinkle Moon and look at the HUD badge. It reads "0.8 g normal". `(0.85).toFixed(1)` rounds down because of binary floating point. Cotton-Candy Nebula reads "1.0 g normal", so two planets labelled "normal" show different numbers. Loops will also show values like 0.8/0.5 that do not match MECHANICS.md.
- **Fix:** show two decimals without trailing zeros: `String(+gk.toFixed(2)) + ' g ' + gn` ("0.85 g normal", "0.6 g floaty", "1.3 g heavy", "1 g normal"). Another option is to keep one decimal and round explicitly with `(Math.round(gk * 10 + 1e-9) / 10).toFixed(1)`, which gives "0.9".

### P3-2 — the Go module is still named after the farm game
- **Where:** `app/go.mod:1`: `module nubisfarmfling`.
- **Repro:** `head -1 app/go.mod`. It does not change the exe name or behaviour (`tools/build.sh` passes `-o FizzsCandyPlanets.exe`), but it is a visible leftover.
- **Fix:** change it to `module fizzscandyplanets`. No imports refer to the module name.
- Everything else in `app/main.go` is clean: the header comment, `%APPDATA%\FizzsCandyPlanets\data`, the WebView2 data path `%LOCALAPPDATA%\FizzsCandyPlanets\WebView2`, the single-instance mutex `Local\FizzsCandyPlanets.SingleInstance`, the window and message-box titles, and ports 49313/49323/49333/49343 (used by no other daily game). `tools/build.sh` and `app/app.manifest` are clean too.

### P3-3 — internal farm names in the code (no player-visible text)
- **Where:** `game/js/world.js:60` (`CONFIG.R_NUBI` alias), `game/js/render.js:26,36,93,208,241,342,373` (`CROP_X`, `crops`, `leafPulse`, `drawCrows`), `game/js/render.js:391` (comment "crossfade between seasons"), `game/js/ui.js:163` and `game/js/assets.js:5,191,237` (`SEASONS`, `warmSeason`, `trimSeasons`, `slot.season`), the `'rain'` frame name for the landed cheer (`world.js:651`, `render.js:288-297`, `assets.js:11`, `fizz_rain.svg`), and the header comments of `tests/visual/capture.js:2-5` (sizes 1.0/1.4/1.7, rain, winter snow).
- **Repro:** run `grep -rniE "nubi|crop|crow|season|rain" game/js`. None of these strings reach the screen. The visible text in `index.html`, `ui.js`, `render.js` and `manifest.webmanifest` is all candy-planet wording, and no farm words appear (Nubi, farm, crops, watering, firefly, season, puff up, cloud, rain, crow, hay, bale).
- **Fix (optional, hygiene):** rename `crops` → `treats`, `CROP_X` → `TREAT_X`, `drawCrows` → `drawMeteors`, `leafPulse` → `gemPulse`, `SEASONS` → `PLANETS`, and drop `R_NUBI` once `render.js:530` uses `C.R_FIZZ` only. Keep the `rain` frame key or rename it to `cheer` in assets, world and render together. Update the comments in `tests/visual/capture.js` to match.

## Not verified
- Real iPhone/iPad Safari (touch is emulated through CDP, and safe-area insets are faked on `#safeProbe`).
- Audio by ear (all runs are `?mute=1`).
- The exe on Windows.
