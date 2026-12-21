# Tilly's Firefly Tower — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace: **`window.TFT`**. Storage prefix **`ocp:`**. Classic scripts, no build step.
Forked from the sister game `projects/daily-game/pup-arctic-pop` (Sprocket's Aurora Pop, 2026-12-06), which was forked
from `hedgehog-moon-pop` (2026-11-21). The body-based bubble popper, renderer, mobile layer, wrapper and tests carry over.
Names were mechanically renamed (pup → `otter`, Sprocket → `tilly`, gem → `firefly`, snowball → `pumpkin`,
icehole → `cauldron`, seasons spring/summer/autumn/winter → floors **cellar/banquet/clock/belfry**; `board` keeps its code
name but is now a silver **serving tray**; `box` is now the **lantern jar**). What is new: the castle art, the **magnet
power-up** twist (ported back from `hedgehog-moon-pop`, replacing the shield), floor ambience, sounds and texts.

## 1. Lessons from bubble poppers (keep / change)
| Classic bubble / balloon popper | Tilly's Firefly Tower |
|---|---|
| Tap a bubble anywhere on screen | You **move a hero** and pop with her body: slide into low bubbles, tail-hop for high ones |
| Bubbles rise at constant speed | **Buoyancy + drag** → soft terminal rise, sway, squash-wobble of the film; the magnet bends the paths |
| Every pop is worth the same | **Height tiers** (low ×1, mid ×2, sky ×3) + **air chain** (each air pop bounces you up) + streak multiplier |
| Missing a bubble = lose a life | An escaped bubble only ends the streak; only a **pumpkin bonk** costs a heart |
| Power-ups clear the screen | **Magnet bubble** (the twist): for 7 s nearby bubbles curve in toward Tilly (field ring, spark lines, HUD timer ring) |
| Same feel every level | **Floors of the tower**: cellar (calm) → banquet hall (more cauldrons) → clockwork attic (more pumpkins) → moonlit belfry (glowing bubbles, busiest) |

Fantasy: **a happy little otter sledding on a silver tray through a cosy old castle, popping bubbles to bring the fireflies home.**

## 2. Screen & coordinates (unchanged from the sister game)
- Logical **960 × 540**, letter-boxed (mobile: extended, §8); y down; px; seconds. Static scene per floor.
- **HUD band** y 0–64: hearts top-left, score + streak top-centre, lantern jar + **magnet timer ring** top-right under the HUD buttons.
- **Floor** (slide surface): flat at **y = 492** (`cfg.floorY`). Ground art top edge 486–498.
- **Escape line** y = 60 (`cfg.escapeY`).
- **Tilly**: body centre `(otter.x, otter.y)`; on the floor `otter.y = 446` (`cfg.otterRestY`). x in the play range (default 60 … 900).
- **Tray** (`board.svg`): drawn under Tilly, deck centre `(otter.x, otter.y + 38)`; in the air it trails her and flips.
- **Vents** = cauldrons at `w.vents[i].x`; bubbles emerge at `(vent.x, 470)`.
- Draw order: sky → far → haze → back particles → ground → cauldrons → pumpkin warning rings → bubbles (firefly / magnet,
  then film) → magnet field ring → tray → Tilly → magnet over her head → falling pumpkins → front particles → fx → HUD.

## 3. Art style guide (ALL art agents)
Original hand-written SVG only, from generator scripts (`tools/art-characters/gen.js`, `tools/art-environment/gen.js`; Node,
writing files). Web research for inspiration only; never copy or trace; no known characters, brands or film/game castles.
- Flat cartoon, rounded shapes, big friendly eyes, **one-step cel shading + one highlight**.
- Outline ≈ 3 px at drawn size, in a dark tone of the fill (never pure black). Round joins and caps.
- No `<text>`, fonts, `<script>`, `<image>`, external refs, or filters beyond a tiny blur. `width`/`height` = viewBox. Transparent background unless stated.
- **Haunted-but-cute = cosy, never scary**: no skulls, no bones, no blood, no sharp teeth, no scary ghosts, no spiders with
  fangs. Cobwebs are soft and pale, bats are tiny round friendly ones, candles glow warmly. Pumpkins are sleepy-cute
  (closed sleepy eyes, rosy cheeks, a tiny "z" path); a bonk is "dizzy" (swirly eyes, stars).
- **Tilly** (otter): warm **chocolate-brown** fur (#8a5636 family, outline #4a2a18) with a **cream face, muzzle and belly**
  (#f6e2c4), a small round head with tiny round ears, big round dark eyes with white glints, a dark-brown button nose,
  three little whisker lines per side, rosy cheek dots, short arms with paws, a thick **tapered otter tail**, and a little
  **berry-red cape** (#d8435a, outline #7a1f2e) tied at the neck with a gold clasp (the cape puffs up in the jump pose to
  justify the floaty fall). She must read clearly against warm amber stone AND deep-plum night → brown body + cream face +
  red cape + dark outline.
- **Tray** (`board.svg`): side-view silver serving tray used like a sled: a shallow tray with a raised rim and two little
  curled handles, light steel-blue-silver (#c9d3e0) with a white highlight stripe and a darker rim (#6f7c90). No wheels.
- **Fireflies** (3 glow colours): a cute round little firefly seen from the side: dark plum head and wings outline, tiny
  antennae, two small translucent wings, and a big **glowing round tail-light** in **gold** (#ffd84a), **mint** (#6ef0b0) or
  **rose** (#ff8fc8) with a soft glow halo (radial gradient OK); same shape, only the glow colour differs; tiny happy face
  allowed (dot eyes, small smile).
- **Bubble film**: keep the sister game's bubble (almost transparent, white rim with iridescent pink→cyan→lemon edge, big
  curved highlight, faint darker outer line #5b6aa0 at 35 %), so it reads on warm stone AND deep night.
- **Magnet**: a red horseshoe magnet (#e0453a, outline #7a1c16), opening down, silver tips (#dfe6ee), 2 small spark lines.
- **Pumpkin**: a small round orange pumpkin (#f08a2c, ribs in #d36a1a, outline #7a3a10) with a curly green stem and a leaf,
  sleepy face. Must contrast with every floor: give it the dark outline; the renderer adds a soft halo.
- **Cauldron** (`cauldron.svg`): a little round copper cauldron (#c87a4a, rim #e9a874, outline #5e3018) on three stubby
  feet, seen from the side-front, with a lilac-violet bubbly brew (#a98ad8) at the mouth and one small light ripple;
  **mouth centre (60,16)**. Neutral enough that a slight per-floor tint works.
- Backgrounds: lower saturation and contrast in the play band (y 250–480) so Tilly, bubbles and pumpkins always win. Avoid
  large flat chocolate-brown, berry-red or pumpkin-orange areas right in the play band (the pumpkin must stand out). Nothing
  in the backgrounds may look like a bubble, a firefly or a pumpkin (no round glowing orbs in the play band; candle flames
  are small and teardrop-shaped, the moon sits high and is partly behind clouds).

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Characters & items (character artist)
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `tilly_skate.svg`, `tilly_push.svg`, `tilly_jump.svg`, `tilly_happy.svg`, `tilly_bonk.svg` | 0 0 120 100 | 96 × 80 | body centre **(60, 54)**, **feet line y = 94** (sits/stands on the tray). Side view facing **right** (renderer mirrors). Same body geometry in all frames; only eyes/mouth/ears/arms/tail/cape change. skate = calm smile, crouched on the tray like a sledder, paws forward, cape flowing back; push = back (left) foot lowered to y ≈ 100 pushing off; jump = excited open smile, arms up, tail out, **cape puffed up like a little parachute**; happy = ^^ eyes, big smile, paws up; bonk = swirly eyes, wobbly mouth, ears flat, cape drooped. |
| `tilly_ball.svg` | 0 0 100 100 | 76 | centre (50,50): Tilly **curled into a round ball** (otter curled up asleep-style, tail wrapped around, cape around her, face peeking with one happy eye + nose so she is recognisable). The renderer spins it. |
| `board.svg` | 0 0 120 40 | 96 × 32 | side-view silver serving tray, deck top centre **(60, 10)**, rim + curled handles at both ends, bottom edge ≈ y 20. |
| `bubble.svg` | 0 0 80 80 | 60 | keep the sister game's bubble (already good); you may refine. |
| `firefly_gold.svg`, `firefly_mint.svg`, `firefly_rose.svg` | 0 0 48 48 | 36 | centre (24, 26). Drawn inside the bubble. |
| `magnet.svg` | 0 0 48 48 | 34 | centre (24,24). Drawn inside the magnet bubble, above Tilly's head while active, and as the HUD magnet icon. |
| `pumpkin.svg`, `pumpkin_2.svg` | 0 0 56 56 | 40 (drawn 50) | centre (28,30). Sleepy-cute; frame 2 = different eyelid / tiny "z". |
| `cauldron.svg` | 0 0 120 40 | 96 × 32 | mouth centre (60, 16); bottom edge (feet) ≈ y 34 sits on the floor line (drawn at floor y − 22). |
| `heart_full.svg`, `heart_empty.svg` | 0 0 48 48 | 28 | HUD (a red heart with a small highlight). |
| `box.svg` | 0 0 64 56 | 46 × 40 | **lantern jar**: a small glass jar lantern with a brass lid and handle, a few glowing firefly dots inside; code draws a fill bar beside it. |
| `jump.svg` | 0 0 48 48 | 28 | touch jump button icon: chunky up-arrow (cream on transparent, dark outline). |
| `icon.svg` | 0 0 256 256 | app icon | Tilly's head + a glowing firefly bubble on a round deep-plum badge with a castle-tower silhouette, a crescent moon and a few stars; readable at 32 px; opaque full-bleed background. |
| `shield.svg` | — | — | **delete** (the shield is gone). |

### 4.2 Floors (environment artist) — `zones/<cellar|banquet|clock|belfry>/`
| File | viewBox | Use |
|---|---|---|
| `sky.svg` | 0 0 960 540 | **opaque** back wall / sky. cellar = warm amber-brown stone vaults (big soft arches, mortar lines very subtle), darker at the top corners; banquet = deep red-wine walls with tall gold-trimmed windows showing a dusky blue evening and hanging red-and-gold banners high up; clock = teal-plum attic with slanted wooden beams and a round attic window high up; belfry = deep plum-navy night sky with stars, a big pale moon high (y < 150, partly behind a cloud) seen between stone arches/pillars at the sides. Keep y 250–480 calm and mid-toned. |
| `far.svg` | 0 0 960 540 | transparent: distant props, low contrast, bottoms resting behind the floor (y ≈ 495). cellar: barrels, shelves of jars, a few small candles (teardrop flames) on ledges, soft pale cobwebs in the upper corners, a little mouse hole; banquet: a long party table with a cloth, cake stands and goblets far back, a big candle chandelier hanging at the top (y < 200), suits of armour? **no** (no armour) → tall candelabras; clock: big brass gears on the back wall, a tall grandfather clock with a pendulum, stacked trunks and a rocking horse, a pigeon nest on a beam; belfry: a big friendly bronze bell hanging from a beam at the top centre-right (y < 230), stone railings, snowy rooftops and tiny far towers with warm windows below. Nothing that looks like a bubble, firefly or pumpkin. |
| `haze.svg` | 0 0 960 220 | transparent, **horizontally tileable** strip drawn at y 140 drifting 6 px/s: cellar candle-smoke mist; banquet soft warm light shafts; clock dusty light shafts (diagonal); belfry thin moonlit cloud wisps. No outlines, low alpha. |
| `ground.svg` | 0 0 960 540 | transparent above the floor: **flat top edge y 488–494** with a lighter lip line and a darker under-line; texture BELOW y 500 only, bottom fills to 540. cellar: big worn flagstones (warm grey-brown); banquet: polished red-and-cream checker tiles with a gold runner edge; clock: wooden planks (honey-teal cast) with nail dots; belfry: snowy stone with a thin snow layer and sparkles. |

`zones/palette.json` = `{ "cellar": { "banner", "accent", "hud", "sky", "skyTop", "tint" }, "banquet": {…}, "clock": {…}, "belfry": {…} }` (banner colour, accent, HUD pill background that reads on that wall, average wall colour for the letterbox fill, top-of-wall colour for extending upward in portrait, cauldron tint).

### 4.3 Particles — `particles/` (viewBox 0 0 32 32, centred, soft transparent edges)
Same file names as the sister game, new looks: `sparkle` (4-point twinkle, warm gold-white), `twinkle` (small star glint),
`dust` (soft stone-dust puff, warm grey), `droplet` (iridescent bubble droplet), `mote` (soft glowing candle mote, warm),
`shoot` (shooting-star streak pointing right), `spark` (magnet spark, red-white), `star` (yellow dizzy star), `crumb`
(pumpkin seed, cream), `flake` (6-armed snowflake, belfry), `leaf` (a small soft grey-white **feather**, clock attic),
`fluff` (a soft pale **dust bunny / cobweb wisp**, cellar), `bird` (a tiny round friendly **bat** gliding right, wings up,
32×20 look, plum with a cream face), `drip` (small water drip, cellar).

## 5. Code architecture (`game/js/`)
`rng.js` `world.js` `weather.js` `bot.js` **[mechanics]** · `storage.js` `assets.js` `audio.js` `render.js` `ui.js` `main.js` `extras.js` **[integration]**

### 5.1 `TFT.World` (headless, deterministic; fixed sub-steps 1/120 s)
API as in the sister game (`reset/startLevel/levelInfo/setMove/setTarget/setPlayRange/action/update/drainEvents/snapshot`),
`TFT.CONFIG`, `TFT.DIFFICULTY`, `TFT.ZONES = ['cellar','banquet','clock','belfry']`.
State: `w.state, level, zone, lap, time, levelTime, score, hearts, heartsMax, combo, mult, bestCombo, chain, bestChain,
box, boxTarget, popsTotal, fireflies, airPops, skyPops, bonks, escaped, magnets, vents[], otter{…}, items[]` (`otter` has the
fields `x, y, vx, vy, air, lift, tilt, face, frame, spin, curl, invuln, squash, board{x,y,rot}, wheel`, plus `_px/_py`).
Items: `kind` **'firefly' | 'magnet' | 'pumpkin'**; firefly `color` 0 gold | 1 mint | 2 rose.

**Removed:** the shield (`w.shield`, `shieldsEarned/Used`, events `shield/shieldbonus/shieldpop/shieldcount`, shield CONFIG
keys, shield absorb in the bonk code, `getState().shield`).

**New — magnet power-up (the twist)**, ported from `hedgehog-moon-pop/game/js/world.js` (read it) and tuned here:
```js
w.magnet = { t: 0 /*s left, 0 = off*/, dur: 7 /*s, for the HUD ring*/, r: 300 /*pull radius px*/ }
w.magnets   // run stat: magnet bubbles popped
```
- A **magnet bubble** (item kind `'magnet'`, rises from a cauldron like a firefly bubble, same film, a magnet inside) appears
  first after `magnetFirst` ≈ 12 s of play on level 1, then every `magnetEvery` ≈ [22, 28] s of play; never two alive, never
  while one is active, never when the jar is nearly full.
- Pop → `magnet.t = magnet.dur = magnetDur` (Normal 7 s, Easy 9 s, Hard 6 s), event `magnet {dur, x, y}`; it counts for the
  streak but not for the jar. An escaped magnet bubble does not reset the streak. `magnetend` when it runs out.
- While on, each rising firefly bubble within `magnetR` is pulled toward Tilly's body centre: accel ≈ 520 px/s² ×
  (1 − d/R)^0.5 toward her, plus extra drag (`magnetDrag`) and a speed cap so they **curve in smoothly and arrive slowly**
  (no slingshot, no orbiting). Bubbles above her sink toward her. Pulled bubbles keep their film wobble.
- The magnet ends at level clear and on `reset()`; it does NOT carry to the next floor.
- Pumpkins are NOT pulled.

**Events:** `start`, `zone`, `puff`, `emerge`, `pop {… kind:'firefly'|'magnet' …}`, `multup`, `chain`, `escape`,
`pumpkinwarn`, `bonk`, `pumpkinland`, `jump`, `land`, `boxfull`, `cleared`, `heal`, `dead`, **`magnet`**, **`magnetend`**.

**Feel** (numbers stay as tuned in the sister game unless the mechanics engineer has a reason): tail-hop jump (apex 200 px,
air 1.4 s — the puffed cape justifies the floaty fall), sliding on a polished floor (low friction), bubble buoyancy/drag/sway,
tiers (y > 360 ×1, 240–360 ×2, ≤ 240 ×3), air chain, streak ×2 at 8 / ×3 at 20, jar targets 20/24/26/28. Pumpkins keep the
snowball's fair-aiming rules (always avoidable, warning ring, ≥ 1.3 s fall) but tumble: a slow end-over-end spin and a soft
squash on landing, then roll a little and fade. Level 1 (cellar) on Normal must be very winnable for a 6-year-old just
sliding; Easy for a 4-year-old. Because the shield is gone, re-check that Normal is not harder than the sister game
(the playtest found the shield absorbed most hits there; the pumpkin ramp may need to be gentler than the snowball one).

### 5.2 `TFT.Weather` — same API (`setZone`, `update`, `burst`, `wheels`, `particles[]`, `ambient {tint, glow}`)
Floor ambience (deterministic, bounded < 180 particles). The particle sprite names stay; their art changes (§4.3):
- **cellar**: drifting dust-bunny `fluff` (slow, sideways drift, gentle bob), an occasional `drip` from the vault falling
  with gravity, warm candle `mote`s. glow 0.3.
- **banquet**: warm `sparkle` glints under the chandelier (y 60–200), `mote`s, a tiny friendly `bird` (= bat) gliding across
  the top every ~8 s (y 70–200, slight sine bob). glow 0.2.
- **clock**: drifting `leaf` (= feather) with pendulum/tumble flutter (sideways sway, rotation follows the sway, slow fall,
  some reach the floor and fade), dust `mote`s in the light shafts. glow 0.4.
- **belfry**: `flake` snow in **two depth layers** (back: small, slow, faint; front: bigger, faster, few), twinkling
  `twinkle` stars high, a shooting star every 4–6 s, glowing motes. glow 1.
- Bursts: `'pop'` (droplets inheriting the bubble's velocity), `'sparkle'`, `'twinkle'`, `'dust'` (floor dust from the tray /
  landing), `'star'` (dizzy), `'spark'` (magnet sparks: red-white, outward ring), `'confetti'`, `'crumb'` (pumpkin seeds that
  bounce on the floor when a pumpkin lands). Tray dust spray when sliding fast (`wheels`).
- **New:** `w.magnet.t > 0` → the weather (or renderer) emits a few `spark`s along curved lines from pulled bubbles toward
  Tilly (bounded: ≤ 12 alive). Expose `weather.magnetSparks(world, dt)` or do it inside `update(dt, world)` — document which.

### 5.3 `TFT.Bot` — the bot predicts bubbles including the magnet pull, goes for magnet bubbles (a high-value plan), dodges
pumpkin rings; skill < 1 adds reaction delay + aim noise. Skill 1 clears the first loop on Normal; the title demo uses 0.8.

### 5.4 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`;
`window.TFT.debug` → `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill),
setAutoRestart(on), gotoLevel(i), giveMagnet() }`. `getState()` includes `magnet: {t, dur}` and `magnets`. Test-URL runs
don't save best scores unless `?savebest=1`.

## 6. Customisation slots
`hero` (Tilly, all frames), `firefly` (all three colours use it as a round sticker inside the bubble), `pumpkin` (both
frames), `bg_cellar|bg_banquet|bg_clock|bg_belfry` (replaces sky + far + haze; the floor stays).

## 7. Performance rules — as in the sister game (pixel-exact layer blits, interpolation, pre-warm next zone, capped backing store + adaptive quality, debounced resize).

## 8. Mobile (iPhone / iPad) — unchanged layer from the sister game (extended layout, safe areas, play range, Pointer Events, second-finger jump, quick-tap jump, iOS audio unlock, kid-proofing, manifest + icons).

## 9. Floor names (UI)
| zone | name | short | Get Ready hint |
|---|---|---|---|
| cellar | Floor 1 · Candle Cellar | Cellar | Slide into the bubbles to pop them! |
| banquet | Floor 2 · Banquet Hall | Hall | Pop a magnet bubble: bubbles fly to you! |
| clock | Floor 3 · Clockwork Attic | Attic | Jump! High pops score ×2, sky pops ×3 |
| belfry | Floor 4 · Moonlit Belfry | Belfry | Watch out for sleepy pumpkins! |
Between floors the banner says "Up the stairs!" during the crossfade.
