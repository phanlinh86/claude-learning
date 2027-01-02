# Mika's Garden Rocket — Mechanics (`KG.CONFIG`, layout, flight physics, render contract, events, playtest numbers)

Owner: mechanics engineer. Code: `game/js/{rng,content,world,weather,bot}.js` (+ `mika_points.js` from character artist A, read at
runtime: `KG.MIKA_POINTS`, `KG.ROCKET_POINTS`, with defaults when missing; `KG.GardenArt.robinPerch / possumLiana` from the
environment artist when loaded, with fallbacks). Contract: `docs/DESIGN.md` §1, §2, §5.1–5.5; **this file wins where they differ** (§0).
Tests: `node tests/unit/run.js` (37 tests, ≈ 2.5 min; `node tests/unit/run.js <name part>` runs a subset). Sims (report-only,
`tests/sim/`): `node tests/sim/hs_playtest.js [--n 200] [--ages 3,4] [--models typical,slow3,tapper,spammer,botT0.8,…] [--jobs 4]
[--config '{…}'] [--tag x]` (→ `tests/sim/out/hs_<tag>.md` + `.json`, git-ignored; exit 1 on NaN / stuck state / off screen / a dock
> 2 px off or a flight outside 1.2–2.4 s / 2 misses without a hint / a round > 120 s for an engaged model). `BC_PATCH=<file.json>`
applies an in-memory source experiment. `node tests/sim/content_stats.js [chapters]`, `content_repeat.js`, `hs_browser.js` (the real
page in Playwright, `?bot=1`). The pump / parachute sims (`hs_deep.js`, `hs_voice.js`) are gone.

## 00. Garden re-theme (2027-01-02, DESIGN §00 GARDEN DELTA — wins over §0 below)
- **Objs** `KG.OBJS = flower umbrella ball can boot` (`kite` → `can` = a watering can, `drum` → `boot` = a rain boot). Fallback names
  (`KG.THING_NAMES`): EN "watering can", "rain boot"; VI "bình tưới", "chiếc ủng". Every content self-check, CVD rule and variety rule
  unchanged (content_repeat / content_stats identical to the city game; all rounds valid).
- **Initial-letter rounds (age 6+)**: only objs whose first letter is ONE unambiguous answer AND unique among that language's objs
  (`Content.INITIAL_SKIP = {en: ['boot'], vi: ['umbrella', 'can']}`): **EN flower F, umbrella U, ball B, can W** (the boot is out:
  "rain boot" R vs "boot" B (= ball) vs "welly" W); **VI hoa H, bóng B, ủng U** (the umbrella is out: ô / dù by region; the watering
  can is out: "bình tưới" B = "quả bóng" B). An animal sharing an obj's letter (VI bóng / bò B, hoa / heo H) is simply a second right
  answer of the same letter group (the generator prefers letters with ≥ 2 things; distractors always have another letter) — no clash.
- **Isle `fold` 0..1** (the giant flower's petals; twin `_pfold` → render `ip(m, 'fold', a)`): `hidden` 1 (a bud) · `rise` 1 − smooth(rise)
  (opens as it grows up, 1 → 0 over the 0.55 s rise) · `rest` / `docked` 0 · `sink` smooth(sinkT / 0.6 s) (0 → 1 as it ducks back) ·
  `stone` `stoneFold`·stone (0 → 0.55 over the 0.4 s shrink, smoothstep) · `gone` 1. Stem nicety: while docked / a stone the dip spring
  uses ζ `stemDipZeta` 0.22 (was 0.3; the dock kick is computed for it, so the first peak is still 9 px) — a springier stem.
- **Rain** (`KG.Weather`; `ambient.rain` 0..1 = the current shower strength, no longer 0): per season (`Weather.RAIN`) spring showers
  0.35 for 5–7 s in every 20 s period (start + length hashed from the seed and the period index; 1.2 s smoothstep edges) ·
  summer sun showers 0.2 for 3.5–5 s every 40 s · autumn steady drizzle 0.5 (± 8 % slow wobble; the leaves still fall) · winter 0.
  The target = Σ season ramp × its strength (the 2.5 s season crossfade), × (1 − 0.5·party); `rain` follows it at 2.5/s. Fixed 1/60 s
  steps from `time` → deterministic and `?speed` invariant (unit-tested). Particles (inside the 120 cap, not sprites from
  `Weather.SPRITES` — draw them procedurally): **`{type: 'rain', kind 'rain', x, y (lower end), size 14–26 (streak length), rot
  (atan2(vx, vy), ± 0.35; + = leaning right with the wind, vx = 8·wind px/s), alpha ≤ 0.35, layer 'back' | 'front' (≤ 25 %), color}`**,
  count round(100·rain·areaScale) ≤ 60, fall 600–800 px/s (bigger = nearer = faster), each lands at a random lawn y (canopyY + 8 …
  H − 4); 55 % of landings spawn **`{type: 'splash', kind 'splash', x, y, size (ring radius 2 → 8–14 px, ease-out over 0.38 s), alpha ≤ 0.35
  (fading), layer 'back'}`** (≤ 16, only where y > `layout.canopyY`; a resize drops the ones above the new canopy). Showers fade in as
  new streaks fall in from the top and out as landed streaks are not replaced.

## 0. Deviations from DESIGN.md (read this first, integrator)
0. **City re-theme (2026-12-22, DESIGN §0 GARDEN DELTA)**: objs `flower umbrella ball kite drum`; counting items `strawberries`; surprises
   `robin` (perch = `KG.GardenArt.robinPerch(layout)`), `possum` (hangs from the overhead street wire = `KG.GardenArt.possumLiana(layout)`;
   the layout field keeps the name `layout.liana`, `World.lianaY`), chapter 4 / winter (`nightLevel` 3, `nightSurprise` 'snowflakes')
   `snowflakes` (the old firefly swarm: same `firefly*` cfg values; now a slow swirling drift — the swarm turns 0.3 rad/s, each flake
   drifts on a 0.7× slower Lissajous loop and spins (`flies[i].rot`, new), reach unchanged (≤ ax across, ≤ ay up/down); shimmer
   0.6–1.0 instead of the firefly blink). The four moods are the four **seasons** `spring summer autumn winter` (weather 0..3, §7),
   all daylight. Event names, the World API and every education rule are unchanged. The sed rename had turned `obj:` into `obc:`
   (pattern `bj:` → `bc:`) — fixed in content.js / tests; **other owners' files still have it** (i18n.js, isle_art.js, render.js,
   tests/unit/i18n_voice.test.js, tests/unit/isle_art.test.js, tests/visual/common.js, tools/isle_sheet.js).
1. **Flight path** (§2 below): lift-off straight along the nose → a cubic to an **approach waypoint V** (hv = 64–100 px above the
   landing point and 0.8·hv beside it, on the side the rocket comes from) → a second cubic, the **flare**, that bends into a vertical
   settle onto the landing point. DESIGN's single cubic "arriving from above 60–90 px" either dived nose-first or made a cusp for isles
   right above / below the rocket. The arc rises ≥ 80 px above the chord — scaled by how horizontal the flight is and ≤ 0.35·distance
   on short hops — and never above the ceiling `play.y0 + 36` (all control points stay below it, so the curve does).
2. **Aim heading**: the rocket leans ≤ 0.25 rad towards V (× 0.25 of the direction; descending hops lean 0.5 rad sideways). The lift
   (pad 80 px, stone 55 px, short hops 0.25·distance ≥ 30 px) goes straight along that leaning nose — not exactly vertical.
3. **Nose law**: climbing / level the nose banks along the path tangent; **descending it flies tail-low** (the tangent mirrored about
   the horizontal, lander style) — the nose never points below the horizon; the last brakeLen·brakeBlend = 135 px blend it upright (the
   flare). In the finale's loop-the-loop the nose follows the raw tangent (a full 360°). The spring has the tangent's turn rate fed
   forward (no lag). Measured: nose turn rate median 10.8 rad/s, max 19 rad/s; nose vs path median 0.08 rad.
4. **Cruise speed** is also capped by the sharpest bend before the brake: v ≤ √(4000 px/s² / κ) (a tight hook flies slower), still
   inside 1.2–2.4 s.
5. **Landing side**: the side the rocket comes from, unless its approach would hit the screen edge or the rocket starts right above /
   below the isle (|dx| < 0.3·S) and the other side has more room (`isle.side`, fixed when the homes are planned).
6. **Isle homes** are planned for the WHOLE round at its start (all flights, chained: flight j avoids the stones of flights < j and the
   rocket sitting on stone j − 1), by seeded farthest-point sampling with a bounded backtracking search (a flight whose homes leave no
   strict room for the later ones is retried with another seed, ≤ 4 per flight, ≤ 40 calls per round). Strict rules = DESIGN's
   (40 px from bubble / HUD / hudKeep / edges / garland, 24 above the canopy, 30 from obstacles, hit circles 20 apart, footprints never
   overlap) **+ footprints inside the sky rect** (top ≥ play.y0) **+ a hard ≥ 150 px flight distance**; the **200–900 px flight
   length is a preference** (tried first, kept in 95.8 % of flights). Two relax levels exist for squeezed screens (§3). Unit test over
   14 520 flights (11 viewports × 5 ages × m 2–3 × the age's biggest k × 40 seeds): strict 99.3 %; lowest 720 × 960 (iPad 4:3
   portrait) at ages 5–7: 90 % strict, the rest at relax 1–2 — never overlapping anything.
7. **Finale ≈ 3.9 s** (DESIGN ≈ 2.6): spark 0.2 s lead + 0.32 s per stop, 0.2 s pause, the loop flight 1.6–2.8 s, fireworks 0.1 s
   after touchdown, roundDone 0.45 s later.
8. **`count` in the finale**: `i` is 1-based (as the base's camp), plus `stop` (0-based), `finale: true`, `camp: true`.
9. **Extra events**: `stone`, `finaleLift`, `homeLand {err}`, `rise {cx, cy}` (the canopy crossing, for a leaf burst).
10. (superseded by §00 — garden objs) **VI 'initial'**: "cái trống" starts with the digraph *tr* → the drum is never used in a VI initial round (base rule: digraph
    words give no initial). The VI umbrella ("cái ô" in the north, "cái dù / cây dù" in the south → Ô or D) is not one unambiguous
    first letter → `Content.INITIAL_SKIP.vi = ['umbrella']` (never in a VI initial round; its name still gives Ô). VI: hoa H, bóng B,
    diều D (+ animals). EN: F U B K D.
11. **Sizes from the art points**: `layout.rocketS = rocketH / (nozzle.y − nose.y)` where ROCKET_POINTS.nose is the top of rocket +
    seated Mika (artist A's convention) — so the drawn rocket + Mika is exactly rocketH (150; phones 165) tall. Mika's frame scale
    `mikaS = mikaScale·rocketS`; `mikaH = 200·mikaS` (≈ 0.67·rocketH with the artist's 0.868, DESIGN said 0.62). **Render must use
    layout.rocketS / mikaS**, not `rocketH / 280` (mika_points.js's comment).
12. **Isles**: `isle.y` already includes the hover bob, the dip spring, rise / sink offsets and the rotation glide; `isle.rot` already
    includes the sway AND the wrong-tap tilt (0.12·wob). Pass `dip` / `wob` to `drawIsle` only for the roots' lag / swing — the art must
    not move or tilt the top again.
13. **Rotation / resize**: every flight's homes are recomputed for the new screen (same seeds), so this round's stones glide to their
    new homes too (not a proportional map); trails are scaled and their ends pinned onto the new stops.
14. **Surprise fallbacks**: possum → robin when no wire spot clears every isle; snowflakes (winter) → robin when no free sky spot.
    The possum's hand follows GardenArt's sagging overhead wire (`World.lianaY`).
15. **Pacing**: the base's values are unchanged (chapterTimeLimit 75 s after ≥ 3 rounds, hard 72 s after ≥ 2, roundLongCut 70 s,
    shortBudget [∞, 22, 40, 56]). No pump → shorter flights, longer finale; typical age 4 chapter 88.7 s (§8). The toddler-paced bot
    reaches ≈ 101 s on one portrait seed: the unit bound is 105 s (DESIGN target 60–100 s for a typical child: met by the sims).
16. **computeLayout cost** ≈ 25–300 ms per new (size, age) in node (cached; coarse-to-fine S search): main.js may prewarm the other
    orientation on the title screen (`KG.World.computeLayout(H, W, insRotated, {}, age, hudKeep)`).
17. `world.launch` is a read-only alias of `world.flight`; isle objects also carry `launch` / `row` (= flight); content rounds carry
    `launches` = `flights` = `rows` (one array).

## 1. Conventions
- Logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise, **0 = nose up**. Screen space = world space (no camera).
- `update(dt)` runs fixed sub-steps of `CONFIG.step = 1/120 s` (dt capped at 1 s per call, so `?speed=N` works). At the start of every
  sub-step each moving value is copied into its `_p` twin; render `v = _v + (v − _v)·w.alpha` (rot too: it is never wrapped, so
  interpolation never jumps; after a loop it may be ≈ ±2π — draw it as is).
- Determinism: content + the surprise round from the world's seeded `KG.RNG`; cosmetic randomness (bob phases, puffs, blinks, surprise
  spots, isle seeds) from a second generator; the breeze from a third. Same seed + inputs → the same events (unit-tested).
- Motion = damped springs (`spring(o, k, kv, target, ω, ζ, h)`, semi-implicit Euler); `World.kickFor(peak, ω, ζ)` = the initial
  velocity whose first spring peak is `peak` (every dip / wobble / wiggle / squash / lantern kick).
- The world never needs `isle_art.js`, `garden_art.js` or the DOM (it uses `KG.GardenArt` only if loaded).

## 2. Public API (`KG.World`)
`new KG.World({seed, age, lang, width, height, ins, config, hudKeep})`, `setViewport(W, H, ins)` (no-op when nothing changed; set
`world.hudKeep = [{x,y,w,h}…]` then call it again), `setAge` / `setLang` (apply at the next `newSession`), `newSession({lastTopics})`,
`levels`, `startLevel(i)`, `update(dt)`, `drainEvents()`, `pointerDown/Move/Up(x, y)`, `cancelDrag()`, `hint()` → `{isle, id}` | null,
`talkAnswer(choiceId)` → bool, `prompt()` → `{promptKey, params, rule, nameKind, nameValue, k, left, mode, flight, launch, row, count?}`
in phase `play` | null, `resetNudges()`, `skipTalk()`, `isleById(id)`, `landPt(isle)` → `{x, y, side}` (± `landSideK` 0.42·S·scale beside the isle centre — on the pad's rim, clear of the thing; fix round 2, was 0.28), `rocketBox()` (= `mikaHit()`),
`answer()`, `targets()`, `setBreeze(px/s²)`.
Fields: `layout, hudKeep, state, phase, level, topic, round, cur (the content round), roundsPerLevel, stars, levelStars, roundStars,
misses, streak, talk, talkAnswered, alpha, time, stateTime, phaseTime, interactive, weather (= level % 4), wind, gust (0), isles, flight
(current flight index; = k when done), chosen (the picked isle id), mika, rocket, trail, garland, puffs, flyer, finale, aimPts,
aimAlpha, robin, possum, snowflakes, hintHand, assistId, wipe, surprise, finger`.
Static: `World.logicalSize(cssW, cssH)`, `World.computeLayout(W, H, ins, cfg, age, hudKeep)`, `World.isleHomes(L, m, seed, cfg,
{obstacles, start})`, `World.roundHomes(L, {k, m, seed, targets}, cfg)`, `World.isleCandidates(L, cfg, lv)`, `World.isleFoot(L, x, y)`,
`World.stoneFoot(L, x, y)`, `World.hitPt(L, x, y)`, `World.landAt(L, x, y, side, scale, rot)`, `World.rocketBoxAt(L, x, y, rot, pad)`,
`World.planFlight(from {x, y, rot}, to {x, y, side}, L, cfg, {lift, v0, T})`, `World.flightHeading(from, to, cfg)`,
`World.planLoop(from, L, cfg)`, `World.pathAt(path, s)`, `World.profS / profV(prof, t)`, `World.noseAngle(tx, ty)`,
`World.noseTarget(…)`, `World.lianaY(L, x)`, `World.kickFor`, `World.boxGap`, `World.mikaPoints()`, `World.rocketPoints()` (the art
points with defaults: waist [100, 188], box, head; nozzle [80, 276], seat [80, 70], nose [80, 8], com [80, 170], w 110, mikaScale 0.8),
`KG.WindModel`.

**States / phases.** `menu → intro (2.5 s) → round [rise → play → aim → flight → collect → (rise → play → …) → finale] → roundDone
[(0.4 s) → wipe] → … → talk → levelDone (3.6 s) → … → sessionDone`. `interactive` = state `round` && phase `play`. At the wipe's
half time the next round is prepared (state `round`, phase `wipe`, flight 0's isles `hidden`, rocket parked on the pad, trail / stones /
garland cleared) and at wipe t = 0.75 phase `rise` starts; or Talk time starts (state `talk`; `w.wipe` keeps running to t = 1).
Phase by phase (each has a safety exit — nothing can stay stuck):
- **rise**: each isle of the flight rises from below the canopy line (start y = canopyY + itemH + 30) to its home: back-out ease
  (c1 1.3 → ≈ 4 % overshoot) over 0.55 s, first at 0.35 s (later flights 0.1 s) + 0.18 s per isle; `rise` event at its start. All
  resting + 0.3 s → `ask` (the round's first flight) / + 0.15 s → `next` → play. Safety: 4 s → all rest.
- **play**: as the base (idle nudges, hints, assist; the round waits for the child).
- **aim** (1.3 s — fix round 2, playtest R1: the launch lands on "go!" of the countdown that main starts at `aim`): the rocket's rot springs (ω 14, ζ 0.6) to the heading, thrust ≈ 0.2 flicker, 3 tiny puffs, Mika `look`; then
  `launch` (re-planned from where the rocket really is). Never waits.
- **flight**: §4 flight; ends exactly at T with `dock`. Safety: r.t > 6.2 s → dock.
- **collect**: hold 0.15 s → the thing hops 0.45·itemH (0.22 s, × 1.12; it stands clear above Mika's head, and render draws it AFTER the
  rocket during collect) → countSel counts (`count` every 0.4 s from 0.45 s, 0.3 s tail) /
  animals show the home badge 1.0 s → the thing flies (0.55 s) to the next lantern; as it leaves, the isle starts shrinking to a stone
  (0.4 s) and `stone` fires; 0.1 s later the next flight's isles start rising (phase `rise`, no new `ask`). After the last flight the
  finale waits for the lantern + the stone. Safety: 6 s.
- **finale**: §2 finale below; safety 14 s → roundDone.

**Input (one active pointer; a gesture = down … up), logical px:** `pointerDown(x, y)` → `'isle'` (judged right / wrong) | `'squish'`
(the same wrong isle < 1 s, or any isle outside play) | `'robin'` | `'possum'` | `'snowflakes'` | `'mika'` (the poke fires on release,
< 24 px move) | `'soft'` (sky / canopy / stones / nothing; a soft press within 70 px of a surprise's hit circle — e.g. a swinging
possum — carries `near` and is NOT a no-progress press) | null. Order: a surprise wins where the finger is off every isle body
(r = 0.5·S around the hit point); assist armed + a press in the sky (not on the rocket) → the target; the nearest isle hit centre within
hitR (centre = isle top − 0.35·itemH); the rocket + Mika box; else soft. `pointerUp` → `'pokeMika'` | `'up'` | null.

**The finale** (`w.finale = {t, lit, stop, phase 'spark'|'loop'|'burst', n, total, cum[], sparkX, sparkY}`): `finale` event; after
0.2 s a spark runs along the trail from home, 0.32 s per stop (constant speed within a stop); reaching stop j: that stone flashes
(`isle.flash = 1`, decays 2.5/s), lantern j glows (1) and swings (kick 0.25), `count {i: j + 1, n, camp, finale, stop: j, id, x, y
(lantern centre), sx, sy (spark)}`. 0.2 s after the last stop the rocket lifts off its stone (`finaleLift`) and flies `planLoop`: 50 px
up, a cubic to the bottom of a circle (r 70–90, in the open sky between the stone and the pad, ≥ 46 px under the bubble band, ≥ 60 px
above the canopy), **one full circle** (`loop` as it enters; the nose turns 360°; constant cruise ≤ 760 px/s), a cubic down onto the
pad (brake + flare). Touchdown → `homeLand`, Mika `cheer`; 0.1 s later `fireworks {n: 40}`; 0.45 s later `roundDone`.

## 3. Layout (`computeLayout`, DESIGN §2)
| field | landscape | portrait |
|---|---|---|
| `bubble` / `hud` / `play` | the base's (bubble y = ins.top + 18, h 134, w ≤ 700 (phones ≤ 960), beside / below the measured HUD; HUD 160 × (ins.top + 96); play.y0 = band bottom + 10) | bubble y = ins.top + 110, h 124 (phones 150), full width; play.y0 below bubble and HUD |
| `home` (treehouse) | `{x0: 0, x1: ins.left + homeW, y0: play.y0, y1: H}`, homeW 272 (→ 230 in 14 px steps only when the age's biggest round does not fit) | `{x0: 0, x1: W, y0: H − ins.bottom − homeH, y1: H}`, homeH 280 (tall × 1.15) |
| `canopyY` | H − ins.bottom − 70 | home.y0 + 30 |
| `sky` | `{x0: home.x1, x1: W − ins.right, y0: play.y0, y1: canopyY}` | `{x0: ins.left, x1: W − ins.right, y0: play.y0, y1: canopyY}` |
| `pad` (nozzle bottom when parked) | (ins.left + 150·homeW/272, H − ins.bottom − 70) | (ins.left + 170, H − ins.bottom − 80) |
| `platform {x0, x1, y}` | pad.x ± 90, y = pad.y | same |
| `vine {x, y0, y1}` | x ins.left + 44·homeW/272, y0 play.y0 + 6 | x W − ins.right − 60, y0 home.y0 − 4·56 − 70 |
| `slots[j]` (lantern hang points, j < 4) | `{x: vine.x, y: vine.y0 + 46 + pitch·j}`; lantern 48 × 60 below it, pitch 56; **phones** (aspect > 1.9): 64 × 80, pitch 70 (fix round 2); `vine.y1` = slot 3 + 4 | same (portrait vine.y0 = home.y0 − 4·pitch − 70) |
| `vineBox` | vine ± 24 + 12, y0 − 12 … slot 3 + 60 + 12 (the keep box isles avoid) | same |
| `rocketH` / `rocketS` / `mikaS` / `mikaH` | 150 (phones 165) / rocketH ÷ (nozzle.y − nose.y) / mikaScale·rocketS / 200·mikaS | same |
| `rocketL`, `seatUp`, `seatDx`, `headUp`, `rocketBoxLocal {x0, x1, y0: −rocketH, y1: 4}`, `rocketW` | nozzle → nose, nozzle → seat, seat x offset, nozzle → Mika's head, the rocket + Mika box (nozzle at 0,0, nose up) | same |
| `S` (isle width) | age 3–4: 190, 5: 176, 6–7: 160, −6 px steps to 140 (coarse to fine) until the age's biggest round (k × m: 3 × 2 / 3 × 3 / 4 × 3 for ages 3 / 4 / 5+, stones accumulating) fits under the strict rules for 6 seeds | phones (aspect > 1.9) × 1.15 |
| `itemH` / `hitR` | 0.55·S / 0.6·(0.85·S) + 14 (phones ≥ 92); the hit circle is centred at the isle top − 0.35·itemH | same |
| `perch {x, y}` / `perchBox` | `GardenArt.robinPerch(layout)` or (ins.left + 190·homeW/272, play.y0 + 90); box 90 × 80 above it | GardenArt or (ins.left + 70, home.y0 + 40) |
| `liana {x0, x1, y, y0?, y1?, sag?}` | `GardenArt.possumLiana(layout)` (a sagging curve: `World.lianaY(L, x)`) or `{sky.x0, sky.x1, play.y0 + 60}` | same |
| extra | `fits`, `homeW`/`homeH`, `keep[]` (bubble, hud, hudKeep boxes), `safe`, `padBox`, `platformBox`, `lanternW/H`, `slotPitch`, `badgeR` (0.42·itemH), `age`, `hudKeep` | |

**Footprints**: an isle `isleFoot` = x ± 0.5·S, from y − itemH (its thing) to y + 0.45·S (the roots); a stone `stoneFoot` = the isle at
scale 0.5 without its thing (+ glow). **Isle homes** (`roundHomes` / `isleHomes`): 16 px grid candidates; passes: strict + flight length
200–900 px from the rocket → strict + ≥ 150 px → relax 1 (keep 24, edges 24, canopy 16, garland 24, obstacles 14, hit circles 10, ≥ 120 px)
→ relax 2 (10 / 12 / 8 / 10 / 4 / 0, footprints still never overlap); seeded farthest-point sampling with jitter (score = min(clearance,
hitR) + U(0, 0.5·hitR), 12 tries, the last 3 pure); obstacles = the pad box (flight 0), this round's stones, the rocket box on the last
stone; the perch box (≥ 16 px) and the platform are always avoided. Each flight entry: `{homes, ti (target index), side, start, land (the
rocket on that stone), relax}`.

## 4. `KG.CONFIG` (all tunable via `new KG.World({config})`)
| group | values |
|---|---|
| flow | step 1/120, roundsPerLevel 4, chapterTimeLimit 75 s (≥ 3 rounds), chapterHardLimit 72 s (≥ 2 rounds), roundLongCut 70 s (≥ 2 flights), shortBudget [∞, 22, 40, 56] s, introTime 2.5, levelDoneTime 3.6; Talk: afterAnswer 1.6, re-ask 12 s, glow after the 2nd, Mika answers 2 s after the 3rd |
| isles | rise: lead 0.35 s (next flights 0.1) + 0.18 s per isle, 0.55 s back-out (c1 1.3), from 30 px under the canopy (+ itemH); ask 0.3 s / next 0.15 s after the last; safety 4 s; hover bob ± 4 px (stones ± 2) at 0.35–0.5 Hz, sway ± 0.03 rad at 0.7 × that (own phases); springs dip ω 12 ζ 0.3, wob ω 9 ζ 0.25, wig ω 16 ζ 0.22; kicks: right dip 3 px, dock dip 9 px, early squish dip 2 px, wrong wob 0.8 + wig 0.3 (tilt = 0.12·wob rad); gold 0.4 s; glide 0.3 s; sink 0.6 s (180 px, ease-in, fade); stone 0.4 s (scale 1 → 0.5, smoothstep) |
| aim | 1.3 s (`aimTime`; was 0.45 — playtest R1); heading = clamp(0.25 × direction to V, ± 0.25 rad) (descending hops ± 0.5); spring ω 14 ζ 0.6; 16 aim points (even arc length); fade 0.3 s; 5 puffs (spread over the 1.3 s) |
| flight | lift pad 80 / stone 55 (short hops 0.25·dist ≥ 30, never above the ceiling); V: hv = clamp(40 + 0.08·dist, 64, 100) above, 0.8·hv beside the landing point (descending hops: ≥ 90 px from the start sideways); hook ≥ 50 px; arc ≥ min(80, 0.35·dist) × clamp(2·|dx|/dist, 0, 1) above the chord; ceiling play.y0 + 36; control points ≥ 20 px inside the screen and ≤ canopyY − 20; T = clamp(len / 620 + 0.45, 1.2, 2.4); ease-in 0.3 s (smoothstep velocity), ease-out 0.6 s; cruise ≤ 760 px/s and ≤ √(4000/κ); brake = last 75 px (state `brake`), upright blend over 135 px; nose spring ω 10 ζ 0.8 + rate feed-forward; puffs every 0.03 s (cap 90, life 0.7 s; brake: fanned, 35 % sparks); trail point every 16 px; dock squash 0.16 (sq ω 16 ζ 0.35, sx = 1 − 0.6·sq), 6 bits; re-plan after a resize: from where it is, lift 0, its current speed, the remaining time (≥ 0.5 s) |
| collect | hold 0.15 s, hop 0.45·itemH (`thingHopK`) / 0.22 s, count 0.45 + 0.4 s steps + 0.3 s tail, badge 1.0 s (r 0.42·itemH, fade-in 6/s); flyer 0.55 s on a quadratic Bézier (control 70 px above the higher end) shrinking to × 0.36, next flight 0.1 s after it leaves; lantern pendulum ω 4.2 ζ 0.12 (sin θ restoring, breeze 0.004·wind·ω²), arrival kick 0.35 rad in the flyer's direction, pop spring ω 14 ζ 0.35 → 1 |
| finale / wipe | lead 0.2 s, 0.32 s per stop, lift 0.2 s, loop r 70–90 (0.11 × the sky's short side), loop speed ≤ 760, loop flight 1.6–2.8 s, fireworks 0.1 s after homeLand (40), roundDone 0.45 s later; cheer 0.4 s in roundDone; wipe 1.3 s, swap at 0.5, rise from 0.75 |
| help | hint after 2 misses (ignores the cooldown) or 3 no-progress presses, assist after 4, hint 5 s, cooldown 6 s (playtest: skill rule "no new hint within 6 s"), hand cycle 1.6 s; idle 12 s × 1.5 up to 30 s (12, 30, 57, 87, 117 s; also under a finger resting still > 2 s), the 2nd idle hints; the same wrong isle < 1 s = squish (no miss), no-progress at most once per 0.9 s; poke: rocket bounce 10 px (g 1600) + Mika `giggle`; lean ω 10 ζ 0.45 (wrong: 0.14 rad towards the isle for 0.6 s; in flight: −0.00012 × the sideways acceleration, ≤ 0.12 rad — inertia) |
| surprises | round [1] (one per chapter, never the warm-up; playtest: a round-2 surprise was lost when the chapter limit ended the chapter after 2 rounds), chapters 0–2 rotate robin / possum (seeded start), chapter 3 (winter) snowflakes; 2–5 s after the ask, any phase but wipe / rise. robin: flies in 1.2 s on an arc to the perch, perches 10 s, flies out 1.0 s; tap r 50 → a 0.35 s hop (14 px) + call 0.8 s. possum: a hang spot on the liana whose box (90 × 136 under the hand) keeps ≥ 20 px from every isle footprint of the round, 10 px from the garland / rocket / bubble; N = ⌈distance / 120⌉ swings of 0.5 s each hand over hand (body = a pendulum under the holding hand, arm 70 px, θ = −θ0·cos(πu), step = 2·arm·sin θ0); hangs 8 s (damped pendulum ω π/0.5, ζ 0.15), winds up 0.4 s and swings out; tap r 56 → a 360° flip in 0.6 s. snowflakes: 12–16 at a sky spot ≥ hitR + 40 + 27 px from every isle hit centre (and clear of the rocket, garland, perch, bubble), drifting in 1 s, swirling 10 s (the swarm turns 0.3 rad/s; Lissajous ± 55 px at 0.7× the firefly speed, each flake spins 0.4–1.1 rad/s; springs ω 3.2 ζ 0.8), out 1 s (up 160 px, fade); tap r 70 → they fly into a heart (springs ω 8) for 1.5 s, then scatter |
| wind | breeze 6 / 2.5 / 10 / 3 px/s² (spring / summer / autumn / winter; two slow sines); autumn only (`gustMood` 2): gentle gusts every 8–14 s (first after 4–8 s), 12–20 px/s² over 1.8 s (`gust` 0..1; a `gust` event inside the WindModel, not emitted by the world); other seasons `gust` 0 |
| Mika | moods idle talk happy cheer think oops wave giggle look dance (`moodTime`), blink 2.2–5 s / 0.13 s |

## 5. Render contract (what render.js reads; use `_p*` + `alpha` for every moving value)
Draw order (DESIGN §7): sky → stars → sun / moon → clouds → far → mid → lianas → back particles → **trail → isles + stones (incl.
rising / sinking) back-to-front by y** → canopy + treehouse → **vine + lanterns** → **robin / possum / snowflakes** → **flyer** → **aim
curve** → **puffs** → **rocket (back → Mika → front, flame)** → **hint hand** → front particles → fx → **wipe** → banner. Isles may all be
drawn before the canopy: a resting isle never reaches it (footprints ≥ 24 px above canopyY), rising ones emerge from behind it.
- **Trail** `w.trail[] {pts [{x, y}], from 'pad'|'stone', to (isle id), flight, len, lit 0..1, _plit}` (the current flight's trail
  grows while it flies) → `IsleArt.drawTrail(ctx, pts, {alpha: 1, lit, t, night: ambient.night})`. **Finale spark**: while
  `finale.phase === 'spark'` draw a bright firefly at `(sparkX, sparkY)` (`_psparkX/_psparkY`), e.g. `drawFirefly(ctx, x, y, 9, 1)`.
- **Isles** `w.isles[]` (skip `hidden` / `gone`): `translate(x, y) → rotate(rot) → scale(scale)` → `IsleArt.drawIsle(ctx, S, {seed,
  rise, dip, wob, sway, gold, glow: max(glow, flash), active, night: ambient.night, stone, alpha})`. `x, y` = the top centre with every
  motion in it; `rot` = sway + 0.12·wob (§0.12). Fields: `state` hidden | rise | rest | sink | gone | docked | stone, `rise` 0..1,
  `dip` px, `wob` −1..1, `sway` (root phase, rad), `gold` 0..1, `glow` 0..1 (hint pulse; 1 while the assist is armed), `active` 0..1
  (chosen in aim / flight), `alpha`, `scale` (1; stone 0.5), `stone` 0..1 (shrink progress → the stepping-stone look), `flash` 0..1
  (finale), `count` (countSel: strawberries counted so far, −1 none), `badge {home, x, y, r, a}` | null, `side`, `flight`, `target`.
  `fold` 0..1 (petals, §00 → `drawIsle` opt `fold`). Twins: `_px _py _prot _prise _pdip _pwob _pgold _palpha _pscale _pstone _pfold _pthingHop _pthingS _pthingA _pwig _pactive`.
- **The thing on an isle** (`thingA > 0`): in the isle's frame (after translate / rotate / scale): `translate(0, −thingHop) →
  rotate(wig)` → `IsleArt.drawThing(ctx, thing, itemH·thingS, {glow, alpha: alpha·thingA, count})` (origin = bottom centre).
  Home badge `isle.badge` → `drawHomeBadge(ctx, home, r, {alpha: a})` at (x, y) in world space.
- **Vine + lanterns**: `IsleArt.drawVine(ctx, vine.x, vine.y0, vine.y1, {t, sway: ambient.wind})`; `w.garland[] {thing, id, slot, x, y
  (hang point = slots[slot]), swing (rad, _pswing), glow 0..1 (_pglow), pop (spring → 1, _ppop), t}` → at (x, y):
  `IsleArt.drawLantern(ctx, thing, lanternW·pop, {swing, glow, night, t})`.
- **The flying thing** `w.flyer {thing, slot, x, y (its centre), s (× itemH), rot}` | null → `translate(x, y + 0.5·itemH·s) →
  rotate(rot)` → `drawThing(ctx, thing, itemH·s)`.
- **Aim curve** `w.aimPts [{x, y} × 16]` | null + `w.aimAlpha` → `IsleArt.drawAim(ctx, aimPts, {t, alpha: aimAlpha})` (from `aim`
  until 0.3 s after `launch`).
- **Puffs** `w.puffs[] {x, y, _px, _py, r, a, kind 'puff'|'spark'|'leaf', rot, life, t}` → `IsleArt.drawPuff(ctx, x, y, r, a, kind)`
  for puff / spark; `leaf` = the `particles/leaf.svg` sprite, width 2.4·r, rotated `rot`, alpha a.
- **Rocket + Mika** `w.rocket {x, y (nozzle bottom), rot, sx, sy (squash about the nozzle), hop (px up, a poke bounce), thrust 0..1,
  scarf (flutter phase), state parked|aim|fly|brake|docked|loop|home, on (isle id | null = pad), top (the highest drawn y: main may
  fade the DOM bubble while top < bubble bottom), noseX, noseY (the top of rocket + Mika along the axis), speed, vx, vy}`; twins
  `_px _py _prot _psx _psy _pthrust _phop _pscarf _pnoseX _pnoseY`. Draw (R = World.rocketPoints(), B = World.mikaPoints()):
  ```
  save; translate(x, y − hop); rotate(rot); scale(layout.rocketS·sx, layout.rocketS·sy); translate(−R.nozzle[0], −R.nozzle[1])
    if thrust > 0.02: save; translate(R.nozzle[0], R.nozzle[1]); scale(k, k) (k = 0.45 + 0.75·thrust, × a 0.9–1.1 flicker);
                      draw characters/flame.svg with its anchor (30, 0) at the origin; restore
    draw characters/rocket_back.svg at (0, 0)
    save; translate(R.seat[0], R.seat[1]); rotate(mika.lean); scale(R.mikaScale); translate(−B.waist[0], −B.waist[1])
      draw characters/mika_ride_<mika.frame>.svg at (0, 0); restore
    draw characters/rocket_front.svg at (0, 0)
  restore
  ```
  Scarf: the ride frames' scarf may be animated by `sin(scarf)` (optional). Mika `w.mika {frame idle|blink|talk|happy|cheer|think|oops|
  wave|giggle|look, mood, lean (_plean), x, y (the seat in world px), rot (= rocket.rot + lean), s (= mikaS)}`; `dance` mood → frame
  `cheer` in the cockpit (title / session-done screens may use `mika_dance.svg`).
- **Surprises**:
  - `w.robin {x, y (feet), a, face (±1; the art faces LEFT: mirror when face = +1), flap 0..1, call 0..1, hop (px, _phop), frame
    'robin'|'robin_call', state in|perch|out}` → feet anchor (80, 136) at (x, y − hop), drawn ≈ 70 px tall (scale 0.5).
  - `w.possum {x, y (the holding hand on the liana), bx, by (body centre), rot (canvas rotation about the hand, = −body angle), flip
    (rad: a tap's somersault about the body centre), face (±1), a, frame 'possum'|'possum_swing', state in|hang|out}` →
    `translate(x, y) → rotate(rot)` (mirror when face = −1) → the art's hang point (90, 6) at the origin, scale ≈ 0.67 (the art's body
    centre ≈ 104 px under the hand = possumArm 70 px); for `flip`: rotate by flip about (bx, by) first. Twins `_px _py _pbx _pby _prot _pflip`.
  - `w.snowflakes {x, y (swarm centre), state in|swarm|heart|out, a, swirl, flies [{x, y, _px, _py, r, a, rot}]}` → a soft glowing
    snowflake each (cream-white #F7FBFF, pale-blue glow #CFE3F5; size ≈ 2.4·r, rotated by `rot`), e.g. the `snow` particle sprite or
    `drawFirefly(ctx, x, y, r, a)` as a fallback.
- **Hint hand** `w.hintHand {x, y, press, alpha}` → `drawHintHand(ctx, x, y, press, alpha)` (it follows the hovering isle).
- **Wipe** `w.wipe {t 0..1 (_pt), dir {x, y}, mood, weather, swapped}`: the season wipe (blossom petals / sun sparkles / autumn leaves / snowflakes) sweeps across along `dir` and cover the screen
  around t = 0.5 (the swap); call `weather.wipeParticles(dir)` on the `wipe` event.
- **Weather** (`KG.Weather`, §7): `ambient` sky / tint / sun / moon / stars / night (lit windows) / mist / snow, `clouds`, `stars[]`, `particles`.

## 6. Events (`drainEvents()`; every event except session / talkAsk / talkResult / levelDone / sessionDone has `x, y` in logical px,
clamped on screen — unit-tested over 50 bot sessions)
| event | fields (x, y) | main.js should |
|---|---|---|
| `session` | `{levels}` | — |
| `level` | `{level, topic, weather}` (sky centre) | `weather.setWeather(weather)`, banner, `weather.N` line |
| `round` | `{round, topic, surprise, k, m, n, mode, short, key}` — the round's first rise starts | — |
| `rise` | `{id, flight, i, cx, cy}` (x, y = its home; cx, cy = where it crosses the canopy line) | leafy fwoosh + chime; `weather.burst(cx, cy, {kind: 'leaves', n: 6})` |
| `ask` | `{promptKey, params, rule, first, modeFirst, round, k, m, mode}` (Mika's head) — only before a round's FIRST flight | `speakPrompt(I18N.ask(…))` |
| `next` | `{flight, launch, left, k, mode, promptKey, params, rule, count?}` (Mika's head) — before flight j ≥ 1 (isles risen) | `sayNext` |
| `right` | `{id, thing, rule, mode, flight, launch, row, k, left (flights left after this one), misses, count? (countSeq: flight + 1), n? (countSel), home? (animals)}` (the isle) | bright bloop + `sayRight` |
| `aim` | `{id, angle}` (the nozzle) | engine sputter "pff-pff" + `liftoff[]` |
| `launch` | `{id, flight}` (the start) | whoosh + rising rumble |
| `dock` | `{id, flight, launch, k, err (touchdown error px, ≤ 2; 0 in practice), time (s since launch, 1.2–2.4), dur (the plan's T), tx, ty}` (the landing point) | "pomf" + wood knock (+ rarely `dock[]`) |
| `sink` | `{id}` (the isle) — the other isles of the flight | low falling whoosh |
| `stone` | `{id}` (the isle) — it starts shrinking to a stone as its thing flies off | soft chime (optional) |
| `count` | `{id, i (1-based), n}` (countSel, 0.4 s apart, on the isle) · `{i (1-based), n, camp: true, finale: true, stop (0-based), id (stone isle), x, y (lantern centre), sx, sy (spark)}` (finale, 0.32 s apart, collection order) | pip + `sayCount(i)`; countSel at i = n `sayCountRun(n, 'dots')`; finale: `sayCountUp(n, 'lanterns')` once |
| `homeBadge` | `{id, home}` | small pop |
| `garland` | `{id, slot, thing}` (lantern centre) | pop + ding, `sayLantern` (not while another flight follows) |
| `finale` | `{n (stops), lanterns}` (the first lantern) | `finale[]` ("Look at our path!") |
| `finaleLift` | `{cx, cy, r}` (the rocket) | whoosh |
| `loop` | `{r}` (x, y = the circle's centre) | whee glide (+ rarely `loop[]`) |
| `homeLand` | `{err}` (the pad) | pomf |
| `fireworks` | `{n}` (above the treehouse) | `weather.burst(x, y, {kind: 'snowflakes', n})` + sparkly crackle |
| `roundDone` | `{round, stars, misses, assisted, lanterns}` (above Mika) | stars fly to the HUD |
| `wipe` | `{mood, weather, dir}` (sky centre) | whoosh, `weather.wipeParticles(dir)` |
| `wrong` | `{id, thing, got {nameKind, nameValue}, want {kind, value, nameKind, promptKey, params, left, count?}, rule, mode, flight, launch, row, streak, misses, hint?}` | blub-wobble + `sayWrong` |
| `squish` | `{id, repeat? \| early?}` | wobble only |
| `soft` | a press on the sky / canopy / stones / nothing | leaf tick |
| `hint` | `{id, want, idle?}` | `hint[]` |
| `assistArmed` / `assist` | `{id}` / `{id, from}` (a `right` follows) | — |
| `idle` | `{n, promptKey, params, rule, left, mode}` | `idle[]` / the question again |
| `pokeMika` | `{promptKey, params, rule, left, mode}` in play, else `{busy: true}` | giggle "Hehe! Rawr!" (+ the question in play) |
| `robin` / `robinTap` | — | robin call; `surprise.robin` / `robin.tap` |
| `possum` / `possumTap` | — | whoop; `surprise.possum` / `possum.tap` |
| `snowflakes` / `snowflakesTap` | `{n}` / — | twinkle; `surprise.snowflakes` / `snowflakes.tap` |
| `talk {talk}`, `talkAsk {n, talk, glowAnswer}`, `talkResult {correct, choiceId, answerId, auto}`, `levelDone {level, stars}`, `sessionDone {stars}` | as the base | as the base (sessionDone: `weather.setParty(true)`) |

**Debug / test helpers (logical px)** — DESIGN §5.5's `KG.debug.*Screen()` wrap these: `isleHit(id)` → `{x, y, r, own}` (null when not
tappable) · `mikaHit()` = `rocketBox()` → `{x, y, w, h, cx, cy}` · `robinHit() / possumHit() / snowflakesHit()` → `{x, y, r, cx, cy}` (a
point off every isle body, the bubble / HUD and the rocket) or null · `answer()` → `{isle, id}` in play / null · `targets()` → `[id]` in
play else `[]`.

## 7. `KG.Weather` (DESIGN §0 + §5.3) — the four city seasons, all daylight
`new KG.Weather({width, height, seed, layout, weather})`, `windSource = world` (the world's breeze, §4 wind; autumn gusts gently),
`resize(W, H, layout)` (uses `layout.canopyY` = the shop roofline), `setWeather(i, {instant})` (0 spring, 1 summer, 2 autumn, 3 winter;
2.5 s crossfade), `setParty(on)`, `update(dt)` (1/60 steps), `burst(x, y, {kind, n, color})` with kind `stars | sparkle | confetti |
snowflakes | leaves | petals | snow | season | dots` (`snowflakes` = the finale burst: warm glowing sparkles, sprite `firefly`, shot up
220–520 px/s, drag, floating up and blinking out over 1.6–2.6 s; alias `fireflies`; `snow` = a soft puff of snow, sprite `snow`;
`season` = petals / sparkle / leaves / snow by season; `leaves` are ochre/amber in autumn, muted green otherwise),
`wipeParticles(dir)` (≈ 60; two thirds the season's sprite + one third a second one: spring `petal` + `leaf`, summer `sparkle` + `mote`,
autumn `leaf` + `petal`, winter `snow` + `sparkle`; `Weather.SWEEP`), `wind`, `gust`.
`ambient {skyTop, skyMid, skyBottom, tint, light, sunX, sunY, sunA, moonX, moonY, moonA, stars, night, mist, rays, dark, snow, wind 0..1,
windPx, gust, rain (0..1, §00), rainbow 0, party, mood 'spring'|'summer'|'autumn'|'winter', moodIndex (= season), env (= mood: env/far_<env>.svg,
mid_<env>.svg), envFrom, envMix}` — the field names are the jungle ones; their values per season:

| field | spring | summer | autumn | winter |
|---|---|---|---|---|
| sky top → bottom | #A9D3EA → #FBE3CF (soft blue-peach) | #6FBDE8 → #D2EDF7 (clear warm blue) | #B9A8D8 → #F8CFA8 (lilac-apricot) | #AFC3D6 → #E4ECF2 (pale grey-blue snow day) |
| light / dark | 1 / 0 | 1 / 0 | 0.97 / 0.04 | 0.92 / 0.06 |
| sun (x, y as fractions) · sunA · rays | (0.22, 0.3) · 1 · 0.3 | (0.74, 0.13) high · 1 · 1 | (0.8, 0.42) · 0.9 · 0.5 | (0.78, 0.22) · 0.4 pale · 0 |
| moonA · stars | 0 · 0 | 0 · 0 | 0 · 0 | 0 · 0 (no night sky) |
| `night` (= warm lit windows) | 0 | 0 | 0.1 | 0.6 |
| mist · snow | 0.2 · 0 | 0 · 0 | 0.1 · 0 | 0.4 (snow haze) · 1 (snow caps) |
| clouds shown (of 6) · alpha | 4 · 0.9 | 3 · 0.95 | 4 · 0.88 | 5 · 0.9 |
| tint (far / mid) | peach 0.05 | warm 0.03 | apricot 0.07 | blue-grey 0.08 |
| breeze (world, px/s²) | 6 gentle | 2.5 still air | 10 + gentle gusts 12–20 | 3 calm |
| particles | blossom petals drifting (`kind 'fall'`, sprite `petal`, back 9 + front 4, fall 16–36 px/s, colours #F1D3D3 #F6E1DC #FBEFE6 #FFF) + 4 motes + 3 butterflies | 10 warm sun motes + sunshine glints (sprite `sparkle`, front 4 + back 3) + 2 butterflies | leaves tumbling on the breeze (`kind 'fall'`, sprite `leaf`, back 10 + front 5, fall 32–62 px/s, ochre / amber #C9A060 #B8875A #D4B47C #A9805A) | gentle snowfall (`kind 'snow'`, sprite **`snow`**, back 26 (6–11 px, 26–42 px/s) + front 12 (11–17 px, 42–64 px/s), sway 14–20 px/s, half the breeze, slow turn; color null = the sprite as drawn) |

`clouds[] {type cloud_a | cloud_b, x, y, s, alpha, flipX}`. `stars[] {x, y, r, a}` kept (draw with `a · ambient.stars` = 0). Particles
(base schema `type/sprite, x, y, size, rot, alpha, layer, kind, color, flipX?, flap?`); party = stars + confetti + warm sparkles (`firefly`).
`Weather.SPRITES` = mote sparkle star leaf petal butterfly confetti_a confetti_b dot firefly mist **snow** (→ `particles/snow.svg`).
Cap 120 (+ 60 for the wipe sweep).

## 8. Playtest numbers (`hs_playtest.js --n 40 --models typical,slow3,tapper,spammer,botT0.8`, 1 000 sessions, 1/30 s frames through
the real input API on 5 viewports, EN / VI alternating)
**Every model, every age: 0 failed sessions, 0 stuck states, 0 NaN, 0 isles / stones / rocket off screen, 0 docks > 2 px (max 0.000),
0 flights outside 1.2–2.4 s, 0 "2 misses without a hint", 0 rounds > 120 s (slow3 max 99 s).**

City re-check (2026-12-22, `--n 10 --models typical,slow3,tapper,botT0.8`, 200 sessions): 0 failed, 0 stuck / NaN / off screen /
bad flights / 2-miss-no-hint, 0 rounds > 120 s (slow3 max 83.5 s); typical age 4 chapter 89.1 s, session 6.2 min — pacing unchanged.

| model | age | session min mean (p90) | chapter s mean [p10–p90] | round s | rise / first right / finale s | flight s mean [p10–p90] | stars 3/2/1 % | hint rounds % |
|---|---|---|---|---|---|---|---|---|
| typical | 3 | 6.3 (6.6) | 90.7 [80.2–103.5] | 27.2 | 1.4 / 8.1 / 3.8 | 1.74 [1.20–2.40] | 55 / 27 / 19 | 19 |
| **typical** | **4** | **6.2 (6.6)** | **88.7 [79.4–102.4]** | 25.2 | 1.4 / 6.4 / 3.8 | 1.74 [1.20–2.40] | 67 / 25 / 8 | 8 |
| typical | 5–7 | 6.1–6.2 (≤ 6.6) | 88.0–89.6 | 24.1–25.8 | 1.5 / 5.2–5.8 / 3.8–3.9 | 1.74–1.75 | 75–81 / 16–21 / 3–6 | 3–6 |
| botT0.8 (toddler-paced KG.Bot) | 3–7 | 6.1–6.5 (≤ 6.8) | 87.7–93.3 | 21.5–24.1 | 1.4–1.5 / 5.4–5.5 / 3.8–3.9 | 1.73–1.76 | 59–66 / 25–30 / 9–13 | 9–13 |
| slow3 | 3–7 | 6.9–7.2 (≤ 7.7) | 100.6–104.6 [≥ 83, ≤ 125] | 37–44 | 1.4–1.5 / 13.6–14.4 / 3.8–3.9 | 1.73–1.78 | 28–37 / 24–31 / 34–44 | 35–45 |
| tapper (random tapper) | 3–7 | 6.4–6.7 (≤ 7.2) | 92.0–96.5 | 29.4–33.8 | 1.4–1.5 / 8.5–9.1 / 3.8–3.9 | 1.73–1.75 | 7–18 / 31–52 / 31–59 | 77–92 (assist 62–84 %) |
| spammer (6 presses / s) | 3–7 | 6.0–6.4 (≤ 6.7) | 86.9–91.8 | 22.7–24.2 | 1.4–1.5 / 4.9–5.6 / 3.8–3.9 | 1.73–1.75 | 10–23 / 21–51 / 26–69 | 50–79 |

- **Targets met**: a typical 4-year-old's chapter 88.7 s mean (target 60–100 s), session 6.2 min (p90 6.6; ≤ 8 min); every model's p90
  session ≤ 7.7 min. Many chapters end after 3 rounds by the 75 s rule (cut % 70–92 for typical) — the playtester may tune shortBudget /
  chapterTimeLimit.
- (Measured with aim 0.45 s; fix round 2 set `aimTime` 1.3 s: + 0.85 s per flight — playtest_report.md R1: typical age 4 chapter 89.7 →
  90.8 s, session 6.2 → 6.3 min, right → next tap 4.2 → 5.0 s.)
- A typical age-4 round (25 s) = the first rise 1.4 s + listening + thinking (first right 6.4 s after the ask) + per flight: aim 0.45 s,
  flight 1.74 s, collect → next isles ≈ 1.5 s, the child's next look ≈ 3 s; + the finale 3.8 s + cheer 0.4 s + wipe to the next rise 1 s.
- Surprises: ≈ 26–33 % of rounds; a typical child taps ≈ 75 % of them.
