# Sprocket's Aurora Pop: high-speed playtest of the shield bubble

Date: 2026-12-06. Report only: nothing in `game/` was changed. The proposal is in `tests/sim/overrides/proposed.json`.

## TL;DR
- **The concern is confirmed.** On Normal, the shield absorbs **87 % of all snowball hits** for a casual player and
  **81 %** for kid6. Within 10 minutes only **5 %** of casual players and **5 %** of kid6 players lose (3 hearts plus a heal on every loop-1 clear).
  The first heart is lost after a median of **6.7 min** (casual) or **7.1 min** (kid6). Hearts only start to matter in lap 4 (about 15 min in).
- **Dodging hardly matters.** The `tank` model (a casual player who *never* dodges a snowball) does as well as casual for the first
  10 minutes: it died in 13 % vs 5 % of runs and scored 18.1 k vs 19.3 k at 20 min. It is hit 50 % more often, but the shield comes back faster than it is used up.
- **Why:** a casual player pops about 26 gems/min, which is a shield every **~23 s** of play at `shieldEvery` 10, while snowballs touch him
  only 0.7–1.1 times/min. The shield count also keeps running while he is shielded, so after an absorb the next shield is on average only
  5 gems (~11 s) away. "Uptime" stays high mostly because good players are rarely hit, which on its own is fine. The real problem is
  that **almost every hit is absorbed**.
- **Proposal (CONFIG only, two DIFFICULTY presets):** Normal `shieldEvery` 10 → **15**, Hard 10 → **18**, and on Normal and Hard
  a steeper endless ramp `lapSnowball` 0.10 → **0.15** with `snowballCap` 1.4 → **1.75**. Easy is unchanged.
  - Normal: hits absorbed (casual) 87 → **80 %**, hearts lost/min doubles (0.12 → **0.20**), and the first heart is lost after 3.7 min instead of 7.1 for kid6.
    Casual deaths within 20 min go from 50 → **75 %**. `tank` now clearly loses to casual (median survival 12.2 vs 16.9 min).
    kid6 still clears spring **100 %** and the whole first loop **100 %**, and nobody dies in spring.
  - Hard gets real bite: casual dies within 10 min in 60 % of runs (was 38 %), while bot 1.0 is still never in danger.
  - Easy is untouched: **kid4 clears spring 100 % and loses in loop 1 0 %** (nobody dies on Easy in 20 min).
  - Pacing is unchanged (bot 0.8 Normal 49 / 53 / 54 / 53 s per season) and all 8 `playtest.js` checks still PASS.
- **Exploits:** spam-jumping is still not dominant (it is now *worse* than casual on Normal: 11.8 k vs 15.8 k at 20 min). You can't hoard
  more than one shield. The over-shield bonus fell from 17 % to 11 % of a casual player's score. Camping one vent is safe but scores
  ~190 pts/min vs ~1000, so it is not dominant. Snowball fairness: **0 unavoidable bonks** in 192 deep runs (oracle) before and after.

## Method
About **6,400 simulated games** (headless, deterministic, same seeds for every variant, so the comparisons are paired), at 2 workers:

| Run | Models × diffs × rounds | Cap | Command |
|---|---|---|---|
| Baseline (current CONFIG) | 9 × 3 × 40 = 1,080 | 20 min | `node tests/sim/shieldsim.js --n 40 --cap 20 --tag baseline` |
| 11 experiments (Normal / Hard knobs) | 6 × 30 each ≈ 1,900 | 20 min | `--tag exp_* --overrides tests/sim/overrides/exp_*.json` |
| Proposed | 9 × 2 × 40 = 720 (Easy unchanged → identical) | 20 min | `--tag proposed --overrides tests/sim/overrides/proposed.json` |
| Option B (code change, prototype) | 7 × 2 × 40 = 560 | 20 min | `--tag optionB --overrides tests/sim/overrides/optionB_reset.json` |
| Verdict checks, baseline + proposed | 8 × 3 × 40 × 2 = 1,920 | 10 min | `node tests/sim/playtest.js --n 40 --cap 10 --tag pt_*` |
| Exploits + fairness oracle | 4 × 2 × 12 × 2 = 192 | 10 min | `node tests/sim/deep.js --set humans --models standMid,campVent,hugEdge,campSpam --tag shx_*` |

Models: `AP.Bot` at skills 0.4 / 0.6 / 0.8 / 1.0. Human-like models from `players.js`: kid4 (0.55–0.7 s reaction, lapses, dodges 35 %),
kid6 (0.5 s, skates only, dodges 60 %), casual (0.3 s, jumps, dodges 85 %), spamJump (presses Jump every frame). New in this round:
**tank** (casual who never dodges, the "let the shield take it" exploit). Side-by-side tables: `node tests/sim/shieldcmp.js normal baseline proposed`.
Raw results: `tests/sim/results/shield_*.md|json`, `playtest_pt_*.md`, `deep_shx_*.json`.

New sim files (all in `tests/sim/`): `shieldsim.js` (shield metrics, `tank` model, `patch` prototypes for mechanics that need code),
`shieldcmp.js` (comparison table), `overrides/*.json`. `players.js` now also exports `Human` and `BotP` (no behaviour change).

## 1. Baseline: what the shield does today

### Normal (20 min cap, 40 rounds per cell)
| Model | Survival med (min) | Died ≤ 10 / ≤ 20 min | 1st heart lost (med s) | Shield uptime | Shields earned / min | Hits absorbed | Hearts lost / min | Bonus share of score |
|---|---|---|---|---|---|---|---|---|
| bot 0.4 | 20.0 | 3 % / 33 % | 407 | 82 % | 0.90 | 88 % | 0.12 | 11 % |
| bot 0.6 | 20.0 | 3 % / 28 % | 478 | 84 % | 0.81 | 88 % | 0.10 | 11 % |
| bot 0.8 | 20.0 | 0 % / 0 % | 558 | 91 % | 0.44 | 93 % | 0.03 | 12 % |
| bot 1.0 | 20.0 | 0 % / 0 % | never | 97 % | 0.09 | 100 % | 0.00 | 14 % |
| kid4 | 14.5 | 5 % / 93 % | 239 | 69 % | 0.76 | 73 % | 0.27 | 12 % |
| kid6 | 16.6 | 5 % / 75 % | 424 | 76 % | 0.86 | 81 % | 0.20 | 15 % |
| casual | 20.0 | 5 % / 50 % | 402 | 83 % | 0.88 | 87 % | 0.12 | 17 % |
| spamJump | 16.8 | 5 % / 65 % | 347 | 80 % | 0.99 | 84 % | 0.18 | 15 % |
| tank (never dodges) | 16.5 | 13 % / 75 % | 382 | 79 % | 1.08 | 85 % | 0.19 | 16 % |

Deaths per lap (Normal, share of runs): casual 0 / 0 / 5 / 45 %, kid6 0 / 5 / 23 / 48 % (laps 1 / 2 / 3 / 4+). Snowball contacts per minute
barely rise after lap 3 (casual 0.72 → 0.80 → 0.80 → 1.11), because the `lapSnowball` ramp hits its +40 % cap in lap 5.

### Easy and Hard (baseline)
- **Easy:** nobody, in any model, died in 20 min. 85–98 % uptime, 89–100 % of hits absorbed. kid4 clears spring and loop 1 in 100 % of runs.
  For 3–5-year-olds this is what we want, so it stays as it is.
- **Hard:** it already bites (casual dies within 10 min in 38 % of runs, kid6 in 65 %), but `shieldEvery` is the same as Normal (10), so a
  casual player still has 83 % of hits absorbed and bot 0.8 almost never dies (8 % in 20 min).

### Pacing (unchanged by the shield, inside the 45–90 s target)
Bot 0.8 on Normal: spring / summer / autumn / winter **49 / 53 / 54 / 53 s** (loop 2: 46 / 52 / 52 / 58). Casual 46 / 49 / 52 / 54.
kid6 51 / 63 / 63 / 74. kid4 on Easy 44 / 53 / 67 / 76. kid4 on Normal 63 / 81 / 94 / 106 is slightly over 90 s in winter, but kid4 belongs on Easy.
First pop: 1.5–2.0 s (humans), 3.1–4.6 s (patient bots).

## 2. What was tried (Normal, 30 rounds per cell, 20 min cap)
| Variant | kid6 died ≤ 10 min / loop-1 cleared | casual died ≤ 10 / ≤ 20 | tank surv. med vs casual | kid4 (Normal) loop 1 | Verdict |
|---|---|---|---|---|---|
| baseline (every 10) | 5 % / 100 % | 5 % / 50 % | 16.5 vs 20.0 | 100 % | toothless |
| every 15 | 13 % / 100 % | 3 % / 77 % | 12.4 vs 16.6 | 90 % | good |
| every 15 + ramp 0.15 / 1.75 | 27 % / 100 % | 3 % / 67 % | 12.2 vs 16.5 | 90 % | good, fixes the late flattening |
| every 16 + ramp | 20 % / 100 % | 10 % / 87 % | 12.4 vs 16.3 | 87 % | about the same as 15 |
| every 20 | 23 % / 93 % | 17 % / 83 % | 10.1 vs 13.8 | 77 % | too stingy: shield ~1 per 90 s for kids |
| every 15 + ramp + winter gap 5.5 → 5 | 40 % / 90 % | 20 % / 87 % | 10.3 vs 15.0 | 73 % | too hard on kids |
| every 15 + snowballGap [14, 8, 5.5, 5] | 40 % / 97 % | 17 % / 77 % | 11.9 vs 15.3 | 60 % | too hard on kids |
| every 12 + **20 s cooldown** after an absorb (code) | 37 % / 90 % | 37 % / 100 % | 9.4 vs 13.2 | 80 % | strongest, but harsh for kid6 and needs code |
| every 10 + **meter resets on absorb** (code) | 10 % / 100 % | 17 % / 77 % | 11.1 vs 15.4 | 87 % | as good as "every 15" and keeps "every 10th gem" |
| every 12 + reset + ramp (code) | 40 % / 97 % | 17 % / 90 % | 11.7 vs 14.2 | 83 % | a bit too hard on kid6 |

Raising `shieldEvery` hardly moves *uptime* for skilled players. They are rarely hit, so the shield is rarely used. What it does change is how
many hits a struggling player has absorbed, and that decides whether hearts matter. Tightening the snowball schedule inside loop 1 hurts
the kids first, so the ramp is applied **per loop** instead, where it targets long runs.

## 3. Proposal (CONFIG only): `tests/sim/overrides/proposed.json`
```json
{
  "normal": { "shieldEvery": 15, "lapSnowball": 0.15, "snowballCap": 1.75 },
  "hard":   { "shieldEvery": 18, "lapSnowball": 0.15, "snowballCap": 1.75 }
}
```
In `game/js/world.js`, `AP.DIFFICULTY`: add the three keys to `normal: {}` and set `hard.shieldEvery: 18` plus the two ramp keys.
`easy` keeps `shieldEvery: 8` and inherits the old CONFIG ramp (0.10 / 1.4). The CONFIG defaults can stay as they are.
Docs to update with it: MECHANICS §5/§6/§8, DESIGN §1/§5.1 ("every 10th gem" → "every 15th gem on Normal, 8th on Easy, 18th on Hard").
The HUD shield meter reads `shield.every`, so it adapts by itself.

Effect on the endless loop: the snowball rate is ×1.0 / 1.15 / 1.30 / 1.45 / 1.60 / 1.75 in laps 1–6 (was ×1.0 / 1.1 / 1.2 / 1.3 / 1.4 / 1.4).

### Before / after: Normal (40 rounds per cell, 20 min cap)
| Model | Surv. med (min) | Died ≤ 10 min | Died ≤ 20 min | Loop 1 cleared | 1st heart lost (s) | Hits absorbed | Hearts lost / min | Uptime | Shields / min | Score med |
|---|---|---|---|---|---|---|---|---|---|---|
| bot 0.4 | 20.0 → **14.1** | 3 → 23 % | 33 → 80 % | 100 → 95 % | 407 → 196 | 88 → 78 % | 0.12 → 0.24 | 82 → 71 % | 0.90 → 0.88 | 22.9 k → 14.7 k |
| bot 0.6 | 20.0 → 19.6 | 3 → 5 % | 28 → 53 % | 98 → 98 % | 478 → 310 | 88 → 82 % | 0.10 → 0.16 | 84 → 77 % | 0.81 → 0.71 | 24.6 k → 21.5 k |
| bot 0.8 | 20.0 → 20.0 | 0 → 0 % | 0 → 13 % | 100 % | 558 → 631 | 93 → 88 % | 0.03 → 0.06 | 91 → 86 % | 0.44 → 0.46 | 27.4 k → 25.6 k |
| bot 1.0 | 20.0 → 20.0 | 0 % | 0 % | 100 % | never | 100 % | 0.00 | 97 → 95 % | 0.09 → 0.11 | 29.1 k → 27.2 k |
| kid4 | 14.5 → 11.1 | 5 → 35 % | 93 → 98 % | 100 → 88 % | 239 → 215 | 73 → 62 % | 0.27 → 0.39 | 69 → 58 % | 0.76 → 0.64 | 5.1 k → 3.6 k |
| **kid6** | 16.6 → **12.8** | 5 → 25 % | 75 → 88 % | **100 → 100 %** | 424 → **222** | 81 → 72 % | 0.20 → 0.28 | 76 → 68 % | 0.86 → 0.72 | 8.7 k → 6.3 k |
| **casual** | 20.0 → **16.9** | 5 → 3 % | 50 → **75 %** | 100 → 100 % | 402 → 351 | 87 → **80 %** | 0.12 → **0.20** | 83 → 76 % | 0.88 → 0.80 | 19.3 k → 15.8 k |
| spamJump | 16.8 → 13.0 | 5 → 28 % | 65 → 98 % | 100 → 98 % | 347 → 190 | 84 → 75 % | 0.18 → 0.30 | 80 → 70 % | 0.99 → 0.90 | 18.0 k → 11.8 k |
| **tank** | 16.5 → **12.2** | 13 → 35 % | 75 → 98 % | 100 → 100 % | 382 → 190 | 85 → 75 % | 0.19 → 0.31 | 79 → 71 % | 1.08 → 0.93 | 18.1 k → 11.7 k |

Deaths per lap (laps 1 / 2 / 3 / 4+), before → after: casual 0/0/5/45 → 0/3/3/70 %; kid6 0/5/23/48 → 0/25/38/25 %; tank 0/0/13/63 → 0/5/35/57 %.
Casual players still never lose in loop 1. They start to feel the hearts in lap 2–3, and long runs end in lap 4+. So a run has an end, which
gives the best score meaning. With 3 hearts and a heal on every loop-1 clear, kid6 always finishes the first loop. Spring is never lost (0 %).

### Before / after: Hard (40 rounds per cell, 20 min cap)
| Model | Surv. med (min) | Died ≤ 10 min | Loop 1 cleared | Hits absorbed | Hearts lost / min | Score med |
|---|---|---|---|---|---|---|
| bot 0.6 | 15.1 → 8.4 | 35 → 60 % | 93 → 83 % | 83 → 71 % | 0.19 → 0.32 | 18.4 k → 8.6 k |
| bot 0.8 | 20.0 → 20.0 | 0 → 5 % | 100 % | 90 → 82 % | 0.06 → 0.11 | 26.9 k → 24.1 k |
| bot 1.0 | 20.0 → 20.0 | 0 % | 100 % | 99 → 95 % | 0.00 → 0.01 | 29.0 k → 26.6 k |
| casual | 11.5 → **7.4** | 38 → **60 %** | 85 → 83 % | 83 → 72 % | 0.24 → 0.36 | 10.9 k → 6.3 k |
| tank | 9.3 → 4.6 | 57 → 93 % | 83 → 55 % | 81 → 66 % | 0.34 → 0.55 | 7.7 k → 4.0 k |
| kid6 | 8.3 → 5.0 | 65 → 93 % | 65 → 35 % | 76 → 60 % | 0.34 → 0.54 | 4.2 k → 2.0 k |

The loop-1 clear rate for casual is about the same (85 → 83 %). Hard gets harder mainly in laps 2–3, where it should. A gentler alternative
is Hard `shieldEvery` 15 (experiment `exp_H15`: casual died ≤ 10 min 47 %, kid6 83 %).

### Easy: unchanged (baseline numbers stand)
kid4: clears spring 100 %, loop 1 100 %, **died in loop 1 0 %**, died within 20 min 0 %. kid6, casual, every bot: 0 % deaths in 20 min.

### Verdict checks (`playtest.js`, 40 rounds per cell, 10 min cap): all 8 still PASS
| Check | Baseline | Proposed |
|---|---|---|
| kid6 clears spring on Normal | 100 %, median 51 s | **100 %**, median 51 s |
| kid4 clears spring on Easy | 100 %, median 44 s | **100 %**, median 44 s |
| bot 0.8 Normal s per level (45–90) | 49 / 53 / 54 / 53 | 49 / 53 / 54 / 53 |
| bot 1.0 clears loop 1 on Normal | 100 % | 100 % |
| first pop (kid6, Normal) | 1.8 s | 1.8 s |
| spamJump vs casual median score: Easy / Normal / Hard | 16.6 k vs 17.1 k · 10.6 k vs 10.7 k · 8.1 k vs 9.5 k | 16.6 k vs 17.1 k · 9.6 k vs 9.9 k · 4.4 k vs 6.3 k |

## 4. Exploits
| Exploit | Finding (Normal) | Before → after |
|---|---|---|
| **Shield-tank** (never dodge, let the shield eat it) | Before: as good as playing properly for 10 min (13 % vs 5 % deaths, 94 % of casual's score at 20 min). | Median survival 12.2 vs casual 16.9 min, score 74 % of casual: **dodging now pays** |
| **Spam-jump** | Never dominant. With the shield rarer, its extra bonks cost more. | Median score at 20 min 18.0 k vs 19.3 k → 11.8 k vs 15.8 k |
| **Hoarding** | Only one shield can be held, and gems earned while shielded give the bonus (+50 × mult). There is no way to bank more. Bonus share of score: | casual 17 → 11 %, bot 1.0 14 → 9 % |
| Carry-over | The shield persists across levels. 87 % of casual levels started shielded. A reward for steady play, kept. | 87 → 78 % |
| campVent / campSpam (park on one vent) | Never dies, but stalls in level 3 and scores ~190–200 pts/min vs ~1,000. Not a winning strategy. | unchanged |
| standMid / hugEdge (don't move) | Score ≈ 0. Shields almost never earned (0.04–0.12 / min). | unchanged |
| Snowball fairness (oracle at 0.45 s / 0.8 s reaction) | **0 unavoidable** of 96 probed bonks (baseline) and 108 (proposed) | unchanged |

## 5. Option B (needs a 1-line code change): the meter empties when the shield pops
`tests/sim/overrides/optionB_reset.json` (prototyped with `patch.shieldResetOnUse` in `shieldsim.js`). In `world.js` `_bonk()`,
inside `if (this.shield.on)`, add `sh.count = 0;`. Then Normal can keep the "every **10th** gem" pitch, which is easy for a kid to count, with Hard at 14.
It is easier to read on the HUD too: the meter visibly empties when the shield saves you. The numbers are close to the CONFIG proposal:

| Normal, 40 rounds per cell | Baseline | Proposed (every 15) | Option B (every 10 + reset) |
|---|---|---|---|
| kid6: died ≤ 10 min / loop 1 cleared | 5 % / 100 % | 25 % / 100 % | 23 % / 100 % |
| casual: died ≤ 10 / ≤ 20 min | 5 % / 50 % | 3 % / 75 % | 18 % / 88 % |
| casual: hits absorbed | 87 % | 80 % | 77 % |
| tank vs casual, median survival | 16.5 vs 20.0 | 12.2 vs 16.9 | 12.4 vs 14.2 |
| kid4 on Normal, loop 1 cleared | 100 % | 88 % | 85 % |

Option B is a little harsher on casual players within 10 minutes. I recommend the CONFIG-only proposal because it needs no code and gives
the same kid-safety. Option B is the pick if the design wants to keep "10".

## 6. Notes for the team
- `pup-arctic-pop/CLAUDE.md` still describes the sister game (Bristle's Moon Pop, `hmp:` storage prefix, magnet). DESIGN says the prefix is `pap:`.
- MECHANICS §8 says "Normal: every model survives the cap". At 20 min that is no longer true even in the baseline (casual 50 %), so the 10-min cap hid the late game.
- Not covered: the real feel of the shield pop/sparks, and whether a 4-year-old understands the meter. That needs a human on a device.
