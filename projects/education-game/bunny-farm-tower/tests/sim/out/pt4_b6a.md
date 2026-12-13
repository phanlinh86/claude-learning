## hs_pt4 "b6a" — 300 sessions (100 per age × model) · config {"blocksByRound":[3,3,4,4]}

### Time (voice model + ask gate ON)

| age | model | done/n | session mean/p90/max s | chapter mean/p90/max s | 4th tower cut % (by 80 s limit) | tower mean/p90/max s | 4th tower s | tower >120 s | hook stuck | gate waits (mean/max s) | 4-tower chapters: n / real end s / prediction error s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 6 | typical | 100/100 | 354 / 377 / 400 | 86.8 / 100.8 / 110 | 59 (5) | 21.9 / 28.8 / 44 | 26.1 | 0 | 0 | 0 (0.00 / 0.00) | 164 / 90.7 / -2.9 |
| 6 | slow3 | 100/100 | 376 / 403 / 431 | 92.1 / 107.1 / 152 | 100 (54) | 39.5 / 50.4 / 83 | 0.0 | 0 | 0 | 0 (0.00 / 0.00) | 0 / 0.0 / +0.0 |
| 6 | bot0.5 | 100/100 | 355 / 387 / 414 | 86.9 / 101.4 / 113 | 99 (55) | 27.0 / 37.3 / 52 | 36.3 | 0 | 0 | 0 (0.00 / 0.00) | 5 / 102.0 / -12.6 |

### Hoist feel (tap sends only)

| age | model | hoists | tap→hookOpen / tap→land mean s | tap→land p90 / max s | peak swing mean rad | long runs >150 px: n / peak mean | barely visible <0.05 rad % (all / long runs) | wild >0.25 rad % | max peak | |φ| at release max | 1.6 s timeout % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 6 | typical | 3504 | 0.91 / 1.15 | 1.27 / 1.43 | 0.09 | 2486 / 0.12 | 27 / 8 | 0.0 | 0.25 | 0.07 | 0.0 |
| 6 | slow3 | 2835 | 0.90 / 1.14 | 1.27 / 1.43 | 0.08 | 1873 / 0.11 | 32 / 12 | 0.0 | 0.20 | 0.07 | 0.0 |
| 6 | bot0.5 | 4838 | 0.91 / 1.15 | 1.27 / 1.43 | 0.09 | 3399 / 0.11 | 29 / 10 | 0.0 | 0.25 | 0.07 | 0.0 |

### Help, stars, content

| age | model | hints/tower (2-miss / idle) | ★★★/★★/★ % | identical rounds in a session | next tower opens with the previous tower's last ask | asks repeating a prompt already asked in the chapter % | robin shown / tapped (robin taps) |
|---|---|---|---|---|---|---|---|
| 6 | typical | 0.08 (0.05 / 0.03) | 88/9/3 | 0 / 1362 | 0 | 28 | 200 / 146 |
| 6 | slow3 | 0.49 (0.23 / 0.26) | 59/25/17 | 0 / 805 | 0 | 13 | 200 / 104 |
| 6 | bot0.5 | 0.59 (0.59 / 0.00) | 33/27/39 | 0 / 1156 | 0 | 24 | 200 / 120 |

### Speech load (model of main.js + BT.Voice)

| age | model | prompts | fully heard % | cut by own answer (stack) % | cut other % | dropped/stale % | prompt start delay mean / p90 s | final count (towerDone) heard / cut / n | "great" heard/n | super-hop line heard/n | praise lines < 1.2 s apart | lines/min | Momo talking % | lines dropped+stale |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 6 | typical | 4648 | 33 | 63 | 1 | 3 | 0.77 / 1.45 | 1362 / 0 / 1362 | 1362/1362 | 0/0 | 39/6481 | 22.9 | 84 | 11/14131 |
| 6 | slow3 | 2420 | 96 | 3 | 1 | 0 | 1.09 / 2.68 | 805 / 0 / 805 | 805/805 | 0/0 | 20/3763 | 18.3 | 70 | 2/11741 |
| 6 | bot0.5 | 3824 | 53 | 41 | 3 | 2 | 0.83 / 1.55 | 1156 / 0 / 1156 | 1123/1156 | 0/0 | 14/5454 | 23.3 | 88 | 41/14538 |

### Hoist swing by viewport (typical + bots, tap sends)

| viewport | hoists | run px mean | peak rad mean / p90 | peak sideways crate travel px mean / p10 / p90 | <0.05 rad % | crate moves < 15 px % | >0.25 rad % |
|---|---|---|---|---|---|---|---|
| iphoneP | 1386 | 147 | 0.03 / 0.05 | 19 / 7 / 30 | 88 | 35 | 0.0 |
| iphoneL | 1396 | 475 | 0.14 / 0.20 | 36 / 24 / 48 | 0 | 1 | 0.0 |
| ipadL | 1438 | 346 | 0.13 / 0.16 | 31 / 23 / 40 | 0 | 0 | 0.0 |
| ipadP | 1456 | 148 | 0.06 / 0.10 | 16 / 5 / 27 | 33 | 41 | 0.0 |
| ipad11P | 1300 | 143 | 0.05 / 0.08 | 17 / 6 / 28 | 46 | 39 | 0.0 |
| ipad11L | 1366 | 379 | 0.13 / 0.18 | 32 / 21 / 42 | 0 | 0 | 0.0 |

_23 s wall · tests/sim/hs_pt4.js_
