## hs_pt4 "b5b" — 300 sessions (100 per age × model) · config {"blocksByRound":[2,3,3,4]}

### Time (voice model + ask gate ON)

| age | model | done/n | session mean/p90/max s | chapter mean/p90/max s | 4th tower cut % (by 80 s limit) | tower mean/p90/max s | 4th tower s | tower >120 s | hook stuck | gate waits (mean/max s) | 4-tower chapters: n / real end s / prediction error s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 5 | typical | 100/100 | 333 / 367 / 384 | 81.4 / 98.1 / 117 | 76 (2) | 21.7 / 29.2 / 50 | 30.8 | 0 | 0 | 2685 (1.01 / 2.51) | 97 / 91.9 / -3.1 |
| 5 | slow3 | 100/100 | 346 / 376 / 415 | 84.6 / 99.3 / 121 | 100 (30) | 35.7 / 50.6 / 67 | 0.0 | 0 | 0 | 1615 (1.15 / 2.51) | 0 / 0.0 / +0.0 |
| 5 | bot0.5 | 100/100 | 316 / 341 / 372 | 77.1 / 89.9 / 124 | 97 (16) | 24.2 / 34.1 / 58 | 38.2 | 0 | 0 | 2285 (1.05 / 2.51) | 11 / 99.6 / -10.4 |

### Hoist feel (tap sends only)

| age | model | hoists | tap→hookOpen / tap→land mean s | tap→land p90 / max s | peak swing mean rad | long runs >150 px: n / peak mean | barely visible <0.05 rad % (all / long runs) | wild >0.25 rad % | max peak | |φ| at release max | 1.6 s timeout % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 5 | typical | 3051 | 0.90 / 1.15 | 1.27 / 1.40 | 0.08 | 2034 / 0.11 | 32 / 11 | 0.0 | 0.24 | 0.07 | 0.0 |
| 5 | slow3 | 2376 | 0.90 / 1.14 | 1.27 / 1.40 | 0.08 | 1593 / 0.11 | 32 / 12 | 0.0 | 0.20 | 0.07 | 0.0 |
| 5 | bot0.5 | 3837 | 0.90 / 1.15 | 1.27 / 1.40 | 0.08 | 2520 / 0.11 | 32 / 11 | 0.0 | 0.24 | 0.07 | 0.0 |

### Help, stars, content

| age | model | hints/tower (2-miss / idle) | ★★★/★★/★ % | identical rounds in a session | next tower opens with the previous tower's last ask | asks repeating a prompt already asked in the chapter % | robin shown / tapped (robin taps) |
|---|---|---|---|---|---|---|---|
| 5 | typical | 0.11 (0.08 / 0.03) | 76/20/4 | 98 / 1280 | 0 | 30 | 200 / 139 |
| 5 | slow3 | 0.47 (0.23 / 0.24) | 45/35/20 | 2 / 807 | 0 | 20 | 200 / 96 |
| 5 | bot0.5 | 0.50 (0.50 / 0.00) | 29/35/36 | 86 / 1131 | 0 | 29 | 200 / 109 |

### Speech load (model of main.js + BT.Voice)

| age | model | prompts | fully heard % | cut by own answer (stack) % | cut other % | dropped/stale % | prompt start delay mean / p90 s | final count (towerDone) heard / cut / n | "great" heard/n | super-hop line heard/n | praise lines < 1.2 s apart | lines/min | Momo talking % | lines dropped+stale |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 5 | typical | 3537 | 80 | 19 | 1 | 0 | 0.25 / 0.18 | 1280 / 0 / 1280 | 1280/1280 | 0/0 | 97/5369 | 21.3 | 81 | 0/12166 |
| 5 | slow3 | 2021 | 100 | 0 | 0 | 0 | 0.29 / 0.28 | 807 / 0 / 807 | 807/807 | 0/0 | 40/3383 | 18.2 | 65 | 0/10720 |
| 5 | bot0.5 | 3004 | 71 | 25 | 4 | 0 | 0.25 / 0.18 | 1131 / 0 / 1131 | 1081/1131 | 0/0 | 37/4666 | 22.7 | 86 | 0/12482 |

### Hoist swing by viewport (typical + bots, tap sends)

| viewport | hoists | run px mean | peak rad mean / p90 | peak sideways crate travel px mean / p10 / p90 | <0.05 rad % | crate moves < 15 px % | >0.25 rad % |
|---|---|---|---|---|---|---|---|
| iphoneP | 1161 | 132 | 0.03 / 0.05 | 19 / 9 / 29 | 99 | 38 | 0.0 |
| iphoneL | 1156 | 472 | 0.13 / 0.16 | 38 / 28 / 48 | 0 | 0 | 0.0 |
| ipadL | 1198 | 345 | 0.12 / 0.16 | 32 / 27 / 40 | 0 | 0 | 0.0 |
| ipadP | 1193 | 127 | 0.05 / 0.08 | 16 / 7 / 25 | 38 | 47 | 0.0 |
| ipad11P | 1118 | 133 | 0.05 / 0.07 | 18 / 8 / 27 | 52 | 37 | 0.0 |
| ipad11L | 1062 | 377 | 0.12 / 0.15 | 33 / 25 / 42 | 0 | 0 | 0.0 |

_20 s wall · tests/sim/hs_pt4.js_
