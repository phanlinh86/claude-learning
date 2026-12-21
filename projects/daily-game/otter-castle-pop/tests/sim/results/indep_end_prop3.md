# Independent playtest — end_prop3 — 12 games per cell, 25 min cap, overrides {"all":{"lapGap":0.04},"normal":{"healLaps":3}}

## Survival, score, firsts

| Model | Diff | Survival min p10/med/p90 | Died | Score p10/med/p90 | Score/min | Level med | 1st point s (med) | 1st heart lost s p10/med | No bonk | Bonks/min |
|---|---|---|---|---|---|---|---|---|---|---|
| adult | normal | 15.3 / 16.7 / 18.8 | 100% | 12860 / 15570 / 17360 | 895 | 19 | 1.4 | 38 / 114 | 0% | 0.37 |
| kid6 | normal | 8.2 / 16.1 / 19.1 | 100% | 4470 / 9450 / 10580 | 592 | 15 | 1.6 | 41 / 134 | 0% | 0.50 |

## Level pacing, loop 1 — median s (p90), clear rate; s include the 1.4 s "ready"

| Model | Diff | Cellar | Banquet | Clock | Belfry |
|---|---|---|---|---|---|
| adult | normal | 49 (52) 100% | 52 (54) 100% | 52 (54) 100% | 52 (60) 100% |
| kid6 | normal | 54 (63) 100% | 63 (76) 100% | 58 (67) 92% | 63 (70) 92% |

## Laps (endless loop): reach / median level s / pumpkins per min / bonks per min / points per min / pop rate

| Model | Diff | Lap 1 | Lap 2 | Lap 3 | Lap 4 | Lap 5 | Lap 6 |
|---|---|---|---|---|---|---|---|
| adult | normal | 100% · 51 s · 4.1 · 0.40 · 976 · 95% | 100% · 50 s · 4.8 · 0.42 · 1020 · 95% | 100% · 49 s · 5.2 · 0.24 · 1069 · 93% | 100% · 46 s · 5.5 · 0.47 · 988 · 92% | 100% · 46 s · 5.6 · 0.21 · 882 · 90% | 33% · 43 s · 5.5 · 0.41 · 897 · 91% |
| kid6 | normal | 100% · 61 s · 4.1 · 0.36 · 688 · 83% | 92% · 57 s · 4.8 · 0.30 · 708 · 81% | 83% · 56 s · 5.2 · 0.69 · 611 · 79% | 75% · 60 s · 5.4 · 0.38 · 586 · 75% | 42% · 49 s · 5.3 · 0.20 · 609 · 79% | – |

## Play style

| Model | Diff | Pop rate | Jumps/min | Air pops | Sky pops/min | Best chain | Best streak |
|---|---|---|---|---|---|---|---|
| adult | normal | 93% | 1.5 | 9% | 0.08 | 4 | 68 |
| kid6 | normal | 79% | 0.6 | 4% | 0.06 | 4 | 34 |

## Magnet

| Model | Diff | Spawned/min | Popped/min | Got it | Escaped | Lost at clear | Uptime | pts/s on / off | pops/min on / off | escapes/min on / off | bonks/min on / off | Air / tier2+ pops on | Pts per window p10/med/p90 | Empty windows | Still pulled at end → escaped / popped | Pulled > 3 s | Max pull s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| adult | normal | 2.08 | 1.95 | 94% | 6% | 0% | 25% | 10.5 / 11.8 | 32.5 / 33.8 | 1.57 / 2.88 | 0.43 / 0.40 | 4% / 2% | 30 / 70 / 120 | 0% | 0.16 → 27% / 73% | 7 | 5.6 |
| kid6 | normal | 2.11 | 1.59 | 76% | 24% | 1% | 20% | 7.3 / 6.4 | 30.7 / 26.8 | 3.63 / 8.00 | 0.66 / 0.50 | 3% / 1% | 30 / 40 / 80 | 0% | 0.30 → 28% / 71% | 10 | 5.6 |

## Health + fairness

| Model | Diff | Bonks probed | Unavoidable @0.45 s / @0.8 s | Max items | Max pumpkins alive | Bad state |
|---|---|---|---|---|---|---|
| adult | normal | 0 | 0 / 0 | 6 | 1 | none |
| kid6 | normal | 0 | 0 / 0 | 6 | 1 | none |

Event counts (all cells): start 24, zone 421, go 421, puff 12558, emerge 12501, pop 10659, multup 522, chain 301, escape 1720, pumpkinwarn 1722, bonk 162, pumpkinland 1624, jump 416, land 416, boxfull 397, cleared 397, heal 90, dead 24, magnet 676, magnetend 671

Every event type fired.

24 runs in 10 s.
