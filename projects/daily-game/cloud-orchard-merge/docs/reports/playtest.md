# Drizzle's Deep Orchard — high-speed playtest report

Date: 2026-12-27. Tester: high-speed playtest agent (report-only: nothing in `game/` was edited).
Simulator: `tests/sim/playtest.js` (node, no browser). Reproduce:

```
node tests/sim/playtest.js --games 400                 # current CONFIG ("base")
node tests/sim/playtest.js --games 400 --patch rec     # with the recommended CONFIG patch (monkey-patched in the vm)
node tests/sim/playtest.js --games 120 --diff normal --set '{"GOAL.normal":[5,10,10,10]}'   # ad-hoc sweeps
```

## 1. Method

- `tests/unit/load.js` loads `rng.js`, `world.js`, `bot.js` into a node vm. Each game is a real `DDO.World` driven with `update(0.1)` (12 fixed steps of 1/120 s) between plantings, so every drop, bounce, hop, harvest shake, clear and Mo dig plays out at full timing; only the "thinking" time is skipped.
- 23 player × difficulty configurations × 400 seeds = **9 200 games per CONFIG** (≈ 1.5 M plantings), cap 600 plantings per game; plus long runs (10 games × 5 000 plantings for every Easy player and the perfect bot on all difficulties) to look for degenerate states over many laps.
- Players:
  - **bot 0.3 / 0.6 / 0.8 / 1.0** — the game's own `DDO.Bot` (`choose()` called directly).
  - **kidBot** — the game's own 5-year-old model (`{kid: true}`: 40 % next to a match, 45 % next to any piece, 15 % anywhere).
  - **kid** (a, written here, weaker in the way the brief describes): 55 % next to a matching piece, 15 % next to any piece, **30 % anywhere**, ignores `next`, treats a rainbow as "a piece".
  - **casual** (b): greedy one step — the best immediate merge (apples > merges > points), else next to the most equal pieces, else random. Ignores `next`.
  - **spam** (c): always the first empty square (bottom-left, row by row).
  - **hoard** (c): the perfect bot, but whenever the vine is at ×2+ it plants `DRY_LIMIT` non-merging pieces on purpose to wilt a flower, trying to farm the "new flower → rainbow" gift.
  - **farm** (c): never makes a tree — merges seeds/sprouts/pebbles only, to farm points without progressing.
  - **top** (d): careless child who fills the topmost row with room first, random column.
- Human time per zone = placements × **2.5 s** + the world time from the zone's first planting to `levelUp` (all CONFIG animations incl. `CLEAR_T`). Measured animation time is 1.1–1.45 s per planting, so one planting ≈ 3.7–3.9 s for a human.
- Checks on every planting/game (counted as bugs): exactly one `place`, `dropStart`, `land` per planting; back to `aim`/`over` within 120 s of world time; never a full board in `aim`; `gameOver` ⇔ phase `over` ⇔ board full; score never decreases; score = Σ merge + harvest + crystal event points; `stats.merges` = merge events; `rescue` always has cells; bot never sets `error`.

## 2. Findings in one paragraph

No bugs or degenerate states: in ≈ 19 000 games (≈ 3.3 M plantings incl. sweeps and the 5 000-planting runs) the phase never stuck, every planting produced exactly one place/dropStart/land, the board was never full in `aim`, game over only ever happened on a full board, and the score always equalled the sum of the event points. The kid targets are met with room to spare (Easy: first merge ≤ 3 plantings 96–98 %, zone 1 cleared 100 %). Normal good play (bot 0.8) reaches zone 4 (median) and Hard is harder (bot 0.8 zone 2, bot 1.0 zone 3) without being hopeless. No exploit gives runaway scores — the rainbow-hoard and "never harvest" strategies score **far less** than plain good play. The vine twist is real: a good player makes 77–89 % of merges at ×2 or more on Normal. **The one target that is missed is zone length**: on Normal a casual player needs 93/109/126/125 s per zone and on Hard 137–186 s (target 45–90 s), because a basket of 10–12 apples needs two (Hard: ~2.5) trees and each tree costs ≈ 11–13 plantings from a fresh board. A kid on Easy spends ≈ 110–115 s on every zone before seeing the first basket fill.

## 3. Results — current CONFIG → recommended CONFIG (400 games each, cap 600 plantings)

"zone" = 1-based zone reached; pl/zone = mean plantings per cleared zone; human s/zone = pl × 2.5 s + animation.

| player | diff | first merge ≤3 | clears z1 | reaches z2 | median zone (p90) | score median / p90 | pl/zone z1–z4 | human s/zone z1–z4 |
|---|---|---|---|---|---|---|---|---|
| kidBot | easy | 98% → 98% | 100% → 100% | 100% → 100% | 16 (17) → 17 (18) | 57880 / 72200 → 56460 / 71165 | 31/32/33/33 → 19/32/33/33 | 114/119/124/125 → 74/118/121/124 |
| kid | easy | 96% → 96% | 100% → 100% | 100% → 100% | 16 (18) → 18 (19) | 73380 / 91155 → 73035 / 88440 | 29/31/31/31 → 19/31/31/30 | 110/116/115/114 → 71/115/117/113 |
| kid | normal | 92% → 92% | 100% → 100% | 46% → 44% | 2 (3) → 2 (3) | 5065 / 9870 → 2960 / 7585 | 38/36/33/25 → 19/32/30/34 | 142/136/123/93 → 72/119/114/129 |
| casual | easy | 100% → 100% | 100% → 100% | 100% → 100% | 22 (23) → 23 (24) | 156665 / 164430 → 156115 / 163570 | 19/19/19/19 → 11/19/19/19 | 75/74/75/75 → 43/75/75/74 |
| casual | normal | 100% → 100% | 100% → 100% | 95% → 93% | 6 (8) → 6 (10) | 33640 / 63125 → 31320 / 65660 | 24/28/33/33 → 11/25/28/28 | 93/109/126/125 → 44/97/107/110 |
| casual | hard | 100% → 100% | 100% → 100% | 53% → 80% | 3 (4) → 4 (7) | 15760 / 43470 → 20640 / 52985 | 37/44/47/49 → 24/30/34/36 | 137/169/179/186 → 92/116/129/137 |
| top | easy | 26% → 26% | 100% → 100% | 100% → 100% | 13 (14) → 14 (15) | 35040 / 40630 → 33310 / 39980 | 37/41/42/41 → 23/41/42/42 | 133/146/150/147 → 81/147/150/150 |
| spam | easy | 81% → 81% | 100% → 100% | 100% → 100% | 15 (16) → 15 (17) | 43540 / 53680 → 41800 / 53600 | 33/36/36/36 → 20/36/35/37 | 126/134/134/135 → 77/135/133/137 |
| spam | normal | 76% → 70% | 98% → 100% | 17% → 19% | 2 (3) → 2 (3) | 3305 / 5610 → 1850 / 4195 | 40/38/35/– → 19/35/26/– | 149/144/130/– → 74/132/100/– |
| hoard | normal | 100% → 100% | 100% → 100% | 86% → 84% | 4 (6) → 4 (7) | 6325 / 13505 → 5335 / 13030 | 28/34/35/36 → 11/31/31/32 | 106/130/134/135 → 46/119/118/123 |
| farm | easy | 100% → 100% | 100% → 100% | 100% → 100% | 15 (16) → 15 (16) | 28010 / 31470 → 27095 / 30140 | 37/38/38/38 → 33/38/38/38 | 136/138/139/138 → 120/138/140/138 |
| bot 0.3 | easy | 85% → 85% | 100% → 100% | 100% → 100% | 15 (16) → 16 (17) | 55530 / 67480 → 54040 / 67295 | 31/32/33/33 → 20/33/33/34 | 116/119/124/121 → 75/122/122/125 |
| bot 0.3 | normal | 66% → 66% | 100% → 100% | 41% → 37% | 2 (3) → 2 (3) | 4640 / 8820 → 2735 / 7170 | 36/37/36/39 → 18/33/29/28 | 132/140/133/145 → 68/124/112/110 |
| bot 0.3 | hard | 58% → 58% | 100% → 100% | 2% → 9% | 2 (2) → 2 (2) | 3850 / 7390 → 2790 / 5930 | 47/42/–/– → 34/32/37/– | 174/158/–/– → 125/120/141/– |
| bot 0.6 | easy | 98% → 98% | 100% → 100% | 100% → 100% | 18 (19) → 19 (20) | 105610 / 118090 → 104700 / 117595 | 24/26/26/26 → 15/26/26/26 | 93/98/97/99 → 58/100/97/97 |
| bot 0.6 | normal | 88% → 87% | 100% → 100% | 74% → 69% | 3 (4) → 3 (6) | 8750 / 23335 → 5670 / 19300 | 30/35/36/34 → 14/31/31/30 | 111/132/138/128 → 53/119/119/116 |
| bot 0.6 | hard | 76% → 76% | 100% → 100% | 13% → 25% | 2 (3) → 2 (3) | 6015 / 13510 → 3825 / 13130 | 41/41/46/– → 28/33/34/37 | 151/157/175/– → 106/126/130/141 |
| bot 0.8 | easy | 100% → 100% | 100% → 100% | 100% → 100% | 20 (21) → 21 (22) | 133035 / 143000 → 132700 / 142305 | 22/22/22/22 → 12/21/22/22 | 83/83/84/84 → 49/83/85/86 |
| bot 0.8 | normal | 99% → 99% | 100% → 100% | 90% → 83% | 4 (6) → 4 (7) | 16760 / 38705 → 12390 / 31490 | 27/32/34/33 → 12/29/29/29 | 100/122/129/126 → 48/109/113/111 |
| bot 0.8 | hard | 96% → 96% | 100% → 100% | 29% → 50% | 2 (3) → 2 (4) | 9070 / 24560 → 7730 / 25540 | 38/44/47/61 → 26/33/35/39 | 141/169/179/229 → 98/125/135/149 |
| bot 1.0 | easy | 100% → 100% | 100% → 100% | 100% → 100% | 23 (24) → 24 (25) | 164850 / 173420 → 166840 / 173760 | 17/18/17/18 → 9/17/17/17 | 70/71/70/71 → 39/70/69/70 |
| bot 1.0 | normal | 100% → 100% | 100% → 100% | 98% → 98% | 7 (10) → 7 (11) | 41285 / 79705 → 34865 / 70880 | 22/27/31/32 → 10/25/27/26 | 87/107/120/126 → 40/100/104/103 |
| bot 1.0 | hard | 100% → 100% | 100% → 100% | 62% → 79% | 3 (6) → 4 (9) | 20505 / 62950 → 26275 / 73595 | 33/42/47/49 → 23/29/34/34 | 129/161/180/191 → 90/114/133/132 |

| player | diff | ≤3 free: games / plantings | Mo per game | rainbows /100 pl | crystals /100 pl | merges at ×1/×2/×3/×4/×5 | merges ≥×2 | plantings at ≥×2 | wilts /100 pl | strays per zone z2–z4 | anim s/pl |
|---|---|---|---|---|---|---|---|---|---|---|---|
| kidBot | easy  | 16% / 0% | 0.0 | 3.1 | 0.1 | 35/31/21/10/3 | 65% | 70% | 12.6 | 0.0/0.0/0.0 | 1.21 |
| kid | easy  | 3% / 0% | 0.0 | 3.2 | 0.1 | 23/27/26/18/7 | 77% | 81% | 12.1 | 0.0/0.0/0.0 | 1.23 |
| kid | normal  | 100% / 10% | 1.0 | 3.0 | 2.5 | 58/28/11/3/1 | 42% | 48% | 12.9 | 15.1/18.6/15.0 | 1.18 |
| casual | easy  | 0% / 0% | 0.0 | 2.1 | 0.3 | 3/2/9/43/43 | 97% | 98% | 8.3 | 0.0/0.0/0.0 | 1.32 |
| casual | normal  | 100% / 5% | 1.0 | 3.5 | 6.4 | 12/13/18/31/26 | 88% | 90% | 10.3 | 14.4/21.1/24.4 | 1.27 |
| casual | hard  | 100% / 4% | 0.0 | 3.5 | 8.2 | 20/16/17/24/24 | 80% | 83% | 10.5 | 26.9/34.9/37.3 | 1.22 |
| top | easy  | 85% / 1% | 0.7 | 1.6 | 0.0 | 66/26/7/1/0 | 34% | 40% | 13.2 | 0.0/0.0/0.0 | 1.06 |
| spam | easy  | 88% / 2% | 1.0 | 2.4 | 0.0 | 51/30/13/5/1 | 49% | 53% | 12.5 | 0.0/0.0/0.0 | 1.23 |

### Board pressure, Mo, rainbows, multiplier, strays (current CONFIG, then the recommended one)

| player | diff | ≤3 free: games / plantings | Mo per game | rainbows /100 pl | crystals /100 pl | merges at ×1/×2/×3/×4/×5 (%) | merges ≥×2 | plantings at ≥×2 | wilts /100 pl | strays per zone z2–z4 | anim s/pl |
|---|---|---|---|---|---|---|---|---|---|---|---|
| kidBot | easy | 16% / 0% | 0.0 | 3.1 | 0.1 | 35/31/21/10/3 | 65% | 70% | 12.6 | 0.0/0.0/0.0 | 1.21 |
| kid | easy | 3% / 0% | 0.0 | 3.2 | 0.1 | 23/27/26/18/7 | 77% | 81% | 12.1 | 0.0/0.0/0.0 | 1.23 |
| kid | normal | 100% / 10% | 1.0 | 3.0 | 2.5 | 58/28/11/3/1 | 42% | 48% | 12.9 | 15.1/18.6/15.0 | 1.18 |
| casual | easy | 0% / 0% | 0.0 | 2.1 | 0.3 | 3/2/9/43/43 | 97% | 98% | 8.3 | 0.0/0.0/0.0 | 1.32 |
| casual | normal | 100% / 5% | 1.0 | 3.5 | 6.4 | 12/13/18/31/26 | 88% | 90% | 10.3 | 14.4/21.1/24.4 | 1.27 |
| casual | hard | 100% / 4% | 0.0 | 3.5 | 8.2 | 20/16/17/24/24 | 80% | 83% | 10.5 | 26.9/34.9/37.3 | 1.22 |
| top | easy | 85% / 1% | 0.7 | 1.6 | 0.0 | 66/26/7/1/0 | 34% | 40% | 13.2 | 0.0/0.0/0.0 | 1.06 |
| spam | easy | 88% / 2% | 1.0 | 2.4 | 0.0 | 51/30/13/5/1 | 49% | 53% | 12.5 | 0.0/0.0/0.0 | 1.23 |
| spam | normal | 100% / 11% | 1.0 | 2.3 | 1.5 | 73/22/4/1/0 | 27% | 30% | 12.6 | 15.3/16.5/– | 1.18 |
| hoard | normal | 100% / 7% | 1.0 | 2.1 | 4.1 | 89/10/1/0/0 | 11% | 38% | 13.8 | 15.4/19.4/23.4 | 1.25 |
| farm | easy | 97% / 1% | 0.4 | 2.7 | 0.1 | 77/21/2/0/0 | 23% | 27% | 12.3 | 0.0/0.0/0.0 | 1.13 |
| bot 0.3 | easy | 4% / 0% | 0.0 | 2.6 | 0.1 | 37/33/20/8/2 | 63% | 67% | 12.7 | 0.0/0.0/0.0 | 1.20 |
| bot 0.3 | normal | 100% / 11% | 1.0 | 2.8 | 2.8 | 60/27/10/3/1 | 40% | 42% | 12.6 | 16.1/19.8/24.5 | 1.17 |
| bot 0.3 | hard | 100% / 6% | 0.0 | 2.9 | 2.8 | 62/26/9/2/1 | 38% | 38% | 12.4 | 22.6/–/– | 1.13 |
| bot 0.6 | easy | 0% / 0% | 0.0 | 2.9 | 0.1 | 9/17/27/30/17 | 91% | 93% | 11.1 | 0.0/0.0/0.0 | 1.27 |
| bot 0.6 | normal | 100% / 9% | 1.0 | 3.5 | 4.9 | 39/27/18/11/5 | 61% | 64% | 12.3 | 15.8/22.1/24.7 | 1.22 |
| bot 0.6 | hard | 100% / 6% | 0.0 | 3.6 | 4.8 | 44/28/15/9/4 | 56% | 57% | 12.2 | 23.5/30.3/– | 1.18 |
| bot 0.8 | easy | 0% / 0% | 0.0 | 2.7 | 0.1 | 4/7/20/39/31 | 96% | 97% | 9.6 | 0.0/0.0/0.0 | 1.31 |
| bot 0.8 | normal | 100% / 7% | 1.0 | 3.8 | 6.0 | 23/21/22/21/12 | 77% | 80% | 11.6 | 15.3/21.3/22.9 | 1.25 |
| bot 0.8 | hard | 100% / 5% | 0.0 | 3.8 | 6.6 | 33/24/17/16/11 | 67% | 69% | 11.7 | 25.8/33.5/38.5 | 1.21 |
| bot 1.0 | easy | 0% / 0% | 0.0 | 2.4 | 0.3 | 2/2/9/42/44 | 98% | 99% | 8.4 | 0.0/0.0/0.0 | 1.44 |
| bot 1.0 | normal | 100% / 4% | 1.0 | 3.4 | 6.8 | 11/13/18/31/27 | 89% | 91% | 10.7 | 13.7/19.6/23.6 | 1.35 |
| bot 1.0 | hard | 100% / 3% | 0.0 | 3.2 | 9.0 | 17/15/17/26/26 | 83% | 85% | 10.7 | 24.5/32.8/37.7 | 1.31 |
| kidBot | easy (rec) | 17% / 0% | 0.0 | 3.2 | 0.1 | 35/31/20/10/3 | 65% | 69% | 12.7 | 0.0/0.0/0.0 | 1.22 |
| kid | easy (rec) | 2% / 0% | 0.0 | 3.3 | 0.1 | 23/27/25/18/7 | 77% | 81% | 12.1 | 0.0/0.0/0.0 | 1.23 |
| kid | normal (rec) | 100% / 14% | 1.0 | 3.3 | 3.6 | 65/24/8/2/1 | 35% | 39% | 12.8 | 16.3/19.2/27.0 | 1.20 |
| casual | easy (rec) | 0% / 0% | 0.0 | 2.2 | 0.3 | 2/3/9/43/43 | 98% | 99% | 8.2 | 0.0/0.0/0.0 | 1.33 |
| casual | normal (rec) | 100% / 6% | 1.0 | 4.1 | 8.4 | 13/14/18/30/26 | 87% | 89% | 10.5 | 15.9/21.4/21.9 | 1.31 |
| casual | hard (rec) | 100% / 3% | 0.0 | 3.5 | 9.7 | 17/13/17/28/25 | 83% | 85% | 10.5 | 18.8/25.7/30.1 | 1.26 |
| top | easy (rec) | 84% / 1% | 0.7 | 1.6 | 0.0 | 68/25/6/1/0 | 32% | 39% | 13.2 | 0.0/0.0/0.0 | 1.07 |
| spam | easy (rec) | 86% / 2% | 0.9 | 2.4 | 0.0 | 52/29/13/5/1 | 48% | 52% | 12.6 | 0.0/0.0/0.0 | 1.23 |
| spam | normal (rec) | 100% / 16% | 1.0 | 2.4 | 2.4 | 80/16/3/1/0 | 20% | 22% | 12.3 | 16.5/20.5/– | 1.20 |
| hoard | normal (rec) | 100% / 9% | 1.0 | 2.5 | 4.9 | 86/11/2/0/0 | 14% | 37% | 13.7 | 16.4/18.9/20.0 | 1.26 |
| farm | easy (rec) | 99% / 1% | 0.4 | 2.8 | 0.1 | 77/21/2/0/0 | 23% | 27% | 12.3 | 0.0/0.0/0.0 | 1.13 |
| bot 0.3 | easy (rec) | 4% / 0% | 0.0 | 2.7 | 0.1 | 38/32/19/8/2 | 62% | 67% | 12.7 | 0.0/0.0/0.0 | 1.21 |
| bot 0.3 | normal (rec) | 100% / 15% | 1.0 | 3.0 | 4.1 | 67/23/7/2/1 | 33% | 33% | 12.4 | 17.9/20.0/18.0 | 1.19 |
| bot 0.3 | hard (rec) | 100% / 7% | 0.0 | 2.9 | 3.5 | 68/23/7/2/0 | 32% | 32% | 12.2 | 17.8/23.0/– | 1.14 |
| bot 0.6 | easy (rec) | 0% / 0% | 0.0 | 3.0 | 0.1 | 9/16/27/30/17 | 91% | 93% | 11.0 | 0.0/0.0/0.0 | 1.27 |
| bot 0.6 | normal (rec) | 100% / 13% | 1.0 | 3.8 | 6.5 | 45/26/15/9/4 | 55% | 56% | 12.4 | 17.5/21.7/22.1 | 1.24 |
| bot 0.6 | hard (rec) | 100% / 7% | 0.0 | 3.4 | 5.9 | 52/26/13/6/3 | 48% | 48% | 12.6 | 19.1/26.4/27.8 | 1.18 |
| bot 0.8 | easy (rec) | 0% / 0% | 0.0 | 2.8 | 0.2 | 4/7/20/38/31 | 96% | 98% | 9.6 | 0.0/0.0/0.0 | 1.31 |
| bot 0.8 | normal (rec) | 100% / 9% | 1.0 | 4.4 | 7.6 | 29/24/20/17/10 | 71% | 73% | 11.9 | 16.8/21.1/21.4 | 1.28 |
| bot 0.8 | hard (rec) | 100% / 5% | 0.0 | 3.7 | 8.0 | 31/24/18/16/11 | 69% | 69% | 11.8 | 19.3/25.4/31.2 | 1.23 |
| bot 1.0 | easy (rec) | 0% / 0% | 0.0 | 2.4 | 0.3 | 2/2/9/42/45 | 98% | 99% | 8.4 | 0.0/0.0/0.0 | 1.45 |
| bot 1.0 | normal (rec) | 100% / 5% | 1.0 | 4.0 | 8.2 | 12/14/19/29/25 | 88% | 89% | 10.9 | 15.4/19.9/20.4 | 1.38 |
| bot 1.0 | hard (rec) | 100% / 3% | 0.0 | 3.2 | 10.0 | 15/13/17/29/27 | 85% | 86% | 10.7 | 17.9/25.4/27.6 | 1.34 |

Long runs (5 000 plantings, current CONFIG): every Easy player except spam/top/farm is still alive after 5 000 plantings (kid zone ≈ 79, perfect bot ≈ 91, goals grow +2 per lap, score ≈ 1.36 M). Easy is effectively endless by design (no strays, Mo every zone). spam/top die at zone ≈ 39–52 once the lap goals pass ≈ 30 apples. No bug flags in any long run.

## 4. Against the targets

| target | current | recommended |
|---|---|---|
| Easy zone 1 cleared by the kid model ≥ 85 % | kid 100 %, kidBot 100 % ✔ | 100 % ✔ |
| first merge ≤ 3 placements most of the time (Easy kid) | 96 % / 98 % ✔ | 96 % / 98 % ✔ |
| each zone ≈ 45–90 s for a casual player | Easy 74–75 ✔; **Normal 93/109/126/125 ✘; Hard 137/169/179/186 ✘** | Easy 43/75/75/74; Normal **44/97/107/110** (partly); Hard **92/116/129/137** (better, still long) |
| Normal good players reach zone 3–4 | bot 0.8 median 4 ✔ (bot 1.0: 7) | bot 0.8 median 4 ✔ (bot 1.0: 7) |
| Hard harder but not hopeless | bot 0.8 median 2 (29 % reach z2), bot 1.0: 3, casual: 3 ✔ | bot 0.8 2 (50 % reach z2), bot 1.0: 4, casual: 4 ✔ |
| multiplier ≥ ×2 for a meaningful share of a good player's merges | Normal bot 0.8: 77 %, bot 1.0: 89 % ✔ | 71 % / 88 % ✔ |
| no exploit gives runaway scores | ✔ (see §6) | ✔ |

## 5. Recommended CONFIG changes (`game/js/world.js`, CONFIG block lines 77–94)

| key | old → new | why |
|---|---|---|
| `GOAL.easy` | `[10,10,10,10]` → `[5,10,10,10]` | zone 1 is one tree: the kid's first basket arrives in ≈ 19 plantings / ≈ 71 s instead of 29 / 110 s. Later zones unchanged |
| `GOAL.normal` | `[10,10,10,10]` → `[5,10,10,10]` | zone 1 in 44 s for a casual player (was 93 s); a quick first "basket full!" teaches the goal |
| `GOAL.hard` | `[12,12,12,12]` → `[10,10,10,10]` | 12 apples = two trees *and* a bonus group (≈ 2.5 trees); 10 = two trees. Casual zone time 137–186 s → 92–137 s, Hard stays clearly harder than Normal |
| `SPAWN.normal` | `[58,30,12,0] [56,28,9,7] [55,27,8,10] [53,27,8,12]` → `[50,32,18,0] [50,30,13,7] [49,29,12,10] [48,28,12,12]` | more saplings → ≈ 3–5 fewer plantings per tree on Normal (casual z2–z4: −12 to −19 s) |
| `SPAWN.hard` | `[58,30,12,0] [54,27,9,10] [52,26,8,14] [50,26,8,16]` → `[54,30,16,0] [51,28,11,10] [50,26,10,14] [48,26,10,16]` | same, pebble weights unchanged |
| `STRAY.normal` | `[0,0.55,0.8,1]` → `[0,0.75,1,1]` | pays back the easier spawn and the shorter zone 1 so a good player still stops in zone 3–4 (without it bot 0.8 reached zone 6) |
| `STARTER_PEBBLES.normal` | `1` → `2` | same reason; one more lone pebble to work around from zone 2 |

Everything else (STRAY.hard, SMART, RESCUES, multiplier/wilt rules, animation timings) is fine as is.

**Why zones 2–4 on Normal are still ≈ 100–110 s:** the goal is quantised in trees (5 apples per 3-sapling tree, +2 per extra sapling), and each tree costs ≈ 11–13 plantings × ≈ 3.8 s. Goal 5 → one tree ≈ 45 s; goal 6–10 → almost always two trees ≈ 95–110 s (I measured goal 7 and goal 8 with `APPLES_EXTRA` 3: both stay at ≈ 23–27 plantings, because neither the casual player nor the bot builds 4-groups). Goal 5 on every zone gives 43–57 s per zone but then a good Normal player reaches zone 7–11 even with strays at 1.0 per planting, since a 12-planting zone on a fresh board can't fill up. If 45–90 s per zone is a hard requirement, it needs a design change rather than a CONFIG number, e.g. (a) keep the board between zones (pressure carries over), or (b) let a bigger group give a lot more apples (a 4-group tree = a full basket) and show that in the hover preview. I did not simulate those since they need code changes.

Optional, not in the patch: kids see a **wilt every ≈ 8 plantings** (12–13 per 100 plantings for kid/kidBot/bot 0.3 on Easy) — that's a lot of "oops" faces for a 4-year-old. `DRY_LIMIT` 3 → 4 would halve it, but the key is global (it also softens Normal/Hard), so it would need a per-difficulty value in code.

## 6. Exploits

| strategy | result | verdict |
|---|---|---|
| **Rainbow hoard** (wilt on purpose at ×2+, regrow) | 2.1 rainbows / 100 plantings vs 3.4 for the perfect bot; 89 % of its merges at ×1; median score 6 325 vs 41 285 | the "gift only on a new peak for this zone" rule (`world.js:461`) works — hoarding is strictly worse |
| **Never harvest** (merge only low tiers) on Easy | 45–47 pts / planting vs 260–275 for good play; dies after Mo once the board clogs (97–99 % of games reach ≤ 3 free squares) | no farm |
| **Spam first square** | Easy: clears zones (zone 15 at 600 plantings, 85 % alive) at 74 pts/planting; Normal: dies in zone 2 (median), 1 850–3 305 median score | not an exploit — Easy is meant to be unlosable for a child; scores stay 3–4× below good play |
| **Fill from the top** (careless child) | Easy: first merge ≤ 3 only 26 % (median 5 plantings), still clears every zone, Mo used in 70 % of games | fine for Easy; note the first merge is slow if a child ignores the starter pairs |
| Zone-boundary gift reset | `_giftMult = this.mult` on zone entry (`world.js:545`): wilting right before a basket fills lowers the peak, so the next zone gifts again | bounded (≤ 4 gifts per zone), not worth the wilts; no change needed |

Score growth is linear in plantings for every player (perfect bot ≈ 270 pts/planting on Easy over 5 000 plantings); no runaway.

## 7. Bugs and doc issues

- **No game-code bugs found** (all checks in §1 passed in every game).
- `CLAUDE.md` (project root) is stale: it describes the forked brick-breaker ("Pip the hedgehog… wind gusts", wind CONFIG, 57 unit tests) instead of the merge orchard. Worth rewriting before the next session reads it.
- `docs/MECHANICS.md` §6 says "Each zone ≈ 27–40 plantings ≈ 70–100 s at 2.5 s per tap": that leaves out the animation time (≈ 1.2–1.45 s per planting), so real zones are ≈ 35 % longer than the doc says.
