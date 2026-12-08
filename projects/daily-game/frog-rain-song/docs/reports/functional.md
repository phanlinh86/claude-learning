# Functional QA: Plink's Rain Song (2026-12-08)

Suite: `tests/e2e/functional.js` (Playwright and Chromium over `file://`). Run it from the project folder with `node tests/e2e/functional.js`. Add `--quick` to shorten the bot soak from 60 s to 15 s. Screenshots go to `tests/out/functional/`.

## Result
**114 passed, 1 failed** (full run, 60 s soak). The one failure is a debug-hook edge case (P3-1 below). It does not happen with URL flags or in normal play.

| Area | Checks | Result |
|---|---|---|
| Boot (title, bot demo, zero console errors) | 3 | all pass |
| Menus: How to Play, Settings and Change Pictures open; the back button and Esc close them; Pause opens with Esc, P or the button and closes with Esc or Resume; Settings from Pause, then Done or Esc, returns to Pause; Main Menu; game over to Menu | 22 | all pass |
| Inputs: Space, ↑, W, Enter and click start the run and hop; touch tap on 4 devices; a second tap in the air gives a double hop; a third tap does nothing; a held key gives one hop; M mutes | 12 | all pass |
| No stray hops: the HUD Pause and Mute buttons (mouse and touch), Resume, "Play upright anyway", Space after clicking Mute (no second toggle) | 10 | all pass |
| Focus and double triggers: Space on a focused How button opens it, not the game; Enter on Play calls `startGame` once; restart lock (Enter or Play Again within 0.7 s ignored); Enter after 0.7 s restarts once and does not hop | 6 | all pass |
| Scoring: note +1 with a note event; first landing +1; the score delta always equals the sum of land, note and clean-chapter bonus events; chapter 2 reached | 4 | all pass |
| Splash costs one heart; a second splash while blinking is free | 2 | all pass |
| Game over: score, best, NEW!, bronze medal, stats ("Notes: 17", "Reached"), HUD hidden | 2 | all pass |
| Best score: saved per difficulty (easy/normal), never lowered; not saved for `?bot=1`, `?speed=2`, `?diff=hard` or `?level=2` runs, or after `debug.setSpeed()` mid-run | 8 | 7 pass, **1 fail** (P3-1) |
| Settings persist across reload (sound, music, Hard); `?mute=1` is never saved and a later normal load is not muted | 3 | all pass |
| Change Pictures: opaque PNG → round sticker (512 px); transparent PNG → "fit"; shape toggle; 4000×3000 → JPEG 1600×1200; `.txt` file → friendly "picture file" error, old picture kept; corrupt PNG → "could not be opened"; pictures survive a reload; custom Plink, note and garden are drawn in play (pixel count on a screenshot); Reset one slot; Reset all; default art comes back | 14 | all pass |
| Layout: 1280×720, 1920×1080, 800×600, phone 844×390 and 390×844 at DPR 3, iPad 1024×768 and 1366×1024 at DPR 2. Each panel fits or scrolls; every button can be scrolled to and is topmost at its centre; no sideways page scroll; HUD on screen; touch targets ≥ 30 px; portrait rotate prompt holds the game, and "Play upright anyway" hides it without a hop | 28 | all pass |
| Soak: `?speed=16&bot=1&autorestart=1&skill=0.3&diff=hard`, 60 s real time | 4 | pass: 10 games, 0 errors, no best saved, particles ≤ 260 |
| `node shared/daily-mobile/test_extras.js projects/daily-game/frog-rain-song` | 28 | all pass |

`app/main.go` review: the bindings `prsStoreAll`, `prsStoreSet`, `prsStoreDel`, `prsFullscreen` and `prsQuit` match `storage.js` and `main.js`. Ports 49213, 49223, 49233 and 49243 are not used by any other game in the repo, with a free-port fallback. Storage keys must match `^[a-zA-Z0-9_\-]{1,64}$`, which blocks path traversal and covers every key the game uses (`settings`, `best_*`, `img_*`, `shape_*`, `volume`). Values are capped at 12 MB. Writes go to a temp file and then a rename. A single-instance mutex is in place. The data folder is `%APPDATA%\PlinksRainSong\data`, with a fallback to TEMP. No problems found.

## Issues

### P1
None.

### P2
**P2-1: the project `CLAUDE.md` describes a different game.** It was copied from Rusty's Acorn Works and still gives Rusty's name, `window.RAW`, the `raw:` storage prefix, ports 48913–48943 and `rawStore*` bindings. Any agent that follows it, as the repo rules require, gets the wrong namespace and prefix. This file caused P3-2.
- Repro: open `CLAUDE.md`. Line 1 reads "# Rusty's Acorn Works (daily game, 2026-11-28)".
- Fix: rewrite it for Plink's Rain Song: `window.PRS`, storage prefix `prs:`, Go ports 49213/49223/49233/49243, bindings `prsStoreAll`/`prsStoreSet`/`prsStoreDel`/`prsFullscreen`/`prsQuit`, exe name, FROG_X 280, SPAWN_X 1300, the 4 chapters and today's status.

### P3
**P3-1: a debug speed change carries over into a new game, and that game can save a best score.** `debug.setSpeed(n)` sets `runTainted` only for the current run. `startGame()` recomputes `runTainted` from the URL only (`main.js:90`). After `PRS.debug.setSpeed(2)` followed by a new game (Play Again, or autorestart without `?speed`), the next run plays at 2× and can save a best. Only a tester can trigger this.
- Repro: load `index.html?mute=1`, run `PRS.debug.setSpeed(2); PRS.debug.startGame()`, hop, set the score, let Plink fall in to end the game. `prs:best_*` is written.
- Fix: in `game/js/main.js:90` use `this.runTainted = this.botMode || this.speed !== 1 || params.has('speed') || params.has('level') || !!this.urlDiff;`.

**P3-2: `extras.js` is loaded with the wrong storage prefix.** `game/index.html:146` has `data-prefix="raw:"`, which is Rusty's prefix. Volume normally goes through `PRS.Storage` (`prs:volume`), so this works today. But the extras' localStorage fallback (used before the native app's async store loads, or if `PRS.Storage` is missing) reads and writes Rusty's `raw:volume`, a key that other games share on the same GitHub Pages origin.
- Fix: `<script src="js/extras.js" data-ns="PRS" data-prefix="prs:"></script>`.

**P3-3: stale comment in `game/js/storage.js:2`.** It says `%APPDATA%\RustysAcornWorks\data`; the real folder is `PlinksRainSong`. Fix the comment.

**P3-4: some menu buttons are small on short desktop windows.** These are mouse-only cases; touch devices passed with ≥ 30 px targets. At 800×600 the difficulty buttons are 26 px tall, Reset best 22 px, and Change Pictures "Choose…", "Reset", "Whole picture" and "Round" 20–22 px. At 1280×720, "Whole picture" and "Round" are 28 px. Screenshots: `tests/out/functional/layout_desktop_800_600_*`.
- Fix (optional): `style.css`: add `.seg button,.slot .btn,.slot .shape button{min-height:30px}`. On the iPad 1024×768 the shared extras' volume −/+ buttons render 31 px tall (36 px CSS, scaled). That is fine but below the 44 pt Apple guideline; it is shared code, so leave it.

**P3-5: Easy is very forgiving (information for the playtester).** In a headless probe, the bot at skill 0.2 survived 20 minutes (20 chapters) on Easy, and at skill 0.5 or 0.7 it survived 20 minutes on Easy and on 3 of 4 Normal seeds. A random masher tapping twice a second lasts 13–98 s. It fits a 4+ family game, but a careful child may never see a game over on Easy. For the same reason the soak uses `diff=hard&skill=0.3`, so that games finish.

## Not verified
- Real iOS safe-area insets: Chromium cannot emulate `env(safe-area-inset-*)`. The HUD and panels were only checked against the viewport.
- iOS-only touch behaviour: the second-finger `pointerup` path, double-tap zoom and gesture prevention.
- Audio output by ear (the run was muted).
- The Windows exe (the Go file was reviewed only).
