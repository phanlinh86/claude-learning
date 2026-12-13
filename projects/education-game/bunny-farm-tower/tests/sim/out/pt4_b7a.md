## hs_pt4 "b7a" — 300 sessions (100 per age × model) · config {"blocksByRound":[3,3,4,4]}

### Time (voice model + ask gate ON)

| age | model | done/n | session mean/p90/max s | chapter mean/p90/max s | 4th tower cut % (by 80 s limit) | tower mean/p90/max s | 4th tower s | tower >120 s | hook stuck | gate waits (mean/max s) | 4-tower chapters: n / real end s / prediction error s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 7 | typical | 100/100 | 362 / 384 / 402 | 88.6 / 99.4 / 115 | 34 (1) | 20.8 / 27.6 / 47 | 24.3 | 0 | 0 | 0 (0.00 / 0.00) | 264 / 87.7 / -1.5 |
| 7 | slow3 | 100/100 | 374 / 403 / 452 | 91.8 / 107.1 / 130 | 100 (53) | 39.3 / 50.2 / 75 | 0.0 | 0 | 0 | 0 (0.00 / 0.00) | 0 / 0.0 / +0.0 |
| 7 | bot0.5 | 100/100 | 359 / 390 / 422 | 87.9 / 101.7 / 120 | 98 (59) | 27.2 / 37.6 / 60 | 34.3 | 0 | 0 | 0 (0.00 / 0.00) | 8 / 101.2 / -10.0 |

### Hoist feel (tap sends only)

| age | model | hoists | tap→hookOpen / tap→land mean s | tap→land p90 / max s | peak swing mean rad | long runs >150 px: n / peak mean | barely visible <0.05 rad % (all / long runs) | wild >0.25 rad % | max peak | |φ| at release max | 1.6 s timeout % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 7 | typical | 3674 | 0.91 / 1.15 | 1.27 / 1.43 | 0.09 | 2604 / 0.12 | 27 / 9 | 0.0 | 0.25 | 0.07 | 0.0 |
| 7 | slow3 | 2807 | 0.90 / 1.14 | 1.27 / 1.43 | 0.08 | 1878 / 0.11 | 32 / 12 | 0.0 | 0.20 | 0.07 | 0.0 |
| 7 | bot0.5 | 4925 | 0.91 / 1.15 | 1.27 / 1.43 | 0.09 | 3489 / 0.11 | 28 / 10 | 0.0 | 0.25 | 0.07 | 0.0 |

### Help, stars, content

| age | model | hints/tower (2-miss / idle) | ★★★/★★/★ % | identical rounds in a session | next tower opens with the previous tower's last ask | asks repeating a prompt already asked in the chapter % | robin shown / tapped (robin taps) |
|---|---|---|---|---|---|---|---|
| 7 | typical | 0.06 (0.03 / 0.03) | 93/6/1 | 0 / 1464 | 0 | 31 | 200 / 150 |
| 7 | slow3 | 0.49 (0.24 / 0.25) | 58/28/14 | 0 / 803 | 0 | 17 | 200 / 101 |
| 7 | bot0.5 | 0.59 (0.59 / 0.00) | 33/30/38 | 0 / 1162 | 0 | 26 | 200 / 116 |

### Speech load (model of main.js + BT.Voice)

| age | model | prompts | fully heard % | cut by own answer (stack) % | cut other % | dropped/stale % | prompt start delay mean / p90 s | final count (towerDone) heard / cut / n | "great" heard/n | super-hop line heard/n | praise lines < 1.2 s apart | lines/min | Momo talking % | lines dropped+stale |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 7 | typical | 5056 | 25 | 72 | 0 | 3 | 0.86 / 1.48 | 1464 / 0 / 1464 | 1464/1464 | 0/0 | 29/6963 | 23.5 | 84 | 3/14808 |
| 7 | slow3 | 2412 | 96 | 3 | 1 | 0 | 1.20 / 2.68 | 803 / 0 / 803 | 803/803 | 0/0 | 29/3757 | 18.4 | 70 | 3/11749 |
| 7 | bot0.5 | 3848 | 54 | 40 | 4 | 2 | 0.96 / 1.72 | 1162 / 0 / 1162 | 1126/1162 | 0/0 | 11/5487 | 23.3 | 88 | 39/14633 |

### Hoist swing by viewport (typical + bots, tap sends)

| viewport | hoists | run px mean | peak rad mean / p90 | peak sideways crate travel px mean / p10 / p90 | <0.05 rad % | crate moves < 15 px % | >0.25 rad % |
|---|---|---|---|---|---|---|---|
| iphoneP | 1419 | 149 | 0.03 / 0.05 | 19 / 7 / 30 | 89 | 35 | 0.0 |
| iphoneL | 1448 | 474 | 0.14 / 0.20 | 36 / 24 / 48 | 0 | 1 | 0.0 |
| ipadL | 1460 | 345 | 0.13 / 0.16 | 31 / 23 / 40 | 0 | 0 | 0.0 |
| ipadP | 1452 | 148 | 0.06 / 0.10 | 17 / 6 / 27 | 33 | 41 | 0.0 |
| ipad11P | 1411 | 148 | 0.05 / 0.08 | 17 / 6 / 28 | 44 | 37 | 0.0 |
| ipad11L | 1409 | 383 | 0.13 / 0.18 | 32 / 21 / 42 | 0 | 0 | 0.0 |

_23 s wall · tests/sim/hs_pt4.js_
