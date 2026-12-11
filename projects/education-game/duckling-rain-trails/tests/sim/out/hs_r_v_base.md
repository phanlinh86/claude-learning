# hs_playtest r_v_base — 648 sessions (0 failed), config {} (64 s)

| model | age | n | done % | session min (p90) | chapter s mean [p10–p90] | cut % | round s (p90) | step s mean (p90, max) | steps > 40 s | stars 3/2/1 % | wrong / nameTap / offTap / offPath per round | hints / idle per round | magic-rain steps % | talk right % | NaN / stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| voice | 3 | 72 | 100.0 | 7.4 (7.8) | 108.6 [96.8–120.8] | 100.0 | 32.9 (39.1) | 12.0 (15.8, 28.5) | 0 | 59.4/33.1/7.5 | 0.49 / 0.13 / 0.00 / 0.19 | 0.79 / 0.02 | 0.3 | 80.9 | 0 / 0 |
| voice | 4 | 72 | 100.0 | 6.8 (7.1) | 100.1 [89.4–111.6] | 100.0 | 30.1 (36.5) | 10.3 (13.7, 27.8) | 0 | 70.5/24.9/4.6 | 0.35 / 0.08 / 0.00 / 0.21 | 0.53 / 0.01 | 0.1 | 86.5 | 0 / 0 |
| voice | 5 | 72 | 100.0 | 6.3 (6.7) | 93.4 [85.5–102.6] | 99.0 | 27.8 (32.9) | 9.0 (12.0, 22.9) | 0 | 76.1/21.5/2.4 | 0.27 / 0.07 / 0.00 / 0.13 | 0.36 / 0.00 | 0.1 | 89.2 | 0 / 0 |
| voiceslow | 3 | 72 | 100.0 | 10.2 (11.1) | 151.3 [128.7–174.7] | 100.0 | 46.5 (59.3) | 18.8 (28.5, 49.9) | 5 | 56.1/28.6/15.3 | 0.65 / 0.16 / 0.00 / 0.47 | 2.52 / 0.29 | 9.0 | 56.9 | 0 / 0 |
| voiceslow | 4 | 72 | 100.0 | 10.1 (10.8) | 149.9 [127.7–174.8] | 100.0 | 46.0 (58.8) | 18.3 (29.2, 60.9) | 9 | 53.8/30.6/15.6 | 0.68 / 0.16 / 0.00 / 0.42 | 2.47 / 0.29 | 9.3 | 56.3 | 0 / 0 |
| voiceslow | 5 | 72 | 100.0 | 10.3 (11.2) | 152.7 [130.3–177.2] | 100.0 | 46.9 (61.4) | 18.6 (29.8, 45.9) | 10 | 58.0/25.5/16.6 | 0.65 / 0.14 / 0.00 / 0.45 | 2.51 / 0.28 | 10.6 | 52.8 | 0 / 0 |
| voicewrong | 3 | 72 | 100.0 | 7.8 (8.1) | 114.9 [102.2–128.8] | 100.0 | 35.0 (42.3) | 13.1 (18.0, 33.1) | 0 | 34.7/42.5/22.8 | 1.00 / 0.12 / 0.00 / 0.19 | 1.22 / 0.01 | 2.7 | 72.9 | 0 / 0 |
| voicewrong | 4 | 72 | 100.0 | 7.3 (7.6) | 108.2 [96.3–120.0] | 100.0 | 32.8 (40.8) | 11.7 (16.4, 32.8) | 0 | 37.7/37.0/25.2 | 0.97 / 0.08 / 0.00 / 0.17 | 1.10 / 0.02 | 2.4 | 89.2 | 0 / 0 |
| voicewrong | 5 | 72 | 100.0 | 6.9 (7.2) | 101.2 [90.9–112.0] | 100.0 | 30.5 (37.1) | 10.4 (14.2, 25.9) | 0 | 33.6/43.1/23.4 | 1.01 / 0.08 / 0.00 / 0.09 | 0.97 / 0.00 | 3.0 | 89.9 | 0 / 0 |

### Per step and touch classification (intent:outcome counts from the child model)

| model | age | misses / step | steps with a hint % | steps > 25 s % | tap→wrong % | tap→offPath % | trace→wrong % (misread) | hint steps % by cause pre-touch / 8 s no progress / 2 misses / 2 no-progress | choice steps: no miss % (answer shown before any touch %) | trace outcomes | tap outcomes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| voice | 3 | 0.25 | 36.4 | 0.5 | 0.00 | 15.2 | 0.00 | 6.9 / 29.4 / 0.8 / 0.6 | 73.1 (6.1) | trace→traceDone 1728, trace→tracePause 424 | tapRightStart→nameTap 87, tapWrongStart→nameTap 20, tapRightStart→offPath 13, tapWrongStart→offPath 8, tap→nameTap 5, tapRightStart→tracePause 5 |
| voice | 4 | 0.17 | 24.8 | 0.2 | 0.00 | 7.8 | 0.00 | 5.9 / 18.8 / 0.2 / 0.3 | 80.8 (4.7) | trace→traceDone 1728, trace→tracePause 544 | tapRightStart→nameTap 52, tapWrongStart→nameTap 12, tap→nameTap 5, tapRightStart→offPath 4, tapWrongStart→offPath 2, tapRightStart→tracePause 2 |
| voice | 5 | 0.13 | 17.1 | 0.0 | 0.00 | 6.6 | 0.00 | 3.9 / 13.1 / 0.2 / 0.3 | 85.0 (3.6) | trace→traceDone 1734, trace→tracePause 625 | tapRightStart→nameTap 47, tapWrongStart→nameTap 6, tap→nameTap 4, tapRightStart→offPath 3, tapWrongStart→offPath 1 |
| voiceslow | 3 | 0.33 | 89.1 | 17.6 | 0.58 | 14.6 | 0.00 | 69.7 / 32.5 / 5.6 / 3.9 | 70.2 (52.2) | trace→traceDone 1722, trace→tracePause 834 | tapRightStart→nameTap 103, tapWrongStart→nameTap 31, tapRightStart→offPath 17, tapRightStart→tracePause 10, tapWrongStart→offPath 8, tapWrongStart→wrong 1 |
| voiceslow | 4 | 0.34 | 88.3 | 16.9 | 0.00 | 15.8 | 0.00 | 68.7 / 32.8 / 5.8 / 2.0 | 68.7 (50.6) | trace→traceDone 1723, trace→tracePause 915 | tapRightStart→nameTap 99, tapWrongStart→nameTap 35, tapRightStart→offPath 18, tapRightStart→tracePause 11, tapWrongStart→offPath 10, tap→nameTap 4 |
| voiceslow | 5 | 0.33 | 88.0 | 19.3 | 0.00 | 18.2 | 0.03 | 68.3 / 33.3 / 6.1 / 2.5 | 71.1 (51.9) | trace→traceDone 1716, trace→tracePause 1233, trace→wrong 1 | tapRightStart→nameTap 74, tapWrongStart→nameTap 41, tapRightStart→offPath 16, tapWrongStart→offPath 12, tapRightStart→tracePause 9, tap→nameTap 2 |
| voicewrong | 3 | 0.50 | 53.9 | 0.9 | 1.47 | 16.9 | 0.00 | 7.8 / 46.5 / 3.9 / 0.6 | 51.2 (5.9) | trace→traceDone 1728, trace→tracePause 446 | tapRightStart→nameTap 66, tapWrongStart→nameTap 36, tapRightStart→offPath 12, tapWrongStart→offPath 11, tapRightStart→tracePause 5, tap→nameTap 4 |
| voicewrong | 4 | 0.49 | 49.0 | 0.7 | 0.00 | 7.7 | 0.00 | 8.2 / 40.8 / 3.8 / 0.3 | 52.7 (7.0) | trace→traceDone 1728, trace→tracePause 568 | tapRightStart→nameTap 40, tapWrongStart→nameTap 29, tapRightStart→offPath 3, tapWrongStart→offPath 3, tap→nameTap 2, tapRightStart→tracePause 1 |
| voicewrong | 5 | 0.50 | 45.4 | 0.2 | 0.00 | 5.7 | 0.00 | 4.2 / 41.0 / 2.5 / 0.3 | 51.1 (3.8) | trace→traceDone 1728, trace→tracePause 614 | tapRightStart→nameTap 37, tapWrongStart→nameTap 28, tapWrongStart→offPath 2, tapRightStart→offPath 2, tapRightStart→tracePause 1 |

| model | age | topic | chapters | chapter s mean | p90 | round s | step s (max) | magic % |
|---|---|---|---|---|---|---|---|---|
| voice | 3 | animals | 72 | 103.1 | 112.4 | 31.1 | 10.9 (24.7) | 0.2 |
| voice | 3 | colors | 72 | 104.1 | 116.1 | 31.4 | 11.4 (28.0) | 0.0 |
| voice | 3 | shapes | 72 | 115.8 | 124.9 | 35.4 | 13.2 (28.2) | 0.0 |
| voice | 3 | size | 72 | 111.3 | 119.4 | 33.9 | 12.5 (28.5) | 0.9 |
| voice | 4 | animals | 72 | 96.5 | 106.3 | 28.9 | 9.7 (25.5) | 0.2 |
| voice | 4 | colors | 72 | 94.9 | 102.8 | 28.3 | 9.8 (20.6) | 0.0 |
| voice | 4 | count | 72 | 105.6 | 116.0 | 31.9 | 10.6 (27.8) | 0.0 |
| voice | 4 | shapes | 72 | 103.4 | 112.1 | 31.2 | 11.1 (24.0) | 0.2 |
| voice | 5 | animals | 72 | 89.9 | 96.2 | 26.4 | 8.5 (18.9) | 0.0 |
| voice | 5 | count | 72 | 98.8 | 106.6 | 29.6 | 8.9 (20.2) | 0.0 |
| voice | 5 | letters | 72 | 94.1 | 102.8 | 28.1 | 9.8 (22.9) | 0.2 |
| voice | 5 | shapes | 72 | 90.9 | 98.1 | 27.0 | 8.9 (19.3) | 0.0 |
| voiceslow | 3 | animals | 72 | 146.9 | 173.0 | 45.0 | 17.9 (44.1) | 9.0 |
| voiceslow | 3 | colors | 72 | 144.5 | 163.2 | 44.3 | 17.8 (37.4) | 6.9 |
| voiceslow | 3 | shapes | 72 | 162.2 | 182.2 | 50.1 | 20.6 (41.6) | 11.8 |
| voiceslow | 3 | size | 72 | 151.7 | 169.8 | 46.6 | 18.9 (49.9) | 8.3 |
| voiceslow | 4 | animals | 72 | 143.0 | 161.9 | 43.8 | 17.2 (48.7) | 5.8 |
| voiceslow | 4 | colors | 72 | 141.6 | 164.9 | 43.3 | 17.3 (60.9) | 7.6 |
| voiceslow | 4 | count | 72 | 159.7 | 183.2 | 49.3 | 19.3 (43.7) | 12.5 |
| voiceslow | 4 | shapes | 72 | 155.3 | 178.0 | 47.9 | 19.4 (43.7) | 11.3 |
| voiceslow | 5 | animals | 72 | 141.4 | 163.9 | 43.2 | 16.9 (43.0) | 6.7 |
| voiceslow | 5 | count | 72 | 154.7 | 175.7 | 47.6 | 17.9 (45.9) | 9.3 |
| voiceslow | 5 | letters | 72 | 165.4 | 181.5 | 51.1 | 21.3 (45.8) | 17.8 |
| voiceslow | 5 | shapes | 72 | 149.2 | 173.8 | 45.8 | 18.3 (43.1) | 8.8 |
| voicewrong | 3 | animals | 72 | 110.7 | 123.2 | 33.7 | 12.2 (27.9) | 1.4 |
| voicewrong | 3 | colors | 72 | 109.6 | 121.7 | 33.2 | 12.3 (32.8) | 3.0 |
| voicewrong | 3 | shapes | 72 | 122.7 | 136.6 | 37.6 | 14.4 (30.4) | 3.5 |
| voicewrong | 3 | size | 72 | 116.5 | 128.7 | 35.6 | 13.3 (33.1) | 3.0 |
| voicewrong | 4 | animals | 72 | 105.3 | 116.6 | 31.8 | 11.2 (30.7) | 3.0 |
| voicewrong | 4 | colors | 72 | 104.1 | 115.6 | 31.4 | 11.3 (32.8) | 3.0 |
| voicewrong | 4 | count | 72 | 112.7 | 123.7 | 34.3 | 11.8 (27.4) | 1.9 |
| voicewrong | 4 | shapes | 72 | 110.6 | 120.9 | 33.6 | 12.3 (29.7) | 1.9 |
| voicewrong | 5 | animals | 72 | 98.5 | 106.8 | 29.6 | 10.1 (25.9) | 3.2 |
| voicewrong | 5 | count | 72 | 106.4 | 116.2 | 32.2 | 10.2 (21.4) | 3.0 |
| voicewrong | 5 | letters | 72 | 102.5 | 111.9 | 30.9 | 11.2 (25.3) | 3.5 |
| voicewrong | 5 | shapes | 72 | 97.5 | 105.3 | 29.3 | 10.0 (25.8) | 2.3 |
