# Bubu's Teacup Boat — high-speed playtest report (2026-12-26)

Playtester: high-speed sim agent. **Report-only**: no file in `game/` was changed. Every number comes from headless sessions that drive
only the real input API (`pointerDown / pointerMove / pointerUp`, `talkAnswer`) on the 6 screen shapes (iPhone portrait / landscape with
the notch, iPad 960×720 / 720×960, iPad Air 1036×720 / 720×1036), EN / VI alternating. CONFIG changes were re-simulated with
`new KB.World({config})`; code ideas were tried as patches on the world **instance** inside the sim process only.

## How to re-run
| sim | what it does |
|---|---|
| `node tests/sim/hs_playtest.js --n 60 --tag pt_base` | whole sessions, 14 child / bot models × ages 3–7 (2 035 sessions, 35 min on 2 busy cores) |
| `node tests/sim/hs_float.js --n 12 --tag fl_base` | **new** (replaces `hs_moon.js`): `micro` (scripted finger slides + stops / lifts: lag, overshoot, settle, coast), `fork` (every house of forked maps; finger follows the canal / cuts the corner after the fork / goes straight at the door), `sessions` (a per-sub-step probe: heave, roll, lean, lag, overshoot, swirls, wake, splashes, flag, fork passes against the child's intent, wrong houses the child did not mean) |
| `--config '{"grabHyst":16,…}'` | re-simulate a CONFIG change; `hs_float.js --patch aimdir\|aim\|offwait\|commit` tries a code idea |

New child models in `tests/sim/lib.js`: **`early`** (drags fast at 600–900 px/s and lets go after 10–55 % of the way in 85 % of drags,
then grabs the boat again) and **`dropoff`** (in 60 % of drags the finger leaves the canal half way and slides 160–320 px sideways onto
the counter before it lifts). The others were already there: `typical` (age-based skill), `slow3` (a slow 3-year-old), `tapper` (random
taps), `spammer` (6 presses / s), `offroad` (drags straight at the house), `kid0.3 / kid0.6`, `perfect`, bots `bot1 / bot0.5 / botT0.8`, `absent`.

## 1. Pacing, stuck rounds, help, stars (current CONFIG, 2 035 sessions)
| model | ages | session min mean (p90, max) | chapter s mean [p10–p90] | round s mean (max) | ask → delivery s | stars 3/2/1 % | wrong / round | hint rounds % (assist %) |
|---|---|---|---|---|---|---|---|---|
| **typical** | 3 | 6.4 (6.7, 7.1) | 92 [83–101] | 23.4 (69) | 11.7 | 65 / 23 / 12 | 0.50 | 13 (2) |
| **typical** | **4** | **6.3 (6.6, 6.8)** | **91 [83–98]** | 22.9 (51) | 9.4 | 78 / 18 / 4 | 0.27 | 5 (1) |
| typical | 5–7 | 6.2–6.3 (≤ 6.5, ≤ 6.9) | 89–90 [83–99] | 22.4–23.4 (≤ 63) | 7.6–8.4 | 77–83 / 14–19 / 3–4 | 0.21–0.27 | 3–4 (≤ 1) |
| slow3 | 3–4 | 6.8 (7.3–7.4, 7.9) | 98 [86–115] | 31–32 (110) | 18.4–18.8 | 56 / 21–24 / 20–23 | 0.70–0.74 | 24–26 (7) |
| early (fast, lets go early) | 3–7 | 6.2–6.3 (≤ 6.8, ≤ 7.2) | 90–92 [82–104] | 22.7–23.8 (≤ 64) | 8.3–11.8 | 66–86 / 12–22 / 2–12 | 0.17–0.48 | 2–13 (≤ 2) |
| dropoff (finger off the canal) | 3–7 | 6.4–6.6 (≤ 7.2, ≤ 7.6) | 92–95 [83–111] | 26.5–30.1 (≤ 90) | 11.3–17.0 | 56–71 / 18–25 / 10–19 | 0.45–0.68 | 10–20 (3–6) |
| offroad (straight at the house) | 3–7 | 6.3–6.4 (≤ 6.8, ≤ 7.2) | 91–93 | 24.4–25.3 (≤ 66) | 8.5–13.8 | 53–75 / 11–19 / 14–30 | 0.47–0.99 | 14–30 (7–22) |
| tapper (random) | 3–7 | 6.3–6.4 (≤ 6.8, ≤ 7.0) | 91–92 | 24.4–27.2 (≤ 67) | 12.2–12.7 | 31–43 / 24–36 / 22–36 | 0.80–1.17 | 52–62 (33–50) |
| spammer | 3–7 | 6.2–6.4 (≤ 6.9, ≤ 7.0) | 90–92 | 21.5–24.2 (≤ 58) | 9.9–10.3 | 27–38 / 22–30 / 32–44 | 1.08–1.45 | 48–59 (27–42) |
| kid0.3 / kid0.6 | 3–7 | 6.3–6.6 (≤ 7.0, ≤ 7.3) | 91–95 | 24.8–29.9 (≤ 74) | 10.3–16.8 | 24–57 / 17–27 / 18–59 | 0.68–1.57 | 19–59 (4–21) |
| botT0.8 (toddler-paced bot) | 3–7 | 6.0–6.3 (≤ 6.5) | 86–91 [80–98] | 19.4–23.7 (≤ 55) | 7.6–7.7 | 69–74 / 19–25 / 6–10 | 0.34–0.41 | 6–10 (0) |
| perfect / bot1 (quick) | 3–7 | 4.2–5.8 | 59–84 | 13.2–21.9 | 2.6–5.0 | 100 / 0 / 0 | 0 | 0 |
| absent (never touches) | 3–7 | waits (no auto-play); idle nudges + hints keep coming | | | | | | |

**Every model, every age: 0 failed sessions, 0 rounds > 120 s (max 110 s, slow3), 0 stuck states, 0 NaN, 0 frames with the boat off the
canal or off screen, 0 events off screen, 0 "2 wrong houses without a hint", 0 repeated rounds.** Maps: strict + loose only, 0 invalid.
Targets met: a typical / toddler-paced child plays 86–92 s chapters (target 60–100 s), sessions 6.0–6.4 min (p90 ≤ 6.8; target ≤ 8 min).
Only the slow 3-year-old's chapter p90 (115 s) is above 100 s; its session p90 is 7.3–7.4 min.

**Rounds a real finger cannot finish: none.** Deliveries that needed ≥ 3 grabs aimed at the right house: 0–0.8 % (every model except
`dropoff`, whose 29–35 % comes from its own repeated slips). Every delivery of every model ended at a house; no round needed the assist
to end unless the model ignored the hint.

## 2. The floating feel (hs_float, current CONFIG)
**Micro: the finger slides along the canal and stops (held 2 s), 60 slides per speed**
| finger px/s | lag behind the finger at the stop (road px) mean (p90) | overshoot past the finger px mean (p90) | reverse bobs | settle s mean (p90) | lift right at the stop: boat ends behind the finger |
|---|---|---|---|---|---|
| 200 | 25 (24) | 5 (4) | 1.1 | 0.64 (0.63) | 0 px (the coast covers the lag) |
| 400 | 50 (51) | 8 (8) | 2.0 | 0.68 (0.67) | 0 px |
| 600 | 75 (82) | 12 (13) | 2.0 | 0.90 (0.93) | 0 px |
| 900 | **157 (165)** | 16 (17) | 2.0 | 1.02 (1.04) | 0 px |

Chase (a quick child slides to the door at 600 / 900 px/s and lifts 0.25 s later): the boat is 69 / 157 px behind when the finger
reaches the door and still reaches the house in 100 % of 120 tries (the 80 % auto-roll + coast). One 94 px "overshoot" at 200 px/s was a
finger stopping right on a fork (the fork projection, §3), not the spring.

**Sessions with the per-sub-step probe (12 sessions per model × age)**
| check | result | verdict |
|---|---|---|
| heave / roll / lean / lean + roll | max 3.90 px / 0.070 / 0.140 / 0.21 rad (all models) | ✓ within §0.18 (≤ 4 / 0.07 / 0.14) |
| lag while held (road px) p50 / p90 | typical 36–60 / 58–106; **early 63–69 / 128–135**; slow3 26–27 / 49 | quick child: finger far ahead |
| held time with the finger > 120 px ahead | typical 1.4–5.7 %, **early 12.8–15.6 %**, dropoff 6–13 %, slow3 1.5 % | see R2 |
| overshoot with the finger still (p90) | 8–17 px | ✓ "2–15 px" (+2 at 900 px/s) |
| swirls per delivery (≤ 1 s apart) | 1.6–1.8 typical (28–32 %), 3.0 slow3, 3.6–4.5 dropoff | double spins, see R4 |
| wake puffs | ≤ 30 alive, 4.5 per 100 px (= every 22 px), all puffs ≤ 57 (cap 60) | ✓ |
| wave bumps | 98–100 % passed above 80 px/s; 100 % of those splash | ✓ |
| flag `antennaRot` | driving p50 0.11–0.18, p95 0.36–0.49, max 0.70 (clamp); resting p95 0.24–0.35 (breezy wind lean); pinned 0.01–0.04 % of the time | ✓ lively, not stuck at the clamp |

## 3. Fork choice (does the boat take the branch the finger shows?)
Every house of every forked map (60 maps per part × 6 shapes × ages 3–7), 300 and 650 px/s:
| finger | screen | boat went > 30 px into the OTHER branch (per fork pass) | reached the house the finger meant |
|---|---|---|---|
| follows the canal (± 0–0.45 roadW wobble) | landscape | 11.8 % (300 px/s: 18.9 %) | 100 % |
| follows the canal | portrait | 2.9 % | 97.7 % |
| canal to the fork, then **straight at the door** | landscape | 27.0 % | **68.2 %** |
| same | portrait | 33.5 % | **82.6 %** |
| straight from the jug to the door | landscape / portrait | 52.4 % / 38.3 % | **69.3 % / 86.0 %** |

In sessions, a `typical` child holding the boat went > 30 px into the wrong branch at 11.4 % of fork passes (age 4: 17.5 %; slow3 22.7 %),
then sailed back (a visible wrong turn + 2 swirls). Cause (traced frame by frame): near a fork the fanned branches start almost on top of
each other; the finger's point lands on the neighbour branch for a few px, and then the **48 px `grabHyst`** keeps it there while the
finger is already 40–80 px along the right branch. A finger that **cuts across the counter** (very common at 3–4) is projected on the
nearest canal, which in landscape is often the middle lane: `offroad` delivers to a house it did not mean 0.29 times per delivery.

## 4. Re-simulated changes (hs_float sessions 12 × ages 3–7 per model; fork part as §3)
| change | typical: > 30 px into the wrong branch / fork pass | road-follow deep L / P | early: held time lag > 120 px | early lag p90 px | micro lag @600 / @900 px | overshoot max px | settle @900 s | corner→door reached L / P | offroad wrong not meant / delivery |
|---|---|---|---|---|---|---|---|---|---|
| current | 11.4 % | 11.8 / 2.9 % | 14.7 % | 132 | 75 / 157 | 17 | 1.02 | 68 / 83 % | 0.29 |
| **grabHyst 48 → 16** | **2.2 %** | 9.4 / **0.0 %** | 13.0 % | 127 | = | 17 | = | 66 / 84 % | 0.30 |
| followOmega 9 → 11, accel 2600 → 3400 | 17.4 % | — | 7.0 % | 110 | 59 / 123 | 14 | 0.83 | — | 0.33 |
| **grabHyst 16 + followOmega 10 + accel 3200** | **3.8 %** | 10.4 / 0.0 % | **5.6 %** | **109** | **66 / 132** | **15** | **0.91** | 65 / 83 % | 0.33 |
| grabHyst 16 + followOmega 11 + accel 3400 | 5.3 % | 13.2 / 0.0 % | 3.8 % | 102 | 59 / 123 | 14 | 0.83 | 64 / 81 % | 0.32 |
| projectR 140 → 80 | 11.4 % | = | = | = | = | = | = | 68 / 81 % | 0.30 |
| grabHyst 16 + laneMin 180 → 120, laneK 1.25 → 0.9 | 1.6 % | 6.0 / 0.0 % | 12.7 % | 126 | = | 17 | = | 67 / 84 % | 0.31 |
| faceMinX 0.5 → 0.7 | = | = | = | = | = | = | = | = | = (swirls / delivery 1.71 → 1.57) |
| patch `aim` (nearest house) | 11.0 % | = | = | = | = | = | = | **56** / 72 % | **0.44** (worse) |
| patch `aimdir` (house the finger heads for) | 10.4 % | = | = | = | = | = | = | **73 / 87 %** | **0.25** |
| patch `offwait` (no new branch while off the canal) + R1 + R2 | 3.8 % | 10.4 / 0.0 % | 5.7 % | 109 | 66 / 132 | 15 | 0.91 | 62 / 70 % (worse) | 0.42 (worse) |
| patch `commit` (moor only when the finger is at that house) + R1 + R2 | 3.8 % | = | = | = | = | = | = | 66 / 83 % | 0.29 |
| patches `commit` + `aimdir` + R1 + R2 | 3.8 % | 10.4 / 0.0 % | 5.7 % | 109 | 66 / 132 | 15 | 0.91 | 69 / 88 % (chord 72 / 90 %) | 0.26 |

**Whole-session check of R1 + R2** (`hs_playtest --n 20 --config '{"grabHyst":16,"followOmega":10,"accel":3200}'`, 8 models × ages
3–7, 800 sessions): 0 failed, 0 rounds > 120 s (max 101 s), 0 stuck / NaN / off-canal / off-screen events / 2-miss-no-hint, 0 invalid maps.
typical age 4: chapter 90 s [83–98], session 6.3 min (p90 6.5), stars 79 / 15 / 6 (was 78 / 18 / 4); slow3 ages 3–4: 6.6–6.8 min (p90 7.1–7.4);
early 6.2–6.3 min; dropoff 6.4–6.5 (one 8.2 min session at age 5 — the only one over 8 min in all runs). Pacing is unchanged within noise.

**Chapter limit** (`chapterTimeLimit 75 → 68`, ages 3–4, 30 sessions): slow3 chapter 97–98 → 91–92 s (p90 115 → 105–110), session 6.8 → 6.4 min;
but typical age 4 chapters ending after 3 rounds go 44 % → 86 % (fewer rounds of learning). Not recommended.

## 5. Recommended changes (ranked)
- **R1 — `grabHyst: 48 → 16`** (world CONFIG, drag). The boat stops swinging into the wrong branch after a fork: typical > 30 px wrong-branch
  excursions 11.4 % → 2.2 % of fork passes, portrait road-follow 2.9 % → 0 %, swirls / delivery 1.71 → 1.55. No flicker: target edge
  switches per drag unchanged (1.13–1.81), branches stay ≥ roadW + 40 apart in the middle, so 16 px is still more than a ± 0.45 roadW wobble needs.
- **R2 — `followOmega: 9 → 10`, `accel: 2600 → 3200`** (with R1). A quick child's finger is no longer far ahead of the boat: early held time
  with the finger > 120 px ahead 14.7 % → 5.6 %, lag at 600 / 900 px/s 75 / 157 → 66 / 132 px, settle 1.02 → 0.91 s; still watery (one small
  reverse bob, overshoot 10–15 px, 2 bobs at ≥ 600 px/s). `followOmega 11 / accel 3400` cuts the lag more (123 px at 900) but brings the
  fork swings back to 5.3 %. `accel` also speeds up the auto-drive start (520 px/s reached in 0.16 s instead of 0.2 s). MECHANICS §0.18 / §4
  quote "lag ≈ 46 px at 300 px/s, ≈ 95 at 600": update them to the micro numbers above (≈ 10 % less), and re-run the `boat:` unit tests.
- **R3 — code (no CONFIG lever found): fork choice for a finger that cuts across the counter.** Only 65–73 % (landscape) / 83–87 %
  (portrait) of "canal to the fork, then straight at the door" drags reach the house the finger points at; `offroad` children get 0.25–0.33
  unmeant wrong houses per delivery. `projectR`, `laneMin / laneK`, `grabHyst` do not help. Best tried: `aimdir` — when the held finger is
  > roadW/2 + 30 px off every canal, project it only on the canals to the house whose door direction from the boat is within ≈ 45° of the
  boat → finger direction (+5 pts landscape, +4 pts portrait, unmeant 0.29 → 0.25). `aim` (nearest house), `offwait` and `commit` were
  worse or neutral. Suggest the mechanics engineer implements `aimdir` in `P.pointerMove` (sim code in `tests/sim/hs_float.js`
  `applyPatch`) and keeps looking for a stronger rule (e.g. the boat waits AT the fork while the finger is off the canal and only picks the
  branch the finger's heading points to once it has moved ≥ 80 px).
- **R4 — code: swirl cooldown.** ≈ 30 % of swirls come < 1 s after the previous one; in portrait 77 / 80 return trips spin the cup twice
  0.30–0.40 s apart (= right after the first 0.34 s spin) where the parking straight meets the riser curve. `faceMinX 0.7 / 0.8`,
  `turnBulge 16` and `vReturn 520` do not remove it. Suggest: no new turn within 0.6 s of the last one unless the boat has moved ≥ 60 px
  the new way (apply `faceRevPx`-style travel to every state, not only `drag`). Optional CONFIG `faceMinX 0.5 → 0.7` trims swirls 8 %.
- **R5 — optional: `autoRollFrac 0.8 → 0.9`.** Half of `dropoff`'s wrong houses are not meant (0.17 per delivery): 40 / 59 come from the
  80 % auto-roll after the finger slid onto the NEIGHBOUR lane and lifted near it, 17 / 59 from lifting on a neighbour house. 0.9 cuts the
  first kind by 20 % only and weakens the auto-roll help for short drags — try it only together with R3.
- **No change**: `chapterTimeLimit` (75), `shortBudget`, the float bob / flag / wake / splash numbers, `projectR` — all on target.

Raw outputs: `tests/sim/out/hs_pt_base.md`, `hs_pt_rec*.md`, `float_fl_base.md`, `float_x_*.md` (git-ignored).
