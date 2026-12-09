# Lala's Little Digger — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.KD`**, storage prefix **`kd:`**. Classic `<script>` files, no build
step, node-safe at load (touch the DOM lazily). The code base is a copy of `../fox-oasis-dig/` (Sasa's Oasis Dig, the same
*seek* family, 2026-11-30) with `FO → KD`, `fo: → kd:`, `sasa → lala`, `meerkat → chipmunk`, `dove → robin`, mood names
`spring|summer|autumn|winter → morning|noon|sunset|night` (incl. env file names) already replaced everywhere (comments
still talk about the desert, sand dunes, whirlwind, fountain, oasis and a fennec fox: fix them in the files you own).
**When a detail is missing here, do what `../fox-oasis-dig/docs/DESIGN.md` / `MECHANICS.md` / `VOICE.md` say** (the proven
base: layout tiers, hit tests, hint/idle rules, Talk time, prompt protection, test hooks). This file lists what is NEW.
Target: iPhone + iPad Safari first, portrait and landscape.

## 1. What changes versus Sasa's Oasis Dig (the core loop must FEEL different)
| Sasa's Oasis Dig | Lala's Little Digger |
|---|---|
| one tap → a whirlwind drops onto the dune and blows the sand off | one tap on a sand mound → Lala's **little wooden toy digger** (an excavator on 4 chunky wheels) **drives over** (wheels roll, body bounces on soft suspension and tilts with acceleration), parks beside the mound and its **arm digs**: the bucket swings down into the sand, curls, lifts and swings out to the side to **dump a clod of sand** that flies in a real ballistic arc and lands with a puff. 3 scoops at age 4+ (2 at age 3 / counting). Extra taps on the same mound queue faster scoops. The digger stays parked until the next tap |
| a right find rides a water spring, then floats to the flying carpet | the digger's **bucket scoops the right find up and lifts it high** ("Ta-da!") — the arm raises, the find sits in the bucket and bobs — then the find floats up to the **camp bunting** (a rope strung across the sky between two pine branches, little muted triangle flags between slots); it hangs there under a wooden peg and swings like a pendulum |
| the hole becomes an oasis pool with a palm sprout | the hole becomes a **tiny pine sapling with two mushrooms and grass** (`m.oasis` 0 → 1 = `grow`; kept field name) — the beach turns into a little forest round by round |
| round end: carpet ripples + fennec pounce into the sand | round end: the bunting swings (ripple) and **Lala hops onto the digger's roof** (ballistic hop), sits and cheers while the digger does a happy **wheelie + honk "beep beep!"**, then she hops back home |
| meerkat, dove | a **chipmunk** pops out of a burrow by a log and stands up (tap → spin + wave); a **little robin** flies across the sky (tap → loop-the-loop) |
| desert, spring → winter | **mountain lake camping**: sandy lakeshore by a pine forest, a tent, a campfire, snowy peaks, **morning → noon → sunset → starry night** |

## 2. Screen and layout — unchanged from the base
Same `logicalSize`, `computeLayout`, `layoutTier`, mound placement, hit tests. `layout.bun` = Lala's box (bottom-left);
`layout.shelf` = the box of the **camp bunting** (same slots, same size rules — only the art changes). NEW
`layout.digHome` = where the digger parks between digs: just right of Lala on the ground line (x = bun.x + 0.95 bun.h,
y = bun ground y), clamped inside the play rect; the digger's size `diggerSize` = 1.15 × item.

## 3. Art style guide (ALL artists)
- **Original only.** Web research for reference only; never copy a known character or brand (no CAT/JCB/Tonka/LEGO/
  Bob the Builder/Paw Patrol/Blaze/Disney/Bluey/Peppa looks, no Blinky Bill / Koala Brothers / Kenny the koala / Sing). Own
  design.
- Flat cartoon, chunky rounded shapes, big friendly eyes with a white catch-light, rosy cheeks. Outline ≈ 4 px (at viewBox
  256) in a darker tone of the fill (never pure black). One-step cel shading + one soft highlight upper-left.
- SVG: no `<text>`, no fonts, no scripts, no external refs, ≤ 1 light `feGaussianBlur`. `width`/`height` = viewBox.
- **Answer palette (exact hex, base/dark/light) — unchanged**: red `#E84A4A/#A8282E/#F7A0A0`, blue `#3C8DE8/#1F5BA8/#A6CCF5`,
  yellow `#FFD23F/#C99A12/#FFEB9C`, green `#4CC26B/#2A8343/#A8E6B8`, orange `#FF9A2E/#C4650C/#FFCB8E`,
  purple `#8E44AD/#6840A8/#D2BDF3`, pink `#FF8FC0/#C9558A/#FFCCE2` (pink from age 5). `KD.PALETTE` in `content.js`.
- **Lakeshore sand** (mounds, holes, dumped clods) — paler/greyer than answer yellow/orange: mound `#E9D8B4` (shade
  `#CDB68A`, outline `#9C845C`, highlight `#F7EEDA`, a few pebbles `#B9B2A6` and a pine needle or two `#7D8B5E`), hole
  inside `#B9976A` → `#7E6244`. Sunset: a warmer tint is done by render's tint, not the art. Night: mounds `#A9A6BE`
  (moonlit) outline `#635F80`, rim highlight `#DCD8EC`.
- **Sapling/plants** (the "grow"): muted pine greens `#5F8A5A` / `#3F6B45` (never answer green `#4CC26B`), trunk
  `#8A6143`; mushrooms cream caps `#F1E2C8` with soft brown spots `#B98D6A` (never answer red).
- **The digger** (`DigArt.drawDigger`): a chunky **wooden toy** excavator — natural light wood body `#E2BF8A` (shade
  `#C49A63`, outline `#7E5A36`, visible wood-grain lines), a rounded cab with a window (`#CFE6EA` glass, highlight), a
  sage/teal-grey roof and arm stripes `#6E9A9A` (dark `#4B7272`), 4 big dark-walnut wheels `#5B4030` with cream hubs
  `#F1E3C6`, a little round headlight, a tiny flag on an antenna `#C98E8E` (dusty rose, small). Never an answer colour as a
  large area. Arm = boom (from the cab top) + stick + bucket with 4 rounded teeth, wood with teal-grey hinge pins.
- **Lala**: a chubby baby **koala** (big head ~48 % of the height, big round fluffy ears with white fluffy insides, a big
  oval dark nose `#3E3A42` with a highlight, small dark eyes with catch-lights). Fur **soft grey `#A7AAB4`** (shade
  `#8A8D99`, outline `#575A66`), cream chest/muzzle/ear fluff `#F4F1EA`, cheeks `#F0B9B6`, paws slightly darker `#9295A1`.
  A **teal-grey camp bandana `#6E9A9A`** (dark `#4B7272`) knotted round her neck and a tiny **cream bucket hat**? — NO hat
  (ears must show); bandana only. Never wears an answer colour.
- **Mountain lake camp** (calm, a bit desaturated so answer colours pop): far = layered blue-grey mountains with soft snowy
  peaks, a calm lake band with reflections; mid = pine forest edge, a canvas tent (cream `#EFE3C8` with muted teal-grey
  door), a log bench and a ring-of-stones campfire (small flame, muted), a wooden canoe on the shore, rocks; ground = the
  sandy lakeshore dig site with pebbles, pine needles, little grass tufts at the edges. Moods (index 0..3):
  - `morning`: sky `#CFE3F0 → #F6E9DA` (soft pink-peach sunrise low), mist over the lake, dew sparkles;
  - `noon`: sky `#8FCBEF → #E4F2F6`, bright, a few puffy clouds, dragonflies;
  - `sunset`: sky `#B99BC6 → #F3B98A → #F9DEBB`, long warm light, campfire glows brighter, lake shimmering gold;
  - `night`: a clear **starry mountain night**: sky `#17204A → #33447A`, a round moon, many stars, a soft milky band,
    the tent glows warm from inside (`#F6D48A`), campfire glow, fireflies.

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Lala, surprises & icon — character artist A (`tools/art_lala.py` → SVG)
| File | viewBox | Notes |
|---|---|---|
| `characters/lala_{idle,blink,talk,happy,cheer,think,oops,wave,point,dig}.svg` | 0 0 300 300 | Lala 3/4 view facing RIGHT (towards the field) but eyes on the child, **feet anchor (150, 292)**, identical body in every frame (ears may tilt a little); happy = big smile; cheer = both paws up, eyes ^^; think = head tilt, paw on chin; oops = "hmm?" ears tilted (never sad); talk = mouth open; wave = one paw high; point = right paw pointing right/up-right; dig = one paw raised holding a tiny wooden toy remote / "go!" pointing gesture with motion lines, excited |
| `characters/lala_jump.svg` | 0 0 300 300 | the **hop**: legs tucked, both paws up, ears flapping, delighted; feet anchor convention (150, 292) = point under her bottom |
| `characters/lala_dive.svg` (kept name = the **ride** pose) | 0 0 300 300 | Lala **sitting** (legs dangling forward-down, bottom at the anchor (150, 292)), both paws up cheering, mouth open "beep beep!"; this is drawn on the digger roof |
| `characters/lala_full_wave.svg` | 0 0 300 300 | title pose: waving, the other paw holding a small pinecone |
| `characters/chipmunk.svg`, `characters/chipmunk_happy.svg` | 0 0 160 140 | a cute chipmunk standing up out of a burrow (warm brown `#B07A4C`, shade `#8E5E38`, outline `#5E3E24`, cream belly/stripes `#F3E2C4` and dark stripes on the back, a ring of sand `#E9D8B4` with a dark hole round its feet), bottom anchor (80, 136); happy = eyes ^^, one paw waving |
| `characters/robin.svg`, `characters/robin_flap.svg` | 0 0 200 140 | a little round robin (brown-grey back `#8C7B6E`, soft rusty-peach breast `#E3A07A` — muted, NOT answer orange — cream belly), wings up / wings down, facing RIGHT, centre anchor |
| `ui/star.svg`, `ui/star_empty.svg` | 0 0 64 64 | keep the existing ones |
| `icon.svg` | 0 0 512 512 | full-bleed: Lala beside the wooden digger, its bucket holding up a red camp mug, pine trees + mountains + warm sky |
Contact sheets: `tools/lala_sheet.js` → `docs/art/lala_sheet.png`, `lala_3x.png`. Re-render the PNG icons with
`tools/render_icons.js` (180/192/512 → `game/assets/icons/`).

### 4.2 Dig art (canvas code) — character artist B: `game/js/dig_art.js` → `KD.DigArt`
Pure canvas drawing (Path2D, cache paths), node-safe at load. Origin = **bottom centre**, `size` = the thing's height.
```
KD.DigArt.drawThing(ctx, thing, size, opt)
  // thing = { kind, color?, shape?, animal?, text?, size? }  opt = { wob, glow 0..1, dim 0..1, night 0..1, shadow }
  //  kind 'mug'   : an enamel camping MUG in thing.color (base/dark/light): straight body with a rolled white-ish rim
  //                  (light tone), a big round handle on the right, a few tiny white speckles, a little chip of dark showing
  //                  at the rim; the RIM + HANDLE + top of the body is what peeks (colour readable in the top 40 %); w ≈ 0.9 size
  //  kind 'badge' : a chunky camp **scout badge** in thing.shape (KD.SHAPES = circle, square, triangle, star, heart, rect,
  //                  diamond, oval) filled thing.color with a stitched cream border (dashes), a glossy highlight and a tiny
  //                  embroidered pine-tree motif in a lighter tone — the silhouette IS the shape (readable in the top 40 %);
  //                  rect 1.5:1 wide, oval 1:1.35 tall
  //  kind 'cone'  : a happy **pinecone** standing up (scales in rows, warm brown `#9B6B43`, scale tips `#C79A6B`, outline
  //                  `#5E3E24`); NOT an answer colour (counting and big/small)
  //  kind 'toy'   : a soft plush toy of thing.animal (KD.ANIMALS = bear, deer, fox, rabbit, owl, hedgehog, raccoon, beaver) —
  //                  sitting, head on top, recognisable from the top 45 % (bear: round ears; deer: little antlers + spots;
  //                  fox: pointy ears + white-tipped muzzle — muted rust `#C77A52` not answer orange; rabbit: long ears;
  //                  owl: big eyes + ear tufts; hedgehog: spines; raccoon: mask + ringed tail; beaver: big front teeth +
  //                  flat tail). Own natural muted colours, distinct from each other and from answers
  //  kind 'sign'  : a little wooden **trail sign** (rounded plank `#D7B07A`, outline `#7E5A36`, two nail dots, a short post)
  //                  with thing.text painted big in the upper half (deep brown `#4A3020`), readable when the top 60 % shows
KD.DigArt.thingBox(thing, size) → { w, h }
KD.DigArt.drawMound(ctx, mound, opt)   // a SAND MOUND: dig 0 = a full rounded heap (w, h0, flat-ish top where the thing peeks,
  //   soft shadow lower right, pebbles, a pine needle); as dig grows it lowers into a ring of loose sand around a hole
  //   (hole ellipse w × 0.55, h 0.16 w); dig 1 = open hole with rims. opt = { glow 0..1 (soft gold rim + pulse), wob,
  //   night 0..1, sparkle 0..1, oasis 0..1 = GROW }: grow 0.3: the hole fills in with soft moss/soil; 0.6: a little pine
  //   sapling (3 tiers) pops up out of the middle; 1.0: + two cream mushrooms and grass tufts on the rim. Lovely at 0.5× and 1×.
KD.DigArt.drawHoleBack(ctx, mound, opt)
KD.DigArt.drawDigger(ctx, d, opt)       // NEW — THE WOODEN TOY DIGGER. Origin = the ground point under the middle of its
  //   wheels; d = { size (px, the body+cab height ≈ size, total length ≈ 1.25 size), face ±1 (1 = arm reaches RIGHT),
  //   tilt (rad, body pitch about the rear axle when face=1; + = nose up), bounce (px, body lift above the axles, suspension),
  //   wheel (rad, wheel rotation), reachX, reachY (the bucket tip target RELATIVE to the origin, px), curl (0 = bucket open
  //   facing down to dig, 1 = curled up carrying), load 0..1 (sand in the bucket), wheelie 0..1 (lifts the front wheels:
  //   adds nose-up tilt up to 0.35 rad) }, opt = { night 0..1, t (s), alpha, honk 0..1 (headlight flash + little "beep"
  //   motion lines) }. The arm is a 2-link IK (boom from the cab-top pivot, stick, bucket): solve angles so the bucket's tip
  //   reaches (reachX, reachY) if reachable, else stretch towards it (clamp). Arm lengths: boom 0.62 size, stick 0.55 size.
KD.DigArt.diggerArm(d) → { pivot:{x,y}, elbow:{x,y}, tip:{x,y}, seat:{x,y} }  // same maths, relative to the origin; `seat` =
  //   the roof-top point where Lala sits (used by world/render), `tip` = the bucket's tip (the clamped reach).
KD.DigArt.drawShovel(ctx, angle, size, opt)  // kept as a no-op-safe alias (draw nothing) for old callers
KD.DigArt.drawSandBit(ctx, r, rot, opt)      // one dumped SAND clod (`#E2CCA0` with a darker side), origin = centre
KD.DigArt.drawFountain(ctx, h, t, opt)       // kept but now draws a soft golden "ta-da" sparkle ring (radius ∝ h) — optional
KD.DigArt.drawShelf(ctx, shelf, opt)         // THE CAMP BUNTING in box layout.shelf: two pine-branch tips poke in from the left
  //   and right ends of the box; a rope hangs between them with a gentle sag (catenary-ish) through the slot y; small muted
  //   triangle flags (cream `#F1E3C6`, dusty teal `#7FA3A3`, dusty rose `#C9A1A1`, oat `#D9C9A3`) hang between the slots;
  //   at every slot a little wooden peg. It sways as a travelling wave (idle ≈ 3 px) with opt.t; opt = { t, n (finds →
  //   small sparkles), ripple 0..1 (round end: big swing ≈ 14 px), night 0..1, alpha }. KD.DigArt.carpetY(shelf, x, opt) →
  //   the y offset of the rope at x relative to the slot line (so render hangs finds on the rope; finds hang BELOW the peg)
KD.DigArt.drawIcon(ctx, thing, size)         // Talk time / previews, origin = CENTRE: 'mug' {color} | 'blob' {color} |
  //   'badge' {shape,color} | 'toy' {animal} | 'cone' {} | 'number' {n} | 'letter' {text} | 'dots' {n} (n pinecone icons)
  //   | 'size' {size, kind:'cone'|'mug'}
KD.DigArt.drawGhostHand(ctx, size, t, opt)   // as the base
```
Contact sheets (`tools/dig_sheet.js` → `docs/art/dig_*.png`): every thing × colour/shape/animal at in-game size and 3×,
mounds at dig 0 / 0.33 / 0.66 / 1 with a thing peeking (clipped), grow 0.3 / 0.6 / 1 on all 4 mood grounds, the digger
in 6 poses (rest, reaching down-right, digging curl, dumping up-left, carrying high with a mug, wheelie) at 1× and 2× and
face −1, the bunting with 0 / 4 / 12 finds and ripple.

### 4.3 Environment — environment artist (`tools/art_env.js`, `tools/env_scenes.js` RECIPE)
For `m ∈ morning|noon|sunset|night`: `env/far_<m>.svg` (0 0 1200 720; mountains + lake, bottom-anchored, tileable,
transparent top, `<!-- sky #top #bottom -->` comment), `env/mid_<m>.svg` (0 0 1200 300; pine forest edge, tent, campfire,
canoe, rocks), `env/ground_<m>.svg` (0 0 1200 260; sandy lakeshore dig site, tileable, top 40 px a soft edge).
`env/sun.svg`, `env/moon.svg` (0 0 200 200; a full round moon now), `env/cloud_a.svg`, `env/cloud_b.svg` (0 0 300 140, puffy).
Particles (0 0 32 32): `snow` (= drifting **dandelion/pine pollen fluff**, cream), `sand` (dumped clod bit, sand), `dust`
(soft sand puff, cream), `petal` (morning: a dew sparkle-drop / tiny wildflower petal, muted lilac/cream), `fluff` (noon:
a seed fluff), `leaf_a`, `leaf_b` (sunset: tiny pine needles / aspen leaves, muted ochre/olive), `sparkle`, `star`, `mote`
(night: a **firefly** — warm yellow-green glow dot, soft), `confetti_a`, `confetti_b`, `dot`, `feather` (tiny brown, for the
robin), `drop` (keep), NEW `heart` (soft pink heart for Lala's hug/cheer). Composed scenes at 1556×720, 960×720, 720×1556
per mood + seam test → `docs/art/`. Keep `tools/env_scenes.js` RECIPE in sync with what `render.js` does (lead copies it).

## 5. Code architecture (`game/js/`) — ownership
| File | Owner |
|---|---|
| `rng.js`, `content.js`, `world.js`, `weather.js`, `bot.js` (+ `tests/unit/run.js`, `tests/sim/*`, `docs/MECHANICS.md`) | mechanics engineer |
| `i18n.js`, `voice.js`, `input.js` (+ `tests/unit/i18n_voice.test.js`, `docs/VOICE.md`) | voice & input engineer |
| `dig_art.js` (+ `tests/unit/dig_art.test.js`, `tools/dig_sheet.js`) | character artist B |
| `characters/*`, `icon.svg`, `game/assets/icons/*` (+ `tools/art_lala.py`, `tools/lala_sheet.js`, `tools/render_icons.js`) | character artist A |
| `env/*`, `particles/*` (+ `tools/art_env.js`, `tools/env_scenes.js`) | environment artist |
| `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `index.html`, `style.css`, manifest, `tests/e2e/*`, `tests/visual/*` | lead |

### 5.1 Content (`content.js`) — as the base with these renames
- Thing kinds: `bucket → mug` (colours), `tile → badge` (shapes, shapes5), `shell → cone` (count, size), `toy` (animals,
  initial — NEW list `KD.ANIMALS = ['bear','deer','fox','rabbit','owl','hedgehog','raccoon','beaver']`), `tablet → sign`.
- `KD.WORDS` for `initial` (VI words without classifier): gấu G, hươu H, cáo C, thỏ T, cú C, nhím N, gấu mèo G, hải ly H —
  initials distinct in a round (content self-checks per language). EN: bear B, deer D, fox F, rabbit R, owl O, hedgehog H,
  raccoon R, beaver B.
- `size` (age 3): two pinecones (or two mugs), big ×1.25 and small ×0.72.
- Peek fractions (`CONFIG.peek`): mug 0.40, badge 0.42 (star 0.58, triangle/diamond 0.5), toy 0.48, cone 0.42, sign 0.72.
- Prompt keys unchanged (`p.colors {color}`, `p.shapes {shape}`, `p.size {size, kind}`, `p.animals {animal}`,
  `p.count {n}`, …). `kind` param values are the new kind names.

### 5.2 `KD.World` — as the base plus:
- **Tap → digger (the core gesture).** `w.shovel` is REPLACED by **`w.digger`** = { x, y (ground point, origin of
  drawDigger), `_px`, `_py`, face ±1, tilt, `_ptilt`, bounce, `_pbounce`, wheel, `_pwheel`, reachX, reachY, `_preachX`,
  `_preachY` (bucket tip target relative to x,y — world animates it, render passes it to drawDigger), curl, `_pcurl`, load,
  wheelie, `_pwheelie`, honk, size, state 'home'|'drive'|'dig'|'lift'|'wait'|'party' }. Keep `w.shovel` as a getter-free
  plain object with `state` mirroring old states ('off'|'in'|'scoop'|'out') only if needed by tests; render no longer uses it.
  - A tap on a buried mound starts the dig as before. Park spot: the digger parks on the ground beside the mound so that the
    bucket reaches the mound top: x = m.x − face·`parkDX`·size (face = +1 if m.x − parkDX·size ≥ play left + half the
    digger length, else −1), y = m.y + small offset (the mound's own ground line). `drive`: spring-damped motion (critically
    damped-ish, max speed `driveSpeed` ≈ 900 px/s, so a far drive ≤ 0.6 s; a near one ≈ 0.25 s); wheel += dx / wheelR;
    tilt = −k·accel (squats back when accelerating, dips forward braking) with a damped spring; bounce = a damped spring
    kicked on start/stop. While driving the arm folds up (reach to the rest pose).
  - `dig`: scoops every `autoScoop` ≈ 0.42 s (3 scoops from age 4, 2 at age 3/counting; queued taps → `scoopFast` 0.26 s).
    One scoop: bucket tip goes from above the mound down INTO the mound top (curl 0) → `biteAt` (event `scoop`, the mound
    drops a step, sand bits fly a little) → curls (curl → 1, load → 1) and lifts → swings out to the far side (the side away
    from the mound) and dumps: curl → 0, event `dump {x, y}`, **one big clod + 4–6 small bits** leave the bucket with the
    bucket's velocity + a little up (ballistic, gravity, land on the ground line with a puff + tiny bounce; event `clodLand`
    rate-limited). Use smooth curves for the bucket path (no teleports); the body rocks a little on each bite (tilt kick).
  - On reveal (the thing rises as the base): wrong → the bucket lifts back to a neutral raised pose, digger waits parked.
    Right → `m.after = 'lift'` (replaces 'fountain'; keep `m.jet` 0 → 1 as the lift progress and `m.jetY` = the screen y of
    the find's bottom while it rides): the bucket goes under the find (curl 0.6), lifts it up `liftH` ≈ 130 px (clamped so
    the find's top stays ≥ 10 px below the bunting box bottom, as `_jetMax`), find rides on the bucket (thingX follows the
    bucket tip x), bobs `liftHold` 0.35 s ("Ta-da!", event `fountain {id, x, y, h}` kept name = lift start → audio "whirr"),
    then floats to the bunting from there (`hop`); the arm lowers; then `m.oasis` (grow) 0 → 1 over `oasisTime` 1.2 s,
    event `oasis {id, x, y}` (sapling pops).
  - Counting rounds: the same for each pinecone.
  - After a dig the digger stays parked (`wait`) where it is; the next tap on another mound drives from there. At round
    clear it drives back home (`layout.digHome`) before / during the next round's enter.
- **Float to the bunting**: as the base float (ease-in-out 0.9 s, sway, trail). Event `shelved`; `w.aurora = { n, glow,
  ripple }` unchanged (ripple = bunting swing at round end).
- **Round-end party in `cheer`** (replaces the pounce; keep the field names): Lala hops (mood `jump`, ballistic,
  `bun.slideX` + `bun.jumpY`) from home onto the digger's seat (`DigArt.diggerArm(d).seat` → absolute; the digger has
  driven home beside her first — if it is still driving, she waits in `cheer`), sits (mood `dive` = the ride pose, her
  feet anchor = the seat point, `jumpY` = seat height above ground) for `rideTime` 1.0 s while the digger does a **wheelie**
  (`wheelie` 0 → 1 → 0, nose up, front wheels off the ground, a little bounce on landing) and **honks** twice (event
  `honk {x, y}` × 2; `digger.honk` pulses), then hops back home (mood `jump`) → `happy`. Events kept: `slide` (take-off;
  main says "Beep beep!"), `pounce {x, y}` (= sat down on the roof: hearts), `popOut` (= hop-off). `cheerTime` grows to
  fit (≈ 2.6 s). `slideBox()`/`pounceBox()` kept for tests (box of the whole move / pose box now) — inside the safe screen
  and clear of the bubble.
- Surprises: `chipmunk` (pops out of a burrow in a free spot of the field; tap → `chipmunkTap`) and `robin` (flies across the
  sky band; tap → `robinTap`) — logic unchanged.
- Bot: taps only (rub 10 %).

### 5.3 `KD.Weather` — moods `morning | noon | sunset | night` (index 0..3, crossfade 2.5 s). `ambient` as the base;
`ambient.heat` → always 0; NEW `ambient.mist` (morning 1: low lake mist band), `ambient.stars` 0..1 (night 1),
`ambient.fire` 0..1 (campfire glow strength: morning 0.2, noon 0.1, sunset 0.6, night 1). Particles: morning = a few dew
sparkles + pollen fluff; noon = seed fluff + a rare dragonfly-like mote; sunset = drifting pine needles / leaves on a light
breeze; night = **fireflies** (`mote` sprite, wander + blink) + twinkling stars + a rare shooting star (`w.shoot`). No snow.
`addSand`/`addDust`/`burst` as before (sand colour). NEW `addHearts(x, y, n)` (`heart` particles float up). `setParty(on)`.
Cap 120.

### 5.4 `KD.Bot` — as the base; taps (rub 10 %).

### 5.5 Test hooks — as the base (`window.KD.debug`, `moundScreen`, `bunScreen` (= Lala), `chipmunkScreen`,
`robinScreen`, `answer()`, `rubMound(id)`) + `diggerScreen()` (the digger's screen box).

## 6. Voice — helper **Lala** (EN "Lala", VI titles "Koala Lala"; VI TTS reads "La La"): a cheerful baby koala; pitch ≈ 1.25,
rate ≈ 0.9. Title "Lala's Little Digger" / "Máy Xúc Nhỏ Của Koala Lala"; logo lines "Lala’s" / "Little Digger",
"Koala Lala" / "Máy Xúc Nhỏ". Things (VI with classifiers): mug "cái cốc" (EN "mug"), badge "huy hiệu" (shape badges:
"huy hiệu hình tam giác"), cone "quả thông" (EN "pinecone"), toys "con gấu / con hươu / con cáo / con thỏ / con cú / con
nhím / con gấu mèo / con hải ly", sign "tấm biển chữ …", mound "đống cát", digger "máy xúc". Chipmunk "chú sóc chuột" (EN
"chipmunk"), robin "chim cổ đỏ" (EN "robin").
- Prompts (3 wordings each): `p.colors` "Find the {color} mug!" / "Bé ơi, tìm cái cốc {color} nhé!", `p.shapes` "Dig up
  the {shape} badge!", `p.count` "Dig up {n} pinecones!" / "Bé đào {n} quả thông nhé!", `p.animals` "Where is the {animal}?".
- Lines: `rub[]` → tap hint ("Tap the sand — the digger will dig!" / "Bé chạm vào đống cát nào — máy xúc sẽ đào!"),
  `say.scoop` ("Dig, dig!" / "Xúc, xúc!"), found lines per kind ("A red mug — hooray!", "The star badge!", "The deer!
  Hello!"), `fly[]` (rarely: "Up on the flags!" / "Treo lên dây cờ nào!"), `fountain[]` (rarely: "Ta-da!" / "Tèn ten!"),
  `slide[]` → the ride ("Beep beep!" / "Bíp bíp!"), `weather.0..3` ("Good morning, mountains!", "Noon — the sun is high!",
  "Sunset — the sky is orange!", "Night at the camp — look at the stars!"), `surprise.chipmunk`, `chipmunk.tap`,
  `surprise.robin`, `robin.tap`, `enter[]` ("New sand piles!").

## 7. Integration (lead) — title (Lala waving beside the digger, bunting, ▶ Play, star total, language toggle, hold-⚙),
settings with volume, HUD, bubble, pause with −/+, chapter banner, Talk time, session done (every find of the session
dances on the bunting, confetti). Render: sky → stars (night) → sun/moon → clouds → far → lake mist → mid (+ campfire glow,
tent glow at night) → ground → bunting + finds → back mounds → chipmunk → Lala (home) → front mounds (hole back → clipped
thing → mound / sapling) → risen things → **digger** (+ a find riding its bucket) → Lala on the roof (ride) → sand clods →
float trails → flying finds → robin → hint hand → particles → fx → banner. Audio: digger "brrrm" motor (soft square/saw
through a low-pass, pitch with speed) while driving, wheel crunch, scoop "shff" bite, dump "flump", clod patter, reveal
"pop", lift "whirr" + "ta-da" sparkle, float shimmer + peg "click", count chimes, wrong "boing", honk "beep beep" (two
toy-horn notes), chipmunk chirp, robin tweet + flutter, ambient: morning birds, noon breeze + lake lapping, sunset soft
crickets begin, night crickets + crackling campfire; music per mood (ukulele/kalimba plucks, gentle, ducked under speech).

## 8. Performance — ≤ 10 mounds, Path2D cached, ≤ 80 sand bits + ≤ 120 particles; adaptive quality as before.
