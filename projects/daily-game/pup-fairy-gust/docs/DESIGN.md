# Ziggy's Windy Wood — design spec (the contract)

Every module and every agent works against this file. Names here are exact.
Namespace: `window.ZWW`. Storage prefix `zww:`. Requirement: `../REQUIREMENT.md`.
This game is forked from `projects/daily-game/fox-factory-flight` (same genre, same wind-gust twist); the code was renamed
mechanically (Rusty→Ziggy, fox→pup, acorn→gem, zones hall/paint/garden/dock→sunny/rainy/windy/snowy,
claw/magnet/bucket→bell/nest/lantern, crate/gear/can/box→stump/shroom/stone/log). **All the art, the weather, the wind feel,
the level transition and the audio are new.** Internal names kept from the fork: `vent` (= a puffball mushroom that blows air
up), `robot_0/1.svg` (= a decorative little forest fairy), `room/wall.svg` (= the forest mid-layer), `room/counter.svg`
(= the mossy forest floor), `room/fan.svg` (= a pinwheel flower), `room/curtain.svg` (= a hanging flower vine).

## 1. Lessons from the reference (Flappy Bird, our `flappy/`, `pup-kitchen-flight/`, `fox-factory-flight/`)
| Keep | Change |
|---|---|
| One input; the hero stays near a fixed x, the world scrolls left | No pipes: hanging bluebells/nests/lanterns (top), stump/toadstool/stone/log stacks (bottom), puffball mushrooms |
| Impulse sets vy; gravity arc; nose tilts with velocity | Batteries instead of instant death; safe blink after a bump |
| "Get Ready" hover with a bob until the first tap | Wide gaps on Easy and the first 3 s are empty |
| Big score, medal on game over | Gems to collect (+1), obstacles passed (+1) |
| Ground hurts | The mossy floor bounces Ziggy up and costs a battery; the ceiling only clamps |
| Wind gusts that change direction, announced 1.5 s ahead | Announced by pinwheel flowers spinning up and glow-caps blinking + the HUD arrow sign; **gems ride the wind** (they drift visibly with every gust); the **Windy Ridge** level is the windiest |
| Storybook page turn (fox-factory-flight) | **Weather crossfade** with a weather banner (sun / rain cloud / wind swirl / snowflake) |

Fantasy: **it must feel like a happy little robot pup riding the breezes of a magical, friendly forest.**

## 2. Screen and coordinates
- Logical stage **960×540 px**, y down, px and seconds. The renderer fits it with *contain* and fills the letterbox by drawing the tileable layers wider.
- All entity `x` values are **screen-space x inside the 960 frame**. The world scrolls left at `world.scrollSpeed` px/s; `world.scroll` is total distance.
- `COUNTER_Y = 470` (config key `counterY`): top of the mossy forest floor. `RAIL_Y = 40`: the big overhead branch. Ceiling clamp y = 24.
- Ziggy's home x: `PUP_X = 260` (`pupX`). Wind may push her ±`windDriftMax` px around it (spring back).
- `SPAWN_X = 1240`; despawn x < −200.

## 3. Art style guide
- 100 % original SVG written by our generator scripts in `tools/art-characters/` and `tools/art-environment/`. Web references are for inspiration only; never trace. No known characters (no Disney/Ghibli fairies etc.).
- Outline 4 px at drawn size, colour = darker shade of the fill (never pure black). Round joins and caps.
- One-step shading: flat base + one darker shadow shape + one small highlight.
- No `<text>`, fonts, `<script>`, `<image>`, heavy blur filters or external refs. Transparent backgrounds (except `levels/*/outside.svg`, opaque).
- Palette mood: a **fairy forest** — moss and fern greens (mid-value, slightly blue-green), soft lavender and periwinkle shadows, cream mushrooms with soft berry-pink or plum caps, warm bark browns, pale gold glow. Everything is round and friendly (sleepy smiling faces allowed on bluebells, puffballs and lanterns; no teeth, no red eyes, nothing creepy).
- **Ziggy** is a **rose-copper / coral robot pup** (#e8775a-ish body, cream belly panel and muzzle, teal LED eyes with a white glint, floppy soft ear flaps, a little stubby tail) with a **golden maple-seed (samara) twin-blade propeller** on a small backpack. She must pop against every level: the forest is green/lavender/blue and mid-value; **never put coral, orange or red-orange in the play band** (y 110–440) of the backgrounds.
- **Gems** are jewel-bright faceted fairy gems with a soft pale halo shape so they read on dark backgrounds and against green.

## 4. Asset table (`game/assets/default/`)
Sizes are drawn sizes (1 viewBox unit = 1 px). Anchors in viewBox units. **Keep every viewBox and anchor exactly**; the world's hit shapes depend on them.

### Characters (character artist, `tools/art-characters/gen.py`)
| File | viewBox | Drawn | Anchors / hit |
|---|---|---|---|
| `pup_0.svg`, `pup_1.svg`, `pup_2.svg` | 0 0 120 110 | 120×110 | Body centre (60,64) = world `pup.x,pup.y`. Identical body in all three; only the propeller differs (3 spin frames: blades wide, ¾, edge-on blur). Propeller hub at (60,14) on a short mast from the backpack. Hit circle r = 28 around the body centre — ears/tail may stick out a little. Faces right. |
| `pup_hurt.svg` | same | same | Same body; swirly dizzy eyes (LED swirls); propeller as frame 1. |
| `pup_sleep.svg` | same | same | Powered down: eye LEDs as closed arcs, ears droopy, propeller still. |
| `gem_round.svg`, `gem_long.svg`, `gem_twin.svg` | 0 0 64 64 | 44×44 | Centre (32,32), hit r = 22. Round brilliant-cut pink gem; long blue crystal shard (slightly tilted); two little green gems on a sprig with a leaf. |
| `hang_bell.svg`, `hang_nest.svg`, `hang_lantern.svg` | 0 0 120 200 | 120×200 | Attach (hook) point (60,6) at the top. Head centre (60,150), head hit r = 42 (the head art must fill roughly that circle). Stem/vine = segment (60,6)→(60,150), r = 8. Bell: a giant periwinkle bluebell flower hanging on a curved green stem, sleepy smile; nest: a round woven twig basket-nest on vines with a sleeping baby bird peeking; lantern: a glass firefly jar lantern with a leaf lid and soft yellow glow, little fireflies inside. |
| `stack_stump.svg` | 0 0 150 90 | 150×90 | Tree stump (rings on the flat top, a little moss). Bottom-centre (75,90) sits on what is below. Hit rect inset 8 px left/right, 6 px top: **the art must fill the rect and have a flat top** (things stack on it). |
| `stack_shroom.svg` | 0 0 110 90 | 110×90 | A squat toadstool block: wide flat-topped plum/berry cap with cream spots over a thick cream stem — fills the rect. Same rule. |
| `stack_stone.svg` | 0 0 100 120 | 100×120 | A tall mossy standing stone with a carved spiral rune (a drawn shape, not text). Same rule. |
| `stack_log.svg` | 0 0 150 70 | 150×70 | A flat mossy log lying on its side (ring end visible). Same rule. |
| `vent.svg` | 0 0 140 120 | 140×120 | A puffball mushroom (round cream-lilac puff with a soft opening on top, little friendly face) on a mossy base. Bottom-centre (70,120) on the floor; air rises from x = vent.x, y = COUNTER_Y − 120. Hit rect inset 12 px. |
| `battery_full.svg`, `battery_empty.svg` | 0 0 64 40 | 48×30 | HUD icon: a battery whose charge is a glowing green leaf-shaped bar (full) / empty glass (empty). |
| `robot_0.svg`, `robot_1.svg` | 0 0 90 110 | 90×110 | (decorative) A tiny friendly forest fairy with a flower-petal hat and dragonfly wings, standing on the moss, waving (2 frames: arm down / up). Bottom-centre (45,110). The renderer parades them at the far back; no collisions. |
| `icon.svg` | 0 0 256 256 | — | Ziggy's head with the maple-seed propeller on a round moss-green badge with a leaf rim. Opaque badge. |

### Environment (environment artist, `tools/art-environment/gen.py`)
Layers back to front. Each is **horizontally tileable** and drawn pixel-exact.
| File | viewBox | Parallax | Notes |
|---|---|---|---|
| `levels/<zone>/outside.svg` | 0 0 960 540 | 0.08 | Opaque far view, seen through the gaps between the big trees. sunny: morning meadow, soft sunrise, distant round trees and tiny toadstool cottages; rainy: grey-blue soft rain sky with a rainbow, misty hills and fern silhouettes; windy: blustery bright afternoon, clouds streaming, bent windswept trees and a dandelion field; snowy: night, big moon, stars, snowy hills, fairy houses with warm glowing windows. |
| `room/wall.svg` | 0 0 1200 540 | 0.35 | Shared by all zones: the forest mid-layer. Big friendly tree trunks (bark, moss, little door/knot details) with **two big transparent openings** per tile (gaps between trunks under arching branches) at x 300–600 and 900–1200, and **two round pinwheel-flower hollows** (dark round knotholes in the trunks, the renderer draws the spinning petals) centred at **(150, 300) and (750, 300), radius 54**. Above each hollow a small round **glow-cap mushroom lamp** at (150, 228) / (750, 228), r 10, drawn OFF (pale grey-lilac glass) — the renderer lights it. A long horizontal mossy branch runs the full width at y 34–46 (the rail). Keep y 110–440 calm apart from the trunks and hollows; trunk colours mid-value brown-grey/green, never orange. |
| `room/counter.svg` | 0 0 600 70 | 1.0 | Drawn at y 470–540: the forest floor — a soft moss top edge with a 10 px lip, roots, pebbles, clover and tiny flowers below. Tileable. |
| `room/fan.svg` | 0 0 120 120 | wall | Pinwheel flower petals only (5 soft rounded petals in pastel lilac/cream + a yellow centre hub), centre (60,60); the renderer rotates it inside each hollow, drawn at 108×108. |
| `room/curtain.svg` | 0 0 120 300 | wall | A hanging vine with little leaves and flowers at each opening edge; the renderer sways it around top-centre (60,0) with the wind. Transparent elsewhere. |
| `room/frost.svg` | 0 0 300 220 | wall | Frost and little icicles / snow caps for the snowy zone, drawn on opening corners. |

Zone keys: `0 sunny`, `1 rainy`, `2 windy`, `3 snowy`. `levels/palette.json` = `{ "sunny": {"tint","tintAlpha","sky","music","banner","title"}, … }` where `title` is the level name ("Sunny Glade", "Rainy Hollow", "Windy Ridge", "Snowy Moonwood").

### Particles (environment artist), `particles/`
`dust.svg` (0 0 16 16 golden-green pollen glow dot), `raindrop.svg` (0 0 10 30 streak), `snowflake.svg` (0 0 24 24), `steam.svg` (0 0 64 64 soft **air puff**, pale lilac-white, used by puffballs), `wind.svg` (0 0 120 16 curved streak), `sparkle.svg` (0 0 32 32 fairy sparkle), `bit.svg` (0 0 16 16 gem shard crumb), `outside_gem.svg` (0 0 20 20 blown **leaf**, green-gold), `seed.svg` (0 0 24 24 **new**: a dandelion seed — thin stalk with a white fluffy parachute).

## 5. Module contracts

### `rng.js` — `ZWW.RNG(seed)` → `{ next(), range(a,b), int(a,b), pick(arr), chance(p) }` (mulberry32).

### `world.js` — `ZWW.CONFIG`, `ZWW.DIFFICULTY`, `ZWW.GEOM`, `ZWW.World` (headless, deterministic, no DOM)
```
const w = new ZWW.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0, config: {} });
w.reset(); w.flap(); w.update(dt); w.drainEvents(); w.getState(); w.gotoLevel(i);
w.hangHead(o) → {x,y}; w.hitShapes() → [{kind:'circle'|'rect'|'seg', …}]
```
- Fixed sub-step 1/120 s, accumulator, `w.alpha` for interpolation; everything stores `prevX/prevY` (`prevRot`, `prevAng`).
- `phase`: `'ready'` → `'playing'` → `'down'` → `'over'` (as in the fork).
- State fields (as in the fork, renamed): `t, scroll, scrollSpeed, level, zone, loop, levelT, levelLen, dayT, darkness, lamp`, `pup = { x, y, vy, prevX, prevY, rot, prevRot, prop, squash, hurtT, state }`, `batteries, maxBatteries, score, gemCount, passed, levelBumps`, `obstacles[]`, `gems[]` (`sprite: 'round'|'long'|'twin'`), `stats = { flaps, gems, bumps, passed, steam, cleanLevels, bestRun, gusts }`.
- **Wind (the twist), every zone:**
  `wind = { phase:'calm'|'warn'|'gust', dir:''|'up'|'down'|'back'|'fwd', k (0..1 eased strength), gx, gy, warnT, gustT, nextT, fan (signed fan spin rate, cycles/s) }`.
  - Gusts alternate with calm; each gust picks a direction **different from the previous one** from the zone's allowed set: sunny `up, down`; rainy adds `back, fwd`; windy and snowy all four.
  - `gustWarn {dir}` fires `CONFIG.gustWarn` (1.5 s) before the push; during the warning `fan` spins up toward the new direction. Then `gust {dir}`, then `gustEnd {}`.
  - `up/down`: vertical accel `gy = ∓gustAccel·k` on Ziggy (`gemWind` fraction on gems). `back` (headwind): scroll speed × (1 − `gustScroll`·k) and Ziggy drifts left toward pupX − windDriftMax; `fwd` (tailwind): scroll × (1 + `gustScroll`·k), Ziggy drifts right. `gx` = signed horizontal accel used for drift, gems and hanger swing.
  - Strength, frequency and duration per zone come from the `gustZone` table in CONFIG: sunny rare and gentle, rainy moderate, **windy the strongest and most frequent**, snowy a little calmer than windy. Easy is gentler. No gust starts that would still be blowing at level end; no gusts in the first `firstGust` s of a level.
  - The bot reads `w.wind` and compensates.
- Events: `start, flap, gem {x,y,sprite,score}, pass, bump {x,y,what}, counter, battery {n}, lowBattery, steam {x}, gustWarn {dir}, gust {dir}, gustEnd, levelUp {level, zone, clean}, down, gameOver {score}`.

### `weather.js` — `ZWW.Weather({ width, height, seed })`
- `setLevel(zone, { instant })`, `update(dt, scrollSpeed)`, `gust(dir)` / `calm()`, `steam(x, y)` (air puff), `burst(kind, x, y, n)`.
- `particles[]` = `{ sprite, x, y, size, rot, flipX, alpha, layer }`, layers `'outside' | 'room' | 'front'`.
- sunny: dust motes in sunbeams (room). rainy: drizzle streaks (outside). windy: blown oak leaves (outside). snowy: snow in 3 depth layers (outside). **Any zone during a gust:** wind streaks (room) moving in the gust direction (up/down/left/right), leaves/snow outside also lean with it. Hard cap 260.

### `bot.js` — `ZWW.Bot(world, { skill, seed })` → `step(dt)`; compensates for wind. Skill 1 survives 10 min on Normal; title demo skill 0.85.

### Renderer, assets, audio, UI, main (integrator)
- render order: outside → outside particles → wall (forest) → pinwheel petals (spin rate = `wind.fan`, lamps blink amber during `warn`, glow during `gust`) → hanging vines → frost → back fairies parade → room particles → rail → hangers → stacks/vents/air → gems → Ziggy → mossy floor → darkness + headlamp → tint → front particles → juice → wind sign (big arrow in a rounded sign, top-centre, during warn/gust) → HUD → weather banner (crossfade between weathers).
- **Weather change** on `levelUp`: a soft crossfade (~1.2 s, offscreen canvas) to the next weather, and a banner with a weather icon and the level name ("Rainy Hollow").

## 6. Test hooks
URL params: `?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`.
`window.ZWW.debug`: `world, weather, mode, stats, getState(), setSpeed(n), flap(), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i)`.
Modes: `title` → `ready` → `playing` ⇄ `paused` → `over`.
