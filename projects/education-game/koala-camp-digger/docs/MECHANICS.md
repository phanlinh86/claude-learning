# Lala's Little Digger — Mechanics (`KD.CONFIG`, layout, motion, render contract, events, playtest tuning)

Base: `../fox-oasis-dig/docs/MECHANICS.md` (Sasa's Oasis Dig, itself built on the snow / dino dig games). Everything not
listed in **§0** works as there. In code: "mound" = a **sand mound** on the lakeshore, `w.digger` = Lala's **wooden toy
digger**, "shelf" = the **camp bunting** (`w.aurora` keeps its name), `w.bun` = **Lala** the baby koala, `m.oasis` = the
**sapling grow**, `m.jet` = the **lift** progress, event `fountain` = **lift start**, mood `dive` = the **ride** pose.

## 0. What is new versus Sasa's Oasis Dig (2026-12-09)
- **One tap → the toy digger** (DESIGN §5.2) replaces the whirlwind. A tap on a buried mound starts the dig: the digger
  **drives** to its park spot beside the mound (quintic motion profile, T = clamp(`driveT0` 0.18 + dist / `driveSpeed` 1600,
  `driveMin` 0.22, `driveMax` 0.7) s; wheels roll by distance / wheel radius; the body **tilts** with the forward acceleration
  on a damped spring and the suspension **bounces** on start / stop), then its arm **scoops by itself**: the first scoop
  `firstScoop` **0.45 s** (the arm unfolds; QA config A), then one every `autoScoop` **0.42 s** (3 at ages 4+, 2 at age 3 and in counting
  rounds); extra taps / rub strokes queue fast scoops (`scoopFast` 0.26 s, ≤ `maxQueued` 2 / `rubMaxQueued` 3).
  **Tap → reveal = drive + 0.45 + (n − 1) × 0.42 s**: age 4 = 1.51–1.99 s (near mound 1.5–1.65 s, the farthest drive 1.99 s;
  1.29 s when it is already parked there); age 3 = 1.09–1.57 s.
- **One scoop** = a smooth piecewise-Hermite bucket path through key points at `scoopKeys` [0, 0.3, 0.45, 0.58, 0.85, 1]:
  start (where the bucket is: no teleport) → above the mound top (`digAbove` 0.3 size up, `digInX` 0.15 mound width in from
  the near side) → **BITE** at `biteAt` 0.45 into the top (`digBite` 0.1 size deep; event `scoop`, the mound drops a step,
  3 sand bits fly, the body rocks nose-down `biteTilt`) → curl + drag back (`digDrag`) → **DUMP** at `dumpAt` 0.85 high
  over the cab front (`dumpX` 0.5, `dumpY` 1.45 size; event `dump`): ONE big clod (r = `clodBigR` 0.075 size) + 4–6 bits leave
  the bucket with `clodVK` 0.55 × its velocity, at least `clodBack` 120 px/s **backwards** (away from the mound) and
  `clodUp` 140 px/s up; ballistic (`sandG` 1400), one small bounce, land on the digger's ground line (event `clodLand`,
  always for the big clod, ≥ 0.07 s apart for bits), fade; a throw that would land off screen is shortened (`clodPad` 20).
  → settle (`dumpBack`), or for the last scoop the **neutral** raised pose. Curl: 0 at the bite, → 1 by the drag key, flick
  to 0 at the dump; load 1 between bite and dump. Every key's **wrist** stays within `reachK` 0.97 × the arm reach from the
  pivot (a deep hole is scooped as deep as the arm goes).
- **Park spot** = beside the mound on its ground line (y = mound y + 2, ≤ groundY), `parkDX` **1.05 size** from its centre,
  on the side (face ±1) that keeps the digger inside the safe screen and covers the fewest other mounds' clues; never on
  Lala (+100 penalty). The parked body leaves the mound's middle (± 0.25 item) free (unit test).
- **After a dig** the digger waits parked (`wait`) — unless it hides a still-buried clue (cover score > `coverMax` 0.12) and
  the rest spot hides less: then it drives back to the **rest spot** (`home`). The rest spot (computed per round and after
  digs): the free spot on Lala's ground line or on a mound row line (a row nobody uses this round, or a gap in a used one;
  `restRowPen` 0.1 per row back; the body ≤ `restShelfPad` 24 px into the bunting) that covers the fewest clues; never on
  Lala. Playtest: a resting digger hides a buried clue (> 25 %) in 0–1.9 % of resting frames.
- **The lift** (`m.after = 'lift'`, replaces the fountain): judged right → the bucket moves under the find (`liftUnder`
  0.25 s, curl → `liftCurl` 0.8) → event `fountain {id, x, y, h}` (= lift start) → lifts it `h` = min(`liftH` 130 px, room
  under the bunting − `liftBob` − `liftPad` 10) over `liftUp` 0.35 s (easeOut², a 6 % stretch) while arcing back
  `liftBack` 0.15 size towards the cab; the find sits in the bucket's **cup** (`m.thingX`, `m.thingY` = the cup point) →
  bobs ±6 px `liftHold` 0.35 s → floats to the bunting from the bucket (`hop`, x = thingX) → the arm lowers (`down`,
  `liftDown` 0.4 s) → event `oasis` → the **sapling grows** (`m.oasis` smoothstep 0 → 1 over `oasisTime` 1.2 s). A new dig
  while the bucket still lifts → the find floats off at once from where it is.
- **Round-end party** in `cheer` (replaces the pounce): the digger drives to `layout.digHome` (face +1) → after
  `partyDelay` 0.2 s and once it is parked, Lala **hops on** (`hopOn` 0.45 s, mood `jump`, x linear, jumpY = lerp(0, seat
  height) + 4·A·u(1 − u), A = `hopApex` 0.3 h lowered under top keep-out boxes; event `slide`) → **rides** (`rideTime` 1.0 s,
  mood `dive`, her feet ON the seat — it follows the bounce and the wheelie; event `pounce` when she sits) while the
  digger does a **wheelie** (0 → 1 over `wheelieUp` 0.3 s, back over `wheelieDown` 0.25 s, a landing bounce) and **honks
  twice** at `honkAt` [0.2, 0.55] s (event `honk`, `digger.honk` pulses 1 → 0 over `honkTime` 0.25 s) → **hops off**
  (`hopOff` 0.45 s, mood `jump`; event `popOut` at the take-off) → mood `happy`. Cheer length `w._cheerLen` = max(`cheerTime`
  2.6, drive + hops + ride + `partyTail` 0.25) ≤ `cheerMax` 6; the ripple (bunting swing) spans it.
- **Tap the toy** (not on a mound): a honk + a little bounce, event `honk {tap: true}`, `pointerUp` → `'digger'`; ≤ every
  `waitTapGap` 0.35 s; never a mistake, no hint progress.
- **Things / content**: kinds `mug` (colours), `badge` (shapes), `cone` (pinecone: count, size; nameKind / nameValue
  `'cone'`), `toy` (bear, deer, fox, rabbit, owl, hedgehog, raccoon, beaver), `sign` (letters / numbers). Peek mug 0.40,
  badge 0.42 (star 0.58, triangle / diamond 0.5), toy 0.48, cone 0.42, sign 0.72; hit widths mug 0.9, badge 1.0, toy 0.8,
  cone 0.9, sign 0.84. `KD.WORDS` initials EN B D F R O H R B (bear + beaver, rabbit + raccoon share), VI G H C T C N G H
  (gấu / gấu mèo, hươu / hải ly, cáo / cú share): an `initial` round holds ≤ 6 toys (EN) / ≤ 5 (VI).
- **Weather**: camp moods morning / noon / sunset / night (§9): `ambient.mist`, `ambient.fire`, `ambient.stars`, fireflies,
  hearts; `heat` and `aurora` always 0; no snow.
- **Bot**: taps, `pRub` **0.1**.

Owner: mechanics engineer. Code: `game/js/{rng,content,world,weather,bot}.js`. Contract: `docs/DESIGN.md` §1, §2, §5.1–5.5.
Tests: `node tests/unit/run.js` (61 tests, ≈ 25 s: layouts on 15 named viewports + 400 fuzzed ones, ≈ 45 000 generated
rounds, digger drive / scoop / dump / lift / sapling / party timing and bounds on iPhone / iPad portrait + landscape with and
without insets, whole bot sessions per age × viewport, rub rules, world flows, real sessions per age × language;
`node tests/unit/run.js <name part>` runs a subset).
Sims (report-only, `tests/sim/`): `node tests/sim/hs_digger.js [--n 20] [--ages …] [--models …] [--config '{…}'] [--tag x]`
(digger / lift / party playtest → `tests/sim/out/digger_<tag>.md`; exit 1 on a stuck round, NaN, an unfinished session, the
digger or Lala off screen / over the bubble, a riding find in the bunting), `hs_playtest.js`, `hs_kids.js`, `hs_parent.js`
(+ `parent_compare.js <tags>`), `pounce_cover.js` (how much of Lala's hop / ride hides behind front mounds),
`content_stats.js`; `hs_browser*.js` / `hs_voicelog.js` drive the real page in Playwright (need the integrated page).

## 1. Conventions
- Logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise. **Screen space = world space** (no camera).
- `update(dt)` runs fixed sub-steps of `CONFIG.step = 1/120 s` (dt capped at 1 s per call, so `?speed=N` works). At the start of
  every sub-step each moving value is copied into its `_p` twin; render `v = _v + (v − _v)·w.alpha`.
- Sub-step order: drive → dig job → mounds (lift / grow) → sand → flying → surprises → hint → shelf → digger springs + arm
  (so the bucket follows the riding find on the same step) → Lala (party).
- Determinism: content, the surprise round and its type use the world's seeded `KD.RNG`; cosmetic randomness (sand bits, blinks,
  wiggles, chipmunk spot score, robin direction) a second seeded generator. Same seed + the same inputs on the same sub-steps →
  the same events whatever the frame size (unit test "deterministic").
- Motion: damped springs (`spring(o, k, kv, target, ω, ζ, h)`, semi-implicit Euler), closed-form ballistic paths (sand, Lala's
  hops), quintic drives (zero acceleration at both ends, the start velocity kept when a drive is redirected), piecewise cubic
  Hermite bucket paths and eased timelines (lift, float, wheelie).

## 2. Public API (`KD.World`)
As the base: `new KD.World({seed, age, lang, width, height, ins, config, hudKeep})`, `setViewport`, `setAge`, `setLang`,
`newSession`, `startLevel`, `update`, `drainEvents`, `skipTalk`, `resetNudges`, `talkAnswer`, `hint`, `prompt`, pointer API,
`tap`, `cancelDrag`, test hooks `moundTap`, `moundHit`, `bunHit`, `chipmunkHit`, `robinHit`, `answer`, `moundById`, `rubPath`,
`slideBox()` (the whole party move: home → seat, incl. the full-wheelie seat and the hop apex), `pounceBox()` (Lala's pose
box now), `_jetMax(m)` (the lift height for m). NEW: **`diggerBox()`** (the digger's whole box now: body + elbow + wrist + tip
± `bucketR`; for `KD.debug.diggerScreen`), `_diggerBodyBox()`, `_restSpot()`, `_parkFor(m)`, `_seatAbs()`, `_clueBox(m)`.
Static: `World.logicalSize`, `World.computeLayout`, `World.placeMounds`, `World.kickFor`, `World.hopPath`, NEW
**`World.diggerArm(d)`** (the exact twin of `DigArt.diggerArm`: `{pivot, elbow, wrist, tip, seat, cup, reach}` relative to
the digger origin), `World.diggerBody(d, lx, ly)`, `World.tipForCup(d, cx, cy, curl)` (the reach that puts the bucket cup
at a point).
**`pointerUp` / `tap` results** as the base + **`'digger'`** (the toy was tapped: honk). Mounds under the finger always win.

### States and phases
`menu → intro (2.5 s) → round [enter → dig] → roundDone [cheer ≈ 2.6–3.1 s (party) → clear ≥ 0.7 s] → … → talk → levelDone
(1.8 s) → … → sessionDone` — as the base. The digger drives to the round's rest spot during `enter` and back to `digHome`
at `cheer`.

## 3. Render contract (what render.js reads; everything else is internal)
```
w.layout   as the base + digHome {x, y, face: 1} (the party spot right of Lala), diggerSize (= 1.15 × item); shelf = THE BUNTING box
w.mounds[] as the base + thingX (+ _pthingX): the thing's bottom-centre x (= m.x, except while it rides the bucket).
           Draw the thing at (thingX + twob, thingY). jet 0..1 = the lift progress, jetY = the riding find's bottom y,
           after 'lift'|'down'|'oasis'|'done' while found, oasis 0..1 = THE SAPLING GROW (DigArt.drawMound opt.oasis).
           A found thing with jet > 0 / after 'lift' rides IN the bucket: draw it after the digger (it sits on DigArt.diggerArm(d).cup).
w.digger   { x, y (ground point under the middle of the wheels = drawDigger origin), face ±1 (1 = arm reaches right),
             tilt (rad, + nose up, about the rear axle), bounce (px, body lift), wheel (rad), reachX, reachY (bucket TIP
             target relative to (x, y); drawDigger clamps it), curl 0..1, load 0..1 (sand in the bucket), wheelie 0..1,
             honk 0..1 (headlight flash / "beep" arcs), size (px), state 'home'|'drive'|'dig'|'lift'|'wait'|'party',
             _px _py _ptilt _pbounce _pwheel _preachX _preachY _pcurl _pload _pwheelie }
           → DigArt.drawDigger(ctx, {size, face, tilt, bounce, wheel, reachX, reachY, curl, load, wheelie} (interpolated),
             {night, t, alpha: 1, honk}) at (x, y). Always drawn (also in Talk time / the title: at layout.digHome).
w.sand[]   { x, y, r, rot, alpha, landed, big, _px, _py, _prot } (≤ 80) → DigArt.drawSandBit(ctx, r, rot, {night, alpha}) — in FRONT of the mounds
w.flying[] / w.shelfItems[] / w.aurora / w.hintHand / w.chipmunk / w.robin / w.talk — as the base
w.bun      (Lala) as the base; feet point at (x + slideX, y − jumpY − hop·18). Mood 'jump' = the hop (lala_jump.svg), 'dive' =
           the RIDE (lala_dive.svg, sitting: its anchor is the seat point). While slide = 1 draw Lala AFTER the digger (she is
           on / over its roof) — otherwise in her home slot.
w.shovel   frozen stub {state: 'off'} — do not draw.
```

## 4. Layout (DESIGN §2) — as the base (`computeLayout`, phone tier, measured HUD, rows, placement, hit tests) plus
- `layout.diggerSize` = `diggerK` 1.15 × item (129 px at item 112; 174 px on phone portrait).
- `layout.digHome` = (max(bun.x + 0.95 bun.h, Lala's tap box right + 0.64 size + 4), bun.y), clamped inside the safe screen;
  face +1. Used for the party and when there are no mounds (title, Talk time).
- The digger's x range (`_xRange`): its body (±0.64 size) and its folded / raised arm (rest / neutral pose extents +
  `bucketR`) stay inside the safe screen; a redirected drive's overshoot is clamped to it and to the ground line.

## 5. Motion (all numbers are `KD.CONFIG`)
| what | how | numbers |
|---|---|---|
| mounds appear / peek / idle wiggle / reveal / wrong / float / bunting / clear / chipmunk / robin | as the base | |
| drive | quintic per axis from the current position + velocity to the target; wheel += signed path / (wheelR·size); tilt target = clamp(tiltK · forward accel / size, ±tiltMax) on a spring; bounce kick on start (up) and stop (down) | driveT0 0.18, driveSpeed 1600, driveMin 0.22, driveMax 0.7; tiltK 0.0012, tiltMax 0.14, ω 16 ζ 0.35; bounce ω 18 ζ 0.3, kick 0.025 size |
| arm while driving | eases (smoothstep) to the rest pose (tip (0.6, −0.5) size, curl 0.9) | armFold 0.25 |
| scoop | Hermite path start → above → bite → drag → dump → settle; curl / load by key times | firstScoop 0.45, autoScoop 0.42, scoopFast 0.26, biteAt 0.45, dumpAt 0.85 |
| dig ease | `dig` follows its target exponentially | digRate 13 |
| sand | 3 bits per bite (vx ±60–160, vy −150…−300); per dump 1 big clod + 4–6 bits (spread ±60 / −80…+40 px/s); gravity 1400; one bounce (0.25) above 260 px/s; fade 0.7 s (big 1.05 s) | ≤ 80 (playtest max 35) |
| reveal | the arm lifts to the neutral pose (tip (0.6, −1.0) size, curl 0.3) while the thing rises | armPose 0.3 |
| lift | under 0.25 → up 0.35 (easeOut², stretch 6 %, arc back 0.15 size) → hold 0.35 (bob ±6) → float; arm down 0.4 → sapling 1.2 | liftH 130 (clamped under the bunting: 5–14 % of lifts, min 15 px on iPhone landscape back rows), liftCurl 0.8, liftSink 0.12, liftScale 0.8 |
| after a dig | waits parked, or drives to the rest spot if it hides a buried clue | coverMax 0.12 |
| party | drive home → hop on 0.45 → ride 1.0 (wheelie 0.3 up / 0.25 down, honks at 0.2 / 0.55) → hop off 0.45 → happy | hopApex 0.3 h, wheelieMax 0.35 rad (drawDigger) |

## 6. Rounds, help, stars — as the base (steps, retarget, count / findAll, early taps, hint after 2 taps without progress,
assist after 4 (≤ 4) / 5, `alreadyNoProg` 3, idle nudges 12 → 18 → 27 → 30 s, stars 3 / 2 / 1 (+1 Talk), surprises one round
per chapter, chapter time budget). A tap on the digger is never a tap without progress.

## 7. Events (every positional event carries x, y in logical px)
| event | fields | when |
|---|---|---|
| `session` / `level` / `round` / `puff` / `ask` / `tapDemo` | as the base | |
| `dig` | id, again, assist, rub, queued, added?, x, y, **park {x, y, face}** (first tap only) | the digger is sent (again: another tap / rub stroke on the digging mound) |
| **`drive`** | x, y (from), toX, toY, dist (px), T (s), then ('dig' \| 'home') | the digger starts a drive (audio: the "brrrm" motor for T s, pitch with dist / T) |
| **`park`** | x, y, face, state ('dig' \| 'home') | it stops (audio: a soft brake / wheel crunch) |
| `scoop` | id, i, n, x (bucket tip x), y (mound top) | the bucket bites the sand ("shff", pitch steps with i) — weather.addSand(x, y, 3) |
| **`dump`** | id, i, n, x, y (the bucket tip, high) | the bucket flicks a clod out ("flump") |
| **`clodLand`** | x, y, big | a sand clod lands (big: always; bits ≥ 0.07 s apart) — weather.addDust(x, y, big ? 4 : 2), "patter" |
| `reveal` | id, thing, x, y | the last scoop is done, the thing rises ("pop") |
| `found` | id, thing, step, mode, count? {i, n}, last?, x, y | judged right |
| `fountain` | id, x, y (hole base), h (lift px) | **= LIFT START** (kept name): the bucket lifts the find ("whirr" + "ta-da" sparkle) |
| `hop` | id, float: true, slot, x (= thingX), y, toX, toY, T | the find floats to the bunting ("shimmer") |
| `oasis` | id, x, y | **= the sapling pops** (kept name; "bloop", sparkle) |
| `shelved` | id, slot, thing, n, x, y | it hangs on the bunting (peg "click") |
| `wrong` / `already` / `busy` / `sandTap` / `shelfTap` / `soft` / `pokeBun` / `hint` / `assist` / `idle` / `stepDone` / `roundDone` / `clear` / `shelfLeave` / `rub` | as the base | |
| `slide` | dist, x, y (Lala's feet), toX, toY (the seat) | Lala's take-off onto the digger (main: "Beep beep!") |
| `pounce` | x, y (the seat), dist | she sits on the roof (hearts: weather.addHearts(x, y − 0.5 h)) |
| **`honk`** | x, y (the headlight), i (1, 2 in the ride; 0 for a tap), tap? | "beep beep" toy horn (two notes) |
| `popOut` | x, y (the seat) | she hops off (a soft "boing") |
| `chipmunk` / `chipmunkTap` / `robin` / `robinTap` / `talk*` / `levelDone` / `sessionDone` | as the base | |
Removed: `fling`, `sandLand` (→ `dump`, `clodLand`), `twirl`, `rubDemo`, `slidePuff`.

## 8. Content (`KD.Content`, DESIGN §5.1) — as the base with the new kinds: colours → mugs (all colours different; below age 5
clash-free ≤ 3; night chapter also never red+pink, blue+purple, red+orange), shapes → badges (one colour, never square+rect,
circle+oval, square+diamond; shapes5 2 × 2 grid), size → two pinecones or two mugs (×1.25 / ×0.72), animals → plush toys,
count → pinecones (N as the base), letters / lower / add / sub / oddeven → trail signs, initial → toys with distinct initials in
that language. Talk icons: `mug {color}` · `blob {color}` · `badge {shape, color}` · `toy {animal}` · `cone {}` · `number {n}`
· `letter {text}` · `dots {n}` · `size {size, of: 'cone'|'mug', color?}`. `validate(round)` re-checks everything;
`content_stats.js`: 0 invalid rounds.

## 9. Weather (`KD.Weather`, DESIGN §5.3)
`setWeather(i, {instant})` (0 morning, 1 noon, 2 sunset, 3 night; 2.5 s smoothstep crossfade of every ambient number + colour),
`resize`, `update` (1/60 steps), `setParty(on)`, `addSand` (sand bits), `addDust` (cream puffs `#F1E6CE / #E9D8B4 / #F7EEDA`),
**`addHearts(x, y, n)`** (soft pink `heart` sprites `#F4A7B9 / #F7BFCB / #EE98AE` pop out, float up, sway, gone in 1.0–1.6 s),
`addDrops` (kept, unused), `burst(x, y, {kind: …|'hearts'})`. Skies (ONE table `MOODS` in weather.js): morning `#CFE3F0` →
`#F6E9DA`, noon `#8FCBEF` → `#E4F2F6`, sunset `#B99BC6` / `#F3B98A` → `#F9DEBB`, night `#17204A` → `#33447A`.
`ambient` as the base + **`mist`** (lake mist band: 1 / 0 / 0.15 / 0.2), **`fire`** (campfire glow: 0.2 / 0.1 / 0.6 / 1),
`stars` (0 / 0 / 0 / 1), clouds 2 / 3 / 3 / 1; `heat` and `aurora` always 0. Particles: morning `dew` (sprite `petal`,
glinting drift) + `pollen` (sprite `snow`, slow rise); noon `fluff` (seed fluff) + `dragon` (sprite `mote`, hover-and-dart on a
critically damped spring, 2); sunset `leaf` (`leaf_a` / `leaf_b`, 10, drifting down on the breeze); night 26 `twinkle` stars
in the sky band + 12 **`firefly`** (sprite `mote`, layer **front**, a smooth random walk in the low band, blink on ≈ 0.6 s /
off 0.8–2 s) + `wx.shoot` (a shooting star every 6–14 s). No snow. Cap 120.

## 10. Bot (`KD.Bot`, DESIGN §5.4) — as the base; `pRub` default **0.1**; re-taps the digging mound (p = 0.5 every 0.25 s).

## 11. Playtest — `hs_digger.js --n 15 --tag kd1` (525 sessions, 1/30 s frames, 5 viewports, EN / VI; 2026-12-09)
0 unfinished, 0 NaN, 0 stuck rounds; 0 frames with the digger off the safe screen or over the bubble / HUD; 0 parked frames on
Lala; a resting digger hides a buried clue (> 25 %) in 0–1.9 % of resting frames; max 35 sand bits; 1.00 big clod per dump;
1.00 lift and 1.00 sapling per right find (0.88–0.96 lifts for the spammer, who sends the digger on before the lift starts);
0 frames with a riding find in the bunting; 1.00 ride per round, 2.00 honks per ride; 0 frames with Lala's pose off screen
or over the bubble. Report: `tests/sim/out/digger_kd1.md`.

| model | age | session min (p90) | chapter s mean [p10–p90] | tap alone → reveal s mean (p90, max) | drive px mean (max) |
|---|---|---|---|---|---|
| typical | 3 / 4 / 5 / 6 / 7 | 4.8 / 5.5 / 6.4 / 6.2 / 5.9 (≤ 6.7) | 70.2 / 81.1 / 93.8 / 90.5 / 86.3 | 1.26 / 1.44 / 1.45 / 1.44 / 1.70 (max 1.47 / 1.87 / 2.03 / 1.87 / 2.03) | 208 – 275 (≤ 844) |
| taponly | 3 / 4 / 5 / 6 / 7 | 4.8 / 5.5 / 6.3 / 6.2 / 5.9 | 69.7 / 81.1 / 92.9 / 90.8 / 86.4 | 1.25 / 1.42 / 1.43 / 1.47 / 1.69 | |
| slow 3-year-old | 3 / 4 | 6.0 (6.3) / 6.6 (7.0) | 88.1 / 97.4 | 1.26 / 1.55 | |
| slow3 profile 5–7 | 5–7 | 7.3–7.9 (≤ 8.7) | 107.6–116.0 | | |
| spammer | 3 / 4 / 7 | 4.0 / 4.6 / 6.0 | 58.5 / 67.0 / 88.7 | | |
| bot 0.8 | 3–7 | 3.4–5.0 | 49.3–73.8 | | |

Age 4 tap → reveal: 1.4 s mean (the digger is often already parked beside the last mound, 1.39 s), max 1.87 s; the far drive
case of the contract (≤ 2.4 s) is 2.09 s at most (unit test on every mound × 4 viewports). The 2.6–3.1 s party takes the
pounce's slot (2.2 s), so a 4-year-old's chapter is ≈ 81 s (Sasa's 76 s) — inside the 60–100 s target.

## 12. Deviations from DESIGN (to note)
- **Geometry = the art's.** DESIGN §5.2 gave the world a pivot at (−0.05, −0.95) and a seat at (−0.2, −1.05); dig_art.js
  ships pivot (0.12, −0.80), seat (−0.20, −1.00), axles ±0.33 at wheel radius 0.17, a 0.26 bucket whose angle follows curl,
  and `reachX/reachY` = the bucket TIP. World.diggerArm is a port of DigArt's diggerPose (identical to < 1e-4 px over 2000
  random poses), so the world plans with exactly what is drawn.
- Park side: the freer side wins (DESIGN: face +1 when it fits); `parkDX` 0.9 (the arm reaches the bottom of the hole).
- After a dig the digger backs off to a rest spot when it hides a buried clue (DESIGN: "stays parked until the next tap").
- Rest spots may be on a mound row line (not only `digHome`): on full front rows there is no free ground near Lala.
- The dump goes up over the cab front and the flick throws the clod BACK (away from the mound): with the art's elbow rule a
  dump behind the pivot made the elbow flip mid-swing.
- `liftCurl` 0.8 (DESIGN 0.6): the find sits in the cup and the teeth stay above the screen bottom on front rows.
- Timing: firstScoop 0.55 / autoScoop 0.42 / driveMax 0.7 give near 1.6–1.75 s and far ≤ 2.09 s tap → reveal at age 4.
- A tap on the digger honks (`'digger'`): not in DESIGN; cheap delight, never a mistake.
- `fountain`, `oasis`, `slide`, `pounce`, `popOut`, `m.jet`, `m.jetY`, `m.oasis`, `slideBox`, `pounceBox`, `w.aurora` keep their
  names with the new meanings (lift start, sapling, hop on, sit down, hop off, lift progress, riding find y, grow, party box,
  pose box, bunting).
- The world does not load dig_art.js: hit boxes use `CONFIG.thingW` ≈ DigArt.thingBox; the arm maths are ported.

## QA fixes (2026-12-09, after functional / visual / playtest reports)
- **P1 rotation crash** (landscape 12 slots → portrait 8 while find #9+ floats): `_land` / `_stepFlying` clamp the slot to the
  new slot count before reading it, `_stepShelf` sends an item whose slot no longer exists off the bunting instead of
  throwing; a scoop in progress restarts its path from the snapped bucket (`dig.S`), a thing is never below the screen
  bottom. Unit test "rotation iPhone landscape (12 bunting slots) → portrait (8) while find #11 floats" (fails on the old code);
  `hs_extra.js` rotator: 3207 rotations, 0 crashes / freezes, 0 digger-off-screen frames; `hs_rotate_browser.js`: no errors.
- **P1 bear + beaver** look alike when peeking: `ANIMAL_PAIRS` (like `SHAPE_PAIRS`) — never in one round, any age / topic
  (incl. VI initial rounds); `validate` checks it.
- **P2 parking**: `parkDX` 0.9 → **1.05**; `_coverScore` weights a buried (or the digging mound's) clue × `clueW` **12**,
  mound bodies 0.3 → 1; a park side that makes the digger drive THROUGH the target mound costs `crossPen` 1.5.
- **P2 party spot**: `_partySpot()` (stored in `w._partyAt`) replaces `layout.digHome` for the ride: a spot on Lala's ground
  line or a row line (4 px steps) where the digger doing its wheelie stays on screen and off the bubble / HUD, Lala's ride
  pose (wheelie 0 and 1) and her straight hop path stay under the bubble / HUD (`partyTopPad` 10; she may pass in front of
  the bunting), covering the fewest mounds (× 10) and near Lala (`partyHopPen` 0.5). When even that spot covers a mound by
  > `partyCoverMax` 8 % (a full front row, e.g. iPad landscape at age 7), those mounds **sink early** at the cheer start
  (`puff {sink: true}`) — the party never sits on a visible mound (unit test).
- **P2 digger size**: `diggerSize` = max(`diggerK` 1.15 × item, `diggerMinBun` **0.62 × Lala's height**) (iPad landscape
  129 → 143 px).
- **P2 the find sits IN the bucket**: its bottom is `liftSink` 0.12 size below the cup and it shrinks to `liftScale` **0.8**
  (`m.tsx/tsy`) over `liftUnder`; the float starts at that size and eases to the slot size.
- **P3**: after a lift the digger waits (`wait`) until the find has floated off and the arm is down (`oasis`), then backs off
  if it hides a clue. A tap on the next mound while the bucket is still going up waits for the lift (`dig.phase 'waitLift'`,
  ≤ liftUnder + liftUp) instead of skipping it.
- **Config A** (playtester): firstScoop 0.55 → **0.45**, cheerTime 2.6 → **2.3**, rideTime 1.0 → **0.85**, hopOn / hopOff
  0.45 → **0.4**; age-4 counting N 3–5 → **3–4**.
- Playtest after the fixes (`hs_digger.js --n 10 --tag qa1`, 350 sessions): 0 stuck / NaN / unfinished; 0 frames digger off
  screen or over the bubble / HUD, 0 frames Lala off screen / over the bubble; a resting digger hides a buried clue in
  0–2 % of resting frames; typical age 4: chapter 76.6 s [62–95], tap → reveal 1.39 s (p90 1.73, max 1.93); party 2.3–2.5 s.
  `hs_extra.js` (60 sessions × 5 models × ages 3–5): 0 stuck / NaN / crash / freeze; typical age 4 chapter 77.2 s [63–89].
