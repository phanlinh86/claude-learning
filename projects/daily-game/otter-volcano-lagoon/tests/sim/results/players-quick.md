# Player-model playtest — suite `quick`, 30 rounds per cell (probes N/4), 8 min cap, dt 1/60

Arenas: `land` = landscape 960×540 (desktop / default) [28,76,932,516]; `ipad` = iPad 4:3 (960×720, touch) [28,76,932,696]; `port` = portrait phone (setArena 28,88,532,1080) [28,88,532,1080]; `wide` = wide phone 1170×540 (notch insets, touch) [93,76,1077,487]

| Model | Diff | Arena | N | Died ≤ cap | Clear level 1 / 2 / 3 / 4 (lap 1) | s per level, lap 1 (median): sunny / rain / wind / snow | Level-1 s p10/p50/p90 | Survival min p10/p50/p90 | Levels (med) | Bonks/min | Boops/min (per 100 stars) | Dives/min | Score (med) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| kid | easy | land | 30 | 0 | 100% / 100% / 100% / 100% | 28 / 33 / 40 / 47 | 19 / 28 / 38 | 7 / 7 / 7 | 11 | 0.42 | 1.38 (7.4) | 2.0 | 8008 |
| casual | easy | land | 30 | 0 | 100% / 100% / 100% / 100% | 16 / 21 / 25 / 26 | 13 / 16 / 20 | 7 / 7 / 7 | 17 | 0.02 | 0.09 (0.3) | 1.0 | 13342 |
| spam | easy | land | 30 | 0 | 100% / 100% / 100% / 100% | 16 / 21 / 25 / 26 | 13 / 16 / 20 | 7 / 7 / 7 | 17 | 0.02 | 0.07 (0.2) | 27.4 | 13342 |
| kid | normal | land | 30 | 12 | 100% / 97% / 97% / 93% | 34 / 40 / 45 / 51 | 25 / 34 / 43 | 6 / 7 / 7 | 9 | 0.38 | 3.04 (16.4) | 1.9 | 5462 |
| casual | normal | land | 30 | 0 | 100% / 100% / 100% / 100% | 17 / 20 / 24 / 28 | 15 / 17 / 20 | 7 / 7 / 7 | 16 | 0.06 | 0.58 (1.6) | 2.0 | 11396 |
| spam | normal | land | 30 | 0 | 100% / 100% / 100% / 100% | 17 / 20 / 24 / 27 | 15 / 17 / 20 | 7 / 7 / 7 | 16 | 0.04 | 0.52 (1.4) | 22.0 | 11427 |
| kid | hard | land | 30 | 30 | 47% / 0% / 0% / 0% | 69 / – / – / – | 60 / 69 / 108 | 1 / 2 / 3 | 0 | 1.65 | 5.00 (33.1) | 2.2 | 607 |
| casual | hard | land | 30 | 20 | 100% / 100% / 93% / 83% | 32 / 39 / 49 / 55 | 28 / 32 / 37 | 3 / 6 / 7 | 7 | 0.40 | 1.49 (4.8) | 3.8 | 7979 |
| spam | hard | land | 30 | 23 | 100% / 97% / 93% / 80% | 32 / 38 / 49 / 54 | 28 / 32 / 37 | 3 / 6 / 7 | 7 | 0.46 | 1.41 (4.4) | 21.1 | 7607 |

## Bonk context and golden-star sanity

| Model | Diff | Arena | after-bounce | kid-hold | near-strip / open-field | Deaths by level | Gold outside arena (steps) | Gold longest still (s) |
|---|---|---|---|---|---|---|---|---|
| kid | easy | land | 0 | 14 | 36 / 57 | – | 0 | 0.00 |
| casual | easy | land | 0 | 0 | 3 / 1 | – | 0 | 0.00 |
| spam | easy | land | 0 | 0 | 3 / 1 | – | 0 | 0.00 |
| kid | normal | land | 0 | 9 | 10 / 67 | L1:1 L3:1 L7:10 | 0 | 0.00 |
| casual | normal | land | 0 | 0 | 2 / 10 | – | 0 | 0.00 |
| spam | normal | land | 0 | 0 | 1 / 7 | – | 0 | 0.00 |
| kid | hard | land | 41 | 17 | 14 / 76 | L0:16 L1:14 | 0 | 0.00 |
| casual | hard | land | 35 | 0 | 23 / 48 | L2:2 L3:3 L5:1 L6:3 L7:10 L8:1 | 0 | 0.00 |
| spam | hard | land | 29 | 0 | 18 / 57 | L1:1 L2:1 L3:4 L5:1 L6:7 L7:8 L8:1 | 0 | 0.00 |

(270 games, 80 s wall time)
