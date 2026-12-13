## hs_pt4 "b5c" — 300 sessions (100 per age × model) · config {"blocksByRound":[2,2,3,4]}

### Time (voice model + ask gate ON)

| age | model | done/n | session mean/p90/max s | chapter mean/p90/max s | 4th tower cut % (by 80 s limit) | tower mean/p90/max s | 4th tower s | tower >120 s | hook stuck | gate waits (mean/max s) | 4-tower chapters: n / real end s / prediction error s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 5 | typical | 100/100 | 335 / 368 / 408 | 81.9 / 98.8 / 115 | 53 (1) | 20.2 / 29.6 / 52 | 31.2 | 0 | 0 | 2640 (0.89 / 2.51) | 189 / 87.6 / -2.2 |
| 5 | slow3 | 100/100 | 308 / 340 / 371 | 75.3 / 93.6 / 128 | 100 (13) | 29.2 / 39.2 / 67 | 0.0 | 0 | 0 | 1344 (0.92 / 2.51) | 0 / 0.0 / +0.0 |
| 5 | bot0.5 | 100/100 | 307 / 331 / 376 | 75.0 / 87.9 / 117 | 91 (3) | 21.6 / 31.0 / 54 | 36.4 | 0 | 0 | 2126 (0.88 / 2.51) | 37 / 92.9 / -7.3 |

### Hoist feel (tap sends only)

| age | model | hoists | tap→hookOpen / tap→land mean s | tap→land p90 / max s | peak swing mean rad | long runs >150 px: n / peak mean | barely visible <0.05 rad % (all / long runs) | wild >0.25 rad % | max peak | |φ| at release max | 1.6 s timeout % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 5 | typical | 3029 | 0.90 / 1.15 | 1.27 / 1.40 | 0.08 | 2041 / 0.11 | 31 / 11 | 0.0 | 0.24 | 0.07 | 0.0 |
| 5 | slow3 | 2097 | 0.90 / 1.14 | 1.27 / 1.40 | 0.08 | 1391 / 0.10 | 34 / 13 | 0.0 | 0.20 | 0.07 | 0.0 |
| 5 | bot0.5 | 3720 | 0.90 / 1.15 | 1.27 / 1.40 | 0.08 | 2501 / 0.11 | 32 / 11 | 0.0 | 0.24 | 0.07 | 0.0 |

### Help, stars, content

| age | model | hints/tower (2-miss / idle) | ★★★/★★/★ % | identical rounds in a session | next tower opens with the previous tower's last ask | asks repeating a prompt already asked in the chapter % | robin shown / tapped (robin taps) |
|---|---|---|---|---|---|---|---|
| 5 | typical | 0.12 (0.08 / 0.03) | 71/23/6 | 0 / 1384 | 0 | 28 | 400 / 287 |
| 5 | slow3 | 0.36 (0.18 / 0.18) | 39/38/23 | 0 / 857 | 0 | 20 | 400 / 211 |
| 5 | bot0.5 | 0.43 (0.43 / 0.00) | 26/33/41 | 0 / 1225 | 0 | 27 | 400 / 225 |

### Speech load (model of main.js + BT.Voice)

| age | model | prompts | fully heard % | cut by own answer (stack) % | cut other % | dropped/stale % | prompt start delay mean / p90 s | final count (towerDone) heard / cut / n | "great" heard/n | super-hop line heard/n | praise lines < 1.2 s apart | lines/min | Momo talking % | lines dropped+stale |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 5 | typical | 3541 | 80 | 19 | 1 | 0 | 0.24 / 0.18 | 1371 / 10 / 1384 | 1384/1384 | 0/0 | 166/5592 | 21.3 | 81 | 0/12253 |
| 5 | slow3 | 1771 | 99 | 0 | 0 | 0 | 0.29 / 0.18 | 857 / 0 / 857 | 857/857 | 0/0 | 40/3298 | 18.3 | 67 | 0/9652 |
| 5 | bot0.5 | 2912 | 72 | 24 | 4 | 0 | 0.25 / 0.18 | 1222 / 1 / 1225 | 1176/1225 | 0/0 | 57/4763 | 22.7 | 86 | 0/12156 |

### Hoist swing by viewport (typical + bots, tap sends)

| viewport | hoists | run px mean | peak rad mean / p90 | peak sideways crate travel px mean / p10 / p90 | <0.05 rad % | crate moves < 15 px % | >0.25 rad % |
|---|---|---|---|---|---|---|---|
| iphoneP | 1130 | 134 | 0.03 / 0.05 | 19 / 9 / 29 | 99 | 37 | 0.0 |
| iphoneL | 1133 | 473 | 0.13 / 0.16 | 39 / 29 / 48 | 0 | 0 | 0.0 |
| ipadL | 1177 | 348 | 0.12 / 0.16 | 33 / 27 / 40 | 0 | 0 | 0.0 |
| ipadP | 1141 | 130 | 0.05 / 0.08 | 17 / 7 / 28 | 37 | 43 | 0.0 |
| ipad11P | 1076 | 132 | 0.05 / 0.07 | 18 / 8 / 27 | 54 | 40 | 0.0 |
| ipad11L | 1092 | 377 | 0.12 / 0.15 | 34 / 25 / 42 | 0 | 0 | 0.0 |

_20 s wall · tests/sim/hs_pt4.js_
