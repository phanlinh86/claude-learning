# Bao's Comet Nursery — high-speed playtest report (2026-12-10)

Report only: nothing in `game/` was edited. Proposed changes are in `docs/reports/playtest.patch`
(`git apply --check` passes; with it applied, `node tests/unit/run.js` gives 32/32: the 31 existing tests, with the goal numbers updated, plus 1 new test).

**How it was run:** headless node vm (`tests/unit/load.js`), fixed 1/60 s frames, which is exactly what `?speed=16` does
(main.js splits every frame into 1/60 s slices). The stress pass also used `update(0.25)` chunks (the most a frame can
pass). About **5,100 simulated games** plus about 860 forced-shift pile set-ups, all with deterministic seeds.

New sims (in `tests/sim/`):
- `hispeed.js`: the player models, the hop checks with exact pairing, and the patch A/B runs.
- `feel.js`: a controlled test of how each gravity feels.

The older `playtest.js` and `deep_playtest.js` are unchanged.

```
node tests/sim/hispeed.js --suite=main --n=40                      # 9 players × 3 diffs (5 min)
node tests/sim/hispeed.js --suite=hop --n=60 --players=bot0.5,bot1,casual,kid4 --diffs=normal --patch=none,L3hop0,L3hop12,L3skip,L3grace --pair=3
node tests/sim/hispeed.js --suite=forced --n=16 --patch=none,hop12,hop0,skip
node tests/sim/hispeed.js --suite=patch --n=60 --players=kid4,casual,bot0.5,bot1 --diffs=easy,normal --patch=none,goalsE,skipGoalsE
node tests/sim/hispeed.js --suite=stress --n=15 --players=bot1,bot0.3,kid4,spamW,spamAlt
node tests/sim/feel.js --n=12
```

**Player models:**

| Model | What it does |
|---|---|
| `botS` | PSM.Bot at skill S with a human tempo (≥ 2 s between drops) |
| `kid4` | A 4-year-old: 2–3 s between drops, 0.3–0.7 s reaction, x random-ish with a pull to the middle, 35 % chance of the same spot again |
| `casual` | Bot skill 0.65 with at least 2.5 s between drops |
| `spamC` / `spamW` / `spamAlt` | Drops the moment the next egg appears: centre / one wall / alternating walls |

## Verdict

The game is solid. In every run:
- Nothing went NaN, no egg left the pod, and nothing exploded.
- Spamming never beats real play.
- Level pacing for a casual Normal player is on target.
- Floaty and heavy levels feel clearly different without changing the difficulty.

Two changes are recommended:
1. **The level-up hop can trip the danger timer on a near-full pod.** It is rare but unearned, and it is fixed by skipping the hop when the pile is within 1 u of the line.
2. **Solar Breeze is the slowest level.** Lowering its goal from 750 to 700 evens out the pacing, mostly for the 4-year-old on Easy.

## 1. Survival, score, first merge, rescues (40 games per row, cap 1500 s)

| player | diff | survive s p10/p50/p90 | score p10/p50/p90 | pts/min | 1st merge s (drop #) | s per level Sunny/Meteor/Breeze p50 | reached Meteor/Breeze/Comet/loop % |
|---|---|---|---|---|---|---|---|
| bot0.3 | easy | 272 / 326 / 407 | 947 / 1230 / 1578 | 223 | 6.6 (3) | 51 / 50 / 62 | 100 / 100 / 100 / 90 |
| bot0.3 | normal | 183 / 227 / 294 | 640 / 878 / 1296 | 239 | 8.1 (4) | 61 / 49 / 71 | 100 / 98 / 75 / 10 |
| bot0.3 | hard | 114 / 151 / 188 | 378 / 544 / 767 | 216 | 8.1 (4) | 66 / 66 / 78 | 100 / 65 / 3 / 0 |
| bot0.5 | easy | 281 / 344 / 428 | 1018 / 1369 / 1657 | 232 | 6.6 (3) | 49 / 46 / 64 | 100 / 100 / 100 / 93 |
| bot0.5 | normal | 191 / 229 / 262 | 701 / 925 / 1132 | 246 | 6.4 (3) | 58 / 53 / 70 | 100 / 100 / 88 / 0 |
| bot0.5 | hard | 131 / 151 / 209 | 433 / 561 / 974 | 237 | 6.8 (3) | 62 / 65 / 63 | 100 / 80 / 13 / 3 |
| bot0.8 | easy | 305 / 378 / 569 | 1072 / 1485 / 2572 | 237 | 6.4 (3) | 47 / 46 / 58 | 100 / 100 / 100 / 98 |
| bot0.8 | normal | 210 / 244 / 370 | 764 / 1064 / 1792 | 256 | 6.3 (3) | 57 / 55 / 69 | 100 / 100 / 93 / 18 |
| bot0.8 | hard | 120 / 153 / 190 | 424 / 615 / 813 | 233 | 6.3 (3) | 58 / 63 / 71 | 100 / 80 / 5 / 3 |
| bot1 | easy | 326 / 379 / 641 | 1262 / 1483 / 2882 | 241 | 6.1 (3) | 47 / 47 / 57 | 100 / 100 / 100 / 100 |
| bot1 | normal | 208 / 255 / 357 | 784 / 1126 / 1582 | 258 | 6.1 (3) | 53 / 55 / 70 | 100 / 100 / 93 / 28 |
| bot1 | hard | 152 / 173 / 220 | 582 / 772 / 1051 | 266 | 6.1 (3) | 59 / 61 / 70 | 100 / 100 / 18 / 0 |
| **kid4** | easy | 423 / 519 / 622 | 903 / 1197 / 1488 | 140 | 11.2 (3) | 85 / 77 / **97** | 100 / 100 / 100 / 88 |
| kid4 | normal | 265 / 323 / 396 | 477 / 709 / 974 | 130 | 11.2 (3) | 99 / 96 / 112 | 100 / 95 / 48 / 3 |
| kid4 | hard | 180 / 227 / 290 | 296 / 473 / 724 | 123 | 11.2 (3) | 109 / 105 / 95 | 100 / 43 / 5 / 0 |
| **casual** | easy | 351 / 453 / 657 | 972 / 1425 / 2250 | 190 | 7.4 (3) | 58 / 60 / 74 | 100 / 100 / 100 / 93 |
| **casual** | **normal** | 239 / 285 / 370 | 636 / 989 / 1294 | 204 | 7.4 (3) | **68 / 70 / 80** | 100 / 100 / 75 / 15 |
| casual | hard | 148 / 181 / 244 | 372 / 560 / 885 | 185 | 7.4 (3) | 75 / 76 / 93 | 100 / 65 / 8 / 0 |
| spamC | easy / normal / hard | 31 / 22 / 15 (p50) | 81 / 74 / 48 (p50) | 156–190 | 1.8–2.5 | — | Meteor 20 % / 3 % / 0 % |
| spamW | easy | 81 / 108 / 141 | 599 / 942 / 1308 | 513 | 2.7 (4) | 19 / 18 / 23 | 100 / 100 / 93 / 50 |
| spamW | normal | 54 / 69 / 86 | 428 / 641 / 891 | 537 | 2.7 (4) | 21 / 21 / 26 | 100 / 90 / 25 / 3 |
| spamAlt | easy | 188 / 226 / 270 | 710 / 966 / 1304 | 256 | 6.8 (4) | 43 / 38 / 47 | 100 / 100 / 95 / 50 |
| spamAlt | normal | 126 / 158 / 203 | 493 / 691 / 1050 | 268 | 6.8 (4) | 48 / 45 / 53 | 100 / 98 / 43 / 3 |

- **Rescues:** every model uses every rescue (2.00 per game on Easy, 1.00 on Normal), and every game ends with a danger trip. Nobody stalls forever, and a rescue buys a casual Normal player roughly another 30–60 s.
- **Time to the first merge:** 6–8 s (3rd–4th drop) for adults and 11 s (3rd drop) for the 4-year-old. That is fast positive feedback.
- **Level pacing.** The target is 45–90 s per level for a casual Normal player:
  - Casual Normal gets 68 / 70 / 80 s; 98 / 85 / 67 % of levels land inside the window.
  - Solar Breeze (goal 400 → 750, 350 points) is the slowest level for every model:
    - casual Normal 80 s
    - kid4 Easy 97 s (only 34–40 % inside the window)
    - kid4 Normal 112 s
  - kid4 on Normal is slow at every level (99 / 96 / 112 s). That is fine: Normal is not meant for a 4-year-old.

## 2. Exploits

**Does spamming beat real play? No.**

| Spam mode | Result |
|---|---|
| Centre spam (spamC) | Builds one tower and ends in 22–31 s with 74–81 points. |
| Alternating walls (spamAlt) | Scores below casual on every difficulty (Normal 691 vs 989). |
| One wall (spamW) | The only interesting mode (details below). |

One-wall spam stacks equal small eggs in a column that keeps merging:
- It earns about 2× the points per minute (513–537 vs about 200) and races through the levels in about 20 s each.
- But the game ends at 1–2 min, with a lower total score than real play on Easy and Normal: Easy 942 vs 1197–1485, Normal 641 vs 925–1126.
- It is about level with real play only on Hard: 424 vs the kid's 473.

So it is a short, worse game, not a winning strategy. A 1.0 s `DROP_COOLDOWN` was also tested (`cd10`): spamW Normal went from 537 to 465 pts/min with almost the same total (641 → 690), so it changes nothing important. **No change is recommended.**

## 3. Physics at speed: no jitter, no explosions, nothing escapes, no NaN

This covers 1/60 s frames (= 16×) for all 1,080 main games and `update(0.25)` chunks for 225 stress games:

| Check | Result |
|---|---|
| NaN or out-of-pod eggs | **0** |
| Highest speed | 18.2 u/s = the fall cap at 1.3 g (VMAX·√1.3) |
| Overlap of settled eggs (chunked frames) | ≤ 0.10 u |
| Overlap of settled eggs (1/60 s frames) | one 1-frame transient of 0.45 u: a kind-3 egg under a fresh heavy landing at 1.3 g, gone in 0.02 s |
| Settled piles | Dead still. At 0.45 g, a "still moving after 6 s" pile turned out to be a slow chain of merges (eggs 9 → 6 between 6 and 8 s), not jitter; it was perfectly still from 9 s on. |

**Visual note (P3, not in the patch):** in most games, eggs end up drawn **above the wall caps** (top > 11.2 u, max 13.2 u, Bao is at 12.6). This happens because players keep dropping into other columns during the 2.5 s danger timer. It only happens in the last seconds before a rescue or game over. The renderer frame reaches 14 u, so the eggs stay on screen.

## 4. The gravity twist: different but fair

Controlled test (`feel.js`): one egg falls from Bao's paws onto the empty floor, then the same scripted 30-drop sequence is played at each gravity.

| zone | gK | fall from paws to floor s | floor bounce apex u (px) | bounces | still after s | pile top after the same 30 drops u | packing |
|---|---|---|---|---|---|---|---|
| Sunny | 1.0 | 1.02 | 0.12 (4.5) | 1 | 0.24 | 4.39 | 0.622 |
| Meteor | 0.6 | 1.32 | 0.34 (13.0) | 2 | 0.57 | 4.89 | 0.590 |
| Breeze | 1.3 | 0.90 | 0.12 (4.5) | 1 | 0.21 | 4.58 | 0.628 |
| Comet | 0.45 | 1.53 | 0.46 (17.3) | 2 | 0.77 | 5.01 | 0.593 |
| Meteor / Breeze / Comet on Easy | 0.7 / 1.225 / 0.5875 | 1.22 / 0.92 / 1.34 | 0.28 / 0.12 / 0.35 | 2 / 1 / 2 | 0.42 / 0.22 / 0.59 | | |

- **Floaty levels clearly feel different:** drops take 30–50 % longer, bounces are 3–4× higher (13–17 px against 4.5 px), and piles pack about 5 % looser. In real play the fall time for a 6 u drop is 0.95 s floaty, 0.75 s at 1 g and 0.64 s heavy.
- **Heavy is only felt as speed:** a 12 % faster fall, with the same 4.5 px bounce, because restitution is 0.15 at both 1 g and 1.3 g. If heavier should *sound or look* like a thump, a future option is `REST − 0.25·max(0, gK − 1)`. This is a feel tweak only and is not in the patch.
- **Fair:** level times and survival match the flat-1 g baseline within noise (see `deep_playtest.js --suite=gravity` in MECHANICS §6). The guide's landing error stays at 0.02–0.04 u at every gravity.

## 5. The level-up hop (HOP_VY 2.5 u/s) and the danger timer

**Doc mismatch:** `MECHANICS.md` still says `HOP_VY` 1.2 and a hop of about 0.03 u. The code uses **2.5**, which lifts resting eggs **0.11–0.15 u (4–6 px)**.

**Does the hop ever trigger the danger timer? Yes, but only on a near-full pod, and rarely in real play.**

### Shift 1: Sunny → Meteor (score 150)

- The pile is low: top p50 3.1 (Easy) / 3.9 (Normal) / 4.2 (Hard), max 10.0.
- In 300 **exactly paired** games (identical until the shift; hop on vs `HOP_VY` 0), there were 0 warnings, 0 rescues and 0 hop crossings either way.

### Shift 2: Breeze → Comet (1.3 → 0.45 g at 750)

On Normal the pile is tall at this shift: top p50 8.26 u, p90 9.76, with 35 % of shifts above 8.8.

Exact pairing patched only this shift, 174 shifts:

| Variant | rescue/game over ≤ 3 s after the shift | warnings ≤ 3 s |
|---|---|---|
| hop 2.5 (current) | **2** | 8 |
| hop 0 | 1 | 6 |
| hop 1.2 | 1 | 8 |
| **skip the hop if the pile top > DANGER_Y − 1 (proposed)** | **1** | 6 |
| freeze the danger timer during the shift | 1 | 6 |

So the hop caused **one extra, unearned rescue** in 174 tall-pile shifts.

### Forced worst case

Setup: fill the pod with no level-ups, let it settle 2 s with danger 0, shift lighter, then watch 4 s with no drops (16 piles per row):

| shift | settled top | current (2.5) | 1.2 | 0 | proposed skip |
|---|---|---|---|---|---|
| 1 → 0.6 | 9.6–9.8 | 4 / 4 piles push an egg over the line (`over` ≤ 0.22 s, no warning) | 2 / 4 (≤ 0.10 s) | 1 / 4 * | 1 / 4 * |
| 1.3 → 0.45 | 9.6–9.8 | 5 / 9 over the line; **1 warning + rescue with no input** (an egg resettled 9.707 → 9.809 u and stayed) | 2 / 9 (≤ 0.71 s), no warning | 0 | **0** |
| any | 8.6–9.6 | 0 over the line | 0 | 0 | 0 |

\* This pile was already resting at **9.7999 u**. When the pull drops, the solver's tiny compression (about 1e-4 u) relaxes and nudges it over the line, with or without a hop. It needs a pile settled within about 0.001 u of the line, so it is vanishingly rare. It is not a hop issue and is left alone.

### Fix

Add `HOP_CLEAR` = 1 u: skip the hop when any resting egg's top is above `DANGER_Y − 1` (8.8 u).

- The hop stays visible on 100 % of first shifts, about 97 % of Comet shifts on Easy and about 65 % on Normal.
- Re-simulated with the patched code: rescue or game over ≤ 3 s after a lighter shift went **2 → 0** in 909 shifts (kid4 / casual / bot 0.5 / bot 1 × Easy and Normal, 60 games each).

## 6. Recommended changes (exact; `docs/reports/playtest.patch`)

### 1. `CONFIG.HOP_CLEAR: 1` plus a guard in `_shiftGravity`

```js
if (from - gK > C.HOP_DG) {
  var top = 0, i, e;
  for (i = 0; i < this.eggs.length; i++) { e = this.eggs[i]; if (!e.falling && e.y + e.r > top) top = e.y + e.r; }
  if (top <= C.DANGER_Y - C.HOP_CLEAR) for (i = 0; i < this.eggs.length; i++) {
    e = this.eggs[i];
    if (!e.falling && e.touch) e.vy += C.HOP_VY;
  }
}
```

Evidence (§5):
- Exact pairing at Breeze → Comet: 2 → 1 rescues (the same as no hop at all).
- Forced near-line piles: 1 → 0 unearned rescues.
- Full re-sim with the patch: 2 → 0 rescues or game overs within 3 s of a lighter shift.
- Scores and survival are unchanged.

### 2. `GOALS = [150, 400, 700]` (was `[150, 400, 750]`), `GOAL_LOOP` unchanged

New goals:
- **Easy:** 115 / 300 / 525, then 900
- **Normal:** 150 / 400 / 700, then 1200 / 1700
- **Hard:** 180 / 480 / 840

Before → after: none (current) vs the patched code, 60 games per row, same seeds:

| player | diff | Breeze s p50 | Breeze in 45–90 s | reached Comet | score p50 | survive s p50 |
|---|---|---|---|---|---|---|
| kid4 | easy | 97 → **86** | 34 → **57 %** | 98 → 100 % | 1189 → 1156 | 515 → 500 |
| kid4 | normal | 111 → 95 | 14 → 37 % | 48 → 50 % | 709 → 715 | 322 → 323 |
| casual | easy | 73 → 63 | 93 → 87 % | 100 → 100 % | 1425 → 1413 | 453 → 448 |
| casual | normal | 82 → **73** | 67 → **73 %** | 75 → **85 %** | 989 → 936 | 284 → 280 |
| bot0.5 | normal | 73 → 63 | 87 → 86 % | 78 → 85 % | 869 → 901 | 223 → 224 |
| bot1 | normal | 69 → 59 | 79 → 81 % | 88 → 95 % | 1048 → 1044 | 242 → 245 |

- Sunny and Meteor do not change.
- The trade-off: skilled adults on Easy now clear Breeze in 46–53 s, near the bottom of the window (bot1 Easy: 55 % inside).

### 3. Test and doc updates

- **Unit tests (in the patch):**
  - Update the goal expectations to `[3, 1, 1200, 1700]`, Easy `[115, 300, 525, 900]` and Hard `[180, 480, 840]`.
  - New test: "no hop when the pile top is within HOP_CLEAR of the danger line". It uses a settled 9-egg pile with its top at 8.99 u, shifts 1.3 → 0.45 g, and checks the rise is < 0.01 u and the danger timer stays at 0.
  - Result: 32/32 pass.
- **`MECHANICS.md` (not in the patch):**
  - Change `HOP_VY` to 2.5 (hop ≈ 0.11–0.15 u) and add `HOP_CLEAR` 1.
  - Change the GOALS line to 150 / 400 / 700.

### Not recommended (tested)

- `HOP_VY` 1.2: it still pushes eggs over the line (≤ 0.71 s) and the hop becomes about 1 px, invisible.
- Freezing the danger timer during a shift: it does not help when an egg resettles *permanently* above the line.
- `DROP_COOLDOWN` 1.0: no real effect on spam.
- Changing the gravity values: the twist is already fair.
