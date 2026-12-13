## hs_pt4 "b4a" — 300 sessions (100 per age × model) · config {"blocksByRound":[2,2,2,4]}

### Time (voice model + ask gate ON)

| age | model | done/n | session mean/p90/max s | chapter mean/p90/max s | 4th tower cut % (by 80 s limit) | tower mean/p90/max s | 4th tower s | tower >120 s | hook stuck | gate waits (mean/max s) | 4-tower chapters: n / real end s / prediction error s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 4 | typical | 100/100 | 360 / 394 / 437 | 88.1 / 105.1 / 120 | 39 (1) | 21.1 / 34.2 / 56 | 35.8 | 0 | 0 | 2408 (0.84 / 2.51) | 244 / 91.5 / -2.2 |
| 4 | slow3 | 100/100 | 325 / 355 / 390 | 79.5 / 94.3 / 116 | 100 (16) | 28.4 / 36.9 / 55 | 0.0 | 0 | 0 | 1380 (0.85 / 2.51) | 0 / 0.0 / +0.0 |
| 4 | bot0.5 | 100/100 | 350 / 391 / 420 | 85.6 / 105.3 / 117 | 42 (0) | 21.3 / 35.5 / 57 | 37.4 | 0 | 0 | 2392 (0.84 / 2.51) | 233 / 93.7 / -3.5 |

### Hoist feel (tap sends only)

| age | model | hoists | tap→hookOpen / tap→land mean s | tap→land p90 / max s | peak swing mean rad | long runs >150 px: n / peak mean | barely visible <0.05 rad % (all / long runs) | wild >0.25 rad % | max peak | |φ| at release max | 1.6 s timeout % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 4 | typical | 3444 | 0.90 / 1.16 | 1.27 / 1.43 | 0.09 | 2409 / 0.12 | 30 / 10 | 0.1 | 0.25 | 0.07 | 0.0 |
| 4 | slow3 | 2248 | 0.90 / 1.17 | 1.27 / 1.43 | 0.09 | 1575 / 0.11 | 32 / 10 | 0.0 | 0.19 | 0.07 | 0.0 |
| 4 | bot0.5 | 4312 | 0.90 / 1.16 | 1.27 / 1.43 | 0.09 | 3039 / 0.12 | 30 / 9 | 0.0 | 0.25 | 0.07 | 0.0 |

### Help, stars, content

| age | model | hints/tower (2-miss / idle) | ★★★/★★/★ % | identical rounds in a session | next tower opens with the previous tower's last ask | asks repeating a prompt already asked in the chapter % | robin shown / tapped (robin taps) |
|---|---|---|---|---|---|---|---|
| 4 | typical | 0.23 (0.17 / 0.05) | 50/31/19 | 100 / 1441 | 0 | 39 | 400 / 271 |
| 4 | slow3 | 0.35 (0.19 / 0.16) | 39/34/27 | 33 / 942 | 0 | 29 | 400 / 202 |
| 4 | bot0.5 | 0.44 (0.44 / 0.00) | 22/33/45 | 100 / 1433 | 0 | 39 | 400 / 227 |

### Speech load (model of main.js + BT.Voice)

| age | model | prompts | fully heard % | cut by own answer (stack) % | cut other % | dropped/stale % | prompt start delay mean / p90 s | final count (towerDone) heard / cut / n | "great" heard/n | super-hop line heard/n | praise lines < 1.2 s apart | lines/min | Momo talking % | lines dropped+stale |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 4 | typical | 3370 | 90 | 9 | 1 | 0 | 0.24 / 0.18 | 1438 / 1 / 1441 | 1441/1441 | 0/0 | 119/5507 | 20.9 | 79 | 0/13004 |
| 4 | slow3 | 1884 | 99 | 0 | 1 | 0 | 0.28 / 0.18 | 942 / 0 / 942 | 942/942 | 0/0 | 59/3508 | 18.4 | 67 | 0/10210 |
| 4 | bot0.5 | 3332 | 73 | 23 | 4 | 0 | 0.24 / 0.18 | 1432 / 1 / 1433 | 1395/1433 | 0/0 | 72/5389 | 22.5 | 86 | 0/13617 |

### Hoist swing by viewport (typical + bots, tap sends)

| viewport | hoists | run px mean | peak rad mean / p90 | peak sideways crate travel px mean / p10 / p90 | <0.05 rad % | crate moves < 15 px % | >0.25 rad % |
|---|---|---|---|---|---|---|---|
| iphoneP | 1329 | 147 | 0.03 / 0.05 | 20 / 10 / 31 | 95 | 36 | 0.0 |
| iphoneL | 1268 | 477 | 0.15 / 0.19 | 37 / 26 / 51 | 0 | 0 | 0.2 |
| ipadL | 1367 | 352 | 0.13 / 0.19 | 31 / 20 / 40 | 0 | 4 | 0.0 |
| ipadP | 1300 | 146 | 0.06 / 0.10 | 16 / 8 / 28 | 36 | 44 | 0.0 |
| ipad11P | 1258 | 143 | 0.05 / 0.08 | 18 / 8 / 30 | 48 | 39 | 0.0 |
| ipad11L | 1234 | 382 | 0.13 / 0.16 | 33 / 27 / 42 | 0 | 0 | 0.0 |

_33 s wall · tests/sim/hs_pt4.js_
