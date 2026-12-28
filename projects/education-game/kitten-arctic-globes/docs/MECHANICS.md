# Yuki's Snow Globes — Mechanics (rng · content · world · weather · bot)

Owner: mechanics engineer. Contract: `DESIGN.md` §1, §1.1, §2, §5, §6. Forked from Bin's Jungle Blooms
(`../turtle-jungle-blooms/docs/MECHANICS.md`); every rule this file does not change is Bin's (and through him Suri's / Kiki's).
**This file wins where it differs from DESIGN** (§0). Internal ids keep the old names (card / stone / leaf / clam / bud = snow globe,
ledge / branch = snowy ledge, building / tree = the ice wall, Bao = Yuki, pterosaur / hornbill = the snow goose, vine = the knitted
scarf rope, `ptero_baby` = baby seal, `trike` = arctic hare, `dragonfly` = puffin, `fern` = ice crystal, `bloom` = the crystal grows,
`JUNGLE` / `SEA` = `ARCTIC`). Every tuned number lives in `YG.CONFIG` (`game/js/world.js`, commented) and can be overridden per
world: `new YG.World({ config: { shakeAmp: 0 } })`.

Tests: `node tests/unit/run.js` (49 tests, ≈ 45 s; `node tests/unit/run.js shake` runs the tests whose name contains "shake").
Playtests: `node tests/sim/playtest.js [--n 1] [--name quick]` (→ `tests/sim/out/pt_<name>.md`), `node tests/sim/determinism.js`,
`node tests/sim/content_stats.js`, `pt_blooms*.js` / `pt_deal.js` (settle / pop-up feel). Units: logical px (short side 720),
seconds, radians, y down; rot / angle > 0 = clockwise.

## 0. Deviations from DESIGN.md
| # | DESIGN says | the code does | why |
|---|---|---|---|
| D1 | shake: "±0.07 rad for ≈ 0.35 s, 2–3 wobbles, ω ≈ 18, ζ ≈ 0.2" | a free ω 18 / ζ 0.2 ring-down from a kick can't give two ±0.05 peaks under the 0.08 clamp (2nd peak = 0.53 × 1st). So for `shakeTime` 0.35 s the rock spring's rest angle is **driven** at `2ζ·A·cos(ωt)·dir` (the exact force that keeps `A·sin(ωt)` going against the damping), started with `vswing = dir·A·ω`; then it rings down freely (ω 18, ζ 0.2) until `shakeTail` 0.45 s and hands back to the normal rock spring (ω 9, ζ 0.25). Measured: peaks +0.069 (0.08 s), −0.070 (0.26 s), +0.052 (0.43 s), −0.027 (0.60 s) | 2 full wobbles + a smaller third, like a hand shaking a globe |
| D2 | shake "at the start of the fold" | every fold **from a clear globe** (open ≥ 0.1) shakes: mismatch, third-tap reset, and the **hide wave** — the wave gets a gentler `shakeAmpWave` 0.04 so 8–12 globes rocking together stay calm (and < the 0.08 clamp). The hint peek (open ≈ 0.2) folds silently: no shake | "Now the snow swirls!" reads as every globe being shaken |
| D3 | `clack` at open < 0.02 | unchanged, but a shaken globe's clack adds **no** rock kick (Bin kicked 0.72 rad/s); squash 0.05 stays. `shakeAmp 0` restores Bin's fold (kick `swingKickBack`) | the shake already rocks it |
| D4 | — | NEW event `shake {id, x, y (= pivot), amp, dir}` at the fold start (audio "shhk-shhk"); ignored by old readers | — |
| D5 | a re-tap while closing | re-settles as Bin's; the shake drive stops at once (`_shk` jumps to `shakeTime`) and the rock rings down | no forced shaking of a globe that is settling |
| D6 | breezy "wind ≈ 60 px/s" | wind clamp raised from ±40 to `Weather.WIND_MAX` 90 (breezy base 60, gusts up to ≈ 85); other weathers stay ≤ 26 | — |
| D7 | Bin D1–D13 | unchanged (settle spring ω 14 ζ 0.6, fold ω 14 ζ 0.85, pop-up ω 11 ζ 0.59, droop + shiver in the last 0.45 s, hint streak 2 / cooldown 6 s, chapter limit 75 s, …) | — |

## 1. API
As Bin: `setViewport, setAge, setLang, newSession, startLevel, update, drainEvents, pointerDown/Move/Up, cancelDrag, hint, talkAnswer,
skipTalk, prompt, cardById, cardRect, critterRect, baoBox`, statics `logicalSize, computeLayout, chooseGrid, vineY, leafBounds, hopRoom,
hopH, planSwing, baoHead, rectGap, overlapArea, cardMaxOf, growCurve`, palettes. Phases `scroll → deal (pop-up) → peek → hide → play ⇄
resolve → cheer`.

### Events (changes vs Bin in bold)
| event | fields |
|---|---|
| `bubbles` | `id, x, y` (= dome centre `(c.px, c.py − 0.40·h)`), **`kind:'glitter'`, `pollen:true`** — when open first passes 0.5 on the way up (settle, cheer). Renderer: glittering snow sparkles |
| **`shake`** | `id, x, y` (= pivot), `amp` (0.07 play fold / 0.04 hide wave), `dir` (±1, the first rock's sign = the other way than the settle) — once per fold from a clear globe |
| `clack` | `id, v` — the snow has whirled up (open < 0.02 while folding). The soft "shhk" |
| `land` | kinds `over` (settle hop) · `cheer` · `deal` (popped up out of the snow) — renderer: powder-snow puff |
| `bloom` | `id, x, y` — the ice crystal grows on the ledge at `(c.px + 0.42·c.w, c.py)` |
| `match` | homes: `animal`, `home` from `YG.ARCTIC_HOMES` |
| `critter` | `ptero_baby` (baby seal) `enter, land, tap, leave`; `trike` (arctic hare) `enter, stop, tap, hop {big}, leave`; `dragonfly` (puffin) `enter, tap, leave` |
| everything else | as Bin |

## 2. Renderer contract
As Bin §2 (interpolate every `v` with `_v`; globe fields `open, flip, hop, squash, swing, grow, deal, dealRot, droop, light, bloom,
bounce, wiggle, glow`; draw order `translate(pivot − hop) → rotate(swing + wiggle + dealRot) → scale(grow·(1 + 0.5·sq), grow·(1 − sq))
→ translate(0, −h/2) → GlobeArt.drawLeaf`). The shake is just `swing` (|swing| ≤ 0.08) — the globe rocks about its base pivot.
`open` = how clear the glass is (0 blizzard … 1 clear, ≤ 1.12). Snow goose + scarf rope = Bin's hornbill + liana (`w.bao.vine`).

## 3. Content (`YG.Content`, DESIGN §5)
`YG.ARCTIC = [bear, penguin, whale, owl, fish, bird]`, `YG.ARCTIC_HOMES = {bear: cave, penguin: iceberg, whale: sea, owl: tree,
fish: lake, bird: nest}`, `YG.ARCTIC_HOME_LIST`; **`YG.JUNGLE*` and `YG.SEA*` are the same objects** (aliases; also on `YG.Content`
with `arcticTablesOk() = jungleTablesOk() = seaTablesOk()`). Topics **animals**, **size**, **homes** (and their Talk time) use the
arctic friends; `YG.ANIMALS` / `YG.WORDS` (land; 'fish' / 'bird' overlap, same sprites) stay for the letter topics.
**`YG.THINGS = [mitten, hat, sled, ball, boot, kite]`**. `validate()` rejects: arctic homes not unique (`'arctic homes not unique'`),
a land animal in an animals / size / homes round, a home not in `ARCTIC_HOME_LIST`, a colour face whose thing is not in `THINGS`
(+ all of Bin's checks). Age table unchanged (age 4: colours · shapes · counting 1–5 · homes); every topic × age × lang × 200 seeds
validates (unit test).

## 4. Layout
As Bin (aspect 1, min 120 / 104 px, cap 200 / 264 tall phones, gaps, pad, roofH 0.30·cw). Smallest globe in a tuned round 114 px.

## 5. Motion (fixed 1/120 s sub-steps)
| element | model and numbers |
|---|---|
| settle (turn over) | Bin's bloom: swell ±0.06 in 0.1 s, 0.03·h hop at the stretch (0.16 s air), open spring ω 14 ζ 0.6 from 0.06 s → ≥ 0.95 at 0.25 s, peak 1.08; glitter at open 0.5 |
| **shake shut** (turn back) | open spring ω 14 ζ 0.85 → clack at ≈ 0.31 s; at the same time the shake: `vswing = dir·A·ω`, for 0.35 s `swing'' = ω²(2ζA·cos(ωt)·dir − swing) − 2ζω·swing'` (ω 18, ζ 0.2, A 0.07), then free ring-down (same spring) to 0.80 s, then the normal rock spring; clamp ±0.08 |
| droop + shiver | Bin's (last 0.45 s of the mismatch show, droop spring ω 20 ζ 0.75, wiggle ±0.05 at 12 Hz) = frost creeps back + brrr |
| hint peek | half swell, open → 0.20 (frost thins at the top), held 0.45 s, closes silently (no shake) |
| peek / hide | waves 0.05 s apart in slot order; the hide wave shakes each globe ±0.04 |
| cheer | Bin's: dip to 0.35 + settle again (glitter), 0.04·h hop, wave 0.06 s |
| pop-up (deal) | Bin's sprout: grow ω 11 ζ 0.59 (peak 1.09), dealRot ±0.18 decaying, 0.09 s stagger, `land {deal}` at grow ≥ 0.98 |
| rock on the base | ω 9 ζ 0.25, clamp 0.08, kicks: settle touchdown 0.2, waves 0.15, cheer 0.15 |

## 6. Rules
As Bin (taps only in play / shown mismatch, ≤ 2 open, third tap after 1.25 s, hint after 2 mismatches, cooldown 6 s, idle 12 s ×1.5
→ 30 s, 4 walls per chapter, Talk after ≥ 3 once the chapter passed 75 s, session soft limit 360 s, surprise round 2).

## 7. CONFIG changes vs Bin
**New**: `shakeAmp 0.07, shakeAmpWave 0.04, shakeTime 0.35, shakeOmega 18, shakeZeta 0.2, shakeTail 0.45`. `swingKickBack 0.72` now only
used when `shakeAmp` is 0. Everything else unchanged.

## 8. Weather (`YG.Weather`, fixed 1/60 s steps; hard cap 140, ambient ≤ 110)
`NAMES = ['sunny', 'breezy', 'rain', 'rainbow']` (`SEASONS` alias). Every number and colour crossfades over 2.5 s. Ambient fields as Bin
(`skyTop, skyBottom, horizon, tint, raysColor, sun, sunSize, sunX, sunY, rays, rain, rainSlant, drips, wet, darkness, wind / current,
gust, sway, light, cloudSpeed, mood / season / name`, `clouds[]` with `grey`) plus **`rainbow`** 0..1 (now used) and **`snow`** 0..1
(how snowy the air is; informational). Always 0: `moon, mist, stars, night, caustics, surface`. Wind within ±`WIND_MAX` 90.

| mood | sky top → bottom | ambient | particles (kind:sprite) |
|---|---|---|---|
| 0 sunny | `#9FD4F2 → #E4F4FB` | sun 1 at (0.24, 0.10), rays 0.5, wind ≈ 6, 1 cloud | 12 `glint:glint` (fixed spots on the snow band, twinkle 5–10 s), 8 `snow:snow` (16–30 px/s, sway, carried by the wind) |
| 1 breezy | `#B2DAEE → #E8F2F7` | sun 0.7 at (0.6, 0.12), rays 0.2, wind ≈ 60 + gusts (≤ 85), 3 clouds at 28–44 px/s | 24 `drift:drift` (powder streaks low over the hills, vx = 2.4–3.6 × wind, rot along the motion, α ≤ 0.6 and fading out when the wind drops < 15), 14 `snow:snow` (new ones blow in from the windward edge) |
| 2 rain | `#A9BCC9 → #D8E2E8` | sun 0.25, rain 1 (slant ≈ 8°), drips 1, wet 1, darkness 0.06, 3 grey clouds | 74 `rain:rain` (62 back + 12 faint front α ≤ 0.38; 22 % splash), 8 `drip:drip` (icicle drops in the upper band, g 980, splash) |
| 3 rainbow | `#A7DAF3 → #F2F7EC` | sun 0.9 at (0.8, 0.10), rays 0.3, **rainbow 1**, wet 0.4, drips 0.5, 2 clouds | 14 `glint:glint` (snow band), 6 `drip:drip` (last drops), 8 `glint:sparkle` (in the air, 0.12–0.6·groundY) |

Bursts: `dust` = **powder-snow puff** (5–6 `puff` colour `#F4FAFF`, front, spread sideways, lifting, 0.5–0.8 s + 2–3 `snowbit:snow`
popping up and falling back); `bubbles` | `pollen` | `glitter` = **glittering snow sparkles** (kind `bubbles`, sprites `glint` /
`sparkle` / `snow` in turn, 4–10 px, spray 60–150 px/s, drag e^{−6t}, then glitter drifts up 6–16 px/s and snow bits down 8–18 px/s,
life 0.6–0.9 s, `p.pollen = p.glitter = true`); `petals` = snowflakes tossed up (`flake` / `snow`); `splash`, `confetti`, `puff`,
`sparkle` as Bin. `Weather.SPRITES = glint snow drift flake rain drip sparkle star puff confetti_a confetti_b dot ring`.

## 9. Bot
As Bin: plays only via `pointerDown`, waits while `!w.interactive` and while a pair is checked; remembers a picture seen clear or in
a hint peek (`open > 0.15`).

## 10. Playtest (2026-12-28)
`node tests/sim/playtest.js --n 1 --name quick` (400 sessions, ages 3–7 × 10 drivers × en/vi × 4 viewports, 42 s): every session
finished, **0 stuck rounds / NaN / errors**, typical 4-year-old chapter 94 s, typical sessions ≤ 402 s, no globe within 16 px of Yuki,
smallest globe 114 px. `determinism.js`: all deterministic. Unit tests 49 / 49 in ≈ 45 s.

## 11. Files
`game/js/rng.js`, `content.js`, `world.js`, `weather.js`, `bot.js`; `tests/unit/run.js` (+ `load.js`); `tests/sim/*`; reports in
`tests/sim/out/`.
