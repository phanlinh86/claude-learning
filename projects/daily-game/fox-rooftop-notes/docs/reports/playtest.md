# Juni's Rooftop Serenade — high-speed playtest report

Playtester (report only), 2026-12-30. `game/` was not modified. Every number below comes from the headless
simulators in `tests/sim/` running the real `game/js/{rng,world,bot}.js` in a VM.

## How it was run
| run | command | rounds | sim time |
|---|---|---|---|
| full audit, shipped | `node tests/sim/audit.js --n 50 --nx 20 --out tests/sim/out/audit-shipped.json` | 2 760 | 101 h |
| cocoa on/off study | `node tests/sim/run.js --n 40 --nx 10 --out tests/sim/out/run` | 1 320 | 50 h |
| Spring on Easy, kids (with/without Hoot) | `SET=kid node tests/sim/playtest.js --n 100` (shipped + 4 candidates) | 5 × 600 | 5 × 11 h |
| Easy loop, kids + adult | `SET=main MODELS=kid4lazy,kid4,kid6,adult DIFFS=easy node tests/sim/playtest.js --n 100` (shipped + 4 candidates) | 5 × 400 | 5 × ≈ 25 h |
| audit of the recommended candidate | `DIFFS=easy node tests/sim/audit.js --n 50 --nx 20 --tuning tests/sim/candidates/cA-winter1soot.json` | 920 | 54 h |

About 11 000 rounds and roughly 370 simulated hours in total. Tables: `node tests/sim/audit-report.js <tag> <json>`,
`node tests/sim/report.js <tag> <json>`, `node tests/sim/zones.js <json>` (new: game-over season and bump rate per season).

Players: bots of skill 0 / 0.3 / 0.6 / 0.8 / 1, `kid4` (4-year-old), `kid4lazy` (slow, distracted 4-year-old who never
goes for cocoa), `kid6`, `adult` (casual, lets Hoot work), `adultGreedy` (races Hoot), and the exploit / input-abuse
models `idle`, `corner`, `spout`, `makerCamp`, `hugRock`, `circleTight`, `circleWide`, `spam` (3 random taps/s),
**`jitter`** (new: a shaky finger on the nearest note ± 60 px that lifts every other 0.1 s), `zigzag` and `hootFarm`
(an adult who parks in front of Grammo while Hoot helps).

## Verdict
The game is solid. In 2 760 audited rounds (101 h) there are **0** stuck soots, teleports, NaNs, notes resting in props
or under the HUD, Hoot speed or acceleration violations, or Hoot orbiting a note. Normal and Hard pace well. Hoot is a
real help on Normal without making it trivial. **One real problem:** on Easy, Winter doubles the soot pressure (2 soots).
A slow 4-year-old loses 36 % of their runs in Winter after 4–5 calm minutes. **One change fixes it: Easy `soots` [1,1,1,2] → [1,1,1,1].**

## 1. Survival, score and season pacing (shipped, audit seeds 7001–7050)
| player | diff | spring cleared | loop | game over | survival med s | s/season med sp/su/au/wi | 1st note med (p90) s | bump/min | score p10/med/p90 |
|---|---|---|---|---|---|---|---|---|---|
| kid4lazy | easy | 98 % | 48 % | 52 % | 319 | 71 / 81 / 85 / 81 | 6.8 (16.2) | 0.91 | 1542 / 2214 / 2492 |
| kid4 | easy | 100 % | 98 % | 2 % | 222 | 50 / 52 / 56 / 61 | 3.0 (9.6) | 0.81 | 2372 / 2564 / 2744 |
| kid6 | easy | 100 % | 100 % | 0 % | 176 | 39 / 44 / 44 / 48 | 2.2 (5.5) | 0.73 | 2538 / 2740 / 2920 |
| adult | easy | 100 % | 100 % | 0 % | 164 | 38 / 41 / 41 / 45 | 1.7 (2.0) | 0.15 | 2900 / 3040 / 3040 |
| kid4 | normal | 40 % | 0 % | 100 % | 81 | 87 / 103 / – / – | 3.0 (10.0) | 2.81 | 92 / 310 / 660 |
| kid6 | normal | 82 % | 2 % | 98 % | 107 | 54 / 54 / 57 / 52 | 2.2 (5.5) | 2.96 | 288 / 998 / 1856 |
| adult | normal | 100 % | 88 % | 12 % | 199 | 47 / 46 / 52 / 54 | 1.7 (2.0) | 1.23 | 2116 / 2242 / 2444 |
| adultGreedy | normal | 98 % | 68 % | 32 % | 198 | 47 / 47 / 51 / 56 | 1.7 (2.0) | 1.54 | 1436 / 2236 / 2400 |
| bot0.3 | normal | 96 % | 34 % | 66 % | 167 | 47 / 48 / 50 / 54 | 1.6 (2.5) | 2.44 | 590 / 1782 / 2326 |
| bot0.8 | normal | 100 % | 100 % | 0 % | 200 | 47 / 49 / 50 / 54 | 1.5 (2.2) | 0.13 | 2324 / 2410 / 2546 |
| adult | hard | 94 % | 10 % | 90 % | 107 | 46 / 48 / 49 / 52 | 1.7 (2.0) | 2.64 | 558 / 1118 / 2004 |
| bot0.8 | hard | 100 % | 84 % | 16 % | 190 | 45 / 48 / 47 / 51 | 1.5 (2.2) | 0.98 | 1892 / 2420 / 2550 |
| bot1 | hard | 100 % | 96 % | 4 % | 198 | 46 / 49 / 49 / 52 | 1.5 (2.0) | 0.74 | 2292 / 2422 / 2560 |

- **Season pacing (target ≈ 45–90 s):** Normal (46–56 s) and Hard (45–52 s) sit at the low end of the target. Easy is
  49–61 s for a 4-year-old and 71–85 s for a slow one, both on target. Only skilled players on Easy are short
  (adult 38–45 s, kid6 39–48 s). That is acceptable because Easy is for small kids, and a longer Easy song would push
  the slow child over 90 s (its Spring p90 is already 113 s).
- **Time to first note:** 1.5–2.2 s for anyone who plays. 3.0 s median (p90 ≈ 10 s) for the 4-year-old.
  6.8 s (p90 16 s) for the slow one, mostly its own 3 s start delay and letting go of the screen. Notes are never
  scarce: the longest stretch with no note on the field is 3.6 s.
- **Difficulty ladder:** Easy → Normal is a big step for small kids (kid4 loop 98 % → 0 %). That is correct: Normal is
  not for 4-year-olds. Hard is hard for a casual adult (loop 10 %), but strong bots clear it (84–96 %).

## 2. Spring on Easy for a 4–6-year-old (playtest seeds 3001–3100, Spring only)
| child | cleared | time p10 / med / p90 s | 1st note med (p90) s | longest dry spell med (p90) s | bump-free | fewest hearts left of 5 | fade % | Hoot in Spring | Hoot notes | time med without Hoot |
|---|---|---|---|---|---|---|---|---|---|---|
| kid4lazy | 100 % | 52 / 69 / 113 | 6.6 (16.9) | 16.8 (25.5) | 52 % | 1 | 30 % | 92 % | 39 % | 113 |
| kid4 | 100 % | 40 / 49 / 62 | 3.0 (10.9) | 10.1 (14.8) | 67 % | 3 | 6 % | 100 % | 38 % | 69 |
| kid6 | 100 % | 35 / 40 / 47 | 2.2 (5.0) | 6.5 (9.8) | 71 % | 4 | 0 % | 100 % | 29 % | 44 |

**Comfortable: yes.** Every child clears Spring, two thirds have no bump at all, and the 4- and 6-year-olds never drop
below 3 of 5 hearts. The slow child's long dry spells and 30 % fade come from the model wandering off and letting go.
The tuning is not the cause: more pop-up notes (`notesOnField` 3 → 4) made fading worse (36 %) without shortening the
dry spells (candidate c2).

## 3. Hoot the owl
| player | diff | first visit med (p90) s | came in season 1 | notes per visit (mean) | Hoot-note share | catch rate while she helps / not (notes/min) | idle while helping |
|---|---|---|---|---|---|---|---|
| kid4lazy | easy | 50 (93) | 96 % | 9.2 | 38 % | 56.8 / 10.2 | 31 % |
| kid4 | easy | 24 (48) | 100 % | 8.5 | 40 % | 58.0 / 14.4 | 33 % |
| kid6 | easy | 13 (19) | 100 % | 5.8 | 30 % | 52.4 / 22.1 | 42 % |
| adult | easy | 9 (11) | 100 % | 5.0 | 27 % | 47.3 / 28.2 | 51 % |
| adult | normal | 12 (20) | 100 % | 3.9 | 21 % | 44.3 / 30.1 | 52 % |
| adultGreedy | normal | 12 (20) | 100 % | 3.0 | 16 % | 43.9 / 29.7 | 54 % |
| hootFarm | normal | 12 (19) | 100 % | 4.9 | 30 % | 36.7 / 30.6 | 39 % |
| adult | hard | 11 (28) | 96 % | 4.3 | 19 % | 49.4 / 31.6 | 48 % |

Hoot counterfactual (same seeds, `hootCombo = ∞`):
| player | diff | loop with / without | game over with / without | s/season with | s/season without |
|---|---|---|---|---|---|
| kid4 | easy | 98 % / 98 % | 2 % / 2 % | 50/52/56/61 | 69/72/79/86 |
| kid6 | normal | 2 % / 2 % | 98 % / 98 % | 54/54/57/52 | 58/58/59/69 |
| adult | normal | 88 % / 74 % | 12 % / 26 % | 47/46/52/54 | 49/48/52/55 |
| bot0.6 | normal | 98 % / 90 % | 2 % / 10 % | 47/48/50/55 | 47/49/52/55 |
| bot0.6 | hard | 18 % / 6 % | 82 % / 94 % | 45/48/48/49 | 46/49/50/52 |

- **She arrives soon:** 9–13 s into the game for adults and 6-year-olds, and 24 s for a 4-year-old. She comes in Spring in 92–100 % of kids' games.
- **Normal is not trivial with her:** she catches 21 % of the notes, and the adult's loop goes 74 % → 88 %. She helps without playing for you.
- **Easy, small kids:** she catches 38–40 % of the notes. That is the top of "help, not play", but she only takes notes
  ≥ 200 px from Juni, which a 4-year-old would not reach in time anyway. She cuts a 4-year-old's season from ≈ 75 s to ≈ 55 s,
  and survival is the same without her. Shortening her visit was tested and rejected:
  | Easy `hootTime` | kid4lazy Spring med (p90) | kid4lazy bump-free | kid4lazy loop | kid4 Hoot share | kid4 loop |
  |---|---|---|---|---|---|
  | 15 (shipped) | 69 (113) s | 52 % | 52 % | 38–40 % | 99 % |
  | 12 (c5) | 73 (–) s | – | 44 % | 36 % | 94 % |
  | 10 (c1) | 80 (116) s | 45 % | – | 32 % | – |
  A shorter visit costs the weakest child time and hearts, and buys only a few points of "share". **Keep `hootTime` 15.**
- **Exploit `hootFarm`** (park by Grammo while she works): Hoot's share rises to 30 % on Normal, but the player does
  *worse* (Normal Spring cleared 70 % vs 100 % for honest play). There is no exploit: she helps, but parking is slower.
- **Flight quality:** chase per note median 1.1 s, p99 2.45 s, max 3.3 s. At most 33° swept around a note (no orbiting).
  0 speed, acceleration or teleport violations. She circles with nothing to fetch for about half of an adult's visit,
  which is fine visually (lazy ellipse) and is not a balance issue.

## 4. Soot pressure
Bumps per minute by season on Easy (playtest seeds 2001–2100, shipped):
| player | spring | summer | autumn | **winter** | game over in season sp/su/au/wi (of 100) |
|---|---|---|---|---|---|
| kid4lazy | 0.61 | 0.72 | 0.93 | **1.84** | 0 / 2 / 10 / **36** |
| kid4 | 0.61 | 0.56 | 0.67 | **1.57** | 0 / 0 / 0 / 1 |
| kid6 | 0.34 | 0.50 | 0.59 | **1.01** | 0 / 0 / 0 / 0 |

Winter on Easy is the one difficulty spike in the game: the second soot more than doubles the bump rate for small kids.
The slow 4-year-old then loses after 4–5 minutes of a calm game (Winter clear 59 %). That is the worst moment for a
small child to lose. Normal (1.2 bumps/min for the adult) and Hard (2.6) feel right for their audience.

## 5. Cocoa
| player | diff | cocoa pops/run | eaten | loop with / without cocoa | game over with / without |
|---|---|---|---|---|---|
| kid4 | easy | 4.5 | 42 % | 98 % / 95 % | 3 % / 5 % |
| adult | normal | 3.5 | 92 % | 75 % / 13 % | 25 % / 88 % |
| bot0.4 | normal | 5.1 | 92 % | 53 % / 3 % | 48 % / 98 % |
| adult | hard | 2.5 | 86 % | 15 % / 0 % | 85 % / 100 % |

Cocoa is very useful: on Normal it is *the* survival tool (the adult's loop goes 13 % → 75 %). On Easy, small kids eat
fewer than half of them, so cocoa matters little there (98 vs 95 %), and the slow child (who never goes for it) gets no
help at all. This is why the Winter fix below is a soot change, not a cocoa change. No change is proposed for cocoa.

## 6. Exploits, spam, idle, stuck states (300 s cap, seeds 8001–8020)
| strategy | easy: spring / seasons / game over | normal: spring / game over | hard: spring / game over |
|---|---|---|---|
| idle (never touches) | 0 % / 0 / 65 % (soots get her, median 254 s) | 0 % / 100 % | 0 % / 100 % |
| corner, hugRock | 0 % / 0 / 0–5 % | 0 % / 100 % | 0 % / 100 % |
| spout, makerCamp, circleTight | 0 % / 0 / 70–100 % | 0 % / 100 % | 0 % / 100 % |
| circleWide | 100 % / 3 / 35 % | 0 % / 100 % | 0 % / 100 % |
| spam (3 random taps/s) | 100 % / 3 / 65 % | 0 % / 100 % | 0 % / 100 % |
| jitter (shaky finger) | 100 % / 4 / 10 % | 55 % / 100 % | 0 % / 100 % |
| zigzag sweep | 100 % / 4 / 0 % | 0 % / 100 % | 0 % / 100 % |
| hootFarm | 100 % / 4 / 0 % | 70 % / 100 % | 0 % / 100 % |

- On Normal and Hard **no mindless strategy wins**. Camping, circling and parking all lose.
- On Easy, mashing, sweeping or a shaky finger still finishes the song (zigzag: 52–54 s a season). For a 3–6-year-old
  that is a feature, not an exploit: a child who just drags a finger around makes progress. Keep it.
- Idle on Easy is not a stuck state: the game stays alive (notes keep coming; 3.6 s is the longest gap with no note on
  the field), and soots end it in about 4 minutes.
- Invariants over 2 760 + 920 rounds: 0 soots stuck > 2 s (longest standstill 0.7 s), 0 frames of Juni or soots inside props,
  0 notes resting in props, under the HUD or outside the play rect, and 0 NaN. Soot–soot overlap > 2 px happened in
  7 frames out of about 22 million (cosmetic).

## 7. Recommended change (one line)
```js
// game/js/world.js, DIFFICULTY.easy
soots: [1, 1, 1, 1],          // was [1, 1, 1, 2]: Winter keeps one (faster, 42 px/s) soot on Easy
```
Candidate: `tests/sim/candidates/cA-winter1soot.json` = `{ "diff": { "easy": { "soots": [1, 1, 1, 1] } } }`.
Normal and Hard are unchanged. Easy keeps a challenge curve through the faster soots (30 → 42 px/s) and the longer songs.
`loopSoots` is already 0 on Easy, so later years stay at one soot.

### Before / after, Easy loop (playtest seeds 2001–2100, n = 100 each)
| player | metric | shipped | cA | 
|---|---|---|---|
| kid4lazy | season clear sp / su / au / wi | 100 / 98 / 90 / 59 % | 100 / 98 / 90 / **85 %** |
| kid4lazy | loop cleared | 52 % | **75 %** |
| kid4lazy | Winter bumps/min | 1.84 | **0.95** |
| kid4lazy | game overs in Winter (of 100) | 36 | **13** |
| kid4 | loop / Winter bumps/min | 99 % / 1.57 | 99 % / **0.78** |
| kid6 | loop / Winter bumps/min | 100 % / 1.01 | 100 % / 0.59 |
| adult | loop / Winter bumps/min | 100 % / 0.46 | 100 % / 0.26 |
| all | s/season median | unchanged (Winter: lazy 80 → 85, kid4 59 → 58, adult 45 → 45) | |

### Same check on independent seeds (audit seeds 7001–7050, n = 50; Spring / loop / game over / s per season / Hoot share)
| player | shipped | cA |
|---|---|---|
| kid4lazy | 98 % · 48 % · 52 % · 71/81/85/81 · 38 % | 98 % · **76 %** · **24 %** · 71/81/85/84 · 38 % |
| kid4 | 100 % · 98 % · 2 % · 50/52/56/61 · 40 % | 100 % · **100 %** · **0 %** · 50/52/56/58 · 40 % |
| kid6 | 100 % · 100 % · 0 % · 39/44/44/48 · 30 % | 100 % · 100 % · 0 % · 39/44/44/49 · 30 % |
| adult | 100 % · 100 % · 0 % · 38/41/41/45 · 27 % | 100 % · 100 % · 0 % · 38/41/41/44 · 27 % |
| spam | 100 % · 10 % · 65 % · 70/80/78/92 · 41 % | 100 % · 15 % · 50 % · 70/80/78/86 · 41 % |
| idle | 0 % · 0 % · 65 % | 0 % · 0 % · 65 % (unchanged: still not a winning strategy) |

The invariant audit of cA (920 rounds, 51 h) is clean: every check is 0.

### Tested and rejected
| candidate | change (Easy) | result |
|---|---|---|
| c1 | `hootTime` 10 | Hoot share 38 → 32 %, but slow child Spring 69 → 80 s and fewer bump-free Springs (52 → 45 %) |
| c5 | `hootTime` 12 | slow child loop 52 → 44 %, kid4 loop 99 → 94 % |
| c2 / c4 | `notesOnField` 4 (+ `hootTime` 10 / 12) | more fading (30 → 34–36 %), dry spells unchanged |
| c3 | + `goal` [24,26,28,30] | slow child Spring 86 s (p90 126), bump-free 37 %. Too long |
| cB | `soots` [1,1,1,1] + `hootTime` 12 | slower Autumn for the slow child (17 game overs vs 10). No gain over cA |
| cD | Winter `sootSpeed` 34 with 2 soots | Winter clear only 59 → 70 % (cA reaches 85 %) |

## 8. Notes for the lead (no change proposed)
- After applying cA, check `tests/unit/run.js` (it reads `DIFFICULTY.easy.soots[0]` only, so it should still pass) and the
  season list in `docs/MECHANICS.md` §2 ("soots 1 / 1 / 1 / 2" for Easy).
- Easy seasons are short for adults (≈ 40 s). This is deliberate: lengthening them hurts the slow 4-year-old.
- `tests/sim/` additions: `jitter` model (`players.js`, `audit.js`, `audit-report.js`), `zones.js`, `candidates/*.json`.
  Raw results are in `tests/sim/out/`, which is gitignored.

## Fixes applied (lead, 2026-12-30)
- `DIFFICULTY.easy.soots` → `[1, 1, 1, 1]` as recommended; `docs/MECHANICS.md` §2 updated.
- Re-check after all QA fixes (including the Hoot catch-height change from functional P2-1), `SET=main MODELS=kid4lazy,kid4,adult DIFFS=easy,normal node tests/sim/playtest.js --n 40`: Easy 4-year-old full year 100 % (Spring 49 s), slow 4-year-old 80 %, Normal adult 90 % (47–54 s/season), Hoot share unchanged (Easy 39–41 %, Normal 21 %).
