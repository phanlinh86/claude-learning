## hs_pt4 "b4b" — 300 sessions (100 per age × model) · config {"blocksByRound":[1,2,3,4]}

### Time (voice model + ask gate ON)

| age | model | done/n | session mean/p90/max s | chapter mean/p90/max s | 4th tower cut % (by 80 s limit) | tower mean/p90/max s | 4th tower s | tower >120 s | hook stuck | gate waits (mean/max s) | 4-tower chapters: n / real end s / prediction error s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 4 | typical | 100/100 | 357 / 390 / 419 | 87.3 / 106.1 / 129 | 45 (2) | 21.2 / 35.4 / 63 | 35.8 | 0 | 0 | 2350 (0.94 / 2.51) | 221 / 92.1 / -1.8 |
| 4 | slow3 | 100/100 | 346 / 396 / 436 | 84.7 / 103.9 / 125 | 100 (44) | 27.2 / 44.0 / 73 | 0.0 | 0 | 0 | 1393 (0.95 / 2.51) | 0 / 0.0 / +0.0 |
| 4 | bot0.5 | 100/100 | 338 / 376 / 415 | 82.7 / 103.3 / 114 | 53 (0) | 21.2 / 35.4 / 52 | 36.5 | 0 | 0 | 2277 (0.94 / 2.51) | 189 / 92.5 / -2.6 |

### Hoist feel (tap sends only)

| age | model | hoists | tap→hookOpen / tap→land mean s | tap→land p90 / max s | peak swing mean rad | long runs >150 px: n / peak mean | barely visible <0.05 rad % (all / long runs) | wild >0.25 rad % | max peak | |φ| at release max | 1.6 s timeout % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 4 | typical | 3360 | 0.90 / 1.16 | 1.27 / 1.43 | 0.10 | 2329 / 0.12 | 29 / 10 | 0.1 | 0.25 | 0.07 | 0.0 |
| 4 | slow3 | 2342 | 0.90 / 1.17 | 1.27 / 1.43 | 0.09 | 1626 / 0.12 | 31 / 9 | 0.0 | 0.25 | 0.07 | 0.0 |
| 4 | bot0.5 | 4034 | 0.91 / 1.17 | 1.27 / 1.43 | 0.10 | 2829 / 0.12 | 29 / 9 | 0.1 | 0.25 | 0.07 | 0.0 |

### Help, stars, content

| age | model | hints/tower (2-miss / idle) | ★★★/★★/★ % | identical rounds in a session | next tower opens with the previous tower's last ask | asks repeating a prompt already asked in the chapter % | robin shown / tapped (robin taps) |
|---|---|---|---|---|---|---|---|
| 4 | typical | 0.25 (0.18 / 0.07) | 63/26/11 | 0 / 1419 | 100 | 35 | 400 / 280 |
| 4 | slow3 | 0.40 (0.23 / 0.16) | 50/32/18 | 0 / 1053 | 100 | 26 | 400 / 216 |
| 4 | bot0.5 | 0.49 (0.49 / 0.00) | 33/34/33 | 0 / 1389 | 100 | 36 | 400 / 230 |

### Speech load (model of main.js + BT.Voice)

| age | model | prompts | fully heard % | cut by own answer (stack) % | cut other % | dropped/stale % | prompt start delay mean / p90 s | final count (towerDone) heard / cut / n | "great" heard/n | super-hop line heard/n | praise lines < 1.2 s apart | lines/min | Momo talking % | lines dropped+stale |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 4 | typical | 3278 | 90 | 9 | 1 | 0 | 0.24 / 0.18 | 1417 / 2 / 1419 | 1419/1419 | 0/0 | 131/5397 | 20.6 | 79 | 0/12695 |
| 4 | slow3 | 1959 | 99 | 0 | 1 | 0 | 0.28 / 0.18 | 1053 / 0 / 1053 | 1053/1053 | 0/0 | 59/3708 | 18.2 | 67 | 0/10711 |
| 4 | bot0.5 | 3156 | 71 | 26 | 3 | 0 | 0.24 / 0.18 | 1385 / 4 / 1389 | 1362/1389 | 0/0 | 68/5173 | 22.4 | 86 | 0/13164 |

### Hoist swing by viewport (typical + bots, tap sends)

| viewport | hoists | run px mean | peak rad mean / p90 | peak sideways crate travel px mean / p10 / p90 | <0.05 rad % | crate moves < 15 px % | >0.25 rad % |
|---|---|---|---|---|---|---|---|
| iphoneP | 1281 | 150 | 0.03 / 0.05 | 20 / 10 / 31 | 92 | 35 | 0.0 |
| iphoneL | 1233 | 474 | 0.15 / 0.20 | 35 / 21 / 47 | 0 | 0 | 0.6 |
| ipadL | 1230 | 353 | 0.14 / 0.19 | 30 / 19 / 40 | 0 | 3 | 0.0 |
| ipadP | 1266 | 150 | 0.07 / 0.10 | 16 / 9 / 24 | 34 | 45 | 0.0 |
| ipad11P | 1177 | 150 | 0.05 / 0.08 | 18 / 9 / 30 | 44 | 36 | 0.0 |
| ipad11L | 1207 | 383 | 0.14 / 0.20 | 32 / 21 / 42 | 0 | 0 | 0.0 |

_26 s wall · tests/sim/hs_pt4.js_
