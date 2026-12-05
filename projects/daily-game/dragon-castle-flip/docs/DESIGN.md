# Smidge's Castle Flip — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace `window.SF`. Storage prefix `dcf:`. Exe `SmidgesCastleFlip.exe`, port 47695.
Scaffolded from `../otter-arctic-flip/` (same genre, proven, QA'd code; that game was itself scaffolded from `../robot-rooftop-flip/`). The darkness/visibility system is kept as **mood** (darker later chapters, candles, warning lights, Smidge's nose-flame glow), but the **twist** is new: the **firefly lantern**, a combo meter with a decay timer that grows the score multiplier (§5.1.1).
Fantasy in one sentence: **it must FEEL like a bouncy baby dragon swooshing between the floor and the ceiling of a cosy candle-lit castle — "tap… swoosh… fwump!" — scooping up blinking fireflies while his lantern fills and he glows brighter and brighter.**

Internal names are kept from the scaffold so the integration layer changes little: `leaves[]` = fireflies, `vent` = floor props, `sign` = ceiling props, `drone` = Boo the ghost, `roofs[]` = floor spans, `rails[]` = ceiling spans, zones `dawn|noon|sunset|night` = chapters 1–4, `hero.lamp` = Smidge's nose flame.

## 1. Lessons from gravity-flip runners (keep / change)
| Reference idea (VVVVVV, Gravity Guy, G-Switch) | Keep | Change for us |
|---|---|---|
| One button flips gravity; you fall to the other surface | ✔ | real acceleration, a kick toward the new surface, eased turn-over, a soft landing squash |
| Flip only while standing on a surface | ✔ | + 0.12 s coyote time and a 0.18 s input buffer (kid-friendly) |
| Instant death on a spike/gap | ✘ | 3 hearts (Easy 5); bumps are soft boings; a trapdoor fall is rescued by Boo the ghost; 1.5 s blink of safety |
| Hazards on floor and ceiling | ✔ | **fairness rule**: at every x at least one surface is safe, and every hazard leaves time to react + fly |
| Combo multipliers (Jetpack Joyride-style streaks, Tetris Effect zone meters) | ✔ (twist) | a visible **lantern meter** that fills per firefly and steps the multiplier up ×1…×6, with a gentle decay timer that steps it down one tier at a time (never a cliff), so the player chases fireflies instead of just surviving |
| Darkness (Limbo, Badland night) | ✔ (mood) | the visibility rule (§5.1.2) guarantees every hazard is lit in time; never below 45 % light |

## 2. Screen, scroll & coordinates (unchanged from the scaffold)
- Logical view `VW×VH` from `Renderer.computeView`: landscape ≥16:9 → 540 tall, up to 1280 wide; other landscape → 960 wide, up to 960 tall; portrait → 560 wide (720 when aspect ≥ 0.6), up to 1600 tall.
- Units px (logical) and s; y grows downward; no vertical camera; `screenX = worldX − cam.x` (lerped with `world.alpha`).
- `SF.World.computeLayout(w, h)` → `{width, height, portrait, unit, midY, ceilY, floorY, corridorH, heroX}`: `unit = portrait ? min(w/7, h/8) : min(w/9.6, h/5.4)`; `midY = portrait ? 0.47·h : 0.53·h`; `ceilY = midY − 1.45·unit`; `floorY = midY + 1.45·unit`; `heroX = portrait ? 0.16·w : 0.26·w`. At 960×540: ceilY ≈ 141, floorY ≈ 431.
- Below floorY = the floor slab and the storey below (stone, a cellar arch); above ceilY = the ceiling beam and the vaulted ceiling.

## 3. Art style guide (ALL art agents)
Original hand-written SVG only (web search for inspiration only; never copy or trace; no known characters, brands, logos or mascots — Smidge must not look like any famous dragon character (no Toothless, Spyro, Elliott, etc.), Boo must be a generic round sheet ghost, not any known ghost). Flat cartoon, rounded shapes, big friendly eyes, one-step cel shading + one highlight, outline ≈ 3 px (viewBox units) in a dark tone of the fill (never pure black). No `<text>`, fonts, scripts, `<image>`, external refs. `width`/`height` = viewBox. Transparent background unless stated. **"Haunted" = cute**: nothing scary, no skulls, no sharp teeth, no blood, no spiders/webs, no angry faces.
**Colour separation:**
- Smidge: warm **coral-orange** body `#ff8a5c`, shade `#e0663d`, cream belly plates and muzzle `#ffe3b8`, outline `#7a2e1c`; small **teal wings** `#3cc6b8` (shade `#2a968b`) with a cream membrane; two tiny rounded cream horns; a short tail with a little rounded spade tip; big friendly dark eyes with shines; rosy cheek. His **nose flame**: the nostril sits at the lens point (§4.1) — the renderer adds the glow there.
- Fireflies (collectible): a tiny round friendly bug body (dark plum `#4a3550`, two little eyes), two translucent white wings, and a big **glowing abdomen bulb** in its glow colour: `leaf_0` lime `#d6ff4f`, `leaf_1` gold `#ffd23d`, `leaf_2` aqua `#6ff0ff`; the bulb has a white-hot core. Must pop against every background (the renderer adds an additive glow halo).
- Obstacles: pumpkin oranges, book reds/blues, iron greys, plum bat; readable, dark outlines, never glowing (the renderer adds warning lights in dark chapters).
- Backgrounds: the **corridor band** (between ceilY and floorY) is calm, darker and less saturated than Smidge and the fireflies; no large lime/gold/aqua or coral areas there. The back wall is a muted tone per chapter; window openings show the outside.

## 4. Assets (paths relative to `game/assets/default/`)
File names are kept from the scaffold; the *meaning* is new.
### 4.1 Characters & items (character artist)
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `ollie_run_0..3.svg` | 0 0 128 128 | `0.95·unit` square | **Smidge**, side view facing **right**: a round, chubby baby dragon running on two little hind legs (big round head ≈ 45 % of the height, short snout, round belly, tiny arms, small folded teal wings that flap a little with the run, short tail with a spade tip behind). **Feet line y = 120. Body centre (64, 74). Nose-flame point (lens) (100, 50)** — the tip of the snout/nostril; draw a tiny warm spark there (`#ffe27a`, r ≈ 4). Run cycle: legs, tail, wings only; head/body geometry identical in all frames. |
| `ollie_air.svg` | same | same | mid-flip: legs tucked, wings spread wide, excited "o" mouth. Same body geometry and lens position. |
| `ollie_bump.svg` | same | same | soft bump: eyes squeezed (> <), wavy mouth, a little puff of smoke from the nose (grey-lilac, cute). Same geometry. |
| `ollie_happy.svg` | same | same | ^^ eyes, open smile, wings up. Same geometry. |
| `leaf_0..2.svg` | 0 0 64 64 | `0.42·unit` | one **firefly** each (lime / gold / aqua bulb, see §3), facing right, body centre (32, 32), fits a circle r 26; bulb at the back-bottom (≈ (22, 40)). Cute: two dot eyes, tiny smile, two little antennae. The renderer bobs it, flips it with its direction, flutters it and adds the halo. |
| `vent_0.svg` | 0 0 160 124 | `0.80·unit × 0.62·unit` | floor prop: a pile of three round pumpkins (big one in front, two behind/on top); the front one may have a gentle carved smile (round eyes, no teeth). Bottom = y 124. |
| `vent_1.svg` | 0 0 100 156 | `0.50·unit × 0.78·unit` | floor prop: a tall wobbly stack of big storybooks (spines in red/blue/plum, no letters) with a fat candle in a holder on top (flame drawn, small). Bottom = y 156. |
| `sign_0.svg` | 0 0 160 132 | `0.80·unit × 0.66·unit` | ceiling prop: a round iron **candle chandelier** with three candles standing on it (small flames pointing up), hung from two short chains (chain tops at y 0). Bottom = y 132. |
| `sign_1.svg` | 0 0 110 140 | `0.55·unit × 0.70·unit` | ceiling prop: a **sleepy little bat** hanging upside-down from a short perch bar at the top (feet at y 0–10), wrapped in its plum wings, wearing a striped nightcap that hangs down, closed sleepy eyes, a tiny "z"-free smile. Bottom = y 140. |
| `drone.svg` | 0 0 128 96 | `1.0·unit × 0.75·unit` | **Boo the little ghost** (rescue helper): a round, soft white-lavender sheet ghost (`#f4f0ff`, shade `#cfc6f0`, outline `#6b5a9a`) with a wavy hem, big friendly eyes, rosy cheeks, little arms; holds a short ribbon (pink) with a ring at **(64, 92)**. Body centre (64, 36). One pose. |
| `finish.svg` | 0 0 160 300 | `1.4·unit × corridorH` (stretched vertically) | the chapter's end: a tall round-topped castle door, open, warm golden light inside, with a giant **open storybook** glowing above the arch (blank pages with squiggle lines, no letters) and a ribbon bookmark hanging down. Top part y 0–30 joins the ceiling, bottom y 270–300 on the floor. Glowing point at (80, 60). |
| `battery.svg`, `battery_empty.svg` | 0 0 48 48 | 28 (HUD) | lives: a plump red heart `#ff5a6e` with highlight; empty = outline only, lilac-grey at 50 %. |
| `lantern.svg` | 0 0 64 80 | HUD ≈ 44×55 | **the firefly lantern** (HUD combo meter): a brass lantern frame (handle ring on top, cap, base), with a **fully transparent glass area** in the middle (rect x 14–50, y 22–66) — the renderer draws the glow fill behind/inside it — and thin glass highlight strokes. |
| `icon.svg` | 0 0 256 256 | app icon | Smidge's head upside-down hanging from a ceiling beam at the top, a glowing gold firefly beside him, on a round deep-indigo badge with a little castle tower silhouette and a big moon. Readable at 32 px. Opaque badge. |

### 4.2 Chapters (environment artist) — `levels/<zone>/` with zone ∈ `dawn` (Ch1 Courtyard Hall), `noon` (Ch2 Portrait Gallery), `sunset` (Ch3 Spellbook Library), `night` (Ch4 Moonlit Tower)
Draw order (back → front): `sky` → `far` → back weather particles → `mid` (the back wall, with transparent window holes) → floor/ceiling/props → hero → front particles → darkness layer → HUD.
| File | viewBox | Drawn | Notes |
|---|---|---|---|
| `sky.svg` | 0 0 960 540 | full screen (scale VH/540), tiles, parallax 0.03 | **opaque** outside sky: dawn(Ch1) = golden-pink evening, low warm sun; noon(Ch2) = lavender-blue twilight, first stars, thin crescent; sunset(Ch3) = deep violet dusk with a rising moon low; night(Ch4) = deep indigo with stars and a **big round friendly moon** (no face). Tileable horizontally. |
| `far.svg` | 0 0 960 540 | same, tiles, parallax 0.12 | outside: Ch1 castle garden (topiary, hedges, a fountain); Ch2 rolling hills and a distant village with warm windows; Ch3 misty pine hills and a lake; Ch4 other castle towers with pointy roofs and lit windows. Transparent above ≈ y 200; opaque below y 500. Tileable. |
| `mid.svg` | 0 0 960 540 | same, tiles, **parallax 0.6** | the corridor's **back wall**, opaque except **2 big arched window openings** (fully transparent holes with a stone frame and a sill), centred roughly at y 170–330. Ch1 = pale lilac stone blocks, hanging banners (plain shapes, no letters/crests), a wainscot; Ch2 = muted teal wood panels with framed *landscape* paintings (no faces) and candelabras; Ch3 = deep green-teal wall with tall bookshelves between the windows, a ladder; Ch4 = deep indigo stone, round windows, a spiral of stone trim. Muted, calm, darker in the middle band. Tileable. Report the wall `wall` hex. |
| `building.svg` | 0 0 240 400 | `2.4·unit × 4.0·unit`, tiled across each floor span | the **floor**: a flagstone/rug strip whose **top surface is the line y = 16**, then the thick stone slab and the cellar below (arches, a faint warm glow) opaque from y 16 down; repeats every 240. Report the slab side colour as `wall`. |
| `rail.svg` | 0 0 240 160 | `2.4·unit × 1.6·unit`, tiled across each ceiling span; **y = 144 placed at ceilY** | the **ceiling beam**: a sturdy dark-wood beam with a smooth underside **y = 144**, stone vault above; opaque from y 0 to 144. Tileable every 240. |
| `rail_end.svg` | 0 0 40 160 | `0.4·unit × 1.6·unit` | right end cap of a ceiling span at an open trapdoor (beam end with an iron corner plate); mirrored for the left end. |
Palette hints: Ch1 wall `#b9a9c9`, floor warm flagstone `#b08a6a`; Ch2 wall `#4f6e72`, floor rug red `#8a3e4a` on dark wood; Ch3 wall `#2f4f4a`, floor walnut `#6a4530`; Ch4 wall `#323a63`, floor slate `#4a4f72`.
**Gaps (open trapdoors):** the renderer draws a dark opening with the slab side colour.

### 4.3 Particles — `particles/` (viewBox 0 0 32 32, centred, transparent edges)
`petal` (soft pink blossom petal), `drop` (a short light-blue rain streak), `mote` (warm dust mote, soft glow), `sparkle` (4-point star), `star` (5-point white-yellow), `puff` (soft round white puff), `bit_0`, `bit_1`, `bit_2` (tiny glow sparks in the three firefly colours, for catch bursts), `wisp` (a soft lavender mist/ghost wisp, viewBox 0 0 64 32), `glow` (white radial dot, for halos), `ember` (a tiny orange flame spark, for Smidge's puffs).

## 5. Code architecture (`game/js/`, classic scripts on `window.SF`)
`rng.js` (given), `world.js`, `weather.js`, `bot.js` (mechanics engineer); `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `extras.js` (integrator).

### 5.1 `SF.World` (headless, deterministic for seed + inputs, fixed sub-steps 1/120 s)
Same API as the scaffold's world (`reset/setLayout/flip/update/drainEvents/solidAt/hazardAhead/flightTime/flightDist/gotoLevel/getState/setTrack/seeAheadUnits/beamUnits`, prev positions + `alpha` interpolation, units-based re-anchoring on resize). Changes:

#### 5.1.1 The firefly lantern (the twist)
- `CONFIG.combo = { every: 4, max: 6, window: {easy: 8, normal: 5, hard: 4.5} }` (multEvery/multMax replaced; Normal 6 → 5 after the playtest, §10).
- `world.combo` (fireflies in the current streak), `world.mult = min(max, 1 + ⌊combo/every⌋)`, `world.meter` (0..1 fill toward the next tier, `= (combo % every)/every`, and `1` at max tier), `world.comboT` (s left on the lantern timer), `world.comboWindow` (s, per difficulty).
- Catch: `combo++`, `comboT = comboWindow`, points `10·mult` (mult after the increment) → event `{type:'catch', leaf, x, y, combo, mult, points, meter}`; when mult grows → `{type:'combo', combo, mult}` (renderer: lantern flash, Smidge glow ring + ember puff; audio: chime + music layer).
- Decay: while `phase === 'run'`, hero not in rescue, and `combo > 0`, `comboT -= dt`. When it reaches 0: if `mult > 1` → combo = `(mult − 2)·every` (one tier down, meter empty at that tier), `comboT = comboWindow`, event `{type:'comboDrop', mult, combo}`; if `mult === 1` → combo = 0, event `{type:'comboDrop', mult:1, combo:0}` (the lantern goes out quietly). The timer does not run during a rescue, the safeStart stretch, or the chapter-door breather (`world.comboPaused` true; renderer shows the timer ring frozen).
- Bump / fall: Normal/Hard → combo 0 (`comboBreak` if it was ≥ 2); Easy → combo halves (`comboKeep 0.5`); `comboT` refilled if combo > 0.
- Firefly density must keep a streak alive for a player who plays well: the playtester checks the median gap between catchable fireflies per chapter is well below the window.
- `getState()` adds `meter, comboT, comboWindow, comboPaused` (and keeps `combo, mult, maxCombo`). `stats` adds `maxMult`.

#### 5.1.2 Mood darkness (kept from the scaffold, softer)
- `world.light` per zone `lightFrom → lightTo`: dawn 1.0→0.95, noon 0.92→0.82, sunset 0.74→0.62, night 0.58→0.48; `CONFIG.light.min = 0.45`; `lampsOn = light < 0.75` (candle sconces = `lamps[]`).
- Visibility rule unchanged: hazards lit `seeAheadUnits()` ahead (beam = Smidge's nose-flame glow), beacons on every hazard while `lampsOn`, the amber "›" edge warning.

#### 5.1.3 Fireflies (replace the leaf pendulum; keep the `leaves[]` array and its fields)
`leaves[] {id, x, y, prevX, prevY, baseX, baseY, kind 0..2, r, phase, ph2, rot, prevRot, face, blink, state:'fly'|'caught'|'gone', t, sp}`.
- **Hover motion (a firefly's lazy figure-eight):** `x = baseX + ax·sin(ω·t + phase)`, `y = baseY + ay·sin(2ω·t + 2·phase + ph2)` with `ax ≈ 0.14·unit`, `ay ≈ 0.08·unit`, ω ≈ 1.6–2.4 rad/s per firefly, plus a slow drift wobble; `face = sign(dx/dt)` (the renderer mirrors the sprite), `rot` = a small bank angle ∝ dy/dt (≤ 0.35 rad). `blink` 0..1 = a soft glow pulse (period 1.2–2 s per firefly, never fully dark: ≥ 0.35), used by the renderer for the halo.
- Catch circle `r = 0.22·unit` (×1.35 Easy). Caught: spiral into Smidge over 0.35 s (as before), then `gone`.
- Patterns (lines along a surface, arcs along a flip path, small clusters), placement rules and `_leafOk` unchanged; the whole hover box stays clear of obstacles. The test hook `setTrack({leaves:[{…, still:true}]})` keeps a firefly fixed at its base.

#### 5.1.4 Unchanged
Hero, flip physics, coyote/buffer, rescue (Boo; `drone` fields), obstacles, fairness, generator, levels, door bonus `500 × (zone + 1) × (loop + 1)`, +1 heart per door, `gotoLevel`, events (`flip, land, catch, combo, comboBreak, comboDrop, bump, fall, rescue, heartLost, heartGain, finish, levelUp, gameOver, lampsOn`). The first chapter must be easy for a 6-year-old.

### 5.2 `SF.Weather` — same API (`setLevel/resize/update/burst/particles/ambient`). Back-layer particles are drawn **behind the back wall** (only seen through windows): Ch1 drifting pink `petal`s (tumbling, pendulum sway); Ch2 gentle `drop` rain (slanted, fast, thin; depth layers); Ch3 slow `wisp` mist drifting + a few `sparkle`s; Ch4 twinkling `star`s high up + a couple of slow `wisp`s. Front layer (sparse, small, alpha ≤ 0.45, never firefly-coloured): Ch1/Ch2 warm `mote`s; Ch3 floating magic `sparkle`s (lilac-white); Ch4 a few tiny `sparkle`s. Bounded counts (< 140). `ambient.tint` per zone. `burst(sprite, x, y, n, opts)` keeps the scaffold's signature (render.js calls it with `bit_k`, `puff`, `sparkle`, `star`, `glow`, `ember`).

### 5.3 `SF.Bot` — same as the scaffold's bot; with skill ≥ 0.6 it also makes optional flips to grab fireflies when safe, more eagerly when the lantern timer is low.

### 5.4 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard&savebest=1`; `window.SF.debug` → `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), flip() }`. Test flags are never saved; a run with `?bot`, `?speed`, `?level` or `?seed` never writes the best score unless `?savebest=1`.

## 6. Customisation slots
`hero` (custom picture drawn round inside a procedural dragon ring: two little horns, teal wings that flap, the nose glow; run bob and the same flip), `leaf` (= firefly: custom picture drawn round with two fluttering wings and a glow halo; hover motion kept), `bg_dawn`, `bg_noon`, `bg_sunset`, `bg_night` (a full-scene photo replaces sky+far+mid for that chapter).

## 7. Rendering
- Darkness: as the scaffold (half-res canvas, `destination-out` light cuts) with Smidge's nose-flame glow as the beam (warmer, shorter cone, soft), candle sconces, beacons, the door, and **each firefly cuts a light** (r ≈ 0.45 unit × blink) — so fireflies glow in the dark chapters.
- Firefly: additive halo in its colour (alpha 0.35–0.6 × blink, r ≈ 0.4 unit) under the sprite, wings flutter (scaleY flicker), mirrored by `face`.
- Smidge's glow: a warm halo whose radius/alpha grows with `mult` (×1 none … ×6 strong), a small ember trail at ×4+, a ring + ember burst on `combo`.
- **HUD lantern (top-left, beside the hearts):** `lantern.svg` with a fill rising inside the glass (height = meter; colour = warm gold → brighter with mult, tiny firefly dots swirling inside), a timer bar under it (`comboT / comboWindow`, turns amber < 35 %, gentle pulse < 2 s, pale blue while paused), and a big "×N" next to it (bounces on `combo`, shakes softly on `comboDrop`). Readable at 390 px wide.
- "+N" popups, chapter banner ("Chapter 2 · The Portrait Gallery"), and a **storybook page-turn** transition: on `levelUp` a page sweeps across (a curled paper edge moving right → left over ≈0.9 s) while the scenes crossfade. Overlays never cover Smidge.

## 8. Audio (WebAudio, synthesized)
SFX: flip "swoosh" (up / down), land soft "fwump", catch firefly "pling" (bell, pitch rising with combo), lantern tier-up chime (+ a little dragon "rawr-hiccup"), lantern tier-down soft descending blip, bump soft "boing", fall "whee" + Boo's "oooo~" (friendly) and a pop, rescue, heart lost, heart gain, candles-on "fwip", chapter door: page-turn rustle + fanfare, game over gentle tune, best score, button click. Music per chapter (music-box / celesta, pizzicato strings, warm organ-ish pad, dreamy bells), **adds a layer per multiplier tier** (×2 shaker, ×3 bass, ×4 counter-melody, ×5+ sparkle arps).

## 9. Mobile — the same platform layer as the other daily games (copied with the scaffold), then `python3 shared/daily-mobile/apply.py dragon-castle-flip`.

## 10. Changes after QA (2026-12-05)
Reports: `docs/reports/functional.md`, `visual.md`, `playtest.md`.
- **Playtest (the twist was toothless: everyone sat at ≈ ×6):** applied `tests/sim/proposal.patch` to `world.js`:
  - **supply rule** — the generator guarantees a firefly pattern at least every `gen.supply` (0.5) × lantern window of travel (from `gen.supplyFrom` 0.6 of a screen), so the lantern never dies from an empty track (0 % starved drops in 8,100 sim rounds);
  - **fireflies that cost a choice** — with chance `difficulty.away` (Easy 0.5, Normal/Hard 0.8) the guaranteed pattern sits on the surface of the hazard just dodged (flip over and back to get it);
  - **lower background density** — `difficulty.leafK` (Easy 0.5, Normal/Hard 0.3) × line/arc chances, `gen.patternEvery` 5 → 7;
  - **Normal window 6 → 5 s**; fireflies use their own RNG stream (`leafRng`), so firefly tuning never changes a seed's hazards.
  - Result (Normal avg multiplier): careless adult 5.31 → 3.77, casual 5.45 → 4.70, bot 0.9 5.89 → 5.80; Easy stays generous (kids reach ×6 in 87–100 % of rounds); 6-year-old Easy Ch1 clear 99.5 → 99.0 % (noise).
- **Visual:** wall lamps are now candle sconces at mid-wall (no globe that reads as a firefly) with an orange halo; Ch2 candelabras have one candle (not like the chandelier hazard); chapter name never overlaps the time label (time hidden, then the name shrinks ≥ 11·K); saturated amber lantern fill with outlined dots; "+N" popups step away from big callouts; the page turn is a real **wipe** (the new chapter is revealed behind the curled page edge, 1.1 s; the edge is faint where it crosses Smidge); Boo drawn 1.3× bigger; softer low-timer pulse.
- **Functional:** Game Over "Reached" line wraps on narrow phones; `attach()` resets page turn / lantern flash; custom firefly halo cache key, "Whole picture" fit for custom hero and firefly; lantern halo fades with the HUD panel.
- Skipped (P3): taller portrait play band (unit change would move every layout test), beacon pink ring, pumpkin outline for deuteranopia, toast position.
