# Pim's Leaf Factory: high-speed playtest report (2026-12-17)

Playtester: high-speed QA agent. This report only proposes changes. No file in `game/` was edited.
Config under test: `game/js/world.js` as committed in `db65805f`, plus the lead's comboStep change (Easy 6 / Normal 8 / Hard 10).

## 0. How it was run
| what | command | size |
|---|---|---|
| Headless sims (new) | `node tests/sim/hispeed.js --runs 150 --variants baseline,proposed` | 43 cells × 150 runs × 2 variants = **12 900 runs**, max 8 shifts (two days) per run, dt 1/60 s |
| Camper-fix sweep | `node tests/sim/hispeed.js --runs 200 --cells camper --variants baseline,camperMul65,camperMul70,camperMul80` | 6 400 runs |
| Grow sweep | `node tests/sim/hispeed.js --runs 200 --cells grow --variants baseline,easyStep5,easyStep4,normalStep6,hardStep8,easyStep4Shrink2` | 15 600 runs |
| Medal shares | `node tests/sim/medals.js proposed` (and `baseline`) | from the JSON above |
| Real browser | `node tests/sim/browser-playtest.js 75` (Chromium, `file://…/game/index.html?mute=1&autostart=1&bot=1&speed=16&autorestart=1&skill=…&diff=…`) | 4 configs × 75 s real time ≈ 20 min of game time each |

In total that is about **35 000 headless rounds**. Raw JSON is in `tests/sim/results/hispeed-*.json`.
Player models: `tests/sim/players.js`. Toddler 3 = `toddler3`, toddler 3–4 = `toddler`, kid 4 = `kid4`, kid 4–6 = `kid`, kid 6 = `kid6` / `kid6n`, plus `casual` and `veteran`. The exploit models are spam all pads (`spamBoth`, `spamFast`), `spamAlt`, slow mash (`mashSlow*`), metronome (`beatBoth`, `beatOne`), middle pad only (`camper`), tap on every puff (`puffAll`, `puffLane`, `puffOne`) and `idle`.

## 1. Headline (baseline = current config)
| player | clear S1 | S2 | S4 (a day) | S8 | accuracy | score p10 / p50 / p90 | grows per shift | time at size 1/2/3/4 | first grow (s) |
|---|---|---|---|---|---|---|---|---|---|
| Easy toddler 3 | 100 % (cannot lose) | 11 % | 0 % | 0 % | 35 % | 0.9k / 1.6k / 3.4k | 0.18 | 99/1/0/0 % | never (median) |
| Easy toddler 3–4 | 100 % | 90 % | 42 % | 5 % | 49 % | 3.1k / 9.6k / 26.0k | 0.86 | 96/4/0/0 % | 59–71 |
| Easy kid 4 | 100 % | 100 % | 97 % | 87 % | 61 % | 26.9k / 36.7k / 44.0k | 1.88 | 88/10/2/0 % | 36 |
| Easy kid 4–6 | 100 % | 100 % | 100 % | 99 % | 75 % | 43.1k / 59.3k / 76.7k | 3.75 | 65/21/9/5 % | 22 |
| Normal kid 4–6 | 93 % | 19 % | 1 % | 0 % | 54 % | 1.9k / 3.6k / 7.1k | 0.39 | 98/2/0/0 % | never |
| Normal kid 6 | 100 % | 99 % | 84 % | 38 % | 73 % | 14.8k / 45.4k / 64.4k | 2.18 | 86/12/2/0 % | 36 |
| Normal kid 6 (sway + chords) | 100 % | 99 % | 69 % | 21 % | 71 % | 10.6k / 29.6k / 56.2k | 1.80 | 89/9/1/0 % | 46 |
| Normal casual adult | 100 % | 100 % | 100 % | 100 % | 92 % | 127k / 149k / 176k | 4.78 | 27/25/24/24 % | 17 |
| Normal veteran | 100 % | 100 % | 100 % | 100 % | 98 % | 242k / 255k / 265k | 1.74 | 4/5/14/77 % | 15 |
| Hard casual adult | 92 % | 81 % | 46 % | 24 % | 82 % | 7.1k / 33.5k / 132k | 3.66 | 71/19/7/3 % | 26 |
| Hard veteran | 100 % | 100 % | 100 % | 100 % | 98 % | 322k / 341k / 355k | 2.28 | 4/6/17/73 % | 16 |

**Bots** (`PB.Bot`, skill 0.5 / 0.7 / 0.85 / 1):
- Easy and Normal: every skill clears all 8 shifts in 100 % of runs.
- Hard: skill 0.5 clears S1 in 85 % of runs, S2 in 60 %, S4 in 17 % and S8 in 1 %. Skills 0.7 and up clear all 8 shifts every time.
- Median scores at 8 shifts are Easy 154k–214k, Normal 101k–273k and Hard 375k (skill 1).

**Survival per shift** (clear rate among the runs that reached that shift, n in brackets):
| player | S1 | S2 | S3 | S4 | S5 | S6 | S7 | S8 |
|---|---|---|---|---|---|---|---|---|
| Easy toddler 3–4 | 100 % | 90 % | 76 % | 61 % | 70 % | 70 % | 68 % | 38 % (21) |
| Easy kid 4 | 100 % | 100 % | 99 % | 97 % | 99 % | 97 % | 98 % | 95 % |
| Normal kid 6 | 100 % | 99 % | 95 % | 90 % | 90 % | 92 % | 77 % | 70 % |
| Normal kid 6 (sway + chords) | 100 % | 99 % | 85 % | 81 % | 83 % | 84 % | 68 % | 63 % |
| Hard casual | 92 % | 88 % | 71 % | 79 % | 91 % | 94 % | 80 % | 77 % |

The difficulty climbs smoothly. Two steps stand out:
- Sunset (S3) is the first real wall on day 1.
- The day-2 Sunset and Night shifts (S7 and S8) are the hardest.

There are no cliffs, and no shift is harder than the one after it, except the usual Hard-casual dip at S3–S4.

**Pacing:** a cleared shift takes **61 s** on day 1 and **70–71 s** on day 2 (count-in + song + "cleared" moment). That is the same for every player and inside the 45–90 s target. A death costs at most one shift's length.

**Time to first point:** **2.9 s after pressing Play** for every model that can catch the first leaf. The first leaf lands exactly on "Go!" (song time 0.0 s). Toddler 3 needs 5.7 s (it misses the first leaf), and camper and metronome-on-Normal need 7.2 s.

## 2. Exploits
| exploit | Easy | Normal | Hard |
|---|---|---|---|
| spam all pads (`spamBoth` / `spamFast`) | S1 only (unlosable floor), 0 % S2, score 50 | 0 % S1, score 0 | 0 % S1 |
| spam alternating pads | – | 0 % S1 | – |
| slow mash (0.2–0.33 s) | S1 100 %, S2 97 %, S4 40 %: about as good as a real toddler (53 % vs 49 % accuracy) | `mashSlowBoth` 0 % S1 | 0 % |
| metronome, all pads | – | 0 % S1 | 0 % S1 |
| **metronome, one tap per beat (`beatOne`)** | **100 % to S8, 100 % accuracy, 214k (platinum)** | 3–5 % S1, 0 % S2 | – |
| tap on every puff (`puffOne` / `puffAll` / `puffLane`) | S1 only, 0 % S2 | 0 % S1 | 0 % S1 |
| **middle pad only (`camper`, adult timing)** | – | **90–94 % S1, 0 % S2** | 0 % S1 |
| idle | S1 only (by design: shift 1 cannot be lost) | 0 % | 0 % |

- **Easy metronome.** This is not a bug worth fixing. On Easy every landing is on a beat (no eighths, `minGap` 0.5 s). The beat (≥ 0.47 s even on lap 3+) is longer than `earlyWin` (0.34 s), and empty taps are free. So steady tapping on the beat catches everything. For a 3–5-year-old, "tap along with the beat" **is** the skill the game teaches. The model needs ±30 ms on every beat for 9 minutes, which no toddler does. If you want to close it later, give Easy `emptyCost` on shift 2 and later only. That needs a code change, because `emptyCost` is level-0 only. I do not recommend it now: it would punish toddlers' happy random taps.
- **Easy mashing** scores like a real toddler. That is fine on a one-button mode for preschoolers.

### Middle-pad-only on Normal (task 3)
| variant (`normal.firstLevelCostMul`) | camper clear S1 | Normal kid 4–6 clear S1 | Normal kid 4–6 clear S2 | kid 6 / kid 6n clear S4 | metronome clear S1 |
|---|---|---|---|---|---|
| 0.57 (now) | 90 % | 91 % | 25 % | 83 % / 65 % | 3 % |
| 0.65 | 67 % | **77 %** | 18 % | 83 % / 64 % | 1 % |
| 0.70 | 53 % | **67 %** | 14 % | 82 % / 63 % | 0 % |
| 0.80 | 27 % | **53 %** | 7 % | 81 % / 62 % | 0 % |
(200 runs per cell)

**Verdict: leave it.**
- **It is only good for shift 1.** The camper never clears shift 2 (0 % of the more than 300 runs that reached it), scores about 2.5k (bronze) and never makes Pim grow.
- **Any fix hurts real kids just as much.** The camper's shift-1 clear rate tracks the real Normal kid 4–6 model almost one for one. Each 0.1 of `firstLevelCostMul` that removes about 25 points of camper wins also removes about 15–25 points of real-kid wins.
- **It does no harm.** A child who only taps the middle pad gets one cleared shift and then learns at Noon that the side pads matter. That is a gentle lesson, not an exploit with a payoff.
- **The cheap fixes do not work.** `emptyCost` does nothing here because the camper makes no empty taps. Shift-1 density changes the chart for everyone.

## 3. The twist: does Pim visibly grow? (task 1 / 4)
With Easy comboStep 6, the target players (3–5-year-olds on Easy) rarely see it:
- The toddler 3–4 model grows about once every 70 s of play.
- It spends **4 %** of its play time bigger than size 1.
- 40 % of its shifts have no grow at all.

The cause is that a miss shrinks Pim right away, and toddlers miss half the leaves.

Before and after (200 runs per cell, survival identical in every variant: size only widens the good window by 8 ms):

| Easy player | comboStep 6 (now) grows per shift · shifts with a grow · time size > 1 · first grow | **comboStep 4 (proposed)** | comboStep 5 | comboStep 4 + shrink every 2nd miss in a row (code idea) |
|---|---|---|---|---|
| toddler 3 | 0.17 · 15 % · 1 % · never | **0.78 · 57 % · 4 % · 56 s** | 0.39 · 33 % · 2 % · never | 0.80 · 57 % · 9 % · 56 s |
| toddler 3–4 | 0.90 · 60 % · 5 % · 71 s | **2.62 · 95 % · 14 % · 24 s** | 1.53 · 82 % · 8 % · 43 s | 2.55 · 95 % · 34 % · 24 s |
| kid 4 | 1.82 · 86 % · 11 % · 38 s | **4.50 · 99 % · 26 % · 17 s** | 2.83 · 95 % · 17 % · 26 s | 3.75 · 99 % · 61 % · 17 s |
| kid 4–6 | 3.76 · 99 % · 35 % · 22 s | **6.44 · 100 % · 57 % · 11 s** | 4.93 · 100 % · 45 % · 17 s | 3.39 · 95 % · 89 % · 11 s |
| survival S2 / S4 / S8 (toddler 3–4) | 90 / 43 / 6 % | 90 / 45 / 6 % | 90 / 44 / 6 % | 90 / 45 / 6 % |

**Easy comboStep 4 is the recommended change.** With it, a 3–4-year-old sees "Pim grew!" in the first half of the very first shift (median 24 s) and in 95 % of shifts. Survival does not change. The kid 4–6 model hits the size-4 cap, where the pops stop by themselves, so it does not spam them.

The optional code idea "shrink only on the 2nd miss in a row on Easy" is the one change that makes Pim **stay** big for small kids: toddler time at size > 1 goes from 14 % to 34 %. It needs a small code change in `World._miss` / `_setSize` (the sim prototype is `patchShrink` in `tests/sim/hispeed.js`), so it is the lead's call. Leave REQUIREMENT's "shrinks back one size on a miss" alone unless you take it.

Normal 8 and Hard 10 are fine:
- **Normal kid 6:** 2.3 grows per shift, 91 % of shifts with a grow, first grow at 34 s.
- **Casual:** spends 23 % of its time at size 4.
- **Hard:** casual gets 3.7 grows per shift, and the veteran sits at size 4 for 73 % of the time. Hard comboStep 8 only adds score (casual p50 37.6k → 50.4k) and changes nothing else, so it is not recommended.
- **Normal comboStep 6:** lifts kid 6 to 4.2 grows per shift with no survival change. It is optional, and not needed because Normal is aimed at 6+.

## 4. Medals (`game/js/ui.js` `UI.MEDALS`)
Bronze means clearing shift 1. Runs are capped at 8 shifts (about 9 minutes). Real sessions are endless, so long sessions will drift up a tier. That is fine for a kids' game.

Score percentiles with Easy comboStep 4 (p10 / p25 / p50 / p75 / p90):
- Easy: toddler 3 is 0.9k / 1.2k / 1.7k / 2.5k / 3.5k, toddler 3–4 is 3.4k / 5.6k / 10.5k / 18.0k / 29.2k, kid 4 is 29k / 37k / 43k / 49k / 54k, and kid 4–6 is 54k / 61k / 77k / 90k / 100k.
- Normal: kid 6 is 15k / 27k / 45k / 56k / 64k, and casual is 127k / 136k / 149k / 162k / 176k.
- Hard: casual is 7k / 18k / 34k / 98k / 132k, and veteran is 322k / 331k / 341k / 349k / 355k.

| diff | now [silver, gold, platinum] | **proposed** | why |
|---|---|---|---|
| easy | [5000, 20000, 75000] | **[5000, 25000, 90000]** | Keeps today's tier meaning after the ×-inflation from comboStep 4. Shares are listed after this table. |
| normal | [10000, 35000, 120000] | **[10000, 40000, 160000]** | Today a casual adult gets platinum in **95 %** of runs, so platinum means nothing. With 160k: casual 68 % gold / 32 % platinum, veteran 100 % platinum, kid 6 is 3 % bronze / 40 % silver / 57 % gold, kid 6n is 7 / 59 / 34 %. |
| hard | [35000, 110000, 300000] | unchanged | Casual: 8 % none / 44 % bronze / 28 % silver / 20 % gold. Veteran: 99 % platinum. That spread already fits. |

Easy medal shares (bronze / silver / gold / platinum) under each setup:

| Easy player | comboStep 6, thresholds now | comboStep 4, thresholds now | comboStep 4, proposed thresholds |
|---|---|---|---|
| toddler 3 | 98 / 2 / 0 / 0 % | 98 / 2 / 0 / 0 % | 98 / 2 / 0 / 0 % |
| toddler 3–4 | 23 / 59 / 18 / 0 % | 21 / 59 / 20 / 0 % | **21 / 65 / 14 / 0 %** |
| kid 4 | 1 / 7 / 93 / 0 % | 1 / 5 / 95 / 0 % | **1 / 7 / 92 / 0 %** |
| kid 4–6 | 0 / 0 / 85 / 15 % | 0 / 0 / 47 / 53 % | **0 / 0 / 75 / 25 %** |

## 5. Real browser at 16× (task 2)
| config | game time | furthest level | max score | restarts | stuck samples | issues | console |
|---|---|---|---|---|---|---|---|
| Normal, bot 0.8 | 1207 s | 16 (day 5 Dawn, 108 BPM) | 695 600 | 0 | 0 | none | 4 × AudioContext autoplay **warning** only |
| Easy, bot 0.5 | 1203 s | 16 | 421 065 | 0 | 0 | none | same warning |
| Hard, bot 0.5 | 6 games | 5 | 51 610 | **6 game-over → auto-restart cycles, all clean** | 0 | none | same warning |
| Normal, bot 0.8, task URL (no `diff`) | 1203 s | 16 | 679 020 | 0 | 0 | none | same warning |

What the browser run checked every 250 ms:
- **Score and level:** score never went down within a game and level never went backwards.
- **Pim's size:** `mult === pim.size` held every time.
- **Spark meter:** groove stayed in [0, 1].
- **No freezes:** `songTime` kept moving while playing.
- **Errors:** `PB.debug.stats.errors` stayed empty.
- **Leaf counts:** particles stayed ≤ 61 and fx ≤ 11 at lap 4+.
- **Time-at-size:** shares match the headless sim for the same bot skill (Normal 0.8: 3/7/24/66 % vs sim 0.85 4/6/17/72 %).
- **Endless play:** BPM correctly caps at +24 from lap 3, and day 5 Dawn plays at 108 BPM.

The only console output is Chrome's autoplay warning. It comes from creating the AudioContext before a gesture under `?mute=1`. It is harmless, and it would be cosmetic to skip creating the context when muted.

## 6. Recommended changes
| # | file | key | old → new | measured effect |
|---|---|---|---|---|
| 1 | `game/js/world.js` | `DIFFICULTY.easy.comboStep` | 6 → **4** | Toddler 3–4: grows per shift 0.90 → 2.62, shifts with a grow 60 → 95 %, first grow 71 → 24 s, time bigger 5 → 14 %. Kid 4: 1.82 → 4.50, 38 → 17 s. Survival unchanged in all cells (±1 pt noise). |
| 2 | `game/js/ui.js` | `UI.MEDALS.easy` | [5000, 20000, 75000] → **[5000, 25000, 90000]** | Restores today's tiers under #1 (kid 4–6 platinum 53 % → 25 %, toddler 3–4 gold 20 → 14 %). |
| 3 | `game/js/ui.js` | `UI.MEDALS.normal` | [10000, 35000, 120000] → **[10000, 40000, 160000]** | Casual-adult platinum 95 % → 32 %, veteran stays 100 %, kid 6 gold 68 → 57 %. |
| – | `game/js/world.js` | `DIFFICULTY.normal.firstLevelCostMul` (camper) | keep 0.57 | Every value that hurts the camper hurts Normal kid 4–6 as much (table in §2). |
| – | `game/js/world.js` | `DIFFICULTY.normal/hard.comboStep` | keep 8 / 10 | The twist is already visible for the intended players. |
| opt | `game/js/world.js` (code) | new `shrinkAfter: 2` on Easy (`_miss` shrinks only on the 2nd miss in a row) | – | Toddler time bigger 14 → 34 %, kid 4 26 → 61 %. Needs code + REQUIREMENT wording. |

**Doc drift to fix with #1** (the integrator should do this, not QA):
- `docs/MECHANICS.md` §4 table and §6 still say `comboStep` 10 and "every 10".
- REQUIREMENT "Every 10 catches in a row" should become "every few catches in a row (Easy 4, Normal 8, Hard 10)". The in-game how-to text already says "Keep catching in a row", so it is fine.
- MECHANICS §10 numbers are from before the comboStep change.
- The project's `CLAUDE.md` still describes **Zuzu's Treehouse Beat** (the fork): `JB`, `bjb:` prefix, port 47634. It should describe Pim's Leaf Factory.
