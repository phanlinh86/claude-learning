# Kiki's Candy Cards — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.KC`**, storage prefix `kc:`. Classic `<script>` files, no build step.
The code base is a **copy of `../elephant-space-pods/`** (Popo's Star Pods, itself forked from `../panda-dino-stones/`) with
`SP → KC`, `sp: → kc:`, `PopoArt → KikiArt`, `PodArt → CardArt`, `popo_* → kiki_*`, `pod_art → card_art` renamed by sed. Everything
not changed below works exactly as in Popo's game: the reference for unchanged parts is `../elephant-space-pods/docs/{DESIGN,MECHANICS,VOICE}.md`
(this folder's `docs/MECHANICS.md` / `docs/VOICE.md` are still Popo's text until their owners rewrite them). Old words stay in code
identifiers (stone, pod, ledge, bao, ptero, trike, dragonfly) — fine; **user-visible / spoken text must never say Popo, pod, planet,
space, rocket, station, Bao, stone, dino, dig or valley**.

**Keep every public API name** (`w.cards`, `phase`, `open`, `light`, `bloom`, `bounce`, `wiggle`, `glow`, `swing`, `hop`, `squash`,
events `flip/tap/match/mismatch/hint/idle/clack/land/bloom/cheer/scroll/swing/critter/…`, `w.building`, `layout.grid.building`,
`CardArt.drawLeaf/drawFace/drawTree/drawThing/drawButterfly/drawGarland/drawStar/geometry/vineY`, `KikiArt.*`, `w.bao`, critter ids
`ptero_baby / trike / dragonfly`, asset keys `characters/ptero*.svg`, `trike*.svg`, `dragonfly.svg`, `env/log.svg`) so main, render,
bot and the tests carry over. You may ADD fields, events and aliases (e.g. `CardArt.drawCard = drawLeaf`). If you must change a
signature, say so in your final report.

## 1. What changes versus Popo
| Popo | Kiki |
|---|---|
| round space pods floating in zero-g above docking pads | **square sugar-cookie cards (rounded corners r ≈ 0.14·w) standing on wafer shelves** in a candy-shop display window. Card aspect 1.0. Pivot `(c.px, c.py)` stays the card's **bottom centre** `(c.x, c.y + c.h/2)`; the shelf top is at `c.py` (cards stand ON the shelf, no gap) |
| float-twirl about the VERTICAL axis, idle bob, zero-g tilt | **flip where you touch** (§1.1), real gravity: hop + land with a sugary "tock" + squash + icing-sugar puff, then a **rock** about the bottom (spring ω ≈ 7, ζ ≈ 0.18, ≤ 0.12 rad). **No idle bob** (`bob` stays 0) |
| — | **the deal** (§1.2) at the start of every round: the cards fly from Kiki's deck in ballistic arcs, spinning, and land in their slots face-down |
| star sprout `bloom` on the docking pad | `bloom` 0..1.2 = **a little lollipop pops up** out of the shelf at `(c.px + 0.40·c.w, c.py)` (shelf-fixed), its swirl in the card's pair colour |
| shooting sparkle (`drawButterfly`) | **a wrapped sweet** (twisted wrapper, pair colour) zipping upward with a sparkle trail |
| space station (`drawTree`) | **candy-shop display window** (`drawTree`): gingerbread frame with white icing scallops, two candy-cane pillars at the sides, a mint-and-cream striped **awning** as the top band (`roofH`), one **wafer shelf per row** (a pale waffle-pattern beam with icing drips under the front edge; its TOP is at `row.y`), a small sign "candy shop" drawn as a picture only (lollipop + cupcake icons, **no text**) |
| Popo on an asteroid | Kiki stands/sits on a **big marshmallow** (`env/log.svg`) with a little sprinkle on top |
| rocket with tether | a bunch of 5 **cotton-candy balloons** (pastel cloud-like puffs, `characters/ptero.svg` / `ptero_flap.svg` = balloons swayed) carrying a ribbon string from its knot = the tether top anchor (same anchor contract as the rocket's tail hook) |
| satellite / moon bunny / comet | `ptero_baby` = a small **bluebird** (perches on the awning or a shelf; flap = wings up); `trike` / `trike_hop` = a **cotton-candy lamb** (fluffy pastel wool, trots along the street, normal gravity); `dragonfly` = a **lollipop butterfly** (swirly round wings, drawn by sprite) |
| four planets in deep space | **Candy Village through four seasons, daytime sky**: spring blossom candy-floss trees, summer ice-cream street, autumn caramel-apple orchard, winter peppermint snow |

### 1.1 Flip where you touch (mechanics + renderer)
`pointerDown(x, y)` on a card: `dx = x − c.x`, `dy = y − c.y` (card centre at rest). `|dx| ≥ 0.8·|dy|` → **axis `'x'`** (flip about the
vertical axis, sideways), else **axis `'y'`** (tip about the horizontal axis). `c.fdir = sign(dx)` (axis x) or `sign(dy)` (axis y), 0 → +1:
the touched side LIFTS and goes over toward the opposite side. Store `c.axis`, `c.fdir` on every flip (turn-over, turn-back keep the
axis of their turn-over but reverse `fdir`; peek / hide waves alternate `x` / `y` by slot; hints use `x`). The renderer draws
`k = cos(open'·π)`: axis x → `scale(k, 1)`; axis y → `scale(1, k)`, about the card centre; plus a **perspective lean**
`shear = 0.18·sin(open'·π)·fdir` (axis x → `transform(1, shear·0.5, 0, 1)` style y-skew; axis y → x-skew) so the lifting edge looks
nearer. `k ≥ 0` → back side, `k < 0` → front with the face (mirrored back by drawing with |k|). Flip motion: hop apex ≈ 0.16·h,
airtime ≈ 0.42 s (turn-over) / 0.32 s (turn-back), real gravity profile (parabola), `land` at touchdown (hard), squash peak ≈ 0.12, then
the rock. Hint lift: small 0.06·h hop, `open` springs to ≈ 0.3.

### 1.2 The deal (mechanics + renderer)
New phase **`deal`** between `scroll` and `peek` (also for the first round, after `intro`). Each card `c` gets `c.deal` (0 → 1 progress,
≥ 1 = at rest) and an in-flight offset `c.dealX, c.dealY` (px, added to the rest position) and `c.dealRot` (rad). Source point = Kiki's
deck = `w.bao` hand position (or the bottom-left keep-out top-right corner). Cards leave in slot order every 0.09 s, fly ≈ 0.45–0.55 s
on a ballistic arc (apex ≥ 60 px above the higher of source / slot, clamped under the HUD keep-out), spin 1–1.5 turns that ease to 0
exactly at landing, land with a soft slap (`land {kind:'deal', hard:true}` → puff + "tock") and a little rock. Face-down during the deal.
Events: `deal {i, id, x0, y0, x1, y1}` at each launch (audio "fwip"), then `land`. Taps are ignored during `deal`; `peek` starts
0.25 s after the last card lands. The whole deal ≤ 0.09·(n − 1) + 0.55 + 0.25 s (≈ 1.5 s for 6 cards). Resize mid-deal → every card
snaps to rest (`deal = 1`). Partners `_pdealX _pdealY _pdealRot`.

## 2. Layout (logical px)
As Popo (`groundY = H − ins.bottom − 90`, Kiki bottom-left keep-out, card aspect 1.0, min 120 px (≤ 4) / 104 (5+), cap 200, gaps, pad,
roofH). Hop room ≈ 0.16·h. Hit test: card rect + 10 px.

## 3. Art style guide (ALL artists)
- **Original only.** Web search for reference only; never copy a known character (no Pingu, no Pororo, no Happy Feet / Mumble, no
  Club Penguin, no Candy Land / Candy Crush characters, no Hansel & Gretel witch, no Gingerbread Man, no brand logos or wrappers).
- Flat cartoon with soft shading, 3–4 px outlines in warm cocoa `#4A2E3A` (never pure black), rounded shapes, big friendly eyes.
- **Palette** — answer colours (keep): red `#E84A4A`, blue `#3C8DE8`, yellow `#FFD23F`, green `#4CC26B`, orange `#FF9A2E`, purple
  `#9B6BE0`, pink `#FF8FC0`. The village background must be **calmer, paler and less saturated** than these (pastels with low chroma,
  creamy). Candy-village accents use **mint `#9ED9C8`, cream `#FFF3DC`, caramel `#D9A066`, cocoa `#7A4E3A`, rose-cream `#F7D6D0`,
  sky `#BFE3F2`** — never a full-saturation answer colour as a big area.
- **Cards**: back (`k ≥ 0`) = caramel-cookie rim `#D9A066` (shade `#B98048`, light `#EFC48E`) with tiny baked dimples, a white icing
  centre panel `#FFF8EE` with a scalloped edge, and a peppermint swirl emblem in mint `#9ED9C8` + rose-cream `#F2B8B0` — identical on
  every card (no memory cue). Front = the same caramel rim around a **cream sugar-paper panel** `#FFF6E4` (≈ 0.80·w inner square,
  rounded) with the face drawn on it (high contrast for every answer colour). Match glow = candy gold `#FFD86B` halo + rim sparkles.
  Hint glow = soft white-mint.
- **Kiki**: a little penguin, body/back soft navy-slate `#3E4C6E` (shade `#2F3A57`), white belly `#FBFAF7`, peach-coral beak and feet
  `#F5A97F` (NOT answer orange), rosy cheeks `#F7B5B5`, big shiny eyes, flipper wings; a **mint candy-maker apron** `#9ED9C8` with a
  cream bow and a tiny lollipop pocket badge in cream/caramel, a small cream chef's bandana knot on the head. Pointing arm = a flipper.
  In `cheer` / `happy` she flaps both flippers up.
- **Balloons**: 5 round cotton-candy puffs in pastel rose-cream / lilac-cream / mint-cream / butter-cream, soft cloud bumps, glossy
  highlight, ribbons gathered into one knot (anchor).
- **Bluebird** soft sky blue `#8CC4E8` (paler than answer blue) with a cream belly; **lamb** cream-pink candy-floss wool `#F8E1EA`,
  cocoa face; **lollipop butterfly** wings = pastel swirls (cream/mint/rose), cocoa body. Never scary.
- **Village** (env layers, calmer than answers): far = rolling pastel hills with candy-floss trees and a distant gingerbread-house
  skyline; mid = candy cottages (cream icing roofs, wafer walls, round lollipop lamps, a striped ice-cream stand), picket fence of
  candy canes (pale); ground = a cobbled street of pastel cookie stones. Seasons: spring blossom-pink trees `#F6CFDC`, fresh grass
  `#CFE8B8`; summer warm sunny `#F3E3A8` sand street, ice-cream stand parasols; autumn caramel trees `#E7B27A`, toffee leaves; winter
  snow caps `#F2F6FA`, pale peppermint stripes, icicles of sugar. Daytime sky (weather owner): spring `#BFE3F2 → #F7E3EA`, summer
  `#A8D8F0 → #EAF5F2`, autumn `#C9D9E6 → #F4E2C8`, winter `#CFDCE8 → #EEF2F6`. Soft clouds.

## 4. Owners (one agent per row; touch ONLY your files)
| owner | files |
|---|---|
| Character artist A (Kiki + balloons + critters) | `game/js/kiki_art.js`, `game/assets/default/characters/*` (Kiki bodies sit/hop/hang, heads idle/blink/talk/happy/cheer/think/oops, `kiki_title.svg`; `ptero.svg` / `ptero_flap.svg` = balloons (string anchor documented), `ptero_baby.svg` / `ptero_baby_flap.svg` = bluebird, `trike.svg` / `trike_hop.svg` = lamb, `dragonfly.svg` = lollipop butterfly), `game/assets/default/ui/*`, `game/assets/default/icon.svg`, `tools/art_kiki.py`, `tools/kiki_sheet.js`, `tests/unit/kiki_art.test.js`, `docs/art/kiki_*` |
| Character artist B (cards + shop window) | `game/js/card_art.js` (both faces with the §1.1 flip + perspective shear, icing, glow, lollipop `bloom`, wrapped-sweet `drawButterfly`, shop window `drawTree`, `geometry`, `vineY` → shelf top), `tools/card_sheet.js`, `tests/unit/card_art.test.js`, `docs/art/card_*` |
| Environment artist | `game/assets/default/env/*` (far/mid/ground × 4 seasons, `log.svg` = marshmallow seat, sun, moon, clouds), `game/assets/default/particles/*` (petal_a/b, leaf_a/b = toffee leaves, snow, sparkle, star, puff = icing-sugar puff, confetti_a/b = sprinkles, pollen = sugar sparkle, dragonfly_s = tiny butterfly), `game/assets/default/items/*` (keep `animal_*` / `home_*` unless something reads badly on cream), `tools/art_env.js`, `tools/env_scenes.js`, `docs/art/env_*` |
| Mechanics engineer | `game/js/{rng,content,world,weather,bot}.js`, `docs/MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*` |
| Voice & input engineer | `game/js/{i18n,voice,input}.js`, `docs/VOICE.md`, `tests/unit/i18n_voice.test.js` |
| Lead (integrator) | `index.html`, `css/style.css`, `game/js/{storage,assets,audio,render,ui,main}.js`, `manifest.webmanifest`, `tests/e2e/*`, `tests/visual/*`, README / CLAUDE.md |

## 5. Text / voice keys that change (voice engineer)
Logo "Kiki's" / "Candy Cards", VI "Cánh Cụt Kiki" / "Lật Thẻ Kẹo". Helper name in the bubble: "Kiki" (vi-VN TTS: check it reads
"Ki Ki" naturally; send "Ki-ki" or "Ki Ki" if needed). Cards are "cards" / VI "thẻ" (or "thẻ kẹo"). The board = "shop window" /
"cửa hàng kẹo"; places = Candy Village / "Làng Kẹo" in a season. `peek[]` ("Look carefully!"), `hide[]` ("Now they flip back!"),
`deal[]` NEW ("Here come the cards!" / "Kiki chia thẻ nè!" — said only on a chapter's first round), `cheer[]` ("Every card is
sparkling!"), `swing[]` ("Whee! Off to the next shop!"), `critter.ptero_baby` (bluebird: "Tweet-tweet! A little bluebird!"),
`critter.trike` (lamb: "Baa! A fluffy candy lamb!"), `critter.dragonfly` (butterfly), `weather.0..3` per the requirement. Every other
key as Popo with pod → card, station → shop, planet → shop / season. Colours faces stay the same shapes as Popo's (check content.js);
the requirement's "A red heart!" is only an example.

## 6. Lead integration notes
render.js: cards (§1.1 flip with axis + shear, deal flight with spin, rock, squash, icing-sugar puff on `land`), shelves / shop window,
balloons + string during the scroll, lollipop sprouts, wrapped-sweet particles, critter sprites, day sky + clouds. audio.js: card
"fwip" (deal), flip "flick", landing "tock", match chime (candy bell), mismatch soft "boop-boop", balloon squeak, bluebird song, lamb
"baa" (synth), butterfly shimmer, music per season (music-box / glockenspiel + pizzicato), ambience (spring birds, summer street hum,
autumn wind, winter bells).

## 7. Tests
`node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/card_art.test.js &&
node tests/unit/kiki_art.test.js && node tests/e2e/smoke.js`; full `node tests/e2e/functional.js`. Each owner keeps their unit
tests green; nobody deletes a test to get green (adapt it to the new behaviour instead).
