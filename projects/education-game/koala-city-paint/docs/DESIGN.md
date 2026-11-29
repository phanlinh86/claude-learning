# Kiki Paints the City — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.KC`**. Classic `<script>` files, no build step, node-safe at load
(touch the DOM lazily). The code base is a **copy of `../turtle-sea-paint/`** (Nini's Sea Painting: tap-to-paint world,
state machine, voice, input, storage, loud audio with volume, ui, main, tests) with these global renames already applied:
`SP → KC`, storage prefix `kc:`, `nini → kiki`, `fishy → pigeon`, `clam → pot`, `pearl → flower`,
`SEA_ANIMALS → CITY_ANIMALS`, asset files renamed the same way (old sea art still in place until replaced). When a detail
is missing here, do what `../turtle-sea-paint/docs/DESIGN.md` / `MECHANICS.md` / `VOICE.md` say (they are the proven
baseline; their §-numbers match this file). Target: iPhone + iPad Safari first, portrait and landscape.

## 1. What changes versus Nini's Sea Painting
| Nini's Sea Painting | Kiki Paints the City |
|---|---|
| seabed studio, seasons through the water | **busy city sidewalk**, times of day: **morning → noon → sunset → starry night** |
| Nini the baby turtle | **Kiki** (`kiki`), a little grey koala in a cream painter's cap and cream apron, holding a big brush |
| shell-framed canvas | a **wooden easel board** on the sidewalk (warm wood frame, brass clips; a little clip-lamp glows at night) |
| colours: tap a paint shell, then the glowing part (`pickColor`) | colours: **paint-by-dot** (`matchDot`): every paintable part shows a big paint dot; Kiki's brush is already loaded ("Red paint! Find the red dot!"); tap the part whose dot matches |
| paint shells | **paint cans** (round tins with a handle and a paint blob on the lid) — only age-5 shapes (`pickTap`) show them |
| brush flies to the part | the brush flicks and a **paint blob flies in a ballistic arc** from the brush to the tap point (apex above both, 0.32 s), **splats** (squash ring + droplets), then the fill grows |
| alive: swim / scuttle / sail / bob / float | alive: **drive** (vehicles) / **hop** (animals) / **fly** (birds) / **float** (balloons, kites) / **glow** (buildings) |
| sea animals: "Paint the CRAB!" | **city animals by sound or trait**: "Who says meow? Paint the cat!" |
| surprises fishy / clam+pearl | **pigeon** (flutters across above the board; tap → coo, loop, a feather) / **pot** (flower pot on the sidewalk; tap → a flower pops up and opens) |

## 2. Screen and layout
Unchanged from Nini (`../turtle-sea-paint/docs/DESIGN.md` §2): short side 720 logical px, `World.setViewport(W, H, ins)`
computes `layout = { W, H, ins, portrait, tall, groundY, bubble, hud, canvas:{x,y,w,h,s}, palette:{y,slots,column},
kiki:{x,y,h}, brush:{x,y} }`. `groundY` = the sidewalk line. Pictures are authored in a **600 × 400** box. Part hit test
in picture coordinates with `CONFIG.hitPad`; smallest area wins. The pot stands on the sidewalk beside the board
(where the clam stood); the pigeon flies in the sky band above the board, below the HUD.

## 3. Art style guide (ALL artists)
- **Original only.** Web search for reference only; never copy a known character/brand (no Koala Brothers, no Blinky
  Bill, no Peppa, no Paw Patrol / Bluey look, no real bus/taxi company liveries, no real logos or shop names). No text in art.
- Flat cartoon, chunky rounded shapes, big friendly eyes with a white catch-light, rosy cheeks. Outline ≈ 4 px (at viewBox
  256) in a darker tone of the fill (never pure black). One-step cel shading + one soft highlight upper-left.
- SVG: no `<text>`, no fonts, no scripts, no external refs, ≤ 1 light `feGaussianBlur`. `width`/`height` = viewBox.
- **Answer palette (exact hex, base/dark/light)** — unchanged: red `#E84A4A/#A8282E/#F7A0A0`, blue `#3C8DE8/#1F5BA8/#A6CCF5`,
  yellow `#FFD23F/#C99A12/#FFEB9C`, green `#4CC26B/#2A8343/#A8E6B8`, orange `#FF9A2E/#C4650C/#FFCB8E`,
  purple `#8E44AD/#6840A8/#D2BDF3`, pink `#FF8FC0/#C9558A/#FFCCE2` (pink from age 5). `KC.PALETTE` in `content.js`.
  Below age 5 never blue+purple, red+green, yellow+orange, green+orange in one round.
- **Line drawings**: outline `#33405E` (deep navy), 6 picture px, round joins; unpainted parts `#FFFFFF` on the board
  `#FFF8EC`. Details are non-paintable deco in navy / white. Painted fill = base + soft highlight band + dark shade, clipped.
- **Paint dots** (`matchDot`): a wobbly paint splotch of radius **24 picture px** (≥ 44 screen px on a phone) centred on the
  part's `cx, cy`, in the answer base colour with a 3 px white rim and a 2 px navy hairline, plus 2 tiny satellite drops.
  Every part's `(cx, cy)` must be an interior point with a **28-px disc fully inside the part** (artist B guarantees it;
  `KC.Pictures.validate` checks it).
- **Kiki**: a small round baby koala, fur cool grey **`#A9AFBA`** (shade `#8B92A0`, outline `#5B6170`), fluffy ear tufts and
  muzzle/chest `#E8EBF0`, inner ears soft pink `#F2C4C4`, a big dark oval nose `#4B4652` with a highlight, big round eyes
  (white, `#2F2A3A` pupils, catch-light), pink cheeks `#F6B1A0`, a **cream painter's cap `#F4EBDD`** (shade `#D9CBB6`) and a
  cream apron with a pocket (only soft grey smudges, never answer-coloured splatters). Never wears an answer colour.
- **City street** — calm, warm, slightly desaturated so the answer colours pop on the board: brick and plaster in muted
  sand / terracotta-grey / dusty teal, warm grey pavement `#D9D2C5`, curb `#BDB5A8`, a strip of road `#8C8A8F`.
  Moods (`morning | noon | sunset | night`), sky from the render (`ambient.skyTop → skyBottom`):
  morning: sky `#BFE3F2 → #FFF0D6`, low sun at the left, soft haze, shutters opening, a few motes;
  noon: sky `#79C3EC → #D8F0FA`, high sun, crisp shadows, white puffy clouds, blossom petals from the street trees;
  sunset: sky `#F7A97B → #FFE3B0` (with a lilac top `#B58FC4` blended in by render), long warm light, leaves on the wind;
  night: sky `#1F2A52 → #46527E`, moon + twinkling stars, **lit windows** and **glowing street lamps** (warm `#FFD98A`),
  soft glow motes. The board at night is lit by the easel clip-lamp (render: a warm radial glow), so painting stays clear.

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Kiki & UI — character artist A
| File | viewBox | Notes |
|---|---|---|
| `characters/kiki_{idle,blink,talk,happy,cheer,think,oops,wave,paint,point}.svg` | 0 0 300 300 | Kiki 3/4 view facing RIGHT (towards the board), eyes on the child, **feet anchor (150, 292)**, identical body in every frame; happy = big smile; cheer = arms up, eyes ^^; think = head tilt, paw on chin; oops = "hmm?" (never sad); talk = mouth open; wave = one paw high; paint = right paw forward/up (flicking the brush); point = right paw pointing up-right. The brush is NOT in the SVG: write the right-paw grip point per frame to `docs/art/kiki_hand.json` (`{"idle":[x,y], …}`) — render draws the brush there |
| `characters/kiki_full_wave.svg` | 0 0 300 300 | title pose (waving, cap on, holding a little paint can in the other paw — the can's paint is cream, not an answer colour) |
| `characters/pigeon.svg`, `characters/pigeon_happy.svg` | 0 0 160 120 | a plump friendly city pigeon (soft lilac-grey `#B9B4C8`, iridescent neck in muted teal-mauve, pink feet), facing RIGHT, wings up in a flap, centre anchor; happy = eyes ^^ and wings wide |
| `characters/pot.svg`, `characters/pot_open.svg`, `characters/flower.svg` | 0 0 160 140 (flower 0 0 64 64) | a terracotta flower pot with green-grey leaves bottom anchor (80, 136); open = a big cream-and-peach daisy bloomed on top; flower = the bloom alone |
| `ui/star.svg`, `ui/star_empty.svg` | 0 0 64 64 | keep the existing ones |
| `icon.svg` | 0 0 512 512 | Kiki with her brush beside a half-painted bus on the easel, full-bleed city-sunset background, no text |

### 4.2 Pictures & paint art — character artist B
- **`game/js/pictures.js`** → `KC.Pictures` — same API and data model as Nini's (`TEMPLATES`, `list(kind)`, `build(id,opt)`,
  `hit`, `validate`, `shapeD`, `animalIcon`; pic/part fields as documented in its header). New content:
  - `KC.CITY_ANIMALS = ['cat','dog','bird','duck','mouse','rabbit','squirrel','frog']` (each readable at ≥ 120 px).
  - `KC.PART_NAMES` (every entry needs EN + VI in i18n): body, roof, wheels, door, windows, wall, awning, ladder, cab,
    umbrella, cart, balloon, basket, kite, tail, bows, trunk, leaves, seat, chimney, sign, lamp, flag, boat… (use what the
    templates need; keep it ≤ 24 names).
  - **parts** (colours): ≥ 10 city templates with **3–4** named paintable parts, each ≥ 70 × 70 picture px: bus (body,
    roof, door, wheels), taxi/car (body, roof, wheels), fire truck (body, ladder, wheels), ice-cream cart (cart, umbrella,
    wheels), house (wall, roof, door, chimney), shop (wall, awning, door), hot-air balloon (balloon, basket), kite (kite,
    bows), scooter (body, seat, wheels), tram (body, roof, door), park tree (leaves, trunk), umbrella+boots? … Wheels are one
    multi-piece part (each wheel r ≥ 30). `alive`: vehicles `drive`, balloon/kite `float`, buildings `glow`, tree `glow`.
  - **shapes**: ≥ 4 templates with 3–5 shape slots (r ≥ 48): apartment building windows, a bus/tram with shaped windows,
    a shop with shaped signs, a clock tower / bakery with shaped windows. Body = one extra non-target part.
  - **count**: ≥ 4 templates with `spotName` per template: balloon seller (`balloon`), window flower boxes (`flower`),
    an apple tree in the park (`apple`), a bakery window (`bun`) — spots r ≥ 30, deterministic layout from `opt.seed`.
  - **scene** (animals / size / initial): ≥ 3 backdrops with up to 4 animal slots: park bench, street corner with a
    hydrant, pond in the park (duck/frog), garden fence. `alive` from the animals (majority): bird → `fly`, others `hop`.
  - **labels**: ≥ 2 templates: balloons with letters held by a lamp post, shop-sign boards, bus-stop lanterns (r ≥ 52).
  - `validate` also checks the 28-px interior disc at `(cx, cy)` for every part (paint dots + label text sit there).
- **`game/js/paint_art.js`** → `KC.PaintArt` — same API as Nini's, restyled + one addition:
  - `drawCanvasFrame(ctx, box, opt)` → the wooden easel board (warm wood `#C89B6A`/`#9C7046`, two brass clips on top,
    easel legs down to the sidewalk; `opt.night` → a small clip-lamp at the top with a warm glow cone over the board).
  - `drawPicture(ctx, pic, st, opt)`: `st[part]` gains **`dot: hex|null`** and `dotPop 0..1` (scale-in) — the paint dot is
    drawn on unpainted parts (`t < 0.5`), above the glow rim, below deco; it fades out as the fill passes over it.
  - `drawPaintShell(ctx, color, r, opt)` → a **paint can** (name kept for compatibility): silver-grey tin, wire handle,
    lid with a thick paint blob in `color`, a drip down the side; opt `{lift, wob, glow, selected, dim}`.
  - `drawBrush(ctx, color, size, angle, opt)` → a chunky painter's brush (wooden handle, grey ferrule).
  - **new** `drawBlob(ctx, color, r, stretch, angle)` → a flying paint blob (teardrop stretched along its velocity).
  - `drawSplash`, `drawIcon` (animal icons = city animals; `thing.kind 'dot' {color}` = a paint dot icon), `drawGhostHand`.
  Contact sheets (`tools/pictures_sheet.js` → `docs/art/pictures_*.png`).

### 4.3 Environment — environment artist
For `m ∈ morning|noon|sunset|night`:
- `env/far_<m>.svg` (0 0 1200 720): distant city skyline (towers with rounded tops, a water tower, a clock tower, a bridge
  arch), bottom-anchored, horizontally tileable (seam at 0/1200), transparent top. Sky colours in a comment
  `<!-- sky #top #bottom -->`. Night: tiny lit windows.
- `env/mid_<m>.svg` (0 0 1200 300): a row of townhouses and shopfronts (awnings in muted tones, flower boxes), street
  trees in planters, two street lamps; night: warm lit windows + lamps on. Bottom-anchored on the sidewalk line, tileable.
- `env/ground_<m>.svg` (0 0 1200 260): sidewalk paving + curb + a strip of road with a dashed line at the very bottom, a
  drain cover, tileable.
- `env/sun.svg` (0 0 200 200), `env/moon.svg` (0 0 160 160), `env/cloud_a.svg`, `env/cloud_b.svg` (0 0 320 140),
  `env/glow.svg` (0 0 256 256, soft radial warm glow, transparent edge) — render places them.
- Particles (0 0 32 32): `mote` (keep), `sparkle` (keep), `petal` (pink blossom), `leaf_a`, `leaf_b` (amber/orange),
  `star` (twinkle), `firefly` (warm glow dot), `feather` (pigeon, lilac-grey), `dot` (paint dot, white, tinted by code),
  `splash`, `puff` (exhaust puff, light grey), `confetti_a`, `confetti_b`. Remove sea-only ones (bubble, plankton, snow,
  drop, note_a/b) only if nothing references them — keep `bubble.svg` (code may still load it).
- Composed scenes at 1556×720, 960×720, 720×1556 per mood + seam test into `docs/art/` (`tools/env_scenes.js` recipe:
  sky gradient → sun/moon + stars → clouds → far → mid → ground; night lamps glow).

## 5. Code architecture (`game/js/`)
| File | Owner |
|---|---|
| `rng.js`, `content.js`, `world.js`, `weather.js`, `bot.js` (+ `tests/unit/run.js`, `tests/sim/*`, `docs/MECHANICS.md`) | mechanics engineer |
| `i18n.js`, `voice.js`, `input.js` (+ `tests/unit/i18n_voice.test.js`, `docs/VOICE.md`) | voice & input engineer |
| `pictures.js`, `paint_art.js` (+ `tests/unit/pictures.test.js`, `tools/pictures_sheet.js`) | character artist B |
| `characters/*`, `icon.svg` (+ `tools/art_kiki.py`) | character artist A |
| `env/*`, `particles/*` (+ `tools/art_env.js`, `tools/env_scenes.js`) | environment artist |
| `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `index.html`, `style.css` | lead |
Script order unchanged: rng, i18n, pictures, content, world, weather, bot, storage, assets, audio, voice, input, paint_art, render, ui, main.

### 5.1 Content (`content.js` → `KC.Content`) — as Nini's, with:
- `KC.AGE_TOPICS` unchanged (`4: ['colors','shapes','count','animals']`).
- **`colors` → mode `matchDot`**: template kind `parts`; `round.palette = null` (no cans); `round.dots = { partId: colour }`
  — **every** paintable part of the picture gets a dot (2 colours at age 3 / 3 at age 4 / 4 at age 5+, **plus one spare dot** in a clash-free extra colour when the steps would use every dot — QA: the last ask must still be a choice; if the template has
  more parts than colours, the extra parts get no dot and are painted by the finish sweep with `def`); all dot colours in a
  round are different and follow the colour-blind pairing rule. Steps: warm-up 1, else 2–3 (age 3 ≤ 2); each step's
  `color` = one dotted part's colour, `targets = [that part]`, `promptKey 'p.colors' {color}`. Dotted parts not asked are
  painted with their dot colour in the finish sweep. The first chapter (level 0) rounds 0–1 use 2 dots at ages ≤ 4.
- `shapes` (tapPart, brush preloaded; age 5 `pickTap` with paint cans: 3 in level-0 rounds 0–1, else 4), `size` (age 3), `count` (`p.count {n, color,
  spot}` — spot = the template's `spotName`), `letters`, `lower`, `initial`, `add`, `sub`, `oddeven` — as Nini's.
- **`animals`**: one spare animal at ages ≤ 4 (3 at age 3, 4 at age 4; steps ≤ animals − 1; never bird + duck together at ≤ 4); `p.animals {animal, color}`; i18n renders the animal's **clue** (sound or trait) from the animal id —
  e.g. "Who says meow? Paint the cat!" / "Ai kêu meo meo? Bé tô con mèo nhé!".
- `round.surprise`: `null | 'pigeon' | 'pot'`.

### 5.2 `KC.World` — as Nini's §5.2, with:
- **matchDot step** (replaces `pickColor` for colours): the brush is loaded with `step.color` at `ask`. Tap on the target
  part → paint (same as `tapPart`). Tap on another **dotted unpainted** part → `wrong {kind:'dot', got:{nameKind:'color',
  nameValue: its dot colour, part}, want:{nameKind:'color', nameValue: step.color}, streak}` (a mistake; the part wobbles,
  its dot jiggles). Tap on an undotted / painted part → `notThis {partId}` / `already` (not a mistake). `w.parts[i].dot`
  = its dot colour or null; `dotPop` 0 → 1 staggered during `enter`; when a part is painted its dot clears.
- **Paint flight**: on a correct tap the brush flicks (`brush.state 'flick'`, 0.12 s) and a blob launches:
  `w.blobs[] = {x, y, _px, _py, vx, vy, color, r, t, tx, ty}` — ballistic (gravity `CONFIG.blobG` ≈ 2600 px/s², flight time
  `CONFIG.blobTime` ≈ 0.32 s, initial velocity solved so it lands exactly on the tap point, apex ≥ 60 px above the higher
  end). On landing: event `splat {partId, color, x, y}` (render: squash ring, 6–8 droplets via `Weather.addSplash`), the
  part's fill starts from the landing point (as Nini's `paint` event + fill). Count rounds: one blob per tap.
- **Alive** kinds: `drive` (picture squashes down a beat, then rolls off to the right with a little bounce on its wheels
  and 3 exhaust puffs `puff {x,y}` events, beep → `alive {kind:'drive'}`), `hop` (hops off sideways in 3 arcs with landing
  squash), `fly` (flaps — sy oscillates — and flies up-right), `float` (rises up and drifts right, gentle sway; keep out
  of the bubble/HUD), `glow` (`w.pic.glow` 0 → 1: windows / the whole picture brightens with sparkles, a happy squash-stretch
  bounce, then it slides off left like a page turn). Nini's motions are the basis (swim → drive, scuttle → hop, bob → fly,
  float → float, sail → glow).
- Surprises: `pigeon` (as Nini's fishy: `w.pigeon = {x, y, _px, _py, dir, state 'fly'|'happy', t, flap}`; tap →
  `pigeonTap`: coo, a loop-the-loop, a feather particle) and `pot` (as Nini's clam: `w.pot = {x, y, open 0..1, taps}`; tap
  → `flowerTap`: the flower pops up and opens).
- Everything else (states, phases enter/paint/finish/alive/clear, hints, idle, assist, Talk time, rotation) unchanged.

### 5.3 `KC.Weather` — `setWeather(i, {instant})` (0 morning, 1 noon, 2 sunset, 3 night; crossfade 2.5 s), `resize`,
`update(dt)`, `ambient = { skyTop, skyBottom, skyLilac 0..1, sun 0..1, sunX, sunY (logical px), moon 0..1, stars 0..1,
lamps 0..1, light 0..1, clouds 0..1, tint, mood }`, `particles[]` (`{type, x, y, r, rot, alpha, size}`): morning motes;
noon sparkles + blossom petals drifting from the street trees; sunset leaves on the wind + warm motes; night twinkle stars
in the sky band + fireflies near the lamps. `addSplash(x, y, color, n)` (paint droplets with gravity), `addPuffs(x, y, n)`,
`addFeather(x, y)`. Cap 120. `stars[]` (fixed twinkle positions, top 45 % of the screen, avoid the HUD).

### 5.4 `KC.Bot` / 5.5 test hooks — as Nini's. `KC.debug.answer()` → `{part}` for matchDot (no `shell`),
`{shell, part}` only for `pickTap`. `kikiScreen()`, `pigeonScreen()`, `potScreen()`.

## 6. Voice, language — helper **Kiki** (EN "Kiki", VI "Koala Kiki" in titles, "Kiki" in lines; TTS "Ki Ki" in VI), a
cheerful little koala painter: pitch ≈ 1.2, rate ≈ 0.9.
- City animals (VI with classifiers) + clues: cat "con mèo" (meow / meo meo), dog "con chó" (woof / gâu gâu), bird "con
  chim" (tweet / chíp chíp), duck "con vịt" (quack / cạp cạp), mouse "con chuột" (squeak / chít chít), frog "con ếch"
  (ribbit / ộp ộp), rabbit "con thỏ" (long ears / tai dài), squirrel "con sóc" (a big fluffy tail / cái đuôi xù to).
- Part names for every `KC.PART_NAMES` entry (body "thân xe" / wall "bức tường", roof "mái", wheels "bánh xe", door "cửa",
  windows "cửa sổ", awning "mái che", ladder "cái thang", umbrella "cái ô", balloon "khinh khí cầu"/"bóng bay", basket
  "giỏ", kite "con diều", bows "nơ", leaves "tán lá", trunk "thân cây", chimney "ống khói" …).
- Prompts (3 wordings each): `p.colors {color}` "Red paint! Find the red dot!" / "Màu đỏ nè! Bé tìm chấm màu đỏ nhé!";
  `p.animals` with the clue; `p.count` "Paint {n} {spot}!" (balloons / flowers / apples / buns; VI "quả bóng / bông hoa /
  quả táo / cái bánh"); others as Nini's. `wrong.dot[]` "That one has a {got} dot. Let's find {want}!".
- `say.paint` names the colour + part ("Red roof — beautiful!"), counting `count.<n>`, `alive.<kind>[]` for drive / hop /
  fly / float / glow ("Beep beep! There it goes!", "Hop hop!", "Up it floats!", "Look, the lights are on!"),
  `weather.0..3` ("Good morning, city!", "Sunny noon!", "Pretty pink sunset!", "Good night, stars!"), `surprise.pigeon`,
  `pigeon.tap` ("Coo coo!"), `surprise.pot`, `flower.tap`, `enter[]` ("Here comes a new picture!"), logo lines
  "Kiki" / "Paints the City", VI "Koala Kiki" / "Tô Màu Thành Phố".

## 7. Integration (lead) — title (Kiki waving beside a painted bus on the easel, city at sunset, ▶ Play, star total,
language toggle, hold-⚙), settings with volume, HUD, bubble, pause with −/+, chapter banner (time-of-day icon), Talk time,
session done (the gallery: all pictures of the session parade along the street, confetti). Audio: brush flick "fwip", blob
whoosh, wet "splat" + rising fill shimmer (pitch per colour), count chimes, wrong "boing", sweep glissando, alive sounds
(beep-beep + engine purr, hop boings, flutter, float whoosh, glow chime), pigeon coo, pot pop + chime, ambient city hum
(soft distant traffic, birds in the morning, crickets at night), music per time of day (soft ukulele/marimba, ducked).

## 8. Performance — ≤ 14 parts per picture, Path2D cached, fills drawn with one clip each, ≤ 120 particles, ≤ 8 blobs.
