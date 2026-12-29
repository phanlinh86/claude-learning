# Coco's Oasis Dots — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.OD`**, storage prefix `od:`. This game is a **fork of
`../fox-mountain-stars/`** (Kiko's Star Camp, itself a fork of `../hedgehog-chalk-dots/`) with global renames already
applied: `KS → OD`, `ks: → od:`, `kiko → coco`, `Kiko → Coco`, `StarArt → SandArt`, `star_art.js → sand_art.js`,
`CAMP_ANIMALS → OASIS_ANIMALS`, mood ids `morning|noon|sunset|night → spring|summer|autumn|winter` (same order 0..3, env
files renamed `far_spring.svg` …). The old fox/star/camp art is still in place until each owner replaces it.
**§00 overrides everything below it**; §0 (the Kiko changes, where "Coco" still means the old fox Kiko) and §1–§8 stay the
baseline for APIs, fields, events and numbers. Read "star map" as "tile wall", "star-thread" as "water stream", "Glim the
firefly" as "Zip the dragonfly", "squirrel" as "jerboa", "owl" as "hoopoe". Internal ids stay (`w.chalk` = Zip, `w.bug` /
`bugTap` / `surprise.ladybug` = jerboa, `w.pigeon` / `pigeonTap` = hoopoe, `dust` = droplet sparkles, `w.sway` stays
but its amplitude is ~0 — a tile wall does not swing) so the engine and tests keep working.

## 00. What changes versus Kiko's Star Camp (THIS GAME)
| Kiko's Star Camp | Coco's Oasis Dots |
|---|---|
| Kiko the baby fox in a sage beanie | **Coco** (`coco`), a little puppy: cream fur `#FFF1DC` (shade `#E8D2B0`, outline `#6B4630`) with soft **cocoa patches** `#8A5A3C` (shade `#6E4329`) over one eye and on the back, long floppy cocoa ears, a round black-brown nose `#3A2A26` with a highlight, big eyes with catch-lights, pink cheeks `#F4A9A0`, a little pink tongue on happy/cheer, a wagging tail; a **wide-brim straw sun hat `#D9B26A`** (shade `#B58C46`, weave lines `#C49A52`) with a **dusty-teal band `#5E9C96`** (never an answer colour). 3/4 view facing RIGHT, feet anchor (150, 292), viewBox 0 0 300 300, same frame list (idle, blink, talk, happy, cheer, think, oops, wave, paint, point + full_wave). VI "Cún Coco" in titles, TTS VI says "Cô Cô". She. |
| indigo felt star map on two poles | **tile wall**: a panel of deep-teal glazed tiles `#1F4F5B` (tile grout lines `rgba(255,255,255,0.06)` on a ~64 px grid, very subtle glaze sheen bands `rgba(255,255,255,0.05)`), inside a **carved sandstone frame** (`#E3C08C` / shade `#C29A62` / light `#F2DCB0`, rounded corners, a low pointed-arch crest centred on the top rail with a small inset star-tile), standing on **two short sandstone pillars** down to the ground with a clay flower pot `#C9774A` at each foot (spring: pink/white blooms; summer: green leaves; autumn: dry grass; winter: a little lantern instead of flowers, `#FFD98A` glow). Winter: a warm lantern hangs from the arch crest + a soft glow on the panel. `opt.wipe` 0..1 = a **ripple rinse**: a soft light-aqua wave band `rgba(170,230,240,0.25)` with 2–3 curved ripple lines sweeps left→right (the old dots sparkle out). `w.sway` amplitude → ≤ 0.002 rad (mechanics). |
| star-button dots | **pebble dots** (`drawDot`, `DOT_R = 34`): a smooth round pebble disc with a pale-cream rim `#FFF3DA` (5 px), a small white glossy highlight top-left, label inside as before (colour discs answer-coloured with a glossy shine; shapes cream; numbers/letters cream bold font; animal sticker on a slate-teal disc `#2E5F6B` with white halo). `done` = a small shiny **water drop** (r 12, aqua `#BFEFF5` with white shine), `pen` = a brighter drop (r 14) with a pulsing ripple ring; future specks = tiny faint bubbles. `glow` halo warm white. |
| golden star-thread | **water stream** (`drawChalkLine` / `drawLiveLine`): soft outer glow `rgba(110,205,230,0.30)` width 18, mid `rgba(160,228,245,0.75)` width 9, core `#F0FCFF` width 4, round caps; a gentle **flow shimmer**: 2–3 short lighter dashes that travel along the stream from A to B with `opt.time` (period ≈ 1.6 s), plus 2–4 tiny droplet sparkles (deterministic from `seed`). `t` grows A→B with a tiny **splash crown** (3 droplets) at the growing tip while `t < 1`. Live finger line: the same at alpha 0.8 with a dotted tail. |
| Glim the firefly (`drawChalk`) | **Zip the dragonfly** (`SandArt.drawChalk(ctx, x, y, angle, opt)` keeps name and signature): a cute chubby dragonfly ~48 px long whose **head** is AT (x, y); big round friendly eyes (turquoise `#36B8C4` with white catch-lights), a short segmented body in turquoise→teal `#2C8C9A` with cream belly stripes, **four clear lilac-tinted wings** `rgba(220,215,255,0.55)` (outline `rgba(120,110,170,0.6)`) that blur/flicker with `opt.time` (fast); `angle` tilts it, `opt.press` squashes. At rest Zip hovers by Coco's paw. |
| star sparkles | **droplet sparkles** (`drawDust` → 4–6 tiny aqua-white droplets + one twinkle; `particles/dust.svg` → a soft aqua droplet sparkle) |
| squirrel on the top dowel | **jerboa** (`characters/jerboa.svg`, `characters/jerboa_jump.svg`, 0 0 120 100, centre anchor, facing RIGHT): a tiny sandy-beige desert jumping mouse `#D2B48C` (shade `#B08F66`, outline `#6E5236`) with cream belly, big round ears with pink insides, huge eyes, long tail with a white tuft — not an answer colour. It **hops** along the top rail of the frame in little bounces; tap → a big boing-hop with a somersault (`state 'fly'` = jump frame: legs stretched, tail streaming). |
| owl | **hoopoe** (`characters/hoopoe.svg`, `characters/hoopoe_happy.svg`, same viewBox/anchor as the owl files): a round friendly hoopoe, warm peach-cinnamon body `#E2A77A` (shade `#C2865A`), black-and-white barred wings, a **fan crest** (peach with black tips) that is folded in `hoopoe.svg` and **fanned open** in `hoopoe_happy.svg`, a long thin curved beak `#5A4636`. Glides in and perches; tap → "Hoop-hoop!" crest pop and a loop. |
| mountain campsite | **desert oasis** (`env/far|mid|ground_<mood>.svg`, same files/anchors): far = soft rolling golden dunes in 2–3 layers with a distant flat-topped mesa, heat-hazy; mid = an oasis: clusters of **date palms** (curved trunks, fronds), a turquoise **oasis pool** strip with reeds and lily pads, a striped desert tent (cream + dusty rose), a resting camel silhouette (calm, not an answer colour), a round stone well with a little roof, a few cacti and agaves; ground = warm sand `#EBD3A2`-ish with soft wind ripples, pebbles, little desert flowers, palm shadow pools — calm and yellower-paler than the answer yellow `#FFD23F`/orange. Seasons: **spring** (sky `#CDEBF0 → #FFF2D8`, blooming cacti and pink/white desert flowers, fresh green palms), **summer** (`#7CC6EE → #E3F4FB`, bright, a big sun, sun glints on the pool), **autumn** (`#F2B27E → #FFE6B8`, lilac top `#C6A0C8`, orange date clusters hanging under the fronds, dry tumbleweed tufts), **winter** (cool starry evening `#24305E → #5A6894`, a big moon, stars, a frosty white rim on the far dune tops, lit tent glow, warm lanterns by the well and tent, a calm dark-teal pool reflecting the moon). |
| camp pictures | **oasis pictures** (`parts` templates; ids = voice keys `pic.<id>`). Warm-ups (`minDots 3`, `warmUp: true`): `tent` (desert tent, glow — lit door), `pyramid` (replaces `mountain`: a sandstone pyramid with block lines, glow — a sun twinkle on the tip), `pennant` (keep, fly), `watermelon` (keep, hop). Others: `jeep` (replaces `camper`: a chunky little desert jeep with a spare wheel and roll bar, drive), `well` (replaces `cabin`: round stone well with a little wooden roof and a bucket, glow), `canoe` (keep, float), `sailboat` (keep, float), `balloon` (keep, float), `kite` (keep, fly), `lantern` (restyle: a Moroccan-style lantern with a domed top, glow panes, float), `cactus` (replaces `backpack`: a saguaro-style cactus with two arms and a pink flower, in a pot, glow), `fish` (keep, hop), `palm` (replaces `pine`: a date palm with a curved trunk, 5 fronds and a date cluster, glow), `campfire` (keep, glow), `jug` (replaces `mug`: a round clay water jug with a handle and a wavy band, glow). Remove mountain, camper, cabin, backpack, pine, mug from ORDER. |
| forest animals | **desert animals** `OASIS_ANIMALS = ['camel','fennec','lizard','tortoise','meerkat','frog','duck','bird']` (pictures.js, content.js, i18n.js) — `OD.Pictures.animalIcon(a)` draws all 8 (new: camel, fennec, lizard, tortoise, meerkat; keep frog, duck, bird). Clues: camel "Who has a hump?" (VI "Ai có cái bướu trên lưng?"), fennec "Who has super big ears?" (VI "Ai có đôi tai to thật to?"), lizard "Who loves to sunbathe on a warm rock?" (VI "Ai thích nằm phơi nắng trên tảng đá?"), tortoise "Who carries a house on its back?" (VI "Ai cõng nhà trên lưng?"), meerkat "Who stands up tall to look around?" (VI "Ai đứng thẳng lên để nhìn quanh?"), frog "Who says ribbit?", duck "Who says quack quack?", bird "Who says tweet tweet?". VI names: con lạc đà, con cáo sa mạc, con thằn lằn, con rùa, con cầy meerkat (TTS-friendly "con cầy mia-cát" is ok), con ếch, con vịt, con chim. |
| logo / title | EN "Coco's" / "Oasis Dots", title "Coco's Oasis Dots"; VI "Cún Coco" / "Nối Chấm Ốc Đảo", title "Cún Coco Nối Chấm Ốc Đảo". Title screen: Coco waving beside the tile wall with a finished water-stream palm, the oasis in autumn (golden). Home-screen name "Coco's Dots". |
| `icon.svg` | Coco in her straw hat with Zip hovering beside a small teal tile panel with a half-joined water-stream star; full-bleed golden oasis background (dunes + a palm); no text. |

Prompts say "pebble" instead of "star": "Red! Find the red pebble!" / "Màu đỏ! Bé tìm viên sỏi màu đỏ nhé!"; `p.seq`
"Start at one! Where is two?"; `enter[]` "A new tile wall! Let's join the pebbles!"; `weather.0..3` "Hello, spring
flowers!" / "Sunny summer at the oasis!" / "Breezy autumn — the dates are ripe!" / "Brrr, a cool starry winter night!";
`surprise.ladybug` → jerboa lines, `bug.tap` "Boing! A jerboa jump!"; `surprise.pigeon` → hoopoe lines, `pigeon.tap`
"Hoop-hoop!" / "Húp húp!". Audio (lead): stream = a soft **water trickle swish** (band-passed noise with a gentle
bubbling LFO), pebble "plip" (a pitched drop: sine 900→1500 Hz blip), dragonfly wing buzz (very soft) while drawing,
jerboa squeak + "boing", hoopoe "hoop-hoop-hoop", ambience = **desert breeze + palm rustle + little water ripples**
(spring: birds; summer: cicadas; autumn: stronger gusts; winter: crickets + a lantern flicker).
Weather particles (environment artist, `weather.js`): spring = petals + butterflies-ish motes, summer = sun glints +
heat-shimmer motes, autumn = drifting dry palm-leaf bits + sand wisps on gusts, winter = star twinkles + a few slow
snowflakes (no fireflies, no embers unless the campfire is drawn). Update `tests/unit/run.js` expectations to match.

## 0. (baseline) What changed in Kiko's Star Camp versus Tobi's Chalk Dots
| Tobi's Chalk Dots | Coco's Star Camp |
|---|---|
| Tobi the hedgehog, striped scarf, chalk | **Coco** (`coco`), a baby fox: fur cinnamon-rust `#B9653F` (shade `#93492B`, outline `#5E2E1D`) — darker and browner than the answer orange `#FF9A2E`, never orange-bright; cream muzzle/chest/tail tip `#F7E8D2` (shade `#E2CDB0`); dark-brown ear tips and socks `#5A3A2E`; big eyes with catch-lights, pink cheeks `#F4A9A0`; a **sage knitted beanie `#6FA39A`** (shade `#4F7F77`) with a cream pom-pom; big fluffy tail. 3/4 view facing RIGHT. Feet anchor (150, 292), viewBox 0 0 300 300, same frame list. VI titles "Cáo Coco", TTS VI "Ki Cô". |
| café chalkboard on an A-frame | **star map**: a deep-indigo felt banner `#28305C` (subtle felt grain, lighter specks `rgba(255,255,255,0.04)`), a hand-stitched cream border `#EDE3C8` (dashed running stitch 10 px inside the edge), a wooden dowel along top and bottom `#B9824F` / `#8C5A30` / `#D9A574` with round end knobs; it hangs from two rope loops off **two wooden poles** (legs → poles staked into the meadow, each with a guy-rope and a little peg). Night: a small warm lantern hangs on each pole (`#FFD98A` glow) + a soft glow on the banner. `opt.wipe` = a gentle **shake**: a soft lighter shimmer band sweeps left→right (the old stars twinkle out). |
| chalk dots | **star dots**: disc radius `DOT_R = 34`, a pale-cream rim `#FFF6DC` (5 px) with **5 tiny ray points** around it (a sparkly star-button), soft inner fill, label inside as before (colour discs answer-coloured with felt speckles; shapes cream; numbers/letters cream bold font; animal sticker on a slate-indigo disc `#3A4372` with white halo). `done` = a small cream **4-point twinkle star** (r 12), `pen` = a brighter twinkle (r 14) with a pulsing soft ring; future specks = tiny faint stars. `glow` halo warm white. |
| chalk line | **star-thread**: soft outer glow `rgba(255,232,160,0.30)` width 18, mid `rgba(255,240,190,0.65)` width 9, core `#FFF8E4` width 4, round caps; 3–5 tiny 4-point sparkles placed along it (deterministic from `seed`, twinkling with `opt.time`); `t` grows from A to B. Live finger line: the same at alpha 0.8 with a dotted tail. |
| chalk stick (`drawChalk`) | **Glim the firefly** (`SandArt.drawChalk(ctx, x, y, angle, opt)` keeps its name and signature): a round little firefly ~40 px long whose glowing tail-light is AT (x, y); soft yellow-green glow `rgba(220,255,140,0.55)`, cream-yellow abdomen `#F3F0A0`, dark-plum head/thorax `#4A3550` with big friendly eyes, two clear wings that flutter with `opt.time` (fast flap), `angle` tilts it, `opt.press` squashes. At rest Glim hovers by Coco's paw (grip point). |
| chalk dust | **star sparkles** (`drawDust` → a little puff of 4–6 gold-cream sparkles, `particles/dust.svg` → a soft cream sparkle) |
| ladybug on the frame | **squirrel** (`characters/squirrel.svg`, `characters/squirrel_jump.svg`, 0 0 120 100, centre anchor, facing RIGHT, warm grey-brown `#9C7458` with cream belly and a big curly tail — not an answer colour) scampers along the banner's top dowel; tap → it leaps a somersault loop (`state 'fly'` = jump frame) and lands back. |
| pigeon | **owl** (`characters/owl.svg`, `characters/owl_happy.svg`, same viewBox/anchor as the old pigeon files): a round sleepy tawny owl (`#A88B6A`, cream face disc, amber eyes) that glides in and perches; tap → "Hoo-hoo!" and a loop. Replace the pigeon art and its asset references (`assets.js`). |
| café street | **mountain campsite**: far = layered blue-violet mountain ridges with a snowy peak and mist bands; mid = pine and birch woods edge, a mountain lake strip with a little wooden jetty + canoe, two canvas tents (cream and sage) with bunting, a campfire ring with logs (fire lit at sunset/night, smoke curl), a wooden signpost; ground = a soft meadow `#A9CF8A`-ish (calm, yellower than the answer green `#4CC26B`) with a pale dirt path, small stones, clover, pine cones; at night: lit tent glow, lantern pools, the campfire. Moods morning (misty pastel `#CFE8EE → #FFF1D9`), noon (`#86C9EC → #DDF2FA`), sunset (`#F3A27E → #FFE0AE`, lilac top `#B190C6`), night (`#1D2550 → #3E4A7C`, stars, a big moon). |
| city pictures | **camping pictures** (`parts` templates, each with an `outline`, `name`, `vivid`, `alive`; ≥ 11 + 3 warm-ups): warm-ups (3-dot outline is the thing, `minDots 3`, `warmUp: true`): `tent` (glow — lights on inside), `mountain` (glow — snowcap twinkles), `pennant` (camp flag on a stick, fly). Others: `camper` (camper van, drive), `cabin` (log cabin, glow), `canoe` (float), `sailboat` (float, keep), `balloon` (float, keep), `kite` (fly, keep), `lantern` (float), `backpack` (hop), `fish` (hop), `pine` (pine tree with trunk, glow), `campfire` (glow), `mug` (camp mug with steam, glow). Remove the city-only ones from the `parts` ORDER (bus, taxi, firetruck, icecream, scooter, tram, shop, house, tree, partyhat, cone, pizza) — keep their code only if something else references it. Name keys for voice: exactly the ids above (`pic.tent`, `pic.mountain`, `pic.pennant`, `pic.camper`, `pic.cabin`, `pic.canoe`, `pic.sailboat`, `pic.balloon`, `pic.kite`, `pic.lantern`, `pic.backpack`, `pic.fish`, `pic.pine`, `pic.campfire`, `pic.mug`). |
| city animals | **forest animals** `OASIS_ANIMALS`: bear (bear cub), owl, deer (fawn), squirrel, rabbit, frog, duck, bird — `OD.Pictures.animalIcon(a)` must draw all 8 (add bear, owl, deer; keep the others). Clues: bear "Who loves honey?", owl "Who says hoo-hoo?", deer "Who has little antlers?" (VI "Ai có cặp sừng nhỏ?"), squirrel "Who has a big fluffy tail?", rabbit "Who has long ears?", frog "Who says ribbit?", duck "Who says quack quack?", bird "Who says tweet tweet?". |
| Talk "How many balloons?" | "How many pine cones?" may stay balloons if simpler; the counting Talk prompt words must match the picture shown. |
| logo / title | EN "Coco's" / "Star Camp", title "Coco's Star Camp"; VI "Cáo Coco" / "Nối Sao Trên Núi", title "Cáo Coco Nối Sao Trên Núi". Title screen: Coco waving beside the star map with a finished star-thread tent, campsite at sunset. Home-screen name "Coco's Stars". |
| `icon.svg` | Coco in her beanie with Glim glowing beside a small indigo star map with a half-joined star tent; full-bleed sunset mountain background; no text. |

Prompts say "star" instead of "dot": "Red! Find the red star!" / "Màu đỏ! Bé tìm ngôi sao màu đỏ nhé!"; `p.seq` "Start
at one! Where is two?"; `enter[]` "A new star map! Let's join the stars!"; `weather.0..3` "Good morning, mountains!" …
"Good night, stars!"; `surprise.ladybug` → squirrel lines, `bug.tap` "Wheee! A squirrel somersault!"; `surprise.pigeon` →
owl lines, `pigeon.tap` "Hoo-hoo!" / "Hù hù!". Audio: chalk scratch → a soft **twinkle swish** (filtered noise + a
high sine shimmer), dot tik → a glassy "ting", firefly buzz (very soft) while drawing, squirrel chitter + "wheee", owl
"hoo-hoo", street ambience → **crickets + a gentle breeze + campfire crackle at sunset/night**.

## 1. What changes versus Kiki Paints the City
| Kiki Paints the City | Coco's Chalk Dots |
|---|---|
| Kiki the koala painter with a brush | **Coco** (`coco`), a little hedgehog with a striped scarf, holding a fat stick of white chalk |
| wooden easel with a white board | a **chalkboard on a wooden café A-frame** (charcoal board `#2B3236`, warm wood frame, chalk tray) |
| tap a part → a paint blob flies and fills it | **connect the dots**: tap the next dot (or draw a line from the pen dot to it) → a **chalk line** zips there |
| a grey line drawing is visible from the start | the picture is **hidden**: only the dots are visible; the outline grows line by line; the closing line → the full-colour picture **blooms in** (wipe) and then **comes alive** and leaves the board |
| paint cans (age-5 shapes) | none: no palette at all |
| pigeon / flower pot surprises | **pigeon** (kept) / **ladybug** crawling along the top of the board frame (new) |
| city sidewalk with shopfronts | a **café terrace street**: striped awnings, bistro tables, a tram-stop sign, street trees; cobbled sidewalk |

## 2. Screen and layout
Unchanged from Kiki (`World.setViewport(W, H, ins)`, short side 720 logical px, `layout = {W, H, ins, portrait, tall,
groundY, bubble, hud, canvas:{x,y,w,h,s}, coco:{x,y,h,w}, fishY, keep, safe}`), with `plan = {n: 0, pot: false}` always
(no shells, no pot) so the board gets all the room. `layout.canvas` is the board's **inner** writing area (600 × 400
picture px, `canvas.s` = screen px per picture px, ≤ `sMax`); the frame (`layout.frame`) is drawn outside it. All dot
positions are in **picture px** of that 600 × 400 box. `layout.brush` → keep as the chalk's rest point in Coco's paw.
The ladybug crawls along the top frame rail (`canvas.y − frame/2`).

## 3. Art style guide (ALL artists)
- **Original only.** Web search for reference only; never copy a known character/brand (no Sonic, no Mrs. Tiggy-Winkle,
  no Peppa, no real café/brand names, no logos). No text in art.
- Flat cartoon, chunky rounded shapes, big friendly eyes with a white catch-light, rosy cheeks. Outline ≈ 4 px (at viewBox
  256) in a darker tone of the fill (never pure black). One-step cel shading + one soft highlight upper-left.
- SVG: no `<text>`, no fonts, no scripts, no external refs, ≤ 1 light `feGaussianBlur`. `width`/`height` = viewBox.
- **Answer palette (exact hex, base/dark/light)** — unchanged (`OD.PALETTE` in `content.js`): red `#E84A4A/#A8282E/#F7A0A0`,
  blue `#3C8DE8/#1F5BA8/#A6CCF5`, yellow `#FFD23F/#C99A12/#FFEB9C`, green `#4CC26B/#2A8343/#A8E6B8`, orange
  `#FF9A2E/#C4650C/#FFCB8E`, purple `#8E44AD/#6840A8/#D2BDF3`, pink `#FF8FC0/#C9558A/#FFCCE2` (pink from age 5).
  Below age 5 never blue+purple, red+green, yellow+orange, green+orange together among the choices of one step.
- **Chalkboard**: board `#2B3236` (very subtle lighter eraser smudges `rgba(255,255,255,0.04–0.07)`), wood frame
  `#B9824F` / shade `#8C5A30` / light `#D9A574`, A-frame legs to the sidewalk, a chalk tray on the bottom rail with 3 short
  chalk sticks (white, pale pink `#F5C6D6`, pale yellow `#F6E7A1` — pastel, never answer-coloured).
  Chalk white = `#F4F1E8`. Night: a small warm café string-light garland over the board + a soft glow on it so it stays clear.
- **Dots** (drawn by `OD.SandArt.drawDot`): radius **`DOT_R = 34` picture px** (visual), hit radius `CONFIG.dotHitR = 52`
  picture px (+ `hitPad`). Look: a round chalk-drawn disc with a slightly rough rim (white chalk ring 5 px) on a soft
  inner fill; the label sits inside:
  - `plain` (start dot / future dots in choice mode): white chalk dot (small: future dots r = 10, faint 0.35 alpha).
  - `color` {value}: disc filled with the answer base colour (chalky: grain speckles), white ring; the dark pigments
    (purple, blue, red, green) also get a light inner rim + a stronger top-left bloom so they never read as "a dark dot".
  - `shape` {value, color?}: a white chalk shape (r ≈ 26) filled pale chalk, on a darker disc; the circle is a chalk RING
    (r 18, 7.5 px) so it never looks like a plain chalk dot; size = 'big' ×1.16 | 'small' ×0.82 scales.
  - `number` {value}: big chalk numeral (font `ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", Nunito, system-ui`,
    bold, 40 px) and, when `pips` is set (ages ≤ 4), pip dots under it (value ≤ 5; r 4.5, 10 apart).
  - `letter` {value} (case as given; never lower-case `l` vs capital `I` confusion — content never shows `I`/`l`).
  - `animal` {value}: a sticker of the animal on a slate disc `#46525A` with a white halo (`OD.PaintArt.drawIcon({kind:
    'animal', animal})` at 82·s) so the pale animals read on iPhone.
  - `sum` {a, b, op '+'|'−'} for Talk only; dots in add/sub show the **answer numbers**.
  States: `future` (choice mode: tiny faint speck; seq mode: full dot with its label at 0.85 alpha), `active` (the next
  target in choice mode; in seq mode every unconnected dot is active), `decoy`, `done` (connected: a small solid white
  chalk dot r = 12, label gone), `pen` (the dot the pen sits on: white dot r = 14 with a soft pulsing ring).
  Common opts: `pop` (scale 0..1.1), `jig` (signed scale offset), `glow` 0..1 (a soft yellow-white halo, for hints),
  `alpha`.
- **Chalk line** (`drawChalkLine`): white chalk `#F4F1E8`, width 9 picture px, rough grainy edges (3–4 overlaid jittered
  strokes, alpha 0.35–0.7, deterministic from `seed`), round caps; `t` 0..1 draws from A toward B.
- **Coco**: a small round baby hedgehog, face/belly cream `#F3E3C8` (shade `#DCC6A2`), spines soft cocoa
  `#9A6A4A` (shade `#7A4E33`, outline `#553624`, pale tips `#C99B72`), a tiny dark nose `#3A2A2A` with a highlight, big
  round eyes, pink cheeks `#F6B1A0`, little pink paws, a **striped knitted scarf in cream + teal-grey `#7FA6A3`** (never an
  answer colour). Distinct from Nim (River Hop): rounder, scarf, chalk.
- **City café street** — calm, warm, slightly desaturated: plaster in sand / terracotta-grey / dusty teal, striped awnings
  in muted cream + dusty rose / sage, bistro tables, potted bay trees, a tram-stop pole, warm grey cobbles `#D6CFC2`, curb
  `#BDB5A8`, a strip of road `#8C8A8F`. Moods (`morning | noon | sunset | night`) as Kiki: morning sky `#BFE3F2 → #FFF0D6`,
  noon `#79C3EC → #D8F0FA`, sunset `#F7A97B → #FFE3B0` (lilac top `#B58FC4`), night `#1F2A52 → #46527E` with lit windows,
  glowing street lamps (`#FFD98A`) and café string lights.

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Coco & UI — character artist A (`tools/art_coco.py`)
| File | viewBox | Notes |
|---|---|---|
| `characters/coco_{idle,blink,talk,happy,cheer,think,oops,wave,paint,point}.svg` | 0 0 300 300 | 3/4 view facing RIGHT (towards the board), eyes on the child, **feet anchor (150, 292)**, identical body every frame; happy = big smile; cheer = arms up, eyes ^^; think = head tilt, paw on chin; oops = "hmm?" (never sad); talk = mouth open; wave = paw high; paint = right paw forward/up (drawing with the chalk); point = right paw pointing up-right. The chalk is NOT in the SVG: write the right-paw grip point per frame to `docs/art/coco_hand.json` (`{"idle":[x,y], …}`) |
| `characters/coco_full_wave.svg` | 0 0 300 300 | title pose: waving, holding a chalk stick in the other paw |
| `characters/ladybug.svg`, `characters/ladybug_fly.svg` | 0 0 120 100 | a cute round ladybug seen from above-side, facing RIGHT, centre anchor; red shell `#D9443C` with black-brown spots `#3A2A2A` (it is a surprise, never an answer); fly = shell halves open, clear wings out |
| keep `characters/pigeon*.svg`; delete `pot*.svg`, `flower.svg` only if nothing references them | | |
| `icon.svg` | 0 0 512 512 | Coco holding chalk beside a small chalkboard with a connect-the-dots star half drawn, full-bleed warm city-sunset background, no text |

### 4.2 Chalk art + picture outlines — character artist B
- **`game/js/pictures.js`** (keep the API and all existing templates). Add to every **`parts`** template (bus, taxi, fire
  truck, ice-cream cart, house, shop, hot-air balloon, kite, scooter, tram, tree, …; ≥ 10) an **`outline`** — a clockwise
  list of **10–14 vertices** `[[x, y], …]` in picture px tracing the picture's outer silhouette (for a wheeled vehicle:
  include the wheel bottoms), first vertex = a natural start (top-left-ish). Rules (checked by `validate`, extend it):
  vertices inside `[40, 560] × [40, 360]`, consecutive and non-consecutive vertices ≥ **96 px** apart, the polygon simple
  (non-self-intersecting), every vertex within 30 px of the silhouette, and simplifications to N = 3…10 dots (by the
  visvalingam rule below) stay simple and recognisable. `pic.outline` is copied into the build result.
  Also add **2–4 new `parts` templates that are city animals or objects with a strong silhouette** if you have time (e.g.
  a cat sitting, a bird, an umbrella) — optional. **Done (fixes 2026-12-07):** three warm-up shapes whose 3-dot outline is
  the thing — `party_hat` (float), `cone` (traffic cone, glow), `pizza` (a slice, hop) — `minDots` 3, `warmUp: true`.
  Every `parts` part also carries a **`vivid`** colour (`VIVID` table in pictures.js: cheerful, saturated, harmonious with
  the answer palette — bus yellow-orange with a blue door, red car / fire truck, red-roofed yellow house, green tram …);
  `def` stays the pale default.
  Also export `OD.Pictures.simplify(outline, n)` → the n kept vertices in order (Visvalingam–Whyatt: repeatedly drop the
  vertex whose triangle with its neighbours has the smallest area; ties → lowest index), and the name key of each template
  for voice: `OD.Pictures.TEMPLATES[id].name` (e.g. 'bus') — the voice engineer adds `pic.<name>` strings.
- **`game/js/sand_art.js`** (new) → `OD.SandArt` (draws in the current transform = picture px when called by render):
  - `drawBoard(ctx, box, opt)` — `box` = layout.canvas (screen px) + `frame`; draws legs (down to `opt.groundY`), wood
    frame, board, smudges, chalk tray with sticks; `opt.night` → string lights + glow; `opt.wipe` 0..1 → a damp sponge
    swipe band (darker wet streak sweeping left→right) used between rounds.
  - `drawDot(ctx, x, y, label, state, opt)` (§3), `drawChalkLine(ctx, x0, y0, x1, y1, t, opt{seed, width, alpha})`,
    `drawLiveLine(ctx, x0, y0, x1, y1, opt)` (the finger's line while drawing: same chalk look, alpha 0.8, a dashed tail),
  - `drawChalk(ctx, x, y, angle, opt)` — a short fat white chalk stick (≈ 64 px long, worn tip) drawn with its TIP at (x, y),
    `angle` = rotation (0 = stick pointing up-right from the tip); `opt.press` 0..1 squashes slightly.
  - `drawReveal(ctx, pic, st, u, opt)` — the full-colour picture appearing: `u` 0..1 is a soft diagonal wipe (with a
    chalk-sparkle edge); uses `OD.PaintArt.drawPicture(ctx, pic, st, opt)` clipped to the wiped region.
  - `drawDust(ctx, x, y, r, alpha)` — a chalk-dust puff (also used as a particle).
- Keep `paint_art.js` (drawPicture, drawIcon, drawGhostHand) — **restyle drawPicture's outline** for the board: navy
  outline stays (the colour fill makes it readable), but add an optional `opt.chalkRim` that strokes a 6 px white chalk
  rim outside the silhouette so the picture pops off the dark board. Remove the paint dots/cans/blob/brush functions only
  if nothing references them (leave them otherwise).
- Contact sheets: `tools/pictures_sheet.js` → `docs/art/outlines_*.png` (each template: dots for N = 3, 4, 5, 8 drawn on
  the board over a faint picture), `docs/art/chalk_dots.png` (every label kind × state at 1× and 3×). ≥ 2 improvement rounds.

### 4.3 Environment — environment artist (`tools/art_env.js`, `tools/env_scenes.js`)
Same files and anchors as Kiki: `env/far_<m>.svg` (0 0 1200 720, skyline, sky colours comment), `env/mid_<m>.svg`
(0 0 1200 300) — **now a café terrace street**: shopfronts with striped awnings in muted tones, bistro tables + chairs,
potted bay trees, a tram-stop pole, café string lights (lit at night), lit windows at night; `env/ground_<m>.svg`
(0 0 1200 260) — warm cobbled sidewalk, curb, road strip with a dashed line at the very bottom. sun/moon/clouds/glow and
particles (keep; add `particles/dust.svg` — a soft chalk-dust puff, white). Composed scenes at 1556×720, 960×720,
720×1556 per mood + seam test into `docs/art/`. Must look clearly different from Kiki's street (café terrace, not a row
of townhouses), calm and warm so the board and answer colours pop.

## 5. Code architecture (`game/js/`)
| File | Owner |
|---|---|
| `rng.js`, `content.js`, `world.js`, `weather.js`, `bot.js` (+ `tests/unit/run.js`, `tests/sim/*`, `docs/MECHANICS.md`) | mechanics engineer |
| `i18n.js`, `voice.js`, `input.js` (+ `tests/unit/i18n_voice.test.js`, `docs/VOICE.md`) | voice & input engineer |
| `pictures.js`, `sand_art.js`, `paint_art.js` (+ `tests/unit/pictures.test.js`, `tools/pictures_sheet.js`) | character artist B |
| `characters/*`, `icon.svg` (+ `tools/art_coco.py`) | character artist A |
| `env/*`, `particles/*` (+ `tools/art_env.js`, `tools/env_scenes.js`) | environment artist |
| `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `index.html`, `style.css`, `tests/e2e/*` | lead |
Script order: rng, i18n, pictures, content, world, weather, bot, storage, assets, audio, voice, input, paint_art,
sand_art, render, ui, main.

### 5.1 Content (`content.js` → `OD.Content`)
`OD.AGE_TOPICS` / `AGE_POOLS` unchanged (`4: ['colors','shapes','count','animals']`). Pictures: only `parts` templates
(with an outline); no repeat inside a chapter, avoid `prevPics`.
`makeRound(topic, {age, lang, rng, roundIndex, surprise, prevPics, short})` →
```
round = { topic, age, lang, roundIndex, surprise null|'pigeon'|'ladybug', templateId, pic, name (pic name key),
          mode 'seq'|'pick', dots: [dot], steps: [step], key, seed }
dot   = { id (index), x, y (picture px), role 'outline'|'decoy', order (0..N-1 along the outline | -1), step (decoy: the
          step index it belongs to | -1), label: {kind, value, color?, size?, pips?} }
step  = { target (dot id), decoys: [dot id] (pick mode; [] in seq), promptKey, params, nameKind, nameValue }
```
- **Dot count N** (outline dots): warm-up round 0 → 3; else by age: 3 → 3–4, 4 → 4–5, 5 → 5–6 (count 1–10: 6, 8, 10 …
  bounded by what fits, letters: 5–7), 6 → 6–10 (counting to 12: up to the outline's max), 7 → 5–7; `short` → the low end.
  Outline dots = `OD.Pictures.simplify(pic.outline, N)`, rotated so dot 0 is the top-most-left one.
- **seq mode** (`count`, `letters`, ages 5–7 `count`): dot k label = number `k+1` (age 6 counting to 12: may start at a
  higher number, e.g. 5→12) or letter run (`A..`, ages ≥ 6 any consecutive run without I/L confusion), `pips` at age ≤ 4.
  Dot 0 is the start (pen); steps k = 1..N−1: target = dot k, decoys [], `promptKey 'p.seq'`, `{label kind, value}`.
- **pick mode** (all other topics): dot 0 = start (`plain`). For step k (dot k), dot k gets the label of the asked value
  and **decoys** (age 3: 1, age 4: 2, age 5+: 2–3) get distinct other values of the same kind (colour-blind rule; the
  same value never twice in a step; vary the asked value between steps — no value asked twice in a row). Decoy positions:
  inside the board `[48, 552] × [48, 352]`, ≥ 100 px from every outline dot, ≥ 100 px from each other, ≥ 40 px from every
  outline segment, preferably 110–220 px from the target (so they are "nearby choices"), chosen with the round rng; if
  impossible, relax the 110–220 band, then the segment distance (never the dot distances). Topic mapping:
  colors → `color`; shapes → `shape` (white chalk shapes; age 5 shapes also coloured: ask "the RED STAR"); size (age 3) →
  `shape` with size big/small ("Find the BIG star!") — 1 decoy of the other size; animals → `animal` (ask by clue);
  lower → `letter` (ask capital, dots show small letters); initial → `letter` (ask "bus starts with…?" — the word picture
  shows in the bubble as text + icon via params.word); add/sub → `number` (answer numbers); oddeven → `number`
  ("Find an EVEN number!" — exactly one decoy-free right answer per step: the target has the right parity, decoys not).
  Prompt keys/params: `p.colors {color}`, `p.shapes {shape, color?}`, `p.size {size, shape}`, `p.animals {animal}`,
  `p.lower {letter, small}`, `p.initial {letter, word}`, `p.add {a, b}`, `p.sub {a, b}`, `p.oddeven {parity}`, `p.seq
  {kind 'number'|'letter', value}`; `nameKind/nameValue` name the target (i18n `name()`).
- Self-check (`validate`): every step has exactly one correct dot among its target + decoys; geometry rules above; seq
  labels unique; N within bounds. `makeTalk` as Kiki's (topic question with 2–3 picture choices).

### 5.2 `OD.World` (fields used by render; all `_p*` twins for interpolation as before)
- Round phases: `enter` (board wipe `w.wipe` 0→1 over `wipeTime` ≈ 0.6 s if a previous picture was there, then the outline
  dots pop in staggered — `dot.pop`) → `draw` (interactive) → `close` (the closing line last → first draws itself,
  `closeTime` ≈ 0.45 s) → `reveal` (`w.reveal` 0→1 over `revealTime` ≈ 0.9 s; dots/lines fade: `w.lineAlpha` 1 → 0.25) →
  `alive` (Kiki's motions on `w.pic`: drive / hop / fly / float / glow, ≈ 2.4 s) → `clear` → next round. `interactive`
  = state 'round' && phase 'draw' && no line still growing.
- `w.dots[]` = round dots + state: `{id, x, y, role, order, step, label, state 'future'|'active'|'decoy'|'done'|'pen'|'gone',
  pop, _ppop, jig, _pjig, glow, alpha}` — pick-mode decoys exist only during their step (pop in at `ask`, pop out → 'gone'
  on the right answer). Future outline dots in pick mode are faint specks (non-interactive: a tap is `notYet`, not a mistake).
- `w.pen` = the dot id the pen is on; `w.lines[]` = `{a, b, t, _pt, seed}` (t 0..1, grows over `lineTime` ≈ 0.28 s; a
  line drawn by the finger starts at `t = 0.7`).
- `w.drag` null | `{from (dot id), x, y (screen px of the finger)}` — the live line while drawing. Drawing: a press within
  `penGrabR` (≈ 70 screen px) of the pen dot that moves > 18 px starts a drag; whenever the finger enters any active /
  decoy dot's hit circle it resolves like a tap on that dot (connect → the drag continues from the new pen dot in seq mode
  and in pick mode after the next ask; wrong → the drag ends, the line retracts). Release elsewhere → the line retracts
  (event `dragCancel`, not a mistake). A tap (< 24 px move) on a dot = tap. Rotation → cancel drag.
- `w.chalk` = `{x, y (screen tip), angle, press, state 'rest'|'line'|'drag', _px, _py, _pangle}`: rests on the pen dot (a
  gentle bob); rides the growing line's tip; follows the finger while dragging (spring-follow, slight pendulum tilt by
  horizontal speed); flies back to Coco's paw (`layout.brush`) during reveal / alive.
- `w.reveal`, `w.lineAlpha`, `w.wipe`, `w.picture` (= round.pic), `w.st` (part states with every part filled: `{t:1,
  color: part.vivid || part.def}` so `PaintArt.drawPicture` draws it in full, vivid colour), `w.pic` (alive transform as Kiki's), `w.coco`,
  `w.pigeon` (as Kiki's), **`w.bug`** null | `{x, y, _px, _py, rot, _prot, dir, state 'crawl'|'fly'|'land', wing 0..1, t,
  size}` (crawls along the top frame rail at ~40 px/s, turns at the ends; tap → `bugTap`: wings open, a loop of r ≈ 60 px,
  lands back), `w.hintHand` (target 'dot'), `w.canvasGlow`.
- Events (main maps them to voice/audio/particles): `level`, `round`, `dotPop {x, y}`, `ask {first}`, `connect {dot,
  label, n (lines drawn), total (N), x, y (screen), byDrag, last}`, `lineDone {x, y}`, `wrong {kind:'dot', got:{nameKind,
  nameValue}, want:{nameKind, nameValue}, streak, x, y}`, `notYet {x, y}` (future dot), `already {x, y}` (done dot),
  `dragStart`, `dragCancel`, `stepDone {last}`, `close`, `reveal {name (pic name key)}`, `alive {kind}`, `puff {x, y}`,
  `hop`, `roundDone {stars, mistakes}`, `hint`, `assist`, `idle`, `pokeCoco`, `soft`, `pigeon`, `pigeonTap`, `ladybug`,
  `bugTap`, `talk`, `talkAsk`, `talkResult`, `levelDone`, `sessionDone`, `session`, `dust {x, y, n}` (chalk dust at a
  line end / connect).
- Rules kept: hints after 2 misses (the target dot glows + ghost hand), cooldown 6 s, idle nudges ×1.5 → 30 s, assist
  after 6 non-progress taps (the next tap anywhere on the board connects the right dot), chapter time limit, Talk time
  re-asks, surprises one round per chapter (round 1 or 2), `notYet`/`already`/`dragCancel` never mistakes.

### 5.3 `OD.Weather` — as Kiki's (morning motes; noon sparkles + blossom petals; sunset leaves; night stars + fireflies),
plus `addDust(x, y, n)` (white chalk dust puffs drifting down slowly, fading 0.8 s).

### 5.4 `OD.Bot` / test hooks — `OD.debug.answer()` → `{dot, x, y}` (screen point of the right dot), `pipScreen` →
`cocoScreen()`, `pigeonScreen()`, `bugScreen()`, `dotScreen(id)`, `penScreen()`.

## 6. Voice, language — helper **Coco** (EN "Coco"; VI "Cáo Coco" in titles, "Coco" in lines; Vietnamese TTS says
"Ki Cô"), a cheerful little hedgehog: pitch ≈ 1.2, rate ≈ 0.9. Game title EN "Coco's Chalk Dots", VI "Cáo Coco Nối Chấm
Phấn"; logo lines "Coco's" / "Chalk Dots", VI "Cáo Coco" / "Nối Chấm Phấn".
- Prompts (3 wordings each): `p.colors` "Red! Find the red dot!" / "Màu đỏ! Bé tìm chấm màu đỏ nhé!"; `p.shapes` "Find
  the triangle!"; `p.size` "Find the BIG star!"; `p.animals` "Who says meow? Find the cat!" / "Ai kêu meo meo? Bé tìm con
  mèo nhé!"; `p.seq` first "Start at one! Where is two?" then "Now three!" / "Giờ số ba nè!"; letters "A, then … B!";
  others as Kiki's but "find the dot". `say.connect` names the label ("Red!", "Two!", "The cat!"), `wrong.dot[]` "That's
  the blue dot. Let's find red!", `notYet[]` "Not yet — first the {want}!", `already[]`, `dragCancel` (silent or "Draw to
  a dot!" once per round), `close[]` ("Let's close it up!"), `reveal` "What is it? … It's a {pic}!" / "Là gì đây? … Là
  {pic}!", `pic.<name>` for every template name (bus "xe buýt", taxi "xe taxi", fire truck "xe cứu hỏa", ice-cream cart
  "xe kem", house "ngôi nhà", shop "cửa hàng", hot-air balloon "khinh khí cầu", kite "con diều", scooter "xe máy"/"xe
  scooter", tram "xe điện", tree "cái cây" …), `alive.<kind>[]`, `weather.0..3` ("Good morning, city!" …),
  `surprise.ladybug` ("Look! A ladybug!"), `bug.tap` ("Wheee! Fly, ladybug!"), pigeon lines kept, `enter[]` ("A new
  board! Let's draw!").

## 7. Integration (lead) — title (Coco waving beside the board with a finished chalk star, café street at sunset, ▶
Play, star total, language toggle, hold-⚙), settings with volume, HUD, bubble, pause with −/+, chapter banner, Talk time,
session done (the gallery: the session's pictures parade along the street to the safe right edge — or to the done card
when it reaches down into the parade band — fading in / out over 40 px at both ends, "Our pictures" on a dark pill, confetti).
Talk time "How many balloons?" shows real balloons (red / blue / yellow / green, shine, knot, string). The bubble's tail
points at Coco's head (`--tail-x`). Audio (synth): chalk scratch
(filtered noise with a gritty AM, length = line time), dot "tik" pop, connect chime (pitch rises with n), wrong "boing",
not-yet soft "hm", close whoosh, reveal shimmer glissando, alive sounds (Kiki's), pigeon coo, ladybug buzz + "wheee"
whistle, sponge wipe swish, ambient street hum, music per time of day (ducked under speech).

## 8. Performance — ≤ 14 parts per picture, Path2D cached, ≤ 16 dots, ≤ 14 lines (chalk strokes cached per line as a
Path2D with its seed), ≤ 120 particles.
