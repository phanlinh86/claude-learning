# Tansy's Dino Egg Dash — high-speed playtest (2026-12-07)

Report only: nothing in `game/js` was changed. All numbers come from the headless, deterministic world (`game/js/{rng,world,bot}.js`)
driven at 60 inputs/s by bots and human-like player models (`tests/sim/players.js`). Proposed CONFIG patches were tested through
`loadPatched()` (a patched *copy* of `TD.World.CONFIG` in its own vm) and through a scratch copy of the project for the unit tests.

## TL;DR

- **Fair:** the oracle found **0 unavoidable hits** (5 skill-1 bot hits, 50 sampled kid hits in levels 1–3, and 60 kid hits at sunset/night).
  The visibility rule holds: at night (vis 18 u, about 6 u/s on Easy) every object is visible about 3 s ahead. That is more than a kid's
  2.0–2.2 s look-ahead, so **the dark does not hide anything from the kid models**.
- **No exploits:** jump spam, zig-zag, "stay in the middle lane", "stay on a side lane" and jump-spamming bots all score less and die sooner
  than a real player on every difficulty.
- **Pacing:** 66–74 s per level on every difficulty (target 45–90 s); first egg after 2–4 s; skill ≥ 0.9 bots take about 0 hits.
- **The kids' wall is noon, not night.** On Easy the kid models take 0.4–1.2 hits at dawn, then **1.6–3.0 per level from noon on**
  (logs at noon, puffballs at sunset, both at night). They get 1 heart back per level, so a 5-heart Easy run ends in level 3–4.
  Night is no worse than sunset (kid 2.58 vs 2.64 hits per level on Easy).
  - Hit causes for the 5–6-year-old model at noon, sunset and night: about 50 % jump timing (late, early, or no jump over a log or puffball)
    and 25–35 % "lapses" (the kid noticed the object less than 0.45 s before it).
- **Recommendation (4 CONFIG lines, mainly Easy):** the 5–6-year-old completes a full day (dawn → night) on Easy in **72 % of runs instead of 23 %**.
  For the 5-year-old it is **25 % instead of 3 %**, and for the 4-year-old **13 % instead of 0 %**. Normal and Hard play the same, and skill-1 bots still take about 0 hits.
  With the patch, the unit tests pass **27/27** once the two "5 hearts" literals are changed to 6.

## Recommended CONFIG changes

| key | old → new | why |
|---|---|---|
| `difficulty.easy.hearts` | 5 → **6** | Kids take 2–3 bumps a level from noon on and get only +1 heart per level. One extra heart lets most 5–6-year-olds see the night. Easy only. |
| `difficulty.easy.react` | 1.1 → **1.35** | Row gap on Easy = speed·(react + 0.5·air) + 2.5. This makes about 15 % fewer obstacle rows per level, so there are fewer chances to lapse. Easy only, and the speed cap is still not binding (9.4 u/s > 6.5). |
| `hitZPad` | 0.25 → **0.20** | Slightly smaller collision depth: the log jump window on Easy widens by about 10–15 ms, and edge bumps become less likely. It applies to all difficulties but is harmless there. |
| `zones[2].patterns.ball` | 3 → **2** | Puffballs are 40–55 % of kid hits at sunset (narrowest jump window: 175–200 ms on Easy). |
| `zones[3].gapK` | 1.1 → **1.25** | A roomier night (this is the `nightGap` patch). On its own it cuts night hits for the 5–6-year-old (2.45 → 2.30) and adds 7 points to the full-day rate. |

As JSON (deep-merge patch, `tests/sim/patches/proposal.json`):

```json
{ "hitZPad": 0.2,
  "difficulty": { "easy": { "hearts": 6, "react": 1.35 } },
  "zones": [null, null, { "patterns": { "ball": 2 } }, { "gapK": 1.25 }] }
```

Follow-ups for the integrator:
- In `tests/unit/run.js`, change lines 88 (`mk('easy').hearts, 5`) and 579 (`maxHearts, 5`) to **6**, and update the test title.
  With those two literals changed, the patched copy passes 27/27, including the visibility-fairness, spacing and "first level easy" tests.
- In `docs/MECHANICS.md` §5/§6 and the CONFIG comment in `world.js`, update `hitZPad` 0.25, Easy hearts 5 and react 1.1, sunset ball weight 3 and night gapK 1.1.
- Side effect: there are slightly fewer eggs per level at night (a skill-1 bot on Easy collects 80 → 62 eggs at night), because egg rows share the same spacing.

Patches I did **not** pick:
- `night085` (night speedK 0.9 → 0.85): the gain was within noise, and it gave kid5 +5 points on the full-day rate but kid −5 points.
- `easySlow` (Easy speed 5.0): **worse**. A slower run narrows the jump window, because Tansy spends longer over a log, and no kid then finished a full day.
- `noonSoft` (fewer logs at noon): it helped at noon but pushed the hits to sunset.
- `nightVis16`: not needed, because night visibility is not the limiting factor.

## Method

- `node tests/sim/playtest.js --seeds 60 --out baseline` (and `--patch tests/sim/patches/proposal.json --out proposal`): **2,880 rounds per run**,
  capped at 480 s, on easy, normal and hard. Each difficulty has bots at skill 0.3/0.5/0.7/0.9/1 and 60 seeds each, plus these models:
  - `kid4` (new; 4 years): reaction 0.7–1.0 s, look-ahead 1.8 s, nearest row only, lapse 7 % × (1 + (1 − light)) (**×1.68 at night**),
    12 % wrong-way swipes, 12 % swipes not recognised, early jumps (more in the dark)
  - `kid` (5–6 years): reaction 0.6–0.9 s, lapse 8 %, 12 % wrong swipes, jump timing σ 0.14 s
  - `kid5` (5 years): `kid` plus 10 % missed swipes and early jumps that grow in the dark
  - `adult` (casual adult)
  - exploits: `jumpSpam`, `zigzag`, `zigJump`, `idleMid` (stays in the middle lane), `idleSide`, `botAlwaysJump`, `botNeverJump`
- A/B of 22 candidate patches, 80 seeds each, on kid4/kid/kid5 on Easy and the skill-1 bot on Hard: `SIM_GROUPS=kids node tests/sim/explore.js 80 <names>`.
- Forensics with `node tests/sim/kidprobe.js kid easy 150 <level>`.
- Jump windows with `node tests/sim/windows.js`.
- Oracle (beam search over every input sequence from 2.5 s before the hit):
  - `node tests/sim/oracle.js tests/sim/results/{baseline,proposal}.json` (the skill-1 bot hits)
  - `oracle.js --sample kid easy 12 25` and `--sample kid4 easy 12 25`
  - the new `tests/sim/oracle_level.js kid easy 4 30` (night hits) and `kid5 easy 3 30` (sunset hits)

## Results — baseline (current CONFIG)

### Survival, score, first egg / first hit (selected; the full table is in `node tests/sim/report.js baseline`)

| group | survival p10 / p50 / p90 (s) | score p50 | reach level 2 / 3 / 5 (a full day) | 1st egg p50 | 1st hit p50 | hits tower / log / ball |
|---|---|---|---|---|---|---|
| easy · bot0.3 | 199 / 265 / 480 | 3730 | 100 / 98 / 38 % | 3.0 s | 76 s | 139 / 270 / 40 |
| easy · bot0.5 | 480 / 480 / 480 | 8165 | 100 / 100 / 100 % | 3.0 s | 139 s | 72 / 119 / 18 |
| easy · bot0.9 / bot1 | 480 | 8065 / 7905 | 100 % | 3.0 s | never / 98 % never | 0 / 0 / 0 · 0 / 0 / 1 |
| easy · kid4 | 124 / 170 / 226 | 1505 | 100 / 72 / **0** % | 3.6 s | 50 s | 157 / 190 / 52 |
| easy · kid | 173 / 245 / 476 | 1990 | 100 / 98 / **23** % | 3.9 s | 87 s | 116 / 183 / 137 |
| easy · kid5 | 156 / 198 / 263 | 1680 | 98 / 90 / **3** % | 3.6 s | 62 s | 140 / 194 / 81 |
| easy · adult | 480 / 480 / 480 | 5440 | 100 / 100 / 100 % | 3.0 s | 167 s | 53 / 56 / 50 |
| normal · kid | 100 / 124 / 202 | 1340 | 98 / 32 / 0 % | 3.0 s | 75 s | 106 / 102 / 20 |
| normal · adult | 480 / 480 / 480 | 6005 | 98 / 98 / 97 % | 2.4 s | 120 s | 68 / 62 / 35 |
| normal · bot0.5 | 237 / 480 / 480 | 8965 | 100 / 98 / 85 % | 2.4 s | 133 s | 59 / 135 / 10 |
| hard · adult | 387 / 480 / 480 | 6680 | 100 / 98 / 92 % | 2.5 s | 115 s | 90 / 87 / 36 |
| hard · bot0.5 | 254 / 480 / 480 | 10205 | 100 / 98 / 83 % | 2.1 s | 128 s | 74 / 123 / 9 |
| hard · bot1 | 480 | 8925 | 100 % | 2.1 s | 98 % never | 0 / 0 / 1 |

### Seconds per level (p50, p10–p90): inside the 45–90 s target everywhere

| group | dawn | noon | sunset | night | dawn, day 2 |
|---|---|---|---|---|---|
| easy · bot0.9 | 72.0 | 67.7 | 66.0 | 67.5 | 71.7 |
| easy · kid | 72.0 (72.0–72.2) | 68.1 | 66.6 | 67.9 | 71.7 |
| normal · adult | 73.1 | 68.8 | 67.0 | 68.6 | 72.9 |
| hard · bot0.5 | 73.5 | 69.4 | 67.6 | 69.3 | 73.3 |

Stumbles barely change level length (≤ 1 s), so a level is about 1 min 10 s for everyone.

### Where hits happen: hits per entered level = tower / log / puffball (n = runs that entered the level)

| group | dawn | noon | sunset | night | deaths in level 1 / 2 / 3 / 4 |
|---|---|---|---|---|---|
| easy · kid4 | 1.22 = 1.22 / 0 / 0 | **3.05** = 1.02 / 2.03 / 0 | 2.65 = 0.33 / 1.23 / 1.09 (n 43) | 2.42 = 0.75 / 1.25 / 0.42 (n 12) | 0 / 28 / 72 / 100 % |
| easy · kid | 0.37 = 0.37 / 0 / 0 | 1.70 = 0.58 / 1.12 / 0 | **2.64** = 0.32 / 0.92 / 1.41 | 2.58 = 0.53 / 1.07 / 0.97 (n 40) | 0 / 2 / 32 / 65 % |
| easy · kid5 | 0.80 = 0.80 / 0 / 0 | 2.58 = 0.97 / 1.61 / 0 | 2.48 = 0.24 / 1.09 / 1.15 | **3.17** = 0.74 / 1.61 / 0.83 (n 23) | 2 / 9 / 57 / 91 % |
| easy · adult | 0.15 | 0.22 | 0.60 (0.37 puffballs) | 0.57 | 0 % |
| easy · bot0.5 | 0.25 | 0.45 | 0.57 | 0.83 | 0 % |
| normal · kid | 0.55 | 2.46 | 1.90 | 2.80 (n 5) | 2 / 68 / 74 / 100 % |
| normal · adult | 0.30 | 0.49 | 0.47 | 0.47 | ≤ 2 % |
| hard · bot1 | 0 | 0 | 0 | 0.02 (one ball) | 0 % |

**Why the kids bump** (`kidprobe.js`, 150 runs, Easy):
- `kid` at dawn: 95 % are lapses (a tower noticed too late); 0.38 per level.
- `kid` at noon: 35 % lapses; 43 % jump timing (19 % late, 13 % no jump, 11 % early); 11 % the free lane was 2 lanes away.
- `kid` at sunset: 31 % no jump, 25 % lapses, 23 % late, 14 % early.
- `kid` at night: lapses 25 %, no jump 22 %, late 20 %, early 15 %, landed too early 7 %.
- `kid4` at noon: logs are 66 % of the hits (blocks1 158, eggArc log 122, towers 145 of 425).
  Kids follow the egg arc but not the log under it.

**Jump windows** (`windows.js`, ms of take-off time that clears the obstacle):

| | log, Easy / Normal / Hard | puffball (min–max over 7 roll speeds), Easy / Normal / Hard |
|---|---|---|
| dawn | 375 / 410 / 440 | 150–190 / 210–240 / 220–260 |
| noon → night | 390 / 425 / 440 | 175–200 / 210–240 / 230–275 |

Easy has the narrowest windows, because Tansy runs slower and is over the log for longer. That is why the "slow Easy down" idea backfired.
No phase of the ball is impossible in-lane.

### Is the night fair for kids?

Yes, in the strict sense:
- 0 of 30 night hits (`kid`, Easy) and 0 of 30 sunset hits (`kid5`) were unavoidable.
- The visibility rule (vis ≥ speed·(react + 0.45) + 2) holds.
- Night vis 18 u at 5.8–6.3 u/s is 2.9–3.1 s of warning. That is more than any kid model's look-ahead (1.8–2.2 s), so darkness hides nothing a kid would react to anyway.

The kid models' night hit rate (2.4–3.2 per level) matches sunset and noon. Night is not a special spike; the whole game after dawn is hard for a 5-year-old.
The only model that really suffers in the dark is `kid4`, whose lapses grow ×1.68 at night. Even so, its night rate (2.42) is below its noon rate (3.05).
What kills kids is the **heart budget**: about 2.5 bumps per level against +1 heart per level.
That is why the recommendation spends most of its effort on Easy hearts and spacing, not on light.

### Exploits: none

| strategy | easy: survival p50, reach level 2 | normal | hard | verdict |
|---|---|---|---|---|
| jump spam | 59 s, 38 % (score 210) | 31 s, 2 % | 26 s, 0 % | towers can't be jumped (h 1.6 > apex 1.01); worse than playing |
| stay in middle lane (`idleMid`) | 59 s, 38 % (score 345) | 31 s, 2 % | 26 s, 0 % | about 4.4 tower bumps at dawn; never reaches sunset |
| side lane (`idleSide`) | 61 s, 28 % | 27 s | 22 s | same |
| zig-zag / zig + jump | 35 s, 0 % | 19 s | 14 s | the fastest way to lose |
| bot + jump every frame | 248 s vs bot 480 s | 140 s | 136 s | landing on logs: 2–2.7 log hits per level |
| bot that never jumps | 131 s, never past sunset | 97 s | 94 s | logs are mandatory: good |

### Unavoidable hits (oracle)

| set | hits checked | unavoidable |
|---|---|---|
| skill-1 bot, baseline (easy seed 25 ch4, hard seed 14 ch4: both puffballs) | 2 | **0** |
| skill-1 bot, proposal (easy seed 31 ch4, hard seeds 12/57 ch7: puffballs) | 3 | **0** |
| `kid` Easy (proposal), first 25 hits | 25 | **0** |
| `kid4` Easy (baseline), first 25 hits | 25 | **0** |
| `kid` Easy night hits (proposal) | 30 (15 logs, 10 balls, 5 towers) | **0** |
| `kid5` Easy sunset hits (proposal) | 30 (13 logs, 11 balls, 6 towers) | **0** |

The rare skill-1 hits are the bot's puffball heuristic (about 1 in 60 runs of 8 min), not unfair rows.

## Before / after (60 seeds per group, 2,880 rounds per side, cap 480 s)

| group | survival p50 | reach level 3 | full day (reach level 5) | dawn hits | noon hits | sunset hits | night hits |
|---|---|---|---|---|---|---|---|
| easy · kid4 | 170 s → **226 s** | 72 % → **95 %** | 0 % → **13 %** | 1.22 → **0.95** | 3.05 → **2.35** | 2.65 → 3.12\* | 2.42 → 2.78\* |
| easy · kid | 245 s → **463 s** | 98 % → **100 %** | 23 % → **72 %** | 0.37 → 0.38 | 1.70 → **1.62** | 2.64 → **2.12** | 2.58 → **2.27** |
| easy · kid5 | 198 s → **238 s** | 90 % → **97 %** | 3 % → **25 %** | 0.80 → **0.63** | 2.58 → **2.48** | 2.48 → 2.76\* | 3.17 → **2.57** |
| easy · adult | 480 → 480 s | 100 → 100 % | 100 → 100 % | 0.15 → 0.17 | 0.22 → 0.18 | 0.60 → 0.55 | 0.57 → 0.42 |
| easy · bot0.3 | 265 s → **456 s** | 98 → 100 % | 38 % → **58 %** | 0.58 → 0.63 | 1.35 → 1.25 | 2.12 → 2.02 | 2.63 → 3.17\* |
| easy · bot0.5 | 480 → 480 s | 100 → 100 % | 100 → 100 % | 0.25 → 0.20 | 0.45 → 0.37 | 0.57 → 0.37 | 0.83 → 0.88 |
| normal · kid | 124 → 126 s | 32 → 35 % | 0 → 2 % | 0.55 → 0.53 | 2.46 → 2.39 | 1.90 → 2.14 | (n 5 → 4) |
| normal · adult | 480 → 480 s | 98 → 98 % | 97 → 97 % | 0.30 → 0.30 | 0.49 → 0.49 | 0.47 → 0.42 | 0.47 → 0.51 |
| hard · adult | 480 → 480 s | 98 → 98 % | 92 → 95 % | 0.35 → 0.35 | 0.67 → 0.67 | 0.63 → 0.56 | 0.67 → 0.64 |
| normal · bot0.5 | 480 → 480 s | 98 → 98 % | 85 → 82 % | 0.05 → 0.05 | 0.67 → 0.68 | 0.73 → 0.78 | 0.89 → 0.76 |
| hard · bot0.5 | 480 → 480 s | 98 → 98 % | 83 → 87 % | 0.13 → 0.13 | 0.78 → 0.63 | 0.73 → 0.63 | 0.82 → 0.74 |
| normal · bot1 | 0 hits | | | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 0 |
| hard · bot1 | 1 hit → 2 hits in 60 × 8 min, all oracle-avoidable | | | 0 → 0 | 0 → 0 | 0 → 0 | 0.02 → 0 (the 2 are in loop 2) |
| easy · idleMid | 59 → 83 s | 0 → 0 % | 0 → 0 % | 4.37 → 4.72 | | | |

\* These are **survivorship effects**, not harder levels. Many more weak runs now reach sunset and night (kid4 reaching night: n 12 → 32; kid5: 23 → 42), so the average over entered runs includes clumsier runs.
The per-run measure in the A/B (80 seeds, `explore.js`) agrees: kid sunset hits 2.75 → 2.15 and night 2.45 → 2.32.

The 6th heart lets a do-nothing player clear level 1 on Easy more often (38 → 55 %), but it still never reaches sunset and scores 470 against the kid model's 4,255. That is fine for a toddler and is not an exploit.

### A/B of single patches (80 seeds; kid on Easy: full-day rate and hits at noon / sunset / night)

| patch | kid4 full day | kid full day | kid5 full day | kid hits noon / sunset / night | bot1 hard hits |
|---|---|---|---|---|---|
| base | 0 % | 22.5 % | 3.8 % | 1.69 / 2.75 / 2.45 | 2 |
| hitZ20 (`hitZPad` 0.2) | 1.3 % | 22.5 % | 6.3 % | 1.57 / 2.68 / 2.54 | 2 |
| hearts6 | 0 % | 43.8 % | 11.3 % | 1.69 / 2.95 / 2.68 | 2 |
| react12 (Easy react 1.25) | 0 % | 33.8 % | 7.5 % | 1.71 / 2.66 / 2.15 | 2 |
| react14 (Easy react 1.4) | 1.3 % | 35 % | 10 % | 1.56 / 2.52 / 2.56 | 2 |
| nightGap (night gapK 1.25) | 0 % | 30 % | 10 % | 1.69 / 2.75 / 2.30 | 0 |
| night085 (night speedK 0.85) | 2.5 % | 17.5 % | 8.8 % | 1.69 / 2.75 / 2.70 | 1 |
| sunsetBall2 | 0 % | 23.8 % | 6.3 % | 1.69 / 2.81 / 2.48 | 1 |
| easySlow (Easy 5.0 u/s) | 0 % | **0 %** | 0 % | 1.96 / 2.69 / 2.71 | 2 |
| easyPack (all of the proposal except hearts) | 7.5 % | 51.3 % | 12.5 % | 1.54 / 2.08 / 2.15 | 0 |
| **easyPack6 = proposal** | **10 %** | **68.8 %** | **26.3 %** | 1.54 / 2.15 / 2.32 | 0 |

## Still open (beyond CONFIG)

- **Logs are what kids miss.** Jump timing causes about half of kid hits, and the Easy log window is the narrowest of the three difficulties (390 ms).
  An Easy-only, code-side forgiveness would help, for example a lower log hitbox (`kinds.blocks.h` per difficulty) or a slightly longer jump buffer on Easy.
- **eggArc logs:** at noon, a 4-year-old bumps the log under an egg arc 122 times in 150 runs. A visual cue could fix this, such as a brighter log or the first arc egg placed just above it.
- `kid4` (age 4) still finishes a full day only 13 % of the time on Easy. If the game should welcome 3–4-year-olds, think about an "Easy+" or no-game-over mode.

## Files

- `tests/sim/players.js`: new `kid4` model, and a `darkLapse` parameter (lapse × (1 + k·(1 − light))).
- `tests/sim/playtest.js` and `tests/sim/report.js`: `kid4` added to the job list and the tables.
- `tests/sim/explore.js`: new candidates (`hitZ20`, `react14`, `nightGapSlow`, `noonSoft`, `sunsetSoft`, `kidPack*`, `easyPack*`) and `SIM_GROUPS=kids`.
- `tests/sim/oracle_level.js` (new): runs the oracle on the hits of one level.
- `tests/sim/patches/proposal.json`: the recommended patch.
- `tests/sim/results/{baseline,proposal}.json` plus `*.oracle.json`, `kidprobe-*.json`, `oracle-sample-*.json` and `windows.json`.
