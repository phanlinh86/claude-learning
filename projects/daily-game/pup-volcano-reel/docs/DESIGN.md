# Gizmo's Apple Splash — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Scaffolded from `../sub-reef-reel` (same fishing engine). Namespace `window.PR` (kept). Storage prefix `gas:`. Exe `GizmosAppleSplash.exe`, port 47697.
Fantasy in one sentence: **it must FEEL like apple-bobbing with a fishing rod in a different gravity on every floor — the claw sinks with weight and floats back with buoyancy, the line sways in a gentle current, every good reel tap gives a satisfying tug, and on a floaty floor everything drifts like a dream while on the heavy floor it all drops and zips.**

**Internal ids kept from the scaffold** (so the engine, bot and tests keep working): items `kind:'flake'` = apple, `kind:'gummy'` = Snippy crab (in a bubble), `kind:'fish'` = decorative fish; apple types `berry` (red), `lime` (green), `grape` (yellow), `gold` (golden). `world.taffy` = Gizmo's animation state. Level ids `cellar|lobby|library|rooftop` (= Lagoon Dock, Banana Loft, Hot-Spring Terrace, Starry Lookout) are kept for folder names and code. Only the asset *files* and on-screen words are new.

## 1. Lessons from fishing games (keep / change)
| Reference idea | Keep | Change for us |
|---|---|---|
| One-input fishing (hold to drop, release to rise) | ✔ hold = sink, release = float up | sink/float speed follows the floor's gravity |
| Fish swim across at depths, deeper = worth more | ✔ depth bands with value | apples float inside warm-spring bubbles; little fish are decoration |
| Timing reel meter (needle + sweet zone) | ✔ needle, green zone, gold Perfect centre | same rules on every floor (fairness), zone jumps after every tap |
| Hazard that cuts the line | ✔ Snippy crab in a bubble | grumpy-cute; *snip*, its bubble pops and it tumbles away, line goes "boing" |
| Rare golden fish | ✔ golden apple = 50 (5× red) | faster, glitters, needle a bit quicker |
| Catch animation | ✔ | **twist**: Gizmo tosses the apple into the basket on a real ballistic arc in this floor's gravity |
| Long tutorials | ✘ | level 1 is 1× gravity and teaches itself: no crabs for 10 s, wide zone |
| Inky the helper (scaffold twist) | ✘ removed | replaced by the gravity twist and the gravity gauge |

## 2. Screen & coordinates (unchanged from the scaffold)
- Logical size: landscape 16:9 → **960×540** (width up to 1280 at 540 tall); other landscape → 960 wide, height ≤ 960; portrait → 560 wide (720 when aspect ≥ 0.6), height ≤ 1600. World code uses `W`,`H` from `reset`.
- Units: px (logical), seconds. y grows downward.
- Vertical layout: `SURFACE_Y = 150` — top of the balcony (Gizmo stands on it). Balcony 150 → 190. `WATER_TOP = 190` (the pool edge under the balcony: the apple pool starts here). `FLOOR_Y = H − 34` pool-bottom line. Hatch: centred at `holeX = round(W/2)`, 64 px gap in the balcony. Hook range `minHookY = WATER_TOP + 14`, `maxHookY = FLOOR_Y − 22`. Hook x = `holeX + hook.sway`.
- Depth bands (fractions of `minHookY..maxHookY`): shallow 0–0.36 (red), middle 0.36–0.68 (green), deep 0.68–1 (yellow). Golden any band.
- Gizmo stands on the balcony left of the hatch; sprite placed so his **rod tip** lands at about `(holeX − 4, 70)`.
- Play band (calm, no overlays): `holeX ± 160` from `WATER_TOP` to `FLOOR_Y`. HUD in the top corners; the **gravity gauge** HUD widget sits on the balcony right of the hatch (`holeX + 150, 40`, where the scaffold's combo widget was); the reel meter sits right of the hook (mirrored left if needed).

## 3. Art style guide (ALL art agents)
Original hand-written SVG only (web search for inspiration only; never copy or trace; no known characters, brands or mascots — Gizmo must not look like any famous robot dog (no Astro Boy, no WALL-E, no K-9, no Sony aibo look); crabs must not look like any famous cartoon crab). Flat cartoon, rounded shapes, big friendly eyes, one-step cel shading + one highlight, outline ≈ 3 px (viewBox units) in a dark tone of the fill (never pure black). Soft, saturated, friendly; nothing scary. No `<text>`, fonts, scripts, `<image>`, external refs. `width`/`height` = viewBox. Transparent background unless stated.
**View:** side view. Gizmo faces **right** (towards the hatch). Swimmers face **right**; the renderer flips them.
**Colour separation:** pool water is aqua/turquoise → deep blue (never green-teal; the green apple must pop). Apples are **red, bright lime-green, sunny yellow, gold**, each with a cream highlight, a brown stem and one green leaf; crabs are **violet/lilac with pink cheeks**; Gizmo is **pearl white/silver with sky-blue panels, coral-orange ear tips and a coral antenna bulb, a teal visor-eyes face screen is NOT allowed — real round eyes**. Backgrounds keep the play band (below the balcony, `holeX ± 160`) calm blue/turquoise and avoid saturated red/lime/yellow/violet there.

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Characters & items (character artist)
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `gizmo_idle.svg`, `gizmo_reel.svg`, `gizmo_happy.svg`, `gizmo_oops.svg` | 0 0 160 160 | 128 × 128 | Gizmo the little robot pup, side view facing right, sitting/standing on 4 short legs with round foot-pads: rounded boxy pearl-white body with sky-blue chest panel and rivets, round head with floppy metal ears (coral tips), big friendly round eyes, little nose, antenna with a coral bulb, wagging spring tail on the left. He holds a short **fishing rod** in a front paw, angled up-right, with a tiny reel. Feet **bottom line y = 150** (placed on `SURFACE_Y`). **Body centre (72, 98)**. **Rod tip: idle (150, 22)**; reel: rod bent a bit, tip ≈ (146, 14), reel shows motion lines; happy: tip as idle, ^^ eyes, open smile, tongue, antenna sparkles; oops: "o" mouth, eyes wide, ears up, tip as idle. Body geometry identical across frames (tail/ears may differ). Report each frame's rod tip. |
| `basket.svg` | 0 0 64 64 | 44 × 44 | woven straw apple basket with two apples peeking out. Bottom centre (32, 62) on `SURFACE_Y`, drawn left of Gizmo. Opening (rim centre) ≈ (32, 22). |
| `hook.svg` | 0 0 32 48 | 24 × 36 | small round red-and-white float on top (y 2–16) + a little 3-finger grabber claw below (silver, open). **Line attach (16, 2)**. Hit centre (16, 32). |
| `apple_red.svg`, `apple_green.svg`, `apple_yellow.svg`, `apple_gold.svg` | 0 0 64 64 | 40 × 40 (gold 44) | round shiny apples with a stem + leaf; gold has sparkles and a warmer rim. Centre (32, 34). Each must read on dark blue water. |
| `bubble.svg` | 0 0 96 96 | 62 × 62 | transparent warm-spring bubble wrapping an apple: thin pale rim, glossy highlight top-left, fill alpha ≤ 0.18. Centre (48, 48). |
| `crab.svg`, `crab_snip.svg` | 0 0 96 80 / 0 0 96 96 | 64 × 53 / 80 × 80 | Snippy: grumpy-cute violet crab facing right with two raised round pincers, eyes on short stalks, heavy-lidded grumpy eyes, little pout. crab = sitting in the bottom of a thin bubble (bubble rim drawn around it, alpha ≤ 0.2). crab_snip = no bubble (it popped), crab tumbling with pincers up, surprised "o" mouth, a few tiny pop droplets around (funny, not scary). Centre (48, 40) / (48, 48). |
| `fish_a.svg`, `fish_b.svg` | 0 0 80 48 | 50 × 30 | decorative friendly tropical fish facing right: a (round orange-and-white-dotted fish, NOT clownfish-like stripes of a known character), b (slim sky-blue fish with a yellow tail). Centre (40, 24). Tail on the left. |
| `spool.svg` | 0 0 64 64 | 34 | HUD life icon: a little fishing reel spool with red line. |
| `gauge.svg` | 0 0 96 64 | 72 × 48 | gravity gauge face, no needle: a half-round dial (pivot at (48, 54)), cream face, arc band from left (light blue, a little **feather** icon at the left end) to right (warm orange, a little **round rock** icon at the right end), tick marks at 0.5×, 1×, 1.3× positions (angles: value v maps to angle = π·(1 − (v − 0.3)/1.2) from the +x axis, i.e. 0.3 = far left, 1.5 = far right), wood/brass rim. The renderer draws the needle. |
| `icon.svg` | 0 0 256 256 | app icon | Gizmo's head and front paw peeking in, holding up a red apple with the grabber claw, bubbles, a tiny volcano silhouette, on a round turquoise badge; readable at 32 px. Opaque round badge on transparent. |
| `dock_gap.svg` | 0 0 96 80 | 96×80 centred on `holeX`, svg y 10 = `SURFACE_Y` | (environment artist) the two rounded wooden/stone ends of the hatch, transparent between (shared by all floors). |

### 4.2 Floors (environment artist) — `levels/<lvl>/` with lvl ∈ `cellar` (Lagoon Dock), `lobby` (Banana Loft), `library` (Hot-Spring Terrace), `rooftop` (Starry Lookout)
| File | viewBox | Drawn | Notes |
|---|---|---|---|
| `sky.svg` | 0 0 960 200 | y 0–200, tiles, drift 5 px/s | **opaque** sky/back wall seen from the floor. Horizontally tileable. Lagoon Dock: bright morning sky, sea horizon, distant friendly volcano Old Ember with a tiny puff cloud; Banana Loft: soft green-gold sky through big banana leaves, lighthouse stripes on the frame; Hot-Spring Terrace: warm peach-pink sunset sky, steam haze, warm rocks; Starry Lookout: deep navy night with stars, a soft moon, Old Ember glowing gently orange at the top (cozy, not scary). |
| `far.svg` | 0 0 960 200 | y 0–200, tiles, drift 2 px/s | transparent; things along the back, bottom ≈ y 165: Dock: palm trees, wooden posts, a beach hut, a rope; Loft: banana plants with bunches, hanging vines, a hammock; Terrace: stacked lava rocks, tiki torches (soft flames), bamboo fence; Lookout: lighthouse railings, the big lamp housing, telescope, string lights. Tileable. |
| `dock.svg` | 0 0 960 80 | drawn at y 140–220 (svg y 10 = `SURFACE_Y`) | tileable balcony: top edge at svg y 10, front to y ≈ 50, posts every ~160 px reaching to y ≈ 65; transparent above y 4 and below. Per floor: Dock = wooden planks; Loft = bamboo; Terrace = smooth warm stone; Lookout = painted lighthouse iron (red/white). Render cuts a 64 px gap at `holeX`. |
| `water.svg` | 0 0 960 400 | stretched once to `W × (H − 170)` from y 170 | **opaque** pool water gradient (lighter at top), soft light shafts (Dock and Loft only), no sharp details. |
| `reef.svg` | 0 0 960 320 | bottom = `H`, tiles, drift 3 px/s | transparent; pool bed in the bottom 40 px (top ≈ svg y 286 = `FLOOR_Y`): Dock sand + shells + sea grass; Loft pebbles + water plants; Terrace smooth rounded volcanic stones + little bubble vents; Lookout dark sand with glowing star-pebbles. **Keep x 320–640 low and calm** (≤ 60 px tall). |
Water palette (top → bottom): Dock `#7fe0e6 → #1f6f9a`; Loft `#6fcfe0 → #1d5f8a`; Terrace `#9adbe3 → #2f6f96` (milky); Lookout `#3b5fa8 → #0f1f4d`.

### 4.3 Particles — `particles/` (viewBox 0 0 32 32, centred, transparent edges)
`bubble_s` (tiny bubble), `mote` (sea-spray glint, white-gold soft dot), `plankton` (firefly / pollen glow speck, warm yellow-green), `kelp_bit` (tiny palm/banana leaflet, falls with a pendulum flutter), `lamp` (soft glowing tiki-lantern orb, warm), `ray` (soft light glint), `ring` (ripple ring, white stroke), `sparkle` (4-point star), `drop` (water droplet), `star` (5-point star for catch bursts), `puff` (soft round white steam puff), `heart` (pink heart), `leaf` (green apple leaf, for catch bursts).

## 5. Code architecture (`game/js/`, classic scripts on `window.PR`)
`rng.js`, `world.js`, `weather.js`, `bot.js` (mechanics engineer); `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js` (integrator).

### 5.1 `PR.World` (headless, deterministic for seed + inputs, fixed sub-steps ≤ 1/120 s)
Same API and state as the scaffold (`reset`, `press`, `release`, `update`, `drainEvents`, `setLayout`, phases `roam|reel|snap|over`, `level`, `zone` = level % 4, `score`, `lines`, `flakesInZone`, `flakesNeeded`, `layout`, `hook`, `items`, `reel`, `taffy`, `invuln`, `stats`, `current`/`wind`, `currentAt(dt)`) with these changes:
- **Removed:** the Inky helper (`world.helper`, `helping()`, `forceHelper()`, `helperArrive/helperLeave/helperShoo` events, `helper*`/`shoo*` CONFIG, `stats.helper*`, the +10 bonus). `world.combo` and `combo`/`comboBreak` events and `stats.maxCombo` stay (a streak stat + click pitch); `catch` events keep `bonus: 0`.
- **Gravity per floor (the twist):** `CONFIG.gravityZone = [1.0, 0.7, 1.3, 0.5]` (×, by zone), `CONFIG.gravityBlend = 2.5` s. `world.gravity = { value, target, from, blend }` — `value` is what everything reads; on `levelUp` it eases (smoothstep over `gravityBlend`) from the old to the new zone value; event `{type:'gravityShift', from, to}` right after `levelUp`. `world.gravityAt(dt)` for the bot. `reset` starts at zone 0's value (or the `level` option's zone, instant).
  - **Claw:** weight and buoyancy both scale with g: sink accel = `sinkAccel·g`, rise accel = `riseAccel·g`; quadratic drag so terminal speeds scale ≈ `sinkTerm·g^k` / `riseTerm·g^k`, with k chosen (≈ 0.5, real physics) so that floor pacing stays ≈ 45–90 s for intended players. Visible: on 0.5× the claw glides down slowly and floats up lazily; on 1.3× it drops briskly. The limit bounce scales with g too.
  - **Apples, crabs, fish bob:** vertical bob of each floater = buoyant oscillation: period ∝ `1/√g`, amplitude ∝ `1/g` (clamped, e.g. ≤ 2.2× base), so on floaty floors they drift high and slow, on the heavy floor they bob small and quick. Smooth when g changes (integrate a phase, never jump).
  - **Escapes:** an escaping apple floats up and away with rise speed ∝ g (buoyancy); a snipped crab tumbles **down** (it is heavier than water once its bubble pops) with g, spinning, with drag.
  - **Toss (catch animation, in the world for determinism):** when a catch happens (`catch` event, unchanged timing and points), push `world.tosses[] = {type, x, y, prevX, prevY, vx, vy, rot, vr, t, T}`: a ballistic arc from the claw at the hatch to the basket opening (`layout.basketX`, `layout.basketY` = rim; mechanics engineer adds them to the layout from the same numbers the renderer uses: basket bottom centre at `holeX − 150`, rim 26 px above `SURFACE_Y`), gravity `tossG = 900·g` px/s², flight time `T = clamp(1.0·g^−0.75, 0.8, 1.6)` s, launch velocity solved so it lands exactly in the rim; spin `vr` ±. Event `{type:'tossLand', item}` when it lands (removed then). Bounded (≤ 4 at once).
  - **Gizmo's happy hop:** `taffy.hop` (px, ≥ 0 upward) + `taffy.hopV`: on a catch, a jump with `hopV0 = 240` px/s against `g·1400` px/s², landing squash `taffy.squash` (0..1, decays). Renderer draws Gizmo at `y − hop`.
- Points: berry 10, lime 20, grape 30, gold 50; +5 per Perfect. Rest of the rules as the scaffold (3 slips → escape; crab touch in roam → snap; level clear → `levelUp`, +1 line; no crabs in the first 10 s of level 0).
- CONFIG (with units and why) at the top of `world.js`, presets in `CONFIG.difficulty`.

### 5.2 `PR.Weather` — same API as the scaffold, plus `update(dt, {..., gravity})` (`gravity` = `world.gravity.value`, default 1).
- Upper band (above `surfaceY`, layer 'sky'): Dock — `mote` spray glints drifting + a few `bubble_s`; Loft — `kelp_bit` leaflets fluttering down (pendulum tumble, fall speed ∝ √g… slower when floaty) + `plankton` pollen; Terrace — `puff` steam rising (warm air: rise ∝ g) + a few `lamp`s bobbing; Lookout — `plankton` fireflies wandering + `sparkle` star twinkles.
- Water (below `waterTop`): rising `bubble_s` with wobble (rise speed ∝ g: buoyancy), hook trail bubbles while the hook moves, Dock `mote`, Loft `plankton`, Terrace extra fast bubbles from the vents, Lookout `sparkle` glints. Bursts: `drop`s from a splash fall with `g`. All nudged by `wind`. Bounded (< 160 particles). Works for any canvas up to 720×1600.

### 5.3 `PR.Bot` — as the scaffold (steer to the best reachable apple, predict the swayed hook + drifting apple using this floor's gravity-scaled claw speeds, avoid crabs; tap in the zone with skill-based reaction delay + error). No helper logic. `bot.stats`.

### 5.4 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`; `window.PR.debug` → `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), press(), release(), spawnGold() }`. `getState()` includes `gravity`. Test flags are never saved to settings.

## 6. Customisation slots
`hero` (Gizmo), `flake` (the apple; replaces all four apple pictures, a coloured glow ring keeps values readable), `gummy` (crab), `bg_cellar`, `bg_lobby`, `bg_library`, `bg_rooftop` (full-scene photo replaces sky+far+water+reef for that floor; balcony and hatch stay). Custom characters get procedural motion (bob, squash on catch, wobble).

## 7. Audio (WebAudio, synthesized)
SFX: sink (soft descending blip while holding), bubble splash, grab "plink", reel ratchet click per good tap (higher on Perfect + chime), slip "wob", escape "bloop", toss "whoosh" + basket "thunk", catch sparkle arpeggio (golden longer), snip "snip-boing", button click, level-up: lift "ding-ding" + rising arpeggio, **gravity shift** "wooo-wobble" (a slide up for floaty, down for heavy), game over gentle tune. Music: soft ukulele-ish pluck + steel-drum-ish bell loop per floor (dock sunny, loft breezy and slow, terrace warm and bouncy, lookout dreamy), tempo follows gravity a little, crossfade on level change. Unlock on the first gesture.

## 8. Mobile (iPhone / iPad) — same platform layer as the other daily games (unchanged from the scaffold).
