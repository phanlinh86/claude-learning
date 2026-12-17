# Pim's Leaf Factory: Mechanics

Code: `game/js/rng.js`, `world.js`, `weather.js`, `bot.js`. Tests: `node tests/unit/run.js` (33 tests, about 7 s).
High-speed playtest: `node tests/sim/run.js --runs 40` (about 90 s on 2 cores; `tests/sim/results/summary.md`, `baseline.md`, `noChords.md`, `compare.md`), `node tests/sim/playtest.js --runs 30 --only baseline` (about 60 s; `results/playtest.md`), quick sweeps with `node tests/sim/tune.js normal '{}' kid,kid6,casual 40` and `node tests/sim/sweep.js 20 baseline,easyStep6`.
The contract is `DESIGN.md §5`. This file has the numbers, the formulas and the small additions.

## 1. Clock and simulation
- `update(dt)` clamps dt to 0..0.5 s and runs fixed sub-steps of `cfg.step = 1/120 s`. Leftover time stays in `w._acc`.
- `songTime` starts at `−readyBeats·beatLen` (count-in, state `'ready'`). **`w.readyBeats = max(cfg.readyBeats 4, flightBeats + 1)`**, so the first leaf (landing on beat 0) is always puffed during the count-in (Sunset/Night: 5-beat count-in, one silent beat before "3"). At 0 the first downbeat plays, `count {n:0}` ("Go!") fires and the state becomes `'playing'`.
- **Tap time** = `songTime + _acc + offset`: the real time of the call between two sub-steps plus the timing-offset setting.
- **Render**: leaves: `w.notePos(note, w.songTime + w._acc)` every frame (closed form, pure, no interpolation needed). Pim: `pos = _ppos + (pos − _ppos)·(_acc / step)` and the same for `scale` with `_pscale`.
- **Determinism**: the chart of level *i* depends only on `(seed, i, difficulty config)`. Same seed + same taps at the same sub-steps → same events, score, leaf paths (tested, also for different dt partitions). The flutter phase and the miss kick use a hash of `(seed, note.id)`, not the RNG stream.

## 2. The leaf fall (the motion)
Play box P: x 0..1 left→right, y 0..1 top→bottom (y down). `GEOM.launch = (0.50, 0.12)` (Bolt's chute), pads at y 0.84 (x 0.22 / 0.50 / 0.78, half width 0.08), `deckY 0.97`, `top 0.02`, `pimDx 0.095`.

A leaf puffed at `tLaunch = time − T` (T = `w.flight = flightBeats·beatLen`), τ = t − tLaunch, u = τ/T:

**Vertical: gravity with linear air drag** `y'' = g − k·y'`, `y(0) = launch.y`, `y'(0) = v0 = −popUp`:
```
y(τ)  = y0 + vt·τ + (v0 − vt)·(1 − e^(−kτ))/k          vt = g/k  (terminal speed)
y'(τ) = vt + (v0 − vt)·e^(−kτ)
vt solved so that y(T) = pad.y:   vt = (Δy − v0·E) / (T − E),   E = (1 − e^(−kT))/k,   Δy = 0.72
```
The leaf pops up 0.014–0.026 P out of the chute, then reaches 95 % of its terminal speed after 0.9–1.35 s and floats down at an almost constant speed: in the last third of the fall the speed changes by < 5 % and it lands at ≈ vt (tested). It floats, it doesn't drop.

**Horizontal: drift + beat-locked pendulum sway**
```
x(τ)  = launch.x + (pad.x − launch.x)·u_y  +  A·sin(π·t/beatLen)·env(u)        u_y = (y − y0)/Δy,  t = song time
env(u) = sin²(π·u/swayEnd)  for u < swayEnd (0.8),  else 0
```
- The base path follows the same normalised fall profile as y, so it is the straight chute→pad line (with the tiny pop it starts by moving a hair away from the pad).
- `sin(π·t/beatLen)` is zero on **every beat of the song**, so the leaf crosses its centre line exactly on each beat, swinging the other way after each one ("tick … tock …"), one full swing every 2 beats. The phase uses the song time, not τ, so leaves landing on half-beats still tick on the beats.
- `env` is 0 with zero slope at both ends; the sway peaks around u = 0.4, is ≤ 25 % of A at u = 2/3 and exactly 0 for the last 20 % of the fall: **the final third is calm** and the leaf lands exactly on the pad centre. In the last quarter its x is always clearly nearest its own pad (tested for every leaf of 16 levels × 2 diffs × 2 seeds).
- Stays inside x ∈ [0.04, 0.96] (actual: 0.12..0.88) and y ≥ top.

**Rotation**: pendulum tilt from the sway velocity `vs = dx_sway/dτ`, smoothly bounded, plus a small flutter:
```
rot = tiltMax·tanh(tiltK·vs / tiltMax) + flutter·(1 − 0.7u)·sin(2π·flutterHz·τ + φ_id)
```
(max |rot| seen: dawn 0.53, noon 0.59, sunset 0.69, night 0.64 rad). `notePos` also returns `swing = sin(π·t/beatLen)·env(u)` (−1..1, = sway / A) for the renderer's flip / squash.

`note` fields set by `_launch`: `tLaunch, T, bl, x0, y0, dx, dy, k, vt, v0, g, A, fph` and the landing velocity `vx, vy` (P/s; the sway is 0 there) that the `hit` event carries.

### Shifts and laps
`PB.World.physics(tod, lap, cfg)` → `{bpm, beatLen, flightBeats, flight, drag, sway, popUp, g, vt}`; `PB.LEVELS[i].flight / .vt / .g` hold the lap-0 values.
- `bpm = base + min(lapBpm·lap, lapBpmMax)` = +8 per lap, capped at +24 (lap 3+).
- `flightBeats` = the shift's base, raised while `flightBeats·beatLen < minFlight (0.9 s)` (never needed up to the cap; tested by forcing it).
- k and A stay per shift; vt (and g = k·vt) is re-solved → later laps fall a little quicker, same picture.

| shift | bpm | flightBeats | drag k (1/s) | sway A (P) | why |
|---|---|---|---|---|---|
| Dawn Shift | 84 | 3 | 3.2 | 0.055 | calm reference fall |
| Noon Shift | 92 | 3 | 3.6 | 0.060 | busier: stiffer air, quickest fall |
| Sunset Shift | 100 | 4 | 2.6 | **0.090** | the fan breeze: lightest drag (floatiest pop, slowest to terminal speed) and the widest sway |
| Night Shift | 104 | 4 | 3.0 | 0.070 | long glowing falls |

| lap | Dawn | Noon | Sunset | Night |
|---|---|---|---|---|
| 0 | 84 BPM, 2.14 s, vt 0.441 | 92, 1.96 s, 0.475 | 100, 2.40 s, 0.410 | 104, 2.31 s, 0.412 |
| 1 | 92, 1.96 s, 0.491 | 100, 1.80 s, 0.524 | 108, 2.22 s, 0.450 | 112, 2.14 s, 0.449 |
| 2 | 100, 1.80 s, 0.542 | 108, 1.67 s, 0.574 | 116, 2.07 s, 0.491 | 120, 2.00 s, 0.488 |
| 3+ | 108, 1.67 s, 0.595 | 116, 1.55 s, 0.625 | 124, 1.94 s, 0.532 | 128, 1.88 s, 0.527 |

(vt in P/s; g = k·vt is 1.07–2.25 P/s².) Leaves in the air at once (max): Normal 4–6 on day 1, up to 8 on Sunset/Night of day 2.

### Missed leaf: skid → flutter down → settle → fade (`notePos` after `time` for any leaf not caught)
Starts **at landing** (on the beat), also while the leaf is still `'live'` in the late good window; an early-missed leaf keeps falling to the pad first. Caught leaves: `vis false` from the moment of the hit. Cached per note in `_missOf(n)` (alias `_bounceOf`). s = time since landing:
1. **Skid** along the pad top: `x = pad.x + sgn·kick·(1 − e^(−kx·s))/kx` (kick U(0.45, 0.6) P/s seeded, kx = 3.5/s; direction seeded 50/50, flipped if the slide would leave x ∈ [0.05, 0.95]), with a little hop `y = pad.y − 4·hop·q(1 − q)` (hop 0.025, q = s/s1) until it reaches the rim at `s1 = −ln(1 − padHalfW·kx/kick)/kx` (0.18–0.28 s). It tips `missTip` (0.6 rad) toward the skid.
2. **Flutter down**: the same drag fall as in flight (same k and vt) from pad.y, starting with the hop's downward speed `4·hop/s1`, plus a damped sway `0.02·sin(ω s')·e^(−s'/0.35)` (≈ 2.4 Hz); tilt from the sway velocity. Touchdown on `deckY` 0.41–0.62 s after landing (Newton solve, cached).
3. **Settle**: on the floor x slides out its last bit (`e^(−10 s)`), rot eases to 0 (flat) with `e^(−8 s)`. It rests 0.10–0.16 P beside the pad centre (always off the pad).
4. **Fade**: alpha 1 until 0.95 s after landing, linear to 0 at 1.3 s, `vis false` after.
Continuous (no jumps), in the box, on the floor and flat before it fades (tested on all shifts, laps 0 and 3).

## 3. Chart generator (`_genChart`, seeded by `mix(seed, level)`) — unchanged from the fork
1. `bars = round(songSec / barLen) + lapBars·lap`, capped at `floor(songMaxSec / barLen)`. `songLen = (bars−1)·4·beatLen + beatLen` (≈ 58 s on day 1, ≈ 67–69 s later; ≈ 61–66 s wall time per cleared shift incl. count-in and the cleared moment).
2. Bar 0: one leaf on beat 1. Shift 1 bar 1: two leaves. Other levels: bar 1 ≤ 3 leaves. Last bar: one leaf on beat 1, pitch 7 ("ta-da").
3. Other bars: density `densStart[shift] + densLap·lap` ramping by `densRamp`, 8-bar phrases, one of 25 one-bar patterns with roles `A` (main pad) / `B` (partner pad).
4. **Pads**: `B` is a neighbour of `A` while `level < wideFrom` (Normal/Easy shift 1); a new bar moves at most one pad from the previous leaf → **shift 1 never jumps left ↔ right** (the pads are 0.28 P apart now). No 0.25 s pad change on Normal/Easy.
5. Pitch: random walk on degrees 0..7, the right pad leans up, downbeats snap to 0/2/4/7.
6. `kind`: `'gold'` with `goldChance` 5 % (not in bars 0–1 or the last bar), else `'leaf'`.
7. `minGap` filter; **chords** from level `chordsFrom` (Normal 4 = Dawn of day 2, Hard 1, Easy never).

| shift (lap 0) | BPM | song | Easy leaves | Normal leaves | Hard leaves | Normal chords |
|---|---|---|---|---|---|---|
| Dawn | 84 | 57.9 s | 34 | 43 | 57 | 0 |
| Noon | 92 | 58.0 s | 40 | 52 | 84 | 0 (Hard 8) |
| Sunset | 100 | 58.2 s | 55 | 65 | 100 | 0 (Hard 7) |
| Night | 104 | 58.3 s | 65 | 74 | 112 | 0 (from day 2: 6–9) |

## 4. CONFIG (`PB.CONFIG`, per-difficulty overrides in `PB.DIFFICULTY`)
| key | Normal | Easy | Hard | unit | why |
|---|---|---|---|---|---|
| `step` / `maxDt` | 1/120 / 0.5 | | | s | fixed sub-step; a hidden tab can't run a whole song in one frame |
| `readyBeats` | 4 | | | beats | minimum count-in (raised to flightBeats + 1) |
| `clearedTime` | 2.6 | | | s | "shift cleared" moment, then the clock spins to the next shift |
| `lapBpm` / `lapBpmMax` | 8 / 24 | | | BPM | each new day a bit faster, capped so endless play stays playable |
| `minFlight` | 0.9 | | | s | minimum time in the air (flightBeats grows on fast laps) |
| `popUp` | 0.28 | | | P/s | the upward puff out of the chute (pop of 0.014–0.026 P) |
| `swayEnd` | 0.8 | | | × flight | sway is 0 after this fraction → calm, straight last 20 % |
| `tiltK` / `tiltMax` | 2.2 / 0.7 | | | rad·s/P, rad | pendulum tilt from the sway velocity, bounded (tanh) |
| `flutter` / `flutterHz` | 0.12 / 2.2 | | | rad, Hz | small extra wobble, fades to 30 % by landing |
| `missKick` / `missDragX` | [0.45, 0.6] / 3.5 | | | P/s, 1/s | skid speed and its decay (slide 0.13–0.17 P: off the pad, never onto the next one) |
| `missHop` | 0.025 | | | P | little hop before the rim |
| `missSway` / `missSwayHz` / `missSwayDecay` | 0.02 / 2.4 / 0.35 | | | P, Hz, s | damped flutter while it falls to the floor |
| `missTip` | 0.6 | | | rad | tips over the rim |
| `missFade` | [0.95, 1.3] | | | s | fade window after landing (it is on the floor by 0.62 s) |
| `songSec`, `lapBars`, `songMaxSec` | 60, 4, 75 | | | s, bars | about a minute per shift |
| `minGap` | 0.24 | 0.5 | 0.18 | s | no two landings closer (chords exempt) |
| `eighthsFrom` | 1 | 99 | 0 | level | Normal shift 1 is quarters only |
| `crossEighths` | false | false | true | | pad-jumping eighths only for adults |
| `wideFrom` | 1 | 1 | 0 | level | shift 1: a bar's two pads are neighbours |
| `maxDensity` | 6 | 4 | 6 | leaves/bar | |
| `densStart`, `densRamp`, `densLap` | [1.5,1.8,2.1,2.4], 1.2, 0.4 | [1.2,1.4,1.8,2.2], 0.8, 0.3 | [2.2,2.8,3.2,3.6], 1.4, 0.4 | leaves/bar | gentle start, ramp within and across shifts (fork playtest values) |
| `repeatChance`, `laneKeep` | 0.35, 0.55 | | | p | call-and-response, calm runs |
| `goldChance` / `goldMul` | 0.05 / 3 | | | p, × | rare golden leaf |
| `chordsFrom` / `chordChance` | 4 / 0.12 | 99 | 1 / 0.16 | level / p | two-leaf chords from day 2 (Hard shift 2), never Easy |
| `perfectWin` / `goodWin` / `earlyWin` | 0.075 / 0.17 / 0.34 | 0.10 / 0.22 / 0.34 | 0.055 / 0.09 / 0.28 | s | DESIGN §5.1; goodWin at size 1 |
| `sizeWin` | 0.008 | | | s / size | Pim's belly: goodWin + 8 ms per size above 1 (perfect unchanged) |
| `oneButton` | false | **true** | false | | Easy: any tap catches the next leaf |
| `wrongLaneMiss` | true | false | true | | a tap on an empty pad while another pad's leaf is in the good window misses that leaf |
| `grooveStart`, `perfectGain`, `goodGain` | 0.6, 0.035, 0.02 | | | meter | |
| `missCost` | 0.07 | 0.035 | 0.13 | meter | also early and wrong-pad misses |
| `firstLevelCostMul` | 0.57 | 1 | 1 | × | Normal shift-1 miss costs 0.04: very winnable for a 6-year-old |
| `emptyCost` | 0.02 | 0 | 0 | meter | × firstLevelCostMul, level index 0 only (anti-metronome) |
| `grooveFloor`, `grooveFloorLevels` | 0, 0 | 0.05, 1 | | | Easy shift 1 cannot be lost |
| `grooveLow` | 0.25 | | | meter | `groovelow` warning |
| `comboStep`, `multMax`, `comboBreakMin` | 10, 4, 5 | 4 | 8 | catches | grow every N in a row (Easy 4, Normal 8, Hard 10; playtest 2026-12-17); sizes 1..4 |
| `shrinkAfter` | 1 | 2 | 1 | misses | misses in a row that shrink Pim one size (Easy: only the 2nd miss in a row) |
| `perfectPts`, `goodPts`, `clearBonus` | 100, 50, 1000 | | | points | bonus = round(groove·1000)·(1 + lap) |
| `pimOmega`, `pimZeta` | 44, 0.68 | | | rad/s, — | lane spring at size 1: ≈ 5 % overshoot, 90 % in ≈ 0.06 s, settled ≈ 0.13 s |
| `growScale` | 0.15 | | | × / size | scale 1.00 / 1.15 / 1.30 / 1.45 |
| `growOmega`, `growZeta` | 19, 0.6 | | | rad/s, — | scale spring: ≈ 9 % overshoot of the step, settles (±2 %) in ≈ 0.35 s |
| `tapTime`, `tapFirst` | 0.18, 0.08 | | | s | tap frame |
| `happyStreak`, `happyTime` | 3, 0.5 | | | n, s | 3 perfects in a row → happy |
| `oopsTime` | 0.45 | | | s | `pim.oops` after a miss |
| `puffTime` | 0.25 | | | s | Bolt's `puff` frame |

## 5. Judging, spark meter, combo, score
- **Hit**: the earliest live leaf on the tapped pad (any pad for −1) with |err| ≤ `goodWinNow()` = goodWin + sizeWin·(size − 1); perfect if ≤ perfectWin.
- **Early miss** (anti-spam): no hit, but a live leaf on that pad lands between goodWinNow and earlyWin after the tap → missed early.
- **Wrong pad**: a pad tap that judges nothing while another pad has a live leaf within ±goodWinNow misses that leaf.
- **Empty tap**: `empty`; costs `emptyCost × firstLevelCostMul` on level index 0 (Normal only).
- **Untapped**: `miss` on the first step with `songTime > time + goodWinNow`.
- **Chords**: two taps catch both; `stats.chords` counts chords where both leaves were caught.
- Spark meter: start 0.6, perfect +0.035, good +0.02, miss −missCost (×0.57 on Normal shift 1). Clamped 0..1; Easy ≥ 0.05 on shift 1. 0 → `'dead'` once.
- Points = `(100 | 50) × size × (golden ? 3 : 1)`.

## 6. The twist: Pim grows
- `pim.size` (1..4) **is** the multiplier: `w.mult === pim.size` always.
- Every `comboStep` (Easy 4 / Normal 8 / Hard 10) catches in a row → `size + 1` (≤ 4) and a `grow {size}` event (after the `hit` event of the N-th catch).
- A miss (late, early or wrong pad) → `combo = 0` and `size − 1` (≥ 1); events in this order: `combobreak {combo}` (if combo ≥ 5), `miss`, `shrink {size}` (only if the size changed). On Easy (`shrinkAfter` 2) only the second miss in a row shrinks him; a catch resets that count. To grow again Pim needs another `comboStep` in a row.
- Pim keeps his size from one shift to the next (like the combo); `reset()` sets size 1.
- **Scale spring**: `scale'' = −ω²(scale − target) − 2ζω·scale'`, target `1 + growScale·(size − 1)`, ω 19, ζ 0.6, integrated exactly per sub-step (`PB.World.springStep`). A step overshoots by ≈ 9 % of the step (3–15 % tested) and settles in ≈ 0.35 s; `pim._pscale` is saved at each sub-step for interpolation.
- **Heavier when bigger**: the lane spring uses `ω = pimOmega / scale`. With a spring of fixed stiffness ω ∝ 1/√m; Pim's mass grows with his area (∝ scale²), so ω ∝ 1/scale. ζ is unchanged → same overshoot, but size 4 takes ≈ 1.45× longer to glide between pads (90 % in ≈ 0.09 s, settles ≈ 0.19 s; tested).
- **Belly window**: goodWin + 8 ms per size above 1 (Normal: 0.170 / 0.178 / 0.186 / 0.194 s). `_songEnd` uses the size-4 window so the last leaf is always judged.
- Stats: `stats.grows`, `stats.shrinks`, `stats.maxSize`.

## 7. Pim and Bolt
- `pim.lane` = the pad of the last tap; with lane −1 (Easy) the pad of the leaf it judged. `pos` (0..2, may overshoot by ≈ 0.05) follows the under-damped lane spring. Fields: `lane, pos, _ppos, vel, frame, tapT, happy, sleepy, oops, size, scale, _pscale, svel`. `w.kit` is an alias of `w.pim`.
- `pim.frame`: sleepy (dead) > tap (first 0.08 s after a tap) > happy (0.5 s after the 3rd perfect in a row, or while `'cleared'`) > tap (< 0.18 s) > idle.
- `bolt = {frame: 'idle'|'puff', puffT}`: `puff` for 0.25 s after each `puff` event (chords puff two leaves in the same step).

## 8. Weather (`PB.Weather`)
Fixed 1/60 s steps → deterministic for any dt partition. Ambient counts scale with screen area (×0.6–1.5). Ambient budget 108, fx 40, hard cap 150 (< 160); tested at 960×540, 1280×540, 560×1600, 720×1600, 960×960, 320×480 with burst spam, resizes and hand-overs.
`resize(w, h, {deckY, pipes})`, `update(dt, {beat, pipes})`. `pipes` = `[x, …]` or `[{x, y}, …]` in px: the pipe tops the Noon steam rises from (numbers use y = 0.45·h); without it 4 vents at x = 0.07 / 0.25 / 0.75 / 0.93·w, y = 0.45·h.

| shift | particles (motion) | ambient |
|---|---|---|
| 0 Dawn | `mote` dust in 3 sun beams (back + front, Brownian + spring to the beam); `spark` × 4 (waits 1–4 s, then a tiny ballistic spark: up 90–160 px/s, gravity 420 px/s², drag, 0.45–0.8 s); warm `dot`s | pink tint 0.06; `shafts` |
| 1 Noon | `steam` × 12 (waits 0.2–1.8 s at a vent, rises at 60–95 px/s easing to a buoyant 22 px/s, sways, grows ×0.5 → ×2.3, fades in 12 % / out); `mote` drift; `dot`s | warm-white 0.03 |
| 2 Sunset | `leaf` breeze back + front (blown in from the left at 40–100 px/s, pendulum `θ = A·sin φ`, sinks fastest at the bottom of the swing, tumbles); gold `mote`s and gold `dot`s | orange 0.08, glow 0.15 |
| 3 Night | `star` (back, twinkle in place); `firefly` back + front (lazy wander, Gaussian blink every 2.2–4 s); `dot`s | navy 0.16, glow 1 |

Speeds in px are for a 540 px tall canvas and scale with height (×h/540) for steam and sparks.
- `pulse()` (or an integer crossing of `env.beat`): size +12 % and a 3 px bob, decaying over ≈ 0.25 s.
- `burst(sprite, x, y, n, opts)`: `sparkle, star, note, confetti, dot, leaf, firefly, mote, steam` (rises and grows), `spark` (falls fast, spins), `bolt` (a little nut: gravity 700 px/s², spins); aliases `feather/fluff → leaf`, `pollen → mote`, `puff → steam`, `nut → bolt`; unknown → `sparkle`. Removed: `drop`, `splash`, `butterfly`.

## 9. Bot and player models
- `PB.Bot`: plans each leaf 0.6 s ahead and taps with `offset = plannedTime − now`. Skill 1 = always perfect; else σ = 0.10·(1−skill) s, skip 0.3·(1−skill)², wrong pad (a neighbour) 0.12·(1−skill). It never reads the windows, so the size window simply helps it like a human.
- `tests/sim/players.js`: human models `toddler3`, `toddler`, `kid4`, `kid` (4–6), `kid6`, `kid6n` (sway + chords), `casual`, `veteran`, `camper` (middle pad only), fall readers `floatyReader` (long falls hard), `heavyReader` (short falls hard), `beatReader` — they only notice a leaf after its puff; new knobs `swayWrong` / `swaySigma` scale the wrong-pad rate / timing noise with the shift's sway A. Exploits `spamBoth / spamAlt / spamOne / spamFast`, `mashSlow(Both)`, `beatBoth / beatOne` (metronome), `puffAll / puffLane / puffOne` (tap when Bolt puffs), `idle`.

## 10. High-speed playtest headline (`tests/sim/results/`, 2026-12-17)
`node tests/sim/run.js --runs 40` and `node tests/sim/playtest.js --runs 30`, max 8 shifts (two days):

| player | clear shift 1 | clear a whole day (4) | clear 8 | accuracy | mean size / max size | s per cleared shift |
|---|---|---|---|---|---|---|
| Easy toddler 3 | 100 % | 0 % | 0 % | 33–36 % | 1.00 / 1.1 | 61 |
| Easy toddler 3–4 | 100 % | 43–50 % | 7 % | 51 % | 1.00 / 1.4 | 63 |
| Easy kid 4 | 100 % | 100 % | 87 % | 60–63 % | 1.02 / 2.0 | 66 |
| Easy kid 4–6 | 100 % | 100 % | 100 % | 73 % | 1.12 / 2.7 | 66 |
| Normal kid 4–6 | 95–97 % | 0 % | 0 % | 54 % | 1.0 / 1.2 | 61 |
| **Normal kid 6 (Dawn on Normal)** | **100 %** | 75–83 % | 43 % | 72–74 % | 1.09 / 2.6 | 65 |
| Normal kid 6 (sway + chords) | 100 % | 50–60 % | 0–10 % | 69 % | 1.05 / 2.2 | 64 |
| Normal casual adult | 100 % | 100 % | 100 % | 92 % | 2.2 / 4.0 | 66 |
| Hard casual adult | 98 % | 50 % | 20 % | 83 % | 1.3 / 3.1 | 64 |
| Hard rhythm veteran | 100 % | 100 % | 100 % | 98 % | 3.6 / 4.0 | 66 |
| Normal / Hard spam all pads, metronome all pads, puff tapper, idle | 0 % | | | | | |
| Easy idle | 100 % (unlosable) | 0 % | | | | 61 |

- Every PB.Bot skill ≥ 0.3 clears 8 shifts on Normal; skill 1 clears 8 shifts all-perfect on all difficulties (unit test).
- Pacing: ≈ 58 s songs on day 1 (61–66 s wall time per shift incl. count-in + cleared moment), ≈ 68 s on day 2.
- Known soft spot (same as the fork): `normal · camper` (middle pad only) clears shift 1 in 87 % thanks to the halved shift-1 miss cost, then always fails shift 2.
- **Resolved 2026-12-17 (lead + playtest)**: Easy `comboStep` 4 + `shrinkAfter` 2, Normal 8, Hard 10 — see `docs/reports/playtest.md`. The original note: with `comboStep` 10 the twist is rarely seen by small kids — Easy kid 4 averages 2.8 grows per 8-shift run (size > 1 only ~2 % of the time), Normal kid 6 about one grow per shift and back down soon after. Sweep (`tests/sim/sweep.js`, 25 runs): Easy `comboStep: 6` → kid 4 15 grows per run, max size 2.9; kid 4–6 31 grows, max 3.8; survival unchanged. A per-difficulty `comboStep` (e.g. Easy 6) would make "Pim grows" visible for 3–5-year-olds; the UI text would then need to say "every few in a row".

## 11. For the integrator: names that changed (fork → this game)
- Events: `toss` → **`puff {id, lane, kind}`**; `multup {mult}` → **`grow {size}`**; new **`shrink {size}`**; `level` gains `todKey, shift, flight, sway, drag`, loses `grav, gravKind`; `hit` gains `size` (`vx, vy` = leaf velocity at landing).
- World: removed `w.grav, w.gravKind, w.apexY`, `PB.World.solveK`, `note.g`'s meaning (now k·vt); new `w.todKey, w.sway, w.drag, w.vt, w.g, w.popUp, w.goodWinNow()`; `w.bolt.tossT` → `w.bolt.puffT`, frame `'toss'` → `'puff'`; `pim.size, pim.scale, pim._pscale, pim.svel`; `stats.grows / shrinks / maxSize`.
- Config: removed `spinK, rimRest, deckRest, deckBounces, deckFric, rollDrag, tossTime`; new `popUp, swayEnd, tiltK, tiltMax, flutter, flutterHz, missDragX, missHop, missSway*, missTip, sizeWin, growScale, growOmega, growZeta, puffTime`; `minFlight` 0.75 → 0.9, `missKick` / `missFade` re-valued.
- GEOM: `pimY` removed, `pimDx` added; new launch/pads/padHalfW.
- LEVELS: `{key, name, shift, bpm, flightBeats, drag, sway}` (+ lap-0 `flight, vt, g`); removed `floor, gravKind, apexY, grav`.
- Weather: `update(dt, {beat, pipes})` (`grav, kitX, kitY` ignored), sprites `steam, spark, bolt` added, `drop, splash, butterfly` removed.
