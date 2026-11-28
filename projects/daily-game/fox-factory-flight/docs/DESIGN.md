# Rusty's Acorn Works — design spec (the contract)

Every module and every agent works against this file. Names here are exact.
Namespace: `window.RAW`. Storage prefix `raw:`. Requirement: `../REQUIREMENT.md`.
This game is forked from `projects/daily-game/pup-kitchen-flight` (same genre); the code was renamed
mechanically (Biscuit→Rusty, pup→fox, leaf→acorn, kettle→vent, zones sunny/rainy/windy/snowy→hall/paint/garden/dock)
and the art, wind and chapters are new.

## 1. Lessons from the reference (Flappy Bird, our `flappy/` and `pup-kitchen-flight/`)
| Keep | Change |
|---|---|
| One input; the hero stays near a fixed x, the world scrolls left | No pipes: hanging claws/magnets/buckets (top), crate stacks (bottom), air vents |
| Impulse sets vy; gravity arc; nose tilts with velocity | Batteries instead of instant death; safe blink after a bump |
| "Get Ready" hover with a bob until the first tap | Wide gaps on Easy and the first 3 s are empty |
| Big score, medal on game over | Acorns to collect (+1), obstacles passed (+1) |
| Ground hurts | The conveyor floor bounces Rusty up and costs a battery; the ceiling only clamps |
| (new) | **Wind gusts that change direction in every chapter**, always announced by blinking fan lights + an arrow sign 1.5 s ahead |

Fantasy: **it must feel like a happy little fox riding the breezes of a giant, friendly toy factory.**

## 2. Screen and coordinates
- Logical stage **960×540 px**, y down, px and seconds. The renderer fits it with *contain* and fills the letterbox by drawing the tileable layers wider.
- All entity `x` values are **screen-space x inside the 960 frame**. The world scrolls left at `world.scrollSpeed` px/s; `world.scroll` is total distance.
- `COUNTER_Y = 470` (config key `counterY`): top of the conveyor floor. `RAIL_Y = 40`: the overhead crane rail. Ceiling clamp y = 24.
- Rusty's home x: `FOX_X = 260` (`foxX`). Wind may push her ±`windDriftMax` px around it (spring back).
- `SPAWN_X = 1240`; despawn x < −200.

## 3. Art style guide
- 100 % original SVG written by our generator scripts in `tools/art-characters/` and `tools/art-environment/`. Web references are for inspiration only; never trace.
- Outline 4 px at drawn size, colour = darker shade of the fill (never pure black). Round joins and caps.
- One-step shading: flat base + one darker shadow shape + one small highlight.
- No `<text>`, fonts, `<script>`, `<image>`, heavy blur filters or external refs. Transparent backgrounds (except `levels/*/outside.svg`, opaque).
- Palette mood: a **toy factory** — cream, mint/teal machinery, sunny yellow safety stripes, soft sky blue, brass. Robots are round and friendly (big eyes, no teeth, no red eyes).
- **Rusty** is **orange fox + cream belly/tail tip + a brass-and-teal propeller backpack with red blades**; she must pop against every chapter (machinery is teal/grey/yellow, mid-value; never orange).
- **Acorns** are warm brown nuts with a darker textured cap, plus a soft pale halo shape so they read on dark backgrounds.

## 4. Asset table (`game/assets/default/`)
Sizes are drawn sizes (1 viewBox unit = 1 px). Anchors in viewBox units. **Keep every viewBox and anchor exactly**; the world's hit shapes depend on them.

### Characters (character artist, `tools/art-characters/gen.py`)
| File | viewBox | Drawn | Anchors / hit |
|---|---|---|---|
| `fox_0.svg`, `fox_1.svg`, `fox_2.svg` | 0 0 120 110 | 120×110 | Body centre (60,64) = world `fox.x,fox.y`. Identical body in all three; only the propeller differs (3 spin frames: blades wide, ¾, edge-on blur). Propeller hub at (60,14) on a short mast from the backpack. Hit circle r = 28 around the body centre — the fluffy tail may stick out behind (left) beyond it. Faces right. |
| `fox_hurt.svg` | same | same | Same body; swirly dizzy eyes; propeller as frame 1. |
| `fox_sleep.svg` | same | same | Powered down: eyes closed, ears droopy, tail curled, propeller still. |
| `acorn_round.svg`, `acorn_long.svg`, `acorn_twin.svg` | 0 0 64 64 | 44×44 | Centre (32,32), hit r = 22. Round fat acorn; slim long oak acorn; two little acorns on one twig with a leaf. |
| `hang_claw.svg`, `hang_magnet.svg`, `hang_bucket.svg` | 0 0 120 200 | 120×200 | Attach (hook) point (60,6) at the top. Head centre (60,150), head hit r = 42. Handle/arm = segment (60,6)→(60,150), r = 8. Claw: a friendly robot crane claw with two little eyes on its housing; magnet: a big red-and-silver horseshoe magnet; bucket: a teal hopper bucket full of acorns. |
| `stack_crate.svg` | 0 0 150 90 | 150×90 | Wooden crate. Bottom-centre (75,90) sits on what is below. Hit rect inset 8 px left/right, 6 px top. |
| `stack_gear.svg` | 0 0 110 90 | 110×90 | A gearbox block with a big gear face. Same rule. |
| `stack_can.svg` | 0 0 100 120 | 100×120 | A tall paint/oil can with a yellow label stripe (no text). Same rule. |
| `stack_box.svg` | 0 0 150 70 | 150×70 | A flat cardboard parcel with tape. Same rule. |
| `vent.svg` | 0 0 140 120 | 140×120 | A floor air blower (grille on top, little friendly robot face on the front). Bottom-centre (70,120) on the floor; air rises from x = vent.x, y = COUNTER_Y − 120. Hit rect inset 12 px. |
| `battery_full.svg`, `battery_empty.svg` | 0 0 64 40 | 48×30 | HUD icon. |
| `robot_0.svg`, `robot_1.svg` | 0 0 90 110 | 90×110 | (new, decorative) A friendly little sorting robot on wheels waving (2 frames: arm down / up). Bottom-centre (45,110). The renderer parades them on the conveyor at the far back; no collisions. |
| `icon.svg` | 0 0 256 256 | — | Rusty's head with the propeller on a round mint-teal badge with a gear rim. |

### Environment (environment artist, `tools/art-environment/gen.py`)
Layers back to front. Each is **horizontally tileable** and drawn pixel-exact.
| File | viewBox | Parallax | Notes |
|---|---|---|---|
| `levels/<zone>/outside.svg` | 0 0 960 540 | 0.08 | Opaque. Seen through the factory's big windows. hall: morning oak forest and hills with a sunrise; paint: noon, a soft drizzle sky with a rainbow over a meadow and paint-coloured silos; garden: sunset, a garden of gear-shaped trees and spinning windmills; dock: night, moon, stars, snowy hills and a sleepy train yard (friendly). |
| `room/wall.svg` | 0 0 1200 540 | 0.35 | Shared by all zones. Factory wall (pale mint-cream panels, rivets, pipes, gauges) with **two big transparent window openings** per tile and **two round fan housings** (empty dark circles, the renderer draws the spinning blades) centred at **(150, 300) and (750, 300), radius 54** — between the windows. Above each housing a small round warning lamp at (150, 228) / (750, 228), r 10, drawn OFF (grey glass) — the renderer lights it. The crane rail (steel I-beam with yellow-black stripes) runs the full width at y 34–46. Keep y 110–440 calm apart from window frames and the fans. |
| `room/counter.svg` | 0 0 600 70 | 1.0 | Drawn at y 470–540: a conveyor belt floor: a dark rubber belt top with a 10 px lip, rollers and a yellow safety stripe below. Tileable. |
| `room/fan.svg` | 0 0 120 120 | wall | Fan blades only (4–5 soft rounded blades + hub), centre (60,60); the renderer rotates it inside each housing, drawn at 108×108. |
| `room/curtain.svg` | 0 0 120 300 | wall | (kept file name) A hanging **pennant string / streamer** at each window edge; the renderer sways it around top-centre (60,0) with the wind. Colourful bunting, transparent elsewhere. |
| `room/frost.svg` | 0 0 300 220 | wall | Frosted corner pattern for the dock zone, drawn on window corners. |

Zone keys: `0 hall`, `1 paint`, `2 garden`, `3 dock`. `levels/palette.json` = `{ "hall": {"tint","tintAlpha","sky","music","banner","title"}, … }` where `title` is the chapter name ("The Sorting Hall", "The Paint Shop", "The Gear Garden", "The Moonlit Dock").

### Particles (environment artist), `particles/`
`dust.svg` (0 0 16 16 glow dot), `raindrop.svg` (0 0 10 30 streak, paint-zone drizzle on the skylight view), `snowflake.svg` (0 0 24 24), `steam.svg` (0 0 64 64 soft **air puff**, pale blue-white, used by vents), `wind.svg` (0 0 120 16 curved streak), `sparkle.svg` (0 0 32 32), `bit.svg` (0 0 16 16 acorn-cap crumb), `outside_acorn.svg` (0 0 20 20 blown **oak leaf**, autumn orange).

## 5. Module contracts

### `rng.js` — `RAW.RNG(seed)` → `{ next(), range(a,b), int(a,b), pick(arr), chance(p) }` (mulberry32).

### `world.js` — `RAW.CONFIG`, `RAW.DIFFICULTY`, `RAW.GEOM`, `RAW.World` (headless, deterministic, no DOM)
```
const w = new RAW.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0, config: {} });
w.reset(); w.flap(); w.update(dt); w.drainEvents(); w.getState(); w.gotoLevel(i);
w.hangHead(o) → {x,y}; w.hitShapes() → [{kind:'circle'|'rect'|'seg', …}]
```
- Fixed sub-step 1/120 s, accumulator, `w.alpha` for interpolation; everything stores `prevX/prevY` (`prevRot`, `prevAng`).
- `phase`: `'ready'` → `'playing'` → `'down'` → `'over'` (as in the fork).
- State fields (as in the fork, renamed): `t, scroll, scrollSpeed, level, zone, loop, levelT, levelLen, dayT, darkness, lamp`, `fox = { x, y, vy, prevX, prevY, rot, prevRot, prop, squash, hurtT, state }`, `batteries, maxBatteries, score, acornCount, passed, levelBumps`, `obstacles[]`, `acorns[]` (`sprite: 'round'|'long'|'twin'`), `stats = { flaps, acorns, bumps, passed, steam, cleanLevels, bestRun, gusts }`.
- **Wind (the twist), every zone:**
  `wind = { phase:'calm'|'warn'|'gust', dir:''|'up'|'down'|'back'|'fwd', k (0..1 eased strength), gx, gy, warnT, gustT, nextT, fan (signed fan spin rate, cycles/s) }`.
  - Gusts alternate with calm; each gust picks a direction **different from the previous one** from the zone's allowed set: hall `up, down`; paint adds `back, fwd`; garden and dock all four.
  - `gustWarn {dir}` fires `CONFIG.gustWarn` (1.5 s) before the push; during the warning `fan` spins up toward the new direction. Then `gust {dir}`, then `gustEnd {}`.
  - `up/down`: vertical accel `gy = ∓gustAccel·k` on Rusty (`acornWind` fraction on acorns). `back` (headwind): scroll speed × (1 − `gustScroll`·k) and Rusty drifts left toward foxX − windDriftMax; `fwd` (tailwind): scroll × (1 + `gustScroll`·k), Rusty drifts right. `gx` = signed horizontal accel used for drift, acorns and hanger swing.
  - Strength, frequency and duration grow per zone (`gustZone` table in CONFIG); Easy is gentler. No gust starts that would still be blowing at chapter end; no gusts in the first `firstGust` s of a chapter.
  - The bot reads `w.wind` and compensates.
- Events: `start, flap, acorn {x,y,sprite,score}, pass, bump {x,y,what}, counter, battery {n}, lowBattery, steam {x}, gustWarn {dir}, gust {dir}, gustEnd, levelUp {level, zone, clean}, down, gameOver {score}`.

### `weather.js` — `RAW.Weather({ width, height, seed })`
- `setLevel(zone, { instant })`, `update(dt, scrollSpeed)`, `gust(dir)` / `calm()`, `steam(x, y)` (air puff), `burst(kind, x, y, n)`.
- `particles[]` = `{ sprite, x, y, size, rot, flipX, alpha, layer }`, layers `'outside' | 'room' | 'front'`.
- hall: dust motes in sunbeams (room). paint: drizzle streaks (outside). garden: blown oak leaves (outside). dock: snow in 3 depth layers (outside). **Any zone during a gust:** wind streaks (room) moving in the gust direction (up/down/left/right), leaves/snow outside also lean with it. Hard cap 260.

### `bot.js` — `RAW.Bot(world, { skill, seed })` → `step(dt)`; compensates for wind. Skill 1 survives 10 min on Normal; title demo skill 0.85.

### Renderer, assets, audio, UI, main (integrator)
- render order: outside → outside particles → wall → fan blades (spin rate = `wind.fan`, lamps blink amber during `warn`, glow during `gust`) → pennants → frost → back robots parade → room particles → rail → hangers → stacks/vents/air → acorns → Rusty → conveyor floor (belt scrolls) → darkness + headlamp → tint → front particles → juice → wind sign (big arrow in a rounded sign, top-centre, during warn/gust) → HUD → chapter banner / page turn.
- **Chapter page turn** on `levelUp`: a storybook page curls from right to left over ~1.1 s, revealing the next chapter, with "Chapter N" + the title on the page.

## 6. Test hooks
URL params: `?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`.
`window.RAW.debug`: `world, weather, mode, stats, getState(), setSpeed(n), flap(), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i)`.
Modes: `title` → `ready` → `playing` ⇄ `paused` → `over`.
