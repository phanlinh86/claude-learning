# Visual QA — Tinker's Puddle Fling (2026-12-25)

Report-only pass by the visual QA / art director. No game code was changed.
Capture script: `tests/visual/capture.js` (adapted from the fork; run `node tests/visual/capture.js` or `ONLY=screens|floors|events|motion|magnet|deut|prot|custom|safe`).
Screenshots: `tests/out/visual/` (≈330 PNGs, gitignored). Console errors during all captures: **none**.

Viewports: desk 1280×720, phoneL 844×390 (DPR 3, touch), phoneP 390×844 (DPR 3, touch), iPad 1024×768 (DPR 2, touch); plus simulated iPhone safe areas (47 px notch side / 21 px home bar landscape; 47/34 px portrait).

## Summary
The art is strong and on-brief: Tinker reads well on all four floors (orange ears + red boots + navy face carry him even on the pale Fern Glasshouse), shells pop against every background, gold vs pink survives deuteranopia/protanopia (gold = brighter + white dashed ring, pink → grey-lavender), the magnet blue stays blue for colour-blind players, the landing burst (petals, ring, tulips/sunflowers popping one after another) is lovely, and there is no leftover candy/space art or wording anywhere the player can see. Main problems: Tinker sits under the iPhone notch while aiming, magnet text lands on the HUD, the magnet streaks are almost invisible, the umbrella reads as a toadstool, and the hints sit on top of the pot / shells.

---

## P1 — must fix

### P1-1 Tinker (and the left of the crate stack) is under the iPhone notch / Dynamic Island in landscape
- Shots: `safe_phoneL_aim.png`, `safe_phoneL_fly.png` (magenta = unsafe area).
- On wide phones (aspect ≥ 16:9) the world is drawn flush left (`ox = 0`) and the insets are ignored for the world, only the HUD uses them. Pulled back, Tinker's centre is at x ≈ 0.7 u ≈ 30 css px — inside the 47 px notch band, at mid-height where the camera housing is. Yet there is ~200 logical px of empty field on the right (VW 1167 vs 16 u = 960).
- Fix `game/js/render.js:73-77` (landscape branch): fit the field into the safe width and shift it right of the notch:
  ```js
  const L = v.ins.left, Rt = v.ins.right, avail = v.VW - L - Rt;
  this.unit = Math.min(v.VH / 9, avail / 16.4);
  this.ox = L + Math.max(0, Math.min((avail - 16 * this.unit) / 2, 0.6 * this.unit)) ;   // never under the notch
  ```
  `background()` already stretches the crate stack's left edge to the screen edge when `rx > 0` (`render.js:172`), so nothing else is needed. Re-check `ox` in portrait (insets are top/bottom there, no change).

---

## P2 — should fix

### P2-1 "Magnet! ×3" pop-up lands on the left HUD (magnet badge)
- Shots: `safe_phoneL_fly.png`, `mo_pickup_desk_*` / `sheet_magnet_pickup_desk.png` (frames 6–8), `deut_desk_*_aim.png`.
- The bubble sits early on the arc (top-left), and `text()` only clamps x ≥ `120·k + 40` and y ≥ 90 (`render.js:394`), so the text overlaps the "Magnet ●●●" pill (x 14–186, y 166–202 logical).
- Fix in `text()` (`render.js:392-398`): treat the HUD column as a keep-out box: if `x - 110 < x0 + 190 && y < y0 + 210` then `x = x0 + 190 + 110` (x0 = 14 + ins.left, y0 = 12 + ins.top). Same rule protects "+1"/"Zip!" texts near the top-left.

### P2-2 Pop-up texts stack on top of each other ("Zip! +1" over "Zip! +1", "+1" over "Bonk!")
- Shots: `sheet_magnet_pull_desk.png` (frames 9–11), `bonk_desk_b.png`.
- The de-overlap loop (`render.js:395`) shifts once by 30 px and never re-checks, and only compares |dy| < 26 at 26-px font (×1.2–1.3 for big texts).
- Fix: repeat until clear, spacing from the font size:
  ```js
  const h = 30 * (size || 1);
  for (let k = 0; k < 6; k++) { const hit = this.texts.find(t => t.t < 0.6 && Math.abs(t.y - y) < h && Math.abs(t.x - x) < 150); if (!hit) break; y = hit.y - h; }
  ```
  Also for the `bump` text use `X + 1.2u, Y - 0.4u` (`render.js:367`) so "Bonk!" sits beside the cloudlet, not on it.

### P2-3 Magnet streaks on pulled shells are nearly invisible (the twist's key feedback)
- Shots: `tests/out/visual/mo_pull_desk_06.png` … `_11.png`, `sheet_magnet_pull_desk.png`.
- The streak starts at the shell centre and is drawn **before** the shell sprite (`render.js:238-243`); with `len = min(1.1, L·0.09)·unit` most of it is hidden under the 0.8-u shell. Only a few blue pixels show.
- Fix: start at the shell's trailing edge and make it longer/thicker; add 3 fading dots:
  ```js
  const r0 = 0.32 * this.unit * this.big, len = Math.min(1.6, 0.5 + L * 0.12) * this.unit;
  // from (x - vx/L*r0, y + vy/L*r0) to (x - vx/L*(r0+len), y + vy/L*(r0+len))
  // outer: rgba(63,169,255,0.85) lineWidth 9*k; core: rgba(230,245,255,0.95) lineWidth 3*k
  // dots at 1.2/1.5/1.8 × len, radius 3.5/2.8/2*k, alpha 0.7/0.45/0.25, fill #3fa9ff
  ```

### P2-4 The umbrella pop reads as a small red toadstool, not an umbrella
- Shots: `sheet_puff.png` (crop in report notes: frames 1–13), `docs/art/chars_frames.png` (puff frame).
- `tools/art-characters/gen.js:224-238`: canopy is only 52 px wide (cx 29, hw 26) in a 128 box, sits behind the left ear, the shaft is hidden behind the head, and the dome + white dots = fly-agaric mushroom. At in-game size (~55 css px tall Tinker on phones) it is ~18 px wide.
- Fix: `cx = 62, hw = 40, top = 2, rim = 30`, 8 scallops on the rim (zig every 10 px), draw it in the `over` layer behind the antenna only, and make the shaft + J-hook handle visible on the right side, gripped by the front paw at ≈ (88, 70) (shaft `#c3cbd4`, outline `#7d8794`, 3 px). Keep the white dots but reduce to 4 and add 3 darker rib lines (`#a3202a`, 2 px) so it reads as fabric panels. Optional: animate the opening in the renderer (`render.js:320`): canopy scaleX from 0.3 → 1 over 0.12 s instead of the uniform 1.14 pulse.

### P2-5 After release the hose band shows a single diagonal strand (looks like a broken stick)
- Shots: `sheet_launch.png` frames 1–11 (crop: launch region).
- `render.js:435` draws the front strand only in `aim`; in `fly` only the back strand (left prong → seat) is drawn, which rests diagonally across the fork.
- Fix: in `drawSling`, when `phase !== 'aim'` draw both strands to the seat while `flightT < 0.18` (the existing wobble), then a resting band: a single quadratic from `L` to `Rr` sagging 0.12 u, colour `#3f9b4f`, width `6·k`, plus the pouch ellipse at its middle.

### P2-6 Hints sit on top of the pot (landscape) and on the shells (portrait)
- Shots: `screen_desk_play_hint.png`, `screen_phoneL_play_hint.png` (drag hint over the pot rim), `sheet_magnet_pull_desk.png` ("Tap / Space to pop the umbrella!" over the pot, every frame), `screen_phoneP_play_hint.png` (drag hint across the top shell).
- `render.js:559` (drag hint y) and `render.js:565` (umbrella hint y = `VH·0.88`).
- Fix: landscape → put both hints at the top centre under the floor pill: `y = y0 + 40 + 34` (x = VW/2); portrait → use the empty floor below the field: `y = this.sy(0) + 2.2·unit`. Never between ground and y 1.2 u, where the pot lives.

### P2-7 Portrait: the play field is tiny and ~70 % of the screen is empty
- Shots: `floor_phoneP_*`, `screen_phoneP_play_hint.png`, `bonk_phoneP_a.png`.
- unit = VW/16.4 ⇒ Tinker ≈ 42 css px, shells ≈ 26 css px tall on a 390-px-wide phone; the top 35 % is sky and the bottom 40 % plain floor colour (`pal.ground` flat fill). This is the "play upright anyway" path, so P2, but a 3–5-year-old will hold the phone upright.
- Fix (`render.js:72, 79`): `this.big = 1.6` in portrait (was 1.35) for Tinker/shells/dots/magnet, and move the field down so it is centred in the lower 2/3: `seaPx = Math.round(Math.min(v.VH * 0.66, v.VH - 3.2 * this.unit))`. Fill the extra floor with the ground tile repeated (not the flat `pal.ground` rect at `render.js:164`) so it is not a flat brown slab. Move the portrait floor pill / banner (`render.js:518, 531`, `+214`) down to stay ~1 u above the field top.

### P2-8 Plop on dry floor: "Splash!" with almost no splash
- Shots: `plop_desk_a.png`, `plop_desk_b.png` (shed floorboards, no water), `sheet_plop.png` (pond deck).
- The plop sprite's own puddle is a thin pale ellipse; the `splash` crown is 20·k px growing 16·k and the drops 6–10·k (`game/js/weather.js:204-211`), white on white Tinker, so it barely reads.
- Fix: in the renderer, while `phase === 'plop'`, draw a puddle under him: ellipse rx 0.85 u, ry 0.16 u at `sy(0) + 0.04u`, fill `rgba(110,165,200,0.55)`, stroke `rgba(230,245,255,0.7)` 2·k, scaling in from 0.3 → 1 over 0.15 s. In `weather.js:204` crown size 30·k grow 24·k; `:207` drops 8–13·k and tint them `#bfe3ff`-ish (a blue drop sprite, not white) so they separate from Tinker.

### P2-9 Tall near-layer props stand right behind the pot and read as "sticks growing out of the pot"
- Shots: `floor_desk_0shed_fly.png` (rake handle leaning out of the pot), `floor_desk_3roof_aim.png` (bean-pole trellis rising out of the pot to y ≈ 3 u).
- The props are in `levels/shed/near.svg` and `levels/roof/near.svg` at a fixed x; the pot is drawn over them. The roof trellis also breaks the "calm play band" rule (DESIGN §3).
- Fix: keep `near.svg` items ≤ 120 px tall (DESIGN §4 says so) — cut the roof trellis to ≤ 110 px or move it to the far layer at 50 % alpha; shorten / lay down the shed rake (or put it at the far-right edge, x > 900 of 960).

### P2-10 Floor 1 (Easy) pot runs off the bottom of the screen
- Shots: `screen_desk_play_hint.png`, `screen_phoneL_play_hint.png`.
- Easy floor 1 hw ≈ 2.8 u → pot width 5.9 u, drawn height = width/2 = 2.95 u; base at `cy + 0.6875·h` ≈ 557 logical > VH 540 (`render.js:205`), so the base is cut and the hint text lands on it.
- Fix: cap the drawn height: `const h2 = Math.min(h, (this.VH - 6 - cy) / 0.6875)` and draw with `h2` (moss/daisy keep their top line, the pot body gets a bit shallower), or cap the art width at 4.8 u and widen only the landing zone.

---

## P3 — nice to have

1. **Floor pill pips glued to the name** (`Potting Shed●●●●●●●●●`) — `render.js:518, 524`: start pips at `px + 58 + tw` and `pw = tw + 74 + per·11`.
2. **Level banner overlaps the left HUD column** at VW 960 (`xfade_desk_*.png`, `screen_ipad_play_banner.png`) — `render.js:533`: banner width `min(600, VW − 2·(x0 + 196))`.
3. **Banner covers the top of the arc** for 2.6 s on landscape (`xfade_desk_0.5s.png`) — use `VH·0.2` or fade it to 60 % once the player starts pulling.
4. **Pink preview dots** (`#ffd0dc`, `render.js:298`) are close to the shell pink and fade into the shed lamp beam (`floor_desk_0shed_aim.png`); use `#ffffff` / `#cfe3f0` alternation, keep the `rgba(30,45,70,0.8)` outline.
5. **Ambient pink `shell` twinkles** (pond/roof `counts.shell: 2`, `weather.js:48-49`) look like tiny collectibles to a small child; swap them for `sparkle` or tint them white.
6. **Shed play band busy-ish**: the long shelf with jars/pots/seed packets runs right across y ≈ 2.5–3.5 u (`levels/shed/sky.svg`). Low contrast, readable, but lower its contrast another 20 % (or blur jars into silhouettes) to honour "calm play band".
7. **Custom shell picture** is not used for the HUD counter icon or the flying shell to the counter (`render.js:464, 499`) — `custom_desk_fly.png`.
8. **Colour-blind (deut/prot)**: everything separates; the pot turns khaki on the khaki shed wall (`deut_desk_0shed_aim.png`) — the green moss + white daisy still mark it. Hearts turn olive (fine on the dark pill).
9. **Title screen**: the app icon touches the top edge at 1280×720 (`screen_desk_title.png`, `.title-wrap{margin-top:-4u}` at `style.css:162`), and the "Best score" pill sits on the attract-mode pot — add `margin-top:calc(var(--u)*1)` at that breakpoint.
10. **Stale docs** (not visible in game): `CLAUDE.md` still describes the 2026-12-09 kitten/candy/planet game; comments in `render.js` mention "jelly pad", "beach rock", "gumdrop hill", "planet", "star bullseye" (lines 26, 71, 131, 163, 167, 214, 514, 522, 547). Internal names `drawWagon`, `drawCrows`, `crops`, `foxPos`, `SEASONS` remain.
11. Puff: drops flicked off the umbrella are white on the pale Fern sky (`sheet_puff.png`) — use the blue `drop` sprite.

## What passed (looked at, no issue)
- Every screen at all 4 sizes (title, how to play, settings, change pictures, pause, game over, rotate card): panels fit, no clipping, buttons ≥ 44 px on phone, portrait panels scroll-free. (Game-over "Best 0" under a score is the bot run not saving — intended.)
- HUD respects simulated safe areas (`safe_phone*`), pause/mute buttons inside them; HUD fades to 35 % when Tinker is behind it.
- Tinker readable on all four floors; shells readable on all four; cloudlets read as friendly and stand out on pond/roof (outlined); gold shells read by brightness + dashed ring.
- Front rain is faint (≤ 0.35 alpha) and never hides Tinker or shells; fern mist stays near the bottom.
- Magnet: bubble (`magnet_desk_bubble_idle.png`) clear, blue aura ring around Tinker, HUD badge "Magnet ●●○" with pips, blue preview dots after the bubble (`magnet_desk_preview_blue.png`), "Grab it!" badge state.
- Landing burst (`sheet_land.png`, `sheet_land_roof.png`): squash, petal confetti, ring, flowers bloom in sequence next to Tinker first; text above, not on Tinker.
- Crossfade between floors smooth (`xfade_*`), no pop.
- Z-order: pot < shells < magnet < cloudlets < sling < dots < Tinker < front particles < texts < HUD — correct; only issue is P2-9 (background props behind the pot).
- Custom pictures (hero, shell, background) render in play with the round crop and pale veil (`custom_*`).
