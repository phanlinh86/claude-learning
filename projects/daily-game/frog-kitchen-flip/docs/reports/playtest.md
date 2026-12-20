# Mochi's Snowy Kitchen: high-speed playtest (snowflakes, snow jar, new light curve)

Date: 2026-12-20. Playtester: headless high-speed sims plus one in-browser run. This was report-only: nothing in `game/` was edited.

**About 32,000 simulated rounds:**
- **6,600 full rounds**: 2 builds × 3 difficulties × 11 player models × 100 seeds, ≤ 330 s each.
- 4,000 Easy tuning-sweep rounds.
- 18,000 Easy Level-1 rounds for the kid guard-rail (4 kid models × 1,500 seeds × 3 builds).
- 1,440 exploit rounds.
- 30 runs of up to 30 minutes for the health check.
- A track-only supply check.
- **One Chromium run**: 150 s wall time at `?bot=1&speed=8`, about 1,190 s of game time.

## 0. Verdict
1. **The fork is healthy.**
   - No NaN, out-of-corridor or stall frames in any round.
   - Every world array stays bounded over 30-minute runs.
   - The browser run went through 17 level changes with no console errors, and frame times were stable.
2. **Pacing is on target.**
   - Levels last 62 / 68 / 72 / 76 s on every difficulty, inside the 45–90 s aim.
   - The first point comes after 0.9 s on Easy, 0.7 s on Normal and 0.6 s on Hard.
3. **Level 1 for a 6-year-old on Easy: 98.8 %** (1,500 seeds, 18 fails). That is above the ≥ 95 % guard-rail and the same as the firefly build (99.0 %).
4. **The swirl is neither harder nor easier to catch than the fireflies.** With the same seeds and the same hazard tracks, catch rates match within ±2 points for every model, and the jar averages match within ±0.1 of a tier (§3).
5. **The jar matters on Normal and Hard, but not on Easy.**
   - On Normal, the average multiplier is ×3.81 for a careless adult, ×4.76 for a casual adult and ×5.81 for the skilled bot.
   - On Easy, a careless adult sits at ×5.7 after the first minute (average ×5.29, reaches ×6 in 100 % of rounds), only 0.46 below a casual adult.
   - **Recommended change (Easy only): `difficulty.easy.leafK` 0.5 → 0.3 and `difficulty.easy.away` 0.5 → 0.8.** The careless adult then averages ×4.32, while casual stays at ×5.60 and the bot at ×5.82. Kid survival and the Level-1 clear rate are unchanged (§5).

## 1. How it was tested
- `tests/sim/twist.js` runs whole games of `MK.World` at a fixed dt of 1/60 s, 960×540, ≤ 330 s, with the models in `players.js`:
  - **kid, 3 y** (new: reacts in 0.9–1.3 s, forgets 12 %, random taps 0.15/s, chases snowflakes 45 % of the time and never checks the landing)
  - **kid, struggling 4 y**
  - **kid 4–6**
  - **kid, steady 6 y**
  - **casual adult** (reacts in 0.3–0.5 s, checks the landing, chases only when safe)
  - **careless adult** (the same hands, but never flips for a snowflake)
  - `MK.Bot` at skill 0.5, 0.7 and 0.9
  - **spam tap** (4 taps/s)
  - **never-flip idler** (new)
- **`old` variant**: `../dragon-castle-flip/game/js/world.js` (firefly figure-eight, smaller hover box, castle light curve), loaded with `SF` → `MK`.
  - Hazards and snowflakes have their own RNG streams, so every seed gets **the same hazard track** in both builds. Only the collectible motion and placement differ.
- Every drop of the jar is classified:
  - **starved**: nothing passed Mochi in the window before the drop.
  - **skipped**: snowflakes passed, but only on the other surface or in the air.
  - **missed**: a snowflake on her own surface went by un-caught.
- Other scripts:
  - `ch1-kids.js`: Easy Level 1, now with a `current | old | ov:{json}` build argument.
  - `supply-check.js` and `twist-exploits.js`: now take an optional overrides argument.
  - `health.js` (new): 30-minute runs that track array lengths.
  - `browser-check.js` (new): the Playwright run.
- **Results:** in `tests/sim/results/`, files `playtest-main.md|json`, `playtest-easy-sweep*.md`, `playtest-ch1-kids.md`, `playtest-exploits.md`, `playtest-health.md`, `playtest-supply.md` and `playtest-browser.json`.

## 2. The current build: survival, pacing, score, jar (100 seeds per row)
### Easy
| model | clear L1/2/3/4 % | survive p50 s | score p10 / p50 / p90 | avg × | reach ×6 % | drops/min | hits/min |
|---|---|---|---|---|---|---|---|
| kid, 3 y | 65 / 7 / 0 / 0 | 88 | 940 / 3,190 / 5,890 | 4.11 | 78 | 0.47 | 3.96 |
| kid, struggling 4 y | 78 / 13 / 2 / 0 | 99 | 1,190 / 3,840 / 6,650 | 4.34 | 87 | 0.38 | 3.56 |
| kid 4–6 | 94 / 58 / 22 / 10 | 156 | 2,940 / 7,140 / 16,380 | 5.01 | 94 | 0.54 | 2.41 |
| kid, steady 6 y | 99 / 86 / 67 / 52 | 324 | 5,060 / 17,350 / 21,500 | 5.40 | 100 | 0.61 | 1.52 |
| casual adult | 100 × 4 | 330 | 20,740 / 22,330 / 24,160 | 5.75 | 100 | 0.48 | 0.25 |
| **careless adult** | 100 × 4 | 330 | 14,350 / 16,500 / 18,540 | **5.29** | **100** | 1.61 | 0.25 |
| bot 0.5 | 100 × 4 | 330 | 14,870 / 17,020 / 19,280 | 5.28 | 100 | 1.46 | 0.51 |
| bot 0.9 | 100 × 4 | 330 | 25,450 / 26,590 / 28,360 | 5.84 | 100 | 0.03 | 0.01 |
| spam 4/s | 3 / 0 / 0 / 0 | 36 | 600 / 1,120 / 2,400 | 2.96 | 38 | 0.00 | 7.80 |
| never-flip idler | 5 / 0 / 0 / 0 | 43 | 230 / 530 / 1,260 | 2.11 | 8 | 0.80 | 6.99 |

### Normal / Hard (adults and good players; the game starts on Easy)
| model | Normal: clear L1/4 %, survive p50 s | Normal: score p50, avg × | Hard: clear L1/4 %, survive p50 s | Hard: score p50, avg × |
|---|---|---|---|---|
| kid, steady 6 y | 38 / 0, 52 s | 1,530, ×3.21 | 13 / 0, 37 s | 1,180, ×2.93 |
| casual adult | 94 / 60, 330 s | 20,140, **×4.76** | 87 / 27, 175 s | 10,700, ×4.58 |
| careless adult | 88 / 40, 235 s | 9,670, **×3.81** | 89 / 31, 179 s | 9,050, ×4.20 |
| bot 0.5 | 87 / 27, 182 s | 7,350, ×4.00 | 78 / 9, 122 s | 6,160, ×4.21 |
| bot 0.9 | 100 / 100, 330 s | 31,480, **×5.81** | 100 / 100, 330 s | 34,750, ×5.80 |
| spam 4/s / idler | 0 / 0, 13 / 16 s | 160 / 170 | 0 / 0, 12 / 13 s | 160 / 130 |

- **Time per level: 62 / 68 / 72 / 76 s** for every model that gets there, on every difficulty. In the browser, a level change came every 64–80 game seconds, door breather included.
- **First point: 0.9 / 0.7 / 0.6 s** (Easy / Normal / Hard): the welcome line of 3 snowflakes.
- **Starved drops: 0.0 % in all 66 rows.** Every drop comes from a choice or a miss. The supply rule still holds after the larger drift box (§6).
- **Multiplier over time** (average × per 30 s of play):

| model | over time |
|---|---|
| careless adult, Normal | 2.6 3.5 4.1 4.0 4.1 3.9 4.3 … |
| casual adult, Normal | 3.4 4.7 4.9 4.9 5.1 … |
| bot 0.9, Normal | 4.5 5.9 5.9 … |
| careless adult, Easy | 2.7 4.7 5.4 5.6 5.7 5.7 5.7 … (it parks just under ×6) |

- **Max multiplier p50** is ×6 for every surviving model. The exceptions:

| model | max × p50 |
|---|---|
| kid models on Normal / Hard | ×3–5 |
| spam | ×2–5 |
| idler | ×2–3 |

## 3. Snowflake swirl vs fireflies (same seeds, same hazard tracks)
| caught % · avg × | Easy now | Easy fireflies | Normal now | Normal fireflies | Hard now | Hard fireflies |
|---|---|---|---|---|---|---|
| kid, 3 y | 63 · 4.11 | 64 · 4.00 | 58 · 2.06 | 56 · 1.94 | 55 · 1.77 | 56 · 1.98 |
| kid 4–6 | 63 · 5.01 | 63 · 5.09 | 58 · 2.67 | 59 · 2.70 | 59 · 2.54 | 57 · 2.47 |
| kid, steady 6 y | 64 · 5.40 | 65 · 5.45 | 60 · 3.21 | 60 · 3.17 | 59 · 2.93 | 58 · 2.98 |
| casual adult | 69 · 5.75 | 70 · 5.74 | 60 · 4.76 | 60 · 4.70 | 58 · 4.58 | 58 · 4.56 |
| careless adult | 49 · 5.29 | 49 · 5.28 | 45 · 3.81 | 45 · 3.77 | 50 · 4.20 | 50 · 4.17 |
| bot 0.9 | 86 · 5.84 | 86 · 5.84 | 83 · 5.81 | 83 · 5.80 | 82 · 5.80 | 82 · 5.79 |

- **No meaningful difference.** The swirl's reach (±0.178 × ±0.141 u) and peak speed (≈ 0.4 u/s) are close to the figure-eight's (±0.19 × ±0.125 u). Against the 0.22 u catch radius, ×1.35 on Easy, both are slow enough that a pass along the surface catches what the old motion caught.
  - The own-surface "missed" share of drops moves by a few points either way with no pattern: Easy kid 11 vs 9 %, Hard kid 4 y 31 vs 29 %, Normal casual 23 vs 25 %.
- **Level 1 on Easy, 1,500 seeds per row** (`ch1-kids.js`):

| kid model | snowflakes (now) | fireflies |
|---|---|---|
| kid, 3 y | 61.5 % (577 fails) | 61.1 % (583) |
| kid, struggling 4 y | 78.6 % (321) | 80.2 % (297) |
| kid 4–6 | 94.1 % (88) | 94.5 % (83) |
| **kid, steady 6 y** | **98.8 % (18), 1.42 hits, 4 hearts left** | 99.0 % (15), 1.40 hits |

The differences are all within noise. The largest, for the 4-year-old, gives p ≈ 0.27.
- In the 100-seed table, the struggling 4-year-old clears Level 2 in 13 % of rounds vs 24 % for the fireflies. That is small-sample noise: those runs fail on the same hazards, and the kids' hits/min are 3.56 vs 3.22. The 1,500-seed Level 1 numbers above are the reliable ones.

## 4. Health, exploits, browser
- **Health** (`health.js`, up to 30 min of game time, bots, careless adult, spam and idler × 3 difficulties × 2 seeds):
  - 0 NaN frames, 0 stall frames.
  - The longest rescue was 1.37 s.
  - The level keeps advancing: 26 levels in 30 min, at most 76 s between doors.
  - Max array lengths, first half → second half of the run: roofs/rails ≤ 8, obstacles ≤ 10, **leaves ≤ 48**, hazards ≤ 12, lamps 12, calm 1, plans 3. The arrays are bounded and do not grow.
  - Note: bots 0.9 and 1.0 gave identical runs because neither makes a mistake on these seeds.
  - Across the 6,600 main rounds, there were also 0 NaN, 0 out-of-corridor and 0 stall frames.
- **Exploits** (`twist-exploits.js`, 40 seeds × ≤ 200 s). None of them pays:

| exploit | Easy | Normal / Hard |
|---|---|---|
| ping-pong | survives 39 s, ×3.06, 1,310 pts | survives 12–17 s |
| stay on the ceiling | 42 s, ×2.07 | 12–17 s |
| never tap | 43 s, ×2.03 | 12–17 s |
| spam 4/s | 36 s, ×2.80 | 12–17 s |

  On Easy, every exploit ends before the first door (the casual adult scores 11,540).
- **Browser** (`browser-check.js`, Chromium 1024×768, `?bot=1&speed=8&autostart=1&mute=1`, 150 s wall time):
  - It ran at ×8.0, 1,193 s of game time, and reached **level 17 with 17 clean level changes**.
  - The light at each level start followed the new curve: dawn ≈ 1.0, noon 1.0, sunset 0.78–0.80, night 0.60–0.62. `lampsOn` was true exactly on the sunset and night levels.
  - The bot never lost: 0 restarts, 5 hearts at the end.
  - **No page errors and no console errors.** The only messages were 4 Chrome warnings that the AudioContext needs a user gesture, which is expected with autostart and no tap.
  - **Frame times:** mean 17.7 ms, p50 16.7 ms, p95/p99 33.3 ms (occasional double frames on a 2-core box that was also running the sims), one spike of 150 ms.
  - The mean frame time was **17.9 ms in the first half and 17.5 ms in the second**, so there is no slowdown over time.
  - Weather particles peaked at 97, snowflakes at 30 and obstacles at 7. Screenshot: `tests/out/browser_check.png`.

## 5. Recommendation: make the jar matter on Easy (Easy only)
**Problem.** On Easy, the snowflakes under Mochi's feet (`leafK` 0.5) plus the supply rule, which puts only half of its patterns on the far surface (`away` 0.5), keep the jar near full without any flips. The careless adult parks at ×5.7 and the "flip for snowflakes" choice is worth only 0.46 of a tier.

I tried changing the melt window first. **It does not help**, because the supply rule scales with the window: a shorter window simply places more snowflakes. Candidates tried (100 seeds, Easy):

| Easy candidate | careless avg × | casual avg × | bot 0.9 | kid 4 y / kid 4–6 / kid 6 y avg × | kid 4–6 clear L1 % |
|---|---|---|---|---|---|
| **current** (window 8, leafK 0.5, away 0.5) | **5.29** | 5.75 | 5.84 | 4.34 / 5.01 / 5.40 | 94 |
| window 6 | 5.18 | 5.74 | 5.86 | 4.50 / 5.07 / 5.41 | 92 |
| away 0.8 | 5.18 | 5.73 | 5.84 | 4.34 / 4.94 / 5.36 | 94 |
| window 7 + away 0.8 | 5.09 | 5.72 | 5.85 | 4.43 / 4.98 / 5.38 | 95 |
| **leafK 0.3 + away 0.8 (recommended)** | **4.32** | **5.60** | **5.82** | 3.86 / 4.47 / 5.05 | 93 |
| leafK 0.2 + away 0.9 + window 7 | 2.98 | 5.44 | 5.82 | 3.45 / 4.23 / 4.64 | 94 |

The last candidate is too harsh for small kids.

**Exact CONFIG change** (`game/js/world.js`, `CONFIG.difficulty.easy`):

| key | before | after |
|---|---|---|
| `difficulty.easy.leafK` | 0.5 | **0.3** |
| `difficulty.easy.away` | 0.5 | **0.8** |

Normal and Hard already use 0.3 / 0.8, so this makes the three presets consistent. Easy keeps its own 8 s window, ×1.35 catch radius and "keep half on a bump".

**Before → after (Easy):**

| | before | after |
|---|---|---|
| careless adult avg × (over time) | 5.29 (2.7 4.7 5.4 5.6 5.7 5.7 …) | **4.32** (2.2 3.3 4.1 4.3 4.7 4.7 4.9 …) |
| casual adult / bot 0.9 avg × | 5.75 / 5.84 | 5.60 / 5.82 |
| spread careless → casual | 0.46 tier | **1.28 tiers** |
| score p50: careless / casual / bot 0.9 | 16,500 / 22,330 / 26,590 | 11,680 / 18,730 / 23,590 (casual ÷ careless 1.35 → 1.60) |
| kids avg × (3 y / 4 y / 4–6 / 6 y) | 4.11 / 4.34 / 5.01 / 5.40 | 3.60 / 3.86 / 4.47 / 5.05 (every kid model still reaches ×6 in 65–100 % of rounds) |
| **6-year-old, Easy L1 clear (1,500 seeds)** | 98.8 % (18 fails), 1.42 hits | **99.0 % (15 fails), 1.41 hits** |
| Easy L1 clear: 3 y / 4 y / 4–6 (1,500 seeds) | 61.5 / 78.6 / 94.1 % | 60.3 / 78.1 / 94.8 % (noise) |
| kid hits/min (4 y / 4–6 / 6 y, 100 seeds) | 3.56 / 2.41 / 1.52 | 3.41 / 2.49 / 1.47 |
| Easy drops/min: careless / kid 4–6 | 1.61 / 0.54 | 2.66 / 0.95 (the melt is now seen and heard) |
| starved drops | 0.0 % | 0.0 % |
| supply check, Easy: snowflakes/min, longest gap | 63, 4.02 s | 53, 4.02 s |
| exploits on Easy (avg ×) | 2.03–3.06 | 1.73–2.73 (they pay even less) |
| Normal / Hard | — | unchanged (the keys are Easy-only) |

**Follow-ups outside my write scope:**
- No test in `tests/unit` or `tests/e2e` references `leafK` or `away` (checked with grep). Re-run the unit tests and `functional.js` after applying anyway, because snowflake counts on Easy go down by about 15 %.
- `docs/MECHANICS.md` §7 (supply check table, Easy row) and `docs/DESIGN.md` §10 should be updated with the numbers above.

## 6. Other observations (no change proposed)
- **The supply rule is a hair over its ½-window promise on Easy.**
  - The longest snowflake-free stretch is 4.02 s against a target of 4.0 s; 0.23 % of gaps are over half the window.
  - It is the same on Normal (2.59 vs 2.5) and Hard (2.26 vs 2.25), and in the firefly build.
  - It is harmless: the drop needs a full window, and the starved share is 0.0 %. If you want it exact, `gen.supply` 0.5 → 0.48 would cover it, but that was not simulated.
- **Hard: careless ≈ casual** (×4.20 vs ×4.58). On Hard the casual model rarely finds a safe chase. The bot at 0.9 still reaches ×5.8, so the skill ceiling is there. This was already the case in the castle game.
- **Kid, 3 y on Easy: Level 1 clear is about 61 %.** Easy was tuned for 4–6-year-olds (kid 4–6: 94 %, 6 y: 99 %). A 3-year-old will often need a second try at Level 1.
  - If this game is meant for 3-year-olds too, the first lever to try is `difficulty.easy.hearts` 5 → 6. That was not simulated, because it is outside the brief's guard-rail.
- **Lights:** `lampsOn` turns on exactly on the sunset and night levels. The DESIGN override (0.85 instead of 0.75) works as documented.
  - The darker sunset (0.80 → 0.70) and night (0.62 → 0.52) don't affect the sim models: none of them has `darkReact` set. Visibility is the visual tester's area.
