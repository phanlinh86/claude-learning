# Pip's Windy Treasure — mechanics

> **Tuning update after the playtest (2026-12-26):** `ZONE_WIND.max` 0.35/0.55/0.8/0.65 → **0.45/0.7/0.93/0.85**, `WIND_MIN` 0.5 → **0.7**, `ITEM_WIND_K` 3 → **4.5**, `DIFF.easy.windK` 0.5 → **0.55**, `WIND_GUST` 0.8 → **0.85**. Windiest Normal full-flight drift is now 3.4 u; coin drift ≈ 1.8 u/s in the windiest Normal gust. The tables below show the first tuning; the before/after numbers are in `reports/playtest.md`.

Files: `game/js/rng.js`, `world.js`, `weather.js`, `bot.js`; tests: `tests/unit/run.js` (`node tests/unit/run.js`, add `--stats` for the bot report), `tests/sim/hispeed.js` (high-speed playtest with per-biome records, wind stats and runtime patches), `tests/sim/playtest.js` (quick playtest), `tests/sim/players.js` (child / adult / bot player models).
Contract: `docs/DESIGN.md` §2 and §5. Units: **u** and seconds, **y up**, ground line y 0, field x 0…16, ceiling 8.6, Pip's bounce line (sail top) 1.35. Wind sign: **ax > 0 blows to the right**.
Forked from Cogsy's Firefly Farm. Kept: 1/120 s steps with px/py interpolation, swept circle-vs-box collisions, gravity arcs to a fixed apex, the tempo ramp, `previewArc`, the ballistic anti-stall, the compass (= the fork's lantern = `magnet` internally: pull, hold, release), coins (= fireflies = `gem` internally), hearts, combo, rope-net, scoring. **Removed:** per-biome gravity (`ZONE_G`, `G_LABELS`, the gravity ease, `gravity` events, `gLabel`). **New:** the wind.

## 1. The twist: wind gusts that change direction

| Thing | Rule |
|---|---|
| Gravity | `gravity = { g }`, `g = gBase(difficulty) · s²` — the same on every island (Easy 4.6, Normal 6.9, Hard 8.6 u/s²) |
| Wind on the ball | constant sideways acceleration `ax = wind.ax` while the ball flies (not while it sits on the sail). Each micro-step is exact: `x += vx·t + ax·t²/2; vx += ax·t; y += vy·t − g·t²/2; vy −= g·t` (ax = the eased wind of that 1/120 s sub-step). In a steady wind the flight is an exact parabola that leans downwind; the **apex height is unchanged** (vertical motion does not feel the wind) |
| Strength | `ax = u · ZONE_WIND[biome].max · DIFF.windK · s²`, `u` ∈ {0} ∪ ±[0.5, 1]. Scaled with s² like g, so an arc's shape (drift / height) is tempo-independent |
| Schedule | a new wind every `every = [min, max]` s per biome. At `next = WIND_WARN = 1.5 s` the next wind is rolled into `wind.pending` and **`windWarn {ax, dir, label, in: 1.5, zone}`** fires; at `next = 0` it becomes the target, **`wind {ax, dir, label, zone, start: false}`** fires, and `ax` eases from where it was to the target with a **smoothstep over `WIND_EASE = 1 s`** (never a jump; max per-step change 1.5× the average slope) |
| Pattern | a calm spell with chance `calm` (**never two calms in a row**); otherwise the side **swaps** (80 %) or stays (20 %, `WIND_SAME`) relative to the last side that blew; strength `u` uniform 0.5…1. Measured over 48 runs × 150 s: swaps ≫ repeats (> 2.5×), calm 8–30 % of winds |
| Labels | `calm` (u = 0), `breeze` (|u| < 0.8), `gust` (|u| ≥ 0.8) — relative to the biome's max, so "Gust!" on Palm Beach is still gentle |
| Biome start | **level 0 starts calm** for its whole first interval (the child learns to bounce first); every other biome (incl. round 2's Palm Beach) starts with a fresh, never-calm wind, easing in over 1 s from what was blowing before. `wind {start: true}` at `reset()` (biome 0) and right after every `levelUp` |
| Clock | runs in `serve` and `play`, **pauses** in `clear` (the sail transition) and `over` |
| Determinism | every roll uses the World's own RNG |
| State | `wind = {ax, target, from, easeT, dir, label, next, pending}` (`dir` = sign of the target, 0 in calm; `pending = {ax, dir, label}` during the 1.5 s warning, else null). Internally the wind is kept as fractions `u` and rescaled each step, so a rally-ramp step also scales the wind ×s². `getState()` adds `g, windAx, windDir, windLabel, windNext` |
| Test hook | `debugWind(ax)`: ax at once (`from = target = ax`, ease done, `next` = the biome's longest interval) |

### ZONE_WIND (Normal, tempo 1, before `windK`)

| Biome | `max` u/s² | `every` s | `calm` | Why |
|---|---:|---|---:|---|
| beach — Palm Beach | **0.35** | 7–10 | 0.30 | gentle, slow to change, often calm: a child's first island |
| jungle — Jungle Cove | **0.55** | 6–9 | 0.25 | breezier |
| cliffs — Windy Cliffs | **0.80** | 5–8 | 0.15 | the windiest: the biggest lean, rarely calm |
| frost — Frosty Isle | **0.65** | 5–7 | 0.20 | steady cold gusts that turn often |

`DIFF.windK`: **Easy 0.5**, Normal 1, Hard 1.25. (DESIGN suggested 0.6 for Easy; see the drift table: what a player feels is `windK / gBase`, and Easy's slower arcs fly longer, so 0.6 would have left Easy only ≈ 10 % gentler than Normal. 0.5 makes it ≈ 25 % gentler. The playtest found no difference in clears or hearts between 0.5 and 0.6.)

### Reachability: sideways drift over a full flight

A sail → apex → sail flight lasts `T = 2·sqrt(2H/g)` (H = 6.3 u), so the wind moves the landing spot by **`Δx = ax·T²/2 = 4·H·ax/g`** (tempo cancels). With the strongest wind of each biome (u = 1):

| diff | windK/gBase | beach | jungle | cliffs | frost |
|---|---:|---:|---:|---:|---:|
| easy | 0.109 | 0.96 u | 1.51 u | **2.19 u** | 1.78 u |
| normal | 0.145 | 1.28 u | 2.01 u | **2.92 u** | 2.37 u |
| hard | 0.145 | 1.28 u | 2.01 u | **2.93 u** | 2.38 u |

(Unit test: measured in the world within 0.05 u of the formula in all 12 cells; ≤ 3.5 u everywhere; windiest Normal in 2–3.5 u; Easy < 0.85 × Normal; beach < jungle < frost < cliffs.) A flight lasts ≥ 2.4 s and Pip skates 20 u/s, so even the windiest 2.9 u drift is < 0.15 s of skating: **Pip can always get there**; the wind only makes the landing spot move, which is the thing to learn. Real rallies hit blocks and come back earlier, so the typical drift is smaller. A change mid-flight eases over 1 s and stays within the same bound.

### Items in the wind
Coins (`gems`) and compass bubbles get a sideways acceleration **`ITEM_WIND_K · wind.ax`** (K = 3) against their linear drag `k = GEM_G / fall` (coins 2.73 /s, bubbles 3.33 /s) → terminal drift `K·ax/k`: **≈ 1.0 u/s** for a coin in the windiest Normal gust (round 1 cliffs, ax 0.93), ≈ 0.55 u/s on Easy, 0 in calm (tested: sign follows the wind, value = K·ax/k ± 0.06). An item against a wall stops there. The compass pull (14 u/s²) still wins easily. Coins carry `flap` advancing **9–11 rad/s** (render: `sin(flap) > 0` → face frame, else edge frame; ×1.4 while pulled) and a `rot` wobble `0.25·sin(2.5–4 rad/s)` + a 0.15 rad lean with their drift.

## 2. Arcs, launches, previewArc

| Thing | Formula |
|---|---|
| Tempo s | `(1 + 0.04·biome + 0.06·min(round, 3)) · (1 + min(15 %, 1 % per 8 sail hits this life))`; max 1.30 · 1.15 = 1.495 |
| Launch (sail bounce, serve, compass release, rope-net) | `vy = sqrt(2·g·(APEX_Y − y0))`: **every arc peaks at APEX_Y = 7.87** (ball centre), whatever the wind. `vx = o · tan(40°) · vy`, `o = clamp(offN + clamp(0.02·sail vx, ±0.2), ±1)` |
| Hit offset | `offN = (x_cross − paddle.x)/(w/2 + r)`, −1…1: centre = straight up, edge = 40° from vertical |
| Time to apex | `sqrt(2H/g)`: Easy 1.66 s, Normal 1.35 s, Hard 1.21 s at tempo 1 |
| Walls / ceiling / blocks | elastic. A ball pressed against a wall by the wind is clamped inside the field |
| Speed cap | `V_MAX` 26 u/s (safety; now also applied at the end of each sub-step since the wind can add speed) |

`world.previewArc(off, maxT = 1.6, px = paddle.x)` → `[{x, y}, …]` every 0.05 s from `x0 = clamp(px + off, r, 16 − r)`, `y0 = 1.57`, with the real launch rule and **the current `wind.ax`**: `x(t) = x0 + vx·t + ax·t²/2`, `y(t) = y0 + vy·t − g·t²/2`; stops at the first wall / ceiling / block contact (1/240 s scan + bisection) or maxT. Pure. Tested: matches the real flight ≤ 0.05 u in a steady ±0.8 wind and a −0.5 wind, leans downwind vs. the calm arc, and the last point equals the analytic parabola to 1e-6. During a 1 s ease the real flight uses the eased value per sub-step, so the dotted arc is a close (not exact) guide only then. Serve offset is pre-rolled into `ball.stuckOff` so the serve preview is the arc `serve()` flies.

## 3. Rules (unchanged from the fork unless noted)

| Thing | Rule |
|---|---|
| Phases | `serve` (tap or auto-serve after 3 s) → `play` → `clear` (2.5 s, the sail transition) → next biome's `serve`; `over` at 0 hearts |
| Sail bounce | only while the ball moves down and its bottom crosses y 1.35 within x ±(w/2 + r) of Pip's centre; restarts from the line with the launch rule; `squash = 1`; resets `combo` |
| Blocks | `block` 1 hit, `tough` 2, `gem` (treasure chest) 1 (always a coin), `magnet` (compass block) 1 (drops the compass). Round ≥ 2: each `b` becomes tough with 15 %·round (max 45 %) |
| Coin drops | block 25 %, tough 50 %, chest 100 %, compass block never. Colour 0/1/2 (gold / silver / rose-copper) |
| Coins | pop 1.5 u/s, own gravity 6 u/s² + drag → terminal 2.2 u/s, sway 0.3–0.6 u/s, + wind drift. Caught in x ±(w/2 + 0.25), y 0.2…1.8 → +25 |
| Compass | catch → `magnet.t` 12 / 10 / 8 s; items within 6 u pulled at 14 u/s² (drag 1.5, cap 7 u/s); a landing ball is held (`stuck`, 1.5 s, not in the last 0.3 s); `serve()` releases (`release {auto:false}`) |
| Rope-net | 16 / 1 / 0 saves per biome; relaunch at y 0.3 with a normal launch, 0.1–0.4 toward the middle |
| Hearts | 3, max 5; −1 per lost ball; +1 per 10 coins, +1 per island |
| Score | block 10, combo +5 from the 3rd block, coin 25, island clear 100 + 20/heart |
| Anti-stall | no block hit for 3 s → launches blend vx (50 % → 100 % at 6 s) toward a ballistic solve **in the current wind**: `vx = (X − x0 − ax·t²/2)/t`, `t` from the underside on the way up, else the top on the way down; tried direct and banked off each wall (with wind the mirror image is approximate; the blend and the next launch absorb it). Tested: in a ±0.9 u/s² cross-wind the fully steered arc hits the last block in 4 columns |
| Events | fork events minus `gravity`, plus `windWarn` and `wind` (§1) |

## 4. Layouts (pirate islands)
Grid: column c centre x = 8 + (c − 4.5)·1.48; rows bottom-aligned at y 4.33, pitch 0.57.

| Palm Beach — palm tree (34, 0 t, 2 g, 2 m) | Jungle Cove — treasure chest (38, 4 t, 2 g, 2 m) | Windy Cliffs — lighthouse (34, 2 t, 2 g, 2 m) | Frosty Isle — pirate ship (35, 2 t, 2 g, 2 m) |
|---|---|---|---|
| `.bbb..bbb.`<br>`bbgbbbbmbb`<br>`b..bbbb..b`<br>`...gbbm...`<br>`....bb....`<br>`.....bb...`<br>`...bbbbb..` | `..bbbbbb..`<br>`.bbgbbgbb.`<br>`.tbbmmbbt.`<br>`.bbbbbbbb.`<br>`.bb.bb.bb.`<br>`.t......t.` | `....tt....`<br>`bb.bgbb.bb`<br>`...bbbb...`<br>`....bb....`<br>`...bmbb...`<br>`...bbbb...`<br>`bbbbgbmbbb` | `.....b....`<br>`....bbb...`<br>`...bbgbb..`<br>`..bbbbbbb.`<br>`.....b....`<br>`bbbmbbbmbb`<br>`.tbbgbbbt.` |

Palm Beach: drooping fronds with coconuts (chest + compass), a trunk that curves right, a sand mound; no tough blocks (a 6-year-old on Easy). Jungle Cove: domed lid, coins peeking (chests), an iron band with tough corners and the compass lock, the box on feet. Windy Cliffs: tough cap, lamp room with light beams, gallery, tower, the cliff. Frosty Isle: pennant, sail, mast, deck with compass portholes, hull with tough bow and stern.

## 5. CONFIG (world.js) — new and changed keys

| Key | Value | Why |
|---|---|---|
| `WIND_WARN` | 1.5 s | announce a change (flag, Gusty, whoosh) before it starts |
| `WIND_EASE` | 1.0 s | smoothstep ease: a wind change is never instant |
| `WIND_MIN`, `WIND_GUST` | 0.5, 0.8 × max | weakest non-calm wind; `gust` label threshold |
| `WIND_SAME` | 0.2 | chance the next wind blows the same way (mostly alternating) |
| `ITEM_WIND_K` | 3 | coins / bubbles drift 0.5–1 u/s in strong wind |
| `GEM_FLAP`, `GEM_WOB`, `GEM_WOB_W` | 9–11 rad/s, 0.25 rad, 2.5–4 rad/s | coin flip and rock (replaces the firefly spin/flap) |
| `DIFF.*.windK` | 0.5 / 1 / 1.25 | §1 |
| removed | `GRAV_EASE`, `GEM_SPIN`, `ZONE_G`, `G_LABELS` | no per-biome gravity |
| unchanged | everything else (STEP, MICRO, APEX_H 6.3, MAX_ANGLE 40°, tempo ramp, gBase 4.6/6.9/8.6, paddleW 4.2/2.5/2.1, net 16/1/0, compass 12/10/8 s, PTS, …) | as the fork |

## 6. Weather (`weather.js`, logical screen px)
Hard cap **90** (dying ones count), counts × area factor 0.7…1.3, crossfade 1.2 s out / 0.8 s in, ≤ 3 spawns per frame. `setWind(ax)` sets the target drift **D = 400 · ax · k px/s** (40 px/s per 0.1 u/s², k = min(W, H)/540); the field drift eases toward it (τ 0.6 s) and every particle's own wind speed eases toward **D · depth** with its own lag τ. Everything that moves **wraps horizontally** (margin = its size), so the screen never empties (tested after 30 s of a 1 u/s² wind). Sprites: `p_petal p_leaf p_spray p_sand p_snow p_twinkle p_mist p_mote p_sparkle`.

| Biome | Particles (× area) | Motion (depth) |
|---|---|---|
| beach | 14 `p_petal`, 12 `p_mote`, 3 `p_sparkle`, up to 12 `p_sand` | petals: falling-leaf pendulum (fastest at the bottom of the swing, edge-on at the turn), a hard wind flattens the swing and tilts them downwind (0.75 back / 1 front). Motes: random walk + drift (0.6). Glints: short flashes. **Sand streaks** only in gusts: count ∝ (|D|/k − 60)/(200 − 60), low over the boardwalk (y ≥ ground − 40 px), flipX = blowing left, 0.9–1.8 s life (1.3) |
| jungle | 18 `p_leaf`, 6 `p_mist`, 5 `p_mote` | leaves tumble (wide rock + spin, spin speeds up in wind) (0.7 / 1); mist banks low and breathing (0.15) |
| cliffs | 16 `p_spray`, 12 `p_leaf` (streaming) | spray puffs thrown up from the surf (40–75 px/s up, 55 px/s² back down), growing and fading over 1.4–2.6 s (0.9, τ 1 s: heavy); leaves stream almost level in the wind, lifted (sink slower the stronger it blows), fluttering (0.8 / 1.15) |
| frost | 42 `p_snow` in 3 layers, 20 `p_twinkle` | snow far / mid / near: size 5–7 / 8–11 / 12–17 px, fall 14–20 / 24–34 / 40–56 px/s, depth 0.35 / 0.65 / 1, near layer in front. Stars fixed |

Tested: mean drift of the moving particles at ax ±0.5 is 90–260 px/s with the sign of the wind in every biome, < 25 px/s in calm; near snow ≈ 200 px/s at 0.5 u/s², far < half of that.

## 7. Bot (`bot.js`)
Same API as the fork (`new PWT.Bot(world, {skill, seed}).step(dt)`, only `setPaddleTarget` / `serve`, reads `previewArc` and `wind`). **Prediction** integrates the wind-bent parabola with exact steps (≤ 1/120 s, ≤ 0.12 u), walls, ceiling and the first block it would bounce off. The wind used at time t ahead is `Bot.windAt(world.wind, t)`: the current ease toward `target`, then — if a change is due within the flight (`next`) and already rolled — the 1 s ease to `pending.ax` (the nice-to-have). Once below every block the landing time is closed-form (the wind cannot change it) and x is stepped with wall reflections. Tested: landing within 0.12 u and 0.03 s in windy biomes. Falling items are chased where they will be (`x + vx·fallTime`, i.e. with their wind drift). Aiming and serving via `previewArc` as the fork.

## 8. Unit tests (`node tests/unit/run.js` → **57/57 PASS**, ≈ 3.5 s)
RNG · no `Math.random` · layouts (4 islands, 34–42 blocks, compasses, chests, no tough on the beach, no `ZONE_G`, ZONE_WIND sane, cliffs windiest / beach gentlest) · grid · round-2 tough · DIFF table incl. windK and the Easy-gentler feel · 60 s determinism · exact sub-steps · gravity = gBase·s² per difficulty, plain `{g}`, rally ramp scales wind too · **wind: warn 1.5 s ahead, pending → target, labels, strength 0.5–1 × max, intervals** · **alternation, calm share, never two calms, level 0 calm start, other biomes never start calm** · **smoothstep ease (monotone, half-way, no jump), biome change eases from the old wind** · **clock runs in serve/play, pauses in clear/over; `wind {start}` at reset and right after levelUp** · **scale formula, getState wind fields, debugWind** · **exact step with wind; apex unchanged in any wind; leans ax·t²/2** · **drift over a full flight = 4·H·ax/g ≤ 3.5 u, windiest Normal 2–3.5 u, Easy gentler** · parabola apex in all cells · serve · paddle · sail bounce · nudge · elastic · block top · **no tunnelling at max tempo in a ±1.2 wind** · corner · **previewArc incl. a windy serve (≤ 0.05 u, analytic, leans downwind)** · scoring · drop rates · **coins: fall, sway, wobble, 10 rad/s flip** · **coin + bubble wind drift (sign, K·ax/k, 0.5–1.1 u/s windiest Normal)** · compass bubble, pull, hold/release, auto-release, timer · face · biome clear → levelUp + wind start · hearts · net · +1 heart / 10 coins · **anti-stall (empty column; release steering; 4 columns in a ±0.9 cross-wind)** · debugClear · storage · debug hooks · **bot landing prediction with wind** · bot skill 1 · bot 0.8 clears every biome on every difficulty · **Easy Palm Beach: skill 0.9 always, skill 0.35 ≥ 7/8 in 30–120 s** · **bot survives 8 min on Easy (skills 0.35/0.6)** · bot compasses + hand releases · bot API + determinism · **weather ≤ 90 in changing gusts + sprites per biome** · **weather drift (sign, ≈ 40 px/s per 0.1, depth, ease, wrap)** · **weather motion (pendulum petals, tumbling leaves, snow layers, spray hop, sand only in gusts, low mist, fixed stars)** · crossfade · 10 simulated minutes (world + bot) in ≈ 0.4 s.

## 9. High-speed playtest (`node tests/sim/hispeed.js --n 40 --cap 600`)
Bots (skill 0.3 / 0.35 / 0.5 / 0.7 / 0.9), child models (`kid5` 0.35–0.45 s late, `kid4` 0.42–0.5 s, `kid3slow` 0.7–0.8 s, all with hand noise and look-aways), `adult` (0.22 s late, predicts the landing in the current wind), `idle`; × Easy / Normal / Hard; 40 seeds × 600 s each (1,200 games ≈ 85 s). Patches: `--patch NOWIND|WIND150|WIND200|EASYK06|CLIFF07|FAST`, `--set 'ZONE_WIND.2.max=0.7'`.

Round-1 island clear rate and clear time p50 (s), shipped values:

| model | diff | beach | jungle | cliffs | frost | clears in 45–120 s |
|---|---|---|---|---|---|---:|
| bot 0.3 | easy | 100 % · 62 | 100 % · 70 | 100 % · 61 | 100 % · 58 | 98 % |
| **bot 0.35** | **easy** | **100 % · 63** | 100 % · 71 | 100 % · 62 | 100 % · 58 | 97 % |
| bot 0.9 | easy | 100 % · 54 | 100 % · 61 | 100 % · 51 | 100 % · 46 | 82 % |
| kid5 | easy | 100 % · 74 | 100 % · 76 | 100 % · 73 | 100 % · 68 | 99 % |
| kid4 | easy | 100 % · 76 | 100 % · 71 | 100 % · 75 | 100 % · 69 | 99 % |
| kid3slow | easy | 98 % · 71 | 100 % · 77 | 100 % · 72 | 97 % · 70 | 99 % |
| adult | easy | 100 % · 80 | 100 % · 95 | 100 % · 80 | 100 % · 74 | 99 % |
| bot 0.35 | normal | 100 % · 50 | 100 % · 60 | 100 % · 54 | 100 % · 49 | 83 % |
| bot 0.35 | hard | 98 % · 47 | 92 % · 55 | 100 % · 51 | 97 % · 43 | 64 % |
| adult | normal | 100 % · 74 | 93 % · 69 | 78 % · 71 | 28 % · 68 | 99 % |

- **Easy** (the default): no game over for any bot, kid5 or kid4 in 600 s (kid3slow 13 %); hearts lost per Easy visit 0.00 for every bot and kid5/kid4 (the 16-save rope-net does the work: kid4 uses 6.5 / 6.7 / 7.4 / 8.3 saves per minute on beach / jungle / cliffs / frost — the windy islands are a little harder, with no heart-loss spike). Island times 46–95 s p50.
- **Normal / Hard**: bots 0.5+ clear everything; skill 0.3–0.35 lose ≈ 1 heart per Hard visit evenly across islands (jungle worst at 1.15–1.55, not the windiest cliffs). The child models lose on Normal/Hard in ≈ 15 s, as in the fork (Easy is for them). The casual `adult` model's Normal cliffs/frost losses (2.8 / 3.2 hearts per visit) are the same with the wind switched off (`NOWIND`: 3.2 / 2.8) — they come from the higher tempo and narrower layouts of the later islands, not from the wind.
- **Wind sensitivity**: `NOWIND`, the shipped wind, `EASYK06` and even `WIND200` (2× every biome) give the same clear rates, hearts and times within seed noise on Easy for bot 0.35, kid4, kid3slow and adult. The wind as tuned is a readable, learnable effect (the arc visibly leans 1–3 u, the coins drift), not a difficulty spike; `max` could go up to ≈ 1.2 at cliffs before the drift bound (3.5 u) is hit.
- **Stalls / exploits**: longest gap with no block hit 12.4 s (any model), never more than 1 ceiling hit in a row, no resting ball (≤ 0.43 s below 1 u/s), no NaN. Wind changes per minute while playing: beach 6.7, jungle 7.7, cliffs 8.9, frost 9.7; windy (non-calm) 70 % / 85 % / 90 % / 87 % of the time. Measured max |ax| (round 1): Easy 0.18 / 0.32 / 0.49 / 0.43, Normal 0.37 / 0.64 / 0.99 / 0.86 u/s² (tempo and rally ramp included).
