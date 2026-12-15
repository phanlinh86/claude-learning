# Ziggy's Windy Wood — mechanics

How the simulation in `game/js/world.js`, `weather.js` and `bot.js` moves, the numbers we use, and why.
The contract (field names, events) is in `DESIGN.md` §5; this file explains the motion behind it.
Tests: `node tests/unit/run.js` (35 tests, about 20 s). Add `--stats` for a bot difficulty sweep.
Names in this file: Ziggy = the pup (`w.pup`), gems = the fairy gems, vents = the puffball mushrooms ("steam" = their air
column), counter = the mossy forest floor (y 470), rail = the big overhead branch, hangers = bluebells / nests / lanterns,
stacks = stumps / toadstools / stones / logs, wall fans = the pinwheel flowers.
Levels (zones) are **weather**: 0 **Sunny Glade**, 1 **Rainy Hollow**, 2 **Windy Ridge** (the windiest), 3 **Snowy Moonwood** (night).

## 1. Time step
- `update(dt)` adds dt to an accumulator and runs fixed sub-steps of **1/120 s** (at most 0.25 s per call, so a
  background tab doesn't fast-forward). A run depends only on seed + difficulty + *which sub-step* each `flap()`
  happened in. The tests show 30, 60 and 120 Hz frames give byte-identical runs.
- Every step first stores `prevX/prevY/prevRot` (Ziggy, gems), `prevX` (obstacles) and `prevAng` (hangers).
  **`pup.x` is not constant**: bump knock-back and head/tailwind drift move it (±`windDriftMax`), so the renderer
  draws Ziggy at `lerp(pup.prevX, pup.x, alpha)`, and collision, pickup, pass, lamp and bot all use `pup.x`.
  `w.alpha = leftover/step` ∈ [0,1): the renderer draws `prev + (cur − prev)·alpha`.
- 10 minutes of world take ≈0.6–0.9 s in node; with the bot ≈2.5 s (the bot's wind forecast costs a little).

## 2. Ziggy's flight: a soft helicopter hop
| | Easy | Normal | Hard |
|---|---|---|---|
| gravity (px/s²) | 850 | 1300 | 1350 |
| tap sets vy to (px/s) | −350 | −430 | −440 |
| rise per tap = v²/2g | 72.1 px | 71.1 px | 71.7 px |
| time to the top = v/g | 0.41 s | 0.33 s | 0.33 s |
| terminal fall | 290 | 560 | 600 |

**Playtest tuning (2026-11-12, `docs/reports/playtest.md`):** Easy is floatier (above), blinks 2.5 s after a bump, bounces higher off the counter (−520), starts with 4 batteries and gets one back every 6 gems, and scrolls at 140 px/s. Normal: gapMin 180, a battery every 25 gems. Hard: a battery every 30 gems.

- A tap **sets** vy (not adds), so every tap feels the same whatever Ziggy was doing: the most important
  rule for a one-button game. Gravity is lower than Flappy Bird's and the fall speed is capped, so the arc is
  floaty and readable: a hop ≈ 1¼ body heights.
- `flapCooldown` 0.05 s swallows the double event (touch + click) that one tap can produce.
- Ceiling (the top of the hit circle at y 24) only clamps and zeroes upward speed. It never hurts.
- **Tilt** (`rot`, positive = nose down): for 0.14 s after a tap the target is −0.36 rad; then the target follows
  `vy/520 · 0.45`. It moves to that target quickly when the nose goes up (rate 14/s) and slowly when it goes down
  (3.2/s), and is clamped to ±0.45 rad (≈26°). She never nose-dives.
- **Propeller** `prop` is a continuous phase (frame = `floor(prop·3) % 3`). It spins at 4.5 cycles/s while gliding and
  9 cycles/s for 0.3 s after a tap (eased at 10/s). 9 cycles/s = 27 frame changes/s, below 30, so at 60 fps no frame
  is skipped and the spin can't seem to run backwards.
- **Squash**: a damped spring (3.2 Hz, damping 0.45). A tap kicks its velocity, so `squash` dips to ≈0.88, overshoots to ≈1.02
  and settles in about 0.3 s. Draw `scaleY = squash`, `scaleX ≈ 1 + (1 − squash)·0.8` around the body centre.
- **Ready**: hovers at y 250 with an 8 px, 0.8 Hz bob. The background drifts at 60 px/s, there are no obstacles and the
  clocks don't run. The first tap emits `start` and then `flap`. Scroll speed then eases up from 60 to the level speed (rate 1.2/s).

## 3. Bumps, batteries and powering down
- Hit shapes: Ziggy is a circle r = 28 − `hitForgive` (Easy 4, Normal 2, Hard 0). The other shapes are from DESIGN.md §4:
  hanger head circle r 42, handle segment hook→head r 8, **chain segment rail→hook r 5** (added: otherwise she
  could fly through the chain), stack pieces as inset rects, the vent as an inset rect, and the counter at y 470.
- A bump costs **exactly one battery**. It then:
  - Bounces vy away from what she hit: −230 off the top of something, +170 off the underside of a hanger. For a
    side hit, it's down for hangers and up for stacks and vents.
  - Knocks her back: a spring on `pup.x` (1.8 Hz, damping 0.9) kicked backwards. The peak is ≈10–20 px and she eases
    back to PUP_X within ≈0.8 s. So `pup.x` is no longer a constant, and `pup.prevX` exists.
  - Swings the hanger (angular kick 0.7 rad/s), squashes Ziggy, and sets `hurtT = 1.5` (`state 'hurt'`).
    Obstacle collisions are ignored while hurtT > 0. If she is still overlapping something when the blink would end,
    it is held at 0.02 s until she is clear, so one touch can never cost two batteries.
- **Counter**: Ziggy is clamped to the counter top and vy = −380 (rises ≈55 px). It costs a battery and blink
  unless she is already blinking; while blinking she just bounces (`counter {cost:false}`).
- Gems: +1 each. Every 15th gem gives a battery back if she has fewer than 3 (`battery {n}`). `lowBattery` fires
  when she drops to 1.
- **Down**: at 0 batteries, `down` fires. The propeller spin decays (2.2/s), she makes a tiny −140 hop, and then falls with
  parachute drag (gravity 520, terminal 250 px/s), rocking ±0.18 rad. That's ≈1–2 s from mid-air. She lands on the
  counter, or on a stack or vent top if she floats down onto one. The factory slows to a stop (rate 3/s). After 0.6 s
  of rest: `over` + `gameOver {score}`.

## 4. Obstacles
- **Hangers** (claw, magnet, bucket) are rigid pendulums pivoting on the rail at (x, 40). `ang` > 0 swings the head to the
  right. Hook = pivot + len·(sin, cos); head = pivot + (len + 144)·(sin, cos). `w.hangHook(o)` and `w.hangHead(o)` give both.
  Draw the chain pivot→hook and the sprite rotated by `ang` around its hook (60,6).
  - The equation: θ'' = −(g/L)·sinθ − 0.35·θ' + drive·sin(ω₀t + φ) − windSwing·gust, where L = len + 90 (the mass
    centre is 90 px below the hook) and g = 800 px/s². The period is 2π√(L/g) ≈ 2.1–2.9 s, a lazy factory sway.
  - A tiny draught at the natural frequency (0.075 rad/s²) keeps a steady sway of about ±0.07 rad. Gusts push the head sideways,
    and a bump swings it. Hard clamp ±0.25 rad.
- **Stacks**: 1–3 pieces from a list (wider pieces at the bottom). Upper pieces are offset ±6 px (`dx`). `o.top` = y of
  the top, `o.height`.
- **Vents** (zone ≥ 1): the steam column is x ∈ vent.x ± 40 (+14 forgiveness), from y 350 up to 350 − `steamH` (240–290).
  Lift = −1700·(1 − h/H) px/s², where h = height above the spout line. That beats gravity up to ≈70 px above the spout, so
  Ziggy hovers there. Inside, vy is also damped (1.8/s), so it feels like a soft cushion. Steam never hurts (the vent body
  still does). `steam {x}` fires once per entry. `o.puffs` increments every 0.22 s: when it changes, the renderer calls
  `weather.steam(o.x, 350)`.

## 5. Generation: beats on a safe path
- Beats are generated one beat ahead, offscreen, once the previous beat has moved left of SPAWN_X (1240). Each beat is placed
  `beatGap × U(0.92, 1.12)` after the previous one (Easy 380, Normal 340, Hard 300 px).
- **First 3 s are empty**: the first beat is placed at `1100 + 80 + speed·3`, so nothing is visible (even on a 2.2:1
  phone, where the frame shows up to x ≈ 1074) during the first 3 s. The first beat is always a single low piece (≤ 90 px).
  A friendly arc of 3 gems at hover height comes first.
- After every level change there is 1.2 s of extra space (room for the banner).
- Types and weights (Normal): hanger 0.32, stack 0.38, gate 0.30 (+0.05 per round), vent 0.20 (only from zone 1).
- **gapMin is a clearance, and it is always honoured** (Easy 230, Normal 200, Hard 175):
  - Lone hanger: counter − head bottom ≥ gapMin. A len-0 head already reaches y 226, so lone chains are short on Easy (≤ 14 px).
  - Lone stack: top − ceiling ≥ gapMin.
  - **Gate** (hanger + stack): with these sprite sizes, a hanger directly over a stack can never leave even 175 px
    (the shortest hanger reaches 226 and the lowest stack top is 400). So a gate is **staggered**: the second piece is
    moved along x until the straight-line clearance between the head circle and the stack's pieces is ≥ gapMin (+9 px
    swing pad). That gives a diagonal opening: dip under the hanger, then hop over the stack (or the reverse).
    Each piece also keeps the lone-piece rule.
- **Gems** (3–5 per group, 46 px apart; group chance Easy 0.8, Normal 0.65, Hard 0.55):
  - an arc through the opening (it sags under hangers and humps over stacks; above a vent it sits in the steam),
  - a line along a gate's diagonal, or
  - a line joining the previous obstacle's safe point to this one.
  Every gem must clear every obstacle shape by its radius + 12 px + the bob (+18 px around swinging heads), stay in
  y 70–430, and spawn offscreen. Otherwise it is dropped. Gems bob ±6 px at 0.55 Hz and spin at 0.4–0.9 rad/s. They
  drift in the wind (§6a), damped at 1.6/s, so they settle after a gust.

## 6. Levels, wind, light
- `levelLen` 60 s. After each level: `levelUp {level, zone, clean, score}`, and +5 if there were no bumps in that level.
  Speed = base · (1 + 0.025·zone) · (1 + 0.08·min(loop, 4)). On Easy that is 150 → 161 px/s through the day, and +8 % on day 2.
- **Wind**: see §6a below (every chapter has gusts now).
- **Day–night**: `dayT = (zone + levelT/levelLen)/4`. `darkness` = smoothstep between keys (dayT → value): 0 → 0,
  0.18 → 0, 0.375 → 0.08 (rain), 0.5 → 0.12, 0.625 → 0.25 (sunset), 0.72 → 0.45, 0.8 → 0.62, 0.96 → 0.62, 1 → 0. Night is dark
  from 12 s to 50 s into the snowy level, then ≈10 s of dawn leads into the next morning. There is no jump when the loop wraps.
- **Lamp**: `lamp = {x, y, r}`, 64 px ahead along the nose angle. r = 215 / 180 / 160 (Easy / Normal / Hard).

## 6a. Wind gusts (the twist), every chapter

The big wall fans blow gusts. Each gust is announced, pushes for a while, and stops; the next one always blows a
**different direction** than the one before.

**State** `w.wind` (contract fields first, then extras):

| field | meaning |
|---|---|
| `phase` | `'calm'` → `'warn'` (gustWarn s) → `'gust'` (len s) → `'calm'` |
| `dir` | `''` while calm; `'up' \| 'down' \| 'back' \| 'fwd'` during warn and gust. `back` = headwind (blows LEFT, against Ziggy), `fwd` = tailwind (blows RIGHT) |
| `k` | 0..1 eased strength during the gust (smoothstep in/out over `gustEase` 0.5 s), 0 otherwise |
| `gx`, `gy` | signed accelerations, px/s², screen axes (y down): `gx > 0` blows right, `gx < 0` left; `gy > 0` pushes down, `gy < 0` up. Only one of them is non-zero per gust; `= sx·accel·k`, `sy·accel·k` |
| `warnT` | s left in the warning (0 otherwise) |
| `gustT` | s since the push started |
| `nextT` | while calm: s until the next PUSH (its warning starts when nextT ≤ gustWarn); 1e9 = none this chapter |
| `fan` | signed wall-fan spin rate, **cycles/s; positive = blowing right/up (`fwd`, `up`), negative = left/down (`back`, `down`)**. Idles at +0.35, spins toward ±2.6 during the warning (rate 2.6/s → ≈98 % by the push), stays there in the gust, eases back to idle (0.9/s) after. It passes through 0 when the direction flips, like a real fan reversing |
| `fanPh` | integrated fan phase in cycles (`∫fan dt`); the renderer can rotate the blades by `fanPh·2π` (one source of truth, no per-frame integration needed) |
| `sx`, `sy` | −1/0/+1 direction of the current gust (0 while calm) |
| `mul` | current scroll multiplier: `1 + sx·scrollK·k` (headwind < 1, tailwind > 1) |
| `last`, `len`, `accel`, `scrollK` | previous direction, this gust's length (s), full accel (px/s²) and scroll fraction |

`w.scrollSpeed = w.baseSpeed · wind.mul`; `w.baseSpeed` is the eased chapter speed. `w.windAt(τ)` forecasts the current
warning/gust τ s ahead (`{k, gx, gy, mul, sx, sy}`); a new gust never starts without its 1.5 s warning, so for a
horizon ≤ 1.5 s the forecast is exact. `stats.gusts` counts pushes.

**Events**: `gustWarn {dir, in, len}` (1.5 s before) → `gust {dir, len}` → `gustEnd {}`. `gustEnd` is also emitted
when `gotoLevel`, `reset` or powering down (`down`) cuts a warning/gust short, so the HUD sign and the weather streaks
always stop.

**Schedule**: the first push of a chapter comes at `firstGust + U(0, firstGustJitter)` = 6–9 s (its warning at
4.5–7.5 s; obstacles appear at 3 s, so a child has met a few obstacles before the first gust). After a gust, the next
push starts `U(every)·gustRate` s after this one started. A gust is only started if it ends `gustEndPad` (1 s) before
the chapter ends; otherwise the chapter stays calm to the page turn.

**Per-zone table** `CONFIG.gustZone` (Normal; accel = × `gustAccel` 200 px/s²):

| zone | every (s, start→start) | len (s) | push at k=1 (px/s²) | scroll change | directions |
|---|---|---|---|---|---|
| 0 Sunny Glade | 13–17 | 2.2 | 120 (9 % of g) | none | up, down (so they simply alternate) |
| 1 Rainy Hollow | 9–12 | 2.5 | 160 (12 %) | ±22 % | up, down, back, fwd |
| 2 **Windy Ridge** | **6–8.5** | **3.0** | **220 (17 %)** | **±30 %** | all four |
| 3 Snowy Moonwood | 7.5–10 | 2.8 | 190 (15 %) | ±26 % | all four |

Rationale (2026-12-15, weather theme): the level called *Windy Ridge* must be the windiest, so it gets the strongest,
longest and most frequent gusts (≈ 7–8 per chapter). The fork had the last level (snowy) slightly stronger than the third;
we roughly **swapped** them and gave windy a touch more (accel 1.05 → 1.1). Snowy is a little calmer on purpose: it is the
night level (headlamp, less look-ahead), so less wind keeps the total difficulty where it was. Sunny is untouched (one gentle
up or down breath every 13–17 s) so the first level stays easy. Order of push and frequency: sunny < rainy < snowy < windy
(unit-tested). Even windy's push is a breeze, not a wall: 17 % of gravity, ≤ 20 % is tested. Sim check after the change
(`tests/sim/run.js --quick --tags=base`): Easy 6-year-old model clears level 1 in 100 % and reaches round 2 in 100 %; Easy
bumps/s in a gust window = calm (4-year-old 0.120 vs 0.126, 6-year-old 0.042 vs 0.044); Normal casual adult reaches Windy
Ridge in 52 % (playtest target ≈ 50 %); bot skill 1 still survives 10 min on Normal.

Difficulty: **Easy** `gustStrength 0.6` (pushes, scroll change and drift × 0.6), `gustRate 1.25` (25 % rarer),
`windDriftMax 30`; **Hard** `gustAccel 230`, `gustRate 0.9`. So the Easy sunny is one gentle up or down breath every
16–21 s at 72 px/s² = 8.5 % of Easy gravity: over the 0.5–0.6 s between a child's taps that is ≈10–15 px of extra rise
or sag. The sim (below) shows no change in Easy-sunny survival for the kid models.

**What each direction does** (all scale with `k`, so they ease in and out with no jolt; the max per-step change of gy
is < 5 % of the peak):
- `up` / `down`: `gy` adds to gravity on Ziggy (`vy += (g + gy + steam)·h`). Gems get `gemWind` (0.5) of it.
- `back` (headwind): the factory goes by slower, `scrollSpeed = base·(1 − scrollK·k)`, and Ziggy is pushed back: her
  drift spring's rest point moves to `PUP_X − windDriftMax·k`. `fwd` (tailwind) is the mirror: faster scroll, pushed
  right. The drift spring (`windDriftHz` 0.45, damping 0.85, plus a hard clamp at ±windDriftMax) makes her lean into the
  wind and slide 30–40 px over ≈1 s, then glide home after the gust. `pup.x = PUP_X + knock + drift`.
  Rationale: a headwind should feel like flying *into* air: less ground speed, more time per gap (easier timing), but
  less look-ahead room; a tailwind is the exciting one (faster, closer to what's coming), so it only starts in chapter 2.
- Hangers: their pendulum gets `windSwing · gx/gustAccel` (a side wind pushes the head downwind; steady lean ≈0.1 rad)
  plus turbulence in any gust, `windSwing·windFlutter·k·sin(2π·0.7·gustT + φ)` (a gentle rock for up/down gusts).
  The ±0.25 rad clamp and the generator's 18 px swing pad still hold.
- **Gems ride the wind**: a real accel → velocity → drag model, `vx += gemWindX·gx·h`, `vy += gemWind·gy·h`, then
  linear drag `v ·= e^(−gemDrag·h)` (`gemDrag` 1.6/s), `pos += v·h`. `gemWind` 0.5 (vertical: clearly visible) and
  `gemWindX` 0.3 (horizontal: "a little"; it is drift *relative to the scrolling world*, because `x` has already moved
  with the scroll). On Windy Ridge (220 px/s²) the vertical terminal speed is 0.5·220/1.6 ≈ 69 px/s, so a 3 s up/down
  gust moves a gem ≈ 100–130 px; a side gust ≈ 40–70 px. Speeds stay < 120 px/s (no teleport; per-step motion < 2 px is
  tested) and after the gust the drag settles them (e^(−1.6·3) ≈ 1 % left after 3 s).
  They are clamped to the flyable band y 70–430 (velocity zeroed at the edge). Obstacles: if the next position would touch
  an obstacle (`_gemBlocked`, gem radius + bob + 2 px), the gem **slides** along it (keeps the free axis, zeroes the
  blocked one) or stops beside it, so a gust never blows a gem into a stump, a bluebell or a puffball. Gems stay catchable:
  pickup is unchanged, and the bot predicts the drift (§8).

**Sim check** (`node tests/sim/run.js --quick --tags=base`, 2026-11-28, kid models only call `flap()` and react to
the wind, they don't forecast it): Easy, 50 rounds each, 300 s cap: the 4-year-old model finishes the Hall in 66 %
(fork without wind: 69 %), the 6-year-old in 100 % (fork: 99 %) and reaches round 2 in 100 %. Bumps per second in a
gust window (gust start + 4 s) vs calm, all chapters: 4-year-old 0.136 vs 0.137, 6-year-old 0.047 vs 0.047, so on
Easy the wind is felt and seen but does not cost batteries. On Normal the window is ≈20–30 % worse for the kid models
(0.157 vs 0.121), as intended.

**Weather** during gusts (see §7): wind streaks in every zone, and every light particle (pollen, sparkles, rain, leaves,
dandelion seeds, snow, air puffs) leans or is pushed with it.

**Bot**: see §8 (forecast of gy, scroll distance and Ziggy's drift).


## 7. Weather particles (`ZWW.Weather`)
- Each particle is `{sprite, x, y, size (drawn width px), rot, flipX, alpha, layer}` and also has private fields.
  Draw it as `translate(x,y) · rotate(rot) · scale(flipX, 1)` (flipX is a signed scale, −1..1; the leaves use cos of a
  phase for a tumbling flip). Particles wrap in x ∈ [−160, 1120]. Scroll parallax: outside 0.08, room 0.35, front 1.1.
- Ambient emitters per weather (sprite names in quotes; ≤ 120 ambient particles in any zone):
  - **Sunny Glade**: 36 room pollen motes (`dust`) wandering and twinkling, 3 big faint front motes, and 10 slow fairy
    `sparkle`s in the room that drift, turn and twinkle (alpha `0.08 + 0.92·tw³`, a flash then almost gone).
  - **Rainy Hollow**: 78 slanted `raindrop` streaks outside (520–860 px/s, rot = slant) plus a lighter rain in the room
    (34 drops, alpha 0.28–0.5, slant 0.22). Room drops end at the floor line y 470; 35 % of them make a **splash**: two
    tiny `bit` droplets (room layer, size 4–7, hop up 70–130 px/s, gravity 700, 0.22–0.34 s, moving with the floor, par 1).
  - **Windy Ridge**: 16 tumbling `outside_gem` leaves outside + 7 bigger, faster ones in the room, and 14 dandelion `seed`s
    (24×24) in the room. A seed's base point drifts left on the breeze; the seed hangs under its parachute and swings like a
    pendulum: θ = θ₀·sin(ω·t + φ) (θ₀ 0.3–0.55 rad, ω 1.4–2.1 rad/s, both ×(1+0.6/0.8·windK)), drawn at
    `x = bx + L·sinθ`, `y = by + L·(1 − cosθ)`, `rot = 0.9·θ` (L 18–30 px). A gust pushes seeds hardest of all (eased,
    rate 2.2/s, toward ±260 px/s sideways / ±170 px/s vertical). Seeds that float out of y 40–445 re-enter from the upwind edge.
  - **Snowy Moonwood**: `snowflake`s in depths: outside 36 far (5–7 px) + 22 mid, room 22 (11–15 px), and 5 big `front`
    flakes (24–32 px, alpha 0.55–0.75). Nearer flakes fall faster and feel the gust more.
- **Gusts, any zone** (`gust(dir)` from the `gust` event, `calm()` on `gustEnd`; `windK` eases up at 2.2/s, down at
  1.4/s): `wind` streaks in the room (11/s · windK while windK > 0.3) fly along the gust: `back` from the right edge
  leftward 420–560 px/s, `fwd` from the left edge rightward, `up` from the floor upward (and `down` from the rail
  downward) at 315–420 px/s with a slight leftward drift. `rot` follows the motion; leftward streaks have `flipX −1`
  so the curl is never upside down. Leaning: pollen motes ±70/±45 px/s, sparkles ±60/±40, rain slant (headwind steeper,
  tailwind straighter, both layers), leaves ±300 px/s sideways and ±90 px/s vertical with faster tumble, seeds ±260/±170
  (eased) with a faster, wider swing, snow ±120·depth px/s sideways and an up-gust makes flakes hang
  (fall × (1 − 0.9·min(1, depth))), puffball air puffs ±80 px/s.
- `setLevel` fades the old ambient particles out over 1 s and fills the new ones over ≈1.5 s. `{instant:true}` fills at once.
- `steam(x,y)`: an air puff from a vent that rises (≈−35 px/s settling), grows 30–42 px/s and fades over 1.1–1.5 s.
  `burst('sparkle'|'bit'|'dust', x, y, n)` makes radial, dragged particles (bits fall with gravity) that fade in 0.45–0.95 s.
  All are in the front layer. Generic transients move with `−scrollSpeed·par` (bursts par 0, splashes par 1).
- A hard cap of **260** is enforced at insertion (new particles are refused). The 10-minute stress test peaks at ≤ 260.

## 8. Bot (`ZWW.Bot`)
- It thinks 20 times a second. Each time it simulates ≈1.2 s ahead for "tap now" and "wait", each followed by "tap
  whenever below yT" for six target heights. It uses the world's own gravity, flapVy and steam plus the current hit
  shapes shifted by the scroll. The ballistic steps are exact, plus the world's Euler bias, so 1/20 s steps are accurate.
- **Wind**: before each decision it builds a forecast table from `w.windAt(τ)` for every sim step: the vertical push
  gy(τ) (so it taps earlier before a down-gust and holds off before an up-gust, even during the warning), the scroll
  distance S(τ) = ∫ baseSpeed·mul (a headwind brings gaps later, a tailwind sooner) and Ziggy's x drift (the world's
  spring, integrated at 4 sub-steps). Ziggy's x relative to the shapes is `x0 + drift(τ) + S(τ)`.
- **Drifting gems**: the same forecast also integrates a resting gem under `gemWindX·gx`, `gemWind·gy` and drag
  (`F.GX/F.GY`), and each gem's own velocity decays as `v·(1 − e^(−gemDrag·τ))/gemDrag` (`F.E`); with the bob phase this
  gives where every gem will be. Skill 1 collects ≈ 92 % (Normal) / 96 % (Easy) of all spawned gems (6 seeds × 8 min).
- The cost of a plan: touching anything = 1000·(2 − t/T) (sooner is worse; the depth of the touch breaks ties). Being inside an
  8 px safety margin costs a soft penalty. A gem is worth −30, and there is a slight preference for mid-room. It taps when the
  best tap plan beats the best wait plan.
- `skill < 1` adds perception noise (12·k px), a reaction delay that the planner knows about (k·0.04–0.16 s) and lapses
  (k·0.15 per second, lasting k·0.25–0.7 s).
- Sweep (`--stats`, 10 seeds, 600 s cap; median survival; 2026-11-28 with wind in every chapter):

  | | 0.3 | 0.5 | 0.7 | 0.85 | 1 |
  |---|---|---|---|---|---|
  | Easy | 600 s | 600 s | 600 s | 600 s | 600 s |
  | Normal | 45 s | 116 s | 119 s | 93 s | 600 s |
  | Hard | 29 s | 54 s | 73 s | 92 s | 600 s |

  (10 seeds is noisy: the same sweep without wind on the fork gave Normal 0.5 / 0.85 = 58 / 141 s on other seeds.)
  Skill 1 survives 10 minutes on every difficulty (the test checks Normal). Easy is very forgiving. At about one gem
  per second, a battery comes back about every 15 s. That is on purpose for a young child. To make Normal/Hard stricter,
  lower `gemGroupChance` or raise `gemsPerBattery`.

## 9. Extra API (beyond the contract)
`w.zoneName`, `w.hangHook(o)`, `w.steamAt(x, y)`, `w.windAt(τ)`, `w.baseSpeed`, `w.spawn(kind, opts)` / `w.addGem(x, y, sprite)` / `noSpawn` (test hooks),
`World.darknessAt(dayT)`, `World.DIR`, `ZWW.GEOM` (sprite geometry), `pup.prevX`, `pup.propRate`, `pup.knock`, `pup.drift`/`driftV`, `gem.vx/vy`, `o.puffs` (vent),
`o.halfW`, `o.top`/`o.height` (stack), `o.gate`, the `wind.*` extras above, event extras (`bump.kind/part/id`,
`counter.cost`, `levelUp.score`, `levelUp.skip` from gotoLevel), and `hitShapes()` entries carry a `tag`
(`pup|gem|head|handle|chain|stack|vent|steam`).
