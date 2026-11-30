# Sasa's Oasis Dig — Mechanics (`FO.CONFIG`, layout, motion, render contract, events, playtest tuning)

Base: `../polar-bear-snow-dig/docs/MECHANICS.md` (Nuka's Snow Dig, itself built on Bun's Dino Dig). Everything not listed in
**§0** works as there. "mound" in code = a **sand dune**, "shovel" = the **sand whirlwind**, "shelf" = the **flying carpet**
(`w.aurora` keeps its name), `w.bun` = **Sasa** the fennec fox.

## 0. What is new versus Nuka's Snow Dig (2026-11-30)
- **One tap → the whirlwind** (DESIGN §5.2). A tap on a buried dune starts the dig (`dig`); the whirlwind drops in
  (`shovelIn` 0.25 s, from `whirlDrop` 170 px above, spinning up, fading in) and stays on the dune top doing **gusts** by
  itself: one every `autoScoop` **0.34 s**; each gust blasts at `biteAt` 45 % of it (`scoop {i, n}`, `fling`, the dune drops
  a step, ±4 px jiggle, `sandPerScoop` 12 clumps out of BOTH flanks alternately, every other pair with ×`sandUp` 1.35 upward
  speed). Dig → reveal = shovelIn + scoops × autoScoop = **1.27 s at ages 4+ (3 gusts), 0.93 s at age 3 / counting (2)**.
  More taps on the same dune queue fast gusts (`scoopFast` 0.2 s, ≤ `maxQueued` 2): 0.85 s. Rubbing / circling over it
  (the kept rub-stroke code) queues fast gusts too (≤ `rubMaxQueued` 3) — never needed. Phase overshoot is carried across
  gusts, so the timing is exact on the 1/120 s steps.
- **Whirlwind pose** (`w.shovel`): `in` (x = dune x, y = dune top − whirlDrop·(1 − u²), alpha → 1, lean fades), `scoop`
  (tip on the dune top every sub-step, x jitter ±`whirlJitter` 4 px at 1.7 Hz, lean ±`whirlLean` 0.12 rad at 1.1 Hz,
  `sand` 0.4 baseline → 1 on each gust), `out` (rises `whirlRise` 160 px, drifts 30 px, fades over `shovelOut` 0.3 s).
  `spin` = the integrated band phase (+ `_pspin`): spin speed eases to `spinRate` 16 rad/s, + `gustSpin` 8 per gust (+4 per
  queued tap), decays with `spinDecay` 4/s; drawShovel `opt.t = spin / spinRate`. `size` = `whirlK` 1.3 × item.
- **Tap demo** (replaces the rub demo; `rubDemo` never fires): the first find ask of a session → after `tapDemoDelay` 2.0 s
  the ghost hand taps the right dune (the hint cycle) for `tapDemoTime` 3.6 s: `hintHand.demo = true`, `hintHand.rub = false`,
  event **`tapDemo {id, x, y}`**; no glow, no hint cooldown; a dig ends it; once per session; `tapDemo: false` turns it off.
- **Fountain for every right find** (replaces the hat twirl and the prep crouch): `found` → `m.after = 'fountain'`, event
  **`fountain {id, x, y, h}`** (x, y = the jet base = hole centre (m.x, m.y − standY·h0); h = the jet's full height px).
  `m.jet` = easeOut² 0 → 1 over `fountainUp` **0.35 s** (the find stretches ≤ `fountainStretch` 8 %), the find rides on top
  (`thingY = jetY`), then bobs `fountainBob` ±6·sin(2πu) px for `fountainHold` **0.35 s** → it floats to the carpet from the
  jet top (`hop`, `m.hasThing = false`), the jet falls (1 − smoothstep, `fountainDown` **0.4 s**) → event **`oasis {id, x, y}`**,
  `m.oasis` smoothstep 0 → 1 over `oasisTime` **1.2 s**. Jet height = `fountainH` 150 px, clamped so the riding find's top
  (+ bob) stays ≥ `fountainPad` 10 px below the carpet (`World._jetMax(m)`; `fountainMinH` 0 = off: set e.g. 50 to always
  show a jet, accepting a small overlap with the carpet's bottom edge on landscape back rows, where the jet is 15–100 px).
  Found time line: found 0 → hop 0.80 s → oasis 1.20 s → pool full 2.40 s.
- **A found dune keeps `state: 'found'`** (its pool) until the round clears; `hasThing` tells whether the thing is still in it
  (the old state `'empty'` is gone). Tapping it → `already` (no miss). The step is complete once every claimed find has
  landed on the carpet (it does not wait for the pool).
- **Fennec pounce** in the cheer (replaces the belly-slide; `cheerTime` 2.2 s): crouch `pounceCrouch` 0.2 s (mood `cheer`)
  → leap `slideOut` 0.55 s (mood `jump`, ballistic: x = D·u, jumpY = 4A·u(1 − u), A = `pounceApex` 0.55 × h) → dive
  `pounceDive` 0.7 s at D (mood `dive`, jumpY 0) → pop out + hop home `pounceBack` 0.5 s (mood `jump`, apex
  `pounceBackApex` 0.3 × h) → mood `happy` for the rest of the cheer (+0.3 s). D = min(`slideMax` 360, `slideK` 0.4 W,
  W − ins.right − `slidePad` 12 − `pounceHalfW` 0.4 h − bun.x) (288 px on a 720 portrait, 360 in landscape); A is lowered
  so her head stays `pounceTopPad` 10 px below every top keep-out box her move passes under (never needed on the shipped
  layouts: A = 110 / 126 px). Fields `bun.pounce` 0..1, `bun.slide` 1 while away, `slideX` + `_pslideX`, **`jumpY` +
  `_pjumpY`**, `slideDir` ±1. Events `slide {dist, x, y}` at the take-off (kept: main.js says "Pounce!"), **`pounce
  {x, y, dist}`** on landing head-first (sand burst), **`popOut {x, y}`** as she pops out. `slidePuff` removed.
  `world.slideBox()` = the box of the WHOLE move (home → D, up to the apex), **`world.pounceBox()`** = her pose box now; both
  unit-tested inside the safe screen and clear of the bubble on iPhone / iPad portrait + landscape (with and without insets).
- **Things**: `bucket` (colours), `tile` (shapes), `shell` (count, size; nameKind / nameValue `'shell'`), `toy` (camel,
  tortoise, lizard, rabbit, owl, hedgehog, cat, goat), `tablet`. Peek bucket 0.40, tile 0.42 (star 0.58, triangle /
  diamond 0.5), toy 0.48, shell 0.42, tablet 0.72; hit widths bucket 0.9, tile 1.0, toy 0.8, shell 0.9, tablet 0.84.
  `FO.WORDS` initials EN C T L R O H C G (camel + cat share C), VI L R T T C N M D (thằn lằn + thỏ share T): an `initial`
  round holds ≤ 7 toys in either language. The VI letter pool gains **R** (rùa).
- **Bot**: mostly taps (`pRub` **0.2**). Sim child models: typical rubs 10–15 % of its digs, slow3 8 %.
- **Weather**: desert moods (§9): `ambient.aurora` always 0, NEW `ambient.heat`, `ambient.stars`, `wx.shoot` (shooting
  star), `addDrops`, sand ribbons on the autumn breeze, no snowfall, cream sand puffs.

Owner: mechanics engineer. Code: `game/js/{rng,content,world,weather,bot}.js`. Contract: `docs/DESIGN.md` §1, §5.1–5.5.
Tests: `node tests/unit/run.js` (57 tests, ≈ 15 s: layouts on 15 named viewports + 400 fuzzed ones, ≈ 45 000 generated
rounds, whirlwind / fountain / oasis / pounce / tap-demo / rub rules, world flows, real sessions per age × language, full bot
sessions; `node tests/unit/run.js <name part>` runs a subset).
Sims (report-only, `tests/sim/`): `node tests/sim/hs_oasis.js [--n 20] [--ages …] [--models …] [--config '{…}'] [--tag x]`
(whirlwind / fountain / pounce playtest → `tests/sim/out/oasis_<tag>.md`; exit 1 on a stuck round / NaN / unfinished
session), `node tests/sim/hs_playtest.js` and `node tests/sim/hs_kids.js` (pace + the speech model), `node
tests/sim/pounce_cover.js` (how much of the pounce hides behind front dunes), `node tests/sim/content_stats.js [chapters]`;
`hs_browser.js` / `hs_browser_vp.js` drive the real page in Playwright (`?bot=1`). JSON reports are git-ignored.

## 1. Conventions
- Logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise. **Screen space = world space** (no camera).
- `update(dt)` runs fixed sub-steps of `CONFIG.step = 1/120 s` (dt capped at 1 s per call, so `?speed=N` works). At the start of
  every sub-step each moving value is copied into its `_p` twin; render `v = _v + (v − _v)·w.alpha`.
- Determinism: content, the surprise round and its type use the world's seeded `FO.RNG`; cosmetic randomness (sand clumps, the
  first gust side, blinks, idle wiggles, meerkat spot score, dove direction) a second seeded generator. Same seed + the same
  inputs on the same sub-steps → the same events whatever the frame size (unit test "deterministic").
- Every moving thing is a damped spring (`spring(o, k, kv, target, ω, ζ, h)`, semi-implicit Euler), a closed-form ballistic
  path (sand clumps, the pounce) or an eased timeline (whirlwind, fountain, float); `World.kickFor(peak, ω, ζ)` gives the
  initial velocity whose first peak is `peak`.

## 2. Public API (`FO.World`)
`new FO.World({seed, age, lang, width, height, ins, config, hudKeep})`, `setViewport(W, H, ins)` (no-op when nothing changed; set
`world.hudKeep = [{x,y,w,h}…]` then call it again: the back row moves below top DOM boxes), `setAge(a)` / `setLang(l)` (apply at
the next `newSession`), `newSession({lastTopics})`, `levels`, `startLevel(i)`, `update(dt)`, `drainEvents()`, `skipTalk()`,
`resetNudges()` (after a pause), `talkAnswer(choiceId)` → bool, `hint()` → `{mound: id}` | null (manual hint, e.g. a bubble tap),
`prompt()` → `{promptKey, params, mode, step, nameKind, nameValue, need}` in enter / dig, else null.
Fields: `layout, hudKeep, state, phase, level, topic, round, roundsPerLevel, step, stepInfo, cur (the round), stars, levelStars,
roundStars, misses, talk, talkAnswered, alpha, stateTime, phaseTime, tapMoveMin (64), interactive, weather (= level % 4), mounds,
dig, shovel, sand, flying, shelfItems, aurora, eggBits (always []), bun, meerkat, dove, hintHand, treasures`.
`interactive` = state `round`, phase `dig`, the step not finished and **no dig running**.

**Input (one active pointer; extra fingers are dropped upstream):** `pointerDown(x, y)` → `'meerkat'` | `'dove'` (they react on the
press, only when no dune is under the finger) | `'press'` | null; `pointerMove(x, y)` (optional rub strokes); `pointerUp(x, y)` →
`'dig'` | `'busy'` | `'already'` | `'pokeBun'` | `'sand'` | `'shelf'` | `'rub'` (the press rubbed: nothing more) | null. A **tap** =
press + release within `tapTime` 1.0 s and < `tapMovePx` 64 px; it is judged at the **release** point; a slow still press on a
dune also digs. A drag / long press elsewhere digs nothing: `soft` + a 3 px wobble — not a mistake. `cancelDrag()`, `tap(x, y)`.
**Tap rules in the dig phase:** buried dune, no dig running → the whirlwind (`'dig'`); the digging dune again → one more fast gust
queued (max 2, `dig {again: true}`); another dune while digging, or a buried one while the step is finishing → `'busy'` (soft, no
miss); an open / found dune → `'already'` (no miss); Sasa → `'pokeBun'`; the carpet → `'shelf'`; any other point → `'sand'`.
**Rub (optional):** a press binds to the dune under it; a stroke = every `rubStroke` 70 px of path within the hit circle +
`rubPad` 40 px, or an x reversal after ≥ `rubMinSeg` 26 px (strokes ≥ `rubGap` 0.06 s apart) = one tap on that dune
(`rub {id, x, y, dir, result}`); rubbing empty sand → `sandTap {rub: true}` ≤ every 0.25 s, never a no-progress tap.
**Test hooks (logical px):** `moundTap(id)`, `moundHit(id)`, `bunHit()`, `meerkatHit()` / `doveHit()`, `answer()`, `moundById(id)`,
`rubPath(id)`, `slideBox()` (the whole pounce), `pounceBox()` (Sasa's pose now), `_jetMax(m)`. Static: `World.logicalSize`,
`World.computeLayout`, `World.placeMounds`, `World.kickFor`, `World.hopPath` (kept, unused).

### States and phases
`menu → intro (2.5 s) → round [enter → dig] → roundDone [cheer 2.2 s (pounce) → clear ≥ 0.7 s] → … → talk → levelDone (1.8 s) → … →
sessionDone`. Talk time after round 4, or after round ≥ 3 once the chapter passed 75 s. Talk re-asks every 12 s (`talkAsk {n}`),
the answer glows from the 2nd re-ask, re-asks stop after 3; 12 s later Sasa answers herself (`talkResult {auto: true}`, no star).
An absent child never finishes a round (no fail state, no auto-play): idle nudges come at 12 → 18 → 27 → 30 → 30 s.

## 3. Render contract (what render.js reads; everything else is internal)
```
w.layout   as the base: W, H, ins, portrait, tall, groundY, bubble, hud, shelf (= the FLYING CARPET box) {x, y, w, h,
           slots[8|12]{x, y (item bottom centre)}, size 64|84, spacing, fromRight}, bun (= Sasa) {x, y (FEET), h, w}, field,
           rows[], item, moundW, moundH, spacing, rowGap, jitterY, hitR, capacity, limit, phone, doveY, keep[], safe
w.mounds[] (sand dunes) { id, x, y (bottom centre), w, h0, row, thing, size, state 'buried'|'digging'|'open'|'found',
           hasThing (draw the thing only while true), dig 0..1, rise 0..~1.2, peek, thingY, clipY, tsx, tsy, twob, trot, glow,
           wob, pop, dim, sparkle, jet 0..1, jetY (screen y of the jet top), oasis 0..1, after ('fountain'|'down'|'oasis'|'done'
           while found), + _pdig _prise _pthingY _pclipY _ptsx _ptsy _ptwob _ptrot _pwob _ppop _pjet _pjetY _poasis }
           Back rows first (sort by y). Per dune, translate(x + wob, y), scale(pop):
             dig > 0.3 → DigArt.drawHoleBack(ctx, m, {night})
             hasThing → clip y < clipY; translate(x + twob, thingY) rotate(trot) scale(tsx, tsy): DigArt.drawThing(…)
             DigArt.drawMound(ctx, m, {glow, wob: 0, night, sparkle, oasis: m.oasis})
           fountains (after the dunes, before the risen things): jet > 0 → base = (x + wob, y − CONFIG.standY·h0),
             DigArt.drawFountain(ctx, base.y − jetY, t, {night}) at base
           rise > 0.6 && hasThing → the thing again UNCLIPPED on top (it rides the jet)
w.shovel   (the WHIRLWIND) { x, y (its BOTTOM TIP on the dune top), angle (lean), spin (+ _pspin), sand 0..1, alpha,
           state 'off'|'in'|'scoop'|'out', size (px tall), _px, _py, _pangle } → DigArt.drawShovel(ctx, angle, size,
           {t: spin / CONFIG.spinRate, sand, alpha}) at (x, y); skip when 'off'
w.sand[]   (sand clumps) { x, y, r, rot, alpha, landed, _px, _py, _prot } (≤ 80) → DigArt.drawSandBit — in FRONT of the dunes
w.flying[] { thing, x, y (bottom centre), rot, s, sx, sy, trail [{x, y}] (≤ 10 CENTRE points), _px, _py, _prot, _ps }
w.shelfItems[] { thing, slot, x, y, s, sx, sy, bounce, leave, alpha, _px, _py } → after DigArt.drawShelf (the carpet)
w.aurora   { n (finds on the carpet), glow 0..1, ripple 0..1 (round-end carpet wave) }
w.hintHand null | { x, y, x0, y0, t, press 0..1, alpha, id, demo (the tap demo), rub: false } → DigArt.drawGhostHand(ctx, size, press, {})
w.bun      (Sasa) { x, y (feet), h, mood idle|talk|happy|cheer|think|oops|wave|point|dig|jump|dive, moodT, blink, look −1..1,
           hop (+ _phop), pounce 0..1, slide 0|1 (away from home), slideX (+ _pslideX), jumpY (+ _pjumpY), slideDir ±1 }
           → sprite sasa_<mood> (jump → sasa_jump.svg, dive → sasa_dive.svg), feet point at (x + slideX, y − jumpY − hop·18);
           while slide = 1 draw Sasa AFTER the front-row dunes (the dive spot is among them on iPhone portrait)
w.meerkat  null | { x, y (burrow), h, up, spin, sx, sy, state, _pup, _pspin } → as the base (clipped to y < meerkat.y + 2)
w.dove     null | { x, y, dir, flap, rot, loop, size, state, _px, _py, _prot }
w.talk     { topic, promptKey, params, show: icon | null, choices [{id, thing: icon, value}], answer, answerId, glowAnswer }
           icon = DigArt.drawIcon kinds: bucket {color} · blob {color} · tile {shape, color} · toy {animal} · shell {} ·
           number {n} · letter {text} · dots {n} · size {size, of: 'shell'|'bucket', color?}
```

## 4. Layout (DESIGN §2) — `computeLayout(W, H, ins, cfg, age, hudKeep)`
**QA round 1 changes (2026-11-08):**
- **Measured HUD → bubble → shelf (visual P1-1).** `hudKeep` = the boxes main.js measures: `[HUD, bubble]`; the HUD box is the one in
  the right half. Portrait: `bubble.y = max(ins.top + 110, HUD bottom + 8)`. Landscape: the bubble gets narrower beside the HUD
  when ≥ `bubbleMinW` 220 logical px are left, else it moves below it. Shelf: portrait `bubble.y + 124 + shelfGapPort` **52** on tall
  screens (H/W > 1.6: the tail 21 px + a 2-line Vietnamese bubble up to 150 px + 3) and `shelfGapPad` **24** on iPads; landscape
  `max(ins.top + 152, bubble bottom + 12)`. **main.js should now place the DOM bubble exactly at `layout.bubble`** (its own push is
  then never needed). Checked: iPhone 15 (720×1561, HUD keep bottom 214 → bubble 222, shelf items from 396 ≥ 222 + 171) and SE
  (720×1280, 173 → 181) keep capacity ≥ 8 at every age.
- **Phone tier (visual P2-1 / P2-2).** `phone` = long / short side > `phoneRatio` 1.9 (iPhones; not SE 1.78, not iPads). Phone
  portrait items × `phoneItemPort` **1.35** (151 px at ages ≤ 4), phone landscape × `phoneItemLand` **1.2** (134); the shelf shows
  `shelfItemPhone` 84 px finds on a `shelfHPhone` 112 px shelf, `shelfSlotsPhonePort` **8** slots in portrait (12 in landscape;
  spacing = min(max(76, size + 12), (w − size) / (n − 1)) → 84 on a 720-wide portrait). Each step falls back to the DESIGN sizes when
  the field would hold fewer than `minCapacity` 8 mounds. `layout.phone`; the shelf's slot count = `layout.shelf.slots.length`
  (8 or 12; when full the oldest rises out of the carpet and fades; a rotation to 8 slots drops the oldest and closes the gaps).
- **Rows spread (visual P2-1):** `placeMounds` spreads the USED rows upward over the free height: gap =
  clamp((front y − limit) / used, rowGap, `rowSpreadY` 1.7 × rowGap); the front row stays on the ground. `field.y0` is now
  min(back row, limit). Row gap = max(170, spacing + 2·`jitterYMin` 3 + 1) and the vertical jitter shrinks to fit it
  (`layout.jitterY`, ±3.8 px at item 112 — this keeps the 720×960 iPad portrait at 3 rows / 8 mounds with the bigger shelf gap).
- **Landscape shelf fills from the RIGHT end** (`shelf.fromRight`; slot 0 is the rightmost), away from the bubble (visual P2-3).

- groundY = H − ins.bottom − (portrait 26 : 14). Bubble / HUD as DESIGN. Shelf: x = ins.left + 24, w = W − insets − 48, h = 92,
  landscape y = ins.top + 152, portrait y = bubble bottom + 14; 12 slots centred, spacing = min(76, (w − 64) / 11) (the end items
  stay on the plank; 56 px on a 720-wide portrait), slot y = plank top = shelf.y + 62.
- Sasa (`layout.bun`): landscape (ins.left + 118, groundY − 4), h 230; portrait (ins.left + 104, groundY − 4), h 200; w = 0.62 h; tap box + 10 px.
- item = 112 (ages ≤ 4) / 104 (5) / 96 (6+), × 1.15 when tall. Mound w = 1.55 item, h0 = 0.62 item; spacing = 1.45 item.
- Rows (front first): y = groundY − 18 − k·gap, gap = max(170, spacing + 2·jitterY + 1) (= 204 for tall phones, so neighbours in
  two rows also stay ≥ 1.45 item apart); landscape ≤ 2 rows, portrait ≤ 4; a back row only while y ≥ shelf bottom + item + 40 and its
  hit circles clear every top keep-out box. Row x: landscape ins.left + 250 … W − ins.right − 30; portrait front row from
  ins.left + 220, back rows from ins.left + 30 — **but any row whose mounds or hit circles reach Sasa's height band starts right of
  him** (portrait back rows would otherwise sit on her ears). The whole mound (± w/2) stays inside x0…x1.
- Capacity (mounds that fit): ≥ 8 on every iPhone / iPad viewport at every age (unit test; e.g. 960×720 iPad: 4 + 4,
  720×960: 2 + 3 + 3, iPhone portrait: 2 + 2 + 3 + 3, iPhone landscape: 6 + 6). `FO.Content.MAX_MOUNDS = 8`. Viewports in the odd
  1.45–1.77 portrait band (no Apple device) hold 6–7; `placeMounds` then squeezes the spacing (never below 0.6 item).
- `placeMounds(L, n, cfg, seed)`: the fewest rows that hold n, shares in proportion to row capacity, spread evenly (gap ≤ 2.1 ×
  spacing, the group centred), back rows offset ¼ gap, jitter ±14 px x (limited so two centres never get closer than the spacing)
  and ±8 px y; deterministic per round seed; re-run on every resize with the same seed.
- Hit test: circle (x, y − 0.45 item), r = 0.6 item + 14 (81 px at item 112), OR the visible box of the thing (± thingW·size/2 + 8,
  from the thing top − 8 to the mound bottom); the nearest centre wins. A mound under the finger always wins over the meerkat / dove.
- doveY = max(shelf bottom + 56, midway between the shelf bottom and the back row's hit top).

## 5. Motion (all numbers are `FO.CONFIG`)
| what | how | numbers |
|---|---|---|
| dunes appear (enter) | `pop` easeOutBack 0 → 1 (overshoot ≈ 10 %), staggered; the clue rises to its peek (`peekIn` smooth, 0.12 s late); a sand `puff` event each | popDelay 0.1, popStagger 0.12, popTime 0.35; enter = max(1.0, last pop + 0.2) s |
| peek | visible fraction at dig 0: bucket 0.40, tile 0.42 (star 0.58, triangle / diamond 0.5), toy 0.48, shell 0.42, tablet 0.72 (ages ≥ 5 × 0.85); + 0.15 × dig while digging | thingY = pileTop + size·(1 − peek·peekIn − 0.15·dig), pileTop = y − h0·(1 − dig), clipY = pileTop + 4 |
| idle wiggle | every 2.2–4.5 s one buried thing gets a tilt kick (spring) — "I'm here!" | wiggleKick 0.1 rad, ω 20, ζ 0.15 |
| whirlwind in | drops from whirlDrop above onto the dune top (y accelerates: 1 − u²), alpha in over 60 %, spin speed → spinRate | shovelIn 0.25, whirlDrop 170 |
| gusts | one per autoScoop (0.34 s) by itself; at biteAt 45 % of a gust: `scoop` event, dig target += 1/n, dune jiggle kick 4 px (alternating sides), sand 1, spin + gustSpin; queued (tap along / rub) gusts are scoopFast 0.2 s; the tip stays on the dune top, lean ±0.12 rad (1.1 Hz), x ±4 px (1.7 Hz) | ages 4+ 3 gusts, age 3 + counting 2 |
| dig ease | `dig` follows its target exponentially (13 /s) | digRate 13 |
| sand clumps | 12 per gust from the whirlwind's flanks (± 0.22 w), alternating sides, half with × 1.35 upward speed; vx 120–340, vy −300…−520; 28 % towards the camera (land 12–48 px lower, slower); gravity 1400 px/s²; one bounce (restitution 0.25) when hitting the ground faster than 260 px/s; fade 0.7 s after landing; `sandLand` events (≥ 0.07 s apart) | ≤ 80 clumps (playtest max 57) |
| dig time | tap only: reveal 1.27 s (3 gusts) / 0.93 s (2); tapping along 0.85 / 0.65 s; judged + riseTime 0.45 s | |
| whirlwind out | rises 160 px (u²), dunes 30 px, lean → 0, fades (smoothstep) over 0.3 s, still spinning (slowing) | shovelOut 0.3, whirlRise 160 |
| reveal | `rise` spring 0 → 1 (ω 16, ζ 0.5: peak 1.16 at ≈ 0.22 s); stretch while shooting up, squash kick at the top (0.12, ω 22, ζ 0.35); judged at 0.45 s | thing stands at y − 0.12 h0 |
| wrong | horizontal wiggle spring (peak 8 px, ω 18, ζ 0.12), stays open; after 1 s `dim` → 1.0; after 0.9 s it sinks back to rise 0.55; no fountain | |
| fountain | jet easeOut² 0 → 1 (0.35 s, find stretch ≤ 8 %) → hold 0.35 s, bob 6·sin(2πu) px → float from the jet top → jet falls (1 − smoothstep, 0.4 s); jet px = min(150, base − size − 6 − carpet bottom − 10) | fountainUp 0.35, fountainHold 0.35, fountainDown 0.4, fountainH 150, fountainBob 6, fountainPad 10, fountainMinH 0 |
| oasis | `oasis` smoothstep 0 → 1 after the jet is down; the dune stays `found` until the clear sinks it | oasisTime 1.2 |
| float to the carpet | ease-in-out (cubic) x / y to the slot, sway 18·sin(2πu) px, size → slot size, tilt 0.12·sin(2πu), trail of 10 centre points (every 0.03 s); landing: a settle spring (ω 14, ζ 0.32, 7 px up) | floatTime 0.8 |
| flying carpet | items ease to their slot (10 /s); cheer: a bounce wave (0.42 s each, 0.07 s stagger, 22 px) + `aurora.ripple`; a tap bounces the nearest item; full → the oldest rises and fades | |
| clear | dunes and things sink (pop, rise, peekIn → 0, 0.4 s, a `puff` per dune); chapter end: every find rises 120 px off the carpet and fades, staggered 0.06 s | clearTime 0.7, leaveTime 0.8, leaveRise 120 |
| pounce (cheer) | crouch 0.2 → leap 0.55 (x linear, y = 4A·u(1 − u), A = 0.55 h) → dive 0.7 at D → hop home 0.5 (apex 0.3 h) → happy; D = min(360, 0.4 W, screen edge − 0.4 h − 12) | pounceCrouch 0.2, slideOut 0.55, pounceDive 0.7, pounceBack 0.5, cheerTime 2.2 |
| meerkat | pops out of its burrow on a free sand spot (≥ 1.25 item from every hit centre, clear of Sasa and keep-outs; else the dove comes) 3–8 s after the first ask; `up` spring (ω 14, ζ 0.42), stays 4 s; tap → happy twirl (one turn, easeOut 0.6 s) + squash, then ducks; untapped → a 2nd appearance 4 s later | meerkatR 62 |
| dove | glides across the sky band at 170 px/s, bob 14 px at 0.5 Hz, flap 2.6 Hz; tap → a full vertical loop (radius 70, 1.0 s) then flies off at 380 px/s rising 50 px; untapped → a 2nd pass 5 s later | doveR 70 |
| Sasa | mood timers; blink every 2.2–5 s; looks at the hint hand / the flying thing / the whirlwind / the surprise; `hop` sin over 0.42 s on every find and right Talk answer (not in the cheer: the pounce) | |

## 6. Rounds, help, stars
- Steps: `ask` → digs → `found` (count / findAll: `count {i, n}`) → when every claimed thing is on the shelf `stepDone` → 0.6 s →
  next `ask` (main prefixes "Now…") or `roundDone` (cheer). A find step whose mound was dug open by an earlier wrong dig is
  re-targeted at ask time (`Content.retarget`: a still-buried mound that is asked uniquely); with nothing left the round ends.
- Count: every dune holds a shell (no wrong dig possible), the step ends at N, the spares stay buried. findAll (odd / even): a dig of
  the other parity is a mistake.
- Hit box of a peeking thing: from `thingTopPad` **80** px above its tip, clamped 4 px below the carpet (children tap what they see, a bit high).
- **Early taps (functional P3-2):** a mound tap during `enter` is kept and replayed through `tap()` right after the first `ask`
  (if the mound is still buried) → `soft {kind: 'early', id, held: true}` at the tap + a small wobble; any other early tap →
  `soft {kind: 'early', id: null, held: false}`.
- Help: taps without progress in a step = wrong digs + empty sand TAPS (busy / already / shelf / Sasa / soft / rubbing empty sand are not). The 2nd → hint
  (`hint {id, x, y}`: the mound glows 3 s, the ghost hand taps its hit centre; cooldown 6 s; no new hint while one glows). The 6th
  (ages ≤ 4; `assistAfter` **6 → 4**, playtest P2-2) / 5th (5+) → **assist**: the next tap on any mound **or on the sand of the dig site** digs the right mound
  (`assist {id}`). A right find resets the counter. Idle (no dig, no press) 12 s → `idle {n}`, ×1.5 up to 30 s; the 2nd idle also
  hints. Misses (wrong digs only) give 3 / 2 / 1 stars for 0 / 1 / ≥ 2; +1 for a right Talk answer.
- Surprises: one round per chapter (round 1 or 2, never the warm-up), type `meerkat` / `dove` rotating per chapter.
- Chapter time: a round that starts after `shortBudget[round]` = 30 / 48 / 62 s into the chapter is "short" (ages ≤ 4: 1 step);
  Talk time after round 3 once the chapter passed 75 s.

## 7. Events (every positional event carries x, y in logical px)
| event | fields | when |
|---|---|---|
| `session` | levels | newSession |
| `level` | level, topic, weather | a chapter starts (main: weather.setWeather, chapter banner) |
| `round` | round, topic, surprise, steps, mode, mounds, short, key | a round starts |
| `puff` | id, x, y, sink? | a dune pops up (enter) / sinks (clear) — weather.addDust |
| `ask` | promptKey, params, mode, step, steps, first, round, nameKind, nameValue, need, x, y (Sasa's mouth) | a step asks |
| **`tapDemo`** | id, x, y | NEW: the ghost hand shows a tap on the right dune (main: the tap line `rub[]`, priority) |
| `dig` | id, again, assist, rub, queued, added?, x, y | the whirlwind is called (again: another tap / rub stroke on the digging dune) |
| `rub` | id, x, y, dir ±1, result ('dig' \| 'early') | a rub stroke on a dune (optional gesture) |
| `scoop` | id, i, n, x, y (the dune top) | a gust blows a step of sand off (audio "whoosh", pitch steps with i) |
| `fling` | id, side, x, y | the gust's sand spray (both sides; side = the main side) — weather.addSand |
| `sandLand` | x, y | a clump lands (≥ 0.07 s apart) — weather.addDust(x, y, 2) |
| `reveal` | id, thing, x, y | the last gust is done, the thing rises ("pop") |
| `found` | id, thing, step, mode, count? {i, n}, last?, x, y | judged right |
| **`fountain`** | id, x, y (jet base), h (jet height px) | NEW: the water spring shoots up under the find ("fsssh", addDrops) |
| `hop` | id, float: true, slot, x, y (the jet top), toX, toY, T | the find floats to the carpet ("shimmer") |
| **`oasis`** | id, x, y | NEW: the jet is down, the pool starts to grow ("bloop", sparkle) |
| `shelved` | id, slot, thing, n, x, y | it settles on the carpet ("chime") |
| `wrong` | id, kind 'thing', thing, got {…}, want {…}, streak, misses, x, y | judged wrong |
| `already` | id, thing, x, y | an open / found dune tapped |
| `busy` | id, x, y | another dune tapped while digging (soft, nothing said) |
| `sandTap` | x, y, rub? | empty sand (sand puff) |
| `shelfTap` | x, y, hit | the carpet tapped |
| `soft` | kind 'drag'\|'hold'\|'early', id, held?, x, y | a press that was not a tap / a tap while the dunes pop up |
| `pokeBun` | promptKey, params, mode, step, x, y | Sasa tapped (main repeats the prompt) |
| `hint` | id, x, y, want, idle? | hint |
| `assist` | id, x, y, fromX, fromY | the whirlwind digs the right dune for the child |
| `idle` | n, promptKey, params, mode, step | idle nudge |
| `stepDone` | step, steps, last | a step's finds are all on the carpet |
| `roundDone` | round, stars, misses, x, y | cheer starts |
| `clear` | chapterEnd | the clear phase starts |
| `shelfLeave` | n | chapter end: the finds rise off the carpet and fade |
| `slide` | dist, x, y | the pounce take-off (kept name: main says "Pounce!") |
| **`pounce`** | x, y (the dive spot on the ground), dist | NEW: Sasa lands head-first in the sand (sand burst: addSand + addDust) |
| **`popOut`** | x, y | NEW: she pops out of the sand (a puff, "boing") |
| `meerkat` / `meerkatTap` | x, y | the meerkat pops up / is tapped |
| `dove` / `doveTap` | x, y, dir | the dove enters / is tapped |
| `talk` / `talkAsk` / `talkResult` | talk · n, glowAnswer · correct, choiceId, answerId, auto | Talk time |
| `levelDone` / `sessionDone` | level, stars · stars, treasures [{thing, level, round}] | |
Removed: `twirl`, `rubDemo`, `slidePuff`.

## 8. Content (`FO.Content`, DESIGN §5.1)
- Dunes: warm-up 2 (ages ≤ 4) / 3 (5+), 1 step; later age 3: 2–3, age 4: 3–4, age 5: 4–5, ages 6+: 4–6; level 0 (the first chapter)
  at ages ≤ 4: ≤ 3 dunes, 1 step. Steps 1–2 at ages 3–4 (p(2 steps) = 0.35 / 0.5, only with ≥ 3 dunes), 2 from age 5; always at
  least one more dune than steps. `scoops` (gusts) 2 at age 3 and in counting rounds, else 3. The same set (order-free key;
  count: + N) never twice in a row; count N never repeats in a row; the first ask is never the answer asked last (prevAns).
- colors: buckets, all colours different; below age 5 clash-free sets only (no blue+purple, red+green, yellow+orange,
  green+orange, red+orange, no pink) → at most 3 buckets below age 5; in the night chapter (level % 4 = 3) at any age also never
  red+pink, blue+purple, red+orange. The same rule for tiles and Talk choices.
- shapes ≤ 4: one colour, different tile shapes (age 3: circle, square, triangle, star, heart; 4: all 8), never square+rect,
  circle+oval, square+diamond. shapes5: a 2 × 2 grid of 2 shapes × 2 colours (+ one extra tile for 5 dunes). size: 2 dunes,
  two shells or two buckets (one colour), big ×1.25 and small ×0.72. animals: different plush toys (camel, tortoise, lizard,
  rabbit, owl, hedgehog, cat, goat). count: shells, N: round 0 1–2, round 1 2–3, later 3–5 (≤ 4) / 4–7 (5) / 5–7 (6–7); level 0 at
  ages ≤ 4 later rounds 2–3 with 1 spare; else dunes = min(8, N + 2). letters (age 5: 3 / 4 sandstone tablets), lower (no i / l,
  never b+d, p+q, b+p, d+q, m+w, n+u), initial (toys with distinct initials in that language: EN camel / cat never together, VI
  thằn lằn / thỏ never together), add / sub (number tablets near the answer), oddeven (findAll, 2–3 right, ≥ 1 other).
- `validate(round)` re-checks all of it (exactly one match per find ask via `matches`); `makeRound` retries up to 80 times and
  throws if it cannot. `content_stats.js`: 0 invalid rounds. Unit test "real sessions": every round of full sessions at ages 3–7
  in EN and VI is completable by digging its targets, and no two consecutive rounds are identical.

## 9. Weather (`FO.Weather`, DESIGN §5.3)
`setWeather(i, {instant})` (0 spring, 1 summer, 2 autumn, 3 winter = a starry desert night; 2.5 s smoothstep crossfade of every
ambient number + colour), `resize(W, H, groundY)`, `update(dt)` (1/60 steps), `setParty(on)`, `addSand(x, y, n)` (golden clumps),
`addDust(x, y, n)` (cream sand puffs `#F3E3BF / #EAD7AA / #FBF1DA`), **`addDrops(x, y, n)`** (turquoise `drop` sprites thrown up
180–420 px/s, gravity 1100, gone in 0.6–1.0 s or on landing 10–40 px below), `burst(x, y, {kind: …|'drops', n, color})`.
`ambient = { skyTop, skyMid, skyBottom, tint, light, night, sunX, sunY, sunA, moonX, moonY, moonA, mist, glow, aurora (always 0),
heat, stars, mood, moodIndex, env, envFrom, envMix, party }` — skies (DESIGN §3): spring #BFE6F2 → #F3F1DE, summer #8FD0F0 →
#F7E9C4, autumn #C9AFC9 / #F2C48F → #F8E3C4, winter #1C2450 → #3A4A7A. `heat` (heat shimmer near the horizon): 0 / 1 / 0.25 / 0;
`stars` (starry sky): 0 / 0 / 0 / 1; clouds 3 / 1 / 3 / 1. Particles: spring desert-flower `petal`s on the breeze + light
`mote`s; summer heat motes (`fluff`, floating and bobbing) + a rare sand grain (`snow` sprite = golden grains, kind `grain`, 2);
autumn **sand ribbons** (`snow` sprite, kind `ribbon`, 16: three wavy bands at 0.6 / 0.72 / 0.84 × groundY streaming right at
150–240 px/s) + tumbling palm bits (`leaf_a` / `leaf_b`, 6); winter 26 twinkling `star`s in the sky band, no snowfall, and
**`wx.shoot`** — a shooting star every 6–14 s while `stars` ≥ 0.8 ({x, y, vx, vy, len 90–150, life 0.7–1.1 s, age, alpha}:
520–760 px/s, 14–29° down, in the upper sky band; alpha = sin(πu) × stars). Cap 120 (ambient ≤ 56 × area scale). Sprites:
snow, sand, dust, petal, fluff, leaf_a, leaf_b, sparkle, star, mote, confetti_a, confetti_b, dot, feather, **drop**. No DOM.

## 10. Bot (`FO.Bot`, DESIGN §5.4)
`new FO.Bot(world, {skill, seed, pRub = 0.2})`, `step(dt)` before `world.update(dt)`, optional `onEvent(e)`, `stats` (+ `rubs`),
`finger`, `rubOn(id)`. Only through `pointerDown / pointerMove / pointerUp`: after 1.0–2.4 s × (1.3 − 0.5·skill) it digs the right
dune with p = skill (always when the hint glows), else another buried dune — mostly a TAP, with p = pRub a rub (3–6 swings
±50 px over 0.4–0.9 s); while its dig runs it re-taps the same dune (p = 0.5 every 0.25 s: more gusts); Talk right with
p = skill (always when glowing); taps the meerkat / dove once with p = 0.6.

## 11. Playtest — Sasa's Oasis Dig (`hs_oasis.js --n 15 --tag fo1`, 525 sessions, 1/30 s frames, 5 viewports, EN / VI; 2026-11-30)
0 unfinished sessions, 0 NaN, 0 stuck rounds (> 120 s), 0 frames with the whirlwind off its dune, 0 frames with a riding find in
the carpet, 0 frames with Sasa's pounce pose off screen or over the bubble; exactly 1.00 fountain and 1.00 oasis per right find,
1.00 pounce per round. Max sand clumps 57 (≤ 80). Pounce D 288 px (portrait) / 360 px (landscape), apex 110 / 126 px.
Jets: mean 139–150 px; 5–16 % are clamped under the carpet (landscape back rows: iPhone landscape 15 px, iPad landscape
69–94 px, iPad portrait back row 29–54 px) — `fountainMinH` can force a visible minimum (§0).

| model | age | session min (p90) | chapter s mean [p10–p90] | round s (p90, max) | tap alone → reveal s (p90) | rubbing → reveal s |
|---|---|---|---|---|---|---|
| typical | 3 | 4.7 (5.0) | 68.0 [60.2–80.3] | 11.9 (17.6, 30.1) | 0.90 (0.90) | 0.73 |
| typical | 4 | 5.2 (5.5) | 75.5 [58.6–89.9] | 13.8 (21.6, 35.8) | 1.06 (1.27) | 0.77 |
| typical | 5 | 6.0 (6.1) | 87.7 [81.6–94.3] | 16.7 (22.6, 31.0) | 1.05 (1.27) | 0.78 |
| typical | 6 | 5.9 (6.1) | 86.1 [80.2–91.9] | 16.4 (22.5, 28.8) | 1.05 (1.27) | 0.81 |
| typical | 7 | 5.6 (5.9) | 82.6 [74.6–91.8] | 15.5 (20.3, 28.5) | 1.27 (1.27) | 0.87 |
| taponly | 3 / 4 / 5 / 6 / 7 | 4.6 / 5.2 / 6.1 / 5.9 / 5.5 | 67.7 / 76.3 / 89.1 / 87.2 / 81.4 | 11.8 / 13.9 / 17.1 / 16.6 / 15.2 | 0.90 / 1.06 / 1.06 / 1.06 / 1.27 | |
| rubber | 3 / 4 / 5 / 6 / 7 | 4.6 / 5.1 / 5.8 / 5.7 / 5.4 | 66.6 / 74.3 / 84.6 / 84.1 / 79.4 | 11.5 / 13.5 / 16.0 / 15.9 / 14.6 | | 0.69–0.84 |
| slow 3-year-old | 3 / 4 | 5.9 (6.1) / 6.5 (7.0) | 86.3 [74.2–98.6] / 95.2 [81.8–108.3] | 16.7 / 21.1 (max 62.4) | 0.90 / 1.13 | |
| slow3 profile at ages 5–7 | 5–7 | 7.2–7.5 (7.8–8.4) | 106.2–111.4 | 28.0–29.7 (max 87.6) | | |
| tapper | 3 / 4 / 7 | 5.7 / 6.1 / 7.0 | 83.2 / 89.4 / 103.0 | 15.9 / 18.9 / 27.9 | | |
| spammer | 3 / 4 / 7 | 3.8 / 4.3 / 5.7 | 54.9 / 63.0 / 83.3 | 8.6 / 10.6 / 15.6 | | |
| bot 0.8 | 3–7 | 3.1–4.6 | 45.3–67.7 | 6.9–12.4 | | |

The one-tap whirlwind is FASTER than the snow game's tap (1.27 s vs 2.21 s to the reveal at 3 scoops) and only a little slower
than rubbing there (0.82 s); the fountain (0.8 s) replaces the hat twirl / prep crouch (0.5 / 0.32 s), and the 2.2 s pounce
takes the slide's time slot, so a toddler chapter is 68 / 76 s (age 3 / 4; snow game 67 / 74 s) — inside the 60–100 s target.
Tap-only and rub-only children are within 2 s of each other per chapter: rubbing is a bonus, never needed.
`pounce_cover.js --n 4 --ages 4`: during the leap ≤ 6 % of Sasa is behind front dunes; at the dive spot on iPhone portrait 38 %
of her hind half is hidden (41 % of dive frames > half hidden: the dive lands among front-row dunes) → render draws her after
the front row while `bun.slide` = 1 (§3). Other viewports: 14–19 %.

## 12. Deviations from DESIGN (agreed / to note)
- From the base (unchanged): phone tier, measured-HUD bubble, shelf gaps 52 / 24, right-filled landscape carpet, spread rows,
  red+orange and night pairs, wrong dim 1.0 + sink 0.55, early taps, 2-gust counting, ≤ 8 dunes (DESIGN says ≤ 10), portrait
  back rows start right of Sasa, carpet slot spacing, a tap judged at the release point, assist from a sand tap.
- `autoScoop` 0.34 / `shovelIn` 0.25 (DESIGN "≈ 0.32 / ≈ 0.22"): with the contract numbers a dune opened in 1.18 s; these give
  the asked-for ≈ 1.3 s (1.27 s) with the same feel.
- The first gust after `in` is fast when taps are already queued but does not use one up (base QA: tapping along digs faster).
- `fountain` carries `h` (the jet height) in addition to DESIGN's {id, x, y}; the jet base is (m.x, m.y − standY·h0).
- The jet clamp keeps the riding find's top + its 6 px bob ≥ 10 px under the carpet; `fountainMinH` (0) lets the lead relax it.
- The old state `'empty'` is gone: a found dune stays `'found'` (DESIGN) and `m.hasThing` says whether to draw the thing.
- Pounce apex is lowered under top keep-out boxes if needed (never on the shipped layouts); `slide` (take-off) is still emitted
  next to the new `pounce` / `popOut` so main.js keeps its "Pounce!" line.
- Talk `size` icon: `{kind: 'size', size, of: 'shell'|'bucket', color?}` (`kind` is the drawIcon dispatch key, so the thing is `of`).
- The world does not load `dig_art.js`: the hit box of a peeking thing uses `CONFIG.thingW` (bucket 0.9, tile 1.0, toy 0.8,
  shell 0.9, tablet 0.84 × size), close to `DigArt.thingBox`.

## QA fixes (2026-11-30, after functional / visual / playtest reports)
- `alreadyNoProg` **3**: from the 3rd tap in a step on an already-open dune, each such tap also counts as a tap without
  progress (hint after `hintAfterMisses`, then the assist). Never a miss, never costs a star (playtest P1-1: a child tapping
  the same wrong dune was stuck for ever).
- Taps during the round-end show (cheer / clear) → `soft {kind:'wait'}` at most every `waitTapGap` **0.35 s** (a pat + a sand
  puff, no words; playtest P2-2).
- `fountainHold` 0.45 → **0.35**, `floatTime` 0.9 → **0.8** (pace, playtest P3-1, the milder half of the proposal).
- `peek.tablet` 0.62 → **0.72** (visual P2.5: lower-case letters were cut in half).
- Pounce distance: in [0.62, 1] × the max leap, the dive spot with clear sand between the dunes of her row (clearance
  saturates at 24 px), then the longest leap (visual P2.1: she dived onto finds / oasis pools).
- Meerkat spots in portrait only below the render's sand line (0.53 H + item/2) (visual P2.2).
- Not taken: `chapterMinRounds` 2 / `chapterTimeLimit` 62 (the skill's rule is ≥ 3 rounds and 75 s; slow 5–7-year-olds'
  sessions stay ≈ 8 min at p90).
