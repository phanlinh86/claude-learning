# Fen's Kite Kingdom — high-speed playtest report (2026-12-18)

Report-only: nothing in `game/` was changed. Recommended changes are given as CONFIG overrides and were re-simulated with
those overrides (`tests/sim/deep.js` with `VARIANTS=`), not by editing `world.js`.

## What was run
| Run | Games | Command | Raw results |
|---|---|---|---|
| Base: 8 player models × easy / normal / hard + 5 exploit probes + 2 other arenas | 1110 | `node tests/sim/deep.js base 40 8` | `tests/sim/results/deep-base.md` |
| Hard variants, round 1 (6 variants × 6 models × 40) | 1440 | `node tests/sim/deep.js hard 40 8` | `tests/sim/results/deep-hard-r1.md` |
| Wind on vs off (same seeds, `windPush 0`) | 480 | `node tests/sim/deep.js fair 40 8` | `tests/sim/results/deep-fair.md` |
| Hard variants, round 2 (6 variants × 4 models × 60) | 1440 | `VARIANTS=… MODELS=casual,spam,finger,bot0.7 node tests/sim/deep.js hard 60 8` | `tests/sim/results/deep-hard-r2.md` |
| Exploit probes on Hard with the fix | 300 | `VARIANTS=… MODELS=edgedart,wallhug,circle,kid,bot1 node tests/sim/deep.js hard 30 8` | in this report |
| Real browser, `?bot=1&speed=16&autostart=1`, 60 s per viewport (≈ 16 sim-min each) | 3 | `node tests/sim/browser.js 60` | `tests/sim/results/browser.md` |

That is **4,770 headless games** (each up to 8 min of play, 960×540 unless noted, dt 1/60), plus 49 sim-minutes in Chromium.

The player models only use `setTarget` / `setDir` / `action`, like a finger:
- **toddler** (3–5 y, aimed at Easy): 0.6–1.0 s reaction, ±40° aim, never looks at the tail, holds the finger still for 1.5–3 s every ~5 s, taps hop at random.
- **kid** (6 y, aimed at Normal): 350–600 ms, ±25°, notices the tail 35 % of the time, doesn't allow for the wind.
- **finger** (new, "finger-follow" touch player): the finger sits on the nearest gem and follows it as it drifts (±8 px tremble), 0.3 s to switch gems, ignores the tail.
- **casual** adult planner; **spam** = casual + hop every frame; **bot 0.4 / 0.7 / 1** = `FK.Bot`.
- Probes: **wallhug** (ride the bank forever), **edgedart** (dart to a gem, run back to the bank's safe strip), **circle**, **hopcircle** (circle + hop mash), **cornercamp** (finger in a corner).

The models play about 1.5–2× faster than real children, so a real child takes about 1.5–2× the times below.

## 1. Survival and score (base run, 40 games per cell, 8 min cap)
| Diff | Model | Died ≤ 8 min | Survival min p10/p50/p90 | Score p10/p50/p90 | Planets cleared p50 | Bonks/min |
|---|---|---|---|---|---|---|
| easy | toddler | 0/40 | full 8 min | 5599 / 6334 / 6952 | 9 | 0.19 |
| easy | kid | 0/40 | full | 9196 / 9895 / 10142 | 14 | 0.09 |
| easy | finger | 0/40 | full | 12467 / 13108 / 13288 | 18 | 0.03 |
| easy | casual / spam | 0/40 | full | 14110 (p50) | 19 | 0.01 |
| normal | toddler | 16/40 | 3.6 / 7.6 / 7.6 | 2024 / 4120 / 4659 | 7 | 0.41 |
| normal | kid | 9/40 | 5.4 / 7.4 / 7.4 | 4495 / 6245 / 6536 | 10 | 0.34 |
| normal | finger | 5/40 | 7.0 / 7.1 / 7.1 | 9797 / 10464 / 10867 | 15 | 0.32 |
| normal | casual | 0/40 | full | 12029 / 12271 / 12680 | 17 | 0.10 |
| hard | kid | 40/40 | 0.9 / 1.7 / 2.2 | 401 / 1084 / 1564 | 1 | 1.81 |
| hard | finger | 40/40 | 1.1 / 1.7 / 2.2 | 1129 / 2079 / 2765 | 2 | 1.80 |
| hard | casual | 39/40 | 2.4 / 4.5 / 6.7 | 3485 / 6782 / 10773 | 7 | 0.67 |
| hard | spam | 39/40 | 2.3 / 3.4 / 6.4 | 3309 / 5208 / 9791 | 5 | 0.80 |
| hard | bot 0.4 / 0.7 / 1 | 23 / 2 / 1 of 40 | 6.8 / 7.3 / 7.2 (p50) | 11189 / 14313 / 15066 | 10 / 12 / 13 | 0.38 / 0.12 / 0.07 |

Easy is a safe place for a 3–5-year-old (no deaths in any model). Normal fits a 6-year-old: 9/40 kid deaths, and those come
late (mostly level 8 = Neptune on the second lap). Toddlers on Normal die mostly on Neptune in lap 1 (11 of 16): Normal is
not their mode, which is right.

## 2. Pacing (lap 1, median seconds per planet: Moon / Mars / Saturn / Neptune)
| Diff | Model | Lap 1 | Lap 2 | Time to the first gem (level 1) p50 / p90 |
|---|---|---|---|---|
| easy | **toddler** (target) | **39 / 41 / 43 / 53** | 44 / 44 / 52 / 54 | 2.6 / 6.4 s |
| easy | kid | 22 / 26 / 29 / 32 | 26 / 29 / 32 / 35 | 1.6 / 3.0 s |
| easy | toddler, portrait phone | 40 / 45 / 47 / 53 | 43 / 49 / 57 / 60 | 2.4 / 5.2 s |
| normal | **kid** (target) | **31 / 38 / 42 / 47** | 35 / 43 / 47 / 50 | 1.8 / 4.7 s |
| normal | kid, iPad 4:3 | 33 / 37 / 49 / 56 | 41 / 47 / 50 / 61 | 2.2 / 4.9 s |
| normal | finger | 19 / 22 / 26 / 29 | 22 / 24 / 28 / 30 | 0.9 / 1.5 s |
| normal | casual | 16 / 19 / 22 / 25 | 19 / 21 / 25 / 25 | 0.9 / 1.4 s |
| hard | casual | 27 / 32 / 38 / 46 | 28 / 35 / 40 / 45 | 1.0 / 1.4 s |

Scaled by 1.5–2× for a real child, the target players land at about **60–105 s per planet on Easy** (toddler) and
**45–95 s on Normal** (kid): right on the 45–90 s aim, with a gentle ramp from Moon to Neptune. The first gem comes within
3 s for the median toddler. **No pacing change is needed** on Easy or Normal.

## 3. Is the wind fair?
**Bonks right after a gust happen no more often than chance.** "Expected" is the share of play time that lies ≤ 2.5 s after
a gust (gusts every 6–9 s → about 33 %):

| Diff | Model | Bonks | ≤ 2.5 s after a gust | Expected |
|---|---|---|---|---|
| easy | toddler | 55 | 38 % | 33 % |
| normal | kid | 93 | 24 % | 33 % |
| normal | finger | 87 | 36 % | 33 % |
| normal | toddler | 102 | 39 % | 33 % |
| hard | casual | 119 (178 in round 2) | 34 % (36 %) | 33 % |
| hard | kid / finger | 120 / 120 | 30 % / 28 % | 33 % |

**Wind on vs wind off** (same seeds, `windPush: 0`):

| Diff | Model | Died (wind / none) | Bonks/min (wind / none) | Lap-1 s per planet (wind / none) |
|---|---|---|---|---|
| easy | toddler | 0 / 0 of 40 | 0.19 / 0.16 | 39/41/43/53 vs 34/42/43/52 |
| normal | kid | 9 / 5 | 0.34 / 0.32 | 31/38/42/47 vs 31/35/41/51 |
| normal | finger | 5 / 2 | 0.32 / 0.23 | 19/22/26/29 vs 18/23/25/28 |
| normal | casual | 0 / 0 | 0.10 / 0.03 | 16/19/22/25 vs 16/19/21/23 |
| hard | casual | 39 / 36 | 0.67 / 0.66 | 27/32/38/46 vs 25/31/38/43 |

The wind is a real but small extra challenge (a few more bonks for the finger and adult models on Normal) and no source of
unfair deaths. **On Hard the wind changes almost nothing**: even with no wind at all the casual adult dies 36/40.

## 4. Stuck states (none found)
| Check | Worst value seen (all 4,770 games) | Verdict |
|---|---|---|
| "Pinned" on a bank with the wind blowing into it (< 40 px moved) | 0.43 s | never stuck: Fen always flies out |
| Orbiting a gem (same idle gem within 90 px, not caught) | p90 ≤ 4.1 s, max 6.3 s (toddler, Normal) | no orbiting; the 6 s is a toddler holding the finger still |
| Longest stretch without a pickup, real players | p50 15 s / max 24 s (toddler, Easy); ≤ 13 s kid Normal | fine for 3-year-old hands |
| Fen inside a 60 px circle, real players | ≤ 7.6 s (toddler finger holds) | not stuck |
| Gems still uncaught after 20 s when a level ends | 0–5 per 40 games, only toddler / kid (they chased other gems) | not a stuck gem |
| NaN / runaway state | none | |
| **Real browser**, `?bot=1&speed=16`, desktop 1280×720 / iPhone landscape 844×390 / iPad portrait 820×1180 | levels 31 / 30 / 29 reached (≈ 16 sim-min each, laps up to 8), longest no-pickup 4.8 / 5.9 / 5.6 s, longest still 1.1 s, 0 time in `dead`, 0 page errors, 58–62 fps, particles ≤ 80, fx ≤ 35 | no stuck states in the real page |

## 5. Exploits (none that pay)
| Probe | Easy | Normal | Hard |
|---|---|---|---|
| **spam hop** (hop every frame) | same score as casual (14110) | same (12308 vs 12271) | **worse**: dies sooner (median 3.4 vs 4.5 min) |
| hopcircle / circle | 0–10 points in 8 min | 0–36 | 22–136 |
| wallhug (ride the bank) | 36 points | 36 (one game cleared the Moon in 473 s) | 90 |
| cornercamp | 0 | 0 | 10 |
| edgedart (hug the safe strip between gems) | 13 planets vs 19 for normal play | 12 vs 17 | 0 planets, dies (no safe strip on Hard) |

Hugging the soft edge strip on Easy / Normal is a legal, slower way to play (and that is fine for a child). Hopping
never helps: a hop recharges in 3 s and there is nothing to farm.

## 6. Gem spawn fairness under wind drift
- Gems are caught as fast on Neptune (strongest wind) as on the Moon: median age at catch, Normal kid 7.3 / 7.7 / 7.3 / 7.5 s
  per planet; casual 3.9 / 3.9 / 4.0 / 4.1 s; toddler on Easy 8.0 / 7.7 / 8.1 / 8.7 s.
- The idle drift (0.25 × wind) does **not** push gems into the banks: distance to the nearest bank at spawn p10/p50 =
  50 / 103 px, at catch 49 / 106 px (Normal kid); 12–15 % of gems are caught < 55 px from a bank, same as where they spawn.
- On the portrait phone and iPad arenas the gems keep the same distribution (bank distance p50 122–136 px).

## 7. Hard mode — what makes it hard, and the fix
The mechanics note asked whether Hard `windPush` 34 → 30 is warranted. **It is not**: the wind barely matters on Hard
(section 3), and the 30 variant is within noise. The real unfairness is something else: on Hard **35–64 % of all bonks
happen within 0.7 s of a cloud-bank bounce** (`bounceGrace: 0` on Hard, and Hard has no soft edge strip). The bounce picks
Fen's new heading for her (mirror, ≥ 60° from straight back), so the player gets a bonk for a turn they did not make.
Easy and Normal already use `bounceGrace 0.8`, and there 0 % of bonks follow a bounce.

Round 2 (60 games per row, same seeds, 8 min cap):

| Variant (Hard overrides) | Casual adult: died / median survival / median planets / lap-1 Neptune cleared | Casual bonks/min (after a bounce) | Spam: died / median survival | Finger: died / median survival | Bot 0.7 died |
|---|---|---|---|---|---|
| current | 58/60 · 4.8 min · 7 · 82 % | 0.66 (42 %) | 57/60 · 3.8 min | 60/60 · 1.7 min | 4/60 |
| `windPush 30` | 56/60 · 4.7 min · 7 · 78 % | 0.65 (45 %) | 58/60 · 4.2 min | 60/60 · 1.8 min | 6/60 |
| `bounceGrace 0.4` | 51/60 · 5.0 min · 7 · 92 % | 0.53 (31 %) | 54/60 · 4.6 min | 60/60 · 1.8 min | 4/60 |
| **`bounceGrace 0.8`** | **37/60 · 6.0 min · 9 · 95 %** | **0.40 (0 %)** | **51/60 · 4.9 min** | 60/60 · 1.8 min | **1/60** |
| `healOnClear 1` | 31/60 · 7.2 min · 9 · 92 % | 0.76 (41 %) | 38/60 · 5.2 min | 60/60 · 1.9 min | 2/60 |
| `bounceGrace 0.4` + `healOnClear 1` | 22/60 · 7.3 min · 10 · 95 % | 0.60 (29 %) | 36/60 · 6.7 min | 60/60 · 1.9 min | 1/60 |

With `bounceGrace 0.8` Hard stays hard (most casual adults still fall in lap 2, on Saturn / Neptune: deaths at levels 7–8
= 24 of 37), but every bonk is now the player's own doing, and the adult reaches lap 2 in 95 % of games instead of 82 %.
Kids and the finger player still lose on Hard within about 2 minutes, which is right for the grown-up mode.

Does the grace open an exploit on Hard? No (30 games each, 8 min): with `bounceGrace 0.8` the bank-riding probes score
112–162 points and clear 0 planets (wallhug 2/30 deaths, edgedart 2/30, circle 0 points gained), and the kid model still
dies 30/30 within 2.5 min. The bot at skill 1 is unchanged (0/30 deaths, median 15151).

`healOnClear 0 → 1` is the other big knob (casual median survival 4.8 → 7.2 min), but it changes Hard's identity ("no heal")
more than it fixes a fairness problem, so it is listed as optional only.

## 8. Recommended changes (exact)
| Key | Old → new | Why | Gain (re-simulated with overrides) |
|---|---|---|---|
| `DIFFICULTY.hard.bounceGrace` | **0 → 0.8** | removes the unfair "bounce folds Fen into her own tail" bonks (35–64 % of Hard bonks); same value as Easy / Normal | casual adult deaths ≤ 8 min 58/60 → 37/60, median survival 4.8 → 6.0 min, planets 7 → 9, bonks/min 0.66 → 0.40, after-bounce bonks 42 % → 0 %; bot 0.7 deaths 4/60 → 1/60; no exploit |
| `DIFFICULTY.hard.windPush` | 34 → **34 (keep)** | the wind is fair and is not what makes Hard hard (no-wind Hard: 36/40 casual deaths) | `windPush 30`: 58/60 → 56/60 deaths, survival 4.8 → 4.7 min: noise |
| `DIFFICULTY.hard.healOnClear` | 0 → 1 (**optional**, only if Hard should be friendlier) | a heart back per planet | alone: casual deaths 58/60 → 31/60, survival 4.8 → 7.2 min |
| Easy / Normal | no change | pacing on target, no deaths on Easy, wind fair, no stuck states, no exploits | — |

## 9. Notes for the team
- The finger-follow touch player (the most natural way to play on an iPhone) does great on Easy and Normal (18 / 15 planets
  in 8 min) because it never orbits: `targetDead` + the "don't loop into the turning circle" rule work in the real page too.
- `edgedart` on Easy / Normal shows that a child who keeps returning to the bank is protected by `edgeSafe`; it is slower
  than normal play, so it is not a farm.
- Scripts added (report-only, `tests/sim/`): `deep.js` (models toddler / kid / finger / casual / spam / bots / probes;
  survival, score, pacing, first gem, bonks after gusts vs chance, after bounces, stuck probes, gem fairness; `base`,
  `hard`, `fair` suites; `VARIANTS=` and `MODELS=` env). `browser.js` now also records in-page the longest stretch
  without a pickup, the longest time Fen stays in a 60 px circle, and sim time per state.
