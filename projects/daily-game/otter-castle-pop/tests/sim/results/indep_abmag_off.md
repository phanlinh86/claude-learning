# Independent playtest — abmag_off — 50 games per cell, 10 min cap, overrides {"all":{"magnetFirst":1000000000}}

## Survival, score, firsts

| Model | Diff | Survival min p10/med/p90 | Died | Score p10/med/p90 | Score/min | Level med | 1st point s (med) | 1st heart lost s p10/med | No bonk | Bonks/min |
|---|---|---|---|---|---|---|---|---|---|---|
| kid4 | easy | 10.0 / 10.0 / 10.0 | 0% | 5430 / 6000 / 6760 | 609 | 9 | 2.0 | 33 / 151 | 4% | 0.23 |
| kid4 | normal | 5.7 / 10.0 / 10.0 | 22% | 1550 / 2920 / 3670 | 304 | 6 | 2.0 | 23 / 105 | 0% | 0.46 |
| kid6 | easy | 10.0 / 10.0 / 10.0 | 0% | 9460 / 10540 / 11310 | 1047 | 12 | 1.6 | 52 / 210 | 8% | 0.23 |
| kid6 | normal | 10.0 / 10.0 / 10.0 | 8% | 4600 / 5500 / 6350 | 559 | 9 | 1.5 | 41 / 149 | 2% | 0.38 |
| adult | easy | 10.0 / 10.0 / 10.0 | 0% | 12770 / 13180 / 13730 | 1323 | 13 | 1.6 | 50 / 251 | 20% | 0.16 |
| adult | normal | 10.0 / 10.0 / 10.0 | 2% | 8220 / 8880 / 9840 | 898 | 12 | 1.4 | 55 / 137 | 4% | 0.35 |

## Level pacing, loop 1 — median s (p90), clear rate; s include the 1.4 s "ready"

| Model | Diff | Cellar | Banquet | Clock | Belfry |
|---|---|---|---|---|---|
| kid4 | easy | 51 (69) 100% | 64 (83) 100% | 71 (90) 100% | 79 (98) 100% |
| kid4 | normal | 77 (93) 100% | 81 (115) 98% | 94 (128) 92% | 100 (124) 84% |
| kid6 | easy | 40 (44) 100% | 45 (51) 100% | 50 (56) 100% | 55 (64) 100% |
| kid6 | normal | 50 (62) 100% | 62 (72) 100% | 59 (73) 100% | 64 (75) 98% |
| adult | easy | 39 (41) 100% | 43 (44) 100% | 46 (48) 100% | 49 (51) 100% |
| adult | normal | 46 (48) 100% | 49 (53) 100% | 50 (57) 100% | 50 (55) 100% |

## Laps (endless loop): reach / median level s / pumpkins per min / bonks per min / points per min / pop rate

| Model | Diff | Lap 1 | Lap 2 | Lap 3 | Lap 4 | Lap 5 | Lap 6 |
|---|---|---|---|---|---|---|---|
| kid4 | easy | 100% · 66 s · 2.3 · 0.25 · 646 · 65% | 100% · 61 s · 2.7 · 0.23 · 675 · 63% | 92% · 45 s · 2.6 · 0.24 · 933 · 78% | – | – | – |
| kid4 | normal | 100% · 88 s · 4.2 · 0.40 · 331 · 50% | 84% · 79 s · 4.1 · 0.46 · 360 · 55% | – | – | – | – |
| kid6 | easy | 100% · 47 s · 2.4 · 0.16 · 1141 · 91% | 100% · 46 s · 2.9 · 0.22 · 1200 · 89% | 100% · 43 s · 3.0 · 0.40 · 1181 · 87% | 84% · 34 s · 2.5 · 0.00 · 1521 · 98% | – | – |
| kid6 | normal | 100% · 59 s · 4.2 · 0.38 · 607 · 76% | 98% · 58 s · 4.8 · 0.42 · 610 · 73% | 92% · 50 s · 4.2 · 0.24 · 732 · 81% | – | – | – |
| adult | easy | 100% · 45 s · 2.5 · 0.15 · 1402 · 99% | 100% · 42 s · 2.8 · 0.20 · 1509 · 99% | 100% · 40 s · 3.0 · 0.24 · 1577 · 98% | 100% · 33 s · 2.5 · 0.00 · 1726 · 99% | – | – |
| adult | normal | 100% · 48 s · 4.2 · 0.32 · 1003 · 94% | 100% · 47 s · 4.9 · 0.32 · 1029 · 92% | 100% · 45 s · 5.1 · 0.48 · 991 · 90% | – | – | – |

## Play style

| Model | Diff | Pop rate | Jumps/min | Air pops | Sky pops/min | Best chain | Best streak |
|---|---|---|---|---|---|---|---|
| kid4 | easy | 65% | 0.0 | 0% | 0.00 | 0 | 14 |
| kid4 | normal | 50% | 0.0 | 0% | 0.00 | 0 | 10 |
| kid6 | easy | 89% | 0.3 | 2% | 0.04 | 2 | 43 |
| kid6 | normal | 75% | 0.7 | 4% | 0.05 | 2 | 27 |
| adult | easy | 99% | 0.3 | 2% | 0.01 | 2 | 104 |
| adult | normal | 92% | 1.8 | 10% | 0.14 | 4 | 53 |

## Magnet

| Model | Diff | Spawned/min | Popped/min | Got it | Escaped | Lost at clear | Uptime | pts/s on / off | pops/min on / off | escapes/min on / off | bonks/min on / off | Air / tier2+ pops on | Pts per window p10/med/p90 | Empty windows | Still pulled at end → escaped / popped | Pulled > 3 s | Max pull s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| kid4 | easy | 0.00 | 0.00 | 0% | 0% | 0% | 0% | 0.0 / 3.7 | 0.0 / 17.4 | 0.00 / 9.47 | 0.00 / 0.24 | 0% / 0% | – / – / – | 0% | 0.00 → 0% / 0% | 0 | 0.0 |
| kid4 | normal | 0.00 | 0.00 | 0% | 0% | 0% | 0% | 0.0 / 2.9 | 0.0 / 16.6 | 0.00 / 16.36 | 0.00 / 0.49 | 0% / 0% | – / – / – | 0% | 0.00 → 0% / 0% | 0 | 0.0 |
| kid6 | easy | 0.00 | 0.00 | 0% | 0% | 0% | 0% | 0.0 / 8.7 | 0.0 / 25.1 | 0.00 / 3.04 | 0.00 / 0.25 | 0% / 0% | – / – / – | 0% | 0.00 → 0% / 0% | 0 | 0.0 |
| kid6 | normal | 0.00 | 0.00 | 0% | 0% | 0% | 0% | 0.0 / 5.7 | 0.0 / 25.6 | 0.00 / 8.58 | 0.00 / 0.41 | 0% / 0% | – / – / – | 0% | 0.00 → 0% / 0% | 0 | 0.0 |
| adult | easy | 0.00 | 0.00 | 0% | 0% | 0% | 0% | 0.0 / 12.7 | 0.0 / 27.9 | 0.00 / 0.38 | 0.00 / 0.18 | 0% / 0% | – / – / – | 0% | 0.00 → 0% / 0% | 0 | 0.0 |
| adult | normal | 0.00 | 0.00 | 0% | 0% | 0% | 0% | 0.0 / 10.7 | 0.0 / 32.6 | 0.00 / 2.98 | 0.00 / 0.39 | 0% / 0% | – / – / – | 0% | 0.00 → 0% / 0% | 0 | 0.0 |

## Health + fairness

| Model | Diff | Bonks probed | Unavoidable @0.45 s / @0.8 s | Max items | Max pumpkins alive | Bad state |
|---|---|---|---|---|---|---|
| kid4 | easy | 0 | 0 / 0 | 5 | 1 | none |
| kid4 | normal | 0 | 0 / 0 | 6 | 1 | none |
| kid6 | easy | 0 | 0 / 0 | 5 | 1 | none |
| kid6 | normal | 0 | 0 / 0 | 6 | 1 | none |
| adult | easy | 0 | 0 / 0 | 4 | 1 | none |
| adult | normal | 0 | 0 / 0 | 6 | 1 | none |

Event counts (all cells): start 300, zone 3277, go 3267, puff 85273, emerge 84911, pop 65532, multup 3237, chain 887, escape 18274, pumpkinwarn 9652, bonk 879, pumpkinland 9126, jump 1593, land 1584, boxfull 3000, cleared 2994, heal 749, dead 16, magnet 0, magnetend 0

**Never fired:** magnet, magnetend

300 runs in 88 s.
