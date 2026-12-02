# Kiko's Volcano Lagoon — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace: **`window.VL`**. Classic scripts, no build step. Storage prefix `kvl:`.
Scaffold: a copy of `projects/daily-game/puffin-reef-parade` (same snake engine, mobile layer, Go wrapper, tests; QA'd on 2026-11-17). Internal field names are kept where they still fit: `w.hero` = Kiko, `w.notes` / `note` events = stars on the water, `w.trail` = the star parade, `biome` = weather level, `flip` / `action()` = Kiko's **dive**. The golden star of the reef game is **switched off** (`goldFirst` = 1e9); its code stays so tests and the bot keep working.

## 1. Lessons from snake games (keep / change)
| Classic Snake / slither-style | Kiko's Volcano Lagoon |
|---|---|
| Grid, 4 directions, instant 90° turns | **Smooth swimming** with a turn rate (min radius ≈ 36 px), touch-friendly (swim toward the finger) |
| Walls kill | The shore is soft: Kiko **bounces** off, no damage |
| Biting your tail = game over | A **bonk** costs a heart and breaks the parade; cut-off stars drift and can be re-collected for 4 s (any colour) |
| No escape tool | **Dive** (0.65 s under the water, 3 s recharge) passes under the parade |
| All food is the same | **Colour matching** (the twist): only stars of Kiko's current flower colour join; others go *boop*. The colour changes every few stars, so the child keeps re-scanning the lagoon |
| Endless sameness | 4 weather levels, each a "song" of N stars with its own tune; the windy level adds gentle gusts |
| Food is abstract | Each star plays the next note of the level's tune |

## 2. Screen & coordinates
- Logical canvas `VW × VH` (desktop 960 × 540; mobile rules §8). y down; px; seconds. Static scene (no scrolling).
- **World coordinates = logical canvas coordinates.** `world.setArena(x0, y0, x1, y1, avoid)`; default `(28, 76, 932, 516)`. `avoid` = `{x,y,r}` circles (touch dive button) where stars never spawn.
- The camera looks **straight down at the lagoon water**. "z" = height above the water. Kiko floats on the surface (z ≈ small, soft shadow/ripple under her). **Dive**: the world still uses positive `hero.z` (same parabola) but the renderer draws it as going **under**: Kiko shrinks to 80 %, fades to 45 % alpha with a blue tint, and a ring of ripples marks where she went down and came up.
- Draw order: water tiles → shore border (rotated strip) → decor → volcano (top-right corner) → water glints (render) → ripples/shadows → floating stars → parade + Kiko (y-sorted) → front particles → fx → HUD.

## 3. Art style guide (ALL art agents)
Original hand-written SVG only (web search is for inspiration; never copy or trace; no known characters/brands). Flat cartoon, rounded shapes, big friendly eyes, one-step cel shading + one highlight, outline ≈ 3 px in a dark tone of the fill (never pure black), saturated but soft palette, kid-friendly: nothing scary (the volcano is a **smiling friend**: no lava rivers, no fire, only soft coloured smoke and a warm glow). No `<text>`, fonts, scripts, filters with external refs, or external images. `width`/`height` = viewBox. Transparent background unless stated.
**View:** top-down-ish (the lagoon seen from above; characters drawn as if seen from slightly above so faces read). Kiko faces **right** by default (code flips for left).

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Characters & items (character artist)
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `otter_idle.svg`, `otter_happy.svg`, `otter_ouch.svg`, `otter_jump.svg` | 0 0 100 100 | 64 × 64 | **Kiko**, a chubby little sea otter swimming on her tummy, facing right, seen from slightly above: warm chocolate-brown body `#8a5a3c`-ish, cream/pale-tan face and muzzle, round ears, big friendly eyes, little nose, whiskers, small paws paddling, flat tail trailing behind (left). A **flower behind her ear** drawn in **neutral white with a pale grey shade** and a light outline — the renderer recolours it at runtime by drawing a separate tinted flower on top (see `flower.svg`), so keep a clear spot for it at the anchor below. **Body centre (50, 52)**, drawing fits a 76 px circle around it. Body geometry identical across frames; only face, paws and tail change. idle = paws mid-stroke; happy = ^^ eyes + open smile, paws up; ouch = dizzy swirl eyes, wobbly "oops" mouth (cute, not hurt), little water droplets; jump = dive-ready: head tucked down, paws together forward, tail up (a cute "going under" pose). Write the flower anchor (centre + radius in the 100×100 box) in your report. |
| `flower.svg` | 0 0 32 32 | 20 × 20 | a 5-petal hibiscus-like flower, petals **pure white** `#ffffff` with a soft shade `#e6e6e6`, outline `#7a7a7a` 1.5 px, yellow-orange centre `#ffb020` with stamen dots. The renderer tints the petals with the current star colour via `multiply` on an offscreen copy, so petals must be white/light grey only. |
| `star_0.svg` … `star_3.svg` | 0 0 48 48 | 34 × 34 | chunky rounded 5-point **wish stars** floating on water, centre (24, 24), tiny happy face. Colours must pop on teal/blue water in all four weathers and be told apart without colour: **0 coral pink `#ff6f9a` = white dots**, **1 sunny yellow `#ffd23f` = white stripes across the arms**, **2 lavender `#b48cff` = white ring round the face**, **3 lime `#8fe05a` = white arm-tip caps**. Dark outline in a deep tone of each colour (≥ 3 px), one highlight. |
| `heart_full.svg`, `heart_empty.svg` | 0 0 48 48 | 28 | HUD hearts (the empty one is a pale outline). |
| `flip.svg` | 0 0 48 48 | 40 | dive-button icon: a tiny otter silhouette diving into a curved arrow over a wave (no text). |
| `songbar.svg` | 0 0 64 64 | 44 | HUD icon: a coconut-shell cup with a small star on it. |
| `icon.svg` | 0 0 256 256 | app icon | Kiko with two coloured stars following her on turquoise water, a small smiling volcano behind; readable at 32 px; **opaque full-bleed background**. |
| `volcano.svg` | 0 0 200 200 | 150 × 150 | **Old Puff**, a friendly cone volcano seen from slightly above/front, base at y ≈ 190, crater at top centre ≈ (100, 46): green-grey slopes with a few palm/grass tufts, a sleepy happy face on the cone (closed smiling eyes, rosy cheeks), warm orange glow in the crater (no lava rivers). |
| `volcano_snow.svg` | 0 0 200 200 | 150 × 150 | the same Old Puff with a snow cap and a scarf-like snow band (identical geometry/crater/face position). |
| `smoke.svg` | 0 0 64 64 | 48 | a soft round puff cloud, **white/very light grey only** (the renderer tints it with the new star colour). |

### 4.2 Weather levels (environment artist) — `biomes/<sunny|rain|wind|snow>/`
| File | viewBox | Use |
|---|---|---|
| `ground.svg` | 0 0 512 512 | **opaque**, **seamlessly tileable in x and y**: top-down lagoon **water** with soft wave/ripple lines, a few light glints, gentle darker/lighter patches (no hard features). Low contrast, mid-tone, calm. sunny = bright turquoise `#3fc6c9`-ish; rain = deeper blue-green, slightly grey; wind = teal-green with small white-cap dashes; snow = deep warm teal with faint steam-pale patches. Must not contain pink, yellow, lavender or lime marks (stars must pop) and must stay distinct from Kiko (brown + cream). |
| `edge.svg` | 0 0 512 72 | transparent, **horizontally tileable** shore strip seen from above; **bottom edge (y≈56–72) faces the water** (soft foam line); code rotates it for all 4 sides and stacks 3 rows outward. Solid enough to read as a wall. sunny = golden sand + black lava pebbles + palm fronds; rain = wet dark rocks + ferns + puddles; wind = rocky shore + bent beach grass + driftwood; snow = black rocks with snow caps + little steam vents. |
| `decor_0.svg` … `decor_3.svg` | 0 0 128 128 | transparent props on the shore margins, base at y≈112. sunny: palm tree, beach umbrella-like big leaf with a coconut pile, sand bucket-like shell pile, crab; rain: fern clump, mushroom ring under a big leaf, frog on a rock, puddle with rain rings; wind: **windsock on a pole** (decor_0, pole base at (64,112), sock pointing right — the renderer rotates/squashes it with the wind), bent palm, driftwood pile, kite stuck in a bush; snow: snowy rock pile, a snowman-ish rock stack, steam vent, a sleepy seal-pup... no — a **mountain goat kid** peeking. |

### 4.3 Particles — `particles/` (viewBox 0 0 32 32 unless stated, centred, transparent edges)
`glint.svg` (4-point sun glint, white-gold), `petal.svg` (single hibiscus petal, pink-red), `drop.svg` (**viewBox 0 0 16 48**: rain streak, pale blue-white, falling down), `ripple.svg` (thin white ring, open, for rain rings / dive rings), `leaf.svg` (small palm-leaf bit, green), `streak.svg` (**viewBox 0 0 96 16**: wispy white wind line), `snow.svg` (soft snowflake), `steam.svg` (soft white wisp), `bubble.svg`, `splash.svg` (little water splash crown, white-blue), `sparkle.svg` (4-point twinkle).

## 5. Code architecture (`game/js/`)
`rng.js` `world.js` `weather.js` `bot.js` **[mechanics]** · `storage.js` `assets.js` `audio.js` `render.js` `ui.js` `main.js` `extras.js` **[integration]**

### 5.1 `VL.World` (headless, deterministic for seed + inputs, fixed sub-steps 1/120 s)
Same API as the scaffold (see `docs/MECHANICS.md`), plus colour matching and wind:
```js
VL.CONFIG, VL.DIFFICULTY {easy, normal, hard}, VL.BIOMES = ['Sunny Beach','Rainy Lagoon','Windy Cove','Snowy Hot Spring']
const w = new VL.World({ seed, config }); w.setArena(x0,y0,x1,y1,avoid); w.reset(); w.startLevel(i);
w.setDir(dx,dy); w.setTarget(x,y|null); w.action(); w.update(dt); w.drainEvents(); w.getState();
w.state 'ready' | 'playing' | 'cleared' | 'dead';  w.level, w.biome, w.lap, w.time, w.levelTime
w.score, w.hearts, w.heartsMax, w.song, w.songTarget, w.notesTotal, w.bonks, w.flips, w.wrongs, w.colorChanges
w.color            // 0..3, Kiko's current flower colour = the star kind she may gather
w.colorLeft        // matching stars still needed before the colour changes
w.colorEvery       // = cfg.colorEvery (for the HUD dots)
w.wind  { x, y, strength }   // px/s push vector (0,0 outside the windy level); smooth, deterministic
w.hero  { x, y, heading, speed, turn, lean, jump, z, flip, dizzy, invuln, oops, frame 'idle'|'happy'|'ouch'|'jump', facing }
w.trail [{ x, y, kind, gold, z, phase, pop, worth }]       // parade, index 0 right behind Kiko
w.notes [{ id, x, y, kind, gold, t, state 'spawn'|'idle'|'loose'|'boop', life, vx, vy, z, vz, heading, recolor }]
```
**Colour matching (the twist):**
- `cfg.colors` 4 kinds; `colorEvery` (Normal 4, Easy 3, Hard 3) matching pickups per colour; `notesOnField` (Normal 4, Easy 3, Hard 4) idle stars on the water; `matchOnField` (Normal 2, Easy 2, Hard 1): the field always holds ≥ this many stars of `w.color` (spawns pick the current colour until that holds, otherwise a random **other** kind).
- Touching an idle/spawned star of **another** kind (distance < heroR + `boopPad`, smaller than the pick radius so grazing is forgiven: Normal 6, Easy 2, Hard 8) → `state 'boop'` for `boopTime` 0.9 s: it gets an impulse mostly SIDEWAYS out of her path (`boopSpeed` 150 + 60 px/s + Kiko's velocity component); the same star never boops twice until she has swum clear of it, a small hop (vz 120, g 700), slides with friction, bounces off the shore, cannot be touched again until it settles back to `idle`. Kiko: `hero.oops` = `oopsTime` 0.35 s ('ouch' frame), speed × `oopsDip` 0.8. `w.wrongs++`, score −= `wrongPoints` (0 / 0 / Hard 10, floor 0). Event `wrong {x, y, kind, id, points}`. No hearts lost. Not during a dive (z > airZ: she passes under).
- Picking a matching star: unchanged reef rules (joins the parade, song += 1, `note` event) and `colorLeft--`. When it reaches 0 (and the song is not done): new colour = rng pick among the 3 **other** kinds, `colorLeft = colorEvery`, `w.colorChanges++`, event `color {kind, prev}`. Then, if fewer than `matchOnField` idle stars have the new colour, the oldest non-matching idle stars switch kind (`recolor` = 1 → 0 over 0.5 s for a shimmer; event `recolor {id, x, y, kind}`).
- Loose stars (cut off by a bonk) can be regrabbed whatever their colour (they are already Kiko's).
- New level: `w.color` = rng pick, `colorLeft = colorEvery`, event `color {kind, prev: -1}` at `startLevel`.
- Bot: steers only to matching (or loose) stars and treats other-colour stars as obstacles with a small margin.

**Wind (Windy Cove, biome 2 only):** `w.wind` eases toward a gust target that changes every `gustEvery` 5–8 s (rng), direction any angle, strength `windPush` (Normal 24, Easy 14, Hard 34 px/s), eased with `windEase` 0.8/s so it never snaps. Kiko's position gets `wind × dt` added (her heading is not changed, so the child feels a drift, not a steering fight; the shore bounce rules still hold); idle stars drift at `windStarMul` 0.25 × wind, clamped inside the arena with the spawn edge margin and never into the avoid circles; loose/boop stars get the full wind. Event `gust {x, y, strength}` when a new gust target is picked (the renderer turns the windsock, the weather turns its leaves/streaks). Other levels: wind = (0, 0), never any gust events.

- Events: `start`, `biome`, `go`, `note`, `regrab`, `bonk`, `bounce`, `flip` (= dive), `land` (= surfaced), `flipready`, `loosegone`, `songdone`, `cleared {bonus, level}`, `dead {score}`, **`color`**, **`recolor`**, **`wrong`**, **`gust`**. (Gold events never fire with the default config.)

### 5.2 `VL.Weather` — `new VL.Weather({width,height,seed})`, `setBiome(b,{instant})`, `resize(w,h)`, `update(dt, {hero, wind})`, `burst(sprite,x,y,n)`, `particles[] {sprite,x,y,size,rot,flipX,alpha,layer:'back'|'front'}`, `ambient {tint, fog}`.
- **Sunny**: 10–14 `glint`s twinkling on the water (scale/alpha pulse, fixed positions that slowly drift, back layer), 5–7 `petal`s floating on the water surface (slow drift + gentle rotation + bob), occasional `sparkle`.
- **Rain**: `drop` streaks falling fast in 2 depth layers (front + back, slight slant, ~600–900 px/s), each drop that lands spawns a `ripple` ring that grows (size 6 → 34 px) and fades over 0.7 s (back layer). Bounded.
- **Wind**: `leaf` bits tumbling across in the wind direction (pendulum + spin, speed ∝ wind strength), `streak` wind lines sliding with the wind (alpha fades in/out), all following `env.wind` (from the world; if absent, an internal gentle wind).
- **Snow**: `snow` flakes in 3 depth layers falling slowly with sway; `steam` wisps rising from the water (slow rise, grow, fade, curl).
- Extras: Kiko leaves a `ripple` every ~0.25 s while swimming and a `splash` + 2 ripples on dive/surface (`burst`), `bubble`s while under water. `burst(sprite, x, y, n ≤ 12)` with `'splash' | 'ripple' | 'bubble' | 'sparkle' | 'smoke'` (smoke: soft puffs rising from the volcano, used on `color`). Hard cap < 160 particles, any canvas size up to 720×1600. Fixed 1/60 s steps, deterministic.
- `ambient`: sunny warm gold 0.04 / fog 0.0; rain grey-blue 0.08 / 0.05; wind teal 0.04 / 0.02; snow cool blue 0.07 / 0.06.

### 5.3 `VL.Bot` — `new VL.Bot(world, {skill, seed})`, `bot.step(dt)`; steers to the best **matching** star (loose next), avoids its parade and other-colour stars with look-ahead along its turning arc, dives when a bonk is imminent; skill < 1 adds reaction delay + aim noise. `bot.stats` (+ `wrongs`).

### 5.4 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N`; `window.VL.debug` → `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), goldNow() }` (+ `setColor(k)`).

## 6. HUD and colour feedback (integration)
- HUD: hearts · song bar (coconut cup icon + count) · **colour badge**: the current star sprite inside a round badge with `colorEvery` little dots that fill as Kiko gathers matching stars · pause · sound.
- Kiko's flower = `flower.svg` tinted with the current colour; on `color` the flower pops (scale 1.4 → 1) and Old Puff puffs a smoke ring tinted with the new colour + a short "New colour!" call-out with the star sprite (never over Kiko).
- Matching stars on the water get a soft pulsing ring in their colour (Easy: brighter + a gentle sparkle); other stars are drawn at 85 % saturation-ish (slightly dimmer, alpha 0.9) — never hidden.
- `wrong`: a "boop" sound, a little splash, the star skids. `recolor`: the star shimmers white for 0.5 s and comes out in the new colour.

## 7. Customisation slots
`hero` (Kiko, all frames; procedural bob/paddle/lean keeps it alive; the flower is still drawn on top at the anchor), `note` (the star: all stars use it, a coloured ring + pattern dot shows the kind), `bg_sunny|bg_rain|bg_wind|bg_snow` (replaces the water tile, drawn as cover over the arena; the shore border is still drawn on top). Storage prefix `kvl:`.

## 8. Performance rules / Mobile
Unchanged from the scaffold: pre-render the static background (tiles + border + decor + volcano) once per level and size, blit pixel-exact; render interpolation; pre-warm the next level in idle time; backing store capped (desktop 1920×1080, touch 3.2 MP) + adaptive quality + debounced resize. Mobile: canvas fills the screen; logical size landscape ≥ 16:9 → 540 tall (width ≤ 1280), other landscape → 960 wide, portrait → 560 wide (720 when aspect ≥ 0.6); arena = canvas − safe areas − HUD band − 28 px border; one steering finger with capture, second finger = dive, dive button ≥ 66 CSS px bottom-right on touch; `apply.py` audio patch + extras.js (Volume slider, Score Card).

## QA fixes applied (2026-12-02)
From `docs/reports/visual.md`, `functional.md` and `playtest.md`:
- **Old Puff** is drawn at 0.9 × decor size (was 1.25: the crater was above the screen) between the score and the buttons; the colour smoke drifts down over the lagoon and grows (seen from above), so it is always on screen. Narrow screens puff from the HUD badge.
- **Kiko is always drawn above her parade** on the surface (below it while diving).
- **Boop**: pushed mostly sideways (+60 px/s), `boopTime` 0.9 s, and the same star cannot boop again until Kiko has swum clear of it (repeat boops 15–27 % → 0 %).
- **Finger orbit fix** (`world.js` pointer steering): a target inside Kiko's turning circle makes her swim straight first, like the bot; `targetDead` 56 on Normal / Hard. Stalls > 15 s in 20-min endless runs: Hard 8/30 → 0.
- **Easy** (toddlers): `songTargets` 8 / 9 / 10 / 11 (was 8 / 10 / 12 / 14), `pickPad` 28. Toddler model deaths in lap 1: 39/150 → 0.
- **HUD**: plates at 0.62 opacity, bigger outlined badge dots, darker song track; the score shrinks to fit before the pause button (portrait phones).
- **Call-outs**: "New colour" pill sits just under the HUD band and shows the star; the level banner sits near the top of the water; no demo pop-ups on the title screen; banner subtitle 19 px on phones.
- **Windsock**: swings up to ±0.9 rad and fills with the gust; only drawn live where it has room (plus one on the top shore on wide screens).
- **Weather**: bigger, more opaque rain drops and snowflakes, stronger steam; less sun shimmer in Windy Cove / Snowy Hot Spring.
- **Stars**: bolder white stripes (yellow) and bigger tip caps (lime) for colour-blind players; stars drawn at 40 instead of 34 px on phones; loose stars get a dashed "grab me" ring; Kiko's flower 28 % of her size.
- **Shore decor** never cut at the screen edge. How to Play fits 16:9 desktops. Windows wrapper titles say "Kiko's Volcano Lagoon".
- **Skipped**: Hard `wrongPoints` 10 → 30 (the requirement says −10), the colour-change boop grace and the crowded-arena spawn fallback (playtest: optional), the adaptive-quality hitch (P3), the "Picture saved" toast position (P3).
