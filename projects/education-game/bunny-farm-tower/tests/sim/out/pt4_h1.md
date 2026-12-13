## hs_pt4 "h1" — 180 sessions (30 per age × model) · config {"hoistCouple":0.75,"hoistLref":280}

### Time (voice model + ask gate OFF)

| age | model | done/n | session mean/p90/max s | chapter mean/p90/max s | 4th tower cut % (by 80 s limit) | tower mean/p90/max s | 4th tower s | tower >120 s | hook stuck | gate waits (mean/max s) | 4-tower chapters: n / real end s / prediction error s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 3 | typical | 30/30 | 377 / 401 / 415 | 92.3 / 106.1 / 114 | 36 (4) | 22.1 / 30.1 / 44 | 27.5 | 0 | 0 | 0 (0.00 / 0.00) | 77 / 92.4 / -2.2 |
| 3 | bot0.8 | 30/30 | 303 / 318 / 326 | 73.8 / 81.1 / 90 | 0 (0) | 16.1 / 21.1 / 29 | 18.7 | 0 | 0 | 0 (0.00 / 0.00) | 120 / 70.6 / +1.0 |
| 5 | typical | 30/30 | 351 / 388 / 415 | 85.9 / 101.6 / 115 | 85 (16) | 23.6 / 30.6 / 50 | 32.2 | 0 | 0 | 0 (0.00 / 0.00) | 18 / 98.6 / -2.0 |
| 5 | bot0.8 | 30/30 | 354 / 380 / 399 | 86.8 / 103.7 / 109 | 54 (3) | 22.4 / 30.9 / 39 | 31.0 | 0 | 0 | 0 (0.00 / 0.00) | 55 / 95.4 / -1.9 |
| 7 | typical | 30/30 | 381 / 406 / 416 | 93.5 / 107.7 / 116 | 47 (8) | 23.0 / 30.2 / 41 | 29.3 | 0 | 0 | 0 (0.00 / 0.00) | 64 / 96.6 / -1.6 |
| 7 | bot0.8 | 30/30 | 350 / 378 / 397 | 85.8 / 103.4 / 114 | 77 (15) | 23.6 / 30.7 / 46 | 30.9 | 0 | 0 | 0 (0.00 / 0.00) | 28 / 98.9 / -3.0 |

### Hoist feel (tap sends only)

| age | model | hoists | tap→hookOpen / tap→land mean s | tap→land p90 / max s | peak swing mean rad | long runs >150 px: n / peak mean | barely visible <0.05 rad % (all / long runs) | wild >0.25 rad % | max peak | |φ| at release max | 1.6 s timeout % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 3 | typical | 1223 | 0.90 / 1.16 | 1.30 / 1.40 | 0.13 | 922 / 0.16 | 23 / 0 | 0.0 | 0.25 | 0.07 | 0.0 |
| 3 | bot0.8 | 1091 | 0.90 / 1.16 | 1.30 / 1.40 | 0.12 | 805 / 0.16 | 25 / 0 | 0.0 | 0.25 | 0.07 | 0.0 |
| 5 | typical | 1083 | 0.92 / 1.16 | 1.27 / 1.43 | 0.12 | 732 / 0.16 | 18 / 1 | 0.6 | 0.26 | 0.07 | 0.0 |
| 5 | bot0.8 | 1344 | 0.92 / 1.16 | 1.27 / 1.43 | 0.13 | 915 / 0.16 | 18 / 1 | 1.0 | 0.26 | 0.07 | 0.0 |
| 7 | typical | 1198 | 0.92 / 1.16 | 1.27 / 1.43 | 0.13 | 867 / 0.16 | 16 / 1 | 1.7 | 0.26 | 0.07 | 0.0 |
| 7 | bot0.8 | 1369 | 0.92 / 1.16 | 1.27 / 1.43 | 0.13 | 987 / 0.16 | 17 / 1 | 1.9 | 0.26 | 0.07 | 0.0 |

### Help, stars, content

| age | model | hints/tower (2-miss / idle) | ★★★/★★/★ % | identical rounds in a session | next tower opens with the previous tower's last ask | asks repeating a prompt already asked in the chapter % | robin shown / tapped (robin taps) |
|---|---|---|---|---|---|---|---|
| 3 | typical | 0.07 (0.00 / 0.07) | 48/40/12 | 0 / 436 | 0 | 37 | 60 / 37 |
| 3 | bot0.8 | 0.00 (0.00 / 0.00) | 75/23/2 | 0 / 480 | 0 | 42 | 60 / 33 |
| 5 | typical | 0.10 (0.07 / 0.03) | 82/14/3 | 0 / 376 | 0 | 34 | 60 / 44 |
| 5 | bot0.8 | 0.11 (0.11 / 0.00) | 79/15/7 | 0 / 415 | 0 | 36 | 60 / 35 |
| 7 | typical | 0.05 (0.03 / 0.02) | 94/5/1 | 0 / 423 | 0 | 31 | 60 / 43 |
| 7 | bot0.8 | 0.09 (0.09 / 0.00) | 79/15/6 | 0 / 388 | 0 | 29 | 60 / 35 |

### Hoist swing by viewport (typical + bots, tap sends)

| viewport | hoists | run px mean | peak rad mean / p90 | peak sideways crate travel px mean / p10 / p90 | <0.05 rad % | crate moves < 15 px % | >0.25 rad % |
|---|---|---|---|---|---|---|---|
| iphoneP | 1164 | 128 | 0.04 / 0.07 | 26 / 12 / 42 | 51 | 33 | 0.0 |
| iphoneL | 1213 | 476 | 0.20 / 0.25 | 47 / 22 / 71 | 0 | 0 | 5.5 |
| ipadL | 1237 | 349 | 0.17 / 0.21 | 39 / 19 / 55 | 0 | 5 | 0.0 |
| ipadP | 1225 | 131 | 0.08 / 0.14 | 22 / 10 / 38 | 30 | 36 | 0.0 |
| ipad11P | 1221 | 130 | 0.07 / 0.11 | 24 / 11 / 38 | 36 | 33 | 0.0 |
| ipad11L | 1248 | 386 | 0.18 / 0.22 | 42 / 20 / 63 | 0 | 0 | 0.0 |

_10 s wall · tests/sim/hs_pt4.js_
