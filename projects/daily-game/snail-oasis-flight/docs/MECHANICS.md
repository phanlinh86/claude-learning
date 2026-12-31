# Nutmeg's Oasis Orbit — mechanics

How the simulation in `game/js/world.js`, `weather.js` and `bot.js` moves, the numbers we use, and why.
The contract (field names, events) is in `DESIGN.md` §5; this file explains the motion behind it.
Tests: `node tests/unit/run.js` (36 tests, about 16 s). Add `--stats` for a bot difficulty sweep.

Names in this file: Nutmeg = the jetpack snail (`w.pup`), leaves = the fluttering oasis leaves, fountains = `vent`
obstacles ("steam" = their spray column), the sand = the floor (`counterY` 470), rail = the palm-frond canopy rope (y 40),
hangers = brass lantern / date bunch / water gourd, stacks = sandstone block / clay pot / sandstone pillar / rolled rug,
pinwheels = the windcatchers in the oasis windows (`wind.fan`).
Levels (zones) are **planets**: 0 **Honey Dune**, 1 **Rosy Rock** (fountains from here), 2 **Ringed Sand**, 3 **Twin-Moon** (night).
The twist is the **combo meter** (§6). The fork's wind gusts are gone.

## 1. Time step
- `update(dt)` adds dt to an accumulator and runs fixed sub-steps of **1/120 s** (at most 0.25 s per call, so a
  background tab doesn't fast-forward). A run depends only on seed + difficulty + *which sub-step* each `flap()`
  happened in. The tests show 30, 60 and 120 Hz frames give byte-identical runs.
- Every step first stores `prevX/prevY/prevRot` (Nutmeg, leaves), `prevX` (obstacles) and `prevAng` (hangers).
  `w.alpha = leftover/step` ∈ [0,1): the renderer draws `prev + (cur − prev)·alpha`.
- `pup.x` = `PUP_X + knock` (the small bump knock-back spring). There is no wind drift any more.
- 10 minutes of world take ≈0.75 s in node; with the bot ≈2.3 s.

## 2. Nutmeg's flight: a soft jetpack hop
| | Easy | Normal | Hard |
|---|---|---|---|
| gravity (px/s²) | 850 | 1300 | 1350 |
| tap sets vy to (px/s) | −350 | −430 | −440 |
| rise per tap = v²/2g | 72.1 px | 71.1 px | 71.7 px |
| time to the top = v/g | 0.41 s | 0.33 s | 0.33 s |
| terminal fall | 290 | 560 | 600 |

Gravity is the same on every planet (on purpose: the planets change the look, not the controls).
- A tap **sets** vy (not adds), so every tap feels the same: the most important rule for a one-button game.
  `flapCooldown` 0.05 s swallows the double event (touch + click) of one tap. The ceiling (y 24) only clamps.
- **Tilt** (`rot`, positive = nose down): −0.36 rad for 0.14 s after a tap, then `vy/520 · 0.45`; fast up (14/s),
  slow down (3.2/s), clamped ±0.45 rad. She never nose-dives.
- **Jetpack** `prop` is a continuous phase (frame = `floor(prop·3) % 3`): 4.5 cycles/s gliding, 9 cycles/s for 0.3 s
  after a tap. 27 frame changes/s < 30, so at 60 fps no frame is skipped.
- **Squash**: damped spring (3.2 Hz, damping 0.45); a tap dips it to ≈0.88, overshoot ≈1.02, settled in ≈0.3 s.
- **Ready**: hovers at y 250 with an 8 px, 0.8 Hz bob; the background drifts at 60 px/s. The first tap emits `start`, `flap`.

## 3. Bumps, hearts and powering down
- Hit shapes (DESIGN.md §4): Nutmeg circle r = 28 − `hitForgive` (Easy 4, Normal 2, Hard 0); hanger head circle r 42,
  handle segment r 8, chain segment r 5; stack pieces as inset rects; fountain as an inset rect; the sand at y 470.
- A bump costs **exactly one heart** (`batteries`), bounces Nutmeg away (−230 off a top, +170 off an underside), knocks
  her back with a spring (1.8 Hz, damping 0.9, peak ≈10–20 px), swings the hanger (0.7 rad/s) and blinks 1.5 s
  (Easy 2.5 s). The blink is held while she still overlaps something, so one touch never costs twice.
  **A bump also drops the combo one step** (§6).
- **The sand** bounces her up (vy −380, Easy −600) and costs a heart unless she is blinking (`counter {cost}`).
- Hearts: Easy 4 (one back every 6 leaves), Normal 3 (every 30; playtest 2026-12-31: 45 → 30), Hard 3 (every 30). `lowBattery` at 1.
- **Down** at 0 hearts: the jetpack sputters, a −140 hop, then a parachute float (gravity 520, terminal 250 px/s) onto
  the sand or a stack/fountain top; after 0.6 s of rest `over` + `gameOver {score}`.

## 4. Obstacles
- **Hangers** are damped pendulums on the rail: θ'' = −(g/L)·sinθ − 0.35·θ' + drive·sin(ω₀t + φ), L = len + 90,
  g = 800 px/s² → period 2.1–2.9 s. A tiny resonant oasis breeze (0.075 rad/s²) keeps a lazy ±0.07 rad sway; clamp ±0.25 rad.
- **Stacks**: 1–3 pieces (wider at the bottom), upper pieces offset ±6 px.
- **Fountains** (zone ≥ 1): spray column x ± 40 (+14 forgiveness) from y 350 up `steamH` (240–290 px). Lift
  −1700·(1 − h/H) px/s² beats gravity up to ≈70 px above the spout, vy damped 1.8/s inside: a soft cushion. Never hurts
  (the basin does). `o.puffs` ticks every 0.22 s; the renderer turns it into `weather.steam()` spray.

## 5. Generation: beats on a safe path
- One beat ahead, offscreen (SPAWN_X 1240). Gap `beatGap × U(0.92, 1.12)` (Easy 380, Normal 340, Hard 300 px).
- **First 3 s are empty** (even on a 2.2:1 phone); the first beat is a single low piece (≤ 90 px); a friendly arc of
  3 leaves at hover height comes first. 1.2 s of extra space after each planet change (the banner + warp).
- Types (Normal): hanger 0.32, stack 0.38, gate 0.30 (+0.05 per round), fountain 0.20 (zone ≥ 1 only).
- **gapMin** (Easy 230, Normal 180, Hard 175) is a clearance and is always honoured; gates are staggered diagonals.
- **Leaf groups** (3–5, 46 px apart; chance Easy 0.8, Normal 0.65, Hard 0.55): an arc through the opening, a line on a
  gate diagonal, or a line joining the previous safe point. A leaf is placed only if it clears every obstacle by
  `leafR + leafClear (12) + leafFlutterPad (10)` (+18 px around hanger heads), lies in y 70–430 and is offscreen.
  Because the flutter never moves a leaf more than `leafFlutterPad` from where it was placed (§5a), **≥ 12 px of
  clearance holds for the leaf's whole life** (tested over 6 min of generation on every difficulty).

## 5a. Leaf flutter: a falling-leaf pendulum
A real leaf in still air does not spin or float; it rocks like a pendulum under an invisible pivot, sliding side to
side, rising a touch at the end of each swing as it stalls, and sinking in between. Each leaf (`addLeaf`) gets:

| | value | why |
|---|---|---|
| swing amplitude A (`leafSwingAmp`) | 0.35–0.6 rad | 20–34°: reads as a leaf rocking, never a spinner |
| frequency f (`leafSwingHz`) | 0.7–1.1 Hz | a 5–8 cm leaf flutters at about 1 Hz; per-leaf spread so lines don't march in lock-step |
| side sway (`leafSway`) | 6–10 px | world-relative, visible but small next to the 22 px hit radius (catching stays fair) |
| pivot length L | `sway / sin A` (≈10–29 px) | so sway and swing are one pendulum |
| `leafFall` / `leafLift` | 14 / 25 px/s | sinks where the swing is slow, held up where it is fast |
| `leafDropMax` | 8 px | total sink cap (reached after ≈5 s) |
| `leafWaveStep` | 0.9 rad | phase offset between neighbours in a group |

Motion per step (φ' = ω = 2πf):
- swing θ = A·sin φ; `rot = rot0 − θ` (rot0 = a random resting tilt ±0.3 rad; at the right end the right edge tips up)
- `x = bx + L·sin θ` — the sway, **in phase with the swing**; `bx` moves with the scroll
- `y = baseY + drop − L·(1 − cos θ)` — the pendulum arc: up to ≈3 px higher at the ends of a swing
- `drop' = leafFall − leafLift·cos²φ`, clamped to [−2, leafDropMax]. cos²φ is the normalised swing speed², so the leaf
  sinks at 14 px/s at the slow ends and is lifted by up to 11 px/s mid-swing: the vertical speed changes sign twice per
  swing (a gentle zig-zag). Mean sink = leafFall − leafLift/2 = **1.5 px/s**, so over the ≈6 s a leaf is on screen it
  sinks ≈8 px, and never more than `leafDropMax`.
- Excursion box: x ±10 px, y −5…+8 px → inside `leafFlutterPad` 10. Per-step motion < 1.5 px, rotation < 0.05 rad (tested).
- **Group waves**: a group gets a random base phase; each leaf further right starts `leafWaveStep` later, so a line
  ripples like a wave travelling toward Nutmeg.
- `w.leafAt(l, τ)` forecasts a leaf τ s ahead (exact swing, mean sink) for the bot; it matches the real motion within
  0.6 px in x and 2.5 px in y over 1 s (tested).

## 6. The combo meter (the twist)
`w.combo = { pips, mult, pipsPerStep, multMax, flash, lastDir }`:

| field | meaning |
|---|---|
| `pips` | 0…pipsPerStep−1 leaves toward the next step; `= pipsPerStep` (full) only at multMax |
| `mult` | score multiplier ×1…×multMax; the renderer plants `mult − 1` sprouts on Nutmeg's shell |
| `pipsPerStep`, `multMax` | 4, 5 (copied from CONFIG for the HUD) |
| `flash` | s since the last change of pips or mult (renderer pulses / shakes the meter) |
| `lastDir` | `''` → `'up'` after a multUp, `'down'` after a multDown |

Rules (CONFIG `pipsPerStep 4`, `multMax 5`, `missDropsStep true`; Easy `missDropsStep false`):
- **Catch** a leaf: `score += leafPoints·mult`, `leaf {x, y, sprite, score: points just added, mult, total}`, then pips +1.
  At 4 pips and mult < 5: mult +1, pips 0, `multUp {mult}`, `stats.sprouts++`. At ×5 the pips stay full.
  Every catch then emits `combo {pips, mult, full}` (order: `leaf` → `multUp`? → `combo`).
- **Miss**: a leaf whose x passes `pup.x − (pupR + leafR + leafForgive)` uncaught (the moment it can no longer touch the
  pickup circle; every leaf is in the flyable band and reachable). Once per leaf (`l.missed`), only while playing:
  pips 0, `run` 0, `stats.missed++`, `comboMiss {mult, x, y, id}`; on Normal/Hard also mult −1 with
  `multDown {mult, why:'miss'}` (only if mult was > 1). `comboMiss.mult` is the mult after the drop.
- **Bump** (any heart lost, including the sand): pips 0 and, if mult > 1, mult −1 with `multDown {mult, why:'bump'}`.
- Planet changes and `gotoLevel` keep the combo; `reset` clears it. `stats.maxMult` = best multiplier reached.
- Passing an obstacle (+1) and a clean planet (+5) are not multiplied.

Why these numbers:
- **4 per step** ≈ one leaf group (3–5): a step every group or two, so a child sees the first sprout within the first
  10–15 s of good flying, and the meter "always shows the next leaf that keeps the combo".
- **×5 cap**: ×1→×5 takes 16 leaves in a row (≈ 25–35 s at about one leaf per second). Higher caps make one miss
  feel too costly for a young player and let the score explode on long runs.
- **Easy keeps the sprouts on a miss**: young children miss leaves often while dodging; losing only the pips keeps the
  crown growing (Easy still drops a step on a bump, which is rarer and clearly "my fault").
- Sim check (`tests/sim/run.js --tags=base`, 40 rounds each, 2026-12-31): Easy 6-year-old model clears Honey Dune Planet in
  100 % (4-year-old 85 %); Normal casual adult clears planet 1 in 85 %, reaches planet 3 in 63 % (fork with gusts ≈ 50 %:
  removing the wind made Normal a little easier — retune `leavesPerBattery`/`gapMin` if the playtest wants it back).

**Pinwheels**: `wind` is kept as a calm constant object `{phase:'calm', dir:'', k:0, gx:0, gy:0, fan, fanPh}` so the
renderer keeps working. `fan` (cycles/s) eases (rate `fanEase` 2.2/s) to `fanIdle + fanPerMult·(mult − 1)` = 0.35 →
2.15 cycles/s at ×5 (5 blades → 10.75 blade passes/s, no strobe at 60 fps); `fanPh = ∫fan dt`. Nothing is pushed, the
scroll speed is the eased level speed, and no gust events exist.

## 7. Planets, speed and light
- `levelLen` 60 s per planet; after each `levelUp {level, zone, clean, score}` (+5 if no bumps). After planet 4 the trip
  starts again (round 2). Speed = base·(1 + 0.025·zone)·(1 + 0.08·min(loop, 4)): Easy 140 → 150 px/s through the
  planets, +8 % per round (max +32 %). Scroll changes ease in at 1.2/s.
- **Darkness**: `dayT = (zone + levelT/levelLen)/4`, smoothstep between keys: dune 0, mesa ≈0.04 (warm afternoon), ring
  ≈0.08 then dusk in its last quarter, night 0.62 from ≈12 s to ≈50 s of the Twin-Moon planet, then dawn back to 0.
  No jump when the loop wraps.
- **Lamp** (night): `lamp = {x, y, r}` 64 px ahead along the nose; r = 215 / 180 / 160 (Easy / Normal / Hard).

## 8. Planet ambience (`NOO.Weather`)
- Particles `{sprite, x, y, size (drawn width), rot, flipX, alpha, layer}` + private fields. Draw as
  `translate(x,y)·rotate(rot)·scale(flipX,1)`. Wrap x ∈ [−160, 1120]. Parallax: outside 0.08, room 0.35, front 1.1.
  Hard cap **260** at insertion (10-minute stress test with everything at once stays ≤ 260).
- **Honey Dune**: 34 golden sand sparkles (`dust`, room) wandering in the sunbeams with a slow glint, 3 faint big front
  motes, 7 `sparkle` glints (flash `0.08 + 0.92·tw³`), and 7 tiny far palm leaves (`outside_leaf`, outside) carried
  left on the breeze (30–55 px/s), fluttering ±22 px/s vertically and tumbling (`flipX = cos`).
- **Rosy Rock**: dust motes on a lazy breeze in two depths far away (30 small + 16 bigger, leftward 8–16 px/s × depth,
  breeze strength breathing on a ≈11 s cycle), 14 faint room motes and 6 glints.
- **Ringed Sand**: 16 floating sand-glow motes (`seed`, room): a base point drifting slowly with a Lissajous wander
  (±10–22 / ±8–16 px) and a soft pulse; 18 faint far motes; **tiny shooting stars** (`seed`, outside) every 1.6–3.4 s
  in the upper sky (y < 170), 320–460 px/s down-left, 0.6–0.9 s long.
- **Twin-Moon**: stars (`snowflake` = the star sprite, outside) in **3 depths** — 34 far (4–6 px), 18 mid (7–10 px),
  9 near (11–15 px) — in the sky (y < 330), twinkling `0.3 + 0.7·s²`, parallax ∝ depth (far stars hardly move); plus
  12 firefly-like glow motes (`seed`, room).
- `warp(true)`: pale `wind` streaks rush right → left at 900–1300 px/s (34/s for 1.2 s, ≈40 alive, room layer, flipX −1
  so the curl is upright); `warp(false)` stops the stream early. Call it on `levelUp`.
- `steam(x, y)` = fountain spray: a soft `steam` puff rising (settles at −35 px/s), growing 30–42 px/s, fading in
  1.1–1.5 s; half the time also a `raindrop` droplet thrown up 140–220 px/s, gravity 600 px/s², rotated along its velocity.
- `burst('sparkle'|'bit'|'dust', x, y, n)`: radial, dragged, fading (bits fall). `gust()` / `calm()` are no-ops.
- `setLevel` fades old ambient particles out over 1 s and fades the new ones in over ≈1.5 s; `{instant:true}` fills at once.

## 9. Bot (`NOO.Bot`)
- Thinks 20×/s; simulates ≈1.2 s ahead for "tap now" and "wait", each followed by "tap whenever below yT" for six
  target heights, with the world's gravity, flapVy and fountain spray and the current hit shapes; Nutmeg's x in the
  frame of the shapes = `x0 + scrollSpeed·t`. Touching = 1000·(2 − t/T); an 8 px soft margin; slight mid-band preference.
- **Leaf lines**: leaf paths come from `w.leafAt` (§5a). A caught leaf is worth `30·(1 + 0.15·(mult − 1))`, and each
  further leaf in the same plan +20 % more (a chain); a leaf the plan lets slip behind the pickup circle costs
  `12·(1 + 0.25·(mult − 1))`. So it strings leaves together and protects a high multiplier.
- `skill < 1`: perception noise 12·k px, a known reaction delay k·(0.04–0.16) s, lapses (k·0.15/s, k·0.25–0.7 s).
- Results: skill 1 survives 10 min on Normal (tested, seeds 1–2), reaches ×5, catches ≈97 % of leaves (misses < 5 %).
  Title demo skill 0.85 on Easy: 120 s on 4/4 seeds, reaches ×5.

## 10. Extra API (beyond the contract)
`w.zoneName`, `w.hangHook(o)`, `w.steamAt(x, y)`, `w.leafAt(l, τ)`, `w.baseSpeed` (= scrollSpeed), `w.run` (leaves in a
row since the last bump or miss; drives the leaf chime), `w.spawn(kind, opts)` / `w.addLeaf(x, y, sprite, phase)` /
`noSpawn` (test hooks), `w._leafBlocked(x, y)` (sim helper), `World.darknessAt(dayT)`, `NOO.GEOM`, `pup.prevX`,
`pup.propRate`, `pup.knock`, leaf `bx/baseY/drop/A/L/om/phase/th/rot0/missed`, `o.puffs` (fountain), `o.halfW`,
`o.top`/`o.height`, `o.gate`, event extras (`leaf.total`, `combo.full`, `comboMiss.id`, `bump.kind/part/id`,
`counter.cost`, `levelUp.score`, `levelUp.skip`), `hitShapes()` tags (`pup|leaf|head|handle|chain|stack|vent|steam`).
