# Plink's Rain Song — high-speed playtest

Date 2026-12-08. Report-only: nothing in `game/` was changed. All numbers are headless runs of `PRS.World` (fixed 1/120 s
steps, 1/60 s frames), with the same seeds before and after (seeds 1001…).

- **Rounds:** 1,530 before and 1,770 after, plus about 1,500 tuning rounds. Each round runs to game over or a cap
  (600 s, or 300 s for idle).
- **Players:** the `PRS.Bot` at skill 0.3/0.5/0.7/0.85/1, and the human-like models in `tests/sim/models.js`.
- **How to reproduce:** `node tests/sim/playtest.js [--patch tests/sim/patch.json]`, then
  `node tests/sim/summ.js tests/sim/out/before.json tests/sim/out/after.json`.

## Player models

| model | what it does |
|---|---|
| `kid4` (4-year-old) | Knows roughly where to hop (aims at the middle of the real hop window), but taps **±0.25 s** off (uniform). Double taps by accident on 12 % of platforms (+0.1–0.3 s) and "forgets" for 1–2 s on 7 % of them. Never reads the windsock. When visibly falling below the take-off height, taps again 35 % of the time, 0.2–0.45 s late. |
| `adult` (casual adult) | **±0.08 s** timing and reads the wind forecast on 50 % of hops. When it sees a splash coming, it saves with a double hop 60 % of the time (0.2–0.35 s reaction). It also double taps 2 % and forgets 1 %. |
| `adult12` | A sloppier casual adult: ±0.12 s, saves 50 %. Used to check how sensitive the results are. |
| `adultW` / `adultN` | The adult who always / never reads the wind (used for the wind analysis). |
| `spam15` / `spam30` / `rhythm60` | Taps every 0.15 s / 0.30 s (±10 %) / 0.60 s (±5 %), never looking at the screen. |
| `idle` | Taps once to start, then never again. |

## Headline (before → after the proposed patch)

| target | before | after | verdict |
|---|---|---|---|
| Easy chapter 1 cleared by the 4-year-old ≥ 80 % | 98 % | 98 % | ✅ (Easy unchanged) |
| Casual adult on Normal reaches chapter 3 about half the time | adult 98 %, adult12 86 % | adult **89 %**, adult12 **54 %** | ✅ for the ±0.12 s adult. The ±0.08 s adult still reaches chapter 3, but now loses within 10 min 77 % of the time (was 23 %). |
| Skilled bot survives indefinitely | 0 splashes in 10 min, every difficulty | same | ✅ |
| Spam-tapping clearly worse than good timing | Normal: spam 12–29 s vs adult 600 s | spam 13–22 s vs adult 357 s | ✅ (Easy: see exploits) |
| Idling loses within ~30–60 s | 22 / 10 / 7 s (E/N/H) | same | ⚠ It loses *faster* than the target. Not an exploit (see open items). |
| Hearts don't make Normal endless | adult: 0.96 hearts back/min vs 1.06 splashes/min | 0.71 vs 1.11 | ✅ |

## Survival and score (median [p10–p90]; survival capped at 600 s)

| diff : model | survival s before | survival s after | score before | score after | lost within cap (before → after) |
|---|---|---|---|---|---|
| easy : kid4 | 600 [446–600] | 600 [529–600] | 868 [650–904] | 907 [809–950] | 26 % → 18 % |
| easy : adult | 600 [600–600] | 600 [600–600] | 921 | 963 | 0 % → 0 % |
| easy : spam30 | 249 [133–484] | 297 [121–495] | 348 | 401 | 100 % → 98 % |
| easy : idle | 22 [21–26] | 22 | 18 | 18 | 100 % |
| normal : bot 0.3 | 103 [71–332] | 82 [40–111] | 207 | 160 | 100 % |
| normal : bot 0.5 | 600 [571–600] | 600 [312–600] | 1332 | 1343 | 15 % → 35 % |
| normal : bot 0.7 / 0.85 / 1 | 600 | 600 | 1368 / 1370 / 1374 | 1399 / 1416 / 1416 | 0 % |
| normal : kid4 | 23 [13–53] | 23 [13–41] | 36 | 36 | 100 % |
| normal : adult | 600 [329–600] | **357 [122–600]** | 1313 [712–1364] | 811 [255–1384] | 23 % → **77 %** |
| normal : adult12 | 461 [109–600] | **159 [47–345]** | 1016 | 346 | 64 % → **98 %** |
| normal : spam15 / spam30 / rhythm60 | 29 / 19 / 12 | 22 / 16 / 13 | 51 / 24 / 13 | 35 / 22 / 16 | 100 % |
| normal : idle | 10 [9–11] | 10 | 9 | 9 | 100 % |
| hard : bot 0.5 | 600 [356–600] | 379 [111–600] | 1342 | 824 | 45 % → 70 % |
| hard : bot 0.7 / 0.85 / 1 | 600 | 600 | 1404 / 1426 / 1426 | 1417 / 1422 / 1429 | 0 % |
| hard : adult | 396 [145–600] | 215 [90–485] | 889 | 479 | 66 % → 96 % |
| hard : adult12 | 120 [45–348] | 104 [37–209] | 264 | 224 | 98 % → 100 % |
| hard : kid4 / spam / idle | 21 / 13–16 / 7 | same | | | 100 % |

**Time to the first point:** median 1.1–2.5 s for every model and difficulty. The first landing on a new platform scores
almost at once.

## Chapter reached

| diff : model | cleared ch 1 | reached ch 3 | median chapter (after) |
|---|---|---|---|
| easy : kid4 | 98 % → 98 % | 97 % → 97 % | 11 (10 min) |
| easy : spam30 | 100 % → 100 % | 90 % → 88 % | 5 |
| easy : rhythm60 | 85 % → 85 % | 13 % → 5 % | 2 |
| normal : adult | 100 % → 98 % | 98 % → **89 %** | 6 |
| normal : adult12 | 92 % → 84 % | 86 % → **54 %** | 3 |
| normal : bot 0.3 | 90 % → 75 % | 35 % → 5 % | 2 |
| hard : adult | 98 % → 97 % | 93 % → 70 % | 4 |
| hard : adult12 | 84 % → 74 % | 48 % → 30 % | 2 |

**Chapter pacing:** a chapter is exactly `levelLen` = 60 s, inside the 45–90 s aim. A 10-minute run reaches chapter 11.

## Splashes per minute by chapter (does difficulty rise?)

Costly splashes per minute spent in chapter N (gate, pond, patch, night, gate+, pond+).

| diff : model | ch1 | ch2 | ch3 | ch4 | ch5 | ch6 |
|---|---|---|---|---|---|---|
| easy : kid4 (both) | 2.9 | 2.9 | 2.0 | 2.4–2.5 | 2.4 | 3.6–3.8 |
| normal : adult before | 0.73 | 1.06 | 1.01 | 1.10 | 0.95 | 1.21 |
| normal : adult after | 0.76 | 1.19 | 1.07 | 1.29 | 0.85 | 1.48 |
| normal : adult12 before | 1.56 | 1.86 | 1.65 | 1.77 | 1.65 | 2.47 |
| normal : adult12 after | 1.70 | 2.11 | 1.36 | 1.93 | 2.41 | 2.04 |
| hard : adult before | 0.91 | 1.54 | 1.55 | 1.48 | 1.44 | 1.64 |
| hard : adult after | 0.91 | 1.69 | 1.28 | 1.41 | 1.34 | 1.79 |

Chapter 1 (the gate, mostly beds) is the gentlest everywhere. Chapter 2 (the pond, small lily pads) is the first real step
up, and the second round of the book (ch 5–6, +8 % speed) is the hardest. In between, the rate follows the zone more than
the chapter number: the patch (ch 3, pots and aimed mushrooms) is a little easier than the pond. The patch raises the
per-chapter speed step from 3 % to 5 %, which nudges the later chapters up. A smooth ramp would need zone-specific
window tuning. That is left open, because the variety reads as intended ("each chapter feels different").

## Heart economy (hearts back per minute vs costly splashes per minute)

| diff : model | before | after |
|---|---|---|
| easy : kid4 | 2.62 vs 2.88 | 2.60 vs 2.83 (Easy unchanged on purpose) |
| normal : bot 0.5 | 0.69 vs 0.75 | 0.67 vs 0.82 |
| normal : adult | **0.96 vs 1.06** | **0.71 vs 1.11** |
| normal : adult12 | **1.51 vs 1.83** | **0.84 vs 1.81** |
| hard : adult | 1.07 vs 1.41 | 0.63 vs 1.35 |

Before the patch, a heart came back every 25 notes on Normal, and a good player collects about 2 notes/s. So hearts
returned almost as fast as they were lost, and a Normal run that survived the first two minutes usually ran forever.
That is why 98 % of adults reached chapter 3 and 77 % were still playing at 10 minutes.

On Easy the near-balance is deliberate: a 4-year-old should get long, happy runs. 18 % of kid runs still end within
10 minutes.

## Exploits

- **Spam-tapping (Normal/Hard):** clearly worse than timing. It survives 13–29 s, against 6+ minutes for the casual
  adult, because a tap the moment Plink lands overshoots most gaps.
- **Spam-tapping (Easy):** tapping every 0.3 s survives a median 297 s and reaches chapter 3 88 % of the time. That is
  worse than the 4-year-old model (600 s), but a mashing toddler still sees most of the book. I judge this acceptable
  for an Easy mode aimed at ages 4–6. It is listed as an open item, not a fix.
- **Idling:** loses fast: 22 s on Easy (5 hearts), 10 s on Normal, 7 s on Hard. Not an exploit.
- **Rescue boing chain:** none. In 6,664 real-play rescues (kid4 + adult12, all difficulties, before and after) the
  aimed boing **always** landed on a platform (0 misses, `tests/sim/rescue2.js`). The hurt blink (2.0 s Normal) never
  stacks into a free chain: the longest chain of free splashes without a landing is 1, and that one is the nap-pad
  splash at game over. You cannot boing forever.

## Unfair moments

The skill-1 bot made **0 splashes** in 20 × 10 min on each of Easy, Normal and Hard, before and after the patch.
Skill 0.85 made ≤ 0.04 splashes/min. The generator's promise holds: every gap can be cleared in every wind that can
blow, so no splash is unavoidable.

## Wind influence (costly splashes per minute while a gust blows, k > 0.05, vs calm)

| diff : model | calm | fwd (tailwind) | back | up | down |
|---|---|---|---|---|---|
| normal : adult before | 0.81 | **2.79** | 1.23 | **2.54** | 1.08 |
| normal : adult after | 0.91 | **2.95** | 1.16 | 1.90 | 0.93 |
| normal : adultW (always reads the wind), before | 0.66 | 1.78 | 0.30 | 1.24 | 1.04 |
| normal : adultN (never reads the wind), before | 0.81 | 2.82 | 1.19 | 3.57 | 1.64 |
| hard : adultN before | 1.19 | 4.66 | 2.53 | 5.32 | 2.80 |
| easy : kid4 before | 2.81 | 3.52 | 3.19 | 3.30 | 2.41 |
| normal : bot 0.3 before → after | 2.21 → 3.01 | 5.31 → 4.25 | 2.36 → 3.37 | 6.93 → 0.00* | 0.94 |

\* Few up-gust minutes in the short after-runs.

- **The wind matters, and reading the windsock pays off.** On Normal it halves gust splashes (up 3.6 → 1.2 per minute,
  fwd 2.8 → 1.8).
- **Up gusts were the harshest** for anyone not watching. The floaty overshoot was 3.1–4.5× the calm rate. The patch
  makes the lift gentler on Easy and Normal (0.20 → 0.15). Hard keeps 0.20.
- **Tailwinds stay 2–3× the calm rate**, even for wind-aware players, because the garden speeds up while Plink drifts
  forward. I tried a wider gust window on Normal (`winGust` 0.12 → 0.15) and a gentler push (`gustAccel` 70 → 55). With
  n = 100 neither moved the tailwind rate beyond noise, so both are left out. This is still open.
- **On Easy the wind barely matters** (within 1.3× of calm): good for kids.

## Proposed changes (applied to a copy and re-simulated; the after-tables above use them)

| file / key | old → new | why |
|---|---|---|
| `world.js` CONFIG `notesPerHeart` (= Normal) | 25 → **60** | Hearts came back as fast as they were lost, so Normal was effectively endless (adult 0.96 hearts back vs 1.06 splashes per minute). Now 0.71 vs 1.11: runs end, and the adult's 10-min survival drops from 77 % to 23 %. |
| `world.js` CONFIG `scrollSpeed` (= Normal) | 220 → **235** | Hop windows shrink a little in time. Together with the hearts change, the ±0.12 s adult reaches chapter 3 54 % of the time (was 86 %). |
| `world.js` CONFIG `zoneSpeedStep` | 0.03 → **0.05** | The chapter-to-chapter rise was almost flat. Now +5 % per chapter (Normal ch 4 = 270 px/s). |
| `world.js` CONFIG `gustLift` | 0.20 → **0.15** | The up gust was the harshest wind (3.6 splashes/min unread vs 0.8 calm). Hops are now ≈ 9 % longer and 18 % higher (were 12 % / 25 %). Update the comment to `×(1−0.15k) (floaty: hops ≈ 9 % longer, 18 % higher)`. |
| `world.js` DIFFICULTY.easy | add `zoneSpeedStep: 0.03` | Keeps Easy's speed ramp exactly as tested (Easy targets already met). |
| `world.js` DIFFICULTY.hard `notesPerHeart` | 40 → **80** | Same economy fix for Hard (adult 1.07 hearts back vs 1.41 splashes/min, now 0.63 vs 1.35). Hard stays clearly harder than Normal: adult12 reaches chapter 3 30 % vs 54 %. |
| `world.js` DIFFICULTY.hard | add `gustLift: 0.2` | Hard keeps the stronger up gust. |
| `tests/unit/run.js` line 330–331 | `(12 / 25 / 40)` / `['normal', 25], ['hard', 40]` → `(12 / 60 / 80)` / `['normal', 60], ['hard', 80]` | The test pins the old numbers. |
| `tests/unit/run.js` line 267 | `mk('normal', 4)` → `mk('normal', 4, { scrollSpeed: 220 })` | This test teleports Plink under the start bed 0.3 s into the run. That scenario was written for 220 px/s and misses at 235. In real play the rescue never misses (0 / 6,664), so the test is pinned to its speed, as the coyote and mushroom tests already are. |
| `docs/DESIGN.md` line 103 | "Easy 12, Normal 25, Hard 40" → "Easy 12, Normal 60, Hard 80" | Documentation. |
| `docs/MECHANICS.md` line 27 | Normal scroll 220 → 235, "+3 % per chapter" → "+5 % per chapter (Easy +3 %)" | Documentation. |
| `docs/MECHANICS.md` line 139 | "up gravity × (1 − 0.20·s·k) (25 % higher, 12 % longer hops)" → "× (1 − 0.15·s·k) (18 % higher, 9 % longer; Hard 0.20)" | Documentation. |

**Unit tests with the patch:** `tests/sim/out/patched/` holds a copy of `game/js` with the patch applied and a copy of
`tests/unit/run.js` with the two test edits. It gives **28/28 passed**. Without the line-267 pin, 27/28 pass.
`run.js --stats`, after the patch:
- Normal skill 1: 600 s, 0 splashes.
- Normal skill 0.3: median 92 s.
- Hard skill 0.3: median 64 s.

## Open items (not fixed by config)

1. **Tailwind** stays 2–3× the calm splash rate on Normal and Hard, even when the player reads the wind. It is fair (the
   bot never splashes), but it is the main source of adult deaths. If it should be softer, try lowering `gustScroll`
   0.1 → 0.07. That changes the generator's gap ranges, so it needs a generator re-check.
2. **Idle loses in 7–22 s**, faster than the 30–60 s goal. A distracted child on Easy loses 5 hearts in about 22 s.
   Raising Easy `hurtTime` 2.6 → 3.5 changed nothing: Plink walks off the rescue platform after the blink anyway. A
   rule change would be needed, for example the rescue boing landing on a bed, or Plink not walking off while nobody
   has tapped for a few seconds.
3. **Easy spam-tapping** (every 0.3 s) reaches chapter 3 88 % of the time. That is acceptable for little kids. If not,
   a rule like "a tap within 0.1 s of landing is ignored on Easy" would make it clearly worse.
4. **The ±0.08 s adult** still reaches chapter 3 89 % of the time. The 50 % target is met only for the ±0.12 s adult.
   Real casual timing is probably nearer ±0.1–0.15 s.

## Files

- `tests/sim/models.js`: human-like players. It also has `windows()`, which finds the hop moments that land on the next
  platform, by simulating with the scroll and the wind forecast.
- `tests/sim/playtest.js`: the runner (2 processes; `--patch`, `--only diff:model`, `--n`, `--cap`).
- `tests/sim/summ.js`: the tables.
- `tests/sim/patch.json`: the proposed overrides per difficulty.
- `tests/sim/rescue.js`, `tests/sim/rescue2.js`: the rescue-boing checks.
- Outputs (gitignored): `tests/sim/out/before.json`, `after.json`, `compare.txt`, the tuning runs `t_*.json` with
  their `patches/`, and the patched copy `patched/`.
