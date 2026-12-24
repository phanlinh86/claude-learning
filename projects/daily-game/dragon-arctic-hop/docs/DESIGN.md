# Ember's Aurora Hop — design spec (the contract)

Every module and every agent works against this file. Names here are exact.
Namespace: `window.EAH`. Storage prefix `eah:`. Requirement: `../REQUIREMENT.md`.
Forked from `projects/daily-game/frog-rain-song` (same sideways auto-run hopper shell, hop physics, fair gap generator, page
transition, mobile layer). **The wind twist is removed**; the new twist is a **day-to-night cycle that changes visibility**.
All art, the sky/lighting part of `render.js`, `weather.js`, the texts and the tunes are new.

Legacy names kept on purpose (do not rename, the shell and tests use them): the hero's state object is `world.frog`, the
platform kinds keep their keys (`pad stone bed bucket mush pot potTall`) with new arctic looks (table in §4).

## 1. Lessons from the reference (classic one-button hoppers, our `frog-rain-song`)
| Keep | Change |
|---|---|
| One input; Ember stays near a fixed screen x and the land scrolls left (auto-run) | No wind. The challenge is **light**: each planet spins at its own speed, so day turns to night and back while you play |
| Hop + one smaller double hop (here a **wing flap**), coyote time + buffer | At night it gets dark beyond Ember's warm glow; the next platform is always revealed ≥ 1 s before you must hop for it |
| Falling in the water is never instant death: *splash*, −1 heart, rescue boing, blink | Night notes **glow** and are worth **2** (a reason to love the dark) |
| Notes play the next note of the level's tune | Tunes are played on soft ice-chime bells |
| Fair generator: every gap is a single hop with a minimum tap window | Platform looks: ice floe, ice block, snowbank, crate, sleepy seal (bouncy), ice pillar, tall ice stack |

Fantasy: **it must feel like a cosy little dragon making music by hopping across snowy planets, glowing in the dark.**

## 2. Screen and coordinates
- Logical stage **960×540 px**, y down, px and seconds. Contain-fit, letterbox filled with the game's own scenery.
- Entity `x` are **screen-space x** inside the 960 frame. The land scrolls left at `world.scrollSpeed`; `world.scroll` is total distance.
- `WATER_Y = 488` (`waterY`): icy water surface. Ember's home x `FROG_X = 280` (`frogX`); aimed bounces may move her, she walks back.
- `SPAWN_X = 1300`; despawn when the right edge is < −300.

## 3. Art style guide
- 100 % original SVG from generator scripts in `tools/art-characters/` and `tools/art-environment/`. Web references are for inspiration only; never trace or copy.
- Outline 4 px at drawn size, colour = a darker shade of the fill (never pure black). Round joins and caps.
- One-step shading: flat base + one darker shadow shape + one small highlight.
- No `<text>`, fonts, `<script>`, `<image>`, heavy blur filters or external refs. Transparent backgrounds (except `levels/*/sky.svg`, opaque).
- Palette mood: **frosty arctic planets** — snow whites, ice blues and teals, lilac shadows, deep navy water. Each planet has its own sky hue.
- **Ember** is a **round coral-orange baby dragon** (#ff7a4d family) with a **cream belly**, little rounded back spikes, two tiny **lilac wings**, big friendly eyes, rosy cheeks, and a **sunny-yellow knitted scarf** (+ short trailing ends). Her belly has a soft warm glow highlight (the night light comes from there). Orange + yellow make her pop: **never put big orange/yellow/red shapes near the play band (y 300–490) in the backgrounds.**
- **Notes** are bright musical notes (eighth, beamed pair, quarter) in **hot pink, violet and mint-teal with a white rim** and a pale halo so they read on day snow and at night.

## 4. Asset table (`game/assets/default/`)
Sizes are drawn sizes (1 viewBox unit = 1 px). Anchors in viewBox units. **Keep every viewBox and anchor exactly**.

### Characters (character artist, `tools/art-characters/gen.py`)
| File | viewBox | Drawn | Anchors / hit |
|---|---|---|---|
| `dragon_sit.svg` | 0 0 120 120 | 120×120 | **Feet line** at y 112, centre x 60 = world `frog.x, frog.y` (y is the FEET). Body centre (60,72). Hit circle r 30 around the body centre. Faces right. Standing/sitting happy, wings folded, scarf. Tail curls behind (left), inside the box. |
| `dragon_crouch.svg` | same | same | Same feet line; body squashed lower (anticipation / landing). |
| `dragon_jump.svg` | same | same | Rising: legs tucked back-down, arms up, wings half open, joyful face, scarf ends trailing back. Same body centre. |
| `dragon_flap.svg` | same | same | Double hop: **wings spread wide and up**, little puff lines under the wings are NOT drawn (renderer adds puffs). Same body centre. |
| `dragon_fall.svg` | same | same | Falling/landing: legs reaching down, arms out, wings out for balance, cheeks puffed. |
| `dragon_splash.svg` | same | same | Hurt: wet and shivery, dizzy swirly eyes, a few water drops / a tiny icicle on the nose tip (no tears), still cute. |
| `dragon_sleep.svg` | same | same | Game over: curled up asleep, eyes closed, tail wrapped around, scarf as a blanket, a tiny "z" made of shapes is NOT needed (no text). |
| `note_eighth.svg`, `note_beamed.svg`, `note_quarter.svg` | 0 0 64 64 | 44×44 | Centre (32,32), hit r 22. Eighth = hot pink, beamed = violet, quarter = mint-teal. White rim + pale halo. |
| `heart_full.svg`, `heart_empty.svg` | 0 0 64 56 | 40×35 | HUD: a glossy coral **knitted mitten-heart** or a warm heart with a white snow rim (full) / pale outlined (empty). |
| `beluga_0.svg`, `beluga_1.svg` | 0 0 90 80 | 90×80 | (decor, far back in the water) a friendly baby beluga's head and back peeking up; waterline at y 62 (below is hidden); 2 frames (bob / little spout). |
| `icon.svg` | 0 0 256 256 | — | Ember's head with the yellow scarf and a pink note, on a round navy badge with a green aurora band and stars. Opaque circle background. |

### Environment (environment artist, `tools/art-environment/gen.py`)
Zone keys: `0 moon` (Snowball Moon), `1 glacier` (Glacier Planet), `2 aurora` (Aurora Planet), `3 star` (Starlight Planet).
Layers back to front, each **horizontally tileable**, drawn pixel-exact. Draw every layer **as it looks in daylight**; the renderer
darkens and adds night (stars, aurora ribbons, moon/sun discs) itself.
| File | viewBox | Parallax | Notes |
|---|---|---|---|
| `levels/<zone>/sky.svg` | 0 0 960 540 | 0.05 | Opaque, tileable, NO sun/moon/stars (renderer draws them). moon: pale powder blue → white near the horizon, a big faint grey cratered moon-planet shape low in the corner is fine; glacier: icy cyan with a big pale ringed planet low in the sky; aurora: lilac-teal sky with soft streak clouds; star: soft periwinkle → pale gold horizon (a dawn planet). |
| `levels/<zone>/far.svg` | 0 0 1200 540 | 0.3 | Transparent. Snowy mountains / ice cliffs / far igloo village / icebergs, low contrast. y 0–280 mostly empty; bottom (y 400–540) filled with a far snowy shore. Each zone visibly different (moon: round snow hills + craters; glacier: jagged blue glaciers; aurora: crystal spires; star: rounded hills with an observatory dome and pine silhouettes). |
| `levels/<zone>/mid.svg` | 0 0 1200 540 | 0.6 | Transparent. Snowy pines, ice crystals, snow drifts, a penguin family silhouette, a snowman (no orange carrot — use a lilac or brown nose), mostly y 300–500; snowy bank y 460–540 so nothing shows through under the water. |
| `levels/<zone>/water.svg` | 0 0 600 60 | 1.0 | In front of the platforms, semi-transparent; surface at y 8 (= WATER_Y 488) with a light glint line and small floating ice bits; tileable; deep teal/navy. |
| `lantern.svg` | 0 0 60 150 | — | An ice lantern on a short snowy wooden post: post bottom at (30,150), the lantern glass centre at (30,34) holds a soft warm-white glow (pale yellow #fff3c4 is fine here, it is small). |

**Platforms** (`platforms/`), drawn 1:1 with the **walkable top line at `topY`, centred at x = W/2** (renderer draws at `(plat.x − W/2, plat.top − topY)`). Bottoms go under the water. Tops have a little snow cap so they read in the dark (pale rim).
| File | viewBox | topY | halfW | World top y | Look |
|---|---|---|---|---|---|
| `pad.svg` | 0 0 150 40 | 12 | 60 | 482 (bobs) | Flat round **ice floe**, white snow top, blue-cyan icy edge. |
| `stone.svg` | 0 0 130 80 | 14 | 52 | 452 | Chunky **ice block** with a snow cap, faceted. |
| `bed.svg` | 0 0 320 120 | 22 | 148 | 418 | Long **snowbank** on an ice shelf; a tiny wooden sled and a mini snowman only at the back half, never above y 6. |
| `bucket.svg` | 0 0 110 120 | 10 | 44 | 404 | Wooden **fish crate** (teal-painted) with a snow cap. |
| `mush.svg` | 0 0 130 150 | 22 | 56 | 388 | A **sleepy round seal pup** lying on a little floe, belly up and round; the top of its belly at topY is the bouncy surface; grey-white with lilac shading; eyes closed, smiling. |
| `pot.svg` | 0 0 120 156 | 12 | 48 | 372 | **Ice pillar** with a snow-capped flat top and a few icicles. |
| `potTall.svg` | 0 0 120 210 | 12 | 48 | 320 | **Tall ice stack**: two ice blocks stacked, snow cap, icicles. |

### Particles (`particles/`)
`snow.svg` (0 0 16 16 six-armed flake), `drop.svg` (0 0 16 16 water droplet), `crystal.svg` (0 0 24 24 ice crystal shard), `sparkle.svg` (0 0 32 32 four-point star), `glow.svg` (0 0 16 16 soft warm glow mote), `mist.svg` (0 0 64 64 soft white puff), `star.svg` (0 0 12 12 tiny twinkle star).

`levels/palette.json` = `{ "moon": {"tint","tintAlpha","banner","title","night"}, … }`: `night` = the colour the renderer darkens to (deep navy/violet per planet); titles: "Snowball Moon", "Glacier Planet", "Aurora Planet", "Starlight Planet".

## 5. Module contracts

### `rng.js` — `EAH.RNG(seed)` → `{ next(), range(a,b), int(a,b), pick(arr), chance(p) }` (kept).

### `world.js` — `EAH.CONFIG`, `EAH.DIFFICULTY`, `EAH.PLATS`, `EAH.World` (headless, deterministic, no DOM)
```
const w = new EAH.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0, config: {} });
w.reset(); w.hop() → bool; w.update(dt); w.drainEvents(); w.getState(); w.gotoLevel(i);
w.hitShapes() → [{kind:'circle'|'rect', …, tag}];  w.simulate(state, opts) (bot/tests);  w.dayAt(levelT, zone) → {light, phase}
```
- Fixed sub-step 1/120 s, accumulator, `w.alpha` for interpolation; `prevX/prevY/prevTop/prevRot` as in the fork.
- `phase`: `'ready'` → `'playing'` → `'down'` → `'over'` (as in the fork).
- Hero state `frog = { x, y (FEET), vx, vy, prevX, prevY, rot, prevRot, squash, onGround, plat, airHops (0/1/2), hurtT, flapT (s since the double hop, for the flap pose), state:'sit'|'crouch'|'jump'|'flap'|'fall'|'splash'|'sleep' }`. `flap` = the 0.3 s after a double hop.
- Other state as in the fork: `t, scroll, scrollSpeed, level, zone, loop, levelT, levelLen, hearts, maxHearts, score, noteCount, landed, levelSplashes, run, melodyIdx, plats[], notes[] (+ glow: bool), stats {hops, doubleHops, notes, nightNotes, splashes, landings, mushBounces, cleanLevels, bestRun, nights}`.
- **No wind**: remove the gust state machine, wind drift and wind terms from the generator (the gaps are solved for calm air). `windAt` goes away.
- **Day/night (the twist).** `day = { light (1 = full day … 0 = deepest night), phase: 'day'|'dusk'|'night'|'dawn', cyc (0..1 position in the planet's day, 0 = sunrise), sunX, sunY, moonX, moonY (screen px of the discs; off-screen when down), vis (px: how far ahead of Ember things are fully visible), dark (0..1 overlay strength) }`.
  - Each zone has `dayZone[zone] = { len (s per full day/night turn), start (cyc at levelT 0) }`: moon slow (one long day, ends at dusk, light never below ~0.55 on Easy/Normal), glacier one full turn in ~60 s, aurora fast (≈1.5 turns), star starts at dusk, long night, dawn at the end. Curve: light = smooth day → dusk → night → dawn; `dark = darkMax·(1 − light)` (≈0.72).
  - `vis = visNight + (visDay − visNight)·light` with `visDay` = 2000 (everything) and `visNight` ≈ 430 px (Easy 480, Hard 400). **Fair reveal (unit-tested):** `vis / maxScrollSpeed ≥ minReveal` (1.0 s) for every difficulty and loop cap.
  - At night (`light < nightGlow`, ≈0.35) newly spawned notes are `glow:true` and worth **2**; a note keeps its glow once spawned.
  - Events: `dusk`, `night`, `dawn`, `day` when the phase changes (`{phase, zone}`) — for the banner/sfx. `stats.nights` counts nights.
- **Hop / mushroom (seal) / pad / splash / notes / hearts / score / levels** behave exactly as in the fork (DESIGN of `frog-rain-song` §5), with these values: note +1 (+2 glow), first landing on a platform +1, planet with no splashes +5. Easy is the default and must be easy for a 6-year-old in planet 1.
- Events: `start, hop {x,y,n}, land {x,y,kind,score}, bounce {x,y}, note {x,y,sprite,score,pitch,glow}, splash {x,y,cost}, heart {n}, lowHeart, dusk, night, dawn, day, levelUp {level,zone,clean}, down, gameOver {score}`.

### `weather.js` — `EAH.Weather({ width, height, seed })`
- `setLevel(zone, {instant})`, `update(dt, scrollSpeed, day)`, `splash(x, y, n)` (icy droplets arcing up/falling + a few crystals), `burst(kind, x, y, n)` (`'sparkle'|'drop'|'crystal'|'snow'|'glow'`), `flap(x, y)` (two little snow puffs under the wings).
- `particles[] = { sprite, x, y, size, rot, flipX, alpha, layer }`, layers `'back'|'mid'|'front'`.
- moon: light snowfall, big slow flakes in depth layers; glacier: sparkling ice crystals drifting + light snow; aurora: snow + wind-free swirls of glow motes at night; star: very light snow, at night a few floating warm glow motes (mid). Flakes fall with a gentle sideways sway (sinusoid) and depth layers (far = small/slow/faint). Hard cap 260.

### `bot.js` — `EAH.Bot(world, { skill, seed })` → `step(dt)`; predicts the arc (calm air), hops at the best moment, double-hops on a miss, goes for notes when safe. **Plays fair: at skill < 1 it only reacts to platforms within `world.day.vis`.** Skill 1 survives 10 min on Normal; title demo skill 0.85.

### Renderer, assets, audio, UI, main (integrator)
- Render order: sky → night sky overlay (darken to the planet's `night` colour by `dark`, stars, aurora ribbons on aurora/star at night, sun & moon discs) → back particles → far → mid (both darkened) → lantern posts → beluga decor → mid particles → platforms → notes → Ember → water → splashes → **darkness overlay with light holes** (Ember's warm glow radius ≈ vis, lanterns, glowing notes) → front particles → juice → HUD (hearts, score, planet bar, sun/moon day dial) → planet banner / warp transition.

## 6. Test hooks
URL params: `?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`.
`window.EAH.debug`: `world, weather, mode, stats, getState(), setSpeed(n), hop(), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i)`.
Modes: `title` → `ready` → `playing` ⇄ `paused` → `over`.
