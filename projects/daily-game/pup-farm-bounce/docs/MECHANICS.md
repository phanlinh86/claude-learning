# Cogsy's Firefly Farm — mechanics

Files: `game/js/rng.js`, `world.js`, `weather.js`, `bot.js`; tests: `tests/unit/run.js` (`node tests/unit/run.js`, add `--stats` for the bot report), `tests/sim/playtest.js` (high-speed playtest), `tests/sim/deep.js` (deep playtest with CONFIG patches).
Contract: `docs/DESIGN.md` §2 and §5. Units: **u** and seconds, **y up**, ground line y 0, field x 0…16, ceiling 8.6, Cogsy's bounce line (mat top) 1.35.
Forked from Wisp's Rooftop Bounce. Kept: 1/120 s steps with px/py interpolation, swept circle-vs-box collisions, the lantern (= the fork's magnet: pull, hold, release), fireflies (= gems), hearts, combo, net, anti-stall clock. New: **ballistic gravity arcs** with a per-biome gravity, `previewArc`, gravity easing, ballistic anti-stall, farm layouts, biome weather.

Internal names stay from the fork: fireflies are `gem*` in state and events, the lantern is `magnet*`.

## 1. The gravity twist

| Thing | Formula |
|---|---|
| Gravity | ball acceleration `ay = −g`, `g = gBase(difficulty) · ZONE_G[biome] · s²` |
| Biomes | `ZONES = ['orchard','meadow','patch','pond']`, `ZONE_G = [1, 0.75, 1.15, 0.45]`, labels `normal / floaty / heavy / moon` |
| Tempo s | `(1 + 0.04·biome + 0.06·min(round, 3)) · (1 + min(15 %, 1 % per 8 mat hits this life))`; max 1.30 · 1.15 = 1.495 |
| Launch (every one: mat bounce, serve, lantern release, hay-net) | `vy = sqrt(2·g·(APEX_Y − y0))` so **every arc peaks at APEX_Y = 1.57 + 6.3 = 7.87** (ball centre; its top just reaches the top row's edge 8.0, 0.5 u under the ceiling). `vx = o · tan(40°) · vy` with `o = clamp(offN + clamp(0.02·mat vx, ±0.2), ±1)` |
| Hit offset | `offN = (x_cross − paddle.x)/(w/2 + r)`, −1…1: centre = straight up, edge = 40° from vertical. An arc travels `2·tan(a)·H` sideways by its apex: 10.6 u at the edge ≈ what the fork's straight 60° line did |
| Tempo effect | launch speed ×s, g ×s²: same apex, flight time ÷s |
| Time to apex | `sqrt(2H/g)`; flight time ∝ 1/sqrt(g) (tested: t·sqrt(g) constant within 1 %) |
| Gravity ease | at each biome start `gravity.g` goes from the previous biome's g to the new target with a smoothstep over **1.0 s** (`GRAV_EASE`); the first biome after `reset()` starts **at** its target (nothing to ease from). The rally ramp changes `target` instantly at the mat hit, before the launch is computed |
| Events | `gravity {g (target), mult, label, zone}` at `reset()` (biome 0) and right after every `levelUp` |
| Walls / ceiling / blocks | elastic: walls flip vx, ceiling flips vy, a block flips the axis of least penetration (energy conserved, tested to 2 %) |
| Block top | after a bounce off a block's **top**, `vy ≥ 1.5 u/s` (`MIN_TOP_VY`) so a ball can't settle on a block |
| Integration | each micro-step is exact for constant g: `x += vx·t; y += vy·t − g·t²/2; vy −= g·t`. The flight is the true parabola, so `previewArc` samples it analytically and matches the real flight to < 1e-6 u before the first contact (tested ≤ 0.05 u) |
| Speed cap | `V_MAX` 26 u/s (safety only; the fastest real launch is ≈ 22.9 u/s: Hard, Patch, round 4, full rally ramp) |

### Measured arcs (round 1, tempo of that biome, no rally ramp)

| diff | gBase | orchard (1 g) | meadow (0.6 g, before QA) | patch (1.3 g, before QA) | pond (0.45 g) |
|---|---:|---|---|---|---|
| easy | 4.6 | g 4.60, apex in 1.66 s | g 2.99, 2.06 s | g 6.98, 1.35 s | g 2.60, 2.21 s |
| normal | 6.9 | g 6.90, **1.36 s** (target 1.35) | g 4.48, 1.68 s | g 10.46, 1.10 s | g 3.89, 1.80 s |
| hard | 8.6 | g 8.60, 1.22 s | g 5.58, 1.51 s | g 13.04, 0.98 s | g 4.85, 1.62 s |

Launch vy at 1 g: Easy 7.6, Normal 9.3, Hard 10.4 u/s. Apex measured 7.870 in every cell (tolerance 2 %).

## 2. previewArc (the dotted aim guide)
`world.previewArc(off, maxT = 1.6, px = paddle.x)` → `[{x, y}, …]`:
- launch point `x0 = clamp(px + off, r, 16 − r)`, `y0 = 1.57`; `off` (u from the paddle centre) defaults to `ball.stuckOff`;
- the same launch rule as the real one (current g, the mat's current vx nudge, and the anti-stall steering when it would apply — never during a serve);
- points at t = 0, 0.05, 0.10 … s; it stops at the first wall / ceiling / block contact (found by 1/240 s steps + bisection; the contact point is the last point, not on the 0.05 grid) or at maxT;
- pure: no state, no RNG.

**Serve offset:** `_toServe()` pre-rolls the serve offset (0.15–0.4 × reach, random side) into `ball.stuckOff`, and the waiting ball **sits at** `paddle.x + stuckOff` (clamped to the field) — exactly like a lantern-held ball. So during `serve` and while `ball.stuck`, render can draw `previewArc()` with no arguments and it is the arc `serve()` will fly (as long as Cogsy is still; a moving mat adds its nudge at the moment of the tap).

## 3. Rules

| Thing | Rule |
|---|---|
| Phases | `serve` (ball on the mat at its serve offset; tap or auto-serve after 3 s) → `play` → `clear` (2.5 s, no ball: the trot transition) → next biome's `serve`; `over` at 0 hearts |
| Mat bounce | only while the ball moves down and its bottom crosses y 1.35 within x ±(w/2 + r) of Cogsy's centre (crossing x interpolated inside the micro-step). The ball restarts from the line with the launch rule. Sets `paddle.squash = 1` (decays e^(−9t)), resets `combo` |
| Blocks | `block` 1 hit, `tough` 2 hits, `gem` (firefly jar) 1 hit, `magnet` (lantern block) 1 hit. Round ≥ 2: each `b` becomes tough with 15 %·round (max 45 %) |
| Firefly drops | block 25 %, tough 50 %, jar 100 %, lantern block never (drops the lantern bubble). Colour 0/1/2 |
| Combo | hits since the ball last touched Cogsy; hits 3, 4, 5… +5; `combo` event at 3, 5, 8, 12… |
| Fireflies | their own flutter, **not** the biome gravity: pop up 1.5 u/s, gravity 6 u/s² + linear drag k = 2.7 /s → terminal **2.2 u/s**; sway 0.3–0.6 u/s (2.2–3.5 s period); spin 1.2–2.6 rad/s; `flap` wing phase in [0, 2π) advancing 12.5–15.5 rad/s (×1.4 while pulled). Caught in x ±(w/2 + 0.25), y 0.2…1.8 → +25. Missed below −0.3 |
| Lantern bubble | pops 1.2 u/s, terminal 1.8 u/s, sway 0.5 u/s, `wob` phase 5 rad/s. Catch → `magnet.t = magnet.max` (12/10/8 s) |
| Lantern pull | items within 6 u of (paddle.x, 0.9): 14 u/s² toward it, drag 1.5 /s, cap 7 u/s → smooth curve in |
| Lantern hold | while `magnet.t > 0.3`, a landing ball is held: `stuck`, `stuckOff` = landing offset (±w/2), `stuckT` 1.5 s; follows Cogsy; never lost |
| Release | `serve()` (`release {auto:false}`), `stuckT` out or lantern end (`auto:true`). Launch rule from where it sits, offset → arc; keeps the stall clock; steered during a stall |
| Hay-net | `net.saves` = 12 / 1 / 0 per biome. Catches the ball centre at y 0.3 and relaunches it with a **normal launch** (to the same apex) at offset 0.1–0.4 toward the middle, steered during a stall |
| Hearts | start 3, max 5; −1 when the ball falls below −0.3; +1 per 10 fireflies, +1 per biome |
| Biome clear | +100 + 20 × hearts, +1 heart, `clear` 2.5 s, then `levelUp` + `gravity`. After the pond: round 2 in the orchard |
| Anti-stall | no block hit for 3 s (hold time not counted, releases don't reset it) → every mat launch, release and net relaunch blends vx toward a **ballistic solve** (50 % at 3 s → 100 % at 6 s): the nearest block (|dx| + 0.3·dy) that has a solution, trying (1) its underside on the way **up** — `t = (vy − sqrt(vy² − 2g·dy))/g`, `vx = dx/t` — then (2) its top on the way **down** — `t = (vy + sqrt(…))/g`, a much longer reach — each direct or banked off a wall, `|vx| ≤ tan40°·vy`. No solution: 30–90 % of the max vx toward the nearest block, from a hash of the hit count (deterministic, varies per hit). The down-branch was added after the playtest found 63 s stalls on a last corner lily pad (up-branch reach is only ≈ 2–5 u) |
| Cogsy face | `oops` > `cheer` > `magnet` (lantern) > `left`/`right` (|vx| > 1.5) > `idle` |

## 4. Layouts (farm shapes)
Grid: column c centre x = 8 + (c − 4.5)·1.48; rows bottom-aligned at y 4.33, pitch 0.57 (7 rows → top edge 8.0).

| Apple Orchard — apple tree (36, 0 t, 2 g, 2 m) | Dandelion Meadow — windmill (36, 2 t, 2 g, 2 m) | Pumpkin Patch — two pumpkins + a little one (42, 4 t, 2 g, 2 m) | Moonlit Duck Pond — duck on lily pads (35, 2 t, 2 g, 2 m) |
|---|---|---|---|
| `..bbbbbb..`<br>`.bbgbbbbb.`<br>`bbmbbbbgbb`<br>`.bbbbbbmb.`<br>`....bb....`<br>`....bb....` | `bb......bb`<br>`.bb....bb.`<br>`..bgbbgb..`<br>`..bbmbbb..`<br>`.bb.bb.bb.`<br>`bm..bb..bb`<br>`...tbbt...` | `..b....b..`<br>`.bbb..bbb.`<br>`bbgb..bgbb`<br>`tbbm..mbbt`<br>`bbbb..bbbb`<br>`.bb.bb.bb.`<br>`...tbbt...` | `......bb..`<br>`.....bgbb.`<br>`......bb..`<br>`b....bbb..`<br>`bbbbbbbbb.`<br>`.bbmbbgbb.`<br>`tb..mb..bt` |

The orchard (6 rows, top edge 7.43) leaves room above the crown for the ball to rattle; no tough blocks (a 6-year-old on Easy). The patch has an open middle lane (columns 4–5) to get above the pumpkins.

## 5. Input
- `setPaddleTarget(x)`: critically damped spring ω = 18 /s, |vx| ≤ 20 u/s.
- `movePaddle(±1)`: keys, clears the pointer target; `movePaddle(0)` releases the keys.
- `serve()`: serves in `serve`, releases a held ball in `play`.

## 6. CONFIG (world.js)

| Key | Value | Why |
|---|---|---|
| `STEP`, `MICRO` | 1/120 s, 0.1 u | fixed step; micro-steps `n = ceil((|v| + g·h)·h / 0.1)` so the ball never moves > 0.1 u per collision check (thinnest gap 0.94 u) |
| `FIELD_W`, `CEIL`, `PADDLE_Y`, `LOST_Y`, `NET_Y`, `BALL_R` | 16, 8.6, 1.35, −0.3, 0.3, 0.22 u | DESIGN §2 |
| `APEX_H` (→ `APEX_Y`) | 6.3 u (→ 7.87) | every arc's apex: reaches the top row, stays under the ceiling |
| `MAX_ANGLE` | 40° | edge launch; 2·tan40°·H = 10.6 u sideways by the apex (the fork's 60° straight line ≈ 10.9 u) |
| `NUDGE_K`, `NUDGE_MAX` | 0.02 offN per u/s, 0.2 | a swipe helps, the hit point rules |
| `SERVE_OFF` | 0.15–0.4 × reach | never dead straight; pre-rolled so the preview is exact |
| `MIN_TOP_VY` | 1.5 u/s | no resting on a block top |
| `GRAV_EASE` | 1.0 s | gravity change is felt gently |
| `V_MAX` | 26 u/s | safety cap |
| `AUTO_SERVE` | 3 s | a waiting child is never stuck |
| `PADDLE_SPEED`, `PADDLE_OMEGA`, `KEY_RESP`, `SQUASH_RATE` | 20 u/s, 18 /s, 22 /s, 9 /s | as the fork |
| `SPEED_ZONE`, `SPEED_ROUND`, `LOOP_CAP` | 4 %, 6 %, 3 | tempo ramp per biome / round |
| `SPEED_HITS`, `SPEED_HIT_STEP`, `SPEED_HIT_CAP` | 8, 1 %, 15 % | rally ramp per life |
| `COLS`, `BRICK_W`, `BRICK_H`, `GAP_X`, `BOTTOM_Y`, `ROW_PITCH`, `TOP_Y` | 10, 1.4, 0.5, 0.08, 4.33, 0.57, 7.75 u | the grid |
| `HIT_COOLDOWN` | 0.05 s | one contact = one hit |
| `GEM_P` | 0.25 / 0.5 / 1 / 0 | drop chances |
| `GEM_POP`, `GEM_G`, `GEM_FALL` | 1.5 u/s, 6 u/s², 2.2 u/s | a hop then a flutter fall, ≈ 1.4 s from the lowest row |
| `GEM_SWAY`, `GEM_SWAY_W`, `GEM_SPIN`, `GEM_FLAP` | 0.3–0.6 u/s, 1.8–2.8 rad/s, 1.2–2.6 rad/s, 12.5–15.5 rad/s | flutter + wing flap (≈ 2.2 flaps/s) |
| `BUBBLE_*` | fall 1.8, pop 1.2, sway 0.5 u/s, 2.2 rad/s | the lantern floats down slower |
| `CATCH_*`, `ITEM_LOST_Y` | pad 0.25, y 0.2…1.8, −0.3 | generous catch box |
| `MAGNET_*` | 6 u, 14 u/s², 7 u/s, 1.5 /s, cy 0.9, warn 2 s | lantern pull |
| `STICK_T`, `STICK_MIN_T` | 1.5 s, 0.3 s | hold time to aim |
| `HEARTS`, `MAX_HEARTS`, `GEMS_PER_HEART` | 3, 5, 10 | REQUIREMENT |
| `ANTI_STALL` | 3 s | see Anti-stall; worst no-block gap in the playtest after the down-branch: 13.7 s |
| `CLEAR_T`, face timers, `PTS`, `COMBO_FROM`, `TOUGH_LOOP` | as the fork | |
| `DIFF.easy` | gBase **4.6**, paddleW **4.2**, netSaves **12**, magnetT 12 | a 4–6-year-old: slow arcs (1.66 s to apex), wide mat, forgiving net |
| `DIFF.normal` | gBase **6.9**, 2.5, 1, 10 | mat → apex 1.35 s at 1 g |
| `DIFF.hard` | gBase **8.6**, 2.1, 0, 8 | |

## 7. Collision method
Every 1/120 s step: save px/py, ease gravity, move Cogsy, tick the lantern, move items, then the ball: held → follow Cogsy; serve → sit at the serve offset; otherwise micro-steps, each:
1. exact ballistic move;
2. walls / ceiling: mirror the position, flip the component (`wall` event);
3. blocks: closest point on each live box, overlap if < r; least-penetration axis among those moved into; the deepest contact gives the **single reflection** (flip + push-out, top face → vy ≥ 1.5); every overlapping block moved into takes a hit (corners break two);
4. Cogsy: crossing of the bounce line going down → hold (lantern) or the launch rule;
5. net / lost.

## 8. Weather (`weather.js`, logical screen px)
Hard cap **90** (dying ones count), counts × area factor 0.7…1.3, crossfade 1.2 s out / 0.8 s in, ≤ 3 spawns per frame. Fall speeds scale with sqrt(ZONE_G) like a terminal velocity would. Optional `flap` (0…1) on petals, seeds and leaves = how face-on the flat thing is (render squashes x by `0.35 + 0.65·flap`).

| Biome | Particles | Motion |
|---|---|---|
| orchard | 16 `p_petal`, 14 `p_mote`, 3 `p_sparkle` | petals: falling-leaf pendulum — `x = x0 + A·sin(ωt)`, `vy = v0·(0.3 + 0.95·cos²(ωt))` (fast at the bottom of the swing, hanging at the ends), tilt 0.6·cos, edge-on at the turn; v0 24–34 px/s, drift 5–14 px/s. Motes: smoothed random walk (±9 px/s, slight sink), sin² shimmer, 8–14 s life. Sparkles: sun glints (0.5–0.9 s flash after a 0.5–3 s wait) |
| meadow | 24 `p_seed`, 8 `p_mote` | seeds: terminal fall 10–16 px/s × sqrt(0.6) under a gusty breeze (16 ± 10 ± 6 px/s, slow sines) and travelling updrafts (±16 ± 7 px/s); velocity relaxes to (wind, fall − updraft) in 0.6 s, so seeds rise and sink (tested: ≥ 30 % rise at some point); lean into the wind; enter from the upwind edge |
| patch | 16 `p_leaf`, 16 `p_twinkle` | leaves: fall 50–70 px/s × sqrt(1.3) (tested > 1.4× petals), sideways rock 18–36 px, tumble spin 2.5–5.5 rad/s, flap follows the tumble. First stars of dusk twinkle (sin²) |
| pond | 16 `p_firefly`, 24 `p_twinkle`, 7 `p_mist` | fireflies: smoothed random walk over the water (y ≥ 0.35·ground), flash pattern `0.12 + 0.88·max(0, sin)⁴`, 35 % in front, flipX by heading. Mist banks 150–280 px wide hug the water (y ≥ 0.8·ground), drift 5–12 px/s, breathe |

## 9. Bot (`bot.js`)
Re-plans every 0.04 + 0.4·(1 − skill) s. **Prediction**: integrates the parabola under the current g (exact steps ≤ 1/120 s and ≤ 0.12 u) with wall and ceiling bounces and the first block it would bounce off; once below every block it finishes in closed form, `T = (vy + sqrt(vy² + 2g(y − line)))/g`, walls folded (tested: landing within ≈ 0.1 u and 0.03 s). Modelling the first block bounce mattered: without it a skill-0.8 bot lost the Normal/Hard Pumpkin Patch in 2–3 of 5 fresh starts (heavy gravity returns the ball from a low block in ≈ 0.4 s); with it 5/5. **Aiming**: on each descent it picks a target (lowest live block of a random column) and tries 9 hit offsets ±0.85·reach with `previewArc(off, 1.6, landingX − off)`, scoring the block the arc meets (0 = the target, small = a nearby block, 100 = none) + 0.15·|offN|; the offset is × (0.3 + 0.7·skill), plus hand error σ = 0.04 + 0.9·(1 − skill)^1.3 u; re-solved if the landing estimate moves > 0.3 u. **Serve and held ball**: scans paddle x in 0.25 u steps with `previewArc(stuckOff, 1.6, x)` for an arc that hits the target (closest such x), slides there and taps after a short skill-based pause (before the auto-release). Catches lanterns, then fireflies, when there is time to get back. Only calls `setPaddleTarget` / `serve` (+ reads `previewArc`).

## 10. Unit tests (`node tests/unit/run.js` → **48/48 PASS**, ≈ 1.7 s)
RNG · no `Math.random` · layouts (4 farm biomes, 30–45 blocks, 1–3 lanterns, ≥ 2 jars, no tough in the orchard) · grid · round-2 tough · DIFF table (gBase, width, net, lantern) · 60 s determinism · exact ballistic sub-steps · gravity formula, labels, rally ramp, getState `g`/`gLabel` · `gravity` event at reset and after `levelUp`, smoothstep ease (half-way at 0.5 s, target at 1 s) · **parabola: apex = APEX_Y ± 2 % in all 12 difficulty × biome cells, time to apex = sqrt(2H/g), t·sqrt(g) constant, round 2 is 6 % quicker** · serve offset pre-roll + serve arc + auto-serve · paddle easing · mat bounce vy/vx by offset · moving-mat nudge ≤ 0.2, a miss falls through · elastic walls/ceiling/block side (energy) · block-top min vy · **no tunnelling at max tempo (≈ 24.9 u/s, 40 cases)** · corner breaks two · **previewArc matches the real serve, a moon-gravity serve and a lantern release ≤ 0.05 u until the first contact; it ends where the real ball meets a block; pure; maxT** · scoring · drop rates · fireflies (2.2 u/s, flap ≈ 14 rad/s, same fall in every biome) · lantern bubble · lantern pull curve · hold/release arc · auto-release / lantern end / last 0.3 s · lantern timer · face priority · biome clear → levelUp + gravity (floaty, ease) · hearts · **net relaunch = normal launch to the same apex** · +1 heart / 10 fireflies · anti-stall (empty column; release steering; the steered arc hits a block 4 u away in 4 columns) · debugClear · storage · debug hooks · bot landing prediction · bot skill 1 ≥ 3 biomes on Normal · **bot skill 0.8 clears every biome from a fresh start on Easy/Normal/Hard (36 runs)** · skill 0.9 and 0.3 clear the Easy orchard in 30–120 s · bot lanterns + hand releases · bot API + determinism · weather ≤ 90 + sprites per biome + flap range · weather motion (petal pendulum, seeds ride updrafts, leaves faster than petals and tumble, seeds slower than petals, firefly blink, fixed twinkles, low mist) · crossfade · 10 simulated minutes < 2.5 s.

## 11. Playtest (`node tests/sim/playtest.js --n 30`, 600 s cap, 990 games in ≈ 30 s)

Shipped bot, per-biome clear time p50 (s):

| diff | skill | clears biome 1 | clears all 4 | biomes p50 | orchard / meadow / patch / pond |
|---|---:|---:|---:|---:|---|
| easy | 0.3 | 100 % | 100 % | 7 | 65 / 77 / 68 / 86 |
| easy | **0.6** | 100 % | 100 % | 8 | **60 / 68 / 64 / 80** |
| easy | 0.9 | 100 % | 100 % | 9 | 54 / 65 / 55 / 77 |
| normal | 0.3 | 100 % | 100 % | 9 | 54 / 62 / 55 / 74 |
| normal | **0.6** | 100 % | 100 % | 10 | **48 / 59 / 53 / 68** |
| normal | 0.9 | 100 % | 100 % | 11 | 45 / 53 / 47 / 59 |
| hard | 0.3 | 100 % | 83 % | 9 | 52 / 59 / 49 / 66 |
| hard | 0.6 | 100 % | 100 % | 10 | 46 / 54 / 48 / 66 |
| hard | 0.9 | 100 % | 100 % | 12 | 40 / 48 / 45 / 55 |

All skill-0.6 biome medians are inside the 45–90 s goal on Easy and Normal (94 % / 88 % of all its biome clears fall in 45–90 s). The floaty biomes are the slowest (longer flights), the heavy patch quick.

Child models on **Easy** (no aiming, late eyes): `kid5` (0.5 s late) clears the Apple Orchard in **100 %** of 30 games (p50 74 s) and survives the 600 s cap in 87 %; `kid5fast` **100 %** (alive 100 %); `kid4` (0.65 s late, ±0.6 u hands) **100 %** (p50 65 s, alive 70 %, 7 biomes p50). Casual `adult`: Easy orchard 81 s, Normal 69 s. A player who never moves (`idle`/`park8`) still loses on Easy (≈ 60 s) but clears the orchard in 17 % thanks to the net and the anti-stall. On Normal and Hard the child models lose in ≈ 15 s (Normal is for older players; Easy is the default). Longest gap without a block hit, any model on Easy: **13.7 s** (63 s before the anti-stall down-branch).

## QA tuning (2026-12-11, `docs/reports/playtest.md`)
The table above was measured before the playtest. ~27,000 headless games found one spike, the Pumpkin Patch, and found that the meadow felt like the pond once the per-biome tempo is in. Applied:
- `DIFF.easy.netSaves` 12 → **16**: kid4 game over 20 % → 0 %, patch hearts lost per visit 1.30 → 0.14.
- `ZONE_G[2]` patch 1.3 → **1.15**: still clearly heavy (Easy apex 1.43 s vs the orchard's 1.66 s); adult on Normal game over 82 % → 61 %.
- `ZONE_G[1]` meadow 0.6 → **0.75**: Easy apex times are now evenly spaced, 1.66 / 1.84 / 1.43 / 2.20 s (orchard / meadow / patch / pond).
- Launches (`serve()`, lantern release, `previewArc`, `_launch`) use `gravity.target` and finish the 1 s ease first, so a tap during the ease reaches the apex and follows the dotted arc (functional QA P2-2).
