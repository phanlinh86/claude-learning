# Mimo's Oasis Tower — Mechanics (`OT.CONFIG`, layout, motion, events, playtest tuning)

Owner: mechanics engineer. Code: `game/js/{rng,content,world,weather,bot}.js`. Contract: `docs/DESIGN.md` §1, §2, §5.1–5.5.
Fork of Momo's Farm Tower (`../bunny-farm-tower`, contract `DESIGN_FARM.md`; itself a fork of Pip's Reef Tower and Koko's cake).
Everything not listed here works as there. **This sprint (2026-12-17): the barn hoist → the PALM SEESAW (§0a, §3, §4), oasis
animals (§7), oasis weather (§8).**
Tests: `node tests/unit/run.js` (57 tests, ≈ 100 s, of which ≈ 50 s is the 1 000-session "never falls" test;
`node tests/unit/run.js <name part>` runs a subset). Sims (report-only, `tests/sim/`): `node tests/sim/hs_playtest.js [--n 20]
[--ages 3,4,5,7] [--models typical,dragger,…] [--jobs 2] [--config '{…}'] [--tag x]` (→ `tests/sim/out/hs_<tag>.md`),
`node tests/sim/determinism.js`, `node tests/sim/content_stats.js`, `node tests/sim/layout_check.js`, `hs_pt2.js` / `hs_pt3.js` /
`hs_designer.js` (voice models), `hs_browser*.js` (the real page). JSON reports should be git-ignored (copy
`../octopus-reef-tower/.gitignore` — this fork has none yet).

## 0a. What changed versus Momo's Farm Tower (this sprint)
| Farm (hoist) | Oasis (seesaw) | note |
|---|---|---|
| `layout.beam`, `w.hoist`, `w.hoistPose()`, `piece.hoist` | **`layout.seesaw`, `layout.palm`, `layout.tray`, `w.seesaw`, `w.seesawPose()`, `w.palmPose()`, `piece.see`** | all hoist / beam / park code and CONFIG keys removed |
| events `hook`, `creak`, `hookOpen` | **`pad`, `cocoFall`, `thunk`, `launch`, `cocoGrow`** | never emitted: `hook`, `creak`, `hookOpen` (unit-checked) |
| `land {…, hay: true}` | **`land {…, sand: true}`** | `hay` is gone |
| tap → land 1.30 s mean | **tap → land 1.47–1.53 s mean, max 1.69 s** (≤ 1.7) | |
| portrait tower at 0.58·W | **moved left just enough for the seesaw** (≈ 0.50–0.56·W), never into Mimo | §3 |
| tray right of the drop zone | **row 1 right of the seesaw (+ a block on its pad), row 2 right of the palm fronds** | S shrinks when 2 rows cannot hold the choices |
| farm animals by sound | **oasis animals** (`heehaw hoot maa ribbit quack`; camel, fox, tortoise by name) | §7 |
| weather particles (dandelion fluff, pollen) | **sand glints (`pollen`), sand wisps (`fluff`), palm leaflets (`leaf`), cactus petals; breeze → sand wisps** | §8; burst `sand` (= puff + dust; `hay` = alias) |

## 0. What changed versus Pip's Reef Tower (API summary, the farm sprint)
| Pip (reef) | Mimo (farm) | note |
|---|---|---|
| bubble lift: `piece.bubble`, events `bubblePop`, `trail` | **BARN HOIST**: `layout.beam`, `w.hoist`, `w.hoistPose(alpha)`, `piece.hoist`; events **`hook`, `creak`, `hookOpen`** | `bubblePop` / `trail` are never emitted; `piece.bubble` stays 0 |
| sinking (gWater 900, terminal 420, leaf rocking) | **real gravity g 2600**, no drag; x guided onto the top (`fallSteer`) | Koko's numbers |
| plonk sy 0.82, ζ 0.35, sway k 14 / c 1.9 | **wooden clonk sy 0.90 (`landSquash 0.10`), ω 22, ζ 0.45**, crate below 0.04; **Koko's sway k 26 / c 3.2**, breeze torque 0.33 | |
| `land {…, sand: true}` | `land {…, hay: true}` | render: hay-dust puff |
| deal: drift down 300 px | **crates drop in from above the screen** (Koko: reach the slot in 0.45 s, one bounce 0.28), event **`dealLand`** at the first touch | |
| wrong: watery Hermite drift home | **ballistic hop home** (Koko, `gHome 2600`); home ≤ 2.03 s after the tap | |
| `blow` (Mimo blows bubbles) | **SUPER HOP**: `superHop` → `grabMango` → `hopLand` → **`munch`** (`blow` is never emitted) | `w.mimoHop`, `w.mimoJump()`, `w.mimoPaw()` |
| starfish on a jellyfish, `goal.swimY` | golden mango on a cloud: `goal.driftY` (= `swimY`, kept), `cloudAway / cloudUp`; goal states `float → drop → on → toss → held`, `goal = null` after `munch` | `jellyPose` kept as alias of `cloudPose` |
| clear: blocks float up in bubbles | **crates hop off to the right (top first), land on the grass, settle on a face, slide out** | |
| bird fish hovers beside the top, puffs up | **robin sits ON the top crate**, pecks, flutters aside while a crate comes down; tap → loop + off right | `bird.peck`, `bird.aside`; `puff` stays 0 |
| sea animals + clue ids | farm animals + **sound ids** (`p.sound` "Who says moo?") | `CLUE_AVOID = {}` |
| weather sunny / breezy / rain / rainbow (water) | **morning / noon / sunset / night** (time of day) | see §8 |

## 1. Conventions — as Koko
Logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise; screen = world. `update(dt)` runs fixed sub-steps of
`CONFIG.step = 1/120 s`; pieces / flying blocks / bird / seesaw (plank, coconut, palm sway) / hop store `_p*` at each sub-step start, render interpolates with
`w.alpha` (the pose helpers do it). Content, layout, surprise timing use the seeded `OT.RNG`; cosmetic randomness a second
seeded generator. Same seed + inputs on the same sub-steps → same events at any frame size (`tests/sim/determinism.js`:
all same; the unit test replays at 1/120 and 1/60).

## 2. Public API (`OT.World`) — as Reef, plus
- **`seesawPose(alpha)`** → `{x, y (pivot top), rot (plank angle, + = clockwise = the pad end DOWN; rest +0.18), len, s (= LH/99),
  coco: {x, y (centre), rot, r, a (alpha), grow 1, state 'fall' | 'bounce' | 'roll'} | null, crown: [{x, y, r, grow 0..1}] ×3 (the
  hanging coconuts, swaying with the palm; the one that fell has grow 0 until it regrows), phase, pieceId}`.
- **`palmPose(alpha)`** → `{x, y (trunk base = art (80, 512)), h (= 520·s), s (scale of env/palm.svg), sway (rad, + = crown right)}`.
- `mimoJump(alpha)` → `{dx, dy, rot, sx, sy, state}` (zeros + `state: null` when idle); `mimoPaw(alpha)` → `{x, y}` (the paw
  point of `mimo_jump.svg`, art (230, 40) = feet + (0.2·h, −0.88·h)).
- `cloudPose(alpha)` (alias `jellyPose`), `mangoPose(alpha)` (now with `rot`), `flowerPose(j)`, `blockPose(i)`, `towerTop()`,
  `dropPoint()`, `pieceHit()`, `mimoHit()`, `mimoMouth()`, `birdHit()` → `{x, y, r: 64}` (only `in` / `sit`), `birdPos()`.
- `w.seesaw = {rot, om, tgt, spring, phase: null | 'hop' | 'drop' | 'launch' | 'settle', t, pieceId | null, coco: {x, y, vx, vy, rot,
  r, a, state: 'fall' | 'bounce' | 'roll' | 'gone', spot} | null, crown: [{grow}] ×3, sway, sends}` — one seesaw; while it carries a
  block every other piece is locked (phase `drop`).
- `piece.see = {phase: 'hop' | 'pad' | 'ride' | 'fly', t, T, g, x0, y0, vx, vy, rot0, …}` while `state === 'lift'`.
- `w.mimoHop = {state: 'crouch' | 'air' | 'land', t, dx, dy, rot, sx, sy, H, tUp, …} | null`.
- `w.bird = {x, y, t, state: in | sit | loop | away, flip, flap 0..1, rot, peck 0..1, aside 0..1, puff 0, lx, ly}`.

## 3. Layout — as the farm, minus the beam, plus the seesaw, the palm and the tray rows
| key | value |
|---|---|
| `S`, `LW × LH`, `tower`, `drop`, `goal`, `mimo`, `bubble`, `hud`, `slots`, `flowerH` | as the farm (age 4 at 1280×720: 139 × 99), except: **portrait `tower.x`** = 0.58·W moved left until the seesaw's right edge (a block on its pad) is 6 px from the safe edge (720-wide portrait: 363–402); and **S shrinks** (≥ 92) when (landscape) the tray cannot hold the age's most choices (2 / 3 / 4) in two rows, or (portrait) the moved tower's drop zone would come closer than 12 px to Mimo. Smallest S: iPad 960×720 ages 6–7 → 94; iPad portrait ages 3–4 → 116; tall phone portrait ages 3–4 → 122; everything else unchanged |
| **`seesaw`** | `{x, y (pivot top), len = round(1.30·LW), padX, padY (pad top centre at rest), hitX, hitY (plank top at the coconut spot, at rest), tilt 0.18, s = LH/99, base (ground line under the fulcrum), box (plank + fulcrum at rest), padBox (a block resting on the pad incl. the dip)}`. Geometry = `OT.BlockArt.seesawPoint` (thick 18·s, pad 8·s, pad width min(150·s, 0.46·len), padInset 4·s, hitInset 26·s, fulcrum 44·s). **Landscape**: base = groundY − 4; **portrait**: base = the rock's foot (baseTop + 0.445·baseW), stepped down (≤ the tray top − 6) until the empty plank is below the drop zone. x = the smallest that keeps the plank 6 px right of the rock (± 0.545·baseW), a block on the pad right of the drop zone and — when the plank reaches above `drop.y1` — the plank right of it too. The block end (+x, pad) is away from the tower, the coconut end near it |
| **`palm`** | `{x, y (trunk base), crownX, crownY, h (= 520·ps), s (= ps), r (coconut radius 12·ps), spots: [{x, y}] ×3 (art (195,110), (215,118), (232,108)), box (fronds: art x 4–296, y 4–330), trunk {x0, y0, x1, y1, w}}`. Stands on the seesaw's base line; the middle coconut hangs exactly over `hitX` (`x = hitX − 135·ps`, crownX = x + 130·ps ≈ hitX). ps is set so that coconut falls **0.35 s** (≈ 160 px), clamped [0.45, 0.95] and so the fronds stay below the bubble / HUD / tallest goal box (they span x). Typical ps 0.58–0.61 → coconut r ≈ 7 px, palm ≈ 315 px tall |
| **`tray`** (landscape) | `{y1, a1, fit1, y2, a2, fit2, b}`: row 1 (ground) starts right of every obstacle overlapping its band (seesaw, a block on the pad, fronds, trunk) + 14 px, never nearer the drop zone than 44 px; row 2 (raised, on slabs) the same for its band — lifted above a block on the pad when that frees a column. `slotsFor` fills row 1, then row 2. (portrait: `null`, one row across the width under the stand, as before) |
| `fits` | true when the rules above hold (always, in the unit matrix) |
Unit-checked on 25 viewports (19 + 6 more iPhone / iPad sizes with insets, incl. iPhone 852×393-class landscape) × ages 3–7: the
seesaw + a block on its pad inside the safe area, below / right of the drop zone, clear of the rock, every slot (2–4 choices), Mimo,
bubble, HUD; fronds + trunk clear of slots, Mimo, bubble, HUD and the tallest goal box; crown over the coconut spot; coconut fall
0.30–0.45 s; ≤ 2 tray rows; every slot tappable and its hop arc on screen. **Note for the lead**: the palm's fronds (292 art units wide)
reach left over the tower column — behind the tower — on every layout; they are drawn behind the seesaw and the tower.

## 4. Motion — every number is in `OT.CONFIG`
| what | how | numbers |
|---|---|---|
| **tap vs drag** | a press on a free block in an open ask that **never moved ≥ 24 px is a TAP however long it was held** (up to `stillTime 6`, where `stillDrag` cancels it) = an answer → `_send` (the seesaw). `tapTime 0.35` only decides grab vs tap while the finger is down. A drag released outside the drop zone but **lifted ≥ 0.6·LH above its slot and above the ground** is sent with the seesaw from where it is (`drop {via: 'beside'}`, a wrong block = a normal wrong answer); lower → `miss`, a quiet hop home | `tapMovePx 24`, `tapTime 0.35`, `liftSend 0.6` |
| **seesaw: hop** | the block hops from where it is (slot, or where a drag let go) onto the pad: a ballistic arc with its apex `hopApex 60` px over the higher end; T = clamp(0.28 + dist/2400, 0.28, 0.36) and the arc's gravity is solved from T (≈ 3 000–7 000 px/s²: a snappy hop); its rotation eases to the plank angle; the end eases onto the live pad pose → event **`pad {pieceId, x, y}`** (pad top centre); the plank dips (kick +1.6 rad/s, spring ω 18 ζ 0.5, peak ≈ +0.22) | `hopTime [0.28, 0.36]`, `hopV 2400`, `hopApex 60`, `plankDip [18, 0.5]`, `dipKick 1.6` |
| **seesaw: coconut** | 0.04 s after `pad` a coconut lets go of the crown (`cocoFall {x, y, spot}`; spots in turn middle, left, right; the crown spot's `grow` drops to 0) and falls with g 2600 from rest (vx so it lands on `hitX`); the plank top is a moving line it collides with → **`thunk {x, y, impact}`** (0.35 s after `cocoFall`). It bounces (restitution 0.35, `cocoKick` 120 px/s away from the tower), hops / rolls on the plank (rolls down it once the plank tips back), drops onto the sand, rolls on (friction) and fades in 0.3 s (`state 'roll'` → `'gone'`, ≤ 2.5 s) → **`cocoGrow {x, y, spot}`**: the crown spot grows back 0 → 1 in 0.4 s | `cocoDelay 0.04`, `cocoG 2600`, `cocoRest 0.35`, `cocoKick 120`, `cocoRollFade 0.3`, `cocoLife 2.2`, `cocoGrow 0.4`, `cocoMaxFall 0.7` (safety), `palmFall 0.35` |
| **seesaw: launch** | at `thunk` the plank snaps over: spring to −0.18 (ω 30, ζ 0.35, kick −14 rad/s; overshoot to the −0.32 stop), held 0.25 s, then it settles back to +0.18 (ω 9, ζ 0.45: one soft back-swing, ≈ 0.6 s). The block rides the pad 0.03 s, then leaves on a **solved ballistic arc** (g 2600) that ends exactly on `dropPoint()` (live): apex `launchApex 35` px over the drop point, bisected so T ∈ [0.55, 0.75] s, and kept under the HUD / bubble when they span the flight → **`launch {pieceId, x, y, vx, vy, T, tx, ty}`**. One somersault: rot = rot0·(1 − e) − 2π·e, e = smoothstep(t / 0.75T); at 75 % it is upright (rot 0; `_prot` shifted by 2π so the render lerp never spins back). At T the block enters the normal gravity fall **with its velocity** (no reset) → `land` / bonk. Apex ≥ 70 px over the landing height always (dropPoint is 1.5·LH = 148 px over the top) | `launchDelay 0.03`, `launchT [0.55, 0.75]`, `launchApex 35`, `flipEnd 0.75`, `plankSnap [30, 0.35]`, `snapKick −14`, `snapHold 0.25`, `plankIdle [9, 0.45]`, `plankMin −0.32`, `plankMax 0.27`, `sendMax 2.4` (safety) |
| **seesaw numbers** | 760 bot taps (4 viewports × 4 ages): hop 0.355 s, coconut fall 0.355 s, flight 0.60 s (0.55–0.75), launch → land 0.74 s; **tap → land mean 1.53 s, max 1.69 s**; unit: 266 sends over every viewport × age × slot max 1.49 s, contact ≤ 0.085·LW | |
| **palm sway** | angle about the trunk base: 0.015·sin(2π·0.21t) + 0.008·sin(2π·0.53t + 1) + 0.04·breeze·sin(2π·0.3t + 0.4) + the gust (0.09·`world.wind`, smoothed), through a spring ω 5 ζ 0.4. Idle ≤ 0.03 rad, breeze ≤ 0.08, the breeze surprise leans it ≈ −0.07 (wind blows left) | `palmSway`, `palmBreeze 0.04`, `palmGust 0.09`, `palmOmega 5`, `palmZeta 0.4` |
| **fall** (`_fall`) | gravity g 2600, no drag; x guided: `vx += ((top.x + fallOff − x)/t_contact − vx)·min(1, 14·h)` with `t_contact` from the remaining gap, so it arrives over its spot just at the contact; `fallOff` = release offset clamped ± 0.18·LW; rotation `×e^(−8h)`. A drag released over the drop zone falls from rest (`vx × 0.4`, downward vy dropped); a drag let go beside / below the top → the seesaw takes it (it hops onto the pad from mid-air). A block off the seesaw arc keeps its velocity. `impact = vy/1600` | `g 2600`, `fallSteer 14`, `landWithin 0.18`, `fallRotRate 8`; 418 landings over every viewport × age: contact ≤ 0.045·LW off |
| **landing** | wooden clonk: `sy 0.90` → a tiny overshoot (≤ 1.03) → settled in < 0.4 s (ω 22, ζ 0.45); the blocks below give `0.04·(1 − 0.25·depth)·(0.5 + 0.5·impact)`; Koko's sway kick (swayRoom 0.1); `land {…, sand: true}` | `landSquash 0.10`, `squashOmega 22`, `squashZeta 0.45`, `belowSquash 0.04` |
| **wrong bonk** | launched the same way, lands on the top edge: restitution 0.45 up, 260 px/s towards its home side, spin 7 rad/s (g 2600 until it stops rising), then Koko's ballistic hop home (`gHome 2600`, apex 6 px); sway kick −0.025·(0.5 + impact); `wrong`, lock 1.3 s | unit: every viewport × age: home ≤ 2.4 s after the tap (`homeBy 2.4`) |
| **tower sway** | Koko: `θ'' = −26θ − 3.2ω + τ` (0.81 Hz, ζ 0.31; Mimo `hold` ×1.5 stiffer, ×3 damping); caps |θ| ≤ 0.12, kicks limited to the 0.1 rad room. A 0.1 rad kick settles in 1–2.5 s. The tower never falls | 1 000 random sessions: 4 521 towers, max |θ| 0.104, centre ≤ 0.12·baseW |
| **desert breeze** `setBreeze(v)` | torque `0.33·v·(0.75 sin 2π·0.30 t + 0.25 sin(2π·0.19 t + 1))` → steady ≈ 0.015 rad at v = 1 (bound 0.02) | `breezeTorque 0.33` |
| **deal** | Koko: each crate starts above the screen (y = −bh, rot ± 0.2) and falls with `gIn = max(g, 2·dist/0.45²)` (reaches its slot in ≈ 0.45 s), squash `0.10·clamp(v/1800, 0.3, 1.4)`, one bounce at 0.28 of the speed (then g), stagger 0.08 s; event **`dealLand {pieceId, x, y, impact}`** at the first touch (one per crate). Ask gate unchanged (Reef P1-1) | `dealFallTime 0.45`, `dealBounce 0.28`, `dealStagger 0.08`, `dealDelay 0.35`, `dealSettle 0.08` |
| **out** | the unchosen crates hop away (Koko: 180–320 px/s sideways, −360 px/s up, g) and fade in 0.35 s | `outVx`, `outVy`, `outTime` |
| **goal** | cloud + mango float in (ω 7, ζ 0.7), bob ± 4 px at 1.1 Hz; `goal.pulse` still computed (unused) | |
| **done** | `towerDone` → 0.15 s **`mango`** (the mango hops 320 px/s up, falls with g onto its spot on the top (+0.28·LW); the cloud drifts up 340 px and fades in 1 s: `goal.driftY`, `cloudA`) → **`mangoOn`** → **`count {i}`** from 0.65 s every 0.45 s → +0.3 s **SUPER HOP** (below) → **`munch`** 0.1 s after landing → +0.35 s **`flowersOut`** (the sunflowers turn into yellow butterflies and fly up over `outTimeC 1.2 s`, free of the crates, so they stay visible while the crates clear) → +0.3 s **`sprinkles`** (main delays the petal confetti by 0.7 s, after the butterflies) → +0.4 s **`roundDone`**. Measured towerDone → roundDone: n = 2 **3.3 s**, n = 3 **4.0 s** (≈ +0.6 s per crate: count step + a higher hop), n = 5 ≈ 5.2 s; `doneMax 9` safety | `mangoAt`, `countAt`, `countStep`, `hopAfter 0.3`, `munchAfter 0.1`, `outAfter 0.35`, `outTimeC 1.2` (was 0.4), `sprinklesAfter 0.3`, `roundDoneAfter 0.4` |
| **SUPER HOP** | event **`superHop {x, y (feet), tx, ty (paw at the apex), H, tUp}`**; `crouch` 0.25 s (spring to sy 0.85) → `air`: launch from the feet anchor straight into a ballistic arc (g 2600) to the apex: feet x = `towerTop().x − LW/2 − 60` (beside the top crate: the body never over a crate), paws 36 px over the top surface; H = max(70, feet − apex) (age 4: 135 px for a 3-crate tower, tUp ≈ 0.32 s), tUp = √(2H/g); the squash spring overshoots into a take-off stretch (sy ≈ 1.05); lean +0.12 rad rising. At the launch the mango pops off the top (`goal.state 'toss'`) on an analytic ballistic arc timed to arrive in the paws exactly at the apex → **`grabMango {x, y}`** (`goal.state 'held'`: `mangoPose` = `mimoPaw()` + (0, 30), rotated with Mimo) → she falls back to the feet anchor (same g, the sideways motion reversed: a kick off the tower side), lean −0.07 → `land` (squash sy 0.80, spring back ω 16 ζ 0.4, done after 0.45 s) + **`hopLand {x, y}`** → `munch` (`goal = null`, mood `blow` 1.2 s). `mimo.mood = 'jump'` from the take-off until the munch | `hopCrouch 0.25`, `hopCrouchSy 0.85`, `hopSide 60`, `hopAbove 36`, `hopMin 70`, `hopPawX 0.2`, `hopPawY 0.88`, `hopLean 0.12`, `hopLandSy 0.80`, `hopOmega 16`, `hopZeta 0.4`, `hopSettle 0.45`, `mangoHeldDy 30`; unit: the paws reach the mango at the apex (≤ 30 px — measured 0) |
| **flowers** | unchanged (Reef visual P2-1): sunflower i hangs on crate i's LEFT side; `out` 0 → 1 in 0.4 s after `flowersOut` (render: butterflies) | |
| **clear** | top first, 0.1 s apart (`clearBlock {i, x, y}`): each crate hops off to the right (vy −520, vx = 1.2·(W + LW − x)/0.95, tipping forward 2–4 rad/s), lands on the grass (centre at groundY − bh/2), settles flat on its nearest face and slides on (×0.35 per s) until it is past the right edge (or 0.95 s, fading in the last 0.25 s) | `clearStagger 0.1`, `clearTime 0.95`, `clearVy −520`, `clearSpin [2, 4]`, `clearSlide 0.35`, `clearFade 0.25` |
| **robin** | from the 2nd ask, 0.3–0.8 s after it: flies in from `W + 70` on a wavy flapping path (1.2 s) and lands ON the top crate: centre = the top surface point at `−0.15·LW` + 34 px up (feet on the crate), leaning with the sway; bobs, pecks every 1.0–2.2 s (`peck` 0..1 over 0.35 s). While a block is on its way (riding / flying off the seesaw, a falling / bouncing block, a block dragged over the top) it flutters aside (`aside` 0 → 1 spring ω 10 ζ 0.85: to `top.x + 0.5·LW + 56`, 40 px higher, a 28 px hop arc, wings beating) and hops back onto the NEW top. Leaves after `birdStay 4` s (flies off right, rising). Tap (r 64, `in` / `sit`) → `birdTap`, `loop` 1.4 s: one loop of 46 px above its spot (rot = the loop angle, nose first), wings beating, then off right. Once per surprise tower | `birdDelay [0.3, 0.8]`, `birdIn 1.2`, `birdStay 4`, `birdLoop 1.4`, `birdLoopR 46`, `birdSpin [0.3, 1.05]`, `birdSitDx −0.15`, `birdFeetDy 34`, `birdPeck [1.0, 2.2]`, `birdAsideDx 0.5`, `birdAsidePx 56`, `birdAsideDy 40` |
| **unchanged** | hint (tapping ghost hand), idle nudges 12 → ×1.5 → 30 s, Mimo pokes, tower tap / grace assists, stars, errorless fade, ask gate, Talk, chapter limits, gust + Mimo `hold` | |

**Resize / rotation mid-round** (unit-tested): as Reef, plus a block on the seesaw finishes at once (right → it is on the tower
(`land`), wrong → `wrong` and it is home) and the seesaw resets (idle, empty, plank at rest, coconut gone, crown full); a super hop
ends at once (Mimo on her feet; `grabMango` (if missed) + `munch` follow once, the mango is eaten); the robin is removed.

## 5. Renderer contract (objects)
- `piece` as Reef (`lift` = on the seesaw: hop / pad / ride / fly). It is a normal piece at z 4; scale 1 on the pad, 1.08 in flight.
- Palm: `palmPose()` → `env/palm.svg` scaled `s` with its trunk base (80, 512) at `(x, y)`, rotated `sway` about it; behind the
  seesaw and the tower. The hanging coconuts: `seesawPose().crown[j]` (the art bakes them in; draw a covering coconut only if you want
  the fallen spot to look empty, or the regrowing one scaled `grow`).
- Seesaw: `seesawPose()` → `BlockArt.drawSeesaw(ctx, len, rot, s)` at `(x, y)`; the flying / rolling coconut
  `BlockArt.drawCoconut(ctx, r, rot)` at `coco` with alpha `a`, same palm wash at night. The block on the pad / in flight is a piece.
- Mimo: draw at `layout.mimo + (dx, dy)` rotated `rot` and scaled `(sx, sy)` about the feet; `mimo_jump.svg` while
  `mimoJump().state === 'air'` and while `mimo.mood === 'jump'` (until the munch); then `mimo.mood` as usual (`blow` = munching).
- Mango: `mangoPose()` (null after `munch`); rotate by `rot`.
- Robin: `bird.svg` / `bird_up.svg` (flap ≥ 0.5), mirrored when `flip > 0`, rotated `rot`, forward dip by `peck` (render).

## 6. Events (all carry `type`)
| event | fields | when |
|---|---|---|
| `session`, `level`, `round` (`surprise: 'breeze' / 'bird' / null`), `deal`, `ask` (+ `waited`) | as Reef | |
| **`dealLand`** | `pieceId, x, y (bottom), impact 0..1` | a dealt crate first touches its slot (soft thud) |
| `grab`, `tapPiece`, `drop`, `miss`, `stack`, `wrong`, `locked`, `hint`, `idle`, `stillDrag`, `fadeWrong`, `pokeMimo` | as Reef | |
| **`pad`** | `pieceId, x, y (pad top centre)` | the block lands on the seesaw pad (soft woven thud) |
| **`cocoFall`** | `x, y, spot` | a coconut lets go of the crown (rustle) |
| **`thunk`** | `x, y (contact), impact 0..1` | the coconut hits the coconut end (THUNK) |
| **`launch`** | `pieceId, x, y, vx, vy, T, tx, ty` | the block flies off the pad (boing / whee; DESIGN: `seesaw[]` line on the first send) |
| **`cocoGrow`** | `x, y, spot` | the fallen coconut is gone; a new one grows in the crown (tiny pop) |
| `land` | `pieceId, n, impact 0..1, x, y (contact), right, sand: true` | the right block clonks onto the top (sand puff) |
| `towerDone`, `mango`, `mangoOn`, `count` | as Reef | |
| **`superHop`** | `x, y (feet), tx, ty (paws at the apex), H, tUp` | Mimo crouches for the leap |
| **`grabMango`** | `x, y` | the paws catch the mango (the apex) |
| **`hopLand`** | `x, y (feet)` | back on the ground (thud) |
| **`munch`** | `x, y (Mimo's mouth)` | munch munch — the mango is eaten |
| `flowersOut`, `sprinkles`, `roundDone`, `clearBlock`, `gust`, `talk*`, `levelDone`, `sessionDone`, `bird`, `birdTap` | as Reef | |
| **`talkRetry`** | `choiceId` | after a WRONG Talk answer the child tapped the glowing right one (`world.talkRetry(id)`, once; "Yes!", no star). A wrong answer waits `talkAfterAnswer + talkRetryWait` (1.6 + 1.6 s); after the retry tap 1.4 s (`talkRetryAfter`) to `levelDone` |
Never emitted: `hook`, `creak`, `hookOpen`, `bubblePop`, `trail`, `blow`, `cherry`, `cherryOn`, `candlesOut`, `bee`, `beeTap`, `pokeKoko`, `monkey`, `bananas`, `bloom`,
`butterfly`, `pokeLulu` (unit-checked).

## 7. Content (`OT.Content`, DESIGN §5.1)
- `OT.ANIMALS = ['camel', 'donkey', 'owl', 'goat', 'frog', 'duck', 'fox', 'tortoise']` (sprite `animal_<x>`; fox = fennec fox).
- `OT.ANIMAL_SOUND = { donkey: 'heehaw', owl: 'hoot', goat: 'maa', frog: 'ribbit', duck: 'quack', camel: null, fox: null, tortoise: null }`
  — sound ids for `p.sound` (`params = {animal, sound}`), from round 3 at age ≥ 4, every 2nd ask (≈ 50 %); camel, fox and tortoise are
  only asked by name (`p.animals`) and appear as distractors. Every sound belongs to one animal, so `OT.CLUE_AVOID = {}`.
- `OT.WORDS`: en camel C, donkey D, owl O, goat G, frog F, duck D, fox F, tortoise T; vi lạc đà L, lừa L, cú C, dê D, **ếch Ê**, vịt V,
  cáo C, rùa R (6 initials each; the initial is the first letter without its tone mark — Vietnamese keeps Ê as its own letter, and
  `I18N.LETTER_VI` reads it "ê"). Every block of one choice set has a different initial (en donkey / duck, frog / fox and vi lạc đà /
  lừa, cú / cáo are never in one set); validate() checks it.
- `OT.PALETTE.purple` now matches DESIGN §3: `#8E44AD / #6840A8 / #D2BDF3` (was `#5E2A78 / #C9A0DC`).
- **Crates per tower (playtest 2b, `BLOCKS`)**: age 3 `[1, 2, 2, 3]`, 4 `[1, 2, 3, 4]`, 5 `[2, 2, 3, 4]`, 6–7 `[3, 3, 4, 4]` (was
  `[2,2,3,3] / [2,2,3,4] / [3,3,4,5] / [3,4,4,5]`): a 1-crate warm-up, and the 4th tower now fits the chapter budget (skipped
  66 / 67 / 99 / 82 / 51 % → 15 / 53 / 28 / 34 / 12 % in the voice-on sim). `maxBlocks` is 4 at every age (the layout leaves more sky).
- **No identical tower twice in a chapter**: `makeRound(…, {avoidRounds})` retries against `roundSig()` (prompt + params + set of
  choices per ask) of the chapter's earlier towers (the world keeps `_chapSigs`, reset per chapter; falls back after 60 tries).
- Everything else unchanged (choices, colour-blind rules, count-up, size, letters, arithmetic, Talk); the
  66 000-round self-check runs in the unit suite.

## 8. Weather (`OT.Weather`, DESIGN §5.3) — time of day at the oasis
Moods `0 morning, 1 noon, 2 sunset, 3 night` (`Weather.NAMES`); logic as the farm (crossfade 2.5 s, ramps, `setNight` starry finale).
| mood | sky top → bottom | sun (x, y of screen) | other ambient | particles (ambient cap 80, all ≤ 120) |
|---|---|---|---|---|
| 0 morning | `#AEDCF2 → #FCE9D2` | 0.85 at (0.18, 0.26) low-left, `sunTint #FFE7B0` | tint peach 0.05, cloudTint `#FFF1E6` | 12 `dew` glints low over the sand, 3 `butterfly` |
| 1 noon | `#8CCBF0 → #E9F6FA` | 1 at (0.55, 0.07) high | no tint, white clouds | 14 sand glints (`pollen`, warm white, glinting low on the sand), 4 `butterfly`, 4 palm leaflets (`leaf`, sage-olive) twirling down |
| 2 sunset | `#F5A47C → #FCE0A8` | 0.8 at (0.84, 0.30) low-right, `sunTint #FFB27A` | dark 0.06, tint warm 0.10, `windowGlow 0.7`, moon 0.1 | 8 sand wisps (`fluff`, dune tints, drifting low along the sand, stretching + fading), 10 golden motes (`pollen`, gold tint, `glow 0.5`) |
| 3 night | `#1E2A52 → #4A5A8C` | 0 | **dark 0.26** (≤ 0.30), tint blue 0.08, moon 1, stars 1, `windowGlow 1` (clay-house windows + lantern) | 26 `pstar` on layer `'sky'`, 20 `firefly` |
- **Desert breeze** (`setWind(v)`, the surprise): sand wisps (`fluff`, 20–32 px) stream in from the windward edge along the ground at
  220–340 px/s (14·gust per s, every mood) with a few palm leaflets (25 %); all ambient leaflets / petals / motes blow sideways too.
- Bursts: `sand` (= `puff` + `dust`, pale dune tints; `hay` = alias), `puff` (sand puff), `dust` (sand grains), `confetti` /
  `sprinkles` (pale peach-pink cactus-flower petals + confetti), `petals`, `leaves` (palm leaflets), `butterflies`, `sparkle`, `stars`.
- `ambient = {skyTop, skyBottom, skyMid, tint, dark (= darkness), sun, sunX, sunY, sunTint, moon, moonX, moonY, stars, windowGlow,
  cloudTint, wind, windDir, gust, rain 0, rainbow 0, cloudSpeed, mood, moodIndex, env, envFrom, envMix}`; `wx.night` 0..1.
- Wind is calm (0.025–0.05) unless **`wx.setWind(v)`** (−1 … 1) — the farm-breeze surprise: `ambient.wind = |v| + calm`, `windDir`;
  leaves / petals / pollen / fireflies blow sideways, clouds speed up; it rises / dies down with a 0.4 s lag.
- Bursts: `confetti` / `sprinkles` (pastel petal confetti: `petal`, `confetti_a/b` tinted; they flutter, ≤ 140 px/s down),
  `puff` (hay dust puff, spreading along the ground, growing), `dust` (straw bits flicked up, falling with g 1400, stopping at
  groundY), **`hay`** (= puff + dust), `petals`, `leaves`, **`butterflies`**, `sparkle`, `stars`. `party()`: petal confetti drifting
  down across the screen (30/s) + sparkles. Butterflies carry `flap 0..1` (wing beat). Deterministic per seed.

## 9. Bot (`OT.Bot`)
Unchanged API: `new OT.Bot(world, {skill, seed, think, retry, steps, stepDt, hold, tap: 0.75, bird: 0.6, poke: 0.03})`. Taps the right
block with p = skill (glowing: ≥ 0.9) — the tap sends it on the seesaw (`world.seesaw`, `seesawPose()` replace the hoist hooks); with p = 1 − tap it drags it to the drop point; taps the robin
(sitting on the top crate) with p = bird; answers Talk. Unit: 60–90 % of answers are taps.

## 10. Tests and playtest
**Unit (`tests/unit/run.js`, 57 tests, all green, ≈ 100 s).** The hoist / beam / parking tests are replaced by: **seesaw layout**
(25 viewports × ages 3–7, §3), **seesaw send** (5 viewports × 3 ages: event order tapPiece > drop > pad > cocoFall > thunk > launch >
land > stack; hop apex ≥ 60 px over the higher end and T 0.28–0.36; the block rides the plank; the plank dips, snaps to −tilt with
overshoot; coconut fall 0.28–0.45 s onto the coconut end; the solved arc ends exactly on dropPoint, T 0.55–0.75; one somersault,
continuous for the render lerp, upright for the last 25 %; land {sand}; nothing grabbable meanwhile; the coconut bounces, goes away
from the tower, fades, `cocoGrow`, the crown regrows; the plank back at rest; send ≤ 1.7 s, mean 1.3–1.6), **every send lands**
(every viewport × age × every slot of the biggest set: wrong ones reach the top and bonk, the right one within ±0.18·LW, send ≤ 1.7 s,
coconut always gone + regrown; the same tap at 1/120 and 3/120 frames gives the same seesaw / coconut / block state at every shared
sub-step), **rotation mid-send** (hop / pad / coconut / flight × right / wrong × 2 viewports), **seesaw between asks** (back at rest,
crown full; palm idle / breeze / gust sway). Updated: oasis animals + words (Ê), oasis weather (sky hex, sand glints low, wisps hug
the ground, breeze wisps stream with the wind, `sand` burst), spam test (presses on the seesaw / palm; a send never lasts > sendMax),
event fields. Everything else as the farm (determinism, never falls, done + super hop, robin, ask gate …).

**High-speed playtest with the seesaw (`node tests/sim/hs_playtest.js --n 20 --jobs 2 --tag seesaw`, 1 480 sessions, ages 3–7,
`tests/sim/out/hs_seesaw.md`)**: typical age 3 chapter mean 88.7 s / session p90 378 s; **age 4 chapter 89.2 s / session p90 405 s
(max 414 s ≤ 8 min)**; age 5 90.5 s; no stuck ask (> 60 s) or tower (> 120 s) for any model; every active session reaches
`sessionDone`; no NaN; sway ≤ 0.100 rad; landing offset ≤ 0.175·LW; every 2nd miss hinted. The 4th tower is cut in 35 % of typical
age-4 chapters (as the farm). `tests/sim/hs_pt4.js` now reads `w.seesaw` (its "hoist" columns = seesaw sends; `pad` replaces `hook`,
`launch` replaces `hookOpen`).

**Farm playtest, for reference (`node tests/sim/hs_playtest.js --n 20 --ages 3,4,5,7 --jobs 2 --tag farm`, 1 184 sessions,
`tests/sim/out/hs_farm.md`; the sim feeds `world.setBreeze(0.03 + |world.wind|)` like main will):**
| age | typical chapter mean / p90 | chapters cut (4th tower skipped) | typical session mean / p90 / max | typical tower mean / p90 | typical ask mean / p90 | dragger chapter | slow3 session p90 | spammer / tapper session mean |
|---|---|---|---|---|---|---|---|---|
| 3 | **91.3** / 104.5 s | 35 % | 373 / 390 / 426 s | 21.8 / 29.9 s | 6.1 / 8.7 s | 90.3 s | 406 s | 298 / 366 s |
| 4 | **86.9** / 103.8 s | 54 % | 355 / 382 / 389 s | 21.6 / 31.7 s | 5.7 / 10.5 s | 89.7 s | 393 s | 350 / 351 s |
| 5 | 85.1 / 102.6 s | 88 % | 347 / 396 / 425 s | 23.3 / 30.1 s | 4.3 / 7.0 s | 86.9 s | 405 s | 349 / 353 s |
| 7 | 88.6 / 104.8 s | 66 % | 362 / 388 / 391 s | 22.9 / 30.1 s | 3.5 / 6.2 s | 92.4 s | 455 s | 368 / 348 s |
- Targets met: chapters 60–100 s (mean 85–92 s), **age-4 typical session max 389 s ≤ 8 min**, every session of every active model ≤
  460 s (slow3 age 7 max); no stuck ask (> 60 s) or tower (> 120 s) for any model; every active session reaches `sessionDone`;
  absent child → 5th idle ≈ 121 s, ignored Talk ≈ 126 s (main auto-pauses); no NaN; sway ≤ 0.100 rad; landing offset ≤ 0.175·LW;
  every 2nd miss hinted. (farm numbers)
- The chapter budget (80 s limit / 100 s prediction, unchanged) now skips the 4th (tallest) tower in about half of the typical
  age-4 chapters (35–88 % by age) — each tower got ≈ 1 s longer (hoist 1.3 s instead of the bubble's 1.06 s, the super hop instead
  of the 0.9 s blow). Raising `chapterBudget` to 104 cut that to 25–40 % but pushed the age-3 typical chapter mean to 95.7 s (p90
  110 s); kept at 100 (session length first). A snappier finale (`hopAfter 0.45 → 0.3`, `outAfter 0.45 → 0.35`, clear 0.12 /
  1.1 → 0.1 / 0.95 s) is in.

**Tuning log (Momo's Farm Tower, 2026-12-13 — history; the hoist is gone).**
- Hoist v1 used the raw DESIGN equation (full trolley push, critically damped trolley spring): a 500 px run swung the crate past
  the 0.35 rad cap. Min-jerk trolley profiles (zero acceleration at both ends) + `hoistCouple` 0.16 → peaks 0.05–0.14 rad (too calm
  to read) and the 4th crate waited for the 1.6 s timeout because the trolley chased the swaying tower top. Fixes: the trolley
  targets the tower's RESTING top x (`_hoistDrop`; the fall steering handles the sway), the release no longer waits for the run's
  last sub-pixel, a soft cap on the push (`tanh`, 2500 px/s²) with a stronger coupling (0.5) and a reference length (150 px, so
  short ropes do not snap to the cap), the trolley's peak push ≤ 6000 px/s² on long runs (`hoistTrolleyA`), damping 4.6
  (≈ ζ 0.5). Sweep over 784 taps (8 viewports × 4 ages × 2 seeds): peak mean 0.106, p90 0.195, max 0.268 rad; send mean 1.21 s,
  p90 1.33 s; timeout 0.1 %.
- Gravity fall: Koko's spring steering (ω 10, ζ 0.9) still arrived up to 4 px outside ±0.18·LW on short drops released far off
  centre (the land clamp then snapped it) → guided steering towards the contact time (`fallSteer 14`): max contact offset 0.045·LW.
- Beam: DESIGN's "under the bubble / HUD" left too little rope on landscape phones with tall towers → the beam rises as far as
  needed (never above `ins.top + 10`); on iPhone landscape at ages 5+ it sits at the very top (24 px clearance, behind the HUD
  on the right).

## Integration notes for the lead (updated for the seesaw, 2026-12-17)
What render.js / main.js (and the voice / art owners) must use — everything below is live in `world.js` / `weather.js` now.

**main.js**
1. Wind loop: every frame call **`weather.setWind(world.wind)`** (signed −1 … 1: the breeze-surprise gust) and keep
   `world.setBreeze(weather.ambient.wind)`. `ambient.wind` is now calm (0.025–0.05) unless the breeze surprise blows; there is no
   "breezy" mood any more (mood 1 = noon). `weather.surfaceY` / `weather.mimo` are accepted but unused (harmless to keep setting).
2. Events to handle (sound / juice): **`pad`** (soft woven thud), **`cocoFall`** (leafy rustle), **`thunk`** (coconut THUNK,
   `impact`), **`launch`** (boing / whee; DESIGN §6: speak `seesaw[]` "Boing! Up it flies!" only on the FIRST send of a session),
   **`cocoGrow`** (tiny pop), **`dealLand`**, **`superHop`**, **`grabMango`**, **`hopLand`**, **`munch`**. `land.sand === true`:
   sand puff (`weather.burst(x, y, {kind: 'sand'})` or render's own). **Never emitted: `hook`, `creak`, `hookOpen`, `bubblePop`,
   `trail`, `blow`.**
3. `p.sound` asks carry `params = {animal, sound}` with sound ids `heehaw | hoot | maa | ribbit | quack` (camel, fox, tortoise
   never asked by sound) — i18n must say "Who says hee-haw?" / VI "hí ha" etc. from the id.
4. Speed mode / pause: unchanged (`update(dt)` with any dt; the seesaw, coconut, palm sway, hop and robin are all sub-stepped).

**render.js**
1. **Seesaw + palm** (§2, §3, §5): remove the beam / trolley / rope / hook drawing (`_beam`, `_hoist*`, `TROLLEY`). Draw order:
   far → mid → **palm** (`palmPose()`, behind everything of the round) → ground → rock + tower → **seesaw** (`drawSeesaw` at the pivot
   top) → **coconut** (`seesawPose().coco`) → resting pieces → the block on the seesaw / in flight (z 4) → … The palm's fronds reach
   over the tower column behind it (they are background). `layout.seesaw.padBox` / `box` / `layout.palm.box` are the footprints.
2. Landscape tray: row 2 slabs can sit right over the seesaw's pad end (a block on the pad passes ≥ 6 px under them).
3. (old note about the beam under the HUD: obsolete.)
4. Mimo: `world.mimoJump(alpha)` → offsets about the feet; draw `mimo_jump.svg` for `state === 'air'` and while `mimo.mood ===
   'jump'` (that also covers the 0.1 s landing squash before the munch); `mimo_blow.svg` = munching (mood `blow`). `world.mimoPaw()`
   gives the paw point if you want sparkles there.
5. Mango: `mangoPose()` now has `rot` (the toss spin / Mimo's lean) and returns **null after `munch`** (eaten). Cloud:
   `cloudPose()` (anchor (100, 30) of `env/cloud_ride.svg`); `goal.driftY` (= the old `swimY`, still set).
6. Robin: `bird.flap ≥ 0.5 → bird_up.svg`; **`bird.peck` 0..1 is NOT in `bird.rot`** (render dips it, as `_robin` already does);
   `bird.aside` 0..1 (fluttering aside, wings beating); `bird.puff` is always 0. `birdHit()` only in `in` / `sit`.
7. Weather fields (all in `weather.ambient`): `skyTop/skyMid/skyBottom`, `tint` (rgba string | null), `dark` (= `darkness`, ≤ 0.30
   at night: scenery only), `sun, sunX, sunY, sunTint`, `moon, moonX, moonY`, `stars` 0..1, `windowGlow` 0..1, `cloudTint` (hex |
   null; tint `cloud_a/b/c`), `wind`, `windDir`, `gust`, `rainbow` 0, `rain` 0, `env/envFrom/envMix` (layer names
   `morning|noon|sunset|night`). `weather.night` 0..1. Particles: `kind ∈ Weather.KINDS = sparkle, dew, pollen, petal, leaf, fluff,
   firefly, puff, dust, confetti_a, confetti_b, pstar, butterfly` (DESIGN §4.3 names; `pstar` → `particles/star.svg`); `layer` adds
   **`'sky'`** (night stars: draw right after the sky gradient, before the far hills); `flipX` is now a boolean; `glow` 0..1
   (fireflies, golden motes: soft additive halo ≈ 3·s); `flap` 0..1 on butterflies (squash the width by 0.35 + 0.65·flap).
   Clouds: `{kind 'a'|'b'|'c', x, y, s, alpha}` (no `'rain'` kind any more).
8. Bursts available from `weather.burst(x, y, {kind, n, tint})`: `confetti`, `sprinkles` (petal confetti), `hay` (= `puff` +
   `dust`), `puff`, `dust`, `petals`, `leaves`, `butterflies`, `sparkle`, `stars`; `party()` = petal confetti + sparkles.

**This sprint — CONFIG removed**: every `hoist*`, `hook*`, `beam*`, `rope*`, `park*`, `trackOmega` key. **New**: `seesaw*`, `rockHalf`,
`standDy`, `mimoGapPort`, `hop{Time, V, Apex}`, `coco*`, `palm*`, `launch*`, `flipEnd`, `plank*`, `dipKick`, `snapKick`, `snapHold`,
`sendMax` (§4). **Farm sprint — CONFIG names removed / renamed** (none are read by render.js / main.js today except `introTime`, unchanged): removed `gWater,
vTerm, sendTime, sendApex, sendApexPx, sendRock, bubbleIn, trailEvery, rockA, rockHz, rockNear, sinkSway, sinkSwayHz, fallOmega,
fallZeta, homeDriftV, homeDriftMin, homeDriftRock, dealSink, dealFrom, dealRock, dealSway, dealFade, dealSquash, outBuoy, tossApex,
blowKick, clearBuoy, clearVt, clearDrift, birdPuffIn, birdHoverDy`; renamed `jellyAway → cloudAway`, `jellyUp → cloudUp`,
`blowAfter → hopAfter`, `birdSit → birdStay`; new: the `hoist*` / `hook*` / `beam*` / `rope*` / `hop*` / `bird{SitDx, FeetDy, Peck,
Aside*}` / `clear{Spin, Slide}` / `fallSteer` / `parkTime` / `trackOmega` / `mangoHeldDy` / `munchAfter` keys (§4);
`moodTime.blow 1.2`, `moodTime.jump`. `doneMax 7 → 9`.

**Other owners**
- Character artist B (`block_art.js`): `OT.PALETTE.purple` is now DESIGN's `#8E44AD / #6840A8 / #D2BDF3`.
- Lead: this fork has no `.gitignore`; copy `../octopus-reef-tower/.gitignore` (ignores `tests/sim/out/*.json`).

## 11. Fixes after the farm QA / playtest round (2026-12-13 — history; hoist rows superseded by the seesaw)
| change | where | numbers |
|---|---|---|
| a still press of any length on a crate = tap to send (no more `grab > miss` for a 0.4–1 s press) | `world.pointerUp` | `tapMovePx 24`; `tapTime 0.35` only for grab vs tap |
| a lifted crate let go beside the tower → the hoist sends it | `world.pointerUp` | `liftSend 0.6` (× LH above its slot, above `groundY`) |
| the parked trolley / hook keeps off the golden mango + cloud; rope + hook drawn behind cloud, mango and tower | `world._parkHoist` (also after `back`, after a re-layout), `render._game` | `parkGoalHalfW 80`, `parkClear 50` |
| flick tilt reset when the hook takes the crate | `world._stepHoist` reach / `_hoistHook` | tilt gone by ½ reach; max swing on the rope 0.275 rad (was 0.350 incl. the drag tilt) |
| visible portrait swing | `CONFIG` | `hoistCouple 0.5 → 0.75`, `hoistLref 150 → 280`; unit: peak mean 0.129, max 0.269, long landscape runs 0.206; send → land mean 1.32 s |
| crates per tower | `content.js BLOCKS` | see §7 |
| portrait beam below the bubble | `beamFor` | `beamGapBubble 36` |
| butterflies stay visible | `world` flowers (`free` pose), `block_art` (yellow wings, 1.6×) | `outTimeC 0.4 → 1.2` |
| Talk retry | `world.talkRetry`, main, ui | `talkRetryWait 1.6`, `talkRetryAfter 1.4` |
| no identical tower in a chapter | `content.makeRound(avoidRounds)`, `roundSig` | ≤ 60 retries |

## 12. Seesaw tuning log (2026-12-17)
- First cut (hop 0.30–0.40 s, coconut 0.38 s, launch apex 50 px): tap → land mean 1.61 s, **max 1.76 s** (> 1.7). Snappier hop
  (0.28–0.36 s, solved gravity), coconut 0.35 s (`palmFall`), apex 35 px → mean 1.53 s, max 1.69 s.
- Layout v1 kept the portrait tower at 0.58·W: a block on the pad would end 40 px off the right edge → the tower moves left just
  enough. The empty plank first poked 3 px into the drop zone in portrait → it steps down from the rock's foot (≤ the tray top − 6).
- Landscape iPads (960 / 1036 / 1080 wide) at ages 6–7 could not fit 4 choices in 2 rows right of the seesaw → S shrinks
  (94 / 108 / 102); a 3rd tray row was the alternative (rejected: a second "tower" of floating slabs).
- The flying block's spin: `p.rot` jumps −2π → 0 at 75 % of the flight with `_prot` shifted by 2π in the same sub-step, so the
  interpolated angle never spins backwards for one frame (unit-checked: |rot − _prot| < 0.35 every sub-step).
- The coconut rides the plank as a moving line (contact + restitution 0.35, friction): after the snap it sits on the low coconut
  end, then the plank tips back and it rolls down the plank to the pad end, drops onto the sand and fades (portrait: it rolls off
  the right edge). Gone ≈ 1.6 s after the thunk; the next ask's blocks drop in at ≈ 0.15 s after the landing, so the last 0.3 s of
  the fade can overlap the tray's first slot in landscape (alpha < 0.3 there).

## 13. Post-QA tuning (2026-12-17)
`cocoDelay 0`, `hopTime [0.26, 0.32]`, `nextDealDelay 0.05`, `dealFallTime 0.40`, `chapterBudget 102` (playtest),
`hopTimeOver 0.38` — a hop whose path crosses the tower column peaks above the tower top (visual QA P1-1),
`cocoMinR 0.17` — coconut radius ≥ 0.17·LH (visual QA P1-2), a raised row-2 block brought ≥ LW closer to the tower also counts as lifted
for the beside-the-tower send (functional QA P2-1).
