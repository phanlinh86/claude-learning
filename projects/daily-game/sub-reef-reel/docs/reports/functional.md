# Bloop's Reef Reel: functional QA report (2026-12-03)

Suite: `tests/e2e/functional.js` (Playwright, Chromium, game loaded over `file://` like `smoke.js`).
Run from the project folder: `NODE_PATH=$(npm root -g) node tests/e2e/functional.js [section]`. It exits 1 on any FAIL.
Screenshots: `tests/out/func_*.png`. Runtime about 4.5 min (long bot run: 50 s real time at ×16 ≈ 13 simulated minutes; `LONG_RUN_S` changes it).

## What changed in the suite

The scaffold suite tested the candy/wind game. Changes:
- Removed: the gust, windsock and gust-arrow checks (`sWind`), the static HTTP server and the old level names.
- New `sCombo`: combo counting and events, `comboBreak` (only for a combo of 2 or more), the combo carrying past a catch, Inky arriving on the 5th good tap in a row (zone widens to `min(0.6, w×1.5)` at once, swims in from off-screen, smooth arc, ends beside the claw), +10 per catch, no snaps while Inky helps, puffers shooed, a floor change keeps Inky, Inky leaving on a slip, an escape, a snap and after 20 s (wave, off-screen, combo reset), and the combo widget drawing 3 mint bubbles at combo 3 and 5 violet bubbles while Inky helps.
- New `sCurrent`: the current is never 0 and never flips within a floor, `|v|` stays between 0.10 and 0.60, the direction alternates per floor, the rooftop is the strongest floor and the library the weakest, there is no jump at a floor change, the claw sways more the deeper it is, and swimmers drift with the current but never stall.
- Rules now cover Inky's +10 (pink, golden, and mint with Perfect taps). Plain-points checks use shallow reels, so a fifth tap can't bring Inky in and add the bonus.
- Layout now runs at 844×390, 390×844, 1024×768 and 1366×1024 with `hasTouch`/`isMobile` and DPR 2–3. Each env(safe-area-inset-*) value in the CSS is replaced with the real device's value: notch 47/34, landscape 47/21, iPad 24/20. The checks:
  - The HUD, score plate, level pill and combo widget stay inside the safe area.
  - The combo widget doesn't overlap the pill, the buttons, the plate or Bloop.
  - Inky stays inside the screen and the water.
  - Panels either fit or scroll with every button reachable.
- New checks in the menus, input and long-run sections:
  - Menus: the Score Card opens from game over, Close and Esc both close it, and opening it doesn't restart the game.
  - Menus: the game over stats show Inky visits and the best combo.
  - Input: each real-time Space tap counts one combo step.
  - Long run: the bot reaches combo 5 or more, Inky visits at least 3 times, and Inky never leaves the water.
- Two keyboard menu checks now wait for `UI.show()`'s 30 ms focus timer instead of sleeping 80 ms. They failed once under load (see issue 3).
- A file:// `requestfailed` listener replaces the old 404 check.

## Results (final run)

| Section | Checks | Result |
|---|---|---|
| boot | 7 | PASS |
| menus (mouse / keyboard / pause / game over / Score Card) | 28 | PASS |
| menus (touch) | 11 | PASS |
| input (Space / ArrowDown / S / Enter / mouse, reel taps, blur, hidden) | 21 | PASS |
| touch input (hold, 2 fingers, reel tap, Pause with 2nd finger) | 6 | PASS |
| rules (points 10/20/30/50, +5 Perfect, +10 Inky, floor clear, snaps, best score) | 33 | PASS |
| combo + Inky | 21 | PASS |
| gentle current | 11 | PASS |
| all floors + loop | 9 | PASS |
| mute + settings persistence (`brr:` keys) | 9 | PASS |
| settings (volume, sound, music, difficulty, full screen, storage prefix) | 19 | PASS |
| focus / double-trigger | 11 | PASS |
| Change Pictures (PNG, JPEG, .txt, broken PNG, 6000×4000, shape, reset, reset all, reload) | 18 | PASS |
| layout: 4 devices × (safe area, overlap, Inky, 6 panels) + rotation | 94 | PASS |
| low power 30 fps | 2 | PASS |
| long bot run ×16 (13.4 sim min, floor 18, max combo 12, 21 Inky visits, 104 particles max) | 8 | PASS |
| no missing files | 1 | PASS |
| **e2e total** | **308** | **308 passed, 0 failed** |
| `node tests/unit/run.js` | 39 | 39/39 PASS |
| `node ../../../shared/daily-mobile/test_extras.js .` | 28 | EXTRAS PASSED |

Stability: three full runs. The first had 4 FAILs: one was a bug in the test, two were the focus-timer race (issue 3), and one was a single `page.tap` timeout in `sFocus` that didn't happen again in isolation or in two more full runs. Runs 2 and 3 were both 308/308.

## Issues

No P1 issues. Nothing blocks play.

### 1. P2: the level pill in portrait shrinks to about 8 px text on a notched iPhone
- Repro: 390×844 with a 47 px top inset (any notched iPhone in portrait). See `tests/out/func_iphone_portrait_390x844_play.png`: the pill is 16 CSS px tall (101 to 117), and "Sandy Cellar" is drawn at about 11.5 logical px, which is about 8 CSS px. That is hard for a parent to read and makes the floor progress dots tiny.
- Cause: `game/js/render.js:807-808` (`pillRect`). The space for the pill is measured down to the old windsock's knob, `L.surfaceY - 62 * SOCK_K * sockScale() - 3`, which is about 49.5 logical px above the balcony. The combo widget that replaced the windsock only reaches `surfaceY - 43 * SC` (`comboPos` y − ik/2 − 5·SC, render.js:469-475). Measured: a gap of about 4 CSS px (≈ 6 logical px) between the pill's bottom (117) and the widget's top (121). The room is about 23 logical px, so `PK = h/28` ≈ 0.82 scales the font down.
- Fix: measure down to the combo widget's real top, and tighten the two gaps:
  `const comboTop = this.comboPos(w)[1] - 21 * this.sockScale() - 2, y = btnB + 2;` and use `comboTop` in place of `sockTop`. The room grows from about 23 to about 29 logical px, so `h = 28·K` and full-size text. Also rename the leftover `SOCK`/`SOCK_K` and the "windsock" comments at render.js:30, 794-795 and 806.

### 2. P3: "Got it!" and other claw texts overlap Inky
- Repro: `PR.debug.helper()`, then catch a shell (`tests/out/func_iphone_portrait_390x844_inky.png`). Inky floats at claw + (−70, −30) (world.js:962-963). The reel texts ("Got it!", "Perfect!") start just above and left of the claw (render.js:223, `say(...)` at `hk.y - 30`), so the text sits on Inky's head.
- Fix: while `w.helping()`, move the reel text to the side away from Inky (`sx = hk.x - w.helper.side * 40`), or raise it by about 50 px.

### 3. P3: menu keyboard focus arrives 30 ms late, so an early Enter or Space is lost
- Repro: on a busy page (first seconds after load), focus How to Play and press Enter, then press Enter again at once. Sometimes nothing happens (seen in run 1: `closedEnter:false` and `opened:false`).
- Cause: `game/js/ui.js:112` focuses the screen's main button in `setTimeout(…, 30)`. Until then focus is on the hidden button you came from, which is then dropped to `<body>`, and `main.js:191-219` ignores Enter outside play.
- Fix: focus right after the screen is unhidden (`first.focus({ preventScroll: true })` with no timer; the element is displayable at that point). Or, in the keydown handler, when `ui` is a menu screen and `document.activeElement === document.body`, run the screen's main button for Enter or Space.

### 4. P3: combo widget and world disagree on how many bubbles there are
- `render.js:472` hard-codes `n = 5`, while the world uses `CONFIG.helperCombo` (world.js:68, 929). Changing the CONFIG value would make the widget show the wrong count.
- Fix: `const n = (PR.CONFIG && PR.CONFIG.helperCombo) || 5;`.

### 5. P3 (dead path): `helperLeave` reason `'over'` can't happen
- A snap is impossible while Inky helps (world.js:912). When Inky isn't helping, `_snap` → `_comboBreak` (world.js:722) runs first anyway, so `_stepHelper`'s `'over'` branch (world.js:1025) and the `reason !== 'over'` sound filter (main.js:286) never run. No harm to the player. Keep them as a guard, but DESIGN/MECHANICS should not list `'over'` as a reason that really happens. (Tested directly: an escape or a snap gives `leave:break`.)

### 6. P3: `app/main.go` review
Reviewed by reading only; the exe wasn't built or run here. The code looks right:
- Data store: key whitelist, atomic tmp+rename, 12 MB cap.
- Single-instance mutex and window restore.
- Full screen saves and restores WINDOWPLACEMENT.
- `no-store` cache header, fixed port 47637 with a free-port fallback.
- Fallback to the user's browser when WebView2 is missing.

Small points:
- `main.go:212-215`: when port 47637 is busy, the random fallback port changes the page origin. In the WebView this only affects the volume, which `extras.js` keeps in `localStorage` and not in the file store, so it's lost on the next run. Fix: have `extras.js` use `PR.Storage` when `ffStoreSet` exists, or try a few fixed ports (47637–47640) before port 0.
- `main.go:226`: the `http.Serve` error is ignored. If the listener dies, the window shows a blank page. Log it, or show `messageBox`.
- `main.go:248`: in the browser fallback, all data lives in that browser's `localStorage` on `127.0.0.1:<port>`. This is fine with the fixed port. With the random fallback port it would be lost too (same fix as the first point).

## Not covered / limits
- Real iOS Safari: the touch, safe-area (simulated by rewriting the CSS), audio unlock and `100dvh` checks all ran in Chromium.
- Voice and music: everything runs with `?mute=1`. Only the settings and audio engine state are checked.
- The Windows exe wasn't built or run.
