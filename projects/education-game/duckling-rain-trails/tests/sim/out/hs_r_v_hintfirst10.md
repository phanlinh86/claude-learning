# hs_playtest r_v_hintfirst10 — 648 sessions (0 failed), config {"traceHintFirst":10,"hintResetOnWrong":true} patch tests/sim/patches/hint_first.json (65 s)

| model | age | n | done % | session min (p90) | chapter s mean [p10–p90] | cut % | round s (p90) | step s mean (p90, max) | steps > 40 s | stars 3/2/1 % | wrong / nameTap / offTap / offPath per round | hints / idle per round | magic-rain steps % | talk right % | NaN / stuck |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| voice | 3 | 72 | 100.0 | 7.4 (7.9) | 109.8 [97.3–122.8] | 100.0 | 33.3 (40.3) | 12.2 (16.8, 31.2) | 0 | 59.8/30.8/9.4 | 0.51 / 0.14 / 0.00 / 0.23 | 0.44 / 0.08 | 0.5 | 74.3 | 0 / 0 |
| voice | 4 | 72 | 100.0 | 6.9 (7.2) | 101.1 [90.6–113.4] | 100.0 | 30.4 (36.6) | 10.5 (14.6, 28.7) | 0 | 71.8/23.3/5.0 | 0.34 / 0.08 / 0.00 / 0.25 | 0.30 / 0.06 | 0.1 | 89.6 | 0 / 0 |
| voice | 5 | 72 | 100.0 | 6.4 (6.7) | 93.8 [85.7–103.2] | 99.0 | 27.9 (33.6) | 9.1 (12.3, 29.2) | 0 | 77.7/18.0/4.3 | 0.27 / 0.10 / 0.00 / 0.12 | 0.15 / 0.03 | 0.3 | 89.2 | 0 / 0 |
| voiceslow | 3 | 72 | 100.0 | 10.7 (11.6) | 159.4 [135.5–185.7] | 100.0 | 49.2 (64.3) | 20.1 (31.1, 55.5) | 18 | 48.3/30.9/20.8 | 0.82 / 0.31 / 0.00 / 0.65 | 2.34 / 0.35 | 13.3 | 60.8 | 0 / 0 |
| voiceslow | 4 | 72 | 100.0 | 10.8 (11.5) | 160.4 [136.7–185.0] | 100.0 | 49.5 (64.8) | 20.0 (30.9, 55.2) | 20 | 44.8/30.0/25.2 | 0.91 / 0.29 / 0.00 / 0.65 | 2.36 / 0.36 | 12.6 | 59.0 | 0 / 0 |
| voiceslow | 5 | 72 | 100.0 | 11.0 (11.6) | 162.5 [137.9–186.9] | 100.0 | 50.2 (64.6) | 20.3 (31.7, 55.9) | 17 | 47.1/31.0/21.9 | 0.85 / 0.33 / 0.00 / 0.67 | 2.43 / 0.38 | 14.8 | 60.1 | 0 / 0 |
| voicewrong | 3 | 72 | 100.0 | 8.0 (8.5) | 117.8 [104.4–131.4] | 100.0 | 36.0 (43.8) | 13.5 (18.9, 31.8) | 0 | 36.8/28.6/34.6 | 1.16 / 0.18 / 0.00 / 0.22 | 0.69 / 0.07 | 2.9 | 80.6 | 0 / 0 |
| voicewrong | 4 | 72 | 100.0 | 7.6 (8.0) | 111.5 [97.7–126.1] | 100.0 | 33.9 (42.0) | 12.2 (17.4, 28.7) | 0 | 35.1/27.9/37.0 | 1.20 / 0.11 / 0.00 / 0.22 | 0.64 / 0.07 | 2.3 | 83.7 | 0 / 0 |
| voicewrong | 5 | 72 | 100.0 | 7.0 (7.3) | 103.1 [91.8–114.3] | 100.0 | 31.1 (38.4) | 10.7 (15.2, 29.6) | 0 | 35.2/31.4/33.4 | 1.17 / 0.09 / 0.00 / 0.11 | 0.44 / 0.04 | 2.3 | 90.6 | 0 / 0 |

### Per step and touch classification (intent:outcome counts from the child model)

| model | age | misses / step | steps with a hint % | steps > 25 s % | tap→wrong % | tap→offPath % | trace→wrong % (misread) | hint steps % by cause pre-touch / 8 s no progress / 2 misses / 2 no-progress | choice steps: no miss % (answer shown before any touch %) | trace outcomes | tap outcomes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| voice | 3 | 0.26 | 20.7 | 0.6 | 1.21 | 17.6 | 0.00 | 6.8 / 10.9 / 3.0 / 0.6 | 73.5 (6.0) | trace→traceDone 1728, trace→tracePause 401 | tapRightStart→nameTap 89, tapWrongStart→nameTap 25, tapRightStart→offPath 20, tapRightStart→tracePause 17, tapWrongStart→offPath 9, tap→nameTap 3 |
| voice | 4 | 0.17 | 14.4 | 0.2 | 0.00 | 7.3 | 0.00 | 5.7 / 6.7 / 1.7 / 0.4 | 81.9 (5.5) | trace→traceDone 1728, trace→tracePause 583 | tapRightStart→nameTap 60, tapWrongStart→nameTap 7, tap→nameTap 6, tapRightStart→offPath 6, tapRightStart→tracePause 3 |
| voice | 5 | 0.14 | 7.4 | 0.1 | 0.00 | 2.2 | 0.00 | 3.1 / 2.8 / 1.4 / 0.4 | 85.8 (2.9) | trace→traceDone 1734, trace→tracePause 657 | tapRightStart→nameTap 69, tapWrongStart→nameTap 12, tap→nameTap 7, tapRightStart→offPath 2, tapRightStart→tracePause 1 |
| voiceslow | 3 | 0.41 | 85.8 | 23.3 | 0.00 | 11.2 | 0.00 | 20.8 / 67.5 / 5.7 / 4.5 | 63.3 (14.6) | trace→traceDone 1719, trace→tracePause 796 | tapRightStart→nameTap 182, tapWrongStart→nameTap 83, tapRightStart→tracePause 25, tapRightStart→offPath 23, tapWrongStart→offPath 14, tap→nameTap 2 |
| voiceslow | 4 | 0.46 | 84.8 | 23.0 | 0.93 | 14.9 | 0.00 | 20.3 / 65.7 / 6.8 / 4.6 | 60.1 (13.6) | trace→traceDone 1719, trace→tracePause 924 | tapRightStart→nameTap 161, tapWrongStart→nameTap 82, tapRightStart→offPath 30, tapRightStart→tracePause 25, tapWrongStart→offPath 18, tap→nameTap 4 |
| voiceslow | 5 | 0.42 | 85.9 | 24.9 | 0.84 | 9.2 | 0.00 | 20.5 / 67.8 / 6.1 / 4.9 | 62.5 (14.3) | trace→traceDone 1714, trace→tracePause 1185 | tapRightStart→nameTap 205, tapWrongStart→nameTap 80, tapRightStart→tracePause 35, tapRightStart→offPath 18, tapWrongStart→offPath 15, tapWrongStart→wrong 3 |
| voicewrong | 3 | 0.58 | 32.8 | 1.4 | 0.49 | 18.5 | 0.00 | 6.3 / 11.6 / 14.9 / 0.5 | 52.2 (5.2) | trace→traceDone 1728, trace→tracePause 412 | tapRightStart→nameTap 87, tapWrongStart→nameTap 64, tapRightStart→offPath 24, tapWrongStart→offPath 14, tapRightStart→tracePause 11, tap→nameTap 4 |
| voicewrong | 4 | 0.60 | 29.4 | 1.0 | 0.00 | 4.8 | 0.00 | 6.2 / 7.3 / 16.3 / 0.2 | 51.2 (5.6) | trace→traceDone 1727, trace→tracePause 584 | tapRightStart→nameTap 48, tapWrongStart→nameTap 44, tapRightStart→tracePause 4, tap→nameTap 4, tapRightStart→offPath 4, tapWrongStart→offPath 1 |
| voicewrong | 5 | 0.59 | 20.9 | 0.3 | 0.00 | 3.7 | 0.00 | 2.7 / 3.0 / 15.3 / 0.3 | 51.2 (2.2) | trace→traceDone 1728, trace→tracePause 631 | tapRightStart→nameTap 45, tapWrongStart→nameTap 28, tapRightStart→tracePause 5, tapRightStart→offPath 3, tap→nameTap 1 |

| model | age | topic | chapters | chapter s mean | p90 | round s | step s (max) | magic % |
|---|---|---|---|---|---|---|---|---|
| voice | 3 | animals | 72 | 105.9 | 118.4 | 32.0 | 11.4 (28.4) | 0.5 |
| voice | 3 | colors | 72 | 103.8 | 112.0 | 31.3 | 11.3 (26.2) | 0.2 |
| voice | 3 | shapes | 72 | 117.6 | 129.4 | 35.9 | 13.5 (31.2) | 0.7 |
| voice | 3 | size | 72 | 112.1 | 121.1 | 34.1 | 12.6 (25.9) | 0.5 |
| voice | 4 | animals | 72 | 97.2 | 107.2 | 29.1 | 9.9 (23.2) | 0.0 |
| voice | 4 | colors | 72 | 96.8 | 106.5 | 29.0 | 10.1 (28.3) | 0.0 |
| voice | 4 | count | 72 | 106.7 | 116.1 | 32.2 | 10.8 (25.2) | 0.0 |
| voice | 4 | shapes | 72 | 103.7 | 116.0 | 31.3 | 11.1 (28.7) | 0.2 |
| voice | 5 | animals | 72 | 90.0 | 96.8 | 26.3 | 8.5 (17.1) | 0.7 |
| voice | 5 | count | 72 | 98.9 | 106.6 | 29.7 | 9.0 (23.2) | 0.2 |
| voice | 5 | letters | 72 | 94.7 | 103.1 | 28.3 | 9.9 (27.5) | 0.2 |
| voice | 5 | shapes | 72 | 91.7 | 100.1 | 27.3 | 9.0 (29.2) | 0.2 |
| voiceslow | 3 | animals | 72 | 151.4 | 173.7 | 46.5 | 18.7 (55.5) | 10.6 |
| voiceslow | 3 | colors | 72 | 153.7 | 178.9 | 47.3 | 19.3 (49.4) | 10.9 |
| voiceslow | 3 | shapes | 72 | 170.6 | 193.2 | 53.0 | 22.0 (55.0) | 17.6 |
| voiceslow | 3 | size | 72 | 161.7 | 186.9 | 49.9 | 20.5 (49.4) | 13.9 |
| voiceslow | 4 | animals | 72 | 153.4 | 177.1 | 47.2 | 18.9 (46.9) | 10.0 |
| voiceslow | 4 | colors | 72 | 151.8 | 177.0 | 46.7 | 19.0 (53.3) | 10.4 |
| voiceslow | 4 | count | 72 | 169.6 | 192.7 | 52.5 | 20.9 (54.4) | 15.0 |
| voiceslow | 4 | shapes | 72 | 167.0 | 191.9 | 51.7 | 21.3 (55.2) | 15.0 |
| voiceslow | 5 | animals | 72 | 152.6 | 173.9 | 46.9 | 18.8 (55.9) | 9.7 |
| voiceslow | 5 | count | 72 | 163.9 | 185.4 | 50.7 | 19.5 (41.3) | 13.9 |
| voiceslow | 5 | letters | 72 | 174.6 | 194.1 | 54.2 | 22.9 (47.0) | 22.9 |
| voiceslow | 5 | shapes | 72 | 158.9 | 186.9 | 49.0 | 19.9 (44.9) | 12.5 |
| voicewrong | 3 | animals | 72 | 113.2 | 126.7 | 34.4 | 12.6 (25.8) | 1.9 |
| voicewrong | 3 | colors | 72 | 112.5 | 125.3 | 34.2 | 12.8 (31.1) | 3.2 |
| voicewrong | 3 | shapes | 72 | 124.1 | 141.1 | 38.0 | 14.6 (31.3) | 3.9 |
| voicewrong | 3 | size | 72 | 121.3 | 130.5 | 37.2 | 14.2 (31.8) | 2.5 |
| voicewrong | 4 | animals | 72 | 107.9 | 120.7 | 32.7 | 11.7 (28.7) | 3.2 |
| voicewrong | 4 | colors | 72 | 107.6 | 119.0 | 32.6 | 11.9 (28.1) | 2.1 |
| voicewrong | 4 | count | 72 | 117.6 | 129.8 | 35.9 | 12.7 (27.7) | 2.8 |
| voicewrong | 4 | shapes | 72 | 112.9 | 125.5 | 34.3 | 12.6 (27.8) | 0.9 |
| voicewrong | 5 | animals | 72 | 99.9 | 109.0 | 30.0 | 10.3 (23.5) | 2.8 |
| voicewrong | 5 | count | 72 | 107.0 | 115.5 | 32.4 | 10.3 (29.6) | 2.1 |
| voicewrong | 5 | letters | 72 | 104.8 | 116.7 | 31.7 | 11.6 (29.0) | 1.2 |
| voicewrong | 5 | shapes | 72 | 100.6 | 111.6 | 30.3 | 10.5 (27.0) | 3.2 |
