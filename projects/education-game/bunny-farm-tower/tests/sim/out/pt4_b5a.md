## hs_pt4 "b5a" — 300 sessions (100 per age × model) · config {"blocksByRound":[3,3,3,4]}

### Time (voice model + ask gate ON)

| age | model | done/n | session mean/p90/max s | chapter mean/p90/max s | 4th tower cut % (by 80 s limit) | tower mean/p90/max s | 4th tower s | tower >120 s | hook stuck | gate waits (mean/max s) | 4-tower chapters: n / real end s / prediction error s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 5 | typical | 100/100 | 333 / 354 / 375 | 81.5 / 90.7 / 116 | 97 (12) | 23.6 / 29.4 / 46 | 32.1 | 0 | 0 | 2768 (1.07 / 2.51) | 12 / 96.7 / -6.1 |
| 5 | slow3 | 100/100 | 393 / 429 / 464 | 96.5 / 111.7 / 130 | 100 (67) | 41.9 / 52.0 / 70 | 0.0 | 0 | 0 | 1983 (1.18 / 2.51) | 0 / 0.0 / +0.0 |
| 5 | bot0.5 | 100/100 | 329 / 351 / 369 | 80.4 / 93.5 / 111 | 99 (33) | 26.9 / 34.4 / 45 | 33.0 | 0 | 0 | 2536 (1.09 / 2.51) | 3 / 96.3 / -7.6 |

### Hoist feel (tap sends only)

| age | model | hoists | tap→hookOpen / tap→land mean s | tap→land p90 / max s | peak swing mean rad | long runs >150 px: n / peak mean | barely visible <0.05 rad % (all / long runs) | wild >0.25 rad % | max peak | |φ| at release max | 1.6 s timeout % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 5 | typical | 3020 | 0.90 / 1.15 | 1.27 / 1.40 | 0.08 | 2024 / 0.11 | 32 / 11 | 0.0 | 0.24 | 0.07 | 0.0 |
| 5 | slow3 | 2779 | 0.90 / 1.14 | 1.27 / 1.40 | 0.08 | 1874 / 0.11 | 31 / 12 | 0.0 | 0.20 | 0.07 | 0.0 |
| 5 | bot0.5 | 3997 | 0.90 / 1.14 | 1.27 / 1.40 | 0.08 | 2639 / 0.11 | 32 / 11 | 0.0 | 0.24 | 0.07 | 0.0 |

### Help, stars, content

| age | model | hints/tower (2-miss / idle) | ★★★/★★/★ % | identical rounds in a session | next tower opens with the previous tower's last ask | asks repeating a prompt already asked in the chapter % | robin shown / tapped (robin taps) |
|---|---|---|---|---|---|---|---|
| 5 | typical | 0.11 (0.08 / 0.03) | 85/12/3 | 95 / 1180 | 0 | 33 | 200 / 130 |
| 5 | slow3 | 0.49 (0.22 / 0.26) | 59/26/15 | 0 / 800 | 0 | 25 | 200 / 92 |
| 5 | bot0.5 | 0.48 (0.48 / 0.00) | 37/31/32 | 81 / 1067 | 0 | 32 | 200 / 121 |

### Speech load (model of main.js + BT.Voice)

| age | model | prompts | fully heard % | cut by own answer (stack) % | cut other % | dropped/stale % | prompt start delay mean / p90 s | final count (towerDone) heard / cut / n | "great" heard/n | super-hop line heard/n | praise lines < 1.2 s apart | lines/min | Momo talking % | lines dropped+stale |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 5 | typical | 3552 | 79 | 20 | 1 | 0 | 0.24 / 0.18 | 1180 / 0 / 1180 | 1180/1180 | 0/0 | 78/5263 | 21.2 | 81 | 0/12126 |
| 5 | slow3 | 2400 | 99 | 0 | 0 | 0 | 0.27 / 0.18 | 800 / 0 / 800 | 800/800 | 0/0 | 39/3751 | 18.1 | 65 | 0/12072 |
| 5 | bot0.5 | 3204 | 73 | 23 | 4 | 0 | 0.25 / 0.18 | 1067 / 0 / 1067 | 1019/1067 | 0/0 | 36/4814 | 22.5 | 85 | 0/12861 |

### Hoist swing by viewport (typical + bots, tap sends)

| viewport | hoists | run px mean | peak rad mean / p90 | peak sideways crate travel px mean / p10 / p90 | <0.05 rad % | crate moves < 15 px % | >0.25 rad % |
|---|---|---|---|---|---|---|---|
| iphoneP | 1183 | 125 | 0.03 / 0.05 | 18 / 8 / 29 | 100 | 42 | 0.0 |
| iphoneL | 1187 | 467 | 0.13 / 0.18 | 38 / 29 / 48 | 0 | 0 | 0.0 |
| ipadL | 1202 | 344 | 0.12 / 0.16 | 32 / 23 / 40 | 0 | 0 | 0.0 |
| ipadP | 1212 | 123 | 0.05 / 0.08 | 16 / 7 / 25 | 40 | 48 | 0.0 |
| ipad11P | 1124 | 129 | 0.05 / 0.07 | 17 / 8 / 27 | 51 | 38 | 0.0 |
| ipad11L | 1109 | 379 | 0.12 / 0.17 | 33 / 25 / 42 | 0 | 0 | 0.0 |

_20 s wall · tests/sim/hs_pt4.js_
