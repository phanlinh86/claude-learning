# Tutu's Mushroom Band — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.TB`**, storage prefix `tb:`. Classic `<script>` files, no build step,
node-safe at load. **The code base is a copy of `../../kitten-kitchen-band/` (Miu's Kitchen Band, 2026-12-12)** with
`KB → TB`, `Miu → Tutu`, `kb: → tb:` replaced mechanically (so comments/i18n/art still talk about pots, shelves, the kitchen,
cookie lights, a kitten — that is what we are replacing). Layers of contract, the first one wins: **§T (this game)** → §K
(kitchen band) → §0 (ice band) → §1–§8 (inherited cloud drums). Do not rename public APIs/fields unless §T says so.
The ice band (`../../penguin-ice-band/`) had the same four weathers OUTDOORS (full-screen rain + splashes) — port from it.
The rain garden (`../../monkey-rain-garden/`, same four moods) has garden backdrop art to learn from (do not copy files).

## §T Tutu's Mushroom Band — what changes (OVERRIDES §K, §0 and everything below)

### T.1 Mapping (internal name → what it is now)
| internal name | kitchen band (§K) | mushroom band |
|---|---|---|
| `drum` (w.drums[], thing) | enamel pot | a **mushroom**: big rounded cap + short chunky stalk (T.2). EN "mushroom", VI "cây nấm" |
| `cushion` (padX, padY, dent, rip) | wall shelf + pot holder | a **low mossy tree stump** (a cut log slice seen in slight perspective: top ellipse with tree rings `#E7C894`/`#C49A62`, bark side `#8A6A4A`/`#6E5238`, soft moss `#8DBF6A`/`#6E9E50` tufts on the rim, a tiny clover). pad = top centre of the stump. `dent` 0..1 = the moss/stump top squishes DOWN (≤ 0.06·w) like a sponge. `rip` 0..1 (1 fresh → 0) = **dew spray**: 6–9 small water droplets (`#CFEAF7` with white highlight, `#7FB4CF` rim) bouncing outward from the stump top in little arcs and fading + a faint ring on the moss. Never an answer colour |
| `floeTilt`, bob | still | keep tiny (stumps don't float): bob ±1 px, tilt ±0.01 |
| `splash` event | lid clatter | **landing patter**: main plays a soft "plip-plop" water patter, weather bursts `splash` = water droplets (outdoor, like the ice band) |
| `skin` / `skinPh` | lid jump | **cap bounce**: the cap springs up and squashes like a trampoline: lift = `0.10·size·skin·|sin skinPh|`, cap squash-stretch scaleY = 1 − 0.18·skin·sin(skinPh), scaleX = 1/scaleY (volume-ish); the stalk compresses slightly; NO lid. Dew drops on the cap (2–4 white-blue beads) jiggle |
| `lanterns` / `garland` | cookie fairy lights | a **flowering vine** (green stem `#5E9A4E`, small leaves) strung between the tops of two **bean poles** (bamboo canes `#D9C08A`/`#A88B55` with twine; anchors garland.x0/x1, poles stand on the lawn — drawn by `drawGarland`, poles may be cut off by the ground layer). Each light = a hanging **bluebell flower** (bell 5 petals): unlit = closed pale bud `#E9E6F2` with a green calyx; lit = the bell OPENS (petals flare) and glows in the colour's LIGHT tone (gold `#FFE27A` when null) with a soft halo; flash = sparkle. Wind sway as before |
| `cymbal` | frying pan on a utensil stand | a **tin watering can hanging from a black iron shepherd's crook** standing in the lawn (origin = crook foot bottom centre; tin `#AEB8BF`/`#77838C`/`#DDE4E8`, a long spout with a rose). Crash = the can swings and **sprinkles** 8–12 water drops from the rose (drawn by the art from `opt.crash`/swing phase) with a shimmer. Grey tin never reads as an answer colour |
| `card` (beat mode) | recipe card | a **wooden plant label** (pale wood `#EBD3A6`, dark `#A8834E`, a pointed stake at the bottom stuck in a tiny soil mound) with the numeral + n **seed dots** (`#5A3420`) |
| big drum | stock pot | the **big mushroom**: a broad brown porcini-like cap `#A8743F`/`#74491F`/`#D6A469` (never orange — keep it clearly BROWN, lower saturation than `TB.PALETTE.orange`), cream stalk, a **gold leaf emblem** `#F2C94C` on the cap |
| `lamb` | chick | a **hedgehog** trundling across the lawn (tap → curls into a ball and rolls a little, then unrolls). Files `characters/hedgehog.svg`, `characters/hedgehog_ball.svg` (0 0 160 120, facing RIGHT, bottom anchor (80,116)). Spines warm brown `#8C6A4E`, face cream `#F1DFC4` |
| `bird` | robin on the light cord | **the same robin** (keep `characters/robin*.svg`), lands on the bluebell vine |
| `fireflies` | soap bubbles from the sink | rainbow chapter: **butterflies** fluttering up from the flower bed (`world.setSink(x,y)` = the flower-bed spot the renderer reports; keep the API name). `drawFirefly` draws a small butterfly (body + 4 rounded wings, pastel: pale lilac / peach / sky / mint, white dots), wings flap with `opt.t`, `opt.glow` → soft halo. Tap → it loops and flutters away up (world: keep `fireflyTap`; after tap: zip up-and-away with a loop instead of popping in place) |
| moods | same four, outside the window | **same four** (`TB.Weather.NAMES`), but OUTDOORS: the whole sky is visible, NO window panes, NO clip. Rain falls over the whole garden and splashes on the lawn |
| windows, wall, counter, sink, sconces, `check_kitchen.js` | — | **removed**. `E.panes` = [] (or one pane = whole screen) so old readers still work; `world.setSconces([])`. New invariant T.3 (`tools/check_garden.js`) |

### T.2 Mushrooms — `TB.DrumArt.drawDrum(ctx, thing, size, opt)` (anchor unchanged: bottom centre, body up, `size` = longest side)
- Shape: cap = a soft rounded dome (w = size, h ≈ 0.56·size) with a slightly curled-under rim and a pale underside band
  with gills hint; stalk = a short chunky cylinder (w ≈ 0.38·size, h ≈ 0.34·size, slightly wider at the foot), cream
  `#FFF3DE`/shade `#E3CFAE`, with a little skirt ring. Total height ≈ 0.86·size. Outline warm dark `#5A4636` ~3 px at size 120.
  Cute but simple: **no faces** on mushrooms.
- `kind 'drum'` (colours, big & small): cap in `TB.PALETTE[color]` (base, dark rim shade, light highlight) with 5–7 round
  **white spots** `#FFFDF6`. Yellow cap needs a clearly darker rim/outline to read on a light sky.
- **Neutral mushrooms** (shape / glyph / dots / animal): cap pale mushroom-tan `#EBD7B4`/`#BC9C6E`/`#FBEEDB`, no spots behind
  the emblem; the emblem (shape in its colour, glyph, seed dots) on the cap's FRONT, as big as fits (≥ 0.40·size).
- `kind 'animal'`: the garden animal (`TB.ANIMALS = ['frog','duck','cat','dog','hen','mouse','bee']` — Tutu is the owl)
  peeks out from BEHIND a small neutral mushroom with its paws/wings on the cap, natural colours, slate `#5B6B85` 4 px sticker
  outline. `opt.sing` opens the mouth + 2 sound lines. Frog, duck, hen, mouse: port from the kitchen band's `drum_art.js`;
  cat: port from `../../puppy-cloud-drums/game/js/drum_art.js`; **dog** (a small cream-and-brown puppy with floppy ears,
  NOT Bibi/Pudi style copies — original) and **bee** (round fuzzy bumblebee, yellow `#F6CF4A` + dark-brown `#4A3A2A`
  stripes, see-through wings; its yellow is fur, not an answer cap) are new.
- `kind 'big'`: the big mushroom (T.1). Other opts as inherited (`glow`, `ring` = sound rings, `dull`, `dim`, `pop`, `count`).
- `drawIcon(thing)` (Talk-time choices): the same art without the stump.
- `bodyBox` must still describe the visible body (world uses it for hit tests): keep the same contract.

### T.3 Back-garden backdrop (environment artist owns RECIPE + `envLayout()` + backdrop drawing in render.js)
- Full-bleed outdoor scene, no clipping: sky gradient (per mood, §0.4 colours) → sun / clouds / rainbow → far layer
  (rolling green hills, a soft tree line, a little **cottage** with a round window, a chimney and a red-brown tiled roof — the
  window glows warm in the rain mood) → mid layer (a white **picket fence** and a rounded **hedge**, a small garden **shed**,
  hollyhocks and sunflowers along the fence, a rain barrel, a wheelbarrow at one side; a **flower bed** at one side = the
  butterflies' start, reported like the sink) → ground layer (the **lawn** in front: grass, clover, stepping stones, tiny
  daisies; in the rain mood shiny **puddles**) where Tutu and the watering-can crook stand.
- Mood art (far/mid/ground × sunny, breezy, rain, rainbow): sunny = bright, warm, long soft shadows; breezy = trees and
  hollyhocks lean, a washing line with a flapping cloth on the far side; rain = cooler, darker greens, wet shine, puddles,
  the cottage window lit warm; rainbow = fresh, wet glints, a rainbow over the hills. Keep the landscape calmer/yellower
  (sage, olive, cream) than the answer colours; never an answer colour as a big area (no big pure red roof — muted brick
  `#B8705A` is fine). Files `env/{far,mid,ground}_{sunny,breezy,rain,rainbow}.svg`, `sun.svg`, `cloud_a/b.svg`, `cloud_rain.svg`
  (optional), `rainbow.svg`, particles (T.4) — same `TB.Assets` names as now so loading code keeps working.
- Portrait (720×1556 tall): the sky band above the hills must not be a huge empty area: scale far layer up (`ENV.FAR`
  portrait/tall factors), clouds lower.
- **Invariant** (node check `tools/check_garden.js`, replacing `check_kitchen.js`): for 1556×720, 1180×820, 960×720,
  1600×720 (852×393 phone), 720×1556, 720×1180, 720×960, insets 0 / notch 47, 3- and 5-mushroom rounds and beat mode: every
  stump and mushroom is above the lawn bottom (groundY) and below the garland + 40, and stands visually ON grass (its stump
  bottom ≥ the mid-layer fence base line − 10, so no mushroom floats in the sky); the sun is not hidden behind the garland
  bells; Tutu and the crook stand on the lawn.

### T.4 Weather (mechanics engineer) — §0.4 skies and ambient stay; particles OUTDOORS again
- sunny: `mote` (pollen, soft gold-cream, slow) + `glint` (few). breezy: `leaf` (green-gold leaves + a few pink petals,
  `sprite: 'petal'` optional) blown across, tumbling + `mote`. rain: `drop` over the **whole screen** (NO `pane` flag), streaks
  slanted by the wind, landing on the lawn band at random y between groundY − 120 … groundY + 40 → `splash` rings/droplets
  (port the ice band's rain + splash logic; `setShore(y)` = lawn line from the renderer); NO glass beads (`drip`). rainbow:
  `sparkle` + `mote`. Bursts: `stars, sparkle, notes, confetti, dots`, `dust` = soft moss/pollen puff (pale green-cream),
  `splash` = **water droplets** (pale blue-white, arcs + fall). Cap 120.
- `ambient.wind` drives the vine sway and the watering-can sway.

### T.5 Tutu (character artist A)
A small round **owlet**: soft warm-taupe feathers (body `#B8977A`, shade `#8F7259`, outline `#5A4636`), a cream belly
`#F6EBDA` (shade `#E3D3BC`) with a few tiny taupe V feather marks, a pale heart-shaped **facial disc** `#F1E4D0`, two small
ear tufts, **big round eyes** (white with a dark-brown iris `#4A3426`, large catch-lights, thin taupe eye-rims), rosy cheeks
`#F4A9B0`, a tiny peach beak `#F2B48A` (dark `#C98A5E`), peach feet, wing-tips holding two **twig drumsticks** (wood
`#B98A5A`, a tiny green leaf near one end). A soft knitted **cream scarf with taupe stripes** (never an answer colour).
Frames (0 0 300 300, feet anchor (150, 292), identical body, facing RIGHT, 3/4 view, eyes on the child):
`tutu_{idle,blink,talk,happy,cheer,think,oops,wave,point,dance,beat}.svg`, title pose `tutu_full_wave.svg` (waving a stick
beside a small red spotted mushroom on a stump). Write `docs/art/tutu_bbox.json`, `tutu_hand.json` (same formats as now —
read how render.js/world.js use them). `icon.svg` (0 0 512 512, full bleed, opaque, no text): Tutu drumming a red spotted
mushroom on a lawn, a bluebell vine above, bright sky with a small rainbow. Also the hedgehog (T.1).

### T.6 Voice (voice & input engineer)
Helper **Tutu** (EN "Tutu"; VI "Cú Tutu" in titles, "Tutu" in lines, bubble "Tutu"), a cheerful little owl who says
"Hoo-hoo!" when happy: pitch ≈ 1.25, rate ≈ 0.9. Drum → EN **"mushroom"**, VI **"cây nấm"** / "nấm" ("Boing the red
mushroom!" / "Bé gõ cây nấm màu đỏ nhé!"; big = "the big mushroom" / "cây nấm to"; sound word EN "boing", VI "tưng").
Cymbal → "the watering can" / "bình tưới". Lanterns → "bluebells" / "hoa chuông". Song → "garden song" / "bài hát khu
vườn". Logo EN "Tutu's" / "Mushroom Band", VI "Cú Tutu" / "Ban Nhạc Nấm". Weather: "Sunny day in the garden!" / "Nắng đẹp
trong vườn rồi!", "Whoosh! A breezy day!" / "Vù vù! Gió thổi rồi!", "Pitter-patter — rain in the garden!" / "Tí tách — mưa
rơi trong vườn!", "Look, a rainbow!" / "Nhìn kìa, cầu vồng!". Surprises: "A little hedgehog!" / "Bạn nhím con kìa!", "A
robin came to sing!" / "Chim cổ đỏ đến hát kìa!", "Butterflies!" / "Bươm bướm kìa!". Animals EN frog ribbit, duck quack, cat
meow, dog woof, hen cluck, mouse squeak, bee buzz; VI "bạn ếch" ộp ộp, "bạn vịt" cạp cạp, "bạn mèo" meo meo, "bạn chó" gâu
gâu, "bạn gà mái" cục tác, "bạn chuột" chít chít, "bạn ong" vo ve (letters: EN F D C D H M B — dog and duck share D, content
must keep one D per initial round; VI ếch Ê, vịt V, mèo M, chó C, gà G, chuột C, ong O). No kitchen / pot / shelf / cookie /
frying pan / kitten / chef / bakery / "Miu" wording left: the i18n test must ban `nồi`, `chảo`, `bếp`, `bánh quy`, `mèo con`
(as the helper), `pot`, `kitchen`, `frying pan`, `cookie`, `kitten`, `bakery`, `shelf`, `Miu` (keep "cat"/"mèo" allowed —
the cat is an animal now; keep "Cú" allowed — Tutu is an owl).

### T.7 Audio (lead)
Mushrooms: a soft round **"boing"** (pitched woody marimba hit + a quick downward pitch bend, pitch per mushroom from
`TB.NOTES`), wrong = muffled "plok", big mushroom = deep "boom-boing", watering can = bright tin "clang" + sprinkle patter,
landing = soft water "plip", dew sparkle, animal voices (port; new dog woof, bee buzz, cat meow from cloud drums), hedgehog
snuffle, robin song, butterfly twinkle, outdoor rain on leaves + wind, birdsong in sunny. Music bed: a light garden polka
per mood.

## §K Tutu's Kitchen Band — what changes (OVERRIDES §0 and everything below)

### K.1 Mapping (internal name → what it is now)
| internal name | ice band (§0) | kitchen band |
|---|---|---|
| `drum` (w.drums[], thing) | ice drum on a floe | a **pot** (enamel cooking pot with a lid and two side handles) |
| `cushion` (padX, padY, cushionPop, dent) | ice floe | a **little wooden wall shelf** (plank on two curly iron brackets) with a **quilted pot holder** on it. pad = top centre of the pot holder (where the pot's bottom sits). `dent` 0..1 = the plank springs DOWN (bends, ≤ 0.07·w) and the pot holder squishes |
| `rip` | ripple rings on the sea | a **flour puff**: 0..1 age (1 fresh → 0), a soft white-cream dust cloud spreading sideways from the pot holder, 3–5 puffs, fading |
| `floeTilt`, floe bob | floe rocking | keep the fields but tiny: the pot rests still (bob ±1 px, tilt ±0.01) — shelves don't float |
| `splash` event | water splash | **"landing clatter"**: main plays a soft lid clatter, weather bursts `dust` (flour) — keep the event name `splash` |
| `lanterns` / `garland` | ice lanterns on a string | **cookie fairy lights**: a thin cream cord between two **copper hooks** on the wall (anchors garland.x0/x1); each light = a round sugar cookie (biscuit `#D9A86C`/`#9C6A38`/`#F0CF9A`) holding a small glass bulb dome; unlit = pale bulb, lit = bulb glows in the colour's LIGHT tone (gold `#FFE27A` when null) with a soft halo; flash = sparkle. Wind sway as before |
| `cymbal` | cymbal on a snow block | a **copper frying pan hanging from a little wooden utensil stand** standing on the counter (origin = stand foot bottom centre; pan copper `#C8794A`/`#8E4E2C`/`#E9A97E`, dark iron inside `#4A4A52`); crash = the pan swings and shimmers. Copper is drawn away from the pots so it never reads as an answer colour |
| `card` (beat mode) | frosty snowflake number card | a **recipe card** (cream paper `#FFF8EA`, a red-checked top strip `#E8A0A0`, a tiny wooden clothes-peg on top) with the numeral + n **chocolate-chip dots** (`#5A3420`) |
| big drum | birch bass drum + gold snowflake | the **big stock pot**: stainless steel `#C9D2DB`/`#8A96A3`/`#EEF2F6`, two big handles, a **gold whisk** emblem, a lid |
| `lamb` | seal pup | a **fluffy yellow chick** hopping along the counter (tap → flaps wings, "cheep", small hop). Files `characters/chick.svg`, `characters/chick_flap.svg` (0 0 160 120, facing RIGHT, bottom anchor (80,116)). Chick yellow `#FFE07A` is soft/pale, not the answer yellow |
| `bird` | puffin | a **robin** (brown back, orange-red breast muted `#E0855A`) landing on the cookie-light cord (tap → sings the last note). Files `characters/robin.svg`, `characters/robin_sing.svg` (0 0 120 100, facing LEFT, feet anchor (60,96)) |
| `fireflies` | glitter snowflakes | rainbow chapter: **soap bubbles** floating up from the sink side (tap → pop with a sparkle). `drawFirefly` draws a bubble: transparent disc, thin white rim, rainbow sheen arc, highlight dot |
| moods | sunny, breezy, rain, rainbow | **same four** (`TB.Weather.NAMES`), but the weather is OUTSIDE: the sky, sun, clouds, rainbow and rain are drawn only **inside the arched window panes** (K.3) |
| sea band, horizon, `check_sea.js` | — | **removed** (no sea; `E.sea` may stay but is not drawn). Replace the invariant by K.3's |

### K.2 Pots — `TB.DrumArt.drawDrum(ctx, thing, size, opt)` (anchor unchanged: bottom centre, body up, `size` = longest side)
- Pot shape: a slightly rounded cylinder (w ≈ size, body h ≈ 0.62·size), a white enamel rim line on top, two small side
  handles, a **lid** on top (dome, a darker rim, a round knob). Lid height ≈ 0.22·size. When struck the **lid jumps**:
  lift = `0.20·size·opt.skin·|sin(opt.skinPh)|`, tilt ±0.25 rad with the same phase (the world already animates
  `skin`/`skinPh` after a hit — no world change). `opt.sq` squash (bottom stays). Cute but simple: no faces on pots.
- `kind 'drum'` (colours, big & small): body enamel in `TB.PALETTE[color]` (base/dark/light), cream rim `#FFF6E6`,
  lid in a lighter tone of the same colour with a cream knob.
- **Neutral pots** (shape / glyph / dots / animal): cream enamel `#F3E9D8`/`#B9A78C`/`#FFFCF5`, brown rim line `#8C6A48`;
  the emblem (shape in its colour, glyph, chocolate-chip dots) on the pot's FRONT, as big as fits (≥ 0.46·size).
- `kind 'animal'`: the farm animal (`TB.ANIMALS = ['cow','duck','pig','frog','sheep','hen','mouse']` — Tutu is the cat)
  peeks OVER a small cream pot (lid off, resting beside? no: lid simply not drawn) with its paws/wings on the rim, natural
  colours, slate `#5B6B85` 4 px sticker outline. `opt.sing` opens the mouth + 2 sound lines. Port the animals from
  `../../puppy-bakery-peekaboo/game/js/drum_art.js` (they already peek over pots).
- `kind 'big'`: the stock pot (K.1). Other opts as inherited (`glow`, `ring` = sound rings, `dull`, `dim`, `pop`, `count`).
- `drawIcon(thing)` (Talk-time choices): the same art without the pot holder.

### K.3 Bakery kitchen backdrop (environment artist owns RECIPE + `envLayout()` + backdrop in render.js)
- Port Pudi's backdrop: wall fill → **clip to the arched window panes**: sky gradient (per mood, §0.4 colours) → sun /
  clouds / rainbow → **weather particles flagged `p.pane`** (raindrops) → unclip → far layer (wall + window frames, mullions,
  sill with potted herbs) → mid layer (wall shelves of jars, flour sacks, an oven with a warm glow, a sink at one side) →
  ground layer (the long wooden **counter** in front, top edge = groundY area where Tutu and the frying-pan stand stand).
- Mood art (far/mid/ground × sunny, breezy, rain, rainbow): sunny = bright warm wall, sunbeams slanting from the windows;
  breezy = a leafy tree branch visible in the panes (drawn in the far tile behind the glass is fine) and a small curtain
  blown inward; rain = slightly dimmer wall, **ceiling lamps / wall sconces lit warm**, raindrop trails on the glass; rainbow =
  fresh bright, a rainbow in the panes. Keep the wall calmer/yellower than the answer colours; never an answer colour as a
  big area. Files `env/{far,mid,ground}_{sunny,breezy,rain,rainbow}.svg` (same tile sizes as Pudi's), `sun.svg`,
  `cloud_a/b.svg`, `rainbow.svg`, particles (K.4).
- **Invariant** (node check `tools/check_kitchen.js`, replacing `check_sea.js`): for 1556×720, 1180×820, 960×720,
  1600×720 (852×393 phone), 720×1556, 720×1180, 720×960, insets 0 / notch 47, 3- and 5-pot rounds and beat mode: every
  shelf plank and pot is above the counter top − 20 and below the garland + 40; the sun is inside a pane when visible;
  at least one full pane is visible; Tutu and the frying-pan stand stand on the counter.

### K.4 Weather (mechanics engineer) — §0.4 skies and ambient stay; particles change (indoors vs outdoors)
- sunny: `mote` (flour motes floating in the sunbeams, slow) + `glint` (few). breezy: `leaf` (small green-gold leaves blown
  in through the window, fast horizontal, tumbling) + `mote`. rain: `drop` **with `pane: true`** (drawn only inside the
  window clip; streaks slanted by the wind) + `drip` (`pane: true`: a bead sliding down the glass) — NO splashes on the
  counter; rainbow: `sparkle` + `mote`. Bursts: `stars, sparkle, notes, confetti, dust` (flour puff, cream white), `dots`,
  `splash` → reuse as small flour puff. Particle sprites = files in `particles/` (env artist renders them).
- `ambient.wind` drives the garland sway (draught from the open window) as before.

### K.5 Tutu (character artist A)
A little **kitten baker**: soft grey tabby (fur `#B9B3AB`, shade `#948D85`, outline `#5E5852`, darker tabby stripes
`#8A837B` on the forehead and tail), white muzzle/chest/paws `#FBF8F3` (shade `#E2DCD2`), pink-ish inner ears and nose
`#EFA3A8`, big warm **brown eyes** `#6B4A2E` with catch-lights, rosy cheeks `#F4A9B0`, whiskers; a puffy **white chef
hat** `#FFFFFF`/`#DDE2EA` and a cream apron `#F3E6CF` with brown trim `#B08A5E`; holds two **wooden spoons** (wood
`#D9B48A`, dark `#9E7550`) as drumsticks; long curly tail. Frames (0 0 300 300, feet anchor (150, 292), identical body,
facing RIGHT, 3/4 view, eyes on the child): `tutu_{idle,blink,talk,happy,cheer,think,oops,wave,point,dance,beat}.svg`,
title pose `tutu_full_wave.svg` (waving a spoon beside a small red pot). Write `docs/art/tutu_bbox.json`, `tutu_hand.json`
(same formats as Lumi's). `icon.svg` (0 0 512 512, full bleed, opaque, no text): Tutu drumming a red pot with spoons in
a warm kitchen with an arched window. Also the chick and robin (K.1).

### K.6 Voice (voice & input engineer)
Helper **Tutu** (EN "Tutu"; VI "Cú Tutu" in titles, "Tutu" in lines, bubble "Tutu"), a cheerful little kitten: pitch ≈ 1.25,
rate ≈ 0.9. Drum → EN **"pot"**, VI **"nồi"** ("Bong the red pot!" / "Bé gõ nồi màu đỏ nhé!"; big pot = "the big pot" /
"nồi to"; sound word EN "bong", VI "boong"). Cymbal → "the frying pan" / "cái chảo". Lanterns → "cookie lights" / "đèn
bánh quy". Logo EN "Tutu's" / "Kitchen Band", VI "Cú Tutu" / "Ban Nhạc Nhà Bếp". Weather: "The sun is shining in the
window!" / "Nắng chiếu qua cửa sổ rồi!", "Whoosh! A breezy day outside!" / "Vù vù! Ngoài trời có gió!", "Pitter-patter —
rain on the window!" / "Tí tách — mưa rơi ngoài cửa sổ!", "Look, a rainbow in the window!" / "Nhìn kìa, cầu vồng ngoài cửa
sổ!". Surprises: "A fluffy chick!" / "Bạn gà con kìa!", "A robin came to sing!" / "Chim cổ đỏ đến hát kìa!", "Soap
bubbles!" / "Bong bóng xà phòng!". Animals EN cow moo, duck quack, pig oink, frog ribbit, sheep baa, hen cluck, mouse
squeak; VI "bạn bò" ò ò (or "ụm bò"), "bạn vịt" cạp cạp, "bạn heo" ụt ịt, "bạn ếch" ộp ộp, "bạn cừu" be be, "bạn gà mái" cục
tác, "bạn chuột" chít chít — reuse `../../puppy-cloud-drums/game/js/i18n.js` animal words (proven) but drop the cat.
No ice / floe / sea / snow / penguin / Lumi / arctic wording left (the i18n test must ban it: `băng`, `tuyết`, `biển`,
`cánh cụt`, `ice`, `floe`, `snow`, `penguin`, `seal`, `puffin`, `sea`).

### K.7 Audio (lead)
Pots: a warm metallic **"bong"** (short FM/modal hit, pitch per pot from `TB.NOTES`), wrong = muffled wooden "tonk", big
pot = deep "boom-bong", frying pan = bright "clang" with a long shimmer, lid clatter on landing, flour "poof" (soft noise),
farm animal voices (port from `../../puppy-cloud-drums/game/js/audio.js`), chick cheep, robin song, bubble pop, rain on
the window (soft filtered noise), wind. Music bed: a cosy kitchen waltz per mood.

## §0 (previous layer) Lumi's Ice Band — what changes (names were mechanically renamed Lumi → Tutu; §K overrides)

### 0.1 World and look
| Cloud drums | Ice band |
|---|---|
| rainbow cloud land, moods `morning, noon, sunset, night` (day cycle) | **arctic coast**, moods **`sunny, breezy, rain, rainbow`** (index 0..3 = chapters 1..4). Every file/table key `morning/noon/sunset/night` becomes `sunny/breezy/rain/rainbow` (env files `env/{far,mid,ground}_{sunny,breezy,rain,rainbow}.svg`, `TB.Weather.NAMES`, render tables). No night: no moon, no star field (keep fields `moonA = 0`, `starsA = 0` so code keeps working). |
| floating cloud cushions | **round ice floes floating on a calm sea**. Same API name `TB.DrumArt.drawCushion(ctx, x, y, w, opt)` (origin = floe TOP centre where the drum sits). The floe is a thick disc of ice seen in slight perspective (top ellipse white-blue `#F4FAFF`/shade `#CFE3F2`/edge line `#8FB3CC`, side face `#BFD9EC`→`#9CC3DE` with a waterline), partly submerged; a soft translucent sea-colour band around the waterline. `opt.dent` 0..1 = the floe is pushed DOWN into the water (sinks up to 0.12·w, waterline rises up the side, small splash droplets at dent > 0.5); `opt.rip` 0..1 = age of the last splash (1 = fresh → 0 over 1.2 s): 2–3 concentric **ripple ellipses** on the water around the floe expanding from 0.6·w to 1.6·w wide, fading; `opt.t` gentle bob; `opt.wind` 0..1 small sway; `opt.night` ignored (≈ 0); `opt.alpha`, `opt.pop` (appear/leave: rises up out of the water / sinks). Never an answer colour. |
| sky band of star lanterns between two tiny clouds | **ice-crystal lanterns**: `drawGarland` draws a thin silver-blue string between two small floating **snow-capped ice crystals** (anchors at garland.x0/x1), lanterns = rounded **6-point ice crystals**: unlit pale frosted outline, lit = glowing crystal filled with the colour's light tone (gold when null), sparkle on flash; `opt.wind` 0..1 makes the string and lanterns sway more. |
| cymbal on a stand | **brass cymbal on a slim stand standing on a small snow block** (`drawCymbal` draws the snow block too; origin = block bottom centre). |
| Bibi the puppy | **Tutu, a little penguin** (§0.3) on the snowy shore bottom-left, two drumsticks. |
| big drum, number card | big drum = ice-blue-trimmed neutral wood bass drum with a **gold snowflake** emblem (not a star); number card = rounded frosty card with snowflake corners, numeral + n dots. |
| drum bodies | **ice drums**: the colour drums keep the answer colour body (`TB.PALETTE`) but with frosty white hoops (`#EEF6FC` / dark `#9DB4C8` / light `#FFFFFF`), a few tiny snow caps on the top hoop, cream skin. Neutral bodies (shape/glyph/dots/animal/big) = pale birch wood `#D9B48A`/`#9E7550`/`#F0D6B4` (never blue — the sea is blue). |
| farm animals `cow,duck,cat,pig,frog,sheep,hen,mouse` | **arctic animals `TB.ANIMALS = ['seal','walrus','owl','wolf','bear','fox']`** (seal = grey harbour seal, walrus = brown with tusks + whiskers, owl = snowy owl white with black flecks + yellow eyes, wolf = grey arctic wolf, bear = polar bear cream-white with black nose — give it a **soft cream `#F3EBD8` fur with a warm outline** so it shows on ice, fox = arctic fox WHITE with a little grey; the white ones get a slightly warm/grey outline and the white sticker border is replaced by a **slate `#5B6B85` 4 px sticker border** so they read on snow). Peeking over a small birch drum as before. Sound words (EN/VI): seal "arf arf"/"áp áp", walrus "hoonk"/"ụp ụp", owl "hoo hoo"/"hu hu", wolf "awoo"/"hú hú", bear "grr"/"gừ gừ", fox "yip yip"/"ắng ắng". |
| surprises lamb / bird / fireflies | internal names stay `lamb`, `bird`, `fireflies` (world/i18n keys unchanged), but they are: **baby seal pup** humping along the shore (tap → claps flippers, a little roll), **puffin** on the lantern string (tap → sings the last note), **glitter snowflakes** drifting down in the rainbow chapter (tap → twinkle and zip off; `drawFirefly` draws a tiny 6-point snowflake with a soft white-gold glow). Asset files: `characters/seal.svg`, `characters/seal_clap.svg` (0 0 160 120, facing RIGHT, bottom anchor (80,116)), `characters/puffin.svg`, `characters/puffin_sing.svg` (0 0 120 100, facing LEFT, feet anchor (60,96)). |

### 0.2 Layout: the sea
- The **sea** is drawn by the renderer as a canvas band from the horizon `E.sea.y0` down to below the shore top (behind
  the ground layer), with gentle horizontal shimmer lines; per-mood colours from the RECIPE table `SEA` in render.js
  (`{ top, bottom, line }`). The far layer (icebergs, snowy mountains, a distant ice shelf) stands ON the horizon (its bottom
  edge = horizon; below it transparent). The mid layer = distant floating floes, small icebergs, an igloo on a floe and a
  tiny fishing hut — all sitting on the waterline, transparent elsewhere (so the canvas sea shows). The ground layer = the
  **snowy shore** in front (where Tutu sits), soft snow banks, a few pebbles, tiny tufts of arctic cotton grass, top 40 px
  is the snow edge meeting the water (with a thin ice rim).
- **Invariant (env artist checks it with node for 1556×720, 1180×820, 960×720, 852×393 (→1600×720-ish logical), 720×1556,
  720×1180, 720×960 and insets 0 / notch 47):** horizon y ≤ (highest floe top among the pads of a 5-drum and a 3-drum round)
  − 1.15 × item, and the sea covers every pad. Pads come from `TB.World.padsFor(layout, n)` after `world.setViewport(W,H,ins)`.
  The env artist owns `envLayout()` and the RECIPE constant tables at the top of `render.js` (incl. `SEA`, `E.sea`) to make
  that true; the lead draws the sea from them.
- Drums never cover Tutu; the garland stays below the bubble (as before).

### 0.3 Tutu the penguin (character artist A)
A small round penguin (≈ a toddler-sized emperor chick body shape but with an adult **Adélie-like** look): back/head **slate
navy `#34405E`** (shade `#252E47`, outline `#1C2338`), white belly `#FBFCFF` (shade `#DDE5F0`), big round eyes with white
eye-rings and catch-lights, rosy cheeks `#F4A9B0`, a small **muted peach beak `#F2B48A`** (dark `#C98A5E`) and peach feet,
flipper-wings holding two **drumsticks** (wood `#D9B48A`, cream tips `#FFF6E6`), a soft **knitted scarf in pale lilac-grey
`#CFC8E4` with white stripes** (never an answer colour). Frames (0 0 300 300, feet anchor (150, 292), identical body, facing
RIGHT, 3/4 view, eyes on the child): `tutu_{idle,blink,talk,happy,cheer,think,oops,wave,point,dance,beat}.svg`, title pose
`tutu_full_wave.svg` (waving a stick beside a small ice drum on a floe). Write `docs/art/tutu_bbox.json`, `tutu_hand.json`.
`icon.svg` (0 0 512 512, full bleed, opaque, no text): Tutu drumming on a red ice drum on a floe, pale arctic sky, sea.

### 0.4 Weather (mechanics engineer) — sunny → breezy → rain → rainbow
Port the proven weather from `../../monkey-rain-garden/game/js/weather.js` (same four moods) into the cloud-drums
`TB.Weather` API. Sky (top → bottom): sunny `#8FD3F5 → #E6F7FF`; breezy `#A9C9E6 → #EAF2FA` (paler, a few faster clouds);
rain `#8C9DB4 → #C9D4E2` (grey, soft), rainbow `#9FD8F2 → #F1FAFF` (fresh, `rainbowA` up to 0.75 after the rain).
`ambient` adds `wind 0..1` (breezy 0.9, rain 0.4, else 0.15), `rain 0..1` (rain chapter 1), `rainbowA 0..1`, keeps
`light` (sunny 1, breezy 0.95, rain 0.78, rainbow 1), `fire` (→ 0.2 constant, unused), `moonA 0`, `starsA 0`, sun alpha
lower in rain. Particles (sprite names = files in `particles/`): sunny `glint` (sun sparkles on the snow) + `mote`;
breezy `drift` (wind-blown snow puffs, fast horizontal) + `flake`; rain `drop` (a streak, drawn rotated by the wind; size
≈ 18–28) + `splash` (on the shore line and the sea at random x, small); rainbow `sparkle` + `flake` (slow). Bursts as before
(`stars, sparkle, notes, confetti, dust (snow puff), dots`, kind `splash` new: water droplets). Cap 120.

### 0.5 World (mechanics engineer)
- Per drum add `rip` 0..1 (set to 1 when the drum lands back on its floe or when the floe takes a strike; decays linearly in
  `CONFIG.ripT` 1.2 s; interpolated `_prip`) and keep `dent` (floe dip; spring as before but tuned to read as floating:
  ω ≈ 7, ζ ≈ 0.22, so the floe bobs 2–3 times) — event `splash {id, x, y}` on landing (main plays a splash, weather bursts
  `splash`). The idle bob of floes: ±3 px with a slow tilt (±0.03 rad, `floeTilt`) — the drum rides on it.
- The garland sways with `weather.ambient.wind` (world reads it via `world.setWind(w)` called by main every frame; lanterns
  swing amplitude × (1 + 2 wind)).
- Content: `TB.ANIMALS` as §0.1. Everything else as cloud drums.

### 0.6 Voice (voice & input engineer)
Helper **Tutu** (EN "Tutu"; VI "Cánh Cụt Tutu" in titles, "Tutu" in lines, bubble "Tutu"), a cheerful little penguin:
pitch ≈ 1.2, rate ≈ 0.9. Drum = "drum"/"trống". Logo EN "Tutu's" / "Ice Band", VI "Cánh Cụt Tutu" / "Ban Nhạc Băng".
Weather lines: "Sunny day on the ice!" / "Nắng đẹp trên băng rồi!", "Whoosh! A breezy day!" / "Vù vù! Gió thổi rồi!",
"Pitter-patter — a little rain!" / "Tí tách — mưa rơi rồi!", "Look, a rainbow!" / "Nhìn kìa, cầu vồng!". Surprises: "A baby
seal!" / "Bạn hải cẩu con kìa!", "A puffin came to sing!" / "Chim hải âu cổ rụt đến hát kìa!" (VI may use "chim
puffin" — choose what a Vietnamese 4-year-old understands: "chú chim mỏ màu"), "Sparkly snowflakes!" / "Bông tuyết lấp
lánh!". Animals (VI): "bạn hải cẩu", "bạn hải mã", "bạn cú tuyết", "bạn sói", "bạn gấu trắng", "bạn cáo tuyết".
Every arctic/penguin wording replaces cloud/puppy/sky wording; no "Bibi", "cloud", "cún", "mây" left in lines.

---

# (Inherited) Bibi's Cloud Drums contract — read with §0 in mind

Requirement: `../REQUIREMENT.md`. Namespace **`window.TB`**, storage prefix `cd:`. Classic `<script>` files, no build step,
node-safe at load (touch the DOM lazily). **The code base is a copy of `../../monkey-camp-chimes/`** (Kiki's Camp Chimes) with
`CC → TB`, `chime → drum`, `kiki → tutu`, `hedgehog → lamb` already replaced mechanically (so comments, i18n text and art still
talk about bells, beams, monkeys and campfires — that is what we are replacing). When a detail is missing here, keep doing
what the chime game does: read `../../monkey-camp-chimes/docs/DESIGN.md`, `MECHANICS.md`, `VOICE.md` (state machine, events,
judging "core vs rim", soft/assist/hint/idle, Talk time, chapter time limit, short rounds, prompt protection, test hooks).
**What changes is the world: hanging pendulum chimes → standing, bouncing cloud drums; counting → beating the big drum N times.**
Target: iPhone + iPad Safari first, portrait and landscape.

## 1. What changes versus Kiki's Camp Chimes
| Kiki's Camp Chimes | Tutu's Cloud Drums |
|---|---|
| chimes hang on cords from a log beam and swing (pendulum) | **drums stand on little floating cloud cushions** across the middle band at staggered heights; a strike makes the drum **squash, hop up and land**, its **skin ripples**, the **cushion squishes**; a small tilt wobble away from the finger |
| counting: tap the string with N bells | ages ≤ 4: **beat mode** — ONE big drum + a number card (numeral + N dots); each beat lights a dot and is counted; the Nth beat completes the step. Age 5+: drums with N dots (choose) as before |
| lantern garland between two posts above the beam | a string of **star lanterns** across the sky (no posts), hung between two small clouds |
| campfire beside Kiki | a **cymbal on a stand** beside Tutu (decoration; crashes at the end of the song; tap = a soft crash, never progress, never a mistake) |
| Kiki the monkey | **Tutu**, an apricot puppy with floppy ears and two drumsticks, sitting on a cloud bottom-left |
| mountain campsite | **rainbow cloud land**: cloud hills, floating cloud islands, a faint rainbow, cloud cottages; morning → noon → sunset → starry night |
| hedgehog / songbird / fireflies | **cloud lamb** (tap → puffs up round, bounces) / **little bird** on the lantern string (tap → sings the last note) / night **twinkle stars** (tap → sparkle, zip off) — internal names stay `lamb`, `bird`, `fireflies` |
| song: one swipe strums a cascade | song: tap or swipe any drum → every drum bounces in a left→right wave (0.18 s apart), lanterns flash, then **cymbal crash** |
| chimes pulled up on their cords | drums **hop up and float away upward** (fade), cushions puff away |

## 2. Screen and layout
- Short side 720 logical px; landscape `H=720, W=clamp(round(720×aspect),960,1600)`; portrait `W=720, H=clamp(round(720/aspect),960,1600)`.
  Screen space = world space, y down. `ins` = safe-area insets (logical px). `hudKeep` boxes as before.
- `World.setViewport(W, H, ins)` computes `layout` (fields the renderer reads):
  ```
  layout = { W, H, ins, portrait, tall, phone, groundY, bubble, hud, hitPad,
    tutu:   { x, y (FEET), h, w },  tutuBox     // as Kiki (landscape x = ins.left + 118, h 230; portrait x = ins.left + 104, h 200)
    cymbal: { x, y (stand foot on the ground), s, w, h }, cymbalBox   // where the fire was (landscape tutu.x + 150; portrait right side)
    stage:  { x0, x1, y }     // the drum band: x range for pads; y = the mean cushion top
    pads:   [{ x, y }]        // per drum: cushion TOP centre (where the drum's bottom sits); n = drums of the round
    garland:{ x0, x1, y, sag }, lanterns: [{x, y}]   // star-lantern string across the top band, below the bubble
    band:   { x, y, w, h }    // the drum band box (assist / song presses anywhere in it)
    item:   112               // drum size (longest side) — ages ≤ 5: 112, 6+: 104; × 1.15 tall/phone if it fits
    cushion:{ w: 1.25 × item, h: 0.32 × item }
  }
  ```
- Landscape: garland y = bubble bottom + 46 (sag 22); pads between `x0 = ins.left + 250` and `x1 = W − ins.right − 40`, base
  cushion top `y ≈ groundY − 150` (so drum tops sit well below the lanterns: notes have room to fly), staggered heights
  (deterministic per round, ±28 px, neighbours differ ≥ 24 px). Portrait: x0 = ins.left + 36, x1 = W − ins.right − 36, the drum
  band sits in the middle third above Tutu's head (lowest drum body ≥ 40 px above Tutu's head top, cushion bottom ≥ 40 px above
  the ground); when 4–5 drums do not fit side by side use the zig-zag (alternate pads high / low by ≈ 1.05 × item) as the
  chime game did for cords. Tall portrait: items × 1.15 and the band moves down so drags/taps stay short.
- Beat mode: the single big drum (`size = item × 1.45`) stands on the pad nearest the stage centre; the **number card**
  (`w.card = {x, y, n, lit, pop, flash}`) floats above it: card centre y = drum top − 70 (never above garland y + 60).
- **Hit test:** circle at the body centre (current, bounced position) r = 0.6 × size + hitPad (14; phones/tall: so the hit
  diameter ≥ 184 logical ≈ 100 css px) + the cushion box under it; nearest centre wins. Core r = 0.42 × size + 8 (judged at once);
  rim = brush + defer, exactly as the chimes (`fairSwipe`). Tutu box → `pokeTutu`; cymbal box → `cymbalTap`. Surprises after drums.

## 3. Art style guide (ALL artists)
- **Original only.** Web search for reference only; never copy a known character/brand (no Bluey, no Paw Patrol, no Snoopy,
  no Care Bears clouds, no Rainbow Brite, no Animal Crossing). Own design.
- Flat cartoon, chunky rounded shapes, big friendly eyes with white catch-light, rosy cheeks. Outline ≈ 4 px (at viewBox 256)
  in a darker tone of the fill (never pure black). One-step cel shading + one soft highlight upper-left.
- SVG: no `<text>`, no fonts, no scripts, no external refs, ≤ 1 light `feGaussianBlur`. `width`/`height` = viewBox.
- **Answer palette (exact hex, base/dark/light)** `TB.PALETTE`: red `#E84A4A/#A8282E/#F7A0A0`, blue `#3C8DE8/#1F5BA8/#A6CCF5`,
  yellow `#FFD23F/#C99A12/#FFEB9C`, green `#4CC26B/#2A8343/#A8E6B8`, orange `#FF9A2E/#C4650C/#FFCB8E`, purple `#8E44AD/#6840A8/#D2BDF3`,
  pink `#FF8FC0/#C9558A/#FFCCE2` (pink from age 5). Below age 5 never blue+purple, red+green, yellow+orange, green+orange,
  red+orange in one round.
- **Neutral drum parts (never an answer colour):** skin cream `#FFF6E6` (shade `#EADBC0`, line `#B89B72`); hoops/rims **silver-pearl**
  `#E4E6EE` / dark `#9AA0B4` / light `#FFFFFF`; tension cords cream `#F6EBD3`; neutral wood body (animal / dots / glyph / big
  drum) `#C99466` / dark `#8E5F3A` / light `#E9C29A`; brass for the cymbal `#D8B26A` / `#9C7838` / `#F3DFAE`.
- **Tutu** (`tutu`): a small round puppy, fur **warm apricot `#E7B07A`** (shade `#C98E57`, outline `#8A5A34`), cream muzzle and
  belly `#FBEBD3` (shade `#E8D2B2`), floppy ears darker `#B9784A`, a black-brown button nose `#4A3226`, big round eyes (`#2F2A3A`
  pupils, catch-lights), rosy cheeks `#F2A99A`, a short wagging tail, a **white sailor collar with slate trim `#5B6478`**. Holds
  two **drumsticks** (wood `#D9B48A`, cream ball tips `#FFF6E6`). Never wears an answer colour.
- **Rainbow cloud land** (calm and pastel so the drums pop; keep saturation well below the answer colours):
  far = big soft cloud mountains, floating cloud islands with tiny pastel trees, a **faint** rainbow (alpha ≤ 0.35, desaturated);
  mid = rounded cloud hills, little cloud cottages with round windows, pastel puffball trees; ground = a soft cloud floor
  (white-lavender `#F4F1FA` / shade `#DCD6EC`) with tiny star flowers. Moods (`morning | noon | sunset | night`):
  morning: sky `#FAD6E0 → #FFF1E4` (pink dawn), low sun left; noon: sky `#8FD0F4 → #E2F5FD`, sun high, puffy clouds;
  sunset: sky `#C98BC0 → #FFC9A0 → #FFE7C2`, sun low right, golden cloud rims; night: sky `#1F2550 → #44508A`, crescent moon,
  star field, cloud hills deep blue-lilac, cottage windows glowing warm.
  **Night readability:** drums are drawn un-tinted with a soft moonlight rim; only far/mid/ground carry the darkness.

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Tutu, surprise animals & icon — character artist A (`tools/art_tutu.py`, rewrite of the Kiki generator)
| File | viewBox | Notes |
|---|---|---|
| `characters/tutu_{idle,blink,talk,happy,cheer,think,oops,wave,point,dance,beat}.svg` | 0 0 300 300 | Tutu 3/4 view facing RIGHT (towards the drums), eyes on the child, sitting on the ground, **feet anchor (150, 292)**, identical body in every frame; idle holds both sticks; happy = big smile, tongue; cheer = both sticks up, eyes ^^; think = stick tip on chin; oops = "hmm?" head tilt (never sad); talk = mouth open; wave = paw waving high (sticks in the other paw); point = stick pointing up-right; dance = ears flying, one paw up, tail wag; **beat** = both sticks down in a strike (alternated with idle while drumming) |
| `characters/tutu_full_wave.svg` | 0 0 300 300 | title pose: waving with a stick, a small drum beside him (neutral wood drum) |
| `characters/lamb.svg`, `characters/lamb_ball.svg` | 0 0 160 120 | a fluffy cloud lamb (wool white-lilac `#F4F1FA` with lilac shade `#D9D2EC`, face/legs soft grey `#8C8AA0`), facing RIGHT, bottom anchor (80, 116); ball = puffed up into a round woolly ball, tiny face peeking |
| `characters/bird.svg`, `characters/bird_sing.svg` | 0 0 120 100 | a small round bird (soft grey-blue `#A9B4C2`, cream belly), facing LEFT, feet anchor (60, 96); sing = beak open, head up, 2 tiny song lines |
| `ui/star.svg`, `ui/star_empty.svg` | 0 0 64 64 | keep |
| `icon.svg` | 0 0 512 512 | Tutu drumming on a red cloud drum on a cloud, pastel rainbow sky, full bleed, opaque, no text |
Also write `docs/art/tutu_hand.json` (stick tips per frame) and `docs/art/tutu_bbox.json` like the Kiki generator did.

### 4.2 Drum art (canvas code) — character artist B: `game/js/drum_art.js` → `TB.DrumArt` (rewrite of the chime art)
Pure canvas, Path2D cached per thing+size, node-safe. **Anchor: origin = the BOTTOM CENTRE of the drum (where it sits on the
cushion), the body extends UP (−y); `size` = the longest side of the body.**
```
TB.DrumArt.drawDrum(ctx, thing, size, opt)
  // thing = { kind, color?, shape?, n?, animal?, text?, big? }
  // opt = { glow 0..1 (soft gold halo), ring 0..1 (just struck: rim flash + 2–3 expanding sound rings from the skin, decaying),
  //         dull 0|1 (a wrong strike: no flash, just the wobble), sq (vertical squash, 1 = rest; e.g. 0.82 on impact — width
  //         grows 1/√sq, bottom stays at the anchor), skin 0..1 + skinPh rad (membrane ripple: the top skin ellipse bulges/dips
  //         with amplitude skin × 0.06 size and concentric ripple lines), dim 0..1, night 0..1 (moonlight rim, never darkens
  //         the body), pop 0..1 (scale for appear/leave), count -1|0..n (dots drum: first `count` dots get a white ring),
  //         sing 0..1 (animal mouth open) }
  //  kind 'drum'   : a tom drum — cylinder body in thing.color (base/dark/light), the cream skin top seen in perspective
  //                  (ellipse ≈ 0.28 × width tall), silver-pearl hoops top & bottom, cream zig-zag tension cords; w ≈ size,
  //                  h ≈ 0.86 × size
  //  kind 'shape'  : a cream-bodied drum (#FFF6E6 body, silver hoops) with a BIG shape emblem in thing.color on the front
  //                  (TB.SHAPES = circle, square, triangle, star, heart, rect, diamond, oval; emblem ≥ 55 % of the front height;
  //                  outlines in the colour's dark tone); shapes must be unmistakable at 112 px
  //  kind 'big'    : the big bass drum for beat mode: neutral wood body with a gold star emblem, deeper (h ≈ 0.95 × size),
  //                  a little stand of two legs; its skin ripples strongly
  //  kind 'dots'   : a wood drum with thing.n (1–12) red #E84A4A dots on a cream front panel, ten-frame-ish grid, countable
  //  kind 'animal' : thing.animal (TB.ANIMALS = cow, duck, cat, pig, frog, sheep, hen, mouse) PEEKING over a small wood drum:
  //                  head + two paws/wings resting on the rim, in its natural colours (not answer-saturated), white sticker
  //                  outline 5 px; the total (animal + drum) fits size; opt.sing opens the mouth wide + 2 little song lines
  //  kind 'glyph'  : a wood drum with a cream front panel and a chunky letter / number thing.text (1–2 chars) in thing.color or
  //                  `#5B6B9A`; font '900 …px ui-rounded, "Arial Rounded MT Bold", Nunito, "Arial Black", system-ui'
TB.DrumArt.bodyBox(thing, size) → { w, h, cy }    // visible box; cy = body centre offset from the anchor (NEGATIVE: above)
TB.DrumArt.drawCushion(ctx, x, y, w, opt)          // a floating cloud cushion, origin = its TOP centre (drum sits there);
                                                   //   opt { dent 0..1 (squish under a strike: top flattens/dips, sides bulge),
                                                   //   t (gentle puff wobble), night 0..1, alpha, pop 0..1 }; height ≈ 0.26 w,
                                                   //   a soft lilac underside shadow, white-lilac (never an answer colour)
TB.DrumArt.drawGarland(ctx, garland, lanterns, opt) // a thin silver string between two tiny clouds at garland.x0/x1 (sagging),
                                                   //   star lanterns lanterns[i] = {x, y, lit 0..1, color|null, swing, flash}:
                                                   //   unlit = pale cream star outline; lit = glowing star filled with the light
                                                   //   tone of the colour (gold when null), sparkle on flash. opt {t, night}
TB.DrumArt.drawCymbal(ctx, cym, opt)               // brass cymbal on a slim silver stand, origin = stand foot; opt { tilt rad
                                                   //   (swing after a crash), ring 0..1 (shimmer rings), night, t }
TB.DrumArt.drawCard(ctx, x, y, n, opt)             // beat-mode number card, origin = CENTRE: rounded cream card with a big numeral n
                                                   //   (1–5; up to 12 supported) and n dots under it; opt { lit (dots lit so far,
                                                   //   lit dots turn gold + bigger), pop 0..1, flash 0..1, size (card height, ≈ 150) }
TB.DrumArt.drawNote(ctx, x, y, size, opt)          // glowing music note (paths, no font), opt { color (answer key | null → gold), alpha, rot }
TB.DrumArt.drawIcon(ctx, thing, size)              // Talk-time / previews, origin = CENTRE: any drum thing (centred), plus
                                                   //   'number' {n} (big numeral + n dots), 'color' {color} (paint blob),
                                                   //   'size' {big} (a big or small drum), 'sound' {animal} (the animal's head)
TB.DrumArt.drawGhostHand(ctx, size, press)         // friendly pointing hand, origin = fingertip
TB.DrumArt.drawFirefly(ctx, x, y, r, glow)         // night surprise: a tiny 5-point twinkle star with a soft pale-gold glow `#FFF3B0`
```
Contact sheets (`tools/drum_sheet.js` → `docs/art/drum_*.png`): every kind × colour / shape / animal / n / glyph at 112 and 3×,
ring/skin/sq states, glow, count, on morning / noon / sunset / night backgrounds; cushion dents; garland 0/2/3 lit; cymbal; card.
`tests/unit/drum_art.test.js` (node, mock 2D context): every kind draws without throwing, bodyBox ≤ size and cy < 0, all
functions exist.

### 4.3 Environment — environment artist (`tools/art_env.js`, `tools/env_scenes.js`)
For `m ∈ morning|noon|sunset|night` (same file names as the chime game so `render.js` / `assets.js` keep working):
- `env/far_<m>.svg` (0 0 1200 720): cloud mountains, floating islands, faint rainbow arc (only morning/noon/sunset, faint),
  bottom-anchored, horizontally tileable (seam at 0/1200), transparent top. Sky colours in a comment `<!-- sky #top #bottom -->`.
- `env/mid_<m>.svg` (0 0 1200 300): cloud hills, 2 cloud cottages (night: warm windows), puffball trees; tileable.
- `env/ground_<m>.svg` (0 0 1200 260): the cloud floor with soft bumps and tiny star flowers; tileable; the top 40 px is the edge.
- `env/sun.svg`, `env/moon.svg` (0 0 200 200, no face), `env/cloud_a.svg`, `env/cloud_b.svg` (0 0 300 140), `env/rainbow.svg`
  (0 0 600 300, soft pastel arc for the celebration).
- Particles (0 0 32 32): `mist`, `mote`, `sparkle`, `star`, `ember` (→ a tiny pastel puff for sunset), `firefly`, `leaf` (→ a
  pastel petal for the noon breeze), `butterfly`, `confetti_a`, `confetti_b`, `dot`, `dust` (cloud puff), `note`.
- `tools/env_scenes.js` exports `RECIPE` (layer heights, sky colours, sun/moon positions per mood, tall ×1.36 rule, star density)
  + composed scenes at 1556×720, 960×720, 720×1556 per mood and a seam test into `docs/art/`. Update the RECIPE tables in
  `game/js/render.js` header (`SKY`, `GROUND_BOTTOM`, `SUN`, `MOON`, `CLOUDS`, `ENV`) to match — the env artist may edit ONLY
  those constant tables at the top of render.js.

## 5. Code architecture (`game/js/`)
| File | Owner |
|---|---|
| `rng.js`, `content.js`, `world.js`, `weather.js`, `bot.js` (+ `tests/unit/run.js`, `tests/sim/*`, `docs/MECHANICS.md`) | mechanics engineer |
| `i18n.js`, `voice.js`, `input.js` (+ `tests/unit/i18n_voice.test.js`, `docs/VOICE.md`) | voice & input engineer |
| `drum_art.js` (+ `tools/drum_sheet.js`, `tests/unit/drum_art.test.js`) | character artist B |
| `characters/*`, `icon.svg` (+ `tools/art_tutu.py`, `tools/tutu_sheet.js`) | character artist A |
| `env/*`, `particles/*` (+ `tools/art_env.js`, `tools/env_scenes.js`) | environment artist |
| `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `index.html`, `style.css`, `tests/e2e/*` | lead |

### 5.1 Content (`content.js`)
As the chime game, with these changes:
- `TB.ANIMALS = ['cow','duck','cat','pig','frog','sheep','hen','mouse']` (each has a sound word in both languages; Tutu is the
  dog, so no dog). Animal steps: `p.animals {animal}` — the prompt uses the animal's **sound** ("Who says moo? Tap the cow!").
- Thing kinds: `drum` (colours, size), `shape` (shapes, shapes5), `big` (beat mode), `dots`, `animal`, `glyph`.
- `count` at ages ≤ 4 = **beat mode**: `round.drums = [ { id, thing: {kind:'big', nameKind:'number'…}, target: true } ]`,
  steps `{ mode: 'beat', targets: [bigId], need: n, promptKey: 'p.beat', params: {n} }`. Warm-up round: 2 steps n = 1, 2. Later:
  3 steps (2 when short), distinct n ∈ 1–5, at least one n ≥ 3, never the same n twice in a row across rounds. Age 5+ `count` =
  `dots` drums (find) as before (prompt `p.count`). Age 3 never gets count.
- Notes: each step gets the next pentatonic note (the song climbs); in beat mode every beat plays the big drum's boom.

### 5.2 `TB.World`
Public API, states, phases, events, judging, soft/assist/hint/idle, Talk time, surprises timing: **unchanged from the chime game**
(see its MECHANICS.md) unless stated. Changes:
- `w.drums[] = { id, thing, note, target, padX, padY (cushion top incl. idle bob), x, y (drum ANCHOR = bottom centre = pad top −
  hop), cx, cy (body centre), size, state 'enter'|'stand'|'out'|'gone', done, ring, glow, dull, sq, skin, skinPh, tilt, dent
  (cushion squish 0..1), cushionPop 0..1, count -1..n, dim, pop, alpha, + _px _py _psq _ptilt _pdent _pskin }`. Remove the
  pendulum (`theta/omega/cord/L/spin/clap`) and the beam/posts/hooks.
- **Drum physics:** strike → `hop` velocity up (peak ≈ 22 px for a tap, 30 for a strong swipe, 14 for a brush), gravity 2600
  px/s², lands back on the cushion: on landing `sq` kick (spring ω ≈ 18, ζ ≈ 0.3, impact sq ≈ 0.8) + `dent` kick (cushion spring
  ω ≈ 12, ζ ≈ 0.35) + a little dust puff event (`land {id, x, y}`); at the strike itself `sq` dips first (0.86) — anticipation,
  then the hop. `skin` = 1 on strike, decays in ≈ 0.6 s, `skinPh` advances at ≈ 40 rad/s. `tilt` spring (ω ≈ 9, ζ ≈ 0.3) kicked
  ± 0.12 rad away from the finger's side. Idle: each cushion bobs (sin, ±3 px, period 2.6–3.4 s, per-drum phase) — the drum
  rides on it. Dull wrong strike: tilt wobble ×1.5, small hop, no ring flash.
- **enter** (≈ 1.2 s): cushions puff in (cushionPop 0 → 1 with overshoot, 0.1 s stagger), then drums fall from above the top edge
  onto them one by one 0.14 s apart (free fall, land squash + dent), event `drumIn {id, i, x, y}` on landing, then `ask`.
- **beat step** (`mode:'beat'`): `w.card` appears (pop) above the big drum at the ask. Each judged-or-not strike of the big drum
  ≥ `beatGap` 0.2 s after the last counted beat → `count {id, i (1-based), n, x, y}`, card.lit = i, card flash; faster strikes are
  brushes (they boom but do not count). The strike with i === need → `right {…, count:{n}}` → note → lantern → `stepDone` as
  usual; the card pops away after 0.6 s. No `wrong` is possible in a beat step. Idle 4 s after a partial count → `beatNudge {i, n}`
  (counts as an idle nudge, backoff as idle). Taps elsewhere = soft (counts toward hint/assist as usual).
- **song**: `songAsk`; the first press/swipe touching ANY drum (or `songWait` 4 s → auto) starts the wave: every drum in left →
  right order struck 0.18 s apart (beat mode: the big drum ×3 in rhythm, 0.3 s apart), `songNote {id, i, note, x, y}` each, each
  lantern flashes in turn, then `cymbal {x, y}` 0.25 s after the last note (w.cymbal.tilt kick + ring), `songDone {auto}` 0.6 s
  later. Tutu `beat`/`idle` alternate while the wave plays, `cheer` at the crash.
- **out** (≈ 0.9 s): drums hop up (one last bounce) and float upward off the top with a slight sway, fading (alpha), distractors
  first; cushions puff away (cushionPop → 0); event `drumsOut`.
- `w.cymbal = { tilt, ring, _ptilt }`; tapping the cymbal box → event `cymbalTap {x, y}`, a small tilt kick; not soft, not progress.
- `w.card = { x, y, n, lit, pop, flash, _ppop } | null`.
- Surprises: lamb trots along the ground line (as the hedgehog did), tap → `lambTap`: ball (puffed) → it bounces twice (roll →
  a hop) and un-puffs. Bird lands on the garland string at a free spot between lanterns (never on a drum); tap → `birdTap
  {note}`. Night `fireflies` = twinkle stars drifting down between drums; tap → `fireflyTap`.
- Test hooks: `drumHit(id)`, `tutuHit()`, `stageHit()` → `{x0, x1, y, band}` (replaces `beamHit`), `cymbalHit()`, `lambHit()`,
  `birdHit()`, `fireflyHit()`, `answer()` → `{drum}` | `{song:true}` (in beat mode `answer()` keeps returning the big drum until
  the count is done), `_drumMidY()`. Statics: `World.padsFor(L, n)` (replaces hooksFor), `World.lanternsFor`, `World.bodyBox`.

### 5.3 `TB.Weather` — unchanged API (setWeather 0..3 crossfade, ambient incl. `fire` → keep the field name but it now means
"warm glow strength" used for the night cottage windows/cymbal rim; particles: morning mist + motes, noon petals + butterflies,
sunset pastel puffs + golden motes, night twinkle motes; `burst(x, y, {kind})`, `setParty`). Update its colours to §3.

### 5.4 `TB.Bot` — as before; in beat mode taps the big drum `need` times with 0.35–0.7 s gaps (skill < 1: sometimes pauses
mid-count, sometimes taps fast twice under beatGap).

## 6. Voice, language
As the chime game §6 with helper **Tutu** (EN "Tutu", VI "Cún Tutu" in titles, "Tutu" in lines), a cheerful puppy: pitch ≈ 1.2,
rate ≈ 0.9. Drum = "drum" / "trống"; verb EN "boom/tap the … drum", VI "gõ trống …". Things (VI): "trống màu đỏ", shape drums
"trống hình tròn / hình vuông / hình tam giác / ngôi sao / trái tim / hình chữ nhật / hình thoi / hình bầu dục", the big drum "trống
to", dots "trống có {n} chấm", animals "con bò, con vịt, con mèo, con heo, con ếch, con cừu, con gà mái, con chuột" with sounds
EN moo, quack, meow, oink, ribbit, baa, cluck, squeak / VI "ò ó"… use the sounds Vietnamese kindergartens use: bò "ùm bò", vịt
"cạp cạp", mèo "meo meo", heo "ụt ịt", ếch "ộp ộp", cừu "be be", gà mái "cục tác", chuột "chít chít".
I18N API as before plus: `p.beat {n}` ("Beat the big drum {n} times!" / "Bé gõ trống to {n} cái nhé!"; n = 1 → "once" / "một
cái"), `beatNudge {i, n}` ("Two! One more!" / "Hai rồi! Thêm một cái nữa!"), `sayCount(lang, i)` (just the number word),
`sayCountRun(lang, n, 'beat')` ("One, two, three!"), animal right `sayRight` = the sound + name ("Moo! The cow!" / "Ùm bò! Con bò!"),
`song[]` ("Now play our song — tap the drums!"), `songShort[]`, `songDone[]` ("What a band!"), `cymbal.tap[]` (rare, short "Crash!"),
`surprise.lamb` ("A fluffy cloud lamb!"), `lamb.tap`, `surprise.bird`, `bird.tap`, `surprise.fireflies` ("Little stars came to
listen!"), `firefly.tap`, `weather.0..3` ("Good morning, cloud land!", "Sunny noon!", "Sunset clouds!", "Starry night!"), logo
"Tutu's" / "Cloud Drums", VI "Cún Tutu" / "Trống Mây".

## 7. Integration (lead) — title (Tutu waving with a stick beside 3 cloud drums, ▶ Play, star total, language toggle, hold-⚙),
settings with volume, HUD, bubble, pause with −/+, chapter banner, Talk time, session done (Tutu dances, all star lanterns lit,
rainbow, confetti). Audio: drum booms tuned to the drum's note (membrane: sine with a fast pitch drop + a short noise slap; big
drum deeper; shape/glyph/dots drums a brighter tom; animal drum = boom + a tiny synthesized animal "voice" chirp), brush softer,
wrong = muffled "bumpf", count booms, lantern twinkle, note whoosh, cymbal crash (filtered noise + shimmer), cushion "poof",
lamb bleat-ish squeak, bird tweet, star twinkle, ambience per mood (morning birds, noon breeze, sunset wind chime-y pads, night
crickets), music bed per mood (soft marimba/kalimba plucks), ducked under speech and during the song.

## 8. Performance — ≤ 5 drums, Path2D cached per thing+size, ≤ 120 particles; adaptive quality as before.
