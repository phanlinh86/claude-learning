# Bon's Treasure Trails — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.DT`**, storage prefix `dt:`, helper key **`bon`**.
The code base is a **fork of `../duckling-rain-trails/`** (Bibi's Rain Trails) with global renames already applied
(`RT→DT`, `rt:→dt:`, `Bibi/bibi→Bon/bon`, asset file names too — the duckling art is still in place until replaced).
**Section 0 below is this game and OVERRIDES everything after it.** Sections 1–8 are the forked baseline spec (still
valid for every mechanic, field and event not mentioned in §0; read "garden bed" as "treasure map" etc.).

## 0. Bon's Treasure Trails (overrides)
### 0.1 Mapping of the fork (internal names are KEPT so the engine/tests keep working; only visuals/words change)
| internal name (kept) | baseline (rain trails) | THIS GAME |
|---|---|---|
| `bed` (layout.bed, 600 × 400 picture px) | sandy garden bed | **parchment treasure map** lying on the beach, torn edges, 4 shells/pebbles on the corners |
| guides (`drawGuide`) | raindrop dots, big start raindrop | **pirate-map dashes** (short rounded dashes every ≈ 26 px, r≈6 thick), start = a big glowing **gold star-coin** r≈20 + pulse ring + chevron |
| `water` (`drawWater`) | water ribbon | **sparkle trail**: a glowing ribbon (path colour on colour routes, else **sparkle gold `#F7B733`** with a cream core) with twinkling glints |
| `sprouts` (`drawSprout`) | two-leaf sprouts | **twinkles**: little 4-point sparkle stars that pop beside the trail; `hex` given → a tiny gold coin instead |
| goal `bud` + `bloom` event (`drawBud/drawFlower`) | a bud opens | **pirate flag on a tiny sand island**: `open` 0 = flag furled on a short pole, 1 = pole shot up, flag of the answer colour waving (no skull — a little star or wave emblem in white) |
| `ponds` + `pond` event (`drawPond`) | shape pond fills | **shape island**: the traced outline fills with turquoise lagoon water from the bottom up, with a sand rim; at fill 1 a tiny palm pops in the middle |
| `counts` + `count` event | N flowers pop | **N gold coins** pop along the numeral (`drawFlower` → `drawCoin`), counted aloud |
| goal `animal` + `critter` | garden animal | **island animal** (8): `parrot, monkey, seal, dolphin, turtle, octopus, whale, pelican` |
| `border` + `planted` + `plant` event (`drawPlanter`) | flowers in the flower box | **lantern rope**: a rope strung between two posts with 8 paper lanterns; a planted slot = that lantern lit in `hex` (warm glow) |
| `flyer` | flower flying to the box | a **sparkle comet** flying to the next lantern |
| `drop` (raindrop head) | raindrop under the finger | a small **glowing gold spark** at the trail end (Bon breathes onto it) |
| `splash` phase/event | Bon jumps in a puddle | **loop-the-loop**: Bon takes off from his rock, flies one vertical loop (radius ≈ 70 px) and puffs a **sparkle firework** over the sea (`weather.addFirework`) then lands |
| `butterfly` surprise | butterfly | **seagull** gliding over the cove (tap: loop + squawk) |
| `mole` surprise (`molehill`) | mole in a molehill | **crab** peeking out of a **sand hole** (tap: pops up, waves claws, clicks, sand puff) |
| moods `morning|noon|sunset|night` | times of day | **weather `sunny|breezy|rain|rainbow`** (chapter 0..3), all DAYTIME — no stars/moon/fireflies |
| `garden_art.js` → `DT.GardenArt` | | **`map_art.js` → `DT.MapArt`** with the SAME function names/signatures as §4.2 (+ `drawCoin`, `drawLantern`, `drawFlag`) |

### 0.2 NEW mechanic: Bon rides the finger (mechanics engineer, `world.js`)
`w.bon` gains a flight body (screen px): `w.bon.fly = { state, x, y, vx, vy, tilt, flap, s, _px, _py, _ptilt }`.
- `state 'perch'` — on his rock at `layout.bon` (render draws the normal mood frames, as now).
- `'takeoff'` — on `traceStart` (right route) he leaves the rock (≈ 0.25 s ballistic hop up towards the head).
- `'ride'` — while the right route is being traced: **critically damped spring** (k ≈ 160, ζ ≈ 0.8) towards a target
  `head + n·R`: the screen point of the trail end (`drop`) plus an offset `R` ≈ 0.75·flyH UP and slightly BEHIND the
  travel direction (so the finger never covers him and he "breathes" forward-down onto the spark). `tilt` = pendulum:
  `tilt += (clamp(vx/900, −0.45, 0.45) − tilt)·(1 − e^(−10 dt))`; `flap` phase speed 7 + |v|/120 Hz-ish.
- `'hover'` — finger lifted mid-route (tracePause / offPath): he hovers above the trail end, bobbing ±6 px, flap 6 Hz.
- `'home'` — at `traceDone` + ~0.5 s (or on step clear / rotation / Talk time) he flies back to the perch on an arc
  (apex 60 px above the higher end, ≈ 0.7 s) and lands with a small squash → `'perch'`.
- `'loop'` — the round-end loop-the-loop (replaces the puddle splash): take off, one vertical circle radius ≈ 70 px centred
  ≈ 160 px above the perch (≈ 1.1 s), the `splash` event at the top of the loop (x, y = the firework point), back home.
- `flyH` = `clamp(0.55·layout.bon.h, 96, 150)` screen px; expose `w.bon.fly.h`. `breath` = `{ x0,y0 (mouth, screen), x1,y1
  (spark, screen), on 0..1 }` while riding (render draws a soft gold cone of sparkles between them).
- Rotation / pause / Talk cancel → `home` immediately (snap if the perch moved). Deterministic (fixed steps), `_p*` for
  interpolation, bot sessions unaffected (Bon is visual — he never blocks input: pointerDown on a FLYING Bon is ignored;
  `pokeBibi`→`pokeBon` only on the perched Bon).
- Events: `bonFly {state, x, y}` on every state change (audio: wing whoosh on takeoff/home).

### 0.3 Art style (all artists) — original only; flat cartoon, chunky rounded shapes, outline ≈ 4 px (at viewBox 256) in a darker
tone of the fill, one-step cel shade + one soft highlight; no text, no fonts, no external refs, ≤ 1 light blur.
Answer palette unchanged (`DT.PALETTE`): red `#E84A4A`, blue `#3C8DE8`, yellow `#FFD23F`, green `#4CC26B`, orange
`#FF9A2E`, purple `#8E44AD`, pink `#FF8FC0` (+ dark/light as §3).
- **Bon** (`bon`): a round baby dragon, chubby, big head, **sea-foam mint body `#9FDCC8`** (shade `#72BBA6`, outline
  `#3F7F70`), **cream belly with soft scale stripes `#FFF1D0`** (shade `#EAD3A6`), little rounded **cream-gold horn nubs
  and 3 soft back spikes `#F3DCA0`** (outline `#B8945A`), small rounded **wings, pale mint membrane `#D6F3EA` with mint
  ribs**, a curly tail with a heart-shaped tip, big round eyes with catch-lights, pink cheeks `#F6B1A0`, two tiny nostrils.
  A **pirate bandana** on his head: **navy `#2F4A6E` with cream polka dots `#F6EBD2`**, knot + two little tails on the side.
  Clearly NOT any answer colour. 3/4 view facing RIGHT (towards the map). Distinct from Rio (`../dragon-egg-tunes/`, an
  orange-ish dino-valley dragon): check that file and make Bon look different.
- **Treasure map** (bed): parchment **`#F4E7C6`** (shade/stains `#E6D3A8`, edge burn `#CDAE78`), torn wavy edge, faint sea-
  blue wash at two corners `#CFE6E8`, a small compass rose (brown lines, no letters) in a corner, faint wavy sea lines; 4
  **shells / pebbles** holding the corners. Must stay LIGHT in every weather (rain: slightly darker + rain spots, ≥
  `#E2D3B0`) so every answer colour, the gold and the dashes read on it. Neutral dash colour: map brown **`#8A5A34`**
  (dark `#5E3A1E`); colour routes: dashes in the route colour with a white rim (yellow!).
- **Gold** (coins, star-coin start, sparkle trail): `#F7B733` base, `#C4841A` dark, `#FFE59A` light.
- **Environment — Dragon Rock cove** (must look clearly different from `../turtle-pirate-rocket/` (lagoon + lighthouse +
  palms + sandcastle) and `../puppy-pirate-map/` (cove + lighthouse + beach hut)): NO lighthouse, NO beach hut. Far: open
  sea with a **tall sea-stack arch rock whose ridge looks like a sleeping dragon's back (smooth, friendly)**, a distant
  small island with two palms, a **little pirate ship with patched cream sails at anchor**; mid: a **cliff on the left with
  a round cave mouth (Bon's home, a cosy nest inside)**, a **rope bridge** between two sea stacks, palm trees, big tropical
  leaves; ground: pale sand beach `#F3DDB0`-ish (warmer/darker than the map so the map reads), tide pools with shells,
  driftwood, beach grass, a wooden pier post at the edge. Skies: sunny `#7EC8F0 → #E9F7FF`, breezy `#9CD3EE → #F2F8F2`
  (more clouds moving faster), rain `#8FA6B8 → #D5DEE4` (soft grey-blue, warm lantern glow), rainbow `#8ACFEF → #FFF0D8`.
- Island animals (artist B, sticker style with white 4 px border, facing LEFT, bottom-centre anchor): parrot (teal-and-
  cream? NO — use a **scarlet-macaw-like parrot in red/blue/yellow is fine** since it is an answer of kind animal, not colour),
  monkey (brown), seal (grey with whiskers), dolphin (grey-blue, jumping pose on a little wave), turtle (green shell is
  fine), octopus (soft pink-coral, 8 curly arms clearly countable), whale (blue-grey with a water spout), pelican (white with
  a big orange beak pouch). Each must be recognisable by a 3-year-old at 90 px.

### 0.4 Files & owners (THIS game)
| Files | Owner |
|---|---|
| `game/assets/default/characters/bon_{idle,blink,talk,happy,cheer,think,oops,wave,point,splash,title}.svg` + NEW `bon_fly.svg`, `bon_fly2.svg` (wings up / down, body horizontal-ish leaning forward-down, mouth open slightly, `breath` point), `seagull.svg`, `seagull_flap.svg` (0 0 140 100, centre anchor, facing RIGHT), `sandhole.svg` (0 0 160 90, bottom-centre (80,88)), `crab.svg`, `crab_happy.svg` (0 0 120 120, bottom-centre (60,118); soft coral-salmon `#F49A7C` — NOT answer red: lighter/pinker, with cream belly; happy = claws up, eyes ^^), `icon.svg`; `tools/art_bon.py`; `docs/art/bon_hand.json` (`{"point":[x,y], "mouth":{"fly":[x,y],"fly2":[x,y]}}`); `docs/art/bon_sheet.png`, `docs/art/extras.png`. Delete butterfly/mole/molehill SVGs. | character artist A |
| `game/js/map_art.js` (`DT.MapArt`), `tests/unit/map_art.test.js`, `tools/map_sheet.js`, `docs/art/map_*.png`; delete `garden_art.js`, its test, `tools/garden_sheet.js` | character artist B |
| `game/assets/default/env/*` (`far_|mid_|ground_` × `sunny|breezy|rain|rainbow`, sun, clouds, cloud_rain, rainbow, glow), `particles/*` (+ `feather`, `coin`, `sand`, `spark`), `game/js/weather.js`, `tools/art_env.js`, `tools/env_scenes.js`, `tests/unit/weather.test.js`, `docs/art/env_*.png` | environment artist |
| `rng.js`, `trace.js`, `content.js`, `world.js`, `bot.js`, `tests/unit/run.js`, `tests/sim/*`, `docs/MECHANICS.md` | mechanics engineer |
| `i18n.js`, `voice.js`, `input.js`, `tests/unit/i18n_voice.test.js`, `docs/VOICE.md` | voice & input engineer |
| `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `index.html`, `css/style.css`, `tests/e2e/*`, `tests/visual/*` | lead |
Script order: rng, i18n, trace, content, world, weather, bot, storage, assets, audio, voice, input, **map_art**, render, ui, main.

### 0.5 Weather (`DT.Weather`, same API as the fork) — `NAMES = ['sunny','breezy','rain','rainbow']`, `ambient.mood` /
`ambient.env` are these names. sunny: light motes + sun glints on the sea (`ambient.glint`); breezy: wind 90, leaves and
sand grains blowing, `ambient.wind` 0..1 (render sways palms/lanterns, flags), faster clouds; rain: a warm shower (≈ 55
slanted streaks, alpha ≤ 0.35, 30 % density over `keep` boxes), ripples on tide pools, `ambient.rain` 0..1 (audio rain loop),
`ambient.lamps` 0..1 (lanterns/cave glow), darker clouds `ambient.clouds`; rainbow: rain stopping + `ambient.rainbow` 0..1,
sparkle motes. NO stars, NO moon, NO fireflies (`ambient.stars = ambient.moon = 0`). Effects API: `addSplash(x,y,n)`,
`addSoil(x,y,n)` (sand puff for the crab — keep the name, sand colour), `addSparkles(x,y,n,color)`, `addPetals(x,y,n,color)`
(confetti of that colour for the flag pop), NEW `addFirework(x, y, colors[])` (a ring burst of ≈ 40 sparkle particles with
gravity + fade, 2 rings), NEW `addFeathers(x,y,n)` (seagull), NEW `addCoins(x,y,n)` (little gold glints). Particle cap 120.

### 0.6 Voice — helper **Bon** (EN "Bon"; VI "Rồng Bon" in titles, "Bon" in lines), a cheerful tiny dragon: pitch ≈ 1.2,
rate ≈ 0.9. Title EN "Bon's Treasure Trails", VI "Rồng Bon Vẽ Đường Kho Báu"; logo lines "Bon's" / "Treasure Trails",
VI "Rồng Bon" / "Vẽ Đường Kho Báu". All §6 keys kept, words re-themed: routes / dashes / map / sparkles / flags / coins /
lanterns / loop-the-loop. Weather lines: `weather.0..3` sunny ("Sunny day on Dragon Rock!"), breezy ("Whoosh! A breezy
day — the sails are flapping!"), rain ("A warm rain shower! Pitter-patter on the map!"), rainbow ("The rain stopped. Look, a
rainbow over the sea!"). Island animals VI: "con vẹt", "chú khỉ", "hải cẩu", "cá heo", "chú rùa", "bạch tuộc", "cá voi",
"bồ nông". Sounds (`sound.<animal>`): parrot "Hello! Hello!"/"Xin chào! Xin chào!", monkey "ooh-ooh aah-aah"/"khẹt khẹt",
seal "ar-ar-ar"/"áp áp áp", dolphin "eee-eee"/"ét ét"; traits for turtle (carries its shell), octopus (eight arms), whale
(spouts water high up), pelican (a big beak pouch to scoop fish), dolphin (jumps out of the water), seal (claps its flippers),
parrot (can talk). Never mention fire burning — Bon breathes **sparkles**.

### 0.7 Audio (lead): sparkle-breath loop while `w.flowing` (soft filtered noise "fffh" + twinkly high sine blips, pitch by
progress), wing whoosh on `bonFly`, star "ting" on start, twinkle pips, flag "fwip" + flutter, island "bloop + rustle",
coin clink rising per count, animal calls (parrot "hello" squawk, monkey ooh-aah, seal bark, dolphin squeaks, turtle plod,
octopus bloop-bloop, whale low hum + spout, pelican clack), wrong "boing", lantern "ting-glow", loop whoosh + firework
crackle, seagull squawk, crab click-click, sea waves ambience always (+ gusts when breezy), rain loop by `ambient.rain`,
cheerful island music per weather (ukulele-ish plucks, marimba), ducked under speech.


---
# Baseline (forked from Bibi's Rain Trails) — superseded by §0 where they differ

Requirement: `../REQUIREMENT.md`. Namespace **`window.DT`**, storage prefix `dt:`. Classic `<script>` files, no build step,
node-safe at load (touch the DOM lazily). The code base is a **copy of `../panda-bakery-icing/`** (Mochi's Icing Bakery:
trace engine `trace.js`, state machine, rounds / chapters / Talk time, hints / idle / assist / magic, voice, input,
storage, loud audio with volume, ui, main, tests) with global renames already applied: `IB → DT`, `ib: → dt:`,
`Mochi/mochi → Bon/bon` (asset file names too — the panda art is still in place until replaced). When a detail is
missing here, do what `../panda-bakery-icing/docs/*.md` say (proven baseline). The outdoor times-of-day environment
(sky, sun/moon, clouds, far/mid/ground tiles, weather) follows `../hedgehog-chalk-dots/` (Tobi's Chalk Dots) instead of
the bakery's kitchen. Target: iPhone + iPad Safari first, portrait and landscape.

## 1. What changes versus Mochi's Icing Bakery
| Mochi's Icing Bakery | Bon's Rain Trails |
|---|---|
| panda baker, icing bag in the paw | **Bon** (`bon`), a fluffy pale-butter duckling in a teal rain hat + teal rain boots; nothing in the hand |
| kitchen, seasons through a window | **rainy back garden** outdoors, **times of day** morning (drizzle) → noon (rain shower) → sunset (rainbow) → night (stars, fireflies) |
| tray + a row of icing bags / choice cookies; **pick, then trace** | one wide **garden bed** (sandy soil, 600 × 400 picture px); **2–4 glowing paths on the bed at once; the child chooses by tracing** (no pick step, no choice row) |
| icing flows under the finger | **rainwater** runs along the traced part (a glossy ribbon: path colour on colour paths, water blue otherwise); **sprouts** pop beside it every ≈ 70 px |
| chips tapped onto the cookie | count: after the numeral is traced, **N flowers pop up along it** one by one, counted aloud (no tapping) |
| animal cookie walks an icing road home | animals: a winding path from a start raindrop to a **garden animal** at the far end; water reaches it → it hops and makes its sound |
| cookie hops onto the cooling rack | each finished ask **plants a flower** (its colour) in the **window flower box** (`border`, 8 slots, persists through the chapter) |
| bird / mouse-in-sack surprises | **butterfly** (flutters over the garden) / **mole** peeking out of a molehill beside the bed |

## 2. Screen and layout (same maths as the bakery §2; renamed fields)
- Short side 720 logical px; landscape `H=720, W=clamp(round(720×aspect),960,1600)`; portrait `W=720, H=clamp(...)`.
  Screen = world space, y down. `ins` = safe-area insets (logical px).
- `World.setViewport(W, H, ins)` → `layout = { W, H, ins, portrait, tall, groundY, frame, bubble, hud, keep[], safe,`
  - `bed: {x, y, w, h, s}` — the INNER garden bed (authoring box **600 × 400** picture px, `w = 600 s`). There is no
    choice row any more, so the bed gets that room: landscape right of Bon, as large as fits under the bubble/HUD and
    above `groundY − 20`; portrait full width (minus 24 px margins) below the bubble; `s` ≤ 1.6. The rim/edging drawn by
    `GardenArt.drawBed` is ≤ `frame` (18) px outside it.
  - `bon: {x, y (FEET), h, w}` — landscape h 250 bottom-left; portrait h 210 below / beside the bed (as the bakery's mochi).
  - `border: {x, y, w, h, size, slots[{x, y}] (8)}` — the window flower box (planter) strip where planted flowers go
    (flower size 46–64 px). Placement as the bakery's rack (landscape: left column above Bon's head under the bubble;
    portrait: a strip between the bed and the ground or under the bubble). Never under the bubble / HUD.
  - `molehill: {x, y (bottom), w 120, h 70}` beside the bed (where the bakery's sack was); `flyY` = the butterfly lane.
- Nothing the child must touch under the HUD or the bubble.

## 3. Art style guide (ALL artists)
- **Original only.** Web search for reference only; never copy a known character/brand (no Psyduck, no Donald/Daisy,
  no Peppa, no Pingu…), no logos, no text in art.
- Flat cartoon, chunky rounded shapes, big friendly eyes with a white catch-light, rosy cheeks. Outline ≈ 4 px (at viewBox
  256) in a darker tone of the fill (never pure black). One-step cel shading + one soft highlight upper-left.
- SVG: no `<text>`, no fonts, no scripts, no external refs, ≤ 1 light `feGaussianBlur`. `width`/`height` = viewBox.
- **Answer palette (exact hex, base/dark/light)** — unchanged (`DT.PALETTE` in `content.js`): red `#E84A4A/#A8282E/#F7A0A0`,
  blue `#3C8DE8/#1F5BA8/#A6CCF5`, yellow `#FFD23F/#C99A12/#FFEB9C`, green `#4CC26B/#2A8343/#A8E6B8`, orange
  `#FF9A2E/#C4650C/#FFCB8E`, purple `#8E44AD/#6840A8/#D2BDF3`, pink `#FF8FC0/#C9558A/#FFCCE2` (pink from age 5).
  Below age 5 never blue+purple, red+green, yellow+orange, green+orange together on one bed.
- **Bon**: a round baby duckling, body **pale butter cream `#FFF1C2`** (shade `#EBD397`, outline `#B8925A`, fluffy
  tuft of 3 feathers on the head), bill and feet **soft peach `#F5A878`** (shade `#D9845A`) — clearly NOT the answer
  yellow/orange; big round eyes, pink cheeks `#F6B1A0`; a **teal rain hat (sou'wester) `#4E9A9A`** (shade `#367474`,
  light `#7EC2BE`) and matching **teal rain boots**. Distinct from Dee (Forest Memory) and Mimi (Splash Rocket).
- **Garden bed**: pale warm **sandy soil `#EFE2C6`** (subtle darker speckles `#E2D1AE`, a few tiny pebbles), edged by a
  low rounded wooden border `#B98A5A`/shade `#8E6238` with moss tufts `#8DBE6A` and a few small grass tufts; it must stay
  LIGHT in every mood (night: lantern-lit, ≥ `#C9BFA8`) so every answer colour and the water blue read on it.
- **Water / rain blue** (neutral guide + water ribbon on non-colour paths): `#4FB3E8` base, `#2A7DB8` dark, `#BDE6FA`
  light. Guide raindrops for non-colour paths are this blue; on colour paths they are the path colour (with a white rim
  so yellow reads on sand).
- **Garden (environment)**: a cosy rainy back garden — a cottage wall/back door with a window flower box at the far left
  (optional), wooden fence, hedges, a tool shed, a little greenhouse, round shrubs, puddles on a stepping-stone path,
  vegetable rows, a rain barrel. Calm, slightly desaturated greens and warm wood so the bed and the answers pop.
  Must look clearly different from Toto's Rainy Garden Puzzle (`../monkey-rain-garden/`: cottage + greenhouse + picket
  fence): use a **brick garden wall with an arched wooden gate, a tall hedge, a rain barrel, bean poles, a wheelbarrow**.
  Moods (`morning | noon | sunset | night`) skies as Tobi's Chalk Dots but rainy-day: morning `#C9DDE6 → #FFF1DA` (soft
  drizzle, pale sun), noon `#9DB9CC → #DCE8EE` (grey-blue rain-shower sky, darker clouds), sunset `#F6A982 → #FFE3B6`
  (lilac top `#B58FC4`, rainbow), night `#1F2A52 → #46527E` (moon, stars, fireflies, a glowing lantern on the gate).

## 4. Assets and art modules (paths relative to `game/assets/default/`)
### 4.1 Bon, surprises & icon — character artist A (`tools/art_bon.py` generator)
| File | viewBox | Notes |
|---|---|---|
| `characters/bon_{idle,blink,talk,happy,cheer,think,oops,wave,point,splash}.svg` | 0 0 300 300 | 3/4 view facing RIGHT (towards the bed), eyes on the child, **feet anchor (150, 292)**, identical body every frame; happy = big smile; cheer = wings up, eyes ^^; think = head tilt, wingtip on chin; oops = "hmm?" (never sad); talk = bill open; wave = wing high; point = wing pointing up-right; splash = jumping (feet tucked, wings out, body 20 px higher — the anchor stays at 292) |
| `characters/bon_title.svg` | 0 0 300 300 | title pose: waving, holding a small open umbrella (teal + cream stripes) over her head |
| `characters/butterfly.svg`, `butterfly_flap.svg` | 0 0 120 100 | a cute round butterfly facing RIGHT, centre anchor; wings lilac-blue `#9FB6F0` + soft coral `#F7B39B` spots (a surprise, never an answer); flap = wings folded up |
| `characters/molehill.svg` | 0 0 160 90 | a mound of dark soil `#8A6A4E`/`#6E523A` with a few pebbles and a sprout, **bottom-centre anchor (80, 88)** |
| `characters/mole.svg`, `mole_happy.svg` | 0 0 120 120 | a velvety grey-brown mole `#7A6A66` with a pink nose `#F29AA6`, tiny round glasses-free eyes, big pink paws; seen from the front peeking up; **bottom-centre anchor (60, 118)** (render clips it at the molehill top); happy = eyes ^^, paws up |
| `icon.svg` | 0 0 512 512 | Bon with her umbrella beside a glowing raindrop path that ends in a big flower, full-bleed rainy-garden background with a rainbow, no text |
Delete the panda / bird / mouse / sack SVGs once replaced (nothing else may reference them). Write the wing-tip point of
the `point` frame to `docs/art/bon_hand.json` (`{"point": [x, y], …}` for every frame; render uses it for the hint).
Contact sheets: `docs/art/bon_sheet.png` (all frames at 210 px and 3× on light / grass / dark), `docs/art/extras.png`.

### 4.2 Garden art — character artist B: `game/js/garden_art.js` → `DT.GardenArt` (canvas 2D + Path2D, node-safe at load)
Replaces `cookie_art.js` (delete it at the end; keep its proven helpers by copying them). All functions draw at the
current transform; sizes in the caller's units. Picture-px functions are called by render inside the bed transform
(`translate(bed.x, bed.y); scale(bed.s)`).
- `drawBed(ctx, box, opt{mood, night, glow 0..1})` — `box` = layout.bed (screen px) + `frame`: sandy soil, speckles,
  wooden edging with moss, soft inner shadow; `glow` = a gentle warm edge glow (finish); night: a soft lantern light pool.
- `drawGuide(ctx, path, state, opt{hex, dark, pulse, glow, alpha, dim, start: bool})` — picture px: the REMAINING part
  of the path as raindrop-shaped dots every ≈ 26 px (pointing along the travel direction), r ≈ 7; the **start** (head)
  as a big glowing raindrop r ≈ 20 with a white catch-light and a soft pulsing ring (`pulse` 0..1), and a small arrow
  chevron showing the direction; multi-stroke glyphs: small numbered badges at each later stroke's start. `dim` fades it
  (0.55 alpha), `glow` adds a bright halo (hint).
- `drawWater(ctx, pts, width, opt{hex, wet 0..1, time})` — picture px: the traced part as a glossy water ribbon: base
  colour `hex` (water blue `#4FB3E8` when null) with a darker edge, a lighter centre highlight, little moving glints
  (`time`), round caps. width ≈ 20.
- `drawSprout(ctx, size, grow 0..1, opt{rot, hex})` — a tiny two-leaf sprout (grows from 0), optional tiny flower head
  `hex` when grow > 1 (bloomed).
- `drawFlower(ctx, hex, size, opt{open 0..1, sway, face})` — a simple 5-petal garden flower of the answer colour (dark
  petal edge, light centre ring, yellow-brown centre; for the yellow flower an orange-brown centre) on a short stem with a
  leaf; `open` 0 = closed bud (petal colour peeking from a green calyx) → 1 = fully open (petals overshoot slightly);
  `face` (bool) adds a tiny happy face in the centre (used for the big end-of-path flower).
- `drawBud(ctx, hex, size, open, opt)` = `drawFlower` with a taller stem (the goal at the end of a colour path).
- `drawPond(ctx, pts, fill 0..1, opt{time, alpha})` — picture px: a closed shape outline filled with rainwater from the
  bottom up (`fill`), ripple rings and a highlight, a soft blue rim.
- `drawAnimal(ctx, animal, size, opt{happy, hop, look})` — a garden animal sticker (full body, white sticker border
  4 px so it reads on sand): `frog, bee, bird, cat, dog, mouse, snail, rabbit`. Facing LEFT (towards the path start).
  `happy` = eyes ^^ / mouth open. Centre-bottom anchor at (0, 0) — the animal stands ON the point.
- `drawPlanter(ctx, border, opt{night})` — the window flower box: a wooden box (terracotta-red is an answer colour —
  use weathered blue-grey wood `#8FA3AD`/shade `#6B7F89`) with soil on top; slots are where flowers stand.
- `drawDrop(ctx, size, opt{glow, squash})` — the glowing raindrop "finger head" that rides under the finger.
- `drawIcon(ctx, thing, size)` — Talk-time pictures (`thing` = `{kind:'color'|'shape'|'number'|'letter'|'animal'|
  'flowers'|'sum'|'word', …}` as the bakery's `drawIcon`; flowers = N small flowers in a cluster for counting).
- `drawGhostHand(ctx, size, press)` — keep the bakery's.
- `SHAPES` drawn by `DT.Trace.SHAPE_UNIT` so the pond matches the traced outline exactly.
Contact sheets: `tools/garden_sheet.js` → `docs/art/garden_*.png` (bed in 4 moods, guides at 3 states, water, flowers all
colours open 0 / 0.5 / 1, ponds, all animals normal / happy at 1× and 3×). Unit test `tests/unit/garden_art.test.js`
(every function draws without throwing on a stub/real canvas, every animal and colour exists). ≥ 2 improvement rounds.

### 4.3 Environment — environment artist (`tools/art_env.js`, `tools/env_scenes.js`, `game/js/weather.js`)
Same files, anchors and recipe as Tobi's Chalk Dots (`../hedgehog-chalk-dots/tools/env_scenes.js` header):
`env/far_<m>.svg` (0 0 1200 720), `env/mid_<m>.svg` (0 0 1200 300), `env/ground_<m>.svg` (0 0 1200 260), `sun.svg`,
`moon.svg`, `cloud_a.svg`, `cloud_b.svg` (+ new `cloud_rain.svg`: a soft grey-blue rain cloud), `glow.svg`,
`rainbow.svg` (0 0 1200 600, a soft pastel arc, alpha-friendly) for the rainy garden (§3). `envLayout()` / `tileXs()` are
copied verbatim into render.js by the lead, so keep them pure. Recipe night lamps → the **gate lantern(s)** glow.
Ground: a lawn with a stepping-stone path and puddles that catch the sky (puddles in the ground tile). Particles
(`particles/*.svg`, 32×32): `rain` (a thin slanted streak), `drop` (a round raindrop), `ripple` (a ring), `splash`,
`sparkle`, `star`, `firefly`, `petal`, `leaf_a`, `mote`, `confetti_a`, `confetti_b`, `soil` (a brown crumb), `puff`.
- **`weather.js` → `DT.Weather`**: port `../hedgehog-chalk-dots/game/js/weather.js` (same API: `resize`, `setWeather`,
  `setParty`, `update`, `burst`, `particles[]`, `stars[]`, `ambient{… lamps …}`) and make the moods rainy: morning a
  light drizzle (few thin streaks) + motes; noon a **rain shower** (≈ 60 slanted streaks, ripples on the ground band /
  puddles, `ambient.rain` 0..1, darker clouds `ambient.clouds`); sunset rain stopping (a few drops) + `ambient.rainbow`
  0..1 + petals; night stars + fireflies + `ambient.lamps`. Add `addSplash(x, y, n)` (water droplets with gravity +
  a ripple; round-end puddle splash), `addSoil(x, y, n)` (mole), `addSparkles(x, y, n, color)`, `addPetals(x, y, n, color)`
  (a bloom burst in the flower's colour). Rain must not hide the bed: streak alpha ≤ 0.35 and `keep` boxes (bed, HUD,
  bubble) get only 30 % of the density. `ambient.rain` also drives the audio rain loop.
Composed scenes at 1556×720, 960×720, 720×1556 per mood + seam test into `docs/art/` (draw a placeholder bed box so
you can judge contrast).

## 5. Code architecture (`game/js/`)
| File | Owner |
|---|---|
| `rng.js`, `trace.js`, `content.js`, `world.js`, `bot.js` (+ `tests/unit/run.js`, `tests/sim/*`, `docs/MECHANICS.md`) | mechanics engineer |
| `i18n.js`, `voice.js`, `input.js` (+ `tests/unit/i18n_voice.test.js`, `docs/VOICE.md`) | voice & input engineer |
| `garden_art.js` (+ `tests/unit/garden_art.test.js`, `tools/garden_sheet.js`) | character artist B |
| `characters/*`, `icon.svg` (+ `tools/art_bon.py`) | character artist A |
| `env/*`, `particles/*`, `weather.js` (+ `tools/art_env.js`, `tools/env_scenes.js`) | environment artist |
| `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `index.html`, `style.css`, `tests/e2e/*` | lead |
Script order: rng, i18n, trace, content, world, weather, bot, storage, assets, audio, voice, input, garden_art, render, ui, main.

### 5.1 Trace paths (`trace.js`) — keep the bakery's engine and API. Add a **`label`-free `kind:'road'` variant
`{kind:'road', from, to, bumps, amp}`** if needed for long winding animal paths, and `{kind:'stroke', id, cx, cy, w, h}` is
used for colour paths (wave / zigzag / arc / line / loop). Every path must fit its **slot** (§5.2) with ≥ 16 px margin.

### 5.2 Content (`content.js` → `DT.Content`)
```
DT.PALETTE, DT.SHAPES, DT.ANIMALS = ['frog','bee','bird','cat','dog','mouse','snail','rabbit']
DT.AGE_TOPICS = { 3:['colors','shapes','size','animals'], 4:['colors','shapes','count','animals'],
  5:['shapes','count','letters','animals'], 6:['lower','initial','add','count'], 7:['initial','add','sub','oddeven'] }
DT.Content.makeRound(topic, {age, lang, rng, roundIndex, level, surprise}) → round   // pure, deterministic, self-checked
DT.Content.makeTalk(topic, {age, lang, rng}) → talk   // {promptKey, params, show: thing|null, choices:[{id, thing, value}], answer}
DT.Content.topicsFor(age, rng, lastTopics); DT.Content.validate(round) → null | reason
round = { topic, age, lang, roundIndex, surprise: null|'butterfly'|'mole',
  steps: [ { layout: 'rows'|'cols',
     paths: [ { id, spec (DT.Trace spec, picture px), what 'stroke'|'shape'|'number'|'letter'|'road',
                color (palette key) | null, label {kind, value, …} (what it IS: color / shape (+size) / number / letter /
                animal), goal null | {kind:'bud', color, x, y} | {kind:'animal', animal, x, y},   (picture px)
                nameKind, nameValue } ],
     answer (path id), promptKey, params, nameKind, nameValue, count (count topic: N flowers) | 0 } ] }
```
- **Steps per round: 2** (warm-up round 0: step 1 has ONE path, step 2 has the fewest choices). Paths per step by age:
  colours 2 / 3 / 4 (ages 3 / 4 / 5+), shapes 2 / 3 / 4, size 2, count 2 / 2 / 3 (age 3 / 4 / 5+), animals 2 / 3 / 3,
  letters & the rest 3.
- **rows** layout (colors, animals): one path per row, rows evenly spaced in y (n = 2: y 120 / 280; 3: 75 / 200 / 325;
  4: 60 / 160 / 260 / 340), the path runs left → right from x ≈ 50 to x ≈ 470; the goal stands at x ≈ 535 on the row
  (bud for colours, animal for animals). Colour paths: strokes line / wave / zigzag / arc (+ loop at age ≥ 5), amplitude ≤
  0.42 × row gap; every row a different stroke shape where possible. Animal paths: a gentle winding road (1–2 bumps).
- **cols** layout (shapes, size, count, letters, …): one glyph / shape per column (n = 1: cx 300, h 280; 2: cx 170 / 430,
  h 250; 3: cx 105 / 300 / 495, h 210, glyph width ≤ 170; 4: cx 80 / 227 / 373 / 520, h 150, width ≤ 130); centre y 200.
  Shapes: outline size ≈ h; size topic: the same shape twice, big (h 260) and small (h 150).
- Paths of one step never come within 40 px of each other (validate) — except rows' starts which are ≥ 90 px apart.
- **colors**: "Red! Trace the red path to the red flower!" — the asked colour + distinct others (colour-blind rule).
- **shapes**: circle / square / triangle / star / heart / rectangle (age ≥ 5) / diamond (≥ 5); guide hex = water blue.
- **size** (age 3): same shape big + small: "Trace the BIG circle!".
- **count**: N per round: round 0 1–2, round 1 2–3, rounds 2–3 age 3–4: 3–5, age 5: 4–10, age 6+: 5–12; choices =
  distinct numerals (prefer N±1, N±2), `count: N` → after the trace N flowers pop along the numeral, counted aloud.
- **animals**: by sound or trait (`p.animals {animal, clue:'sound'|'trait'}`); 3 distinct animals; the asked one varies.
- **letters / lower / initial / add / sub / oddeven**: as the bakery's pick-cookie choices, now as glyph paths in columns.
- Warm-up: round 0 step 0 = one path, the easiest (line / circle / numeral 1 / letter with one stroke). Content varies
  every round; no repeated stroke/shape/animal/answer back to back. Every round validated (each path completes with the
  bot follower; exactly one right path per step).
- Prompt keys/params: `p.colors {color}`, `p.shapes {shape}`, `p.size {size, shape}`, `p.count {n}`, `p.animals {animal,
  clue}`, `p.letters {letter}`, `p.lower {letter}`, `p.initial {word}`, `p.add {a,b}`, `p.sub {a,b}`, `p.oddeven
  {parity}`; `p1.*` = the same keys used when there is only ONE path ("Trace the red path!") — main falls back to `p.*`.

### 5.3 `DT.World` (headless, deterministic; sub-steps ≤ 1/120 s; `_p*` + `alpha` interpolation)
Phases per step: `in` (paths pop in staggered 0.12 s, goals pop) → `ask` → `trace` (interactive) → `reward` (bloom / pond /
count / hop ≈ 1.4–2.6 s; other paths fade out) → `plant` (a flower flies from the reward point to the next free
`border` slot on a ballistic arc, lands with a squash, ≈ 0.8 s) → `clear` (the bed's water + sprouts fade 0.4 s) → next
step. After the last step: `splash` (Bon jumps into her puddle: mood `splash`, `w.bon.jump` arc ≈ 70 px, a big water
splash at her feet, the border flowers bounce in a wave) → `roundDone` → next round.
**Choosing by tracing** — `pointerDown(x, y)`:
1. On Bon → `pokeBon`. On the butterfly / mole → surprise taps. Else if the press is within `startR` (= tol·1.3, ≥ 60
   screen px) of a path's current head (its start, or the end of the water after a lift): that path becomes the
   **candidate**. Ties → the nearest.
2. A candidate that is the RIGHT path: tracking starts as in the bakery (`DT.Trace.track`, forward only, `traceStart`).
3. A candidate that is a WRONG path: nothing is drawn; once the finger has moved ≥ `wrongSlide` (36 px) while staying
   within tol of that path → `wrong` (a mistake: the path wiggles `wob`, its dots flash, the press is consumed until
   lift). A tap (< 24 px, < 0.45 s) on any start → `nameTap {id, right}` (never a mistake): Bon names it.
4. A press anywhere else on the bed → `offTap` (never a mistake; the right path's start pulses); magic rain on → the
   right path advances by the finger's movement anywhere on the bed (bakery `advance`).
Tolerance `tol` by age (picture px → × bed.s on screen, but ≥ 34 screen px): 3: 46, 4: 42, 5: 38, 6+: 34. Hint after 2
misses or 8 s without progress (cooldown 6 s): `w.hintHand` slides along the right path from its head. Assist ("magic
rain") after 3 misses on one step or 20 s without progress after 2 hints. Idle nudges 12 → 18 → 27 → 30 s.
Rotation / pause / Talk cancel the press (the trace keeps its progress).
**Render contract (fields render.js reads):**
```
w.layout      §2 (+ keep[], frame)
w.paths[]     {id, spec, path (DT.Trace path, picture px), what, color, hex (guide colour), label, goal, right (bool),
               state 'in'|'idle'|'tracing'|'done'|'out', st (DT.Trace state: stroke, done, total, complete),
               pop 0..~1.1 (scale of dots + goal, easeOutBack), wob (picture px, horizontal shake), flash 0..1 (wrong),
               glow 0..1 (hint), dim 0..1 (other paths during reward → fade), alpha, _ppop _pwob}
               → GardenArt.drawGuide(ctx, p.path, p.st, {hex, pulse, glow, alpha, dim, start: p.state !== 'done'})
w.water[]     {id, pts [[x,y]…] picture px (the traced part, = DT.Trace.drawn), hex | null, wet 0..1, alpha}
w.sprouts[]   {x, y (picture px), rot, grow 0..~1.2, hex | null (bloomed flower colour on count / finish), alpha, _pgrow}
w.goals[]     {pathId, kind 'bud'|'animal', color, hex, animal, x, y (picture px), size (picture px), open 0..1 (bud),
               hop (picture px up), happy (bool), pop, alpha, _popen _phop}
w.ponds[]     {pathId, pts (closed outline, picture px), fill 0..1, alpha, _pfill}
w.counts[]    {i (1..N), x, y (picture px), hex, s 0..~1.15, _ps}   count flowers along the numeral (count aloud on pop)
w.flyer       null | {x, y (SCREEN px), hex, size, rot, t, _px _py}   the flower flying to the flower box
w.planted[]   {slot, hex, s 0..~1.15, sway, bounce (px), _ps}   flowers in the border (persist through the chapter)
w.drop        {x, y (picture px), state 'hidden'|'head'|'trace', s, squash, _px _py}   the raindrop riding the finger/head
w.hintHand    null | {x, y (SCREEN fingertip), press 0..1, alpha, t, pts}
w.bon        {x, y (feet), h, w, mood idle|talk|happy|cheer|think|oops|wave|point|splash, moodT, blink, look −1..1, jump (px up), _pjump}
w.butterfly   null | {x, y, dir ±1, state 'fly'|'loop', flap 0..1 (> 0.5 → butterfly_flap.svg), t, size 90, _px _py}
w.mole        null | {x, y (molehill bottom), peek 0..~1.15, happy, taps, glow, _ppeek}
w.bedGlow 0..1 (finish), w.flowing (bool, water is running — audio loop; pitch by the right path's st.total), w.magic
w.talk        {topic, promptKey, params, show: thing | null, choices [{id, thing, value}], answer, answerId, glowAnswer}
```
**Events** (`world.drainEvents()`; `x, y` = SCREEN px for effects): never a mistake: `nameTap`, `offTap`, `offPath`, `soft`.
`session {levels}`, `level {level, topic, weather}`, `round {round, topic, surprise, steps}`, `pathPop {id, x, y}`,
`ask {promptKey, params, step, steps, first, n (paths), what, nameKind, nameValue, x, y (right head)}`,
`nameTap {id, right, nameKind, nameValue, what, color, x, y}`, `wrong {id, got{nameKind,nameValue}, want{nameKind,
nameValue}, what, streak, misses, x, y}`, `traceStart {id, resume, magic, x, y}`, `traceProgress {total, x, y}` (25/50/75 %),
`strokeDone {i, n, x, y}`, `tracePause {total}`, `offPath {n, x, y, hx, hy}`, `offTap {x, y, hx, hy}`, `sprout {x, y}`,
`traceDone {id, what, value, color, magic, x, y}`, `bloom {color, x, y}` (bud opens), `pond {shape, x, y}`,
`count {i, n, x, y}` (a count flower pops — count aloud HERE), `countDone {n}`, `critter {animal, x, y}` (the animal
hops — its sound), `plant {slot, n, hex, x, y}`, `stepDone {step, steps, last}`, `splash {x, y}`, `roundDone {round,
stars, misses}`, `hint {x, y, idle?}`, `assist {magic: true, x, y}`, `idle {n, promptKey, params}`, `pokeBon
{promptKey, params}`, `soft`, `butterfly {x, y}`, `butterflyTap {x, y}`, `mole {x, y}`, `moleTap {x, y, taps}`, `talk`,
`talkAsk`, `talkResult`, `levelDone {level, stars}`, `sessionDone {stars, flowers, gallery: [hex…]}`.
`pointerDown` returns `'butterfly'|'mole'|'trace'|'wrongPath'|'press'|null`; `pointerUp` returns `'nameTap'|'wrong'|
'offTap'|'tracePause'|'traceDone'|'pokeBon'|'soft'|null`.

### 5.4 `DT.Weather` — §4.3. ### 5.5 `DT.Bot` — traces the right path with p = skill (else starts a wrong path and slides
40 px first), drives only the input API (pointerDown / Move / Up with real coordinates), answers Talk time.
### 5.6 Test hooks — URL `?speed=N&bot=1&autostart=1&autorestart=1&seed=N&mute=1&debug=1&age=N&lang=en|vi&level=N&novoice=1&skill=x`
(never saved); `DT.debug` (live getters via `Object.defineProperties`): `world`, `answer()` → `{id, pts: [screen points
along the right path], x, y (head)}`, `pathScreen(id)`, `bonScreen()`, `butterflyScreen()`, `moleScreen()`, audio gains.

## 6. Voice, language — helper **Bon** (EN "Bon"; VI "Rồng Bon" in titles, "Bon" in lines; TTS VI says "Bon"),
a cheerful little duckling: pitch ≈ 1.25, rate ≈ 0.9. Title EN "Bon's Rain Trails", VI "Rồng Bon Dẫn Nước Tưới Vườn";
logo lines "Bon's" / "Rain Trails", VI "Rồng Bon" / "Dẫn Nước Tưới Vườn".
- Prompts (3 wordings each): `p.colors` "Red! Trace the red path to the red flower!" / "Màu đỏ! Bé vẽ theo đường màu đỏ
  đến bông hoa đỏ nhé!"; `p.shapes` "Trace the triangle!" / "Bé vẽ theo hình tam giác nhé!"; `p.size` "Trace the BIG circle!";
  `p.count` "Trace the number three!" / "Bé vẽ số ba nhé!"; `p.animals` sound "Who says ribbit? Trace the path to the frog!"
  / "Ai kêu ộp ộp? Bé vẽ đường đến chú ếch nhé!", trait "Who carries its house? Trace the path to the snail!"; letters "Trace
  the letter B!"; others as the bakery's but "trace". `p1.*` single-path versions. `trace.go[]` (after a right tap on the
  start: "Yes! Now slide your finger along the raindrops!"), `name.tap` ("That's the blue path!", "That's the circle!",
  "That's number 4!", "That's the bee!"), `wrong.*` ("That's the circle. Let's trace the triangle!"), `offTap[]` ("Start at
  the big raindrop!"), `offPath[]` ("Follow the raindrops!"), `trace.progress[]` ("Splish!", "Here comes the water!"),
  `trace.stroke[]` ("Now the next line!"), `trace.done.<what>[]` ("A red path! The water's there!"), `bloom[]` ("Look,
  it's blooming!"), `pond[]` ("A triangle pond!"), `count.<1..20>`, `countDone` ("Three flowers!"), `critter.<animal>`
  ("Ribbit! Thank you, says the frog!"), `plant[]` ("Into the flower box!"), `splash[]` ("SPLASH! Puddle jump!"),
  `hint[]`, `assist[]` ("Magic rain! Slide anywhere!"), `idle[]`, `weather.0..3` ("Good morning, garden! A little
  drizzle!", "Rain shower! Splish splash!", "The rain stopped. Look, a rainbow!", "Good night, garden! Fireflies!"),
  `surprise.butterfly`, `butterfly.tap`, `surprise.mole`, `mole.tap`, `topic.*`, `talk.*`, `session.*`, `praise[]`, `enter[]`.
- `name(lang, kind, value)` for every answer kind incl. the 8 garden animals (VI: "chú ếch", "con ong", "chú chim",
  "con mèo", "con chó", "chú chuột", "ốc sên", "bạn thỏ") and their sounds (`sound.<animal>`: ribbit/ộp ộp, buzz/vo ve,
  tweet/chíp chíp, meow/meo meo, woof/gâu gâu, squeak/chít chít, — snail/rabbit by trait).

## 7. Integration (lead) — title (Bon with her umbrella beside a glowing path and a flower, rainy garden at sunset with a
rainbow, ▶ Play, star total, language toggle, hold-⚙), settings with volume, HUD (stars + this chapter's flowers),
bubble, pause with −/+, chapter banner, Talk time, session done (a meadow of every flower planted this session, Bon
splashing, confetti + petals). Audio (synth): water trickle loop while `w.flowing` (filtered noise + bubbly sine blips,
pitch by progress), raindrop "plip" on start, sprout "pip", bloom glissando, pond "bloop", count "tock" chime rising,
critter sounds (frog croak, bee buzz, bird chirp, cat meow-ish glide, dog woof, mouse squeak, snail "slurp", rabbit boing),
wrong "boing", plant "pat", splash, butterfly flutter + sparkle, mole squeak + soil puff, rain ambience by
`ambient.rain`, night crickets, music per time of day (ducked under speech).

## 8. Performance — Path2D cached per path, guide dots ≤ 120 per bed, water drawn as ≤ 3 strokes per polyline,
≤ 60 sprouts, ≤ 120 particles (rain streaks count), adaptive quality.
