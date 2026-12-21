# Independent playtest — end_k6_base — 12 games per cell, 25 min cap

## Survival, score, firsts

| Model | Diff | Survival min p10/med/p90 | Died | Score p10/med/p90 | Score/min | Level med | 1st point s (med) | 1st heart lost s p10/med | No bonk | Bonks/min |
|---|---|---|---|---|---|---|---|---|---|---|
| kid6 | normal | 8.1 / 19.4 / 25.0 | 75% | 4280 / 12050 / 15480 | 610 | 19 | 1.6 | 41 / 134 | 0% | 0.59 |

## Level pacing, loop 1 — median s (p90), clear rate; s include the 1.4 s "ready"

| Model | Diff | Cellar | Banquet | Clock | Belfry |
|---|---|---|---|---|---|
| kid6 | normal | 54 (63) 100% | 63 (76) 100% | 58 (67) 92% | 63 (70) 92% |

## Laps (endless loop): reach / median level s / pumpkins per min / bonks per min / points per min / pop rate

| Model | Diff | Lap 1 | Lap 2 | Lap 3 | Lap 4 | Lap 5 | Lap 6 |
|---|---|---|---|---|---|---|---|
| kid6 | normal | 100% · 61 s · 4.1 · 0.36 · 688 · 83% | 92% · 57 s · 4.8 · 0.63 · 690 · 83% | 75% · 56 s · 5.2 · 0.45 · 672 · 76% | 67% · 53 s · 5.5 · 0.52 · 654 · 76% | 58% · 51 s · 5.9 · 0.64 · 708 · 74% | 42% · 51 s · 6.2 · 0.67 · 610 · 68% |

## Play style

| Model | Diff | Pop rate | Jumps/min | Air pops | Sky pops/min | Best chain | Best streak |
|---|---|---|---|---|---|---|---|
| kid6 | normal | 77% | 0.6 | 3% | 0.03 | 3 | 36 |

## Magnet

| Model | Diff | Spawned/min | Popped/min | Got it | Escaped | Lost at clear | Uptime | pts/s on / off | pops/min on / off | escapes/min on / off | bonks/min on / off | Air / tier2+ pops on | Pts per window p10/med/p90 | Empty windows | Still pulled at end → escaped / popped | Pulled > 3 s | Max pull s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| kid6 | normal | 2.10 | 1.70 | 81% | 19% | 0% | 21% | 7.3 / 6.5 | 32.4 / 28.3 | 4.36 / 9.64 | 0.78 / 0.61 | 1% / 0% | 30 / 40 / 80 | 0% | 0.38 → 47% / 52% | 18 | 5.7 |

## Health + fairness

| Model | Diff | Bonks probed | Unavoidable @0.45 s / @0.8 s | Max items | Max pumpkins alive | Bad state |
|---|---|---|---|---|---|---|
| kid6 | normal | 0 | 0 / 0 | 7 | 1 | none |

Event counts (all cells): start 12, zone 212, go 212, puff 7270, emerge 7217, pop 5447, multup 227, chain 58, escape 1673, pumpkinwarn 953, bonk 120, pumpkinland 891, jump 113, land 113, boxfull 201, cleared 200, heal 91, dead 9, magnet 344, magnetend 342

Every event type fired.

12 runs in 5 s.
