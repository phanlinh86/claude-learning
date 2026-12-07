# Tansy's Dino Egg Dash — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace `window.TD`. Storage prefix `tdd:`. Exe `TansysDinoDash.exe`, port 49113 (fallbacks 49123/49133/49143).
Forked from `../otter-toyroom-run/` (Otto's Playroom Dash, the newest lane runner): same projection, lane spring, input, jump physics
and mobile layer. **The gravity-per-biome twist is removed (every zone has gk = 1); the new twist is the day-to-night light cycle that
changes visibility.** Acorns were renamed to eggs everywhere in code (`egg` kind, `egg` event, `stats.eggs`, `world.eggs`).

Fantasy in one sentence: **it must FEEL like a brave little fox racing down a dinosaur valley as the day goes by — zip between lanes,
hop the logs, and feel the world grow golden, then dark, until only your lantern and the glowing eggs light the trail.**

## 1. Lessons from lane runners (keep / change)
| Reference idea (Subway Surfers, Temple Run) | Keep | Change for us |
|---|---|---|
| Hero seen from behind, runs into the screen | ✔ | pseudo-3D on a 2D canvas, no 3D engine |
| 3 lanes, swipe to switch, snappy lane change | ✔ | ≈ 0.15 s eased spring with a lean; one queued input |
| Swipe up jump, swipe down roll | ✔ jump / ✘ roll | only jump; tap zones too |
| Instant death, chased | ✘ | 3 hearts (Easy 5), soft tumble + blink, a level gives a heart back; nothing scary |
| Coins in lines and jump arcs | ✔ | dinosaur eggs (3 kinds, same value) in rows and arcs |
| Endless rising speed | ✔ | 4 times of day, then a new day dawns a bit faster |
| Temple Run's darkness / fog levels | twist | **day → night visibility**: mist, clear noon, dimming sunset, lantern night; always fair |

## 2. Screen, world and projection
Unchanged from the fork: **1 u = one lane width**, lanes x = −1, 0, +1, y up from the road, `s` along the track, `z = s − dist`;
camera `CAM {h 1.9, d 3.2}`, visible z ∈ [−1.2, 36], `camX = 0.35·hero.x`. Jump apex ≈ 1.0 u (gk 1 everywhere).
Background: sky gradient, `sky.svg` décor, `far.svg` horizon band (bottom edge on `horizonY`), the valley floor plain (`floorFar` →
`floorNear`), the trail (trapezoid x ∈ [−1.5, 1.5], lane dividers every 2 u, edge pebbles every 1 u), roadside props, objects.
**Light layer (renderer):** after the scene, a darkness overlay with alpha `1 − light` (tinted `palette.dark`) with holes cut for
Tansy's lantern pool, glowing eggs and fireflies; then a **distance haze**: objects and props with z between `vis − 6` and `vis` fade
to the zone's `haze` colour (dawn: mist white-pink; sunset: violet; night: dark), and beyond `vis` they are not drawn (night: obstacles
beyond the lantern but inside `vis` show as faint firefly-dotted silhouettes).

## 3. Art style guide (ALL art agents)
Original hand-written SVG only (web search for inspiration only; never copy or trace; no known characters, brands or logos — Tansy must
not look like any famous fox (no Tails, Nick Wilde, Swiper, Fox from Fantastic Mr Fox, Firefox logo), dinosaurs must not look like
Land Before Time / Barney / Dinosaur Train / Jurassic Park / Good Dinosaur characters: generic friendly round-snouted species).
Flat cartoon picture-book style, rounded shapes, big friendly eyes, one-step cel shading + one highlight, outline ≈ 3 px (viewBox units)
in a dark tone of the fill (never pure black). No `<text>`, fonts, scripts, `<image>`, external refs, no heavy blur filters (a tiny
`feGaussianBlur` glow is OK). `width`/`height` = viewBox. Transparent background unless stated.
**Colour separation:**
- Tansy: tangerine fur `#f07a2a`, shade `#c95a17`, outline `#6a2a0c`, cream chest/tail tip/cheeks `#fff1dc`, dark-chocolate socks and
  ear backs `#4a2a20`, a **teal explorer satchel** `#1fa7a0` (shade `#167a76`, strap `#0f5753`) on her back with a little brass lantern
  `#e0b04a` hanging from it (glass `#fff3c4` — the renderer adds the glow), dark eyes `#2b2034` with white shines, nose `#3a2228`.
  Big fluffy tail with a cream tip — her silhouette must read as a fox at 40 px.
- Eggs (index 0..2): **0 round cream egg `#fff4dc` with chocolate speckles `#8a5a3a`**; **1 tall oval mint-blue egg `#7fd8e6`
  with deep-teal spots `#2a8a9a`**; **2 plump rose-pink egg `#ff8fb3` with a white zigzag band**; each with a white highlight and a
  soft light rim, the brightest small things on the trail. (At night the renderer adds a glow halo; the SVG stays the same.)
- Obstacles are solid and readable: **rock stack** (3 stacked rounded grey-blue boulders `#7f8fa6` with moss `#6aa84f` tufts),
  **fern tree** (a stubby cycad trunk `#8a6a4a` with crosshatch bark and a crown of big green fronds `#4f9e3a`), **fallen log**
  (front view, a mossy brown log across the lane `#8b5a34`, cut end rings), **puffball mushroom** (a round bouncy cream-and-lilac
  spotted puffball `#e9d8ff` / spots `#a27be0`, with a tiny smile — friendly, never scary). Never the egg colours as the main fill.
- Backgrounds softer and less saturated than characters; the trail is a light packed-earth colour tinted per time of day; dinosaurs
  appear only as calm background silhouettes/props (long-necks grazing, a triceratops napping) — never on the trail.

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Characters & items (character artist)
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `tansy_0..3.svg` | 0 0 128 128 | `0.95·laneW0·k` wide at z = 0 | Tansy seen **from behind, slightly from above (¾ back view)**, running into the screen: pointed ears with dark backs, the teal satchel with the lantern hanging at its side, a big swishing tail with cream tip, four legs with dark socks. **Feet line y = 120, body centre (64, 72), body width ≈ 80.** Frames 0–3 = run cycle (legs + tail swish + lantern swing); head/body outline identical except a ±2 px bob in frames 1 and 3. |
| `tansy_jump.svg` | same | same | legs tucked/stretched mid-leap, tail streaming up-back, lantern swung back — same head/body geometry. |
| `tansy_ouch.svg` | same | same | head turned so one squeezed eye (> <) shows over the shoulder, a tiny swirl star, ears flat; same body geometry. |
| `tansy_happy.svg` | same | same | looking back over the shoulder with a big ^^ smile, one paw waving, tail up; same body geometry. |
| `egg_0..2.svg` | 0 0 64 64 | `0.42·laneW0·k` | the three eggs (§3), upright, centred (32, 34), fitting r 26. |
| `tower_0.svg`, `tower_1.svg` | 0 0 128 160 | `0.86·laneW0·k` wide | tall obstacles ("go around"): 0 = rock stack; 1 = fern tree. **Base line y = 154, centre x 64.** |
| `log.svg` | 0 0 160 80 | `0.95·laneW0·k` wide | low obstacle (kind `blocks` in the world): a fallen mossy log across the lane, front view. **Base line y = 74.** Height ≈ 0.42 u. |
| `puffball.svg` | 0 0 96 96 | `0.6·laneW0·k` | the bouncing puffball (kind `ball` in the world, rotatable), centre (48, 48), r 42. |
| `heart.svg`, `heart_empty.svg` | 0 0 48 48 | 28 (HUD) | lives: plump coral `#ff6b6b` heart with a highlight; empty = outline only at 50 %. |
| `tod_0..3.svg` | 0 0 48 48 | 30 (HUD badge) | time-of-day badges: 0 a sun half over a hill with mist lines (dawn), 1 a full round sun (noon), 2 a big low orange-pink sun cut by the horizon (sunset), 3 a crescent moon with two stars (night). No letters. |
| `icon.svg` | 0 0 256 256 | app icon | Tansy's head (front ¾, big eyes) peeking over a spotted egg in a nest, a little lantern glow, on a round badge with a dusk sky and a long-neck silhouette. Readable at 32 px; opaque full-bleed background. |

### 4.2 Times of day (environment artist) — `levels/<b>/`, b ∈ `dawn`, `noon`, `sunset`, `night`
| File | viewBox | Placement | Notes |
|---|---|---|---|
| `sky.svg` | 0 0 960 540 | top-anchored, width `max(VW, 960)` | **transparent** except décor: dawn — a half-risen soft sun, pink wispy clouds, faint stars fading; noon — a few puffy clouds; sunset — long pink/violet cloud streaks, 3 small pterosaur silhouettes gliding (friendly, round); night — moon, many stars, a faint milky band. Keep the bottom 120 px empty. Tileable horizontally. |
| `far.svg` | 0 0 960 300 | **bottom edge on `horizonY`**, tiled seamlessly, parallax | horizon band, transparent above ≈ y 60, low contrast: rolling valley hills, a sleepy volcano with a small steam puff (only in one place per tile), long-neck dinosaur silhouettes grazing, cycad/fern silhouettes; lit per time (dawn misty pastel, noon green-blue, sunset purple silhouettes against warm sky, night dark-blue with a few glow dots). Last 20 px (y 280–300) an opaque soft band in the zone's `floorFar`. |
| `prop_0..3.svg` | 0 0 160 220 | roadside, base line y = 214, centre x 80 | 4 props per time of day (same 4 objects, lit/tinted for the time so the valley feels continuous): 0 a big fern clump, 1 a cycad palm, 2 a friendly baby triceratops napping/sitting by the trail (night: asleep with closed eyes), 3 a nest of eggs on a mossy stone with a little flower (night: a glow-mushroom cluster instead of flowers). Night props darker with a few glow details. |
| `palette.json` | — | — | `{ dawn: {skyTop, skyBottom, floorFar, floorNear, path, pathEdge, divider, vig, haze, dark}, noon: …, sunset: …, night: … }`. `haze` = colour that far things fade into; `dark` = darkness overlay tint. |

### 4.3 Particles — `particles/` (viewBox 0 0 32 32 unless noted, centred)
`dust` (soft puff), `sparkle` (4-point star, white), `dragonfly` (tiny teal dragonfly, top view), `pollen` (soft yellow fluff dot),
`mist` (a soft wide wisp, viewBox 0 0 64 32), `leaf` (fern leaflet), `star` (tiny 5-point star), `firefly` (warm glow dot),
`puff` (round white cloud puff), `ring` (thin white circle for egg pickups).

### 4.4 Time-of-day constants (renderer `ZONE_INFO`, colours from `palette.json`)
| zone | dir | name | banner | label (HUD) | hint |
|---|---|---|---|---|---|
| 0 | dawn | Misty Dawn | "Level 1: Misty Dawn" | Misty | "Swipe to change lanes! The mist hides the far trail." |
| 1 | noon | Sunny Noon | "Level 2: Sunny Noon" | Clear | "Jump over the logs!" |
| 2 | sunset | Golden Sunset | "Level 3: Golden Sunset" | Dimming | "It's getting dark — Tansy lights her lantern!" |
| 3 | night | Starry Night | "Level 4: Starry Night" | Lantern | "Follow your lantern and the glowing eggs!" |

## 5. Code architecture (`game/js/`, classic scripts on `window.TD`)
`rng.js`, `world.js`, `weather.js`, `bot.js` (mechanics engineer); `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `extras.js` (integrator).

### 5.1 `TD.World` (headless, deterministic, fixed 1/120 s sub-steps)
Same API as the fork: `new TD.World(opts)` → `reset({seed, difficulty, level})`, `move(dir)`, `jump()`, `setLane(i)`, `update(dt)`
(`alpha`), `drainEvents()`, `gotoLevel(i)`, `getState()`, `spawn(kind, lane, zAhead, opts)`, `setLayout()` no-op, `TD.World.CONFIG`,
`TD.World.jumpProfile(gk)`, `TD.World.pathY`.
- Gravity: every `zones[z].gk = 1` (keep the machinery, it costs nothing; remove the `gravity` event and `Weather.setGravity` calls).
- **State (new fields for the twist):** `light` (0..1 ambient brightness), `vis` (u, how far ahead things can be seen), `lantern`
  (0..1, Tansy's lantern brightness: 0 by day, eases on during sunset, 1 at night), `tod` (continuous time of day 0..4: zone + progress).
  Everything else as the fork: `time, phase, level, zone, loop, dist, levelDist, goal, progress, endS, speed, score, eggs, hearts,
  maxHearts, difficulty, combo, maxCombo, hero {…}, objects[] {id, kind:'tower'|'blocks'|'ball'|'egg', …, variant}, stats {eggs, jumps,
  lanes, bumps, levels, dist, time, maxAir, maxApex}`.
- **The twist — day to night** (`CONFIG.zones[z]` gets `light: [start, end]`, `vis: [start, end]`, `lantern: [start, end]`,
  interpolated by level progress with smoothstep; the first ~3 s of a level ease from the previous level's end values so nothing jumps):
  | zone | light | vis (u) | lantern |
  |---|---|---|---|
  | 0 dawn | 0.78 → 1.0 | 20 → 34 (mist lifts) | 0 |
  | 1 noon | 1.0 → 1.0 | 36 | 0 |
  | 2 sunset | 0.95 → 0.55 | 34 → 24 | 0 → 1 (lit at progress ≈ 0.5, event `lantern {on:true}`) |
  | 3 night | 0.32 | 18 | 1 |
  A new loop (next day) starts at dawn again.
- **Fairness with visibility (must be unit-tested):** an obstacle row becomes visible when `z < vis`; Tansy must see each obstacle for
  at least `react + 0.45 s` before it reaches her (`vis ≥ speed·(react + 0.45) + 2`) at every difficulty, loop ≤ 3 and progress.
  If needed reduce the zone speed (`zones[z].speedK`, e.g. night −8 %) rather than shrinking `vis`. Rows still keep the fork's gap rules.
  The bot must only react to objects with `z < vis` (it can't see further than a player).
- Event additions: `lantern {on}` (sunset, progress ≈ 0.5), `levelUp {level, zone, bonus}`; `egg {o, x, y, z, variant, points, combo}`
  (renamed from `acorn`). Everything else as the fork (`jump`, `land`, `lane`, `bump`, `heartLost`, `heartGain`, `combo`, `gameOver`, `ballBounce`).
- Patterns as the fork (`tower1`, `tower2`, `blocks1`, `blocks3`, `ball`, `eggLine`, `eggArc`, `eggZig`): zone 0 towers + eggs only,
  logs from zone 1, puffballs from zone 2. First level easy for a 6-year-old.

### 5.2 `TD.Weather` (screen space)
As the fork without `setGravity`; per time of day: dawn — drifting `mist` wisps low over the floor + slow `pollen`; noon — a few
`dragonfly`s darting + `pollen`; sunset — falling `leaf` leaflets drifting (pendulum) + first `firefly`s near the end; night — twinkling
`star`s above the horizon + many `firefly` glows (wander, blink). Particles have a `glow` flag (fireflies) so the renderer can draw them
**above** the darkness overlay. Count < 160, never in the centre lane band near Tansy, never look like eggs.

### 5.3 `TD.Bot`
As the fork; only "sees" objects with `z < world.vis`. skill 1 ≈ never hit; 0.5 ≈ casual.

### 5.4 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`; `window.TD.debug` →
`{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), move(dir), jump() }`.

## 6. Customisation slots
`hero` (Tansy: round sticker that bobs, leans and squashes), `egg` (round inside a light ring), `bg_dawn`, `bg_noon`, `bg_sunset`, `bg_night`.

## 7. Audio (WebAudio, synthesized)
SFX: lane "zip", jump "hop", land "thup", egg "plink" (soft marimba, pentatonic step up with the combo), combo chime, bump
"bonk-boing", log "squish-thud", puffball "bwop" (+ a little "pff" spore puff), lantern on "tink + warm swell", level chime, heart
lost/gain, game over lullaby, best score, click. Music per time of day: dawn — gentle flute/pad with bird chirps (84 bpm); noon —
bright marimba + shaker (104); sunset — warm kalimba + soft strings (92); night — slow music box + cricket ticks (72). Crossfade on change.

## 8. Mobile
Same platform layer as the fork: swipe on threshold crossing (≥ 24 css px within 350 ms), taps by thirds, safe areas, kid-proofing,
`visibilitychange`, home-screen manifest + icons, `shared/daily-mobile/apply.py` (Volume + Score Card).

## 9. Changes after build and QA (2026-12-07)
- Mechanics (MECHANICS.md): `speedK` per zone (sunset 0.97, night 0.9), `visReact` 0.45 / `visPad` 2, `lightBlend` 3 s, `lanternAt` 0.5;
  `TD.World.lightCurve(zone, p)`; `Weather.setTime(tod)` every frame; particles carry `glow`.
- Playtest: Easy 6 hearts, Easy react 1.35, `hitZPad` 0.2, sunset `ball` weight 2, night `gapK` 1.25.
- Renderer: the darkness is one full-screen radial-gradient fill centred on Tansy's light pool (stretches ahead with the lantern) plus
  cached additive glow sprites (lantern, eggs, fireflies, firefly glints on far obstacles) — not an offscreen layer with holes; the
  vignette is skipped while it is on. Haze: feathered top, crossfaded colour, a pre-rendered drifting wisp tile; night haze `#34437a`.
  Trail: dawn `#d9bda3`, noon `#dcc497`. Egg glow skipped within 3.5 u of Tansy in her lane. Level hints (render.js `ZONE_INFO.hint`):
  dawn "The mist hides the far trail. Watch closely!", noon "Sunny and clear! Jump over the logs!", sunset "It's getting dark… puffballs
  bounce across!", night "Follow your lantern and the glowing eggs!"; "Lantern on!" pops when the lantern lights.
