# QA playtest — suite `variants`, 40 rounds per cell, 6 min cap, dt 1/60

320 games, 922 simulated play minutes, 68 s wall.

## Survival, score, pacing

| Variant | Model | Diff | Arena | N | Died | Survival min p10/p50/p90 | Score p10/p50/p90 | Score/min (med) | Chapters cleared (med) | Clear ch 1/2/3/4 (book 1) | s per chapter, book 1 (med) ring/brook/hollow/glade | Ch-1 s p10/p50/p90 | 1st egg ch 1 s (med / p90) | Bonks/min | Hops/min |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A_current | kid6 | hard | land | 40 | 40 | 1.5 / 2.0 / 2.9 | 1074 / 1464 / 2246 | 694 | 1 | 93% / 45% / 5% / 0% | 46 / 58 / 56 / – | 32 / 46 / 63 | 1.9 / 4.3 | 1.37 | 2.1 |
| A_current | casual | hard | land | 40 | 3 | 1.9 / 2.1 / 2.3 | 3523 / 3828 / 4024 | 1810 | 4 | 100% / 100% / 100% / 93% | 21 / 30 / 34 / 40 | 17 / 21 / 30 | 0.9 / 1.2 | 0.39 | 3.8 |
| A_current | goldonly | hard | land | 40 | 0 | 5.0 / 5.5 / 5.8 | 2264 / 2696 / 2844 | 497 | 4 | 100% / 100% / 100% / 83% | 67 / 68 / 87 / 104 | 47 / 67 / 82 | 10.6 / 14.4 | 0.00 | 0.0 |
| A_current | bot1 | hard | land | 40 | 0 | 1.6 / 1.8 / 2.0 | 3624 / 3754 / 3930 | 2139 | 4 | 100% / 100% / 100% / 100% | 18 / 24 / 30 / 33 | 15 / 18 / 25 | 0.9 / 1.2 | 0.01 | 0.8 |
| R_gold | kid6 | hard | land | 40 | 40 | 0.9 / 1.8 / 3.6 | 490 / 1348 / 2521 | 710 | 1 | 85% / 40% / 10% / 0% | 46 / 63 / 65 / – | 34 / 46 / 55 | 1.9 / 4.3 | 1.43 | 2.3 |
| R_gold | casual | hard | land | 40 | 1 | 1.8 / 2.1 / 2.3 | 3624 / 3787 / 4025 | 1845 | 4 | 100% / 100% / 100% / 98% | 21 / 30 / 33 / 36 | 16 / 21 / 30 | 0.9 / 1.2 | 0.28 | 3.8 |
| R_gold | goldonly | hard | land | 40 | 0 | 5.3 / 5.8 / 5.8 | 2172 / 2608 / 2914 | 464 | 4 | 100% / 100% / 100% / 55% | 56 / 71 / 90 / 110 | 50 / 56 / 87 | 11.1 / 13.8 | 0.00 | 0.0 |
| R_gold | bot1 | hard | land | 40 | 0 | 1.6 / 1.8 / 1.9 | 3620 / 3748 / 3864 | 2089 | 4 | 100% / 100% / 100% / 100% | 19 / 24 / 28 / 35 | 15 / 19 / 23 | 0.9 / 1.2 | 0.01 | 0.7 |

## Golden egg

Caught % = caught / spawned (eggs cancelled by a chapter end are left out). Chase s = spawn → catch. "Corner" = within 70 px of two bushes while rolling. "Near s" = time per egg with Tuck within 170 px (the fear radius).

| Variant | Model | Diff | Arena | Spawned | Caught % | Caught/min | Chase s p10/p50/p90 | Chased to < 60 px | Spawn dist px p10/p50 | Min spawn-to-bush px | Near s (med) | Corner share | Longest corner stay s | Eggs > 2 s in a corner | Longest stall s | Outside / in avoid |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A_current | kid6 | hard | land | 224 | 17% | 0.43 | 0.4 / 4.0 / 6.3 | 35% | 142 / 329 | 60 | 0.5 | 2.4% | 3.4 | 3 | 0.07 | 0 / 0 |
| A_current | casual | hard | land | 224 | 41% | 1.08 | 1.2 / 4.0 / 6.3 | 58% | 147 / 360 | 60 | 1.0 | 1.9% | 2.5 | 1 | 0.05 | 0 / 0 |
| A_current | goldonly | hard | land | 731 | 96% | 3.24 | 0.0 / 0.6 / 3.0 | 84% | 22 / 130 | 60 | 0.3 | 2.5% | 1.5 | 0 | 0.07 | 0 / 0 |
| A_current | bot1 | hard | land | 204 | 86% | 2.46 | 0.7 / 2.9 / 5.0 | 93% | 101 / 344 | 61 | 1.0 | 1.6% | 2.3 | 1 | 0.03 | 0 / 0 |
| R_gold | kid6 | hard | land | 213 | 15% | 0.38 | 2.1 / 4.7 / 6.3 | 34% | 176 / 367 | 60 | 0.3 | 2.4% | 3.4 | 3 | 0.07 | 0 / 0 |
| R_gold | casual | hard | land | 215 | 42% | 1.09 | 1.2 / 4.0 / 6.5 | 59% | 183 / 386 | 60 | 0.9 | 2.2% | 2.5 | 3 | 0.05 | 0 / 0 |
| R_gold | goldonly | hard | land | 719 | 91% | 2.93 | 0.4 / 1.3 / 4.4 | 100% | 110 / 249 | 60 | 1.0 | 3.6% | 1.7 | 0 | 0.05 | 0 / 0 |
| R_gold | bot1 | hard | land | 201 | 89% | 2.50 | 1.0 / 2.9 / 5.3 | 98% | 186 / 378 | 61 | 1.0 | 2.1% | 1.4 | 0 | 0.05 | 0 / 0 |

## Chapter end (hatch + page turn) and endless books

Page turn = songdone → next `go` (clearTime + readyTime). Book n = lap n−1 (book 2 starts after chapter 4).

| Variant | Model | Diff | Arena | Page turn s (min / max) | Chicks per hatch p10/p50/p90 | Book 1: reached / finished / died / s per ch (med) / bonks/min | Book 2: reached / finished / died / s per ch (med) / bonks/min | Book 3: reached / finished / died / s per ch (med) / bonks/min | Book 4: reached / finished / died / s per ch (med) / bonks/min | Book 5: reached / finished / died / s per ch (med) / bonks/min |
|---|---|---|---|---|---|---|---|---|---|---|
| A_current | kid6 | hard | land | 3.62 / 3.62 | 12 / 16 / 20 | 40 / 0 / 40 / 49 / 1.37 | – | – | – | – |
| A_current | casual | hard | land | 3.62 / 3.62 | 12 / 20 / 25 | 40 / 37 / 3 / 31 / 0.39 | – | – | – | – |
| A_current | goldonly | hard | land | 3.62 / 3.62 | 4 / 6 / 8 | 40 / 33 / 0 / 83 / 0.00 | – | – | – | – |
| A_current | bot1 | hard | land | 3.62 / 3.62 | 12 / 19 / 24 | 40 / 40 / 0 / 28 / 0.01 | – | – | – | – |
| R_gold | kid6 | hard | land | 3.62 / 3.62 | 12 / 16 / 20 | 40 / 0 / 40 / 49 / 1.43 | – | – | – | – |
| R_gold | casual | hard | land | 3.62 / 3.62 | 12 / 20 / 24 | 40 / 39 / 1 / 31 / 0.28 | – | – | – | – |
| R_gold | goldonly | hard | land | 3.62 / 3.62 | 4 / 6 / 8 | 40 / 22 / 0 / 77 / 0.00 | – | – | – | – |
| R_gold | bot1 | hard | land | 3.62 / 3.62 | 12 / 20 / 24 | 40 / 40 / 0 / 27 / 0.01 | – | – | – | – |

Non-finite states: 0.
