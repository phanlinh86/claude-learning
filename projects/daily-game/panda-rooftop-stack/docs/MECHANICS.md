# Tofu's Cupcake Skyline — Mechanics

Code: `game/js/world.js` (`TCS.World`, `TCS.World.CONFIG`), `game/js/weather.js` (`TCS.Weather`), `game/js/bot.js` (`TCS.Bot`), `game/js/rng.js`.
Contract: `docs/DESIGN.md` §1, §3, §6. Tests: `node tests/unit/run.js` (32 tests, ≈1.7 s). Sims: `node tests/sim/magnet.js` (magnet + pacing, ≈15 s), `node tests/sim/run.js` / `deep.js` (the scaffold's large playtest grids).

Units are logical px (y **down**) and seconds. Every length, speed and acceleration in CONFIG is given for `layout.unit = 100` (a 960×540 view) and multiplied by `u = unit/100` at use, so an iPhone plays exactly like a desktop window, only smaller. The world runs in fixed sub-steps of 1/120 s: the same seed + the same `drop()` times give the same game at any frame rate (tested 1/60 vs 1/30).

Internal names (DESIGN §3): `saucer` = Tofu's balloon, `crate` = bakery box, `apple` = cupcake, `pie` = birthday cake, `ghost` = Zib, `lantern` = fairy-light bulb, zones = planets.

The stacking physics (swing, fall, landing, pivot, topple, sway, camera, goal show) is the proven kitten-apple-castle / fox-moon-stack model, unchanged. **Removed:** the day-to-night light (`world.light ≡ 1`, `predictLanding().lit ≡ 1`, `litAt() ≡ 1`, `_dark() ≡ false`; `darkNoise`, `nightEnd`, `lightRate`, `glowBelow`, `appleGlowPoints`, zone `light` deleted). **New:** the **magnet** power-up and the four planets.

## 1. Rules (what the player sees)
- Tofu's balloon swings left and right (`x = cx + swingA·sin φ`, `φ += swingW·dt`): fastest in the middle, easing at the edges like a pendulum. The box hangs from her hook on a spring (ω 18 rad/s, ζ 0.6).
- One tap releases the box. It falls with the planet's gravity and keeps `inherit × balloon.vx` sideways (×difficulty).
- `dx` = box x − (top x + sway at the top): `|dx| ≤ perfectTol·w` **Perfect** (snaps to centre, combo +1, a fairy-light bulb is hung, tower barely sways); `|dx| ≤ w_top/2` **Edge** (stays, combo resets, sway kick, `assist` slides it part-way back); `|dx| ≤ (w_top + w)/2` it pivots on the corner and tumbles; otherwise a clean miss.
- **Centre of mass:** after each box that stays, every joint from the plinth up is checked; the lowest joint whose upper COM is past its support's edge topples everything above it (one heart).
- Miss or topple = −1 heart (one per drop). 0 hearts → the tumble finishes → game over.
- **Cupcakes:** each new box may bring 1–2 floating cupcakes (≤ 3 alive) in the gap between the hanging box and the tower top. A falling box catches any it touches: **+5**, or **+10 for a magnetic box** (event `apple` with `magnet: true`, `glow` = same value).
- **Birthday cake:** every 5 cupcakes → +1 heart up to max (event `pie`, `gained`).
- **Score:** stay +10; Perfect +10 × min(combo, 5); cupcake +5/+10; goal 100 × (zone + 1) × (loop + 1).
- **Goal** (10/12/13/15 boxes, +1 per loop) → flag + Zib's show (3.0 s) → travel (1.2 s) → next planet, +1 heart. After Neptune: Moon again, swing +12 %/loop (cap ×1.6), g +6 %, perfect zone −6 % (floor ×0.8).

## 2. The magnet power-up
### Spawning
- `world.magnetList[]` holds `{id, x, y, prevX, prevY, r, t, rot, prevRot, state: 'float'|'collected'|'gone', life, sy, baseY, ph, fade}`; at most one is `float`.
- A counter `_magN` counts **placed, non-magnetic boxes while nothing magnetic is around** (no floating magnet, `charges === 0`, no magnetic box falling). When it reaches `planet.magnetEvery` = round(zone.magnetEvery × difficulty.magnetEvery) — Moon 4, others 5 on Normal; Easy ×0.6 (2, 3, 3, 3); Hard ×1.2 (5, 6, 6, 6) — the next new box spawns a magnet (event `magnetSpawn {magnet, x, y}`) and the counter resets. It restarts at 0 on every planet.
- Position: in the cupcake band (same band as cupcakes), 80 % over the drop path (top x ± 0.45 box), 20 % anywhere on the swing; never within `minGap` of a cupcake (cupcakes also avoid it). It uses its own RNG stream `world.mrng = rng.fork('magnet')`, so it is deterministic per seed.
- It floats exactly like a cupcake (follows the camera target, bob 0.06 unit at 2.6 rad/s, pendulum rock 0.14 rad). It lives `CONFIG.magnet.life` = 3 new boxes, then pops: `state 'gone'` + event `magnetGone {magnet, x, y}` (also at the goal, or if the tower grows into it).

### Catching and charges
- A falling box whose rectangle overlaps the magnet's circle (r 0.25 unit) catches it: `state 'collected'` (it zips up to Tofu's hook and fades in 0.45 s), event `magnet {magnet, x, y, charges: 3}`, `world.magnet = {charges: 3, active: true}`, `world.magnets++`, `stats.magnets++`.
- `drop()` with `charges > 0`: the released box gets `crate.magnetic = true`, charges −1, event `magnetDrop {crate, x, y, charges}` (emitted right after `drop`).
- `world.magnet.active` = `charges > 0 || (falling box is magnetic)`. Charges carry over to the next planet.
- `world.giveMagnet()` (test/debug): charges = 3, emits `magnet` at Tofu's hook (`magnet: null`).

### The magnetic fall (the curve)
The spec's lateral law `ax = k·(targetX − x) − c·vx` is applied in the frame that moves with the box's **plain** ballistic path, so the inherited drift and the planet's drag stay exactly as without a magnet:

```
x(t) = xp(t) + ξ(t)          xp = the plain fall (exact constant-g + drag integrator)
ξ''  = k·(D − ξ) − c·ξ'       ξ(0) = ξ'(0) = 0,  |ξ''| ≤ maxAcc·u      (semi-implicit Euler, h = 1/120 s)
e    = targetX − land         land = where the box would land plainly: x0 + drift(T), T = √(2·dist/g)
D    = e                      if |e| ≤ R            (R = reach·w)
     = sign(e)·R·(1 − smoothstep((|e| − R)/F))   if R < |e| < R + F   (F = fade·w)
     = 0                      beyond R + F           (exactly the plain path: no teleport)
targetX = top crate's rest x + tower sway at the top (or the plinth centre), re-evaluated every step
```

- k = 48 /s² (ω 6.9 rad/s), c = 12.5 /s (ζ ≈ 0.9: overshoot < 0.2 %). The fall is short — 102 px at unit 100, 0.53 s on the Moon to 0.42 s on Neptune — so ωt ≈ 2.9–3.7 and ξ reaches ≈ 80–90 % of D: a release 1 box off lands 0.1–0.2 box off; a near miss becomes a stay or a Perfect.
- Because ξ starts with zero speed and acceleration builds up, the sideways speed peaks mid-fall: the box draws an S-curve, never a snap (tested: no per-step move > 4 % of the travel, monotonic toward the centre, speed peak strictly inside the fall).
- `|D| ≤ R` = 1 box width, so the pull can never move a box more than one width (tested at 1.3 w). Landing offset vs plain offset is continuous and monotonic (tested 0.2–2.0 w), slope ≈ residual inside the reach and ≤ 1 + 1.5·R/F ≈ 2.9 in the fade band, so aiming still matters.
- `predictLanding()` replays the same integrator (sway spring + magnetic offset) and returns `magnetic: true`; its dx equals the real landing to 1e-6 (tested), so the drop guide shows the curved landing.
- `crate.mag = {xp, vxp, xi, xiv, land, D}` (renderer may read `xi` / `D` for a field effect; `vx` is the total sideways speed).

### Cupcakes pulled in
- While a magnetic box falls, every floating cupcake whose centre is within `pull` = 1.6 unit of the box centre leaves its float: `apple.pulled = true` (it stays `state 'float'` so the renderer draws it normally), event `applePull {apple, x, y}`.
- Start velocity = the bob's vertical speed + a "hop" of 3 unit/s at right angles to the line to the box, on the upper side (it pops out and arcs over).
- Flight: `a = pullK·(box − p) − pullC·(v − v_box)`, pullK 70 /s² (ω 8.4), pullC 7 /s (ζ ≈ 0.42), damping on the velocity **relative** to the box so it rides along with the falling box. Flights last ≈ 0.1–0.15 s over 40–80 px with a 4–8 px bulge (tested curved, no jumps). It is caught when its circle touches the box (or after `pullMax` 1.2 s): normal `apple` event, `magnet: true`, +10. If the box landed meanwhile it flies to the landed box (sway included); if the box is gone it fades.

## 3. Physics model (kept from the scaffold)
- **Fall:** `vx0 = inherit·balloon.vx`, exact for constant g (`y += vy·h + ½gh²`), exact exponential drag on vx; tiny cosmetic spin `vx·0.0006`.
- **Squash** `clamp(vy/900u, 0.15, 0.65)`, decays 7/s. Perfect snap / assist slide 28/s (95 % in 0.11 s).
- **Pivot:** rigid body about the corner, `α = g·Σm·x_arm/Σm(k² + r²)`, ω₀ = 0.55·v·arm/(k² + r²), released at 0.6 rad with Ω×r + 60u px/s push. **Tumble:** ballistic + spin, plinth/ground contacts on the rotated box's lowest point, one bounce (0.3), rests 0.55 s, fades 0.4 s.
- **Sway:** `sway'' = −ω²sway − 2ζω sway'`, ω 3.4, ζ 0.34, kick 1.3·dx (×0.25 perfect) + 0.06·vx, ×min(1, n/4) × difficulty, clamp ±0.32 unit; shape `((groundY − y)/H)^1.5`. Bulbs are damped pendulums driven by the sway acceleration (ω 5.8, ζ 0.12).
- **Camera:** critically damped (ω 5) to `min(0, topY − crateH − topLine)`, guard keeps the top at/below topLine; travel glides down with a C¹ smoothstep.
- **Floating things** (cupcakes, magnet): anchored where the camera is heading (`baseY` follows at 3/s), bob `0.06 unit·sin(φ + 2.6t)`, rock `0.14·cos(φ + 2.6t)` (a quarter period ahead: hanging from a string).
- **Light:** `light = 1`; `dayT = zone + eased progress` (0 → 4, renderer may use it); `lightTint = zone key`. `lights()` = halo list `[{x, y, r, a, kind}]` with kinds `tofu` (was `ziggy`), `held`, `falling`, `lantern` (top 10), `apple` (every floating cupcake), `magnet`, `flag`, `ghost`.

## 4. CONFIG (world.js) — changed / new keys
| Key | Value | Why |
|---|---|---|
| applePoints / magnetApplePoints | 5 / 10 | REQUIREMENT ("magnet cupcakes" +10) |
| pieEvery | 5 | a birthday cake = +1 heart |
| magnet.charges / life | 3 drops / 3 new boxes | REQUIREMENT; a magnet waits long enough to be aimed at |
| magnet.r / onPath | 0.25 unit / 0.8 | matches the 0.5-unit drawing; most good drops grab it |
| magnet.k / c | 48 /s² / 12.5 /s | ω 6.9, ζ 0.9: 80–90 % of the pull inside a 0.42–0.53 s fall, visible S-curve, no overshoot |
| magnet.reach / fade | 1.0 / 0.8 box | full help for a box landing within one width; fades out by 1.8 widths (0.6 gave a landing-map slope of 3.5) |
| magnet.maxAcc | 6000u px/s² | safety cap (k·R·w ≈ 5300 on Normal) |
| magnet.pull / pullK / pullC / pullHop / pullMax | 1.6 unit / 70 /s² / 7 /s / 3 unit/s / 1.2 s | cupcakes near the box swoop in on a short arc (hop 1.6 gave a ≈2 px bulge: too straight) |
| lights.* | tofu 2.0/1, held 1.1/0.6, falling 0.9/0.45, lantern 1.5/0.9, apple 0.55/0.5, magnet 0.7/0.6, flag 1.2/1, ghost 1.1/0.55 | halo radii (unit) / strength for the renderer only |
| difficulty.*.magnetEvery | easy 0.6, normal 1.0, hard 1.2 | Easy sees a magnet every 2–3 boxes |

### Planets
| zone | key | g (u px/s²) | swingW (rad/s) | drag (1/s) | cupcake chance | goal | magnetEvery |
|---|---|---|---|---|---|---|---|
| 0 | moon | 760 | 1.75 | 0 | 0.55 | 10 | 4 |
| 1 | mars | 980 | 1.95 | 0.1 | 0.6 | 12 | 5 |
| 2 | saturn | 1120 | 2.2 | 0.15 | 0.6 | 13 | 5 |
| 3 | neptune | 1220 | 2.35 | 0.1 | 0.65 | 15 | 5 |

(The ramp is the scaffold's dawn/noon/sunset/night ramp, playtested there.) Difficulty (unchanged + magnetEvery): easy swing 0.52, box 1.45, perfectTol 0.22, 5 hearts, inherit 0.5, sway 0.65, assist 0.6 · normal 1/1/0.15/3/1/1/0.5 · hard 1.22/0.9/0.11/3/1.15/1.25/0.35. Every other CONFIG key is the scaffold's, documented inline in world.js.

## 5. Weather (`TCS.Weather`)
Same API: `setLevel(zone, {instant})`, `resize(w, h)`, `update(dt, camY)`, `burst(...)`, `particles[]`, `ambient {tint}`.
Particle fields: `sprite` (= `particles/<sprite>.svg`, renderer key `'p_' + sprite`), `x`, `y`, `size`, `rot`, `flipX`, `alpha`, `layer` ('back'|'front'), `world` (true → world coords, draw at y − camY), `glow` (additive), **`tint`** (new: null or a css colour) — plus internal fields (`kind`, `depth`, `band`, …).

| planet | ambient (960×540, ×area) | motion |
|---|---|---|
| moon | 22 `firefly` (glow), 18 twinkle `sparkle` (glow), a `shoot` star every 6–10 s | fireflies wander on two incommensurate sines + a weak home spring and blink (alpha 0.12–1); the shooting star (glow, 44 u px) streaks across the upper sky at 620–820 u px/s, turned along its path (`rot`, `flipX` when flying left), leaving ≤ 16 fading `sparkle` trail bits |
| mars | 14 `skylantern` (glow, 80 % back), 12 warm twinkles (`tint '#ffd59a'`) | rise at 14–26 u px/s with a pendulum sway x = A sin φ, tilt ∝ cos φ (follows the sideways speed), gentle flicker |
| saturn | 36 `sprinkle` with pastel `tint`s (7 colours), 12 twinkles | tumble (spin 2.2–4.5 rad/s), pendulum side flutter, sink slower when broadside |
| neptune | 54 `snow` in 3 depth bands, 6 twinkles | far/mid/near: size 4–6/7–10/11–15 (×1.4), fall 16–22/26–34/40–52, alpha 0.35–0.5/0.55–0.72/0.78–0.95, sway 5–18, parallax 0.25/0.55/1; only the near band is front layer |

Front-layer ambient particles never sit in `cx ± 1.6 unit` (drawn on the back layer there). Total < 140 always (cap 139; bursts never starve the ambient set).

**Bursts** (world coords): `burst(kind, x, y)` with kind ∈ `land` (puff ×7, up), `perfect` (sparkle ×10 + star ×6, glow), `miss` (puff ×8 + star ×4), `apple` (crumb ×8 + sparkle ×5), `pie` (heart ×8 rising + star ×8), `goal` (star ×18 + sparkle ×16), `magnet` (a ring of 14 `magspark` evenly spaced + sparkle ×6, glow), `magnetDrop` (magspark ×8 in a downward cone, glow). `burst(kind, x, y, {scale})` scales the counts. The scaffold's raw form `burst(sprite, x, y, n, opts)` still works (opts gains `ring`, `tint`).
Sprites used: `star, sparkle, puff, heart, spark` (raw form only), `crumb, sprinkle, firefly, skylantern, snow, magspark, shoot` — all in DESIGN §5.3.

## 6. Bot (`TCS.Bot`)
- No darkness noise. Timing error τ ~ N(0, (1 − skill)·0.12 s), aim error N(0, (1 − skill)·0.12·w), skilled bots lean against the tower's drift, casual ones let chances pass.
- Crossing logic fixed (found through the magnet's steep fade band): an early tap fires only while dx − aim is **approaching** 0; an on-time/late tap fires τ after a real **sign change**. The old rule also fired while dx was moving away fast ("just passed"); fixing it raised skill-0.9 Normal plain Perfects at loop 1 from 71 % to 90 %.
- With a magnet charge the bot aims at the centre (no lean correction: inside the reach an off-centre aim is unreachable). A floating magnet within 0.9 box of the drop path shifts its aim toward it by ≤ 0.3·(1 − 0.7·skill) box with probability 0.35 + 0.5·skill (low priority; it never steers for cupcakes).

## 7. Sim results (`node tests/sim/magnet.js --seeds 16 --time 480`)
Bots tap fast (0.3–0.8 s think), so the human-like models (`kid6` ≈ a 6-year-old, `adult`) are the pacing reference. "OFF" = same seeds with `magnetEvery = ∞`.

| diff / player | game over % | survival p50 s | levels p50 | moon clear % | moon time p50 s | level time p50 s | magnets spawned / level | magnets caught / level | Perfect % magnetic drops | Perfect % plain drops | Perfect % all | Perfect % all, magnet OFF | level time p50, OFF | survival p50, OFF | magnet cupcakes % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| easy bot0.35 | 0 | 480 | 9 | 100 | 50 | 50 | 2.12 | 1.88 | 83 | 76 | 78 | 77 | 50 | 480 | 47 |
| easy bot0.5 | 0 | 480 | 10 | 100 | 47 | 46 | 2.10 | 1.87 | 90 | 86 | 87 | 88 | 46 | 480 | 43 |
| easy bot0.7 | 0 | 480 | 11 | 100 | 43 | 43 | 2.04 | 1.82 | 99 | 96 | 97 | 98 | 45 | 480 | 43 |
| easy bot0.9 | 0 | 480 | 11 | 100 | 40 | 41 | 2.14 | 1.89 | 100 | 100 | 100 | 100 | 41 | 480 | 42 |
| easy kid6 | 6 | 480 | 6 | 100 | 64 | 78 | 2.07 | 1.77 | 99 | 55 | 69 | 53 | 80 | 480 | 39 |
| easy adult | 0 | 480 | 9 | 100 | 47 | 48 | 2.14 | 1.86 | 100 | 90 | 94 | 89 | 48 | 480 | 42 |
| normal bot0.35 | 100 | 109 | 2 | 75 | 38 | 41 | 1.73 | 1.62 | 65 | 34 | 39 | 35 | 45 | 106 | 25 |
| normal bot0.5 | 88 | 203 | 4 | 94 | 30 | 42 | 1.55 | 1.42 | 65 | 37 | 43 | 37 | 39 | 156 | 33 |
| normal bot0.7 | 31 | 480 | 12 | 100 | 25 | 38 | 1.50 | 1.31 | 73 | 48 | 55 | 50 | 39 | 480 | 33 |
| normal bot0.9 | 0 | 480 | 15 | 100 | 23 | 29 | 1.43 | 1.26 | 92 | 86 | 87 | 89 | 29 | 480 | 31 |
| normal kid6 | 100 | 70 | 1 | 50 | 61 | 61 | 1.89 | 1.56 | 97 | 21 | 31 | 20 | 63 | 63 | 22 |
| normal adult | 25 | 480 | 9 | 100 | 43 | 47 | 1.42 | 1.28 | 99 | 44 | 57 | 42 | 48 | 480 | 30 |
| hard bot0.5 | 100 | 47 | 1 | 50 | 42 | 44 | 1.80 | 1.60 | 46 | 21 | 25 | 25 | 43 | 84 | 20 |
| hard bot0.7 | 94 | 276 | 6 | 100 | 33 | 38 | 1.32 | 1.18 | 60 | 29 | 36 | 29 | 37 | 309 | 25 |
| hard bot0.9 | 0 | 480 | 14 | 100 | 20 | 34 | 1.19 | 1.06 | 73 | 54 | 58 | 55 | 34 | 480 | 26 |
| hard adult | 69 | 405 | 7 | 100 | 39 | 43 | 1.35 | 1.19 | 98 | 28 | 42 | 30 | 44 | 167 | 25 |

(19 s wall)

Reading it:
- **Pacing:** human models take 47–78 s per level (Easy kid6 78 s, Normal adult 47 s); bots 29–50 s. In the 45–90 s target for people.
- **Moon on Easy is easy for a 6-year-old:** kid6 clears it in 100 % of games (p50 64 s), 6 % game overs in 8 minutes; with 5 hearts and cakes most kids play on endlessly.
- **Magnets:** caught 1.3–1.6 per level on Normal (target 1–2), ≈1.8–1.9 on Easy, ≈1.1–1.2 on Hard (≈2.1 / 1.5 / 1.2–1.8 spawned per level).
- **Magnet effect:** human models land 97–100 % of magnetic drops Perfect vs 21–55 % plain (overall Perfect: Easy kid6 69 vs 53 %, Normal adult 57 vs 42 %). It extends Hard adult survival (405 vs 167 s p50) but barely changes level time. The stock bot aims via `predictLanding` and is already accurate, so it gains less (Normal 0.7: 73 vs 48 %).
- About a quarter to a half of cupcakes are caught as +10 magnet cupcakes.

## 8. Tests (`node tests/unit/run.js`, 32 tests ≈ 1.7 s)
RNG, layout, determinism (seed + frame-rate), saucer swing, fall arcs (½gt², drag), predictLanding purity/accuracy, perfect/edge/miss/pivot, COM topple, scoring (+5/+10 magnet), cupcakes, cakes, light ≡ 1, bulbs, lights() kinds, goal show + Zib, all 4 planets + 2 loops (keys, goals), game over, drop buffer, sway, setLayout (incl. magnet), camera, **magnet spawn determinism / ≤ 1 alive / every N / life + magnetGone**, **catch → 3 charges → magnetDrop ×3**, **magnetic curve (closer to centre, smooth S-curve, monotonic map, far release untouched, bounded pull, prediction exact)**, **cupcake pull (curved, caught, +10, out-of-range untouched)**, weather bounds / sprites / fields / column rule for every planet and 5 screen sizes, weather motion (fireflies, shooting star orientation + rate, sky lanterns, sprinkles, snow depth), bot on every difficulty, Easy moon for a 6-year-old bot, 10 simulated minutes in ≈0.2 s.
