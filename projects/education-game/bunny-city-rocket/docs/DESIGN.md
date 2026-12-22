# Bibo's City Rocket — Design Spec (the contract between modules)

> **§0 CITY DELTA (2026-12-22) — wins over everything below.** This folder is a copy of `../bear-jungle-rocket/` (Bobo's Jungle
> Rocket). Identifiers were already renamed mechanically: `BJ → BC`, `bj: → bc:`, Bobo → **Bibo**, toucan → **pigeon**,
> gibbon → **squirrel**, fireflies (surprise) → **snowflakes**, coconut → **carrot**, mushroom → **umbrella**, CanopyArt →
> **CityArt** (`city_art.js`), and quoted mood keys 'morning'/'noon'/'sunset'/'night' → **'spring'/'summer'/'autumn'/'winter'**
> (env files `env/far_<season>.svg`, `env/mid_<season>.svg`). Everything below that still says jungle / canopy / treehouse /
> liana / Bobo / sun bear / morning… is read through this table. The engine (state machine, flights, trail, finale, voice policy,
> layout maths, tests) stays as it is; only the look, names, words, sounds and the four moods change.
>
> | jungle (old) | city (new) |
> |---|---|
> | Bobo the sun bear in an aviator cap | **Bibo**, a little **cream bunny** (fur `#F3ECE3`, shade `#DCCFC2`, outline `#8C7A6E`), long upright ears with dusty-rose insides `#E8B9AE`, a pale caramel tail puff; big eyes `#2A1E1A` with catch-light, rosy cheeks `#EBA79A`, tiny pink-brown nose `#C98A80`, two little front teeth. She wears a round **cream pilot helmet** `#EFE4CF` (outline `#9C8A6C`) with a dusty-teal stripe `#7FA8A2` and two **ear holes** her ears poke through, goggles pushed up (frames `#8A6A4E`, lenses `#9CC7C2`), and a short **caramel scarf** `#C79A6B` (outline `#8C6844`) that flutters. Never an answer colour. VI: "Thỏ Bibo", "bạn Bibo"; she is a girl (EN she/her). |
> | bamboo rocket | **tin toy rocket**: cream-silver body `#E6E1D8` (shade `#CBC4B8`, outline `#7C756B`) with riveted bands `#B9B2A6` and one round porthole, an open cockpit behind a curved windshield (glass `#DDEFF2` at 0.7), 3 fins in dusty teal `#7FA8A2` (outline `#4F7470`), a cream nose cone topped by a little **carrot-leaf tuft** in sage `#9DB78A` (outline `#5E7A52`), nozzle `#8A7A66`. Same anchors/viewBoxes as before. Exhaust unchanged (cream puffs, warm sparkles). |
> | sky-isle (jungle earth chunk, roots) | **floating rooftop isle**: top oval = a flat city roof (warm grey `#CFC6B8`) with the cream landing pad `#EFE2C6` (ring `#CDB68E`, outline `#9C8763`) in the middle, a low **brick parapet rim** `#B88A78` (outline `#7E5A4E`, muted — never answer red/orange); underside = a chunk of a little building in cream plaster `#E9DCC8` / shade `#CDBFA9` with 1–2 tiny arched windows (warm glow `#FFE3A6` in winter / when `night` > 0) tapering to a rounded point; dangling: 2–3 ivy strands `#8FAE78` and one string of tiny warm bulbs `#FFE8B0` that sway (opt.sway, dip lag). A tiny chimney or a potted plant on the roof edge (never where the thing stands). Stepping stone: scale 0.5, golden glow `#F4D27A` + 2 sparkles. Same API (`drawIsle` etc.). |
> | treehouse + platform (home) | **Bibo's apartment building**: the home column/band shows the top of a narrow cream-and-terracotta townhouse (`#E9D8C0` walls, muted brick `#B88A78` trim, teal shutters `#7FA8A2`, warm lit windows) whose **flat roof** is the launch platform (`drawPlatform`: roof slab with a round painted launch ring under the pad) and a little balcony. |
> | garland vine + leaf lanterns | a **string of paper lanterns** hanging down from a bracket on Bibo's balcony (`drawVine` draws the cord with tiny bulbs; `drawLantern` = a round Vietnamese-style paper lantern with cream ribs and a tassel showing the thing's icon; colour things: the lantern glows that colour) — same slots and API. |
> | canopy foreground along `canopyY` | the **street foreground**: a row of shop roofs and fronts along the bottom (bakery, café with striped awning in muted cream/teal/caramel, flower shop, bookshop), street lamps, a soft traffic light (muted lamp colours), street trees per season, a pavement and road strip at the very bottom with a slow little bus / car or two passing far behind? (optional, calm). `canopyY` keeps its name = the shop roofline; isles rise from behind it. |
> | far / mid hills | **far**: a hazy skyline (towers, a clock tower, a TV tower, a bridge) in calm blue-grey/cream; **mid**: rows of townhouses and apartment blocks with windows, water tanks, rooftop plants. Tileable, bottom-anchored. |
> | lianas (top edges) | **overhead street wires** across the top band (the squirrel's wire = `CityArt.squirrelLiana(layout)`, same {x0,x1,y0,y1,sag,y}) with a couple of small hanging bunting flags (cream/teal) at the screen edges, never in the sky centre. |
> | toucan on the hut roof | **pigeon** (soft grey-blue `#9AA3AE` body, lilac-grey neck sheen kept very muted `#A9A2B6`, cream belly, coral-beige feet `#D9A08A`) perched on the roof edge of Bibo's building (`CityArt.pigeonPerch`), faces LEFT, call frame = puffed chest, beak open: "coo-coo". |
> | gibbon on a liana | **squirrel** (warm red-brown fur muted to chestnut `#A86F4C`, cream belly `#F1E0C6`, big fluffy tail) hanging by one paw from the overhead wire, swing frame = tail out, happy chatter. |
> | night fireflies swarm | **winter snowflake swirl**: 12–16 big soft glowing snowflakes (cream-white `#F7FBFF` with a pale blue glow `#CFE3F5`) swirling; tap → they gather into a heart. Particle kind stays `firefly` for the trail / stone sparkles (draw as warm sparkle dots). |
> | coconuts on a wooden sign | **carrots** on a little cream **shop sign** (`#F3E6CC`, outline `#9C7A5A`): each carrot a chunky cone `#E98A3A` (outline `#A85A1E`) with a sage leaf tuft — clearly separate, countable. |
> | objs flower mushroom ball kite drum | objs **flower umbrella ball kite drum** (umbrella = a little open umbrella with a hooked handle, canopy in the answer colour) |
> | morning → noon → sunset → starry night | **spring → summer → autumn → winter** (weather 0..3): **spring** soft blue-peach sky, blossom street trees (muted blossom `#F1D3D3` — calmer than answer pink), drifting petals + butterflies; **summer** clear warm blue, full green trees, sun motes, sunshine glints; **autumn** soft apricot-lilac afternoon sky, ochre/amber trees (`#C9A060`/`#B8875A`, muted — never answer orange `#FF9A2E`), leaves tumbling along on a breeze; **winter** pale grey-blue sky `#AFC3D6 → #E4ECF2` (NOT a night sky; dusk-ish soft light), snow caps on every roof and isle, bare trees with snow, warm lit windows, gentle snowfall. No stars except a few faint ones in winter is optional. Answer colours must stay readable on every season. |
> | jungle sounds (birds, cicadas, doves, crickets) | city ambience, soft: spring = birds + a far bicycle bell; summer = a gentle street hum + an ice-cream-van chime now and then; autumn = breeze + leaves rustle + a far tram ding; winter = quiet snow hush + soft jingle bells. Music beds stay gentle C major. |
> | leaf wipe | **season wipe**: big blossom petals / sun sparkles / autumn leaves / snowflakes sweep across (by season). |
>
> Colour rules, the answer palette, the isle/thing hit maths, the voice policy and every test hook are unchanged. Agents edit
> only the files they own (§5 owners list below; `canopy_art.js` → `city_art.js`, `bobo_points.js` → `bibo_points.js`).


Requirement: `../REQUIREMENT.md`. Namespace **`window.BC`**, storage prefix **`bc:`**. Classic `<script>` files, no build step,
node-safe at load (touch the DOM lazily). The code base is a copy of `../../duckling-camp-rocket/` (Mimi's Splash Rocket) with
`DK → BC` / `dk: → bc:` already replaced. **Base docs** (read them first; when a detail is missing here, do what they do):
`../../duckling-camp-rocket/docs/{DESIGN,MECHANICS,VOICE}.md` (state machine, hooks, Talk time, help values, pacing, layout
bands, content tables, speech policy). The jungle look and the morning → noon → sunset → night weather come from
`../../monkey-jungle-leaves/` (copies in `ref/`: `jungle_weather.js`, `jungle_art_env.js`, `jungle_env/*.svg`, `jungle_DESIGN.md`).
Target: iPhone + iPad Safari first, portrait and landscape.

## 1. What changes versus Mimi's Splash Rocket
| Mimi's Splash Rocket | Bibo's Jungle Rocket |
|---|---|
| picnic **mats** unfold on a meadow (ground, depth scale) | **sky-isles**: little floating jungle islands RISE out of the treetops and hover in the sky band (bob + slow sway, no depth scale) |
| tap the mat → aim → **pump ×3** → flight | tap the isle → **aim** (0.45 s: the rocket turns towards it, engine sputters) → **flight** at once. **No pump phase.** |
| ballistic water rocket + parachute, then hops home to the pad | **piloted bamboo rocket** with Bibo in the cockpit: guided powered flight on a smooth curve (thrust along the nose, banking), a brake-and-settle landing on the isle (**dock**). The rocket **stays** there: the next flight starts from where it is |
| other mats fold up | the other isles **sink** back down into the canopy (0.6 s, gentle, fading) |
| visited mat | the visited isle shrinks to a glowing **stepping stone** (scale 0.5, golden moss glow) the rocket keeps sitting on until it flies on |
| pennants on the flagpole | the thing flies into a **leaf lantern** on the **garland vine** hanging from the treehouse (collected in order) |
| — | a **trail**: each flight leaves a dotted glowing firefly path (sampled flight polyline) from start to stop; it stays until the wipe |
| camp finale: pennants counted, fountain | **finale**: the trail lights up stop by stop from home (a spark runs along it), each lantern swings + is counted as its stop lights; Bibo **loops-the-loop** home to the pad; a **firefly burst** (`fireworks`) |
| weather sweep wipe | **leaf wipe**: big jungle leaves sweep across; trail, stones and lanterns cleared |
| mountain camp, sunny → breezy → rain → rainbow | **jungle treetops**, morning → noon → sunset → starry night |
| marmot / goat / bird | **pigeon** (lands on the treehouse branch) / **squirrel** (swings across on a liana) / night chapter **snowflakes** (swarm; tap → a heart) |
| Mimi the duckling | **Bibo**, a little sun bear |
| pinecones on a sign | **carrots** on a wooden sign |
| objs flower umbrella ball mug lantern | objs **flower umbrella ball kite drum** (no "lantern" thing: the garland items are lanterns) |

## 2. Screen and layout (`world.layout`)
- Short side 720 logical px; landscape `H=720, W=clamp(round(720×aspect),960,1600)`; portrait `W=720,
  H=clamp(round(720/aspect),960,1600)`. Screen space = world space, y down. `ins` = safe-area insets. Bubble / HUD / `play` /
  `hudKeep` exactly as the base (MECHANICS §3).
- **Home** (`layout.home`, = the base's `camp` rect, same sizes: landscape left column homeW 272 (≥ 230 squeezed); portrait bottom
  band homeH 280 (tall ×1.15)): Bibo's **treehouse**: a big tree trunk with a wooden platform. `layout.pad` = the rocket's nozzle
  bottom when parked on the platform: landscape `(ins.left + 150, H − ins.bottom − 70)`; portrait `(ins.left + 170, H − ins.bottom − 80)`.
  `layout.platform = {x0, x1, y}` (the plank top under the pad, ≥ 160 wide).
- **Garland vine** (`layout.vine = {x, y0, y1}`): a liana hanging from a branch. Landscape `x = ins.left + 44`, `y0 = play.y0 + 6`;
  portrait `x = W − ins.right − 60`, `y0 = home.y0 − 4·56 − 70`. Lantern slot j (j < 4): `slots[j] = {x: vine.x, y: y0 + 46 + 56·j}`
  (the lantern's hang point; lantern 48 wide × 60 tall below it). `vineBox` = vine + 4 lanterns (+12 px), a keep box isles avoid.
- **Sky** (`layout.sky`) = the rest of `play` (landscape: right of the home column; portrait: above the home band) down to the
  **canopy line** `layout.canopyY` (landscape `H − ins.bottom − 70`, portrait `home.y0 + 30`): the treetop foreground drawn along the
  bottom; isles hover above it (their whole footprint ≥ 24 px above `canopyY`). Isles RISE from below `canopyY`.
- `layout = { W, H, ins, portrait, tall, phone, bubble, hud, play, home, sky, canopyY, pad, platform, vine, slots, vineBox, biboH
  (Bibo's upper body drawn in the cockpit, = 0.62·rocketH), rocketH (150; phones 165; incl. Bibo's head), rocketS, S, itemH, hitR }`.
  `S` = isle WIDTH: ages ≤ 4: 190, 5: 176, 6+: 160 (−6 px steps to 140 when 3 isles + obstacles don't fit; phones portrait ×1.15);
  `itemH` = 0.55·S; `hitR` = 0.6·(S·0.85) + 14, phones ≥ 92 — the hit circle is centred on the isle top centre − 0.35·itemH (covers
  thing + top). Nearest centre wins.
- **Isle homes** per flight: m isles by farthest-point sampling inside `sky`, footprints (S wide, from top of thing to the bottom of the
  dangling roots ≈ 0.45·S below the top) ≥ 40 px from bubble / HUD / hudKeep / screen edges / vineBox, ≥ 24 px above canopyY, hit
  circles ≥ 20 px apart, footprints never overlap, and ≥ 30 px from every **obstacle**: the stepping stones of this round, the rocket's box
  (where it sits now), the pad. The right isle's position varies (not always nearest / farthest); flights should be 200–900 px long.
  Unit-test fit on the base's 11 viewports × 5 ages × m 2–3 × k ≤ 4 (with stones accumulating) × 40 seeds.

## 3. Art style guide (ALL artists)
- **Original only.** Web search (a sub-agent or WebSearch) for reference only; never copy a known character/brand (no Winnie-the-Pooh,
  no Paddington, no Baloo, no Care Bears, no Masha's bear, no "We Bare Bears", no Toy Story rocket). Own design.
- Flat cartoon, chunky rounded shapes, big friendly eyes with a white catch-light, rosy cheeks. Outline ≈ 4 px (at viewBox 256–300) in
  a darker tone of the fill (never pure black). One-step cel shading + one soft highlight upper-left.
- SVG: no `<text>`, fonts, scripts, external refs; ≤ 1 light `feGaussianBlur`; `width`/`height` = viewBox.
- **Answer palette (exact hex, base/dark/light)** — `BC.PALETTE` in `content.js`, unchanged:
  red `#E84A4A/#A8282E/#F7A0A0`, blue `#3C8DE8/#1F5BA8/#A6CCF5`, yellow `#FFD23F/#C99A12/#FFEB9C`, green `#4CC26B/#2A8343/#A8E6B8`,
  orange `#FF9A2E/#C4650C/#FFCB8E`, purple `#8E44AD/#6840A8/#D2BDF3`, pink `#FF8FC0/#C9558A/#FFCCE2` (pink from age 5). CVD pair rules
  below age 5 unchanged (never blue+purple, red+green, yellow+orange, green+orange, red+orange in one round).
- **Bibo** (never an answer colour): a small round **sun bear** cub, warm cocoa fur `#8A5E48` (shade `#6E4836`, outline `#4E3226`),
  a cream muzzle `#F2DEC4` with a dark-cocoa nose `#3E2820`, a pale **cream-gold chest crescent** `#F3DDB0` (the sun-bear mark;
  clearly paler than answer yellow), round ears with cream insides, big eyes `#2A1E1A` with catch-light, rosy cheeks `#E9A090`.
  He wears a **cream aviator cap** `#EFE4CF` (outline `#9C8A6C`) with round goggles pushed up (frames `#8A6A4E`, lenses soft teal
  `#9CC7C2`) and a short scarf in dusty teal `#7FA8A2` that flutters in flight.
- **Bamboo rocket**: 3 bamboo segments `#D9C48A` (nodes `#B39A5E`, outline `#7E6A3E`), a round **carrot-shell nose cone** `#9A6A48`
  with a cream band, an open **cockpit** at the top behind a curved leaf-shaped windshield (glass tint `#DDEFF2` at 0.7), 3 big leaf fins
  in muted sage `#9DB78A` (outline `#5E7A52` — calmer than answer green), a little nozzle `#8A7A66`. Exhaust = round soft cream puffs
  `#FFF6E6` + a few warm sparkles `#FFE8B0` (never answer-saturated).
- **Sky-isle** (target): a floating chunk of jungle earth seen from slightly above: a flat oval **top** (w = S, h ≈ 0.34·S) with a cream
  **stone landing pad** `#EFE2C6` (ring `#CDB68E`, outline `#9C8763`) in the middle where the thing stands, a thin mossy rim
  `#8FAE78` (muted), and below it an earthy underside `#9C7A5A` / `#7E5E44` tapering to a point with 2–4 dangling roots/vines
  (sway), a few tiny flowers in soft cream/peach. Never tinted by mood except a soft cool rim light at night (things keep full colour).
  Active: dashed white ring on the pad. Hint glow: warm pulse `#F4D27A`. Stepping stone (visited): the isle at scale 0.5 with golden
  moss glow `#F4D27A` and a firefly or two.
- **Jungle** (calm, muted — the answer colours must pop): canopy greens `#6F9A6A / #5E8A5E / #4E7556` (morning lighter, night
  `#2E4A48` blue-green), never answer green `#4CC26B`; tree trunks `#7A5A44`; treehouse planks `#B8915E` (outline `#7A5A3A`), a leaf
  roof `#7FA06C`. Skies as monkey-jungle-leaves: morning soft peach-blue, noon clear light blue, sunset warm apricot→lilac (keep the
  isle tops readable), night deep blue `#24325A → #3D4E7A` with stars and a moon. Background must stay calmer / yellower / greyer than
  the answer colours; at night isle tops keep a soft light so all answer colours stay readable (contrast ≥ 3:1 vs pad).

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Bibo, rocket, surprises & icon — character artist A (`tools/art_bibo.py`, sheets `tools/bibo_sheet.js` → `docs/art/`)
| File | viewBox | Notes |
|---|---|---|
| `characters/bibo_ride_{idle,blink,talk,happy,cheer,think,oops,wave,giggle,look}.svg` | 0 0 200 200 | Bibo's **upper body** (waist up: head, cap, scarf, arms) facing RIGHT ¾ view, as he sits in the cockpit; **waist anchor (100, 188)** = where the cockpit rim hides him; identical head/body in every frame; arms change: idle hands on the rim; talk mouth open; happy; cheer = both arms up, eyes ^^; think = paw at chin; oops = "hmm?" head tilt, one paw up (never sad); wave; giggle; look = looking ahead/up, goggles DOWN over the eyes (flight frame, smiling, scarf blown back). |
| `characters/bibo_{stand,dance,title}.svg` | 0 0 300 300 | full body standing (feet anchor (150, 290)): stand (idle), dance (finale / session done), title (waving, one paw on the bamboo rocket beside him — the rocket may be cropped by the frame) |
| `characters/rocket_back.svg`, `rocket_front.svg` | 0 0 160 280 | the rocket NOSE UP, **anchor = nozzle bottom (80, 276)**; back = whole rocket incl. cockpit inside; front = only the cockpit's front rim + windshield (drawn over Bibo's waist). The cockpit seat point `seat` = where Bibo's waist anchor goes. Rocket ≈ 110 wide incl. fins. |
| `characters/flame.svg` | 0 0 60 100 | the small exhaust flame (soft cream → peach → warm yellow core, flat, friendly), anchor top-centre (30, 0) = nozzle |
| `characters/pigeon.svg`, `pigeon_call.svg` | 0 0 160 140 | a round pigeon, black-brown body `#3A3230` with a cream bib, bill in soft **peach/apricot gradient** (not answer orange: `#F3B27A` → `#E9C98A`), perch feet (80, 136), facing LEFT; call = bill open, head up |
| `characters/squirrel.svg`, `squirrel_swing.svg` | 0 0 180 200 | a fluffy cream-beige squirrel `#D9C2A0` with a dark face ring, long arms; hang point = its raised hand (90, 6); swing = legs tucked, other arm out, happy face |
| `ui/star.svg`, `ui/star_empty.svg` | 0 0 64 64 | keep the existing ones |
| `icon.svg` | 0 0 512 512 | Bibo flying his bamboo rocket over jungle treetops along a sparkly dotted trail towards a floating isle, warm sky, full bleed, no text |
Also write `game/js/bibo_points.js`: `BC.BIBO_POINTS = { waist: [100, 188], box: [x0,y0,x1,y1] (ride frames), stand: {feet:
[150,290], box} }` and `BC.ROCKET_POINTS = { nozzle: [80, 276], seat: [x, y], nose: [80, yTop], com: [80, y], w }`. Delete
`characters/mimi_*`, `chute*`, `marmot*`, `goat*`, `bird*`, `rocket.svg`, `game/js/mimi_points.js`, `tools/art_mimi.py`,
`tools/mimi_sheet.js` (and update `tools/render_icons.js` if it names Mimi).

### 4.2 Animals — REUSED (`animals/<a>.svg`, `<a>_step.svg`, 0 0 200 200, feet (100, 194)): unchanged.

### 4.3 Isles, things & treehouse props (canvas code) — character artist B: `game/js/isle_art.js` → `BC.IsleArt`
Start from `mat_art.js` (copy its thing / icon / badge / hint-hand / dots code; then **delete `mat_art.js`,
`tests/unit/mat_art.test.js`, `tools/mat_sheet.js`**). Pure canvas, cached per thing + size (offscreen bitmaps), node-safe at load.
```
BC.IsleArt.drawIsle(ctx, S, opt)   // origin = the CENTRE of the isle's TOP oval (where the thing stands). opt = { seed, rise 0..1 (0 = still
                                   //   hidden below: drawn only as is; the world moves it), dip (px, the spring push down on landing — draw
                                   //   the roots lagging), wob (−1..1 wrong-tap wobble: tilt the top + roots swing), sway (root sway phase),
                                   //   gold 0..1, glow 0..1 (hint warm pulse), active 0..1 (dashed white ring), night 0..1 (cool rim light),
                                   //   stone 0..1 (visited stepping-stone look: golden moss glow + snowflakes), alpha }
BC.IsleArt.drawThing(ctx, thing, size, opt)   // origin = BOTTOM-CENTRE (stands on the isle top centre); opt { glow, wiggle, alpha }
  //   kind 'obj'   : obj ∈ flower | umbrella | ball | kite (a diamond kite with a bow tail) | drum (a little hand drum) — in `color`
  //   kind 'shape' : a chunky standing shape block (circle|square|triangle|star|heart|oval|rect|diamond) in `color`
  //   kind 'dots'  : a small wooden sign `#F3E6CC` (outline `#9C7A5A`) with n CARROTS `#8A5E3B` (1–12, dice/rows layout, each
  //                  clearly separate, a light highlight); opt.numeral / thing.numeral → a big numeral above them
  //   kind 'tile'  : the same wooden sign with `text` ("A", "a", "3+2", "7−4", ≤ 20) in big rounded dark glyphs
  //   kind 'animal': BC.Assets.img('animals/<a>') fit in the box, feet at the origin;  big:false → × 0.6 (age-3 size)
BC.IsleArt.drawLantern(ctx, thing, w, opt)   // a leaf-wrapped round paper lantern hanging from its top point (origin = hang point),
                                             //   showing a small icon of the thing (colour things: the lantern glows in that colour);
                                             //   opt { swing (rad), glow 0..1 (finale count pulse), night 0..1, t }
BC.IsleArt.drawVine(ctx, x, y0, y1, opt)     // the garland liana with little leaves; opt { t, sway }
BC.IsleArt.drawPlatform(ctx, x0, x1, y, opt) // the treehouse launch platform: planks + a round leaf launch ring under the pad; opt { glow }
BC.IsleArt.drawTrail(ctx, pts, opt)          // the dotted firefly path along a polyline pts [{x,y}…]: soft warm dots every ~22 px;
                                             //   opt { alpha, lit 0..1 (finale: the part up to lit·length glows brighter + a spark at the
                                             //   head), t (twinkle), night 0..1 }
BC.IsleArt.drawAim(ctx, pts, opt)            // the dashed aim preview curve (white dashes with a soft shadow, fading); opt { t, alpha }
BC.IsleArt.drawPuff(ctx, x, y, r, a, kind)   // exhaust: 'puff' (soft cream cloud ball) | 'spark' (tiny warm 4-point sparkle)
BC.IsleArt.drawFirefly(ctx, x, y, r, a)      // glowing dot + tiny wings (snowflakes surprise, finale burst, stones)
BC.IsleArt.drawHomeBadge(ctx, home, r, opt)  // keep
BC.IsleArt.drawIcon(ctx, choice, size)       // Talk-time / picture choices: any thing, {kind:'color', color}, {kind:'number', n}
                                             //   (numeral + carrots), {kind:'home', home}, {kind:'size', big}
BC.IsleArt.drawHintHand(ctx, x, y, press, alpha)  // keep
```
Contact sheets: `tools/isle_sheet.js` (Playwright) → `docs/art/isle_*.png` at in-game size and 3× on the 4 mood skies.
Unit test `tests/unit/isle_art.test.js`: every function against a recording mock ctx for every thing / colour / shape / n 1–12 /
animal, no NaN, node-safe.

### 4.4 Environment — environment artist (`tools/art_env.js`, `tools/env_scenes.js`, `game/js/city_art.js`)
For `m ∈ morning|noon|sunset|night` (start from `ref/jungle_env/` + `ref/jungle_art_env.js`; adapt, keep original):
- `env/far_<m>.svg` (0 0 1200 720): misty far jungle hills + a few giant emergent trees, bottom-anchored, horizontally tileable (seam
  0/1200), transparent top. Sky colours in a comment `<!-- sky #top #bottom -->`.
- `env/mid_<m>.svg` (0 0 1200 300): a rolling canopy of tree crowns (a waterfall glint allowed), tileable, bottom-anchored.
- `env/sun.svg`, `env/moon.svg`, `env/cloud_a.svg`, `env/cloud_b.svg` (0 0 300 140), particles (0 0 32 32): `mote sparkle star leaf
  petal butterfly confetti_a confetti_b dot firefly`. Delete the camp-only env files (tents, campfire, pine, rock, flowers, windsock,
  rainbow, cloud_rain, `*_{sunny,breezy,rain,rainbow}.svg`, `meadow_art.js`).
- **`game/js/city_art.js` → `BC.CityArt`** (canvas, node-safe, cached):
  ```
  BC.CityArt.drawCanopy(ctx, layout, mood, opt)  // the treetop foreground along the bottom: lumpy leaf crowns whose tops sit around
     // layout.canopyY (± 30, seeded), filling to the screen bottom; a few big leaves / bromeliads; AND the treehouse in layout.home: a
     // big trunk, branches, leafy crown behind, the plank platform (IsleArt.drawPlatform may be used) under layout.pad, a rope ladder,
     // a little hut with a leaf roof beside/behind the platform (never covering the pad ± 90 px or the vine), and the branch the garland
     // vine hangs from at (vine.x, vine.y0). opt = { t, night 0..1, quality }. Cache the static part per (size, mood) as an offscreen
     // bitmap; animate only gentle leaf sway / the hut's window glow at night.
  BC.CityArt.drawLianas(ctx, layout, mood, opt)  // 2–3 decorative hanging lianas at the screen top edges (behind isles, never in the sky
     // centre); opt { t }
  BC.CityArt.homeProps(layout)                   // → [{kind, x, y, w, h}] placed props (tests check pad / vine stay clear)
  BC.CityArt.squirrelLiana(layout)                 // → {x0, x1, y} the liana the squirrel surprise swings along (top band, below the HUD)
  BC.CityArt.pigeonPerch(layout)                 // → {x, y} a perch on the treehouse branch, clear of the vine lanterns
  ```
- `tools/env_scenes.js`: composed scenes at 1556×720, 960×720, 720×1556 per mood (fake isles, fake rocket box, vine) + seam test into
  `docs/art/`, and exports the `RECIPE` (layer heights, sky colours, sun/moon position per mood, tall-portrait background ×1.36 rule)
  that `render.js` copies verbatim.

## 5. Code architecture (`game/js/`)
| File | Owner |
|---|---|
| `rng.js`, `content.js`, `world.js`, `weather.js`, `bot.js` (+ `tests/unit/run.js`, `tests/sim/*`, `docs/MECHANICS.md`) | mechanics engineer |
| `i18n.js`, `voice.js`, `input.js` (+ `tests/unit/i18n_voice.test.js`, `docs/VOICE.md`) | voice & input engineer |
| `isle_art.js` (+ `tools/isle_sheet.js`, `tests/unit/isle_art.test.js`) | character artist B |
| `characters/*`, `icon.svg`, `bibo_points.js` (+ `tools/art_bibo.py`, `tools/bibo_sheet.js`) | character artist A |
| `env/*`, `particles/*`, `city_art.js` (+ `tools/art_env.js`, `tools/env_scenes.js`) | environment artist |
| `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `index.html`, `style.css`, `tests/e2e/*` | integrator |
Script order: rng, i18n, content, bibo_points, world, weather, bot, storage, assets, audio, voice, input, isle_art, city_art,
render, ui, main.

### 5.1 Content (`content.js` → `BC.Content`) — as the base with:
`BC.OBJS = ['flower','umbrella','ball','kite','drum']`; dots = carrots (names only change in i18n); `round.launches` (alias
`flights`) unchanged in shape (exactly ONE target per flight, k × m tables, warm-up k 2 m 2, self-checks, variety, CVD rules,
countSeq = flight j's target is `dots n = j+1` with numeral, countSel = every target has `dots n = a`, counted aloud on the isle).
Surprises: chapters 0–2 rotate `pigeon` / `squirrel` (seeded start); chapter 3 (night) `snowflakes`. 'initial' (age 6+) uses flower / umbrella /
ball / kite / drum (VI: hoa → H, nấm → N, bóng → B, diều → D, trống → T) + animals. `makeTalk` unchanged (count talk shows a carrot sign).

### 5.2 `BC.World` (headless, deterministic; fixed sub-steps 1/120 s; `_p*` twins + `alpha`)
Public API as the base (MECHANICS §2) with these names: `isles` (was `mats`), `isleById(id)`, `bibo` (was `mimi`), `rocket`, `garland`
(was `pennants`), `trail`, `stones`, `puffs` (was `drops`), `finale` (was `fountain`/camp state), `pigeon`, `squirrel`, `snowflakes`,
`flight` (current launch index, was `launch`; k = done), `chosen`, `aimPts` (was `arc`), `aimAlpha`, `flyer` (the thing flying to its
lantern), `hintHand`, `assistId`, `wipe`, `surprise`, `finger`; statics `World.isleHomes`, `World.planFlight`, `World.biboPoints()`,
`World.rocketPoints()`. Remove pump / chute / drops / rings / fountain / marmot / goat / bird.
States `intro | round | roundDone | talk | levelDone | sessionDone`; round phases **`'rise' | 'play' | 'aim' | 'flight' | 'collect' |
'finale' | 'wipe'`**.
- **Isles** `{ id, flight, i, thing, target, x, y (top centre incl. motion), hx, hy (home), seed, state 'hidden'|'rise'|'rest'|'sink'|
  'gone'|'docked'|'stone', rise 0..1, dip, dipV (spring ω ≈ 12, ζ 0.3), wob, wobV, gold, glow, active, alpha, scale (1; stone 0.5),
  thingHop, thingA, wig, wigV, sway }`. Resting isles **hover**: bob ± 4 px at 0.35–0.5 Hz + sway ± 0.03 rad (own phase).
- **rise** (≈ 0.35 s lead + 0.18 s per isle): each isle comes up from below `canopyY` to its home with a back-out spring (≈ 0.55 s, small
  overshoot), leaves puff off it; event `rise {id, x, y}`; the thing is on it already. Then `ask {promptKey, params, first}` (only before the
  FIRST flight of a round; later flights: `next {flight, left}`) → `play`.
- **Bibo** `w.bibo = { mood idle|talk|happy|cheer|think|oops|wave|giggle|look|dance, moodT, blink, lean (spring) }` — he is always in
  the rocket during a round (drawn at the rocket's seat); `dance` only in the finale loop/session done (render may use the stand/dance
  frames on the title / session-done screens).
- **Rocket** `w.rocket = { x, y (nozzle bottom), _px, _py, rot (0 = nose up, clockwise +), _prot, state 'parked'|'aim'|'fly'|'brake'|
  'docked'|'loop'|'home', vx, vy, thrust 0..1 (flame size), sq (squash spring for landings), sqV, scarf (flutter phase), on (isle id or
  null = the pad), t }`.
- **play**: one active pointer judged on `pointerDown` (as the base): target isle → **right** `{id, thing, x, y, flight, k, left,
  home?, count?}` → isle `active` → phase **aim** (0.45 s): the rocket rotates towards the flight's initial heading (spring), sputters
  (thrust 0.2 flicker, 2–3 tiny puffs), Bibo `look`; `w.aimPts` = 16 points of the planned path, event `aim {id}` → **flight** (event
  `launch {id}`). Wrong isle → **wrong** `{id, got, want, streak, x, y}`: wob kick, thing wig "no-no", Bibo `oops` + lean towards it (the
  same isle again < 1 s → `squish` only). Rocket / Bibo box → `pokeBibo` (giggle + a little bounce, never a miss); sky / canopy / stones →
  `soft`; 3 soft → hint, 4 → assist (base values). Hint, idle nudges, cooldowns as the base.
- **flight** (1.2–2.4 s, physical, deterministic): `planFlight(from, to, L)` gives a smooth curve: lift off along the current nose
  direction (from the pad: straight up first ≥ 70 px), a cubic Bézier whose control points arc ≥ 80 px ABOVE the straight line (never
  below `canopyY − 20`, never into the bubble band: y ≥ play.y0 + 30), arriving from above 60–90 px over the landing point. The rocket
  follows it with a speed profile (ease-in 0.3 s, cruise ≤ 760 px/s, ease-out), `rot` = the path tangent through a spring (ω 10, ζ 0.8)
  so it banks smoothly; the last 60–90 px are a **brake**: nose turns upright, thrust flares (puffs fan out downward), vertical settle
  at 120 → 0 px/s; touchdown **exactly** at `landPt(isle)` = (isle.x + side·0.28·S, isle.y) (side = the side the rocket comes from) →
  event `dock {id, x, y, err}` (err ≤ 2 px unit-tested, also after a rotation mid-flight: re-target smoothly). Puffs: during flight
  every 0.03 s a puff behind the nozzle (`w.puffs[] {x, y, vx, vy, r, a, life, t, kind}` cap 90; drift + grow + fade 0.7 s), sparks
  at the brake. `w.trail` gets the sampled path (a point every 16 px) of this flight: `w.trail[j] = {pts:[…], from, to}`.
- **dock**: the isle `dip` kick (spring; the rocket rides it), rocket `sq` squash, 6 leaf/sparkle bits; the other isles of this flight
  **sink** (0.6 s: ease down by 180 px + fade, event `sink {id}`); this isle becomes `docked`.
- **collect** (≈ 0.9 s): the thing hops 20 px, (countSel: carrots counted aloud `count {i, x, y}` every 0.4 s first; animals: `homeBadge`
  1 s), then flies on an arc to the next free lantern slot (`flyer`), event `garland {id, slot, thing, x, y}`; `w.garland[] = {thing,
  slot, swing, swingV, glow, t}` (pendulum swing kick on arrival). Then the isle shrinks to a **stone** (scale 1 → 0.5 in 0.4 s, state
  'stone', golden) with the rocket still sitting on it (the rocket rides the isle top); `flight++`; if flight < k → the next flight's isles
  **rise** (no new `ask`; event `next`), else → **finale**.
- **finale** (≈ 2.6 s; `w.finale = {t, lit (0..1 along the whole trail), stop}`): event `finale`; a spark runs along the trail from home
  stop by stop (`lit` grows); on reaching stop j: that stone flashes, lantern j swings + glows, event `count {i: j, camp: true, x, y}`;
  then the rocket lifts off and flies a **loop-the-loop** (a full circle r ≈ 70–90 px in the open sky) and lands on the pad (event
  `loop`, then `homeLand`), Bibo `cheer`; then the **firefly burst** (event `fireworks {x, y}`: 40 firefly sparkles up from the
  treehouse) → `roundDone {round, stars, misses, x, y}` (stars 3/2/1; assisted ≤ 2).
- **wipe** (≈ 1.3 s): event `wipe {mood}`; `w.wipe = {t, dir}` (render draws big leaves sweeping across); at t 0.5 the world swaps
  (trail, stones, garland cleared, rocket parked on the pad) → `rise` of the next round, or Talk time after round 4 / the base's time rules.
- `interactive` = state 'round' && phase 'play'.
- **Surprises** (one round per chapter, never the warm-up; 2–5 s after the ask, any phase but wipe / rise): `pigeon` — flies in on an arc
  and perches at `CityArt.pigeonPerch(layout)` (fallback: the home column top) for ~10 s, flies out; tap (r 50) → `pigeonTap` (bobs,
  calls). `squirrel` — swings in along the top liana (`squirrelLiana`; fallback y = play.y0 + 60) hand over hand (pendulum per swing),
  hangs at a free spot ~8 s, swings out; tap (r 56) → `squirrelTap` (a flip + "whoop"). `snowflakes` — 12–16 snowflakes drift in a loose
  swarm in a free sky spot (≥ hitR + 40 from every isle) ~10 s; tap (r 70) → `snowflakesTap` (they gather into a heart shape 1.5 s,
  then scatter). A surprise never covers an isle. `pigeonHit() / squirrelHit() / snowflakesHit()`.
- Events also: `level {level, topic, weather}`, `round {round, surprise}`, `talk`, `talkAsk {n}`, `talkResult`, `levelDone`,
  `sessionDone {stars}`, `pigeon|squirrel|snowflakes` (appear). Every positional event carries `x, y`.
- Rotation / resize: re-layout, isles get new homes and glide there (0.3 s), stones and trail are re-mapped proportionally into the new sky
  rect (keep them inside), the rocket follows its isle / pad, a flight in progress re-plans from its current position to the moved target.

### 5.3 `BC.Weather` — `setWeather(i, {instant})` (0 morning, 1 noon, 2 sunset, 3 night; crossfade 2.5 s). Start from
`ref/jungle_weather.js` but keep the **base's particle schema** (MECHANICS §0.13: `type/sprite, x, y, size, rot, alpha, layer, kind,
color, flipX?, flap?`) and the base's `ambient` fields render uses (`skyTop, skyBottom, tint, light, sunX, sunY, sunA, dark, wind, gust,
rain 0, rainbow 0, mood, moodIndex, env, envFrom, envMix`) + `moonA, stars 0..1, night 0..1, mist`. Particles: morning motes + mist
wisps + butterflies, noon motes + sunbeam sparkles + butterflies, sunset drifting leaves + petals (warm), night snowflakes + twinkling stars
(stars may be drawn by render from `ambient.stars`). `burst(x, y, {kind: 'stars'|'sparkle'|'confetti'|'snowflakes'|'leaves', n})`,
`setParty(on)`, `wipeParticles(dir)`. Cap 120 (+60 during a wipe). `weather.windSource = world` (gentle breeze only; no gust mood).

### 5.4 `BC.Bot` — through `world.pointerDown/Up`: the target with p = skill (else a random non-target), aim error ±0.3 × hitR at the
isle's current (hovering) position, delays 0.6–2.0 s after `ask` / `next`; answers Talk right with p = skill; taps surprises sometimes.
No pump.

### 5.5 Test hooks — URL `?speed=N&bot=1&autostart=1&autorestart=1&seed=N&mute=1&debug=1&age=N&lang=en|vi&level=N&novoice=1&skill=x`
(never saved); `window.BC.debug = { world, weather, mode, stats, events, getState(), setSpeed(n), startGame(), goTitle(), setBot(on,
skill), setAutoRestart(on), gotoLevel(i), voiceLog, isleScreen(id) → {x,y,r} CSS px, biboScreen(), pigeonScreen(), squirrelScreen(),
snowflakesScreen(), answer() → {isle id} | null, targets() → [ids], toScreen(x,y), audio() }`. World supplies `isleHit(id)`, `biboHit()`,
`pigeonHit()`, `squirrelHit()`, `snowflakesHit()`, `answer()`, `targets()`.

## 6. Voice, language — as the base with helper **Bibo** (EN "Bibo", VI titles "Gấu Bibo", "Bibo" in lines), a cheerful little bear:
pitch ≈ 1.15, rate ≈ 0.9. Things (VI): flower "bông hoa", umbrella "cây nấm", ball "quả bóng", kite "con diều", drum "cái trống",
shapes "hình …", carrots "quả dừa", isle "hòn đảo bay", rocket "tên lửa", lantern "chiếc đèn lồng", trail "đường bay", treehouse
"nhà trên cây". Moods: "buổi sáng", "buổi trưa", "hoàng hôn", "buổi tối".
`I18N` API used by main (all `(lang, e)` → string):
- `ask(lang, promptKey, params, {first})` — 3 wordings each; `first` only in a chapter's round 0 ("Let's fly! Fly to the RED one!");
  `p.colors` "Fly to the red one!" / "Bé ơi, bay đến thứ màu đỏ nhé!"; `p.countSeq` "Fly to 1, then 2, then 3!"; `p.countSel`
  "Fly to the sign with {n} carrots!"; `p.animal` "Fly to the {animal}!"; `p.home` "Who lives {home}? Fly there!"; others as base.
- `sayNext(lang, e)` — short reminder before flight j ≥ 1 ("Next: red!" ; countSeq "Now {n}!").
- `sayRight(lang, e)` — names the thing ("A red kite!"); `liftoff[]` ("Three, two, one, go!" / "Ba, hai, một, bay!") — short, said
  at `aim`/`launch` as one line; `dock[]` (rare: "Landed!" / "Đáp rồi!"); `sayLantern(lang, e)` (names the thing going into the
  lantern, short); `finale[]` ("Look at our path!" / "Nhìn đường bay của mình kìa!"); `sayCount(lang, i)`, `sayCountRun(lang, n, kind)`
  ("Four carrots!"); `loop[]` (rare: "Loop-the-loop!" / "Nhào lộn nào!"); `sayCountUp(lang, n, 'lanterns')`.
- `sayWrong(lang, e)` — names it, then the goal; never negative words. `sayWrongHint`, `sayName`, `talkWrong`.
- Keys: `hint[]`, `idle[]`, `praise[]`, `great[]` with `{child}`, `poke[]` (Bibo giggles "Hehe! Rawr!"), `weather.0..3` ("Good morning,
  jungle!", "The sun is high — it's noon!", "Look, the sun is setting!", "Good night, stars! Let's fly in the moonlight!"),
  `surprise.pigeon`, `pigeon.tap`, `surprise.squirrel`, `squirrel.tap`, `surprise.snowflakes`, `snowflakes.tap`, `topic.*`, `session.done`,
  `party`, `talk.*`, `ui.*` incl. `ui.volume`, logo lines "Bibo's" / "Jungle Rocket", VI "Gấu Bibo" / "Tên Lửa Rừng Xanh";
  `ui.voice` "Bibo's voice" / "Giọng của Bibo". Remove pump / chute / pennant / camp / marmot / goat / bird keys.

## 7. Integration — title (Bibo standing beside his rocket on the treehouse, ▶ Play, star total, language toggle, hold-⚙), settings
with volume, HUD, speech bubble, pause with −/+, chapter banner, Talk time, session done (Bibo dances under the lantern garland,
firefly burst + confetti). Render order: sky → stars (night) → sun / moon → clouds → far → mid (mood crossfade) → lianas → back
particles → trail → stones → isles back-to-front by y (isle → thing, home badges) (sinking isles too) → canopy foreground + treehouse
(CityArt) → vine + lanterns → pigeon on its perch / squirrel / snowflakes → flying thing → aim curve → puffs → rocket (back → Bibo → front,
flame under the nozzle when thrust > 0) → hint hand → front particles → fx → wipe leaves → banner. (Isles rising from below the canopy
are drawn before the canopy so they emerge out of the leaves; once resting they may stay before it — the isles never overlap it.)
Audio: rise (soft leafy "fwoosh" + rising chime), tap right (bright bloop), aim (engine sputter "pff-pff"), launch (whoosh + soft
rumble rising), flight puffs (gentle), dock (soft "pomf" + wood knock), wrong (soft "blub-wobble", low), soft (leaf tick), sink (low
falling whoosh), lantern (pop + ding), count pips rising, loop (whee glide up and down), fireworks (sparkly crackle + chimes), pigeon
call (synth), squirrel whoop (synth glide), snowflakes twinkle; ambience per mood (morning birds, noon cicada-soft hum, sunset coos, night
crickets), music bed per mood (marimba / kalimba), ducked under speech.

## 8. Performance — ≤ 3 isles + ≤ 3 stones on screen, isles cached per (size bucket, seed, night bucket) as offscreen bitmaps
(dip / wob by transform; gold / glow overlays), things cached per thing + size, canopy static part cached per size / mood, trail
cached per round as a path (draw dots in a loop, no per-dot gradients), ≤ 120 particles, ≤ 90 puffs; adaptive quality as before.
