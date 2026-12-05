# Pudi's Peekaboo Bakery — Mechanics (`PB.CONFIG`, layout, peekaboo motion, render contract, events, playtest numbers)

Owner: mechanics engineer. Code: `game/js/{rng,content,world,weather,bot}.js`. Contract: `docs/DESIGN.md` §0.8, §0.9 (overrides
§2 / §5). Internal names are inherited: a `drum` is a **peeker** (cookie buddy / farm friend) sitting in a **pot** (`cushion*`) on
its own wall shelf; `lanterns` / `garland` = the **cupcakes** on the display shelf; a `note` = a **frosting dollop**; `cymbal` =
the **service bell**; `lamb` = hedgehog, `bird` = sparrow, `fireflies` = twinkle stars.

Tests: `node tests/unit/run.js` (54 tests, ≈ 40 s: layout boxes on 16 named viewports × 5 ages × every pot count, a real round
of every pool topic per viewport × age incl. short rounds (≈ 1 100 layouts, pots never overlapping each other / Pudi / the bell /
the HUD, leaps below the cupcake shelf), 400 fuzzed viewports, iPhone ≥ 100 css px hit circles, ≈ 97 000 generated rounds checked
with an independent matcher, the peek-up / pop / duck motion, the per-age rhythm and every "nobody ducks when …" rule, the
hidden cap, the target up at every ask, `peekTap`, right → count run → leap / somersault / land / duck / sparkle, wrong → giggle
→ duck, judging, swipes, soft / hint / assist (also on a hidden target), the bell, party wave + bell + out, surprises, rotation
mid-leap, time limit, determinism, every topic × age completable, 60 full bot sessions with the weather beside, the weather
moods). `node tests/unit/run.js <name part>` runs a subset.
Sims (report-only): `node tests/sim/hs_playtest.js [--n 60] [--ages 3,4,5] [--models typical,slow3,tapper,spammer,…] [--jobs 8]
[--config '{…}'] [--tag x]` (→ `tests/sim/out/hs_<tag>.md`; exit 1 on a stuck round / stuck state / NaN / a pot off screen /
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
- The world never needs `drum_art.js`; `PB.DrumArt.bodyBox(thing, size)` is used when loaded (and `cy < 0`), else an estimate:
  cookies (drum / shape / dots / glyph) w 1.0 h 1.0, animal w 0.9 h 1.0 (× size), `cy = −h/2`.

## 2. Public API (`PB.World`)
Unchanged from the ice band: `new PB.World({seed, age, lang, width, height, ins, config, hudKeep})`, `setViewport`, `setAge`,
`setLang`, `newSession`, `startLevel`, `update`, `drainEvents`, `skipTalk`, `resetNudges`, `talkAnswer`, `hint()`, `prompt()`,
`cancelDrag()`, `drumById(id)`, `setWind(w)` (kept; indoors it does nothing visible).
**Input**: `pointerDown(x, y)` → `'drum'` (judged in play) | **`'peek'`** (a pot whose friend is hidden — it pops up at once;
neutral) | `'song'` | `'brush'` (outside the judged moment; a found friend's pot: a soft "tok") | `'lamb'` | `'bird'` |
`'firefly'` | `'pudi'` | `'cymbal'` (the bell) | `'soft'` | `'early'` | null. `pointerMove`, `pointerUp` → `'pokePudi'|'up'`.
Priority: pot > surprises > Pudi > bell > soft. Judging = "judge the core, brush the rim" (`fairSwipe`): a press inside the core
(r 0.42 size + 8 about the hit centre) of an UP friend (up ≥ `tapUpMin` 0.4, not leaping) is judged at once; a press on the rim /
the pot is a "tok" + judged on release (a slide: the first core it enters). A slide never touches hidden pots.
**Test hooks**: `drumHit(id)` → `{x, y, r}` = **the fixed circle at (padX, padY − 0.32 size), r = 0.62 size + hitPad** (covers
the pot and the friend, up or hidden); `pudiHit()` / `cymbalHit()` → `{x, y, w, h, cx, cy}`; `stageHit()`; `lambHit()` /
`birdHit()` / `fireflyHit()`; `_drumMidY()`; **`answer()`**:
- `{drum: id}` — in play, the asked friend is up (up ≥ 0.6, pk `rise` / `up`): tap `drumHit(id)` NOW;
- **`{wait: true, drum: id}`** — in play, the asked friend is hidden / peeking / ducking: wait (run the world until `wait` is
  gone — it is never hidden longer than `targetDownMax` 1.2 s incl. its peek phase); tapping its pot now is a neutral `'peek'`;
- `{song: true}` while the party waits for its first touch; null otherwise.
Statics: `World.logicalSize`, `World.computeLayout(W, H, ins, cfg, age, hudKeep, n, kMax)`, `World.padsFor(L, n, cfg, seed,
sizes, flat)`, `World.lanternsFor(L, n)`, `World.bodyBox`, `World.potH(s)`, `World.kickFor`, `World.arc`, `World.segHit`.
**States**: `menu → intro (2.5 s) → round [enter → play] → roundDone [song (the party) → out] → … → talk → levelDone (3.6 s) →
… → sessionDone`.

## 3. Render contract (what render.js reads)
```
w.layout   W, H, ins, portrait, tall, phone, groundY, bubble, hud, pudi {x, y (FEET), h, w}, pudiBox, cymbal {x, y (crate bottom),
           s, w 120·s, h 140·s}, cymbalBox, stage {x0, x1, y}, pads [{x, y (pot RIM centre), shelfW}], cushion {w 1.3·item,
           h 0.62 w + 30}, garland {x0, x1, y (cupcake centres), sag 0, k (shelf scale), board (= y + 26 k: the board top), bottom (= y + 44 k)},
           lanterns [{x, y}], item, n, zig, hitPad, band {x, y, w, h}, lanternBottom (= garland.y + 44 k), leapCeil, topLimit, floor, keep[]
           (render passes layout.garland to `drawGarland`, which reads `garland.k` — default 1 — and scales the cupcakes, the
           board offsets and the trim)
w.drums    per peeker (pad order). Interpolate x, y, cx, cy, up, spin, hop, sq, tilt, dent, skin, cushionPop, pop, alpha.
```
**Draw order** (DESIGN §0.4 / §0.9): sky in the window panes → far → mid → ground → back particles → bell → Pudi → cupcake
shelf + cupcakes → **pots** → notes (dollops) → surprises → hint hand → front particles → fx. The pots pass: iterate `w.drums`
with `state !== 'gone'` **sorted by padY ascending** (a zig-zag's back row first; a row: left → right), for each pot with
`cushionPop > 0`:
1. `DrumArt.drawPot(ctx, padX, padY, cushionW, {part: 'back', kind: potKind, dent: max(0, dent), pop: cushionPop, alpha,
   glow: potGlow, sparkle, shelfW})`
2. the peeker, **unless `front`**: `save(); clip to the rect y < clipY` (`clipY = padY + 0.11·cushionW`, the bottom of the front
   rim; the whole width is fine) → `translate(cx, cy); rotate(spin); translate(x − cx, y − cy); rotate(tilt)` →
   `DrumArt.drawDrum(ctx, thing, size, {face, look, blink, glow, ring, dull, sq, skin, skinPh, dim, pop, count, sing, night: 0})`
   → `restore()`. (`sing` for animals: a render choice, e.g. `ring > 0.5 || face === 'boo'`.)
3. `DrumArt.drawPot(ctx, padX, padY, cushionW, {part: 'front', …same opts})`.
After the pots pass: every peeker with **`front === true`** (it is leaping, fully out of its pot) is drawn again with the same
transform and **no clip**, over all pots.

Per peeker fields (all finite):
| field | meaning |
|---|---|
| `x, y` | ANCHOR = bottom centre of the body: `x = padX`, `y = padY + (1 − up)·hideDepth + 0.16·bh − hop − bob` (`hideDepth = 0.84·bh + 0.11·cushionW + 6`: at up 0 the whole body is under `clipY`; at up 1 the bottom 16 % stays in the pot) |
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
| `dent` | pot squash-wobble 0..1 (pass `max(0, dent)`) — pop 0.5, duck 0.35, leap landing 1 |
| `cushionPop` | pot appear scale 0 → 1.12 overshoot → 1 (enter), 1 → 0 (out) |
| `cushionW, cushionH, shelfW` | pot rim width (1.3·size), rim → brackets depth (0.62·w + 30), shelf board width (≤ 1.2·w; narrower when neighbours are close so shelves never overlap — **pass it to drawPot as `opt.shelfW`**) |
| `clipY` | `padY + 0.11·cushionW` — the peeker clip line |
| `potKind` | 0..3 (bowl, jar, sack, crock), per round, neighbours differ |
| `potGlow` | 0..1: the hint / assist glow moves to the pot while the friend is down (`max(glow, 0.35 while the hint / assist is on) · (1 − smooth(up / 0.6))`: it never pulses below 0.35) |
| `sparkle` | 0..1: a found friend's pot sparkles once it ducked (fades at the round end) |
| `glow, ring, dull, count, dim, pop, alpha` | as inherited (glow = hint / assist / right flash; ring 1 = just tapped (white-gold sparkle ring), 0.6 brush, 0.5 + dull = wrong; count = lit chips of a dots cookie) |
| `front` | true while leaping fully out of the pot → draw over every pot, unclipped |
| `state, done, target` | `'enter'|'stand'|'out'|'gone'`; found; is a target of the round |

Other objects (inherited): `w.lanterns[{x, y, lit (+_plit), color, swing (+_pswing; a small wobble ≤ 0.3 rad), flash}]` →
`drawGarland(ctx, layout.garland, w.lanterns, {t})` (cupcake centres, flat shelf); `w.notes[{x, y, alpha, rot, color}]` →
`drawNote(ctx, x, y, 34, {color, alpha, rot})`; `w.cymbal {tilt (+_ptilt), ring}` → `drawCymbal(ctx, layout.cymbal, {tilt, ring, t})`;
`w.pudi {mood (… 'beat' = peekaboo paws), hop, look, blink}`; `w.lamb` (hedgehog on the counter, `groundY − 8`), `w.bird`
(sparrow; feet on `garland.board` while perched), `w.fireflies` (twinkle stars), `w.hintHand`; `w.card` is always null.

## 4. Layout (DESIGN §0.8) — `computeLayout(W, H, ins, cfg, age, hudKeep, n, kMax)`
- Bubble / HUD / Pudi / bell as before (bell: landscape `pudi.x + 180`, portrait `W − ins.right − 120`, s 1.1).
- **Cupcake shelf** (QA visual P2-3, P2-6): scale `garland.k = clamp(item / 112 × 1.25, 1, 1.6)` (cupcakes ≈ 52 k logical:
  ≥ 40 css on iPhones, 74 css on iPads). `garland.y = max(bubble bottom, every keep box in the top half) + max(46 landscape /
  84 portrait, 26 k + 10)` so the cupcake tops stay ≥ 10 px below the bubble / any hudKeep box (a 3-line bubble in hudKeep
  pushes the shelf down); `sag 0`; `board = y + 26 k`, `bottom = lanternBottom = y + 44 k`. **topLimit** = max(lanternBottom +
  14, bubble bottom + 8): every hit circle top stays below it.
- **Leap ceiling** `leapCeil` = max(ins.top, bottoms of the bubble / HUD / hudKeep boxes in the top half) + 12. A leaping friend
  is drawn over everything (`front`), so it may pass in front of the cupcake shelf, never under the bubble / HUD.
- **Pot geometry** for a peeker of size s: rim `w = 1.3 s`, pot below the pad `0.62 w + 30` (shelf + brackets), peeker above the
  pad ≤ `0.84 bh + 0.17 (0.84 bh + 0.11 w + 6) + 2` (the pop overshoot), hit circle top `padY − 0.32 s − (0.62 s + hitPad)`.
- **Highest pad** = max(hit top ≥ topLimit, peeker top ≥ topLimit, **leap room**: `leapCeil + 0.55 s + 0.34 bh + 0.3 s` so
  even the highest pot gets a somersault of ≥ 0.3 s). **Lowest pad**: brackets ≥ floor (landscape `groundY − 110`, the
  hedgehog trundles below; portrait min(Pudi's head, bell top, ground) − 40); landscape pots over the bell keep their brackets
  ≥ 20 px above the bell top, or the stage starts right of the bell (+ the shelf overhang).
- Tiers (first that fits; QA visual P1-1): zig-zag candidates (portrait, n ≥ 3; rows `potH(u) + max(peeker top, hit top) + 14`
  apart, so the upper row's brackets clear the lower row's popped-up friends) at the zig size, then 8 px smaller each, while
  ≥ the row size + 8 → the same zig-zags with the closer portrait shelf gap (46 instead of 84: a tall 2–3-line bubble) → row at
  the cap → the row 8 px smaller … down to itemMin → itemMin at `spTight 1.38` → the rows with the closer shelf gap →
  squeezed (odd viewports only). Row spacing `clamp((usable − 1.3 u) / (n − 1), spMin 1.45 u, spMax 1.9 u)`;
  heights staggered ± 24 (neighbours ≥ 20 apart) or one line (`tight`, size rounds `flat`).
- **Shelf boards** `shelfW = clamp(sp − 10, 1.02 w, 1.2 w)` (zig-zag: same-row neighbours are 2 sp apart).
- **Leap height** per pot (QA visual P2-2): `leapPeak = min(0.9 size + 30, restCy − 0.55 size − leapCeil)` — the spinning body
  (reserve 0.55 size above its centre) never reaches the bubble / HUD; it may fly in front of the cupcakes.
- **Hit**: circle `(padX, padY − 0.32 size)`, r = 0.62 size + hitPad (14; phones / tall: the diameter ≥ 200 logical, ≥ 100 css
  px on every iPhone) + the pot box (rim top … brackets); nearest hit centre wins.
- Results (item = cookie size, logical px; leap = leapPeak; the real 2-line bubble + HUD in hudKeep): iPad 1180×820 112 (5
  pots at ages 5+: 92), leap 131 (= 0.9 s + 30); iPad 820×1180 112 (5: 92), leap 131; iPhone 393×852 170 for 2, 162 zig-zag
  for 3, **156 zig-zag for 4** (a bubble down to 369: still 156; a 3-line bubble down to 421: 140 zig-zag), 127 zig-zag for 5,
  leaps 144–183; iPhone 852×393 126 (one line), **leap 143** (was 41); 1556×720 142. Every iPhone hit circle ≥ 100 css px.
  Cupcakes: k 1.6 on iPhone portrait (≈ 45 css), 1.41 on iPhone landscape (≈ 40 css), 1.25 on iPads (≈ 74 css).

## 5. Peekaboo motion (all numbers are `PB.CONFIG`)
- **Peek-up** (`_peekUp(c, quick)`): peek phase — `up` eases (out-quad) to `peekUp 0.5` in `peekIn 0.18 s`, face `'peek'`,
  `look = 0.8 sin(2π t / 0.35)` for `peekHold 0.35 s`; then the **pop** (`_pop`): `pk 'rise'`, spring to 1 (`upOmega 16`,
  `upZeta 0.5`: first peak ≈ 1.10 from the peek, ≈ 1.16 quick), stretch `sq → 1 + 0.12·clamp(vup / 6)` while rising, a squash
  kick to ≈ 0.9 at the overshoot turn, pot dent kick 0.5 (pot spring ω 14, ζ 0.3), face `'boo'` 0.6 s → `'idle'`, event
  `peekUp {quick}`. `rise` → `up` after 0.4 s. **Quick** (at an ask, a `peekTap`, the assist, the party): no peek phase.
- **Up**: bob ± 2 px (period 2.4–3.4 s, own phase), look around, blink, the spring holds 1.
- **Duck** (`_duck`): `duckWind 0.07 s` anticipation (up + 0.04, sq 1.08), event `peekDown` at the start of the fall, `up →
  0` in `duckTime 0.2 s` (ease-in u²), pot dent 0.35, then `'hidden'`.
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
  askHold 2.0 s` after the ask (Pudi
  needs ≈ 2.5 s to say the prompt — see §8), hidden ≤ `targetDownMax 1.2 s` incl. its peek phase (it starts peeking
  0.67 s after its duck).
- **peekTap**: a tap on a pot whose friend is down (`up < tapUpMin 0.4`, not found) → quick peek-up + `peekTap {id, x, y}`,
  result `'peek'`; never judged, never a miss, never no-progress; its up time restarts. A found friend's pot → `'brush'`
  (ring brush event: a soft "tok"; it does not come back).
- **Right** (`_right`): ring 1, face `'yay'`, `right` + `stepDone` events at once; a `dots` cookie first lights its chips
  (`count` 0.5 s apart, it stays up); then the **leap**: windup squash 0.85 (`leapWind 0.08 s`) → `leap {id, x, y}` at
  take-off, ballistic hop (gravity 2600) to `leapPeak`, a full somersault `spin 0 → ±2π` (smooth, 10–90 % of the flight, toward
  the screen centre), `front` while out of the pot, the frosting dollop leaves **at the apex** (arc 0.7 s → `lantern`), lands
  (`land {id, x, y, v}`, sq kick 0.2 → ≈ 0.8, pot dent 1), stays 0.45 s, ducks and stays hidden; `sparkle` → 1 in 0.3 s.
  The next ask after `count time + max(askGap 1.0, landing + 0.15)`; the last step waits for the dollop (apex + 0.7 + 0.2).
- **Wrong** (`_wrong`): dull ring, face `'giggle'` 1 s, tilt kick ± 0.2 rad on a loose spring (ω 14, ζ 0.18: 3+ visible shakes,
  1.2 s), jelly 1; 0.7 s later it ducks (when the hidden cap allows it; at every age, the warm-up too) and stays
  hidden ≥ 1.5 s (unless the hidden cap brings it back sooner).
- **Enter** (≈ 1.3–1.8 s): pot i pops at 0.05 + 0.08 i (back-out 0.32 s), friend i peeks at 0.05 + 0.08 (n − 1) + 0.2 + 0.15 i
  (→ pops 0.53 s later: `drumIn` + `peekUp`); the ask at max(1.2, last pop + 0.25). Pudi `'beat'` (peekaboo) 0.6 s at each ask.
- **Party** (inherited song): `songAsk` 0.5 s after `roundDone`; the first press on a pot / the band, or `songWait 6 s` → the
  wave left → right 0.16 s apart: every friend (found ones too) quick-peeks up with a hop of 26 px and face `'boo'`
  (`songNote`), the cupcake above flashes, Pudi `'beat'`; the **bell** (`cymbal {x, y}`, bell tilt kick 0.32, ring 1) 0.25 s
  after the last; Pudi `'cheer'`; `songDone` 0.6 s later → out.
- **Out**: every friend ducks (distractors first, 0.07 s apart); its pot shrinks away 0.3 s later (0.28 s) → `'gone'`; the next
  round after max(0.9 s, the last pot gone).
- Help, idle (12 → 18 → 27 → 30 s), Talk time, the chapter time limit (70 s), short rounds, stars, surprises: unchanged from
  the ice band (hedgehog `lamb` on the counter line, sparrow `bird` on the cupcake board between cupcakes — its hops keep its box
  clear of the bubble / HUD — twinkle stars `fireflies` at night). The hint hand aims at the body centre when the friend is up,
  else at its pot rim; the assist (3 / 6 no-progress presses) also works on a hidden asked friend (it pops up and is found).

## 6. Events
| event | payload | when |
|---|---|---|
| `round` | round, topic, surprise, drums, lanterns, steps, mode, short, key, x, y | the pots start to pop |
| `drumIn` | id, i, x, y (body centre) | a friend's first pop (enter) |
| **`peekUp`** | id, x, y (pot rim centre), quick | every pop up (enter, rhythm, peekTap, ask, party, assist) |
| **`peekDown`** | id, x, y | every duck, at the start of its fall |
| **`peekTap`** | id, x, y | a tap on a pot whose friend is hidden (neutral) |
| **`leap`** | id, x, y (pot rim centre) | a found friend takes off (flour puff + "boing") |
| `land` | id, x, y, v | it lands back in its pot (also after a party hop) |
| `ask` | promptKey, params, mode, step, steps, first, round, nameKind, nameValue, need, x, y | a step opens |
| `ring` | id, thing, note, x, y, strength, judged, swipe, dull?, brush? | every touch on an up friend / a tok |
| `right` | id, thing, note, step, lantern, x, y, count? {n}, all? {i, n} | a found friend |
| `wrong` | id, thing, got, want, streak, misses, x, y | another friend (giggle) |
| `count` | id, i, n, x, y | a dots cookie's chip i lights (after `right`) |
| `lantern` | i, color, note, x, y | the dollop lands, the cupcake gets its frosting |
| `stepDone`, `soft`, `cymbalTap`, `hint`, `assistArmed`, `assist`, `idle`, `pokePudi`, `roundDone`, `songAsk`, `songNote`, `cymbal` (the bell at the party's end), `songDone`, `drumsOut`, `lamb`/`lambTap`, `bird`/`birdTap`, `fireflies`/`fireflyTap`, `talk`, `talkAsk`, `talkResult`, `levelDone`, `sessionDone`, `session`, `level` | as before | as before |
Removed: `splash`, `beatNudge`, beat-mode `count.beat` / `right.beat`. Fields `rip`, `floeTilt` are gone.

## 7. Content (`PB.Content`)
- `PB.ANIMALS = ['cow','duck','cat','pig','frog','sheep','hen','mouse']` (Pudi is the dog). Initials EN C D C P F S H M (7
  distinct), VI bò B, vịt V, mèo M, heo H, ếch – (not in the pool), cừu C, gà G, chuột C (6 distinct).
- **Counting at ages ≤ 4 = find mode with `dots` cookies** (`p.count {n, kind 'dots'}`): warm-up 2 cookies n 1 and 2; later
  **3 cookies (2 asked + 1)** of distinct n in 1–5; half of the rounds {1, 3, 5} (no neighbours at all), the others never put
  neighbours side by side when one of them is ≥ 4 (1 / 2 / 3 chips are seen at a glance; 4 vs 5 must be counted). Age 5:
  1–10, no neighbours. Beat mode / the big drum are never generated (`beatMode()` = false; `validate` rejects a `big` thing).
- Everything else as the ice band (pots per round, colour safety, the tune climbs, one match per step, Talk time, topics).

## 8. Weather (`PB.Weather`) — morning → noon → sunset → night
`setWeather(0..3)` = `morning, noon, sunset, night` (2.5 s crossfade). Sky (through the window panes) top → bottom: morning
`#F8D3DC → #FFF0E0`, noon `#8FD0F4 → #E2F5FD`, sunset `#E39AA8 → #FFE6BE`, night `#1F2550 → #44508A`. `ambient.light` 0.97 / 1 /
0.92 / 0.86 (the kitchen stays lamp-lit), sun morning low-left (0.2 W, 0.34 gy), noon high (0.6, 0.1), sunset low-right (0.82,
0.5), night `sunA 0`, `moonA = starsA = 1`; `fire` (oven / pendant-lamp glow) 0.35 / 0.3 / 0.7 / 1; tint sunset warm 0.04, night
blue 0.06. **`wind` ≈ 0.05** (± 10 %), `gust 0`, `rain 0`, `rainbowA 0`, `cloudGrey 0`, `darkness 0`. `wx.stars[]` (70 × area,
draw at night inside the panes), `wx.clouds[]` (3 / 5 / 3 / 2 shown). Indoor particles: morning `mote` (warm) + `dust` flour
drifting down; noon `mist` steam wisps rising and widening + `mote`; sunset golden `mote` + `sparkle`; night warm `mote` + `star`
twinkles in the top part. Bursts `stars | sparkle | notes | confetti | dust (flour puff) | dots` (+ `splash` → flour puff,
`embers` → golden sparkles). Sprites used: mote, dust, mist, sparkle, star, confetti_a, confetti_b, dot, note. Ambient cap 56,
hard cap 120. `setShore / setSea / setLawn / setWater / fireAt` are kept as no-ops.

## 9. Bot (`PB.Bot`)
Waits 0.8–2.2 s × (1.3 − 0.5 skill) after an ask; when `answer()` is `{drum}` it touches it with p = skill (always with a
hint / the assist), else another UP friend; when it is `{wait}` it looks again 0.1 s later (`stats.waits`); with skill < 1 it
sometimes knocks on a hidden pot instead (p 0.4 (1 − skill) while waiting, 0.25 (1 − skill) otherwise; `stats.peeks`). Taps
(± 0.3 r) or swipes (p 0.25) as before; the party: a band swipe (p 0.8) or the auto wave; Talk right with p = skill.

## 10. Playtest (`hs_playtest.js --n 60 --ages 3,4,5`, 1/30 s frames, 5 viewports, EN / VI, the weather running beside)
`--n 60 --ages 3,4,5 --models typical,slow3,tapper,spammer,swiper,perfect,bot0.8,absent --jobs 8 --tag peek`: 1 212 sessions, exit
0 — **0 failed / NaN / stuck states / pots off screen, 0 rounds > 120 s, 0 hidden-cap faults, 0 weather faults**, wind 0.05.
| model | age | session min (p90) | chapter s mean [p10–p90] | round s | 3★ / 2★ / 1★ % | assist rounds % | rounds with a hint % | wait s / step mean (p90, max) | steps with a wait % | knocks / round |
|---|---|---|---|---|---|---|---|---|---|---|
| typical | 3 | 6.1 (6.4) | 87 [79–96] | 19.7 | 66 / 23 / 11 | 1.3 | 12 | 0 (age 3: nobody ducks) | 0 | 0 |
| typical | 4 | 6.0 (6.4) | **87 [78–96]** | 21.1 | 70 / 24 / 7 | 0.6 | 7 | 0.09 (0.03, 3.1) | 6 | 0.04 |
| typical | 5 | 6.0 (6.2) | 87 [78–95] | 21.8 | 73 / 21 / 6 | 0 | 5 | 0.08 (0.03, 3.1) | 6 | 0.03 |
| slow3 (slow 3-year-old) | 3 / 4 | 6.8 (7.2) / 6.7 (7.2) | 98 / 97 [82–115] | 31 / 34 | 55 / 53 | 7 / 6 | 23 / 22 | 0 / 0.70 (3.0, 7.7) | 0 / 32 | 0 / 0.20 |
| tapper (random) | 3–5 | 6.0–6.3 (≤ 6.7) | 87–91 | 22–31 | 12–20 | 64–84 | 90–92 | ≤ 0.49 | ≤ 32 | 0.3–0.6 |
| spammer (6 presses/s) | 3–5 | 4.5–5.5 (≤ 5.8) | 64–79 | 13–17 | 16–38 | 37–60 | 53–79 | ≤ 0.03 | ≤ 2 | 0.6–1.4 |
| swiper (strums) | 3–5 | 6.0–6.3 (≤ 6.9) | 86–91 | 20–29 | 27–38 | 29–38 | 47–59 | ≤ 0.32 | ≤ 18 | ≤ 0.36 |
| perfect / bot0.8 | 3–5 | 4.5–5.5 / 3.5–4.8 | 63–79 / 50–68 | 10–19 | 100 / 62–75 | 0 | 0–8 | ≤ 0.01 | ≤ 2.4 | ≤ 0.05 |
| absent | 3–5 | idles at 12 → 18 → 27 → 30 → 30 s after the ask, the round waits | | | | | | | | |
Typical age 4 per topic: colours 85 s, shapes 87, count (chocolate chips) 90, animals 87 per chapter. **askHold** (the asked friend
stays up ≥ upTime + askHold after the ask), `--n 30 --ages 4,5`: 0 s → a typical 4 / 5-year-old waited in 17 % / 32 % of the
steps (mean 0.26 / 0.48 s); 2 s → 6 % / 6 % (0.10 / 0.09 s); 3 s → 5 % / 6 % (no further gain) — kept at 2 s. Max leap 183 px
(portrait phones); one-line landscape phones ≈ 41–48 px.

**After the QA fixes** (targetStayAge 4, warmGentle, upTime[3] 6, leap ceiling, garland.k, zig-zag plan; `--n 20 --ages 3,4,5`,
all 13 models, 832 sessions, tag qa2): exit 0, 0 failed / NaN / stuck / off screen / rounds > 120 s / hidden-cap faults.
| model | age | session min (p90) | chapter s | 3★ % | steps with a wait % | rhythm ducks / min | down % of play | reach gone % (asked) |
|---|---|---|---|---|---|---|---|---|
| typical | 3 / 4 / 5 | 6.2 (6.6) / 6.1 (6.4) / 6.1 (6.3) | 89 / 88 / 87 | 68 / 75 / 78 | 0 / 0.3 / 8.4 | 4.3 / 8.7 / – | 17 / 29 / – | 1.3 (0) / 1.0 (0) / – |
| slow3 | 3 / 4 | 7.0 (7.7) / 6.8 (7.1) | 101 / 98 | 78 / 64 | 0 / 0.3 (was 43) | 4.9 / 8.6 | 18 / 30 | 3.1 (0) / 5.6 (0) |
| impatient / hidden / tapper / spammer | 3–5 | 4.5–6.4 (≤ 6.8) | 64–92 | 12–78 | ≤ 17.5 (hidden, age 5) | | | |
Max leap 221 px (tall portrait), 183 on iPhone portrait.

## 11. Deviations from DESIGN §0 (to note)
- **Pop spring ζ 0.5** (DESIGN: ω 16, ζ 0.32 "→ overshoot ≈ 1.1"): ζ 0.32 overshoots to ≈ 1.22 from the peek / 1.35 quick;
  ζ 0.5 gives the asked ≈ 1.10 (quick ≈ 1.16).
- **hideDepth = 0.84·bh + 0.11·cushionW + 6** (DESIGN: + 10): with + 10 a hidden friend's top stuck ≈ 6 px above the clip line.
- **askHold 2 s**: the asked friend stays up ≥ upTime + 2 s after the ask (without it a typical 5-year-old found the target
  ducking just as it reached in 32 % of the steps; with it 6 %).
- **The hidden cap counts hidden + ducking friends** (a peeking friend shows its eyes and counts as visible); when a friend is
  found and the cap shrinks, a hidden friend peeks up at once (this may end a wrong friend's 1.5 s hide early).
- **Wrong duck**: whenever the rhythm runs (every age, the warm-up too) and the hidden cap allows it; the judged-hold
  rule does not apply to it (it is the scripted giggle → duck at 0.7 s).
- **Counting at 4**: "3 cookies" = 2 asked + 1 extra; neighbours only within 1–3 (see §7).
- **Leaps fly in front of the cupcake shelf** (§4): clamped by the bubble / HUD (`leapCeil`), spin reserve 0.55 size (DESIGN:
  "below the cupcake shelf"). iPhone landscape 143, iPads 113–131, portrait phones 144–183 px.
- **Rhythm at age 3 and in the warm-up** (DESIGN: nobody ducks there): only the others duck; the asked friend stays up
  (`targetStayAge 4`, `warmGentle`), `upTime[3] 6.0`.
- **Cupcake shelf scale `garland.k`** (DESIGN: 52 px cupcakes): 1–1.6 with the cookie size.
- **Shelf boards narrower than 1.2 w** when pots are close (`shelfW`, ≥ 1.02 w) so shelves never overlap.
- **Hit circle is fixed** at (padX, padY − 0.32 size) (DESIGN §0.8) — it does not follow the leap / duck; the core for fair
  judging is centred there too.
