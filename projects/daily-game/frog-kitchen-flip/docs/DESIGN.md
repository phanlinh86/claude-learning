# Mochi's Snowy Kitchen — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace `window.MK`. Storage prefix `fkf:`. Exe `MochisSnowyKitchen.exe`, port 47698.
Forked from `../dragon-castle-flip/` (2026-12-05, same genre + same twist family, fully QA'd: flip physics, fairness, supply rule, combo meter, mood light, mobile layer, wrapper, tests). **Everything the player sees and hears is new**: hero, collectible, props, helper, four kitchens, particles, palette, sounds and music flavour. The combo meter becomes the **snow jar** with a melt timer; collectibles become **snowflakes** with their own motion (§5.1.3).
Fantasy in one sentence: **it must FEEL like a sticky-toed little tree frog swooshing between the countertop and the underside of the shelves of a warm winter kitchen — "tap… swoosh… plap!" — scooping up spinning snowflakes while her snow jar fills scoop by scoop.**

Internal names kept from the scaffold so the integration layer changes little: `leaves[]` = snowflakes, `vent` = countertop props, `sign` = under-shelf props, `drone` = Puffy the steam cloud (rescue helper), `roofs[]` = countertop spans, `rails[]` = shelf spans, gaps = the sink (floor) / gaps between shelves (ceiling), zones `dawn|noon|sunset|night` = Dawn·Breakfast, Noon·Baking Time, Sunset·Teatime, Night·Midnight Snack, `hero.lamp` = the headlamp on Mochi's bobble hat, "lantern" (code) = the snow jar.

## 1. Lessons from gravity-flip runners (keep / change)
| Reference idea (VVVVVV, Gravity Guy, G-Switch) | Keep | Change for us |
|---|---|---|
| One button flips gravity; you fall to the other surface | ✔ | real acceleration, a kick toward the new surface, eased turn-over, a soft "plap" landing squash (tree-frog sticky toes) |
| Flip only while standing on a surface | ✔ | + 0.12 s coyote time and a 0.18 s input buffer (kid-friendly) |
| Instant death on a spike/gap | ✘ | 3 hearts (Easy 5); bumps are soft boings; a fall into the sink is rescued by Puffy the steam cloud; blink of safety |
| Hazards on floor and ceiling | ✔ | fairness rule: at every x at least one surface is safe, and every hazard leaves time to react + fly |
| Combo multipliers | ✔ (twist) | the **snow jar** fills per snowflake and adds a scoop ×1…×6 every 4; a melt timer melts the top scoop one at a time (never a cliff) |
| Darkness at night | ✔ (mood) | visibility rule (§5.1.2): every hazard lit in time; never below 45 % light; noon is fully bright |

## 2. Screen, scroll & coordinates (unchanged from the scaffold)
- Logical view `VW×VH` from `Renderer.computeView`: landscape ≥16:9 → 540 tall, up to 1280 wide; other landscape → 960 wide, up to 960 tall; portrait → 560 wide (720 when aspect ≥ 0.6), up to 1600 tall.
- Units px (logical) and s; y grows downward; no vertical camera; `screenX = worldX − cam.x` (lerped with `world.alpha`).
- `MK.World.computeLayout(w, h)` → `{width, height, portrait, unit, midY, ceilY, floorY, corridorH, heroX}`: `unit = portrait ? min(w/7, h/8) : min(w/9.6, h/5.4)`; `midY = portrait ? 0.47·h : 0.53·h`; `ceilY = midY − 1.45·unit`; `floorY = midY + 1.45·unit`; `heroX = portrait ? 0.16·w : 0.26·w`. At 960×540: ceilY ≈ 141, floorY ≈ 431.
- Below floorY = the countertop and the cupboards below; above ceilY = the long wooden shelf and the upper cabinets.

## 3. Art style guide (ALL art agents)
Original hand-written SVG only (web search for inspiration only; never copy or trace; no known characters, brands, logos or mascots — Mochi must not look like any famous frog character (no Kermit, Keroppi, Pepe, Frogger, Hypnotoad, etc.); Puffy is a generic round cloud). Flat cartoon, rounded shapes, big friendly eyes, one-step cel shading + one highlight, outline ≈ 3 px (viewBox units) in a dark tone of the fill (never pure black). No `<text>`, fonts, scripts, `<image>`, external refs. `width`/`height` = viewBox. Transparent background unless stated. Cosy, warm, nothing scary; no knives, no fire hazards (stove flames), no sharp things.
**Colour separation:**
- Mochi (little tree frog, she): fresh **leaf green** body `#7ed957`, shade `#55b33a`, pale **cream-yellow** belly/throat `#f3f6c4`, outline `#2e5a22`; big round eyes sitting on top of the head (white with big dark pupils + shines), rosy cheeks, a wide gentle smile; round orange **sticky toe pads** `#ffb35c`; a red knitted **bobble hat** `#e9504b` (shade `#c23a37`, cream rib band `#fff2dc`, white pom-pom) with a tiny round **headlamp** on the front of the band. The headlamp = the lens (§4.1); the renderer adds its glow there.
- Snowflakes (collectible): a crisp six-armed **white** crystal `#ffffff` with a thin icy outline, each in its own tint (core gem + soft inner fill + halo colour): `leaf_0` ice-blue `#7fd6ff`, `leaf_1` lilac `#c9a8ff`, `leaf_2` mint `#7ff0c8`. Each kind has a **different arm shape** (0 = branched fern tips, 1 = plate with hex centre, 2 = star with round dots) so they differ without colour. Cute touch: a tiny happy face in the centre (two dot eyes, small smile). Must pop against every wall (the renderer adds an additive halo).
- Obstacles: kitchen things in warm ceramic/copper/wood colours with dark outlines, readable, never white, never green, never glowing.
- Backgrounds: the **corridor band** (between ceilY and floorY) is calm, mid-dark and less saturated than Mochi and the snowflakes; **no large white, pale-blue or leaf-green areas there** (tiles muted, grout subtle). Windows show the snowy outdoors (white snow is fine there, it is small and behind glass/frame, but keep window glass a touch tinted so the play band stays calm).

## 4. Assets (paths relative to `game/assets/default/`)
File names, viewBoxes, drawn sizes and anchors are **unchanged from the scaffold**; the meaning is new.
### 4.1 Characters & items (character artist)
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `ollie_run_0..3.svg` | 0 0 128 128 | `0.95·unit` square | **Mochi**, side view facing **right**: a round, chubby little tree frog running upright-ish on her hind legs (frog-hop gait: big round head+body blob ≈ 60 % of height, eyes bulging on top, short arms, long folded hind legs with round toe pads). **Feet line y = 120. Body centre (64, 74). Headlamp lens (100, 50)** — the headlamp sits on the front of her hat band at about (100, 50); draw the lens (warm white `#fff6c8`, r ≈ 4.5) in a little grey bezel. Run cycle: legs and arms only; head/body/hat geometry identical in all frames. |
| `ollie_air.svg` | same | same | mid-flip: legs stretched back, arms out, toes spread, excited "o" mouth, pom-pom flying. Same body geometry and lens. |
| `ollie_bump.svg` | same | same | soft bump: eyes squeezed (> <), wavy mouth, hat slightly askew, a tiny white steam puff. Same geometry. |
| `ollie_happy.svg` | same | same | ^^ eyes, open smile, arms up. Same geometry. |
| `leaf_0..2.svg` | 0 0 64 64 | `0.42·unit` | one **snowflake** each (see §3), centred (32, 32), fits a circle r 27, 6-fold symmetric arms (the face is in the centre; the renderer spins the sprite slowly, so the face must look fine at any angle — keep it small). |
| `vent_0.svg` | 0 0 160 124 | `0.80·unit × 0.62·unit` | countertop prop: a wobbly stack of three ceramic **mixing bowls** (big terracotta at the bottom, mustard, then dusty-blue on top) with a wooden spoon sticking out. Bottom = y 124. |
| `vent_1.svg` | 0 0 100 156 | `0.50·unit × 0.78·unit` | countertop prop: a tall **sleepy teapot** standing on two stacked cookbooks (plain spines, no letters): round plum-pink teapot with a lid knob, closed sleepy eyes and a tiny smile on its belly, spout to the right puffing one little curl of steam. Bottom = y 156. |
| `sign_0.svg` | 0 0 160 132 | `0.80·unit × 0.66·unit` | under-shelf prop: a short wooden **pot rack** bar hanging from two chains (chain tops y 0) with two shiny copper pots and a ladle hanging from hooks. Bottom = y 132. |
| `sign_1.svg` | 0 0 110 140 | `0.55·unit × 0.70·unit` | under-shelf prop: a **sleepy little mouse** napping inside a big hanging **teacup** (cup hangs from a hook at the top, y 0–10; the mouse's head, ears and a tiny nightcap peek over the rim, eyes closed, little smile; tail curls over the rim). Bottom = y 140. |
| `drone.svg` | 0 0 128 96 | `1.0·unit × 0.75·unit` | **Puffy the little steam cloud** (rescue helper): a round fluffy white-cream cloud (`#fbf7f0`, shade `#dcd3c8`, outline `#8a7d70`) with big friendly eyes, rosy cheeks, little arms; holds a short ribbon (red, like Mochi's hat) with a ring at **(64, 92)**. Body centre (64, 36). One pose. |
| `finish.svg` | 0 0 160 300 | `1.4·unit × corridorH` (stretched vertically) | the level's end: a tall **pantry door**, open, warm golden light inside (shelves with jars as simple shapes), with a big glowing **snowflake wreath** hanging above the door frame. Top part y 0–30 joins the shelf, bottom y 270–300 on the counter. Glowing point at (80, 60). |
| `battery.svg`, `battery_empty.svg` | 0 0 48 48 | 28 (HUD) | lives: a plump red heart `#ff5a6e` with highlight; empty = outline only, grey-lilac at 50 %. |
| `lantern.svg` | 0 0 64 80 | HUD ≈ 44×55 | **the snow jar** (HUD combo meter): a glass mason jar with a red-gingham-ish (plain stripes) cloth lid tied with string, a rim and a base, and a **fully transparent glass area** in the middle (rect x 14–50, y 22–66) — the renderer draws the snow fill inside it — plus thin glass highlight strokes. |
| `icon.svg` | 0 0 256 256 | app icon | Mochi upside-down hanging by her sticky toes from a wooden shelf at the top, a big ice-blue snowflake beside her, on a round deep-cranberry badge with a frosty window and falling snow dots. Readable at 32 px. Opaque badge. |

### 4.2 Times of day (environment artist) — `levels/<zone>/`
Draw order (back → front): `sky` → `far` → back weather particles (falling snow outside) → `mid` (the kitchen back wall, with transparent window holes) → counter/shelf/props → hero → front particles → darkness layer → HUD.
| File | viewBox | Drawn | Notes |
|---|---|---|---|
| `sky.svg` | 0 0 960 540 | full screen (scale VH/540), tiles, parallax 0.03 | **opaque** winter sky: dawn = soft pink-peach sunrise, low pale sun; noon = clear pale-blue winter sky with a few soft clouds; sunset = orange-pink-violet, low warm sun; night = deep navy with stars and a **big round friendly moon** (no face). Tileable. |
| `far.svg` | 0 0 960 540 | same, tiles, parallax 0.12 | snowy outdoors: dawn = snowy garden (snow-capped hedges, a bird house, a snowman shape with no face details beyond dots); noon = rolling snowy hills with pine trees; sunset = a little snowy village, roofs with snow, warm windows; night = snowy pines and cottages with lit windows. Transparent above ≈ y 200; opaque below y 500. Tileable. |
| `mid.svg` | 0 0 960 540 | same, tiles, **parallax 0.6** | the kitchen **back wall**, opaque except **2 big kitchen window openings** (fully transparent holes, wooden frame with a cross mullion that is NOT in the hole area except thin bars, a sill with a small potted herb or a mug), centred roughly at y 170–330. Dawn = dusty-rose tiles `#9c7f86`, gingham-ish curtain shapes, a wall clock (hands only, no numbers); noon = muted blue-grey tiles `#5f7088`, hanging utensils silhouettes on a rail (spoons, whisk), a spice shelf with jars; sunset = warm terracotta plaster `#7e5546`, a calendar shape (blank), framed fruit picture; night = deep navy `#2f3a5e`, a fridge side with magnets (plain shapes), fairy-light garland (small dim dots, not snowflake-coloured). Muted, calm, darker in the middle band. Tileable. Report the `wall` hex. |
| `building.svg` | 0 0 240 400 | `2.4·unit × 4.0·unit`, tiled across each counter span | the **countertop**: a butcher-block / tiled counter whose **top surface is the line y = 16**, then the counter edge and the **cupboard doors** below (knobs, panels) opaque from y 16 down; repeats every 240. Report the cupboard colour as `wall`. |
| `rail.svg` | 0 0 240 160 | `2.4·unit × 1.6·unit`, tiled across each shelf span; **y = 144 placed at ceilY** | the **long shelf**: a sturdy wooden shelf with a smooth underside **y = 144** (a little scalloped trim allowed above it), upper cabinets / jars / plates above it; opaque y 0–144. Tileable every 240. |
| `rail_end.svg` | 0 0 40 160 | `0.4·unit × 1.6·unit` | right end cap of a shelf span at a gap (shelf end with a carved wooden bracket); mirrored for the left end. |
Palette hints: counter dawn butcher-block `#c4925f` cupboards `#7f9e9a`; noon counter `#b88a5c` cupboards `#c98f6a`; sunset `#a8774f` / `#6d8b74`; night `#6f5a4c` / `#3f4f6e`.
**Gaps:** floor gap = the **sink** (the renderer draws a dark basin with the cupboard colour and a little tap); ceiling gap = a gap between shelves (dark).

### 4.3 Particles — `particles/` (viewBox 0 0 32 32, centred, transparent edges; names kept, meaning new)
`petal` = a small soft white snowflake (6 arms, slightly blurred edge), `drop` = a soft round white snow dot, `mote` = a warm flour-dust mote (soft cream glow), `sparkle` (4-point star, icy white-blue), `star` (5-point white-yellow), `puff` (soft round white puff), `bit_0`, `bit_1`, `bit_2` (tiny ice sparks in the three snowflake tints, for catch bursts), `wisp` (a soft white **steam** wisp, viewBox 0 0 64 32), `glow` (white radial dot, for halos), `ember` (a tiny icy-blue frost sparkle, for Mochi's combo burst).

## 5. Code architecture (`game/js/`, classic scripts on `window.SF`)
`rng.js` (given), `world.js`, `weather.js`, `bot.js` (mechanics engineer); `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `extras.js` (integrator).

### 5.1 `MK.World` (headless, deterministic for seed + inputs, fixed sub-steps 1/120 s)
Same API as the scaffold's world (`reset/setLayout/flip/update/drainEvents/solidAt/hazardAhead/flightTime/flightDist/gotoLevel/getState/setTrack/seeAheadUnits/beamUnits`, prev positions + `alpha` interpolation, units-based re-anchoring on resize). Changes:

#### 5.1.1 The snow jar (the twist)
- `CONFIG.combo = { every: 4, max: 6, window: {easy: 8, normal: 5, hard: 4.5} }` (multEvery/multMax replaced; Normal 6 → 5 after the playtest, §10).
- `world.combo` (snowflakes in the current streak), `world.mult = min(max, 1 + ⌊combo/every⌋)`, `world.meter` (0..1 fill toward the next tier, `= (combo % every)/every`, and `1` at max tier), `world.comboT` (s left on the lantern timer), `world.comboWindow` (s, per difficulty).
- Catch: `combo++`, `comboT = comboWindow`, points `10·mult` (mult after the increment) → event `{type:'catch', leaf, x, y, combo, mult, points, meter}`; when mult grows → `{type:'combo', combo, mult}` (renderer: lantern flash, Mochi frost ring + ember burst; audio: chime + music layer).
- Decay: while `phase === 'run'`, hero not in rescue, and `combo > 0`, `comboT -= dt`. When it reaches 0: if `mult > 1` → combo = `(mult − 2)·every` (one tier down, meter empty at that tier), `comboT = comboWindow`, event `{type:'comboDrop', mult, combo}`; if `mult === 1` → combo = 0, event `{type:'comboDrop', mult:1, combo:0}` (the lantern goes out quietly). The timer does not run during a rescue, the safeStart stretch, or the chapter-door breather (`world.comboPaused` true; renderer shows the timer ring frozen).
- Bump / fall: Normal/Hard → combo 0 (`comboBreak` if it was ≥ 2); Easy → combo halves (`comboKeep 0.5`); `comboT` refilled if combo > 0.
- Firefly density must keep a streak alive for a player who plays well: the playtester checks the median gap between catchable snowflakes per chapter is well below the window.
- `getState()` adds `meter, comboT, comboWindow, comboPaused` (and keeps `combo, mult, maxCombo`). `stats` adds `maxMult`.

#### 5.1.2 Mood darkness (kept from the scaffold, softer)
- `world.light` per zone `lightFrom → lightTo`: dawn 1.0→0.96, noon 1.0→1.0, sunset 0.80→0.70, night 0.62→0.52; `CONFIG.light.min = 0.45`; `lampsOn = light < 0.75` (under-shelf lights = `lamps[]`).
- Visibility rule unchanged: hazards lit `seeAheadUnits()` ahead (beam = Mochi's hat headlamp), beacons on every hazard while `lampsOn`, the amber "›" edge warning.

#### 5.1.3 Fireflies (replace the leaf pendulum; keep the `leaves[]` array and its fields)
`leaves[] {id, x, y, prevX, prevY, baseX, baseY, kind 0..2, r, phase, ph2, rot, prevRot, face, blink, state:'fly'|'caught'|'gone', t, sp}`.
- **Hover motion (a snowflake's lazy figure-eight):** `x = baseX + ax·sin(ω·t + phase)`, `y = baseY + ay·sin(2ω·t + 2·phase + ph2)` with `ax ≈ 0.14·unit`, `ay ≈ 0.08·unit`, ω ≈ 1.6–2.4 rad/s per snowflake, plus a slow drift wobble; `face = sign(dx/dt)` (the renderer mirrors the sprite), `rot` = a small bank angle ∝ dy/dt (≤ 0.35 rad). `blink` 0..1 = a soft glow pulse (period 1.2–2 s per snowflake, never fully dark: ≥ 0.35), used by the renderer for the halo.
- Catch circle `r = 0.22·unit` (×1.35 Easy). Caught: spiral into Mochi over 0.35 s (as before), then `gone`.
- Patterns (lines along a surface, arcs along a flip path, small clusters), placement rules and `_leafOk` unchanged; the whole hover box stays clear of obstacles. The test hook `setTrack({leaves:[{…, still:true}]})` keeps a snowflake fixed at its base.

#### 5.1.4 Unchanged
Hero, flip physics, coyote/buffer, rescue (Boo; `drone` fields), obstacles, fairness, generator, levels, door bonus `500 × (zone + 1) × (loop + 1)`, +1 heart per door, `gotoLevel`, events (`flip, land, catch, combo, comboBreak, comboDrop, bump, fall, rescue, heartLost, heartGain, finish, levelUp, gameOver, lampsOn`). The first chapter must be easy for a 6-year-old.

### 5.2 `MK.Weather` — same API (`setLevel/resize/update/burst/particles/ambient`). Back-layer particles are drawn **behind the back wall** (only seen through windows): Ch1 drifting pink `petal`s (tumbling, pendulum sway); Ch2 gentle `drop` rain (slanted, fast, thin; depth layers); Ch3 slow `wisp` mist drifting + a few `sparkle`s; Ch4 twinkling `star`s high up + a couple of slow `wisp`s. Front layer (sparse, small, alpha ≤ 0.45, never snowflake-coloured): Ch1/Ch2 warm `mote`s; Ch3 floating magic `sparkle`s (lilac-white); Ch4 a few tiny `sparkle`s. Bounded counts (< 140). `ambient.tint` per zone. `burst(sprite, x, y, n, opts)` keeps the scaffold's signature (render.js calls it with `bit_k`, `puff`, `sparkle`, `star`, `glow`, `ember`).

### 5.3 `MK.Bot` — same as the scaffold's bot; with skill ≥ 0.6 it also makes optional flips to grab snowflakes when safe, more eagerly when the lantern timer is low.

### 5.4 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard&savebest=1`; `window.MK.debug` → `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), flip() }`. Test flags are never saved; a run with `?bot`, `?speed`, `?level` or `?seed` never writes the best score unless `?savebest=1`.

## 6. Customisation slots
`hero` (custom picture drawn round inside a procedural dragon ring: two little horns, teal wings that flap, the nose glow; run bob and the same flip), `leaf` (= snowflake: custom picture drawn round with two fluttering wings and a glow halo; hover motion kept), `bg_dawn`, `bg_noon`, `bg_sunset`, `bg_night` (a full-scene photo replaces sky+far+mid for that chapter).

## 7. Rendering
- Darkness: as the scaffold (half-res canvas, `destination-out` light cuts) with Mochi's nose-flame glow as the beam (warmer, shorter cone, soft), candle sconces, beacons, the door, and **each snowflake cuts a light** (r ≈ 0.45 unit × blink) — so snowflakes glow in the dark chapters.
- Firefly: additive halo in its colour (alpha 0.35–0.6 × blink, r ≈ 0.4 unit) under the sprite, wings flutter (scaleY flicker), mirrored by `face`.
- Mochi's glow: a warm halo whose radius/alpha grows with `mult` (×1 none … ×6 strong), a small ember trail at ×4+, a ring + ember burst on `combo`.
- **HUD lantern (top-left, beside the hearts):** `lantern.svg` with a fill rising inside the glass (height = meter; colour = warm gold → brighter with mult, tiny snowflake dots swirling inside), a timer bar under it (`comboT / comboWindow`, turns amber < 35 %, gentle pulse < 2 s, pale blue while paused), and a big "×N" next to it (bounces on `combo`, shakes softly on `comboDrop`). Readable at 390 px wide.
- "+N" popups, chapter banner ("Chapter 2 · The Portrait Gallery"), and a **storybook page-turn** transition: on `levelUp` a page sweeps across (a curled paper edge moving right → left over ≈0.9 s) while the scenes crossfade. Overlays never cover Mochi.

## 8. Audio (WebAudio, synthesized)
SFX: flip "swoosh" (up / down), land soft "fwump", catch snowflake "pling" (bell, pitch rising with combo), lantern tier-up chime (+ a little dragon "rawr-hiccup"), lantern tier-down soft descending blip, bump soft "boing", fall "whee" + Boo's "oooo~" (friendly) and a pop, rescue, heart lost, heart gain, candles-on "fwip", chapter door: page-turn rustle + fanfare, game over gentle tune, best score, button click. Music per chapter (music-box / celesta, pizzicato strings, warm organ-ish pad, dreamy bells), **adds a layer per multiplier tier** (×2 shaker, ×3 bass, ×4 counter-melody, ×5+ sparkle arps).

## 9. Mobile — the same platform layer as the other daily games (copied with the scaffold), then `python3 shared/daily-mobile/apply.py dragon-castle-flip`.

## 10. Changes after QA (2026-12-05)
Reports: `docs/reports/functional.md`, `visual.md`, `playtest.md`.
- **Playtest (the twist was toothless: everyone sat at ≈ ×6):** applied `tests/sim/proposal.patch` to `world.js`:
  - **supply rule** — the generator guarantees a snowflake pattern at least every `gen.supply` (0.5) × lantern window of travel (from `gen.supplyFrom` 0.6 of a screen), so the lantern never dies from an empty track (0 % starved drops in 8,100 sim rounds);
  - **snowflakes that cost a choice** — with chance `difficulty.away` (Easy 0.5, Normal/Hard 0.8) the guaranteed pattern sits on the surface of the hazard just dodged (flip over and back to get it);
  - **lower background density** — `difficulty.leafK` (Easy 0.5, Normal/Hard 0.3) × line/arc chances, `gen.patternEvery` 5 → 7;
  - **Normal window 6 → 5 s**; snowflakes use their own RNG stream (`leafRng`), so snowflake tuning never changes a seed's hazards.
  - Result (Normal avg multiplier): careless adult 5.31 → 3.77, casual 5.45 → 4.70, bot 0.9 5.89 → 5.80; Easy stays generous (kids reach ×6 in 87–100 % of rounds); 6-year-old Easy Ch1 clear 99.5 → 99.0 % (noise).
- **Visual:** wall lamps are now candle sconces at mid-wall (no globe that reads as a snowflake) with an orange halo; Ch2 candelabras have one candle (not like the chandelier hazard); chapter name never overlaps the time label (time hidden, then the name shrinks ≥ 11·K); saturated amber lantern fill with outlined dots; "+N" popups step away from big callouts; the page turn is a real **wipe** (the new chapter is revealed behind the curled page edge, 1.1 s; the edge is faint where it crosses Mochi); Boo drawn 1.3× bigger; softer low-timer pulse.
- **Functional:** Game Over "Reached" line wraps on narrow phones; `attach()` resets page turn / lantern flash; custom snowflake halo cache key, "Whole picture" fit for custom hero and snowflake; lantern halo fades with the HUD panel.
#### 5.1.3 Snowflakes (replace the firefly hover; keep the `leaves[]` array and its fields)
`leaves[] {id, x, y, prevX, prevY, baseX, baseY, kind 0..2, r, phase, ph2, rot, prevRot, face, blink, state:'fly'|'caught'|'gone', t, sp}`.
- **Swirl motion (a snowflake riding the warm kitchen air):** a slow, lazy drift around its base: `x = baseX + ax·sin(ω·t + phase)`, `y = baseY + ay·sin(ω·t·0.5 + ph2) ` plus a small fluttering sway `+ 0.25·ax·sin(3.1·ω·t + phase)` — i.e. a gentle sinking-and-lifting loop with flutter, like a falling-leaf pendulum that never lands; `ax ≈ 0.12·unit`, `ay ≈ 0.10·unit`, ω ≈ 1.1–1.7 rad/s per flake. `rot` = a **slow continuous spin** (±0.5–1.2 rad/s per flake, direction per flake) that speeds up a little with horizontal speed; `face` stays +1 (snowflakes are symmetric). `blink` 0..1 = a soft twinkle (period 1.4–2.2 s, ≥ 0.45), used for the halo.
- Catch circle `r = 0.22·unit` (×1.35 Easy). Caught: spiral into Mochi's jar-ward over 0.35 s (as before), then `gone`.
- Patterns, placement rules, the supply rule and `_leafOk` unchanged; the whole drift box stays clear of obstacles. `setTrack({leaves:[{…, still:true}]})` keeps a flake fixed at its base.

#### 5.1.4 Unchanged
Hero, flip physics, coyote/buffer, rescue (Puffy; `drone` fields), obstacles, fairness, generator, levels, door bonus `500 × (zone + 1) × (loop + 1)`, +1 heart per door, `gotoLevel`, events. Light per zone: dawn 1.0→0.96, noon 1.0→1.0, sunset 0.80→0.70, night 0.62→0.52 (`lampsOn = light < 0.75` = under-shelf lights). The first level must be easy for a 6-year-old.

### 5.2 `MK.Weather` — same API (`setLevel/resize/update/burst/particles/ambient`). Back-layer particles are drawn **behind the back wall** (only seen through the windows) and are **falling snow** with depth layers (size/speed/alpha by depth, a gentle sideways sway, slight per-zone wind): dawn light snow (`petal` + `drop`, sparse), noon steady snow, sunset big lazy flakes (`petal`, fewer, slower), night gentle snow + twinkling `star`s high up. Front layer (sparse, small, alpha ≤ 0.4, never snowflake-tinted): dawn/noon warm flour `mote`s drifting; sunset rising steam `wisp`s (rise, expand, fade); night a few tiny `sparkle`s. Bounded counts (< 140). `ambient.tint` per zone. `burst(sprite, x, y, n, opts)` keeps the scaffold's signature.

### 5.3 `MK.Bot` — unchanged (optional flips for snowflakes when safe, more eagerly when the melt timer is low).

### 5.4 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard&savebest=1`; `window.MK.debug` → `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), flip() }`. Test flags are never saved; a run with `?bot`, `?speed`, `?level` or `?seed` never writes the best score unless `?savebest=1`.

## 6. Customisation slots
`hero` (custom picture drawn round inside a procedural frog ring: two bulgy eyes on top, a red bobble hat with headlamp, little toe pads that run; run bob and the same flip), `leaf` (= snowflake: custom picture drawn round with six short white crystal arms around it and a halo; swirl and spin kept), `bg_dawn`, `bg_noon`, `bg_sunset`, `bg_night`.

## 7. Rendering
- Darkness as the scaffold: Mochi's **headlamp** is the beam, under-shelf lights, beacons, the pantry door, and each snowflake cuts a small light (r ≈ 0.4 unit × blink).
- Snowflake: additive halo in its tint (alpha 0.3–0.55 × blink), sprite rotated by `rot`.
- Mochi's frost glow: an icy halo whose radius/alpha grows with `mult`, a few frost sparkles trailing at ×4+, a ring + `ember` burst on `combo`.
- **HUD snow jar (top-left, beside the hearts):** `lantern.svg` with snow rising inside the glass (height = meter; scoop-shaped lumpy top, colour white with an ice-blue shade that gets brighter with mult; tiny snowflake dots swirling), the melt-timer bar under it (`comboT / comboWindow`, amber < 35 %, gentle pulse < 2 s, pale blue while paused), and a big "×N". Readable at 390 px wide.
- "+N" popups, level banner ("Noon · Baking Time"), and a **recipe-card page turn** between levels (the scaffold's curled-page wipe, paper in cream with faint ruled lines). Overlays never cover Mochi.

## 8. Audio (WebAudio, synthesized)
SFX: flip "swoosh" (up / down), land soft "plap" (wet-ish, cute), catch snowflake icy "tink" (glass bell, pitch rising with combo), jar scoop-up chime + a tiny frog "ribbit", scoop melts: soft descending drip, bump soft "boing", fall "splish" into the sink + Puffy's "fwoo~" and a pop, rescue, heart lost, heart gain, lights-on "click-hum", level door: page rustle + fanfare, game over gentle tune, best score, button click. Music per time of day (celesta/music-box breakfast, bouncy pizzicato baking, warm Rhodes-ish teatime, dreamy bells midnight), adds a layer per multiplier tier.

## 9. Mobile — the same platform layer as the other daily games (copied with the scaffold), then `python3 shared/daily-mobile/apply.py frog-kitchen-flip`.
