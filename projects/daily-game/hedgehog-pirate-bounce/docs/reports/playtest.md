# Cogsy's Firefly Farm: high-speed playtest report (2026-12-11)

Report only. No game code was changed. All numbers come from the headless `CFF.World`, loaded the way `tests/unit/load.js` does it, and played at 60 Hz input with 1/120 s physics steps.

- **Harness:** `tests/sim/hispeed.js` is new. It adds per-biome records, exploit detectors, runtime CONFIG/ZONE_G patches (`--patch`, `--set`) and a `--out` JSON file. `tests/sim/cmp3.js` is also new and prints per-biome before/after tables.
- **Volume:** about 27,000 games of up to 600 simulated seconds each.
  - Baseline: 12 models × 3 difficulties × 100 seeds = 3,600 games.
  - 4 full patched variants at the same size.
  - 8 smaller probes (7 models × Easy/Normal × 60 seeds).
- **Reproduce:**
  - `node tests/sim/hispeed.js --n 100 --out base.json`
  - `node tests/sim/hispeed.js --n 100 --patch EASY_NET16+PATCH_G115 --set ZONE_G.1=0.75 --out rec.json`
  - `node tests/sim/cmp3.js base.json rec.json --zones 1,2,3`

## Player models
| model | what it does |
|---|---|
| bot0.3 / 0.5 / 0.7 / 0.9 | the shipped `CFF.Bot` at that skill (predicts the parabola and aims with `previewArc`) |
| kid5 | sees the ball 0.35–0.45 s late and puts the finger where the ball *is* (no prediction). Overshoots 30 %, hand noise σ 0.45 u, looks away for 1–3 s about every 15 s. Serves after 0.8–3 s, and 25 % of the time never serves (the auto-serve does it). 30 % of the time it waits for the lantern auto-release |
| kid4 | 0.42–0.5 s late, overshoots 45 %, noise σ 0.6 u, looks away for 1.5–4 s about every 12 s. Serves after 1.2–3.5 s and never serves 40 % of the time. 60 % auto-release |
| kid3slow | stress row: kid4 hands with 0.7–0.8 s eyes, looks away about every 10 s |
| adult | `players.js` casual adult: 0.22 s late, judges where the arc lands (it does not model block bounces), no aiming |
| spamTrack | exploit: calls `serve()` every frame, perfect eyes, finger jittering ±1.5 u around the ball |
| spamWild | exploit: calls `serve()` every frame, finger mashing anywhere in x 4…12 (no tracking) |
| holdAbuse | adult who never lets go of a held ball (always waits the 1.5 s auto-release) |
| idle | never touches the screen |

## Key numbers: baseline (n = 100 seeds per row, cap 600 s; round 1 = the first visit to each biome)

| model | diff | game over | surv p50 s | score p10/p50/p90 | 1st point p50 s | clear % orch/mead/patch/pond | clear p50 s orch/mead/patch/pond | ♥ lost per visit orch/mead/patch/pond | no-block max s |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| bot0.3 | easy | 0% | 600 | 6425/6845/7395 | 1.3 | 100/100/100/100 | 61/73/66/86 | 0/0/0/0 | 14.1 |
| bot0.5 | easy | 0% | 600 | 6835/7385/7970 | 1.2 | 100/100/100/100 | 59/70/64/79 | 0/0/0/0 | 13.9 |
| bot0.7 | easy | 0% | 600 | 7120/7680/8225 | 1.1 | 100/100/100/100 | 56/67/58/75 | 0/0/0/0 | 12.9 |
| bot0.9 | easy | 0% | 600 | 7655/8280/8775 | 1.0 | 100/100/100/100 | 50/64/55/74 | 0/0/0/0 | 13.7 |
| kid5 | easy | 4% | 600 | 5745/6220/6695 | 3.0 | 100/100/**98**/100 | 73/84/72/**95** | 0.00/0.00/**0.69**/0.00 | 13.2 |
| kid4 | easy | 20% | 600 | 5250/5965/6600 | 3.5 | 99/100/**92**/100 | 73/83/79/**92** | 0.08/0.01/**1.30**/0.00 | 13.1 |
| kid3slow | easy | 75% | 310 | 2010/2720/5965 | 3.5 | 90/100/**54**/98 | 70/86/81/98 | 0.52/0.32/**3.19**/0.31 | 12.8 |
| adult | easy | 0% | 600 | 5045/5665/6175 | 1.2 | 100/100/100/100 | 82/95/78/99 | 0/0/0/0 | 13.0 |
| spamTrack | easy | 0% | 600 | 5430/5930/6420 | 0.3 | 100/100/100/100 | 72/86/76/97 | 0/0/0/0 | 14.3 |
| spamWild | easy | 100% | 54 | 405/545/1565 | 0.3 | 23/39/0/- | 60/80/-/- | 2.48/3.04/4.00/- | 10.7 |
| holdAbuse | easy | 0% | 600 | 4670/5385/5915 | 1.2 | 100/100/100/100 | 88/98/83/106 | 0/0/0/0 | 13.0 |
| idle | easy | 100% | 63 | 370/520/1400 | 3.3 | 15/53/0/- | 66/88/-/- | 2.68/2.60/3.75/- | 11.4 |
| bot0.3 | normal | 0% | 600 | 7400/8015/8625 | 1.2 | 100/100/100/100 | 51/60/55/72 | 0.12/0.26/0.16/0.27 | 11.6 |
| bot0.5 | normal | 0% | 600 | 7945/8335/9010 | 1.1 | 100/100/100/100 | 50/60/53/68 | 0.01/0.04/0.03/0.02 | 11.4 |
| bot0.7 | normal | 0% | 600 | 8520/9315/9825 | 1.0 | 100/100/100/100 | 45/55/48/64 | 0/0/0/0 | 11.1 |
| bot0.9 | normal | 0% | 600 | 9390/10050/10565 | 0.9 | 100/100/100/100 | 43/51/45/57 | 0/0/0/0 | 10.4 |
| kid5 | normal | 100% | 18 | 85/160/330 | 2.8 | 0/-/-/- | - | 3.00 | 6.7 |
| kid4 | normal | 100% | 18 | 65/140/350 | 3.3 | 0/-/-/- | - | 3.00 | 7.5 |
| adult | normal | **82%** | 484 | 1770/5100/6320 | 1.1 | 100/100/**68**/100 | 70/79/69/87 | 0.06/0.05/**4.07**/0.06 | 11.3 |
| spamTrack | normal | 0% | 600 | 6015/6715/7160 | 0.3 | 100/100/100/100 | 58/70/59/81 | 0/0/0.01/0 | 11.3 |
| holdAbuse | normal | 87% | 496 | 1685/4950/5950 | 1.1 | 100/100/62/100 | 71/82/71/86 | 0.05/0.05/4.15/0.08 | 12.6 |
| idle | normal | 100% | 14 | 50/75/110 | 3.3 | 0/-/-/- | - | 3.00 | 1.3 |
| bot0.3 | hard | 35% | 600 | 935/7920/8990 | 1.1 | 93/92/93/99 | 48/55/49/66 | 0.94/1.09/**1.37**/1.14 | 10.5 |
| bot0.5 | hard | 0% | 600 | 8315/9135/9690 | 1.0 | 100/100/100/100 | 47/53/47/61 | 0.33/0.35/0.33/0.38 | 10.2 |
| bot0.7 | hard | 0% | 600 | 9245/10030/10555 | 0.9 | 100/100/100/100 | 43/49/45/58 | 0.04/0.08/0.09/0.08 | 10.1 |
| bot0.9 | hard | 0% | 600 | 10305/10915/11510 | 0.9 | 100/100/100/100 | 37/45/42/53 | 0/0/0/0 | 10.1 |
| kid5/kid4 | hard | 100% | 12 | ≈40/80/270 | ≈3 | 0 | - | 3.00 | ≈6 |
| adult | hard | 100% | 142 | 420/1455/2050 | 1.0 | 81/77/**2**/100 | 63/70/71/83 | 1.68/1.53/**3.50**/1.00 | 9.6 |
| spamTrack | hard | 3% | 600 | 6820/7565/8440 | 0.2 | 100/100/100/100 | 51/64/45/71 | 0.15/0.03/1.57/0.00 | 10.8 |
| idle | hard | 100% | 12 | 30/50/80 | 3.3 | 0 | - | 3.00 | 0.9 |

Share of round-1 biome clears that fall in 45–90 s:

| diff | bot0.3 | bot0.5 | bot0.7 | bot0.9 |
|---|---|---|---|---|
| Easy | 88 % | 95 % | 94 % | 90 % |
| Normal | 89 % | 88 % | 75 % | 64 % |
| Hard | 83 % | 74 % | 62 % | 43 % |

On Hard the strong bots clear faster than 45 s. That is fine for experts.

### Gravity feel: are the four biomes distinct?
Mat-to-apex time is `sqrt(2·6.3/g)` with g = gBase · ZONE_G · tempo², and tempo is +4 % per biome. The values below agree with the measured mat-to-mat cycle medians (bot0.7 Easy: 1.53 / 1.93 / 1.07 / 1.75 s, which include block bounces).

| diff | orchard | meadow | patch | pond |
|---|---|---|---|---|
| Easy (now) | 1.66 s | 2.05 s | 1.34 s | 2.20 s |
| Normal (now) | 1.35 | 1.68 | 1.10 | 1.80 |
| Hard (now) | 1.21 | 1.50 | 0.98 | 1.61 |

- **Meadow and pond feel almost the same.** Their apex times differ by only 7 %. The +4 %/biome tempo eats most of the 0.6 vs 0.45 gap (effective g 0.65 vs 0.56).
- **The patch is 19 % quicker than the orchard and the pond 33 % slower.** Those two extremes read clearly.
- Block hits per minute follow the same order. For bot0.7 on Easy: patch 48, orchard 39, meadow 34, pond 30. For kid5 on Easy: 40 / 30 / 28 / 24.

### Is the Pumpkin Patch a spike? Yes, the biggest problem in the game.
- **For young players on Easy, nearly all heart losses happen in the patch.**
  - kid4 loses **1.30** hearts per patch visit against ≤ 0.08 in the other biomes.
  - kid3slow loses 3.19 against ≤ 0.52, and clears the patch only 54 % of the time while clearing the other biomes 90–100 %.
  - kid5 loses 0.69 against 0.
- **Why it happens on Easy:** the Easy hay-net (12 saves per biome) runs out there. kid5 uses 8.1 net saves/min in the patch against 2–4.7/min elsewhere, and the patch takes 72–81 s. A heavy ball bounced back from a low block (y 4.08) reaches the mat in about 0.4 s, which is faster than a 0.4–0.5 s reaction.
- **For adults on Normal:** the patch causes 4.07 hearts lost per visit against ≤ 0.06 elsewhere. It is where 82 % of casual-adult Normal games end. On Hard the adult clears it 2 % of the time.

### Is the moon pond boring or too slow? A bit slow for kids, not broken.
- It is the slowest biome for every model: p50 for bots on Easy is 74–86 s, kid5 95 s, kid4 92 s, adult 99 s.
- It has the fewest block hits per minute (24/min for kid5).
- It is also the safest: 0 hearts lost on Easy.
- For child models it is the one biome that misses the 45–90 s goal. Most of the slowness is the long floaty flight. The duck layout (35 blocks, the fewest) is not the cause.

### Stalls and exploits: none found
- **Longest gap without a block hit, any model, any difficulty:** 14.3 s (spamTrack, Easy). The p50 is ≈ 10.5 s on Easy and ≈ 9 s on Normal.
  - Every game has one such drought: the hunt for the last 1–3 blocks.
  - The anti-stall (3 s, ballistic solve) keeps it bounded. No run ever exceeded 15 s.
- **Ball resting on a block top:** never seen.
  - The longest time a free ball moved slower than 1 u/s is 0.77 s. That is the apex of a near-vertical Easy arc, as expected.
  - `MIN_TOP_VY` works, and blocks break on contact anyway.
- **Ball stuck between the ceiling and the blocks:**
  - At most 9 ceiling hits in a row (Hard). Each of those rattles breaks top-row blocks, so it is a reward, not a trap.
  - "Ball above every live block" lasted up to 12 s. That happens only when the last blocks are low (the orchard trunk). It is the end-of-biome hunt, not a trap, and is covered by the no-block number above.
- **Infinite loops or NaN:** 0 NaN in about 27,000 games, and no game hung.
- **Serve spam (spamTrack):** no advantage.
  - It gets the first point sooner (0.3 s against about 1.2 s) and otherwise plays like the adult.
  - Instant releases skip aiming, so clears are slightly slower than the aiming bots.
- **Random mashing (spamWild):** dies fast on Normal/Hard (6 s / 3 s). On Easy it lasts 54 s on the net and clears the orchard 23 % of the time. Mashing is not a winning strategy.
- **Lantern hold abuse:** no exploit.
  - A held ball can't be lost, but the hold is capped at 1.5 s (max held = 1.52 s).
  - Stall time doesn't run while held, and there are only 2 lanterns per biome.
  - Never releasing is a net loss: clears are 6–12 s slower than the adult (pond 106 s).
- **Idle child on Easy:** fair, and the game ends quickly.
  - Game over in p50 63 s (p90 167 s).
  - The auto-serve plus net plus anti-stall clear the orchard 15 % of the time.
  - On Normal/Hard it ends in 12–14 s.

### Difficulty verdict (baseline)
- **Easy** (the default) works for 4–5-year-olds everywhere except the patch spike.
  - kid5: 4 % game over in 10 minutes. kid4: 20 %. A very slow kid3: 75 %, almost all in the patch.
- **Normal and Hard are not for young children.** Every child model loses all hearts in 12–18 s, in the orchard. This matches the design (Easy is the default for kids). The UI should keep Easy as the default and not suggest Normal to kids.
- **Normal** suits bots and adults, apart from the patch spike.
- **Hard** is challenging but fair for strong players (bot ≥ 0.5: 0 % game over). The patch is still the main heart drain there.

## Recommended changes (most important first), each proven on a patched copy
All "after" numbers below are n = 100 seeds with the full recommended set applied together: `EASY_NET16 + PATCH_G115 + ZONE_G.1=0.75`.

### 1. `CONFIG.DIFF.easy.netSaves: 12 → 16`
This change alone fixes the kids' patch spike on Easy. Normal and Hard are unchanged.

| Easy | before | net 16 only | full rec set |
|---|---|---|---|
| kid4 game over in 10 min | 20 % | 4 % | **0 %** |
| kid4 patch ♥ lost/visit · clear % | 1.30 · 92 % | 0.21 · 99 % | **0.14 · 100 %** |
| kid5 game over · patch ♥/visit | 4 % · 0.69 | 0 % · 0.00 | 0 % · 0.04 |
| kid3slow game over · patch clear % | 75 % · 54 % | 23 % · 92 % | **17 % · 96 %** |
| kid3slow biomes p50 | 2 | 6 | 7 |
| idle: survival p50 · orchard clear % | 63 s · 15 % | 170 s · 54 % | 159 s · 54 % |

Cost: an idle child now plays about 2.5 minutes before game over (99 % still end) and clears the orchard about half the time with no input. I judge that acceptable, even friendly, for ages 3–5. Bots and the adult on Easy are unchanged (0 % game over).

### 2. `ZONE_G[2]` (Pumpkin Patch): `1.3 → 1.15`
This softens the patch for Normal-difficulty adults and the remaining Easy kids, and it still feels heavy (Easy apex 1.43 s against the orchard's 1.66 s, 14 % quicker).

| | before | after (full rec set) |
|---|---|---|
| adult Normal game over | 82 % | **61 %** |
| adult Normal patch clear % · ♥/visit | 68 % · 4.07 | 84 % · 3.33 |
| holdAbuse Normal game over · patch clear | 87 % · 62 % | 65 % · 72 % |
| kid3slow Easy patch ♥/visit (net 16 alone → + patch 1.15) | 1.19 | 0.68 |
| bot0.7 Normal patch p50 | 48 s | 52 s |
| bot0.5 Hard: 0 % game over (unchanged) | 0 % | 0 % |

- 1.2 was weaker. In the probe (n = 60) adult Normal game over went 82 → 67 % with 1.2 and 82 → 58 % with 1.15.
- Hard adults still die in the patch (2 → 3 % clear). Hard is meant to be hard. If you want it gentler there too, the next lever would be a Hard-only change, but CONFIG has no per-difficulty ZONE_G today.

### 3. `ZONE_G[1]` (Dandelion Meadow): `0.6 → 0.75`
This makes the four gravities distinct and speeds up the slow meadow.

- **Before, Easy apex times:** orchard 1.66 / meadow 2.05 / patch 1.34 / pond 2.20 s. Meadow and pond are 7 % apart.
- **After:** 1.66 / **1.84** / **1.43** / 2.20 s. Even steps: patch −14 %, meadow +11 %, pond +33 % against the orchard. The "floaty" meadow and the "moon" pond now feel different.
- Meadow clear p50 (Easy) before → after:
  - kid5: 84 → **72 s**
  - kid4: 83 → 74 s
  - adult: 95 → **89 s**
  - bot0.3: 73 → 66 s
- Meadow hearts stay at 0 on Easy. On Normal the adult's meadow ♥/visit goes 0.05 → 0.42, which is still the second-safest biome.

### 4. (optional, low priority) `ZONE_G[3]` (Moonlit Pond): `0.45 → 0.5`
This shaves the slow pond a little while staying the floatiest biome (Easy apex 2.09 s).

- Pond clear p50: kid5 91 → 87 s, kid4 93 → 91 s, bot0.7 Normal 63 → 61 s.
- adult Normal game over: 61 → 51 %.
- It costs a little "moon" distinctness. I would keep 0.45 unless the pond feels dull on a real device. It is safe and calm, and only kids sit just above the 90 s goal.

### Rejected after testing
- **`ANTI_STALL: 3 → 2`.** It cut the longest no-block gap (Easy max 12.8 → 10.8 s) and sped up the pond 3–5 s. But it **hurt** the weakest players: kid3slow Easy game over went 17 → 31 % and adult Normal 61 → 70 %, because stronger steering throws the ball wider. Keep 3 s.
- **`ZONE_G[2]: 1.3 → 1.2`.** It is weaker than 1.15 for adults, as described above.

## Summary of the recommended CONFIG (`game/js/world.js`)
```
DIFF.easy.netSaves: 12 → 16
ZONE_G = [1, 0.6, 1.3, 0.45] → [1, 0.75, 1.15, 0.45]      // optional: pond 0.45 → 0.5
```
If these are applied, update these places to match:
- the docs: MECHANICS §1 measured-arcs table, §6, and the REQUIREMENT biome g values (0.75 g meadow, 1.15 g patch, "12 times" → 16)
- the unit tests that pin `ZONE_G` / `netSaves` in `tests/unit/run.js`: line 125 (ZONE_G array), line 157 (`easy: [4.2, 4.6, 12, 12]` → net 16) and line 664 (`['easy', 12]` net saves)
- the HUD gauge labels (unchanged: floaty / heavy still fit)
