# Tuck's Egg Parade — Mechanics

Files: `game/js/rng.js` (`TE.RNG`), `game/js/world.js` (`TE.CONFIG`, `TE.DIFFICULTY`, `TE.BIOMES`, `TE.World`),
`game/js/weather.js` (`TE.Weather`), `game/js/bot.js` (`TE.Bot`). Contract: `docs/DESIGN.md` §5.1–5.4.
Tests: `node tests/unit/run.js [name filter]` (30 tests, about 13 s). Balance: `node tests/sim/players.js quick [N] [maxMin]`
(kid / casual / spam player models), `node tests/sim/deep.js base|hard|fair [N] [maxMin]` (toddler, kid, finger, casual, bots,
exploit probes; `fair` = same seeds with / without the golden egg), `node tests/sim/playtest.js pacing|bots|exploits|stability|arenas [N] [maxMin]`,
`node tests/sim/run.js [N] [maxMin]` (bots), `node tests/sim/orbit.js [N]` (finger on the egg),
`SWEEP=file.json node tests/sim/sweep.js [N] [model]` (config variants), `node tests/sim/browser.js` (real browser, needs Playwright).
Results go to `tests/sim/results/`.

The engine is the QA'd snake engine of the sister games (smooth turning, soft bounces, path-following parade, bonk / cut /
re-catch, hop, songs, levels, laps). Internal names kept: `w.hero` = Tuck, `w.notes` / `note` events = eggs in the moss,
`w.trail` = the egg parade, `biome` = chapter, `flip` / `action()` = **hop**. The scaffold's **wind is removed** (gusts,
drift, `w.wind`, `w.windNext`, `w.gustWarn`, `w._windT`, `gustNow`, events `gustwarn` / `gust`, the parade flutter `sx, sy`).
New: Tuck's waddle, egg rocking, rolling loose eggs, the golden egg (ported from `puffin-reef-parade`) and the `hatch` event.

## 1. Model and units
- Logical px (world coordinates = logical canvas coordinates), seconds, radians. y points down, so a **positive** heading
  change (and a positive `rock` / `rot`) turns **clockwise** on screen.
- `update(dt)` takes any dt (for example 0.1 × 64 at high game speed) and runs fixed sub-steps of `cfg.step = 1/120 s` with
  an accumulator `w._acc`. Same seed + same inputs at the same sub-step → identical state, whatever the dt partition (tested,
  incl. golden eggs and a bot game in the Glade).
- Each sub-step first saves `_px,_py` on Tuck, every parade egg and every egg in the moss (incl. the golden one). Renderer:
  `draw = _p + (now − _p) · (w._acc / w.cfg.step)`. `rock`, `rot`, `z`, `waddle` are smooth and used as they are.
- Hot loop: the path history is a `Float64Array` ring buffer (x, y and the turn rate there); the parade layout is one pass
  along it. 10 simulated minutes (world + bot at 60 fps) run in about 1.1–1.2 s.

## 2. Tuck
- **Speed**: target `v = min(speedMax, (speed0 + speedPerBiome·chapter)·speedLapMul^lap + speedPerNote·parade)`, ×0.4 in
  ready/cleared, ×0.85 while dizzy, eased at `speedAccel` (160 px/s²).
- **Steering**: the wished heading comes from `setDir`, or from the pointer target (ignored within `targetDead`; a target
  inside her turning circle on its side → keep walking straight until it can be reached, no orbiting the finger). Desired turn
  rate = `clamp(err·turnGain, ±turnRate·auth)`; the angular velocity eases to it at `turnEase` 12/s (no snap). Min radius
  ≈ 36 px. Dizzy: auth = 0.35. `lean` follows ω·v.
- **Waddle**: `hero.waddle += π · v·h / waddleStep` (22 px per step ⇒ ≈ 6.8 steps/s at 150 px/s, 4.8 on Easy), only while
  on the moss (`z = 0`): feet tucked in a hop. The renderer sways ±6°·sin(waddle) and bobs 2 px·|sin(waddle)|. Weather puffs
  a little moss dust once per 2π (every other step).
- **Wall slide**: a wish pointing into a bush she is within `wallSlide` (36 px) of becomes "along the bush".
- **Soft bounce** (`bounceHeading`): mirror, never straight back along the parade (≥ `bounceSep` 60° from the reverse), inward
  ≥ 15°, speed × 0.78, 0.15 s steering lock, `bounceGrace` 0.8 s without self-bonks; one `bounce` event per 0.08 s.
- **Hop** (`action()`): when `flip ≥ 1`. z = 4·H·u(1−u), H = 28 px, u = jump/jumpTime (0.65 s; Easy 0.8) — a true ballistic
  arc under constant gravity g = 8H/T² (530 px/s²; 350 on Easy). The renderer draws her up to ×1.35 bigger with a shrinking
  shadow. While z > `airZ` (6 px) she passes over her parade. Recharge `flipRecharge` 3 s (Easy 2.4). Events `flip` → `land`
  → `flipready`. Eggs are still caught while hopping.
- `frame` = `jump` > `ouch` (dizzy) > `happy` (pickup / cleared) > `idle`; `facing` ±1 with hysteresis.

## 3. Egg parade
- A path point every `pathStep` 3 px (with Tuck's turn rate at that moment); parade egg *i* sits at arc length
  `(i+1)·trailSpacing` behind Tuck on her exact path (tested to 1e-6). A small |sin| hop wave (`bounceAmp` 3 px) runs down
  the line; a caught egg hops onto the end over 0.25 s (`join` 0 → 1, `pop` 1 → 0).
- **Rocking** (`rock`, rad, + = clockwise, drawn about the egg's bottom): a damped spring per egg, semi-implicit Euler
  `rv += (−ω²(rock − target) − 2ζω·rv)·h; rock += rv·h`, ω = `rockOmega` 9 rad/s, ζ = `rockZeta` 0.35 (ω·h = 0.075: stable).
  `target = −rockLean · clamp(ω_path·v / (turnRate·speed0), ±1.5) + rockWaddle · sin(waddle − (i+1)·rockLag)`:
  - `ω_path` = the turn rate Tuck had at the egg's spot on the path (interpolated), so each egg feels the turn when *it*
    gets there; `ω·v` is its centripetal acceleration and the minus sign makes it **lean out** of the turn (rockLean 0.22 rad
    at full turn; tested: mean rock < −0.08 in a steady right turn);
  - the waddle drive (0.3 rad at ≈ 21 rad/s) is above the spring's resonance, so it is filtered to a ≈ ±4° rock at 150 px/s
    (bigger when Tuck slows down), each egg `rockLag` 0.55 rad later than the one before: a wave runs down the parade;
  - hard cap `rockMax` 0.35 rad (≈ 20°), velocity zeroed at the stop. Collisions never use `rock` (tested: same bonk step).
- **Self-bonk**: parade index ≥ `safeNeck`, distance < `bonkR` between **path positions (x, y)**; ignored while hopping,
  invulnerable, in `bounceGrace`, or in the soft `edgeSafe` strip. −1 heart, dizzy 0.6 s, the parade is cut and the rest goes
  **loose** (below); re-catchable after 0.35 s for `looseLife` (4 s) for `regrabPoints`.
- `w.song` = sum of `worth` over the parade (the song *is* the parade): a bonk lowers it, re-catches restore it.

## 4. Eggs in the moss
- `notesOnField` sleeping eggs (Easy 3, Normal 4, Hard 4); loose eggs and the golden egg don't count. Each is a random `kind`
  0..3 (looks only; **every egg can be caught**; `gold: false`). Spawn spot: ≥ `spawnMinDist` from Tuck (capped at 0.4 × the
  short arena side + 40), ≥ `spawnEdge` 40 px inside, ≥ 30 px from the parade, ≥ 70 px from other eggs and from a pending
  golden-egg spot, outside the avoid circles; 0.3 s `spawn`, then `idle`. Idle eggs rock sleepily:
  `rot = idleRock (0.07) · sin(1.7 t + id)`.
- **Catch** (distance < heroR + `pickPad`): joins the parade, `10 + 2 × parade` points, song +1, `note` event. Re-catch of a
  loose egg: 5 points, `regrab` + `note {regrab: true}`.
- **Loose eggs** (cut off by a bonk, `state 'loose'`) — they never break:
  1. *hop*: outward 70–140 px/s (away from the bonk ± 0.6 rad), up 150–230 px/s, gravity `looseG` 700 px/s² (apex 16–38 px),
     soft bounces (restitution 0.35, horizontal × `looseLand` 0.8 per touch-down) while `rot` tumbles at v/rollR;
  2. *roll*: rolling friction `v −= (rollDecel 70 + rollDrag 0.6·v)·h` (constant + a little viscous: stops in finite time,
     100 px/s → ≈ 1.0 s, ≈ 50 px), `rot += v/rollR·h` (rollR 11 px, spin sign per egg), heading drift
     `rollCurve · (lop + sin rot) · Δrot` (lop = ±0.3–0.7 per egg: an egg is lopsided, so its path curves toward its narrow
     end and wobbles with each turn), displacement × (1 + `rollPulse` 0.15 · cos 2·rot) (speeds up / slows each half turn);
  3. *bushes*: the velocity component into a bush is reflected × `bushBounce` 0.5; avoid circles push them out.

## 5. Golden egg — the twist (ported from puffin-reef-parade's golden sea star)
| Step | What happens | Tunables |
|---|---|---|
| clock | `w._goldNext` counts down only while `playing` and only while no golden egg is out: first `goldFirst` 10 s into each chapter, then `goldEvery` 18 s after the previous one was caught or finished hiding | |
| warning | at `_goldNext ≤ goldLead` (1.2 s): a spot is chosen (`_findSpot(goldMinDist 160, goldEdge 60)`: ≥ 160 px from Tuck, ≥ 60 px inside, outside the avoid circles, away from eggs); `w.goldWarn = {x, y, t}` (t counts 1.2 → 0), event `goldwarn {x, y, lead}` | Lumi flies there |
| spawn | at 0: `goldWarn = null`, the egg appears **at that spot**, event `goldspawn {x, y, id}`; state `spawn` `goldSpawnTime` 0.4 s: it wobbles in place (`rot = 0.35·sin(6πt)·(1 − 0.7·t/0.4)`), already catchable | |
| flee | rolls away (see below) for the rest of `goldLife` 9 s (Easy 11, Hard 7); the renderer blinks it when `life < goldBlink` 2 | |
| hide | `life ≤ 0`: state `hide` `goldHideTime` 0.5 s (slows to a stop, **cannot be caught**), event `goldhide {x, y, id}`, `goldMissed++`; then removed | Lumi twinkles it back |
| catch | song += `goldWorth` 5 (capped at songTarget), points = `(10 + 2·parade) × goldMul 5`, a golden egg (`gold: true, worth: 5`) joins the parade; events `note {gold: true, worth: 5, points}` + `gold {x, y, points, worth, id}`, `golds++` | |
| cut off | a golden parade egg cut by a bonk becomes a normal loose egg with `gold: true, worth: 5` (it rolls like the others); a re-grab gives 5 points and restores +5 song, not a new `gold` | |
| outside play | a warning pending when the chapter is cleared or lost is cancelled (`goldWarn = null`); never during `ready` | |

**Flee steering** (all eased, so it reads as a lopsided egg with a mind of its own): desired direction = slow wander +
flee from Tuck × 3·(1 − d/`goldFear`) (170 px; Easy 140, Hard 200) + inward wall push ∝ (1 − dw/`goldWall` 80)² + avoid-circle
push; the into-wall part is faded out near a bush (it rolls *along* it); when scared and cornered (≥ 2 walls near or the
wish cancels out) it **darts** sideways across Tuck's approach for `goldDartTime` 0.8 s at `goldDart` 1.3× (side latched).
Heading → desired + `goldWobble` 0.4 · (0.6·sin rot + 0.4·sin 2.3t) with turn rate ≤ `goldTurn` 2.6 rad/s (gain 4, eased 5/s);
speed eases (`goldAccel` 120 px/s²) to `goldSpeed` × Tuck's level speed × (`goldCalm` 0.45 … 1 by fear) (0.42 → 63 px/s
on Normal chapter 1; Easy 0.32 → 34 px/s; Hard 0.5). **Egg roll**: `rot += speed/goldRollR·h` (13 px), displacement ×
(1 + `goldPulse` 0.2 · cos 2·rot). `vx, vy` = the mean velocity (without the pulse; 0 on an axis it is clamped on). Hard
clamp inside the arena at `goldR` 18 px. Pick radius heroR + `goldPickPad` 20 (Easy 24, Hard 16).
Tested over 10 min of random play with a golden egg always out (Normal and Easy): never outside, never under the hop button,
never stalled, ≤ 1 of 300 2-s windows spent in a corner (it escapes every corner in < 3.5 s with Tuck parked at its mouth).

Hooks: `w.goldNow()` = the live golden egg (`spawn | flee | hide`) or null. `w.spawnGold()` = start the warning now (the egg
appears `goldLead` s later, Lumi gets her `goldwarn`), returns `w.goldWarn`; `w.spawnGold(true)` = the egg appears right now
(a `goldwarn` with the spot is still emitted first), returns it. Both are no-ops while one is out / announced.

## 6. Levels (chapters) and the hatch
- `startLevel(i)`: chapter = i % 4 (`TE.BIOMES` = The Mushroom Ring, The Bluebell Brook, The Honey Hollow, The Moonlit
  Glade), lap = ⌊i/4⌋, song = `songTargets[chapter] + songPerLap·lap` (cap 40), gold clock reset. `ready` 1.2 s → `go` →
  `playing`.
- Song done → `songdone` → **`hatch {eggs: [{x, y, kind, gold}], level}`** (the parade at that moment, front to back) →
  `cleared {bonus = hearts·100, level}`; then **the parade is emptied** (the chicks take over; `w.song` stays full), all eggs
  in the moss removed, hearts + `healOnClear`; after `clearTime` 2.4 s → next chapter (event `biome`). Last heart → `dead {score}`.
- Events, in full: `start`, `biome {biome, level, lap, name}`, `go {level}`,
  `note {x, y, kind, gold, worth, points, song, index, regrab}`, `regrab {x, y, gold, worth}`, `gold {x, y, points, worth, id}`,
  `goldwarn {x, y, lead}`, `goldspawn {x, y, id}`, `goldhide {x, y, id}`, `bonk {x, y, hearts, lost}`, `bounce {x, y}`,
  `flip {x, y}` (hop take-off), `land {x, y}`, `flipready`, `loosegone {x, y}`, `songdone {level}`, `hatch {eggs, level}`,
  `cleared {bonus, level}`, `dead {score}`. A reset emits `start`, `biome`.

## 7. Weather (`TE.Weather`)
Fixed 1/60 s steps, deterministic for any dt partition, catch-up capped at 5 s per call. Counts scale with the canvas area
(×0.6…×1.6; `fixed` emitters with √area ×0.75…×1.3). Hard cap 158 (fx ≤ `FX_MAX` 48); tested for 6 sizes incl. 720×1600 ×
4 chapters with all six bursts every 1.3 s, a 14-egg hatch of shell bursts every 3 s, a hop every 1.7 s, the waddle and
chapter switches: worst 108 / 102 / 113 / 112. Hand-over between chapters: new particles fade in over 2 s, old ones out.
**No wind.** Each chapter has its own gentle cosmetic breeze `wx.breeze` (ring 9,3 / brook 7,−2 / hollow 6,2 / glade 4,−1
px/s, slowly rotating ±0.35 rad and breathing ±35 %). All sprites are square (`size` = width = height); `additive` = draw
with `'lighter'`; `tint` = colour the white sprite.

| Chapter | Emitters at 960×540 | Motion |
|---|---|---|
| The Mushroom Ring | `petal` 10 back (depth 0.55) + 4 front (depth 1), `pollen` 12 | petals ("flutter"): terminal fall 16–24 / 30–40 px/s, a pendulum sway across (16–26 px/s · cos φ, φ at 2.2–3.2 rad/s), rot follows the swing (±0.5–0.8 rad) on a slow spin, turning over (flipX = cos of its own tumble phase), breeze ∝ depth. Pollen ("float"): buoyant, velocity eases (0.7/s) to a wandering ±6 px/s target + breeze, bob, soft alpha pulse |
| The Bluebell Brook | `bluepetal` 8 back + 3 front, `dew` 14, `glint` 4 (additive) | petals ("curl"): 12–20 px/s along a heading that turns at amp·sin(ωt) (slow loops), spin, 14–22 s life with fades; dew / glints: fixed spots, scale 0.45–1.1 + alpha pulse², at the bottom of a pulse 35 % hop to a new spot |
| The Honey Hollow | `leaf` 8 back + 3 front, `pollen` 9 | leaves: a falling-leaf pendulum — φ at 1.6–2.2 rad/s, glide 28–44 px/s · cos φ, sink `fall · (0.15 + 1.2 cos²φ)` (fast through the bottom of the swing, nearly still at its ends), tilt ±0.5–0.75 rad · sin φ, **flipX flips at the end of every swing** |
| The Moonlit Glade | `firefly` 10 / 8 / 4 in 3 depth layers (0.35 / 0.65 / 1, additive), `glint` 10 (additive) | fireflies: heading = sum of three incommensurate sines (a smooth noise path), speed ∝ depth, blink alpha = 0.08 + 0.92·max(0, sin φ)^1.5 (a slow glow with dark pauses), wrap |

`ambient`: ring warm (255,226,170) 0.03 / fog 0.02; brook cool (150,200,255) 0.04 / 0.03; hollow amber (255,180,80) 0.06 /
0.03; glade deep blue (20,40,110) 0.12 / 0.05; blended during the hand-over. `Weather.NAMES` = `ring brook hollow glade`.

**Tuck and bursts** (`update(dt, {hero})`, fx particles have `biome −1`):
- a moss-dust `puff` ("dustfx", back, tinted with the chapter's moss colour) once per waddle cycle (every other step) while
  she walks (speed > 25, on the ground), at the foot that stepped, drifting back and fading in 0.55 s;
- **hop take-off and landing are detected from `hero.jump`**: a `puff` burst (6 / 5) + a `ripple` ring on the moss (1 / 2)
  at her feet. The renderer does **not** burst for `flip` / `land`.
- `burst(sprite, x, y, n ≤ 12, tint?)`: `'puff'` (soft puffs 40–90 px/s in a flattened ring, drag 3/s, grow ×1.8, fade),
  `'ripple'` (rings 8 → 40–52 px, 0.14 s apart), `'sparkle'` (additive), `'shell'` (eggshell bits: out 50–120 px/s, up
  200–300 px/s under gravity 900 px/s² — apex 20–50 px — spinning 6–12 rad/s, one small bounce, then slide to rest and fade
  in the last 30 % of 0.9–1.3 s; (x, y) already include the height), `'feather'` (pops up 120–180 px/s, then air drag wins:
  falls at 10–16 px/s with a pendulum sway, 2.2–3 s), `'glint'` (twinkles appearing one after another, additive); anything
  else → `'sparkle'`. `tint` (e.g. the egg's colour) is copied onto every particle.

## 8. Bot (`TE.Bot`)
Uses only `setDir` / `action`; thinks every 0.05 s + (1 − skill)·0.25 s.
1. **Target**: the egg with the lowest `d/v + |Δθ|/turnRate` (+ a loop penalty inside the turning circle), loose ×0.6
   (skipped if it would vanish first), 25 % hysteresis. **The golden egg first** (cost ×0.3) when reachable before it hides:
   its position is predicted along its mean velocity (heading × speed) for the travel time (two fixed-point passes), the aim
   point leads it by a quarter of the travel time, and the rollouts compare with where it will be at each time t.
2. **Rollouts**: 7 turn rates over 0.35 + 0.45·skill s with the world's eased turn and bounce model. Danger = a parade egg
   within bonkR + margin (cost 1e5). Cost = closest approach to the target + a turn penalty.
3. **Hop** if the best line still bonks within 0.32 s and a hop clears it. Aim noise 0.3·(1 − skill) rad.
`bot.stats`: thinks, flips, trailFlips, notes, bonks, regrabs, golds, goldMissed, goldChases, levels, maxLevel.

## 9. CONFIG (normal) and difficulty overrides
| Key | Normal | Easy | Hard | Unit | Why |
|---|---|---|---|---|---|
| speed0 / speedPerBiome / speedMax / speedLapMul | 150 / 6 / 230 / 1.08 | 105 / 4 | 185 / 7 / 330 / 1.15 | px/s, × | ≈ 6 s to cross on Normal |
| turnRate / turnGain / turnEase | 4.2 / 9 / 12 | | 3.6 | rad/s, 1/s, 1/s | radius ≈ 36 px |
| waddleStep | 22 | | | px per step | ≈ 6.8 steps/s: a busy little penguin |
| trailSpacing / safeNeck / bonkR / edgeSafe | 20 / 8 / 14 / 36 | 20 / 8 / 12 / 40 | 26 / 3 / 18 / 0 | px, eggs, px, px | a long parade without many bonks for a 6-year-old |
| bounceAmp / bounceHz | 3 / 2.4 | | | px, Hz | a small hop wave (the rocking carries the life) |
| rockOmega / rockZeta / rockLean / rockWaddle / rockLag / rockMax | 9 / 0.35 / 0.22 / 0.3 / 0.55 / 0.35 | | | rad/s, –, rad, rad, rad/egg, rad | a heavy-bottomed egg: 2–3 visible swings after a turn, ≈ ±4° waddle rock, ≤ 20° |
| heartsMax / invulnTime / healOnClear | 3 / 1.5 / 1 | 5 / 1.8 | – / 1.2 / 0 | –, s, – | REQUIREMENT |
| jumpTime / jumpHeight / flipRecharge | 0.65 / 28 / 3 | 0.8 / – / 2.4 | | s, px, s | REQUIREMENT (longer hop on Easy) |
| notesOnField / spawnMinDist / pickPad | 4 / 160 / 16 | 3 / 110 / 28 | 4 / 180 / – | eggs, px, px | a real waddle between eggs; Easy generous |
| idleRock | 0.07 | | | rad | sleepy eggs |
| songTargets / songPerLap / songMax | 10, 12, 14, 16 / 2 / 40 | 8, 9, 10, 11 / 1 | 16, 20, 24, 28 / 3 | eggs | REQUIREMENT (Easy shorter) |
| notePoints / notePerTrail / regrabPoints / clearBonusPerHeart | 10 / 2 / 5 / 100 | | | points | REQUIREMENT |
| looseLife / looseMinAge | 4 / 0.35 | 5 | 3.5 | s | |
| looseSpeed / looseVz / looseG / looseBounce / looseLand | 70–140 / 150–230 / 700 / 0.35 / 0.8 | | | px/s, px/s, px/s², –, × | a little hop, one soft bounce |
| rollR / rollDecel / rollDrag / rollCurve / rollPulse / bushBounce | 11 / 70 / 0.6 / 0.12 / 0.15 / 0.5 | | | px, px/s², 1/s, rad/rad, ±, – | rolls ≈ 1 s and curves, stops well inside its 4 s |
| goldFirst / goldEvery / goldLead | 10 / 18 / 1.2 | | | s | DESIGN §5.1 |
| goldLife / goldBlink / goldSpawnTime / goldHideTime | 9 / 2 / 0.4 / 0.5 | 11 | 7 | s | Easy: time to toddle over |
| goldMinDist / goldEdge / goldR / goldPickPad | 160 / 60 / 18 / 20 | pickPad 24 | pickPad 16 | px | |
| goldSpeed / goldCalm / goldFear / goldAccel | 0.42 / 0.45 / 170 / 120 | 0.32 / – / 140 | 0.5 / – / 200 | × Tuck, ×, px, px/s² | catchable by a kid who follows it; Hard needs a plan |
| goldTurn / goldTurnGain / goldTurnEase / goldWobble | 2.6 / 4 / 5 / 0.4 | | | rad/s, 1/s, 1/s, rad | soft curves, never a snap |
| goldRollR / goldPulse | 13 / 0.2 | | | px, ± | the lopsided egg roll |
| goldWall / goldDart / goldDartTime | 80 / 1.3 / 0.8 | | | px, ×, s | never pinned in a corner |
| goldWorth / goldMul | 5 / 5 | | | song, × points | REQUIREMENT |
| readyTime / clearTime / step | 1.2 / 2.4 / 1/120 | | | s | |

## 10. Tuning results (2027-01-02)
`node tests/sim/players.js quick 16 6` and `node tests/sim/deep.js base 12 4` (landscape 960×540). **toddler** = 3–4 y:
0.6–1 s reaction, ±40° aim, never looks at the parade, finger still for 1.5–3 s every ~5 s. **kid** = 5–6 y: finger on the
nearest egg, 350–600 ms, ±25°, notices the parade 35 % of the time, does not lead the golden egg. **casual** = adult planner.
Models play about 1.5–2× faster than real children.

| Diff | Model | Died | Clear chapter 1 / 2 / 3 / 4 | s per chapter (median) ring / brook / hollow / glade | Bonks/min | Golden eggs/min |
|---|---|---|---|---|---|---|
| easy | toddler (12 × 4 min) | 0/12 | 100 % all | 30 / 42 / 43 / 31 | 0.05 | – |
| easy | kid (16 × 6 min) | 0/16 | 100 % all | 20 / 21 / 25 / 25 | 0.04 | 1.3 |
| normal | kid | 1/16 (lap 1, chapter 4) | 100 / 100 / 100 / 94 % | 29 / 29 / 44 / 41 | 0.13 | 0.8 |
| normal | toddler (12 × 4 min) | 2/12 | 100 / 100 / 100 / 67 % | 44 / 43 / 51 / 53 | 0.16 | – |
| normal | casual | 0/16 | 100 % all | 15 / 16 / 20 / 20 | 0.04 | 2.1 |
| hard | kid | 16/16 | 94 / 63 / 6 / 0 % | 48 / 59 / 65 / – | 1.23 | 0.3 |
| hard | casual | 3/16 | 100 % all | 19 / 30 / 37 / 41 | 0.28 | 1.2 |

- **Chapter 1 is easy**: every model clears The Mushroom Ring on Easy and on Normal in every game; unit test `kids:` checks
  bot skill 0.3 on Easy and 0.5 on Normal (20/20 each). Without wind the game is kinder than fox-cloud-kite (kid Normal
  0.13 vs 0.38 bonks/min).
- **The golden egg is fair**: `deep.js fair` (same seeds with / without it) shows no extra bonks after a golden egg appears
  beyond chance (kid Normal 13 % of bonks within 2.5 s vs 10 % of play time); skill-1 bots catch 26 of 26 in 10 min.
- Hard stays for grown-ups (the kid model cannot get past chapter 2–3).

## 11. Contract notes for the integrator
- Removed: `w.wind`, `w.windNext`, `w.gustWarn`, `w._windT`, `w.gusts`, `w.gustNow()`, trail `sx, sy`, events `gustwarn`,
  `gust`; `levelInfo(i).wind`; CONFIG `wind*`, `gust*`, `flutter*`, `windStarMul`. Weather: no `env.wind`, no `wx.wind` /
  `wx.current`, sprites `wisp dust seed ringbit snow streak` and `Weather.ASPECT` are gone; `setSeason` alias removed.
- New world: `hero.waddle`; trail `gold`, `rock`; notes `gold`, `rot`; `w.golds`, `w.goldMissed`, `w.goldWarn`,
  `w.goldNow()`, `w.spawnGold(instant?)`; events `goldwarn`, `goldspawn`, `goldhide`, `gold`, `hatch`; `biome` carries `name`.
  `getState()` = `{state, level, biome, biomeName, lap, time, levelTime, score, hearts, heartsMax, song, songTarget, trail,
  notes, notesTotal, bonks, flips, regrabs, levelsCleared, golds, goldMissed, gold {x, y, state, life} | null,
  goldWarn {x, y, t} | null, goldIn, hero {x, y, heading, speed, z, flip, dizzy, invuln, frame, waddle}}`.
- On `cleared` the world has already **emptied `w.trail`** (the `hatch` event carries the positions): draw the chicks from
  the event, not from the parade.
- Weather: `burst(sprite, x, y, n, tint)` — 5th argument = tint colour; `Weather.SPRITES` = `petal pollen dew bluepetal leaf
  firefly glint sparkle ripple shell feather puff` (`puff` → `puff.svg`, the rest in `particles/`); `Weather.BURSTS`;
  particles may carry `tint` (shell bits, moss dust / puffs) and `additive` (fireflies, glints, sparkles). `wx.breeze` is
  cosmetic (e.g. for grass sway), optional.
- Other: `w.arena`, `w.avoid` (pass the nest / HUD no-spawn zones and the hop button as circles), `w.levelsCleared`,
  `w.regrabs`, `w.levelInfo(i)`, `w.pathPoint(d, out)`, `w.bounceHeading(...)`, `w.inEdgeZone(x, y)`.
