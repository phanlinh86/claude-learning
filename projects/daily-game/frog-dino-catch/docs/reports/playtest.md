# Pebble's Dino Catch — high-speed playtest (2026-12-23)

Report only: no game code was changed. All numbers come from the headless world (`rng.js` + `world.js` + `bot.js` in a node vm, as in `tests/unit/run.js`), 1/60 s frames, 15 min game-time cap, the same seeds for every model and variant (paired comparisons).

- Harness: `tests/sim/playtest.js` (extended for this run: bot skills 0.2 to 1, two "let Sprout do it" exploit models, Sprout stats, gold share of score). New helper: `tests/sim/medals.js` (medal shares for any thresholds).
- Raw results: `tests/sim/results/playtest_<tag>.{md,json}`. Tags: `baseline` (18 models × 3 difficulties × 60 = 3,240 games), `cd12`, `cd12far230`, `cd18far230`, `nosprout` (7 models × Easy/Normal × 60 each). About 6,000 games in total.
- Overrides: `tests/sim/overrides_{cd12,cd12far230,cd18far230,nosprout}.json`.

Re-run: `node tests/sim/playtest.js --n 60 --cap 15 --tag baseline` (≈ 30 min on 2 cores), `node tests/sim/playtest.js --n 60 --cap 15 --models kid4,kid6,casual,bot0.8,lazy,sproutPark,park --diffs easy,normal --overrides tests/sim/overrides_cd12far230.json --tag cd12far230`, `node tests/sim/medals.js tests/sim/results/playtest_baseline.json 700,2500,8000,13000 700,3000,8500,14000`.

## Player models
| Model | What it does |
|---|---|
| `bot0.2` … `bot1.0` | `PD.Bot` at that skill (sees everything; leaves Sprout's claimed eggs to her) |
| `kid4` | 4-year-old: 0.45–0.6 s reaction, ±34 px finger, notices eggs only once they fall, 25 % pinecone dodge, lapses 1–3 s |
| `kid6` | 6-year-old: 0.35–0.45 s, ±26 px, 55 % dodge |
| `casual` | casual adult: 0.25–0.35 s, ±18 px, 85 % dodge, hops for eggs out of reach |
| `spamJet` | casual adult who presses Frog Hop every time it is charged |
| `lazy` | exploit "let Sprout do it": casual adult who, while Sprout helps, ignores every egg she claimed or that lands > `helperFar` from Pebble |
| `sproutPark` | exploit: casual adult who stands still while Sprout helps |
| `park` | stands still in the middle, all game |
| `parkJet`, `ship`, `shipJet`, `jitter`, `mash` | other degenerate strategies (stand + hop spam, follow Mama, wiggle, random taps) |

## 1. Verdict
The game is in good shape. Spring is easy to win, the seasons are paced as designed, pinecones are fair, and no exploit pays off. I recommend two small changes:
1. **Sprout:** `helperCooldown` 6 → 12 and `helperFar` 200 → 230. She is on screen almost half the time for a good player, so she feels like part of the scenery more than a treat. For a player who leaves eggs to her she catches 26–28 % of the eggs while she is there, just over the 25 % limit.
2. **Medals:** 700 / 2500 / 8000 / 13000 → **700 / 3000 / 8500 / 14000**. Platinum then means the top ~15 % of casual adults on Normal, not 27 %, and gold is no longer one season away from silver for kids.

Everything else stays as it is (evidence below).

## 2. Survival and score (baseline, 60 games per cell, 15 min cap)
| Model | Diff | Survival min p10 / med / p90 | Died ≤ 15 min | Score p10 / med / p90 | Clear spring / loop 1 |
|---|---|---|---|---|---|
| bot0.2 | normal | 6.9 / 11.5 / 14.7 | 92 % | 5740 / 9530 / 11900 | 100 / 100 % |
| bot0.4 | normal | 10.0 / 13.8 / 15.0 | 73 % | 9140 / 12620 / 14720 | 100 / 98 % |
| bot0.6 | normal | 12.1 / 15.0 / 15.0 | 43 % | 11680 / 14100 / 15780 | 100 / 100 % |
| bot0.8 | normal | 13.9 / 15.0 / 15.0 | 22 % | 12630 / 14520 / 16150 | 100 / 100 % |
| bot1.0 | normal | 15.0 / 15.0 / 15.0 | 10 % | 13100 / 14920 / 16080 | 100 / 100 % |
| bot0.2 | hard | 2.9 / 5.8 / 10.1 | 98 % | 1930 / 4610 / 7780 | 100 / 75 % |
| bot1.0 | hard | 7.6 / 13.0 / 15.0 | 72 % | 8320 / 13550 / 17370 | 100 / 98 % |
| **kid4** | **easy** | 9.9 / 12.2 / 14.5 | 95 % | 8510 / 10300 / 13320 | **100 / 100 %** |
| kid4 | normal | 3.5 / 6.3 / 10.6 | 100 % | 1740 / 3440 / 5720 | 100 / 62 % |
| kid4 | hard | 1.6 / 2.6 / 4.6 | 100 % | 670 / 1380 / 2240 | 100 / 7 % |
| kid6 | easy | 11.3 / 15.0 / 15.0 | 52 % | 12710 / 15480 / 17100 | 100 / 100 % |
| **kid6** | **normal** | 6.7 / 10.1 / 12.5 | 100 % | 4630 / 7140 / 9180 | **100 / 98 %** |
| casual | easy | 15.0 / 15.0 / 15.0 | 5 % | 17320 / 19030 / 20360 | 100 / 100 % |
| casual | normal | 9.7 / 12.2 / 15.0 | 88 % | 9450 / 11420 / 14200 | 100 / 100 % |
| casual | hard | 4.9 / 8.8 / 12.8 | 98 % | 3580 / 7240 / 10600 | 100 / 93 % |
| spamJet | normal | 8.3 / 12.5 / 15.0 | 87 % | 7080 / 10990 / 13860 | 100 / 100 % |
| lazy | normal | 10.0 / 13.4 / 15.0 | 80 % | 7160 / 9470 / 11510 | 100 / 98 % |
| sproutPark | normal | 6.9 / 11.5 / 13.8 | 95 % | 3650 / 5500 / 6610 | 100 / 100 % |
| park | easy | 7.8 / 15.0 / 15.0 | 43 % | 670 / 1400 / 1970 | 97 / 0 % |
| park | normal | 2.4 / 6.6 / 10.1 | 98 % | 80 / 420 / 670 | 62 / 0 % |

- Each kid model wins spring on its own difficulty in every game (kid4 on Easy catches 0.93 of the eggs, kid6 on Normal 0.98). The 4-year-old on Easy plays about 12 minutes and gets through about 11 seasons.
- Difficulty steps are clear and in order for every model (Easy > Normal > Hard), and higher bot skill always does better.
- Easy is close to endless for adults (95 % alive at 15 min). That is fine: Easy is meant for 3–5 year olds.

**Time to the first point:** the first egg lands in Pebble's basket a median **3.5 s** after "go" on Normal (4.3 s on Easy, 3.3 s on Hard), plus the 1.4 s Get Ready banner. 0 % of human or bot games went without a catch. Only `park` waits longer (median 15 s).

## 3. Season pacing (median s per season, target ≈ 45–90 s)
| Model | Diff | Spring | Summer | Autumn | Winter | L5–L8 (loop 2) |
|---|---|---|---|---|---|---|
| kid4 | easy | 47 | 55 | 61 | 74 | 47 / 52 / 60 / 73 |
| kid4 | normal | 51 | 65 | 70 | **95** | 52 / 65 / 71 / 92 |
| kid6 | normal | 46 | 56 | 64 | 82 | 48 / 56 / 69 / 83 |
| casual | normal | 45 | 54 | 61 | 75 | 49 / 57 / 63 / 80 |
| casual | hard | 49 | 57 | 62 | 70 | 50 / 61 / 64 / 75 |
| bot0.8 | easy | 44 | 51 | 57 | 69 | 44 / 50 / 56 / 68 |

Every season sits inside the target for the intended pairings. The one exception is a 4-year-old on Normal in winter (95 s), and that is the wrong difficulty for them: on Easy the same model takes 74 s. Spring on Easy is 44 s, just under the 45 s floor. **No change** (the Normal nest sizes 18/22/26/30 are fixed by the requirement).

## 4. Sprout (the helper)
### Baseline
| Model | Diff | Visits/min | 1st visit (s) | On screen % of play | Stay p50 (s) | Leaves by time / streak | Sprout's share of eggs **while present** | Share of all eggs | Score from Sprout |
|---|---|---|---|---|---|---|---|---|---|
| kid4 | easy | 1.75 | 16 | 34 % | 15.2 | 60 / 40 % | 4 % | 2 % | 1 % |
| kid4 | normal | 1.69 | 18 | 27 % | 10.0 | 42 / 58 % | 8 % | 3 % | 3 % |
| kid6 | normal | 2.08 | 12 | 38 % | 14.0 | 70 / 30 % | 4 % | 2 % | 2 % |
| casual | normal | 2.29 | 12 | **46 %** | 14.0 | 86 / 14 % | 1 % | 1 % | 0 % |
| bot0.8 (title demo) | normal | 2.28 | 12 | **47 %** | 14.0 | 90 / 10 % | 22 % | 13 % | 10 % |
| lazy (exploit) | easy | 2.12 | 15 | 46 % | 16.0 | 79 / 21 % | **28 %** | 17 % | 10 % |
| lazy (exploit) | normal | 2.44 | 12 | 41 % | 12.1 | 54 / 46 % | **26 %** | 14 % | 12 % |
| sproutPark (exploit) | normal | 3.09 | 12 | 22 % | 2.5 | 4 / 96 % | 24 % | 10 % | 8 % |
| park | any | 0 | – | 0 % | – | – | – | – | – |

What this shows:
- **She helps, but only a little, for kids.** With her switched off (`nosprout`), kid4's catch rate on Easy drops from 0.92 to 0.91 and on Normal from 0.85 to 0.83, and kid4's Easy score drops 10300 → 9730 (−6 %). Kids chase every egg themselves (Pebble always gets first go), so she only saves the far eggs.
- **She does not make standing still viable.** `park` never reaches a streak of 5, so she never comes. Standing still while she helps (`sproutPark`) breaks the streak within a median 2.5 s, and the score halves (5500 against 11420 for the same player who keeps playing). Leaving eggs to her (`lazy`) costs 17 % of the score on Normal. Neither exploit pays.
- **Problem 1:** for a good player she is on screen 46–49 % of the time (14 s on, 6 s cooldown, and the next multiple of 5 comes about 5 eggs later). That makes her a fixture, not a treat.
- **Problem 2:** a player who leaves eggs to her (`lazy`, and the title-demo bot, which does this by design) sees her catch 26–28 % of the eggs while she is there, over the 25 % limit.

### Variants (same seeds)
| Variant | Model / diff | On screen % | Visits/min | Share while present | Share of all eggs | Score med | Kid catch rate (spring) |
|---|---|---|---|---|---|---|---|
| baseline (cd 6, far 200) | kid4 easy | 34 % | 1.75 | 4 % | 2 % | 10300 | 0.93 |
| | kid6 normal | 38 % | 2.08 | 4 % | 2 % | 7140 | 0.98 |
| | casual normal | 46 % | 2.29 | 1 % | 1 % | 11420 | – |
| | bot0.8 normal | 47 % | 2.28 | 22 % | 13 % | 14520 | – |
| | lazy easy / normal | 46 / 41 % | 2.12 / 2.44 | **28 / 26 %** | 17 / 14 % | 17110 / 9470 | – |
| cd 12 | kid4 easy | 30 % | 1.52 | 4 % | 2 % | 10340 | – |
| | casual normal | 38 % | 1.88 | 1 % | 0 % | 11080 | – |
| | lazy easy / normal | 39 / 34 % | 1.85 / 1.99 | 29 / 27 % | 15 / 12 % | 17440 / 9930 | – |
| **cd 12 + far 230 (recommended)** | kid4 easy | **30 %** | 1.53 | 4 % | 2 % | 10280 | 0.92 |
| | kid4 normal | 23 % | 1.48 | 7 % | 3 % | 3460 | 0.86 |
| | kid6 normal | 32 % | 1.79 | 4 % | 2 % | 6990 | 0.98 |
| | casual normal | **38 %** | 1.87 | 1 % | 1 % | 11190 | – |
| | bot0.8 normal | 39 % | 1.90 | 19 % | 9 % | 14720 | – |
| | lazy easy / normal | 39 / 35 % | 1.85 / 1.98 | **23 / 23 %** | 12 / 11 % | 17500 / 9940 | – |
| cd 18 + far 230 | kid4 easy | 27 % | 1.40 | 4 % | 1 % | 10200 | 0.92 |
| | casual normal | 34 % | 1.66 | 1 % | 0 % | 11270 | – |
| | lazy easy / normal | 35 / 30 % | 1.65 / 1.72 | 23 / 23 % | 10 / 9 % | 17760 / 9820 | – |
| no Sprout | kid4 easy | 0 % | 0 | – | – | 9730 | 0.91 |

- `helperCooldown` alone (cd 12) makes her rarer, but her share while present stays at 27–29 %. Only `helperFar` 230 brings the share below 25 % for every model, because she leaves the "medium-far" eggs to Pebble.
- What kids lose is within noise: kid4's catch rate stays at 0.92 on Easy, the median score 10300 → 10280, and the stays are just as long (16 s on Easy). They still meet her about 1.5 times a minute, about every 40 s.
- cd 18 makes her rarer still for the same share. Use it if the family wants her more special. I chose 12 so a 4-year-old still sees her often.
- Implementation note: `tests/unit/run.js` test "helper: leaves on a miss … cooldown 6 s" hardcodes 6 (lines ~722 and 730: `near(H.cooldown, 6 - 0.3, 0.3)` and `run(w, 6, …)`). Change those to `c.helperCooldown`. The e2e test already reads `cfg.helperCooldown`. Also update `docs/DESIGN.md` §5.1 (`helperCooldown` 6 s) and `docs/MECHANICS.md` §5 (> 200 px, 6 s).

## 5. Pinecones (fairness)
| Model | Diff | Pinecones seen | Pinecone footprint within the basket width of an egg's, landing ≤ 0.7 s apart | ≤ 1.2 s apart | Same spot (≤ 30 px, ≤ 0.35 s) | Bonks/min |
|---|---|---|---|---|---|---|
| bot1.0 | normal | 7985 | 0 % | 1 % | 0 % | 0.11 |
| bot1.0 | hard | 8799 | 0 % | 7 % | 0 % | 0.22 |
| kid4 | easy | 2726 | 0 % | 0 % | 0 % | 0.72 |
| kid6 | normal | 3942 | 0 % | 1 % | 0 % | 0.66 |
| casual | normal | 5613 | 0 % | 1 % | 0 % | 0.36 |

- No pinecone is ever forced into the same catch as an egg (0 % at ≤ 0.7 s, in every season and difficulty).
- A perfect bot takes 0.11 bonks/min on Normal. The causes are only late dodges in a wind gust or a winter slide, never "egg next to pinecone". Kids' bonks come from the model itself (no dodge 54–64 %, mistaking a pinecone for an egg 13–22 %), so they are not caused by the game's layout.
- Summer is the most bonk-heavy season (kid4 on Normal: 1.26/min against 0.50 in spring), as designed (16 % pinecones). With 5 hearts and a heal after each clear, kid4 still survives 12 min on Easy. **No change.**

## 6. Golden eggs
| Model | Diff | Gold per season | Share of eggs | Gold caught | Score from gold |
|---|---|---|---|---|---|
| kid4 | easy | 1.98 | 10 % | 89 % | 21 % |
| kid4 | normal | 2.44 | 9 % | 81 % | 23 % |
| kid6 | normal | 2.27 | 9 % | 92 % | 25 % |
| casual | normal | 2.24 | 9 % | 95 % | 26 % |
| bot1.0 | normal | 2.35 | 9 % | 90 % | 24 % |

About 2 golden eggs per season (8 % plus the guaranteed one), one egg in about 11. Kids catch 81–92 % of them, and they bring about a quarter of the score: a real treat, but not the whole game. **No change.**

## 7. Exploits
| Strategy | Normal score med (vs casual 11420) | Verdict |
|---|---|---|
| Spam Frog Hop (`spamJet`) | 10990 (−4 %) | No gain. 24 % of its bonks happen mid-hop: self-balancing |
| Let Sprout do it (`lazy`) | 9470 (−17 %) | No gain |
| Stand still while Sprout helps (`sproutPark`) | 5500 (−52 %) | No gain: the streak breaks in ~2.5 s |
| Stand still in the middle (`park`) | 420, 98 % die | Not viable (spring cleared in 62 % of games after a median 334 s) |
| Stand still + hop spam (`parkJet`) | 400 | Not viable |
| Follow Mama (`ship`, `shipJet`) | 330 / 370 | Not viable (she aims away from her own spot) |
| Wiggle the finger (`jitter`), random taps (`mash`) | 550 / 590 | Not viable |

On Easy a child who never moves (`park`) survives 15 min in 57 % of games and slowly clears spring (median 256 s). That is gentle, not an exploit: they score 1400 and see nothing past summer.

## 8. Medals (`UI.MEDALS`)
Score milestones (median, baseline): after spring 610–850 · after loop 1 (L4): kid4 Normal 2760, kid6 Normal 3350, kid4 Easy 3900, casual Normal 4280 · after loop 2 (L8): kid4 Easy 7630, casual Normal 8770 · casual Normal final p80 13680, p95 14820.

| Model | Diff | Now 700 / 2500 / 8000 / 13000 (none / bronze / silver / gold / platinum) | **Proposed 700 / 3000 / 8500 / 14000** |
|---|---|---|---|
| kid4 | easy | 0 / 0 / 7 / 82 / 12 % | 0 / 0 / 10 / 87 / **3 %** |
| kid4 | normal | 0 / 35 / 65 / 0 / 0 % | 0 / 38 / 62 / 0 / 0 % |
| kid4 | hard | 13 / 82 / 5 / 0 / 0 % | 13 / 83 / 3 / 0 / 0 % |
| kid6 | easy | 0 / 0 / 0 / 18 / 82 % | 0 / 0 / 0 / 32 / 68 % |
| kid6 | normal | 0 / 2 / 68 / 30 / 0 % | 0 / 2 / 80 / 18 / 0 % |
| casual | normal | 0 / 0 / 3 / 70 / **27 %** | 0 / 0 / 3 / 82 / **15 %** |
| casual | hard | 0 / 3 / 60 / 37 / 0 % | 0 / 7 / 68 / 25 / 0 % |
| bot0.8 | normal | 0 / 0 / 0 / 15 / 85 % | 0 / 0 / 0 / 35 / 65 % |
| spamJet | normal | 0 / 0 / 13 / 63 / 23 % | 0 / 0 / 15 / 77 / 8 % |
| park | normal | 95 / 5 / 0 / 0 / 0 % | 95 / 5 / 0 / 0 / 0 % |
| mash | normal | 77 / 23 / 0 / 0 / 0 % | 77 / 23 / 0 / 0 / 0 % |

With Sprout cd 12 + far 230 (re-simulated): kid4 Easy 0 / 0 / 13 / 85 / 2 %, kid6 Normal 0 / 7 / 80 / 13 / 0 %, casual Normal 0 / 0 / 8 / 73 / 18 %.

- Bronze stays at 700, about one season cleared. Lowering it to 600 would give random tapping (`mash`, `jitter`) a bronze on Normal in about 48 % of games, against 23–30 % now.
- Silver 3000 ≈ a child's first full loop (kid6 Normal 3350, kid4 Easy 3900).
- Gold 8500 ≈ two loops (casual Normal 8770, kid4 Easy 7630, so most 4-year-olds on Easy still get it).
- Platinum 14000 ≈ the top 15–18 % of casual adults on Normal, and only 2–3 % of 4-year-olds on Easy: something to aim for.
- Easy stays platinum for adults and capable 6-year-olds, because Easy is nearly endless for them. A single medal list cannot fix that without per-difficulty medals, and Easy is not their mode. The comment above `MEDALS` in `game/js/ui.js` should be updated to match.

## 9. Recommended changes (exact)
| Where | Key | Old | New | Evidence |
|---|---|---|---|---|
| `game/js/world.js` CONFIG | `helperCooldown` | 6 | **12** | On screen for a casual adult 46 % → 38 %, kid4 Easy 34 % → 30 %. Visits stay ≈ 1.5–1.9/min |
| `game/js/world.js` CONFIG | `helperFar` | 200 | **230** | Her share of eggs while present: `lazy` 28/26 % → 23/23 %, bot 22 % → 19 %. Kids unchanged (4–7 %) |
| `game/js/ui.js` | `UI.MEDALS` | `[['bronze', 700], ['silver', 2500], ['gold', 8000], ['platinum', 13000]]` | **`[['bronze', 700], ['silver', 3000], ['gold', 8500], ['platinum', 14000]]`** | Platinum for casual Normal 27 % → 15–18 %, kid4 Easy 12 % → 2–3 % |
| `PD.DIFFICULTY` | — | — | no change | Pacing, survival, fairness and gold are all on target |

Follow-ups for the integrator: update the unit test that hardcodes the 6 s cooldown, DESIGN §5.1 and MECHANICS §5 (cooldown 12 s, footprint > 230 px), and the medal comment in `ui.js`.

Side note: `CLAUDE.md` in this folder still describes the pirate scaffold (Rivet, coins, ship, date 2026-12-04) and should be rewritten for Pebble's Dino Catch.
