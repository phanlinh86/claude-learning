# Rivet's Treasure Catch — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace: **`window.RT`**. Storage prefix **`rtc:`**. Classic scripts, no build step.
Scaffolded from the sister catcher `../snail-cloud-catch` (copied and renamed). The World API deliberately keeps its
internal ids so the renderer, UI and tests carry over. **Internal id → on-screen name:**

| internal id | on screen |
|---|---|
| `snail` (world field), `hero` (custom slot) | **Rivet** the robot pup |
| item kind `star` (`color` 0/1/2) | **coin** (0 = silver, 1 = copper, 2 = sea-green) |
| item kind `gold` | **golden doubloon** (worth 5) |
| item kind `puff` | **coconut** |
| `jet` (action, meter, events) | **Spring Hop** |
| `jar` | **treasure chest** |
| state `peek` | the cannon **aim** telegraph (X on the sand) |
| zones `sunny / rain / wind / snow` | Sunny Cove / Rainy Harbour / Windy Point / Snowy Bay |

## 1. Lessons (keep / change)
| Classic catcher / Shelly's Sky Catch | Rivet's Treasure Catch |
|---|---|
| Items peek from a cloud bank and drop straight down | A **pirate ship** sails on the sea behind the beach and **fires items out of its cannon**: a real ballistic arc (launch impulse, gravity, light air drag) up into the sky and down onto the beach. |
| Telegraph = a twinkle at the drop x | Telegraph = the cannon glows/recoils **and a dotted treasure-map X appears on the sand** where the item will cross the basket line. The X follows the live prediction (wind moves it). |
| One miss = lose a life | A missed coin only ends the streak; only catching a **coconut** costs a heart |
| Flat score | Streak multiplier ×1 → ×3, and the rare **golden doubloon = 5×** (the twist) |
| Jetpack hop | **Spring Hop**: spring legs, real impulse + gravity arc, a bit faster sideways in the air |
| Same feel every level | Weather levels change the physics: sunny calm, rain faster falls + more coconuts, wind gusts push items (X slides), snow = frosty sand (Rivet slides) + slow cold-air falls |

Fantasy: **a happy little robot pup scooting along a beach catching treasure that a friendly pirate ship cannons over to him.**

## 2. Screen & coordinates
- Logical **960 × 540**, letter-boxed (mobile: extended, see §8); y down; px; seconds. Static scene (no scrolling).
- **HUD band** y 0–64: hearts top-left, score + streak top-centre, chest + spring meter top-right under the HUD buttons. Pennant (wind level) next to the chest.
- **Sea horizon** y ≈ 280. **Ship** waterline at `shipY = 318` (world `ship.y` = waterline); ship sprite drawn 180 × 150, its anchor = waterline centre. Ship x sails between the play range limits (default 180 … 780).
- **Cannon muzzle** = `(ship.x + 46·ship.dir, ship.y − 62)` (the cannon pokes out of the hull side facing the beach, the ship is seen side-on; `dir` = sailing direction ±1, the sprite faces right and is mirrored for −1).
- Items are launched from the muzzle, rise to an apex around **y 95–150**, and fall onto the beach.
- **Beach floor** (items land): y = **492**. Ground art top edge ≈ y 440–500 (the sand slopes up from the waterline ≈ 440 at the back to a flat beach).
- **Rivet**: body centre at `(x, 430 − hop)` (+ bob in render only); x clamped to **70 … 890** (or the play range).
- **Basket rim** (catch line): centre `(rimX, rimY)`, `rimY = snail.y − 39` (= 391 at rest; basket drawn 52 × 39), catch half-width **36** px (+ item r × 0.5).
- **X marker**: drawn on the sand at `(item.mark, 478)` (scene coords), for items in `peek` and `fall` (rising + falling), fading in during peek.
- Draw order: sky (opaque: sky + sea) → islands (far) → clouds strip (drifting) → back particles → **ship** (bob, roll, recoil) → **waves strip** (over the hull) → ground (beach) → X markers → caught/landed items on the floor → items in the air → Rivet + basket → basket_front → front particles → fx → HUD.

## 3. Art style guide (ALL art agents)
Original hand-written SVG only, from generator scripts (`tools/art-characters/gen.js`, `tools/art-environment/gen.js`; Node, writing files). Web search is for inspiration only; never copy or trace; no known characters, ships, brands or logos (no skull-and-crossbones either: the pirate flag is a smiling sun or a paw print).
- Flat cartoon, rounded shapes, big friendly eyes, **one-step cel shading + one highlight**.
- Outline ≈ 3 px at drawn size, in a dark tone of the fill (never pure black). Round joins and caps.
- No `<text>`, fonts, `<script>`, `<image>`, external refs, or filters beyond a tiny blur. `width`/`height` = viewBox. Transparent background unless stated.
- Kid-friendly: nothing scary. The coconut is a plain cute coconut (three "eyes" dots read as a tiny surprised face at most). A bonk = dizzy stars, never hurt.
- Palette: tropical storybook. **Rivet**: cream-white and **teal** robot pup (rounded body panels, a few rivets), floppy **orange** antenna ears, big round **blue LED eyes** with white highlights, a small red **pirate bandana**, short legs with **coil-spring feet**, a honey-brown woven basket on the back (separate sprite). Coins: **silver, copper, sea-green** discs (same shape, rim + an embossed anchor / shell / wave emblem, one highlight; colour + emblem differ so they are colour-blind safe). **Gold doubloon**: bigger, deep gold with a white-cream halo ring and sparkle points. Coconut: **brown** with a fibre texture hint. Backgrounds **soft, lower saturation and contrast** in the play band (y 300–480), so Rivet, coins and coconuts win; avoid large brown, gold, silver or teal-saturated areas there. The ship is a mid-ground prop: warm wood, cream sails, a little less saturated than Rivet.

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Characters & items (character artist)
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `rivet_idle.svg`, `rivet_happy.svg`, `rivet_dizzy.svg`, `rivet_hop.svg` | 0 0 120 100 | 96 × 80 | body centre **(60, 58)** (= world `snail.x, snail.y`). Side view facing **right** (renderer mirrors when moving left). Head + ears on the right (x ≈ 72–114, y ≈ 14–70), body low (y ≈ 40–82), 4 short legs with coil-spring feet ending at y ≈ 94. **Top of the back flat-ish at y ≈ 43 for x ≈ 36–66**: the basket sits there (drawn by code, its bottom at ≈ (54, 43)). A short tail at the back-left. Body geometry identical across frames; only face/eyes/ears/tail/springs change. happy = ^^ eyes, open smile, tail up; dizzy = swirly eyes, ears flopped, 3 small stars circling above the head (inside the viewBox); hop = determined smile, ears flying back, springs stretched (feet down to y ≈ 98). Code adds bob/squash/tilt and sand puffs at the feet (60, 94). |
| `basket.svg` | 0 0 80 60 | 52 × 39 (scale 0.65) | woven wicker basket seen slightly from above. **Rim centre (40, 14)** = world `(rimX, rimY)`. Bottom at y ≈ 56. |
| `basket_front.svg` | 0 0 80 60 | same | ONLY the front half of the rim + front weave (transparent elsewhere), drawn OVER items inside the basket. |
| `coin_silver.svg`, `coin_copper.svg`, `coin_green.svg` | 0 0 48 48 | 32 | round coin, centre (24,24), thick rim, emblem (anchor / scallop shell / wave), one highlight. Code spins them (x-scale flip) and rotates. |
| `coin_gold.svg` | 0 0 64 64 | 44 | centre (32,32). Bigger gold doubloon with a star emblem, a white-cream halo ring and 4 tiny sparkle points; reads instantly as special. |
| `coconut.svg`, `coconut_2.svg` | 0 0 64 56 | 46 × 40 | centre (32,28). Round brown coconut with fibre hatching and a lighter highlight; 2 = rotated texture (tumble frame). |
| `ship.svg` | 0 0 240 200 | 180 × 150 | friendly little pirate ship, side view facing **right**. **Waterline centre at (120, 160)** (= world `ship.x, ship.y`); hull below to y ≈ 190 (hidden by waves). Two cream sails, a small flag with a smiling sun, round portholes, a **cannon poking out of the hull's right side with its muzzle at ≈ (181, 77)** angled up ~35°. Warm wood, gold trim. Optional tiny friendly monkey on the crow's nest. |
| `ship_fire.svg` | 0 0 240 200 | same | identical ship, cannon with a bright puff at the muzzle (telegraph/fire frame). |
| `heart_full.svg`, `heart_empty.svg` | 0 0 48 48 | 28 | HUD |
| `chest.svg` | 0 0 64 72 | 46 × 52 | open little treasure chest seen from the front (code draws the fill bar beside it) |
| `spring.svg` | 0 0 48 48 | 28 | coil spring with a paw-print cap, for the Spring Hop meter / touch button |
| `pennant.svg` | 0 0 64 48 | 46 × 34 | striped pirate pennant on a pole (pole at x≈6), pointing **right**; code mirrors and stretches it by wind strength |
| `xmark.svg` | 0 0 64 32 | 52 × 26 | treasure-map **X** of two dotted/dashed rust-red strokes lying on the sand (perspective-squashed), soft. |
| `icon.svg` | 0 0 256 256 | app icon | Rivet + basket + a gold doubloon on a round turquoise sea badge with a tiny sail; readable at 32 px |

### 4.2 Weather levels (environment artist) — `zones/<sunny|rain|wind|snow>/`
| File | viewBox | Use |
|---|---|---|
| `sky.svg` | 0 0 960 540 | **opaque**: sky gradient + the sea from the horizon (y ≈ 280) down to the bottom (shallow, lighter water toward y 440+; the beach covers the rest). sunny = clear blue + soft sun top-left, turquoise sea; rain = lavender-grey sky, grey-teal sea; wind = peach → teal sky, choppy sea; snow = twilight violet with a few stars, deep blue sea. Keep y 300–480 calm and mid-toned. |
| `islands.svg` | 0 0 960 540 | transparent: far islands on the horizon (bottoms at y ≈ 285): palm-tree islets, a tiny striped lighthouse (lit in snow), a rocky arch; rainbow (rain, faint); bent palms + flags (wind, static); snow-capped palms (snow). Low contrast, nothing that looks like a coin or coconut. |
| `clouds.svg` | 0 0 960 220 | transparent, **horizontally tileable** soft cloud strip, drawn at y 40, drifting. No outlines. |
| `waves.svg` | 0 0 960 80 | transparent, **horizontally tileable** foreground wave band drawn at y 300 → 380: a few rows of soft wave crests covering the ship's hull bottom (ship waterline 318), fading to transparent at the bottom. Scrolls slowly. |
| `ground.svg` | 0 0 960 540 | transparent above the beach: wet sand edge + foam at y ≈ 440, dry sand up to the floor; top of the flat beach ≈ y 470–500 (avg 492). A few shells / starfish / a sandcastle near the edges only (x < 120 or > 840). rain = shiny puddles; wind = ripples; snow = frosty sand with snow patches. Low detail directly under Rivet's band. |

`zones/palette.json` = `{ "sunny": { "banner": "#…", "accent": "#…", "hud": "#…", "sky": "#…" }, "rain": {…}, "wind": {…}, "snow": {…} }`.

### 4.3 Particles — `particles/` (viewBox 0 0 32 32, centred, soft transparent edges)
`sparkle.svg` (4-point twinkle), `twinkle.svg` (small glint, trails), `puff.svg` (soft cannon/sand puff), `rain.svg`, `splash.svg`, `snowflake.svg`, `streak.svg` (wind wisp), `leaf.svg` (small palm-leaf bit blown by the wind), `dizzy.svg` (small yellow star for bonks), `mote.svg` (sun glint), `sand.svg` (sand grain clump).

## 5. Code architecture (`game/js/`)
`rng.js` `world.js` `weather.js` `bot.js` **[mechanics]** · `storage.js` `assets.js` `audio.js` `render.js` `ui.js` `main.js` `extras.js` **[integration]**

### 5.1 `RT.World` (headless, deterministic for seed + inputs, fixed sub-steps ≤ 1/120 s)
Everything from Shelly's World API is kept (see `world.js` as scaffolded) **plus the ship and ballistic launches**:
```js
RT.CONFIG, RT.DIFFICULTY, RT.ZONES = ['sunny','rain','wind','snow'];
const w = new RT.World({ seed, config });
w.reset(seed?); w.startLevel(i); w.levelInfo(i); w.setMove(mx); w.setTarget(x); w.setPlayRange(xMin, xMax); w.action();
w.update(dt); w.drainEvents(); w.snapshot();
// state (unchanged names)
w.state, w.level, w.zone, w.lap, w.time, w.levelTime, w.score, w.hearts, w.heartsMax, w.combo, w.mult, w.bestCombo,
w.jar, w.jarTarget, w.starsTotal, w.goldTotal, w.zaps, w.missed, w.puffsPopped, w.jet{charge,air,cooldown},
w.wind{x,target,warn,nextDir,t}, w.snail{x,y,vx,vy,hop,tilt,face,frame /*'idle'|'happy'|'zap'|'jet'*/,invuln,squash,sway,rimX,rimY,flame}
// NEW
w.ship  { x, y /*waterline 318*/, dir /*±1 sailing + facing*/, vx, bob /*px, render adds it*/, roll /*rad*/, recoil /*0..1 decays*/, aim /*0..1 telegraph glow*/,
          muzzleX, muzzleY, _px }
w.items [{ id, kind /*'star'|'gold'|'puff'*/, color, value, x, y, vx, vy, rot, spin, r, state /*'peek'|'fall'|'caught'|'ground'|'pop'*/, t, alpha,
           mark /*predicted x where it crosses rim height (live, wind-aware) → X marker*/, markA /*0..1 X alpha*/, rising /*bool*/, _px,_py }]
```
- **Ship:** sails at ≈ 22–30 px/s, turning around at the play-range limits (smooth ease, never a snap), bob ±3 px (~0.4 Hz) and roll ±0.03 rad (render only, in fields). Snow/rain/wind can make it a bit bouncier. On launch: `recoil = 1` (decays over ~0.4 s; the ship is pushed back a few px, real conservation-flavoured), event `fire`.
- **Launch:** while an item is in `peek` it sits at the muzzle (invisible; renderer shows only the X and the cannon glow `ship.aim`). At the end of peek the world solves for the launch velocity so the item, under the zone's gravity/drag **without wind**, reaches an apex `apexY` (zone/difficulty CONFIG, ≈ 100–150) and crosses `rimRest` (384) at its target x. Use an analytic solve for vy0 from apex height (with drag, numerically integrate or a few secant iterations — deterministic) and then vx0 so the crossing x = target. Wind then perturbs it in flight; `mark` is re-predicted every ~0.1 s (cheap forward integration) so the X slides.
- **Physics:** `vy += (g − drag·vy)·h` both up and down (rising decelerates fast, falling approaches terminal speed); `vx += (wind.x·windK − vx·dragX)·h` — but `dragX` must be small enough that the launch vx survives (the solver accounts for it). Coins spin (rot), gold spins faster, coconuts tumble slower. Total flight to the rim on Sunny Normal ≈ 2.3–2.8 s (readable), peek ≈ 0.6 s (Easy 0.8).
- **Targets:** in [80, 880] ∩ play range, the same spacing / fairness rules as the scaffold (never two marks < 150 px apart landing within 0.5 s unless reachable; never a coconut landing where it forces giving up a coin landing at the same moment right next to it).
- Items never leave the play range sideways (soft bounce off invisible side limits); items rising above y = 70 are fine (the HUD is drawn on top).
- **Catch test, floor, scoring, mix, hearts, chest, clear, death:** as in the scaffold. Only *falling* items (vy > 0) can be caught. Coconut on the floor: event `puffland`, it bounces a little and rolls to a stop, then fades (no pop). Coins on the floor: one small bounce, sink into the sand and fade (`miss`).
- **Events:** all scaffold events (`start, zone, peek, drop, catch, multup, miss, zap, puffland, jet, jetland, jetcharged, gust, gustwarn, jarfull, cleared, dead`) plus **`aim {id, kind, mark}`** (= peek start, same moment as `peek`) and **`fire {id, kind, x, y}`** (launch, same moment as `drop`).
- Level 1 (Sunny Cove) on Normal must be very winnable for a 6-year-old; on Easy for a 4-year-old.

### 5.2 `RT.Weather` — as scaffolded (`setZone`, `update(dt, {wind, snail, world})`, `burst(kind,x,y,n)`, `jet(x,y,strength)` → now **sand puffs** at the feet on hop/land, `particles[]`, `ambient`). Burst kinds add `'cannon'` (a puff cloud at the muzzle that drifts with the wind and rises) and `'dizzy'`. Particle sprites from §4.3 (`leaf` replaces `petal`, `dizzy` replaces `zap`). Sunny: sun glints on the sea (back layer, y 300–380), rare gull-free motes. Rain: 2 depth layers + splashes on the sand (y ≈ 488–496) and rings on the sea. Wind: streaks + leaf bits following `wind.x`. Snow: 3 depth layers with pendulum drift. < 180 particles.

### 5.3 `RT.Bot` — as scaffolded, but it predicts ballistic items (use `item.mark` or its own forward integration) and must handle rising items (wait for the descent). Skill 1 clears the first loop on Normal; the title demo uses 0.8.

### 5.4 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`; `window.RT.debug` → `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i) }`.

## 6. Customisation slots
`hero` (Rivet, all frames; procedural bob/squash/tilt), `star` (= coin; all three colours use it as a round sticker with a coloured ring; gold adds the gold halo), `puff` (= coconut, both frames), `bg_sunny|bg_rain|bg_wind|bg_snow` (replaces sky + islands + clouds; the waves, ship and beach stay). Same storage/processing rules as the sister games.

## 7. Performance rules (from day one)
Pixel-exact full-screen layer blits, render interpolation (`_px/_py`, ship `_px`), pre-warm the next zone in idle time, backing store capped + adaptive quality + debounced resize, cached gradients.

## 8. Mobile (iPhone / iPad)
As in the scaffold (`../snail-cloud-catch/docs/DESIGN.md` §8): extended logical canvas, bottom-anchored 960×540 scene, sky extended per zone, cloud strip + waves tiled across the full width, ground mirrored to the sides, safe areas from `#safeProbe`, `World.setPlayRange()` = visible beach minus 50 px (the ship sails only inside it too), spring button ≥ 66 CSS px, Pointer Events with capture, second finger = Spring Hop, iOS audio unlock, kid-proofing, manifest + icons.
