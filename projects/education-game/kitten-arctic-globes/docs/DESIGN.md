# Yuki's Snow Globes — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.YG`**, storage prefix `yg:`. Classic `<script>` files, no build step.
The code base is a **copy of `../turtle-jungle-blooms/`** (Bin's Jungle Blooms) with `JB → YG`, `jb: → yg:`, `BinArt → YukiArt`,
`BloomArt → GlobeArt`, `bin_* → yuki_*`, `bloom_art → globe_art`, `Bin → Yuki` renamed by sed. Everything not changed below works
exactly as in Bin's game: the reference for unchanged parts is `../turtle-jungle-blooms/docs/{DESIGN,MECHANICS,VOICE}.md` (this
folder's copies of MECHANICS / VOICE are still Bin's text until their owners rewrite them). Old words stay in code identifiers (card,
clam, stone, leaf, bud, ledge, tree, fern, butterfly, bao, ptero, trike, dragonfly, JUNGLE, SEA) — fine.
**User-visible / spoken text must never say** Bin, turtle, jungle, flower, bud, bloom, petal, pollen, hornbill, liana, vine, monkey,
parrot, tiger, frog, gecko, hummingbird, fern, butterfly, hedgehog, clam, reef, coral, manta, pearl, diving, helmet, card, candy, dino,
valley, spring, summer, autumn, winter, season (tests check this — update the word lists in the tests; "sea" and "tree" are allowed
now: the whale lives in the sea, the owl in a pine tree).

**Keep every public API name** (`w.cards`, `phase`, `open`, `light`, `bloom`, `bounce`, `wiggle`, `glow`, `swing`, `hop`, `squash`,
`grow`, `droop`, `deal/dealX/dealY/dealRot`, `axis/fdir`, events `deal/dealStart/flip/tap/land/clack/match/mismatch/hint/idle/bloom/
cheer/scroll/swing/critter/bubbles`, `w.building`, `layout.grid.building`, `GlobeArt.drawLeaf/drawFace/drawTree/drawThing/
drawButterfly/drawGarland/drawStar/drawFern/geometry/vineY`, `YukiArt.*`, `w.bao`, critter ids `ptero_baby / trike / dragonfly`,
asset keys `characters/ptero*.svg`, `trike*.svg`, `dragonfly.svg`, `env/log.svg`) so main, render, bot and the tests carry over.
You may ADD fields, events and aliases. If you must change a signature, say so in your final report.

## 1. What changes versus Bin
| Bin | Yuki |
|---|---|
| flower buds on the branches of a jungle tree | **snow globes standing on the snowy ledges of a carved ice wall.** Box `c.w × c.h` (aspect 1), pivot `(c.px, c.py)` = box bottom centre = the ledge top. The **globe** = a round glass dome (centre `(0, −0.10·h)` from the box centre, radius `R = 0.38·w`) on a chunky rounded **base** (bottom 0.24·h of the box, width 0.74·w, warm honey wood `#C9925E` / shade `#A8744A` / light `#E2B47E` with a cream knitted band `#F4E9D6` with a little stitch pattern) — identical on every globe |
| petals open (`open` 0 bud … 1 open) | **`open` = how clear the globe is**: 0 = a **blizzard** inside (frosted glass `#EEF6FB` at α ≈ 0.92 plus ≈ 26 swirling flakes circling the dome; the picture is completely hidden; identical for every globe, flakes move with `o.t` and `o.seed` only — never with the face), 1 = **clear** (the snow lies as a soft drift in the bottom 18 % of the dome, a few last flakes drifting down, glass clear with a curved white shine highlight; picture fully visible). In between: flakes fall toward the drift (their height ∝ 1 − open), the frost wipes away from the TOP down (frost edge `y = −R + 2R·open`, soft edge 0.2R) — so the picture appears from the top. Draw the face at `open ≥ 0.45` with alpha `clamp((open − 0.45)/0.35)`, size ≈ 0.50·w centred at the dome centre (slightly above it so the drift doesn't cover it). `open > 1` (overshoot ≤ 1.12): the drift puffs up a tiny bit — no other change |
| fold: petals close + "fwup" | **shake shut**: the globe wobbles side to side on its base (`swing`) and the snow whirls up again; `clack` at the end = the soft "shhk" |
| sprout from the ledge (`grow`) | the globe **pops up out of the snow** on the ledge (same `grow` spring, same events); the renderer adds a puff of powder snow at `land {deal}` |
| `droop` (mismatch sag) | `droop` 0..1 = **frost creeps back** around the dome edge (a frosty ring from the rim inward ≤ 0.35R, cool tint) + the picture shrinks ≤ 6 % — still readable |
| fern unfurls beside the flower (`drawFern`) | **an ice crystal grows** on the ledge at `(c.px + 0.42·c.w, c.py)`: a little six-armed crystal on a short icy stalk, arms grow with `grow` 0..1(.2), tips tinted with the pair colour (light), white glint |
| butterfly flutters out (`drawButterfly`) | **a glittering snowflake twirls up** from the globe into the sky (`phase` = spin; draw a six-armed flake with a soft glow, arms tinted with the pair colour, light tint, outlined in ink) |
| jungle tree (`drawTree`) | **the ice wall** (`drawTree`, same signature/geometry): big carved ice blocks in a gentle brick pattern (ice `#DCEEF6`, shade `#B8D6E6`, light `#F4FBFF`, block lines `#A9C9DB`), **one snowy ledge per row** (its TOP is flat at `row.y`: a thick rounded snow shelf `#FFFFFF` with a blue-grey underside shadow `#CFE1EC` and 3–6 short rounded icicles hanging beneath, gently swaying is not needed); top band (`roofH`) = a fluffy **snow cornice** with soft lumps and a couple of tiny snow pines; **no text** |
| mossy stump seat (`env/log.svg`) | Yuki sits on a **round snow pouf / ice block stool** with a little snow cap (`env/log.svg`, same anchors) |
| hornbill + liana | a big friendly **snow goose** (`characters/ptero.svg` wings down / `ptero_flap.svg` wings up; white with soft grey wing tips `#C9D3DC`, orange-peach beak `#F2A65A` and feet) holding a **knitted scarf rope** in its feet (soft teal `#6FB7B4` with cream stripes) = the tether top anchor (same anchor contract as the hornbill) |
| tree frog / gecko / hummingbird | `ptero_baby` = a **baby seal** (pale cream-grey `#E6E2DA`, big dark eyes, whiskers) peeking out of a round ice hole (`ptero_baby_flap.svg` = flippers up, clapping: "arf arf!"); `trike` / `trike_hop` = an **arctic hare** (white, grey ear tips, `trike_hop` = mid-hop, legs stretched); `dragonfly` = a **puffin** flying (black-and-white, orange beak, wings a blur). Never scary |
| 4 seasons | **4 weathers on the arctic coast**: moods 0..3 names `sunny, breezy, rain, rainbow` (env file names too) |

### 1.1 Settle / shake (mechanics + globe art)
Keep Bin's bloom/fold mechanics and numbers (MECHANICS §5) — they read well as "hop + snow settles" / "snow whirls up". Changes
(mechanics engineer):
- **fold = shake**: when a globe turns back, add a **shake**: `swing` gets a kick so the globe rocks ±0.07 rad for ≈ 0.35 s
  (2–3 visible wobbles, ω ≈ 18, ζ ≈ 0.2, still clamped to `swingMax` 0.08) at the start of the fold; `clack` stays at open < 0.02.
- Everything else (swell + hop on tap, `bubbles` at open 0.5 = now a puff of glittering snow sparkles, mismatch droop + shiver,
  hint peek open ≈ 0.20 = the frost thins at the top, cheer wave, sprout) unchanged. `bubbles` adds `kind:'glitter'` (keep `pollen`
  readers working: the renderer treats both the same).

## 2. Layout (logical px)
As Bin (groundY = H − ins.bottom − 90, Yuki bottom-left keep-out, box aspect 1.0, min 120 px (≤ 4) / 104 (5+), cap 200, gaps, pad,
roofH). The globe fills the box (dome ≈ 0.76·w wide). Hit test = box rect + 10 px.

## 3. Art style guide (ALL artists)
- **Original only.** Web search for reference only; never copy a known character (no Hello Kitty, no Marie/Aristocats, no Frozen /
  Olaf, no Pusheen, no Pingu, no Club Penguin, no brand logos).
- Flat cartoon with soft shading, 3–4 px outlines in deep slate-ink `#2E3A4A` (never pure black), rounded shapes, big friendly eyes.
- **Palette** — answer colours (keep): red `#E84A4A`, blue `#3C8DE8`, yellow `#FFD23F`, green `#4CC26B`, orange `#FF9A2E`, purple
  `#9B6BE0`, pink `#FF8FC0`. The arctic background must be **calmer and paler** than these: snow `#FBFDFF`, snow shade `#DCE9F2`,
  ice `#CFE6F2`, glacier blue `#A9CDE0`, deep ice `#7FA8C2`, sea `#8FB9CF`, rock `#8E9AA6`, sky `#BFE3F5`, warm cream `#FFF4E2`.
  Never a full-saturation answer colour as a big area; the pictures sit inside clear glass over a soft pale-blue inner gradient
  (`#F4FAFE → #DCEBF5`) so every answer colour (yellow too: give yellow things an ink outline) pops.
- **Yuki** (artist A): a little kitten girl, fluffy cream-white fur `#FBF3E8` with soft apricot patches `#F1C597` (ears, one paw,
  tail stripes), pink nose and inner ears `#F4A7A6`, big shiny blue-grey eyes, rosy cheeks, a tiny "ω" smile, whiskers; she wears a
  soft **knitted beanie** `#7FC4C0` (teal-mint, paler than answer green and not blue) with a cream rib band and a fluffy cream pompom,
  and a matching scarf whose ends can flutter. Poses: body sit / hop / hang (holding the scarf rope with both front paws), heads
  idle/blink/talk/happy/cheer/think/oops, `yuki_title.svg`. In `cheer` / `happy` she throws both front paws up.
- **Arctic coast** (env layers, calmer than answers): far = hazy ice mountains / glaciers with a pale sea strip and far icebergs; mid =
  snow hills, small icebergs, snow pines, a little igloo, an inuksuk-free rock cairn (keep generic), a frozen inlet; ground = soft snow
  field with gentle blue shadows, a few pebbles, little snow mounds, footprints. Mood variants: **sunny** bright, warm sparkle;
  **breezy** the same with streaming powder snow off the ridges, slightly cooler; **rain** greyer, wet sheen, darker sea, puddles of
  meltwater on the ground — never dark, readable; **rainbow** fresh and bright after the rain, wet glints (the rainbow itself is drawn
  by the renderer from `rainbow.svg` / code).

## 4. Owners (one agent per row; touch ONLY your files)
| owner | files |
|---|---|
| Character artist A (Yuki + goose + critters + UI + icon) | `game/js/yuki_art.js`, `game/assets/default/characters/*` (Yuki bodies sit/hop/hang, heads idle/blink/talk/happy/cheer/think/oops, `yuki_title.svg`; `ptero.svg` / `ptero_flap.svg` = snow goose (rope anchor documented), `ptero_baby.svg` / `ptero_baby_flap.svg` = baby seal in an ice hole / clapping, `trike.svg` / `trike_hop.svg` = arctic hare, `dragonfly.svg` = puffin), `game/assets/default/ui/*`, `game/assets/default/icon.svg`, `tools/art_yuki.py`, `tools/yuki_sheet.js`, `tests/unit/yuki_art.test.js`, `docs/art/yuki_*` |
| Character artist B (globes + ice wall + faces) | `game/js/globe_art.js` (globe with the §1 / §1.1 settle + `grow` + `droop`, faces inside the dome, glow, ice crystal `drawFern`, snowflake `drawButterfly`, ice wall `drawTree`, `drawGarland` = a cheer bunting of little knitted flags + snowflakes (no answer-saturated colours), colour things `drawThing` for **mitten, hat, sled, ball, boot, kite**, `geometry`, `vineY` → ledge top), `tools/globe_sheet.js`, `tests/unit/globe_art.test.js`, `docs/art/globe_*` |
| Environment artist | `game/assets/default/env/*` (`far_/mid_/ground_` × `sunny, breezy, rain, rainbow` — **new names**, delete the old spring/summer/autumn/winter files; same sizes as now: far 1200×420, mid 1200×360, ground 1200×260, tileable, bottom-anchored; `log.svg` = snow pouf seat, `sun.svg` soft sun, `moon.svg` keep/unused, `cloud1-3.svg` soft clouds, NEW `rainbow.svg` a soft pastel rainbow arc 1000×500 bottom-open), `game/assets/default/particles/*` (add `snow` (powder flake), `drift` (wind-blown snow streak), `glint` (4-point sparkle), `flake` (six-armed snowflake), keep `rain`, `drip`, `sparkle`, `star`, `puff` (snow puff, white-blue), `confetti_a/b` (tiny knitted flags / snowflakes); remove jungle-only sprites the weather no longer uses only if the mechanics engineer drops them from `Weather.SPRITES` — otherwise keep files present), `game/assets/default/items/*` (**arctic friends**: `animal_bear` (polar bear cub), `animal_penguin`, `animal_whale`, `animal_owl` (snowy owl), `animal_fish`, `animal_bird` (a little snow bunting); **homes**: `home_cave` (ice cave), `home_iceberg`, `home_sea` (a wave on blue sea), `home_tree` (snowy pine tree), `home_lake` (frozen lake with a round ice hole), `home_nest`; keep the other `animal_*` / `home_*` the letter topics use), `tools/art_env.js`, `tools/env_scenes.js`, `docs/art/env_*`. References: `../penguin-ice-band/game/assets/default/env/*_{sunny,breezy,rain,rainbow}.svg` (arctic, different sizes) and `../owl-snow-garden/game/assets/default/items/animal_{bear,penguin,whale,seal}.svg` may be adapted |
| Mechanics engineer | `game/js/{rng,content,world,weather,bot}.js`, `docs/MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*` |
| Voice & input engineer | `game/js/{i18n,voice,input}.js`, `docs/VOICE.md`, `tests/unit/i18n_voice.test.js` |
| Lead (integrator) | `index.html`, `css/style.css`, `game/js/{storage,assets,audio,render,ui,main}.js`, `manifest.webmanifest`, `tests/e2e/*`, `tests/visual/*`, `tools/render_icons.js`, README / CLAUDE.md |

## 5. Content changes (mechanics + voice)
- `YG.ARCTIC = ['bear', 'penguin', 'whale', 'owl', 'fish', 'bird']`, `YG.ARCTIC_HOMES = {bear: 'cave', penguin: 'iceberg', whale: 'sea',
  owl: 'tree', fish: 'lake', bird: 'nest'}`, `YG.ARCTIC_HOME_LIST`; keep `YG.JUNGLE*` and `YG.SEA*` as **aliases** of these. Topics
  **animals**, **size** and **homes** use them (sprites `animal_<a>`, `home_<h>`). `YG.ANIMALS` / `YG.WORDS` stay for the letter topics.
- `YG.THINGS = ['mitten', 'hat', 'sled', 'ball', 'boot', 'kite']` (colour things; `GlobeArt.drawThing(g, thing, colour, size)`).
- i18n names (voice engineer): animals `bear/gấu trắng ("polar bear" in sentences, name "polar bear"), penguin/chim cánh cụt,
  whale/cá voi, owl/cú tuyết ("snowy owl"), fish/cá, bird/chim`; homes `cave/hang băng ("an ice cave"), iceberg/tảng băng ("an
  iceberg"), sea/biển ("the sea"), tree/cây thông ("a pine tree"), lake/hồ băng ("the frozen lake"), nest/tổ chim ("a nest")`; things
  `mitten/chiếc găng tay, hat/chiếc mũ len ("woolly hat"), sled/chiếc xe trượt tuyết, ball/quả bóng, boot/chiếc ủng, kite/con diều`.
  Homes lines: "The polar bear lives in an ice cave!" / "Gấu trắng sống trong hang băng!", "The penguin lives on an iceberg!" /
  "Chim cánh cụt sống trên tảng băng!", "The whale lives in the sea!" / "Cá voi sống dưới biển!", "The snowy owl lives in a pine
  tree!" / "Cú tuyết sống trên cây thông!", "The fish lives in the frozen lake!" / "Cá sống dưới hồ băng!", "The bird lives in a
  nest!" / "Chim sống trong tổ!". Classifiers: con gấu, con chim cánh cụt, con cá voi, con cú, con cá, con chim.

## 6. Weather (mechanics engineer, `weather.js`)
`Weather.NAMES = ['sunny', 'breezy', 'rain', 'rainbow']`. Keep the amb fields the renderer reads (`sun`, `sunX/Y`, `rays`, `tint`,
`darkness`, `night`, `rain`, `rainSlant`, `drips`, `wet`, `mist`, `clouds[]`, `wind`, …) and set `rainbow` 0..1 (now used):
| mood | skyTop → skyBottom (horizon) | ambient | particles |
|---|---|---|---|
| 0 sunny | `#9FD4F2 → #E4F4FB` | sun 1 at (0.24, 0.10), `rays 0.5`, clouds 1 | 12 `glint` sparkles twinkling on the snow band (fixed spots), 8 `snow` tiny flakes drifting slowly |
| 1 breezy | `#B2DAEE → #E8F2F7` | sun 0.7 at (0.6, 0.12), wind ≈ 60 px/s with gusts, clouds 3 moving fast, `rays 0.2` | 24 `drift` streaks (wind-blown powder snow, fast, horizontal-ish, α ≤ 0.6), 14 `snow` flakes blown along |
| 2 rain | `#A9BCC9 → #D8E2E8` | sun 0.25, `rain 1` (soft shower, slant ≈ 8°), `drips 1` (drops from the icicles under the ledges — positions can stay random in the upper band), `wet 1`, `darkness 0.06`, clouds 3 grey | 60–80 `rain`, 8 `drip`, splashes (`burst kind 'splash'`) |
| 3 rainbow | `#A7DAF3 → #F2F7EC` | sun 0.9 at (0.8, 0.10), `rainbow 1` (renderer draws the arc behind the far layer, centre x 0.5·W, radius ≈ 0.42·max(W,H), α 0.55), `wet 0.4`, clouds 2 | 14 `glint`, 6 `drip` (last drops), 8 `sparkle` |
Bursts: `burst(x, y, {kind:'dust', w})` = **powder-snow puff** (`puff` sprite, colour `#F4FAFF` with a blue-white tint, + 2–3 tiny `snow`
bits); `burst(x, y, {kind:'bubbles' | 'pollen' | 'glitter', n})` = **glittering snow sparkles** (sprites `glint` / `sparkle` / `snow`,
4–10 px, spray outward then drift up/down slowly, fade 0.6–0.9 s); `splash` as Bin. Crossfade 2.5 s between moods.

## 7. Text / voice keys that change (voice engineer)
Logo "Yuki's" / "Snow Globes", VI "Mèo Yuki" / "Tìm Đôi Quả Cầu Tuyết". Helper name in the bubble: "Yuki" (spoken unchanged; vi TTS
reads it fine). Cards are "snow globes" / VI "quả cầu tuyết"; the board = "ice wall" / "bức tường băng". `peek[]` ("Look carefully!"),
`hide[]` ("Now the snow swirls!" / "Tuyết bay rồi!"), `deal[]` ("Look, the snow globes are popping up!" / "Nhìn kìa, quả cầu tuyết
xuất hiện rồi!" — chapter's first round only), `cheer[]` ("You found every pair!"), `swing[]` ("Whee! The snow goose is taking us to
the next ice wall!"), `critter.ptero_baby` (baby seal: "Arf arf! A baby seal!"), `critter.trike` (arctic hare: "Boing! A snowy hare!"),
`critter.dragonfly` (puffin: "A little puffin!"), `weather.0..3` per the requirement (sunny / breezy / rain / rainbow). Every other key
as Bin with flower → snow globe, tree → ice wall, season → weather. Arctic friends, homes and things per §5. Matching words for the
mic (`words()`) for all new names, with and without diacritics.

## 8. Lead integration notes
render.js: globes (§1 via GlobeArt with `grow`/`droop`, pop-up sway, squash, powder puff + glitter), the ice wall, the snow goose +
scarf rope during the scroll, ice crystals, snowflakes, critter sprites, sky gradient + sun rays, the rainbow (`amb.rainbow`), rain
streaks + drips + splashes, wind-blown drift streaks, no fog bands unless `amb.mist`. audio.js: pop-up "poff", settle "shimmer-tinkle",
shake "shhk-shhk", match chime (bells), mismatch soft "boop-boop", goose honk + whoosh, seal "arf", hare boing, puffin flutter, music
per weather (music box / celesta / glockenspiel-like plucks), ambience (soft wind in sunny, stronger gusts in breezy, rain patter,
gentle drips + birds in rainbow).

## 9. Tests
`node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/globe_art.test.js && node tests/unit/yuki_art.test.js &&
node tests/e2e/smoke.js`; full `node tests/e2e/functional.js`. Each owner keeps their unit tests green and fast (each file < 90 s);
nobody deletes a test to get green (adapt it to the new behaviour instead). Network for installs is off: use only what is installed
(node, Playwright + Chromium, python3). WebSearch for references is allowed.
