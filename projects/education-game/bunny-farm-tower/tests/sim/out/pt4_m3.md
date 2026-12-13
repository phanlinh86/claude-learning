## hs_pt4 "m3" — 320 sessions (80 per age × model) · config {"chapterMinRounds":3}

### Time (voice model + ask gate ON)

| age | model | done/n | session mean/p90/max s | chapter mean/p90/max s | 4th tower cut % (by 80 s limit) | tower mean/p90/max s | 4th tower s | tower >120 s | hook stuck | gate waits (mean/max s) | 4-tower chapters: n / real end s / prediction error s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 3 | typical | 80/80 | 370 / 403 / 424 | 90.7 / 105.1 / 120 | 66 (13) | 23.6 / 32.1 / 54 | 28.8 | 0 | 0 | 1969 (1.03 / 2.51) | 110 / 96.5 / -2.3 |
| 3 | slow3 | 80/80 | 445 / 468 / 478 | 109.4 / 123.1 / 152 | 100 (97) | 32.0 / 43.7 / 69 | 0.0 | 0 | 0 | 1742 (1.04 / 2.51) | 0 / 0.0 / +0.0 |
| 4 | typical | 80/80 | 356 / 390 / 423 | 87.2 / 107.0 / 127 | 66 (6) | 22.6 / 33.7 / 57 | 35.4 | 0 | 0 | 1968 (0.97 / 2.51) | 108 / 97.3 / -3.2 |
| 4 | slow3 | 80/80 | 459 / 485 / 530 | 112.9 / 129.6 / 150 | 100 (99) | 33.1 / 46.9 / 66 | 0.0 | 0 | 0 | 1626 (0.99 / 2.51) | 0 / 0.0 / +0.0 |

### Hoist feel (tap sends only)

| age | model | hoists | tap→hookOpen / tap→land mean s | tap→land p90 / max s | peak swing mean rad | long runs >150 px: n / peak mean | barely visible <0.05 rad % (all / long runs) | wild >0.25 rad % | max peak | |φ| at release max | 1.6 s timeout % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 3 | typical | 2889 | 0.89 / 1.16 | 1.27 / 1.37 | 0.10 | 2184 / 0.13 | 33 / 11 | 0.0 | 0.24 | 0.07 | 0.0 |
| 3 | slow3 | 2513 | 0.89 / 1.15 | 1.27 / 1.37 | 0.10 | 1870 / 0.13 | 34 / 11 | 0.0 | 0.24 | 0.07 | 0.0 |
| 4 | typical | 2677 | 0.90 / 1.17 | 1.27 / 1.43 | 0.09 | 1877 / 0.12 | 30 / 10 | 0.1 | 0.25 | 0.07 | 0.0 |
| 4 | slow3 | 2696 | 0.90 / 1.17 | 1.27 / 1.43 | 0.09 | 1879 / 0.12 | 30 / 9 | 0.1 | 0.25 | 0.07 | 0.0 |

### Help, stars, content

| age | model | hints/tower (2-miss / idle) | ★★★/★★/★ % | identical rounds in a session | next tower opens with the previous tower's last ask | asks repeating a prompt already asked in the chapter % | robin shown / tapped (robin taps) |
|---|---|---|---|---|---|---|---|
| 3 | typical | 0.07 (0.00 / 0.07) | 49/39/12 | 0 / 1070 | 0 | 34 | 160 / 112 |
| 3 | slow3 | 0.19 (0.00 / 0.19) | 48/40/12 | 0 / 960 | 0 | 29 | 160 / 85 |
| 4 | typical | 0.23 (0.16 / 0.07) | 58/28/14 | 0 / 1068 | 0 | 39 | 160 / 116 |
| 4 | slow3 | 0.44 (0.26 / 0.18) | 43/33/24 | 0 / 960 | 0 | 37 | 160 / 89 |

### Speech load (model of main.js + BT.Voice)

| age | model | prompts | fully heard % | cut by own answer (stack) % | cut other % | dropped/stale % | prompt start delay mean / p90 s | final count (towerDone) heard / cut / n | "great" heard/n | super-hop line heard/n | praise lines < 1.2 s apart | lines/min | Momo talking % | lines dropped+stale |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 3 | typical | 2570 | 97 | 2 | 0 | 0 | 0.25 / 0.18 | 1070 / 0 / 1070 | 1070/1070 | 0/0 | 35/4113 | 21.4 | 77 | 0/10745 |
| 3 | slow3 | 2240 | 100 | 0 | 0 | 0 | 0.26 / 0.18 | 960 / 0 / 960 | 960/960 | 0/0 | 43/3669 | 18.0 | 64 | 0/10833 |
| 4 | typical | 2672 | 90 | 9 | 1 | 0 | 0.25 / 0.18 | 1067 / 1 / 1068 | 1068/1068 | 0/0 | 55/4200 | 20.8 | 78 | 0/10226 |
| 4 | slow3 | 2240 | 100 | 0 | 0 | 0 | 0.26 / 0.18 | 960 / 0 / 960 | 960/960 | 0/0 | 48/3674 | 18.2 | 65 | 0/11309 |

### Hoist swing by viewport (typical + bots, tap sends)

| viewport | hoists | run px mean | peak rad mean / p90 | peak sideways crate travel px mean / p10 / p90 | <0.05 rad % | crate moves < 15 px % | >0.25 rad % |
|---|---|---|---|---|---|---|---|
| iphoneP | 973 | 122 | 0.03 / 0.05 | 17 / 9 / 26 | 97 | 45 | 0.0 |
| iphoneL | 976 | 479 | 0.16 / 0.22 | 35 / 24 / 45 | 0 | 0 | 0.3 |
| ipadL | 924 | 354 | 0.15 / 0.20 | 29 / 19 / 38 | 0 | 2 | 0.0 |
| ipadP | 920 | 120 | 0.06 / 0.09 | 15 / 8 / 22 | 44 | 51 | 0.0 |
| ipad11P | 855 | 124 | 0.05 / 0.07 | 16 / 8 / 26 | 47 | 44 | 0.0 |
| ipad11L | 918 | 387 | 0.15 / 0.20 | 31 / 22 / 40 | 0 | 0 | 0.0 |

_19 s wall · tests/sim/hs_pt4.js_
