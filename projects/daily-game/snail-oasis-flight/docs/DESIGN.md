# Nutmeg's Oasis Orbit — design spec (the contract)

Every module and every agent works against this file. Names here are exact.
Namespace: `window.NOO`. Storage prefix `noo:`. Requirement: `../REQUIREMENT.md`.
This game is forked from `projects/daily-game/pup-fairy-gust` (same genre). The code was renamed mechanically
(Ziggy→Nutmeg, gem→leaf, zones sunny/rainy/windy/snowy→dune/mesa/ring/night, ZWW→NOO). **All the art, the twist (a combo
meter instead of wind gusts), the planet levels and the audio are new.** Internal names kept from the fork:
`pup_*` (= Nutmeg the snail), `batteries` (= hearts in the UI), `vent` (= an oasis fountain whose spray lifts Nutmeg),
`hang_bell/hang_nest/hang_lantern` (= brass lantern / date bunch / water gourd), `stack_stump/shroom/stone/log`
(= sandstone block / clay pot / sandstone pillar / rolled rug), `robot_0/1.svg` (= a decorative little meerkat),
`room/wall.svg` (= the oasis mid-layer of palms and sandstone arches), `room/counter.svg` (= the sand floor),
`room/fan.svg` (= a windcatcher pinwheel that spins faster with the combo), `room/curtain.svg` (= hanging palm fronds),
`room/frost.svg` (= glowing star-crystals for the night planet).

## 1. Lessons from the reference (Flappy Bird, our `flappy/`, `pup-fairy-gust/`)
| Keep | Change |
|---|---|
| One input; the hero stays near a fixed x, the world scrolls left | No pipes: hanging lanterns/date bunches/gourds (top), sandstone/pot/pillar/rug stacks (bottom), fountains |
| Impulse sets vy; gravity arc; nose tilts with velocity | Hearts instead of instant death; safe blink after a bump |
| "Get Ready" hover with a bob until the first tap | Wide gaps on Easy and the first 3 s are empty |
| Big score, medal on game over | Leaves to collect (+1 × multiplier), obstacles passed (+1) |
| Ground hurts | The sand bounces Nutmeg up and costs a heart; the ceiling only clamps |
| — (new twist) | **Combo meter**: 4 leaves in a row = one more sprout on Nutmeg's shell = multiplier +1 (×1…×5). A missed leaf empties the pips (Normal/Hard also −1 step), a bump −1 step |
| Weather crossfade (pup-fairy-gust) | **Planet warp**: a crossfade with a starry warp streak and a planet banner |

Fantasy: **it must feel like a happy little snail floating on puffs of jetpack air through sunny desert oases on tiny planets — and her shell blooming with leaves as she strings catches together.**

## 2. Screen and coordinates
- Logical stage **960×540 px**, y down, px and seconds. The renderer fits it with *contain* and fills the letterbox by drawing the tileable layers wider.
- All entity `x` values are **screen-space x inside the 960 frame**. The world scrolls left at `world.scrollSpeed` px/s; `world.scroll` is total distance.
- `COUNTER_Y = 470` (config key `counterY`): top of the sand floor. `RAIL_Y = 40`: the palm-frond canopy rope. Ceiling clamp y = 24.
- Nutmeg's home x: `PUP_X = 260` (`pupX`). No wind drift any more.
- `SPAWN_X = 1240`; despawn x < −200.

## 3. Art style guide
- 100 % original SVG written by our generator scripts in `tools/art-characters/` and `tools/art-environment/`. Web references are for inspiration only; never trace. No known characters (no Turbo/Gary/any existing cartoon snail, no Aladdin look).
- Outline 4 px at drawn size, colour = darker shade of the fill (never pure black). Round joins and caps.
- One-step shading: flat base + one darker shadow shape + one small highlight.
- No `<text>`, fonts, `<script>`, `<image>`, heavy blur filters or external refs. Transparent backgrounds (except `levels/*/outside.svg`, opaque).
- Palette mood: a **sunny desert oasis on tiny planets** — honey and sand golds, terracotta-free warm creams, dusty rose mesas, palm greens (olive to fresh), oasis-pond blues kept to the far layer and the bottom, brass/gold lanterns, night navy with warm lamp light. Round and friendly (sleepy smiling faces allowed on lanterns, pots and fountains; nothing scary).
- **Nutmeg** is a **mint-teal snail** (#5fd3c0-ish soft body, paler belly foot, two eye stalks with big friendly dark eyes and a white glint, rosy cheeks) with a **lavender-purple swirl shell** (#9a7ce0-ish, one lighter spiral stripe) wearing a tiny **silver jetpack** (two short rounded nozzles below/behind the shell, a little puff flame shape at the nozzles in the flap frames). She must pop against every planet: **never put teal/turquoise or purple/lavender in the play band** (y 110–440) of the backgrounds (the oasis pond may be blue only below y 440 or in the far layer below the horizon and must be clearly bluer/darker than Nutmeg).
- **Leaves** are bright fresh-green to golden-green leaves with a darker midrib and a soft pale cream halo shape so they read on gold sand and on the dark night.

## 4. Asset table (`game/assets/default/`)
Sizes are drawn sizes (1 viewBox unit = 1 px). Anchors in viewBox units. **Keep every viewBox and anchor exactly**; the world's hit shapes depend on them.

### Characters (character artist, `tools/art-characters/gen.py`)
| File | viewBox | Drawn | Anchors / hit |
|---|---|---|---|
| `pup_0.svg`, `pup_1.svg`, `pup_2.svg` | 0 0 120 110 | 120×110 | Body centre (60,64) = world `pup.x,pup.y` (= the centre of the shell). Identical body and shell in all three; only the jetpack flame differs (frame 0 = small idle puff, 1 = big flame + puff cloud, 2 = medium). Faces right: eye stalks up-right of the shell (top of the stalks about y 14), foot curls under. Hit circle r = 28 around the body centre — eye stalks may stick out a little. |
| `pup_hurt.svg` | same | same | Same body; swirly dizzy eyes, eye stalks wobbly-bent; flame as frame 2. |
| `pup_sleep.svg` | same | same | Sleepy: eyes as closed arcs, stalks droopy, no flame (a tiny grey smoke curl). |
| `sprout.svg` | 0 0 40 40 | 28×28 | **New (the combo crown):** a small two-leaf sprout, stem base at (20,38). The renderer plants up to 4 on top of the shell at the shell-top anchor points (relative to the pup sprite's viewBox) (44,30), (54,24), (66,24), (76,30), each tilted outward, popping in with a squash. |
| `leaf_round.svg`, `leaf_long.svg`, `leaf_twin.svg` | 0 0 64 64 | 44×44 | Centre (32,32), hit r = 22. Round sea-grape leaf (fresh green), long slender palm leaflet (golden-green, diagonal), two olive leaves on a little sprig. Pale cream halo behind. |
| `hang_bell.svg`, `hang_nest.svg`, `hang_lantern.svg` | 0 0 120 200 | 120×200 | Attach (hook) point (60,6) at the top. Head centre (60,150), head hit r = 42 (the head art must fill roughly that circle). Rope = segment (60,6)→(60,150), r = 8. Bell → a round brass **lantern** with star-shaped cut-outs and a warm glow, sleepy smile; nest → a big **bunch of dates** on a golden stalk (round cluster, little leaf on top); lantern → a round **water gourd** in a rope net with a cork, sleepy smile. |
| `stack_stump.svg` | 0 0 150 90 | 150×90 | A **sandstone block** (layered stripes, a little carved sun). Bottom-centre (75,90) sits on what is below. Hit rect inset 8 px left/right, 6 px top: **the art must fill the rect and have a flat top** (things stack on it). |
| `stack_shroom.svg` | 0 0 110 90 | 110×90 | A squat **clay pot / jar** with a flat wooden lid and a painted zig-zag band, fills the rect. Same rule. |
| `stack_stone.svg` | 0 0 100 120 | 100×120 | A tall **sandstone pillar** with a carved spiral sun (a drawn shape, not text). Same rule. |
| `stack_log.svg` | 0 0 150 70 | 150×70 | A **rolled-up striped rug** lying on its side (spiral end visible), flat top. Same rule. |
| `vent.svg` | 0 0 140 120 | 140×120 | A small round **oasis fountain** (a stone basin with blue water and a friendly face on the bowl, spout on top). Bottom-centre (70,120) on the floor; spray rises from x = vent.x, y = COUNTER_Y − 120. Hit rect inset 12 px. |
| `battery_full.svg`, `battery_empty.svg` | 0 0 64 40 | 48×30 | HUD heart: a plump green **heart-shaped leaf** (full) / pale empty outline (empty). |
| `robot_0.svg`, `robot_1.svg` | 0 0 90 110 | 90×110 | (decorative) A tiny friendly **meerkat** standing up on the sand, waving (2 frames: arm down / up). Bottom-centre (45,110). The renderer parades them at the far back; no collisions. |
| `icon.svg` | 0 0 256 256 | — | Nutmeg's face + shell with the jetpack puff on a round sand-gold badge with a little ringed planet. Opaque badge. |

### Environment (environment artist, `tools/art-environment/gen.py`)
Layers back to front. Each is **horizontally tileable** and drawn pixel-exact.
| File | viewBox | Parallax | Notes |
|---|---|---|---|
| `levels/<zone>/outside.svg` | 0 0 960 540 | 0.08 | Opaque far view, seen through the gaps of the mid-layer. **dune**: Honey Dune Planet — bright blue morning sky, a pale big planet low in the sky, rolling golden dunes, a blue oasis pond far away on the horizon, distant palms. **mesa**: Rosy Rock Planet — warm apricot-cream sky, two small moons, dusty rose flat-topped mesas, sand. **ring**: Ringed Sand Planet — a creamy butter-yellow sky with a giant ringed planet (peach/blue rings) filling a third of the sky, low dunes. **night**: Twin-Moon Planet — deep navy sky, stars, two moons (one big cream, one small silver), dark blue dunes, little domed huts with warm glowing windows. Each must tile horizontally (the left and right edges match). |
| `room/wall.svg` | 0 0 1200 540 | 0.35 | Shared by all zones: the oasis mid-layer. Big **sandstone arches and palm trunks** with **two big transparent openings** per tile at x 300–600 and 900–1200, and **two round windows** in the sandstone (dark round holes, the renderer draws the spinning windcatcher pinwheel) centred at **(150, 300) and (750, 300), radius 54**. Above each window a small round **glass lamp** at (150, 228) / (750, 228), r 10, drawn OFF (pale grey glass) — the renderer lights it. A long palm-frond canopy rope runs the full width at y 34–46 (the rail), with frond tips hanging a little. Keep y 110–440 calm apart from the arches and windows; colours mid-value sand/tan/olive, never teal or purple. |
| `room/counter.svg` | 0 0 600 70 | 1.0 | Drawn at y 470–540: the sand floor — a soft sand top edge with a 10 px lip, ripples, pebbles, little shells, tufts of grass and tiny cacti below. Tileable. |
| `room/fan.svg` | 0 0 120 120 | wall | A windcatcher pinwheel (5 rounded sail-cloth blades in cream/saffron/pale-green + a brass hub), centre (60,60); the renderer rotates it inside each window, drawn at 108×108. |
| `room/curtain.svg` | 0 0 120 300 | wall | Hanging palm fronds with a few dates at each opening edge; the renderer sways it around top-centre (60,0). Transparent elsewhere. |
| `room/frost.svg` | 0 0 300 220 | wall | Glowing pale-gold star-crystals and a few sparkles for the night planet, drawn on opening corners. |

Zone keys: `0 dune`, `1 mesa`, `2 ring`, `3 night`. `levels/palette.json` = `{ "dune": {"tint","tintAlpha","sky","music","banner","title"}, … }` where `title` is the level name ("Honey Dune Planet", "Rosy Rock Planet", "Ringed Sand Planet", "Twin-Moon Planet").

### Particles (environment artist), `particles/`
`dust.svg` (0 0 16 16 golden sand-sparkle dot), `raindrop.svg` (0 0 10 30 **water droplet** for fountain spray), `snowflake.svg` (0 0 24 24 **twinkle star** for night), `steam.svg` (0 0 64 64 soft **spray/jet puff**, pale white-blue, used by fountains and the jetpack), `wind.svg` (0 0 120 16 curved **warp/speed streak**, pale), `sparkle.svg` (0 0 32 32 sparkle), `bit.svg` (0 0 16 16 tiny leaf crumb), `outside_leaf.svg` (0 0 20 20 small blown palm leaf), `seed.svg` (0 0 24 24 a floating **sand-glow mote / tiny shooting star**).

## 5. Module contracts

### `rng.js` — `NOO.RNG(seed)` → `{ next(), range(a,b), int(a,b), pick(arr), chance(p) }` (mulberry32).

### `world.js` — `NOO.CONFIG`, `NOO.DIFFICULTY`, `NOO.GEOM`, `NOO.World` (headless, deterministic, no DOM)
```
const w = new NOO.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0, config: {} });
w.reset(); w.flap(); w.update(dt); w.drainEvents(); w.getState(); w.gotoLevel(i);
w.hangHead(o) → {x,y}; w.hitShapes() → [{kind:'circle'|'rect'|'seg', …}]
```
- Fixed sub-step 1/120 s, accumulator, `w.alpha` for interpolation; everything stores `prevX/prevY` (`prevRot`, `prevAng`).
- `phase`: `'ready'` → `'playing'` → `'down'` → `'over'` (as in the fork).
- State fields (as in the fork): `t, scroll, scrollSpeed, level, zone, loop, levelT, levelLen, dayT, darkness, lamp`, `pup = { x, y, vy, prevX, prevY, rot, prevRot, prop, squash, hurtT, state }`, `batteries, maxBatteries, score, leafCount, passed, levelBumps`, `obstacles[]`, `leaves[]` (`sprite: 'round'|'long'|'twin'`), `stats = { flaps, leaves, bumps, passed, steam, cleanLevels, bestRun, missed, maxMult, sprouts }`.
- **Wind gusts are removed** (the fork's twist). `w.wind` may stay as a constant calm object `{phase:'calm',dir:'',k:0,gx:0,gy:0,fan:…}` so old render code does not break, but no gust events are emitted and nothing is pushed. `wind.fan` (windcatcher spin, cycles/s) now = `CONFIG.fanIdle + CONFIG.fanPerMult·(mult−1)`, eased.
- **Combo meter (the twist):** `combo = { pips (0..3), mult (1..multMax=5), pipsPerStep (4), flash (s since last change, for the renderer), lastDir: ''|'up'|'down' }`.
  - Catching a leaf: score += `mult` (golden: there is none), then `pips++`; when `pips` reaches `pipsPerStep` and `mult < multMax`: `mult++`, `pips = 0`, event `multUp {mult}`. At `multMax` the pips stay full (`pips = pipsPerStep`) and each extra leaf pops a sparkle (`combo {pips, mult}` still fires).
  - Every leaf catch also emits `combo {pips, mult}`.
  - **A leaf missed** = a leaf that scrolls past `pupX − pupR − leafR` without being caught (only leaves within the flyable band count; every leaf in the game is reachable). On a miss: `pips = 0`; on Normal/Hard also `mult = max(1, mult − 1)`; event `comboMiss {mult, x, y}` (+ `multDown {mult, why:'miss'}` when the step dropped). Easy: `missDropsStep: false`.
  - **Bump:** `mult = max(1, mult − 1)`, `pips = 0`, event `multDown {mult, why:'bump'}` (only if it was > 1, otherwise only pips reset).
  - Level change keeps the combo. `stats.maxMult` = best multiplier reached, `stats.missed` = leaves missed.
  - Leaf scoring in events: `leaf {x, y, sprite, score, mult}` (score = points just added).
- **Leaf motion:** leaves are fluttering, not floating gems: each leaf has a pendulum flutter `rot = A·sin(φ)` (A 0.35–0.6 rad, 0.7–1.1 Hz), a lateral sway in phase with the swing (±6–10 px, world-relative, the leaf "rocks" side to side), and a slow falling-leaf drift: vy sinks at `leafFall` (≈ 14 px/s) with a lift that grows with the swing speed so the path is a gentle zig-zag; leaves are clamped to `leafYMin..leafYMax` and never fall into obstacles (placement already keeps clearance; the drift over the ≈ 6 s a leaf is on screen must stay under `leafClear`). Group leaves share a phase offset so a line ripples like a wave.
- **Planets:** zone 0 dune, 1 mesa (fountains from here), 2 ring, 3 night (darkness + antenna lamp, as the fork's night). Gravity stays the same on every planet (not this game's twist).
- Events: `start, flap, leaf {x,y,sprite,score,mult}, combo {pips,mult}, multUp {mult}, multDown {mult,why}, comboMiss {mult,x,y}, pass, bump {x,y,what}, counter, battery {n}, lowBattery, steam {x}, levelUp {level, zone, clean}, down, gameOver {score}`.

### `weather.js` — `NOO.Weather({ width, height, seed })` (planet ambience)
- `setLevel(zone, { instant })`, `update(dt, scrollSpeed)`, `steam(x, y)` (spray puff), `burst(kind, x, y, n)`, `warp(on)` (warp streaks during the level change).
- `particles[]` = `{ sprite, x, y, size, rot, flipX, alpha, layer }`, layers `'outside' | 'room' | 'front'`.
- dune: golden sand sparkles drifting in sunbeams (room) + a few small palm leaves tumbling far away (outside). mesa: soft sand-dust motes drifting with a lazy breeze (outside) + glints. ring: slow floating sand-glow motes (`seed`) and tiny shooting stars far away. night: twinkle stars in 3 depth layers (outside, twinkling alpha) and fireflies-like sand-glow motes (room). `warp(true)` streams `wind` streaks right→left fast for ~1.2 s. Hard cap 260.
- `gust(dir)`/`calm()` can stay as no-ops.

### `bot.js` — `NOO.Bot(world, { skill, seed })` → `step(dt)`; no wind compensation needed; it should prefer leaf lines (keeps combos). Skill 1 survives 10 min on Normal; title demo skill 0.85.

### Renderer, assets, audio, UI, main (integrator)
- render order: outside → outside particles → wall (arches) → windcatcher pinwheels (spin = `wind.fan`; the glass lamps light up warm gold when `mult ≥ 2`, brighter with mult, and flash on `multUp`) → hanging fronds → night crystals → meerkat parade → room particles → rail → hangers → stacks/fountains/spray → leaves → Nutmeg (+ sprouts on her shell = `mult − 1`) → sand floor → darkness + lamp → tint → front particles → juice → HUD (score, hearts, **combo meter**: 4 leaf pips + a big "×N" badge, top-centre) → planet banner (crossfade + warp).
- `multUp`: a sprout pops onto the shell with a squash, a ring of sparkles, a rising chime, "×N!" popup above Nutmeg. `multDown`/`comboMiss`: the top sprout droops and falls off in a tumbling arc (a little leaf), a soft "aww" tone, HUD pips shake.

## 6. Test hooks
URL params: `?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`.
`window.NOO.debug`: `world, weather, mode, stats, getState(), setSpeed(n), flap(), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i)`.
Modes: `title` → `ready` → `playing` ⇄ `paused` → `over`.
