# Environment art notes: Mimo's Oasis Tower (desert oasis, 4 times of day)

The art is made by a generator: `node tools/art_env.js` writes the SVGs (100 % original, procedural) and deletes the farm
files `env/beam.svg`, `env/trolley.svg`, `env/windmill_sails.svg`. Then `node tools/env_scenes.js [filter]` draws the preview
scenes, the seam proof and the asset sheet into `docs/art/` (`env_scene_<1556x720|960x720|720x1556>_<mood>.png`,
`env_seams.png`, `env_sheet.png`; any PNG over 380 KB is saved again as a 256-colour PNG).

## Layer recipe (logical px: landscape H = 720, W 960–1600; portrait W = 720, H 960–1600)
| layer | viewBox | k landscape / portrait | bottom edge at | notes |
|---|---|---|---|---|
| sky gradient | n/a | n/a | 0 → 0.85H (L) / 0.78H (P) | DESIGN §3 colours |
| far | 1200×420 | 1 / 1.36 | 0.76H / 0.72H | mesas + a butte, 3 rows of soft dunes (pointed crests, lee shade), faint caravan, tiny far palms; fill `FARFILL[m]` below it |
| mid | 1200×380 | 1 / 1.36 | 0.86H / 0.80H | oasis: palms, well, pool with reeds, clay houses with domes, striped tent, lantern, shrubs, cacti; opaque sand from y ≈ 236 down |
| GROUNDFILL | n/a | n/a | from mid bottom − 2 to H | `GROUNDFILL[m]` = mid sand bottom = ground top colour, so no seam |
| ground | 1200×260 | 1 / 1.36 | H (+2) | sand top edge y ≈ 72; wind ripples y 96–128; **woven rug y 150–236**; blocks rest near y 232 |

**Fill colours the renderer must use** (`render.js` still has the farm greens; also exported from `tools/art_env.js`):

| mood | FARFILL (below far) | GROUNDFILL (below mid) |
|---|---|---|
| morning | `#EDD6B4` | `#F2E0BE` |
| noon | `#E7D6B3` | `#F0DFBA` |
| sunset | `#EBC7A2` | `#EED0AE` |
| night | `#7B7D9F` | `#8F91B1` |

The fallback shapes in `render.js` (when a layer is missing) should use the same colours.

- **Tiling, centred:** tile centre at W/2: `left = W/2 − 600k`, `x0 = ((left % tw) + tw) % tw − tw`, repeat while x < W.
- **Where things land (centred tiles, mid x 600 = screen centre):** the oasis pool (x 500) and two palms (x 380, 610) sit
  behind the tower base area; the clay houses (x 650–900) and the striped tent (x 1010) + lantern (x 1100) sit behind the
  tray in landscape; the well (x 200) is near Mimo on wide screens. Portrait (k 1.36) shows mid x ≈ 335–865: pool,
  palms, houses.
- **Mid-layer lights** (viewBox units, for `Renderer.WINDOWS` if the renderer adds its own glow; they are already baked
  as warm `#FFD98A` at sunset/night): house windows (670, 228), (730, 228), (826, 242); tent opening (1010, 278);
  lantern (1118, 244).
- Parallax (optional): far 0.15, mid 0.35, ground 1.0. No camera scroll → 0 is fine.
- Crossfade between moods: old tile, then new tile at alpha `envMix` (as before).

## Times of day (baked into the layers)
- **morning**: soft peach haze, lee shade on the right slopes.
- **noon**: the base palette (sand `#F0DFBA` / `#E3CB98`, pool `#A9D9D2`, palms `#9DB77E` / `#7F9A64`, houses `#E4BFA6`).
- **sunset**: warm apricot-rose wash, rim light on the right sides of mesas, houses, palms and tent, lee shade on the
  left slopes, long shadows to the left, lit windows, tent opening and lantern.
- **night**: all colours go through a deep blue-violet ramp (`#1E2452 → #98A0D6`); low contrast; warm `#FFD98A`
  windows, tent opening and lantern glow; a few fireflies baked into mid and ground. **No extra night tint is needed on
  far/mid/ground**; if the renderer keeps its veil, keep it ≤ 0.12 and off the ground band.
- **Sprites that are NOT baked per mood** (tint in code, source-atop): night `#262A64` (palm 0.35–0.45, rock ≤ 0.2),
  sunset `#F2A878` ≈ 0.15. Never tint the blocks, Mimo, the bubble, the cloud ride or the mango. The coconuts drawn by
  `BlockArt.drawCoconut` should get the same wash as the palm.
- Clouds `cloud_a/b/c` are white: morning `#FFE3D2` 0.35, noon none, sunset `#FFC2A2` 0.45, night `#5A6496` 0.7 at alpha 0.55.
- Sun (200×200, drawn ≈ 230–250 px): morning (0.13W, 0.33H), noon (0.66W, 0.10H), sunset (0.86W, 0.42H; drawn before
  the far layer so it sinks behind the mesas). Moon (160×160, ≈ 150–170 px) at night (0.8W, 0.14H). Stars: dots + `pstar`.

## Sprite anchors
- **`env/palm.svg` (0 0 300 520)**: a single date palm leaning RIGHT. **Trunk base (80, 512)**, **crown centre (210, 90)**,
  3 coconuts (r 12) hanging at **(195, 110), (215, 118), (232, 108)**, drawn on top of the fronds. Fronds stay inside
  x 4–296, y 4–330. Draw it with scale `ps = palm.h / 520`: `drawImage(palm, x − 80·ps, y − 512·ps, 300·ps, 520·ps)` so the
  crown lands at `(x + 130·ps, y − 422·ps)`; for `crownX ≈ hitX` put the base at `hitX − 130·ps`. For the sway, rotate
  about the base (80, 512) by `palmPose().sway`. The 3 coconuts are baked in, so they are always visible. Code
  draws only the falling/rolling coconut (`seesawPose().coco`, starting at one of the 3 spots) and, if it wants, the
  re-growing one on top of the same spot.
- **`env/rock.svg` (0 0 260 120)**: flat sandstone rock (`#E8CF9E` / `#C9A872`, strata lines, light top face y 18–34).
  Flat top **y = 18 across x 20–240**, anchor bottom-centre (130, 116).
- `env/cloud_ride.svg` (0 0 200 200): the mango's bottom sits at **(100, 30)**.
- Particles (32×32): `sparkle`, `dew`, `pollen` (= **sand glint**), `petal`, `leaf` (= **palm leaflet**), `fluff`
  (= **sand wisp**), `firefly`, `puff` (= **pale sand puff**), `dust` (= **sand grains**), `confetti_a` (white petal),
  `confetti_b` (white flower), `star` (→ `pstar`), `butterfly` (pastel). File names unchanged so `assets.js` /
  `weather.js` keep working; `confetti_*` are white with light-grey shading so a tint keeps their shape.

## Checks
- Seam test (`env_seams.png`): all far/mid/ground × 4 moods pass (join difference ≤ the image's own pixel-to-pixel
  difference ×3; far ≈ 0.25, ground ≈ 1.4, mid ≈ 6–10 — a palm frond crosses the mid seam continuously).
- Colour: every fill in far/mid/ground has HSV saturation ≤ 0.45 (checked by the generator). Exceptions: window /
  lantern glow `#FFD98A` and the firefly cores. Sand stays pale cream-beige (sat ≈ 0.22), far from answer yellow
  `#FFD23F` / orange `#FF9A2E`; the rug is muted rose-sand (`#E8C9B0` field, `#D9B69A` borders, cream diamond chain on the
  borders only, plain calm field where the blocks sit).
- Preview scenes show all 6 answer colours on the rug band + a palm-seesaw stand-in in every mood; all read clearly.
