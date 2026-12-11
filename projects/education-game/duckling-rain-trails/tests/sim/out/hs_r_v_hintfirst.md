# hs_playtest r_v_hintfirst — 648 sessions (0 failed), config {"traceHintFirst":12,"hintResetOnWrong":true} patch tests/sim/patches/hint_first.json (66 s)

| model | age | n | done % | session min (p90) | chapter s mean [p10–p90] | cut % | round s (p90) | step s mean (p90, max) | steps > 40 s | stars 3/2/1 % | wrong / nameTap / offTap / offPath per round | hints / idle per round | magic-rain steps % | talk right % | NaN / stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| voice | 3 | 72 | 100.0 | 7.5 (8.1) | 111.0 [97.1–126.3] | 100.0 | 33.7 (41.0) | 12.4 (17.2, 31.2) | 0 | 57.5/31.6/10.9 | 0.55 / 0.13 / 0.00 / 0.24 | 0.46 / 0.08 | 0.6 | 75.3 | 0 / 0 |
| voice | 4 | 72 | 100.0 | 6.9 (7.3) | 101.5 [90.8–113.9] | 100.0 | 30.5 (37.0) | 10.5 (14.9, 30.4) | 0 | 70.5/24.5/5.0 | 0.35 / 0.08 / 0.00 / 0.25 | 0.30 / 0.08 | 0.2 | 87.2 | 0 / 0 |
| voice | 5 | 72 | 100.0 | 6.4 (6.7) | 93.9 [85.3–104.7] | 99.3 | 28.0 (33.7) | 9.1 (12.3, 29.2) | 0 | 76.7/19.2/4.2 | 0.28 / 0.10 / 0.00 / 0.12 | 0.15 / 0.03 | 0.4 | 88.5 | 0 / 0 |
| voiceslow | 3 | 72 | 100.0 | 10.9 (11.8) | 161.7 [138.3–185.7] | 100.0 | 49.9 (63.5) | 20.5 (31.0, 55.0) | 18 | 46.5/30.4/23.0 | 0.87 / 0.29 / 0.00 / 0.69 | 2.34 / 0.36 | 13.4 | 55.9 | 0 / 0 |
| voiceslow | 4 | 72 | 100.0 | 10.9 (11.8) | 161.0 [134.7–185.1] | 100.0 | 49.8 (64.7) | 20.1 (31.2, 56.4) | 18 | 47.8/30.0/22.2 | 0.85 / 0.28 / 0.00 / 0.65 | 2.33 / 0.37 | 13.4 | 56.9 | 0 / 0 |
| voiceslow | 5 | 72 | 100.0 | 11.0 (11.8) | 163.6 [139.9–191.5] | 100.0 | 50.6 (65.3) | 20.4 (31.7, 54.3) | 22 | 47.1/28.7/24.2 | 0.88 / 0.30 / 0.00 / 0.70 | 2.37 / 0.37 | 15.3 | 62.2 | 0 / 0 |
| voicewrong | 3 | 72 | 100.0 | 8.0 (8.5) | 118.2 [104.4–133.6] | 100.0 | 36.1 (44.2) | 13.6 (19.2, 32.3) | 0 | 37.7/27.7/34.6 | 1.16 / 0.16 / 0.00 / 0.24 | 0.68 / 0.08 | 3.6 | 79.5 | 0 / 0 |
| voicewrong | 4 | 72 | 100.0 | 7.6 (8.0) | 111.9 [97.6–127.1] | 100.0 | 34.0 (42.4) | 12.3 (17.8, 33.1) | 0 | 34.8/27.4/37.7 | 1.22 / 0.12 / 0.00 / 0.21 | 0.64 / 0.08 | 2.5 | 84.4 | 0 / 0 |
| voicewrong | 5 | 72 | 100.0 | 7.0 (7.3) | 103.2 [91.8–114.5] | 100.0 | 31.1 (38.5) | 10.7 (15.3, 30.5) | 0 | 35.0/30.4/34.6 | 1.19 / 0.09 / 0.00 / 0.11 | 0.44 / 0.03 | 2.1 | 90.6 | 0 / 0 |

### Per step and touch classification (intent:outcome counts from the child model)

| model | age | misses / step | steps with a hint % | steps > 25 s % | tap→wrong % | tap→offPath % | trace→wrong % (misread) | hint steps % by cause pre-touch / 8 s no progress / 2 misses / 2 no-progress | choice steps: no miss % (answer shown before any touch %) | trace outcomes | tap outcomes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| voice | 3 | 0.27 | 21.2 | 1.2 | 1.20 | 19.3 | 0.00 | 4.6 / 13.6 / 3.0 / 0.9 | 71.7 (4.2) | trace→traceDone 1728, trace→tracePause 413 | tapRightStart→nameTap 89, tapWrongStart→nameTap 23, tapRightStart→offPath 22, tapRightStart→tracePause 18, tapWrongStart→offPath 10, tap→nameTap 2 |
| voice | 4 | 0.18 | 14.6 | 0.3 | 0.00 | 6.5 | 0.00 | 3.8 / 8.8 / 1.7 / 0.5 | 81.2 (3.8) | trace→traceDone 1728, trace→tracePause 575 | tapRightStart→nameTap 59, tapWrongStart→nameTap 5, tap→nameTap 5, tapRightStart→offPath 5, tapRightStart→tracePause 3 |
| voice | 5 | 0.14 | 7.2 | 0.1 | 0.00 | 2.3 | 0.00 | 1.6 / 4.1 / 1.3 / 0.3 | 85.0 (1.7) | trace→traceDone 1732, trace→tracePause 648 | tapRightStart→nameTap 66, tapWrongStart→nameTap 12, tap→nameTap 6, tapRightStart→offPath 2, tapRightStart→tracePause 1 |
| voiceslow | 3 | 0.43 | 86.8 | 23.0 | 0.00 | 14.8 | 0.00 | 14.9 / 72.2 / 6.2 / 4.6 | 61.0 (11.0) | trace→traceDone 1720, trace→tracePause 844 | tapRightStart→nameTap 182, tapWrongStart→nameTap 70, tapRightStart→offPath 33, tapRightStart→tracePause 23, tapWrongStart→offPath 15, tap→nameTap 1 |
| voiceslow | 4 | 0.42 | 84.8 | 23.1 | 0.31 | 15.1 | 0.00 | 15.0 / 71.1 / 5.3 / 3.4 | 62.2 (11.0) | trace→traceDone 1718, trace→tracePause 941 | tapRightStart→nameTap 154, tapWrongStart→nameTap 89, tapRightStart→offPath 25, tapRightStart→tracePause 24, tapWrongStart→offPath 23, tap→nameTap 2 |
| voiceslow | 5 | 0.44 | 84.7 | 25.9 | 0.57 | 12.9 | 0.00 | 14.4 / 71.1 / 6.8 / 4.7 | 62.6 (10.2) | trace→traceDone 1712, trace→tracePause 1183 | tapRightStart→nameTap 182, tapWrongStart→nameTap 77, tapRightStart→tracePause 40, tapRightStart→offPath 27, tapWrongStart→offPath 18, tap→nameTap 3 |
| voicewrong | 3 | 0.58 | 32.2 | 2.0 | 0.51 | 22.6 | 0.00 | 4.0 / 14.1 / 14.2 / 0.4 | 53.1 (3.8) | trace→traceDone 1728, trace→tracePause 420 | tapRightStart→nameTap 80, tapWrongStart→nameTap 56, tapRightStart→offPath 27, tapWrongStart→offPath 17, tapRightStart→tracePause 11, tap→nameTap 3 |
| voicewrong | 4 | 0.61 | 29.7 | 1.4 | 0.00 | 4.6 | 0.00 | 3.9 / 9.5 / 16.4 / 0.2 | 50.6 (3.3) | trace→traceDone 1727, trace→tracePause 575 | tapWrongStart→nameTap 49, tapRightStart→nameTap 46, tap→nameTap 5, tapRightStart→offPath 4, tapRightStart→tracePause 3, tapWrongStart→offPath 1 |
| voicewrong | 5 | 0.59 | 21.0 | 0.4 | 0.00 | 3.5 | 0.00 | 1.7 / 3.4 / 15.6 / 0.4 | 50.5 (1.5) | trace→traceDone 1728, trace→tracePause 640 | tapRightStart→nameTap 42, tapWrongStart→nameTap 32, tapRightStart→tracePause 6, tapRightStart→offPath 3, tap→nameTap 2 |

| model | age | topic | chapters | chapter s mean | p90 | round s | step s (max) | magic % |
|---|---|---|---|---|---|---|---|---|
| voice | 3 | animals | 72 | 108.0 | 122.4 | 32.7 | 11.8 (30.7) | 0.9 |
| voice | 3 | colors | 72 | 104.2 | 114.5 | 31.4 | 11.4 (26.2) | 0.2 |
| voice | 3 | shapes | 72 | 119.8 | 132.0 | 36.6 | 13.9 (31.2) | 1.2 |
| voice | 3 | size | 72 | 111.9 | 126.3 | 34.1 | 12.6 (27.5) | 0.0 |
| voice | 4 | animals | 72 | 97.6 | 106.9 | 29.3 | 9.9 (23.7) | 0.0 |
| voice | 4 | colors | 72 | 97.0 | 111.0 | 29.1 | 10.1 (26.0) | 0.0 |
| voice | 4 | count | 72 | 107.2 | 118.5 | 32.4 | 10.9 (30.3) | 0.2 |
| voice | 4 | shapes | 72 | 103.9 | 115.6 | 31.4 | 11.1 (30.4) | 0.7 |
| voice | 5 | animals | 72 | 89.5 | 96.0 | 26.3 | 8.5 (17.5) | 0.5 |
| voice | 5 | count | 72 | 99.0 | 105.6 | 29.7 | 9.0 (23.2) | 0.2 |
| voice | 5 | letters | 72 | 95.2 | 105.5 | 28.5 | 10.0 (28.9) | 0.7 |
| voice | 5 | shapes | 72 | 91.9 | 100.6 | 27.4 | 9.1 (29.2) | 0.2 |
| voiceslow | 3 | animals | 72 | 153.3 | 177.3 | 47.1 | 18.9 (47.6) | 9.7 |
| voiceslow | 3 | colors | 72 | 155.6 | 175.9 | 47.9 | 19.6 (49.4) | 11.3 |
| voiceslow | 3 | shapes | 72 | 172.9 | 191.8 | 53.7 | 22.4 (55.0) | 18.5 |
| voiceslow | 3 | size | 72 | 165.0 | 184.4 | 51.1 | 21.1 (51.7) | 14.1 |
| voiceslow | 4 | animals | 72 | 154.7 | 176.7 | 47.6 | 19.1 (53.2) | 11.6 |
| voiceslow | 4 | colors | 72 | 153.7 | 174.8 | 47.3 | 19.2 (47.9) | 10.6 |
| voiceslow | 4 | count | 72 | 170.0 | 191.4 | 52.7 | 21.1 (56.4) | 15.0 |
| voiceslow | 4 | shapes | 72 | 165.8 | 186.8 | 51.4 | 21.1 (52.5) | 16.2 |
| voiceslow | 5 | animals | 72 | 152.8 | 175.4 | 47.1 | 18.8 (43.3) | 11.1 |
| voiceslow | 5 | count | 72 | 166.0 | 187.9 | 51.2 | 19.8 (47.0) | 13.4 |
| voiceslow | 5 | letters | 72 | 175.4 | 195.0 | 54.4 | 23.0 (54.3) | 22.9 |
| voiceslow | 5 | shapes | 72 | 160.2 | 188.4 | 49.5 | 20.1 (53.8) | 13.7 |
| voicewrong | 3 | animals | 72 | 113.9 | 129.9 | 34.7 | 12.7 (29.5) | 3.0 |
| voicewrong | 3 | colors | 72 | 111.5 | 122.2 | 33.9 | 12.7 (26.0) | 3.0 |
| voicewrong | 3 | shapes | 72 | 125.3 | 141.4 | 38.5 | 14.8 (32.3) | 5.1 |
| voicewrong | 3 | size | 72 | 122.0 | 133.3 | 37.4 | 14.3 (31.8) | 3.2 |
| voicewrong | 4 | animals | 72 | 109.6 | 120.7 | 33.2 | 11.9 (33.1) | 3.7 |
| voicewrong | 4 | colors | 72 | 106.8 | 119.2 | 32.3 | 11.8 (26.1) | 2.3 |
| voicewrong | 4 | count | 72 | 118.7 | 131.5 | 36.3 | 12.8 (30.9) | 3.5 |
| voicewrong | 4 | shapes | 72 | 112.5 | 126.5 | 34.2 | 12.6 (29.5) | 0.7 |
| voicewrong | 5 | animals | 72 | 100.3 | 109.6 | 30.2 | 10.4 (23.5) | 2.3 |
| voicewrong | 5 | count | 72 | 107.4 | 119.6 | 32.5 | 10.4 (30.5) | 1.9 |
| voicewrong | 5 | letters | 72 | 104.6 | 116.7 | 31.6 | 11.6 (29.0) | 1.4 |
| voicewrong | 5 | shapes | 72 | 100.5 | 111.6 | 30.2 | 10.5 (25.6) | 2.8 |
