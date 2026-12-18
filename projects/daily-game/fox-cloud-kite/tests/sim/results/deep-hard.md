# Deep playtest — suite `hard`, 30 rounds per cell (probes fewer), cap 8 min of play, dt 1/60, landscape 960×540 unless noted

## Survival, score, pacing

| Variant | Model | Diff | Arena | Died | Survival min p10/p50/p90 | Score p10/p50/p90 | Levels p10/p50/p90 | First gem s (level 1) p50/p90 | Clear lap-1 planets (moon/mars/saturn/neptune) | s per planet lap 1 (median) | s per planet lap 2 (median) | Deaths by level |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| current | edgedart | hard | land | 26/30 | 1.4 / 3.2 / 8.0 | 73 / 91 / 157 | 0 / 0 / 0 | 0.9 / 1.3 | 0% / 0% / 0% / 0% | – / – / – / – | – / – / – / – | L1:26 |
| current | wallhug | hard | land | 6/30 | 5.4 / 8.0 / 8.0 | 52 / 140 / 286 | 0 / 0 / 0 | 8.2 / 36.9 | 0% / 0% / 0% / 0% | – / – / – / – | – / – / – / – | L1:6 |
| current | circle | hard | land | 0/30 | 8.0 / 8.0 / 8.0 | 10 / 52 / 136 | 0 / 0 / 0 | 101.3 / 214.9 | 0% / 0% / 0% / 0% | – / – / – / – | – / – / – / – | – |
| current | kid | hard | land | 30/30 | 0.9 / 1.7 / 2.2 | 401 / 860 / 1564 | 0 / 1 / 1 | 1.8 / 5.7 | 60% / 7% / 0% / 0% | 54 / 58 / – / – | – / – / – / – | L1:12 L2:16 L3:2 |
| current | bot1 | hard | land | 0/30 | 7.2 / 7.2 / 7.3 | 14434 / 15129 / 15794 | 12 / 13 / 13 | 0.9 / 1.8 | 100% / 100% / 100% / 100% | 24 / 27 / 35 / 39 | 25 / 30 / 36 / 42 | – |
| G08 | edgedart | hard | land | 2/30 | 8.0 / 8.0 / 8.0 | 70 / 162 / 361 | 0 / 0 / 0 | 0.9 / 1.3 | 0% / 0% / 0% / 0% | – / – / – / – | – / – / – / – | L1:2 |
| G08 | wallhug | hard | land | 2/30 | 8.0 / 8.0 / 8.0 | 52 / 112 / 399 | 0 / 0 / 0 | 8.2 / 36.9 | 3% / 0% / 0% / 0% | 449 / – / – / – | – / – / – / – | L1:2 |
| G08 | circle | hard | land | 0/30 | 8.0 / 8.0 / 8.0 | 10 / 52 / 136 | 0 / 0 / 0 | 101.3 / 214.9 | 0% / 0% / 0% / 0% | – / – / – / – | – / – / – / – | – |
| G08 | kid | hard | land | 30/30 | 1.5 / 1.8 / 2.5 | 827 / 1124 / 1368 | 1 / 1 / 1 | 1.8 / 5.7 | 90% / 7% / 0% / 0% | 50 / 85 / – / – | – / – / – / – | L1:3 L2:25 L3:2 |
| G08 | bot1 | hard | land | 0/30 | 7.2 / 7.2 / 7.3 | 14472 / 15151 / 15794 | 12 / 13 / 13 | 0.9 / 1.8 | 100% / 100% / 100% / 100% | 24 / 27 / 35 / 39 | 25 / 31 / 36 / 41 | – |

## Bonks, wind fairness, stuck states, exploits

`after-gust` = bonks ≤ 2.5 s after a gust; `expected` = share of play time that lies in such a window (what pure chance gives). `after-bounce` = ≤ 0.7 s after a cloud-bank bounce. Orbit = longest time the same idle gem stayed within 90 px uncaught. Still = longest time Fen stayed inside a 60 px circle. Pinned = on a bank with the wind into it, < 40 px moved.

| Variant | Model | Diff | Arena | Bonks/min | Hops/min | Bonks | after-gust (expected) | after-bounce | near bank | Time in edge strip | Longest drought s (p50/max) | Orbit s p90/max | Still s max | Pinned s max |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| current | edgedart | hard | land | 0.74 | 0.0 | 83 | 39% (33%) | 100% | 100% | 0% | 82.5 / 354.1 | 1.5 / 1.6 | 1.2 | 0.27 |
| current | wallhug | hard | land | 0.17 | 0.0 | 39 | 13% (33%) | 92% | 97% | 0% | 178.7 / 420.9 | 1.4 / 1.5 | 1.4 | 0.28 |
| current | circle | hard | land | 0.02 | 0.0 | 4 | 50% (33%) | 100% | 25% | 0% | 218.9 / 478.8 | 0.9 / 0.9 | 4.6 | 0.28 |
| current | kid | hard | land | 1.89 | 1.8 | 90 | 31% (33%) | 48% | 24% | 0% | 9.1 / 15.9 | 1.9 / 2.4 | 1.3 | 0.28 |
| current | bot1 | hard | land | 0.06 | 1.0 | 13 | 38% (33%) | 31% | 8% | 0% | 5.1 / 10.3 | 1.6 / 1.8 | 1.1 | 0.28 |
| G08 | edgedart | hard | land | 0.05 | 0.0 | 13 | 38% (33%) | 0% | 100% | 0% | 189.5 / 404.7 | 1.5 / 1.6 | 1.2 | 0.28 |
| G08 | wallhug | hard | land | 0.06 | 0.0 | 13 | 23% (33%) | 0% | 100% | 0% | 210.1 / 420.9 | 1.4 / 1.5 | 1.3 | 0.28 |
| G08 | circle | hard | land | 0.00 | 0.0 | 0 | – (33%) | – | – | 0% | 218.9 / 478.8 | 0.9 / 0.9 | 4.6 | 0.28 |
| G08 | kid | hard | land | 1.66 | 2.0 | 90 | 31% (33%) | 0% | 8% | 0% | 8.4 / 15.9 | 1.9 / 2.4 | 1.3 | 0.27 |
| G08 | bot1 | hard | land | 0.06 | 1.0 | 13 | 31% (33%) | 0% | 8% | 0% | 5.1 / 10.3 | 1.6 / 1.8 | 1.1 | 0.28 |

## Gem fairness under wind drift

Age = s from spawn to catch. Bank px = gem distance to the nearest cloud bank at spawn / at catch (spawnEdge 40). `old` = gems still uncaught > 20 s when the level was cleared.

| Variant | Model | Diff | Arena | Gem age s p50/p90/max | Age p50 by planet moon/mars/saturn/neptune | Age p90 by planet | Bank px at spawn p10/p50 | Bank px at catch p10/p50 | Caught < 55 px from a bank | old |
|---|---|---|---|---|---|---|---|---|---|---|
| current | edgedart | hard | land | 15.8 / 159.6 / 391.7 | 15.8 / – / – / – | 159.6 / – / – / – | 49 / 97 | 40 / 54 | 52% | 0 |
| current | wallhug | hard | land | 38.9 / 291.8 / 472.3 | 38.9 / – / – / – | 291.8 / – / – / – | 50 / 111 | 40 / 59 | 40% | 0 |
| current | circle | hard | land | 146.3 / 356.1 / 470.4 | 146.3 / – / – / – | 356.1 / – / – / – | 49 / 94 | 40 / 62 | 39% | 0 |
| current | kid | hard | land | 7.7 / 22.6 / 61.2 | 7.7 / 8.0 / 6.3 / – | 24.5 / 21.1 / 20.5 / – | 49 / 102 | 50 / 106 | 13% | 0 |
| current | bot1 | hard | land | 3.6 / 9.6 / 35.0 | 3.6 / 3.6 / 3.6 / 3.7 | 9.0 / 9.2 / 9.8 / 10.1 | 50 / 103 | 48 / 106 | 15% | 0 |
| G08 | edgedart | hard | land | 27.6 / 246.7 / 447.2 | 27.6 / – / – / – | 246.7 / – / – / – | 50 / 100 | 40 / 57 | 45% | 0 |
| G08 | wallhug | hard | land | 35.9 / 291.8 / 472.3 | 35.9 / 5.4 / – / – | 291.8 / 5.4 / – / – | 50 / 104 | 40 / 59 | 38% | 0 |
| G08 | circle | hard | land | 156.2 / 356.1 / 470.4 | 156.2 / – / – / – | 356.1 / – / – / – | 49 / 93 | 40 / 62 | 38% | 0 |
| G08 | kid | hard | land | 7.9 / 23.9 / 56.5 | 7.8 / 8.1 / 6.9 / – | 24.1 / 23.8 / 27.5 / – | 49 / 101 | 48 / 102 | 15% | 0 |
| G08 | bot1 | hard | land | 3.6 / 9.6 / 39.3 | 3.6 / 3.6 / 3.6 / 3.7 | 9.0 / 9.1 / 9.9 / 10.0 | 50 / 103 | 48 / 106 | 15% | 0 |

(300 games, 111 s wall time)
