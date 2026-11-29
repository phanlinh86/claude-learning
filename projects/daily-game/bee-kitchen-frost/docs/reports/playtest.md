# Bizzy's Frosty Kitchen — high-speed playtest

Playtester's report, 2026-11-29. Independent of the mechanics engineer's `tests/sim/run.js` (its numbers in
`tests/sim/results/shipped.md` agree with mine within seed noise). `game/` was not changed.

## How it was played
- Harness: `tests/sim/playtest.js` (real `game/js/{rng,world,bot}.js` in a `vm` with a fake `window`, 60 fps frames,
  1/120 s world steps, worker threads). Tables: `tests/sim/report.js`. Candidates: `tests/sim/cand/*.json`, passed in
  through `new BKF.World({ config, diff })` (+ `configByDiff` for a per-difficulty config test).
- ≈ 9 000 rounds, ≈ 330 simulated hours in total.
- Players (each "finger" uses `setTarget` like real touch; the hold-* players use `setAxis` like a keyboard):
  - `bot0 / 0.3 / 0.6 / 0.8 / 1`: the shipped `BKF.Bot`.
  - `kid4`: the engineer's 4-year-old model. It re-looks every 0.8 s, aims ±40 px off, ignores jellies half the time,
    lets go of the screen and wanders.
  - `kid4lazy` (new): a younger or distracted 4-year-old. It looks every 1.2 s, aims ±50 px off, ignores jellies
    75 % of the time, wanders a lot, takes 3 s to start and never goes for honey.
  - `kid6` (new): a 6-year-old. It looks every 0.5 s, aims ±25 px off and ignores jellies 30 % of the time.
  - `adult`: a casual adult.
  - Exploit and spam players: idle, corner, spout (finger under Frostie), hugRock, circleTight, circleWide (circling
    Frostie), spam (random taps 3/s), zigzag, holdLeft / holdUp / holdDown / holdDiag (one key held), pingpong
    (left/right along the bottom lane).
- A "dry spell" is the longest wait between two catches in a zone (or from the start of the zone). "Melt %" is
  flakes that melted on the floor ÷ (melted + caught).
- The shield counterfactual replays the same seeds with `shieldEvery = ∞`.

Reproduce:
```
SET=main,kid,shield,exploit node tests/sim/playtest.js --n 80 --nx 30 --out tests/sim/results/pt/shipped-all.json
node tests/sim/playtest.js --n 80 --tuning tests/sim/cand/F-global40-fridge.json --out tests/sim/results/pt/F-all.json
node tests/sim/report.js F tests/sim/results/pt/F-all.json
```
(The full shipped and F tables are in `tests/sim/results/pt/shipped.md` and `F.md`.)

## Verdict on the shipped tuning
In good shape for adults and bots. Normal and Hard have a clean skill curve and the zone lengths sit in the target
band. **The weak spot is the target audience on Easy**: the 4-year-old models spend most of a zone hovering *next
to* a flake. The 34 px catch radius is smaller than a small child's aiming error, so about half the flakes melt
and the waits between catches get long. A second, smaller issue: on Normal, the step up at the Fridge (a second
jelly) is a wall for a 6-year-old.

### Shipped: players × difficulty (n = 80 per row, one loop = 4 zones)
| player | diff | zone clear % co / fr / fz / ib | loop | s/zone median | 1st flake med (p90) | dry spell med (p90) | pinch/min | shields/zone | melt % |
|---|---|---|---|---|---|---|---|---|---|
| bot0 | easy | 100 / 100 / 100 / 100 | 100 % | 23 / 26 / 29 / 32 | 1.9 (2.6) | 4.3 (8.9) | 0.36 | 0.72 | 2 % |
| bot0 | normal | 88 / 43 / 23 / 0 | 0 % | 46 / 47 / 48 / – | 1.9 (2.6) | 4.5 (6.5) | 3.15 | 1.49 | 2 % |
| bot0 | hard | 33 / 8 / 0 / – | 0 % | 44 / 44 / – / – | 1.9 (2.6) | 4.3 (5.7) | 5.58 | 0.91 | 2 % |
| bot0.3 | normal | 96 / 62 / 56 / 22 | 8 % | 44 / 45 / 49 / 47 | 1.8 (2.4) | 4.4 (5.8) | 2.60 | 1.71 | 0 % |
| bot0.3 | hard | 51 / 41 / 0 / – | 0 % | 42 / 42 / – / – | 1.8 (2.4) | 4.3 (5.5) | 4.32 | 1.31 | 1 % |
| bot0.6 | normal | 100 / 98 / 91 / 75 | 66 % | 43 / 46 / 49 / 50 | 1.7 (2.2) | 4.8 (5.9) | 1.44 | 1.97 | 1 % |
| bot0.6 | hard | 91 / 71 / 42 / 18 | 5 % | 43 / 43 / 47 / 48 | 1.6 (2.1) | 4.8 (6.1) | 2.56 | 1.73 | 2 % |
| bot0.8 | normal | 100 / 100 / 100 / 100 | 100 % | 44 / 45 / 49 / 50 | 1.7 (2.2) | 4.9 (6.3) | 0.36 | 1.71 | 1 % |
| bot0.8 | hard | 100 / 100 / 99 / 78 | 78 % | 43 / 44 / 48 / 47 | 1.7 (2.2) | 5.0 (6.1) | 1.00 | 1.96 | 2 % |
| bot1 | normal | 100 / 100 / 100 / 100 | 100 % | 44 / 45 / 49 / 50 | 1.6 (2.1) | 5.1 (6.5) | 0.12 | 1.03 | 1 % |
| bot1 | hard | 100 / 100 / 99 / 99 | 98 % | 44 / 44 / 48 / 49 | 1.6 (2.1) | 5.2 (7.0) | 0.41 | 1.50 | 3 % |
| **kid4lazy** | easy | 99 / 90 / 73 / 27 | **18 %** | **87 / 97 / 110 / 109** | **10.6 (20.5)** | **19.7 (32.4)** | 1.01 | 0.96 | **66 %** |
| **kid4** | easy | 100 / 99 / 100 / 99 | 98 % | 53 / 60 / 72 / 73 | 3.3 (10.9) | **13.5 (19.7)** | 0.79 | 1.10 | **48 %** |
| kid4 | normal | 11 / 0 / – / – | 0 % | 95 / – / – / – | 3.3 (10.9) | 12.3 (18.0) | 3.50 | 0.55 | 47 % |
| kid6 | easy | 100 / 100 / 100 / 100 | 100 % | 28 / 33 / 36 / 38 | 2.2 (5.5) | 7.2 (10.3) | 0.31 | 0.71 | 9 % |
| **kid6** | normal | 90 / **31** / 32 / 0 | 0 % | 58 / 60 / 64 / – | 2.2 (5.5) | 7.2 (10.0) | 2.59 | 1.39 | 14 % |
| adult | easy | 100 / 100 / 100 / 100 | 100 % | 23 / 26 / 29 / 31 | 1.8 (2.2) | 4.5 (5.7) | 0.06 | 0.45 | 0 % |
| adult | normal | 100 / 99 / 95 / 75 | 70 % | 45 / 47 / 49 / 52 | 1.8 (2.2) | 5.0 (6.4) | 1.12 | 1.56 | 1 % |
| adult | hard | 93 / 77 / 58 / 12 | 5 % | 43 / 44 / 46 / 51 | 1.8 (2.1) | 4.7 (5.8) | 2.34 | 1.57 | 2 % |

Scores (p10 / median / p90): adult Normal 1642 / 2150 / 2310, adult Hard 442 / 1236 / 1833, kid4 Easy
1151 / 1269 / 1435, bot1 Normal 2224 / 2347 / 2472. Easy rows for bot0.3–bot1 look like adult Easy (all clear, 22–32 s
per zone).

### Findings
1. **Time to first point is good.** The median is 1.6–2.2 s for bots and adults and 3.3 s for kid4. Only the
   distracted kid waits long: median 10.6 s, p90 20 s (it starts 3 s late and misses the first pop-ups).
2. **Seconds per zone.** Normal/Hard: 43–52 s (inside 45–90, at the low end). kid4 on Easy: 53–73 s (in band).
   kid4lazy on Easy: 87–110 s, too long, and that is time spent missing, not playing. Adults and kid6 on Easy:
   22–38 s. That is short, but Easy is the 3–5 setting, so I leave the goals alone.
3. **Melt rate and dry spells are the Easy problem.** For bots and adults the melt rate is 0–3 %. For kid4 it is
   48 % and for kid4lazy 66 %, with median dry spells of 13.5 s and 19.7 s (p90 20–32 s). The cause is that the
   catch radius `pickR` 34 px is smaller than a child's aim error (±40–50 px). The bee settles *beside* the flake
   and the child does not understand why it was not caught. A longer `flakeLife` alone halves the melts that
   annoy, but it does not shorten the dry spells (candidate A below). A larger `pickR` does.
4. **The first zone on Easy is comfortable** for kid4/kid6: 100 % clear, median 0–1 pinch, never below 2 of 5
   hearts. For kid4lazy it clears 98 % of the time, but only 19 % of its runs are pinch-free and 2 % lose all five
   hearts in the Countertop. Those children ignore the single jelly 75 % of the time.
5. **Shield: it does not trivialise anything, but it carries Normal.**

   | player | diff | shields/run | blocks/run (= hearts saved) | loop with / without | game over with / without |
   |---|---|---|---|---|---|
   | kid4 | easy | 4.4 | 3.4 | 98 % / 54 % | 3 % / 46 % |
   | adult | easy | 1.8 | 0.8 | 100 % / 100 % | 0 % / 0 % |
   | adult | normal | 6.1 | **5.9** | **70 % / 6 %** | 30 % / 94 % |
   | adult | hard | 4.8 | 4.8 | 5 % / 0 % | 95 % / 100 % |
   | bot0.6 | normal | 7.6 | 7.6 | 66 % / 18 % | 34 % / 83 % |
   | bot0.8 | hard | 7.8 | 7.6 | 78 % / 46 % | 23 % / 54 % |

   - On Normal/Hard ≈ 97 % of the bubbles get used, and each one saves a heart. An adult gets ≈ 6 saves on top of
     3 hearts per loop, so jelly contact happens about every 20 s. That is the intended "boing" rhythm, and the
     bubble is a real reward, so I would keep it.
   - On Easy it never decides the Countertop (100 % with or without the bubble). It is what lets kid4 finish the
     2-jelly Ice Cellar (loop 98 % vs 54 %), which is what it is there for.
   - Shield bonus (+25) only shows up for strong players on Easy, where few jellies pop the bubble.
6. **No exploit on Normal/Hard.** Every exploit and spam strategy dies at 0 zones within 16–66 s (100 % game over).
   On Easy:
   - Players that never sweep never clear a zone. That covers idle, corner, under the spout, hugRock, tight circle,
     and holding one key. They score 0–50 points, though corner, holdLeft and holdDiag survive 300 s because
     wandering jellies only bump on Easy.
   - Players that sweep the floor do clear zones: zigzag (4 zones, 342 pts/min), circleWide (3 zones), spam
     (2 zones, 90 % clear the Countertop) and pingpong (1 zone). For a 3–5-year-old, sweeping the floor *is*
     playing. All of them score far less per minute than a real adult on Easy (≈ 1050/min).
7. **Difficulty curve on Normal.** Fridge clear rates on shipped Normal: kid6 31 %, bot0.3 62 %, bot0 43 %. In every
   case the drop comes from the second jelly at the Fridge (`normal.jellies` 1 → 2), which is a cliff after a
   90–96 % Countertop. Hard is properly hard: adult loop 5 %, bot0.8 78 %, bot1 98 %.

## Proposed changes (config only, no code)
```js
// world.js CONFIG
pickR: 40,                              // was 34: catch radius (ground-point distance)
// world.js DIFFICULTY
easy:   { flakeLife: 20 }               // was 14: a resting flake waits longer before it melts
normal: { jellies: [1, 1, 2, 3] }       // was [1, 2, 2, 3]: the Fridge keeps one jelly; the 2nd comes at the Freezer
```
Candidate files: `tests/sim/cand/F-global40-fridge.json` (this package), plus A (Easy flakeLife only), B (B is
the same as this package without the Normal change), C (+ Easy flakesOnField 4: no gain), D (Easy-only pickR 44),
E (global pickR 40 only) and G (Normal jellies only).

### Re-simulated with the package (same seeds, n = 80)
| player | diff | metric | shipped | **proposed** |
|---|---|---|---|---|
| kid4lazy | easy | loop cleared | 18 % | **46 %** |
| kid4lazy | easy | s/zone median co/fr/fz/ib | 87 / 97 / 110 / 109 | **72 / 78 / 88 / 91** |
| kid4lazy | easy | melt % · dry spell med (p90) | 66 % · 19.7 (32.4) s | **53 % · 16.6 (26.5) s** |
| kid4 | easy | s/zone median | 53 / 60 / 72 / 73 | **41 / 47 / 51 / 59** |
| kid4 | easy | melt % · dry spell med (p90) | 48 % · 13.5 (19.7) s | **27 % · 10.4 (16.1) s** |
| kid4 | easy | Countertop pinch-free · min hearts left | 42 % · 2 | **51 % · 2** |
| kid4lazy | easy | Countertop 1st flake p90 · pinch-free · min hearts | 21.7 s · 19 % · 0 | **17.0 s · 33 % · 2** |
| kid6 | normal | zone clear co/fr/fz/ib | 90 / 31 / 32 / 0 | **88 / 77 / 26 / 7** |
| bot0.3 | normal | zone clear · loop | 96 / 62 / 56 / 22 · 8 % | **94 / 99 / 64 / 23 · 14 %** |
| bot0 | normal | zone clear | 88 / 43 / 23 / 0 | **88 / 84 / 37 / 5** |
| adult | normal | loop · s/zone | 70 % · 45–52 s | **80 % · 44–50 s** |
| adult | hard | loop | 5 % | 9 % |
| bot0.8 / bot1 | hard | loop | 78 % / 98 % | 84 % / 96 % |
| adult | normal | shield counterfactual loop with / without | 70 % / 6 % | 80 % / 20 % (the bubble still matters, a bit less) |
| exploits | normal / hard | any zone cleared | ≤ 7 % / 0 % | ≤ 7 % / 0 % (unchanged) |
| zigzag | easy | pts/min | 342 | 522 (still < half an adult's) |

What the package does:
- Easy is calmer for the target age. Melts drop by 20 points, the waits between catches get shorter, and kid4's
  zones are about 10 s shorter. kid4lazy's zones move into the 45–90 s band and it finishes the loop 2.5× as often.
- Normal gets a smooth curve: the Fridge is no longer a cliff for a 6-year-old or a weak player.
- Hard and the exploit picture are practically unchanged. The global `pickR` 40 alone moves adult Normal/Hard by
  only +6 / +4 loop points (candidate E), so there is no need for a per-difficulty radius.

Optional, needs a one-line code change: let `DIFFICULTY.easy.pickR = 44` override the config. In `_pickups`, use
`var pr = this.diff.pickR || c.pickR`. Candidate D measured this on Easy: the kid4lazy Countertop drops from 88 s to
66 s, its first-flake p90 from 21.7 s to 14.7 s and its melts to 48 %. The catch: kid4's Countertop drops to 38 s,
under the 45 s floor. I would only do it together with Easy `goal[0]` 12 → 14.

Not proposed:
- Easy `flakesOnField` 4 (candidate C): no gain, because supply is not the bottleneck.
- Longer Easy goals: they would punish the distracted child.
- A smaller shield on Normal: Normal is fair as it is with the bubble.

After applying: run `node tests/unit/run.js`. The asserts that touch these values use `C.pickR` and
`DIFFICULTY.*` symbolically, and `jellies` is checked with `>=`, so [1, 1, 2, 3] passes. Also update the
MECHANICS.md §2 table.
