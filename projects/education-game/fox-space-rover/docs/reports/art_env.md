# Environment art report — Rin's Moon Rover (2026-12-16)

Owner: environment artist. Files: `tools/art_env.js`, `tools/env_scenes.js`, `game/js/table_art.js`,
`game/assets/default/env/*`, `game/assets/default/particles/{crumb,heart,stardust}.svg`, `docs/art/env_*.png`.

## What was made
- **Ground (`drawTable`)**: light moon dust per planet (exact §0.2 bases), soft lighter/darker tone patches, fine specks,
  procedural soft craters (white 0.35 raised rim + bowl colour one step darker + shadowed upper-left inner wall), moon
  pebbles `#C9C2B6`, season flecks (spring petals `#F3E3E6`, summer sand glints, autumn rust, winter ice glints), a cool
  soft vignette and a faint horizon haze. Decorations: `env/crater`, `env/rock`, `env/flag`, `env/plant_<m>`, kept clear
  of keep rects, base, bubble, HUD, start and roads. There are canvas stand-ins until the sprites load. Cached per
  (W, H, season, seed, keep, roads.key), LRU of 4.
- **Roads (`drawRoads`)**: slate-violet `#5F5C82` / shade `#4A4770` / outline `#38365A`, a soft sheen, fine regolith specks,
  a dashed centre line `#D9D6EE`, round fork pads, and cream lamps `#FFF4D6` with glow every 26 px on both edges, end caps
  and fork rings. **Crater bumps** are drawn at `edge.bumps` (the world's real kick spots). If an edge has no `bumps`, the
  old bakery rule is used (every 140 from 70). `bumps()` returns the same `{edge, s, x, y}` as before.
  **Reveal**: the road lays out from the root, children after their parent. The lamps light up from the root 110 px behind
  the laying front, and a soft glow marks the front. At reveal 1 everything is drawn. Uses 2 cached bitmaps (road + lit
  lamps) and a lazy snow bitmap. Hint glow, trail sheen (cream) and snow work as before.
- **Sky band (`drawWall`)**: the night gradient `#1F2550 → #3B4280 →` a per-planet horizon glow, a faint milky haze,
  about 180 tiny stars and the planet horizon: spring blossom trees `#F2D7DE` on lilac hills, summer gold dunes `#E9CF92`
  + a warm low sun, autumn round amber trees `#D9A06A` on rust hills, winter snowy hills `#EEF3FA` + falling snow.
  The bottom strip of each SVG is the ground base colour, so it joins the ground with no seam.
  Drawn live (one instance each, cached sprites): a soft ringed planet tinted per planet, drifting ±24 units over 90 s;
  a far moon (not in summer, where the sun takes its place); ≤ 18 twinkle blits; snow. In the 4 test shapes the sky
  bodies keep out from behind the bubble and HUD.
- **Rocket base (`drawBakery`)**: a silver dome hangar with warm round windows and a hatch at the bottom centre (anchor
  130,236), a parked white rocket with lilac fins and a warm porthole `#FFC977` (pulses, flashes on `opt.ding`), a radar
  dish with a blinking cream beacon, and a landing pad with lamps. `opt.puff` gives soft dust puffs at both sides of the
  hatch. `bakeryPoints`: `oven` = porthole, `chimney` = hatch puff origin (130,168).
- **`drawSkid`**: a soft lilac-grey + white moon-dust puff.
- Particles: new `stardust.svg` (soft cream twinkle); `crumb.svg` is now a moon-rock crumb (same name); every other
  particle is unchanged.

## Checks
- `node tools/env_scenes.js` renders 16 scenes plus junction close-ups (3×), states (reveal 0.35/0.7, hint + trail,
  snow) and `env_sky_seams.png`. Results: RECIPE in sync ✓; no decoration overlaps a dome, base, HUD, bubble or road.
  Cached frame (sky + ground + roads with glow + base) is 2.3–6 ms in headless Chromium, and the cache-building first
  draw is 27–164 ms.
- **Seams**: the sky SVG repeats every 1600 units (sines with whole-number periods, edge elements copied at ±1600). It is
  drawn once at a whole number of device pixels and then tiled. Numeric check at the 1600- and 720-wide joins: the step
  across the join is 0.61 / 0.35, the same as nearby columns (0.64 / 0.38), so no seam is visible.
- Contrast: the road body against the ground is 4.7–5.1, and the lamps against the road are 5.7. Nothing on the ground,
  roads or base uses an answer colour.
- Node-safe: loading and calling every export with a mock ctx works. The cached sky path no longer allocates per frame
  (a fast path keyed on the layout object).
- I could not run the project test suites: `tests/unit/run.js` hung with no output (it never loads `table_art.js`; other
  modules are being edited at the same time).

## Changes for the integrator
1. **`game/js/assets.js` line 26** still loads `env/flour`, `env/rollingpin`, `env/jar`, which are now deleted. These show
   up as missing assets, so the smoke/functional tests will fail. Change that line to
   `['bakery', 'crater', 'rock', 'flag'].forEach(f => add('env/' + f));` and add `'stardust'` to `PARTICLES`. (The
   `MR.TableArt.SPRITES` read on line 23 does nothing at load time, because `table_art.js` loads after `assets.js`.)
2. RECIPE changes (render.js only uses `wallLayout().glass`):
   - Gone: `WIN_X`, `STRIP_L/R`, `OPENING`, `FRAME`, `SILL`, `RIM_Y`.
   - New: `TILE`, `HORIZON`, `PLANET`, `MOON`; `ANIM` is now `{twinkle, snow, sun, moon}`; `SKY[m]` is `[#1F2550, horizon glow]`.
   - `wallLayout()` returns the same keys plus `tile`, `horizonY`, `planet`, `moon`. `glass` is now the **whole band**
     (clip outside particles to it), `frame` is the planet's box, `sill` is the near hill line round cx, `rimY` is the
     top of the ground strip.
   - `SUN.summer` is the warm sun; for the other planets `SUN[m]` is the ringed planet. Weather's sun/light-beam estimate
     can use `wallLayout(L).sun[m]`.
3. render.js still fills `#F6ECD8` as the frame clear colour before the sky. It is hidden, but could change to the ground base.
