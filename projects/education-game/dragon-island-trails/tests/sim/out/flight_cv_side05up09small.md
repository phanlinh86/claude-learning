# flight_cover cv_side05up09small — 192 sessions, config {"flySide":0.5,"flyUp":0.9,"flyHK":0.46,"flyHMax":120} patch tests/sim/patches/flight_side.json (74 s)

| model | age | rounds | session min | round s | loop phase s | traceDone→roundDone s (last step) | step tail traceDone→next ask s (p90) | loopWait snaps | airborne s / round: takeoff · ride · hover · home · loop | takeoffs / step | yo-yo steps % | Bon still flying at the next ask % | mid-play hovers / step, mean s (p90), → home % (after > 3 s %) | hover after traceDone s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| high | 3 | 192 | 7.1 | 31.8 | 2.02 | 4.71 | 3.93 (4.10) | 0 (max wait 0.00) | 0.48 · 6.84 · 2.49 · 1.45 · 1.72 | 1.05 | 2.3 | 0.0 | 0.46, 1.62 (3.60), 11.9 (4.0) | 0.50 |
| high | 4 | 192 | 6.7 | 29.4 | 2.03 | 4.97 | 4.32 (5.23) | 0 (max wait 0.00) | 0.48 · 5.22 · 2.65 · 1.44 · 1.72 | 1.05 | 2.6 | 0.0 | 0.61, 1.34 (1.60), 7.6 (3.0) | 0.50 |
| high | 6 | 194 | 6.4 | 27.6 | 2.03 | 4.94 | 4.28 (5.30) | 0 (max wait 0.00) | 0.49 · 4.34 · 3.30 · 1.47 · 1.72 | 1.05 | 1.0 | 0.0 | 1.24, 0.92 (1.00), 4.3 (3.3) | 0.50 |
| lifter | 3 | 192 | 8.9 | 40.5 | 2.02 | 4.71 | 3.93 (4.10) | 0 (max wait 0.00) | 0.57 · 6.35 · 11.04 · 1.75 · 1.72 | 1.27 | 5.5 | 0.0 | 4.15, 1.21 (2.60), 6.5 (5.5) | 0.50 |
| lifter | 4 | 192 | 8.1 | 36.5 | 2.03 | 4.97 | 4.32 (5.23) | 0 (max wait 0.00) | 0.54 · 4.65 · 9.56 · 1.66 · 1.72 | 1.20 | 4.9 | 0.0 | 3.72, 1.15 (2.23), 5.3 (5.3) | 0.50 |
| lifter | 6 | 192 | 7.1 | 31.5 | 2.03 | 4.98 | 4.29 (5.30) | 0 (max wait 0.00) | 0.51 · 3.53 · 8.21 · 1.54 · 1.72 | 1.11 | 3.4 | 0.0 | 3.91, 0.92 (1.00), 2.9 (2.7) | 0.50 |
| slow3 | 3 | 192 | 10.3 | 46.9 | 2.02 | 4.71 | 3.93 (4.10) | 0 (max wait 0.00) | 0.54 · 8.70 · 4.20 · 1.65 · 1.72 | 1.20 | 5.2 | 0.0 | 0.59, 2.71 (6.00), 33.9 (14.1) | 0.50 |
| slow3 | 4 | 192 | 10.5 | 48.0 | 2.03 | 4.97 | 4.32 (5.23) | 0 (max wait 0.00) | 0.60 · 7.36 · 5.32 · 1.83 · 1.72 | 1.32 | 4.7 | 0.0 | 0.77, 2.82 (6.00), 41.8 (18.7) | 0.50 |
| slow3 | 6 | 192 | 10.9 | 50.0 | 2.03 | 4.98 | 4.29 (5.30) | 0 (max wait 0.00) | 0.59 · 7.81 · 6.55 · 1.82 · 1.72 | 1.33 | 8.1 | 0.0 | 1.02, 2.73 (6.00), 32.0 (16.9) | 0.50 |
| typical | 3 | 192 | 7.0 | 31.0 | 2.02 | 4.71 | 3.93 (4.10) | 0 (max wait 0.00) | 0.48 · 6.51 · 2.04 · 1.46 · 1.72 | 1.06 | 3.4 | 0.0 | 0.36, 1.44 (1.60), 17.3 (1.4) | 0.50 |
| typical | 4 | 193 | 6.5 | 28.6 | 2.03 | 4.98 | 4.31 (5.23) | 0 (max wait 0.00) | 0.48 · 4.69 · 2.18 · 1.44 · 1.72 | 1.05 | 2.6 | 0.0 | 0.40, 1.48 (3.30), 12.4 (5.2) | 0.50 |
| typical | 6 | 217 | 6.4 | 24.9 | 2.03 | 4.90 | 4.23 (5.30) | 0 (max wait 0.00) | 0.48 · 3.47 · 1.99 · 1.43 · 1.72 | 1.03 | 0.7 | 0.0 | 0.60, 0.83 (1.00), 4.6 (3.1) | 0.50 |

### Cover (time-weighted while Bon flies during play; sprite alpha mask)

| model | age | route ahead hidden 0–80 px % (time ≥ 50 % hidden) | 0–160 px % (time ≥ 50 % hidden) | fingertip under Bon % | trail end hidden while hovering % | other start stars hidden % (s per step) | over the bubble s / round | presses while airborne → result |
|---|---|---|---|---|---|---|---|---|
| high | 3 | 3.8 (3.3) | 5.7 (5.8) | 0.5 | 0.2 | 2.8 (0.10) | 0.05 | 509: trace 460, wrongPath 5, press 43, butterfly 1 |
| high | 4 | 2.1 (1.6) | 3.1 (2.9) | 0.5 | 1.1 | 2.9 (0.14) | 0.06 | 577: trace 516, press 52, wrongPath 5, butterfly 4 |
| high | 6 | 2.7 (2.5) | 3.2 (3.0) | 1.5 | 2.7 | 0.5 (0.03) | 0.02 | 890: trace 869, wrongPath 2, press 9, butterfly 8, mole 2 |
| lifter | 3 | 5.8 (5.6) | 7.7 (7.9) | 0.9 | 0.1 | 1.6 (0.12) | 0.03 | 2105: trace 1976, press 108, wrongPath 13, mole 8 |
| lifter | 4 | 3.7 (3.5) | 4.7 (4.8) | 0.6 | 0.4 | 1.8 (0.17) | 0.02 | 1908: trace 1805, press 85, mole 4, wrongPath 8, butterfly 6 |
| lifter | 6 | 4.9 (4.7) | 5.5 (5.3) | 1.0 | 1.2 | 0.3 (0.03) | 0.01 | 1949: trace 1879, press 56, wrongPath 6, butterfly 4, mole 4 |
| slow3 | 3 | 4.6 (3.8) | 7.1 (7.2) | 0.6 | 0.2 | 2.6 (0.14) | 0.03 | 639: trace 607, press 29, wrongPath 3 |
| slow3 | 4 | 2.8 (2.3) | 4.0 (4.0) | 0.9 | 0.6 | 3.1 (0.27) | 0.05 | 716: trace 674, press 35, wrongPath 6, butterfly 1 |
| slow3 | 6 | 3.6 (3.4) | 4.2 (3.7) | 1.0 | 1.3 | 0.5 (0.05) | 0.02 | 824: trace 766, press 47, wrongPath 6, mole 5 |
| typical | 3 | 4.3 (3.5) | 7.0 (6.8) | 0.3 | 0.6 | 2.8 (0.09) | 0.02 | 540: trace 518, press 13, butterfly 4, wrongPath 5 |
| typical | 4 | 2.8 (2.3) | 4.1 (4.0) | 0.3 | 1.8 | 3.1 (0.14) | 0.02 | 557: trace 538, press 13, wrongPath 4, mole 1, butterfly 1 |
| typical | 6 | 4.2 (4.1) | 4.7 (4.3) | 1.2 | 6.4 | 0.6 (0.02) | 0.00 | 714: trace 694, butterfly 7, press 9, wrongPath 3, mole 1 |
