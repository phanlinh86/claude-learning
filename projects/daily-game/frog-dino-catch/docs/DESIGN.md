# Pebble's Dino Catch — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace: **`window.PD`**. Storage prefix **`pdc:`**. Classic scripts, no build step.
Scaffolded from the sister catcher `../pup-pirate-catch` (copied and renamed). The World API deliberately keeps its
internal ids so the renderer, UI and tests carry over. **Internal id → on-screen name:**

| internal id | on screen |
|---|---|
| `snail` (world field), `hero` (custom slot) | **Pebble** the little frog |
| item kind `star` (`color` 0/1/2) | **egg** (0 = sky-blue with spots, 1 = coral with a zig-zag band, 2 = mint with stripes) |
| item kind `gold` | **golden egg** (worth 5) |
| item kind `puff` | **pinecone** |
| `jet` (action, meter, events) | **Frog Hop** |
| `jar` | **the new nest** (HUD meter) |
| `ship` | **Mama Hadro**, the duck-billed dinosaur walking on the far bank with the nest on her back |
| state `peek` | Mama's **crouch** telegraph (footprint mark on the grass) |
| `helper` (NEW) | **Sprout**, Mama's baby long-neck (the twist) |
| zones `sunny / rain / wind / snow` | Spring Blossom / Summer Showers / Autumn Breeze / Winter Snow |

## 1. Lessons (keep / change)
| Rivet's Treasure Catch (scaffold) | Pebble's Dino Catch |
|---|---|
| A ship fires items from a cannon | **Mama Hadro** walks on the far bank with a **nest on her back**; she crouches (telegraph) then bounces up (*hup!*) and the egg pops out of the nest in a ballistic arc. Her walk has a real gait: body bob twice per stride, slight sway. |
| X on the sand | A soft **dino footprint** on the grass at the landing spot (follows the live wind-aware prediction). |
| Coins spin (x-flip) | Eggs **tumble** (rotate only, never flip thin). Gold egg sparkles. |
| Coconut bonks | **Pinecone** bonks (dizzy stars). |
| Spring Hop | **Frog Hop** (same impulse/gravity hop, frog legs stretched). |
| Weather levels | **Four seasons** (same mechanics per zone: spring calm, summer rain faster falls, autumn gusts, winter frosty slide + slow fall). |
| — | **NEW twist: Sprout the helper** appears at streak 5 (§5.1). |

Fantasy: **a happy little frog hopping along a meadow to catch dinosaur eggs that a gentle mama dino bounces over the stream.**

## 2. Screen & coordinates
- Logical **960 × 540**, letter-boxed (mobile: extended, see §8); y down; px; seconds. Static scene.
- **HUD band** y 0–64.
- **Far bank** (Mama's feet line) at `shipY = 318` (world `ship.y`). Mama sprite drawn 180 × 150, anchor = **feet centre**.
- **Nest launch point** ("muzzle") = `(ship.x + muzzleDX·ship.dir, ship.y − muzzleDY)` with `muzzleDX = −12`, `muzzleDY = 112`
  (the nest on her back, slightly behind the shoulders; the sprite faces right, mirrored for dir −1).
- Items rise to an apex around **y 95–150** and fall onto the meadow.
- **Stream** y ≈ 380–440 (part of `sky.svg`). The **reeds strip** (`reeds.svg`, y 300 → 380) covers Mama's feet.
- **Meadow floor** (items land): y = **492**. Ground art top edge ≈ y 440.
- **Pebble**: body centre `(x, 430 − hop)`; x clamped to **70 … 890** (or the play range).
- **Basket rim** (catch line): `(rimX, rimY)`, `rimY = snail.y − 39`, catch half-width **36** px (+ item r × 0.5).
- **Footprint mark**: drawn at `(item.mark, 478)`, alpha `markA`.
- **Sprout** (helper): body centre `(helper.x, 428)`; her leaf basket rim `(helper.rimX, helper.rimY)` =
  `(x + 46·face, 428 − 52)` = rim height 376 (a little above Pebble's rim; items are tested at their own rim height).
- Draw order: sky (opaque) → hills (far) → clouds strip → back particles → **Mama** → **reeds strip** → ground →
  footprints → landed items → items in the air → **Sprout** → Pebble + basket → basket_front → front particles → fx → HUD.

## 3. Art style guide (ALL art agents)
Original hand-written SVG only, from generator scripts (`tools/art-characters/gen.js`, `tools/art-environment/gen.js`;
Node, writing files). Web search is for inspiration only; never copy or trace; no known characters, brands or logos
(no famous dinosaur film/cartoon characters).
- Flat cartoon, rounded shapes, big friendly eyes, **one-step cel shading + one highlight**.
- Outline ≈ 3 px at drawn size, in a dark tone of the fill (never pure black). Round joins and caps.
- No `<text>`, fonts, `<script>`, `<image>`, external refs, or filters beyond a tiny blur. `width`/`height` = viewBox.
  Transparent background unless stated.
- Kid-friendly: nothing scary — no teeth, claws or sharp horns. Eggs never crack. A bonk = dizzy stars.
- Palette: storybook valley. **Pebble**: bright **leaf-green** frog with a **pale yellow belly**, big round eyes on top of
  the head, rosy cheeks, a small **orange scarf**, long back legs; a **mossy woven basket** on his back (separate sprite).
  **Mama Hadro**: soft **lavender-blue** duck-billed dinosaur with a cream belly, a rounded backward head crest
  (peach), gentle smile, carrying a big **straw nest** on her back with 2–3 egg tops showing. **Sprout**: small
  **sunny-yellow** long-neck baby with orange spots, holds a little green leaf basket in her mouth. Eggs: sky-blue
  with darker spots, coral with a cream zig-zag band, mint with white stripes (colour + pattern differ → colour-blind
  safe). Golden egg: deep gold with a cream halo ring and sparkle points. Pinecone: brown scales, clearly not an egg
  (scaly, pointed top). Backgrounds **soft, lower saturation** in the play band (y 300–480); avoid big leaf-green,
  yellow, gold or egg-blue areas behind Pebble's band so he and the eggs win.

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Characters & items (character artist)
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `pebble_idle.svg`, `pebble_happy.svg`, `pebble_dizzy.svg`, `pebble_hop.svg` | 0 0 120 100 | 96 × 80 | body centre **(60, 58)**. Side-ish view facing **right**. Eyes on top of the head on the right (x ≈ 70–110, y ≈ 14–40). **Top of the back flat-ish at y ≈ 43 for x ≈ 36–66** (the basket sits there; its bottom at ≈ (54, 43)). Feet end at y ≈ 94. Body geometry identical across frames; only face/eyes/legs change. happy = ^^ eyes, open smile; dizzy = swirly eyes + 3 small stars above (inside the viewBox); hop = legs stretched down/back (feet to y ≈ 98), determined smile. |
| `basket.svg` | 0 0 80 60 | 52 × 39 | mossy woven basket seen slightly from above. **Rim centre (40, 14)**. Bottom at y ≈ 56. |
| `basket_front.svg` | 0 0 80 60 | same | ONLY the front half of the rim + front weave, drawn OVER items inside. |
| `egg_blue.svg`, `egg_coral.svg`, `egg_mint.svg` | 0 0 48 48 | 32 | upright egg (≈ 30 wide × 40 tall), centre (24, 25), pattern as §3, one highlight. Code rotates them (tumble). |
| `egg_gold.svg` | 0 0 64 64 | 44 | centre (32, 33). Bigger golden egg with a star pattern, a cream halo ring and 4 sparkle points. |
| `pinecone.svg`, `pinecone_2.svg` | 0 0 64 56 | 46 × 40 | centre (32, 28). Brown pinecone lying sideways, scales; 2 = scales shifted (tumble frame). |
| `mama.svg` | 0 0 240 200 | 180 × 150 | Mama Hadro, side view facing **right**, walking pose. **Feet centre at (120, 172)** (= world `ship.x, ship.y`). Head right (x ≈ 170–232, y ≈ 30–100), long tail left. **The nest on her back, its top centre (where eggs pop out) at (104, 23)** (drawn scale 0.75 → world offset (−12, −112) from the feet = `muzzleDX`/`muzzleDY`). Body/nest top ≈ y 20–40, belly ≈ y 120. |
| `mama_hup.svg` | 0 0 240 200 | same | identical body geometry, but crouched a little (body and nest 6 px lower, legs bent), eyes closed happily, an egg wobbling up out of the nest — the telegraph/launch frame. |
| `mama_step.svg` | 0 0 240 200 | same | walk frame 2: same body, legs swapped (stride). Code alternates mama/mama_step while walking. |
| `sprout_idle.svg`, `sprout_walk.svg`, `sprout_catch.svg` | 0 0 140 120 | 112 × 96 | Sprout, facing **right**. Body centre **(60, 75)**, feet at y ≈ 114. Long neck up and forward; **leaf basket in her mouth with its rim centre at (118, 10)** (→ drawn offset ≈ (+46, −52) from body centre; keep it). walk = legs swapped; catch = happy closed eyes, basket a bit lower. |
| `heart_full.svg`, `heart_empty.svg` | 0 0 48 48 | 28 | HUD |
| `nest.svg` | 0 0 64 72 | 46 × 52 | straw nest with eggs, seen from the front (the HUD meter) |
| `lilypad.svg` | 0 0 48 48 | 28 | lily pad with a little flower: Frog Hop meter / touch button |
| `windsock.svg` | 0 0 64 48 | 46 × 34 | striped leaf windsock on a pole (pole at x≈6), pointing **right**; code mirrors and stretches it |
| `footprint.svg` | 0 0 64 32 | 52 × 26 | soft three-toed dino footprint pressed in the grass, perspective-squashed, darker green-brown, dashed/soft edge. |
| `icon.svg` | 0 0 256 256 | app icon | Pebble + basket + a golden egg on a round meadow badge, readable at 32 px; opaque full-bleed variant not needed (the build renders it on a background). |

### 4.2 Season layers (environment artist) — `zones/<sunny|rain|wind|snow>/`
| File | viewBox | Use |
|---|---|---|
| `sky.svg` | 0 0 960 540 | **opaque**: sky gradient, the far bank (a gentle grassy ledge whose top is y ≈ 300–318 where Mama walks), and the **stream** from y ≈ 380 to the bottom (the meadow covers it from ≈ 440). sunny/spring = pale blue + soft sun, blossom pink accents; rain/summer = warm grey-teal clouds; wind/autumn = peach → amber; snow/winter = twilight lilac with a few stars. Keep y 300–480 calm and mid-toned. |
| `hills.svg` | 0 0 960 540 | transparent: far hills and trees with bottoms at ≈ y 305: blossom trees, a gentle smoking-free mountain, palm-like cycads (spring); giant ferns, rainbow faint (summer); orange maples (autumn); snowy pines and a steaming hot spring (winter). Low contrast, nothing that looks like an egg or a pinecone. |
| `clouds.svg` | 0 0 960 220 | transparent, **horizontally tileable** soft cloud strip, drawn at y 40, drifting. No outlines. |
| `reeds.svg` | 0 0 960 80 | transparent, **horizontally tileable** band drawn at y 300 → 380: reeds, grass tufts and a few small flowers along the far bank, covering Mama's feet (feet line 318), fading at the bottom into the stream. Scrolls very slowly (sways). |
| `ground.svg` | 0 0 960 540 | transparent above the meadow: the near bank edge at y ≈ 440 (wet pebbles/foam of the stream), grass up to the floor; flat ≈ y 470–500. Flowers/rocks near the edges only (x < 120 or > 840). summer = puddles; autumn = fallen leaves; winter = frosty grass with snow patches. **Seamless when mirrored** at the left and right edges. |

`zones/palette.json` = `{ "sunny": { "banner", "accent", "hud", "sky" }, "rain": {…}, "wind": {…}, "snow": {…} }` (hex).

### 4.3 Particles — `particles/` (viewBox 0 0 32 32, centred, soft transparent edges)
`sparkle`, `twinkle`, `puff` (soft dust puff), `rain`, `splash`, `snowflake`, `streak` (wind wisp), `leaf` (orange maple
leaf), **`petal`** (pink blossom petal, NEW), `dizzy` (small yellow star), `mote` (sun glint / pollen), `sand` (grass
and dirt bits kicked up by a hop).

## 5. Code architecture (`game/js/`)
`rng.js` `world.js` `weather.js` `bot.js` **[mechanics]** · `storage.js` `assets.js` `audio.js` `render.js` `ui.js` `main.js` `extras.js` **[integration]**

### 5.1 `PD.World` — everything from the scaffold API is kept:
```js
PD.CONFIG, PD.DIFFICULTY, PD.ZONES = ['sunny','rain','wind','snow'];
const w = new PD.World({ seed, config });
w.reset(seed?); w.startLevel(i); w.levelInfo(i); w.setMove(mx); w.setTarget(x); w.setPlayRange(xMin, xMax); w.action();
w.update(dt); w.drainEvents(); w.snapshot();
w.state, w.level, w.zone, w.lap, w.time, w.levelTime, w.score, w.hearts, w.heartsMax, w.combo, w.mult, w.bestCombo,
w.jar, w.jarTarget, w.starsTotal, w.goldTotal, w.zaps, w.missed, w.puffsPopped, w.jet{…}, w.wind{…}, w.snail{…},
w.ship { x, y, dir, vx, bob, roll, recoil, aim, turn, muzzleX, muzzleY, _px, /*NEW*/ stride /*0..1 walk phase*/, crouch /*0..1*/ },
w.items [{ id, kind, color, value, x, y, vx, vy, rot, spin, r, state, t, alpha, mark, markA, rising, _px, _py, /*NEW*/ claim /*null|'helper'*/ }]
```
Changes for this game (mechanics engineer):
- **Mama (ship):** walks at ≈ 22–30 px/s with eased turns at the limits. `stride` advances with distance walked
  (one stride ≈ 70 px; render picks `mama`/`mama_step` by `stride < 0.5`). `bob` = gait bounce: body rises ~2.5 px
  twice per stride (|sin|), `roll` = ±0.02 rad sway. During peek `crouch` eases 0 → 1 (body down ~6 px, render uses
  `mama_hup` when crouch > 0.5); on launch `recoil = 1` = a small hop up (render lifts her by recoil·6 px), event `fire`.
  No sea swell (zoneSwell can stay ≈ 1).
- **Launch:** from `muzzleX/Y` (constants above). Same solver.
- **Eggs:** tumble (`spin` 2–4 rad/s for eggs, 4–6 gold, 1.5–2.5 pinecone). A missed egg bounces softly on the grass
  (restitution ~0.35, a little roll) and fades — never cracks. Event `miss` as before.
- **Helper (NEW, the twist)** `w.helper = { on, state /*'off'|'enter'|'help'|'leave'*/, x, y /*428*/, vx, face, frame /*'idle'|'walk'|'catch'*/,
  t, timeLeft, cooldown, rimX, rimY, catches, _px }`:
  - When `combo` reaches **5** (`helperCombo`) and the helper is `off` with `cooldown` ≤ 0, she **enters** from the
    screen side farther from Pebble (start x = play-range edge ∓ 80, off-screen) and walks in (`enter`, ~1 s) → `help`.
    Event `helper {x, side}`.
  - In `help` (max `helperTime` 14 s; `timeLeft` counts down): she picks the falling or peeking egg whose `mark` is
    **farther than 230 px from Pebble** (`helperFar`, playtest 2026-12-23) and that she can reach in time (her speed `helperSpeed` 230 px/s, accel 900),
    sets `item.claim = 'helper'`, and walks so her rim is under the mark. She never targets pinecones; a pinecone that
    would land in her basket bounces off her leaf harmlessly (event `helperbounce`, counted as popped). If no target,
    she idles near the side of the play range farther from Pebble (but at least 140 px from him).
  - Catch test at her rim (half-width 30 + r·0.5, falling items crossing `rimY` 376). A catch = event
    `helpercatch {id, kind, x, y, value, points}`, scores exactly like a Pebble catch (combo +1, multiplier, nest +1,
    gold = 5×). Her frame shows `catch` for 0.45 s.
  - She **leaves** (`leave`, walks off the nearer side at 300 px/s, event `helperleave {reason:'streak'|'time'}`) when the
    streak breaks (a missed egg or a pinecone caught by Pebble) or `timeLeft` runs out; then `cooldown` =
    `helperCooldown` 12 s (playtest: 6 s made her a fixture). She comes back the next time the combo reaches a **multiple of 5** after the cooldown.
  - She and Pebble never block each other (no collision), but Pebble always gets the item if both could catch it
    (test Pebble first).
  - The level clear / reset / startLevel sends her off (state off, no event spam).
- **Bot:** ignores items with `claim === 'helper'` unless the helper is leaving. Skill 1 clears the first loop on Normal.
- Level 1 (Spring) on Normal must be very winnable for a 6-year-old; on Easy for a 4-year-old.
- **Events:** all scaffold events + `helper`, `helpercatch`, `helperbounce`, `helperleave`.

### 5.2 `PD.Weather` — as scaffolded. Zone ambient: sunny/spring = falling **petals** (pendulum tumble) + pollen motes;
rain/summer = 2 depth layers of rain + splashes on the grass (y ≈ 488–496) and rings on the stream; wind/autumn =
streaks + many **maple leaves** tumbling and following `wind.x`; snow/winter = 3 depth layers with pendulum drift.
Burst kinds: `'cannon'` = a puff of straw bits/dust at the nest on launch, `'dizzy'`, plus `sand` grass bits on hop/land.
< 180 particles.

### 5.3 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`;
`window.PD.debug` → `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill),
setAutoRestart(on), gotoLevel(i) }`.

## 6. Customisation slots
`hero` (Pebble), `star` (= egg; all three colours use it as a round sticker with a coloured ring; gold adds the halo),
`puff` (= pinecone), `bg_sunny|bg_rain|bg_wind|bg_snow` (replaces sky + hills + clouds; reeds, Mama, ground stay).

## 7. Performance rules
Pixel-exact full-screen layer blits, render interpolation (`_px/_py`, ship `_px`, helper `_px`), pre-warm the next
zone, capped backing store + adaptive quality + debounced resize, cached gradients.

## 8. Mobile (iPhone / iPad)
As in the scaffold: extended logical canvas, bottom-anchored 960×540 scene, sky extended per zone, clouds + reeds tiled
across the full width, ground mirrored to the sides, safe areas from `#safeProbe`, `World.setPlayRange()` = visible
meadow minus 50 px (Mama walks inside it; Sprout enters from just outside it), hop button ≥ 66 CSS px, Pointer Events
with capture, second finger = Frog Hop, iOS audio unlock, kid-proofing, manifest + icons.
