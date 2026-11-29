# Bizzy's Frosty Kitchen — design spec (the contract)

Every module and every agent works against this file. Names here are exact.
Namespace: `window.BKF`. Storage prefix `bkf:`. Requirement: `../REQUIREMENT.md`.
This game is a fork of `../panda-volcano-melody` (same genre): the code was mechanically renamed
(Tofu→Bizzy, crab→jelly, volcano→maker, crater→spout, note→flake, mango→honey, palm/rock/bush→jar/cube/bun,
season→zone, spring/summer/autumn/winter→counter/fridge/freezer/icebox). What changes is listed here.

## 1. Lessons from the reference (Pac-Man-style collectors, our own `panda-volcano-melody`)
| Keep | Change |
|---|---|
| Top-down field, free analog movement (hold a finger → go there), no maze | The hero **flies**: Bizzy hovers (bob), glides a little (lower brake), banks into turns |
| Few slow "grumpy-but-cute" chasers that slide around obstacles | Jellies **wobble** (squash & stretch while moving) instead of scuttling |
| Song meter: each caught item plays the next note of the zone's song | Items are snowflakes that **flutter down** (drag + sway) instead of ballistic arcs with a bounce; they can be caught in the air; ground flakes **melt** |
| Central obstacle that puffs out items | Frostie the ice-maker (a chubby retro fridge-shaped snow-cone machine with a sleepy face) |
| Combo multiplier | **No Coco helper.** Instead: every 10th flake → **bubble shield** (the twist) |
| Rare heart refill | Honey pot instead of mango |

Fantasy: **a little bee zipping around a cozy winter kitchen, catching snowflakes before they melt.**

## 2. Screen and coordinates
- Logical stage **960×540 px**, y down, units px and seconds. The renderer fits it with *contain* and fills the letterbox with the tileable surround (`levels/sea.svg` = kitchen floor tiles; file name kept for the code).
- Top-down 3/4 view. Every entity's `x,y` is its **ground point** (shadow centre). Things in the air have `z` (px above ground, up = +z), drawn at `y − z`, shadow at `y`.
- Bizzy has `bizzy.z` (hover height, ≈ 26 ± 4 px bob). Her sprite is drawn at `y − z` with its ground anchor; her shadow at `y` shrinks/fades with z.
- **Draw order:** ground → ground particles → shadows → props, maker, jellies, flakes, honey, Bizzy **y-sorted by ground y** → air particles → juice → HUD. The shield bubble is drawn with Bizzy (around her body).
- HUD band y 0–60 (score pill left x 14–220; song meter centre x 300–660; hearts right x 680–850; HTML pause/sound buttons top-right x > 860). A **shield meter** (10 small dots that fill, or a bubble icon when a shield is up) sits under the score pill (x 14–220, y 62–80). Nothing playable there.
- **Arena:** `ARENA = { x: 40, y: 92, w: 880, h: 420 }`. The ground art's floor covers at least this rect; a rim (counter edge / shelf edge / drawer wall / ice wall) surrounds it.
- **Maker (Frostie):** ground anchor `MAKER = { x: 480, y: 330 }`; solid circle `{ x: 480, y: 305, r: 78 }`; spout (where flakes and frosty puffs leave) `SPOUT = { x: 480, y: 196 }`.
- Bizzy spawns at `SPAWN = { x: 480, y: 470 }`.

## 3. Art style guide
- 100 % original SVG written by generator scripts in `tools/art-characters/` and `tools/art-environment/` (Python, writing files). Web references for inspiration only; never trace.
- Outline ~3.5–4 px at drawn size (scale the stroke with the viewBox), colour = a darker shade of the fill (never pure black; Bizzy's brown stripes `#5a3a22`-ish outlined `#3a2414`). Round joins and caps.
- One-step shading: flat base + one darker shadow shape + one small highlight.
- No `<text>`, fonts, `<script>`, `<image>`, heavy filters, or external refs. Transparent backgrounds (except `ground.svg` and `sea.svg`, opaque).
- Palette mood: cozy winter kitchen — warm honey wood and cream for the Countertop, cool whites and pale blues for the Fridge, frosty icy blues for the Freezer, deep twilight blue-violet with glints for the Ice Cellar. **Bizzy:** golden yellow `#ffc93c`-ish with brown stripes, a small **red knitted scarf**, pale translucent-looking wings (light blue-white with an outline), big friendly eyes. **Jellies:** **raspberry pink-magenta** wobbly gelatin domes with a cream dollop on top, grumpy-cute brows, glossy highlight. **Flakes** (saturated, distinct shape *and* colour, cream halo ring so they pop on light and dark floors): 0 = **orange** six-arm star flake, 1 = **blue** hexagon plate flake, 2 = **green** fern/dendrite flake, 3 = **purple** ring flake (hollow centre). Ground art is **mid/low saturation, low contrast** so characters and flakes always win, and never uses raspberry pink or the flake colours in big areas.

## 4. Asset table (`game/assets/default/`)
Sizes = drawn size. Anchors in viewBox units. All frames of a character share identical body geometry.

### Characters (character artist)
| File | viewBox | Drawn | Anchors / notes |
|---|---|---|---|
| `bizzy_idle.svg`, `bizzy_walk1.svg`, `bizzy_walk2.svg` | 0 0 120 120 | 72×72 | Ground anchor bottom-centre **(60,114)** = where the renderer puts `y − z` (so she floats z px above her shadow; do **not** draw a shadow in the SVG). Body centre ≈ (60,64). Faces **right** (renderer mirrors). 3/4 front view, round fuzzy body, red scarf, little stinger-free round bottom (kid-friendly: **no stinger**). idle = wings mid; walk1 = wings up; walk2 = wings down (the names stay "walk" for the code; they are flap frames). |
| `bizzy_happy.svg` | same | same | Eyes ^^, little arms up. |
| `bizzy_hurt.svg` | same | same | Dizzy: swirly eyes (renderer adds stars) — never sad, no tears. |
| `bizzy_sleep.svg` | same | same | Curled up asleep, wings folded, eyes closed, a tiny "z" bubble is drawn by the renderer — the sprite sits on the ground (anchor = bottom). |
| `jelly_1.svg`, `jelly_2.svg` | 0 0 100 80 | 56×45 | Ground point bottom-centre **(50,76)**. Front view: wobbly dome, cream dollop, two eyes, grumpy-cute brows. 1 = squashed wide, 2 = stretched tall (the wobble). Symmetric. |
| `jelly_dizzy.svg` | same | same | Swirly eyes, slumped wide (after a bump / shield bounce). |
| `flake_0.svg` … `flake_3.svg` | 0 0 64 64 | 40×40 | Centre (32,32). See palette above. Each with a soft cream halo ring. |
| `honey.svg` | 0 0 64 64 | 36×36 | Centre (32,32). Round honey pot with a drip and a tiny heart on the label (no text). |
| `shield.svg` | 0 0 120 120 | 92×92 | Centre (60,60) = Bizzy's body centre. Soap bubble: mostly transparent fill (alpha ≈ 0.12), iridescent rim (soft pink→blue→mint gradient stroke), two highlight arcs. |
| `heart_full.svg`, `heart_empty.svg` | 0 0 40 36 | 26×24 | HUD hearts. |
| `icon.svg` | 0 0 256 256 | — | Bizzy's head next to a snowflake on a round honey-yellow or icy-blue badge (opaque full-bleed square background is made by the icon tool, keep the badge centred). |

### Environment (environment artist)
| File | viewBox | Notes |
|---|---|---|
| `levels/<zone>/ground.svg` | 0 0 960 540 | Opaque, one per zone (`counter fridge freezer icebox`). Top-down: a floor that covers ARENA with ≥ 20 px to spare, a rim around it, and at the stage edges the flat surround colour so it meets `sea.svg`. counter = honey wood planks + a cream tile border; fridge = frosted glass shelf with cool white-blue light, faint shelf ribs; freezer = frosty pale-blue ice with frost ridges and a few frozen peas; icebox = deep blue-violet packed snow with glints. Flat decor only, low contrast, nothing that looks like a flake, jelly or honey pot. Leave the maker footprint (circle 480,305 r≈100) plain. |
| `levels/sea.svg` | 0 0 240 240 | Opaque, tileable in **both** directions: cozy kitchen floor tiles (soft checker, muted), base colour = the ground art's edge colour (use one shared surround colour for all four zones, e.g. a muted warm grey-blue). The renderer drifts it very slowly. |
| `props/maker.svg`, `props/maker_frost.svg` | 0 0 240 200 | Drawn **216×180**, base centre (120,190) at `MAKER`. Spout centre **(120,49)**. Frostie: a chubby rounded retro fridge-shaped ice-maker in mint/cream with chrome trim, a sleepy happy face (closed eyes, rosy cheeks), a little round spout/chimney on top with a frosty glow. `maker_frost` (freezer + icebox zones) is covered in frost and has icicles on its edges. Footprint ≈ 200 px wide. |
| `props/<kind>_<zone>.svg`, kind ∈ `jar cube bun` | jar 0 0 120 150 · cube 0 0 100 80 · bun 0 0 100 80 | jar drawn 96×120, cube 70×56, bun 80×64. Anchor **bottom-centre** = ground point. Per zone: jar = cookie jar / milk bottle / ice-pop stack / tall ice crystal; cube = butter dish / cheese wedge / ice cube / ice block; bun = cinnamon bun / round lettuce or cheese wheel / bag of frozen peas / snow mound. |

`levels/palette.json` = `{ "counter": { "banner", "accent", "tint", "tintAlpha", "sea", "hud" }, "fridge": {…}, "freezer": {…}, "icebox": {…} }` (same meaning as before: banner colour, light wash, surround colour, HUD pill colour).

### Particles (environment artist), `particles/` (names are what `weather.js` uses)
`mote.svg` (0 0 16 16 warm flour/sun mote), `steam.svg` (0 0 48 64 soft white wisp), `mist.svg` (0 0 96 48 low cold mist puff), `snowflake.svg` (0 0 24 24 small background snow), `glint.svg` (0 0 24 24 icy twinkle), `smoke.svg` (0 0 64 64 frosty white-blue puff from the spout), `dust.svg` (0 0 32 32 soft puff for the shadow/ground), `sparkle.svg` (0 0 32 32 four-point star), `spark.svg` (0 0 12 12 tiny round bit), `ripple.svg` (0 0 48 24 ellipse ring), `droplet.svg` (0 0 16 20 a melt-water drop, for melting flakes and the bubble pop).

## 5. Module contracts

### `rng.js` — unchanged.

### `world.js` — `BKF.CONFIG`, `BKF.DIFFICULTY`, `BKF.LEVELS`, `BKF.ARENA`, `BKF.MAKER`, `BKF.SPOUT`, `BKF.SPAWN`, `BKF.World`
API unchanged: `new BKF.World({ seed, difficulty, level, config })`, `reset()`, `setTarget(x,y)`, `clearTarget()`, `setAxis(ax,ay)`, `update(dt)`, `drainEvents()`, `getState()`, `gotoLevel(i)`, `alpha`. Fixed step 1/120 s; every mover stores `prevX/prevY/prevZ`.
- `LEVELS[i % 4] = { zone, props: [...] }` — unchanged layout rules (`zone` key replaces `season`).
- Phases unchanged: `'intro'` → `'playing'` → `'clear'` / `'over'`.
- **State fields:** as before (`t, level, zone = level % 4, loop, phase, phaseT, score, hearts, maxHearts, got, goal, combo, comboT, comboWindow, invulnT`), plus:
  - `bizzy = { x, y, z, prevX, prevY, prevZ, vx, vy, face, bank (−1..1, eased lean from lateral acceleration), state:'idle'|'walk'|'happy'|'hurt'|'sleep', stateT, walk (flap phase: grows with time, faster when moving), r }`. Flight feel: lower `brake` than the panda (short glide), `z` = `CONFIG.hoverZ` + bob (`hoverBob` px at `hoverHz`), dips a little on catching; `sleep` → z eases to 0.
  - `jellies[]` as crabs before (`state:'enter'|'wander'|'chase'|'dizzy'`; **no `'scared'`**), plus `squash` (−1..1, the wobble, driven by a damped spring excited by acceleration/hops; renderer picks jelly_1 for squash < 0, jelly_2 for > 0 and scales).
  - `flakes[] = { id, kind 0..3, x, y, z, vx, vy, vz, prevX, prevY, prevZ, sway (phase), state:'fly'|'ground', age, life, src:'pop'|'maker', spin }` — `'pop'` flakes appear high (z ≈ 70) and flutter down at their spot; `'maker'` flakes leave SPOUT (z = `CONFIG.spoutZ` ≈ 134) with an upward/outward puff, then fall under gravity **with air drag** (terminal fall ≈ 55–70 px/s) and a sideways **pendulum sway** (±12–20 px, ≈ 0.8 Hz) towards a landing spot 120–300 px from the maker inside ARENA and off obstacles. They land softly (no bounce) and rest. A flake is catchable when `z < CONFIG.catchZ` (≈ 70: Bizzy flies, so most of the fall is catchable) and Bizzy's ground point is within `pickR`. Ground flakes **melt**: the renderer shrinks them in the last `blinkTime` s.
  - `honey = null | {...}` as mango before.
  - **`shield`**: `bubble = { on: bool, t (s since it went up), popT (s since last pop, for the renderer) }`, `toShield` (flakes counted towards the next shield, 0..9), `CONFIG.shieldEvery = 10`.
  - `maker = { rumbleT, next, puffT }`.
  - `stats = { flakes, makerFlakes, airCatches, pinches, honeys, levelsCleared, perfectLevels, bestCombo, distance, shields, blocks, shieldBonus }`.
- **Rules:**
  - Flake value `10 + 2 × min(10, combo)`; combo window per difficulty.
  - `got >= goal` → `'clear'` (+50, +50 perfect).
  - **Shield:** every caught flake does `toShield++`; at 10 → `toShield = 0` and if no shield: shield on (event `shieldUp`), else `score += 25` (event `shieldBonus`). A jelly touch while the shield is on (and `invulnT <= 0`) → the shield pops (event `shieldPop {x,y}`), the jelly is knocked back hard and goes dizzy, Bizzy gets a short knock (no hurt state), `invulnT = CONFIG.shieldInvuln` (≈ 1.0 s), **no heart lost, the combo is kept**. The shield persists across zones; it is cleared on reset.
  - Pinch without shield: as before (heart, invuln 2.5 s, hurt, knock-back, jelly dizzy, combo ends).
  - Spawning and difficulty growth as before. Remove everything about Coco (helper, scared jellies, byCoco). Retune `DIFFICULTY` for flight + the shield (Countertop on Easy comfortable for a 4–6-year-old).
- **Events:** `intro {level, zone}`, `go`, `step {x,y}` (now: a wing-beat tick ~ every 0.25 s while moving, the renderer may use it for little air puffs), `pop {id,kind,x,y}`, `rumble`, `blow {n}`, `land {id,x,y}`, `flake {id,kind,x,y,score,combo,idx,air}` (`air` = caught while z ≥ 8), `comboEnd {n}`, `jellyIn {id}`, `pinch {x,y,hearts}`, `shieldUp {x,y}`, `shieldPop {x,y}`, `shieldBonus {x,y,score}`, `honeyPop {x,y}`, `honey {x,y,hearts}`, `fade {id,x,y}` (melted), `levelClear {level,bonus,perfect}`, `levelUp {level,zone}`, `gameOver {score}`.

### `weather.js` — `BKF.Weather({ width, height, seed })`
API unchanged: `setLevel(zone, { instant })`, `update(dt)`, `burst(kind,x,y,n)` (`'sparkle'|'spark'|'confetti'|'stars'|'drops'|'bubble'`), `smoke(x,y)` (a frosty puff from the spout), `dust(x,y)`, plus `melt(x,y)` (2–3 droplets falling + a ripple on the ground layer).
- Zone ambience: counter = warm motes drifting + occasional steam wisps rising from the bottom edge; fridge = low cold mist puffs drifting sideways near the floor + a few glints; freezer = snow in 3 depth layers; icebox = denser snow in 3 depth layers + twinkling glints. Sparse over the play area. Hard cap 260 particles.
- `particles[] = { sprite, x, y, size, rot, flipX, alpha, layer, color? }` unchanged.

### `bot.js` — unchanged contract (no Coco logic; may value an existing shield by taking slightly more risk).

### Renderer, assets, audio, UI, main (integrator)
- Custom picture slots: `hero` (Bizzy), `flake` (all four flakes, round sticker), `ground` (floor).
- Renderer additions: Bizzy hover/bank/flap, wing-blur, shadow by z; jelly squash; flake sway + spin + melt shrink; shield bubble (wobble when it goes up, pop ring + droplets); shield meter in the HUD.
- Audio: catching a flake rings a bell/celesta note of the zone's song; shield up = rising bubbly arpeggio; shield pop = soft "plip"; jelly bump = "boing"; Frostie rumble = soft fridge hum.

## 6. Test hooks
URL params: `?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`.
`window.BKF.debug`: `world, weather, mode, stats, getState(), setSpeed(n), setTarget(x,y), clearTarget(), setAxis(ax,ay), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i)`.
Modes: `title` (bot attract demo) → `playing` ⇄ `paused` → `over`.
