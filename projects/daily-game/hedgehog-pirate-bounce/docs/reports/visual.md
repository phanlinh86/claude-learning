# Visual QA: Cogsy's Firefly Farm (2026-12-11)

Report only. Nothing in `game/` or `tools/` was changed.
- Capture: `node tests/visual/capture.js` (129 PNGs, about 7 min) and `node tests/visual/extra.js` (trot freeze frames, serve with the aim arc, ball against the hay-net, portrait banner). Output goes to `tests/out/visual/`. Page errors: 0.
- Sizes: desk 1280×720, phone 844×390 (DPR 3, touch), iPad 1024×768 (DPR 2, touch), port 390×844 (DPR 3).
- Colour-blind check: the deuteranopia matrix `0.367 0.861 −0.228 / 0.280 0.673 0.047 / −0.012 0.043 0.969` and greyscale, applied as a CSS filter on the canvas (`cb_b*_deut|grey.png`) and on the raw sprites (`cb_sprites.png`).

## What works
- The ball reads in all 4 biomes and on the custom photo background, because of its mint ring and trail. Under deuteranopia the ring turns grey but stays visible.
- Bricks are told apart by shape, not only by colour. Tough is banded or a big pumpkin or rimmed with stones. Cracked has dark cracks. The jar is a rounded bottle and the lantern block has a gold frame. All of these still work in greyscale.
- Cogsy's 6 frames, the squash (`sheet_squash.png`), the block chips (`sheet_block_break.png`), the firefly catch sparkles, the lantern rings and the "Oops!" when the ball is lost (`sheet_ball_lost.png`) are all friendly, and nothing is scary.
- The HUD is legible at every size. The gravity gauge bar and word ("Normal / Floaty / Heavy / Moon") read on the dark pill.
- Menus, Settings, How to Play, Pause, Game over and the Score Card panel have no clipping at any size, except the items listed below.

## P1
1. **The biome banner covers the ball and the aim arc, and its lines are in the wrong order.** Screenshots: `x_desk_aim1.png`, `x_phone_aim3.png`, `desk_play_banner.png`, `phone_b0_banner.png`.
   - What is wrong: the title "Moonlit Duck Pond" is drawn about 0.5 u above the ball on the mat. The dotted aim arc runs straight through all three lines. The lines read bottom-up: the hint is on top, then the gravity line, then the biome name at the bottom.
   - Cause: `render.js:769-777` puts the name at `y + 0.9u` (lower on screen), the gravity line at `y + 0.05u` and the hint at `y − 0.6u`, with `y = sy(3.0)`. `render.js:538` lets the aim arc draw from `banner.t ≥ 1.2`, but the banner stays fully opaque until `t = 2.1` (`render.js:768`).
   - Fix: put the name on top, just under the bricks. Fade the banner out before the arc appears.
     - `render.js:769`: `const y = this.sy(3.55);`. Name at `y` (size `0.75u`). Gravity line at `y + 0.62*u` (size `0.5u`). Hint at `y + 1.12*u` (size `0.34u`). The hint's bottom is then at world y ≈ 2.26, which is 0.39 u above the top of the ball (1.87).
     - `render.js:768`: `const al = t < 0.3 ? t/0.3 : t > 1.1 ? Math.max(0, (1.5 - t)/0.4) : 1;`
     - `render.js:329`: clamp to `1.1` instead of `2.1` when the phase is `play`, and end the banner at `t > 1.5` instead of `2.6`.
     - `render.js:538`: `if (this.banner && this.banner.t < 1.5) return;`. The arc then shows for 1.5 s before the 3 s auto-serve.

## P2
2. **The trot transition seam is stepped.** Screenshots: `x_trot_0.5.png`, `sheet_desk_trot0.png`, `sheet_phone_trot0.png`.
   - What is wrong: the far hills of the incoming scene start about 72 css px (`farM` = 0.9 u) left of its sky edge. They paint over the old scene's sky, and the old far layer also pokes into the new one. The result is three vertical edges: far hills at x≈558, then sky and ground at x≈636 (desk).
   - Fix: clip each scene to its own rectangle in `drawScene` (`render.js:224-231`), right after `setTransform`: `g.beginPath(); g.rect(d, 0, Math.round(this.VW * P), this.canvas.height); g.clip();`.
   - Optional softening: at the seam, draw a 0.35 u-wide vertical gradient from `rgba(20,16,40,0.25)` to transparent, on the incoming side (`render.js:370-372`).
3. **The pond moon is a big, light disc inside the play area**, and DESIGN §3 says there should be no large bright cream shapes there. Screenshots: `desk_b3_rally.png`, `phone_b3_serve.png`, `cb_b3_grey.png`.
   - What is wrong: on the phone the moon (r ≈ 64 art px, scaled ×1.6 by the cover-fit) sits right behind the top-right bricks. The cream ball crossing it loses contrast, and only its mint ring separates them.
   - Fix (`tools/art-environment/gen.js:174-181`, then re-run the generator):
     - `mx = 800, my = 110, mr = 44`
     - moon gradient `mn` from `#a9b8da` to `#8e9fc6`, rim `#7487b0`
     - halo stop 0 opacity 0.38 → 0.2, halo radius 220 → 150
     - craters `#97a8cc`
   - Patch moon (`gen.js:159-162`): lower priority. Change the fill `#cdbfe0` → `#b3a5cc` and the halo opacity 0.3 → 0.2.
4. **The lantern block and the firefly jar are low-contrast on the dark biomes** (Pumpkin Patch, Duck Pond). Screenshots: `desk_b2_serve.png`, `ipad_b2_lantern.png`, `desk_b3_rally.png`, `cb_b2_deut.png`.
   - What is wrong: the lantern block body `#4a3a6e` and the jar glass (`#3a4a7a` to `#22305a`) are almost the same colour as the sky (`#221a4e` to `#2c4a7c`). They read as holes in the wall.
   - Fix in the art:
     - `gen.js:642`: lantern block fill `#4a3a6e` → `#6a5296`, rim `#c8964a` → `#f2b544` at width 4.
     - `gen.js:624/627`: jar glass gradient `#5a6ea8` → `#3e5288`, stroke `#5d8fb0` → `#8fd0f0`.
   - Or in code, `render.js:453-458`: draw a constant warm backing glow before the sprite for both kinds, `this.glow(g, X, Y, bw*0.55, b.kind==='magnet' ? '#ffc060' : '#9fe8ff', 0.22*al)`.
5. **The Score Card background shows the game HUD behind the title.** Screenshot: `phone_scorecard.png` ("ple Orchard … Normal" is visible behind "Cogsy's Firefly Farm").
   - Cause: `extras.js:124-128` cover-fits the whole canvas, HUD band included.
   - Fix: crop off the top 16 % of the canvas and blur it: `const sy0 = Math.round(gc.height*0.16), sh0 = gc.height - sy0; const k = Math.max(W/gc.width, H/sh0); g.filter = 'blur(6px)'; g.drawImage(gc, 0, sy0, gc.width, sh0, (W-gc.width*k)/2, (H-sh0*k)/2, gc.width*k, sh0*k); g.filter = 'none';`
   - Also raise the top stop of the darkening gradient from `.55` to `.7`.
   - Note: `extras.js` is generated by `shared/daily-mobile/apply.py`, so fix it there too.
6. **Playing upright in portrait: the field is a thin strip at the bottom and the banner is unreadable.** Screenshots: `port_play.png`, `port_play_upright_serve.png`, `x_port_aim.png`.
   - What is wrong: about 60 % of the screen is empty sky. The banner is squeezed into the field, about 13 px tall, on top of Cogsy and the arc.
   - Fix: when `this.portrait`, draw the banner in the empty sky above the field. Base it at `y = Math.max(this.sy(8.6) - 2.6*u, I.top + 150)` and multiply the font sizes by 1.6 instead of 1.1/1.15 (`render.js:772-775`). Keep the order from P1.
   - Optional: `render.js:81`, change `0.14 * v.VH` to `0.22 * v.VH`. This lifts the field off the home-indicator area and centres it more.
7. **Custom photo backgrounds compete with the fireflies.** Screenshots: `desk_custom_play.png`, `phone_custom_pond.png`.
   - What is wrong: a saturated photo leaves the dark firefly bodies and the cream jar glints hard to pick out. The ball is still fine.
   - Fix, `render.js:199-200`: `g.filter = 'blur(6px) saturate(.6) brightness(.85)'` and veil `rgba(20,22,60,0.6)`.

## P3
8. **The lantern timer ring runs off the bottom of the screen and through Cogsy's body** (`ipad_b2_lantern.png`, `desk_b0_lantern.png`). At `render.js:584` / `614`, centre it at `lineY + hb*0.3 + bob` and use `ry = h*0.42 + 0.12*u`. Or draw only the upper arc: `ellipse(..., Math.PI*1.05, Math.PI*1.95)` and the timer from `a0 = Math.PI*1.05` across `0.9π·f`.
9. **The gravity gauge uses the same mint `#8ff5d6` for Floaty and Moon** (`render.js:727`). Only the bar length differs, 43 % against 32 %. Under deuteranopia Heavy `#ff9a5a` and Normal `#ffe27a` both look tan (`cb_b2_deut.png`). Set `moon: '#b9a8ff'` and `floaty: '#8ff5d6'`, and add a 1 px dark `rgba(20,22,60,.6)` outline on the fill pill. The words already carry the meaning, so this is polish.
10. **The gauge icon (`gravity_hud.svg`) is drawn at `17*s`**, about 17 css px on desk (`render.js:723`). The feather is unreadable and it looks like a cherry. Use `20*s`, or replace it with a simple down-arrow plus apple.
11. **Hay-net beads** (`x_ball_vs_net.png`): the cream beads `#fff1c4` with a halo of 2.2 r are the same hue as the ball core. They are smaller and have no mint ring, so they are acceptable. Tint them gold `#ffd36a`, halo `rgba(255,200,90,.28)` (`render.js:428-429`).
12. **The Change Pictures slot names are truncated on the phone**: "Dandelion Mead…", "Moonlit Duck Po…" (`phone_scrCustom.png`). In `style.css:238` (max-height 430 px) and `:253`, use `font-size: max(12px, calc(var(--u)*1.25))` for `.slot h3` and allow `white-space: normal; line-height: 1.05`. Or show the short names "Meadow" / "Duck Pond" in `assets.js:31,33`.
13. **The "NEW!" badge overlaps the last digit of Best on portrait Game over** (`port_over.png`). In `style.css:336`, raise `.sc` padding-right to `calc(var(--u)*9)`.
14. **The "Picture saved on this device!" toast covers the "Change Pictures" heading** (`desk_custom_screen.png`, `style.css:271`). Use `top: auto; bottom: calc(env(safe-area-inset-bottom,0px) + 12px)` for this screen too, or `top: 4px` together with `#scrCustom .panel { padding-top: calc(var(--u)*3.2) }`.
15. **Firefly glow colours under deuteranopia**: mint and pink both turn pale grey (`cb_sprites.png`). They all score the same, so this is cosmetic. If wanted, give the pink tail a darker rim `#d0508a` so it stays separate from mint.
16. **Dark-sky biomes**: the zone pill `rgba(40,26,52,.72)` loses its edge on the patch and pond skies (`ipad_hud3.png`). Add a 1.5 px stroke `rgba(255,255,255,.18)` at `render.js:717`.

## Screens checked
- Every size: title, How to Play, Settings, Change Pictures, play (with banner), pause, game over, Score Card.
- Portrait: rotate card, play upright.
- Biomes: 4 biomes × serve/aim, rally and lantern pull, at desk, phone and iPad.
- Trot: contact sheets (orchard→meadow and patch→pond, desk and phone) plus 3 freeze frames.
- Motion sheets: squash, block break, firefly catch, lantern get, ball lost, biome clear.
- HUD crops: 4 biomes × 3 sizes.
- Custom pictures: photo-like dog hero plus a busy background, on orchard and pond.
