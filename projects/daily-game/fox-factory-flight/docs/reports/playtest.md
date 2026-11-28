# Rusty's Acorn Works — high-speed playtest report (2026-11-28)

Playtester: headless simulation, report-only (nothing in `game/` was edited).
It replaces the old report, which was copied from `pup-kitchen-flight` when this game was forked.

**Short version**
- Easy is close to target and needs **one** change: a 4-year-old model finishes chapter 1 in **70 %** of runs (target ≥ 70 %, 95 % low bound 63 %). With `counterBounceVy −520 → −600` that becomes **78 %** (low bound 72 %). The 6-year-old model finishes in **100 %**.
- Normal is a bit too easy: a casual adult reaches chapter 3 in **64 %** of runs (target ≈ 50 %). With `acornsPerBattery 25 → 35` that becomes **50 %**.
- No wind direction is unfair. In a gust window, the bump rate stays within 0.7–1.2× of calm for the human models on Easy and Normal.
- The wind is meaningful. On Normal, a casual adult's taps that were tuned to the gust would cost **0.5–1.1 extra bumps per gust** if the same taps were made in calm air. Players tap ≈ 0.5 more times in each down-gust.
- Exploits: spam-tapping, hugging the ceiling and doing nothing all lose fast on every difficulty. A **reckless acorn-chaser** (adult timing, ignores obstacles) does well, but only on Easy: it scores 91 % of what a casual adult scores there. This comes from Easy's quick battery refills. No config change fixes it without hurting the 4-year-old (§6). Raising Easy's `cleanBonus 5 → 20` cuts the gap to 85 %, and survival does not change.

## 1. How it was simulated

Each round runs the real `RAW.World` from `game/js/world.js` at 60 Hz frames, with the world's fixed 1/120 s steps inside. Player models may **only call `world.flap()`**. A round is capped at **300 s**: chapters 1–4, then round 2 starts with chapter 1 again. Bot seeds are 1001+ and human-model seeds are 1+, so every candidate config is compared on the **same seeds**.

| model | how it plays (`tests/sim/harness.js`) |
|---|---|
| bots 0.3 / 0.5 / 0.7 / 0.85 / 1 | `RAW.Bot` (it reads `w.windAt` and forecasts the wind) |
| **4-year-old** | Tap latency 450–700 ms (it plans with its own worst case). It looks every 150 ms and misjudges height by σ 18 px. 22 % of its taps become 2–3 tap bursts. It has an attention lapse every ≈ 12 s that lasts 1–2 s. It reacts to the wind it can see but does not forecast it. |
| **6-year-old** | Latency 300–450 ms, looks every 100 ms, σ 12 px, 10 % bursts, a lapse every ≈ 25 s that lasts 0.6–1.2 s |
| **casual adult** | Latency 200–300 ms, looks every 60 ms, σ 6 px, 3 % bursts, a lapse every ≈ 60 s that lasts 0.3–0.6 s |
| spam-tapper | Taps every 80–150 ms no matter what |
| ceiling-hugger | Taps whenever Rusty is not pressed against the ceiling |
| reckless acorn-chaser | Adult timing, but it is **blind to obstacles** (it still avoids the floor) and chases acorns |
| do-nothing | Taps once to start, then never again |

These are models, not children. Read the kid numbers as "a slow, clumsy, distractible player", not as a forecast of one real child.

Scripts, all in `tests/sim/` (the output goes to `tests/sim/out/`, which is gitignored):

| script | what it gives | run time here (2 cores) |
|---|---|---|
| `run.js --quick --tags=base` | All models × 3 difficulties (990 rounds), bump causes, first obstacle on screen | 3 min |
| `wind.js` | For every gust, a **calm twin** of the world, cloned at the warning, gets the same taps with the wind off. "Wind-added bumps" = bumps in the windy world minus bumps in the twin. Also bump rates per chapter, gust vs calm. | 3 min (quick) |
| `dirstats.js <tag>` (new) | Bumps per minute in calm vs each gust direction, all chapters pooled; what got hit | instant |
| `windpath.js` (new) | Closed loop: the world **and the player** are cloned at the warning, and the player keeps playing the calm twin. Compares height at the same factory position and the taps. `--control` and `--nudge=1` are the checks. | 1–2 min |
| `sweep.js --cfgfile=…` (new) | Before/after table for candidate configs on the same seeds | 2–15 min |
| `candidates-easy.json`, `candidates-easy2.json`, `candidates-bounce.json`, `candidates-normal.json`, `proposed.json` | The candidate configs that were tried, and the proposal | — |

In total, ≈ **12 000 rounds** were played, plus ≈ 5 000 cloned gust twins.

## 2. Baseline: the current game

Medians are shown with the p10–p90 range in brackets. "Ch.2 / 3 / 4" = % of runs that reach that chapter. Rows marked † come from the 200-seed runs (`sweep-final-*.md`); the other rows use 50 seeds (`run.js --quick`; bots 12 seeds).

### Easy
| player | survival s | finish ch.1 | reach ch.2 / 3 / 4 / round 2 | score | 1st point s | bumps/min |
|---|---|---|---|---|---|---|
| 4-year-old † | 105 (32–297) | **70 %** | 70 / 43 / 29 / 17 % | 112 (24–354) | 6.6 | 8.0 |
| 6-year-old † | 300 (300–300) | **100 %** | 100 / 99 / 99 / 99 % | 388 (362–413) | 6.5 | 2.7 |
| casual adult | 300 | 100 % | 100 / 100 / 100 / 100 % | 416 (387–444) | 6.5 | 0.5 |
| bots 0.3 → 1 | 300 | 100 % | 100 % | 410–427 | 6.5 | 2.2 → 0.0 |
| spam-tapper | 31 (25–45) | 0 % | 0 % | 8 (6–13) | 10.8 | 7.4 |
| ceiling-hugger | 31 (25–45) | 0 % | 0 % | 8 (6–13) | 10.8 | 7.4 |
| reckless chaser | 300 (58–300) | 89 % | 89 / 77 / 69 / 58 % | 380 (64–431) | 6.4 | 7.7 |
| do-nothing | 9 | 0 % | 0 % | 1 | — | 25 |

### Normal
| player | survival s | finish ch.1 | reach ch.2 / 3 / 4 / round 2 | score | 1st point s | bumps/min |
|---|---|---|---|---|---|---|
| casual adult † | 195 (47–300) | 82 % | 82 / **64** / 52 / 40 % | 277 (64–478) | 5.2 | 2.0 |
| 6-year-old † | 23 (14–39) | 0 % | 0 % | 23 (10–50) | 5.2 | 7.9 |
| 4-year-old | 15 (11–23) | 0 % | 0 % | 11 (5–22) | 5.3 | 11.1 |
| bot 0.5 † | 65 (24–174) | 53 % | 53 / 22 / 9 / 3 % | 94 (27–266) | 5.1 | 3.5 |
| bot 0.85 † | 143 (46–300) | 85 % | 85 / 59 / 39 / 24 % | 216 (65–482) | 5.1 | 2.6 |
| bot 1 † | 300 | 100 % | 100 % | 506 (478–535) | 5.1 | 0.2 |
| spam / ceiling | 20 (16–24) | 0 % | 0 % | 6 | 9.1 | 9.2 |
| reckless chaser | 17 (14–21) | 0 % | 0 % | 17 | 5.1 | 10.6 |

### Hard (no target; for reference)
| player | survival s | finish ch.1 | reach ch.2 / 3 / 4 / round 2 | score | bumps/min |
|---|---|---|---|---|---|
| casual adult | 79 (37–226) | 66 % | 66 / 24 / 18 / 6 % | 128 (51–390) | 3.0 |
| bot 0.5 / 0.85 / 1 | 48 / 56 / 300 | 25 / 42 / 100 % | — | 78 / 88 / 583 | 4.7 / 3.3 / 0.3 |
| kids | 14–18 | 0 % | 0 % | 11–19 | 9–13 |
| spam / ceiling / reckless | 15–17 | 0 % | 0 % | 8–16 | — |

**Time to the first point** (an acorn or an obstacle passed): Easy 6.5 s, Normal 5.2 s, Hard 4.5 s after the first tap, for every model that plays at all. The first obstacle enters a 16:9 frame at 4.3–4.5 s at the earliest (3.7 s on a 2.2:1 phone), so the empty-start rule (≥ 3 s) holds on every seed.

**Chapter pacing:** every chapter is exactly 60 s (level-up times in `rounds-base.json`). The % of runs reaching each chapter is in the tables. On Easy, the 4-year-old loses most runs in chapters 1–2: deaths by chapter were 21 / 13 / 7 / 5 / 2 out of 50. On Normal, the adult's deaths are spread across all chapters (6 / 10 / 7 / 5 / 4), so the difficulty ramps smoothly and no chapter is a wall.

**What costs batteries** (share of all bumps): on Easy, the 4-year-old's bumps are **57 % the conveyor floor**, and **47 % happen in or just after an attention lapse**. The 6-year-old's are 39 % floor, 28 % stack tops and 14 % hanger undersides. For the adult on Normal: 41 % floor, 18 % hanger underside, 14 % chain/handle.

## 3. Wind: bumps per minute, calm vs each gust direction

Each window runs from the start of the push to 1 s after it ends. Closed loop, all chapters pooled (`dirstats.js`). Each cell shows bumps/min, the ratio to calm, and the number of gusts.

| diff | player | calm | up | down | back (headwind) | fwd (tailwind) |
|---|---|---|---|---|---|---|
| Easy | 4-year-old | 8.10 | 7.31 (0.90×, 115) | 6.31 (0.78×, 106) | 8.61 (1.06×, 53) | 7.21 (0.89×, 50) |
| Easy | 6-year-old | 2.79 | 2.93 (1.05×) | 2.50 (0.90×) | 2.44 (0.87×) | 2.13 (0.76×) |
| Easy | casual adult | 0.47 | 0.26 | 0.66 | 0.49 | 0.34 |
| Normal | casual adult | 1.97 | 2.26 (1.15×, 240) | 1.40 (0.71×, 231) | 1.58 (0.80×, 152) | 2.20 (1.11×, 124) |
| Normal | bot 0.85 | 2.66 | 2.56 (0.97×) | 2.14 (0.81×) | 4.44 (1.67×, 18 gusts only) | 0.00 (20) |
| Hard | casual adult | 2.69 | 3.20 (1.19×) | 3.13 (1.16×) | 2.19 (0.82×) | 3.25 (1.21×) |
| Hard | 4- / 6-year-old | 11.4 / 8.1 | 1.44× / 1.31× | 1.58× / 1.61× | — | — |

With the proposed Easy config, 100 seeds each: 4-year-old up / down / back / fwd = 1.04 / 0.92 / 0.84 / 0.86×, 6-year-old 0.97 / 0.97 / 1.00 / 0.99×.

### Fairness checks, per direction
- **`down` near the floor:** not unfair. The floor's share of bumps in down-gust windows matches up-gust windows: Easy 4-year-old 61 % vs 54 % (proposed config: 51 % vs 47 %, n ≈ 130 each), Normal adult 32 % vs 34 %. Players tap more in a down gust (+0.4 to +0.8 taps per gust, `windpath.js`), and the 1.5 s warning is enough for them to do it.
- **`fwd` (tailwind) and gaps arriving too fast:** not unfair. Only 8–25 % of bumps in a fwd window happen within 0.6 s of the push starting, which is the "no time to react" case. The rate is 0.76–1.11× calm on Easy and Normal, and 1.21× for the adult on Hard, which is acceptable there.
- **`back` (headwind) drifting Rusty into a hanger:** no evidence of a problem. Bump rates in a back window are 0.80–1.06× calm. Hangers make up 60 % of the adult's back-window bumps on Normal, against 43 % in general, but that is only 15 bumps. The headwind's slower scroll gives more time per gap, which offsets the 30–40 px drift.
- **Hard, kids:** gusts there raise bump rates by 1.3–1.6×. Hard is not a kids' mode, so this is fine.
- **Side note on the bot (not a player issue):** `RAW.Bot` skill 1 bumps more in Normal **up** gusts (0.97/min vs 0.13 calm; only 5 bumps in 86 gusts), probably near hanger undersides. Low priority for whoever owns `bot.js`.
- **Acorns:** no acorn was ever blown somewhere it can't be reached without a bump (`wind.js` ghost scan: 0 % of ≈ 2 700 acorns per difficulty, in gusts or calm).

### Does the wind change the path on Normal? Yes
- **Open-loop counterfactual** (`wind.js`): replay the casual adult's taps from a gust in the calm twin. Taps that were tuned to the gust would then cost **0.50 / 0.68 / 0.82 / 0.93 extra bumps per gust** in chapters 1–4 (bot 1: 0.77–1.07). So the wind forces a different line, and one that would be wrong in calm air. For a reaction-only 4-year-old on Easy chapter 1 this is just 0.01, so there the wind is felt and seen but asks for little.
- **Closed loop** (`windpath.js`, 30 seeds): the player cloned into a windless twin taps differently. In a down gust it taps **+0.46 times** (adult) or **+0.83 times** (bot 1); in an up gust −0.17 / +0.25. With the 1 px nudge check (`--nudge=1`) the difference is ≈ 0.0. Heights at the same factory position differ by a median 124 px (adult) per gust, against 78 px from the 1 px nudge alone. The flight is chaotic, so the height number is only a weak signal; the tap counts and the counterfactual are the evidence. `--control` (a twin that keeps the wind) gives exactly 0, which confirms the cloning.
- None of this makes the game harder overall: bump rates in gust windows stay ≈ calm (table above). The wind changes how you fly, not how often you crash, as intended.

## 4. Targets

| target | baseline | proposed | |
|---|---|---|---|
| Easy ch.1 completed by the 4-year-old ≥ 70 % | 70 % (95 % low 63 %; 58 % on seeds 1–50) | **78 %** (low 72 %) | borderline → met |
| Easy ch.1 completed by the 6-year-old ≥ 95 % | 100 % (low 98 %) | 100 % | met |
| Normal: a casual adult reaches ch.3 ≈ 50 % | 64 % | **50 %** | met |
| No exploit that scores well without dodging | spam / ceiling / idle lose fast; the reckless chaser on Easy gets 91 % of the adult's score | 85 % | partly; see §6 |

## 5. Proposed config changes (minimal), with before/after evidence

All three changes are in `tests/sim/proposed.json`, and in `REC` in `run.js`. Seeds are identical before and after.

**1. `DIFFICULTY.easy.counterBounceVy: −520 → −600`** (rise after a floor bump 159 → 212 px). Why: most of the 4-year-old's lost batteries are a lapse that ends on the conveyor floor. A higher bounce sends Rusty back to mid-room while she still blinks, so one lapse costs one battery, not two. The reckless chaser never touches the floor, so this change does not help it.

| Easy, 200 seeds | finish ch.1 | reach ch.2 / 3 / 4 / round 2 | survival med | score med |
|---|---|---|---|---|
| 4-year-old, before | 70 % (63 %) | 70 / 43 / 29 / 17 % | 105 s | 112 |
| 4-year-old, after | **78 % (72 %)** | 78 / 57 / 42 / 37 % | 155 s | 179 |
| 6-year-old, before → after | 100 % → 100 % | 99 → 100 % round 2 | 300 s | 388 → 392 |
| reckless chaser, before → after | 89 % → 89 % | identical | 300 s | 380 → 380 |

The alternatives that were tried all hit the target but also boost the reckless chaser (see `sweep-easy1.md` and `sweep-easy2.md`):
- `acornsPerBattery 6 → 5`: 81 %; chaser 97 %.
- `→ 4`: 89 %; chaser 97 %.
- `hurtTime 3 + apb 5`: 89 %; chaser 99 %.
- `batteries 5`: 82 %; chaser 99 %.

Bounce values −650 and −700 add only +2 and +5 points over −600.

**2. `DIFFICULTY.normal.acornsPerBattery: 25 → 35`**. Why: on Normal, refills are what carry a casual adult through chapters 3–4. Making them rarer brings chapter 3 to about half the time and leaves chapter 1 almost unchanged. `gapMin 180 → 170` gave the same 50 %, but it changes the geometry, so the refill change is the safer one.

| Normal, 200 seeds | finish ch.1 | reach ch.2 / 3 / 4 / round 2 | survival med | score med |
|---|---|---|---|---|
| casual adult, before | 82 % | 82 / **64** / 52 / 40 % | 195 s | 277 |
| casual adult, after | 80 % | 80 / **50** / 37 / 20 % | 119 s | 180 |
| bot 0.5, before → after | 53 → 44 % | ch.3 22 → 14 % | 65 → 57 s | 94 → 79 |
| bot 0.85, before → after | 85 → 78 % | ch.3 59 → 47 % | 143 → 112 s | 216 → 167 |
| bot 1, before → after | 100 → 100 % | unchanged (300 s) | 300 s | 506 |

`hurtTime 1.5 → 1.2` changed nothing (64 → 68 %). `acornsPerBattery 50` overshoots (37 %).

**3. (Optional, score only) `DIFFICULTY.easy.cleanBonus: 5 → 20`** (the base `CONFIG.cleanBonus` stays 5). Why: it rewards dodging on Easy, where bumps barely matter for survival. Kids are not affected: a clean chapter is rare for them (6-year-old 0.21 per run).

| Easy, 100 seeds | score before | score after |
|---|---|---|
| casual adult (2.4 clean chapters per run) | 416 | 448 |
| reckless chaser (0 clean chapters) | 380 (91 % of the adult) | 380 (85 %) |

## 6. Exploits
- **Spam-tapping and hugging the ceiling: no exploit.** Both pin Rusty to the ceiling, where the hangers' chains and handles are, and every one of their bumps is a chain or handle. They last 31 s (Easy) or 17–20 s (Normal and Hard) and score 6–8. The two models give identical results because they end up flying the same way.
- **Do-nothing: no exploit.** It lasts 4–9 s and scores 0–1. The floor bounce does not keep Rusty alive.
- **Reckless acorn-chaser: works on Easy only.** It ignores every obstacle, rides each bump's 2.5 s blink, and its refills (one battery per 6 acorns, ≈ 7 per minute) keep up with its ≈ 7.7 bumps per minute. It needs adult timing for the acorns and the floor, and on Normal and Hard it dies in ≈ 15–17 s. On Easy, every config change that would slow its refills hurts the 4-year-old more, because that model is a weaker flyer and needs the refills (`sweep-easy2.md`: `bounce 600 + apb 8` drops the 4-year-old to 55 %). This is the price of a forgiving kids' mode, so I recommend keeping it. Use the optional `cleanBonus` change to make dodging pay off in score. A real fix would need a code change, which is out of scope here. For example, an obstacle you bump would no longer give its +1 pass point, or acorns caught while blinking would not count toward a refill.

## 7. Not covered
- Not re-run with the proposals: the exact no-hit reachability proof (`run.js --reach` or `wind.js --reach`). None of the three changes touches geometry or generation, so the old proof still applies.
- Hard was left untouched (no target). A casual adult reaches chapter 3 in 24 % of runs there.
- The `unit` tests in `tests/unit/` were not run. The proposals do not change what the bot needs to survive 10 minutes on Normal: bot 1 still has 0.2 bumps per minute, and the refill rate only matters after a bump.
- These are simulated players. The real check is a real child on a real iPad.
