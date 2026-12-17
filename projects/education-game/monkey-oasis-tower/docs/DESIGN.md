# Mimo's Oasis Tower — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.OT`**, storage prefix **`ot:`**. Classic `<script>` files, no build
step, node-safe at load. The code base is a copy of `../bunny-farm-tower/` (Momo's Farm Tower) with these renames ALREADY
applied in code and tests: `BT → OT`, `bt: → ot:`, `momo → mimo` (`mimo_*.svg`, `mimoJump`, `mimoHit`…), `carrot → mango`
(`mango.svg`, `mangoPose`, `grabMango`…). `docs/DESIGN_FARM.md` is the parent contract (it still uses the old names
momo/carrot/BT — read them as mimo/mango/OT). Everything not changed here stays exactly as in `DESIGN_FARM.md` and
`docs/MECHANICS.md`. Texts, art, weather and render still describe the FARM — this sprint turns it into a **desert
oasis, morning → noon → sunset → starry night**, and replaces the barn hoist with the **palm seesaw**.

## 1. What changes versus Momo's Farm Tower
| Momo's Farm Tower | Mimo's Oasis Tower |
|---|---|
| Momo the bunny | **Mimo, a little monkey boy** (`mimo_*`), left of the tower |
| wooden crates | **painted sandstone blocks** `LW × LH` (same size): soft rounded block with a thin top face, a carved inset border and two little carved corner dots |
| tap → the BARN HOIST (beam, trolley, rope, pendulum) | **tap → the PALM SEESAW** (§2, §5.2): the block hops onto the seesaw pad, a coconut drops from the palm onto the other end, the block is launched in a ballistic arc with one somersault onto the tower top |
| hay bale stand | **a flat sandstone rock** (`env/rock.svg`, flat top at y = 18 kept) |
| golden carrot on a cloud | **a golden mango** (`characters/mango.svg`) on the little smiling cloud |
| sunflowers → butterflies | **little desert flowers** (pale pink-peach cactus blooms, `characters/flower.svg`) → butterflies |
| 2 hens peck by | **a baby camel** strolls by (`characters/camel.svg`) |
| robin | **a little sparrow** (`bird.svg` / `bird_up.svg`, sandy taupe) |
| farm breeze, windmill spins | **desert breeze**: palms sway, sand wisps blow; Mimo holds the tower |
| farm animals by sound | **oasis animals** (§5.1) |
| eggs on a crate (counting) | **dates** on the block (round dark-amber dates, dice layout) |

## 2. Layout (deltas)
- The beam/trolley are GONE (`layout.beam` removed).
- **Seesaw**: `layout.seesaw = { x (pivot), y (pivot top), len, padX, padY (block end, resting), hitX, hitY (coconut end, resting), tilt (rest angle) }`
  on the ground/stand level, on the TRAY SIDE of the tower: landscape → between the drop zone and the tray (the tray
  shifts right to make room); portrait → right of the tower base, on the stand level, above the tray row. The block end
  is the end farther from the tower (near the tray); the coconut end is the end nearer the tower, so the block flies
  back over the pivot towards the tower. At rest the block end is DOWN (tilt ≈ 0.18 rad).
- **Palm**: `layout.palm = { x (trunk base), y (base), crownX, crownY, h }`: a palm stands behind the seesaw, leaning so
  its crown (with 3 coconuts) is right above the coconut end (`crownX ≈ hitX`). `h` is clamped so the crown stays below
  the HUD/bubble band and never covers the goal box. The palm is drawn in the scene behind the seesaw and the tower.
- The seesaw and palm must never overlap a slot, the drop zone, Mimo or the bubble; every slot stays reachable. Unit
  test on the same viewport × age matrix as the old beam test.

## 3. Art style guide (ALL artists)
- **Original only.** Web search for reference only; never copy a known character or brand (no Curious George, Abu,
  Diddy Kong, Boots, Rafiki, King Louie look-alikes; no Aladdin/Agrabah look). Own design.
- Flat cartoon, chunky rounded shapes, big friendly eyes with white catch-lights, rosy cheeks. Outline ≈ 4 px (at
  viewBox 256) in a darker tone of the fill (never pure black). One-step cel shading + one soft highlight upper-left.
- SVG: no `<text>`, no fonts, no scripts, no external refs, ≤ 1 light `feGaussianBlur`. `width`/`height` = viewBox.
- **Answer palette (unchanged)**: red `#E84A4A/#A8282E/#F7A0A0`, blue `#3C8DE8/#1F5BA8/#A6CCF5`,
  yellow `#FFD23F/#C99A12/#FFEB9C`, green `#4CC26B/#2A8343/#A8E6B8`, orange `#FF9A2E/#C4650C/#FFCB8E`,
  purple `#8E44AD/#6840A8/#D2BDF3`, pink `#FF8FC0/#C9558A/#FFCCE2` (pink from age 5). `OT.PALETTE` in `content.js`.
- **Mimo**: a round little monkey boy, fur **warm cocoa `#A9774F`**, shade `#8A5E3C`, outline `#5E3E26`, face mask, ears'
  insides and belly **peach-cream `#F4DCC0`**, rosy cheeks `#F2A5A0`, big dark eyes `#3A2A22` with catch-lights, a long
  curly tail, round ears on the sides. A little **sun hat in pale straw `#E9CF8E` with a sage-teal band `#8FBFB0`** and a
  tiny feather, a **soft teal-sage vest `#9CC5B4` / dark `#6E9C8C`** (not an answer colour). Head ≈ 50 % of height.
  Facing RIGHT (towards the tower).
- **Blocks** (drawn in `block_art.js`): rounded sandstone block seen from the front with a thin top face (top 14 % of
  LH), corner radius 0.16·LH, a carved inset border line 0.08·LH inside, two tiny carved dots in the top corners, very
  soft speckle texture (pattern by block id). *Colour* blocks: painted in the answer colour (base front, light
  top/highlights, dark 5 px outline, speckles a slightly darker tint). Other blocks: **natural sandstone `#EFD7A8` / top
  `#F8E8C6` / outline `#A87A44`, speckle `#DDBE88`** with a decoration on a **cream panel `#FFF7E6`** (rounded, 70 % of
  the front): shape (in its colour, dark outline), dots (**dates** `#9A5A2A` with a light highlight `#C98A50`, dice
  layout), numeral (dark brown `#5A3A1E`, bold rounded), animal sticker (`items/animal_<x>.svg`), letter / text.
  Colour-blind rule below age 5 unchanged.
- **Seesaw & coconut** (in `block_art.js`, drawn by code): a palm-log plank (warm bark `#B98A5A`, rings `#946A42`,
  outline `#6E4A2C`) with a woven palm-leaf pad on the block end, on a triangular stone fulcrum (`#CDB38A`); a coconut
  (brown `#8A5A34` hairy texture lines, 3 dark eye dots, light highlight).
- **Oasis world**: CALM and PASTEL (saturation ≤ 45 %, lighter than the answer colours). Sand dunes **pale `#F0DFBA` /
  `#E3CB98`** (never answer yellow/orange), a turquoise-pale oasis pool **`#A9D9D2`**, date palms in muted sage-olive
  `#9DB77E` / `#7F9A64`, low clay houses with domes in pale rose-sand `#E4BFA6`, a tent with muted stripes, reeds, a
  well, distant dunes and mesas. The band where blocks rest is **a calm woven rug** on sand (muted rose/sand stripes,
  `#E8C9B0` / `#D9B69A`) so the blocks read clearly.
- Sky gradients: morning `#AEDCF2 → #FCE9D2`, noon `#8CCBF0 → #E9F6FA`, sunset `#F5A47C → #FCE0A8`, night
  `#1E2A52 → #4A5A8C` with stars. Night darkens the scenery (tint ≤ 0.30) but **never the blocks, Mimo or the bubble**;
  house windows and a lantern glow warm `#FFD98A` at sunset and night.

## 4. Assets (paths relative to `game/assets/default/`; file names are the contract)
### 4.1 Characters & UI — character artist A (generator `tools/art_mimo.py`)
| File | viewBox | Notes |
|---|---|---|
| `characters/mimo_{idle,blink,talk,happy,cheer,think,oops,hold,blow}.svg` | 0 0 300 400 | as DESIGN_FARM §4.1 (feet anchor (150, 392), facing RIGHT, identical body base); hold = both hands forward to the right, tips at x ≈ 290, y ≈ 190; **blow = MUNCHING the golden mango held in both hands at the mouth, cheeks puffed, eyes closed happy** |
| `characters/mimo_jump.svg` | 0 0 300 400 | mid-air, both arms reaching UP-right (hands at ≈ (230, 40)), legs tucked, tail streaming, hat on |
| `characters/mimo_full_wave.svg` | 0 0 300 400 | title pose, one hand waving |
| `characters/mango.svg` | 0 0 80 90 | a chubby golden mango with a rosy-peach blush, a little stem and one sage leaf, glossy highlight, tiny sparkles, a tiny smile; deep gold-amber `#F5B83D` / dark `#B67A16` / light `#FFE29A`; **bottom anchor (40, 86)** |
| `characters/bird.svg`, `bird_up.svg` | 0 0 120 100 | a friendly little sandy sparrow (taupe `#B39A7E`, cream belly, a pale peach cheek), sitting facing LEFT / wings up; feet at (60, 92) |
| `characters/flower.svg` | 0 0 48 48 | a little desert cactus flower (petals pale peach-pink `#F6C2B0`, centre `#E9B64C`) on a tiny round cactus pad; centre (24, 20), bottom anchor (24, 46) |
| `characters/camel.svg` | 0 0 160 140 | a round baby camel (pale caramel `#E2C08E`, one hump, long lashes, a little woven saddle blanket in muted rose), facing RIGHT, walking pose; feet at (80, 134). Delete `hen.svg` |
| `icon.svg` | 0 0 512 512 | Mimo beside a 3-block tower (red, yellow, blue) with the golden mango on top, oasis sky + palm behind, full-bleed |

### 4.2 Blocks, seesaw & oasis animals — character artist B
- `items/animal_<x>.svg` (0 0 128 128) for `OT.ANIMALS = ['camel','donkey','owl','goat','frog','duck','fox','tortoise']`
  (fox = fennec fox with huge ears): friendly face/bust stickers with a white sticker border, rosy cheeks, readable at
  60 px, distinct silhouettes; main colours NOT pure answer colours. Generator `tools/art_animals.py`. Delete the farm
  ones not in the list (cow, pig, sheep, hen, horse, cat).
- `game/js/block_art.js` → `OT.BlockArt` — same API as now, re-drawn: `drawBlock` (sandstone), `drawFlower(ctx, h, lit,
  out, t)` (desert flower → butterfly), `drawPlate` (a low flat stone slab), `drawSprinkle` (petal confetti),
  `drawGhostHand`, `drawGlow`, `drawBubble` (keep). REMOVE `drawHook`; ADD:
  ```
  OT.BlockArt.drawSeesaw(ctx, len, rot, s)   // origin = pivot top; the plank (length len) rotated rot (+ = clockwise), the
                                             // woven pad on the +x end, then the stone fulcrum (not rotated) below the origin; s = scale (1 at LH 99)
  OT.BlockArt.drawCoconut(ctx, r, rot)       // origin = centre, radius r
  ```

### 4.3 Environment — environment artist (generator `tools/art_env.js`)
- `env/far_<m>.svg` (0 0 1200 420), `env/mid_<m>.svg` (0 0 1200 380), `env/ground_<m>.svg` (0 0 1200 260), `m ∈
  morning|noon|sunset|night`, tileable, bottom-anchored: far = soft dunes, a far mesa, a faint caravan silhouette; mid =
  the oasis pool with reeds, date palms, a well, low domed clay houses, a striped tent (no answer colours); ground =
  sand band (calm) with the woven rug strip where blocks rest (y ≈ 150–232), a few pebbles and tufts at the edges.
  sunset: warm light on the right sides; night: blue-violet, warm lit windows + a lantern, a few fireflies.
- `env/palm.svg` (0 0 300 520): a single date palm leaning RIGHT, trunk base anchor (80, 512), crown centre at (210, 90)
  with 3 coconuts hanging at about (195,110), (215,118), (232,108); fronds drawn so they read as palm leaves at night tint
  too. Drawn by code at the palm layout (`palm.h` scales it). Also `env/palm_frond.svg` is NOT needed.
- `env/rock.svg` (0 0 260 120): a flat sandstone rock (pale `#E8CF9E` / `#C9A872`, soft strata lines), flat top at
  **y = 18** across x 20–240; anchor bottom-centre (130, 116).
- `env/cloud_ride.svg`: keep (little smiling cloud, mango at (100, 30)). `env/sun.svg`, `env/moon.svg`, `env/cloud_{a,b,c}.svg`: keep.
- Delete `env/beam.svg`, `env/trolley.svg`, `env/windmill_sails.svg`.
- Particles (0 0 32 32): keep `sparkle`, `dew`, `petal`, `leaf` (re-draw as a small palm leaflet), `firefly`, `puff`
  (sand puff, pale sand), `dust` (sand grain), `confetti_a/b`, `star`, `butterfly`; replace `pollen` → a sand glint,
  `fluff` → a sand wisp.
- Contact sheets + composed scenes at 1556×720, 960×720, 720×1556 in all 4 moods into `docs/art/` (≤ 400 KB each).
  Update `docs/art/ENV_NOTES.md` (layer recipe, where things land, palm anchor).

## 5. Code architecture (`game/js/`) — owners as DESIGN_FARM §5
### 5.1 Content — deltas
```
OT.ANIMALS = ['camel','donkey','owl','goat','frog','duck','fox','tortoise']
OT.ANIMAL_SOUND = { donkey:'heehaw', owl:'hoot', goat:'maa', frog:'ribbit', duck:'quack', camel:null, fox:null, tortoise:null }
```
`p.sound` "Who says hee-haw? Find that block!", animals without a sound are asked by name `p.animals`. `WORD_OF` (age 6):
en camel, donkey, owl, goat, frog, duck, fox, tortoise; vi lạc đà, lừa, cú, dê, ếch, vịt, cáo, rùa (initials unique inside
one choice set — self-checked). Counting uses dates (`dots`). `round.surprise`: `null | 'breeze' | 'bird'`.

### 5.2 `OT.World` — the PALM SEESAW (replaces the hoist; mechanics engineer)
- `_send(p, assisted)` → `p.state = 'lift'`, `w.seesaw = { rot, om, phase, t, pieceId|null, coco: {x, y, vx, vy, rot, state} }`.
  While it is busy every other piece is locked (as the hoist was). Phases:
  1. `'hop'` — the block hops from where it is to the pad (ballistic arc, apex ≥ 60 px above the higher end, T ≈
     0.30–0.45 s, the block straightens to the plank angle) → event `pad {x, y}`; the plank dips a little (spring).
  2. `'drop'` — a coconut detaches from the palm crown (event `cocoFall {x, y}`) and falls with gravity g 2600 onto the
     coconut end (≈ 0.3–0.45 s depending on palm height) → event `thunk {x, y}`.
  3. `'launch'` — the plank snaps over (fast angular spring to −tilt, overshoot, damped back) and the block leaves the
     pad: launch velocity is solved so the ballistic arc (g 2600, flight T ≈ 0.55–0.75 s, apex at least 70 px above the
     landing height and below the HUD/bubble band where possible) lands it on `dropPoint()`; the block spins exactly one
     somersault (2π, ease so it is upright for the last 25 %) → event `launch {x, y}`; then the normal `_startFall` / land
     path (`land {…, sand: true}`), still steered so it always lands within `landWithin`.
  4. The coconut bounces off its end (restitution 0.35), rolls/hops away along the ground in the direction away from the
     tower and fades/rolls out (`coco.state 'roll'` → `'gone'`); a new coconut grows back in the crown (`coco` scale 0 → 1
     over 0.4 s, event `cocoGrow`). The plank settles back to its rest tilt (block end down) with a damped spring.
  Whole send ≈ 1.3–1.6 s (target ≤ 1.7 s). Wrong block: launched the same way, clacks on the top edge, bonks off with a
  wobble and hops home (as now). A tap during a send is ignored for other blocks (locked) as before.
- Drag + release: unchanged — let go above the tower → drops with gravity. A lifted block let go beside the tower (the
  old `liftSend` rule) → sent with the seesaw from where it is.
- Expose for render: `seesawPose(alpha)` → `{x, y, rot, len, s, coco: {x, y, rot, r, a (alpha), grow 0..1} | null,
  crown: [{x, y, r, grow}] (the hanging coconuts), phase, pieceId}`; `palmPose(alpha)` → `{x, y, h, sway}` (sway = small
  angle from the breeze + a slow idle sway).
- Breeze surprise: as now (`setBreeze`, `gust`, Mimo `hold`); palms sway more.
- Bird: the sparrow as the robin (lands on the top block, pecks, tap → loop + off right).
- `land` event gets `{…, sand: true}` (render: sand puff). Remove `hook`, `hookOpen`, `creak`, `hoistPose`, `w.hoist`;
  `drop` event still exists (via `'tap'` / `'beside'`).
- done sequence unchanged (flowers instead of sunflowers, `superHop` → `grabMango` → `munch` → `flowersOut` → `sprinkles`
  where render walks the baby camel through).

### 5.3 `OT.Weather` — same API and moods. Particles: morning dew glints + a few butterflies; noon sand glints +
butterflies + a few palm leaflets; sunset sand wisps + golden motes; night fireflies + stars. Wind (breeze) blows sand
wisps + leaflets sideways. `party()` = petal confetti + sparkles. Ambient colours per §3.

### 5.4 Bot / test hooks — as before; `w.seesaw` and `seesawPose()` replace `w.hoist` / `hoistPose()`.

## 6. Voice & language — helper **Mimo** (EN "Mimo", VI "khỉ Mimo" / "Mimo"), a cheerful little monkey boy, pitch ≈ 1.2,
rate ≈ 0.9. Animals (VI with classifier): camel "con lạc đà", donkey "con lừa", owl "con cú", goat "con dê", frog "con ếch",
duck "con vịt", fox "con cáo sa mạc" (EN "fennec fox"), tortoise "con rùa". Sounds: donkey "hee-haw" / "hí ha", owl
"hoo-hoo" / "cú cú", goat "maa" / "be be", frog "ribbit" / "ộp ộp", duck "quack" / "cạp cạp".
- `p.colors` "Find the {color} block!" / "Bé ơi, tìm khối màu {color} nhé!", `p.shapes`, `p.count` "Find the block with
  {n} dates!" / "… có {n} quả chà là", `p.animals`, `p.sound` "Who says hee-haw? Find that block!" / "Bạn nào kêu hí ha
  nhỉ? Tìm khối đó nhé!". 3 wordings each.
- `sayStack` names the block and counts the tower ("Red! Two blocks tall!" / "Màu đỏ! Tháp cao hai tầng rồi!"),
  `sayWrong` ("Clack! That's the blue block. Let's find red!"), `seesaw[]` (first send only: "Boing! Up it flies!" /
  "Bập bênh… bay lên nào!") — replaces `hook[]`, `towerDone[]` ("We reached the golden mango!"), `flowers[]` ("Little
  flowers! Let's count them!"), `blow[]` ("Super hop! Munch munch… yummy mango!"), `weather.0..3` ("Good morning,
  oasis!", "Sunny noon at the oasis!", "The sun is going down over the dunes!", "Good night, stars! Let's build one
  more!"), `surprise.breeze` ("Whoosh, a desert breeze!"), `surprise.bird` ("A little sparrow came to visit!"),
  `bird.tap`, `gust`, `deal[]` ("Let's build a tower up to the golden mango!"), logo lines "Mimo's" / "Oasis Tower", VI
  "Khỉ Mimo" / "Xếp Tháp Ốc Đảo".
- Remove every farm/barn/hoist/crate/carrot/bunny/hen/robin/sunflower/hay/egg word from the texts (VI too: thùng,
  thỏ, cà rốt, trứng, nông trại, hướng dương, ròng rọc…). Block = "khối" (VI).
