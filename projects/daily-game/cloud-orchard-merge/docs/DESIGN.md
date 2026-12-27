# Drizzle's Deep Orchard — design spec (the contract)

Everything in `game/` is classic `<script>` files on one global namespace **`window.DDO`**. No build step. Storage prefix `ddo:`.
Requirement: `../REQUIREMENT.md`. Forked infrastructure (UI, storage, mobile layer, exe wrapper) from `../hedgehog-pirate-bounce/`.

## 1. Lessons from the reference (Triple Town / "plant three together" boards)
| keep | change |
|---|---|
| Place anywhere on a grid; 3+ orthogonally touching equal pieces merge into the next tier **at the square just placed**; merges can cascade | Small 6×5 board and a short chain (seed → sprout → sapling → apple tree) so a 5-year-old sees a merge in the first 3 taps |
| A "next" preview, so you can plan | The top tier **harvests itself** and frees its square, so the board breathes |
| Wildcard piece | The rainbow drop is a *reward* from the combo vine (the twist), not random luck |
| Blockers (rocks) | Pebbles only from zone 2; 3 pebbles → crystal that pops for a bonus (blockers can always be cleared) |
| Losing when the board fills | Mo the mole rescues (Easy: once per zone, Normal: once per game, Hard: never) |

The fantasy: **"I'm a little rain cloud growing a magic orchard."** Every planting is a soft, physical raindrop; every merge is a happy hop together; every apple tree is a shake and a shower of apples.

## 2. Screen and coordinates
- Logical canvas 960×540 (landscape; wider screens up to 1280×540), letterboxed with the zone's own colours. Portrait: 720 or 560 wide, tall (see `Renderer.computeView`, unchanged from the fork).
- **World (board) units:** `u`, one u = one cell. x right 0…6 (COLS 6), y **up** 0…5 (ROWS 5). Cell (c, r) has its centre at (c+0.5, r+0.5); r 0 is the bottom row. `grid[r][c]`.
- Drizzle floats above the board: body centre y = `DRIZZLE_Y` 6.15 u; a drop leaves her belly at `DROP_Y0` 5.75 u.
- Rotations: counter-clockwise positive in the world; the renderer draws with `rotate(-rot)`.
- **Landscape layout** (renderer, logical px at 960×540): cell C = min(76, VH·0.14); board 6C × 5C centred at x VW/2, bottom 12 px above the bottom edge (≈ x 252…708, y 148…528). Drizzle's lane above it (y 70…140). Top HUD strip y 0…52 (score left, zone + basket goal centre, pause/sound right). Left panel x 40…230: **combo vine** (vertical, grows upward) + "×N". Right panel x 730…920: **basket** with the apple count "7 / 10", the **next** piece bubble, Mo's rescue badge.
- **Portrait layout:** board 6C wide fills ~92 % of VW, near the bottom; Drizzle above; vine (horizontal) and basket/next in a row above Drizzle; HUD on top.
- Backgrounds are seen mostly at the sides and top (the board covers the middle): keep the interesting detail in x 0…250 and 710…960 and in the top band.

## 3. Art style guide (all original SVG, generator scripts in `tools/art-characters/` and `tools/art-environment/`)
- Original only. References (photos of apple trees, moles, cut-away soil, root cellars, glow-worm caves) for inspiration only; never trace.
- Outline: 3 px at the art's own scale, colour = a darker shade of the fill (never pure black); `stroke-linejoin="round"`.
- One-step shading: a darker shape on the lower-right, one small light highlight on the upper-left.
- No `<text>`, fonts, scripts, `<image>`, filters that need external refs or `xlink:href` to other files. Transparent backgrounds (except sky layers and the icon).
- Cute, round, friendly faces (dot eyes with a white glint, rosy cheeks). Nothing scary: the grotto is magical and glowing, not dark and spooky.
- Characters must stand out from every background: backgrounds use lower saturation; pieces have a warm outline and a soft drop shadow drawn by the renderer.

### 3.1 Asset table (`game/assets/default/`)
| file | viewBox | drawn size | anchor / notes |
|---|---|---|---|
| `drizzle_idle.svg`, `drizzle_happy.svg`, `drizzle_drop.svg`, `drizzle_oops.svg` | 0 0 200 140 | 1.6 u wide | body centre (100, 70); **identical cloud body outline in all 4**, only face/arms/belly change. `drop`: squeezing, a drip forming at the belly (100, 128). `happy`: closed smiling eyes, little rainbow sparkle. `oops`: worried brow, sweat drop. Colour: white-lilac cloud (#f4f2ff fill, #8f86c8 outline) with rosy cheeks |
| `mo_up.svg`, `mo_cheer.svg` | 0 0 160 160 | 1.3 u | Mo the mole popping out of a soil mound, bottom centre (80, 152). Brown velvet mole, pink nose and hands, tiny miner's lamp hat, holding a little garden trowel. `cheer`: arms up |
| `piece_seed.svg` | 0 0 120 120 | 0.9 u (cell) | centre (60, 60); plants sit on a small soil mound whose bottom is at y 108. A shiny brown apple seed with a tiny face peeking from a mound |
| `piece_sprout.svg` | 0 0 120 120 | 0.9 u | two round leaves on a short stem, happy face on the mound |
| `piece_sapling.svg` | 0 0 120 120 | 0.9 u | a small young tree with a leafy round crown, a few white blossoms |
| `piece_tree.svg` | 0 0 120 120 | 0.9 u (grows to 1.15 u during the harvest) | a round apple tree loaded with 5–7 red apples; trunk base at y 108 |
| `piece_pebble.svg` | 0 0 120 120 | 0.9 u | two or three grey-blue smooth pebbles on the soil, sleepy face — clearly NOT a plant |
| `piece_crystal.svg` | 0 0 120 120 | 0.9 u | a sparkly lilac-cyan crystal cluster |
| `piece_rainbow.svg` | 0 0 120 120 | 0.9 u | a big round raindrop with rainbow bands inside and a sparkle — the wildcard |
| `raindrop.svg` | 0 0 120 140 | 0.95 u wide | translucent water drop (alpha ≤ 0.55 fill, white highlight) drawn OVER a falling piece; the piece's centre sits at (60, 82) |
| `apple.svg` | 0 0 64 64 | 0.45 u | centre (32, 34); red apple, leaf, highlight. The **item**: flies into the basket |
| `basket.svg`, `basket_full.svg` | 0 0 140 110 | ≈ 1.4 u | woven basket, mouth at y 34 (apples land on it), bottom centre (70, 104) |
| `vine_leaf.svg` | 0 0 48 48 | 0.4 u | a single leaf, stem at (6, 42) pointing up-right |
| `vine_flower.svg`, `vine_bud.svg` | 0 0 64 64 | 0.55 u | flower open (multiplier earned) / closed bud; centre (32, 32) |
| `icon.svg` | 0 0 512 512 | — | **opaque full-bleed** background (soft sky-to-soil gradient), Drizzle raining on a sprout and an apple; readable at 32 px |
| `particles/*.svg` | 0 0 32 32 | 6–24 px | centre (16, 16): `petal`, `leaf`, `sparkle`, `puff` (soil/dust puff, soft brown-beige), `crumb` (soil crumb), `mote` (warm dust mote), `spore` (glow spore, cyan-green), `glow` (soft radial blob, white→transparent), `drop` (water droplet), `star` (4-point twinkle), `butterfly` (tiny, 2 frames not needed: renderer flaps by scaleX) |
| `levels/<zone>/sky.svg` | 0 0 960 540 | cover | opaque; zones `orchard`, `burrow`, `cellar`, `grotto` |
| `levels/<zone>/far.svg` | 0 0 960 300 | 1:1 at 60 px/u scale | transparent top, **horizontally tileable** (left edge = right edge), parallax 0 (static, board game) |
| `levels/<zone>/near.svg` | 0 0 960 200 | 1:1 | transparent top, tileable; the bottom 40 px are solid ground |
| `board/<zone>_a.svg`, `board/<zone>_b.svg` | 0 0 100 100 | one cell | two soil tiles for a checkerboard (garden bed of soft tilled soil per zone; grotto = mossy soil with tiny glow specks). Full-bleed, opaque, subtle |
| `levels/palette.json` | — | — | per zone: `skyTop, skyBottom, ink, bar, glow, ground, ground2, frame, frameDark, frameLight, hover` (frame = the wooden/stone border of the garden bed) |

## 4. Module contracts

### 4.1 `DDO.RNG` (rng.js, unchanged from the fork) — `new DDO.RNG(seed)`, `.next()` in [0,1), `.range(a,b)`, `.int(a,b)`, `.pick(arr)`.

### 4.2 `DDO.World` (world.js) — headless, deterministic for a seed, no pixels
`new DDO.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0 })`, static `DDO.World.CONFIG` (units + rationale in comments), `DDO.World.COLS = 6`, `DDO.World.ROWS = 5`.

**Pieces:** `{ id, kind: 'plant'|'pebble'|'crystal'|'rainbow', tier, born }` — plant tiers 0 seed, 1 sprout, 2 sapling, 3 apple tree. `born` = world.time when it appeared (renderer pops it with a spring). A harvesting tree / popping crystal carries `leaving: t0`.

**State fields (read by the renderer, UI, bot, tests):**
- `phase`: `'aim' | 'drop' | 'resolve' | 'clear' | 'over'`; `time` (s), `alpha` (0…1, interpolation of the last fixed step)
- `grid[r][c]` piece or null
- `current`, `next` (pieces Drizzle holds / will hold)
- `score`, `level` (zones cleared so far, 0-based current), `zone = level % 4`, `loop = floor(level / 4)`, `startLevel`
- `apples` (this zone), `goal` (apples needed this zone), `totalApples`
- `combo` (vine leaves), `mult` (1…5), `dry` (plantings in a row without a merge)
- `rescues` (left)
- `drizzle: { x, px, vx, target, face: 'idle'|'happy'|'drop'|'oops', faceT }` — x in u (column centre = c + 0.5), `px` previous step x; moved by a critically-damped-ish spring (no overshoot > 0.08 u), with a gentle bob the renderer adds
- `cursor: { c, r }` (keyboard / hover cell, may be null)
- `drop: null | { piece, c, r, x, y, py, vy, bounces }` — falls with gravity `DROP_G` from `DROP_Y0` to the cell centre, one small bounce (restitution ≈ 0.25), then lands
- `hops: [{ piece, fc, fr, tc, tr, t, dur }]` — pieces jumping to the merge square in a parabolic hop (apex `HOP_H` above the straight line)
- `mole: null | { c, r, t, dur }` (Mo digging a rescue)
- `clearT` (time into the 'clear' phase), `stats: { drops, merges, harvests, apples, crystals, rainbows, rescues, maxCombo, maxMult, maxChain }`

**Methods:** `reset()`, `update(dt)` (fixed sub-steps ≤ 1/120 s; stores `px/py`), `drainEvents()` (returns and clears the event list), `getState()` (plain JSON snapshot), `isEmpty(c, r)`, `canPlace(c, r)` (phase 'aim' and empty), `place(c, r)` → bool (sets Drizzle's target; the drop starts when she is over the column, at most `GLIDE_MAX` s later), `setHover(c)` / `setCursor(c, r)`, `previewMerge(c, r)` → `{ cells: [[c,r],…], kind, tier, result }` or null (what would merge if the current piece were planted there; used for the hover glow), `emptyCount()`, `gotoLevel(i)`, debug: `debugSet(c, r, kind, tier)`, `debugClear()`, `debugFill()` (fill the board without merges), `debugGift()` (next = rainbow).

**Rules** (in order, after a drop lands at (c, r)):
1. A rainbow becomes the kind/tier that makes the biggest-value merge there (highest plant tier wins; a pebble group counts last); if none, a seed.
2. Flood-fill orthogonal neighbours of the same kind and tier (plants by tier; pebbles together). Size ≥ 3 → all others hop to (c, r), then (c, r) becomes tier + 1 (pebble → crystal). `combo += 1`, points `BASE[newTier] × size × mult`. Repeat at (c, r) for cascades.
3. A new apple tree harvests: apples `5 + 2 × (size − 3)`, points `apples × 20 × mult`, it shakes for `HARVEST_T` then the square empties. A crystal pops after `CRYSTAL_T` for `150 × mult` and empties.
4. No merge on this drop → `dry += 1`; at `dry` 3: `combo = max(0, combo − 3)` (one flower wilts), `dry = 0`. A merge → `dry = 0`.
5. `mult = min(5, 1 + floor(combo / 3))`. When it rises: event `multUp`, and `next` becomes a rainbow (gift).
6. `apples ≥ goal` → phase 'clear' for `CLEAR_T` (≈ 2.6 s), then `level += 1`, a fresh board with a few starter pieces, event `levelUp`.
7. Board full → Mo rescues if `rescues > 0` (removes up to 5 of the lowest pieces: pebbles and seeds first), else phase 'over' + `gameOver`.
8. Otherwise phase 'aim', `current = next`, `next = spawn()` (weights per zone and difficulty in CONFIG).

**Events** (`{ type, ... }`): `aim` {c}, `place` {c, r}, `dropStart` {c, r, piece}, `land` {c, r, piece, bounce}, `hop` {fc, fr, tc, tr}, `merge` {c, r, kind, tier, count, mult, points, chain}, `harvest` {c, r, apples, points}, `crystal` {c, r, points}, `rainbow` {c, r, as}, `combo` {combo, mult}, `multUp` {mult}, `gift`, `wilt` {mult}, `dry` {dry}, `rescue` {cells}, `nearFull` {empty}, `levelClear` {zone}, `levelUp` {zone, level}, `gameOver` {score}.

### 4.3 `DDO.Weather` (weather.js) — ambient particles in logical screen px
`new DDO.Weather({ width, height, seed })`, `setLevel(zone, { instant })`, `resize(w, h)`, `setGround(px)` (may be a no-op), `update(dt)`, `burst(kind, x, y, n)` (petals / crumbs / sparkles for juice), `particles[]` each `{ sprite, x, y, size, rot, flipX, alpha, layer: 'back'|'front' }` (`sprite` is an asset key such as `p_petal`). Bounded (≤ 70). Motion: petals and leaves tumble with a pendulum sway and air drag; crumbs fall with gravity and a tiny bounce; motes drift on slow noise; spores rise with a wobble and pulse their alpha; butterflies flutter on a sine path. Zones: orchard = petals + butterflies; burrow = crumbs trickling from the top + motes; cellar = motes in lantern light + rare drips; grotto = rising spores + star twinkles.

### 4.4 `DDO.Bot` (bot.js) — autopilot
`new DDO.Bot(world, { skill: 0…1, seed })`, `.step(dt)`: in phase 'aim' it "thinks" ~0.25–0.6 s, glides the cursor, then `world.place(c, r)`. It evaluates every empty cell by simulating the resolve on a copy (merge value, cascades, harvests, keeping equal pieces next to each other, keeping the board open). Lower skill → more random choices. Used for the title-screen demo and high-speed tests.

## 5. Renderer, UI, audio (integration — lead)
- Pieces drawn at 0.9 C with a soft shadow; a newly born piece pops with a damped spring (overshoot 1.18); idle plants sway gently (±3°, per-piece phase); hopping pieces follow the world's hop arcs and squash on landing; a falling piece is drawn inside the raindrop with stretch along its velocity, then a splash (droplets, ring) and a soil puff on landing.
- Harvest: the tree swells to 1.15 and shakes (damped oscillation), apples launch in ballistic arcs with spin to the basket, the basket wobbles; petals/leaves flutter down.
- Combo vine: a vertical vine with 12 leaf slots and 4 flower buds; leaves unfurl (scale spring), flowers open with a burst; a wilt droops the top flower. "×N" badge pulses on `multUp`.
- Hover: the target cell glows; cells that would merge pulse with a dotted ring and a little "→" toward the target.
- Zone change: "Dig down!" — the old scene slides **up** and out while the new one comes from below (2.3 s), with soil crumbs.
- Audio (synthesized WebAudio): plink drop, soft landing thud, rising merge chime that climbs with `chain` and `mult`, apple bonks into the basket, crystal sparkle, vine leaf pop, flower bloom, wilt slide, Mo's dig, level fanfare, game-over lullaby. Music changes per zone.

## 6. Test hooks
URL params: `?speed=N&bot=1&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N&skill=0..1`.
`window.DDO.debug`: `world`, `weather`, `mode`, `stats`, `getState()`, `setSpeed(n)`, `startGame()`, `place(c, r)`, `setBot(on, skill)`, `setAutoRestart(on)`, `gotoLevel(i)`, `gift()`, `fill()`, `set(c, r, kind, tier)`, `cellToClient(c, r)` (client px centre of a cell, for Playwright taps).

## 7. Changes agreed during the build
- Event `stray` {c, r} + `CONFIG.STRAY`: on Normal/Hard from zone 2 a pebble may tumble onto a free square after a planting (the only board pressure a careful player can't plan away).
- The rainbow gift comes once per flower level per zone (`multUp` still fires every time), so wilting on purpose can't farm rainbows.
- `merge` fires when the hops land; `harvest` / `crystal` when the square empties; `land` on the first impact. `drop.held` = the drip still hangs under Drizzle.
- Input: a board press within 450 ms of a press on a button is ignored (double click / tap on Play or Resume).
