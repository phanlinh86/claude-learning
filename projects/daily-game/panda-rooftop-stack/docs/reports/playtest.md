# Tofu's Cupcake Skyline: high-speed playtest (2026-12-12)

This report only describes what the sims found. Nothing in `game/` was changed. Every proposed change was tested on a patched copy of `world.js` held in memory (`tests/sim/playtest-variants.js`).

**Grid:** 43 rows (difficulty × player model) × 60 seeds × up to 600 s = **2,580 baseline games**, plus about 4,200 more games for the variants. The world ran headless at 1/60 s frames on 960×540, plus iPhone and iPad portrait rows. Total wall time was about 4 minutes.

**How to reproduce:**

```
node tests/sim/playtest.js --seeds 60 --time 600          # baseline → results/playtest-base.json (gitignored)
node tests/sim/playtest.js --variant P1 --seeds 60 --only "^easy "
node tests/sim/playtest-compare.js P1 P2 P3               # base → variant tables
node tests/sim/playtest.js --report                       # all tables → results/playtest-tables.md
node tests/sim/sweep.js [--variant floatFix]              # uniform-tap sweep + float-band probe
node tests/sim/kid-diag.js [--variant P1]                 # where the young kid's hearts go
node tests/sim/magmiss.js                                 # magnetic drops by release offset → outcome
```

**Player models** (`tests/sim/players.js`, `players2.js`):

| model | what it does |
|---|---|
| `bot0.35 … bot0.9` | stock `TCS.Bot` at that skill |
| `kid` | a 4–6-year-old: reacts in 0.45–0.95 s, 15 % late taps, 10 % random taps, 12 % double taps, distracted, rough aim |
| `kid6` | a 6-year-old (the REQUIREMENT reference) |
| `adult` | a casual adult |
| `spam` | taps every 50–150 ms |
| `random` | one blind tap per box at a random moment |
| `magnetHunter` | aims only for the floating magnet (oracle timing), then taps magnetic boxes blindly |
| `magnetWaiter` | holds every box up to 6 s hoping a magnet appears, then plays like the adult |
| `appleGreed` | frame-perfect cupcake farmer |
| `adult-noCupcakes` | the adult with cupcakes never spawning (ignores them completely) |
| `*-noMagnet` | counterfactual: magnets never spawn |

## 1. Survival, score, first point, Moon (baseline)

| diff · player | game over % (10 min) | survival p10 / p50 s | score p10 / p50 / p90 | 1st point p50 (p90) s | planets p50 | Moon clear % | Moon time p50 (p90) s | level time p50 s | Perfect % |
|---|---|---|---|---|---|---|---|---|---|
| easy kid (4–6) | **100** | 77 / **192** | 205 / 820 / 1745 | 4.3 (7.9) | 1 | **87** | 81 (98) | 86 | 47 |
| easy kid6 | 3 | 600 / 600 | 4535 / 5400 / 5920 | 4.1 (7.5) | 7 | **100** | **60** (73) | 76 | 67 |
| easy kid @ iPhone portrait | 60 | 199 / 468 | 745 / 2840 / 4135 | 4.9 (8.3) | 4 | 97 | 81 (98) | 93 | 56 |
| easy adult | 0 | 600 / 600 | 12835 / 13380 / 14965 | 4.0 (7.4) | 11 | 100 | 42 (49) | 45 | 92 |
| easy bot0.35 / 0.9 | 0 / 0 | 600 | 12005 / 20000 (p50) | 4.0 | 12 / 14 | 100 | 45 / 36 | 45 / 36 | 75 / 100 |
| normal adult | 20 | 370 / 600 | 4970 / 9685 / 11000 | 2.3 (4.0) | 11 | 100 | 39 (44) | 43 | 56 |
| normal adult @ iPad portrait | 0 | 600 / 600 | 9910 / 11430 / 12025 | 2.5 (4.3) | 12 | 100 | 39 | 43 | 66 |
| normal bot0.35 / 0.5 / 0.7 / 0.9 | 100 / 100 / 47 / 0 | 96 / 158 / 600 / 600 (p50) | 800 / 1765 / 13635 / 23470 (p50) | 2.2–2.3 | 2 / 3 / 15 / 18 | 75 / 97 / 100 / 100 | 31 / 26 / 21 / 19 | 38 / 37 / 35 / 29 | 40 / 45 / 54 / 85 |
| normal kid (if left on Normal) | 100 | 19 / 27 | 15 / 30 / 130 | 4.1 | 0 | 3 | — | — | 14 |
| hard adult | 87 | 96 / 295 | 835 / 3440 / 7885 | 2.0 (3.4) | 5 | 100 | 35 (47) | 41 | 41 |
| hard bot0.5 / 0.7 / 0.9 | 100 / 98 / 0 | 66 / 252 / 600 (p50) | 430 / 3135 / 18345 (p50) | 1.9 | 1 / 6 / 18 | 57 / 100 / 100 | 35 / 27 / 16 | 38 / 34 / 29 | 28 / 36 / 57 |
| spam (E / N / H) | 100 | 10 / 6 / 6 | 45 / 15 / 10 (p50) | 0.5 | 0 | 0 | — | — | 14 / 0 / 0 |
| random (E / N / H) | 100 | 34 / 14 / 12 (p50) | 30 / 15 / 15 (p50) | 3.3–6.9 | 0 | 0 | — | — | 9 / 3 / 4 |
| appleGreed (E / N / H) | 0 | 600 | 21035 / 33815 / 32780 (p50) | 0.5–2.2 | 15 / 21 / 20 | 100 | 29 / 19 / 17 | 35 / 24 / 23 | 97–98 |

The default difficulty is Easy (`main.js` settings), so the Normal kid row only matters if a parent switches to Normal.

## 2. Level pacing per planet: time p50 · clear % of those who reached it · hearts lost on that planet

| diff · player | Moon L1 | Mars L1 | Saturn L1 | Neptune L1 | Moon L2 | Mars L2 | Saturn L2 | Neptune L2 |
|---|---|---|---|---|---|---|---|---|
| easy kid (4–6) | 81 s · 87% · 3.1 | 93 · 54% · 3.9 | 101 · 43% · 4.0 | 110 · 8% · 4.5 | — | — | — | — |
| easy kid6 | 60 · 100% · 0.8 | 74 · 100% · 1.3 | 76 · 100% · 1.4 | 89 · 100% · 1.3 | 66 · 100% · 0.9 | 79 · 97% · 1.6 | 82 · 88% · 1.8 | — |
| easy adult | 42 · 100% · 0.0 | 43 · 100% · 0.0 | 43 · 100% · 0.0 | 50 · 100% · 0.1 | 41 · 100% · 0.0 | 43 · 100% · 0.0 | 48 · 100% · 0.1 | 54 · 100% · 0.1 |
| normal adult | 39 · 100% · 0.2 | 42 · 100% · 0.3 | 42 · 98% · 0.5 | 48 · 98% · 0.9 | 38 · 100% · 0.2 | 44 · 97% · 0.6 | 41 · 98% · 0.6 | 49 · 95% · 1.3 |
| normal bot0.5 | 26 · 97% · 0.9 | 32 · 91% · 1.1 | 41 · 81% · 2.0 | 50 · 63% · 2.5 | 35 · 85% · 1.2 | 44 · 78% · 2.1 | 45 · 44% · 2.8 | 45 · 63% · 2.3 |
| normal bot0.9 | 19 · 100% · 0.0 | 22 · 100% · 0.0 | 21 · 100% · 0.0 | 21 · 100% · 0.0 | 19 · 100% · 0.0 | 21 · 100% · 0.0 | 28 · 100% · 0.0 | 38 · 100% · 0.0 |
| hard adult | 35 · 100% · 0.6 | 38 · 90% · 1.3 | 41 · 81% · 1.4 | 52 · 75% · 2.4 | 35 · 94% · 1.2 | 41 · 94% · 1.3 | 46 · 69% · 2.1 | 54 · 85% · 2.2 |
| hard bot0.7 | 27 · 100% · 0.6 | 33 · 95% · 1.6 | 36 · 84% · 1.6 | 40 · 83% · 2.0 | 32 · 90% · 0.8 | 36 · 86% · 1.7 | 34 · 68% · 2.3 | 38 · 52% · 2.9 |

- **Target of about 45–90 s per level for a casual player:**
  - Easy kid6 takes 60–89 s, Easy adult 42–54 s, and Normal adult 38–49 s. All are inside the target or at its lower edge.
  - The Normal adult's Moon (39 s) and the Easy adult's Moon (42 s) are slightly fast. The adult model thinks for only 0.5–1.3 s per box, so real casual adults will be a few seconds slower. No change is proposed.
  - Bots take 19–50 s, which is expected: they tap quickly.
- **The Moon on Easy is easy for a 6-year-old.** kid6 clears it in 100 % of games (p50 60 s) and loses 0.8 of its 5 hearts there. This passes the REQUIREMENT.
- **The 4–6-year-old struggles.** That kid clears the Moon in 87 % of games but loses 3.1 of 5 hearts doing it. Only 54 % clear Mars, and every game ends within a p50 of 192 s. See finding F1.
- **Loop 2 is only slightly harder than loop 1.** Across the 2nd trip, a Normal adult loses 0.2–1.3 hearts per planet (loop 1: 0.2–0.9) and clears 95–100 % of planets. Hard bot0.7's Neptune clear rate drops from 83 % to 52 %. The +12 % swing, +6 % g, −6 % Perfect zone and +1 goal per loop add up to a gentle ramp, which matches "a bit faster each loop". No change is proposed.

## 3. The magnet

| diff · player | spawned / level | caught / level | planets with 0 spawns % | magnetic drops % | Perfect % magnetic | Perfect % plain | miss % magnetic | miss % plain | miss % magnetic, release ≤ 1 box off | popped by life / tower / goal (of spawned) | blocked spawns | max boxes between spawns p90 (max) | magnet cupcakes % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| easy kid | 1.94 | 1.65 | 0 | 29 | 89 | 23 | 6.0 | 28.9 | 0 | 3 / 34 / 0 of 240 | 0 | 9 (10) | 38 |
| easy kid6 | 1.95 | 1.68 | 0 | 35 | 96 | 46 | 2.8 | 11.9 | 0 | 0 / 118 / 0 of 868 | 0 | 8 (11) | 40 |
| easy adult | 1.98 | 1.77 | 0 | 39 | 100 | 87 | 0.0 | 0.4 | 0 | 0 / 156 / 0 of 1417 | 0 | 7 (8) | 43 |
| normal adult | 1.43 | 1.27 | 0 | 25 | 98 | 41 | 0.4 | 4.8 | 0 | 0 / 111 / 0 of 960 | 0 | 10 (11) | 30 |
| normal adult @ iPad portrait | 1.31 | 1.22 | 0 | 26 | 100 | 54 | 0.0 | 2.1 | 0 | 21 / 43 / 4 of 979 | 0 | 9 (11) | 30 |
| normal bot0.7 | 1.44 | 1.28 | 0 | 29 | 64 | 47 | 10.3 | 2.6 | 0 | 0 / 139 / 0 of 1222 | 0 | 9 (11) | 32 |
| hard adult | 1.25 | 1.11 | 0 | 21 | 96 | 25 | 0.6 | 8.8 | 0 | 0 / 59 / 0 of 463 | 0 | 10 (12) | 25 |
| easy / normal / hard magnetHunter | 2.14 / 1.20 / 1.00 | 2.08 / 1.03 / 0.86 | 0 | 46 / 28 / 26 | 36 / 27 / 20 | 72 / 39 / 25 | 48 / 62 / 70 | 0.1 / 3.3 / 4.5 | 0 | — | 0 | 7–9 | 21–38 |
| normal magnetWaiter | 1.26 | 1.10 | 0 | 25 | 99 | 44 | 0.3 | 3.7 | 0 | 0 / 56 / 0 of 444 | 0 | 9 (11) | 29 |

**What a blind tap gets** (`sweep.js`: a release at every 1/120 s of one swing period, tower of 4 boxes; plain → magnetic):

| diff | Moon: Perfect % | Moon: stays % | Moon: Perfect window per pass | Neptune L2: stays % |
|---|---|---|---|---|
| easy | 8 → 42 | 18 → 48 | 0.27 → 1.44 s | 18 → 46 |
| normal | 4 → 26 | 12 → 31 | 0.07 → 0.47 s | 13 → 30 |
| hard | 2 → 22 | 11 → 27 | 0.03 → 0.33 s | 11 → 27 |

**Magnetic drops by how far off the box was released** (`magmiss.js`, all 74k magnetic drops):

| plain offset at release | Perfect % | stays (edge) % | miss % |
|---|---|---|---|
| 0–0.5 box | 100 | 0 | 0 |
| 0.5–1 box | 96.8 | 3.2 | 0 |
| 1–1.4 box | 35.6 | 49.1 | 15.2 |
| 1.4–1.8 box | 0 | 1.4 | 98.6 |
| > 1.8 box | 0 | 0 | 100 |

- **Frequency is on target.** Players catch 1.1–1.3 magnets per planet on Normal (target 1–2), about 1.7–1.8 on Easy and about 1.0–1.1 on Hard. Catch rates are 85–90 %.
- **No spawn starvation.** No planet went without a magnet spawn, no spawn was blocked by the gap rule, and the most boxes between two spawns was 7–10 at p90 (12 at most). Holding the box does not help: `magnetWaiter` gains nothing, because magnets come from placed boxes, not time. It only slows its planets to 70–110 s.
- **The magnet does not make the game trivial.** A blind tap with a magnet still stays only 31 % of the time on Normal (27 % on Hard). `magnetHunter`, which taps magnetic boxes blindly, misses 48–70 % of them and dies sooner than the adult. For players who aim, the magnet is strong: Normal adult Perfects go from 41 % on plain drops to 98 % on magnetic drops, and the Perfect window grows about 7× on Normal. It only covers 21–39 % of drops, though. On Normal it lowers the adult's game-over rate from 40 % to 20 % (Hard: 97 % → 87 %). That is a good power-up, and no change is proposed.
- **No magnetic box lands off the tower when it shouldn't.** There were 0 misses among magnetic drops released within 1 box of the target. Every magnetic miss was released more than 1 box off, where a plain box would miss too, so the magnet never turns a stay into a miss. The bots miss more often with magnetic boxes (normal bot0.7: 10.3 % vs 2.6 %). That comes from `TCS.Bot`'s crossing logic on the curved prediction, not from the game. Human models miss 0–1 % of magnetic drops.
- **Finding F2: in landscape the magnet's "life 3" never happens.** See below.

## 4. Heart economy and cupcakes

| diff · player | hearts lost / min | cake hearts / min | planet hearts / min | gain : loss | cakes at full hearts % | cupcakes / planet | hearts lost / planet |
|---|---|---|---|---|---|---|---|
| easy kid (4–6) | 2.65 | 0.86 | 0.38 | 0.47 | 10 | 8.2 | 3.65 |
| easy kid6 | 0.99 | 0.60 | 0.28 | 0.89 | 49 | 7.9 | 1.26 |
| easy adult | 0.04 | 0.04 | 0.00 | — | 98 | 7.9 | 0.04 |
| normal adult | 0.80 | 0.51 | 0.20 | 0.88 | 74 | 8.5 | 0.65 |
| normal adult-noCupcakes | 0.79 | 0.01 | 0.51 | 0.65 | 87 | 0.6 | 0.63 |
| hard adult | 1.82 | 0.94 | 0.35 | 0.71 | 53 | 8.8 | 1.47 |
| hard adult-noCupcakes | 1.67 | 0.02 | 0.58 | 0.36 | 25 | 0.6 | 1.21 |
| normal appleGreed | 0.00 | 0.00 | 0.00 | — | 100 | 9.2 | 0.00 |

- A planet gives about 8 cupcakes, which bake about 1.6 cakes, plus 1 heart on arrival. Competent players are usually at full hearts when a cake arrives (74–100 % of cakes are wasted).
- **Cupcakes matter for survival.** A player who never gets cupcakes is far more likely to lose: Normal adult game over goes from 20 % to 62 %, and Hard from 87 % to 100 %.
- **Cupcake farming is not an exploit.** The frame-perfect farmer collects only 8 % more cupcakes per planet than the adult (9.2 vs 8.5). Cupcakes come per box, not over time, and hearts are capped. Deliberate misses cost 1 heart each but would need 5 cupcakes to pay back.
- **Spam tapping is not an exploit.** Spam ends in 6–10 s with 0 planets cleared, and a random tapper in 12–34 s. The drop buffer keeps only one press, and double taps during the fall are dropped.

## 5. Findings and proposals

### F1: Easy is too harsh for a 4–6-year-old (kid passes the 6-year-old bar, but the younger kid does not)
`kid-diag.js` shows where the young kid's misses come from on the Easy Moon:

| tap type | share of taps | miss rate | share of misses |
|---|---|---|---|
| on-time | 69 % | 14 % | 38 % |
| late | 14 % | 55 % | 30 % |
| random | 9 % | 73 % | 25 % |

There are no topples, and 25 % of all the kid's drops miss. The magnet already lowers the kid's miss rate from 29 % to 6 % (`kid-noMagnet`: Moon clear 62 %, survival 131 s), so more magnets and a slower swing are the levers that matter.

**Proposal P1 (CONFIG only; changes Easy and nothing else):**

```
CONFIG.difficulty.easy.swing        0.52 → 0.45   (balloon period 6.9 s → 8.0 s on the Moon)
CONFIG.difficulty.easy.hearts       5    → 6
CONFIG.difficulty.easy.magnetEvery  0.6  → 0.4    (Moon stays 2 boxes: round(4×0.4) = 2; Mars–Neptune 3 → 2 boxes)
```

Before → after (60 seeds × 600 s per row; `results/compare-P1+P2+P3.md`):

| Easy · player | game over % | survival p50 s | Moon clear % | Mars clear % | Moon time p50 s | level time p50 s | magnets caught / planet | hearts lost / planet | Perfect % |
|---|---|---|---|---|---|---|---|---|---|
| kid (4–6) | 100 → **85** | 192 → **318** | 87 → **92** | 54 → **89** | 81 → 77 | 86 → 93 | 1.65 → 1.94 | 3.65 → 3.43 | 47 → 53 |
| kid @ iPhone portrait | 60 → **20** | 468 → 600 | 97 → 98 | 90 → 98 | 81 → 81 | 93 → 95 | 1.73 → 2.00 | 2.60 → 2.08 | 56 → 62 |
| kid6 | 3 → 2 | 600 → 600 | 100 → 100 | 100 → 100 | 60 → 61 | 76 → 73 | 1.68 → 1.92 | 1.26 → 0.95 | 67 → 72 |
| adult | 0 → 0 | 600 → 600 | 100 → 100 | 100 → 100 | 42 → **49** | 45 → 48 | 1.77 → 2.01 | 0.04 → 0.01 | 92 → 96 |
| bot0.35 | 0 → 0 | 600 | 100 | 100 | 45 → 50 | 45 → 52 | 1.81 → 2.01 | 0.33 → 0.39 | 75 → 80 |
| spam / random | 100 → 100 | 10 → 13 / 34 → 41 | 0 → 0 | — | — | — | — | — | — |

- Each lever alone gave only a small gain. On its own, the slower swing gives a game-over rate of 98 %, more magnets 98 %, and 6 hearts 100 %. Together they make the 4–6-year-old's first two planets playable.
- Pacing stays in the target: the Easy adult's Moon now takes 49 s (it was 42 s, just under target), and the kid takes 77–93 s.
- Time to first point on Easy moves from 4.0 s to 4.5 s at p50 (p90 from 7.4 s to 8.5 s), because the swing is slower. This is acceptable.
- Exploits stay dead: spam and random tappers still end their games in under 45 s.
- Normal and Hard are untouched.

**Optional P2: P1 plus `CONFIG.difficulty.easy.crate 1.45 → 1.6`** (wider boxes). It goes further for the kid: game over 75 %, survival 356 s, Mars clear 95 %; kid on iPhone portrait 7 % game over. The cost is visual: Easy boxes become 1.76 units wide on a 2.4-unit plinth. Apply it only if the visual tester agrees.

**Note: landscape is harder than portrait for the same child.** The kid's game-over rate on Easy is 100 % in landscape vs 60 % in iPhone portrait. Measured in box widths, the swing amplitude is 3.0 units in landscape vs about 2.0 units in portrait (`computeLayout().swingA`), so the balloon crosses the tower about 1.5× faster in landscape. P1 narrows the gap. Closing it fully would need a layout code change, which this playtest does not propose.

### F2: In landscape, a floating magnet or cupcake that isn't caught always pops at the next landing (so "life 3" never happens)
- **What happens:** `sweep.js` places a magnet out of the box's path and drops a Perfect box. At every landscape size (960×540, iPhone 844×390, iPad 1180×820) the magnet is gone right after the landing, both at the top and at the bottom of the band. In the full grid, 0 landscape magnets ever reached `life` 3. All uncaught magnets were popped "by the tower" (e.g. Easy adult 156 of 1,417 spawns, Normal adult 111 of 960). Only the portrait layouts show `life` pops.
- **Why:** in landscape the float band is only 0.25 unit tall (0.40 on iPad) and sits 0.45–0.7 unit above the tower top. One box is 0.73 unit tall (1.06 on Easy). The pop test `m.y > tower.topY − r` uses the float's lagged `y`: `baseY` follows the camera target at `apples.follow` = 3/s. The new top is therefore always above the float on the very step the box lands. The same rule silently removes floating cupcakes (`_appleStep`).
- **Effect:**
  - The kid gets one chance at each magnet instead of three boxes' worth.
  - The magnet pops right as a box lands elsewhere, which reads as "it vanished".
  - MECHANICS §2 ("lives 3 new boxes") is not true on the main layout.
- **Fix:** this cannot be done with CONFIG. Raising `apples.follow` would make floats jump on screen. It needs a 2-line code change, tested as variant `floatFix` (`playtest-variants.js`): test the anchor, not the lagged position.
  ```
  _magnetStep: if (this._camTarget() + m.sy > this.tower.topY - m.r) this._magnetPop(m);
  _appleStep:  if (this._camTarget() + c.sy > this.tower.topY - c.r) { c.state = 'gone'; }
  ```
  - Proof from `sweep.js --variant floatFix`: an uncaught magnet now survives the next landing at every landscape and portrait size, except at the very bottom of the band in iPhone portrait on Normal, which is the intended "tower grew into it" case.
  - Results on Easy (base → floatFix): kid magnets caught per planet 1.65 → 1.77, survival 192 → 211 s, Mars clear 54 → 58 %.
  - With P1 added (P1 → P3): kid game over 85 → 78 %, survival 318 → 379 s.
  - No other row changes noticeably.
  - A float that survives can't overlap the new box: if it were in the box's path, the falling box would have caught it.

### Things checked that need no change
- **Spam tapping, blind tapping, holding for a magnet, farming cupcakes:** none of these is an exploit (§3, §4).
- **Magnet frequency, starvation, the pull's bounds:** all fine (§3). The 1–1.8-box fade band does what MECHANICS §2 promises: it sometimes rescues a release that is far off, and never makes one worse.
- **Normal and Hard balance:**
  - Normal adult: 20 % game over in 10 minutes, about 11 planets, 39–49 s per planet.
  - Hard adult: 87 % game over, p50 295 s.
  - Both are reasonable. Loop 2 is a gentle ramp.
- **iPad and iPhone portrait:** Normal adult rows match landscape pacing (39–54 s per planet), with fewer losses (0.23 vs 0.65 hearts per planet).

## 6. Recommended changes (summary)

| # | key in `game/js/world.js` CONFIG | before | after | evidence |
|---|---|---|---|---|
| 1 | `difficulty.easy.swing` | 0.52 | **0.45** | P1 (applied together with 2 and 3) |
| 2 | `difficulty.easy.hearts` | 5 | **6** | P1 |
| 3 | `difficulty.easy.magnetEvery` | 0.6 | **0.4** | P1 |
| 4 (optional, visual check first) | `difficulty.easy.crate` | 1.45 | 1.6 | P2 |
| 5 (code, not CONFIG) | pop test in `_magnetStep` / `_appleStep` | lagged `y` | anchor `_camTarget() + sy` | floatFix, P3 |

Results: `tests/sim/results/playtest-tables.md` (every baseline table), `compare-*.md`, `sweep-*.md`. Per-game JSON dumps are gitignored; regenerate them with the commands above.
