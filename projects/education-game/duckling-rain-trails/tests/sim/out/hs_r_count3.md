# hs_playtest r_count3 — 300 sessions (0 failed), config {} patch tests/sim/patches/count3.json (18 s)

| model | age | n | done % | session min (p90) | chapter s mean [p10–p90] | cut % | round s (p90) | step s mean (p90, max) | steps > 40 s | stars 3/2/1 % | wrong / nameTap / offTap / offPath per round | hints / idle per round | magic-rain steps % | talk right % | NaN / stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| mm | 4 | 60 | 100.0 | 6.4 (6.6) | 94.1 [84.8–105.0] | 92.9 | 27.4 (34.2) | 9.0 (12.8, 24.1) | 0 | 71.2/23.6/5.2 | 0.34 / 0.08 / 0.00 / 0.25 | 0.45 / 0.01 | 0.0 | 86.7 | 0 / 0 |
| perfect | 4 | 60 | 100.0 | 5.9 (5.9) | 86.4 [81.6–92.9] | 0.0 | 19.8 (22.1) | 5.1 (5.5, 7.6) | 0 | 100.0/0.0/0.0 | 0.00 / 0.00 / 0.00 / 0.00 | 0.00 / 0.00 | 0.0 | 100.0 | 0 / 0 |
| slow3mm | 4 | 60 | 100.0 | 9.9 (10.6) | 147.1 [126.8–169.7] | 100.0 | 45.1 (59.5) | 17.8 (28.4, 50.9) | 8 | 49.9/29.6/20.6 | 0.80 / 0.21 / 0.00 / 0.51 | 2.15 / 0.27 | 9.4 | 62.5 | 0 / 0 |
| typical | 4 | 60 | 100.0 | 6.4 (6.9) | 94.1 [84.0–105.9] | 92.9 | 27.4 (33.5) | 9.0 (12.8, 30.7) | 0 | 69.3/25.9/4.7 | 0.36 / 0.09 / 0.00 / 0.24 | 0.50 / 0.01 | 0.2 | 89.2 | 0 / 0 |
| wrongstart | 4 | 60 | 100.0 | 6.8 (7.2) | 99.8 [88.8–111.1] | 98.8 | 29.9 (37.3) | 10.2 (15.2, 27.5) | 0 | 36.4/38.9/24.8 | 0.99 / 0.09 / 0.00 / 0.17 | 0.96 / 0.02 | 2.8 | 88.8 | 0 / 0 |

### Per step and touch classification (intent:outcome counts from the child model)

| model | age | misses / step | steps with a hint % | steps > 25 s % | tap→wrong % | tap→offPath % | trace→wrong % (misread) | hint steps % by cause pre-touch / 8 s no progress / 2 misses / 2 no-progress | choice steps: no miss % (answer shown before any touch %) | trace outcomes | tap outcomes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| mm | 4 | 0.17 | 21.7 | 0.0 | 0.00 | 3.1 | 0.00 | 6.7 / 15.1 / 0.1 / 0.3 | 81.3 (5.3) | trace→traceDone 1473, trace→tracePause 463 | tapRightStart→nameTap 41, tapWrongStart→nameTap 15, tapRightStart→tracePause 4, tap→nameTap 2, tapRightStart→offPath 2 |
| perfect | 4 | 0.00 | 0.0 | 0.0 | – | – | 0.00 | 0.0 / 0.0 / 0.0 / 0.0 | 100.0 (0.0) | trace→traceDone 1920, trace→tracePause 180 |  |
| slow3mm | 4 | 0.40 | 72.1 | 15.3 | 0.99 | 13.3 | 0.00 | 33.0 / 45.6 / 6.9 / 3.2 | 64.6 (24.1) | trace→traceDone 1433, trace→tracePause 803 | tapRightStart→nameTap 99, tapWrongStart→nameTap 51, tapRightStart→tracePause 20, tapRightStart→offPath 19, tapWrongStart→offPath 8, tap→nameTap 4 |
| typical | 4 | 0.18 | 23.6 | 0.1 | 0.00 | 0.0 | 0.00 | 6.8 / 16.5 / 0.1 / 0.8 | 80.1 (6.2) | trace→traceDone 1474, trace→tracePause 489 | tapRightStart→nameTap 56, tapWrongStart→nameTap 10, tap→nameTap 2 |
| wrongstart | 4 | 0.50 | 44.3 | 0.3 | 0.00 | 0.0 | 0.00 | 6.6 / 36.5 / 3.1 / 0.5 | 53.5 (5.4) | trace→traceDone 1446, trace→tracePause 451 | tapRightStart→nameTap 38, tapWrongStart→nameTap 23, tap→nameTap 3, tapRightStart→tracePause 2 |

| model | age | topic | chapters | chapter s mean | p90 | round s | step s (max) | magic % |
|---|---|---|---|---|---|---|---|---|
| mm | 4 | animals | 60 | 91.2 | 104.0 | 26.5 | 8.6 (23.3) | 0.0 |
| mm | 4 | colors | 60 | 92.4 | 104.4 | 25.6 | 8.4 (24.1) | 0.0 |
| mm | 4 | count | 60 | 98.2 | 107.9 | 29.5 | 9.4 (24.0) | 0.0 |
| mm | 4 | shapes | 60 | 94.7 | 105.0 | 28.3 | 9.6 (21.2) | 0.0 |
| perfect | 4 | animals | 60 | 84.0 | 85.2 | 19.2 | 4.9 (5.4) | 0.0 |
| perfect | 4 | colors | 60 | 81.8 | 82.8 | 18.6 | 4.9 (5.4) | 0.0 |
| perfect | 4 | count | 60 | 92.6 | 93.6 | 21.3 | 5.2 (6.1) | 0.0 |
| perfect | 4 | shapes | 60 | 87.1 | 88.4 | 20.0 | 5.4 (7.6) | 0.0 |
| slow3mm | 4 | animals | 60 | 145.3 | 163.4 | 44.6 | 17.6 (42.7) | 10.0 |
| slow3mm | 4 | colors | 60 | 139.8 | 165.7 | 42.5 | 16.9 (38.5) | 7.5 |
| slow3mm | 4 | count | 60 | 154.4 | 181.2 | 47.5 | 18.4 (50.9) | 10.8 |
| slow3mm | 4 | shapes | 60 | 148.8 | 168.9 | 45.8 | 18.4 (48.0) | 9.4 |
| typical | 4 | animals | 60 | 90.9 | 103.3 | 26.4 | 8.5 (21.2) | 0.3 |
| typical | 4 | colors | 60 | 92.2 | 106.1 | 25.5 | 8.4 (20.6) | 0.0 |
| typical | 4 | count | 60 | 97.6 | 109.5 | 29.2 | 9.3 (30.7) | 0.3 |
| typical | 4 | shapes | 60 | 96.0 | 106.7 | 28.7 | 9.8 (22.0) | 0.3 |
| wrongstart | 4 | animals | 60 | 97.1 | 108.2 | 28.9 | 9.8 (23.3) | 3.3 |
| wrongstart | 4 | colors | 60 | 95.8 | 105.5 | 28.3 | 9.8 (25.4) | 2.2 |
| wrongstart | 4 | count | 60 | 105.7 | 120.1 | 32.0 | 10.6 (27.5) | 3.1 |
| wrongstart | 4 | shapes | 60 | 100.6 | 112.0 | 30.3 | 10.6 (26.7) | 2.8 |
