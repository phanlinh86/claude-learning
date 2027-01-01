# Toto's Barn Doors — Mechanics (rng · content · world · weather · bot)

Owner: mechanics engineer. Contract: `DESIGN.md` §1, §1.1, §2, §5, §6. Forked from Yuki's Snow Globes
(`../kitten-arctic-globes/docs/MECHANICS.md`); every rule this file does not change is Yuki's (and through her Bin's / Suri's /
Kiki's). **This file wins where it differs from DESIGN** (§0). Internal ids keep the old names (card / stone / leaf / clam /
globe = barn hatch, ledge / branch = window sill, building / tree = the barn wall, Bao = Toto, pterosaur = the stork, vine = the
rope swing, `ptero_baby` = piglet, `trike` = lamb, `dragonfly` = ladybird, `fern` / `bloom` = the sunflower, `shake` = the wobble
on shut, `ARCTIC` / `JUNGLE` / `SEA` = `FARM`). Every tuned number lives in `FD.CONFIG` (`game/js/world.js`, commented) and can be
overridden per world: `new FD.World({ config: { shakeAmp: 0 } })`.

Tests: `node tests/unit/run.js` (49 tests, ≈ 75 s on the shared 2-core box; `node tests/unit/run.js cheer` runs the tests whose
name contains "cheer"). Playtests: `node tests/sim/pt_toto.js --name <x> [--n 4] [--config '{…}']` (→ `tests/sim/out/pt_<x>.md`),
`node tests/sim/determinism.js`, `node tests/sim/content_stats.js`. Units: logical px (short side 720), seconds, radians, y down;
rot / angle > 0 = clockwise.

## 0. Deviations from DESIGN.md
| # | DESIGN says | the code does | why |
|---|---|---|---|
| D1 | open peak ≈ 1.08–1.12, 1–2 bounces | a lively door spring (ω 17, ζ 0.45) that would overshoot to ≈ 1.2 is stopped at **`openMax` 1.10** (the doors hit the barn wall; velocity reversed × 0.3) → bounces ≈ 0.973 → 1.005 → rest | a hard stop reads as hinged doors banging open, not as a soft jelly |
| D2 | "shut a touch faster than open" | fold spring ω 24, ζ 0.85: peak closing speed 10.2 open-units/s vs 9.9 opening; clack ≈ 0.19 s after the fold starts (Yuki 0.31 s). Open reaches 0.95 ≈ 0.19 s after the tap (Yuki 0.25 s) | — |
| D3 | "the hatch does a small wobble (swing)" | Yuki's shake (driven ω 18 / ζ 0.3 rock, ±0.07 play / ±0.04 hide wave, 0.35 s + 0.45 s ring-down, ≤ `swingMax` 0.08) now starts **at the clack** (`shakeAtClack: true`) — the doors slam, then the hatch wobbles. The `shake` event fires in the same sub-step as the `clack`. `shakeAtClack: false` restores Yuki's timing (at the fold start). A re-tap before the clack → no wobble at all | physically right for doors |
| D4 | cheer clap "open ≈ 0.6 → 1 → 0.6" | **two claps** per matched hatch (`cheerClaps` 2, `cheerClapGap` 0.26 s): dip to `cheerDip` 0.6 (measured min ≈ 0.55–0.6) with the stiff ω 22 spring for 0.12 s, then the door spring flings them open again; one `bubbles {kind:'straw'}` per hatch when the first clap re-opens (the dip stays above 0.5, so it is sent explicitly), one hop (0.04·h) at the first clap; wave 0.06 s apart in slot order. The face stays readable (open ≥ 0.5) | — |
| D5 | sunny: 10 `glint` "motes floating" | glint emitter with `band 'air'`, `float: true`: drifts 3–8 px/s up (± 4 px/s sideways + 0.2 × wind) with a ±3–7 px bob; ground glints (rainbow) stay at fixed spots | — |
| D6 | breezy "wind ≈ 60 px/s" | wind clamp `Weather.WIND_MAX` 90 (breezy base 60, gusts ≈ 85); other weathers ≤ 26 (unchanged from Yuki) | — |
| D7 | — | Yuki D1–D7 otherwise unchanged (swell 0.1 s, 0.03·h hop, pop-up ω 11 ζ 0.59, droop + shiver in the last 0.45 s, hint streak 2 / cooldown 6 s, chapter limit 75 s, session soft limit 330 s) | — |

## 1. API
As Yuki / Bin: `setViewport, setAge, setLang, newSession, startLevel, update, drainEvents, pointerDown/Move/Up, cancelDrag, hint,
talkAnswer, skipTalk, prompt, cardById, cardRect, critterRect, baoBox`, statics `logicalSize, computeLayout, chooseGrid, vineY,
leafBounds, hopRoom, hopH, planSwing, baoHead, rectGap, overlapArea, cardMaxOf, growCurve`, palettes. Phases `scroll → deal (pop-up)
→ peek → hide → play ⇄ resolve → cheer`. **No signature changed.**

### Events (changes vs Yuki in bold)
| event | fields |
|---|---|
| `bubbles` | `id, x, y` (= nook centre `(c.px, c.py − 0.40·h)`), **`kind:'straw'`**, `pollen:true` — when open first passes 0.5 on the way up (open, peek wave), and once per hatch at the first cheer clap. Renderer: straw bits + sparkles (same family as `pollen` / `glitter` / `bubbles`) |
| `shake` | `id, x, y` (= pivot), `amp` (0.07 play / 0.04 hide wave), `dir` (±1, first rock the other way than the open hop) — **once per slam, at the clack** (the hatch wobble). Audio: a soft wooden rattle / nothing; the `clack` carries the "clack" |
| `clack` | `id, v` — the doors have swung shut (open < 0.02 while folding from ≥ 0.1). Wooden "clack" |
| `land` | kinds `over` (open hop) · `cheer` · `deal` (popped up out of the straw) — renderer: hay-dust puff + straw bits |
| `bloom` | `id, x, y` — the sunflower grows on the sill at `(c.px + 0.42·c.w, c.py)` |
| `match` | homes: `animal`, `home` from `FD.FARM_HOMES` |
| `critter` | `ptero_baby` (piglet) `enter, land, tap, leave`; `trike` (lamb) `enter, stop, tap, hop {big}, leave`; `dragonfly` (ladybird) `enter, tap, leave` |
| everything else | as Yuki |

## 2. Renderer contract
As Yuki §2 (interpolate every `v` with `_v`; hatch fields `open, flip, hop, squash, swing, grow, deal, dealRot, droop, light, bloom,
bounce, wiggle, glow`; draw order `translate(pivot − hop) → rotate(swing + wiggle + dealRot) → scale(grow·(1 + 0.5·sq), grow·(1 − sq))
→ translate(0, −h/2) → DoorArt.drawLeaf`). `open` = how far the doors have swung: 0 shut … 1 folded flat against the frame,
**≤ 1.10** while bouncing off the wall (DESIGN §1: draw `open > 1` as the doors a little past flat). The wobble is just `swing`
(|swing| ≤ 0.08) about the sill pivot. `droop` 0..1 = doors sag half-shut. The stork + rope swing = Yuki's goose + scarf rope
(`w.bao.vine`, same anchor contract).

## 3. Content (`FD.Content`, DESIGN §5)
`FD.FARM = [cow, pig, hen, duck, dog, rabbit]`, `FD.FARM_HOMES = {cow: barn, pig: mud, hen: coop, duck: pond, dog: kennel, rabbit:
hutch}`, `FD.FARM_HOME_LIST = [barn, mud, coop, pond, kennel, hutch]`; **`FD.ARCTIC*`, `FD.JUNGLE*` and `FD.SEA*` are the same
objects** (aliases; also on `FD.Content` with `farmTablesOk() = arcticTablesOk() = jungleTablesOk() = seaTablesOk()`). Topics
**animals**, **size**, **homes** (and their Talk time) use the farm friends (sprites `animal_<a>`, `home_<h>`); the land
`FD.ANIMALS` (dog cat bird fish bee rabbit duck hen spider) / `FD.WORDS` (en: dog cat bird fish bee rabbit duck hen spider; vi: mèo
cá ong vịt gà) stay for the letter topics — none of them is on the DESIGN ban list (unit test), so no word was swapped.
dog / rabbit / duck / hen are in both lists (same sprites). **`FD.THINGS = [tractor, bucket, boot, ball, kite, can]`** (`can` =
watering can). `validate()` rejects: farm homes not unique (`'farm homes not unique'`), a land-only animal in an animals / size /
homes round, a home not in `FARM_HOME_LIST`, a colour face whose thing is not in `THINGS` (+ all of Yuki's checks). Colour-blind
rule unchanged (≤ age 5: never blue+purple, red+green, yellow+orange, green+orange, no pink; ≤ 3: also no red+orange). Age table
unchanged; every topic × age × lang × 200 seeds validates (unit test; 96 000 rounds, 0 repeats of an earlier set in a chapter).

**New words for i18n / voice** (no new letter words): animals `cow`, `pig`; homes `barn`, `mud` (`coop`, `pond`, `kennel`, `hutch`
existed as land homes); things `tractor`, `bucket`, `can` (`boot`, `ball`, `kite` existed). Dropped from content: bear, penguin,
whale, owl, fish/bird (as friends), cave, iceberg, sea, tree, lake, nest (as homes), mitten, hat, sled.

## 4. Layout
As Yuki (aspect 1, min 120 / 104 px, cap 200 / 264 tall phones, gaps x ≥ max(18, 0.16·cw) ≥ 10 px so opened doors never touch,
pad, roofH 0.30·cw). Smallest hatch in a tuned round 114 px.

## 5. Motion (fixed 1/120 s sub-steps)
| element | model and numbers |
|---|---|
| open (turn over) | swell ±0.06 in 0.1 s, 0.03·h hop at the stretch (0.16 s air), door spring ω 17 ζ 0.45 from 0.06 s → ≥ 0.95 at ≈ 0.19 s, hits the stop 1.10 at ≈ 0.22 s, bounces to ≈ 0.973 (0.37 s) and ≈ 1.005 (0.57 s), rests; `bubbles {straw}` at open 0.5 |
| swing shut (turn back) | fold spring ω 24 ζ 0.85 (no bounce, never < 0) → `clack` at ≈ 0.19 s; at the clack the wobble: `vswing = dir·A·ω`, for 0.35 s `swing'' = ω²(2ζA·cos(ωt)·dir − swing) − 2ζω·swing'` (ω 18, ζ 0.3, A 0.07), then free ring-down to 0.80 s, then the normal rock spring; clamp ±0.08 |
| droop + shiver | Yuki's (last 0.45 s of the mismatch show, droop spring ω 20 ζ 0.75, wiggle ±0.05 at 12 Hz) = doors sag + tremble |
| hint peek | half swell, open → 0.20 (doors crack open, peak < 0.3), held 0.45 s, closes silently (no clack, no wobble) |
| peek / hide | waves 0.05 s apart in slot order; each hide-wave slam wobbles ±0.04 |
| cheer | two door claps per matched hatch (1 → ≈ 0.6 → 1, twice, 0.26 s apart), one 0.04·h hop, wave 0.06 s; all within `cheerTime` 1.2 s for 12 hatches |
| pop-up (deal) | Yuki's: grow ω 11 ζ 0.59 (peak 1.09), dealRot ±0.18 decaying, 0.09 s stagger, `land {deal}` at grow ≥ 0.98 |
| rock on the sill | ω 9 ζ 0.25, clamp 0.08, kicks: open touchdown 0.2, waves 0.15, cheer 0.15 |

## 6. Rules
As Yuki (taps only in play / shown mismatch, ≤ 2 open, third tap after 1.25 s, hint after 2 mismatches, cooldown 6 s, idle 12 s
×1.5 → 30 s, 4 barns per chapter, Talk after ≥ 3 once the chapter passed 75 s, session soft limit 330 s, surprise round 2).

## 7. CONFIG changes vs Yuki
`openOmega 14 → 17`, `openZeta 0.6 → 0.45`, `openMax 1.12 → 1.10`, `foldOmega 14 → 24`, `cheerDip 0.35 → 0.6`, `cheerDipTime
0.14 → 0.12`; **new** `cheerClaps 2`, `cheerClapGap 0.26`, `shakeAtClack true`. Yuki's feel = `{openOmega: 14, openZeta: 0.6,
openMax: 1.12, foldOmega: 14, cheerDip: 0.35, cheerDipTime: 0.14, cheerClaps: 1, shakeAtClack: false}`. Everything else unchanged.

## 8. Weather (`FD.Weather`, fixed 1/60 s steps; hard cap 140, ambient ≤ 110)
`NAMES = ['sunny', 'breezy', 'rain', 'rainbow']` (`SEASONS` alias). Every number and colour crossfades over 2.5 s. Ambient fields
as Yuki (`skyTop, skyBottom, horizon, tint, raysColor, sun, sunSize, sunX, sunY, rays, rain, rainSlant, drips, wet, darkness, wind /
current, gust, sway, light, cloudSpeed, rainbow, mood / season / name`, `clouds[]` with `grey`) plus **`straw`** 0..1 (1 when breezy;
informational). `snow` stays in the object, always 0. Always 0: `moon, mist, stars, night, caustics, surface`. Wind within
±`WIND_MAX` 90.

| mood | sky top → bottom | ambient | particles (kind:sprite, at 1280×720) |
|---|---|---|---|
| 0 sunny | `#8FD0F0 → #E8F6E8` | sun 1 at (0.24, 0.10), rays 0.5, wind ≈ 6, 1 cloud, warm tint | 10 `glint:glint` floating motes (air band 0.12–0.6·groundY, drift + bob, twinkle, 5–10 s), 6 `petal:petal` (8–16 px/s, sway, flutter `flipX`, carried by the wind) |
| 1 breezy | `#A6D8EE → #EEF5E4` | sun 0.7 at (0.6, 0.12), rays 0.2, wind ≈ 60 + gusts (≤ 85), 3 clouds at 28–44 px/s, `straw 1` | 18 `straw:straw` (vx = 1.6–2.6 × wind, skimming low, spin 2–5 rad/s), 10 `leaf:leaf` (1.1–1.8 × wind, bobbing ±18–34 px, spin 3–7 rad/s, flip) — both +60 % speed in a gust, spin faster, fade out if the wind < 15, new ones blow in from the windward edge; 6 `petal:petal` (14–24 px/s) |
| 2 rain | `#A3B8C2 → #D9E2DA` | sun 0.25, rain 1 (slant ≈ 8°), drips 1, wet 1, darkness 0.06, 3 grey clouds | 74 `rain:rain` (62 back + 12 faint front α ≤ 0.38; 22 % splash), 8 `drip:drip` (drops forming in the upper band = eaves / sills, g 980, splash) |
| 3 rainbow | `#A2D8F2 → #F4F6E2` | sun 0.9 at (0.8, 0.10), rays 0.3, **rainbow 1**, wet 0.4, drips 0.5, 2 clouds | 12 `glint:glint` (fixed spots on the wet grass), 6 `drip:drip`, 8 `glint:sparkle` (air), 4 `petal:petal` |

Bursts: `dust` = **hay-dust puff** (5–6 `puff` colour `Weather.PUFF` `#F3E2B8`, front, spread sideways, lifting, 0.5–0.8 s + 2–3
`strawbit:straw` 8–12 px popping up, spinning and falling back); `bubbles` | `pollen` | `glitter` | `straw` = **straw bits + sparkles**
(kind `bubbles`, sprites `straw` / `sparkle` / `glint` in turn, straw 8–12 px, sparkles 4–10 px, spray 70–160 px/s outward to both
sides, drag e^{−4t}, then light gravity (straw 240 px/s², sparkles 90 px/s²) and spin (straw 5–11 rad/s), life 0.6–0.9 s; flags
`p.pollen = p.glitter = true`, `p.straw` on straw bits); `petals` = daisy petals + little leaves tossed up (`petal` / `leaf`),
fluttering down; `splash`, `confetti`, `puff`, `sparkle` as Yuki.
**`Weather.SPRITES = glint straw leaf petal rain drip sparkle star puff confetti_a confetti_b dot ring`** (`dot` / `ring` drawn in
code). **`snow`, `drift`, `flake` are dropped** from the weather: their files may stay in `particles/` unused. The lead must add
`straw`, `leaf`, `petal` to the particle list in `assets.js` (the environment artist provides `particles/straw.svg`, `leaf.svg`,
`petal.svg`).

## 9. Bot
Unchanged: plays only via `pointerDown`, waits while `!w.interactive` and while a pair is checked; remembers a picture seen open
(`flip > 0.9`) or in a hint peek (`open > 0.15`).

## 10. Playtest (2027-01-01)
`node tests/sim/pt_toto.js --name fd_doors --n 4` (180 sessions, ages 3–7 × 9 drivers × en/vi × 4 viewports, 38 s): every session
finished, **0 errors / 0 not finished / 0 stuck rounds**, 0 unsolvable rounds (2402), Talk malformed 0. Typical 4-year-old
session 355 s, chapter 87 s; slow 3-year-old ≤ 441 s — the same as Yuki's feel run with the old numbers on the same seeds
(`--config` of §7: typical-4 351 s, slow3-3 441 s). Unit tests 49 / 49 in ≈ 75 s.

## 11. Files
`game/js/rng.js` (unchanged), `content.js`, `world.js`, `weather.js`, `bot.js` (unchanged); `tests/unit/run.js` (+ `load.js`);
`tests/sim/*`; reports in `tests/sim/out/` (gitignored).
