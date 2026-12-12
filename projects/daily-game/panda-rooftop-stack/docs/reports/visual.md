# Visual QA — Tofu's Cupcake Skyline (2026-12-12)

Report only: no game, tools or asset files were changed.
Capture script: `tests/visual/capture.js`. It loads the game from `file://` with `--allow-file-access-from-files`. Run it with
`node tests/visual/capture.js [only=screens,zones,goal,magnet,motion,custom]`. The screenshots go to `tests/out/visual/`.

**What was captured** (4 viewports: `desk` 1280×720, `phoneL` 844×390 with touch at DPR 3, `phoneP` 390×844 with touch at DPR 3, and `ipad` 1024×768 with touch at DPR 2):
- Screens, at all 4 viewports: title, how to play (top and scrolled to the bottom), settings, customise, the level banner, play, pause, game over with the Score Card button, and the Score Card itself. File names: `<view>_title|how|how_bottom|settings|custom|banner|play_start|play|pause|over|scorecard.png`.
- Every planet mid-game with a tall tower (goal − 2 boxes, fairy lights, 2 cupcakes and a floating magnet): `<view>_zone_<moon|mars|saturn|neptune>.png`. On desk the same shots were also run through deuteranopia and protanopia filters (Machado 2009 matrices): `desk_zone_*_deutan|protan.png`.
- Zib's goal show and the level change (crossfade plus banner): `sheet_<view>_goal_*.png`, `sheet_<view>_travel_*.png`, `<view>_goal_wave_*.png`, `<view>_next_banner_*.png`.
- The magnet:
  - floating: `<view>_<zone>_magnet_float.png`
  - being caught: `sheet_desk_*_magnet_catch.png`
  - the beam and field while charged: `*_magnet_charged.png`
  - a magnetic box curving in from a release 0.6–0.95 box off: `sheet_*_magnet_curve.png`
  - cupcakes pulled in: `sheet_*_magnet_pull.png`
- Contact sheets at speed 1 on Moon and Neptune: `sheet_<moon|neptune>_perfect|edge|miss|topple.png`.
- Custom pictures, set through the Change Pictures screen with `setInputFiles`: a hero, a box, a cupcake, a bright daytime `bg_moon` and a near-black `bg_neptune`. Files: `<view>_custom_filled*.png` and `<view>_custom_play_<moon|neptune>.png`.
- Sky drift check: `desk_sky_drift40s|80s.png` and `phoneL_sky_drift*.png`.

The capture run logged no console errors. The magnet was caught 3/3 times, 3–4 cupcakes were pulled per magnetic drop, and a topple was provoked on both planets.

**Overall:** the game looks polished and friendly. Boxes, cupcakes and the magnet read clearly on all four night skies. The magnet power-up reads well for a 5-year-old: a pulsing blue ring, then "Magnet ×3!", the magnet zipping to the hook, a field ring on the box, and a clear S-curve into a Perfect (`sheet_desk_saturn_magnet_curve.png`). Pulled cupcakes swoop in on visible arcs. The topple is a soft tumble and nothing is scary. In the colour-blind simulations the boxes become similar greys, but each box also has a white stencil (star or cupcake), and colour never carries gameplay meaning, so this is fine. No glow is over-bright. The goal flash is gentle.

---

## P1 — fix before release

### P1-1 Two moons (or two Mars, Saturns, Neptunes) in wide landscape after about 25–80 s
Screenshots: `desk_sky_drift80s.png` and `phoneL_play.png`. In `phoneL_play.png` a second moon is already peeking in at the right edge.

`sky.svg` is 960 wide and is tiled horizontally while it drifts 3 px/s. When the view is wider than one tile, the planet's next copy, 960·k further right, drifts into view. This happens on desk 1280×720 (VW 1280) and iPhone landscape (VW ≈ 1167): sooner or later every game shows two smiling moons, one at each edge. iPad (VW 960) is not affected.

**Fix** in `game/js/render.js`: build a planet-free copy of the sky tile and use it for every copy except one. The sky gradient is vertical, so a full-height column copied from 400 svg-px away replaces the planet without a seam.

- In `background()`, after `bg.sky = tile('sky'); bg.far = tile('far');` (line 137), add:
  ```js
  const P = PLANET[info.key];
  if (bg.sky && P) {
    const s2 = this._canvas(tw, th), g2 = s2.getContext('2d'), kk = k * px;
    g2.drawImage(bg.sky, 0, 0);
    const R = Math.round(P.r * 2.9 * kk), cxp = Math.round(P.x * kk), src = cxp + Math.round((P.x < 480 ? 400 : -400) * kk);
    g2.drawImage(bg.sky, src - R, 0, 2 * R, th, cxp - R, 0, 2 * R, th);   // stars from elsewhere, same gradient row
    bg.sky2 = s2;
  }
  ```
  (R = 2.9·r also covers Saturn's and Neptune's rings.)
- In `drawSceneBack()` (line 180), change `this._blitTile(g, bg.sky, this._skyOff(b), 0, alpha);` to `this._blitTile(g, bg.sky, this._skyOff(b), 0, alpha, bg.sky2);`.
- In `_blitTile(g, tile, off, dy, alpha, alt)` (lines 159–166), draw `tile` only for the copy whose planet is closest to the screen centre, and `alt || tile` for every other copy:
  ```js
  const pc = PLANET[ZONE_INFO[this.vis.cur].key];
  let best = x, bd = 1e9;
  if (alt && pc) for (let xx = x; xx < cw; xx += tw) { const d = Math.abs(xx + pc.x / 960 * tw - cw / 2); if (d < bd) { bd = d; best = xx; } }
  for (; x < cw; x += tw) g.drawImage(alt && x !== best ? alt : tile, x, dy);
  ```

### P1-2 The Mars bakery sign looks like a cupcake you can catch
Screenshots: `desk_next_banner_moon.png` (the Mars banner shot; the sign is at about 905,515, right beside a real cupcake at 560,550), `desk_zone_mars.png` (960,655) and `sheet_desk_travel_moon.png`.

The far layer's "glowing cupcake sign" is a pink cupcake with a cherry, in a pink-outlined rounded box, with a pink glow. That is the same palette and silhouette as the real floating cupcakes, and on 1280×720 and iPhone landscape it sits at the height of the cupcake band. A 5-year-old will aim boxes at it and nothing happens. DESIGN §4 asks for backgrounds that are "desaturated and darker than gameplay objects".

**Fix** in `tools/art-environment/gen.js`, lines 327–332, then regenerate `game/assets/default/levels/mars/far.svg`:
- Halve the glow: `defs += glow(gid, '#ffb4d2', 0.22);`
- Use a dark board with a dull outline: `rect(bx - 20, by - 20, 40, 40, '#3a1d3c', OL('#8a5a7a', 2) + ' rx="9"')`.
- Replace the coloured cupcake (the cup path plus 4 circles) with a one-tone silhouette at low opacity, so it reads as a sign and not an item. Draw the cup and the frosting circles in `'#c98aa8', op(0.55)` and drop the cherry circle (`'#ff7a8a'`) completely.
- Or simply move the sign lower, below the gameplay band: change `by = 368` to `by = 440`.

---

## P2 — should fix

### P2-1 Portrait: the planet is cut in half and sits behind Tofu (Mars balloon loses contrast)
Screenshots: `phoneP_banner.png` (only the right half of the moon is visible), `phoneP_zone_saturn.png` (Saturn ¾ off-screen), `phoneP_zone_mars.png` (Mars directly behind Tofu's coral balloon) and `phoneP_title.png`.

The answer to "is the planet visible in portrait?" is yes, but it is drawn 2.25× and centred only 75 svg-px from the middle, so it is half off-screen. On Mars, the coral and cream balloon (`#ff8a73`) sits on the orange-red planet and nearly disappears.

**Fix** in `game/js/render.js:173`. Keep the whole planet on screen:
```js
want = side * Math.min(vis * 0.3, 260, vis / 2 - P.r * 1.15 - 10);
```
At portrait vis ≈ 249 this gives 36, so the moon lands fully inside the screen.

For Mars contrast, also add a soft dark halo behind the balloon. In `drawSaucer()`, just before `g.save(); g.translate(x, y);` (around line 652), add:
```js
if (w.layout.portrait) this._glowAt(g, '20,10,40', x, y - S * 0.25, S * 0.75, 0.35);
```
(`_glowAt` draws with the current composite, `source-over`.)

### P2-2 "Magnet ×3!" and "Birthday cake!" toasts are written on top of Tofu's balloon
Screenshot: `sheet_desk_moon_magnet_catch.png`, frame t=5.51. The toast is clamped down to y ≥ HUD + 140, which lands it on the balloon envelope whenever Tofu is near the top. The same happens on portrait at +225.

**Fix** in `game/js/render.js:253–254` and `:262–263`: move the toast to the open side of Tofu instead of over her. In both places use:
```js
const tx = s.x + (s.x < L.cx ? 1 : -1) * L.unit * 1.6;
this.say(..., clamp(tx, L.unit * 1.4, this.VW - L.unit * 1.4), py + L.unit * 0.6, ...)
```

### P2-3 The Score Card picture has the game HUD behind its title
Screenshot: `desk_scorecard.png`. "The Moon · Maple Street 8/10" and the progress bar show through, right under "Tofu's Cupcake Skyline". The card uses the live canvas as its background, HUD included. On the game-over screen the HUD also peeks out around the panel (`desk_over.png`, `phoneL_over.png`), and it isn't needed there because the panel shows the score.

**Fix** in `game/js/render.js:376` (the renderer, not the shared `extras.js`):
```js
if (mode !== 'title') { this.drawFlyers(g, w); if (mode !== 'over') this.drawHud(g, w, mode); }
```

---

## P3 — polish

### P3-1 The "NEW!" badge on game over overhangs the score box
Screenshots: `desk_over.png`, `phoneL_over.png` (clipped at the right edge, "NEW!") and `phoneP_over.png`.

**Fix** in `game/css/style.css:193`: change `.new-best{right:calc(var(--u)*-5.6);top:calc(var(--u)*-1.6)}` to `.new-best{right:0;top:calc(var(--u)*-2.2)}`.

### P3-2 "Tofu's" in the logo sits on the cream full moon
Screenshots: `desk_title.png` and `phoneL_title.png`. The mint `#9ff0e0` on cream `#fff1c4` has low contrast and survives only thanks to the shadow.

**Fix** in `game/css/style.css:179`: give the logo a dark stroke.
```css
.logo .l1,.logo .l2{-webkit-text-stroke:calc(var(--u)*.25) #2b1a5e;paint-order:stroke fill}
```

### P3-3 The HUD magnet indicator is too small and too faint for a 5-year-old
Screenshots: every play shot. The icon is 18 px, the dots are 4 px, and with no charges the alpha is 0.35. While charged it is still easy to miss (`phoneP_neptune_magnet_charged.png`).

**Fix** in `game/js/render.js:840`: change `const ms = 18` to `const ms = 22`. In the dot loop (around line 845), use `g.arc(x0 + ms + 9 + i * 13, y, on ? 5.5 : 4, 0, TAU)` and add a glow for lit dots: `if (on) this._glowAt(g, '150,180,255', x, y, 9, 0.6)`.

### P3-4 The "Timber-r-r!" text and a lingering "+10" overlap the falling boxes during a topple
Screenshot: `sheet_moon_topple.png`. The `topple` event has no direction, and the text is centred on `L.cx`, which is exactly where the segment falls.

**Fix** in `game/js/render.js:238`:
```js
case 'topple': this.shake = Math.max(this.shake, 7);
  this.texts = this.texts.filter(t => t.big);   // drop the "+10" of the box that just caused it
  this.say('Timber-r-r!', L.cx + (w.tower.topX > L.cx ? -1 : 1) * L.unit * 1.8, (e.y || w.tower.topY) - L.unit * 0.8, '#ffb0c8', 26, 'perfect'); break;
```
This puts the text on the side away from the lean.

### P3-5 The first-drop hint is written over the rooftop plinth with no backing
Screenshots: `desk_sky_drift80s.png` and `desk_zone_*.png`.

**Fix** in `game/js/render.js:836`: draw it on a panel, above the base:
```js
const hy = Math.min(this.VH - 40, L.groundY - this.camY() - L.unit * 0.9);
this._panel(g, L.cx - 190, hy - 20, 380, 40, 18);
this._text(g, hint, L.cx, hy, ...);
```

### P3-6 Landscape shows only about 1.5 boxes of the tower
Screenshots: `desk_zone_*.png`, `desk_play.png` and `ipad_play.png`. The top box sits at about 80 % of the screen height, so a child barely sees the tower they built or its lean before a topple. Portrait is fine.

Optional fix, a layout trade-off for the mechanics owner: in `game/js/world.js:238`, change landscape `topLine` from `M.max(0.60 * h, saucerY + 1.9 * unit)` to `M.max(0.56 * h, saucerY + 1.75 * unit)`.

### P3-7 A near-black custom background makes the scene black
Screenshot: `phoneP_custom_play_neptune.png`. The rule that night is never black doesn't hold for custom photos.

Optional fix in `background()` at `render.js:125–129`: after drawing the custom image, lift it with `g.globalCompositeOperation = 'screen'; g.fillStyle = 'rgba(40,50,110,.35)'; g.fillRect(0, 0, VW, VH);`.

A bright daytime photo (`desk_custom_play_moon.png`) stays readable: the HUD panels and text strokes hold up.

### P3-8 How to Play on iPhone landscape cuts the 5th card at the first scroll position
Screenshot: `phoneL_how.png`. It is scrollable (`phoneL_how_bottom.png` is fine), but nothing shows that there is more below.

**Fix** in `game/css/style.css` (inside the phone-landscape block near line 319): `#scrHow .panel{-webkit-mask-image:linear-gradient(#000 88%,transparent)}`. Or switch to a 3-column grid so all 5 cards fit: `#scrHow .how-grid{grid-template-columns:repeat(3,1fr)}`.

---

## Checked and fine
- Readability of boxes, cupcakes and the magnet on all 4 skies, at all viewports.
- The magnet's floating ring, catch, charged field ring, beam and S-curve.
- Pulled cupcakes, and the cupcake catch crumbs.
- The Perfect ring and fairy-light pop, the edge "Wobbly!", and the miss tumble with Tofu's "oops" face.
- Zib's arrival, wave and "Yum! Thank you, Tofu!", and the tower fade-up into the next planet's crossfade and banner.
- The HUD never covers Tofu in landscape or portrait in the captured frames, and pause and settings panels fit at every viewport.
- The Change Pictures grid in portrait, and the custom hero drawn inside the striped balloon.
- No seams between ground tiles; the far layer tiles cleanly.
- Deuteranopia and protanopia: hearts, boxes and the magnet keep their shapes and the white stencils; nothing depends on red versus green.
