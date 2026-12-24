# Bin's Jungle Blooms — Mechanics (rng · content · world · weather · bot)

Owner: mechanics engineer. Contract: `DESIGN.md` §1, §1.1, §1.2, §2, §5, §6. Built on Suri's Clam Pairs
(`../hedgehog-reef-clams/docs/MECHANICS.md`); every rule this file does not change is Suri's (and through her Kiki's).
**This file wins where it differs from DESIGN** (§0). Internal ids keep the old names (card / stone / leaf / clam = flower bud,
ledge = branch, building / dig site = the jungle tree, Bao = Bin, pterosaur / manta rope = the hornbill's liana vine,
`ptero_baby` = tree frog, `trike` = gecko, `dragonfly` = hummingbird). Every tuned number lives in `JB.CONFIG`
(`game/js/world.js`, commented) and can be overridden per world: `new JB.World({ config: { roundDoneTime: 1 } })`.

Tests: `node tests/unit/run.js` (49 tests, ≈ 65 s; `node tests/unit/run.js sprout` runs the tests whose name contains "sprout";
every "wait for a phase" loop is capped and fails loudly instead of hanging).
Playtests: `node tests/sim/playtest.js [--n 1] [--name quick]` (→ `tests/sim/out/pt_<name>.md`), `node tests/sim/pt_blooms.js`,
`node tests/sim/pt_blooms_feel.js`, `node tests/sim/pt_deal.js`, `node tests/sim/determinism.js`, `node tests/sim/content_stats.js`.
Units: logical px (short side 720), seconds, radians, y down; rot / angle > 0 = clockwise (canvas `rotate`).

## 0. Deviations from DESIGN.md
| # | DESIGN says | the code does | why |
|---|---|---|---|
| D1 | bloom spring ω ≈ 12, **ζ ≈ 0.45** → overshoot ≈ 1.08, ≥ 0.95 within ≈ 0.25 s | **ω 14, ζ 0.6**, starting 0.06 s after the tap (during the swell) | ζ 0.45 overshoots ≈ 1.2 (past `openMax` 1.12). Measured: open ≥ 0.95 at 0.25 s after the tap, peak 1.08 |
| D2 | swell "squash −0.06 → stretch +0.06 over 0.10 s" | `c.squash` (> 0 = squashed, **< 0 = stretched tall**, range −0.12..1) is driven `+0.06·sin(2π t/0.1)` up to the full stretch (−0.06 at 0.075 s), then the squash spring lets it relax | one sign convention for every squash; the renderer's `scale(1 + 0.5·sq, 1 − sq)` already stretches for sq < 0 |
| D3 | hop 0.03·h "at the end of the hop → land" | the hop is launched at the stretch (0.05 s), exact parabola, 0.16 s airtime → `land {over, hard:false}` at ≈ 0.21 s | a bud cannot jump while it crouches |
| D4 | fold ω ≈ 10, ζ ≈ 0.85, ≈ 0.30 s | **ω 14**, ζ 0.85: half shut after 0.11 s, `clack` at open < 0.02 after ≈ 0.32 s | ω 10 took 0.43 s to reach 0.02 |
| D5 | fold: clack + sway 0.06 | `clack {id, v}` only — **no `land {back}` any more** (Suri sent one with every clack); sway kick 0.72 rad/s → peak ≈ 0.057 rad (ω 9, ζ 0.25), the other way than the bloom; squash ≈ 0.05 | a soft leafy fold has no touchdown; renderer / audio play the "fwup" on `clack` |
| D6 | sprout ω ≈ 11, **ζ ≈ 0.40** → overshoot ≈ 1.10 | ω 11, **ζ 0.59** | ζ 0.40 overshoots ≈ 1.25. Measured: peak 1.091, ≥ 0.98 after 0.24 s, within ±1 % after 0.55 s |
| D7 | peek "0.25 s after the last one" | 0.25 s after the last bud has **grown** (its `land {deal}`) | the last bud is visible when the wave starts |
| D8 | mismatch: droop + shiver "before folding" | both happen in the **last 0.45 s** of the mismatch show (1.6 s; ages 3–4 1.8 s): `droop` springs to 1 (ω 20, ζ 0.75, ≈ 0.15 s, clamped ≤ 1), `wiggle` ±0.05 rad at 12 Hz; then the fold (droop springs back to 0 while folding). A third-tap fast reset folds at once without droop / shiver | the child first looks at both pictures in peace |
| D9 | hint: "swells and peeks (open ≈ 0.20)" | half swell (±0.03), petal spring to 0.20 0.2 s after the hint, held 0.45 s, folds back; **no hop, no pollen, no land, no clack**; glow 6 s | — |
| D10 | cheer: "blooms-and-folds quickly" | a **half-fold dip** to 0.35 (stiff spring ω 22 for 0.14 s) and bloom again (`bubbles` on the way up) + a 0.04·h / 0.2 s hop (`land {cheer}`), slot order 0.06 s apart | never reaches 0.02: no clack in the cheer, ends open |
| D11 | REQUIREMENT: hint after 3 mismatches in a row | `hintAfterStreak 2` (Suri's playtest tuning), cooldown 6 s | — |
| D12 | — | `dealStart` carries `order`; `deal` keeps `vt` (= 0); `w.dealOrder` | old renderer / audio code |
| D13 | Suri D9–D11 | unchanged (screen-space tow = the hornbill swing, letters = capital ↔ picture, critter rules, chapter limit now **75 s** after ≥ 3 rounds) | — |

## 1. API
`setViewport(W, H, ins)`, `setAge`, `setLang`, `newSession({lastTopics, lastTopics2}?)`, `startLevel(i)`, `update(dt)`, `drainEvents()`,
`pointerDown(x, y)` → bud id │ `'critter'` │ `'bao'` │ `null` (the touch point inside the bud does not matter), `pointerMove`,
`pointerUp`, `cancelDrag()`, `hint()`, `talkAnswer(id)`, `skipTalk()`, `prompt()`, `cardById(id)`, `cardRect(c)` (box at rest — no hop,
sway or grow; hit tests use it + 10 px, open or closed), `critterRect()`, `baoBox()`. World fields `w.dealFrom {x, y}` (kept), `w.dealOrder`.
Statics: `JB.World.logicalSize`, `computeLayout`, `chooseGrid`, `vineY(row, x)` (= the branch top = the row's bud bottoms, flat),
`leafBounds(c, swing?, hop?)` (= `stoneBounds`), `hopRoom`, `hopH(air, t)` (`floatH`), `planSwing`, `baoHead`, `rectGap`, `overlapArea`,
`cardMaxOf`, palettes `ROCKS, LEDGES, FLAGS, FERNS, KINDS` (+ old names). **New:** `JB.World.growCurve(cfg?)` → `{ t (s to grow ≥ 0.98),
peak, settle (s to ±1 %), at(t) → grow }` (the sprout spring stepped at 1/120 s). **Removed:** `sinkSpeed`, `sinkTable`.
Phases: `scroll → deal (the sprout) → peek → hide → play ⇄ resolve → cheer` (a chapter's first round: intro → scroll → deal).

### Events (changes vs Suri in bold)
| event | fields |
|---|---|
| `scroll` / `round` | as Suri (`round.surprise` ∈ `ptero_baby│trike│dragonfly│null`) |
| `dealStart` | `n, x, y` (= `w.dealFrom`), `level, round`, `order` (slots in sprout order) — once per sprout |
| `deal` | `i, id`, **`x0 = x1 = c.x, y0 = y1 = c.y`** (the box centre at rest: buds grow in place), **`T`** (s until it has grown ≥ 0.98, ≈ 0.24), `vt: 0` — when a bud starts to sprout |
| `swing` | `leap → grab → release → land` (the hornbill swing, once each per scroll; resize → one `land {skipped}`) |
| `flip` / `tap` | as Suri (`flip` = a bud starts to bloom) |
| **`bubbles`** | `id, x, y`, **`kind:'pollen'`** — the petals first pass `open 0.5` on the way up (bloom, cheer); `(x, y) = (c.px, c.py − 0.40·h)` = the centre disc. Renderer: `weather.burst(x, y, {kind:'bubbles', n: 6–8, w: 0.3·c.w})` = golden pollen sparkles |
| `land` | `i, id, x, y` (= the pivot `(c.px, c.py)`), `hard`, `kind`, `axis 'y'`, `fdir −1`. Kinds: `over` (bloom hop touchdown, hard false) · `cheer` (hard false) · **`deal`** (the sprout pops out: grow first ≥ 0.98, **hard false**). **No `back` kind any more.** Renderer: leaf-bit puff `weather.burst(x, y, {kind:'dust', w: c.w})` (smaller for soft) + soft "pop" for `deal` |
| **`clack`** | `id, v` — the petals have folded shut (open < 0.02 while folding from an open flower); `v` = closing speed in open/s (≈ 0.3–0.6, soft). The leafy "fwup". Once per fold; none if a tap catches the flower first; none for the hint peek |
| `match` / `mismatch` / `hint` / `idle` | as Suri (`match` homes: `animal`, `home` from `JB.JUNGLE_HOMES`) |
| `bloom` | `id, x, y` — the little fern unfurls on the branch at `(c.px + 0.42·c.w, c.py)` (branch-fixed); twice per match 0.15 s apart |
| `cheer` | `x, y` = top-band (canopy crest) centre |
| `critter` | `ptero_baby` (tree frog) `enter, land, tap, leave`; `trike` (gecko) `enter, stop, tap, hop {big}, leave`; `dragonfly` (hummingbird) `enter, tap, leave` |

## 2. Renderer contract
Interpolate every `v` with its `_v` partner: `v' = _v + (v − _v)·w.alpha`. Bud partners `_px _py _popen _pflip _pbloom _pbounce
_pswing _phop _psquash _pbob _pdeal _pdealX _pdealY _pdealRot` **+ `_pgrow _pdroop`**; frozen old buds: `_pswing` (hop, squash, bob 0,
deal 1, grow 1, droop 0, open ≤ 1); world `_pscroll _pscrollT`; Bin as Suri; vine `_ppx _ppy _phx _phy _pang _pex _pey _palpha _pfly _pflyX
_pflyY`; critter `_px _py _prot _phy`.

### 2.1 Flowers `c` (all states drawn; matched flowers stay open)
Fields: box centre `x, y` at rest; `w = h` (aspect 1); pivot `px = x, py = y + h/2` (the branch top), `stem 0`.
`open'` 0 closed bud … 1 open flower (overshoot ≤ 1.12; BloomArt maps it to the petal angles, the face from `open ≥ 0.75`).
`flip = clamp(open, 0, 1)`. `axis` always `'y'`, `fdir` always `−1` (ignore). `hop` px ≥ 0 (the whole flower), **`squash` −0.12..1**
(> 0 squashed, < 0 stretched tall — the swell), `swing` rad (|swing| ≤ 0.08: sway on the stem), `bob` 0, **`grow`** 0 … ≤ 1.12 (the
sprout; 1 at rest), **`deal`** = min(1, grow) (1 once grown ≥ 0.98), `dealX = dealY = 0` always, **`dealRot`** rad (the sprout sway, starts
±0.18, decays; **`dealRot0`** = its start value, for QA), **`droop`** 0..1 (mismatch: petals sag ≤ 0.25 rad in BloomArt), `light`, `bloom` 0..≈1.2 (fern), `bounce` px (the face
hops on the disc), `wiggle` rad (the mismatch shiver ±0.05 at 12 Hz, no partner), `glow` (hint halo), `seed`, `row`, `hopMax`.
```
dx = (phase 'scroll' ? w.buildingDx : 0)
g = grow'; if (g <= 0.001) skip                                  // not sprouted yet (also the whole scroll)
translate(c.px + dx, c.py − hop'); rotate(swing' + wiggle + dealRot');   // sway / shiver / sprout sway about the pivot
scale(g·(1 + 0.5·squash'), g·(1 − squash'));                    // grow + swell / squash about the branch point
translate(0, −c.h / 2);                                          // box centre
JB.BloomArt.drawLeaf(ctx, c.w, c.h, c.face, open', {light, glow, bounce', wiggle, droop: droop', grow: g, …})
// the fern: at (c.px + 0.42·c.w + dx, c.py) — branch-fixed, size ∝ bloom'
```
(An optional "pop": the y scale may lag the x scale by ≈ 0.08 s — use `_pgrow`/history; not required.) Hit tests ignore hop / sway / grow.

### 2.2 Tree, Bin + hornbill, critters
As Suri (rows[i].y = the branch top = the row's bud bottoms; `thick = 0.16·cw`; top band `roofH = 0.30·cw`). Hornbill + liana vine
(`w.bao.vine`, SCREEN coordinates): `(px, py)` = the hornbill's feet = vine top, `(hx, hy)` = Bin's front feet while `w.bao.hang`, `(ex, ey)`
= vine end, `ang`, `len` 0.45·h, phases `wait → leap → grab → fly → done`, `low`; after the release `flyX = 220·fly²`, `flyY = −260·fly²`,
`alpha` fades it. Tree frog (`ptero_baby`) perches on the canopy crest (`perchRow −1`), else hovers (`−2`), else sits on the ground below the buds (`−3`, QA: iPad portrait with a tall HUD + bubble keep-out had no perch → NaN), always clear of every bud / Bin / HUD; with no spot at all it does not come (no `enter`). Any critter whose x / y ever stops being finite is dropped (`w.critter = null`); hummingbird
(`dragonfly`) rises in a free lane or flies along the ground; gecko (`trike`) as Suri's crab.

## 3. Content (`JB.Content`, DESIGN §5)
`JB.JUNGLE = [monkey, frog, parrot, bee, fish, tiger]`, `JB.JUNGLE_HOMES = {monkey: tree, frog: pond, parrot: nest, bee: hive, fish: river,
tiger: cave}`, `JB.JUNGLE_HOME_LIST`; **`JB.SEA` / `JB.SEA_HOMES` / `JB.SEA_HOME_LIST` are the same objects** (aliases; also on `JB.Content`,
plus `JB.Content.JUNGLE*`, `jungleTablesOk()` = `seaTablesOk()`). Topics **animals** (two the same), **size** (big 1.0 / small 0.72) and
**homes** use the jungle friends (sprites `animal_<a>`, `home_<h>`); Talk time for those topics too. `JB.ANIMALS` / `JB.HOMES` / `JB.WORDS`
(land; 'fish' / 'bee' / 'bird' also appear there) stay for the letter topics. **`JB.THINGS = [butterfly, bird, ball, kite, umbrella, boat]`**
(colour things, `BloomArt.drawThing`). i18n needs names for `monkey frog parrot bee fish tiger`, `tree pond nest hive river cave` and the
six things. Colour rules unchanged: up to age 5 no clashing sets; age ≤ 3 never red + orange (`SAFE_SETS3`); ages ≤ 4 both flowers of a pair
(and the whole round) show the same thing — the colour is the only cue. `validate()` rejects a jungle table whose homes are not unique
(`'jungle homes not unique'`), a land animal in an animals / size / homes round, a home that is not a jungle home, a colour face whose thing
is not in `JB.THINGS`. Everything else (letters, counting, variety re-rolls, pools, pairs / peek tables) as Suri.

## 4. Layout (DESIGN §2)
As Suri: aspect 1, min 120 px (≤ 4) / 104 (5+), cap 200 (`cardMaxTall` 264 on tall portrait phones), gap x `max(18, 0.16·cw)`, gap y
`max(30, 0.26·cw)`, pad `max(26, 0.22·cw)`, roofH 0.30·cw. The open flower fills the box; the 0.03·h bloom hop / 0.04·h cheer hop fit the
gaps. Smallest bud in a tuned round 114 px.

## 5. Motion (fixed 1/120 s sub-steps)
| element | model and numbers |
|---|---|
| **bloom** (turn over) | from a closed bud: **swell** `squash = 0.06·sin(2π t / 0.10)` up to the stretch (−0.06 at 0.075 s), then the squash spring (ω 18, ζ 0.35) relaxes it; **hop** launched at 0.05 s: exact parabola, apex `min(0.03·h, hopMax)`, airtime 0.16 s → `land {over, hard:false}`, squash kick ≈ 0.03, sway kick 0.2 rad/s (slot parity); **petals** from 0.06 s: `open'' = 14²·(1 − open) − 2·0.6·14·open'` → ≥ 0.95 at 0.25 s, peak 1.08, settles; stop at 1.12 (velocity × −0.3). `bubbles {kind:'pollen'}` when open first passes 0.5 (≈ 0.16 s). A flower still partly open (re-tapped while folding) springs open at once, keeping its speed, + the hop |
| **fold** (turn back) | `open'' = 14²·(0 − open) − 2·0.85·14·open'` (never below 0, no bounce) → half shut 0.11 s, open < 0.02 at ≈ 0.32 s → `clack {v}` + squash ≈ 0.05 + sway kick −0.72 rad/s (peak ≈ 0.057 rad). A tap before the clack re-blooms it (no clack) |
| **droop + shiver** | last 0.45 s of the mismatch show, both flowers together: `droop` spring (ω 20, ζ 0.75) to 1 (≥ 0.9 after ≈ 0.12 s, clamped 0..1); `wiggle = 0.05·sin(2π·12·t)·edge(t)` (6 ms soft edges); at the fold `droop` springs back to 0 |
| hint peek | half swell (±0.03) at once; petals spring to 0.20 0.2 s after the hint, held 0.45 s, then fold silently; glow 6 s |
| peek / hide | every bud blooms (hide: folds) in slot order every 0.05 s (hide in reverse; sway kick 0.15); hold `peek` once all ≥ 0.95; `play` once every flower is < 0.5 and folding |
| cheer | 0.7 s after the last pair: 1.2 s; per flower (slot order, 0.06 s apart): half-fold dip to 0.35 (ω 22, 0.14 s) and bloom again (pollen), 0.04·h / 0.2 s hop, sway kick +0.15; ends open; Bin spins |
| landing squash | spring ω 18 ζ 0.35, velocity kick → first peak ≈ the asked peak (bloom hop 0.03, fold 0.05, sprout 0.03, cheer 0.015); range −0.12..1 |
| sway on the stem | `swing'' = −9²·swing − 2·0.25·9·swing'` (≈ 1.4 Hz), clamp ±0.08, no breeze; kicks at landings / the fold |
| **sprout** (phase deal) | buds sprout in a seeded order (never plain slot order) every 0.09 s; each: `grow'' = 11²·(1 − grow) − 2·0.59·11·grow'` from 0 (clamp 0..1.12) → ≥ 0.98 after 0.24 s (→ `land {deal, hard:false}`, deal = 1, squash 0.03), peak 1.09 at ≈ 0.33 s, ±1 % from 0.55 s, then exactly 1; `dealRot` starts at ±0.18 (sign seeded from `c.seed`) with no speed, `dealRot'' = −8²·dealRot − 2·0.3·8·dealRot'` (≈ 0.03 rad after 1 s, snapped to 0 below 2e-4); grow / sway keep settling into the peek. `peek` 0.25 s after the last bud has grown. Last grown: 4 buds 0.51 s, 8 buds 0.87 s, 10 buds 1.05 s. Taps ignored; buds closed. Resize mid-sprout → every bud at rest at once (grow = deal = 1, no sway, no more deal / land), peek 0.25 s later |
| idle bob | none |
| scroll | camera pans W in 1.6 s (smooth-step) |
| hornbill swing | Suri's screen-space tow, unchanged numbers |

## 6. Rules
As Suri: taps only in `play` / shown mismatch, ≤ 2 open, third-tap reset after 1.25 s, 3 same taps → hint, stars, hints (2 mismatches in
a row, **cooldown 6 s**), idle nudges 12 s, **backoff ×1.5 up to 30 s** (12 / 30 / 57 / 87 s), hint from the 2nd nudge, 4 trees per
chapter (**Talk after ≥ 3 once the chapter passed 75 s**), surprise round index 2 of every chapter, 3–5 s after play starts.

## 7. CONFIG changes vs Suri
**Bloom**: `swellTime 0.10, swellAmp 0.06, openDelay 0.06`, `hopOver 0.03, airOver 0.16`, `openOmega 14, openZeta 0.6`, `openMax 1.12,
openStopBounce 0.3`, `bubblesAt 0.5, bubblesDy 0.40`, `squashOver 0.03`, `squashMin −0.12`. **Fold**: `foldOmega 14, foldZeta 0.85, foldAt
0.02`, `squashBack 0.05`. **Mismatch**: `shiverAmp 0.05, shiverHz 12, shiverTime 0.45`, `droopOmega 20, droopZeta 0.75`. **Hint**:
`hintPeekOpen 0.20` (delay 0.2, hold 0.45). **Cheer**: `hopSmall 0.04, airSmall 0.2, cheerDip 0.35, cheerDipTime 0.14, cheerOmega 22`.
**Sway**: `swingOmega 9, swingZeta 0.25, swingMax 0.08`, `swingKick 0.2, swingKickBack 0.72, swingKickWave 0.15, swingCheer 0.15`.
**Sprout**: `dealStagger 0.09`, `growOmega 11, growZeta 0.59, growLand 0.98, growMax 1.12`, `dealRot0 0.18, dealRotOmega 8, dealRotZeta 0.3`,
`dealPeekDelay 0.25`, `dealSquash 0.03`, `dealHand` (kept). **Rules**: `chapterTimeLimit 75`, `bloomDx 0.42`. `lidAngle` and `clackMinV`
stay for old readers (unused). **Removed**: `clackTime, hopBack, airBack, dealStartK, dealStartGap, dealSide, dealVt, dealT0, dealAir,
dealV0, dealDrag, dealCushion, dealLandV, dealFlutterA, dealFlutterCycles, dealFlutterRot, swingKickDeal`.

## 8. Weather (`JB.Weather`, fixed 1/60 s steps; hard cap 140, ambient ≤ 110)
`NAMES = ['spring', 'summer', 'autumn', 'winter']` (`SEASONS` alias). Every number and colour crossfades over 2.5 s (rain / drips / mist
fade in and out with it). Ambient fields: `skyTop, skyBottom, horizon` (#RRGGBB), `tint` (rgba or null), `raysColor`, `sun, sunSize, sunX,
sunY`, `moon, moonX, moonY` (winter: **the pale sun disc behind the mist** — draw `moon.svg`), `rays` (sunbeams through the canopy 0..1),
`mist` (fog bands 0..1), **`rain`** (0..1 shower), **`rainSlant`** (rad, ≈ 8° + a little breeze, 0.08–0.2), **`drips`** (0..1 drops from
the canopy), **`wet`** (0..1 wet sheen / puddles: autumn 1, winter 0.3), `darkness`, `night` (0 everywhere), `wind` / `current` (breeze px/s,
±40), `gust`, `sway`, `light`, `cloudSpeed`, `mood / season / name`; `stars`, `caustics`, `surface`, `snow`, `rainbow` are always 0.
`clouds[]` in the upper sky (y ≤ 0.2·H): spring 2, summer 1, autumn 3 with **`grey: true`** (tint them grey-white), winter 2 pale mist puffs.

| season | skyTop → skyBottom (= horizon) | ambient | particles (kind → sprite) |
|---|---|---|---|
| 0 spring | `#BFE3EE → #E8F3DA` | sun 0.8 at (0.22, 0.10), rays 0.5 `#FFF6D8`, mist 0.1, breeze ≈ 9 | 14 `petal` (`petal_a/b`, falling 28–48 px/s, swaying, tumbling: `flipX`), 3 `flutter` (`dragonfly_s` as little butterflies: looping path, `p.flap` 0..1 wing phase, `flipX` = heading), 8 `pollen` |
| 1 summer | `#A9DDF0 → #F4F0C8` | sun 1 (size 1.1) at (0.55, 0.08), rays 1 `#FFF4C8` | 10 `pollen`, 4 `darter` (`dragonfly_s`: hover-jitter, then a 0.25 s dart), 4 `leaf` (`leaf_a`: pendulum flutter, `rot` tilts with the swing) |
| 2 autumn (rainy) | `#A8BCC4 → #D9DEC8` | sun 0.3 at (0.8, 0.12), rays 0, `rain 1, drips 1, wet 1`, darkness 0.06, mist 0.25, tint `rgba(150,170,180,.04)`, breeze ≈ 12 | 74 `rain` (sprite **`rain`**, a vertical streak 16–28 px drawn rotated by `p.rot = −rainSlant`; 62 in `back`, 12 faint in `front` α ≤ 0.38; 720–900 px/s; ≈ 22 % of the drops that reach the ground splash), 8 `drip` (sprite **`drip`**: swells on a leaf tip in the top 28 % for 0.8–2.2 s, falls with g 980, splashes), 6 `leaf` (`leaf_b` amber) + splash particles |
| 3 winter (misty) | `#D5E2E2 → #EEF2E8` | moon 1 at (0.7, 0.14), `mist 1`, rays 0.12, tint `rgba(190,215,225,.08)`, wet 0.3 | 20 `dew` (sprite **`dew`**: fixed spots in the jungle band, twinkling, 6–12 s each), 6 `mist` (sprite **`mist`**, 140–240 px soft puffs drifting right, α ≤ 0.32·mist), 4 `leaf` (`leaf_a`) |

Bursts: `burst(x, y, {kind:'dust', w})` = **leaf-bit puff** (5–6 `puff` particles colour `#A9C29A` (kind `puff`, front, 14–24 px, spread
sideways, lifting, 0.5–0.8 s) + 2–3 tiny `leaf_a` bits (kind `leafbit`, 7–11 px, pop up and tumble down, 0.6–0.8 s)); **`burst(x, y,
{kind:'bubbles' | 'pollen', n (8)})`** = golden pollen sparkles (kind `bubbles`, sprites `pollen` / `sparkle` alternating, 4–10 px, spray
out 60–150 px/s mostly upward, air drag e^{−6t}, then drift up 10–22 px/s, twinkle, fade, life 0.6–0.9 s, `p.pollen = true`); **NEW
`burst(x, y, {kind:'splash', layer?})`** = one ring (kind / sprite **`ring`**: radius `p.r` 2 → 10–16 px in 0.3–0.4 s, α 0.6 → 0) + 2–3
droplets (kind `droplet`, sprite `dot`, 2.5–4 px, hop out with g 980); `confetti`, `petals` (blossom petals + leaves tossed up), `puff`,
`sparkle` as Suri. `Weather.SPRITES` lists every sprite a particle can carry:
`petal_a petal_b dragonfly_s pollen leaf_a leaf_b rain drip dew mist sparkle star puff confetti_a confetti_b dot ring`.

**What render.js must add** (today it draws sprites by name and has no `rain/drip/dew/mist/ring`): load `particles/rain|drip|dew|mist.svg`;
draw `ring` in code (ellipse stroke `p.r × 0.35·p.r`, ≈ 1.5 px, white at `p.alpha`); stop treating `leaf_a/b` as "upright" (leaves now
carry a real tilt in `p.rot`; `bubble` can leave the list); tint `clouds[i].grey` clouds; `amb.rain` / `amb.wet` / `amb.drips` may also
drive a faint rain veil, wet sheen and puddle shine (particle alphas already include `rain` / `drips` / `mist`); `amb.mist` fog bands
(DESIGN: 2–3 bands, alpha ≤ 0.45 — today's band + ellipse can reach 0.5 at mist 1); no surface line / caustics / stars (all 0).

## 9. Bot
As Suri: plays only via `pointerDown` (tap point ±0.25·size), waits while `!w.interactive` (scroll, sprout, peek, hide) and while a pair is
checked; remembers a face seen fully open or in a hint peek (`open > 0.15`; the hint opens to ≈ 0.20).

## 10. Playtest
See `tests/sim/out/pt_quick.md` (`node tests/sim/playtest.js --n 1 --name quick`: 400 sessions, all ages 3–7 × 10 drivers × en/vi × 4
viewports). Unit tests 49 / 49 in ≈ 65 s.

## 11. Files
`game/js/rng.js`, `content.js`, `world.js`, `weather.js`, `bot.js`; `tests/unit/run.js` (+ `load.js`); `tests/sim/*`; reports in
`tests/sim/out/`.
