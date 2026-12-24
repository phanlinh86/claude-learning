# Ember's Aurora Hop — mechanics (the numbers and why)

Source of truth: `game/js/world.js` (`EAH.CONFIG`, `EAH.DIFFICULTY`, `EAH.PLATS`). Contract: `DESIGN.md` §5.
Tests: `node tests/unit/run.js` (34 tests, about 15 s; `--stats` adds a bot sweep, +70 s). Scratch sims in `tests/sim/`
(`playtest.js` + `summ.js` the high-speed playtest with human-like models, `bot.js` survival sweep, `kid.js` naive-child
model, `gen.js` / `variety.js` generator stats, `reach.js` the reach table below, `why.js` splash traces).

Forked from `frog-rain-song`: the hop physics, the fair gap generator, the seal (ex-mushroom) aim, the splash/heart loop are
the same. **The wind is gone** (no gusts, no drift, no `windAt`); the twist is **day and night**.

## 1. Frame of reference
- Stage 960×540, y down. Water surface `waterY` 488. Ember's home `frogX` 280. `frog.y` is the **feet**; the body circle
  (r 30, notes only) is 40 px above the feet.
- The land scrolls left at `scrollSpeed`. A hop's **reach** is the distance travelled *relative to the land*:
  `reach = scroll × airtime` (calm air, no drift). Everything in the generator is expressed in that relative frame.
- Fixed 1/120 s sub-steps (at most 9 px of fall per step). Landing is a *crossing* test (feet were above the top last
  step, are at/below it now, falling, within `halfW + footSlack`), so no fall speed can tunnel through a top.

## 2. The hop
| | Easy | Normal | Hard | Why |
|---|---|---|---|---|
| gravity px/s² | 1400 | 2000 | 2200 | snappy cartoon arc; Easy floaty so a child sees it coming |
| hopV px/s → rise | 700 → 175 px | 800 → 160 px | 860 → 168 px | tall enough to reach an ice pillar from an ice block |
| apex / same-level airtime | 0.50 / 1.00 s | 0.40 / 0.80 s | 0.39 / 0.77 s | |
| hopV2 (wing flap) → rise | 540 → 104 | 620 → 96 | 660 → 99 | a smaller "oops" save, never a second full hop |
| mushV (seal bounce) → rise | 860 → 264 | 1000 → 250 | 1080 → 265 | a big joyful boing (≈1 s air) |
| rescueV (out of the water) | 900 | 1050 | 1120 | high enough to be aimed at a platform ahead |
| maxFall px/s | 900 | 1100 | 1200 | |
| coyote / buffer s | 0.15 / 0.18 | 0.10 / 0.12 | 0.08 / 0.10 | kids tap late (coyote) and early (buffer) |
| footSlack px | 14 | 8 | 8 | |
| scroll px/s (planet 1) | 135 | 235 | 260 | +3 % (Easy) / +5 % per planet, +8 % per round (cap 4 rounds; Hard 3, see §5) |

- vy is **set** on a hop, so every tap feels identical.
- **Coyote:** within `coyote` s after walking off an edge, a tap is a full ground hop. Later, a tap is the double hop.
- **Buffer:** a tap while falling with a platform top under the feet that will be reached within `buffer` s is stored and
  hops on landing (it is *not* spent as a double hop). A tap after the double hop is also buffered.
- **Wing flap:** the double hop sets `frog.flapT = 0`; `frog.state = 'flap'` while `flapT < flapTime` (0.3 s) and she is
  still in that flight (it ends earlier if she lands). The renderer adds the snow puffs (`weather.flap(x, y)`).
  `flapT` keeps counting in the air and is 9 when it does not apply.
- **Standing:** Ember rides the platform; her screen x eases back to FROG_X (`groundReturn` 1.5/s, at most 50 px/s).
  In the air x only moves during an aimed flight (seal bounce / rescue: FROG_X ± `aimRoom` 240); otherwise
  vx is 0 and a clamp keeps her within FROG_X ± `airRoom` 60. Neither clamp ever snaps her.
- **Juice:** `frog.squash` spring (4 Hz, ζ 0.4): ≈0.8 on a hard landing, ≈1.1 stretch on a hop; `crouch` pose for 0.12 s
  after landing; tilt eased toward `vy / tiltVyFull × 0.32 rad`; a dizzy wobble during the rescue boing.
- **Ice floe (`pad`):** landing kicks a sink spring (2.2 Hz, ζ 0.28; ≈ 6–9 px dip, clamped 9), a 3 px dip while she
  sits, a 1.5 px idle bob. Feet follow `plat.top` exactly. **Seal (`mush`):** belly spring (4.5 Hz, ζ 0.3) → `plat.squash` 0…1.

## 3. Reach (relative px, calm air; `node tests/sim/reach.js`)
| | speed px/s | air s same level | reach same level | +80 up | −110 down | night reveal `visNight / speed` |
|---|---|---|---|---|---|---|
| Easy planet 1 / fastest | 135 / 194 | 1.00 | 135 / 194 | 117 / 168 | 153 / 221 | 3.56 / 2.47 s |
| Normal planet 1 / fastest | 235 / 357 | 0.80 | 188 / 285 | 159 / 241 | 215 / 327 | 1.83 / 1.21 s |
| Hard planet 1 / fastest | 260 / 371 | 0.77 | 201 / 287 | 173 / 247 | 232 / 331 | 1.54 / 1.08 s |

## 4. Generator (fairness by construction, verified by simulation)
Platforms (`EAH.PLATS`, DESIGN §4): pad 482, stone 452, bed 418, bucket 404, mush 388, pot 372, potTall 320 (top y);
walkable half-widths 60 / 52 / 148 / 44 / 56 / 48 / 48.

For each new platform B after A the generator takes the scroll speed of A's planet and of B's (if B starts a new one),
computes the single-hop airtime with the world's own integrator (`_reach`, cached) and `D = speed × t`. Hopping from point
p on A lands at p + D, so the hop points that land on B (with `landMargin` 10 px) are
`[max(A_L, B_L + m − D), min(A_R, B_R − m − D)]`. Requiring that interval to be at least `win × speed` long gives a
linear range for the water G = B_L − A_R:

    D + m + win − 2·hA − 2·hB  ≤  G  ≤  D − m − win

| window (s of tapping time) | Easy | Normal | Hard |
|---|---|---|---|
| `winCalm` (planet 1) | 0.36 | 0.28 | 0.22 |
| × (1 − `winZoneStep` · planet) | −4 % / planet | −6 % / planet (planet 4: 0.23) | −6 % / planet (0.18) |
| first seconds + first gap of each planet `winEasy` | 0.60 | 0.45 | 0.35 |

(On a platform narrower than the window, the window is 90 % of the platform.) Why the per-planet shrink: without the
wind every planet would feel the same; now each planet's windows tighten a little on top of its +5 % speed.

Extra rules:
- **Rise:** B may be at most `rise − riseMargin 28` px above A.
- **Chain:** the generator tracks the **earliest possible landing** on each platform (`plat.early`) and also requires
  `B_R − m − D ≥ earliest landing on A + win` — a careful player (and the bot) always has a window.
- **Easy edge-safe** (`edgeSafe` 0.05 s): a hop at the very edge, or 0.05 s into coyote time, never overshoots B.
  The naive-child model (taps 0.34 s early … 0.04 s late, no prediction) has **zero** splashes on planet 1 over 25 seeds
  (unit test); one who taps up to 0.5 s early and double-taps half the time: 0.13 splashes per planet (5 hearts).
- **Fair reveal** (§5): `B_L − p_last ≤ vis − minReveal · speed − revealPad`.
- **Seals are aimed:** the auto bounce (and the rescue boing) gets a small `vx` (≤ `aimVxMax` 220 px/s) so it lands in the
  **front** part of the next platform (`aimFront`), leaving the most time for the next tap. The generator only counts on
  70 % of that correction (`aimUse`) from any landing point on the seal. No seal follows a seal.
- Water `gapMin`…`gapMax`: Easy 34–130, Normal 40–180, Hard 46–210 px (Normal/Hard +10 px vs the fork: calm air allows it).
- If the drawn kind does not fit it tries two more draws, the planet's other kinds, then bed / stone / pad / bucket. If
  still nothing fits (≈ 1 in 2 800 gaps: a slow rising step into a faster planet on Easy) a **relaxed** pass drops only the
  edge-safe and chain rules (window and reveal kept). `w.genFallbacks` counts those; `w.revealMiss` counts any platform
  placed without the reveal rule (0 in every test).
- **Kinds per planet:** moon `bed 3, stone 3, pad 1.5, bucket 1` (low); glacier `pad 4, stone 2, bed 1.5, bucket 0.6`
  (floes); aurora `pot 3, mush 2, potTall 1.5, bucket 1.5, bed 1, stone 1`; star all seven. **Easy has its own table** (playtest 2026-12-24, walking off a floe splashes in 0.09 s, before
  coyote time can help): moon `bed 5, stone 3, pad 1, bucket 1`, glacier `pad 3, stone 2, bed 2, bucket 0.6`. Run start (first 3 s):
  `bed 2, stone 1`. The first platform after a planet change is a snowbank with the `winEasy` window.
  Snowbank share (Normal, moon / glacier / aurora / star): ≈ 43 / 10 / 10 / 16 % in round 1. At night in later rounds the
  reveal rule pushes toward wide platforms (Hard Starlight ≈ 67 % snowbanks): the dark is harder because you see less, so
  the land gets kinder in what it asks.
- **Start:** Ember sits 14 px from the left edge of the start snowbank; the first tap starts the scroll and the hop lands on
  the same snowbank.
- **Notes:** 60 % of gaps carry 1–3 notes on the hop arc launched from the middle of the window; 25 % of beds / buckets /
  pots carry a walk-through note; every seal carries 2 notes high on its bounce. Pickup = body 30 + note 22 + `noteForgive`
  (Easy 10, Normal 6, Hard 3). Notes bob 4 px and sway ±0.18 rad. `note.src` keeps the source (tests re-fly the arc).

Verified by `generator: every gap …` (≈2 800 gaps re-flown by simulation, 3 difficulties × 4 seeds × 4.5 planets;
smallest window 0.217 s), the seal-aim test, the notes test and the two fair-reveal tests.

## 5. Day and night (the twist)
`w.day = { light, phase, cyc, sunX, sunY, moonX, moonY, vis, dark }`, recomputed every playing step.

**Curve.** Each planet has `dayZone[zone] = { len, start }`: `cyc = start + levelT / len` (0 sunrise, 0.25 noon, 0.5 sunset,
0.75 midnight). `light = ½ + ¼·u·(3 − u²)` with `u = clamp(dayShape 1.8 · sin 2π·cyc, −1, 1)`: C¹-smooth, a flat full
day and a flat full night (each ≈ 31 % of a turn) joined by soft dusk/dawn ramps (≈ 19 % each).

| planet | len s | start cyc | turns in 60 s | light range | ends | night s (light < 0.35) |
|---|---|---|---|---|---|---|
| 0 Snowball Moon | 146 (Hard 140) | 0.08 | 0.41 | 0.58–1 (Hard 0.43–1) | dusk | 0 |
| 1 Glacier | 60 | 0.49 | 1.0 | 0–1 | dusk | 28 |
| 2 Aurora | 40 | 0.49 | 1.5 | 0–1 (two nights) | dawn | 37 |
| 3 Starlight | 109 | 0.47 | 0.55 | 0–0.74 | dawn | 51 (one long night) |

Moon → Glacier → Aurora are continuous (each starts where the last ended, cyc 0.49). Aurora ends at dawn, Starlight starts at
dusk, and Starlight's dawn meets the Moon's morning on the next round: across **every** planet change the old planet's
curve (continued past its end) **blends** into the new one over `dayBlend` 4 s (smoothstep), so the light never jumps
(tested: ≤ 0.004 per 1/120 s step everywhere). `gotoLevel` (debug) snaps instead.

**Phases** `day` (light ≥ `dayLight` 0.8) / `night` (light < `nightGlow` 0.35) / `dusk` (between, falling) / `dawn`
(between, rising), with 0.03 hysteresis and a direction that only flips on a clear trend: no flicker (every phase lasts
≥ 1.5 s; the fast Aurora dusk is ≈ 2 s). Each change emits `dusk | night | dawn | day {phase, zone}`; entering night
counts `stats.nights`. Typical order per round: day → dusk → night → dawn → day → dusk → night → dawn → day → dusk →
night → dawn → dusk (Aurora→Starlight) → night → dawn.

**Sky discs.** Sun at `cyc`, moon at `cyc + 0.5`; altitude `a = sin 2π·c`. `x = 480 − 420·cos 2π·c` (rises at the left
x 60, noon x 480, sets at the right x 900); `y = 330 − 270·a` above the horizon (y 60…330), `330 − 1800·a` below it, so a
set disc drops off-screen within a few seconds (clamped at 700). During a planet blend a disc that would slide sideways
more than 40 px dips below the horizon instead (`sin(πk)` sink), so it sets and rises again rather than gliding across
the sky. `cyc` for the HUD dial blends along the shortest way round.

**Visibility.** `dark = darkMax 0.72 · (1 − light)` (the overlay strength). `vis = visNight + (visDay − visNight)·light`
(px ahead of Ember that are fully visible; the renderer's warm-glow radius): `visDay` 2000 (everything), `visNight`
Easy 480, Normal 430, Hard 400.

**Fair reveal.** *Every next platform is lit at least `minReveal` 1.0 s before the last tap that still reaches it.*
The last tap is `p_last = min(A_R + footSlack + coyote·speed, B_R − m − D)` (walking off the edge + coyote, or the last
hop point that still lands inside B). B's left edge enters the light when it is `vis` ahead of Ember, so the rule is

    B_L − p_last = max(G − footSlack − coyote·speed,  D + m − 2·hB)  ≤  vis − minReveal·speed − revealPad (10 px)

The generator evaluates `vis` with the planet's real future light (`_visMinAt`: the least light from 1.5 s before to
the moment Ember reaches A's edge) and treats it as one more bound on G and a filter on B's kind (a short platform
far below needs a long reach). Necessary condition, unit-tested for every difficulty at the loop cap:
`visNight / maxScrollSpeed ≥ minReveal` — Easy 2.22 s, Normal 1.21 s, Hard 1.08 s. Hard's round bonus is capped at 3
rounds (+24 %, 371 px/s) because at +32 % (395 px/s) even a snowbank after the minimum gap could not be lit 1 s ahead with
400 px of light. The simulation test (3 difficulties × round 1 and the loop cap × 2 seeds × 250 s, ≈ 2 600 platforms, ≈
1 200 at night) measures the real lead: shortest 1.025 s.

**Glowing notes.** A note spawned while `light < nightGlow` gets `glow: true` (it keeps it) and is worth `glowPoints` 2
(`note` event `{…, score: 2, glow: true}`; `stats.nightNotes`). Notes spawn ≈ 4 s before Ember reaches them, so the first
notes of a night are plain and the first notes after dawn still glow — a small reward for hopping through the dark.
About 45 % of the notes in a round glow.

## 6. Splash, hearts, scoring, pacing
- Feet reach the water while airborne → `splash {x, y, cost}`. Costs one heart unless `hurtT > 0`
  (`hurtTime` Easy 3.5, Normal 2.0, Hard 1.6 s). Ember boings up at `rescueV`, aimed at a platform ahead, taps ignored
  until she lands (`frog.rescue`, state `splash`).
- Hearts: Easy 5, Normal 3, Hard 3. One back every 10 / 60 / 80 notes. `lowHeart` when one is left.
- 0 hearts → `down`: she boings, a nap ice floe (`plat.nap`) drifts in under her, the land slows to a stop; asleep 1 s
  → `over` + `gameOver {score}` (failsafe 4 s).
- Score: note +1, glowing note +2, first landing on each platform +1 (`land.score` 1/0), planet without a costly splash
  +5 (`levelUp.bonus`). Measured (skill-1 bot, 10 min, 3 seeds): Easy ≈ 1 340 (585 notes, 267 glowing), Normal ≈ 1 840,
  Hard ≈ 1 760; ≈ 9 nights.
- Planets are 60 s; the clock keeps exact cadence across planets. After four planets the round restarts (`loop` + 1),
  8 % faster per round. Melody: `note.pitch = melodyIdx` (0…15, wraps), reset to 0 every planet.

## 7. Bot (`EAH.Bot`)
Each frame on the ground it asks `w.simulate` "where does a hop *now* land?" (world integrator, platforms shifted by the
forecast scroll). It hops when that is a platform ahead with an 8 px margin and the landing is already at ≥ −0.55 of its
half-width, or when the edge is < 0.07 s away, or when a note is on the arc. In the air it double-hops only if "no tap"
splashes and "double hop now" lands. **Plays fair:** at skill < 1 every plan passes `visX = frog.x + day.vis`, so platforms
whose left edge is outside the light do not exist for it (`simulate({visX})`); skill 1 sees everything. Skill < 1 also has a
reaction delay up to 0.22 s × (1 − skill), a sloppier landing preference, lapses and missed saves.

| median of 8 seeds, 10 min cap | skill 0.3 | 0.5 | 0.7 | 0.85 | 1 |
|---|---|---|---|---|---|
| Easy: survival / splashes | 600 s / 3 | 600 / 1 | 600 / 0 | 600 / 0 | 600 / 0 |
| Normal | 73 s / 4 | 90 / 4 | 600 / 5 | 600 / 1 | 600 / 0 |
| Hard | 48 s / 3 | 102 / 4 | 582 / 6 | 600 / 0 | 600 / 0 |

Skill 1 survives 10 minutes on every difficulty with zero splashes; the title demo (0.85, Easy) is clean. Giving the
skill-0.5 bot full vision changes nothing measurable (its losses are lapses on the glacier floes), so the reveal rule does
its job. Performance: 10 min of world ≈ 0.4 s, with the bot ≈ 0.8 s.

## 8. Playtest knobs
- Night too hard: raise `visNight` (also loosens the reveal bound → more variety at night) or shorten nights
  (`dayZone[z].len`, or a smaller `dayShape` = shorter flat night).
- Night not felt: lower `visNight` (keep `visNight / maxScrollSpeed ≥ 1`, the unit test guards it) or raise `darkMax`.
- Planets too similar: raise `winZoneStep`. Normal/Hard too hard: raise `winCalm` or lower `gapMax`.
- Hearts back too fast: raise `notesPerHeart` or lower `noteArcChance`. Easy too hard for a 4-year-old: raise `winCalm`,
  `edgeSafe` (more snowbanks) or `coyote`.


## Playtest tuning (2026-12-24, `docs/reports/playtest.md`)
Easy `scrollSpeed` 150 → 135, `hurtTime` 2.6 → 3.5, `notesPerHeart` 12 → 10, Easy-only `kinds` (fewer floes); Normal/Hard glacier
`pad 5 → 4, bed 1 → 1.5`. A slow 4-year-old model on Easy went from 119 s median survival (45 % clear planet 2) to the full 10 min
(96 %); bots at skill 1 unchanged, `revealMiss` 0. The nap floe on game over spawns at most 80 px ahead of Ember (so the game-over
card never covers her).
