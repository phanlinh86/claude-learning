# Bloop's Reef Reel: mechanics

Files: `game/js/rng.js`, `world.js`, `weather.js`, `bot.js`. Contract: `docs/DESIGN.md` §5.
Tests: `node tests/unit/run.js` (39 tests, about 6 s). Pacing: `node tests/sim/pacing.js [seeds] [minutes]`. Player models: `node tests/sim/playtest.js main|level1|exploit [--n N]` (results in `tests/sim/results/`).

All motion runs in fixed sub-steps of **1/120 s**. Every moving object stores `prevX/prevY` at the start of each step (the claw, the swimmers and Inky), and `world.alpha` (0..1) is the leftover fraction, so the renderer draws `lerp(prev, cur, alpha)`. A frame longer than 0.25 s is clamped, so a hidden tab never fast-forwards. With the same seed and the same `press`/`release` calls you get the same game, whatever the frame rate (tests check this). The current uses no randomness at all, and Inky uses none either, so neither of them reshuffles the shell and puffer spawns.

Internal ids are kept from the scaffold: `kind:'flake'` = seashell, `kind:'gummy'` = pufferfish, `kind:'fish'` = decorative fish; shell types `berry` pink, `lime` mint, `grape` purple, `gold` golden. `world.taffy` = Bloop's animation state.

## 1. The gentle current (replaces the wind gusts)

The scaffold's gust system (`gustWarn`/`gust` events, `forceGust`, the wind RNG stream, `stats.gusts`) is gone. A real current under the sea doesn't flip in a second, and for a 3–6-year-old a calm, predictable sway is nicer than a surprise.

### 1.1 `world.current` (alias `world.wind`)

```
value = dir_zone · (currentBase + currentAmp · sin(2π · zoneTime / period_zone))
      = dir · (0.35 + 0.25 · sin(2π t / T))        → |value| between 0.10 and 0.60, never 0, never flips within a floor
```

| floor (zone) | dir | period T | strength × (drift and push) | feel |
|---|---|---|---|---|
| 0 cellar | +1 (to the right) | 12 s | 1.0 | slow and calm |
| 1 lobby | −1 | 10 s | 1.0 | a bit livelier |
| 2 library | +1 | 13 s | 0.85 | the quietest |
| 3 rooftop | −1 | 9 s | 1.3 | open water near the surface: the liveliest |

Fields: `value` (what everything reads), `target` (the formula without the blend), `dir`, `period`, `mul` (= strength), `from`/`blend` (floor-change blend), and `warn: 0`, `warnDir`, `strength` so old render code that still reads `wind.warn` sees "no gust coming". `world.wind === world.current` (same object).

**Floor change.** The direction alternates per floor, so on `levelUp` the old value blends into the new formula with a smoothstep over `currentBlend` = 4 s. The largest change in one 1/120 s step (tested across floor changes) is < 0.005, so nothing jumps. `world.currentAt(dt)` returns the value `dt` seconds ahead (blend included); the bot uses it.

### 1.2 The line sways: claw sway (a damped spring)

```
depthFrac = clamp((hook.y − waterTop) / (maxHookY − waterTop), 0, 1)   0 at the hatch → 1 at the bottom
sway*     = current.value · driftMax() · depthFrac · (reel ? 0.5 : 1)      driftMax() = diff.driftMax · strength
swayV    += (ωs² · (sway* − sway) − 2ζωs · swayV) · h                     ωs = 3.2 rad/s, ζ = 0.72
sway     += swayV · h,  clamped to ±(holeX − 60)
hook.x    = holeX + sway
```

Why: the spring has a ≈ 2 s natural period (heavy, watery), lags the current and overshoots ≈ 4% before settling. The target grows with depth, so the deeper the claw, the further it swings. While reeling the line is taut (half sway) and the grabbed shell rides `hook.x`. The claw also leans with its sideways speed. Collisions use `hook.x`. Real numbers: Easy at most ≈ 11 px at the bottom, Normal ≈ 16 px, Hard ≈ 20 px (×1.3 on the rooftop). That is "the line sways", not "the line is blown away".

### 1.3 The current nudges the swimmers

```
own   = vx · boost                     (boost = 1, or up to 1.5 for a puffer Inky shooed)
vxEff = own + current.value · currentPush() · (1 − 0.5 · depthFrac(y))
vxEff = own ≥ 0 ? max(vxEff, 0.4·|own|) : min(vxEff, −0.4·|own|)     a swimmer never stalls or turns round
```

At most 3 px/s on Easy, 5 on Normal, 7 on Hard (×1.3 rooftop): a visible drift, never a fight. Escaping shells and puffed puffers drift with it too.

## 2. The twist: combo + Inky the helper

### 2.1 Combo

* `world.combo` +1 on every Good or Perfect reel tap → event `{type:'combo', combo}`; `stats.maxCombo`.
* Reset to 0 on a slip, an escape or a snap → `{type:'comboBreak', combo}` when the lost combo was ≥ 2.
* A catch does **not** reset it: the combo carries on into the next shell.

### 2.2 `world.helper`

| field | meaning |
|---|---|
| `state` | `'off' \| 'arrive' \| 'help' \| 'leave'` |
| `t` | s in the current state |
| `time` | s of help left (starts at 20, counts down in `arrive` and `help`) |
| `x, y, prevX, prevY` | position (centre of the Inky sprite, logical px), lerp with `world.alpha` |
| `vx, vy` | velocity px/s (continuous) |
| `visits` | visits this game (also `stats.helperVisits`) |
| `side` | −1: Inky floats left of the claw (the reel meter sits right), +1: right (meter mirrored left) |
| `face` | ±1: which way to draw Inky (+1 = facing right). Follows the swim direction; at rest looks at the claw |
| `wave` | 1 during the first 0.5 s of leaving (draw `inky_wave`), else 0 |
| `reason` | why it left: `'time' \| 'break' \| 'over'` |

`world.helping()` is true in `arrive` and `help` (when the effects apply). `world.forceHelper()` (debug `PR.debug.helper()`): Inky arrives now (or the visit is refreshed to 20 s).

**When.** The combo reaching `helperCombo` = 5 while `state === 'off'` → `{type:'helperArrive'}`. Inky leaves when `time` runs out (`reason 'time'`), the combo breaks (slip/escape/snap, `'break'`) or the game is over (`'over'`) → `{type:'helperLeave', reason}`. When Inky leaves, `combo` is set to 0 (so the next visit needs 5 more good taps; no `comboBreak` event for this reset). A floor change does not send Inky away.

**Effects (in `arrive` and `help`).**
* The reel's green zone width becomes `min(0.6, reelWidth × 1.5)` at once (arrival happens on a tap, so the very next zone is wide); when Inky leaves mid-reel the zone narrows back around its centre. The gold Perfect centre keeps its size.
* No snaps: a puffer touching the claw is ignored.
* Puffers within 110 px of the claw are shooed: their vertical speed eases (rate 3/s) toward 70 px/s away from the claw's depth (up if there is no room below, down if no room above), and their own swim speed eases to ×1.5 (`item.boost`), so they hurry past. `{type:'helperShoo', item}` once per puffer (`item.shooed`), `stats.helperShoos`. When Inky is gone or the puffer is clear, the vertical speed relaxes (1.2/s) and the puffer swims on at its new depth.
* Every catch +10: `catch` event `points` includes it, with `bonus: 10` (`bonus: 0` otherwise); `stats.helperBonus`.

### 2.3 How Inky moves

Inky is a mass on a spring that chases a goal point, so its position **and** velocity are always continuous (no teleports, no sudden turns):

```
v += (ω² · (goal − p) − 2ζω · v) · h ;  p += v · h
```

* **arrive (1.2 s):** Inky starts outside the side edge nearest to its spot (60 px out, a little lower). The goal runs along a quadratic Bézier arc (bulging 70 px upward) from there to the spot beside the claw, eased with easeInOutSine; a stiff spring (ω = 10, ζ = 1) tracks it.
* **help:** goal = spot beside the claw = (`hook.x + side·70`, `hook.y − 30`), clamped to the water (`waterTop + 36 … floorY − 40`), plus a bob of `sin(2.4 t) · 6 px`. A soft spring (ω = 4, ζ = 0.75) gives a floaty ≈ 0.4 s lag and a tiny overshoot when the claw stops. `side` is re-evaluated (`hook.x + 220 ≤ W` → −1), so if the meter has to flip sides, Inky swims round smoothly.
* **leave (1.4 s):** a little wave (`wave = 1` for 0.5 s) while the goal starts moving along an arc up toward the hatch level and out through Inky's own side edge (120 px out). Then `off` (Inky is parked off-screen; `prevX/Y` too, so nothing streaks).

Measured with the bot playing (8 s visit): largest move per 1/120 s step 4.8 px (960×540), 6.5 px (1280×540), 6.6 px (560×1212); peak speed ≈ 580–800 px/s on the arcs; largest velocity change per step ≤ 18 px/s (≈ 2200 px/s² peak acceleration). Inky never leaves the water while helping.

## 3. Claw, reel, puffers, scoring (unchanged from the scaffold)

* Claw roam: weight + buoyancy + quadratic drag (`sinkAccel` 900 px/s², `riseAccel` 520 px/s², terminal `sinkTerm`/`riseTerm` per difficulty), a small bounce at the limits, tilt with speed.
* Reel: needle `0.5 − 0.5 cos(π u)` ping-pongs (slow at the ends), green zone jumps ≥ 0.22 after each tap. Perfect = 2 steps (+5), Good = 1 step, slip = ½ step down; 3 slips → escape. Golden shell: needle ×1.15.
* Puffer touch in roam → snap (line −1, 1 s reset, 1.5 s invulnerable), unless Inky helps.
* Points: pink 10, mint 20, purple 30, gold 50; +5 per Perfect; +10 per catch with Inky.
* Floor clear (8 shells, Hard 10) → `levelUp`, +1 line (max 3), puffers swim off. No puffers in the first 10 s of level 0, 4 s on later floors; the puffer interval shrinks ×`gummyGrow` per level and the cap grows every 2 levels (more puffers on later floors).

## 4. CONFIG (top of `world.js`)

### 4.1 New / changed values

| key | value | unit | why |
|---|---|---|---|
| `currentBase`, `currentAmp` | 0.35, 0.25 | — | DESIGN formula: always a little lean, never a flip |
| `currentPeriod` | [12, 10, 13, 9] | s | 9–14 s per floor: slow enough to read, different per floor |
| `currentDir` | [1, −1, 1, −1] | — | alternates per floor |
| `currentZoneMul` | [1, 1, 0.85, 1.3] | × | quiet library, livelier rooftop |
| `currentBlend` | 4 | s | floor change blend (direction flips) |
| `driftMax` easy/normal/hard | 18 / 26 / 34 | px at \|value\| = 1 | DESIGN; real max ≈ 11 / 16 / 20 px |
| `currentPush` easy/normal/hard | 5 / 8 / 11 | px/s at \|value\| = 1 | DESIGN; was `current` in the scaffold (renamed: `world.current` is now the object) |
| `helperCombo` | 5 | taps | the twist |
| `helperTime` | 20 | s | REQUIREMENT |
| `helperZoneMul`, `helperZoneMax` | 1.5, 0.6 | ×, frac | DESIGN |
| `helperBonus` | 10 | pts | REQUIREMENT |
| `helperShooR` | 110 | px | DESIGN |
| `shooSpeed`, `shooBoost`, `shooRate`, `shooRelax` | 70, 1.5, 3, 1.2 | px/s, ×, 1/s, 1/s | a visible turn away (≈ 0.3 s to turn), not a teleport |
| `helperArrive`, `helperLeave`, `helperWave` | 1.2, 1.4, 0.5 | s | DESIGN |
| `helperDX`, `helperDY` | 70, 30 | px | DESIGN (≈ 70 beside, ≤ 40 above) |
| `helperArc`, `helperEdge` | 70, 60 | px | swim arc bulge; start/exit outside the screen |
| `helperBob`, `helperBobRate` | 6, 2.4 | px, rad/s | gentle bob ±6 px, ≈ 2.6 s |
| `helperOmega`, `helperZeta` | 4, 0.75 | rad/s, — | soft follow: floaty, alive, no wobble |
| `helperPathOmega` | 10 | rad/s | tracks the arrive/leave arcs closely (≈ 0.2 s lag) |
| `meterSpan` | 220 | px | same rule as the renderer's reel meter: right of the claw if `hook.x + 220 ≤ W` |
| `fishSchool[3]` | [2, 5] | fish | rooftop: little schools of fish (REQUIREMENT) |

Removed: `gustWarnTime`, `firstGustMin`, `gustMag`, `breeze`, `windOmega`, `windZoneEvery`, `windZoneBoost`, `levelStrength`, `difficulty.*.gustEvery`, `difficulty.*.current`.

### 4.2 Difficulty presets (unchanged except the current)

| key | easy | normal | hard | unit |
|---|---|---|---|---|
| flakesNeeded | 8 | 8 | 10 | shells per floor |
| sinkTerm / riseTerm | 190 / 125 | 230 / 150 | 265 / 170 | px/s |
| flakeR / gummyR | 30 / 16 | 27 / 19 | 24 / 21 | px |
| flakeSpeed | 30–44 | 38–56 | 46–68 | px/s |
| reelWidth (min) | 0.38 (0.30) | 0.30 (0.20) | 0.24 (0.17) | frac of meter, −0.02 per floor |
| perfect | 0.11 | 0.08 | 0.06 | frac |
| needle (+ per floor) | 0.5 (+0.04) | 0.65 (+0.05) | 0.85 (+0.06) | sweeps/s |
| stepsFull | 4 | 5 | 6 | Good taps from the bottom |
| gummyEvery / Min / Max / Cap | 24 / 10 / 1 / 1 | 13 / 5 / 2 / 4 | 8 / 3.2 / 3 / 5 | s, s, alive, alive |

## 5. Weather (`weather.js`)

Same API: `new PR.Weather({width,height,seed})`, `setLevel(zone,{instant})`, `resize(w,h)`, `update(dt,{hookX,hookY,surfaceY,waterTop,wind})` (`wind` = `world.current.value`), `burst(sprite,x,y,n,opts)`, `particles[]`, `ambient`. Cap < 160 (tested on 5 screen sizes with bursts).

| floor | upper band (layer `sky`) | water (layer `back`) | ambient {tint, glow, dark} |
|---|---|---|---|
| cellar | 16 `mote` drifting + 5 `bubble_s` | 16 bubbles + 14 `mote` | warm `rgba(120,85,40,.10)`, 0.25, 0.12 (dim lantern light) |
| lobby | 9 `kelp_bit` + 14 `plankton` | 16 bubbles + 16 `plankton` | none, 0.2, 0 |
| library | 6 `lamp` (glow) + 7 `bubble_s` | 12 bubbles + 14 `sparkle` (glow) | indigo `rgba(40,30,110,.14)`, 0.7, 0.3 (darker, glowing) |
| rooftop | 9 `ray` glints near the top + 12 fast `bubble_s` | 20 quicker bubbles + 8 `ray` | none, 0.1, 0 (bright) |

Motion: everything light drifts with the current **with inertia** (`vx` eases toward `current · push`). Bubbles rise with buoyancy against drag and wobble side to side (`cos(age·wob)`), popping at the top of their band (a short `pop`). Kelp bits are falling leaves: swing angle `θ = A sin(ωt)` (A ≈ 0.55–0.85 rad, `rot = θ`), the sideways glide follows the swing (`dx ∝ θ̇ cos θ`), and they sink faster at the ends of the swing than in the middle. Lamps bob on a slow sine (5–20 px, < 0.5 px per frame) with a tiny tether sway and a glow pulse. Rays fade in and out over 3–6 s with a shimmer. Plankton and sparkles random-walk and twinkle. A moving claw leaves a trail of small bubbles (`front` layer). `ring` is no longer spawned by the ambient system (it is still a valid burst sprite); `heart` bursts get no spin (for Inky).

## 6. Bot (`bot.js`)

Same skill model. The wind-gust prediction is gone; it samples `world.currentAt(t)` every 0.1 s over 12 s to predict where each shell meets the swayed claw column (exact, since the current is a known function of time), using `vx · boost`. While Inky helps with more than 2 s left, the bot ignores puffers (no snaps possible); otherwise it avoids them as before.

## 7. Simulation results (2026-12-03)

`node tests/sim/playtest.js level1 --n 150` (kid models, level 1 only, 900 rounds per model):

| player | diff | clears L1 | L1 s p10/p50/p90 | lines lost in L1 | games with an Inky visit in L1 |
|---|---|---|---|---|---|
| kid 5–6 | easy | 100% | 40 / 49 / 60 | 0.04 | 97–99% |
| kid hesitant | easy | 100% | 52 / 64 / 80 | 0.13 | 79–87% |
| casual adult | easy | 100% | 42 / 53 / 69 | 0.01 | 100% |
| kid 5–6 | normal | 100% | 40 / 53 / 69 | 0.31 | 81–87% |
| casual adult | normal | 100% | 39 / 48 / 63 | 0.05 | 100% |

Level 1 is easy for a 6-year-old model on Easy: every round clears it in about 50 s, almost never loses a line, and Inky shows up in nearly every first floor.

`node tests/sim/playtest.js main --n 12 --min 10` (landscape, 10 min, current on):

| player | diff | level s p10/p50/p90 (L1–4) | game over in 10 min | games with ≥ 1 Inky visit | Inky visits / 10 min | first visit s p50 | Inky on screen |
|---|---|---|---|---|---|---|---|
| kid 5–6 | easy | 38 / 50 / 67 | 0% | 100% | 12.9 | 27 | 36% |
| kid hesitant | easy | 55 / 77 / 112 | 17% | 100% | 6.9 | 46 | 16% |
| casual adult | easy | 40 / 52 / 73 | 0% | 100% | 16.6 | 24 | 53% |
| casual adult | normal | 42 / 53 / 65 | 0% | 100% | 16.1 | 17 | 50% |
| kid 5–6 | normal | 48 / 63 / 82 | 92% | 100% | 8.6 | 39 | 17% |
| bot 0.50 | normal | 47 / 63 / 91 | 0% | 100% | 10.7 | 20 | 23% |
| casual adult | hard | 50 / 69 / 92 | 42% | 100% | 13.9 | 14 | 33% |

* Floors take ≈ 45–90 s for the intended players (median 50–65 s); only very weak models on Hard go slower.
* Inky shows up in **every** casual-adult Normal game (first visit after ≈ 17 s) and in every 5–6-year-old Easy game; for skilled players Inky is around about half the time, which makes the reward feel generous without being permanent (one slip sends Inky home).
* The current is gentle: on vs off (`NOWIND` variant) changes level time, snaps and escapes by about the noise of the sim (e.g. casual adult Normal 53 s vs 51 s, snaps/level 0.24 vs 0.28).
* `node tests/sim/pacing.js 6 10`: bot 0.75 on Normal clears 12.7 floors in 10 min, 46 s per floor, 0 game overs; bot 0.5 on Hard 3.5 floors, 1/6 game over.
* Unit suite: 10 simulated minutes of world + bot + weather run in ≈ 0.5 s; particles peak at ≈ 120 (< 160).

No CONFIG changes were needed after the sims: the spec values (combo 5, 20 s, ×1.5) already give the intended frequency.
