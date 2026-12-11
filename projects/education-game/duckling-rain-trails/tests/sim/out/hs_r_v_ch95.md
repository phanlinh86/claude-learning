# hs_playtest r_v_ch95 — 240 sessions (0 failed), config {"chapterTimeLimit":95} (17 s)

| model | age | n | done % | session min (p90) | chapter s mean [p10–p90] | cut % | round s (p90) | step s mean (p90, max) | steps > 40 s | stars 3/2/1 % | wrong / nameTap / offTap / offPath per round | hints / idle per round | magic-rain steps % | talk right % | NaN / stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| voice | 3 | 60 | 100.0 | 7.9 (8.3) | 116.2 [104.2–130.1] | 77.5 | 33.0 (39.2) | 12.0 (15.9, 31.8) | 0 | 58.8/32.8/8.4 | 0.51 / 0.12 / 0.00 / 0.18 | 0.81 / 0.02 | 0.1 | 72.5 | 0 / 0 |
| voice | 4 | 60 | 100.0 | 8.0 (8.5) | 117.8 [103.2–130.9] | 41.7 | 30.1 (35.9) | 10.3 (13.6, 31.5) | 0 | 71.4/24.0/4.7 | 0.34 / 0.07 / 0.00 / 0.22 | 0.57 / 0.01 | 0.2 | 90.8 | 0 / 0 |
| voiceslow | 3 | 60 | 100.0 | 10.1 (10.8) | 150.3 [128.6–174.7] | 100.0 | 46.1 (59.1) | 18.6 (28.4, 49.9) | 3 | 57.1/27.8/15.1 | 0.64 / 0.16 / 0.00 / 0.45 | 2.50 / 0.28 | 8.5 | 55.8 | 0 / 0 |
| voiceslow | 4 | 60 | 100.0 | 10.1 (10.8) | 149.5 [127.2–174.1] | 100.0 | 45.9 (59.2) | 18.2 (28.8, 60.9) | 8 | 53.5/31.3/15.3 | 0.68 / 0.17 / 0.00 / 0.42 | 2.46 / 0.28 | 8.8 | 55.0 | 0 / 0 |

### Per step and touch classification (intent:outcome counts from the child model)

| model | age | misses / step | steps with a hint % | steps > 25 s % | tap→wrong % | tap→offPath % | trace→wrong % (misread) | hint steps % by cause pre-touch / 8 s no progress / 2 misses / 2 no-progress | choice steps: no miss % (answer shown before any touch %) | trace outcomes | tap outcomes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| voice | 3 | 0.26 | 37.5 | 0.4 | 0.00 | 12.6 | 0.00 | 7.7 / 29.7 / 0.8 / 0.7 | 72.6 (6.9) | trace→traceDone 1548, trace→tracePause 373 | tapRightStart→nameTap 67, tapWrongStart→nameTap 20, tapRightStart→offPath 10, tapRightStart→tracePause 6, tap→nameTap 4, tapWrongStart→offPath 4 |
| voice | 4 | 0.17 | 26.7 | 0.2 | 0.00 | 4.9 | 0.00 | 7.4 / 19.3 / 0.2 / 0.3 | 81.9 (6.7) | trace→traceDone 1718, trace→tracePause 544 | tapRightStart→nameTap 42, tapWrongStart→nameTap 12, tapRightStart→offPath 3, tap→nameTap 3, tapRightStart→tracePause 1 |
| voiceslow | 3 | 0.32 | 88.9 | 16.7 | 0.70 | 14.1 | 0.00 | 69.4 / 32.1 / 5.6 / 3.9 | 70.8 (52.6) | trace→traceDone 1435, trace→tracePause 675 | tapRightStart→nameTap 88, tapWrongStart→nameTap 26, tapRightStart→offPath 13, tapWrongStart→offPath 7, tapRightStart→tracePause 6, tapWrongStart→wrong 1 |
| voiceslow | 4 | 0.34 | 88.3 | 16.9 | 0.00 | 15.2 | 0.00 | 68.7 / 32.8 / 5.6 / 2.1 | 68.6 (50.3) | trace→traceDone 1435, trace→tracePause 768 | tapRightStart→nameTap 88, tapWrongStart→nameTap 31, tapRightStart→offPath 17, tapWrongStart→offPath 6, tapRightStart→tracePause 6, tap→nameTap 3 |

| model | age | topic | chapters | chapter s mean | p90 | round s | step s (max) | magic % |
|---|---|---|---|---|---|---|---|---|
| voice | 3 | animals | 60 | 116.2 | 130.8 | 31.8 | 11.3 (24.7) | 0.2 |
| voice | 3 | colors | 60 | 117.9 | 131.3 | 31.4 | 11.4 (28.0) | 0.0 |
| voice | 3 | shapes | 60 | 116.9 | 127.7 | 35.5 | 13.3 (28.8) | 0.0 |
| voice | 3 | size | 60 | 113.7 | 129.2 | 33.5 | 12.3 (31.8) | 0.3 |
| voice | 4 | animals | 60 | 119.6 | 129.4 | 29.3 | 9.9 (31.5) | 0.2 |
| voice | 4 | colors | 60 | 121.1 | 131.4 | 28.6 | 9.9 (23.8) | 0.2 |
| voice | 4 | count | 60 | 113.9 | 131.9 | 32.3 | 10.8 (26.8) | 0.0 |
| voice | 4 | shapes | 60 | 116.8 | 131.6 | 30.5 | 10.7 (26.4) | 0.2 |
| voiceslow | 3 | animals | 60 | 145.9 | 175.6 | 44.7 | 17.7 (44.1) | 8.6 |
| voiceslow | 3 | colors | 60 | 142.9 | 163.0 | 43.7 | 17.5 (37.4) | 5.6 |
| voiceslow | 3 | shapes | 60 | 161.5 | 187.0 | 49.9 | 20.5 (41.6) | 11.9 |
| voiceslow | 3 | size | 60 | 150.7 | 169.8 | 46.3 | 18.7 (49.9) | 8.1 |
| voiceslow | 4 | animals | 60 | 143.6 | 164.0 | 43.9 | 17.3 (48.7) | 6.1 |
| voiceslow | 4 | colors | 60 | 141.1 | 168.1 | 43.1 | 17.2 (60.9) | 6.7 |
| voiceslow | 4 | count | 60 | 158.8 | 179.7 | 48.9 | 19.1 (41.6) | 11.4 |
| voiceslow | 4 | shapes | 60 | 154.8 | 179.6 | 47.7 | 19.3 (43.7) | 11.1 |
