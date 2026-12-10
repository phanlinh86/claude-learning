# Popo's Star Pods — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.SP`**, storage prefix `sp:`. Classic `<script>` files, no build step.
The code base is a **copy of `../panda-dino-stones/`** (Bao's Dino Stones) with `BS → SP`, `bs: → sp:`, `BaoArt → PopoArt`,
`StoneArt → PodArt`, `bao_art → popo_art`, `stone_art → pod_art`, `bao_* → popo_*` assets renamed by sed. Everything not changed
below works exactly as in Bao's game: the reference for unchanged parts is `../panda-dino-stones/docs/{DESIGN,MECHANICS,VOICE}.md`
(this folder's `docs/MECHANICS.md` / `docs/VOICE.md` are still Bao's text until their owners rewrite them). Words "Bao" / "stone"
still appear in code identifiers — fine; **user-visible / spoken text must never say Bao, stone, dino, dig or valley**.

**Keep every public API name** (`w.cards`, `phase`, `open`, `light`, `bloom`, `bounce`, `wiggle`, `glow`, `swing`, `hop`, `squash`,
events `flip/tap/match/mismatch/hint/idle/clack/land/bloom/cheer/scroll/swing/critter/…`, `w.building`, `layout.grid.building`,
`PodArt.drawLeaf/drawFace/drawTree/drawThing/drawButterfly/drawGarland/drawStar/geometry/vineY`, `PopoArt.*`, `w.bao`, critter ids
`ptero_baby / trike / dragonfly`, asset keys `characters/ptero*.svg`, `trike*.svg`, `dragonfly.svg`, `env/log.svg`) so main, render,
bot and the tests carry over. You may ADD fields, events and aliases (e.g. `PodArt.drawPod = drawLeaf`). If you must change a
signature, say so in your final report. Internal ids keep their old names; what they now ARE is in the table below.

## 1. What changes versus Bao
| Bao | Popo |
|---|---|
| round fossil stones resting on rock ledges | **round space pods floating in zero-g** above a **docking pad** each (a small glowing ring on the station rail). Pod aspect 1.0, pod body ≈ 0.92·w circle-ish with two tiny side thrusters and a little antenna. Pivot `(c.px, c.py)` stays the pod's **bottom point** `(c.x, c.y + c.h/2)` (the pad is ~0.10·h below it) |
| hop-flip: ballistic hop + somersault about the horizontal axis, `sy = cos(open·π)` | **float-twirl**: a turn launches `c.hop` as a **floaty lift** (smooth ease-out rise to apex ≈ 0.20·h, ease-in-out settle back, a tiny spring overshoot below 0 is NOT allowed: `hop ≥ 0`; airtime ≈ 0.46 s turn-over / 0.34 s turn-back). The turn is about the **vertical** axis: renderer uses `sx = cos(open·π)` (`sx ≥ 0` → closed hatch side, scaled horizontally; `sx < 0` → open porthole with the face, scaled by −sx). `land` fires when the pod settles (renderer: soft thruster-mist puff under the pod, NOT dust), small squash (≈ 0.10) |
| rocking about the bottom (ω 7) | `swing` = **zero-g tilt** about the pod centre-bottom: softer spring (ω ≈ 4.5, ζ ≈ 0.22, ≤ 0.10 rad), kicked by the twirl thrusters. NEW: **idle bob** `c.bob` px (± 3.5 px, period 2.6–3.4 s, phase from slot; world-computed, interpolated `_pbob`), added by the renderer to the pod's y (hit tests ignore it; it is ≤ the +10 px hit slack) |
| fern `bloom` unfurls by the stone | `bloom` 0..1.2 = a **little star sprouts** out of the docking pad at `(c.px + 0.40·c.w, c.py)` and twinkles |
| dragonfly particle on `bloom` | a **shooting sparkle** zips upward (renderer particle) |
| dig site (`drawTree`) | **space station** (`drawTree`): a soft lilac-steel truss frame around the board, one **rail per row** (a slim rounded beam whose top is at `row.y + 0.10·h`, with a glowing docking-pad ring under each pod), little antenna lights and a string of tiny signal flags on the top band, two slim pylons at the sides |
| Bao sits on a boulder | Popo sits on a **small cratered asteroid** (`env/log.svg`), a tiny flag planted in it |
| pterosaur carries the rope | a little round **rocket ship** (`characters/ptero.svg` / `ptero_flap.svg` = rocket with flame flicker) carries the **tether** in its tail hook (same anchor contract) |
| baby pterosaur / baby triceratops / dragonfly surprises | `ptero_baby` = a tiny **satellite** with solar-panel wings (flap = panels tilt, antenna blinks); `trike` = a **moon bunny** (white-lilac rabbit in a tiny bubble-free spacesuit collar) hopping along the planet ground; `dragonfly` = a little **comet** with a sparkly tail (drawn by sprite) |
| spring → summer → autumn → winter valley | **four planets**: the sky is always calm deep space (navy-indigo gradient with soft stars & a faint nebula), the GROUND layer is the planet surface curving gently in season colours, the far/mid layers are planet scenery |

## 2. Layout (logical px)
As Bao (`groundY = H − ins.bottom − 90`, Popo bottom-left keep-out, card aspect 1.0, min 120 px (≤4) / 104 (5+), cap 200,
gaps, pad, roofH). Hop room is now ≈ 0.20·h (less than Bao's 0.30·h) — the mechanics engineer may lower `gapY` slightly but must
keep the hit slack and keep-outs. Hit test: card rect + 10 px.

## 3. Art style guide (ALL artists)
- **Original only.** Web search for reference only; never copy a known character (no Dumbo, no Babar, no Elmer, no Peppa/George,
  no Little Einsteins rocket, no NASA/SpaceX logos or mission patches, no brand mascots).
- Flat cartoon with soft shading, 3–4 px outlines in deep plum-navy `#2E2A44` (never pure black), rounded shapes, big friendly eyes.
- **Palette** — answer colours (keep): red `#E84A4A`, blue `#3C8DE8`, yellow `#FFD23F`, green `#4CC26B`, orange `#FF9A2E`, purple
  `#9B6BE0`, pink `#FF8FC0`. The space background must be calmer / darker and less saturated than these.
- **Pods**: hull pearl white `#EEF0F7` / shade `#BAC1D8` / light `#FFFFFF`, a soft teal-mint trim ring `#7FD1C7` (not an answer
  colour), tiny grey thrusters `#9AA3BC`, antenna with a warm white bulb. Back (`open < 0.5`): a closed round **hatch** with 4 rivets
  and a crescent-moon emblem — identical on every pod of a station (no memory cue). Front: an open **porthole** = cream glass
  `#FFF6E4` disc (diameter ≈ 0.72·w) ringed by the trim ring with a glassy highlight arc; the face sits on the cream (high contrast for
  every answer colour). Match glow = starlight gold `#FFD86B` halo. Hint glow = soft white-cyan.
- **Popo**: a baby elephant, soft warm grey `#B7B4C4` with lighter belly `#D9D6E2`, big round ears with pink inner `#F5B7C3`, pink
  cheeks, a short curly trunk, big eyes; a little white astronaut suit `#F4F5FA` with a mint `#7FD1C7` collar & a yellow-free star
  badge (use mint/white), a tiny headband antenna with a glowing bulb (no helmet — the face must read). Pointing arm = suit sleeve with
  a grey hand; his trunk lifts up in `cheer` / `happy`.
- **Rocket**: round cream-white body, mint stripes, a porthole, small coral-peach fins `#F4A58A`, a flickering flame (flap frame).
- **Satellite** lilac-silver with mint panels; **moon bunny** white-lilac `#ECE6F6` with pink ears inner; **comet** a pale gold
  `#FFE9A8` head with a sparkly fading tail. Never scary, no aliens with teeth.
- **Planets** (ground layer; calmer than answers): spring `#C9E7B8` meadow-moon with pastel pink blossom trees `#F6C9D9`,
  summer `#F3DFA2` warm sand planet with tiny palm-like plants & a big friendly sun, autumn `#E8B47A` rust-orange planet with
  round orange trees, winter `#E6EEF6` snow planet with icy blue rocks `#B8CDE0`. Far layer: a ringed planet / a moon / soft
  craters on the horizon; mid layer: rounded alien-free plants, crystals, little craters, a tiny dome house. The sky gradient per
  season (weather owner): deep indigo `#24284F` → `#3B3F78` top→horizon, tinted slightly per season (spring rosier, summer
  bluer-brighter, autumn warmer, winter cooler), always with soft stars.

## 4. Owners (one agent per row; touch ONLY your files)
| owner | files |
|---|---|
| Character artist A (Popo + rocket + critters) | `game/js/popo_art.js`, `game/assets/default/characters/*` (Popo bodies sit/hop/hang, heads idle/blink/talk/happy/cheer/think/oops, `popo_title.svg`; `ptero.svg` / `ptero_flap.svg` = rocket (tether anchor documented), `ptero_baby.svg` / `ptero_baby_flap.svg` = satellite, `trike.svg` / `trike_hop.svg` = moon bunny, `dragonfly.svg` = comet), `game/assets/default/ui/*`, `game/assets/default/icon.svg`, `tools/art_popo.py`, `tools/popo_sheet.js`, `tests/unit/popo_art.test.js`, `docs/art/popo_*` |
| Character artist B (pods + station) | `game/js/pod_art.js` (pod both faces, porthole, hatch, thrusters, glow, star-sprout `bloom`, shooting sparkle `drawButterfly`, station `drawTree`, `geometry`, `vineY` → rail y), `tools/pod_sheet.js`, `tests/unit/pod_art.test.js`, `docs/art/pod_*` |
| Environment artist | `game/assets/default/env/*` (far/mid/ground × 4 seasons, `log.svg` = asteroid seat, sun, moon, clouds → soft nebula wisps), `game/assets/default/particles/*` (petal_a/b, leaf_a/b, snow, sparkle, star, puff = thruster mist, confetti_a/b, pollen = star dust, dragonfly_s = tiny comet), `game/assets/default/items/*` (keep `animal_*` / `home_*` as they are unless something reads badly on cream), `tools/art_env.js`, `tools/env_scenes.js`, `docs/art/env_*` |
| Mechanics engineer | `game/js/{rng,content,world,weather,bot}.js`, `docs/MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*` |
| Voice & input engineer | `game/js/{i18n,voice,input}.js`, `docs/VOICE.md`, `tests/unit/i18n_voice.test.js` |
| Lead (integrator) | `index.html`, `css/style.css`, `game/js/{storage,assets,audio,render,ui,main}.js`, `manifest.webmanifest`, `tests/e2e/*`, `tests/visual/*`, README / CLAUDE.md |

## 5. Text / voice keys that change (voice engineer)
Logo "Popo's" / "Star Pods", VI "Voi Popo" / "Tìm Đôi Tàu Sao". Helper name in the bubble: EN/VI "Popo". Cards are "pods" / VI
"tàu sao" (or "tàu"). The station = "space station" / "trạm vũ trụ"; places = planets. `peek[]` ("Look carefully!"), `hide[]`
("Now they spin back!"), `cheer[]` ("Every pod is shining!"), `swing[]` ("Whee! Off to the next planet!"),
`critter.ptero_baby` (satellite: "Beep-boop! A little satellite!"), `critter.trike` (moon bunny), `critter.dragonfly` (comet),
`weather.0..3` = Blossom / Sunny / Leafy / Snowy Planet lines (requirement). Every other key as Bao with stone → pod, dig → station,
Dino Valley → space.

## 6. Lead integration notes
render.js: pods (float-twirl `sx`, bob, tilt, thruster-mist puff on `land`), docking pads / station, tether + rocket during the
scroll, star sprouts, shooting-sparkle particles, critter sprites, space sky + stars. audio.js: thruster "whoosh-pff" + twirl
"wheep", soft "bip" settle, porthole sparkle chime, celesta match, satellite beep-boop, bunny boing, comet shimmer, rocket whoosh,
gentle spacey music per planet (pads + celesta), ambience (soft space hum, spring chirpy twinkles, winter wind chimes).

## 7. Tests
`node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/pod_art.test.js &&
node tests/unit/popo_art.test.js && node tests/e2e/smoke.js`; full `node tests/e2e/functional.js`. Each owner keeps their unit
tests green; nobody deletes a test to get green (adapt it to the new behaviour instead).
