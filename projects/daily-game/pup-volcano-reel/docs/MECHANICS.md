# Gizmo's Apple Splash: mechanics

Files: `game/js/rng.js`, `world.js`, `weather.js`, `bot.js`. Contract: `docs/DESIGN.md` §5.
Tests: `node tests/unit/run.js` (43 tests, about 5 s). Pacing: `node tests/sim/pacing.js [seeds] [minutes] [--set '{…}'] [--tag x]`. Player models: `node tests/sim/playtest.js main|level1|exploit [--n N] [--set '{…}']`. Results (md + json) go to `tests/sim/results/`.

All motion runs in fixed sub-steps of **1/120 s**. Every moving thing stores its previous position at the start of each step (`hook`, `items[]` and `tosses[]` keep `prevX/prevY`, Gizmo's hop keeps `taffy.prevHop`). `world.alpha` (0..1) is the leftover fraction, so the renderer draws `lerp(prev, cur, alpha)`. A frame longer than 0.25 s is clamped, so a hidden tab never fast-forwards. The same seed and the same `press`/`release` calls give the same game at any frame rate (tested). The current and gravity use **no randomness**, so they never reshuffle the apple and crab spawns.

Internal ids are kept from the scaffold: `kind:'flake'` = apple (`berry` red, `lime` green, `grape` yellow, `gold` golden), `kind:'gummy'` = Snippy crab, `kind:'fish'` = decorative fish, `world.taffy` = Gizmo.

## 0. What the renderer reads (new in this game)

| field / event | meaning |
|---|---|
| `world.gravity = {value, target, from, blend}` | `value` (×, 1 = normal) is what everything uses and what the gauge needle shows. `target` = this floor's gravity, `from` = value when the floor began, `blend` 0..1 progress of the 2.5 s smoothstep |
| `world.gravityAt(dt)` | gravity `dt` s from now (pure; for the bot) |
| event `{type:'gravityShift', from, to}` | emitted right after every `levelUp` (and after `gotoLevel`) |
| `world.tosses[]` | `{type, item, x, y, prevX, prevY, vx, vy, rot, vr, t, T, G, …}`: apples flying to the basket. Draw at `lerp(prev, cur, alpha)`, rotated by `rot` |
| event `{type:'toss', item, x, y, T}` | a toss starts (at the same time as `catch`): whoosh |
| event `{type:'tossLand', item, x, y, appleType}` | the apple drops into the basket rim (`x, y` = `layout.basketX/basketY`): thunk + `leaf` burst. The toss is removed then |
| `layout.basketX`, `layout.basketY` | basket **bottom centre x** (`holeX − 150`) and **rim y** (`surfaceY − 26`) |
| `taffy.hop`, `taffy.prevHop`, `taffy.hopV`, `taffy.squash` | Gizmo's happy hop: draw at `y − lerp(prevHop, hop, alpha)`; `squash` 0..1 after landing (decays) |
| crab in state `'puffed'` | the popped crab: `puff` 0..1 (bubble pop), then falls with `rot` (spin, rad), `landed` once on the pool bed (then it scuttles sideways off screen) |
| `getState().gravity`, `.gravityTarget`, `.tosses` | for the debug hook |

A caught apple is **removed from `items`** when it is caught and lives in `tosses` until it lands. `catch` events are unchanged (`points`, `bonus: 0`, `item`, `x`, `y`). Removed (Inky): `world.helper`, `helping()`, `forceHelper()`, `helperArrive/helperLeave/helperShoo`, every `helper*`/`shoo*`/`meterSpan` CONFIG key, `stats.helper*`, the +10 bonus, item `boost`/`shooed`, and `catchFly`/`jarDX`/`jarDY`/`catchArc` (replaced by the toss). `world.combo`, `combo`/`comboBreak` events and `stats.maxCombo` stay (a streak stat for the click pitch).

## 1. Gravity per floor (the twist)

```
CONFIG.gravityZone = [1.0, 0.7, 1.3, 0.5]      Lagoon Dock, Banana Loft, Hot-Spring Terrace, Starry Lookout (endless: repeats)
on a new floor:  from = value (also mid-blend), target = gravityZone[zone], blend = 0
every step:      blend += h / 2.5 ;  value = from + (target − from) · smoothstep(blend)
```

The biggest jump (1.3 → 0.5) changes `value` by at most 0.004 per 1/120 s step (smoothstep slope 1.5 · 0.8 / 2.5 / 120), tested < 0.0045. `reset({level})` starts at that zone's value with no blend.

### 1.1 The claw: weight, buoyancy and drag

While held, weight beats buoyancy; when released, buoyancy lifts it. Both are proportional to g. The water's drag is not, so we keep the quadratic drag coefficient constant:

```
sink: a = sinkAccel·g − c_s · v|v|      rise: a = −riseAccel·g − c_r · v|v|      (semi-implicit Euler)
terminal speed  v_t = √(accel · g / c)  →  v_t ∝ g^k with k = ½      (c chosen so v_t(1) = diff.sinkTerm / riseTerm)
spin-up time    v_t / a ∝ g^(k−1) = 1/√g                              hatch free fall: airGravity·g
limit bounce    e = clamp(0.25 / √g, 0.15, 0.36), rest speed 18·√g
```

**Why k = ½.** It is what real physics gives (a body sinking with quadratic drag has v_t = √(m g_eff / c)), so it looks right with no special rules: on 0.5× the claw glides down at 71% speed and takes 1.4× longer to get going; on 1.3× it drops at 114% speed and gets going quickly. We also tried k = 0.35 and 0.65 in the sims (§5.2). Floor times barely move, because most of a floor's time is apples drifting in and reeling, not the claw travelling. So the physical value stays.

| g | claw sink / rise px/s (easy · normal · hard) | spin-up 0→v_t (normal) s | limit restitution |
|---|---|---|---|
| 0.5 | 134/88 · 163/106 · 187/120 | 0.36 | 0.35 |
| 0.7 | 159/105 · 192/125 · 222/142 | 0.31 | 0.30 |
| 1.0 | 190/125 · 230/150 · 265/170 | 0.26 | 0.25 |
| 1.3 | 217/143 · 262/171 · 302/194 | 0.22 | 0.22 |

`world.clawTerms(g)` returns `{sink, rise}` for any g (the bot and the player models use it).

### 1.2 Floaters bob (apples, crabs, fish)

A floater at rest in the water is a buoyant oscillator. The restoring force ∝ g gives ω ∝ √g. The same push from the current lifts it further when it weighs less, so amplitude ∝ 1/g:

```
it.phase += bobRate · √g · h                          (integrated: the bob never jumps when g changes)
it.y      = it.by + sin(it.phase) · bobAmp · clamp(1/g, 0.6, 2.2)
```

| g | apple bob period (base 3.3 s) | apple / crab amplitude (base 5 / 10 px) |
|---|---|---|
| 0.5 | 4.7 s | 10 / 20 px |
| 0.7 | 4.0 s | 7.1 / 14 px |
| 1.0 | 3.3 s | 5 / 10 px |
| 1.3 | 2.9 s | 3.8 / 7.7 px |

Through a 1.3 → 0.5 blend no swimmer moves more than 0.6 px vertically per step (tested). Crabs now spawn between `minHookY + 16` and `maxHookY − 14` (was −6), so a doubled bob never sinks into the pool bed. `world.bobAmpK(g)` / `bobRateK(g)` give the factors.

### 1.3 Escapes and snips

* **Escaping apple** (3 slips): kick up `−(80..100)·g` px/s, then buoyancy `escapeRise·g` = 90·g px/s² against linear drag 0.5/s, so it rises toward ≈ 180·g px/s. A lazy drift up on the Lookout, a quick pop up on the Terrace (tested: the rise ratio between 1.3× and 0.5× ≈ 2.6).
* **Snipped crab**: its bubble pops (`puff` 0→1 over 0.28 s with a tiny upward kick), then the crab, which is heavier than water, **tumbles down**: `a = 260·g − c·v|v|` with terminal `120·√g` px/s (same drag law as the claw), sideways drift decaying 0.8/s, spin `vr` = ±2.5–4.5 rad/s, slowed by 0.6/s. It lands on the pool bed (`floorY − 0.7·r`) with a 0.3 bounce, then `landed = true`, the spin rights itself and it scuttles off sideways at up to 130 px/s (removed off screen, or after 16 s at most).

### 1.4 The toss into the basket

On a catch the apple leaves `items` and becomes a toss from where it hangs under the claw (`x = hook.x`, `y = waterTop − 4`):

```
G = tossG · g = 900·g px/s²        T = clamp(1.0 · g^−0.75, 0.8, 1.6) s
vx = (basketX − x0) / T            vy = (basketY − y0 − ½·G·T²) / T        (solved so it lands exactly in the rim)
x(t) = x0 + vx·t ,  y(t) = y0 + vy·t + ½·G·t²        evaluated in closed form each step → lands exactly (0 px error) at t = T
```

`G·T² ∝ g^−0.5` (changed after visual QA: the first version had the same arc shape on every floor and passed through Gizmo's face), so **the lob is higher and slower when floaty and flatter and quicker when heavy**: apex at 960×540 ≈ y 54 on the Terrace (1.3×, 0.82 s), y 40 on the Dock (1×, 1.0 s), y 19 in the Loft (0.7×, 1.31 s), y 9 on the Lookout (0.5×, 1.6 s, the cap), always on screen and over Gizmo's head before it comes down into the basket. Spin ±5–8 rad/s. At most 4 tosses in the air (a 5th lands the oldest at once; never happens in play). A layout change re-aims tosses in flight at the moved basket. Tested on 960×540, 1280×540 and 560×1212 for every g: the landing is within 2 px of `(basketX, basketY)` (in fact exact).

Note for the renderer: with these numbers the arc passes over Gizmo's shoulder at body height (the basket at `holeX − 150` is just left of Gizmo). Draw tosses **in front of** Gizmo.

### 1.5 Gizmo's happy hop

On a catch (only from the ground): `hopV = 240` px/s, `hopV −= 1400·g·h`, `hop += hopV·h`. Landing sets `squash = |impact| / 240` (≈ 1), which decays with exp(−9 t).

| g | hop height | air time |
|---|---|---|
| 0.5 | 41 px | 0.69 s (a moon hop) |
| 0.7 | 29 px | 0.49 s |
| 1.0 | 21 px | 0.34 s |
| 1.3 | 16 px | 0.26 s |

## 2. The gentle current (unchanged from the scaffold)

`current.value = dir · (0.35 + 0.25 · sin(2π · zoneTime / period))`, periods [12, 10, 13, 9] s, direction alternating per floor, strength ×[1, 1, 0.85, 1.3]. It blends over 4 s on a floor change. It bends the line through a damped spring (ω 3.2 rad/s, ζ 0.72, target `value · driftMax · depthFrac`, half while reeling) and pushes swimmers by `value · currentPush · (1 − 0.5·depthFrac)` (never below 40% of their own speed). `world.wind === world.current`. `world.currentAt(dt)` predicts it.

## 3. Reel, crabs, scoring (unchanged rules)

* Reel: the needle `0.5 − 0.5 cos(π u)` sweeps back and forth (slow at the ends), and the green zone jumps ≥ 0.22 after each tap. Perfect = 2 steps (+5 points), Good = 1 step, slip = ½ step down; 3 slips → escape. Golden apple: needle ×1.15. The reel is the same on every gravity, which keeps it fair for kids.
* A crab touching the claw while roaming → snap (line −1, 1 s reset, 1.5 s invulnerable). Not while the claw falls back in, or for 0.35 s after.
* Points: red 10, green 20, yellow 30, gold 50 (= 5 red); +5 per Perfect.
* Floor clear (8 apples, Hard 10) → `levelUp`, then `gravityShift`, +1 line (max 3), and crabs swim off harmlessly. No crabs in the first 10 s of level 0, 4 s on later floors.

## 4. CONFIG (top of `world.js`)

### 4.1 Gravity twist values

| key | value | unit | why |
|---|---|---|---|
| `gravityZone` | [1.0, 0.7, 1.3, 0.5] | × | DESIGN: normal, floaty, heavy, moon-floaty |
| `gravityBlend` | 2.5 | s | DESIGN; smoothstep (no jump in value or slope) |
| `clawGravityK` | 0.5 | — | real quadratic-drag physics; sims show pacing is insensitive (§5.2) |
| `sinkAccel`, `riseAccel` | 900, 520 | px/s² at g = 1 | weight > buoyancy: sinking feels heavier than floating up |
| `airGravity` | 980 | px/s² at g = 1 | free fall in the hatch |
| `limitBounce`, `bounceMin`, `bounceMax` | 0.25, 0.15, 0.36 | — | restitution 0.25/√g: a softer, longer bounce when floaty, a short thunk when heavy |
| `bobAmpMin`, `bobAmpMax` | 0.6, 2.2 | × | amplitude ∝ 1/g, clamped (DESIGN) |
| `escapeRise` | 90 | px/s² at g = 1 | escaping apple rises ≈ 180·g px/s |
| `snipSink`, `snipTerm` | 260, 120 | px/s², px/s | popped crab: heavier than water, terminal 120·√g |
| `snipSpin`, `snipSpinDrag` | [2.5, 4.5], 0.6 | rad/s, 1/s | a readable tumble |
| `snipWalk`, `snipBounce` | 130, 0.3 | px/s, — | lands, bounces a little, scuttles off |
| `basketDX`, `basketRimUp` | −150, 26 | px | the renderer's basket: bottom centre `holeX − 150`, rim 26 px above `surfaceY` |
| `tossG`, `tossT`, `tossTMin`, `tossTMax` | 900, 1.0, 0.8, 1.6 | px/s², s | T = tossT·g^−0.75: higher, slower lob when floaty |
| `tossSpin`, `maxTosses` | [5, 8], 4 | rad/s, — | spin; bounded |
| `hopV0`, `hopG`, `squashDecay` | 240, 1400, 9 | px/s, px/s², 1/s | DESIGN hop; 16–41 px high |
| `bandWeights[3]` | [0.32, 0.38, 0.30] | frac | **tuned**: was [0.24, 0.36, 0.40]. The Lookout has the slowest claw (0.5×) and is the hardest floor of the loop; fewer deep apples bring its median floor time down 8–10 s on portrait (§5.3) |

### 4.2 Difficulty presets (unchanged)

| key | easy | normal | hard | unit |
|---|---|---|---|---|
| flakesNeeded | 8 | 8 | 10 | apples per floor |
| sinkTerm / riseTerm (at g = 1) | 190 / 125 | 230 / 150 | 265 / 170 | px/s |
| flakeR / gummyR | 30 / 16 | 27 / 19 | 24 / 21 | px |
| flakeSpeed | 30–44 | 38–56 | 46–68 | px/s |
| reelWidth (min) | 0.44 (0.38), −0.01 per floor (playtest: kid 3–5 model) | 0.30 (0.20) | 0.24 (0.17) | frac of meter, −0.02 per floor |
| perfect | 0.11 | 0.08 | 0.06 | frac |
| needle (+ per floor) | 0.42 (+0.02) | 0.65 (+0.05) | 0.85 (+0.06) | sweeps/s |
| stepsFull | 4 | 5 | 6 | Good taps from the bottom |
| gummyEvery / Min / Max / Cap | 24 / 10 / 1 / 1 | 13 / 5 / 2 / 4 | 8 / 3.2 / 3 / 5 | s, s, alive, alive |
| driftMax / currentPush | 18 / 5 | 26 / 8 | 34 / 11 | px, px/s at \|current\| = 1 |

## 5. Weather (`weather.js`)

API: `new PR.Weather({width,height,seed})`, `setLevel(zone,{instant})`, `resize(w,h)`, `update(dt, {hookX, hookY, surfaceY, waterTop, wind, gravity})` (`gravity` = `world.gravity.value`, default 1), `burst(sprite,x,y,n,opts)`, `particles[]`, `ambient`. Fewer than 160 particles at all times (tested on 5 screen sizes up to 720×1600 with heavy bursts; the 10-minute run peaks at ≈ 125).

| floor | upper band (layer `sky`) | water (layer `back`) | ambient {tint, glow, dark} |
|---|---|---|---|
| Lagoon Dock | 16 `mote` sea-spray glints + 5 `bubble_s` | 16 bubbles + 14 `mote` | none, 0.15, 0 (bright morning) |
| Banana Loft | 9 `kelp_bit` leaflets + 12 `plankton` pollen | 14 bubbles + 14 `plankton` | `rgba(150,190,60,.06)`, 0.2, 0.03 |
| Hot-Spring Terrace | 9 `puff` steam + 5 `lamp` tiki lanterns | 12 bubbles + 14 fast vent bubbles (4 vents on the pool bed) | `rgba(255,150,100,.08)`, 0.45, 0.08 |
| Starry Lookout | 14 `plankton` fireflies + 10 `sparkle` star twinkles | 12 bubbles + 14 `sparkle` glints | `rgba(20,30,90,.16)`, 0.7, 0.32 (night) |

Gravity in the particles:
* Bubbles (ambient, vents, claw trail, sky): buoyancy `rise·g` against drag 0.8/s, so rise speed ∝ g (tested ≥ 1.8× faster at 1.3× than at 0.5×). They wobble and pop at the top of their band.
* Leaflets (`kelp_bit`): a falling-leaf pendulum. The swing phase is integrated at `sway·√g` (no jump when g blends) and the drag-limited fall speed is ∝ √g.
* Steam puffs: warm-air buoyancy `rise·g` against drag 1.2/s; they grow and fade near the top.
* Lanterns: the bob phase is integrated at a rate ∝ √g.
* Bursts: `gravity` (px/s², + down, − buoyant up) × g unless `fixedG: true`. `drop` bursts default to drag 0.15 (nearly ballistic), so the fall distance ∝ g (tested ratio 2.6 for 1.3 vs 0.5). New sprite `leaf` for catch / basket bursts.

## 6. Bot (`bot.js`)

Same skill model (reaction floor, Gaussian tap error, re-plan period, crab foresight and margin all scale with skill). With gravity:
* Travel time uses `world.clawTerms(world.gravityAt(0.5))`. The apple's bob at the meeting time uses `bobRateK/bobAmpK(gravityAt(tMid))`.
* Crab bands include the crab's gravity-scaled bob amplitude.
* Crossing times model the claw's real start-up on this floor: the free fall through the hatch (`airGravity·g`), the post-catch hang, the time lost speeding up to terminal (`(v_t − v)² / (2·a·v_t)`, a = accel·g), and turning round (1.5·|v|/a). Without this the perfect bot misjudged the slow start on the 0.5× floor and dove into bobbing crabs (8 snaps there in 32 games; now 6, and at most 3 per 10-minute game, never a game over).
* The braking lead scales 1/√g (the floaty claw stops slower).

## 7. Simulation results (2026-12-19, final CONFIG)

### 7.1 Floor time per gravity, first loop (`node tests/sim/playtest.js main --n 30`, `tests/sim/results/playtest-main.md/.json`)

s p10 / p50 / p90 (share of floors in 45–90 s). Intended players: Easy = 5–6-year-old kid models; Normal = casual adult, bot 0.75; Hard = bot 0.75–1.

| player | diff | size | 1× (Dock) | 0.7× (Loft) | 1.3× (Terrace) | 0.5× (Lookout) |
|---|---|---|---|---|---|---|
| kid 5-6 | easy | land | 42 / 52 / 64 (70%) | 40 / 49 / 64 (72%) | 39 / 48 / 63 (69%) | 39 / 54 / 66 (69%) |
| kid 5-6 | easy | port | 40 / 52 / 61 (67%) | 47 / 55 / 67 (90%) | 43 / 56 / 70 (83%) | 54 / 66 / 81 (93%) |
| kid hesitant | easy | land | 57 / 70 / 96 (83%) | 53 / 64 / 92 (86%) | 67 / 86 / 105 (66%) | 59 / 84 / 137 (64%) |
| casual adult | easy | land | 43 / 52 / 66 (87%) | 43 / 49 / 59 (73%) | 43 / 50 / 62 (83%) | 43 / 51 / 63 (80%) |
| casual adult | normal | land | 41 / 52 / 64 (57%) | 40 / 49 / 62 (80%) | 42 / 48 / 63 (77%) | 41 / 53 / 66 (83%) |
| casual adult | normal | port | 38 / 45 / 55 (47%) | 44 / 55 / 67 (83%) | 46 / 53 / 65 (90%) | 52 / 67 / 78 (97%) |
| bot 0.75 | normal | land | 40 / 44 / 59 (47%) | 35 / 48 / 58 (60%) | 38 / 47 / 56 (63%) | 36 / 49 / 63 (73%) |
| bot 0.75 | normal | port | 37 / 45 / 52 (53%) | 45 / 52 / 63 (87%) | 39 / 46 / 61 (53%) | 48 / 62 / 84 (97%) |
| bot 0.75 | hard | land | 46 / 57 / 70 (90%) | 44 / 62 / 76 (87%) | 57 / 64 / 79 (97%) | 56 / 69 / 95 (90%) |
| bot 0.75 | hard | port | 43 / 57 / 67 (87%) | 53 / 65 / 81 (97%) | 56 / 71 / 89 (93%) | 65 / 83 / 102 (67%) |
| bot 1.00 | hard | land | 44 / 52 / 67 (83%) | 45 / 54 / 73 (90%) | 51 / 60 / 72 (97%) | 51 / 65 / 79 (97%) |
| bot 1.00 | hard | port | 43 / 49 / 61 (83%) | 48 / 61 / 74 (97%) | 50 / 59 / 75 (97%) | 58 / 73 / 98 (83%) |

* Every gravity lands in the 45–90 s band (medians 44–83 s) for its intended players, on landscape and portrait. Medians just under 45 s only happen for strong players on the 1× first floor, which is the same as the scaffold.
* The 0.5× Lookout is the slowest floor (slowest claw + 4th floor of the loop: narrowest zone, fastest needle, most crabs), but not sluggish: +2–16 s over the Dock. The 1.3× Terrace is not slower, but its brisk claw overshoots a little more: a casual adult on Normal takes ≈ 0.6 snaps per Terrace floor against ≈ 0.45 with flat gravity. The kid on Easy is unaffected (0.31 vs 0.30).
* Gravity vs a flat-gravity control (48 seeds, 10 min, scratch run): game overs Easy kid 2/48 (flat 5/48), Normal casual adult 9/48 (flat 10/48); snaps per floor by gravity 1 / 0.7 / 1.3 / 0.5: kid Easy 0.26 / 0.20 / 0.31 / 0.33 (flat 0.24 / 0.36 / 0.30 / 0.26), adult Normal 0.35 / 0.34 / 0.63 / 0.29 (flat 0.35 / 0.48 / 0.44 / 0.43). The twist changes the feel, not the overall difficulty.
* Out-of-band cells are unintended pairings only (kid models on Normal/Hard, casual adult on Hard 0.5×, weak bots on Hard).

### 7.2 Gravity exponent k (`node tests/sim/pacing.js 16 10 --set '{"clawGravityK":…}'`, landscape, median floor s 1× / 0.7× / 1.3× / 0.5×, before the `bandWeights[3]` change)

| player | diff | flat g = 1: 4th floor | k = 0.35 | **k = 0.5** | k = 0.65 |
|---|---|---|---|---|---|
| kid 5-6 | easy | 53 | 48 / 51 / 56 / 55 | 48 / 52 / 55 / 53 | 48 / 49 / 54 / 58 |
| casual adult | normal | 51 | 48 / 56 / 52 / 53 | 48 / 54 / 50 / 63 | 48 / 51 / 53 / 59 |
| bot 0.75 | normal | 50 | 41 / 47 / 50 / 49 | 41 / 50 / 51 / 56 | 41 / 47 / 50 / 51 |
| bot 0.75 | hard | 69 | 58 / 61 / 66 / 78 | 58 / 66 / 64 / 88 | 58 / 66 / 65 / 86 |

k changes floor time by only a few seconds (within seed noise), so we keep the physical ½. The one real effect was the 0.5× floor on Hard/portrait, which the apple depth mix fixed.

### 7.3 Tuning `bandWeights[3]` (Lookout apple depth mix), `--n 40`, median 0.5× floor s (share in 45–90)

| player | diff | size | [0.24, 0.36, 0.40] (before) | [0.32, 0.38, 0.30] (chosen) |
|---|---|---|---|---|
| kid 5-6 | easy | port | 72 (88%) | 69 (95%) |
| casual adult | normal | land | 62 (92%) | 53 (82%) |
| casual adult | normal | port | 74 (93%) | 65 (95%) |
| bot 0.75 | hard | land | 79 (85%) | 71 (88%) |
| bot 0.75 | hard | port | 94 (38%) | 86 (65%) |
| bot 1.00 | hard | port | 84 (73%) | 74 (70%) |

### 7.4 Level 1 (`node tests/sim/playtest.js level1 --n 300`, `results/playtest-level1.md`)

| player | diff | size | clears L1 | L1 s p10/p50/p90 | first point s | lines lost in L1 | escapes in L1 |
|---|---|---|---|---|---|---|---|
| kid 5-6 | easy | land | 100% | 41 / 50 / 61 | 7 | 0.19 | 0.01 |
| kid 5-6 | easy | port | 100% | 40 / 50 / 59 | 8 | 0.13 | 0.00 |
| kid hesitant | easy | land | 100% | 51 / 66 / 86 | 9 | 0.21 | 0.36 |
| kid hesitant | easy | port | 100% | 50 / 62 / 80 | 9 | 0.15 | 0.24 |
| casual adult | easy | land | 100% | 40 / 53 / 67 | 7 | 0.07 | 0.00 |
| kid 5-6 | normal | land | 100% | 44 / 55 / 72 | 7 | 0.53 | 0.60 |

Level 1 (1× gravity) is easy for a 6-year-old model on Easy: it always clears it in about 50 s and almost never loses a line.

### 7.5 Pacing summary (`node tests/sim/pacing.js 16 10`, `results/pacing.json`, landscape, 10 min)

| diff | player | median floor s 1× / 0.7× / 1.3× / 0.5× | floors in 10 min | apples/min | snaps/floor | game overs |
|---|---|---|---|---|---|---|
| easy | kid 5-6 | 48 / 52 / 55 / 60 | 10.1 | 9.1 | 0.31 | 3/16 (late loops) |
| easy | casual adult | 56 / 53 / 49 / 51 | 11.4 | 9.5 | 0.08 | 0/16 |
| normal | bot 0.75 | 41 / 50 / 53 / 50 | 11.6 | 9.6 | 0.03 | 0/16 |
| normal | casual adult | 48 / 54 / 50 / 56 | 9.6 | 9.2 | 0.51 | 6/16 |
| hard | bot 0.75 | 58 / 66 / 64 / 77 | 8.5 | 9.0 | 0.13 | 0/16 |
| hard | bot 0.95 | 50 / 60 / 57 / 58 | 9.9 | 10.4 | 0.07 | 0/16 |

### 7.6 Exploits (`node tests/sim/playtest.js exploit --n 20`)

Parking the claw at one depth, tapping the reel in a fixed rhythm and mashing all do worse than real play. The best camper on Easy clears ≈ 6 floors in 10 min with 25–45% game overs, against 11+ floors for a casual adult. On Normal every camper depth loses the game. Mashing the reel escapes almost every apple (unit test: ≤ 3/20 landed on every difficulty).

### 7.7 Unit suite

43 tests, about 5 s: determinism (seed + inputs, frame-size independence), fixed steps and `alpha`, gravity per zone and blend (max Δ per step, `gravityAt`, seed independence), claw terminal speeds ordered by g and equal to `term·g^½`, bob period/amplitude scaling and smoothness, toss landing ≤ 2 px for every g × {960×540, 1280×540, 560×1212}, `tossLand`, bounded tosses, re-aim on resize, hop height/air time/squash, escape rise ∝ g, crab tumble (falls, spins, lands, leaves), weather gravity (bubbles, leaflets, drops, `fixedG`), bounded particles on all sizes, the bot surviving 10 minutes on Easy/Normal with weather, 10 simulated minutes in ≈ 0.35 s, no NaN anywhere, Inky fully removed.
