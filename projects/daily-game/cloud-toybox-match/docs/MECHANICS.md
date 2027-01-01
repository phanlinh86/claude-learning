# Nimbi's Toybox Tunes — mechanics and motion model

Code: `game/js/world.js` (NTT.CONFIG, NTT.DIFFICULTY, NTT.ZONES, NTT.World), `weather.js`, `bot.js`, `rng.js`.
Tests: `node tests/unit/run.js` (37 tests, ≈ 4 s). Sim: `node tests/sim/run.js`, `node tests/sim/playtest.js checks`.
Contract: `DESIGN.md` §5. Units: px on the 960×540 stage, seconds, radians, y down.
Internal names are kept from the fork: `mango` = Nimbi, `lulu` = Tinka, `apples`/`flyers` = notes, `season` = zone index.

## 1. Simulation loop
- `update(dt)` adds `dt` to an accumulator and runs fixed sub-steps of **1/120 s** (at most 240 per call, so a tab-out never freezes the page). `alpha = leftover / step` ∈ [0,1).
- Nimbi and flyers save `prevX/prevY/prevRot` (+ `prevSquash` for Nimbi) at the **start** of each sub-step; cards save `prevDealY/prevDealRot/prevFlip/prevLift`; Tinka `prevSquash`. The renderer draws `prev + (cur − prev)·alpha`.
- Randomness: `NTT.RNG(seed)` (mulberry32). Decks use the main stream; flyer spin/wobble and the deal tilt use `rng.fork('fx')`, so they never change the boards. Same seed + same taps on the same sub-steps → identical state and event stream (tested over all four zones, with chords).
- Step order: cards (deal fall, flip, wiggle, pop) → phase rules → flyers → Nimbi → Tinka.
- Day/night and fireflies from the fork are **gone** (`sun01`, `dark`, `tod`, `fireflies`, glimpses, moonlight bonus, events `sunset/night/sunrise/glimpse`). `card.glimpse` stays as a constant `0` so old renderer paths never read `undefined`.

## 2. The twist: gravity per zone
`NTT.ZONES = [shelf 1.0 'normal', blocks 0.7 'floaty', plush 1.3 'heavy', treasure 0.5 'moon']`. At every level load `w.grav`, `w.gravLabel`, `w.zone` (key) are set and the events `deal {level, season}` then `gravity {g, label, zone, season}` are emitted. The chest loop keeps each zone's gravity.

One multiplier drives everything that falls:

| | base g (px/s²) | × grav | what changes |
|---|---|---|---|
| Nimbi's hops | `hopG` 3000 | 3000 / 2100 / 3900 / 1500 | hop time × grav^−0.6, height × grav^−0.2 |
| flying notes | `flyG` 1100 | 1100 / 770 / 1430 / 550 | apex rise 70·grav^−0.5 px, flights 0.8–1.0 / 1.05–1.25 / 0.7–0.85 / 1.3–1.55 s |
| the falling deal | `dealG` 3000 | 3000 / 2100 / 3900 / 1500 | 1.03 / 1.20 / 0.97 / 1.47 s deal (boards 4×3 / 4×4 / 5×4 / 6×4) |
| weather (ambient + bursts) | see §8 | `Weather.setGravity(w.grav)` | block / spark fall ∝ G, feather & confetti terminal speed ∝ √G |

Why grav^−0.6 for the hop time: for a fixed flight time T the apex height of a hop is g·T²/8. Scaling T by grav^−0.5 would keep the height identical in every zone (only slower); grav^−0.6 makes floaty hops **slower and a bit higher** (height × grav^−0.2: moon +15 %) and heavy hops **quicker and lower** (−5 %), which reads as "floaty" / "heavy" to a child. The HUD clamp and `hopTMax` 0.85 s keep the moon hops from dragging.

## 3. Board, cards, rules
- Layout (unchanged from the fork): `h = min(124, (392 − 12·(rows−1))/rows)`, aspect 0.86 (square when h < 100). 4×3 → 105×122 cards; the others 89×89. Hit test grows each card by 6 px.
- **Deal = falling cards** (`_stepDeal`). Each card starts with its bottom edge `dealAbove` 24 px above the top of the screen (`dealY = −(y + h + 24)`, i.e. −170 … −492 px), tilted `dealRot` = ±0.04–0.1 rad. Release order: left column first (0.04 s per column) and **bottom row first** (0.04 s per row), so the pile builds up from the bottom and no card ever falls onto a card that is already resting. Each card is dropped with `dealV0` 250 px/s and falls under `g = dealG·grav` (velocity Verlet: an exact parabola, tested y'' = g). Impact when `dealY` reaches 0: the contact speed is computed exactly as `√(v² + 2g·(0 − y))` (independent of the step), the card is put on its slot and bounces back at **restitution 0.28** (first bounce ≈ 40 px high in every zone — a lower g also means a slower impact — second ≈ 3 px). The third impact settles it (`dealBounces` 2: at most two visible bounces, finite settle). The tilt is held while falling and from the first impact on relaxes on a damped spring (`k` 500 s⁻², ζ 0.55: one small rock); below 0.002 rad with the card at rest it snaps to exactly 0 (`dealState 'done'`). `cardLand {id, x: cx, y: bottom edge, v}` fires on each card's first impact only (tested: once per card). The peek starts when **every** card is done. `dealX` is always 0. Taps are refused during the deal; the clock does not run.
- Flip (0.22 s eased, 6 px lift), wrong-pair wiggle (damped 7 Hz sine, ±10 px), missLock (a 3rd tap closes a wrong pair only after missLock s), match pop (0.5 s) — as in the fork.
- Score: match **10**. **Chord bonus**: when a pair is judged a match while any note of an earlier match is still flying or waiting to leave (`notesInAir() = flyers + pending > 0`), it scores **+5** (`chordBonus`) and gives **+0.5 s** (`chordTime`) on top of `matchBonus`; `match.chord = true`, then event `chord {x, y, n}` with `n` = chords in a row (1, 2, …; reset by a non-chord match and on level load), `stats.chords++`. Chords need the second pair tapped within the first pair's flight (0.7–1.55 s), i.e. ≈ 0.6 s per tap: an expert bonus that the floaty and moon zones make easier (tested: flight time moon > floaty > normal > heavy).
- `+matchBonus` s per match (capped at timeLimit; `timeBonus {s}` = seconds really gained). A miss with two never-seen cards is free; a **costly** miss (a card seen before by a flip; the peek does not count) costs `missTime` s (never below 0.5 s left from a miss alone), the zone is no longer perfect and Nimbi does an oops hop. Clear: `round(clearPerSecond × ceil(timeLeft) × accuracy) + 50 if perfect` (clearPerSecond per difficulty: Easy 1, Normal 3, Hard 5 — playtest: at 5 the Easy time bonus was 78–92 % of the score), accuracy = min(1, pairs / pair-attempts). `hurry` once at 10 s, `tick {s}` at 5…1. `setTimeLeft(s)` clamps and re-arms hurry (a 2nd argument, the old sky snap, is ignored).
- `stats = { flips, matches, misses, brokenMisses, chords, hops, levelsCleared, perfectLevels, bestStreak, timeBonus, timeLost }`.

## 4. Nimbi — true ballistic bounces
**Every tap in `playing`** sends Nimbi to the card: target `(card.cx ± 0.30·card.w, card.y + card.h − 10)` on the side he comes from, so he never covers the note. `dir` is set at take-off when |dx| > 4.

**Arc** (`NTT._hopArc(cfg, fx, fy, tx, ty, rise, grav)`), `g = 3000·grav`:
1. `T₀ = min(0.85, clamp(0.26 + dist/1500, 0.3, 0.6) · grav^−0.6)`.
2. `vy₀ = dy/T₀ − ½gT₀`; apex `Yₐ = fy − vy₀²/2g` if inside the hop.
3. The apex must be **≥ 18 px above the higher end** and **not above y = 96** (HUD); if the start itself is already above 96 + 18 (a fast retarget high in the air) the apex is the start (he floats on, no extra climb — found by the sim: chained moon retargets used to climb into the HUD). If a limit applies, the apex is fixed and `T = (√(2g(fy − Yₐ)) + √(2g(ty − Yₐ)))/g`.
4. `vx = dx/T`, `vy₀ = dy/T − ½gT` → lands exactly at t = T.

Over all start/target pairs on each board, T (min–max): shelf **0.30–0.60 s**, blocks 0.37–0.74, plush 0.26–0.51, treasure **0.45–0.85 s**; landing speed 330–1315 / 275–1160 / 375–1590 / 230–995 px/s. The hop keeps the gravity it started with (`m.hop.g`).

**Integration**: `x += vx·dt; y += vy·dt + ½g·dt²; vy += g·dt` (velocity Verlet — exact for constant gravity; tested to 1e-6 px and y'' = g·grav in every zone). The last sub-step snaps onto the target (`land {x, y, v}`). A tap mid-hop starts a fresh arc from the current point.

**Tilt**: in the air `clamp(0.6·atan2(vy, |vx| + 220), ±0.5)` with a 14 s⁻¹ response; on the ground back to 0 at 10 s⁻¹.

**Squash — a cloud is softer than the frog**: `s'' = −200·s − 2·0.38·√200·s'` (ω ≈ 14.1 rad/s ≈ 2.3 Hz, frog 17.9; ζ 0.38, frog 0.3: a pillowy 1½ wobbles), clamp ±0.32 (frog 0.25). Take-off `s' −= 2.6` (stretch ≈ −0.13); landing `s' += 0.0055·v` (a 700 px/s landing peaks ≈ 0.19, the frog's 0.13; tested ≥ 1.2× the frog). Moon landings are slower, so their squash is gentler.

**States**: `sit → hop → sit`. `happy` on a match: a joy hop in place of `30·grav^−0.2` px (30 / 32 / 28.5 / 34.5 px, 0.28 / 0.35 / 0.24 / 0.43 s), face kept 0.9 s. `oops` on a costly miss: 16·grav^−0.2 px, 0.8 s. A mood arriving mid-hop waits for the landing (≤ 0.8 s). Home after 3 s without a tap (or outside `playing`); clear = a joy hop every 0.8 s; over = hop home, then `sleep`. `m.hop = { fx, fy, tx, ty, T, t, vy0, apexY, g, kind }` while airborne, else `null`.

## 5. Flyers (matched notes → Tinka) and Tinka
Exact ballistic solution with `g = 1100·grav`: apex first — `70/√grav` px above the higher of start / `BASKET` (92, 372), never above y = 96, always ≥ 12 px above the start; then `vy₀ = −√(2g(y₀ − apex))`, `T = (−vy₀ + √(vy₀² + 2gΔy))/g`, `vx = Δx/T`. Lands exactly at BASKET at t = T (tested y'' = flyG·grav in every zone). The twin leaves 0.12 s later.
- Spin `rot = spin·t + A·(1 − 0.45·t/T)·sin(ωt)`, spin 1.6–3.0 rad/s in the direction of travel, A 0.08–0.15 rad at 2.2–3 Hz. A moon flight spins longer (it lasts longer), like a real tossed object.
- Landing: `appleLand {kind, x, y}` (name kept), Tinka `eat` 0.45 s (`eaten++`), squash kick +1.2 s⁻¹. Tinka's spring `s'' = −260·s − 2·0.22·√260·s'`, clamp ±0.12. States `idle | eat | happy (clear) | sleep (over)`.

## 6. Bot
Sees a card only when `flip ≥ 0.5` (own flips, a wrong pair, the peek); the glimpse path is removed. Each sighting is kept for good with probability `skill`, else forgotten after 1–4 s; good memories slip at (1 − skill)·3 %/s. Strategy: known pair first; else an unknown card, then its known twin or another unknown. Delay 0.25 s (skill 1) … 1.4 s (skill 0) ± 20 %. (A skill-1 bot chords on 83–92 % of its matches.)

## 7. Difficulty and balance
| | time [shelf, blocks, plush, treasure] s | matchBonus | missTime | missDelay | missLock | peek (6 pairs) + per extra pair | next chest loop |
|---|---|---|---|---|---|---|---|
| **easy** | **240, 320, 400, 480** (fork 145/220/295/370) | **8 s** (fork 6) | **0.5 s** (playtest; was 1.5) | 1.0 s | 1.0 s | 2.5 s + 0.25 s | ×0.9 (min 0.75) |
| **normal** | 65, 90, 125, 155 | 1.5 s | 2 s | 0.8 s | 0.6 s | 1.8 s + 0.15 s | ×0.85 (min 0.7) |
| **hard** | 26, 34, 44, 54 | 1 s | 3 s | 0.6 s | 0.45 s | 1.2 s + 0.10 s | ×0.85 (min 0.6) |

Reasoning (sim `tests/sim/run.js`, 100 games per cell; human models from the fork: 4-year-old 2–2.5 s per tap, struggling 4-year-old 2–2.8 s with a weak memory, 6-year-old 1.2–2 s, casual adult 0.8–1.4 s):
- **The deal and the chord do not move the clocks.** The deal (≈ 1–1.5 s) happens before the clock starts. Chords need ≈ 0.6 s per tap; no child or casual-adult model ever made one (0 % of their matches), so `chordTime` only rewards expert play.
- **Easy needed more time because the night is gone.** In the fork the struggling child was rescued by the fireflies' free glimpses (100/95/88/83 % clear). Without them, with the fork's clocks: 4-year-old 97/95/95/93 %, struggling 4-year-old only **40 / 20 / 25 / 0 %**. Tried: 190/270/350/430 → 62 % shelf; + missTime 1 → 74 %; 240/320/400/480 + matchBonus 8 → **82 / 65 / 40 / 10 %** with missTime kept at the requirement's 1.5 s; 300/400/500/600 + 10 → 97 % but the clock is then meaningless (89 % left for the average child). Chosen: **240/320/400/480, +8 s per match**. Result: 4-year-old **100 / 99 / 100 / 100 %** (79/69/64/53 % of the clock left), 6-year-old 100 %, the struggling child clears the first zone 4 times in 5 (unit test: a 2 s-per-tap skill-0.3 kid clears Top Shelf 20/20 using ≤ 28 % of the clock). Easy scores are higher (a bigger clear bonus), which only compares within a difficulty.
- **Normal and Hard unchanged**: Normal 6-year-old 96/86/78/82 %, casual adult 100 % (≈ 76 % clock left); Hard casual adult 91/75/72/57 %, children ≈ 0 % (Hard is the adults' mode).
- `playtest.js checks`: missLock holds on all difficulties, 3.5 M random/invalid inputs with no broken invariant (incl. "card below its slot", "not settled after the deal", "Nimbi in the HUD"), 20-zone runs without errors, 1/60 s fast mode = 1/120 s exact, spam-tapping never out-scores a careful player (Easy spam p50 1962 vs casual adult 9105).

## 8. Weather (`NTT.Weather`)
Cap **260** (a burst evicts the oldest ambient particle when full; ambience waits). `setLevel(zone | key)` fades the old zone out over 1.5 s while the new one trickles in (`instant` refills at once). `setGravity(G)` = `w.grav`, applied live. Sprites: `mote, block, feather, fluff, star, note, sparkle, spark, confetti`. Layers `outside` (through the chest openings, y 90–310), `room`, `front`. Tested for 10 simulated minutes per zone with all bursts + 24-card deal puffs: ≤ 260 (typical game peak ≈ 160).
- **shelf — dust motes in the sunbeam** (26 outside, 14 room): almost weightless — velocity is a slow wander of two incommensurate sines per axis (4–11 px/s) plus a tiny settling speed 2–3.5·G px/s; twinkle `alpha × (0.35 + 0.65 sin²(2πft))`, f 0.15–0.45 Hz. They wrap sideways and re-enter at the top of their band.
- **blocks — tumbling toy blocks** (room every 2.2–4.2 s, far ones every 1.2–2.6 s) + 10 faint motes: free fall `g = 700·G` (far ×0.6 for perspective) with light drag 0.25 s⁻¹, spin 2–5 rad/s; ONE bounce on the floor line `y = 478 − size/2` with **restitution 0.35**, sideways friction ×0.7 and spin ×−0.5 (the floor torques it back); the next impact stops it, it rotates onto its nearest flat face (a block lies flat), rests 0.6 s and fades 0.6 s. Far blocks fall through the openings and vanish. Tested: one bounce, restitution 0.35 ± 0.03, never through the floor, a lower G falls slower.
- **plush — feathers + fluff**: a feather is a pendulum under a pivot that falls at terminal speed `v_t·√G` (quadratic drag, 14–30 px/s at G = 1) and drifts with a slow draught; `φ = φmax·sin(θ)`, `θ' = ω = √(140·G/L)` (integrated, so a gravity change bends smoothly), L 14–34 px; bob at `(px + L sin φ, py + L cos φ)` — it **swoops up at each end of the swing** — and `rot = −φ` (quill along the arc's tangent); `flipX = cos(tumble·t)` for the flutter. Fluff puffs wander like motes, settling 3–4·G px/s.
- **treasure — stars**: 22 glow-stars twinkle in place in the outside layer (`0.2 + 0.8 sin²`, 0.2–0.6 Hz); tiny stars drift down at `(5–16)·G` px/s (moon gravity ≈ 2.5–8 px/s) with a 6–14 px sway, spin and twinkle.
- **Bursts**: `sparkle` (radial 80–220 px/s, drag 4.5 s⁻¹, grow-then-shrink), `spark` (150–380 px/s, drag 3.2 s⁻¹ + gravity 600·G), `confetti` (up 260–560 px/s, gravity 520·G + quadratic drag, terminal ≈ 60·√G px/s flutter, tumbling), `dust` (motes thrown sideways 60–160 px/s, drag 5 s⁻¹, weak gravity 60·G, 0.5–0.9 s), `notes` (little notes float up 40–80 px/s, drag 1.2 s⁻¹ vs buoyancy → a slow rise, sway, 1.2–1.8 s, staggered 0.08 s, with a `color`).
- **`puff(x, y)`** (a card landing): 3 fluff blobs pushed out both ways along the board (70–130 px/s, drag 6 s⁻¹ → they travel ≈ 15–20 px), rising slightly, growing ×1.5, fading over 0.5–0.7 s.

## 9. Deviations from DESIGN.md
- `getState().flyers` is the **count** (as DESIGN says); the list is `w.flyers` (the renderer reads that).
- The `gravity` event also carries `season` (the zone index) next to `zone` (the key).
- Cards also carry `prevDealRot`, `dealState` (`'wait' | 'fall' | 'rest' | 'done'`), `dealT` (s until release), `dealV`, `dealDrop`, `dealHits`; `prevDealX` is a constant 0.
- `w.notesInAir()` and `w.chordStreak` (also in `getState()`) are extra.
- `CONFIG.BASKET` is now (92, 372) as in DESIGN §2 (the fork had y 322).


## After QA (2027-01-01)
- Playtest: Easy `missTime` 1.5 → 0.5 s (struggling 4-year-old Easy clear 80/62/44/7 % → 92/80/62/19 %), `clearPerSecond` per difficulty 1/3/5 (see `reports/playtest.md`).
- Functional/visual: the hop's minimum rise is `hopRiseMin / √grav` (moon 25 px, heavy 16 px), so floaty hops are visibly higher, not only slower; the 0.85 s cap still holds.
