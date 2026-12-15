# flight_cover smoke — 16 sessions, config {} (7 s)

| model | age | rounds | session min | round s | loop phase s | traceDone→roundDone s (last step) | step tail traceDone→next ask s (p90) | loopWait snaps | airborne s / round: takeoff · ride · hover · home · loop | takeoffs / step | yo-yo steps % | Bon still flying at the next ask % | mid-play hovers / step, mean s (p90), → home % (after > 3 s %) | hover after traceDone s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| spammer | 4 | 48 | 7.0 | 31.0 | 2.03 | 4.99 | 4.29 (5.23) | 0 (max wait 0.00) | 0.52 · 4.01 · 5.13 · 1.65 · 1.72 | 1.26 | 13.5 | 0.0 | 3.75, 0.55 (1.00), 6.9 (0.3) | 0.50 |
| spammer | 7 | 49 | 6.9 | 30.1 | 2.02 | 4.42 | 3.70 (3.80) | 0 (max wait 0.00) | 0.57 · 3.45 · 7.04 · 1.77 · 1.72 | 1.33 | 12.2 | 0.0 | 4.59, 0.66 (1.17), 7.1 (0.4) | 0.50 |
| typical | 4 | 48 | 6.7 | 29.7 | 2.03 | 4.99 | 4.29 (5.23) | 0 (max wait 0.00) | 0.48 · 4.78 · 2.32 · 1.46 · 1.72 | 1.05 | 2.1 | 0.0 | 0.38, 1.76 (6.00), 13.9 (11.1) | 0.50 |
| typical | 7 | 56 | 6.2 | 23.1 | 2.02 | 4.42 | 3.71 (3.80) | 0 (max wait 0.00) | 0.47 · 3.24 · 2.06 · 1.41 · 1.71 | 1.01 | 0.0 | 0.0 | 0.77, 0.69 (0.83), 1.2 (1.2) | 0.50 |

### Cover (time-weighted while Bon flies during play; sprite alpha mask)

| model | age | route ahead hidden 0–80 px % (time ≥ 50 % hidden) | 0–160 px % (time ≥ 50 % hidden) | fingertip under Bon % | trail end hidden while hovering % | other start stars hidden % (s per step) | over the bubble s / round | Bon top speed px/s per round mean (p99) · dashes > 1200 px/s per round (s) | presses while airborne → result |
|---|---|---|---|---|---|---|---|---|---|
| spammer | 4 | 5.6 (5.5) | 5.8 (6.3) | 5.5 | 2.4 | 7.7 (0.49) | 0.05 | 2424 (3774) · 1.98 (0.37) | 587: trace 454, press 28, wrongPath 105 |
| spammer | 7 | 6.1 (6.0) | 5.9 (5.5) | 4.2 | 2.8 | 0.5 (0.04) | 0.06 | 2803 (3819) · 2.57 (0.51) | 809: trace 547, press 71, wrongPath 191 |
| typical | 4 | 6.8 (6.9) | 7.1 (8.0) | 6.7 | 1.6 | 3.5 (0.16) | 0.03 | 2416 (3648) · 1.73 (0.35) | 136: trace 132, press 2, wrongPath 1, butterfly 1 |
| typical | 7 | 7.5 (7.7) | 7.6 (7.7) | 5.8 | 9.6 | 1.3 (0.05) | 0.02 | 2785 (3782) · 2.13 (0.42) | 200: trace 197, butterfly 2, press 1 |
