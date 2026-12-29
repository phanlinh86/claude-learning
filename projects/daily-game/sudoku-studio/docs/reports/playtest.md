# Sudoku Studio — high-speed playtest report (2026-12-29)

Headless, independent evaluation. Everything is checked with code written for this test (`tests/sim/playtester.js`):
its own exact solver (uniqueness), its own logical grader (singles / intersections / naked+hidden pairs / naked+hidden
triples, X-wing, swordfish), and its own player time model. The only game code it uses is `generateSync`, `nextStep`, and
the score constants, which it reads from `main.js`. No `game/` file was changed.

```
node tests/sim/playtester.js quality 100   # 5 200 puzzles: uniqueness, own grading, layout, seed similarity
node tests/sim/playtester.js timing 200    # 10 400 puzzles, generation time only (run alone)
node tests/sim/playtester.js hints 30      # 1 560 messy grids, 67 808 nextStep calls
node tests/sim/playtester.js players 8     # 416 puzzles × 7 player models, scored with current + proposed rules
PROPOSED='{…}' node tests/sim/playtester.js players 0 proposed   # re-score the saved playthroughs with other constants
```
Raw output goes to `tests/sim/results/playtest-*.{json,md}`, which is gitignored.

## Verdict
The puzzles and hints are excellent: every puzzle has one solution, the difficulty labels are honest, and no hint was
ever wrong. The scoring and medals need changes. They pay a fast guesser more than an honest solver, give a Gold medal
to someone who taps 1, 2, 3 … until a cell stops turning red, and on big grids they make the time target (par) unfair.
The changes below fix all of this. I tested them by re-scoring the same playthroughs.

## 1. Puzzle quality (100 seeds × 13 sizes × 4 levels = 5 200 puzzles)
- **Uniqueness: 5 200 / 5 200** have exactly one solution (own solver). Every given matches the stored solution.
- **No puzzle needs a guess**: my grader solves all 5 200 with logic.
- **Honest difficulty: 5 182 / 5 200 (99.7 %)** fall inside their level's technique range. For n ≥ 8 the ranges are:
  Easy = singles only, Medium ≤ intersections, Hard = intersections or pairs, Expert = pairs or more.
  - Easy is always singles only (100 %). Medium is singles only in 83–100 % of puzzles; the rest need an intersection
    (up to 17 % on 16×16).
  - Hard (n ≥ 8) needs an intersection in 13–71 % and pairs in 29–87 %. Expert needs pairs in 48–94 % and
    triples/X-wing/swordfish in 6–52 %. No Hard is singles-only, and no Expert is easier than pairs except on 8×8.
  - The only weak spot is **8×8 Expert**: 5 % (2×4) and 13 % (4×2) need only intersections. They are labelled Expert
    because of the givens band (19–20 givens), so the label is "honest by givens" but technique-wise they are Hard.
    Minor; optional fix below.
- **4×4 and 6×6 levels differ only in givens**: 100 % singles at every level, as designed. A casual player's time from
  Easy to Expert goes 0.4 → 0.7 min on 4×4 and 1.2 → 2.3 min on 6×6, so Expert *is* harder, just not in kind. I tried
  asking for intersections on 6×6 (`techWant` for n ≥ 6, patched in memory): only 6–10 % of puzzles reach it, and
  givens slide out of the bands. Not worth it. **No change.**
- **Givens %** sit exactly in the bands (e.g. 9×9: Easy 51–56, Medium 41–46, Hard 32–37, Expert 28–31 %). No 4×4 Expert
  is nearly full: it has 4–5 givens out of 16.
- **Layouts look symmetric**: 84–100 % of givens have their 180° partner given (Easy ≈ 99 %, Expert ≈ 86–91 %).
- **Rows and boxes**:
  - Box givens range from 0 to n. Fully given boxes are rare (9×9 Easy: 8 of 900 boxes; 4×4 Easy: 17 of 400) and occur
    only on Easy/Medium.
  - Empty boxes occur mainly on Expert of small grids (4×4 Expert 0.9 per puzzle, which is normal at 4 givens) and are
    ≤ 0.35 per puzzle elsewhere.
  - Nothing degenerate.
- **Variety**:
  - Consecutive seeds share 17–45 % of given positions. That is exactly the overlap two *random* layouts would have
    (f / (2 − f)).
  - No two consecutive seeds had the same solution grid, even after relabelling digits.
  - There were 0 duplicate puzzles in any 100-seed run.

## 2. Generation time (node 22, 200 seeds per cell, run alone; iPhone estimate = × 2–3)
| Grid | Easy p95 | Medium p95 | Hard p50 / p95 / max | Expert p50 / p95 / max | iPhone worst (× 2.5) | Budget |
|---|---|---|---|---|---|---|
| 4×4, 6×6 | ≤ 3 ms | ≤ 2 ms | ≤ 0.2 / 4 / 11 | ≤ 0.4 / 5 / 14 | ≤ 52 ms | – |
| 8×8 | 0.5 | 0.4 | 8 / 44 / 105 | 35–43 / 131–139 / 206 | 0.5 s | – |
| 9×9 | 2.7 | 2.3 | 8 / 32 / 73 | **28 / 136 / 250** | **0.6 s** | < 150 ms (laptop), ≈ 300 ms iPhone |
| 10×10 | 4.5 | 4.6 | 7 / 38 / 70 | 21 / 89 / 223 | 0.56 s | – |
| 12×12 | 4.1 | 5.7 | 14 / 31 / 64 | 20 / 64 / 107 | 0.27 s | < 600 ms |
| 15×15 | 5.4 | 6.5 | 28 / 51 / 71 | 44 / 88 / 161 | 0.4 s | – |
| 16×16 | 5.9 | 9.8 | 41 / 72 / 84 | 59 / 104 / 176 | 0.44 s | < 2.5 s |

- 16×16 and 12×12 are far inside budget.
- **9×9 Expert is at the edge**. p95 is 136 ms in node (MECHANICS.md measured 71 ms on 40 seeds; the tail is longer
  than it looked) and the worst case is 250 ms. On an iPhone that is ≈ 0.3–0.4 s at p95 and ≈ 0.6–0.75 s worst. 8×8
  Expert behaves the same way.
- The cause is the attempt count: p95 = 28 attempts on 9×9 and 48 on 8×8. Lowering the caps to 20 cut 8×8 Expert
  timing in half but dropped puzzles with the wanted technique from 98.5 % to 60–65 % (9×9: 100 % → 91 %).
- **Recommendation: keep the attempt counts.** `generate()` is async and the "drawing your grid…" bar covers 0.75 s.
  If a tighter feel is wanted, pre-generate the next puzzle of the same size and level in the background after a win
  (an integration change, not a constants change).

## 3. Hints (1 560 grids: 0–70 % filled, 0–3 player mistakes; 67 808 nextStep calls)
- **Always correct**: 0 wrong digits and 0 hints on a filled cell.
- **Never null while unsolved**, no loops, never more calls than empty cells, and 0 `reveal` fallbacks.
- **Mistakes**: 2 235 `fix` hints. Each one named a cell that really was wrong, and its text reads "This 5 is wrong; it
  should be 3."
- **Text vs. claim, checked with my own candidates**:
  - Every "Only X fits in this cell." really is a naked single.
  - Every "X can only go here in this row/column/box." really is a hidden single in that unit.
  - Every "After a pointing pair / box-line reduction / naked pair / hidden pair / naked triple / X-wing, …" came when no
    single existed, and my solver reaches that placement using techniques up to that tier.
  - The regex check found 0 bad texts, including the letters mode (A–G).
- **Wrong notes cannot mislead hints**: `nextStep` never reads the notes; it rebuilds candidates from the grid.
- Mix: 96 % hidden singles (boxes are scanned first, which suits people), 3 % fixes, 0.3 % naked singles, 0.2 % advanced.
- Speed: p95 0.01 ms; worst 12 ms on 16×16 (a GC spike).
- Nit (no change needed): on 12×12–16×16 a "pointing pair" can be 3–4 cells. "pointing pair" is the common name, so
  this is fine.

## 4. Player models (8 puzzles per size × level; time model independent of the game's bot)
- **Time model**: finding a single costs `k·(empty·n/available)^0.55·(n/9)^0.25` s plus a 1.2 s tap. An elimination step
  costs `{2.2, 4.5, 8}·k·(empty·n)^0.55/3`.
- **Calibration**, 9×9:

  | Player | Easy | Expert |
  |---|---|---|
  | Casual | 3.8 min | 17 min |
  | Expert | 2.1 min | 8.8 min |
  | Beginner | 5.7 min | 25 min |

  This agrees with the game's own bot to within a factor of about 1.5 on mid sizes.
- **Models**:
  - **beginner**: singles only; after 150 s stuck it takes a hint; 6 % slips.
  - **casual**: honest, slower, solves every step itself; 2.5 % slips.
  - **expert**: fast, all techniques.
  - **smartHinter**: casual speed, hints anything beyond singles at once.
  - **hintSpammer**: hint, tap, repeat.
  - **guesser** ("Show" mode): goes cell by cell and tries the cell's candidates until a digit stops turning red.
  - **naiveGuesser**: taps 1, 2, 3 … until a digit stops turning red.

### Current rules (`DIFF_MULT 1/1.5/2.2/3`, `SEC_PER_CELL 6/9/14/20`, par × (n/9)^0.35, hint −5 %, mistake −3 %)
| 9×9 | beginner | casual | expert | smartHinter | hintSpammer | guesser | naiveGuesser |
|---|---|---|---|---|---|---|---|
| Easy (min / score / medal) | 5.7 / 261 / gold | 3.8 / 380 / gold | 2.1 / 470 / plat | 3.7 / 379 / gold | 1.3 / 39 / bronze | 2.4 / **398** / gold | 5.5 / 39 / **gold** |
| Hard | 19.4 / 657 / silver | 13.5 / 1109 / gold | 6.9 / 1442 / plat | 9.8 / **1183** / silver | 1.8 / 119 / bronze | 3.7 / 1066 / **gold** | 7.9 / 119 / **gold** |
| Expert | 25.0 / 1025 / silver | 17.3 / 1741 / gold | 8.8 / 2155 / plat | 12.0 / **1747** / silver | 1.9 / 171 / bronze | 3.9 / 1562 / **gold** | 8.3 / 171 / **gold** |

Problems found across all 52 size × level cells:
1. **Guessing is rewarded.**
   - The smart guesser out-scores the honest casual player in 16 of 52 cells, and earns about 4× more per minute on
     9×9 Expert (1562 points in 3.9 min vs 1741 in 17 min).
   - A mistake costs only 3 % of base, and Gold has no mistake limit. So **every guesser run is Gold or Platinum: 416 of
     416, including the naive 1-2-3 tapper** with dozens of red digits.
2. **Hints are cheaper than thinking.**
   - smartHinter beats the honest casual in 10 cells, e.g. 9×9 Hard 1183 vs 1109 and 12×12 Expert 2372 vs 2243.
   - On 15×15 and 16×16 Hard/Expert the pure hint-spammer *ties* the beginner who played for 2–3 hours (431 = 431).
     Both hit the 10 % floor, and the floor ignores hints.
3. **Par does not grow enough with grid size.**
   - Time ÷ par by n (n = 4, 9, 16):

     | Player | n = 4 | n = 9 | n = 16 |
     |---|---|---|---|
     | Casual | 0.45 | 0.94 | 2.51 |
     | Expert | 0.29 | 0.50 | 1.21 |
     | Game's bot (skill 0.5) | 0.28 | 0.43 | 0.53 |

   - So 4×4 hands out Platinum for nothing, while a strong player on 16×16 Hard/Expert gets only Silver (the 16×16 Hard
     expert's typical medal is Silver).
   - Per cell, the time people need grows about like n^0.8: both my model and the game's own bot show this.
4. **Expert does not pay more per minute than Easy** for an honest player, which is what the task asks for. Score per
   minute for the casual player:

   | Grid | Expert | Easy |
   |---|---|---|
   | 12×12 (3×4) | 49 | 68 |
   | 12×12 (4×3) | 42 | 69 |
   | 10×10 (5×2) | 88 | 92 |
   | 16×16 | 7 | 44 |

   The cause: Expert par per cell is 3.3× Easy, but the multiplier is only 3×.

### Recommended changes (main.js only), then re-simulated on the same 2 912 playthroughs
```js
// main.js, top
const DIFF_MULT = { easy: 1, medium: 1.6, hard: 2.8, expert: 4 };
const SEC_PER_CELL = { easy: 6, medium: 9, hard: 16, expert: 22 };      // "par" pace, seconds per empty cell

// score()
const base = empty * 10 * DIFF_MULT[g.diff], par = empty * SEC_PER_CELL[g.diff] * Math.pow(g.n / 9, 0.8);
const tf = Math.max(0.5, Math.min(1.5, 1.5 - 0.5 * g.time / par));
const own = Math.max(0, empty - g.hints) / empty;                       // floor only for cells you solved yourself
return { score: Math.max(Math.round(base * 0.1 * own),
  Math.round(base * tf - base * 0.08 * g.hints - base * 0.06 * g.mistakes)), par };

// win(): medal
const medal = g.hints === 0 && g.mistakes === 0 && g.time <= par ? 'platinum'
  : g.hints === 0 && g.mistakes <= 3 && g.time <= par * 1.5 ? 'gold'
  : g.hints <= 2 && g.mistakes <= 10 ? 'silver' : 'bronze';
```
With the proposed rules:

| 9×9 | beginner | casual | expert | smartHinter | hintSpammer | guesser | naiveGuesser |
|---|---|---|---|---|---|---|---|
| Easy (min / score / medal) | 5.7 / 231 / silver | 3.8 / 373 / gold | 2.1 / 469 / plat | 3.7 / 366 / gold | 1.3 / 0 / bronze | 2.4 / 340 / silver | 5.5 / 39 / bronze |
| Hard | 19.4 / 736 / silver | 13.5 / 1473 / gold | 6.9 / 1876 / plat | 9.8 / 1454 / silver | 1.8 / 0 / bronze | 3.7 / 698 / bronze | 7.9 / 151 / bronze |
| Expert | 25.0 / 1089 / silver | 17.3 / 2356 / gold | 8.8 / 2904 / plat | 12.0 / 2138 / silver | 1.9 / 0 / bronze | 3.9 / 1039 / bronze | 8.3 / 228 / bronze |

1. **Guessing**:
   - The guesser beats the honest casual in only 5 of 52 cells (previously 16). All 5 are 4×4/6×6 Easy–Hard, where
     trying a cell's 1–2 candidates *is* solving it.
   - Guesser medals went from 416 Gold/Platinum to 26 Platinum, 61 Gold, 98 Silver and 231 Bronze; the remaining Gold
     and Platinum medals are all on those tiny grids.
   - The naive tapper always gets Bronze.
2. **Hints**:
   - The hint-spammer is below the beginner in **52 of 52** cells (previously ties in 3).
   - smartHinter is above the honest casual in only 1 of 52: 15×15 Hard, 1410 vs 1397, where the casual is past 2× par.
   - Raising the hint penalty to 0.10 removes that last case but costs beginners more. I chose 0.08.
3. **Par**: time ÷ par by n:

   | Player | n = 4 | n = 9 | n = 16 |
   |---|---|---|---|
   | Casual | 0.63 | 0.89 | 1.79 |
   | Expert | 0.41 | 0.47 | 0.86 |
   | Game's bot (skill 0.5) | 0.39 | 0.42 | 0.39 (flat) |

   The strong player now gets Gold on 16×16 Hard/Expert (time ÷ par 1.27 and 1.04). Overall medals are similar to before:
   - expert player: 277 Platinum, 130 Gold, 9 Silver
   - casual: 125 Platinum, 216 Gold, 75 Silver
4. **Pay per minute**:
   - Averaged over all sizes, score per minute for E / M / H / X:

     | Player | Current | Proposed |
     |---|---|---|
     | Casual | 99 / 136 / 140 / 175 | 95 / 141 / 178 / 231 |
     | Expert | 211 / 283 / 283 / 345 | 208 / 299 / 364 / 462 |

     Every level now pays more per minute than the one below it (Hard previously tied Medium).
   - Per size, the "Expert pays less per minute than Easy" cases remain only on 12×12 (4×3) for the casual player and
     on 15×15/16×16 Hard/Expert. There my model has honest players spend 1.5–3.5 h at the time-factor floor, and the
     model is least certain at those sizes. The Medium → Hard technique cliff there is real, though: Medium is ~85 %
     singles, while Hard needs pairs in 74–87 % of puzzles.
   - I also tried `n^1.0`, which helps 15×15/16×16 a little more. I kept `n^0.8` because the game's own bot is exactly
     flat with it.

### Notes
- `tests/unit/run.js` has no score or medal assertions, so these changes don't break tests.
- The score floor can now reach 0 when every cell was hinted. That is intended.
- Mistakes are only counted in "Show" and "3 strikes" modes. In "Off" mode a wrong digit costs nothing directly, but
  finding it takes a hint (a `fix` hint), so Off is not an exploit.

## 5. Degenerate cases searched for — none found
- Puzzles needing a guess: none.
- Non-unique puzzles: none.
- Hint loops or null hints: none.
- A hint on a given cell: none.
- Duplicate or near-identical consecutive puzzles: none.
- A box fully given on Hard/Expert: none.
- A 4×4 Expert with too many givens: none; it always has 4–5.
- Optional, low priority: to make 8×8 Expert always need pairs, raise `attemptsFor` for n = 8 from 60 to 90. Expect
  about 1.5× the 8×8 Expert tail time. I did not recommend it: today 87–95 % already need pairs, and the label stays
  honest by givens.

## Summary of recommended exact changes
| Where | Constant | Now | Recommended |
|---|---|---|---|
| main.js | `DIFF_MULT` | 1 / 1.5 / 2.2 / 3 | **1 / 1.6 / 2.8 / 4** |
| main.js | `SEC_PER_CELL` | 6 / 9 / 14 / 20 | **6 / 9 / 16 / 22** |
| main.js `score()` | par size exponent | `Math.pow(g.n / 9, 0.35)` | **`Math.pow(g.n / 9, 0.8)`** |
| main.js `score()` | hint penalty | `base * 0.05 * g.hints` | **`base * 0.08 * g.hints`** |
| main.js `score()` | mistake penalty | `base * 0.03 * g.mistakes` | **`base * 0.06 * g.mistakes`** |
| main.js `score()` | floor | `base * 0.1` | **`base * 0.1 * max(0, empty − hints) / empty`** |
| main.js `win()` | Gold | hints 0, time ≤ 1.5 par | **+ mistakes ≤ 3** |
| main.js `win()` | Silver | hints ≤ 2 | **+ mistakes ≤ 10** |
| sudoku.js | — | — | **none needed** (uniqueness, honesty, hints all pass; keep attempt counts) |
