# Sasa's Oasis Dig — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.FO`**, storage prefix **`fo:`**. Classic `<script>` files, no build
step, node-safe at load (touch the DOM lazily). The code base is a copy of `../polar-bear-snow-dig/` (Nuka's Snow Dig, the
same *seek* family, 2026-11-23) with `NK → FO`, `nk: → fo:`, `nuka → sasa`, `seal → meerkat`, `tern → dove` already
replaced everywhere (comments still talk about snow, the aurora and a polar bear: fix them in the files you own).
**When a detail is missing here, do what `../polar-bear-snow-dig/docs/DESIGN.md` / `MECHANICS.md` / `VOICE.md` say** (the
proven base: layout tiers, hit tests, hint/idle rules, Talk time, prompt protection, test hooks). This file lists what is
NEW and what is RENAMED. Target: iPhone + iPad Safari first, portrait and landscape.

## 1. What changes versus Nuka's Snow Dig (the core loop must FEEL different)
| Nuka's Snow Dig | Sasa's Oasis Dig |
|---|---|
| rub a snow drift: each stroke = one paw scoop; a tap = 1 scoop then slow auto scoops (0.85 s) | **ONE tap** on a sand dune calls a little **sand whirlwind** (a friendly dust devil, no face) that drops in and spins on the dune, blowing the sand away in **gusts** by itself (auto gust every `autoScoop` ≈ 0.32 s → a dune is open in ≈ 1.3 s). Rubbing / circling the finger over the dune still counts strokes and queues extra gusts (faster), but is never needed |
| Nuka the polar bear cub, brown scarf | **Sasa** (`sasa`), a little **fennec fox** with huge ears and a straw sun hat, bottom-left |
| arctic snowfield | **golden desert with a palm oasis** — spring → summer → autumn → winter (winter = a starry desert night) |
| a right hat twirls, then floats up to the aurora ribbon | every right find rides a **water spring**: a fountain jet shoots up out of the hole (`fountain` phase, ≈ 0.75 s), lifting the thing, which bobs on top of the jet; then it **floats** to its slot on the **flying carpet** (the old shelf box) with a sparkle trail. The hole stays as a **tiny oasis pool** with a palm sprout and two flowers (`m.oasis` 0 → 1 grows) |
| aurora ribbon in the sky | **flying carpet** (a woven rug floating and gently waving) in the same box (`layout.shelf`); `w.aurora` keeps its name (n, glow, ripple = the carpet's round-end wave) |
| round end: belly-slide | round end: **fennec pounce** — Sasa crouches, leaps in a high arc to the right, dives head-first into the sand (only her hind half and wiggling tail stick out, a sand burst), pops out with sand on her nose and hops back home |
| seal pup out of an ice hole; arctic tern | a **meerkat** pops out of its sand burrow and stands up tall; a **little dove** flies across the sky |

## 2. Screen and layout — unchanged from the base
Same `logicalSize`, `computeLayout`, `layoutTier`, mound placement, hit tests. `layout.bun` stays the helper box (it is
Sasa); `layout.shelf` is the box of the **flying carpet** (same slots, same size rules — only the art changes).

## 3. Art style guide (ALL artists)
- **Original only.** Web research for reference only; never copy a known character or brand (no Fox from Zootopia/Nick
  Wilde, no Swiper, no Tails, no Fennekin/Pokémon, no Little Prince fox, no Aladdin carpet / Disney looks, no Timon for the
  meerkat). Own design.
- Flat cartoon, chunky rounded shapes, big friendly eyes with a white catch-light, rosy cheeks. Outline ≈ 4 px (at viewBox
  256) in a darker tone of the fill (never pure black). One-step cel shading + one soft highlight upper-left.
- SVG: no `<text>`, no fonts, no scripts, no external refs, ≤ 1 light `feGaussianBlur`. `width`/`height` = viewBox.
- **Answer palette (exact hex, base/dark/light) — unchanged**: red `#E84A4A/#A8282E/#F7A0A0`, blue `#3C8DE8/#1F5BA8/#A6CCF5`,
  yellow `#FFD23F/#C99A12/#FFEB9C`, green `#4CC26B/#2A8343/#A8E6B8`, orange `#FF9A2E/#C4650C/#FFCB8E`,
  purple `#8E44AD/#6840A8/#D2BDF3`, pink `#FF8FC0/#C9558A/#FFCCE2` (pink from age 5). `FO.PALETTE` in `content.js`.
- **Sand** (dunes, holes, flung sand) — paler and greyer than answer yellow/orange so those pop: dune `#F0DCAE` (shade
  `#D9BD86`, outline `#A88752`, highlight `#FBEED0`, a few soft ripple lines `#E2C892` and tiny pebbles), hole inside
  `#C29A64` → `#8E6B42` (warm brown). At night (winter) dunes are `#B7A9C4` (lilac-grey moonlit sand) with outline
  `#6E6386` and a soft moon-rim highlight `#E4DCEF`. Yellow things get a darker outline so they read on sand (`lineOf`).
- **Oasis water** (fountain jets, pools): `#8FD6DF` light / `#55B3C4` mid / `#2F8095` deep, white foam `#F4FCFD` — a
  turquoise that is clearly lighter/greener than answer blue. **Oasis plants**: muted olive greens `#8DB26B` / `#5E8C4A`
  (never answer green `#4CC26B`), palm trunk `#A8794D`.
- **Sasa**: a chubby baby fennec fox (big head ~45 % of the height, **huge upright ears** ~as tall as the head, short pointy
  snout, big dark eyes with catch-lights, tiny dark nose). Fur **fawn `#E7C394`** (shade `#CFA474`, outline `#8A633F` —
  warmer/pinker and darker than the pale sand so she separates from the dunes), cream face, chest and inner ears
  `#FFF4E2`, inner-ear blush `#F2C6B4`, cheeks `#F3BFB2`, paws slightly darker `#D7AE7E`, fluffy tail with a **dark brown
  tip `#6B4A33`**. A little **straw sun hat** `#E8D5A3` (dark `#B59B62`) with a **brown band `#8E5B3A`**, ears poking up
  through two slits. Never wears an answer colour.
- **Desert oasis** (calm, a bit desaturated so answer colours pop): far = rolling golden dunes, a distant mesa/rock arch,
  maybe a far camel caravan silhouette (muted, tiny); mid = a palm oasis (date palms, a calm pool with reeds, a sandstone
  wall / little dome house, cactus-free — this is an Old-World oasis), rocks; ground = the sandy dig site, ripples,
  footprints, pebbles. Moods (`spring | summer | autumn | winter`, index 0..3):
  - spring: sky `#BFE6F2 → #F3F1DE`, desert wildflowers (muted lilac `#B9A6C9` / cream / soft coral `#E7A89A` dots), fresh
    green palms;
  - summer: sky `#8FD0F0 → #F7E9C4`, a big hot sun, heat shimmer near the horizon, sand a touch warmer;
  - autumn: sky `#F2C48F → #F8E3C4` (warm low light, lilac top `#C9AFC9`), ripe date bunches on the palms (muted
    `#A9653B`), a breeze blows sand ribbons (NOT answer orange/red: greyer, darker);
  - winter: a clear **starry desert night**: sky `#1C2450 → #3A4A7A`, a crescent moon, many stars, a soft milky band,
    lantern-lit windows in the little house (warm `#F6D48A`), cool lilac-grey sand.

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Sasa, surprises & icon — character artist A (`tools/art_sasa.py` → SVG)
| File | viewBox | Notes |
|---|---|---|
| `characters/sasa_{idle,blink,talk,happy,cheer,think,oops,wave,point,dig}.svg` | 0 0 300 300 | Sasa 3/4 view facing RIGHT (towards the field) but eyes on the child, **feet anchor (150, 292)**, identical body in every frame (the ears + hat may tilt a little); happy = big smile; cheer = both paws up, eyes ^^; think = head tilt, paw on chin; oops = "hmm?" ears tilted (never sad); talk = mouth open; wave = one paw high; point = right paw pointing right/up-right; dig = one paw raised, circling like a conductor calling the whirlwind (motion swirl lines beside the paw), excited |
| `characters/sasa_jump.svg` | 0 0 300 300 | the **pounce leap**: body stretched in an arc, front paws together pointing forward-down (to the RIGHT), hind legs trailing, tail streaming back, ears back, delighted face; centre of the body near (150, 170), feet anchor convention still (150, 292) = the point under her belly |
| `characters/sasa_dive.svg` | 0 0 300 300 | **head-first in the sand**: ONLY her hind half sticks up out of the ground — hind legs kicking, fluffy tail with the dark tip up high (draw a small sand mound ring around her middle at the bottom, `#F0DCAE` with outline `#A88752`, ≈ 160 wide); bottom anchor (150, 292) |
| `characters/sasa_full_wave.svg` | 0 0 300 300 | title pose: waving, the other paw holding a small found seashell |
| `characters/meerkat.svg`, `characters/meerkat_happy.svg` | 0 0 160 140 | a cute meerkat standing up tall out of a sand burrow (slim sandy-grey body `#C9B08E`, shade `#A58D6C`, outline `#6E5B43`, dark eye patches, tiny paws held in front, a ring of sand `#F0DCAE` with a dark hole around its feet), bottom anchor (80, 136); happy = eyes ^^, one paw waving |
| `characters/dove.svg`, `characters/dove_flap.svg` | 0 0 200 140 | a little white dove (white body, soft grey wing tips `#C3C8D0`, tiny peach beak/feet `#E6A98C` small areas), wings up / wings down, facing RIGHT, centre anchor |
| `ui/star.svg`, `ui/star_empty.svg` | 0 0 64 64 | keep the existing ones |
| `icon.svg` | 0 0 512 512 | full-bleed: Sasa beside a dune holding up a red sand bucket, a small water spring sparkling, palm leaves + warm sky |
Delete `sasa_slide.svg`. Contact sheets: `tools/sasa_sheet.js` → `docs/art/sasa_sheet.png`, `sasa_3x.png`. Re-render the
PNG icons with `tools/render_icons.js` (180/192/512 → `game/assets/icons/`).

### 4.2 Dig art (canvas code) — character artist B: `game/js/dig_art.js` → `FO.DigArt` (same API as the base + 1 new fn)
Pure canvas drawing (Path2D, cache paths), node-safe at load. Origin = **bottom centre**, `size` = the thing's height.
```
FO.DigArt.drawThing(ctx, thing, size, opt)
  // thing = { kind, color?, shape?, animal?, text?, size? }  opt = { wob, glow 0..1, dim 0..1, night 0..1, shadow }
  //  kind 'bucket' : a kid's sand bucket (pail) in thing.color (base/dark/light): tapered body, thick rolled rim, a curved
  //                   handle arching over the top, a little embossed star on the side; the RIM + HANDLE + top of the body
  //                   is what peeks (readable colour in the top 40 %); width ≈ 0.85 size
  //  kind 'tile'   : a chunky glazed mosaic tile in thing.shape (FO.SHAPES = circle, square, triangle, star, heart, rect,
  //                   diamond, oval) filled thing.color with a cream grout rim, glossy highlight and a tiny inlaid dot
  //                   pattern — the silhouette IS the shape (readable from the top 40 %); rect 1.5:1 wide, oval 1:1.35 tall
  //  kind 'shell'  : a happy scallop seashell standing up (fan ridges, little smile + eyes optional = NO, keep it a plain
  //                   cute shell), cream-peach `#F6DCC4` with ridges `#D9AE8C`, outline `#9A6E4E`; NOT an answer colour
  //                   (for counting and big/small)
  //  kind 'toy'    : a soft plush toy of thing.animal (FO.ANIMALS = camel, tortoise, lizard, rabbit, owl, hedgehog, cat,
  //                   goat) — sitting, head on top, recognisable from the top 45 % (camel: hump + long neck head; tortoise:
  //                   domed patterned shell + head; lizard: green-free — sandy-ochre `#C9A35E` with a curly tail; rabbit:
  //                   long ears; owl: big eyes + ear tufts; hedgehog: spines; cat: pointy ears + whiskers; goat: little
  //                   horns + beard). Own natural, slightly muted colours, distinct from each other and from answers
  //  kind 'tablet' : a rounded sandstone tablet (`#E8CFA0`, outline `#8E6B42`, chipped edge) with thing.text carved big in
  //                   the upper half (deep brown `#5A3B22` with a light bevel), readable when only the top 60 % shows
FO.DigArt.thingBox(thing, size) → { w, h }
FO.DigArt.drawMound(ctx, mound, opt)    // a SAND DUNE: dig 0 = a full rounded heap of sand (width w, height h0, slightly flat
  //   top where the thing peeks out, soft shadow lower right, ripple lines, 2 pebbles); as dig grows the heap lowers and
  //   becomes a ring of loose sand around a hole (hole ellipse w × 0.55, h 0.16 w); dig 1 = the open hole with rims.
  //   opt = { glow 0..1 (soft gold rim + pulse), wob, night 0..1, sparkle 0..1, oasis 0..1 }
  //   NEW opt.oasis (state 'found' after the fountain): the hole fills with turquoise water (a small pool, ripple rings,
  //   foam edge) — 0.3: water; 0.6: a little palm sprout (2–3 fronds) pops up behind the pool on the left; 1.0: + two tiny
  //   flowers (cream / soft coral) and grass tufts on the rim. Must look lovely at 0.5× and 1× item size.
FO.DigArt.drawHoleBack(ctx, mound, opt)
FO.DigArt.drawShovel(ctx, angle, size, opt)   // NOW THE SAND WHIRLWIND (same name so world/render need little change):
  //   origin = the whirlwind's BOTTOM TIP (touching the dune top); a funnel of 4–6 curved translucent sand bands (cream
  //   `#F6E6C0` / `#E2C48C`, alpha 0.35–0.8), wider at the top (≈ 0.75 size wide, size tall), a few sand grains and two
  //   tiny leaves spinning in it; NO face. `angle` = a lean (rad, small), opt { t (s: the bands rotate/scroll with t),
  //   sand 0..1 (how much sand it is carrying: denser bands), alpha }
FO.DigArt.drawSandBit(ctx, r, rot, opt)       // one flung SAND clump (golden `#E9CF96` with a darker side), origin = centre
FO.DigArt.drawFountain(ctx, h, t, opt)        // NEW: a water-spring jet, origin = the hole centre on the ground, h = jet height
  //   px (0 = just a bubbling ring), t (s) animates the wobble + droplets, opt { alpha, night 0..1, w (base width, default
  //   0.5 × h clamped 26..70) }: a column of turquoise water with white foam, a rounded crown at the top that splashes out
  //   in 6–10 droplets falling both sides, a splash ring at the base
FO.DigArt.drawShelf(ctx, shelf, opt)          // THE FLYING CARPET in box layout.shelf: a long woven rug spanning shelf.w
  //   (height ≈ 0.28 shelf.h, its top surface at the slot y = where finds sit), muted deep plum `#7E4E63` field with a
  //   cream `#F1E3C6` border, ochre `#C8A15A` + teal-grey `#6E9A9A` diamond motifs (muted — finds must pop on it), tassel
  //   fringe at both ends. It floats: the whole rug undulates as a travelling wave (amplitude ≈ 4 px idle) using opt.t;
  //   opt = { t (s), n (finds so far → small sparkles), ripple 0..1 (round end: a big wave amplitude ≈ 14 px runs along
  //   it), night 0..1 (moonlit tint), alpha }. A soft shadow is NOT drawn (it is in the sky). FO.DigArt.carpetY(shelf,
  //   x, opt) → the y offset of the carpet surface at x (so render can bob finds with the wave)
FO.DigArt.drawIcon(ctx, thing, size)          // Talk time / previews, origin = CENTRE: 'bucket' {color} | 'blob' {color} |
  //   'tile' {shape,color} | 'toy' {animal} | 'shell' {} | 'number' {n} | 'letter' {text} | 'dots' {n} (n shell icons in a
  //   tidy grid) | 'size' {size, kind:'shell'|'bucket'}
FO.DigArt.drawGhostHand(ctx, size, t, opt)    // friendly pointing hand, origin = fingertip, t 0..1 tap; opt.rub → a little
  //   circular swirl arrow around the fingertip (demo of "circle to spin faster")
```
Contact sheets (`tools/dig_sheet.js` → `docs/art/dig_*.png`): every thing × colour/shape/animal at in-game size and 3×,
dunes at dig 0 / 0.33 / 0.66 / 1 with a thing peeking (clipped), oasis 0.3 / 0.6 / 1 on spring / summer / autumn / winter
ground, the whirlwind at 3 t values, the fountain at h 0 / 60 / 160, the carpet with 0 / 4 / 12 finds and ripple.

### 4.3 Environment — environment artist (`tools/art_env.js`, `tools/env_scenes.js` RECIPE)
For `m ∈ spring|summer|autumn|winter`: `env/far_<m>.svg` (0 0 1200 720; dunes + far mesa, bottom-anchored, tileable,
transparent top, `<!-- sky #top #bottom -->` comment), `env/mid_<m>.svg` (0 0 1200 300; palm oasis with pool, reeds,
sandstone house/wall, rocks), `env/ground_<m>.svg` (0 0 1200 260; sandy dig site, tileable, top 40 px a soft edge).
`env/sun.svg`, `env/moon.svg` (0 0 200 200; a crescent), `env/cloud_a.svg`, `env/cloud_b.svg` (0 0 300 140, wispy).
Particles (0 0 32 32): `snow` (= a drifting **sand grain** cluster, golden — kept name), `sand` (flung sand clump, golden),
`dust` (soft sand puff, cream), `petal` (spring: a tiny desert-flower petal, muted lilac/cream), `fluff` (summer: a
heat-shimmer mote / dandelion-like seed, cream), `leaf_a`, `leaf_b` (autumn: tiny palm-frond bits / dry leaves, muted
ochre/olive), `sparkle`, `star` (twinkle), `mote`, `confetti_a`, `confetti_b`, `dot` (white, tinted by code), `feather`
(tiny white, for the dove), NEW `drop` (a turquoise water droplet). Composed scenes at 1556×720, 960×720, 720×1556 per
mood + seam test → `docs/art/`. Keep `tools/env_scenes.js` RECIPE in sync with what `render.js` does (lead copies it).

## 5. Code architecture (`game/js/`) — ownership
| File | Owner |
|---|---|
| `rng.js`, `content.js`, `world.js`, `weather.js`, `bot.js` (+ `tests/unit/run.js`, `tests/sim/*`, `docs/MECHANICS.md`) | mechanics engineer |
| `i18n.js`, `voice.js`, `input.js` (+ `tests/unit/i18n_voice.test.js`, `docs/VOICE.md`) | voice & input engineer |
| `dig_art.js` (+ `tests/unit/dig_art.test.js`, `tools/dig_sheet.js`) | character artist B |
| `characters/*`, `icon.svg`, `game/assets/icons/*` (+ `tools/art_sasa.py`, `tools/sasa_sheet.js`, `tools/render_icons.js`) | character artist A |
| `env/*`, `particles/*` (+ `tools/art_env.js`, `tools/env_scenes.js`) | environment artist |
| `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `index.html`, `style.css`, manifest, `tests/e2e/*`, `tests/visual/*` | lead |

### 5.1 Content (`content.js`) — as the base with these renames
- Thing kinds: `hat → bucket` (colours), `gem → tile` (shapes, shapes5), `fish → shell` (count, size), `toy` (animals,
  initial — NEW list `FO.ANIMALS = ['camel','tortoise','lizard','rabbit','owl','hedgehog','cat','goat']`), `tablet`.
- `FO.WORDS` for `initial` (VI words without classifier): lạc đà L, rùa R, thằn lằn T, thỏ T, cú C, nhím N, mèo M, dê D —
  initials distinct in a round (content self-checks per language). EN: camel C, tortoise T, lizard L, rabbit R, owl O,
  hedgehog H, cat C, goat G.
- `size` (age 3): two shells (or two buckets), big ×1.25 and small ×0.72.
- Peek fractions (`CONFIG.peek`): bucket 0.40 (rim + handle), tile 0.42, toy 0.48, shell 0.42, tablet 0.62.
- Prompt keys unchanged (`p.colors {color}`, `p.shapes {shape}`, `p.size {size, kind}`, `p.animals {animal}`,
  `p.count {n}`, …). `kind` param values are the new kind names.

### 5.2 `FO.World` — as the base plus:
- **Tap → whirlwind (the core gesture).** `w.shovel` IS the whirlwind (`DigArt.drawShovel`). A tap on a buried dune
  starts the dig as before; then the whirlwind does auto "gusts" every `autoScoop` (≈ 0.32 s) until open — the dune
  needs `scoops` gusts (3 from age 4, 2 at age 3, as the base). Each gust: the dune drops a step, sand flies OUT BOTH SIDES
  in a spiral-ish spray (alternate sides; half the clumps get extra upward speed), event `scoop` as before.
  Whirlwind states: `in` (drops from above onto the dune top, `shovelIn` ≈ 0.22 s, spinning up), `scoop` (stays centred on
  the dune top, small lean wobble ±0.12 rad, x jitter ±4 px; `S.sand` pulses up on each gust), `out` (rises and fades,
  `shovelOut` 0.3 s). `S.spin` (rad/s-integrated phase, + `_pspin`) for the band animation; `S.angle` = lean. `S.y` = the
  whirlwind's bottom tip = the current dune top. Rub strokes (kept code) queue extra gusts (`scoopFast`) — faster, never
  needed. Bot: taps only (rub 20 % of the time).
- First round of the first chapter: the hint hand demonstrates a TAP on the right dune once after the first ask
  (`hintHand.rub` stays false; drop the rub demo, or keep it off by config). Event `rubDemo` no longer fires.
- **Fountain for EVERY right find (replaces the hat twirl and the prep hop).** After the right thing has risen
  (`found`), `m.after = 'fountain'`: `m.jet` 0 → 1 over `fountainUp` 0.35 s (jet height = `fountainH` 150 px × jet,
  clamped so the thing's top stays below the shelf bottom − 10), the thing rides on top (thingY = hole y − jet height),
  bobs ±6 px for `fountainHold` 0.45 s, then it starts the float to the carpet from there; the jet falls back
  (`fountainDown` 0.4 s) to 0. Fields `m.jet` + `_pjet`, `m.jetY` (screen y of the jet top) + `_pjetY`. Events
  `fountain {id, x, y}` (jet starts: audio "fsssh" + droplets) and the existing `found`. Then `m.oasis` 0 → 1 over
  `oasisTime` 1.2 s (+ `_poasis`), event `oasis {id, x, y}` when it starts (render: sparkle; audio: "bloop").
  A found dune keeps `state 'found'` with its oasis pool until the round clears. Counting rounds: the same for each shell.
- **Float to the carpet**: as the base float (ease-in-out 0.9 s, sway ±18 px, trail). Event `shelved` as before;
  `w.aurora = { n, glow, ripple }` unchanged (ripple = carpet wave at round end).
- **Chapter end**: as the base (carpet items rise and fade, staggered).
- **Pounce in `cheer`** (replaces the belly-slide, `cheerTime` 2.2 s): `w.bun.pounce` 0..1 phase timeline + fields
  `w.bun.slideX` (px offset of the feet point, ≥ 0, keep the name) + `_pslideX`, NEW `w.bun.jumpY` (px, ≥ 0 = height above
  the ground, arc) + `_pjumpY`, `w.bun.mood`: `'cheer'` crouch (0.2 s) → `'jump'` (leap out `slideOut` ≈ 0.55 s, a
  ballistic arc, apex ≈ 0.55 × bun.h, to slideX = D) → `'dive'` (0.7 s at D, jumpY 0; event `pounce {x, y}` on landing:
  sand burst) → `'jump'` (pop out + hop back home, 0.5 s, smaller arc apex 0.3 × bun.h, event `popOut {x, y}`) → `'happy'`.
  `slideDist` = min(360, 0.4 W), clamped so Sasa (≈ bun.h × 0.62 wide) stays on screen and never covers the bubble; keep
  `slideBox()` (box of the whole move) for tests. `w.bun.slide` stays a 0..1 "is away from home" flag for older code.
- Surprises: `meerkat` (pops out of a burrow in a free spot of the field; tap → `meerkatTap`, spins + waves) and `dove`
  (flies across the sky band; tap → `doveTap`, loop-the-loop, feathers) — logic unchanged from seal/tern.
- Remove the hat-twirl path (`twirl`, `twirlTime`) and `slidePuff`; add the new kinds to `peek`, `thingW`.

### 5.3 `FO.Weather` — moods `spring | summer | autumn | winter` (index 0..3, crossfade 2.5 s). `ambient` as the base;
`ambient.aurora` → always 0 (no aurora); NEW `ambient.heat` 0..1 (summer 1: render draws a heat shimmer near the horizon)
and `ambient.stars` 0..1 (winter 1). Particles: spring = a few desert-flower petals + light motes; summer = heat motes +
a rare sand grain drift; autumn = a breeze: sand ribbons (`snow` sprite = sand grains, blown sideways) + tumbling palm
bits; winter = twinkling stars in the sky band + rare shooting star (`w.shoot` {x, y, vx, vy, life} or a particle kind)
— no snowfall. `addSand`/`addDust`/`burst` as before (sand = golden). NEW `addDrops(x, y, n)` → turquoise `drop`
particles (fountain splash, gravity). `setParty(on)` (confetti). Cap 120.

### 5.4 `FO.Bot` — as the base; mostly taps (rub 20 %).

### 5.5 Test hooks — as the base (`window.FO.debug`, `moundScreen`, `bunScreen` (= Sasa), `meerkatScreen`,
`doveScreen`, `answer()`, `rubMound(id)`).

## 6. Voice — helper **Sasa** (EN "Sasa", VI titles "Cáo Sasa"; VI TTS reads "Sa Sa"): a cheerful little fennec fox;
pitch ≈ 1.25, rate ≈ 0.9. Title "Sasa's Oasis Dig" / "Cáo Sasa Đào Cát Ốc Đảo"; logo lines "Sasa’s" / "Oasis Dig",
"Cáo Sasa" / "Đào Cát Ốc Đảo". Things (VI with classifiers): bucket "cái xô", tile "viên gạch" (shape tiles: "viên gạch
hình tam giác"), shell "cái vỏ sò", toys "con lạc đà / con rùa / con thằn lằn / con thỏ / con cú / con nhím / con mèo /
con dê", tablet "tấm đá chữ …", dune "đụn cát". Meerkat "chú cầy meerkat" (EN "meerkat"), dove "chim bồ câu".
- Prompts (3 wordings each): `p.colors` "Find the {color} bucket!" / "Bé ơi, tìm cái xô {color} nhé!", `p.shapes` "Dig up
  the {shape} tile!", `p.count` "Dig up {n} shells!" / "Bé đào {n} cái vỏ sò nhé!", `p.animals` "Where is the {animal}?".
- Lines: `rub[]` → tap hint ("Tap the sand — whoosh!" / "Bé chạm vào đụn cát nào — vù vù!"), `say.scoop` ("Whoosh,
  whoosh!"), found lines per kind ("A red bucket — hooray!", "The star tile!", "The camel! Hello!"), `fly[]` (rarely:
  "Up on the flying carpet!" / "Lên tấm thảm bay nào!"), `fountain[]` (rarely: "A water spring!" / "Nước phun lên kìa!"),
  `slide[]` → pounce ("Pounce!" / "Nhảy nè — hụp!"), `weather.0..3` ("Spring — the desert is blooming!", "Summer — so
  hot and sunny!", "Autumn — the dates are ripe!", "Night in the desert — look at all the stars!"), `surprise.meerkat`,
  `meerkat.tap`, `surprise.dove`, `dove.tap`, `enter[]` ("New sand dunes!").

## 7. Integration (lead) — title (Sasa waving beside a dune with a red bucket, carpet, ▶ Play, star total, language toggle,
hold-⚙), settings with volume, HUD, bubble, pause with −/+, chapter banner, Talk time, session done (every find of the
session dances on the carpet, confetti). Render: sky → stars (winter) → sun/moon → clouds → far → heat shimmer → mid →
ground → carpet + finds → back dunes → meerkat → Sasa → front dunes (hole back → clipped thing → dune / oasis) → fountains
→ risen things → night glow → sand clumps → whirlwind → float trails → flying finds → dove → hint hand → particles → fx →
banner. Audio: whirlwind "whoosh" (filtered noise sweep) per gust, sand patter, reveal "pop", fountain "fsssh" + bloop,
float "shimmer" + carpet "chime", count chimes, wrong "boing", meerkat chirp, dove coo-flutter, pounce "boing-fwump",
ambient desert breeze + distant bird calls (day), crickets (night), music per mood (oud-like plucks / kalimba / marimba,
ducked under speech).

## 8. Performance — ≤ 10 dunes, Path2D cached, ≤ 80 sand clumps + ≤ 120 particles; adaptive quality as before.
