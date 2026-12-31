# Nutmeg's Oasis Orbit: high-speed playtest report (2026-12-31)

The playtest ran as a headless simulation. It only reports: nothing in `game/` was edited. This report replaces the one
inherited from the fork (Ziggy's Windy Wood, which had wind gusts). The raw tables are in `tests/sim/out/summary-*.md` and
`tests/sim/out/sweep-*.md`, which are gitignored.

**Short version**
- **Easy (the default) is on target.** The 4-year-old model clears Honey Dune in **82 %** of rounds (target ≥ 70 %). The 6-year-old model clears it in **100 %** (target ≥ 80 %). 98 % of 6-year-old rounds survive the full 300 s. **No Easy change is needed.**
- **The combo meter works for the main audience.** On Easy, the 4-year-old reaches ×2 in 97 % of rounds, ×3 in 90 % and ×5 in 73 %. Its play time is spread evenly across ×1 to ×5 (19/16/19/24/22 %), and the first sprout comes at about 12–14 s. That is close to the design's "first sprout within 10–15 s". For anyone 6 or older, Easy's combo is near trivial: the 6-year-old spends 71 % of its time at ×5. Every fix I tried hurt the 4-year-old more than it helped (§4), so I left it alone.
- **On Normal the combo is achievable but not trivial for adults.** A casual adult reaches ×5 in 78–84 % of rounds (median 24 s) and spends about 50 % of its time there. Misses cost 3.6 steps per minute.
- **Normal is a bit harsh on the first planet.** Only 70–74 % of casual adults clear planet 1; median death is at 40 s. **Proposed change: Normal `leavesPerBattery` 45 → 30.** On the same 200 seeds, clearing planet 1 goes from 74 % to **80 %**, and reaching Ringed Sand goes from 52 % to 62 %.
- **Hard is a fair challenge.** A casual adult clears planet 1 in 59 % of rounds and reaches Ringed Sand in 23 %. The perfect bot survives every round. No change.
- **No exploits.** Spam-tapping and ceiling-hugging lose fast on every difficulty: all their bumps are the hanger chains under the rail. The rhythm tapper ("tap when below the middle") clears planet 1 on Easy in only 20 % of rounds. The obstacle-blind leaf-chaser survives on **Easy only**, because a heart comes back every 6 leaves. It still scores less than the 6-year-old (1328 vs 1427), because each bump drops a combo step. Fixing it would sink the 4-year-old (§4), so this is accepted, as in the fork.
- **Score:** about 90 % of the score comes from leaves. The multiplier bonus (leaf points above ×1) is **61–73 %** of the score for anyone who reaches ×3 or more. That is the intended twist; it makes a clean run worth about 3× a messy one.
- **Pacing:** each planet lasts exactly `levelLen` 60 s (+1.2 s breather), inside the 45–90 s aim. The first leaf arrives at **6.5 s on Easy** (5.2 s Normal, 4.6 s Hard). That is a little slow for a 4-year-old; see the code note in §6.
- **No stuck states** in 1,800 baseline rounds: no NaN, Nutmeg never left x 150–360, powering down always ended the round, and 0 of 184,000 leaves ever overlapped a solid shape.

## 1. How it was simulated

The rounds run the real `NOO.World` / `NOO.Bot` (`game/js/rng.js`, `world.js`, `bot.js`) in a node `vm` at 60 Hz frames, with
the world's 1/120 s sub-steps inside. Player models may **only call `world.flap()`**. Each round is capped at 300 s:
Honey Dune → Rosy Rock → Ringed Sand → Twin-Moon, then Honey Dune again in round 2.

- Baseline: `node tests/sim/run.js --tags=base`. That is **1,800 rounds**: 100 seeds per human model, 40 per exploit and 20 per bot skill, on each of the 3 difficulties. It also ran 300 first-obstacle and first-leaf checks. It took 663 s on 2 cores.
- Candidates: `node tests/sim/sweep.js --cfgfile=tests/sim/candidates.json …`. These use the same seeds as the baseline, with World `config` overrides only. That is 4,240 more rounds.
- Recommended config: `tests/sim/proposed.json`, run with `node tests/sim/run.js --tags=rec --diffs=normal`.

**What the harness rewrite changed** (`tests/sim/harness.js`, `run.js`, `sweep.js`):
- The human models no longer read the fork's leaf fields (`leafBobAmp`, `leafDrag`, `vx/vy`) or wind (`w.wind.gy`, gust events). They follow each leaf's real flutter with `w.leafAt(l, τ)`, as the bot does.
- New per-round combo metrics:
  - max multiplier, overall and within planet 1
  - the first time each ×k is reached
  - seconds at each ×k
  - multUp and multDown counts (split into miss and bump)
  - score split: leaf base, multiplier bonus, passes, clean bonus
  - best run, catch rate (caught vs `comboMiss`), and time to first leaf
- New exploit model: the "rhythm tapper", which taps whenever Nutmeg is below y 250 and falling.
- The casual adult and the leaf-chaser now value the combo a little: a leaf is worth more at a higher multiplier, and a leaf the plan lets slip costs points. The kids ignore the meter.
- `wind.js`, `windpath.js`, `dirstats.js`, `analyze.js` and the old wind candidate files were deleted.

| model | how it plays |
|---|---|
| bots 0.3 / 0.5 / 0.7 / 0.85 / 1 | `NOO.Bot` |
| **4-year-old** | Latency 450–700 ms (plans with its worst case). Looks every 150 ms. Height error σ 18 px (slow drift). 22 % of taps become 2–3-tap bursts. An attention lapse every ≈ 12 s lasting 1–2 s. Starts 1.2 s late. |
| **6-year-old** | Latency 300–450 ms. Looks every 100 ms. σ 12 px. 10 % bursts. A lapse every ≈ 25 s lasting 0.6–1.2 s. |
| **casual adult** | Latency 200–300 ms. Looks every 60 ms. σ 6 px. 3 % bursts. A lapse every ≈ 60 s lasting 0.3–0.6 s. Mildly combo-aware. |
| spam-tapper | Taps every 80–150 ms, whatever happens |
| ceiling-hugger | Taps whenever Nutmeg is not pressed against the top |
| rhythm tapper | Taps whenever Nutmeg is below mid-height and falling |
| reckless leaf-chaser | Adult timing, **blind to obstacles** (still avoids the sand), leaf reward × 2.4 |
| do-nothing | One tap to start, then nothing |

These are models, not children. Read "4-year-old" as "a slow, clumsy, distractible player". The comparisons between
configs are the robust part.

## 2. Baseline: survival and score

### Easy (the default)

| player | survival med (p10–p90) s | clears planet 1 (95 % low) | reach planet 2 / 3 / 4 / round 2 | score med (p10–p90) | 1st leaf s | catch rate | bumps/min | hearts back/min |
|---|---|---|---|---|---|---|---|---|
| **4-year-old** | 199 (47–300) | **82 % (73 %)** | 82 / 65 / 54 / 44 % | 666 (51–1095) | 6.6 | 87 % | 7.4 | 6.5 |
| **6-year-old** | 300 (300–300) | **100 % (96 %)** | 100 / 99 / 98 / 98 % | 1427 (1274–1571) | 6.5 | 95 % | 2.7 | 2.7 |
| casual adult | 300 | 100 % | 100 % all the way | 1565 (1455–1702) | 6.5 | 99 % | 0.5 | 0.5 |
| bot 0.3 / 0.85 / 1 | 300 | 100 % | 100 % | 1567 / 1619 / 1637 | 6.5 | 99–100 % | 1.9 / 0.3 / 0 | – |
| spam-tapper | 34 (26–44) | 0 % | 0 % | 9 | – | 0 % | 7.0 | 0 |
| ceiling-hugger | 34 (26–44) | 0 % | 0 % | 9 | – | 0 % | 7.0 | 0 |
| rhythm tapper | 43 (29–92) | 20 % | 20 / 0 / 0 / 0 % | 34 | 6.5 | 57 % | 8.5 | 3.6 |
| reckless leaf-chaser | 300 (95–300) | 100 % | 100 / 88 / 83 / 78 % | 1328 (301–1455) | 6.5 | 100 % | 7.1 | 6.7 |
| do-nothing | 11 | 0 % | 0 % | 4 | 6.6 | – | 21.7 | 0 |

The 4-year-old's bumps: 48 % are the sand, 19 % stack tops and 18 % hanger undersides. 50 % happen in or just after an
attention lapse. Its rounds end evenly through the trip: 18 % on planet 1, 17 % on 2, 11 % on 3 and 10 % on 4, with 32 %
surviving 300 s. No planet is a wall.

### Normal

| player | survival med (p10–p90) s | clears planet 1 (95 % low) | reach planet 2 / 3 / 4 / round 2 | score med (p10–p90) | catch | bumps/min |
|---|---|---|---|---|---|---|
| 4-year-old | 16 (11–22) | 0 % | 0 % | 12 | 67 % | 11.1 |
| 6-year-old | 23 (16–37) | 1 % | 1 / 0 / 0 / 0 % | 31 | 86 % | 7.3 |
| **casual adult** | 111 (34–300) | **70 % (60 %)** | 70 / **48** / 29 / 14 % | 508 (59–1507) | 94 % | 2.1 |
| bot 0.5 / 0.7 / 0.85 | 60 / 76 / 58 | 45 / 65 / 45 % | – | 294 / 288 / 249 | 96 % | 3.0–3.3 |
| bot 1 | 300 | 100 % | 100 % | 1870 | 98 % | 0.2 |
| spam / ceiling / rhythm / reckless / idle | 19 / 19 / 17 / 16 / 5 | 0 % | 0 % | ≤ 18 | – | 9–40 |

The adult's deaths: 46 % are the sand and 30 % hangers (20 % undersides). Its median death on planet 1 is at 40 s.
Normal is not a kids' mode: a 6-year-old lasts 23 s. Easy is the default (`main.js`), so this is fine. A parent should
just know that the jump from Easy to Normal is steep.

### Hard

| player | survival med s | clears planet 1 | reach planet 2 / 3 / 4 / round 2 | score med | catch |
|---|---|---|---|---|---|
| 6-year-old | 17 | 0 % | 0 % | 21 | 79 % |
| **casual adult** | 68 (30–193) | **59 %** | 59 / 23 / 13 / 5 % | 249 | 89 % |
| bot 0.5 / 0.85 / 1 | 61 / 83 / 300 | 50 / 60 / 100 % | – | 245 / 346 / 1891 | 94–97 % |
| exploits | 4–17 | 0 % | 0 % | ≤ 19 | – |

## 3. The combo meter

The columns are:
- the share of rounds that **ever** reach ×2 / ×3 / ×4 / ×5
- the share that reach ×2 / ×3 / ×5 **within planet 1**
- the median time to the first ×2 / ×3 / ×5
- the share of play time at ×1 to ×5
- the multiplier bonus as a share of the total score

| diff | player | ever ×2 / ×3 / ×4 / ×5 | planet 1: ×2 / ×3 / ×5 | 1st ×2 / ×3 / ×5 s | time at ×1/×2/×3/×4/×5 | bonus share | downs/min miss / bump |
|---|---|---|---|---|---|---|---|
| easy | **4-year-old** | 97 / 90 / 82 / 73 % | 97 / 88 / 32 % | 14 / 24 / 64 | 19/16/19/24/22 % | 61 % | 0 / 6.4 |
| easy | **6-year-old** | 100 / 100 / 100 / 100 % | 100 / 100 / 98 % | 12 / 17 / 28 | 5/2/4/18/71 % | 72 % | 0 / 2.7 |
| easy | casual adult | 100 % | 100 % | 12 / 16 / 23 | 4/1/1/4/89 % | 73 % | 0 / 0.5 |
| easy | rhythm tapper | 88 / 43 / 18 / 3 % | 88 / 43 / 3 % | 16 / 22 / 39 | 68/19/11/2/0 % | 25 % | 0 / 4.1 |
| easy | reckless | 100 / 98 / 98 / 98 % | 100 / 98 / 75 % | 12 / 18 / 38 | 8/7/13/31/40 % | 69 % | 0 / 6.9 |
| normal | 4-year-old | 48 / 5 / 0 / 0 % | – | 12 / 14 / – | 94/5/0/0/0 % | 7 % | 1.1 / 1.3 |
| normal | 6-year-old | 92 / 52 / 25 / 11 % | – | 11 / 15 / 23 | 69/17/10/3/1 % | 31 % | 2.4 / 3.4 |
| normal | **casual adult** | 99 / 97 / 89 / **78 %** | 99 / 97 / 76 % | 11 / 14 / 24 | 13/8/11/19/**50 %** | 66 % | 3.6 / 1.9 |
| normal | bot 0.85 | 100 / 95 / 90 / 85 % | – | 11 / 13 / 20 | 19/9/10/15/48 % | 66 % | 2.1 / 2.7 |
| hard | casual adult | 100 / 93 / 86 / 74 % | 100 / 93 / 66 % | 10 / 15 / 29 | 25/15/15/19/26 % | 57 % | 5.5 / 2.5 |
| hard | 6-year-old | 70 / 24 / 6 / 1 % | – | 11 / 14 / 20 | 85/11/4/1/0 % | 16 % | 2.2 / 2.5 |

What this means:
- **Kids reach ×2/×3 often.** On Easy the 4-year-old sees its first sprout at 14 s, and 88 % reach ×3 on planet 1. It moves up and down the whole meter (6.7 steps up per minute, 6.4 down from bumps), so the sprouts on her shell stay lively. A miss on Easy only empties the pips. This is what keeps the 4-year-old's meter growing: its catch rate is 87 %, and with step-drops on a miss it would rarely get past ×2 (compare Normal: ×3 in 5 %).
- **Adults reach ×5** in 78–84 % of Normal rounds. Holding it is the real challenge: 50 % of their time is at ×5, and a miss or a bump knocks them down about 5.5 times per minute. This is "achievable but not trivial".
- **For a 6-year-old or older on Easy the meter is nearly trivial** (×5 in 98 % within planet 1, 71 % of play time at ×5). §4 shows that tightening it would mostly hurt the 4-year-old.
- **How much of the score comes from the multiplier:** 61–73 % when ×3 or more is reached, 25–31 % for weak players. Passing obstacles and clean planets (not multiplied) make up 8–12 % of the score. A higher `multMax` would make this even more lopsided, so the ×5 cap is right.

## 4. Candidate changes (same seeds, `tests/sim/candidates.json`)

### Easy (n = 80 per cell; kid4, kid6, reckless)

| tag | change | 4-year-old clears planet 1 | 4-y ever ×5 / time at ×5 | 6-y time at ×5 | reckless clears planet 1 / score |
|---|---|---|---|---|---|
| base | – | **79 %** | 69 % / 22 % | 71 % | 95 % / 1220 |
| e_pip5 | `pipsPerStep` 4 → 5 | 79 % | 50 % / 7 % | 63 % | 95 % / 992 |
| e_apb8 | `leavesPerBattery` 6 → 8 | **54 %** | 38 % / 16 % | 71 % | 75 % / 387 |
| e_apb8_pip5 | both | 54 % | 19 % / 5 % | 63 % | 76 % / 333 |
| e_apb10 | `leavesPerBattery` 6 → 10 | 36 % | 26 % / 14 % | 71 % | 59 % / 195 |

- The 4-year-old's survival hangs on the heart refill every 6 leaves (it bumps 7.5×/min). Any change that stops the reckless exploit also sinks the 4-year-old below the 70 % target. **Keep `leavesPerBattery` 6.**
- `pipsPerStep` 5 hardly changes the 6-year-old (71 → 63 % at ×5). It takes ×5 away from the 4-year-old (69 → 50 % ever reach it; time at ×5 22 → 7 %). **Keep 4.**

### Normal (n = 80, then a confirmation with n = 200; casual adult + bot 0.85)

| tag | change | adult clears planet 1 (95 % low) | adult reach 2 / 3 / 4 / round 2 | adult survival med | bot 0.85 clears planet 1 |
|---|---|---|---|---|---|
| base | – | 74 % (68 %) | 74 / 52 / 34 / 21 % | 122 s | 71 % |
| n_bounce500 (n 80) | `counterBounceVy` −380 → −500 | 54 % | 54 / 24 / 9 / 5 % | 73 s | 71 % |
| n_hurt2 (n 80) | `hurtTime` 1.5 → 2.0 | 78 % | 78 / 56 / 39 / 19 % | 144 s | 73 % |
| n_apb35 | `leavesPerBattery` 45 → 35 | 77 % (71 %) | 77 / 57 / 42 / 30 % | 144 s | 76 % |
| **n_apb30** | **`leavesPerBattery` 45 → 30** | **80 % (74 %)** | 80 / **62** / 50 / 41 % | 181 s | **80 %** |
| n_bat4 | `batteries`/`maxBatteries` 3 → 4 | 90 % (84 %) | 90 / 72 / 55 / 40 % | 203 s | 89 % |

- A stronger sand bounce makes things **worse**: it throws Nutmeg into the hanger heads, so 6-year-old survival also drops, 23 → 18 s.
- `leavesPerBattery` 30 is the smallest change that gets a casual adult over the planet-1 hump (≥ 80 %). It also rewards the leaf lines the combo is about. Ringed Sand at 62 % is a little above the fork's ≈ 50 % aim, but most adults now see 3 of the 4 planets. Four hearts would make Normal look like Easy.
- The full `run.js --tags=rec --diffs=normal` table (seeds 1–100) says the same: adult planet 1 70 → 76 %, Ringed Sand 48 → 58 %, ×5 reached 78 → 81 %. Nothing changes for kids or exploits; they all still die on planet 1.

## 5. Recommended changes (`tests/sim/proposed.json`)

| file / key | old → new | why |
|---|---|---|
| `world.js` `DIFFICULTY.normal.leavesPerBattery` | **45 → 30** | A casual adult clears planet 1 in 74 % → **80 %** (200 seeds) and reaches Ringed Sand in 52 % → 62 %. Median survival is 122 → 181 s. The combo is unchanged (×5 reached 84 → 85 %, time at ×5 51 → 52 %). |

Nothing else in CONFIG or DIFFICULTY needs to change. Easy meets both kid targets, and every Easy candidate made things worse
for the 4-year-old. Hard is a fair challenge. Update the comment on `normal:` in `world.js` and the sim-check line in
`MECHANICS.md` §6 with the numbers above.

## 6. Other findings (code, not CONFIG; for the integrator)

1. **The title demo runs on Normal** (`main.js` `makeWorld(…, forTitle)` → `'normal'`, bot skill 0.85). Bot 0.85 powers down before the 50 s demo reset in **8 of 20** Normal rounds; on Easy, 0 of 20. MECHANICS §9 says the demo runs on Easy. Suggestion: `forTitle ? 'easy'`. Then the attract screen almost never shows Nutmeg crashing.
2. **The first leaf comes at 6.5 s on Easy.** The intro arc is placed at `visibleRight + 50` (x 1150), so it has to scroll 890 px while the speed eases up from 60 px/s. No CONFIG key fixes this without risking pop-in on a 2.2:1 phone. Suggestion: add the 3 intro leaves at `reset()` near x 560–650 instead. They would be visible on the Ready screen, which doesn't scroll, and caught about 2.5 s after the first tap. This would also give the 4-year-old a pip before the first obstacle (4.5 s).
3. **The ceiling is not a safe lane.** The ceiling-hugger's bumps are all hanger chains (100 %). It does not need any change.

## 7. Reproduce

```
node tests/sim/run.js --tags=base                         # baseline (≈ 11 min on 2 cores)
node tests/sim/run.js --tags=rec --diffs=normal           # with tests/sim/proposed.json
node tests/sim/sweep.js --cfgfile=tests/sim/candidates.json --tags=n_apb30 --diffs=normal --players=adult,bot0.85 --n=200
node tests/sim/run.js --tags=base --reach                 # + exact no-hit path proof (slow; not run for this report)
```
