# Quill's Toy Tower — design spec (the contract)

Every module and asset must use the exact names below. Namespace: `window.QTT`. Storage prefix `qtt:`.
Forked from `../frog-oasis-glow/` (same stage, hole layouts, sprite geometry and module split); this file replaces its spec.

**Internal names are kept from the fork** so the module split stays proven: `pip` = Quill, `firefly` = coin, `gold` = star coin, `leaf` = heart, `jar` = piggy bank, `lilypad` = Quill's home shelf, `boop` = a caught coin, "chapter"/`zone` = floor. Player-facing text uses the new names.

## 1. Lessons from the reference (whack-a-mole)
| Keep | Change |
|---|---|
| Fixed grid of holes, critters pop up and duck down | Tap = a gentle *high-five boop*: Quill the hedgehog **ollies on his skateboard** in a real gravity arc and lands softly on the toy's head |
| Short reaction windows, rising pace | Toys either hold a **coin** (boop them!) or are **napping** (leave them alone): one clear rule a 4-year-old can read by shape (open eyes + shiny coin vs closed eyes + "z" + nightcap) |
| Big readable score, satisfying hit feedback | The coin **flips into Quill's piggy bank** (HUD) on a gravity arc; the bank's ring fills as the floor fills |
| Rounds get faster | Four **floors of the Toy Tower** with an elevator ride between them; **every floor has its own gravity** (the twist); a rare **star coin** worth 5 |

Fantasy: *"I'm a skateboarding hedgehog doing floaty ollies to fill my piggy bank before the toy shop closes."*

## 2. Screen and coordinates
- Logical stage **960 × 540**, y **down**, units **px** and **seconds**. All world positions are logical px.
- The renderer fits the stage (contain) and centres it; backgrounds are extended to cover the letterbox.
- HUD band: y 0–70 (score pill left, hearts right, piggy bank badge top-centre at (480, 38), gravity gauge centred at (650, 37), pause/sound buttons top-right in DOM).
- **Quill's home:** a little wall shelf with a skate-ramp lip at **(480, 132)** (Quill's feet line = wheel bottoms). The shelf (`lilypad.svg`) is drawn centred at (480, 136).
- Holes (toy boxes) sit on the floor between y 260 and 500. Nothing gameplay-related below y 530.

### Hole layouts (rim centre x, y, scale s) — `World.LAYOUTS[zone]` (unchanged from the fork)
- **L0 blocks (6):** back y 330 s 0.86: x 280, 480, 680 · front y 460 s 1.0: x 230, 480, 730
- **L1 plush (8):** back y 315 s 0.84: x 225, 395, 565, 735 · front y 460 s 1.0: x 165, 375, 585, 795
- **L2 trains (9) and L3 attic (9):** back y 280 s 0.74: x 330, 480, 630 · mid y 375 s 0.87: x 250, 480, 710 · front y 480 s 1.0: x 190, 480, 770
- Index order: back row left→right, then the next row (keys 1–9 use this order).

### Drawing a hole + toy (render.js does this; art must match)
At scale `s` with rim centre `(bx, by)`:
1. `burrow_back.svg` (viewBox 170×90, anchor = rim centre (85,45)) drawn 170s×90s: the open toy box (dark inside + back rim).
2. Toy (viewBox **140×150**) drawn 140s×150s, bottom-centre at `(bx, by + 25s + (1−h)·140s)`, `h` ∈ [0,1] = pop height; **clipped** to `y < by + 4s`.
3. Awake with a coin: `firefly.svg` (coin) or `firefly_gold.svg` (star coin) (viewBox 64×64) drawn 62s×62s centred at toy-local **(70, 94)**, with a soft shine behind it (render), then `<kind>_paws.svg` on top so the paws hold it.
   Napping: the `<kind>_sleepy.svg` frame already has its paws folded; no coin, no paws layer. Render adds floating "z" bubbles.
4. `burrow_front.svg` (170×90, same anchor) on top: the front wall of the box hides the toy's bottom.
- Hit zone: circle centre `(bx, by − 45s)`, radius `88s`; the nearest hole whose zone contains the tap wins.
- **Head point** (where Quill lands): `(bx, by − 112s)` when h = 1 (top of the head is toy-local y ≈ 10).

## 3. Art style guide
- 100% original SVG written by generator scripts in `tools/art-characters/` and `tools/art-environment/`. Web references for inspiration only; never trace. No real brands or known characters.
- Outline: 3 px (viewBox scale) rounded, colour = a darker shade of the fill (never pure black). Shading: one flat darker step + one highlight.
- No `<text>`, fonts, `<script>`, `<image>`, external refs, or filters with `feGaussianBlur` > 4. Transparent backgrounds except `sky.svg` and `icon.svg`.
- Frames of the same character share **identical body geometry** (only faces, paws, limbs and accessories change).
- **Toy-shop look:** cheerful, chunky, rounded "wooden toy and plush" shapes, bright but soft primaries, painted-wood and felt textures suggested by simple stripes and stitch dashes.
- Character vs background colour rule: characters are saturated (Quill caramel-brown spines `#a8672e`-ish with a cream face and a **red skateboard `#e8443a` with teal wheels**; teddy honey-brown, tin robot sky-blue/silver, plush bunny lilac-pink); backgrounds are softer, lower-contrast pastels in the play band (y 260–540). Coins are **warm gold `#ffcf33`** with a darker rim `#d99a12`; the star coin is **rose-pink/magenta `#ff5fa8` with a gold star and white sparkles**; avoid those golds/pinks in large background areas.

## 4. Asset table (`game/assets/default/`)
### Characters (character artist)
| file | viewBox | notes |
|---|---|---|
| `pip_idle.svg`, `pip_hop.svg`, `pip_boop.svg`, `pip_dizzy.svg` | 160×140 | **Quill**, a round little hedgehog facing **right**, standing on a **skateboard**. Body centre (80,78); the board's deck at y ≈ 116, wheels below it, **wheel bottoms = feet line y 128** (anchor for drawing: (80,128)). Nose tip ≈ (128,70) (the old tongue origin (118,74) is now unused). idle = standing on the board, big eyes, smile, small paws; hop = **ollie**: board tilted nose-up a little (tail lower), knees tucked, spines puffed slightly, delighted open mouth (body blob identical, only limbs, face, board angle change); boop = squashed happy, eyes ^^, paw up for a high-five; dizzy = swirly eyes, wobbly smile (stars drawn by render). Drawn 120×105 at s=1. |
| `teddy_up/happy/wow/sleepy/paws.svg` | 140×150 | Teddy bear toy (round ears, muzzle, a little bow tie). Body bottom at y 150, head top ≈ y 10 (ears may go to y 2). up = smiling, eyes open, paws ready; happy = giggling, eyes closed ^^ + blush (booped); wow = just woken: big round eyes, small "o" mouth (more "huh?" than scared); sleepy = eyes closed peacefully, tiny soft nightcap, paws folded under chin, gentle smile. paws = only the two front paws around (70,94) (at about (42,100) and (98,100)), holding the coin. |
| `robot_*.svg` (same 5) | 140×150 | Tin wind-up robot (rounded box head with an antenna ball, round eyes, a wind-up key on its side, riveted chest). As above; sleepy = eyes shown as closed arcs, antenna drooped, nightcap. |
| `bunny_*.svg` (same 5) | 140×150 | Plush bunny (long floppy ears, stitched seams, button nose). As above; sleepy = one ear folded over, nightcap. |
| `firefly.svg` | 64×64 | **Coin**, face-on: round gold coin `#ffcf33`, darker rim, an embossed little star or hedgehog-print in the middle, a white glint highlight. No glow halo (render adds it). |
| `firefly_gold.svg` | 64×64 | **Star coin**: same size coin in rose-pink/magenta with a big gold star in the middle and 3 white sparkle points around it; must read as "special" at 40 px. |
| `leaf.svg`, `leaf_empty.svg` | 48×48 | HUD heart: a chunky plush heart (red `#ff5a6e`, stitch dashes near the edge, small highlight) / pale outline only (empty). |
| `jar.svg` | 64×64 | HUD **piggy bank**: a pink piggy bank seen from the side (facing right), coin slot on top, snout, little legs. Centred, fills ~56 px. |
| `lilypad.svg` | 200×70 | Quill's home: a short **wooden wall shelf** (~180 wide, top surface seen slightly from above) with a little curved skate-ramp lip at both ends and two small brackets under it; painted stars. Centre (100,35); its top surface where Quill stands at y ≈ 31. |
| `icon.svg` | 256×256 | App icon: Quill's face + a coin, on an opaque rounded-square toy-blue background. |

### Environment (environment artist) — `levels/<floor>/` with floor ∈ `blocks`, `plush`, `trains`, `attic`
| file | viewBox | notes |
|---|---|---|
| `sky.svg` | 960×540 | Opaque back wall of the floor. blocks = sunny pale-blue wallpaper with a big window (daytime sky, a cloud) and shelf lines; plush = soft pink/lilac wallpaper with cloud and moon pattern; trains = mint/teal wallpaper with simple train-poster rectangles (no text) and a wall clock; attic = indigo slanted wooden roof with a skylight full of stars (not too dark: min luminance ~ #2f3566). |
| `far.svg` | 1920×540 | Transparent; **horizontally tileable**; back-wall toy shelves with toy silhouettes (blocks: stacked blocks, a rocking horse; plush: pillows, stuffed animals; trains: shelves of wagons, a marble-run frame; attic: boxes, a rocking chair, star mobiles). Static (indoors). Must reach the top of the stage area it covers (y ≥ 90) and fill down to y ≈ 300. |
| `floor.svg` | 1920×540 | Transparent above y ≈ 200; the floor the toy boxes sit on (blocks: wooden planks with a round rug; plush: fluffy carpet with cushions; trains: wooden floor with a toy train track oval; attic: wide boards with a star rug); y 260–540 calm and low-contrast; **tileable**. Static, centred so stage x 480 = file x 960. Keep the area around (960, 140) clear (the shelf is drawn there). |
| `near.svg` | 960×540 | Foreground frame: toys at the left and right edges and top corners only (block towers, big pillows, train signal + tunnel, attic beam with a hanging star mobile). Keep x 120–840, y 70–540 clear except the edges. Static; render sways it a little. |
| `burrow_back.svg`, `burrow_front.svg` | 170×90 | Anchor rim centre (85,45). Toy boxes: blocks = wooden crate with painted letters-free block faces; plush = round fabric toy bin with a stitched band; trains = open toy train wagon; attic = star-painted chest (lid behind, open). back = dark inside + back rim; front = the front wall (lower half of the rim) + a small detail (a block, a pom-pom, a wheel pair, a star). |
| `levels/palette.json` | — | `{ floor: { sky, ground, accent, banner } }` hex colours (banner text, letterbox fill). |

Particles (`particles/`): `plane.svg` 48×32 (paper plane, nose right), `feather.svg` 32×32, `bubble.svg` 32×32 (translucent soap bubble), `confetti_0.svg`, `confetti_1.svg` 16×16 (two shapes/colours), `steam.svg` 64×48 (soft puff), `balloon.svg` 40×60 (string down, knot at bottom), `glow.svg` 24×24 (soft dot), `sparkle.svg` 32×32, `star_tw.svg` 24×24 (twinkle star).

## 4b. The twist: gravity per floor
`World.GRAVITY = [1.0, 0.7, 1.3, 0.5]` (blocks, plush, trains, attic); `world.gravity` = the factor for the current zone, `world.g = CONFIG.G · gravity` (px/s²).
- **Quill:** every flight is a parabola under `world.g`. The flight path is kept and only time stretches: `T_zone = T_base / √gravity` (base T as in the fork's `hopT/returnT` with `CONFIG.G`), so ollies are floaty and slow at 0.5× and snappy at 1.3× while landing points and heights stay the same.
- **Fairness:** a toy's up time is multiplied by `1 + UP_GRAV_K·(1/√gravity − 1)` so slower ollies on floaty floors are still fair.
- **Coin flip:** render flips the caught coin from the toy into the piggy bank (480, 38) on a parabola under `world.g` (spinning), so it hangs longer on floaty floors.
- **Particles:** weather uses `setLevel(zone, { gravity })`; falling things (feathers, confetti, paper planes' sink) scale with it.
- **HUD:** a small gauge shows the gravity (needle + "0.7×"); on every `levelUp` render shows a "Gravity shift!" sign when the gravity differs from the previous floor.
- Events: `levelUp` carries `gravity`; `getState()` has `gravity` and `g`.

## 5. Module contracts
### `QTT.RNG` (`js/rng.js`) — unchanged
`new QTT.RNG(seed)`: `next()` [0,1), `range(a,b)`, `int(a,b)` inclusive, `pick(arr)`, `chance(p)`.

### `QTT.World` (`js/world.js`) — headless, deterministic, no DOM
- `new QTT.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0 })`, `World.CONFIG`, `World.LAYOUTS`, `World.BIOMES = ['blocks','plush','trains','attic']`, `World.BIOME_NAMES = ['Block Workshop','Plushie Loft','Marble Run Room','Starry Attic']`, `World.KINDS = ['teddy','robot','bunny']`, `World.GRAVITY = [1, 0.7, 1.3, 0.5]`.
- `reset(seed)`, `update(dt)` (fixed sub-steps 1/120 s), `tapHole(i)` → `'match'|'wrong'|'empty'|'busy'|'none'`, `tapAt(x,y)`, `holeAt(x,y)` → index or −1, `drainEvents()`, `getState()`, `gotoLevel(i)`, `debugSpawn(i, type)` with type `'firefly'|'gold'|'sleepy'`.
- State fields:
  - `phase` `'play'|'over'`; `time`; `score`; `leaves`, `maxLeaves` (5); `level` (absolute), `zone` (= level % 4), `loop` (= floor(level/4)); `levelBoops`, `levelGoal` (15); `combo`, `mult` (1–3), `boops` (total fireflies caught, a gold counts 1), `golds`.
  - `holes`: `[{ x, y, s, critter }]`, `critter` = `null` or `{ kind, type: 'firefly'|'gold'|'sleepy', state: 'rise'|'up'|'sink'|'booped'|'wow', h, hPrev, t, upFor, id }`.
  - `pip`: `{ x, y, px, py, vx, vy, tilt, face: 1|-1, state: 'home'|'hop'|'boop'|'dizzy'|'return', t, target, squash }` — `(x,y)` is the **feet point**; `px,py` previous step; `tilt` radians clockwise positive, eased toward the velocity direction (max ±0.45); `squash` 0…1 landing squash for render (decays).
  - `stats`: `{ boops, golds, wrong, missed, bestCombo, leavesGained }`.
- Hit decided **at tap time** (critter `rise`/`up` with h ≥ 0.25). `type` sleepy → `'wrong'`; else `'match'`.
- **Pip's motion is ballistic:** a hop is a gravity parabola from the current feet point to the head point, `g = world.g` (§4b), flight time `T = clamp(a + b·dist) / √gravity`; `vx = Δx/T`, `vy = (Δy − ½gT²)/T`. He lands (squash, `pipLand` event), the boop resolves visually there, then a return hop (a slower, higher parabola) back home to the shelf, landing with a small squash and a dust ring (`pipHome`). A tap during a hop retargets from the current point (a little mid-air kick). Taps are never blocked by his flight.
- Events: `pop {hole, kind, type}`, `boop {hole, gold, points, combo, mult, x, y}` (x,y = firefly position = hole firefly point), `wrong {hole, x, y}`, `empty {x, y}`, `miss {hole}` (a firefly holder ducked un-booped), `leafLost {leaves}`, `leafGained {leaves}`, `combo {n}` (5, 10, 15…), `levelClear {level, bonus}`, `levelUp {level, zone, loop, name}`, `gameOver {score}`, `pipLaunch {x,y}`, `pipLand {x,y}`, `pipHome {x,y}`, `nap {}` (mash guard).
- Rules (CONFIG): points 10 × mult (gold 50 × mult); mult = 1 + (combo≥5) + (combo≥10); +50 per chapter; hearts start 5, max 5, +1 every 12 fireflies; sleepy boop −1 heart + combo reset; miss −1 heart except on Easy; `GOLD_P` ≈ 0.10 of firefly pops from the 4th pop of a floor, gold stays up ×0.9; fairness: if no firefly holder has been up for ~1.7 s the next pop holds one; after 2 firefly pops in a row with no sleeper up the next is a sleeper; the first pop of every chapter holds a firefly. First chapter on Easy must be easy for a 4-year-old.

### `QTT.Weather` (`js/weather.js`) — ambient particles
`new QTT.Weather({ width: 960, height: 540, seed })`, `setLevel(zone, { instant, gravity })`, `update(dt)`, `burst(kind, x, y)` (`'sparkle'`, `'gold'`, `'ripple'`), `particles`: `[{ sprite, x, y, size, rot, flipX, alpha, layer: 'back'|'front' }]` (logical px), plus `ripples: [{x, y, r, alpha}]` (soft dust rings, drawn as flat ellipses by render; `'ripple'` burst when Quill lands home). Bounded: ≤ 60 particles. Falling motion scales with `gravity` (default `World.GRAVITY[zone]`).
- blocks (1×): dust motes floating in the window's sunbeam (`glow`, slow Brownian drift), paper planes (`plane`) gliding across in gentle phugoid swoops (sink under gravity, nose tilted with the velocity), now and then.
- plush (0.7×): feathers (`feather`) falling like light pendulums (sway with lift at the ends), soap bubbles (`bubble`) rising and wobbling, popping at the top.
- trains (1.3×): confetti (`confetti_0/1`) fluttering down fast with spin (tumbling, flipX), steam puffs (`steam`) rising and growing from the left/right edges (a toy train off-screen).
- attic (0.5×): twinkle stars (`star_tw`) in the skylight band (y < 200), glow dots (`glow`) drifting slowly, one balloon (`balloon`) floating up and swaying now and then.

### `QTT.Bot` (`js/bot.js`)
`new QTT.Bot(world, { skill: 0..1, seed })`, `step(dt)`: watches `world.holes` and calls `world.tapHole(i)` on firefly holders after a human-like reaction delay (skill 1 ≈ 0.25 s, skill 0 ≈ 1.1 s), with a mistake rate (tapping a sleeper) falling with skill; prefers gold.

## 6. Test hooks
URL params: `?speed=N&bot=1&skill=0..1&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N`.
`window.QTT.debug`: `world, weather, mode, stats, getState(), setSpeed(n), startGame(), tap(i), tapAt(x,y), setBot(on, skill), setAutoRestart(on), gotoLevel(i), spawn(i, type)`.

## 7. Files and ownership
- Character artist: `tools/art-characters/*`, `game/assets/default/{pip_*,teddy_*,robot_*,bunny_*,firefly*,leaf*,jar,lilypad,icon}.svg`.
- Environment artist: `tools/art-environment/*`, `game/assets/default/levels/**`, `game/assets/default/particles/**`.
- Mechanics engineer: `game/js/{rng,world,weather,bot}.js`, `tests/unit/*`, `tests/sim/*`, `docs/MECHANICS.md`.
- Lead (integration): `game/index.html`, `game/css/*`, `game/js/{storage,assets,audio,render,ui,main,extras}.js`, `app/*`, `tools/build.sh`, `tools/render_*.js`, `tests/e2e/smoke.js`.
- Testers: only `tests/` (their own new files) and `docs/reports/`.

## 8. Changes after the QA round (2026-12-13)
- **Sky trick** (`CONFIG.TRICK_BONUS` 10): a coin tapped while Quill is airborne (`hop`/`return`) scores +10 × mult extra; event `trick {hole, points, x, y}`; `boop` carries `trick` (the extra points); `stats.tricks`.
- **Star coins** follow gravity: chance = `GOLD_P · max(1, 1/γ)^GOLD_GRAV_K` (K = 1).
- **Toys pop at the floor's gravity** (`TOY_GRAV`): spring ω × √γ, sink time ÷ √γ, same overshoot.
- Render: gauge at x 650; coin flip apex 14 px above the bank slot, aimed at the bank's on-screen position, drawn after the HUD; floating texts at `max(96, y − 175)` and drawn before Quill; the floor sign fades out by 1.35 s.
