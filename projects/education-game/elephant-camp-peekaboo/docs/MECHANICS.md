# Nunu's Camp Peekaboo — Mechanics (`CP.CONFIG`, layout, peekaboo motion, render contract, events, playtest numbers)

Owner: mechanics engineer. Code: `game/js/{rng,content,world,weather,bot}.js`. Contract: `docs/DESIGN.md` §0.8, §0.9 (overrides
§B / §2 / §5). Internal names are inherited: a `drum` is a **peeker** (mole buddy / forest friend) sitting in a **hole** in the
campsite meadow (`cushion*`; pad = the centre of the hole's opening ellipse); `lanterns` / `garland` = the **pennant flags** on the
**bunting rope**; a `note` = a **glowing paint star**; `cymbal` = the **camp dinner triangle**; `lamb` = the **chipmunk**, `bird` =
the **bluebird**, `fireflies` = summer fireflies. The peekaboo motion and rhythm (§5) are the bakery's, unchanged.

Tests: `node tests/unit/run.js` (56 tests, ≈ 70–100 s: layout boxes on 16 named viewports × 5 ages × n 2–5 holes (one arced row /
two staggered rows, no hole / peeker overlaps, nothing on Nunu / the triangle / the HUD, holes on the meadow, the rope inside the
screen, leap apex under the bunting), a real round of every pool topic per viewport × age incl. short rounds (≈ 1 100 layouts),
400 fuzzed viewports, front-row-wins hit tests, `meadowTop` steady between rounds, real leaps measured against the bunting,
iPhone ≥ 100 css px hit circles, ≈ 97 000 generated rounds checked with an independent matcher, the peek-up / pop / duck motion,
the per-age rhythm and every "nobody ducks when …" rule, the hidden cap, the target up at every ask, `peekTap`, right → count run
→ leap / somersault / land / duck / sparkle, wrong → giggle → duck, judging, swipes, soft / hint / assist, the triangle, party
wave + triangle + out, chipmunk / bluebird / summer fireflies, rotation mid-leap, time limit, determinism, every topic × age
completable, 60 full bot sessions with the weather beside, the four seasons). `node tests/unit/run.js <name part>` runs a subset.
Sims (report-only): `node tests/sim/hs_playtest.js [--n 60] [--ages 3,4,5] [--models typical,slow3,tapper,spammer,…] [--jobs 8]
[--config '{…}'] [--tag x]` (→ `tests/sim/out/hs_<tag>.md`; exit 1 on a stuck round / stuck state / NaN / a hole off screen /
a hidden-cap fault / a weather fault), `node tests/sim/content_stats.js [chapters]`.

## 1. Conventions
- Logical px (short side 720), seconds, radians, y DOWN, `tilt` / `spin` > 0 clockwise. **Screen space = world space**.
- `update(dt)` runs fixed sub-steps of `CONFIG.step = 1/120 s` (dt capped at 1 s). At the start of every sub-step each moving
  value is copied into its `_p` twin; render `v = _v + (v − _v)·w.alpha`.
- Determinism: content + surprise rounds from the world's `rng`; the peekaboo rhythm from `_prng`; looks / blinks / surprise
  details from `_crng`; pad heights and per-round phases from generators seeded by the round. Same seed + the same inputs on the
  same sub-steps → the same events whatever the frame size.
- Motion = damped springs (`spring(o, k, kv, target, ω, ζ, h)`; `World.kickFor(peak, ω, ζ)` = the initial velocity whose first
  spring peak is `peak`), exact ballistic hops, parabolic arcs (`World.arc`).
- The world never needs `drum_art.js`; `CP.DrumArt.bodyBox(thing, size)` is used when loaded (and `cy < 0`), else an estimate:
  moles (drum / shape / dots / glyph) w 1.0 h 1.0, animal w 0.9 h 1.0 (× size), `cy = −h/2`.

## 2. Public API (`CP.World`)
Unchanged: `new CP.World({seed, age, lang, width, height, ins, config, hudKeep})`, `setViewport`, `setAge`, `setLang`,
`newSession`, `startLevel`, `update`, `drainEvents`, `skipTalk`, `resetNudges`, `talkAnswer`, `hint()`, `prompt()`, `cancelDrag()`,
`drumById(id)`, `setWind(w)` (main passes `weather.ambient.wind`; kept in `w.wind` 0..1).
**Input**: `pointerDown(x, y)` → `'drum'` (judged in play) | **`'peek'`** (a hole whose friend is hidden — it pops up at once;
neutral) | `'song'` | `'brush'` (outside the judged moment; a found friend's hole: a soft "tok") | `'lamb'` | `'bird'` |
`'firefly'` | `'nunu'` | `'cymbal'` (the triangle) | `'soft'` | `'early'` | null. `pointerMove`, `pointerUp` → `'pokeNunu'|'up'`.
Priority: hole > surprises > Nunu > triangle > soft. **Which hole** (`_drumAt`): a press inside an UP friend's core (its body) →
that friend; else inside a hit circle or a hole box → the **front row wins** where a back-row and a front-row area overlap, then
the nearest hit centre. Judging = "judge the core, brush the rim" (`fairSwipe`): a press inside the core (r 0.42 size + 8 about the
hit centre) of an UP friend (up ≥ `tapUpMin` 0.4, not leaping) is judged at once; a press on the rim / the hole is a "tok" +
judged on release (a slide: the first core it enters). A slide never touches hidden holes.
**Test hooks**: `drumHit(id)` → `{x, y, r}` = **the fixed circle at (padX, padY − 0.32 size), r = 0.62 size + hitPad** (covers
the hole and the friend, up or hidden); `nunuHit()` / `cymbalHit()` → `{x, y, w, h, cx, cy}`; `stageHit()`; `lambHit()` /
`birdHit()` / `fireflyHit()`; `_drumMidY()`; **`answer()`**:
- `{drum: id}` — in play, the asked friend is up (up ≥ 0.6, pk `rise` / `up`): tap `drumHit(id)` NOW;
- **`{wait: true, drum: id}`** — in play, the asked friend is hidden / peeking / ducking: wait (it is never hidden longer than
  `targetDownMax` 1.2 s incl. its peek phase); tapping its hole now is a neutral `'peek'`;
- `{song: true}` while the party waits for its first touch; null otherwise.
Statics: `World.logicalSize`, `World.computeLayout(W, H, ins, cfg, age, hudKeep, n, kMax)`, `World.padsFor(L, n, cfg, seed,
sizes, flat)` (→ `[{x, y, row, k, size, lo, hi, clipped, sp, flat}]`; `sizes` unscaled, the back row × 0.9 applied inside),
`World.lanternsFor(L, n)` (→ `[{x, y (on the rope), bottom}]`), **`World.ropeY(garland, x)`**, `World.bodyBox`, `World.potH(s)` (=
the hole depth 0.45·1.3 s + 14), `World.kickFor`, `World.arc`, `World.segHit` (+ `World._tier`, `World._plan` for tests / tools).
**States**: `menu → intro (2.5 s) → round [enter → play] → roundDone [song (the party) → out] → … → talk → levelDone (3.6 s) →
… → sessionDone`.

## 3. Render contract (what render.js reads)
```
w.layout   W, H, ins, portrait, tall, phone, groundY, bubble, hud, nunu {x, y (FEET), h, w}, nunuBox, cymbal {x, y (tripod bottom),
           s, w 120·s, h 140·s}, cymbalBox, stage {x0, x1, y}, pads [{x, y (hole OPENING centre), row, size}],
           cushion {w 1.3·item, h 0.45 w + 14}, item, n, mode 'row'|'rows'|'deep', rows (bool: two rows), hitPad, band {x, y, w, h},
           meadowTop (screen y where the meadow must begin — align the ground layer's far edge to it),
           garland {x0, x1 (pole tops; inside the safe area), y (rope y at the poles), sag (≈ 0.06 × span, ≤ 70: the rope's lowest
           point is y + sag mid-span), k (flag scale 1–1.35), drop (60 k: flag top on the rope → flag bottom + 4), flagW 46 k,
           flagH 56 k, bottom (= y + sag + drop: the lowest flag bottom)},
           lanterns [{x, y (= ropeY(x): the flag's top centre ON the rope), bottom}], lanternBottom (= garland.bottom),
           leapCeil, topLimit, topFloor, floor, keep[]
w.drums    per peeker (pad order). Interpolate x, y, cx, cy, up, spin, hop, sq, tilt, dent, skin, cushionPop, pop, alpha.
```
**The rope curve**: `ropeY(x) = y + 4·sag·u·(1 − u)`, `u = (x − x0) / (x1 − x0)` — exactly a quadratic Bézier from `(x0, y)` to
`(x1, y)` with its control point at `((x0 + x1) / 2, y + 2·sag)`. `drawGarland` must draw this curve so the flags and the bluebird
sit on it (`CP.World.ropeY(layout.garland, x)` is available to the renderer / art).
**Draw order** (DESIGN §0.4 / §0.9): sky (full width) → far → mid → ground (meadow from `layout.meadowTop`) → back particles →
triangle → Nunu → bunting rope + flags → **holes** → notes (paint stars) → surprises → hint hand → front particles → fx. The holes
pass: iterate `w.drums` with `state !== 'gone'` **sorted by padY ascending** (the back row — higher, smaller — first; in a row:
left → right), for each hole with `cushionPop > 0`:
1. `DrumArt.drawPot(ctx, padX, padY, cushionW, {part: 'back', kind: potKind, season: world.weather, dent: max(0, dent), pop:
   cushionPop, alpha, glow: potGlow, sparkle})`
2. the peeker, **unless `front`**: `save(); clip to the rect y < clipY` (`clipY = padY + 0.13·cushionW` = the opening's ry, the
   front rim) → `translate(cx, cy); rotate(spin); translate(x − cx, y − cy); rotate(tilt)` → `DrumArt.drawDrum(ctx, thing, size,
   {face, look, blink, glow, ring, dull, sq, skin, skinPh, dim, pop, count, sing})` → `restore()`.
3. `DrumArt.drawPot(ctx, padX, padY, cushionW, {part: 'front', …same opts})`.
After the holes pass: every peeker with **`front === true`** (leaping, fully out of its hole) is drawn again with the same
transform and **no clip**, over all holes. (`shelfW` is gone: no shelves.)

Per peeker fields (all finite):
| field | meaning |
|---|---|
| `x, y` | ANCHOR = bottom centre of the body: `x = padX`, `y = padY + (1 − up)·hideDepth + 0.16·bh − hop − bob` (`hideDepth = 0.84·bh + 0.13·cushionW + 6`: at up 0 the whole body is under `clipY`; at up 1 the bottom 16 % stays in the hole) |
| `row` | 0 front, 1 back (two-row layouts: the back row is × 0.9 smaller, higher, drawn first) |
| `cx, cy` | body centre (follows the tilt about the anchor) — the spin pivot, the hint target when up |
| `hx, hy` | hit centre (fixed): `(padX, padY − 0.32·size)` |
| `up` | 0 hidden … 1 up (pop overshoot to ≈ 1.10, quick ≈ 1.16) |
| `pk` | `'hidden'`, `'peek'` (eyes over the rim, up 0.5), `'rise'` (the pop spring), `'up'`, `'duck'`, `'leap'` |
| `face` | `'idle'`, `'peek'`, `'boo'`, `'giggle'`, `'yay'` (→ `drawDrum` opt.face) |
| `look` | −1..1 (pupils; glides to a new random target every 1–2.5 s while up; left/right ±0.8 during the peek) |
| `blink` | 0..1 (every 2–4 s while up, 0.13 s) |
| `spin` | rad, the somersault 0 → ±2π (sign = toward the screen centre), pivot = body centre |
| `hop` | px above the rest anchor (leap / party hop) |
| `sq` | vertical squash (1 rest; ≈ 1.12 stretch popping up, ≈ 0.9 at the overshoot turn, 1.08 duck windup, 0.85 leap windup, ≈ 0.8 landing) |
| `tilt` | rad, the giggle wiggle (± 0.2, ω 14, ζ 0.18) and small touch wobbles |
| `skin, skinPh` | jelly wobble 0..1 + phase (rad, 9 rad/s): x-scale 1 + 0.07·skin·sin(skinPh) |
| `dent` | the mound squash-wobble 0..1 (pass `max(0, dent)`; grass tufts bounce) — pop 0.5, duck 0.35, leap landing 1 |
| `cushionPop` | hole appear scale 0 → 1.12 overshoot → 1 (enter), 1 → 0 (out) |
| `cushionW, cushionH` | hole opening width (1.3·size), opening centre → the front's shadow (0.45·w + 14) |
| `clipY` | `padY + 0.13·cushionW` — the peeker clip line |
| `potKind` | 0..3 (burrow, stump, log, rocky den), per round, neighbours differ |
| `potGlow` | 0..1: the hint / assist glow moves to the hole while the friend is down (≥ 0.35 while the hint / assist is on) |
| `sparkle` | 0..1: a found friend's hole sparkles once it ducked (fades at the round end) |
| `glow, ring, dull, count, dim, pop, alpha` | as inherited (count = lit acorns of a dots mole) |
| `front` | true while leaping fully out of the hole → draw over every hole, unclipped |
| `state, done, target` | `'enter'|'stand'|'out'|'gone'`; found; is a target of the round |

Other objects: `w.lanterns[{x, y (on the rope), lit (+_plit), color, swing (+_pswing; ≤ 0.3 rad), flash}]` → `drawGarland(ctx,
layout.garland, w.lanterns, {t, wind})`; `w.notes[{x, y, alpha, rot, color}]` → `drawNote(ctx, x, y, 34, {color, alpha, rot})`;
`w.cymbal {tilt (+_ptilt), ring}` → `drawCymbal(ctx, layout.cymbal, {tilt, ring, t})`; `w.nunu {mood (… 'beat' = peekaboo ears),
hop, look, blink}`; `w.hintHand`; `w.card` is always null.
- **`w.lamb` = the chipmunk** `{x (+_px), y (= groundY − 8: feet), dir (−1 ← / +1 →), state, step 0..1 (leg cycle), sniff 0..1
  (nose twitch while sitting), sit 0..1 (+_psit: sitting up), cheeks 0..1 (+_pcheeks: cheek puff), ball (= sit, the old field
  name), tapped}`. **States**: `'walk'` (scurries in from the right in little darts, ≈ 110 px/s), `'sniff'` (sits near the middle
  and looks around, 7 s), **`'cheeks'`** (tapped: sits up 0.22 s → cheeks puff 0 → 1 over 0.5 s, held to 1.3 s → drops back
  0.25 s, then back to walk / sniff; draw `chipmunk_cheeks` while `sit > 0.5`), `'leave'` (scurries off to the right). `cheeks`
  stays 1 after a tap (its cheeks are full).
- **`w.bird` = the bluebird** `{x, y (FEET; while perched = ropeY(x) − hop·14), dir, state 'fly'|'perch'|'leave', hop 0..1, sing 0..1,
  flap}`: perches ON the rope between flags; its hops follow the rope's curve.
- **`w.fireflies[{x, y, r, glow, state 'in'|'drift'|'zip'}]`** only in the summer chapter (level index 1).

## 4. Layout (DESIGN §0.8) — `computeLayout(W, H, ins, cfg, age, hudKeep, n, kMax)`
- Bubble / HUD / Nunu (bottom-left) as before. The **triangle** (`cymbal`) on the meadow beside Nunu: landscape `nunu.x + 180`,
  portrait `W − ins.right − 120`, s 1.1.
- **Bunting rope**: pole tops at `x0 = ins.left + 60`, `x1 = W − ins.right − 60`, `y = max(bubble bottom, HUD bottom, every keep
  box in the top half) + ropeGap` (12 landscape; 52 portrait so the bluebird clears the full-width bubble; 12 as a fallback when a
  tall bubble leaves no room); `sag = min(0.06 × span, 70)`; flags × `k = clamp(item / 112, 1, 1.35)`, `drop = 60 k`.
  `topLimitAt(x)` = max(the lowest flag bottom over the circle's width + 14, bubble bottom + 8, keep boxes + 8): every hit circle and
  popped-up peeker top stays below it (the scalar `topLimit` is the mid-span value).
- **Leap ceiling** per x: max(`leapCeil` (bubble / HUD / keep boxes + 12), the lowest rope y over x ± 0.55 size + 60 k − 30) — DESIGN's
  `garland.y + sag + 64` at k 1 — with a 6 px margin (`leapMargin`: bob + a little pop overshoot): `leapPeak = min(0.9 size + 30,
  restCy − 0.55 size − ceilAt(x) − 6)`; the highest allowed pad keeps ≥ 0.3 size of leap.
- **Holes** for a peeker of size s: opening `w = 1.3 s` (ry 0.13 w), the front + shadow `0.45 w + 14` below the pad, the popped-up
  peeker `≤ 0.84 bh + 0.17 (0.84 bh + 0.13 w + 6) + 2` above, hit circle top `padY − 0.32 s − (0.62 s + hitPad)`. Lowest pad: the
  shadow ≥ floor (landscape `groundY − 110`: the chipmunk scurries below; portrait min(Nunu's head, triangle top, ground) − 40);
  landscape holes over the triangle keep their shadow ≥ 20 px above its top. Landscape: the stage starts right of the triangle
  (`cymShift`) whenever the holes still fit there.
- **Modes** (the first candidate that fits wins; sizes from the cap down in 8 px steps, then itemMin exactly):
  - `'row'` (every n ≤ 3; the fallback for 4–5): spacing `clamp((usable − 1.3 u) / (n − 1), 1.45 u, 1.9 u)` (1.38 u squeezed); a
    gentle **arc** — the middle hole lowest, the ends `arcK 0.16 u` higher (0.08 u, then flat when the vertical room is short);
    n = 2: one line.
  - `'rows'` (n ≥ 4): **two staggered rows** — odd pads = the BACK row (× `backK 0.9`, `dy` higher), even pads = the FRONT row;
    neighbours `1.3 u … 1.75 u` apart, so holes and peekers never overlap sideways; `dy` from `0.62 u` down to `0.3 u`, the
    largest that fits (landscape: the front row as low as it may go).
  - `'deep'` (portrait, n ≥ 4): two rows `zigDy = holeH(back) + max(peekTop, hit top) + 14` apart, so the back holes clear the front
    peekers; neighbours `0.95 u … 1.45 u` apart. Tall portrait (H/W > 1.6): the band (back hit top … front shadow) ≤ 0.85 W.
  Two-row candidates are tried before the one-row ones (biggest size first, deep before rows at one size). Portrait centres the
  band vertically; landscape puts it low (more leap room under the bunting). Each round jitters the pads ± 6 px (seeded).
  Tall portrait items ≥ 1.2 × base (caps 170 / 150; phones 150).
- **meadowTop** = the highest hole opening's top (from the un-jittered targets − 6) − 30, never above `garland.y + sag`. Steady per
  screen: `_relayout` takes the higher of this layout's and the layout for the most holes the age gets on that screen;
  `_placeDrums` only ever raises it (size rounds).
- **Hit**: circle `(padX, padY − 0.32 size)`, r = 0.62 size + hitPad (14; phones / tall: diameter ≥ 200 logical, ≥ 100 css px on
  every iPhone) + the hole box (opening top … shadow). Overlaps: an up friend's core first, then the front row, then the nearest.
  In every tested layout a back-row hit centre is outside every front hit area and a front hit centre outside every back core.
- Results (age 4; item, leap px from the formula with bh = size):

| screen (logical) | rope y / sag / k | 2 holes | 3 holes | 4 holes | 5 holes (age 5) |
|---|---|---|---|---|---|
| iPad 1180×820 (1036×720) | 185 / 55 / 1 | row 112, leap 89–100 | arced 112, 71–91 | rows 112, 42–89 | rows 96, 26–91 |
| iPad 820×1180 (720×1036) | 307 / 36 / 1 | row 112, 99 | arced 112, 80–98 | rows 112, 74–131 | rows 99, 78–119 |
| iPhone 393×852 (720×1561) | 394 / 36 / 1.35 | row 170, 183 | row 154, 169 | deep 156, 117–170 | (≤ 4 on phones) |
| iPhone 852×393 (1561×720) | 164 / 70 / 1.13 | row 126, 47–55 | row 126, 47–67 | rows 110, 49–85 | (≤ 4) |
| 960×720 | 164 / 50 / 1 | row 112, 131 | arced 112, 114–131 | rows 112, 43–79 | rows 103, 39–115 |
| 1556×720 | 164 / 70 / 1.27 | row 142, 52–59 | row 142, 53–70 | rows 134, 38–74 | |
| 720×1556 | 286 / 36 / 1.35 | row 170, 183 | row 154, 169 | deep 156, 156–170 | |

  Landscape leaps are lower than in the bakery (the bunting ceiling: back-row friends hop ≥ 0.3 size); portrait keeps big leaps.

## 5. Peekaboo motion (all numbers are `CP.CONFIG`)
- **Peek-up** (`_peekUp(c, quick)`): peek phase — `up` eases (out-quad) to `peekUp 0.5` in `peekIn 0.18 s`, face `'peek'`,
  `look = 0.8 sin(2π t / 0.35)` for `peekHold 0.35 s`; then the **pop** (`_pop`): `pk 'rise'`, spring to 1 (`upOmega 16`,
  `upZeta 0.5`: first peak ≈ 1.10 from the peek, ≈ 1.16 quick), stretch `sq → 1 + 0.12·clamp(vup / 6)` while rising, a squash
  kick to ≈ 0.9 at the overshoot turn, hole (mound) dent kick 0.5 (spring ω 14, ζ 0.3), face `'boo'` 0.6 s → `'idle'`, event
  `peekUp {quick}`. `rise` → `up` after 0.4 s. **Quick** (at an ask, a `peekTap`, the assist, the party): no peek phase.
- **Up**: bob ± 2 px (period 2.4–3.4 s, own phase), look around, blink, the spring holds 1.
- **Duck** (`_duck`): `duckWind 0.07 s` anticipation (up + 0.04, sq 1.08), event `peekDown` at the start of the fall, `up →
  0` in `duckTime 0.2 s` (ease-in u²), hole dent 0.35, then `'hidden'`.
- **Rhythm** (`_stepRhythm`, `CONFIG.peek`): in play at every age, the warm-up round included (`warmGentle: true`; QA playtest
  P2-1 / P2-2). Up time `upTime {3: 6.0, 4: 5.0, 5: 4.0, 6: 3.4, 7: 3.0}` × (1 ± 0.2); after the first ask each friend's first up time = upTime ×
  U(0.6, 1.2) + 0.45 s × i (staggered). Hidden `downTime` U(0.9, 1.7) s, then a peek-up (with the peek phase). **Never more than
  floor(open / 2) open friends hidden or ducking** (found friends do not count; a peeking one counts as visible); when a friend is
  found and the cap shrinks, the friend hidden longest peeks up at once. **Nobody ducks** while a finger is down on it (pressed,
  inside the gesture, or a deferred rim tap), within `judgedHold 1.2 s` after it was judged, while a hint hand / glow or the
  assist is on, the asked friend after `missHold 2` misses in the step, or while leaping. **The asked friend never ducks at
  ages ≤ `targetStayAge 4`** (QA playtest P1-1: a slow 4-year-old waited in 43 % of the steps) **nor in a warm-up round**
  (`warmGentle`): there only the others play peekaboo (a hidden distractor is a neutral knock, never a wrong tap). A blocked duck retries after
  U(0.3, 0.9) s.
- **The asked friend**: up at every ask (quick peek-up if needed); at ages ≥ 5 (after the warm-up) it stays up ≥ `upTime +
  askHold 2.0 s` after the ask (Nunu
  needs ≈ 2.5 s to say the prompt — see §8), hidden ≤ `targetDownMax 1.2 s` incl. its peek phase (it starts peeking
  0.67 s after its duck).
- **peekTap**: a tap on a hole whose friend is down (`up < tapUpMin 0.4`, not found) → quick peek-up + `peekTap {id, x, y}`,
  result `'peek'`; never judged, never a miss, never no-progress; its up time restarts. A found friend's hole → `'brush'`
  (ring brush event: a soft "tok"; it does not come back).
- **Right** (`_right`): ring 1, face `'yay'`, `right` + `stepDone` events at once; a `dots` mole first lights its acorns
  (`count` 0.5 s apart, it stays up); then the **leap**: windup squash 0.85 (`leapWind 0.08 s`) → `leap {id, x, y, season}` at
  take-off, ballistic hop (gravity 2600) to `leapPeak` (under the bunting, §4), a full somersault `spin 0 → ±2π` (smooth, 10–90 % of the flight, toward
  the screen centre), `front` while out of the hole, the paint star leaves **at the apex** (arc 0.7 s → `lantern`), lands
  (`land {id, x, y, v, season}`, sq kick 0.2 → ≈ 0.8, hole dent 1), stays 0.45 s, ducks and stays hidden; `sparkle` → 1 in 0.3 s.
  The next ask after `count time + max(askGap 1.0, landing + 0.15)`; the last step waits for the paint star (apex + 0.7 + 0.2).
- **Wrong** (`_wrong`): dull ring, face `'giggle'` 1 s, tilt kick ± 0.2 rad on a loose spring (ω 14, ζ 0.18: 3+ visible shakes,
  1.2 s), jelly 1; 0.7 s later it ducks (when the hidden cap allows it; at every age, the warm-up too) and stays
  hidden ≥ 1.5 s (unless the hidden cap brings it back sooner).
- **Enter** (≈ 1.3–1.8 s): hole i pops at 0.05 + 0.08 i (back-out 0.32 s), friend i peeks at 0.05 + 0.08 (n − 1) + 0.2 + 0.15 i
  (→ pops 0.53 s later: `drumIn` + `peekUp`); the ask at max(1.2, last pop + 0.25). Nunu `'beat'` (peekaboo) 0.6 s at each ask.
- **Party** (inherited song): `songAsk` 0.5 s after `roundDone`; the first press on a hole / the band, or `songWait 6 s` → the
  wave left → right 0.16 s apart: every friend (found ones too) quick-peeks up with a hop of 26 px and face `'boo'`
  (`songNote`), a flag flashes, Nunu `'beat'`; the **triangle** (`cymbal {x, y}`, tilt kick 0.32, ring 1: "ting-a-ling!") 0.25 s
  after the last; Nunu `'cheer'`; `songDone` 0.6 s later → out.
- **Out**: every friend ducks (distractors first, 0.07 s apart); its hole sinks away 0.3 s later (0.28 s) → `'gone'`; the next
  round after max(0.9 s, the last hole gone).
- Help, idle (12 → 18 → 27 → 30 s), Talk time, the chapter time limit (70 s), short rounds, stars: unchanged. **Surprises** (one
  round per chapter, round 1 or 2): spring / autumn / winter rotate the chipmunk (`lamb`, along the meadow's front edge, states in
  §3) and the bluebird (`bird`, on the rope between flags); the **summer chapter (index 1)** has fireflies (`summerSurprise`,
  `summerLevel 1`). The hint hand aims at the body centre when the friend is up, else at its hole; the assist (3 / 6 no-progress presses) also works on a hidden asked friend (it pops up and is found).

## 6. Events
| event | payload | when |
|---|---|---|
| `round` | round, topic, surprise, drums, lanterns, steps, mode, short, key, x, y | the holes start to pop |
| `drumIn` | id, i, x, y (body centre) | a friend's first pop (enter) |
| **`peekUp`** | id, x, y (hole opening centre), quick | every pop up (enter, rhythm, peekTap, ask, party, assist) |
| **`peekDown`** | id, x, y | every duck, at the start of its fall |
| **`peekTap`** | id, x, y | a tap on a hole whose friend is hidden (neutral) |
| **`leap`** | id, x, y (hole opening centre), **season** 0..3 | a found friend takes off (main: `weather.burst(x, y, {kind: 'rustle', n: 6})` = petals / grass bits / leaves / snow, + a soil `dust` puff, + "boing") |
| `land` | id, x, y, v, **season** | it lands back in its hole (also after a party hop) |
| `ask` | promptKey, params, mode, step, steps, first, round, nameKind, nameValue, need, x, y | a step opens |
| `ring` | id, thing, note, x, y, strength, judged, swipe, dull?, brush? | every touch on an up friend / a tok |
| `right` | id, thing, note, step, lantern, x, y, count? {n}, all? {i, n} | a found friend |
| `wrong` | id, thing, got, want, streak, misses, x, y | another friend (giggle) |
| `count` | id, i, n, x, y | a dots mole's acorn i lights (after `right`) |
| `lantern` | i, color, note, x, y (the flag top on the rope) | the paint star lands: the flag fills with colour + a white star |
| `stepDone`, `soft`, `cymbalTap`, `hint`, `assistArmed`, `assist`, `idle`, `pokeNunu`, `roundDone`, `songAsk`, `songNote`, `cymbal` (the triangle at the party's end), `songDone`, `drumsOut`, `lamb`/`lambTap` (chipmunk), `bird`/`birdTap` (bluebird), `fireflies`/`fireflyTap`, `talk`, `talkAsk`, `talkResult`, `levelDone`, `sessionDone`, `session`, `level` | as before | as before |
Removed: `splash`, `beatNudge`, beat-mode `count.beat` / `right.beat`. Fields `rip`, `floeTilt` are gone.

## 7. Content (`CP.Content`)
- `CP.ANIMALS = ['owl','frog','duck','bear','mouse','wolf','bee','goat']` (Nunu is the elephant, the mole is the buddy). The words
  for 'initial' rounds mirror `CP.I18N`'s WORD_LIST (`CP.TOY_WORDS`; content stays loadable without i18n.js). Initials: EN owl O,
  frog F, duck D, bear B, mouse M, wolf W, bee B, goat G (7 distinct); VI cú C, ếch – (Ê not in the pool), vịt V, gấu G, chuột – (the
  digraph "ch": `INITIAL_SKIP`, as in i18n), sói S, ong O, dê D (6 distinct). An 'initial' round holds distinct initials.
- **Counting at ages ≤ 4 = find mode with `dots` moles** (a log slice with n acorns; `p.count {n, kind 'dots'}`): warm-up 2 moles
  n 1 and 2; later **3 moles (2 asked + 1)** of distinct n in 1–5; half of the rounds {1, 3, 5} (no neighbours at all), the others
  never put neighbours side by side when one of them is ≥ 4. Age 5: 1–10, no neighbours. Beat mode / the big drum are never
  generated (`beatMode()` = false; `validate` rejects a `big` thing).
- Everything else as before (holes per round, colour-pair safety below age 5, the tune climbs, one match per step, Talk time).

## 8. Weather (`CP.Weather`) — spring → summer → autumn → winter, all daylight
`setWeather(0..3)` = `spring, summer, autumn, winter` (2.5 s crossfade; the season weather of `../fox-camp-hide-seek` in this API).
Sky (full width) top → bottom: spring `#9FD3F2 → #E8F6F0`, summer `#6EC1F0 → #D8F1FA`, autumn `#F3C98F → #FBE9CF`, winter `#B9CDE3 →
#EEF3F8` (+ `skyMid`). `ambient.light` 1 / 1 / 0.97 / 0.98; sun spring (0.2 W, 0.18 gy) A 1, summer high (0.72, 0.12) A 1, autumn
(0.76, 0.24) A 0.85, winter pale (0.8, 0.2) A 0.45; `fire` (campfire glow) 0.3 / 0.2 / 0.45 / 0.6; tints spring pink 0.03, summer
warm 0.03, autumn amber 0.07, winter blue 0.08. **Wind** 0..1 (+ = to the right): base 0.12 / 0.08 / **0.5** / 0.1 × (1 ± 25 %
wander) + gusty 0.15 / 0.1 / **0.35** / 0.1 × `gust` (gusts every 3–6 s, autumn 2–4.5 s: 0.6 s rise, 0.8 s hold, 1.5 s fall) —
autumn means ≈ 0.55, peaks ≈ 0.85–0.97, so the flags flutter more. `snow` 1 in winter. `night 0`, `darkness 0`, `moonA 0`,
`starsA 0`, `rain 0`, `rainbowA 0`, `cloudGrey 0`, **`season` 0..3** (= `moodIndex`), `mood` / `env` = the season name, `envFrom`,
`envMix`. `wx.clouds[]` (4 / 3 / 4 / 5 of 6, drifting with the wind), `wx.stars[]` kept (never shown). Particles: spring `petal`
drifting (front, 14) + `butterfly` (back, 3); summer `mote` rising (back, 10) + `butterfly` (3); autumn `leaf` on the gusty wind
(front, 16); winter `flake` (back 24 small + front 14). Butterflies flutter toward wandering points over the meadow (`flipX` =
heading left). Bursts: `dust` (soil + grass puff), `snow` (a puff of flakes), `leaf` / `petal` (flutter off a rim, then fall slowly
swaying), **`rustle`** (the season's bits: petal / grass dust / leaf / flake — for the leap), `stars | sparkle | notes | confetti |
dots` (+ `splash` → soil puff, `embers` → golden sparkles). Sprites: petal, leaf, flake, butterfly, mote, dust, sparkle, star,
confetti_a, confetti_b, dot, note. Ambient cap 56, hard cap 120. `setShore / setSea / setLawn / setWater / fireAt / setNight` are
kept as no-ops.

## 9. Bot (`CP.Bot`)
Waits 0.8–2.2 s × (1.3 − 0.5 skill) after an ask; when `answer()` is `{drum}` it touches it with p = skill (always with a
hint / the assist), else another UP friend; when it is `{wait}` it looks again 0.1 s later (`stats.waits`); with skill < 1 it
sometimes knocks on a hidden hole instead (p 0.4 (1 − skill) while waiting, 0.25 (1 − skill) otherwise; `stats.peeks`). Taps
(± 0.3 r) or swipes (p 0.25) as before; the party: a band swipe (p 0.8) or the auto wave; Talk right with p = skill.

## 10. Playtest (`hs_playtest.js`, 1/30 s frames, 5 viewports, EN / VI, the weather running beside)
**Camp layout** (`--n 8 --ages 3,4,5 --models typical,slow3,tapper,spammer,swiper,perfect,bot0.8,absent --jobs 1 --tag camp`,
172 sessions, 64 s on 2 cores): exit 0 — **0 failed / NaN / stuck / holes off screen / rounds > 120 s, 0 hidden-cap faults, 0
weather faults**, max wind 0.97 (autumn gusts), max leap 197 px (portrait); 0 unfair misses (front-row-wins never judged a friend the
child did not aim at: typical taps 99–100 % judged = aimed).

| model | age | session min (p90) | chapter s mean [p10–p90] | round s | 3★ / 2★ / 1★ % | assist rounds % | steps with a wait % | ducks / min | down % of play |
|---|---|---|---|---|---|---|---|---|---|
| typical | 3 | 6.1 (6.4) | 87 [78–100] | 21.2 | 70 / 26 / 4 | 0 | 0 | 3.9 | 17 |
| typical | 4 | 6.0 (6.2) | **86 [77–94]** | 22.5 | 78 / 15 / 7 | 1.0 | 0 | 8.9 | 30 |
| typical | 5 | 6.1 (6.4) | 89 [79–98] | 22.5 | 75 / 19 / 6 | 0 | 5.9 | 14.2 | 43 |
| slow3 | 3 / 4 | 7.0 (7.7) / 6.6 (7.1) | 102 / 95 | 34 / 36 | 82 / 63 | 1.2 / 1.4 | 0 / 0 | 5.0 / 8.0 | 19 / 30 |
| perfect / bot0.8 | 3–5 | 4.6–5.7 / 3.5–4.8 | 65–83 / 49–68 | 10–19 | 100 / 53–70 | 0 | | | |
| tapper / spammer / swiper | 3–5 | 4.5–6.5 (≤ 7.3) | 64–93 | 13–30 | 10–47 | 23–87 | | | |
| absent | 3–5 | idles at 12 → 18 → 27 → 30 → 30 s after the ask, the round waits | | | | | | | |

Weather particles (typical age 4): spring ≈ 17 (max 32), summer ≈ 13, autumn ≈ 16, winter ≈ 38 (max 62); the cap never reached.
**Bakery reference** (the same motion before the camp layout): `--n 60 … --tag peek` 1 212 sessions, typical age 4 chapter 87 s
[78–96], 3★ 70 %; askHold 2 s → a typical 4 / 5-year-old waits in 6 % of the steps (0 s: 17 % / 32 %).

## 11. Deviations from DESIGN §0 (to note)
- **Leaps are clamped under the bunting** (DESIGN §0.8: below `garland.y + sag + 64`), measured per x along the rope (higher near the
  poles, so outer holes leap higher) with a 6 px margin; the highest pad keeps ≥ 0.3 size of leap. Landscape leaps 26–131 px
  (bakery: 113–143), portrait 74–183.
- **One row for 4–5 holes** only as a fallback (DESIGN: two staggered rows): it never happens for an age's real hole count on the
  tested viewports (it does for 5 holes at ages 3–4, which never get 5, on 960×720 with insets).
- **The arc may flatten**: when the vertical room is short (iPhone landscape, 1556×720) the 3-hole row is a straight line rather
  than shrinking the friends.
- **Rope gap portrait 52 px** (DESIGN: "respect safe areas / HUD"): the portrait bubble is full width, so the bluebird needs room
  above the rope; 12 px when a 3-line bubble leaves no room (the bird may then overlap the bubble a little).
- **Flag scale** `k = clamp(item / 112, 1, 1.35)` (DESIGN ≈ 46 × 56): ≥ 30 css px on iPhones.
- **Hit priority**: an up friend's core (body) beats the front-row rule, so a tap on a back friend's body is never stolen by the
  front hole's big circle (DESIGN: "front-row hit wins where they overlap").
- **Hole clip line 0.13 w** (the opening's ry, DESIGN §0.4; the bakery's pot rim was 0.11 w): `hideDepth = 0.84 bh + 0.13 w + 6`.
- **Pop spring ζ 0.5** (DESIGN: ω 16, ζ 0.32 "→ overshoot ≈ 1.1"): ζ 0.32 overshoots to ≈ 1.22 from the peek / 1.35 quick;
  ζ 0.5 gives the asked ≈ 1.10 (quick ≈ 1.16).
- **hideDepth = 0.84·bh + 0.13·cushionW + 6** (DESIGN: + 10): with + 10 a hidden friend's top stuck ≈ 6 px above the clip line.
- **askHold 2 s**: the asked friend stays up ≥ upTime + 2 s after the ask (without it a typical 5-year-old found the target
  ducking just as it reached in 32 % of the steps; with it 6 %).
- **The hidden cap counts hidden + ducking friends** (a peeking friend shows its eyes and counts as visible); when a friend is
  found and the cap shrinks, a hidden friend peeks up at once (this may end a wrong friend's 1.5 s hide early).
- **Wrong duck**: whenever the rhythm runs (every age, the warm-up too) and the hidden cap allows it; the judged-hold
  rule does not apply to it (it is the scripted giggle → duck at 0.7 s).
- **Counting at 4**: "3 moles" = 2 asked + 1 extra; neighbours only within 1–3 (see §7).
- **Rhythm at age 3 and in the warm-up** (DESIGN: nobody ducks there): only the others duck; the asked friend stays up
  (`targetStayAge 4`, `warmGentle`), `upTime[3] 6.0`.
- **Hit circle is fixed** at (padX, padY − 0.32 size) (DESIGN §0.8) — it does not follow the leap / duck; the core for fair
  judging is centred there too.
