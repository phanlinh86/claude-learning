# Visual QA: Pim's Leaf Factory (2026-12-17)

Captured with `node tests/visual/capture.js [screens shifts trans count fall bonk grow miss over read cvd custom]`
(Playwright + local Chromium, `--allow-file-access-from-files`, frozen clock stepped by hand). The contact sheets and `metrics.json` go to
`tests/visual/out/` (gitignored). Sizes: desktop 1280×720, iPhone landscape 844×390 (touch, DPR 3), iPhone portrait 390×844 (touch, DPR 3), and iPad 1024×768 (touch, DPR 2).
The key images are copied to `docs/art/qa_*.png`. There were no page errors at any size.

**Overall:** it looks polished. The art is consistent and every screen fits at every size, with no off-screen buttons and no panel that needs scrolling except How to Play on desktop/phone-L. Night Shift reads very well: the leaf/wall contrast is 3.3–5.2:1 and the glow works.
The weak spots are:
- things that compete with the falling leaf: breeze leaves, the count-in banner, and the leaf's grey halo;
- overlaps during the shift change;
- portrait-phone placement of Pim and the floating texts.

Line numbers refer to `game/js/render.js` unless another file is named.

---

## P1 (fix before shipping)

### P1-1 Sunset breeze leaves look exactly like the game's leaves
*Image: `docs/art/qa_breeze_leaves.png`, `qa_fall_composite.png` (sunset)*
On Sunset Shift, 9 mint "tin leaves" drift across the play area. They use the same sprite and colour as the leaves the child must tap. The front ones are 24–30 px at alpha 0.6–0.8; a real leaf is about 32 px of art inside its 44 px box. In the screenshots, 3–5 breeze leaves sit right next to the real leaves and the pads, so a 3–6-year-old cannot tell which one to follow.
**Fix in `game/js/weather.js:56-57`:**
- back emitter: `size: [9, 13]`, `alpha: [0.30, 0.45]`, `count: 6`.
- front emitter: **delete it.** Front-layer leaves cross the pads.
- Optionally give breeze leaves their own look, for example `sprite: 'mote'` plus a few leaves tinted silver `#c9d2dc` (needs a `color` path for sprites in `drawParticles`, line 459). The point is that only the game leaves are mint.

### P1-2 The count-in banner hides the first leaf of every shift
*Images: `docs/art/qa_banner_hides_first_leaf.png` (phone portrait, frames +0.00…+0.90 s) and `qa_fall_composite.png` (dawn/noon paths go straight through the banner)*
`readyBeats = 5` gives a 2.9 s count-in, and the first leaf is puffed during it. The banner is drawn after the leaves (line 409) and sits just under Bolt's chute (line 836), so it covers:
- Bolt's puff, the main "on the beat" cue;
- the first 35–45 % of the fall: 0.9 s of 2.14 s on phone portrait.

The leaf only shows up in the bottom half, and the child often misses the first leaf of each shift. In the capture runs with no bot, all four shifts show "Oops" at Go.
**Fix (render.js, `draw()`, line 409):** draw the leaves in flight on top of the banner:
```js
if (mode !== 'title') { this.drawHud(g, w); this.drawBanner(g); this.drawCount(g);
  if (this.banner) { g.setTransform(px, 0, 0, px, shx, shy); this.drawCoins(g, w, false); g.setTransform(px, 0, 0, px, 0, 0); } }
```
Also lower the banner fill alpha from `'d9'` (0.85) to `'b3'` (0.70) at line 838, so Bolt's puff shows through.

---

## P2 (should fix)

### P2-1 The leaf's grey halo disc looks like a dirty coin, and a dark hole at night
*Images: `qa_breeze_leaves.png`, `qa_portrait_night_grow_text.png`*
Line 535 draws a hard-edged flat disc, `rgba(20,30,50,.28)` with r = 0.5·s, behind every leaf. On day walls it reads as a grey badge. On the indigo night wall it is a dark hole inside the green glow.
The halo is still needed. The mint leaf `#5fd08a` has almost the same luminance as the day walls: measured contrast along real paths is 1.00–1.22:1 on dawn, noon and sunset (`metrics.json → read_*`). In greyscale the leaf is visible only because of the halo (`qa_colourblind.png`).
**Fix (line 535):** use a soft radial gradient in the shift's dark colour, and no halo at night:
```js
if (glow < 0.5) { const info = TOD_INFO[(this.world.tod||0)%4], r = s*0.62;
  const hg = g.createRadialGradient(x, y+1, s*0.18, x, y+1, r);
  hg.addColorStop(0, info.dark + '66'); hg.addColorStop(0.7, info.dark + '33'); hg.addColorStop(1, info.dark + '00');
  g.fillStyle = hg; g.beginPath(); g.arc(x, y+1, r, 0, TAU); g.fill(); }
```
Cache it per shift the same way `_glowSprite` is cached (perf). Also add a light rim so the leaf reads in greyscale: in `drawCoin`, draw the leaf sprite twice, the first time at `s*1.12` with `globalCompositeOperation` left alone and `filter: brightness(3)` baked once into a cached "rim" sprite at alpha 0.55. The simpler option is to re-export `leaf.svg` with a 3 px white outer stroke (`#ffffff`, opacity 0.8) outside the dark outline.

### P2-2 Shift change: the clock is drawn under "Shift complete!" and "Spark bonus"
*Image: `qa_shift_change_d1280.png` (frames c0.8–c2.1)*
The texts sit at `VH*0.3` and `VH*0.3+52` (line 316–317). The clock centre is `bolt.y+bolt.h+R+18` (line 713). On 960×540 they overlap by about 50 px, and the clock hands run through the words.
**Fix (line 713):** `cy = this.VH*0.3 + 52 + 26 + R` and `R = Math.min(56, (L.pads[0][1] - L.top)*0.24)`. On 960×540 the clock then spans y 244–356, which clears the pad tops at about 380.
**Also on portrait** (`qa_shift_change_phoneP.png`), "Shift complete!" (y 364) is drawn over Bolt. Fix at lines 316–317: `const ty = Math.max(this.VH*0.3, L.bolt.y + L.bolt.h + 40)`. Use `ty` and `ty + 52` for the two texts, and base the clock on `ty`.

### P2-3 Shift change: Pim's lift rises straight through Bolt and the HUD
*Images: `qa_shift_change_d1280.png` c1.6–1.8, `qa_shift_change_phoneP.png` c1.6–2.1*
Pim usually ends the shift on the middle lane, so his lift goes up at x = pad[1] + pimDx. That x is inside Bolt's body: Pim's face is drawn over Bolt's screen, and then he exits through the beam and the HUD plate.
**Fix (drawPim, lines 649–653):** while the lift moves, also slide him sideways to a free column.
```js
const sideX = this.VW - L.ins.right - zs*0.75;                 // right wall, outside Bolt and the HUD plate
// rise:   x = lerp(x, sideX, easeInOut(clamp((this.time - this._clearAt - 0.6)/0.5, 0, 1)));
// arrive: x = lerp(sideX, x, easeInOut(clamp((this.time - this._arriveAt)/1.0, 0, 1)));
```
The rise then goes up the right edge, where the pause/mute buttons are 72 px wide, so Pim passes under them. Also draw Pim *before* `drawBolt` while `liftY != null`. Swap the two calls at lines 400–401 when `this._clearAt != null || this._arriveAt != null`.

### P2-4 Phone portrait: Pim stands on his pad, worse as he grows
*Images: `qa_portrait_night_grow_text.png`, `tests/visual/out/grow_phoneP.png`*
`pimDx = 0.095·box.w` is 51 px on the 560-wide portrait canvas. Pim is `zs = 92` px. His body's left edge overlaps the pad top by 46 px at ×1 and 67 px at ×4, while the pad is 102 px wide (`metrics.grow_phoneP`). The landing spot and the approach ring are half hidden behind Pim. Desktop overlap is 12–31 px, which is fine.
**Fix:**
- computeLayout, line 126: `pimDx: Math.max((G.pimDx||0.095)*box.w, padW*0.42 + zs*0.30)`.
- pimXY, line 627: `+ L.pimDx + (sc - 1)*L.zs*0.30`.

On portrait the overlap becomes about 15 px at ×1 and about 23 px at ×4; the right lane is clamped by the existing right-edge clamp.

### P2-5 "Pim grew! ×N" pops where Pim *was*, not where he is
*Image: `qa_portrait_night_grow_text.png` (text over the left pad, Pim at the right)*
The grow event reads `this._zxy` from the last frame (line 308), which is before Pim glides to the pad he just bonked. Logged: hit on lane 2 (x 431), "Pim grew" at x 180.
**Fix:** at line 309, push `{ …, follow: true }`. In `drawTexts` (line 766), when `t.follow && this._zxy`, use `x = this._zxy[0]` and `y = this._zxy[1] - L.zs*(1.2 + 0.15*(this.world.pim.size-1))`. Do the same for "shrink…" (line 312).

### P2-6 Judgement words land on top of the touch tap chips
*Image: `qa_ipad_shifts_chips.png` (noon: "Perfect! +200" over the middle chip). Phone portrait and landscape are the same.*
Both use the deck under the pad: chips at `deck+10` (line 475), text at `deck+26·gs` (line 325), during shifts 1–2 on touch devices.
**Fix (`drawLaneHints`, line 478):** fade each chip while a deck word is up on its lane. Store `lane` on the deck texts (lines 295/301: `lane: e.lane`), then use:
```js
const busy = this.texts.find(t => t.deck && t.lane === i); g.globalAlpha = (0.5 + 0.3*this.beatPulse) * (busy ? 0.15 : 1);
```

### P2-7 A missed leaf often skids into Pim and is hidden behind him
*Image: `qa_miss.png`: dawn, noon, sunset and night all show the leaf going right, under Pim's feet*
Pim always stands to the right of his pad, and the skid direction is a coin flip (`world.js:502`). Landed leaves are drawn before Pim (line 398), so half the "oops" animations happen behind him.
**Fix (`world.js:502`):** `var sgn = -1;` (always skid away from Pim, to the left). The existing out-of-box flip on the next line keeps lane 0 safe. If a coin flip is wanted, use `r1 < 0.8 ? -1 : 1`.

### P2-8 Game over: the sleepy "z z z" are tiny and pale
*Image: `tests/visual/out/over_phoneL.png`*
Sizes are 16 / 21 / 26 logical px × √gs. That is 12–19 CSS px on phones, in `#fff6c2` on light walls, and they read as dust.
**Fix (line 353):** `size: Math.round((22 + 7*this._deadPuffs) * Math.sqrt(gs) * this._txtK())`, `color: '#ffffff'`, and start them 0.4 s earlier (`0.3 + 0.35*n`) so all three show before the panel appears at +1.6 s.

### P2-9 Phone portrait: the floor tile repeats its yellow safety stripe
*Image: `tests/visual/out/shift_phoneP_sunset.png` (second stripe about 70 px above the bottom)*
The floor is about 240 logical px deep on portrait, and line 250 tiles the 192-px floor strip vertically, stripe included.
**Fix (line 250):** draw the strip once at `L.deck`. Below `L.deck + 190`, tile only the stripe-free part of the SVG with `g.drawImage(fl, 0, 48, 512, 144, x, y, w, h*0.75)` in a copy of `_strip`, or fill with `info.deck` plus a 0.06-alpha diamond pattern.

---

## P3 (polish)

1. **Sway reads weakly on Dawn and Noon** (`qa_fall_composite.png`). Measured sway is 46–50 px on a 263-px pad spacing (0.35–0.38 of half-spacing), so the path looks like a straight slide down a ramp. Sunset at 84 px reads as a real flutter. Suggest `sway` 0.075 for dawn and 0.08 for noon (world.js LEVELS); it still never enters the wrong column in the last third (measured 0–1 %).
2. **Phone portrait HUD text** (`metrics.hud_phoneP`):
   - banner hint 12.5 CSS px and "shrink…" 12.5 px are under 14 px. Change line 846 `(narrow ? 15 : 18)` to `(narrow ? 17 : 18)` and line 312 size `18` to `Math.round(20*this._txtK())`.
   - The combo line is 13.9 px, which is fine.
   - Size pips are 2.8 CSS px in radius. At line 697 use radius `4*this._hudK` and spacing `11*this._hudK`.
3. **The portrait HUD plate covers most of the left window** (`qa_portrait_night_grow_text.png`). Push the windows below the HUD on portrait, at line 125: `y: Math.round(top + 6 + (portrait ? 36*this._hudK : 0))`.
4. **The size pips over Pim** (two mint dots) read as antennae or eyes at ×2. Draw them as tiny white-outlined stars, or move them into the HUD badge only.
5. **Night:** the stars (back layer) also drift over the wall below the windows, which reads as stars indoors. Keep `star` particles above `L.win[0].y + L.win[0].h`, or switch them to `firefly`.
6. **Custom Bolt** (`qa_custom_phoneP.png`): a custom picture is drawn at about 45 % of Bolt's normal size, with a 28-px chute floating below it. Fit box line 608: `B.s*1.0, B.h*1.0`, and join the chute to the picture's bottom edge (`B.y + 128*B.k - 2`).
7. **Colour-blind check** (`qa_colourblind.png`): under deuteranopia and protanopia the mint leaf and the coral pads both turn khaki, so a leaf resting on a pad merges with it. The P2-1 white rim fixes this. Golden-leaf vs normal-leaf contrast is fine in greyscale.
8. **Title screen on phone portrait:** the demo Pim and pads sit under the menu buttons. That is fine, but the "Best score" pill overlaps the demo's flying leaf. Harmless.

## Not checked by eye
Real iPhone/iPad Safari rendering (fonts fall back to system-ui), 120 Hz smoothness, and how the 12.5 px texts look on a real Retina screen.
