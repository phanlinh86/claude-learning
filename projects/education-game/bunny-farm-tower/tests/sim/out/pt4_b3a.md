## hs_pt4 "b3a" — 300 sessions (100 per age × model) · config {"blocksByRound":[2,2,2,3]}

### Time (voice model + ask gate ON)

| age | model | done/n | session mean/p90/max s | chapter mean/p90/max s | 4th tower cut % (by 80 s limit) | tower mean/p90/max s | 4th tower s | tower >120 s | hook stuck | gate waits (mean/max s) | 4-tower chapters: n / real end s / prediction error s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 3 | typical | 100/100 | 371 / 400 / 420 | 90.9 / 103.5 / 116 | 31 (1) | 21.5 / 29.8 / 49 | 28.8 | 0 | 0 | 2379 (0.87 / 2.51) | 278 / 90.5 / -0.6 |
| 3 | slow3 | 100/100 | 329 / 357 / 375 | 80.4 / 94.1 / 126 | 99 (18) | 27.5 / 35.4 / 51 | 41.4 | 0 | 0 | 1528 (0.87 / 2.51) | 5 / 105.4 / -12.1 |
| 3 | bot0.5 | 100/100 | 343 / 358 / 378 | 83.9 / 92.0 / 101 | 2 (0) | 18.7 / 25.7 / 33 | 24.3 | 0 | 0 | 2639 (0.87 / 2.51) | 391 / 80.9 / +1.2 |

### Hoist feel (tap sends only)

| age | model | hoists | tap→hookOpen / tap→land mean s | tap→land p90 / max s | peak swing mean rad | long runs >150 px: n / peak mean | barely visible <0.05 rad % (all / long runs) | wild >0.25 rad % | max peak | |φ| at release max | 1.6 s timeout % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 3 | typical | 3634 | 0.89 / 1.15 | 1.27 / 1.37 | 0.10 | 2727 / 0.12 | 33 / 11 | 0.0 | 0.24 | 0.07 | 0.0 |
| 3 | slow3 | 2195 | 0.88 / 1.15 | 1.27 / 1.37 | 0.10 | 1640 / 0.12 | 33 / 10 | 0.0 | 0.23 | 0.07 | 0.0 |
| 3 | bot0.5 | 4021 | 0.89 / 1.16 | 1.27 / 1.37 | 0.10 | 3029 / 0.12 | 34 / 12 | 0.0 | 0.24 | 0.07 | 0.0 |

### Help, stars, content

| age | model | hints/tower (2-miss / idle) | ★★★/★★/★ % | identical rounds in a session | next tower opens with the previous tower's last ask | asks repeating a prompt already asked in the chapter % | robin shown / tapped (robin taps) |
|---|---|---|---|---|---|---|---|
| 3 | typical | 0.07 (0.00 / 0.07) | 43/44/13 | 3 / 1468 | 0 | 34 | 400 / 285 |
| 3 | slow3 | 0.17 (0.00 / 0.17) | 38/47/15 | 2 / 983 | 0 | 19 | 400 / 204 |
| 3 | bot0.5 | 0.00 (0.00 / 0.00) | 32/46/22 | 5 / 1591 | 0 | 37 | 400 / 242 |

### Speech load (model of main.js + BT.Voice)

| age | model | prompts | fully heard % | cut by own answer (stack) % | cut other % | dropped/stale % | prompt start delay mean / p90 s | final count (towerDone) heard / cut / n | "great" heard/n | super-hop line heard/n | praise lines < 1.2 s apart | lines/min | Momo talking % | lines dropped+stale |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 3 | typical | 3214 | 97 | 2 | 0 | 0 | 0.24 / 0.18 | 1468 / 0 / 1468 | 1468/1468 | 0/0 | 70/5419 | 21.3 | 77 | 0/13447 |
| 3 | slow3 | 1971 | 99 | 0 | 1 | 0 | 0.27 / 0.18 | 983 / 0 / 983 | 983/983 | 0/0 | 53/3637 | 18.2 | 66 | 0/10177 |
| 3 | bot0.5 | 3573 | 76 | 22 | 3 | 0 | 0.23 / 0.18 | 1588 / 3 / 1591 | 1554/1591 | 0/0 | 83/5809 | 22.4 | 85 | 1/13170 |

### Hoist swing by viewport (typical + bots, tap sends)

| viewport | hoists | run px mean | peak rad mean / p90 | peak sideways crate travel px mean / p10 / p90 | <0.05 rad % | crate moves < 15 px % | >0.25 rad % |
|---|---|---|---|---|---|---|---|
| iphoneP | 1307 | 103 | 0.03 / 0.04 | 16 / 9 / 24 | 100 | 50 | 0.0 |
| iphoneL | 1273 | 477 | 0.17 / 0.22 | 35 / 28 / 45 | 0 | 0 | 0.0 |
| ipadL | 1297 | 353 | 0.15 / 0.20 | 29 / 22 / 38 | 0 | 1 | 0.0 |
| ipadP | 1341 | 104 | 0.05 / 0.07 | 14 / 8 / 22 | 48 | 53 | 0.0 |
| ipad11P | 1238 | 104 | 0.04 / 0.06 | 15 / 8 / 23 | 49 | 49 | 0.0 |
| ipad11L | 1199 | 390 | 0.15 / 0.19 | 31 / 24 / 40 | 0 | 0 | 0.0 |

_39 s wall · tests/sim/hs_pt4.js_
