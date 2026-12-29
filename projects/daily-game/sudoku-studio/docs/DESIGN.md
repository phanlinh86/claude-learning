# Sudoku Studio — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace `window.SDK`. Storage prefix `sdk:`. Exe `SudokuStudio.exe`, port 47702.
Wrapper, storage and the shared mobile layer come from `../penguin-candy-chime` (proven); everything else is new.
Fantasy in one sentence: **it must FEEL like a quiet, beautifully printed puzzle book that never runs out — and you
decide the shape of the page.**

## 1. Lessons from good sudoku apps (keep / change)
| Reference idea (classic newspaper sudoku, popular mobile sudoku apps) | Keep | Change for us |
|---|---|---|
| 9×9 only | ✘ | any box w×h with w,h ∈ 2…5 and w·h ≤ 16 (4×4 … 16×16 grids) |
| Unique solution, graded by the logic needed | ✔ | grade by techniques actually needed (singles → pairs/pointing → advanced) |
| Big number pad + Notes + Erase + Undo + Hint | ✔ | hint explains the technique in one line ("Only 7 fits in this row") |
| Highlight row/col/box + same digit | ✔ | soft tints, never colour-only (also a thicker border on the selected cell) |
| 3 mistakes = game over | optional | default **Off**; "Show" or "3 strikes" in Settings |
| Ads, streak nags | ✘ | none |
| Static backgrounds | ✘ | very calm ambient motion per theme, paused during typing bursts |

## 2. Grid model and coordinates
- `bw` = box width (columns per box), `bh` = box height (rows per box), `n = bw·bh` (side of the grid, digits 1…n).
- Cells indexed `i = r·n + c` (row-major), `r, c ∈ 0…n−1`. Box of a cell: `b = floor(r / bh)·(n / bw) + floor(c / bw)`.
  There are `n/bw` (= bh) boxes across and `n/bh` (= bw) boxes down.
- Values: 0 = empty, 1…n digits. Notes: an integer bitmask per cell, bit `d−1` = note d.
- Allowed sizes: all `(bw, bh)` with `2 ≤ bw, bh ≤ 5` and `bw·bh ≤ 16`: 2×2, 2×3, 3×2, 2×4, 4×2, 2×5, 5×2, 3×3, 3×4,
  4×3, 3×5, 5×3, 4×4. Default 3×3 / Easy.

## 3. Modules (`game/js/`, classic scripts on `window.SDK`, no build step)
| File | Owner | Role |
|---|---|---|
| `rng.js` | mechanics | seeded PRNG `SDK.RNG(seed)`: `next() 0..1`, `int(n)`, `range(a,b)`, `pick(arr)`, `shuffle(arr)`, `fork(name)` |
| `sudoku.js` | mechanics | pure logic (no DOM): `SDK.Sudoku` (see 3.1) |
| `bot.js` | mechanics | `SDK.Bot` human-like auto-solver (3.2) |
| `ambient.js` | mechanics | `SDK.Ambient` calm background particles per theme (3.3) |
| `storage.js` | given | `SDK.Storage` (native bridge or localStorage, prefix `sdk:`) |
| `audio.js` | integrator | synthesized SFX + soft music per theme |
| `board.js` | integrator | DOM board rendering + input |
| `ui.js`, `main.js` | integrator | screens, settings, game state, save/resume, test hooks |
| `extras.js` | shared | Volume slider + Score Card (do not edit) |

### 3.1 `SDK.Sudoku` (pure, deterministic for a seed)
```
SIZES                                   // [[bw,bh], ...] allowed, sorted by n then bw
geom(bw, bh) -> { bw, bh, n, cells:n*n, rowOf[], colOf[], boxOf[], units:[[idx...]...] (rows, cols, boxes),
                  peers:[[idx...]...] (each cell's 3(n−1)−… distinct peers), boxCells:[[idx...]] }   // cached per size
solve(grid, bw, bh, limit=2) -> { count, solution|null }   // exact cover / DLX or bitmask backtracking with MRV
generateSync({ bw, bh, difficulty, seed }) -> Puzzle
generate({ bw, bh, difficulty, seed }, onProgress) -> Promise<Puzzle>   // same result as generateSync for the same
                                        // seed, but yields to the event loop every ~12 ms (setTimeout 0) so the
                                        // UI can animate; onProgress(0..1)
Puzzle = { bw, bh, n, difficulty, seed, puzzle:[n*n] (0 = empty), solution:[n*n], givens, grade:{ level, score,
           techniques:{ name: count } } }
grade(puzzle, bw, bh) -> { level:'easy'|'medium'|'hard'|'expert', score, solved:bool, techniques }
           // logical solve with candidate elimination; techniques in increasing cost:
           // 'nakedSingle','hiddenSingle','pointing','boxLine','nakedPair','hiddenPair','nakedTriple','xWing',
           // and 'guess' if logic stalls (expert only)
candidates(grid, bw, bh) -> [mask...]   // legal digits per empty cell (0 for filled)
conflicts(grid, bw, bh) -> [idx...]     // filled cells that clash with a peer (sorted)
nextStep(grid, bw, bh, solution?) -> { idx, digit, technique, unit:{kind:'row'|'col'|'box', index}, text }|null
           // the easiest logical placement available now (eliminations applied internally); text is one short
           // sentence for the hint bubble, e.g. "Only 7 fits in this box." Never null while a solution exists: if no
           // logical step is found, return the solution digit for the most-constrained cell with technique 'reveal'.
digitLabel(d, mode) -> '1'..'16' or '1'..'9','A'..'G' (mode 'letters')
```
**Difficulty targets** (tune; give the final table in MECHANICS.md):
- easy: solvable with naked + hidden singles only; givens ≈ 50–56 % of cells (9×9: 40–45 givens);
- medium: singles only but fewer givens (≈ 40–46 %), or needs pointing/box-line once or twice;
- hard: needs pairs/pointing/box-line (≈ 32–38 % givens on 9×9);
- expert: needs triples/x-wing or is minimal-ish (≈ 27–31 %), may need a guess on 12×12+ only.
- Small grids (n ≤ 6) can't be very hard: use the givens fraction to make the four levels feel different anyway.
- **Performance budget** (Chromium on a laptop; iPhone is ~2× slower): 9×9 any level < 150 ms, 12×12 < 600 ms,
  16×16 < 2.5 s (generate() may stop removing early on a time budget and accept the closest level — set
  `grade.level` honestly). Every puzzle MUST have exactly one solution.

### 3.2 `SDK.Bot`
`new SDK.Bot({ skill: 0..1, seed })`; `bot.next(state) -> { action:'place'|'note'|'erase', idx, digit, delay }`
where `state = { bw, bh, grid, notes, solution }`. It uses `nextStep` (so it solves like a person), sometimes writes
notes first (lower skill = more notes, slower), and at skill < 0.6 makes an occasional wrong placement which it then
erases (to exercise mistake handling). `delay` = seconds a person would take (≈ 1.5–6 s for a 9×9 step at skill 0.5,
scaled by n); the game divides it by `?speed=N`.

### 3.3 `SDK.Ambient` (background canvas behind the board)
`new SDK.Ambient(canvas)`; `setTheme(key, {instant})` with key ∈ `paper`, `sea`, `forest`, `night`; `resize(w,h,dpr)`;
`update(dt)`; `draw()` (draws the theme's pre-rendered background picture `assets/default/themes/<key>.svg` or the
player's custom picture, scaled to cover, plus particles); `burst('win', x, y)` confetti for the celebration;
`setCalm(on)` (fewer, slower particles while the player is typing). Particles: paper = slow dust motes + sun glints;
sea = drifting light caustics/bubbles; forest = falling leaves (pendulum sway, rotation follows the swing); night =
slow twinkling stars + an occasional shooting star. ≤ 60 ambient particles, ≤ 160 with confetti; confetti has
gravity, air drag, flutter (rotation + width squash as it tumbles). Draw at most 30 fps when idle; the board itself
is DOM.

## 4. Art (art agent) — `game/assets/default/`
Original hand-written SVG only (no `<text>`, fonts, scripts, `<image>`, external refs; width/height = viewBox).
| File | viewBox | Notes |
|---|---|---|
| `icon.svg` | 0 0 256 256 | app icon: a 3×3 grid of soft rounded tiles on an opaque full-bleed rounded square (warm cream → peach), a few tiles holding dot-patterns (no text/digits as text — draw digit-like marks as paths only if any) and a pencil. Readable at 32 px. |
| `logo.svg` | 0 0 640 160 | decorative title art (no text glyphs): a row of tiles/pencil/paper motif the HTML title sits on. Transparent. |
| `themes/paper.svg`, `sea.svg`, `forest.svg`, `night.svg` | 0 0 1600 1000 | full backgrounds, drawn to be **covered/cropped** (keep important things away from the edges; the centre 60 % will sit behind the board, so it must be calm, low contrast). paper = warm cream paper with faint grain, a desk-lamp sun patch, a few origami shapes at the edges; sea = teal→blue with soft light rays, distant sailboats at the edges; forest = green canopy light, ferns at the corners; night = indigo→violet sky, moon at a corner, soft hills. |
| `particles/*.svg` | 0 0 32 32 | `mote`, `glint`, `bubble`, `caustic`, `leaf`, `leaf2`, `star`, `shoot`, `confetti` (a rectangle, renderer tints it), `streamer`, `sparkle`. |
| `ui/` icons | 0 0 24 24 | `notes` (pencil), `erase`, `undo`, `redo`, `hint` (bulb), `pause`, `play`, `sound`, `mute`, `settings`, `new`, `check`, `back`, `trophy`, `timer`, `image`; single-colour `currentColor` strokes/fills so CSS can colour them. |

## 5. Board UI (integrator)
- Layout: board as a CSS grid of `n×n` buttons inside a square that fits the safe area; landscape = board left, tool
  bar + pad right; portrait = board top, tools, then pad. Box borders thicker (2–3 px) than cell borders (1 px).
- Cell font scales with cell size; notes are a `bw×bh`-shaped mini grid inside the cell (for n ≤ 9 always shown; for
  n ≥ 10 notes are shown when the cell is ≥ 34 px, otherwise as a dot count).
- Givens bold ink, player digits blue-ish accent, wrong digits (if mistake check on) red with a small dot, hints get a
  soft gold flash. Selected cell: strong outline + tint; same-digit cells: tint; peers: lighter tint.
- Pad: `n` digit buttons (wrap into 2 rows when n > 9 in portrait), each with a small count of remaining placements;
  a finished digit dims. Tools: Notes (toggle), Erase, Undo, Redo, Hint, plus timer and pause in the top bar.
- Celebration: cells ripple from the last placed cell (CSS transform scale wave by distance), confetti burst, then the
  win panel. Completing a row/col/box gives a small shimmer along it + a soft chime.

## 6. Screens
Title (logo, Continue (if a saved game exists), New Game, How to Play, Settings, Change Pictures, best times),
New Game (box width stepper 2–5, box height stepper 2–5, invalid combos disabled with a reason, live mini preview of
the grid shape, difficulty segmented control, Start), Playing (top bar: back/pause, size + difficulty label, timer,
mistakes; board; tools; pad), Pause (blurs the board), Win = `#scrOver` (time, score, best, medal by difficulty+no
hints, stats: size, difficulty, hints, mistakes, notes used), Settings, How to Play, Change Pictures.
Shared ids required by `extras.js`: `#scrOver #overScore #overBest #medal #medalName #overStats #titleIcon
#scrSettings .settings #btnAgain #toast #game` (the ambient canvas is `#game`), `SDK.Audio`, `SDK.Storage`,
`SDK.Game.gameOver()`.

## 7. Audio (synthesized)
Soft wooden "tok" on place (pitch by digit), pencil "scritch" on notes, eraser "fff", undo "whp", error "bonk" (gentle),
unit complete chime (3 notes), hint "ding", win: rising arpeggio + bells; music: very quiet generative piano/pad per
theme (can be off; default on at low level).

## 8. Save / resume, stats
- Current game saved on every move (debounced 300 ms): `sdk:current` = {bw,bh,difficulty,seed,puzzle,solution,grid,
  notes,time,hints,mistakes,undo stack (last 200)}. Continue on the title.
- `sdk:best_<bw>x<bh>_<diff>` = {time, score}; `sdk:stats` totals (games started/won per difficulty).
- Settings `sdk:settings`. Test flags are never saved.

## 9. Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&bw=W&bh=H&diff=easy|medium|hard|expert`;
`window.SDK.debug` → `{ game, mode, getState(), newGame(opts), place(idx,d), solveOne(), solveAll(), setBot(on,skill),
setSpeed(n), setAutoRestart(on) }`.

## 10. Mobile (iPhone / iPad)
`viewport-fit=cover`, safe-area insets, both orientations (no rotate prompt needed: the layout reflows), pointer
events, a `tap()` helper (act on pointerup, ghost-click guard), kid-proofing of zoom gestures, `visibilitychange` →
pause + suspend audio, home-screen icons and manifest, `100dvh` stage. Cells ≥ 24 px on a 390 px wide phone for 9×9;
for 16×16 in portrait on a phone, a pinch-free **zoom toggle** (magnifier button) shows the selected box's
neighbourhood 2× larger.

## 11. Changes after QA (2026-12-29)
From `docs/reports/functional.md`, `visual.md` and `playtest.md`:
- **Score and medals** (playtest): `DIFF_MULT` 1 / 1.6 / 2.8 / 4, `SEC_PER_CELL` 6 / 9 / 16 / 22, par × (n/9)^0.8, −8 % per hint,
  −6 % per mistake, the 10 % floor only counts cells solved without hints; Gold needs ≤ 3 mistakes, Silver ≤ 10. Hint-spamming
  and guessing no longer out-score honest play, and each level pays more per minute.
- **Hint bar** (visual P1-1) sits in the top-bar band and never covers the board; it is truly centred.
- **Compact panels on landscape phones** (visual P1-2): New Game, How to Play, Pause and Solved fit at 844×390.
- **Notes** (visual P1-3): the note font comes from the slot size; below 9 px the notes become a ✎-count badge.
- **Title** (visual P1-4) has a translucent panel so it reads on custom photos; screens use `safe center`.
- **Confetti** now draws on its own canvas (`#fx`, `Ambient {fxOnly}`) above the board; the Solved panel shows at 1.6 s.
- **Board size**: cells up to min(150, max(72, 760/n)) px, board and controls centred together in landscape; portrait board sits
  above the tools; taller pad keys. Clashes have an inset outline + wavy underline, wrong digits a 7 px dot (colour-blind safe).
- **Settings** in two columns on wide screens; theme resets after Back from the New Game preview; Notes flag restyled.
- **Functional fixes**: autorestart works at speed (P1-1); Shift+digit notes read `e.code` (P2-1); a failed 3-strikes game is
  discarded (P2-2); `#btnPlay`, `Game.startGame()`, `Game.gameOver()` for the shared test (P2-3); no swallowed first click
  (P3-1); best time floors like the shown time (P3-2); URL test flags are not saved (P3-3); undo after a "fix" hint restores
  the player's digit (P3-4).
- **Not done:** 16×16 in phone landscape keeps 19 px cells (the Zoom tool covers it); visual P3 polish in `docs/reports/visual.md`.
