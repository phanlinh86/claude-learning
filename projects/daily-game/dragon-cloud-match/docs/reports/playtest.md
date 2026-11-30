# Playtest report — Sora's Sky Nest (high-speed simulation)

Date: 2026-11-30. Tester: high-speed playtest agent (report only; nothing in `game/` was changed).

## How it was tested
- `tests/sim/run.js` (mechanics harness) loads `rng.js`, `world.js`, `bot.js` in a Node `vm` with a fake `window`; no rendering. High-speed mode: the world sub-step is 1/30 s instead of 1/120 s (rules unchanged, events quantised to 33 ms).
- New: `tests/sim/playtest.js` reuses that harness, adds two exploit models (in-order sweepers) and named value sets (`baseline`, `noShield` = `shieldEvery: 1e9`, and candidates via `--def`), and writes JSON to `tests/sim/out/` for before/after tables (`--cmp a.json b.json`).
- **200 games per cell**, 13 player models × 3 difficulties × 2 sets (baseline + shield switched off) = 15,600 games, plus 4 candidate sets (≈ 6,000 games). A game stops at game over or after two full years (8 seasons).
- Player models: Bot skill 0.2/0.5/0.8/1.0; **4-year-old** (taps every 1.8–3.0 s ≈ 2.4 s, remembers 35 % of sightings, memories fade after ~30 s, misplaces 12 %, distracted 15 %); **4-year-old low memory** (fade ~12 s, distracted 25 %); **6-year-old** (1.2–2.0 s taps, 55 % recall); **casual adult** (0.7–1.2 s, 80 %); exploits: **spam** (random face-down card every 0.15 s), **spam unseen-first**, **kid mashing** (random every 0.4–0.7 s), **sweeper** (strictly in reading order, no memory), **sweeper + memory** (sweep once, then match what it saw = perfect memory).
- The game's **default difficulty is Easy** (`main.js`: `settings.difficulty: 'easy'`).

Reproduce: `node tests/sim/playtest.js --sets baseline,noShield --runs 200 --diffs easy` (≈ 25 min per difficulty on 1 core), then `node tests/sim/playtest.js --cmp tests/sim/out/A.json tests/sim/out/B.json "title"`.

## Key numbers (shipped values, 200 games each)

| model | difficulty | clear Sp / Su / Au / Wi (year 1) | Y2 Sp / Y2 Wi | score p10 / p50 / p90 | seconds per level Sp / Su / Au / Wi | 1st match | shields earned / used per game |
|---|---|---|---|---|---|---|---|
| 4-year-old | **easy** | 98 / 92 / 88 / 78 % | 73 / 49 % | 487 / 1686 / 2183 | 81 / 130 / 188 / 244 | 22.3 s | 10.5 / 10.2 |
| 4-year-old (low memory) | easy | 65 / 31 / 13 / 2 % | 1 / 0 % | 20 / 178 / 570 | 92 / 152 / 211 / 262 | 33.2 s | 1.8 / 1.8 |
| 6-year-old | easy | 100 % all | 100 / 100 % | 3328 / 3692 / 4162 | 43 / 65 / 87 / 120 | 9.1 s | 13.5 / 12.8 |
| casual adult | easy | 100 % all | 100 / 100 % | 6164 / 6497 / 6875 | 18 / 26 / 36 / 44 | 3.2 s | 8.2 / 7.3 (+5.8 spares) |
| spam 0.15 s | easy | 95 / 84 / 68 / 49 % | 44 / 14 % | 176 / 666 / 1442 | 45 / 80 / 124 / 161 | 15.3 s | 7.2 / 7.2 |
| spam unseen-first | easy | 95 / 86 / 72 / 56 % | 51 / 24 % | 198 / 886 / 1462 | 45 / 82 / 122 / 173 | 15.7 s | 8.1 / 8.0 |
| 6-year-old | normal | 87 / 66 / 40 / 13 % | 6 / 0 % | 40 / 367 / 684 | 39 / 57 / 77 / 100 | 9.0 s | 3.8 / 3.7 |
| casual adult | normal | 100 % all (80 % of the clock left in Winter) | 100 / 100 % | 2464 / 2689 / 2958 | 17 / 25 / 33 / 41 | 3.1 s | 7.8 / 7.0 |
| casual adult | hard | 94 / 90 / 85 / 72 % | 69 / 35 % | 360 / 1326 / 1667 | 16 / 24 / 32 / 40 | 3.0 s | 5.4 / 4.9 |

## Findings

1. **Easy (default) is well tuned for survival** — the 4-year-old clears year 1 Spring→Winter 98→78 % and half of all runs reach the 2-year cap. 6-year-olds and adults never fail on Easy (by design; they never see "hurry").
2. **Level pace on Easy.** The 6-year-old hits the 45–90 s target for Spring–Autumn (43 / 65 / 87 s; Winter 120 s). The 4-year-old is in range only in Spring (81 s); Summer–Winter take 130–244 s because a slow tapper needs ≈ 3.8 flips per pair on 16–24 cards. **This cannot be fixed with CONFIG/DIFFICULTY** (board sizes live in `SSN.LEVELS`); if the team wants 4-year-old levels under ~90 s, Easy needs smaller boards (e.g. 3×2, 4×3, 4×3, 4×4) — a code change, flagged for the mechanics engineer, not tested here. Time to first match for a 4-year-old is ≈ 22 s (33 s low-memory): long for a toddler's first reward.
3. **Shield: fair, not too generous, but nearly invisible on Easy/Normal.** Kids earn ≈ 10–13 bubbles per game and use ≈ 95 % of them, so they are not wasted. Turning the shield off (`noShield`) changes outcomes by:
   - **Easy:** only +0–4 pp (4-year-old Winter 76→78 %, Y2 Winter 46→49 %), because a block is worth `missTime` = 1 s and a 4-year-old makes ≈ 118 costly misses per game (bubbles block ≈ 9 % of them).
   - **Normal:** +3–12 pp for weaker players (Bot 0.2 Y2 Spring 44→56 %; 6-year-old Winter 10→13 %).
   - **Hard: decisive** — casual adult Winter 41→72 %, Y2 Winter 7→35 %; Bot 0.5 Y2 Winter 79→90 %.
   - Score: +4–7 % at p50 for kids, +10–150 % on Hard (brave bonus + kept perfect bonuses).
4. **Brave bonus / spare:** nothing silly. A perfect-memory player earns one bubble at pair 5 and keeps it the whole game, so every later match is "brave" (+335 points ≈ +3.5 %) and the next 13 bubbles become +3 s spares that are always wasted (clock already full). That rewards clean play, which is the intent. A spammer cannot farm it: spam pops its bubble within a few taps (blocks = shields earned).
5. **Exploits.**
   - **Spamming does not beat memory** for any realistic child: on Easy the 4-year-old out-survives spam unseen-first by 22 pp in Winter and out-scores it ≈ 2× (p50 1686 vs 886); a kid mashing at a realistic 0.4–0.7 s does far worse (Winter 14 %). But a 0.15 s spammer still clears Easy Winter about half the time and *beats the low-memory 4-year-old* — the 1 s `missTime` is cheaper than the time spam saves. Recommended change A narrows this.
   - **Unseen-first** spam is the strongest exploit (it uses the "unseen miss is free" rule): +7–10 pp over plain spam on Easy. Acceptable on Easy; ≤ 4 % Spring on Hard.
   - **In-order sweeper without memory never wins** (0 %; it loops over the same wrong pairs). **Sweeper + memory** clears everything on every difficulty in 7–16 s per level — but that is just perfect memory (the free first look makes a full sweep cost only time). No human holds 24 positions, so it is an upper bound, not an exploit.
   - `missLock` keeps working: 3rd-tap mashing cannot skip the miss lock.
6. **Year-2 loop.** Easy (×0.9): 4-year-old Y2 Spring 73 %, Y2 Winter 49 % — harder, not impossible. **Normal (×0.6, min 0.5) is a cliff**: the 6-year-old clears Winter 13 % then Y2 Spring only 6 %, Bot 0.2 drops from Y2 Spring 56 % to Y2 Winter 3 %; meanwhile the casual adult still has 80 % of the clock left in Y2 (Normal is trivial for adults either way — adults belong on Hard, where Y2 Winter is a fair 35 %). Hard (×0.85, min 0.6) is fine.

## Recommended changes (exact) and proof

**A. Easy (default) — make a costly miss count a little more, pay the 4-year-old back in clock.**
`DIFFICULTY.easy.missTime: 1 → 1.5`, `DIFFICULTY.easy.time: [125, 190, 255, 320] → [145, 220, 295, 370]`.

| model (Easy) | clear Sp / Su / Au / Wi | Y2 Sp / Y2 Wi | score p50 |
|---|---|---|---|
| 4-year-old | 98/92/88/78 → **98/94/91/81 %** | 73/49 → **78/58 %** | 1686 → 1955 |
| 4-year-old (low memory) | 65/31/13/2 → **72/39/18/4 %** | 1/0 → 2/0 % | 178 → 250 |
| 6-year-old | 100 % → 100 % | 100 → 100 % | 3692 → 4156 |
| spam 0.15 s | 95/84/68/49 → **94/82/63/42 %** | 44/14 → **37/8 %** | 666 → 617 |
| spam unseen-first | 95/86/72/56 → **95/85/69/51 %** | 51/24 → **46/19 %** | 886 → 769 |
| kid mashing | 88/64/36/14 → 88/64/36/14 % | 14/1 → 13/1 % | 369 → 386 |

Every memory player gains, every no-memory player loses: the 4-year-old's Winter lead over spam unseen-first grows from 22 to 30 pp, and a shield block is now worth 1.5 s. Pace is unchanged (seconds per level depend on taps, not the clock). Rejected alternatives (tables below): `missTime 1.5` with only +10 s per season, and `missTime 2` with +20…35 s — both cut spam harder but cost the 4-year-old 5–9 pp in Autumn–Y2.

**B. Normal — smooth the year-2 cliff and give 6-year-olds a full year.**
`DIFFICULTY.normal.time: [60, 80, 100, 120] → [70, 95, 120, 145]`, `DIFFICULTY.normal.loopMul: 0.6 → 0.75`, `DIFFICULTY.normal.loopMin: 0.5 → 0.6`.

| model (Normal) | clear Sp / Su / Au / Wi | Y2 Sp / Y2 Wi | score p50 |
|---|---|---|---|
| 6-year-old | 87/66/40/13 → **94/84/73/49 %** | 6/0 → **43/4 %** | 367 → 700 |
| Bot 0.2 | 97/94/80/69 → **99/98/93/89 %** | 56/3 → **83/49 %** | 988 → 1580 |
| 4-year-old | 14/0/0/0 → 28/2/0/0 % | 0 → 0 % | 30 → 30 |
| spam / unseen-first | 40/5/0/0, 41/9/1/0 → 48/9/0/0, 48/16/4/0 % | 0 → 0 % | 30 → 40 |
| casual adult | 100 % → 100 % | 100 → 100 % | 2689 → 3247 |

Normal becomes the 6-year-old tier (Winter ≈ 50 %, year 2 still bites: Y2 Winter 4 %), spam stays below 5 % past Summer.

**C. Hard and CONFIG — no change.** Hard is a real challenge for an adult (Winter 72 %, Y2 Winter 35 %) and is where the shield matters most. `shieldEvery 10`, `shieldSpare 3`, `braveBonus 5`, `perfectBonus 50`, `clearPerSecond 5` all behave as intended; no evidence for changing them. (If the team wants the bubble to be felt on Easy, the lever is the value of a block — `missTime` — not the rate; recommendation A raises it to 1.5 s.)

Docs to update if A/B are applied: `docs/MECHANICS.md` §6 table and sim table.

## Appendix — full tables (200 games per cell)

#### Baseline, easy

**easy** (200 runs per model; Sp/Su/Au/Wi = year 1, Y2 = levels 4–7)

| model | clear Sp | Su | Au | Wi | Y2 Sp | Y2 Wi | levels p50 | score p10/p50/p90 | avg time Sp/Su/Au/Wi | time left Sp/Wi | hurry Sp/Wi | 1st match | shields / blocks / spares per game | costly misses hit / time lost | flips/pair |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Bot skill 0.2 | 100% | 100% | 100% | 100% | 100% | 100% | 8 | 3794 / 4321 / 4873 | 31 / 45 / 63 / 84 s | 121 s (96%) / 289 s (90%) | 0% / 0% | 6.0 s | 12.9 / 12.4 / 1.1 | 61.6 / 62 s | 2.47 |
| Bot skill 0.5 | 100% | 100% | 100% | 100% | 100% | 100% | 8 | 7059 / 7646 / 8124 | 14 / 20 / 26 / 32 s | 125 s (100%) / 320 s (100%) | 0% / 0% | 2.5 s | 5.5 / 4.7 / 8.5 | 3.6 / 4 s | 1.37 |
| Bot skill 0.8 | 100% | 100% | 100% | 100% | 100% | 100% | 8 | 9354 / 9599 / 9804 | 7 / 9 / 12 / 14 s | 125 s (100%) / 320 s (100%) | 0% / 0% | 1.3 s | 1.1 / 0.1 / 12.9 | 0.0 / 0 s | 1.04 |
| Bot skill 1.0 | 100% | 100% | 100% | 100% | 100% | 100% | 8 | 9915 / 9915 / 9915 | 4 / 5 / 6 / 7 s | 125 s (100%) / 320 s (100%) | 0% / 0% | 0.8 s | 1.0 / 0.0 / 13.0 | 0.0 / 0 s | 1.00 |
| 4-year-old | 98% | 92% | 88% | 78% | 73% | 49% | 7 | 487 / 1686 / 2183 | 81 / 130 / 188 / 244 s | 72 s (58%) / 118 s (37%) | 1% / 3% | 22.3 s | 10.5 / 10.2 / 0.1 | 117.6 / 118 s | 3.83 |
| 4-year-old (low memory) | 65% | 31% | 13% | 2% | 1% | 0% | 1 | 20 / 178 / 570 | 92 / 152 / 211 / 262 s | 58 s (47%) / 96 s (30%) | 13% / 33% | 33.2 s | 1.8 / 1.8 / 0.0 | 45.1 / 45 s | 5.92 |
| 6-year-old | 100% | 100% | 100% | 100% | 100% | 100% | 8 | 3328 / 3692 / 4162 | 43 / 65 / 87 / 120 s | 112 s (90%) / 255 s (80%) | 0% / 0% | 9.1 s | 13.5 / 12.8 / 0.5 | 69.6 / 70 s | 2.63 |
| casual adult | 100% | 100% | 100% | 100% | 100% | 100% | 8 | 6164 / 6497 / 6875 | 18 / 26 / 36 / 44 s | 125 s (100%) / 320 s (100%) | 0% / 0% | 3.2 s | 8.2 / 7.3 / 5.8 | 5.9 / 6 s | 1.61 |
| spam (random, 0.15 s) | 95% | 84% | 68% | 49% | 44% | 14% | 3 | 176 / 666 / 1442 | 45 / 80 / 124 / 161 s | 89 s (71%) / 135 s (42%) | 2% / 2% | 15.3 s | 7.2 / 7.2 / 0.0 | 301.0 / 301 s | 9.66 |
| spam unseen-first | 95% | 86% | 72% | 56% | 51% | 24% | 5 | 198 / 886 / 1462 | 45 / 82 / 122 / 173 s | 90 s (72%) / 120 s (37%) | 1% / 5% | 15.7 s | 8.1 / 8.0 / 0.0 | 309.3 / 309 s | 9.51 |
| kid mashing (random, 0.4–0.7 s) | 88% | 64% | 36% | 14% | 14% | 1% | 2 | 30 / 369 / 922 | 60 / 106 / 149 / 213 s | 78 s (62%) / 93 s (29%) | 5% / 4% | 21.6 s | 3.8 / 3.8 / 0.0 | 161.8 / 162 s | 9.49 |
| sweeper (in order, no memory) | 0% | 0% | 0% | 0% | 0% | 0% | 0 | 0 / 0 / 20 | – / – / – / – s | – (–) / – (–) | – / – | 3.6 s | 0.0 / 0.0 / 0.0 | 47.7 / 47 s | 102.41 |
| sweeper (in order, then remembers) | 100% | 100% | 100% | 100% | 100% | 100% | 8 | 6769 / 6899 / 7015 | 8 / 11 / 13 / 16 s | 125 s (100%) / 320 s (100%) | 0% / 0% | 3.2 s | 1.0 / 0.0 / 13.0 | 0.0 / 0 s | 1.56 |

#### baseline — seasons cleared distribution (share of runs that cleared exactly n levels)

| model / diff | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 (cap) | best streak p10/p50/p90 | costly-miss share |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Bot skill 0.2 / easy | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 4 / 5 / 7 | 58% |
| Bot skill 0.5 / easy | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 8 / 12 / 16 | 14% |
| Bot skill 0.8 / easy | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 24 / 38 / 57 | 0% |
| Bot skill 1.0 / easy | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 72 / 72 / 72 | 0% |
| 4-year-old / easy | 3% | 6% | 4% | 10% | 6% | 8% | 8% | 8% | 49% | 3 / 4 / 6 | 76% |
| 4-year-old (low memory) / easy | 35% | 34% | 18% | 12% | 1% | 0% | 1% | 0% | 0% | 1 / 2 / 4 | 83% |
| 6-year-old / easy | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 4 / 5 / 6 | 59% |
| casual adult / easy | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 6 / 7 / 9 | 14% |
| spam (random, 0.15 s) / easy | 6% | 11% | 16% | 20% | 5% | 5% | 13% | 12% | 14% | 2 / 3 / 4 | 91% |
| spam unseen-first / easy | 5% | 9% | 14% | 17% | 5% | 6% | 9% | 13% | 24% | 2 / 3 / 4 | 86% |
| kid mashing (random, 0.4–0.7 s) / easy | 12% | 24% | 28% | 22% | 1% | 4% | 6% | 4% | 1% | 1 / 3 / 4 | 90% |
| sweeper (in order, no memory) / easy | 100% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0 / 0 / 1 | 90% |
| sweeper (in order, then remembers) / easy | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 7 / 8 / 10 | 0% |

(baseline: 698 s)
#### Baseline, normal

**normal** (200 runs per model; Sp/Su/Au/Wi = year 1, Y2 = levels 4–7)

| model | clear Sp | Su | Au | Wi | Y2 Sp | Y2 Wi | levels p50 | score p10/p50/p90 | avg time Sp/Su/Au/Wi | time left Sp/Wi | hurry Sp/Wi | 1st match | shields / blocks / spares per game | costly misses hit / time lost | flips/pair |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Bot skill 0.2 | 97% | 94% | 80% | 69% | 56% | 3% | 5 | 395 / 988 / 1467 | 29 / 42 / 59 / 73 s | 34 s (57%) / 44 s (37%) | 5% / 9% | 5.7 s | 7.5 / 7.5 / 0.8 | 34.1 / 68 s | 2.44 |
| Bot skill 0.5 | 100% | 100% | 100% | 100% | 100% | 100% | 8 | 3001 / 3359 / 3637 | 13 / 19 / 24 / 30 s | 55 s (92%) / 109 s (91%) | 0% / 0% | 2.3 s | 5.4 / 4.6 / 8.6 | 3.0 / 6 s | 1.34 |
| Bot skill 0.8 | 100% | 100% | 100% | 100% | 100% | 100% | 8 | 4159 / 4241 / 4307 | 7 / 9 / 11 / 14 s | 60 s (100%) / 120 s (100%) | 0% / 0% | 1.3 s | 1.1 / 0.1 / 12.9 | 0.0 / 0 s | 1.04 |
| Bot skill 1.0 | 100% | 100% | 100% | 100% | 100% | 100% | 8 | 4335 / 4335 / 4335 | 4 / 5 / 6 / 7 s | 60 s (100%) / 120 s (100%) | 0% / 0% | 0.8 s | 1.0 / 0.0 / 13.0 | 0.0 / 0 s | 1.00 |
| 4-year-old | 14% | 0% | 0% | 0% | 0% | 0% | 0 | 10 / 30 / 110 | 51 / – / – / – s | 14 s (23%) / – (–) | 55% / – | 19.4 s | 0.2 / 0.2 / 0.0 | 5.7 / 11 s | 3.89 |
| 4-year-old (low memory) | 8% | 0% | 0% | 0% | 0% | 0% | 0 | 0 / 10 / 40 | 51 / – / – / – s | 14 s (23%) / – (–) | 53% / – | 21.8 s | 0.1 / 0.1 / 0.0 | 6.2 / 12 s | 6.31 |
| 6-year-old | 87% | 66% | 40% | 13% | 6% | 0% | 2 | 40 / 367 / 684 | 39 / 57 / 77 / 100 s | 23 s (39%) / 17 s (14%) | 16% / 40% | 9.0 s | 3.8 / 3.7 / 0.1 | 20.0 / 40 s | 2.68 |
| casual adult | 100% | 100% | 100% | 100% | 100% | 100% | 8 | 2464 / 2689 / 2958 | 17 / 25 / 33 / 41 s | 51 s (85%) / 97 s (80%) | 0% / 0% | 3.1 s | 7.8 / 7.0 / 6.2 | 5.0 / 10 s | 1.59 |
| spam (random, 0.15 s) | 40% | 5% | 0% | 0% | 0% | 0% | 0 | 0 / 30 / 155 | 20 / 30 / – / – s | 22 s (37%) / – (–) | 34% / – | 7.6 s | 0.6 / 0.6 / 0.0 | 28.0 / 55 s | 8.60 |
| spam unseen-first | 41% | 9% | 1% | 0% | 0% | 0% | 0 | 0 / 30 / 188 | 21 / 31 / 46 / – s | 24 s (41%) / – (–) | 25% / – | 8.5 s | 0.7 / 0.7 / 0.0 | 27.6 / 54 s | 8.43 |
| kid mashing (random, 0.4–0.7 s) | 14% | 1% | 0% | 0% | 0% | 0% | 0 | 0 / 20 / 88 | 30 / 46 / – / – s | 18 s (30%) / – (–) | 41% / – | 12.5 s | 0.2 / 0.2 / 0.0 | 17.0 / 33 s | 9.79 |
| sweeper (in order, no memory) | 0% | 0% | 0% | 0% | 0% | 0% | 0 | 0 / 0 / 20 | – / – / – / – s | – (–) / – (–) | – / – | 2.7 s | 0.0 / 0.0 / 0.0 | 18.0 / 35 s | 45.90 |
| sweeper (in order, then remembers) | 100% | 100% | 100% | 100% | 100% | 100% | 8 | 3266 / 3312 / 3354 | 7 / 9 / 11 / 14 s | 60 s (100%) / 120 s (100%) | 0% / 0% | 2.6 s | 1.0 / 0.0 / 13.0 | 0.0 / 0 s | 1.56 |

#### baseline — seasons cleared distribution (share of runs that cleared exactly n levels)

| model / diff | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 (cap) | best streak p10/p50/p90 | costly-miss share |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Bot skill 0.2 / normal | 4% | 3% | 14% | 11% | 13% | 17% | 19% | 18% | 3% | 3 / 5 / 7 | 54% |
| Bot skill 0.5 / normal | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 8 / 11 / 18 | 12% |
| Bot skill 0.8 / normal | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 25 / 39 / 65 | 0% |
| Bot skill 1.0 / normal | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 72 / 72 / 72 | 0% |
| 4-year-old / normal | 86% | 14% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 1 / 1 / 3 | 62% |
| 4-year-old (low memory) / normal | 93% | 8% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0 / 1 / 2 | 68% |
| 6-year-old / normal | 14% | 21% | 26% | 27% | 7% | 4% | 2% | 0% | 0% | 2 / 4 / 5 | 56% |
| casual adult / normal | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 6 / 7 / 9 | 12% |
| spam (random, 0.15 s) / normal | 60% | 35% | 5% | 0% | 0% | 0% | 0% | 0% | 0% | 0 / 1 / 3 | 83% |
| spam unseen-first / normal | 60% | 32% | 8% | 1% | 0% | 0% | 0% | 0% | 0% | 0 / 1 / 3 | 73% |
| kid mashing (random, 0.4–0.7 s) / normal | 86% | 14% | 1% | 0% | 0% | 0% | 0% | 0% | 0% | 0 / 1 / 2 | 81% |
| sweeper (in order, no memory) / normal | 100% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0 / 0 / 1 | 77% |
| sweeper (in order, then remembers) / normal | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 7 / 8 / 10 | 0% |

(baseline: 372 s)
#### Baseline, hard

**hard** (200 runs per model; Sp/Su/Au/Wi = year 1, Y2 = levels 4–7)

| model | clear Sp | Su | Au | Wi | Y2 Sp | Y2 Wi | levels p50 | score p10/p50/p90 | avg time Sp/Su/Au/Wi | time left Sp/Wi | hurry Sp/Wi | 1st match | shields / blocks / spares per game | costly misses hit / time lost | flips/pair |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Bot skill 0.2 | 30% | 7% | 0% | 0% | 0% | 0% | 0 | 10 / 30 / 214 | 20 / 30 / – / – s | 7 s (32%) / – (–) | 92% / – | 4.6 s | 0.5 / 0.4 / 0.1 | 2.3 / 6 s | 2.27 |
| Bot skill 0.5 | 100% | 100% | 99% | 98% | 98% | 90% | 8 | 1704 / 1969 / 2158 | 13 / 18 / 24 / 29 s | 14 s (65%) / 27 s (65%) | 19% / 4% | 2.2 s | 4.8 / 4.0 / 8.8 | 2.3 / 7 s | 1.32 |
| Bot skill 0.8 | 100% | 100% | 100% | 100% | 100% | 100% | 8 | 2556 / 2599 / 2621 | 7 / 9 / 11 / 14 s | 21 s (97%) / 42 s (100%) | 0% / 0% | 1.3 s | 1.1 / 0.1 / 12.9 | 0.0 / 0 s | 1.04 |
| Bot skill 1.0 | 100% | 100% | 100% | 100% | 100% | 100% | 8 | 2635 / 2635 / 2635 | 4 / 5 / 6 / 7 s | 22 s (100%) / 42 s (100%) | 0% / 0% | 0.8 s | 1.0 / 0.0 / 13.0 | 0.0 / 0 s | 1.00 |
| 4-year-old | 0% | 0% | 0% | 0% | 0% | 0% | 0 | 0 / 10 / 20 | – / – / – / – s | – (–) / – (–) | – / – | 11.4 s | 0.0 / 0.0 / 0.0 | 0.9 / 2 s | 5.77 |
| 4-year-old (low memory) | 0% | 0% | 0% | 0% | 0% | 0% | 0 | 0 / 0 / 20 | – / – / – / – s | – (–) / – (–) | – / – | 11.2 s | 0.0 / 0.0 / 0.0 | 1.1 / 3 s | 7.53 |
| 6-year-old | 5% | 0% | 0% | 0% | 0% | 0% | 0 | 10 / 20 / 30 | 24 / – / – / – s | 4 s (17%) / – (–) | 100% / – | 7.8 s | 0.1 / 0.0 / 0.0 | 1.4 / 4 s | 3.05 |
| casual adult | 94% | 90% | 85% | 72% | 69% | 35% | 6 | 360 / 1326 / 1667 | 16 / 24 / 32 / 40 s | 11 s (49%) / 14 s (34%) | 40% / 36% | 3.0 s | 5.4 / 4.9 / 4.5 | 3.7 / 11 s | 1.60 |
| spam (random, 0.15 s) | 3% | 0% | 0% | 0% | 0% | 0% | 0 | 0 / 10 / 20 | 9 / – / – / – s | 9 s (39%) / – (–) | 67% / – | 3.4 s | 0.0 / 0.0 / 0.0 | 5.4 / 15 s | 9.71 |
| spam unseen-first | 4% | 0% | 0% | 0% | 0% | 0% | 0 | 0 / 10 / 30 | 9 / – / – / – s | 9 s (40%) / – (–) | 71% / – | 4.3 s | 0.0 / 0.0 / 0.0 | 5.0 / 13 s | 9.24 |
| kid mashing (random, 0.4–0.7 s) | 1% | 0% | 0% | 0% | 0% | 0% | 0 | 0 / 10 / 20 | 11 / – / – / – s | 13 s (61%) / – (–) | 0% / – | 5.2 s | 0.0 / 0.0 / 0.0 | 4.0 / 11 s | 10.75 |
| sweeper (in order, no memory) | 0% | 0% | 0% | 0% | 0% | 0% | 0 | 0 / 0 / 20 | – / – / – / – s | – (–) / – (–) | – / – | 2.4 s | 0.0 / 0.0 / 0.0 | 5.0 / 13 s | 21.36 |
| sweeper (in order, then remembers) | 100% | 100% | 100% | 100% | 100% | 100% | 8 | 2198 / 2215 / 2231 | 6 / 8 / 10 / 13 s | 22 s (99%) / 42 s (100%) | 0% / 0% | 2.3 s | 1.0 / 0.0 / 13.0 | 0.0 / 0 s | 1.56 |

#### baseline — seasons cleared distribution (share of runs that cleared exactly n levels)

| model / diff | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 (cap) | best streak p10/p50/p90 | costly-miss share |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Bot skill 0.2 / hard | 70% | 24% | 7% | 0% | 0% | 0% | 0% | 0% | 0% | 1 / 2 / 5 | 36% |
| Bot skill 0.5 / hard | 1% | 0% | 1% | 1% | 1% | 1% | 2% | 5% | 90% | 8 / 12 / 18 | 10% |
| Bot skill 0.8 / hard | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 25 / 40 / 67 | 0% |
| Bot skill 1.0 / hard | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 72 / 72 / 72 | 0% |
| 4-year-old / hard | 100% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0 / 1 / 1 | 32% |
| 4-year-old (low memory) / hard | 100% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0 / 0 / 1 | 37% |
| 6-year-old / hard | 96% | 5% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 1 / 1 / 2 | 35% |
| casual adult / hard | 6% | 4% | 6% | 13% | 3% | 10% | 11% | 14% | 35% | 5 / 7 / 9 | 12% |
| spam (random, 0.15 s) / hard | 97% | 3% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0 / 1 / 1 | 63% |
| spam unseen-first / hard | 97% | 4% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0 / 1 / 2 | 47% |
| kid mashing (random, 0.4–0.7 s) / hard | 100% | 1% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0 / 1 / 1 | 58% |
| sweeper (in order, no memory) / hard | 100% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0 / 0 / 1 | 48% |
| sweeper (in order, then remembers) / hard | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 0% | 100% | 7 / 8 / 10 | 0% |

(baseline: 169 s)
#### Before → after (shield OFF → ON, shipped values, easy)

| model / diff | clear Sp | Su | Au | Wi | Y2 Sp | Y2 Wi | score p50 | avg time Sp | time Wi | left Sp | left Wi |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Bot skill 0.2 / easy | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 4172 → 4321 | 31 s → 31 s | 84 s → 84 s | 96% → 96% | 90% → 90% |
| Bot skill 0.5 / easy | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 7301 → 7646 | 14 s → 14 s | 32 s → 32 s | 100% → 100% | 100% → 100% |
| Bot skill 0.8 / easy | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 9264 → 9599 | 7 s → 7 s | 14 s → 14 s | 100% → 100% | 100% → 100% |
| Bot skill 1.0 / easy | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 9580 → 9915 | 4 s → 4 s | 7 s → 7 s | 100% → 100% | 100% → 100% |
| 4-year-old / easy | 98% → **98%** | 91% → **92%** | 86% → **88%** | 76% → **78%** | 69% → **73%** | 46% → **49%** | 1608 → 1686 | 81 s → 81 s | 243 s → 244 s | 58% → 58% | 36% → 37% |
| 4-year-old (low memory) / easy | 65% → **65%** | 31% → **31%** | 13% → **13%** | 2% → **2%** | 1% → **1%** | 0% → **0%** | 170 → 178 | 92 s → 92 s | 262 s → 262 s | 47% → 47% | 29% → 30% |
| 6-year-old / easy | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 3591 → 3692 | 43 s → 43 s | 120 s → 120 s | 90% → 90% | 79% → 80% |
| casual adult / easy | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 6160 → 6497 | 18 s → 18 s | 44 s → 44 s | 100% → 100% | 100% → 100% |
| spam (random, 0.15 s) / easy | 95% → **95%** | 84% → **84%** | 68% → **68%** | 48% → **49%** | 43% → **44%** | 13% → **14%** | 659 → 666 | 45 s → 45 s | 160 s → 161 s | 71% → 71% | 42% → 42% |
| spam unseen-first / easy | 95% → **95%** | 86% → **86%** | 71% → **72%** | 55% → **56%** | 50% → **51%** | 23% → **24%** | 846 → 886 | 45 s → 45 s | 173 s → 173 s | 72% → 72% | 37% → 37% |
| kid mashing (random, 0.4–0.7 s) / easy | 88% → **88%** | 64% → **64%** | 36% → **36%** | 14% → **14%** | 13% → **14%** | 1% → **1%** | 357 → 369 | 60 s → 60 s | 211 s → 213 s | 62% → 62% | 29% → 29% |
| sweeper (in order, no memory) / easy | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0 → 0 | – → – | – → – | – → – | – → – |
| sweeper (in order, then remembers) / easy | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 6564 → 6899 | 8 s → 8 s | 16 s → 16 s | 100% → 100% | 100% → 100% |


#### Before → after (shield OFF → ON, shipped values, normal)

| model / diff | clear Sp | Su | Au | Wi | Y2 Sp | Y2 Wi | score p50 | avg time Sp | time Wi | left Sp | left Wi |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Bot skill 0.2 / normal | 97% → **97%** | 91% → **94%** | 74% → **80%** | 62% → **69%** | 44% → **56%** | 2% → **3%** | 792 → 988 | 29 s → 29 s | 73 s → 73 s | 57% → 57% | 33% → 37% |
| Bot skill 0.5 / normal | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 2882 → 3359 | 13 s → 13 s | 30 s → 30 s | 92% → 92% | 87% → 91% |
| Bot skill 0.8 / normal | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 3903 → 4241 | 7 s → 7 s | 14 s → 14 s | 100% → 100% | 100% → 100% |
| Bot skill 1.0 / normal | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 4000 → 4335 | 4 s → 4 s | 7 s → 7 s | 100% → 100% | 100% → 100% |
| 4-year-old / normal | 14% → **14%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 30 → 30 | 51 s → 51 s | – → – | 23% → 23% | – → – |
| 4-year-old (low memory) / normal | 8% → **8%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 10 → 10 | 51 s → 51 s | – → – | 23% → 23% | – → – |
| 6-year-old / normal | 87% → **87%** | 62% → **66%** | 36% → **40%** | 10% → **13%** | 5% → **6%** | 0% → **0%** | 324 → 367 | 39 s → 39 s | 100 s → 100 s | 39% → 39% | 12% → 14% |
| casual adult / normal | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 2242 → 2689 | 17 s → 17 s | 41 s → 41 s | 85% → 85% | 76% → 80% |
| spam (random, 0.15 s) / normal | 40% → **40%** | 4% → **5%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 30 → 30 | 20 s → 20 s | – → – | 37% → 37% | – → – |
| spam unseen-first / normal | 41% → **41%** | 8% → **9%** | 1% → **1%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 30 → 30 | 21 s → 21 s | – → – | 41% → 41% | – → – |
| kid mashing (random, 0.4–0.7 s) / normal | 14% → **14%** | 1% → **1%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 20 → 20 | 30 s → 30 s | – → – | 30% → 30% | – → – |
| sweeper (in order, no memory) / normal | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0 → 0 | – → – | – → – | – → – | – → – |
| sweeper (in order, then remembers) / normal | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 2977 → 3312 | 7 s → 7 s | 14 s → 14 s | 100% → 100% | 100% → 100% |


#### Before → after (shield OFF → ON, shipped values, hard)

| model / diff | clear Sp | Su | Au | Wi | Y2 Sp | Y2 Wi | score p50 | avg time Sp | time Wi | left Sp | left Wi |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Bot skill 0.2 / hard | 30% → **30%** | 3% → **7%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 30 → 30 | 20 s → 20 s | – → – | 32% → 32% | – → – |
| Bot skill 0.5 / hard | 100% → **100%** | 100% → **100%** | 97% → **99%** | 95% → **98%** | 94% → **98%** | 79% → **90%** | 1443 → 1969 | 13 s → 13 s | 29 s → 29 s | 65% → 65% | 50% → 65% |
| Bot skill 0.8 / hard | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 2240 → 2599 | 7 s → 7 s | 14 s → 14 s | 97% → 97% | 96% → 100% |
| Bot skill 1.0 / hard | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 2300 → 2635 | 4 s → 4 s | 7 s → 7 s | 100% → 100% | 100% → 100% |
| 4-year-old / hard | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 10 → 10 | – → – | – → – | – → – | – → – |
| 4-year-old (low memory) / hard | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0 → 0 | – → – | – → – | – → – | – → – |
| 6-year-old / hard | 5% → **5%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 20 → 20 | 24 s → 24 s | – → – | 17% → 17% | – → – |
| casual adult / hard | 94% → **94%** | 82% → **90%** | 66% → **85%** | 41% → **72%** | 37% → **69%** | 7% → **35%** | 534 → 1326 | 16 s → 16 s | 39 s → 40 s | 49% → 49% | 23% → 34% |
| spam (random, 0.15 s) / hard | 3% → **3%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 10 → 10 | 9 s → 9 s | – → – | 39% → 39% | – → – |
| spam unseen-first / hard | 4% → **4%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 10 → 10 | 9 s → 9 s | – → – | 40% → 40% | – → – |
| kid mashing (random, 0.4–0.7 s) / hard | 1% → **1%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 10 → 10 | 11 s → 11 s | – → – | 61% → 61% | – → – |
| sweeper (in order, no memory) / hard | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0 → 0 | – → – | – → – | – → – | – → – |
| sweeper (in order, then remembers) / hard | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 1876 → 2215 | 6 s → 6 s | 13 s → 13 s | 99% → 99% | 98% → 100% |


#### Before → after (Easy: shipped → recommended)

| model / diff | clear Sp | Su | Au | Wi | Y2 Sp | Y2 Wi | score p50 | avg time Sp | time Wi | left Sp | left Wi |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 4-year-old / easy | 98% → **98%** | 92% → **94%** | 88% → **91%** | 78% → **81%** | 73% → **78%** | 49% → **58%** | 1686 → 1955 | 81 s → 81 s | 244 s → 247 s | 58% → 61% | 37% → 40% |
| 4-year-old (low memory) / easy | 65% → **72%** | 31% → **39%** | 13% → **18%** | 2% → **4%** | 1% → **2%** | 0% → **0%** | 178 → 250 | 92 s → 97 s | 262 s → 301 s | 47% → 47% | 30% → 21% |
| 6-year-old / easy | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 3692 → 4156 | 43 s → 43 s | 120 s → 120 s | 90% → 90% | 80% → 80% |
| spam (random, 0.15 s) / easy | 95% → **94%** | 84% → **82%** | 68% → **63%** | 49% → **42%** | 44% → **37%** | 14% → **8%** | 666 → 617 | 45 s → 44 s | 161 s → 156 s | 71% → 67% | 42% → 40% |
| spam unseen-first / easy | 95% → **95%** | 86% → **85%** | 72% → **69%** | 56% → **51%** | 51% → **46%** | 24% → **19%** | 886 → 769 | 45 s → 45 s | 173 s → 168 s | 72% → 69% | 37% → 35% |
| kid mashing (random, 0.4–0.7 s) / easy | 88% → **88%** | 64% → **64%** | 36% → **36%** | 14% → **14%** | 14% → **13%** | 1% → **1%** | 369 → 386 | 60 s → 60 s | 213 s → 211 s | 62% → 60% | 29% → 28% |


#### Before → after (Normal: shipped → recommended)

| model / diff | clear Sp | Su | Au | Wi | Y2 Sp | Y2 Wi | score p50 | avg time Sp | time Wi | left Sp | left Wi |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Bot skill 0.2 / normal | 97% → **99%** | 94% → **98%** | 80% → **93%** | 69% → **89%** | 56% → **83%** | 3% → **49%** | 988 → 1580 | 29 s → 29 s | 73 s → 76 s | 57% → 62% | 37% → 44% |
| Bot skill 0.5 / normal | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 3359 → 4034 | 13 s → 13 s | 30 s → 30 s | 92% → 93% | 91% → 93% |
| 4-year-old / normal | 14% → **28%** | 0% → **2%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 30 → 30 | 51 s → 57 s | – → – | 23% → 22% | – → – |
| 6-year-old / normal | 87% → **94%** | 66% → **84%** | 40% → **73%** | 13% → **49%** | 6% → **43%** | 0% → **4%** | 367 → 700 | 39 s → 41 s | 100 s → 106 s | 39% → 44% | 14% → 23% |
| casual adult / normal | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 2689 → 3247 | 17 s → 17 s | 41 s → 41 s | 85% → 87% | 80% → 84% |
| spam (random, 0.15 s) / normal | 40% → **48%** | 5% → **9%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 30 → 40 | 20 s → 22 s | – → – | 37% → 41% | – → – |
| spam unseen-first / normal | 41% → **48%** | 9% → **16%** | 1% → **4%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 30 → 40 | 21 s → 22 s | – → – | 41% → 43% | – → – |
| kid mashing (random, 0.4–0.7 s) / normal | 14% → **21%** | 1% → **2%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 0% → **0%** | 20 → 20 | 30 s → 33 s | – → – | 30% → 31% | – → – |


#### Before → after (shield OFF → ON, recommended Easy)

| model / diff | clear Sp | Su | Au | Wi | Y2 Sp | Y2 Wi | score p50 | avg time Sp | time Wi | left Sp | left Wi |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 4-year-old / easy | 98% → **98%** | 93% → **94%** | 90% → **91%** | 80% → **81%** | 76% → **78%** | 56% → **58%** | 1863 → 1955 | 81 s → 81 s | 246 s → 247 s | 61% → 61% | 40% → 40% |
| 4-year-old (low memory) / easy | 72% → **72%** | 38% → **39%** | 18% → **18%** | 4% → **4%** | 2% → **2%** | 0% → **0%** | 229 → 250 | 97 s → 97 s | 301 s → 301 s | 47% → 47% | 20% → 21% |
| spam (random, 0.15 s) / easy | 94% → **94%** | 82% → **82%** | 63% → **63%** | 42% → **42%** | 37% → **37%** | 7% → **8%** | 608 → 617 | 44 s → 44 s | 156 s → 156 s | 67% → 67% | 39% → 40% |
| spam unseen-first / easy | 95% → **95%** | 84% → **85%** | 67% → **69%** | 49% → **51%** | 44% → **46%** | 16% → **19%** | 705 → 769 | 45 s → 45 s | 168 s → 168 s | 69% → 69% | 34% → 35% |
| kid mashing (random, 0.4–0.7 s) / easy | 88% → **88%** | 64% → **64%** | 34% → **36%** | 13% → **14%** | 13% → **13%** | 1% → **1%** | 374 → 386 | 60 s → 60 s | 210 s → 211 s | 60% → 60% | 28% → 28% |
| 6-year-old / easy | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 4044 → 4156 | 43 s → 43 s | 120 s → 120 s | 90% → 90% | 79% → 80% |


#### Before → after (rejected: Easy missTime 1.5, time 135/200/265/330)

| model / diff | clear Sp | Su | Au | Wi | Y2 Sp | Y2 Wi | score p50 | avg time Sp | time Wi | left Sp | left Wi |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Bot skill 0.2 / easy | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 4321 → 4439 | 31 s → 31 s | 84 s → 84 s | 96% → 96% | 90% → 89% |
| 4-year-old / easy | 98% → **98%** | 92% → **91%** | 88% → **83%** | 78% → **72%** | 73% → **66%** | 49% → **40%** | 1686 → 1619 | 81 s → 81 s | 244 s → 240 s | 58% → 58% | 37% → 36% |
| 4-year-old (low memory) / easy | 65% → **66%** | 31% → **30%** | 13% → **12%** | 2% → **1%** | 1% → **0%** | 0% → **0%** | 178 → 183 | 92 s → 93 s | 262 s → 229 s | 47% → 47% | 30% → 40% |
| 6-year-old / easy | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 3692 → 3787 | 43 s → 43 s | 120 s → 120 s | 90% → 89% | 80% → 78% |
| casual adult / easy | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 6497 → 6746 | 18 s → 18 s | 44 s → 44 s | 100% → 100% | 100% → 100% |
| spam (random, 0.15 s) / easy | 95% → **91%** | 84% → **76%** | 68% → **51%** | 49% → **32%** | 44% → **28%** | 14% → **4%** | 666 → 489 | 45 s → 43 s | 161 s → 153 s | 71% → 67% | 42% → 34% |
| spam unseen-first / easy | 95% → **93%** | 86% → **79%** | 72% → **56%** | 56% → **35%** | 51% → **31%** | 24% → **7%** | 886 → 539 | 45 s → 44 s | 173 s → 160 s | 72% → 67% | 37% → 32% |
| kid mashing (random, 0.4–0.7 s) / easy | 88% → **85%** | 64% → **55%** | 36% → **26%** | 14% → **7%** | 14% → **7%** | 1% → **0%** | 369 → 308 | 60 s → 58 s | 213 s → 196 s | 62% → 59% | 29% → 27% |


#### Before → after (rejected: Easy missTime 2, time 145/215/285/355)

| model / diff | clear Sp | Su | Au | Wi | Y2 Sp | Y2 Wi | score p50 | avg time Sp | time Wi | left Sp | left Wi |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Bot skill 0.2 / easy | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 4321 → 4674 | 31 s → 31 s | 84 s → 84 s | 96% → 95% | 90% → 87% |
| 4-year-old / easy | 98% → **98%** | 92% → **91%** | 88% → **84%** | 78% → **72%** | 73% → **67%** | 49% → **42%** | 1686 → 1735 | 81 s → 81 s | 244 s → 240 s | 58% → 59% | 37% → 36% |
| 4-year-old (low memory) / easy | 65% → **66%** | 31% → **31%** | 13% → **12%** | 2% → **1%** | 1% → **0%** | 0% → **0%** | 178 → 189 | 92 s → 93 s | 262 s → 229 s | 47% → 47% | 30% → 40% |
| 6-year-old / easy | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 3692 → 3988 | 43 s → 43 s | 120 s → 120 s | 90% → 88% | 80% → 77% |
| casual adult / easy | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 100% → **100%** | 6497 → 7168 | 18 s → 18 s | 44 s → 44 s | 100% → 100% | 100% → 100% |
| spam (random, 0.15 s) / easy | 95% → **87%** | 84% → **69%** | 68% → **42%** | 49% → **24%** | 44% → **20%** | 14% → **2%** | 666 → 433 | 45 s → 41 s | 161 s → 144 s | 71% → 63% | 42% → 32% |
| spam unseen-first / easy | 95% → **89%** | 86% → **74%** | 72% → **44%** | 56% → **21%** | 51% → **18%** | 24% → **4%** | 886 → 436 | 45 s → 42 s | 173 s → 154 s | 72% → 65% | 37% → 29% |
| kid mashing (random, 0.4–0.7 s) / easy | 88% → **81%** | 64% → **51%** | 36% → **22%** | 14% → **6%** | 14% → **5%** | 1% → **0%** | 369 → 287 | 60 s → 57 s | 213 s → 185 s | 62% → 57% | 29% → 27% |

