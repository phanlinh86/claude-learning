# Suki's Cupcake Reef — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace `window.SR`. Storage prefix `scr:`. Exe `SukisCupcakeReef.exe`, port 47711 (fallbacks
47721/47731/47741). Forked from `../fox-dino-run/` (Tansy's Dino Egg Dash, the newest lane runner): same projection, lane spring, input,
jump physics, light layer and mobile layer. **The visibility twist is removed (vis is a constant 36 u everywhere, no haze); the
light/lantern machinery stays as ambience (dimmer sunset, cosy night with Suki's pearl head-lamp). The new twist is the magnet
power-up.** Eggs were renamed to cakes everywhere in code (`cake` kind, `cake` event, `stats.cakes`, `world.cakes`).

Fantasy in one sentence: **it must FEEL like a happy little panda swimming down a sunny reef road — zip between lanes, float over the
logs, and grab the magnet so a whole swirl of cupcakes comes spinning in to you.**

## 1. Lessons from lane runners (keep / change)
| Reference idea (Subway Surfers, Temple Run) | Keep | Change for us |
|---|---|---|
| Hero seen from behind, runs into the screen | ✔ | pseudo-3D on a 2D canvas; Suki swims (flipper kicks) just above the sand |
| 3 lanes, swipe to switch, snappy lane change | ✔ | ≈ 0.15 s eased spring with a lean; one queued input |
| Swipe up jump | ✔ | a **floaty swim-hop** (water: lower gravity, longer hang), tap zones too |
| Instant death, chased | ✘ | 3 hearts (Easy 6), soft tumble + bubble cloud + blink, a level gives a heart back |
| Coins in lines and jump arcs | ✔ | cupcakes (3 kinds, same value) in rows, arcs and zigzags |
| Subway Surfers' coin magnet | **twist** | the magnet pulls cupcakes from **all three lanes** on visible curving steering paths; a HUD timer ring |
| Endless rising speed | ✔ | 4 times of day, then a new day dawns a bit faster |

## 2. Screen, world and projection
Unchanged from the fork: **1 u = one lane width**, lanes x = −1, 0, +1, y up from the path, `s` along the track, `z = s − dist`;
camera `CAM {h 1.9, d 3.2}`, visible z ∈ [−1.2, 36], `camX = 0.35·hero.x`.
Background: water gradient (`skyTop` = near the surface, `skyBottom` = deep at the horizon), `sky.svg` décor (surface shimmer, light
shafts), `far.svg` horizon band (distant reef, bottom edge on `horizonY`), the sea floor plain (`floorFar` → `floorNear`), the sandy
path (trapezoid x ∈ [−1.5, 1.5], lane dividers = rows of tiny pebbles/shell dots every 2 u, edge shells every 1 u), roadside props,
objects. **Light layer:** as the fork (one radial-gradient darkness fill with alpha `1 − light`, tinted `palette.dark`, centred on Suki's
light pool; additive glow sprites for the head-lamp, glowing cupcakes at night and `glow` particles). **No distance haze** (vis = 36).
Underwater feel: a slow wavy caustic shimmer on the sand (renderer, cheap: a pre-rendered tile scrolled with the path).

## 3. Art style guide (ALL art agents)
Original hand-written SVG only (web search for inspiration only; never copy or trace; no known characters, brands or logos — Suki must
not look like Po (Kung Fu Panda), Pucca, We Bare Bears' Panda, Pandy, WWF's panda logo; sea creatures must not look like Nemo/Dory/
Squirt/Crush (Finding Nemo), SpongeBob/Patrick/Squidward, Ariel's Flounder/Sebastian, Moana's Tamatoa, Octonauts. Generic friendly
round species; **no orange-and-white-striped clownfish**).
Flat cartoon picture-book style, rounded shapes, big friendly eyes, one-step cel shading + one highlight, outline ≈ 3 px (viewBox units)
in a dark tone of the fill (never pure black). No `<text>`, fonts, scripts, `<image>`, external refs, no heavy blur filters (a tiny
`feGaussianBlur` glow is OK). `width`/`height` = viewBox. Transparent background unless stated.
**Colour separation:**
- Suki (panda): white fur `#fbfbf7`, shade `#d9dde3`, outline `#2b3140`; black patches (ears, arms, legs, shoulder band) `#2f3542`,
  shade `#1e232e`; a **coral-pink snorkel mask strap** `#ff6f8e` around the back of her head (shade `#d94c6e`) with a **yellow snorkel
  tube** `#ffd23f` (tip `#ff9f1c`) sticking up on her left; **teal flippers** `#19b5a5` (shade `#0f7f74`); a little **pearl head-lamp**
  `#fff3c4` on the strap (the renderer adds the glow); a short round white tail. Her silhouette must read as a panda at 40 px.
- Cupcakes (index 0..2), each with a paper cup, frosting and a cherry/sprinkles, white highlight, the brightest small things on the path:
  **0 short round cupcake: mint cup `#6fd3b8` with pink swirl frosting `#ff9ec7` and a red cherry `#e8384f`**; **1 tall cupcake:
  lilac cup `#a98bf0` with a tall white frosting peak `#fff7f0` and rainbow sprinkles**; **2 wide plump cupcake: golden cup `#ffc247`
  with chocolate frosting `#7a4a2e` and a starfish sprinkle `#ff8a3d` on top**.
- Magnet: **classic red horseshoe magnet `#e8384f` with silver tips `#dfe6ee`**, tipped 20°, inside a clear bubble (thin white rim
  `#ffffff` 60 %, a highlight arc) — the only red-and-silver thing in the game.
- Obstacles are solid and readable: **coral tower** (a tall stack of rounded coral-orange brain/branch coral `#ff8a65`, shade `#d9603f`,
  with a few lilac tube tips), **sponge stack** (tall yellow-green tube sponges `#c8d64a` with holes, a small purple sea fan at the
  base), **barnacle log** (front view, a sunken driftwood log `#9b7653` across the lane, cream barnacles, a little starfish, green
  sea moss), **pufferfish** (round, puffed, soft lemon-yellow `#ffe27a` with tiny soft orange dots — no sharp spikes, short rounded nubs —
  big eyes, a small "o" mouth, tiny fins; friendly). Never the cupcake colours as the main fill.
- Backgrounds softer and less saturated than characters; the path is pale sand tinted per time of day; sea creatures in the background
  are calm (a turtle gliding far away, a ray, little fish).

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Characters & items (character artist)
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `suki_0..3.svg` | 0 0 128 128 | `0.95·laneW0·k` wide at z = 0 | Suki seen **from behind, slightly from above (¾ back view)**, swimming into the screen in a low "superhero" pose (body slightly forward, arms forward-down doing a breaststroke, legs kicking behind with the teal flippers): round black ears, the pink mask strap and the yellow snorkel, black shoulder band. **Feet/flipper line y = 120, body centre (64, 72), body width ≈ 80.** Frames 0–3 = swim cycle (flippers alternate up/down + arm stroke, bubbles not included); head/body outline identical except a ±2 px bob in frames 1 and 3. |
| `suki_jump.svg` | same | same | swim-hop: arms stretched up-forward, both flippers together kicking down; same head/body geometry. |
| `suki_ouch.svg` | same | same | head turned so one squeezed eye (> <) shows over the shoulder, a tiny swirl star, ears flat-ish; same body geometry. |
| `suki_happy.svg` | same | same | looking back over the shoulder with a big ^^ smile, one paw waving, flippers up; same body geometry. |
| `cake_0..2.svg` | 0 0 64 64 | `0.42·laneW0·k` | the three cupcakes (§3), upright, centred (32, 34), fitting r 26. |
| `magnet.svg` | 0 0 64 64 | `0.5·laneW0·k` | the magnet power-up in its bubble (§3), centred (32, 32), bubble r 28. |
| `tower_0.svg`, `tower_1.svg` | 0 0 128 160 | `0.86·laneW0·k` wide | tall obstacles ("go around"): 0 = coral tower; 1 = sponge stack. **Base line y = 154, centre x 64.** |
| `log.svg` | 0 0 160 80 | `0.95·laneW0·k` wide | low obstacle (kind `blocks`): the barnacle log, front view. **Base line y = 74.** Height ≈ 0.42 u. |
| `puffball.svg` | 0 0 96 96 | `0.6·laneW0·k` | the bouncing pufferfish (kind `ball`, rotatable a little), centre (48, 48), r 42. |
| `heart.svg`, `heart_empty.svg` | 0 0 48 48 | 28 (HUD) | lives: plump coral `#ff6b6b` heart with a highlight; empty = outline only at 50 %. |
| `tod_0..3.svg` | 0 0 48 48 | 30 (HUD badge) | time-of-day badges: 0 a half sun rising over a wave line (dawn), 1 a full round sun over a wave (noon), 2 a big low orange-pink sun cut by the wave line (sunset), 3 a crescent moon over a wave with two tiny stars (night). No letters. |
| `icon.svg` | 0 0 256 256 | app icon | Suki's face (front ¾, big eyes, mask pushed up on her forehead, snorkel) next to a pink cupcake, bubbles, on a round badge with turquoise water and light rays. Readable at 32 px; opaque full-bleed background. |

### 4.2 Times of day (environment artist) — `levels/<b>/`, b ∈ `dawn`, `noon`, `sunset`, `night`
| File | viewBox | Placement | Notes |
|---|---|---|---|
| `sky.svg` | 0 0 960 540 | top-anchored, width `max(VW, 960)` | **transparent** except décor near the top: the wavy water surface line seen from below (a lighter shimmering band at y 0–40), soft diagonal light shafts (dawn pink, noon bright, sunset orange; night: pale moon shimmer patch + very faint shafts), a few far fish silhouettes. Keep the bottom 120 px empty. Tileable horizontally. |
| `far.svg` | 0 0 960 300 | **bottom edge on `horizonY`**, tiled seamlessly, parallax | the distant reef band, transparent above ≈ y 60, low contrast: rounded coral bommies, kelp silhouettes, a far **coral party castle with shell bunting** (only once per tile), a sea turtle gliding (once per tile); lit per time (dawn pastel pink-blue, noon blue-green, sunset purple silhouettes, night dark blue with a few glow dots). Last 20 px (y 280–300) an opaque soft band in the zone's `floorFar`. |
| `prop_0..3.svg` | 0 0 160 220 | roadside, base line y = 214, centre x 80 | 4 props per time of day (same 4 objects, lit/tinted so the reef feels continuous): 0 a big swaying kelp clump, 1 a purple sea fan with a giant clam, 2 a friendly small sea turtle resting on a rock (night: asleep), 3 a little party table rock with a cupcake stand and a shell (night: glowing coral instead). |
| `palette.json` | — | — | `{ dawn: {skyTop, skyBottom, floorFar, floorNear, path, pathEdge, divider, vig, haze, dark}, noon: …, sunset: …, night: … }`. `haze` is unused now but keep the key (= skyBottom). `dark` = darkness overlay tint. |

### 4.3 Particles — `particles/` (viewBox 0 0 32 32 unless noted, centred)
`dust` (soft sand puff), `sparkle` (4-point star, white), `fish` (tiny generic fish, side view, facing right, blue-silver),
`plankton` (soft pale dot), `bubble` (clear round bubble with a highlight), `kelp` (a drifting kelp leaf bit), `star` (tiny twinkle),
`glow` (warm bioluminescent dot), `puff` (bubble cluster puff, for bumps), `ring` (thin white circle for pickups).

### 4.4 Time-of-day constants (renderer `ZONE_INFO`, colours from `palette.json`)
| zone | dir | name | banner | label (HUD) | hint |
|---|---|---|---|---|---|
| 0 | dawn | Rosy Dawn | "Level 1: Rosy Dawn" | Dawn | "Swipe to change lanes! Grab the magnet!" |
| 1 | noon | Sunny Noon | "Level 2: Sunny Noon" | Noon | "Swim-hop over the barnacle logs!" |
| 2 | sunset | Golden Sunset | "Level 3: Golden Sunset" | Sunset | "Pufferfish bounce across. Hop or swim round!" |
| 3 | night | Glowing Night | "Level 4: Glowing Night" | Night | "Follow the glowing cupcakes!" |
End of a level: a **party arch** (two coral pillars with shell bunting and bubbles) instead of the fork's nest gate.

## 5. Code architecture (`game/js/`, classic scripts on `window.SR`)
`rng.js`, `world.js`, `weather.js`, `bot.js` (mechanics engineer); `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `extras.js` (integrator).

### 5.1 `SR.World` (headless, deterministic, fixed 1/120 s sub-steps)
Same API as the fork: `new SR.World(opts)` → `reset({seed, difficulty, level})`, `move(dir)`, `jump()`, `setLane(i)`, `update(dt)`
(`alpha`), `drainEvents()`, `gotoLevel(i)`, `getState()`, `spawn(kind, lane, zAhead, opts)`, `setLayout()` no-op, `SR.World.CONFIG`,
`SR.World.jumpProfile(gk)`, `SR.World.pathY`, `SR.World.lightCurve(zone, p)`.
- **Swim-hop:** water physics: `jumpV`/`g` re-tuned so the apex ≈ 1.05 u and the airtime ≈ 0.8 s (floatier than the fork's 0.65 s);
  the row-gap rule uses the new airtime. gk = 1 in every zone.
- **Light (ambience only):** dawn light 0.85 → 1.0, noon 1.0, sunset 0.95 → 0.72, night 0.6; lantern (= head-lamp) as the fork
  (0 → 1 in the sunset at `lanternAt`, 1 at night); **vis = 36 in every zone** (constant; keep the field so the renderer/bot work).
- **The twist — magnet:** new object kind `magnet` (`{id, kind:'magnet', lane, x, y, s, z, …}`; collision box like a cake, y = cakeY).
  - Spawning: a `magnet` pattern / slot so that one appears every `magnetEvery` [18, 25] s of play (first one ≈ 8–12 s into level 1),
    never while a magnet is active, always in a lane that is free of obstacles for ±3 u, never in the same row as a `blocks`/`ball`.
  - Pickup → `world.magnet = {t, dur}` (dur `magnetDur`: easy 9, normal 7, hard 6 s), event `magnet {on:true, dur}`; a second pickup
    refreshes t. When t runs out: event `magnet {on:false}`; in the last `magnetWarn` 1.5 s `world.magnet.warn = true`.
  - Pull: while active, every cake with `0 < z < magnetReach` (≈ 9 u; and `z > −0.5`) in **any lane** gets `pulled = true` and is
    steered toward Suki's centre (hero.x, hero.y + 0.35, z = 0) in the world frame with a velocity-steering model (desired velocity
    toward the target, capped max speed ≈ speed + 10 u/s, max acceleration ≈ 60 u/s², plus a small sideways swirl component so paths
    curve, not straight lines). Each cake keeps `vx, vy, vz` and `prevX/prevY/prevS`; once pulled it never stops being pulled (even if
    the magnet ends) so nothing freezes in mid-water. Collected when within `magnetCatch` 0.35 u (3D distance). Pulled cakes are never
    lost behind Suki (they always arrive within ≈ 0.8 s), and never pass through obstacles visually in a way that matters (they ignore
    collisions). Event `cake {…, pulled:true}` for those.
  - Cakes picked by the magnet count for the combo like normal ones.
- State: everything from the fork (`time, phase, level, zone, loop, dist, levelDist, goal, progress, endS, speed, score, cakes, hearts,
  maxHearts, difficulty, combo, maxCombo, light, vis, lantern, tod, hero {…}, objects[], stats {…}`) **plus** `magnet` (null or
  `{t, dur, warn}`) and `stats.magnets` (pickups) and `stats.pulled` (cakes collected by the magnet).
- Events: as the fork (`jump`, `land`, `lane`, `bump`, `heartLost`, `heartGain`, `combo`, `gameOver`, `ballBounce`, `lantern`,
  `levelUp {level, zone, bonus}`, `cake {o, x, y, z, variant, points, combo, pulled}`) plus `magnet {on, dur}` and
  `magnetGet {o, x, y, z}`.
- Patterns as the fork (`tower1`, `tower2`, `blocks1`, `blocks3`, `ball`, `cakeLine`, `cakeArc`, `cakeZig`) + the magnet slot:
  zone 0 towers + cakes + magnet only, logs from zone 1, pufferfish from zone 2. First level easy for a 6-year-old.

### 5.2 `SR.Weather` (screen space)
As the fork, re-themed; per time of day: dawn — `bubble`s rising in small wobbly columns + slow `plankton`; noon — small `fish` schools
darting across (boids-lite: a group follows a leader, turn smoothly) + `bubble`s; sunset — `kelp` bits drifting down (pendulum + drag)
+ first `glow`s near the end; night — many `glow` plankton (wander, blink) + `star` twinkles high in the water. Bubbles rise with
buoyancy, wobble side to side (sine) and grow slightly as they rise. Particles carry `glow` (drawn above the darkness). Count < 160,
never in the centre lane band near Suki, never look like cupcakes. `Weather.burst(kind, x, y, opts)` as the fork (bump → `puff`
bubble cloud, pickup → `sparkle` + `ring`).

### 5.3 `SR.Bot`
As the fork (towers, logs, puffers, cake rows) + goes for a magnet when safe. skill 1 ≈ never hit; 0.5 ≈ casual.

### 5.4 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`; `window.SR.debug` →
`{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), move(dir),
jump(), giveMagnet() }`.

## 6. Customisation slots
`hero` (Suki: round sticker that bobs, leans and squashes), `cake` (round inside a light ring), `bg_dawn`, `bg_noon`, `bg_sunset`, `bg_night`.

## 7. Audio (WebAudio, synthesized)
SFX: lane "swish", hop "bloop-up", land "puff", cake "plink" (soft marimba, pentatonic step up with the combo; pulled cakes a bit
brighter), combo chime, bump "bwomp" + bubbles, log "thunk", pufferfish "boing-pff", magnet on "wom-wom rising shimmer", magnet ending
3 soft ticks, magnet off "fwip", head-lamp on "tink", level chime, heart lost/gain, game over lullaby, best score, click.
Music per time of day: dawn — soft harp/pad (84 bpm); noon — bright steel-drum-ish marimba + shaker (104); sunset — warm kalimba + soft
strings (92); night — slow music box with bubble pops (72). Crossfade on change. Magnet active: a light shimmering arpeggio layer.

## 8. Mobile
Same platform layer as the fork: swipe on threshold crossing (≥ 24 css px within 350 ms), taps by thirds, safe areas, kid-proofing,
`visibilitychange`, home-screen manifest + icons, `shared/daily-mobile/apply.py` (Volume + Score Card).

## 9. Changes after build and QA (2026-12-22)
- Mechanics (MECHANICS.md): `jumpV` 5.25 / `g` 13.125 (apex 1.05 u, air 0.8 s), `ballV` 2.35, `speedK` 1/1/1/0.95, magnet keys
  (`magnetFirst`, `magnetSpawnZ`, `magnetSafe`, `magnetAfter`, `magnetClose`, `magnetAccel`, `magnetGain`, …); the magnet lane must also
  stay clear for speed·1.2 s after it.
- Playtest: `hitZPad` 0.15, `kinds.blocks.h` 0.36 (log art unchanged), `magnetSwirl` 1.5, `magnetLift` 2.2; the first magnet is planned
  with the target speed (it arrived at 4.8 s on Easy).
- Renderer: big texts stack (`_bigText`); pulled catches → one running "+N", 2 sparks on the ring, every 3rd flies to the HUD; no combo
  text during a magnet; the taken magnet is a flyer to the HUD magnet pill; pickup ring 1.5 u around Suki; pulled cakes wobble
  (0.35·sin rot); ring = back/front half-ellipse strokes + 14 sparks + warn pulse, also around a custom hero; landscape hint at banner
  top + 38, level bonus above the banner; path-edge shells (`divider` 70 %, x ±1.48); the dawn hint also on a fresh run.
- Art: pearls on the party-table prop (not cupcakes), chocolate frosting `#94603c`, a bold white rim on the magnet bubble.
