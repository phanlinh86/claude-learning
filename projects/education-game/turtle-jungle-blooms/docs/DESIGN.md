# Bin's Jungle Blooms — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.JB`**, storage prefix `jb:`. Classic `<script>` files, no build step.
The code base is a **copy of `../hedgehog-reef-clams/`** (Suri's Clam Pairs) with `SC → JB`, `sc: → jb:`, `SuriArt → BinArt`,
`ClamArt → BloomArt`, `suri_* → bin_*`, `clam_art → bloom_art`, `Suri → Bin` renamed by sed. Everything not changed below works exactly
as in Suri's game: the reference for unchanged parts is `../hedgehog-reef-clams/docs/{DESIGN,MECHANICS,VOICE}.md`. This folder's
`docs/MECHANICS.md` / `docs/VOICE.md` are still Suri's text until their owners rewrite them. Old words stay in code identifiers (card,
clam, stone, leaf, ledge, tree, fern, butterfly, bao, ptero, trike, dragonfly, SEA) — fine; **user-visible / spoken text must never say
Suri, hedgehog, clam, reef, coral, manta, pearl, sea, ocean, diving, helmet, Kiki, card, candy, cookie, shop, balloon, penguin, pod,
planet, space, rocket, stone, dino or valley** (tests check this — update the word lists in the tests).

**Keep every public API name** (`w.cards`, `phase`, `open`, `light`, `bloom`, `bounce`, `wiggle`, `glow`, `swing`, `hop`, `squash`,
`deal/dealX/dealY/dealRot`, `axis/fdir`, events `deal/dealStart/flip/tap/land/clack/match/mismatch/hint/idle/bloom/cheer/scroll/swing/
critter/bubbles`, `w.building`, `layout.grid.building`, `BloomArt.drawLeaf/drawFace/drawTree/drawThing/drawButterfly/drawGarland/
drawStar/drawFern/geometry/vineY`, `BinArt.*`, `w.bao`, critter ids `ptero_baby / trike / dragonfly`, asset keys `characters/ptero*.svg`,
`trike*.svg`, `dragonfly.svg`, `env/log.svg`) so main, render, bot and the tests carry over. You may ADD fields, events and aliases. If you
must change a signature, say so in your final report.

## 1. What changes versus Suri
| Suri | Bin |
|---|---|
| giant clams on coral-rock ledges of a reef wall | **big jungle flower buds sitting on the branches of a giant jungle tree.** Box `c.w × c.h` (aspect 1), pivot `(c.px, c.py)` = box bottom centre = the branch top. The **closed bud** = a plump rounded teardrop bud standing in a green leaf cup, filling the bottom ≈ 70 % of the box, width ≈ 0.62·w; the **open flower** fills the box (petals spread to ≈ 0.98·w wide) |
| open on the hinge (lid) | **bloom** (§1.1): petals spring open all around; `axis` always `'y'`, `fdir` always `−1` (kept for API compatibility) |
| deal: sink from the surface | **sprout** (§1.2): a stem grows up from the branch and the bud pops out of its leaf cup |
| sea anemone beside the clam (`drawFern`) | **a little fern unfurls** (fiddlehead spiral uncurling) on the branch at `(c.px + 0.42·c.w, c.py)`, tips tinted with the pair colour |
| pearl bubble rising (`drawButterfly`) | **a butterfly** flutters out of the flower up into the canopy, wings tinted with the pair colour (light tint, outlined) — `BloomArt.drawButterfly(g, colour, size, phase)` (phase = wing-flap phase) |
| reef wall (`drawTree`) | **giant jungle tree** (`drawTree`): a wide warm-brown trunk (bark `#8A6A4E`, shade `#6E523C`, light `#A88464`) with mossy patches and hanging lianas; **one thick horizontal branch per row** (its TOP is flat at `row.y`, with moss `#9DB683` on top and a few small leaves); top band (`roofH`) = a crest of big canopy leaves swaying gently (`o.t`); **no text** |
| mossy rock seat (`env/log.svg`) | Bin sits on a **big round mossy stump / root knot** (`env/log.svg`, same anchors) |
| manta ray + kelp rope | a big gentle **hornbill** (`characters/ptero.svg` wings down / `ptero_flap.svg` wings up) holding a **liana vine** in its feet = the tether top anchor (same anchor contract) |
| puffer / hermit crab / seahorse | `ptero_baby` = a little **tree frog** sitting on a leaf (`ptero_baby_flap.svg` = throat balloon puffed: tap reaction "ribbit"); `trike` / `trike_hop` = a little **gecko** (scampers on the ground; hop = jumping, legs out); `dragonfly` = a **hummingbird** (hovering, wings a blur) |
| one reef at four times of day | **one jungle in four seasons**: moods 0..3 names `spring, summer, autumn, winter` (autumn = warm rainy season, winter = cool misty season) |

### 1.1 Blooming (mechanics + flower art)
`open` keeps its meaning: 0 closed bud … 1 fully open (overshoot ≤ 1.12). BloomArt draws (origin = box centre, y down; the box bottom
is the branch):
- **leaf cup** (3 pointed green sepals `#7FAF6A`, shade `#5E8E50`) at the bottom, always; a short stem into the branch;
- **6 petals** around a centre point `C = (0, +0.5·h − 0.40·h)` (when open). Closed: the petals overlap upward into a teardrop bud (petal
  outer colour warm cream-peach `#F7E3CF` with blush tips `#EBC0B3` and soft vein lines `#D9A894`, identical on every bud — NO memory cue).
  Opening: each petal i has a target angle `α_i` spread evenly over the full circle; petal angle = `lerp(closed_i, α_i, open)`,
  petal length grows from 0.36·h to 0.46·h, so at `open = 1` the flower is a round daisy-like bloom whose **centre disc** (cream
  `#FFF6E4`, a ring of tiny golden stamen dots `#E9C46A`, radius ≈ 0.30·w) faces the child; the bottom petals tuck behind the leaf cup.
  At `open ≥ 0.75` **the face** (picture) is drawn on the centre disc, size ≈ 0.52·w — must read at a glance. Petal inner side colour
  (visible as they open) slightly lighter `#FFF1E2`.
- `o.light`, `o.glow` (match glow = warm sun-gold `#FFE08A` halo + sparkles; hint glow = soft white-mint), `o.bounce`, `o.wiggle`,
  `o.t`, `o.seed`, `o.mood`, `o.night` (winter = cool tint, keep readable), new `o.grow` (§1.2) and `o.droop` 0..1 (mismatch: petals
  sag downward ≤ 0.25 rad).
Mechanics (`world.js`): turn-over = **bloom**: the bud swells (squash −0.06 → stretch +0.06 over 0.10 s, a tiny 0.03·h hop), then
`open` springs toward 1 (ω ≈ 12, ζ ≈ 0.45 → overshoot ≈ 1.08; ≥ 0.95 within ≈ 0.25 s); event `bubbles {id, x, y}` when `open` first
passes 0.5 (renderer: a puff of golden pollen sparkles from the centre — keep the event name, add alias field `kind:'pollen'`);
`land {kind:'over', hard:false}` at the end of the hop. Turn-back = **fold**: `open` → 0 with a soft spring (ω ≈ 10, ζ ≈ 0.85, ≈ 0.30 s,
no bounce below 0), at `open < 0.02` → `clack {id, v}` (soft leafy "fwup" — keep the event) + a small sway `swing` 0.06 (the flower
rocks on its stem, ω 9, ζ 0.25) + squash ≈ 0.05. Mismatch: both **droop and shiver** (`droop` → 1 over 0.15 s, `wiggle` ±0.05 rad at ≈
12 Hz for 0.45 s) before folding (droop back to 0 while folding). Hint: the bud **swells and peeks** (`open ≈ 0.20`) and springs back;
glow 6 s. Peek / hide waves = the same bloom / fold in slot order. Cheer: each flower blooms-and-folds quickly in slot order (a wave)
while staying matched-open at the end.

### 1.2 The sprout (mechanics)
Phase **`deal`** as Suri's (same fields `deal`, `dealX`, `dealY`, `dealRot`, events `dealStart`, `deal {i, id, x0, y0, x1, y1, T}`,
`land {kind:'deal'}`). NEW field `c.grow` 0..1.1 (1 = full size): each bud starts at `grow = 0` (invisible) at its rest position; the
stem+bud grows with a spring (ω ≈ 11, ζ ≈ 0.40 → overshoot ≈ 1.10, settle by ≈ 0.6 s); renderer scales the whole flower about the pivot
by `grow` (x scale `grow`, y scale `grow` with a 0.08 s lag for a "pop" feel is optional). `dealX = dealY = 0`; `dealRot` = a sway that
starts at ±0.18 rad (seeded sign) and decays (ω 8, ζ 0.3) — the bud sways on its stem as it pops up. When `grow` first reaches 0.98 →
`land {kind:'deal', hard:false}` (a little puff of leaf bits + soft "pop"). Buds sprout every 0.09 s in a seeded order; `peek` 0.25 s
after the last one; whole deal ≤ ≈ 1.6 s for 8 buds. `deal` (0..1) still runs so old tests/renderer code keep working (set `deal =
min(1, grow)`). Resize mid-deal → every bud at rest at once (`grow = 1`). Buds are closed during the sprout.

## 2. Layout (logical px)
As Suri (groundY = H − ins.bottom − 90, Bin bottom-left keep-out, box aspect 1.0, min 120 px (≤ 4) / 104 (5+), cap 200, gaps, pad,
roofH). The open flower fills the box (closed bud = bottom 70 %). Hit test = box rect + 10 px (open or closed).

## 3. Art style guide (ALL artists)
- **Original only.** Web search for reference only; never copy a known character (no Franklin the Turtle, no Crush/Squirt, no Ninja
  Turtles, no Zazu, no Rio birds, no Jungle Book characters, no brand logos).
- Flat cartoon with soft shading, 3–4 px outlines in deep forest-ink `#2E3A2C` (never pure black), rounded shapes, big friendly eyes.
- **Palette** — answer colours (keep): red `#E84A4A`, blue `#3C8DE8`, yellow `#FFD23F`, green `#4CC26B`, orange `#FF9A2E`, purple
  `#9B6BE0`, pink `#FF8FC0`. The jungle background must be **calmer, paler and less saturated** than these: sage `#A9C29A`, moss
  `#8FAE7E`, deep leaf `#5F7F5A`, fern `#7FA06E`, bark `#8A6A4E`, earth `#C9B08A`, mist `#E6EEE2`, sky `#CFE8E6`. Never a full-saturation
  answer colour as a big area; answer green pictures must pop off the cream centre disc (they always sit on it).
- **Bin** (artist A): a little baby turtle boy, skin soft mint-olive `#B5CF98` (paler and yellower than answer green), shell warm caramel
  `#C08A55` with honey hexagon plates `#DDB077` and a cream rim `#F2DDB4`, cream belly plate `#F4E6C4`, big shiny eyes, rosy cheeks
  `#F2A9A0`, a tiny smile; he wears a little cream **explorer hat** `#EFE2C2` with a soft teal band `#6FB3A8` and a small leaf tucked in;
  stubby legs. Poses: body sit / hop / hang (holding the vine with both front feet), heads idle/blink/talk/happy/cheer/think/oops,
  `bin_title.svg`. In `cheer` / `happy` he throws both front feet up.
- **Hornbill**: soft slate-grey-blue body `#6F7F92`, cream chest, a big curved butter-ochre beak `#E8B65A` with a small casque, kind eyes,
  rounded wing tips; the liana vine `#8A7A4E` with a few small leaves `#7FA06E`.
- **Tree frog** pale mint `#BFE0B0` with cream belly and peach toe pads (NOT answer green); **gecko** warm sand `#D9B98A` with soft brown
  spots; **hummingbird** teal-lilac `#8FB8C8` / `#B9A4D4` pale tones. Never scary.
- **Jungle** (env layers, calmer than answers): far = hazy misty jungle hills with tall emergent trees and a far waterfall (low contrast,
  pulled toward the sky colour); mid = big leaves, palms, ferns, banana plants, hanging lianas, a few soft blossoms, in muted greens;
  ground = mossy earth path with roots, pebbles, little mushrooms, fallen leaves. Mood variants: **spring** fresh, soft pink blossoms in
  the mid trees; **summer** bright and warm, the lightest; **autumn** (rainy season) slightly darker, cooler grey-green, wet sheen,
  a few amber leaves, puddles on the ground; **winter** (misty) pale, desaturated, cool blue-green with fog bands between layers — never
  dark, the scene stays readable.

## 4. Owners (one agent per row; touch ONLY your files)
| owner | files |
|---|---|
| Character artist A (Bin + hornbill + critters + UI + icon) | `game/js/bin_art.js`, `game/assets/default/characters/*` (Bin bodies sit/hop/hang, heads idle/blink/talk/happy/cheer/think/oops, `bin_title.svg`; `ptero.svg` / `ptero_flap.svg` = hornbill (vine anchor documented), `ptero_baby.svg` / `ptero_baby_flap.svg` = tree frog normal / throat puffed, `trike.svg` / `trike_hop.svg` = gecko, `dragonfly.svg` = hummingbird), `game/assets/default/ui/*`, `game/assets/default/icon.svg`, `tools/art_bin.py`, `tools/bin_sheet.js`, `tests/unit/bin_art.test.js`, `docs/art/bin_*` |
| Character artist B (flowers + tree + faces) | `game/js/bloom_art.js` (flower with the §1.1 bloom + `grow` + `droop`, faces on the centre disc, glow, fern `drawFern`, butterfly `drawButterfly`, tree `drawTree`, `drawGarland` = a cheer garland of leaves + small flowers, colour things `drawThing` for butterfly, bird, ball, kite, umbrella, boat, `geometry`, `vineY` → branch top), `tools/bloom_sheet.js`, `tests/unit/bloom_art.test.js`, `docs/art/bloom_*` |
| Environment artist | `game/assets/default/env/*` (`far_/mid_/ground_` × `spring, summer, autumn, winter` — **new names**, delete the old morning/noon/sunset/night files; `log.svg` = mossy stump seat, `sun.svg` = soft warm sun, `moon.svg` = pale winter sun disc behind mist, `cloud1-3.svg` = soft clouds / mist puffs), `game/assets/default/particles/*` (`petal_a/b` = pink blossom petals, `leaf_a/b` = small green/amber leaves, `rain` NEW = a raindrop streak, `drip` NEW = a fat drop, `mist` NEW = a soft fog puff, `dew` NEW = a tiny sparkle drop, `pollen` = golden pollen mote, `bubble` → keep (used for pollen puffs, redraw as a golden pollen sparkle), `puff` = leaf-bit puff, `sparkle`, `star`, `confetti_a/b` = tiny petals/leaves, `firefly`, `dragonfly_s` = tiny dragonfly, `plankton`, `snow` → may stay), `game/assets/default/items/*` (**jungle friends**: `animal_monkey, animal_frog, animal_parrot, animal_bee, animal_fish, animal_tiger` (redraw or add as needed so all six exist and match the style), `home_tree, home_pond, home_nest, home_hive, home_river, home_cave`; keep the other `animal_*` used by the letter topics), `tools/art_env.js`, `tools/env_scenes.js`, `docs/art/env_*` |
| Mechanics engineer | `game/js/{rng,content,world,weather,bot}.js`, `docs/MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*` |
| Voice & input engineer | `game/js/{i18n,voice,input}.js`, `docs/VOICE.md`, `tests/unit/i18n_voice.test.js` |
| Lead (integrator) | `index.html`, `css/style.css`, `game/js/{storage,assets,audio,render,ui,main}.js`, `manifest.webmanifest`, `tests/e2e/*`, `tests/visual/*`, `tools/render_icons.js`, README / CLAUDE.md |

## 5. Content changes (mechanics + voice)
- `JB.JUNGLE = ['monkey', 'frog', 'parrot', 'bee', 'fish', 'tiger']`, `JB.JUNGLE_HOMES = {monkey: 'tree', frog: 'pond', parrot: 'nest',
  bee: 'hive', fish: 'river', tiger: 'cave'}`; keep `JB.SEA` / `JB.SEA_HOMES` as **aliases** of these. Topics **animals** (two the same),
  **size** (big & small) and **homes** use them (sprites `animal_<a>`, `home_<h>`). `JB.ANIMALS` / `JB.WORDS` stay for the letter topics.
  `validate()` checks every home is unique.
- `JB.THINGS = ['butterfly', 'bird', 'ball', 'kite', 'umbrella', 'boat']` (colour things; `BloomArt.drawThing(g, thing, colour, size)`).
- i18n names (voice engineer): animals `monkey/khỉ, frog/ếch, parrot/vẹt, bee/ong, fish/cá, tiger/hổ (EN "tiger cub" ok in sentences,
  name "tiger")`; homes `tree/cây ("a tree"), pond/ao ("the pond"), nest/tổ chim ("a nest"), hive/tổ ong ("a beehive"), river/dòng sông
  ("the river"), cave/hang đá ("a cave")`; things `butterfly/con bướm, bird/con chim, ball/quả bóng, kite/con diều, umbrella/cái ô,
  boat/con thuyền`. Homes lines: "The monkey lives in a tree!" / "Khỉ sống trên cây!", "The frog lives in the pond!" / "Ếch sống ở
  dưới ao!", "The parrot lives in a nest!" / "Vẹt sống trong tổ!", "The bee lives in a beehive!" / "Ong sống trong tổ ong!", "The fish
  lives in the river!" / "Cá sống dưới sông!", "The tiger lives in a cave!" / "Hổ sống trong hang!". Classifiers: con khỉ, con ếch,
  con vẹt, con ong, con cá, con hổ.

## 6. Weather (mechanics engineer, `weather.js`)
`Weather.NAMES = ['spring', 'summer', 'autumn', 'winter']`. Keep the amb fields the renderer reads (`sun`, `sunX/Y`, `rays`, `tint`,
`darkness`, `night`, …) and ADD `rain` 0..1, `mist` 0..1, `drips` 0..1:
| mood | skyTop → skyBottom (horizon) | ambient | particles |
|---|---|---|---|
| 0 spring | `#BFE3EE → #E8F3DA` | sun 0.8 at (0.22, 0.10), `rays 0.5` (soft sunbeams through the canopy), clouds 2 | 14 `petal_a/b` pink blossom drifting with a breeze, 3 `dragonfly_s`→ small butterflies ok, 8 `pollen` |
| 1 summer | `#A9DDF0 → #F4F0C8` | sun 1 at (0.55, 0.08), `rays 1` (brightest), clouds 1 | 10 `pollen` motes, 4 `dragonfly_s`, 4 `leaf_a` |
| 2 autumn (rainy) | `#A8BCC4 → #D9DEC8` | sun 0.3 at (0.8, 0.12), `rain 1` (warm, light-medium shower, slanting 8°), `drips 1` (drops falling from the canopy), `darkness 0.06`, clouds 3 (grey-white) | 60–90 `rain` streaks, 8 `drip`, 6 `leaf_b` amber leaves, ripple splashes on the ground (`burst kind 'splash'`) |
| 3 winter (misty) | `#D5E2E2 → #EEF2E8` | `moon 1` = pale sun disc at (0.7, 0.14) behind mist, `mist 1` (2–3 soft fog bands drifting slowly between layers, alpha ≤ 0.45), `tint rgba(190,215,225,.08)` | 20 `dew` sparkles twinkling, 6 `mist` puffs drifting, 4 `leaf_a` |
All four keep the answer colours readable (pictures are on cream centre discs) and the jungle calmer than the answers. Bursts:
`burst(x, y, {kind:'dust', w})` = **leaf-bit puff** (`puff` sprite, colour `#A9C29A`); `burst(x, y, {kind:'bubbles', n})` = **golden
pollen sparkles** (sprite `pollen`/`sparkle`, 4–10 px, spray outward and drift up slowly, fade 0.6–0.9 s); NEW `burst(x, y,
{kind:'splash'})` = a small rain splash ring. Crossfade 2.5 s between moods.

## 7. Text / voice keys that change (voice engineer)
Logo "Bin's" / "Jungle Blooms", VI "Rùa Bin" / "Tìm Đôi Hoa Rừng". Helper name in the bubble: "Bin" (vi TTS reads "Bin" fine). Buds
are "flowers" / VI "bông hoa"; the board = "tree" / "cây". `peek[]` ("Look carefully!"), `hide[]` ("Now they close!" / "Hoa khép lại
rồi!"), `deal[]` ("Look, the flowers are growing!" / "Nhìn kìa, hoa đang mọc lên!" — chapter's first round only), `cheer[]` ("Every
flower is blooming!"), `swing[]` ("Whee! The hornbill is swinging us to the next tree!"), `critter.ptero_baby` (tree frog: "Ribbit! A
little tree frog!"), `critter.trike` (gecko), `critter.dragonfly` (hummingbird), `weather.0..3` per the requirement. Every other key
as Suri with clam → flower, reef → tree, time of day → season. Jungle friends, homes and things per §5.

## 8. Lead integration notes
render.js: flowers (§1.1 via BloomArt with `grow`/`droop`, sprout sway, squash, leaf puff + pollen), the jungle tree, the hornbill +
liana vine during the scroll, ferns, butterflies, critter sprites, sky gradient + sunbeams (`amb.rays`), rain streaks + drips + splashes
(`amb.rain`, `amb.drips`), fog bands (`amb.mist`), no underwater surface / caustics / bubbles from Bin. audio.js: sprout "pop",
bloom "fwip-shimmer", fold "fwup", match chime (wood + bells), mismatch soft "boop-boop", hornbill "hoot" + whoosh, frog "ribbit", gecko
chirp, hummingbird buzz, music per season (soft marimba / kalimba / ukulele-like pluck), ambience (birds + insects in spring/summer,
rain patter in autumn, soft wind + far birds in winter).

## 9. Tests
`node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/bloom_art.test.js && node tests/unit/bin_art.test.js &&
node tests/e2e/smoke.js`; full `node tests/e2e/functional.js`. Each owner keeps their unit tests green and fast (each file < 90 s);
nobody deletes a test to get green (adapt it to the new behaviour instead). Network for installs is off: use only what is installed
(node, Playwright + Chromium, python3). WebSearch for references is allowed.
