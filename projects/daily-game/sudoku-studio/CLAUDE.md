# Sudoku Studio

## Goal
A calm, polished general sudoku (any age) where the player chooses the **box width × height** (2–5 each, grid up to
16×16): 4×4 … 16×16 grids, four difficulties, fresh puzzles with exactly one solution, notes, hints that explain the
next logical step, undo/redo, optional mistake checking, save/resume, best times. Requirement: `REQUIREMENT.md`.
Made with `/build-game` (not random) on 2026-12-29; listed in `../DAILY_GAMES.md`.

## Stack
- `game/`: classic scripts on `window.SDK`, no build step. Pure logic in `sudoku.js` (generator, solver, grader,
  hints), `bot.js` (human-like solver for tests), `ambient.js` (canvas background per theme), DOM board in
  `board.js`, screens/state/input in `main.js`, synthesized sound in `audio.js`, shared mobile layer `extras.js`.
- UI icons are packed into `game/js/icons.js` by `node tools/make_icons.js` (from `assets/default/ui/*.svg`).
- Art from `node tools/art/gen.js`; palette in `docs/art/palette.json` (mirrored in `css/style.css`).
- `app/`: Go + WebView2 wrapper → `dist/SudokuStudio.exe` (port 47702).

## Rules
- Keep all code inside this folder. `docs/DESIGN.md` is the contract between modules.
- Every generated puzzle must have exactly one solution; difficulty must be honest (MECHANICS.md tables).
- Storage keys use the `sdk:` prefix. Test flags (`?mute=1` etc.) are never saved.
- `app/web/`, `build/`, `dist/`, `tests/out/`, `tests/sim/results/` are build outputs (gitignored).
