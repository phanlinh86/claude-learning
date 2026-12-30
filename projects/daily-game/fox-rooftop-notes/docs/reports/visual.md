# Visual QA: Juni's Rooftop Serenade (2026-12-30)

This review only reports problems. Nothing in `game/` was changed.
Captures come from `node tests/visual/capture.js`. Run one job with `ONLY=screens|zones|lineups|bursts|hoot|overlap|deviceEdges|customPictures`. `PHOTO=1` switches the custom-picture test to the JPEG photo set.
All outputs go to `tests/visual/out/`. Every screenshot named below was looked at.

**Sizes captured:** 1280×720 (`desk`), iPhone landscape 844×390 at DPR 3 (`iphone`), iPad portrait 820×1180 at DPR 2 (`ipad`). Also iPhone portrait (`portrait`) and iPad landscape (`ipadland`).

**Changes to `capture.js` for the Hoot fork:**
- Removed all magnet code (`w.magnet`, `magnetItem`, `toMagnet`, `_spawnMagnetItem`).
- Test notes now carry `rot/prevRot/rotV/claim/_bx/_by/_gt`. Without `_gt` the world sets a ground note's `z` to NaN and it disappears.
- New sheets:
  - `burst_juni_trot`
  - `burst_note_sway`
  - `burst_fade`
  - `burst_soot_dizzy`
  - `burst_hoot` (full stage), `burst_hoot_close` (tracked close-up), `burst_hoot_leave`, plus `hoot_enter_full` and `hoot_catch_full`
  - `scr_*_hud_hoot`
- Custom pictures now use generated PNGs: a transparent hero, the star-sticker note and a brick ground.
- Contact sheets can be scaled down.
- Hoot has its own DPR 1 job. At DPR 2, full-stage frames crashed the page.

## What is good
- **Notes and colour blindness:** the four notes are clear on every roof, and the shapes stay distinct (♩ ♪ ♫ clef). Under deuteranopia and protanopia, coral and mint both turn khaki, but the shape still tells them apart. In greyscale all four stay readable (`lineup_*_deutan/_protan/_gray`).
- **Juni:** reads on all four roofs. The trot frames, bob, hurt blink and dizzy stars, and the curled nap all look good (`burst_juni_trot`, `burst_pinch`, `burst_nap`).
- **Soot puffs:** the lavender fluff with its dark outline reads on spring, summer, autumn and winter. The dizzy face with stars is cute and not scary (`burst_soot_dizzy`).
- **Hoot:** once she is low enough to see, she reads very well, including on snow and on a bright custom brick floor (`custom_play_winter`). The catch frame and feather or sparkle trail look nice (`burst_hoot_close`).
- **Note fade:** shrink, twinkle and a sparkle puff. Clean (`burst_fade`).
- **HUD:** inside the safe area with 47 px insets (`edge_iphone_inset47*`). It fades when Juni goes under it (`overlap`). Banners move or fade away from Juni (`overlap` last two frames).
- **Text:** no clipping on any DOM screen at the 5 sizes.

## P1 — fix before release
1. **Hoot is invisible for about 1.8 s when she arrives, and again whenever she cruises over the top ~110 px of the roof.** Screenshots: `burst_hoot.png` frames 0–1.95 s, `hoot_enter_full.png`, `scr_iphone_hud_hoot.png`.
   - What happens: the "Hoot is here!" ribbon appears, but she is a sliver at y≈0 hidden behind the song meter. She spawns at y = z − hootOff = 20 with z 90, so she is drawn at y−z−32 ≈ −100. Then she glides at only `hootGlide` 120 px/s. Her circling ellipse (top at ground y≈180) and her cruise height z 70 put her drawn centre at about y 78, which is under the HUD band (y 0–82, including the combo badge).
   - The HUD does not fade for her: `_hudFade` only tests Juni and notes.
   - The twist, Hoot arriving, is lost on the first view.
   - Fix (render, `game/js/render.js:666-667`): in `_hudFade`, also set `hit` when Hoot overlaps:
     ```js
     const H = w.hoot; if (!hit && H && H.state !== 'off') { const hx = ix(H, a), hy = iy(H, a) - iz(H, a) - 32; if (hx + 30 > x && hx - 30 < x + ww && hy - 30 < y + hh && hy + 30 > y) hit = true; }
     ```
   - Fix (world, the lead decides; `game/js/world.js`):
     - (a) In `'enter'`, steer at `c.hootSpeed` (260) instead of `hootGlide`. At line 1038 use `vmax = H.state === 'enter' ? c.hootSpeed : c.hootGlide`.
     - (b) Keep her drawn body below the HUD: just before line 1050 (`var w = c.hootZW`), add `if (H.state !== 'leave') zT = Math.min(zT, Math.max(c.hootSwoopZ, H.y - 140));`. This keeps the drawn centre at y ≥ about 108.
     - (c) Optional: start her with `y = 40` so she shows within about 0.3 s.

## P2 — clearly visible, should fix
2. **"Boing!" lands on Grammo's rug** when Juni is bumped right in front of him. Screenshots: `burst_pinch.png` frames 1–8, `scr_iphone_nap.png`.
   - Cause: `above(470,120)` returns exactly 350, and the "on Grammo" test uses `by < M.y + 20` (= 350), so the side-step never happens. The red text sits on the brown rug and box at low contrast.
   - Fix at `render.js:268`: change `by < M.y + 20` to `by < M.y + 60`.
3. **Hoot's "+N Hoot!" popup covers Hoot herself.** Screenshot: `burst_hoot_close.png`, rows 3–4.
   - The text is placed at `above(e.y,118)`, but she is drawn at e.y − z − 32 ≈ e.y − 90, so the text sits on her head and wings for about 0.4 s.
   - Fix at `render.js:256`: for a helper catch use `y: above(e.y, 150)` and `x: e.x + ((w.hoot.face || 1) > 0 ? -34 : 34)`, or simply `y: e.y - (w.hoot.z || 60) - 100`.
4. **Soot puffs can hide completely behind chimneys and lamp posts.** Screenshot: `zone_iphone_3_play.png` (a soot behind the brick chimney at about x 300, y 330).
   - `_seeThrough` only fades a prop for Juni, so a soot stalking her is invisible.
   - Fix at `render.js:454-457`: also return `al` when any `w.soots` item has `dy > 0 && dy < height && |dx| < halfW`. Make it a loop over `[w.juni, ...w.soots]`.
5. **Calendar flip: the old season's props vanish at once, and Grammo puts on his snow cap while the autumn sheet is still showing.** Screenshots: `burst_page_turn.png` frame "intro k=0.17" (the spring tree, planter and bush are gone from the spring sheet), `page_turn_mid.png` (snowy Grammo on autumn tiles).
   - Fix, props: in `setLevel` (`render.js:103`), keep `this._prevObs = this.world.obstacles.slice()` and `this._prevKey`. While turning, draw them in `_sorted` clipped to `y − S[1] < _edgeL`.
   - Fix, Grammo at `render.js:467`: use `const zs = (this.vis.prev >= 0 && this._edgeL > FRN.MAKER.y - 120) ? this.vis.prev : this.vis.cur; const sp = zs >= 3 ? 'maker_night' : 'maker';`
6. **The custom hero's fox tail floats away from the picture.** Screenshots: `custom_play.png`, `custom_play_winter.png`.
   - With a round or narrow picture, the tail is drawn at `(-fw*0.38, -fh*0.3)`. That is a 10–14 px gap from the body, so it looks like a separate orange carrot.
   - Fix at `render.js:596`: anchor it at `(-fw*0.30, -fh*0.22)` and draw it after a `g.scale(0.85,0.85)`. Or use the picture's real alpha bounds from `A.fit`.
7. **The pad circle around Grammo reads like a glass dome.** Screenshots: `scr_desk_playing.png`, `zone_*_0/2/3_play.png`.
   - The flat round pad, r 114 at (480,311), with a darker r 119 rim, rises above the horn and cuts through the scene. Kids see a bubble that Juni walks "inside".
   - Fix: in `tools/art-environment/gen.py` (pad helper about line 261), change the pad to a squashed ellipse (rx 128, ry 74, centre 480,330) and remove the darker 0.8-opacity rim circle, or lower its opacity to 0.25. Summer's rug is fine as it is.
8. **On iPhone portrait the song meter is squeezed.** Screenshot: `edge_portrait_play.png`.
   - The pill is about 160 px wide and "1 / 22 notes" overlaps the bar and the note icon.
   - Fix: in `_hud` (`render.js:711-724`), when `mw < 200`, hide the bar ticks and draw the label at `top + 22` in 13 px instead of `top + 34`, or drop the word "notes".

## P3 — polish
9. **Gap in the letterbox fill.** A flat dark band, 40–60 px, sits between the tiled city roofs and the roof edge. Screenshots: `scr_ipad_playing.png`, `edge_portrait_play.png`. `_seaBlend` paints a solid `P.sea` gradient over 48 px, which does not match the tile.
   - Fix at `render.js:804`: use `F = 24` and fade from `transparent(col)` to `col` at 50 % alpha only.
   - The tile itself (`levels/sea.svg`) repeats very visibly on iPad portrait. Shift alternate rows by half a tile, or add a second offset tile.
10. **The calendar binding rings show above and between the HUD pills,** and the paper back looks like a fog band rather than a curl. Screenshots: `page_turn_mid.png`, `burst_page_turn.png`.
    - Fix at `render.js:380`: use `top = gy + 70*p` so the rings are below the HUD.
    - Fix at `render.js:376-378`: make the curl crisper. Gradient stops `0 → .0`, `0.35 → .95`, `1 → 1`, plus a 2 px `rgba(150,140,120,.8)` line at `edgeY`.
11. **The nap is not shown when the game-over panel is wide.** On desk and iPhone the panel covers the roof. On iPad portrait there is about 350 px free above the panel, but `_napBeside` only looks left. Screenshots: `scr_iphone_over.png`, `scr_ipad_over.png`, `custom_over.png`.
    - Fix at `render.js:821`: if `room < 120` and the free height above the panel is more than 150 px, draw the nap centred above the panel at `y = panelTop − 16`.
    - Also, the canvas HUD peeks out above the panel's top edge (`scr_iphone_over.png`). Skip `_hud` when `mode === 'over'` (`render.js:360`).
12. **Hoot squashes to a thin sliver when she turns** (`face` passes through ±0.2): frames "f0.5" and "f-0.2" in `burst_hoot_close.png`. At `render.js:568`, use a minimum of `fs = sign(f) * Math.max(0.55, |f|)`, or swap fly1 to catch at the turn.
13. **The Hoot meter shows 0 feathers while a combo of ×4 is running** during her rest. This reads as "lost my progress" (`burst_hoot_leave.png`). At `render.js:755`, show the combo feathers dimmed (`'rgba(245,196,106,.45)'`) instead of zero while `resting`.
14. **Popups in note colours** (blue "+12" on the blue-slate spring roof, mint on summer wood) are a little weak even with the white stroke (`burst_catch.png`, `zone_desk_1_play.png`). Add a dark outer stroke first: `lineWidth 8, rgba(30,24,50,.55)`, then the white 5 px (`render.js:648`).
15. **In the colour-blind views, coral ♫ and mint clef on the summer deck become khaki on khaki** (`lineup_1_deutan.png`). Shapes still work. A stronger halo would help: in `tools/art-characters/gen.py` `HALO` (about line 408), raise the inner stop opacity from 0.34/0.26 to 0.5/0.42.

## Fixes applied (lead, 2026-12-30)
- **P1 fixed:** `_hudFade` also fades for Hoot; she enters at `hootSpeed`; her height is capped at max(18, y − 130) near the top, so she is drawn below the HUD (visible from 0.15 s in `burst_hoot.png`).
- **P2 fixed:** 2 "Boing!" side-step test `M.y + 60`; 3 "+N Hoot!" placed above and beside her; 4 props fade for soots too; 5 old props stay on the lifting sheet (clipped) and Grammo keeps the old season's sprite until the edge passes him; 6 custom-hero tail anchored at (−0.30 fw, −0.22 fh), scale 0.85; 7 the pad under Grammo is now a low oval (rx 128, ry 74) with a faint rim; 8 compact meter label ("1 / 22", 13 px, no ticks) when the pill is narrower than 200 px.
- **P3 fixed:** 12 (Hoot min width 0.55), 13 (combo feathers shown dimmed while she rests), 14 (dark outer stroke on popups), 15 (note halo opacity 0.5 / 0.42).
- **P3 deferred:** 9 (letterbox blend band), 10 (calendar binding rings over the HUD), 11 (nap above a wide game-over panel on iPad portrait).
