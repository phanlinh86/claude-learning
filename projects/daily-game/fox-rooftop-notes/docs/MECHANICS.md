# Juni's Rooftop Serenade — mechanics and tuning

Code: `game/js/world.js` (simulation), `game/js/weather.js` (particles), `game/js/bot.js` (autoplayer).
Contract: `docs/DESIGN.md` §5. Tests: `node tests/unit/run.js` (42 tests, ≈ 12 s). Playtest: `node tests/sim/run.js --n 40`,
`node tests/sim/playtest.js --n 40` + `node tests/sim/report.js <tag> <json>`, `node tests/sim/audit.js --n 40` +
`node tests/sim/audit-report.js <tag> <json>`; tuning candidates: `node tests/sim/sweep.js 40 cand.json …` (candidates
are JSON `{ name, config, diff: { easy, normal, hard } }`, merged over the shipped values; `game/` is never modified).
The Hoot counterfactual in the sims runs the same seeds with `config.hootCombo = 1e9`.

## Deviations from DESIGN.md
All §5 names are implemented as written. Small additions / interpretations the renderer may rely on:
- **Extra fields (additions, nothing renamed):** `hoot.vz` (px/s), `hoot.bank` (−1…1, eased lean from the lateral
  acceleration), `state.hootCombo` (= `CONFIG.hootCombo`, for the Hoot meter's 5 dots); the `note` event also carries
  `total` (score after the catch), as before.
- **`hoot.face`** is a *continuous* value in [−1, 1] that eases towards ±1 (≈ 0.3 s turn). Its sign is the facing;
  a renderer may use it directly as the x-scale for a smooth turn, or just `face < 0 ? −1 : 1`.
- **`hoot.frameT`** = seconds the current frame has been shown (resets at every fly1 ↔ fly2 switch and at a catch).
  `'catch'` lasts `hootCatchTime` (0.35 s).
- **Game over:** Hoot is not popped out: she switches to `'leave'` and flies off (event `hootOut {reason:'over'}`);
  `reset()` puts her back to `'off'` with no cooldown.
- **`'clear'` phase:** leftover notes float to Juni with `state:'fly'`, `bounces:1` and `landX/landY` tracking them
  (so a landing marker that is drawn only for `bounces === 0` is not shown).
- **Particles:** no `'confetti'` pseudo-sprite any more — confetti and note flecks are `spark` bits with a `color`,
  stars are `sparkle`s with a `color`, horn sparks are `spark`s with a gold `color`. **Any particle with `color` should
  be tinted with it.** `ripple()` and `Weather.POOL` are gone.
- `pop` events carry the rise spot (`landX/landY`), not the swaying sprite x.

## 1. Simulation frame
- Fixed sub-step **1/120 s** with an accumulator. `update(dt)` takes any dt (capped at 0.25 s), and `alpha` = leftover / step.
  Every mover saves `prevX/prevY/prevZ` (notes also `prevRot`, soots `prevRoll`, Hoot too) at the start of each step.
- Deterministic: the seeded `FRN.RNG` is split with `fork()` into a world stream (spawns, landing spots, note kinds,
  sway phases), a soot stream (moods, wander spots, hop speeds) and a Hoot stream (her entry spot). Neither the soot
  AI nor Hoot ever shifts where notes come down.
- Ground plane + height: `x, y` = ground point (shadow), `z` = height above it. All collisions are circles on the ground.

## 2. Tuning table

### CONFIG (shared)
| Key | Value | Unit | Why |
|---|---|---|---|
| step | 1/120 | s | smooth, deterministic, cheap (10 sim-minutes with bot + weather ≈ 1.3 s) |
| introTime / clearTime | 1.2 / 2.6 | s | season banner / celebration + calendar flip |
| juniR | 18 | px | half of the ~36 px body at 72 px drawn size |
| **accel / brake** | 2600 / 2200 | px/s² | a fox on paws: 0 → 230 px/s in 0.09 s, stops in 0.10 s with ≈ 11 px of slide (the carpet glided 24 px) |
| arriveR / arriveSafety | 6 / 0.85 | px / × | arrive profile `v ≤ √(2·brake·0.85·d)`: no overshoot (≤ 1 px) |
| **trotHz** | 1.8–2.6 | strides/s | `walk` advances by this (slow walk → full speed); 2 footfalls per stride → 3.6–5.2 `step` events/s |
| **trotBob / trotFull / trotEase** | 3 / 0.6 / 10 | px, ×speed, 1/s | trot bounce `z = 3·amp·|sin(2π·walk)|`, amp = speed/(0.6·max) eased at 10/s |
| **hopZ / hopG** | 6 / 1500 | px, px/s² | catch hop: take-off 134 px/s, 0.18 s in the air (exact constant-gravity steps) |
| bankAcc / bankEase | 2600 / 10 | px/s², 1/s | eased lean from the lateral acceleration (renderer: body tilt) |
| hurtTime / knockBack / hurtBrake | 0.8 / 260 / 800 | s, px/s, px/s² | ≈ 42 px knock-back that slides out |
| invulnTime / hitForgive | 2.5 / 16 | s / px | safe blink; a soot must overlap 16 px before a bump |
| **pickR / catchZ / airZ** | 40 / 60 / 24 | px | generous catch radius; catchable below 60 px; `air` catch at z ≥ 24 (a hovering note is z ≤ 9) |
| **noteG** | 380 | px/s² | soft gravity: a light paper note (coins used 700) |
| **noteDrag** | 0.6 | 1/s | linear drag on vz **while falling only** (rising is plain gravity, so the puff out of the horn is crisp); terminal speed g/k = 633 px/s → the fall is ≈ 10 % slower than free fall from 200 px: it floats |
| **noteHDrag** | 0.35 | 1/s | horizontal drag, always: the arc leans back a little as it slows |
| **noteBounce / noteSlide / bounceMinV / maxBounces** | 0.25 / 0.15 / 30 / 1 | ×, ×, px/s, n | one soft bounce: impact ≈ 290–315 px/s → rebound ≈ 75 px/s → ≈ 7 px high, ≈ 0.4 s; the roof keeps 15 % of the horizontal speed (≤ 9 px slide) |
| **swayAmp / popSway / swayMax** | 0.32–0.45 / 0.2–0.32 / 0.45 | rad | pendulum amplitude at launch (maker / pop notes); energy capped at 0.45 |
| **swayHz / swayDamp** | 1.3 / 0.05 | Hz, ζ | the swing in the air (keeps ≈ 70 % of its amplitude over the flight) |
| **swayDrift** | 4 | px | the ground point drifts `x = base − 4·rot/0.45`: a pendulum bob moves with its swing |
| **settleHz / settleDamp / landKick** | 1.6 / 0.25 / 1.0 | Hz, ζ, rad/s | on the roof: a quicker, strongly damped wobble (|rot| < 0.005 after 1.6 s); each touchdown kicks it a little |
| **hoverZ / hoverBob / hoverHz / hoverRise** | 6 / 3 / 0.8 / 0.45 | px, px, Hz, s | resting notes hover `z = (6 + 3·sin(2π·0.8·age))·smoothstep(t/0.45)` — eased up from the roof, no jump |
| spoutZ | 134 | px | horn mouth above the maker's ground point (330 − 196) |
| **blowVz** | 150–220 | px/s | apex 30–64 px above the horn, first touchdown after 1.42–1.71 s |
| landMin / landMax | 120 / 300 | px | resting-spot ring around MAKER |
| **popH** | 44–56 | px | pop notes rise this high (launch 183–206 px/s), back down after 1.0–1.1 s |
| popDelay | 3.6 | s | the field refills gently |
| noteSpacing / noteEdge / noteTop | 56 / 26 / 116 | px | notes never stack, rest ≥ 26 px inside ARENA, never under the HUD |
| noteFromJuni / Soot / Obstacle | 150 / 60 / 60 | px | pop-up spot rules (relaxed ×0.6 after 30 failed tries) |
| noteObsPad | 26 | px | maker-note resting clearance from colliders (touchdown: 13 px) |
| extraNotes / **blinkTime** | 4 / 2 | notes / s | field ≤ notes still needed + 4; **renderer fades a resting note's alpha over its last `blinkTime` s** (`life − age`) |
| clearFly / g | 520 / 900 | px/s, px/s² | leftover notes float to Juni at the clear / the cocoa's little hop |
| rumbleTime / blowCount / blowJitter / firstBlow / puffTime | 0.9 / 2–4 / ±20 % / ×0.55 / 0.6 | s, n | readable crackle before a puff |
| soot keys (`sootR` … `steerPadSoot`) | unchanged | | see §6 (same code as the tumbleweeds of the reference) |
| noteBase / noteStep / noteMaxCombo | 10 / 2 / 10 | pts | note = 10 + 2·min(10, combo) |
| clearBonus / perfectBonus / cocoaLife | 50 / 50 / 14 | pts, s | |

### CONFIG — Hoot the owl (renderer/HUD keys in bold)
| Key | Value | Unit | Why |
|---|---|---|---|
| **hootCombo** | 5 | combo | she comes at combo 5 and later at every multiple of 5 (HUD: 5 feather dots = `combo % 5`) |
| **hootTime** | 12 (Easy `DIFFICULTY.easy.hootTime` 15) | s | helping time; `hoot.dur` / `hoot.left` drive the HUD bar |
| hootCooldown | 10 | s | rest after she has left |
| hootFar / hootJuniNear | 200 / 110 | px | only notes ≥ 200 px from Juni; if Juni comes within 110 px of her note she lets Juni have it |
| hootAccel / hootSpeed | 700 / 260 | px/s², px/s | velocity steering limits: turn radius at full speed v²/a ≈ 97 px |
| hootGlide / hootLeaveSpeed | 120 / 320 | px/s | lazy circling speed / flying off |
| hootArrive | 0.7 | × | arrive profile `v ≤ √(2·a·0.7·d)`: she slows into the swoop (≈ 145 px/s at the 24 px catch radius) |
| hootEnterZ / hootCruiseZ / hootSwoopZ / hootSwoopR / hootLeaveZ | 90 / 70 / 18 / 140 / 110 | px | heights; the swoop starts 140 px out (QA 2026-12-30: 80 was too late, she caught from ≈ 55 px up); while on a target the swoop height only goes down (latched), and near the top of the roof her height is capped at max(18, y − 130) so she is drawn below the HUD |
| hootZW / hootClimbMax | 12 / 140 | rad/s, px/s | height = critically damped spring towards its target (no overshoot) |
| hootCatchR / hootCatchZ / hootCatchDZ / hootCatchTime | 24 / 60 / 26 / 0.35 | px, px, px, s | catch rule (she must be within 26 px above the note: a visible swoop) and `'catch'` frame time. `'enter'` flies at hootSpeed (not hootGlide) so she arrives in ≈ 0.3 s |
| hootFlapHz / hootFlapEase | 3–6 / 5 | Hz, 1/s | wing-beat rate gliding / climbing or turning hard, eased |
| hootFaceEase / hootBankEase | 7 / 6 | 1/s | smooth facing / banking |
| hootGiveUp / hootPickEvery / hootEnterMax | 4 / 0.25 / 1.4 | s | give up a note after 4 s (never orbits), look for a new one every 0.25 s, 'enter' → 'help' after ≤ 1.4 s |
| hootCircleR / hootOff | 170 × 105 / 70 | px | the lazy ellipse above Grammo; off-screen when her drawn point is 70 px above the top |

### DIFFICULTY (per season spring / summer / autumn / winter)
| | Easy | Normal | Hard |
|---|---|---|---|
| hearts | 5 | 3 | 3 |
| Juni speed (px/s) | 230 | 230 | 235 |
| sootSpeed (px/s) | 30 / 34 / 38 / 42 | 46 / 52 / 58 / 64 | 62 / 68 / 74 / 80 |
| soots | 1 / 1 / 1 / 1 (playtest 2026-12-30: a 2nd Winter soot doubled bumps for slow 4-year-olds) | 1 / 1 / 1 / 2 | 2 / 2 / 2 / 3 |
| goal (notes) | **22 / 24 / 26 / 28** | 26 / 28 / 30 / 32 | 28 / 30 / 32 / 34 |
| blow (s) | **8 / 8 / 7 / 7** | 9 / 8 / 8 / 8 | 7 / 7 / 6 / 6 |
| notesOnField / noteLife (s) | 3 / 26 | 2 / 11 | 2 / 9 |
| comboWindow (s) | **7** | **2.8** | **2.4** |
| chaseFrac | 0.12 | 0.35 | 0.5 |
| cocoaEvery (s) | 8–12 | 14–20 | 18–26 |
| wanderPinch / loopSoots | false / 0 | true / 1 | true / 1 |
| hootTime (s) | 15 | 12 | 12 |

Loops (after Winter): soot speed × min(1.35, 1.1^loop) (still ≤ 0.5 × Juni), goal + 2·loop, and from loop 3 one more
soot per loop (max +2) on Normal/Hard.

**Why this retune.** Hoot is the twist, so a small kid must *see* her in Spring on Easy: that needs 5 catches in a row,
each within the combo window. With a 7 s window (was 6), puffs every 8 s (2–4 notes each, a natural little chain)
and 3 pop-ups on the roof, the 4-year-old model gets Hoot in the first season in 100 % of the runs (first visit ≈ 27 s
into the game) and the slow "lazy" 4-year-old in 85 %. Hoot then fetches ≈ 40 % of a small kid's notes, so the songs
got longer (Easy 22–28 notes, was 16–22) to keep a season at ≈ 50–75 s. Normal/Hard combo windows went up a touch
(2.6 → 2.8, 2.2 → 2.4) because a light note takes longer to come down than a coin; everything else on Normal/Hard
is the reference tuning. Easy soots are 2 px/s slower to make room for the longer songs.

### Measured (`tests/sim/playtest.js --n 40`, shipped tuning)
| player | diff | season clear sp / su / au / wi | loop | s/season median | bumps/min | Hoot visits/season | Hoot notes |
|---|---|---|---|---|---|---|---|
| 4-year-old (`kid4`) | easy | 100 / 100 / 100 / 98 % | **98 %** | **49 / 55 / 54 / 60** | 0.90 | 1.25 | 41 % |
| lazy 4-year-old | easy | 100 / 100 / 93 / 62 % | 57 % | 63 / 77 / 77 / 87 | 0.92 | 0.92 | 39 % |
| 6-year-old | easy | 100 % all | 100 % | 40 / 44 / 45 / 47 | 0.68 | 1.34 | 30 % |
| casual adult | easy | 100 % all | 100 % | 38 / 41 / 41 / 46 | 0.18 | 1.31 | 27 % |
| casual adult | normal | 100 / 95 / 100 / 89 % | **85 %** | **48 / 48 / 52 / 54** | 1.26 | 1.49 | 20 % |
| perfect bot (unit test) | normal | — | 10/10 | ≈ 53 | — | ≈ 1.6 | 22 % |

Spring on Easy for small kids: 4-year-old 42–52–63 s (p10–median–p90), bump-free in 57 %, never fewer than 3 of 5
hearts left, Hoot in season 1 in 100 %; without Hoot (same seeds) the median is 67 s. The lazy child: 73 s median
(118 s without Hoot). Hoot counterfactual on Normal for the adult: loop 85 % with her, 63 % without (she is a real help,
not decoration). The unit-test kid model (skill-0 bot touching 2 s of every 4.5 s) clears Easy Spring in 38–52 s
(median 46 s) and always sees Hoot (median first visit at 18 s).

## 3. Juni: a trotting fox
`wanted` = axis × speed (keyboard wins while held), or the direction to the finger × the arrive speed. Velocity moves
towards `wanted` by at most `accel·dt` per step; with no input it slows at `brake` (snappy: a fox does not glide).
The arrive speed `min(max, √(2·brake·0.85·(d − arriveR)))` lets her settle on the finger without overshooting.
Collision: push out of every circle, remove the inward velocity, keep the tangential part (slides along Grammo and
the props). Finger auto-steer aims at the tangent point of a blocking circle (side remembered, no flip-flop).
- **Trot.** `walk` = stride phase in cycles, advancing at 1.8–2.6 strides/s with speed. Two footfalls per stride:
  `walk1` frame for `walk mod 1 ∈ [0, 0.5)`, `walk2` for `[0.5, 1)` (renderer: `floor(walk·2) % 2`). The body
  bounces `z = 3·amp·|sin(2π·walk)|`: up mid-stride, exactly 0 at each footfall (the `|sin|` kink is the paw hitting
  the roof). `amp` follows speed/(0.6·max) at 10/s, so a slow walk bounces lower. A `step {x,y}` event at each
  footfall. When she stops, the stride finishes to the next footfall and she stands flat (`z = 0`); idle / hurt /
  asleep = no bounce.
- **Catch hop:** z = max(trot bounce, hop), hop = 134 px/s take-off under 1500 px/s² → 6 px, 0.18 s.
- `bank` = eased lateral acceleration (−1…1), `face` flips with a 25 px/s dead zone.

## 4. Notes: light arcs, pendulum sway, one soft bounce, hover-bob
A note is light: soft gravity, real air drag on the way down, a swing like a little kite.
- **Closed form** (the simulation evaluates it at the note's age each step: exact, deterministic, no drift):
  rising `z = z0 + vz0·t − g·t²/2` (no drag); falling from the apex `vz = −V(1 − e^(−kτ))`,
  `z = h − Vτ + V(1 − e^(−kτ))/k` (V = g/k); horizontal `p(t) = p0 + v0(1 − e^(−kh·t))/kh`. Touchdown = root of
  z(T) = 0 (bisection after the apex). Tests check dvz/dt = −g going up and −g − k·vz coming down along real flights
  (error < 1 px/s²) and the closed form against a numeric ODE.
- **Planning** so it comes to rest on (landX, landY): the vertical motion (arc + one bounce of
  `noteBounce × impact speed` if that is ≥ 30 px/s) is planned first; the roof keeps `noteSlide` of the horizontal
  speed at the touchdown, so the total travel is `v0·F`, `F = Σ a_i (1 − e^(−kh T_i))/kh`; the launch speed is `D/F`.
  The flight base rests **exactly** on the planned spot; the first touchdown (`land`) is ≤ 9 px from it (tests: ≤ 14
  incl. the sway drift), the bounce's touchdown is `bounce`. Maker notes: resting spot 120–300 px from MAKER, inside
  ARENA by 26 px, 26 px off every collider (touchdown 13 px), away from other notes. Catchable (z < 60) for ≥ 0.4 s
  before resting.
- **Pendulum sway** (`rot`, `rotV`): `rot'' = −ω²·rot − 2ζω·rot'` (semi-implicit Euler). In the air ω = 2π·1.3, ζ = 0.05,
  launched with amplitude 0.32–0.45 rad (pop notes 0.2–0.32) at a random phase; the ground point drifts
  `x = base − 4·rot/0.45` with the swing. Each touchdown kicks `rotV` by 1 rad/s, energy capped
  (`rot² + (rotV/ω)² ≤ 0.45²`) so |rot| never exceeds 0.45. On the roof ω = 2π·1.6, ζ = 0.25: a decaying wobble that
  is gone in ≈ 1.5 s, and the drift brings the note back to landX exactly. No flip, no `spin`/`wob`.
- **Rest.** `state = 'ground'`, `z = (6 + 3·sin(2π·0.8·age))·smoothstep(t/0.45)`: it rises softly off the roof into the
  hover-bob (no jump; max |Δz| per step < 5 px over 200 test notes). `life = rest time + noteLife`; at `age ≥ life`
  it is removed with `fade {id,x,y}` (renderer fades alpha in the last `blinkTime` s; weather `sink(x,y)`).
- **Pop notes** rise straight out of the roof to 44–56 px and float back in 1.0–1.1 s, one soft bounce.
- **Claim.** `claim = 'hoot'` while Hoot is fetching it; Juni can still catch it (Hoot lets go).

## 5. Hoot the owl (the twist)
- **Call.** In `_catch` (Juni's or Hoot's), when `combo ≥ 5` and `combo % 5 === 0`, `hoot.state === 'off'` and
  `cooldown ≤ 0`: she enters (`hootIn {x,y,dur}`, `stats.hoots++`, `left = dur = hootTime`, `catches = 0`). If that
  catch also finishes the song she comes at the next season's `go` instead (not during the celebration).
- **Enter.** Starts above the top edge (drawn point 70 px above it) on the side away from Juni, z = 90, flying
  200 px/s towards a point beside Grammo; 'help' once she is on screen (≥ 0.5 s) or after 1.4 s.
- **Help** (`left` counts down while she helps, in every phase but 'over'): every 0.25 s without a note she picks
  the note whose spot (landing spot for a flying note) is ≥ 200 px from Juni and that she can reach before it fades,
  cost = distance from her + 60 if still flying − 30 per second under 8 s left (soon-to-fade first). She sets
  `note.claim = 'hoot'`, `hoot.target = id`. With nothing to fetch she circles lazily above Grammo (aims 0.6 rad ahead
  on a 170 × 105 px ellipse at 120 px/s).
- **Flight** (ground plane): desired velocity = towards the goal × min(hootSpeed, √(2·700·0.7·d)); the velocity moves
  towards it by at most 700 px/s² (capped acceleration, so every turn is a smooth curve and the arrive profile
  bleeds speed before the note — no orbiting); height spring `z'' = ω²(zT − z) − 2ω·z'` (ω = 7, critical damping)
  with `zT = 70 − 52·smoothstep(1 − d/80)`: a smooth swoop to 18 px over the last 80 px whose bottom has zero slope
  (no jitter). `face` eases to sign(vx) (dead zone 30 px/s), `bank` = eased lateral acceleration / 700, `flap`
  advances at 3 Hz gliding and 6 Hz when climbing (vz > 15), accelerating hard (> 0.45·700) or entering/leaving,
  eased; `frame = flap mod 1 < 0.5 ? 'fly1' : 'fly2'`, `'catch'` for 0.35 s after a catch.
- **Catch** when her ground point is within 24 px of the note's and `note.z < 60`: the normal `note` event with
  `helper: true` — same score `10 + 2·min(10, combo)`, combo + 1, combo window refreshed, song meter + 1 (`got`,
  `idx`), `stats.hootNotes++`, `hoot.catches++`. She climbs back to cruise and looks again after 0.3 s.
- **Letting go.** Juni within 110 px of her note → she lets Juni have it (1.5 s skip); chasing one note > 4 s → she
  gives up on it (3 s skip). Measured over 16 bot games: chase ≤ 2.5 s, angle swept round a note ≤ 29°, accel ≤ 700,
  speed ≤ 260, ≤ 2.7 px per step, no vz reversals inside a swoop.
- **Leave** when `left ≤ 0`: claim released, `hootOut {reason:'time'}`, she flies up and off the top (aim 180 px
  along her heading, far above the stage) at up to 320 px/s, climbing to z = 110; once her drawn point is 70 px above
  the top: `state = 'off'`, `cooldown = 10`. The cooldown counts down while she is off.
- Soots and the cocoa ignore her; she never gets hurt; a pinch ends the combo but not her visit. She keeps flying
  through the clear and the next intro (no catches then). Game over: `hootOut {reason:'over'}` and she flies off;
  `reset()` clears everything.

## 6. Soot puffs: rolling, hops, seek + wander (unchanged)
- **Rolling.** Each step `roll += s·(ground distance moved)/sootR`, s = +1 rolling right, −1 left; mostly vertical
  motion keeps the last sign (no flicker). `walk` = half-turns travelled.
- **Hops** (`z, vz`, gravity 1100 px/s², take-off 130–170 px/s → 8–13 px, 0.24–0.31 s; `sootHop {id,x,y}`; at most one
  per 0.4 s): the end of the roll-in (`sootIn {id}`), hitting a prop or another soot faster than 22 px/s (bounce with
  restitution 0.45, 1.22× hop), a sharp turn, the bump on Juni.
- **Squash** damped spring (2.4 Hz, ζ 0.3) kicked by speed changes, landings, half turns and knock-backs.
- Moods: chase (3–6 s) / wander (2–4 s, 0.7× speed), `chaseFrac`; tangent-point steering around props; separation;
  speed ≤ `sootSpeed` (≤ 0.5 × Juni). After a bump: dizzy 1.5 s, then a wander spell away from Juni.

## 7. Weather (particles)
Sprites only `petal firefly glint leaf snow wisp smoke dust sparkle spark feather`; layers `ground` (soot dust),
`air` (ambience, horn puffs, horn sparks, sink sparkles), `front` (bursts). Cap 260; ambience never evicts, a burst
may evict the oldest ambient particle. Ambient counts: spring 18, summer 17, autumn 25, winter 34.
- **Spring:** 14 petals that sink at 16–28 px/s while swinging `x = A·sin(ωt+φ)` (A 14–26 px, ω 1.4–2.2 rad/s), tilted
  into the swing (`rot = tilt·cos(ωt+φ)`, tests: tilt and sideways velocity agree > 90 % of the time), sinking slower
  at the ends of the swing, tumbling (`flipX = cos` of a slower phase), drifting slightly right; plus 4 glints.
- **Summer:** 12 fireflies (velocity relaxes towards a random drift target re-picked every 0.8–2 s, ≤ 20 px/s, soft
  blink every 2.2–4 s) + 5 glints near the top.
- **Autumn:** leaves in 3 depth layers (12/8/5): farther = smaller (9–12 vs 21–26 px), slower (45–65 vs 145–185 px/s),
  dimmer (α 0.35–0.5 vs 0.8–0.95), always left → right, slowly sinking with a bob, spinning and turning over (`flipX`).
  **Gusts** every 3–7 s: a smooth sin² bump of +60–120 % speed (1.5–2.8 s) that also lifts the leaves and spins them
  faster (`weather.gust` is exposed).
- **Winter:** snow in 3 depth layers (16/10/6): far 5–7 px, 16–24 px/s, α 0.35–0.5; near 13–17 px, 52–68 px/s,
  α 0.75–0.9; gentle sway, slight wind. Plus 2 chimney wisps near the top edge (y 150–185) that rise with decaying
  buoyancy (≈ 50–80 px), sway, spread ×1.6–2.1 and fade, with a 2–6 s pause between.
- **smoke(x,y)** (every 1.4–2.4 s from SPOUT): a cream puff leaving the horn upwards, drag, grows ×2.2–2.8, fades in
  2–2.8 s. **splash(x,y):** 6–8 gold sparks thrown up 120–210 px/s that fall back onto Grammo (55–80 px below).
  **dust(x,y):** lavender soot dust on the ground layer. **sink(x,y):** 3–4 small sparkles rising 30–55 px/s, staggered,
  fading over 0.7–1 s.
- Bursts: `sparkle`, `spark`, `stars` (tinted sparkles, up and falling back), `notes` (10 flecks in the 4 note colours
  + 4 glints), `confetti` (tinted sparks, quadratic drag + flutter damping → ≈ 130 px/s, tumbling), `feathers`
  (6 owl feathers puffed out, then sinking ≤ 34 px/s with the petal flutter).

## 8. Bot
Re-plans every 0.05 s (skill 1) … 0.6 s (skill 0) on a stale soot snapshot (its reaction delay). Goal = the cheapest
note: distance + a penalty for soots near it + a big penalty if it would fade first; flying notes count at their
landing spot. **Hoot:** notes with `claim === 'hoot'` are skipped unless Juni is clearly closer (< ½ of Hoot's
distance); with nothing else to do while Hoot is around it waits in the most open spot near where it is. A cocoa
wins when a heart is missing; soots inside the danger radius (60 → 130 px) push the steering away. Skill 1 clears
the first loop on Normal in 10/10 seeds (≈ 53 s a season); the skill-0.8 title bot survives 70 s on Normal in 8/8.

## 9. Playtest player models (`tests/sim/players.js`)
`kid4` (slow, sloppy, half-blind to soots, lets go of the screen, races Hoot for notes) and `adult` (reads shadows,
avoids soots, `letHootWork`: leaves Hoot's notes to her). `playtest.js` adds `kid4lazy` and `kid6`; `audit.js` adds
`adultGreedy` (ignores Hoot's claims) and the exploit `hootFarm` (parks in front of Grammo whenever Hoot is there).
Hoot counterfactuals: `SET=hoot` in `playtest.js`, the `noHoot` jobs in `audit.js` (same seeds, `hootCombo = ∞`).
