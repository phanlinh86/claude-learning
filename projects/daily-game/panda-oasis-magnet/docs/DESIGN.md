# Dango's Lucky Oasis — design spec (the contract)

Every module and every agent works against this file. Names here are exact.
Namespace: `window.POM`. Storage prefix `pom:`. Requirement: `../REQUIREMENT.md`.
This game is a fork of `../bee-kitchen-frost` (same genre). The code was mechanically renamed
(BKF→POM, Bizzy→Dango, jelly→tumble, flake→coin, honey→melon, Frostie→Burble, snowflake→sandgrain,
counter/fridge/freezer/icebox→palms/bazaar/dunes/stars, maker_frost→maker_night). What changes is listed here.
**The shield bubble is removed; the twist is now the magnet power-up.**

## 1. Lessons from the reference (Pac-Man-style collectors, our own `bee-kitchen-frost`)
| Keep | Change |
|---|---|
| Top-down field, free analog movement (hold a finger → go there), no maze | The hero rides a **flying carpet**: same hover/glide/bank flight, the carpet ripples (2 frames) |
| Few slow "grumpy-but-cute" chasers that slide around obstacles | **Tumbleweeds** that really **roll** (rotation = distance / radius) and do little hops when they bump or turn; the face does not rotate |
| Song meter: each caught item plays the next note of the chapter's tune | Items are **coins**: heavy, ballistic arcs with a **flip** in the air, 1–2 small **bounces**, then a decaying **settle wobble**; no flutter/drag sway. Ground coins **sink** into the sand |
| Central object that blows items out | **Burble the fountain** splashes coins out of its water jet |
| Every 10th item → shield | **Magnet power-up** every 12th coin (the twist) — see §5 |
| Rare heart refill | Watermelon slice (`melon`) |
| Zone crossfade | **Storybook page turn** between chapters (renderer) |

Fantasy: **a little panda zipping about an oasis on a flying carpet, catching lucky coins as they splash and spin.**

## 2. Screen and coordinates (unchanged from the reference)
- Logical stage **960×540 px**, y down, units px and seconds. *Contain* fit; the letterbox is filled with the tileable surround `levels/sea.svg` (here: rippled sand).
- Top-down 3/4 view. Every entity's `x,y` is its **ground point** (shadow centre). Things in the air have `z` (px above ground), drawn at `y − z`, shadow at `y`.
- Dango has `dango.z` (hover height ≈ 26 ± 4 px bob). Sprite drawn at `y − z` with its ground anchor; shadow at `y`.
- **Draw order:** ground → ground particles → landing marks → shadows → props, maker, tumbles, coins, melon, magnet item, Dango **y-sorted by ground y** → air particles → juice → HUD.
- HUD band y 0–60 (score pill x 14–220; tune meter x 300–660; hearts x 680–850; HTML pause/sound buttons x > 860). **Magnet meter** under the score pill (x 14–220, y 62–80): 12 small dots that fill towards the next magnet, or, while the magnet is on, a draining bar with a magnet icon.
- `ARENA = { x: 40, y: 92, w: 880, h: 420 }`. `MAKER = { x: 480, y: 330 }`; solid circle `{ x: 480, y: 305, r: 78 }`; `SPOUT = { x: 480, y: 196 }` (top of the water jet). `SPAWN = { x: 480, y: 470 }`.

## 3. Art style guide
- 100 % original SVG written by generator scripts in `tools/art-characters/gen.py` and `tools/art-environment/gen.py` (Python, writing files). Web references for inspiration only; never trace.
- Outline ~3.5–4 px at drawn size (scale the stroke with the viewBox), colour = a darker shade of the fill (never pure black; Dango's black patches `#2e2a33` outlined `#1c1820`). Round joins and caps.
- One-step shading: flat base + one darker shadow shape + one small highlight.
- No `<text>`, fonts, `<script>`, `<image>`, heavy filters, or external refs. Transparent backgrounds (except `ground.svg` and `sea.svg`, opaque).
- Palette mood: warm storybook desert. Palm Spring = pale gold sand, sage-green palm shade, turquoise pool edge; Rug Bazaar = terracotta tiles, muted rug borders (dusty rose, indigo, saffron at LOW saturation); Windy Dunes = deeper amber/ochre dunes with ripple lines; Starlit Well = deep blue-violet sand, warm lantern pools.
- **Dango:** classic panda (white `#f7f5f0`-ish, black-brown patches), round and chubby, sitting cross-legged on a **teal flying carpet `#1fa3a0`-ish with a gold border and tassels**, a little **orange neckerchief**, big friendly eyes in the eye patches. **Tumbleweeds:** sandy-tan **`#c9a06a`-ish** round bramble balls (loops of twig, clearly see-through gaps), with a grumpy-cute face drawn separately. **Coins** (saturated, distinct shape *and* colour, cream halo ring so they pop on sand and on the night chapter): 0 = **gold** round coin with a star stamp, 1 = **silver-blue** octagon coin with a square hole, 2 = **copper/red-orange** scalloped (flower-edged) coin with a heart stamp, 3 = **green (jade)** hexagon coin with a ring stamp. **Magnet:** red horseshoe with silver tips and a little sparkle. Ground art is **mid/low saturation, low contrast**, and never uses teal, the coin colours, or the magnet red in big areas.

## 4. Asset table (`game/assets/default/`)
Sizes = drawn size. Anchors in viewBox units. All frames of a character share identical body geometry.

### Characters (character artist)
| File | viewBox | Drawn | Anchors / notes |
|---|---|---|---|
| `dango_idle.svg`, `dango_walk1.svg`, `dango_walk2.svg` | 0 0 120 120 | 72×72 | Ground anchor bottom-centre **(60,114)** = where the renderer puts `y − z` (the carpet's lowest point is ≈ y 112; no shadow in the SVG). Body centre ≈ (60,64). Faces **right** (renderer mirrors). 3/4 front view: panda sitting cross-legged on the carpet (carpet ≈ 104 wide, seen at a slant, ≈ y 92–112). idle = carpet flat; walk1 = carpet front edge waving up; walk2 = waving down (tassels swing). |
| `dango_happy.svg` | same | same | Eyes ^^, little paws up. |
| `dango_hurt.svg` | same | same | Dizzy: swirly eyes (renderer adds stars) — never sad, no tears. |
| `dango_sleep.svg` | same | same | Curled up asleep on the carpet (carpet flat on the ground, edges curled up a bit), eyes closed. |
| `tumble_body.svg` | 0 0 100 100 | 56×56 | Round bramble ball, **centre (50,50)**, radius ≈ 44, rotationally "neutral" (looks fine at any angle — the renderer spins it). Ground point = bottom (50,96). |
| `tumble_face.svg`, `tumble_face_dizzy.svg` | 0 0 100 100 | 56×56 | Same frame as the body. Only the face: two eyes with grumpy-cute brows and a small pout (dizzy: swirly eyes, wobbly mouth), sitting on a soft sandy patch so it reads over the twigs. Centred around (50,52). Not rotated by the renderer; it is shifted a few px towards the rolling direction. |
| `coin_0.svg` … `coin_3.svg` | 0 0 64 64 | 40×40 | Centre (32,32). Face-on coin (renderer squashes x for the flip). Each with a soft cream halo ring. |
| `melon.svg` | 0 0 64 64 | 36×36 | Centre (32,32). Watermelon slice with seeds and a tiny heart shine. |
| `magnet.svg` | 0 0 64 64 | 40×40 | Centre (32,32). Red horseshoe magnet, opening up, silver tips, a small sparkle; cream halo ring like the coins. |
| `heart_full.svg`, `heart_empty.svg` | 0 0 40 36 | 26×24 | HUD hearts. |
| `icon.svg` | 0 0 256 256 | — | Dango's head + a gold coin on a round sand-gold or teal badge. |

### Environment (environment artist)
| File | viewBox | Notes |
|---|---|---|
| `levels/<chapter>/ground.svg` | 0 0 960 540 | Opaque, one per chapter (`palms bazaar dunes stars`). Top-down floor that covers ARENA with ≥ 20 px to spare, a rim around it, and at the stage edges the flat surround colour so it meets `sea.svg`. palms = pale sand with sage palm-shadow shapes and a turquoise pool edge along one border (outside ARENA or as a flat rim); bazaar = terracotta tiles with faded rug rectangles; dunes = amber dune ripples; stars = deep blue-violet sand with soft lantern light pools. Low contrast, flat decor only, nothing coin-like. Leave the maker footprint (circle 480,305 r≈100) plain. |
| `levels/sea.svg` | 0 0 240 240 | Opaque, tileable both ways: soft sand ripples, one shared muted colour for all chapters. |
| `props/maker.svg`, `props/maker_night.svg` | 0 0 240 200 | Drawn 216×180, base centre (120,190) at `MAKER`. Jet top **(120,49)** = SPOUT. Burble: a round tiled fountain basin (blue-and-white tiles, sandstone rim) with a small central tier and a water jet; a sleepy happy face on the front of the basin (closed eyes, rosy cheeks). `maker_night`: the same with glowing blue water and two little lit lanterns on the rim. Footprint ≈ 200 px wide. |
| `props/<kind>_<chapter>.svg`, kind ∈ `jar cube bun` | jar 0 0 120 150 · cube 0 0 100 80 · bun 0 0 100 80 | jar drawn 96×120, cube 70×56, bun 80×64. Anchor bottom-centre = ground point. jar (tall) = palm tree / lantern post with hanging lantern / tall cactus with a pink flower / brass lantern stand (lit); cube = mossy stone block / crate of dates / sandstone ruin block / stack of cushions; bun = round flowering bush / big clay pot / round sandstone rock / clay pot with glowing flowers. |

`levels/palette.json` = `{ "palms": { "banner", "accent", "tint", "tintAlpha", "sea", "hud" }, "bazaar": {…}, "dunes": {…}, "stars": {…} }`.

### Particles (environment artist), `particles/`
`mote.svg` (0 0 16 16 golden pollen mote), `wisp.svg` (0 0 48 64 soft incense wisp), `sandgrain.svg` (0 0 24 24 a short blown-sand streak, horizontal), `glint.svg` (0 0 24 24 twinkle), `firefly.svg` (0 0 24 24 warm yellow-green glow dot with a soft halo), `smoke.svg` (0 0 64 64 water spray puff, white-blue), `dust.svg` (0 0 32 32 sand puff), `sparkle.svg` (0 0 32 32 four-point star), `spark.svg` (0 0 12 12 tiny round bit), `ripple.svg` (0 0 48 24 ellipse ring), `droplet.svg` (0 0 16 20 water drop). Remove `mist.svg` and `steam.svg`.

## 5. Module contracts

### `rng.js` — unchanged.

### `world.js` — `POM.CONFIG`, `POM.DIFFICULTY`, `POM.LEVELS`, `POM.ZONES`, `POM.ARENA`, `POM.MAKER`, `POM.SPOUT`, `POM.SPAWN`, `POM.World`
API unchanged: `new POM.World({ seed, difficulty, level, config })`, `reset()`, `setTarget(x,y)`, `clearTarget()`, `setAxis(ax,ay)`, `update(dt)`, `drainEvents()`, `getState()`, `gotoLevel(i)`, `alpha`. Fixed step 1/120 s; every mover stores `prevX/prevY/prevZ`. `zone = level % 4` indexes `ZONES = ['palms','bazaar','dunes','stars']` (the code still says zone; the UI says chapter).
- **State fields** (as in the reference unless listed): `t, level, zone, loop, phase ('intro'|'playing'|'clear'|'over'), phaseT, score, hearts, maxHearts, got, goal, combo, comboT, comboWindow, invulnT`, and:
  - `dango = { x, y, z, prevX, prevY, prevZ, vx, vy, face, bank, state:'idle'|'walk'|'happy'|'hurt'|'sleep', stateT, walk, r }` — flight unchanged (the carpet).
  - `tumbles[] = { id, x, y, z, vx, vy, vz, prevX, prevY, prevZ, state:'enter'|'wander'|'chase'|'dizzy', stateT, r, squash, roll, prevRoll, … }`: `roll` (rad) grows with ground distance travelled / `tumbleR` (signed: +ve rolling right), `z` ≥ 0 is a small hop (gravity arc) when it bounces off a prop/another tumble, turns sharply or lands from the 'enter' roll-in; `squash` (−1..1) is kicked on landing.
  - `coins[] = { id, kind 0..3, x, y, z, vx, vy, vz, prevX, prevY, prevZ, state:'fly'|'ground'|'pull', age, life, src:'pop'|'maker', spin, prevSpin, wob, bounces, landX, landY }`:
    - `'maker'` coins leave SPOUT (z = `spoutZ`) and fly a **ballistic arc** (gravity `coinG`, little drag) to a planned landing spot (`landX, landY`, 120–300 px from the maker, inside ARENA, off obstacles); `'pop'` coins jump up out of the sand at their spot (vz up, peak ≈ 50–60 px) and fall back.
    - In the air `spin` (rad, the flip angle around the coin's vertical axis) advances at `spinV`; the renderer squashes the coin's width by `|cos(spin)|` (min 0.15).
    - Landing: bounce with restitution ≈ 0.3–0.4 (1–2 hops), then `state='ground'`, `wob` = 1 decaying to 0 over ≈ 0.6 s (the settle wobble; renderer: small rotation/scale jiggle).
    - Catchable when `z < catchZ` (≈ 70) and Dango's ground point within `pickR`. `air` = caught at z ≥ `airZ`.
    - `'pull'` = being pulled by the magnet (see below). Ground coins sink after `life` (renderer shrinks in the last `blinkTime` s).
  - `melon = null | {...}` as the reference's melon/honey.
  - **Magnet (the twist):**
    - `toMagnet` (coins counted towards the next magnet, 0..`magnetEvery`−1; counts every caught coin across the run).
    - `magnetItem = null | { x, y, z, prevX, prevY, prevZ, age, life, state:'drop'|'ground' }` — spawns (event `magnetSpawn {x,y}`) when `toMagnet` wraps to 0, at a reachable spot 160–320 px from Dango inside ARENA and off obstacles; it drops in from z ≈ 120 with a little bounce, then hovers/bobs (z = 8 + 4·sin) and lasts `magnetItemLife` (10 s; Easy 14 s; event `magnetGone {x,y}` if missed). Only one item at a time; if one is already waiting, the new one is skipped (no stacking).
    - Grabbed when Dango is within `pickR + 6` → event `magnetOn {x,y,dur}`; `magnet = { on: true, left (s), dur (s), t (s since on) }`, `left = magnetTime` (8 s; Easy 10). Grabbing while on: `left = min(left + magnetTime, 1.5 × magnetTime)`. When `left` reaches 0 → `magnet.on = false`, event `magnetOff`.
    - While on: each coin within `magnetR` (≈ 220 px ground distance) of Dango switches to `'pull'`: a ground coin hops (vz ≈ 120) and is pulled; the pull is an acceleration towards Dango's ground point `magnetPull × (0.35 + 0.65 × (1 − d/magnetR))` capped at `magnetMaxV` (≈ 560 px/s) with a little damping of the sideways velocity so it curves in (no orbiting); z eases towards ≈ 20. Coins that are in flight inside the radius curve in the same way. Pulled coins are caught by the normal pick rule (they score normally, keep the combo, count as `stats.magnetCoins`). Tumbles and the melon are not affected.
    - Magnet state persists across chapters; cleared on reset.
  - `maker = { rumbleT, next, puffT }`.
  - `stats = { coins, makerCoins, airCatches, pinches, melons, levelsCleared, perfectLevels, bestCombo, distance, magnets, magnetCoins, magnetsMissed }`.
- **Rules:** coin value `10 + 2 × min(10, combo)`; `got >= goal` → `'clear'` (+50, +50 perfect); pinch: heart −1, invuln 2.5 s, hurt, knock-back, tumble dizzy, combo ends. Remove everything about the shield (`bubble`, `toShield`, `shield*` config, events). Retune `DIFFICULTY` (The Palm Spring on Easy comfortable for a 4–6-year-old).
- **Events:** `intro {level, zone}`, `go`, `step {x,y}`, `pop {id,kind,x,y}`, `rumble`, `blow {n}`, `land {id,x,y}` (first touchdown), `bounce {id,x,y}` (later small hops), `coin {id,kind,x,y,score,combo,idx,air,magnet}`, `comboEnd {n}`, `tumbleIn {id}`, `tumbleHop {id,x,y}`, `pinch {x,y,hearts}`, `magnetSpawn {x,y}`, `magnetOn {x,y,dur}`, `magnetOff`, `magnetGone {x,y}`, `melonPop {x,y}`, `melon {x,y,hearts}`, `fade {id,x,y}` (sank), `levelClear {level,bonus,perfect}`, `levelUp {level,zone}`, `gameOver {score}`.

### `weather.js` — `POM.Weather({ width, height, seed })`
API unchanged: `setLevel(zone, { instant })`, `update(dt)`, `burst(kind,x,y,n)` (`'sparkle'|'spark'|'confetti'|'stars'|'drops'|'coins'`), `smoke(x,y)` (a water spray puff from the jet), `dust(x,y)`, plus `sink(x,y)` (a coin sinking: a small sand puff + 2–3 dust bits on the ground layer; `melt` is removed) and `splash(x,y)` (droplets out of the jet that fall back into the basin).
- Chapter ambience: palms = golden pollen motes drifting + occasional ripple rings near the pool edge; bazaar = incense wisps rising from the bottom edge + a few glints; dunes = blown sand streaks (`sandgrain`) in 3 depth layers moving left→right with gusts; stars = fireflies (slow wander, blink) + glints near the top. Sparse over the play area. Hard cap 260 particles.
- `particles[] = { sprite, x, y, size, rot, flipX, alpha, layer, color? }` unchanged.

### `bot.js` — unchanged contract; it also goes for the magnet item when it is reasonably close and safe, and while the magnet is on it may stay in open space (coins come to it).

### Renderer, assets, audio, UI, main (integrator)
- Custom picture slots: `hero` (Dango), `coin` (all four coins, round sticker), `ground` (floor).
- Renderer: carpet hover/bank/frames; tumble body rotated by `roll` + face; coin flip (`|cos spin|` width) + settle wobble + sink shrink; magnet item (bob, glow) and magnet aura (pulse rings around Dango, streaks on pulled coins); magnet meter in the HUD; page turn between chapters.
- Audio: coin = a plucked-string (oud/harp-like) note of the chapter's tune; magnet on = rising "zwoop" + soft hum while on; magnet off = falling tone; tumble bump = "boing"; Burble rumble = water gurgle; splash.

## 6. Test hooks
URL params: `?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`.
`window.POM.debug`: `world, weather, mode, stats, getState(), setSpeed(n), setTarget(x,y), clearTarget(), setAxis(ax,ay), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i)`.
Modes: `title` (bot attract demo) → `playing` ⇄ `paused` → `over`.
