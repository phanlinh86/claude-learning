## hs_pt4 "b3b" — 300 sessions (100 per age × model) · blocks {"3":[1,2,2,3]}

### Time (voice model + ask gate ON)

| age | model | done/n | session mean/p90/max s | chapter mean/p90/max s | 4th tower cut % (by 80 s limit) | tower mean/p90/max s | 4th tower s | tower >120 s | hook stuck | gate waits (mean/max s) | 4-tower chapters: n / real end s / prediction error s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 3 | typical | 100/100 | 359 / 381 / 407 | 88.0 / 98.6 / 114 | 14 (0) | 19.6 / 29.7 / 48 | 29.2 | 0 | 0 | 2172 (0.99 / 2.51) | 346 / 84.2 / +0.7 |
| 3 | slow3 | 100/100 | 350 / 375 / 403 | 85.8 / 100.8 / 123 | 92 (15) | 23.9 / 33.8 / 52 | 40.8 | 0 | 0 | 1455 (0.91 / 2.51) | 31 / 102.3 / -7.0 |
| 3 | bot0.5 | 100/100 | 317 / 331 / 340 | 77.5 / 84.8 / 94 | 0 (0) | 17.0 / 26.1 / 33 | 24.8 | 0 | 0 | 2282 (1.00 / 2.51) | 400 / 74.3 / +1.7 |

### Hoist feel (tap sends only)

| age | model | hoists | tap→hookOpen / tap→land mean s | tap→land p90 / max s | peak swing mean rad | long runs >150 px: n / peak mean | barely visible <0.05 rad % (all / long runs) | wild >0.25 rad % | max peak | |φ| at release max | 1.6 s timeout % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 3 | typical | 3394 | 0.89 / 1.15 | 1.27 / 1.37 | 0.10 | 2555 / 0.12 | 33 / 11 | 0.0 | 0.24 | 0.07 | 0.0 |
| 3 | slow3 | 2302 | 0.89 / 1.15 | 1.27 / 1.37 | 0.09 | 1712 / 0.12 | 34 / 11 | 0.0 | 0.23 | 0.07 | 0.0 |
| 3 | bot0.5 | 3596 | 0.89 / 1.15 | 1.27 / 1.37 | 0.10 | 2712 / 0.12 | 33 / 11 | 0.0 | 0.24 | 0.07 | 0.0 |

### Help, stars, content

| age | model | hints/tower (2-miss / idle) | ★★★/★★/★ % | identical rounds in a session | next tower opens with the previous tower's last ask | asks repeating a prompt already asked in the chapter % | robin shown / tapped (robin taps) |
|---|---|---|---|---|---|---|---|
| 3 | typical | 0.06 (0.00 / 0.06) | 50/42/8 | 2 / 1546 | 0 | 31 | 200 / 149 |
| 3 | slow3 | 0.14 (0.00 / 0.14) | 45/45/10 | 2 / 1213 | 0 | 18 | 200 / 112 |
| 3 | bot0.5 | 0.00 (0.00 / 0.00) | 40/44/16 | 2 / 1600 | 0 | 33 | 200 / 116 |

### Speech load (model of main.js + BT.Voice)

| age | model | prompts | fully heard % | cut by own answer (stack) % | cut other % | dropped/stale % | prompt start delay mean / p90 s | final count (towerDone) heard / cut / n | "great" heard/n | super-hop line heard/n | praise lines < 1.2 s apart | lines/min | Momo talking % | lines dropped+stale |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 3 | typical | 3038 | 97 | 2 | 0 | 0 | 0.25 / 0.18 | 1546 / 0 / 1546 | 1546/1546 | 0/0 | 58/5187 | 21.4 | 77 | 0/13076 |
| 3 | slow3 | 2057 | 100 | 0 | 0 | 0 | 0.27 / 0.18 | 1213 / 0 / 1213 | 1213/1213 | 0/0 | 52/3860 | 18.0 | 65 | 0/10739 |
| 3 | bot0.5 | 3200 | 76 | 22 | 3 | 0 | 0.25 / 0.18 | 1597 / 2 / 1600 | 1551/1600 | 0/0 | 44/5346 | 22.6 | 85 | 1/12301 |

### Hoist swing by viewport (typical + bots, tap sends)

| viewport | hoists | run px mean | peak rad mean / p90 | peak sideways crate travel px mean / p10 / p90 | <0.05 rad % | crate moves < 15 px % | >0.25 rad % |
|---|---|---|---|---|---|---|---|
| iphoneP | 1169 | 101 | 0.03 / 0.04 | 16 / 9 / 24 | 100 | 51 | 0.0 |
| iphoneL | 1195 | 477 | 0.17 / 0.22 | 35 / 24 / 45 | 0 | 0 | 0.0 |
| ipadL | 1202 | 353 | 0.15 / 0.20 | 29 / 22 / 38 | 0 | 1 | 0.0 |
| ipadP | 1189 | 103 | 0.05 / 0.07 | 14 / 8 / 22 | 49 | 55 | 0.0 |
| ipad11P | 1110 | 103 | 0.04 / 0.06 | 15 / 8 / 23 | 49 | 49 | 0.0 |
| ipad11L | 1125 | 387 | 0.15 / 0.19 | 31 / 22 / 40 | 0 | 0 | 0.0 |

_18 s wall · tests/sim/hs_pt4.js_
