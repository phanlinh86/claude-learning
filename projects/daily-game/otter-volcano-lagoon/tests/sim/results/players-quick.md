# Player-model playtest — suite `quick`, 12 rounds per cell (probes N/4), 5 min cap, dt 1/60

Arenas: `land` = landscape 960×540 (desktop / default) [28,76,932,516]; `ipad` = iPad 4:3 (960×720, touch) [28,76,932,696]; `port` = portrait phone (setArena 28,88,532,1080) [28,88,532,1080]; `wide` = wide phone 1170×540 (notch insets, touch) [93,76,1077,487]

| Model | Diff | Arena | N | Died ≤ cap | Clear level 1 / 2 / 3 / 4 (lap 1) | s per level, lap 1 (median): sunny / rain / wind / snow | Level-1 s p10/p50/p90 | Survival min p10/p50/p90 | Levels (med) | Bonks/min | Boops/min (per 100 stars) | Dives/min | Score (med) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| kid | easy | land | 12 | 0 | 100% / 100% / 100% / 100% | 27 / 26 / 33 / 36 | 23 / 27 / 38 | 4 / 4 / 4 | 8 | 0.06 | 1.15 (6.0) | 1.9 | 5622 |
| casual | easy | land | 12 | 0 | 100% / 100% / 100% / 100% | 18 / 18 / 20 / 23 | 15 / 18 / 20 | 4 / 4 / 4 | 12 | 0.00 | 0.06 (0.2) | 0.4 | 8592 |
| spam | easy | land | 12 | 0 | 100% / 100% / 100% / 100% | 18 / 18 / 20 / 23 | 15 / 18 / 20 | 4 / 4 / 4 | 12 | 0.00 | 0.06 (0.2) | 28.0 | 8592 |
| kid | normal | land | 12 | 0 | 100% / 100% / 100% / 100% | 35 / 41 / 49 / 60 | 27 / 35 / 42 | 5 / 5 / 5 | 6 | 0.20 | 2.64 (15.2) | 1.8 | 3485 |
| casual | normal | land | 12 | 0 | 100% / 100% / 100% / 100% | 17 / 21 / 24 / 27 | 15 / 17 / 20 | 4 / 4 / 4 | 10 | 0.06 | 0.55 (1.5) | 2.0 | 6668 |
| spam | normal | land | 12 | 0 | 100% / 100% / 100% / 100% | 17 / 23 / 24 / 28 | 15 / 17 / 20 | 4 / 4 / 4 | 10 | 0.06 | 0.54 (1.5) | 22.2 | 6566 |
| kid | hard | land | 12 | 12 | 83% / 8% / 0% / 0% | 69 / 86 / – / – | 54 / 69 / 116 | 1 / 3 / 3 | 1 | 1.28 | 5.27 (34.7) | 1.9 | 982 |
| casual | hard | land | 12 | 3 | 100% / 100% / 92% / 75% | 32 / 39 / 49 / 55 | 29 / 32 / 36 | 3 / 5 / 5 | 6 | 0.31 | 1.71 (5.4) | 4.3 | 5939 |
| spam | hard | land | 12 | 3 | 100% / 100% / 92% / 83% | 32 / 39 / 49 / 56 | 29 / 32 / 36 | 3 / 5 / 5 | 6 | 0.40 | 1.19 (3.7) | 21.2 | 5987 |

## Bonk context and golden-star sanity

| Model | Diff | Arena | after-bounce | kid-hold | near-strip / open-field | Deaths by level | Gold outside arena (steps) | Gold longest still (s) |
|---|---|---|---|---|---|---|---|---|
| kid | easy | land | 0 | 0 | 3 / 0 | – | 0 | 0.00 |
| casual | easy | land | 0 | 0 | 0 / 0 | – | 0 | 0.00 |
| spam | easy | land | 0 | 0 | 0 / 0 | – | 0 | 0.00 |
| kid | normal | land | 0 | 0 | 4 / 7 | – | 0 | 0.00 |
| casual | normal | land | 0 | 0 | 0 / 3 | – | 0 | 0.00 |
| spam | normal | land | 0 | 0 | 0 / 3 | – | 0 | 0.00 |
| kid | hard | land | 13 | 1 | 5 / 31 | L0:2 L1:9 L2:1 | 0 | 0.00 |
| casual | hard | land | 8 | 0 | 5 / 10 | L2:1 L3:2 | 0 | 0.00 |
| spam | hard | land | 9 | 0 | 5 / 15 | L2:1 L3:1 L5:1 | 0 | 0.00 |

(108 games, 88 s wall time)
