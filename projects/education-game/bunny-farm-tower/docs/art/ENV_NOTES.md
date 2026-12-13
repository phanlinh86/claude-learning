# Environment art notes: Momo's Farm Tower (sunny farm, 4 times of day)

The art is made by a generator: `node tools/art_env.js` writes the SVGs and deletes the old reef files. Then
`node tools/env_scenes.js [filter]` draws the preview scenes, the seam proof and the asset sheet into `docs/art/`
(`env_scene_<1556x720|960x720|720x1556>_<mood>.png`, `env_seams.png`, `env_sheet.png`; any PNG over 380 KB is saved again as a
256-colour PNG).

## Windmill hub
**`{x: 330, y: 104}` in `mid_*` viewBox units (0 0 1200 380), the same in all 4 mid files.** Draw
`env/windmill_sails.svg` (220×220) centred there, rotated about its centre (110, 110), with the same scale `k` as the mid
tile. Draw it **after the mid tile and before the ground**, once for every mid tile copy (screen x = tileLeft + 330·k,
y = midTop + 104·k). Suggested spin: 0.4 rad/s idle, 2–3 rad/s during the breeze surprise.

## Layer recipe (logical px: landscape H = 720, W 960–1600; portrait W = 720, H 960–1600)
| layer | viewBox | k landscape / portrait | bottom edge at | notes |
|---|---|---|---|---|
| sky gradient | n/a | n/a | 0 → 0.85H (L) / 0.78H (P) | DESIGN §3 colours |
| far | 1200×420 | 1 / 1.36 | 0.76H / 0.72H | hills, patchwork, far farmhouse + silo; fill `FARFILL[m]` below it |
| mid | 1200×380 | 1 / 1.36 | 0.86H / 0.80H | windmill tower, barn, silo, fence, pond, apple tree, hay, sunflowers; opaque meadow from y ≈ 232 down |
| sails | 220×220 | same k as mid | hub (above) | the sprite is not baked per mood (see the tint list) |
| GROUNDFILL | n/a | n/a | from mid bottom − 2 to H | `GROUNDFILL[m]` = meadow bottom = ground top colour, so you see no seam |
| ground | 1200×260 | 1 / 1.36 | H (+2) | grass top edge at y ≈ 72 (blades reach ≈ 56); calm band y 90–230; crates rest near y 232. Landscape: grass band ≈ 26 % of H |

- **Tiling, centred:** the tile centre goes at W/2, so `left = W/2 − 600k` and
  `x0 = ((left % tw) + tw) % tw − tw` (repeat while x < W). The current `render.js` formula
  `x0 = -(((W - tw) / 2 % tw + tw) % tw)` does NOT centre the tile. At 960 it puts tile x 0 at screen 120, and in portrait
  it shows the tile's edges instead of the middle. The layout below assumes the centred formula.
- Where things land (centred tiles): the windmill sits between Momo and the tower on wide landscape screens and is cut in
  half at the left edge in portrait. The barn is behind the tray (landscape) or just right of the tower (portrait). The
  pond is near the tower base.
- Parallax (optional): far 0.15, mid 0.35, ground 1.0 (relative to any camera drift). The game has no camera scroll, so
  0 is fine too.
- Colours (also exported from `tools/art_env.js` as `GROUNDFILL`, `FARFILL`, `SKY`, `WINDMILL_HUB`):
  - GROUNDFILL: morning `#C2D5A1`, noon `#B9D39A`, sunset `#C5C993`, night `#7F8AA3`
  - FARFILL: morning `#C5D2AC`, noon `#B7D1AE`, sunset `#C9C798`, night `#6B7697`
- Crossfade between moods by drawing the old tile, then the new tile at alpha `envMix` (same as before).

## Times of day (baked into the layers)
- **morning**: soft peach haze, shadows to the right.
- **noon**: the base palette.
- **sunset**: warm gold wash, rim light on the right sides, long shadows to the left, lit windows.
- **night**: every colour goes through a deep blue-violet ramp; low contrast; warm `#FFD98A` windows in the barn, windmill
  and far farmhouse; a light through the barn-door gap; a few fireflies baked into mid and ground. **No extra night tint
  is needed on far/mid/ground.** If you add one, keep it ≤ 0.12 and use it on the sky band only.
- **Sprites that are NOT baked per mood** (tint them in code at night ≈ `#262A64` at 0.35–0.45 source-atop, and at sunset
  `#F2A878` at ≈ 0.15): `windmill_sails`, `beam`, `trolley`, `rock` (hay bale: night tint at most 0.2 so the tower base still reads).
  Never tint the crates, Momo, the bubble, the cloud ride or the carrot.
- Clouds `cloud_a/b/c` are white. The scenes tint them: morning `#FFE3D2` 0.35, noon none, sunset `#FFC2A2` 0.45, night
  `#5A6496` 0.7 with alpha 0.55.
- Sun (200×200, drawn ≈ 230–250 px), used in the scenes at: morning (0.13W, 0.33H), noon (0.66W, 0.10H), sunset (0.86W, 0.42H). At sunset it sinks
  behind the far hills when drawn before the far layer. Moon (160×160, ≈ 150–170 px) at night (0.8W, 0.14H). Stars:
  small dots plus a few `pstar`.

## Sprite anchors
- `env/rock.svg` (0 0 260 120): round hay bale on its side. Flat top **y = 18 across x 20–240**, anchor bottom-centre
  (130, 116). No straws stick up above the top.
- `env/cloud_ride.svg` (0 0 200 200): the carrot's bottom sits at **(100, 30)**.
- `env/beam.svg` (0 0 600 60): tiles horizontally (seam tested). The beam body runs y 10–52 with an iron bracket every
  150 px. The trolley's wheels ride on its top edge (beam y ≈ 10).
- `env/trolley.svg` (0 0 80 60): wheels on top (centres y 12), **rope leaves at (40, 52)**.
- `env/windmill_sails.svg` (0 0 220 220): rotation centre (110, 110). The sails reach radius ≈ 104.
- Particles (32×32): `sparkle`, `dew`, `pollen`, `petal`, `leaf`, `fluff`, `firefly`, `puff`, `dust`, `confetti_a` (white
  petal), `confetti_b` (white flower), `star` (→ `pstar`), `butterfly` (pastel lilac/pink). `confetti_*` are white with
  light-grey shading so a tint keeps their shape.

## Checks
- Seam test (`env_seams.png`): all far/mid/ground × 4 moods and the beam pass. The join difference is no bigger than the
  pixel-to-pixel difference inside the image.
- Colour: every fill in the far/mid/ground files has HSV saturation ≤ 0.45. The only exceptions are the window glow,
  the firefly cores, one sunset trunk tone (#BE9268, 0.46) and the night shadow (#141A3A at 12 % opacity). The grass is sage-olive (`#B9D39A`/`#A3C283`), far from
  the answer green `#4CC26B`. The barn is muted brick-rose `#C98F80`.
- The preview scenes show all 6 answer colours on the ground band, plus a crate hanging from the hoist, in every mood. All of
  them read clearly. The middle band where crates rest is plain short grass.
