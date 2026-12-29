# Sudoku Studio

A calm, polished sudoku where **you choose the shape of the puzzle**: pick the box width and height (2–5 each) and
the grid becomes (width × height) on each side: 2×2 boxes → a 4×4 warm-up, 3×2 → 6×6, 3×3 → the classic 9×9,
4×3 → 12×12, up to 4×4 → a 16×16 marathon. Four difficulties, and every puzzle is generated fresh with exactly one
solution and graded by the logic it needs.

## Play
- **iPhone / iPad (portrait or landscape) and any browser:** https://phanlinh86.github.io/claude-learning/projects/daily-game/sudoku-studio/game/
  On iPhone/iPad: Safari → Share → **Add to Home Screen** for a full-screen app icon. You can also open `game/index.html` straight from disk.
- **Windows:** run `bash tools/build.sh` to make `dist/SudokuStudio.exe`, a portable exe that uses WebView2. Saves go to `%APPDATA%\SudokuStudio\data`.

| Action | Keyboard | Touch / mouse |
|---|---|---|
| Move | arrows (WASD on grids up to 9×9) | tap a cell (or drag across the board) |
| Place / clear | 1–9, A–G for 10–16; the same digit again clears; Backspace / Delete / 0 | tap a number on the pad |
| Notes | N toggles notes mode; Shift + digit writes one note | Notes button, or long-press a number |
| Undo / redo | Z / Y (also Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z) | Undo / Redo |
| Hint | H | Hint (explains the next logical step and fills it) |
| Pause / sound / full screen | Esc or P / M / F11 | buttons at the top |

**Rules and scoring:**
- Fill every empty cell so each row, column and box holds every digit once. Same digits, the selected row, column and box, and clashes are highlighted.
- **Mistakes** (Settings): *Off* (relaxed: only rule clashes show), *Show* (wrong digits turn red and are counted), *3 strikes* (the third wrong digit ends the try; "Try again" restarts the same puzzle).
- Score = empty cells × 10 × difficulty (Easy 1, Medium 1.6, Hard 2.8, Expert 4) × a time factor against par, minus 8 % per hint and 6 % per mistake. Medals: Platinum (no hints, no mistakes, within par), Gold (no hints, ≤ 3 mistakes, ≤ 1.5 × par), Silver (≤ 2 hints, ≤ 10 mistakes), Bronze.
- Best time and score are saved per size and difficulty. The current game is saved after every move: **Continue** on the title.
- Themes: Easy · Morning Paper, Medium · Seaside, Hard · Forest, Expert · Night Studio (or pick one in Settings). **Pictures** puts your own photo behind the board.

## Build and test
```bash
node tests/unit/run.js            # puzzle engine, bot and background tests (24)
node tests/e2e/smoke.js           # boot, hand play, notes, undo, hint, bot solve, 16×16, 6×6, phone layouts
node tests/e2e/functional.js      # full functional suite (~6 min); one section: node tests/e2e/functional.js <name>
node tests/visual/capture.js all  # screenshot tour → tests/out/visual/ (python3 tests/visual/sheets.py for contact sheets)
node tests/sim/bench.js           # generation time + difficulty tables; tests/sim/playtester.js = independent playtest
node tools/art/gen.js && node tools/make_icons.js && node tools/render_mobile_icons.js   # regenerate art, UI icons, home-screen icons
GOPROXY=direct GOSUMDB=off bash tools/build.sh   # Windows exe (cross-compiles from Linux; needs network for Go modules)
```
Shared mobile layer check (from the repo root): `node shared/daily-mobile/test_extras.js projects/daily-game/sudoku-studio`.

**URL switches:** `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&bw=W&bh=H&diff=easy|medium|hard|expert`.
For tests, `window.SDK.debug` exposes `newGame(opts)`, `getState()`, `place(i, d)`, `solveOne()`, `solveAll(leave)`, `setBot(on, skill)`, `setSpeed(n)`.

## Layout
- `game/`: the web game (classic scripts on `window.SDK`), original SVG art in `assets/default/`.
- `app/`: the Go + WebView2 Windows wrapper (port 47702, single instance).
- `tools/`: art generator, icon packing/rendering and `build.sh`.
- `docs/`: `DESIGN.md` (contract), `MECHANICS.md` (generator, grader, timing and difficulty tables), art sheets and QA reports.
- `tests/`: unit, e2e, visual and sim tests.
