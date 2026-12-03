# Bao's Dino Stones — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.BS`**, storage prefix `bs:`. Classic `<script>` files, no build step.
The code base is a **copy of `../monkey-jungle-leaves/`** (Lolo's Jungle Leaf Match) with `LL → BS`, `Lolo → Bao`,
`LoloArt → BaoArt`, `LeafArt → StoneArt`, `leaf_art → stone_art` renamed by sed. Everything not changed below works exactly as
in Lolo's game: the true reference for the unchanged parts is `../monkey-jungle-leaves/docs/{DESIGN,MECHANICS,VOICE}.md`
(this folder's `docs/MECHANICS.md` / `docs/VOICE.md` are still Lolo's text with names swapped until their owners rewrite them).

**Keep every public API name** (`w.cards`, `phase`, `open`, `light`, `bloom`, `bounce`, `wiggle`, `glow`, `swing`, events
`flip/tap/match/mismatch/hint/idle/clack/bloom/cheer/scroll/swing/critter/…`, `w.building`, `layout.grid.building`,
`StoneArt.drawLeaf/drawFace/drawTree/drawThing/drawButterfly/drawGarland/drawStar/geometry/vineY`, `BaoArt.*`) so main, render,
bot and the tests carry over. You may ADD fields, events and aliases (e.g. `StoneArt.drawStone = drawLeaf`). If you must
change a signature, say so in your final report.

## 1. What changes versus Lolo
| Lolo | Bao |
|---|---|
| leaves hanging on stems from row vines | **round fossil stones resting on rocky ledges** of a dig site. No stems, no vines. `c.stem = 0`. Pivot `(c.px, c.py)` = the stone's **bottom contact point** `(c.x, c.y + c.h/2)` |
| flip about the vertical axis + pendulum swing | **hop-flip**: a flip kicks `c.hop` (px, ≥ 0, UP) ballistically (apex ≈ 0.30·h for a turn-over, 0.16·h for a turn-back, airtime ≈ 0.42 s / 0.30 s); `open` runs 0→1 (or 1→0) during the airtime with a small overshoot to ≤ 1.12 after landing. The turn is about the **horizontal** axis: `sy = cos(open·π)`; `sy ≥ 0` → the plain stone top (scaled vertically by sy), `sy < 0` → the cracked-open **geode** inside with the face (scaled by −sy). On landing: event `land {i, x, y, hard}` (renderer puffs dust), `c.squash` (0..1 spring, ≈ 0.18 peak) and a rocking kick |
| `swing` = pendulum about the stem top, breeze sway | `swing` = **rocking** angle (rad) about the bottom contact point: damped spring (ω ≈ 7, ζ ≈ 0.18, |swing| ≤ 0.12), kicked by landings, the hint, the cheer wave. No breeze torque |
| orchid `bloom` on the stem | `bloom` 0..1.2 = a **fern frond unfurls** (spiral uncurls) at the stone's lower right, growing out of the ledge |
| butterfly flies off each matched leaf | a little **dragonfly** zips off each matched stone (renderer particle on the `bloom` event); winter → sparkles |
| giant tree with row vines (`drawTree`) | **dig site** (`drawTree` draws it): a sandy-ochre rock terrace, one **ledge per row** (a flat rock shelf whose top is the stones' bottoms), little dig flags and a rope fence on the top band, two rock pillars at the sides; `layout.grid.building.rows[i] = {y: ledge top, x0, x1}` |
| Lolo sits on a mossy log | Bao the panda sits on a **round boulder** (`env/log.svg` keeps its name, now a boulder) |
| scroll: Lolo grabs a liana from the canopy | scroll: a friendly **pterosaur** swoops in carrying a **rope** (the old liana: same pendulum planner, the anchor = the pterosaur's feet); it flaps while Bao swings, and after the release flies off up and away. `w.bao.vine` gains `fly` (s since release); the renderer draws the rope + `characters/ptero.svg` / `ptero_flap.svg` at the anchor |
| morning → noon → sunset → night | **spring → summer → autumn → winter** (`Weather.NAMES`), env files `far_/mid_/ground_{spring,summer,autumn,winter}.svg` |
| surprises toucan / frog / butterfly | **`ptero_baby`** (lands on the dig site's top rim, flaps off when tapped), **`trike`** (baby triceratops trots along the floor at `groundY + 52`, hops when tapped), **`dragonfly`** (flutters up past the stones, loops with sparkles when tapped). Critter types renamed |
| topic `food` (animal ↔ food) | topic **`homes`** (animal ↔ home), ported from `../giraffe-city-windows/` (`BS.HOMES`, items `animal_*`, `home_*`) |

## 2. Layout (logical px)
- `groundY = H − ins.bottom − 90` = top of the valley floor. Bao sits on his boulder bottom-left exactly where Lolo sat
  (`layout.bao`, `layout.baoRect`, keep-out 16 px).
- **Stone card** aspect w:h = **1.0** (a round-ish stone that fills ~0.96·w × 0.86·h; the geode face area is a centred circle of
  diameter ≈ 0.72·w). Min width 120 px (ages ≤ 4) / 104 px (5+), cap 200 px, gap x = max(18, 0.16·cw), **gap y = max(34,
  0.30·cw)** (the ledge band + hop room). Hit test: the card rect + 10 px.
- **Ledges**: under each row, top at the stones' bottom edge, thickness ≈ 0.16·cw, running 0.3·cw past the outer stones.
- **Dig site rect** (`layout.grid.building`): grid rect grown by `pad = max(26, 0.22·cw)` on the sides and top, down to `groundY + 4`;
  top band `roofH = 0.30·cw` (flags / rope fence, may run under the HUD/bubble: purely visual).
- Scroll as Lolo (camera x, parallax far 0.15, mid 0.4, site/floor 1.0).

## 3. Art style guide (ALL artists)
- **Original only.** Web search for reference only; never copy a known character (no Kung Fu Panda, no Land Before Time, no
  Barney, no Dino from the Flintstones, no brand mascots), logo or brand.
- Flat cartoon with soft shading, 3–4 px dark warm outlines (never pure black: `#3A2E2A`), rounded shapes, big friendly eyes.
- **Palette** — answer colours (keep, identical to Lolo): red `#E84A4A`, blue `#3C8DE8`, yellow `#FFD23F`, green `#4CC26B`,
  orange `#FF9A2E`, purple `#9B6BE0`, pink `#FF8FC0`. Background must stay calmer / less saturated than these.
- **Stones**: top side warm grey-sand `#B8A893` / shade `#8E7F6C` / light `#D9CCB8`, a few speckles and a curled ammonite
  fossil print (identical on every stone of a site — no memory cue); inside = pale cream geode `#FFF6E4` ringed by a band of
  lilac-quartz crystals `#C9B6E8`/`#9F8AD0` with white sparkles (the face sits on the cream centre, high contrast for every
  answer colour). Match glow = warm amber `#FFC857`. Hint glow = soft white-gold.
- **Bao**: a little panda cub (white `#FAF7F2`, black-brown `#2E2A2B` patches, pink cheeks `#F5AFB4`), a sand-coloured explorer
  hat `#D9B27A` with a teal band `#3FA7A3`, a tiny brush in the left paw. Not black on the right arm side so the pointing arm
  (black-brown fur, white-cream mitten paw) reads against the sand.
- **Dinos**: pastel and round: pterosaur teal `#5BB8B0` + peach wing membrane `#F4B98A`; baby triceratops soft orange
  `#F2A25C` with a cream frill; never a predator, never teeth.
- **Valley** (calm, yellower than answers): spring `#BFE3A8` meadows + magnolia pinks, summer `#9ED07A` + bright sky, autumn
  `#E3B867` ginkgo gold + rust, winter `#E8EEF2` snow + blue-grey rock; far layer: a gentle far volcano (a soft smoke curl,
  warm glow in winter), tree-ferns, cycads, layered mesas; mid layer: ferns, ginkgo trees, magnolia bushes, rocks.

## 4. Owners (one agent per row; touch ONLY your files)
| owner | files |
|---|---|
| Character artist A (Bao + dinos) | `game/js/bao_art.js`, `game/assets/default/characters/*` (Bao bodies sit/hop/hang, heads idle/blink/talk/happy/cheer/think/oops, `bao_title.svg`; `ptero.svg`, `ptero_flap.svg` (carrier, holds a rope in its feet: feet anchor documented), `ptero_baby.svg`, `ptero_baby_flap.svg`, `trike.svg`, `trike_hop.svg`, `dragonfly.svg`), `game/assets/default/ui/*`, `game/assets/default/icon.svg`, `tools/art_bao.py`, `tools/bao_sheet.js`, `tests/unit/bao_art.test.js`, `docs/art/bao_*` |
| Character artist B (stones) | `game/js/stone_art.js` (stone both faces, geode, dust-free drawing, glow, fern bloom, dragonfly `drawButterfly` → a dragonfly, dig site `drawTree`, `geometry`, `vineY` → ledge y), `tools/stone_sheet.js`, `tests/unit/stone_art.test.js`, `docs/art/stone_*` |
| Environment artist | `game/assets/default/env/*` (far/mid/ground × 4 seasons, `log.svg` = boulder, sun, moon (unused ok), clouds), `game/assets/default/particles/*` (petal_a/b magnolia, ginkgo leaf_a/b, snow, sparkle, star, puff (dust), confetti_a/b, pollen, firefly may stay), `game/assets/default/items/*` (copy `animal_*` + `home_*` from `../giraffe-city-windows/game/assets/default/items/`, delete `food_*`, keep style consistent), `tools/art_env.js`, `tools/env_scenes.js`, `docs/art/env_*` |
| Mechanics engineer | `game/js/{rng,content,world,weather,bot}.js`, `docs/MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*` |
| Voice & input engineer | `game/js/{i18n,voice,input}.js`, `docs/VOICE.md`, `tests/unit/i18n_voice.test.js` |
| Lead (integrator) | `index.html`, `css/style.css`, `game/js/{storage,assets,audio,render,ui,main}.js`, `manifest.webmanifest`, `tests/e2e/*`, `tests/visual/*`, README / CLAUDE.md |

## 5. Text / voice keys that change (voice engineer)
Logo "Bao's" / "Dino Stones", VI "Gấu Trúc Bảo" / "Tìm Đôi Đá Khủng Long". Helper name in the bubble: EN "Bao", VI "Bảo";
spoken as "Bao" / "Bảo". `p.homes` ("Who lives where? Find each animal's home!"), `sayMatch` for homes ("The bird lives in a
nest!" / "Chú chim sống trong tổ!"), `talk.homes` ("Where does the {animal} live?"), `peek[]` ("Look carefully!"), `hide[]`
("Now they turn back!"), `cheer[]` ("Every stone is sparkling!"), `swing[]` ("Wheee! To the next dig!"),
`critter.ptero_baby/trike/dragonfly`, `weather.0..3` = the four seasons; no `food` keys. Every other key as Lolo with "leaf" →
"stone", "tree" → "dig site", "jungle" → "Dino Valley".

## 6. Lead integration notes
render.js: stones on ledges (no vines / stems), hop + squash + rocking transform about the bottom contact point, dust puff on
`land`, rope + pterosaur during the scroll, season moods, dragonfly particles, new critter sprites. audio.js: stone "boing"
hop + soft "clack" landing, geode sparkle chime on reveal, xylophone match, pterosaur "squawk", trike squeak, music per season,
ambience (spring birds, summer cicadas very soft, autumn wind, winter quiet wind chimes).

## 7. Tests
`node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/stone_art.test.js &&
node tests/unit/bao_art.test.js && node tests/e2e/smoke.js`; full `node tests/e2e/functional.js`. Each owner keeps their unit
tests green; nobody deletes a test to get green (adapt it to the new behaviour instead).
