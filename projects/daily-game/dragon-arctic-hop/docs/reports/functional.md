# Functional QA: Ember's Aurora Hop (2026-12-24)

## Results
| Suite | Result |
|---|---|
| `node tests/e2e/functional.js` (full, 60 s soak) | **151 passed, 0 failed** (exit 0) |
| `node tests/unit/run.js` | **34/34 passed** |
| `node shared/daily-mobile/test_extras.js projects/daily-game/dragon-arctic-hop` | **EXTRAS PASSED** (28 checks) |

Bot runs at speed 16:
- Skill 1 on Easy and on Normal: reached **level 4** (all four planets done, round 2 started) with no game over and no errors.
- Hard at skill 0.3 (clumsy soak, 60 s): 20 games, scores 22 to 228. The furthest it got was **level 1** (planet 2). That is expected for a weak bot.
- Bot runs never saved a best score, and the particle count stayed at or under 260.

## Test-suite fixes (tests/ only)
- `chromium.launch()` now runs with no options, as the brief asks. Because of that, the day/night brightness check now reads pixels from a screenshot. Over `file://` the game canvas is tainted, so `getImageData` threw and crashed the suite at the first night check.
- The suite's step 8 used to run `test_extras.js` against **`frog-rain-song`**, a leftover from the fork. That meant it checked the wrong game. It now targets `dragon-arctic-hop`.
- New checks:
  - Space on a focused Play / Resume / Play Again / Menu button starts or acts exactly once and never adds a hop.
  - Pause → Restart.
  - `blur` and `visibilitychange` auto-pause, and coming back stays paused.
  - A 4000×3000 **JPEG** comes out as a 1600×1200 JPEG.
  - A 1920×1080 DPR2 layout.
  - On touch: two quick taps give a double hop (the double-tap zoom guard does not block it).
  - No rotate prompt when the phone is held sideways. Turning portrait → landscape removes the prompt and the canvas fills the screen.
  - With a fake 47 px notch inset, the canvas HUD (hearts) moves inside it.
  - Can a skilled bot reach planet 4 at speed 16, on Easy and on Normal?

## Issues
No P1 or P2 issues found. Every functional requirement in the brief passes.

### P3-1: blur in "ready" does not pause
- **Repro:** start a game and don't tap (Ember hovers). Switch apps or tabs, then come back. The game is still in `ready` and there is no pause screen.
- **Where:** `game/js/main.js:207`, `:209`. Both use `if (this.mode === 'playing')`.
- **Impact:** low. The world doesn't scroll in `ready`, so nothing is lost. The behaviour just doesn't match the other pause paths: Esc/P do pause in `ready`, and `pause()` itself accepts it.
- **Fix:** in both places, use `if (this.mode === 'playing' || this.mode === 'ready') this.pause();`.

### P3-2: `_skyTop()` retries a failing `getImageData` every frame over file://
- **Repro:** open `game/index.html` directly (double-click it, `file://`). The sky tile taints the scratch canvas, so `getImageData` throws. The `catch` returns `null` and caches nothing, so every frame redoes the `drawImage` and throws again.
- **Where:** `game/js/render.js:666-676`.
- **Impact:** a small per-frame cost, only on `file://`. GitHub Pages and the exe (served over http) are not affected.
- **Fix:** cache the failure. Use `if (key in this._skyTopC) return this._skyTopC[key];` at the top, and set `this._skyTopC[key] = null` in the `catch`.

### P3-3: picker rejects files whose MIME type is empty
- **Where:** `game/js/assets.js:76`, `/^image\//.test(file.type)`.
- **Impact:** some file pickers (Files app or cloud providers on iOS, some Windows shells) report `file.type === ''` for real images. The child then sees "Please choose a picture file" for a valid JPG.
- **Fix:** accept `file.type === ''` when the name ends in `.png/.jpe?g/.gif/.webp/.heic`, and let `img.onerror` catch real garbage. That path already shows "could not be opened".

### P3-4 (nit): duplicate comment in the Go wrapper
- **Where:** `app/main.go:218-220`. Two comments say the same thing about the fixed ports.
- **Fix:** delete one.

## app/main.go review
No functional bugs found. Checked:
- **Key/value store:** keys are validated (`^[A-Za-z0-9_-]{1,64}$`). The game passes keys without the `eah:` prefix to the native store, so they match. Values are capped at 12 MB. Writes are atomic (tmp + rename), behind a mutex.
- **Single instance:** a mutex plus bringing the existing window to the front.
- **Ports:** fixed ports 49913/23/33/43, falling back to any free port.
- **Server:** loopback only, sends `no-store`.
- **No WebView2:** falls back to the default browser.
- **Fullscreen:** uses WINDOWPLACEMENT, so a maximized window comes back correctly. Its calls go through `w.Dispatch`.
- **Quit:** also goes through `w.Dispatch`.

Note, not a bug: WebView2 may not report `document.hidden` when the window is minimized. The `window.blur` handler covers this, since focus is lost on minimize.
