# Pip's Windy Treasure — high-speed playtest report (2026-12-26)

Report only: nothing in `game/` was changed. Every number comes from the headless `PWT.World` loaded through `tests/unit/load.js`, with 60 Hz input and 1/120 s physics. Each proposed change was tested by patching the vm copy of `CONFIG` / `ZONE_WIND` (`--set`), never `world.js`.

**Harness (all in `tests/sim/`)**
- `hispeed.js`, extended. It now has these exploit models: `park8` and `park5` (Pip parked, instant serve), `wiggle`, and `kidSpam` (kid4 hands plus `serve()` every frame). It also has new columns: first crate p50/p90 and the share within 10 s, island 1 cleared, coins caught, side-wall hits in a row, and time pinned to a wall.
- `windfeel.js`, new. At every launch it replays the flight off-line twice from the same state: once in the real wind (current ease plus the pending change, as `Bot.windAt` does) and once in a dead calm. It also runs an aim test at every serve and hold.
- `cmpwind.js`, new. It prints the before/after tables.

**Volume**
- Baseline: 17 models × 3 difficulties × 60 seeds × 600 s = 3,060 games.
- NOWIND: 1,080 games.
- Three tuning candidates (A, B, final): about 1,400 games each.
- Easy island 1 check: 1,200 games per variant.
- windfeel: 5 variants × 120 games, about 4,000 to 7,000 launches per variant.
- Total: about 12,000 games.

**Reproduce**
- `node tests/sim/hispeed.js --n 60 --out base.json`
- `node tests/sim/hispeed.js --n 60 --models kid5,kid4,kid3slow,bot0.35,bot0.7,adult,park8,kidSpam,spamTrack --set "$F" --out final.json`
- `node tests/sim/windfeel.js --n 20 --cap 400 [--set "$F"] --out wf.json`
- `node tests/sim/cmpwind.js hispeed shipped=base.json final=final.json` (or `windfeel …`)
- `$F` is the line in §5.

## 1. Player models
| model | what it does |
|---|---|
| bot0.3 … bot0.9 | the shipped `PWT.Bot`: it predicts the wind-bent arc and aims with `previewArc` |
| kid5 | sees the ball 0.35–0.45 s late, follows where the ball *is* (no prediction), overshoots 30 %, hand noise σ 0.45 u. Looks away 1–3 s about every 15 s. In 25 % of cases it never serves (the auto-serve does it) |
| kid4 | 0.42–0.5 s late, overshoots 45 %, σ 0.6 u, looks away 1.5–4 s about every 12 s. Never serves in 40 % of cases |
| kid3slow | stress row: kid4 hands with eyes 0.7–0.8 s late |
| adult | casual adult: 0.22 s late, judges the landing in the wind blowing now, does not aim |
| spamTrack / spamWild / kidSpam | `serve()` every frame, with a perfect-eye tracker / random mashing in x 4…12 / kid4 hands |
| park8 / park5 / wiggle / idle | Pip parked in the middle / at x 5 / swaying ±2.5 u / never touching the screen |
| holdAbuse | an adult who never lets go of a held ball |

## 2. Baseline (shipped values; n = 60 per row, cap 600 s; R1 = the first visit to each island)

### Survival, score, first 10 s
| model | diff | game over | score p10/p50/p90 | 1st crate p50/p90 s · within 10 s | island 1 cleared | coins caught | hearts lost/min |
|---|---|---:|---:|---:|---:|---:|---:|
| bot0.35 | easy | 0 % | 6970/7385/8105 | 1.3/1.9 · 100 % | 100 % | 85 % | 0.00 |
| bot0.9 | easy | 0 % | 8455/9040/9625 | 0.9/1.4 · 100 % | 100 % | 85 % | 0.00 |
| **kid5** | **easy** | **0 %** | 6140/6560/7220 | **3.0/3.8 · 100 %** | **100 %** | 77 % | 0.00 |
| **kid4** | **easy** | **0 %** | 6040/6465/6910 | **3.3/4.0 · 100 %** | **100 %** | 75 % | 0.01 |
| kid3slow | easy | 8 % | 5660/6570/7215 | 3.3/4.0 · 100 % | 98 % | 79 % | 0.14 |
| adult | easy | 0 % | 5195/5700/6270 | 1.1/1.5 · 100 % | 100 % | 84 % | 0.00 |
| bot0.35 | normal | 0 % | 7725/8600/9285 | 1.2/1.7 · 100 % | 100 % | 73 % | 0.10 |
| adult | normal | 98 % (p50 234 s) | 1650/2260/4840 | 1.0/1.1 · 100 % | 100 % | 67 % | 1.76 |
| bot0.35 | hard | 18 % | 3260/8855/9835 | 1.2/1.6 · 100 % | 97 % | 69 % | 1.14 |
| adult | hard | 100 % (p50 72 s) | 240/715/1260 | 1.0/1.1 · 100 % | 62 % | 63 % | 3.18 |
| kid4 | normal / hard | 100 % in 17 / 14 s | 140 / 75 | 3.3 · 100 % | 0 % | 67 % | 9.9 / 12.7 |

**First 10 s on Easy for a child:** the first crate breaks at 3.0–3.3 s p50 and 4.0 s p90, in 100 % of 1,200 kid games. The time is set by the 3 s auto-serve plus about 0.3 s of flight to the bottom row. The first island starts calm for 7–10 s, so the first serve and first crate always happen with no wind. Nothing to fix.

### Island clears (R1): clear rate · clear time p50 [p10–p90] s · hearts lost per visit
| model | diff | Palm Beach | Jungle Cove | Windy Cliffs | Frosty Isle | clears in 45–120 s |
|---|---|---|---|---|---|---:|
| bot0.35 | easy | 100 % · 64 [56–75] · 0 | 100 % · 71 [61–84] · 0 | 100 % · 61 [51–73] · 0 | 100 % · 58 [44–69] · 0 | 97 % |
| bot0.9 | easy | 100 % · 54 · 0 | 100 % · 60 · 0 | 100 % · 50 · 0 | 100 % · 46 · 0 | 83 % |
| kid5 | easy | 100 % · 74 [62–90] · 0 | 100 % · 76 · 0 | 100 % · 72 · 0 | 100 % · 68 · 0 | 100 % |
| kid4 | easy | 100 % · 76 [65–92] · 0 | 100 % · 73 · 0 | 100 % · 75 · 0 | 100 % · 69 · 0 | 99 % |
| kid3slow | easy | 98 % · 69 · 0.07 | 100 % · 77 · 0.12 | 100 % · 73 · 0.12 | 98 % · 68 · 0.19 | 100 % |
| adult | easy | 100 % · 83 · 0 | 100 % · 95 · 0 | 100 % · 81 · 0 | 100 % · 74 · 0 | 100 % |
| bot0.35 | normal | 100 % · 51 · 0.07 | 100 % · 60 · 0.07 | 100 % · 54 · 0.05 | 100 % · 47 · 0.10 | 81 % |
| adult | normal | 100 % · 75 · 0.65 | 95 % · 67 · 0.83 | **72 %** · 72 · **2.96** | **27 %** · 68 · **3.29** | 99 % |
| bot0.35 | hard | 97 % · 48 · 0.77 | 95 % · 54 · 1.03 | 100 % · 49 · 0.73 | 98 % · 45 · 0.93 | 67 % |
| bot0.9 | hard | 100 % · 39 · 0 | 100 % · 44 · 0.02 | 100 % · 37 · 0.03 | 100 % · 34 · 0 | 18 % |

- **Pace:** island times sit in the 45–90 s target for every human-like model on Easy (p50 68–95 s). Strong bots on Hard come in under it (34–44 s), which is fine for an expert.
- **Hearts on Easy:** about 0 per island for kids. The 16-save rope-net does the work: kid4 uses 6.6 / 6.6 / 7.3 / 8.1 net saves per minute.
- **Normal for a casual adult:** the wall is Cliffs and Frost. That wall is **identical with the wind switched off** (NOWIND: 75 % / 29 %, 3.12 / 2.80 hearts), so the wind does not cause it.

### Exploits and soft-locks (all 3,060 games)
| check | worst seen | verdict |
|---|---|---|
| longest stretch with no crate hit | 12.6 s (p50 per game 8–9 s; anti-stall starts at 3 s) | OK, no stall |
| ceiling hits in a row | 2 | no ceiling loop |
| side-wall hits in a row with no crate or sail between | 4 | **no endless wind-driven wall rally** |
| ball pinned against a wall by the wind | 0.83 s (shipped), 0.77 s (final tuning); NOWIND had 2.7 s, so it is not the wind | OK |
| ball resting (< 1 u/s) | 0.43 s (the apex) | OK |
| ball above every crate | 8.2 s (it comes down by gravity, every time) | OK |
| held ball | 1.52 s (auto-release) | OK |
| NaN / Infinity | 0 | OK |
| items unreachable | coins are clamped to x ≥ 0.3 and Pip's catch box reaches x ≤ 0.25 at the wall, so every coin is catchable. A perfect-eye tracker (spamTrack) catches 76 % on Easy; misses come from coins falling while Pip serves the ball | OK |
| **park8** (park in the middle, instant serve) | Easy island 1: 62 %, game over p50 at 135 s; Normal: dead in 6 s | not an exploit: it scores 1,320 against 6,500 for a kid |
| idle / wiggle / spamWild | Easy island 1: 53–67 % (the net and the auto-serve carry them) | not an exploit: always worse than playing |
| rapid serve/release (kidSpam, spamTrack) | Easy: same as normal play (100 % island 1, 0 hearts). It only skips the 3 s serve wait | harmless |
| holdAbuse | same as adult; the auto-release caps a hold at 1.5 s | harmless |

## 3. Is the wind felt? (shipped values)
`windfeel.js` replays each launch in the real wind and in calm. Pip width = sail width (Easy 4.2 u, Normal 2.5, Hard 2.1). Reach = w/2 + 0.22: if the landing moves further than that, a Pip who stayed where the calm ball would land misses it. n = 20 games × 400 s per row.

| model | diff | island | landing moved p50/p90 u | moved > 1 u | > ½ Pip | > 1 Pip | still Pip would miss | changes WHICH crate is hit first | coin drift p50/p90 u | dotted-arc lean p50 u |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| kid4 | easy | beach | 0.10/0.61 | 4 % | 3 % | 1 % | 2 % | 2 % | 0.34/0.66 | 0.01 |
| kid4 | easy | cliffs | 0.23/1.75 | 22 % | 7 % | 3 % | 5 % | 9 % | 0.86/1.64 | 0.02 |
| bot0.5 | easy | beach | 0.10/0.63 | 4 % | 2 % | 1 % | 2 % | 4 % | 0.32/1.04 | 0.04 |
| bot0.5 | easy | cliffs | 0.15/1.56 | 16 % | 5 % | 2 % | 5 % | 8 % | 0.87/2.01 | 0.05 |
| bot0.5 | normal | beach | 0.15/0.90 | 9 % | 6 % | 3 % | 5 % | 4 % | 0.59/1.37 | 0.05 |
| bot0.5 | normal | jungle | 0.18/1.69 | 17 % | 14 % | 7 % | 12 % | 9 % | 0.93/1.84 | 0.04 |
| bot0.5 | normal | cliffs | 0.23/2.06 | 22 % | 18 % | 7 % | 15 % | 11 % | 1.29/2.48 | 0.05 |
| bot0.5 | normal | frost | 0.11/1.45 | 13 % | 12 % | 6 % | 10 % | 9 % | 1.03/2.15 | 0.03 |
| bot0.5 | hard | cliffs | 0.28/2.01 | 23 % | 22 % | 9 % | 18 % | 12 % | 1.66/2.94 | 0.06 |

Aim test: at every serve or hold, for every target crate, Pip was aimed once with the dotted arc the game shows (wind-bent) and once with a calm arc. Both shots were then flown in the real wind. Target hit rate, wind arc vs calm arc: Easy 59–99 % vs 59–98 %, Normal 87–98 % vs 87–97 %. **That is the same within 1–2 points in every cell**, and the best Pip x differs by 0.0–0.1 u.

**Verdict: the wind is visible but barely felt.**
1. **Most flights are too short for the wind to act.** A launch reaches the bottom row (y 4.08) in about 0.35–0.45 s. Sideways drift is ax·t²/2, which there is about 0.02 u. The full-flight drift in MECHANICS §1 (1–3 u) only happens on the rare flights that rise to the apex and come back untouched. So the landing spot moves by p50 0.10–0.28 u, and by more than 1 u in only 4 % (Palm Beach) to 23 % (Cliffs) of launches. It moves by more than one Pip width in only **1–3 % of launches on Easy** and 3–9 % on Normal/Hard.
2. **The dotted aim arc cannot show the wind.** It stops at the first crate after about 0.4–0.8 s. Its lean from the calm arc is p50 0.01–0.06 u, about 1 px on a phone. Aiming with or without the wind gives the same hit rate.
3. **It costs nothing, even on Easy.** Wind on/off/×1.5/×2 changes no clear rate, heart count or island time beyond seed noise for any model (§2; NOWIND rows). A child follows the ball where it is, and the 4.2 u sail plus the net absorb any drift.
4. **Where it can be felt is the coins.** Coins fall 1.4–2 s, long enough for the wind to act. But with `ITEM_WIND_K = 3` they drift only p50 0.3–0.9 u on Easy, which is tiny against the 4.7 u catch box.

## 4. Tuning candidates (re-simulated with runtime patches)
| variant | change | result |
|---|---|---|
| ×2 (`WINDx=2`) | every biome max ×2 | Normal cliffs: landing > 1 u in 35 % of launches, > 1 Pip in 15 %. But full-flight drift reaches 5.8 u on Normal cliffs, beyond DESIGN's 2–3.5 u bound. Rejected |
| B | max 0.45/0.85/1.2/1.0, WIND_MIN 0.7, ITEM_WIND_K 4.5, easy windK 0.6 | felt about as much as ×2, but cliffs drift 4.4 u and Easy only 10 % gentler than Normal (breaks the "Easy < 0.85 × Normal" contract). Rejected |
| A | max 0.45/0.7/0.95/0.85, WIND_MIN 0.7, ITEM_WIND_K 4.5, easy windK 0.6 | good, but Easy 0.6 breaks the "Easy ≥ 15 % gentler" contract |
| **final** | **A with cliffs 0.93 and easy windK 0.55** | keeps every DESIGN bound (below) |

## 5. Proposed changes (exact)

```js
// world.js CONFIG
WIND_MIN: 0.7,          // was 0.5 — the weakest breeze is 2× stronger on Palm Beach Easy (0.09 → 0.17 u/s²), so every non-calm wind reads
ITEM_WIND_K: 4.5,       // was 3 — coins and bubbles drift ≈ 1.5× more: where the wind is really felt (a 1.4–2 s fall)
DIFF.easy.windK: 0.55,  // was 0.5 — Easy feel 0.120 vs Normal 0.145 = 0.82 × (still ≥ 15 % gentler)

// world.js ZONE_WIND (max only; every / calm unchanged)
{ max: 0.45, ... },  // Palm Beach  — was 0.35
{ max: 0.7,  ... },  // Jungle Cove — was 0.55
{ max: 0.93, ... },  // Windy Cliffs — was 0.8  (Normal full-flight drift 3.40 u, under the 3.5 u bound)
{ max: 0.85, ... },  // Frosty Isle — was 0.65
```
`--set` string: `ZONE_WIND.0.max=0.45,ZONE_WIND.1.max=0.7,ZONE_WIND.2.max=0.93,ZONE_WIND.3.max=0.85,WIND_MIN=0.7,ITEM_WIND_K=4.5,DIFF.easy.windK=0.55`

No LAYOUTS change is needed: no island is a wall, and no crate is unreachable.

### New drift table (full flight at u = 1, Δx = 4·H·windK·max/gBase), for MECHANICS §1
| diff | beach | jungle | cliffs | frost |
|---|---:|---:|---:|---:|
| easy | 0.96 → **1.36** u | 1.51 → **2.11** | 2.19 → **2.80** | 1.78 → **2.56** |
| normal | 1.28 → **1.64** | 2.01 → **2.56** | 2.92 → **3.40** | 2.37 → **3.10** |
| hard | 1.28 → **1.65** | 2.01 → **2.56** | 2.93 → **3.41** | 2.38 → **3.11** |

The order beach < jungle < frost < cliffs, Easy < 0.85 × Normal, and everything ≤ 3.5 u all still hold.

### Before → after: wind felt (`windfeel.js`, n = 20 × 400 s)
| model | diff | island | landing moved p90 u | moved > 1 u | > ½ Pip | > 1 Pip | still Pip would miss | first crate changed | coin drift p50/p90 u |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| kid4 | easy | beach | 0.61 → 1.09 | 4 → 12 % | 3 → 4 % | 1 → 2 % | 2 → 4 % | 2 → 5 % | 0.34/0.66 → 0.77/1.15 |
| kid4 | easy | jungle | 1.45 → 2.05 | 13 → 19 % | 8 → 10 % | 5 → 7 % | 7 → 9 % | 5 → 8 % | 0.41/0.80 → 1.03/1.65 |
| kid4 | easy | cliffs | 1.75 → 2.26 | 22 → 26 % | 7 → 13 % | 3 → 3 % | 5 → 9 % | 9 → 12 % | 0.86/1.64 → 1.54/2.48 |
| kid4 | easy | frost | 1.32 → 2.56 | 15 → 25 % | 7 → 14 % | 4 → 6 % | 6 → 12 % | 6 → 10 % | 0.48/1.03 → 1.28/1.97 |
| bot0.5 | normal | beach | 0.90 → 1.31 | 9 → 15 % | 6 → 12 % | 3 → 4 % | 5 → 8 % | 4 → 8 % | 0.59/1.37 → 1.15/2.00 |
| bot0.5 | normal | jungle | 1.69 → 2.32 | 17 → 21 % | 14 → 19 % | 7 → 9 % | 12 → 17 % | 9 → 11 % | 0.93/1.84 → 1.93/3.08 |
| bot0.5 | normal | cliffs | 2.06 → 2.91 | 22 → 28 % | 18 → 24 % | 7 → 13 % | 15 → 21 % | 11 → 12 % | 1.29/2.48 → 2.43/4.47 |
| bot0.5 | normal | frost | 1.45 → 2.43 | 13 → 18 % | 12 → 16 % | 6 → 9 % | 10 → 15 % | 9 → 12 % | 1.03/2.15 → 2.50/4.13 |
| bot0.5 | hard | cliffs | 2.01 → 2.87 | 23 → 31 % | 22 → 30 % | 9 → 17 % | 18 → 25 % | 12 → 14 % | 1.66/2.94 → 2.65/5.57 |

What changes:
- On Normal/Hard the wind now moves the landing past Pip's reach in 8–25 % of launches (was 5–18 %).
- On Normal/Hard a coin drifts p50 1.2–2.9 u (was 0.6–1.7), so it has to be read.
- On Easy the landing moves by more than 1 u 1.2–3× as often. But it rarely leaves the 4.2 u sail (> 1 Pip: 2–7 %), and the rope-net catches the rest.

### Before → after: does it hurt? (`hispeed.js`, n = 60 × 600 s; Easy island 1 also n = 300)
| model | diff | game over | island 1 cleared | R1 clear % beach/jungle/cliffs/frost | R1 clear p50 s | hearts lost per visit | coins caught |
|---|---|---:|---:|---|---|---|---:|
| **kid5** | **easy** | 0 → 0 % | **100 → 100 %** (n = 300: 100 → 100) | 100/100/100/100 → same | 74/76/72/68 → 76/75/75/67 | 0/0/0/0 → 0/0/0/0 | 77 → 76 % |
| **kid4** | **easy** | 0 → 0 % | **100 → 100 %** (n = 300: 100 → 100) | 100/100/100/100 → same | 76/73/75/69 → 77/77/78/72 | 0/0/0/0 → 0/0/0/0 | 75 → 74 % |
| kid3slow | easy | 8 → 7 % | 98 → 98 % (n = 300: 99 → 99) | 98/100/100/98 → 98/100/100/100 | 69/77/73/68 → 74/74/71/66 | 0.07/0.12/0.12/0.19 → 0.08/0.07/0.02/0.02 | 79 → 77 % |
| kidSpam | easy | 0 → 0 % | 100 → 100 % | 100 ×4 → same | 68/69/62/60 → 67/71/64/59 | ≈ 0 → ≈ 0 | 77 → 76 % |
| adult | easy | 0 → 0 % | 100 → 100 % | 100 ×4 → same | 83/95/81/74 → 84/92/84/73 | 0 → 0 | 84 → 84 % |
| bot0.35 | easy | 0 → 0 % | 100 → 100 % | 100 ×4 → same | 64/71/61/58 → 65/75/61/59 | 0 → 0 | 85 → 85 % |
| bot0.35 | normal | 0 → 0 % | 100 → 100 % | 100 ×4 → same | 51/60/54/47 → 53/60/55/46 | 0.07/0.07/0.05/0.10 → 0.08/0.17/0.07/0.03 | **73 → 69 %** |
| bot0.7 | normal | 0 → 0 % | 100 → 100 % | 100 ×4 → same | 46/54/44/39 → 46/54/45/40 | 0 → 0 | **76 → 72 %** |
| adult | normal | 98 → 100 % | 100 → 100 % | 100/95/72/27 → 100/98/75/43 | 75/67/72/68 → 74/67/72/66 | 0.65/0.83/2.96/3.29 → 0.53/0.80/2.92/3.05 | **67 → 63 %** |
| bot0.35 | hard | 18 → 22 % | 97 → 95 % | 97/95/100/98 → 95/93/98/98 | 48/54/49/45 → 48/54/49/44 | 0.77/1.03/0.73/0.93 → 0.83/1.07/0.72/0.62 | **69 → 63 %** |
| bot0.7 | hard | 0 → 0 % | 100 → 100 % | 100 ×4 → same | 44/53/40/40 → 42/50/40/37 | 0.05/0.13/0.08/0.07 → 0.05/0.07/0.07/0.08 | **72 → 64 %** |
| adult | hard | 100 → 100 % | 62 → 50 % | 62/11/0 → 50/10/0 | – | 2.17/2.38/2.25 → 2.35/2.30/2.67 | 63 → 62 % |
| park8 | easy | 100 → 98 % | 62 → 60 % | 62/46/53/78 → 60/42/73/73 | – | ≈ same | 63 → 61 % |

- **Easy stays a sure thing for a 4–6-year-old.** Island 1 is 100 % clearable for kid5 and kid4 (600 of 600 games each), with zero hearts lost on any island. The first crate still breaks at 3.0–3.3 s p50 in calm (level 0 still starts calm). Island times stay in 67–84 s.
- **The wind now bites a little on Normal/Hard, through the coins:** coin catch goes down 4–8 points for every competent model. Clears and hearts move only within noise. The one real drop is the casual adult on Hard, island 1: 62 → 50 %. That is a Hard-mode adult with no aiming, and it is acceptable for Hard.
- Stalls and exploits are unchanged: no-crate max 12.6 s, side-wall run max 3, pinned to a wall max 0.77 s, no NaN.

## 6. Other notes (outside CONFIG; for the integrator)
1. **The aim arc's lean is invisible (p50 ≤ 0.1 u)** even with the new tuning, because it stops at the first crate. If the arc should *teach* the wind, the renderer could draw it on past the first contact as a fainter tail to 1.6 s, or draw a faint calm "ghost" arc beside it. That is a render change, not a world change; `previewArc` is pure and already takes `maxT`.
2. **Unit tests to update with the tuning** (`tests/unit/run.js`):
   - "wind strength 0.5–1 × max" becomes 0.7–1 × max.
   - The coin-drift bound "0.5–1.1 u/s in the windiest Normal" becomes about 0.8–1.9 u/s (K·ax/k = 4.5·1.09/2.73 ≈ 1.8 u/s on round-1 cliffs).
   - "windiest Normal 2–3.5 u" still passes (3.40).
   - "Easy < 0.85 × Normal" still passes (0.82).
3. Update the docs to match: the MECHANICS §1 tables, and the `ITEM_WIND_K` comment in world.js (now drift ≈ 1.4 u/s on Normal, ≈ 0.8 u/s on Easy).
4. With `WIND_MIN 0.7` and `WIND_GUST 0.8` the "breeze" label covers only 0.7–0.8 × max, so about 2 in 3 winds will read "Gust!" (it was 3 in 5). If both words should show about equally, raise `WIND_GUST` to 0.85. This is cosmetic: it changes no physics and was not simulated.
