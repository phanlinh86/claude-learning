# Deep playtest — suite `fair`, 2 rounds per cell (probes fewer), cap 2 min of play, dt 1/60, landscape 960×540 unless noted

## Survival, score, pacing

| Variant | Model | Diff | Arena | Died | Survival min p10/p50/p90 | Score p10/p50/p90 | Levels p10/p50/p90 | First gem s (level 1) p50/p90 | Clear lap-1 chapters (moon/mars/saturn/neptune) | s per chapter lap 1 (median) | s per chapter lap 2 (median) | Deaths by level |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| gold | kid | normal | land | 0/2 | 1.8 / 1.8 / 1.8 | 1634 / 1838 / 1838 | 3 / 3 / 3 | 4.1 / 4.1 | 100% / 100% / 100% / 0% | 34 / 30 / 26 / – | – / – / – / – | – |
| nogold | kid | normal | land | 0/2 | 1.8 / 1.9 / 1.9 | 1328 / 1664 / 1664 | 2 / 3 / 3 | 4.1 / 4.1 | 100% / 100% / 50% / 0% | 33 / 35 / 44 / – | – / – / – / – | – |
| gold | finger | normal | land | 1/2 | 1.5 / 1.7 / 1.7 | 2013 / 3038 / 3038 | 3 / 5 / 5 | 0.9 / 0.9 | 100% / 100% / 100% / 50% | 18 / 23 / 24 / 22 | 13 / – / – / – | L4:1 |
| nogold | finger | normal | land | 0/2 | 1.7 / 1.7 / 1.7 | 2386 / 2476 / 2476 | 4 / 4 / 4 | 0.9 / 0.9 | 100% / 100% / 100% / 100% | 20 / 23 / 27 / 32 | – / – / – / – | – |
| gold | casual | normal | land | 0/2 | 1.7 / 1.7 / 1.7 | 3030 / 3656 / 3656 | 5 / 6 / 6 | 0.8 / 0.8 | 100% / 100% / 100% / 100% | 17 / 18 / 25 / 18 | 19 / 15 / – / – | – |
| nogold | casual | normal | land | 0/2 | 1.7 / 1.7 / 1.7 | 2916 / 2968 / 2968 | 5 / 5 / 5 | 0.8 / 0.8 | 100% / 100% / 100% / 100% | 18 / 19 / 23 / 23 | 20 / – / – / – | – |
| gold | casual | hard | land | 0/2 | 1.8 / 1.8 / 1.8 | 2820 / 3640 / 3640 | 3 / 3 / 3 | 0.9 / 0.9 | 100% / 100% / 100% / 0% | 23 / 30 / 33 / – | – / – / – / – | – |
| nogold | casual | hard | land | 0/2 | 1.8 / 1.8 / 1.8 | 2566 / 2742 / 2742 | 3 / 3 / 3 | 0.9 / 0.9 | 100% / 100% / 100% / 0% | 27 / 40 / 38 / – | – / – / – / – | – |
| gold | kid | hard | land | 2/2 | 0.7 / 1.8 / 1.8 | 294 / 1256 / 1256 | 0 / 1 / 1 | 1.0 / 1.0 | 50% / 0% / 0% / 0% | 45 / – / – / – | – / – / – / – | L1:1 L2:1 |
| nogold | kid | hard | land | 2/2 | 1.4 / 1.6 / 1.6 | 1165 / 1213 / 1213 | 1 / 1 / 1 | 1.0 / 1.0 | 100% / 0% / 0% / 0% | 41 / – / – / – | – / – / – / – | L2:2 |
| gold | toddler | easy | land | 0/2 | 1.9 / 1.9 / 1.9 | 1410 / 1510 / 1510 | 2 / 2 / 2 | 4.2 / 4.2 | 100% / 100% / 0% / 0% | 44 / 42 / – / – | – / – / – / – | – |
| nogold | toddler | easy | land | 0/2 | 1.9 / 1.9 / 1.9 | 1368 / 1434 / 1434 | 2 / 2 / 2 | 4.2 / 4.2 | 100% / 100% / 0% / 0% | 40 / 43 / – / – | – / – / – / – | – |

## Bonks, golden-egg fairness, stuck states, exploits

`after-gold` = bonks ≤ 2.5 s after a golden egg appeared; `expected` = share of play time that lies in such a window (what pure chance gives). `after-bounce` = ≤ 0.7 s after a bush bounce. Orbit = longest time the same idle gem stayed within 90 px uncaught. Still = longest time Tuck stayed inside a 60 px circle. Pinned = on a bush, < 40 px moved.

| Variant | Model | Diff | Arena | Bonks/min | Hops/min | Bonks | after-gold (expected) | after-bounce | near bank | Time in edge strip | Longest drought s (p50/max) | Orbit s p90/max | Still s max | Pinned s max |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| gold | kid | normal | land | 0.00 | 1.7 | 0 | – (9%) | – | – | 16% | 8.7 / 8.7 | 2.1 / 2.1 | 1.0 | 0.28 |
| nogold | kid | normal | land | 0.00 | 0.8 | 0 | – (0%) | – | – | 15% | 7.2 / 7.2 | 2.2 / 2.2 | 1.1 | 0.22 |
| gold | finger | normal | land | 0.96 | 4.5 | 3 | 0% (12%) | 0% | 0% | 14% | 4.0 / 4.0 | 1.7 / 1.7 | 1.4 | 0.25 |
| nogold | finger | normal | land | 0.00 | 4.0 | 0 | – (0%) | – | – | 12% | 4.9 / 4.9 | 1.7 / 1.7 | 1.4 | 0.23 |
| gold | casual | normal | land | 0.00 | 0.6 | 0 | – (14%) | – | – | 12% | 3.7 / 3.7 | 1.5 / 1.5 | 0.9 | 0.25 |
| nogold | casual | normal | land | 0.00 | 0.3 | 0 | – (0%) | – | – | 15% | 3.7 / 3.7 | 1.5 / 1.5 | 1.1 | 0.18 |
| gold | casual | hard | land | 0.56 | 4.2 | 2 | 0% (11%) | 0% | 0% | 0% | 5.0 / 5.0 | 1.1 / 1.1 | 1.0 | 0.20 |
| nogold | casual | hard | land | 0.28 | 3.6 | 1 | 0% (0%) | 0% | 100% | 0% | 7.2 / 7.2 | 1.0 / 1.0 | 0.8 | 0.22 |
| gold | kid | hard | land | 2.36 | 3.5 | 6 | 0% (11%) | 0% | 0% | 0% | 8.0 / 8.0 | 2.0 / 2.0 | 0.8 | 0.15 |
| nogold | kid | hard | land | 1.99 | 2.7 | 6 | 0% (0%) | 0% | 17% | 0% | 8.7 / 8.7 | 1.0 / 1.0 | 1.0 | 0.22 |
| gold | toddler | easy | land | 0.00 | 4.3 | 0 | – (10%) | – | – | 20% | 12.6 / 12.6 | 2.2 / 2.2 | 2.5 | 0.35 |
| nogold | toddler | easy | land | 0.00 | 5.6 | 0 | – (0%) | – | – | 19% | 12.6 / 12.6 | 1.9 / 1.9 | 3.0 | 0.38 |

## Egg fairness

Age = s from spawn to catch. Bank px = gem distance to the nearest bush at spawn / at catch (spawnEdge 40). `old` = gems still uncaught > 20 s when the level was cleared.

| Variant | Model | Diff | Arena | Gem age s p50/p90/max | Age p50 by chapter moon/mars/saturn/neptune | Age p90 by chapter | Bank px at spawn p10/p50 | Bank px at catch p10/p50 | Caught < 55 px from a bank | old |
|---|---|---|---|---|---|---|---|---|---|---|
| gold | kid | normal | land | 5.8 / 21.1 / 30.5 | 7.1 / 5.3 / 6.4 / 5.6 | 26.9 / 21.1 / 15.8 / 20.8 | 56 / 109 | 57 / 124 | 9% | 0 |
| nogold | kid | normal | land | 7.1 / 19.7 / 32.7 | 4.1 / 7.1 / 9.1 / – | 29.7 / 18.1 / 21.6 / – | 50 / 110 | 58 / 115 | 5% | 0 |
| gold | finger | normal | land | 4.0 / 13.1 / 18.8 | 3.3 / 3.2 / 5.2 / 7.0 | 13.1 / 15.2 / 10.8 / 13.3 | 50 / 105 | 48 / 123 | 18% | 0 |
| nogold | finger | normal | land | 4.9 / 11.7 / 20.4 | 3.0 / 5.9 / 5.5 / 5.3 | 13.8 / 11.4 / 13.6 / 11.7 | 51 / 102 | 51 / 103 | 13% | 0 |
| gold | casual | normal | land | 4.2 / 10.4 / 17.1 | 4.3 / 3.3 / 4.5 / 4.3 | 11.5 / 9.9 / 10.7 / 8.3 | 51 / 103 | 55 / 109 | 10% | 0 |
| nogold | casual | normal | land | 4.1 / 9.9 / 17.6 | 4.7 / 3.1 / 4.3 / 3.9 | 9.6 / 9.1 / 11.2 / 10.2 | 51 / 100 | 52 / 102 | 10% | 0 |
| gold | casual | hard | land | 4.5 / 10.8 / 18.0 | 4.2 / 4.7 / 4.3 / 4.5 | 12.6 / 11.3 / 13.2 / 9.3 | 50 / 101 | 49 / 105 | 17% | 0 |
| nogold | casual | hard | land | 5.0 / 11.2 / 20.6 | 5.3 / 5.1 / 5.0 / 2.7 | 10.8 / 13.3 / 11.0 / 5.2 | 50 / 103 | 53 / 105 | 11% | 0 |
| gold | kid | hard | land | 8.5 / 18.5 / 39.4 | 8.5 / 9.5 / – / – | 17.1 / 18.9 / – / – | 51 / 107 | 51 / 103 | 12% | 0 |
| nogold | kid | hard | land | 8.0 / 18.1 / 31.7 | 7.9 / 8.7 / – / – | 16.0 / 21.4 / – / – | 49 / 112 | 52 / 112 | 16% | 0 |
| gold | toddler | easy | land | 8.9 / 17.8 / 35.1 | 12.6 / 6.5 / 6.5 / – | 17.8 / 17.0 / 18.4 / – | 50 / 106 | 51 / 110 | 13% | 0 |
| nogold | toddler | easy | land | 9.9 / 21.7 / 28.5 | 12.6 / 8.9 / 10.5 / – | 20.8 / 22.0 / 21.1 / – | 58 / 117 | 58 / 124 | 5% | 0 |

(24 games, 3 s wall time)
