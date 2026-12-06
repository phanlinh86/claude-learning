# Shield sim — exp_H15 — 30 rounds per cell, 20 min cap — exp_H15.json

## Survival and score

| Model | Diff | Survival min p10/med/p90 | Died ≤10 min / ≤cap | Died in loop 1 (in spring) | 1st heart lost med s (never) | Score p10/med/p90 | Level med | Clear spring / loop 1 |
|---|---|---|---|---|---|---|---|---|
| kid6 | hard | 3.2 / 5.0 / 13.4 | 83% / 100% | 53% (0%) | 171 (0%) | 1350 / 2110 / 6480 | 3 | 100% / 47% |
| casual | hard | 3.9 / 10.4 / 15.8 | 47% / 100% | 10% (0%) | 207 (0%) | 4230 / 8560 / 14780 | 10 | 100% / 90% |
| tank | hard | 3.0 / 5.7 / 15.1 | 80% / 100% | 37% (0%) | 142 (0%) | 2110 / 5050 / 13690 | 5 | 100% / 63% |
| bot0.6 | hard | 6.6 / 11.7 / 20.0 | 40% / 87% | 10% (0%) | 186 (0%) | 6750 / 13150 / 24150 | 11 | 100% / 90% |
| bot0.8 | hard | 17.8 / 20.0 / 20.0 | 7% / 23% | 0% (0%) | 380 (13%) | 21160 / 24970 / 27140 | 19 | 100% / 100% |

## Shield economy

| Model | Diff | Uptime | Earned/min | Absorbed/min | Bonks/min | Hits absorbed | Bonus share of score | Levels started shielded |
|---|---|---|---|---|---|---|---|---|
| kid6 | hard | 63% | 0.83 | 0.83 | 0.45 | 65% | 8% | 74% |
| casual | hard | 72% | 0.96 | 0.96 | 0.29 | 77% | 9% | 80% |
| tank | hard | 64% | 1.20 | 1.20 | 0.43 | 74% | 8% | 73% |
| bot0.6 | hard | 76% | 0.77 | 0.76 | 0.23 | 77% | 7% | 78% |
| bot0.8 | hard | 86% | 0.53 | 0.49 | 0.09 | 85% | 8% | 92% |

## Laps: snowball contacts/min → hearts lost/min, and share of runs that died in lap L

| Model | Diff | Lap 1 | Lap 2 | Lap 3 | Lap 4+ | Died lap 1 / 2 / 3 / 4+ |
|---|---|---|---|---|---|---|
| kid6 | hard | 1.22 → 0.46 | 1.41 → 0.46 | 1.53 → 0.44 | 1.11 → 0.28 | 53% / 37% / 3% / 7% |
| casual | hard | 1.12 → 0.24 | 1.22 → 0.27 | 1.23 → 0.25 | 1.74 → 0.54 | 10% / 27% / 27% / 37% |
| tank | hard | 1.54 → 0.43 | 1.77 → 0.50 | 1.75 → 0.33 | 1.19 → 0.17 | 37% / 37% / 13% / 13% |
| bot0.6 | hard | 0.96 → 0.24 | 0.90 → 0.20 | 1.19 → 0.27 | 0.85 → 0.16 | 10% / 23% / 23% / 30% |
| bot0.8 | hard | 0.45 → 0.10 | 0.51 → 0.06 | 0.64 → 0.09 | 0.80 → 0.10 | 0% / 3% / 3% / 17% |

## Pacing: median s per level — loop 1 (spring/summer/autumn/winter) · loop 2

| Model | Diff | Loop 1 | Loop 2 | 1st pop s |
|---|---|---|---|---|
| kid6 | hard | 61 / 71 / 80 / 93 | 57 / 91 / 79 / 78 | 1.9 |
| casual | hard | 50 / 57 / 63 / 66 | 52 / 56 / 59 / 66 | 1.5 |
| tank | hard | 50 / 56 / 60 / 64 | 48 / 56 / 58 / 63 | 1.5 |
| bot0.6 | hard | 54 / 59 / 67 / 69 | 53 / 58 / 65 / 67 | 3.3 |
| bot0.8 | hard | 54 / 59 / 64 / 72 | 55 / 56 / 63 / 66 | 4.4 |

150 runs in 42 s.
