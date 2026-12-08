# Coco's Coconut Rocket — Mechanics (`CR.CONFIG`, layout, slingshot, ballistic flight, render contract, events, playtest numbers)

Owner: mechanics engineer. Code: `game/js/{rng,content,world,weather,bot}.js` (+ `coco_points.js` from character artist A, read at
runtime: `CR.COCO_POINTS` (= `CR.BOBO_POINTS`), `CR.ROCKET_POINTS`, with defaults when missing; `CR.CanopyArt.toucanPerch / gibbonLiana`
from the environment artist when loaded, with fallbacks). Contract: `docs/DESIGN.md` §1, §2, §5.1–5.5; **this file wins where they
differ** (§0). Base: `../bear-jungle-rocket/docs/MECHANICS.md` (Bobo's) — the session flow, content, help, Talk time and pacing are his.
Tests: `node tests/unit/run.js` (34 tests, ≈ 6 min on a busy machine; `node tests/unit/run.js <name part>` runs a subset).
Sims (report-only, `tests/sim/`): `node tests/sim/hs_playtest.js [--n 60] [--ages 3,4,5,6,7] [--models typical,slow3,sling,short,tapper,spammer]
[--jobs 2] [--config '{…}'] [--tag x]` (→ `tests/sim/out/hs_<tag>.md` + `.json`, git-ignored; exit 1 on NaN / stuck state / off screen /
a dock or pouch landing > 2 px off / a flight outside 0.9–1.7 s / 2 misses without a hint / a round > 120 s for an engaged model).
`CR_PATCH=<file.json>` applies an in-memory source experiment. `content_stats.js`, `content_repeat.js` as Bobo's.

## 0. Deviations from DESIGN.md (read this first, integrator)
1. **Treasure map in portrait** sits ON THE BEACH (right of the slingshot: `x1 = W − ins.right − 14`, `y0 = canopyY + 18`, height ≤ 150),
   not "just above the home band": there it took a third of the sea's width and the age-5+ rounds no longer fitted. Landscape as
   DESIGN (top of the home column, `x0 = ins.left + 14`, `y0 = play.y0 + 6`, width ≤ homeW − 18). Phones: map 250 × 170, stamps Ø 52.
2. **Tap path timing**: `aimTime` 1.0 s — the band pulls itself back over `aimPull` 0.5 s (smoothstep), holds 0.5 s (a little sputter),
   then launches. DESIGN said "0.5 s then launch"; Bobo's playtest needed the countdown ("three, two, one, go!") to end on the launch.
3. **Landing point**: `landPt = (isle.x + side·0.42·S·scale, isle.y)` rotated with the island's roll, side = the side the rocket comes
   from (the NEAR side; DESIGN wrote −side·0.30·S). 0.42 = Bobo's fix round 2 (the rocket stands beside the thing, never on it).
4. **Nose law**: the nose follows the velocity × the flight's horizontal share (`hk = clamp(2·|dx|/L, 0.35, 1)`: steep flights tilt less),
   capped at ± 1.3 rad (DESIGN: "follows the velocity"); past the apex it turns upright through the descent (lander-style, the brake
   puffs) and is fully upright over the last max(0.45 s, 0.35·T) — a nose-down dive turning 140° in 0.15 s looked like a crash.
5. **New placement rule**: the islands of one flight have bearings from the slingshot ≥ 12° apart (relax 1: 7°, relax 2: 0) so the aim
   help can tell them apart; landscape's fan is only ≈ 45° wide (18° no longer fitted the 4:3 iPad).
6. **Pull clamp keeps the finger's direction**: a finger beyond maxPull / the screen edge shortens the pull ALONG its direction (a
   component clamp bent the aim near the bottom edge, where landscape has only 60 px of room).
7. **Wrong release**: no `dock` event — `wrong {landed: true}` fires at the touchdown (dip, splash, wobble, the thing shakes), phase
   `bounce` (0.4 s on the island), `bounce` (the hop off), a 0.9 s arc home, `pouch {kind: 'bounce'}` → play. The 2-miss hint of a
   wrong LANDING comes when the rocket is back in the pouch (play), not at the `wrong` event.
8. **Short pulls**: pull < 36 px released < 0.35 s (and < 24 px moved) = `pokeBobo` + `slingHint`; held longer = `slingHint` only.
   With the assist armed, ANY release ≥ 36 px (and any press in the lagoon) flies to the target (`assist` + `right`).
9. **Extra events** (DESIGN named some): `grab`, `aimChange {id | null}`, `plop`, `slingHint {id, from, to}`, `home`, `bounce`,
   `pouch {kind 'home'|'bounce'|'loop', err}`, `flag {id}`, `treasure`, plus Bobo's `stone` (now `sandbar: true`), `finaleLift`, `homeLand`.
10. **Flights**: 0.9–1.7 s (Bobo's 1.2–2.4 s guided flights are gone); home flights 0.8–1.2 s; the finale's loop-the-loop is Bobo's
    powered path (`planLoop`) started from the pouch.
11. **Island rise** 0.7 s (Bobo 0.55) from fully submerged (`isle.sub` = px still below the rest height); the next flight's islands start
    rising 0.2 s into the rocket's home flight, and phase `rise` → `play` also waits for the rocket to be back in the pouch.
12. **Surprise ids kept** (DESIGN §5.1): `toucan` = parrot (frames `parrot` / `parrot_call`), `gibbon` = dolphin (states
    `in | peek | out`, not `hang`), `fireflies` = the fish school. When the dolphin lane is blocked by islands it tries other sea lines
    (24 px steps, nearest first), then falls back to the parrot (as Bobo's gibbon did). Parrot perch fallback: the left post's tip.
13. **content.js**: the BJ → CR rename had turned every `obj:` into `ocr:` (things had no `.obj`; every colour round failed its
    self-check). Fixed in content.js; `render.js` still has `ocr:` in its title things (IsleArt accepts both) — integrator's file.
15. **Fix pass 1 (QA + playtest R1)**: (a) aim magnet `aimFavor` {3: 8, 4: 8, 5: 6, 6: 5, 7: 5}° (the target's angle counts that much
    smaller), hysteresis `aimHold` 4° (the snapped island's), star-only mercy `mercyDeg` 8°: a wrong release whose target lay < 8° further
    off the pull than the aimed island is a *slip* — it flies, lands, bounces and counts as a miss for every hint / assist rule, but
    `roundDone` scores stars from `misses − mercy` (`wrong.slip`, `roundDone.mercy`). (b) The assist no longer costs a star unless it
    changed the outcome: a release whose own aim (`_aimFor(p, noAssist)`) was the target, or a press ON the target, is the child's own
    answer (no `assist` event, not assisted) — so plops / water taps never cost a star. (c) `itemH = max(0.55·S, 100)` (110 on phone
    portrait). (d) `_clampPull` keeps the WHOLE tilted rocket on screen (4 px margin; the aimed lean falls back to the pull lean when it
    would poke out); the direction is never bent (a ≤ 15° sideways bend gained ≤ 4 % and could flip the aim). A straight-down pull still stops
    at 62 px (landscape) / 72 px (portrait): the pad is only 70–80 px above the bottom edge (≥ 100 px would need the pad moved up). (e) The forwards-drag fallback aims only when
    exactly ONE island lies in that cone. (f) `homeRiseAt` 0.2, `bounceHold` 0.4. (g) Fish radius 10–14 px.
14. **Wind**: breeze 4 / 10 / 7 / 3 px/s² (sunny / breezy / rain / rainbow); gusts (40–60 px/s², 1.5 s, every 5–8 s, mostly → right) only
    in the breezy chapter. Never changes a flight.

## 1. Conventions
As Bobo: logical px (short side 720), s, rad, y DOWN, rot > 0 clockwise, 0 = nose up; screen = world. `update(dt)` runs fixed sub-steps
of `CONFIG.step = 1/120 s` (dt capped at 1 s); every moving value has a `_p` twin copied at the start of a sub-step; render
`v = _v + (v − _v)·w.alpha` (rot is never wrapped: after a spin it may be ± 2π). Determinism: content + surprise round from the seeded
`CR.RNG`; cosmetic randomness from a second generator; the wind from a third. Motion = damped springs (`spring(o, k, kv, target, ω, ζ, h)`,
semi-implicit Euler); `World.kickFor(peak, ω, ζ)` = the velocity kick whose first peak is `peak`. The world never needs the art files.

## 2. Public API (`CR.World`)
`new CR.World({seed, age, lang, width, height, ins, config, hudKeep})`, `setViewport(W, H, ins)`, `setAge` / `setLang`, `newSession({lastTopics})`,
`startLevel(i)`, `update(dt)`, `drainEvents()`, **`pointerDown(x, y)` → `'grab'|'isle'|'squish'|'toucan'|'gibbon'|'fireflies'|'bobo'|'soft'|null`,
`pointerMove(x, y)`, `pointerUp(x, y)` → `'launch'|'plop'|'pokeBobo'|'up'|null`, `pointerCancel()` (= `cancelDrag()`)**, `hint()`, `talkAnswer(id)`,
`prompt()`, `resetNudges()`, `skipTalk()`, `isleById(id)`, `landPt(isle)`, **`pullFor(id, k?)` → `{x, y, px, py}`** (the finger point that aims
at island `id` when the rocket is grabbed at its centre: opposite its bearing, k·maxPull = 0.7·150 px, shorter where the screen limits it),
**`rocketHit()` → `{x, y, r: 120}`** (the grab circle = the rocket's centre of mass), `rocketBox()` (= `boboHit()`), `answer()`, `targets()`,
`isleHit(id)`, `toucanHit() / gibbonHit() / firefliesHit()` (aliases `parrotHit / dolphinHit / fishHit`), `setBreeze(px/s²)`.
Static: `World.logicalSize`, `World.computeLayout(W, H, ins, cfg, age, hudKeep)`, `World.isleHomes`, `World.roundHomes`, `World.isleCandidates`,
`World.isleFoot / stoneFoot / hitPt / landAt / rocketBoxAt`, **`World.planBallistic(S, E, L, cfg, o)`, `World.balAt(P, τ)`, `World.balTau(P, t)`**,
`World.planLoop`, `World.pathAt`, `World.profS / profV`, `World.kickFor`, `World.boxGap`, `World.boboPoints` (= `cocoPoints`), `World.rocketPoints`,
`World.MOODS` (`['sunny','breezy','rain','rainbow']`), `CR.WindModel`.

**States / phases.** `menu → intro (2.5 s) → round [rise → play → (aim) → flight → collect → (rise → play → …) → finale] → roundDone
(0.4 s) → wipe → … → talk → levelDone (3.6 s) → … → sessionDone`; plus phase **`bounce`** after a wrong landing. `interactive` = state
`round` && phase `play`. Every phase has a safety exit (rise 4 s, flight T + 1 s, bounce 4 s, collect 7 s, finale 16 s).
- **rise**: islands of the flight rise out of the water (§4), `rise` events; when all rest AND the rocket is in the pouch (+ 0.3 s first
  flight / 0.15 s later) → `ask` / `next` → play.
- **play**: the child pulls the slingshot (§3) or taps an island (Bobo's judged tap: right → `right` + phase `aim`; wrong → wobble, `wrong`).
- **aim** (tap path, 1.0 s): the band pulls itself back towards the island (0.5 s), `aimPts` shown, holds, then launch.
- **flight**: the ballistic flight (§5), ends exactly at T: `dock` (right) or a wrong landing → phase `bounce`.
- **collect**: hold 0.15 s → `flag` (the flag springs up) + the thing hops 0.45·itemH → countSel counts / animals show the home badge 1 s →
  the thing flies to the next map stamp (0.55 s, `garland {slot}`), the island shrinks to a sandbar (0.4 s, `stone`), the rocket flies
  home (`home`, then `pouch`); 0.2 s into the home flight the next flight's islands start rising (phase `rise`). After the last flight
  the finale waits for the stamp, the sandbar and the rocket in the pouch.
- **finale**: §6. **bounce**: 0.4 s on the wrong island, `bounce`, 0.9 s arc home, `pouch` → play (+ the pending miss hint).

## 3. The slingshot (DESIGN §5.2)
`w.sling = {grab, px, py (the rocket's offset from rest = the pull, spring-followed), tx, ty (the finger's target pull), aimId (the snapped
island | null), snapped 0..1, stretch 0..1 (|p| / maxPull), pouch {x, y} (the band's pouch point), attached (the rocket is in the pouch),
wob (the band's wobble spring, kicked on release / landing / plop), power, auto (tap path target)}`; twins `_ppx _ppy _ppouchX _ppouchY
_pwob _pstretch _psnapped`.
- **Grab**: in play, a press on the rocket box, within 70 px of its centre, or within 120 px when not on an island body → `grab`. The
  grab point keeps the rocket's current offset (no jump). Outside play a press on the rocket = `bobo` (poke on release, `busy`).
- **Pull**: target pull = finger − grab point, ≤ maxPull 150 and the pulled rocket (nozzle at pad + p) on screen (± ½ rocketW + 6,
  ≥ ins.top + rocketH + 10, ≤ H − ins.bottom − 10), shortened ALONG its direction. The rocket follows with a spring ω 26, ζ 0.7 (≈ 3 %
  overshoot), its nose leans towards the launch direction (the aimed arc's start velocity × 0.8, ≤ 1.1 rad, × min(1, |p| / 60)).
- **Aim help**: d = −p; candidates = this flight's tappable, unvisited islands whose bearing from the pad is within the age's cone
  (±70° age 3, ±40° age 4, ±32° 5+) of d — the smallest angle wins, the target's counting `aimFavor`° and the snapped one's
  `aimHold`° smaller (+5° cone stickiness); none → the same test with +p (a forwards drag), only when exactly one island is in that
  cone; assist armed → the target. `aimChange {id}` on every change (null too). `w.aimPts` = 18 points of the ballistic arc from
  the rocket to the aimed `landPt`, or (nothing aimed, |p| ≥ 12) a short arc into the water (reach 140 + 2.2·|p| along d, apex 60).
  `isle.aim` 0..1 = the aimed island's halo; `w.aimSnap` = `sling.snapped` (gold dots).
- **Release** (`pointerUp`): |p| ≥ 36 and aimed → `right` + `launch` (right island / assist) or `launch {wrong: true}` (a wrong island);
  |p| ≥ 36, nothing aimed → `plop` (springs back, a drip ring where the arc pointed, a soft press: counts towards the 3-press hint and the
  assist, never a miss); |p| < 36 → springs back + `slingHint` (+ `pokeBobo` when it was a quick tap). `pointerCancel`, a resize or
  leaving play mid-pull → springs back, no event.
- **slingHint**: `w.hintHand = {drag: true, id, from (the pouch), to (pullFor(target)), x, y, press, alpha, T 4 s}`: a 2 s cycle —
  onto the rocket, press, drag back to `to`, let go, fade. Vanishes when the child grabs. (The miss / idle hint is Bobo's tap hand
  `{drag: false}` on the glowing island; tapping it still works.)
- **Band**: while attached the pouch = the rocket's centre; on release the pouch gets 0.6 × the launch velocity and becomes a free spring
  (ω 30, ζ 0.14, ≤ 70 px from rest) → a twang that rings out; `wob` (ω 18, ζ 0.18) kicked 1 on release, 0.6 on a pouch landing.

## 4. Layout (`computeLayout`, DESIGN §2) — as Bobo's (bubble / hud / play / home / pad / S search) with:
| field | landscape | portrait |
|---|---|---|
| `canopyY` (the shoreline) | H − ins.bottom − 70 | home.y0 + 30 |
| `horizonY` | round(sky.y0 + 0.26·(canopyY − sky.y0)) | same |
| `sea` | {x0: 0, y0: horizonY, x1: W, y1: canopyY} (islands only in `sky.x0..x1`) | same |
| `pad` (nozzle bottom in the pouch) | (ins.left + 150·homeW/272, H − ins.bottom − 70) | (ins.left + 170, H − ins.bottom − 80) |
| `sling {lx, ly, rx, ry, postY}` | pad.x ∓ 70, pad.y − 120; postY pad.y + 30 | same |
| `pouch` | (pad.x, pad.y − rocketLc) = the rocket's centre of mass at rest | same |
| `slingBox` | (posts ± 14 ∪ the rocket in the pouch) + 40 — islands keep `obst` (30) from it; `platformBox` = alias | same |
| `map {x0, y0, x1, y1}` | x0 ins.left + 14, y0 play.y0 + 6, 220 (≤ homeW − 18) × 150; phones 250 × 170 | on the beach: x1 W − ins.right − 14, y0 canopyY + 18 (§0.1) |
| `slots[j]` (stamp centres) | 4 points from map.x0 + ½·stampD + 6 to map.x1 − ½·stampD − 6 (5 steps, the 5th = `mapX`, the X), y alternating 0.66·h / 0.36·h | same |
| `stampD` = `lanternW` = `lanternH` | 44 (phones 52) | same |
| `mapBox` (= `vineBox`) | map ± 12 | same; `vine = {x, y0, y1}` = the map's centre line (alias) |
| `perch` | CanopyArt.toucanPerch(L) or the left post tip | same |
| `lane` (= `liana`) `{x0, x1, y}` | CanopyArt.gibbonLiana(L) or sky.x0..x1 at horizonY + 0.45·(canopyY − horizonY) | same |
| `maxPull` | 150 | same |

**Island footprints**: `isleFoot` = x ± 0.5·S, from y − itemH (its thing) to y + 0.30·S (foam ring); `stoneFoot` = the sandbar at 0.6
incl. the flag (y − 0.55·s … y + 0.30·s). **Homes** (`roundHomes` / `isleHomes`): 16 px grid; top centres in [horizonY + seaTop, …],
footprints above canopyY − canopy, clear of the bubble / HUD / hudKeep (keep), map (vine), perch, slingBox (obst), this round's
sandbars (obst), hit circles `gap` apart, footprints never overlapping, **bearings ≥ `bear`° apart**; every flight starts at the pad;
flight length 200–1000 px preferred, ≥ 150 px hard. Levels: strict {keep 40, edge 40, canopy 6, seaTop 50, map 40, obst 30, gap 20, bear 12}
→ relax 1 {24, 24, 2, 36, 24, 14, 10, 7} → relax 2 {10, 12, 0, 20, 10, 4, 0, 0}. Unit test, 10 890 flights (11 viewports × 5 ages × m 2–3
× the age's biggest k × 30 seeds): **strict 98.1 %** (with the itemH floor; 99.3 % before), length kept 97.5 %; lowest 720 × 960 (iPad 4:3 portrait) ages 5–7 83 %,
960 × 720 age 5 94 % — never overlapping anything. S per age 3–7: iPhone P 218/218/196/184/184, iPhone L 190/190/176/160/160, iPad L
172/154/140/142/142, iPad P 172/160/140/140/140; `fits = false` (S 140) on 720 × 960 (all), 960 × 720 (4–7), 720 × 1036 (5–7).

## 5. Islands + the ballistic flight
**Islands** `w.isles[]`: rise from fully submerged (`riseDepth` = itemH + 0.3·S + 10 below rest) in 0.7 s with a back-out ease (c1 1.3,
≈ 4 % overshoot), a ripple ring at the start and when the top breaks the surface (`_broke`), water drops pour off the sides; then bob on
the waves ± 3 px at 0.36–0.44 Hz with a roll ± 0.025 rad a quarter period behind; sink in 0.6 s (ease-in to riseDepth, fade over the
last 40 %, bubbles, a ring). Springs: dip ω 12 ζ 0.3 (right 3 px, dock 9 px, early squish 2 px), wob ω 9 ζ 0.25 (tilt 0.12·wob),
wig ω 16 ζ 0.22, **flag** ω 11 ζ 0.4 (0 → 1 with ≈ 10 % overshoot). Sandbar: scale 1 → 0.6 (smoothstep 0.4 s), bob → ± 2 px, keeps the flag.
**`planBallistic(S, E, L, cfg, o)`**: x(τ) = S.x + vx·τ, y(τ) = S.y + vy0·τ + ½·g·τ² (constant g per flight). Apex y_a = min(higher end −
110, chord middle − 50); if above the ceiling play.y0 + 30 the ceiling wins (but stays ≥ 4 px above both ends). Wall time T = clamp(0.75 +
L/900, 0.9, 1.7) s; puff-brake: over the last 0.15 s dτ/dt falls 1 → 0.2, so the parabola lasts Tp = T − 0.15·0.8/2. Long flights
(L > 500 px) spin once (360°, smoothstep over 0.55 s centred on the apex, in the travel direction). → `{S, E, T, Tp, vx, vy0, g, ta, apexY,
L, aim[18], spin}`. **Exact dock**: position = parabola(τ) + (landPt_now − landPt_at_launch)·smoothstep(τ/Tp) → err 0 (≤ 2 px tested);
after a resize mid-flight it re-plans from where it is to the island's NEW home landing point with the remaining time (≥ 0.5 s, apex 40).
Nose: §0.4, spring ω 16 ζ 0.75. Thrust 0.8 → 0.18 (cream puffs + 30 % bubbles every 0.04 s), brake 0.9 (fanned puffs). Trail: a point
every 16 px (right flights only). **Dock**: squash 0.16 (ω 16 ζ 0.35), island dip, a splash at its waterline on the landing side, 2
ripples (0.45→0.8·S, 0.3→0.95·S), 5 drops; the others sink. **Home / bounce**: planBallistic to the pad, T clamp(0.8 + L/1500, 0.8, 1.2)
(bounce 0.9), apex 70 (bounce 90), no spin → `pouch`: squash 0.1, band wob.

## 6. Finale, wipe
`w.finale = {t, phase 'spark'|'route'|'loop'|'burst', stop, n, lit 0..1, x 0..1 (the route to the X), sparkX, sparkY, treasure}`, twins
`_plit _px _psparkX _psparkY`. 0.2 s lead, then per stop j (0.4 s) a spark runs along trail j (pouch → island j), `trail[j].lit` 0 → 1;
reaching the island: `isle.flash = 1`, stamp j glows + pops, `count {i: j+1, n, camp, finale, stop: j, id, x, y (stamp), sx, sy}`. Then
the route draws on (`finale.x` 0 → 1, 0.7 s) → `treasure {x, y = mapX}`; 0.2 s → `finaleLift`, `planLoop` from the pouch (a true circle
r 70–90 over the lagoon, `loop`), back into the pouch → `homeLand` + `pouch {kind 'loop'}`, 0.1 s → `fireworks {n 40, x, y = mapX, lx,
ly = the lagoon centre}`, 0.45 s → `roundDone`. Finale ≈ 0.2 + 0.4·k + 0.9 + loop 1.6–2.8 + 0.55 ≈ 4.4 s. **Wipe** 1.3 s: `w.wipe = {t,
dir, mood, weather, swapped}`, dir = from the open sea to the beach (landscape {−1, 0}, portrait {0, 1}); swap at 0.5, rise from 0.75.

## 7. `CR.CONFIG` (all tunable via `new CR.World({config})`)
| group | values |
|---|---|
| flow | as Bobo: roundsPerLevel 4, chapterTimeLimit 75 s (≥ 3 rounds), hard 72 s (≥ 2), roundLongCut 70 s, shortBudget [∞, 22, 40, 56], intro 2.5, levelDone 3.6 |
| slingshot | grabR 120, grabCore 70, pullMin 36, tapTime 0.35, maxPull 150, pullEdge 10, pullOmega 26 / pullZeta 0.7, aimCone {3: 70, 4: 40, 5–7: 32}°, aimKeep 5°, aimFavor {3: 8, 4: 8, 5: 6, 6: 5, 7: 5}°, aimHold 4°, mercyDeg 8°, pullLean 0.8 (≤ 1.1), bandOmega 30 / bandZeta 0.14 / bandMax 70, wobOmegaB 18 / wobZetaB 0.18, twangWob 1, landWob 0.6, pullForK 0.7, plopReach [140, 2.2], aimTime 1.0, aimPull 0.5, aimPtsN 18, aimFade 0.3 |
| flight | apexHigh 110, apexChord 50, arcTop 30, flightT0 0.75 + L / flightTK 900 in [0.9, 1.7], brakeTime 0.15, brakeK 0.2, uprightTime 0.45, spinMinL 500, spinTime 0.55, rotOmega 16, rotZeta 0.75, noseMax 1.3, homeT [0.8, 1.2] (+ L/1500), homeApex 70, homeRiseAt 0.2, bounceHold 0.4, bounceT 0.9, bounceApex 90, puffEvery 0.04, trailStep 16, dockSq 0.16 |
| islands | itemMin 100 (phone portrait 110), riseTime 0.7, riseBack 1.3, riseDeepK 0.3, bobAmp 3 (sandbar 2), bobHz 0.36–0.44, swayAmp 0.025, stoneScale 0.6, landSideK 0.42, isleUnderK 0.30, waterK 0.10, sinkTime 0.6, flagOmega 11 / flagZeta 0.4 |
| water fx | rippleCap 24, splashCap 6, rippleLife 1.1, splashLife 0.5 |
| collect / finale | as Bobo (hold 0.15, hop 0.45·itemH, count 0.45 + 0.4 s, badge 1 s, flyer 0.55 s); stamp pop ω 14 ζ 0.35; finaleStep 0.4, routeTime 0.7, routeHold 0.2, loop r 70–90 / 760 px/s / 1.6–2.8 s; wipe 1.3 (swap 0.5, rise 0.75) |
| help | as Bobo (hint after 2 misses / 3 soft presses, assist after 4, idle 12 s × 1.5 ≤ 30 s, …) + slingHintCycle 2.0, slingHintTime 4.0 |
| surprises | parrot as Bobo's toucan (in 1.2 s, perch 10 s, tap: hop 14 px + call); dolphin: gibbonHop 0.7 s, gibbonHopH 80, ≤ 280 px per hop (2–3 hops), peek 8 s (bob ± 4 px, sub 0.45), tap: a flip hop (70 px, 0.8 s, 360°), splash + ring at every entry, box 130 × 106 ≥ 20 px from every island; fish: 10–14 (radius 10–14 px), swim 10 s (Lissajous, springs ω 3.2), little jumps every 1.2–3.5 s (34 px, 0.5 s, a ring), tap: a leap into a heart above the spot (1.5 s) and back (splash) |
| wind | breeze [4, 10, 7, 3] px/s², gustMood 1 (breezy), gusts 40–60 px/s² every 5–8 s, 1.5 s |

## 8. Render contract (what render.js reads; use `_p*` + `alpha` for moving values)
Draw order (DESIGN §7): sky → sun → rainbow → clouds → far → mid → `CanopyArt.drawSea` → **ripples** (`w.ripples[] {x, y, r, a}` + weather
`rainRipples`, `IsleArt.drawRipple`) → back particles → **trail** (`w.trail[] {pts, lit, _plit, to, flight}` → `drawTrail`; spark at
`finale.sparkX/Y` while `phase === 'spark'`) → **sandbars + islands** back-to-front by y → **splashes** (`w.splashes[] {x, y, s, k 0..1,
_pk}` → `drawSplash(ctx, x, y, s, k)`) → `drawCanopy` (beach) → **map** (`drawVine(ctx, layout.map, {lit: finale ? (finale.phase === 'spark' ?
finale.lit : 1) : 0, x: finale.x, slots, mapX, t, rain})` + stamps `w.garland[] {thing, slot, x, y (stamp centre), pop (_ppop), glow
(_pglow)}` → `drawLantern(ctx, thing, layout.stampD·pop, {glow, pop, t})`) → **slingshot back** (`drawPlatform(ctx, layout, {pouch:
sling.pouch})`) → parrot / dolphin / fish → flyer → **aim arc** (`w.aimPts[18]`, `w.aimAlpha`, `snapped: w.aimSnap`) → puffs (`kind 'puff'|
'spark'|'bubble'|'drop'` → `drawPuff`) → rocket (flame → rocket_back → Coco → rocket_front; as Bobo, sizes from `layout.rocketS / boboS`) →
**slingshot front** (only while `sling.attached`: `drawSlingFront(ctx, layout, {pouch, stretch, wob})`; when detached draw the band to
the free `sling.pouch` in the back pass, it twangs) → hint hand (`w.hintHand`, `drag` true = the pull demo) → front particles → fx →
**wave** (`w.wipe {t, dir}` → `drawWave(ctx, layout, t, dir)`) → banner.
- **Islands** (skip `hidden` / `gone`): `translate(x, y) → rotate(rot) → scale(scale)` → `drawIsle(ctx, S, {seed, sub, rise, dip, wob, gold,
  glow: max(glow, flash), active, aim, stone, flag, alpha, rain: ambient.rain, t})`. `x, y` = the sand top centre with EVERY motion in it
  (incl. the rise/sink offset — `sub` (≥ 0) tells the art how far it is still under the FIXED waterline at y − sub + 0.10·S·scale).
  `rot` = roll + 0.12·wob. Fields: `state` hidden | rise | rest | sink | gone | docked | stone, `rise`, `sub`, `dip`, `wob`, `gold`, `glow`,
  `active`, `aim` (the pull halo), `alpha`, `scale` (1 → 0.6), `stone` 0..1, `flag` 0..1.3 (spring), `flash`, `count`, `badge`, `side`.
  Twins `_px _py _prot _prise _psub _pdip _pwob _pgold _palpha _pscale _pstone _pflag _paim _pthingHop _pthingS _pthingA _pwig _pactive`.
  The thing: as Bobo (`translate(0, −thingHop) → rotate(wig)` → `drawThing(ctx, thing, itemH·thingS, {alpha: alpha·thingA, count})`).
- **Rocket** `w.rocket {x, y (nozzle), rot, sx, sy, hop, thrust, scarf, state parked|pull|aim|fly|brake|docked|home|loop, kind
  (flight|home|bounce|loop|null), on, top, noseX, noseY, cx, cy (the centre = grab point), speed, vx, vy}`, twins as Bobo + `_pcx _pcy`.
  Coco `w.bobo` (= `w.coco`) frames as Bobo (`look` while pulled / aiming / flying).
- **Parrot** `w.toucan {x, y (feet), a, face (art faces LEFT), flap, call, hop, frame 'parrot'|'parrot_call', state in|perch|out}`.
- **Dolphin** `w.gibbon {x, y (body centre), rot (along its hop, signed by face), flip (rad, a tap's somersault), face ±1 (art faces RIGHT),
  a, sub 0..1 (1 = under water at the waterline `wl`), wl, frame 'dolphin'|'dolphin_flip', state in|peek|out, spot {x, y}}`, twins
  `_px _py _prot _pflip _psub` (`bx, by` = x, y kept).
- **Fish** `w.fireflies {x, y (school centre), wl (waterline), state in|swarm|heart|out, a, flies [{x, y, dy (a little jump: draw at
  y + dy), r (body half-length 10–14 logical px: draw ≈ 2·r long, opaque with an outline — QA visual P2-1), a, rot, face ±1 (art faces RIGHT), air 0|1 (out of the water: full alpha)}]}`, twins `_px _py _pdy`.
- **Hint hand** `w.hintHand {x, y, press, alpha, drag, from?, to?}` → `drawHintHand`.

## 9. Events (`drainEvents()`; every event except session / talkAsk / talkResult / levelDone / sessionDone has `x, y` on screen)
| event | fields (x, y) | main.js should |
|---|---|---|
| `level` | `{level, topic, weather, mood}` | `weather.setWeather(weather)`, banner, `weather.N` |
| `round`, `ask`, `next`, `right` (+ `sling`), `count`, `homeBadge`, `idle`, `hint`, `assistArmed`, `assist`, `squish`, `soft`, `talk*`, `levelDone`, `sessionDone`, `toucan(Tap)`, `gibbon(Tap)`, `fireflies(Tap)` | as Bobo | as Bobo (new names in the lines) |
| `rise` | `{id, flight, i, cx, cy}` (cx, cy = where it breaks the surface) | bubbly whoosh; `weather.burst(cx, cy, {kind: 'splash', n: 6})` |
| `grab` | (the rocket's centre) | band creak starts (pitch with `sling.stretch`) |
| `aimChange` | `{id \| null}` (the island / the pad) | aim tick when id ≠ null |
| `aim` | `{id, angle, pull}` (the nozzle) — tap path only | `liftoff[]` countdown; the band pulls itself |
| `launch` | `{id, flight, power 0..1, tap, wrong, dur}` (the release point) | TWANG + whoosh (`twang[]` at most on a pull) |
| `dock` | `{id, flight, k, err, time, dur, tx, ty, wx, wy (the waterline)}` — right islands only | splash + pomf, the name line |
| `wrong` | as Bobo + `landed` (true = a slingshot release landed on it) | blub-wobble + `sayWrong` |
| `bounce` | (the wrong island) | boing (+ rarely `bounce[]`) |
| `plop` | (where the arc pointed) | plop + `sling.plop[]` |
| `slingHint` | `{id, from, to}` (the pouch) | `sling.hint[]` ("Pull me back… and let go!") |
| `sink` | `{id}` | glug |
| `flag` | `{id}` (the flag) | pop (+ rarely `flag[]`) |
| `stone` | `{id, sandbar: true}` | — |
| `garland` | `{id, slot, thing, stamp: true}` (the stamp centre) | thunk + ding, `sayLantern` → the stamp line |
| `home` | `{dur}` (the island) | whee (+ rarely `home[]`) |
| `pouch` | `{kind 'home'|'bounce'|'loop', err}` (the pad) | soft thud + band wobble sound |
| `finale` | `{n, lanterns, stamps}` | `finale[]` ("Look at our map!") |
| `count` (finale) | `{i, n, camp, finale, stop, id, x, y (stamp), sx, sy}` | pip + `sayCountUp(n, 'stamps')` once |
| `treasure` | (the X) | sparkle chime + `treasure[]` |
| `finaleLift`, `loop`, `homeLand` | as Bobo | whoosh / whee / pomf |
| `fireworks` | `{n, lx, ly}` (x, y = the X; lx, ly = the lagoon centre) | `weather.burst(x, y, {kind: 'bubbles', n: 24})` + `{kind: 'shells', n: 16}` |
| `roundDone` | `{round, stars, misses, assisted, lanterns, stamps}` | stars fly to the HUD |
| `wipe` | `{mood, weather, dir}` | wave whoosh, `weather.wipeParticles(dir)` |
| `pokeBobo` | as Bobo | giggle (+ the question in play) |

## 10. `CR.Weather` (DESIGN §5.3)
`new CR.Weather({width, height, seed, layout, weather})`, `windSource = world`, `resize(W, H, layout)` (horizonY + canopyY = the sea band),
`setWeather(i, {instant})` (0 sunny, 1 breezy, 2 rain, 3 rainbow; 2.5 s crossfade), `setParty(on)`, `update(dt)` (1/60 steps),
`burst(x, y, {kind: 'stars'|'sparkle'|'confetti'|'bubbles'|'shells'|'splash'|'leaves'|'petals'|'dots', n, color})` (`'fireflies'` →
bubbles + shells), `wipeParticles(dir)` (≈ 60: foam bubbles + the mood's sprite), `wind`, `gust`, `rainRipples[] {x, y, r, a}` (≤ 14, on
the sea only). `ambient {skyTop, skyMid, skyBottom, seaNear, seaFar, tint, light, sunX, sunY, sunA (× 1 − 0.9·rain), rays, dark (0 / 0 /
0.14 / 0), wind 0..1, windPx, windSigned, gust, rain 0..1 (follows the crossfade), rainbow 0..1 (fades in over 3 s), party, mood, moodIndex,
env, envFrom, envMix; moonA / stars / night / mist = 0}`. Skies: sunny #A9D8F2 → #E6F4F7, breezy #9CCBE4 → #DCEFF2, rain #8E9DAE → #B9C4CE,
rainbow #A7D5EE → #F1F0E2; seas (near / far): #8FD3D1 / #5FB0BC, #88CCCB / #5AA8B6, #8FB5B6 / #7FA9AE, #93D6D2 / #62B3BE. Clouds 2 / 5
(× 3.2 speed) / 6 `cloud_rain` / 3. Particles (Bobo's schema: `type/sprite, x, y, size, rot, alpha, layer, kind, color, flipX?, sy?`):
sunny glints on the sea + petals + motes; breezy blown leaves + petals + whitecap spray (`dot`, hops more in gusts); rain streaks
(`drop`, `sy` 1.6, slanted by the wind) → rings on the sea; rainbow glints + bubbles + last drops; party stars + confetti + bubbles. Cap 120
(+ 60 sweep). Sprites: `mote sparkle star leaf petal drop bubble confetti_a confetti_b dot shell`.

## 11. Bot (`CR.Bot`, DESIGN §5.4)
Through `pointerDown/Move/Up` only. Picks the target with p = skill (always with a tap hint / the assist), else another island; then with
p = `sling` (0.5) pulls: presses the rocket's centre ± 12 px, slides in 4–8 moves (1/30 s apart) to a point opposite the island's
bearing ± 15°, 60–140 px, lets go after 0.05–0.2 s — but when the arc snapped to another island (± 15° vs islands ≥ 12° apart) it first
slides on to `pullFor` with p = `correct` (0.5 + 0.5·skill; a skill-1 bot always does: 3★ every round), as a child watching the golden
arc would; else taps (Bobo's). `stats {taps, pulls, fixes, plops, right, wrong, …}`.

## 12. Playtest numbers (`hs_playtest.js --n 60 --ages 3,4,5,6,7 --models typical,slow3,sling,short,tapper,spammer`, 1 500 sessions,
1/30 s frames through the real input API on 5 viewports, EN / VI alternating; child models in `tests/sim/lib.js`: a pull = grab ± 25 px,
direction ± N(0, 24/20/16/14/12°) by age, 55–130 px; at the end of the slide it corrects a mis-snap with p = 0.5/0.6/0.7/0.75/0.8)
**Every model, every age: 0 failed, 0 stuck states, 0 NaN, 0 off screen, 0 docks / pouch landings > 2 px (max 0.000), 0 flights outside
0.9–1.7 s, 0 "2 misses without a hint", 0 rounds > 120 s (slow3 max 117 s).**

| model | age | session min mean (p90) | chapter s mean [p10–p90] | round s | first right s | flight s | stars 3/2/1 % | wrong / round (landings %) | hint rounds % |
|---|---|---|---|---|---|---|---|---|---|
| typical (½ pull) | 3 | 6.6 (7.1) | 95.3 [81–108] | 31.2 | 9.1 | 1.42 | 44 / 33 / 22 | 0.86 (49) | 23 |
| **typical** | **4** | **6.4 (6.7)** | **92.2 [82–104]** | 28.7 | 7.6 | 1.42 | 62 / 27 / 11 | 0.53 (58) | 11 |
| typical | 5–7 | 6.2–6.5 (≤ 6.8) | 89–94 | 27–30 | 6.0–6.8 | 1.42 | 64–74 / 22–27 / 5–9 | 0.31–0.47 | 5–9 |
| sling (pulls only) | 3 / 4 / 5–7 | 6.7 / 6.6 / 6.3–6.5 | 97 / 95 / 91–94 | 33 / 30 / 28–30 | 10.6 / 9.1 / 6.9–7.8 | 1.42 | 42 / 56 / 62–68 (3★) | 1.01 / 0.69 / 0.40–0.54 (≈ 98) | 30 / 19 / 6–12 |
| short (pulls too short) | 3–7 | 6.3–6.6 | 91–96 | 28–34 | 7.0–10.6 | 1.40 | 43–74 (3★) | 0.34–1.01 | 7–31; demo hand 0.19–0.24 / round |
| slow3 | 3–7 | 7.1–7.9 (≤ 8.6) | 103–114 | 42–50 | 15–16 | 1.42 | 24–33 (3★) | 1.2–1.6 | 37–51 |
| tapper | 3–7 | 6.4–6.9 | 92–99 | 32–37 | 8.8–9.1 | 1.42 | 5–20 (3★) | 1.1–2.2 | 75–93 (assist 60–84 %) |
| spammer | 3–7 | 5.8–6.2 | 84–90 | 25–27 | 4.9–5.6 | 1.42 | 8–24 (3★) | 1.0–2.0 | 50–75 |

- Targets met: a typical 4-year-old's chapter 92 s (60–100 s), session 6.4 min (p90 6.7, ≤ 8 min). Most chapters end after 3 rounds by
  the 75 s rule (cut 95–100 %; rounds are ≈ 3 s longer than Bobo's: the rocket flies home after each landing) — the playtester may tune
  shortBudget / chapterTimeLimit.
- **The slingshot costs stars**: a slingshot-only 4-year-old misses 0.69 / round (3★ 56 %), a tapper of the same skill ≈ 0.4; ≈ 98 % of
  a sling child's misses are wrong LANDINGS (aim noise vs islands 12–45° apart, corrected only 60 % of the time). The aim cone does not
  help there (the nearest angle wins). If the playtester finds it too harsh: count a wrong landing as a soft press instead of a miss,
  or raise `relax[0].bear` on wide screens only. The tap path stays as precise as Bobo's.
- Surprises ≈ 30 % of rounds (parrot / dolphin / fish ≈ 1.6 : 1.6 : 1), a typical child taps ≈ 65 %.
