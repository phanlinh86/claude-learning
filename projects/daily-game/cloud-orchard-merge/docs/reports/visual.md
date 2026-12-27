# Visual QA — Drizzle's Deep Orchard (2026-12-27)

Report only; nothing in `game/` was changed.

**How the screenshots were made** (`node tests/visual/capture.js [menus|zones|moments|motion|cvd]`, `node tests/visual/burst2.js`, `node tests/visual/notch.js`). Output goes to `tests/visual/out/`.
- Menus (title, how-to, settings, change pictures, pause, game over): `menu_<screen>_<vp>.png` for vp = `desk` 1280×720, `phoneL` 844×390@3, `phoneP` 390×844@3, `ipadL` 1024×768@2, `ipadP` 768×1024@2.
- Every zone with a half-full board that has every piece kind (all 4 tiers, pebble, crystal, rainbow), the hover cursor, vine ×2 and basket 5/10: `zone<0-3>_<vp>.png`.
- Juice moments (desk, phoneL, phoneP): `m_hover`, `m_hop`, `m_harvest`/`m_harvest2`, `m_crystal`/`2`, `m_rainbow`, `m_vine_x1/x3/x5`, `m_wilt`/`2`, `m_nearfull0-2`, `m_mo`/`2`, `m_clear0-4` (Basket full → Dig down), `m_levelup`/`2`, `m_custom` (custom Drizzle, apple and orchard background made from generated PNGs) and `m_custom_screen`.
- Motion contact sheets: `sheet_drop|hop|harvest.png` (whole board, about 50 ms of wall time per frame at speed 0.35–0.6) and zoomed sheets `sheet2_land|hop|harvest.png` (speed 0.12–0.25, started at the moment itself).
- Colour-blind checks: `cvd_grey_*` and `cvd_deut_*` (Machado deuteranopia) of the zone boards, desk and phoneP.
- Simulated iPhone safe areas (notch, Dynamic Island, home bar): `notch_L*.png` and `notch_P*.png`.

**Overall:** the game looks polished and charming. The four plant tiers have clearly different shapes (teardrop seed, two-leaf sprout, blossom crown, crown with red apples), so they stay tellable apart in greyscale and with deuteranopia. Pebbles (blue-grey and sleepy) and the crystal can never be mistaken for plants. Outlines and scale are the same across the pieces, Drizzle and Mo. The HUD and panel pills have strong contrast on all four backgrounds. The HUD respects the simulated notch and home bar in both orientations (`notch_L_zones.png`, `notch_P_zones.png`). No panel is clipped except the Settings volume row in portrait (P2-6).

---

## P1

### P1-1 The "nearly full" warning cannot be seen
- Screens: `m_nearfull0_desk.png`, `m_nearfull1_phoneP.png`, `m_nearfull2_phoneL.png` (9 frames, about 90 ms apart, taken right after `nearFull` fired with 4 empty squares). None of them shows a red border. The only cue is Drizzle's "oops" face for 0.8 s.
- Why: `drawFullWarn` (render.js:558-562) draws a 5 px `#ff8a7a` line at alpha ≤ 0.45·k·(0.5+0.5 sin), on top of the warm wooden frame (`#a8774a`), where it blends in. `fullPulse` also decays to 0 in 2 s (render.js:397), so the warning is gone before a child looks.
- Fix:
  1. render.js:397: keep the pulse on while the board stays nearly full:
     `this.fullPulse = Math.max(0, this.fullPulse - dt * 0.5); if (w && w.phase === 'aim' && w.emptyCount() <= ((DDO.World && DDO.World.CONFIG.NEAR_FULL) || 4)) this.fullPulse = Math.max(this.fullPulse, 0.7);`
  2. render.js:558-562: replace the body with a frame-width red ring plus a red tint on the empty squares:
     ```js
     const C = this.C, k = this.fullPulse, p = 0.55 + 0.45 * Math.sin(this.time * 7), f = Math.max(8, Math.round(C * 0.16));
     g.save(); g.globalAlpha = Math.min(1, 0.95 * k) * p; g.strokeStyle = '#ff3b3b'; g.lineWidth = 7;
     this.rrect(g, this.bx - f + 3, this.by - f + 3, 6 * C + 2 * f - 6, 5 * C + 2 * f - 6, f * 1.2); g.stroke();
     g.globalAlpha = 0.22 * k * p; g.fillStyle = '#ff6b6b';
     for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) if (!w.grid[r][c]) { const [x, y] = this.cellCenter(c, r); g.fillRect(x - C / 2 + 2, y - C / 2 + 2, C - 4, C - 4); }
     g.restore();
     ```

---

## P2

### P2-1 Popups in the top row cover Drizzle and the piece she carries
- Screens: `m_custom_desk.png` ("+5 apples" and "+300" sit right on Drizzle's drip), `m_custom_phoneP.png` ("+5 apples" over the carried piece), `m_mo_desk.png` ("Mo the mole to the rescue!" touches Drizzle's body).
- Why: `popup()` (render.js:373-382) places text at `cellY − 0.6C`, then rises 34 px (render.js:676). Its collision step only moves text *up*, toward Drizzle. The rescue text is anchored at `sy(5.3)` (render.js:359), which is Drizzle's lane.
- Fix:
  - render.js:377, before the loop: `const minY = this.by + 0.3 * this.C + 34; if (y < minY) y = minY;`. In the loop, change `y -= 26 * (sc || 1);` to `y += (y - 26 * (sc || 1) < minY ? 26 : -26) * (sc || 1);` so text near the top steps down instead of up.
  - render.js:359: anchor the rescue text at `this.sy(2.6)` (mid-board) instead of `this.sy(5.3)`.

### P2-2 The piece Drizzle holds looks washed out inside the raindrop
- Screens: `zone0_phoneP.png`, `m_nearfull1_phoneP.png` (the carried seed looks grey, with a grey mound), `m_rainbow_phoneP.png` (the carried rainbow looks dull), `sheet2_hop.png` (the falling seed is barely brown).
- Why: drawDrip (render.js:621-622) draws the piece at 0.74 of its size, then the raindrop on top at alpha 0.95. The raindrop art has a `#7fcfff` 0.38 fill plus a `#3f9ad8` 0.22 lower band, which turns the soil mound blue-grey. This is the "what am I planting" information, and it is weakest exactly at phone size.
- Fix, render.js:621-622: piece at `PIECE_S * C * 0.8 * scale`, and the raindrop at alpha `0.6` instead of `0.95`. The outline and highlight stay readable. Optional: in `raindrop.svg`, lower the main `fill-opacity` from 0.38 to 0.24.

### P2-3 A landed piece shrinks to almost nothing and grows again (a "blink" at every planting)
- Screens: `sheet2_harvest.png` frames #0–#2 (the landed sapling is about 0.3 size), `sheet_harvest.png` #15–#16.
- Why: on landing the world sets `born = time`, so drawPieces (render.js:510-511) restarts `popSpring` from 0. Inside the raindrop the piece was already 0.74 big, so it visibly collapses and pops back.
- Fix, render.js:511, after the `age < 0.06` line:
  `const sq0 = this.squashAt; if (sq0 && sq0.c === c && sq0.r === r && age < 0.6) s = lerp(0.78, 1, popSpring(age));`
  The landing squash (line 514) stays as it is. Merge results still pop from 0, which is correct.

### P2-4 Seeds (the most common piece) are brown on brown in Orchard, Burrows and Cellar
- Screens: `zone1_desk.png`, `zone1_phoneL.png`, `cvd_grey_zone1_desk.png`. The seed body (`#b4652c`/`#bb7f47`, dark outline `#3a1c0a`) on the tiles (`#5e4232`/`#80603f`) gives a luminance contrast of about 1.35:1 on the light tile and 2.1:1 on the dark tile. The seed reads mostly through its face.
- Fix, render.js:533, before `this.shadow(...)`: add a pale soil plate under every piece:
  `g.save(); g.globalAlpha = 0.26 * al; g.fillStyle = '#fff0d2'; g.beginPath(); g.ellipse(X, Y + 0.34 * C, 0.4 * C * Math.min(1, s), 0.15 * C, 0, 0, TAU); g.fill(); g.restore();`
  Art alternative (tools/art-characters seed generator): give the seed mound a 2 px light rim `#f2bf86` on its top edge, and lighten the seed body to `#c8763a`.

### P2-5 Harvested apples fly over Drizzle's face in portrait
- Screens: `m_harvest_phoneP.png` (three apples cross Drizzle and her drip).
- Why: in portrait the basket sits above Drizzle's lane, and drawApples runs after Drizzle (render.js:474).
- Fix, render.js:660-666 (drawApples): fade apples that pass near her:
  ```js
  const d = this.world && this.world.drizzle, DX = d ? this.sx(d.x) : -1e4, DY = this.sy(CFG().DRIZZLE_Y);
  ... const near = Math.hypot(x - DX, y - DY) < 0.95 * this.C;
  this.drawSlot(g, 'apple', 'apple', x, y, s, s, 0.5, 34 / 64, a.rot + a.spin * t, 1, 1, near ? 0.35 : 1);
  ```
  Alternative: in portrait only, start the arcs from `X ± 1.4C` away from Drizzle's column (render.js:320).

### P2-6 Settings in portrait: the Volume "+" button sticks out of the panel
- Screen: `menu_settings_phoneP.png` (the "+" circle is cut at the panel's right edge).
- Why: touch steppers 44 px (style.css:403) + range `min(28vw,180px)` + 8 px gaps + "100%" + label are wider than the 390 px panel.
- Fix: append to game/css/style.css:
  `@media (orientation:portrait){ .set-volume{gap:8px} .set-volume .vol-wrap{gap:4px;min-width:0} .set-volume input[type=range]{width:22vw;min-width:70px} .set-volume b{min-width:2.6em} }`

### P2-7 iPad landscape: the "Next" label touches the apple-count pill
- Screen: `zone3_ipadL.png` (the "Next" label sits right under "5 / 10"). Layout dump: basket pill bottom y ≈ 424, "Next" label top ≈ 425 (logical px).
- Fix, render.js:117: `L.next = { x: L.right.x, r: clamp(this.C * 0.62, 34, 56) }; L.next.y = Math.min(bottom - L.next.r - 8, L.basket.y + L.basket.s * 0.36 + L.next.r + 84);` (on iPad landscape this gives a 22 px gap; desktop barely changes, 402 → 410).

---

## P3

1. **The portrait board frame is clipped** at the left and right screen edges (`zone0_phoneP.png`: bx = 10 but frame f = 14). render.js:127: change `(W - 20 - I.left - I.right) / 6` to `(W - 36 - I.left - I.right) / 6`.
2. **Sapling and apple tree are the same size**, so in greyscale (`cvd_grey_zone3_desk.png`) only the apple dots set them apart. render.js:497 (drawPiece): multiply `size` by `[0.88, 0.94, 1.0, 1.08][p.tier]` when `p.kind === 'plant'`.
3. **The zone banner covers the starter pieces for 2.4 s** (`m_levelup_desk.png`, `m_levelup_phoneP.png`: the seed at (1,2) is hidden). render.js:832: put the banner over the empty top rows at `y = this.by + 0.7 * C`, and fade it to 0.6 after 1.2 s (`al *= t > 1.2 ? 0.6 : 1`).
4. **The merge points popup sits on the new piece** ("+240" covers the tree's apples, `sheet2_harvest.png` #24–35). render.js:312: anchor it at `Y - 0.6 * C`, and the chain popup at `Y - 1.15 * C`.
5. **With a custom round-sticker Drizzle, the carried drip is mostly hidden** behind the opaque circle (`m_custom_desk.png`, `m_custom_phoneP.png`). render.js:637: `const hy = this.sy(cfg.DROP_Y0) + bob + (DDO.Assets.hasCustom('hero') ? 0.32 : 0.12) * C;`.
6. **The custom apple looks bigger than the default** (the triangles fill the whole box; `m_custom_phoneP.png`). render.js:665: pass `s * 0.8` as the box when `DDO.Assets.hasCustom('apple')`.
7. **The "Rainbow drop!" popup lands on the vine in portrait** (`m_rainbow_phoneP.png`). render.js:346: in portrait use `this.sy(CFG().DRIZZLE_Y - 0.9)`, below Drizzle.
8. **The title in portrait sits low and covers the demo board**; the top 30 % is empty sky, and the demo Drizzle hides behind the tagline (`menu_title_phoneP.png`). style.css:306: `#scrTitle .title-wrap{margin-top:-18vh}`.
9. **Vine leaves are small next to the flowers** (26 px vs 40 px; `m_vine_x5_desk.png`). render.js:765: `26` → `32`.
10. **The "Help" (Mo) and "Next" labels are tiny on phones** (15 and 18 logical px, about 10.5 and 12.6 CSS px). render.js:742: use `this.portrait ? 20 : 17`; render.js:736: use `this.portrait ? 22 : 18`.
11. **The "Glow-worm Grotto" pill nearly touches the right screen edge** on desk and iPad landscape (`zone3_desk.png`, `zone3_ipadL.png`). render.js:710: `L.right.w - 16` → `L.right.w - 36`.
12. **The custom-pictures grid** leaves an empty third column in its second row in landscape (`menu_custom_phoneL.png`). This is cosmetic only and can stay.

## Colour-blind summary
- Greyscale: all four tiers, pebble, crystal and rainbow are identified by silhouette in every zone. The weakest pairs are seed vs soil (P2-4) and sapling vs tree by size (P3-2).
- Deuteranopia: the red apples on the tree turn dark olive against a yellow-olive crown, which still stands out. The pink ×N badge turns grey but keeps its white "×N" text. The red-based near-full warning (P1-1) is also helped by the empty-square tint and the alpha pulse, so it does not rely on hue alone.
