# Sprocket's Aurora Pop — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace: **`window.AP`**. Storage prefix **`pap:`**. Classic scripts, no build step.
Forked from the sister game `projects/daily-game/hedgehog-moon-pop` (Bristle's Moon Pop, 2026-11-21): the body-based bubble
popper, renderer, mobile layer, wrapper and tests carry over. Names were mechanically renamed (hog → `pup`, cupcake → `gem`,
pebble → `snowball`, crater → `icehole`, zones dawn/noon/sunset/night → **spring/summer/autumn/winter**). What is new:
the arctic + four-seasons art, the **shield bubble** twist (replacing the magnet), seasonal weather, sounds and texts.

## 1. Lessons from bubble poppers (keep / change)
| Classic bubble / balloon popper | Sprocket's Aurora Pop |
|---|---|
| Tap a bubble anywhere on screen | You **move a hero** and pop with his body: slide into low bubbles, spring-jump for high ones |
| Bubbles rise at constant speed | **Buoyancy + drag** → soft terminal rise, sway, squash-wobble of the film |
| Every pop is worth the same | **Height tiers** (low ×1, mid ×2, sky ×3) + **air chain** (each air pop bounces you up) + streak multiplier |
| Missing a bubble = lose a life | An escaped bubble only ends the streak; only a **snowball bonk** costs a heart |
| Random power-ups | **Shield bubble** (the twist): every 10th gem wraps Sprocket in a shield that absorbs one bonk — steady play earns safety |
| Same feel every level | **Four seasons**: spring (calm) → summer (more holes) → autumn (more snowballs) → winter (glowing bubbles, busiest) |

Fantasy: **a happy robot pup boinging across the sea ice, popping bubbles full of sparkly gems under the northern lights.**

## 2. Screen & coordinates (unchanged from the sister game)
- Logical **960 × 540**, letter-boxed (mobile: extended, §8); y down; px; seconds. Static scene.
- **HUD band** y 0–64: hearts + shield meter top-left, score + streak top-centre, gem crate top-right under the HUD buttons.
- **Ice floor** (slide surface): flat at **y = 492** (`cfg.floorY`). Ground art top edge 486–498.
- **Escape line** y = 60 (`cfg.escapeY`).
- **Sprocket**: body centre `(pup.x, pup.y)`; on the floor `pup.y = 446` (`cfg.pupRestY`). x in the play range (default 60 … 900).
- **Snowboard** (`board.svg`): drawn under Sprocket, deck centre `(pup.x, pup.y + 38)`; in the air it trails him and kick-flips.
- **Vents** = ice holes at `w.vents[i].x`; bubbles emerge at `(vent.x, 470)`.
- Draw order: sky → far → haze (mist / aurora strip) → back particles → ground → ice holes → snowball shadow rings → bubbles
  (gem, then film) → board → Sprocket → **shield film around Sprocket** → falling snowballs → front particles → fx → HUD.

## 3. Art style guide (ALL art agents)
Original hand-written SVG only, from generator scripts (`tools/art-characters/gen.js`, `tools/art-environment/gen.js`; Node,
writing files). Web research for inspiration only; never copy or trace; no known characters or brands (Sprocket must not
resemble any famous robot dog from films/toys/games).
- Flat cartoon, rounded shapes, big friendly eyes, **one-step cel shading + one highlight**.
- Outline ≈ 3 px at drawn size, in a dark tone of the fill (never pure black). Round joins and caps.
- No `<text>`, fonts, `<script>`, `<image>`, external refs, or filters beyond a tiny blur. `width`/`height` = viewBox. Transparent background unless stated.
- Kid-friendly: nothing scary. Snowballs are sleepy-cute (closed sleepy eyes, rosy cheeks, maybe a tiny "z" path); a bonk is "dizzy" (swirly eyes, stars).
- **Sprocket** (robot pup): warm **tangerine-orange** body panels (#f08a3c family) with cream belly/face plate (#fff1dc), round
  head with a friendly face: cream muzzle, big round dark eyes with white glints,
  small dark nose, rosy cheek dots. **Floppy metal ears** in teal (#2fb5a8 family) with rivet dots, a short **antenna with a
  red bulb** on the head, a **propeller tail** (two teal blades on a little hub; the code spins it in the 'ball'/air pose, so
  draw it neutral), stubby legs with spring coils (visible on 'jump'), a little teal knitted **scarf**. He must read clearly
  against white snow AND deep-blue night → orange body + dark outline (#7a3a14).
- **Snowboard** (`board.svg`): side-view snowboard, berry-red (#d8435a) with a white stripe, raised tips, no wheels.
- **Gems** (3 colours): faceted cut gems (round brilliant seen from the side / a chubby shield cut) — **ice blue** (#5cc8ff),
  **mint** (#46d9a0), **pink** (#ff7ab8); same shape, only colour differs; one white facet highlight + 2 tiny sparkles; no faces.
- **Bubble film**: as in the sister game: almost transparent, white rim with iridescent (pink→cyan→lemon) edge, big curved
  highlight, faint darker outer line (#5b6aa0 at 35 %) so it reads on white snow and dark night.
- **Snowball**: white-blue round snowball with soft blue shading (#c9dcf2), sleepy face. Must contrast with the sky: give it a
  clear blue-grey outline (#6d86a8).
- **Ice hole** (`icehole.svg`): a round dark-teal water hole in the ice seen from the side-front: snowy raised rim, dark water inside with a light ripple, mouth centre (60,16).
- Backgrounds: lower saturation and contrast in the play band (y 250–480) so Sprocket, bubbles and snowballs always win. Avoid
  large flat orange, pure white or snowball-blue areas right in the play band (the snowball must stand out; the ice floor can be pale but give it a blue/lilac cast and a darker lip line).

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Characters & items (character artist)
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `sprocket_skate.svg`, `sprocket_push.svg`, `sprocket_jump.svg`, `sprocket_happy.svg`, `sprocket_bonk.svg` | 0 0 120 100 | 96 × 80 | body centre **(60, 54)**, **feet line y = 94** (stands on the board). Side view facing **right** (renderer mirrors). Same body geometry in all frames; only eyes/mouth/ears/legs/tail change. skate = calm smile, feet on the board, knees bent like a snowboarder; push = back (left) leg lowered to y ≈ 100; jump = excited open smile, legs stretched with spring coils showing, ears up; happy = ^^ eyes, big smile, tail up; bonk = swirly eyes, wobbly mouth, ears flopped. |
| `sprocket_ball.svg` | 0 0 100 100 | 76 | centre (50,50): Sprocket **tucked into a round ball** (curled up like a sleeping pup / armadillo-bot: back panels outside, ears wrapped around, face peeking with one happy eye + nose so he is recognisable). The renderer spins it. |
| `board.svg` | 0 0 120 40 | 96 × 32 | side-view snowboard, deck top centre **(60, 10)**, upturned tips, bottom edge ≈ y 20 (no wheels). |
| `bubble.svg` | 0 0 80 80 | 60 | keep the sister game's bubble (already good); you may refine. Also drawn 2× larger around Sprocket as his **shield**. |
| `gem_blue.svg`, `gem_mint.svg`, `gem_pink.svg` | 0 0 48 48 | 36 | centre (24, 26). |
| `shield.svg` | 0 0 48 48 | 28 | HUD icon of the shield: a round iridescent bubble with a small white paw-print / star inside. |
| `snowball.svg`, `snowball_2.svg` | 0 0 56 56 | 40 | centre (28,28). Sleepy-cute; frame 2 = different eyelid / tiny "z". |
| `icehole.svg` | 0 0 120 40 | 96 × 32 | mouth centre (60, 16); bottom edge ≈ y 34 sits on the floor line (drawn at floor y − 22). Neutral (renderer tints a little per season). |
| `heart_full.svg`, `heart_empty.svg` | 0 0 48 48 | 28 | HUD (a red heart with a small rivet/bolt highlight is fine). |
| `box.svg` | 0 0 64 56 | 46 × 40 | **gem crate**: a small open wooden/blue sled-crate with a gem peeking out; code draws a fill bar beside it. |
| `jump.svg` | 0 0 48 48 | 28 | touch jump button icon: chunky up-arrow + spring coil. |
| `icon.svg` | 0 0 256 256 | app icon | Sprocket's head + a gem bubble on a round deep-blue badge with a green-violet aurora ribbon and stars; readable at 32 px; opaque full-bleed background allowed. |

### 4.2 Seasons (environment artist) — `zones/<spring|summer|autumn|winter>/`
| File | viewBox | Use |
|---|---|---|
| `sky.svg` | 0 0 960 540 | **opaque** sky. spring = pale mint-blue → soft cream, a few puffy clouds; summer = golden-peach low **midnight sun** near the horizon, light blue above, glittering; autumn = pink-peach → lavender, soft clouds; winter = deep navy with stars and **aurora ribbons** (green → violet curtains, original shapes) high up. Keep y 250–480 calm and mid-toned. |
| `far.svg` | 0 0 960 540 | transparent: distant icebergs / snowy hills / tundra ridges, low contrast. spring: melting floes, rocks with tiny purple saxifrage flowers, icicles on an ice cliff edge; summer: blue icebergs on a glittering sea strip; autumn: orange-red tundra hills, a few small rocks; winter: snowy hills, a little igloo with a warm glowing door, blue shadows. Bottoms rest behind the floor (y ≈ 495). Nothing that looks like a bubble, gem or snowball. |
| `haze.svg` | 0 0 960 220 | transparent, **horizontally tileable** strip drawn at y 140 drifting 6 px/s: spring/autumn soft mist, summer thin cloud wisps, **winter an aurora ribbon** (soft green/violet bands, low alpha). No outlines. |
| `ground.svg` | 0 0 960 540 | transparent above the floor: the sea ice, **flat top edge y 488–494** with a slightly lighter lip line and a darker under-line; snow/ice texture and cracks BELOW y 500 only, bottom fills to 540. spring: thin ice with melt puddles, blue-green; summer: bright white-blue with blue cracks; autumn: ice with fallen orange leaves at the very bottom; winter: blue-lilac snow with sparkles. |

`zones/palette.json` = `{ "spring": { "banner", "accent", "hud", "sky", "skyTop", "tint" }, "summer": {…}, "autumn": {…}, "winter": {…} }` (banner colour, accent, HUD pill background that reads on that sky, average sky colour for the letterbox fill, top-of-sky colour for extending upward in portrait, ice-hole tint).

### 4.3 Particles — `particles/` (viewBox 0 0 32 32, centred, soft transparent edges)
`sparkle` (4-point twinkle), `twinkle` (small star glint), `dust` (snow-powder puff, white-blue), `droplet` (iridescent bubble droplet), `mote` (soft glowing mote), `shoot` (shooting-star streak pointing right), `spark` (shield spark, cyan-white), `star` (yellow dizzy star), `crumb` (ice chip, pale blue faceted shard), **new:** `flake` (6-armed snowflake), `leaf` (small orange-red tundra leaf), `fluff` (cotton-grass seed fluff, white with a tiny stem), `bird` (a tiny friendly bird silhouette-ish gliding to the right, wings up; 32×20 look), `drip` (small water drip).

## 5. Code architecture (`game/js/`)
`rng.js` `world.js` `weather.js` `bot.js` **[mechanics]** · `storage.js` `assets.js` `audio.js` `render.js` `ui.js` `main.js` `extras.js` **[integration]**

### 5.1 `AP.World` (headless, deterministic; fixed sub-steps 1/120 s)
API as in the sister game (`reset/startLevel/levelInfo/setMove/setTarget/setPlayRange/action/update/drainEvents/snapshot`),
`AP.CONFIG`, `AP.DIFFICULTY`, `AP.ZONES = ['spring','summer','autumn','winter']`.
State: `w.state, level, zone, lap, time, levelTime, score, hearts, heartsMax, combo, mult, bestCombo, chain, bestChain,
box, boxTarget, popsTotal, gems, airPops, skyPops, bonks, escaped, vents[], pup{…}, items[]` (as before; `pup` has the
fields `hog` had: `x, y, vx, vy, air, lift, tilt, face, frame, spin, curl, invuln, squash, board{x,y,rot}, wheel`, plus `_px/_py`).
Items: `kind` **'gem' | 'snowball'** (no more 'magnet'); gem `color` 0 blue | 1 mint | 2 pink.

**Removed:** the magnet bubble, `w.magnet`, `w.magnets`, events `magnet`/`magnetend`, magnet CONFIG keys, magnet pull in `_stepItems`.

**New — shield (the twist):**
```js
w.shield = { on: false, t: 0 /*s since raised, for the pop-in animation*/, count: 0 /*gems toward the next shield, 0..every-1*/,
             every: 10 /*cfg.shieldEvery*/, hit: 0 /*s since the last absorb, 0 = none (for the pop animation)*/ }
w.shieldsEarned, w.shieldsUsed   // run stats
```
- Every popped **gem** adds 1 to `shield.count` (escapes do not reset it; bonks do not reset it). When it reaches
  `shieldEvery` (Normal 10, Easy 8, Hard 14) → count = 0 and: if no shield → `shield.on = true`, event `shield {x, y}`;
  if already shielded → +50 × mult bonus, event `shieldbonus {x, y, points}`.
- While shielded, a snowball hit does NOT cost a heart, does not reset the streak, does not show 'bonk': the shield pops →
  `shield.on = false`, event `shieldpop {x, y}`, invuln 1.0 s (no blink needed; renderer shows the pop), a softer knock-back
  (60 % of the bonk's), the snowball bounces off and turns harmless.
- The shield persists across levels (and through 'cleared'). `reset()` clears it and the count.
- After the playtest: on Normal/Hard the count resets to 0 when the shield absorbs a hit (`shieldResetOnUse`; Easy keeps its count).
- Shield radius for drawing only: `cfg.shieldR` 48 px (the pop test radius is unchanged).

**Events:** `start`, `zone`, `puff`, `emerge`, `pop {… kind:'gem' …}`, `multup`, `chain`, `escape`, `snowballwarn`, `bonk`,
`snowballland`, `jump`, `land`, `boxfull`, `cleared`, `heal`, `dead`, **`shield`**, **`shieldbonus`**, **`shieldpop`**
(+ `shieldcount {count}` after every gem pop, for the HUD tick).

**Feel** (numbers stay as tuned in the sister game unless the mechanics engineer has a reason): spring-leg jump (apex 200 px,
air 1.4 s — the propeller tail justifies the floaty fall), sliding on ice (low friction), bubble buoyancy/drag/sway, tiers
(y > 360 ×1, 240–360 ×2, ≤ 240 ×3), air chain, streak ×2 at 8 / ×3 at 20, box targets 20/24/26/28. Snowballs replace pebbles
with the same fair-aiming rules (always avoidable, shadow ring, ≥ 1.3 s fall). Level 1 (spring) on Normal must be very
winnable for a 6-year-old just sliding; Easy for a 4-year-old.

### 5.2 `AP.Weather` — same API (`setZone`, `update`, `burst`, `wheels`, `particles[]`, `ambient {tint, glow}`)
Seasonal ambience (all deterministic, bounded < 180 particles):
- **spring**: drifting cotton-grass `fluff` (slow, sideways drift, gentle bob), occasional `drip` from the top area falling with gravity, a few `mote`s. glow 0.1.
- **summer**: glittering `sparkle` glints low over the sea band (y 380–470), `mote`s, a `bird` gliding across the sky every ~8 s (y 70–200, slight sine bob, wing flap is a scale-y wobble the renderer may ignore). glow 0.
- **autumn**: tumbling `leaf`s (pendulum/tumble flutter: sideways sway with rotation that follows the sway, slow fall, some reach the floor and fade), a few early `flake`s. glow 0.3.
- **winter**: `flake` snow in **two depth layers** (back: small, slow, faint; front: bigger, faster, few), twinkling `twinkle` stars high, a shooting star every 4–6 s, glowing motes. glow 1.
- Bursts: `'pop'` (droplets inheriting the bubble's velocity), `'sparkle'`, `'twinkle'`, `'dust'` (snow powder from the board / landing), `'star'` (dizzy), `'spark'` (shield sparks: cyan-white, outward ring), `'confetti'`, `'crumb'` (ice chips that bounce on the floor). Board snow spray when sliding fast (`wheels`).

### 5.3 `AP.Bot` — as before minus magnet logic. It does not need to plan for the shield (it may take slightly more risk while shielded — optional).

### 5.4 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`; `window.AP.debug` → `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i) }`. `getState()` includes `shield: {on, count}`. Test-URL runs don't save best scores unless `?savebest=1`.

## 6. Customisation slots
`hero` (Sprocket, all frames), `gem` (all three colours use it as a round sticker inside the bubble), `snowball` (both frames), `bg_spring|bg_summer|bg_autumn|bg_winter` (replaces sky + far + haze; the floor stays).

## 7. Performance rules — as in the sister game (pixel-exact layer blits, interpolation, pre-warm next zone, capped backing store + adaptive quality, debounced resize).

## 8. Mobile (iPhone / iPad) — unchanged layer from the sister game (extended layout, safe areas, play range, Pointer Events, second-finger jump, quick-tap jump, iOS audio unlock, kid-proofing, manifest + icons).

## 9. Season names (UI)
| zone | name | short | Get Ready hint |
|---|---|---|---|
| spring | Spring Thaw | Spring | Slide into the bubbles to pop them! |
| summer | Midnight-Sun Summer | Summer | Jump! High pops score ×2, sky pops ×3 |
| autumn | Autumn Tundra | Autumn | Watch out for sleepy snowballs! |
| winter | Polar Night | Winter | Every 10th gem gives you a shield bubble! |
