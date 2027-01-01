# Nimbi's Toybox Tunes — design spec (the contract)

Every module and every agent works against this file. Names here are exact.
Namespace: `window.NTT`. Storage prefix `ntt:`. Requirement: `../REQUIREMENT.md`.
Forked from `../frog-jungle-match` (memory-match engine). **Internal names are kept from the fork** to limit churn:
`w.mango` = **Nimbi** (the hero), `w.lulu` = **Tinka** (the music box), `apples` / `flyers` = **notes**, `season` = **zone** index, `EGGS` = note kinds, custom slot `gem` = one note. On screen everything uses the new names.

## 1. Lessons from the reference (classic Concentration, our `frog-jungle-match`)
| Keep | Change |
|---|---|
| Grid of face-down pairs, flip two, a match stays | Matched notes fly a ballistic arc (spin + wobble) into Tinka the music box, who plays the next note of the zone's song |
| Short peek at the start ("Remember the notes!") | Same |
| A timer; every match adds time | The timer is a **wind-up key** that runs down (no day/night) |
| A 3rd tap closes a wrong pair at once (after missLock) | Same |
| Each face distinct (motif AND colour, readable in greyscale) | Same, on music notes |
| Hero hops on true ballistic arcs with squash | **Nimbi bounces** on ballistic arcs whose gravity is the zone's gravity |
| Day-to-night twist, fireflies, moonlight bonus | **Removed.** Replaced by **gentle gravity per zone** (§5) + **Chord bonus** |
| Cards float in along a stream | Cards **fall** onto the board under the zone's gravity and bounce to rest |

Fantasy: **a puffy little cloud bouncing around a giant toy chest, where every zone deeper down has its own gravity.**

## 2. Screen and coordinates (unchanged geometry)
- Logical stage **960×540 px**, y down, px and seconds. Renderer fits with *contain*, fills the letterbox with the tileable layers.
- `FLOOR_Y = 478`: top of the floor strip (toy train track) drawn y 470–540.
- HUD band y 0–64: score pill left, **wind-up timer bar** x 270–550, note counter pill x 620–780, **gravity gauge** (small dial) next to the note counter; HTML pause/sound buttons top-right x > 860.
- `BOARD = { x: 180, y: 76, w: 720, h: 392 }`.
- **Tinka** (music box) bottom-centre `LULU = { x: 92, y: 478 }`, drawn 128×144 (top at y 334). Where notes land (the open lid's mouth) `BASKET = { x: 92, y: 372 }`.
- Nimbi's home (sits on a toy drum left of the board, drum drawn by the renderer) `HOME = { x: 120, y: 222 }`.

## 3. Art style guide
- 100 % original SVG from generator scripts `tools/art-characters/gen.py` and `tools/art-environment/gen.py` (Python writing files). Web references for inspiration only; never trace, no existing characters.
- Outline ~4 px at drawn size, colour = darker shade of the fill (never pure black). Round joins/caps.
- One-step shading: flat base + one darker shadow shape + one small highlight.
- No `<text>`, fonts, `<script>`, `<image>`, heavy blur filters, external refs. Transparent backgrounds (except `outside.svg`, opaque).
- Palette mood: a cozy, sunlit toy room — warm honey wood, cream, primary-ish toy colours softened (tomato red, sunflower yellow, sky blue, mint, lilac), and a starry indigo at the chest bottom.
- **Nimbi**: a round puffy **white cloud sprite (#ffffff base, #dfe6f7 shadow, #8d9bc4 outline)** — 5–6 soft bumps on top, flat-ish round bottom — big friendly eyes (dark-navy pupils + highlight), **rosy cheeks (#ffb3c7)**, tiny smile, two little stubby arms, a small **rainbow-striped scarf or a tiny yellow star hair-clip** as a signature detail. Faces right.
- **Tinka**: a **wind-up music box**: a honey-wood box (#e3a95c, shadow #b97b3a, outline #7a4a22) with brass corners (#f2c94c) and a big brass wind-up key on the right side, a lid hinged at the back that opens like a mouth, a sweet face on the front (eyes + smile), tiny brass feet. States share identical box geometry.
- Card backs: **sky-blue plate** (contrasts the warm wood), faces cream, notes saturated.

## 4. Asset table (`game/assets/default/`)
Sizes = drawn size. Anchors in viewBox units.

### Characters (character artist)
| File | viewBox | Drawn | Anchors / notes |
|---|---|---|---|
| `nimbi_sit.svg` | 0 0 120 110 | 84×77 | Body centre (60,62) = world `mango.x, mango.y`. Resting, bottom line y≈100. Faces right. |
| `nimbi_hop.svg` | same | same | Same body geometry/centre; **airborne**: arms up and out, a little wind-swirl tail puff behind-down, happy open eyes. |
| `nimbi_happy.svg` | same | same | Eyes ^^, arms up, open smile, a couple of sparkles attached. |
| `nimbi_oops.svg` | same | same | Round eyes, small "o" mouth, one hand at cheek. Never sad/crying. |
| `nimbi_sleep.svg` | same | same | Eyes closed, squished a bit lower, a tiny nightcap or a "z" shape made of paths (no text) — game over. |
| `tinka_idle.svg`, `tinka_eat.svg`, `tinka_happy.svg`, `tinka_sleep.svg` | 0 0 160 180 | 128×144 | Bottom-centre (80,180). Lid mouth centre (80,47) = `BASKET`. Identical box geometry. idle = lid slightly open, smile; eat = lid wide open, a soft golden glow inside, cheeks pink; happy = eyes ^^, lid open, little brass feet kicked; sleep = eyes closed, lid closed. Key on the right side of the box. Faces the viewer. |
| `note_<kind>.svg` × 12 | 0 0 100 100 | ≤ 72×72 on a card | Centre (50,54). A chunky music note ≈ 60–70 tall. Kinds (motif painted on the note head + base colour): `heart` red, `drop` blue, `square` green (checks), `star` yellow, `diamond` purple, `hexagon` orange (honeycomb), `round` pink (polka dots), `triangle` teal (zigzag), `moon` pale lemon (crescent), `clover` lime, `octagon` amber-brown (speckles), `bolt` cyan (lightning). Vary the glyph too: crotchet (single), quaver (flag), beamed pair, semiquaver (2 flags) — spread so neighbouring colours don't share a glyph. Motifs cream/white or a dark shade so the kind reads in greyscale. One shine highlight. |
| `card_emblem.svg` | 0 0 64 64 | ~0.58 × card width | Card-back emblem: a little golden wind-up key crossing a white music note. |
| `icon.svg` | 0 0 256 256 | — | Nimbi's face with a red note, on a round sky-blue badge with a wooden rim. Opaque-looking badge. |

### Card plates (drawn by the renderer)
- Back: fill `#4f8fe0`, lower bevel `#3c74c4`, outline `#1f4488`, 4 corner dots `#ffd76a`; emblem centred.
- Face: fill `#fffaf0`, inner panel `#fff0dc`, outline `#b98a55`. Matched glow `#ffe066`. Keyboard ring `#ff7a59`.

### Environment (environment artist)
Zone keys: `0 shelf`, `1 blocks`, `2 plush`, `3 treasure`. Layers back to front, each **horizontally tileable**, drawn pixel-exact. Keep the areas behind the board (x 180–900, y 76–468) calm.
| File | viewBox | Notes |
|---|---|---|
| `levels/<zone>/outside.svg` | 0 0 960 540 | Opaque. What you see through the chest frame for this depth zone. shelf: a sunny toy shelf wall — warm wallpaper, shelves with soft toy silhouettes, a sunbeam; blocks: a deep pile of giant wooden toy blocks (shapes only, no letters) in soft colours; plush: a soft pile of plush toys and pillows (round friendly shapes, muted pastel); treasure: the starry chest bottom — indigo velvet with twinkling glow-stars, a few marbles and a golden coin glint. |
| `room/wall.svg` | 0 0 1200 540 | Shared. The **toy-chest frame**: honey-wood planks and brass corner brackets framing **three big transparent openings** per tile in the top half (y ≈ 90–300) through which `outside` shows. A wooden rim along the top y 0–80. Below y 300: a calm, soft cream-felt panel (behind the board). |
| `room/floor.svg` | 0 0 600 70 | Drawn y 470–540. A **toy train track** on the wooden chest floor: rail with sleepers on top (y 0–22 of the tile), warm planks below. The renderer scrolls it at 30 px/s. |
| `room/gear.svg` | 0 0 100 100 | A **toy pinwheel** (4–6 bright vanes) centred (50,50), slowly turned by the renderer. |
`levels/palette.json` = `{ "shelf": {"tint":"#…","tintAlpha":0.0,"bench":"#…","accent":"#…"}, "blocks": {…}, "plush": {…}, "treasure": {…}, "gears":[{"x":…,"y":…,"r":…}, …] }` — `bench` = opaque soft panel behind the board (cream/light-wood that contrasts the blue backs and cream faces); `gears` are pinwheel positions inside the 1200-wide wall tile, in y < 90 or in the opening frames.

### Particles (environment artist), `particles/`
`mote.svg` (0 0 12 12 warm dust mote / sunbeam sparkle), `block.svg` (0 0 20 20 tiny wooden toy block, a shape on its face), `feather.svg` (0 0 24 12 soft pastel feather), `fluff.svg` (0 0 16 16 plush fluff puff, concentric low-opacity circles, no blur), `star.svg` (0 0 16 16 small glowing 5-point star), `note.svg` (0 0 16 20 small generic music note), `sparkle.svg` (0 0 32 32 four-point star), `spark.svg` (0 0 12 12 round bit), `confetti.svg` (0 0 10 6 a little paper strip).

## 5. Module contracts

### `rng.js` — unchanged.

### `world.js` — `NTT.CONFIG`, `NTT.DIFFICULTY`, `NTT.EGGS`, `NTT.LEVELS`, `NTT.ZONES`, `NTT.World` (headless, deterministic, no DOM)
API unchanged from the fork:
```
const w = new NTT.World({ seed, difficulty, level, config, customEgg });
w.reset(); w.tap(i); w.tapAt(x,y); w.moveCursor(dx,dy); w.tapCursor(); w.update(dt); w.drainEvents(); w.getState(); w.gotoLevel(i); w.cardAt(x,y); w.layoutFor(cols, rows); w.setTimeLeft(s)
```
- Phases (`deal → peek → playing → clear | over`), cards, cursor, taps, judging, missLock, wiggle, pop, scoring of misses, clear bonus: as in the fork.
- **Removed**: day/night and fireflies (`sun01`, `dark`, `tod`, `fireflies`, `glimpse`, `moonBonus`, events `sunset/night/sunrise/glimpse`, stats `glimpses/nightMatches`). Keep `card.glimpse = 0` always present (renderer compatibility) — or drop it and the renderer will adapt; say which.
- **Zones + gravity (the twist)**: `NTT.ZONES = [ {key:'shelf', name:'Top Shelf', grav:1.0, label:'normal'}, {key:'blocks', name:'Block Bin', grav:0.7, label:'floaty'}, {key:'plush', name:'Plushie Pile', grav:1.3, label:'heavy'}, {key:'treasure', name:'Treasure Bottom', grav:0.5, label:'moon'} ]`. `w.grav` = the current zone's multiplier (the chest loop may keep it the same). `w.gravLabel`. Event `gravity {g, label, zone}` emitted with `deal` at every level load.
  Everything that falls uses `g_base × w.grav`: Nimbi's hop gravity `hopG` (hop times/apex clamps must still hold: HUD apex clamp, min rise, hop time limits scaled sensibly — floaty = slower, higher; heavy = quicker, lower; never slower than ~0.85 s), flyers `flyG`, the deal fall `dealG`.
- **Deal = falling cards**: each card starts `dealDrop` px above its slot (off the top of the screen) and falls under `dealG·grav` with a per-card stagger (columns and rows), lands and bounces (restitution ≈ 0.3, at most 2 visible bounces, settles in finite time), plus a tiny tilt `dealRot` while falling that settles to 0. Card fields: `dealY` (px offset added to y; ≤ 0 = above the slot) and `dealRot` (rad); keep `dealX = 0`. Save `prevDealY` for interpolation. Events `cardLand {id, x, y, v}` on the first impact of each card (for a soft "tok" sound + dust puff; the renderer may throttle the sound).
- **Nimbi** `w.mango = { x, y, prevX, prevY, vx, vy, rot, prevRot, squash, prevSquash, state:'sit'|'hop'|'happy'|'oops'|'sleep', stateT, hop, dir }` — as the fork's frog (true ballistic arc, velocity-Verlet, snap at T, squash spring: take-off stretch, landing squash scaled by landing speed — a cloud is softer: more squash, a bit more damping), with gravity `hopG·grav`. Events `hop`, `land`.
- **Tinka** `w.lulu = { state:'idle'|'eat'|'happy'|'sleep', stateT, eaten, squash, prevSquash }` (unchanged logic).
- **Flyers** (matched notes → `BASKET`): ballistic with `flyG·grav` (floaty zone → longer, higher flights; keep the apex out of the HUD), real spin + wobble; event `appleLand {kind}` (name kept). Each flyer: `{ id, kind, x, y, prevX, prevY, rot, prevRot, t, T, ... }` as the fork.
- **Chord bonus**: a match made while any flyer from an earlier match is still in the air scores `+chordBonus` (5) and `chordTime` (0.5 s) extra; `match` event gets `chord: true`; event `chord {x, y, n}` (n = chord streak in a row); `stats.chords++`.
- Score: `pointsPerMatch` 10 (+5 chord). Clear: as the fork.
- `stats = { flips, matches, misses, brokenMisses, chords, hops, levelsCleared, perfectLevels, bestStreak, timeBonus, timeLost }`.
- Events: `deal {level, season}, gravity, cardLand, peekStart, peekEnd, flip, match {ids, kind, x, y, score, apples, chord}, chord, miss, flipBack, appleLand, hop, land, timeBonus, hurry, tick, levelClear, levelUp, gameOver`.
- `getState()` includes `grav, gravLabel, zone (key), mango {x,y,state}, flyers (count)`.

### `weather.js` — `NTT.Weather({ width, height, seed })`
- `setLevel(zone, { instant })`, `setGravity(mul)`, `update(dt)`, `burst(kind, x, y, n)` (`'sparkle'|'spark'|'confetti'|'dust'|'notes'`), `puff(x, y)` (a fluff puff, used for card landings).
- `particles[] = { sprite, x, y, size, rot, flipX, alpha, layer, color? }`; layers `'outside' | 'room' | 'front'`. Sprite names = file names in `particles/` without `.svg`.
- shelf: dust motes drifting slowly in a sunbeam (gentle, almost weightless, twinkle). blocks: now and then a tiny toy block tumbles down (rotating, bounces once on the floor line y≈478 with restitution, then fades). plush: feathers fall with pendulum sway + drag, fluff puffs drift. treasure: glow-stars twinkle in the outside layer and tiny stars drift slowly (moon gravity). Falling things scale their gravity with `setGravity`. `burst('confetti')`: confetti with drag + flutter under gravity. `burst('notes')`: little notes rising and fading.
- Hard cap 260 particles.

### `bot.js` — `NTT.Bot(world, { skill, seed })`: as in the fork (memory model of seen cards); glimpse logic removed.

### Renderer, assets, audio, UI, main (integrator)
- `assets.js` custom slots: `hero` (Nimbi), `gem` (one note; slot key kept), `wall`.
- `render.js` order: outside → outside particles → wall → pinwheels → room particles → floor (track) → bench → cards → drum → Tinka → flyers → Nimbi → tint → front particles → juice → HUD (score, wind-up timer, note counter, gravity gauge) → banners.

## 6. Test hooks
URL params: `?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`.
`window.NTT.debug`: `world, weather, mode, stats, getState(), setSpeed(n), tap(i), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), setTimeLeft(s)`.
Modes: `title` (bot attract demo) → `playing` ⇄ `paused` → `over`.
