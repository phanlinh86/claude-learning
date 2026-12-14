# Popo's Star Pods — Mechanics (rng · content · world · weather · bot)

Owner: mechanics engineer. Contract: `DESIGN.md` §1, §2, §4. Built on Bao's Dino Stones (`../panda-dino-stones/docs/MECHANICS.md`, itself
built on Lolo's / Gigi's games); every rule this file does not change is Bao's. **This file wins where it differs from DESIGN** (§0).
Internal ids keep Bao's names (stone = pod, ledge = rail / docking pad, dig site = space station, Bao = Popo, pterosaur rope = rocket
tether, `ptero_baby` = satellite, `trike` = moon bunny, `dragonfly` = comet). Every tuned number lives in `KC.CONFIG`
(`game/js/world.js`, commented) and can be overridden per world: `new KC.World({ config: { roundDoneTime: 1 } })`.

Tests: `node tests/unit/run.js` (44 tests, ≈ 70 s; `node tests/unit/run.js float` runs the tests whose name contains "float").
Playtests: `node tests/sim/playtest.js [--n 6] [--name x]` (writes `tests/sim/out/pt_<name>.md`), `node tests/sim/determinism.js`,
`node tests/sim/content_stats.js`, `tune.js --config '{…}'`, `pt_*.js`.
Units: logical px (short side 720), seconds, radians, y down; rot / angle > 0 = clockwise (canvas `rotate`).

## 0. Deviations from DESIGN.md
| # | DESIGN says | the code does | why |
|---|---|---|---|
| D1 | float-twirl "airtime ≈ 0.46 s / 0.34 s, apex ≈ 0.20·h" | exactly that, apex at **42 %** of the airtime (ease-out cubic rise, smooth-step settle); `open` reaches its target at **50 %** of the airtime (`openEase`): ≥ 0.95 after ≈ 0.20 s; the airtime never shrinks (no room → the pod just stays low for the same time) | match / peek / mismatch timers start as before; the twirl timing is the same on every viewport |
| D2 | `hopMax` = room above the pod | `c.hopMax = hopRoom − bobAmp` (3.5 px) | float + idle bob together never pass board top − 12 px / hudKeep + 8 |
| D3 | `swing` kicked "by the twirl thrusters" | the kick is given at the **launch** of every float (turn-over, turn-back, hint, cheer, peek / hide waves); the settle adds no kick | thrusters fire when the pod lifts off |
| D4 | — | `gapY = max(30, 0.26·cw)` (Bao 34 / 0.30) | the float needs only 0.20·h; bigger pods. The 1600×720 long cap now picks 4×2 181 px instead of 6×1 185 px |
| D5 | ambient "stars always" | `stars 0.8` every season; `wx.stars[i].a` twinkles 0.1..1; `night 0`, `darkness 0`, `moon 0`; NEW `sunSize` (summer 1.4, others 0.6–0.7) | the renderer scales the sun sprite by `sunSize` |
| D6 | summer "glints" | summer emitters = 12 `glint` + 4 star dust (`pollen`); Bao's `dragonfly` sparkle kind is unused (code kept) | — |
| D7–D28 | Bao's D1–D22 | unchanged (critter event `{critter, action, x, y}`, rails `min(0.3·cw, pad)`, no single column, board C bottom-aligned, rocket feet at `ins.top + 56`, Popo keep-out / room, swing plan, lean, arm clamp, mismatch 1.6 s (ages 3–4: 1.8), chapter limit 75 s, surprise delay 3–5 s, critter-vs-pod priority, resize mid-swing, topic rotation, `baoHead`) | — |

## 1. API
`setViewport(W, H, ins)`, `setAge`, `setLang`, `newSession({lastTopics, lastTopics2}?)`, `startLevel(i)`, `update(dt)`, `drainEvents()`,
`pointerDown(x, y)` → pod id │ `'critter'` │ `'bao'` │ `null`, `pointerMove`, `pointerUp`, `cancelDrag()`, `hint()`, `talkAnswer(id)`,
`skipTalk()`, `prompt()` → `{promptKey, params}`, `cardById(id)`, `cardRect(c)` (unrotated pod at rest — no hop, tilt or bob; hit tests use it, + 10 px),
`critterRect()`, `baoBox()`.
Statics: `KC.World.logicalSize`, `computeLayout`, `chooseGrid`, `vineY(row, x)` (= the row's pod bottoms, flat; the art draws the rail top at + 0.10·h), **`leafBounds(c, swing?, hop?)`**
(= `stoneBounds`: axis-aligned box of the pod tilted about its bottom point and lifted by hop), **`hopRoom(L, g, slot, cfg)`**,
**`floatH(air, t)`** (the float profile), `planSwing`, `baoHead`, `rectGap`, `overlapArea`, palettes **`ROCKS`, `LEDGES`** (`[base, dark]`), **`FLAGS`, `FERNS`**, `KINDS`
(`quarry│mesa│cliff`); old names `LEAVES = ROCKS`, `BARKS = LEDGES`, `FLOWERS = FERNS`.
States / phases / world fields: as Bao / Lolo (`scroll → peek → hide → play ⇄ resolve → cheer`).

### Events (changes vs Bao in bold; the rest as Bao)
| event | fields |
|---|---|
| `scroll` / `round` | as Bao; `round.surprise` ∈ `ptero_baby│trike│dragonfly│null`; `building` = the station palette (§2.1) |
| `swing` | `leap → grab → release → land` (Popo on the rocket's tether; exactly once each per scroll; resize → one `land {skipped}`) |
| `flip` / `tap` | as Bao |
| **`land`** | `i, id, x, y` (= the bottom point `(c.px, c.py)`), `hard` (true for a turn-over / turn-back, false for a cheer / hint float), `kind` ∈ `over│back│cheer│hint` — **fires once when a float SETTLES** (velocity ≈ 0): renderer → a soft **thruster-mist puff** `weather.burst(x + dx, y, {kind:'dust', w: c.w})` and a soft "bip"; a re-launch mid-air replaces the float (no land for the replaced one) |
| `clack` | `id, v` — at a turn-back settle (`v` = 8), together with `land {kind:'back'}`; one per turn-back (+ Bao's rule for a partial hint lift springing back fast, v ≥ 4) |
| `match` | as Bao (homes: `animal, home`) |
| `bloom` | `id, x, y` — **the little star sprouts out of the docking pad** at `(c.px + 0.40·c.w, c.py)` (pad-fixed, it does not tilt or bob); twice per match 0.15 s apart; spawn the shooting sparkle here |
| `cheer` | `x, y` = top-band centre `(B.x + B.w/2, B.y − B.roofH/2)` |
| `critter` | `critter, action, x, y` — **ptero_baby** (satellite): `enter, land, tap, leave`; **trike** (moon bunny): `enter, stop, tap, hop {big:true}, leave`; **dragonfly** (comet): `enter, tap, leave` |

## 2. Renderer contract
Interpolate every `v` with a `_v` partner: `v' = _v + (v − _v)·w.alpha`. Partners: pods `_px _py _popen _pflip _pbloom _pbounce _pswing
_phop _psquash` **`_pbob`**; frozen old pods `_pswing` (their `hop`, `squash`, **`bob`** are 0); world `_pscroll _pscrollT`; Popo as Bao;
tether `_ppx _ppy _phx _phy _pang _pex _pey _palpha _pfly _pflyX _pflyY`; critter `_px _py _prot _phy`. Do not interpolate `tail` / comet
`flap` across their 2π wrap.

### 2.1 Station (`w.building`, `layout.grid.building`)
Fields and old names exactly as Bao's dig site (`rock, rockDark, sand, ledge, ledgeDark, flag, fern, rope, ropeDark, kind, seed` +
`bark, barkDark, leaf, leafDark, moss, vine, vineDark, flower`); the art reads them as truss / rail / flag / star colours.
`R = layout.grid.building = {x, y, w, h, roofH, pad, rows, door: null}`: grid rect grown by `pad = max(26, 0.22·cw)` on the sides and top,
down to `groundY + 4`; top band `roofH = 0.30·cw`. **Rows** `R.rows[i] = {y, ye (= y), x0, x1, sag: 0, top, thick}` unchanged: `y` = the
row's pod bottoms, `top` = their tops, `thick = 0.16·cw`, `x0/x1` run `min(0.3·cw, pad)` past the outer pods. **The art draws the rail
top at `row.y + 0.10·h`** (the docking-pad gap). `vineY(row, x) = row.y`. Camera / parallax / old station at `prevDx` / `lastBuilding`: as Bao.

### 2.2 Pods `c` (all states drawn; matched pods stay)
```
X = c.px + dx, Y = c.py − hop' + bob'                // bottom point, lifted by the float, plus the idle bob (+ = down)
ctx.translate(X, Y); ctx.rotate(swing');             // zero-g tilt about the bottom point
ctx.scale(1 + 0.5·squash', 1 − squash');             // settle squash about the bottom (suggested; peak ≈ 0.10)
ctx.translate(0, −c.h / 2);                          // pod centre
// twirl about the VERTICAL axis: sx = cos(open'·π) → sx ≥ 0 hatch side scaled by sx, sx < 0 porthole + face scaled by −sx
KC.CardArt.drawLeaf(ctx, c.w, c.h, c.face, open', {…, light, glow, bloom: 0, bounce', wiggle, sprite, alpha})
// the star sprout: at (c.px + 0.40·c.w + dx, c.py) — pad-fixed: no tilt, no bob — size ∝ bloom'
// the docking pad: under the pod at rest (c.py + 0.10·h) — it does not float or bob
```
Fields: `x, y` centre at rest; `w = h`; `px = x, py = y + h/2`, `stem = 0`; `open'` 0 hatch … 1 porthole, up to 1.12 overshoot;
`hop` px ≥ 0 (float), `squash` 0..1, `swing` rad zero-g tilt (|swing| ≤ 0.10); **`bob` px (± 3.5)**; `light` gold glow; `bloom` 0..≈1.2
star sprout; `bounce` px the face hops in the porthole; `wiggle` rad face "no-no"; `glow` hint halo; `seed`; `row`; `hopMax` px.
Hint: the pod does a small float and `open` springs to ≈ 0.3.

### 2.3 Popo + the rocket tether (`w.bao.vine` during the scroll)
As Bao's pterosaur rope, unchanged numbers: `V = {px, py, len, held, ang, hx, hy, ex, ey, vth, alpha, phase, fly, flyX, flyY}`;
**`(px, py)` = the rocket's tail hook = the tether top** (before the release `py = ins.top + 56`). Draw `characters/ptero.svg` /
`ptero_flap.svg` (rocket, flame flicker) with its hook anchor at `(px', py')`; flame frame while `phase` is `wait│leap│grab` and always
after the release; the tether from `(px', py')` to `(ex', ey')`. After the release the rocket flies off up-right: `flyX = 220·fly²`,
`flyY = −260·fly²`. `phase wait → leap → grab → fly → done`; after `land` the tether fades in 0.3 s.

### 2.4 Critters `w.critter` (null when none)
- **ptero_baby = satellite** — as Bao's baby pterosaur (96 px, feet anchor, perches on the station's top rim or a rail between pods,
  `flap` = panels tilt, `bob` head dip = antenna blink). Hit box `0.84·96 × 0.85·96`.
- **trike = moon bunny** — sprite / box / floor as Bao (`144 × 96`, `y = groundY + 52`, `hy` lift, `rot`, `sx/sy`, `nod`) but **low
  gravity** `trikeG 420` (Bao 980): trot steps **54–68 px, apex 14 px, ≈ 0.52 s each** (back to back, ≈ 118 px/s — slower, floatier);
  stops at `x ≥ max(W/2 − 40, baoRect right + 40 + 65)` for 2.5 s (nods every 0.8 s), hops off right; **tap → a 120 px hop that rises
  ≈ 0.76 s** (airtime ≈ 1.5 s). Hit box `0.9·144 × 0.9·96`. Behind Popo.
- **dragonfly = comet** — as Bao's dragonfly (88 px, rise 45 px/s with ±26 px sway, `flap` = tail sparkle phase, tap → loop of radius 46
  in 0.9 s + `weather.burst(x, y, {kind:'sparkle'})`, then away). Hit box `88 × 70`.
`pointerDown` priority: satellite / comet core (or its whole box when no turnable pod is under the finger) → pod → Popo → bunny.

### 2.5 Layout
As Bao plus `layout.floor = {y0, y1, trikeY, frogY (old name)}`.

## 3. Content (unchanged from Bao — verified: age 4 = colours · shapes · counting 1–5 · animal homes)

`KC.Content.makeRound(topic, {age, lang, rng, roundIndex, history, pairs?, pairsByAge?, peekByAge?})`
Pure, deterministic, self-checked (`validate()` → never fails in 96 000 test rounds). **`KC.ANIMALS`** dog cat bird fish bee rabbit duck hen
spider · **`KC.HOMES`** dog–kennel, cat–basket, bird–nest, fish–bowl, bee–hive, rabbit–hutch, duck–pond, hen–coop, spider–web
(`KC.HOME_LIST`, same order; `KC.Content.HOMES / HOME_LIST`) · no food. `KC.THINGS` butterfly balloon flower kite cup boot.
`AGE_TOPICS` 3 colors/shapes/size/animals · **4 colors/shapes/count/homes** · **5 shapes/count/letters/homes** · 6 lower/initial/add/count ·
7 initial/add/sub/oddeven. `AGE_POOLS` 3 + count · 4 colors shapes count homes animals size · 5 shapes count letters homes animals colors ·
6 + letters · 7 + count. `DIFFICULTY` colors < animals < size < shapes < letters < count < homes < lower < initial < add < sub < oddeven.

| topic | pair key | faces |
|---|---|---|
| **homes** | `h:bird` | `{kind:'animal', value:'bird', sprite:'animal_bird', scale:1}` + `{kind:'home', value:'nest', sprite:'home_nest', animal:'bird'}`; name kinds `animal` / `home`; pairInfo `{nameKind:'animal', nameValue, animal, home}`; ≤ 9 pairs (≤ 6 by the 12-pod cap) |
| initial | `I:D` | en dog D, cat C, bird B, fish F, bee B, rabbit R, duck D, hen H, spider S; vi mèo M, cá C, ong O, vịt V, gà G (chó chim thỏ nhện skipped) |
| others | as Bao / Lolo | — |

Sprites used: `animal_<a>`, `home_<h>`. Text keys used: `p.<topic>` (`p.homes`), `talk.<topic>` (`talk.homes` with `{animal, home}`).
Talk **homes**: "Where does the {animal} live?" — `show` = the animal face, `params {animal, home}`, 3 choices `{id, kind:'home', value,
sprite:'home_<value>'}`.

## 4. Layout, grid, station (DESIGN §2)
Pod aspect **1.0**, min 120 px (ages ≤ 4) / 104 (5+), **cap 200**, gap x `max(18, 0.16·cw)`, **gap y `max(30, 0.26·cw)`**, pad
`max(26, 0.22·cw)`, roofH 0.30·cw; boards, Popo, bubble, keep-outs, grid score as Bao. Hit test: unrotated rest rect + 10 px (no hop,
tilt or bob). Float room: `hopRoom` (≥ 0.20·h on every tuned grid) − 3.5 px bob.
Age 4, 3 pairs: iPhone landscape 4×2 181 px · notch 166 · iPhone portrait 2×3 200 · iPad landscape 3×2 181 (insets 158) · iPad portrait
3×2 164 (insets 3×2 140) · 16:9 4×2 181 · 1600×720 4×2 181 · iPad Pro insets 3×2 164. Smallest pod in a tuned round: 114 px.

## 5. Motion (fixed 1/120 s sub-steps)
| element | model and numbers |
|---|---|
| **float-twirl** | `_target(c, 1)` → `_launch`: apex `top = max(h0, min(0.20·h, hopMax))`, airtime `T = 0.46 s`; `hop(t) = h0 + (top − h0)·(1 − (1 − t/Tr)³)` for `t < Tr = 0.42·T` (ease-out rise, apex ≈ 0.19 s), then `top·(1 − smooth((t − Tr)/(T − Tr)))` (ease-in-out settle to **exactly 0**, `hop ≥ 0` always, max fall ≈ 1.9 px / sub-step); `open = o₀ + (1 − o₀)·smooth(t / (0.50·T))` (≥ 0.95 at ≈ 0.20 s); at the settle `open` gets `+1.6 /s` → spring (ω 14, ζ 0.45, stop 1.12) overshoots to ≈ 1.06 and settles. **Turn back** (`1 → 0`): apex `0.13·h`, `T = 0.34 s`, `open → 0` the same way; the settle sets `open = 0`, `clack {v: 8}`. Re-launch mid-air: from the current height (apex ≥ it, clamped by `hopMax`) — the old float is replaced, no `land` for it |
| **settle** | event `land`; squash kick: velocity `0.10·k·ω/0.58` into a spring ω 18 ζ 0.35 kept in 0..1 (`k` = apex / (0.20·h), × 0.6 for soft floats; ≥ 0.5 for hard) → peak ≈ 0.10 for a full turn-over. No tilt kick |
| **zero-g tilt** | `swing'' = −4.5²·swing − 2·0.22·4.5·swing'`, clamp ±0.10 (outward velocity → 0), **no breeze**. **Launch kicks** (thrusters): turn-over ±0.36 rad/s (sign `slot % 2 ? −1 : +1`) → peak ≈ 0.06 rad; turn-back ∓0.28; hint 0.16; peek / hide waves 0.18 (a hide-wave launch pushes against the current tilt); cheer floats +0.20 (same sign: a wave). Period 1.43 s; a kick decays to 5 % in ≈ 3 s. Largest tilt at play start (12 viewports): 0.030 rad |
| **idle bob** | `c.bob = 3.5·sin(2π·time / P + φ)` px, `P = 2.6 + 0.8·frac(0.618·seed)` (2.6–3.4 s), `φ = _ph + 1.9·slot`; computed every sub-step from world time (deterministic), partner `_pbob`; frozen old pods 0. Hit tests ignore it (≤ the 10 px slack) |
| hint lift | the hinted face-down pods do a 0.08·h / 0.30 s float while `open` springs to 0.3 (0.2 s → 0.65 s, peak ≈ 0.36); glow 6 s |
| peek / hide | every pod float-twirls in slot order every 0.05 s; hold `peek` once all ≥ 0.95; twirl back in reverse; `play` once every pod is < 0.5 and turning back (some may still be settling) |
| match | as Bao (check ≥ 0.95, hold 0.25 s, gold `light` 0.4 s, star sprouts at hold + 0.05 / + 0.2 s, faces hop twice 12 px) |
| mismatch | as Bao (wiggle, shown 1.6 s / ages 3–4 1.8 s, then both twirl back with a float) |
| **cheer** | 0.7 s after the last pair: 1.2 s, `w.cheer = sin(π·t/1.2)`, every pod floats 0.10·h (0.40 s) in slot order 0.06 s apart (`land {kind:'cheer', hard:false}`), Popo somersaults, the satellite leaves |
| scroll / tether swing | Bao's planner unchanged (leap 0.2 s → pendulum under the rocket's hook → release at 15–30° → ballistic → lands on the new asteroid), scroll 1.6 s |
| Popo | as Bao |

## 6. Rules
As Bao: taps only in `play` / shown mismatch, ≤ 2 turned, third-tap fast reset after 0.5 s, 3 same taps → hint, stars, hints (2 in a row,
cooldown 6 s), idle nudges 12 / 30 / 57 / 87 s (hint from the 2nd), 4 sites per chapter (Talk after ≥ 3 once past 75 s), adaptive hold.
Surprise round: round index 2 of every chapter, `['ptero_baby', 'trike', 'dragonfly'][(level + offset) % 3]`, 3–5 s after play starts.

## 7. Timing (CONFIG) — unchanged from Bao
`introTime 2.5`, `scrollTime 1.6` (+ 0.15), `peekByAge 2.8 / 2.2 / 2.0 / 1.5 / 1.5 × (0.6 + 0.1·pods)`, `pairsByAge` 3: 2,2,2,3 ·
4: 2,2,3,3 · 5: 2,3,4,4 · 6: 3,3,4,5 · 7: 3,4,4,5, `mismatchShow 1.6` (age 3: 1.8), `matchResolveTime 0.4`, `matchCelebrate 0.7`,
`cheerTime 1.2`, `roundDoneTime 0.8`, `chapterTimeLimit 75`, `surpriseDelay [3, 5]`.
**CONFIG keys changed vs Bao**: `gapYFrac 0.26 / gapYMin 30`; `hopOver 0.20, airOver 0.46, hopBack 0.13, airBack 0.34, hopSmall 0.10,
airSmall 0.40, hopHint 0.08, airHint 0.30, openEase 0.50`; `squashPeak 0.10`; `swingOmega 4.5, swingZeta 0.22, swingMax 0.10, swingKick 0.36,
swingKickBack 0.28, swingKickHint 0.16, swingKickWave 0.18, swingCheer 0.20`; `trikeStep [54, 68], trikeApex 14, trikeG 420, trikeBigApex 120`.
**Added**: `floatRise 0.42`, `bobAmp 3.5`, `bobPeriod [2.6, 3.4]`. **Removed**: none.

## 8. Weather (`KC.Weather`, fixed 1/60 s steps; hard cap 140 particles, ambient ≤ 110)
`Weather.NAMES = ['spring', 'summer', 'autumn', 'winter']` (= `SEASONS`; the Blossom / Sunny / Leafy / Snowy Planet). `ambient = {skyTop,
skyBottom, horizon, tint, wind, gust, windBase, sway, sun, **sunSize**, sunX, sunY, moon (0), moonX, moonY, **stars (0.8)**, darkness (0),
night (0), mist, rays, light, snow, cloudSpeed, mood, season (= index), name, rain 0, rainbow 0, wet 0}`; every number crossfades over 2.5 s.
The sky is always calm deep space; `wx.stars[]` `{x, y, r, a}` (70, upper half) twinkle `a` 0.1..1 — draw them with `ambient.stars·a`.
`wx.clouds[]` = soft nebula wisps (alpha ≈ 0.5, slow).

| season | sky top → bottom (horizon), tint | ambient | particles |
|---|---|---|---|
| 0 spring | `#28284F → #46407A` (`#5B4C82`), rosy 0.04 | sun 0.55 · sunSize 0.7 at (0.22, 0.2), rays 0.15, mist 0.15, light 0.94, wind 5 + gust 5 | 12 petals (`petal_a/b`, kind `petal`) + 8 star dust (`pollen`) |
| 1 summer | `#222C58 → #3D4C88` (`#53639E`), blue 0.03 | **sun 1 · sunSize 1.4** at (0.75, 0.14), rays 0.8, light 1, wind 4 + gust 4 | 12 `glint` (sprite `sparkle`, twinkle 0.9–1.8 s) + 4 star dust |
| 2 autumn | `#2A274B → #463E72` (`#5E4A74`), orange 0.04 | sun 0.5 · sunSize 0.7 at (0.8, 0.24), rays 0.1, light 0.92, **wind 8 + gust 16** (≈ 25 px/s peaks) | 14 leaves (`leaf_a/b`, kind `leaf`; a gust pushes them +90 px/s sideways, re-enter upwind) + 3 star dust |
| 3 winter | `#20284E → #38457A` (`#4C5C8E`), cool blue 0.05 | sun 0.35 · sunSize 0.6, mist 0.2, light 0.9, **snow 1** | 44 `snow` back (26–46 px/s, sway) + 8 big front flakes (48–64 px/s) |

Every sky colour has relative luminance < 0.15 (every answer colour > 0.18). `burst(x, y, {kind:'dust', n (8), w})` = a pod's **thruster
mist** at its settle: kind `puff`, front layer, 16–26 px, spreads 24–60 px/s sideways, rises 12–34 px/s (drag + a slight lift), fades
from alpha ≈ 0.53 over 0.55–0.85 s. Other bursts (`confetti`, `petals`, `puff`, `sparkle`) as Bao. `Weather.SPRITES` unchanged
(`leaf_a leaf_b petal_a petal_b pollen snow sparkle star puff confetti_a confetti_b`). Particle object and draw rule unchanged
(`translate → rotate → scale(flipX, 1) → sprite`). No birds, no fireflies.

## 9. Bot
As Bao: memory skill, plays only via `pointerDown`, sees a face when `flip > 0.9` or a hint lift is open (> 0.25), aims off the critter box.

## 10. Playtest (`node tests/sim/playtest.js --n 1 --name quick`: 400 sessions, 41 s)
Typical 4-year-old: session **381 s (p90 394, max 403)**, **chapter 95.4 s (82–105)**, round 20.9 s; child models p90 435 s; careful
4-year-old p90 403 s; 400 / 400 finished, **0 stuck / NaN / errors**, Popo keep-out + tether swing 0 / 147 565 checks, smallest pod 114 px.
One verdict line FAILs as in Bao's game: "typical sessions ≤ 8 min (max, all ages)" = 495 s — a single typical age-5 outlier; Bao's game
gives 493 s on the same run (`--n 1`), so it is not caused by the float-twirl. Determinism: all cases replay identically. Unit tests 44 / 44.

## 11. Files
`game/js/rng.js`, `content.js`, `world.js`, `weather.js`, `bot.js`; `tests/unit/run.js` (+ `load.js`); `tests/sim/lib.js`, `playtest.js`,
`run_matrix.js`, `summarize.js`, `tune.js`, `determinism.js`, `content_stats.js`, `pt_*.js`; reports in `tests/sim/out/`.
