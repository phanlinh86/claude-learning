# Pip's Windy Treasure — design spec (the contract)

Namespace: `window.PWT`. Storage prefix `pwt:`. Requirement: `../REQUIREMENT.md`. Exe `dist/PipsWindyTreasure.exe`, port 50013 (fallbacks 50023/50033/50043), bridge `pwStoreAll/pwStoreSet/pwStoreDel/pwFullscreen/pwQuit`.
Forked from `../pup-farm-bounce/` (Cogsy's Firefly Farm, same genre, 2026-12-11). Reuse its proven code (arcs, collisions, serve, power-up, HUD, mobile layer); the hero, art, levels, sounds and **the twist (wind instead of per-biome gravity)** are new.

**Internal names kept from the fork** (to keep the code stable): the falling item is still `gem` in world state/events (`gems`, `gemCount`, `gemCatch`…) — on screen it is a **coin**. The power-up is still `magnet` in world state/events — on screen it is the **lucky compass**. The paddle is still `paddle` — on screen it is **Pip**. Player-facing text never says gem, magnet or paddle.

Every module below must use these exact names. If you need to deviate, say so in your final reply.

## 1. Lessons from the reference (Breakout / Arkanoid, plus the fork's gravity arcs)
| Keep | Change for us |
|---|---|
| One paddle, one ball, a wall of blocks | The paddle IS Pip: a round little hedgehog **on a skateboard**, holding a wide springy **bounce-sail** (striped sail cloth on a short bamboo frame) above his spikes. The sail's top is the bounce line; it squashes on every hit |
| Hit point steers the ball | Same as the fork: hit offset → sideways speed; vertical launch speed set so every arc reaches the same apex height |
| Gravity arcs (fork) | Keep one gravity per difficulty for all islands (no per-biome gravity any more) |
| — | **Twist: wind gusts that change direction.** A constant sideways acceleration `wind.ax` acts on the ball in flight (and on coins and particles). It changes every few seconds, always announced 1.5 s ahead, then eases in over 1 s |
| Clear the wall → next level | Levels are 4 island biomes; the transition is a sideways "sail" (reuse the fork's trot transition) |
| Ball lost → heart lost | Easy: rope-net saves 16× per island (1× Normal, 0× Hard); tap to serve, auto-serve after 3 s |
| Arkanoid "catch" power-up | The lucky compass: coins curve toward Pip and the ball is held on his sail so you can aim |
| Tempo ramp, anti-stall | Keep both (anti-stall solve now includes the wind) |
| Aim guide | Dotted arc preview of the launch **including the current wind** |

## 2. World, screen and units (same geometry as the fork)
- World units **u**, **y up**, seconds. Ground line **y = 0**. Field **x 0…16**, walls at 0 and 16, ceiling **y = 8.6**.
- Bricks in the band **y 4.3 … 8.0**: 10 columns × 1.4 u wide, 0.5 u tall (fork layout maths unchanged).
- Pip's bounce line (sail top) is at **y = 1.35**. Ball lost below **y = −0.3**.
- Screen: logical 960×540 (16:9), wider/taller for other aspects (render.js `computeView`, unchanged). Landscape `unit = min(VH/9.1, VW/16.4)`; **art drawn for 60 px per u**.
- Only `render.js` knows pixels; `weather.js` works in logical screen px.
- Wind sign: **ax > 0 blows to the RIGHT** (+x), in every module.

## 3. Art style guide
- 100 % original SVG from generator scripts `tools/art-characters/gen.js` and `tools/art-environment/gen.js` (rewrite them; keep the helper style). References for inspiration only; never trace existing characters (no Sonic-like hedgehog: Pip is round, chubby, toddler-proportioned, brown spikes, cream face).
- Outlines 3–4 px at 60 px/u, colour = a darker shade of the fill (never pure black). Character ink `#3b2a20` (warm dark brown).
- One-step shading: flat base + one shadow shape + one small highlight. Glows: `feGaussianBlur` stdDeviation ≤ 4.
- No `<text>`, fonts, `<script>`, `<image>` or external refs. Transparent background unless the file is a sky.
- Mood: friendly sunny pirate islands going from morning to a moonlit snowy night. No weapons, no skulls; crabs are cute.
- **Characters must pop** against sea/sky blues and sand:
  - Pip: chestnut-brown spikes (`#8a5a3c`-ish, soft rounded spike tips, not sharp), cream face and belly (`#f6e2c0`), big shiny eyes, a pink nose, rosy cheeks, a tiny **red-and-white striped bandana**. He stands on a **teal skateboard** with orange wheels. The bounce-sail above him is **coral-red and white stripes** with a bamboo rim.
  - Ball: a bouncy **beach ball** — white with sunny-yellow, sky-blue and red panels, and a soft white halo; readable on every sky.
  - Coins: chunky round coins with a raised rim and a simple embossed **star** (no text), three kinds: 0 gold `#ffcc33`, 1 silver `#d8e2ec`, 2 rose-copper `#f0a080`; each has a soft glint.
  - Compass: a round golden compass with a red needle, inside a translucent bubble.
- Backgrounds keep the play area (y 1…8 u) **low-contrast and calm**; no large bright red, white or yellow shapes in the play area (the sail and ball use them).

## 4. Asset table (`game/assets/default/`)
### Characters (character artist)
| File | viewBox | Drawn size | Anchors |
|---|---|---|---|
| `pip_idle.svg` | 0 0 240 100 | width = paddle w (u), uniform scale: 1 art px = w/228 u | Pip IS the paddle. **Bounce line = top of the sail at art y = 14, spanning art x 6…234** (the sail is a long rounded bar ≈ 12 px thick, y 14…26, with its bamboo rim; two short bamboo poles go down from it into Pip's raised paws). Pip's round body sits centred under it: face centre ≈ (120, 56), skateboard deck ≈ art y 86…90, wheels bottom at art y 98. The outer sail ends (x 6…70 and 170…234) have only air below — keep it light |
| `pip_left.svg`, `pip_right.svg` | same | same | eyes look and body leans slightly left / right (skating), spikes trail the other way; same sail and board |
| `pip_cheer.svg` | same | same | happy ^ ^ eyes, open smile (coin caught, island clear) |
| `pip_oops.svg` | same | same | surprised "o" mouth, round eyes, spikes puffed up a little (ball lost) |
| `pip_compass.svg` | same | same | determined smile, a tiny golden compass hanging round his neck (compass active) |
| `ball.svg` | 0 0 64 64 | 0.6 × 0.6 u (hit radius 0.22 u) | the beach ball. Centre (32,32), solid core radius 23 |
| `coin_0.svg`, `coin_1.svg`, `coin_2.svg` | 0 0 64 64 | 0.7 × 0.7 u | the falling item: face-on coin, 3 metals (gold, silver, rose-copper). Centre (32,32), radius ≈ 24 |
| `coin_0b.svg`, `coin_1b.svg`, `coin_2b.svg` | 0 0 64 64 | same | the same coin turned edge-ish (a narrow ellipse ≈ 40 % width showing the rim thickness) — a 2-frame flip animation |
| `compass.svg` | 0 0 64 64 | 0.8 × 0.8 u | the power-up: golden compass with a red needle in a translucent bubble. Centre (32,32) |
| `heart.svg`, `heart_empty.svg` | 0 0 48 48 | HUD | full heart, empty outline heart |
| `coin_hud.svg` | 0 0 48 48 | HUD | small coin icon for the counter |
| `wind_hud.svg` | 0 0 48 48 | HUD | a little windsock or swirl icon (wind gauge label) |
| `flag_0.svg`, `flag_1.svg` | 0 0 96 64 | ≈ 1.6 × 1.07 u | the ship's pennant flag blowing **to the right**, two flap frames (wave phase differs). The hoist (attach point on the pole) is at art (4, 8); cloth spans x 4…92, y 4…44. Friendly colours (teal with a yellow star, no skull). Render flips it for left wind and stretches the flap rate with the strength |
| `flag_calm.svg` | 0 0 96 64 | same | the same flag hanging limp down the pole from the hoist (4, 8) (calm wind) |
| `gusty_idle.svg` | 0 0 96 72 | ≈ 1.6 × 1.2 u | Gusty the little wind cloud: puffy white-lilac cloud with a sleepy-happy face. Centre (48, 36) |
| `gusty_puff.svg` | 0 0 96 72 | same | Gusty with puffed cheeks blowing **to the right** (round "o" mouth on the right side, 3 soft breath curls going right). Same body geometry. Render flips for left |
| `icon.svg` | 0 0 256 256 | app icon | round-cornered square: Pip's face peeking over his sail, the beach ball and two coins, a tiny ship with the flag, morning sea sky. Readable at 32 px. **Opaque full-bleed background** |
| `particles/sparkle.svg` | 0 0 32 32 | | 4-point sparkle (white/pale gold) |
| `particles/puff.svg` | 0 0 32 32 | | a small sand/dust puff (squash puffs, misses) |

All 6 Pip frames must share an **identical** sail (bounce line), board footprint (±3 px) and face position (±2 px), so swapping frames never jumps.

### Environment (environment artist)
Biome keys and names: `beach` Palm Beach, `jungle` Jungle Cove, `cliffs` Windy Cliffs, `frost` Frosty Isle.
| File | viewBox | Notes |
|---|---|---|
| `levels/<z>/sky.svg` | 0 0 960 540 | full sky + distant sea. beach: bright morning blue, soft sun, calm sea at the horizon (~y 330), a small friendly pirate ship far away; jungle: warm green-gold afternoon haze over the sea, a far volcano-less green island; cliffs: orange-pink sunset, a lighthouse on a far headland; frost: deep blue night, moon, stars, a soft aurora ribbon. Not tiled; cover-fit |
| `levels/<z>/far.svg` | 0 0 960 300 | far layer, **horizontally tileable**, transparent above. beach: dunes and palm trees, a beach hut; jungle: jungle trees, vines, a little waterfall; cliffs: grassy cliffs, a windmill-free lighthouse, a rope bridge; frost: snowy pines, an icy hill, a moored ship with lit windows |
| `levels/<z>/near.svg` | 0 0 960 200 | near boardwalk Pip skates on, tileable. **World y = 0 is at art y = 150** (the top of the boardwalk planks); planks/sand/rock fill below to y = 200. beach: wooden boardwalk over sand with shells; jungle: boardwalk with ferns; cliffs: boardwalk on rock with rope rails; frost: frosty boardwalk with snow tufts. Keep above art y ≈ 100 sparse except the outer 120 px |
| `bricks/<z>.svg` | 0 0 140 50 | 1-hit block (beach: wooden crate; jungle: banana crate with leaves; cliffs: small rope-tied barrel lying sideways; frost: ice block with a frosty crate inside). Drawn 1.4 × 0.5 u, rounded, ≤ 3 px margin |
| `bricks/<z>_tough.svg` | 0 0 140 50 | 2-hit: sturdier (iron-banded crate, double crate, big barrel, thick ice) |
| `bricks/<z>_crack.svg` | 0 0 140 50 | tough after first hit (cracks, loose planks) |
| `bricks/gem.svg` | 0 0 140 50 | any biome: a small **treasure chest** with coins peeking out; 1 hit; always drops a coin |
| `bricks/magnet.svg` | 0 0 140 50 | any biome: a block with a golden compass emblem and a soft warm pulse ring; drops the compass |
| `particles/petal.svg` (hibiscus petal), `leaf.svg` (palm/jungle leaf), `spray.svg` (sea-spray droplet cluster), `sand.svg` (a short soft sand streak), `snow.svg` (snowflake), `twinkle.svg`, `mist.svg`, `mote.svg` (sun mote), `glow.svg` (64×64) | 0 0 32 32 | ambient + juice particles |
| `particles/chip_<z>.svg` | 0 0 24 24 | block debris per biome (wood splinter, banana-leaf bit, barrel stave, ice chip) |
| `levels/palette.json` | | `{ "<z>": { "skyTop","skyBottom","ink","bar","glow" } }` per biome (bar = HUD pill colour, glow = accent) |

## 5. Module contracts
### `rng.js` — `PWT.RNG(seed)` (unchanged): `.next() .range(a,b) .int(a,b) .pick(arr) .chance(p) .sign()`.

### `world.js` — `PWT.World` (headless, deterministic, no DOM, no Math.random)
```
PWT.World.CONFIG   // tuning with unit + rationale comments; DIFF: { easy, normal, hard } overrides
PWT.World.LAYOUTS  // 4 layouts, 6–7 strings of 10 chars: '.' empty, 'b' block, 't' tough, 'g' treasure chest, 'm' compass block
PWT.World.ZONES    // ['beach','jungle','cliffs','frost']
PWT.World.ZONE_WIND // per biome: { max: u/s² (Normal, before the difficulty factor), every: [min,max] s between changes, calm: p }
new PWT.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0 })
```
Layouts should draw a picture: beach a palm tree, jungle a treasure chest, cliffs a lighthouse, frost a pirate ship (with a sail).

State fields — everything from the fork stays (phase `'serve'|'play'|'clear'|'over'`, level, zone, loop, score, hearts, maxHearts, gemCount, combo, paddle `{x,px,y,w,vx,target,cheer,oops,squash,face}` (face `'magnet'` = compass frame), ball `{x,y,px,py,vx,vy,r,speed,onPaddle,stuck,stuckT,stuckOff,spin}`, bricks, gems (with `flap` = the coin flip phase for render), powerups, magnet `{t,max}`, net `{saves}`, alpha, stats). `gravity` becomes a plain `{ g }` (g = gBase(difficulty) · tempo², no per-biome multiplier, no ease) **plus**:
- `wind`: `{ ax, target, from, easeT, dir, label, next, pending }`
  - `ax` current sideways acceleration on the ball in u/s² (+ = right), eases (smoothstep over `WIND_EASE` ≈ 1 s) from `from` to `target`;
  - `dir` −1/0/+1 = sign of target (0 when |target| is calm), `label` ∈ `'calm'|'breeze'|'gust'`;
  - `next` = seconds until the next change starts; when `next` reaches `WIND_WARN` (1.5 s) the next wind is rolled into `pending {ax, dir, label}` and a `windWarn` event fires; at 0 it becomes the target and a `wind` event fires.
  - Patterns per biome: mostly alternate direction, sometimes calm (never two calms in a row), magnitude 0.5…1 × max. Biome 0 starts calm for the first change interval so the child learns the game first.
  - Max wind (Normal): beach 0.45, jungle 0.7, cliffs 0.93, frost 0.85 u/s² (after the playtest; first guess 0.35/0.55/0.8/0.65). Difficulty factor: easy 0.55, normal 1, hard 1.25. Non-calm winds are 0.7…1 × max. Scale with tempo² like gravity, so the shape of an arc is tempo-independent. Aim: the windiest arc moves ≈ 2–3.5 u sideways over a full flight — noticeable, but Pip can always get there.
  - The wind clock pauses in 'clear' and 'over'. It runs during 'serve' and 'play'.
- `ball.speed` = current |v| (informational).

Ball physics:
- `ay = −g`, `ax = wind.ax` while flying (not while on the sail / held). Exact micro-steps for constant acceleration: `x += vx·t + ax·t²/2; vx += ax·t; y += vy·t − g·t²/2; vy −= g·t`.
- Launch rule unchanged from the fork (`vy = sqrt(2·g·H)`, `vx = offN·tan(MAX_ANGLE)·vy`, nudge, clamp).
- Walls, ceiling, bricks: elastic reflection (as the fork).
- Anti-stall: the ballistic solve includes the wind: `vx = (X − x0 − ax·t²/2) / t`.
- `previewArc(off, maxT, px)` → points every 0.05 s **with the current `wind.ax`** (pure), stopping at the first wall/ceiling/brick contact or maxT (default 1.6 s).
- Coins (gems) and compass bubbles fall with their own flutter physics (fork) **plus wind drift**: their sideways acceleration gets `ITEM_WIND_K · wind.ax` (≈ 3), so with drag they drift ≈ 0.5–1 u/s in a strong wind. Coins carry `flap` advancing ≈ 10 rad/s (render: sin(flap) > 0 → face frame, else edge frame), `rot` small wobble.
- Compass = the fork's magnet unchanged (pull + stick + release).

Methods (fork, unchanged names): `reset() update(dt) setPaddleTarget(x) movePaddle(dir) serve() drainEvents() getState() gotoLevel(i) bricksLeft() debugClear(leave=1) debugMagnet() debugDrop(kind) previewArc(off, maxT, px)` **plus** `debugWind(ax)` (sets the wind to ax at once: from = target = ax, easeT done, next = a full interval). `getState()` adds `g`, `windAx`, `windDir`, `windLabel`, `windNext`.

Events (fork, unchanged) — remove `gravity` — **plus**:
- `windWarn {ax, dir, label, in: 1.5, zone}` — 1.5 s before a change;
- `wind {ax, dir, label, zone, start: bool}` — when a change starts easing in, and at each biome start (start: true; after `levelUp`, and at reset for biome 0).

### `weather.js` — `PWT.Weather` (ambient, logical screen px)
```
new PWT.Weather({ width, height, seed }); .setLevel(zone, { instant }); .setWind(ax); .resize(w,h); .setGround(groundPx); .update(dt)
.particles  // [{ sprite: 'p_petal'|'p_leaf'|'p_spray'|'p_sand'|'p_snow'|'p_twinkle'|'p_mist'|'p_mote'|'p_sparkle', x, y, size, rot, flipX, alpha, layer: 'back'|'front' }]
```
≤ 90 particles. beach: hibiscus petals (pendulum flutter) + sun motes, sand streaks low over the boardwalk in gusts; jungle: leaves tumbling + mist; cliffs: sea spray puffs + leaves streaming; frost: snowflakes in depth layers (near = bigger, faster) + twinkles. **Everything drifts with the wind**: `setWind(ax)` (world u/s²) sets a target drift that particles ease toward (≈ 40 px/s per 0.1 u/s² for near particles, less for far ones); in calm they float naturally. Wrap horizontally so a strong wind never empties the screen.

### `bot.js` — `PWT.Bot`
`new PWT.Bot(world, { skill: 0…1, seed })` → `.step(dt)`: predicts the ball's landing x on the bounce line **by integrating the wind-bent parabola** (current `wind.ax`; switch to `pending.ax` after `next` if a change is due mid-flight is a nice-to-have), with wall/ceiling bounces and first-brick bounce; aims at remaining bricks via `previewArc`; catches coins and compasses when safe; serves/releases after a short random delay. Only uses `setPaddleTarget()` / `serve()` (and reads `previewArc`, `wind`).

### `render.js` (integrator) draws: sky → far (parallax 0.1) → near → **ship flag** (screen-fixed pole at the left wall, flag flips/flaps with the wind; calm = limp) → bricks → coins + compasses → aim arc (dotted, wind-bent) → ball trail + ball → Pip (squash, skate bob, shadow) → **Gusty** (appears on the upwind side at `windWarn`, puffs during the change, then floats away) → weather front → juice → HUD (score, hearts, coin count, island pill, **wind gauge**: arrow + word) → banner ("Breezy!", "Windy!" …). Biome change: sideways "sail" transition.

## 6. Test hooks
URL params: `?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N`.
`window.PWT.debug`: `world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), serve(), setPaddle(x), clearBricks(leave), giveMagnet(), drop(kind), setWind(ax)`.
Modes: `'title'` (bot demo) → `'playing'` ⇄ `'paused'` → `'over'`.
