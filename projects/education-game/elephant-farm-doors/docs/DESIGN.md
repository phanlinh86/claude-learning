# Toto's Barn Doors — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.FD`**, storage prefix `fd:`. Classic `<script>` files, no build step.
The code base is a **copy of `../kitten-arctic-globes/`** (Yuki's Snow Globes) with `YG → FD`, `yg: → fd:`, `YukiArt → TotoArt`,
`GlobeArt → DoorArt`, `yuki_* → toto_*`, `globe_art → door_art`, `globe_sheet → door_sheet`, `Yuki → Toto` renamed by sed. Everything
not changed below works exactly as in Yuki's game: the reference for unchanged parts is `../kitten-arctic-globes/docs/{DESIGN,
MECHANICS,VOICE}.md` (this folder's copies of MECHANICS / VOICE are still Yuki's text until their owners rewrite them). Old words stay
in code identifiers (card, clam, globe, leaf, bud, ledge, tree, fern, butterfly, bao, ptero, trike, dragonfly, ARCTIC, JUNGLE, SEA) —
fine; you may ADD `FARM*` aliases.

**User-visible / spoken text must never say**: Yuki, kitten, globe, snow globe, snow, frost, ice, icy, icicle, iceberg, igloo,
arctic, polar, penguin, whale, seal, hare, puffin, goose, scarf, beanie, mitten, sled, Bin, turtle, jungle, bud, bloom, petal,
pollen, hornbill, liana, monkey, parrot, tiger, gecko, hummingbird, fern, hedgehog, clam, reef, coral, manta, pearl, card, candy,
dino, valley, spring, summer, autumn, winter, season (tests check this — update the word lists in the tests). Allowed now: flower,
sunflower, butterfly, tree, sea is not needed.

**Keep every public API name** (`w.cards`, `phase`, `open`, `light`, `bloom`, `bounce`, `wiggle`, `glow`, `swing`, `hop`, `squash`,
`grow`, `droop`, `deal/dealX/dealY/dealRot`, `axis/fdir`, events `deal/dealStart/flip/tap/land/clack/match/mismatch/hint/idle/bloom/
cheer/scroll/swing/critter/bubbles`, `w.building`, `layout.grid.building`, `DoorArt.drawLeaf/drawFace/drawTree/drawThing/
drawButterfly/drawGarland/drawStar/drawFern/geometry/vineY`, `TotoArt.*`, `w.bao`, critter ids `ptero_baby / trike / dragonfly`,
asset keys `characters/ptero*.svg`, `trike*.svg`, `dragonfly.svg`, `env/log.svg`) so main, render, bot and the tests carry over.
You may ADD fields, events and aliases. If you must change a signature, say so in your final report.

## 1. What changes versus Yuki
| Yuki | Toto |
|---|---|
| snow globe on a snowy ledge | **a barn hatch** standing on a wooden **window sill** of a big red barn wall. Box `c.w × c.h` (aspect 1), pivot `(c.px, c.py)` = box bottom centre = the sill top. The hatch = a square-ish window frame (≈ 0.86·w wide × 0.84·h tall, rounded corners r ≈ 0.08·w) in cream-white painted wood `#F6EEDC` (shade `#DCCFB4`, ink outline) with a small peaked **drip cap** on top, holding **two swing doors** (each half the opening) in a soft barn red `#C8574A` (shade `#A9463C`, light `#DC7466` — deliberately duller/browner than answer red `#E84A4A`) with a cream **Z/X-brace** and plank lines, two little round brass knobs `#E2B45A` and a tiny latch bar across the middle — identical on every hatch |
| `open` = snow settled | **`open` = how far the doors have swung**: 0 = shut (no gap, the latch bar across), 1 = both doors fully open, folded flat against the frame sides (each door drawn foreshortened: its visible width = `half·|cos(θ)|`, θ = open·π·0.5·1.0 swinging OUTWARD — left door hinged at the frame's left edge, right door at the right edge; past 0.5 the door's back side shows (a paler plank back `#E8B8A8`) and it sticks out beyond the frame a little — clamp so it never overlaps a neighbour box by > 6 px). Inside = a cosy **hay nook**: warm cream-gold inner gradient `#FFF6DE → #F3DFAE` with a few straw strands along the bottom and a soft lamp glow at the top; the picture (face) sits in the middle at ≈ 0.50·w. Draw the face at `open ≥ 0.35` with alpha `clamp((open − 0.35)/0.35)`. `open > 1` (overshoot ≤ 1.12): doors bounce a little past flat — no other change. The latch bar lifts (rotates up) during open 0 → 0.15 |
| shake shut | **swing shut**: doors close (open → 0) and the hatch does a small wobble (`swing`); `clack` at open < 0.02 = wooden "clack" |
| pop up out of the snow (`grow`) | the hatch **pops up out of the straw** on the sill (same `grow` spring, same events); the renderer adds a puff of straw bits at `land {deal}` |
| `droop` frost creeps back | `droop` 0..1 = **doors sag half-shut** (visible open reduced by ≤ 0.25 while droop is up, a cooler grey tint ≤ 0.15 over the nook) + picture shrinks ≤ 6 % — still readable |
| ice crystal (`drawFern`) | **a sunflower grows** on the sill at `(c.px + 0.42·c.w, c.py)`: a green stalk with two leaves rising with `grow` 0..1(.2), then a round flower head: petals warm sunflower gold `#F6C445` (paler than answer yellow, ink outline) with a brown centre `#8A5A3A`, the centre has a tiny ring in the pair colour (light) |
| glittering snowflake (`drawButterfly`) | **a butterfly flutters up** (wings in the pair colour, light tint, ink outline, body dark; `phase` = wing flap) |
| ice wall (`drawTree`) | **the barn wall** (`drawTree`, same signature/geometry): vertical wooden planks in barn red `#C25A4C` (plank lines `#A34A3F`, a soft light streak `#D4715F`), **one wooden sill per row** (its TOP is flat at `row.y`: a thick cream-white board `#F3EAD6` with a brown shadow underneath `#8C5A44` and a low **flower box** strip under each sill with tiny daisies (white/cream, no answer colours)); top band (`roofH`) = a **barn roof edge** — dark shingle band `#6E5A52` with a cream fascia and a small round hay-loft vent / a little weather vane rooster silhouette; **no text** |
| snow pouf seat (`env/log.svg`) | Toto sits on a **round hay bale** (`env/log.svg`, same anchors) |
| snow goose + scarf rope | a big friendly **stork** (`characters/ptero.svg` wings down / `ptero_flap.svg` wings up; white, black wing tips `#3E3A3A` → use deep ink `#35303A`, orange beak `#F2A65A` and legs) holding a **striped rope swing** (cream `#F4E6C8` with sage stripes `#8FBF8A`) = the tether top anchor (same anchor contract) |
| baby seal / arctic hare / puffin | `ptero_baby` = a **piglet** (pale pink `#F7C6C2`, curly tail) peeking out of a round hay pile (`ptero_baby_flap.svg` = hopping up with front trotters raised: "oink oink!"); `trike` / `trike_hop` = a **lamb** (cream wool `#FBF6EC`, dark face/legs `#5A4E4A`, `trike_hop` = mid-hop); `dragonfly` = a **ladybird** flying (wings open, red shell `#D9534A` with black spots — small, it's fine). Never scary |
| arctic coast | **4 weathers on a farm**: moods 0..3 names `sunny, breezy, rain, rainbow` (env file names unchanged) |

### 1.1 Open / shut (mechanics + door art)
Keep Yuki's settle/shake mechanics and numbers (MECHANICS §5) — they read well as "hop + doors swing open" / "doors swing shut +
wobble". Changes (mechanics engineer):
- The open spring should feel like hinged doors: a slightly **faster open with a visible overshoot** (peak ≈ 1.08–1.12, 1–2 small
  bounces), shut a touch faster than open; the wobble on shut stays ≤ `swingMax`.
- `bubbles` at open 0.5 = a little spray of **straw bits + sparkles** from the opening doors: add `kind:'straw'` (the renderer treats
  `pollen`/`glitter`/`bubbles`/`straw` the same family).
- Everything else (swell + hop on tap, mismatch droop + shiver, hint peek open ≈ 0.20 = doors crack open a little, cheer wave =
  doors clap (open ≈ 0.6 → 1 → 0.6 in a wave for found pairs), sprout) unchanged.

## 2. Layout (logical px)
As Yuki (groundY = H − ins.bottom − 90, Toto bottom-left keep-out, box aspect 1.0, min 120 px (≤ 4) / 104 (5+), cap 200, gaps, pad,
roofH). Leave ≥ 10 px horizontal gap between boxes so opened doors don't collide. Hit test = box rect + 10 px.

## 3. Art style guide (ALL artists)
- **Original only.** Web search for reference only; never copy a known character (no Dumbo, no Elmer, no Babar, no Peppa Pig, no
  Shaun the Sheep, no Old MacDonald branding, no Miraculous ladybug, no brand logos, no John Deere green/yellow tractor look).
- Flat cartoon with soft shading, 3–4 px outlines in warm deep ink `#3A3340` (never pure black), rounded shapes, big friendly eyes.
- **Palette** — answer colours (keep): red `#E84A4A`, blue `#3C8DE8`, yellow `#FFD23F`, green `#4CC26B`, orange `#FF9A2E`, purple
  `#9B6BE0`, pink `#FF8FC0`. The farm background must be **calmer and paler/yellower** than these: sky `#BFE6F5`, far hills
  `#BFD9A8`, meadow `#A9CF8A`, grass light `#CFE6A8`, field gold `#EBD9A0`, hay `#E9C978`, path `#D9BE93`, wood `#A9775A`,
  barn red (muted) `#C25A4C`, cream `#FFF4E2`. Never a full-saturation answer colour as a big area; the pictures sit in the warm hay
  nook (`#FFF6DE → #F3DFAE`) — give yellow things an ink outline so they pop on it.
- **Toto** (artist A): a little **baby elephant boy**, soft blue-grey skin `#B7C1CE` (shade `#9AA6B6`, light `#D3DBE4`) — NOT
  answer blue or purple —, big round ears with pink inner `#F4B6BE`, a short curly trunk, big shiny dark eyes with highlights, rosy
  cheeks, tiny tusk-free smile, little toe-nails in cream; he wears a small **straw farmer hat** `#E8C77A` (weave lines `#C9A55A`) with
  a **sage band** `#8FBF8A` and a matching sage **neckerchief** whose tips can flutter. Poses: body sit / hop / hang (holding the rope
  swing with his trunk curled round it and both front feet), heads idle/blink/talk/happy/cheer/think/oops, `toto_title.svg`. In
  `cheer` / `happy` the trunk curls up high (trumpeting) and his ears flap out.
- **Farm** (env layers, calmer than answers): far = hazy rolling green hills with patchwork fields, tree lines, a distant farmhouse
  and a little windmill (its sails may be static in the SVG); mid = meadow with round hay bales, a wooden fence, a few orchard trees, a
  silo, a duck pond edge, a little farm track; ground = soft grass yard with a dirt path, clover, a few daisies and pebbles. Mood
  variants: **sunny** bright, warm; **breezy** the same with bent grass, a few flying leaves/straw drawn in, slightly cooler; **rain**
  greyer-green, wet sheen, puddles on the path — never dark, readable; **rainbow** fresh and bright after the rain, wet glints (the
  rainbow itself is drawn by the renderer from `rainbow.svg` / code).

## 4. Owners (one agent per row; touch ONLY your files)
| owner | files |
|---|---|
| Character artist A (Toto + stork + critters + UI + icon) | `game/js/toto_art.js`, `game/assets/default/characters/*` (Toto bodies sit/hop/hang, heads idle/blink/talk/happy/cheer/think/oops, `toto_title.svg`; `ptero.svg` / `ptero_flap.svg` = stork (rope anchor documented), `ptero_baby.svg` / `ptero_baby_flap.svg` = piglet in hay / hopping, `trike.svg` / `trike_hop.svg` = lamb, `dragonfly.svg` = ladybird), `game/assets/default/ui/*`, `game/assets/default/icon.svg`, `tools/art_toto.py`, `tools/toto_sheet.js`, `tests/unit/toto_art.test.js`, `docs/art/toto_*` |
| Character artist B (hatches + barn wall + faces) | `game/js/door_art.js` (hatch with the §1 / §1.1 doors + `grow` + `droop`, faces inside the nook, glow, sunflower `drawFern`, butterfly `drawButterfly`, barn wall `drawTree`, `drawGarland` = a cheer bunting of little gingham flags (muted cream/sage/butter, no answer-saturated colours), colour things `drawThing` for **tractor, bucket, boot, ball, kite, can** (watering can), `geometry`, `vineY` → sill top), `tools/door_sheet.js`, `tests/unit/door_art.test.js`, `docs/art/door_*` |
| Environment artist | `game/assets/default/env/*` (`far_/mid_/ground_` × `sunny, breezy, rain, rainbow`, same sizes as now: far 1200×420, mid 1200×360, ground 1200×260, tileable, bottom-anchored; `log.svg` = hay bale seat, `sun.svg`, `moon.svg` keep, `cloud1-3.svg` soft clouds, `rainbow.svg` keep or restyle), `game/assets/default/particles/*` (add `straw` (a short hay strand), `leaf` (small green leaf), `petal` (white daisy petal); keep `rain`, `drip`, `sparkle`, `star`, `puff` (recolour to warm hay-dust `#F3E2B8`), `glint`, `confetti_a/b` (tiny gingham flags / daisies); keep `snow`/`drift`/`flake` files present (unused) unless the mechanics engineer drops them from `Weather.SPRITES`), `game/assets/default/items/*` (**farm friends**: NEW `animal_cow`, `animal_pig`; restyle/check `animal_hen`, `animal_duck`, `animal_dog`, `animal_rabbit` to match; **homes**: NEW `home_barn` (a little red cow shed with a white X door), NEW `home_mud` (a brown mud puddle with splashes and a reed), check `home_coop` (hen house), `home_pond`, `home_kennel`, `home_hutch`; keep the other `animal_*` / `home_*` the letter topics use), `tools/art_env.js`, `tools/env_scenes.js`, `docs/art/env_*`. References you may adapt (same user's repo): `../puppy-farm-parade/game/assets/default/env/*` (farm layers, different moods/sizes), `../bunny-farm-tower/game/assets/default/items/animal_{cow,pig}.svg`, `../*/game/assets/default/items/home_barn.svg` |
| Mechanics engineer | `game/js/{rng,content,world,weather,bot}.js`, `docs/MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*` |
| Voice & input engineer | `game/js/{i18n,voice,input}.js`, `docs/VOICE.md`, `tests/unit/i18n_voice.test.js` |
| Lead (integrator) | `index.html`, `css/style.css`, `game/js/{storage,assets,audio,render,ui,main}.js`, `manifest.webmanifest`, `tests/e2e/*`, `tests/visual/*`, `tools/render_icons.js`, README / CLAUDE.md |

## 5. Content changes (mechanics + voice)
- `FD.FARM = ['cow', 'pig', 'hen', 'duck', 'dog', 'rabbit']`, `FD.FARM_HOMES = {cow: 'barn', pig: 'mud', hen: 'coop', duck: 'pond',
  dog: 'kennel', rabbit: 'hutch'}`, `FD.FARM_HOME_LIST`; keep `FD.ARCTIC*`, `FD.JUNGLE*` and `FD.SEA*` as **aliases** of these. Topics
  **animals**, **size** and **homes** use them (sprites `animal_<a>`, `home_<h>`). `FD.ANIMALS` / `FD.WORDS` stay for the letter
  topics (check they don't contain banned words like penguin/whale in user-visible text — swap to farm-friendly words if they do).
- `FD.THINGS = ['tractor', 'bucket', 'boot', 'ball', 'kite', 'can']` (colour things; `DoorArt.drawThing(g, thing, colour, size)`).
- Colour-blind safety below age 5: never blue+purple or red+green in one round (keep the existing rule).
- i18n names (voice engineer): animals `cow/con bò, pig/con heo (Southern; accept "lợn" too), hen/con gà mái ("hen"), duck/con vịt,
  dog/con chó (cún), rabbit/con thỏ`; homes `barn/chuồng bò ("the barn"), mud/vũng bùn ("the mud puddle"), coop/chuồng gà ("the hen
  house"), pond/ao ("the pond"), kennel/nhà của cún ("a kennel"), hutch/chuồng thỏ ("a hutch")`; things `tractor/chiếc máy cày,
  bucket/cái xô, boot/chiếc ủng, ball/quả bóng, kite/con diều, can/bình tưới ("watering can")`. Homes lines: "The cow lives in the
  barn!" / "Bò sống trong chuồng bò!", "The pig loves the mud puddle!" / "Heo thích lăn trong vũng bùn!", "The hen lives in the hen
  house!" / "Gà mái sống trong chuồng gà!", "The duck swims in the pond!" / "Vịt bơi dưới ao!", "The dog sleeps in the kennel!" /
  "Cún ngủ trong nhà của cún!", "The rabbit lives in the hutch!" / "Thỏ sống trong chuồng thỏ!".

## 6. Weather (mechanics engineer, `weather.js`)
`Weather.NAMES = ['sunny', 'breezy', 'rain', 'rainbow']`. Keep the amb fields the renderer reads (`sun`, `sunX/Y`, `rays`, `tint`,
`darkness`, `night`, `rain`, `rainSlant`, `drips`, `wet`, `mist`, `clouds[]`, `wind`, `rainbow`, …):
| mood | skyTop → skyBottom (horizon) | ambient | particles |
|---|---|---|---|
| 0 sunny | `#8FD0F0 → #E8F6E8` | sun 1 at (0.24, 0.10), `rays 0.5`, clouds 1 | 10 `glint` motes floating, 6 `petal`/pollen motes drifting slowly, 3 butterflies are drawn by the renderer only if cheap (optional) |
| 1 breezy | `#A6D8EE → #EEF5E4` | sun 0.7 at (0.6, 0.12), wind ≈ 60 px/s with gusts, clouds 3 moving fast, `rays 0.2` | 18 `straw` strands + 10 `leaf` tumbling on the wind (spin, gust bursts), 6 `petal` |
| 2 rain | `#A3B8C2 → #D9E2DA` | sun 0.25, `rain 1` (summer shower, slant ≈ 8°), `drips 1` (drops from the sill edges / roof band — positions can stay random in the upper band), `wet 1`, `darkness 0.06`, clouds 3 grey | 60–80 `rain`, 8 `drip`, splashes (`burst kind 'splash'`) |
| 3 rainbow | `#A2D8F2 → #F4F6E2` | sun 0.9 at (0.8, 0.10), `rainbow 1`, `wet 0.4`, clouds 2 | 12 `glint`, 6 `drip` (last drops), 8 `sparkle`, 4 `petal` |
Bursts: `burst(x, y, {kind:'dust', w})` = **hay-dust puff** (`puff` sprite warm `#F3E2B8` + 2–3 `straw` bits); `burst(x, y, {kind:
'bubbles' | 'pollen' | 'glitter' | 'straw', n})` = **straw bits + sparkles** (sprites `straw` / `sparkle` / `glint`, 4–12 px, spray
outward then fall with light gravity + spin, fade 0.6–0.9 s); `splash` as before. Crossfade 2.5 s between moods.

## 7. Text / voice keys that change (voice engineer)
Logo "Toto's" / "Barn Doors", VI "Voi Toto" / "Tìm Đôi Cửa Nhà Kho". Helper name: "Toto" (spoken unchanged; vi TTS reads it fine).
Cards are "doors" / "little doors" (VI "cánh cửa"); the board = "barn" / "nhà kho". `peek[]` ("Look carefully!"), `hide[]` ("Now the
doors close!" / "Cửa đóng lại rồi!"), `deal[]` ("Look, the little doors are popping up!" / "Nhìn kìa, những cánh cửa nhỏ hiện ra
rồi!" — chapter's first round only), `cheer[]` ("You found every pair!"), `swing[]` ("Whee! The stork is taking us to the next barn!"
/ "Vút! Cò đưa mình sang nhà kho mới nào!"), `critter.ptero_baby` (piglet: "Oink oink! A little piglet!" / "Ụt ịt! Chú heo con!"),
`critter.trike` (lamb: "Baa! A little lamb!" / "Be be! Chú cừu non!"), `critter.dragonfly` (ladybird: "A little ladybird!" / "Bọ rùa
nhỏ kìa!"), `weather.0..3` per the requirement (sunny / breezy / rain / rainbow). Toto's trumpet on a finished barn: "Pa-oo!"
(both languages). Every other key as Yuki with snow globe → door, ice wall → barn. Farm animals, homes and things per §5. Matching
words for the mic (`words()`) for all new names, with and without diacritics. Title/meta text (index.html) is the lead's.

## 8. Lead integration notes
render.js: hatches (§1 via DoorArt with `grow`/`droop`, pop-up sway, squash, hay puff + straw spray), the barn wall, the stork +
rope swing during the scroll, sunflowers, butterflies, critter sprites, sky gradient + sun rays, the rainbow (`amb.rainbow`), rain
streaks + drips + splashes, straw/leaf particles on the wind. audio.js: pop-up "poff", latch "click" + door creak-open "cree-ak"
(short, cute), shut "clack", match chime, mismatch soft "boop-boop", stork clatter + whoosh, Toto trumpet "pa-oo", piglet oink, lamb
baa, ladybird buzz, music per weather (bouncy country: plucked banjo-ish + whistle-flute), ambience (birds + breeze in sunny,
stronger gusts in breezy, rain patter, drips + birds in rainbow).

## 9. Tests
`node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/door_art.test.js && node tests/unit/toto_art.test.js &&
node tests/e2e/smoke.js`; full `node tests/e2e/functional.js`. Each owner keeps their unit tests green and fast (each file < 90 s);
nobody deletes a test to get green (adapt it to the new behaviour instead). Network for installs is off: use only what is installed
(node, Playwright + Chromium, python3). WebSearch for references is allowed. The machine has only 2 cores: run Playwright work one
browser at a time and keep contact sheets small.
