# Momo's Farm Tower — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.BT`**, storage prefix **`bt:`**. Classic `<script>` files, no build
step, node-safe at load (touch the DOM lazily). The code base is a copy of `../octopus-reef-tower/` (Pip's Reef Tower,
itself a copy of `../koala-candy-cake/`) with these renames ALREADY applied in code, tests and `DESIGN_REEF.md`:
`RT → BT`, `rt: → bt:`, `pip → momo` (`pokeMomo`, `momoHit`, `momoScreen`, `momo_*.svg`), `crown → carrot` (the goal:
`carrotPose`, `carrotOn`…), `pearl → flower` (`w.flowers`, `drawFlower`…), `puffer → bird` (`w.bird`, `birdTap`,
surprise `'bird'`). Texts, art, weather and render still describe the UNDER-WATER reef — this sprint turns it into a
**sunny farm, morning → noon → sunset → starry night**. Everything not changed here stays exactly as in
`DESIGN_REEF.md` (same folder; read it first) and `docs/MECHANICS.md`. Target: iPhone + iPad Safari, portrait + landscape.

Roll (2026-12-13, age 4): family **build** — "build a tower: stack the right blocks; the tower wobbles with real
physics"; theme sunny farm; helper a bunny; weather morning → noon → sunset → starry night. Yesterday's game was a TAP
game (Miu's Kitchen Band), so today the signature gesture is the **barn hoist**: grab a crate and swing it on a rope.

## 1. What changes versus Pip's Reef Tower
| Pip's Reef Tower | Momo's Farm Tower |
|---|---|
| Pip the octopus | **Momo, a little bunny girl** (`momo_*`), left of the tower, wearing a straw sun hat |
| shell blocks | **wooden farm crates** `LW × LH` (same 1.12·S × 0.80·S) with plank lines and nail dots |
| tap → a bubble lifts the block | **tap → the BARN HOIST**: a rope with a hook runs on a trolley along the hay-loft beam at the top of the screen. The hook drops to the crate, clicks on, the rope reels in and the trolley rolls over the tower — the crate **swings like a real pendulum** under it — then the hook lets go and the crate **drops with gravity** onto the tower |
| drag + release | unchanged: drag the crate up (spring-follow + pendulum tilt), let go above the tower → it drops with gravity. Let go below/beside the top → the hoist takes it from there |
| sinking in water (g 900, drag) | **real gravity** `g 2600` (Koko's), wooden *clonk* landing: squash 0.10, ζ 0.45, a puff of hay dust; the tower wobbles like stacked wood (Koko's sway numbers, never falls) |
| seabed rock | **a big round hay bale** (`env/rock.svg` file name kept; flat top at y = 18) |
| starfish on a jellyfish | **a golden carrot** (`characters/carrot.svg`) resting on **a little smiling cloud** (`env/cloud_ride.svg`, carrot sits at (100, 30)) |
| pearls → Pip blows bubbles | **count**: a sunflower pops up on each crate's side as Momo counts → **SUPER HOP**: Momo crouches, leaps in a real ballistic arc up beside the tower, grabs the carrot at the apex, lands back with a squash and munches (`momo_blow.svg` = munching the carrot, cheeks puffed) → the sunflowers lift off as **little butterflies** (`flowersOut`) → petal confetti + 2 hens peck by |
| puffer fish surprise | **a little robin** lands on the tower top (`bird.svg` sitting, `bird_up.svg` wings up). Tap → it flaps, does one loop and flies off right ("Tweet tweet!") |
| sea current surprise | **a farm breeze** (same physics: `setBreeze`, `gust`, Momo `hold`); the windmill spins faster |
| sea animals with clues | **farm animals with their SOUNDS** (see §5.1) |
| underwater | **sky**: gradient per time of day, sun arc (morning low-left, noon high, sunset low-right orange), moon + twinkling stars + fireflies at night |

## 2. Layout (deltas)
- Unchanged maths (LW/LH, tray on `groundY`, bubble, HUD, insets, tall portrait). The goal box keeps `layout.goal`,
  `cloudY` = top of the ride-cloud.
- **Hoist beam**: `layout.beam = { y, x0, x1 }` — a wooden beam drawn across the top just under the speech-bubble band /
  HUD (`y = max(bubble bottom, hud bottom) + 6`, but in landscape where the bubble sits left of the goal it may be
  `ins.top + 10`); the trolley runs on it. The rope hangs from the trolley. If the beam would cross the bubble, the
  renderer draws the beam BEHIND the bubble (the bubble is DOM, so it already is). Beam spans x0 = ins.left + 40 …
  x1 = W − ins.right − 40.
- Momo's super hop reaches `goal` height: world exposes `momoJump()` → `{dx, dy, rot, sx, sy, state}` (px offsets from
  `layout.momo`, squash scales); render draws Momo shifted by it. Apex x ≈ tower x − 0.5·LW − 60 (beside the tower,
  never over a crate), apex y such that Momo's paws (≈ 0.55·h from the feet) reach the carrot.

## 3. Art style guide (ALL artists)
- **Original only.** Web search for reference only (sub-agent or WebSearch); never copy a known character or brand
  (no Peter Rabbit, Miffy, Bugs Bunny, Judy Hopps, Bluey, Peppa, Stardew, FarmVille look-alikes). Own design.
- Flat cartoon, chunky rounded shapes, big friendly eyes with white catch-light, rosy cheeks. Outline ≈ 4 px (at
  viewBox 256) in a darker tone of the fill (never pure black). One-step cel shading + one soft highlight upper-left.
- SVG: no `<text>`, no fonts, no scripts, no external refs, ≤ 1 light `feGaussianBlur`. `width`/`height` = viewBox.
- **Answer palette (unchanged)**: red `#E84A4A/#A8282E/#F7A0A0`, blue `#3C8DE8/#1F5BA8/#A6CCF5`,
  yellow `#FFD23F/#C99A12/#FFEB9C`, green `#4CC26B/#2A8343/#A8E6B8`, orange `#FF9A2E/#C4650C/#FFCB8E`,
  purple `#8E44AD/#6840A8/#D2BDF3`, pink `#FF8FC0/#C9558A/#FFCCE2` (pink from age 5). `BT.PALETTE` in `content.js`.
- **Momo**: a round little bunny girl, fur **warm oat-cream `#F3E6D3`**, shade `#DCC6AA`, outline `#9C7B5C`, inner ears
  and cheeks **rose `#F2A5A0`**, a fluffy cream tail, big dark eyes `#3A2E2A` with catch-lights, a tiny pink nose, two
  buck teeth. **Straw sun hat** `#E9CF8E` / band **sage `#8DB596`** with a little daisy; **overalls in muted lilac-grey
  `#B6A7C9` / dark `#8A7AA3`** (not an answer colour, not blue). Long ears that stand up and flop a little at the tips
  (the hat sits between them). Head ≈ 50 % of height. Facing RIGHT (towards the tower).
- **Crates** (drawn in `block_art.js`): chunky rounded wooden crate seen from the front with a thin top face (top 14 %
  of LH), corner radius 0.16·LH, 3 horizontal planks with soft grain lines (pattern by block id), 4 nail dots, a slightly
  darker frame. *Colour* crates: painted in the answer colour (base front, light top/highlights, dark 5 px outline, grain
  lines as a slightly darker tint). Other crates: **natural pine `#EDCB92` / top `#F7E2B8` / outline `#A8763E`, grain
  `#D9B27A`** with a decoration on a **cream label panel `#FFF6E4`** (rounded, 70 % of the front): shape (in its colour,
  dark outline), dots (little **eggs** `#FFFDF6` with a brown rim `#9A6B3E`, dice layout), numeral (dark brown `#5A3A1E`,
  bold rounded), animal sticker (`items/animal_<x>.svg`), letter / text (dark brown). Ages ≤ 4: shapes in different
  colours; below age 5 never blue+purple, red+green, yellow+orange, green+orange in one choice set.
- **Farm world**: CALM and PASTEL (saturation ≤ 45 %, lighter than the answer colours; the green answer `#4CC26B` must
  stay distinct from the grass → grass is soft sage-olive `#B9D39A` / `#A3C283`, never saturated). Barn in **muted brick-
  rose `#C98F80`** with cream trim (not answer red), a silo, a windmill (sails drawn separately: `env/windmill_sails.svg`,
  rotated by code), wooden fence, hay stacks, an apple tree with pale fruit, rolling hills, a little duck pond. The middle
  ground band where crates rest is calm short grass.
- Sky gradients (`ambient.skyTop → skyBottom`): morning `#AEDCF2 → #FCE9D2` (soft peach dawn), noon `#8CCBF0 → #E6F5FB`,
  sunset `#F5A47C → #FCE0A8` (warm, NOT answer orange — paler), night `#1E2A52 → #4A5A8C` with stars. Night darkens the
  scenery (tint ≤ 0.30) but **never the crates, Momo or the bubble**; barn and farmhouse windows glow warm `#FFD98A` at
  sunset and night.

## 4. Assets (paths relative to `game/assets/default/`; file names are the contract)
### 4.1 Characters & UI — character artist A (generator `tools/art_momo.py`)
| File | viewBox | Notes |
|---|---|---|
| `characters/momo_{idle,blink,talk,happy,cheer,think,oops,hold,blow}.svg` | 0 0 300 400 | 3/4 view facing RIGHT, **feet anchor (150, 392)**, identical body base in every frame, total height incl. ears ≈ 380; happy = big smile; cheer = both arms up, eyes closed smile, ears up; think = head tilt, paw on chin; oops = "hmm?" tilt (never sad); talk = mouth open; **hold = both paws forward to the right, tips at x ≈ 290, y ≈ 190**; **blow = MUNCHING: holds the golden carrot in both paws at the mouth, cheeks puffed, eyes closed happy** |
| `characters/momo_jump.svg` | 0 0 300 400 | NEW — mid-air: body stretched, both arms reaching UP-right (paws at ≈ (230, 40)), legs tucked back, ears streaming back, hat held on by the ears, eyes open excited; same feet anchor |
| `characters/momo_full_wave.svg` | 0 0 300 400 | title pose (one paw raised, waving) |
| `characters/carrot.svg` | 0 0 80 90 | a chubby **golden** carrot standing upright, leafy sage-green top, warm gold `#F5B83D` / dark `#B67A16` / light `#FFE29A`, glossy, little sparkle dots and ridges, a tiny smile — must not read as answer orange or yellow (deep gold-amber with texture); **bottom anchor (40, 86)** |
| `characters/bird.svg`, `characters/bird_up.svg` | 0 0 120 100 | a friendly little robin, taupe-brown back `#A88B73`, peach breast `#F5C3A0`, cream belly; sitting facing LEFT / wings up mid-flap; feet at (60, 92) |
| `characters/flower.svg` | 0 0 48 48 | a small sunflower (petals `#F7D774`, centre `#8A5A2E`) — paler than answer yellow, with a short stem and leaf; flower centre (24, 20), bottom anchor (24, 46) |
| `characters/hen.svg` | 0 0 120 110 | a round cream hen with a soft red-rose comb `#E58C8C`, facing RIGHT, pecking-ready, feet at (60, 104) (finale extra) |
| `ui/star.svg`, `ui/star_empty.svg` | 0 0 64 64 | keep the existing ones |
| `icon.svg` | 0 0 512 512 | Momo beside a 3-crate tower (red, yellow, blue) with the golden carrot on top, sunny farm sky + barn behind, full-bleed |

### 4.2 Crates & farm animals — character artist B
- `items/animal_<x>.svg` (0 0 128 128) for `BT.ANIMALS = ['cow','pig','sheep','duck','hen','horse','goat','cat']`: a
  friendly farm-animal face/bust sticker (white sticker border, rosy cheeks) readable at 60 px, every animal distinct by
  silhouette (cow: patches + horns + big muzzle; pig: snout + floppy ears; sheep: fluffy wool cloud head; duck: flat bill;
  hen: comb + wattle + beak; horse: long face + mane; goat: little beard + small horns; cat: pointy ears + whiskers).
  Main colours are NOT pure answer colours (soft tints fine). Generator `tools/art_animals.py`. Delete the sea animals.
- **`game/js/block_art.js`** → `BT.BlockArt` (same API, re-drawn as crates):
  ```
  BT.BlockArt.drawBlock(ctx, block, LW, LH, opt)  // a crate; origin = CENTRE; opt: { glow 0..1, lift 0..1, dpr, id (grain seed), img(name) }
  BT.BlockArt.drawGhostHand(ctx, size, t)         // friendly pointing hand (hint) — keep (taps)
  BT.BlockArt.drawFlower(ctx, h, lit 0..1, out 0..1, t)  // origin = flower BASE: a sunflower; lit → it pops open + soft glow; out 0..1 → the head turns into a little BUTTERFLY (two pastel wings flapping) that lifts −1.6·h and fades
  BT.BlockArt.drawPlate(ctx, w, h)                // a low wooden pallet under the 2nd row of crates (origin = top-centre)
  BT.BlockArt.drawSprinkle(ctx, len, color, rot)  // confetti → a soft flower PETAL (len) tinted color, rotated rot
  BT.BlockArt.drawBubble(ctx, r, a)               // keep the API (unused by the farm render) — may stay as is
  BT.BlockArt.drawHook(ctx, s, open)              // NEW: the hoist hook + its pulley block; origin = rope end (top of the hook); s = scale (1 at LH 99); open 0..1 (closed = holding)
  BT.BlockArt.drawGlow(ctx, w, h, t, strength)
  ```
  Cache static faces per (key, LW, LH, dpr, seed) in offscreen canvases.

### 4.3 Environment — environment artist (generator `tools/art_env.js`)
- `env/far_<m>.svg` (0 0 1200 420), `env/mid_<m>.svg` (0 0 1200 380), `env/ground_<m>.svg` (0 0 1200 260) for
  `m ∈ morning|noon|sunset|night`: horizontally tileable (seam test), bottom-anchored, transparent above. far = soft rolling
  hills with patchwork fields, distant tree lines, a far farmhouse and silo (pale, low contrast); mid = barn, windmill
  TOWER (no sails), fence, hay stacks, apple tree, duck pond, sunflowers; ground = short calm grass with a few clover
  flowers and pebbles at the edges. sunset: warm golden light on the right sides, long shadows; night: deep blue-violet,
  low contrast, warm lit windows in barn/farmhouse, a few fireflies baked in.
- `env/windmill_sails.svg` (0 0 220 220): 4 cream-wood sails, rotation centre (110, 110); render places it on the
  windmill tower hub — put the hub position of `mid_*` in a comment AND in `docs/art/ENV_NOTES.md` as
  `{x, y}` in viewBox units.
- `env/rock.svg` (0 0 260 120): **a big round hay bale lying on its side** (golden straw `#E8CF8A` / `#C9A85E`, twine bands),
  flat top surface at **y = 18** across x 20–240; anchor bottom-centre (130, 116).
- `env/cloud_ride.svg` (0 0 200 200): a little smiling white cloud (soft cream-white, pale lilac shade, rosy cheeks);
  the carrot sits on its top at **(100, 30)**.
- `env/beam.svg` (0 0 600 60): a tileable wooden hay-loft beam (pine, darker grain), drawn across the top; the trolley
  `env/trolley.svg` (0 0 80 60): a small iron-and-wood pulley trolley with two wheels on top, the rope leaves at (40, 52).
- `env/sun.svg` (0 0 200 200) soft round sun with a gentle glow; `env/moon.svg` (0 0 160 160) friendly crescent with a
  sleepy smile; `env/cloud_{a,b,c}.svg` (0 0 320 170) soft white clouds (render tints them per mood).
- Particles (0 0 32 32): `sparkle`, `dew` (morning glint), `pollen`, `petal`, `leaf`, `fluff` (dandelion seed),
  `firefly` (glowing dot), `puff` (hay dust puff), `dust` (straw bit), `confetti_a`, `confetti_b` (white, tinted by code),
  `star` (registered as `pstar`), `butterfly` (pastel). Delete the under-water ones (`bubble`, `splash`, `raindrop`,
  `sugar`, `wrapper_*`, `blossom`, `rays`, `surface`, `jelly_ride`, `rainbow`, `cloud_rain`, `far/mid/ground_{sunny,breezy,rain,rainbow}`).
- Contact sheets + composed scenes at 1556×720, 960×720, 720×1556 in all 4 moods into `docs/art/` (PNG, keep each
  ≤ 400 KB; prefer JPEG-quality PNG at 1× scale).

## 5. Code architecture (`game/js/`)
| File | Owner |
|---|---|
| `rng.js`, `content.js`, `world.js`, `weather.js`, `bot.js` (+ `tests/unit/run.js`, `tests/sim/*`, `docs/MECHANICS.md`) | mechanics engineer |
| `i18n.js`, `voice.js`, `input.js` (+ `tests/unit/i18n_voice.test.js`, `docs/VOICE.md`) | voice & input engineer |
| `block_art.js` | character artist B |
| `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `index.html`, `style.css`, `tests/e2e/*` | lead |

### 5.1 Content — deltas
```
BT.ANIMALS = ['cow','pig','sheep','duck','hen','horse','goat','cat']
BT.ANIMAL_SOUND = { cow:'moo', pig:'oink', sheep:'baa', duck:'quack', hen:'cluck', horse:'neigh', cat:'meow', goat:null }
```
`p.sound` asks "Who says moo? Find that crate!". Clue-avoid table: none needed (sounds are unique) — drop `BT.CLUE_AVOID`
or make it empty. `WORD_OF` for the age-6 first-letter topic: en cow, pig, sheep, duck, hen, horse, goat, cat; vi bò,
heo, cừu, vịt, gà, ngựa, dê, mèo (initials unique inside one choice set — self-checked). `round.surprise`:
`null | 'breeze' | 'bird'`. Age-4 chapters: colours (3) · shapes (3) · counting 1–5 (eggs on the crate) · farm animals (3).

### 5.2 `BT.World` — deltas
- **Barn hoist (replaces the bubble lift).** `_send(p, assisted)` → `p.state = 'lift'`, `p.hoist = { phase, t, tx, ty,
  L, th, om }` and `w.hoist = { x, ropeLen, hookOpen, pieceId|null, phase }` (one hoist; while it is busy every other
  piece is locked as the bubble was). Phases: `'reach'` — trolley rolls along the beam to above the piece (critically
  damped spring, ≈ 0.25 s; at the start the trolley is parked where it last was) while the hook drops on its rope to the
  crate top (≈ 0.25 s, overlaps) → event `hook {x, y}` → `'reel'` — the rope shortens (ease-out, ≈ 0.35 s) so the crate
  hangs at the drop height AND the trolley rolls to `dropPoint().x` (tracked live); the crate is a **damped pendulum**
  of the current rope length L: `θ'' = −(g/L)·sinθ − (a_trolley/L)·cosθ − c·θ'`, with g 2600 and c chosen so it
  settles in ≈ 0.6 s; render uses `p.rot = θ` (cap ±0.35 rad) and positions the crate at the rope end → `'let'` — when the
  trolley is within 4 px of the drop x and `|θ| < 0.08` (or after `hoistMax` 1.6 s total), the hook opens (event
  `hookOpen`), the crate keeps its horizontal velocity and falls with gravity under `_startFall` steering so it still
  lands within `landWithin` → `'back'` — the empty hook reels up to the beam (≈ 0.3 s), `w.hoist.pieceId = null`.
  Whole send ≈ 1.0–1.3 s (target ≤ 1.4 s). Emit `creak {x}` once per reel start (audio). Wrong crate: it is hoisted the
  same way, lands on the top edge, bonks off with a wobble and arcs home (as now). `p.bubble` stays 0 (render ignores it).
- **Gravity fall** (`_startFall` onward): back to Koko's numbers (`g 2600`, no water drag, `land` squash 0.10, `squashZeta
  0.45`, Koko's tower sway `swayK`/`swayC`), slight rotation damping to 0 at landing; event `land` gets `{… , hay:true}`
  (render spawns hay dust). No `trail` events. Deal: crates **drop in from above** into their slots (gravity, little
  bounce) instead of drifting.
- `w.goal` as before (cloud float-in, bob ±4 px at 1.1 Hz; `goal.pulse` unused).
- **done** sequence: `towerDone {n}` → `carrot` (golden carrot hops off the cloud onto the top crate, cloud drifts up
  and away) → `count {i}` every 0.45 s (crate i glows, sunflower i pops up on its side and lights) → **`superHop`**:
  `w.momoHop = { t, state: 'crouch'|'air'|'land'|null }` — 0.25 s crouch (sy 0.85) → ballistic arc to the apex beside the
  carrot (time to apex ≈ 0.45 s), event `grabCarrot` at the apex (carrot now follows Momo's paws: `goal.state 'held'`,
  `carrotPose` returns Momo's paw point) → fall back to the feet anchor with gravity, land squash (sy 0.8 → spring back)
  → event `munch` (Momo mood `blow` 1.2 s) → `flowersOut` (sunflowers turn into butterflies and float up) →
  `sprinkles` (renderer: petal confetti + 2 hens walk in from the right, peck, walk out) → `roundDone`. Expose
  `momoJump()` (see §2). **clear**: crates (top first) hop off to the right one after another on small ballistic arcs and
  slide out of view (`clearBlock {i}`), the carrot is gone with Momo (eaten: `goal = null` after `munch`).
- Surprise `breeze` unchanged; `bird`: the robin flies in from the right on a wavy flap path, lands ON the top crate (`sit`,
  bobbing, occasionally pecks), leaves after `birdStay`. Tap → `'loop'`: wings up (`w.bird.flap` 0..1 → `bird_up`),
  one loop, flies off right. Events `bird`, `birdTap {x, y}`.
- Events otherwise unchanged + new `hook`, `hookOpen`, `creak`, `grabCarrot`, `munch`, `superHop`; removed `bubblePop`,
  `trail`.

### 5.3 `BT.Weather` — same API (`setMood(i)`, `update(h)`, `ambient`, particles, clouds, `party()`, `night`), moods
`0 morning, 1 noon, 2 sunset, 3 night` (`Weather.NAMES = ['morning','noon','sunset','night']`); take the time-of-day
logic from `../giraffe-jungle-tower/game/js/weather.js` (its moods are the same 4) and keep this file's API/fields.
`ambient = { skyTop, skyBottom, tint, dark, sun 0..1, sunX 0..1, sunY 0..1, moon 0..1, stars 0..1, windowGlow 0..1, wind,
rainbow: 0 }`. Particles: morning dew sparkles + a few butterflies; noon pollen + butterflies + leaves; sunset dandelion
fluff + golden motes; night fireflies (rising, blinking) + `stars` twinkle. wind only from the breeze surprise (leaves +
petals sideways). `party()` = petal confetti (`confetti_a/b`, `petal`) + sparkles. Cap 120. 2.5 s crossfade.

### 5.4 `BT.Bot` — taps the right crate most of the time (through `pointerDown/pointerUp`), drags sometimes, taps the bird sometimes.
### 5.5 Test hooks — as before (`momoScreen()`, `birdScreen()`, World `momoHit()`), plus `w.hoist` and `momoJump()`.

## 6. Voice, language — helper **Momo** (written and spoken "Momo"; VI "thỏ Momo"), a cheerful little bunny girl: pitch
≈ 1.2, rate ≈ 0.9. Farm animals (VI with classifier): cow "con bò", pig "con heo", sheep "con cừu", duck "con vịt",
hen "con gà mái"/"con gà", horse "con ngựa", goat "con dê", cat "con mèo". Sounds (`p.sound`): "Who says moo? Find that
crate!" / "Bé ơi, bạn nào kêu ò ó… ụm bò nhỉ?" — VI sounds: bò "ụm bò", heo "ụt ịt", cừu "be be", vịt "cạp cạp", gà "cục
tác", ngựa "hí hí", mèo "meo meo".
- `p.colors` "Find the {color} crate!" / "Bé ơi, tìm thùng màu {color} nhé!", `p.shapes` "Put the {shape} crate on
  top!", `p.countUp` "Crate number {n}!", `p.count` "Find the crate with {n} eggs!", `p.animals` "Find the {animal}
  crate!", `p.size`, letters etc. as before. 3 wordings each. The verb is "tap" or "pick" (both work).
- `sayStack` names the crate and counts the tower ("Red! Two crates tall!" / "Màu đỏ! Tháp cao hai tầng rồi!"),
  `sayWrong` ("Clonk! That's the blue crate. Let's find red!"), `sayTap`, `hook[]` ("Up it goes!" — short, optional,
  spoken only on the FIRST hoist of a session), `count.<n>`, `towerDone[]` ("We reached the golden carrot!"), `flowers[]`
  ("Sunflowers! Let's count them!"), `blow[]` → super hop + munch ("Super hop! Munch munch… yummy!"), `hint[]`, `idle[]`,
  `praise[]`, `great[]` with `{child}`, `talk.*`, `weather.0..3` ("Good morning, farm!", "Sunny noon on the farm!",
  "The sun is going down — so pretty!", "Good night, stars! Let's build one more!"), `surprise.breeze`, `surprise.bird`,
  `bird.tap` ("Tweet tweet! Bye-bye, little robin!"), `gust` ("Whoa, a breeze! I've got it!"), `deal[]` ("Let's build a
  tower up to the golden carrot!"), `topic.*`, `session.done`, `ui.*` incl. `ui.volume`, logo lines "Momo's" /
  "Farm Tower", VI "Thỏ Momo" / "Xếp Tháp Nông Trại".
- Remove every sea/reef/octopus/bubble/pearl/starfish/jellyfish/puffer/shell/coral word from the texts.
