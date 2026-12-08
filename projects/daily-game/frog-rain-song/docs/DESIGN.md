# Plink's Rain Song — design spec (the contract)

Every module and every agent works against this file. Names here are exact.
Namespace: `window.PRS`. Storage prefix `prs:`. Requirement: `../REQUIREMENT.md`.
Forked from `projects/daily-game/fox-factory-flight` (same one-button side-scroller shell, wind gusts that change direction,
storybook page turn, mobile layer). The genre changes from flyer to **tiny platform hopper**, so `world.js`, `bot.js`,
`weather.js`, all art and the scenery part of `render.js` are new.

## 1. Lessons from the reference (classic one-button auto-runners / hoppers, our `penguin-greenhouse-hop` and `fox-factory-flight`)
| Keep | Change |
|---|---|
| One input; the hero stays near a fixed screen x and the garden scrolls left (auto-run) | It is a **hop**, not a flap: Plink can only hop from a platform (plus one smaller **double hop** in the air) |
| Readable gaps; the first 3 s are an easy wide garden bed | Platforms at different heights: lily pads, stepping stones, a raised garden bed, upturned buckets, flowerpots, a bouncy mushroom |
| Coyote time + jump buffer so kids' early/late taps still count | Falling in a puddle is never instant death: *splash*, lose one heart, a big rescue boing up and a safe blink |
| Big score, medal on game over | Musical notes to collect: each one **plays the next note of the chapter's tune** (the "rain song") |
| (new) | **Wind gusts that change direction** in every chapter (tailwind, headwind, updraft, downdraft), always announced 1.5 s ahead by the HUD wind sign, a windsock, slanting rain and an arrow near Plink |

Fantasy: **it must feel like a happy little frog in a raincoat making music by hopping through a rainy garden.**

## 2. Screen and coordinates
- Logical stage **960×540 px**, y down, px and seconds. The renderer fits it with *contain* and fills the letterbox by drawing the tileable layers wider (no black bars).
- All entity `x` values are **screen-space x inside the 960 frame**. The garden scrolls left at `world.scrollSpeed` px/s; `world.scroll` is total distance.
- `WATER_Y = 488` (config `waterY`): the puddle surface. Everything below it is water.
- Plink's home x: `FROG_X = 280` (`frogX`). Wind may push him ±`windDriftMax` px (≈60) around it; he springs back while standing.
- `SPAWN_X = 1300`; despawn when the right edge is < −300.

## 3. Art style guide
- 100 % original SVG written by generator scripts in `tools/art-characters/` and `tools/art-environment/`. Web references are for inspiration only; never trace or copy.
- Outline 4 px at drawn size, colour = a darker shade of the fill (never pure black). Round joins and caps.
- One-step shading: flat base + one darker shadow shape + one small highlight.
- No `<text>`, fonts, `<script>`, `<image>`, heavy blur filters or external refs. Transparent backgrounds (except `levels/*/sky.svg`, opaque).
- Palette mood: a **rainy cottage garden** — fresh greens, wet slate blues, terracotta pots, cream stone, soft lilac/pink flowers. Puddle water is a clear blue-teal.
- **Plink** is a **lime-green frog wearing a sunny-yellow raincoat with a hood and red-orange rain boots**. The yellow coat and red boots make him pop against every chapter (the garden is green/blue, so never put big yellow or red-orange shapes near the play band in the backgrounds).
- **Notes** are bright musical notes (eighth, beamed pair, quarter) in three colours (sky blue, hot pink, violet) with a white rim and a soft pale halo shape so they read on any background.

## 4. Asset table (`game/assets/default/`)
Sizes are drawn sizes (1 viewBox unit = 1 px). Anchors in viewBox units. **Keep every viewBox and anchor exactly**; the world's hit shapes depend on them.

### Characters (character artist, `tools/art-characters/gen.py`)
| File | viewBox | Drawn | Anchors / hit |
|---|---|---|---|
| `frog_sit.svg` | 0 0 120 120 | 120×120 | **Feet line** at y 112, centre x 60 = world `frog.x, frog.y` (y is the FEET). Body centre (60,72). Hit circle r 30 around the body centre. Faces right. Sitting, happy, coat hood up, boots visible. |
| `frog_crouch.svg` | same | same | Same feet line; body squashed lower (anticipation before a hop / landing). |
| `frog_jump.svg` | same | same | Rising: legs stretched back-down, arms forward/up, joyful face. Same body centre. |
| `frog_fall.svg` | same | same | Falling/landing: legs reaching down, arms out for balance, cheeks puffed. |
| `frog_splash.svg` | same | same | Hurt: soaked, dizzy swirly eyes, little water drops on the hood (no tears). |
| `frog_sleep.svg` | same | same | Game over: curled up asleep, eyes closed, hood over the eyes, a tiny leaf umbrella over him. |
| `note_eighth.svg`, `note_beamed.svg`, `note_quarter.svg` | 0 0 64 64 | 44×44 | Centre (32,32), hit r 22. Eighth = sky blue, beamed pair = hot pink, quarter = violet. White rim + pale halo. |
| `heart_full.svg`, `heart_empty.svg` | 0 0 64 56 | 40×35 | HUD icon: a glossy green **lily-pad heart** (full) / a pale outlined one (empty). |
| `duck_0.svg`, `duck_1.svg` | 0 0 90 80 | 90×80 | (decor) a friendly yellow duckling floating, waterline at y 62 (body below it hidden by water); 2 frames (paddle bob / head tilt). |
| `icon.svg` | 0 0 256 256 | — | Plink's head in the yellow hood with a pink note, on a round rain-blue badge with raindrops on the rim. |

### Environment (environment artist, `tools/art-environment/gen.py`)
Zone keys: `0 gate`, `1 pond`, `2 patch`, `3 night`.
Layers back to front. Each tiled layer is **horizontally tileable** and drawn pixel-exact.
| File | viewBox | Parallax | Notes |
|---|---|---|---|
| `levels/<zone>/sky.svg` | 0 0 960 540 | 0.05 | Opaque, tileable. gate: soft grey-blue morning drizzle sky, the cottage roof and chimney far away; pond: rainy noon, brighter, a faint rainbow; patch: sunset after the rain, peach/pink clouds; night: deep blue, moon behind thin clouds, a few stars, glowing cottage windows far away. |
| `levels/<zone>/far.svg` | 0 0 1200 540 | 0.3 | Transparent. Garden fence, hedges, a shed/greenhouse, trees, washing line. Silhouettes are lower-contrast than the play band. Keep y 0–300 mostly sky. Bottom edge (y 400–540) filled (a far grassy bank). |
| `levels/<zone>/mid.svg` | 0 0 1200 540 | 0.6 | Transparent. Tall flowers, sunflowers (patch), reeds and cattails (pond), ferns, foxgloves; mostly y 300–500; a wet grass bank y 460–540 so nothing shows through under the water. Never large yellow/red-orange blobs near y 300–480. |
| `levels/<zone>/water.svg` | 0 0 600 60 | 1.0 | Drawn at y 480–540 **in front of** the platforms (semi-transparent so platform bottoms read as submerged). Surface line at y 8 of the tile (= WATER_Y 488) with a light glint line; ripple shapes; tileable. gate/pond clear teal, patch warm-tinted, night dark blue with moon glints. |
| `windsock.svg` | 0 0 160 64 | — | A striped (white/coral/teal) fabric windsock, hoop at the left. Pivot = hoop centre (10,32); it points to +x when fully inflated. The renderer rotates/scales it on a post. |

**Platforms** (environment artist), `platforms/`. Each sprite is drawn 1:1 with its **walkable top line at `topY`, centred at x = W/2**: the renderer draws it at `(plat.x − W/2, plat.top − topY)`. Bottoms go under the water.
| File | viewBox | topY | halfW (walkable) | World top y | Look |
|---|---|---|---|---|---|
| `pad.svg` | 0 0 150 40 | 12 | 60 | 482 (bobs) | Big lily pad with a notch and one small pink water-lily flower at the back edge. |
| `stone.svg` | 0 0 130 80 | 14 | 52 | 452 | Round cream stepping stone, mossy edge. |
| `bed.svg` | 0 0 320 120 | 22 | 148 | 418 | Raised wooden garden bed; the soil top is the walk line; little lettuce/seedlings only on the back half (never above y 6). |
| `bucket.svg` | 0 0 110 120 | 10 | 44 | 404 | Upturned blue tin bucket, handle hanging at the side. |
| `mush.svg` | 0 0 130 150 | 22 | 56 | 388 | Bouncy mushroom, lilac cap with cream spots (keep red-orange for Plink). Cap top is the line. |
| `pot.svg` | 0 0 120 156 | 12 | 48 | 372 | Terracotta flowerpot with soil top, a tiny sprout at the back. |
| `potTall.svg` | 0 0 120 210 | 12 | 48 | 320 | Tall stack: a pot on an upturned pot (two-tone terracotta). |

### Particles (environment artist), `particles/`
`raindrop.svg` (0 0 10 30 streak), `drop.svg` (0 0 16 16 round water droplet for splashes), `leaf.svg` (0 0 24 24 blown green/orange leaf), `petal.svg` (0 0 16 16 pink petal), `sparkle.svg` (0 0 32 32), `firefly.svg` (0 0 16 16 warm glow dot), `wind.svg` (0 0 120 16 curved streak), `mist.svg` (0 0 64 64 soft white puff).

`levels/palette.json` = `{ "gate": {"tint","tintAlpha","banner","title","music"}, … }`; titles: "The Garden Gate", "The Lily Pond", "The Pumpkin Patch", "The Firefly Night".

## 5. Module contracts

### `rng.js` — `PRS.RNG(seed)` → `{ next(), range(a,b), int(a,b), pick(arr), chance(p) }` (mulberry32). (Kept from the fork.)

### `world.js` — `PRS.CONFIG`, `PRS.DIFFICULTY`, `PRS.PLATS`, `PRS.World` (headless, deterministic, no DOM)
```
const w = new PRS.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0, config: {} });
w.reset(); w.hop() → bool; w.update(dt); w.drainEvents(); w.getState(); w.gotoLevel(i);
w.hitShapes() → [{kind:'circle'|'rect', …, tag}]
```
- Fixed sub-step 1/120 s with an accumulator; `w.alpha` = leftover/step for render interpolation. Every moving thing stores `prevX/prevY` (`prevTop` for platforms, `prevRot` where it rotates).
- `PRS.PLATS` = the platform table from §4: `{ pad:{w:150,h:40,topY:12,halfW:60,top:482}, stone:{…}, … }` (the renderer uses it too).
- `phase`: `'ready'` (Plink sits on the start bed, nothing scrolls, the first hop starts the run) → `'playing'` → `'down'` (hearts gone: he paddles onto a pad and falls asleep, ~1 s) → `'over'`.
- State fields: `t, scroll, scrollSpeed, level, zone (level % 4), loop (floor(level/4)), levelT, levelLen, dayT (0..1 over the 4 chapters), darkness (0..1), lamp {x,y,r}`,
  `frog = { x, y (FEET), vx, vy, prevX, prevY, rot, prevRot, squash (1 = normal, <1 squashed), onGround, plat (platform id or -1), airHops (0/1/2), hurtT, state:'sit'|'crouch'|'jump'|'fall'|'splash'|'sleep' }`,
  `hearts, maxHearts, score, noteCount, landed, levelSplashes, run (notes since the last splash), melodyIdx`,
  `plats[] = { id, kind, x, top, halfW, prevX, prevTop, sink (pad dip px), squash (mushroom spring 0..1), visited }`,
  `notes[] = { id, x, y, prevX, prevY, rot, prevRot, sprite:'eighth'|'beamed'|'quarter' }`,
  `stats = { hops, doubleHops, notes, splashes, landings, mushBounces, cleanLevels, bestRun, gusts }`.
- **Hop:** on a platform (or within `coyote` 0.1 s after walking off) → `vy = −hopV`; in the air once → a smaller double hop `vy = −hopV2`. A tap up to `buffer` 0.12 s before landing hops on landing. Gravity ≈ 2000 px/s². Landing is one-way from above only (feet cross the top while falling, within halfW + a little foot slack). Walking off an edge = falling. Easy has bigger hops/slower scroll.
- **Mushroom** (`mush`): landing bounces Plink up automatically (`vy = −mushV`) and the cap springs (`squash`). **Pad**: dips (`sink` spring) and bobs; ripples.
- **Splash:** feet reach WATER_Y → `splash` event; costs one heart unless `hurtT > 0`; Plink boings up (`vy = −rescueV`) and blinks `hurtT` s. With 0 hearts → `down`.
- **Notes:** placed by the generator along reachable hop arcs and above platforms (never only reachable by a splash). Collected when the frog's body circle touches the note circle: `+1`, `note` event with `pitch` = the next index in the zone's melody (`melodyIdx` wraps). Notes sway gently and lean with the wind.
- **Score:** note +1; each platform landed on for the first time +1 (`land {score:1}`); a chapter with no splashes +5. One heart back every `notesPerHeart` notes (Easy 12, Normal 25, Hard 40).
- **Generator fairness (unit-tested):** every gap from one platform to the next is clearable with a **single** hop in the worst wind that can blow while Plink is over it, with margin; a double hop is only forgiveness. Rising steps are never higher than a single hop reaches. The first 3 s and the first platform after every chapter banner are wide and easy.
- **Wind (the twist), every chapter:** `wind = { phase:'calm'|'warn'|'gust', dir:''|'fwd'|'back'|'up'|'down', k (0..1 eased strength), gx (signed px/s² on Plink horizontally), gy (px/s² added to gravity, negative = lift), warnT, gustT, nextT, sock (−1..1 windsock heading, eased), lean (−1..1 how far rain/notes lean) }`.
  - Gusts alternate with calm; each picks a direction **different from the previous** from the chapter's set: gate `fwd, back`; pond adds `up`; patch and night all four.
  - `gustWarn {dir}` fires `gustWarn` (1.5 s) before the push; `gust {dir}` when it starts; `gustEnd {}` after.
  - `fwd` (tailwind): scroll × (1 + gustScroll·k) and Plink drifts right while airborne (longer hops). `back` (headwind): scroll × (1 − gustScroll·k), drifts left (shorter hops). `up`: gravity × (1 − gustLift·k) (floaty). `down`: gravity × (1 + gustPush·k) (shorter, faster hops).
  - Strength/frequency grow per chapter (`gustZone` table); Easy is gentler; no gust in the first `firstGust` s of a chapter or overlapping its end. The generator accounts for the wind (see fairness).
- **Chapters:** `levelLen` ≈ 60 s on Normal; `levelUp {level, zone, clean}`; after chapter 4 the book starts again (`loop`+1), a little faster. Night (zone 3): `darkness` ≈ 0.45 and `lamp` = the glow of the firefly lantern hanging from Plink's hood.
- Events: `start, hop {x,y,n (1|2)}, land {x,y,kind,score}, bounce {x,y} (mushroom), note {x,y,sprite,score,pitch}, splash {x,y,cost (bool)}, heart {n}, lowHeart, gustWarn {dir}, gust {dir}, gustEnd, levelUp {level,zone,clean}, down, gameOver {score}`.

### `weather.js` — `PRS.Weather({ width, height, seed })`
- `setLevel(zone, { instant })`, `update(dt, scrollSpeed, wind)`, `gust(dir)` / `calm()`, `splash(x, y, n)` (droplets arcing up and falling), `burst(kind, x, y, n)` (kind: `'sparkle' | 'drop' | 'petal' | 'leaf'`).
- `particles[] = { sprite, x, y, size, rot, flipX, alpha, layer }`, layers `'back' | 'mid' | 'front'` (back = behind far layer edge is fine; mid = between mid scenery and platforms; front = over everything).
- gate: light drizzle (back + front, slanted with the wind); pond: steady rain, more front drops; patch: rain stops, blown leaves and petals; night: fireflies wandering (mid) + a little mist + a few drops. **During a gust:** wind streaks (front) moving in the gust direction; rain and leaves lean with `wind.lean`. Hard cap 260.

### `bot.js` — `PRS.Bot(world, { skill, seed })` → `step(dt)` (calls `world.hop()`); predicts the arc with the current wind, hops at the best moment, double-hops when a landing would miss, goes for notes when safe. Skill 1 survives 10 min on Normal; the title demo uses skill 0.85.

### Renderer, assets, audio, UI, main (integrator)
- Render order: sky → back particles → far → mid → windsock posts → duck decor → mid particles → platforms (with contact shadow/ripples) → notes → Plink → water (front) → splashes/ripples → darkness + lantern → tint → front particles → juice → wind arrow → HUD (hearts, score, chapter bar, wind sign) → chapter banner / page turn.
- **Chapter page turn** on `levelUp`: a storybook page curls from right to left over ~1.5 s, with "Chapter N" on the page back (kept from the fork).

## 6. Test hooks
URL params: `?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`.
`window.PRS.debug`: `world, weather, mode, stats, getState(), setSpeed(n), hop(), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i)`.
Modes: `title` → `ready` → `playing` ⇄ `paused` → `over`.
