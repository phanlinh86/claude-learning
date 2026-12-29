# Sudoku Studio

Requested by the user on 2026-12-29: "I want to make a sudoku game, user can choose the width and height."
Clarified: a **general sudoku** (any age, not the kids' education series), and width × height means the **box size**:
boxes `w` wide × `h` high make a `(w·h) × (w·h)` grid with digits 1 … w·h, so every puzzle is a real sudoku.

## Pitch
A calm, polished sudoku for phone, tablet and desktop where you build your own puzzle shape: pick the box width and
height (2×2 → a 4×4 warm-up, 3×2 → 6×6, 3×3 → the classic 9×9, 4×3 → 12×12, 4×4 → a 16×16 marathon) and a difficulty,
and Sudoku Studio generates a fresh puzzle with exactly one solution.

## Core loop
- New Game: choose box width (2–5) and box height (2–5) with w·h ≤ 16 (a live preview shows the grid shape), and a
  difficulty (Easy, Medium, Hard, Expert). The puzzle is generated on the spot (a short "drawing your grid…" moment).
- Tap/click a cell, then a number on the pad (or type it). Fill every cell so each row, column and box holds every
  digit once.
- Tools: pencil notes, erase, undo/redo, hint (explains the next logical step and fills it), optional mistake check.
- Highlights: the selected cell's row, column and box, every cell with the same digit, conflicts in soft red, and a
  number on the pad dims when all of that digit are placed.
- Finish: a celebration (the grid ripples, confetti), time, score, best time per size and difficulty.

## Controls
- Touch / mouse: tap a cell, tap a pad number; long-press a pad number (or the Notes toggle) for notes.
- Keyboard: arrows/WASD move, 1–9 type, for grids above 9 the digits 10–16 are typed as A–G (shown as 10–16 by
  default, letters as an option); 0/Backspace/Delete erase, N toggles notes, Z/Ctrl+Z undo, Y/Ctrl+Y redo, H hint,
  Esc/P pause, M sound, F11 full screen.

## Score, win and lose
- Win: the grid is full and correct.
- Score: base points per empty cell × difficulty multiplier × a time factor, minus a penalty per hint and per
  mistake. Best time and best score saved per (size, difficulty).
- Mistake check modes: Off (relaxed, no red), Show (wrong digits turn red, counted), 3 strikes (third mistake = the
  puzzle is over, with a "Try again" that keeps the same puzzle).

## "Levels"
Sudoku has no levels; the four difficulties each get their own studio theme (background and colours):
Easy · Morning Paper (cream paper, soft sunlight), Medium · Seaside (teal-blue, drifting light), Hard · Forest
(green, falling leaves), Expert · Night Studio (indigo, slow stars). Ambient motion is very calm and never distracts.
The theme can also be picked by hand in Settings.

## Customisation
- Settings: sound, music, volume, mistake mode, auto-remove notes, highlight same digits, show timer, digits above 9
  as numbers or letters, theme (auto by difficulty or fixed).
- Change Pictures: the background picture (one per theme) can be the player's own photo.

## Audience and platform
- Everyone (family-friendly, original art and synthesized sound only).
- Browser (GitHub Pages, iPhone/iPad touch, portrait and landscape) + portable Windows 11 exe.
- The current game is auto-saved: closing and reopening resumes it.
