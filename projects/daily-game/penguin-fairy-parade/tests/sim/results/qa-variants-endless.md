# QA playtest — suite `variants`, 24 rounds per cell, 15 min cap, dt 1/60

216 games, 2740 simulated play minutes, 169 s wall.

## Survival, score, pacing

| Variant | Model | Diff | Arena | N | Died | Survival min p10/p50/p90 | Score p10/p50/p90 | Score/min (med) | Chapters cleared (med) | Clear ch 1/2/3/4 (book 1) | s per chapter, book 1 (med) ring/brook/hollow/glade | Ch-1 s p10/p50/p90 | 1st egg ch 1 s (med / p90) | Bonks/min | Hops/min |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A_current | kid6 | normal | land | 24 | 10 | 5.5 / 13.8 / 13.8 | 4530 / 13411 / 14418 | 994 | 19 | 100% / 100% / 100% / 92% | 27 / 32 / 37 / 43 | 16 / 27 / 39 | 2.7 / 4.1 | 0.31 | 1.8 |
| A_current | casual | normal | land | 24 | 0 | 13.1 / 13.1 / 13.1 | 26599 / 27122 / 28184 | 2069 | 31 | 100% / 100% / 100% / 100% | 15 / 18 / 17 / 18 | 12 / 15 / 18 | 0.9 / 1.4 | 0.10 | 1.8 |
| A_current | bot1 | normal | land | 24 | 0 | 12.9 / 12.9 / 13.0 | 28984 / 29650 / 30285 | 2293 | 34 | 100% / 100% / 100% / 100% | 14 / 14 / 16 / 18 | 11 / 14 / 16 | 0.9 / 1.5 | 0.00 | 0.8 |
| L1_lap1.12 | kid6 | normal | land | 24 | 10 | 4.8 / 13.8 / 13.9 | 4608 / 13238 / 14465 | 997 | 18 | 100% / 100% / 100% / 92% | 27 / 32 / 37 / 43 | 16 / 27 / 39 | 2.7 / 4.1 | 0.30 | 1.9 |
| L1_lap1.12 | casual | normal | land | 24 | 0 | 13.1 / 13.1 / 13.1 | 26446 / 27509 / 28432 | 2098 | 31 | 100% / 100% / 100% / 100% | 15 / 18 / 17 / 18 | 12 / 15 / 18 | 0.9 / 1.4 | 0.09 | 1.9 |
| L1_lap1.12 | bot1 | normal | land | 24 | 0 | 12.9 / 12.9 / 13.0 | 28962 / 29864 / 30512 | 2310 | 34 | 100% / 100% / 100% / 100% | 14 / 14 / 16 / 18 | 11 / 14 / 16 | 0.9 / 1.5 | 0.00 | 0.7 |
| L2_lap1.15_max260 | kid6 | normal | land | 24 | 3 | 13.2 / 13.8 / 13.8 | 13292 / 14583 / 15380 | 1063 | 20 | 100% / 100% / 100% / 92% | 27 / 32 / 37 / 43 | 16 / 27 / 39 | 2.7 / 4.1 | 0.10 | 1.9 |
| L2_lap1.15_max260 | casual | normal | land | 24 | 1 | 13.0 / 13.1 / 13.1 | 26965 / 27986 / 28767 | 2146 | 32 | 100% / 100% / 100% / 100% | 15 / 18 / 17 / 18 | 12 / 15 / 18 | 0.9 / 1.4 | 0.08 | 1.9 |
| L2_lap1.15_max260 | bot1 | normal | land | 24 | 0 | 12.8 / 12.9 / 12.9 | 30154 / 31756 / 32428 | 2467 | 35 | 100% / 100% / 100% / 100% | 14 / 14 / 16 / 18 | 11 / 14 / 16 | 0.9 / 1.5 | 0.00 | 0.7 |

## Golden egg

Caught % = caught / spawned (eggs cancelled by a chapter end are left out). Chase s = spawn → catch. "Corner" = within 70 px of two bushes while rolling. "Near s" = time per egg with Tuck within 170 px (the fear radius).

| Variant | Model | Diff | Arena | Spawned | Caught % | Caught/min | Chase s p10/p50/p90 | Chased to < 60 px | Spawn dist px p10/p50 | Min spawn-to-bush px | Near s (med) | Corner share | Longest corner stay s | Eggs > 2 s in a corner | Longest stall s | Outside / in avoid |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A_current | kid6 | normal | land | 715 | 36% | 0.91 | 1.4 / 5.1 / 8.1 | 47% | 127 / 321 | 60 | 0.8 | 1.1% | 3.6 | 2 | 0.07 | 0 / 0 |
| A_current | casual | normal | land | 842 | 63% | 1.69 | 1.5 / 4.4 / 8.1 | 74% | 135 / 365 | 60 | 1.0 | 1.7% | 3.7 | 6 | 0.05 | 0 / 0 |
| A_current | bot1 | normal | land | 918 | 96% | 2.83 | 1.1 / 2.6 / 4.9 | 97% | 133 / 345 | 60 | 0.9 | 1.6% | 3.2 | 3 | 0.03 | 0 / 0 |
| L1_lap1.12 | kid6 | normal | land | 703 | 30% | 0.75 | 1.9 / 5.4 / 8.2 | 44% | 141 / 327 | 60 | 0.6 | 1.4% | 3.6 | 5 | 0.07 | 0 / 0 |
| L1_lap1.12 | casual | normal | land | 844 | 60% | 1.61 | 1.2 / 4.4 / 7.9 | 74% | 125 / 351 | 60 | 1.0 | 2.1% | 2.2 | 4 | 0.05 | 0 / 0 |
| L1_lap1.12 | bot1 | normal | land | 928 | 93% | 2.77 | 0.8 / 2.6 / 4.9 | 95% | 112 / 319 | 60 | 0.8 | 1.9% | 2.8 | 2 | 0.05 | 0 / 0 |
| L2_lap1.15_max260 | kid6 | normal | land | 787 | 34% | 0.86 | 1.4 / 5.0 / 8.2 | 48% | 134 / 319 | 60 | 0.7 | 2.1% | 3.6 | 10 | 0.17 | 0 / 0 |
| L2_lap1.15_max260 | casual | normal | land | 847 | 60% | 1.62 | 1.3 / 4.5 / 8.2 | 74% | 133 / 342 | 61 | 1.0 | 2.5% | 3.1 | 5 | 0.07 | 0 / 0 |
| L2_lap1.15_max260 | bot1 | normal | land | 925 | 95% | 2.84 | 0.7 / 2.5 / 4.8 | 97% | 118 / 331 | 60 | 0.8 | 1.8% | 1.7 | 0 | 0.15 | 0 / 0 |

## Chapter end (hatch + page turn) and endless books

Page turn = songdone → next `go` (clearTime + readyTime). Book n = lap n−1 (book 2 starts after chapter 4).

| Variant | Model | Diff | Arena | Page turn s (min / max) | Chicks per hatch p10/p50/p90 | Book 1: reached / finished / died / s per ch (med) / bonks/min | Book 2: reached / finished / died / s per ch (med) / bonks/min | Book 3: reached / finished / died / s per ch (med) / bonks/min | Book 4: reached / finished / died / s per ch (med) / bonks/min | Book 5: reached / finished / died / s per ch (med) / bonks/min |
|---|---|---|---|---|---|---|---|---|---|---|
| A_current | kid6 | normal | land | 3.62 / 3.62 | 10 / 14 / 18 | 24 / 22 / 2 / 34 / 0.20 | 22 / 21 / 1 / 37 / 0.29 | 21 / 20 / 1 / 40 / 0.30 | 20 / 16 / 4 / 43 / 0.47 | 16 / 4 / 2 / 45 / 0.27 |
| A_current | casual | normal | land | 3.62 / 3.62 | 11 / 18 / 24 | 24 / 24 / 0 / 17 / 0.00 | 24 / 24 / 0 / 19 / 0.00 | 24 / 24 / 0 / 21 / 0.03 | 24 / 24 / 0 / 23 / 0.00 | 24 / 24 / 0 / 25 / 0.10 |
| A_current | bot1 | normal | land | 3.62 / 3.62 | 10 / 16 / 23 | 24 / 24 / 0 / 15 / 0.00 | 24 / 24 / 0 / 17 / 0.00 | 24 / 24 / 0 / 18 / 0.00 | 24 / 24 / 0 / 21 / 0.00 | 24 / 24 / 0 / 22 / 0.00 |
| L1_lap1.12 | kid6 | normal | land | 3.62 / 3.62 | 10 / 14 / 20 | 24 / 22 / 2 / 34 / 0.20 | 22 / 20 / 2 / 39 / 0.27 | 20 / 20 / 0 / 42 / 0.21 | 20 / 17 / 3 / 44 / 0.35 | 17 / 3 / 3 / 45 / 0.47 |
| L1_lap1.12 | casual | normal | land | 3.62 / 3.62 | 10 / 18 / 24 | 24 / 24 / 0 / 17 / 0.00 | 24 / 24 / 0 / 18 / 0.00 | 24 / 24 / 0 / 19 / 0.00 | 24 / 24 / 0 / 22 / 0.00 | 24 / 24 / 0 / 25 / 0.00 |
| L1_lap1.12 | bot1 | normal | land | 3.62 / 3.62 | 10 / 16 / 24 | 24 / 24 / 0 / 15 / 0.00 | 24 / 24 / 0 / 16 / 0.00 | 24 / 24 / 0 / 18 / 0.00 | 24 / 24 / 0 / 20 / 0.00 | 24 / 24 / 0 / 21 / 0.00 |
| L2_lap1.15_max260 | kid6 | normal | land | 3.62 / 3.62 | 10 / 14 / 20 | 24 / 22 / 2 / 34 / 0.20 | 22 / 22 / 0 / 37 / 0.11 | 22 / 22 / 0 / 40 / 0.05 | 22 / 22 / 0 / 42 / 0.06 | 22 / 13 / 1 / 47 / 0.12 |
| L2_lap1.15_max260 | casual | normal | land | 3.62 / 3.62 | 11 / 18 / 24 | 24 / 24 / 0 / 17 / 0.00 | 24 / 24 / 0 / 18 / 0.00 | 24 / 24 / 0 / 18 / 0.00 | 24 / 24 / 0 / 21 / 0.06 | 24 / 24 / 0 / 25 / 0.05 |
| L2_lap1.15_max260 | bot1 | normal | land | 3.62 / 3.62 | 10 / 16 / 24 | 24 / 24 / 0 / 15 / 0.00 | 24 / 24 / 0 / 16 / 0.00 | 24 / 24 / 0 / 18 / 0.00 | 24 / 24 / 0 / 18 / 0.00 | 24 / 24 / 0 / 21 / 0.00 |

Non-finite states: 0.
