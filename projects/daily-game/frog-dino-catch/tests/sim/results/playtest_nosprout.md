# Playtest — nosprout — 60 rounds per cell, 15 min cap — overrides overrides_nosprout.json

## Survival, score, progress

| Model | Diff | Survival min p10/p25/med/p75/p90 | Died ≤ cap | Death level med | Score p10/med/p90 | Score/min | Level p10/med/p90 | 1st catch s med (p90, none) | Clear L1 / loop 1 |
|---|---|---|---|---|---|---|---|---|---|
| kid4 | easy | 10.4 / 11.2 / 12.2 / 13.1 / 14.6 | 92% | 11 | 8070 / 9730 / 12320 | 816 | 10 / 11 / 14 | 4.3 (4.3, 0%) | 100% / 100% |
| kid4 | normal | 3.2 / 4.3 / 8.0 / 9.2 / 11.2 | 100% | 6 | 1410 / 3770 / 5170 | 489 | 2 / 6 / 8 | 3.5 (5.6, 0%) | 100% / 63% |
| kid6 | easy | 11.4 / 12.4 / 14.1 / 15.0 / 15.0 | 68% | 13 | 11430 / 14600 / 16410 | 1044 | 11 / 14 / 15 | 4.3 (4.3, 0%) | 100% / 100% |
| kid6 | normal | 6.7 / 7.7 / 10.3 / 11.9 / 13.0 | 97% | 9 | 4070 / 6700 / 8700 | 650 | 6 / 9 / 11 | 3.5 (3.5, 0%) | 100% / 97% |
| casual | easy | 15.0 / 15.0 / 15.0 / 15.0 / 15.0 | 5% | 15 | 17320 / 18930 / 20290 | 1261 | 15 / 16 / 16 | 4.2 (4.3, 0%) | 100% / 100% |
| casual | normal | 10.1 / 10.7 / 12.9 / 14.1 / 15.0 | 87% | 11 | 9030 / 11680 / 13730 | 924 | 9 / 12 / 14 | 3.5 (3.5, 0%) | 100% / 100% |
| bot0.8 | easy | 15.0 / 15.0 / 15.0 / 15.0 / 15.0 | 2% | 16 | 18290 / 19810 / 20700 | 1306 | 15 / 16 / 16 | 4.3 (4.3, 0%) | 100% / 100% |
| bot0.8 | normal | 13.9 / 15.0 / 15.0 / 15.0 / 15.0 | 22% | 13 | 13870 / 15460 / 17000 | 1050 | 13 / 14 / 14 | 3.5 (3.5, 0%) | 100% / 100% |
| lazy | easy | 15.0 / 15.0 / 15.0 / 15.0 / 15.0 | 5% | 15 | 17320 / 18930 / 20290 | 1261 | 15 / 16 / 16 | 4.2 (4.3, 0%) | 100% / 100% |
| lazy | normal | 10.1 / 10.7 / 12.9 / 14.1 / 15.0 | 87% | 11 | 9030 / 11680 / 13730 | 924 | 9 / 12 / 14 | 3.5 (3.5, 0%) | 100% / 100% |
| sproutPark | easy | 15.0 / 15.0 / 15.0 / 15.0 / 15.0 | 2% | 14 | 17830 / 18880 / 20140 | 1259 | 15 / 16 / 16 | 4.3 (4.3, 0%) | 100% / 100% |
| sproutPark | normal | 9.8 / 11.2 / 12.9 / 14.4 / 15.0 | 88% | 11 | 8600 / 11570 / 13620 | 885 | 9 / 12 / 13 | 3.5 (3.5, 0%) | 100% / 100% |

## Level pacing: median s per level (zone → cleared), levels 1–12

| Model | Diff | L1 | L2 | L3 | L4 | L5 | L6 | L7 | L8 | L9 | L10 | L11 | L12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| kid4 | easy | 48 | 56 | 61 | 77 | 48 | 53 | 61 | 77 | 47 | 54 | 57 | 70 |
| kid4 | normal | 52 | 66 | 73 | 96 | 56 | 67 | 78 | 88 | 58 | 71 | – | – |
| kid6 | easy | 44 | 51 | 57 | 73 | 45 | 51 | 58 | 72 | 42 | 51 | 55 | 70 |
| kid6 | normal | 46 | 56 | 66 | 86 | 51 | 58 | 70 | 88 | 52 | 61 | 75 | 98 |
| casual | easy | 44 | 51 | 56 | 69 | 45 | 50 | 55 | 68 | 43 | 49 | 54 | 67 |
| casual | normal | 45 | 54 | 61 | 75 | 49 | 56 | 64 | 80 | 50 | 59 | 67 | 83 |
| bot0.8 | easy | 44 | 50 | 56 | 69 | 45 | 50 | 54 | 68 | 44 | 49 | 54 | 67 |
| bot0.8 | normal | 46 | 54 | 60 | 75 | 49 | 57 | 62 | 78 | 49 | 59 | 67 | 80 |
| lazy | easy | 44 | 51 | 56 | 69 | 45 | 50 | 55 | 68 | 43 | 49 | 54 | 67 |
| lazy | normal | 45 | 54 | 61 | 75 | 49 | 56 | 64 | 80 | 50 | 59 | 67 | 83 |
| sproutPark | easy | 44 | 51 | 56 | 69 | 45 | 50 | 55 | 68 | 44 | 50 | 53 | 67 |
| sproutPark | normal | 45 | 54 | 61 | 76 | 49 | 57 | 65 | 80 | 51 | 60 | 68 | 82 |

## Weather: catch rate (loop 1 / all), zaps per min played, mean star sideways travel px

| Model | Diff | Catch loop1 sun/rain/wind/snow | Catch all loops | Zap/min sun/rain/wind/snow | Drift px sun/rain/wind/snow |
|---|---|---|---|---|---|
| kid4 | easy | 0.91 / 0.91 / 0.90 / 0.89 | 0.91 / 0.90 / 0.90 / 0.90 | 0.64 / 0.88 / 0.77 / 0.70 | 0 / 0 / 34 / 0 |
| kid4 | normal | 0.85 / 0.83 / 0.79 / 0.74 | 0.84 / 0.82 / 0.79 / 0.74 | 0.43 / 1.00 / 0.89 / 1.17 | 0 / 0 / 47 / 0 |
| kid6 | easy | 1.00 / 1.00 / 0.98 / 0.95 | 0.99 / 0.99 / 0.97 / 0.95 | 0.40 / 0.73 / 0.47 / 0.43 | 0 / 0 / 36 / 0 |
| kid6 | normal | 0.98 / 0.96 / 0.89 / 0.85 | 0.97 / 0.96 / 0.89 / 0.86 | 0.64 / 0.86 / 0.67 / 0.66 | 0 / 0 / 49 / 0 |
| casual | easy | 1.00 / 1.00 / 1.00 / 1.00 | 1.00 / 1.00 / 1.00 / 1.00 | 0.09 / 0.39 / 0.22 / 0.13 | 0 / 0 / 35 / 0 |
| casual | normal | 1.00 / 0.99 / 0.98 / 0.96 | 1.00 / 0.99 / 0.98 / 0.96 | 0.43 / 0.63 / 0.35 / 0.17 | 0 / 0 / 50 / 0 |
| bot0.8 | easy | 1.00 / 1.00 / 1.00 / 1.00 | 1.00 / 1.00 / 1.00 / 1.00 | 0.08 / 0.07 / 0.07 / 0.10 | 0 / 0 / 37 / 0 |
| bot0.8 | normal | 0.99 / 0.99 / 0.99 / 1.00 | 1.00 / 1.00 / 0.99 / 0.99 | 0.16 / 0.25 / 0.14 / 0.15 | 0 / 0 / 53 / 0 |
| lazy | easy | 1.00 / 1.00 / 1.00 / 1.00 | 1.00 / 1.00 / 1.00 / 1.00 | 0.09 / 0.39 / 0.22 / 0.13 | 0 / 0 / 35 / 0 |
| lazy | normal | 1.00 / 0.99 / 0.98 / 0.96 | 1.00 / 0.99 / 0.98 / 0.96 | 0.43 / 0.63 / 0.35 / 0.17 | 0 / 0 / 50 / 0 |
| sproutPark | easy | 1.00 / 1.00 / 1.00 / 1.00 | 1.00 / 1.00 / 1.00 / 1.00 | 0.10 / 0.37 / 0.20 / 0.10 | 0 / 0 / 35 / 0 |
| sproutPark | normal | 1.00 / 0.99 / 0.97 / 0.96 | 1.00 / 0.99 / 0.97 / 0.96 | 0.38 / 0.70 / 0.33 / 0.20 | 0 / 0 / 51 / 0 |

## Gold, jets, streak

| Model | Diff | Gold / level | Gold share of stars | Gold caught (loop1 / all) | Jet/min (catch %) | Best streak med |
|---|---|---|---|---|---|---|
| kid4 | easy | 2.01 | 10% | 85% / 87% | 6.2 (24%) | 29 |
| kid4 | normal | 2.57 | 9% | 78% / 78% | 6.1 (24%) | 17 |
| kid6 | easy | 1.94 | 10% | 95% / 94% | 6.2 (44%) | 57 |
| kid6 | normal | 2.31 | 9% | 90% / 91% | 6.2 (34%) | 33 |
| casual | easy | 2.00 | 10% | 96% / 96% | 8.3 (84%) | 172 |
| casual | normal | 2.26 | 9% | 95% / 95% | 8.4 (81%) | 77 |
| bot0.8 | easy | 2.03 | 10% | 94% / 95% | 2.0 (88%) | 234 |
| bot0.8 | normal | 2.37 | 10% | 92% / 92% | 2.0 (85%) | 156 |
| lazy | easy | 2.00 | 10% | 96% / 96% | 8.3 (84%) | 172 |
| lazy | normal | 2.26 | 9% | 95% / 95% | 8.4 (81%) | 77 |
| sproutPark | easy | 2.01 | 10% | 96% / 96% | 0.0 (0%) | 164 |
| sproutPark | normal | 2.25 | 9% | 95% / 94% | 0.0 (0%) | 70 |

## Zap causes (share of all zaps) and medals (thresholds 700/2500/8000/13000)

| Model | Diff | Zap/min | Causes | Medals none/bronze/silver/gold/plat | Score @3/@5/@10 min med |
|---|---|---|---|---|---|
| kid4 | easy | 0.71 | no dodge 59%, mistook for star 20%, distracted 14%, snow slide 3%, wind push 2%, during Jet Hop 1%, late dodge 1% | 0% / 0% / 10% / 87% / 3% | 2700 / 4300 / 8300 |
| kid4 | normal | 0.84 | no dodge 56%, mistook for star 22%, distracted 13%, snow slide 4%, wind push 2%, during Jet Hop 2%, late dodge 1% | 0% / 35% / 65% / 0% / 0% | 1430 / 2340 / 3770 |
| kid6 | easy | 0.47 | no dodge 61%, late dodge 15%, mistook for star 13%, distracted 5%, snow slide 3%, wind push 3%, during Jet Hop 1% | 0% / 0% / 0% / 27% / 73% | 3410 / 5630 / 11070 |
| kid6 | normal | 0.67 | no dodge 58%, late dodge 14%, mistook for star 12%, wind push 7%, snow slide 5%, distracted 4%, during Jet Hop 1% | 0% / 3% / 77% / 20% / 0% | 2330 / 3380 / 6080 |
| casual | easy | 0.19 | no dodge 53%, late dodge 33%, wind push 12%, snow slide 1%, distracted 1% | 0% / 0% / 0% / 0% / 100% | 3570 / 6170 / 12850 |
| casual | normal | 0.36 | late dodge 47%, no dodge 39%, wind push 12%, distracted 1%, snow slide 1% | 0% / 0% / 2% / 75% / 23% | 3120 / 5000 / 9590 |
| bot0.8 | easy | 0.08 | unseen 49%, late dodge 31%, snow slide 12%, wind push 9% | 0% / 0% / 0% / 0% / 100% | 3590 / 6200 / 13050 |
| bot0.8 | normal | 0.17 | late dodge 41%, unseen 40%, snow slide 11%, wind push 9% | 0% / 0% / 2% / 3% / 95% | 3200 / 5480 / 10900 |
| lazy | easy | 0.19 | no dodge 53%, late dodge 33%, wind push 12%, snow slide 1%, distracted 1% | 0% / 0% / 0% / 0% / 100% | 3570 / 6170 / 12850 |
| lazy | normal | 0.36 | late dodge 47%, no dodge 39%, wind push 12%, distracted 1%, snow slide 1% | 0% / 0% / 2% / 75% / 23% | 3120 / 5000 / 9590 |
| sproutPark | easy | 0.18 | no dodge 49%, late dodge 35%, wind push 15%, snow slide 1% | 0% / 0% / 0% / 0% / 100% | 3590 / 6140 / 12700 |
| sproutPark | normal | 0.37 | late dodge 48%, no dodge 37%, wind push 11%, snow slide 4%, distracted 1% | 0% / 0% / 3% / 80% / 17% | 3010 / 4870 / 9180 |

## Sprout (helper)

| Model | Diff | Visits/min | Never met | 1st visit s med | Present % of time | Stay s p50/p90 | Eggs/visit | Leave: time / streak | Share of ALL eggs caught | While present: Sprout / Pebble / missed | Score from Sprout | Score from gold |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| kid4 | easy | 0.00 | 100% | – | 0% | – / – | 0.00 | 0 / 0 | 0% | 0% / 0% / 0% | 0% | 20% |
| kid4 | normal | 0.00 | 100% | – | 0% | – / – | 0.00 | 0 / 0 | 0% | 0% / 0% / 0% | 0% | 22% |
| kid6 | easy | 0.00 | 100% | – | 0% | – / – | 0.00 | 0 / 0 | 0% | 0% / 0% / 0% | 0% | 22% |
| kid6 | normal | 0.00 | 100% | – | 0% | – / – | 0.00 | 0 / 0 | 0% | 0% / 0% / 0% | 0% | 25% |
| casual | easy | 0.00 | 100% | – | 0% | – / – | 0.00 | 0 / 0 | 0% | 0% / 0% / 0% | 0% | 23% |
| casual | normal | 0.00 | 100% | – | 0% | – / – | 0.00 | 0 / 0 | 0% | 0% / 0% / 0% | 0% | 26% |
| bot0.8 | easy | 0.00 | 100% | – | 0% | – / – | 0.00 | 0 / 0 | 0% | 0% / 0% / 0% | 0% | 22% |
| bot0.8 | normal | 0.00 | 100% | – | 0% | – / – | 0.00 | 0 / 0 | 0% | 0% / 0% / 0% | 0% | 26% |
| lazy | easy | 0.00 | 100% | – | 0% | – / – | 0.00 | 0 / 0 | 0% | 0% / 0% / 0% | 0% | 23% |
| lazy | normal | 0.00 | 100% | – | 0% | – / – | 0.00 | 0 / 0 | 0% | 0% / 0% / 0% | 0% | 26% |
| sproutPark | easy | 0.00 | 100% | – | 0% | – / – | 0.00 | 0 / 0 | 0% | 0% / 0% / 0% | 0% | 23% |
| sproutPark | normal | 0.00 | 100% | – | 0% | – / – | 0.00 | 0 / 0 | 0% | 0% / 0% / 0% | 0% | 25% |

## Fairness: coconut X vs coin X (≤ catch half-width + 10 px)

| Model | Diff | Coconuts | Overlap ≤0.7 s (all / Sunny L1) | ≤1.2 s | Same spot (≤30 px, ≤0.35 s) |
|---|---|---|---|---|---|
| kid4 | easy | 2740 | 0% / 0% | 0% | 0% |
| kid4 | normal | 2229 | 0% / 0% | 0% | 0% |
| kid6 | easy | 3452 | 0% / 0% | 0% | 0% |
| kid6 | normal | 4017 | 0% / 0% | 1% | 0% |
| casual | easy | 4131 | 0% / 0% | 0% | 0% |
| casual | normal | 5980 | 0% / 0% | 1% | 0% |
| bot0.8 | easy | 4125 | 0% / 0% | 0% | 0% |
| bot0.8 | normal | 7890 | 0% / 0% | 1% | 0% |
| lazy | easy | 4131 | 0% / 0% | 0% | 0% |
| lazy | normal | 5980 | 0% / 0% | 1% | 0% |
| sproutPark | easy | 4110 | 0% / 0% | 0% | 0% |
| sproutPark | normal | 6062 | 0% / 0% | 1% | 0% |

## Wind slide (Windy Point loop 1, coins): final |landing − first X| px, share whose X left the basket width, time left then, speed needed, catch rate slid vs calm

| Model | Diff | Coins | Slide p50/p90/max px | Slid > half-width | Time left p50 (p10) s | Speed needed p50/p90 px/s | Catch slid / calm | Late slide (last 1 s) p50/p90/p99/max | Late > half-width (catch) |
|---|---|---|---|---|---|---|---|---|---|
| kid4 | easy | 1380 | 34 / 58 / 69 | 44% | 3.03 (3.03) | 5 / 9 | 87% / 87% | 0 / 1 / 4 / 8 | 0% (–) |
| kid4 | normal | 1890 | 50 / 86 / 102 | 68% | 2.48 (2.48) | 11 / 22 | 76% / 79% | 0 / 1 / 10 / 20 | 0% (–) |
| kid6 | easy | 1284 | 33 / 59 / 68 | 40% | 3.03 (3.03) | 5 / 9 | 93% / 94% | 0 / 1 / 4 / 8 | 0% (–) |
| kid6 | normal | 1770 | 48 / 88 / 102 | 67% | 2.48 (2.48) | 11 / 22 | 86% / 87% | 0 / 1 / 8 / 17 | 0% (–) |
| casual | easy | 1255 | 34 / 58 / 69 | 41% | 3.03 (3.03) | 5 / 9 | 95% / 96% | 0 / 1 / 5 / 7 | 0% (–) |
| casual | normal | 1644 | 49 / 89 / 102 | 69% | 2.48 (2.48) | 11 / 22 | 95% / 95% | 0 / 1 / 10 / 17 | 0% (–) |
| bot0.8 | easy | 1256 | 34 / 58 / 69 | 41% | 3.03 (3.03) | 5 / 9 | 95% / 96% | 0 / 1 / 5 / 7 | 0% (–) |
| bot0.8 | normal | 1619 | 49 / 88 / 102 | 69% | 2.48 (2.48) | 11 / 22 | 97% / 95% | 0 / 1 / 9 / 16 | 0% (–) |
| lazy | easy | 1255 | 34 / 58 / 69 | 41% | 3.03 (3.03) | 5 / 9 | 95% / 96% | 0 / 1 / 5 / 7 | 0% (–) |
| lazy | normal | 1644 | 49 / 89 / 102 | 69% | 2.48 (2.48) | 11 / 22 | 95% / 95% | 0 / 1 / 10 / 17 | 0% (–) |
| sproutPark | easy | 1254 | 34 / 58 / 69 | 41% | 3.03 (3.03) | 5 / 9 | 96% / 96% | 0 / 1 / 5 / 7 | 0% (–) |
| sproutPark | normal | 1660 | 51 / 89 / 102 | 70% | 2.48 (2.48) | 11 / 22 | 94% / 94% | 0 / 1 / 10 / 17 | 0% (–) |

720 runs in 415 s.
