# Suri's Clam Pairs — Mechanics (rng · content · world · weather · bot)

Owner: mechanics engineer. Contract: `DESIGN.md` §1, §1.1, §1.2, §2, §5, §6. Built on Kiki's Candy Cards
(`../penguin-candy-cards/docs/MECHANICS.md`); every rule this file does not change is Kiki's. **This file wins where it differs
from DESIGN** (§0). Internal ids keep the old names (card / stone = clam, ledge = coral ledge, building / dig site = reef wall,
Bao = Suri, pterosaur rope = the manta ray's kelp rope, `ptero_baby` = puffer fish, `trike` = hermit crab, `dragonfly` = seahorse).
Every tuned number lives in `SC.CONFIG` (`game/js/world.js`, commented) and can be overridden per world:
`new SC.World({ config: { roundDoneTime: 1 } })`.

Tests: `node tests/unit/run.js` (47 tests, ≈ 65 s; `node tests/unit/run.js sink` runs the tests whose name contains "sink").
Playtests: `node tests/sim/playtest.js [--n 6] [--name x]` (→ `tests/sim/out/pt_<name>.md`), `node tests/sim/pt_deal.js`,
`node tests/sim/determinism.js`, `node tests/sim/content_stats.js`, `tune.js --config '{…}'`, `pt_*.js`.
Units: logical px (short side 720), seconds, radians, y down; rot / angle > 0 = clockwise (canvas `rotate`).

## 0. Deviations from DESIGN.md
| # | DESIGN says | the code does | why |
|---|---|---|---|
| D1 | hinge spring ω ≈ 13, **ζ ≈ 0.42** → overshoot ≈ 1.08, ≥ 0.95 within ≈ 0.20 s | ω 13, **ζ 0.62** | ζ 0.42 overshoots ≈ 1.23 (past `openMax` 1.12); ζ 0.62 gives the specified numbers: peak 1.07, ≥ 0.95 at 0.20 s |
| D2 | clack: rebound hop 0.04·h | rebound 0.04·h / 0.16 s, **silent** (no second `land`) | `land {back}` is already sent with the clack |
| D3 | mismatch: shiver "before closing" | the shiver is the **last 0.45 s** of the mismatch show (1.6 s; ages 3–4 1.8 s) and leads straight into the clack | the child first looks at both pictures in peace; a third-tap fast reset skips the shiver |
| D4 | hint: lid lifts to ≈ 0.22 | spring (ω 13 ζ 0.62) to 0.22 after 0.2 s, held 0.45 s, spring back; **no hop, no bubbles, no land**; a lid still falling clacks first, then lifts | — |
| D5 | cheer: "opens-and-shuts quickly … staying open" | a **clap**: the lid dips to 0.30 with a stiff spring (ω 22) for 0.14 s and springs open again (→ `bubbles` on the way up), plus a 0.05·h / 0.22 s hop (`land {cheer}`), slot order 0.06 s apart | never reaches 0: no clack in the cheer |
| D6 | rock "small" | kicks: yawn 0.2, clack 0.3, waves 0.15, cheer 0.15, sink 0.25 rad/s; clamp 0.06; sign by **slot parity** (odd +1, even −1; the clack the other way; cheer +1 for all) | `fdir` is always −1 now, so the old `−fdir` rule would rock every clam the same way |
| D7 | sink: "terminal velocity v_t ≈ 520 px/s scaled so a flight lasts 0.9–1.2 s" | `T = clamp(0.25 + D / 520, 0.9, 1.2)`; the speed profile is fixed in τ = t/T and `v_t = D / (T·I)` (I = its integral) — 520 px/s on a landscape phone, faster on tall portrait screens | the flight time stays 0.9–1.2 s on every viewport |
| D8 | — | `dealStart` carries `order` (the slots in launch order); `deal` carries `vt` (px/s); `w.dealOrder` | renderer / audio may use them |
| D9 | manta "swing" | a **screen-space tow** (§5 "manta tow"): leap → grab → lift → glide right → dive → release at 0.8·T → drop onto the new rock | QA P1: the old world-fixed manta left the screen and Suri rode left over the old clams |
| D10 | age 5 letters | `letters` = **capital ↔ picture** (REQUIREMENT; Kiki's code paired two equal capitals); age 6's pool swaps `letters` for `shapes` (letters would be a twin of `initial`) | QA visual P2 |
| D11 | Kiki D6–D7 | unchanged (critter event `{critter, action, x, y}`, lean, arm clamp, chapter limit 70 s after ≥ 3 rounds, surprise 3–5 s, critter-vs-clam priority, resize mid-swing, topic rotation, `baoHead`) | — |

## 1. API
`setViewport(W, H, ins)`, `setAge`, `setLang`, `newSession({lastTopics, lastTopics2}?)`, `startLevel(i)`, `update(dt)`, `drainEvents()`,
`pointerDown(x, y)` → clam id │ `'critter'` │ `'bao'` │ `null` (the touch point inside the clam no longer matters), `pointerMove`,
`pointerUp`, `cancelDrag()`, `hint()`, `talkAnswer(id)`, `skipTalk()`, `prompt()`, `cardById(id)`, `cardRect(c)` (clam box at rest — no
hop, rock or sink offset; hit tests use it + 10 px, open or shut), `critterRect()`, `baoBox()`. World fields `w.dealFrom {x, y}` (Suri's
flipper tip, kept; the clams no longer come from it), **`w.dealOrder`** (slots in launch order, this round).
Statics: `SC.World.logicalSize`, `computeLayout`, `chooseGrid`, `vineY(row, x)` (= the ledge top = the row's clam bottoms, flat),
`leafBounds(c, swing?, hop?)` (= `stoneBounds`), `hopRoom(L, g, slot, cfg)`, `hopH(air, t)` (the hop parabola; old name `floatH`),
**`sinkSpeed(T, τ, cfg?)`**, **`sinkTable(T, cfg?)`** (the sink profile), `planSwing`, `baoHead`, `rectGap`, `overlapArea`, palettes
`ROCKS, LEDGES, FLAGS, FERNS, KINDS` (+ old names).
Statics added: `World.cardMaxOf(L, cfg?)`, `World.planSwing(L, cfg, T, crestY?)` (the tow plan). Phases: `scroll → deal (the sink) → peek → hide → play ⇄ resolve → cheer` (a chapter's first round: intro → scroll → deal).

### Events (changes vs Kiki in bold)
| event | fields |
|---|---|
| `scroll` / `round` | as Kiki (`round.surprise` ∈ `ptero_baby│trike│dragonfly│null`) |
| `dealStart` | `n, x, y` (= `w.dealFrom`), `level, round`, **`order`** (slots in launch order) — once per sink |
| `deal` | `i, id, x0, y0` (**box centre at the start, above the screen**), `x1, y1` (box centre at rest), `T` (flight s), **`vt`** (terminal px/s) — at each launch |
| `swing` | `leap → grab → release → land` (the manta tow; once each per scroll; resize → one `land {skipped}`). `release` ≈ 0.8·T, `land` ≈ 0.9·T |
| `flip` / `tap` | as Kiki (`flip` = a clam starts to open) |
| **`bubbles`** | **`id, x, y`** — the lid first passes `open 0.5` on the way up (yawn, cheer clap); `(x, y) = (c.px, c.py − 0.30·h)` = the clam's mouth. Renderer: `weather.burst(x, y, {kind:'bubbles', n: 5–8, w: 0.4·c.w})` + bubble blips |
| `land` | `i, id, x, y` (= the pivot `(c.px, c.py)`), `hard`, `kind`, `axis 'y'`, `fdir −1`. Kinds: **`over`** (yawn hop touchdown, **hard false**: soft puff) · **`back`** (the clack, hard true — sent in the same sub-step as `clack`) · **`cheer`** (clap hop, hard false) · **`deal`** (sink touchdown, hard true). **No `hint` kind any more.** Renderer: sand puff `weather.burst(x, y, {kind:'dust', w: c.w})` (smaller for soft) |
| `clack` | `id, v` — the lid slams shut (`v` = impact speed in open/s: ≈ 7.6 from fully open, less when a lid is caught low); always paired with `land {back}`. A hint lid settling faster than 4 /s may send a soft `clack` without a land (rare) |
| `match` / `mismatch` / `hint` / `idle` | as Kiki (`match` homes: `animal`, `home` from `SC.SEA_HOMES`) |
| `bloom` | `id, x, y` — the sea anemone sprouts on the ledge at `(c.px + 0.40·c.w, c.py)` (ledge-fixed); twice per match 0.15 s apart |
| `cheer` | `x, y` = top-band (soft-coral crest) centre |
| `critter` | **ptero_baby** (puffer fish) `enter, land, tap, leave`; **trike** (hermit crab) `enter, stop, tap, hop {big}, leave`; **dragonfly** (seahorse) `enter, tap, leave` |

## 2. Renderer contract
Interpolate every `v` with its `_v` partner: `v' = _v + (v − _v)·w.alpha`. Clam partners `_px _py _popen _pflip _pbloom _pbounce
_pswing _phop _psquash _pbob _pdeal _pdealX _pdealY _pdealRot`; frozen old clams: `_pswing` (hop, squash, bob 0, deal 1, open ≤ 1);
world `_pscroll _pscrollT`; Suri as Kiki; rope `_ppx _ppy _phx _phy _pang _pex _pey _palpha _pfly _pflyX _pflyY`; critter `_px _py _prot _phy`.

### 2.1 Clams `c` (all states drawn; matched clams stay open)
Fields: box centre `x, y` at rest; `w = h` (aspect 1); pivot `px = x, py = y + h/2` (the ledge top), `stem 0`.
**`open'`** 0 shut … 1 open (overshoot ≤ 1.12) → **lid angle `θ = open'·SC.CONFIG.lidAngle` = `open'·0.62π`** about the hinge line
`y_h = +0.5·h − 0.30·h` (box coords, origin = box centre, y down). θ < π/2: the outer ridged lid is seen shrinking toward the hinge
(apparent height `L·cos θ` below it); θ > π/2: the inner pearly side (`L·|cos θ|` above the hinge) with the face from `open ≥ 0.75`.
`flip = clamp(open, 0, 1)`. **`axis` is always `'y'`, `fdir` always `−1`** (kept for old code; ignore them). `hop` px ≥ 0 (the whole
shell), `squash` 0..1, `swing` rad (|swing| ≤ 0.06), `bob` always 0, **`deal`** 0 waiting (not drawn) … (0, 1) sinking … 1 at rest,
**`dealX, dealY`** px offset of the box centre from rest, **`dealRot`** rad flutter tilt, `light`, `bloom` 0..≈1.2, `bounce` px (the face
hops on the lid), **`wiggle`** rad (the mismatch shiver, ±0.06 at 14 Hz — rotate the whole shell about its pivot, or just the lid),
`glow` (hint halo), `seed`, `row`, `hopMax` px.
```
dx = (phase 'scroll' ? w.buildingDx : 0)
if (c.deal <= 0) skip                         // still above the screen
else if (c.deal < 1) {                        // sinking: shut, tilting with the flutter, no squash / rock
  translate(c.x + dx + dealX', c.y + dealY'); rotate(dealRot');
  SC.ClamArt.drawLeaf(ctx, c.w, c.h, c.face, 0, {…})
} else {                                      // on the ledge
  translate(c.px + dx, c.py − hop'); rotate(swing' + wiggle');   // rock / shiver about the pivot
  scale(1 + 0.5·squash', 1 − squash');                         // landing squash about the bottom
  translate(0, −c.h / 2);                                      // box centre
  SC.ClamArt.drawLeaf(ctx, c.w, c.h, c.face, open', {light, glow, bounce', wiggle, …})   // θ = open'·0.62π inside
}
// the anemone: at (c.px + 0.40·c.w + dx, c.py) — ledge-fixed, size ∝ bloom'
```
Hit tests ignore hop / rock / sink / lid.

### 2.2 Reef wall, Suri + manta, critters
As Kiki (rows[i].y = the ledge top = the row's clam bottoms; `thick = 0.16·cw`; top band `roofH = 0.30·cw`).
**Manta + kelp rope (`w.bao.vine`, all SCREEN coordinates — do not add the camera):** `(px, py)` = the manta's feet = rope top (draw
the manta there; it never scrolls with a reef), `(hx, hy)` = Suri's paws (draw her hanging below while `w.bao.hang`), `(ex, ey)` = rope
end (= the paws while `held`), `ang` = her body tilt, `len` = rope length (0.45·h), `phase` `wait → leap → grab → fly → done`, `low`
(true = the low tow of tall portrait screens). While towing the rope slants forward (manta up-right of her paws, 0.8 rad). After the
release the manta flies off up-right from where it let go (`px = feet at release + flyX`, `flyX = 220·fly²`, `flyY = −260·fly²`) with
the rope swinging free; `alpha` fades it after the landing.
Critters: puffer fish (`ptero_baby`) perches on the reef crest (`perchRow −1`, `y = building.y`) or, with no room there, hovers in open
water (`perchRow −2`); its box never overlaps a clam's tap rect, the bubble, the HUD or Suri. Seahorse (`dragonfly`): state `rise` up a
free vertical lane beside the clams (`sway` ≤ 26 px fitted to the lane) or `swim` along the sand under the clams (60 px/s, off right).
Hermit crab (`trike`) as Kiki's lamb (`trikeG 980` steps).

## 3. Content (`SC.Content`, DESIGN §5)
`SC.SEA = [octopus, crab, fish, seahorse, starfish, turtle]`, `SC.SEA_HOMES = {octopus: cave, crab: shell, fish: coral, seahorse: seagrass,
starfish: rockpool, turtle: beach}`, `SC.SEA_HOME_LIST`. Topics **animals** (two the same), **size** (big 1.0 / small 0.72) and **homes**
(friend ↔ its home) use the sea friends (sprites `animal_<a>`, `home_<h>`); `maxPairs` = 6 for them. Talk time for those topics uses them
too. `SC.ANIMALS` / `SC.HOMES` / `SC.HOME_LIST` / `SC.WORDS` (land) stay for the letter topic `initial` and old callers
(`SC.Content.HOMES === SC.HOMES`). `SC.THINGS = [fish, shell, starfish, boat, ball, bucket]` (colour things, `ClamArt.drawThing`).
Card / pairInfo fields unchanged: `nameKind 'animal' | 'home'`, `nameValue`, `pairInfo.animal`, `pairInfo.home` — i18n needs names for
`octopus crab fish seahorse starfish turtle`, `cave shell coral seagrass rockpool beach`, things `fish shell starfish boat ball bucket`.
**Letters (age 5)**: capital ↔ picture of a `SC.WORDS[lang]` word starting with it (same builder as `initial`; card `word`, pairInfo
`{nameKind:'letter', nameValue, animal, word}`; EN ≤ 6 pairs, VI ≤ 4). Age pools: 6 = `lower, initial, add, count, shapes`.
**Colours**: age ≤ 3 never red + orange (`SAFE_SETS3`, 4 sets of 3), on top of the age ≤ 5 clashes. **Variety**: a round re-rolls (≤ 40×)
until its card set differs from every earlier round of the chapter (fallback: differs from the previous one; 0 / 96 000 repeats).
`validate()` additionally rejects: a sea table whose homes are not unique (`seaTablesOk()`), a land animal in an animals / size / homes
round, a home that is not a sea home.

## 4. Layout (DESIGN §2)
As Kiki: aspect 1, min 120 px (≤ 4) / 104 (5+), cap 200 (**`cardMaxTall` 264 on tall portrait phones**, H/W > 1.6: a 393×852 iPhone gets
4 clams 258 px = 141 CSS, 6 clams 215 px; the open lid's +0.07·h and the 0.05·h hop fit in the pad / gaps), gap x `max(18, 0.16·cw)`, gap y `max(30, 0.26·cw)`, pad `max(26, 0.22·cw)`,
roofH 0.30·cw (the box already holds the open lid). Age 4, 3 pairs: iPhone landscape 4×2 181 px · iPhone portrait 2×3 200 · iPad
landscape 3×2 181 · iPad portrait 3×2 164 · 16:9 4×2 181. Smallest clam in a tuned round 114 px.

## 5. Motion (fixed 1/120 s sub-steps)
| element | model and numbers |
|---|---|
| **yawn** (turn over) | hinge spring `open'' = 13²·(1 − open) − 2·0.62·13·open'` from wherever the lid is (keeps its speed) → ≥ 0.95 at 0.20 s, peak 1.07, settles; hinge stop at 1.12 (velocity × −0.3). Shell hop: exact parabola apex `min(0.05·h, hopMax)` at 0.11 s, touchdown 0.22 s → `land {over, hard:false}`, squash ≈ 0.05, rock kick 0.2. `bubbles` when open first passes 0.5 (≈ 0.09 s) |
| **clack** (turn back) | free fall `open'' = −g_l`, `g_l = 2/0.26² ≈ 29.6 /s²` (no spring), from the lid's current speed → shut ≈ 0.26 s after the drop from rest at 1; at 0: `clack {v}` + `land {back, hard:true}` + squash ≈ 0.10 + rock kick 0.3 (other way) + silent rebound hop 0.04·h / 0.16 s. A tap on a falling clam re-opens it (spring takes over; no clack) |
| **shiver** | `wiggle = 0.06·sin(2π·14·t)·edge(t)` for the last 0.45 s of the mismatch show (6 ms soft edges), both clams together |
| hint lift | lid springs to 0.22 (0.2 s after the hint, held 0.45 s), back to 0; glow 6 s |
| peek / hide | every clam yawns (hide: clacks) in slot order every 0.05 s (hide in reverse); hold `peek` once all ≥ 0.95; `play` once every lid is < 0.5 and falling |
| cheer | 0.7 s after the last pair: 1.2 s; per clam (slot order, 0.06 s apart): clap dip to 0.30 (ω 22, 0.14 s) + 0.05·h / 0.22 s hop, rock kick +0.15; ends open; Suri somersaults |
| landing squash | spring ω 18 ζ 0.35, velocity kick → first peak ≈ the asked peak (over 0.05, back 0.10, sink 0.08, cheer 0.025) |
| rock | `swing'' = −7²·swing − 2·0.18·7·swing'`, clamp ±0.06, no breeze; kicks at landings (D6); largest rock from sink + waves 0.032 rad |
| **sink** (phase deal) | start: box centre `(x1 + Δ, −0.62·h − 20)`, Δ = ±20–60 px (seed), tilt ±0.22; seeded launch order (never plain slot order) every 0.08 s; `T = clamp(0.25 + D/520, 0.9, 1.2)` s; vertical speed profile (τ = t/T, terminal = 1): `1 − 0.65·e^{−8τ}`, then in the last 0.12 s a smooth-step to 0.4 (water cushion); `v_t = D/(T·I)`; flutter `dealX = Δ·(1 − smooth u) + A·sin φ·(1 − u)`, `dealRot = ±0.22·cos φ·(1 − u)`, φ = 2π·(1.2–1.6)·u, A = 18–34 px (sway and tilt share the sign: it leans the way it glides); touchdown → `land {deal, hard:true}`, squash ≈ 0.08, rock 0.25; peek 0.25 s after the last landing. Last landing: 4 clams 1.44 s, 10 clams ≈ 1.85–1.92 s. Taps ignored; clams shut. Resize mid-sink → all at rest at once (no more deal / land), peek 0.25 s later |
| idle bob | none (`bob = _pbob = 0`) |
| scroll | camera pans W in T = 1.6 s (smooth-step) |
| **manta tow** | screen space: leap at 0.05 s (ballistic g 980, 0.2 s, straight up from the seat, apex = rope end) → grab → the manta lifts her (cubic Hermite, 0.3 s) to the tow height `yT` = max(hudH + 8, manta ≤ 15 px off the top) and ≤ min crest − 20 of both reefs (≈ 137 px on landscape phones) — or the **low** tow (0.35·h + 30 px above her seat) when that climb exceeds 650 px (tall portrait phones) → glides right (60 % of the way to the release x) → dives (≥ 0.12·T, ≈ 1500 px/s) → **release at 0.8·T** with her paws 0.35·h above the seat height, moving down 300 px/s and drifting with her incoming rock → ballistic drop (g 980) onto the new seat (≈ 0.9·T; ≤ 1.5 px off, then she rides the rock in). Rope taut while held; manta feet = paws + 0.45·h rope slanted 0.8 rad forward. Residual: on landscape phones her dangling feet pass over the top ≈ 30 px of the old reef's first-row lids for ≈ 0.05–0.4 s while she is lifted (the 150 px body cannot clear 206 px clam tops under the HUD line) |

## 6. Rules
As Kiki: taps only in `play` / shown mismatch (never in scroll / sink / peek / hide), ≤ 2 open, third-tap reset after **1.25 s** (the lids drop
at once; both pictures stay readable ≥ 1.4 s), 3 same taps → hint, stars, hints (2 in a row, cooldown 6 s), idle nudges 12 / 30 / 57 / 87 s, 4 reef walls per chapter (Talk after
≥ 3 once past 70 s), surprise round index 2 of every chapter, 3–5 s after play starts.

## 7. CONFIG changes vs Kiki
**Hinge**: `lidAngle 0.62π`, `hopOver 0.05, airOver 0.22`, `openOmega 13, openZeta 0.62`, `openMax 1.12, openStopBounce 0.3`, `bubblesAt 0.5`,
`bubblesDy 0.30`, `squashOver 0.05`, `clackTime 0.26`, `hopBack 0.04, airBack 0.16`, `squashBack 0.10`, `clackMinV 4`, `hopSmall 0.05,
airSmall 0.22`, `cheerDip 0.3, cheerDipTime 0.14, cheerOmega 22`, `shiverAmp 0.06, shiverHz 14, shiverTime 0.45`, `hintPeekOpen 0.22`.
**Rock**: `swingMax 0.06`, `swingKick 0.2, swingKickBack 0.3, swingKickWave 0.15, swingCheer 0.15, swingKickDeal 0.25`.
**Sink**: `dealStagger 0.08`, `dealStartK 0.62, dealStartGap 20`, `dealSide [20, 60]`, `dealVt 520, dealT0 0.25, dealAir [0.9, 1.2]`,
`dealV0 0.35, dealDrag 8, dealCushion 0.12, dealLandV 0.4`, `dealFlutterA [18, 34], dealFlutterCycles [1.2, 1.6], dealFlutterRot 0.22`,
`dealPeekDelay 0.25`, `dealSquash 0.08`, `dealHand [0.22, 0.06]` (kept). Unchanged: `mismatchShow 1.6 (ages 3–4: 1.8)`, `matchAt 0.95`,
`peekStagger 0.05`, `playAtHide 0.5`, timers of Kiki.
**Tow / layout / critters**: `leapDelay 0.05, leapTime 0.2, towRelK 0.8, towRopeK 0.45, towAngle 0.8, towMantaAbove 105, towMantaOff 15,
towHudGap 8, towCrestGap 20, towClimbMax 650, towLowLift 0.35, towLiftTime 0.3, towDiveSpeed 1500, towGlideK 0.6, towDrop 0.35, towDropV 300`
(removed `swingDamp, swingDegs`); `cardMaxTall 264`; `critterGap 12, dflySwim 60, dflySwimDy 44`; `thirdTapAfter 1.25`.
**Removed**: `hopHint, airHint, openEase, axisK, landOpenV, clackLandV, clackBounce, clackStopV, squashPeak, shakeAmp, shakeWiggles,
shakeTime, dealRise, dealRiseK, dealTopGap, dealTurns`.

## 8. Weather (`SC.Weather`, fixed 1/60 s steps; hard cap 140, ambient ≤ 110)
`NAMES = ['morning', 'noon', 'sunset', 'night']` (`SEASONS` alias). The "sky" gradient is the **water** (`skyTop` near the surface,
lighter; `skyBottom` deep). Every number and colour crossfades over 2.5 s. New ambient fields: **`rays`** (light shafts 0..1),
**`raysColor`** (#hex), **`caustics`** (shimmer on sand / ground 0..1), **`surface`** (wavy surface line 0..1), `night` (0..1),
`current` (= `wind`, px/s, gentle 3–12). `stars` only at night (render clips them to the band above the water line; `wx.stars` sit in
the top 12 %). `clouds[]` = faint surface glimmers at the very top (y ≤ 0.05·H, alpha 0.30; night 0.18).

| mood | skyTop → skyBottom (horizon) | ambient | particles (kind → sprite) |
|---|---|---|---|
| 0 morning | `#9ED7D3 → #5FA9B4` (`#7DBDBF`) | sun 0.8 at (0.25, 0.04), rays 0.6 `#FFFFF0`, caustics 0.4, surface 1 | 10 `bubble`, 8 `pollen` (motes), a school of 6 `fish` (`leaf_a/b`, one formation, crosses at 40–60 px/s, `flipX` = swim direction, pauses 3–7 s off screen) |
| 1 noon | `#A8E6E6 → #4FB2C4` (`#79CCD3`) | sun 1 at (0.55, 0.02), rays 1, caustics 1, surface 1 | 12 `bubble`, 6 `pollen`, 2 `seaweed` (`petal_a/b`, drifting with the current) |
| 2 sunset | `#F2C4A6 → #6F9FB0` (`#D9B9A6`) | sun 0.9 at (0.82, 0.05), rays 0.7 `#FFD7A8`, caustics 0.35, tint `rgba(255,170,120,.06)` | 10 `bubble`, 6 `pollen`, 3 `jelly` (`dragonfly_s`, pulsing up, sinking between pulses) |
| 3 night | `#2E5677 → #16324A` (`#24486A`) | moon 1 at (0.78, 0.05), stars 0.5, rays 0.25 `#D8E4F0`, caustics 0, darkness 0.12, night 1 | 30 `plankton` (glowing dots, slow drift + twinkle), 6 `glow` (`firefly`, pulsing bio-lights), 3 `jelly`, 6 `bubble` |

Ambient `bubble`s rise from the sand at ≈ 25 + 3·size px/s with a side-wobble, grow 15 % near the surface and fade out at the top.
Bursts: `burst(x, y, {kind:'dust', w})` = **sand puff** (kind `puff`, sprite `puff`, colour `#EADBB8`, front, 14–24 px, 30–90 px/s
sideways, lifting 6–24 px/s, 0.5–0.8 s); **`burst(x, y, {kind:'bubbles', n (7), w})`** = clam bubbles (kind `bubbles`, sprite `bubble`,
6–16 px, a little stream 0.04 s apart, rise 60–120 px/s (bigger = faster) with a side-wobble, fade out in the last 30 % of 1.4–2.2 s
or near the top); `confetti`, `petals` (seaweed bits), `puff`, `sparkle` as Kiki. Sprites: `bubble, plankton, firefly, dragonfly_s,
leaf_a/b, petal_a/b, pollen, sparkle, star, puff, confetti_a/b` (+ `snow` unused).

## 9. Bot
As Kiki: plays only via `pointerDown` (tap point ±0.25·size — it no longer matters for the hinge), waits while `!w.interactive`
(scroll, sink, peek, hide) and while a pair is checked; remembers a face seen fully open or in a hint lid-lift (`open > 0.15`).

## 10. Playtest (`node tests/sim/playtest.js --n 1 --name quick`: 400 sessions, 102 s)
Typical 4-year-old: session **365 s (p90 381, max 388)**, **chapter 91 s (79–103)**, round 22.5 s; typical all ages max 422 s; child models
at their ages p90 422 s; careful 4-year-old p90 395 s; 400 / 400 finished, 0 stuck / NaN / errors; Suri keep-out 0 / 153 788 checks;
smallest clam 114 px. Every verdict line PASSes. Sink cost (`pt_deal.js`, typical 3–5): ≈ 1.7 s per round incl. the 0.25 s peek delay
(4 clams 1.7, 6 clams 1.8, 8 clams 2.0), ≈ 24 s per session. Determinism: all cases replay identically. Unit tests 47 / 47.

## 11. Files
`game/js/rng.js`, `content.js`, `world.js`, `weather.js`, `bot.js`; `tests/unit/run.js` (+ `load.js`); `tests/sim/*`; reports in
`tests/sim/out/`.
