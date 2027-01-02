# QA playtest — suite `endless`, 24 rounds per cell, 15 min cap, dt 1/60

144 games, 1758 simulated play minutes, 123 s wall.

## Survival, score, pacing

| Model | Diff | Arena | N | Died | Survival min p10/p50/p90 | Score p10/p50/p90 | Score/min (med) | Chapters cleared (med) | Clear ch 1/2/3/4 (book 1) | s per chapter, book 1 (med) ring/brook/hollow/glade | Ch-1 s p10/p50/p90 | 1st egg ch 1 s (med / p90) | Bonks/min | Hops/min |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| bot1 | normal | land | 24 | 0 | 12.9 / 12.9 / 13.0 | 28984 / 29650 / 30285 | 2293 | 34 | 100% / 100% / 100% / 100% | 14 / 14 / 16 / 18 | 11 / 14 / 16 | 0.9 / 1.5 | 0.00 | 0.8 |
| bot0.8 | normal | land | 24 | 0 | 12.9 / 13.0 / 13.1 | 28004 / 29068 / 29694 | 2248 | 33 | 100% / 100% / 100% / 100% | 14 / 15 / 16 / 19 | 12 / 14 / 15 | 0.9 / 1.6 | 0.00 | 0.9 |
| casual | normal | land | 24 | 0 | 13.1 / 13.1 / 13.1 | 26599 / 27122 / 28184 | 2069 | 31 | 100% / 100% / 100% / 100% | 15 / 18 / 17 / 18 | 12 / 15 / 18 | 0.9 / 1.4 | 0.10 | 1.8 |
| bot1 | hard | land | 24 | 0 | 13.5 / 13.5 / 13.5 | 32856 / 34788 / 36164 | 2582 | 25 | 100% / 100% / 100% / 100% | 19 / 25 / 30 / 34 | 16 / 19 / 23 | 0.8 / 1.2 | 0.02 | 1.2 |
| bot0.8 | hard | land | 24 | 0 | 13.5 / 13.5 / 13.6 | 31612 / 33164 / 35108 | 2450 | 25 | 100% / 100% / 100% / 100% | 19 / 25 / 30 / 34 | 16 / 19 / 25 | 0.8 / 1.2 | 0.03 | 0.8 |
| casual | hard | land | 24 | 23 | 4.3 / 7.1 / 12.1 | 7614 / 12187 / 23772 | 1810 | 11 | 100% / 100% / 100% / 96% | 21 / 30 / 32 / 41 | 17 / 21 / 28 | 0.8 / 1.2 | 0.40 | 3.7 |

## Golden egg

Caught % = caught / spawned (eggs cancelled by a chapter end are left out). Chase s = spawn → catch. "Corner" = within 70 px of two bushes while rolling. "Near s" = time per egg with Tuck within 170 px (the fear radius).

| Model | Diff | Arena | Spawned | Caught % | Caught/min | Chase s p10/p50/p90 | Chased to < 60 px | Spawn dist px p10/p50 | Min spawn-to-bush px | Near s (med) | Corner share | Longest corner stay s | Eggs > 2 s in a corner | Longest stall s | Outside / in avoid |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| bot1 | normal | land | 918 | 96% | 2.83 | 1.1 / 2.6 / 4.9 | 97% | 133 / 345 | 60 | 0.9 | 1.6% | 3.2 | 3 | 0.03 | 0 / 0 |
| bot0.8 | normal | land | 922 | 92% | 2.73 | 0.9 / 2.6 / 4.8 | 95% | 127 / 324 | 60 | 0.9 | 1.7% | 3.4 | 2 | 0.03 | 0 / 0 |
| casual | normal | land | 842 | 63% | 1.69 | 1.5 / 4.4 / 8.1 | 74% | 135 / 365 | 60 | 1.0 | 1.7% | 3.7 | 6 | 0.05 | 0 / 0 |
| bot1 | hard | land | 963 | 84% | 2.51 | 0.7 / 2.4 / 4.5 | 95% | 120 / 322 | 60 | 0.7 | 2.1% | 2.3 | 3 | 0.15 | 0 / 0 |
| bot0.8 | hard | land | 962 | 80% | 2.37 | 0.8 / 2.4 / 4.7 | 94% | 130 / 319 | 60 | 0.7 | 2.0% | 2.5 | 2 | 0.13 | 0 / 0 |
| casual | hard | land | 465 | 39% | 1.04 | 0.7 / 3.1 / 6.0 | 63% | 117 / 343 | 60 | 0.8 | 3.0% | 2.5 | 2 | 0.17 | 0 / 0 |

## Chapter end (hatch + page turn) and endless books

Page turn = songdone → next `go` (clearTime + readyTime). Book n = lap n−1 (book 2 starts after chapter 4).

| Model | Diff | Arena | Page turn s (min / max) | Chicks per hatch p10/p50/p90 | Book 1: reached / finished / died / s per ch (med) / bonks/min | Book 2: reached / finished / died / s per ch (med) / bonks/min | Book 3: reached / finished / died / s per ch (med) / bonks/min | Book 4: reached / finished / died / s per ch (med) / bonks/min | Book 5: reached / finished / died / s per ch (med) / bonks/min |
|---|---|---|---|---|---|---|---|---|---|
| bot1 | normal | land | 3.62 / 3.62 | 10 / 16 / 23 | 24 / 24 / 0 / 15 / 0.00 | 24 / 24 / 0 / 17 / 0.00 | 24 / 24 / 0 / 18 / 0.00 | 24 / 24 / 0 / 21 / 0.00 | 24 / 24 / 0 / 22 / 0.00 |
| bot0.8 | normal | land | 3.62 / 3.62 | 10 / 16 / 23 | 24 / 24 / 0 / 15 / 0.00 | 24 / 24 / 0 / 17 / 0.00 | 24 / 24 / 0 / 19 / 0.00 | 24 / 24 / 0 / 21 / 0.00 | 24 / 24 / 0 / 23 / 0.00 |
| casual | normal | land | 3.62 / 3.62 | 11 / 18 / 24 | 24 / 24 / 0 / 17 / 0.00 | 24 / 24 / 0 / 19 / 0.00 | 24 / 24 / 0 / 21 / 0.03 | 24 / 24 / 0 / 23 / 0.00 | 24 / 24 / 0 / 25 / 0.10 |
| bot1 | hard | land | 3.62 / 3.62 | 16 / 25 / 32 | 24 / 24 / 0 / 28 / 0.02 | 24 / 24 / 0 / 31 / 0.00 | 24 / 24 / 0 / 31 / 0.00 | 24 / 24 / 0 / 31 / 0.04 | 24 / 24 / 0 / 34 / 0.00 |
| bot0.8 | hard | land | 3.62 / 3.62 | 16 / 25 / 32 | 24 / 24 / 0 / 28 / 0.00 | 24 / 24 / 0 / 31 / 0.00 | 24 / 24 / 0 / 32 / 0.02 | 24 / 24 / 0 / 34 / 0.02 | 24 / 24 / 0 / 35 / 0.04 |
| casual | hard | land | 3.62 / 3.62 | 15 / 23 / 30 | 24 / 23 / 1 / 31 / 0.27 | 23 / 18 / 5 / 34 / 0.40 | 18 / 9 / 9 / 36 / 0.55 | 9 / 4 / 5 / 39 / 0.45 | 4 / 1 / 3 / 46 / 0.33 |

Non-finite states: 0.
