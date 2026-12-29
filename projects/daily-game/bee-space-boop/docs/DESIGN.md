# Hum's Cupcake Moons — design spec (the contract)

Every module and asset must use the exact names below. Namespace: `window.HCM`. Storage prefix `hcm:`.
Forked from `../hedgehog-toy-tower/` (same stage, hole layouts, critter sprite geometry and module split); this file replaces its spec.

**Internal names are kept from the fork** so the module split stays proven: `pip` = Hum the bee, `firefly` = cupcake, `gold` = golden star cupcake, `leaf` = heart, `jar` = Hum's honey pot (HUD goal badge), `lilypad` = Hum's hive pod (home), `burrow` = crater, `boop` = a caught cupcake, "chapter"/`zone` = moon biome. Player-facing text uses the new names.

## 1. Lessons from the reference (whack-a-mole)
| Keep | Change |
|---|---|
| Fixed grid of holes, critters pop up and duck down | Tap = a gentle *hug-and-munch*: Hum the bee **buzzes over on a smooth swooping curve** (C1-continuous, eased, banking) and settles on the critter's head |
| Short reaction windows, rising pace | Critters either hold a **cupcake** (boop them!) or are **napping** (leave them alone): open eyes + cupcake vs closed eyes + "z" + nightcap |
| Big readable score, satisfying hit feedback | Munch: crumbs burst, "+N", a sweet star flies into the honey pot (HUD); the pot's ring fills as the moon fills |
| Rounds get faster | Four **moon biomes** with a whoosh up between them; **Hum slowly grows bigger** (the twist): size = multiplier, Big Buzz catches neighbours, bigger = a bit slower |

Fantasy: *"I'm a little bee in space, getting rounder and buzzier with every cupcake."*

## 2. Screen and coordinates
- Logical stage **960 × 540**, y **down**, units **px** and **seconds**.
- The renderer fits the stage (contain) and centres it; backgrounds are extended to cover the letterbox.
- HUD band: y 0–70: score pill left, hearts right, **honey-pot badge at (640, 38)** with a **growth meter** (5 small honeycomb cells, filled = sizes reached, the next cell fills partly with progress) right of it at x 676–780; pause/sound buttons top-right in DOM. Nothing at top-centre (Hum grows there).
- **Hum's home:** a hovering hive pod at **(480, 146)** (Hum's anchor = bottom of her body). `lilypad.svg` drawn centred at (480, 150).
- Holes (craters) sit between y 260 and 500. Nothing gameplay-related below y 530.

### Hole layouts (rim centre x, y, scale s) — `World.LAYOUTS[zone]` (unchanged from the fork)
- **L0 meadow (6):** back y 330 s 0.86: x 280, 480, 680 · front y 460 s 1.0: x 230, 480, 730
- **L1 crystal (8):** back y 315 s 0.84: x 225, 395, 565, 735 · front y 460 s 1.0: x 165, 375, 585, 795
- **L2 comet (9) and L3 jelly (9):** back y 280 s 0.74: x 330, 480, 630 · mid y 375 s 0.87: x 250, 480, 710 · front y 480 s 1.0: x 190, 480, 770
- Index order: back row left→right, then the next row (keys 1–9 use this order).

### Drawing a hole + critter (render.js; art must match)
At scale `s` with rim centre `(bx, by)`:
1. `burrow_back.svg` (viewBox 170×90, anchor rim centre (85,45)) drawn 170s×90s: crater inside + back rim.
2. Critter (viewBox **140×150**) drawn 140s×150s, bottom-centre at `(bx, by + 25s + (1−h)·140s)`, `h` ∈ [0,1] = pop height; clipped to `y < by + 4s`.
3. Awake with a cupcake: `firefly.svg` / `firefly_gold.svg` (64×64) drawn 62s×62s centred at critter-local **(70, 94)**, then `<kind>_paws.svg` on top so the paws hold it. Napping: `<kind>_sleepy.svg` has paws folded; render adds "z" bubbles.
4. `burrow_front.svg` (170×90, same anchor) on top.
- Hit zone: circle centre `(bx, by − 45s)`, radius `88s`; nearest wins.
- **Head point** (where Hum settles): `(bx, by − 112s)` when h = 1.

## 3. Art style guide
- 100% original SVG written by generator scripts in `tools/art-characters/` and `tools/art-environment/`. Web references for inspiration only; never trace. No real brands or known characters.
- Outline: 3 px (viewBox scale) rounded, a darker shade of the fill (never pure black). One flat darker shading step + one highlight.
- No `<text>`, fonts, `<script>`, `<image>`, external refs, or `feGaussianBlur` > 4. Transparent backgrounds except `sky.svg` and `icon.svg`.
- Frames of one character share **identical body geometry**.
- **Look:** soft, round, storybook-space: chunky rounded shapes, gentle glow, friendly faces, pastel moons. Not scary: no stinger on Hum, no sharp teeth, aliens are cute.
- Colour rule: characters saturated — **Hum: warm yellow `#ffc928` with chocolate-brown stripes `#5a3a22`**, rosy cheeks, two short curly antennae, tiny round space goggles pushed up on her head (optional), pale translucent-blue wings; moon mouse soft grey-lavender with pink ears; Blip the alien mint-green `#5fd68a`; space chick lemon-yellow with an orange beak in a white eggshell helmet. Cupcakes: **pink frosting `#ff7eb6`, teal-striped wrapper `#2fb7b0`, red cherry**; golden star cupcake **gold frosting `#ffd23f` with a white star and sparkles**. Backgrounds are softer, lower-contrast in the play band (y 260–540) and avoid large areas of those yellows/pinks.

## 4. Asset table (`game/assets/default/`)
### Characters (character artist)
| file | viewBox | notes |
|---|---|---|
| `pip_idle.svg`, `pip_hop.svg`, `pip_boop.svg`, `pip_dizzy.svg` | 160×140 | **Hum** facing **right**, **without wings** (wings are a separate sprite). Round fuzzy body (a bit chubby), head at the front-right. Body centre (80,80); **anchor = bottom of the body (80,124)**; the body must stay inside y 24–126. idle = hovering, big eyes, smile, tiny legs dangling; hop = flying: body leaned forward ~10°, legs tucked back, eager open smile (body blob identical, only legs/face/antennae change); boop = cheeks puffed munching, eyes ^^, two front legs hugging forward; dizzy = swirly eyes, wobbly smile (stars drawn by render). Drawn 120×105 at size 1, × `pip.scale` (1.0–1.4). |
| `pip_wing.svg` | 80×60 | One wing (pale blue `#cfeeff`, alpha ~0.75 fill, white highlight vein, outline `#7fb3d6`). **Hinge at (12,50)** (bottom-left), wing tip toward the upper right/back. Render draws two (back wing darker) at body-local hinges (72,46) and (86,44) and rotates them about the hinge to flap. |
| `mouse_up/happy/wow/sleepy/paws.svg` | 140×150 | Moon mouse (big round ears, pink inner ears, tiny star mark on one ear). Body bottom y 150, head top ≈ y 10 (ears may reach y 2). up = smiling, eyes open, paws ready; happy = giggling ^^ + blush (booped); wow = just woken: big round eyes, small "o" (a "huh?", not scared); sleepy = eyes closed, small soft nightcap (flat enough to fit the frame), paws folded under chin; paws = only the two front paws around (70,94) (≈ (42,100) and (98,100)) holding the cupcake. |
| `alien_*.svg` (same 5) | 140×150 | **Blip**, a round mint-green alien with two eyes on short stalks and a little antenna ball. sleepy = eye stalks drooped, eyes closed arcs, nightcap. |
| `chick_*.svg` (same 5) | 140×150 | Space chick in a white eggshell helmet (zig-zag cracked top edge sitting on the head like a hat). sleepy = nightcap over the shell, eyes closed. |
| `firefly.svg` | 64×64 | **Cupcake**: pink swirl frosting, teal striped wrapper, red cherry with a highlight, a few sprinkles. No glow (render adds it). |
| `firefly_gold.svg` | 64×64 | **Golden star cupcake**: same silhouette, gold frosting, white star on top, 3 white sparkle points; reads "special" at 40 px. |
| `leaf.svg`, `leaf_empty.svg` | 48×48 | HUD heart: chunky red `#ff5a6e` heart with highlight / pale outline only. |
| `jar.svg` | 64×64 | HUD **honey pot**: round amber pot with a dripping lid and a little star label (no text). |
| `lilypad.svg` | 200×70 | Hum's **hive pod**: a small hovering honeycomb-patterned platform (~180 wide, top surface seen slightly from above at y ≈ 31), a soft glow ring under it, two little blinking lights. Centre (100,35). |
| `icon.svg` | 256×256 | App icon: Hum's face + a cupcake on an opaque rounded-square deep-space-blue background with two stars. |

### Environment (environment artist) — `levels/<biome>/`, biome ∈ `meadow`, `crystal`, `comet`, `jelly`
| file | viewBox | notes |
|---|---|---|
| `sky.svg` | 960×540 | Opaque. meadow = soft indigo-violet space with the blue-green Earth (simple, no continents detail needed) and stars; crystal = deep teal-purple with a ringed planet; comet = navy-to-ice-blue with a big comet and its tail; jelly = pink/teal nebula clouds with stars (not too dark: min luminance ~ #2f3566). |
| `far.svg` | 1920×540 | Transparent, **horizontally tileable**: distant moon hills/horizon (meadow: rolling lilac hills with moon flowers; crystal: crystal spires; comet: icy ridges; jelly: soft jelly-mushroom silhouettes). Fills y ≈ 150–300. Parallax 0.15 (render). |
| `floor.svg` | 1920×540 | Transparent above y ≈ 200; the ground the craters sit in, y 260–540 calm and low-contrast; **tileable**; static, stage x 480 = file x 960; keep (960, 150) clear. |
| `near.svg` | 960×540 | Foreground frame at the edges only (moon rocks + moon flowers, crystals, ice chunks, glowing jelly plants). Keep x 120–840, y 70–540 clear except the edges. |
| `burrow_back.svg`, `burrow_front.svg` | 170×90 | Anchor rim centre (85,45). Craters: meadow = grey-lilac moon crater; crystal = geode ring with crystal tips; comet = ice crater with snowy rim; jelly = soft glowing jelly ring. back = dark inside + back rim; front = front rim + a small detail. |
| `levels/palette.json` | — | `{ biome: { sky, ground, accent, banner } }` hex colours. |

Particles (`particles/`): `stardust.svg` 24×24 (soft twinkly dot), `shooting.svg` 96×24 (shooting star, head right, fading tail left), `pebble.svg` 24×24 (lumpy moon pebble), `crystal_bit.svg` 24×24 (small faceted crystal), `snowflake.svg` 24×24, `ice_glint.svg` 32×32 (four-point glint), `bubble.svg` 32×32 (translucent jelly bubble), `spore.svg` 24×24 (glowing spore), `glow.svg` 24×24 (soft dot), `sparkle.svg` 32×32, `crumb.svg` 16×16 (cupcake crumb), `star_tw.svg` 24×24.

## 4b. The twist: Hum slowly grows bigger
- `CONFIG.SIZES = [1.0, 1.1, 1.2, 1.3, 1.4]` (draw scale); `pip.size` 1–5 (starts 1 each new game, **kept across moons**), `pip.scale` = eased toward `SIZES[size-1]` (render reads it; ~0.4 s ease with a tiny overshoot when growing).
- `pip.grow` = progress toward the next size; `world.growEvery` cupcakes per size = **6 on Easy** (`DIFFICULTY.easy.growEvery`), **9 on Normal/Hard** (`CONFIG.GROW_EVERY`) — tuned by sim, read it from `getState().growEvery`. A gold counts `GOLD_GROW` = 3, each Big Buzz catch 1. At size 5 the meter stays full.
- **Multiplier** `mult = pip.size` (replaces the combo multiplier). Points 10 × mult, gold 50 × mult.
- **Big Buzz** (size ≥ 3): when a boop resolves, every other hole whose critter is awake with a cupcake (rise/up, h ≥ 0.25) and whose rim centre is within `CONFIG.BUZZ_R[size-1]` (= [0, 0, 165, 205, 245] px) of the target's rim centre is also booped (each scores its points, event `boop` with `buzz: true`); event `buzz {hole, x, y, r, n}` for the ring (render). Nappers are never affected by the Big Buzz.
- **Twins** (size ≥ 3): a cupcake pop sometimes brings a second cupcake holder in a free crater within the current `BUZZ_R` (`CONFIG.TWIN_P = [0, 0, 0.35, 0.45, 0.55]`; event `pop` with `twin: true`; never gold, never past max up + 1, counts in the cupcake streak), so the Big Buzz has neighbours to catch.
- **Heavier:** flight time × `(1 + CONFIG.SIZE_SLOW·(size−1))`, SIZE_SLOW 0.07; up time of cupcake critters is extended by the same factor (fair).
- **Shrink:** booping a napper → −1 heart, size −1 (min 1), `grow` = 0 — except on **Easy** (`DIFFICULTY.easy.shrinkKeepsGrow`), where the meter is kept; event `shrink {size}` (only when the size changed). Event `grow {size}` when growing.
- **Moon goal ramps:** `levelGoal = min(LEVEL_GOAL_MAX 30, LEVEL_GOAL 15 + LEVEL_GOAL_STEP 3 · level)` → 15, 18, 21, 24, 27, 30, 30… (a bigger, buzzier Hum catches more per tap).
- `getState()` has `size`, `grow`, `growEvery`, `mult`.

## 5. Module contracts
### `HCM.RNG` (`js/rng.js`) — unchanged
### `HCM.World` (`js/world.js`) — headless, deterministic, no DOM
- `new HCM.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0 })`, `World.CONFIG`, `World.LAYOUTS`, `World.BIOMES = ['meadow','crystal','comet','jelly']`, `World.BIOME_NAMES = ['Moon Meadow','Crystal Canyon','Comet Ice Fields','Jelly Nebula']`, `World.KINDS = ['mouse','alien','chick']`. **No gravity twist**: remove `World.GRAVITY`, `TOY_GRAV`, `UP_GRAV_K`, `TRICK_BONUS`, `GOLD_GRAV_K` and the `trick` event (keep `world.gravity = 1` only if it simplifies; nothing reads it).
- `reset(seed)`, `update(dt)` (fixed sub-steps 1/120 s), `tapHole(i)` → `'match'|'wrong'|'empty'|'busy'|'none'`, `tapAt(x,y)`, `holeAt(x,y)`, `drainEvents()`, `getState()`, `gotoLevel(i)`, `debugSpawn(i, type)` (`'firefly'|'gold'|'sleepy'`), `debugSetSize(n)`.
- State fields as in the fork: `phase`, `time`, `score`, `leaves`, `maxLeaves` 5, `level`, `zone`, `loop`, `levelBoops`, `levelGoal` (15 on moon 1, +3 per moon, max 30), `size`, `grow`, `growEvery`, `combo`, `mult`, `boops`, `golds`, `holes[{x,y,s,critter}]` with `critter {kind, type, state:'rise'|'up'|'sink'|'booped'|'wow', h, hPrev, t, upFor, id}`, `stats {boops, golds, wrong, missed, bestCombo, leavesGained, buzzes, maxSize, levelTimes, sizeTimes}`.
- `pip`: `{ x, y, px, py, vx, vy, tilt, face: 1|-1, state: 'home'|'hop'|'boop'|'dizzy'|'return', t, target, squash, size, grow, scale, flap }` — `(x,y)` is the anchor (bottom of body); `px,py` previous step; `tilt` radians clockwise positive = bank, eased toward `clamp(vx·k, ±0.35)`; `squash` 0…1 settle squash (decays); `flap` = wing phase in radians advanced by `2π·f`, f ≈ 9 Hz hovering / 12 Hz flying, minus 0.6 Hz per size step (bigger = slower, heavier wingbeats).
- **Hum's motion (physically believable bee flight):** a flight is a **cubic Hermite curve** from the current point to the head point. Start tangent = Hum's current velocity (so a retarget mid-flight is C1-continuous, no snap); end tangent = gently downward/forward so she settles onto the head. Time `T = clamp(a + b·dist, Tmin, Tmax) × (1 + SIZE_SLOW·(size−1))`, parametrised with an ease-in-out (smootherstep), and the path bulges upward (bees swoop up then drop in; bulge ∝ distance). Velocity = analytic derivative. On arrival: squash, `pipLand`, the munch, then a lazy return curve home (slower, bigger upward bulge, `pipHome`). While hovering (home/boop/dizzy) a gentle bob (≈3 px at ~2 Hz) and tiny drift are part of the state (deterministic). Taps are never blocked by her flight; the hit is decided at tap time.
- Events: `pop {hole, kind, critterType, twin}`, `boop {hole, gold, points, combo, mult, x, y, buzz}`, `buzz {hole, x, y, r, n}` ((x, y) = tapped rim centre; every boop at size ≥ 3, n may be 0), `grow {size}`, `shrink {size}`, `wrong {hole, x, y}`, `empty {x, y}`, `miss {hole}`, `leafLost {leaves}`, `leafGained {leaves}`, `combo {n}`, `levelClear {level, bonus}`, `levelUp {level, zone, loop, name}`, `gameOver {score}`, `pipLaunch {x,y}`, `pipLand {x,y}`, `pipHome {x,y}`, `nap {}`.
- Rules (CONFIG): hearts start 5, max 5, +1 every 12 cupcakes; napper boop −1 heart + combo reset + shrink; miss −1 heart except Easy; `GOLD_P` ≈ 0.10 of cupcake pops from the 4th pop of a moon; fairness rules from the fork (a cupcake holder at least every ~1.7 s, no more than 2 cupcake pops in a row without a napper (Easy: 4), first pop of each moon holds a cupcake). Moon 1 on Easy must be easy for a 4-year-old.

### `HCM.Weather` (`js/weather.js`) — ambient particles
`new HCM.Weather({ width: 960, height: 540, seed })`, `setLevel(zone, { instant })`, `update(dt)`, `burst(kind, x, y)` (`'sparkle'`, `'gold'`, `'ripple'`, `'crumbs'`), `particles: [{ sprite, x, y, size, rot, flipX, alpha, layer: 'back'|'front' }]`, `ripples: [{x, y, r, alpha}]`. Bounded ≤ 60 particles. Low-gravity space motion:
- meadow: `stardust` drifting (slow Brownian, twinkle alpha), a `shooting` star across the sky band (y < 220) every few seconds on a straight line, rotated to its velocity, fading.
- crystal: `pebble`s floating and slowly tumbling (constant spin, very slow fall then drift), `sparkle` glints on crystals.
- comet: `snowflake`s drifting down with sway (pendulum flutter, depth layers by size/speed), `ice_glint` twinkles.
- jelly: `bubble`s rising with wobble and popping at the top, `spore`s floating up on gentle sine paths.
- `'crumbs'`: 6–8 `crumb` sprites thrown in little ballistic arcs (g ≈ 600 px/s²) with spin, fading after ~0.7 s.

### `HCM.Bot` (`js/bot.js`)
`new HCM.Bot(world, { skill: 0..1, seed })`, `step(dt)`: taps cupcake holders after a human-like reaction delay (skill 1 ≈ 0.25 s, skill 0 ≈ 1.1 s), mistake rate falling with skill; prefers gold, then (when size ≥ 3) the target with the most awake cupcake neighbours in Big Buzz range.

## 6. Test hooks
URL params: `?speed=N&bot=1&skill=0..1&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N`.
`window.HCM.debug`: `world, weather, mode, stats, getState(), setSpeed(n), startGame(), tap(i), tapAt(x,y), setBot(on, skill), setAutoRestart(on), gotoLevel(i), spawn(i, type), setSize(n)`.

## 7. Files and ownership
- Character artist: `tools/art-characters/*`, `game/assets/default/{pip_*,mouse_*,alien_*,chick_*,firefly*,leaf*,jar,lilypad,icon}.svg`.
- Environment artist: `tools/art-environment/*`, `game/assets/default/levels/**`, `game/assets/default/particles/**`.
- Mechanics engineer: `game/js/{rng,world,weather,bot}.js`, `tests/unit/*`, `tests/sim/*`, `docs/MECHANICS.md`.
- Lead (integration): `game/index.html`, `game/css/*`, `game/js/{storage,assets,audio,render,ui,main,extras}.js`, `app/*`, `tools/build.sh`, `tools/render_*.js`, `tests/e2e/*`.
- Testers: only `tests/` (their own new files) and `docs/reports/`.
