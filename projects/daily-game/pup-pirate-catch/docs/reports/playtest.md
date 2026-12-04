# Rivet's Treasure Catch: high-speed playtest (2026-12-04)

**Verdict: the game is fair and fun, Level 1 (Sunny Cove) is very winnable, and none of the exploits work. I propose three small CONFIG changes (Normal endless pacing and the snow cadence for kids) and two medal thresholds.** Nothing in `game/` was edited. The proposals are in `tests/sim/tune/proposed.json` and were re-simulated through `new RT.World({ config })`, exactly as `main.js` builds a world.

## How it was tested
- Harness: `tests/sim/playtest.js` (extended for this pass). It plays headless and deterministic, at 1/60 s frames with 1/120 s sub-steps. Players act only through `setMove` / `setTarget` / `action`.
- **4,680 full games** (2 × 2,340): 13 player models × Easy / Normal / Hard × 60 seeds, with a 30-minute cap, once on the baseline and once with the proposal. On top of that, 7 screening variants × 120–240 games.
- Player models:
  - Bots at skill 0.5 / 0.8 / 1.0.
  - **kid4** (4-year-old): reacts in 0.45–0.6 s, aims with ±34 px of noise, picks the closest coin, has lapses, dodges only 25% of coconuts, sometimes chases a coconut, and hops at random.
  - **kid6** (6-year-old).
  - **casual** adult.
  - Exploit models:
    - **spamJet**: plays like the casual adult but hops whenever the hop is charged.
    - **park**: stands still in the middle.
    - **parkJet**: parks and spams the hop.
    - **ship**: follows the ship's hull.
    - **shipJet**: follows the muzzle and spams the hop.
    - **jitter**: wiggles a finger at ±90 px, 3 Hz.
    - **mash**: random targets plus hops.
- New in this pass:
  - The ship-tracking models.
  - Medals are read live from `game/js/ui.js` (the old harness still had 300 / 1000 / 2200 / 4000), and the `MEDALS` environment variable overrides them.
  - A coconut-X vs coin-X overlap metric.
  - A wind-slide metric: how far the X slides, how much time is left, and the slide in the last 1 s.
  - `tests/sim/milestones.js` (score after L1 / loop 1 / 2 / 3, and score percentiles).
- Full tables: `tests/sim/results/playtest_baseline.md` and `playtest_proposed.md`.
- Reproduce with `node tests/sim/playtest.js --n 60 --cap 30 --tag proposed --overrides tests/sim/tune/proposed.json` (about 23 min on 2 cores).

## Baseline findings

### 1. Level 1 is very winnable (no change needed)
| Model | Diff | Clear L1 | Sunny catch rate | L1 median s | First catch after "go" |
|---|---|---|---|---|---|
| kid4 | **Easy** | **100%** | 0.91 | 48 | 4.4 s |
| kid6 | **Normal** | **100%** | 0.97 | 46 | 3.6 s |
| kid4 | Normal | 100% | 0.84 | 52 | 3.6 s (p90 5.6) |
| casual | Normal | 100% | 1.00 | 45 | 3.5 s |

Time to the first point is 3.3–4.4 s for every real player model (intro 1.4 s + 0.4 s + aim 0.6–0.8 s + flight). Every human model scores on the first coin it tries for.

### 2. Per-level duration (target 45–90 s): it fits, and snow is the long one
The table shows median seconds per level, for loop 1 and the last level of loop 2.

| Model | Diff | Sunny | Rain | Wind | Snow | L8 (snow, loop 2) |
|---|---|---|---|---|---|---|
| kid4 | Easy | 48 | 55 | 61 | 75 | 72 |
| kid6 | Normal | 46 | 57 | 67 | 82 | 81 |
| casual | Normal | 45 | 54 | 60 | 70 | 74 |
| kid4 | Normal | 52 | 65 | 74 | **94** | 89 |
| kid4 | Hard | 58 | 68 | 77 | **109** | – |

Only a 4-year-old on Normal or Hard goes over 90 s, and only in snow. A 4-year-old belongs on Easy.

### 3. Catch rate per zone: snow is where kids struggle
| Model | Diff | Sunny | Rain | Wind | Snow |
|---|---|---|---|---|---|
| kid4 | Easy | 0.91 | 0.91 | 0.90 | **0.82** |
| kid6 | Easy | 0.99 | 0.98 | 0.97 | **0.84** |
| kid6 | Normal | 0.97 | 0.95 | 0.87 | **0.80** |
| casual | Normal | 1.00 | 0.99 | 0.98 | 0.95 |
| bot 1.0 | Normal | 0.99 | 0.99 | 0.99 | 1.00 |

The obvious suspect was frosty-sand grip, and it is **not** the cause. With `snowGrip` 0.35 → 0.5, kid6 on Normal snow only went 0.80 → 0.81, and kid4 on Easy did not move. The cause is shot density. Snow has the **shortest** gap (1.7 s on Normal, 2.2 s on Easy) and also the **slowest** flights (×0.85 → about 3.0 s). That keeps 2–3 coins in the air, and children who go for the closest coin lose the chain. Slide is still the main zap cause for the perfect bots ("snow slide" is 32–55% of their zaps), but they rarely get zapped at all.

### 4. Heart-loss causes
- **Kids:** "no dodge" (they ignore the coconut) causes about 60% of zaps, "mistook it for a coin" 12–24%, distraction 3–16%. These are behaviour, not unfairness. The coconut is never hidden under a coin (see 5). Rain has the most zaps for kids (kid6 Normal 0.88/min, kid4 Normal 1.03/min), because rain coconuts are 16% of shots and fall ×1.15 faster.
- **Casual adult (Normal):** late dodge 49%, no dodge 37%, wind push 11%, snow slide 3%.
- **spamJet:** "during Spring Hop" causes 26–31% of its zaps. A hop commits you mid-air, so spamming it is self-punishing.

### 5. Fairness: coconut X vs coin X
For every coconut, I counted a pending coin whose X is within 46 px (catch half-width + 10) and whose crossing is within 0.7 s.

| | Easy | Normal | Hard |
|---|---|---|---|
| Overlap ≤ 0.7 s (all levels) | 0–1% | 0% | 0% |
| Overlap ≤ 0.7 s, Sunny Cove loop 1 | 0% | 0% | 0% |
| Same spot (≤ 30 px, ≤ 0.35 s) | 0% | 0% | 0% |
| Within 1.2 s (readable, 2 separate catches) | 0–8% | 0–3% | 1–6% |

Out of 140,000+ coconuts, none landed on top of a coin. The `_aim` keep-out (110 px / 0.7 s) works.

### 6. Wind: how far a gust pushes a coin, and can a kid follow the X?
These numbers cover Windy Point, loop 1, coins only. Gold moves about half as much.

| Diff | Slide p50 / p90 / max | X leaves the basket width | Time left when it does | Speed needed p50 / p90 | Slide in the last 1.0 s p99 / max |
|---|---|---|---|---|---|
| Easy | 35 / 60 / 72 px | 45% of coins | 3.1 s | 5 / 9 px/s | 5 / 8 px |
| Normal | 51 / 91 / 106 px | 70% | 2.5 s | 11 / 23 px/s | 9 / 19 px |
| Hard | 65 / 115 / 136 px | 70% | 2.3 s | 20 / 37 px/s | 18 / 32 px |

- Almost all of the slide happens **at launch**. The aim telegraph plans the X without wind, and the first in-flight prediction uses the gust, so the X glides over about 50 px within roughly 0.3 s, with 2.3–3.1 s still to go.
- A late slide never exceeds the basket half-width (36 px Normal / 44 px Easy). In 0 of more than 50,000 coins did the X move out of reach in the last second.
- The slide is easily catchable, even for a kid. Catch rates for slid and calm coins are nearly equal: kid6 Normal 84% vs 87%, kid4 Easy 88% vs 85%. Kids catch less in wind because of their aim noise, not because the X runs away.
- No CONFIG change is needed. An optional code polish (not CONFIG, not done): plan the telegraph X with `_windAhead()` instead of 0 in `_planPeek`. The X would then appear in the right place and the glide at launch would go away.

### 7. Exploits: none work
| Model (Normal) | Catch rate | Survival median | Score median | Clear L1 |
|---|---|---|---|---|
| park (stand still in the middle) | 0.12 | 6.6 min | 420 | 62% (334 s) |
| parkJet | 0.13 | 6.5 min | 400 | 58% |
| ship (track the hull) | 0.12 | 6.1 min | 350 | 50% |
| shipJet (track the muzzle + hop spam) | 0.11 | 6.1 min | 330 | 50% |
| jitter (wiggle) | 0.11 | 10.3 min | 590 | 85% (359 s) |
| mash | 0.11 | 10.0 min | 580 | 82% |
| spamJet (casual + hop spam) | 0.97–1.00 | 9.9 min | 8,820 | 100% |
| *casual (reference)* | 0.98–1.00 | 10.1 min | 9,710 | 100% |

- Targets are uniform over the beach and are not tied to the ship, so there is no "typical spot". Standing under the ship or in the middle catches 11–17%.
- 40% of coconuts aim within ±150 px of Rivet, so a parked Rivet keeps getting bonked. Standing still is the worst strategy.
- Hop spam scores *less* than plain play (−9% on Normal) and loses hearts while airborne.
- On Easy, park and jitter survive a long time (17–28 min) because coconuts are rare, but they score only 1,500–2,100. That is harmless.

### 8. Endless pacing: the casual adult on Normal lasts 10.1 min (target 10–15)
| Model (Normal) | Survival p25 / median / p75 | Dies at level (median) |
|---|---|---|
| casual | 9.0 / **10.1** / 13.2 min | 9 (rain, loop 3) |
| bot 0.8 (title demo) | 11.9 / 14.3 / 16.6 min | 13 |
| kid6 | 6.2 / 7.7 / 8.7 min | 7 |

The median sits right on the low edge, and a quarter of casual runs are under 9 min. Hearts only refill on clears in loop 1 (`healLaps` 1). From loop 2, coconut density climbs and no heart comes back.

### 9. Medals: bronze 700, silver 3000, gold 8000, platinum 18000
These are scores at game over, with the baseline numbers. Medals don't depend on difficulty, and the best score is stored per difficulty.

| Model | Diff | none / bronze / silver / gold / platinum | Final score p20 / p50 / p80 |
|---|---|---|---|
| kid4 | Easy | 0 / 2 / 23 / 75 / 0% | 7,670 / 9,540 / 11,860 |
| kid4 | Normal | 2 / 60 / 38 / 0 / 0% | 1,830 / 2,650 / 3,610 |
| kid6 | Normal | 0 / 7 / 92 / 2 / 0% | 3,960 / 5,080 / 5,970 |
| casual | Normal | 0 / 0 / 20 / 80 / **0%** | 8,060 / 9,710 / 12,620 |
| bot 0.8 | Normal | 0 / 0 / 5 / 73 / 22% | 11,150 / 14,710 / 18,390 |
| park | Normal | 95 / 5 / 0 / 0 / 0% | 120 / 420 / 590 |

- **Bronze 700 fits.** At game over, 98–100% of kids on Normal and 100% on Easy reach it, while exploit players on Normal reach it only 5–32% of the time. A lower bronze (500–600) would hand it to park and mash.
- **Silver 3000 is a bit high** for "a child's first weather loop". Of the 6-year-olds who clear loop 1 on Normal, only 56% have 3,000 at that moment, and only 8% of the 4-year-olds.
- **Gold 8000 fits** "two loops for an adult on Normal": the casual score after L8 is 8,030–8,280.
- **Platinum 18000 is out of reach** for the intended "top ~20% of casual adults". Only 2% of casual adults get there on Normal, even after the proposal. This game scores about 900–1,000 points a minute (a ×3 streak is easy to hold), so platinum must come down.

## Proposed changes (exact)

### CONFIG (`game/js/world.js`; Normal = CONFIG; Hard overrides `dropGap` itself and never heals, so Hard is unaffected)
| Key | Old → New | Why |
|---|---|---|
| `healLaps` | `1` → `2` | +1 heart on each clear in loop 2 as well. The casual adult's Normal survival goes from 10.1 to 12.6 min (target 10–15), and the 6-year-old's from 7.7 to 10.0 min. Loop 1 is unchanged. |
| `dropGap` | `[2.2, 1.95, 1.85, 1.7]` → `[2.2, 1.95, 1.85, 1.9]` | Snow on Normal: 2–3 slow (3.0 s) coins in the air at once broke the children's chains. Snow catch rate goes from 0.80 to 0.84 (kid6) and from 0.68 to 0.75 (kid4). |

### DIFFICULTY
| Key | Old → New | Why |
|---|---|---|
| `easy.dropGap` | `[2.8, 2.5, 2.35, 2.2]` → `[2.8, 2.5, 2.35, 2.5]` | Snow on Easy. Catch rate goes from 0.82 to **0.89** (kid4) and from 0.84 to **0.93** (kid6), so it now matches the other zones (0.90 / 0.97). |

### Medals (`game/js/ui.js` `MEDALS`)
| Medal | Old → New | Why |
|---|---|---|
| bronze | 700 (keep) | Kids reach it at game over; it filters out exploits. |
| silver | `3000` → **`2500`** | A 6-year-old who clears loop 1 on Normal gets it (95% vs 56%). |
| gold | 8000 (keep) | About two loops for an adult on Normal. |
| platinum | `18000` → **`13000`** | About the top 20% of casual adults on Normal, with the proposal: p80 = 13,080. |

New line: `MEDALS: [['bronze', 700], ['silver', 2500], ['gold', 8000], ['platinum', 13000]],` (and update the comment above it).

### Considered and rejected
- `snowGrip` 0.35 → 0.5: no gain for kids (0.80 → 0.81), and it weakens the "frosty sand" identity of the level.
- `lapPuff` 0.12 → 0.10 on Normal: only +0.5 min for the casual adult. `healLaps` is cleaner.
- Fewer snow coconuts (`puffChance` 0.18 → 0.15): within noise.
- Jar targets: not touched (REQUIREMENT fixes 18 / 22 / 26 / 30).

## Before → after (60 seeds per cell, 30-min cap, proposal applied through the World config override)

### Survival and progress
| Model | Diff | Survival median (p25–p75) before → after | Score median before → after | Loop 1 cleared before → after |
|---|---|---|---|---|
| **casual** | **Normal** | 10.1 (9.0–13.2) → **12.6 (11.0–13.9) min** | 9,710 → 11,310 | 100 → 100% |
| kid6 | Normal | 7.7 → 10.0 min | 5,080 → 5,910 | 93 → 92% |
| kid4 | Normal | 5.8 → 6.6 min | 2,650 → 2,960 | 58 → 65% |
| kid4 | Easy | 11.9 → 12.0 min | 9,540 → 9,670 | 100 → 100% |
| kid6 | Easy | 14.4 → 14.0 min | 14,310 → 14,130 | 100 → 100% |
| bot 0.8 (title demo) | Normal | 14.3 → 18.8 min | 14,710 → 18,630 | 100 → 100% |
| spamJet | Normal | 9.9 → 13.2 min | 8,820 → 11,090 | 98 → 98% |
| park / ship / jitter | Normal | unchanged (6.6 / 6.1 / 10.3 min) | 420 / 350 / 590 | 0% |
| all models | Hard | identical (no Hard key changed) | | |

### Level 1 (unchanged by design)
kid6 on Normal: clear 100%, catch 0.97, 46 s. kid4 on Easy: clear 100%, catch 0.91, 48 s. The numbers are identical before and after.

### Snow catch rate (loop 1) and level time
| Model | Diff | Snow catch before → after | Snow L4 median s before → after |
|---|---|---|---|
| kid4 | Easy | 0.82 → **0.89** | 75 → 77 |
| kid6 | Easy | 0.84 → **0.93** | 71 → 73 |
| kid6 | Normal | 0.80 → **0.84** | 82 → 86 |
| kid4 | Normal | 0.68 → 0.75 | 94 → 94 |
| casual | Normal | 0.95 → 0.96 | 70 → 77 |

Snow levels get 2–7 s longer and stay inside 45–90 s for everyone except a 4-year-old on Normal or Hard.

### Medals at game over, with the proposed thresholds 700 / 2500 / 8000 / 13000
| Model | Diff | Reaches bronze / silver / gold / platinum |
|---|---|---|
| kid4 | Easy | 100 / 100 / 83 / 8% |
| kid4 | Normal | 98 / 67 / 0 / 0% |
| kid6 | Normal | 100 / 93 / 17 / 0% |
| kid6 | Hard | 93 / 28 / 0 / 0% |
| casual | Normal | 100 / 100 / 97 / **20%** |
| casual | Hard | 100 / 93 / 12 / 0% |
| park | Normal | 5 / 0 / 0 / 0% |
| jitter | Normal | 32 / 0 / 0 / 0% |
| mash | Normal | 20 / 0 / 0 / 0% |

Note: Easy scores run high, because survival is long and the ×2 / ×3 streak comes sooner. A 6-year-old on Easy reaches platinum 63% of the time. Medals are deliberately the same across difficulties, so that is a generous reward for the youngest players. If that is not wanted, the fix is code, not CONFIG: scale the thresholds by difficulty in `UI.medalFor`.

## Other observations (no change proposed)
- The gold doubloon shows up 1.9–2.6 times per level and makes up 9–10% of coins. Kids catch 74–91% of them.
- Hard plays as intended. The casual adult lasts 8.3 min, and a 6-year-old clears Sunny Cove 98% of the time but rarely finishes loop 1 (35%).
- The bots catch 96–100% of coins at skill 0.5–1.0 on Easy and Normal, so the bot 0.8 title demo looks competent.
- On Easy, a casual adult lasts 21 min. Easy is tuned for 3–5 year olds, so that is fine.
