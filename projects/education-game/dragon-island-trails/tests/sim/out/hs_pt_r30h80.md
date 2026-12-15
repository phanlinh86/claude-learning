# hs_playtest pt_r30h80 — 300 sessions (0 failed), config {"flyUp":0.9,"flySide":0.5,"takeoffOnSlide":true,"flyVMax":1000,"homeV":700,"homeTime":0.55,"homeTimeMax":1.1,"loopClimb":0.25,"bonLoopTime":0.9,"loopDescend":0.28,"loopTail":0.1,"chapterHardLimit":80} patch tests/sim/patches/recommended.json (53 s)

| model | age | n | done % | session min (p90) | chapter s mean [p10–p90] | cut % | round s (p90) | step s mean (p90, max) | steps > 40 s | stars 3/2/1 % | wrong / nameTap / offTap / offPath per round | hints / idle per round | magic-rain steps % | talk right % | NaN / stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| lifter | 3 | 30 | 100.0 | 7.2 (7.8) | 106.1 [88.8–123.1] | 100.0 | 38.9 (49.2) | 15.0 (22.8, 41.4) | 1 | 59.3/32.0/8.8 | 0.49 / 0.15 / 0.00 / 0.74 | 0.59 / 0.06 | 3.2 | 79.2 | 0 / 0 |
| lifter | 4 | 30 | 100.0 | 7.3 (7.9) | 108.0 [91.0–124.0] | 100.0 | 35.8 (46.5) | 13.1 (20.3, 34.8) | 0 | 70.2/23.4/6.4 | 0.36 / 0.07 / 0.00 / 0.65 | 0.53 / 0.05 | 1.1 | 88.3 | 0 / 0 |
| slow3 | 3 | 30 | 100.0 | 7.5 (8.1) | 110.6 [92.2–131.2] | 100.0 | 46.0 (60.8) | 18.5 (29.9, 51.2) | 5 | 52.7/33.7/13.6 | 0.67 / 0.47 / 0.00 / 0.54 | 1.67 / 0.31 | 10.3 | 59.2 | 0 / 0 |
| slow3 | 4 | 30 | 100.0 | 7.4 (8.2) | 109.4 [93.0–130.4] | 100.0 | 46.2 (59.3) | 18.4 (28.9, 43.9) | 4 | 46.5/33.5/20.1 | 0.82 / 0.40 / 0.00 / 0.60 | 1.64 / 0.30 | 9.3 | 58.3 | 0 / 0 |
| tapper | 3 | 30 | 100.0 | 6.5 (7.0) | 95.6 [90.2–100.2] | 100.0 | 42.6 (46.2) | 16.8 (19.8, 25.7) | 0 | 100.0/0.0/0.0 | 0.00 / 2.81 / 6.81 / 0.00 | 2.06 / 0.00 | 100.0 | 77.5 | 0 / 0 |
| tapper | 4 | 30 | 100.0 | 6.4 (6.5) | 94.3 [88.0–100.4] | 100.0 | 42.5 (47.8) | 16.5 (19.9, 27.7) | 0 | 100.0/0.0/0.0 | 0.00 / 3.25 / 6.85 / 0.00 | 2.08 / 0.00 | 100.0 | 80.0 | 0 / 0 |
| typical | 3 | 30 | 100.0 | 6.8 (7.2) | 100.4 [89.5–112.2] | 100.0 | 30.5 (36.9) | 10.7 (15.5, 27.9) | 0 | 56.6/33.9/9.5 | 0.53 / 0.20 / 0.00 / 0.24 | 0.28 / 0.04 | 0.0 | 78.3 | 0 / 0 |
| typical | 4 | 30 | 100.0 | 6.5 (6.9) | 95.5 [85.0–106.7] | 93.3 | 27.9 (34.8) | 9.1 (13.4, 24.9) | 0 | 73.6/21.5/4.9 | 0.32 / 0.12 / 0.00 / 0.27 | 0.27 / 0.05 | 0.1 | 91.7 | 0 / 0 |
| wobbly | 3 | 30 | 100.0 | 7.0 (7.5) | 103.4 [91.4–116.1] | 100.0 | 31.8 (39.2) | 11.4 (16.3, 30.0) | 0 | 60.6/26.9/12.5 | 0.55 / 0.20 / 0.00 / 0.35 | 0.38 / 0.03 | 0.3 | 80.8 | 0 / 0 |
| wobbly | 4 | 30 | 100.0 | 6.5 (6.8) | 96.0 [85.1–108.0] | 97.5 | 28.7 (35.0) | 9.5 (13.8, 28.3) | 0 | 72.1/23.5/4.4 | 0.34 / 0.07 / 0.00 / 0.30 | 0.23 / 0.04 | 0.3 | 90.8 | 0 / 0 |

### Per step and touch classification (intent:outcome counts from the child model)

| model | age | misses / step | steps with a hint % | steps > 25 s % | tap→wrong % | tap→offPath % | trace→wrong % (misread) | hint steps % by cause pre-touch / 8 s no progress / 2 misses / 2 no-progress | choice steps: no miss % (answer shown before any touch %) | trace outcomes | tap outcomes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| lifter | 3 | 0.25 | 24.1 | 8.1 | 0.00 | 9.6 | 0.00 | 4.9 / 11.8 / 2.5 / 6.7 | 72.4 (4.6) | trace→tracePause 2150, trace→traceDone 593, trace→nameTap 1 | tapRightStart→nameTap 37, tapWrongStart→nameTap 6, tapRightStart→tracePause 4, tapRightStart→offPath 4, tapWrongStart→offPath 1 |
| lifter | 4 | 0.18 | 23.9 | 4.3 | 0.00 | 4.0 | 0.00 | 4.7 / 13.2 / 1.8 / 4.6 | 80.1 (4.3) | trace→tracePause 2342, trace→traceDone 654 | tapRightStart→nameTap 20, tapWrongStart→nameTap 3, tapWrongStart→offPath 1, tapRightStart→tracePause 1 |
| slow3 | 3 | 0.34 | 60.1 | 17.8 | 0.00 | 0.0 | 0.00 | 12.6 / 48.3 / 3.1 / 3.5 | 64.4 (8.6) | trace→traceDone 513, trace→tracePause 270 | tapRightStart→nameTap 85, tapWrongStart→nameTap 36, tapRightStart→tracePause 4 |
| slow3 | 4 | 0.41 | 60.0 | 17.5 | 0.00 | 0.0 | 0.00 | 13.6 / 45.3 / 5.1 / 3.7 | 59.5 (9.3) | trace→traceDone 505, trace→tracePause 250 | tapRightStart→nameTap 65, tapWrongStart→nameTap 36, tapRightStart→tracePause 4 |
| tapper | 3 | 0.00 | 100.0 | 0.2 | 0.00 | 0.0 | – | 0.0 / 20.4 / 0.0 / 82.1 | 100.0 (0.0) |  | tap→offTap 1654, tap→tracePause 1458, tap→soft 1429, tap→nameTap 684, tap→traceDone 486, tap→none 150 |
| tapper | 4 | 0.00 | 100.0 | 0.2 | 0.00 | 0.0 | – | 0.0 / 14.6 / 0.0 / 88.1 | 100.0 (0.0) |  | tap→offTap 1644, tap→soft 1490, tap→tracePause 1410, tap→nameTap 780, tap→traceDone 480, tap→none 145 |
| typical | 3 | 0.27 | 13.6 | 0.1 | 0.00 | 0.0 | 0.00 | 4.8 / 4.6 / 3.4 / 1.1 | 72.1 (4.5) | trace→traceDone 714, trace→tracePause 152 | tapRightStart→nameTap 54, tapWrongStart→nameTap 15, tap→nameTap 1 |
| typical | 4 | 0.16 | 12.6 | 0.0 | 0.00 | 0.0 | 0.00 | 5.4 / 5.6 / 1.2 / 1.0 | 82.5 (4.5) | trace→traceDone 736, trace→tracePause 243 | tapRightStart→nameTap 36, tapWrongStart→nameTap 6, tap→nameTap 3 |
| wobbly | 3 | 0.27 | 18.1 | 0.6 | 0.00 | 0.0 | 0.00 | 4.5 / 6.8 / 4.1 / 2.8 | 72.7 (4.8) | trace→traceDone 706, trace→tracePause 283 | tapRightStart→nameTap 53, tapWrongStart→nameTap 18 |
| wobbly | 4 | 0.17 | 10.9 | 0.1 | 0.00 | 0.0 | 0.00 | 4.7 / 4.4 / 1.1 / 0.8 | 81.6 (3.6) | trace→traceDone 724, trace→tracePause 348 | tapRightStart→nameTap 22, tapWrongStart→nameTap 5 |

| model | age | topic | chapters | chapter s mean | p90 | round s | step s (max) | magic % |
|---|---|---|---|---|---|---|---|---|
| lifter | 3 | animals | 30 | 107.4 | 121.2 | 36.2 | 13.4 (32.9) | 0.6 |
| lifter | 3 | colors | 30 | 106.7 | 122.2 | 35.0 | 13.1 (30.4) | 0.6 |
| lifter | 3 | shapes | 30 | 104.8 | 128.7 | 46.1 | 18.5 (41.4) | 8.9 |
| lifter | 3 | size | 30 | 105.3 | 124.0 | 40.4 | 15.7 (33.7) | 4.2 |
| lifter | 4 | animals | 30 | 107.0 | 120.8 | 33.6 | 12.1 (32.8) | 1.7 |
| lifter | 4 | colors | 30 | 107.0 | 124.0 | 33.8 | 12.5 (30.8) | 0.6 |
| lifter | 4 | count | 30 | 112.1 | 125.7 | 37.0 | 12.9 (29.1) | 0.0 |
| lifter | 4 | shapes | 30 | 105.9 | 126.7 | 39.5 | 15.2 (34.8) | 2.1 |
| slow3 | 3 | animals | 30 | 110.9 | 136.4 | 43.7 | 17.2 (51.2) | 7.4 |
| slow3 | 3 | colors | 30 | 109.8 | 133.6 | 44.7 | 18.0 (49.3) | 13.6 |
| slow3 | 3 | shapes | 30 | 114.0 | 135.7 | 49.4 | 20.2 (39.6) | 10.5 |
| slow3 | 3 | size | 30 | 107.6 | 123.0 | 46.5 | 18.7 (41.1) | 9.7 |
| slow3 | 4 | animals | 30 | 111.6 | 134.3 | 46.1 | 18.3 (41.9) | 10.0 |
| slow3 | 4 | colors | 30 | 105.2 | 140.2 | 44.0 | 17.6 (39.6) | 8.6 |
| slow3 | 4 | count | 30 | 113.3 | 143.1 | 47.7 | 18.6 (43.9) | 10.9 |
| slow3 | 4 | shapes | 30 | 107.3 | 127.3 | 47.0 | 19.0 (37.6) | 7.4 |
| tapper | 3 | animals | 30 | 97.2 | 106.4 | 43.1 | 16.9 (25.7) | 100.0 |
| tapper | 3 | colors | 30 | 93.6 | 99.0 | 42.1 | 16.7 (24.7) | 100.0 |
| tapper | 3 | shapes | 30 | 95.2 | 100.1 | 42.2 | 16.6 (24.1) | 100.0 |
| tapper | 3 | size | 30 | 96.3 | 103.8 | 42.8 | 16.9 (24.1) | 100.0 |
| tapper | 4 | animals | 30 | 95.1 | 100.4 | 42.8 | 16.7 (27.7) | 100.0 |
| tapper | 4 | colors | 30 | 94.3 | 100.7 | 42.4 | 16.8 (22.9) | 100.0 |
| tapper | 4 | count | 30 | 92.8 | 98.8 | 41.8 | 15.8 (22.7) | 100.0 |
| tapper | 4 | shapes | 30 | 95.1 | 102.7 | 42.7 | 16.8 (24.5) | 100.0 |
| typical | 3 | animals | 30 | 98.1 | 106.8 | 29.8 | 10.3 (27.9) | 0.0 |
| typical | 3 | colors | 30 | 96.7 | 111.4 | 28.9 | 10.1 (22.3) | 0.0 |
| typical | 3 | shapes | 30 | 105.4 | 116.0 | 32.5 | 11.8 (21.8) | 0.0 |
| typical | 3 | size | 30 | 101.5 | 116.1 | 30.6 | 10.8 (22.4) | 0.0 |
| typical | 4 | animals | 30 | 91.7 | 104.8 | 26.1 | 8.3 (18.8) | 0.0 |
| typical | 4 | colors | 30 | 92.2 | 106.7 | 26.3 | 8.7 (20.3) | 0.0 |
| typical | 4 | count | 30 | 102.2 | 111.7 | 30.8 | 9.7 (22.0) | 0.0 |
| typical | 4 | shapes | 30 | 96.1 | 104.7 | 28.7 | 9.8 (24.9) | 0.6 |
| wobbly | 3 | animals | 30 | 100.6 | 110.1 | 30.3 | 10.5 (23.0) | 0.0 |
| wobbly | 3 | colors | 30 | 100.7 | 116.1 | 30.7 | 11.0 (22.9) | 0.0 |
| wobbly | 3 | shapes | 30 | 106.7 | 123.0 | 34.1 | 12.5 (30.0) | 0.6 |
| wobbly | 3 | size | 30 | 105.5 | 119.9 | 32.3 | 11.6 (26.1) | 0.6 |
| wobbly | 4 | animals | 30 | 95.2 | 106.3 | 27.9 | 9.2 (19.9) | 0.0 |
| wobbly | 4 | colors | 30 | 90.9 | 105.3 | 26.8 | 9.0 (22.8) | 1.1 |
| wobbly | 4 | count | 30 | 100.9 | 108.8 | 30.8 | 9.7 (28.3) | 0.0 |
| wobbly | 4 | shapes | 30 | 97.2 | 109.7 | 29.2 | 10.0 (22.2) | 0.0 |
