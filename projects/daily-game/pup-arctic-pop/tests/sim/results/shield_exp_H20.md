# Shield sim — exp_H20 — 30 rounds per cell, 20 min cap — exp_H20.json

## Survival and score

| Model | Diff | Survival min p10/med/p90 | Died ≤10 min / ≤cap | Died in loop 1 (in spring) | 1st heart lost med s (never) | Score p10/med/p90 | Level med | Clear spring / loop 1 |
|---|---|---|---|---|---|---|---|---|
| kid6 | hard | 2.4 / 5.0 / 13.1 | 90% / 100% | 57% (0%) | 150 (0%) | 1070 / 1950 / 5830 | 3 | 100% / 43% |
| casual | hard | 3.7 / 7.0 / 15.3 | 67% / 100% | 17% (0%) | 156 (0%) | 2600 / 5700 / 12850 | 6 | 100% / 83% |
| tank | hard | 2.7 / 5.2 / 9.6 | 93% / 100% | 47% (0%) | 66 (0%) | 1880 / 3280 / 9490 | 5 | 100% / 53% |
| bot0.6 | hard | 6.6 / 10.4 / 18.2 | 50% / 93% | 10% (0%) | 171 (0%) | 6550 / 10260 / 22860 | 10 | 100% / 90% |
| bot0.8 | hard | 14.1 / 20.0 / 20.0 | 10% / 40% | 0% (0%) | 254 (10%) | 17420 / 23570 / 26390 | 19 | 100% / 100% |

## Shield economy

| Model | Diff | Uptime | Earned/min | Absorbed/min | Bonks/min | Hits absorbed | Bonus share of score | Levels started shielded |
|---|---|---|---|---|---|---|---|---|
| kid6 | hard | 54% | 0.73 | 0.73 | 0.52 | 58% | 4% | 60% |
| casual | hard | 62% | 0.86 | 0.86 | 0.35 | 71% | 6% | 66% |
| tank | hard | 54% | 1.05 | 1.05 | 0.55 | 66% | 4% | 57% |
| bot0.6 | hard | 70% | 0.71 | 0.70 | 0.26 | 73% | 4% | 74% |
| bot0.8 | hard | 81% | 0.50 | 0.47 | 0.11 | 81% | 5% | 86% |

## Laps: snowball contacts/min → hearts lost/min, and share of runs that died in lap L

| Model | Diff | Lap 1 | Lap 2 | Lap 3 | Lap 4+ | Died lap 1 / 2 / 3 / 4+ |
|---|---|---|---|---|---|---|
| kid6 | hard | 1.18 → 0.51 | 1.50 → 0.59 | 1.27 → 0.46 | – → – | 57% / 33% / 10% / 0% |
| casual | hard | 1.16 → 0.34 | 1.22 → 0.37 | 1.20 → 0.34 | 1.45 → 0.38 | 17% / 43% / 17% / 23% |
| tank | hard | 1.52 → 0.53 | 1.74 → 0.60 | 2.00 → 0.53 | 1.06 → 0.53 | 47% / 43% / 7% / 3% |
| bot0.6 | hard | 0.94 → 0.30 | 0.87 → 0.19 | 1.19 → 0.35 | 0.79 → 0.14 | 10% / 30% / 30% / 23% |
| bot0.8 | hard | 0.45 → 0.12 | 0.50 → 0.08 | 0.60 → 0.09 | 0.78 → 0.13 | 0% / 10% / 0% / 30% |

## Pacing: median s per level — loop 1 (spring/summer/autumn/winter) · loop 2

| Model | Diff | Loop 1 | Loop 2 | 1st pop s |
|---|---|---|---|---|
| kid6 | hard | 61 / 69 / 80 / 91 | 57 / 91 / 79 / 78 | 1.9 |
| casual | hard | 50 / 57 / 64 / 66 | 52 / 55 / 59 / 66 | 1.5 |
| tank | hard | 50 / 56 / 60 / 63 | 48 / 56 / 58 / 64 | 1.5 |
| bot0.6 | hard | 54 / 59 / 67 / 69 | 52 / 58 / 65 / 67 | 3.3 |
| bot0.8 | hard | 54 / 59 / 64 / 72 | 55 / 56 / 63 / 66 | 4.4 |

150 runs in 39 s.
