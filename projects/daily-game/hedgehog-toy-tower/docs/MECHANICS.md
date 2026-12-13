# Quill's Toy Tower — mechanics

Owner: mechanics engineer. Code: `game/js/{rng,world,weather,bot}.js`. Tests: `node tests/unit/run.js` (40 tests, ≈ 3 s; add `--stats` for the bot sweep).
Playtest: `node tests/sim/floors.js` (per-floor pacing + gravity fairness), `node tests/sim/run.js`, `node tests/sim/playtest.js` (`--quick` = ¼ seeds).
All numbers live in `QTT.World.CONFIG` / `World.GRAVITY`; this page explains them. Units: logical px (960×540 stage, y down), seconds, radians.

Internal names are kept from the fork (DESIGN §1): `pip` = **Quill** (the skateboarding hedgehog), friend/critter = **toy**, burrow/hole = **toy box**,
`firefly` = **coin**, `gold` = **star coin**, `leaf` = **heart**, lily pad = Quill's **shelf**, `zone` = **floor**, chapter = floor.

## 1. Simulation model
- `World.update(dt)` accumulates time and runs fixed sub-steps of **1/120 s** (`CONFIG.STEP`). `dt` above 0.5 s is clipped.
  `world.alpha` = leftover / STEP, for render interpolation between `hPrev → h` and `(px,py) → (x,y)`.
- No DOM, no `Date`, no `Math.random`: everything random comes from `QTT.RNG(seed)` (mulberry32). Same seed + same taps at the same
  times = the same game (unit tests compare full event logs, with uneven frame times too; the weather is deterministic as well).
- **The hit is decided at tap time.** Quill's ollie is only the visible consequence; taps are never queued behind his flight.
- The one rule for the child: a toy **holding a coin** (`type` `'firefly'` or `'gold'`) → boop it; a toy **napping** (`'sleepy'`,
  closed eyes + nightcap) → leave it alone (a tap answers `'wrong'`).

## 2. The twist: gravity per floor
| floor (zone) | `BIOMES` | name | `World.GRAVITY` | `world.g` px/s² | hop T (from the shelf) | return T | up-time factor |
|---|---|---|---|---|---|---|---|
| 0 | `blocks` | Block Workshop | **1.0** | 2600 | 0.43–0.55 s | 0.49–0.61 s | 1.000 |
| 1 | `plush` | Plushie Loft | **0.7** (floaty) | 1820 | 0.49–0.66 s | 0.57–0.73 s | 1.078 |
| 2 | `trains` | Marble Run Room | **1.3** (heavy) | 3380 | 0.33–0.48 s | 0.39–0.55 s | 1.000 |
| 3 | `attic` | Starry Attic | **0.5** (moon) | 1300 | 0.54–0.78 s | 0.63–0.88 s | 1.166 |

`world.gravity = World.GRAVITY[zone]` (read live through `World.gravityOf(zone)`), `world.g = CONFIG.G · gravity`, both set in
`_enterLevel` and both in `getState()`. Loops repeat the same four gravities.

**Same path, stretched time.** Every flight is a parabola under `g = G·γ`. Its time is the 1× time stretched:
```
T(γ) = T_base / √γ        (T_base = the 1× hopT / returnT worked out with CONFIG.G, §5)
vx(γ) = Δx / T(γ) = √γ · vx(1)      vy(γ) = (Δy − ½·gγ·T(γ)²) / T(γ) = √γ · vy(1)
apex rise = vy² / (2gγ) = vy(1)² / (2g)        → unchanged
```
So landing points and apex heights are identical on every floor (the `SKY_Y` = 96 limit holds at any γ, tested from the shelf, after
mid-air re-aims and in long bot games), and only the rhythm changes: floaty, dreamy ollies at 0.5× (×1.41 slower), snappy ones at 1.3×
(×0.88). `World.hopT(x0,y0,x1,y1, gravity)` and `World.returnT(y0,y1, gravity)` take the factor as an optional last argument (default 1).
Quill's tilt uses `TILT_SOFT·√γ`, so his lean along the path looks the same on every floor.

**Each flight keeps its own g.** `_fl.g` is stored at take-off and `_pip` evaluates `y = y0 + vy0·t + ½·_fl.g·t²`, so a floor change
mid-flight (normally impossible: `CLEAR_T` 1.2 s > the longest flight, but `gotoLevel` can do it) never bends the arc; he lands on time,
then the hop home uses the new floor's g.

**Fairness: toys wait a little longer on floaty floors.**
```
upFor ×= 1 + UP_GRAV_K · max(0, 1/√γ − 1)        UP_GRAV_K = 0.4  →  ×1.078 at 0.7, ×1.166 at 0.5, ×1 at 1.0 and 1.3
```
Evidence (`tests/sim/floors.js`, 160 seeds × 3 difficulties × 5 players × 4 floors, each run starting on that floor): because the hit is
decided at tap time, slower ollies only cost the players who *wait for Quill to land* before tapping again (the harness models that with
`waitPip`: kid3 75 %, kid4 60 %, kid5 45 %, parent 25 % of toys). Versus the no-twist control (`World.GRAVITY = [1,1,1,1]`):

| variant | Δ cleared (%-points) / Δ hearts lost per floor — F2 0.7× | F3 1.3× | F4 0.5× |
|---|---|---|---|
| gravity, no compensation (`UP_GRAV_K` 0) | −0.2 / −0.01 | −0.2 / −0.01 | +0.1 / 0.00 |
| **K 0.4 (shipped)** | **+0.8 / −0.06** | **−0.2 / −0.01** | **+2.3 / −0.12** |
| K 0.6 | +2.1 / −0.12 | (−0.2) | +3.3 / −0.17 |
| K 1.0 | +2.8 / −0.15 | (−0.2) | +4.7 / −0.25 |

The average cost without help is ≈ 0, but the slowest watcher (kid3 on Easy) lost 4 points of clear rate on the Plushie Loft; K 0.4 erases
that (+1) and makes the attic a touch kinder (kid3 Easy F4 65 → 71 %) without turning it into a free floor (K ≥ 0.6 gave kid5 on Normal
+21 points on the attic). **Deviation from DESIGN §4b:** the formula is clamped at 1 for γ > 1. With the plain formula the Marble Run
Room's toys left 7 % sooner (K 0.6) while the quicker ollies give the player nothing back, and it became the hardest floor (kid5 Normal F3
clear 45 → 33 %; at K 1.0 18 %).

**Booped toys wait for Quill.** A booped toy sinks `BOOP_AFTER` = 0.32 s after Quill lands on it, or after `holdFor` if he never lands
(he re-aimed elsewhere). `holdFor = max(BOOP_HOLD_MAX 0.9, T_flight + BOOP_HOLD_PAD 0.15)`, set at the tap. The longest ollie at 0.5× is
0.78 s < 0.9, and the pad covers anything longer (tested for every hole pair, with a mid-air re-aim, under every γ). `BOOP_T` (0.18 s on the
head) stays fixed on every floor: the high-five is a beat, not physics, and `BOOP_AFTER` 0.32 > `BOOP_T` keeps the toy under him until he
has left.

Events: `levelUp {level, zone, loop, name, gravity, prevGravity}` (render shows "Gravity shift!" when `gravity !== prevGravity`).

## 3. CONFIG (rules)
| key | value | unit | why |
|---|---|---|---|
| `POINTS` | 10 | pts | × `mult` per coin |
| `GOLD_X` | 5 | × | a star coin = 5 × 10 × mult |
| `MULT_AT` | [5, 10] | combo | ×2 from combo 5, ×3 from combo 10; `combo {n}` event at 5, 10, 15… |
| `CLEAR_BONUS` | 50 | pts | per floor cleared |
| `LEVEL_GOAL` | 15 | coins | per floor; a star coin counts 1 |
| `START_LEAVES` / `MAX_LEAVES` / `LEAF_EVERY` | 5 / 5 / 12 | hearts, coins | +1 heart every 12 coins (total), never above 5 |
| `GOLD_P` / `GOLD_AFTER` | 0.10 / 3 | share, pops | from the 4th pop of a floor, 10 % of coin pops are star coins; never the first pop |
| `GOLD_UP_K` | 0.90 | × | a star coin stays up a little shorter |
| `UP_GRAV_K` | **0.4** (new) | — | §2 |
| `BOOP_HOLD_MAX` / `BOOP_HOLD_PAD` | 0.9 / **0.15** (new) | s | §2 |
| `FAIR_T` / `FAIR_HURRY` | 1.7 / 0.35 | s | no coin holder visible for 1.7 s → the next pop holds one and comes within 0.35 s (may exceed max-up by one). Measured max gap 2.0 s. |
| `MAX_FIREFLY_STREAK` | 2 (Easy: preset `maxStreak` 3) | pops | after that many coin pops in a row while no napper is up, the next pop is a napper |
| `MASH_N` / `MASH_WINDOW` / `MASH_NAP` | 3 / 1.0 / 1.5 | taps, s, s | 3 empty taps within 1 s → Quill naps 1.5 s (taps `'busy'`, combo reset, event `nap`, **no heart lost**) |
| `HIT_MIN_H` | 0.25 | h | a toy is tappable in `rise`/`up` once a quarter out |
| `START_DELAY` | 1.5 | s | floor start → first pop (sign + voice). The **first pop of every floor holds a plain coin**. |
| `CLEAR_T` | 1.2 | s | levelClear → levelUp (elevator): everything sinks, no pops, taps `'busy'` |
| `VACATE_GAP` | 0.22 | s | a box that just emptied delays the next pop a little |

### Difficulty presets (`CONFIG.DIFFICULTY`, unchanged — see §8 for why)
| preset | `up` (s) | `interval` (s) | `maxUp` F1/F2/F3/F4 | `missCosts` | `fireflyP` | `maxStreak` |
|---|---|---|---|---|---|---|
| easy (default) | 2.8 | 3.0 | 2 / 3 / 3 / 3 | no | 0.75 | 3 |
| normal | 1.9 | 1.8 | 3 / 3 / 4 / 4 | yes | 0.60 | 2 |
| hard | 1.35 | 1.3 | 3 / 4 / 4 / 5 | yes | 0.50 | 2 |

- Up time = `max(UP_MIN, up / speed) × U(0.88, 1.12)` × `GOLD_UP_K` (star coin) × the gravity factor (§2). Interval `= max(INTERVAL_MIN, interval / speed) × U(0.8, 1.2)`.
- `speed = (1 + LEVEL_SPEEDUP·zone) · (1 + LOOP_SPEEDUP·min(loop, 4))`, 0.08 and 0.15; `UP_MIN` 0.8 s, `INTERVAL_MIN` 0.4 s.
- `missCosts`: a coin holder ducking un-booped always emits `miss {hole}`, but costs a heart (and the combo) only on Normal/Hard.
  A napper boop costs a heart and resets the combo on every difficulty.

## 4. Spawning rules
1. Never into an occupied box (a sinking toy still occupies it). 2. Not into the box that emptied last, unless it is the only free one.
3. Live toys (not sinking) ≤ `maxUp[zone]` (+1 only for a fairness pop). 4. Type: first pop of a floor → coin; fairness → coin; streak rule →
napper; else `fireflyP`; a coin pop from the floor's 4th pop on is a star coin with `GOLD_P`. 5. Kind (`teddy` / `robot` / `bunny`) is random.

## 5. Motion
### Toy pop height `h` (0 = hidden, 1 = fully up)
- **rise / up**: damped spring `h'' = ω²(1 − h) − 2ζω h'`, **ζ = 0.63, ω = 34 rad/s** → peak **h ≈ 1.08 at ≈ 0.11 s**. `rise` 0.22 s, then `up`.
- **sink**: `h = h0·(0.5 + 0.5·cos(π·t/0.2))`. **wow** (napper tapped): stays up 0.4 s, then sinks.
- **booped**: stays up; when Quill lands a happy bounce `+0.07·sin(πu)·(1 − 0.4u)` over 0.25 s, sinks 0.32 s after the landing (§2 for `holdFor`).

### Quill (ballistic hedgehog on a skateboard)
`pip.(x, y)` is his **feet point** (wheel bottoms). Home = the shelf **(480, 132)**. Head point of hole i = `(bx, by − 112s + (1 − h)·140s)`.
Coin point = `(bx, by − 31s)` (toy-local (70, 94)). Every flight is evaluated in closed form (no drift):
```
x(t) = x0 + vx·t            vx = Δx / T
y(t) = y0 + vy·t + ½·g·t²   vy = (Δy − ½·g·T²) / T      → (x(T), y(T)) = target exactly;  g = _fl.g = world.g at take-off
```
- **ollie** (tap on a coin holder → `'hop'`, `pipLaunch`): `T_base = clamp(0.30 + 0.00035·dist, 0.30, 0.48)`, stretched so the take-off
  points up by at least `√(2G·HOP_LIFT)` (20 px rise, capped at `HOP_LIFT_MAX` 0.55 s), shortened if the apex would pass `SKY_Y` 96;
  then `T = T_base/√γ`.
- **landing**: `'boop'` for `BOOP_T` 0.18 s, `squash = 1` (decays `e^(−11t)`), `pipLand {x, y, hole}`; he rides the toy's bounce.
- **return** (`'return'`): `T_base` from an apex 40 px above the shelf: `√(2(y0 − top)/G) + √(2(y1 − top)/G)` clamped to [0.42, 0.72] s,
  then `/√γ`. Landing: `pipHome {x, y}`, `squash = 1` (render: `weather.burst('ripple', 480, 134)` = the dust ring), `'home'`.
- **re-aim**: a tap mid-air / on a head / flying home starts a fresh parabola from his current point. **dizzy** (napper 0.6 s, mash nap 1.5 s):
  `'busy'` for the first 0.35 s, tilt wobble `0.3·sin(2π·3t)`, then home.
- **tilt** eases (14/s) toward `face · atan2(vy, |vx| + 260·√γ)` in the air, 0 on the ground, ±0.45 rad (clockwise positive).

## 6. Weather (`QTT.Weather`)
`setLevel(zone, { instant, gravity })` — `gravity` defaults to `World.GRAVITY[zone]`; every particle keeps the γ it was born with (no jump in a
swing during the 1.0 s crossfade). Cap **60** particles (bursts evict old sparkles first), **12** rings. `Weather.SPRITES[zone]` lists each floor's
sprites (bursts add `sparkle`/`star_tw` anywhere); `Weather.ALL_SPRITES` = every sprite the module can emit.

| floor | particles (sprite) | motion (γ = gravity factor) |
|---|---|---|
| blocks 1× | 16 dust motes (`glow`, 75 % back) in the window's sunbeam `Weather.BEAM` (band x 150–430 at y 70, slanting +0.55 px/px down to y 470); a paper plane (`plane`, front) every 4–9 s, one at a time | mote: Ornstein–Uhlenbeck velocity (τ 1.5 s, ≈ 5 px/s jitter) + settle 3γ px/s + a soft wall that keeps it in the beam (> 95 % inside); brighter in the middle of the beam. Plane: **Lanchester phugoid** `V' = −g sinθ − g(V/V0)²/LD`, `θ' = (g/V)((V/V0)² − cosθ)` with g = 240γ, V0 = 120√γ px/s, L/D = 7 (1/120 s sub-steps); thrown at 1.3–1.5 V0 it climbs, trades speed for height, swoops (period ≈ 4.4·V0/g ≈ 2.2 s at 1×, lightly damped) and sinks ≈ 1/7 overall; `rot = −θ·dir` (nose along the velocity), `flipX` when flying left |
| plush 0.7× | 6 feathers (`feather`, 30 % back), 6 soap bubbles (`bubble`) | feather: pendulum `θ = A sin(ωt+φ)`, A 0.55–0.95 rad, **ω = (1.6–2.4)·√γ**, R 18–34 px; x = cx + R sinθ, **lifts 0.9·R(1−cosθ) at the swing ends**, rot = 1.2θ; pivot sinks **(16–26)·γ px/s** (linear drag) + draught. Bubble: rises **(26–42)·√γ px/s** (buoyancy vs drag), wobbles ±8–18 px at 1.6–2.6 rad/s, breathes ±5 %, pops at y 70–230 (0.12 s swell ×1.35 + fade, 4 tiny sparkles), a new one rises from below |
| trains 1.3× | 14 confetti (`confetti_0/1`, 30 % back); steam (`steam`, back): a "choo" of 3 puffs 0.28 s apart from the left or right edge every 2.5–5 s (≤ 9 puffs) | confetti: `vy' = (vt − vy)/0.35 s`, **vt = (55–85)·γ px/s**; sideways flutter (3–5.5)√γ rad/s; spin 4–9 rad/s; tumble 6–11 rad/s → `flipX = cos(tumble) < 0`, edge-on dimmer. Steam: slides in at 70–100 px/s decaying `e^(−t/0.8)`, rises (28–42)·√γ px/s slowing, grows 28–36 → 80–105 px (`1 − e^(−t/0.7)`), alpha 0.55 fading over ≈ 2.4 s |
| attic 0.5× | 8 twinkle stars (`star_tw`, back, y 22–185), 10 glow dots (`glow`), a balloon (`balloon`, back) every 7–14 s, one at a time | star: `alpha = 0.3 + 0.7·s³`, size ±15 %, slow spin. Glow: slow Lissajous loops (0.12–0.3 Hz) round a drifting centre, blink every 2–3.6 s (0.15 s rise, 0.5 s fade). Balloon: `vy' = (−vt − vy)/0.8 s`, **vt = (38–52)·√γ px/s**, drifts ±14 px, **pendulum sway rot = (0.10–0.16)·sin((1.4–1.9)√γ·t)** |

Bursts: `'sparkle'` 8 (140–240 px/s, drag 4/s, fall 160·γ px/s², 0.5–0.75 s); `'gold'` 12 (170–300 px/s, every third a `star_tw`, 0.7–1.0 s);
`'ripple'` two dust rings (R 34 and 22, the second 0.12 s later, life 1.0 s, `r = 2 + R(1 − e^(−3t/life))`, `alpha = a0(1 − t/life)^1.5`) —
for `pipHome` at the shelf (≈ (480, 134)). There are no ambient rings any more (no pool).

Tested: 10 simulated minutes on every floor × γ ∈ {0.5, 0.7, 1, 1.3} stay ≤ 60 particles, finite, near the stage and show exactly their floor's
sprites; fall speeds scale as stated; feather lift; plane speed/height trade and nose; bubble pops; steam growth; balloon sway; determinism.

## 7. Bot (`QTT.Bot`) — unchanged
Reaction `lerp(1.1, 0.25, skill) × U(0.8, 1.3)` s (a star coin × 0.8); coin holder tapped with P = 0.75 + 0.25·skill; napper by mistake
with P = 0.18·(1−skill)^1.5 + 0.004; star coin first; ≥ `0.5 − 0.38·skill` s between taps. It needs no gravity model (hits are decided at tap time).

## 8. Playtest results (2026-12-13)
**Per floor** (`node tests/sim/floors.js`, 160 seeds, each run starts on that floor, stop at its clear, 300 s cap) —
clear time p50 s / cleared % / hearts lost, shipped CONFIG:

| diff | player | F1 1× | F2 0.7× | F3 1.3× | F4 0.5× |
|---|---|---|---|---|---|
| easy | kid3 | 77 / 78 % / 3.7 | 72 / 81 % / 3.8 | 73 / 70 % / 4.0 | 67 / 71 % / 3.8 |
| easy | kid4 | 58 / 98 % / 2.4 | 56 / 96 % / 2.6 | 56 / 98 % / 2.8 | 53 / 94 % / 3.0 |
| easy | kid5 | 50 / 100 % / 1.0 | 48 / 100 % / 1.3 | 47 / 100 % / 1.3 | 45 / 100 % / 1.7 |
| easy | parent | 43 / 100 % / 0.1 | 42 / 100 % / 0.1 | 41 / 100 % / 0.2 | 40 / 100 % / 0.2 |
| easy | bot 0.5 | 42 / 100 % / 0.1 | 41 / 100 % / 0.2 | 40 / 100 % / 0.2 | 39 / 100 % / 0.2 |
| normal | kid5 | 43 / 58 % / 4.3 | 41 / 59 % / 4.0 | 39 / 42 % / 4.4 | 38 / 42 % / 4.5 |
| normal | parent | 39 / 100 % / 1.2 | 37 / 99 % / 1.1 | 37 / 98 % / 1.3 | 36 / 99 % / 1.2 |
| normal | bot 0.5 | 37 / 99 % / 0.7 | 37 / 100 % / 0.8 | 36 / 100 % / 0.9 | 35 / 100 % / 0.8 |
| hard | parent | 35 / 98 % / 1.6 | 34 / 93 % / 1.8 | 33 / 92 % / 2.1 | 32 / 94 % / 1.9 |
| hard | bot 0.5 | 35 / 99 % / 1.4 | 33 / 100 % / 1.4 | 33 / 95 % / 2.3 | 32 / 98 % / 1.9 |

(kid3/kid4 do not clear Normal/Hard floors: those are adult difficulties.) Slowest/fastest floor ≤ 1.15× for every player: the floors feel
equally long; the gravity changes the feel, not the length.

**Pacing (aim 45–90 s per floor).** The audience (kids on Easy) is inside it: 45–77 s. Adults are a bit under: Easy 40–43 s, Normal 36–39 s,
Hard 32–35 s. Tried and **not shipped**: spawn `interval` +17–20 % on Normal/Hard (+2–3 s only: pops are gated by `maxUp` and up time, not
the interval), `fireflyP` −0.08 (+1 s, more nappers), and the coin goal — the only real lever: `LEVEL_GOAL` 18 → parent 43–52 s, bot 0.5
42–50 s, but kid3 on Easy falls to 68–75 % cleared (20: 53–57 %). DESIGN/REQUIREMENT fix "15 coins finish a floor", so the recommendation for
the lead is an optional **per-difficulty goal** (Easy 15, Normal 18, Hard 20 → ≈ 45–50 s per floor for adults) if longer adult floors are wanted.

**Other sweeps** (`run.js --quick`, `playtest.js --quick`): Floor 1 on Easy cleared by kid3 81 % / kid4 98 % / kid5 100 % (p50 75 / 59 / 50 s);
max gap between pops 3.8 s, max time with no coin holder visible 2.0 s, Quill's feet y 96…368 px, no NaN. Bot sweep (`--stats`, 900 s): Easy
skill 0.3 clears 21 floors at ≈ 45 s each; Normal skill 0.5 lasts 558 s; Hard skill 0.8 never dies.

## 9. Contract notes (vs DESIGN §5)
- `pop` carries the toy's type as **`critterType`** (the event's own `type` is `'pop'`).
- `levelUp` also carries **`prevGravity`** (the previous floor's factor; = `gravity` for the first floor) for the "Gravity shift!" sign.
- Up-time gravity factor clamped at 1 for γ > 1 (§2). Hop T up to 0.55 s at 1× (DESIGN 0.48) for a real ≥ 20 px rise; return T 0.42–0.72 s at 1×.
- Extra statics: `World.GRAVITY`, `World.gravityOf(zone)`, `World.upGravFactor(γ)`, `World.TYPES`, `World.ballistic(x0,y0,x1,y1,T,g)`,
  `World.hopT(x0,y0,x1,y1[,γ])`, `World.returnT(y0,y1[,γ])`. Extra state: `alpha`, `difficulty`, `clearing`, `napT`, `stats.levelTimes`.
  Extra event fields: `pipLaunch.tx/ty/kind`, `pipLand.hole`, `nap.t`.
- `tapHole` returns `'busy'` during the dizzy lock, the nap and the level-clear pause; `'none'` for a bad index, after game over, or a tap
  outside every hit zone; `'empty'` for an empty / booped / sinking toy.
- Weather: `Weather.SPRITES[zone]` = `[['glow','plane'], ['feather','bubble'], ['confetti_0','confetti_1','steam'], ['star_tw','glow','balloon']]`,
  `Weather.ALL_SPRITES`, `Weather.CAP`, `Weather.RIPPLE_CAP`, `Weather.SHELF`, `Weather.BEAM`, `Weather.PLANE`. `Weather.POOL` and
  `Weather.TUMBLE` are gone. `rot` is applied after `flipX` (a left-flying plane climbing has `rot > 0`).
