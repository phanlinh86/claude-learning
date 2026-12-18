# Player-model playtest — suite `quick`, 30 rounds per cell (probes N/4), 8 min cap, dt 1/60

Arenas: `land` = landscape 960×540 (desktop / default) [28,76,932,516]; `ipad` = iPad 4:3 (960×720, touch) [28,76,932,696]; `port` = portrait phone (setArena 28,88,532,1080) [28,88,532,1080]; `wide` = wide phone 1170×540 (notch insets, touch) [93,76,1077,487]

| Model | Diff | Arena | N | Died ≤ cap | Clear level 1 / 2 / 3 / 4 (lap 1) | s per level, lap 1 (median): moon / mars / saturn / neptune | Level-1 s p10/p50/p90 | Survival min p10/p50/p90 | Levels (med) | Bonks/min | Hops/min | Gusts/min | Score (med) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| kid | easy | land | 30 | 0 | 100% / 100% / 100% / 100% | 24 / 28 / 28 / 33 | 17 / 24 / 27 | 7 / 7 / 7 | 14 | 0.08 | 2.2 | 8.4 | 9952 |
| casual | easy | land | 30 | 0 | 100% / 100% / 100% / 100% | 16 / 18 / 20 / 24 | 12 / 16 / 21 | 7 / 7 / 7 | 19 | 0.00 | 0.6 | 8.5 | 14140 |
| spam | easy | land | 30 | 0 | 100% / 100% / 100% / 100% | 16 / 18 / 20 / 24 | 12 / 16 / 21 | 7 / 7 / 7 | 19 | 0.00 | 27.8 | 8.5 | 14140 |
| kid | normal | land | 30 | 4 | 100% / 100% / 100% / 97% | 31 / 36 / 43 / 48 | 24 / 31 / 37 | 6 / 7 / 7 | 10 | 0.38 | 2.0 | 8.3 | 6068 |
| casual | normal | land | 30 | 0 | 100% / 100% / 100% / 100% | 15 / 19 / 22 / 24 | 14 / 15 / 18 | 7 / 7 / 7 | 17 | 0.06 | 1.6 | 8.5 | 12336 |
| spam | normal | land | 30 | 0 | 100% / 100% / 100% / 100% | 15 / 19 / 22 / 24 | 14 / 15 / 18 | 7 / 7 / 7 | 17 | 0.05 | 22.2 | 8.5 | 12336 |
| kid | hard | land | 30 | 30 | 73% / 3% / 0% / 0% | 54 / 55 / – / – | 42 / 54 / 78 | 1 / 2 / 2 | 1 | 1.81 | 1.8 | 8.3 | 1022 |
| casual | hard | land | 30 | 27 | 100% / 100% / 83% / 67% | 25 / 32 / 38 / 45 | 21 / 25 / 28 | 2 / 5 / 7 | 7 | 0.63 | 3.6 | 8.3 | 7797 |
| spam | hard | land | 30 | 28 | 100% / 100% / 90% / 63% | 25 / 32 / 40 / 44 | 21 / 25 / 28 | 2 / 4 / 7 | 6 | 0.74 | 21.4 | 8.3 | 6370 |

## Bonk context and wind sanity

| Model | Diff | Arena | after-bounce | kid-hold | after-gust (≤ 2.5 s) | near-strip / open-field | Deaths by level | Longest "pinned" on a bank with the wind into it (s) |
|---|---|---|---|---|---|---|---|---|
| kid | easy | land | 0 | 0 | 1 | 9 / 8 | – | 0.40 |
| casual | easy | land | 0 | 0 | 1 | 1 / 0 | – | 0.37 |
| spam | easy | land | 0 | 0 | 0 | 0 / 0 | – | 0.37 |
| kid | normal | land | 0 | 12 | 31 | 16 / 65 | L3:1 L7:3 | 0.32 |
| casual | normal | land | 0 | 0 | 2 | 1 / 11 | – | 0.30 |
| spam | normal | land | 0 | 0 | 3 | 1 / 10 | – | 0.30 |
| kid | hard | land | 29 | 12 | 32 | 12 / 78 | L0:8 L1:21 L2:1 | 0.27 |
| casual | hard | land | 46 | 0 | 28 | 32 / 54 | L2:5 L3:5 L4:1 L6:2 L7:3 L9:5 L10:5 L11:1 | 0.28 |
| spam | hard | land | 39 | 0 | 30 | 28 / 60 | L2:3 L3:8 L4:1 L5:1 L6:7 L7:4 L9:1 L10:2 L11:1 | 0.28 |

(270 games, 86 s wall time)
