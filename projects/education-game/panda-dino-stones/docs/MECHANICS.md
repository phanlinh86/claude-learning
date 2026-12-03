# Bao's Dino Stones — Mechanics (rng · content · world · weather · bot)

Owner: mechanics engineer. Contract: `DESIGN.md` §1, §2. Built on Lolo's Jungle Leaf Match (`../monkey-jungle-leaves/docs/MECHANICS.md`);
every rule this file does not change is Lolo's (and Gigi's before her). **This file wins where it differs from DESIGN** (§0).
Every tuned number lives in `BS.CONFIG` (`game/js/world.js`, commented) and can be overridden per world:
`new BS.World({ config: { roundDoneTime: 1 } })`.

Tests: `node tests/unit/run.js` (42 tests, ≈ 70 s; `node tests/unit/run.js rocking` runs the tests whose name contains "rocking").
Playtests: `node tests/sim/playtest.js [--n 6] [--name x]` (writes `tests/sim/out/pt_<name>.md`), `node tests/sim/determinism.js`,
`node tests/sim/content_stats.js`, `tune.js --config '{…}'`, `pt_*.js`.
Units: logical px (short side 720), seconds, radians, y down; rot / angle > 0 = clockwise (canvas `rotate`).

## 0. Deviations from DESIGN.md
| # | DESIGN says | the code does | why |
|---|---|---|---|
| D1 | `critter {type, action}` | **`critter {critter, action, x, y}`** (`critter` ∈ `ptero_baby│trike│dragonfly`); trike `hop` only for the big (tapped) hop, with `big: true` | `type` is the event name; trot steps every 0.29 s would spam audio |
| D2 | "ledges run 0.3·cw past the outer stones" | `min(0.3·cw, pad)` — a ledge never leaves the site rect (pad = 0.22·cw < 0.3·cw) | the pillars / site edge |
| D3 | "airtime ≈ 0.42 s, open runs during the airtime" | `open` reaches the target at **55 %** of the airtime (`openEase`): ≥ 0.95 after ≈ 0.19 s — exactly Lolo's flip timing; the stone somersaults on the way up and falls back face-up | match check / peek hold / mismatch timer start as tuned; the face is visible longer than before |
| D4 | — | a hop's apex is clamped to `c.hopMax` = room above the stone up to board top − 12 px (or hudKeep bottom + 8); the airtime stays | never into the bubble / HUD (tested on 12 viewports) |
| D5 | — | no single column of stones (≥ 4 stones); board C (portrait, full height) is **bottom-aligned** (as low as Bao's keep-out allows) | square stones on 720×1600 picked a 1×4 column / left 150 px empty above the floor |
| D6 | pterosaur feet anchor | `py = ins.top + pteroFeetY (56)` (Lolo: 30 px above the screen top) — the planner still finds 15–30° swings, scroll 1.6 s on all 12 viewports, L 374–1 253 px | the pterosaur must be on screen |
| D7–D22 | Lolo's D6–D22 | unchanged (Bao keep-out / room, swing plan, lean, arm clamp, mismatch 1.6 s (age 3: 1.8), chapter limit 75 s, surprise delay 3–5 s, critter-vs-stone priority, resize mid-swing, topic rotation, `baoHead`) | — |

## 1. API
`setViewport(W, H, ins)`, `setAge`, `setLang`, `newSession({lastTopics, lastTopics2}?)`, `startLevel(i)`, `update(dt)`, `drainEvents()`,
`pointerDown(x, y)` → stone id │ `'critter'` │ `'bao'` │ `null`, `pointerMove`, `pointerUp`, `cancelDrag()`, `hint()`, `talkAnswer(id)`,
`skipTalk()`, `prompt()` → `{promptKey, params}`, `cardById(id)`, `cardRect(c)` (unrotated stone at rest; hit tests use it, + 10 px),
`critterRect()`, `baoBox()`.
Statics: `BS.World.logicalSize`, `computeLayout`, `chooseGrid`, `vineY(row, x)` (= the ledge top, flat), **`leafBounds(c, swing?, hop?)`**
(= `stoneBounds`: axis-aligned box of the stone rocked about its bottom contact point and lifted by hop), **`hopRoom(L, g, slot, cfg)`**,
`planSwing`, `baoHead`, `rectGap`, `overlapArea`, palettes **`ROCKS`, `LEDGES`** (`[base, dark]`), **`FLAGS`, `FERNS`**, `KINDS`
(`quarry│mesa│cliff`); old names `LEAVES = ROCKS`, `BARKS = LEDGES`, `FLOWERS = FERNS`.
States / phases / world fields: as Lolo (`scroll → peek → hide → play ⇄ resolve → cheer`).

### Events (changes in bold; the rest as Lolo)
| event | fields |
|---|---|
| `scroll` / `round` | as Lolo; `round.surprise` ∈ `ptero_baby│trike│dragonfly│null`; `building` = the dig-site palette (§2.1) |
| `swing` | `leap → grab → release → land` (Bao on the pterosaur's rope; exactly once each per scroll; resize → one `land {skipped}`) |
| `flip` / `tap` | as Lolo |
| **`land`** | **`i` (index in `w.cards`), `id`, `x, y` (= the bottom contact point `(c.px, c.py)`), `hard` (true for a turn-over / turn-back, false for a cheer / hint hop), `kind` ∈ `over│back│cheer│hint`** — every hop landing: dust puff (`weather.burst(x + dx, y, {kind:'dust', w: c.w})`), soft clack; louder when `hard` |
| `clack` | `id, v` — **at a turn-back landing (`v` = 8)** (+ Lolo's rule for a partial hint lift falling back fast, v ≥ 4). One per turn-back; it comes together with `land {kind:'back'}` |
| `match` | as Lolo, homes: **`animal, home`** (no `food`) |
| `bloom` | `id, x, y` — the fern unfurls out of the ledge at **`(c.px + 0.40·c.w, c.py)`** (ledge-fixed, it does not rock); twice per match 0.15 s apart; spawn the dragonfly particle here |
| `cheer` | `x, y` = top-band centre `(B.x + B.w/2, B.y − B.roofH/2)` |
| `critter` | `critter, action, x, y` — **ptero_baby**: `enter, land, tap, leave` (leave = flies off at the cheer); **trike**: `enter, stop, tap, hop {big:true}, leave`; **dragonfly**: `enter, tap, leave` (leave only when untapped, off the top) |
Removed: `walk`, `deal`, `reward`, `shuffle`, `golden`.

## 2. Renderer contract
Interpolate every `v` with a `_v` partner: `v' = _v + (v − _v)·w.alpha`. Partners: stones `_px _py _popen _pflip _pbloom _pbounce _pswing`
**`_phop _psquash`**; frozen old stones `_pswing` (their `hop`, `squash` are 0); world `_pscroll _pscrollT`; Bao as Lolo; vine `_ppx`
**`_ppy`** `_phx _phy _pang _pex _pey _palpha` **`_pfly _pflyX _pflyY`**; critter `_px _py _prot _phy`. Do not interpolate `tail` / dragonfly
`flap` across their 2π wrap.

### 2.1 Dig site (`w.building`, `layout.grid.building`)
`w.building = {rock, rockDark, sand, ledge, ledgeDark, flag, fern, rope, ropeDark, kind, seed}` + old names (`bark = rock, barkDark,
leaf = ledge, leafDark, moss = fern, vine = rope, vineDark, flower = flag`); `rock` and `flag` always differ from the previous site.
`R = layout.grid.building = {x, y, w, h, roofH, pad, rows, door: null}`: grid rect grown by `pad = max(26, 0.22·cw)` on the sides and top,
down to `groundY + 4`; top band `roofH = 0.30·cw` above `R.y` (flags / rope fence, purely visual, may run under the HUD).
**Ledges** `R.rows[i] = {y, ye (= y), x0, x1, sag: 0, top, thick}`: `y` = ledge top = the row's stone bottoms, `top` = the row's stone tops,
`thick = 0.16·cw`, `x0/x1` run `min(0.3·cw, pad)` past the outer stones (board C's short last row starts at its first stone, never over Bao).
`vineY(row, x) = row.y`. Camera / parallax / old site at `prevDx` / `lastBuilding` behind Talk: as Lolo.

### 2.2 Stones `c` (all states drawn; matched stones stay)
```
X = c.px + dx, Y = c.py − hop'                       // bottom contact point, lifted by the hop
ctx.translate(X, Y); ctx.rotate(swing');             // rocking about the bottom
ctx.scale(1 + 0.5·squash', 1 − squash');             // landing squash about the bottom (suggested)
ctx.translate(0, −c.h / 2);                          // stone centre
BS.StoneArt.drawLeaf(ctx, c.w, c.h, c.face, open', {…, light, glow, bloom: 0, bounce', wiggle, sprite, alpha})
// the fern: draw at (c.px + 0.40·c.w + dx, c.py) un-rotated, size ∝ bloom'
```
Fields: `x, y` centre at rest; `w = h` (aspect 1); **`px = x, py = y + h/2`, `stem = 0`**; `open'` 0 plain top … 1 turned over (geode + face),
up to 1.12 overshoot, `sy = cos(open'·π)` (turn about the horizontal axis); **`hop` px ≥ 0 (whole stone up)**, **`squash` 0..1**,
**`swing` rad rocking (|swing| ≤ 0.12)**; `light` amber glow; `bloom` 0..≈1.2 fern; `bounce` px the FACE hops inside the geode;
`wiggle` rad face "no-no"; `glow` hint halo; `seed`; `row`; `hopMax` px. Hint: the stone does a small hop and `open` springs to ≈ 0.3.

### 2.3 Bao + the pterosaur rope (`w.bao.vine` during the scroll)
Bao as Lolo (seat = the boulder `env/log.svg`). `V = {px, py, len, held, ang, hx, hy, ex, ey, vth, alpha, phase, fly, flyX, flyY}`:
**`(px, py)` = the pterosaur's feet = the rope top** (world-fixed, scrolls with the camera; before the release `py = ins.top + 56`).
Draw `characters/ptero.svg` / `ptero_flap.svg` with its feet anchor at `(px', py')` (flap while `phase` is `wait│leap│grab` and always
after the release), then the rope from `(px', py')` to `(ex', ey')` (held → Bao's hand; free → it trails as a damped pendulum whose pivot
accelerates), `globalAlpha = alpha'` for both. **After the release** `fly` (s since the release, 0 before) grows and the feet move by
`flyX = 220·fly²`, `flyY = −260·fly²` (ease-in, up and away to the right; already included in `px/py`). `phase` `wait → leap → grab → fly →
done`; after `land` the rope (still in the feet) fades in 0.3 s; the vine is `null` once the scroll ends.

### 2.4 Critters `w.critter` (null when none)
- **ptero_baby** — `ptero_baby.svg` (`ptero_baby_flap.svg` while `flap > 0.5` in flight), 128 box, feet (64, 120), drawn **96 px** wide
  at `(x', y')`, mirror when `face = −1`, rotate `rot'`, squash `sx/sy` about the feet, `bob` 0..1 head dip. Perches on the dig site's
  **top rim** (`y = R.y`) wherever its box (0.9·96 × 0.92·96 above the feet) is clear of the bubble / HUD / hudKeep; with no room (portrait:
  the bubble right above) on a **ledge** between two stones (`perchRow` ≥ 0). `state fly → sit ⇄ hop (another perch every 8–14 s) → away →
  gone`. Hit box `0.84·96 × 0.85·96` above the feet. In front of the site and the stones.
- **trike** — `trike.svg` (`trike_hop.svg` while `air`), 192×128 box, feet (96, 122), drawn **144 × 96** at `(x', y' − hy')`, rotate
  `rot'` (trot rock ±0.06), squash `sx/sy`; `nod` (= `croak`) 0..1 a happy head nod while stopped; floor shadow at `(x', y')`;
  `y = groundY + 52`. Trots in from `x = −86`: back-to-back steps 40–52 px, apex 9 px (0.27 s each); stops at `x ≥ max(W/2 − 40, baoRect
  right + 40 + 65)` for 2.5 s (nods every 0.8 s), trots off right; tap → a 90 px hop in place. Hit box `0.9·144 × 0.9·96`. Behind Bao.
- **dragonfly** — `dragonfly.svg` (or `StoneArt.drawButterfly`) **88 px**, centred `(x', y')`, rotated `rot'` (in the loop = the flight
  direction), `color` = a palette colour not on the round, `flap` wing phase (24 Hz buzz). `state rise (45 px/s, ±26 px sway) → loop (tap: a
  loop-the-loop of radius 46 px in 0.9 s, `loop` 0..1; add `weather.burst(x, y, {kind:'sparkle'})` on the tap event) → away → gone`.
  Hit box `88 × 70`.
`pointerDown` priority: ptero_baby / dragonfly core (or its whole box when no turnable stone is under the finger) → stone → Bao → trike.

### 2.5 Layout
As Lolo plus `layout.floor = {y0, y1, trikeY, frogY (old name)}`.

## 3. Content — `BS.Content.makeRound(topic, {age, lang, rng, roundIndex, history, pairs?, pairsByAge?, peekByAge?})`
Pure, deterministic, self-checked (`validate()` → never fails in 96 000 test rounds). **`BS.ANIMALS`** dog cat bird fish bee rabbit duck hen
spider · **`BS.HOMES`** dog–kennel, cat–basket, bird–nest, fish–bowl, bee–hive, rabbit–hutch, duck–pond, hen–coop, spider–web
(`BS.HOME_LIST`, same order; `BS.Content.HOMES / HOME_LIST`) · no food. `BS.THINGS` butterfly balloon flower kite cup boot.
`AGE_TOPICS` 3 colors/shapes/size/animals · **4 colors/shapes/count/homes** · **5 shapes/count/letters/homes** · 6 lower/initial/add/count ·
7 initial/add/sub/oddeven. `AGE_POOLS` 3 + count · 4 colors shapes count homes animals size · 5 shapes count letters homes animals colors ·
6 + letters · 7 + count. `DIFFICULTY` colors < animals < size < shapes < letters < count < homes < lower < initial < add < sub < oddeven.

| topic | pair key | faces |
|---|---|---|
| **homes** | `h:bird` | `{kind:'animal', value:'bird', sprite:'animal_bird', scale:1}` + `{kind:'home', value:'nest', sprite:'home_nest', animal:'bird'}`; name kinds `animal` / `home`; pairInfo `{nameKind:'animal', nameValue, animal, home}`; ≤ 9 pairs (≤ 6 by the 12-stone cap) |
| initial | `I:D` | en dog D, cat C, bird B, fish F, bee B, rabbit R, duck D, hen H, spider S; vi mèo M, cá C, ong O, vịt V, gà G (chó chim thỏ nhện skipped) |
| others | as Lolo | — |

Sprites used: `animal_<a>`, `home_<h>`. Text keys used: `p.<topic>` (`p.homes`), `talk.<topic>` (`talk.homes` with `{animal, home}`).
Talk **homes**: "Where does the {animal} live?" — `show` = the animal face, `params {animal, home}`, 3 choices `{id, kind:'home', value,
sprite:'home_<value>'}`.

## 4. Layout, grid, dig site (DESIGN §2)
Stone aspect **1.0**, min 120 px (ages ≤ 4) / 104 (5+), **cap 200**, gap x `max(18, 0.16·cw)`, **gap y `max(34, 0.30·cw)`**, **pad
`max(26, 0.22·cw)`**, **roofH 0.30·cw**; boards, Bao, bubble, keep-outs, grid score as Lolo (+ D5). Hit test: unrotated rect + 10 px.
Age 4, 3 pairs: iPhone landscape 4×2 179 px · notch 163 · iPhone portrait 2×3 200 · iPad landscape 3×2 179 (insets 155) · iPad portrait
3×2 162 (insets 4×2 137) · 16:9 4×2 179. Smallest stone in a tuned round: 114 px.

## 5. Motion (fixed 1/120 s sub-steps)
| element | model and numbers |
|---|---|
| **hop-flip** | `_target(c, 1)` → ballistic hop: apex `A = min(0.30·h, hopMax)`, airtime `T = 0.42 s`, `v₀ = 4A/T`, `g = 8A/T²` (exact parabola, `hop ≥ 0`); `open = o₀ + (1 − o₀)·smooth(t / (0.55·T))` (≥ 0.95 at ≈ 0.19 s); at the landing `open` gets `+1.6 /s` → the spring (ω 14, ζ 0.45, stop 1.12) overshoots to ≈ 1.06 and settles. **Turn back** (`1 → 0`): apex `0.16·h`, `T = 0.30 s`, `open → 0` the same way; landing sets `open = 0`, `clack {v: 8}`. Re-launch in the air: from the current height (apex above it clamped by `hopMax`). |
| **landing** | event `land`; squash kick: velocity `0.18·k·ω/0.58` into a spring ω 18 ζ 0.35 kept in 0..1 (`k` = apex / (0.30·h), × 0.6 for soft hops; ≥ 0.5 for hard) → peak ≈ 0.18 for a full turn-over; rocking kick (below) |
| **rocking** | `swing'' = −7²·swing − 2·0.18·7·swing'`, clamp ±0.12 (outward velocity → 0), **no breeze**. Landing kicks: turn-over ±0.8 rad/s (sign `slot % 2 ? −1 : +1`) → peak ≈ 0.085 rad; turn-back ∓0.6; hint 0.35; peek / hide waves 0.4 (a hide-wave landing pushes against the current rocking); cheer hops +0.45 (same sign: a wave). Period 0.91 s; a kick decays to 5 % in ≈ 2.4 s. Largest rocking at play start (12 viewports): 0.044 rad |
| hint lift | the hinted face-down stones do a 0.10·h / 0.24 s hop while `open` springs to 0.3 (0.2 s → 0.65 s, peak ≈ 0.36); glow 6 s |
| peek / hide | every stone hop-flips in slot order every 0.05 s; hold `peek` once all ≥ 0.95; turn back in reverse; `play` once every stone is < 0.5 and turning back (some may still be landing) |
| match | as Lolo (check ≥ 0.95, hold 0.25 s, amber `light` 0.4 s, ferns at hold + 0.05 / + 0.2 s, faces hop twice 12 px) |
| mismatch | as Lolo (wiggle, shown 1.6 s / age 3 1.8 s, then both turn back with a hop) |
| **cheer** | 0.7 s after the last pair: 1.2 s, `w.cheer = sin(π·t/1.2)`, every stone hops 0.12·h (0.26 s) in slot order 0.06 s apart (`land {kind:'cheer', hard:false}`), Bao somersaults (Lolo's backflip), ptero_baby leaves |
| scroll / rope swing | Lolo's planner (leap 0.2 s → pendulum under the pterosaur's feet → release at 15–30° → ballistic → land on the new boulder), scroll 1.6 s. **Pterosaur after the release**: `fly += h`, feet `+ (220, −260)·(fly/1 s)²`; the free rope `L·θ'' = −g·sinθ − a_x·cosθ + a_y·sinθ − 1.2·L·θ'` with the feet's acceleration `(440, −520)` px/s² |
| Bao | as Lolo |

## 6. Rules
As Lolo: taps only in `play` / shown mismatch, ≤ 2 turned, third-tap fast reset after 0.5 s, 3 same taps → hint, stars, hints (2 in a row,
cooldown 6 s), idle nudges 12 / 30 / 57 / 87 s (hint from the 2nd), 4 sites per chapter (Talk after ≥ 3 once past 75 s), adaptive hold.
Surprise round: round index 2 of every chapter, `['ptero_baby', 'trike', 'dragonfly'][(level + offset) % 3]`, 3–5 s after play starts.

## 7. Timing (CONFIG) — unchanged from Lolo
`introTime 2.5`, `scrollTime 1.6` (+ 0.15), `peekByAge 2.8 / 2.2 / 2.0 / 1.5 / 1.5 × (0.6 + 0.1·stones)`, `pairsByAge` 3: 2,2,2,3 ·
4: 2,2,3,3 · 5: 2,3,4,4 · 6: 3,3,4,5 · 7: 3,4,4,5, `mismatchShow 1.6` (age 3: 1.8), `matchResolveTime 0.4`, `matchCelebrate 0.7`,
`cheerTime 1.2`, `roundDoneTime 0.8`, `chapterTimeLimit 75`, `surpriseDelay [3, 5]`.
**CONFIG keys changed**: `cardAspect 1.0`, `cardMax 200`, `gapYFrac 0.30 / gapYMin 34`, `padFrac 0.22 / padMin 26`, `roofFrac 0.30`;
`swingOmega 7, swingZeta 0.18, swingMax 0.12, swingKick 0.8, swingKickWave 0.4, swingCheer 0.45`; `surpriseTypes`. **Added**: `ledgeK,
ledgeOver, hopOver, airOver, hopBack, airBack, hopSmall, airSmall, hopHint, airHint, hopTopGap, openEase, landOpenV, clackLandV,
stoneSquashOmega, stoneSquashZeta, squashPeak, swingKickBack, bloomDx, pteroFeetY, pteroFlyX/Y/T, baby*, trike*, dfly*`.
**Removed**: `vineFrac, vineSag, vineSagMaxK, vineOver, swingWind, swingBreezeMin, swingBreezeHz, bloomStemK, cheerHopPx, vineAbove,
toucan*, frog*, fly*`.

## 8. Weather (`BS.Weather`, fixed 1/60 s steps; hard cap 140 particles, ambient ≤ 110)
`Weather.NAMES = ['spring', 'summer', 'autumn', 'winter']` (= `SEASONS`). `ambient = {skyTop, skyBottom, horizon, tint, wind, gust, windBase,
sway, sun, sunX, sunY, moon (0), moonX, moonY, stars (0), darkness, night (0), mist, rays, **light**, **snow**, cloudSpeed, mood, season (=
index), **name**, rain 0, rainbow 0, wet 0}`; every number crossfades over 2.5 s.

| season | sky top → bottom (horizon), tint | ambient | particles |
|---|---|---|---|
| 0 spring | `#A6D6EE → #EAF6EC` (`#F4F6DE`), pink 0.04 | sun 1 at (0.22, 0.2), rays 0.4, mist 0.35, light 0.96, wind 5 + gust 5 | 12 magnolia petals (`petal_a/b`, kind `petal`: fall 20–32 px/s, flutter, tumble `flipX`) + 8 `pollen` |
| 1 summer | `#62B8EA → #D2EEF7` (`#EEF6DA`) | sun 1 at (0.75, 0.1), **rays 1**, mist 0.05, light 1, wind 4 + gust 4 | 3 `dragonfly` (sprite `sparkle`, hover / dash) + 8 `glint` (sprite `sparkle`, twinkle 0.9–1.8 s) + 4 pollen |
| 2 autumn | `#E3BE86 → #F7E3C0` (`#FBD49A`), orange 0.07 | sun 0.85 at (0.8, 0.3), darkness 0.03, rays 0.5, light 0.92, **wind 8 + gust 16** (≈ 25 px/s peaks) | 14 ginkgo leaves (`leaf_a/b`, kind `leaf`; a gust pushes them +90 px/s sideways, they re-enter from the upwind edge) + 3 pollen |
| 3 winter | `#B4C7DB → #E8EEF3` (`#F0F3F6`), blue 0.06 | sun 0.4, **darkness 0.08** (not night: moon 0, stars 0, night 0), mist 0.45, light 0.86, **snow 1** | 44 `snow` back (fall 26–46 px/s, sway) + 8 big front flakes (48–64 px/s) |

Changed vs Lolo: NAMES; sky colours; `light`, `snow`, `name` added; moon / stars / night always 0; **no fireflies, no birds** (`wx.birds`
stays `[]`, `wx.stars` kept but unused); new kinds `petal`, `snow`, `glint`; `burst(x, y, {kind:'dust', n (8), w})` = landing dust (puffs
spreading sideways, kind `puff`, front layer). `Weather.SPRITES` = `leaf_a leaf_b petal_a petal_b pollen snow sparkle star puff confetti_a
confetti_b` (`firefly` removed). Particle object and draw rule unchanged (`translate → rotate → scale(flipX, 1) → sprite`).

## 9. Bot
As Lolo: memory skill, plays only via `pointerDown`, sees a face when `flip > 0.9` or a hint lift is open (> 0.25), aims off the critter box.

## 10. Playtest (`node tests/sim/playtest.js --n 2 --name quick`: 800 sessions, 118 s)
Typical 4-year-old: session 383 s (p90 406), **chapter 95.6 s (84–109)**, round 22.1 s; typical sessions max 463 s; child models p90 440 s;
careful 4-year-old p90 431 s; 800 / 800 finished, 0 stuck / NaN / errors, Bao keep-out + rope swing 0 / 295 536 checks, smallest stone
114 px. Determinism: all cases replay identically. Unit tests 42 / 42.

## 11. Files
`game/js/rng.js`, `content.js`, `world.js`, `weather.js`, `bot.js`; `tests/unit/run.js` (+ `load.js`); `tests/sim/lib.js`, `playtest.js`,
`run_matrix.js`, `summarize.js`, `tune.js`, `determinism.js`, `content_stats.js`, `pt_*.js`; reports in `tests/sim/out/`.
