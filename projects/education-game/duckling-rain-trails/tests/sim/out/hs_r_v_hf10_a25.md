# hs_playtest r_v_hf10_a25 — 432 sessions (0 failed), config {"traceHintFirst":10,"hintResetOnWrong":true,"assistStepTime":25} patch tests/sim/patches/hint_first.json (46 s)

| model | age | n | done % | session min (p90) | chapter s mean [p10–p90] | cut % | round s (p90) | step s mean (p90, max) | steps > 40 s | stars 3/2/1 % | wrong / nameTap / offTap / offPath per round | hints / idle per round | magic-rain steps % | talk right % | NaN / stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| voice | 3 | 72 | 100.0 | 7.5 (7.9) | 110.0 [97.3–122.8] | 100.0 | 33.3 (40.2) | 12.2 (16.7, 34.0) | 0 | 59.5/30.9/9.6 | 0.52 / 0.14 / 0.00 / 0.23 | 0.45 / 0.08 | 1.0 | 74.3 | 0 / 0 |
| voice | 4 | 72 | 100.0 | 6.9 (7.2) | 101.1 [90.6–113.4] | 100.0 | 30.4 (36.6) | 10.5 (14.6, 28.8) | 0 | 71.4/23.6/5.0 | 0.34 / 0.08 / 0.00 / 0.25 | 0.30 / 0.06 | 0.2 | 89.2 | 0 / 0 |
| voice | 5 | 72 | 100.0 | 6.4 (6.7) | 93.8 [85.8–103.2] | 99.0 | 27.9 (33.6) | 9.1 (12.2, 27.6) | 0 | 77.9/17.9/4.3 | 0.27 / 0.10 / 0.00 / 0.12 | 0.15 / 0.03 | 0.5 | 89.2 | 0 / 0 |
| voiceslow | 3 | 72 | 100.0 | 10.7 (11.4) | 158.5 [135.5–181.7] | 100.0 | 48.8 (60.7) | 20.0 (28.5, 48.8) | 8 | 45.6/34.1/20.3 | 0.84 / 0.31 / 0.00 / 0.67 | 2.30 / 0.34 | 24.9 | 58.0 | 0 / 0 |
| voiceslow | 4 | 72 | 100.0 | 10.6 (11.3) | 157.6 [138.2–179.5] | 100.0 | 48.7 (62.3) | 19.6 (28.7, 46.1) | 5 | 45.8/30.9/23.3 | 0.88 / 0.29 / 0.00 / 0.60 | 2.33 / 0.32 | 24.1 | 60.8 | 0 / 0 |
| voiceslow | 5 | 72 | 100.0 | 10.9 (11.5) | 161.4 [138.9–183.7] | 100.0 | 49.9 (63.0) | 20.1 (29.1, 49.9) | 17 | 46.1/34.6/19.3 | 0.83 / 0.29 / 0.00 / 0.67 | 2.42 / 0.38 | 26.8 | 59.4 | 0 / 0 |

### Per step and touch classification (intent:outcome counts from the child model)

| model | age | misses / step | steps with a hint % | steps > 25 s % | tap→wrong % | tap→offPath % | trace→wrong % (misread) | hint steps % by cause pre-touch / 8 s no progress / 2 misses / 2 no-progress | choice steps: no miss % (answer shown before any touch %) | trace outcomes | tap outcomes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| voice | 3 | 0.26 | 21.1 | 0.6 | 1.20 | 16.9 | 0.00 | 6.8 / 11.2 / 3.1 / 0.6 | 73.2 (6.2) | trace→traceDone 1728, trace→tracePause 403 | tapRightStart→nameTap 88, tapWrongStart→nameTap 27, tapRightStart→offPath 19, tapRightStart→tracePause 18, tapWrongStart→offPath 9, tap→nameTap 3 |
| voice | 4 | 0.17 | 14.2 | 0.2 | 0.00 | 7.4 | 0.00 | 5.7 / 6.6 / 1.7 / 0.4 | 81.7 (5.3) | trace→traceDone 1728, trace→tracePause 584 | tapRightStart→nameTap 59, tapWrongStart→nameTap 7, tap→nameTap 6, tapRightStart→offPath 6, tapRightStart→tracePause 3 |
| voice | 5 | 0.14 | 7.4 | 0.1 | 0.00 | 2.2 | 0.00 | 3.0 / 2.8 / 1.3 / 0.4 | 85.8 (2.8) | trace→traceDone 1734, trace→tracePause 658 | tapRightStart→nameTap 68, tapWrongStart→nameTap 12, tap→nameTap 7, tapRightStart→offPath 2, tapRightStart→tracePause 1 |
| voiceslow | 3 | 0.42 | 86.0 | 24.7 | 1.47 | 11.5 | 0.00 | 20.3 / 67.7 / 5.6 / 4.6 | 61.3 (14.0) | trace→traceDone 1713, trace→tracePause 797 | tapRightStart→nameTap 197, tapWrongStart→nameTap 71, tapRightStart→tracePause 26, tapRightStart→offPath 23, tapWrongStart→offPath 16, tapWrongStart→wrong 4 |
| voiceslow | 4 | 0.44 | 86.5 | 23.8 | 0.31 | 12.8 | 0.00 | 19.7 / 69.2 / 6.1 / 3.4 | 61.3 (13.0) | trace→traceDone 1708, trace→tracePause 889 | tapRightStart→nameTap 157, tapWrongStart→nameTap 90, tapRightStart→tracePause 31, tapRightStart→offPath 28, tapWrongStart→offPath 14, tap→nameTap 6 |
| voiceslow | 5 | 0.42 | 87.0 | 26.4 | 0.31 | 11.6 | 0.00 | 20.4 / 69.2 / 5.6 / 3.9 | 61.6 (14.8) | trace→traceDone 1708, trace→tracePause 1101 | tapRightStart→nameTap 170, tapWrongStart→nameTap 72, tapRightStart→tracePause 33, tapRightStart→offPath 22, tapWrongStart→offPath 15, tap→nameTap 5 |

| model | age | topic | chapters | chapter s mean | p90 | round s | step s (max) | magic % |
|---|---|---|---|---|---|---|---|---|
| voice | 3 | animals | 72 | 105.9 | 118.4 | 32.0 | 11.4 (34.0) | 0.9 |
| voice | 3 | colors | 72 | 103.8 | 112.0 | 31.3 | 11.3 (26.2) | 0.5 |
| voice | 3 | shapes | 72 | 117.7 | 129.4 | 35.9 | 13.5 (31.2) | 1.4 |
| voice | 3 | size | 72 | 112.4 | 121.1 | 34.2 | 12.6 (25.7) | 1.2 |
| voice | 4 | animals | 72 | 97.3 | 107.2 | 29.1 | 9.9 (23.2) | 0.0 |
| voice | 4 | colors | 72 | 96.7 | 106.5 | 29.0 | 10.1 (26.9) | 0.2 |
| voice | 4 | count | 72 | 106.6 | 116.1 | 32.2 | 10.8 (25.2) | 0.2 |
| voice | 4 | shapes | 72 | 103.7 | 116.0 | 31.3 | 11.1 (28.8) | 0.5 |
| voice | 5 | animals | 72 | 90.1 | 96.8 | 26.3 | 8.5 (17.1) | 0.7 |
| voice | 5 | count | 72 | 98.8 | 106.6 | 29.6 | 8.9 (23.2) | 0.2 |
| voice | 5 | letters | 72 | 94.7 | 103.1 | 28.3 | 9.9 (27.3) | 0.5 |
| voice | 5 | shapes | 72 | 91.7 | 100.1 | 27.3 | 9.0 (27.6) | 0.5 |
| voiceslow | 3 | animals | 72 | 151.5 | 173.6 | 46.5 | 18.6 (41.5) | 19.4 |
| voiceslow | 3 | colors | 72 | 151.8 | 171.7 | 46.7 | 19.0 (41.4) | 22.0 |
| voiceslow | 3 | shapes | 72 | 169.4 | 187.8 | 52.5 | 21.8 (45.1) | 31.5 |
| voiceslow | 3 | size | 72 | 161.1 | 179.9 | 49.7 | 20.4 (48.8) | 26.6 |
| voiceslow | 4 | animals | 72 | 152.2 | 169.6 | 46.8 | 18.7 (43.2) | 19.7 |
| voiceslow | 4 | colors | 72 | 150.2 | 172.2 | 46.2 | 18.7 (38.3) | 21.3 |
| voiceslow | 4 | count | 72 | 166.8 | 184.1 | 51.7 | 20.5 (40.6) | 28.9 |
| voiceslow | 4 | shapes | 72 | 161.2 | 181.0 | 49.8 | 20.4 (46.1) | 26.6 |
| voiceslow | 5 | animals | 72 | 152.7 | 173.1 | 47.0 | 18.8 (45.1) | 20.4 |
| voiceslow | 5 | count | 72 | 165.0 | 185.1 | 51.1 | 19.7 (45.4) | 24.1 |
| voiceslow | 5 | letters | 72 | 171.3 | 188.9 | 53.2 | 22.4 (49.9) | 39.1 |
| voiceslow | 5 | shapes | 72 | 156.6 | 177.2 | 48.3 | 19.5 (43.0) | 23.6 |
