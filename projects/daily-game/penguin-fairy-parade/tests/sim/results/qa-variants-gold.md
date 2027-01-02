# QA playtest — suite `variants`, 60 rounds per cell, 6 min cap, dt 1/60

1080 games, 2301 simulated play minutes, 130 s wall.

## Survival, score, pacing

| Variant | Model | Diff | Arena | N | Died | Survival min p10/p50/p90 | Score p10/p50/p90 | Score/min (med) | Chapters cleared (med) | Clear ch 1/2/3/4 (book 1) | s per chapter, book 1 (med) ring/brook/hollow/glade | Ch-1 s p10/p50/p90 | 1st egg ch 1 s (med / p90) | Bonks/min | Hops/min |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A_current | age4 | easy | land | 60 | 0 | 2.4 / 3.0 / 3.6 | 2582 / 2670 / 2772 | 909 | 4 | 100% / 100% / 100% / 100% | 39 / 42 / 48 / 50 | 23 / 39 / 53 | 3.3 / 7.4 | 0.10 | 0.7 |
| A_current | kid6 | easy | land | 60 | 0 | 1.3 / 1.5 / 1.8 | 2636 / 2694 / 2804 | 1774 | 4 | 100% / 100% / 100% / 100% | 20 / 19 / 20 / 24 | 13 / 20 / 29 | 1.5 / 3.1 | 0.02 | 1.9 |
| A_current | casual | easy | land | 60 | 0 | 0.9 / 1.1 / 1.2 | 2688 / 2792 / 2902 | 2642 | 4 | 100% / 100% / 100% / 100% | 15 / 15 / 16 / 17 | 12 / 15 / 19 | 1.1 / 2.1 | 0.00 | 0.1 |
| A_current | goldonly | easy | land | 60 | 0 | 1.8 / 2.1 / 2.4 | 2500 / 2556 / 2634 | 1216 | 4 | 100% / 100% / 100% / 100% | 32 / 32 / 31 / 32 | 19 / 32 / 34 | 10.3 / 13.1 | 0.00 | 0.0 |
| A_current | age4 | normal | land | 60 | 9 | 3.3 / 4.1 / 4.7 | 2096 / 2269 / 2416 | 563 | 4 | 100% / 100% / 100% / 85% | 44 / 58 / 67 / 72 | 27 / 44 / 66 | 3.2 / 8.5 | 0.27 | 0.7 |
| A_current | kid6 | normal | land | 60 | 3 | 1.9 / 2.3 / 2.7 | 2200 / 2296 / 2420 | 1004 | 4 | 100% / 100% / 100% / 95% | 26 / 35 / 35 / 42 | 16 / 26 / 39 | 2.1 / 4.5 | 0.16 | 2.0 |
| A_current | casual | normal | land | 60 | 0 | 1.0 / 1.1 / 1.3 | 2298 / 2388 / 2500 | 2115 | 4 | 100% / 100% / 100% / 100% | 15 / 18 / 17 / 18 | 12 / 15 / 18 | 1.0 / 1.5 | 0.01 | 0.9 |
| A_current | goldonly | normal | land | 60 | 0 | 2.7 / 3.0 / 3.2 | 1890 / 1994 / 2082 | 657 | 4 | 100% / 100% / 100% / 100% | 30 / 48 / 49 / 52 | 28 / 30 / 32 | 10.1 / 12.0 | 0.00 | 0.0 |
| A_current | bot0.5 | normal | land | 60 | 0 | 1.0 / 1.1 / 1.3 | 2232 / 2282 / 2366 | 2039 | 4 | 100% / 100% / 100% / 100% | 14 / 15 / 17 / 20 | 13 / 14 / 17 | 1.0 / 2.1 | 0.00 | 0.1 |
| R_gold | age4 | easy | land | 60 | 0 | 2.3 / 2.9 / 3.4 | 2593 / 2688 / 2812 | 922 | 4 | 100% / 100% / 100% / 100% | 38 / 45 / 44 / 49 | 20 / 38 / 52 | 3.3 / 7.4 | 0.11 | 0.8 |
| R_gold | kid6 | easy | land | 60 | 0 | 1.3 / 1.5 / 1.7 | 2668 / 2696 / 2780 | 1825 | 4 | 100% / 100% / 100% / 100% | 20 / 22 / 21 / 24 | 13 / 20 / 27 | 1.5 / 3.1 | 0.04 | 2.0 |
| R_gold | casual | easy | land | 60 | 0 | 0.9 / 1.0 / 1.2 | 2690 / 2808 / 2902 | 2673 | 4 | 100% / 100% / 100% / 100% | 15 / 14 / 16 / 16 | 12 / 15 / 19 | 1.1 / 2.1 | 0.00 | 0.1 |
| R_gold | goldonly | easy | land | 60 | 0 | 1.8 / 2.1 / 2.4 | 2492 / 2554 / 2634 | 1211 | 4 | 100% / 100% / 100% / 100% | 31 / 32 / 31 / 32 | 19 / 31 / 34 | 10.3 / 13.0 | 0.00 | 0.0 |
| R_gold | age4 | normal | land | 60 | 13 | 3.4 / 3.9 / 4.5 | 2008 / 2263 / 2368 | 558 | 4 | 100% / 100% / 97% / 78% | 44 / 56 / 66 / 66 | 23 / 44 / 65 | 3.2 / 8.5 | 0.33 | 0.7 |
| R_gold | kid6 | normal | land | 60 | 1 | 1.9 / 2.3 / 2.7 | 2217 / 2296 / 2394 | 1000 | 4 | 100% / 100% / 100% / 98% | 27 / 32 / 39 / 41 | 16 / 27 / 38 | 2.1 / 4.5 | 0.11 | 2.0 |
| R_gold | casual | normal | land | 60 | 0 | 1.0 / 1.1 / 1.3 | 2300 / 2394 / 2522 | 2097 | 4 | 100% / 100% / 100% / 100% | 15 / 17 / 17 / 18 | 12 / 15 / 18 | 1.0 / 1.5 | 0.00 | 0.8 |
| R_gold | goldonly | normal | land | 60 | 0 | 2.8 / 3.1 / 3.4 | 1898 / 1970 / 2078 | 650 | 4 | 100% / 100% / 100% / 100% | 31 / 50 / 51 / 52 | 30 / 31 / 33 | 10.9 / 12.5 | 0.00 | 0.0 |
| R_gold | bot0.5 | normal | land | 60 | 0 | 1.0 / 1.1 / 1.3 | 2236 / 2296 / 2382 | 2086 | 4 | 100% / 100% / 100% / 100% | 14 / 15 / 17 / 20 | 12 / 14 / 17 | 1.0 / 2.1 | 0.00 | 0.1 |

## Golden egg

Caught % = caught / spawned (eggs cancelled by a chapter end are left out). Chase s = spawn → catch. "Corner" = within 70 px of two bushes while rolling. "Near s" = time per egg with Tuck within 170 px (the fear radius).

| Variant | Model | Diff | Arena | Spawned | Caught % | Caught/min | Chase s p10/p50/p90 | Chased to < 60 px | Spawn dist px p10/p50 | Min spawn-to-bush px | Near s (med) | Corner share | Longest corner stay s | Eggs > 2 s in a corner | Longest stall s | Outside / in avoid |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A_current | age4 | easy | land | 420 | 23% | 0.55 | 2.6 / 7.5 / 10.4 | 31% | 158 / 341 | 60 | 0.4 | 0.6% | 5.9 | 3 | 0.12 | 0 / 0 |
| A_current | kid6 | easy | land | 243 | 52% | 1.39 | 1.8 / 6.2 / 10.2 | 58% | 138 / 322 | 60 | 1.4 | 0.1% | 0.8 | 0 | 0.03 | 0 / 0 |
| A_current | casual | easy | land | 240 | 62% | 2.34 | 1.6 / 4.1 / 8.4 | 63% | 165 / 344 | 62 | 1.1 | 0.9% | 3.0 | 2 | 0.03 | 0 / 0 |
| A_current | goldonly | easy | land | 481 | 100% | 3.76 | 0.3 / 1.5 / 3.5 | 97% | 71 / 185 | 60 | 1.1 | 1.1% | 1.6 | 0 | 0.03 | 0 / 0 |
| A_current | age4 | normal | land | 567 | 16% | 0.38 | 0.7 / 4.8 / 7.8 | 28% | 145 / 345 | 60 | 0.3 | 1.0% | 3.4 | 4 | 0.08 | 0 / 0 |
| A_current | kid6 | normal | land | 358 | 30% | 0.79 | 2.4 / 5.0 / 8.1 | 44% | 139 / 321 | 61 | 0.7 | 1.4% | 4.1 | 4 | 0.07 | 0 / 0 |
| A_current | casual | normal | land | 240 | 66% | 2.28 | 1.6 / 4.4 / 8.1 | 70% | 139 / 346 | 60 | 1.1 | 1.5% | 3.9 | 3 | 0.03 | 0 / 0 |
| A_current | goldonly | normal | land | 669 | 100% | 3.71 | 0.0 / 0.8 / 2.1 | 88% | 30 / 147 | 60 | 0.4 | 1.8% | 1.3 | 0 | 0.03 | 0 / 0 |
| A_current | bot0.5 | normal | land | 241 | 94% | 3.29 | 1.5 / 3.4 / 6.2 | 98% | 126 / 337 | 60 | 1.1 | 1.1% | 1.9 | 0 | 0.03 | 0 / 0 |
| R_gold | age4 | easy | land | 385 | 30% | 0.69 | 2.8 / 7.9 / 12.1 | 40% | 158 / 348 | 60 | 0.9 | 0.5% | 4.3 | 4 | 0.03 | 0 / 0 |
| R_gold | kid6 | easy | land | 241 | 56% | 1.50 | 2.0 / 6.1 / 11.8 | 60% | 149 / 339 | 60 | 1.4 | 0.5% | 2.7 | 2 | 0.03 | 0 / 0 |
| R_gold | casual | easy | land | 240 | 65% | 2.47 | 1.6 / 4.1 / 8.6 | 65% | 160 / 336 | 61 | 1.1 | 1.0% | 2.9 | 3 | 0.03 | 0 / 0 |
| R_gold | goldonly | easy | land | 479 | 100% | 3.76 | 0.3 / 1.5 / 3.5 | 97% | 71 / 186 | 60 | 1.1 | 1.1% | 1.6 | 0 | 0.03 | 0 / 0 |
| R_gold | age4 | normal | land | 547 | 18% | 0.42 | 3.5 / 6.8 / 9.3 | 29% | 190 / 367 | 60 | 0.2 | 1.0% | 4.7 | 6 | 0.05 | 0 / 0 |
| R_gold | kid6 | normal | land | 340 | 28% | 0.70 | 2.9 / 5.9 / 9.4 | 41% | 210 / 361 | 60 | 0.8 | 1.3% | 4.8 | 6 | 0.03 | 0 / 0 |
| R_gold | casual | normal | land | 240 | 68% | 2.36 | 2.1 / 4.6 / 8.4 | 72% | 197 / 345 | 61 | 1.1 | 1.4% | 3.9 | 4 | 0.03 | 0 / 0 |
| R_gold | goldonly | normal | land | 653 | 100% | 3.55 | 0.4 / 1.5 / 2.9 | 100% | 106 / 232 | 60 | 1.1 | 1.7% | 1.6 | 0 | 0.05 | 0 / 0 |
| R_gold | bot0.5 | normal | land | 240 | 98% | 3.45 | 1.8 / 3.3 / 6.0 | 99% | 212 / 381 | 60 | 1.1 | 0.8% | 1.2 | 0 | 0.03 | 0 / 0 |

## Chapter end (hatch + page turn) and endless books

Page turn = songdone → next `go` (clearTime + readyTime). Book n = lap n−1 (book 2 starts after chapter 4).

| Variant | Model | Diff | Arena | Page turn s (min / max) | Chicks per hatch p10/p50/p90 | Book 1: reached / finished / died / s per ch (med) / bonks/min | Book 2: reached / finished / died / s per ch (med) / bonks/min | Book 3: reached / finished / died / s per ch (med) / bonks/min | Book 4: reached / finished / died / s per ch (med) / bonks/min | Book 5: reached / finished / died / s per ch (med) / bonks/min |
|---|---|---|---|---|---|---|---|---|---|---|
| A_current | age4 | easy | land | 3.62 / 3.62 | 5 / 8 / 11 | 60 / 60 / 0 / 43 / 0.10 | – | – | – | – |
| A_current | kid6 | easy | land | 3.62 / 3.62 | 6 / 8 / 11 | 60 / 60 / 0 / 21 / 0.02 | – | – | – | – |
| A_current | casual | easy | land | 3.62 / 3.62 | 6 / 8 / 10 | 60 / 60 / 0 / 16 / 0.00 | – | – | – | – |
| A_current | goldonly | easy | land | 3.62 / 3.62 | 2 / 3 / 5 | 60 / 60 / 0 / 32 / 0.00 | – | – | – | – |
| A_current | age4 | normal | land | 3.62 / 3.62 | 8 / 12 / 16 | 60 / 51 / 9 / 60 / 0.27 | – | – | – | – |
| A_current | kid6 | normal | land | 3.62 / 3.62 | 8 / 12 / 16 | 60 / 57 / 3 / 34 / 0.16 | – | – | – | – |
| A_current | casual | normal | land | 3.62 / 3.62 | 8 / 11 / 14 | 60 / 60 / 0 / 17 / 0.01 | – | – | – | – |
| A_current | goldonly | normal | land | 3.62 / 3.62 | 2 / 4 / 5 | 60 / 60 / 0 / 48 / 0.00 | – | – | – | – |
| A_current | bot0.5 | normal | land | 3.62 / 3.62 | 7 / 10 / 12 | 60 / 60 / 0 / 16 / 0.00 | – | – | – | – |
| R_gold | age4 | easy | land | 3.62 / 3.62 | 5 / 8 / 11 | 60 / 60 / 0 / 44 / 0.11 | – | – | – | – |
| R_gold | kid6 | easy | land | 3.62 / 3.62 | 6 / 8 / 11 | 60 / 60 / 0 / 22 / 0.04 | – | – | – | – |
| R_gold | casual | easy | land | 3.62 / 3.62 | 6 / 8 / 10 | 60 / 60 / 0 / 15 / 0.00 | – | – | – | – |
| R_gold | goldonly | easy | land | 3.62 / 3.62 | 2 / 3 / 5 | 60 / 60 / 0 / 32 / 0.00 | – | – | – | – |
| R_gold | age4 | normal | land | 3.62 / 3.62 | 8 / 12 / 16 | 60 / 47 / 13 / 57 / 0.33 | – | – | – | – |
| R_gold | kid6 | normal | land | 3.62 / 3.62 | 8 / 12 / 16 | 60 / 59 / 1 / 35 / 0.11 | – | – | – | – |
| R_gold | casual | normal | land | 3.62 / 3.62 | 9 / 11 / 14 | 60 / 60 / 0 / 17 / 0.00 | – | – | – | – |
| R_gold | goldonly | normal | land | 3.62 / 3.62 | 2 / 4 / 6 | 60 / 60 / 0 / 50 / 0.00 | – | – | – | – |
| R_gold | bot0.5 | normal | land | 3.62 / 3.62 | 7 / 10 / 12 | 60 / 60 / 0 / 16 / 0.00 | – | – | – | – |

Non-finite states: 0.
