## hs_pt4 "h0" — 180 sessions (30 per age × model)

### Time (voice model + ask gate OFF)

| age | model | done/n | session mean/p90/max s | chapter mean/p90/max s | 4th tower cut % (by 80 s limit) | tower mean/p90/max s | 4th tower s | tower >120 s | hook stuck | gate waits (mean/max s) | 4-tower chapters: n / real end s / prediction error s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 3 | typical | 30/30 | 377 / 401 / 415 | 92.5 / 106.0 / 114 | 34 (3) | 22.0 / 30.1 / 44 | 27.4 | 0 | 0 | 0 (0.00 / 0.00) | 79 / 92.3 / -2.1 |
| 3 | bot0.8 | 30/30 | 302 / 318 / 326 | 73.7 / 80.9 / 90 | 0 (0) | 16.0 / 21.0 / 29 | 18.7 | 0 | 0 | 0 (0.00 / 0.00) | 120 / 70.5 / +1.0 |
| 5 | typical | 30/30 | 350 / 386 / 415 | 85.8 / 101.6 / 115 | 85 (16) | 23.6 / 30.6 / 49 | 32.2 | 0 | 0 | 0 (0.00 / 0.00) | 18 / 98.5 / -2.0 |
| 5 | bot0.8 | 30/30 | 354 / 379 / 398 | 86.7 / 103.5 / 109 | 54 (2) | 22.3 / 30.9 / 39 | 31.0 | 0 | 0 | 0 (0.00 / 0.00) | 55 / 95.2 / -2.0 |
| 7 | typical | 30/30 | 381 / 406 / 415 | 93.4 / 107.5 / 116 | 47 (8) | 22.9 / 30.1 / 41 | 29.3 | 0 | 0 | 0 (0.00 / 0.00) | 64 / 96.4 / -1.6 |
| 7 | bot0.8 | 30/30 | 352 / 377 / 397 | 86.1 / 103.3 / 114 | 75 (14) | 23.6 / 30.5 / 46 | 30.6 | 0 | 0 | 0 (0.00 / 0.00) | 30 / 98.7 / -2.6 |

### Hoist feel (tap sends only)

| age | model | hoists | tap→hookOpen / tap→land mean s | tap→land p90 / max s | peak swing mean rad | long runs >150 px: n / peak mean | barely visible <0.05 rad % (all / long runs) | wild >0.25 rad % | max peak | |φ| at release max | 1.6 s timeout % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 3 | typical | 1228 | 0.89 / 1.15 | 1.27 / 1.37 | 0.10 | 927 / 0.13 | 33 / 11 | 0.0 | 0.24 | 0.07 | 0.0 |
| 3 | bot0.8 | 1091 | 0.89 / 1.15 | 1.27 / 1.37 | 0.10 | 805 / 0.13 | 34 / 11 | 0.0 | 0.24 | 0.07 | 0.0 |
| 5 | typical | 1083 | 0.90 / 1.15 | 1.27 / 1.40 | 0.09 | 732 / 0.11 | 28 / 10 | 0.0 | 0.24 | 0.07 | 0.0 |
| 5 | bot0.8 | 1344 | 0.91 / 1.15 | 1.27 / 1.70 | 0.09 | 915 / 0.12 | 28 / 9 | 0.3 | 0.26 | 0.11 | 0.0 |
| 7 | typical | 1198 | 0.91 / 1.15 | 1.27 / 1.43 | 0.09 | 867 / 0.12 | 25 / 9 | 0.0 | 0.25 | 0.07 | 0.0 |
| 7 | bot0.8 | 1371 | 0.91 / 1.15 | 1.27 / 1.43 | 0.10 | 997 / 0.12 | 25 / 8 | 0.0 | 0.25 | 0.07 | 0.0 |

### Help, stars, content

| age | model | hints/tower (2-miss / idle) | ★★★/★★/★ % | identical rounds in a session | next tower opens with the previous tower's last ask | asks repeating a prompt already asked in the chapter % | robin shown / tapped (robin taps) |
|---|---|---|---|---|---|---|---|
| 3 | typical | 0.07 (0.00 / 0.07) | 48/40/12 | 0 / 438 | 0 | 37 | 60 / 37 |
| 3 | bot0.8 | 0.00 (0.00 / 0.00) | 75/23/2 | 0 / 480 | 0 | 42 | 60 / 33 |
| 5 | typical | 0.10 (0.07 / 0.03) | 82/14/3 | 0 / 376 | 0 | 34 | 60 / 44 |
| 5 | bot0.8 | 0.11 (0.11 / 0.00) | 79/15/7 | 0 / 415 | 0 | 36 | 60 / 35 |
| 7 | typical | 0.05 (0.03 / 0.02) | 94/5/1 | 0 / 423 | 0 | 31 | 60 / 43 |
| 7 | bot0.8 | 0.09 (0.09 / 0.00) | 79/16/5 | 0 / 390 | 0 | 30 | 60 / 36 |

### Hoist swing by viewport (typical + bots, tap sends)

| viewport | hoists | run px mean | peak rad mean / p90 | peak sideways crate travel px mean / p10 / p90 | <0.05 rad % | crate moves < 15 px % | >0.25 rad % |
|---|---|---|---|---|---|---|---|
| iphoneP | 1164 | 128 | 0.03 / 0.05 | 18 / 8 / 28 | 94 | 42 | 0.0 |
| iphoneL | 1213 | 474 | 0.15 / 0.22 | 35 / 21 / 48 | 0 | 1 | 0.3 |
| ipadL | 1245 | 347 | 0.14 / 0.19 | 29 / 22 / 38 | 0 | 2 | 0.0 |
| ipadP | 1225 | 130 | 0.06 / 0.10 | 15 / 6 / 25 | 38 | 50 | 0.0 |
| ipad11P | 1219 | 131 | 0.05 / 0.08 | 16 / 7 / 25 | 45 | 44 | 0.0 |
| ipad11L | 1249 | 384 | 0.14 / 0.19 | 31 / 21 / 42 | 0 | 0 | 0.0 |

_10 s wall · tests/sim/hs_pt4.js_
