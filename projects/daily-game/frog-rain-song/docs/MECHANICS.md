# Plink's Rain Song — mechanics (the numbers and why)

Source of truth: `game/js/world.js` (`PRS.CONFIG`, `PRS.DIFFICULTY`, `PRS.PLATS`). Contract: `DESIGN.md` §5.
Tests: `node tests/unit/run.js` (28 tests, about 12 s; `--stats` adds a bot sweep). Scratch sims in `tests/sim/`
(`bot.js` survival sweep, `kid.js` naive-child model, `gen.js` / `variety.js` generator stats, `reach.js` the table below).

## 1. Frame of reference
- Stage 960×540, y down. Puddle surface `waterY` 488. Plink's home `frogX` 280. `frog.y` is the **feet**; the body circle
  (r 30, notes only) is 40 px above the feet.
- The garden scrolls left at `scrollSpeed`. A hop's **reach** is the distance travelled *relative to the garden*:
  `reach = scroll × airtime + sideways drift`. Everything in the generator is expressed in that relative frame.
- Fixed 1/120 s sub-steps (at most 9 px of fall per step). Landing is a *crossing* test (feet were above the top last
  step, are at/below it now, falling, within `halfW + footSlack`), so no fall speed can tunnel through a top.

## 2. The hop
| | Easy | Normal | Hard | Why |
|---|---|---|---|---|
| gravity px/s² | 1400 | 2000 | 2200 | snappy cartoon arc; Easy floaty so a child sees it coming |
| hopV px/s → rise | 700 → 175 px | 800 → 160 px | 860 → 168 px | tall enough to reach a flowerpot from a stepping stone |
| apex / same-level airtime | 0.50 / 1.00 s | 0.40 / 0.80 s | 0.39 / 0.77 s | |
| hopV2 (double hop) → rise | 540 → 104 | 620 → 96 | 660 → 99 | a smaller "oops" save, never a second full hop |
| mushV (auto bounce) → rise | 860 → 264 | 1000 → 250 | 1080 → 265 | a big joyful boing (≈1 s air) |
| rescueV (out of a puddle) | 900 | 1050 | 1120 | high enough to be aimed at a platform ahead |
| maxFall px/s | 900 | 1100 | 1200 | |
| coyote / buffer s | 0.15 / 0.18 | 0.10 / 0.12 | 0.08 / 0.10 | kids tap late (coyote) and early (buffer) |
| footSlack px | 14 | 8 | 8 | |
| scroll px/s (gate) | 150 | 235 | 260 | +5 % per chapter (Easy +3 %), +8 % per round (cap 4 rounds) |

- vy is **set** on a hop, so every tap feels identical.
- **Coyote:** within `coyote` s after walking off an edge, a tap is a full ground hop. Later, a tap is the double hop.
- **Buffer:** a tap while falling with a platform top under the feet that will be reached within `buffer` s is stored and
  hops on landing (it is *not* spent as a double hop). A tap after the double hop is also buffered.
- **Standing:** Plink rides the platform; his screen x eases back to FROG_X (`groundReturn` 1.5/s, at most 50 px/s, i.e.
  ≤ 23 % of the scroll, so hop windows stay honest). Wind drift acts **only while airborne**; airborne x stays within
  FROG_X ± `windDriftMax` 60 (± `aimRoom` 240 during an aimed bounce). Neither clamp ever snaps him.
- **Juice:** `frog.squash` spring (4 Hz, ζ 0.4): ≈0.8 on a hard landing, ≈1.1 stretch on a hop; `crouch` pose for 0.12 s
  after landing; tilt eased toward `vy / tiltVyFull × 0.32 rad` (nose up rising, down falling, 0 standing); a dizzy wobble
  during the rescue boing.
- **Lily pad:** landing kicks a sink spring (2.2 Hz, ζ 0.28; ≈ impact × 0.012 → ≈ 6–9 px dip, clamped 9), a 3 px dip while
  he sits, a 1.5 px idle bob. Feet follow `plat.top` exactly. **Mushroom:** cap spring (4.5 Hz, ζ 0.3) → `plat.squash` 0…1.

## 3. Reach tables (relative px, gate scroll, wind held at full strength, patch strength)
Easy (gust strength × 0.6, side push 35 px/s²):

| wind | rise px | air s | drift px | reach same level | reach +80 up | reach −110 down |
|---|---|---|---|---|---|---|
| calm | 175 | 1.00 | 0 | 150 | 130 | 170 |
| fwd | 175 | 1.00 | 11 | 170 | 146 | 194 |
| back | 175 | 1.00 | −11 | 130 | 114 | 146 |
| up | 199 | 1.13 | 0 | 170 | 150 | 191 |
| down | 155 | 0.88 | 0 | 132 | 111 | 152 |

Normal:

| wind | rise px | air s | drift px | reach same level | reach +80 up | reach −110 down |
|---|---|---|---|---|---|---|
| calm | 160 | 0.80 | 0 | 176 | 149 | 202 |
| fwd | 160 | 0.80 | 23 | 216 | 179 | 252 |
| back | 160 | 0.80 | −23 | 136 | 118 | 152 |
| up | 200 | 0.99 | 0 | 218 | 194 | 246 |
| down | 131 | 0.65 | 0 | 143 | 116 | 169 |

Hard (gust strength × 1.15):

| wind | rise px | air s | drift px | reach same level | reach +80 up | reach −110 down |
|---|---|---|---|---|---|---|
| calm | 168 | 0.77 | 0 | 201 | 173 | 232 |
| fwd | 168 | 0.77 | 24 | 249 | 211 | 291 |
| back | 168 | 0.77 | −24 | 154 | 135 | 173 |
| up | 218 | 1.01 | 0 | 262 | 236 | 292 |
| down | 134 | 0.62 | 0 | 160 | 130 | 191 |

So a gust changes a hop by roughly ±20 % — enough to feel, small enough that every gap can be fair in every wind.

## 4. Generator (fairness by construction, verified by simulation)
Platforms (`PRS.PLATS`, from DESIGN §4): pad 482, stone 452, bed 418, bucket 404, mush 388, pot 372, potTall 320 (top y);
walkable half-widths 60 / 52 / 148 / 44 / 56 / 48 / 48.

For each new platform B after A the generator builds every **scenario** a hop over that puddle can meet:
the scroll speed of A's and B's chapter × {calm, each wind direction of those chapters at full strength}. For each it
computes the single-hop airtime and drift with the world's own integrator (`_reach`, cached) and `D = speed × mul × t + drift`.
Hopping from point p on A lands at p + D, so the hop points that land on B (with `landMargin` 10 px) are
`[max(A_L, B_L + m − D), min(A_R, B_R − m − D)]`. Requiring that interval to be at least `win × speed` long gives, per
scenario, a linear range for the puddle G = B_L − A_R:

    D + m + win − 2·hA − 2·hB  ≤  G  ≤  D − m − win

| window (s of tapping time) | Easy | Normal | Hard |
|---|---|---|---|
| calm `winCalm` | 0.36 | 0.25 | 0.20 |
| worst gust `winGust` | 0.20 | 0.12 | 0.10 |
| first seconds + first gap of each chapter `winEasy` (calm only: no gust can blow then) | 0.60 | 0.45 | 0.35 |

(On a platform narrower than the window, the window is 90 % of the platform.)

Extra rules:
- **Rise:** B may be at most `rise(worst wind) − riseMargin 28` px above A (a down gust lowers the rise).
- **Chain:** Plink cannot choose where he lands on B before he hops from A, so the generator tracks the **earliest
  possible landing** on each platform (`plat.early`, relative to its right edge) and also requires
  `B_R − m − D ≥ earliest landing on A + win` — a careful player (and the bot) always has a window, even in a tailwind.
- **Easy edge-safe** (`edgeSafe` 0.05 s): a hop at the very edge, or 0.05 s into coyote time, never overshoots B.
  Children tap late; with this, the naive-child model (taps 0.34 s early … 0.04 s late, no prediction) has **zero**
  splashes in chapter 1 over 40 seeds; one who taps up to 0.5 s early averages 0.45 splashes (5 hearts).
  (On Normal this rule would leave only beds, so judging *when* to hop is the Normal skill.)
- **Mushrooms are aimed:** the auto bounce (and the rescue boing) gets a small `vx` (≤ `aimVxMax` 220 px/s) computed by
  simulating the flight with the wind forecast (`windAt`, exact: a new gust always comes ≥ 1.5 s after its warning) so it
  lands in the **front** part of the next platform (`aimFront`: between −(halfW − 22) and −0.25·(halfW − 22) of its centre),
  leaving the most time for the next tap. The generator only counts on 70 % of that correction (`aimUse`) from any landing
  point on the cap. No mushroom follows a mushroom.
- Puddles `gapMin`…`gapMax`: Easy 34–130, Normal 40–170, Hard 46–200 px (sprites overhang the walkable top by ≈15 px).
- If the drawn kind does not fit it tries two more draws, the chapter's other kinds, then bed / stone / pad / bucket
  (never needed a hard fallback in testing).
- **Kinds per chapter:** gate `bed 3, stone 3, pad 1.5, bucket 1` (low); pond `pad 5, stone 2, bed 1, bucket 0.6`;
  patch `pot 3, mush 2, potTall 1.5, bucket 1.5, bed 1, stone 1`; night all seven. Run start (first 3 s): `bed 2, stone 1`.
  The first platform after every chapter change is a bed with the calm `winEasy` window. Measured bed share
  (Normal, gate / pond / patch / night): 40 / 15 / 25 / 33 %.
- **Start:** Plink sits 14 px from the left edge of the start bed; the first tap starts the scroll and the hop lands on
  the same bed (time left after it: Easy 0.9 s, Normal 0.5 s, Hard 0.3 s).
- **Notes:** 60 % of gaps carry 1–3 notes on the calm hop arc launched from the middle of the calm window (the arc a
  sensible tap makes); 25 % of beds / buckets / pots carry a walk-through note; every mushroom carries 2 notes high on
  its bounce. Pickup = body circle 30 + note 22 + `noteForgive` (Easy 10, Normal 6, Hard 3). Notes bob 4 px, sway
  ±0.18 rad and lean 0.35 rad × `wind.lean`. Each note's source is in `note.src` (tests re-fly the arc).

Verified by `generator: every gap …` (≈10 000 gap × wind checks by simulation across 3 difficulties × 4 seeds × 4.5
chapters; smallest window 0.137 s), the mushroom-aim test, and the notes test.

## 5. Wind (the twist)
`wind = { phase calm|warn|gust, dir, k, gx, gy, warnT, gustT, nextT, sock, lean }` (+ `str`, `mul` scroll factor,
`gmul` gravity factor, `sx`, `sy`, `len`, `last`).

| chapter | every s (start to start) | push s | strength | directions |
|---|---|---|---|---|
| gate | 11–15 | 2.4 | 0.8 | fwd, back |
| pond | 9–12.5 | 2.6 | 0.9 | fwd, back, up |
| patch | 8–11 | 2.8 | 1.0 | all four |
| night | 7.5–10.5 | 3.0 | 1.05 | all four |

- At strength s and eased k: **fwd** scroll × (1 + 0.10·s·k) and +70·s·k px/s² sideways while airborne; **back** the
  mirror; **up** gravity × (1 − 0.15·s·k) (18 % higher, 9 % longer; Hard 0.20); **down** gravity × (1 + 0.22·s·k).
  `gy` = the gravity change in px/s² (negative = lift). Easy: strength × 0.6, side push 35, gusts 30 % rarer;
  Hard: strength × 1.15, 15 % more often.
- `gustWarn` exactly 1.5 s before the push, `gust` at the start, `gustEnd` after; k eases in/out over 0.5 s (smoothstep).
  Each gust differs from the previous one. No push in the first 6 s (+ up to 3 s jitter) of a chapter, none overlapping
  its last second; gotoLevel/down clear it (emitting `gustEnd`).
- `sock` eases toward the coming direction during the warning (fwd +, back −, up/down ±0.25 flutter) and fills out with
  k; idles at a lazy ±0.18 breeze. `lean` (−1…1) = `sx·k`, eased: rain, leaves and notes lean with it.
- Why so gentle sideways: stronger tailwind/headwind (0.15 scroll, 90 px/s²) made the fairness rules leave mostly beds.

## 6. Splash, hearts, scoring, pacing
- Feet reach the water while airborne → `splash {x, y, cost}`. Costs one heart unless `hurtT > 0`
  (`hurtTime` Easy 2.6, Normal 2.0, Hard 1.6 s). Plink boings up at `rescueV`, aimed at a platform ahead, taps ignored
  until he lands (`frog.rescue`, state `splash`). The aim picks the cheapest of the next five platforms
  (a farther one must save `aimSkip` 70 px/s of correction).
- Hearts: Easy 5, Normal 3, Hard 3. One back every 12 / 25 / 40 notes. `lowHeart` when one is left.
- 0 hearts → `down`: wind cleared, he boings, a nap lily pad (`plat.nap`) drifts in under him, the garden slows to a
  stop; asleep 1 s on it → `over` + `gameOver {score}` (failsafe 4 s).
- Score: note +1 (`note.score` 1, `note.total`), first landing on each platform +1 (`land.score` 1/0), chapter without a
  costly splash +5 (`levelUp.bonus`). Measured (skill-1 bot, 10 min): Easy ≈ 930, Normal ≈ 1350, Hard ≈ 1420.
- Chapters are 60 s (scroll 150–290 px/s, ≈ 45–60 platforms each); the clock keeps exact cadence across chapters.
  After four chapters the book restarts (`loop` + 1), 8 % faster per round. Night: darkness eases to 0.45 and
  `lamp {x, y, r}` = the firefly lantern on Plink's hood (100 px above the feet, rotates with him; r 220 / 190 / 165).
- Melody: `note.pitch = melodyIdx` (0…`melodyLen` 16 − 1, wraps), reset to 0 every chapter.

## 7. Bot (`PRS.Bot`)
Each frame on the ground it asks `w.simulate` "where does a hop *now* land?" (world integrator, wind forecast, platforms
shifted by the forecast scroll). It hops when that is a platform ahead with an 8 px margin and the landing is already at
≥ −0.55 of its half-width (land early: most time for the next hop), or when the edge is < 0.07 s away, or when a note is on
the arc. In the air it double-hops only if "no tap" splashes and "double hop now" lands. Skill < 1: reaction delay up to
0.22 s × (1 − skill), a sloppier landing preference, lapses (an early random hop, 25 % × (1 − skill) per platform) and
missed double-hop saves.

| median of 8 seeds, 10 min cap | skill 0.3 | 0.5 | 0.7 | 0.85 | 1 |
|---|---|---|---|---|---|
| Easy: survival / splashes | 600 s / 6 | 600 / 1 | 600 / 0 | 600 / 0 | 600 / 0 |
| Normal | 117 s / 5 | 600 / 7 | 600 / 2 | 600 / 0 | 600 / 0 |
| Hard | 71 s / 4 | 600 / 8 | 600 / 2 | 600 / 1 | 600 / 0 |

Skill 1 survives 10 minutes on every difficulty with zero splashes; the title demo (0.85) is clean. The bot sees the
future perfectly, so the 0.5–0.7 rows are kinder than a real player. Performance: 10 min of world ≈ 0.3 s, with the bot ≈ 0.9 s.

## 8. Playtest knobs (if it needs tuning)
- Too forgiving on Normal/Hard (hearts come back fast: ≈ 1.2 notes/s): raise `notesPerHeart` or lower `noteArcChance`.
- Wind not felt enough: raise `gustScroll` / `gustAccel` (costs platform variety, see §5) or `gustLift` / `gustPush`
  (cheaper: vertical gusts barely constrain the generator).
- Easy still too hard for a 4-year-old: raise `winCalm` / `edgeSafe` (more beds) or `coyote`.
