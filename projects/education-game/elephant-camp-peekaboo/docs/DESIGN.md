# Nunu's Camp Peekaboo — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.CP`**, storage prefix `cp:`. Classic `<script>` files, no build step,
node-safe at load. Read §0 first; §B (the bakery spec this was forked from) still holds for anything §0 does not change
(motion numbers, events, render order); §1–§8 are older inherited notes.

## §0 Nunu's Camp Peekaboo — what changes (OVERRIDES everything below, including the bakery notes)

The code base is a fork of `../../puppy-bakery-peekaboo/` (Pudi's Peekaboo Bakery, 2026-12-05) with `PB → CP`,
`pudi → nunu`, `pb: → cp:` replaced mechanically. Everything below §0 (and anything in the code) that still talks about
the bakery, cookies, pots, cupcakes, the bell, the puppy, hedgehog or sparrow is what we are REPLACING. Internal names
stay (`drum`, `drums`, `cushion`, `lanterns`, `garland`, `cymbal`, `lamb`, `bird`, `fireflies`, `note`) — only what they
*are* changes. **§0 wins.**

### 0.1 The game in one paragraph
A mountain campsite in a meadow. Across the meadow are little **hiding holes**: burrows in grassy mounds, a hollow tree
stump, a hollow log, a rocky den. **Mole buddies** (round little moles in big knit beanies) and **forest friends** live
in the holes and play **peekaboo**: they peek over the rim (eyes first), pop up "boo!", look around, and duck back down a
few seconds later. Nunu the baby elephant camper asks "Peekaboo! Where's the mole in the RED hat?" — the child taps it
while it is up. Right → it **leaps out of its hole, somersaults**, lands back and ducks away happily, and a **glowing
paint star** flies up to the **camp bunting** (a rope of pennant flags strung across the top between two pine poles):
the next plain flag is painted in that colour with a little white star on it. Wrong → the friend giggles "hee-hee",
wiggles and ducks. Tapping a hole whose friend is hidden makes it peek up at once ("knock knock!") — never a mistake.
Round end → **peekaboo party**: tap any hole, every friend pops up in a wave and Nunu rings the **camp dinner triangle**
hanging from its little wooden tripod — "ting-a-ling!". Chapters = **seasons**: **spring → summer → autumn → winter**
(blossom petals; sunshine with butterflies and fireflies; falling orange leaves on the wind; gentle snow and snow caps).

**Why it feels different from yesterday (Tutu's Mushroom Band — mushrooms that always stand still on stumps):** the
things are not always there (a peekaboo rhythm: watch, wait, catch), the reward goes UP to a flag rope instead of a vine,
the layout is a meadow of holes in staggered rows on the ground (not stumps in a line), and the round-end instrument is
a triangle rung by the helper's trunk. Versus Pudi's Bakery (same family 14 days ago): outdoors, holes in the ground in a
meadow (no shelves), moles + forest friends, seasons, a different reward and finale.

### 0.2 Mapping (inherited name → what it is now)
| internal name | bakery | camp peekaboo |
|---|---|---|
| `drum` (w.drums[], thing) | peeker in a pot | a **peeker** sitting INSIDE a hole: mole buddy or forest animal |
| `cushion` (padX, padY, cushionPop, dent) | pot on a wall shelf | the **hole**. **pad = the centre of the hole's opening ellipse**. `dent` = the rim/mound squash-wobble 0..1 |
| `lanterns` / `garland` | cupcakes on a shelf | **pennant flags on the camp bunting rope** across the top band (`garland.sag` > 0 again: the rope hangs) |
| `note` | frosting dollop | a **glowing paint star** flying to the next flag |
| `cymbal` | service bell | a **camp dinner triangle** (steel) hanging from a little wooden tripod beside Nunu ("ting-a-ling!") |
| `lamb` | hedgehog | a **chipmunk** scurrying along the meadow's front edge (tap → it sits up and stuffs an acorn into its cheek: puffy cheeks; then scurries on) |
| `bird` | sparrow | a **bluebird** that lands on the bunting rope (tap → it sings) |
| `fireflies` | night twinkle stars | **fireflies** in the summer chapter (chapter 2) only (tap → sparkle and zip off) |
| moods | morning, noon, sunset, night | **`spring, summer, autumn, winter`** (index 0..3 = chapters 1..4); all daylight |

### 0.3 Things (what peeks out of the holes) — `CP.DrumArt.drawDrum(ctx, thing, size, opt)`
Anchor unchanged: origin = BOTTOM CENTRE of the thing, body extends UP; `size` = longest side. All peekers share one
**mole buddy** body for non-animal kinds: a round velvety mole (fur `#7A6A62` / dark `#4E423D` / light `#A3948B`), pink
star-nose-free simple round pink nose `#F29AA8`, tiny pink paws `#F6B9BF` resting on the rim, big friendly eyes with
catch-lights, rosy cheeks. The answer colour must DOMINATE the silhouette (≥ 45 % of the visible area).
- `kind 'drum'` (colours, size topic): a mole in a **big knit beanie in `CP.PALETTE[color]`** (base/dark/light; ribbed
  brim in dark, knit texture lines, a big fluffy pom-pom in light) PLUS a matching **knitted scarf** wrapped around its
  neck with two fringed ends. The beanie covers the top ≈ 45 % of the head. `thing.big` = big or small.
- `kind 'shape'`: a mole holding up in front of its body a big **painted wooden sign cut in that shape** (`CP.SHAPES`
  circle, square, triangle, star, heart, rect, diamond, oval) painted in `thing.color` with a pale wood edge; the
  mole's eyes + beanie-less head peek above the sign, paws gripping the sign edges. The silhouette of the sign must be
  unmistakable at 100 px and is ≥ 70 % of the item width.
- `kind 'dots'` (counting): a mole holding up a round **log slice** (tree-ring rings, bark edge `#8A6440`, face
  `#E9CFA0`) with **thing.n big acorns** on it (cap `#8A5A34` with criss-cross lines, nut `#C9893F`, highlight), dice-like
  1–6, tidy grid up to 12; acorns ≥ 13 % of size. The mole's eyes peek over the slice's top (2 eyes only, far above the
  acorns — nothing else round on the slice). `opt.count` k ≥ 0 → the first k acorns get a gold ring `#FFD23F` + glow.
- `kind 'animal'` (`CP.ANIMALS = ['owl','frog','duck','bear','mouse','wolf','bee','goat']`; Nunu is the elephant, the
  mole is the buddy): a baby forest friend — head + shoulders peeking, two paws/wings at the bottom 20 % resting on the
  rim when up, natural colours, a 4 px slate `#5B6B85` sticker outline. Owl brown/cream with ear tufts; frog green;
  duck mallard-ish (yellow duckling is fine); bear cub brown; mouse grey with big pink ears; wolf pup soft grey with
  cream muzzle (cute, never scary); bee round yellow-black with little wings and antennae; goat kid white/cream with tiny
  horns and a beard. `opt.sing` 0..1 opens the mouth + 2 sound lines.
- `kind 'glyph'` (ages 5+): the mole holds a round log slice with a chunky letter/number `thing.text` in `thing.color`
  or `#5B6B9A`.
- `kind 'big'`: keep drawing something sane — never generated.
- `opt.face`: `'idle'` (`opt.blink`, `opt.look`), `'peek'`, `'boo'`, `'giggle'`, `'yay'` — as in the bakery.
- Other opts as inherited (`glow`, `ring`, `dull`, `sq`, `skin` + `skinPh` jelly wobble, `dim`, `pop`, `count`, `sing`).

### 0.4 Holes — `CP.DrumArt.drawPot(ctx, x, y, w, opt)` and `drawCushion` (back + front)
Origin = the **centre of the hole's opening ellipse**. `w` = opening outer width = `layout.cushion.w` (= 1.3 × item).
Opening half-height `ry = 0.13 w`. Below the opening the hole's **front** extends down to `y + 0.45 w` (a grassy mound
front / stump body / log / rocks) and ends on the meadow with a soft shadow ellipse. `opt.kind` 0..3:
0 = **burrow in a grassy mound** (earthy rim `#8A6A4A` / dark `#5E4630`, grass tufts `#7FB069` / `#5E9150` on the mound,
a couple of tiny daisies); 1 = **hollow tree stump** (bark `#8E6A48` / `#654A32`, pale cut top `#E3C79B` with rings —
the hole is its dark hollow centre, a little mushroom at the base); 2 = **hollow log** lying sideways seen end-on (bark
ring + pale cut end, the dark round hole IS the opening, moss on top `#8DB36B`); 3 = **rocky den** (rounded grey stones
`#A7A4A0` / `#77746F` / light `#CFCCC6` around the opening, a fern). All neutral; never an answer colour, never
saturated. `opt.season` 0..3: spring adds 2 tiny blossoms, autumn a fallen orange-brown leaf (desaturated, not the
answer orange), **winter a soft snow cap** (`#F7FAFF` / shade `#D6E0EE`) on the mound/stump/log/rocks.
- `opt.part = 'back'`: the back half of the rim + the dark **inside** of the opening (`#3A2C22` → `#1F1712` gradient).
  Drawn BEFORE the peeker.
- `opt.part = 'front'`: the front half of the rim + everything below it. It must fully cover everything below the front
  rim arc (the renderer clips the peeker at `y + ry`). Drawn AFTER the peeker.
- `opt.dent`, `opt.tilt`, `opt.pop`, `opt.alpha`, `opt.glow` (soft gold rim glow), `opt.sparkle` (done holes) as inherited.

### 0.5 Bunting, paint star, triangle, fireflies, icons — the rest of `CP.DrumArt`
- `drawGarland(ctx, garland, lanterns, opt)`: a **rope** (twisted, `#C9A878` / `#8E7048`) from `(garland.x0, garland.y)`
  to `(garland.x1, garland.y)` hanging in a catenary with `garland.sag`, tied at both ends to the tops of two thin
  **pine-pole posts** (drawn only if the ends are on screen; poles go down off the top band toward the meadow back, thin
  so they don't clutter). Each lantern = a **pennant flag** hanging from the rope at `(x, y)` (= its top centre on the
  rope), ≈ 46 px wide × 56 px tall triangle with slightly rounded corners, fabric `#F4ECDC` / edge `#D9CBB0` when plain.
  `lit` 0..1: 0 → 0.5 the flag fills with colour from the top (a wipe), 0.5 → 1 a small **white star** stamps on with a
  pop; colour = `lantern.color` base with a dark-tone stitch edge (null → warm gold `#F2C14E`). `swing` = rotation about
  the top (flags flutter gently with wind), `flash` 0..1 → sparkles. `opt.t`, `opt.wind`.
- `drawNote(ctx, x, y, size, {color, alpha, rot})`: a **glowing paint star** (5-point, rounded, in the colour's base
  with a light core; null → gold) with 2 tiny sparkles; centred.
- `drawCymbal(ctx, cym, opt)`: the **camp dinner triangle**: a little wooden tripod of three branches lashed at the top,
  a steel triangle (`#C8CDD4` / `#8C939E` / light `#F1F4F8`) hanging on a short string, a striker rod hanging beside it;
  origin = tripod bottom centre; fits `120·s × 140·s`. `opt.tilt` swings the triangle (pendulum about the string top),
  `opt.ring` 0..1 = shimmer rings + 3 little "ting" lines; `opt.t`.
- `drawIcon(ctx, thing, size)` (Talk time): any thing; `'number' {n}` = a big numeral + n acorns; `'color' {color}` = a
  beanie in that colour; `'size' {big}` = a big or small mole buddy; `'sound' {animal}` = the head.
- `drawFirefly(ctx, x, y, r, glow)` = a tiny round firefly with a glowing yellow-green tail `#E9FF8A` and soft glow.
- `drawCard`, `drawGhostHand`: keep.

### 0.6 Nunu the baby elephant camper (character artist A, `tools/art_nunu.py`)
A small round baby elephant, **warm grey `#A9A2A8`** (shade `#8B848C`, outline `#5A5460`), big round ears with soft
pink insides `#F2B8C0`, a short curly trunk, tiny tusk-free mouth, big round eyes with catch-lights, rosy cheeks
`#F2A99A`, chubby legs with cream toenails `#F6EEDF`. Camp outfit: a **khaki bucket hat** (`#D8C49A` / shade `#B8A274`
/ line `#8A774E`) and a little **cream neckerchief with a brown wooden woggle** (`#F3E9D6`, toggle `#9B6E46`). Never
wears an answer colour. Frames (0 0 300 300, **feet anchor (150, 292)**, identical body, 3/4 view facing RIGHT, eyes on
the child, sitting): `nunu_{idle,blink,talk,happy,cheer,think,oops,wave,point,dance,beat}.svg` — idle; blink; talk =
mouth open; happy = big smile, trunk curled up; cheer = trunk up high trumpeting + front feet up, eyes ^^; think = trunk
tip on chin; oops = head tilt "hmm?" (never sad); wave = one front foot waving high; point = trunk pointing up-right;
dance = ears flapping out, one foot up; **beat = PEEKABOO: both big ears folded forward over the eyes** (one eye may
peek). Title pose `nunu_full_wave.svg`: waving with its trunk, beside a grassy burrow with a mole in a red beanie
peeking out. Surprises: `characters/chipmunk.svg`, `characters/chipmunk_cheeks.svg` (0 0 160 120, facing RIGHT,
bottom anchor (80,116); orange-brown `#B9824E` / dark `#7A5232` with cream belly `#F3E3CC` and the classic dark/cream
back stripes, bushy tail; cheeks = sitting up, holding an acorn, cheeks puffed round), `characters/bluebird.svg`,
`characters/bluebird_sing.svg` (0 0 120 100, facing LEFT, feet anchor (60,96); soft blue-grey back `#6F92C4`, rusty
peach chest `#E7A27A`, cream belly; sing = beak open, head up, 2 song lines). `ui/star*.svg` keep. `icon.svg` (0 0 512
512, full bleed, opaque, no text): Nunu in his bucket hat beside a grassy burrow with a mole in a red beanie popping out,
mountains + pines behind. Write `docs/art/nunu_bbox.json`, `docs/art/nunu_hand.json` (same keys as before).
**Delete** `characters/hedgehog*.svg`, `characters/sparrow*.svg` and every old `nunu_*.svg` gets overwritten.

### 0.7 Environment (environment artist) — the mountain campsite meadow
Moods `spring | summer | autumn | winter`, all daylight. Files `env/{far,mid,ground}_<mood>.svg` (sizes and anchoring
as inherited §4.3: far 0 0 1200 720, mid 0 0 1200 300, ground 0 0 1200 260; bottom-anchored, horizontally tileable,
transparent above their skyline). **No windows / panes / wall** any more: the sky is drawn full-width by the renderer
(gradient per mood from RECIPE + sun + clouds), as in an outdoor game. Port and adapt the mountain-campsite art of
`../../fox-camp-hide-seek/` (Pip's Camp Hide & Seek, spring → winter) and `../../koala-camp-digger/` — reuse their
generator ideas, but the layers must follow this game's anchoring.
- **far**: snowy-tipped mountains (more snow in winter), a far pine ridge, mood colours (spring fresh blue-green, summer
  deep green + warm, autumn amber/rust forests, winter white + blue-grey).
- **mid**: the campsite: two canvas tents (cream/olive, never answer-saturated), a campfire with logs and a little smoke
  (no fire in summer midday is fine — keep a calm fire), a canoe on a lake edge, pines and birches, a wooden sign; season
  dressing (spring blossom tree, summer full green, autumn orange-brown trees, winter snow on roofs/pines).
- **ground**: the **meadow** — the holes sit ON it. The top ≈ 40 px is the meadow's far edge (soft grass line), then
  calm low-contrast grass with a few flowers (spring/summer), leaves (autumn), smooth snow (winter). Calm and slightly
  yellower than the answer colours: the green answer beanie must stand out on it — keep grass desaturated
  (≈ `#9DBB7A` family), winter snow pale blue-white.
- The env artist owns the RECIPE tables + `envLayout()` + `_backdrop()` + `_cloud()` at the top of `render.js`: remove
  the window panes / wall fill; full sky gradient per mood (spring `#9FD3F2 → #E8F6F0`, summer `#6EC1F0 → #D8F1FA`,
  autumn `#F3C98F → #FBE9CF` warm hazy, winter `#B9CDE3 → #EEF3F8`), a sun (not in winter or pale in winter), clouds.
  The ground layer must reach high enough that every hole sits on meadow (the mechanics engineer reports the band;
  meadow top in screen space `layout.meadowTop` — coordinate with `CP.World.padsFor`).
- Particles (0 0 32 32, files in `particles/`): `petal` (pink blossom petal), `leaf` (autumn leaf — desaturated
  amber/brown), `flake` (snowflake), `butterfly`, `firefly`, `mote` (sun mote), `dust` (a puff of soil/grass bits for
  the leap), `sparkle`, `star`, `confetti_a/b`, `dot`, `note`; drop unused bakery ones (`mist` steam etc.) if weather no
  longer uses them.
- `tools/env_scenes.js`: composed scenes 1556×720, 960×720, 720×1556 per mood (+ holes placed from `CP.World.padsFor`)
  into `docs/art/`, and a seam test.

### 0.8 Layout (mechanics engineer)
- The holes stand **on the meadow** in **two staggered rows** (back row smaller ×0.9 and higher, front row lower; with
  ≤ 3 holes one row is fine, gently arced) — not on shelves. A pad is the hole opening centre; the hole front extends
  `0.45 w` + a shadow BELOW the pad (`layout.cushion = { w: 1.3 × item, h: 0.45 w + 14 }`), and an up peeker extends
  `≈ 0.84 × bodyH` ABOVE it. The leap apex must stay below the bunting (`garland.y + garland.sag + 64`) or clamp the leap.
  Holes never overlap each other, Nunu or the triangle; back-row peekers must not hide front-row ones' hit areas
  (front-row hit wins where they overlap; draw back row first).
- Expose `layout.meadowTop` (screen y where the meadow should begin; the renderer aligns the ground layer to it).
- `garland` = the bunting rope across the top band (respect safe areas and the HUD): `sag` ≈ 0.06 × span (≤ 70 px),
  lanterns are flag tops on the rope; `lanternBottom = rope y at x + 60`. The bluebird perches on the rope.
- `cymbal` = the triangle tripod on the meadow beside Nunu (Nunu bottom-left as before).
- Hit test per peeker as inherited (circle around the body + the hole box; nearest wins; ≥ 100 css px on iPhone).
- Counting at ages ≤ 4 = find mode with `dots` (moles holding n acorns 1–5; warm-up 2 moles n 1 and 2; later 3 moles,
  distinct n, no neighbours ±1 at age 3–4 when avoidable). Never beat mode.

### 0.9 Peekaboo motion — keep the bakery's tuned motion (DESIGN below, `docs/MECHANICS.md`)
Peek phase eyes-first, spring pop with overshoot, duck with anticipation, the rhythm table, the never-hidden rules for
the target, `peekTap` on hidden holes, the somersault leap and landing, the wrong giggle wiggle, enter/party/out — all
unchanged. Changes: the hole `dent` is a soft mound squash (grass tufts bounce); at the leap a **puff of soil and grass
bits** (`dust`) and in winter a puff of snow (`flake`); in autumn a leaf flutters off the hole rim. The paint star (`note`)
starts at the leap apex and flies in an arc to the next flag → `lantern` event (the flag fills, flutters and flashes).
- Weather: `CP.Weather` moods **spring / summer / autumn / winter**, all daylight (port the season weather of
  `../../fox-camp-hide-seek/game/js/weather.js` into the current `CP.Weather` API: `setWeather(i)` crossfade, `ambient`
  incl. `wind`, `light`, `snow`, `rain 0`, `rainbowA 0`, `night 0`). Particles: spring `petal` drifting + `butterfly`,
  summer `mote` + `butterfly` (and the world's `fireflies` surprise), autumn `leaf` on gusty wind (wind ≈ 0.5 with gusts:
  bunting flags flutter more), winter `flake` gentle snow. Bursts as inherited (`dust` = soil puff).
- Surprises: chapter 1 & 3 `lamb` = chipmunk, `bird` = bluebird; chapter 2 (summer) `fireflies` (rename
  `nightSurprise`/`nightLevel` semantics to "the summer chapter", level index 1); winter: chipmunk or bluebird.

### 0.10 Voice (voice & input engineer) — Nunu, a cheerful baby elephant camper
Helper **Nunu** (EN "Nunu"; VI "Voi Nunu" in titles, "Nunu" in lines), pitch ≈ 1.2, rate ≈ 0.9. Logo EN "Nunu's" /
"Camp Peekaboo", VI "Voi Nunu" / "Chơi Ú Òa Ở Trại". Things: EN "the mole in the red hat", "the mole with the star sign",
"the mole with 3 acorns", "the owl"; VI "bạn chuột chũi đội mũ đỏ", "bạn chuột chũi cầm biển hình ngôi sao", "bạn chuột
chũi có 3 quả sồi", "con cú". Peekaboo flavour everywhere: asks "Peekaboo! Where's the mole in the red hat?" / "Ú òa! Bạn
chuột chũi đội mũ đỏ đâu rồi?", "Who says hoo-hoo? Find the owl!" / "Ai kêu cú cú? Bé tìm con cú nhé!", count "Find the
mole with 3 acorns!" / "Bé tìm bạn chuột chũi có 3 quả sồi nhé!"; right "Peekaboo — you found it!" / "Ú òa! Bé tìm ra
rồi!" + name; wrong "Hee-hee! That's the mole in the blue hat. Where's the red one?" / "Hi hi! Đó là bạn đội mũ xanh dương.
Bạn đội mũ đỏ đâu nhỉ?"; `peekTap` "Knock knock!" / "Cốc cốc!"; party "Peekaboo party! Tap a hole!" / "Tiệc ú òa nào! Bé
chạm vào cái hang nhé!", party done "Ting-a-ling! Peekaboo, everybody!" / "Leng keng! Ú òa cả nhà!", triangle tap "Ting!"
/ "Leng keng!"; surprises "A chipmunk is filling its cheeks!" / "Bạn sóc chuột nhét đầy má kìa!", "A bluebird on the flags!"
/ "Chim xanh đậu trên dây cờ kìa!", "Fireflies! Tap them!" / "Đom đóm kìa! Bé chạm thử nhé!"; seasons "Spring at the
camp — flowers everywhere!" / "Mùa xuân ở trại — hoa nở khắp nơi!", "Summer! Sunny and warm!" / "Mùa hè rồi! Nắng ấm
quá!", "Autumn leaves are falling!" / "Mùa thu lá rơi kìa!", "Winter! Snow on the tents!" / "Mùa đông! Tuyết phủ trên lều
kìa!". Animal sounds: owl hoo-hoo / cú cú (hù hù), frog ribbit / ộp ộp, duck quack / cạp cạp, bear grr / gừ gừ, mouse
squeak / chít chít, wolf awoo / hú hú, bee buzz / vo ve, goat maa / be be (VI names: con cú, con ếch, con vịt, con gấu,
con chuột, con sói, con ong, con dê). Ban in i18n: bakery, cookie, cupcake, pot, frosting, puppy, bell, hedgehog,
sparrow, ice, drum, penguin (both languages: bánh, hũ, cún, nhím, chim sẻ...).

## §B Pudi's Peekaboo Bakery (the fork source; superseded by §0 where they differ)

### 0.1 The game in one paragraph
A cosy bakery kitchen. On the back wall hang little wooden shelves, each holding a **pot** (mixing bowl, cookie jar,
flour sack, ceramic crock). **Cookie buddies** (round iced cookies with cute faces) and **farm-animal friends** live in
the pots and play **peekaboo**: they peek over the rim (eyes first), pop up "boo!", look around, and duck back down a few
seconds later. Nunu the puppy baker asks "Peekaboo! Where's the RED cookie?" — the child taps it while it is up. Right →
it **leaps out of its pot, somersaults**, lands back and ducks away happily, and a **frosting dollop** flies to the
**cupcake display shelf** at the top: the next plain cupcake gets a swirl of frosting in that colour, sprinkles and a
cherry. Wrong → the friend giggles "hee-hee", wiggles and ducks. Tapping a pot whose friend is hidden makes it peek up at
once ("knock knock!") — never a mistake. Round end → **peekaboo party**: tap any pot, every friend pops up in a wave and
Nunu rings the brass **service bell** — "ding!". Chapters = time of day through the big bakery windows: **morning → noon
→ sunset → starry night** (the kitchen stays warmly lit at night).

### 0.2 Mapping (inherited name → what it is now)
| internal name | ice band | peekaboo bakery |
|---|---|---|
| `drum` (w.drums[], thing) | ice drum on a floe | a **peeker** sitting INSIDE a pot: cookie buddy or animal |
| `cushion` (padX, padY, cushionPop, dent) | ice floe | the **pot on its wall shelf**. **pad (padX, padY) = the centre of the pot's RIM ellipse** (was: floe top). `dent` = pot squash-wobble 0..1 |
| `lanterns` / `garland` | ice lanterns on a string | **cupcakes on a wooden display shelf** across the top band (`garland.sag = 0`: flat) |
| `note` | music note | a **frosting dollop** flying to the cupcake |
| `cymbal` | cymbal on a snow block | a **brass bakery service bell** on a little wooden crate on the counter beside Nunu ("ding!") |
| `lamb` | seal pup | a **little hedgehog** trundling along the counter (tap → curls into a spiky ball, rolls, uncurls) |
| `bird` | puffin on the lantern string | a **sparrow** that hops onto the cupcake shelf (tap → it sings the last note) |
| `fireflies` | glitter snowflakes | night chapter: **twinkle stars** drifting in from the window (tap → sparkle and zip off) |
| `card`, beat mode | big drum + number card | **unused** (counting at ages ≤ 4 uses chocolate-chip cookies: find-mode `dots`); keep the code, never generated |
| moods | sunny, breezy, rain, rainbow | **`morning, noon, sunset, night`** (index 0..3 = chapters 1..4), as in `../../puppy-cloud-drums/` |
| floe `rip`, `floeTilt`, `splash`, sea band | — | **removed** (keep fields = 0 if that is easier; no `splash` events; no sea) |

### 0.3 Things (what peeks out of the pots) — `CP.DrumArt.drawDrum(ctx, thing, size, opt)`
Anchor unchanged: origin = BOTTOM CENTRE of the thing, body extends UP; `size` = longest side.
- `kind 'drum'` (colours, size topic): a **round cookie buddy** — a thick round biscuit (biscuit `#D9A86C` / dark `#9C6A38`
  / light `#F0CF9A`, ≈ 8 % rim visible) covered by thick glossy **icing in `CP.PALETTE[color]`** (base/dark/light), a few
  white sprinkles, and a cute face on the icing (eyes with catch-lights, rosy cheeks, small mouth). w ≈ h ≈ size.
  `thing.big` true/false = big or small (the size factor is applied by the world, art just draws at `size`).
- `kind 'shape'`: a **cookie in that shape** (`CP.SHAPES` circle, square, triangle, star, heart, rect, diamond, oval),
  biscuit edge + icing in the colour, a small face; the silhouette must be unmistakable at 100 px (no face on tiny
  shapes' points; triangle/star/diamond big and sharp-ish with rounded corners).
- `kind 'dots'` (counting): a **plain round biscuit with thing.n big chocolate chips** (`#5A3420`, dark `#3A2014`,
  highlight `#8A5A3C`), dice-like for 1–6, a tidy grid up to 12; chips ≥ 13 % of size; only a tiny smile at the bottom
  edge (no eyes: nothing to miscount). `opt.count` k ≥ 0 → the first k chips get a gold ring (`#FFD23F` stroke) + glow.
- `kind 'animal'` (`CP.ANIMALS = ['cow','duck','cat','pig','frog','sheep','hen','mouse']`, Nunu is the dog): head +
  shoulders peeking, **two paws/wings at the bottom 20 % resting on the pot rim when up**, natural colours, a 4 px
  slate `#5B6B85` sticker outline so they read against the pots. `opt.sing` 0..1 opens the mouth + 2 sound lines.
  Reuse the farm animals of `../../puppy-cloud-drums/game/js/drum_art.js` (drop their little drum).
- `kind 'glyph'` (ages 5+): a round biscuit with a cream icing panel and a chunky letter/number `thing.text` in
  `thing.color` or `#5B6B9A`.
- `kind 'big'`: keep drawing something sane (a big plain cookie) — never generated.
- New `opt.face`: `'idle'` (default; `opt.blink` 0..1 closes the eyes; `opt.look` −1..1 moves the pupils sideways),
  `'peek'` (eyes wide, looking around), `'boo'` (big open happy mouth, eyebrows up), `'giggle'` (eyes `^^`, mouth wide
  smile, 2 tiny laugh lines), `'yay'` (eyes `^^`, open smile, sparkle). Animals map faces to their own eyes/mouth.
- Other opts as inherited: `glow`, `ring` (just tapped: a white-gold sparkle ring burst instead of sound rings), `dull`,
  `sq` (squash, bottom stays), `skin` + `skinPh` → now a **jelly wobble** (x-scale 1 + 0.07·skin·sin(skinPh), y inverse),
  `dim`, `pop`, `count`, `sing`, `night` (≈ 0, ignore).

### 0.4 Pots — `CP.DrumArt.drawPot(ctx, x, y, w, opt)` (new) and `drawCushion` (alias: draws back + front)
Origin = the **centre of the rim ellipse**. `w` = rim outer width = `layout.cushion.w` (= 1.3 × item). Rim ellipse
half-height `ry = 0.11 w`; pot body from the rim down to `y + 0.62 w`; the pot stands on a short **wooden wall shelf**
(board 1.2 w wide, 16 px thick, warm oak `#B88A5E` / dark `#7E5A3A` / light `#D9B48A`, top at `y + 0.62 w`, two little
curly brackets under it). `opt.kind` 0..3: 0 = cream ceramic **mixing bowl** (wide, `#F4ECDD` / `#D8CBB4` / line `#A8957A`,
one soft sage stripe `#B9C7B0`), 1 = glass-and-cream **cookie jar** (pale grey-blue glass `#E3E9EE`, cork-coloured rim band),
2 = burlap **flour sack** (rolled top `#E6D3B0` / `#BFA57E`, a little wheat stamp `#C9A86A`), 3 = speckled **stoneware
crock** (`#E9DCC8` / `#C7B396`, brown speckles). All neutral; never an answer colour, never saturated.
- `opt.part = 'back'`: the shelf + the back half of the rim + the dark **inside opening** (`#4A3A30` → `#2E241E` gradient
  ellipse). Drawn BEFORE the peeker.
- `opt.part = 'front'`: the pot body + the FRONT half of the rim (a lip band). It must fully cover everything below the
  front rim arc (the renderer clips the peeker at `y + ry`; the front part hides the rest). Drawn AFTER the peeker.
- `opt.dent` 0..1: squash-wobble (scaleY 1 − 0.08·dent, scaleX 1 + 0.05·dent about the pot bottom); `opt.tilt` rad small
  rock about the shelf; `opt.pop` 0..1.15 appear scale about the pot bottom; `opt.alpha`; `opt.glow` 0..1 (a soft gold
  rim glow, used for hints when the target is hidden); `opt.sparkle` 0..1 (a little star sparkle on the rim: done pots).
- `drawCushion(ctx, x, y, w, opt)` = back + front (for previews).

### 0.5 Cupcake shelf, frosting, bell, stars — the rest of `CP.DrumArt`
- `drawGarland(ctx, garland, lanterns, opt)`: a wooden display shelf board from `garland.x0` to `garland.x1` (oak as the
  pot shelves, 18 px thick, its top at `garland.y + 26`, small brackets at both ends and every ≈ 300 px, a scalloped
  cream paper trim `#FFF6E6` hanging from its front edge). Each lantern = a **cupcake** standing on the board, centred at
  `(x, y)`, ≈ 52 px tall: pleated paper wrapper (cream `#F6EBD3` with tan stripes `#E0CBA6`) + a plain cake dome
  `#E9C29A`. `lit` 0..1 = the frosting: 0 bare; 0 → 0.5 a frosting swirl drops in from 40 px above (scale 0.6 → 1); 0.5 →
  1 settles with a squish (sx 1.15 → 1) and **sprinkles + a cherry `#D64545`** pop on top at 1. Frosting colour = the
  lantern colour's light tone, swirl lines in its base tone (null → vanilla `#FFF1C9` / `#E8CF8E`). `swing` = a small
  wobble rotation about the cupcake bottom; `flash` 0..1 → sparkles. `opt.t`.
- `drawNote(ctx, x, y, size, {color, alpha, rot})`: a **frosting dollop** (a small swirl, light tone + base-tone lines,
  vanilla when null) with 2 tiny sparkles; centred.
- `drawCymbal(ctx, cym, opt)`: the **service bell** on a little upturned wooden crate; origin = crate bottom centre;
  must fit the box `120·s × 140·s`; brass dome `#D8B26A` / `#9C7838` / `#F3DFAE` on a dark wood base `#8E5F3A`, a plunger
  button on top. `opt.tilt` rocks the bell (not the crate); `opt.ring` 0..1 = shimmer rings + 3 little "ding" lines; `opt.t`.
- `drawCard` (unused, keep), `drawIcon(ctx, thing, size)` (Talk time: any thing; `'number' {n}` = a big numeral + n
  chips; `'color' {color}` = an icing blob; `'size' {big}` = a big or small cookie; `'sound' {animal}` = the head),
  `drawGhostHand` (keep), `drawFirefly(ctx, x, y, r, glow)` = a tiny 5-point **twinkle star** with a pale-gold glow `#FFF3B0`.

### 0.6 Nunu the puppy baker (character artist A, `tools/art_nunu.py`, based on Bibi's generator)
A small round puppy, **soft dove-grey fur `#BDB7C9`** (shade `#9E98AE`, outline `#5F5A70`), cream muzzle / belly / paws
`#FBF3E6` (shade `#E6D9C4`), long floppy ears darker `#8E889E`, black-brown button nose `#3E2E26`, big round eyes with
catch-lights, rosy cheeks `#F2A99A`, a **tall puffy white chef's hat** (`#FFFFFF` / shade `#E3E6EE` / line `#A9AFC2`) and a
**cream apron with slate piping `#5B6478`** and a small heart-shaped pocket (slate outline only). Holds a **wooden spoon**
(`#D9B48A` / `#9E7550`). Never wears an answer colour. Frames (0 0 300 300, **feet anchor (150, 292)**, identical body,
3/4 view facing RIGHT, eyes on the child, sitting): `nunu_{idle,blink,talk,happy,cheer,think,oops,wave,point,dance,beat}.svg`
— idle holds the spoon; happy = big smile, tongue; cheer = both paws + spoon up, eyes ^^; think = spoon on chin; oops =
head tilt "hmm?" (never sad); talk = mouth open; wave = free paw waving high; point = spoon pointing up-right; dance = ears
flying, one paw up, tail wag; **beat = PEEKABOO: both paws covering the eyes** (spoon in one paw, peeking between fingers
is fine). Title pose `nunu_full_wave.svg`: waving, beside a cream mixing bowl with a red cookie buddy peeking out.
Surprises: `characters/hedgehog.svg`, `characters/hedgehog_ball.svg` (0 0 160 120, facing RIGHT, bottom anchor (80,116);
soft brown spines `#9A7656` / `#6E5038`, cream face `#F3E3CC`, black-bead eyes; ball = curled into a round spiky ball, a
tiny nose peeking), `characters/sparrow.svg`, `characters/sparrow_sing.svg` (0 0 120 100, facing LEFT, feet anchor (60,96);
warm brown `#A57A55` / cream belly `#F1E4CF` / grey cap; sing = beak open, head up, 2 song lines). `ui/star*.svg` keep.
`icon.svg` (0 0 512 512, full bleed, opaque, no text): Nunu in his chef's hat beside a mixing bowl with a red cookie buddy
popping out, warm bakery wall + window. Write `docs/art/nunu_bbox.json`, `docs/art/nunu_hand.json`.
**Delete** (do not ship) the old `characters/seal*.svg`, `characters/puffin*.svg`.

### 0.7 Environment (environment artist) — the bakery kitchen
Moods `morning | noon | sunset | night`. Files `env/{far,mid,ground}_<mood>.svg`, sizes/anchoring as inherited §4.3.
- **far** (0 0 1200 720, tileable): the **back wall** — warm plaster with a tiled lower band, and **two big arched
  windows per tile whose glass panes are TRANSPARENT** (white-cream mullions, a sill with a pot of herbs). The renderer
  draws the sky + sun / moon / stars / clouds **only inside the panes** (clip from RECIPE `PANES`: pane rects in far-tile
  coordinates, repeated per tile) and fills everything above the far layer's top with the wall colour (`WALL[mood]` top
  → bottom). Inside the window bottoms (still in the far SVG, opaque) a low **town roofline** and tree tops in mood
  colours (night: lit windows). The env artist owns the RECIPE tables + `envLayout()` + `_backdrop()` + `_cloud()` at the
  top of `render.js` (and may delete `_sea`) and makes sure the sun (morning low-left, noon high, sunset low-right) and
  moon (night) are drawn inside a visible pane in every viewport (snap them to the nearest pane centre if needed).
- **mid** (0 0 1200 300, tileable, transparent above): a long **back counter / shelf line** with jars of sprinkles,
  bread loaves in baskets, a stand mixer, a rolling pin, hanging copper-free utensils (wood / steel), a brick **bread
  oven** with a warm glow (stronger at sunset/night), potted herbs. Calm, desaturated.
- **ground** (0 0 1200 260, tileable): the **front wooden counter** — butcher-block top (top 40 px = the counter edge)
  with a few flour dustings, a rolling pin, a tea towel; front panel in painted cream wood. Nunu and the bell stand on it.
- Moods: morning = pale peach-pink dawn sky, cool-warm wall light, low sun; noon = bright blue sky, clean warm wall,
  sunbeams; sunset = orange-pink sky, golden wall wash; **night = deep blue sky with moon + stars in the windows, but the
  kitchen is LAMP-LIT** (warm, only slightly dimmer, hanging pendant lamps glowing in the mid layer). The peekers are
  never darkened (pass `night 0` to the art). Wall colours stay calmer and yellower than the answer colours.
- Particles (0 0 32 32, names = files in `particles/`): keep the inherited set and make `dust` a **flour puff**, `mote`
  a warm dust mote, `mist` a **steam wisp**, `sparkle`, `star`, `confetti_a/b`, `dot`, `note`, `firefly`; drop the
  ice-only ones if unused by weather.js.
- `tools/env_scenes.js`: composed scenes 1556×720, 960×720, 720×1556 per mood (+ pots placed from
  `CP.World.padsFor`) into `docs/art/`, and a seam test.

### 0.8 Layout (mechanics engineer)
- Inherited band logic, but a pad is the pot **rim centre**: the pot body + shelf extend `0.62 w + 16` px (+ brackets ≈
  14) BELOW the pad (`layout.cushion = { w: 1.3 × item, h: 0.62 w + 30 }`), and an up peeker extends `≈ 0.84 × bodyH`
  ABOVE it (bottom 16 % stays in the pot). The leap apex (§0.9) must stay below the cupcake shelf's bottom
  (`garland.y + 44`) or else clamp the leap height. Pots never overlap each other (incl. shelves) or Nunu / the bell.
- `garland` = the cupcake shelf: `sag 0`; lanterns are cupcake centres (`y = garland.y`); `lanternBottom = garland.y + 44`.
  The sparrow perches on the board top between cupcakes.
- Hit test per peeker: circle at `(padX, padY − 0.32 × size)` with r = 0.62 × size + hitPad, plus the pot box — it
  covers the pot and the peeker whether up or down; nearest wins. Keep `layout.hitMin` / iPhone ≥ 100 css px rules.
- Counting at ages ≤ 4 = find mode with `dots` cookies (n 1–5; warm-up 2 cookies n 1 and 2; later 3 cookies, distinct
  n, no neighbours ±1 at age 3–4 when avoidable). Never beat mode.

### 0.9 Peekaboo motion (mechanics engineer, `world.js`) — the core feel
Per peeker new fields: `up` 0..≈1.12 (+`_pup`; 0 hidden, 1 fully up), `pk` state `'hidden'|'peek'|'rise'|'up'|'duck'|
'leap'`, `face`, `look` −1..1, `blink` 0..1, `spin` rad (+`_pspin`), `hop` (leap height). Anchor:
`x = padX`, `y = padY + (1 − up) × hideDepth + 0.16 × bodyH − hop` with `hideDepth = 0.84 × bodyH + 10` (so at up 0 the
whole body is under the clip line `padY + ry`). `cx, cy` = body centre (for hit/hint).
- **Peek-up** (from hidden): *peek* phase — up eases to 0.36 in 0.18 s (eyes over the rim), face `'peek'`, look left /
  right for `peekHold` 0.35 s; then *pop* — a spring to 1 (ω 16, ζ 0.32 → overshoot ≈ 1.1), stretch sq 1.12 while
  rising fast, a squash 0.9 at the overshoot turn, the pot `dent` kicked to 0.5 (spring ω 14, ζ 0.3), face `'boo'` for
  0.6 s then `'idle'`; event **`peekUp {id, x, y, quick}`** at the pop. *Quick* peek-up (at an ask, after a tap on a
  hidden pot, in the party wave): no peek phase.
- **Up**: bob ±2 px (per-peeker phase), look around (`look` glides to a new random target every 1–2.5 s), blink every
  2–4 s, jelly wobble small.
- **Duck**: anticipation (stretch sq 1.08, up +0.04, 0.07 s), then up → 0 in 0.2 s (ease-in), the pot dent kicked 0.35;
  event **`peekDown {id, x, y}`**; then `'hidden'`.
- **Rhythm** (`CONFIG.peek`): time up per age `upTime` {3: Infinity, 4: 5.0, 5: 4.0, 6: 3.4, 7: 3.0} s ± 20 %; hidden
  `downTime` 0.9–1.7 s; never more than `floor(n / 2)` peekers hidden at once (n ≥ 2: at least one up); the asked target
  is **up at every ask** (quick peek-up if needed) and never hidden longer than `targetDownMax` 1.2 s; **nobody ducks**
  in the first round of each chapter (warm-up), at age 3, while a finger is down on it, within 1.2 s after it was judged,
  while the step's hint / assist glow is on, or (for the target) after 2 misses in the step. Done peekers (already
  right) stay hidden; their pot gets `sparkle` 1.
- **Tap on a pot whose peeker is not up enough** (`up < tapUpMin 0.4`, not done): it quick-peeks up at once → event
  **`peekTap {id, x, y}`**, outcome `'peek'`; never judged, never a miss, never counts toward hint/assist. Tapping a done
  (hidden) pot → `'brush'` (a soft "tok", it does not come back).
- **Right**: face `'yay'`, ring 1; for `dots` the chip count run first (inherited, 0.5 s per chip, the cookie stays up);
  then the **leap**: anticipation squash 0.85 (0.08 s), hop with v for a peak of `leapPeak` = clamp(0.9 × size + 30,
  …, the shelf limit), a full forward **somersault** `spin` 0 → 2π (sign = toward the screen centre) during the flight,
  event **`leap {id, x, y}`** at take-off (main: flour puff + "boing"), lands back into the pot (`land {id, x, y, v}`, sq
  0.8, pot dent 1), then ducks after 0.45 s and stays hidden (done). The frosting dollop (`note`) starts at the leap apex
  and flies to the next cupcake (inherited arc, 0.7 s) → `lantern`.
- **Wrong**: face `'giggle'` for 1 s, a side wiggle (tilt spring kicked ±0.2 rad, ω 14, ζ 0.18: 3 visible shakes), jelly
  wobble 1, then it ducks after 0.7 s and stays hidden ≥ 1.5 s. Event `wrong` as inherited.
- **Enter**: pots pop in (`cushionPop`, back-out, 0.08 s stagger), then every peeker peeks up (with the peek phase)
  0.15 s apart → `drumIn` + `peekUp` each. The ask at max(1.2 s, last pop + 0.25 s).
- **Party** (inherited "song"): `songAsk` → the first press in the band / on any pot (or `songWait`) → a left → right wave
  0.16 s apart: every peeker (done ones too) quick-peeks up with a hop (peak 26) and face `'boo'` (`songNote` each, the
  cupcake above flashes in turn), then the **bell** (`cymbal` event, bell tilt + ring), Nunu `cheer`, `songDone`.
- **Out**: every peeker ducks (distractors first, 0.07 s apart), then the pots shrink away (`cushionPop` → 0). `drumsOut`.
- Nunu: `beat` (peekaboo paws over eyes) for 0.6 s at each ask's start and during the party wave, `happy` on right,
  `oops` on wrong, as inherited otherwise.
- Hint hand: aims at the target's body centre when up, else at its pot rim; the pot `glow` follows the target glow.
- Bot: taps the target when its `up ≥ 0.6`; when it is hidden, waits (skill < 1: sometimes taps hidden pots / wrong ones).
- Weather: port `../../puppy-cloud-drums/game/js/weather.js` (morning / noon / sunset / night, moon + stars at night, sun
  arc) into the current `CP.Weather` API; keep `ambient.wind` (constant ≈ 0.05 indoors), `rain` 0, `rainbowA` 0. Indoor
  particles: morning `mote` in sunbeams + `dust` (flour), noon `mist` (steam wisps rising slowly) + `mote`, sunset golden
  `mote` + `sparkle`, night `mote` (warm) + a few `star` twinkles near the top. Bursts as inherited (`dust` = flour puff).

### 0.10 Voice (voice & input engineer) — Nunu, a cheerful puppy baker
Helper **Nunu** (EN "Nunu"; VI "Cún Nunu" in titles, "Nunu" in lines), pitch ≈ 1.2, rate ≈ 0.9. Logo EN "Nunu's" /
"Peekaboo Bakery", VI "Tiệm Bánh Ú Òa" / "Của Cún Nunu". Things: EN "the red cookie", "the star cookie", "the cookie with
3 chocolate chips", "the cow"; VI "bánh quy màu đỏ", "bánh quy hình ngôi sao", "bánh quy có 3 hạt sô-cô-la", "con bò".
Peekaboo flavour everywhere: asks "Peekaboo! Where's the red cookie?" / "Ú òa! Bánh quy màu đỏ đâu rồi?", "Who says moo?
Find the cow!" / "Ai kêu ùm bò? Bé tìm con bò nhé!", count "Find the cookie with 3 chocolate chips!" / "Bé tìm bánh quy
có 3 hạt sô-cô-la nhé!"; right "Peekaboo — you found it!" / "Ú òa! Bé tìm ra rồi!" + name; wrong "Hee-hee! That's the
blue cookie. Where's the red one?" / "Hi hi! Đó là bánh quy màu xanh dương. Bánh quy màu đỏ đâu nhỉ?"; `peekTap` (rare,
≤ 1 in 4, short): "Knock knock!" / "Cốc cốc!", "Who's in there?" / "Ai ở trong đó?"; party `song[]` "Peekaboo party! Tap a
pot!" / "Tiệc ú òa nào! Bé chạm vào hũ nhé!", `songDone[]` "Ding! Peekaboo, everybody!" / "Reng! Ú òa cả nhà!", bell tap
"Ding!" / "Reng reng!"; surprises "A little hedgehog came for crumbs!" / "Bạn nhím nhỏ đến ăn vụn bánh kìa!", "A sparrow
on the cupcake shelf!" / "Chim sẻ đậu trên kệ bánh kìa!", "Twinkle stars came in the window!" / "Sao nhỏ bay vào cửa sổ
kìa!"; weather "Good morning, bakery!" / "Chào buổi sáng, tiệm bánh!", "Noon! The oven is nice and warm!" / "Trưa rồi! Lò
nướng ấm quá!", "Look, a pink sunset!" / "Nhìn kìa, hoàng hôn hồng!", "Starry night — last batch!" / "Trời đầy sao — mẻ
bánh cuối nào!". Remove every penguin / ice / drum / music wording from lines ("drum" → "cookie" or the friend's name).
Topic names: "Colours", "Shapes", "Count the chips", "Animal friends" / "Màu sắc", "Hình dạng", "Đếm hạt sô-cô-la",
"Bạn động vật" (keep the other ages' topics).

---

# (Inherited) Bibi's Cloud Drums contract — read with §0 in mind

Requirement: `../REQUIREMENT.md`. Namespace **`window.CP`**, storage prefix `cd:`. Classic `<script>` files, no build step,
node-safe at load (touch the DOM lazily). **The code base is a copy of `../../monkey-camp-chimes/`** (Kiki's Camp Chimes) with
`CC → CP`, `chime → drum`, `kiki → nunu`, `hedgehog → lamb` already replaced mechanically (so comments, i18n text and art still
talk about bells, beams, monkeys and campfires — that is what we are replacing). When a detail is missing here, keep doing
what the chime game does: read `../../monkey-camp-chimes/docs/DESIGN.md`, `MECHANICS.md`, `VOICE.md` (state machine, events,
judging "core vs rim", soft/assist/hint/idle, Talk time, chapter time limit, short rounds, prompt protection, test hooks).
**What changes is the world: hanging pendulum chimes → standing, bouncing cloud drums; counting → beating the big drum N times.**
Target: iPhone + iPad Safari first, portrait and landscape.

## 1. What changes versus Kiki's Camp Chimes
| Kiki's Camp Chimes | Nunu's Cloud Drums |
|---|---|
| chimes hang on cords from a log beam and swing (pendulum) | **drums stand on little floating cloud cushions** across the middle band at staggered heights; a strike makes the drum **squash, hop up and land**, its **skin ripples**, the **cushion squishes**; a small tilt wobble away from the finger |
| counting: tap the string with N bells | ages ≤ 4: **beat mode** — ONE big drum + a number card (numeral + N dots); each beat lights a dot and is counted; the Nth beat completes the step. Age 5+: drums with N dots (choose) as before |
| lantern garland between two posts above the beam | a string of **star lanterns** across the sky (no posts), hung between two small clouds |
| campfire beside Kiki | a **cymbal on a stand** beside Nunu (decoration; crashes at the end of the song; tap = a soft crash, never progress, never a mistake) |
| Kiki the monkey | **Nunu**, an apricot puppy with floppy ears and two drumsticks, sitting on a cloud bottom-left |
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
    nunu:   { x, y (FEET), h, w },  nunuBox     // as Kiki (landscape x = ins.left + 118, h 230; portrait x = ins.left + 104, h 200)
    cymbal: { x, y (stand foot on the ground), s, w, h }, cymbalBox   // where the fire was (landscape nunu.x + 150; portrait right side)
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
  band sits in the middle third above Nunu's head (lowest drum body ≥ 40 px above Nunu's head top, cushion bottom ≥ 40 px above
  the ground); when 4–5 drums do not fit side by side use the zig-zag (alternate pads high / low by ≈ 1.05 × item) as the
  chime game did for cords. Tall portrait: items × 1.15 and the band moves down so drags/taps stay short.
- Beat mode: the single big drum (`size = item × 1.45`) stands on the pad nearest the stage centre; the **number card**
  (`w.card = {x, y, n, lit, pop, flash}`) floats above it: card centre y = drum top − 70 (never above garland y + 60).
- **Hit test:** circle at the body centre (current, bounced position) r = 0.6 × size + hitPad (14; phones/tall: so the hit
  diameter ≥ 184 logical ≈ 100 css px) + the cushion box under it; nearest centre wins. Core r = 0.42 × size + 8 (judged at once);
  rim = brush + defer, exactly as the chimes (`fairSwipe`). Nunu box → `pokeNunu`; cymbal box → `cymbalTap`. Surprises after drums.

## 3. Art style guide (ALL artists)
- **Original only.** Web search for reference only; never copy a known character/brand (no Bluey, no Paw Patrol, no Snoopy,
  no Care Bears clouds, no Rainbow Brite, no Animal Crossing). Own design.
- Flat cartoon, chunky rounded shapes, big friendly eyes with white catch-light, rosy cheeks. Outline ≈ 4 px (at viewBox 256)
  in a darker tone of the fill (never pure black). One-step cel shading + one soft highlight upper-left.
- SVG: no `<text>`, no fonts, no scripts, no external refs, ≤ 1 light `feGaussianBlur`. `width`/`height` = viewBox.
- **Answer palette (exact hex, base/dark/light)** `CP.PALETTE`: red `#E84A4A/#A8282E/#F7A0A0`, blue `#3C8DE8/#1F5BA8/#A6CCF5`,
  yellow `#FFD23F/#C99A12/#FFEB9C`, green `#4CC26B/#2A8343/#A8E6B8`, orange `#FF9A2E/#C4650C/#FFCB8E`, purple `#8E44AD/#6840A8/#D2BDF3`,
  pink `#FF8FC0/#C9558A/#FFCCE2` (pink from age 5). Below age 5 never blue+purple, red+green, yellow+orange, green+orange,
  red+orange in one round.
- **Neutral drum parts (never an answer colour):** skin cream `#FFF6E6` (shade `#EADBC0`, line `#B89B72`); hoops/rims **silver-pearl**
  `#E4E6EE` / dark `#9AA0B4` / light `#FFFFFF`; tension cords cream `#F6EBD3`; neutral wood body (animal / dots / glyph / big
  drum) `#C99466` / dark `#8E5F3A` / light `#E9C29A`; brass for the cymbal `#D8B26A` / `#9C7838` / `#F3DFAE`.
- **Nunu** (`nunu`): a small round puppy, fur **warm apricot `#E7B07A`** (shade `#C98E57`, outline `#8A5A34`), cream muzzle and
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
### 4.1 Nunu, surprise animals & icon — character artist A (`tools/art_nunu.py`, rewrite of the Kiki generator)
| File | viewBox | Notes |
|---|---|---|
| `characters/nunu_{idle,blink,talk,happy,cheer,think,oops,wave,point,dance,beat}.svg` | 0 0 300 300 | Nunu 3/4 view facing RIGHT (towards the drums), eyes on the child, sitting on the ground, **feet anchor (150, 292)**, identical body in every frame; idle holds both sticks; happy = big smile, tongue; cheer = both sticks up, eyes ^^; think = stick tip on chin; oops = "hmm?" head tilt (never sad); talk = mouth open; wave = paw waving high (sticks in the other paw); point = stick pointing up-right; dance = ears flying, one paw up, tail wag; **beat** = both sticks down in a strike (alternated with idle while drumming) |
| `characters/nunu_full_wave.svg` | 0 0 300 300 | title pose: waving with a stick, a small drum beside him (neutral wood drum) |
| `characters/lamb.svg`, `characters/lamb_ball.svg` | 0 0 160 120 | a fluffy cloud lamb (wool white-lilac `#F4F1FA` with lilac shade `#D9D2EC`, face/legs soft grey `#8C8AA0`), facing RIGHT, bottom anchor (80, 116); ball = puffed up into a round woolly ball, tiny face peeking |
| `characters/bird.svg`, `characters/bird_sing.svg` | 0 0 120 100 | a small round bird (soft grey-blue `#A9B4C2`, cream belly), facing LEFT, feet anchor (60, 96); sing = beak open, head up, 2 tiny song lines |
| `ui/star.svg`, `ui/star_empty.svg` | 0 0 64 64 | keep |
| `icon.svg` | 0 0 512 512 | Nunu drumming on a red cloud drum on a cloud, pastel rainbow sky, full bleed, opaque, no text |
Also write `docs/art/nunu_hand.json` (stick tips per frame) and `docs/art/nunu_bbox.json` like the Kiki generator did.

### 4.2 Drum art (canvas code) — character artist B: `game/js/drum_art.js` → `CP.DrumArt` (rewrite of the chime art)
Pure canvas, Path2D cached per thing+size, node-safe. **Anchor: origin = the BOTTOM CENTRE of the drum (where it sits on the
cushion), the body extends UP (−y); `size` = the longest side of the body.**
```
CP.DrumArt.drawDrum(ctx, thing, size, opt)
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
  //                  (CP.SHAPES = circle, square, triangle, star, heart, rect, diamond, oval; emblem ≥ 55 % of the front height;
  //                  outlines in the colour's dark tone); shapes must be unmistakable at 112 px
  //  kind 'big'    : the big bass drum for beat mode: neutral wood body with a gold star emblem, deeper (h ≈ 0.95 × size),
  //                  a little stand of two legs; its skin ripples strongly
  //  kind 'dots'   : a wood drum with thing.n (1–12) red #E84A4A dots on a cream front panel, ten-frame-ish grid, countable
  //  kind 'animal' : thing.animal (CP.ANIMALS = cow, duck, cat, pig, frog, sheep, hen, mouse) PEEKING over a small wood drum:
  //                  head + two paws/wings resting on the rim, in its natural colours (not answer-saturated), white sticker
  //                  outline 5 px; the total (animal + drum) fits size; opt.sing opens the mouth wide + 2 little song lines
  //  kind 'glyph'  : a wood drum with a cream front panel and a chunky letter / number thing.text (1–2 chars) in thing.color or
  //                  `#5B6B9A`; font '900 …px ui-rounded, "Arial Rounded MT Bold", Nunito, "Arial Black", system-ui'
CP.DrumArt.bodyBox(thing, size) → { w, h, cy }    // visible box; cy = body centre offset from the anchor (NEGATIVE: above)
CP.DrumArt.drawCushion(ctx, x, y, w, opt)          // a floating cloud cushion, origin = its TOP centre (drum sits there);
                                                   //   opt { dent 0..1 (squish under a strike: top flattens/dips, sides bulge),
                                                   //   t (gentle puff wobble), night 0..1, alpha, pop 0..1 }; height ≈ 0.26 w,
                                                   //   a soft lilac underside shadow, white-lilac (never an answer colour)
CP.DrumArt.drawGarland(ctx, garland, lanterns, opt) // a thin silver string between two tiny clouds at garland.x0/x1 (sagging),
                                                   //   star lanterns lanterns[i] = {x, y, lit 0..1, color|null, swing, flash}:
                                                   //   unlit = pale cream star outline; lit = glowing star filled with the light
                                                   //   tone of the colour (gold when null), sparkle on flash. opt {t, night}
CP.DrumArt.drawCymbal(ctx, cym, opt)               // brass cymbal on a slim silver stand, origin = stand foot; opt { tilt rad
                                                   //   (swing after a crash), ring 0..1 (shimmer rings), night, t }
CP.DrumArt.drawCard(ctx, x, y, n, opt)             // beat-mode number card, origin = CENTRE: rounded cream card with a big numeral n
                                                   //   (1–5; up to 12 supported) and n dots under it; opt { lit (dots lit so far,
                                                   //   lit dots turn gold + bigger), pop 0..1, flash 0..1, size (card height, ≈ 150) }
CP.DrumArt.drawNote(ctx, x, y, size, opt)          // glowing music note (paths, no font), opt { color (answer key | null → gold), alpha, rot }
CP.DrumArt.drawIcon(ctx, thing, size)              // Talk-time / previews, origin = CENTRE: any drum thing (centred), plus
                                                   //   'number' {n} (big numeral + n dots), 'color' {color} (paint blob),
                                                   //   'size' {big} (a big or small drum), 'sound' {animal} (the animal's head)
CP.DrumArt.drawGhostHand(ctx, size, press)         // friendly pointing hand, origin = fingertip
CP.DrumArt.drawFirefly(ctx, x, y, r, glow)         // night surprise: a tiny 5-point twinkle star with a soft pale-gold glow `#FFF3B0`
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
| `characters/*`, `icon.svg` (+ `tools/art_nunu.py`, `tools/nunu_sheet.js`) | character artist A |
| `env/*`, `particles/*` (+ `tools/art_env.js`, `tools/env_scenes.js`) | environment artist |
| `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `index.html`, `style.css`, `tests/e2e/*` | lead |

### 5.1 Content (`content.js`)
As the chime game, with these changes:
- `CP.ANIMALS = ['cow','duck','cat','pig','frog','sheep','hen','mouse']` (each has a sound word in both languages; Nunu is the
  dog, so no dog). Animal steps: `p.animals {animal}` — the prompt uses the animal's **sound** ("Who says moo? Tap the cow!").
- Thing kinds: `drum` (colours, size), `shape` (shapes, shapes5), `big` (beat mode), `dots`, `animal`, `glyph`.
- `count` at ages ≤ 4 = **beat mode**: `round.drums = [ { id, thing: {kind:'big', nameKind:'number'…}, target: true } ]`,
  steps `{ mode: 'beat', targets: [bigId], need: n, promptKey: 'p.beat', params: {n} }`. Warm-up round: 2 steps n = 1, 2. Later:
  3 steps (2 when short), distinct n ∈ 1–5, at least one n ≥ 3, never the same n twice in a row across rounds. Age 5+ `count` =
  `dots` drums (find) as before (prompt `p.count`). Age 3 never gets count.
- Notes: each step gets the next pentatonic note (the song climbs); in beat mode every beat plays the big drum's boom.

### 5.2 `CP.World`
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
  later. Nunu `beat`/`idle` alternate while the wave plays, `cheer` at the crash.
- **out** (≈ 0.9 s): drums hop up (one last bounce) and float upward off the top with a slight sway, fading (alpha), distractors
  first; cushions puff away (cushionPop → 0); event `drumsOut`.
- `w.cymbal = { tilt, ring, _ptilt }`; tapping the cymbal box → event `cymbalTap {x, y}`, a small tilt kick; not soft, not progress.
- `w.card = { x, y, n, lit, pop, flash, _ppop } | null`.
- Surprises: lamb trots along the ground line (as the hedgehog did), tap → `lambTap`: ball (puffed) → it bounces twice (roll →
  a hop) and un-puffs. Bird lands on the garland string at a free spot between lanterns (never on a drum); tap → `birdTap
  {note}`. Night `fireflies` = twinkle stars drifting down between drums; tap → `fireflyTap`.
- Test hooks: `drumHit(id)`, `nunuHit()`, `stageHit()` → `{x0, x1, y, band}` (replaces `beamHit`), `cymbalHit()`, `lambHit()`,
  `birdHit()`, `fireflyHit()`, `answer()` → `{drum}` | `{song:true}` (in beat mode `answer()` keeps returning the big drum until
  the count is done), `_drumMidY()`. Statics: `World.padsFor(L, n)` (replaces hooksFor), `World.lanternsFor`, `World.bodyBox`.

### 5.3 `CP.Weather` — unchanged API (setWeather 0..3 crossfade, ambient incl. `fire` → keep the field name but it now means
"warm glow strength" used for the night cottage windows/cymbal rim; particles: morning mist + motes, noon petals + butterflies,
sunset pastel puffs + golden motes, night twinkle motes; `burst(x, y, {kind})`, `setParty`). Update its colours to §3.

### 5.4 `CP.Bot` — as before; in beat mode taps the big drum `need` times with 0.35–0.7 s gaps (skill < 1: sometimes pauses
mid-count, sometimes taps fast twice under beatGap).

## 6. Voice, language
As the chime game §6 with helper **Nunu** (EN "Nunu", VI "Cún Nunu" in titles, "Nunu" in lines), a cheerful puppy: pitch ≈ 1.2,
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
"Nunu's" / "Cloud Drums", VI "Cún Nunu" / "Trống Mây".

## 7. Integration (lead) — title (Nunu waving with a stick beside 3 cloud drums, ▶ Play, star total, language toggle, hold-⚙),
settings with volume, HUD, bubble, pause with −/+, chapter banner, Talk time, session done (Nunu dances, all star lanterns lit,
rainbow, confetti). Audio: drum booms tuned to the drum's note (membrane: sine with a fast pitch drop + a short noise slap; big
drum deeper; shape/glyph/dots drums a brighter tom; animal drum = boom + a tiny synthesized animal "voice" chirp), brush softer,
wrong = muffled "bumpf", count booms, lantern twinkle, note whoosh, cymbal crash (filtered noise + shimmer), cushion "poof",
lamb bleat-ish squeak, bird tweet, star twinkle, ambience per mood (morning birds, noon breeze, sunset wind chime-y pads, night
crickets), music bed per mood (soft marimba/kalimba plucks), ducked under speech and during the song.

## 8. Performance — ≤ 5 drums, Path2D cached per thing+size, ≤ 120 particles; adaptive quality as before.
