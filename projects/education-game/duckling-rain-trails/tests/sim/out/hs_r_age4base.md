# hs_playtest r_age4base — 300 sessions (0 failed), config {} (17 s)

| model | age | n | done % | session min (p90) | chapter s mean [p10–p90] | cut % | round s (p90) | step s mean (p90, max) | steps > 40 s | stars 3/2/1 % | wrong / nameTap / offTap / offPath per round | hints / idle per round | magic-rain steps % | talk right % | NaN / stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| mm | 4 | 60 | 100.0 | 6.4 (6.8) | 94.6 [84.7–105.3] | 92.1 | 27.5 (34.0) | 9.0 (12.9, 24.1) | 0 | 70.4/23.8/5.8 | 0.36 / 0.08 / 0.00 / 0.22 | 0.47 / 0.01 | 0.1 | 89.2 | 0 / 0 |
| perfect | 4 | 60 | 100.0 | 5.9 (6.0) | 86.5 [81.6–93.5] | 0.0 | 19.8 (22.4) | 5.1 (5.7, 7.6) | 0 | 100.0/0.0/0.0 | 0.00 / 0.00 / 0.00 / 0.00 | 0.00 / 0.00 | 0.0 | 100.0 | 0 / 0 |
| slow3mm | 4 | 60 | 100.0 | 9.9 (10.7) | 147.0 [125.7–170.2] | 100.0 | 45.1 (59.8) | 17.8 (28.7, 60.4) | 8 | 52.9/29.7/17.4 | 0.72 / 0.20 / 0.00 / 0.54 | 2.13 / 0.28 | 9.4 | 56.7 | 0 / 0 |
| typical | 4 | 60 | 100.0 | 6.5 (6.9) | 95.1 [84.1–107.0] | 90.8 | 27.6 (33.6) | 9.1 (13.0, 33.0) | 0 | 70.5/24.0/5.5 | 0.35 / 0.09 / 0.00 / 0.25 | 0.49 / 0.01 | 0.1 | 85.8 | 0 / 0 |
| wrongstart | 4 | 60 | 100.0 | 6.8 (7.2) | 100.2 [88.8–112.3] | 98.3 | 29.9 (37.4) | 10.2 (15.0, 30.0) | 0 | 33.6/42.7/23.8 | 1.00 / 0.10 / 0.00 / 0.17 | 0.98 / 0.01 | 2.3 | 88.8 | 0 / 0 |

### Per step and touch classification (intent:outcome counts from the child model)

| model | age | misses / step | steps with a hint % | steps > 25 s % | tap→wrong % | tap→offPath % | trace→wrong % (misread) | hint steps % by cause pre-touch / 8 s no progress / 2 misses / 2 no-progress | choice steps: no miss % (answer shown before any touch %) | trace outcomes | tap outcomes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| mm | 4 | 0.18 | 22.2 | 0.0 | 0.00 | 1.6 | 0.00 | 7.0 / 15.2 / 0.3 / 0.3 | 80.5 (5.6) | trace→traceDone 1478, trace→tracePause 462 | tapRightStart→nameTap 41, tapWrongStart→nameTap 13, tapRightStart→tracePause 5, tap→nameTap 4, tapWrongStart→offPath 1 |
| perfect | 4 | 0.00 | 0.0 | 0.0 | 0.00 | 0.0 | 0.00 | 0.0 / 0.0 / 0.0 / 0.0 | 100.0 (0.0) | trace→traceDone 1920, trace→tracePause 180 | tap→nameTap 1 |
| slow3mm | 4 | 0.36 | 71.5 | 15.6 | 0.99 | 18.3 | 0.00 | 32.9 / 45.2 / 6.0 / 3.8 | 67.2 (25.3) | trace→traceDone 1433, trace→tracePause 803 | tapRightStart→nameTap 95, tapWrongStart→nameTap 49, tapRightStart→offPath 24, tapRightStart→tracePause 17, tapWrongStart→offPath 13, tapWrongStart→wrong 2 |
| typical | 4 | 0.18 | 23.0 | 0.2 | 0.00 | 0.0 | 0.00 | 6.5 / 16.2 / 0.1 / 0.7 | 80.5 (5.8) | trace→traceDone 1484, trace→tracePause 511 | tapRightStart→nameTap 54, tapWrongStart→nameTap 9, tap→nameTap 2 |
| wrongstart | 4 | 0.50 | 45.4 | 0.4 | 0.00 | 0.0 | 0.00 | 6.5 / 38.1 / 2.7 / 0.5 | 51.2 (4.8) | trace→traceDone 1447, trace→tracePause 449 | tapRightStart→nameTap 36, tapWrongStart→nameTap 27, tap→nameTap 6, tapRightStart→tracePause 1 |

| model | age | topic | chapters | chapter s mean | p90 | round s | step s (max) | magic % |
|---|---|---|---|---|---|---|---|---|
| mm | 4 | animals | 60 | 92.6 | 104.0 | 26.7 | 8.6 (22.6) | 0.3 |
| mm | 4 | colors | 60 | 92.4 | 104.4 | 25.6 | 8.4 (24.1) | 0.0 |
| mm | 4 | count | 60 | 98.6 | 107.9 | 29.5 | 9.5 (22.1) | 0.3 |
| mm | 4 | shapes | 60 | 94.7 | 105.0 | 28.3 | 9.6 (21.2) | 0.0 |
| perfect | 4 | animals | 60 | 83.9 | 85.4 | 19.2 | 4.9 (5.4) | 0.0 |
| perfect | 4 | colors | 60 | 81.8 | 82.8 | 18.6 | 4.9 (5.4) | 0.0 |
| perfect | 4 | count | 60 | 93.3 | 94.6 | 21.5 | 5.3 (6.2) | 0.0 |
| perfect | 4 | shapes | 60 | 87.1 | 88.4 | 20.0 | 5.4 (7.6) | 0.0 |
| slow3mm | 4 | animals | 60 | 141.4 | 160.6 | 43.2 | 16.9 (60.4) | 6.9 |
| slow3mm | 4 | colors | 60 | 139.8 | 165.7 | 42.5 | 16.9 (38.5) | 7.5 |
| slow3mm | 4 | count | 60 | 158.1 | 183.7 | 48.7 | 19.0 (50.9) | 13.9 |
| slow3mm | 4 | shapes | 60 | 148.8 | 168.9 | 45.8 | 18.4 (48.0) | 9.4 |
| typical | 4 | animals | 60 | 92.5 | 105.4 | 26.2 | 8.4 (20.6) | 0.0 |
| typical | 4 | colors | 60 | 92.2 | 106.1 | 25.5 | 8.4 (20.6) | 0.0 |
| typical | 4 | count | 60 | 99.7 | 112.6 | 30.0 | 9.7 (33.0) | 0.3 |
| typical | 4 | shapes | 60 | 96.0 | 106.7 | 28.7 | 9.8 (22.0) | 0.3 |
| wrongstart | 4 | animals | 60 | 97.1 | 107.5 | 28.7 | 9.6 (24.5) | 1.1 |
| wrongstart | 4 | colors | 60 | 95.8 | 105.5 | 28.3 | 9.8 (25.4) | 2.2 |
| wrongstart | 4 | count | 60 | 107.2 | 118.2 | 32.5 | 10.9 (30.0) | 3.1 |
| wrongstart | 4 | shapes | 60 | 100.6 | 112.0 | 30.3 | 10.6 (26.7) | 2.8 |
