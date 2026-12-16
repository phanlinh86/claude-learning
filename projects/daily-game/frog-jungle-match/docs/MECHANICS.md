# Mango's Firefly Match — mechanics and motion model

Code: `game/js/world.js` (MFM.CONFIG, MFM.DIFFICULTY, MFM.World), `weather.js`, `bot.js`, `rng.js`.
Tests: `node tests/unit/run.js` (41 tests, ≈ 5 s). Contract: `DESIGN.md` §5. Units: px on the 960×540 stage, seconds, radians, y down.

## 1. Simulation loop
- `update(dt)` adds `dt` to an accumulator and runs fixed sub-steps of **1/120 s** (at most 240 per call, so a tab-out never freezes the page). `alpha = leftover / step` ∈ [0,1).
- Mango, flyers and fireflies save `prevX/prevY` (+ `prevRot`, `prevSquash` for Mango, `prevRot` for flyers) at the **start** of each sub-step → the renderer draws `prev + (cur − prev)·alpha`. Lulu has `prevSquash`; cards `prevDealX/prevFlip/prevLift`.
- Randomness: `MFM.RNG(seed)` (mulberry32). Decks use the main stream; flyer spin/wobble use `rng.fork('fx')`; fireflies use `rng.fork('ff')`, so neither ever changes the boards. Same seed + same taps on the same sub-steps → identical state and event stream (tested, including a night with fireflies).
- Step order: cards → phase rules → sky → fireflies → flyers → Mango → Lulu.

## 2. Board, cards, rules (unchanged from the fork)
- Layout: `h = min(124, (392 − 12·(rows−1))/rows)`, aspect 0.86 (square when h < 100). Spring 4×3 → 105×122 cards; the others 89×89. Hit test grows each card by 6 px.
- Deal (0.55 s slide per card, column stagger 0.07 s, 9 px overshoot), flip (0.22 s eased, 6 px lift), wrong-pair wiggle (damped 7 Hz sine, ±10 px), missLock (a 3rd tap closes a wrong pair only after missLock s), match pop (0.5 s) — as before.
- Every card has `glimpse` (0..1, 0 by default) — see §5.
- Score: match **10**, **+5 moonlight bonus** when `dark ≥ 0.3` at the match (`match.night = true`, `stats.nightMatches++`). `+matchBonus` s per match (capped at timeLimit). A miss with two never-seen cards is free; a **costly** miss (one card seen before — by a flip, the peek does not count, **a firefly glimpse does**) costs `missTime` s (never below 0.5 s left from a miss alone) and the season is no longer perfect; Mango does an oops hop. Clear: `round(5 × ceil(timeLeft) × accuracy) + 50 if perfect`, accuracy = min(1, pairs / pair-attempts). `hurry` once at 10 s, `tick {s}` at 5…1.
- `apples` counts apples in the basket this game (+2 per match; `match.apples`). The shield system, `eggs`, `braveBonus`, Sora and Puffle are gone.

## 3. Mango — true ballistic hops
**Every tap in `playing`** sends Mango hopping to the card: target `(card.cx + 0.30·card.w·side, card.y + card.h − 10)` — on the card's bottom edge, on the side he comes from (`side = −1` if he is left of the card centre), so he never covers the apple centre. `dir` (+1 right / −1 left) is set at take-off when |dx| > 4.

**Arc** (`MFM._hopArc`), gravity **g = 3000 px/s²** (cartoon gravity: a real 5 cm frog at this scale would be ≈ 16 000 px/s², far too fast for a child to follow):
1. `T₀ = clamp(0.26 + dist/1500, 0.3, 0.6)` s (100 px ≈ 0.33 s, 500 px ≈ 0.59 s).
2. `vy₀ = dy/T₀ − ½gT₀`; apex `Yₐ = fy − vy₀²/2g` if the apex falls inside the hop.
3. The apex must be **≥ 18 px above the higher end** (a real arc, never a straight drop or a lift-and-slam) and **not above y = 96** (HUD). If either fails, the apex is fixed at the limit and T is derived from it: `T = (√(2g(fy − Yₐ)) + √(2g(ty − Yₐ)))/g`.
4. `vx = dx/T`, `vy₀ = dy/T − ½gT` → lands exactly at the target at t = T.

Over all start/target pairs on the four boards: T 0.30 / 0.46 / 0.60 s (min/median/max), apex 18–135 px above the higher end, landing speed 330–1400 px/s.

**Integration**: each sub-step `x += vx·dt; y += vy·dt + ½g·dt²; vy += g·dt` (velocity Verlet — exact for constant gravity, so the integrated path *is* the parabola; tested to 1e-6 px and y'' = g). The last, partial sub-step snaps onto the target (`land {x, y, v}` with v = |vy| at T). A tap mid-hop starts a fresh arc from the current point (tested).

**Tilt** `rot` (in Mango's facing frame; renderer: `scale(dir,1)` then `rotate(rot)`): in the air it follows `clamp(0.6·atan2(vy, |vx| + 220), ±0.5)` with a 14 s⁻¹ first-order response (nose up rising, down falling; the +220 px/s softening keeps a hop straight up from flipping ±0.5); on the ground it eases back to 0 at 10 s⁻¹.

**Squash** (−0.25…0.25, + = wider/shorter, about the feet): damped spring `s'' = −320·s − 2·0.3·√320·s'` (ω ≈ 17.9 rad/s ≈ 2.8 Hz, ≈ 2 bounces). Take-off: `s' −= 2.4` (stretch ≈ −0.1). Landing: `s' += 0.0045·v` (≈ 0.1 at a typical 600 px/s, clamped at 0.25 for the long drops).

**States**: `sit` → `hop` (travel) → `sit`. `happy` on a match: a **30 px joy hop in place** (T ≈ 0.28 s), face kept 0.9 s. `oops` on a costly miss: a **16 px startled hop**, 0.8 s. If a mood arrives mid-hop it waits for the landing (≤ 0.8 s). **Home**: no tap for `homeIdle` 3 s (or outside `playing`) → hop back to HOME (120, 222). **Clear**: a joy hop every 0.8 s through the celebration. **Over**: hop home, then `sleep`. `m.hop = { fx, fy, tx, ty, T, t, vy0, apexY, kind }` while airborne (kind `hop | happy | oops`), else `null`. Events: `hop {x, y, tx, ty}`, `land {x, y, v}`; `stats.hops`.

## 4. Flyers (matched apples → Lulu's basket) and Lulu
Exact ballistic solution with g = 1100 px/s² (floaty): the apex is chosen first — 70 px above the higher of start / BASKET but never above y = 96, always ≥ 12 px above the start; then `vy₀ = −√(2g(y₀ − apex))`, `T = (−vy₀ + √(vy₀² + 2gΔy))/g`, `vx = Δx/T`. Flight 0.71–0.92 s; lands exactly at BASKET (92, 322) at t = T. The twin leaves 0.12 s later.
- **Spin**: `rot = spin·t + A·(1 − 0.45·t/T)·sin(ωt)`, spin 1.6–3.0 rad/s **in the direction of travel** (a tossed apple rolls forward), A = 0.08–0.15 rad wobble at 2.2–3 Hz (the stem makes it uneven). ≈ ¼–½ turn per flight; starts at 0 (upright on the card).
- Landing: `appleLand {kind, x, y}`, Lulu `eat` 0.45 s (`eaten++`), squash kick `+1.2 s⁻¹`.
- **Lulu squash**: `s'' = −260·s − 2·0.22·√260·s'` (≈ 2.6 Hz, ≈ 3 jiggles), clamped ±0.12, peak ≈ 0.07 per apple. States `idle | eat | happy (clear) | sleep (over)`.

## 5. The twist: day → night
- **Sun**: target `= clamp(1 − timeLeft/timeLimit, 0, 1)` in `playing` / `clear`, `0` in `deal`/`peek` (every season starts in the morning), `1` in `over`. `sun01` follows first-order at **1.5 s⁻¹** — the sky lags the clock by < 0.01, and a time bonus visibly lifts the sun over ≈ 1 s instead of jumping (tested: per-step change < 0.002).
- **Darkness**: `dark = 0.62 · smoothstep(0.45, 0.85, sun01)` (sun01 0.55 → 0.10, 0.61 → 0.22, 0.65 → 0.30, 0.80 → 0.59). 0.62 max keeps every card readable. `tod`: `morning` < 0.3 ≤ `afternoon` < 0.55 ≤ `sunset` < 0.8 ≤ `night`.
- **Events**, once per level each, only in `playing`: `sunset` when sun01 crosses 0.55 upward; `night` when dark crosses 0.3 ("Fireflies are out!"). `sunrise {s, d01}` on a time bonus when `d01 = s/timeLimit ≥ 0.01` and `sun01 ≥ 0.3` (see deviations).
- **Moonlight bonus**: dark ≥ 0.3 → +5 per match.
- `w.setTimeLeft(s[, instant])` (testing): clamps to 0..timeLimit, re-arms `hurry`; `instant` also snaps the sky.

### Fireflies
- Active in `playing` while `dark ≥ 0.22`; every `fireflyEvery` s ±25 % (Easy 2.5, Normal 4, Hard 6) a new one comes if fewer than **3** are out. It enters from the left/right edge (y 90–420) or the top (x over the board), outside the board.
- **Target**: a face-down card that is fully closed, not wiggling, not open and not already targeted. With p = 0.6 it picks an **unseen card whose twin is seen** (the glimpse completes a pair — most helpful), else any candidate (measured share ≈ 0.7 when such cards exist).
- **Flight**: desired velocity = toward the landing point at `min(160, √(2·260·dist))` px/s (constant-deceleration braking → it lands softly in finite time) plus a sideways sine wander 45 px/s at 0.6 Hz that fades within 60 px; the velocity follows the desired one first-order at 6 s⁻¹ (curvy, never snaps). Lands within 3 px on the card's top-centre (`y = card.y + 0.2·h`), with a 1.5 px breathing bob.
- **Glimpse**: rises 0 → 1 over 0.25 s, holds `glimpseHold` (Easy 1.8, Normal 1.4, Hard 1.0 s), falls over 0.35 s; then the firefly leaves. At glimpse ≥ 0.5: `card.seen = true`, `glimpse {id, x, y}`, `stats.glimpses++`. A card without a resting firefly fades its glimpse at 1/0.35 s⁻¹.
- **Leaves** (state `leave`, `card = −1`, flies off the nearest side/top at 190 px/s and is removed off-screen) when: its glimpse ends, its card is tapped (at once, in `tap()`), the card stops being face-down, the phase leaves `playing`, a new level loads, or day returns (`dark < 0.17`, hysteresis 0.05).
- `w.fireflies[] = { id, x, y, prevX, prevY, vx, vy, card, state: 'come'|'rest'|'leave', t, ph, lx, ly, ex, ey }`; `getState().fireflies` = count.

## 6. Bot
Sees a card when `flip ≥ 0.5` **or `glimpse ≥ 0.5`** (a glimpse is real information). Each sighting is kept for good with probability `skill`, else forgotten after 1–4 s; good memories slip at (1 − skill)·3 %/s. Strategy: known pair first; else an unknown card, then its known twin or another unknown. Delay 0.25 s (skill 1) … 1.4 s (skill 0) ± 20 %.

## 7. Difficulty and balance
| | time [spring, summer, autumn, winter] s | matchBonus | missTime | missDelay | missLock | peek (6 pairs) + per extra pair | next year | fireflyEvery | glimpseHold |
|---|---|---|---|---|---|---|---|---|---|
| **easy** | 145, 220, 295, 370 | 6 s | 1.5 s | 1.0 s | 1.0 s | 2.5 s + 0.25 s | ×0.9 (min 0.75) | 2.5 s | 1.8 s |
| **normal** | 70, 95, 120, 145 | 1.5 s | 2 s | 0.8 s | 0.6 s | 1.8 s + 0.15 s | ×0.75 (min 0.6) | 4 s | 1.4 s |
| **hard** | 22, 28, 35, 42 | 1 s | 3 s | 0.6 s | 0.45 s | 1.2 s + 0.10 s | ×0.85 (min 0.6) | 6 s | 1.0 s |

Clocks are unchanged from the fork (the shield is gone, but night now *helps*: fireflies give free information and matches score more).
Quick sim (Easy, 40 seeds, bot with a fixed tap delay; clear % per season of year 1 / average highest sun01 / % of cleared seasons that reached night / glimpses per season):
- 4-year-old (skill 0.3, ≈ 2 s per tap): **100/100/100/100 %**, sun 0.18/0.25/0.24/0.26 — it rarely gets dark: an average child finishes Spring with ≥ 50 % of the clock left (unit test: 20/20 clear, ≤ 46 % of the clock used).
- Struggling 4-year-old (skill 0.15, ≈ 2.5 s per tap): 100/95/88/83 %, sun 0.47/0.67/0.72/0.73, night in 33/63/71/76 % of seasons, 2–11 glimpses per season — the night and its fireflies arrive exactly for the child who needs help.
- Tighter Easy clocks (e.g. 80/120/160/200, matchBonus 4) would show the night to most children (sun ≈ 0.36–0.57) while the average child still clears 100 %, but the struggling child drops to 78/43/23/5 % — so Easy keeps its generous clock. On Normal a typical child reaches sunset/night in most seasons.

## 8. Weather (`MFM.Weather`)
Cap **260** particles (ambience ≤ ≈ 110; a burst evicts the oldest ambient particle when full). `setLevel(s)` fades the old season out over 1.5 s while the new one trickles in (`instant` refills at once). Sprites: `petal, butterfly, raindrop, splash, leaf, mist, firefly, sparkle, spark` + procedural `confetti`.
- **Petals (spring) / leaves (autumn)** — a pendulum under a falling pivot: the pivot relaxes to a terminal speed (petals 16–34, leaves 24–44 px/s; drag 3 s⁻¹) and drifts with the wind; `φ = φmax·sin(ωt + ph)` with `ω = √(140/L)` (L = 9–22 px petals, 18–40 px leaves → 1.6–3.4 s per swing pair), bob at `(px + L sin φ, py + L cos φ)` — it **swoops up at each end of the swing**, like a real falling leaf — and `rot = −φ` (the blade lies along the arc's tangent; leaves +0.3 rad). `flipX = cos(tumble·t)` (|flipX| ≥ 0.2) gives the 3-D flutter (petals faster). Depth: outside layer smaller/slower, room layer bigger/faster.
- **Butterflies** (spring, 1 outside + 1 room): Lissajous wander drifting 16–26 px/s, `flipX = facing × (0.25 + 0.75|cos(π·f·t)|)` (4 Hz wing beat), −2 px lift per downstroke.
- **Rain** (summer), 2 depth layers at terminal speed: far (outside, 60 drops, 4–6 px, 380–470 px/s, alpha 0.3–0.45), near (room, 26 drops, 7–10 px, 640–780 px/s, alpha 0.5–0.7). A slow gusting wind `−40 + 28 sin(2πt/23) + 14 sin(2πt/9.3 + 1.1)` px/s (× 1.0 far / 1.6 near, ±12 per drop) slants them; `rot = atan2(−vx, vy)` so each streak lies along its velocity. Near drops reaching y 474 make a **crown splash** (55 %) at y 477–482 (front layer, 0.25–0.35 s: widens 0.6 → 1.2, fades).
- **Mist** (winter): big soft puffs (outside 110–190 px, alpha 0.22–0.38; room 150–240 px, alpha 0.12–0.22) drifting right at 5–16 px/s with a slow 4–10 px bob and breathing alpha; plus 6 dew **sparkles** twinkling (sin²) on the fern bank.
- **Ambient fireflies** (all seasons): `setDark(d)` → `n01 = clamp((d − 0.12)/0.4)`; count = round(14·n01) outside + round(8·n01) room (none in daylight), trickling in at 3/s and fading out over 1.5 s. Lazy loops (heading turns by a slow sine; steered back into their band), 10–26 px/s; **slow blink** `0.15 + 0.85·max(0, sin(2πft))²`, f = 0.2–0.45 Hz, alpha × (0.35 + 0.65·n01).
- **Bursts**: `sparkle` (radial 80–220 px/s, drag 4.5 s⁻¹, grow-then-shrink), `spark` (150–380 px/s, drag 3.2 s⁻¹ + gravity 600), `confetti` (up 260–560 px/s, gravity 520 + quadratic drag → ~60 px/s flutter, tumbling), `splash` (a crown + n water droplets thrown up 140–300 px/s in a ±55° fan, gravity 900, drag 1.2, each rotated along its velocity, 0.5–0.8 s), `leafpuff` (n leaves puffed out 80–200 px/s biased up, drag 3.5 s⁻¹ vs gravity 160 → a ≈ 46 px/s flutter down with an 18–30 px/s sway, spin decaying, tumbling, 1–1.6 s).
- **`steam(x, y)`** = a mist puff: 2–3 `mist` blobs 26–40 px (room layer), rising 15–28 px/s with light drag, drifting right 10–18 px/s, growing ×1.6–2.0, alpha ≤ 0.5, 2.5–3.5 s.
- `setVents(list)` is kept for compatibility (none by default): each vent puffs `steam` every 2.6–4.6 s.
