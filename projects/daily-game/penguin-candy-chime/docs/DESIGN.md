# Bonbon's Candy Chime Tower — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace `window.BCC`. Storage prefix `bcc:`. Exe `BonbonsCandyChime.exe`, port 47701.
Scaffolded from `../panda-rooftop-stack` (same genre, proven stacking physics, mobile layer, exe wrapper). Everything below overrides it.
Fantasy in one sentence: **it must FEEL like dropping a soft, heavy candy block that plonks onto a wobbly tower and rings like a xylophone key — and the whole tower sings the season's song as it grows.**

## 1. Lessons from stack games (keep / change)
| Reference idea (Tower Bloxx, "Stack", crane drop games) | Keep | Change for us |
|---|---|---|
| A moving crane above the tower, one tap to release | ✔ | Bonbon's gondola slides along a candy-cane rail with smooth sine motion (eases at the ends like a pendulum) |
| The tower sways and leans | ✔ | real centre-of-mass rule + damped spring sway; perfect drops never add lean |
| "Stack" trims the overhang | ✘ | blocks land whole or tip off when their centre is past the edge |
| Instant game over | ✘ | 3 hearts (Easy 6); 10 notes = an Encore = +1 heart |
| Perfect combo | ✔ | perfect snaps to centre, chime pitch is the song's next note, hangs a jingle bell |
| Sound as reward | ✔✔ | every block that stays plays the NEXT note of the season melody (a xylophone tower) |
| Power-up | changed | the scaffold's magnet is REMOVED. The twist is the rare **golden note worth 5** |
| Endless, same look | ✘ | four seasons with a block goal each, endless loops |

## 2. Screen, camera & coordinates
Unchanged from the scaffold (`World.computeLayout` / `setLayout`): logical view `VW×VH`; px, seconds, y down; world coords with `screenY = worldY − camY`. `layout {width, height, portrait, unit, groundY, saucerScreenY, topLine, crateW0, crateH0, swingA, cx}`. Base plinth at `cx`, width `2.4·unit`, height `0.64·unit`. The **candy-cane rail** is drawn by the renderer as a horizontal tiled bar across the whole screen at screen y = `saucerScreenY − 0.70·unit` (the gondola's pulley wheel top sits on it; see 5.1).

## 3. Internal names (kept from the scaffold to avoid churn)
| Game word | Code name |
|---|---|
| Bonbon's gondola | `world.saucer`, assets `bonbon_*` |
| candy block | `crate`, assets `block_0..3` |
| musical note | `apple`, `world.apples`, `appleList`, event `apple`; assets `note_0/1`, `note_glow` |
| Encore (+1 heart every 10 notes) | `pie`, `pieApples`, event `pie`; asset `encore` |
| Trill the songbird (goal visitor) | `world.ghost`, events `ghost`/`goal`; assets `trill`, `trill_wave` |
| jingle bell (Perfect) | `crate.lantern`, asset `bell` |
| goal marker | `flag` (a lollipop pole with a big candy bell) |
| seasons | zones `spring`, `summer`, `autumn`, `winter` |
| golden note (twist) | `world.goldList`, asset `gold_note` (NEW, replaces the magnet) |

## 4. Art style guide (ALL art agents)
Original hand-written SVG only (web search for inspiration only; never copy or trace; no known characters, brands or mascots — Bonbon must not resemble Pingu, Club Penguin, Pororo, Happy Feet's Mumble, the Penguins of Madagascar or any brand penguin; the candy world must not resemble Candy Land (Hasbro), Candy Crush or Sugar Rush). Flat cartoon, rounded shapes, big friendly eyes, one-step cel shading + one highlight, outline ≈ 3 px (viewBox units) in a dark tone of the fill (never pure black — penguin "black" is navy `#2b3354`, outline `#1b2140`). Nothing scary. No `<text>`, fonts, scripts, `<image>`, external refs. `width`/`height` = viewBox. Transparent background unless stated.
**Colour separation:** blocks are saturated candy colours (5.1) with a cream highlight stripe; notes are deep berry-violet `#6b3fd1` with a white highlight (high contrast on the pastel skies); the golden note is gold `#ffc233` with an orange outline `#c77a00` and a bright halo; Bonbon's gondola is a red-and-white gumdrop with a lollipop hook. Backgrounds are **daytime pastel scenes, lighter and less saturated** than gameplay objects; the column above the base (x = cx ± 1.5·unit) stays calm in `far` (no bright props there). Winter is dusk but never dark: the darkest sky colour is ≈ `#5a5f9e`.

## 5. Assets (paths relative to `game/assets/default/`; the scaffold's old files are deleted)
### 5.1 Characters & items (character artist)
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `bonbon_idle.svg`, `bonbon_drop.svg`, `bonbon_happy.svg`, `bonbon_oops.svg` | 0 0 160 160 | `1.55·unit` square | Bonbon riding a little gondola from a rail pulley. Layout: a round pulley wheel (pink-white swirl, like a peppermint) whose top is at y ≈ 2 and centre ≈ (80, 14), r ≈ 12 (it rides the renderer's rail line at y ≈ 2–6); two short candy-stick rods y 24–58 down to a round red-and-white striped **gumdrop gondola cup** y ≈ 86–130, x ≈ 44–116; Bonbon (a round chubby penguin: navy back `#2b3354`, white face & tummy, orange beak `#ff9a3c`, pink cheeks, big shiny eyes, a tiny pink knitted bobble hat) shows head + flippers above the cup rim, head centred ≈ (80, 76). **Body centre (80, 78). Hook/emitter at (80, 140)**: a little curly lollipop-stick hook hangs from the cup bottom to y 140. Frames: idle (smile); drop (flippers out, "o" beak); happy (^^ eyes, open beak smile, flippers up); oops (eyes squeezed, wobbly beak, a sweat drop, hat tilted). Wheel + rods + cup geometry identical in all frames. |
| `rail.svg` | 0 0 120 16 | tiled horizontally, height `0.16·unit` | a candy-cane bar: white with diagonal red stripes, rounded top and bottom edges, 2 px darker outline at top and bottom only (seamless left/right). |
| `block_0.svg` … `block_3.svg` | 0 0 120 80 | `crateW × crateH` (fills the viewBox) | candy blocks seen from the front, flat top (they stack on it), rounded corners r ≤ 8, 3 px outline inset 1.5 px; full-block silhouette. Each also reads as a **xylophone key**: two small cream "rivet" dots near the left and right ends at mid-height. 0 strawberry wafer `#ff6fa5` (layered wafer stripes); 1 mint chocolate `#3fcf9a` (chocolate-bar squares grid); 2 lemon jelly `#ffd23f` (glossy, sugar dots); 3 blueberry marshmallow `#6fa8ff` (soft pillowy, two puff seams). No faces. |
| `bell.svg` | 0 0 48 64 | `0.34·unit × 0.45·unit` | a small golden jingle bell `#ffcf4a` hanging from a hook at (24, 0) with a little red ribbon bow, a slit and a ball at the bottom. |
| `note_0.svg`, `note_1.svg` | 0 0 64 64 | `0.42·unit` | floating musical note (an eighth note ♪ shape drawn as paths, NOT text), centre of the round note head ≈ (28, 44); the whole glyph is centred in the box. Berry-violet `#6b3fd1`, outline `#3b1f80`, white highlight on the head. Frame 1 = same with the flag curled a bit more (flutter). |
| `note_glow.svg` | 0 0 64 64 | `0.9·unit` | soft white-lilac halo (radial gradient, alpha ≤ 0.45) drawn under notes. |
| `gold_note.svg` | 0 0 64 64 | `0.55·unit` | NEW. A shiny golden beamed double note (♫, as paths) gold `#ffc233`, outline `#c77a00`, two bright highlights, 3 small sparkle ticks around it and its own soft gold halo baked in (radial, alpha ≤ 0.5). |
| `base.svg` | 0 0 240 64 | `2.4·unit × 0.64·unit` | a cake plinth: a round sponge-cake slab with pink frosting drips and sprinkles; its flat top is y = 4. |
| `flag.svg` | 0 0 64 128 | `0.6·unit × 1.2·unit` | goal marker: a striped lollipop stick from (12,124) up to (12,30) holding a big gold candy bell with a bow at the top. Base anchor (12, 124). |
| `trill.svg`, `trill_wave.svg` | 0 0 96 160 | `0.9·unit × 1.5·unit` | **Trill**: a tiny round songbird (sky-blue `#5bc0ff` with a peach tummy, a little crest, big eyes, rosy cheeks), flying, wings up, beak open singing, a little candy-cane perch-swing under it. Centre (48, 80); bottom ≈ y 152. `trill_wave` = same, wings down + one wing waving. |
| `heart.svg`, `heart_empty.svg` | 0 0 48 48 | 28 (HUD) | full = pink-red `#ff5c8a` + highlight; empty = outline only, lilac at 50 %. |
| `encore.svg` | 0 0 64 48 | HUD icon 28 | a little golden music box with an open lid and a note popping out. |
| `icon.svg` | 0 0 256 256 | app icon | Bonbon's face in her gumdrop gondola above 2 stacked candy blocks with a violet note, on a round pink-to-lilac badge with gumdrop hills. Readable at 32 px. Opaque full-bleed rounded-square background for home-screen icons. |

### 5.2 Seasons (environment artist) — `levels/<zone>/` with zone ∈ `spring`, `summer`, `autumn`, `winter`
| File | viewBox | Drawn | Notes |
|---|---|---|---|
| `sky.svg` | 0 0 960 540 | full screen height, tiles horizontally, drifts 3 px/s, fixed vertically | **opaque** daytime gradient with soft cotton-candy clouds and one sun/moon placed off-centre at x ≈ 120–300 or 660–860, y ≈ 60–220: spring = baby blue `#bfe6ff`→ pink `#ffe0ef` + a smiling soft sun; summer = bright sky `#8fd3ff`→ cream `#fff4c9` + a big lemon-slice sun; autumn = apricot `#ffc89a`→ rose `#ffdccf` + a low caramel sun; winter = dusk lilac `#5a5f9e`→ `#c7b8f0` + a pale peppermint moon and a few stars. Tileable. Keep x 380–580 at y 150–540 calm. |
| `far.svg` | 0 0 960 540 | full height, tiles, sinks by `−camY·0.15` | transparent above ≈ y 280; low-contrast distant hills/landmarks, lighter than the ground: spring = gumdrop hills with cotton-candy blossom trees and lollipop flowers; summer = a lemonade lake with ice-cream cone trees and striped wafer beach huts; autumn = chocolate hills, caramel-apple trees, a toffee windmill; winter = peppermint-striped mountains, gingerbread cottages with frosting roofs, sugar pines. Tileable. Opaque at y > 500. |
| `ground.svg` | 0 0 960 180 | width `960·unit/100`, repeated, centred (svg x 480 = `cx`), its line y = 40 at world `groundY` | the meadow we build on: surface line at **y = 40**, flat and clear for x 300–660; opaque below. Side props on the surface (never above y 0): spring = lollipop flowers, a gumdrop mushroom, a little picnic blanket; summer = a striped beach umbrella, a sugar sandcastle, a bucket; autumn = pumpkin candies, a leaf pile, a little wooden cart; winter = snow mounds, a candy-cane fence, a gingerbread sled. Report `groundBottom` hex per zone. |

### 5.3 Particles — `particles/` (viewBox 0 0 32 32, centred, transparent edges)
`star`, `sparkle`, `puff` (soft white), `heart`, `spark` (warm spark), `crumb` (sugar crumb), `petal` (pink cotton-candy petal), `bubble` (soda bubble with highlight), `leaf` (orange candy maple leaf), `snow` (soft snowflake), `goldspark` (golden 4-point sparkle), `notep` (tiny pink music note, as paths).

## 6. Code architecture (`game/js/`, classic scripts on `window.BCC`)
`rng.js`, `world.js`, `weather.js`, `bot.js` (mechanics engineer); `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `index.html`, css (integrator). `extras.js` is the shared mobile layer (do not edit).

### 6.1 `BCC.World` — the scaffold's World with these changes
Everything in the scaffold's World still holds (phases, `saucer`, `held`, `crates`, `tower`, `predictLanding`, `swayOffset[Lerp]`, `lanternPos`, `setLayout`, `gotoLevel`, `setTower`, camera, sway, COM topples, assist, apples (= notes), pies (= encores), ghost (= Trill) goal show, scoring, `lights()`), except:
- **Magnet removed entirely** (`magnetList`, `magnet`, `giveMagnet`, magnetic crates, `beam`, events `magnet*`, `applePull`, CONFIG.magnet). `apple` events no longer carry `magnet`.
- **Zones:** `CONFIG.zones = [{key:'spring', goal:10}, {key:'summer', goal:12}, {key:'autumn', goal:13}, {key:'winter', goal:15}]` keeping the scaffold's g/swing/drag ramp per index.
- **Notes:** `CONFIG.applePoints` 5. `CONFIG.pieEvery` **10** (an Encore every 10 notes → +1 heart).
- **Melody index:** every crate that stays (event `land` where it stays, incl. perfect) carries `note: k` = the 0-based count of crates placed in this level before it (`world.songIdx` increments per stay; reset on level start). Audio maps `k` onto the zone's melody. A miss does not advance it.
- **The golden note (twist):** `world.goldList[]` `{id, x, y, prevX, prevY, ax, ay, r, t, ph, rot, life, state:'float'|'caught'|'gone'}` — at most 1 alive.
  - Spawned (deterministic RNG) in the note band when none is alive, every `CONFIG.gold.every` placed crates (a random integer in [6, 8] on Normal; × `difficulty.goldEvery` (Easy 0.7, Hard 1.15), rounded, ≥ 3), never on the first 2 crates of a level. `onPath` share (0.65) is anchored over the drop path (top x ± 0.5 box), the rest anywhere on the swing. Its anchor (`ax, ay`) follows the tower up like notes do.
  - Motion: a lazy figure-8 (Lissajous) around the anchor: `x = ax + Ax·sin(ωt + ph)`, `y = ay + Ay·sin(2ωt + 2ph)` with `Ax = 0.45 unit`, `Ay = 0.18 unit`, `ω = 2π / 3.4 s` (scaled by `difficulty.goldSpeed`: Easy 0.7), plus a gentle rotation `rot = 0.18·cos(ωt + ph)` (it banks into the turns). `prevX/prevY` kept for interpolation.
  - A falling crate whose box overlaps its circle (`CONFIG.gold.r` 0.26 unit) catches it: score `CONFIG.gold.points` (25), `world.apples += 5` (counts as 5 notes, may trigger one or more `pie` events — at most one heart per catch is fine, but `pieApples` keeps the remainder), `stats.golds++`, event `{type:'gold', x, y, points, total}` emitted BEFORE any `pie` event.
  - Life: `CONFIG.gold.life` 2 new crates after spawn; then it floats up 1 unit while fading over 0.8 s (`state:'gone'` at the end) with event `{type:'goldGone', x, y}` at the start of the fade. No penalty.
  - Event `{type:'goldSpawn', x, y}` when it appears.
  - Debug helper `spawnGold()` forces one now (over the drop path).
- `getState()` adds `goldList` (x, y, state, life), `golds` (caught count) and `songIdx`; `stats.golds`.
- First level (spring) is easy for a 6-year-old; Easy: slow swing, wide blocks, big perfect zone, 6 hearts.

### 6.2 `BCC.Weather` — same API (`setLevel(zone,{instant})`, `resize`, `update(dt, camY)`, `burst`, `particles[]`, `ambient {tint}`), per zone:
- spring = `petal`s fluttering down (air drag + pendulum side-sway + rotation that follows the sway), a few sparkles;
- summer = `bubble`s fizzing up (slow rise, wobble, pop into a tiny sparkle at the top or after a lifetime), sparkles;
- autumn = `leaf`s falling with a pendulum swing (tumble, rotation tied to swing phase, varied tints passed as `tint`), occasional gust;
- winter = `snow` in 3 depth layers (size/speed/alpha by depth, gentle sideways sway), a few twinkling `star` sparkles high up.
- `burst(kind, x, y)` kinds used by the renderer: `land`, `perfect`, `miss`, `apple` (notep + sparkles), `pie`, `goal`, `gold` (goldspark shower that falls with gravity + spins), `goldGone` (a twinkle).
- Bounded counts (< 140); front-layer particles avoid `cx ± 1.6·unit`.

### 6.3 `BCC.Bot` — as before; the bot also aims at the golden note (higher priority than notes, lower than not missing).

### 6.4 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`; `window.BCC.debug` → `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), drop(), spawnGold() }`. Test flags are never saved.

## 7. Rendering (integrator)
Daytime: glow kept subtle (note halos, bells, golden note). The candy-cane rail tiles across the screen behind Bonbon. Golden note: drawn with its halo, a soft pulsing ring and a 3-sparkle trail along the figure-8; HUD flashes a gold star when one is on screen. HUD: score, hearts, note counter with the encore icon (`pieApples`/10), blocks `placed/goal`, a small season badge. On a stay, a small "♪" (notep particle) pops from the block in the block's colour.

## 8. Customisation slots
`hero` (custom picture drawn inside a procedural gumdrop gondola with bob), `crate` (block), `apple` (note: drawn round with a violet rim; bob + rotate), `bg_spring`, `bg_summer`, `bg_autumn`, `bg_winter` (a full-scene photo replaces sky+far; the ground strip stays).

## 9. Audio (WebAudio, synthesized)
SFX: drop "whee", landing = a **xylophone/marimba note** (the next note of the zone melody, `land.note`), perfect adds a bell "ting" an octave up + combo sparkle, edge creak, miss "boing-tumble", topple soft clatter, note "pling", golden note: harp glissando + choir "aah" pad, encore: short trumpet "ta-da", heart lost, goal: Trill sings the whole melody back quickly (bird whistle timbre), level-up, game over gentle tune, best score, click. Melodies (original, simple, 16 notes each, pentatonic-friendly): spring in C major bouncy, summer in F major sunny, autumn in A minor gentle waltz-ish, winter in D major sparkly. Music: per-season soft loops (spring music box, summer ukulele-ish pluck + shaker, autumn warm marimba, winter celesta + sleigh bells), crossfade on level change. iOS loudness via `shared/daily-mobile/apply.py` (already in the scaffold's audio.js — keep it).

## 10. Mobile (iPhone / iPad)
Same platform layer as the scaffold: viewport-fit, safe-area probe, both orientations, pointer events with capture, ghost-click guard, kid-proofing, visibilitychange pause, letterbox filled with scenery, home-screen icons from `tools/render_mobile_icons.js`.

## 11. Changes after QA (2026-12-28)
From `docs/reports/functional.md`, `visual.md` and `playtest.md`:
- **Golden note balance** (playtest): `difficulty.easy.goldEvery` 0.7 → 1.0 and `gold.onPath` 0.65 → 0.5 (about one per season on Easy, catch rate 59–84 % instead of 71–86 %). Off-path golden notes spawn ≥ 0.9 block beside the drop path (`gold.offMin`, mechanics engineer).
- **Easy for a 6-year-old** (playtest): `difficulty.easy.crate` 1.45 → 1.6 — the 6-year-old model's autumn clear rate went 58 → 90 %, winter 35 → 60 %.
- **Banner and first hint** (visual P1-1, P2-1): `_lowY()` puts them between the held block and the tower top when there is no room under the ground (desktop and phone landscape), so they never hide the first landing spot. Banner 68 px tall.
- **HUD over Bonbon** (visual P2-2): the panel fades to 0.25 when the gondola slides under it; the text stays ≥ 0.55 (`_txtA`).
- **Title** (visual P2-3, functional P3-3): in landscape taller than 430 px, "Bonbon's" sits small above "Candy Chime Tower" and the icon is no longer clipped.
- **NEW! badge** (visual P2-4) sits beside the Best label, not on the digits.
- **How to Play on short desktops** (functional P3-4): compact cards so the sticky OK bar does not cover the key hints.
- **Wrapper and loading** (functional P3-1, P3-2): `app.manifest` names this game; the summer/autumn/winter art streams in after the title (and bumps `Assets._ver` so a background built early is rebuilt).
- **Rail:** the candy-cane rail runs through the centre of the pulley wheel (not under its top, as §2 first said).
- **Not done (reported only):** a 4-year-old model can't clear spring (needs a design change such as an auto-drop-on-yellow assist); portrait is ~30 % easier than landscape (narrower swing in `computeLayout`); visual P3 polish items in `docs/reports/visual.md`.
