# Visual QA — Bon's Treasure Trails (report-only, 2026-12-15)

**How:** `node tests/visual/screens.js` → `docs/reports/visual/` (365 JPEGs + one geometry JSON per viewport and language; git-ignored),
plus DPR-2 close-ups in `docs/reports/visual/detail/`. Covered: 4 viewports (ip-p 393×852, ip-l 852×393, pad-p 820×1180, pad-l 1180×820)
× EN/VI, with emulated notch insets (`--sa-*` overrides: ip-p 47/0/34/0, ip-l 0/59/21/59, iPad 24/0/20/0). Topic sweep for ages
3–7 (ip-p, ip-l, pad-l × EN/VI), weather sweep (colours / shapes / count × sunny / breezy / rain / rainbow) and three frames
frozen halfway through each weather crossfade. No console errors.

**`tests/visual/screens.js` changes (the only file edited):** shots renamed to this game (`06-flag`, `07-comet`, `11-island`,
`13-coins`, `15-animal-jump`, `16-lanterns-full`, `17-seagull`, `18-crab`, `21-done-gallery`); new shots `05b-hover` (finger
lifted), `08a-loop-climb` / `08b-loop-top` / `08c-firework` (these replace the single puddle-splash shot), and `x1..x3-*-to-*`
(each weather crossfade frozen at u ≈ 0.5). The weather sweep now covers colours4, shapes5 and count5. The probe now measures
the star-coin the way `MapArt.drawGuide` draws it (`max(18 pic, 13 CSS px)`). The old fixed `20·B.s` check reported "start
drop small" on every iPhone frame even though the coin looks right.

## What looks good
- Bon (perched, title, cheer) is on-model and clearly reads as a dragon, distinct from the old duckling. The bandana is navy with
  dots, his body is mint, and no answer colour is used on him.
- The parchment map stays light in every weather. Rain darkens it only slightly, and the rain streaks are faint over it and
  never hide dashes or coins. Every colour route (yellow included) has a dark rim that reads in all 4 weathers
  (`detail/ipp-yellow-w2.png`).
- Weather crossfades are clean: no popping, no double tiles, no flashes (`*-x1-sunny-to-breezy`, `x2`, `x3`).
- Bon riding the finger: upright, facing his travel direction. He sits up-left or up-right of the spark, so the fingertip and
  the spark stay visible. The breath cone runs from his mouth down to the spark (`detail/ipp-ride-w0.png`, `ip-p-en-05`).
  He is upside down only at the top of the loop (`08b`).
- Rewards: the flag shoots up and waves with a white star (`06-flag`). Coins flip-pop along the numeral with a count badge
  (`13-coins`). The island fills with lagoon water and a palm (`detail/island-crop.png`). The animals jump (`15`). Lanterns
  light in the answer colour, and the gallery shows them all (`21`).
- The seagull and the crab/sand-hole art look good and in style (`17-seagull`, `18-crab`, `docs/art/extras.png`).
- VI text fits in every bubble, button, chip, Talk card and settings row on all 4 viewports (the probe found no clipped text).
- Nothing important sits under the HUD, and nothing is outside the safe area on any viewport.

---

## P1
**P1-1. Neutral routes (shapes, numbers, letters, animals, size, add/sub, odd/even) draw as light-blue "raindrop" dashes,
not map-brown pirate dashes.** This affects 3 of the 4 chapters at every age.
Shots: `ip-p-en-10-trace-shapes.jpg`, `ip-p-en-12-trace-count.jpg`, `ip-p-en-14-trace-animals.jpg`, all `*-a5..a7-*` and
`*-m*-shapes5/count5` on every viewport.
- Cause: `game/js/world.js:484` sets `hex: hexOf(q.color) || DT.WATER.base`. That gives `#4FB3E8`, a leftover of the
  rain-trails fork (`content.js:39 DT.WATER`). `MapArt.drawGuide` only falls back to `ROUTE` brown `#8A5A34` / `#5E3A1E`
  when `hex` is null.
- Why it matters: DESIGN §0.3 says neutral dashes are map brown. The light blue reads as the duckling's raindrops. Its contrast
  on the parchment is 1.9:1 (base) / 3.6:1 (rim) in sunny and 1.6 / 3.0 in rain. Brown gives 4.8 / 8.1 and 4.0 / 6.8.
- Fix: in `world.js:484` use `hex: hexOf(q.color)` (null for routes with no colour). Also check every `p.hex` reader:
  `render.js:294` already passes `p.hex` straight through, and `render.js:337` (`drawDrop`) already falls back to null.
  Optionally make `DT.WATER` in `content.js` the lagoon `#3FBFCB`, since it now only feeds the shape-island water.

**P1-2. On iPhone portrait, the flying Bon covers the glyph being traced (letters, numbers, shapes in 3–4 columns).**
The child can't see where the dashes go next.
Shots: `ip-p-en-a5-0-shapes`, `a5-1-count`, `a6-0-lower`, `a6-1-initial`, `a7-0-initial` (the W is fully hidden),
`a7-1-add`, `ip-p-en-10-trace-shapes`, `ip-p-en-12-trace-count`. It is milder on ip-l (`ip-l-en-a6-0-lower`).
- Values (ip-p): `fly.h` = 132 logical = 72 CSS px. The sprite box is `1.9·h` = 137 CSS px and the visible body is about
  100×95 CSS px. Glyph columns are 85–120 CSS px wide. Bon's centre sits only (−21, −54) CSS px from the fingertip, so he
  covers the next 40–60 % of a numeral that goes upward (the 5, 7, W, star).
- Fix (`world.js` CONFIG + `_flyTarget`):
  (a) Scale the flight size to the map, not the perch: `fly.h = clamp(0.55·bon.h, 96, 150)` →
      `min(that, 0.22·layout.bed.w·bed.s)`, with a floor of ≈ 60 logical px. On ip-p that gives ≈ 85 logical = 46 CSS px.
  (b) Put him on the side away from the unseen part of the stroke, not just up and behind the travel direction. Sample the
      next 15 % of the path (`DT.Trace` look-ahead) and offset R away from it.
  (c) Optional: draw him at ~0.7 alpha while his box overlaps not-yet-traced dashes of the right path (`render.js _bonFly`).

## P2
**P2-1. In landscape the far and mid background tiles repeat, so Dragon Rock arch ×2, Bon's cave ×2, rope bridge ×2 and
pirate ship ×2 all show.** It is most visible on the title screen, where the map covers nothing.
Shots: `ip-l-en-01-title.jpg`, `ip-l-vi-01-title.jpg` (two caves at x ≈ 30 and ≈ 570, two arches), `pad-l-en-01-title.jpg`,
`pad-l-en-05-trace-colors.jpg` (a second cave at the right edge, x ≈ 1130, and a second ship), `docs/art/env_1556x720_sunny.png`.
- Values: on ip-l the logical width ≈ 1556. `render.js envLayout` gives far `w = 1200·0.84 = 1008` and mid
  `w = 1200·0.82 = 984`, so `tileXs` draws 2 tiles of each.
- Fix (`render.js envLayout`, landscape branch): make `kf`/`km` at least `W/1200` so one tile covers the width
  (`kf = Math.max(0.84, W / 1200)`, same for `km`, keeping the y anchors). Or keep the scale and draw the 2nd tile mirrored
  with the cave/arch groups hidden. That needs `tools/art_env.js` to export a "filler" variant
  (`mid_<mood>_fill.svg` without the cave).

**P2-2. The loop-the-loop is smaller than Bon himself, so it reads as a spin on the spot. In portrait the firework bursts on
top of the parchment, where its gold sparks barely show.**
Shots: `ip-p-en-08a-loop-climb`, `08b-loop-top`, `08c-firework`, `pad-p-en-08b/08c`, `pad-l-en-08b/08c`.
- Values: `world.js:81` sets `bonLoopR: 70` (logical; 38 CSS px on ip-p) against a sprite box of 251 logical. `bonLoopUp: 160`.
  The firework point `fy = cy − r − 0.8·H` lands at about (85, 540) CSS on ip-p and (100, 380) on pad-p, which is inside the
  bottom-left of the map. Gold `#F7B733` on parchment is 1.45:1.
- Fix: `_loopGeo` should scale with the flight size: `r = max(cfg.bonLoopR, 0.9·F.h)` and `cy = P.y − max(cfg.bonLoopUp, r + 1.2·F.h)`.
  Choose the firework point outside the map box: if `(fx, fy)` falls inside `layout.bed` (with its frame), move it to the
  nearest free sky or sea point. In portrait that is above the map and below the bubble (ip-p has 110 CSS px of empty sky
  there, y 194–303), or to the side away from the map in landscape. Also give the firework colours a white or cream ring
  (`weather.addFirework` colours plus `#FFFFFF`) so it reads on light backgrounds.

**P2-3. The flying Bon slides under the DOM speech bubble (his head is cut off by it) when the right route is the top one.**
Shots: `pad-l-en-05-trace-colors.jpg` (horns and bandana top under the bubble, y ≈ 120–180), `ip-l-vi-a4-0-colors.jpg`
(his head under the right end of the bubble), `pad-l-en-15-animal-jump.jpg`.
- Cause: `world.js _flyBounds()` sets `y0 = ins.top + 0.5·H` and ignores `layout.bubble` / `layout.hud`. The canvas can't draw
  over the DOM bubble.
- Fix: in `_flyBounds` (and `_loopGeo`), when Bon's x range overlaps the bubble or HUD box, use
  `y0 = max(ins.top, box.y + box.h) + 0.5·H`. Or let `_flyTarget` flip R to the side or below when the target is under the
  bubble.

**P2-4. The EN title logo overflows its box on iPhone portrait and is off-centre.** "Treasure Trails" spans x = 39–385
(345 px) in a 314 px `.logo` (80vw), so it is shifted 16 px right and only 8 px from the screen edge.
Shots: `ip-p-en-01-title.jpg`, `pad-p-en-01-title.jpg` (692 vs 656 px). The probe flags both as "text clipped".
- Cause: `style.css:61` `font-size: clamp(44px, 11 * var(--u), 108px)` has a 44 px floor that is too wide for 393 px.
- Fix: `font-size: clamp(30px, min(11 * var(--u), 10vw), 108px)`. That is 39 px at 393 (≈ 306 px wide) and 82 px at 820.
  Or raise `.logo max-width` to 92vw.

**P2-5. On iPhone portrait, the lantern gallery on the done screen sits on Bon.** The bottom-left lantern of row 4 covers his
bandana and face. Shot: `ip-p-en-21-done-gallery.jpg` (lantern at ≈ (35, 700), Bon at x 5–100, y 690–790).
- Fix: in the done-screen gallery layout (`render.js`, the `ui.gallery` drawing), start the gallery columns at
  `x ≥ bon.x + bon.w + 8` in portrait, or stop the rows above `bon.y − 8`.

**P2-6. On iPad landscape the "lantern rope" is a tall 2×4 rack, and the bubble's tail lands on its top lantern.**
Shot: `pad-l-en-05-trace-colors.jpg` (rack x 70–223, y 195–487; bubble bottom 183 + tail ≈ 14 px → touches y 197).
Milder on `ip-l-en-04-ask-colors.jpg` (bubble bottom 82 + tail, rope posts start ≈ 92).
- Fix: `world.js` layout (landscape border placement). Push the border at least 16 CSS px below the bubble
  (`border.y ≥ bubble.y + bubble.h + tail + 16`), or move the bubble tail to the bubble's right half in landscape
  (`style.css #bubble::after left`). Optional: on iPad landscape use 4 cols × 2 rows (a rope look, as in portrait) instead of
  2 cols × 4 rows.

## P3
**P3-1. The shape island's palm crown collides with the shape's top outline and the sparkle ribbon** (triangle, star), so it
reads as a stick. Shots: `detail/island-crop.png`, `ip-p-en-11-island.jpg`.
- Fix: in `map_art.js drawPond`, put the palm at the fill area's centroid, about 8 % lower, and limit it to `0.45 ×` the
  interior height.

**P3-2. A translucent white "column plate" (rounded rect) sits behind every glyph/shape column.** It is the panel look of the
rain-trails fork and reads as a card on the parchment. Shots: `*-a5-*`, `*-10-trace-shapes`.
- Fix: in `render.js` (column plates), draw them as a faint parchment stain (`MAP.stain #E6D3A8` at α 0.35, no white) or
  drop them.

**P3-3. The seagull flies across the map, over the answer routes, on iPad landscape** (`pad-l-en-17-seagull.jpg`: the gull is
on the orange route). It is fine on ip-p, where it flies between the bubble and the map.
- Fix: `layout.flyY` (world.js layout): choose a y in the sky band above the bed's top on landscape, and clamp it to at least
  `bubble bottom + 30`.

**P3-4. On iPhone landscape, a 3-line VI bubble overlaps the map frame by 4 px** (`ip-l-vi-a4-0-colors`, `a3-3`, `a4-1`,
`a5-3`, `20-pause`: bubble ends at y 89.5, map frame starts at 85.2; no heads covered). The bubble is capped at 305 px wide
while there are about 160 px free before the HUD.
- Fix (`style.css`, landscape phones): `#bubble { max-width: min(46vw, calc(100vw - var(--sa-r) - var(--sa-l) - 330px)) }`,
  so VI fits in 2 lines.

**P3-5. On iPhone portrait the map could be bigger.** There are 110 CSS px of empty sky between the bubble (bottom 194) and
the map (top 303) (`ip-p-en-04-ask-colors`).
- Fix: in the world.js portrait layout, put the map 16 px under the bubble and let `bed.s` grow (about +12 % size).

**P3-6. The `initial` picture (the whale) sits on top of the middle glyph column on iPhone landscape**
(`ip-l-en-a7-0-initial.jpg`: the whale covers the top of the W).
- Fix: the picture slot in `content.js` / the layout should reserve a strip above the column plates. Or put the picture on the
  map's left margin in landscape.

**P3-7. The Talk-time panel and choices are small on iPad landscape** (`pad-l-*-19-talk.jpg`: cards ≈ 100 px, labels ≈ 15 px,
on a 1180 px screen).
- Fix (`style.css`, `@media (min-width: 1000px) and (orientation: landscape)`): `.talk-choices button { min-width: 150px;
  min-height: 150px }` and a 1.25× font.

**P3-8. On iPad portrait the map covers Bon's cave, his "home",** so his take-off and landing look like they come from
behind the map (`pad-p-en-05`, `08b`). This is cosmetic.
- Fix: optional. Move `caveX` in `render.js envLayout` for portrait so the cave sits right behind the perch, below the
  map's bottom edge.

**P3-9. Leftover fork wording (not visible to players):** the `CLAUDE.md` of this game still describes "Bon's Rain Trails …
duckling … garden". `render.js:466` has the comment "Bon with her umbrella … raindrop path … big flower", and `style.css`
has the comments "bakery", "Our cookies" and "pale window glass". The asset folder still has `particles/firefly.svg`,
`drop.svg` (kept for the rain), `soil.svg` and `petal.svg`, which are referenced by `weather.js`; fireflies should never
appear (§0.5). No duckling or garden art was seen in any of the 365 frames.
- Fix: update `CLAUDE.md` and the comments. Remove `firefly` from `Weather.SPRITES` if no emitter uses it.

## Not an issue (checked)
- The lantern rope never overlaps the map in any viewport. It touches the bubble tail only as described in P2-6.
- The crab and sand hole sit inside the safe area beside the map (`ip-p-en-18-crab` x ≈ 330–380, `ip-l-en-18-crab`). The crab
  is the coral `#F49A7C` with a cream belly, clearly not answer red.
- Bon's flight orientation: he leans into his travel direction (nose down when fast) and is never upside down except at the
  loop top. Homing back to the perch shows a short dive pose (`06-flag`), which looks fine.
- Talk time, pause, settings and the done panel fit in EN and VI on all 4 viewports, with HUD clearances fine.
