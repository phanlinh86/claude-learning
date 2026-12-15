# flight_cover pair_fly — 72 sessions, config {} (32 s)

| model | age | rounds | session min | round s | loop phase s | traceDone→roundDone s (last step) | step tail traceDone→next ask s (p90) | loopWait snaps | airborne s / round: takeoff · ride · hover · home · loop | takeoffs / step | yo-yo steps % | Bon still flying at the next ask % | mid-play hovers / step, mean s (p90), → home % (after > 3 s %) | hover after traceDone s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| high | 3 | 72 | 7.1 | 31.7 | 2.03 | 4.72 | 3.93 (4.10) | 0 (max wait 0.00) | 0.47 · 6.64 · 2.05 · 1.41 · 1.72 | 1.01 | 0.7 | 0.0 | 0.36, 1.46 (1.60), 3.8 (0.0) | 0.50 |
| high | 4 | 72 | 6.7 | 29.9 | 2.03 | 4.98 | 4.31 (5.23) | 0 (max wait 0.00) | 0.47 · 5.13 · 2.49 · 1.42 · 1.72 | 1.03 | 2.1 | 0.0 | 0.63, 1.19 (1.40), 4.4 (1.1) | 0.50 |
| high | 7 | 75 | 6.3 | 26.7 | 2.02 | 4.42 | 3.71 (3.80) | 0 (max wait 0.00) | 0.49 · 4.48 · 4.19 · 1.48 · 1.72 | 1.06 | 2.0 | 0.0 | 1.74, 0.92 (0.90), 3.4 (3.4) | 0.50 |
| spammer | 3 | 72 | 7.1 | 31.4 | 2.03 | 4.72 | 3.93 (4.10) | 0 (max wait 0.00) | 0.52 · 5.36 · 4.33 · 1.61 · 1.72 | 1.19 | 11.1 | 0.0 | 3.01, 0.55 (1.00), 6.2 (0.5) | 0.50 |
| spammer | 4 | 72 | 7.0 | 31.0 | 2.03 | 4.98 | 4.31 (5.23) | 0 (max wait 0.00) | 0.54 · 3.98 · 5.04 · 1.72 · 1.72 | 1.31 | 13.9 | 0.0 | 3.57, 0.57 (1.00), 8.6 (0.6) | 0.50 |
| spammer | 7 | 73 | 6.8 | 29.8 | 2.02 | 4.42 | 3.71 (3.80) | 0 (max wait 0.00) | 0.56 · 3.52 · 6.97 · 1.76 · 1.72 | 1.36 | 15.8 | 0.0 | 4.36, 0.68 (1.23), 8.2 (0.6) | 0.50 |
| tapper | 3 | 72 | 9.4 | 43.1 | 2.03 | 4.72 | 3.93 (4.10) | 0 (max wait 0.00) | 0.66 · 1.31 · 10.63 · 2.09 · 1.72 | 1.58 | 14.6 | 0.0 | 4.12, 1.17 (1.67), 14.0 (0.0) | 0.50 |
| tapper | 4 | 72 | 9.6 | 44.0 | 2.03 | 4.98 | 4.31 (5.23) | 0 (max wait 0.00) | 0.62 · 1.28 · 10.57 · 1.91 · 1.72 | 1.39 | 9.0 | 0.0 | 4.14, 1.16 (1.63), 9.4 (0.0) | 0.50 |
| tapper | 7 | 72 | 10.3 | 47.7 | 2.02 | 4.42 | 3.70 (3.80) | 0 (max wait 0.00) | 0.73 · 1.32 · 10.17 · 2.28 · 1.72 | 1.68 | 12.5 | 0.0 | 4.35, 1.05 (1.63), 15.7 (0.0) | 0.50 |
| typical | 3 | 72 | 6.9 | 30.9 | 2.03 | 4.72 | 3.93 (4.10) | 0 (max wait 0.00) | 0.47 · 6.56 · 1.95 · 1.44 · 1.72 | 1.06 | 4.9 | 0.0 | 0.33, 1.43 (1.53), 16.7 (2.1) | 0.50 |
| typical | 4 | 72 | 6.6 | 29.3 | 2.03 | 4.98 | 4.31 (5.23) | 0 (max wait 0.00) | 0.48 · 4.74 · 2.36 · 1.45 · 1.72 | 1.06 | 2.8 | 0.0 | 0.39, 1.75 (5.80), 14.3 (8.9) | 0.50 |
| typical | 7 | 86 | 6.3 | 23.1 | 2.02 | 4.42 | 3.72 (3.80) | 0 (max wait 0.00) | 0.47 · 3.31 · 2.06 · 1.41 · 1.71 | 1.01 | 0.0 | 0.0 | 0.77, 0.68 (0.83), 0.8 (0.8) | 0.50 |

### Cover (time-weighted while Bon flies during play; sprite alpha mask)

| model | age | route ahead hidden 0–80 px % (time ≥ 50 % hidden) | 0–160 px % (time ≥ 50 % hidden) | fingertip under Bon % | trail end hidden while hovering % | other start stars hidden % (s per step) | over the bubble s / round | presses while airborne → result |
|---|---|---|---|---|---|---|---|---|
| high | 3 | 9.3 (9.3) | 9.6 (10.5) | 10.6 | 0.6 | 3.6 (0.12) | 0.09 | 170: trace 159, wrongPath 1, press 10 |
| high | 4 | 5.4 (5.3) | 5.5 (5.8) | 7.0 | 1.5 | 2.7 (0.13) | 0.06 | 226: trace 197, press 23, butterfly 3, wrongPath 3 |
| high | 7 | 5.0 (5.1) | 5.3 (5.2) | 5.9 | 3.3 | 0.7 (0.04) | 0.02 | 425: trace 410, press 6, butterfly 3, wrongPath 3, mole 3 |
| spammer | 3 | 10.4 (10.7) | 10.8 (11.9) | 8.7 | 3.2 | 6.9 (0.27) | 0.08 | 722: trace 576, press 51, wrongPath 95 |
| spammer | 4 | 5.6 (5.7) | 5.9 (6.3) | 6.1 | 2.6 | 7.0 (0.45) | 0.09 | 869: trace 656, press 47, wrongPath 166 |
| spammer | 7 | 6.1 (5.9) | 5.8 (5.2) | 4.0 | 3.0 | 0.5 (0.04) | 0.05 | 1189: trace 781, press 100, wrongPath 308 |
| tapper | 3 | 4.6 (4.7) | 5.2 (4.1) | 3.0 | 2.0 | 3.2 (0.16) | 0.09 | 964: trace 735, press 219, wrongPath 9, mole 1 |
| tapper | 4 | 3.0 (3.8) | 3.4 (3.2) | 2.9 | 1.7 | 3.6 (0.31) | 0.12 | 943: trace 739, press 199, wrongPath 5 |
| tapper | 7 | 2.4 (1.9) | 3.5 (3.0) | 4.8 | 2.4 | 0.5 (0.05) | 0.06 | 1029: trace 768, press 248, wrongPath 11, mole 1, butterfly 1 |
| typical | 3 | 11.5 (11.8) | 11.8 (12.9) | 10.9 | 1.2 | 3.5 (0.11) | 0.05 | 194: trace 190, press 3, butterfly 1 |
| typical | 4 | 6.4 (6.7) | 6.8 (7.5) | 6.8 | 1.5 | 3.2 (0.15) | 0.03 | 208: trace 200, press 5, butterfly 1, wrongPath 1, mole 1 |
| typical | 7 | 7.6 (7.6) | 7.7 (7.7) | 6.0 | 9.9 | 1.0 (0.04) | 0.02 | 309: trace 304, butterfly 4, press 1 |
