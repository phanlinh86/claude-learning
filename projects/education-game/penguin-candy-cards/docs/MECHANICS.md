# Kiki's Candy Cards — Mechanics (rng · content · world · weather · bot)

Owner: mechanics engineer. Contract: `DESIGN.md` §1, §1.1, §1.2, §2, §4. Built on Popo's Star Pods / Bao's Dino Stones
(`../elephant-space-pods/docs/MECHANICS.md`, `../panda-dino-stones/docs/MECHANICS.md`); every rule this file does not change is
theirs. **This file wins where it differs from DESIGN** (§0). Internal ids keep Bao's names (stone = card, ledge = wafer shelf,
dig site = shop window, Bao = Kiki, pterosaur rope = the cotton-candy balloons' string, `ptero_baby` = bluebird, `trike` =
cotton-candy lamb, `dragonfly` = lollipop butterfly). Every tuned number lives in `KC.CONFIG` (`game/js/world.js`, commented) and
can be overridden per world: `new KC.World({ config: { roundDoneTime: 1 } })`.

Tests: `node tests/unit/run.js` (47 tests, ≈ 70 s; `node tests/unit/run.js deal` runs the tests whose name contains "deal").
Playtests: `node tests/sim/playtest.js [--n 6] [--name x]` (→ `tests/sim/out/pt_<name>.md`), `node tests/sim/determinism.js`,
`node tests/sim/content_stats.js`, `tune.js --config '{…}'`, `pt_*.js`.
Units: logical px (short side 720), seconds, radians, y down; rot / angle > 0 = clockwise (canvas `rotate`).

## 0. Deviations from DESIGN.md
| # | DESIGN says | the code does | why |
|---|---|---|---|
| D1 | turn-back apex not given | turn-back apex **0.11·h** / 0.32 s; hint 0.06·h / 0.24 s; cheer 0.10·h / 0.30 s | a lower, quicker "put it back" |
| D2 | hop "real gravity" | every hop is an exact parabola with g = 8·Af/T² (Af = min(apexK·h, hopMax)): a clamped hop keeps its airtime (lower g) so the turn timing is the same on every viewport. A re-launch mid-air rises to max(h0, Af) with the same g and lands later | match / peek / mismatch timers never depend on the room |
| D3 | rock "sign from fdir" | kick at the landing, sign **−fdir** (the card rocks back toward the side that lifted) for turn-over / turn-back / hint; peek wave −fdir (= −1), hide wave against the current rock, cheer +1 for all; deal = the flight direction | — |
| D4 | deck "`w.bao` hand position" | `w.dealFrom = shoulder + (0.22·h, 0.06·h)` (Kiki's flipper tip at rest on her marshmallow; h = Kiki's height) | the arm points at each card she deals |
| D5 | deal apex "≥ 60 px above the higher of source / slot" | apex rise = max(60, 0.18·|Δx|) px above the higher card centre, clamped so the spinning card (radius 0.71·h) stays 8 px under the safe top and under `layout.hud` / `hudKeep` where it passes under them; if even that has no room the apex is the higher end (half-parabola) | no card leaves the screen or covers the HUD |
| D6 | — | the cards wait in the deck (`deal = 0`, not drawn) during the scroll; `dealStart {n, x, y, level, round}` event at the deal start | voice line on a chapter's first round; renderer may show the deck |
| D7 | Popo D7–D28 | unchanged (critter event `{critter, action, x, y}`, swing plan, lean, arm clamp, mismatch 1.6 s (ages 3–4: 1.8), chapter limit 70 s after ≥ 3 rounds, surprise 3–5 s, critter-vs-card priority, resize mid-swing, topic rotation, `baoHead`) | — |

## 1. API
`setViewport(W, H, ins)`, `setAge`, `setLang`, `newSession({lastTopics, lastTopics2}?)`, `startLevel(i)`, `update(dt)`, `drainEvents()`,
`pointerDown(x, y)` → card id │ `'critter'` │ `'bao'` │ `null` (a card that turns over takes its axis from (x, y)), `pointerMove`,
`pointerUp`, `cancelDrag()`, `hint()`, `talkAnswer(id)`, `skipTalk()`, `prompt()`, `cardById(id)`, `cardRect(c)` (card at rest — no hop,
rock or deal offset; hit tests use it + 10 px), `critterRect()`, `baoBox()`. World field **`w.dealFrom {x, y}`** (Kiki's deck).
Statics: `KC.World.logicalSize`, `computeLayout`, `chooseGrid`, `vineY(row, x)` (= the shelf top = the row's card bottoms, flat),
`leafBounds(c, swing?, hop?)` (= `stoneBounds`), `hopRoom(L, g, slot, cfg)`, **`hopH(air, t)`** (the hop parabola; old name `floatH`),
`planSwing`, `baoHead`, `rectGap`, `overlapArea`, palettes `ROCKS, LEDGES, FLAGS, FERNS, KINDS` (+ old names).
Phases: `scroll → **deal** → peek → hide → play ⇄ resolve → cheer` (also the first round of a chapter: intro → scroll → deal).

### Events (changes vs Popo in bold)
| event | fields |
|---|---|
| `scroll` / `round` | as Popo (`round.surprise` ∈ `ptero_baby│trike│dragonfly│null`) |
| **`dealStart`** | `n, x, y` (= `w.dealFrom`), `level, round` — once per deal |
| **`deal`** | `i, id, x0, y0` (deck = card centre at launch), `x1, y1` (card centre at rest), `T` (flight s) — at each launch (audio "fwip") |
| `swing` | `leap → grab → release → land` (Kiki on the balloons' string; once each per scroll; resize → one `land {skipped}`) |
| `flip` / `tap` | as Popo |
| **`land`** | `i, id, x, y` (= the bottom point `(c.px, c.py)`), `hard`, `kind` ∈ `over│back│hint│cheer│deal`, **`axis, fdir`** — **at touchdown** (hard: over / back / deal). Renderer: icing-sugar puff `weather.burst(x, y, {kind:'dust', w: c.w})` + "tock". A re-launch mid-air replaces the hop (no land for it) |
| `clack` | `id, v` — at a turn-back landing (`v` 8), with `land {kind:'back'}` |
| `match` / `mismatch` / `hint` / `idle` | as Popo |
| `bloom` | `id, x, y` — **the lollipop pops up out of the shelf** at `(c.px + 0.40·c.w, c.py)` (shelf-fixed: no rock, no hop); twice per match 0.15 s apart; spawn the wrapped sweet here |
| `cheer` | `x, y` = top-band (awning) centre |
| `critter` | **ptero_baby** (bluebird) `enter, land, tap, leave`; **trike** (lamb) `enter, stop, tap, hop {big}, leave`; **dragonfly** (butterfly) `enter, tap, leave` |

## 2. Renderer contract
Interpolate every `v` with its `_v` partner: `v' = _v + (v − _v)·w.alpha`. Card partners `_px _py _popen _pflip _pbloom _pbounce _pswing
_phop _psquash _pbob` **`_pdeal _pdealX _pdealY _pdealRot`**; frozen old cards: `_pswing` (hop, squash, bob 0, deal 1); world `_pscroll
_pscrollT`; Kiki as Popo; string `_ppx _ppy _phx _phy _pang _pex _pey _palpha _pfly _pflyX _pflyY`; critter `_px _py _prot _phy`.

### 2.1 Cards `c` (all states drawn; matched cards stay)
Fields: `x, y` centre at rest; `w = h`; `px = x, py = y + h/2` (shelf top), `stem 0`; `open'` 0 back … 1 face (≤ 1.12 overshoot);
**`axis` `'x'│'y'`, `fdir` ±1**; `hop` px ≥ 0; `squash` 0..1 (peak ≈ 0.12); `swing` rad rock (|swing| ≤ 0.12); `bob` **always 0**;
**`deal`** 0 in the deck … (0, 1) in flight … 1 at rest; **`dealX, dealY`** px offset of the card centre from rest; **`dealRot`** rad;
`light`, `bloom` 0..≈1.2, `bounce` px, `wiggle` rad, `glow`, `seed`, `row`, `hopMax` px.
```
dx = (phase 'scroll' ? w.buildingDx : 0)
if (c.deal <= 0) skip                        // still in Kiki's deck (optional: draw a little deck at w.dealFrom while phase 'deal')
else if (c.deal < 1) {                       // in flight: face-down, spinning about its centre, no squash / rock
  translate(c.x + dx + dealX', c.y + dealY'); rotate(dealRot');
  KC.CardArt.drawLeaf(ctx, c.w, c.h, c.face, 0, {axis, fdir, …})
} else {                                     // on the shelf
  translate(c.px + dx, c.py − hop'); rotate(swing');        // rock about the bottom point
  scale(1 + 0.5·squash', 1 − squash');                       // landing squash about the bottom
  translate(0, −c.h / 2);                                    // card centre
  KC.CardArt.drawLeaf(ctx, c.w, c.h, c.face, open', {axis: c.axis, fdir: c.fdir, lift: hop' / (0.16·c.h), light, glow, bounce', wiggle, …})
}
// CardArt applies the §1.1 flip: k = cos(open'·π) → axis x scale(k, 1) / axis y scale(1, k); k < 0 = the face side (drawn with |k|);
// perspective shear 0.18·sin(open'·π)·fdir (axis x → y-skew, axis y → x-skew; the lifting edge nearer)
// the lollipop: at (c.px + 0.40·c.w + dx, c.py) — shelf-fixed, size ∝ bloom'
```
`axis` / `fdir` change only at a launch (never mid-air): turn-over from the touch (`|dx| ≥ 0.8·|dy|` → x, fdir = sign dx, else y,
fdir = sign dy; 0 → +1), turn-back keeps the axis and reverses fdir, peek wave `slot % 2 ? 'y' : 'x'` with fdir +1 (the hide wave
reverses it), hint lift `'x'`, +1. Hit tests ignore hop / rock / deal.

### 2.2 Shop window, Kiki + balloons, critters
- Shop window (`w.building`, `layout.grid.building`): as Popo's station (fields + old names); `rows[i].y` = the shelf **top** = the row's
  card bottoms (cards stand ON the shelf, no gap); `thick = 0.16·cw`; awning = top band `roofH = 0.30·cw`.
- Balloons + string = Popo's rocket tether, same numbers: `(px, py)` = the balloons' knot = string top; after the release they float
  off up-right (`flyX = 220·fly²`, `flyY = −260·fly²`).
- **bluebird** (`ptero_baby`) / **lollipop butterfly** (`dragonfly`): as Popo's satellite / comet (perch, boxes, loop).
- **cotton-candy lamb** (`trike`): sprite / box / floor as Popo (`144 × 96`, `y = groundY + 52`, `hy` lift, `rot`, `sx/sy`, `nod`) with
  **normal gravity** `trikeG 980`: trot steps 40–52 px, apex 9 px, ≈ 0.27 s each, back to back; stops at `x ≥ max(W/2 − 40, baoRect
  right + 40 + 65)` for 2.5 s (nods every 0.8 s), trots off right; tap → a 90 px hop (rise ≈ 0.43 s). Behind Kiki.

## 3. Content
Unchanged from Popo (age 4 = colours · shapes · counting 1–5 · animal homes; `KC.HOMES` dog–kennel … spider–web; `validate()` self-check).

## 4. Layout (DESIGN §2)
As Popo: aspect 1, min 120 px (≤ 4) / 104 (5+), cap 200, gap x `max(18, 0.16·cw)`, gap y `max(30, 0.26·cw)`, pad `max(26, 0.22·cw)`,
roofH 0.30·cw. `hopMax = hopRoom` (≥ 0.20·h on every tuned grid; the hop needs 0.16·h). Age 4, 3 pairs: iPhone landscape 4×2 181 px ·
iPhone portrait 2×3 200 · iPad landscape 3×2 181 · iPad portrait 3×2 164 · 16:9 4×2 181. Smallest card in a tuned round 114 px.

## 5. Motion (fixed 1/120 s sub-steps)
| element | model and numbers |
|---|---|
| **hop-flip** | turn-over: apex `Af = min(0.16·h, hopMax)` at T/2, touchdown at **T = 0.42 s** (`hop = v0·t − ½g·t²`, v0 = 4Af/T, g = 8Af/T²); `open = o₀ + (1 − o₀)·smooth(t / (0.50·T))` (≥ 0.95 at ≈ 0.18 s); at touchdown `land`, `open` gets +1.6 /s → spring (ω 14, ζ 0.45, stop 1.12) overshoots ≈ 1.06 and settles. Turn-back: 0.11·h / 0.32 s, `open = 0` at touchdown + `clack {v: 8}` |
| landing squash | spring ω 18 ζ 0.35, kick → peak ≈ 0.12 for a full turn-over (∝ fall height; soft kinds × 0.6) |
| **rock** | `swing'' = −7²·swing − 2·0.18·7·swing'`, clamp ±0.12, no breeze; kicks **at the landing**: turn-over 0.8 rad/s (peak ≈ 0.09), turn-back 0.6, hint 0.35, waves 0.4, cheer 0.45, deal 0.5. Period ≈ 0.91 s |
| idle bob | **none** (`bob = _pbob = 0`) |
| **deal** | after the scroll settles: card `slot` launches at `0.09·slot` s; flight `T = 0.45 + 0.10·min(1, dist/900)` s; x linear, y parabola through the apex (§0 D5) with `g = 2·((√a + √b)/T)²`; spin `dealRot = −sign(Δx)·turns·2π·(1 − u)²`, turns 1–1.5 (seed); touchdown → `land {kind:'deal', hard:true}`, squash peak ≈ 0.10, rock kick 0.5·sign(Δx); peek **0.25 s after the last landing**. 4 cards ≈ 1.07 s, 10 cards ≈ 1.61 s. Taps ignored. Kiki's arm points at each card as it leaves. Resize mid-deal → every card at rest at once (no more deal / land events), peek 0.25 s later |
| hint lift | the hinted face-down card hops 0.06·h / 0.24 s while `open` springs to 0.3 (axis x); glow 6 s |
| peek / hide | every card hop-flips in slot order every 0.05 s; hold `peek` once all ≥ 0.95; flip back in reverse; `play` once every card is < 0.5 and turning back |
| match / mismatch / cheer | as Popo (cheer: every card hops 0.10·h in slot order 0.06 s apart, Kiki somersaults) |
| scroll / string swing | Popo's planner unchanged (scroll 1.6 s) |

## 6. Rules
As Popo: taps only in `play` / shown mismatch (never in scroll / deal / peek / hide), ≤ 2 turned, third-tap reset after 0.8 s, 3 same taps
→ hint, stars, hints (2 in a row, cooldown 6 s), idle nudges 12 / 30 / 57 / 87 s, 4 shop windows per chapter (Talk after ≥ 3 once past
70 s), surprise round index 2 of every chapter, 3–5 s after play starts.

## 7. CONFIG changes vs Popo
**Changed**: `hopOver 0.16, airOver 0.42, hopBack 0.11, airBack 0.32, hopSmall 0.10, airSmall 0.30, hopHint 0.06, airHint 0.24`;
`squashPeak 0.12`; `swingOmega 7, swingZeta 0.18, swingMax 0.12, swingKick 0.8, swingKickBack 0.6, swingKickHint 0.35, swingKickWave 0.4,
swingCheer 0.45`; `trikeStep [40, 52], trikeApex 9, trikeG 980, trikeBigApex 90`.
**Added**: `axisK 0.8`, `dealStagger 0.09`, `dealAir [0.45, 0.55]`, `dealRise 60`, `dealRiseK 0.18`, `dealTopGap 8`, `dealTurns [1, 1.5]`,
`dealPeekDelay 0.25`, `dealSquash 0.10`, `swingKickDeal 0.5`, `dealHand [0.22, 0.06]`. **Removed**: `floatRise`, `bobAmp`, `bobPeriod`.

## 8. Weather (`KC.Weather`, fixed 1/60 s steps; hard cap 140, ambient ≤ 110)
`NAMES = ['spring', 'summer', 'autumn', 'winter']`; `ambient` keys as Popo; every number crossfades over 2.5 s. A pastel **daytime** sky:
`stars 0` (draw none), `night 0`, `darkness 0`, `moon 0`, `sunSize 1` every season, soft white clouds (alpha 0.85–0.95).

| season | sky top → bottom (horizon) | ambient | particles |
|---|---|---|---|
| 0 spring | `#BFE3F2 → #F7E3EA` (`#FBEDEF`) | sun 1 at (0.22, 0.16), rays 0.4, mist 0.3, wind 5 + gust 5 | 12 blossom petals (`petal_a/b`) + 8 sugar sparkles (`pollen`) |
| 1 summer | `#A8D8F0 → #EAF5F2` (`#F5F8EA`) | sun 1 at (0.8, 0.12), rays 0.9, light 1 | 12 `glint` (sprite `sparkle`) + 4 sugar sparkles |
| 2 autumn | `#C9D9E6 → #F4E2C8` (`#F8E6CC`) | sun 0.85 at (0.8, 0.24), **wind 8 + gust 16** | 14 toffee leaves (`leaf_a/b`; gusts +90 px/s) + 3 sparkles |
| 3 winter | `#CFDCE8 → #EEF2F6` (`#F4F6F9`) | sun 0.5, mist 0.4, **snow 1** | 44 `snow` back + 8 big front flakes |

Every sky colour is less saturated than every answer colour. `burst(x, y, {kind:'dust', n (8), w})` = a card's **icing-sugar puff**:
kind `puff`, sprite `puff`, **`color '#FFF8EE'`** (white-cream), front layer, 14–24 px, spreads 30–90 px/s sideways along the shelf,
lifts 6–28 px/s, fades from alpha ≈ 0.6 over 0.45–0.75 s. Other bursts as Popo.

## 9. Bot
As Popo: plays only via `pointerDown` (tap point ±0.25·size → every axis / fdir gets exercised), waits while `!w.interactive` (scroll,
deal, peek, hide) and while a pair is checked.

## 10. Playtest (`node tests/sim/playtest.js --n 1 --name quick`: 400 sessions, 95 s)
Typical 4-year-old: session **375 s (p90 383, max 400)**, **chapter 94 s (83–103)**, round 21.6 s; typical all ages max 422 s; careful
4-year-old p90 409 s; 400 / 400 finished, 0 stuck / NaN / errors; Kiki keep-out + string swing 0 / 148 671 checks; smallest card 114 px.
Every verdict line PASSes. Determinism: all cases replay identically. Unit tests 47 / 47.

## 11. Files
`game/js/rng.js`, `content.js`, `world.js`, `weather.js`, `bot.js`; `tests/unit/run.js` (+ `load.js`); `tests/sim/*`; reports in
`tests/sim/out/`.
