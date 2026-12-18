# Deep playtest — suite `fair`, 40 rounds per cell (probes fewer), cap 8 min of play, dt 1/60, landscape 960×540 unless noted

## Survival, score, pacing

| Variant | Model | Diff | Arena | Died | Survival min p10/p50/p90 | Score p10/p50/p90 | Levels p10/p50/p90 | First gem s (level 1) p50/p90 | Clear lap-1 planets (moon/mars/saturn/neptune) | s per planet lap 1 (median) | s per planet lap 2 (median) | Deaths by level |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wind | kid | normal | land | 9/40 | 5.4 / 7.4 / 7.4 | 4495 / 6245 / 6536 | 7 / 10 / 10 | 1.8 / 4.7 | 100% / 100% / 98% / 93% | 31 / 38 / 42 / 47 | 35 / 43 / 47 / 50 | L3:1 L4:2 L7:1 L8:4 L10:1 |
| nowind | kid | normal | land | 5/40 | 6.4 / 7.4 / 7.4 | 5138 / 6302 / 6668 | 8 / 10 / 10 | 1.7 / 4.1 | 100% / 100% / 100% / 100% | 31 / 35 / 41 / 51 | 35 / 40 / 47 / 52 | L8:4 L9:1 |
| wind | finger | normal | land | 5/40 | 7.0 / 7.1 / 7.1 | 9797 / 10464 / 10867 | 14 / 15 / 15 | 0.9 / 1.5 | 100% / 100% / 100% / 98% | 19 / 22 / 26 / 29 | 22 / 24 / 28 / 30 | L4:1 L12:2 L15:2 |
| nowind | finger | normal | land | 2/40 | 7.1 / 7.1 / 7.1 | 10156 / 10598 / 11194 | 15 / 15 / 15 | 0.9 / 1.5 | 100% / 100% / 100% / 100% | 18 / 23 / 25 / 28 | 22 / 25 / 28 / 30 | L14:1 L16:1 |
| wind | casual | normal | land | 0/40 | 7.0 / 7.0 / 7.0 | 12029 / 12271 / 12680 | 17 / 17 / 17 | 0.9 / 1.4 | 100% / 100% / 100% / 100% | 16 / 19 / 22 / 25 | 19 / 21 / 25 / 25 | – |
| nowind | casual | normal | land | 0/40 | 6.9 / 7.0 / 7.0 | 12197 / 12468 / 13026 | 17 / 17 / 18 | 0.9 / 1.4 | 100% / 100% / 100% / 100% | 16 / 19 / 21 / 23 | 19 / 21 / 23 / 26 | – |
| wind | casual | hard | land | 39/40 | 2.4 / 4.5 / 6.7 | 3485 / 6782 / 10773 | 3 / 7 / 10 | 1.0 / 1.4 | 100% / 100% / 93% / 80% | 27 / 32 / 38 / 46 | 28 / 35 / 40 / 45 | L3:3 L4:5 L6:3 L7:9 L8:11 L9:2 L10:2 L11:3 L12:1 |
| nowind | casual | hard | land | 36/40 | 2.1 / 4.2 / 7.3 | 3459 / 6490 / 12332 | 3 / 6 / 11 | 0.9 / 1.4 | 100% / 100% / 93% / 73% | 25 / 31 / 38 / 43 | 29 / 33 / 42 / 48 | L3:3 L4:8 L5:1 L6:3 L7:7 L8:8 L9:1 L10:1 L11:3 L12:1 |
| wind | kid | hard | land | 40/40 | 0.9 / 1.7 / 2.2 | 401 / 1084 / 1564 | 0 / 1 / 1 | 1.7 / 5.7 | 65% / 8% / 0% / 0% | 52 / 58 / – / – | – / – / – / – | L1:14 L2:23 L3:3 |
| nowind | kid | hard | land | 40/40 | 1.1 / 1.7 / 2.2 | 433 / 1063 / 1412 | 0 / 1 / 1 | 1.8 / 4.6 | 75% / 5% / 0% / 0% | 50 / 79 / – / – | – / – / – / – | L1:10 L2:28 L3:2 |
| wind | toddler | easy | land | 0/40 | 7.4 / 7.4 / 7.5 | 5599 / 6334 / 6952 | 9 / 9 / 10 | 2.6 / 6.4 | 100% / 100% / 100% / 100% | 39 / 41 / 43 / 53 | 44 / 44 / 52 / 54 | – |
| nowind | toddler | easy | land | 0/40 | 7.4 / 7.4 / 7.5 | 5765 / 6260 / 6964 | 9 / 9 / 10 | 2.8 / 7.2 | 100% / 100% / 100% / 100% | 34 / 42 / 43 / 52 | 41 / 49 / 54 / 53 | – |

## Bonks, wind fairness, stuck states, exploits

`after-gust` = bonks ≤ 2.5 s after a gust; `expected` = share of play time that lies in such a window (what pure chance gives). `after-bounce` = ≤ 0.7 s after a cloud-bank bounce. Orbit = longest time the same idle gem stayed within 90 px uncaught. Still = longest time Fen stayed inside a 60 px circle. Pinned = on a bank with the wind into it, < 40 px moved.

| Variant | Model | Diff | Arena | Bonks/min | Hops/min | Bonks | after-gust (expected) | after-bounce | near bank | Time in edge strip | Longest drought s (p50/max) | Orbit s p90/max | Still s max | Pinned s max |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| wind | kid | normal | land | 0.34 | 1.9 | 93 | 24% (33%) | 0% | 17% | 18% | 9.4 / 13.3 | 3.3 / 3.5 | 2.3 | 0.32 |
| nowind | kid | normal | land | 0.32 | 2.0 | 92 | 38% (33%) | 0% | 17% | 18% | 10.0 / 16.8 | 3.8 / 4.2 | 2.8 | 0.00 |
| wind | finger | normal | land | 0.32 | 3.4 | 87 | 36% (33%) | 0% | 11% | 16% | 4.5 / 5.4 | 2.9 / 3.1 | 1.7 | 0.30 |
| nowind | finger | normal | land | 0.23 | 3.6 | 66 | 30% (33%) | 0% | 9% | 15% | 4.4 / 5.7 | 2.6 / 5.3 | 1.7 | 0.00 |
| wind | casual | normal | land | 0.10 | 1.6 | 28 | 18% (33%) | 0% | 14% | 15% | 4.2 / 5.7 | 2.3 / 3.1 | 1.6 | 0.33 |
| nowind | casual | normal | land | 0.03 | 1.7 | 7 | 57% (33%) | 0% | 0% | 14% | 4.0 / 5.2 | 1.9 / 2.0 | 1.7 | 0.00 |
| wind | casual | hard | land | 0.67 | 3.9 | 119 | 34% (33%) | 43% | 33% | 0% | 5.0 / 9.0 | 1.5 / 1.9 | 1.1 | 0.27 |
| nowind | casual | hard | land | 0.66 | 4.0 | 114 | 27% (33%) | 39% | 28% | 0% | 4.6 / 7.8 | 1.4 / 1.7 | 1.0 | 0.00 |
| wind | kid | hard | land | 1.81 | 1.9 | 120 | 30% (33%) | 42% | 21% | 0% | 8.8 / 15.9 | 1.9 / 2.4 | 1.3 | 0.28 |
| nowind | kid | hard | land | 1.79 | 2.0 | 120 | 33% (33%) | 42% | 17% | 0% | 8.2 / 15.6 | 1.9 / 2.1 | 1.4 | 0.00 |
| wind | toddler | easy | land | 0.19 | 3.7 | 55 | 38% (33%) | 0% | 42% | 21% | 14.8 / 24.3 | 2.6 / 3.9 | 7.6 | 0.43 |
| nowind | toddler | easy | land | 0.16 | 3.8 | 48 | 27% (33%) | 0% | 40% | 21% | 15.4 / 32.7 | 2.7 / 3.3 | 5.7 | 0.00 |

## Gem fairness under wind drift

Age = s from spawn to catch. Bank px = gem distance to the nearest cloud bank at spawn / at catch (spawnEdge 40). `old` = gems still uncaught > 20 s when the level was cleared.

| Variant | Model | Diff | Arena | Gem age s p50/p90/max | Age p50 by planet moon/mars/saturn/neptune | Age p90 by planet | Bank px at spawn p10/p50 | Bank px at catch p10/p50 | Caught < 55 px from a bank | old |
|---|---|---|---|---|---|---|---|---|---|---|
| wind | kid | normal | land | 7.5 / 20.6 / 59.4 | 7.3 / 7.7 / 7.3 / 7.5 | 20.7 / 20.4 / 20.6 / 20.8 | 50 / 102 | 50 / 106 | 14% | 5 |
| nowind | kid | normal | land | 7.4 / 20.5 / 61.3 | 7.4 / 7.4 / 7.1 / 7.7 | 20.8 / 19.4 / 20.5 / 21.4 | 50 / 105 | 51 / 108 | 12% | 2 |
| wind | finger | normal | land | 4.4 / 11.9 / 31.3 | 4.4 / 4.5 / 4.4 / 4.4 | 11.9 / 12.0 / 11.8 / 12.0 | 50 / 103 | 49 / 105 | 15% | 0 |
| nowind | finger | normal | land | 4.4 / 11.9 / 38.0 | 4.3 / 4.4 / 4.4 / 4.5 | 11.9 / 12.0 / 11.7 / 12.1 | 51 / 103 | 51 / 107 | 13% | 0 |
| wind | casual | normal | land | 4.0 / 10.0 / 30.4 | 3.9 / 3.9 / 4.0 / 4.1 | 9.8 / 9.9 / 10.1 / 10.2 | 50 / 102 | 49 / 106 | 14% | 0 |
| nowind | casual | normal | land | 3.9 / 9.9 / 26.6 | 3.8 / 3.9 / 3.9 / 4.0 | 10.0 / 9.9 / 9.8 / 9.9 | 50 / 104 | 51 / 106 | 14% | 0 |
| wind | casual | hard | land | 4.4 / 11.2 / 39.1 | 4.1 / 4.4 / 4.4 / 4.8 | 10.8 / 10.9 / 11.1 / 11.7 | 50 / 104 | 47 / 107 | 15% | 0 |
| nowind | casual | hard | land | 4.4 / 10.7 / 43.3 | 4.2 / 4.5 / 4.5 / 4.5 | 10.6 / 10.2 / 11.1 / 11.0 | 50 / 102 | 50 / 103 | 14% | 1 |
| wind | kid | hard | land | 7.7 / 22.3 / 61.2 | 7.8 / 7.7 / 7.6 / – | 22.9 / 21.6 / 21.4 / – | 50 / 104 | 49 / 107 | 13% | 0 |
| nowind | kid | hard | land | 7.8 / 21.6 / 65.2 | 7.9 / 8.0 / 5.3 / – | 22.6 / 21.0 / 13.2 / – | 49 / 99 | 49 / 100 | 14% | 0 |
| wind | toddler | easy | land | 8.1 / 24.5 / 65.7 | 8.0 / 7.7 / 8.1 / 8.7 | 24.4 / 24.1 / 24.8 / 24.8 | 51 / 108 | 52 / 109 | 13% | 4 |
| nowind | toddler | easy | land | 8.3 / 24.9 / 74.9 | 7.9 / 8.5 / 8.8 / 8.4 | 24.8 / 24.3 / 25.4 / 25.0 | 52 / 108 | 52 / 111 | 12% | 3 |

(480 games, 164 s wall time)
