# Rin's Moon Rover — high-speed playtest report (2026-12-16)

Report-only. No game code was edited. New harness: `tests/sim/hs_moon.js`. It measures the low-gravity feel and the pacing. It
wraps `World.prototype._stepCart` inside its own process to sample every 1/120 s sub-step. `--patch forkfix` simulates the world.js
change proposed in R1, also only inside the sim. Raw output is in `tests/sim/out/moon_*.{md,json,raw.json}`.

## What was run
| run | sessions | grid |
|---|---|---|
| **big baseline `B`** (CONFIG as shipped) | **3 000** | ages 3–7 × skill 0.5 / 0.8 / 1.0 × models typical, early ("drops / lifts early": 85 % of drags lifted after 10–55 % of the way), botT (toddler-paced `MR.Bot`), slow3 (slow 3-year-old, skill × 0.75), 40 sessions per cell; tapper (random) and spammer (6 presses / s), 20 per cell. 6 viewport shapes, EN / VI alternating, seeds 20000+ |
| **big proposed `P`** (R1 patch + R2 CONFIG) | **3 000** | the same grid and the same seeds |
| first baseline `b` + re-sims `p` | 750 + 750 | the same grid, 10 / 5 per cell, seeds 5000+ (this is where the bug was found and the patch was refined) |
| antenna sweeps | 7 configs × 36–72 sessions | typical and botT, ages 3 / 4 / 6, skill 0.8, plus a pin-cause classifier |
| `assistAfterMisses 2` test | 80 | slow3 and typical, skill 0.5 / 0.8, ages 3 / 4 |
| in-browser `hs_browser.js` (`?speed=12&bot=1&mute=1`) | 15 | one session per age on the iPad in landscape, and two per age on the iPhone (portrait and landscape) |

**Health (all 7 500+ headless sessions):** 0 failed, 0 NaN, 0 stuck states (no state change for 200 s), 0 frames with the
cart off the road or off screen, 0 events off screen. **In the browser:** 15 / 15 sessions finished, **0 page errors and 0
console errors** at every age 3–7 on the iPad in landscape and on the iPhone in portrait and landscape. With the quick-pace bot a
session took 4.5–6.3 min.

## Headline numbers (baseline, as shipped)
| model (skill 0.8) | age | session min mean (p90) | chapter s mean [p10–p90] | round s | ceremony s / round (share) | right-dome seq / round | party | 3★ % | hint rounds % | assist % |
|---|---|---|---|---|---|---|---|---|---|---|
| typical | 3 | 6.32 (6.58) | 91.1 [83.3–100.5] | 22.3 | 8.6 (39 %) | 3.03 | 2.01 | 73 | 7.8 | 1.0 |
| **typical** | **4** | **6.31 (6.70)** | **91.1 [82.5–99.6]** | 23.7 | 9.4 (40 %) | 3.30 | 2.01 | 72 | 7.9 | 1.6 |
| botT | 4 | 6.19 (6.44) | 89.3 [83.1–97.0] | 21.0 | 9.8 (47 %) | 3.48 | 2.01 | 75 | 8.3 | 0.0 |
| early | 4 | 6.34 (6.70) | 91.5 [83.2–103.2] | 24.7 | 9.4 (38 %) | 3.29 | 2.01 | 74 | 7.1 | 0.9 |
| slow3 | 3 | 6.64 (7.00) | 95.9 [85.3–113.3] | 31.5 | 8.4 (27 %) | 2.92 | 2.01 | 54 | 23.6 | 5.8 |
| slow3 | 4 | 6.81 (7.24) | 98.5 [86.0–115.3] | 33.2 | 8.9 (27 %) | 3.04 | 2.01 | 57 | 25.8 | 7.1 |

"Ceremony" is the time when the child is not playing: build, load, the right-dome sequence, return, party and wipe. Phase
split for a typical 4-year-old: build 1.3, load 1.7, interactive 13.5, auto-drive 0.6, right-dome sequence 3.3, wrong bump
0.5, reverse 0.7, return 0.5, party 2.0, wipe 0.7 (seconds per round).

Other measurements:
- **Stars:** skill 1.0 → 97–100 % ★★★. Skill 0.5 → 40–48 % ★★★ and 28–38 % ★.
- **Hints:** tapper and spammer get a hint in 50–65 % of rounds and the assist in 30–55 %, as designed.
- **Float:** max bounce **19.7 px**. The on-screen cap never engaged (0.00 s in 3 000 sessions). The rover art was never above the
  safe top (closest gap 76 px). The rover floats in 12–20 % of its on-screen time. The bounce looks right.

## Findings and proposals, ranked

### R1 (P0) — the rover cannot enter a short branch after a fork: the child drags and nothing happens, sometimes for minutes
- **Where it happens:** portrait iPads (`ipadP` 720×960, `ipadAirP` 720×1036), ages 5–7, 3-dome maps with two forks. The map
  generator falls back to `parkK 0.55` there, so one branch's park spot is only **16–28 px past the fork** (`edge.stopS`; e.g.
  `to_h0` has len 131 and stopS 16).
- **Why it gets stuck:** the finger's road point is on the new branch, but the old edge's end (the fork) is within
  `grabHyst 48` px. `projectRoads(…, prefer = the current edge, hyst 48)` keeps the old edge. The cart sits on the fork and every
  drag ends in a "coast" of 0–2 px.
- **Why no help comes:** these drags count as progress, so **no hint or assist fires**. The ghost-hand route is only 15 px long,
  so it would not help anyway.
- **Example traces:** seed 5258 ipadP age 5 skill 1.0: 55 s, 0 wrong, 0 hints. Seed 5518 ipadP age 7 skill 1.0: **248 s** in one
  delivery. A variant at the fork's other side: the cart is on the sibling branch at s = 0 and the finger is on the target
  branch.
- **Size of the problem (baseline B):** about 1 % of all rounds (3 % on portrait iPads) have such a branch. Among engaged models
  (typical / early / botT) **90 rounds had an order whose ask → right took > 40 s, and 83 of them were on portrait iPads**. 48
  took > 60 s; the worst took **330 s**. 18 typical / early sessions ran past 8 min (max **11.4 min**).
- **Fix (world.js, mechanics engineer). This is a code change, not CONFIG.** Apply the drag hysteresis only while the finger
  projects onto the interior of the current branch. When the projection on the current edge is clamped to one of its end
  nodes (s ≤ 1 or s ≥ len − 1), the nearest edge wins if it is strictly nearer (ties keep the current edge, so there is no
  dithering on the fork). Simulated in `hs_moon.js --patch forkfix`:
  ```js
  // in P.pointerMove, after projectRoads(…, this._dragEdge, grabHyst):
  const best = MR.Roads.project(R, x, y), onCur = MR.Roads.project({ edges: [cur] }, x, y);
  if (best.e !== cur && (onCur.s >= cur.len - 1 || onCur.s <= 1) && best.d < onCur.d && best.d <= roadW / 2 + projectR) → use best
  ```
- **Re-simulated (P vs B, same 3 000 seeds):**

| metric | B | P |
|---|---|---|
| engaged rounds with ask → right > 40 s | 90 (0.36 %) | **9 (0.04 %)** |
| engaged rounds > 60 s | 48 | **0** |
| max ask → right | 330 s | **46 s** |
| typical / early / botT sessions > 8 min | 18 (max 11.4) | **0** |
| ask → right > 40 s on portrait iPads | 83 | **3** |

  Mis-routes did not increase: wrong domes per round at skill 1.0 stayed 0.00–0.03.
- **Defence in depth (not simulated):** count a cart drag that moves the rover < 20 px as a no-progress press (like a honk), so
  `hintAfterSoft` / `assistAfter` fire if any other geometry ever traps the cart. Optionally, map rule: `stopS ≥ grabHyst + 8`
  for every branch.

### R2 (P2) — the antenna hits its ±0.6 stop about every 1.5 s of driving (a hard "clunk")
- **Measured:** |antennaRot| p50 0.20 / p95 0.53 rad. The tip pins at the clamp only 0.43 % of driving time, but it **enters the
  clamp 39.8 times per driving minute** (45–60 at ages 6–7). Each entry is a hard stop with a −0.3 velocity bounce, which reads
  as twitchy.
- **Cause (pin classifier):** 60 % of entries come within 0.5 s of a face flip. There the acceleration target changes sign with
  `fwd` *and* `antennaFlip` kicks 0.4. 39 % come from crater bumps (`antennaBump` 0.22 × k up to 1.2). 1 % come from plain
  acceleration.
- **Sweeps (pin entries per driving minute):**

| change | pins / min |
|---|---|
| baseline | 45.8 |
| antennaFlip 0.25 | 40.6 |
| + antennaBump 0.16 | 31.6 |
| + antennaZeta 0.24 | 24.4 |
| antennaMax 0.75 alone | 25.2 |
| **the set below** | **4.3** |
| ζ 0.26 and acc 1.0e-4 (too damped) | 2.0 |

- **Proposed CONFIG:**

| key | old → new | why |
|---|---|---|
| `antennaZeta` | 0.18 → **0.24** | still 2–3 visible wobbles after a stop (overshoot ≈ 46 %), but they do not pile up into the stop |
| `antennaAcc` | 1.35e-4 → **1.1e-4** | full drag acceleration leans the tip 0.29 rad instead of 0.35, so the target jump at a face flip is smaller |
| `antennaBump` | 0.22 → **0.16** | crater kicks no longer stack on the lean |
| `antennaFlip` | 0.4 → **0.25** | the turn lag stays visible but does not slam the tip into the stop |
| `antennaMax` | 0.6 → **0.7** | gives the natural swing room; the stop becomes a rare safety net |

- **Re-simulated (P):** **3.2 pin entries per driving minute (−92 %)**, pinned 0.04 % of driving. It is still lively: p50 0.13–0.18,
  p95 0.38–0.54 rad, 1.2–1.7 tip reversals / s (was 1.4–1.9).
- **Update with it:** the unit test `moon: the springy antenna (ω 9 ζ 0.18) … clamped ±0.6`
  (tests/unit/run.js around lines 860–880 asserts `≤ 0.6`), MECHANICS §0.17 and the §4 pose row.

### R3 (info, no change) — the floaty delivery and party phases do not drag for a 4-year-old
- **Breakdown for a typical 4-year-old:**
  - Ceremony is 9.4 s of a 23.7 s round (40 %).
  - The right-dome sequence is 2.35 s per delivery: 3.3 s per round at 1.4 deliveries.
  - The party is 2.0 s and the wipe 0.7 s.
  - The low-gravity version adds only 0.25 s per delivery over the bakery game.
- **Pacing:**
  - The chapter is 91 s, inside the 60–100 s target.
  - The session is 6.3 min (p90 6.7), under the 8 min target.
  - A slow 3-year-old plays 6.6–6.8 min (p90 ≤ 7.24) with 96–99 s chapters.
- **Why not shorten it:** the right-dome sequence carries the "A red moon gem for the red dome! One more!" line (≈ 3 s at rate 0.9;
  VI is longer). If it gets shorter, the next ask would queue behind it. **Keep `rightTime 2.35`, `deliverArc 0.75`,
  `partyTime 2.0`.**
- **Counting loads at ages 6–7** (0.6 + 0.45·n, up to 6 s for 12 stars) are the longest ceremony item (load 2.2–2.6 s per
  round). This is acceptable because the counting is the learning itself.

### R4 (P3, optional) — slow 3-year-olds: 6 % of rounds have an order > 40 s
- **What happens:** slow3 has 373–384 such rounds in each big run, max 73–75 s. Most of them reach 3 wrong domes before the
  assist arms (`assistAfterMisses 3`).
- **Test:** `assistAfterMisses 3 → 2`, same seeds:
  - slow3 skill 0.5 at age 3: stuck rounds 12.0 → **4.7 %**; at age 4: 20.4 → **12.9 %**; rounds 36 → 34 s.
  - The cost: a typical skill-0.8 child gets the assist in 8–9 % of rounds instead of 1.4–3 %, so it takes away the chance to
    follow the 2-miss hint.
- **Recommendation:** do **not** change the global value. If wanted, make it age-scoped (age 3 only → 2), which needs a small
  code change.
- slow3 sessions above 8 min happen only when the slow3 model is pushed to ages 5–7 at skill 0.5 (13 / 600). That does not
  happen at ages 3–4.

### R5 (P3, doc) — the project's `CLAUDE.md` still describes "Rin's Bakery Delivery" (an elephant baker and an icing road)
The integrator should update its Goal paragraph to the Moon Rover (DESIGN §0).

## Reproduce
```
node tests/sim/hs_moon.js --n 40 --seed0 20000 --models typical --ages 4 --tag x                    # one cell, baseline
node tests/sim/hs_moon.js --n 40 --seed0 20000 --models typical --ages 4 --patch forkfix \
  --config '{"antennaZeta":0.24,"antennaAcc":1.1e-4,"antennaBump":0.16,"antennaFlip":0.25,"antennaMax":0.7}' --tag y
node tests/sim/hs_moon.js --merge tagA,tagB,… --tag merged                                           # merge chunk runs
NODE_PATH=$(npm root -g) node tests/sim/hs_browser.js --sessions 1 --speed 12 [--vp iphone-portrait,iphone-landscape]
```
