# Playtest — cd18far230 — 60 rounds per cell, 15 min cap — overrides overrides_cd18far230.json

## Survival, score, progress

| Model | Diff | Survival min p10/p25/med/p75/p90 | Died ≤ cap | Death level med | Score p10/med/p90 | Score/min | Level p10/med/p90 | 1st catch s med (p90, none) | Clear L1 / loop 1 |
|---|---|---|---|---|---|---|---|---|---|
| kid4 | easy | 9.9 / 11.2 / 12.0 / 13.2 / 14.5 | 97% | 11 | 8360 / 10200 / 12780 | 862 | 9 / 11 / 14 | 4.3 (4.3, 0%) | 100% / 100% |
| kid4 | normal | 3.3 / 4.5 / 6.4 / 8.0 / 9.9 | 100% | 5 | 1410 / 3340 / 5080 | 520 | 2 / 5 / 7 | 3.5 (5.6, 0%) | 100% / 67% |
| kid6 | easy | 11.7 / 12.5 / 13.7 / 15.0 / 15.0 | 70% | 13 | 11780 / 14420 / 16940 | 1066 | 12 / 14 / 15 | 4.3 (4.3, 0%) | 100% / 100% |
| kid6 | normal | 5.2 / 7.0 / 9.6 / 10.4 / 11.5 | 98% | 8 | 3510 / 6420 / 8070 | 700 | 5 / 8 / 10 | 3.5 (3.5, 0%) | 100% / 93% |
| casual | easy | 15.0 / 15.0 / 15.0 / 15.0 / 15.0 | 5% | 15 | 17320 / 19030 / 20360 | 1265 | 15 / 16 / 16 | 4.2 (4.3, 0%) | 100% / 100% |
| casual | normal | 9.9 / 10.5 / 12.2 / 14.1 / 15.0 | 88% | 11 | 9100 / 11270 / 14580 | 942 | 9 / 11 / 13 | 3.5 (3.5, 0%) | 100% / 100% |
| bot0.8 | easy | 15.0 / 15.0 / 15.0 / 15.0 / 15.0 | 0% | – | 17730 / 19390 / 20600 | 1286 | 15 / 16 / 16 | 4.3 (4.3, 0%) | 100% / 100% |
| bot0.8 | normal | 13.4 / 15.0 / 15.0 / 15.0 / 15.0 | 18% | 12 | 13090 / 15000 / 16020 | 1002 | 12 / 13 / 14 | 3.5 (3.5, 0%) | 100% / 100% |
| lazy | easy | 15.0 / 15.0 / 15.0 / 15.0 / 15.0 | 5% | 14 | 16200 / 17760 / 19320 | 1187 | 15 / 15 / 16 | 4.2 (4.3, 0%) | 100% / 100% |
| lazy | normal | 10.1 / 10.6 / 12.8 / 14.4 / 15.0 | 83% | 10 | 7910 / 9820 / 11730 | 786 | 9 / 11 / 13 | 3.5 (3.5, 0%) | 100% / 100% |
| sproutPark | easy | 14.2 / 15.0 / 15.0 / 15.0 / 15.0 | 15% | 13 | 11310 / 12650 / 13560 | 841 | 14 / 15 / 15 | 4.3 (4.3, 0%) | 100% / 100% |
| sproutPark | normal | 9.9 / 10.6 / 11.7 / 13.8 / 15.0 | 88% | 10 | 5640 / 6680 / 8150 | 558 | 8 / 10 / 12 | 3.5 (3.5, 0%) | 100% / 100% |

## Level pacing: median s per level (zone → cleared), levels 1–12

| Model | Diff | L1 | L2 | L3 | L4 | L5 | L6 | L7 | L8 | L9 | L10 | L11 | L12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| kid4 | easy | 47 | 56 | 61 | 75 | 47 | 52 | 59 | 76 | 47 | 52 | 58 | 72 |
| kid4 | normal | 52 | 65 | 70 | 94 | 53 | 66 | 69 | 103 | 67 | – | – | – |
| kid6 | easy | 44 | 51 | 56 | 72 | 45 | 51 | 56 | 71 | 42 | 50 | 53 | 68 |
| kid6 | normal | 46 | 56 | 65 | 84 | 48 | 57 | 68 | 83 | 54 | 64 | 68 | 82 |
| casual | easy | 44 | 51 | 56 | 69 | 45 | 50 | 55 | 68 | 43 | 49 | 54 | 67 |
| casual | normal | 45 | 54 | 60 | 76 | 49 | 57 | 63 | 80 | 50 | 58 | 68 | 81 |
| bot0.8 | easy | 44 | 51 | 57 | 69 | 45 | 50 | 55 | 68 | 43 | 49 | 53 | 67 |
| bot0.8 | normal | 46 | 55 | 61 | 74 | 50 | 57 | 65 | 79 | 50 | 60 | 66 | 82 |
| lazy | easy | 44 | 51 | 57 | 69 | 45 | 51 | 56 | 68 | 44 | 50 | 54 | 66 |
| lazy | normal | 46 | 58 | 63 | 76 | 50 | 60 | 67 | 79 | 53 | 63 | 69 | 86 |
| sproutPark | easy | 46 | 56 | 61 | 76 | 47 | 53 | 60 | 75 | 46 | 54 | 58 | 71 |
| sproutPark | normal | 49 | 60 | 66 | 84 | 54 | 61 | 70 | 84 | 56 | 67 | 75 | 91 |

## Weather: catch rate (loop 1 / all), zaps per min played, mean star sideways travel px

| Model | Diff | Catch loop1 sun/rain/wind/snow | Catch all loops | Zap/min sun/rain/wind/snow | Drift px sun/rain/wind/snow |
|---|---|---|---|---|---|
| kid4 | easy | 0.92 / 0.91 / 0.92 / 0.91 | 0.91 / 0.92 / 0.92 / 0.91 | 0.56 / 0.91 / 0.84 / 0.75 | 0 / 0 / 34 / 0 |
| kid4 | normal | 0.86 / 0.84 / 0.83 / 0.76 | 0.86 / 0.84 / 0.83 / 0.76 | 0.58 / 1.27 / 0.81 / 1.01 | 0 / 0 / 47 / 0 |
| kid6 | easy | 1.00 / 1.00 / 0.98 / 0.96 | 0.99 / 0.99 / 0.98 / 0.96 | 0.40 / 0.75 / 0.54 / 0.40 | 0 / 0 / 35 / 0 |
| kid6 | normal | 0.98 / 0.96 / 0.92 / 0.87 | 0.98 / 0.96 / 0.92 / 0.87 | 0.60 / 0.97 / 0.87 / 0.61 | 0 / 0 / 49 / 0 |
| casual | easy | 1.00 / 1.00 / 1.00 / 1.00 | 1.00 / 1.00 / 1.00 / 1.00 | 0.09 / 0.37 / 0.20 / 0.12 | 0 / 0 / 35 / 0 |
| casual | normal | 1.00 / 1.00 / 0.98 / 0.97 | 1.00 / 0.99 / 0.98 / 0.97 | 0.41 / 0.67 / 0.40 / 0.17 | 0 / 0 / 50 / 0 |
| bot0.8 | easy | 1.00 / 0.99 / 0.99 / 0.99 | 1.00 / 0.99 / 0.99 / 1.00 | 0.05 / 0.12 / 0.08 / 0.07 | 0 / 0 / 37 / 0 |
| bot0.8 | normal | 0.99 / 0.98 / 0.98 / 0.99 | 0.99 / 0.99 / 0.99 / 0.99 | 0.17 / 0.25 / 0.15 / 0.19 | 0 / 0 / 53 / 0 |
| lazy | easy | 0.99 / 0.98 / 0.98 / 0.99 | 0.99 / 0.98 / 0.98 / 0.99 | 0.14 / 0.34 / 0.19 / 0.12 | 0 / 0 / 36 / 0 |
| lazy | normal | 0.98 / 0.96 / 0.95 / 0.96 | 0.97 / 0.95 / 0.95 / 0.95 | 0.40 / 0.58 / 0.35 / 0.21 | 0 / 0 / 50 / 0 |
| sproutPark | easy | 0.94 / 0.90 / 0.91 / 0.92 | 0.92 / 0.91 / 0.91 / 0.92 | 0.27 / 0.49 / 0.29 / 0.20 | 0 / 0 / 36 / 0 |
| sproutPark | normal | 0.92 / 0.90 / 0.88 / 0.88 | 0.91 / 0.91 / 0.88 / 0.88 | 0.44 / 0.73 / 0.49 / 0.28 | 0 / 0 / 49 / 0 |

## Gold, jets, streak

| Model | Diff | Gold / level | Gold share of stars | Gold caught (loop1 / all) | Jet/min (catch %) | Best streak med |
|---|---|---|---|---|---|---|
| kid4 | easy | 2.03 | 10% | 88% / 89% | 6.1 (24%) | 34 |
| kid4 | normal | 2.49 | 9% | 80% / 81% | 6.2 (24%) | 19 |
| kid6 | easy | 1.93 | 10% | 95% / 95% | 6.1 (45%) | 63 |
| kid6 | normal | 2.26 | 9% | 91% / 91% | 6.1 (36%) | 37 |
| casual | easy | 2.00 | 10% | 96% / 96% | 8.3 (84%) | 172 |
| casual | normal | 2.24 | 9% | 96% / 95% | 8.4 (81%) | 81 |
| bot0.8 | easy | 2.04 | 10% | 94% / 95% | 1.9 (87%) | 171 |
| bot0.8 | normal | 2.37 | 9% | 93% / 92% | 1.9 (86%) | 116 |
| lazy | easy | 2.09 | 10% | 95% / 95% | 7.5 (84%) | 96 |
| lazy | normal | 2.33 | 9% | 91% / 91% | 7.7 (81%) | 50 |
| sproutPark | easy | 2.11 | 10% | 88% / 89% | 0.0 (0%) | 18 |
| sproutPark | normal | 2.37 | 9% | 85% / 86% | 0.0 (0%) | 16 |

## Zap causes (share of all zaps) and medals (thresholds 700/2500/8000/13000)

| Model | Diff | Zap/min | Causes | Medals none/bronze/silver/gold/plat | Score @3/@5/@10 min med |
|---|---|---|---|---|---|
| kid4 | easy | 0.72 | no dodge 59%, mistook for star 21%, distracted 13%, snow slide 3%, wind push 2%, during Jet Hop 1%, late dodge 1% | 0% / 0% / 8% / 85% / 7% | 2860 / 4620 / 8900 |
| kid4 | normal | 0.88 | no dodge 62%, mistook for star 21%, distracted 12%, snow slide 3%, late dodge 1%, wind push 1%, during Jet Hop 1% | 0% / 30% / 70% / 0% / 0% | 1580 / 2520 / 3340 |
| kid6 | easy | 0.49 | no dodge 61%, late dodge 15%, mistook for star 12%, wind push 4%, distracted 4%, snow slide 2%, during Jet Hop 1% | 0% / 0% / 0% / 22% / 78% | 3440 / 5670 / 11520 |
| kid6 | normal | 0.72 | no dodge 57%, late dodge 15%, mistook for star 14%, wind push 7%, distracted 4%, snow slide 2%, during Jet Hop 1% | 0% / 5% / 83% / 12% / 0% | 2420 / 3470 / 6330 |
| casual | easy | 0.18 | no dodge 52%, late dodge 35%, wind push 11%, snow slide 1%, distracted 1% | 0% / 0% / 0% / 0% / 100% | 3570 / 6170 / 12850 |
| casual | normal | 0.38 | late dodge 51%, no dodge 32%, wind push 14%, snow slide 3%, distracted 1% | 0% / 0% / 5% / 72% / 23% | 3160 / 5150 / 9720 |
| bot0.8 | easy | 0.08 | unseen 40%, late dodge 32%, wind push 15%, snow slide 13% | 0% / 0% / 0% / 0% / 100% | 3570 / 6020 / 12700 |
| bot0.8 | normal | 0.18 | unseen 42%, late dodge 38%, snow slide 12%, wind push 9% | 0% / 0% / 0% / 10% / 90% | 3020 / 5240 / 10160 |
| lazy | easy | 0.18 | no dodge 54%, late dodge 36%, wind push 10%, snow slide 1% | 0% / 0% / 0% / 0% / 100% | 3430 / 5960 / 12140 |
| lazy | normal | 0.36 | no dodge 43%, late dodge 41%, wind push 13%, snow slide 2%, distracted 1% | 0% / 0% / 17% / 82% / 2% | 2530 / 4330 / 8060 |
| sproutPark | easy | 0.29 | late dodge 40%, no dodge 33%, wind push 15%, snow slide 11%, distracted 1% | 0% / 0% / 0% / 65% / 35% | 2620 / 4380 / 8790 |
| sproutPark | normal | 0.45 | late dodge 46%, no dodge 25%, wind push 18%, snow slide 10%, distracted 1% | 0% / 0% / 88% / 12% / 0% | 1780 / 2900 / 5740 |

## Sprout (helper)

| Model | Diff | Visits/min | Never met | 1st visit s med | Present % of time | Stay s p50/p90 | Eggs/visit | Leave: time / streak | Share of ALL eggs caught | While present: Sprout / Pebble / missed | Score from Sprout | Score from gold |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| kid4 | easy | 1.40 | 0% | 16 | 27% | 15.0 / 16.0 | 0.18 | 486 / 321 | 1% | 4% / 93% / 4% | 1% | 22% |
| kid4 | normal | 1.33 | 0% | 18 | 21% | 10.2 / 14.0 | 0.32 | 187 / 253 | 2% | 7% / 86% / 8% | 2% | 23% |
| kid6 | easy | 1.57 | 0% | 16 | 33% | 16.0 / 16.0 | 0.08 | 782 / 187 | 1% | 1% / 98% / 1% | 0% | 22% |
| kid6 | normal | 1.58 | 0% | 12 | 29% | 14.0 / 14.0 | 0.22 | 469 / 227 | 2% | 4% / 93% / 3% | 1% | 25% |
| casual | easy | 1.59 | 0% | 15 | 36% | 16.0 / 16.0 | 0.00 | 994 / 64 | 0% | 0% / 100% / 0% | 0% | 23% |
| casual | normal | 1.66 | 0% | 12 | 34% | 14.0 / 14.0 | 0.06 | 858 / 130 | 0% | 1% / 98% / 1% | 0% | 26% |
| bot0.8 | easy | 1.60 | 0% | 15 | 36% | 16.0 / 16.0 | 0.99 | 1018 / 38 | 8% | 17% / 82% / 0% | 5% | 22% |
| bot0.8 | normal | 1.70 | 0% | 12 | 35% | 14.0 / 14.0 | 1.05 | 1095 / 98 | 8% | 18% / 81% / 1% | 6% | 25% |
| lazy | easy | 1.65 | 0% | 15 | 35% | 16.0 / 16.0 | 1.25 | 901 / 188 | 10% | 23% / 75% / 2% | 7% | 22% |
| lazy | normal | 1.72 | 0% | 12 | 30% | 14.0 / 14.0 | 1.16 | 657 / 456 | 9% | 23% / 71% / 6% | 7% | 24% |
| sproutPark | easy | 1.89 | 0% | 16 | 15% | 3.0 / 10.6 | 0.57 | 60 / 1566 | 6% | 21% / 47% / 32% | 4% | 19% |
| sproutPark | normal | 2.03 | 0% | 12 | 14% | 2.5 / 8.8 | 0.56 | 39 / 1370 | 5% | 21% / 46% / 33% | 5% | 21% |

## Fairness: coconut X vs coin X (≤ catch half-width + 10 px)

| Model | Diff | Coconuts | Overlap ≤0.7 s (all / Sunny L1) | ≤1.2 s | Same spot (≤30 px, ≤0.35 s) |
|---|---|---|---|---|---|
| kid4 | easy | 2787 | 0% / 0% | 0% | 0% |
| kid4 | normal | 1966 | 0% / 0% | 0% | 0% |
| kid6 | easy | 3393 | 0% / 0% | 0% | 0% |
| kid6 | normal | 3312 | 0% / 0% | 1% | 0% |
| casual | easy | 4131 | 0% / 0% | 0% | 0% |
| casual | normal | 5694 | 0% / 0% | 1% | 0% |
| bot0.8 | easy | 4117 | 0% / 0% | 0% | 0% |
| bot0.8 | normal | 7884 | 0% / 0% | 1% | 0% |
| lazy | easy | 4090 | 0% / 0% | 0% | 0% |
| lazy | normal | 5858 | 0% / 0% | 1% | 0% |
| sproutPark | easy | 3904 | 0% / 0% | 0% | 0% |
| sproutPark | normal | 5316 | 0% / 0% | 1% | 0% |

## Wind slide (Windy Point loop 1, coins): final |landing − first X| px, share whose X left the basket width, time left then, speed needed, catch rate slid vs calm

| Model | Diff | Coins | Slide p50/p90/max px | Slid > half-width | Time left p50 (p10) s | Speed needed p50/p90 px/s | Catch slid / calm | Late slide (last 1 s) p50/p90/p99/max | Late > half-width (catch) |
|---|---|---|---|---|---|---|---|---|---|
| kid4 | easy | 1359 | 33 / 58 / 69 | 43% | 3.03 (3.03) | 5 / 9 | 88% / 89% | 0 / 1 / 4 / 8 | 0% (–) |
| kid4 | normal | 1781 | 48 / 83 / 101 | 69% | 2.48 (2.48) | 10 / 21 | 81% / 81% | 0 / 1 / 12 / 18 | 0% (–) |
| kid6 | easy | 1274 | 33 / 58 / 68 | 39% | 3.03 (3.03) | 5 / 9 | 94% / 94% | 0 / 1 / 4 / 8 | 0% (–) |
| kid6 | normal | 1719 | 50 / 88 / 102 | 69% | 2.48 (2.48) | 12 / 22 | 89% / 89% | 0 / 1 / 8 / 17 | 0% (–) |
| casual | easy | 1255 | 34 / 58 / 69 | 41% | 3.03 (3.03) | 5 / 9 | 95% / 96% | 0 / 1 / 5 / 7 | 0% (–) |
| casual | normal | 1636 | 49 / 89 / 102 | 69% | 2.48 (2.48) | 11 / 22 | 95% / 95% | 0 / 1 / 10 / 17 | 0% (–) |
| bot0.8 | easy | 1263 | 34 / 58 / 69 | 42% | 3.03 (3.03) | 5 / 9 | 95% / 95% | 0 / 1 / 5 / 7 | 0% (–) |
| bot0.8 | normal | 1639 | 49 / 88 / 102 | 68% | 2.48 (2.48) | 11 / 22 | 95% / 95% | 0 / 1 / 9 / 16 | 0% (–) |
| lazy | easy | 1275 | 34 / 59 / 68 | 42% | 3.03 (3.03) | 5 / 9 | 94% / 94% | 0 / 1 / 5 / 7 | 0% (–) |
| lazy | normal | 1691 | 50 / 87 / 102 | 69% | 2.48 (2.48) | 11 / 22 | 92% / 92% | 0 / 1 / 10 / 17 | 0% (–) |
| sproutPark | easy | 1375 | 31 / 57 / 69 | 41% | 3.03 (3.03) | 5 / 9 | 84% / 90% | 0 / 1 / 4 / 9 | 0% (–) |
| sproutPark | normal | 1816 | 48 / 84 / 102 | 67% | 2.48 (2.48) | 10 / 21 | 87% / 85% | 0 / 1 / 10 / 20 | 0% (–) |

720 runs in 441 s.
