# Independent playtest — end_prop — 12 games per cell, 25 min cap, overrides {"all":{"lapGap":0.04},"normal":{"healLaps":2}}

## Survival, score, firsts

| Model | Diff | Survival min p10/med/p90 | Died | Score p10/med/p90 | Score/min | Level med | 1st point s (med) | 1st heart lost s p10/med | No bonk | Bonks/min |
|---|---|---|---|---|---|---|---|---|---|---|
| adult | normal | 12.5 / 15.5 / 18.8 | 100% | 10730 / 13810 / 16270 | 883 | 18 | 1.4 | 38 / 114 | 0% | 0.37 |
| kid6 | normal | 8.2 / 11.8 / 16.1 | 100% | 4470 / 7140 / 9710 | 603 | 11 | 1.6 | 41 / 134 | 0% | 0.47 |
| bot1.0 | normal | 25.0 / 25.0 / 25.0 | 0% | 30110 / 32260 / 34180 | 1275 | 27 | 3.1 | 196 / 739 | 67% | 0.01 |

## Level pacing, loop 1 — median s (p90), clear rate; s include the 1.4 s "ready"

| Model | Diff | Cellar | Banquet | Clock | Belfry |
|---|---|---|---|---|---|
| adult | normal | 49 (52) 100% | 52 (54) 100% | 52 (54) 100% | 52 (60) 100% |
| kid6 | normal | 54 (63) 100% | 63 (76) 100% | 58 (67) 92% | 63 (70) 92% |
| bot1.0 | normal | 53 (57) 100% | 55 (58) 100% | 56 (59) 100% | 55 (60) 100% |

## Laps (endless loop): reach / median level s / pumpkins per min / bonks per min / points per min / pop rate

| Model | Diff | Lap 1 | Lap 2 | Lap 3 | Lap 4 | Lap 5 | Lap 6 |
|---|---|---|---|---|---|---|---|
| adult | normal | 100% · 51 s · 4.1 · 0.40 · 976 · 95% | 100% · 50 s · 4.8 · 0.42 · 1020 · 95% | 100% · 49 s · 5.2 · 0.24 · 1050 · 93% | 100% · 46 s · 5.4 · 0.38 · 938 · 93% | 75% · 46 s · 5.5 · 0.14 · 782 · 89% | 17% · 43 s · 5.2 · 0.00 · 885 · 92% |
| kid6 | normal | 100% · 61 s · 4.1 · 0.36 · 688 · 83% | 92% · 57 s · 4.8 · 0.30 · 708 · 81% | 83% · 56 s · 5.0 · 0.47 · 621 · 81% | 33% · 60 s · 5.4 · 0.49 · 542 · 78% | – | – |
| bot1.0 | normal | 100% · 54 s · 4.2 · 0.02 · 1402 · 93% | 100% · 55 s · 4.8 · 0.00 · 1348 · 88% | 100% · 52 s · 5.2 · 0.02 · 1416 · 88% | 100% · 51 s · 5.4 · 0.03 · 1347 · 87% | 100% · 50 s · 6.0 · 0.03 · 1400 · 84% | 100% · 48 s · 6.2 · 0.00 · 1473 · 85% |

## Play style

| Model | Diff | Pop rate | Jumps/min | Air pops | Sky pops/min | Best chain | Best streak |
|---|---|---|---|---|---|---|---|
| adult | normal | 93% | 1.5 | 8% | 0.08 | 4 | 68 |
| kid6 | normal | 81% | 0.5 | 3% | 0.04 | 3 | 34 |
| bot1.0 | normal | 87% | 12.5 | 90% | 0.96 | 7 | 49 |

## Magnet

| Model | Diff | Spawned/min | Popped/min | Got it | Escaped | Lost at clear | Uptime | pts/s on / off | pops/min on / off | escapes/min on / off | bonks/min on / off | Air / tier2+ pops on | Pts per window p10/med/p90 | Empty windows | Still pulled at end → escaped / popped | Pulled > 3 s | Max pull s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| adult | normal | 2.08 | 1.97 | 95% | 5% | 0% | 25% | 10.5 / 11.7 | 32.0 / 33.6 | 1.52 / 2.68 | 0.43 / 0.39 | 4% / 2% | 30 / 70 / 120 | 0% | 0.16 → 25% / 75% | 6 | 5.6 |
| kid6 | normal | 2.10 | 1.66 | 79% | 21% | 0% | 21% | 7.1 / 6.5 | 30.1 / 26.9 | 3.80 / 7.19 | 0.65 / 0.47 | 3% / 1% | 30 / 40 / 80 | 0% | 0.29 → 29% / 71% | 9 | 5.6 |
| bot1.0 | normal | 2.08 | 2.05 | 98% | 2% | 0% | 26% | 16.4 / 17.9 | 29.9 / 32.9 | 3.79 / 5.33 | 0.03 / 0.01 | 93% / 60% | 50 / 100 / 190 | 0% | 0.75 → 10% / 89% | 12 | 5.1 |

## Health + fairness

| Model | Diff | Bonks probed | Unavoidable @0.45 s / @0.8 s | Max items | Max pumpkins alive | Bad state |
|---|---|---|---|---|---|---|
| adult | normal | 0 | 0 / 0 | 6 | 1 | none |
| kid6 | normal | 0 | 0 / 0 | 6 | 1 | none |
| bot1.0 | normal | 0 | 0 / 0 | 6 | 1 | none |

Event counts (all cells): start 36, zone 701, go 701, puff 21131, emerge 20884, pop 17932, multup 924, chain 4398, escape 2671, pumpkinwarn 2910, bonk 136, pumpkinland 2749, jump 4105, land 4096, boxfull 666, cleared 666, heal 61, dead 24, magnet 1206, magnetend 1196

Every event type fired.

36 runs in 32 s.
