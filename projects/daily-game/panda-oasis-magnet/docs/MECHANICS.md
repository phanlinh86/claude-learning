# Dango's Lucky Oasis — mechanics and tuning

Code: `game/js/world.js` (simulation), `game/js/weather.js` (particles), `game/js/bot.js` (autoplayer).
Contract: `docs/DESIGN.md` §5. Tests: `node tests/unit/run.js` (38 tests, ~12 s). Playtest: `node tests/sim/run.js --n 40`
(≈ 90 s on 2 cores); tuning candidates: `node tests/sim/sweep.js 40 cand.json …` (candidates are JSON
`{ name, config, diff: { easy, normal, hard } }`, merged over the shipped values; `game/` is never modified).

## 1. Simulation frame
- Fixed sub-step **1/120 s** with an accumulator. `update(dt)` takes any dt (capped at 0.25 s), and `alpha` = leftover / step.
  Every moving thing saves `prevX/prevY/prevZ` (coins also `prevSpin`, tumbles `prevRoll`) at the start of each step,
  so the renderer can interpolate.
- Deterministic: the seeded `POM.RNG` is split with `fork()` into a world stream (spawns, landing spots, coin kinds,
  flips, magnet spots) and a tumble stream (moods, wander spots, hop speeds). The tumble AI never shifts where coins come down.
- Ground plane + height: `x, y` = ground point (shadow), `z` = height above it. All collisions are circles on the ground.

## 2. Tuning table

### CONFIG (shared)
| Key | Value | Unit | Why |
|---|---|---|---|
| step | 1/120 | s | smooth, deterministic, cheap (10 sim-minutes with bot + weather ≈ 1.6 s) |
| introTime / clearTime | 1.2 / 2.6 | s | chapter banner / celebration + page turn |
| dangoR | 18 | px | half of the ~36 px body at 72 px drawn size |
| accel / brake | 1800 / 1100 | px/s² | 0 → 230 px/s in 0.13 s; release glides ≈ 23 px (a carpet, not feet) — flight unchanged |
| arriveR / arriveSafety | 6 / 0.85 | px / × | arrive profile `v ≤ √(2·brake·0.85·d)`: no overshoot (≤ 1 px) |
| hoverZ / hoverBob / hoverHz | 26 / 4 / 1.6 | px, px, Hz | the carpet floats with a slow, breathing bob |
| hurtTime / knockBack / hurtBrake | 0.8 / 260 / 800 | s, px/s, px/s² | ≈ 42 px knock-back that slides out |
| invulnTime / hitForgive | 2.5 / 16 | s / px | safe blink; a tumble must overlap 16 px before a bump (see-through brambles; effective hit distance 24 px, same as before the bigger tumble radius) |
| pickR / catchZ / airZ | 40 / 70 / 8 | px | generous catch radius; catchable below 70 px; `air` catch at z ≥ 8 |
| **coinG** | 700 | px/s² | coin gravity. Stage-scaled (a 960 px stage is a few metres): a splash takes ≈ 1.1 s to land, readable for a child, and still clearly *heavy* — no hanging in the air |
| **coinDrag** | 0.15 | 1/s | tiny linear drag on every axis (≈ 15 % speed loss over a flight); terminal speed g/k ≈ 4700 px/s is never approached |
| **coinBounce** | 0.35 | × | restitution on sand (vertical speed kept); bounce height ≈ 0.35² ≈ 12 % of the drop |
| **coinSlide** | 0.25 | × | horizontal speed kept per bounce (sand grabs the coin) |
| **bounceMinV / maxBounces** | 45 / 2 | px/s, n | a slower rebound is swallowed by the sand. Maker coins: 2 bounces (≈ 18 px, then ≈ 2 px high); pop coins: 1 |
| **spinV / spinBounce** | 10–14 / 0.55 | rad/s, × | flip rate in the air (1.6–2.2 turns/s), fitted so the coin lands face up; each bounce keeps 55 % |
| **settleTime** | 0.6 | s | `wob` = (1 − t/0.6)² after it comes to rest: the settle wobble |
| spoutZ | 134 | px | spout height above the maker's ground point (330 − 196) |
| **blowVz** | 220–300 | px/s | upward splash speed → apex 34–62 px above the spout, first touchdown after 1.02–1.18 s |
| landMin / landMax | 120 / 300 | px | resting-spot ring around MAKER |
| **popH** | 50–60 | px | pop coins jump this high out of the sand (launch speed solved with drag), back down in ≈ 0.8 s |
| popDelay | 3.6 | s | the field refills gently |
| coinSpacing / coinEdge / coinTop | 56 / 26 / 116 | px | coins never stack, rest ≥ 26 px inside ARENA, never under the HUD |
| coinFromDango / Tumble / Obstacle | 150 / 60 / 60 | px | pop-up spot rules (relaxed ×0.6 after 30 failed tries) |
| coinObsPad | 26 | px | maker-coin resting clearance from colliders (touchdown: 13 px) |
| extraCoins / blinkTime | 4 / 2 | coins / s | field ≤ coins still needed + 4; the renderer shrinks a sinking coin in its last 2 s |
| g | 900 | px/s² | only the melon slice's little hop |
| rumbleTime / blowCount / blowJitter / firstBlow | 0.9 / 2–4 / ±20 % / ×0.55 | s, n | readable gurgle before a splash |
| **magnetEvery** | 12 | coins | the twist (counted over the whole run) |
| **magnetTime / magnetMaxFrac** | 8 (Easy 10) / 1.5 | s, × | magnet duration; a second grab adds time up to 12 s (Easy 15 s) |
| **magnetItemLife** | 10 (Easy 20) | s | the item waits this long, then `magnetGone` |
| magnetSpawnMin / Max / Edge / ObsPad | 160 / 320 / 40 / 34 | px | a short, reachable flight away (relaxed to 120–400 after 30 tries) |
| magnetDropZ / magnetBounce | 120 / 0.35 | px, × | drops in under coinG with one little bounce (≈ 15 px) |
| magnetHover / magnetBob / magnetBobHz | 8 / 4 / 0.9 | px, px, Hz | then hovers, easing in over 0.3 s |
| magnetGrab | 6 | px | grabbed within pickR + 6 |
| **magnetR** | 220 | px | pull radius (ground distance) |
| **magnetPull** | 1200 | px/s² | pull acceleration × (0.35 + 0.65·(1 − d/R)): 420 at the rim, 1200 close in |
| **magnetMaxV** | 560 | px/s | speed cap (2.4 × Dango: it always catches up) |
| **magnetSideDamp** | 5 | 1/s | sideways velocity decays e^(−5t): angular momentum dies, so the coin curves in and cannot orbit |
| **magnetHop / pullZ / pullZW / pullZDamp** | 120 / 20 / 9 / 0.8 | px/s, px, rad/s, ζ | a resting coin hops up, then its height springs to ≈ 20 px (peak ≈ 25) |
| pullSpinV | 8 | rad/s | pulled coins keep flipping a bit slower |
| **tumbleR** | 22 | px | collider = rolling radius (the 56 px ball is ≈ 24 px in radius), so rotation matches travel |
| tumbleAccel / tumbleCapFrac | 700 / 0.5 | px/s², × | tumbles can always be outrun |
| tumbleSepDist | 56 | px | soft repulsion; plus a hard 2-pass relaxation so they never overlap |
| tumbleEnterTime / FirstDelay / Gap / SpawnMin | 0.9 / 0.6 / 2.5 / 300 | s, px | harmless roll-in from the rim, far from Dango, then a plop-hop into the field |
| **tumbleG / tumbleHopV** | 1100 / 130–170 | px/s², px/s | hops 8–13 px high, 0.24–0.31 s in the air (light but snappy) |
| **tumbleHopCool** | 0.4 | s | no hop chains |
| **tumbleBumpHop** | 1.22 | × | hop take-off speed after a bump (prop, another tumble, Dango) → ≈ 1.5× higher (12–20 px): a readable "boing" |
| **tumbleBumpV / tumbleBounce** | 22 / 0.45 | px/s, × | hitting a prop or another tumble faster than 22 px/s → bounce back (restitution 0.45) and hop |
| **turnHop / turnEase / turnMinFrac** | 1.2 / 6 / 0.5 | rad, 1/s, × | a smoothed heading follows the velocity at 6/s; a turn it lags by > 1.2 rad (only above half speed) → hop. The 1.2 Hz weave lags ≈ 0.25 rad: never a hop |
| chaseTime / wanderTime / wanderMul | 3–6 / 2–4 / 0.7 | s, s, × | mood spells |
| wobble / wobbleHz | 0.2 / 1.2 | ×, Hz | small sideways weave |
| squashHz / squashDamp / squashGain | 2.4 / 0.3 / 0.5 | Hz, ζ, × | squash spring |
| **squashLand / squashRoll / squashBump** | 7 / 2.5 / 9 | 1/s | kicks: hop landing (× impact / mean hop speed), every half turn (a lumpy ball), knock-back |
| dizzyTime / tumbleKnock / tumbleFriction / afterPinchAway | 1.5 / 140 / 5 / 300 | s, px/s, 1/s, px | after a bump it wanders off first: no bump chains |
| coinBase / coinStep / coinMaxCombo | 10 / 2 / 10 | pts | coin = 10 + 2·min(10, combo) |
| clearBonus / perfectBonus / melonLife | 50 / 50 / 14 | pts, s | |

### DIFFICULTY (per chapter palms / bazaar / dunes / stars)
| | Easy | Normal | Hard |
|---|---|---|---|
| hearts | 5 | 3 | 3 |
| Dango speed (px/s) | 230 | 230 | 235 |
| tumbleSpeed (px/s) | 32 / 36 / 40 / 44 | 46 / 52 / 58 / 64 | 62 / 68 / 74 / 80 |
| tumbles | 1 / 1 / 1 / 2 | 1 / 1 / 1 / 2 | 2 / 2 / 2 / 3 |
| goal (coins) | 16 / 18 / 20 / 22 | 26 / 28 / 30 / 32 | 28 / 30 / 32 / 34 |
| blow (s) | 10 / 9 / 9 / 8 | 9 / 8 / 8 / 8 | 7 / 7 / 6 / 6 |
| coinsOnField / coinLife (s) | 3 / 26 | 2 / 11 | 2 / 9 |
| comboWindow (s) | 6 | 2.6 | 2.2 |
| chaseFrac | 0.12 | 0.35 | 0.5 |
| melonEvery (s) | 8–12 | 14–20 | 18–26 |
| wanderPinch / loopTumbles | false / 0 | true / 1 | true / 1 |
| magnetTime / magnetItemLife (s) | 10 / 20 | 8 / 10 | 8 / 10 |

Loops (after the Starlit Well): tumble speed × min(1.35, 1.1^loop) (still ≤ 0.5 × Dango), goal + 2·loop, and from loop 3
one more tumble per loop (max +2) on Normal/Hard.

**Why this retune.** The shield used to absorb ≈ 2 bumps/min on Normal; the magnet gives no protection, so with the old
tumble counts a casual adult cleared the loop only 3 % of the time. Normal and Hard got one tumble fewer from the
Windy Dunes on, slower tumbles and fewer chase spells, and melons a little more often. The magnet makes collecting
faster (≈ 45 % of all coins are magnet coins), so the tunes are 2 coins longer. Easy Palm Spring needs 16 coins so
the first magnet arrives inside chapter 1 (at coin 12): a small kid sees the twist in their first minute.

**Playtest retune (2026-12-14, `docs/reports/playtest.md`, `tests/sim/candidates/recommended.json`).** Easy: the magnet
item waits 20 s (was 14), chase spells 12 % (was 20 %), coins rest 26 s (was 20): the 4-year-old model clears the loop
99 % (was 89 %), the slow "lazy" child 48 % (was 10 %), coins sunk 9 % (was 17 %), bumps/min 0.81 (was 1.33). Hard:
tumbles 62–80 px/s (was 64–88), chase 50 % (was 55 %): the adult reaches chapter 3 in 52 % (was 42 %). The table
below is from before this retune (Normal is unchanged).

### Measured (`tests/sim/run.js --n 40`, tuning before the playtest retune)
| player | diff | palms clear | loop cleared | s/chapter median (pa / ba / du / st) | bumps/min | magnets grabbed/chapter | magnet coins |
|---|---|---|---|---|---|---|---|
| 4-year-old model | easy | **100 %** | 90 % | 47 / 41 / 51 / 53 | 1.43 | 1.1 | 42 % |
| casual adult | easy | 100 % | 100 % | 29 / 31 / 35 / 38 | 0.39 | 1.5 | 49 % |
| casual adult | normal | 100 % | **73 %** | **48 / 47 / 52 / 55** | 1.46 | 2.2 | 44 % |
| casual adult | hard | 88 % | 5 % | 45 / 49 / 46 / 54 | 3.09 | 1.7 | 42 % |
| title bot (0.8) | normal | 100 % | 100 % | 47 / 49 / 51 / 55 | 0.19 | 2.2 | 41 % |
| perfect bot (1) | hard | 100 % | 80 % | 45 / 49 / 48 / 51 | 1.22 | 2.3 | 48 % |

The 4-year-old model's Palm Spring spread is 35–47–60 s (p10–median–p90); the adult's Normal chapters 42–55 s.
Exploits: idle, corner, spout, hugging a prop or circling Burble tightly never clear a chapter on any difficulty;
on Easy only active sweeping (zigzag, wide circles, random tapping) wins, which is fine for a small child.

## 3. Dango: flight (unchanged)
`wanted` = axis × speed (keyboard wins while held), or the direction to the finger × the arrive speed. Velocity moves
towards `wanted` by at most `accel·dt` per step; with no input it slows at the lower `brake` — the carpet's **glide**.
The arrive speed `min(max, √(2·brake·0.85·(d − arriveR)))` is the speed it can still stop from with that same soft
brake, so it settles on the finger without overshooting. Collision: push out of every circle, remove the inward
velocity, keep the tangential part (slides along Burble and the props). Finger auto-steer aims at the tangent point
of a blocking circle (side remembered, no flip-flop). Hover `z = zb + hoverBob·sin(2π·1.6·t)`, catch dip 7 px,
bank = eased lateral acceleration, `walk` = carpet ripple phase, `step` every 0.25 s while moving.

## 4. Coins: heavy, ballistic, flip, bounce, settle
A coin is heavy: gravity wins, drag is tiny. With linear drag k on every axis there is a closed form, and the
simulation **evaluates it at the coin's age** each step (exact, deterministic, no drift):
- `vz(t) = −V + (vz0 + V)e^(−kt)`, `z(t) = z0 − Vt + (vz0 + V)(1 − e^(−kt))/k` with V = g/k (g = `coinG`, k = `coinDrag`);
  horizontal `p(t) = p0 + v0(1 − e^(−kt))/k`. Touchdown time = root of z(T) = 0 (bisection after the apex).
  Tests check `dvz/dt = −g − k·vz` along real flights (error < 1 px/s²) and the closed form against a numeric ODE.
- **Planning so it comes to rest on (landX, landY).** The vertical motion does not depend on the horizontal one, so
  the arcs are planned first: segment 0 from the launch, then up to `maxBounces` hops, each starting with
  `coinBounce × impact speed` while that is ≥ `bounceMinV`. The sand keeps `coinSlide` of the horizontal speed at
  each touchdown, so the total travel is `v0 · F`, `F = Σ a_i (1 − e^(−k T_i))/k` (a_i = speed factor at segment i).
  The launch speed is `D / F`: the coin rests **exactly** on its planned spot (tests: 1e-6 px). The first touchdown
  (`land` event) is up to ≈ 30 px short of it, on the same straight line; each later touchdown is a `bounce` event.
  `coin.bounces` counts the hops so far.
- **Maker coins** start at MAKER's ground point, z = `spoutZ` (drawn at SPOUT), vz0 = 220–300 px/s: they rise
  34–62 px above the spout and touch down after 1.02–1.18 s. Resting spot 120–300 px from MAKER, inside ARENA by
  26 px, off every collider by 26 px (the touchdown point by 13 px), away from other coins. First bounce ≈ 18 px high,
  second ≈ 2 px: catchable (below 70 px) for ≥ 0.8 s before they rest.
- **Pop coins** jump straight up out of the sand at their spot: launch speed solved (with drag) for a 50–60 px peak,
  back down in ≈ 0.8 s, one small bounce.
- **Flip.** `spin` advances at the segment's rate (10–14 rad/s, × 0.55 per bounce). The nominal rate is nudged so the
  final touchdown is at a multiple of π: the coin always comes to rest **face up** (`|cos spin| = 1`), as a real
  coin lands flat. The renderer squashes the width by `|cos spin|` (min 0.15).
- **Rest.** `state = 'ground'`, `wob = (1 − t/0.6)²` (settle wobble 1 → 0), `life = rest time + coinLife`; when
  `age ≥ life` it sinks: removed with `fade {id, x, y}` (renderer shrinks it in the last 2 s, weather `sink(x, y)`).
- Catch: `z < 70` and ground-point distance < 40 px. `coin.air` = caught at z ≥ 8; `coin.magnet` = it was being pulled.

## 5. The magnet (the twist)
- Every caught coin does `toMagnet++` (whole run). At 12: `toMagnet = 0` and a **magnet item** spawns
  (`magnetSpawn {x,y}`) 160–320 px from Dango, inside ARENA by 40 px, 34 px off colliders, not within 80 px of a
  tumble. If an item is already waiting the new one is skipped (no stacking). If the 12th coin is also the chapter's
  last one, the item appears in the next chapter at `go` (re-placed in the new layout).
- The item drops from z = 120 under `coinG`, bounces once (restitution 0.35), then hovers at `8 + 4·sin(2π·0.9·t)`
  (eased in over 0.3 s). After `magnetItemLife` (10 s, Easy 20 s) it is gone: `magnetGone {x,y}`, `stats.magnetsMissed++`.
- Grab within `pickR + 6` (z < catchZ): `magnetOn {x,y,dur}`, `magnet = {on, left, dur, t}`, `left = magnetTime`
  (8 s, Easy 10 s). A grab while on: `left = min(left + magnetTime, 1.5 × magnetTime)` and `dur = left` (the meter
  refills). `left` counts down only while playing (the page turn pauses it); at 0 → `magnetOff`. `magnet.t` counts
  the time since it came on.
- **Pull.** While on, every coin within 220 px (ground distance) of Dango switches to `'pull'` and stays pulled.
  A resting coin hops (vz = 120 px/s); a flying one keeps its velocity. Each step: radial acceleration
  `1200 × (0.35 + 0.65(1 − d/220))` towards Dango's ground point, the sideways component of the velocity decays
  e^(−5t), speed capped at 560 px/s; height is a damped spring (ω = 9 rad/s, ζ = 0.8) towards z = 20. Because the
  sideways velocity (and so the angular momentum about Dango) decays while the radial pull grows closer in, a coin
  **cannot orbit**: tests throw coins sideways at 300 px/s from 80–210 px and they reach Dango after sweeping ≤ 101°,
  within 0.9 s; resting coins anywhere in the radius are caught within 2 s (test). They are caught by the normal pick rule (score
  normally, keep the combo, `stats.magnetCoins`). Tumbles and the melon are not affected.
- **Release.** When the magnet goes off, pulled coins are re-launched from their current state: the resting point
  they would reach is made safe (clamped into the play rect, pushed out of colliders), the horizontal speed is
  re-solved for it, and they fall, bounce and settle like any coin.
- The magnet state, the item waiting for the next chapter and `toMagnet` survive chapter changes and `gotoLevel`;
  `reset()` clears everything.

## 6. Tumbleweeds: rolling, hops, seek + wander
- **Rolling.** Each step `roll += s · (ground distance moved) / tumbleR`, s = +1 rolling right, −1 left; when the
  motion is mostly vertical (|dx| < 0.2·distance) the last sign is kept, so a tumble rolling towards the camera does
  not flicker. Tests check `Δroll · R = distance` per step. `walk` = half-turns travelled.
- **Hops** (`z, vz`, gravity 1100 px/s², take-off 130–170 px/s → 8–13 px, 0.24–0.31 s; event `tumbleHop {id,x,y}` at
  take-off; at most one per 0.4 s; no steering grip in the air). Triggers: the end of the 'enter' roll-in (a plop into
  the field); hitting a prop faster than 22 px/s (it also bounces back with restitution 0.45); two tumbles running
  into each other faster than 22 px/s (equal-mass impulse with restitution 0.45, both hop); a sharp turn (see
  `turnHop`); the bump on Dango (it bounces off the carpet).
- **Squash** is a damped spring `s'' = ω²(s_rest − s) − 2ζω·s'`, ω = 2π·2.4 Hz, ζ = 0.3: `s_rest` from the speed change
  (speeding up stretches, braking squashes); kicks `−7 × impact/mean` on landing (it lands squashed and rebounds),
  `−2.5` every half turn (a lumpy bramble ball) and `−9` on a knock-back. Clamped to [−1, 1]; rings down below 0.15 in
  1.5 s at rest.
- Mood spells as before: **chase** (3–6 s) seeks Dango, **wander** (2–4 s, 0.7× speed) heads to a free spot; next spell
  is a chase with probability `chaseFrac`. Tangent-point steering and push-out slide around props and Burble; soft
  separation inside 56 px plus a hard relaxation. Speed capped at `tumbleSpeed` (≤ 0.5 × Dango), also after a
  tumble–tumble impulse; dizzy tumbles at 140 px/s.

## 7. Weather (particles)
- Layers: `ground` (dust, sand bits, ripples), `air` (motes, wisps, sand streaks, fireflies, glints, spray, splash
  droplets), `front` (bursts). Cap 260; ambience never evicts, a burst may evict the oldest ambient particle.
  Ambient counts: palms 17, bazaar 10, dunes 25, stars 18 (sparse over the play area).
- **Palm Spring:** 14 golden pollen motes (slow drift + gentle wander, twinkle, 6–11 s life) and 3 pool ripples in
  `Weather.POOL` (x 70–890, y 500–530, the pool edge band at the bottom; move it there if the ground art puts the pool
  elsewhere): a ring grows ×1.8–2.4 and fades over 1.6–2.2 s, then waits 0.3–2.5 s before the next.
- **Rug Bazaar:** 5 incense wisps rising from the bottom edge with buoyancy that decays as they mix,
  `y = y0 − v0(1 − e^(−kt))/k` (≈ 110–160 px), sway, spread ×1.8–2.3, fade in fast and thin out; plus 5 glints.
- **Windy Dunes:** blown sand streaks in 3 depth layers (12/8/5): farther = smaller (8–11 vs 20–26 px), slower
  (60–80 vs 170–210 px/s), dimmer (α 0.3–0.42 vs 0.7–0.85), always left → right with a small saltation bob; the streak
  is rotated along its velocity. **Gusts**: every 3–7 s a smooth sin² bump of +60–120 % speed lasting 1.5–2.8 s that
  also lifts the grains a little (`weather.gust` is exposed for the renderer/audio).
- **Starlit Well:** 12 fireflies (velocity relaxes towards a random drift target re-picked every 0.8–2 s, ≤ 20 px/s,
  soft on/off blink every 2.2–4 s) and 6 glints near the top (y 100–220).
- **Spray puff** (`smoke`, every 1.4–2.4 s from SPOUT): leaves upwards, drag e^(−1.1t), then the fine mist settles
  (+8–14 px/s²); grows ×2.2–2.8 and fades over 2–2.8 s. **splash(x, y):** 6–8 droplets thrown up 120–210 px/s
  (±43°) under 700 px/s² gravity that disappear when they fall back to 55–80 px below the spout (the basin).
- **sink(x, y):** a small sand puff + 2–3 sand bits (`dust` sprite) that hop 40–75 px/s and fall back onto the sand.
  **coins** burst: 10 golden flecks (`spark`) flung out in a ring and up, drag + gravity, flipping (flipX swings),
  plus 4 glints. **drops:** a splash fountain. Droplet `rot = atan2(−vx, vy)`: the tail points back along the motion.
- Sparkle/spark/stars/confetti as before.

## 8. Bot
It re-plans every 0.05 s (skill 1) to 0.6 s (skill 0) and acts on a stale tumble snapshot between plans (its reaction
delay). Goal = the cheapest coin: distance + a penalty for tumbles near it + a big penalty if it will sink first.
Flying coins count at their resting spot (it reads the shadow). **Magnet item:** taken when within 200–350 px
(skill) and no harmful tumble is near it (cost = distance − 160, − 60 while a magnet is already on). **Magnet on:**
pulled coins and coins already inside 90 % of the radius are ignored (they come by themselves); with nothing else
to fly to it hovers in the most open spot near where it is (8 directions × 0/60/120 px, scored by distance to the
tumbles). A melon wins when a heart is missing. Harmful tumbles inside the danger radius (60 → 130 px) push the
steering away (weight 0.15 → 2.4). Skill 1 clears the first loop on Normal in 10/10 seeds and grabs ≈ 98 % of the
magnets; the skill-0.8 title bot survives 70 s on Normal in 8/8.

## 9. Playtest player models (`tests/sim/players.js`)
`kid4` (slow, sloppy, half-blind to tumbles, lets go of the screen; goes for the magnet, `magnetSense` 80 px) and
`adult` (reads shadows, avoids tumbles, `magnetSense` 180 px, ignores coins the magnet is already pulling). Both
weigh tumbles near the magnet item like near a coin. `tests/sim/playtest.js` has a magnet counterfactual set
(`SET=magnet`, same seeds with `magnetEvery = ∞`).
