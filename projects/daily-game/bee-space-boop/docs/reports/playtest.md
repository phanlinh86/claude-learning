# High-speed playtest — Hum's Cupcake Moons (growth twist)

Date 2026-12-29 · playtester (report-only: `game/js` untouched) · sim `tests/sim/growplay.js` (new), on top of `tests/sim/harness.js`.
Full games from moon 1, 1/60 s frames, 600 s cap, N = 200 games per row (moon-1 table N = 600, locked-size table N = 120).
≈ 25 000 games in total. Reproduce from the project folder:

```
node tests/sim/growplay.js --only=main                                 # shipped CONFIG, every model × difficulty
node tests/sim/growplay.js --only=locked                               # "is bigger a punishment?"
node tests/sim/growplay.js --only=ablate                               # Big Buzz / twins / slow-down switched off
node tests/sim/growplay.js --only=moon1 --v=base,ramp3+keepGrowEasy+easyStreak4
node tests/sim/growplay.js --only=variants --v=base,ramp3+keepGrowEasy+easyStreak4
```

Models: `bot 0.2/0.5/0.8/1` (HCM.Bot); `kid3`, `kid4`, `kid6` (slow reactions, misread nappers near the gaze 65/55/22 %,
pauses, tap late on a ducking critter 45/35/20 %, hold the tap while Hum flies on 75/60/35 % of critters); `adult` (casual
parent); `homeOnly` (adult who taps only while Hum is at home); `kid4home` (4-year-old, same rule); exploits `spam10`
(taps every crater in turn 10/s), `spam4` (4/s toddler drum), `keyMash` (random keys 1–9 at 12/s), `emptyTap` (pre-taps
empty craters 6/s), `perfect` (instant, never wrong: the upper bound).

## 1. Verdict
- The rule set is sound: first point after 1.5–3.3 s for everyone, no exploit beats real play, and **growing bigger never
  costs misses** (§4). Big Buzz is the adults' reward; little kids hardly ever see it.
- Three problems: **(a) moons are too short for anyone but small kids** (adult moons 2+ take 24–38 s, aim 45–90 s);
  **(b) shrinking is harsh on Easy**: a napper tap takes a size *and* empties the meter, so a 4-year-old loses a size
  5 times per game and only 25 % ever see size 5; **(c) a 3-year-old clears moon 1 on Easy in only 78–81 %**.
- The three changes in §7 fix all three, and the re-sim shows no row where they hurt.

## 2. Shipped CONFIG — key numbers (`--only=main`)
| diff | player | game over | survival p10/p50 s | score p10/p50/p90 | 1st point s | moon 1 cleared | moon 1/2/3/4 p50 s | size 3 reached / s | size 5 reached / s | Big Buzz catches/game (pts) | napper taps / shrinks |
|---|---|---|---|---|---|---|---|---|---|---|---|
| easy | kid3 | 100 % | 60 / 116 | 130 / 390 / 960 | 3.3 | 81 % | 76 / 65 / – / – | 31 % / 80 | 2 % / 102 | 0.3 (3 %) | 6.4 / 2.1 |
| easy | kid4 | 100 % | 86 / 162 | 370 / 930 / 3080 | 2.9 | 99 % | 58 / 54 / 48 / 42 | 73 % / 66 | 25 % / 109 | 2.8 (9 %) | 8.0 / 5.0 |
| easy | kid4home | 100 % | 87 / 158 | 380 / 840 / 2830 | 2.9 | 98 % | 58 / 55 / 47 / 47 | 65 % / 62 | 20 % / 123 | 2.6 (9 %) | 8.1 / 4.9 |
| easy | kid6 | 13 % | 516 / 600 | 12110 / 14990 / 16890 | 2.4 | 100 % | 44 / 39 / 35 / 33 | 100 % / 34 | 100 % / 73 | 53 (19 %) | 15.3 / 15.0 |
| easy | adult | 0 % | 600 / 600 | 16040 / 17250 / 18510 | 2.3 | 100 % | 43 / 38 / 34 / 32 | 100 % / 32 | 100 % / 62 | 62 (21 %) | 4.3 / 4.3 |
| easy | bot 0.2 | 5 % | 600 / 600 | 14000 / 15700 / 17000 | 2.6 | 100 % | 46 / 38 / 35 / 33 | 100 % / 36 | 100 % / 69 | 60 (20 %) | 11.6 / 11.4 |
| normal | kid6 | 100 % | 51 / 101 | 260 / 820 / 3140 | 2.4 | 94 % | 40 / 38 / 35 / 31 | 56 % / 57 | 20 % / 108 | 2.7 (9 %) | 5.1 / 2.9 |
| normal | adult | 87 % | 111 / 344 | 1230 / 9020 / 18670 | 2.3 | 99 % | 39 / 35 / 31 / 28 | 97 % / 45 | 88 % / 89 | 36 (21 %) | 5.4 / 5.0 |
| normal | homeOnly | 97 % | 120 / 331 | 1480 / 8270 / 15900 | 2.3 | 99 % | 39 / 35 / 31 / 29 | 97 % / 46 | 89 % / 87 | 32 (22 %) | 4.2 / 3.9 |
| normal | bot 0.2 | 100 % | 41 / 101 | 150 / 800 / 3880 | 2.6 | 87 % | 43 / 40 / 35 / 32 | 55 % / 54 | 24 % / 107 | 3.8 (12 %) | 3.8 / 2.5 |
| normal | bot 0.5 | 46 % | 383 / 600 | 9420 / 16960 / 19710 | 2.3 | 100 % | 37 / 34 / 30 / 28 | 99 % / 45 | 97 % / 95 | 59 (19 %) | 11.5 / 11.0 |
| normal | bot 0.8 | 0 % | 600 / 600 | 20960 / 22240 / 23670 | 2.0 | 100 % | 34 / 29 / 26 / 25 | 100 % / 37 | 100 % / 70 | 87 (20 %) | 4.1 / 4.1 |
| normal | kid4 | 100 % | 17 / 26 | 30 / 80 / 180 | 2.9 | 3 % | – | 0 % | 0 % | 0 | 2.4 / 0.1 |
| hard | adult | 100 % | 57 / 150 | 410 / 2940 / 12320 | 2.3 | 96 % | 35 / 32 / 27 / 25 | 85 % / 42 | 61 % / 85 | 17 (20 %) | 4.1 / 3.5 |
| hard | bot 0.5 | 99 % | 85 / 206 | 680 / 4780 / 12480 | 2.3 | 99 % | 35 / 31 / 27 / 25 | 87 % / 41 | 68 % / 83 | 22 (19 %) | 6.6 / 5.9 |
| hard | bot 0.8 | 0 % | 600 / 600 | 23530 / 24900 / 26450 | 2.0 | 100 % | 31 / 27 / 23 / 22 | 100 % / 34 | 100 % / 65 | 100 (21 %) | 6.0 / 5.9 |
| hard | kid6 | 100 % | 26 / 51 | 110 / 340 / 1060 | 2.4 | 71 % | 36 / 33 / 29 / 26 | 25 % / 47 | 2 % / 78 | 0.5 (4 %) | 3.4 / 1.1 |

The full table (all 15 models × 3 difficulties, plus miss % per size, twins, empty taps, naps) is printed by `--only=main`.

**Moon pacing.** Small kids on Easy are on target (kid4 58 s, kid3 76 s). Everyone who can read the game is not: moon 1
takes 34–46 s and later moons get *shorter* (adults 28–38 s, bots 21–33 s), because the pace speeds up and from size 3
a single tap catches 2–3 cupcakes. Across all moons the p50 is 24–31 s for adults and bots.

**Age fit.** Easy suits ages 3–4. A 6-year-old on Easy never loses (13 % game over in 10 min, 17 moons): send 6+ to Normal,
where kid6 clears moon 1 in 94 %, dies around 100 s and sees size 3 in 56 % of games. Hard is for adults only (kid6 71 % moon 1).

**Growth timing** (as MECHANICS §7 says): size 3 at moon ≈ 0.7–1.2, size 5 at ≈ 1.5 (Easy) / 2.1–2.7 (Normal/Hard) for
capable players. For kids: kid4 size 3 in 73 % (66 s), size 5 in 25 %; kid3 size 3 in 31 %, size 5 in 2 %.

## 3. How much Big Buzz and the twins matter (`--only=ablate`, N = 150)
- **The twins are the Big Buzz.** With `TWIN_P` = 0 the catches fall from 36–100 to 0.1–2.6 per game, the same as
  switching Big Buzz off. 95–100 % of twins are caught, almost always by the buzz.
- For capable players Big Buzz is about **20 % of all points** and makes moons about 20 % shorter (normal adult, all-moon
  p50 35 → 29 s). The multiplier (size) gives **≈ 72–75 % of all points** for anyone who grows.
- For little kids it hardly exists: kid3 0.3 catches per game, kid4 2.8 (3–9 % of points). They rarely stay at size ≥ 3:
  kid3 spends 7 % of play time there, kid4 28 %.
- Side effect: twins speed up moons, so mid-skill players reach the faster loops sooner (bot 0.5 Normal game over
  34 % → 46–71 % with twins on). Longer moons (§7a) remove that.

## 4. Is growing bigger ever a punishment? No (`--only=locked`, size fixed for the whole game, N = 120)
| diff | player | size 1 | size 3 | size 5 | size 5, `SIZE_SLOW` 0 | size 5, `SIZE_SLOW` 0.12 |
|---|---|---|---|---|---|---|
| easy | kid4 | 14.9 /min, miss 18 % | 18.4 /min, miss 13 % | 21.0 /min, miss 10 % | 19.9 /min, miss 15 % | 21.3 /min, miss 9 % |
| easy | kid4home | 14.8 /min, miss 18 % | 18.2 /min, miss 14 % | 20.7 /min, miss 11 % | 19.7 /min, miss 16 % | 21.5 /min, miss 9 % |
| easy | homeOnly | 21.6 /min, miss 5 % | 25.4 /min, miss 4 % | 28.2 /min, miss 4 % | 28.2 /min, miss 4 % | 28.3 /min, miss 3 % |
| normal | homeOnly | 23.4 /min, miss 6 % | 27.0 /min, miss 6 % | 30.5 /min, miss 5 % | 30.6 /min, miss 6 % | 30.4 /min, miss 6 % |
| normal | adult | 23.8 /min, miss 6 % | 27.4 /min, miss 5 % | 31.7 /min, miss 5 % | 31.0 /min, miss 5 % | 31.9 /min, miss 4 % |

(/min = cupcakes caught per minute; miss = share of cupcake holders that ducked un-booped.)
- A player who waits for Hum to come home (the worst case for slow flights) misses **no more** at size 5 than at size 1:
  cupcake holders stay up × `slowOf(size)`, which more than pays for the slower flight. For a 4-year-old misses even fall
  18 % → 10 %. `SIZE_SLOW` 0 would make kids miss *more* (15 % vs 10 %); the ablation agrees (kid6 Normal survival
  134 → 97 s without the slow-down). **Keep `SIZE_SLOW` 0.07.**
- In real games, big = good as well: miss % at size 1 / 3 / 5 for kid4 Easy is 18 / 13 / 12, for the Normal adult 5 / 4 / 5.

## 5. Exploits — none pay
| diff | model | score p50 | moon 1 cleared | survival p50 | naps/game | note |
|---|---|---|---|---|---|---|
| easy | spam10 | 210 | 48 % | 92 s | 49 | 149 empty taps → asleep ≈ 74 s of 92 s; kid4 scores 4× more |
| easy | spam4 | 300 | 71 % | 100 s | 44 | a drumming toddler still gets some fun on Easy (kind, not a hole) |
| easy | keyMash | 240 | 54 % | 97 s | 51 | same as spam |
| easy | emptyTap | 0 | 0 % | ∞ | 300 | pre-tapping empty craters only buys naps; never catches a pop early |
| normal / hard | spam10, keyMash | 30–40 | 0 % | 13–17 s | 7–9 | dead in under 20 s (misses cost hearts) |
| all | perfect | 21 400 / 26 200 / 29 200 | 100 % | ∞ | 0 | upper bound; a bot at 0.8 gets 85–92 % of it |

`MASH_N` 3 / 1 s plus the 1.5 s nap already make spam much worse than real play; no change needed. Taps outside a
crater answer `'none'` and cost nothing (fine). Late taps on a ducking critter (kids: 15–18 per game) cost nothing and
almost never trigger a nap (0.0 per game): good, a slow child is not punished for being slow.

## 6. Shrinking for little kids
A napper boop costs a heart, a size **and the whole growth meter** (`grow = 0`). On Easy kid4 taps 8 nappers per game →
5 shrinks (2.7 of them from size ≥ 3). The heart and the size already tell the child "oops"; also emptying the meter is
the part that keeps kids small: kid4 reaches size 5 in 25 %, kid3 in 2 %, so most little players never see the
"big buzzy bee" the game promises. Options simulated (Easy only):

| Easy rule after a napper boop | kid3 size 3 / 5 | kid4 size 3 / 5 | kid4 shrinks/game |
|---|---|---|---|
| shipped: −1 size, meter → 0 | 31 % / 2 % | 73 % / 25 % | 5.0 |
| **−1 size, keep the meter** (`keepGrowEasy`) | 51 % / 6 % | 90 % / 47 % | 6.9 |
| −1 size, keep half the meter (all diffs) | 40 % / 6 % | 90 % / 42 % | 6.3 |
| keep the size, meter → 0 (`noSizeEasy`) | 68 % / 32 % | 92 % / 76 % | 0 |

"Keep the size" removes the visible consequence (no shrink at all), so it would blunt the one lesson of the game; keeping
the meter still shows the shrink but lets her grow back quickly. Recommended: keep the meter on Easy.

## 7. Recommended changes (re-simulated on patched copies inside `tests/sim/`, game/js untouched)
| # | key | old → new | how it was simulated |
|---|---|---|---|
| a | `LEVEL_GOAL_STEP` (new), `LEVEL_GOAL_MAX` (new) | — → **3**, — → **30**: moon goal = min(30, `LEVEL_GOAL` 15 + 3·level) → 15, 18, 21, 24, 27, 30… | `protoGoal`: wraps `_enterLevel` and sets `levelGoal` (variant `ramp3`) |
| b | `DIFFICULTY.easy.shrinkKeepsGrow` (new) | — → **true** (Easy: a napper boop costs a size but keeps `pip.grow`; other difficulties unchanged) | `protoShrink`: replaces `_shrink` (variant `keepGrowEasy`) |
| c | `DIFFICULTY.easy.maxStreak` | **3 → 4** | CONFIG patch (variant `easyStreak4`) |

Moon 1 keeps its goal of 15 on every difficulty (a quick first win). Alternatives tried and rejected: a per-difficulty
moon-1 goal (Normal 18 / Hard 20: Normal kid6 moon 1 98 → 88 %), step 2 (adult all-moon p50 only 43–48 s), step 4
(no gain over 3), Easy `fireflyP` 0.8 (kid3 moon 1 +4 pts only), Easy heart every 8 (+3 pts only), `MASH_N` 2 / `MASH_NAP` 2.5
(spam already loses).

### Before → after (bundle a+b+c, same seeds, N = 200; moon 1 on Easy: N = 600)
| diff | player | moon 1 cleared | all-moon p50 s | moons p50 | survival p50 s | game over | size 3 reached | size 5 reached | Big Buzz /game | score p50 |
|---|---|---|---|---|---|---|---|---|---|---|
| easy | kid3 (moon-1 run, N 600) | **78 → 90 %** | 74 → 72 (moon 1) | | | | 11 → 36 % (in moon 1) | | | |
| easy | kid3 | 81 → **94 %** | 73 → 72 | 1 → 1 | 116 → **139** | 100 → 100 % | 31 → **64 %** | 2 → 24 % | 0.3 → 4.0 | 390 → 660 |
| easy | kid4 | 99 → 100 % | 54 → 57 | 2 → 3 | 162 → **199** | 100 → 100 % | 73 → **91 %** | 25 → **65 %** | 2.8 → 14 | 930 → 2880 |
| easy | kid4home | 98 → 99 % | 54 → 57 | 2 → 3 | 158 → 208 | 100 → 100 % | 65 → 94 % | 20 → 70 % | 2.6 → 14 | 840 → 3100 |
| easy | kid6 | 100 → 100 % | 32 → **54** | 17 → 10 | 600 → 600 | 13 → 4 % | 100 → 100 % | 100 → 100 % | 53 → 72 | 14990 → 17360 |
| easy | adult | 100 → 100 % | 31 → **53** | 18 → 11 | 600 → 600 | 0 → 0 % | 100 → 100 % | 100 → 100 % | 62 → 74 | 17250 → 18020 |
| easy | spam10 | 48 → 64 % | 81 → 81 | 0 → 1 | 92 → 110 | 100 → 100 % | 10 → 39 % | 0 → 3 % | 0 → 0.9 | 210 → 360 |
| normal | kid6 | 94 → 94 % | 38 → 43 | 2 → 2 | 101 → 99 | 100 → 100 % | 56 → 55 % | 20 → 18 % | 2.7 → 2.8 | 820 → 780 |
| normal | adult | 99 → 99 % | 29 → **48** | 10 → 6 | 344 → 345 | 87 → 75 % | 97 → 95 % | 88 → 86 % | 36 → 40 | 9020 → 9280 |
| normal | homeOnly | 99 → 99 % | 30 → **49** | 10 → 7 | 331 → 364 | 97 → 79 % | 97 → 96 % | 89 → 92 % | 32 → 41 | 8270 → 9820 |
| normal | bot 0.5 | 100 → 100 % | 27 → **50** | 20 → 12 | 600 → 600 | 46 → 14 % | 99 → 99 % | 97 → 99 % | 59 → 68 | 16960 → 17460 |
| normal | bot 0.8 | 100 → 100 % | 24 → **46** | 23 → 13 | 600 → 600 | 0 → 0 % | 100 → 100 % | 100 → 100 % | 87 → 88 | 22240 → 21440 |
| normal | spam10 | 0 → 0 % | – | 0 → 0 | 17 → 17 | 100 → 100 % | 0 → 0 % | 0 → 0 % | 0 → 0 | 40 → 40 |
| hard | adult | 96 → 96 % | 27 → 40 | 4 → 3 | 150 → 159 | 100 → 99 % | 85 → 86 % | 61 → 67 % | 17 → 19 | 2940 → 2870 |
| hard | bot 0.8 | 100 → 100 % | 21 → 41 | 26 → 14 | 600 → 600 | 0 → 0 % | 100 → 100 % | 100 → 100 % | 100 → 103 | 24900 → 24240 |
| hard | spam10 | 0 → 0 % | – | 0 → 0 | 13 → 13 | 100 → 100 % | 0 → 0 % | 0 → 0 % | 0 → 0 | 30 → 30 |

- **(a)** brings moons 2+ into the 45–90 s window for every capable player on Easy/Normal (Hard 40–41 s, close; Hard is
  for adults, step 4 on Hard only would reach ≈ 45 s if wanted). Moon 1 is unchanged everywhere, kid moons stay 57–72 s.
  Side effect: mid-skill players reach the fast loops later, so Normal is a bit gentler late in a run (bot 0.5 game over
  46 → 14 %, adult 87 → 75 %; survival p50 unchanged). Hard is unchanged.
- **(b)** is the shrink fix: kid4 sees size 5 in 65 % of games instead of 25 %; Normal/Hard untouched.
- **(c)** helps the 3-year-old most (moon 1 78–81 → 90–94 %, survival +23 s), with fewer forced nappers in a row.
  Spam on Easy also clears moon 1 more often (48 → 64 %) but still scores 2–8× less than any real child. That is fine
  for a toddler mode.
- Nothing got worse for any real player: no clear rate drops, no survival p50 drops beyond noise (Normal kid6 101 → 99 s),
  time to first point unchanged (1.5–3.3 s).

### Implementation notes for the mechanics engineer
- (a) In `_enterLevel`: `this.levelGoal = M.min(CONFIG.LEVEL_GOAL_MAX, CONFIG.LEVEL_GOAL + CONFIG.LEVEL_GOAL_STEP * this.level);`
  The HUD honey-pot ring must read `getState().levelGoal` (not a constant 15). Update the unit tests that assume 15 on later
  moons and MECHANICS §4.
- (b) In `_shrink`: `if (!this.preset.shrinkKeepsGrow) z.grow = 0;` (the size still drops, `shrink` is still emitted).
- (c) CONFIG only.
- Then re-run `node tests/sim/moons.js` and `node tests/unit/run.js`.

## 8. Notes (no change proposed)
- Easy has no end for a capable player (adult, kid6, any bot: 0–13 % game over in 10 min). That is fine for 3–4-year-olds;
  for 6+ pick Normal by default (the age → difficulty mapping, if the menu has one).
- The first point comes 1.5–3.3 s after the start (first pop at 1.5 s, always a cupcake): good.
- Size 5 comes early for capable players (moon ≈ 1.5 on Easy). With (a) it falls in moon 2 (same cupcake count, longer moons).
