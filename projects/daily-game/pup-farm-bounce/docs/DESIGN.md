# Cogsy's Firefly Farm — design spec (the contract)

Namespace: `window.CFF`. Storage prefix `cff:`. Requirement: `../REQUIREMENT.md`. Exe port 49413 (fallbacks 49423/49433/49443), bridge `cfStoreAll/cfStoreSet/cfStoreDel/cfFullscreen/cfQuit`.
Forked from `../cloud-rooftop-bounce/` (Wisp's Rooftop Bounce, same genre, 2026-11-26). Reuse its proven code; the hero, art, levels and **the gravity twist** are new.

**Internal names kept from the fork** (to keep the code stable): the falling item is still `gem` in world state/events (`gems`, `gemCount`, `gemCatch`…) — on screen it is a **firefly**. The power-up is still `magnet` in world state/events — on screen it is the **lantern**. Player-facing text never says gem or magnet.

Every module below must use these exact names. If you need to deviate, say so in your final reply.

## 1. Lessons from the reference (Breakout / Arkanoid / Peggle-style gravity arcs)
| Keep | Change for us |
|---|---|
| One paddle, one ball, a wall of blocks | The paddle IS Cogsy: a round robot pup balancing a wide springy **bounce-mat** on his back. The mat's top is the bounce line; it squashes on every hit |
| Hit point steers the ball | The hit offset sets the arc's sideways speed; the vertical launch speed is set so every arc reaches the same apex height |
| Straight-line ball | **Twist: gravity.** Ballistic arcs with a per-biome g: Orchard 1 g, Meadow 0.75 g, Patch 1.15 g, Pond 0.45 g. Bounces off walls/blocks/ceiling are elastic |
| Clear the wall → next level | Levels are 4 farm biomes; the transition is a sideways "trot" (old scene slides left, new one comes in from the right) |
| Ball lost → heart lost | Easy: hay-net saves 16× per biome (1× Normal, 0× Hard); tap to serve, auto-serve after 3 s |
| Arkanoid "catch" power-up | The lantern: fireflies curve toward Cogsy and the ball is held on his mat so you can aim |
| Speed creeps up | "tempo" s: +4 % per biome, +6 % per round, +1 % per 8 paddle hits (cap +15 % per life). Tempo s scales launch speed ×s and gravity ×s² (same apex height, shorter flight) |
| Anti-stall | Keep: after 3 s without a block hit, bounces aim their arc at the nearest block (ballistic solve) |
| Aim guide | Dotted parabola preview of the launch arc during serve and while held (to the first wall/ceiling/brick contact or ~1.6 s), so kids see the gravity |

## 2. World, screen and units (same geometry as the fork)
- World units **u**, **y up**, seconds. Ground line **y = 0**. Field **x 0…16**, walls at 0 and 16, ceiling **y = 8.6**.
- Bricks in the band **y 4.3 … 8.0**: 10 columns × 1.4 u wide, 0.5 u tall (unchanged fork layout maths).
- Cogsy's bounce line (mat top) is at **y = 1.35**. Render may add a tiny trot bob; physics ignores it.
- Ball lost below **y = −0.3**.
- Screen: logical 960×540 (16:9), wider/taller for other aspects (render.js `computeView`, unchanged). Landscape `unit = min(VH/9.1, VW/16.4)`; **art drawn for 60 px per u**. Portrait phones get the rotate card; portrait iPads play letterboxed.
- Only `render.js` knows pixels; `weather.js` works in logical screen px.

## 3. Art style guide
- 100 % original SVG from generator scripts `tools/art-characters/gen.js` and `tools/art-environment/gen.js`. References for inspiration only; never trace existing characters.
- Outlines 3–4 px at 60 px/u, colour = a darker shade of the fill (never pure black). Character ink `#3a2c4a` (warm plum-brown).
- One-step shading: flat base + one shadow shape + one small highlight. Glows: `feGaussianBlur` stdDeviation ≤ 4.
- No `<text>`, fonts, `<script>`, `<image>` or external refs. Transparent background unless the file is a sky.
- Mood: a cosy farm going from golden afternoon to moonlit night. **Characters must pop:**
  - Cogsy: steel-blue/silver robot pup (`#8fb3d9`-ish body), orange floppy ears and a round antenna bulb; big friendly LED-style eyes (round, with highlights), a small smile, rosy cheek dots. The bounce-mat on his back is **sunflower yellow with a red rim** and visible little coil springs underneath.
  - Ball (glow-ball): cream-white core with a **mint-teal** ring and soft halo; readable on every sky.
  - Fireflies: three glow colours 0 gold `#ffd23f`, 1 mint `#6ff0b0`, 2 peach-pink `#ff9ec4`; a cute round body with a glowing tail bulb, two tiny translucent wings and dot eyes.
  - Lantern: a small brass farm lantern with a warm glow inside a soft bubble.
- Backgrounds keep the play area (y 1…8 u) **low-contrast and calm**; no large bright yellow or cream shapes in the play area (the mat and ball are yellow/cream).
- Kid-friendly: round shapes, nothing scary.

## 4. Asset table (`game/assets/default/`)
### Characters (character artist)
| File | viewBox | Drawn size | Anchors |
|---|---|---|---|
| `pup_idle.svg` | 0 0 240 100 | width = paddle w (u), uniform scale: 1 art px = w/228 u | Cogsy IS the paddle. **Bounce line = top of the mat at art y = 14, spanning art x 6…234** (the mat is a long rounded bar about 12 px thick, y 14…26, with 5–7 little coil springs below it, y 26…36). Cogsy's round body/head sits centred under it: face centre ≈ (120, 60), body bottom / wheels-or-paws ≈ art y 96. Ears may poke out beside the springs. The outer mat ends (x 6…60 and 180…234) have only springs/air below — keep it light |
| `pup_left.svg`, `pup_right.svg` | same | same | eyes look and body leans slightly left / right (trotting), ears flop the other way. Same mat |
| `pup_cheer.svg` | same | same | happy: ^ ^ eyes, open smile, antenna bulb lit (firefly caught, biome clear) |
| `pup_oops.svg` | same | same | surprised "o" mouth, round eyes, ears up (ball lost) |
| `pup_lantern.svg` | same | same | determined smile, a tiny glowing lantern hanging from his antenna (lantern active) |
| `ball.svg` | 0 0 64 64 | 0.6 × 0.6 u (hit radius 0.22 u) | the glow-ball. Centre (32,32), solid core radius 23 |
| `firefly_0.svg`, `firefly_1.svg`, `firefly_2.svg` | 0 0 64 64 | 0.7 × 0.7 u | the falling item, 3 glow colours (gold, mint, pink). Centre (32,33). Wings up |
| `firefly_0b.svg`, `firefly_1b.svg`, `firefly_2b.svg` | 0 0 64 64 | same | wing-down frame (same body geometry) for a flutter animation |
| `lantern.svg` | 0 0 64 64 | 0.8 × 0.8 u | the power-up: brass lantern with a warm glow, inside a translucent bubble. Centre (32,32) |
| `heart.svg`, `heart_empty.svg` | 0 0 48 48 | HUD | full heart, empty outline heart |
| `firefly_hud.svg` | 0 0 48 48 | HUD | small firefly icon for the counter |
| `gravity_hud.svg` | 0 0 48 48 | HUD | a little feather-over-apple icon (gravity gauge label) |
| `icon.svg` | 0 0 256 256 | app icon | round badge: Cogsy's face with the mat, the glow-ball and two fireflies, a barn silhouette at the bottom, dusk sky. Readable at 32 px. **Opaque full-bleed background** |
| `particles/sparkle.svg` | 0 0 32 32 | | 4-point sparkle (white/pale gold) |
| `particles/puff.svg` | 0 0 32 32 | | a small dust/hay puff (squash puffs, misses) |
All 6 pup frames must share an **identical** mat (bounce line), footprint (±3 px) and face position, so swapping frames never jumps.

### Environment (environment artist)
Biome keys and names: `orchard` Apple Orchard, `meadow` Dandelion Meadow, `patch` Pumpkin Patch, `pond` Moonlit Duck Pond.
| File | viewBox | Notes |
|---|---|---|
| `levels/<z>/sky.svg` | 0 0 960 540 | full sky + distant shapes. orchard: warm golden afternoon, soft sun low on one side, far hills; meadow: pink-peach sunset, wispy clouds; patch: violet dusk, first stars, a rising moon; pond: deep blue night, big moon, stars. Not tiled; cover-fit |
| `levels/<z>/far.svg` | 0 0 960 300 | far layer, **horizontally tileable**, transparent above. orchard: rolling hills with round apple trees and a red barn; meadow: hills with a windmill and dandelion fields; patch: fence line, scarecrow (friendly, smiling) and a farmhouse with lit windows; pond: reeds, a little dock, willow, far farmhouse glow |
| `levels/<z>/near.svg` | 0 0 960 200 | near ground Cogsy trots on, tileable. **World y = 0 is at art y = 150**; ground fill below to y = 200. orchard: grass with fallen apples; meadow: grass + small flowers; patch: soil rows with small pumpkins and vines; pond: grassy bank with lily pads at the edge. Keep above art y ≈ 100 sparse except the outer 120 px |
| `bricks/<z>.svg` | 0 0 140 50 | 1-hit block (orchard: wooden apple crate; meadow: flower-box of tulips/dandelions; patch: a row of little pumpkins on straw; pond: lily-pad tile with a lotus bud). Drawn 1.4 × 0.5 u, rounded, ≤ 3 px margin |
| `bricks/<z>_tough.svg` | 0 0 140 50 | 2-hit: sturdier (hay bale with twine bands works for any; per biome: metal-banded crate, double box, big pumpkin, stone-rimmed pad) |
| `bricks/<z>_crack.svg` | 0 0 140 50 | tough after first hit (cracks/loosened straw) |
| `bricks/gem.svg` | 0 0 140 50 | any biome: a **glass firefly jar** lying on its side with 3 glowing fireflies inside; 1 hit; always drops a firefly |
| `bricks/magnet.svg` | 0 0 140 50 | any biome: a block with a brass lantern emblem and a soft warm pulse ring; drops the lantern |
| `particles/petal.svg`, `seed.svg` (dandelion seed, parachute), `leaf.svg` (autumn leaf), `firefly.svg` (tiny glow dot with wings), `twinkle.svg`, `mist.svg`, `mote.svg` (sun mote), `glow.svg` (64×64) | 0 0 32 32 | ambient + juice particles |
| `particles/chip_<z>.svg` | 0 0 24 24 | block debris per biome (wood splinter, petal, pumpkin bit, lily leaf) |
| `levels/palette.json` | | `{ "<z>": { "skyTop","skyBottom","ink","bar","glow" } }` per biome (bar = HUD pill colour, glow = accent) |

## 5. Module contracts
### `rng.js` — `CFF.RNG(seed)` (unchanged): `.next() .range(a,b) .int(a,b) .pick(arr) .chance(p)`.

### `world.js` — `CFF.World` (headless, deterministic, no DOM, no Math.random)
```
CFF.World.CONFIG   // tuning with unit + rationale comments; DIFF: { easy, normal, hard } overrides
CFF.World.LAYOUTS  // 4 layouts, 6–7 strings of 10 chars: '.' empty, 'b' block, 't' tough, 'g' firefly jar, 'm' lantern block
CFF.World.ZONES    // ['orchard','meadow','patch','pond']
CFF.World.ZONE_G   // [1, 0.75, 1.15, 0.45] gravity multipliers per biome
new CFF.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0 })
```
State fields — everything from the fork stays (phase `'serve'|'play'|'clear'|'over'`, level, zone, loop, score, hearts, maxHearts, gemCount, combo, paddle `{x,px,y,w,vx,target,cheer,oops,squash,face}` (face 'magnet' = lantern frame), ball `{x,y,px,py,vx,vy,r,speed,onPaddle,stuck,stuckT,stuckOff}`, bricks, gems (+ add `flap` phase for render), powerups, magnet `{t,max}`, net `{saves}`, alpha, stats) **plus**:
- `gravity`: `{ g, target, mult, label }` — g = current ball gravity in u/s² (eases toward target over ≈1 s at a biome start, so the change is felt gently), mult = the biome multiplier, label ∈ `'normal'|'floaty'|'heavy'|'moon'`.
- `ball.speed` now = current |v| (informational).

Ball physics:
- Gravity `ay = −g`. `g_base` tuned so a full arc from the mat to apex ≈ 1.35 s at 1 g on Normal (document it). `g = g_base · biome mult · tempo²` (Easy uses a lower base so the ball is gentler).
- **Paddle bounce sets the launch**: `vy = sqrt(2·g·H)` with `H` = apex height target above the bounce line (≈ 6.3 u: apex ≈ y 7.65, inside/just under the top rows; tune it), `vx` from the hit offset: `vx = offN · tan(MAX_ANGLE)·vy` (offN −1…1 plus the small moving-paddle nudge), clamped. Every arc reaches the same height; light gravity = slower arcs.
- Walls, ceiling, bricks: elastic reflection (swept circle vs AABB, micro-steps ≤ 0.1 u, no tunnelling up to the max speed). A tiny vertical "kick" keeps a ball from resting on a block top forever (min bounce |vy| ≥ 1.5 u/s after a top-face hit).
- Serve and lantern release use the same launch function (serve angle a small random offset 0.15–0.4, random side).
- Anti-stall: after 3 s with no block hit, the next launch solves for the vx that makes the arc pass through the nearest alive block centre on the way up (if reachable; otherwise the nearest reachable), blended 50 % → 100 %.
- `previewArc(off, maxT)` → array of `{x,y}` points (every 0.05 s) for the launch from the current paddle/held position with offset `off` (u from the paddle centre; for serve use the serve offset the next `serve()` would use — store it as `ball.stuckOff` during serve too), stopping at the first wall/ceiling/brick contact or maxT (default 1.6 s). Pure (does not change state).
- Gems (fireflies) fall with their own gentle flutter (not the biome gravity) as in the fork: terminal ≈ 2.2 u/s, sway, plus `flap` phase advancing ≈ 14 rad/s for the wing animation.
- Lantern = the fork's magnet unchanged (pull + stick + release).

Methods (fork, unchanged names): `reset() update(dt) setPaddleTarget(x) movePaddle(dir) serve() drainEvents() getState() gotoLevel(i) bricksLeft() debugClear(leave=1) debugMagnet() debugDrop(kind)` + `previewArc(off, maxT)`. `getState()` adds `g` and `gLabel`.

Events (fork, unchanged) + `gravity {g, mult, label, zone}` emitted at each biome start (after `levelUp`, and at reset for biome 0).

### `weather.js` — `CFF.Weather` (ambient, logical screen px)
```
new CFF.Weather({ width, height, seed }); .setLevel(zone, { instant }); .resize(w,h); .setGround(groundPx); .update(dt)
.particles  // [{ sprite: 'p_petal'|'p_seed'|'p_leaf'|'p_firefly'|'p_twinkle'|'p_mist'|'p_mote'|'p_sparkle', x, y, size, rot, flipX, alpha, layer: 'back'|'front' }]
```
≤ 90 particles. orchard: blossom petals (pendulum flutter, normal fall) + floating sun motes; meadow: dandelion seeds drifting slowly, rising and falling with the breeze (floaty); patch: autumn leaves tumbling (faster fall, tumble/rotation); pond: fireflies wander + blink, twinkles, low mist over the water. Motion must feel like that biome's gravity.

### `bot.js` — `CFF.Bot`
`new CFF.Bot(world, { skill: 0…1, seed })` → `.step(dt)`: predicts the ball's landing x on the bounce line **by integrating the parabola** (with wall/ceiling bounces; ignoring bricks is ok), aims at remaining bricks (choose the paddle offset whose `previewArc` heads toward a brick), catches fireflies and lanterns when safe, serves/releases after a short random delay. Only uses `setPaddleTarget()` / `serve()` (and reads `previewArc`).

### `render.js` (integrator) draws: sky → far (parallax 0.1) → near → bricks → fireflies + lanterns → aim arc (dotted parabola) → ball trail + ball → Cogsy (squash, trot bob, shadow) → weather front → juice → HUD (score, hearts, firefly count, biome pill, **gravity gauge** with label) → banner ("Floaty gravity!" etc.). Biome change: sideways "trot" transition.

## 6. Test hooks
URL params: `?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N`.
`window.CFF.debug`: `world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), serve(), setPaddle(x), clearBricks(leave), giveMagnet(), drop(kind)`.
Modes: `'title'` (bot demo) → `'playing'` ⇄ `'paused'` → `'over'`.
