# hs_playtest r_hintfirst — 1452 sessions (0 failed), config {"traceHintFirst":12,"hintResetOnWrong":true} patch tests/sim/patches/hint_first.json (78 s)

| model | age | n | done % | session min (p90) | chapter s mean [p10–p90] | cut % | round s (p90) | step s mean (p90, max) | steps > 40 s | stars 3/2/1 % | wrong / nameTap / offTap / offPath per round | hints / idle per round | magic-rain steps % | talk right % | NaN / stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| absent | 3 | 4 | 0.0 | 0.0 (0.0) | 0.0 [0.0–0.0] | 0.0 | 0.0 (0.0) | 0.0 (0.0, 0.0) | 0 | 0.0/0.0/0.0 | 0.00 / 0.00 / 0.00 / 0.00 | 0.00 / 0.00 | 0.0 | 0.0 | 0 / 0 · idle at 15.2 33.2 60.2 90.2 120.2 150.2 |
| absent | 4 | 4 | 0.0 | 0.0 (0.0) | 0.0 [0.0–0.0] | 0.0 | 0.0 (0.0) | 0.0 (0.0, 0.0) | 0 | 0.0/0.0/0.0 | 0.00 / 0.00 / 0.00 / 0.00 | 0.00 / 0.00 | 0.0 | 0.0 | 0 / 0 · idle at 15.2 33.2 60.2 90.2 120.2 150.2 |
| absent | 5 | 4 | 0.0 | 0.0 (0.0) | 0.0 [0.0–0.0] | 0.0 | 0.0 (0.0) | 0.0 (0.0, 0.0) | 0 | 0.0/0.0/0.0 | 0.00 / 0.00 / 0.00 / 0.00 | 0.00 / 0.00 | 0.0 | 0.0 | 0 / 0 · idle at 15.2 33.2 60.2 90.2 120.2 150.2 |
| lifter | 3 | 60 | 100.0 | 8.7 (9.2) | 128.7 [107.2–151.0] | 100.0 | 39.6 (50.7) | 15.4 (23.4, 41.4) | 1 | 56.8/33.1/10.1 | 0.55 / 0.15 / 0.00 / 0.77 | 0.62 / 0.07 | 2.3 | 77.1 | 0 / 0 |
| lifter | 4 | 60 | 100.0 | 8.0 (8.6) | 118.5 [101.0–137.3] | 100.0 | 36.2 (47.5) | 13.4 (20.9, 40.0) | 0 | 69.7/23.2/7.1 | 0.39 / 0.09 / 0.00 / 0.67 | 0.55 / 0.06 | 1.4 | 88.3 | 0 / 0 |
| lifter | 5 | 60 | 100.0 | 7.0 (7.5) | 103.3 [90.6–115.9] | 100.0 | 31.2 (39.1) | 10.7 (16.0, 32.8) | 0 | 75.4/20.6/4.0 | 0.29 / 0.11 / 0.00 / 0.34 | 0.24 / 0.03 | 0.2 | 90.8 | 0 / 0 |
| mm | 3 | 60 | 100.0 | 7.0 (7.4) | 102.6 [89.5–117.4] | 100.0 | 30.9 (38.2) | 11.0 (16.1, 32.9) | 0 | 55.7/33.3/11.0 | 0.57 / 0.16 / 0.00 / 0.25 | 0.32 / 0.05 | 0.2 | 75.8 | 0 / 0 |
| mm | 4 | 60 | 100.0 | 6.5 (6.9) | 95.0 [84.2–107.3] | 92.5 | 27.7 (34.6) | 9.1 (13.7, 30.1) | 0 | 72.1/21.5/6.4 | 0.35 / 0.09 / 0.00 / 0.25 | 0.24 / 0.04 | 0.2 | 89.2 | 0 / 0 |
| mm | 5 | 60 | 100.0 | 6.4 (6.8) | 93.8 [83.4–104.8] | 66.3 | 25.1 (30.8) | 7.7 (11.0, 28.1) | 0 | 75.5/20.2/4.2 | 0.29 / 0.07 / 0.00 / 0.13 | 0.14 / 0.02 | 0.2 | 89.6 | 0 / 0 |
| slow3mm | 3 | 60 | 100.0 | 10.3 (11.2) | 152.8 [128.6–178.9] | 100.0 | 47.0 (62.1) | 19.0 (30.1, 52.6) | 15 | 47.6/32.4/20.0 | 0.82 / 0.28 / 0.00 / 0.66 | 1.69 / 0.35 | 11.0 | 59.2 | 0 / 0 |
| slow3mm | 4 | 60 | 100.0 | 10.4 (11.1) | 153.9 [129.2–176.1] | 100.0 | 47.4 (62.2) | 18.9 (30.7, 58.8) | 11 | 45.8/29.7/24.4 | 0.91 / 0.28 / 0.00 / 0.64 | 1.74 / 0.36 | 12.8 | 58.3 | 0 / 0 |
| slow3mm | 5 | 60 | 100.0 | 10.6 (11.5) | 157.9 [134.0–188.2] | 100.0 | 48.7 (64.7) | 19.5 (31.4, 60.4) | 25 | 43.8/31.5/24.7 | 0.94 / 0.35 / 0.00 / 0.70 | 1.84 / 0.36 | 14.7 | 59.6 | 0 / 0 |
| spammer | 3 | 60 | 100.0 | 7.1 (7.4) | 104.7 [94.6–116.1] | 100.0 | 31.6 (37.8) | 11.3 (15.6, 24.6) | 0 | 61.0/26.5/12.5 | 0.56 / 5.25 / 1.12 / 1.88 | 1.52 / 0.00 | 51.2 | 78.3 | 0 / 0 |
| spammer | 4 | 60 | 100.0 | 6.8 (7.3) | 100.7 [90.8–110.8] | 100.0 | 30.3 (36.8) | 10.4 (14.5, 22.2) | 0 | 64.3/26.3/9.4 | 0.48 / 6.19 / 1.28 / 1.71 | 1.49 / 0.00 | 52.8 | 81.7 | 0 / 0 |
| spammer | 5 | 60 | 100.0 | 7.0 (7.4) | 103.2 [92.6–114.7] | 99.6 | 31.1 (38.7) | 10.7 (15.9, 24.8) | 0 | 60.2/25.2/14.6 | 0.61 / 8.06 / 1.71 / 1.71 | 1.53 / 0.00 | 33.5 | 91.7 | 0 / 0 |
| tapper | 3 | 60 | 100.0 | 9.4 (9.6) | 139.0 [131.8–147.5] | 100.0 | 43.1 (47.9) | 17.1 (20.3, 28.6) | 0 | 91.5/7.5/1.0 | 0.09 / 2.82 / 6.83 / 0.00 | 2.07 / 0.00 | 100.0 | 72.5 | 0 / 0 |
| tapper | 4 | 60 | 100.0 | 9.4 (9.7) | 139.2 [132.0–147.1] | 100.0 | 43.1 (48.4) | 16.8 (20.6, 29.4) | 0 | 91.5/7.5/1.0 | 0.10 / 3.10 / 6.97 / 0.00 | 2.08 / 0.00 | 100.0 | 87.1 | 0 / 0 |
| tapper | 5 | 60 | 100.0 | 10.9 (11.2) | 161.1 [150.3–172.3] | 100.0 | 50.4 (57.9) | 20.3 (24.6, 36.9) | 0 | 87.8/9.9/2.4 | 0.15 / 4.61 / 10.58 / 0.00 | 2.85 / 0.00 | 100.0 | 90.0 | 0 / 0 |
| typical | 3 | 60 | 100.0 | 6.9 (7.4) | 102.1 [90.1–115.5] | 100.0 | 30.8 (37.8) | 10.9 (15.8, 27.9) | 0 | 55.1/33.8/11.1 | 0.57 / 0.20 / 0.00 / 0.27 | 0.31 / 0.04 | 0.1 | 77.5 | 0 / 0 |
| typical | 4 | 60 | 100.0 | 6.5 (6.9) | 95.6 [85.1–107.8] | 90.4 | 27.7 (34.5) | 9.1 (13.5, 31.7) | 0 | 71.3/23.3/5.4 | 0.35 / 0.11 / 0.00 / 0.28 | 0.24 / 0.05 | 0.3 | 89.2 | 0 / 0 |
| typical | 5 | 60 | 100.0 | 6.4 (6.7) | 93.5 [83.4–104.3] | 66.7 | 25.1 (30.8) | 7.7 (10.8, 24.4) | 0 | 75.3/20.1/4.6 | 0.30 / 0.09 / 0.00 / 0.15 | 0.13 / 0.01 | 0.2 | 87.5 | 0 / 0 |
| wobblymm | 3 | 60 | 100.0 | 7.3 (7.9) | 107.4 [93.2–121.8] | 100.0 | 32.5 (40.6) | 11.8 (17.0, 33.7) | 0 | 55.4/33.8/10.8 | 0.58 / 0.17 / 0.00 / 0.46 | 0.38 / 0.04 | 0.7 | 74.2 | 0 / 0 |
| wobblymm | 4 | 60 | 100.0 | 6.6 (7.1) | 97.6 [86.4–110.6] | 96.7 | 28.9 (35.4) | 9.7 (14.7, 32.9) | 0 | 70.7/24.0/5.2 | 0.35 / 0.09 / 0.00 / 0.30 | 0.27 / 0.06 | 0.3 | 82.9 | 0 / 0 |
| wobblymm | 5 | 60 | 100.0 | 6.3 (6.6) | 93.1 [83.7–105.1] | 84.2 | 26.4 (32.3) | 8.3 (12.0, 24.9) | 0 | 78.4/19.1/2.5 | 0.25 / 0.08 / 0.00 / 0.22 | 0.13 / 0.01 | 0.1 | 91.7 | 0 / 0 |
| wrongstart | 3 | 60 | 100.0 | 7.5 (8.0) | 111.4 [95.7–127.5] | 100.0 | 33.9 (42.9) | 12.5 (18.3, 35.9) | 0 | 34.4/29.0/36.5 | 1.23 / 0.26 / 0.00 / 0.25 | 0.62 / 0.05 | 3.5 | 76.3 | 0 / 0 |
| wrongstart | 4 | 60 | 100.0 | 7.0 (7.4) | 103.1 [91.6–116.2] | 99.6 | 31.1 (39.4) | 10.8 (16.3, 32.9) | 0 | 35.4/27.3/37.3 | 1.20 / 0.12 / 0.00 / 0.26 | 0.58 / 0.06 | 2.2 | 88.3 | 0 / 0 |
| wrongstart | 5 | 60 | 100.0 | 6.6 (6.9) | 97.1 [86.7–108.8] | 97.1 | 28.8 (36.5) | 9.6 (14.4, 25.5) | 0 | 30.1/30.8/39.1 | 1.31 / 0.13 / 0.00 / 0.16 | 0.48 / 0.01 | 3.0 | 92.1 | 0 / 0 |

### Per step and touch classification (intent:outcome counts from the child model)

| model | age | misses / step | steps with a hint % | steps > 25 s % | tap→wrong % | tap→offPath % | trace→wrong % (misread) | hint steps % by cause pre-touch / 8 s no progress / 2 misses / 2 no-progress | choice steps: no miss % (answer shown before any touch %) | trace outcomes | tap outcomes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| absent | 3 | 0.00 | 0.0 | 0.0 | – | – | – | 0.0 / 0.0 / 0.0 / 0.0 | 0.0 (0.0) |  |  |
| absent | 4 | 0.00 | 0.0 | 0.0 | – | – | – | 0.0 / 0.0 / 0.0 / 0.0 | 0.0 (0.0) |  |  |
| absent | 5 | 0.00 | 0.0 | 0.0 | – | – | – | 0.0 / 0.0 / 0.0 / 0.0 | 0.0 (0.0) |  |  |
| lifter | 3 | 0.28 | 27.5 | 7.2 | 0.00 | 12.0 | 0.00 | 3.1 / 15.7 / 2.8 / 7.2 | 70.5 (3.0) | trace→tracePause 5633, trace→traceDone 1437, trace→nameTap 1 | tapRightStart→nameTap 88, tapWrongStart→nameTap 21, tapRightStart→offPath 12, tapRightStart→tracePause 7, tapWrongStart→offPath 4, tap→nameTap 1 |
| lifter | 4 | 0.19 | 24.4 | 4.2 | 0.00 | 5.8 | 0.00 | 2.9 / 15.8 / 2.0 / 5.0 | 80.3 (2.7) | trace→tracePause 5233, trace→traceDone 1438, trace→nameTap 2 | tapRightStart→nameTap 48, tapWrongStart→nameTap 12, tapRightStart→offPath 4, tap→nameTap 4, tapRightStart→tracePause 1 |
| lifter | 5 | 0.15 | 11.4 | 0.7 | 0.00 | 5.3 | 0.00 | 1.0 / 7.6 / 0.9 / 1.9 | 83.8 (0.8) | trace→tracePause 4994, trace→traceDone 1440, trace→nameTap 11 | tapRightStart→nameTap 56, tapWrongStart→nameTap 9, tap→nameTap 5, tapWrongStart→offPath 3, tapRightStart→offPath 1, tapRightStart→tracePause 1 |
| mm | 3 | 0.28 | 15.1 | 0.3 | 0.00 | 11.5 | 0.00 | 3.1 / 8.4 / 2.8 / 1.2 | 69.6 (2.7) | trace→traceDone 1440, trace→tracePause 337 | tapRightStart→nameTap 88, tapWrongStart→nameTap 23, tapRightStart→offPath 11, tapRightStart→tracePause 9, tapWrongStart→offPath 5, tap→nameTap 3 |
| mm | 4 | 0.17 | 11.3 | 0.4 | 0.00 | 7.0 | 0.00 | 1.8 / 7.2 / 2.0 / 0.5 | 82.0 (1.3) | trace→traceDone 1476, trace→tracePause 505 | tapRightStart→nameTap 53, tapWrongStart→nameTap 8, tap→nameTap 3, tapRightStart→offPath 3, tapRightStart→tracePause 2, tapWrongStart→offPath 2 |
| mm | 5 | 0.15 | 6.6 | 0.1 | 0.00 | 6.6 | 0.00 | 1.0 / 4.1 / 1.2 / 0.4 | 84.5 (1.1) | trace→traceDone 1602, trace→tracePause 605, trace→nameTap 1 | tapRightStart→nameTap 46, tapWrongStart→nameTap 8, tapRightStart→offPath 3, tap→nameTap 2, tapRightStart→tracePause 1, tapWrongStart→offPath 1 |
| slow3mm | 3 | 0.41 | 63.0 | 18.4 | 0.00 | 15.3 | 0.00 | 14.7 / 46.5 / 5.4 / 4.2 | 61.6 (10.3) | trace→traceDone 1435, trace→tracePause 688 | tapRightStart→nameTap 136, tapWrongStart→nameTap 62, tapRightStart→offPath 29, tapRightStart→tracePause 16, tapWrongStart→offPath 10, tap→nameTap 2 |
| slow3mm | 4 | 0.45 | 64.0 | 20.8 | 0.00 | 15.0 | 0.00 | 15.8 / 45.4 / 8.5 / 4.7 | 62.0 (11.4) | trace→traceDone 1429, trace→tracePause 793 | tapRightStart→nameTap 137, tapWrongStart→nameTap 59, tapRightStart→tracePause 27, tapRightStart→offPath 22, tapWrongStart→offPath 18, tap→nameTap 4 |
| slow3mm | 5 | 0.47 | 64.9 | 24.2 | 0.94 | 10.7 | 0.00 | 12.6 / 49.5 / 7.6 / 5.0 | 59.0 (8.5) | trace→traceDone 1428, trace→tracePause 1036 | tapRightStart→nameTap 161, tapWrongStart→nameTap 90, tapRightStart→tracePause 28, tapRightStart→offPath 22, tapWrongStart→offPath 12, tap→nameTap 3 |
| spammer | 3 | 0.28 | 74.5 | 0.0 | 1.64 | 9.0 | 0.00 | 0.0 / 1.2 / 2.4 / 71.6 | 73.3 (0.0) | trace→traceDone 1115, trace→tracePause 208 | spamWrong→nameTap 1937, spamRight→nameTap 1733, spamRight→tracePause 940, spamBed→offTap 805, flickRight→tracePause 487, spamBed→tracePause 362 |
| spammer | 4 | 0.24 | 73.8 | 0.0 | 1.14 | 6.3 | 0.00 | 0.0 / 1.0 / 2.2 / 71.2 | 76.8 (0.0) | trace→traceDone 1061, trace→tracePause 286 | spamWrong→nameTap 2600, spamRight→nameTap 1723, spamBed→offTap 925, spamRight→tracePause 766, flickRight→tracePause 455, flickWrong→offPath 431 |
| spammer | 5 | 0.31 | 70.1 | 0.0 | 1.25 | 3.3 | 0.00 | 0.0 / 0.4 / 4.0 / 68.0 | 71.8 (0.0) | trace→traceDone 1184, trace→tracePause 415 | spamWrong→nameTap 3428, spamRight→nameTap 2202, spamBed→offTap 1236, flickWrong→offPath 609, spamRight→tracePause 419, flickRight→tracePause 410 |
| tapper | 3 | 0.05 | 100.0 | 0.6 | 0.38 | 0.0 | – | 0.0 / 19.2 / 0.3 / 83.1 | 94.7 (0.0) |  | tap→offTap 4921, tap→tracePause 4320, tap→soft 4296, tap→nameTap 2029, tap→traceDone 1440, tap→none 407 |
| tapper | 4 | 0.05 | 100.0 | 0.7 | 0.38 | 0.0 | – | 0.0 / 14.5 / 0.2 / 88.1 | 94.8 (0.0) |  | tap→offTap 5019, tap→soft 4562, tap→tracePause 4260, tap→nameTap 2235, tap→traceDone 1440, tap→none 421 |
| tapper | 5 | 0.07 | 100.0 | 8.6 | 0.48 | 0.0 | – | 0.0 / 13.0 / 0.6 / 97.2 | 92.1 (0.0) |  | tap→offTap 7618, tap→soft 5041, tap→tracePause 4123, tap→nameTap 3321, tap→traceDone 1440, tap→none 444 |
| typical | 3 | 0.28 | 15.2 | 0.1 | 0.00 | 0.0 | 0.00 | 2.4 / 8.7 / 3.2 / 1.1 | 70.0 (2.1) | trace→traceDone 1440, trace→tracePause 315 | tapRightStart→nameTap 120, tapWrongStart→nameTap 23 |
| typical | 4 | 0.17 | 11.6 | 0.3 | 0.00 | 0.0 | 0.00 | 2.3 / 7.2 / 1.5 / 0.8 | 81.2 (1.8) | trace→traceDone 1485, trace→tracePause 487, trace→nameTap 1 | tapRightStart→nameTap 72, tapWrongStart→nameTap 9, tap→nameTap 3 |
| typical | 5 | 0.15 | 6.4 | 0.0 | 0.00 | 0.0 | 0.00 | 0.9 / 3.6 / 1.3 / 0.6 | 84.3 (0.9) | trace→traceDone 1600, trace→tracePause 585 | tapRightStart→nameTap 57, tapWrongStart→nameTap 10, tap→nameTap 5 |
| wobblymm | 3 | 0.29 | 17.6 | 1.0 | 0.69 | 10.4 | 0.00 | 2.2 / 8.6 / 3.3 / 3.9 | 70.1 (2.2) | trace→traceDone 1440, trace→tracePause 694 | tapRightStart→nameTap 96, tapWrongStart→nameTap 20, tapRightStart→offPath 10, tapRightStart→tracePause 8, tapWrongStart→offPath 5, tap→nameTap 4 |
| wobblymm | 4 | 0.18 | 12.8 | 0.6 | 0.00 | 5.5 | 0.00 | 3.1 / 7.2 / 1.4 / 1.2 | 81.2 (2.6) | trace→traceDone 1456, trace→tracePause 738 | tapRightStart→nameTap 50, tapWrongStart→nameTap 14, tapRightStart→tracePause 3, tapRightStart→offPath 2, tap→nameTap 2, tapWrongStart→offPath 2 |
| wobblymm | 5 | 0.12 | 6.3 | 0.0 | 0.00 | 4.8 | 0.00 | 0.7 / 4.2 / 0.9 / 0.5 | 86.4 (0.7) | trace→traceDone 1516, trace→tracePause 1078, trace→soft 1 | tapRightStart→nameTap 52, tapWrongStart→nameTap 4, tap→nameTap 4, tapRightStart→offPath 3 |
| wrongstart | 3 | 0.61 | 28.4 | 1.9 | 0.00 | 0.0 | 0.00 | 3.0 / 10.2 / 15.1 / 1.0 | 49.8 (2.7) | trace→traceDone 1440, trace→tracePause 335 | tapRightStart→nameTap 114, tapWrongStart→nameTap 71, tapRightStart→tracePause 5, tap→nameTap 4 |
| wrongstart | 4 | 0.60 | 26.9 | 0.9 | 0.00 | 0.0 | 0.00 | 2.8 / 7.3 / 16.5 / 0.7 | 51.1 (2.4) | trace→traceDone 1441, trace→tracePause 502 | tapRightStart→nameTap 44, tapWrongStart→nameTap 42, tap→nameTap 3, tapRightStart→tracePause 2 |
| wrongstart | 5 | 0.66 | 23.4 | 0.1 | 0.00 | 0.0 | 0.00 | 0.8 / 4.7 / 17.4 / 0.6 | 46.2 (0.7) | trace→traceDone 1454, trace→tracePause 551 | tapRightStart→nameTap 60, tapWrongStart→nameTap 33, tap→nameTap 5, tapRightStart→tracePause 1 |

| model | age | topic | chapters | chapter s mean | p90 | round s | step s (max) | magic % |
|---|---|---|---|---|---|---|---|---|
| lifter | 3 | animals | 60 | 118.3 | 132.2 | 36.2 | 13.5 (29.5) | 0.0 |
| lifter | 3 | colors | 60 | 117.4 | 133.4 | 35.8 | 13.6 (30.4) | 0.6 |
| lifter | 3 | shapes | 60 | 144.3 | 167.0 | 44.9 | 18.0 (41.4) | 5.3 |
| lifter | 3 | size | 60 | 134.9 | 155.6 | 41.7 | 16.4 (34.4) | 3.3 |
| lifter | 4 | animals | 60 | 112.7 | 131.1 | 34.3 | 12.4 (32.1) | 0.8 |
| lifter | 4 | colors | 60 | 111.4 | 129.3 | 33.8 | 12.5 (31.3) | 1.1 |
| lifter | 4 | count | 60 | 122.4 | 140.6 | 37.5 | 13.5 (40.0) | 0.6 |
| lifter | 4 | shapes | 60 | 127.7 | 143.2 | 39.2 | 15.1 (34.8) | 3.1 |
| lifter | 5 | animals | 60 | 99.6 | 110.5 | 30.0 | 10.3 (26.9) | 0.0 |
| lifter | 5 | count | 60 | 108.0 | 124.1 | 32.7 | 10.5 (28.7) | 0.3 |
| lifter | 5 | letters | 60 | 104.8 | 118.0 | 31.6 | 11.6 (32.8) | 0.3 |
| lifter | 5 | shapes | 60 | 100.8 | 111.6 | 30.4 | 10.6 (29.3) | 0.3 |
| mm | 3 | animals | 60 | 97.6 | 112.2 | 29.3 | 10.0 (26.1) | 0.3 |
| mm | 3 | colors | 60 | 97.3 | 109.5 | 29.1 | 10.2 (22.7) | 0.3 |
| mm | 3 | shapes | 60 | 111.7 | 128.3 | 34.0 | 12.5 (25.5) | 0.0 |
| mm | 3 | size | 60 | 103.7 | 117.8 | 31.4 | 11.2 (32.9) | 0.3 |
| mm | 4 | animals | 60 | 92.5 | 110.1 | 26.7 | 8.7 (23.5) | 0.3 |
| mm | 4 | colors | 60 | 93.2 | 105.9 | 26.1 | 8.6 (24.9) | 0.0 |
| mm | 4 | count | 60 | 99.4 | 111.7 | 29.8 | 9.6 (30.1) | 0.3 |
| mm | 4 | shapes | 60 | 95.0 | 104.4 | 28.4 | 9.7 (28.6) | 0.3 |
| mm | 5 | animals | 60 | 94.7 | 105.4 | 23.9 | 7.2 (20.9) | 0.2 |
| mm | 5 | count | 60 | 92.7 | 101.4 | 27.3 | 7.7 (22.6) | 0.0 |
| mm | 5 | letters | 60 | 93.5 | 104.8 | 25.4 | 8.5 (20.4) | 0.5 |
| mm | 5 | shapes | 60 | 94.4 | 104.8 | 24.2 | 7.5 (28.1) | 0.0 |
| slow3mm | 3 | animals | 60 | 145.2 | 173.4 | 44.4 | 17.6 (52.6) | 8.1 |
| slow3mm | 3 | colors | 60 | 146.8 | 171.8 | 44.9 | 18.1 (49.4) | 10.6 |
| slow3mm | 3 | shapes | 60 | 165.6 | 191.5 | 51.3 | 21.2 (49.6) | 15.0 |
| slow3mm | 3 | size | 60 | 153.5 | 175.8 | 47.3 | 19.2 (46.9) | 10.6 |
| slow3mm | 4 | animals | 60 | 146.8 | 173.0 | 45.0 | 17.8 (58.8) | 11.1 |
| slow3mm | 4 | colors | 60 | 148.5 | 173.3 | 45.7 | 18.4 (46.3) | 12.2 |
| slow3mm | 4 | count | 60 | 161.9 | 177.7 | 50.0 | 19.7 (41.2) | 15.3 |
| slow3mm | 4 | shapes | 60 | 158.2 | 183.4 | 48.8 | 19.9 (48.6) | 12.5 |
| slow3mm | 5 | animals | 60 | 149.2 | 171.0 | 45.8 | 18.2 (48.6) | 11.4 |
| slow3mm | 5 | count | 60 | 158.7 | 187.3 | 48.9 | 18.6 (60.4) | 11.1 |
| slow3mm | 5 | letters | 60 | 171.4 | 198.9 | 53.2 | 22.4 (49.6) | 23.9 |
| slow3mm | 5 | shapes | 60 | 152.4 | 177.7 | 46.9 | 18.8 (53.8) | 12.2 |
| spammer | 3 | animals | 60 | 100.1 | 107.8 | 30.0 | 10.4 (20.9) | 56.1 |
| spammer | 3 | colors | 60 | 98.7 | 108.1 | 29.7 | 10.5 (20.3) | 48.3 |
| spammer | 3 | shapes | 60 | 111.0 | 124.6 | 33.7 | 12.4 (22.1) | 51.1 |
| spammer | 3 | size | 60 | 108.9 | 119.8 | 33.0 | 12.0 (24.6) | 49.4 |
| spammer | 4 | animals | 60 | 98.6 | 108.3 | 29.6 | 10.1 (20.4) | 50.8 |
| spammer | 4 | colors | 60 | 95.7 | 103.9 | 28.6 | 9.9 (18.7) | 48.6 |
| spammer | 4 | count | 60 | 104.6 | 113.4 | 31.6 | 10.5 (19.2) | 63.3 |
| spammer | 4 | shapes | 60 | 104.0 | 113.7 | 31.4 | 11.1 (22.2) | 48.3 |
| spammer | 5 | animals | 60 | 97.6 | 106.4 | 29.2 | 9.9 (20.7) | 31.1 |
| spammer | 5 | count | 60 | 105.8 | 116.0 | 32.0 | 10.1 (22.0) | 29.4 |
| spammer | 5 | letters | 60 | 106.9 | 118.4 | 32.4 | 12.0 (23.8) | 46.9 |
| spammer | 5 | shapes | 60 | 102.4 | 114.5 | 30.7 | 10.7 (24.8) | 26.5 |
| tapper | 3 | animals | 60 | 139.6 | 148.5 | 43.3 | 17.0 (25.3) | 100.0 |
| tapper | 3 | colors | 60 | 137.5 | 145.2 | 42.5 | 16.9 (24.8) | 100.0 |
| tapper | 3 | shapes | 60 | 139.9 | 149.1 | 43.4 | 17.2 (28.6) | 100.0 |
| tapper | 3 | size | 60 | 139.2 | 148.6 | 43.1 | 17.1 (27.5) | 100.0 |
| tapper | 4 | animals | 60 | 140.7 | 147.1 | 43.6 | 17.1 (24.2) | 100.0 |
| tapper | 4 | colors | 60 | 138.6 | 147.6 | 42.9 | 17.1 (29.4) | 100.0 |
| tapper | 4 | count | 60 | 137.3 | 144.3 | 42.5 | 15.9 (23.3) | 100.0 |
| tapper | 4 | shapes | 60 | 140.3 | 151.2 | 43.5 | 17.2 (28.7) | 100.0 |
| tapper | 5 | animals | 60 | 162.0 | 170.5 | 50.7 | 20.6 (32.8) | 100.0 |
| tapper | 5 | count | 60 | 165.2 | 174.1 | 51.7 | 20.0 (31.0) | 100.0 |
| tapper | 5 | letters | 60 | 153.6 | 161.1 | 47.9 | 19.7 (29.7) | 100.0 |
| tapper | 5 | shapes | 60 | 163.7 | 176.2 | 51.3 | 21.0 (36.9) | 100.0 |
| typical | 3 | animals | 60 | 97.7 | 107.6 | 29.3 | 10.0 (27.9) | 0.3 |
| typical | 3 | colors | 60 | 97.4 | 109.7 | 29.1 | 10.2 (24.0) | 0.3 |
| typical | 3 | shapes | 60 | 109.3 | 123.4 | 33.2 | 12.1 (24.7) | 0.0 |
| typical | 3 | size | 60 | 104.1 | 116.2 | 31.4 | 11.3 (24.4) | 0.0 |
| typical | 4 | animals | 60 | 94.4 | 110.2 | 26.5 | 8.5 (19.6) | 0.0 |
| typical | 4 | colors | 60 | 94.1 | 107.3 | 26.3 | 8.8 (24.9) | 0.0 |
| typical | 4 | count | 60 | 99.3 | 112.2 | 29.9 | 9.6 (30.1) | 0.6 |
| typical | 4 | shapes | 60 | 94.5 | 104.3 | 28.2 | 9.5 (31.7) | 0.6 |
| typical | 5 | animals | 60 | 95.7 | 105.5 | 23.5 | 7.1 (20.7) | 0.2 |
| typical | 5 | count | 60 | 92.3 | 102.0 | 27.1 | 7.7 (22.6) | 0.0 |
| typical | 5 | letters | 60 | 91.3 | 103.7 | 25.9 | 8.7 (24.4) | 0.5 |
| typical | 5 | shapes | 60 | 94.5 | 104.5 | 24.1 | 7.4 (22.6) | 0.0 |
| wobblymm | 3 | animals | 60 | 100.9 | 114.3 | 30.4 | 10.6 (27.1) | 0.0 |
| wobblymm | 3 | colors | 60 | 102.5 | 120.2 | 30.9 | 11.1 (26.1) | 0.6 |
| wobblymm | 3 | shapes | 60 | 116.2 | 130.3 | 35.5 | 13.3 (33.7) | 1.7 |
| wobblymm | 3 | size | 60 | 109.8 | 120.3 | 33.3 | 12.2 (30.8) | 0.6 |
| wobblymm | 4 | animals | 60 | 93.0 | 103.9 | 27.5 | 9.1 (23.7) | 0.3 |
| wobblymm | 4 | colors | 60 | 95.8 | 110.4 | 27.5 | 9.4 (26.8) | 0.0 |
| wobblymm | 4 | count | 60 | 104.2 | 117.0 | 31.5 | 10.4 (32.9) | 0.6 |
| wobblymm | 4 | shapes | 60 | 97.3 | 110.6 | 29.2 | 10.1 (32.8) | 0.6 |
| wobblymm | 5 | animals | 60 | 93.8 | 105.6 | 24.7 | 7.6 (17.6) | 0.0 |
| wobblymm | 5 | count | 60 | 94.6 | 106.3 | 28.2 | 8.2 (22.9) | 0.3 |
| wobblymm | 5 | letters | 60 | 94.2 | 107.5 | 27.2 | 9.4 (20.8) | 0.0 |
| wobblymm | 5 | shapes | 60 | 89.9 | 101.9 | 25.6 | 8.2 (24.9) | 0.3 |
| wrongstart | 3 | animals | 60 | 106.9 | 122.1 | 32.3 | 11.5 (35.1) | 3.1 |
| wrongstart | 3 | colors | 60 | 104.9 | 119.6 | 31.7 | 11.5 (26.8) | 3.3 |
| wrongstart | 3 | shapes | 60 | 120.0 | 133.6 | 36.8 | 13.9 (35.9) | 3.9 |
| wrongstart | 3 | size | 60 | 113.9 | 129.4 | 34.7 | 12.9 (29.2) | 3.6 |
| wrongstart | 4 | animals | 60 | 101.6 | 114.2 | 30.6 | 10.6 (31.2) | 2.5 |
| wrongstart | 4 | colors | 60 | 99.4 | 115.6 | 29.7 | 10.5 (31.8) | 2.8 |
| wrongstart | 4 | count | 60 | 109.3 | 122.5 | 33.2 | 11.3 (32.9) | 1.9 |
| wrongstart | 4 | shapes | 60 | 102.2 | 114.5 | 30.8 | 10.9 (23.3) | 1.7 |
| wrongstart | 5 | animals | 60 | 93.7 | 106.5 | 27.6 | 9.1 (21.7) | 3.3 |
| wrongstart | 5 | count | 60 | 100.5 | 109.1 | 30.2 | 9.2 (20.4) | 3.1 |
| wrongstart | 5 | letters | 60 | 98.6 | 112.4 | 29.4 | 10.5 (25.5) | 2.5 |
| wrongstart | 5 | shapes | 60 | 95.8 | 108.5 | 28.1 | 9.4 (23.8) | 3.0 |
