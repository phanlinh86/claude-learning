# Juni's Rooftop Serenade — design spec (the contract)

Every module and every agent works against this file. Names here are exact.
Namespace: `window.FRN`. Storage prefix `frn:`. Requirement: `../REQUIREMENT.md`.
This game is a fork of `../panda-oasis-magnet` (same genre). The code was mechanically renamed
(POM→FRN, Dango→Juni, tumble→soot, coin→note, melon→cocoa, Burble→Grammo, palms/bazaar/dunes/stars→spring/summer/autumn/winter).
What changes is listed here. **The magnet is removed; the twist is now Hoot the owl, a helper who appears at combo 5.**

## 1. Lessons from the reference (Pac-Man-style collectors, our own `panda-oasis-magnet`)
| Keep | Change |
|---|---|
| Top-down field, free analog movement (hold a finger → go there), no maze | The hero **trots on the roof** (no flying carpet): `juni.z` is a small trot bounce (0–3 px, only while moving), a tiny hop on a catch. Ears/tail make her feel alive (renderer adds a tail sway) |
| Few slow grumpy-but-cute chasers that steer around obstacles | **Soot puffs** from the chimneys: fluffy round puffballs that **roll** (rotation = distance / radius) and hop on bumps and sharp turns; the face does not rotate (same code as the tumbleweeds) |
| Song meter: each caught item plays the next note of the season's song | Items are **musical notes**: *light* — softer gravity, real air drag, a **pendulum sway** (`rot`) in the air like a little kite, a soft landing with one tiny bounce, then a gentle **hover-bob** just above the roof; no flip. Resting notes **fade** (not sink) |
| Central object that blows items out | **Grammo the gramophone** puffs notes out of his horn |
| Magnet power-up | **Hoot the owl helper at combo 5** (the twist) — §5 |
| Rare heart refill | A mug of cocoa (`cocoa`) |
| Page turn between chapters | A **calendar page flip** between seasons (same renderer effect, calendar look) |

Fantasy: **a little fox trotting over moonlit rooftops, catching the floating notes of a gramophone's song, with an owl friend swooping in to help.**

## 2. Screen and coordinates (unchanged from the reference)
- Logical stage **960×540 px**, y down, units px and seconds. *Contain* fit; the letterbox is filled with the tileable surround `levels/sea.svg` (here: dark roof tiles of the city below).
- Top-down 3/4 view. Every entity's `x,y` is its **ground point** (shadow centre). Things in the air have `z` (px above ground), drawn at `y − z`, shadow at `y`.
- **Draw order:** ground → ground particles → shadows → props, maker, soots, notes, cocoa, Juni **y-sorted by ground y** → Hoot (always above, she flies) → air particles → juice → HUD.
- HUD band y 0–60 (score pill x 14–220; song meter x 300–660; hearts x 680–850; HTML pause/sound buttons x > 860). **Hoot meter** under the score pill (x 14–220, y 62–80): 5 feather dots that fill with the combo towards 5, or, while Hoot is helping, a draining bar with a little owl icon.
- `ARENA = { x: 40, y: 92, w: 880, h: 420 }`. `MAKER = { x: 480, y: 330 }`; solid circle `{ x: 480, y: 305, r: 78 }`; `SPOUT = { x: 480, y: 196 }` (the horn's mouth). `SPAWN = { x: 480, y: 470 }`.

## 3. Art style guide
- 100 % original SVG written by generator scripts in `tools/art-characters/gen.py` and `tools/art-environment/gen.py` (Python, writing files). Web references for inspiration only; never trace.
- Outline ~3.5–4 px at drawn size (scale the stroke with the viewBox), colour = a darker shade of the fill (never pure black). Round joins and caps.
- One-step shading: flat base + one darker shadow shape + one small highlight.
- No `<text>`, fonts, `<script>`, `<image>`, heavy filters, or external refs. Transparent backgrounds (except `ground.svg` and `sea.svg`, opaque).
- Palette mood: **cosy night city**, blue-violet dusk with warm window light. All four seasons are at night but must look clearly different: Spring = cool blue-slate roof, soft pink blossom accents; Summer = warm honey-brown wood deck, golden string-light glow; Autumn = muted terracotta/rust roof tiles, amber leaves; Winter = pale blue-white snow, warm yellow skylight glows. Ground art is **mid/low saturation, low contrast**, and never uses the note colours or Juni's orange in big areas.
- **Juni:** a little red fox `#e8823a`-ish with a cream muzzle/chest/tail tip `#fbefdc`, dark brown socks and ear tips `#5a3426`, a big fluffy tail, a **mustard scarf `#f2c14e`** with a short flapping end, big friendly eyes. Seen 3/4 from the top-front, standing on four legs. **Soot puffs:** fluffy round puffballs in a **soft smoky lavender-grey `#9a90a8`** with lighter tufts `#c4bccf` (must read on every roof, also the dark ones; clear lumpy outline), grumpy-cute face drawn separately. **Notes** (saturated, distinct shape *and* colour, a soft cream halo ring so they pop on dark roofs): 0 = **gold** quarter note ♩, 1 = **sky-blue** eighth note ♪ (one flag), 2 = **coral-pink** beamed pair ♫, 3 = **mint-green** treble clef. **Hoot:** a round little **barn-owl-ish** owl, warm caramel `#c98b4f` back and wings, cream heart-shaped face `#fff4e2`, big round eyes, tiny orange beak, a little blue bow-tie or a tiny nightcap (pick one, keep it simple). **Cocoa:** a red mug with a heart marshmallow and a wisp of steam.

## 4. Asset table (`game/assets/default/`)
Sizes = drawn size. Anchors in viewBox units. All frames of a character share identical body geometry.

### Characters (character artist)
| File | viewBox | Drawn | Anchors / notes |
|---|---|---|---|
| `juni_idle.svg`, `juni_walk1.svg`, `juni_walk2.svg` | 0 0 120 120 | 72×72 | Ground anchor bottom-centre **(60,114)** = where the renderer puts `y − z` (the paws' lowest point ≈ y 112; no shadow in the SVG). Body centre ≈ (60,70). Faces **right** (renderer mirrors). 3/4 view, standing on 4 legs, tail curling up behind (left). idle = standing; walk1/walk2 = trot (diagonal leg pairs swapped, tail and scarf end swing a bit). |
| `juni_happy.svg` | same | same | Eyes ^^, mouth open, ears up, tail high. |
| `juni_hurt.svg` | same | same | Dizzy: swirly eyes (renderer adds stars), sooty smudge on the cheek — never sad, no tears. |
| `juni_sleep.svg` | same | same | Curled up asleep on the roof, tail over her nose, eyes closed. |
| `soot_body.svg` | 0 0 100 100 | 56×56 | Fluffy round puffball, **centre (50,50)**, radius ≈ 44, rotationally neutral (looks fine at any angle — the renderer spins it). Ground point = bottom (50,96). |
| `soot_face.svg`, `soot_face_dizzy.svg` | 0 0 100 100 | 56×56 | Same frame as the body. Only the face: two big white eyes with grumpy-cute brows and a small pout (dizzy: swirly eyes, wobbly mouth), on a soft lighter patch so it reads over the fluff. Centred around (50,52). |
| `note_0.svg` … `note_3.svg` | 0 0 64 64 | 40×40 | Visual centre (32,32) (the note head + stem together centred). Each with a soft cream halo ring/glow behind. The renderer rotates them by `rot` around (32,32). |
| `cocoa.svg` | 0 0 64 64 | 36×36 | Centre (32,32). Mug of cocoa, heart marshmallow, steam wisp. |
| `hoot_fly1.svg`, `hoot_fly2.svg`, `hoot_catch.svg` | 0 0 100 100 | 64×64 | Body centre **(50,52)**. Faces **right**, seen from the front-top. fly1 = wings up, fly2 = wings down, catch = wings spread wide, feet forward, happy closed eyes. No shadow (renderer draws it). |
| `heart_full.svg`, `heart_empty.svg` | 0 0 40 36 | 26×24 | HUD hearts. |
| `icon.svg` | 0 0 256 256 | — | Juni's head + a gold note on a round deep-blue night badge with a crescent moon. |

Remove `magnet.svg`.

### Environment (environment artist)
| File | viewBox | Notes |
|---|---|---|
| `levels/<season>/ground.svg` | 0 0 960 540 | Opaque, one per season (`spring summer autumn winter`). A top-down **flat rooftop** that covers ARENA with ≥ 20 px to spare, a low parapet rim around it, and at the stage edges the flat surround colour so it meets `sea.svg`. spring = blue-slate tiles with moss and a few pink petals; summer = honey-brown wood deck boards with a faded round rug; autumn = rust/terracotta roof tiles with a few scattered leaves; winter = soft snow with gentle drifts, a few warm window-glow patches near the rim. Low contrast, flat decor only, nothing note-like. Leave the maker footprint (circle 480,305 r≈100) plain. |
| `levels/sea.svg` | 0 0 240 240 | Opaque, tileable both ways: dark blue-violet roof tops of the city below, a few tiny warm windows. One shared muted colour for all seasons. |
| `props/maker.svg`, `props/maker_night.svg` | 0 0 240 200 | Drawn 216×180, base centre (120,190) at `MAKER`. Horn mouth **(120,49)** = SPOUT. **Grammo**: an old wooden gramophone box on a little rug, a big brass flower horn pointing up (mouth at the top centre), a record on top; a sleepy happy face on the box front (closed eyes, rosy cheeks). `maker_night` (winter): the same with a snow cap on the box and horn rim and a few fairy lights. Footprint ≈ 200 px wide. |
| `props/<kind>_<season>.svg`, kind ∈ `jar cube bun` | jar 0 0 120 150 · cube 0 0 100 80 · bun 0 0 100 80 | jar drawn 96×120, cube 70×56, bun 80×64. Anchor bottom-centre = ground point. jar (tall): spring = cherry blossom tree in a big pot; summer = lamp post with string lights; autumn = brick chimney with a leaf pile; winter = brick chimney with a snow cap. cube: spring = wooden planter with tulips; summer = stack of wooden crates with a lantern; autumn = rooftop vent box with leaves; winter = snowy skylight glowing warm. bun: spring = round flower bush in a pot; summer = round potted shrub; autumn = round heap of leaves with a pumpkin; winter = round snowbank with a little snowman hat on it (no face). |

`levels/palette.json` = `{ "spring": { "banner", "accent", "tint", "tintAlpha", "sea", "hud" }, "summer": {…}, "autumn": {…}, "winter": {…} }`.

### Particles (environment artist), `particles/`
`petal.svg` (0 0 20 20 pink blossom petal), `firefly.svg` (0 0 24 24 warm yellow-green glow dot with a soft halo), `glint.svg` (0 0 24 24 twinkle), `leaf.svg` (0 0 24 24 small amber leaf), `snow.svg` (0 0 16 16 soft round snowflake), `wisp.svg` (0 0 48 64 soft chimney-smoke wisp), `smoke.svg` (0 0 64 64 soft puff from the horn, warm cream), `dust.svg` (0 0 32 32 soot dust puff, lavender-grey), `sparkle.svg` (0 0 32 32 four-point star), `spark.svg` (0 0 12 12 tiny round bit), `feather.svg` (0 0 24 24 small caramel owl feather). Remove `mote`, `sandgrain`, `droplet`, `ripple`.

## 5. Module contracts

### `rng.js` — unchanged.

### `world.js` — `FRN.CONFIG`, `FRN.DIFFICULTY`, `FRN.LEVELS`, `FRN.ZONES`, `FRN.ARENA`, `FRN.MAKER`, `FRN.SPOUT`, `FRN.SPAWN`, `FRN.World`
API unchanged: `new FRN.World({ seed, difficulty, level, config })`, `reset()`, `setTarget(x,y)`, `clearTarget()`, `setAxis(ax,ay)`, `update(dt)`, `drainEvents()`, `getState()`, `gotoLevel(i)`, `alpha`. Fixed step 1/120 s; every mover stores `prevX/prevY/prevZ`. `zone = level % 4` indexes `ZONES = ['spring','summer','autumn','winter']` (code says zone; the UI says season).
- **State fields** as in the reference unless listed: `t, level, zone, loop, phase ('intro'|'playing'|'clear'|'over'), phaseT, score, hearts, maxHearts, got, goal, combo, comboT, comboWindow, invulnT`, and:
  - `juni = { x, y, z, prevX, prevY, prevZ, vx, vy, face, bank, state:'idle'|'walk'|'happy'|'hurt'|'sleep', stateT, walk, r }` — movement as before (accel/brake tuned for a trotting fox: snappy, little glide); `z` = trot bounce `|sin|` 0–3 px while walking, a small catch hop (≈ 6 px), 0 when idle/asleep. `walk` = trot phase (frames).
  - `soots[]` — unchanged from the tumbleweeds (`roll`, `prevRoll`, `squash`, hops). They come in from the nearest chimney-ish edge ('enter').
  - `notes[] = { id, kind 0..3, x, y, z, vx, vy, vz, prevX, prevY, prevZ, state:'fly'|'ground', age, life, src:'pop'|'maker', rot, prevRot, rotV, bounces, landX, landY, claim:null|'hoot' }`:
    - `'maker'` notes leave SPOUT (z = `spoutZ`) and fly a **light ballistic arc** (gravity `noteG` ≈ 380 px/s², linear air drag `noteDrag` ≈ 0.6 /s on vz going down only so they float down; landing planned 120–300 px from the maker inside ARENA off obstacles — plan with the drag included, landing within ~12 px of `landX,landY`); `'pop'` notes rise out of the roof at their spot (peak ≈ 50 px) and float back down.
    - In the air `rot` is a damped **pendulum sway** (±0.45 rad, ≈ 1.3 Hz; a little sideways drift in phase with it is fine if it stays within the planned landing ±12 px). Landing: one soft bounce (restitution ≈ 0.25), then `state='ground'`, `rot` eases to 0 with a little decaying wobble, `z` = hover-bob `6 + 3·sin(2π·0.8·age)`.
    - Catchable when `z < catchZ` (≈ 60) and Juni's ground point within `pickR`. `air` = caught at z ≥ `airZ` (≈ 24). Ground notes fade after `life` (renderer fades alpha in the last `blinkTime` s). No `spin`/`wob` fields any more.
  - `cocoa = null | {...}` as the reference's melon.
  - **Hoot the owl (the twist)**: `hoot = { state:'off'|'enter'|'help'|'leave', x, y, z, prevX, prevY, prevZ, vx, vy, face, flap, frame:'fly1'|'fly2'|'catch', frameT, left, dur, target (note id | null), cooldown, catches }`.
    - When `combo` reaches `hootCombo` (5) — and on later chains whenever `combo` reaches a multiple of 5 — and `hoot.state==='off'` and `cooldown <= 0`: she **enters** from the top edge (or a top corner) at z ≈ 90, flies in on a smooth curve; event `hootIn {x,y,dur}`; `left = dur = hootTime` (12 s; Easy 15 s).
    - In `'help'` (`left` counts down): she picks the reachable note **farther than `hootFar` (200 px) from Juni**, preferring ground notes and soon-to-fade ones, sets `note.claim='hoot'`, and steers to it with a smooth, physically believable flight: velocity steering with max accel `hootAccel` (≈ 700 px/s²) and max speed `hootSpeed` (≈ 260 px/s), banking `face` changes eased; z cruises at ≈ 70 and **swoops** down to ≈ 18 over the last ~80 px; catch when within 24 px ground distance and `note.z < 60`. A catch emits the normal `note` event with `helper: true` (scores exactly like a Juni catch: combo +1, comboT refreshed, song meter +1, `stats.hootNotes++`), sets `frame='catch'` for 0.35 s and she climbs back to cruise. With no target she circles lazily above the maker. Juni can still catch a claimed note herself (the claim is then dropped).
    - `flap` = wing phase (Hz ≈ 6 while climbing/turning, ≈ 3 when gliding); `frame` = fly1/fly2 from `flap`, `catch` after a catch.
    - When `left <= 0` → `'leave'`: she flies off the nearest top edge at 320 px/s; event `hootOut {reason:'time'}`; when off-screen `state='off'`, `cooldown = hootCooldown` (10 s). Soots and the cocoa ignore her; she never gets hurt. Persists across seasons (if she is helping during the clear, she keeps going); cleared on reset and game over (event `hootOut {reason:'over'}`).
  - `maker = { rumbleT, next, puffT }`.
  - `stats = { notes, makerNotes, airCatches, pinches, cocoas, levelsCleared, perfectLevels, bestCombo, distance, hoots, hootNotes }`.
- **Rules:** note value `10 + 2 × min(10, combo)`; `got >= goal` → `'clear'` (+50, +50 perfect); pinch: heart −1, invuln 2.5 s, hurt, knock-back, soot dizzy, combo ends (Hoot keeps helping until her time is up). Remove everything about the magnet (`magnet`, `magnetItem`, `toMagnet`, `magnet*` config, events, stats). Retune `DIFFICULTY` (Spring on Easy comfortable for a 4–6-year-old; on Easy Hoot must appear in the first season for a typical small kid).
- **Events:** `intro {level, zone}`, `go`, `step {x,y}`, `pop {id,kind,x,y}`, `rumble`, `blow {n}`, `land {id,x,y}`, `bounce {id,x,y}`, `note {id,kind,x,y,score,combo,idx,air,helper}`, `comboEnd {n}`, `sootIn {id}`, `sootHop {id,x,y}`, `pinch {x,y,hearts}`, `hootIn {x,y,dur}`, `hootOut {reason}`, `cocoaPop {x,y}`, `cocoa {x,y,hearts}`, `fade {id,x,y}`, `levelClear {level,bonus,perfect}`, `levelUp {level,zone}`, `gameOver {score}`.

### `weather.js` — `FRN.Weather({ width, height, seed })`
API unchanged: `setLevel(zone, { instant })`, `update(dt)`, `burst(kind,x,y,n)` (`'sparkle'|'spark'|'confetti'|'stars'|'notes'|'feathers'`), `smoke(x,y)` (a soft cream puff from the horn), `dust(x,y)` (lavender soot dust), `sink(x,y)` (a note fading: a few sparkle bits rising), `splash(x,y)` (tiny sparks out of the horn that fall back).
- Season ambience: spring = pink petals drifting and tumbling (pendulum flutter) + a few glints; summer = fireflies (slow wander, blink) + glints; autumn = leaves in 3 depth layers blowing left→right with gusts, tumbling; winter = snow in 3 depth layers (far small slow, near big faster, gentle sway) + an occasional chimney `wisp` rising near the top edge. Sparse over the play area. Hard cap 260 particles.
- `particles[] = { sprite, x, y, size, rot, flipX, alpha, layer, color? }` unchanged; sprites must be names from the particle list above.

### `bot.js` — unchanged contract; ignores notes with `claim==='hoot'` (unless Juni is clearly closer); skill 1 clears the first loop on Normal.

### Renderer, assets, audio, UI, main (integrator)
- Custom picture slots: `hero` (Juni), `note` (all four notes, round sticker), `ground` (floor).
- Renderer: trot bob + tail sway; soot body rotated by `roll` + face; note sway (`rot`) + hover-bob + fade; Hoot (frames, shadow at her ground point, sparkle trail on a catch); Hoot meter in the HUD; calendar page flip between seasons.
- Audio: note = a music-box/celesta note of the season's song; Hoot in = a soft "hoo-hoo"; Hoot catch = a higher note of the same song; soot bump = "poof-boing"; Grammo rumble = crackle + toot; puff.

## 6. Test hooks
URL params: `?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`.
`window.FRN.debug`: `world, weather, mode, stats, getState(), setSpeed(n), setTarget(x,y), clearTarget(), setAxis(ax,ay), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i)`.
Modes: `title` (bot attract demo) → `playing` ⇄ `paused` → `over`.
