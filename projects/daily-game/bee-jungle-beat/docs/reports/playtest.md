# Zuzu's Treehouse Beat: high-speed playtest report

Date: 2026-12-01 · Role: high-speed playtester (report only: no game code was changed).
Code read: `game/js/world.js` (CONFIG / DIFFICULTY / LEVELS / World), `game/js/bot.js`, `game/js/ui.js` (`MEDALS`, `medalFor`).

## 0. How to reproduce

| script | what it does | time (2 cores) |
|---|---|---|
| `node tests/sim/playtest.js --runs 100` | full runs (max 8 floors) for 66 cells: bots, human models and exploits × easy / normal / hard, **baseline vs proposed**. Writes `tests/sim/results/playtest.md` (overview, survival per floor, chords, pacing, medal percentiles, medal shares) | about 9 min |
| `node tests/sim/playtest.js --only report` | rebuilds `playtest.md` from the saved JSON, no simulation | 1 s |
| `node tests/sim/gravity.js --runs 60` | **each floor played on its own** (fresh buzz meter 0.6), floors 1–8, gravity-sensitive models. Writes `results/gravity.md` | about 75 s |
| `node tests/sim/sweep.js 40 [names]` | the candidate sweep used to choose the proposal (§7) | about 30 s per candidate |
| `node tests/sim/run.js`, `tune.js` | the integration sims (unchanged) | |

About 55,000 simulated rounds in total: 15,740 full runs in `playtest.js`, 13,440 single-floor runs in `gravity.js` and about 25,000 in the sweeps. Seeds are fixed, so the runs are reproducible.

## 1. Player models (`tests/sim/players.js`)

Every model plays only through `w.tap(lane, offset)` and only reacts to a coin after Bongo has tossed it.

| model | used for | timing σ (s) | other |
|---|---|---|---|
| `bot:s` (JB.Bot) | sweeps by skill | 0.10·(1−s) | skip 0.3(1−s)², wrong drum 0.12(1−s) |
| `toddler3` / `toddler` | a just-3 / 3–4-year-old | 0.16–0.22 / 0.13–0.18 | late, wanders off a lot, double taps |
| **`kid4`** (new) | **a 4-year-old on Easy** | 0.11–0.16, late by 0.04–0.10 | **10 % no tap**, **12 % double tap**, lapses every 25 s |
| `kid` / `kid6` | ages 4–6 / 6 | 0.09–0.14 / 0.07–0.10 | wrong drum 15–25 % / 8–14 % |
| **`kid6n`** (new) | **a 6-year-old on Normal** | 0.07–0.10 | wrong drum 7–11 %, **×(1 + 0.9·(T − 1.43 s))** on long arcs; on chords: 35 % tap only one coin, 15 % send the second thumb to the wrong drum |
| **`beatReader`** (new) | control: follows the beat only | hypot(0.05, 0.105·beatLen) ≈ 0.09 | ignores gravity |
| **`floatyReader`** (new) | reads the arc; **error grows with flight length** | hypot(0.06, 0.05·T) | wrong drum grows with T |
| **`heavyReader`** (new) | reads the arc; **error grows when the flight is short** | 0.085 + 0.15·max(0, 1.5 − T) | wrong drum + up to 15 % when T < 1.5 s |
| `casual`, `veteran` | adults | 0.04–0.06 / 0.02–0.03 | |
| exploits | | | `spamBoth` (all 3 drums every 60–120 ms), `spamAlt`, `spamOne` / `mashSlow` (mash one drum), `spamFast`, `beatBoth` / `beatOne` (blind metronome), **`tossAll` / `tossLane` / `tossOne`** (new: tap only when Bongo tosses), `camper` (middle drum only), `idle` (never taps) |

The three readers are tuned to the same σ ≈ 0.09 s on Root Hollow (T = 1.43 s), so any difference between floors comes from gravity alone.

## 2. Key question: does reading the arc instead of the beat change difficulty per floor?

**Yes, strongly.** Each floor played in isolation, Normal, 60 runs per cell (`gravity.md`, baseline):

| model (Normal) | Root Hollow 1.43 s | Vine Lounge 1.96 s | Rain Deck 1.20 s | **Moon Lookout 2.31 s** | Root² 1.30 s | Vine² 1.80 s | **Rain² 1.11 s** | **Moon² 2.14 s** |
|---|---|---|---|---|---|---|---|---|
| beatReader (control) | 100 % | 100 % | 100 % | 98 % | 97 % | 100 % | 100 % | 100 % |
| floatyReader | 100 % | 92 % | 98 % | **23 %** | 100 % | 82 % | 97 % | **10 %** |
| heavyReader | 100 % | 100 % | **43 %** | 100 % | 80 % | 100 % | **7 %** | 98 % |
| kid6n | 100 % | 88 % | 70 % | **50 %** | 83 % | 62 % | 63 % | **23 %** |
| kid6 | 100 % | 93 % | 87 % | 72 % | 83 % | 62 % | 48 % | 37 % |

Accuracy shows the same pattern. The beat reader stays flat at 81–82 % on every floor. The floaty reader drops to 72 % on the Vine Lounge and 61 % on the Moon Lookout. The heavy reader drops to 63 % on the Rain Deck and 58 % on Rain².

- For the beat reader the twist is **purely cosmetic**: every landing is on the beat grid, so a child who follows the music never feels the gravity.
- For an arc reader the twist **creates a spike on one floor**. Long-flight readers hit a wall on the **Moon Lookout**, short-flight readers on the **Rain Deck**, and both get worse in lap 1 (the same apex at a faster BPM makes g heavier and flights shorter).
- The Moon Lookout is a spike for *every* kid model, not only for arc readers. The longest flight (4 coins in the air) comes together with the highest density (densStart 2.9, +0.6 over the Rain Deck), the top BPM and chords. The Rain Deck adds chords (new) on the shortest flight.
- With a buzz meter that breaks even at about 73 % accuracy on Normal (+0.02–0.035 per catch, −0.08 per miss), a floor that pushes a reader from 80 % down to 60–65 % is close to a sure loss. Density only changes *how fast* that happens.

I kept the physics (the twist's look and feel). The unit tests also pin it: gravity order moon < vines < roots < rain, ≥ 10 % heavier rain, moon flight ≥ 1.8 × rain flight. I tried **Rain at 96 BPM**: heavyReader Rain Deck 43 → 65 %. But rain is then only about 2 % heavier than roots, which breaks the "heavy" identity and the unit test. **Rejected.** The proposal instead removes the factors that pile up on the spike floors (§6).

## 3. Survival per floor, full runs (clear rate of the runs that reached the floor; baseline, 100 runs)

| cell | F1 | F2 | F3 | F4 | F5 | F6 | F7 | F8 |
|---|---|---|---|---|---|---|---|---|
| easy · toddler3 | 100 % | **3 %** | 0 % (3) | – | | | | |
| easy · toddler | 100 % | 74 % | 45 % | 45 % | 67 % | 50 % | 80 % | 25 % |
| easy · kid4 | 100 % | 98 % | 96 % | 85 % | 96 % | 97 % | 93 % | 80 % |
| normal · kid | 93 % | 11 % | 0 % | | | | | |
| normal · kid6 | **100 %** | 98 % | 77 % | **60 %** | 78 % | 86 % | 63 % | 74 % |
| normal · kid6n | **100 %** | 97 % | 84 % | **40 %** | 78 % | 88 % | 68 % | 27 % |
| normal · floatyReader | 100 % | 98 % | 99 % | **26 %** | 100 % | 80 % | 95 % | 16 % |
| normal · heavyReader | 100 % | 100 % | **58 %** | 93 % | 91 % | 100 % | **4 %** | 100 % |
| normal · casual | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % |
| hard · casual | 91 % | 81 % | 78 % | 71 % | 80 % | 94 % | 90 % | 82 % |
| hard · veteran | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % |

- **Easy floor 1 is unlosable**: 100 % for every model, including `idle` (which then loses floor 2, as intended). **Normal floor 1 is easy for a 6-year-old**: kid6 / kid6n 100 %, floor-1 accuracy 76–78 %.
- Hard is a smooth ramp with no spike (single floors for the casual adult: 93 → 82 → 73 → 62 %). It is unreachable for every child model (0 % on floor 1), which is fine for "Hard".
- `normal · kid` (an average 4–6-year-old) clears floor 1 at 93 %, then hits a wall on floor 2 (11 %: eighths, wide drum jumps and floaty arcs start together). This is expected: Easy is the mode for that age.

## 4. Score distributions, first point, pacing

- **Score p10 / p50 / p90 (baseline, capped at 8 floors)**: Easy kid4 9.9k / 33k / 39k · Easy kid6 70k / 79k / 95k · Normal kid6 8.7k / 19k / 58k · Normal casual 98k / 108k / 122k · Hard casual 4.9k / 30k / 107k · Hard veteran 255k / 283k / 307k.
- **Time to the first point** (median, from pressing Play): **2.9 s** on Normal and Hard and 3.0 s on Easy. The first coin is tossed during the count-in and lands on "Go!", and that coin is caught. toddler3 needs 5.9 s (it usually misses the first coin). Campers need 7 s (the first middle-drum coin).
- **Pacing**: 60.8–61.4 s per floor on lap 0 and 69.5–71.3 s from lap 1 on (count-in + song + 2.6 s "cleared"). This is **inside the 45–90 s target on every floor and difficulty**. A full climb takes about 4 min and the second climb about 4.7 min. No change needed.

## 5. Chords and exploits

**Chords** (Normal: two coins landing together, from floor 3):
- Chord coins are missed 1.2–1.8× as often as single coins: kid6 29 %, kid6n 35 %, casual 16 %, veteran 4 % of chord coins. The models with a "one thumb only" habit miss them the most.
- Chords are **12–18 % of all misses** for the kid models and 26–28 % for adults (who miss little else).
- Chords alone are not the wall. Their effect is that they **arrive on the two spike floors at the same time as the twist** (Rain: the shortest flight; Moon: the longest flight + the highest density). Moving chords to the second climb (`chordsFrom 4`) on its own lifts kid6 "clear 4 floors" from 30 % to 53 % and heavyReader from 43 % to 83 % (sweep, 40 runs).

**Exploits** (baseline → proposed, % of runs that clear floor 1 / clear the treehouse):

| exploit | Easy | Normal | Hard |
|---|---|---|---|
| spam all drums (`spamBoth`, `spamFast`) | floor 1 only (unlosable), then 0 % | 0 % | 0 % |
| mash one drum (`spamOne`, `mashSlow`) | mashSlow 100 % / 9 % → 100 % / 40 % | 0 % | 0 % |
| tap on every toss (`tossAll` / `tossLane` / `tossOne`) | tossOne 100 % / 38 % → 100 % / 47 % | tossAll 0 %, **tossLane 23 % → 23 %** (floor 1 only) | 0 % |
| blind metronome all drums (`beatBoth`) | – | 0 % | 0 % |
| **blind metronome, one button (`beatOne`)** | **100 % / 100 %, ~220k = platinum** | 2 % | 0 % |
| middle drum only (`camper`) | 100 % / 0 % | 90 % floor 1, then 0 % | 0 % |
| never tap (`idle`) | floor 1 (unlosable) | 0 % | 0 % |

- **Normal and Hard are exploit-proof**: no exploit gets past floor 1. The wrong-drum rule and the early-miss window kill spamming, and the floor-1 cost on empty taps kills the metronome. The camper and tossLane floor-1 clears come from the deliberately soft floor-1 miss cost (0.04). They earn bronze only, and the proposal keeps this exactly as it is.
- **Easy blind metronome = 100 % accuracy and platinum.** On Easy every landing is on a beat, a one-button tap judges any drum, and empty taps are free. A beat is ≥ 0.48 s apart, which is wider than `earlyWin` 0.34, so an empty-beat tap never causes an early miss. This is "by design" in MECHANICS §9 (keeping the beat is the skill for a 3-year-old). **It cannot be fixed with CONFIG alone**: `emptyCost` only applies on level index 0 (`world.js` `tap()`). If a fix is wanted, it is a small code change for the integrator: an `emptyCostFrom` level so Easy floors 2+ charge about 0.01 per empty tap. **Not proposed now**: toddlers tap a lot of empty beats too, and it would cost them more than it costs the exploit.

**Medal sanity** (`ui.js` `MEDALS`, baseline):
- Easy gold (50k) is out of reach for the target age: kid4 0 %, toddler 0 %, an average 4–6 kid 33 %. Easy platinum (100k) goes only to adults and the metronome.
- Normal silver (20k) needs about 3 floors (kid6 48 %). Gold (75k) needs about 6–7 floors (kid6 0 %). Platinum (250k) goes to no one inside 8 floors, not even the veteran (225k).
- Hard platinum (450k) needs about 13 floors from a veteran.
- The tiers do not line up with the game's natural milestones: 1 floor, the half treehouse, the whole treehouse, the second climb.

## 6. Proposed changes (exact)

| # | file | key | old → new | why |
|---|---|---|---|---|
| 1 | `game/js/world.js` | `DIFFICULTY.normal.chordsFrom` (new key; CONFIG default stays 2) | **2 → 4** | chords start on the second climb, not on the twist's two spike floors (Rain = shortest flight, Moon = longest). The first climb teaches gravity; the second adds two-thumb chords. Hard keeps 1. |
| 2 | `game/js/world.js` | `DIFFICULTY.normal.densStart` | **[1.5, 1.8, 2.3, 2.9] → [1.5, 1.8, 2.1, 2.4]** | removes the +0.6 density jump onto the Moon Lookout (the longest flight = most coins in the air). Normal coins per song: Rain 77 → 65, Moon 94 → 74. Lap 1+ is barely affected (`densLap` still adds +0.4 per lap). |
| 3 | `game/js/world.js` | `DIFFICULTY.normal.missCost` | **0.08 (inherited) → 0.07** | break-even accuracy goes from about 73 % to about 70 %. A child who reads arcs no longer gets a sure loss on "their" bad floor. |
| 4 | `game/js/world.js` | `DIFFICULTY.normal.firstLevelCostMul` | **0.5 (inherited) → 0.57** | keeps the floor-1 miss cost at 0.04 (0.07 × 0.57), so Normal floor 1 is unchanged for kids *and* for the exploits (tossLane 23 %, camper 90 %, bronze only). The floor-1 empty-tap cost goes from 0.010 to 0.011. |
| 5 | `game/js/world.js` | `DIFFICULTY.easy.missCost` | **0.04 → 0.035** | a softer floor 1 → 2 step for 3–4-year-olds (the toddler model clears floor 2: 74 → 91 %). Kept above 0.03: at 0.03, Easy mashers and toss-tappers clear the whole treehouse 75 % of the time. |
| 6 | `game/js/world.js` | `DIFFICULTY.easy.densStart` | **[1.2, 1.6, 2.0, 2.4] → [1.2, 1.4, 1.8, 2.2]** | the same smoothing on Easy (coins per song: Vines 44 → 40, Moon 69 → 65). |
| 7 | `game/js/ui.js` | `UI.MEDALS.easy` | **[5000, 50000, 100000] → [5000, 20000, 75000]** | silver ≈ 2 floors, gold ≈ the whole treehouse for a 4-year-old (93 %), platinum ≈ an 8-floor run by a strong 6-year-old (51 %). |
| 8 | `game/js/ui.js` | `UI.MEDALS.normal` | **[20000, 75000, 250000] → [10000, 35000, 120000]** | silver = half the treehouse, gold = the whole treehouse (kid6 70 %), platinum = an adult doing the second climb well (veteran 100 %, casual 8 % within 8 floors). |
| 9 | `game/js/ui.js` | `UI.MEDALS.hard` | **[50000, 150000, 450000] → [35000, 110000, 300000]** | the same milestones on Hard (median score after 2 / 4 / 8 floors: 36k / 108k / 278k). |

**No change to**: `LEVELS` (bpm / apexY / flightBeats: the twist stays as designed and tested), `Hard` (smooth ramp, exploit-proof), the judging windows, `songSec` (pacing is fine), or Easy `grooveFloor*` (floor 1 stays unlosable and floor 2 stays losable, as the requirement says).

**Tests and docs the integrator must update along with the change:**
- `tests/unit/run.js:84`: `[0.08, 0.04, 0.13, 0.5, 0.02]` → `[0.07, 0.035, 0.13, 0.57, 0.02]`.
- `tests/unit/run.js:86`: `[2, 1, true]` → `[4, 1, true]`.
- `tests/unit/run.js:348`: "normal floors 3–4 have chords" → check `count.normal[2] === 0 && count.normal[3] === 0 && count.normal[4] > 3`.
- `tests/unit/run.js:409`: `0.02 * 0.5` → `0.02 * 0.57`.
- `MECHANICS.md` §3 (chord rule, coins table), §4 (CONFIG table), §9 (headline) and the medal table.
- `tests/e2e/functional.js:325` reads the cost from cfg (0.0399), so it passes unchanged.

## 7. Before → after (proposed, 100 full runs per cell; isolated floors: 60 runs)

**Full runs** (`playtest.md`):

| cell | clear F1 | clear 4 floors (treehouse) | clear 8 floors | median floors | score p50 |
|---|---|---|---|---|---|
| easy · toddler3 | 100 % → 100 % | 0 % → 0 % | 0 → 0 | 1 → 1 | 1.3k → 1.8k (reaches floor 3: 3 → 12 %) |
| easy · toddler (3–4) | 100 % → 100 % | **15 % → 40 %** | 1 % → 5 % | 2 → 3 | 5.8k → 8.0k |
| easy · kid4 | 100 % → 100 % | **80 % → 96 %** | **56 % → 88 %** | 8 → 8 | 33k → 35k |
| normal · kid6 | **100 % → 100 %** | **45 % → 84 %** | 14 % → 40 % | 3 → 7 | 19k → 46k |
| normal · kid6n | **100 % → 100 %** | **32 % → 80 %** | 4 % → 28 % | 3 → 7 | 18k → 40k |
| normal · floatyReader | 100 % → 100 % | **25 % → 79 %** | 3 % → 44 % | 3 → 7 | 20k → 50k |
| normal · heavyReader | 100 % → 100 % | **54 % → 86 %** | 2 % → 15 % | 4 → 6 | 30k → 40k |
| normal · beatReader | 100 % → 100 % | 99 % → 100 % | 96 % → 100 % | 8 → 8 | 66k → 64k |
| normal · kid (4–6) | 93 % → 93 % | 0 → 0 | | 1 → 1 | 3.2k → 3.3k |
| normal · casual / veteran | 100 % → 100 % | 100 % → 100 % | 100 % → 100 % | 8 → 8 | 108k → 104k / 225k → 215k |
| hard · all | unchanged | | | | |
| normal · camper / tossLane | 90 % → 90 % / 23 % → 23 % | 0 → 0 | | | |
| normal · spam / metronome / idle | 0 % → 0 % | | | | |
| easy · mashSlow | 100 % → 100 % | 9 % → 40 % | 0 → 3 % | 2 → 3 | 4.1k → 7.0k |
| easy · tossOne | 100 % → 100 % | 38 % → 47 % | 29 % → 35 % | 2 → 2 | |

**Survival per floor after the change** (Normal, full runs): kid6 100 / 98 / 97 / **88** / 96 / 89 / 92 / 61 % (was 100 / 98 / 77 / **60** / 78 / 86 / 63 / 74). The Moon Lookout is now the *hardest* floor of the first climb, but no longer a cliff.

**Isolated floors after the change** (`gravity.md`, Normal), baseline → proposed:

| model | Vine Lounge | Rain Deck | Moon Lookout | Root² | Vine² | Rain² | Moon² |
|---|---|---|---|---|---|---|---|
| floatyReader | 92 → 97 % | 98 → 100 % | **23 → 52 %** | 100 → 100 % | 82 → 97 % | 97 → 97 % | **10 → 32 %** |
| heavyReader | 100 → 100 % | **43 → 70 %** | 100 → 100 % | 80 → 93 % | 100 → 100 % | **7 → 17 %** | 98 → 98 % |
| kid6n | 88 → 93 % | 70 → 98 % | **50 → 83 %** | 83 → 95 % | 62 → 85 % | 63 → 80 % | **23 → 57 %** |
| kid6 | 93 → 97 % | 87 → 97 % | 72 → 90 % | 83 → 92 % | 62 → 77 % | 48 → 70 % | 37 → 57 % |
| Easy kid4 | 98 → 100 % | 95 → 100 % | 92 → 98 % | 100 → 100 % | 93 → 97 % | 82 → 97 % | 73 → 90 % |

What remains is the twist's intended challenge. A strongly arc-bound player still finds "their" floor the hardest: Moon for long-flight readers at 52 %, Rain² for short-flight readers at 17 %. Rain² at 108 BPM with a 1.11 s flight is below the 1.5 s reading time this model assumes, so only a physics change (rejected in §2) would help further. In the real game the shrinking ring on the target drum gives a timing cue that does not depend on the arc, so these numbers are a pessimistic bound.

**Medals after the change** (proposed thresholds on the proposed config, 8-floor cap):

| cell | none | bronze | silver | gold | platinum |
|---|---|---|---|---|---|
| easy · toddler3 | 0 % | 100 % | 0 % | 0 % | 0 % |
| easy · toddler | 0 % | 30 % | 55 % | 15 % | 0 % |
| easy · kid4 | 0 % | 2 % | 5 % | 93 % | 0 % |
| easy · kid6 | 0 % | 0 % | 0 % | 49 % | 51 % |
| normal · kid | 7 % | 92 % | 1 % | 0 % | 0 % |
| normal · kid6 | 0 % | 5 % | 25 % | 70 % | 0 % |
| normal · casual | 0 % | 0 % | 0 % | 92 % | 8 % |
| normal · veteran | 0 % | 0 % | 0 % | 0 % | 100 % |
| hard · casual | 9 % | 48 % | 35 % | 8 % | 0 % |
| hard · veteran | 0 % | 0 % | 0 % | 87 % | 13 % |

Before the change, with the current thresholds: Easy kid4 97 % silver and 0 % gold, Normal kid6 52 % bronze and 0 % gold, Normal veteran 91 % gold, nobody got platinum on Normal or Hard. Every age now has a next medal to aim for. The Easy metronome still gets platinum (see §5).

## 8. Other notes for the team
- `projects/daily-game/bee-jungle-beat/CLAUDE.md` still describes the fork (Momo the panda, Pip, Dino Lookout, `helperCooldown`). It should be rewritten for Zuzu.
- `CONFIG.densStart` `[1.5, 2.1, 2.5, 2.9]` is never used (every difficulty overrides it). Either align it with Normal or note that.
- The human models only react to coins after the toss and ignore the ring cue. Treat the Normal numbers for arc readers as a lower bound. Nobody has played on a real iPad yet, so a 10-minute session with a real 4- and 6-year-old is still the best check of §2.
