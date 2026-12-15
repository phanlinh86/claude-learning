# flight_cover t_top — 240 sessions, config {"flyUp":0.9,"flySide":0.5,"takeoffOnSlide":true,"flyVMax":1000,"homeV":700,"homeTime":0.55,"homeTimeMax":1.1,"loopClimb":0.25,"bonLoopTime":0.9,"loopDescend":0.28,"loopTail":0.1,"chapterHardLimit":90,"flyTopSide":1} patch tests/sim/patches/recommended_top.json (45 s)

| model | age | rounds | session min | round s | loop phase s | traceDone→roundDone s (last step) | step tail traceDone→next ask s (p90) | loopWait snaps | airborne s / round: takeoff · ride · hover · home · loop | takeoffs / step | yo-yo steps % | Bon still flying at the next ask % | mid-play hovers / step, mean s (p90), → home % (after > 3 s %) | hover after traceDone s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| lifter | 3 | 219 | 7.9 | 39.1 | 1.63 | 4.32 | 3.93 (4.13) | 0 (max wait 0.00) | 0.54 · 6.05 · 10.13 · 2.15 · 1.42 | 1.20 | 5.0 | 0.0 | 3.89, 1.17 (2.47), 5.1 (4.9) | 0.50 |
| lifter | 5 | 240 | 7.2 | 32.0 | 1.63 | 4.69 | 4.49 (5.37) | 0 (max wait 0.00) | 0.51 · 3.63 · 8.25 · 1.87 · 1.42 | 1.10 | 2.3 | 0.0 | 3.77, 0.96 (1.00), 2.8 (2.8) | 0.50 |
| lifter | 6 | 240 | 7.0 | 30.9 | 1.63 | 4.58 | 4.29 (5.30) | 0 (max wait 0.00) | 0.50 · 3.43 · 7.96 · 1.67 · 1.43 | 1.09 | 2.5 | 0.0 | 3.86, 0.90 (1.00), 2.3 (2.3) | 0.50 |
| lifter | 7 | 240 | 6.7 | 29.4 | 1.63 | 4.02 | 3.70 (3.80) | 0 (max wait 0.00) | 0.50 · 3.09 · 8.32 · 1.72 · 1.42 | 1.09 | 2.1 | 0.0 | 4.12, 0.89 (1.00), 2.2 (2.2) | 0.50 |
| typical | 3 | 240 | 6.9 | 30.6 | 1.63 | 4.32 | 3.93 (4.10) | 0 (max wait 0.00) | 0.47 · 6.32 · 1.80 · 1.88 · 1.43 | 1.01 | 0.4 | 0.0 | 0.26, 1.53 (2.13), 4.0 (2.4) | 0.50 |
| typical | 5 | 266 | 6.4 | 25.2 | 1.63 | 4.62 | 4.41 (5.30) | 0 (max wait 0.00) | 0.47 · 3.53 · 1.75 · 1.77 · 1.42 | 1.02 | 0.0 | 0.0 | 0.36, 1.04 (1.20), 4.1 (3.6) | 0.50 |
| typical | 6 | 277 | 6.5 | 24.5 | 1.63 | 4.52 | 4.22 (5.30) | 0 (max wait 0.00) | 0.47 · 3.31 · 1.95 · 1.61 · 1.42 | 1.02 | 0.7 | 0.0 | 0.56, 0.85 (1.00), 3.9 (3.9) | 0.50 |
| typical | 7 | 298 | 6.5 | 22.8 | 1.63 | 4.02 | 3.71 (3.80) | 0 (max wait 0.00) | 0.47 · 3.07 · 2.17 · 1.62 · 1.42 | 1.02 | 0.3 | 0.0 | 0.77, 0.76 (0.87), 2.2 (2.2) | 0.50 |
| wobbly | 3 | 240 | 7.1 | 31.5 | 1.63 | 4.32 | 3.93 (4.10) | 0 (max wait 0.00) | 0.48 · 6.95 · 2.47 · 1.90 · 1.43 | 1.03 | 0.8 | 0.0 | 0.40, 1.85 (5.33), 7.4 (6.8) | 0.50 |
| wobbly | 5 | 245 | 6.3 | 27.1 | 1.63 | 4.70 | 4.46 (5.30) | 0 (max wait 0.00) | 0.48 · 4.44 · 2.46 · 1.77 · 1.42 | 1.02 | 0.2 | 0.0 | 0.66, 1.10 (1.20), 3.7 (3.1) | 0.50 |
| wobbly | 6 | 264 | 6.4 | 25.7 | 1.63 | 4.55 | 4.24 (5.30) | 0 (max wait 0.00) | 0.48 · 4.14 · 2.42 · 1.62 · 1.42 | 1.02 | 0.2 | 0.0 | 0.85, 0.84 (1.00), 2.7 (2.7) | 0.50 |
| wobbly | 7 | 274 | 6.3 | 24.3 | 1.63 | 4.02 | 3.70 (3.80) | 0 (max wait 0.00) | 0.48 · 3.98 · 2.75 · 1.61 · 1.42 | 1.02 | 0.5 | 0.0 | 1.10, 0.79 (0.87), 2.1 (2.1) | 0.50 |

### Cover (time-weighted while Bon flies during play; sprite alpha mask)

| model | age | route ahead hidden 0–80 px % (time ≥ 50 % hidden) | 0–160 px % (time ≥ 50 % hidden) | fingertip under Bon % | trail end hidden while hovering % | other start stars hidden % (s per step) | over the bubble s / round | Bon top speed px/s per round mean (p99) · dashes > 1200 px/s per round (s) | presses while airborne → result |
|---|---|---|---|---|---|---|---|---|---|
| lifter | 3 | 4.6 (4.0) | 7.1 (7.1) | 0.3 | 0.6 | 3.2 (0.20) | 0.11 | 999 (1000) · 0.00 (0.00) | 1763: trace 1637, press 112, wrongPath 9, mole 5 |
| lifter | 5 | 4.3 (4.0) | 5.6 (5.6) | 0.3 | 1.4 | 2.1 (0.18) | 0.11 | 1000 (1000) · 0.00 (0.00) | 1843: trace 1764, press 59, mole 5, butterfly 10, wrongPath 5 |
| lifter | 6 | 4.3 (3.9) | 5.2 (5.0) | 0.4 | 2.0 | 1.1 (0.09) | 0.05 | 1000 (1000) · 0.00 (0.00) | 1906: trace 1818, press 70, butterfly 5, mole 8, wrongPath 5 |
| lifter | 7 | 4.0 (3.7) | 4.8 (4.8) | 0.5 | 2.2 | 1.0 (0.07) | 0.05 | 1000 (1000) · 0.00 (0.00) | 2046: trace 1942, press 80, mole 3, wrongPath 8, butterfly 13 |
| typical | 3 | 3.1 (2.3) | 6.5 (5.2) | 0.2 | 0.0 | 3.7 (0.12) | 0.11 | 999 (1000) · 0.00 (0.00) | 134: trace 122, press 9, butterfly 2, wrongPath 1 |
| typical | 5 | 3.5 (3.0) | 5.1 (4.3) | 0.8 | 5.4 | 2.7 (0.11) | 0.07 | 1000 (1000) · 0.00 (0.00) | 203: trace 185, press 7, butterfly 8, mole 2, wrongPath 1 |
| typical | 6 | 4.1 (4.0) | 5.0 (4.5) | 1.2 | 7.0 | 1.9 (0.07) | 0.04 | 1000 (1000) · 0.00 (0.00) | 322: trace 304, butterfly 7, press 11 |
| typical | 7 | 3.8 (3.6) | 5.1 (4.7) | 1.3 | 7.3 | 1.7 (0.06) | 0.04 | 1000 (1000) · 0.00 (0.00) | 473: trace 449, press 12, butterfly 10, mole 1, wrongPath 1 |
| wobbly | 3 | 5.5 (4.7) | 7.9 (8.2) | 0.9 | 0.1 | 3.8 (0.14) | 0.12 | 999 (1000) · 0.00 (0.00) | 195: trace 181, press 11, mole 1, butterfly 1, wrongPath 1 |
| wobbly | 5 | 4.5 (3.9) | 5.7 (5.4) | 1.1 | 2.7 | 2.6 (0.13) | 0.07 | 1000 (1000) · 0.00 (0.00) | 339: trace 312, press 10, mole 4, wrongPath 3, butterfly 10 |
| wobbly | 6 | 4.4 (3.9) | 5.2 (4.9) | 1.6 | 4.3 | 1.8 (0.08) | 0.03 | 1000 (1000) · 0.00 (0.00) | 462: trace 437, butterfly 7, press 17, wrongPath 1 |
| wobbly | 7 | 4.4 (4.0) | 5.3 (5.0) | 1.3 | 5.2 | 1.7 (0.08) | 0.03 | 1000 (1000) · 0.00 (0.00) | 624: trace 594, press 14, wrongPath 2, butterfly 14 |
