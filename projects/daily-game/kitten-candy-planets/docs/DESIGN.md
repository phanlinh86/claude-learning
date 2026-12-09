# Fizz's Candy Planets — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace `window.KCP`. Storage prefix `kcp:`. Exe `FizzsCandyPlanets.exe`, port 49313 (fallbacks 49323/49333/49343).
Forked from `../cloud-farm-fling/` (slingshot core, UI, mobile layer). Internal names were renamed by sed: `nubi→fizz`, `wagon→dock`, `crow→meteor`, `flies→gems` (gem kinds stay `'fly'|'gold'`, pickup event stays `fly`), `bale→hill`. The growth twist is REMOVED; the twist is **gravity per planet**.
Fantasy in one sentence: **it must FEEL like twanging a candy-cane slingshot and sailing a giggling kitten through floaty space — "wheee… boing!"**

## 1. Lessons from slingshot games (keep / change)
| Reference (Angry Birds, Paper Toss, carnival slingshots) | Keep | Change for us |
|---|---|---|
| Drag back, release, ballistic arc | ✔ | drag ANYWHERE (small fingers), not only on the hero |
| Dotted trajectory preview | ✔ | long on planet 1, shorter later; always uses the CURRENT planet's gravity |
| Destroy structures, enemies | ✘ | nothing violent: you grab gems and land on a jelly pad |
| Limited shots per level | ✘ | hearts; only a miss costs one |
| One mid-air ability per shot | ✔ | rocket "zoom": one small lift per flight (API name `puff()`) |
| Same physics everywhere | ✘ | twist: each planet has its own gravity (floaty ↔ heavy) |

## 2. Screen and world (world units u, seconds, y UP)
- World field: x ∈ [0, 16], y ∈ [0, 9]; the planet surface (sugar sand) top is y = 0. 1 u ≈ 1 m.
- Renderer: landscape `unit = min(VH/9, VW/16.4)`; world x 0 at screen x `(VW − 16·unit)/2`. Portrait: `unit = VW/16.4`, ground at 58 % of VH.
- Slingshot anchor (`world.sling`): x 2.3, y 2.9, standing on the gumdrop hill whose top is at y ≈ 1.2 (`HILL_X` 4.6 = hill right edge).
- The jelly landing pad hovers just above the ground: its top is `dock.top` = 0.55.

## 3. Art style guide (all SVG, 100 % original)
- Hand-written SVG from generator scripts: `tools/art-characters/gen.js` and `tools/art-environment/gen.js` (node, write into `game/assets/default/`). Contact sheets: `tools/art-*/sheet.js` → `docs/art/`.
- Outline: 3 px at viewBox scale, colour = a darker shade of the fill (never pure black), round joins/caps.
- One-step shading: a flat darker shape on the lower/right side + one small highlight. No blurs/filters except soft radial `glow` gradients.
- No `<text>`, fonts, `<script>`, `<image>`, external refs; `xmlns` present; transparent background (except sky layers).
- Palette rules:
  - **Fizz**: warm ginger/orange tabby kitten (cream muzzle and tummy, 3 darker orange stripes, pink nose and inner ears), a **mint-green + white rocket backpack** with a small red fin and nozzle, a clear **bubble helmet** (thin pale-cyan rim + one white glint, mostly transparent so the face reads). Big friendly eyes. Must not resemble any known cat character.
  - **Gems** are faceted jewels in **saturated pink-magenta with a cyan sparkle**; the golden gem is warm gold + white sparkle + a halo. Gold/amber is reserved for golden gems and HUD stars.
  - The **jelly pad** is translucent-looking raspberry/strawberry jelly (red-pink) with a white icing rim and a **white-and-mint star bullseye** in the middle.
  - **Marshmallow meteors**: soft white-pink pillowy marshmallow with a sleepy face and a short pastel tail — clearly friendly.
  - Backgrounds: deep but soft space skies (indigo / plum / teal), candy-coloured planets far away, lower saturation than the characters. The play band y ∈ [1, 7] stays calm (no busy shapes behind it). Skies must never be so dark that the orange kitten loses contrast in his outline; never pink-magenta where gems float.

## 4. Asset table (`game/assets/default/`)
| File | viewBox | Drawn size (u) | Anchor / notes |
|---|---|---|---|
| `fizz_sit.svg`, `fizz_pull.svg`, `fizz_fly.svg`, `fizz_puff.svg`, `fizz_rain.svg`, `fizz_plop.svg`, `fizz_bonk.svg` | 0 0 128 128 | 1.3 × 1.3 | body centre (64, 64) = world position; bottom line y = 108; hit circle r = 0.45 u. All frames share the same head/helmet/body geometry and face position; facing RIGHT. `sit` = sitting, calm smile; `pull` = crouched/braced, eager squint, ears back; `fly` = stretched forward like superman, happy open mouth, tail streaming back; `puff` = the **rocket zoom**: same as fly + a bright orange-yellow flame and 2 small smoke puffs from the nozzle, cheeks puffed; `rain` = **landed**: standing on the bottom line, both paws up cheering, eyes closed happy; `plop` = **soft miss**: flattened sitting in sand, dizzy-happy face, helmet slightly askew; `bonk` = swirly eyes, helmet glint. |
| `gem.svg` | 0 0 64 64 | 0.8 × 0.8 | centre (32, 32); faceted pink-magenta gem (5–7 facets), cyan sparkle, soft halo ring |
| `gem_gold.svg` | 0 0 64 64 | 0.8 × 0.8 | same geometry, warm gold + white sparkle + halo |
| `dock.svg` | 0 0 256 128 | width = 2·hw + 0.3 u (height keeps aspect) | hovering jelly landing pad: wobbly raspberry jelly slab with white icing drips on the rim; top line at y 40 (= `dock.top`), surface spans x 16–240, centre x 128; a white/mint **star bullseye** in the middle; below the slab (y 80–128) a soft pale-cyan hover glow / little candy thruster legs ending at y 128 (= ground) |
| `treat_sprinkle.svg`, `treat_gumdrop.svg`, `treat_cocoa.svg`, `treat_nebula.svg` | 0 0 64 96 | 0.6 × 0.9 | one treat that pops up on the pad after a landing, base centre (32, 96): swirl lollipop / gumdrop on a stick-flag / chocolate truffle with a cherry / cotton-candy cone. Not gold. |
| `sling.svg` | 0 0 160 256 | 1.6 × 2.56 | candy-cane Y-fork (red-white stripes, two curled prong tips); anchor between prong tips at (80, 50) = `sling`; band tie points (34, 46) and (126, 46); base at y 256 |
| `hill.svg` | 0 0 480 220 | 4.8 × 2.2 | a big gumdrop / jelly-candy hill (sugar-dusted, mint-teal with a few sprinkles) under the slingshot; top surface y 40, left edge at world x 0, top at world y 1.2 |
| `meteor_0.svg`, `meteor_1.svg` | 0 0 96 64 | 1.2 × 0.8 | centre (48, 32), facing RIGHT (moving right), sleepy marshmallow meteor with a short pastel tail on the LEFT; frame 1 = tail flicker + eyes blink |
| `heart.svg`, `heart_empty.svg` | 0 0 64 64 | HUD | candy heart (pink-red with white glint) / empty outline |
| `icon.svg` | 0 0 256 256 | | app icon: Fizz's face in the bubble helmet + one gem, opaque rounded square, deep indigo space background with a few stars |
| `grav_floaty.svg`, `grav_heavy.svg`, `grav_normal.svg` | 0 0 64 64 | HUD | gravity badge icons: a feather / an anchor-weight / a little planet with an arrow down. Simple, readable at 28 px |
| `levels/<zone>/sky.svg` | 0 0 960 540 | cover-fit | zones `sprinkle`, `gumdrop`, `cocoa`, `nebula`. Space gradient + stars + one big candy planet / moon low in the sky (keep out of the top-left 200×80 HUD and top-right 200×80 buttons) |
| `levels/<zone>/far.svg` | 0 0 960 300 | width = 16 u·k | distant candy hills / spires / lollipop trees on a horizon at y 300; horizontally tileable; transparent above; parallax 0.3 |
| `levels/<zone>/near.svg` | 0 0 960 200 | | nearer candy details (sugar crystals, lollipop trees, candy canes, chocolate rocks, cotton-candy clouds) on the line at y 200; tileable; parallax 0.6; ≤ 120 px tall over most of the width |
| `levels/<zone>/ground.svg` | 0 0 960 240 | full width tile | the planet surface from the top line at y 20 downwards (sugar sand / frosting / chocolate crust / cotton-candy fluff), tileable; parallax 1 |
| `levels/palette.json` | | | per zone `{ skyTop, skyBottom, ground, ink, bar }` (ink = dark text colour, bar = light HUD pill colour) |
| `particles/*.svg` | 0 0 32 32 | ≤ 0.5 u | `sparkle`, `star` (twinkle star), `sprinkle` (one rod sprinkle), `crumb` (cocoa crumb), `fluff` (cotton-candy wisp), `puff` (white smoke puff), `flame` (rocket flame blob), `dust` (sugar dust), `glow` (soft radial white, the only gradient-alpha sprite), `gem` (tiny ambient twinkle gem), `comet` (tiny shooting star) |

Animation frames that share one geometry: all `fizz_*`, `meteor_0/1`.

## 5. Module contracts

### `KCP.RNG` (`js/rng.js`, exists): `new KCP.RNG(seed)`, `next() range(a,b) int(a,b) pick(arr) chance(p) sign() gauss() fork(salt)`.

### `KCP.World` (`js/world.js`) — headless, deterministic, pixel-free
`new KCP.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0 })`; `KCP.World.CONFIG`, `KCP.World.DIFF`, `KCP.World.LEVELS`.
`LEVELS[i]` = `{ key, name, g, gravName, x:[a,b], hw, bull, amp, period, meteors, PREVIEW }` with keys `sprinkle, gumdrop, cocoa, nebula` and names `Sprinkle Moon, Gumdrop Planet, Cocoa Planet, Cotton-Candy Nebula`; `gravName` ∈ `'floaty' | 'normal' | 'heavy'`.
Fixed sub-steps `CONFIG.STEP = 1/120 s` with an accumulator; `alpha` = leftover fraction.
Methods (unchanged from the fork unless noted):
- `aim(dx, dy)`, `release()` (emits `launch {power}`), `cancelAim()`, `puff()` = rocket zoom, once per flight (alias `flutter`), `launchVelocity(dx, dy)` (uses current planet's launch speed), `preview(n, dt)`, `previewCount()`, `update(dt)`, `drainEvents()`, `getState()`, `gotoLevel(i)`, `predictShot(...)`, `levelParams()`.
- NEW: `gravity()` → current g (u/s²); `gravityK()` → g / CONFIG.G (e.g. 0.6, 1.3).
- `setSize(s)` stays as a no-op test hook (size is always 1).
State fields:
- `phase`: `'aim' | 'fly' | 'land' | 'plop' | 'flop' | 'over'`; `phaseT`.
- `fizz { x, y, vx, vy, px, py, rot, prot, state, size: 1, psize: 1, flightT, puffT, spin, bonkT }` — `state` ∈ `sit pull fly puff rain plop bonk` (puff = zoom flame frame, rain = landed cheer frame).
- `sling {x,y}`, `pull` or null, `puffed` (bool).
- `dock { x, px, top, hw, bull, baseX, amp, period, t }`.
- `gems []` of `{ id, x, y, px, py, kind: 'fly'|'gold', value, t }`.
- `meteors []` of `{ id, x, y, px, py, vx, r, flap }`.
- `score, hearts, maxHearts, gemCount, landings, levelLandings, shots, streak, bestStreak, level, zone = level % 4, loop, difficulty`.
- `stats { gems, goldGems, landings, bulls, plops, puffs, bumps, hearts, shots, maxStreak }`.
Events: `pull`, `launch {power}`, `fly {x, y, value, kind, count}` (gem collected), `puff` (zoom), `bump {x, y}`, `land {x, y, points, bull, streak}`, `plop {x, y}`, `flop`, `heartLost`, `heartGain`, `newShot {retry}`, `levelUp {zone, level, loop, g, gravName}`, `gameOver {score}`. The `grow` / `big` events are gone.

**Gravity twist:** `g = CONFIG.G · LEVELS[zone].g` (loops may nudge it ±). Launch speed `VMAX_eff = VMAX · gK^VEXP` (VEXP = 0.2 after tuning, see MECHANICS.md) so every pad position stays reachable with a full pull on heavy planets and the softest useful pull doesn't overshoot on floaty ones. Zoom lift `PUFF_VY` scales with √gK. Gems hang along reachable arcs for the CURRENT gravity. Optional tiny drag is NOT used (pure parabola). The first planet must be easy for a 6-year-old.

### `KCP.Weather` (`js/weather.js`)
`new KCP.Weather({ width, height, seed })`, `resize`, `setLevel(zone, {instant})`, `update(dt)`, `burst(kind, x, y, n, opts)` in screen px: kinds `plop` (sugar dust + puffs), `fly` (sparkles + glow), `land` (sprinkles confetti; `opts.width` px), `bump` (stars), `puff` (rocket flame + smoke puffs going DOWN-LEFT, i.e. opposite to travel). Ambient per zone: sprinkle → twinkle stars + slowly tumbling sprinkles; gumdrop → floating sugar dust + sparkles drifting UP slowly (floaty); cocoa → crumbs falling a bit faster + stars; nebula → cotton-candy fluff wisps drifting sideways in depth layers + shooting comets. `particles []` of `{ sprite, x, y, size, rot, flipX, alpha, layer: 'sky'|'back'|'front' }`. ≤ 160 particles. Motion of ambient particles should reflect the planet's gravity (floaty = slower fall / rise).

### `KCP.Bot` (`js/bot.js`)
`new KCP.Bot(world, { skill, seed })`, `step(dt)`: think 0.4–0.9 s, choose the pull (search using `world.predictShot`) that lands on the predicted pad and passes the most gems; error ∝ (1 − skill); animate `aim()` ~0.5 s; `release()`; `puff()` if short. skill 1 lands ≥ 95 %, 0.85 ≈ 85 %.

### Renderer / main (integration — lead developer)
`KCP.Renderer` draws sky, far/near parallax, ground, hill + sling + band, dock (+ treats popping up after each landing), gems (glow halo), meteors, Fizz (+ squash/stretch from velocity, rocket flame when zooming), preview dots, juice, HUD (score, hearts, gem count, planet name, a gravity badge with the planet's g like "0.6 g floaty").

## 6. Test hooks
URL: `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N` (flags never saved).
`window.KCP.debug`: `world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), aim(dx, dy), release(), puff()`.
