# Ziggy's Windy Wood — high-speed playtest report (2026-12-15)

Playtester: headless simulation, report-only (nothing in `game/` was edited). This replaces the report inherited from
`fox-factory-flight`. Raw tables: `tests/sim/out/summary.md` (run.js) and `tests/sim/out/sweep-*.md` (gitignored).

**Short version**
- **Easy is on target.** A 4-year-old model clears Sunny Glade in **81 %** of runs (target ≥ 75 %; two independent runs, 200 and 100 seeds, both 81 %). A 6-year-old reaches Windy Ridge in **100 %**. No change needed.
- **Normal is a bit too easy.** A casual adult reaches Windy Ridge in **59 %** of runs (target ≈ 50 %). **Proposed: Normal `gemsPerBattery` 35 → 45**, which gives **50 %** on the same seeds.
- **Hard is a challenge but fair.** A casual adult clears Sunny Glade in 55 % and reaches Windy Ridge in 22 %. The perfect bot survives every 300 s run.
- **The wind is fair.** For the human models on Easy and Normal, bumps per minute in a gust window are 0.8–1.0× those in calm air, in every level. The one exception is the adult in Rainy Hollow on Easy (1.33×, but that is only 0.6 bumps/min).
- **Drifting gems are still catchable, but Windy Ridge costs about 8–15 points of catch rate.** On Easy, a 4-year-old catches 79 % of gems in Windy Ridge and 85 % in Sunny Glade. With drift switched off, it would catch 87 % in Windy Ridge. On Normal, an adult catches 79 % with drift and 94 % without. This is the intended cost of the windy level, so no change is proposed.
- **No stuck states** in 3,600 rounds: no NaN, Ziggy never left x 150–360, and powering down always ended the round. 0.5–2 % of gems are briefly overlapped by a swinging bell or lantern; this is cosmetic, and they are still caught.
- **Exploits:** spam-tapping, ceiling-hugging and doing nothing lose fast on every difficulty. The obstacle-ignoring gem-chaser still survives on **Easy only**, because Easy refills a battery every 6 gems. It scores less than the 6-year-old (352 vs 386). This is acceptable for a 4+ game; see §6.

## 1. How it was simulated

The rounds run the real `ZWW.World` (`game/js/rng.js`, `world.js`, `bot.js`) headless in node at 60 Hz frames, with the world's 1/120 s sub-steps inside. Player models may **only call `world.flap()`**. Each round is capped at 300 s: Sunny Glade → Rainy Hollow → Windy Ridge → Snowy Moonwood, then Sunny Glade in round 2. Each level is 60 s.

- Baseline: `node tests/sim/run.js --tags=base`. That is **3,600 rounds** (200 seeds per human model, 100 per exploit, 40 per bot skill, × 3 difficulties) plus 900 first-obstacle checks. It took 600 s on 2 cores.
- Candidates: `node tests/sim/sweep.js --cfgfile=tests/sim/cand-2026-12-15.json …`. These use the same seeds as the baseline, with config overrides only. That is 3,200 more rounds.

| model | how it plays (`tests/sim/harness.js`) |
|---|---|
| bots 0.3 / 0.5 / 0.7 / 0.85 / 1 | `ZWW.Bot` (forecasts the wind with `w.windAt` and predicts gem drift) |
| **4-year-old** | Tap latency 450–700 ms (plans with its own worst case), looks every 150 ms, misjudges height by σ 18 px (slow drift), 22 % of taps become 2–3-tap bursts, an attention lapse every ≈ 12 s lasting 1–2 s, starts 1.2 s late |
| **6-year-old** | Latency 300–450 ms, looks every 100 ms, σ 12 px, 10 % bursts, a lapse every ≈ 25 s lasting 0.6–1.2 s |
| **casual adult** | Latency 200–300 ms, looks every 60 ms, σ 6 px, 3 % bursts, a lapse every ≈ 60 s lasting 0.3–0.6 s |
| spam-tapper | Taps every 80–150 ms no matter what |
| ceiling-hugger | Taps whenever Ziggy is not pressed against the top |
| obstacle-ignoring gem-chaser | Adult timing, **blind to obstacles** (it still avoids the floor), gem reward × 3 |
| do-nothing | One tap to start, then nothing |

**New since the fork (harness updates):**
- The human models now see each gem's current drift velocity and extrapolate it, decayed by `gemDrag`. Like a child, they do **not** forecast the next gust.
- Every gem that reaches Ziggy while playing is counted as caught or missed, per level. A gem counts as "drifted" when the wind moved it more than 25 px from its spawn spot.
- Calm vs gust-window seconds and bumps are counted per level. The gust window is the push plus 1 s after it.
- Stuck-state counters: NaN, Ziggy's x leaving 150–360, more than 20 s powered down, and gems overlapping a solid at their true radii.
- `run.js` now saves the raw rounds and can re-summarise them (`--from`), and it takes `--diffs`, `--nh`, `--ne` and `--nb`.

These are models, not children. Read "4-year-old" as "a slow, clumsy, distractible player". The comparisons between configs are the robust part.

## 2. Baseline: survival and score

### Easy (the default)

| player | survival med (p10–p90) s | clears Sunny Glade | reach Rainy / **Windy Ridge** / Snowy / Round 2 | score med (p10–p90) | 1st point s | bumps/min | batteries back/min |
|---|---|---|---|---|---|---|---|
| **4-year-old** | 173 (44–300) | **81 %** | 81 / **63** / 47 / 33 % | 196 (40–377) | 6.6 | 7.3 | 6.2 |
| **6-year-old** | 300 (300–300) | 100 % | 100 / **100** / 100 / 99 % | 386 (363–419) | 6.5 | 2.7 | 2.7 |
| casual adult | 300 | 100 % | 100 / 100 / 100 / 100 % | 412 (389–446) | 6.5 | 0.5 | 0.4 |
| bot 0.3 / 0.5 / 1 | 300 | 100 % | 100 % to round 2 | 407 / 415 / 424 | 6.5 | 2.1 / 1.0 / 0.0 | – |
| spam-tapper | 31 (23–40) | 0 % | 0 % | 8 | 10.8 | 7.6 | 0 |
| ceiling-hugger | 31 (23–40) | 0 % | 0 % | 8 | 10.8 | 7.6 | 0 |
| obstacle-ignoring gem-chaser | 267 (57–300) | 86 % | 86 / 72 / 59 / 51 % | 352 (51–437) | 6.4 | 7.6 | 6.8 |
| do-nothing | 11 | 0 % | 0 % | 4 | 6.6 | 21.7 | 0 |

Where the 4-year-old's bumps come from: 48 % are the floor (counter) and 50 % happen in or just after an attention lapse. Its rounds end evenly across the levels: 19 % in Sunny Glade, 19 % in Rainy Hollow, 16 % in Windy Ridge and 15 % in Snowy Moonwood, and 26 % survive 300 s. Windy Ridge is not a wall.

### Normal

| player | survival med (p10–p90) s | clears Sunny Glade | reach Rainy / **Windy Ridge** / Snowy / Round 2 | score med (p10–p90) | bumps/min |
|---|---|---|---|---|---|
| 4-year-old | 15 (11–20) | 0 % | 0 % | 10 | 11.5 |
| 6-year-old | 23 (14–33) | 1 % | 1 / 0 / 0 / 0 % | 24 | 7.6 |
| **casual adult** | 145 (36–300) | 81 % | 81 / **59** / 39 / 25 % | 214 (41–467) | 2.0 |
| bot 0.5 / 0.85 / 1 | 46 / 120 / 300 | 33 / 78 / 100 % | Windy Ridge 13 / 48 / 100 % | 59 / 162 / 512 | 3.7 / 2.4 / 0.1 |
| spam / ceiling / gem-chaser / do-nothing | 19 / 19 / 17 / 5 | 0 % | 0 % | 6 / 6 / 17 / 0 | – |

### Hard (challenge, no numeric target)

| player | survival med (p10–p90) s | clears Sunny Glade | reach Rainy / Windy Ridge / Snowy / Round 2 | score med |
|---|---|---|---|---|
| casual adult | 65 (24–153) | 55 % | 55 / 22 / 5 / 2 % | 100 |
| bot 0.5 / 0.85 / 1 | 48 / 79 / 300 | 28 / 65 / 100 % | Windy Ridge 10 / 25 / 100 % | 77 / 135 / 578 |
| kids, spam, ceiling, gem-chaser | 14–18 | 0 % | 0 % | 7–18 |

Hard is fair: the perfect bot never loses (0.3 bumps/min, all of them recovered), and an adult makes steady progress, with rounds ending 45 % / 34 % / 17 % / 4 % in levels 1–4.

## 3. Time to first point and level pacing

- **First point:** 6.5 s on Easy, 5.2 s on Normal and 4.5 s on Hard. That is the intro arc of 3 gems, spawned just right of a 2.2:1 phone screen. The first obstacle appears at 4.5 s (16:9) or 3.7 s (2.2:1 phone) on Easy. 6.5 s without a reward is slightly long for a 4-year-old. Optional (code, not config): spawn the intro arc about 150 px closer, while keeping it off-screen on a 4:3 iPad. Not simulated.
- **Level pacing:** every level lasts exactly `levelLen` = 60 s, inside the 45–90 s target. On Easy a 4-year-old who loses in level 1 does so at a median of 44 s, so it sees most of the level first. On Normal an adult who loses in level 1 does so at a median of 36 s.

## 4. Wind: bumps per minute in calm vs gusts, per level

Gust window = gust push + 1 s. The "gust share" column is the share of play time inside a window (Easy / Normal).

| difficulty | player | Sunny Glade calm → gust | Rainy Hollow | Windy Ridge | Snowy Moonwood |
|---|---|---|---|---|---|
| Easy | 4-year-old | 7.3 → 6.8 (0.93×) | 7.6 → 6.8 (0.90×) | 7.5 → 7.3 (0.97×) | 7.6 → 6.6 (0.87×) |
| Easy | 6-year-old | 2.8 → 2.8 (1.01×) | 2.7 → 2.4 (0.90×) | 2.7 → 2.6 (0.95×) | 2.7 → 2.9 (1.07×) |
| Easy | casual adult | 0.5 → 0.4 (0.91×) | 0.4 → 0.6 (1.33×) | 0.5 → 0.4 (0.78×) | 0.4 → 0.4 (0.90×) |
| Normal | casual adult | 2.0 → 1.7 (0.84×) | 2.2 → 1.7 (0.77×) | 2.2 → 2.0 (0.94×) | 2.2 → 1.9 (0.86×) |
| Hard | casual adult | 3.0 → 3.2 (1.06×) | 3.8 → 3.2 (0.84×) | 4.1 → 3.8 (0.95×) | 4.4 → 2.5 (0.58×) |
| Hard | 4-year-old (not a target) | 11.8 → 16.9 (1.42×) | – | – | – |
| gust share of time | Easy / Normal | 16 / 21 % | 24 / 29 % | **39 / 47 %** | 31 / 38 % |

The gust table works as intended: Windy Ridge has by far the most wind time, and Snowy Moonwood a little less. The wind still never becomes a bump trap for the target players.

The perfect bot bumps a little more during gusts on Normal: 0.1–0.4 bumps/min vs 0.0–0.2 in calm (shown as 2–8×). The absolute numbers are tiny. The cause is the bot's planner, not unfair wind.

## 5. Drifting gems: are they still catchable?

Catch rate = gems that reached Ziggy and were caught. "drifted" = moved more than 25 px off their spawn spot. The **no-drift** column replays the same seeds with `gemWind 0, gemWindX 0` (sweep tag `nodrift`, 100 seeds).

| difficulty | player | Sunny | Rainy | **Windy Ridge** | Snowy | drifted gems caught (Windy) | Windy Ridge with no drift |
|---|---|---|---|---|---|---|---|
| Easy | 4-year-old | 86 % | 86 % | **78 %** | 81 % | 75 % | 87 % |
| Easy | 6-year-old | 94 % | 94 % | **88 %** | 89 % | 85 % | 96 % |
| Easy | casual adult | 98 % | 97 % | **93 %** | 95 % | 91 % | 99 % |
| Easy | bot 1 | 99 % | 99 % | 97 % | 98 % | 97 % | 100 % |
| Normal | casual adult | 89 % | 88 % | **78 %** | 82 % | 74 % | 94 % |
| Normal | bot 1 | 95 % | 95 % | 89 % | 92 % | 87 % | 98 % |
| Hard | casual adult | 83 % | 82 % | **71 %** | 70 % | 65 % | – |

- In Windy Ridge, 80 % of gems drift. The median gem drifts 36 px on Easy and 46 px on Normal. The p90 is 72 px (Easy), 98 px (Normal) and 88 px (Hard); the maximum is 119, 193 and 219 px. No gem ever left the flyable band.
- Drift costs about 8 points of catch rate in Windy Ridge for the kids on Easy, and 15 points for the adult on Normal. Even the 4-year-old still catches 3 of every 4 drifting gems, so drift adds challenge without making gems feel unfair. It also does not change survival in a measurable way: the 4-year-old clears Sunny Glade 81 % with drift and 76 % without, which is within noise at n = 100. **No change proposed.**
- If a gentler windy level is ever wanted, the lever is `gemDrag` (1.6 → 2.2, Normal/Hard only), which shortens the drift. This was not simulated.

## 6. Exploits and stuck states

| exploit | Easy | Normal | Hard | verdict |
|---|---|---|---|---|
| spam-tap 80–150 ms | dies at 31 s, score 8 | 19 s, 6 | 17 s, 7 | fails: rides the ceiling into chains and handles (100 % of its bumps) |
| hug the ceiling | identical to spam | identical | identical | fails |
| do nothing | 11 s, 4 | 5 s, 0 | 4 s, 0 | fails (Easy's floor bounce gives a few seconds) |
| ignore obstacles, chase gems | **survives 267 s median, 51 % reach round 2, score 352** | 17 s | 15 s | Easy only: battery every 6 gems ≈ its bump rate (6.8 vs 7.6/min) |

The obstacle-ignoring play on Easy is the same mechanism that keeps the 4-year-old alive (6.2 batteries back per minute). Making Easy stricter here would cost the 4-year-old target, as the previous report also found. It still scores below the 6-year-old (352 vs 386) and well below the adult (412). For a 4+ game, "crash around and still collect gems" is acceptable.

Optional score-only nudge: Easy `cleanBonus` 5 → 20. Computed from the baseline rounds, this raises the adult's median score from 412 to 454 and leaves the gem-chaser at 352, because it never clears a level without a bump. Survival does not change. It is not required.

Stuck-state checks over all 3,600 rounds:
- 0 NaN frames.
- Ziggy never left x 150–360 (knock and wind drift stay bounded).
- 0 rounds powered down for more than 20 s.
- **Gems overlapping a solid at true radii:** 1,317 of 240,308 on Easy (0.5 %), 1,226 of 72,734 on Normal (1.7 %) and 1,041 of 53,272 on Hard (2.0 %). A ghost-world probe shows these are all **swinging bells and lanterns** moving into a resting gem, never the wind pushing a gem into something (`_gemBlocked` already prevents that). The gem stays catchable, because the pickup radius (54–58 px) is much larger than the overlap. This is cosmetic (P3).

## 7. Proposed changes (exact), with before/after on the same seeds

**One change, in `game/js/world.js` → `DIFFICULTY.normal`:**

```js
normal: { gapMin: 180, gemsPerBattery: 45 },   // playtest 2026-12-15: casual adult reaches Windy Ridge 59 % → 50 %
```
(old: `gemsPerBattery: 35`). Also stored in `tests/sim/proposed.json`, which `run.js` uses as tag `rec`.

Normal, 200 seeds per cell (`tests/sim/out/sweep-normal.md`):

| config | casual adult: clears Sunny Glade (95 % low) | reach Rainy / **Windy Ridge** / Snowy / round 2 | survival med | score med | bot 0.85 reaches Windy Ridge |
|---|---|---|---|---|---|
| **base** (`gemsPerBattery` 35) | 81 % (74 %) | 81 / **59** / 39 / 25 % | 145 s | 214 | 44 % |
| **proposed** (`gemsPerBattery` 45) | 74 % (68 %) | 74 / **50** / 28 / 17 % | 119 s | 179 | 32 % |
| `gemsPerBattery` 60 (too hard) | 67 % (60 %) | 67 / 38 / 20 / 10 % | 96 s | 148 | 28 % |
| `gapMin` 175 (alternative) | 73 % (66 %) | 73 / 45 / 29 / 19 % | 103 s | 146 | 39 % |

`gemsPerBattery` 45 hits the target exactly, changes nothing a player can see, and does not change gem catch rates or the calm/gust bump rates (2.1 / 1.8 bumps/min before and after). `gapMin` 175 overshoots and makes obstacles tighter.

**Easy and Hard: no change.** Easy meets both kid targets, and Hard is a fair challenge.

## 8. Not covered

- Real children and real touch latency on an iPhone or iPad. The tap models are estimates.
- The renderer: whether the gust warning (pinwheels, glow-caps, HUD arrow) is *noticed*. The human models react to the wind they feel and do not forecast it, so this is a conservative assumption.
- `--reach`, the exact no-hit-path proof, was not re-run. It is slow on 2 cores. The bot at skill 1 survives every 300 s round on all three difficulties, which shows in practice that a path exists.
