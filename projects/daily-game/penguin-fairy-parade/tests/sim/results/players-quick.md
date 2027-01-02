# Player-model playtest — suite `quick`, 16 rounds per cell (probes N/4), 6 min cap, dt 1/60

Arenas: `land` = landscape 960×540 (desktop / default) [28,76,932,516]; `ipad` = iPad 4:3 (960×720, touch) [28,76,932,696]; `port` = portrait phone (setArena 28,88,532,1080) [28,88,532,1080]; `wide` = wide phone 1170×540 (notch insets, touch) [93,76,1077,487]

| Model | Diff | Arena | N | Died ≤ cap | Clear level 1 / 2 / 3 / 4 (lap 1) | s per level, lap 1 (median): ring / brook / hollow / glade | Level-1 s p10/p50/p90 | Survival min p10/p50/p90 | Levels (med) | Bonks/min | Hops/min | Golden eggs caught/min | Score (med) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| kid | easy | land | 16 | 0 | 100% / 100% / 100% / 100% | 20 / 21 / 25 / 25 | 13 / 20 / 26 | 5 / 5 / 5 | 13 | 0.04 | 2.0 | 1.3 | 8984 |
| casual | easy | land | 16 | 0 | 100% / 100% / 100% / 100% | 15 / 16 / 18 / 18 | 13 / 15 / 17 | 5 / 5 / 5 | 17 | 0.00 | 0.2 | 2.6 | 13010 |
| spam | easy | land | 16 | 0 | 100% / 100% / 100% / 100% | 15 / 16 / 18 / 18 | 13 / 15 / 17 | 5 / 5 / 5 | 17 | 0.00 | 28.6 | 2.6 | 13010 |
| kid | normal | land | 16 | 1 | 100% / 100% / 100% / 94% | 29 / 29 / 44 / 41 | 14 / 29 / 41 | 5 / 5 / 6 | 8 | 0.13 | 2.0 | 0.8 | 5176 |
| casual | normal | land | 16 | 0 | 100% / 100% / 100% / 100% | 15 / 16 / 20 / 20 | 11 / 15 / 18 | 5 / 5 / 5 | 15 | 0.04 | 1.3 | 2.1 | 10500 |
| spam | normal | land | 16 | 0 | 100% / 100% / 100% / 100% | 15 / 16 / 20 / 20 | 11 / 15 / 18 | 5 / 5 / 5 | 15 | 0.02 | 22.6 | 2.1 | 10500 |
| kid | hard | land | 16 | 16 | 94% / 63% / 6% / 0% | 48 / 59 / 65 / – | 38 / 48 / 60 | 2 / 3 / 3 | 2 | 1.23 | 2.0 | 0.3 | 1869 |
| casual | hard | land | 16 | 3 | 100% / 100% / 100% / 100% | 19 / 30 / 37 / 41 | 15 / 19 / 25 | 4 / 5 / 5 | 9 | 0.28 | 3.7 | 1.2 | 9656 |
| spam | hard | land | 16 | 5 | 100% / 100% / 100% / 94% | 19 / 30 / 39 / 42 | 15 / 19 / 25 | 4 / 5 / 5 | 9 | 0.37 | 21.5 | 1.0 | 9382 |

## Bonk context

| Model | Diff | Arena | after-bounce | kid-hold | after a golden egg appeared (≤ 2.5 s) | near-strip / open-field | Deaths by level | Longest on a bush without moving 40 px (s) |
|---|---|---|---|---|---|---|---|---|
| kid | easy | land | 0 | 0 | 0 | 3 / 0 | – | 0.38 |
| casual | easy | land | 0 | 0 | 0 | 0 / 0 | – | 0.33 |
| spam | easy | land | 0 | 0 | 0 | 0 / 0 | – | 0.33 |
| kid | normal | land | 0 | 2 | 0 | 1 / 10 | L3:1 | 0.28 |
| casual | normal | land | 0 | 0 | 0 | 0 / 3 | – | 0.28 |
| spam | normal | land | 0 | 0 | 0 | 0 / 2 | – | 0.28 |
| kid | hard | land | 0 | 10 | 5 | 2 / 46 | L0:1 L1:5 L2:9 L3:1 | 0.23 |
| casual | hard | land | 0 | 0 | 3 | 3 / 20 | L6:2 L7:1 | 0.20 |
| spam | hard | land | 0 | 0 | 3 | 6 / 23 | L3:1 L6:3 L7:1 | 0.20 |

(144 games, 44 s wall time)
