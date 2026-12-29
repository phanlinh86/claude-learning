# Sudoku Studio — Mechanics

Owner: mechanics. Files: `game/js/rng.js`, `game/js/sudoku.js`, `game/js/bot.js`, `game/js/ambient.js`,
`tests/unit/*`, `tests/sim/*`. All are classic scripts on `window.SDK` (no modules, no build step); `rng.js`,
`sudoku.js` and `bot.js` never touch the DOM and run unchanged in a node `vm` sandbox.

## 1. API as implemented (DESIGN §3.1–3.3)

### `SDK.RNG(seed)` (works with or without `new`)
`next()` [0,1) · `int(n)` [0,n) / `int(a,b)` [a,b] · `range(a,b)` · `pick(arr)` · `shuffle(arr)` (in place) ·
`chance(p)` · `fork(name)` (independent child; same parent seed + name → same child). Strings are hashed (FNV-1a);
mulberry32 core.

### `SDK.Sudoku`
Exactly as DESIGN §3.1, plus a few small extras (marked +):

| Member | Notes |
|---|---|
| `SIZES` | the 13 `[bw,bh]` pairs, sorted by n then bw |
| `geom(bw,bh)` | cached `{ bw,bh,n,cells,rowOf,colOf,boxOf,units,peers,boxCells, full }`; `units` = rows, then cols, then boxes; each cell has `3n−1−bw−bh` peers (20 on 9×9) |
| `solve(grid,bw,bh,limit=2)` | `{ count, solution }` — `count` stops at `limit`; clashing givens → `count 0` |
| `generateSync({bw,bh,difficulty,seed})` | Puzzle (below) |
| `generate(opts,onProgress)` | Promise of the **identical** Puzzle; runs the same generator in slices of ≈ 12 ms with `setTimeout(0)` between; `onProgress(0…1)`, last call is `1` |
| `grade(puzzle,bw,bh)` | `{ level, score, solved, techniques }` + `unique`, `givens`, `maxTier` |
| `candidates(grid,bw,bh)` | mask per cell, 0 for filled |
| `conflicts(grid,bw,bh)` | sorted indexes of filled cells that clash with a peer |
| `nextStep(grid,bw,bh,solution?, mode?)` | `{ idx, digit, technique, unit:{kind,index}, text }` or `null` (grid full, or no solution exists). + optional `mode` (`'letters'`) is used for the digits in `text`. + with a `solution`, a wrong entry is reported first as technique **`'fix'`** ("This 5 is wrong; it should be 7.") so a hint is never inconsistent with the player's grid. |
| `digitLabel(d,mode)` | `'1'…'16'`, or with `'letters'` `'1'…'9','A'…'G'`; `0` → `''` |
| + `LEVELS`, `TECHNIQUES`, `TIER`, `isAllowed(bw,bh)`, `bands(n)`, `popcount(m)` | helpers for the UI/tests |

`Puzzle = { bw, bh, n, difficulty, seed, puzzle, solution, givens, grade:{ level, score, techniques }, attempts }`
(`attempts` + = which generator attempt was kept, for diagnostics). `difficulty` is what was asked for, `grade.level`
is the honest grade — in all 2 080 benchmark puzzles they are equal.

Hint texts (one sentence, ≤ 90 chars, English):
`"7 can only go here in this box."` · `"Only 7 fits in this cell."` ·
`"After a pointing pair, 7 can only go here in this row."` (eliminations needed first: pointing pair, box-line
reduction, naked/hidden pair, naked triple, X-wing) · `"No simple step here, so this cell is revealed: 7."` ·
`"This 5 is wrong; it should be 7."`. `unit` is the unit of the single (for naked singles: the cell's box).

### `SDK.Bot`
`new SDK.Bot({ skill, seed })`, `bot.next({ bw, bh, grid, notes, solution })` →
`{ action:'place'|'note'|'erase', idx, digit, delay, technique }` or `null` when the grid is solved.
`'note'` = toggle note `digit` on `idx` (only asked when that note is not set). Order of play: erase any wrong digit →
(skill < 0.6, chance `(0.6−skill)·0.3` per move) place a plausible wrong digit, erased next move → note first with
chance `0.15 + 0.6·(1−skill)` → place. `delay` = `(1.5 + 4.5·(1−skill)) · (n/9)^0.8 · technique factor ·
U(0.4,1.6)` s (9×9 single at skill 0.5: 1.5–6 s; notes ×0.6, placing a noted digit ×0.35, erase ×0.4; technique
factor 1 for singles up to 2.3 for a reveal).

### `SDK.Ambient`
`new SDK.Ambient(canvas, { base:'assets/default/', seed, theme })` · `setTheme(key,{instant})` (paper, sea,
forest, night; 0.8 s smoothstep crossfade of backgrounds, old particles fade out while new ones fade in) ·
`resize(w,h,dpr)` (CSS px; sets `canvas.width/height = w·dpr`) · `update(dt)` (dt clamped to 0.1 s) · `draw()`
(returns `false` when it skipped the frame: ≤ 30 fps while idle, every frame during confetti or a crossfade) ·
`burst('win',x,y)` (confetti + streamers + sparkles, returns how many were made) and `burst('sparkle',x,y)` (+ a
small twinkle for unit completions) · `setCalm(on)` (eases over ≈ 0.3 s to half the particles at 45 % speed; shooting
stars 2.5× rarer) · `setCustom(key, imageOrCanvas|null)` · `particles[]`, `count()`, + `ambientCount()`,
`fxCount()`, `target()`. Images: every particle sprite and theme background is preloaded with `new Image()` from
`base`; a missing/unloaded picture falls back to a gradient (backgrounds) or a drawn shape (particles), and with no
canvas/`Image` (node) everything still simulates. Confetti sprites are tinted through a small offscreen canvas
cache (falls back to filled rectangles).

## 2. Algorithms

**Solver** (`solve`, uniqueness checks, grid filling): depth-first search on bitmasks (row/col/box used-digit masks,
`n ≤ 16` → 16-bit masks, popcount table). Each node propagates naked singles and hidden singles (per unit:
`once/twice` masks; a digit with no place → dead end) until stable, then branches on the cell with the fewest
candidates (MRV). Counting stops at `limit`. A known "hardest" 9×9 solves in < 5 ms; an empty 16×16 fills in a few ms.

**Full grid**: the same solver on an empty grid with a seeded shuffled digit order at every branch (node limit +
deterministic restart with a forked RNG, never needed in practice).

**Logical grader** (`grade`, generator, hints): candidates + techniques in increasing cost —
tier 0 `nakedSingle`, `hiddenSingle`; tier 1 `pointing`, `boxLine`; tier 2 `nakedPair`, `hiddenPair`; tier 3
`nakedTriple`, `xWing`; tier 4 `guess` (place the solution digit of the most constrained cell; only when logic
stalls). Always the cheapest technique that makes progress is applied, then singles again. Because every deduction
is forced, a puzzle that logic alone finishes has exactly one solution — the generator uses this as its fast
uniqueness proof. `level = max(technique level, givens level)`: technique level = hardest tier (0 easy, 1 medium,
2 hard, ≥ 3 expert); givens level = which band (table below) the givens count falls into.
`score` (9×9 scale) = empty cells·81/cells + {0, 20, 45, 80, 120}[hardest tier] + min(20, ½·Σ count·cost of the
advanced techniques).

**Generator** (deterministic for `(bw, bh, difficulty, seed)`): RNG = `RNG(seed).fork('WxH:level')`; up to N
attempts, each with its own forked RNG:
1. fill a random full grid;
2. **easy/medium**: remove cells in a seeded random order — 180°-symmetric pairs first, then single cells — keeping
   only removals after which logic up to the level's tier cap (easy 0, medium 1) still solves the puzzle; stop at a
   seeded random target inside the level's givens band;
3. **hard/expert** (n ≥ 8): dig the same way with cap 2 (hard) / 3 (expert) as far as it goes, remembering the
   last state inside the band whose hardest technique is ≥ the wanted tier (hard: intersections, expert: pairs);
   if there is none, give cells back (seeded order) toward the target, skipping any cell that would make the
   puzzle easier than wanted;
4. grade it; quality = right level (4) + inside band (2) + wanted technique (1); stop at the first perfect one,
   else keep the best (ties → higher score). Attempts: easy/medium 4 (the first always succeeds), hard/expert
   10 (n ≤ 6), 60 (8×8), 50 (9×9), 30 (10×10), 12 (12×12), 6 (15×15, 16×16).

The budget is a deterministic **work** budget (attempt counts), never wall-clock time, so `generate()` ≡
`generateSync()` on every machine. Generated puzzles never need a guess (expert stops at triples/X-wing), so the
hint button can always explain a logical step.

**Givens bands** (`bands(n)`, [lo, hi] givens). Greedy digging bottoms out at ≈ 25 % givens on 4×4–9×9 but ≈ 32–37 %
on 12×12–16×16, so the bands of the big grids are compressed toward that floor; 4×4 and 6×6 can't need advanced
techniques, so their four levels differ by givens only (DESIGN: "use the givens fraction").

| n | Easy | Medium | Hard | Expert |
|---|---|---|---|---|
| 4 (16 cells) | 9–10 | 7–8 | 6 | 4–5 |
| 6 (36) | 19–21 | 15–17 | 12–14 | 9–11 |
| 8 (64) | 32–36 | 26–29 | 21–24 | 19–20 |
| 9 (81) | 41–45 | 33–37 | 26–30 | 23–25 |
| 10 (100) | 50–56 | 41–47 | 36–40 | 32–35 |
| 12 (144) | 72–80 | 60–68 | 52–58 | 46–50 |
| 15 (225) | 113–126 | 99–110 | 88–96 | 81–86 |
| 16 (256) | 128–143 | 113–125 | 100–110 | 92–97 |

## 3. Measured results

`node tests/sim/bench.js 40` (seeds 1001–1040 per cell; Node 22 on the dev container — Chromium's V8 is the same
engine; budget: 9×9 < 150 ms, 12×12 < 600 ms, 16×16 < 2.5 s). Every puzzle was re-checked with the solver: 100 %
unique. Technique columns = % of puzzles whose **hardest** needed technique is in that tier.

#### Generation time (node v22.24.0, 40 seeds per cell, ms)

| Box | Grid | Easy p50 / p95 | Medium p50 / p95 | Hard p50 / p95 | Expert p50 / p95 | worst |
|---|---|---|---|---|---|---|
| 2×2 | 4×4 | 0.1 / 0.7 | 0.1 / 0.5 | 0.0 / 0.3 | 0.1 / 0.4 | 2 |
| 2×3 | 6×6 | 0.3 / 0.6 | 0.1 / 0.6 | 0.1 / 1.1 | 0.4 / 1.4 | 6 |
| 3×2 | 6×6 | 0.1 / 0.2 | 0.1 / 0.2 | 0.1 / 0.2 | 0.3 / 0.7 | 2 |
| 2×4 | 8×8 | 0.3 / 0.8 | 0.2 / 0.3 | 8.5 / 30.6 | 25.2 / 77.2 | 95 |
| 4×2 | 8×8 | 0.1 / 0.3 | 0.2 / 0.3 | 4.8 / 20.0 | 24.4 / 101.1 | 113 |
| 3×3 | 9×9 | 0.2 / 0.2 | 0.2 / 0.4 | 5.1 / 15.4 | 26.2 / 70.6 | 121 |
| 2×5 | 10×10 | 0.4 / 0.9 | 0.6 / 0.8 | 6.2 / 27.7 | 12.5 / 28.8 | 46 |
| 5×2 | 10×10 | 0.3 / 0.5 | 0.4 / 0.6 | 4.3 / 16.5 | 9.6 / 53.5 | 58 |
| 3×4 | 12×12 | 0.5 / 0.9 | 0.7 / 1.4 | 6.8 / 15.1 | 13.0 / 48.6 | 54 |
| 4×3 | 12×12 | 0.5 / 1.1 | 0.8 / 1.2 | 8.2 / 14.9 | 13.6 / 35.2 | 62 |
| 3×5 | 15×15 | 1.3 / 2.3 | 1.7 / 2.8 | 33.2 / 39.8 | 41.7 / 85.3 | 105 |
| 5×3 | 15×15 | 2.1 / 3.2 | 2.6 / 4.1 | 32.9 / 40.4 | 28.9 / 42.9 | 64 |
| 4×4 | 16×16 | 1.7 / 2.9 | 2.2 / 5.2 | 34.4 / 61.1 | 40.3 / 53.1 | 103 |

#### Difficulty (givens, hardest technique needed, % of puzzles)

| Box | Level | Band (givens) | Givens % | Singles | Intersect. | Pairs | Triples/X-wing | Score | Level hit | Unique |
|---|---|---|---|---|---|---|---|---|---|---|
| 2x2 | easy | 9–10 | 56–63 | 100 | 0 | 0 | 0 | 34 | 100 % | 100 % |
| 2x2 | medium | 7–8 | 44–50 | 100 | 0 | 0 | 0 | 43 | 100 % | 100 % |
| 2x2 | hard | 6–6 | 38–38 | 100 | 0 | 0 | 0 | 51 | 100 % | 100 % |
| 2x2 | expert | 4–5 | 25–31 | 100 | 0 | 0 | 0 | 59 | 100 % | 100 % |
| 2x3 | easy | 19–21 | 53–58 | 100 | 0 | 0 | 0 | 36 | 100 % | 100 % |
| 2x3 | medium | 15–17 | 42–47 | 100 | 0 | 0 | 0 | 45 | 100 % | 100 % |
| 2x3 | hard | 12–14 | 33–39 | 100 | 0 | 0 | 0 | 52 | 100 % | 100 % |
| 2x3 | expert | 9–11 | 25–31 | 100 | 0 | 0 | 0 | 57 | 100 % | 100 % |
| 3x2 | easy | 19–21 | 53–58 | 100 | 0 | 0 | 0 | 36 | 100 % | 100 % |
| 3x2 | medium | 15–17 | 42–47 | 100 | 0 | 0 | 0 | 45 | 100 % | 100 % |
| 3x2 | hard | 12–14 | 33–39 | 100 | 0 | 0 | 0 | 52 | 100 % | 100 % |
| 3x2 | expert | 9–11 | 25–31 | 100 | 0 | 0 | 0 | 58 | 100 % | 100 % |
| 2x4 | easy | 32–36 | 50–56 | 100 | 0 | 0 | 0 | 38 | 100 % | 100 % |
| 2x4 | medium | 26–29 | 41–45 | 100 | 0 | 0 | 0 | 46 | 100 % | 100 % |
| 2x4 | hard | 21–24 | 33–38 | 0 | 85 | 15 | 0 | 85 | 100 % | 100 % |
| 2x4 | expert | 19–20 | 30–31 | 0 | 3 | 88 | 10 | 122 | 100 % | 100 % |
| 4x2 | easy | 32–36 | 50–56 | 100 | 0 | 0 | 0 | 38 | 100 % | 100 % |
| 4x2 | medium | 26–29 | 41–45 | 100 | 0 | 0 | 0 | 46 | 100 % | 100 % |
| 4x2 | hard | 21–24 | 33–38 | 0 | 75 | 25 | 0 | 89 | 100 % | 100 % |
| 4x2 | expert | 19–20 | 30–31 | 0 | 3 | 85 | 13 | 123 | 100 % | 100 % |
| 3x3 | easy | 41–45 | 51–56 | 100 | 0 | 0 | 0 | 38 | 100 % | 100 % |
| 3x3 | medium | 33–37 | 41–46 | 100 | 0 | 0 | 0 | 46 | 100 % | 100 % |
| 3x3 | hard | 26–30 | 32–37 | 0 | 70 | 30 | 0 | 96 | 100 % | 100 % |
| 3x3 | expert | 23–25 | 28–31 | 0 | 0 | 90 | 10 | 124 | 100 % | 100 % |
| 2x5 | easy | 50–56 | 50–56 | 100 | 0 | 0 | 0 | 38 | 100 % | 100 % |
| 2x5 | medium | 41–47 | 41–47 | 100 | 0 | 0 | 0 | 45 | 100 % | 100 % |
| 2x5 | hard | 36–40 | 36–40 | 0 | 68 | 33 | 0 | 90 | 100 % | 100 % |
| 2x5 | expert | 32–35 | 32–35 | 0 | 0 | 83 | 18 | 124 | 100 % | 100 % |
| 5x2 | easy | 50–56 | 50–56 | 100 | 0 | 0 | 0 | 38 | 100 % | 100 % |
| 5x2 | medium | 41–47 | 41–47 | 100 | 0 | 0 | 0 | 45 | 100 % | 100 % |
| 5x2 | hard | 36–40 | 36–40 | 0 | 55 | 45 | 0 | 95 | 100 % | 100 % |
| 5x2 | expert | 32–35 | 32–35 | 0 | 0 | 75 | 25 | 127 | 100 % | 100 % |
| 3x4 | easy | 72–80 | 50–56 | 100 | 0 | 0 | 0 | 39 | 100 % | 100 % |
| 3x4 | medium | 60–68 | 42–47 | 95 | 5 | 0 | 0 | 47 | 100 % | 100 % |
| 3x4 | hard | 52–58 | 36–40 | 0 | 70 | 30 | 0 | 95 | 100 % | 100 % |
| 3x4 | expert | 46–50 | 32–35 | 0 | 0 | 83 | 18 | 125 | 100 % | 100 % |
| 4x3 | easy | 72–80 | 50–56 | 100 | 0 | 0 | 0 | 38 | 100 % | 100 % |
| 4x3 | medium | 60–68 | 42–47 | 98 | 3 | 0 | 0 | 46 | 100 % | 100 % |
| 4x3 | hard | 52–58 | 36–40 | 0 | 48 | 53 | 0 | 103 | 100 % | 100 % |
| 4x3 | expert | 46–50 | 32–35 | 0 | 0 | 78 | 23 | 126 | 100 % | 100 % |
| 3x5 | easy | 113–126 | 50–56 | 100 | 0 | 0 | 0 | 38 | 100 % | 100 % |
| 3x5 | medium | 99–110 | 44–49 | 90 | 10 | 0 | 0 | 47 | 100 % | 100 % |
| 3x5 | hard | 88–96 | 39–42 | 0 | 15 | 85 | 0 | 110 | 100 % | 100 % |
| 3x5 | expert | 81–86 | 36–38 | 0 | 0 | 63 | 38 | 130 | 100 % | 100 % |
| 5x3 | easy | 113–126 | 50–56 | 100 | 0 | 0 | 0 | 38 | 100 % | 100 % |
| 5x3 | medium | 99–110 | 44–49 | 93 | 8 | 0 | 0 | 46 | 100 % | 100 % |
| 5x3 | hard | 88–96 | 39–43 | 0 | 18 | 83 | 0 | 109 | 100 % | 100 % |
| 5x3 | expert | 81–86 | 36–38 | 0 | 0 | 58 | 43 | 131 | 100 % | 100 % |
| 4x4 | easy | 128–143 | 50–56 | 100 | 0 | 0 | 0 | 38 | 100 % | 100 % |
| 4x4 | medium | 113–125 | 44–49 | 60 | 40 | 0 | 0 | 59 | 100 % | 100 % |
| 4x4 | hard | 100–110 | 39–42 | 0 | 8 | 93 | 0 | 112 | 100 % | 100 % |
| 4x4 | expert | 92–97 | 36–38 | 0 | 0 | 58 | 43 | 131 | 100 % | 100 % |

Reading the tables: every size × level hits its band and its level (100 %); easy is always singles-only; medium is
singles with fewer givens, plus some intersections on big grids; hard (n ≥ 8) always needs at least an
intersection (and 15–93 % need pairs); expert (n ≥ 8) always needs pairs or more, 10–43 % triples/X-wing.
Difficulty is monotonic in givens, score and technique tier for every size. 9×9 expert is the slowest common case
(p95 ≈ 70 ms, worst ≈ 120 ms in node; ≈ 2× on an iPhone) because tier-2 needs are rarer there and it may take
several attempts.

Bot playthroughs (`node tests/sim/botsim.js 4`, simulated human minutes = sum of the bot's delays): 9×9 easy ≈ 4.1 /
2.7 / 1.3 min at skill 0.2 / 0.5 / 0.9, 9×9 expert ≈ 6.3 / 4.1 / 1.9, 16×16 expert ≈ 30 / 18 / 9 min; all moves valid.

## 4. Ambient motion model (CSS px, seconds; `k` = min(w,h)/800 clamped 0.6–1.6)
- **paper** — dust motes: Brownian kicks (±30 px/s²) + linear drag (e^−0.9t) + faint updraft, wrap around; golden
  sun glints swell and fade (sin² over 2.5–5 s) and reappear elsewhere.
- **sea** — bubbles rise at a size-dependent terminal speed (14 + 6·r px/s) with a wobble x = x0 + A·sin φ (A ∝ r,
  smaller bubbles wobble faster) and grow slightly as they rise; caustic light nets drift and breathe.
- **forest** — leaves as a pendulum: φ advances at ω (1.1–1.8 rad/s); target velocity = gusty wind + A·ω·cos φ
  sideways and v_t·(0.18 + 0.82·cos² φ) down (fastest at the bottom of the swing, hanging at the ends), reached
  through air drag (1 − e^−3t); tilt = θmax·sin φ (follows the swing) + a wind lean; slow 3-D flip (scaleX = cos).
- **night** — stars twinkle with two beating frequencies and drift with the sky; a shooting star every 7–18 s
  (520–820 px/s, slight gravity, gradient streak, sin envelope).
- **confetti** — gravity 1000·k px/s²; quadratic drag with a face-on terminal speed of 300·k px/s (streamers
  230), scaled by the tumble (`0.25 + 0.75·|cos tumble|`: face-on catches more air) and ramped in over the first
  0.3 s (the launched clump shields its pieces); a sideways flutter lift ∝ sin 2·tumble while falling; in-plane spin;
  width squash = cos tumble (back side drawn darker). Drag is semi-implicit (v /= 1 + c·|v|·dt), stable at any dt.
  A burst = up to 120 pieces (75 % confetti, 15 % streamers, 10 % sparkles), never above 160 total.
- Limits: ≤ 60 ambient (theme targets 18–42, scaled by screen area), ≤ 160 with confetti.

## 5. Tests
```
node tests/unit/run.js            # 24 tests, ≈ 3 s, PASS/FAIL lines, exit 1 on failure (optional name filter)
node tests/sim/bench.js [N] [WxH] # timing + difficulty tables -> tests/sim/results/bench.{md,json}
node tests/sim/botsim.js [N]      # bot playthroughs at skills 0.2/0.5/0.9, validates every move
```
Unit coverage: RNG; SIZES; geometry for all 13 sizes (units, box formula, peer counts, symmetry); solver on known
9×9 puzzles (incl. Inkala's), limit counting, clashes, pattern-built 6×6/12×12/15×15/16×16 and an empty 16×16;
208 generated puzzles (13 sizes × 4 levels × 4 seeds) unique, consistent and logically solvable within their cap;
determinism and `generate() ≡ generateSync()`; givens inside the bands and `grade.level` == requested; monotonic
givens/score and the technique tiers per level; grader on known puzzles; candidates, conflicts, digitLabel;
`nextStep` walked to completion on 52 puzzles (always matches the solution, never null early, valid unit, short
text), fix / reveal / null cases; bot solves every size, low skill notes more, slips and erases, delay range;
ambient bounds and limits per theme on desktop and phone sizes over 60 s, 30 fps idle throttle, shooting stars,
confetti physics (launch height, drag-limited fall, face-on terminal speed, cleanup), leaf sway/tilt, bubbles rise,
calm thinning, 0.8 s crossfade, custom picture / missing images / no canvas; lenient (3×) timing budgets.
