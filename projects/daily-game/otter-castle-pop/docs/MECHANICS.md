# Tilly's Firefly Tower: mechanics (numbers and the reasons for them)

Forked from Sprocket's Aurora Pop (`../pup-arctic-pop`), which was forked from Bristle's Moon Pop (`../hedgehog-moon-pop`).
The feel numbers carry over unchanged. What is new: the **magnet power-up** (§5, ported back from Bristle's Moon Pop and
fixed, replacing the shield), **tumbling pumpkins** re-tuned for a game without a shield (§6) and the **floor ambience** (§7).

Code: `game/js/world.js` (TFT.CONFIG / TFT.DIFFICULTY / TFT.World), `weather.js`, `bot.js`, `rng.js`.
Tests: `node tests/unit/run.js` (27 tests, ~7 s). Sims (plain node, results in `tests/sim/results/`):
- `node tests/sim/playtest.js [--n 30] [--cap 10] [--tag x]`: every player model × difficulty, plus a pass/fail verdict
- `node tests/sim/magnet.js [--n 16] [--models …] [--diff normal] [--set key=value,…]`: what the magnet is worth (§5)
- `node tests/sim/deep.js --set humans|kids|grid|endless|jump [--probe 1]` + `deepreport.js <tag>`: deep metrics and the
  pumpkin fairness oracle (every bonk is replayed from 0.45 s / 0.8 s after its warning with 29 dodge targets)
- `node tests/sim/run.js [N] [min]`: quick bot grid; `players.js`: the human player models

Units are logical px (960 × 540), seconds and radians, with y pointing down. Fixed sub-steps of 1/120 s: the same seed and the
same inputs always give the same game. Every tunable lives in `TFT.CONFIG`, and its comment gives the unit and reason.

## 1. Sliding (a silver tray on a polished floor)
| Key | Value | Why |
|---|---|---|
| `maxSpeed` | 380 px/s | Crosses the 840 px floor in 2.2 s, so any cauldron can be reached during its puff and early rise |
| `accel` / `turnAccel` | 1900 / 2800 px/s² | Full speed in 0.2 s, like a push rather than a teleport. Reversing is snappier |
| `coastDecel` | 1500 px/s² | Released at full speed she glides about 48 px in 0.25 s: low friction you can feel, still precise for a 6-year-old |
| `followOmega` / `followAccel` / `followBrake` | 9 /s, 2600 px/s², 0.5 | Pointer follow: exponential approach + √(2·a·d) braking. Stops within 4 px, < 6 px overshoot (tested) |
| `airControl` / `airDrag` | ×0.6, 0.35 /s | You steer a jump but don't fly it |
| `tiltMax` / `tiltRate` | 0.2 rad, 7 /s | Leans into the motion |

## 2. Jump: a tail-hop and a floaty fall (the puffed-up cape)
Apex H = v²/2g, air time T = 2v/g → v = 4H/T, g = 8H/T². H = 200 px, T = 1.4 s → **`jumpV` 572 px/s, `gravity` 818 px/s²**
(exact: the position uses the average velocity of each step; tested). `curlDelay` 0.1 s then she curls into a ball (`curl` → 1,
`spin` 2.2 turns/s). `popBounce` 400 px/s: an air pop sets vy = min(vy, −400) → ≈ 100 px more hang, so chains are possible.
Soft ceiling at y 124. `jumpBuffer` 0.12 s, `coyote` 0.08 s, `landLag` 0.1 s (mashing Jump is not free). The tray trails her on a
critically damped spring (ω 20 /s) and does one kick-flip in 0.9 s.

## 3. Bubbles
- Puff → emerge: a cauldron puffs for `puffTime` 0.8 s (Easy 1.1 s); the bubble appears at (vent.x, 470) with vy −45 px/s and a
  ±22 px/s kick rolled at puff time (predictable). Buoyancy + drag: terminal rise `rise` 65 / 75 / 85 / 95 px/s
  (cellar → belfry), +6 %/loop capped at +25 % (Easy ×0.85, Hard ×1.1). Sway ±7.5 px, soft repulsion, wall springs.
- Escape at y < 60 (fades 0.5 s). A **firefly** escape resets the streak; a **magnet** bubble escape does not.
- Closed form `world.bubbleAt(it, τ)` (no magnet / repulsion / walls) matches the integrator within 1.5 px over 2 s.
  With the magnet on, `world.bubbleTrack(it, T, dt, at)` integrates the same model forward (incl. the pull) for the bot.

## 4. Popping and scoring
Pop if dist < r + Tilly's r (28 standing, 30 as a ball). Tiers by the bubble's y: > 360 ×1, 240–360 ×2, ≤ 240 ×3.
Points = 10 × tier × mult + 10 × (chain − 1) for the 2nd+ air pop of one jump. Streak ×2 at 8, ×3 at 20 (Easy 5 / 12).
Jar targets 20 / 24 / 26 / 28 (Easy 14 / 17 / 20 / 23, Hard 26 / 30 / 34 / 38) × `lengthK`. Jar full → 1 s grace →
`cleared` (bonus hearts × 100, **+1 heart on every loop on Normal / Easy** (§6), none on Hard).

## 5. Magnet bubble (the twist)
### Rules (DESIGN §5.1)
| Key | Value | Why |
|---|---|---|
| `magnetFirst` | 12 s of play | The first one comes early on floor 1, so every kid meets it in the cellar |
| `magnetEvery` | 22–28 s of play | ≈ 2 per minute for a player who pops it; measured 1.9–2.1 /min (bots, casual), 1.5 (kid6) |
| `magnetFull` | 3 | No magnet bubble when the jar is ≤ 3 fireflies from full (it would be wasted at the clear) |
| `magnetDur` | 7 s (Easy 9, Hard 6) | Long enough to see bubbles fly in from the edge of the field (≈ 2–3 s per bubble) |
| `magnetR` | 300 px | Field radius (the renderer's dashed ring) |

- Never two alive, never while one is active (`_magnetAlive()`), play clock counts only while `playing` with the jar not full.
- Pop → `w.magnet = { t: dur, dur, r }`, `w.magnets++`, event `magnet {dur, x, y}`. It scores like a firefly (10 × tier × mult)
  and counts +1 for the streak, but not for the jar. `magnetend` when it runs out, **and at a level clear** (it never carries to
  the next floor); `startLevel()` and `reset()` also stop it.
- `world.giveMagnet()` starts it as if a magnet bubble had been popped at Tilly (debug hook / tests).
- Only firefly bubbles in state 'rise' are pulled; pumpkins never are.

### The pull (fixing the sister game's flaw)
The old magnet (Bristle's Moon Pop) cancelled a hard-coded 60 % of the buoyancy and pulled toward the hedgehog's floor
position, so bubbles sank to the floor: everything became a ×1 pop and experts scored *less* while it was on (its open issue).
Now, for each pulled bubble at distance d < R from **Tilly's current body centre (also while she is in the air)**:

| Key | Value | Effect |
|---|---|---|
| `magnetAccel` | 520 px/s² × (1 − d/R)^0.5 | Pull toward her centre; soft at the rim, strong close in |
| `magnetDrag` | 2.4 /s across the line to her | Kills sideways speed → paths curve in, **no orbiting** (swept angle < 0.75 π, tested) |
| `magnetDragR` | 0.6 /s along the line | Light, so bubbles come in briskly (≈ 1–3 s from anywhere in the field) |
| `magnetArriveV` / `magnetArriveK` | 70 px/s + 1.6 px/s per px of gap | "Arrive" cap on the approach speed: ≤ 70 px/s at touching distance, → 0 at her centre: **slow arrival, no overshoot** (with popping disabled a bubble settles into her and never swings back out, tested) |
| `magnetMaxV` | 220 px/s | Speed cap: **no slingshot** |
| `magnetSink` | 0.15 | Fraction of the buoyancy cancelled inside the field (was 0.6). Bubbles high above her still drift down, but slowly |
| `magnetSway` | ×0.3 | Path sway while pulled (the film wobble is unchanged) |

Because the target is her *current* centre, a kid who only slides collects the field at her feet, and a player who jumps drags
the whole cloud up with her: each air pop bounces her (`popBounce`), so a jump into the cloud becomes a long ×2/×3 chain.
The bot plans that jump with a joint forward simulation (§10).

### Is magnet time worth it? (`tests/sim/results/magnet_normal.md`, `magnet_easy.md`)
Paired counterfactual: at every magnet pickup the world and the player are cloned; one copy plays on with the magnet, the other
with it switched off, for 7 + 2 s. Points per magnet window (Normal, 16 games × 4 min per model):

| Player | Magnets | Points with / without | Value | Notes |
|---|---|---|---|---|
| kid6 (slides only, 0.5 s reaction) | 94 | 66 / 44 | **×1.50** | +0.9 pops, escapes 0.9 → 0.3 |
| casual (jumps for bubbles overhead) | 124 | 104 / 101 | ×1.03 | already pops almost everything |
| bot 0.3 | 130 | 147 / 107 | **×1.37** | air pops 2.6 → 3.6, tier 2–3 pops ×2 |
| bot 0.8 | 135 | 158 / 140 | **×1.13** | jumps into the cloud |
| bot 1.0 | 130 | 151 / 135 | **×1.12** | |
| kid4 on Easy (9 s) | 74 | 93 / 57 | **×1.62** | |

With the new pull but a bot that never jumps into the cloud, the same sim gave bot 0.8 ×0.67 and bot 1.0 ×0.81 (the old
"experts score less" problem: everything comes to her feet as ×1 pops). Jumping into the cloud is what turns it around, and the
pull toward her *airborne* centre is what makes that jump pay; with the sister's 0.6 sink the new bot also gets ≈ ×1.3 (within
the noise of 0.15), so `magnetSink` mainly decides how quickly high bubbles come down to a kid on the floor.
The ceiling for experts is the spawn rate (≈ 4 bubbles per 9 s window): the magnet can't add bubbles, only save the ones that
would escape and turn them into chains. Variants tried (accel 700, arriveV 90, dragR 0.3, sink 0.3, maxV 260) all landed at
×1.1–1.2 for bots and ×1.3–1.5 for kid6, i.e. inside the noise of 12–16 games; the design numbers were kept.
Magnet uptime ≈ 18 % (kid6) to 26 % (bots) of play time.

## 6. Pumpkins (the only thing that costs a heart)
- Fall: g = 266, k = 1.4 → terminal **190 px/s** from y −30, ±10 px sway; ≈ 2.7 s to the hero band, ≈ 3 s to the floor.
- **Tumble**: a slow end-over-end spin `rot` at 0.5–1.1 rad/s (`pumpkinSpinMin/Max`; the snowball spun up to 1.6). On landing
  `squish` jumps to 1 and decays at 6 /s (`landSquishDecay`; renderer suggestion: scaleX ×(1 + 0.25·squish), scaleY
  ×(1 − 0.25·squish), bottom anchored), it rolls ≈ 15 px (45 px/s decaying at 3 /s, `rot` follows the roll without slipping)
  and fades over `landTime` 0.9 s. Event `pumpkinland {id, x, y}` (main.js: dust + `crumb` seed burst).
- **Fair aiming (unchanged rules)**: `pumpkinAim` of them land near her (± 60–160 px from x + 0.4 s·vx), the rest anywhere;
  never within 60 px of that spot unless it gives ≥ 1.3 s to the hero band (Easy: never); two pumpkins in the hero band at about
  the same time land ≥ 130 px apart; the warning ring is at the exact predicted landing x. Deep oracle (`results/deep_fair.json`,
  144 runs, kid4 / kid6 / casual / campVent / hugEdge / standMid × 3 difficulties): **0 unavoidable bonks** of 236 probed at
  0.45 s and at 0.8 s reaction. Unit tests also run the oracle (kid4, Hard).
- Bonk: −1 heart, streak reset, 1.5 s invulnerability (Easy 1.8, Hard 1.2), 'bonk' frame 0.6 s, knock-back 170 px/s; the
  pumpkin bounces off harmless.

### Re-tune without the shield
The sister game's shield absorbed ~80 % of all hits on Normal. Removing it with the old snowball numbers made Normal far
harder: kid6 died within 10 min in 81 % of runs (19 % with the shield), bonks/min 0.84 (contacts of 1.3/min were hidden by the
shield before). Fewer pumpkins alone was not enough (kids are mostly hit when crossing under a landing pumpkin on the way to a
bubble), so four knobs moved together:

| Key | Sister (with shield) | Now | Why |
|---|---|---|---|
| `pumpkinGap` (s, cellar/banquet/clock/belfry) | 14 / 9 / 6 / 5.5 | **20 / 16 / 13 / 12** | ≈ 40 % fewer pumpkins; still 20 s grace on floor 1 |
| `lapPumpkin` / `pumpkinCap` | 0.15 / 1.75 | **0.10 / 1.5** | the steep ramp was only there to counter the shield |
| `pumpkinAim` | 0.35 | **0.25** (Hard 0.4, was 0.5) | fewer "aimed" pumpkins |
| `pumpkinHitK` | 0.8 | **0.7** | hit if dist < 18 + 28·0.7 = 37.6 px (was 40.4): a bit more forgiving |
| `healLaps` | 1 (Easy 2) | **99** (Normal and Easy) | +1 heart at every clear, every loop (Hard: none) |
| Hard `pumpkinMul` | 1.35 | **1.2**, ramp 0.12 / 1.6 | Hard stays harder than Normal, about as hard as before |
| Easy | ×0.5 rate, no near landings | unchanged (inherits the gentler gaps) | |

Result (`results/playtest_magnet.md` vs `results/playtest_shield_baseline.md`, 10 min cap, died ≤ 10 min / loop 1 cleared):

| Model | Normal before (shield) | Normal now | Hard before | Hard now |
|---|---|---|---|---|
| kid4 | 31 % / 94 % | **13 % / 90 %** | 100 % / 6 % | 97 % / 7 % |
| kid6 | 19 % / 100 % | **23 % / 90 %** | 100 % / 44 % (median 4.9 min) | 97 % / 40 % (median 4.9 min) |
| casual | 19 % / 100 % | **3 % / 100 %** | 69 % / 81 % | 87 % / 73 % |
| bot 0.3 | 13 % / 100 % | 20 % / 90 % | 88 % / 56 % | 93 % / 43 % |
| bot 0.8 | 0 % / 100 % | 0 % / 100 % | 0 % / 100 % | 33 % / 100 % |

Easy: nobody dies in 10 min (as before). Bonks/min on Normal now: kid6 0.40, kid4 0.49, casual 0.42 (the extra heal per clear
makes up for the higher rate than the shielded 0.17–0.35).

## 7. Weather (`TFT.Weather`)
Fixed 1/60 s steps (deterministic), hard cap 176 particles (< 180, tested under burst spam in every zone). The sprite NAMES are the
sister game's; the art is new (DESIGN §4.3). Steady counts in brackets.
- **Cellar** (glow 0.3, warm amber tint): dust bunnies (`fluff`, 10 far + 3 near) drifting sideways 8–28 px/s with a slow
  ±6–14 px bob and a slight rock; `drip`s from the vault (3: wait 1.5–6 s, hang and grow 0.4 s, fall at 700 px/s², fade at the
  floor); 10 warm candle `mote`s.
- **Banquet** (glow 0.2): warm `sparkle` glints under the chandelier (14, **y 60–200**), 15 `mote`s, and a tiny friendly bat
  (`bird`) gliding left → right every 7–9 s (55–85 px/s, y 70–200, sine bob, `flap` −1..1).
- **Clock** (glow 0.4, teal tint): feathers (`leaf`, 9 far + 4 near) with **pendulum flutter**: x = base + A·sin φ, fall speed
  vT·(0.3 + 1.1·cos²φ) (fastest through the bottom of the swing, hanging at the ends), rotation follows the sway velocity, 30 %
  tumble over; near ones land on the floor, rest 1–1.8 s and fade. Slower than the sister's leaves (vT 18–38 px/s). 12 dust motes.
- **Belfry** (glow 1): `flake` snow in **two depth layers** (far 40: 4–7 px, 22–36 px/s, 'back'; near 9: 10–15 px, 70–95 px/s,
  'front'), 22 twinkling stars high up, a shooting star every 4–6 s, 12 glowing motes.
- Bursts: 'pop' (droplets inheriting 80 % of the bubble's velocity), 'dust' (tray dust; `wheels()` sprays automatically when
  sliding faster than 170 px/s), **'spark' = magnet sparks** (red-white sprite, an even outward ring from radius `opts.r`,
  default 36 — e.g. on the `magnet` event), 'star' (dizzy), 'confetti', **'crumb' = cream pumpkin seeds** that bounce on the floor
  (bounce 0.3), 'sparkle', 'twinkle'.
- The sparks running along the magnet pull lines are drawn by `render.js` (its own fx list), so Weather emits none for them.

## 8. Sim results (`tests/sim/results/playtest_magnet.md`: 30 rounds per cell, 10 min cap)
| Check | Result |
|---|---|
| kid6 (skate only, no jumps, 0.5 s reaction) clears the cellar on Normal (≥ 95 %) | **100 %**, median 54 s |
| kid4 (0.6 s reaction, lapses) clears the cellar on Easy (≥ 85 %) | **100 %**, median 48 s |
| Bot 0.8 on Normal, s per level cellar / banquet / clock / belfry (45–90) | **52 / 57 / 56 / 55** |
| Bot 1.0 clears the first loop on Normal | 100 % (and 100 % on Hard) |
| First pop after 'go' | 1.5–2.0 s (skaters, kids), 3.1–4.6 s (patient bots waiting for ×2 pops) |
| Spam-jump exploit (median score vs casual) | easy 13200 vs 12680, normal 9840 vs 9190, hard 4200 vs 4610: not dominant |
| Pumpkin fairness (deep oracle) | 0 unavoidable bonks |
| Magnet value (paired) | kid6 ×1.50, kid4 (Easy) ×1.62, bot 0.3 ×1.37, bot 0.8 ×1.13, bot 1.0 ×1.12 |

Level lengths, loop 1 on Normal: kid6 54–68 s, casual 50–54 s, bots 51–58 s (kid4 on Normal 63–95 s: kid4 belongs on Easy,
43–73 s there). Speed: 10 simulated minutes (world + bot + weather) ≈ 1.5 s.

## 9. Tuning notes
- **Level length is set by the spawn rate** (≈ jar target × spawnGap). Magnet bubbles take a cauldron slot without filling the
  jar, so levels are ~3 s longer than with the shield. `lengthK` 0.7 / 1.4 scales the jar.
- **Kid-friendliness lives in**: `puffTime`, `rise` (the low "ground pop" window), the pumpkin gaps / delay / aim, `healLaps`,
  and `magnetDur` (longer magnet = more saved bubbles for slow kids).
- **If Normal feels too hard** for 6-year-olds: raise `pumpkinGap` for banquet → belfry first (e.g. 18 / 15 / 14), then
  `pumpkinHitK` 0.65. Too easy: lower `pumpkinGap` toward 16 / 12 / 10 or set `healLaps` 1.
- **Magnet feel**: `magnetArriveV` is the "how fast they land on her" knob; `magnetDrag` the "how straight they come" knob;
  `magnetSink` how much bubbles above her come down while she stays on the floor.

## 10. Bot (`TFT.Bot`)
Ground plans (be under a bubble while y > ≈ 400) and jump plans (the arc meets the bubble on the way up or at the apex; jump time
≥ reaction delay; reachable at 0.8–0.9 × maxSpeed). Utility = points / (t + patience), patience = 0.6 + 1.8·skill, plus chain
potential and streak rescue, plus **`MAG_BONUS` 60 for a magnet bubble** (it goes for magnet bubbles first).
- **Magnet pull prediction**: while the magnet is on, every firefly bubble near the field is predicted with
  `world.bubbleTrack()` (the world's own pull model, Tilly where she is now or on her current arc), refreshed every decision.
- **Cloud jump**: with the magnet on and Tilly on the floor, a joint forward simulation (her arc with pop bounces + all pulled
  bubbles) scores "jump in 0.06–1.0 s" against "stay on the floor"; if a jump wins by 15 % it becomes the top plan (committed:
  its jump time is kept across decisions), still checked against every pumpkin path.
- Every path (whole arc included) is checked against the predicted pumpkin paths; unsafe plans are dropped; with no safe plan it
  moves to the nearest safe spot. In the air it steers to the bubble the remaining arc can touch (chains).
- Skill < 1: reaction 0.06 + 0.35·(1 − s) s, notice delay, aim noise σ 22·(1 − s) px, jump-timing error ±0.08·(1 − s) s and
  35 %·(1 − s) overlooked pumpkins. `stats.magnets` counts magnet bubbles popped.


## After the playtest (2026-12-21)
- `lapGap` 0.06 → **0.04**: with 6 % faster spawns per loop and the same jar size, levels shrank from 54 s to ~34 s by lap 8 (bot 1.0, Normal); with 4 % they stay ≥ 47 s. Loop 1 is unchanged. See `docs/reports/playtest.md`.
- `healLaps` stays 99 (heal on every clear) on purpose for kids; the playtester's `healLaps` 3 option is documented there.
