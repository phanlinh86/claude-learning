# Momo's Farm Tower — Mechanics (`BT.CONFIG`, layout, motion, events, playtest tuning)

Owner: mechanics engineer. Code: `game/js/{rng,content,world,weather,bot}.js`. Contract: `docs/DESIGN.md` §1, §2, §5.1–5.5.
Fork of Pip's Reef Tower (`DESIGN_REEF.md`), which was a fork of Koko's cake (`../koala-candy-cake/docs/MECHANICS.md`).
Everything not listed here works as in those two (Koko's tuned numbers were kept unless named).
Tests: `node tests/unit/run.js` (58 tests, ≈ 75 s, of which ≈ 50 s is the 1 000-session "never falls" test;
`node tests/unit/run.js <name part>` runs a subset). Sims (report-only, `tests/sim/`): `node tests/sim/hs_playtest.js [--n 20]
[--ages 3,4,5,7] [--models typical,dragger,…] [--jobs 2] [--config '{…}'] [--tag x]` (→ `tests/sim/out/hs_<tag>.md`),
`node tests/sim/determinism.js`, `node tests/sim/content_stats.js`, `node tests/sim/layout_check.js`, `hs_pt2.js` / `hs_pt3.js` /
`hs_designer.js` (voice models), `hs_browser*.js` (the real page). JSON reports should be git-ignored (copy
`../octopus-reef-tower/.gitignore` — this fork has none yet).

## 0. What changed versus Pip's Reef Tower (API summary)
| Pip (reef) | Momo (farm) | note |
|---|---|---|
| bubble lift: `piece.bubble`, events `bubblePop`, `trail` | **BARN HOIST**: `layout.beam`, `w.hoist`, `w.hoistPose(alpha)`, `piece.hoist`; events **`hook`, `creak`, `hookOpen`** | `bubblePop` / `trail` are never emitted; `piece.bubble` stays 0 |
| sinking (gWater 900, terminal 420, leaf rocking) | **real gravity g 2600**, no drag; x guided onto the top (`fallSteer`) | Koko's numbers |
| plonk sy 0.82, ζ 0.35, sway k 14 / c 1.9 | **wooden clonk sy 0.90 (`landSquash 0.10`), ω 22, ζ 0.45**, crate below 0.04; **Koko's sway k 26 / c 3.2**, breeze torque 0.33 | |
| `land {…, sand: true}` | `land {…, hay: true}` | render: hay-dust puff |
| deal: drift down 300 px | **crates drop in from above the screen** (Koko: reach the slot in 0.45 s, one bounce 0.28), event **`dealLand`** at the first touch | |
| wrong: watery Hermite drift home | **ballistic hop home** (Koko, `gHome 2600`); home ≤ 2.03 s after the tap | |
| `blow` (Momo blows bubbles) | **SUPER HOP**: `superHop` → `grabCarrot` → `hopLand` → **`munch`** (`blow` is never emitted) | `w.momoHop`, `w.momoJump()`, `w.momoPaw()` |
| starfish on a jellyfish, `goal.swimY` | golden carrot on a cloud: `goal.driftY` (= `swimY`, kept), `cloudAway / cloudUp`; goal states `float → drop → on → toss → held`, `goal = null` after `munch` | `jellyPose` kept as alias of `cloudPose` |
| clear: blocks float up in bubbles | **crates hop off to the right (top first), land on the grass, settle on a face, slide out** | |
| bird fish hovers beside the top, puffs up | **robin sits ON the top crate**, pecks, flutters aside while a crate comes down; tap → loop + off right | `bird.peck`, `bird.aside`; `puff` stays 0 |
| sea animals + clue ids | farm animals + **sound ids** (`p.sound` "Who says moo?") | `CLUE_AVOID = {}` |
| weather sunny / breezy / rain / rainbow (water) | **morning / noon / sunset / night** (time of day) | see §8 |

## 1. Conventions — as Koko
Logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise; screen = world. `update(dt)` runs fixed sub-steps of
`CONFIG.step = 1/120 s`; pieces / flying crates / bird / hoist / hop store `_p*` at each sub-step start, render interpolates with
`w.alpha` (the pose helpers do it). Content, layout, surprise timing use the seeded `BT.RNG`; cosmetic randomness a second
seeded generator. Same seed + inputs on the same sub-steps → same events at any frame size (`tests/sim/determinism.js`:
all same; the unit test replays at 1/120 and 1/60).

## 2. Public API (`BT.World`) — as Reef, plus
- `hoistPose(alpha)` → `{x, y (rope top at the trolley = beam.anchorY), hx, hy (rope end = top of the hook), rot (rope angle,
  same sign as piece.rot), ropeLen, open 0..1, phase, pieceId, beam}`.
- `momoJump(alpha)` → `{dx, dy, rot, sx, sy, state}` (zeros + `state: null` when idle); `momoPaw(alpha)` → `{x, y}` (the paw
  point of `momo_jump.svg`, art (230, 40) = feet + (0.2·h, −0.88·h)).
- `cloudPose(alpha)` (alias `jellyPose`), `carrotPose(alpha)` (now with `rot`), `flowerPose(j)`, `blockPose(i)`, `towerTop()`,
  `dropPoint()`, `pieceHit()`, `momoHit()`, `momoMouth()`, `birdHit()` → `{x, y, r: 64}` (only `in` / `sit`), `birdPos()`.
- `w.hoist = {x, vx, ax, y, ropeLen, hookOpen 0..1, pieceId | null, phase: null | 'reach' | 'reel' | 'let' | 'back', th, om, rot, …}`
  — one hoist; while it holds a crate every other piece is locked (phase `drop`).
- `piece.hoist = {phase, t, tx, ty, L, th, om, x0, y0, rot0}` while `state === 'lift'`.
- `w.momoHop = {state: 'crouch' | 'air' | 'land', t, dx, dy, rot, sx, sy, H, tUp, …} | null`.
- `w.bird = {x, y, t, state: in | sit | loop | away, flip, flap 0..1, rot, peck 0..1, aside 0..1, puff 0, lx, ly}`.

## 3. Layout — as Reef, plus the beam
| key | value |
|---|---|
| `S`, `LW × LH`, `tower`, `drop`, `goal`, `momo`, `bubble`, `hud`, `slots`, `flowerH` | unchanged (age 4 at 1280×720: 139 × 99) |
| **`beam`** | `{y, x0, x1, anchorY}`: `y` = just under the HUD (`hud bottom + 6`) — or under the speech bubble when the bubble spans the trolley's run: `bubble bottom + 6` in landscape, **`bubble bottom + 36` in portrait** (`beamGapBubble`: the whole beam + trolley, ±19 px, shows below a 2-line bubble; visual QA P2-1) — but never lower than `baseTop − (maxN−1)·LH − hoistClear − LH − hoistHook·LH − ropeMin − 34` (a crate on the shortest rope clears the tallest-but-one tower by 30 px) and never above `ins.top + 10`. `x0 = ins.left + 40`, `x1 = W − ins.right − 40`, `anchorY = y + 34` (rope top). Age 4: 1280×720 → y 82; iPad 960×720 → 82; iPad 720×1036 + insets → 199; iPhone 720×1561 + notch → 356 (bubble bottom 320); iPhone landscape + notch → 44 (ages 5+: 10, clearance 24 px) |
Unit-checked on 19 viewports × 5 ages (beam span, every slot reachable, clearance, not lower than needed).

## 4. Motion — every number is in `BT.CONFIG`
| what | how | numbers |
|---|---|---|
| **tap vs drag** | a press on a free crate in an open ask that **never moved ≥ 24 px is a TAP however long it was held** (up to `stillTime 6`, where `stillDrag` cancels it) = an answer → `_send` (the hoist). `tapTime 0.35` only decides grab vs tap while the finger is down (≥ 0.35 s: `grab`, the name is said, the crate lifts) and what counts as a tap on the grass / on Momo. `tapPiece.slow` = held ≥ 0.35 s (functional QA P1-1). A drag released outside the drop zone but **lifted ≥ 0.6·LH above its slot and above the ground** is sent with the hoist (`drop {via: 'beside'}`, a wrong crate = a normal wrong answer); lower → `miss`, a quiet hop home (QA P2-1) | `tapMovePx 24`, `tapTime 0.35`, `liftSend 0.6` |
| **hoist: reach** | the trolley rolls (min-jerk) from where it is to above the crate while the hook drops on its rope (min-jerk) to the crate's top; T = clamp(0.24 + max(|dx|, |dy|)/4500, 0.24, 0.42). The crate waits in its slot (or where a drag let it go, straightening up). The empty hook is its own little pendulum (`hookCouple 0.2`), its swing faded out by the end of reach → event **`hook {pieceId, x, y (crate top)}`** + **`creak {pieceId, x}`** | `hoistReach [0.24, 0.42]`, `hoistReachV 4500` |
| **hoist: reel** | the rope shortens (ease-out, T = clamp(0.30 + |ΔL|/2600, 0.30, 0.62)) until the crate's centre hangs at `max(dropPoint().y, anchorY + ropeMin + hook + bh/2)`; after 0.06 s the trolley runs (min-jerk) to the tower's resting top x (`_hoistDrop()`, the sway is left to the fall), T = clamp(max(0.40 + D/1700, √(5.77·D/6000)), 0.40, 0.80) — the second term keeps the trolley's peak push ≤ 6000 px/s² on long runs. The crate + hook + rope are one rigid **damped pendulum** of length L (pivot = rope top): **φ'' = −(g/L)·sin φ + 0.75·(a/max(L, 280))·cos φ − 4.6·φ'**, `a = 2500·tanh(a_trolley/2500)` (the rope's give, a soft cap), `piece.rot = φ` (cap ±0.35), φ > 0 = the crate swings LEFT (behind a trolley rolling right). The rope-length (L') term is left out (the winch damps it) | `hoistCouple 0.75` (was 0.5), `hoistPushMax 2500`, `hoistLref 280` (was 150; playtest 2a: portrait swings read, landscape stays calm), `hoistDamp 4.6`, `hoistMaxRot 0.35`, `hoistTravel [0.40, 0.80]`, `hoistTravelV 1700`, `hoistTrolleyA 6000`, `hoistTravelDelay 0.06`, `hoistReel [0.30, 0.62]`, `hoistReelV 2600`, `hookClose 0.08` |
| **hoist: let / back** | when the reel is done, the trolley is within 4 px of the drop x and |φ| < 0.08 — or 1.6 s after the tap — the hook opens (**`hookOpen {pieceId, x, y}`**, `hookOpen` 0 → 1 in 0.12 s), the crate keeps its velocity and falls (below); the empty hook keeps swinging on its rope and reels up to the beam in 0.3 s (`phase null`). As soon as the empty hook is back up (and between asks) the trolley parks (0.8 s min-jerk) over the middle of the tray — but **never over the goal box**: ≥ max(LW/2, 80) + 50 px off the tower axis, on the tray's side when the beam has room (visual QA P1-1: the parked hook covered the carrot in landscape). The flick's drag tilt settles in the first half of `reach`; the hook always takes an upright crate (`p.rot = 0` at `hook`) | `hoistLetX 4`, `hoistLetTh 0.08`, `hoistMax 1.6`, `hookOpenTime 0.12`, `hoistBack 0.3`, `parkTime 0.8`, `parkGoalHalfW 80`, `parkClear 50`, `trackOmega 14` |
| **hoist numbers** | unit, 12 taps on 4 viewports × 3 ages: tap → land **mean 1.30 s, max 1.42 s**; 323 hoists over 19 viewports × 4 ages: peak swing mean 0.10 rad, **max 0.27**; long landscape runs (> 300 px) **mean 0.18 rad** (portrait runs are short with a long rope → a gentle sway ≤ 0.08); always |φ| < 0.08 at the release except the rare 1.6 s timeout (0.1 % in the tuning sweep) | |
| **fall** (`_fall`) | gravity g 2600, no drag; x guided: `vx += ((top.x + fallOff − x)/t_contact − vx)·min(1, 14·h)` with `t_contact` from the remaining gap, so it arrives over its spot just at the contact; `fallOff` = release offset clamped ± 0.18·LW; rotation `×e^(−8h)`. A drag released over the drop zone falls from rest (`vx × 0.4`, downward vy dropped); a drag let go beside / below the top → the hoist takes it from mid-air. `impact = vy/1600` | `g 2600`, `fallSteer 14`, `landWithin 0.18`, `fallRotRate 8`; 418 landings over every viewport × age: contact ≤ 0.045·LW off |
| **landing** | wooden clonk: `sy 0.90` → a tiny overshoot (≤ 1.03) → settled in < 0.4 s (ω 22, ζ 0.45); the crates below give `0.04·(1 − 0.25·depth)·(0.5 + 0.5·impact)`; Koko's sway kick (swayRoom 0.1); `land {…, hay: true}` | `landSquash 0.10`, `squashOmega 22`, `squashZeta 0.45`, `belowSquash 0.04` |
| **wrong bonk** | hoisted the same way, lands on the top edge: restitution 0.45 up, 260 px/s towards its home side, spin 7 rad/s (g 2600 until it stops rising), then Koko's ballistic hop home (`gHome 2600`, apex 6 px); sway kick −0.025·(0.5 + impact); `wrong`, lock 1.3 s | unit: 209 wrong taps over every viewport × age: home ≤ 2.03 s after the tap (`homeBy 2.4`) |
| **tower sway** | Koko: `θ'' = −26θ − 3.2ω + τ` (0.81 Hz, ζ 0.31; Momo `hold` ×1.5 stiffer, ×3 damping); caps |θ| ≤ 0.12, kicks limited to the 0.1 rad room. A 0.1 rad kick settles in 1–2.5 s. The tower never falls | 1 000 random sessions: 4 521 towers, max |θ| 0.104, centre ≤ 0.12·baseW |
| **farm breeze** `setBreeze(v)` | torque `0.33·v·(0.75 sin 2π·0.30 t + 0.25 sin(2π·0.19 t + 1))` → steady ≈ 0.015 rad at v = 1 (bound 0.02) | `breezeTorque 0.33` |
| **deal** | Koko: each crate starts above the screen (y = −bh, rot ± 0.2) and falls with `gIn = max(g, 2·dist/0.45²)` (reaches its slot in ≈ 0.45 s), squash `0.10·clamp(v/1800, 0.3, 1.4)`, one bounce at 0.28 of the speed (then g), stagger 0.08 s; event **`dealLand {pieceId, x, y, impact}`** at the first touch (one per crate). Ask gate unchanged (Reef P1-1) | `dealFallTime 0.45`, `dealBounce 0.28`, `dealStagger 0.08`, `dealDelay 0.35`, `dealSettle 0.08` |
| **out** | the unchosen crates hop away (Koko: 180–320 px/s sideways, −360 px/s up, g) and fade in 0.35 s | `outVx`, `outVy`, `outTime` |
| **goal** | cloud + carrot float in (ω 7, ζ 0.7), bob ± 4 px at 1.1 Hz; `goal.pulse` still computed (unused) | |
| **done** | `towerDone` → 0.15 s **`carrot`** (the carrot hops 320 px/s up, falls with g onto its spot on the top (+0.28·LW); the cloud drifts up 340 px and fades in 1 s: `goal.driftY`, `cloudA`) → **`carrotOn`** → **`count {i}`** from 0.65 s every 0.45 s → +0.3 s **SUPER HOP** (below) → **`munch`** 0.1 s after landing → +0.35 s **`flowersOut`** (the sunflowers turn into yellow butterflies and fly up over `outTimeC 1.2 s`, free of the crates, so they stay visible while the crates clear) → +0.3 s **`sprinkles`** (main delays the petal confetti by 0.7 s, after the butterflies) → +0.4 s **`roundDone`**. Measured towerDone → roundDone: n = 2 **3.3 s**, n = 3 **4.0 s** (≈ +0.6 s per crate: count step + a higher hop), n = 5 ≈ 5.2 s; `doneMax 9` safety | `carrotAt`, `countAt`, `countStep`, `hopAfter 0.3`, `munchAfter 0.1`, `outAfter 0.35`, `outTimeC 1.2` (was 0.4), `sprinklesAfter 0.3`, `roundDoneAfter 0.4` |
| **SUPER HOP** | event **`superHop {x, y (feet), tx, ty (paw at the apex), H, tUp}`**; `crouch` 0.25 s (spring to sy 0.85) → `air`: launch from the feet anchor straight into a ballistic arc (g 2600) to the apex: feet x = `towerTop().x − LW/2 − 60` (beside the top crate: the body never over a crate), paws 36 px over the top surface; H = max(70, feet − apex) (age 4: 135 px for a 3-crate tower, tUp ≈ 0.32 s), tUp = √(2H/g); the squash spring overshoots into a take-off stretch (sy ≈ 1.05); lean +0.12 rad rising. At the launch the carrot pops off the top (`goal.state 'toss'`) on an analytic ballistic arc timed to arrive in the paws exactly at the apex → **`grabCarrot {x, y}`** (`goal.state 'held'`: `carrotPose` = `momoPaw()` + (0, 30), rotated with Momo) → she falls back to the feet anchor (same g, the sideways motion reversed: a kick off the tower side), lean −0.07 → `land` (squash sy 0.80, spring back ω 16 ζ 0.4, done after 0.45 s) + **`hopLand {x, y}`** → `munch` (`goal = null`, mood `blow` 1.2 s). `momo.mood = 'jump'` from the take-off until the munch | `hopCrouch 0.25`, `hopCrouchSy 0.85`, `hopSide 60`, `hopAbove 36`, `hopMin 70`, `hopPawX 0.2`, `hopPawY 0.88`, `hopLean 0.12`, `hopLandSy 0.80`, `hopOmega 16`, `hopZeta 0.4`, `hopSettle 0.45`, `carrotHeldDy 30`; unit: the paws reach the carrot at the apex (≤ 30 px — measured 0) |
| **flowers** | unchanged (Reef visual P2-1): sunflower i hangs on crate i's LEFT side; `out` 0 → 1 in 0.4 s after `flowersOut` (render: butterflies) | |
| **clear** | top first, 0.1 s apart (`clearBlock {i, x, y}`): each crate hops off to the right (vy −520, vx = 1.2·(W + LW − x)/0.95, tipping forward 2–4 rad/s), lands on the grass (centre at groundY − bh/2), settles flat on its nearest face and slides on (×0.35 per s) until it is past the right edge (or 0.95 s, fading in the last 0.25 s) | `clearStagger 0.1`, `clearTime 0.95`, `clearVy −520`, `clearSpin [2, 4]`, `clearSlide 0.35`, `clearFade 0.25` |
| **robin** | from the 2nd ask, 0.3–0.8 s after it: flies in from `W + 70` on a wavy flapping path (1.2 s) and lands ON the top crate: centre = the top surface point at `−0.15·LW` + 34 px up (feet on the crate), leaning with the sway; bobs, pecks every 1.0–2.2 s (`peck` 0..1 over 0.35 s). While a crate is on its way (hoist `reel`, a falling / bouncing crate, a crate dragged over the top) it flutters aside (`aside` 0 → 1 spring ω 10 ζ 0.85: to `top.x + 0.5·LW + 56`, 40 px higher, a 28 px hop arc, wings beating) and hops back onto the NEW top. Leaves after `birdStay 4` s (flies off right, rising). Tap (r 64, `in` / `sit`) → `birdTap`, `loop` 1.4 s: one loop of 46 px above its spot (rot = the loop angle, nose first), wings beating, then off right. Once per surprise tower | `birdDelay [0.3, 0.8]`, `birdIn 1.2`, `birdStay 4`, `birdLoop 1.4`, `birdLoopR 46`, `birdSpin [0.3, 1.05]`, `birdSitDx −0.15`, `birdFeetDy 34`, `birdPeck [1.0, 2.2]`, `birdAsideDx 0.5`, `birdAsidePx 56`, `birdAsideDy 40` |
| **unchanged** | hint (tapping ghost hand), idle nudges 12 → ×1.5 → 30 s, Momo pokes, tower tap / grace assists, stars, errorless fade, ask gate, Talk, chapter limits, gust + Momo `hold` | |

**Resize / rotation mid-round** (unit-tested): as Reef, plus a hoisted crate lets go at once (`hookOpen`; right → it is on the tower
(`land`), wrong → `wrong` and it is home) and the hoist resets (idle, empty, rope in, trolley clamped to the new beam); a super hop
ends at once (Momo on her feet; `grabCarrot` (if missed) + `munch` follow once, the carrot is eaten); the robin is removed.

## 5. Renderer contract (objects)
- `piece` as Reef (`state` adds nothing new; `lift` = on the hook). A hoisted crate is a normal piece at z 4 (`piece.rot = φ`).
- Hoist: see the world.js header and §2; draw the beam → trolley (rope leaves it at (40, 52) of 80×60, at `(x, y)`) → rope line →
  `BlockArt.drawHook(ctx, LH/99, open)` at `(hx, hy)` rotated `rot` → the hooked crate (as a piece). **The hook art's length must
  be `hoistHook·LH = 0.30·LH`** (rope end → hook tip on the crate top) for the hook to touch the crate.
- Momo: draw at `layout.momo + (dx, dy)` rotated `rot` and scaled `(sx, sy)` about the feet; `momo_jump.svg` while
  `momoJump().state === 'air'` and while `momo.mood === 'jump'` (until the munch); then `momo.mood` as usual (`blow` = munching).
- Carrot: `carrotPose()` (null after `munch`); rotate by `rot`.
- Robin: `bird.svg` / `bird_up.svg` (flap ≥ 0.5), mirrored when `flip > 0`, rotated `rot`, forward dip by `peck` (render).

## 6. Events (all carry `type`)
| event | fields | when |
|---|---|---|
| `session`, `level`, `round` (`surprise: 'breeze' / 'bird' / null`), `deal`, `ask` (+ `waited`) | as Reef | |
| **`dealLand`** | `pieceId, x, y (bottom), impact 0..1` | a dealt crate first touches its slot (soft thud) |
| `grab`, `tapPiece`, `drop`, `miss`, `stack`, `wrong`, `locked`, `hint`, `idle`, `stillDrag`, `fadeWrong`, `pokeMomo` | as Reef | |
| **`hook`** | `pieceId, x, y (crate top)` | the hook clicks onto the crate |
| **`creak`** | `pieceId, x` | the reel starts (rope / winch creak; once per hoist) |
| **`hookOpen`** | `pieceId, x, y` | the hook lets go (also on a re-layout mid-hoist) |
| `land` | `pieceId, n, impact 0..1, x, y (contact), right, hay: true` | the right crate clonks onto the top |
| `towerDone`, `carrot`, `carrotOn`, `count` | as Reef | |
| **`superHop`** | `x, y (feet), tx, ty (paws at the apex), H, tUp` | Momo crouches for the leap |
| **`grabCarrot`** | `x, y` | the paws catch the carrot (the apex) |
| **`hopLand`** | `x, y (feet)` | back on the ground (thud) |
| **`munch`** | `x, y (Momo's mouth)` | munch munch — the carrot is eaten |
| `flowersOut`, `sprinkles`, `roundDone`, `clearBlock`, `gust`, `talk*`, `levelDone`, `sessionDone`, `bird`, `birdTap` | as Reef | |
| **`talkRetry`** | `choiceId` | after a WRONG Talk answer the child tapped the glowing right one (`world.talkRetry(id)`, once; "Yes!", no star). A wrong answer waits `talkAfterAnswer + talkRetryWait` (1.6 + 1.6 s); after the retry tap 1.4 s (`talkRetryAfter`) to `levelDone` |
Never emitted: `bubblePop`, `trail`, `blow`, `cherry`, `cherryOn`, `candlesOut`, `bee`, `beeTap`, `pokeKoko`, `monkey`, `bananas`, `bloom`,
`butterfly`, `pokeLulu` (unit-checked).

## 7. Content (`BT.Content`, DESIGN §5.1)
- `BT.ANIMALS = ['cow', 'pig', 'sheep', 'duck', 'hen', 'horse', 'goat', 'cat']` (sprite `animal_<x>`).
- `BT.ANIMAL_SOUND = { cow: 'moo', pig: 'oink', sheep: 'baa', duck: 'quack', hen: 'cluck', horse: 'neigh', cat: 'meow', goat: null }` —
  sound ids for `p.sound` (`params = {animal, sound}`), from round 3 at age ≥ 4, every 2nd ask (≈ 50 %). Every sound belongs to one
  animal, so `BT.CLUE_AVOID = {}` (validate() still honours the table); the goat is never asked by sound but can be a distractor.
- `BT.WORDS`: en cow C, pig P, sheep S, duck D, hen H, horse H, goat G, cat C; vi bò B, heo H, cừu C, vịt V, gà G, ngựa N, dê D, mèo M
  (8 different initials). Every crate of one choice set has a different initial; validate() checks it (en cow / cat and hen / horse
  are never in one set).
- `BT.PALETTE.purple` now matches DESIGN §3: `#8E44AD / #6840A8 / #D2BDF3` (was `#5E2A78 / #C9A0DC`).
- **Crates per tower (playtest 2b, `BLOCKS`)**: age 3 `[1, 2, 2, 3]`, 4 `[1, 2, 3, 4]`, 5 `[2, 2, 3, 4]`, 6–7 `[3, 3, 4, 4]` (was
  `[2,2,3,3] / [2,2,3,4] / [3,3,4,5] / [3,4,4,5]`): a 1-crate warm-up, and the 4th tower now fits the chapter budget (skipped
  66 / 67 / 99 / 82 / 51 % → 15 / 53 / 28 / 34 / 12 % in the voice-on sim). `maxBlocks` is 4 at every age (the layout leaves more sky).
- **No identical tower twice in a chapter**: `makeRound(…, {avoidRounds})` retries against `roundSig()` (prompt + params + set of
  choices per ask) of the chapter's earlier towers (the world keeps `_chapSigs`, reset per chapter; falls back after 60 tries).
- Everything else unchanged (choices, colour-blind rules, count-up, size, letters, arithmetic, Talk); the
  66 000-round self-check runs in the unit suite.

## 8. Weather (`BT.Weather`, DESIGN §5.3) — time of day
Moods `0 morning, 1 noon, 2 sunset, 3 night` (`Weather.NAMES`); logic from `../giraffe-jungle-tower` (crossfade 2.5 s, ramps,
`setNight` starry finale), API and particle fields kept from the reef (`setWeather` = `setMood`, `update`, `burst`, `party`,
`particles[] {kind, x, y, rot, s, a, tint, layer, flipX}`, `clouds[] {kind, x, y, s, alpha}`, `resize`, `groundY`, `momo`, `surfaceY`).
| mood | sky top → bottom | sun (x, y of screen) | other ambient | particles (ambient cap 80, all ≤ 120) |
|---|---|---|---|---|
| 0 morning | `#AEDCF2 → #FCE9D2` | 0.85 at (0.18, 0.26) low-left, `sunTint #FFE7B0` | tint peach 0.05, cloudTint `#FFF1E6` | 12 `dew` glints low over the grass, 3 `butterfly`, 6 `pollen` |
| 1 noon | `#8CCBF0 → #E6F5FB` | 1 at (0.55, 0.07) high | no tint, white clouds (`cloudTint null`) | 12 `pollen`, 4 `butterfly`, 5 `leaf` twirling down |
| 2 sunset | `#F5A47C → #FCE0A8` | 0.8 at (0.84, 0.30) low-right, `sunTint #FFB27A` | dark 0.06, tint warm 0.10, `windowGlow 0.7`, moon 0.1 | 10 dandelion `fluff` rising, 10 golden motes (`pollen`, gold tint, `glow 0.5`) |
| 3 night | `#1E2A52 → #4A5A8C` | 0 | **dark 0.26** (≤ 0.30), tint blue 0.08, `moon 1` at (0.78, 0.12), `stars 1`, `windowGlow 1`, cloudTint `#7E8AB8` | 26 `pstar` on layer **`'sky'`**, 20 `firefly` (12 front, 8 back) rising from the grass, wandering, blinking (`glow`) |
- `ambient = {skyTop, skyBottom, skyMid, tint, dark (= darkness), sun, sunX, sunY, sunTint, moon, moonX, moonY, stars, windowGlow,
  cloudTint, wind, windDir, gust, rain 0, rainbow 0, cloudSpeed, mood, moodIndex, env, envFrom, envMix}`; `wx.night` 0..1.
- Wind is calm (0.025–0.05) unless **`wx.setWind(v)`** (−1 … 1) — the farm-breeze surprise: `ambient.wind = |v| + calm`, `windDir`;
  leaves / petals / pollen / fireflies blow sideways, clouds speed up; it rises / dies down with a 0.4 s lag.
- Bursts: `confetti` / `sprinkles` (pastel petal confetti: `petal`, `confetti_a/b` tinted; they flutter, ≤ 140 px/s down),
  `puff` (hay dust puff, spreading along the ground, growing), `dust` (straw bits flicked up, falling with g 1400, stopping at
  groundY), **`hay`** (= puff + dust), `petals`, `leaves`, **`butterflies`**, `sparkle`, `stars`. `party()`: petal confetti drifting
  down across the screen (30/s) + sparkles. Butterflies carry `flap 0..1` (wing beat). Deterministic per seed.

## 9. Bot (`BT.Bot`)
Unchanged API: `new BT.Bot(world, {skill, seed, think, retry, steps, stepDt, hold, tap: 0.75, bird: 0.6, poke: 0.03})`. Taps the right
crate with p = skill (glowing: ≥ 0.9) — the tap sends it on the hoist; with p = 1 − tap it drags it to the drop point; taps the robin
(sitting on the top crate) with p = bird; answers Talk. Unit: 60–90 % of answers are taps.

## 10. Tests and playtest
**Unit (`tests/unit/run.js`, 58 tests, all green, ≈ 75 s; + slow tap, parking clear of the goal, Talk retry, no identical tower, portrait beam below the bubble):** content (66 000 rounds; farm animals, sound ids — one crate per sound,
empty CLUE_AVOID, en / vi words + initials, DESIGN purple), layout (19 viewports × 5 ages), **hoist** (reach → hook + creak → reel →
hookOpen → land with hay, rigid rope + crate, not grabbable while hoisted, reels back; mean send 1.30 s, max 1.42 s), **hoist
pendulum** (every viewport × 4 ages: lags behind the trolley, ≤ 0.32 rad, calm at the release, long landscape runs 0.12–0.30 rad),
**hoist geometry** (beam span / height / clearance, parking), **gravity fall** (g exactly, contact ±0.18·LW, clonk 0.90, settles
< 0.4 s, sway), landing tolerance at every age × viewport (taps, high / low drags, flicks; every hoist completes), **rotation
mid-hoist** (reach / reel / let × right / wrong × 2 viewports), **no stuck states under random pointer spam** (24 sessions with
random taps / drags on crates, the hook, Momo, the bird, the sky + random rotations: all end, the hoist never holds > hoistMax,
finite), wrong bonk + hop home (≤ 2.03 s), **done + SUPER HOP** (order, grab at the apex, paws reach the carrot, held carrot
follows, crouch / stretch / land squash, munch, clear hops right + lands + slides), **rotation mid super hop** (4 moments),
flowers, **robin** (lands on the top, leans with the sway, pecks, loop, flies off right, flutters aside while a crate comes down,
back on the new top), Koko's sway physics, the tower never falls (1 000 random sessions), determinism, event fields, bot, **farm
weather** (sky hex, sun arc, night, particle kinds per mood, calm wind + setWind breeze, crossfade, starry finale, party, cap).

**High-speed playtest (`node tests/sim/hs_playtest.js --n 20 --ages 3,4,5,7 --jobs 2 --tag farm`, 1 184 sessions,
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
  every 2nd miss hinted.
- The chapter budget (80 s limit / 100 s prediction, unchanged) now skips the 4th (tallest) tower in about half of the typical
  age-4 chapters (35–88 % by age) — each tower got ≈ 1 s longer (hoist 1.3 s instead of the bubble's 1.06 s, the super hop instead
  of the 0.9 s blow). Raising `chapterBudget` to 104 cut that to 25–40 % but pushed the age-3 typical chapter mean to 95.7 s (p90
  110 s); kept at 100 (session length first). A snappier finale (`hopAfter 0.45 → 0.3`, `outAfter 0.45 → 0.35`, clear 0.12 /
  1.1 → 0.1 / 0.95 s) is in.

**Tuning log (Momo's Farm Tower, 2026-12-13).**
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

## Integration notes for the lead
What render.js / main.js (and the voice / art owners) must use — everything below is live in `world.js` / `weather.js` now.

**main.js**
1. Wind loop: every frame call **`weather.setWind(world.wind)`** (signed −1 … 1: the breeze-surprise gust) and keep
   `world.setBreeze(weather.ambient.wind)`. `ambient.wind` is now calm (0.025–0.05) unless the breeze surprise blows; there is no
   "breezy" mood any more (mood 1 = noon). `weather.surfaceY` / `weather.momo` are accepted but unused (harmless to keep setting).
2. Events to handle (sound / juice): **`hook`** (metal click), **`creak`** (winch creak; DESIGN: speak `hook[]` "Up it goes!" only on
   the FIRST hoist of a session), **`hookOpen`** (hook clack as it lets go), **`dealLand`** (optional soft wooden thud, `impact`
   0..1), **`superHop`** (whee + the `blow[]` line), **`grabCarrot`**, **`hopLand`** (soft thud), **`munch`**. `land.hay === true`:
   hay-dust puff (`weather.burst(x, y, {kind: 'hay'})` or render's own). **Never emitted any more: `bubblePop`, `trail`, `blow`**
   (the `case 'blow'` in main.js is dead code). The world itself sets `momo.mood = 'blow'` (1.2 s) at `munch` and `'jump'` from
   take-off to the munch — main's own mood override on `munch` is redundant but harmless.
3. `p.sound` asks carry `params = {animal, sound}` with sound ids `moo | oink | baa | quack | cluck | neigh | meow` (goat never
   asked by sound) — i18n must say "Who says moo?" / VI "ụm bò" etc. from the id.
4. Speed mode / pause: unchanged (`update(dt)` with any dt; the hoist, hop and robin are all sub-stepped).

**render.js**
1. Hoist: use **`world.hoistPose(alpha)`** → `{x, y, hx, hy, rot, ropeLen, open, phase, pieceId, beam}`; `layout.beam = {y, x0,
   x1, anchorY}` with `anchorY = beam.y + 34` (= `CONFIG.hoistAnchorDy`; trolley art's rope exit (40, 52) at (x, y)). The hooked
   crate is a normal piece (`state 'lift'`, z 4, `rot` = the swing) — draw it with the other pieces after the rope + hook (the
   current `_hoistGeo` fast path does this). **Hook art length = `CONFIG.hoistHook · LH` = 0.30·LH** from the rope end to the hook
   tip resting on the crate's top face — `drawHook(ctx, LH/99, open)` must match (≈ 30 px at s = 1), or the hook floats / sinks
   into the crate.
2. In portrait the tray is under the stand, so a hoisted crate rises IN FRONT of the hay bale / tower (it is drawn above them,
   z 4, scale 1.08) — intended; keep the rope + hook + hooked crate drawn after the tower.
3. On iPhone landscape at ages 5+ the beam sits at `ins.top + 10` (tall towers need the rope): the trolley passes under the DOM
   HUD for the far-right slot. Consider a slightly transparent HUD background there, or accept it.
4. Momo: `world.momoJump(alpha)` → offsets about the feet; draw `momo_jump.svg` for `state === 'air'` and while `momo.mood ===
   'jump'` (that also covers the 0.1 s landing squash before the munch); `momo_blow.svg` = munching (mood `blow`). `world.momoPaw()`
   gives the paw point if you want sparkles there.
5. Carrot: `carrotPose()` now has `rot` (the toss spin / Momo's lean) and returns **null after `munch`** (eaten). Cloud:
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

**CONFIG names removed / renamed** (none are read by render.js / main.js today except `introTime`, unchanged): removed `gWater,
vTerm, sendTime, sendApex, sendApexPx, sendRock, bubbleIn, trailEvery, rockA, rockHz, rockNear, sinkSway, sinkSwayHz, fallOmega,
fallZeta, homeDriftV, homeDriftMin, homeDriftRock, dealSink, dealFrom, dealRock, dealSway, dealFade, dealSquash, outBuoy, tossApex,
blowKick, clearBuoy, clearVt, clearDrift, birdPuffIn, birdHoverDy`; renamed `jellyAway → cloudAway`, `jellyUp → cloudUp`,
`blowAfter → hopAfter`, `birdSit → birdStay`; new: the `hoist*` / `hook*` / `beam*` / `rope*` / `hop*` / `bird{SitDx, FeetDy, Peck,
Aside*}` / `clear{Spin, Slide}` / `fallSteer` / `parkTime` / `trackOmega` / `carrotHeldDy` / `munchAfter` keys (§4);
`moodTime.blow 1.2`, `moodTime.jump`. `doneMax 7 → 9`.

**Other owners**
- Character artist B (`block_art.js`): `BT.PALETTE.purple` is now DESIGN's `#8E44AD / #6840A8 / #D2BDF3`.
- Lead: this fork has no `.gitignore`; copy `../octopus-reef-tower/.gitignore` (ignores `tests/sim/out/*.json`).

## 11. Fixes after the QA / playtest round (2026-12-13)
| change | where | numbers |
|---|---|---|
| a still press of any length on a crate = tap to send (no more `grab > miss` for a 0.4–1 s press) | `world.pointerUp` | `tapMovePx 24`; `tapTime 0.35` only for grab vs tap |
| a lifted crate let go beside the tower → the hoist sends it | `world.pointerUp` | `liftSend 0.6` (× LH above its slot, above `groundY`) |
| the parked trolley / hook keeps off the golden carrot + cloud; rope + hook drawn behind cloud, carrot and tower | `world._parkHoist` (also after `back`, after a re-layout), `render._game` | `parkGoalHalfW 80`, `parkClear 50` |
| flick tilt reset when the hook takes the crate | `world._stepHoist` reach / `_hoistHook` | tilt gone by ½ reach; max swing on the rope 0.275 rad (was 0.350 incl. the drag tilt) |
| visible portrait swing | `CONFIG` | `hoistCouple 0.5 → 0.75`, `hoistLref 150 → 280`; unit: peak mean 0.129, max 0.269, long landscape runs 0.206; send → land mean 1.32 s |
| crates per tower | `content.js BLOCKS` | see §7 |
| portrait beam below the bubble | `beamFor` | `beamGapBubble 36` |
| butterflies stay visible | `world` flowers (`free` pose), `block_art` (yellow wings, 1.6×) | `outTimeC 0.4 → 1.2` |
| Talk retry | `world.talkRetry`, main, ui | `talkRetryWait 1.6`, `talkRetryAfter 1.4` |
| no identical tower in a chapter | `content.makeRound(avoidRounds)`, `roundSig` | ≤ 60 retries |
