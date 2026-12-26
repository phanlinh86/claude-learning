# Bubu's Teacup Boat — Mechanics (API deviations, `KB.CONFIG`, layout, motion, render contract, events, playtest numbers)

**Teacup Boat note (2026-12-26).** This game is a copy of Rin's Moon Rover re-dressed as a bakery counter with a milk canal (DESIGN §0).
Every code identifier stays: cart = the teacup boat, wheel = a biscuit paddle wheel, road = the milk canal, house = a cupcake house on
its pier, table = the counter, wall = the back wall + window, bakery = the milk-jug dock (oven = the jug's mouth), cookies = the counting
strawberries, sugar/crater bumps = wave bumps, sprinkles = party sprinkles from the shaker, mouse = the hamster in a tea tin, bird = the
sparrow on the window sill, snow = the floating milk bubbles (rainbow chapter), trunkTip = the sprinkle-shaker tip, trunkHold = the paws
holding out the treat, chimney = the cherry, antenna = the straw mast with its paper flag. What changed in the mechanics: the treats
(§7), the **floating motion** (§0.18, §4) with new render fields (§5: `cart.heave / roll / swirl / flutter / bobK`, puff kinds `wake /
ripple / splash / droplet`, the sparrow's hop loop, rising bubbles), the moods `sunny | breezy | rain | rainbow` (`KB.Weather`, §0.15)
and the breezy chapter's wind (gusts moved from chapter 2 to chapter 1). The low-gravity numbers of §0.17 are superseded.

Owner: mechanics engineer. Code: `game/js/{rng,content,world,weather,bot}.js` (+ `bubu_points.js` from character artist A, read at
runtime with defaults). Contract: `docs/DESIGN.md` §0, §2, §5.1–5.5 — **this file wins where they differ**. Tests: `node tests/unit/run.js`
(46 tests; `node tests/unit/run.js <name part>` runs a subset, e.g. `boat:`; `BD_BOT_N=50` bot sessions per age, forked on 2 workers, ≈ 13 min in all on 2 cores).
Sims (report-only, `tests/sim/`): `node tests/sim/hs_playtest.js [--n 40] [--ages 3,4] [--models typical,slow3,…] [--jobs 2] [--config '{…}']
[--tag x]` (→ `tests/sim/out/hs_<tag>.md/.json`; exit 1 on a stuck round / stuck state / NaN / cart off the road or screen / event off
screen / 2 wrong houses without a hint), `node tests/sim/content_stats.js [chapters]`, `node tests/sim/hs_browser.js` (the real page in
Playwright with `?bot=1`, once main.js is wired).

## 0. API — additions and deviations from DESIGN (read this first, integrator)
Every DESIGN §5.2 / §5.5 name exists with the DESIGN meaning. Additions and precisions:
1. **States / phases.** `menu → intro (2.5 s) → round [build → load → play ⇄ arrive → (return → load → play …) → party] → roundDone [wipe]
   → round [wipe (hidden map) → build] … → talk → levelDone (3.6 s) → … → sessionDone`. After a **wrong** house the phase goes `arrive →
   play` with `cart.state 'reverse'` (not interactive) until the cart is back at the fork. The `roundDone` event fires at the end of the
   party; the state is then `'roundDone'`, phase `'wipe'`; at wipe t = 0.5 the next round is prepared (state `'round'`, phase `'wipe'`,
   houses hidden, no road, the cart at the bakery door, `cart.alpha 0`), at t = 0.75 `build` starts. Talk time starts at the wipe's half.
2. **`interactive`** = state `round`, phase `play`, `cart.state` ∈ `wait | drag | coast` (auto-driving, reversing, returning: false).
3. **The map is per round AND per layout**: `World.genMap(layout, {ids, forks}, map.seed)` (cached). **The house width can shrink** from
   the age base (170 / 170 / 156 / 146 / 146) in 6 px steps down to 128 when the map does not fit; **the cart scales with the map's houses**
   (`cartS = 1.05 · roads.S`). So render.js must read **`w.roads.S` / `house.S`** for houses and **`w.cart.k`** (px per art unit) /
   **`w.cartExt()`** for the cart — `layout.houseS / cartS / cartK / hitR` are only the age defaults (menus, Talk time, before a map).
   `w.cartHit().r` = `w.roads.hitR` (≥ 100).
4. **`World.maxHouses(W, H, ins)`** = 3 on squat iPads (landscape narrower than 1000 px after insets, compact portraits), else 4. The world
   passes it to `Content.makeRound(…, {maxN})` (`round.maxN`). A 4-house round always has 2 forks (age ≥ 5); a map whose 2nd fork does not
   fit falls back to 1 fork (`w.roads.forks` is what was built; `cur.map.forks` what content asked).
5. **Two rule passes**: strict (house ≥ 24 px from the bubble / HUD / screen edge — DESIGN says 44, which leaves no room on a 960×720
   iPad —, branches ≥ roadW + 40 apart) then loose (12 px, roadW + 16: roads never touch). `w.roads.loose` tells which; `w.roads.ok` /
   `layout.fits` false only if both failed (never in the tests: 0 of 360 maps × 6 shapes × 5 ages). The **branch exemption around a fork
   is 160 px** (DESIGN: 120 — two branches leaving a fork towards houses 118 px apart cannot be 118 px apart 120 px out).
6. **Bubu's art may pass UNDER the speech bubble while driving** (the road band itself never does); at every stop (the start, each fork,
   each parking spot) the whole cart + Bubu art is clear of the bubble / HUD and on screen. **`w.cartUnderBubble()`** → main.js fades the
   DOM bubble while true (the river game's safety net). `w.cartBox()` = the art box now.
7. **The cart parks BESIDE the door**, not on it: each branch ends with a straight into the door point (DESIGN "each branch ends at its
   house's door" ✓) and the cart stops `roads.park` px before it (`edge.stopS`; Bubu's front just at the house's side, trunk towards the
   door). Arrival = `s ≥ stopS − 6` (DESIGN: `len − 6`). `house.side` −1 = parks left of the house (approach moving right), +1 = right.
   Landscape: always from the left. Portrait: rows of 2 park outwards, single houses towards their screen edge / towards their passage.
8. **The bakery's door is the tree root**; the cart waits at `roads.start` (`startS` px along the trunk, just right of the bakery). It can
   never be dragged back into the bakery (targets on the trunk are clamped to `s ≥ startS`). Portrait: the bakery sits at the bottom-left
   (`0.2` of the free width; compact portraits in the corner, 0.82 × houseS wide) and the trunk leaves it to the right.
9. **Taps while the cart drives itself are ignored** (`'soft'`): a house / road tap does not re-route an auto-driving cart (a spammer
   otherwise kept it dithering between houses forever — playtest P0). A press on the cart then returns `'busy'`.
10. **A tap on the cart is not a drive but counts as no progress** (never a miss): 3 honks → the drag demo hint, 5 → assist.
11. **Hints requested while not interactive** (the 2nd miss happens at the wrong house) are **pending** (`w._hintPending`) and shown as soon
    as the cart is back at the fork. The demo hint of the session's first delivery carries `demo: true`. Hints never cost stars.
12. **Rotation mid-round**: the drag is cancelled and the cart **stops** (no coast to the old finger point); an auto-drive keeps its house;
    `return` / `rollout` keep the start; anything else keeps its fraction. Houses, flyers, the mouse / bird are re-placed.
13. **Road length** start → house ≥ 0.55 × the play diagonal is a **soft** rule (preferred in the first 16 attempts per size): met by
    ≈ 58 % of maps (median 0.57); squat iPads cannot fit it with 3 houses.
14. **Extra fields / hooks**: `World.genMap`, `World.maxHouses`, `World.bubuPoints()` (RIN_POINTS with defaults), `World.cartExtent(k)`,
    `World.boxDist`, `KB.Roads.{gen, at(edge, s), curvature, path(R, e1, s1, e2, s2), project(R, x, y, preferEdge, hyst), edge(R, id)}`,
    `w.cartPoint(u, v, 'bubu'?)` (an art point → world px with the current pose), `w.cartExt()`, `w.cartHitR()`, `w.cartBox()`,
    `w.cartUnderBubble()`, `w.flyers[]`, `w.trail[]`, `w.hintHouse`, `w.roadReveal`. `answer()` → `{houseId, id}`; `targets()` → `[houseId]`.
15. **Weather layers**: `'back'` (outside, clip to `wx.window`), **`'table'`** (glints on the milk, prism patches, settled leaves / petals:
    draw after the roads, before the jug dock), `'front'`. `wx.window {x, y, w, h}` is an estimate (centred in the wall) — use the env
    RECIPE's window if it differs. **Moods** `KB.Weather.NAMES = ['sunny', 'breezy', 'rain', 'rainbow']` (index = chapter % 4); skies per
    DESIGN §0.2; `setWeather` also takes the names and the old `spring|summer|autumn|winter` (aliases of 0..3); `ambient.mood / env` are
    the new names, **`ambient.season`** the old one (for an old renderer). New ambient fields **`lamp`** (rain: the warm wall-lamp pool
    `#FFE3A8`, 0..1), `rain` 0..1, `rainbow` 0..1 (the pastel arc), `tint` = the light counter overlay (rain `rgba(150,170,200,0.06)`,
    rainbow `rgba(255,220,240,0.04)`, else null). Particles per mood: **sunny** `mote` (flour motes in the beams, front) + `glint`
    (layer table, ON the milk canal when `wx.windSource = world`; `p.onMilk`); **breezy** `flour` (sprite mote, cream `#FBF4E6`, front:
    puffs lifting off the counter and drifting with the wind) + `drift` (3 leaves + 2 paper petals blown in from the window mostly on
    gusts, settling on the counter, layer → table) + `leaf` (outside, back); racing clouds (`cloudV` 3.2 × + the gust); **rain**: NO rain
    particles over the counter (the env artist draws rain in the window) — `mote` (warm `#FFE3A8` in the lamp light) + one `drip`
    (sprite droplet: swells on the window ledge 2.5–5.5 s, falls with g 900 into the little cup → **`wx.drainEvents()` → `{type: 'drip',
    x, y}`**, audio: a soft "plink"); **rainbow** `prism` (sprite mote, layer table, 50–90 px, alpha ≤ 0.24, pastel `color` — draw as a
    soft radial blob) + `twinkle` (sprite sparkle over the counter). `wx.setQuality(q)` 0.5..1 scales the ambient counts. New bursts
    `'splash'` (milk droplets, g 900) and `'bubbles'` (rising). Sprites now include `droplet`, `ripple`, `bubble`.

16. **Fix round 1** (QA visual / functional + playtest reports):
    - **Parking clear of the house** (P1): `park = 0.5·S + parkK·cart.half + 6` with **parkK 1.0** — the parked cart's art box never
      touches its house box (unit-tested). When no map fits, the generator falls back to `parkFallback [0.75, 0.55, 0.45]`
      (`w.roads.parkK` tells which). All landscape maps and 2-house portrait maps park clear. **Portrait rounds with 3–4 houses and
      ONE fork cannot**: the two roads to a top pair would come through one passage and cross, so they park closer (0.55–0.75; with
      two forks they share the passage and split above it). The unit test's parking mix is 145 clear / 14 at 0.75 / 79 at 0.55 / 2 at 0.45 (of 240).
    - **Portrait variety** (P2): the top single may sit at a screen edge and park inwards, the bottom single's half and the row
      heights vary with the seed, a top pair may park inwards (carts in the middle).
    - CONFIG: `chapterMinRounds 2` (was 3), `faceMinX 0.5`, `grabHyst 48`, `partyTime 2.0`, `sprayEnd 1.6`, `wipeTime 1.1`, `buildTime 1.3`.
    - **Lift over a house** → auto-drive there (the house art box, no hit padding). **Release far from the road** (> roadW/2 + 40) →
      the cart just stops, no auto-roll. The 80 % auto-roll also counts the finger's own road point (`cart.tgt`), not only the lagging cart.
    - **Sprinkles** r 7–10 (`sprinkleR`); the launch is capped so the apex stays ≥ 16 px below any bubble / HUD box within 220 px
      (and below the safe top); with little room the fountain goes flatter and wider.
    - **Draw order**: sort houses by `house.z` (= `y`) and the cart by `cart.z` (= `y − 0.5`): on a tie the cart is drawn first
      (behind the house it parks at). Everything else by its own `y`.
    - Re-run: `BD_BOT_N=20 node tests/unit/run.js` 36 / 36 (2 new fix1 tests + the clear-parking check in the map test);
      `hs_playtest --n 16 --ages 3,4,6` (288 sessions): every model 0 stuck / NaN / off-road / rounds > 120 s; **slow3 session p90
      7.2–7.4 min** (was 8.0–8.2), typical age 4 chapter 90.8 s, session 6.3 min (p90 6.5). The §8 table is from before this round.

17. **Low gravity (Moon Rover)** — superseded by §0.18 (the old crater-bump / floaty-dust / slow-sparkle / loop-the-loop numbers are gone;
    the `cart.antennaRot` spring, its pivot `BUBU_POINTS.cart.antenna` / `w.antennaRoot()` and `bird.lx / ly / spin` stay).

18. **Floating (Teacup Boat, DESIGN §0.4)** — all numbers in `KB.CONFIG`, unit-tested in the `boat:` tests:
    - **The bob**: `cart.heave` (px UP) = A·(0.8 sin(2π·0.9·t) + 0.2 sin(2.3·2π·0.9·t + 1.7)), `cart.roll` (rad, art frame) = R·(0.75 sin(2π·0.7·t
      + 0.9) + 0.25 sin(…)), t = world time. A / R = lerp([2.5, 4], bobK) / lerp([0.04, 0.07], bobK): **`cart.bobK`** eases (0.8 /s)
      to 0.7 + 0.3·|wind|/40 in the breezy chapter (`bobLevel` 1), to 0 otherwise. |heave| ≤ 4, |roll| ≤ 0.07 always. The bob never
      moves `cart.x / y` (the waterline point stays ON the canal centre line); `cartPoint / cartBox / cartHit` include it; the bob + bounce
      are capped so the art never leaves the top of the screen.
    - **Watery follow (drag only)**: a damped spring along the road towards the finger's projected point, a = ω²·D − 2ζω·v with **ω 9,
      ζ 0.6**, limits ≤ 900 px/s, speeding up ≤ 2600 px/s², braking ≤ 6000. Lag ≈ 2ζv/ω (≈ 46 px at 300 px/s, ≈ 95 px at 600); when
      the finger stops the boat overshoots ≈ 2–15 px (gliding on along its edge, clamped to the edge's bounds: never off the road,
      never into the jug, never past the mooring point), comes back (one small reverse bob) and settles (< 1.6 s). Auto-drive / return /
      reverse / roll-out / coast keep the old braking profile. **Settle bobs**: coming to rest after ≥ 150 px/s (and mooring at a
      house) kicks `bounce` down ≤ 3 px (`settleDip`) → 2–3 decaying bobs on the ω 13 ζ 0.3 spring.
    - **Lean**: `lean` = clamp(−2.4e-5·a_f + 0.03·κ·v·face, ±0.14) through a soft spring ω 7 ζ 0.45, hard-clamped ±0.14 (a_f = the
      acceleration along the facing; κ·v, not κ·v²: leans INTO curves). Draw `rotate(lean + roll)`.
    - **Swirl (turn round)**: when the motion turns against the facing, `face` flips and `faceS` goes −face → face eased (smoothstep, a
      cosine) over **0.34 s**; **`cart.swirl`** = sin(π·progress) (0..1..0, 0 when not turning) for an extra spin wobble; a ripple ring
      (r 26 → 78) round the cup + event **`swirl {face, x, y}`**. **No hop** (`hop` = 0, `faceHop` 0). While dragging, the face only turns
      after **24 px** (`faceRevPx`) of travel the other way, so the little settle bobs never spin the cup. Reversing (wrong house) keeps
      its face as before.
    - **Wave bumps** (every 140 px, `edge.bumps`): `bounce` spring **ω 13, ζ 0.3**, kick peak **5.5 px** × clamp(v/500, 0.3, 1.2) (rises
      ≈ 0.1 s, dips ≈ −2 px, settles ≈ 0.6 s); a dropping-back squash 0.05; above 80 px/s a **milk splash** at the bump: 1 `splash`, 4–6
      `droplet`s (gravity 900, life 0.5 s, gone when they fall back into the milk) and 1 `ripple` ring; event `bump`.
    - **Wake**: while moving > 40 px/s (alpha > 0.3) a `wake` puff every **22 px** of travel at the stern (r 6 → 34 ease-out, alpha
      ≤ 0.55, life 0.81–0.99 s, `rot` = the heading, drifts back 14 px/s × 0.2 per s); ≤ 30 wake puffs (the oldest goes), all puffs ≤ 60
      (milk effects make room before hearts).
    - **Flag** (`antennaRot`, spring ω 9 ζ 0.24, clamp ±0.7): target −1.1e-4·a_f + **wind lean** clamp(0.008·wind·face, ±0.45) + **flutter**
      0.08·clamp(|wind|/30, 0, 1)·(0.6 sin 2π·3.1t + 0.4 sin 2π·5.3t); kicks: bumps ±0.16·k, the stop at a house +0.3, the swirl −0.25.
      **`cart.flutter`** = clamp(|wind|/40 + v/900, 0, 1) — how hard the paper flag waves (renderer: flag wave amplitude / speed).
    - **Flyers**: delivery hop saucer → door and load arc jug → saucer **0.55 s**, x linear, a parabola of apex **70 px** above the chord
      (`arcMin` 70, `arcK` 0), capped so the treat (≈ 70 px tall) stays ≥ 10 px below any bubble / HUD box over its x-range (down to an
      8 px hop). Right-house sequence 2.15 s: deliver at 0.9 s, hearts from 1.0 s, door closes 1.8–2.1 s. A landing load sinks the cup
      1.5 px; an **animal passenger hopping in** makes a small splash (3 droplets) + a ripple.
    - **Party sprinkles**: gravity **700**, drag × 0.6 per s, no bounce, launch 320–480 px/s, life **1.4–1.8 s** (fade over the last
      40 %), capped below every bubble / HUD box within 320 px of the shaker tip.
    - **Sparrow** (`w.bird`): tapped → sings (`sing` 0..1) and does a **hop loop** in 1.2 s: 2 hops, forward `birdHopX` 12 px then back,
      each ≤ `birdHopH` 14 px up; `lx` = face·12·(…), `ly` = −14·4v(1−v) (≤ 0 = up), `spin` = −face·0.18·sin 2πv (a little tilt), `loop`
      0..1; `hop = −ly`; twins `_plx _ply _pspin`. Its spot still reserves the old ± 26 / 52 px room (clear of the bubble / HUD).
    - **Milk bubbles** (`w.snowflakes`, the `snow` surprise, chapter 3 = rainbow only): 5 bubbles r ≈ 36 rise from the counter's
      bottom (play.y1 − 20) at max(30, height/14 s) px/s ± 15 %, 0.7 s apart, sway ± 18 px (+ wind), `wob` = sin(4.2 t) (−1..1: squish
      ±6 % suggested), fade out 60 px under play.y0 + 30. Tap → state `'twinkle'` = the pop (`tw` 0 → 1 in 0.45 s), event
      `snowTap {pop: true, r, x, y}`. State `'fall'` is kept as the name of the floating state.
    - Other ripples: the bow nudging the pier on arrival (right or wrong), the launch from the jug (`rollOut`: a splash).

## 1. Conventions
- Logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise. **Screen space = world space** (no camera).
- `update(dt)` runs fixed sub-steps of `CONFIG.step = 1/120 s` (dt capped at 1 s per call, so `?speed=N` works). At the start of every
  sub-step each moving value is copied into its `_p` twin; render `v = _v + (v − _v)·w.alpha`.
- Determinism: content, map seeds and surprise rounds from the world's seeded `KB.RNG`; the map from `map.seed` alone (+ the layout);
  cosmetic randomness (puffs, sprinkles, blinks, surprise spots) from a second generator; the wind from a third. Same seed + inputs → the
  same events (unit-tested).
- Motion = damped springs (`spring(o, k, kv, target, ω, ζ, h)`, semi-implicit Euler); `World.kickFor(peak, ω, ζ)` = the initial
  velocity whose first spring peak is `peak`.

## 2. Public API (`KB.World`)
`new KB.World({seed, age, lang, width, height, ins, config, hudKeep})`, `setViewport(W, H, ins)` (no-op when nothing changed; set
`world.hudKeep = [{x,y,w,h}…]` then call it again), `setAge` / `setLang` (apply at the next `newSession`), `newSession({lastTopics})`,
`levels`, `startLevel(i)`, `update(dt)`, `drainEvents()`, `pointerDown / pointerMove / pointerUp(x, y)`, `cancelDrag()`, `hint()` →
`{houseId}` | null, `talkAnswer(choiceId)` → bool, `prompt()` → `{promptKey, params, rule, nameKind, nameValue, cargo, orderIndex, left,
houseId, count?}` while interactive | null, `resetNudges()`, `skipTalk()`, `houseById(id)`, `answer()`, `targets()`, `route(houseId)`,
`cartHit()` `{x, y, r, cx, cy}`, `houseHit(id)` `{x0, y0, x1, y1, cx, cy, x, y, w, h}`, `mouseHit() / birdHit() / snowHit()` `{x, y, r}` | null.
Fields: `layout, hudKeep, state, phase, level, levels, topic, round, cur, roundsPerLevel, stars, levelStars, roundStars, misses, streak,
talk, talkAnswered, alpha, stateTime, phaseTime, interactive, weather (= level % 4), wind, gust, houses, roads, roadReveal, cart, bubu,
order, orderObj, flyers, sprinkles, puffs, mouse, bird, snowflakes, hintHand, hintEdges, hintGlow, hintHouse, assistId, wipe, surprise,
finger, trail`.

**Input (one active pointer; a gesture = down … up), logical px:** `pointerDown` → `'cart'` (grabbed: every `pointerMove` projects the
finger onto the nearest road point within roadW/2 + 140, hysteresis 18 px on the current edge; farther → the last target is kept) |
`'house'` / `'road'` (auto-drive; a road point past 80 % of a branch → into that house) | `'assist'` | `'mouse' | 'bird' | 'snow'` |
`'busy'` (the cart while it drives itself) | `'bubu'` (the cart outside play: a poke on release) | `'soft'` | null (not in a round).
Order: assist armed → any press drives to the right house; surprises (when not on the cart); the cart (≤ hitR from its centre); a house
(box + 30, + 60 up); a road (≤ roadW/2 + 26); else soft. `pointerUp` → `'honk'` (cart press < 24 px and < 0.35 s) | `'pokeBubu'` |
`'up'` | null. Release after a drag: the cart rolls on v²/(2·2600) px (never past the finger's point) and stops; past 80 % of a branch it
auto-rolls into that house.

## 3. Layout (`computeLayout`, DESIGN §2) — then the map (`genMap`)
| field | landscape | portrait | compact portrait (usable H / W < 1.6: iPad 4:3) |
|---|---|---|---|
| `bubble` / `hud` | bubble y = ins.top + 18, h 134, w ≤ 700 (− 200 right); HUD 160 × (ins.top + 96) | y = ins.top + 110, h 124, full width | beside the HUD: y = ins.top + 18, h 124 |
| `wall` / `table` | wall 0 … 0.30·H | 0 … 0.20·H | same |
| `play` | x ins; y0 = max(table.y, band bottom + 12); y1 = H − ins.bottom − 6 | y1 = H − ins.bottom − 10 | same |
| `bakery` / `door` / `start` | 1.1·houseS wide (aspect 240/260) at x ins.left + 20, centred in play y (pushed below the bubble so the bakery top and the waiting cart clear it); door = its bottom centre; start = door + startS (bakery half + cart left extent + 8) along the trunk | bottom, 0.2 of the free width from the left; door on the play bottom − roadW/2 − 6 | 0.82·houseS, in the corner |
| `houseS`, `roadW` | age 3–7: 170 / 170 / 156 / 146 / 146; road 78 (≤ 4) / 68 (5+), phones × 1.05, compact × 0.88 | | |
| cart | `cartS = 1.05·S` = the composite (cart + Bubu) art width (`RIN_POINTS.cart.box`, 344 units) → `k = cartS / 344`; extents left 168k, right 176k, up 312k | | |
| `hitR` | max(100, 0.6·cartS + 14) | | |

**Map (per round, per layout; `KB.Roads.gen`)** — rejection-sampled structured patterns, every rule checked; house width from the age base
down to 128 (6 px steps), then the loose pass; 26 attempts per size:
- **Landscape**: up to 3 staggered columns at the right (door x of the right column = W − ins.right − 24 − S/2, then −(S + 24 + ≤ 26) per
  column). Every column sequence top → bottom is tried: a house to the RIGHT of the one above needs `max(roadW + 40, up − 0.3·S + 4)` px
  (its road passes under that house), any other order the house height + roadW/2 + 12; the sequences that fit (house tops below the
  bubble / HUD + 24, parked carts clear of them, fork room ≥ 130 px) are kept, fewer columns preferred, slack spread at random. Each
  branch: fork → **lane** point (its house's height, `max(180, 1.25·|Δy|)` px after the fork, scaled down on narrow screens) → straight in.
- **Portrait**: rows (bottom → top) of 1–2 houses, patterns per n (`[2]`, `[1,1]`, `[2,1]`, `[1,2]`, `[1,1,1]`, `[2,2]` …). A row of 2 parks
  outwards (roads rise along the screen sides), a single house sits left / right (alternating) and parks towards its edge, the lowest row
  away from the bakery; upper rows' roads rise through the **passage** of each row below (the centre of the inner free interval), then a
  **riser** 46 px out and 60 px below the parking straight turns them in. With one fork, roads sharing a passage get their own lanes in it
  (`sep` apart, ordered by destination; a pattern whose passage is too narrow is dropped). Row gap = house height + roadW/2 + 8 + 60
  (+ 180 when a pair above a pair must split); the lowest row stays above the bakery top − (roadW/2 + 8 + 60 + 40). A top house too
  close to its passage moves sideways so it can park towards it. **On 720-wide portraits a row of two needs S ≤ 134**, so rounds with
  3–4 houses use S 128–134 there (2 houses: the full 170); landscape phones keep 146–170.
- **Forks**: f1 between the start and the lanes / risers (portrait: always right of the bakery); f2 (age ≥ 5, round ≥ 2 or
  4 houses) on a pair: landscape two neighbours by height, portrait the pair sharing all passages (f2 just above them).
- **Curves**: tangent-continuous cubic pieces through the waypoints (handles 0.38·d), departures fanned 0.9 rad apart at a fork (25 %
  towards each branch's own direction),
  optional seeded wiggles on legs > 260 px, resampled every 8 px (`pts`, `cum`), wave bumps every 140 px (`edge.bumps`).
- **Rules** (independently re-checked by the unit test on 6 shapes × 5 ages × the round sizes × seeds): houses on the safe screen, ≥ 24
  px (loose 12) from the bubble / HUD / screen edge, ≥ 24 px apart (centres ≥ S + 24), ≥ 40 px from the bakery; parked cart, start and
  forks: the whole Bubu art on screen and clear of the bubble / HUD, a parked cart never over another house's sign; road centre lines on
  the table, their band clear of the bubble / HUD; the driving cart on screen everywhere; roads ≥ roadW/2 + 8 from every other house and
  from the bakery; branches ≥ roadW + 40 (loose + 16) apart beyond 160 px of a shared fork; no kink > 0.5 rad between 8 px segments; no
  self-loop; every house reachable (depth ≤ 2 forks). 0 invalid maps in the unit test (240), in a 480-map survey (6 shapes × 5 ages ×
  round sizes × 8 seeds: ≈ 21 % need the loose pass, mostly squat iPads) and in every sim round.

## 4. `KB.CONFIG` (all tunable via `new KB.World({config})`)
| group | values |
|---|---|
| flow | step 1/120, roundsPerLevel 4, chapterTimeLimit 75 s (after ≥ 3 rounds), **shortBudget [∞, 32, 50, 58] s** (a round starting later into the chapter is short: 2 houses × 1), introTime 2.5, levelDoneTime 3.6, Talk: afterAnswer 1.6, re-ask 12 s, glow after the 2nd, Bubu answers 2 s after the 3rd |
| drag | vDrag 900 px/s; **the watery follow: a = 9²·D − 2·0.6·9·v** (speeding up ≤ 2600 px/s², braking ≤ 6000; a small overshoot gliding on along the edge, then it settles); projection radius roadW/2 + 140, hysteresis 48 px; tap = < 24 px & < 0.35 s; release: coast v²/(2·2600) (braking profile); auto-roll past 80 % of a branch |
| auto | vAuto 520 (taps, assist, auto-roll, coast), vReturn 700, vReverse 380, vRollOut 320; v = min(vmax, √(2·2600·d) + 30) |
| pose | **lean** = clamp(−2.4e-5·a_f + 0.03·κ·v·face, ±0.14) → spring ω 7 ζ 0.45, hard clamp ±0.14 (art frame, < 0 nose up); **float** heave ±2.5 px @ 0.9 Hz / roll ±0.04 @ 0.7 Hz, breezy ±4 / ±0.07 (bobK); **bounce** spring ω 13 ζ 0.3 (wave bump: peak 5.5 px × clamp(v/500, 0.3, 1.2) + splash 4–6 droplets g 900 0.5 s + ripple; settle dip ≤ 3 px after ≥ 150 px/s; capped on screen with the heave; drop-back squash 0.05); squash spring ω 16 ζ 0.35 (brake 0.1, bump −0.04, landing cargo 0.04); cargoHop ω 14 ζ 0.25 (bump 0.5 × the bounce peak); **antennaRot (flag) spring ω 9 ζ 0.24 → −1.1e-4·a_f + clamp(0.008·wind·face, ±0.45) + flutter 0.08, kicks bump ±0.16·k / stop +0.3 / swirl −0.25, clamp ±0.7**; **swirl**: faceS eased over 0.34 s (no hop), drag turns after 24 px the other way; face = sign(dir.x) when |dir.x| > 0.5 (locked while reversing); wheels: wheelRot += fwd·ds / (wheel r·k); **wake** every 22 px above 40 px/s (life 0.9 s, ≤ 30), puffs ≤ 60; `drive {on}` above 40 / below 10 px/s |
| build / load | road reveal 1.0 s (ease-out by the arc distance from the root, `roads.maxDist`), houses pop 0.35 s (back-out) when the reveal reaches them, launch at 0.45 s from 0.35·startS (+ a splash); build ≥ 1.6 s; load 0.9 s (the treat hops 0.55 s, apex 70 px, from `layout.oven` = the jug's mouth to the cargo saucer; a passenger animal splashes in), strawberries: one every 0.45 s (`count`, 0.405 s arcs), 0.6 + 0.45·n s |
| right (2.15 s) | the bow ripple + settle dip, door opens 0.12–0.42, the treat hops saucer → door 0.35 + **0.55 s** (`deliver` at 0.9 s; apex 70 px), friend pops 0.3 s and waves, windows light 0.4 s, 3 heart puffs from the cherry from 1.0 s every 0.18 s (`hearts`), door closes 1.8–2.1; then `return` (or `party`) |
| wrong (1.1 s) | a soft bump on the pier: bounce 6.6 px (1.2 × bumpPeak) + house squash + a ripple, door crack 0.25 (0.1–0.9 s), friend peeks 0.2 s (pop 0.6, head shake ± 0.18 rad), then reverse to the fork |
| party (2.0 s) | honk 0.6 s, then spray to 1.6 s: 48 sprinkles/s from `trunkTip` (the shaker) at −70° ± 18° (mirrored), 320–480 px/s, **gravity 700, drag × 0.6 per s, no bounce, life 1.4–1.8 s (fade over the last 40 %)**, cap 80; delivered houses lit + 2 heart puffs; `roundDone` at 2.0 s |
| help | hint after 2 misses (each further miss) or 3 no-progress presses (soft taps, honks); assist after 5 no-progress or 3 misses; hint glow 5 s, cooldown 6 s, ghost hand: 1.6 s × 2 drags along `route()`; idle 12 s × 1.5 up to 30 s (12, 30, 57, 87, 117 s after the ask), the 2nd idle hints; warm-up demo 0.6 s after the session's first ask |
| surprises | rounds [1, 2], chapters 0–2 mouse (hamster) / bird (sparrow) (rotating, random start), chapter 3 (rainbow) snow (milk bubbles); 2–5 s after the round's first ask. hamster: a counter spot ≥ 90 px from roads / houses / the dock, peek 0.4 s, stays 10 s, tap r 62 → wave 0.8 s; sparrow: on the window sill (0.86·wall.h, else higher / the counter's back edge) off the bubble / HUD, 0.5 s in, 12 s, tap r 58 → sings 1.2 s + a hop loop (2 hops, 12 px, ≤ 14 px up); bubbles: 5, r 36, 0.7 s apart, rise ≈ 14 s, sway ± 18 px, tap → pop 0.45 s |
| wind (`KB.WindModel`) | breeze 4 / 8 / 4 / 5 px/s² (oscillating); **breezy (chapter 1)**: + a steady mean 14 px/s² towards `side` (seeded ±1), gusts first after 3–6 s, then every 6–10 s, ± 40–60 (80 % with the breeze), 1.5 s, `gust {dir}`; the other moods: no gusts |

## 5. Render contract (what render.js reads; use `_p*` + `alpha` for every moving value)
- **Wall / window**: `layout.wall`, `weather.ambient` (sky, sun inside `weather.window`, `beam` 0..1 = warm light shafts over the table),
  `weather.clouds` (clip to the window), particles `layer 'back'` (clip to the window).
- **Table**: `layout.table`, `TableArt.drawTable(ctx, layout, season, {keep: [bakery box, house boxes, layout.keep…], seed: roads.seed})`.
- **Roads**: `TableArt.drawRoads(ctx, w.roads, layout, {reveal: w.roadReveal (interpolate with w._proadReveal), glowEdges: w.hintEdges,
  glow: w.hintGlow (_phintGlow), trail: w.trail, snow: weather === 3 ? 1 : 0})`. Per edge: `pts` (8 px), `cum`, `len`, `d0` (arc distance
  of pts[0] from the root: reveal by `(d0 + cum) / roads.maxDist ≤ reveal`), `bumps` (s of each wave bump), `roads.key` for the bitmap cache.
  Width = `layout.roadW`.
- Then particles `layer 'table'`, the bakery (`layout.bakery`, door `layout.door`, oven glow at `layout.oven`).
- **Houses** `w.houses[]` back-to-front by `y` (skip `appear ≤ 0`): origin = the door `(x, y)`, size `house.S`:
  `HouseArt.drawHouse(ctx, S, {seed, color, sign: house.sign, door, lit, glow, active, squash, snow, alpha: appear})` scaled by `s`
  (pop with overshoot) about the door; `house.side` = where the cart parks. **Friend** `house.friend {animal, pop 0..1 (_ppop), wave 0..1,
  shake (rad, _pshake), state 'wait'|'peek'|'out'|'in'}` — draw `animals/<animal>` (+ `_step` when wave > 0.5) rising out of the door by
  `pop`, rotated by `shake`. **Puffs** `w.puffs[]` — every puff has `{kind, x, y, r, a, rot, t, life}` (+ twins `_px _py _pr _pa`), draw at
  alpha `a`, radius `r` (logical px):
  - `'heart'` → `drawHeartPuff(ctx, r, a)` rotated by `rot` (from the cherry; r 8 → 14–18, rising).
  - `'wake'` → a thin cream ripple ring / V-chevron on the milk (`particles/ripple` squashed to an ellipse ≈ 1 : 0.45, or 2 short arcs
    opening backwards), centre (x, y), radius `r` 6 → 34, alpha ≤ 0.55, `rot` = the boat's heading (rad, atan2 of the motion: the
    chevron's open side points along −rot). Behind the boat, under it in z (draw puffs before the cart). `spd` = the speed when made.
  - `'ripple'` → an expanding ring (`particles/ripple` or a 2 px `#F1E6D3` / white ellipse 1 : 0.45), r `r0` → `r1` (bumps 10 → 46,
    the swirl 26 → 78 round the cup, the pier nudge), alpha ≤ `a0` (0.5–0.9).
  - `'splash'` → a small milk crown / puff (`TableArt.drawSkid` or a few `particles/droplet` in a ring), r 8 → ≈ 22, alpha ≤ 0.85, rising 10 px/s.
  - `'droplet'` → one milk droplet (`particles/droplet`, size ≈ 2·r = 6–10 px, white / cream), rotated by `rot` (= its flight angle);
    falls with gravity 900 and vanishes when it drops back to `floor`.
- **Mouse** (the hamster in a tea tin) `w.mouse {x, y (feet), peek 0..1, wave 0..1, s, state}` → `characters/mouse(_wave).svg` (feet 70, 114),
  revealed by `peek` (it rises out of its tin).
- **Cart** (the teacup boat) `w.cart`: waterline `(x, y − bounce − hop − heave)`, then `scale(faceS · sx, sy)` → `rotate(lean + roll)` (both about the ground point; art
  scale `k`, art frame facing RIGHT, ground anchor `RIN_POINTS.cart.ground`), `alpha`. Compose: shadow → `cart_back` → Bubu
  (`characters/bubu_<w.bubu.frame>.svg` with its seat anchor on `cart.seat`) → cargo → `cart_front` → wheels (`wheel.svg`, r = wheel r · k,
  rotated by `wheelRot`, at `cart.wheels`). **Straw mast + paper flag** (drawn by the renderer, between `cart_back` and Bubu or after
  `cart_front`): in the same art frame, translate to `BUBU_POINTS.cart.antenna` (default [70, 60]), `rotate(antennaRot)` (interpolate
  `_pantennaRot`), draw the straw straight UP (−y) with the little triangular flag at its tip; wave the flag by **`cart.flutter`** 0..1
  (`_pflutter`) — e.g. a sine ripple of amplitude ∝ flutter at 6–14 Hz. **`cart.swirl`** 0..1 (`_pswirl`) peaks mid-turn while `faceS`
  passes 0: optional extra spin cues (a brief wobble `rotate(0.06·swirl)`, motion streaks). `cart.bobK` 0..1 (no twin) says how
  breezy the float is. The shadow / water ring under the cup should stay on `(x, y)` (it does not bob). **Cargo** `cart.cargo` (thing) at `cart.tray` raised by `cargoHop`; cookies: draw
  `{kind:'cookies', n: cart.cargoCount}`. Bubu: `bubu.mood` / `frame` (`idle blink talk happy cheer think oops honk spray wave giggle
  hand`), `look` (rad, ± 0.5, optional eye offset). `w.cartPoint(u, v, 'bubu')` maps an art point to world px (e.g. `trunkHold` for the
  treat in the `hand` frame).
- **Flyers** `w.flyers[] {thing, kind 'load'|'deliver', x, y, s, rot}` → `HouseArt.drawThing(ctx, thing, size, …)` (centre-bottom at x, y).
- **Sprinkles** (party sparkles) `w.sprinkles[] {kind 0..5, x, y, r, rot, a}` → `HouseArt.drawSprinkle(ctx, kind, r, rot)` at alpha `a`.
- **Bird** (the sparrow) `w.bird {x, y (base feet point on the sill), lx, ly (hop + drift offset px; ly ≤ 0 = up), spin (rad, a little tilt),
  loop 0..1 (hop-loop progress), hop (= −ly), sing 0..1, a, s, face ±1, state}` → `bird(_sing).svg` (feet 60, 94) at **(x + lx, y + ly)**,
  rotated by `spin` about its feet, mirrored by `face`; `bird_sing` while `sing > 0.3`. (An old renderer drawing at (x, y − hop) still works.)
- **Milk bubbles** `w.snowflakes[] {kind 'bubble', x, y (centre), r, rot, a, wob −1..1, tw 0..1, state 'wait'|'fall' (floating up)|'twinkle'
  (popping)}` (skip `'wait'`) → `HouseArt.drawBubble(ctx, r, a)` scaled (1 + 0.06·wob, 1 − 0.06·wob) and rotated by `rot`; popping
  (`tw` > 0): grow r·(1 + 0.4·tw), alpha `a` (= 1 − tw), + a ring / sparkle burst (`weather.burst(x, y, {kind: 'sparkle'})` on `snowTap`).
- **Hint hand** `w.hintHand {x, y (fingertip), press 0..1, alpha, demo}` → `drawHintHand`. **Wipe** `w.wipe {t 0..1, dir {x, y}, season}`:
  the curtain covers the screen around t = 0.5; call `weather.wipeParticles(dir)` on the `wipe` event. Front particles, fx, banner.
- Every moving field has a `_p` twin: cart `_px _py _plean _pbounce _pfaceS _phop _pwheelRot _psquash _palpha _pcargoHop _pantennaRot
  _pheave _proll _pswirl _pflutter`; house
  `_px _py _pappear _ps _pdoor _plit _pglow _psquash` (+ friend `_ppop _pshake`); flyers `_px _py _ps _prot`; sprinkles `_px _py _prot _pa`;
  puffs `_px _py _pr _pa`; snowflakes (bubbles) `_px _py _prot _pwob _ptw`; mouse `_px _py _ppeek _pwave`; bird `_px _py _phop _pa _plx _ply _pspin`; hint hand `_px _py`;
  `w._proadReveal`, `w._phintGlow`, `w.bubu._plook`, `w.wipe._pt`.

## 6. Events (`drainEvents()`; every positional event has `x, y` in logical px, clamped on screen — unit-tested over 250 bot sessions)
| event | when / fields | main.js should |
|---|---|---|
| `session` | `{levels}` | — |
| `level` | `{level, topic, weather}` | `weather.setWeather(weather)`, banner, `weather.N` line |
| `round` | `{round, topic, surprise, n, d, forks, short, key}` build starts | road pour (icing squeeze) |
| `house` | `{houseId}` a house pops up | plop |
| `rollOut` | the boat launches from the milk jug (a splash puff) | a "plop" + paddle splashes |
| `load` | `{cargo}` (x, y = the jug's mouth, `layout.oven`) | "ting" + soft plop |
| `count` | `{i (1-based), n}` 0.45 s apart while the strawberries hop in | pip + `sayCount(i)`; at i = n `sayCountRun(n, 'cookies')` (= strawberries) |
| `ask` | `{promptKey, params, rule, cargo, first, orderIndex, left, round, n, d, houseId, count?}` (x, y = Bubu's mouth) | `speakPrompt(I18N.ask(lang, promptKey, params, {first}))` |
| `grab` | the cart is held | tiny squeak |
| `drive` | `{on}` the boat starts / stops moving | paddle-splash / water-burble loop on / off |
| `bump` | a wave bump (x, y = the bump; a splash: droplets + a ripple) | a "bloop" splash |
| `swirl` | `{face}` the cup spins round on the spot (a ripple ring) | a gentle "swish" |
| `fork` | `{node}` the cart passes a fork | ting |
| `autoDrive` | `{houseId?}` a tap on a house / road | — |
| `right` | `{houseId, cargo, rule, orderIndex, left (orders left after this), misses, count?, home?}` | brake squeak, door creak-ding, `sayRight` |
| `deliver` | `{houseId, cargo, animal}` the treat reaches the door (0.9 s after `right`), the friend pops out | ta-da + the friend's cheer, `thanks[]` |
| `hearts` | `{houseId}` (x, y = the cherry) | bloop |
| `back` | the boat sails back to the milk jug | — |
| `wrong` | `{houseId, sign, got {nameKind, nameValue}, want {kind, value, nameKind, nameValue, promptKey, params, cargo, houseId, count?}, streak, misses, cargo, hint?}` | soft boing-boing, `sayWrong` |
| `reverse` | the cart backs up to the fork | beep-beep (soft) |
| `honk` | `{promptKey, params, rule, left, cargo, count?}` a tap on the boat in play | two boat-horn toots + the question again |
| `pokeBubu` | `{promptKey, params, left}` or `{busy: true}` | giggle |
| `soft` | a press on nothing | crumb "tk" + `weather.burst(x, y, {kind: 'crumbs'})` |
| `hint` | `{houseId, edges, want, idle?, demo?}` | `hint[]` (demo: the `drag` line) |
| `assistArmed` / `assist` | `{houseId}` | — |
| `idle` | `{n, promptKey, params, rule, cargo, left, count?}` | `idle[]` / the question again |
| `party` | the last delivery done (x, y = Bubu) | trumpet, `party[]` |
| `spray` | the sprinkle fountain starts (x, y = the shaker tip) | shaker "chk-chk" + sparkle |
| `roundDone` | `{round, stars, misses, assisted}` (x, y above Bubu) | stars fly to the HUD |
| `wipe` | `{season, dir}` | whoosh, `weather.wipeParticles(dir)` |
| `mouse` / `mouseTap` | the hamster peeks out of its tea tin / is tapped (waves) | squeaks; `surprise.mouse` / `mouse.tap` + a crumb puff |
| `bird` / `birdTap` | the sparrow lands on the sill / is tapped (sings, hop loop) | tweet; `surprise.bird` / `bird.tap` (song) |
| `snow` / `snowTap` | `{n}` the milk bubbles start rising (rainbow chapter) / `{pop: true, r}` a bubble pops (x, y = the bubble) | `surprise.snow` / a bubble "pop" + `weather.burst(x, y, {kind: 'sparkle', n: 6})` |
| `gust` | `{dir}` (breezy chapter: the window breeze) | wind swell + curtain flap |
| weather `drip` | `{x, y}` from **`weather.drainEvents()`** (rain: a drop lands in the little cup) | a soft "plink" |
| `talk {talk}`, `talkAsk {n, talk, glowAnswer}`, `talkResult {correct, choiceId, answerId, auto}`, `levelDone {level, stars}`, `sessionDone {stars}` | as the river game | as the river game (sessionDone: Bubu `spray`, `weather.setParty(true)`) |

## 7. Content (`KB.Content`, DESIGN §5.1)
- **Things (Teacup Boat)**: `KB.TREATS = ['cupcake', 'macaron', 'donut', 'jelly', 'lollipop']` (bakery treats; `KB.WARMUP_TREAT` =
  `'cupcake'`: round 0 of colours is always a cupcake). Emitted treat things: `{kind: 'treat', obj: <one of KB.TREATS>, color, nameKind,
  nameValue}` (+ `big` in the size topic); params `p.colors {color, treat: obj}`, `p.size {big, treat: 'cupcake'}`, `p.initial {nameKind:
  'treat'|'animal', nameValue: obj|animal, letter}`; names are looked up as `KB.I18N.name(lang, 'treat', obj)` (fallback `KB.THING_NAMES`:
  cupcake / macaron / donut / jelly / lollipop; bánh cupcake / bánh macaron / bánh vòng / thạch rau câu / kẹo mút — "bánh" is a VI
  classifier for initials, so VI initials are C / M / V / K, and "thạch" starts with the digraph th: the jelly never takes part in a VI
  `initial` round). **Size** (age 3, and in Talk time): always a big / small **`cupcake` in `'vanilla'`** (`KB.SIZE_TREAT`) — `KB.PALETTE.vanilla`
  `#F3E2C2` (dark `#C9A979`, light `#FBF3E3`) is drawable through the palette but is **never an answer colour** (not in `KB.COLORS`;
  `KB.NEUTRAL_COLOR` = `'vanilla'`; the old `'lilac'` stays drawable). Counting cargo is still `{kind: 'cookies', n}` (drawn as strawberries).
  The size round key keeps the house order (big one left / right) and the first-ask rule gives way after 40 tries (as before).
- (houses n, deliveries d): session warm-up (chapter 0 round 0) and short rounds (2, 1); age 3 (2,1) (2,2) (3,1) (3,2); age 4 (2,1) (3,2)
  (3,2) (3,2) — chapter 0: (2,1) (2,2) (3,2) (3,2); age 5 (3,2) (3,2) (4,2) (4,3); 6+ (3,2) (4,2) (4,3) (4,3); n ≤ `maxN`; size / oddeven
  always 2 houses; forks 2 from age 5 at round ≥ 2 or with 4 houses.
- **Self-check** (`validate`, its own matcher `matches(round, cargo, sign)`): sizes per table, distinct house signs, every order matches
  EXACTLY one house = its target, the d orders target different houses, CVD pairs + no pink below 5, topic rules (colours: houses
  coloured = their sign, warm-up moon gems, a different treat per order from age 4; shapes: never square/rect, circle/oval, square/diamond,
  heart/circle, one icing colour below 5, age 5 every house its own colour and the cargo in yet another one; size: lilac moon gems, a big and a
  small house; count: numerals 1–4 / 1–5 / 1–8 / 4–12, the warm-up never neighbours; animals: farm animals at age 3 / round 0, homes
  later; letters / lower / initial: no look-alikes, lower = small signs + capital cargo, never l / I, b d p q together; initial: the
  cargo's name's first letter in THAT language (classifiers con / cái / quả / chiếc / cây / bông / bánh dropped, digraph words never used);
  add / sub: tiles in range; oddeven: `@odd` / `@even` signs, cookies 2–10).
- `makeRound` retries until valid, never the same round twice in a chapter (`usedKeys`), the first ask differs from the previous round's
  last (`prevRule`). `content_stats.js 200`: **20 000 rounds, 0 invalid, 0 % repeated rounds, 0 % repeated first asks**, 0.01–0.07 ms per
  round. Unit test: every topic × age 3–7 × 120 seeds × 4 rounds × EN / VI (26 400 rounds) with an independent matcher.

## 8. Playtest numbers
**Teacup Boat run (2026-12-26, floating motion)**: `node tests/unit/run.js` **46 / 46** (774 s on 2 cores; 250 bot sessions: mean 5.2–5.9
min, max 6.9 min; also checks per frame |heave| ≤ 4, |roll| ≤ 0.07, |lean| ≤ 0.14, ≤ 30 wake / ≤ 60 puffs, bubbles only in chapter 3);
`hs_playtest --n 6 --ages 3,4,6 --models typical,slow3,spammer,botT0.8 --jobs 1 --tag boat` (72 sessions, 58 s): 0 failed, 0 NaN / stuck /
off-road / off-screen events / 2-miss-no-hint, 0 rounds > 120 s (max 83 s); typical age 4 chapter 89.3 s [81–96], session 6.2 min (p90 6.4);
slow3 6.7–6.8 min (p90 ≤ 7.7); botT0.8 6.0–6.2 min; `content_stats.js 30`: all rounds valid. The right-house sequence is 0.2 s shorter
(2.15 s) than the rover's; the softer follow adds ≈ 0.1–0.3 s per drag.

**Moon Rover re-run (2026-12-16, low gravity: the right-dome sequence is 0.25 s longer)**: `node tests/unit/run.js` 42 / 42 (500 s on 2
busy cores); `hs_playtest --n 8 --ages 3,4,6 --models typical,slow3,spammer --tag moon` (72 sessions): 0 failed, 0 NaN / stuck / off-road /
off-screen events / 2-miss-no-hint; typical age 4 chapter 92.1 s [83.9–97.6], session 6.4 min (p90 6.6); slow3 6.8–6.9 min (p90 ≤ 7.8);
`content_stats.js`: all rounds valid, 0 repeated rounds (size age 4: 20 % same first ask, see §7). The table below is the bakery's.

`node tests/sim/hs_playtest.js --n 40 --tag final` — **1 295 sessions** (12 models × ages 3–7; typical / slow3 40 per age, kid 30, others 20),
1/30 s frames through the real input API (presses, drags along the road with wobble, lifts, taps) on the 6 shapes (iPhone 720×1556 /
1556×720 with the notch, iPad 960×720 / 720×960 with insets, iPad Air 1036×720 / 720×1036), EN / VI alternating; 275 s on 2 cores.
**Every model, every age: 0 failed sessions, 0 rounds > 120 s, 0 stuck states, 0 NaN, 0 frames with the cart off the road or Bubu off
screen, 0 events off screen, 0 "2 wrong houses without a hint", 0 repeated rounds.** Maps: 16 011 strict + 1 650 loose; the 16 that
failed both passes (phone portrait, 3 houses, one too-sharp sample) are fixed by a last 60-attempt series (re-checked: 0 / 3 200).

| model | age | session min mean (p90, max) | chapter s mean [p10–p90] | round s mean | ask → delivery s | stars 3/2/1 % | wrong / honk per round | hint rounds % (assist %) | houses × deliveries | mean house S |
|---|---|---|---|---|---|---|---|---|---|---|
| typical | 3 | 6.5 (6.9, 7.1) | 93.5 [83.5–107.5] | 24.4 | 12.1 | 63 / 24 / 14 | 0.52 / 0.17 | 15 (3) | 2.07 × 1.27 | 164 |
| **typical** | **4** | **6.4 (6.7, 6.8)** | **92.0 [83.2–100.1]** | 23.6 | 9.5 | 77 / 18 / 5 | 0.27 / 0.15 | 5 (0.2) | 2.35 × 1.42 | 156 |
| typical | 5 | 6.3 (6.6, 6.8) | 91.5 [84.4–100.2] | 23.4 | 8.6 | 78 / 17 / 5 | 0.26 / 0.08 | 5 (0.2) | 2.54 × 1.49 | 148 |
| typical | 6 | 6.3 (6.6, 6.9) | 91.2 [83.3–99.2] | 23.8 | 7.9 | 82 / 14 / 4 | 0.24 / 0.06 | 4 (0.7) | 2.61 × 1.57 | 141 |
| typical | 7 | 6.3 (6.6, 6.7) | 90.7 [83.5–99.3] | 23.1 | 7.6 | 85 / 13 / 3 | 0.19 / 0.07 | 3 (0.4) | 2.52 × 1.57 | 142 |
| botT0.8 (toddler-paced KB.Bot) | 3–7 | 6.0–6.3 (≤ 6.6) | 87.0–90.6 | 19.6–23.1 | 7.4–7.7 | 73–78 / 14–20 / 5–8 | 0.33–0.39 / 0 | 5–8 | 2.23–2.63 × 1.36–1.58 | 141–160 |
| slow3 | 3 | 7.3 (8.0, 8.1) | 105.5 [89.0–124.5] | 31.0 | 18.3 | 55 / 25 / 20 | 0.70 / 0.32 | 22 (6) | 2.01 × 1.21 | 166 |
| slow3 | 4 | 7.6 (8.2, 8.4) | 110.1 [91.0–128.9] | 32.6 | 19.1 | 53 / 25 / 22 | 0.74 / 0.33 | 26 (6) | 2.16 × 1.23 | 162 |
| kid0.3 | 3–7 | 7.0 (≤ 7.8, max 8.0) | 101–102 | 29.7–30.3 | 14.0–17.1 | 27–29 / 15–22 / 50–57 | 1.3–1.5 / 0.1–0.2 | 51–58 (13–18) | | |
| offroad (drags straight at the house) | 3–7 | 6.4–6.6 (≤ 7.5) | 92.7–95.9 | 25.0–27.5 | 9.8–13.9 | 58–83 / 11–21 / 6–22 | 0.2–0.8 / 0.1–0.2 | 6–22 | | |
| tapper (random) | 3–7 | 6.4–6.7 (≤ 7.3) | 92–96 | 25.9–27.5 | 12.2–13.0 | 33–39 / 30–41 / 25–36 | 1.0–1.2 / 0.4–0.5 (+ 9.5–10.8 soft) | 58–64 (37–47) | | |
| spammer (6 presses / s) | 3–7 | 6.2–6.3 (≤ 6.8) | 89–91 | 21.6–24.7 | 9.8–10.3 | 30–41 / 22–30 / 29–41 | 1.0–1.5 / 0.9–1.2 (+ 44–55 soft) | 40–55 (23–40) | | |
| bot0.5 | 3–7 | 5.5–6.0 (≤ 6.7) | 78.6–87.1 | 18.2–22.6 | 5.6–6.3 | 35–43 / 21–27 / 36–43 | 0.97–1.15 | 36–43 (5–10) | | |
| perfect | 3–7 | 5.3–5.9 | 76–85 | 17.7–23.3 | 5.1 | 100 / 0 / 0 | 0 | 0 | | |
| bot1 (quick) | 3–7 | 4.4–5.6 | 63–80 | 14.2–19.2 | 2.8 | 100 / 0 / 0 | 0 | 0 | | |

- **Targets met**: a typical child and the toddler-paced bot play 87–94 s chapters (target 60–100 s), sessions 6.0–6.5 min (p90 ≤ 6.9;
  target ≤ 8 min). A typical age-4 round (23.6 s) = build 1.6 s + load 0.9 s + listening / thinking + driving (ask → delivery 9.5 s) +
  the delivery 2.1 s (+ the way back ≈ 1.3 s and the next load for 2-order rounds) + party 2.4 s + wipe to the next build 1.0 s.
- **slow3** (skill 0.6, thinks 2.8–6 s, drags 150–320 px/s, stops half way 45 %, looks away 15 %) needs 7.3–7.6 min, p90 8.0–8.2 min:
  93–95 % of its chapters end after 3 rounds by the 75 s rule and 45 % of its rounds are short (2 houses × 1). No fail state.
- Short rounds: 30–45 % of typical rounds (round 3 of a chapter that passed 58 s); the chapter limit ends 43–52 % of typical chapters
  after round 3. 2-fork maps: 3–11 % of typical rounds at ages 5–7 (shorter rounds have 2 houses).
- Help: a typical 4-year-old sees a hint in 5 % of rounds; the random tapper / spammer get the hint (≈ 60 %) and the assist (≈ 40 %);
  a spammer's taps never re-route the cart once it drives itself (fix during this run: before, its rounds took up to 358 s).
- Surprises: 28 % of rounds; a typical child taps ≈ 65 % of them. Idle nudges for an absent child: 17, 35, 62, 92, 122, 152 s into the
  session = 12, 30, 57, 87, 117, 147 s after the ask (the 2nd and later also hint); a round waits for the child (no auto-play).
- Content: `content_stats.js 200` — 20 000 rounds, 0 invalid, 0 % repeated rounds in a chapter, 0 % repeated first asks.

## Playtest fixes (2026-12-16)
- **R1 fork fix** (`projectRoads`): the 48 px branch hysteresis only applies while the finger projects onto the middle of
  the current edge; at either end (a fork) the strictly nearer edge wins, ties keep the current edge. Removes the portrait-iPad
  case where a short branch right after a fork could not be entered (rounds > 60 s: 48 → 0 in 3 000 sessions).
- **R2 antenna**: ζ 0.18 → 0.24, acc 1.35e-4 → 1.1e-4, bump 0.22 → 0.16, flip 0.4 → 0.25, clamp ±0.6 → ±0.7 (pinned at the
  clamp 0.0–0.1 % of driving instead of ~40 pin entries per driving minute).

## Playtest fixes (2026-12-26, Bubu's Teacup Boat)
- R1 `grabHyst` 48 → 16: the boat no longer swings > 30 px into the neighbour branch right after a fork (11.4 % → ≈ 3 % of passes).
- R2 `followOmega` 9 → 10, `accel` 2600 → 3200: lag at 600 / 900 px/s ≈ 66 / 132 px (was 75 / 157), still overshoots 10–15 px.
- R4 (integrator): the swirl "swish" sound plays at most once per second (main.js); the double spin itself is unchanged.
- QA-F P3-1: `snowHit` (milk bubbles) returns a padded radius max(r + 16, 34) for small fingers.
- Open (not changed): R3 fork choice when the finger cuts across the counter (68 % / 83 % right house), R5 `autoRollFrac`.
