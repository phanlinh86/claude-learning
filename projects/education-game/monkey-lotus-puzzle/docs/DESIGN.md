# Tibu's Lotus Pond Puzzle — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.LP`**, storage prefix `lp:`. The code base is a copy of
`../bear-toybox-puzzle/` (Lulu's Toy Box Puzzle, 2026-12-27 — a working, tested jigsaw game) with `TB → LP`, `tb: → lp:`,
`Lulu → Tibu` replaced mechanically. The jungle environment, seasons and weather are ported from
`../turtle-jungle-blooms/` (Bin's Jungle Blooms, 2026-12-24: same jungle, same four seasons). **§E below (LOTUS POND)
overrides everything after it.** §D (toy room), §C, §0, §0b are inherited older specs: keep every rule there and in §1–§8 that
§E does not change (layout, drag physics, snap, near miss, wrong, hints, Talk time, hooks, prompt protection, page turn, seed,
tests).
Mood index 0..3 = **0 spring, 1 summer, 2 autumn (rainy season), 3 winter (misty)** — mood names
`spring | summer | autumn | winter` everywhere: weather, asset file names, render, tests (morning/noon/sunset/night are gone).
**Internal names that stay on purpose (API — do NOT rename):** `w.lines` (= one POND ROW of floating lotus leaves),
`line.tractor` (= the mossy rock + reeds at the right end of the row where the little stream comes in), `line.lid` (= reed sway
0..1, may stay 0), `line.jolt` (= rock/reed kick spring), `line.wagons` (= water segments under the leaves), `piece.hay`
(= a ripple / splash 0..1), events `hayPuff` (= ripple rings + droplets when a leaf is lifted off), `peg` (= back on its leaf),
`pieceLand` (= a leaf has drifted to its spot and settled), `trainOut` (= leftover leaves sank), `parked`, `wave`
(= the first young leaf rises out of the water, "bloop"); `flowers` (= the LOTUS BANK: flowers that pop up on the pond edge),
`seed` (= a glowing firefly), `bloom` / `bloomWave` / `bloomOpen` (= the GIANT LOTUS + gold star), `fish` (= a KOI that peeks out
of the water and blows bubbles), `bubbles`, `ooh` (= Tibu's happy "ooh-ooh-aah!"), `chick` (= the walking surprise = a little
TREE FROG hopping along the bank), thing kind **`eggs`** (= MANGOES — the counting pieces; spoken "mangoes" / "quả xoài"),
particle `hay` (= water droplet / ripple puff), drawing functions `drawTrain`, `drawHayFront`, `drawEaselLegs`, `drawFlower`,
`drawBloom`, `drawSeed`, `drawFish`. `characters/nightcap.svg` → REPLACED by `characters/scarf.svg` (winter only, see E.1).

## E. Tibu's Lotus Pond Puzzle (OVERRIDES §D and older)
### E.1 Theme, helper, moods
- **A Vietnamese-flavoured jungle lotus pond** seen from the side. Back: the jungle of Bin's Jungle Blooms (hazy hills, tall
  trees, far waterfall, palms, banana plants, lianas). Front: a calm **lotus pond** fills the bottom band of the screen where
  the pond rows are; the puzzle board stands on the near bank / in the shallows on two bamboo poles. Layers (bottom-anchored,
  horizontally tileable at 0/1200): far `env/far_<m>.svg` (0 0 1200 720), mid `env/mid_<m>.svg` (0 0 1200 300),
  ground `env/ground_<m>.svg` (0 0 1200 260) = a mossy bank strip at the top fading into **pond water** (soft jade-teal
  `#9FCFC4` → deeper `#7DB8B0`, light ripples lines, a few far lotus leaves and closed buds in muted sage — NEVER saturated
  answer colours). Render also draws a soft animated water shimmer band under every pond row.
- Moods (from `../turtle-jungle-blooms/game/js/weather.js`, same skies and particles):
  0 `spring`: blossom petals and butterflies drifting, soft fresh light. 1 `summer`: bright sun, sun glints on the water,
  dragonflies. 2 `autumn` = the rainy season: grey-green, a warm shower slanting 8°, **raindrop rings on the pond**
  (render: little expanding ripple rings on the water band), canopy drips; Tibu's nón lá is his umbrella (no extra asset).
  3 `winter` = misty: pale, cool, a pale sun disc behind the mist, 2–3 fog bands, dew sparkles; Tibu wears a cosy knitted
  scarf (`characters/scarf.svg`). Answers stay clearly readable in every mood (draw board / pieces / leaves above the fog/rain).
- **Tibu** (`tibu`): a small round chibi **little monkey boy** (big head, long curly tail), soft **chestnut-taupe fur
  `#A47E66`** (shade `#88654F`, outline `#5C4030`) — not answer brown/orange — a heart-shaped cream face and tummy
  `#F3DFC6` (shade `#E0C6A6`), big round ears with pink-cream insides `#F2C9B8`, big shiny eyes `#2B2230` with 2 catch-lights,
  rosy cheeks `#F2ABA0`, a little smile. He wears a small woven **nón lá** (Vietnamese conical straw hat, straw `#E8D3A0`,
  shade `#CDB27A`, outline `#9C8150`, faint woven rings, a soft dusty-teal chin ribbon `#9DBFB8`). Facing RIGHT 3/4 toward the
  board. `characters/scarf.svg` (0 0 200 120): a chunky knitted scarf (cream `#F4EBDD` + dusty rose `#D9B3B0` stripes, fringed
  end) with its anchor (neck band centre) at (100, 50); the anchor on Tibu (frame space 0..300) goes into
  `docs/art/tibu_hand.json` as `scarf: {x, y, w, rot}` (same for every frame). (Render reads `scarf`, falls back to `nightcap`.)
- **Tree frog** (walking surprise, internal `chick`): a tiny round tree frog, soft mint-sage `#A9CDA2` (shade `#88B083`,
  outline `#5C7F58`), cream belly, big friendly eyes on top, orange-cream toe pads `#F3D2A8`. `chick.svg` = sitting/ready to
  hop, `chick_flap.svg` = mid-hop with legs stretched and a happy "^^" face (viewBox 0 0 160 140, bottom anchor (80, 136), body
  in the same place). It hops along the bank strip above the pond (hop arcs ≈ 0.5 s, small pauses), stays ≈ 7 s; tap →
  `chickTap`, it puffs its throat and does a big somersault hop "Ribbit!". (No frog among the answer animals.)
- **Koi** (bubbles surprise, internal `fish`): `PuzzleArt.drawFish(ctx, size, a)` draws a cute round koi head (cream-white
  `#F7F1E8` with soft coral patches `#EBB39C`, outline `#B98270`, big eyes, little whiskers, round "o" mouth) peeking up out of
  the water with a ripple ring (a = 0..1 peek); it blows bubbles.

### E.2 Content — `content.js` + `puzzle_art.js` + `i18n.js` must agree on these ids
- Pieces stay **chunky painted wooden puzzle pieces** (thickness edge, small wood knob — §D.2) — and every piece STANDS on its
  own floating **lotus leaf** (`drawHayFront`).
- `LP.OBJECTS` (colours, `kind 'obj'`) — the things Tibu brought to the pond: `lantern` (NEW, replaces `car`: a round Vietnamese
  paper lantern: body = answer colour with cream ribs, wooden top cap and a little tassel), `ball`, `drum`, `boat`, `kite`,
  `top`, `bucket`, `umbrella` (keep §D art). Answer colour = the body; details neutral cream/grey/wood.
- Counting age ≤ 4: **kind `eggs` = MANGOES**: `n` (1–5) separate ripe mangoes (warm golden `#F2C35B`, shade `#D9A23E`,
  blush `#EFA06A`, outline `#9C6B2A`, a little brown stem and ONE green-sage leaf `#9CC08E`), layout 1 · 2 · 3 triangle ·
  4 (2+2) · 5 (2·1·2), one size for every n, gaps ≥ 6 px at size 112 so the shadow shows n separate mangoes. Ages ≥ 5 keep
  dots/numerals.
- `LP.ANIMALS` (`kind 'animal'`): `parrot` (replaces `bird`), `tiger` (a tiger cub, replaces `cat`), `elephant` (a baby
  elephant, replaces `rabbit`), `duck`, `owl`, `butterfly`, `bee`, `turtle` — cute stickers with the white sticker border.
  No monkey (Tibu), no frog (surprise), no fish (koi). (Look at `../turtle-jungle-blooms/game/js/bloom_art.js` for a tiger cub
  and parrot, and other games in `..` for an elephant, as reference; redraw in this style.)
- `LP.SCENES` (pictures in the frame): colors → `riverbank` (a jungle river bank with stepping stones and ferns), shapes →
  `temple` (a little mossy jungle temple with arches and steps), count → `mangotree` (a big mango tree with a swing), animals →
  `waterfall` (a waterfall pool with rocks and palms), size → `treehouse` (a treehouse with a rope ladder), letters / lower /
  add / sub / oddeven → `vinewall` (a leafy vine wall with hanging flowers — no letters), initial → `waterfall`. Every picture a
  calm soft gouache painting (cream base `#FBF5E8`, soft pastel washes) so answer colours pop.

### E.3 World (`world.js`) — the LOTUS POND ROWS + FLOATING LEAVES (replaces the toy chest; same standing physics)
- Each board row = one **pond row**: a band of water across the bottom; `line.tractor` box at the RIGHT end (same reserved width)
  = a mossy rock with reeds where a little stream trickles in. Pieces stand upright on **floating lotus leaves** (leaf ≈ 1.15 ×
  item wide, a flat ellipse on the water, its top at the piece base; the piece keeps its inverted spring-pendulum θ wobble).
- **Buoyancy:** every leaf has a vertical bob `piece.fy` (px, + down) with a damped spring (ω ≈ 5.5, ζ ≈ 0.22) plus a gentle
  idle swell (amp ≈ 2.5 px, period 2.6–3.4 s, per-leaf phase) and a tiny idle drift sway in x (± 3 px); the piece rides on it
  (its drawn base y includes fy). A landing piece kicks the leaf down (`fy` velocity + by its incoming vy), a lifted piece kicks
  it up (−); each kick emits ripple rings (`hayPuff {x, y}` / `hay` burst).
- **Enter (NOT a current / wave — Mit's Treasure Map already floated pieces in; this must look different):** board slide-in +
  painting reveal as before; then at each resting spot a young **rolled-up lotus leaf rises out of the water** (a furled
  cone pops up with a springy overshoot, water sheeting off) and **unfurls flat** on the surface (unroll 0..1 over ≈ 0.35 s,
  `piece.leaf` 0..1 for render: 0 = furled cone, 1 = flat leaf) — then the **piece jumps up out of the water** beside it in a
  short ballistic arc (apex ≈ 0.7–0.9 × item, flight 0.42–0.55 s, ½–1 turn of spin ending upright, water droplets trailing)
  and lands standing on the leaf: landing squash (sx 1.16 / sy 0.84 → spring), the leaf dips (`fy` kick) and rocks, ripple
  rings, a θ kick by its vx → it wobbles 2–3 times and settles. Spots go one by one 0.2 s apart (farthest first). Events:
  `wave {row}` when the first leaf rises ("bloop"), `pieceLand {id, x, y}` per landing ("plap" + ripple), `parked {row, x, y}`
  when all stand; `ask` follows `parked` exactly as before (keep the timing contract). ≤ 1.7 s per row.
- **Pickup:** the piece is lifted off its leaf (`hayPuff`, leaf bobs up then rocks); the leaf stays at its spot (empty leaf
  bobbing) while the piece is held. Held piece = spring + pendulum (unchanged).
- Wrong piece / let go off the board / tap: unchanged — it flies home in an arc and lands back ON ITS LEAF (`peg`, leaf dips
  with a splash, wobble). A placed piece leaves its leaf: the empty leaf furls up and sinks with a few bubbles (≈ 0.6 s).
- **Round end:** after the picture comes alive and the page turns, every leftover leaf **furls up and sinks** with its
  distractor piece hopping off into the water first (small arc + splash) — bubbles rise; event `trainOut {}` when the last
  is gone. Next round: new leaves rise.
- `flowers[i]` = the **LOTUS BANK** along the pond edge (same x spread, 16 max): kinds 0..2 = a pink-blush lotus flower
  (soft desaturated `#EBC3C8`), a white water lily with a butter centre, a reed + cattail clump with a tiny resting dragonfly;
  `grow` 0..1 = pops up out of the water with a springy overshoot. They sway gently.
- `seed` = a glowing **firefly** flying from the board to the bank (`plant` when it lands → the new flower appears).
- `bloom` = the **GIANT LOTUS** rising out of the pond in the free space (rise 0..1 over 0.8 s), swelling in three wobbly
  pulses; at `open ≥ 0.6` its petals open and a **gold star** rises from its centre on a spring (`bloomOpen` → sparkle +
  confetti). The bank flowers sway in a wave first (`bloomWave`).
- **Chick** = tree frog (E.1), **Bubbles** = koi (`w.fish` head position on the pond right of centre, away from leaves' spots).
- CONFIG: replace the `// ---- toy chest + stand-up pieces` block by `// ---- lotus pond rows + floating leaves`.

### E.4 Weather (`weather.js`) — ported from `../turtle-jungle-blooms/game/js/weather.js`
Same API as §D.4 (`setWeather(i, {instant})`, `ambient`, particles ≤ 120, `burst`, `clouds`, `setParty`), with the Bin season
skies/particles (spring petals+butterflies, summer glints+dragonflies, autumn rain + drips, winter mist bands + dew). Keep the
§D.4 fields render needs present (`lampA`, `beamA`, `moonA`, `starsA` may be 0) and add `rain` (0..1 autumn), `mist` (winter),
`wet`. `burst` kinds: 'stars' | 'sparkle' | 'petals' | 'splash' | 'hay' (hay = water droplets).

### E.5 Assets (paths relative to `game/assets/default/`)
- Artist A: Tibu frames (`tibu_{idle,blink,talk,happy,cheer,think,oops,wave,point,ooh}.svg`, 0 0 300 300, feet anchor (150, 292),
  identical body, ≈ 230 px tall in game; point = hand pointing up-right at the board; wave = hand high; ooh = "ooh-ooh-aah"
  round mouth, tail curled up, little hop; cheer = both hands up, tail swishing; think = head tilt, hand on chin; oops = "hmm?"
  never sad), `tibu_full_wave.svg` (title: waving, holding a wooden puzzle piece shaped like a lotus leaf), `scarf.svg`,
  `chick.svg` + `chick_flap.svg` (tree frog), `icon.svg` (Tibu in his nón lá holding a puzzle piece by a lotus pond with a
  wooden puzzle frame with one lotus-shaped hole; full-bleed, no text). Delete `nightcap.svg`. Anchors
  `docs/art/tibu_hand.json` (+ `scarf`), `tibu_bbox.json` regenerated (same schema). Generator `tools/art_tibu.py`.
- Environment artist: far/mid/ground × 4 seasons (E.1) by adapting `../turtle-jungle-blooms/tools/art_env.js` (ground = bank +
  pond water), sun, moon (kept for safety), clouds, particles (`hay.svg` = water droplet, `petal`, `rain` streak, `sparkle`,
  `mote`, `dot`, `star`, `confetti_a/b`, `splash`, `droplet`, `dust`, plus a `dragonfly.svg` / `butterfly` if weather needs),
  `tools/env_scenes.js` RECIPE; owns the environment part of `render.js` (sky, far/mid/ground, weather particles, rain rings
  on the water, mist bands, the pond shimmer bands) and `weather.js`. Delete toy-room leftovers (`tree_*`, `windmill_wheel`,
  `nightlight`, window panes).
- Artist B (`puzzle_art.js`): E.2 things + mangoes + animals + 6 scenes; `drawBoard` = a chunky carved **teak picture frame**
  (`#C99A68`, dark `#8E6A43`, light `#E8C79A`) with a little moss and tiny vine leaves on the corners, 4 lotus-bud corner pegs,
  the painting inside; `drawEaselLegs` = **two bamboo poles** (sage-khaki `#C9C68E`, nodes darker) planted in the shallows,
  tied to the frame with vine; `drawTrain(ctx, line, season, t)` = the **mossy rock + reeds** at `line.tractor` (reeds sway by
  `line.lid`/time, jolt kick) with a tiny trickle of stream; `drawHayFront(ctx, x, y, w, hay, season, t)` = the **floating
  lotus leaf** under a piece (soft sage `#A9C79A`, veins, a notch, a darker rim; hay 0..1 = ripple rings + droplets; winter: dew
  dots, autumn: wet sheen); `drawFlower` = bank flowers (E.3), `drawBloom` = giant lotus + gold star, `drawSeed` = glowing
  firefly, `drawFish` = koi. Same signatures as now.

### E.6 Voice (`i18n.js`)
Helper "Tibu" (EN "Tibu", VI "Khỉ Tibu" in titles, "Tibu" in lines; he is a BOY — EN he/him; VI "bạn Tibu" / "Tibu"). Title
"Tibu's Lotus Pond Puzzle" / "Khỉ Tibu Ghép Tranh Hồ Sen" (logo lines "Tibu's" / "Lotus Pond Puzzle", VI "Khỉ Tibu" /
"Ghép Tranh Hồ Sen"). Happy call `ooh[]` = "Ooh-ooh-aah! Yay!" / "U-u-a-a! Vui quá!". Piece = "piece" / "mảnh ghép". Leaf =
"lotus leaf" / "lá sen". Things (VI with classifiers): lantern "chiếc đèn lồng", ball "quả bóng", drum "cái trống", boat
"chiếc thuyền", kite "con diều", top "con quay", bucket "cái xô", umbrella "cái ô"; mangoes "quả xoài" ("One, two, three
mangoes!" / "Một, hai, ba quả xoài!"); animals EN parrot, tiger cub, baby elephant, duck, owl, butterfly, bee, turtle / VI
"con vẹt, con hổ con, con voi con, con vịt, con cú, con bướm, con ong, con rùa" (sounds: parrot "squawk", tiger "rawr",
elephant "pawoo", duck "quack", owl "hoo-hoo", bee "buzz"). Keys: `weather.0..3` ("Spring! Flowers are blooming on the
pond.", "Summer — the sun is shining on the water!", "Rainy season — plip, plop on the pond!", "Winter — misty and cool. Tibu
has his scarf on."), `surprise.chick` ("A little tree frog! Hop, hop!"), `chick.tap` ("Ribbit! What a big jump!"),
`surprise.bubbles` ("A koi fish is blowing bubbles!"), `bubble.pop`, `enter[]` ("Here come the lotus leaves!"), `plant[]`
("A firefly lights up a new flower!"), `bloom[]` ("Look — a giant lotus flower is opening!"), `session.done`. First-letter
words must match the new ids. Old-words scan (i18n test + functional): toy box, toy room, chest, teddy, nightcap, wind-up,
hippo, music box, button(s), rug, parade / hộp đồ chơi, phòng đồ chơi, rương, gấu, mũ ngủ, hà mã, hộp nhạc, cúc áo, thảm.

### E.7 Audio (lead): pickup = soft water "plip" + leaf rustle, drag swish, snap wooden "clack" + chime, count chimes ("plop" per
mango), back-on-leaf splash "plap", leaves drifting in = soft water lap + "plop" landing, wrong "boing", page turn "fwip",
firefly "twinkle-whee" + flower pop + water chime, monkey "ooh-ooh-aah" synth, frog "ribbit", koi "bloop" + bubble pops, giant
lotus finale (gong-ish soft chime + harp); ambience per season: spring birds, summer cicadas + birds, autumn rain on water,
winter soft wind + far drips; music per season (đàn bầu / bamboo-flute-ish pentatonic melody, ducked under speech).

### E.8 New world → render → art contract (all three agents implement exactly this)
- `w.leaves[]` (world, mechanics): one per resting spot of the current round, `{ id, row, x, y, w, unfurl, sink, rock, hay,
  pieceId|null }` — `x, y` = the leaf centre ON the water surface INCLUDING the buoyancy bob `fy` (logical px), `w` = leaf width
  (≈ 1.15 × item), `unfurl` 0..1 (0 = furled cone rising, 1 = flat), `sink` 0..1 (1 = gone under), `rock` (rad, small tilt
  from the bob), `hay` 0..1 ripple. Also `_px/_py` for interpolation like pieces. Removed from the array when sunk.
- The standing piece's base y = its leaf's `y` (world puts it there; render draws pieces as before).
- `LP.PuzzleArt.drawLeaf(ctx, x, y, w, unfurl, sink, rock, season, t)` (artist B) draws the leaf (flat ellipse on the water with
  a notch, veins, rim; a furled cone for unfurl ≈ 0; sinking = drawn lower and fading with water over it) — render (env artist)
  draws all leaves AFTER the water band and BEFORE the pieces. `drawHayFront(ctx, x, y, w, hay, season, t)` stays and now
  draws only the ripple rings + droplets in front of the leaf edge (may be a no-op when hay = 0).
- Render draws `characters/scarf.svg` on Tibu in winter using `tibu_hand.json.scarf` (fallback `nightcap`), and nothing for
  the old room (no window panes, no room tint, no lamp, no night-light, no pinwheel).

## D. (inherited) Lulu's Toy Box Puzzle (OVERRIDES §C and older)
### D.1 Theme, helper, moods
- **A cosy children's toy room** seen from the side, the day passing in the big window. Layers (bottom-anchored, horizontally
  tileable at 0/1200):
  - far (`env/far_<m>.svg`, 0 0 1200 720) = the room's **back wall**: soft wallpaper (warm cream `#F6EBDC` with tiny faded
    polka dots / little stars in a slightly darker tint), a white skirting board at the bottom, ONE big **window** per tile
    (cream wooden frame `#FFF8EE`, outline `#C9B79C`, 4 panes, gingham curtains in muted sage `#BFD3B6` / cream tied at the
    sides, a sill with a little potted cactus) — the **window panes are TRANSPARENT** (the sky gradient, sun, clouds and night
    stars that render paints behind show through ONLY there), a framed child's crayon drawing, a round wall clock (hands at
    ≈ 8:00 / 12:00 / 17:30 / 20:30 per mood), a string of paper bunting in muted pastels, maybe a cloud-shaped wall shelf. The
    WALL IS OPAQUE everywhere except the panes; its top 40 px are plain wall colour `RECIPE.wall[m]` so render can extend the wall
    upward on tall portraits (render fills everything above the far layer with that colour).
  - mid (`env/mid_<m>.svg`, 0 0 1200 300) = furniture standing on the floor against the wall: a low **toy shelf** with toy
    boxes and stacked wooden blocks, a **dollhouse**, a **rocking horse**, a small bed corner with a quilt, a stack of picture
    books, a basket of plush toys — all in MUTED, desaturated pastels (dusty rose `#E3C2C0`, sage `#C6D6BC`, powder blue
    `#C9D8E6`, butter `#F1E1B0`, warm wood `#D9B48A`) — never saturated answer colours.
  - ground (`env/ground_<m>.svg`, 0 0 1200 260) = honey **wooden floorboards** `#E2BE8C` (shade `#C9A070`, plank lines `#B98F60`)
    with a big soft **round play rug** band (cream `#F4EADB` with a faded scalloped pastel border) where the pieces stand.
  - tree (`env/tree_<m>.svg`, 0 0 260 420, base anchor (130, 416)) = a big **potted plant** (fiddle-leaf / monstera in a cream
    pot) — leaves sway gently by `ambient.wind` (an open-window breeze, small). Night: darker, calm.
  - `env/windmill_wheel.svg` (0 0 200 200, centre anchor) = a muted pastel **paper pinwheel** in a pencil cup on the toy shelf
    (position in the env RECIPE `WINDMILL`), spun by render at `0.6 + 3 × |wind|` rad/s.
  - `env/sun.svg`, `cloud_a.svg`, `cloud_b.svg` (behind the window). `env/cloud_rain.svg` and `env/rainbow.svg` are DELETED.
    New: `env/moon.svg` (0 0 200 200, a friendly crescent moon, soft cream, closed sleepy eyes optional) and
    `env/nightlight.svg` (0 0 160 200, base anchor (80, 196): a little **star projector night-light** on the shelf, soft lilac-
    cream; render draws its glow and slowly turning star dots on the wall at night).
- Moods (sky = what the window shows; `room` = the room light overlay render puts over the whole scene):
  0 `morning`: sky `#9FD3F0 → #FCE9D2` (pale gold low), low sun at the left of the window, soft morning light beams falling in
     diagonally (render), dust motes floating in the beams.
  1 `noon`: sky `#79C3EE → #DDF1FB`, high bright sun, white puffy clouds, the curtains move a little in a breeze (wind ≈ 0.25
     gusts), sparkles.
  2 `sunset`: sky `#F6B98A → #F9DDB6` top `#B7A3D6` (lilac top → peach → warm gold), a big low orange-pink sun, the room gets a
     warm amber tint, the table lamp switches on, warm floating motes.
  3 `night`: sky `#26305E → #4B4E86` deep blue with twinkling stars and the moon in the window; the room is dim blue-lilac
     (tint `rgba(40,44,96,0.35)`), the **star night-light** projects slowly turning soft star dots on the wall, warm lamp pool;
     Tibu wears her **nightcap** (render draws `characters/nightcap.svg` on her head). Answer pieces and the board stay
     clearly readable: render draws the board / pieces ABOVE the night tint (or lights them with the lamp) — never dim answers.
  Backgrounds calmer and lighter than the answer colours; never saturated answer colours in the scenery.
- **Tibu** (`tibu`): a small, round, chubby **little teddy bear** (girl, a plush toy who is alive), chibi (big head), plush
  fur warm **caramel-beige `#D2A577`** (shade `#B78A5E`, outline `#7A5636`) — NOT answer orange/yellow — a cream muzzle and
  tummy patch `#F5E6CC` (shade `#E5CFAE`), round ears with cream insides, tiny **visible stitch lines** (a seam down the
  tummy patch, little cross-stitches on one ear — a cute plush detail), a dark brown stitched nose `#5A3B28`, big shiny eyes
  `#2B2230` with 2 catch-lights, rosy cheeks `#F2ABA0`, short arms and legs with cream paw pads. She wears a **soft lilac-grey
  neck ribbon bow** `#B9AFCF` (outline `#857BA0`) — not answer purple/pink. Facing RIGHT 3/4 toward the board, eyes on the
  child. `characters/nightcap.svg` (0 0 200 180): a floppy striped nightcap (cream `#F7EFE0` + dusty blue `#AFC3DB` stripes,
  a cream pom-pom), with an anchor so render can place it on her head: the cap's band centre at (100, 150); the anchor on Tibu
  (frame space 0..300) is written into `docs/art/tibu_hand.json` as `nightcap: {x, y, w, rot}` (same for every frame).
- **Wind-up mouse** (walking surprise, internal `chick`): a cute little toy mouse, soft dove-grey `#B9B3C6` (shade `#9A93AA`,
  outline `#6E6680`), pink-cream ears and nose `#F2C7C7`, a curly string tail, two dot eyes, a shiny **brass wind-up key**
  `#D8B56A` (outline `#9C7B38`) on its back, tiny wheels instead of feet. `chick.svg` = scurrying (key upright), `chick_flap.svg`
  = **spinning happily** (eyes ^^, little speed lines around, key turned 90°, body in the same place) (viewBox 0 0 160 140,
  bottom anchor (80, 136)). It zooms along the floor in front of the shelf (≈ 110 px/s, with tiny stops "tick-tick-tick"), stays
  ≈ 7 s; tap → `chickTap`, it spins round twice in place (1.2 s), "Squeak!". (No mouse among the answer animals.)
- **Toy hippo bubble machine** (bubbles surprise, internal `fish`): `PuzzleArt.drawFish(ctx, size, a)` draws a cute round toy
  hippo head (soft periwinkle `#AEB8D8`, shade `#8E99BE`, cream snout `#F4F1EA`, smiling, two nostrils, little ears) peeking up
  from behind a toy drum-shaped base (a = 0..1 peek); it puffs bubbles (render may tint them pastel rainbow).

### D.2 Content — `content.js` + `puzzle_art.js` + `i18n.js` must agree on these ids
- Pieces are **chunky wooden puzzle pieces**: the painted thing is the silhouette, with a visible wooden **thickness edge**
  (≈ 0.05 × size, a darker tone of the piece colour, offset down-right) and a small natural-wood **knob** `#E8CFA0` (outline
  `#A47E4E`, r ≈ 0.07 × size) near the piece centre (the knob is drawn on the piece, NOT part of the silhouette for shadows).
  The shadow (empty slot) = the cut-out HOLE in the wooden tray: the exact silhouette filled with a darker wood `rgba(90,58,30,0.34)`
  + inner rim `rgba(70,44,22,0.5)` 4 px + a faint light dashed outline (as §3) — readable on every picture.
- `LP.OBJECTS` (colours topic, `kind 'obj'`) = toys: `car` (a toy car: body = answer colour, cream windows, dark grey wheels),
  `ball` (a play ball: answer colour with ONE cream band/stripe and a shine — clearly a ball, not the circle shape tile: add the
  curved stripe), `drum` (a toy drum: the side = answer colour, cream top skin, two drumsticks crossed on top, cream zig-zag
  cord), `boat` (a toy sailboat: hull = answer colour, cream sail, wood mast), `kite` (keep), `top` (a spinning top: the
  body = answer colour, wooden handle and tip), `bucket` (keep: a sand pail), `umbrella` (keep: a doll's umbrella). Every
  silhouette clearly different; answer colour = the body; details neutral cream/grey/wood.
- Counting age ≤ 4: **kind `eggs` = BUTTONS**: `n` (1–5) separate big round **coat buttons** (warm cream `#F3E3C3` / shade
  `#D8BE90` / light `#FFF7E6`, outline `#9E7B4C`, a raised rim and **4 sewing holes** with a tiny cross-stitch thread in dusty
  blue `#8FA6C9`), arranged 1 · 2 side by side · 3 triangle · 4 (2+2) · 5 (2·1·2), ONE size for every n (the n=5 scale),
  gaps ≥ 6 px at size 112 so the SHADOW shows n separate buttons. Ages ≥ 5 keep dots/numerals.
- `LP.ANIMALS` (`kind 'animal'`): `bird`, `duck`, `rabbit`, `owl`, `cat`, `butterfly`, `bee`, `turtle` (keep the existing art —
  they now read as painted wooden toy animals: keep the white sticker border). No bear (Tibu), no mouse (surprise), no hippo.
- `LP.SCENES` (pictures in the tray): colors → `playroom` (a toy shelf corner with a little rug and a window), shapes →
  `blockcastle` (a castle built from wooden blocks with arches and little flags), count → `teaparty` (a teddy tea-party table
  with a teapot, cups and a cake), animals → `playmat` (a toy park playmat: a pond, felt trees, a fence, a little path), size →
  `dollhouse` (a dollhouse with rooms), letters/lower/add/sub/oddeven → `abcwall` (alphabet blocks on a shelf with bunting —
  NO real letters painted that could be confused with answers: use simple symbols/patterns on the blocks), initial → `playmat`.
  Every picture is a **calm, soft gouache-like painting printed on the tray bottom** (cream base `#FBF5E8`, soft pastel washes,
  slightly desaturated) so answer colours pop.

### D.3 World (`world.js`) — the TOY CHEST + STAND-UP PIECES (replaces the balloon convoy; same standing physics)
- Each tray row = one **rug row** with a **toy chest** at the RIGHT end (`line.tractor` box: keep the same reserved width
  ≈ 0.95 × item; the chest is ≈ 0.95 × item wide and ≈ 0.75 × item tall standing on the rug, its lid may open upward up to
  ≈ 0.8 × item but never into the board drop zone). The chest does NOT drive: `line.ox` stays 0 (keep the field).
  `line.lid` 0..1 (+ `_plid` for interpolation) = lid opening angle (render: 0 closed, 1 = ≈ 110° open), `line.jolt` = a
  springy chest squash (spring, like `bob`).
- Pieces **stand on the rug** like chunky stand-up wooden puzzle pieces, exactly the inverted spring-pendulum of §0.3 (base
  on the rug, sink ≈ 0.10 × size: a small wooden stand foot hides the bottom; `piece.hay` = a little rug-fuzz puff).
- **Enter:** board slide-in + paper reveal as before; then the **chest lid springs open** (lid 0 → 1 with a springy overshoot,
  ω ≈ 14, ζ ≈ 0.35; event `wave {row}` at the start = jack-in-the-box "boing" + music-box "ting"), and the pieces **pop out of
  the chest one by one** (0.18 s apart, farthest spot first): each is launched from the chest mouth (top centre of the chest)
  in a **ballistic arc** (apex ≈ 0.9–1.3 × item above the chest, flight time 0.45–0.65 s by distance) spinning (rot 1–1.5 turns
  total, ending upright), lands on its spot with a **landing squash** (sx 1.18 / sy 0.82 → spring), a bounce of ≈ 12 px, a
  rug-fuzz puff and a θ kick (±0.2 by its incoming vx) → it wobbles 2–3 times and settles. Event `pieceLand {id, x, y}` per piece
  (wooden "tok"); the chest jolts (`jolt`) at each launch. When the last piece lands: event `parked {row, x, y}` and the lid
  closes softly (lid → 0 over 0.4 s). `ask` follows `parked` exactly as before (keep the timing contract: the first ask never
  comes before every piece is standing). The chest mouth must never be under a resting spot (pieces never land in the chest).
- **Pickup**: the piece is lifted off the rug (`hayPuff`), `line.jolt` none. The held piece hangs from the finger (spring +
  pendulum, unchanged).
- Wrong piece / let go off the board / tap: unchanged — it flies home in an arc and lands standing (`peg` event, wobble).
- **Round end:** after the picture comes alive and turns like a page, the chest **lid opens, any leftover distractor hops back
  INTO the chest** (arc into the mouth, event `poof`→ keep `poof` for the pop if simpler: distractors may just pop with sparkle
  as now), the lid closes with a "thunk" and the chest does a little happy hop (`trainOut {}` at the close). Next round: the lid
  opens again and new pieces pop out.
- `flowers[i]` = the **TOY PARADE** standing on the floor strip just above the rug row (same x spread, 16 max): `kind` 0..2 =
  a little **stacked block tower** (3 wooden blocks in muted pastels), a **wooden pull-along duck** on wheels (soft butter
  `#F1DFA0` — not answer yellow), a **spinning top** (soft sage/lilac stripes) that keeps spinning slowly; `grow` 0..1 = the toy
  pops up out of a sparkle with a springy overshoot (squash-and-stretch). They wiggle gently. `color` may be ignored.
- `seed` = a glowing **gold star token** flying from the board to the parade (`plant` when it lands → the new toy appears).
- `bloom` = the giant **wooden music box** (warm wood `#C99A68`, cream panels with painted pastel stars) rising from behind the
  shelf in the free space (rise 0..1 over 0.8 s), swelling in three wobbly pulses; at `open ≥ 0.6` its lid opens and a **gold
  star rosette** pops up on a spring (`bloomOpen` → sparkle + confetti). The toys in the parade hop in a wave first (`bloomWave`).
- **Chick** = the wind-up mouse (D.1): speed ≈ 110 px/s, moves in little bursts (go 0.6 s / pause 0.25 s), stays ≈ 7 s;
  tap → `chickTap` + `flap` (spin) 1.2 s. **Bubbles** = the toy hippo bubble machine on the right (`w.fish` head position).
- CONFIG: replace the `// ---- balloon tug + cloud puffs` block by `// ---- toy chest + stand-up pieces`.

### D.4 Weather (`weather.js`) — moods `morning | noon | sunset | night` (index 0..3)
`ambient`: `skyTop, skyMid?, skyBottom, tint (room overlay rgba), light 0..1, sunX, sunY, sunA, moonA 0..1 (night),
starsA 0..1 (window stars + projector), lampA 0..1 (the table lamp / night-light glow: sunset 0.6, night 1), beamA 0..1
(morning light beams), wind −1..1 (window breeze: morning 0.1, noon gusts ±0.35, sunset 0.1, night 0), mood, env, envFrom`
(crossfade 2.5 s as before). `rain` and `rainbow` fields stay present but always 0 (render must not break). Particles (indoor,
≤ 120): morning **`mote`** dust motes drifting slowly up in the sun beams; noon `sparkle` + a few `mote`; sunset warm `mote`
(tinted amber by render) ; night `star` twinkles (slow, small, few) + glowing `dot`s near the night-light. `hay` = rug fuzz.
`burst(x, y, {kind: 'stars'|'sparkle'|'petals'|'splash'|'hay', n})`: `petals` = tiny confetti stars for the parade/finale,
`splash` stays (harmless), `hay` = soft fuzz puff. `clouds[]` drift slowly (only visible through the window). `setParty(on)`.
Trees bend by `wind × 0.05 rad` (gentle).

### D.5 Assets (paths relative to `game/assets/default/`)
- Artist A: Tibu frames (`tibu_{idle,blink,talk,happy,cheer,think,oops,wave,point,ooh}.svg`, 0 0 300 300, feet anchor
  (150, 292), identical body, ≈ 230 px tall in game; point = paw pointing up-right at the board; wave = paw high; ooh = eyes ^^,
  mouth round "hooray", little hop; cheer = both paws up, bow bouncing; think = head tilt, paw on chin; oops = "hmm?" never sad),
  `tibu_full_wave.svg` (title: waving one paw, holding a chunky wooden puzzle piece — a cream star piece with a wooden knob — in
  the other), `nightcap.svg`, `chick.svg` + `chick_flap.svg` (wind-up mouse), `icon.svg` (Tibu holding a wooden puzzle piece in
  front of a wooden puzzle tray with one star-shaped hole, an open toy chest, the toy-room window, full-bleed, no text). Remove
  `leaf_umbrella.svg`. Anchors `docs/art/tibu_hand.json` (+ `nightcap`), `tibu_bbox.json` regenerated (same schema as before).
- Environment artist: far/mid/ground/tree × 4 moods (D.1), sun, moon, clouds, nightlight, pinwheel, particles (incl. `hay.svg`
  = rug fuzz, `star.svg`, `mote.svg`, `sparkle.svg`, `dot.svg`, `confetti_a/b`, `petal.svg` (= a tiny confetti star), `dust`,
  `splash`, `droplet`), `tools/art_env.js`, `tools/env_scenes.js` (RECIPE incl. `wall[m]`, the window pane rect(s) per tile in
  far-layer units, the pinwheel position, the night-light position, the lamp position, sky colours) copied into `render.js`.
  Delete `rain.svg`, `leaf_a.svg`, `leaf_b.svg`, `fluff.svg`, `cloud_rain.svg`, `rainbow.svg` if nothing needs them (tell the lead).
- Artist B (`puzzle_art.js`): D.2 things + buttons + animals + 6 scenes; `drawBoard` = the **wooden puzzle tray**: a chunky
  rounded maple frame (`#E2C08F`, dark `#A9804F`, light `#F3DDB5`) with a soft bevel and 4 little round wooden corner pegs, the
  painting inside; `drawEaselLegs` = a little **wooden easel stand** (two splayed legs + a cross bar) behind the board down to
  the floor; `drawTrain(ctx, line, season, t)` = the **toy chest** at `line.tractor` (warm painted wood: dusty blue `#A9BFD6`
  body with cream `#F7EFE0` trim, a painted star, brass corners `#D8B56A`, a lid hinged at the back that opens by `line.lid`,
  squash by `line.jolt`, a dark inside when open with a soft glow) + a soft **rug band shadow** under the row; `drawHayFront(ctx,
  x, y, w, hay, season, t)` = a little **wooden stand foot** (a small block slotted under the piece) + rug fuzz puff (hay 0..1);
  `drawFlower` = parade toys (D.3), `drawBloom` = music box + gold star rosette, `drawSeed` = glowing gold star token,
  `drawFish` = toy hippo bubble machine. Same signatures as now.

### D.6 Voice (`i18n.js`)
Helper "Tibu" (EN "Tibu", VI "Gấu Tibu" in titles, "Tibu" in lines; she is a girl — VI may say "bạn Tibu"). Title "Tibu's Toy
Box Puzzle" / "Gấu Tibu Ghép Tranh Đồ Chơi" (logo lines "Tibu's" / "Toy Box Puzzle", VI "Gấu Tibu" / "Ghép Tranh Đồ Chơi").
Happy call `ooh[]` = "Hooray! Yay-yay!" / "Hoan hô! Vui quá!". Piece = "piece" / "mảnh ghép". Things (VI with classifiers):
car "chiếc ô tô", ball "quả bóng", drum "cái trống", boat "chiếc thuyền", kite "con diều", top "con quay", bucket "cái xô",
umbrella "cái ô"; buttons "cúc áo" ("One, two, three buttons!" / "Một, hai, ba cái cúc áo!"); animals EN bird, duck, rabbit,
owl, cat, butterfly, bee, turtle / VI "con chim, con vịt, con thỏ, con cú, con mèo, con bướm, con ong, con rùa". Keys:
`weather.0..3` ("Good morning, toy room!", "It's lunchtime — the sun is high!", "Sunset — the sky is turning pink!", "Good
night, stars! Tibu has her nightcap on."), `surprise.chick` ("A wind-up mouse! Tick-tick-tick, zoom!"), `chick.tap` ("Squeak!
The little mouse spins around!"), `surprise.bubbles` ("The toy hippo is blowing bubbles!"), `bubble.pop`, `enter[]` ("Boing!
The toy box pops open!"), `plant[]` ("A new toy joins the parade!"), `bloom[]` ("Look — the big music box! Ting-a-ling!"),
`session.done`. Remove every cloud-land / panda / bamboo / balloon-tug / lamb / whale / raindrop / rain / rainbow word from what
is spoken or shown (the i18n test's old-words scan: update it to cloud, bamboo, panda, whale, lamb, raindrop, balloon,
mây, tre, gấu trúc, cá voi, cừu, giọt mưa, khinh khí cầu).

### D.7 Audio (lead): pickup = wooden "tok" lift + rug swish, drag swish, snap wooden "clack" + chime, count chimes ("pop" per
button), back-on-rug "tok", chest lid "creak" + jack "boing" + music-box "ting" on open, pieces popping out "pop-pop" + wooden
landing "tok", lid "thunk", wrong "boing", page turn "fwip", star token "whee" + toy pop + parade jingle, teddy "hooray" synth,
mouse wind-up "tick-tick" + "squeak", hippo "pfoo" + bubble pops, music-box finale; ambience: morning birds outside, noon soft
breeze + far birds, sunset crickets start, night crickets + soft clock tick; music per mood (music box / celesta lullaby-ish,
ducked under speech; night = slower lullaby).

## C. (inherited) Cloud Puzzle (OVERRIDES)
### C.1 Theme, helper, moods
- **Rainbow Cloud Land, high in a soft pastel sky.** far = big soft cumulus cloud mountains in cream/lilac/peach tints, a few
  small **floating islands** (grassy tops, little round trees, roots/rock undersides in muted taupe) and a far **cloud castle**
  (cream-white towers with soft lilac-grey roofs `#B8AFCB`, round windows, a tiny pinwheel on the tallest tower =
  `env/windmill_wheel.svg`, spun by render at `0.6 + 3 × |wind|` rad/s), maybe two tiny far hot-air balloons in muted pastels;
  mid = a long soft cloud bank with little floating islets, cloud steps, a pastel arched bridge (desaturated, never answer
  colours), a few puffy trees; ground = a **cloud meadow**: fluffy cream cloud floor `#FBF7F0` (shade `#E9E1EE`, soft lilac
  `#D9D0E6` underside shading) with soft pale-mint grass tufts `#CFE8C4` growing on the cloud and a calm **sky lane** along the
  bottom (a slightly darker scalloped cloud band `#EEE8F3` with faint dotted wind lines) where the cloud puffs float; (rain/
  rainbow) small rain puddles on the cloud with rings. Sky colours as §0b (sunny / breezy / rain / rainbow). breezy: clouds race,
  trees and grass tufts bend, cloud fluff wisps blow sideways, the castle pinwheel spins fast; rain: grey-lilac rain clouds,
  rain streaks + splash rings, the castle's round windows glow warm; rainbow: a big soft rainbow arc behind the castle.
  Backgrounds calmer and lighter than the answer colours; the cloud white must not swallow white details of pieces (the board
  paper and pieces have outlines).
- **Tibu** (`tibu`): a small, round, chubby **baby panda** (girl), chibi proportions (big head), white fur `#FBF9F4` (shade
  `#E7E2DA`, outline `#4A4652`), soft charcoal black parts `#3B3946` (shade `#2C2A35`) — round ears, eye patches (tear-drop,
  tilted, with big shiny eyes `#22202A` inside with 2 catch-lights), arms and legs, a tiny black nose, rosy cheeks `#F6B3B0`,
  a small happy mouth. She wears a little **aviator cap** in soft tan `#D9B48A` (outline `#9C7650`) with round cream goggles
  `#F3E9D6` pushed up on it — she is a cloud explorer. Never an answer colour. Facing RIGHT 3/4 toward the board, eyes on the
  child. Rain: render holds `characters/leaf_umbrella.svg` (redrawn as a big **bamboo-leaf umbrella**: 3–4 long sage bamboo
  leaves `#9CC98A`/`#7DAE6C` fanned from a short bamboo stem, stem bottom anchor (120, 196), viewBox 0 0 240 200).
- **Cloud lamb** (walking surprise, internal `chick`): a fluffy round little lamb whose wool is a **cloud** (cream-white
  `#FFFDF8`, scalloped, shade `#E8E2EC`, outline `#A89DB4`), soft dove-grey face and legs `#9C93A8`, little ears, two dot eyes,
  pink cheeks. `chick.svg` = hopping, `chick_flap.svg` = **shaking its wool happily** (eyes ^^, a few sparkle dots / tiny
  droplets flying off, body in the same place) (viewBox 0 0 160 140, bottom anchor (80, 136)). It hops along the cloud lane
  (≈ 70 px/s); tap → `chickTap` + shake 1.2 s, "Baa!". (No sheep among the answer animals.)
- **Baby sky whale** (bubbles surprise, internal `fish`): `PuzzleArt.drawFish(ctx, size, a)` draws a cute round baby whale
  head (soft periwinkle-grey `#AEB8D8`, shade `#8E99BE`, cream belly `#F4F1EA`, smile, rosy cheek) peeking out of a round
  cloud pool (a soft scalloped cloud ring); a = 0..1 peek; it blows a little spout and the bubbles (render may tint them
  pastel rainbow).

### C.2 Content — `content.js` + `puzzle_art.js` + `i18n.js` must agree on these ids
- `LP.OBJECTS` (colours topic, `kind 'obj'`): `kite` (keep), `umbrella` (open umbrella with a J handle — canopy = answer
  colour, handle neutral), `boot` (rain boot — keep), `bucket` (keep), `can` (watering can — keep), `pinwheel` (a toy pinwheel
  on a stick: the 4 vanes are the answer colour, stick neutral wood, a cream centre pin), `lantern` (keep — frame answer colour,
  glass cream), `birdhouse` (keep). Every silhouette clearly different. No balloon (the tug is a balloon).
- Counting age ≤ 4: **kind `eggs` = RAINDROPS**: `n` (1–5) separate plump **raindrops** (teardrop, point up, soft sky blue
  `#A9D8F2` / shade `#74B6DE` / light `#E3F4FC`, outline `#4C8FBC`, a white highlight + a tiny happy face optional: two dot
  eyes and a smile — cute), arranged 1 · 2 side by side · 3 triangle · 4 (2+2) · 5 (2·1·2), ONE size for every n (the n=5
  scale), gaps ≥ 6 px at size 112 so the SHADOW shows n separate drops. Ages ≥ 5 keep dots/numerals.
- `LP.ANIMALS` (`kind 'animal'`): `bird` (a bluebird/robin), `duck` (keep), `rabbit` (keep), `owl`, `cat`, `butterfly`,
  `bee`, `turtle` (natural friendly colours, white sticker border 6 px, distinct silhouettes; no sheep (the cloud lamb), no
  whale (the surprise), no panda).
- `LP.SCENES` (pictures on the board): colors → `castle` (a cloud castle with steps and little flags), shapes → `village` (a
  row of little cloud cottages with round and square windows and doors), count → `raingarden` (a little rain cloud over a
  flower bed with a watering can), animals → `meadow` (a floating island meadow with a pond, trees and a fence), size → `hill`
  (a floating island hill with a swing tree), letters/lower/add/sub/oddeven → `bridge` (a pastel rainbow bridge with bunting),
  initial → `meadow`. Every picture is a **calm watercolour on cream paper** (`#FBF5E8`), soft pastel washes.

### C.3 World (`world.js`) — the BALLOON TUG + CLOUD PUFFS (replaces the hay wagon train; same physics, new meaning)
- Each tray row = one convoy: a small friendly **hot-air balloon tug** at the RIGHT end (`line.tractor` box: keep the same
  reserved width ≈ 0.95 × item; the balloon envelope may rise above the box up to ≈ 0.9 × item but never over the board drop
  zone; its wicker basket sits at the puff level), towing by a short rope a chain of **fluffy cloud puffs** (`line.wagons`, one
  puff per ≤ 3 pieces, joined by little cloud wisps). The pieces **stand in the cloud fluff** exactly like they stood in the hay
  (same inverted spring-pendulum, sink ≈ 0.18 × size). `y` = puff top, `groundY` = puff bottom (the puffs FLOAT above the sky
  lane: no wheels, no bumps → replace the bump kicks with a slow floaty **bob**: bob += 3 px · sin(1.6 t + row) at rest, and
  the drive-in still kicks the bob). `wheelA` = drift phase (distance / 40), used by render to wobble the puff scallops.
- Enter / park / pickup / back-in / drive-away: unchanged physics and events (`wave`, `parked`, `pieceLand`, `hayPuff`, `peg`,
  `trainOut`). The convoy drifts in from the LEFT (behind Tibu's feet) and brakes with the same damped spring (it is a balloon:
  the overshoot reads as a soft float back).
- `flowers[i]` = the **bamboo patch** on the cloud strip just above the sky lane (same x spread, 16 max): `kind` 0..2 = tall
  green bamboo cluster (`#9CC98A`, nodes `#7DAE6C`), a bamboo stalk with a tiny pale pink blossom, a short fat young bamboo
  shoot (cream-green `#D7E7B0` with sheaths). `grow` 0..1 = a little sprout pops up → segments grow one by one with a springy
  overshoot → two leaves unfold. They sway with `ambient.wind`.
- `bloom` = the **giant bamboo shoot** rising from behind the cloud bank in the free space (rise 0..1 over 0.8 s), swelling in
  three wobbly pulses; at `open ≥ 0.6` a **gold star ribbon** (a rosette with a gold star) pops onto it (`bloomOpen`).
  Tibu cheers (she loves bamboo!).

### C.4 Weather — particle `hay` = **cloud fluff** wisps (small soft white puffs that tumble with the wind; breezy) ;
`burst(..., {kind: 'hay'})` = a fluffy cloud poof on pickup / landing. Trees `env/tree_<mood>.svg` = round puffy cloud-land
trees (soft mint/sage crowns, pale blossom dots) on tiny cloud bases. Everything else as §0.4.

### C.5 Assets (paths relative to `game/assets/default/`) — same file names as §0.5, redrawn for Cloud Land.
- Artist A: Tibu frames (`tibu_{idle,blink,talk,happy,cheer,think,oops,wave,point,ooh}.svg`, 0 0 300 300, feet anchor
  (150, 292), identical body, ≈ 230 px tall in game; point = paw pointing up-right at the board; wave = paw high; ooh = eyes ^^,
  mouth round "wheee", little hop; cheer = both paws up, cap bouncing; think = head tilt, paw on chin; oops = "hmm?" never sad),
  `tibu_full_wave.svg` (title: waving one paw, holding a cream puzzle piece painted with a little green bamboo leaf in the
  other), `leaf_umbrella.svg` (bamboo-leaf umbrella), `chick.svg` + `chick_flap.svg` (cloud lamb), `icon.svg` (Tibu with a
  puzzle piece in front of a picture board with one shadow, a tiny hot-air balloon and cloud puffs, pastel sky, full-bleed, no
  text). Anchors `docs/art/tibu_hand.json`, `tibu_bbox.json` regenerated (same schema as before).
- Environment artist: far/mid/ground/tree × 4 moods, sun, clouds, rainbow, particles (incl. `hay.svg` = cloud fluff),
  `env/windmill_wheel.svg` = a 4-vane pastel pinwheel (muted, not answer colours), `tools/art_env.js`, `tools/env_scenes.js`
  (RECIPE incl. the pinwheel position on the castle) copied into `render.js`.
- Artist B (`puzzle_art.js`): C.2 things + raindrops + animals + 6 scenes; `drawBoard` = cream watercolour paper inside a
  **fluffy cloud frame** (a scalloped white cloud border `#FFFFFF` with lilac shade `#DCD3E8` and a soft outline `#B7AECB` so it
  reads on the pale sky) ; `drawEaselLegs` = a soft **cloud pillar** (two stacked cloud puffs) under the board down to the
  meadow; `drawTrain(ctx, line, season, t)` = the balloon tug (envelope in soft cream + muted peach `#F4C7A6` and cream
  stripes, never answer orange/red; wicker basket `#C9A273`, ropes, a tiny burner flame puff on enter, two kind eyes and a smile
  on the envelope) + the rope + the cloud puffs (scalloped, white with lilac shade, scallops wobble with `wheelA` and `bob`);
  `drawHayFront(ctx, x, y, w, hay, season, t)` = cloud fluff tufts in FRONT of a standing piece's bottom (hay 0..1 = puff);
  `drawFlower` = bamboo (C.3), `drawBloom` = giant bamboo shoot + gold star ribbon, `drawSeed` = glowing green bamboo seed,
  `drawFish` = baby sky whale. Same signatures as now.

### C.6 Voice (`i18n.js`)
Helper "Tibu" (EN "Tibu", VI "Gấu Trúc Tibu" in titles, "Tibu" in lines; she is a girl). Title "Tibu's Cloud Puzzle" /
"Gấu Trúc Tibu Ghép Tranh Mây" (logo lines "Tibu's" / "Cloud Puzzle", VI "Gấu Trúc Tibu" / "Ghép Tranh Mây"). Happy call
`ooh[]` = "Wheee! Yippee!" / "Hihi, vui quá!". Piece = "piece" / "mảnh ghép". Things (VI with classifiers): kite "con diều",
umbrella "cái ô", boot "chiếc ủng", bucket "cái xô", can "bình tưới", pinwheel "chong chóng", lantern "chiếc đèn lồng",
birdhouse "nhà chim"; raindrops "giọt mưa" ("One, two, three raindrops!" / "Một, hai, ba giọt mưa!"); animals EN bird,
duck, rabbit, owl, cat, butterfly, bee, turtle / VI "con chim, con vịt, con thỏ, con cú, con mèo, con bướm, con ong, con
rùa". Sounds/traits for Talk time if used: bird "tweet", duck "quack", cat "meow", owl "hoo-hoo", bee "buzz". Keys:
`weather.0..3` ("A sunny day in Cloud Land!", "A breezy day — the clouds are racing!", "Pitter-patter, rain from the clouds!",
"Look, a rainbow over Cloud Land!"), `surprise.chick` ("A little cloud lamb! Hop, hop, hop!"), `chick.tap` ("Baa! The cloud
lamb shakes its fluffy wool!"), `surprise.bubbles` ("A baby sky whale is blowing bubbles!"), `bubble.pop`, `enter[]`
("Whoosh! The little balloon brings the cloud puffs!"), `plant[]` ("A new bamboo shoot is growing!"), `bloom[]` ("Look — a
giant bamboo shoot! Yum-yum!"), `session.done`. Remove every farm / giraffe / hay / wagon / tractor / pumpkin / chick-as-bird /
piglet / egg / barn / windmill / rooster word from what is spoken or shown.

### C.7 Audio (lead): pickup = soft cloud "poof" + rope creak, drag swish, snap click + chime, count chimes ("plip" per
raindrop), back-in-cloud "puff", balloon burner "fwoosh" + a little bell "ding-ding" on enter/exit, wrong "boing", page turn
"fwip", seed "whee" + plant "pop" + bamboo grow "tok-tok", panda "wheee" synth, lamb "baa" (synth bleat), whale "pfoo" spout +
bubble pops, finale fanfare; ambience: birds + soft wind chimes (sunny/rainbow), wind (breezy), rain (rain); music per mood
(airy music-box / marimba, ducked under speech).

## 0. (inherited) Nana's Hay Wagon Puzzle — superseded by §C
### 0.1 Theme, helper, moods
- **A sunny little farm.** far = soft rolling green-gold hills with a patchwork of fields, a far **red-brown barn**
  (muted `#B5645A`, never answer red) with a white X door, a silo, a windmill (wind pump) whose wheel turns with the wind,
  round trees; mid = a long wooden rail fence (`#D9B98C`), hay bales, a little hen house, a water trough, sunflowers in muted
  pastels; ground = soft meadow grass `#A9CF86` (shade `#8DB86C`) with a dirt farm track `#D8C29A` along the bottom where the
  wagons roll, and (rain/rainbow) puddles. Moods and sky colours exactly as §0b (sunny / breezy / rain / rainbow); breezy: the
  windmill spins fast, trees bend, hay wisps and dandelion fluff fly; rain: grey-lilac clouds, puddles with rings, the barn's
  window glows; rainbow: a big soft arc over the barn. Backgrounds stay calmer and lighter than the answer colours.
- **Tibu** (`tibu`): a small, round, chubby **giraffe calf**, chibi proportions (big head, short-ish neck — she must fit the
  300×300 frame and stand ≈ 230 px tall in game), coat pale buff `#F3DDB0` (shade `#E2C48E`, outline `#8A5E3A`) with soft
  rounded **caramel patches** `#C98B57` (shade `#AE7445`), a pale cream muzzle `#FBEEDB`, two little **ossicones** with dark
  brown round tips `#6E4A30`, small floppy ears with pink-cream inside `#F6D2C4`, big round eyes `#2F2A3A` with catch-lights and
  long lashes, rosy cheeks `#F4B0A3`, a short tufted tail, little dark hooves, a short soft mane. She wears a tiny **straw sun
  hat** `#EBD49B` (outline `#B39A5C`) tilted between the ossicones with a sage ribbon `#9CC59A`. Never an answer colour (her coat
  is buff/caramel, NOT yellow `#FFD23F` or orange `#FF9A2E`). Facing RIGHT 3/4 toward the board, eyes on the child. In the rain
  render holds `characters/leaf_umbrella.svg` (a big sage leaf) over her head (she holds its stem in her mouth — keep the old
  sprite, artist A may redraw it).
- **Chick** (walking surprise, replaces the snail): a fluffy round **chick**, soft lemon cream `#FFF1B0` (shade `#F2DC86`,
  outline `#B8984A` — pastel, clearly softer than answer yellow), tiny orange-peach beak and feet `#F2A86B`, two dot eyes, a little
  tuft on the head. `chick.svg` = standing/walking, `chick_flap.svg` = **both little wings up, flapping, a happy "peep"** (viewBox
  0 0 160 140, bottom anchor (80, 136), body in the same place in both frames). It **hops** along the farm track (≈ 70 px/s with a
  hop arc per step), pecks at the ground at its pauses, stays ≈ 7 s; tap → flaps for 1.2 s.
- **Piglet in the mud puddle** (bubbles surprise, replaces the frog): `PuzzleArt.drawFish(ctx, size, a)` draws a cute piglet head
  (soft pig pink `#F4C4BE`, shade `#E3A39C`, snout `#EFA9A4` — not answer pink `#FF8FC0`) peeking out of a round brown mud
  puddle `#9C7A5A`; a = 0..1 peek; the "bubbles" it blows are brown-tinted mud bubbles (render may tint).

### 0.2 Content (things) — `content.js` + `puzzle_art.js` + `i18n.js` must agree on these ids
- `LP.OBJECTS` (colours topic, `kind 'obj'`): `bucket` (a milk/water pail with a handle), `boot` (a rain boot — keep), `can`
  (watering can — keep), `barrow` (wheelbarrow — keep), `birdhouse` (keep), `kite` (keep), `churn` (a farm milk churn — QA P1: the first
  draft's toy `tractor` looked like the real train tractor and was dropped; the BODY is the answer colour, lid/handles grey-cream), `lantern` (a farm storm lantern
  with a handle — the frame/top is the answer colour, the glass cream). Every silhouette clearly different. Answer colour = the
  body; details neutral cream/grey/brown.
- Counting age ≤ 4: **`kind 'eggs'`**: `n` (1–5) separate **hen eggs** (warm cream `#F6E7CC` / shade `#D9BF97` / light
  `#FFF9EE`, outline `#A98A62`, a soft highlight), egg-shaped (rounder bottom), slightly tilted, arranged 1 · 2 side by side · 3
  triangle · 4 (2+2) · 5 (2·1·2), ONE egg size for every n (the n=5 scale), gaps ≥ 6 px at size 112 so the SHADOW shows n separate
  eggs. nameKind `eggs`. Eggs are not an answer (count only). Ages ≥ 5 keep the existing dots/numeral pieces.
- `LP.ANIMALS` (`kind 'animal'`): `cow`, `pig`, `sheep`, `hen`, `horse`, `goat`, `duck`, `rabbit` (natural friendly colours,
  white sticker border 6 px, distinct silhouettes; front/3-4 view heads+bodies; `duck` and `rabbit` keep the current art; the
  pig is clearly different from the piglet surprise in pose — whole body standing). No chick / piglet-in-mud (surprises).
- `LP.SCENES` (picture-board pictures): colors → `yard` (farmyard: a well, a path, flower tubs), shapes → `barn` (a barn wall
  with windows and big doors), count → `henhouse` (a hen house with straw nests), animals → `meadow` (a green pasture with a
  pond and a fence), size → `field` (a vegetable field with a friendly scarecrow), letters/lower/add/sub/oddeven → `fence`
  (a fence with bunting — keep), initial → `meadow`. Every picture is a **calm watercolour on cream paper** (`#FBF5E8`).

### 0.3 World changes (`world.js`) — the HAY WAGON TRAIN (replaces the washing line)
- **Tray = a little farm train on the farm track:** each tray row is **one hay wagon train** = a small friendly **tractor** at
  the RIGHT end pulling **flat-bed wagons full of hay** (one wagon per ≤ 3 pieces, coupled with short bars). `w.lines[]` keeps its
  name (render/tests rely on it) but becomes a train: `{ row, x0, x1 (wagon bed ends, current, incl. drive offset), y (bed top),
  groundY (track/wheel bottom), ox (drive offset, 0 = parked), vx, bob (suspension y offset, spring), vbob, wheelA (wheel angle =
  distance / wheelR), wagons: [{x0, x1}], tractor: {x, y, w, h, dir}, a (fade) }`. Room for the tractor (≈ 0.95 × item wide)
  is reserved at the right end of every row inside the safe area; the spots (piece resting centres) still obey every §2 rule
  (≥ 1.3 × item apart, ≥ 44 px below the board drop zone, nothing under Tibu).
- **Resting pieces STAND in the hay** like a cookie stuck upright in straw: base point `base = {x, y}` on the bed (y = bed top +
  sink, sink ≈ 0.18 × size so the lower part is in the hay), the piece is a damped **inverted spring-pendulum** about the base:
  θ'' = −k·θ − c·θ' + (wind lean) − kA·a_train/L + kicks (k ≈ 90 /s², c ≈ 5 /s — it wobbles 2–3 times and settles), centre =
  base + L·(sin θ, −cos θ), `rot = θ` (L = size/2 − sink). Clamp |θ| ≤ 0.3. Include it in `x, y, rot` so hit tests and render
  agree; hit radius stays 0.6 × size + 14 around the CURRENT centre. `piece.peg` is REMOVED; add `piece.base {x, y}` and
  `piece.hay` 0..1 (straw tufts puff when the piece leaves/lands; render draws hay tufts in FRONT of the piece's bottom).
- **Enter:** board slide-in + paper reveal as before; then the **train drives in from the LEFT** (from behind Tibu's feet, x
  offset −(W + train length) → 0): accelerates, cruises, brakes with a damped spring stop (ω ≈ 7, ζ ≈ 0.55, a small overshoot
  and roll-back); wheels turn with the distance (`wheelA`), the suspension `bob` bounces with bumps (a small random bump every
  ~60 px of travel), the braking leans every standing piece forward (θ kick from −a) so they wobble and settle. Event `wave {}`
  at the start (= tractor "putt-putt" + horn "toot-toot"), `pieceLand {id, x, y}` → rename **`parked {row, x, y}`** once per train
  when it stops (pieces are all standing; keep `pieceLand` per piece too, emitted at the stop, for the old sound hooks).
- **Pickup** (`pickup`): the piece is pulled out of the hay (hay puff `hay` 1 → 0, event `hayPuff {x, y}`), the wagon springs UP
  a little (bob kick −6 px). The held piece hangs from the finger like before (spring + pendulum).
- Wrong piece / let go off the board / tap: it flies home in an arc and **lands back in the hay standing up**: wagon dips (bob
  +8), θ kick 0.22, hay puff, event **`peg {id, x, y}`** (name kept — = "back in the hay"; emit every time). A tap (no drag) =
  a wobble kick (θ 0.25) + `tapPiece`; no hop.
- **Round end:** after the picture comes alive and turns like a page (as before), **the train drives away to the right** (tractor
  "toot-toot", event `trainOut {}`) while the seed flies; the next round's train drives in from the left.
- **turn / seed / pumpkins:** keep page turn + `w.seed` + `plant {i, x, y}` + `w.flowers[i]` (= the **pumpkin patch** along the
  strip just above the farm track, x spread as before, 16 max); `flowers[i].kind` 0..2 = round orange pumpkin (soft `#F2A65A`),
  little cream-white pumpkin `#F4EAD2`, striped green-gold gourd `#C9C46A`; `grow` 0..1 = a curly vine sprout → a big leaf → the
  pumpkin swells with squash-and-stretch (overshoot). They wobble gently with `ambient.wind`.
- **sessionDone:** pumpkins wobble-hop in a wave left → right (`bloomWave`), then `w.bloom` = **the giant prize pumpkin** rising
  from behind the fence in the free space (`y` rise 0..1 over 0.8 s), swelling in three wobbly pulses, and at `open` ≥ 0.6 a
  **blue prize rosette ribbon** pops onto it (event `bloomOpen {x, y}` → sparkle + confetti).
- **Chick** surprise = the snail mechanics with hop steps (speed ≈ 70 px/s, `step` phase = hop arc), stays ≈ 7 s; tap →
  `chickTap` + `flap` for 1.2 s. **Bubbles** surprise = the piglet in a mud puddle on the right (`w.fish` = its head position).
- Remove the rope / posts / pegs / drip config; add a `// ---- hay wagon train` CONFIG block. Drop `drip` (no rain drips off
  pieces; rain may splash on the wagons — weather only). Keep all other events the lead uses: `pickup`, `pieceLand`, `parked`,
  `wave`, `peg`, `hayPuff`, `trainOut`, `placed`, `stepDone`, `wrong`, `nearMiss`, `home`, `tapPiece`, `soft`, `pokeTibu`, `hint`,
  `idle`, `roundDone`, `ooh`, `poof`, `boardIn`, `boardOut`, `plant`, `bloomWave`, `bloomOpen`, `chick`, `chickTap`, `bubbles`,
  `bubblePop`, `level`, `round`, `talk…`, `levelDone`, `sessionDone`.

### 0.4 Weather (`weather.js`) — moods `sunny | breezy | rain | rainbow`
As §0b (ambient `wind`, `rain`, `rainbow`, `env`, `envFrom`; particles). Breezy adds **`hay`** wisps (golden straw bits that
tumble with the wind) instead of `leaf_b`; `burst(x, y, {kind: 'stars'|'sparkle'|'petals'|'splash'|'hay', n})` — `hay` = straw
puff for pickup / landing in the wagon; `petals` stays for planting/finale (render may tint them leaf-green/orange). Trees: farm
round trees `env/tree_<mood>.svg` (an apple tree with tiny pale fruit). Windmill: `env/windmill_<mood>.svg`? NO — the env artist
draws the windmill TOWER into `far_<m>.svg` and a separate wheel sprite `env/windmill_wheel.svg` (0 0 200 200, centre anchor)
that render spins at `0.6 + 3 × |wind|` rad/s at the position given in the env RECIPE.

### 0.5 Assets (paths relative to `game/assets/default/`)
- Character artist A: `characters/tibu_{idle,blink,talk,happy,cheer,think,oops,wave,point,ooh}.svg` (0 0 300 300, feet anchor
  (150, 292), identical body in every frame; point = a front hoof / head nod pointing up-right toward the board (she may
  point with her head+neck stretched up-right — a giraffe gag); wave = a front hoof waving high; ooh = happy hum, eyes ^^,
  mouth round, neck stretched up a little; cheer = both front hooves up / a little hop pose, hat bouncing; think = head tilt;
  oops = "hmm?" never sad), `characters/tibu_full_wave.svg` (title: waving one hoof, holding a puzzle piece (neutral cream with a
  painted red barn... NO answer red: a painted pumpkin) in the other), `characters/leaf_umbrella.svg` (redraw or keep, anchor
  as before), `chick.svg`, `chick_flap.svg`, `icon.svg` (Tibu with a puzzle piece in front of a picture board with one
  shadow, the hay wagon + tractor, farm, full-bleed, no text). Generator: `tools/art_tibu.py` (rewrite it), sheet
  `tools/tibu_sheet.js`; anchors (`docs/art/tibu_hand.json`, `tibu_bbox.json`) regenerated.
- Environment artist: same files as §0b (far/mid/ground/tree × 4 moods, sun, clouds, rainbow, particles) redrawn as the FARM +
  `env/windmill_wheel.svg` + particle `hay.svg`; `tools/art_env.js`, `tools/env_scenes.js` (the RECIPE, incl. windmill wheel pos).
- Character artist B (`puzzle_art.js`): the 0.2 things + eggs + farm animals + 5 farm scenes; **`drawBoard`** = cream
  watercolour paper inside a wooden **farm sign frame** (rustic planks `#B98A5E`, two little nails); `drawEaselLegs` → draws
  **two sturdy wooden posts** below the board down to the ground behind the track (keep the function name); **`drawTrain(ctx,
  line, season, t)`** draws one whole train from `w.lines[i]` (wagons: wooden flat beds `#C79A64` / outline `#8A6440` with low
  side rails, golden hay piled on top `#EBCB7A` / shade `#D2AE58`, 4 spoked wheels (rotating by `wheelA`), coupling bars; the
  tractor: a cute round little tractor in **soft sage green `#8FBF8A`** (NOT answer green) with a cream cab roof, a big back
  wheel and small front wheel, a little exhaust pipe that puffs, headlight eyes and a smile — friendly), drawn BEHIND the
  pieces, and **`drawHayFront(ctx, x, y, w, hay, season, t)`** (straw tufts in front of a standing piece's bottom; `hay` 0..1 =
  puff amount); `drawFlower(ctx, size, kind, color, grow, t)` → the pumpkins (0.3); `drawBloom(ctx, size, open, t)` → the giant
  prize pumpkin + blue rosette; `drawSeed` → a glowing pumpkin seed; `drawFish` → the piglet. `drawRope/drawPost/drawPeg` are
  REMOVED (no callers).

### 0.6 Voice (`i18n.js`)
Helper "Tibu" (EN "Tibu", VI "Hươu Tibu" in titles, "Tibu" in lines; she is a girl: VI lines may use "Tibu"/"bạn ấy", never
"anh"). A cheerful little farm giraffe: her happy call `ooh[]` = "Hum-hum-hooray!" / "Ư-ừm, vui quá!" (giraffes hum).
Piece = "piece" / "mảnh ghép". Things (VI with classifiers): bucket "cái xô", boot "chiếc ủng", can "bình tưới", barrow "xe
cút kít", birdhouse "nhà chim", kite "con diều", churn "bình sữa", lantern "chiếc đèn bão"; eggs "quả trứng"; animals EN
cow, pig, sheep, hen, horse, goat, duck, rabbit / VI "con bò, con heo, con cừu, con gà mái, con ngựa, con dê, con vịt, con
thỏ". Keys: `weather.0..3` ("A sunny day on the farm!", "A breezy day — the windmill spins!", "Pitter-patter, rain on the
farm!", "Look, a rainbow over the barn!"), `surprise.chick` ("A little chick! Hop, hop, hop!"), `chick.tap` ("Peep peep! The chick
flaps its little wings!"), `surprise.bubbles` ("A little piglet is blowing mud bubbles!"), `bubble.pop`, `enter[]` ("Toot-toot!
The hay wagon is here!"), `plant[]` ("A new pumpkin for the patch!"), `bloom[]` ("Look — the biggest pumpkin! It won a
prize!"), `session.done`, logo lines "Tibu's" / "Hay Wagon Puzzle", VI "Hươu Tibu" / "Ghép Tranh Nông Trại". Count words:
"One, two, three eggs!" / "Một, hai, ba quả trứng!". Remove all monkey / garden-washing-line / snail / frog / banana words.

### 0.7 Audio (lead): pickup = straw "fwoosh" + wagon creak, drag swish, snap click-clack + chime, count chimes ("boop" per egg),
back-in-hay "fluff", tractor putt-putt + "toot-toot" horn on enter/exit, wheel rumble, wrong "boing", page turn "fwip", seed
"whee" + plant "pop" + pumpkin swell "bloop", giraffe hum (synth), chick "peep peep", piglet oink + mud bubble pops, prize
fanfare; ambience: farm birds + a far rooster (sunny/rainbow), wind (breezy), rain (rain); music per mood (banjo-ish pluck /
marimba farm tune, ducked under speech).

## 0b. Toto's old §0 (Rainy Garden — inherited, superseded by §0 where they differ)
### 0.1 Theme, helper, moods
- **A cosy back garden on a rainy-ish day.** far = soft rolling hills, a little cottage with a red-brown roof (muted
  `#B97A62`, not answer red) and a lit window, a glass greenhouse, far round trees; mid = a low wooden picket fence (cream
  `#EFE3CC`), a garden shed, hedges, a bench, a compost box, tall hollyhocks in muted pastels; ground = soft lawn `#A9CF86`
  (shade `#8DB86C`) with a stepping-stone path and (rain/rainbow) puddles. The **flower bed** strip along the bottom where finished
  pictures plant flowers is drawn by render (see 0.3), not baked into the ground layer.
- Moods (index → name → sky top/bottom):
  0 `sunny` `#86CDF0 → #E2F4FB`, bright sun, a few puffy clouds, butterflies/motes;
  1 `breezy` `#9CCFEA → #E8F4F6`, clouds move fast, the garden trees bend in gusts, leaves and dandelion fluff fly sideways;
  2 `rain` `#8FA3B8 → #CBD6DE`, grey-lilac rain clouds, rain streaks + splash rings, puddles with rings, soft dark tint, the
  cottage window glows warm;
  3 `rainbow` `#86C9EE → #FBE9D6`, the sun is back, a big soft rainbow arc, sparkles, a few last drops, puddles shine.
  Backgrounds stay calmer and lighter than the answer colours; never saturated answer colours in the scenery.
- **Tibu** (`tibu`): a small round chubby monkey, fur warm brown `#9A6B4B` (shade `#7E5539`, outline `#5A3A26`), a big heart-
  shaped peach face / muzzle `#F2D2B3` (shade `#E0B794`), big round ears with peach inside, big round eyes `#2F2A3A` with catch-
  lights, rosy cheeks `#F4B0A3`, a curly tail, a little **cream rain hat (bucket hat) `#F4ECD8`** (outline `#B9A27A`) with a tiny
  brown leaf on it. Never an answer colour (no yellow raincoat!). In the rain mood render draws `tibu_umbrella` frames? NO — keep
  it simple: artist A draws a separate sprite `characters/leaf_umbrella.svg` (0 0 240 200, a big soft sage `#9CC59A`/`#7AA678`
  taro leaf held by its stem, stem bottom anchor (120, 196)) that render holds over Tibu's head in the rain mood.
- **Chick** (walking surprise, replaces the crab): a cute chick with a soft lilac-cream spiral shell (`#D9CBE6` / shade
  `#B9A6CC` / outline `#7E6A94` — pastel, not answer purple), a cream-beige body `#EADBC2` (outline `#A88E6A`), two eye stalks,
  smile. `chick.svg` = out and creeping, `chick_flap.svg` = **tucked into its shell** with only the eyes peeking out (viewBox 0 0
  160 140, bottom anchor (80, 136), the shell is in the same place in both frames). It creeps slowly (it's a chick!): walk speed
  ≈ 35 px/s with a body stretch-squash per step.

### 0.2 Content (things) — `content.js` + `puzzle_art.js` + `i18n.js` must agree on these ids
- `LP.OBJECTS` (colours topic, `kind 'obj'`): `can` (a watering can with a spout and rose), `boot` (a rain boot / wellie),
  `umbrella` (open umbrella with a J handle), `pot` (a flower pot with a flower sticking out — the POT is the answer colour, the
  flower stays neutral cream), `barrow` (a wheelbarrow), `spade` (a small garden spade, handle neutral wood), `birdhouse`, `kite`.
  Every silhouette clearly different. Answer colour = the body; details neutral cream/grey/brown.
- Counting age ≤ 4: **`kind 'eggs'`**: `n` (1–5) separate eggs (yellow `#FFE07A` / dark `#C9A126` / light `#FFF2B8`,
  brown tips `#6B4A2B`), arranged 1 · 2 side by side · 3 fan · 4 (2+2) · 5 (2·1·2), ONE egg size for every n (the n=5 scale),
  gaps ≥ 6 px at size 112 so the SHADOW shows n separate eggs. nameKind `eggs`. Eggs are not an answer (count only).
- `LP.ANIMALS` (`kind 'animal'`): `ladybird`, `butterfly`, `bee`, `bird` (a robin), `rabbit`, `hedgehog`, `duck`, `squirrel`
  (natural colours, white sticker border 6 px, distinct silhouettes). No frog/chick (they are surprises).
- `LP.SCENES` (painting pictures): colors → `beds` (flower beds and a path), shapes → `shed` (a shed wall with windows and a
  door), count → `orchard` (a egg plant and fruit trees), animals → `pond` (a garden pond with reeds and lily pads), size →
  `lawn` (lawn with a hammock), letters/lower/add/sub/oddeven → `fence` (a fence with bunting), initial → `pond`.
  Every picture is a **calm watercolour on cream paper** (`#FBF5E8`, soft paint edges, light pastel washes) — calm so answer
  colours pop.

### 0.3 World changes (`world.js`)
- **Tray = a washing line.** Each tray row has a rope between two wooden posts: `w.lines[] = { x0, x1, y, pts: [{x, y}] }`
  (pts = ≥ 24 sampled rope points from post to post, including the sag and the bounce, updated every step). The rope's rest
  sag is a shallow catenary/parabola (≈ 14 px at the middle for a 700 px rope) plus the weight of pegged pieces (≈ 6 px dip at
  each pegged piece) and a damped **bounce** (a standing-wave/spring per line, ω ≈ 14, ζ ≈ 0.12) kicked when a piece is unpegged
  (rope springs UP), pegged back (rope dips) or a piece slides in. The line top y = spot.y − size/2 − pegLen (pegLen ≈ 22).
  Posts: the line extends 0.55 × item beyond the outer spots; posts stand on the ground (`groundY`) — render draws them.
- **Resting pieces HANG** from a peg at `peg = {x, y}` (on the rope, following its current y) as a damped pendulum about the peg:
  θ'' = −(g/L)·sin θ − c·θ' + wind·kW + kicks (L ≈ size/2 + pegLen, g ≈ 1400 px/s², c ≈ 1.6/s). The piece centre = peg +
  L·(sin θ, cos θ), `rot = θ`. Include it in `x, y, rot` so hit tests and render agree; hit radius stays 0.6 × size + 14 around
  the CURRENT centre. Clamp |θ| ≤ 0.35. `piece.peg = {x, y, open 0..1}` (render draws the peg; open 1 = the peg sprang open).
  Wind: `ambient.wind` from Weather (breezy gusts ±0.8 → visible swing ≈ ±0.12 rad; other moods tiny). Rain mood: every ~1.5–3 s
  a hanging piece drips one drop (event `drip {x, y}`; render draws a falling drop, weather may add a splash).
- **Enter:** the painting is set on the easel (keep the old slide-in spring `board.ox` + `board.tilt` and the 0.7 s reveal as
  `board.unroll` 0 → 1 = a cream paper sheet fading/wiping in from top to bottom — no roll), then **the pieces slide in along the
  rope from the right** one by one 0.15 s apart: each starts beyond the right post (x = W + size) on the rope, glides with a
  damped spring (ω ≈ 9, ζ ≈ 0.6) to its spot; the deceleration swings it (θ kick from the acceleration), event `pieceLand {id,
  x, y}` when it stops (peg "clip"), a rope bounce. Event `wave {}` once at the start (= "zip" sound).
- **Pickup** (`pickup`): the peg pops open (`peg.open` 1 → 0 over 0.5 s), the rope springs up (bounce kick), event as before. The
  held piece hangs from the finger like before (spring + pendulum).
- Wrong piece / let go off the board / tap: it flies home in an arc and is **re-pegged**: rope dips, peg snaps shut, the piece
  swings (θ kick 0.25), event `splash {id, x, y}` renamed **`peg {id, x, y}`** (emit it every time a piece is pegged back). A tap
  (no drag) = a little swing kick (θ 0.3) + `tapPiece`; no hop.
- **turn = page turn** (as Pom: `board.turn` 0 → 1 over ≈ 0.9 s; render scales x by cos(turn·π/2) about the left edge), then a
  **seed** flies from the board centre in an arc into the flower bed: `w.seed = {x, y, t, a}` (≈ 0.6 s, apex 110 px), event
  `plant {i, x, y}` when it lands, then `w.flowers[i] = {x, y, grow 0..1 (≈ 1.2 s, spring with overshoot), color (cycle of soft
  pastel-bright flower colours — the flowers may use answer colours, they are not asked), kind 0..2 (tulip, daisy, round
  flower), sway}`. Flower bed: the strip just above `groundY`, x spread evenly between Tibu's right edge + 40 and the right
  edge − 40 (16 slots max; position i fixed per session, recomputed on resize). Flowers sway with `ambient.wind`. Remove the
  scroll fly (`board.scrollX/Y` etc.). `w.pictures` gallery stays.
- **sessionDone:** the flowers re-bloom in a wave left → right 0.25 s apart (event `bloomWave {i, x, y}` each — main counts them
  aloud? NO, just chimes), then `w.bloom = { y (rise 0..1 over 0.8 s), open 0..1, t }` = a **giant sunflower** rising from
  behind the fence in the middle of the free space and opening its petals at 1.6 s (event `bloomOpen {x, y}` → sparkle + confetti).
- **Chick** surprise = the old crab mechanics (walks along `groundY`, pauses, tap → `chickTap`: `flap` = tucked in its shell for
  1.2 s then peeks out), but it creeps SLOWLY (≈ 35 px/s, stays ≈ 9 s, `step` phase for a stretch-squash), dir flips the art.
- **Bubbles** surprise: a frog in a puddle on the right blows bubbles (keep `w.fish = {x, y, a}` as the peeking FROG's head
  position — render draws a frog head with `PuzzleArt.drawFish`, which now draws a frog peeking out of a puddle).
- Remove `piece.drip`/water bob config; add a `// ---- washing line` CONFIG block. Keep all events the lead uses: `pickup`,
  `pieceLand`, `wave`, `peg`, `drip`, `placed`, `stepDone`, `wrong`, `nearMiss`, `home`, `tapPiece`, `soft`, `pokeTibu`, `hint`,
  `idle`, `roundDone`, `ooh`, `poof`, `boardIn`, `boardOut`, `plant`, `bloomWave`, `bloomOpen`, `chick`, `chickTap`, `bubbles`,
  `bubblePop`, `level`, `round`, `talk…`, `levelDone`, `sessionDone`.

### 0.4 Weather (`weather.js`) — moods `sunny | breezy | rain | rainbow`
As before (ambient `wind` −1..1 with gusts, `rain` 0..1, `rainbow` 0..1, `env`, `envFrom`). Particles: sunny `sparkle` + `mote`;
breezy `leaf_a`/`leaf_b` + **`fluff`** (dandelion fluff, replaces `sand`, floats and drifts with the wind); rain `rain` +
`splash` rings at the ground line; rainbow `sparkle` + a few `droplet`. `burst(x, y, {kind: 'stars'|'sparkle'|'petals'|'splash',
n})` (`petals` replaces `eggs`/coins: soft flower petals for planting and the finale). Trees: 2–3 `env/tree_<mood>.svg`
garden trees (0 0 260 420, base anchor (130, 416); a round leafy fruit tree — rain = darker wet leaves, rainbow = sparkly) bend
by `wind × 0.08 rad` + idle sway; positions from the env RECIPE.

### 0.5 Assets (paths relative to `game/assets/default/`)
- Character artist A: `characters/tibu_{idle,blink,talk,happy,cheer,think,oops,wave,point,ooh}.svg` (0 0 300 300, feet/seat
  anchor (150, 292), identical body; facing RIGHT 3/4 towards the board, eyes on the child; point = an arm pointing up-right;
  wave = arm waving high; ooh = happy monkey call, mouth round "ooh", eyes ^^, arms up a little, tail curled up; cheer = both
  arms up, hat bouncing; think = head tilt, finger on chin; oops = "hmm?" never sad), `characters/tibu_full_wave.svg` (title:
  waving, holding a puzzle piece (neutral cream with a painted flower) with the other hand, tail curled), `characters/
  leaf_umbrella.svg`, `chick.svg`, `chick_flap.svg`, `icon.svg` (Tibu holding up a puzzle piece in front of an easel painting
  with one shadow, garden + washing line, full-bleed). Generator: `tools/art_tibu.py` (rewrite it), sheet `tools/tibu_sheet.js`.
- Environment artist: for m ∈ sunny|breezy|rain|rainbow: `env/far_<m>.svg` (0 0 1200 720), `env/mid_<m>.svg` (0 0 1200 300),
  `env/ground_<m>.svg` (0 0 1200 260), `env/tree_<m>.svg` (0 0 260 420); `env/sun.svg`, `env/cloud_a.svg`, `env/cloud_b.svg`,
  `env/cloud_rain.svg` (0 0 300 140), `env/rainbow.svg` (0 0 1200 600); particles (0 0 32 32): `sparkle, mote, leaf_a, leaf_b,
  fluff, rain, splash, droplet, star, confetti_a, confetti_b, dot, dust, petal`. Delete `sand.svg`, `egg.svg` (old coin).
- Character artist B (`puzzle_art.js`): the 0.2 things; `drawBoard` = cream watercolour paper inside a light wooden **easel**
  frame (the frame thickness `layout.frame`; render may draw the easel legs below — add `drawEaselLegs(ctx, board)` drawn behind
  the board, two splayed legs reaching down behind the washing line toward the ground); `drawTray(ctx, tray, season, opt)` =
  nothing but a faint soft grass shadow under the hanging pieces (may be empty); **`drawRope(ctx, pts, season)`** (a twisted
  cream-white rope `#F3EBDD` outline `#B8A88E`, 4 px; rain = darker wet), **`drawPost(ctx, x, yTop, yBottom, season)`** (a round-
  topped wooden post `#B98A5E`), **`drawPeg(ctx, size, open, season)`** (a wooden clothes peg, origin = the clip point on the rope,
  ≈ 0.16 × item tall; open 0..1 opens its jaws), `drawBloom(ctx, size, open 0..1, t)` (origin bottom centre: a giant friendly
  sunflower on a tall stem with two leaves; petals unfold with `open`; a soft glow), `drawFlower(ctx, size, kind 0..2, color,
  grow 0..1, t)` (origin bottom centre: a small bed flower that grows from a sprout; tulip / daisy / round flower), `drawSeed(ctx,
  r, t)` (a glowing seed with a sparkle trail), `drawFish(ctx, size, a)` → now a little friendly **frog head peeking out of a
  puddle** (green `#7DBE6E`, not answer green: softer/greyer; a = 0..1 peek). Remove drawScroll / drawChest leftovers
  (`drawBloom` replaces the chest).

### 0.6 Voice (`i18n.js`)
Helper "Tibu" (EN "Tibu", VI "Khỉ Tibu" in titles, "Tibu" in lines). A cheerful little garden monkey: "Ooh-ooh-aah!" /
"Khẹc khẹc!". Piece = "piece" / "mảnh ghép". Things (VI with classifiers): can "bình tưới", boot "chiếc ủng", umbrella "chiếc
ô", pot "chậu hoa", barrow "xe cút kít", spade "cái xẻng", birdhouse "nhà chim", kite "con diều"; eggs "quả chuối"; animals
"con bọ rùa / con bướm / con ong / con chim / con thỏ / con nhím / con vịt / con sóc" (EN ladybird, butterfly, bee, bird, rabbit,
hedgehog, duck, squirrel). Keys renamed/new: `ooh[]` ("Ooh-ooh-aah!" / "Khẹc khẹc!"), `weather.0..3` ("A sunny garden!", "A
breezy day — whoosh!", "Pitter-patter, rain!", "Look, a rainbow!"), `surprise.chick` ("A little chick! Slowly, slowly…"),
`chick.tap` ("Peekaboo! The chick hid in its shell!"), `surprise.bubbles` ("A little frog is blowing bubbles!"), `bubble.pop`,
`enter[]` ("The pieces are on the washing line!"), `plant[]` ("A new flower for the garden!"), `bloom[]` ("Look at our garden —
it's blooming!"), `session.done`, logo lines "Tibu's" / "Rainy Garden Puzzle", VI "Khỉ Tibu" / "Ghép Tranh Vườn Mưa". Count
words: "One, two, three eggs!" / "Một, hai, ba quả chuối!". Remove all pirate/treasure/map/sea words.

### 0.7 Audio (lead): pickup = peg "pop" + rope twang, drag swish, snap click-clack + chime, count chimes ("boop" per egg),
peg-back "clip", line zip on enter, drip "plink" in rain, wrong "boing", page turn "fwip", seed "whee" + plant "pop" + grow
chime, monkey "ooh-ooh" (synth), chick "shloop", bubble pops, bloom fanfare; ambience: garden birds (sunny/rainbow), wind
(breezy), rain (rain); music per mood (ukulele / marimba garden tune, ducked under speech).

## 1. What changes versus Bun's Dino Dig
> **Note:** §1–§8 are the inherited spec of the older sister games (an elephant in a town). **§0 supersedes them**: the helper
> is Tibu the little monkey, the world is a rainy-day back garden, the tray is a washing line, the board is a painting on an
> easel. Read §1–§8 only for the rules §0 does not change (layout, drag physics, snap, near miss, help, hooks, tests).

| Bun's Dino Dig | Tibu's Puzzle Town |
|---|---|
| tap a sand mound to dig | **drag a puzzle piece from the tray into its shadow** on the picture board (magnet snap + click) |
| Bun the bunny, bottom-left | **Tibu** (`tibu`), a baby elephant with a knitted scarf, bottom-left, watching / cheering / trumpeting |
| dinosaur valley, morning → night | **a little town street** (shops, bus stop, park corner), **spring → summer → autumn → winter** |
| finds hop onto a shelf | the **finished picture comes alive** (each piece animates), then the board turns away like a page |

## 2. Screen and layout
- Short side 720 logical px; landscape `H=720, W=clamp(round(720×aspect),960,1600)`; portrait `W=720, H=clamp(round(720/aspect),960,1600)`.
  Screen space = world space (no camera), y down. `ins` = safe-area insets in logical px. `hudKeep` boxes as in the dig game.
- `World.setViewport(W, H, ins)` computes `layout`:
  ```
  layout = { W, H, ins, portrait, tall /* H/W > 1.6 */, phone /* long/short > 1.9 */,
    groundY,          // pavement line at the bottom: H - ins.bottom - (portrait ? 26 : 14)
    bubble: {x,y,w,h},// as the dig game (landscape top-left beside the HUD, portrait below the HUD)
    hud: {x,y,w,h},
    tibu: { x, y, h, w },      // FEET point and height: landscape x = ins.left + 118, y = groundY − 4, h = 230;
                              // portrait x = ins.left + 104, h = 200. Nothing the child must touch is under Tibu.
    board: { x, y, w, h, r }, // the picture board (top-left corner, size, corner radius 26). Landscape: x0 = ins.left + 250,
                              // x1 = W − ins.right − 30, y = max(ins.top + 152, bubble bottom + 30), bottom = tray.y − 30
                              // (tray needs item + 96 below); w = min(x1 − x0, 1.75 h), centred in [x0, x1].
                              // Portrait: under the bubble (y = bubble bottom + 34), x = ins.left + 24, w = W − 48 − insets,
                              // h = min(0.78 w, space left after the tray).
    frame: 22,                // wooden frame thickness drawn OUTSIDE the board rect (the picture is inside)
    tray: { x, y, w, h, spots: [{x, y}] },   // the piece tray (a wooden ledge / pavement strip) under the board;
                              // landscape: x from ins.left + 250 to W − ins.right − 30, y = H − ins.bottom − item − 96;
                              // portrait: below the board, right of Tibu (x0 = ins.left + 230) — use 2 rows when one row
                              // does not hold 5 spots at 1.3 × item spacing (the 2nd row may extend left above Tibu's head).
                              // spots = resting CENTRES of pieces, ≥ 1.3 × item apart, the piece tops ≥ 44 px below the board
                              // bottom (+ the 30 px drop-zone pad) so a tap can never land in a shadow zone.
    item: 112,                // base piece size (the piece's longest side): ages ≤ 4: 112, 5: 104, 6+: 96; × 1.2 when tall
                              // (H/W > 1.6) or phone, as long as the board still holds the slots at 1.25 × item spacing
    slotScale                 // slot (shadow) size = item × slotScale (1.0; slots and pieces have the same size)
  }
  ```
- **Slot placement** (world, deterministic per round): `n` slot centres inside the board rect (inset by 0.6 × item from the
  edges), spread with farthest-point sampling from a jittered grid, ≥ 1.25 × item apart; the picture background is drawn first.
  Slot positions are stored normalised (`u, v` ∈ 0..1 of the board) so a rotation re-lays them.
- **Drop zone** of a slot = the piece box (size × size) around the slot centre, grown 30 px left/right/down and **90 px up**
  (kids drop high). Board zone = board rect + 30 px.
- **Piece hit test**: circle at the piece centre, r = 0.6 × size + 14; nearest centre wins; pieces in the tray only.

## 3. Art style guide (ALL artists)
- **Original only.** Web search for reference only; never copy a known character/brand (no Dumbo, Babar, Elmer, Peppa's
  George, Ellie from Ice Age, no Sesame Street / Bluey / Paw Patrol look). Own design.
- Flat cartoon, chunky rounded shapes, big friendly eyes with white catch-light, rosy cheeks. Outline ≈ 4 px (at viewBox 256)
  in a darker tone of the fill (never pure black). One-step cel shading + one soft highlight upper-left.
- SVG: no `<text>`, no fonts, no scripts, no external refs, ≤ 1 light `feGaussianBlur`. `width`/`height` = viewBox.
- **Answer palette (exact hex, base/dark/light)**: red `#E84A4A/#A8282E/#F7A0A0`, blue `#3C8DE8/#1F5BA8/#A6CCF5`,
  yellow `#FFD23F/#C99A12/#FFEB9C`, green `#4CC26B/#2A8343/#A8E6B8`, orange `#FF9A2E/#C4650C/#FFCB8E`,
  purple `#8E44AD/#6840A8/#D2BDF3`, pink `#FF8FC0/#C9558A/#FFCCE2` (pink from age 5). `LP.PALETTE` in `content.js`.
  Below age 5 never blue+purple, red+green, yellow+orange, green+orange, red+orange in one round.
- **Shadows (the empty slots)**: the piece's exact silhouette filled `rgba(40,36,60,0.30)` with an inner darker rim
  (`rgba(40,36,60,0.45)`, 4 px) and a soft dashed light outline `rgba(255,255,255,0.55)` (dash 10/8) — clearly "a hole the
  shape of the piece", readable on every board picture.
- **Board**: a warm wooden frame `#C98D52` (dark `#8E5A2C`, light `#E6B47E`) with rounded corners and 4 little screws; the
  picture inside is calm, light and slightly desaturated so answer colours pop (pastel sky, cream buildings, soft grass).
- **Tibu** (DESIGN §0.1): a small round chubby **monkey**, fur warm brown `#9A6B4B` (shade `#7E5539`, outline `#5A3A26`), a
  heart-shaped peach face `#F2D2B3`, big round ears with peach inside, big round eyes `#2F2A3A` with catch-lights, rosy
  cheeks `#F4B0A3`, a curly tail and a **cream rain hat `#F4ECD8`** with a tiny brown leaf. In the rain he holds a big sage
  taro-leaf umbrella (`leaf_umbrella.svg`). Never wears an answer colour.
- **Back garden** (calm, so answer colours pop): far = soft rolling hills, a cottage with a muted red-brown roof `#B97A62` and a
  lit window, a glass greenhouse, round trees; mid = a cream picket fence `#EFE3CC`, a garden shed, hedges, a bench, tall
  pastel hollyhocks; ground = soft lawn `#A9CF86` (shade `#8DB86C`) with stepping stones and (rain / rainbow) puddles.
  Moods (`sunny | breezy | rain | rainbow`, field names `season` / `weather` stay in the code):
  sunny: sky `#86CDF0 → #E2F4FB`, bright sun, puffy clouds, motes; breezy: sky `#9CCFEA → #E8F4F6`, fast clouds, trees bend,
  leaves + dandelion fluff; rain: sky `#8FA3B8 → #CBD6DE`, grey-lilac clouds, rain streaks, puddle rings, the cottage window
  glows; rainbow: sky `#86C9EE → #FBE9D6`, a soft rainbow arc, sparkles, puddles shine.

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Tibu, chick & icon — character artist A
> Superseded by §0.1 / §0.5 (Tibu is a monkey: arms and tail, not a trunk; the chick tucks into its shell; the icon shows the
> garden + washing line). The table below is the inherited frame list only.

| File | viewBox | Notes |
|---|---|---|
| `characters/tibu_{idle,blink,talk,happy,cheer,think,oops,wave,point,ooh}.svg` | 0 0 300 300 | Tibu 3/4 view facing RIGHT (towards the board) but eyes on the child, **feet anchor (150, 292)**, identical body in every frame; happy = big smile; cheer = both front legs up, eyes ^^, ears flapped out; think = head tilt, trunk curled to the chin; oops = "hmm?" (never sad); talk = mouth open; wave = trunk waving high; point = trunk pointing right/up-right (towards the board); ooh = trunk raised trumpeting, eyes closed happily, little music-note-free puff lines |
| `characters/tibu_full_wave.svg` | 0 0 300 300 | title pose (waving the trunk, holding a big puzzle piece — neutral cream/tan — with one front leg) |
| `characters/chick.svg`, `characters/chick_flap.svg` | 0 0 160 140 | a cute round city chick (soft lilac-grey `#A9A6B8`, a gentle teal-grey neck sheen `#8FB3B0` — NOT answer green/blue, orange-free pale pink feet `#E7B6B0`), facing RIGHT, bottom anchor (80, 136); flap = wings up |
| `ui/star.svg`, `ui/star_empty.svg` | 0 0 64 64 | keep the existing ones |
| `icon.svg` | 0 0 512 512 | Tibu holding up a puzzle piece next to a picture board with one shadow, full-bleed spring street background |

### 4.2 Puzzle art (canvas code) — character artist B: `game/js/puzzle_art.js` → `LP.PuzzleArt`
Pure canvas drawing (Path2D, cache paths per thing+size), node-safe at load. Origins and sizes in logical px; the caller sets
the transform. **All pieces share the anchor: origin = piece CENTRE, `size` = the longest side of the piece.**
```
LP.PuzzleArt.drawPiece(ctx, thing, size, opt)
  // thing = { kind, obj?, color?, shape?, n?, animal?, text?, big? }
  // opt = { glow 0..1 (soft gold halo), lift 0..1 (drop shadow below, for a held piece), dim 0..1, count -1|0..n (balloons /
  //         dots lit up so far while counting aloud: the first `count` items get a white ring), alive 0..1 (the piece's own
  //         "comes alive" pose: wheels spin / balloons sway / animal blinks & smiles), season 0..3 }
  //  kind 'obj'   : a town thing in thing.color (base/dark/light): obj ∈ LP.OBJECTS = car, bus, balloon, kite, umbrella,
  //                 house, flower, hat — each with a clearly different silhouette (the silhouette alone must say what it is);
  //                 non-answer details in neutral cream/grey/brown (windows, wheels, string, stem)
  //  kind 'shape' : a chunky shape tile in thing.shape (LP.SHAPES = circle, square, triangle, star, heart, rect, diamond,
  //                 oval) filled thing.color with a bevel and a tiny shine; the silhouette IS the shape; rect 1.5:1 wide,
  //                 oval 1:1.35 tall
  //  kind 'bunch' : a bunch of thing.n balloons (1–5), tied together with strings to one knot at the bottom, balloons in
  //                 mixed palette colours (cosmetic, fixed order red, yellow, blue, green, orange); the silhouette shows
  //                 n distinct round balloons (countable from the shadow alone)
  //  kind 'dots'  : a rounded cream tile `#FFF6E6` (outline `#B89B72`) with thing.n (1–12) red dots in a tidy ten-frame-ish
  //                 grid (rows of 5, max 3 rows); the tile width follows the columns (so silhouettes differ a little)
  //  kind 'animal': a cute sticker of thing.animal (LP.ANIMALS = duck, cat, dog, cow, pig, frog, lion, rabbit), standing or
  //                 sitting, a white sticker border 6 px, own natural colours (not answers), distinct silhouettes
  //  kind 'glyph' : a chunky 3D letter / number thing.text (1–2 chars), cream-white face `#FFF8EC` with a coloured side
  //                 (thing.color or `#8FA6C9`) and outline; drawn from a font path: ctx.font = '900 …px ui-rounded, "Arial
  //                 Rounded MT Bold", Nunito, "Arial Black", system-ui' (shadow uses the same drawing → identical outline)
  //  thing.big true/false (age 3 "big & small"): the caller already passes the size; nothing extra to draw
LP.PuzzleArt.drawShadow(ctx, thing, size, opt)  // the empty slot: the same silhouette as drawPiece, style in §3.
                                                 // opt = { glow 0..1 (pulsing gold rim for hints / near-miss), alpha }
LP.PuzzleArt.pieceBox(thing, size) → { w, h }   // the visible bounding box (≤ size × size) for hit tests / zones
LP.PuzzleArt.drawBoard(ctx, board, scene, season, opt)  // origin = the board's top-left; board = {w, h, r}; draws the wooden
  //   frame OUTSIDE (thickness layout.frame) and the picture inside (clipped to the rounded rect). scene ∈ 'street' | 'shapes'
  //   | 'balloons' | 'park' | 'letters' | 'size' : a calm background picture for that topic (street: houses + road; shapes: a
  //   shape-town wall; balloons: a fair with a balloon stand; park: grass, pond, trees; letters: a classroom-ish wall with
  //   bunting; size: a toy shop shelf); season 0..3 changes the picture's sky / tree colours / snow; opt = { shine 0..1 (a white
  //   diagonal shine sweep across the picture, position = shine), alive 0..1 (background life: clouds drift, a little flag
  //   waves), t (seconds, for idle motion) }
LP.PuzzleArt.drawTray(ctx, tray, season, opt)   // the wooden ledge / pavement strip the pieces rest on (box = layout.tray)
LP.PuzzleArt.drawBubble(ctx, r, opt)            // a soap bubble (surprise): rainbow-sheen ring + highlight; opt { pop 0..1 }
LP.PuzzleArt.drawIcon(ctx, thing, size)         // Talk time / previews, origin = CENTRE: any piece thing (drawn with drawPiece),
  //   plus 'number' {n} (a big rounded numeral), 'color' {color} (a paint-blob), 'size' {big, obj}
LP.PuzzleArt.drawGhostHand(ctx, size, press)    // friendly pointing hand (hint), origin = fingertip, press 0..1
```
Contact sheets (`tools/puzzle_sheet.js` → `docs/art/puzzle_*.png`): every kind × colour/shape/animal/n/glyph at in-game size
(112) and 3×, the matching shadow next to each piece, every board scene × 4 seasons with 3 shadows and 1 placed piece.
Plus `tests/unit/puzzle_art.test.js` (node, with a mock 2D context: every kind draws without throwing, pieceBox ≤ size).

### 4.3 Environment — environment artist
For `m ∈ spring|summer|autumn|winter`:
- `env/far_<m>.svg` (0 0 1200 720): distant town rooftops, chimneys, a clock tower, a water tower, far trees; bottom-anchored,
  horizontally tileable (seam at 0/1200), transparent top (the render paints the sky gradient). Sky colours in a comment
  `<!-- sky #top #bottom -->`.
- `env/mid_<m>.svg` (0 0 1200 300): shopfronts with awnings (muted), a bus-stop sign, street trees (per season), lamp posts,
  a bench; bottom-anchored, tileable.
- `env/ground_<m>.svg` (0 0 1200 260): pavement tiles + kerb + a strip of road (winter: snow edges); tileable; the top 40 px is
  the pavement edge where the mid layer stands.
- `env/sun.svg` (0 0 200 200), `env/cloud_a.svg`, `env/cloud_b.svg` (0 0 300 140).
- Particles (0 0 32 32): `petal` (blossom petal, soft pink-white), `leaf_a`, `leaf_b` (autumn leaves, amber/ochre), `snow`
  (snowflake), `mote` (light mote), `sparkle`, `star` (twinkle), `confetti_a`, `confetti_b`, `dot` (white, tinted by code),
  `feather` (tiny grey, for the chick), `dust` (soft round puff). The existing `sand`/`firefly` files are removed.
- `tools/env_scenes.js` recipe + composed scenes at 1556×720, 960×720, 720×1556 per mood + seam test into `docs/art/`
  (sky gradient → sun → clouds → far → mid → ground). Export `RECIPE` (layer heights in logical px for H=720 landscape and
  portrait scaling, sky colours, sun positions, the tall-portrait background ×1.36 rule) so the renderer copies them.

## 5. Code architecture (`game/js/`)
| File | Owner |
|---|---|
| `rng.js`, `content.js`, `world.js`, `weather.js`, `bot.js` (+ `tests/unit/run.js`, `tests/sim/*`, `docs/MECHANICS.md`) | mechanics engineer |
| `i18n.js`, `voice.js`, `input.js` (+ `tests/unit/i18n_voice.test.js`, `docs/VOICE.md`) | voice & input engineer |
| `puzzle_art.js` (+ `tools/puzzle_sheet.js`, `tests/unit/puzzle_art.test.js`) | character artist B |
| `characters/*`, `icon.svg` (+ `tools/art_tibu.py` or `.js`, `tools/tibu_sheet.js`) | character artist A |
| `env/*`, `particles/*` (+ `tools/art_env.js`, `tools/env_scenes.js`) | environment artist |
| `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `index.html`, `style.css`, `tests/e2e/smoke.js` | lead |
Script order: rng, i18n, content, world, weather, bot, storage, assets, audio, voice, input, puzzle_art, render, ui, main.

### 5.1 Content (`content.js` → `LP.Content`)
```
LP.PALETTE, LP.COLORS ['red','blue','yellow','green','orange','purple','pink'], LP.SHAPES, LP.ANIMALS, LP.OBJECTS,
LP.AGE_TOPICS = { 3:['colors','shapes','size','animals'], 4:['colors','shapes','count','animals'],
  5:['shapes','count','letters','animals'], 6:['lower','initial','add','count'], 7:['initial','add','sub','oddeven'] }
LP.SCENES = { colors:'street', shapes:'shapes', size:'size', count:'balloons', animals:'park', letters:'letters',
  lower:'letters', initial:'park', add:'letters', sub:'letters', oddeven:'letters' }
LP.Content.makeRound(topic, { age, lang, rng, roundIndex, level, surprise, short }) → round   // pure, deterministic, self-checks
LP.Content.makeTalk(topic, { age, lang, rng }) → talk   // { promptKey, params, show: thing | null, choices:[{id, thing}], answer }
LP.Content.topicsFor(age, rng, lastTopics)
LP.Content.validate(round) → null | reason
round = { topic, scene, age, lang, roundIndex, surprise: null|'chick'|'bubbles',
  pieces: [ { id, thing: { kind, obj?, color?, shape?, n?, animal?, text?, big?, nameKind, nameValue }, slot: slotId | null } ],
  slots:  [ { id, piece: pieceId } ],         // one slot per real piece; distractors have slot null
  steps:  [ { mode: 'find' | 'findAll', targets: [pieceId] /* find: exactly one */, need, promptKey, params, nameKind, nameValue } ] }
```
- Every step asks for one still-unplaced piece; at each step exactly ONE unplaced tray piece matches the ask (distractors
  never match). Steps order = random. A round is done when every slot is filled.
- Slots per round: warm-up (round 0) = 2, one distractor never in the warm-up. Age 3: 2 slots (+1 distractor from round 2);
  age 4: round 0: 2, later 3 slots + 1 distractor (level 0 = the first chapter: 3 slots, no distractor); age 5: 3–4 + 1;
  age 6+: 4 + 1. `short` rounds (chapter running long) use 2 slots. Content varies every round; never the same set twice.
- `colors`: `obj` pieces, each a DIFFERENT object in a different colour (age 3: 2 colours, 4: 3, 5+: 4); the distractor is
  another object in a colour not used. Prompt `p.colors {color}` ("Find the RED piece!"); pickup / placed name = "the red car".
- `shapes` age 3–4: shape tiles, all one random colour (age 3: circle/square/triangle/star/heart; 4: + oval, rect, diamond but
  never square+rect, circle+oval, square+diamond in one round). Age 5 (`p.shapes5 {shape, color}`): 4 tiles mixing shapes and
  colours so the answer needs both.
- `size` (age 3): two pieces of the same object and colour, big (size × 1.25) and small (× 0.72): two shadows. `p.size {size, obj}`.
- `count`: age ≤ 4 `bunch` pieces n ∈ 1–5, all different n; warm-up 1 vs 2, then up to 3–5; `p.count {n}`; the placed
  piece is counted aloud. Age 5+ `dots` tiles n 1–10 (6: up to 12), distinct n, no two neighbours (n, n±1) at age 5 in one round.
- `animals`: `animal` pieces, 2 / 3 / 4 different animals (age 3 / 4 / 5+). `p.animals {animal}` ("Where is the DOG?").
- `letters` (age 5: capital glyphs, 3–4 distinct, `p.letters {letter}`), `lower` (small-letter glyphs, prompt shows the capital;
  drop `l`/`I`, no b/d/p/q together), `initial` (animal pieces with distinct initials in that language), `add` / `sub` (number
  glyphs; target a + b / a − b; prompt shows "2 + 3"), `oddeven` (`findAll`: "Put in all the ODD numbers!", need 2–3;
  in that round the slots are the odd numbers' shadows, even numbers are distractors; a wrong-parity drop = a mistake).

### 5.2 `LP.World` (headless, deterministic; fixed sub-steps ≤ 1/120 s; `_p*` previous values + `alpha` for interpolation)
Public API as the dig game: `setViewport(W,H,ins), setAge, setLang, newSession({lastTopics}), levels, startLevel(i), update(dt),
drainEvents(), pointerDown/Move/Up(x,y), cancelDrag(), hint(), talkAnswer(id), prompt(), resetNudges(), skipTalk(), layout,
hudKeep, state, phase, level, topic, round, cur, step, stepInfo, roundsPerLevel, stars, levelStars, roundStars, misses, talk,
alpha, stateTime, phaseTime, interactive, weather (= level % 4), pieces, slots, board, tibu, chick, bubbles, hintHand, pictures`.
States `intro | round | roundDone | talk | levelDone | sessionDone`. Phases in a round: `'enter' | 'play' | 'alive' | 'turn'`.
- **enter** (≈ 1.1 s): the board slides in from the right (`board.ox` offset, spring, slight overshoot, `board.tilt`), event
  `boardIn {x, y}`; the pieces drop into the tray one by one 0.12 s apart from above the tray (ballistic, bounce on the tray,
  landing squash, rest tilt ±8°), event `pieceLand {id, x, y}` each. Then `ask {promptKey, params, mode, step, first}` → `play`.
- **play** — one active pointer:
  - `pointerDown` on a tray piece (hit circle) → `grab`: the piece lifts (`lift` 0 → 1, scale 1.12), event `pickup {id, thing,
    x, y}`. It follows the finger with a critically-damped-ish spring (ω ≈ 28, ζ ≈ 0.75) offset so the finger holds the piece
    where it was pressed; `rot` swings like a pendulum from the horizontal velocity (k ≈ 0.0009 rad per px/s, clamp ±0.35,
    spring back) — physical, not linear.
  - **Tap** (moved < 24 px and released within 0.35 s): the piece hops home (`hop` arc 40 px), event `tapPiece {id, thing}`
    (main says its name); never a mistake.
  - `pointerUp` (a drag): judge the RELEASE point (the piece centre, and also the finger point — either inside counts):
    - the asked piece inside its slot's drop zone → **snap**: magnet glide to the slot centre (0.16 s ease-out-back), `rot` → 0,
      landing squash (sx 1.15 / sy 0.85 → spring 1), the board jiggles 2 px, event `placed {id, slot, thing, x, y, count?: {n}}`;
      then `stepDone {step, last}`; the next step's `ask` after 0.6 s (`p.next` wording); last slot → `alive`.
    - the asked piece on the board but outside its zone → it glides back to its tray spot (0.35 s arc) and its shadow pulses
      (`slot.glow`), event `nearMiss {id, slot}` — not a mistake; `w.magnet = true` for this step: the next drop of the asked
      piece anywhere in the board zone snaps.
    - another piece (not asked, or a distractor) inside the board zone → **wrong** `{id, got:{nameKind,nameValue},
      want:{nameKind,nameValue}, streak, x, y}`: shake (damped ±10 px for 0.4 s) then a ballistic arc home with apex 120 px
      above the higher end, landing squash; counts as a miss.
    - anywhere else → glides home quietly (`home {id}`); no line.
  - Pressing empty space / the board / a placed piece → `soft {}` (a gentle pat, a tiny board jiggle); counts as a tap without
    progress (2 → hint, 6 → assist: the next grab of ANY piece swaps it for the asked one — the asked piece flies into the
    finger). Tap on Tibu → `pokeTibu` (main repeats the prompt).
  - After 2 misses in a step, or `hint()`: `hint {id, slot}` — the right piece glows, the ghost hand moves from the piece to its
    slot and back (`w.hintHand = {x, y, x0, y0, x1, y1, t, press, alpha, id}`); cooldown 6 s; idle nudges after 12 s, backoff
    ×1.5 up to 30 s (`idle {n}`; the 2nd idle also hints).
- **alive** (≈ 2.4 s): event `roundDone {round, stars, misses}` at its start (3/2/1 stars for 0/1/≥2 misses), `board.shine`
  0 → 1 over 0.7 s, then `board.alive` 0 → 1 and every placed piece gets its own motion (`piece.ax, piece.ay, piece.arot,
  piece.alive`): obj car/bus drive ±18 px with a bounce, balloon/kite/bunch sway and float up 10 px, umbrella/hat bob, house &
  flower & shapes pulse-bounce in a wave (0.12 s apart), animals hop twice; Tibu `cheer` then `ooh` (event `ooh {}` at 1.2 s).
  Leftover distractors pop away (`piece.pop` 1 → 0, sparkle, event `poof {id, x, y}`).
- **turn** (≈ 0.8 s): the board turns away to the left like a page (`board.turn` 0 → 1: render scales x by cos(turn·π/2) about
  the left edge and darkens slightly; at 1 it is gone), event `boardOut {}`; the finished picture is added to `w.pictures` (for
  the session gallery: `{scene, season, pieces:[{thing, u, v}]}`). Next round (enter) or Talk time after round 4 / once the
  chapter passed 75 s with ≥ 3 rounds done.
- `w.board = { x, y, w, h, r, ox, _pox, tilt, _ptilt, jig, shine, alive, turn, _pturn, scene, season }` (x, y, w, h = layout).
- `w.slots[] = { id, piece, u, v, x, y (centre), size, filled, glow 0..1 }`.
- `w.pieces[] = { id, thing, slot, size, state 'drop'|'rest'|'held'|'snap'|'placed'|'home'|'wrong'|'gone', x, y (centre),
  rot, sx, sy, lift 0..1, glow 0..1, dim, count -1..n (lit balloons/dots while counting), ax, ay, arot, alive, pop, homeX,
  homeY, homeRot, + _px _py _prot _psx _psy _plift _pax _pay _parot }` — render order: tray pieces (resting) → placed pieces on
  the board → the held / flying piece LAST (on top of everything but the HUD).
- `w.tibu = { mood idle|talk|happy|cheer|think|oops|wave|point|ooh, moodT, blink, look (−1..1 eyes to the held piece), hop 0..1 }`.
- Surprises (one round per chapter, rotating, never in the warm-up): **chick** — 3–8 s after the ask a chick walks in along the
  pavement line (bottom, not over the tray spots' hit circles: y = groundY, walking between Tibu and the right edge;
  `w.chick = {x, y, dir, step 0..1 (waddle phase), flap 0..1, state 'walk'|'flap'|'fly', t}`, event `chick`), stays ≈ 6 s;
  tap → `chickTap` (flaps up and lands again, feathers; no score); **bubbles** — 4–6 soap bubbles rise slowly from the right
  edge, wobbling (`w.bubbles[] = {x, y, r, wob, pop 0..1, state}`, event `bubbles`); tap one → `bubblePop {x, y}`. A tray piece
  under the finger always wins over a surprise; bubbles never pass over the tray spots' hit circles at rest heights (they rise
  in the band right of the board when there is room, else above the board).
- Events also: `level {level, topic, weather}`, `round {round, surprise}`, `talk`, `talkAsk {n}`, `talkResult`, `levelDone`,
  `sessionDone {stars, pictures}`. Every positional event carries `x, y`.
- Rotation / resize mid-round: re-layout; cancel the drag (the held piece glides home); slots re-placed from their (u, v); tray
  pieces snap to their new spots; placed pieces follow their slots.

### 5.3 `LP.Weather` — `setWeather(i, {instant})` (0 spring, 1 summer, 2 autumn, 3 winter; crossfade 2.5 s), `resize(W,H,
groundY)`, `update(dt)`, `ambient` (`skyTop, skyBottom, tint (overlay rgba), light 0..1, sunX, sunY, sunA 0..1, mood, snow 0..1`),
`clouds[]` (`{type:'cloud_a'|'cloud_b', x, y, s, alpha}`), `particles[]` (`{type, x, y, r, rot, alpha, size}`): spring petals +
motes, summer a few motes + sparkles in the sun, autumn falling leaves (tumbling, swaying), winter snowflakes (gentle, slow).
`addDust(x, y, n)` / `burst(x, y, {kind: 'stars'|'feathers'|'sparkle', n})`, `setParty(on)` (confetti). Cap 120.

### 5.4 `LP.Bot` — drags through `world.pointerDown/Move/Up`: picks the asked piece with p = skill (else a random other tray
piece), moves along a slightly curved path in 8–14 steps over 0.4–0.9 s to the slot (with a ±30 px aim error, sometimes "high"),
releases; human-ish delays (0.8–2.2 s) after `ask`; sometimes taps a piece first; answers Talk right with p = skill; taps
chick / bubbles sometimes.

### 5.5 Test hooks — URL `?speed=N&bot=1&autostart=1&autorestart=1&seed=N&mute=1&debug=1&age=N&lang=en|vi&level=N&novoice=1&skill=x`
(never saved); `window.LP.debug = { world, weather, mode, stats, getState(), setSpeed(n), startGame(), goTitle(), setBot(on,
skill), setAutoRestart(on), gotoLevel(i), voiceLog, pieceScreen(id) → {x,y,r} CSS px, slotScreen(id) → {x,y} CSS px (the slot
centre), tibuScreen(), chickScreen(), bubbleScreen(), answer() → {piece, slot} (what to drag next), toScreen(x,y), audio() }`.
World supplies `pieceHit(id)` {x,y,r}, `slotDrop(id)` (a logical point inside the slot's drop zone), `tibuHit()` (box),
`chickHit()`, `bubbleHit()` (circles or null), `answer()`.

## 6. Voice, language — as the dig game §6 with helper **Tibu** (EN "Tibu", VI "Gấu Trúc Tibu" in titles, "Tibu" in lines), a
cheerful baby elephant: pitch ≈ 1.2, rate ≈ 0.9. Piece = "piece" / "mảnh ghép". Things (VI with classifiers): car "chiếc ô tô",
bus "chiếc xe buýt", balloon "quả bóng bay", kite "con diều", umbrella "chiếc ô", house "ngôi nhà", flower "bông hoa", hat
"chiếc mũ"; animals "con vịt / con mèo / con chó / con bò / con heo / con ếch / con sư tử / con thỏ"; balloons "quả bóng";
dots "chấm"; shapes "hình tròn, hình vuông, hình tam giác, ngôi sao, trái tim, hình chữ nhật, hình thoi, hình bầu dục".
`I18N` API used by main (all `(lang, e)` → string, e = the event + `{topic, params, thing}`):
- `ask(lang, promptKey, params, {next})` — prompts (3 wordings each): `p.colors` "Find the {color} piece!" / "Bé ơi, tìm mảnh
  ghép màu {color} nhé!", `p.shapes` "Find the {shape}!", `p.shapes5` "Find the {color} {shape}!", `p.size` "Find the BIG car!",
  `p.count` "Find the piece with {n} balloons!" (dots: "with {n} dots"), `p.animals` "Where is the {animal}?", `p.letters`,
  `p.lower`, `p.initial`, `p.add`, `p.sub`, `p.oddeven`; `next` → "Now…" / "Giờ thì…".
- `sayPickup(lang, e)` — the piece's name ("The red car!", "The triangle!", "Three balloons!", "The dog!", "B!").
- `sayPlaced(lang, e)` — the fit line ("Click! The red car fits!"); `sayCount(lang, i)` count words, `sayCountRun(lang, n,
  kind)` ("One, two, three balloons!" / "Một, hai, ba quả bóng!").
- `sayWrong(lang, e)` — names what was dropped, then the goal ("That's the blue kite. Let's find the red one!"), never negative.
- `talkWrong(lang, answer)` as before.
- Keys: `nearMiss[]` ("It goes here — look at the shadow!"), `hint[]`, `idle[]`, `praise[]`, `great[]` with `{child}`, `alive[]`
  ("The picture is done — look, it moves!"), `ooh[]` ("Toot ooh!"), `talk.*`, `weather.0..3` ("Spring flowers!", "Sunny
  summer!", "Autumn leaves!", "Snowy winter!"), `surprise.chick`, `chick.tap`, `surprise.bubbles`, `bubble.pop`, `enter[]`
  ("A new picture!"), `topic.*`, `session.done`, `party`, `ui.*` incl. `ui.volume`, logo lines "Tibu's" / "Puzzle Town",
  VI "Voi Tibu" / "Ghép Hình".

## 7. Integration (lead) — title (Tibu waving with a puzzle piece beside a small board, ▶ Play, star total, language toggle,
hold-⚙), settings with volume, HUD, bubble, pause with −/+, chapter banner, Talk time, session done (the finished pictures
parade, confetti). Audio: pickup "plip" (pitch per piece), drag swish (soft, rate-limited), snap "click-clack" + sparkle chime,
count chimes, near-miss "hm" tone, wrong "boing", home "whoosh", board slide-in "swoosh", page turn "fwip", trumpet ooh
(synth brass), chick coo + flutter, bubble pops, ambient city (birds spring/summer, wind autumn, soft bells winter), music per
season (marimba / ukulele-ish, ducked under speech).

## 8. Performance — ≤ 6 pieces, Path2D cached per thing+size, ≤ 120 particles; adaptive quality as before.
