# Mango's Firefly Match — design spec (the contract)

Every module and every agent works against this file. Names here are exact.
Namespace: `window.MFM`. Storage prefix `mfm:`. Requirement: `../REQUIREMENT.md`.
Forked from `../dragon-cloud-match` (memory-match engine). Internal kind names (`heart`, `drop`, …) are kept; on screen they are **apples** with that motif painted on them.

## 1. Lessons from the reference (classic Concentration, our `dragon-cloud-match`)
| Keep | Change |
|---|---|
| Grid of face-down pairs, flip two, match stays | Matched apples tumble on a ballistic arc (gentle spin + wobble) into Lulu's basket; the cards then pop away |
| A short peek at the start ("Remember the apples!") | Same |
| A sun-clock timer; every match adds time | The sun-clock **is the time of day**: the sky goes dawn → day → sunset → dusk → night as it runs down, and climbs back with every match |
| Tapping a 3rd card closes a wrong pair at once | Same |
| Each face distinct (motif AND colour) | Same, on apples |
| Shield bubble twist | **Removed.** Replaced by **day-to-night visibility**: the board darkens, light comes from Glim (Mango's firefly), face-up cards and fireflies; at night fireflies land on face-down cards and give a glimpse of the apple |
| Dragon flies with a damped spring | **Mango hops** on true ballistic arcs (gravity), squashes on landing |

Fantasy: **a little tree frog hopping across leaf cards in a jungle day that turns into a firefly night.**

## 2. Screen and coordinates
- Logical stage **960×540 px**, y down, units px and seconds. The renderer fits it with *contain* and fills the letterbox with the tileable layers.
- `FLOOR_Y = 478`: top of the stream bank (floor strip drawn y 470–540).
- HUD band: y 0–64 (score pill left, sun-clock bar x 270–550 centre, apple counter pill x 620–780; HTML pause/sound buttons top-right x > 860).
- **Board rect** `BOARD = { x: 180, y: 76, w: 720, h: 392 }`.
- **Lulu** (baby elephant holding the basket) bottom-centre at `LULU = { x: 92, y: 478 }`; drawn 128×176 (top at y 302). Basket centre (where apples land) `BASKET = { x: 92, y: 322 }`.
- Mango's home (sits on a mossy stump left of the board) `HOME = { x: 120, y: 222 }` (body centre; stump drawn by the renderer below him).

## 3. Art style guide
- 100 % original SVG from our generator scripts `tools/art-characters/gen.py` and `tools/art-environment/gen.py` (Python writing files). Web references for inspiration only; never trace.
- Outline ~4 px at drawn size, colour = a darker shade of the fill (never pure black). Round joins/caps.
- One-step shading: flat base + one darker shadow shape + one small highlight.
- No `<text>`, fonts, `<script>`, `<image>`, heavy blur filters, external refs. Transparent backgrounds (except `outside.svg`, opaque).
- Palette mood: lush but soft jungle — leaf greens, teal water, warm wood, orchid pink, mango orange, gold. Draw everything in **daylight**; the renderer darkens for night.
- **Mango**: a round, chubby **lime-green tree frog (#86d65a base, #5aa83a shadow, #3e7d28 outline)** with a **cream belly (#fff3c4)**, **orange round toe pads (#ff9a3c)**, big friendly eyes on top of the head (white with dark-brown pupils and a highlight), rosy cheeks, a tiny smile. Faces right.
- **Lulu**: a **soft grey-lilac baby elephant (#b9b3d6, outline #6f6896)** sitting, with big round ears (pink inside #f7b9c8), holding a **woven golden-brown basket (#d9a35a / #a8743a)** on top of her head with her trunk curled up to steady it. Sleepy-sweet face. Faces right.
- **Glim**: drawn procedurally by the renderer (a warm yellow glow dot with tiny wings), plus `particles/firefly.svg`.
- Card backs: **deep orchid-purple plate** (contrasts the warm bench and the green scenery), faces cream, apples saturated.

## 4. Asset table (`game/assets/default/`)
Sizes = drawn size. Anchors in viewBox units.

### Characters (character artist)
| File | viewBox | Drawn | Anchors / notes |
|---|---|---|---|
| `frog_sit.svg` | 0 0 120 110 | 84×77 | Body centre (60,62) = world `mango.x, mango.y`. Sitting, legs folded under, feet line y≈100. Faces right. |
| `frog_hop.svg` | same | same | Same head/body geometry and body centre; **airborne**: back legs stretched out behind-down, front arms reaching forward, toes spread. |
| `frog_happy.svg` | same | same | Sitting, eyes ^^ closed-happy, arms up, open smile. |
| `frog_oops.svg` | same | same | Round eyes, small "o" mouth, one hand at cheek. Never sad/crying. |
| `frog_sleep.svg` | same | same | Eyes closed, curled low, cheek on hands (game over). |
| `lulu_idle.svg`, `lulu_eat.svg`, `lulu_happy.svg`, `lulu_sleep.svg` | 0 0 160 220 | 128×176 | Bottom-centre (80,220). Basket bowl centre on top (80,25), basket ≈ 90 wide. Identical body geometry; eat = mouth "o" + cheeks pink + basket glow, happy = eyes ^^ + ears flapped out, sleep = eyes closed, trunk relaxed, basket still balanced. Faces right. |
| `apple_<kind>.svg` × 12 | 0 0 100 100 | ≤ 72×72 on a card | Centre (50,54). An apple ≈ 70 wide × 72 tall with a brown stem and one green leaf. Kinds (motif — base colour): `heart` hearts on red, `drop` raindrops on blue, `square` checks on green, `star` stars on yellow, `diamond` diamond band on purple, `hexagon` honeycomb (outlined hexes) on orange, `round` polka dots on pink, `triangle` zigzag band on teal, `moon` crescent moon on pale lemon, `clover` clovers on lime, `octagon` speckles on amber-brown, `bolt` lightning bolt on cyan. Motifs in cream/white or a dark shade, so the kind reads in greyscale too. One shine highlight. |
| `card_emblem.svg` | 0 0 64 64 | ~0.58 × card width | Card-back emblem: a big monstera-style leaf with a little golden apple on it. |
| `icon.svg` | 0 0 256 256 | — | Mango's head with a red apple, on a round leaf-green badge with a firefly glow. |

### Card plates (drawn by the renderer)
- Back: fill `#7a4fb5`, lower bevel `#6340a0`, outline `#3a2063`, 4 corner dots `#ffd76a`; emblem centred.
- Face: fill `#fffaf0`, inner panel `#fff0dc`, outline `#b98a55`. Matched glow `#ffe066`. Keyboard ring `#ff7a59`. Glimpse glow `#fff1a0`.

### Environment (environment artist)
Layers back to front, each **horizontally tileable**, drawn pixel-exact. All in **daylight** colours.
| File | viewBox | Notes |
|---|---|---|
| `levels/<season>/outside.svg` | 0 0 960 540 | Opaque. The deep jungle beyond the canopy: sky gradient, misty layered hills, a far waterfall, tall tree silhouettes. Drifts left at 6 px/s. Spring: pink orchid trees, clear sky. Summer (monsoon): grey-blue rain sky, fuller waterfall. Autumn: warm ochre/amber leaves among the green. Winter (misty season): pale cool mist, soft hills. |
| `room/wall.svg` | 0 0 1200 540 | Shared. The **jungle canopy frame**: tree trunks, hanging vines and big leaves framing **three big transparent openings** per tile in the top half (y ≈ 90–300) through which `outside` shows. A leafy fringe along the top y 0–80. Below y 300: a calm, soft-green fern/leaf bank (behind the board). Leave space for the flowers at `palette.json` → `gears`. |
| `room/floor.svg` | 0 0 600 70 | Drawn at y 470–540. A **little jungle stream**: mossy bank with pebbles on top (y 0–20 of the tile), teal water with ripple highlights below. The renderer scrolls it at 30 px/s (cards float in on the stream). |
| `room/gear.svg` | 0 0 100 100 | A **hibiscus / tropical flower** (5 petals, coral-pink, yellow centre) centred (50,50), slowly turned by the renderer. File name kept from the fork. |

Season keys: `0 spring`, `1 summer`, `2 autumn`, `3 winter`. `levels/palette.json` =
`{ "spring": {"tint":"#…","tintAlpha":0.0,"bench":"#…","accent":"#…"}, …, "gears":[{"x":…,"y":…,"r":…}, …] }` — tint is a light colour wash per season; `bench` is the opaque soft panel behind the board (warm light wood / cream tones that contrast the orchid card backs and cream faces); `gears` are flower positions inside the 1200-wide wall tile (avoid the board area x≥180 & y≥76 when the tile starts at 0 is not possible — keep them in y < 90 or in the openings' frames).

### Particles (environment artist), `particles/`
`petal.svg` (0 0 20 20 pink orchid petal), `butterfly.svg` (0 0 24 20, wings open, blue-morpho-ish), `raindrop.svg` (0 0 8 24 a soft streak drop), `splash.svg` (0 0 24 12 a little crown splash), `leaf.svg` (0 0 20 20 amber jungle leaf), `mist.svg` (0 0 64 64 soft white mist puff, low alpha edges, no blur filter — use concentric low-opacity circles), `firefly.svg` (0 0 16 16 a tiny firefly: dark-amber body, cream wings, glowing yellow tail), `sparkle.svg` (0 0 32 32 four-point star), `spark.svg` (0 0 12 12 round bit).

## 5. Module contracts

### `rng.js` — unchanged.

### `world.js` — `MFM.CONFIG`, `MFM.DIFFICULTY`, `MFM.EGGS`, `MFM.LEVELS`, `MFM.World` (headless, deterministic, no DOM)
API unchanged from the fork:
```
const w = new MFM.World({ seed, difficulty, level, config, customEgg });
w.reset(); w.tap(i); w.tapAt(x,y); w.moveCursor(dx,dy); w.tapCursor(); w.update(dt); w.drainEvents(); w.getState(); w.gotoLevel(i); w.cardAt(x,y); w.layoutFor(cols, rows)
```
- `MFM.EGGS`, `MFM.LEVELS`, phases (`deal → peek → playing → clear | over`), cards, cursor, taps, judging, `missLock`, deal/flip/wiggle/pop: as in the fork.
- **Removed**: everything shield (`shield*`, `eggs`, `braveBonus`, `shieldEvery`, `shieldSpare`, events `shieldUp/shieldBlock/shieldSpare`), `sora`, `puffle`.
- **Mango** `w.mango = { x, y, prevX, prevY, vx, vy, rot, prevRot, squash, prevSquash, state:'sit'|'hop'|'happy'|'oops'|'sleep', stateT, hop: null | { fx, fy, tx, ty, T, t } }`
  - On every tap of a card in `'playing'`, Mango hops to that card: target `(card.cx + c.w*0.30·side, card.y + c.h − 10)` i.e. sitting on the card's bottom edge, offset to the side he came from so he never covers the apple centre. Hop duration `T = clamp(hopBase + dist/hopPerPx, hopMin, hopMax)` (≈ 0.3–0.6 s). **True ballistic arc** with gravity `hopG` (px/s²): `vx = dx/T`, `vy0 = dy/T − ½·hopG·T`, integrated each sub-step (x += vx·dt, vy += g·dt, y += vy·dt), landing exactly at the target at `t = T` (snap the last sub-step). A new tap mid-hop starts a new arc from the current position.
  - `rot` follows the flight: `rot = clamp(atan2(vy, |vx|)·hopTilt, ±0.5)`, eased back to 0 on the ground (first-order, `hopRotResp`). Facing: renderer uses sign of `vx` (keep `faceRight` hint: `w.mango.dir` = +1/−1, updated on hop start when |dx| > 4).
  - `squash` is a damped spring (−0.25…0.25): kick on take-off (stretch, negative) and landing (squash, positive, scaled by landing speed). Positive = wider/shorter.
  - Idle `homeIdle` s without a tap → hop back HOME. Happy (`match`): a small extra hop in place (ballistic, ~30 px high). Oops (`miss` costly): a small startled hop. Sleep (`over`): hop home and sit.
  - Events `hop {x, y, tx, ty}` and `land {x, y, v}`.
- **Lulu** `w.lulu = { state:'idle'|'eat'|'happy'|'sleep', stateT, eaten, squash, prevSquash }` (Puffle's logic renamed).
- **Flyers** (matched apples → `BASKET`): as in the fork (ballistic, gravity `flyG`), plus a real spin `rot += spin·dt` with a little wobble; event `appleLand {kind}`.
- **Day/night (the twist)**:
  - `w.sun01`: 0 = morning … 1 = deep night. Target `clamp(1 − timeLeft/timeLimit, 0, 1)` during `'playing'`; during `deal/peek` the target is 0 (a fresh morning). `sun01` follows the target smoothly (critically damped or first-order with `sunResp` ≈ 1.5/s), so a time bonus makes the sun visibly rise.
  - `w.dark` 0..`CONFIG.nightMax` (0.62) = `nightMax · smoothstep(duskStart 0.45, nightFull 0.85, sun01)`. `w.tod` = `'morning' | 'afternoon' | 'sunset' | 'night'` by sun01 thresholds 0.3 / 0.55 / 0.8.
  - Events (once per level each): `sunset` (sun01 crosses 0.55), `night` (dark crosses 0.3: "Fireflies are out!"). `sunrise {s}` when a time bonus moves the target back by ≥ 0.05.
  - **Moonlight bonus**: a match while `dark ≥ CONFIG.moonDark` (0.3) scores `+moonBonus` (5); `match` event has `night: true`.
- **Fireflies** `w.fireflies[] = { id, x, y, prevX, prevY, vx, vy, card: index|-1, state:'come'|'rest'|'leave', t, ph }`:
  - Active only when `dark ≥ fireflyDark` (0.22) in `'playing'`. Every `DIFFICULTY.fireflyEvery` s (± jitter) while fewer than `fireflyMax` (3) are out, one enters from a random screen edge (outside the board) and flies to a face-down, not-already-targeted card. Prefer (p = 0.6) a card whose partner is `seen` but itself unseen (most helpful), otherwise any face-down card.
  - Flight: steering with max speed `fireflySpeed` (≈ 160 px/s) + a gentle sine wander (`ph`), slowing to land on the card's top-centre area. On arrival: `state='rest'`, the card's `glimpse` rises 0 → 1 over `glimpseIn` (0.25 s), holds `DIFFICULTY.glimpseHold` (Easy 1.8 s, Normal 1.4 s, Hard 1.0 s), then falls over 0.35 s; the firefly then `leave`s (flies off-screen and is removed). When glimpse ≥ 0.5 → `card.seen = true`, event `glimpse {id, x, y}`, `stats.glimpses++`.
  - If the card is tapped/flipped/matched while a firefly is on it, the firefly leaves at once and glimpse fades.
  - When day returns (dark < fireflyDark − 0.05), resting/coming fireflies leave.
  - Cards get a `glimpse` field (0..1) always present (0 by default).
- Score: `pointsPerMatch` 10 (+5 moon). Clear: `clearPerSecond × ceil(timeLeft)` + perfect 50. timeLimit and loop as in the fork.
- `stats = { flips, matches, misses, brokenMisses, glimpses, nightMatches, hops, levelsCleared, perfectLevels, bestStreak, timeBonus, timeLost }`.
- `MFM.DIFFICULTY.<d>` gains `fireflyEvery` (Easy 2.5, Normal 4, Hard 6 s), `glimpseHold`.
- Events: `deal, peekStart, peekEnd, flip, match {ids, kind, x, y, score, apples, night}, miss, flipBack, appleLand, hop, land, sunset, night, sunrise, glimpse, timeBonus, hurry, tick, levelClear, levelUp, gameOver`.
- `getState()` includes `sun01, dark, tod, fireflies (count), mango {x,y,state}`.

### `weather.js` — `MFM.Weather({ width, height, seed })`
- `setLevel(season, { instant })`, `setDark(d)` (0..0.62; scales ambient fireflies), `update(dt)`, `burst(kind, x, y, n)` (`'sparkle'|'spark'|'confetti'|'splash'|'leafpuff'`), `steam(x, y)` (a mist puff).
- `particles[] = { sprite, x, y, size, rot, flipX, alpha, layer, color? }`; layers `'outside' | 'room' | 'front'`. Sprite names = file names in `particles/` without `.svg`.
- Spring: petals tumbling (pendulum flutter) + 1–2 butterflies (flapping = flipX/size squash, wandering path). Summer: rain in 2 depth layers (fast streaks angled by a slow wind, `raindrop` rotated along velocity) + splashes on the stream line y≈478. Autumn: leaves tumbling with pendulum sway. Winter: mist puffs drifting slowly across (room layer, low alpha) + a few dew sparkles. All seasons: decorative ambient **fireflies** in the outside/room layers whose count and alpha scale with `setDark` (none in daylight), blinking slowly.
- Hard cap 260 particles.

### `bot.js` — `MFM.Bot(world, { skill, seed })`: as in the fork; it may use `card.seen` knowledge from glimpses (a glimpse is real information).

### Renderer, assets, audio, UI, main (integrator)
- `assets.js` custom slots: `hero` (Mango), `gem` (one apple; slot key kept), `wall`.
- `render.js` order: outside → outside particles → wall → flowers → room particles → floor (stream) → bench → cards (+glimpse) → stump → Lulu → flyers → Mango (+Glim) → fireflies → tint → **night layer** (dark overlay with light holes around Glim/Mango r≈130, face-up cards, glimpsing cards, fireflies; card outlines re-stroked faintly over the dark) → front particles → juice → HUD (score, sun-clock with sun→moon icon, apple counter) → banners.

## 6. Test hooks
URL params: `?speed=N&bot=1&skill=0.8&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard&night=1` (`night=1` forces the clock to 30 % so testers see night fast).
`window.MFM.debug`: `world, weather, mode, stats, getState(), setSpeed(n), tap(i), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), setTimeLeft(s)`.
Modes: `title` (bot attract demo) → `playing` ⇄ `paused` → `over`.
