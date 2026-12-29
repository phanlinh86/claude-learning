# Sudoku Studio — Functional QA report

Date: 2026-12-29 · Suite: `tests/e2e/functional.js` (Playwright, Chromium, `file://`) · Screenshots: `tests/out/functional/`

Run everything: `node tests/e2e/functional.js` (~6 min). Run one or more sections:
`node tests/e2e/functional.js input win`.
Sections: `boot screens resume newgame sizes input bigkeys touch mistakes win settings pictures storage pause layout soak app`.

## Result

| | |
|---|---|
| Full suite | **RESULT: 489 passed, 11 failed** (337 s) |
| `node shared/daily-mobile/test_extras.js projects/daily-game/sudoku-studio` | **EXTRAS FAILED (1)**: 6 PASS, then an exception (`#btnPlay` not found), zero console errors |
| Console / page errors (all sections, incl. the 12-game soak) | 0 |
| Soak | 12 bot games (skill 0.55, speed 60) on 2×2, 3×2, 3×3, 4×2, 4×3: 12/12 solved, the DOM node count did not change for repeated sizes, `stats.errors` stayed empty |

All 11 failures map to issues below: P1-1 (1), P2-1 (1), P2-2 (1), P2-3 (1), P3-1 (1), P3-2 (2), P3-3 (1), P3-4 (1),
P3-5 (1), P3-7 (1, the main.go comment). Each failing test reproduces a real bug. The tests stay in the suite so they go green once the bug is fixed.

### What is covered (and passes)
- Boot, every screen and how you leave it: title, New Game, How to Play, Settings, Pictures (back button and Esc), Pause
  (Resume / Restart / New Game / Settings → back to Pause / Main Menu), Solved, Three strikes (Try again / New puzzle).
- Continue: grid, notes, time, undo **and** redo history come back exactly, both after Main Menu and after a page reload.
  The timer is frozen on the title, a move is saved within 300 ms, and 3 kinds of corrupt `sdk:current` are ignored.
- New Game: all 13 sizes can be reached with the steppers. Each stepper button is disabled exactly when the next size
  would break the rules (w·h > 16, < 2, > 5), and stays a no-op even for a synthetic tap. Disabled buttons have a reason
  tooltip. Presets, difficulty (radio, aria-checked, theme preview) and the preview grid (n×n, thick lines every bw
  columns / bh rows) all work.
- Every size generates. For each one the suite checks n, the cell and pad counts, thick borders (computed border width)
  every bw columns / bh rows, `solve(...,2).count === 1`, the solution matching, a valid sudoku, and that
  `grade.level` matches the difficulty asked for (13/13).
- Input:
  - placing and clearing: click/tap a cell + pad, keys 1–9, the same digit again clears, Backspace/Delete/0/Erase,
    givens are locked (with a toast);
  - movement: arrows wrap around, WASD moves on 9×9, and on 12×12 and 16×16 A–G type 10–16 without moving (S/W still
    move, G > n is ignored);
  - notes: button, N, pad long-press (mouse and real touch), Shift+A;
  - auto-remove notes, on and off, with undo/redo of the removed notes;
  - undo/redo via the buttons, Z/Y, Ctrl+Z/Y, Ctrl+Shift+Z and Meta+Z;
  - hints: H and the button, the explanation in `#hintBar`, the hint count, fixing a wrong digit;
  - the pad: remaining counts, a finished digit dims;
  - HUD clicks leave the board alone, drag-select works;
  - touch (390×844, DPR 3): one tap = exactly one action on steppers, pad, Notes, Undo and Hint.
- Mistakes:
  - Off: no red, no counter, but rule clashes still show on both cells;
  - Show: red cell + "Mistakes 1", the red goes when erased;
  - 3 strikes: 0/3 → 2/3 → the Three strikes screen, the board is locked, and Try again gives the same seed and puzzle
    with 0 mistakes.
- Win:
  - the bot (0.9 / speed 60) solves 9×9;
  - the Solved panel shows time, score, medal and stats;
  - bests: `sdk:best_3x3_easy` is saved, NEW! appears only when the score improves, the best is kept on a worse game,
    and bests are stored per size + difficulty;
  - `sdk:current` is cleared after a win;
  - the restart lock works for both Enter and Next Puzzle (0.7 s), and Enter gives the next seed;
  - unit shimmer, `sdk:stats`, the title "Puzzles solved" line and a 16×16 win all work.
- Settings:
  - every toggle and segment is saved and comes back after a reload; the live effects work (theme fixed/auto →
    `body[data-theme]`, letters on the pad and cells, timer hidden, same-digit highlight, `SDK.Audio` sfx/music/muted);
  - `?mute=1` is never saved, and Reset best times works.
- Pictures:
  - every theme slot takes a PNG (through the file chooser and through `setInputFiles`) and passes it to the ambient
    background;
  - a .txt file and a broken PNG are refused with a message;
  - a 4000×3000 picture is stored as 1333×1000 JPEG (44 KB);
  - per-slot Reset and Reset all work, and pictures survive a reload.
- Storage:
  - `setItem` throwing → "Could not save the picture" and the slot stays Default; settings, moves and a win still work;
  - with `localStorage` blocked at boot the game still starts and plays.
- Pause:
  - Esc and P pause and resume; the timer stops while paused; digits are ignored while paused;
  - a hidden tab pauses and saves, and the Pause panel is shown on return; window blur pauses (but not while the test
    bot plays);
  - hiding the tab while Settings is open keeps Settings open.
- Layout: 7 viewports (390×844, 844×390 at DPR 3, 1024×768, 1366×1024, 820×1180 with touch, 1280×720, 1920×1080) ×
  9×9 / 6×6 / 12×12 / 16×16:
  - board, top bar, tools and every pad button are on screen, nothing overlaps, no sideways overflow;
  - pad buttons are ≥ 30 px and cells ≥ 20 px, except 16×16 on a phone, where Zoom appears and works (bigger cells,
    the board scrolls, the selected cell is in view, the pad stays on screen);
  - all 8 panels fit or scroll, and every button in them can be reached.
- `app/`: port 47702 with a free-port fallback, names (window title, `%APPDATA%\SudokuStudio\data`, WebView2 folder,
  mutex, go.mod, build.sh → `dist/SudokuStudio.exe`), no names left from the template, the bridge functions match
  `storage.js` and `main.js`, every key passes the key regex, the 12 MB cap, atomic writes, MIME types, `no-store`;
  manifest: name, asInvoker, PerMonitorV2, Common Controls v6.

## Issues

### P1-1 `?autorestart=1` never restarts at speed > 4 (the soak/playtest hook is dead)
Repro: `index.html?mute=1&autostart=1&bw=2&bh=2&bot=1&speed=60&autorestart=1` → one win, then the game sits on the
Solved panel for good (`stats.games` stays at 1).
Cause: `main.js:391` schedules `again()` after **400 ms** when `speed > 4`, but `again()` (`main.js:398`) refuses
anything earlier than **700 ms** after `overAt` (the restart lock). The call is dropped and never retried.
Fix (main.js:391):
```js
if (this.autoRestart) setTimeout(() => { if (this.mode === 'over') this.again(); }, this.speed > 4 ? 750 : 3000);
```
Test: `soak: ?autorestart=1 at speed 60 keeps playing`.

### P2-1 Shift+digit notes don't work on a real keyboard
Repro: select an empty cell and press Shift+5. Nothing happens. `e.key` is `"%"` (US layout), so `/^[1-9]$/` never
matches (`main.js:583`). The rule is documented in How to Play and in the brief.
Fix (main.js:582–583): read the physical key.
```js
let d = 0;
const dm = /^(?:Digit|Numpad)([0-9])$/.exec(e.code || '');
if (/^[1-9]$/.test(k)) d = +k;
else if (dm && +dm[1] > 0) d = +dm[1];                    // Shift+1 → e.key "!" but e.code "Digit1"
else if (/^[a-gA-G]$/.test(k) && g.n > 9) d = 10 + k.toUpperCase().charCodeAt(0) - 65;
```
(Keep `Backspace/Delete/0` before it, as now, so Shift+0 doesn't erase.) Test: `input: Shift+digit writes a note`.

### P2-2 Three strikes → Menu does not discard the failed game
Repro: set Mistakes = 3 strikes, make 3 mistakes, press **Menu**. The title shows **Continue**, and that game resumes
at 3/3 mistakes (the next wrong digit ends it at once).
Cause: `main.js:519` clears `sdk:current`, then `goTitle()` (`main.js:83`) calls `saveNow()`, which writes the game
straight back because `g.done` is false.
Fix (main.js:519):
```js
T('btnFailMenu', () => { this.g = null; S().del('current'); this.goTitle(); });
```
Related (P3): `fail()` (`main.js:394`) also saves the failed game. A reload while the Three strikes panel is up gives
the same 3/3 Continue. Add `this.g.done = true;` before `saveNow()` there, or skip the save.
Test: `screens: Three strikes → Menu → title (game discarded)`.

### P2-3 The shared `test_extras.js` cannot run on this game (no `#btnPlay`, `Game.startGame()`, `Game.gameOver()`)
`node shared/daily-mobile/test_extras.js projects/daily-game/sudoku-studio` → 6 PASS, then
`page.click: Timeout … waiting for locator('#btnPlay')`. 63 of the 64 other daily games have these. DESIGN §6 also
lists `SDK.Game.gameOver()` as required.
Fix: add two thin methods to `Game` in main.js (next to `again()`):
```js
startGame() { return this.newGame({ bw: this.settings.bw, bh: this.settings.bh, diff: this.settings.diff }); },
// shared harness: end the round as a win (start one first if the player is still on a menu)
async gameOver() { if (!this.g || this.g.done || this.mode !== 'playing') await this.startGame(); SDK.debug.solveAll(); },
```
In index.html rename the title's `btnNew` to the shared id `btnPlay` (and the `T('btnNew', …)` line in main.js:490).
The harness clicks it, which opens the New Game screen, and then calls `gameOver()`. That's why `gameOver()` starts a
game itself when none is being played. Test: `boot: DESIGN §6 SDK.Game.gameOver() exists`.

### P3-1 Clicks in the first 0.7 s after page load are swallowed
Repro: reload, then click any title button within ~0.7 s (e.g. Pictures at 208 ms). Nothing happens.
Cause: `tap()` (`main.js:484`) starts with `let last = 0`, and right after a load `performance.now()` is < 700, so the
ghost-click guard `performance.now() - last < 700` (`main.js:486`) drops the click. Touch is fine (pointerup), but mouse
and keyboard are hit, and so are fast players on a fast PC and the Windows app.
Fix (main.js:484): `let last = -Infinity;`
Test: `pictures: a click in the first 0.7 s after page load is not swallowed`.

### P3-2 Solved panel: "Time" and "Best time" disagree by one second
Repro: win in 100.6 s on a size with no best yet → `Time 1:40`, `Best time: 1:41`. Seen naturally too: `4:00` / `4:01`.
Cause: `overTime` uses `fmtTime(g.time)` (floor, `main.js:382`), but the best stores `Math.round(g.time)`
(`main.js:372`).
Fix (main.js:372): store the same whole seconds that are shown.
```js
const secs = Math.floor(g.time);
const best = { time: prev ? Math.min(prev.time, secs) : secs, score: prev ? Math.max(prev.score, score) : score };
```
Tests: `win: on a first win "Time" and "Best time" show the same value`, `win: time 100.6 s → …`.

### P3-3 Test URL flags are saved as the player's choice
Repro: open `?autostart=1&bw=2&bh=2&diff=expert` once. `sdk:settings` now has `bw:2, bh:2, diff:'expert'`, so the
next normal visit's New Game opens on 4×4 Expert. CLAUDE.md says test flags are never saved.
Cause: `newGame()` always writes `settings.bw/bh/diff` (`main.js:160`). The autostart path (`main.js:49–51`) goes
through it.
Fix: pass a flag from the autostart call and skip the save:
```js
// main.js:51
await this.newGame({ bw, bh, diff, seed: …, fromUrl: true });
// main.js:160
if (!o.fromUrl) { this.settings.bw = bw; this.settings.bh = bh; this.settings.diff = diff; this.saveSettings(); }
```
(Also keep `again()` / Try again from saving when the game came from the URL: store `this.g.fromUrl` and pass it on.)
Test: `settings: ?autostart&bw&bh&diff test flags are not saved`.

### P3-4 Undo of a "fix" hint loses the player's wrong digit
Repro: place a wrong 2, press Hint ("This 2 is wrong; it should be 1."), then press Undo. The cell becomes **empty**
instead of showing the 2 again.
Cause: `hint()` sets `g.grid[st.idx] = 0` (`main.js:292`) before `place()` records the undo step, so the step remembers
0.
Fix (main.js:292–293): let `place()` record the real previous value. Drop the zeroing line; `place()` already
overwrites the cell. The `grid[i] === d` early-return doesn't apply, because a fix always has a different digit.
```js
// if (st.technique === 'fix') { g.grid[st.idx] = 0; }   ← remove
this.place(st.idx, st.digit, 'hint');
```
Test: `input: undo of a "fix" hint restores the player's digit`.

### P3-5 16×16 in phone landscape (844×390) has 19 px cells
Zoom is offered there and works, so it can be played. But the brief allows < 20 px only in portrait. The board is
limited by height: the top bar takes ~58 px above the board and the side column (`#side`) is only ~250 px wide, which
leaves a large empty gap between the board and the side column (see `tests/out/functional/layout_844x390_16.png`).
Fix idea (main.js:453 / style.css): in landscape with `vh < 431`, let the board use the full height and put the top bar
over the side column only:
```css
@media (max-height: 430px) { body.land #play { grid-template-areas: "board top" "board side"; grid-template-rows: auto minmax(0,1fr); } }
```
and in `resize()` use `top = ins.t + 8` for the board's height budget when `land && vh < 431` (the board then gets
~370 px → 22 px cells). Test: `layout 844x390 16×16: cells < 20 px …`.

### P3-6 The Notes tool's "OFF/ON" flag sits on top of the pencil icon
Visible in `layout_844x390_16.png` and on all tool sizes: `.tool-flag` is absolutely placed at the top right
(`style.css:229`) inside a button whose icon is centred, so "OFF" overlaps the pencil ("9FF" look).
Fix (style.css:229):
```css
.tool-flag { position: absolute; top: 2px; right: 3px; font-size: 8px; line-height: 1; padding: 1px 3px; border-radius: 6px; background: var(--panel); }
```
or put the flag after the label (`<span>Notes</span><b class="tool-flag">`, static, `margin-left: 3px`).

### P3-7 Small code nits (review only)
- `main.js:575`: `if (mv && !(g.n > 9 && 'asd'.includes(k) && false))` is dead code (`&& false`). The real guard is the
  next line. Simplify:
  ```js
  if (mv && !(g.n > 9 && (k === 'a' || k === 'd'))) { e.preventDefault(); this.moveSel(mv[0], mv[1]); return; }
  ```
- `app/main.go:5`: the comment says "an HTML5 canvas game". The board is DOM; only the background is a canvas. Change
  it to "an HTML5 game (../game)". (This is the `app: header comment …` test.)
- `redo()` (`main.js:282`) drops `rec.mistake` from the record it pushes back onto undo. It's harmless today (nothing
  reads it), but it will matter if mistakes ever become undoable.

## test_extras.js output
```
PASS index.html loads extras.js with data-ns  SDK
PASS Settings has a Volume slider
PASS slider + "+" button → 50 %  50
PASS Audio chain has the user volume gain, set to 0.5
PASS volume is saved across a reload
PASS back to the title after Settings
FAIL exception  page.click: Timeout 30000ms exceeded. | waiting for locator('#btnPlay')
PASS zero console errors
EXTRAS FAILED (1)
```
The volume slider passes. The Score Card button appears on the Solved panel (checked in the `win` section). The rest of
this script (the card itself and the phone/tablet fit) is blocked by P2-3.
