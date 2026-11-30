# Sora's Sky Nest — design spec (the contract)

Every module and every agent works against this file. Names here are exact.
Namespace: `window.SSN`. Storage prefix `ssn:`. Requirement: `../REQUIREMENT.md`.
Forked from `../kitten-gem-factory` (memory match engine). Internal kind names (`heart`, `drop`, …) are kept; on screen they are **eggs** with that motif painted on them.

## 1. Lessons from the reference (classic Concentration / memory games, our `kitten-gem-factory`)
| Keep | Change |
|---|---|
| Grid of face-down pairs, flip two, match stays | Matched eggs float on a soft ballistic arc (gentle wobble, not a spin) into Puffle's nest; the cards then pop away |
| A short peek at the start | Peek is announced ("Remember!") and scales with board size |
| A timer adds pressure | A **sun-clock** bar; every match adds a few seconds; Easy is very generous |
| Fast play: tapping a 3rd card closes a wrong pair at once | Same, so quick kids are never blocked |
| Each face distinct | Every egg has its **own motif AND colour** (colour-blind safe) |
| Combo multiplier | **Removed.** Replaced by the **shield bubble** twist: every 10th egg (= every 5th pair) gives Sora a bubble that forgives one costly miss |

Fantasy: **a tiny dragon fluttering over a sea of clouds, gathering painted eggs back into a sleepy cloud's nest.**

## 2. Screen and coordinates
- Logical stage **960×540 px**, y down, units px and seconds. The renderer fits it with *contain* and fills the letterbox with the tileable layers.
- `FLOOR_Y = 478`: top of the cloud floor (floor strip drawn y 470–540).
- HUD band: y 0–64 (score pill left at x 16–200, sun-clock bar x 300–640, shield meter x 660–850; HTML pause/sound buttons in the top-right corner x > 860).
- **Board rect** `BOARD = { x: 180, y: 76, w: 720, h: 392 }` (right of Puffle). Cards are centred in it.
- **Puffle** (the nest cloud) sits with its bottom-centre at `PUFFLE = { x: 92, y: 478 }`; drawn 128×176 (top at y 302). Nest bowl centre (where eggs land) at `NEST = { x: 92, y: 322 }`.
- Sora's home (idle hover) `HOME = { x: 120, y: 200 }` (above Puffle).

## 3. Art style guide
- 100 % original SVG written by our generator scripts in `tools/art-characters/gen.py` and `tools/art-environment/gen.py` (Python, writing files). Web references are for inspiration only; never trace.
- Outline: ~4 px at drawn size (scale the stroke with the viewBox), colour = a darker shade of the fill (never pure black). Round joins and caps.
- One-step shading: flat base + one darker shadow shape + one small highlight.
- No `<text>`, fonts, `<script>`, `<image>`, heavy blur filters, or external refs. Transparent backgrounds (except `outside.svg`, opaque).
- Palette mood: pastel sky kingdom — powder blue, cream-white clouds, peach, lilac, gold accents. **Sora** is a **lavender baby dragon (#b59cf0 base) with a peach belly (#ffd2b0), small coral wings (#ff8f87 membrane, #d9645f bones), cream horns and a round tummy**, big friendly eyes, tiny tail with a heart-shaped tip. **Puffle** is a big **white-pink fluffy cloud** with a sleepy smile, rosy cheeks, holding a **woven golden-brown twig nest** on top. Card backs are a **deep periwinkle plate** (contrasts the sky), faces **cream**, so eggs (saturated) pop on the face. Backgrounds are mid/low saturation; the board area stays calm.

## 4. Asset table (`game/assets/default/`)
Sizes = drawn size. Anchors in viewBox units.

### Characters (character artist)
| File | viewBox | Drawn | Anchors |
|---|---|---|---|
| `dragon_0.svg`, `dragon_1.svg` | 0 0 120 110 | 84×77 | Body centre (60,58) = world `sora.x,sora.y`. Faces right. Identical body/head geometry; only the **wings** differ: `_0` wings up (raised, spread), `_1` wings down (swept below the shoulder). Wing root at the shoulder ≈ (48,50). |
| `dragon_happy.svg` | same | same | Eyes ^^ closed-happy, little arms up, wings up, open smile. |
| `dragon_oops.svg` | same | same | Little "oops" face (round eyes, small o mouth, one paw at cheek). Never sad/crying. |
| `dragon_sleep.svg` | same | same | Eyes closed, curled up, wings folded, tail wrapped (game over). |
| `puffle_idle.svg`, `puffle_eat.svg`, `puffle_happy.svg`, `puffle_sleep.svg` | 0 0 160 220 | 128×176 | Bottom-centre (80,220). Nest bowl centre on top (80,25) — the nest is a wide woven bowl ≈ 90 wide sitting on the cloud's head. Identical cloud geometry; eat = mouth "o" + cheeks pink + nest glow, happy = eyes ^^ + little cloud-puff arms up, sleep = eyes closed + a tiny "z"-shaped puff drawn as a shape (no text). Faces right (towards the board). |
| `egg_<kind>.svg` × 12 | 0 0 100 100 | ≤ 72×72 on a card | Centre (50,52), egg is upright, ≈ 62 wide × 82 tall. Kinds (motif — base colour): `heart` hearts on red, `drop` raindrops on blue, `square` checks on green, `star` stars on yellow, `diamond` diamond band on purple, `hexagon` honeycomb on orange, `round` polka dots on pink, `triangle` zigzag band on teal, `moon` crescent moon on pale lemon, `clover` clover on lime, `octagon` speckles on brown/amber, `bolt` lightning bolt on cyan. Motifs in cream/white or a dark shade so the kind reads in greyscale too. One shine highlight. |
| `card_emblem.svg` | 0 0 64 64 | ~0.55 × card width | Card-back emblem: a cream cloud with a small golden egg peeking over it. The renderer draws the card plates itself. |
| `shield.svg` | 0 0 120 120 | ~104×104 around Sora | Soap bubble: transparent centre, thin rainbow-sheen rim (pink→gold→mint→sky), one curved highlight top-left and a small dot. Centre (60,60). Mostly transparent so Sora shows through. |
| `icon.svg` | 0 0 256 256 | — | Sora's head with an egg, on a round powder-blue badge with a cloud. Opaque full-bleed is made by the icon tool. |

### Card plates (drawn procedurally by the renderer, colours fixed here)
- Back: fill `#5a63c8`, darker inner bevel `#4850a8`, outline `#2e3478`, 4 corner star dots `#ffe9a8`; emblem centred.
- Face: fill `#fffaf0`, inner panel `#fff0dc`, outline `#b98a55`. Matched glow `#ffe066`. Keyboard highlight ring `#ff7a59`.

### Environment (environment artist)
Layers, back to front, each **horizontally tileable** and drawn pixel-exact.
| File | viewBox | Notes |
|---|---|---|
| `levels/<season>/outside.svg` | 0 0 960 540 | Opaque. The open sky beyond the terrace: sky gradient, far cloud islands with tiny round towers, rainbow (summer), distant floating hills. Drifts left at 6 px/s. One per season. |
| `room/wall.svg` | 0 0 1200 540 | Shared. The **Cloud Palace terrace**: cream-white cloud colonnade with gold trims, lilac banners, a rail of round cloud-tufts along the top y 64–90. **Three big transparent arched openings** per tile in the top half (y ≈ 96–300). Below y 300: calm, soft cloud banks (behind the board). Leave space for pinwheels at the places listed in `palette.json` → `gears`. |
| `room/floor.svg` | 0 0 600 70 | Drawn at y 470–540. A fluffy rolling cloud floor (puffy top edge y 0–22 of the tile) over a soft cloud base. The renderer scrolls it at 30 px/s (the breeze that carries the cards in). |
| `room/gear.svg` | 0 0 100 100 | A **pinwheel** (4–6 pastel vanes) centred (50,50), spun by the renderer. Mid-tone, not distracting. (File name kept from the fork.) |

Season keys: `0 spring`, `1 summer`, `2 autumn`, `3 winter`. `levels/palette.json` =
`{ "spring": {"tint":"#…","tintAlpha":0.0,"bench":"#…","accent":"#…"}, …, "gears":[{"x":…,"y":…,"r":…}, …] }` — tint is a light colour wash over the terrace for each season (spring fresh, summer warm, autumn apricot, winter cool-evening); `bench` is the opaque soft panel behind the board (must contrast the periwinkle card backs and the cream faces); `gears` are pinwheel positions inside the 1200-wide wall tile.

### Particles (environment artist), `particles/`
`blossom.svg` (0 0 20 20 pink petal), `sunmote.svg` (0 0 16 16 soft glow dot), `butterfly.svg` (0 0 24 20, wings open), `leaf.svg` (0 0 20 20 autumn leaf), `snowflake.svg` (0 0 24 24), `steam.svg` (0 0 64 64 **small cloud puff**, used for drifting cloudlets), `sparkle.svg` (0 0 32 32 four-point star), `spark.svg` (0 0 12 12 tiny round bit), `bubble.svg` (0 0 24 24 tiny soap bubble with sheen — for the shield pop burst).

## 5. Module contracts

### `rng.js` — `SSN.RNG(seed)` → `{ next(): [0,1), range(a,b), int(a,b) inclusive, pick(arr), chance(p), shuffle(arr) (in place, returns arr) }` (mulberry32). Unchanged.

### `world.js` — `SSN.CONFIG`, `SSN.DIFFICULTY`, `SSN.EGGS`, `SSN.LEVELS`, `SSN.World` (headless, deterministic, no DOM)
```
const w = new SSN.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0, config: {}, customEgg: false });
w.reset(); w.tap(i) → bool; w.tapAt(x, y) → bool; w.moveCursor(dx, dy); w.tapCursor() → bool;
w.update(dt); w.drainEvents() → [events]; w.getState() → plain object; w.gotoLevel(i); w.cardAt(x, y) → index | -1
```
- `SSN.EGGS = ['heart','drop','square','star','diamond','hexagon','round','triangle','moon','clover','octagon','bolt']`. With `customEgg: true` the kind `'custom'` replaces one egg in every level's deck.
- `SSN.LEVELS = [{cols:4,rows:3},{cols:4,rows:4},{cols:5,rows:4},{cols:6,rows:4}]` (season = level % 4).
- Fixed sub-step `CONFIG.step = 1/120`, accumulator; `w.alpha` in [0,1) for render interpolation. Sora and flyers store `prevX/prevY` (and `prevRot`) at the start of each step.
- `phase`: `'deal'` → `'peek'` → `'playing'` → `'clear'` (→ next level `'deal'`) or `'over'`. Taps only work in `'playing'`. (As in the fork.)
- State fields:
  - `t`, `level`, `season = level % 4`, `loop = floor(level/4)`, `phaseT`, `peekT`, `timeLeft`, `timeLimit`, `score`, `streak` (consecutive matches, stats only), `pairs`, `pairsLeft`, `cols`, `rows`, `cursor`, `cursorOn`.
  - **Shield (new):** `eggs` (eggs gathered this game, 2 per match), `shield` (bool), `shield01` (progress toward the next bubble 0..1 = (eggs % shieldEvery)/shieldEvery, 1 is never shown: on reaching it the meter empties), `shieldT` (s since the bubble appeared or popped; renderer uses it for the grow/pop animation), `shieldScale` (0..1.2 spring-animated bubble size: grows with overshoot on `shieldUp`, 0 when no shield), `shieldWob` (px, damped wobble of the bubble rim, kicked by Sora's turns and by `shieldBlock`).
  - `cards[]`: as in the fork: `{ id, kind, col, row, x, y, w, h, cx, cy, state:'down'|'up'|'matched'|'gone', flip, seen, wiggleT, popT, dealT, dealX, lift, wiggleX, wiggleRot, pop }`.
  - `sora = { x, y, prevX, prevY, vx, vy, rot, prevRot, flap, wingPh, state:'fly'|'happy'|'oops'|'sleep', stateT }`: steers like the fork (damped spring + max speed, banks with vx). **`flap`** 0..1 = thrust/effort (replaces the rocket `flame`); **`wingPh`** radians, advances at `2π·(wingHzIdle + wingHzBoost·flap)` (≈ 3 Hz hovering, ≈ 7 Hz on a long trip); the renderer shows `dragon_0` when `sin(wingPh) > 0` else `dragon_1`, and adds a tiny body bob of `−cos(wingPh)·wingBob` px (a downstroke lifts the body). Happy does a little loop; sleep lands on the cloud floor.
  - `puffle = { state:'idle'|'eat'|'happy'|'sleep', stateT, eaten, squash }` — `squash` is a damped spring (−0.12…0.12) kicked when an egg lands (cloud jiggle).
  - `flyers[]`: `{ id, kind, x, y, prevX, prevY, vx, vy, rot, prevRot, t, T }` — matched eggs on a **ballistic arc** (gravity `CONFIG.flyG`) from the card to NEST in `T` s; **gentle wobble** (rot = small damped sine ±0.35 rad), not a full spin.
  - `stats = { flips, matches, misses, brokenMisses, shields, blocks, levelsCleared, perfectLevels, bestStreak, timeBonus, timeLost }`.
- Rules:
  - `tap(i)` and judging: as in the fork (including `missLock`).
  - Match: `streak++`, `score += pointsPerMatch` (+ `braveBonus` if `shield` is up), `timeLeft += DIFFICULTY.matchBonus`, `eggs += 2`, cards matched, two flyers. If `eggs` crossed a multiple of `CONFIG.shieldEvery` (10): no shield → `shield = true` + event `shieldUp`; already shielded → `timeLeft += CONFIG.shieldSpare` + event `shieldSpare {s}`.
  - Miss: cards wiggle, flip back after `DIFFICULTY.missDelay`, `streak = 0`. If either card was `seen` before (a costly miss): with `shield` → shield pops (`shield=false`), event `shieldBlock {x, y}` (x,y = Sora), nothing lost; without → `timeLeft -= DIFFICULTY.missTime` (never below 0.5 s left from a miss alone), level no longer perfect, event `miss {ids, broke:true, lost}`. Uncostly miss → `miss {ids, broke:false, lost:0}`.
  - `timeLeft` counts down only in `'playing'`; ≤ 0 → `'over'`.
  - Clear: `score += clearPerSecond × ceil(timeLeft)` (the fork's tidy-bonus scaling may stay); perfect `+perfectBonus`.
  - `timeLimit = DIFFICULTY.time[season] × max(loopMin, loopMul^loop)`.
  - The shield carries over between levels; it is cleared by `reset()`.
- `SSN.DIFFICULTY = { easy: { time:[…4], matchBonus, missDelay, missTime, peek, peekPerPair, missLock, loopMul, loopMin }, normal: {…}, hard: {…} }`. Level 1 Easy must be comfortably winnable by a 4–6-year-old.
- Events: `deal {level, season}`, `peekStart`, `peekEnd`, `flip {id, x, y}`, `match {ids:[a,b], kind, x, y, score, eggs, brave}`, `miss {ids, broke, lost}`, `flipBack {ids}`, `eggLand {kind}`, `shieldUp {x,y}`, `shieldBlock {x,y}`, `shieldSpare {s}`, `timeBonus {s}`, `hurry`, `tick {s}`, `levelClear {level, bonus, perfect}`, `levelUp {level, season}`, `gameOver {score}`.
- Removed from the fork: `mult`, `combo01`, `comboUp`, `comboDown`, `missPenalty`, `multMax`.

### `weather.js` — `SSN.Weather({ width, height, seed })`
- `setLevel(season, { instant })`, `update(dt)`, `burst(kind, x, y, n)` (kind `'sparkle'|'spark'|'confetti'|'bubble'`), `steam(x, y)` (a drifting cloudlet).
- `particles[]` = `{ sprite, x, y, size, rot, flipX, alpha, layer, color? }`; layers `'outside'`, `'room'`, `'front'` as in the fork.
- Spring: blossom petals tumbling. Summer: sun motes + 1–2 butterflies. Autumn: leaves tumbling/pendulum. Winter: snow in 3 depth layers. Cloudlets (`steam`) drift up/right from 2 spots on the terrace (room). Bursts: sparkles on match, **bubble** burst (8–12 tiny bubbles that drift up and fade, slight buoyancy and drag) on `shieldBlock`, confetti on level clear.
- Hard cap: 260 particles.

### `bot.js` — `SSN.Bot(world, { skill: 0..1, seed })` — unchanged from the fork.

### Renderer, assets, audio, UI, main (integrator)
- `assets.js` loads SVGs, pre-rasterizes at render scale, custom picture slots: `hero` (Sora), `gem` (one egg pair; slot key kept), `wall`.
- `render.js`: outside → outside particles → wall → pinwheels → room particles → floor → bench → cards → Puffle (+squash) → flyers → Sora (+ shield bubble) → front particles → juice → HUD (score, sun-clock, shield meter) → banners.

## 6. Test hooks
URL params: `?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`.
`window.SSN.debug`: `world, weather, mode, stats, getState(), setSpeed(n), tap(i), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i)`.
Modes: `title` (bot attract demo) → `playing` ⇄ `paused` → `over`.
