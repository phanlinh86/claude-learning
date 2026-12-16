# Mango's Firefly Match — high-speed playtest report

Date: 2026-12-16. Harness: `tests/sim/run.js` + `tests/sim/playtest.js` (rewritten for this game; the old versions came from the dragon fork and read `shield/eggs/sora`). Nothing in `game/` was changed. Every number below comes from those scripts. Values are overridden through `new MFM.World({ diffConfig, config })`.

```
node tests/sim/playtest.js checks                                  # exploit + robustness checks (≈ 3 min)
node tests/sim/playtest.js sets baseline,noff --runs 200 --diffs easy
node tests/sim/run.js --set proposed --diffs normal,hard --runs 200   # the recommendation below
node tests/sim/playtest.js cmp tests/sim/out/A.json tests/sim/out/B.json "title"
```

**Volume.** I simulated about 26,000 games (200 per model × difficulty × value set). Each game runs up to 8 seasons, so 2 full years, until game over. That adds up to roughly 2,600 hours of game time. To go faster, the world sub-step was 1/60 s instead of 1/120 s. I checked this against exact mode: clear rates, seconds per season and night share match within 1 % (`checks`, item 4).

## 1. Player models

| model | per tap | memory | quirks |
|---|---|---|---|
| Bot 0.2 / 0.5 / 0.8 / 1.0 | 1.2 / 0.8 / 0.5 / 0.25 s | `MFM.Bot` | sees glimpses |
| **4-year-old** | **2.0–2.5 s** | learns 40 % of sightings, mean life 25 s, takes in ≤ 2 cards of the peek | **12 % taps an already-seen wrong card** ("I know that one!"), 15 % distracted, 12 % picks a neighbouring card, notices a glimpse with p ≈ 0.48 |
| 4-year-old (struggling) | 2.0–2.8 s | 25 %, 12 s, 1 peek card | 20 % already-seen wrong card, 25 % distracted: plays close to random (lower bound) |
| 6-year-old | 1.2–2.0 s | 55 %, 30 s, 3 peek cards | 6 % already-seen wrong card, 10 % distracted |
| casual adult | 0.8–1.4 s | 75 %, 60 s, 4 peek cards | 2 % slips |
| spam-tapper | 30 taps/s | none | "any card": random ids, including −1, out-of-range, face-up and gone cards, and taps outside `playing`. "Face-down": only cards that can be tapped |

Seasons: Sp = Blossom 4×3, Su = Monsoon 4×4, Au = Falling Leaves 5×4, Wi = Misty 6×4. Y2 = the second year (faster clocks).

How to read the tables:
- **clear** = P(clear the season | reached it).
- **sunset / night** = share of the seasons played that fired the `sunset` / `night` event.
- **glimpse-assisted** = matches where one card's apple was first revealed by a firefly, not by a flip.

## 2. Baseline (shipped values), 200 games per row

### Easy
| model | clear Sp / Su / Au / Wi | Y2 Sp / Wi | s per season | 1st match Sp | sunset % | night % | glimpses / season | moon share of matches | score p10 / p50 / p90 |
|---|---|---|---|---|---|---|---|---|---|
| **4-year-old** | **100 / 100 / 100 / 98 %** | 98 / 98 % | 83 / 133 / 185 / 247 | 20.9 s | 39 / 47 / 62 / 77 % | 20 / 31 / 36 / 54 % | 1.4 / 3.7 / 5.7 / 11.4 | 11 / 18 / 19 / 26 % | 1721 / 2033 / 2358 |
| 4-year-old (struggling) | 54 / 44 / 21 / 10 % | – | 112 / 179 / 239 / 296 | 39.7 s | 91 / 96 / 100 / 100 % | 83 / 93 / 98 / 100 % | 10.7 / 20.3 / 30.0 / 38.7 | 46–56 % | 15 / 136 / 404 |
| 6-year-old | 100 % all | 100 / 100 % | 41 / 63 / 89 / 112 | 9.1 s | 0 % | 0 % | 0 | 0 % | 3715 / 4148 / 4585 |
| casual adult | 100 % all | 100 / 100 % | 21 / 31 / 41 / 53 | 4.0 s | 0 % | 0 % | 0 | 0 % | 6353 / 6670 / 7068 |
| Bot 0.2 … 1.0 | 100 % all | 100 % | 31…4 / 82…7 | 6.0…0.8 s | 0 % | 0 % | 0 | 0 % | 4703 … 10910 |
| spam (any card) | 97 / 91 / 88 / 70 % | 94 / 51 % | 38 / 73 / 108 / 148 | 12.2 s | 24 / 51 / 62 / 74 % | 17 / 40 / 46 / 68 % | 0.4–10 | 9–34 % | 221 / **974** / 1630 |
| spam (face-down) | 97 / 90 / 86 / 75 % | 95 / 69 % | 36 / 66 / 99 / 139 | 13.1 s | 26–76 % | 18–65 % | 0.4–7.6 | 10–29 % | 218 / **938** / 1658 |

### Normal
| model | clear Sp / Su / Au / Wi | Y2 Sp / Wi | s per season | 1st match Sp | sunset % | night % | glimpses / season | moon share | score p10 / p50 / p90 |
|---|---|---|---|---|---|---|---|---|---|
| **6-year-old** | **97 / 92 / 85 / 87 %** | 80 / **34 %** | 40 / 59 / 83 / 103 | 9.2 s | 49 / 69 / 90 / 97 % | 36 / 54 / 81 / 86 % | 0.4 / 1.2 / 2.8 / 4.5 | 16 / 22 / 36 / 41 % | 256 / 889 / 1312 |
| Bot 0.2 | 99 / 99 / 96 / 98 % | 95 / 74 % | 29 / 43 / 60 / 78 | 5.7 s | 19 / 34 / 49 / 63 % | 10 / 20 / 35 / 49 % | 0.1–1.2 | 5–18 % | 964 / 1509 / 1810 |
| casual adult | 100 % all | 100 / 100 % | 20 / 29 / 40 / 50 | 3.7 s | **0 %** (max sun01 0.19–0.28) | **0 %** | 0 | 0 % | 2308 / 2494 / 2730 |
| Bot 0.5 / 0.8 / 1.0 | 100 % all | 100 % | 13–30 / 7–14 / 4–7 | | 0 % | 0 % | 0 | 0 % | 3544 / 4752 / 4890 |
| 4-year-old | 30 / 7 / 0 % | – | 58 / 84 | 19.3 s | 99–100 % | 96–100 % | 3–7 | 47–69 % | 15 / 40 / 158 |
| spam (any / face-down) | 58 / 22 / 8 / 0 % · 54 / 21 / 5 / 0 % | – | 17–30 | 6–7 s | 77–100 % | 70–100 % | ≤ 2 | 27–52 % | **112 / 111** (p50) |

### Hard
| model | clear Sp / Su / Au / Wi | Y2 Sp | s per season | sunset % | night % | score p50 |
|---|---|---|---|---|---|---|
| casual adult | 83 / 58 / 34 / 28 % | 44 % | 19 / 27 / 35 / 43 | 78 / 98 / 100 / 100 % | 59 / 86 / 97 / 97 % | 238 |
| Bot 0.5 | 100 / 100 / 95 / 98 % | 96 % | 13 / 18 / 24 / 29 | 14–37 % | 7–22 % | 1440 |
| Bot 0.8 / 1.0 | 100 % | 100 % | 7–14 / 4–7 | 0 % | 0 % | 2237 / 2300 |
| Bot 0.2 | 30 / 8 / 0 % | – | 20 / 28 | 94–100 % | 87–100 % | 40 |
| 6-year-old / 4-year-old | 6 / 9 / 0 % · 0 % | – | | 100 % | 100 % | 25 / 10 |
| spam | 4–5 / 0 % | – | 5–7 | 98 % | 96–98 % | 10 |

## 3. Robustness, exploits and stuck states (`node tests/sim/playtest.js checks`, all PASS)

- **Exceptions, invariant breaks, stuck phases: 0** in every game of every set above (≈ 26,000 games). The invariants were checked on every frame:
  - at most 2 cards face up;
  - `_open` ≤ 2, and never `_open` and `_wrong` at the same time;
  - `pairsLeft` = live cards / 2;
  - `timeLeft` ≤ `timeLimit`;
  - no NaN in the score, sky, Mango or fireflies;
  - fireflies (not leaving) ≤ `fireflyMax`; no firefly or flyer leak;
  - `glimpse` ∈ [0, 1];
  - no phase other than playing/over lasts more than 30 s;
  - every game ends.
- **Rapid and invalid input stress: 3.5 M inputs.** Taps at 360/s, NaN and out-of-range ids, off-board `tapAt`, cursor moves, `tapCursor`, random `gotoLevel` mid-play and 3 s tab-outs, over 40 four-minute sessions on all difficulties. No exception and no broken invariant.
- **missLock works.** I spammed the 3rd card every 1/120 s after a wrong pair. The first accepted tap came at 1.225 / 0.825 / 0.667 s, which is exactly flip 0.22 s + missLock (1.0 / 0.6 / 0.45 s). So mashing cannot skip a miss. The spam-tapper had 833 taps accepted and 14,340 refused per Easy game.
- **Multi-year loops.** A perfect bot played 20 seasons (5 years) on every difficulty: 0 errors. The clocks settle at `loopMin`:
  - Easy spring 145 → 109 s
  - Normal 70 → 42 s
  - Hard 22 → 13 s
- **Spam cannot beat a careful player.** Score p50:
  - Easy: spam 974 / 938 vs casual adult 6670, 6-year-old 4148, 4-year-old 2033.
  - Normal: 112 vs 2494.
  - Hard: 10 vs 238.

  The accuracy-scaled clear bonus and the costly misses do their job. Spam still clears Easy Spring 97 % of the time, which is fine for a kids' game. A mashing toddler gets through but scores 2–7× less than any memory player. Spam does beat the *struggling* 4-year-old (938 vs 136). That is expected: near-random play at 2.4 s per tap is slower than random play at 30 taps/s.

## 4. Answers to the three design questions

### (1) Is Easy level 1 comfortably winnable for the 4-year-old? **Yes. 100 % (200/200).**
- Year 1: 100 / 100 / 100 / 98 %. Year 2 Spring / Winter: 98 / 98 %.
- Spring takes 83 s on average (p90 111 s). The child finishes with 58 % of the clock left on average and reaches a max sun01 of 0.48.
- The twist still shows up for this child: sunset in 39–77 % of seasons and night in 20–54 %, rising through the year. Glimpses are 1.4 → 11 per season.
- The struggling (almost random) 4-year-old clears Spring only 54 % of the time. Every Easy lever I tried (§5.3) either barely helps this child or mostly helps the spam-tapper and hides the twist from the normal 4-year-old. **Recommendation: no Easy change.** A child who plays at random needs a different mode, such as a 3×2 board or no clock. That would be a code and design change, not a value change.
- Observations that are not bugs:
  - The first match takes 21 s on Easy Spring (40 s for the struggling child).
  - A 4-year-old's Winter takes about 4 minutes (p90 5 min), which is long for that age.
  - Perfect seasons are about 0 % for 4-year-olds, because a costly miss is almost certain. So the +50 perfect bonus is an adult-only reward.

### (2) Does a normal-ish player on Normal see the twist without frustration? **Mostly yes for a child; never for an adult. Year 2 is too harsh.**
- The **6-year-old** is the player who matches the "45–90 s per season" target: 40 / 59 / 83 / 103 s.
  - Sunset: 49 / 69 / 90 / 97 % of seasons. Night: 36 / 54 / 81 / 86 %. So the twist arrives in most seasons from Summer on.
  - The cost: Autumn and Winter clear only 85 / 87 %.
  - **Year 2 Winter clears only 34 %.** `loopMul 0.75` cuts the clocks by 25 % in one step.
  - Only 21 % of games reach Y2 Winter.
- The **casual adult** finishes seasons in 20–50 s and never gets past sun01 ≈ 0.28. On Normal they **never** see sunset or night (0 % of 800 seasons). No single Normal clock can show adults the night without failing 6-year-olds, because adults play 2× faster. For an adult the twist lives on **Hard**: sunset 78–100 %, night 59–97 %. But Hard clears only 83 / 58 / 34 / 28 % for a casual adult, which is frustrating. Optional fix H1 below.

### (3) Are firefly glimpses helpful but not trivialising? **Yes.**
I compared each case with fireflies switched off (`config.fireflyMax = 0`), 200 games each:

| model / diff | clear Sp / Su / Au / Wi, fireflies OFF → ON | Y2 Wi | score p50 |
|---|---|---|---|
| 4-year-old / easy | 98 / 94 / 93 / 94 → **100 / 100 / 100 / 98 %** | 82 → **98 %** | 1816 → 2033 |
| 4-year-old (struggling) / easy | 42 / 20 / 24 / 0 → **54 / 44 / 21 / 10 %** | – | 40 → 136 |
| 6-year-old / normal | 96 / 91 / 77 / 76 → **97 / 92 / 85 / 87 %** | 29 → **34 %** | 718 → 889 |
| 6-year-old / normal, P1 values | 93 / 89 / 81 / 86 → **95 / 91 / 88 / 91 %** | 56 → **73 %** | 821 → 940 |
| Bot 0.2 / normal | 99 / 98 / 94 / 95 → 99 / 99 / 96 / 98 % | 73 → 74 % | 1440 → 1509 |
| casual adult, bots ≥ 0.5, spam | identical (they rarely or never reach night, or have already seen every card) | | |

- Glimpses add 2–11 points of clear rate exactly where the player is struggling: late seasons, slow children.
- They do **not** trivialise the game. The struggling child still fails most seasons. Fast players never see them. Spam gains nothing.
- Glimpses do **not** cause extra costly misses, even though a glimpse marks a card `seen`. The 4-year-old makes 9.5 costly misses per Spring with fireflies and 9.8 without.
- Only 0.1–1 match per season is directly "glimpse-assisted" (first learned from a firefly). The rest of the gain is indirect: a glimpse refreshes a memory the child already had.
- On Hard, fireflies are almost irrelevant (≤ 0.9 glimpses per season). The night comes late, the clock is short and `fireflyEvery` is 6 s. That is acceptable, since Hard is for adults.
- `fireflyEvery 2.0 / glimpseHold 2.2` on Easy (E3) and `fireflyEvery 3` on Normal (N2) changed nothing measurable. Keep 2.5 / 4.

## 5. Recommended changes and before/after proof (200 games per row)

### 5.1 Normal: **P1** (recommended)
```js
normal: { time: [65, 90, 125, 155], matchBonus: 1.5, missDelay: 0.8, missTime: 2, peek: 1.8, peekPerPair: 0.15, missLock: 0.6,
          loopMul: 0.85, loopMin: 0.7, fireflyEvery: 4, glimpseHold: 1.4 }
// changed: time [70,95,120,145] → [65,90,125,155]; loopMul 0.75 → 0.85; loopMin 0.6 → 0.7
```
| model (normal) | clear Sp / Su / Au / Wi | Y2 Sp / Su / Au / Wi | sunset % Sp / Su / Au / Wi | night % Sp / Su / Au / Wi | s per season | score p50 |
|---|---|---|---|---|---|---|
| 6-year-old, before | 97 / 92 / 85 / 87 % | 80 / 70 / 55 / **34 %** | 49 / 69 / 90 / 97 | 36 / 54 / 81 / 86 | 40 / 59 / 83 / 103 | 889 |
| 6-year-old, **P1** | 95 / 91 / **88 / 91 %** | 83 / 78 / 77 / **73 %** | **57 / 78** / 87 / 96 | **42 / 62** / 75 / 83 | 40 / 59 / 83 / 106 | 940 |
| Bot 0.2, before → P1 | 99 / 99 / 96 / 98 → 97 / 100 / 97 / 97 % | Y2 Wi 74 → **96 %** | avg 41 → 41 % | avg 28 → 28 % | same | 1509 → 1623 |
| casual adult, before → P1 | 100 % → 100 % | 100 % | 0 → 0 % | 0 → 0 % | same | 2494 → 2645 |
| spam (face-down), before → P1 | 54 / 21 / 5 / 0 → 51 / 19 / 5 / 0 % | – | | | | 111 → 93 |

What P1 does:
- The clock moves from Spring (which was too loose to show the night) to Autumn and Winter (which were where the 6-year-old failed).
- The gentler year loop keeps Year 2 playable: Y2 Winter 34 % → 73 %, and 21 % → 35 % of games reach it.
- Spring sunset goes 49 → 57 %. Spring clear stays at 95 %, within noise of 97 %.
- Spam gets no better.

P2 (`[60,85,115,140]`, `matchBonus 2.5`, same loop) was slightly worse: Wi 87 %, Y2 Wi 62 %. N1/N4 (Spring 50–55 s) pushed the 6-year-old's Spring clear rate down to 75–87 %.

### 5.2 Hard: **H1** (optional; makes Hard a fair "adult mode" where the twist always shows)
```js
hard: { time: [26, 34, 44, 54], ... }   // was [22, 28, 35, 42]; everything else unchanged
```
| model (hard) | clear Sp / Su / Au / Wi | Y2 Sp | sunset % (avg Y1) | night % (avg Y1) | score p50 |
|---|---|---|---|---|---|
| casual adult, before → **H1** | 83 / 58 / 34 / 28 → **91 / 79 / 72 / 60 %** | 44 → **84 %** | 94 → 84 % | 85 → 73 % | 238 → 476 |
| Bot 0.5 | 100 / 100 / 95 / 98 → 100 / 100 / 99 / 100 % | 96 → 99 % | 27 → 14 % | 16 → 6 % | 1440 → 1655 |
| Bot 0.2 | 30 / 8 / 0 → 44 / 24 / 10 / 0 % | – | | | 40 → 50 |
| 6-year-old / spam | 6 / 9 / 0 → 11 / 5 / 0 % · 5 → 9 % | – | | | unchanged |

Hard stays hard: a casual adult still loses about 1 game in 2 by Winter, and children and spam still fail Spring. The casual adult still sees night in 73 % of seasons.

### 5.3 Easy: **no change**. Candidates tested and rejected
| set | change | 4-year-old clear Sp…Wi / night % | struggling Sp / Su / Au / Wi | spam (face-down) Wi / score p50 | verdict |
|---|---|---|---|---|---|
| baseline | – | 100 / 100 / 100 / 98 % / 35 % | 54 / 44 / 21 / 10 % | 75 % / 938 | **keep** |
| E1 | missTime 0.75 | 100 / 100 / 99 / 100 % / 25 % | 65 / 53 / 32 / 27 % | **94 %** / **1597** | helps spam most; less twist |
| E2 | time [175,255,335,415] | 100 % / 25 % | 69 / 56 / 38 / 24 % | 83 % / 1399 | less twist; struggling child still < 70 % |
| E3 | fireflyEvery 2.0, glimpseHold 2.2 | 98–100 % / 35 % | 55 / 47 / 24 / 8 % | 75 % / 938 | no effect |
| E4 | matchBonus 8 | 100 % / 29 % | 59 / 44 / 35 / 17 % | 77 % / 1062 | small effect |
| E5 | missTime 0.75 + matchBonus 8 | 100 % / 19 % | 68 / 56 / 51 / 32 % | **96 %** / **1655** | spam ≈ struggling child; twist mostly gone |

### 5.4 No CONFIG changes
`fireflyHelpful`, `nightMax`, `duskStart`, `moonBonus`, `missLock` and `fireflyMax` all behave as intended. Moonlight bonus share of matches:
- 4-year-old on Easy: 11–26 %
- 6-year-old on Normal: 16–41 %
- casual adult on Hard: 22–43 %

This is a real but not dominant reward.

## 6. Summary of the exact edits (for the mechanics owner; `game/js/world.js` DIFFICULTY and `docs/MECHANICS.md` §7)
```diff
-    normal: { time: [70, 95, 120, 145],   ..., loopMul: 0.75, loopMin: 0.6,  ... },
+    normal: { time: [65, 90, 125, 155],   ..., loopMul: 0.85, loopMin: 0.7,  ... },
-    hard:   { time: [22, 28, 35, 42],     ... },            // optional
+    hard:   { time: [26, 34, 44, 54],     ... },
```
Easy and CONFIG stay unchanged. To reproduce: `node tests/sim/run.js --set proposed --runs 200`. The `proposed` set in `run.js` holds exactly these values.
