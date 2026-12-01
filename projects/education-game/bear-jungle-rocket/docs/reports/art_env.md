# Environment art report: jungle treetops (DESIGN §4.4)

Owner: environment artist. Files: `tools/art_env.js`, `tools/env_scenes.js`, `game/js/canopy_art.js`, `game/assets/default/env/*`,
`game/assets/default/particles/*`. Previews: `docs/art/env_<mood>_<WxH>[_ins].png`, `docs/art/env_seams.png`, `docs/art/env_sky.png`.

```
node tools/art_env.js          # writes the SVGs (and deletes the camp ones)
node tools/env_scenes.js       # 28 scenes + seam proof + sky/particle sheet + placement check + contrast table
node tools/env_scenes.js night # only scenes whose name contains "night" ("seams" = only the seam test)
```

## 1. Deliverables
| File | What it is |
|---|---|
| `env/far_{morning,noon,sunset,night}.svg` (0 0 1200 720) | Rounded karst domes far away (with a soft shade side), a forested ridge with a small waterfall cliff, 4 giant emergent trees with round umbrella crowns, the far canopy band under a mist veil. Transparent top, bottom-anchored, solid from y 540. `<!-- sky #top #bottom -->` comment. |
| `env/mid_{…}.svg` (0 0 1200 300) | A rolling canopy of lumpy tree crowns in two rows (outline, one-step shade, soft highlight), 3 low palms, tiny pale blossoms. Solid from y 126. |
| `env/sun.svg`, `env/moon.svg` (200×200, centre (100,100)) | A soft sun with rounded rays (no face); a cream moon with pale craters and a cool halo (no face). |
| `env/cloud_a.svg`, `env/cloud_b.svg` (300×140) | White clouds, tinted per mood by render (`CLOUDS[m].tint`, 'source-atop'). |
| `particles/*.svg` (32×32; mist 64×32) | `mote sparkle star leaf petal butterfly confetti_a confetti_b dot firefly` + `dust mist` (kept for poke puffs and morning mist). **New:** `firefly` (a lime-cream glow dot), a jungle `leaf` (sage, drip tip), a plumeria `petal` (cream with a peach base), an aqua `butterfly`. |
| `game/js/canopy_art.js` → `BJ.CanopyArt` | The near canopy + Bobo's treehouse + the lianas (API below). |

**Deleted:** `env/{tent_a,tent_b,campfire,pine,rock,flowers,windsock,rainbow,cloud_rain}.svg`, `env/{far,mid}_{sunny,breezy,rain,rainbow}.svg`,
`particles/{feather,raindrop,splash,rainbow_sparkle}.svg`, `game/js/meadow_art.js`.

**Quality checks (last run):**
- Seams: every far/mid tile scores 0.3–1.6 (OK) in `env_seams.png`.
- Placement: in all 28 scenes the hut, deck, ladders, bridge and perch boxes stay clear of the pad and vine keep boxes, the HUD and the bubble, and stay inside the home column or band.
- Node-safe: the mock-context run (8 layouts × 6 moods, both home-rect formats) gave 0 NaN values.

## 2. `BJ.CanopyArt` API
```
drawCanopy(ctx, layout, mood, opt)   mood 'morning'|'noon'|'sunset'|'night' or 0..3 (same convention as MeadowArt)
   opt { t, night 0..1 (default 1 at night: the hut window and door glow warm), quality (< 0.5: the front leaves stop
         swaying), alpha (crossfade, like MeadowArt), dpr (= rs), noPlatform (true: no planks, render draws IsleArt.drawPlatform) }
   Static part cached per (layout geometry, mood, dpr, noPlatform) as 2 offscreen bitmaps (the canopy band, plus the tree above
   it); up to 6 kept. Each frame draws 2 drawImage calls, 2–3 swaying big leaves and the night glow.
drawLianas(ctx, layout, mood, opt)   the gibbon liana (gentle breathing sag) and 2–3 short strands at the top screen edges; opt { t, alpha }
homeProps(layout) → [{kind, x, y, w, h, behind?}]   hut, deck, ladder, hutLadder (landscape, when there is room), bridge (portrait),
   perch (the toucan's ≈100×88 box), platform*, trunk*, branch*   (* behind: true = drawn behind the vine/lanterns/rocket)
keepBoxes(layout) → [{n:'pad'|'vine', x, y, w, h}]   pad = pad.x ± 90 from pad.y − rocketH − 30 to pad.y; vine = vine ± 36, slots + 12
gibbonLiana(layout) → {x0, y0, x1, y1, sag, y}   a quadratic sag; y = the middle's y.   yAt(layout, x) → the liana's y at x
toucanPerch(layout) → {x, y}   toucan feet: landscape = the hut's roof ridge, portrait = the right end of the hut deck
COLORS, WOOD, MOODS, _reset()
```
- Layout fields read: `W, H, ins, portrait, tall, play, home` (`{x0,x1,y0,y1}` like world's camp, or `{x,y,w,h}`), `canopyY, pad,
  platform, vine {x, y0, y1?}, rocketH, hud`. Missing fields fall back to the DESIGN §2 formulas.
- Treehouse plan:
  - **Landscape:** a big trunk at the left screen edge. In a notch inset it simply shows more bark, and its right edge stays at `ins.left + 24`. The vine branch runs to `vine.x + 34`, and the vine hangs at `(vine.x, vine.y0)`. The hut sits up in the tree right of the vine box, with its deck 18 px above the pad keep box. A leafy crown is behind it. The launch platform rests on a support branch. A rope ladder dangles from the platform. A second ladder runs from the hut deck down to the platform when the column has room to the right of the pad box (272 wide: yes; 244 wide: no).
  - **Portrait:** the vine tree is a trunk at the right edge, with a leafy tuft above the vine branch. The hut is right of the pad box, on a deck 34 px above the platform. A small rope bridge joins them. The platform stands on two log posts, with a ladder below. Crowns in the front row overlap the trunk base but never the treehouse parts.
- Crown tops are never more than 24 px above `canopyY` (isles hover ≥ 24 px above it). In portrait, the hut roof stays ≤ 22 px above `canopyY`.

## 3. The RECIPE (`tools/env_scenes.js`, copy verbatim)
Tables: `MOODS, SKY, K, SUN, CLOUDS, STARS, PARTICLES, TILES, ROWS`, functions `envLayout, tileXs, drawEnv`, then
`const RECIPE_TABLES = { SKY, SUN, CLOUDS, STARS };`. Key values:
- `SKY` (from y 0 to `canopyY`): morning `#A9CFE4 → #EAE6D6 (0.62) → #F7E2C2`; noon `#86C2E2 → #DDEFF2`; sunset `#A493C6 → #E3B2B6
  (0.55) → #F4C9A2`; night `#24325A → #3D4E7A` (DESIGN exact). The 3-stop moods use `[[0,…],[0.6,…],[1,…]]`. `skyTop` = first stop, `skyBottom` = last
  stop; give the same values to `weather.ambient.skyTop/skyBottom` if weather uses them.
- `K = {far 0.6, mid 0.62}` × `kp` (1 landscape, 1.15 portrait, **1.36 tall portrait H/W > 1.6**).
- `ROWS = {midBase 300, midSolid 126, midFar 150, farBase 640, farSolid 540, farTop 290, midDrop 40}`. The mid tile's bottom row sits
  `midDrop·kp` px below `canopyY`, hidden by the near canopy. Far row 640 sits on mid row 150.
- `SUN[m] = {body 'sun'|'moon', a, size, glow, place, fx, fy}`. Morning: low, left side of the sky, over the hills. Noon: high, in the gap
  beside the bubble (landscape) or above the bubble (portrait). Sunset: low on the right, sinking behind the far hills. Night: the
  moon, placed like noon. `L.suns[m]` holds every mood's position (`L.sun` = noon).
- `CLOUDS[m] = {n, alpha, kinds ['a','b'], tint}`. Night tint is `rgba(70,86,132,0.72)` at alpha 0.55, which gives soft blue-grey clouds.
- `STARS = {night 1, color, density, max 90}`. drawEnv draws a seeded field (`L.stars`) unless `opt.stars` is given.
- `PARTICLES` per mood: morning mote+mist / butterfly; noon mote+sparkle / butterfly; sunset leaf+petal / leaf; night firefly+star / firefly.
- `TILES = {far [1200,720], mid [1200,300], cloud [300,140], sun [200,200], moon [200,200]}`.
- `drawEnv(g, L, m, img, opt)` draws in this order: sky → stars → sun or moon (+ glow) → clouds → far → mid.
  - `opt = {clouds, cloudImg, alpha, sunA, moonA, stars, starsA, t}`. The new fields since the camp version are `moonA`, `stars`, `starsA` and `t`; `rainbow` is gone.
- `envLayout(W, H, ins, layout)` reads `layout.canopyY, play, bubble, hud, home`. It no longer reads `horizon`. It returns `{W, H, portrait, tall, kp, canopyY, far, mid, sky, sun, suns, clouds, stars}`.

## 4. Integration notes for `render.js` (integrator)
1. **Replace the pasted RECIPE block** (currently `SKY … RAINBOW … PARTICLES, TILES, ROWS, envLayout, tileXs, drawEnv,
   RECIPE_TABLES`) with the new block from `tools/env_scenes.js`, copied verbatim from `const MOODS` down to `const RECIPE_TABLES = { SKY, SUN,
   CLOUDS, STARS };`. Keep `fakeLayout` out of it. Also update `Renderer.RECIPE = { MOODS, SKY, K, SUN, CLOUDS, STARS, PARTICLES, TILES, ROWS }`.
2. **Moods:** `MOODS = ['morning','noon','sunset','night']`. `this._to` / `this._from` fallbacks: `MOODS[amb.moodIndex] || 'morning'`.
   `WIPE_SPR` / `WIPE` are keyed by the old moods; rekey them, for example morning `['mote','sparkle','butterfly','leaf']`, noon `['mote','sparkle',
   'butterfly','leaf']`, sunset `['leaf','petal','leaf','sparkle']`, night `['firefly','star','firefly','sparkle']`.
3. **Removed sprites:** `rainbow_sparkle`, `raindrop`, `splash`, `feather`, `env/rainbow`, `env/cloud_rain`. In `TINTABLE`, drop `feather`.
   `firefly` is not tintable (it has its own glow colour). In `_cloudImg` / `_clouds`, map `c.type === 'cloud_b' ? 'b' : 'a'` (there is no `'rain'`).
   In `_img4env`, delete the `env/rainbow` branch. `env/moon` goes through `BJ.Assets.sprite(name, 200 * rs)` like the sun. Add
   `env/moon` and `particles/firefly` to the asset preload list if `assets.js` has one.
4. **`_envFor` key:** use `Math.round(L.canopyY)` instead of `L.horizon`. Add the home rect (`x1` / `y0`), because the low sun's x depends on it.
5. **draw():**
   ```js
   this._moods((m, al) => drawEnv(g, this._env, m, n => this._img4env(n), { clouds, cloudImg: (k, mm) => this._cloudImg(k, mm),
     alpha: al, sunA: amb.sunA == null ? 1 : amb.sunA, moonA: amb.moonA == null ? 1 : amb.moonA,
     starsA: amb.stars == null ? (m === 'night' ? 1 : 0) : amb.stars, t: this.time }));   // (pass stars: weather.stars only if it is a px list {x,y,r,a})
   if (!L || L.canopyY == null) { …particles…; return; }
   const CA = BJ.CanopyArt;
   this._moods((m, al) => CA.drawLianas(g, L, m, { t: this.time, alpha: al }));
   this._particles(weather.particles, 'back');
   …trail → stones → isles back-to-front (rising/sinking ones too)…
   this._moods((m, al) => CA.drawCanopy(g, L, m, { t: this.time, night: amb.night, quality: this.quality, dpr: rs, alpha: al, noPlatform: true }));
   BJ.IsleArt.drawPlatform(g, L.platform.x0, L.platform.x1, L.platform.y, { padX: L.pad.x, glow, t: this.time });
   …vine + lanterns (IsleArt.drawVine from vine.y0) → toucan / gibbon / fireflies → …rocket…
   ```
   Remove the `MeadowArt.drawMeadow` call and `ME()`. Do not draw stars separately: drawEnv draws them, under the moon.
   If you would rather not use IsleArt's platform, leave out `noPlatform` and the `drawPlatform` call, and CanopyArt draws its own planks.
   All scenes in `docs/art` use the recommended combination.
6. **prewarm(layout, mood):** replace the meadow prewarm with `CA.drawCanopy(scratchCtx, layout, m, { dpr: this.rs, noPlatform: true })`.
   The scratch canvas just triggers the bitmap cache. Call `BJ.CanopyArt._reset()` on resize only if memory matters; keys already include W×H.
7. **artLayout():** CanopyArt accepts world's `{x0,x1,y0,y1}` home directly, so no conversion is needed. Key the cache on `canopyY` instead of `horizon`.
8. **Surprises:** toucan feet at `CA.toucanPerch(L)` (draw `toucan.svg` with its perch point (80,136) there, at about 0.62 scale, facing left). The gibbon hand
   follows `CA.gibbonLiana(L)` / `CA.yAt(L, x)`. world.js should use the same functions; the DESIGN fallbacks still apply if CanopyArt is missing.
9. **Debug overlay:** draw `L.canopyY` instead of `L.horizon`. Optionally stroke `CA.homeProps(L)` and `CA.keepBoxes(L)`.
10. **Title / session-done screens:** use the same stack (drawEnv → drawLianas → drawCanopy) with the title layout. It needs `home, pad, platform, vine,
   canopyY` (world.layout has them).
11. **Script order** (DESIGN §5): `… isle_art, canopy_art, render …`. Remove `meadow_art.js` from `index.html` and the e2e asset lists.

## 5. Notes for other modules
- **weather.js:** do not emit `raindrop` / `splash` / `rainbow_sparkle` / `feather` (deleted). Night particles: `firefly` + `star`. Sunset: `leaf`
  + `petal` (you may tint `leaf` warm via `color`). Burst `'rainbow'` should map to `sparkle`.
- **Contrast:** the fake answer balls in the scenes read clearly on cream pads in every mood. Measured against the backdrop behind the isles, the 5th-percentile WCAG contrast is: day red / blue / purple about 2.4–2.7, yellow / orange about 1.5; night yellow 4.9, purple 1.2. That is why the isle pads, the things' dark outlines and the night cool rim light (IsleArt) carry readability. The backdrop itself stays calm (no answer hue).
