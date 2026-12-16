# Visual QA / art direction — Mango's Firefly Match (2026-12-16)

Captured with `node tests/visual/capture.js` (92 images into `tests/visual/out/`, gitignored; sections
`screens, tod, glimpse, clear, motion, custom, cb`, 0 page errors). Sizes: desk 1280×720, iPhone landscape
844×390 @3x touch, iPad portrait 1024×1366 @2x touch. Every image was looked at. Line numbers are for
`game/js/render.js` unless another file is named.

## Summary
The day board looks good: clean orchid card backs on a warm bench, saturated apples with distinct motifs,
a charming Lulu and Mango, readable HUD, a pretty stream. At night **every card can still be found and tapped**
(the moonlit outlines work, and the card backs measure about (52,51,102) against the bench at about (78,98,123)), and
nothing is scary. The weak spots are the **firefly glimpse** (the core of the twist and hard to read), a muddy
grey **sunset**, a dull night sky, a few HUD/banner collisions and the **iPad portrait** layout.

## P1 — must fix

### P1-1 The firefly glimpse is unreadable: the apple mixes with the card-back emblem
`glimpse_desk_l1_zoom.png`, `glimpse_iphone_l3_zoom.png`, `glimpse_desk_l3.png`.
The glimpsed apple is drawn at 0.62 alpha on top of the card back, which already shows the monstera leaf and the
little golden apple. The honeycomb-orange apple becomes an orange-green blur over the leaf. The green clover
and check apples almost disappear into the green leaf. The 0.45 `#fff1a0` wash over purple turns mauve, not
"glowing". A 4-year-old cannot tell which apple it is, and the game counts this as "seen" (a costly miss later).
**Fix** (lines 527–533): first open a soft light "window" that hides the emblem, then draw the apple almost opaque.
```js
if (!face && c.glimpse > 0.01 && c.state === 'down') {
  const gl = clamp(c.glimpse, 0, 1), r = Math.min(cw, ch) * 0.12;
  g.save(); g.translate(x, y - liftPx);
  g.globalAlpha = 0.9 * gl; g.fillStyle = CARD.panel;               // #fff0dc window over the emblem
  rr(g, -cw / 2 + 6, -ch / 2 + 6, cw - 12, ch - 12, r); g.fill();
  g.globalAlpha = 0.8 * gl; g.lineWidth = 3; g.strokeStyle = CARD.glimpse;   // #fff1a0 glowing rim
  rr(g, -cw / 2 + 4, -ch / 2 + 4, cw - 8, ch - 8, r); g.stroke();
  g.globalAlpha = 1;
  this._gemOnCard(c.kind, gs * 0.82, 0.92 * gl);
  g.restore();
}
```
(Keep the "peek" feel through the timing: it fades in over 0.25 s and out over 0.35 s.)

## P2 — should fix

### P2-1 The sunset is a muddy grey, not golden
`tod_desk_0spring_sunset.png`, `tod_desk_1summer_sunset.png`, `tod_iphone_*_sunset.png`. At sun01 ≈ 0.6 the
orange wash (0.16 max, peak at 0.62) lands on top of the navy night layer (dark ≈ 0.2). The result is grey: the sky
pixel goes from (189,220,228) in the morning to (161,171,175) at sunset. There is no golden hour.
**Fix:** line 650 `const warm = clamp(1 - Math.abs(s - 0.5) / 0.22, 0, 1) * 0.22;` puts the gold before the
navy ramp, and use colour `'#ff9a4a'` at line 651. Line 659: tint the night layer violet while it is
light, so dusk reads as purple and not grey:
```js
const kk = clamp(d / 0.62, 0, 1);
mg.fillStyle = 'rgba(' + Math.round(lerp(64, 10, kk)) + ',' + Math.round(lerp(30, 22, kk)) + ',' + Math.round(lerp(96, 58, kk)) + ',' + d.toFixed(3) + ')';
```

### P2-2 Night is "foggy" rather than magical: no moon or stars in the sky
`tod_desk_*_night.png`, `tod_iphone_3winter_night.png`. The navy layer simply dims the daytime sky. The
"smiling moon" from REQUIREMENT.md never appears in the scene (only in the HUD), so night reads as overcast.
**Fix:** in `_night` after the mask blit (after line 681), when `k = d/0.62 > 0.05`, draw (in logical coords) a
smiling moon at `(820, 40)`, r 22, fill `#fff6c8` at alpha `0.9*k`, with a 60 px glow `_glowSprite()` at
alpha `0.35*k`. Add 18 star dots (r 1.5–2.5, `#fffbe0`, alpha `k*(0.5+0.5*sin(t*2+i))`) at fixed
pseudo-random positions in y 8–70 (the canopy fringe) and in the wall openings y 100–280, x outside the bench rect.
Keep them behind the HUD (the HUD is drawn later).

### P2-3 Clear banner: the title text spills outside its panel
`clear_desk_a.png`, `clear_iphone_a.png`. "Blossom Season done!" at 56 px is about 650 logical px wide, but
the panel is a fixed 520 (line 812). The same happens with "Falling Leaves done!".
**Fix** lines 810–812: set `g.font` like `_text` does, then
`const bw = Math.max(520, g.measureText(b.text).width + 80);` and draw `rr(g, 540 - bw / 2, y - 50, bw, b.sub ? 128 : 96, 30)`.
Also raise the panel alpha (`al * 0.95`). The last flyers and the "+10" show through it (P3-1).

### P2-4 The "+Ns" time pop collides with the seconds label when the bar is full
`custom_iphone_match.png` ("+2s220s"), `clear_desk_a.png` ("+1s" against "145s").
Line 777 puts the pop at `gx + (gw-4)*k − 4`, which is right under the "220s" label at full time.
**Fix:** `t.x = Math.min(gx + gw - 40, gx + Math.max(40, (gw - 4) * k) - 4) - 44 * (t.slot || 0);`

### P2-5 Sun→moon icon: the crescent "bite" shows as a bright cream blob
`tod_*_night.png` (zoom of the HUD). Line 758 paints the bite with opaque `rgba(255,247,230,1)`, but the pill is
0.88 alpha over a darkened scene, so the bite is lighter than the pill. It also sticks out of the moon toward the
gauge, so the moon looks like a yellow ball with a white ball on it.
**Fix:** build the moon once in a 32×32 offscreen canvas. Fill the disc `#fff2a6` and stroke `#b09a2e`. Then
use `globalCompositeOperation = 'destination-out'` to cut the bite circle (offset (+7,−4), r 10). Then draw the face.
Blit it at `(sx0−16, sy0−16)` with alpha `mo`. Make the bite smaller as well (r 9, offset (+8,−5)) so the
smiling face (lines 759–760) stays on the lit part.

### P2-6 iPad portrait: about 40 % of the screen is a flat leaf-pattern band, with the game squeezed in the middle
`scr_ipadP_title.png`, `scr_ipadP_playing.png`, `tod_ipadP_2autumn_night.png`, `scr_ipadP_pause.png`.
`resize()` line 58 puts the stage at 62 % of the spare height, so there are about 490 css px of `_bandTop` (flat
`#2f6a3f→#4f8f4c` with ellipses) above it. The HTML pause and sound buttons sit at the very top, about 600 px away
from the canvas HUD. On the title screen, the title frog icon floats alone in that band.
**Fix:**
1. line 58: `(this.VH - LH) * (H > W ? 0.4 : 0.5)`. The stream band below (`_bandBottom`) is prettier than the
   top band, so give it more of the spare height.
2. `_bandTop` (lines 311–319): make it a canopy, not wallpaper. Use a vertical gradient `#cfe6c8` (top) → `#4f8f4c`
   (bottom) and three rows of hanging vines (stroke `#3e7a3a`, lineWidth 3, length 40–120 px, every 90 px)
   ending in 2-leaf clusters (`#5aa83a`).
3. `game/css/style.css:377`: on portrait screens, set `#hud` top from JS. In `resize()`, set
   `document.getElementById('hud').style.setProperty('top', Math.max(6 + insetTop, (this.oy - 86 + 6) * this.cssScale) + 'px', 'important')`
   so the buttons sit on the same row as the canvas HUD pills.

### P2-7 Mango covers too much of the apple on small (6×4 / 5×4) cards
`tod_desk_3winter_night.png`, `tod_iphone_3winter_night.png`, `motion_miss.png` frames 0–3.
At 0.62 scale Mango is about 52 px wide on a 105 px card (about 40 px on the 6×4 Misty cards). Sitting on the card's
bottom corner, his head overlaps the lower third of the apple. At 0.45 alpha he is a ghost but still muddies the motif.
**Fix:** line 601 `const tgtS = onBoard ? clamp(Math.min(...w.cards.map(c => c.w)) / 170, 0.45, 0.62) : 1;`
(cache the min card width per level). Line 606 `const tgt = over ? 0.32 : 1;`. The `over` test (line 605)
should also check the card's lower half: `Math.abs(y - c.cy) < c.h * 0.5 + 14`.

## P3 — polish

- **P3-1 Clear banner over live action** (`clear_desk_a.png`). The last two apples are still flying and the "+10"
  and Mango are under the banner panel. Delay the banner by 0.5 s (`banner.t = -0.5`, with alpha 0 while t < 0) or
  set `y = 210`. Fade the empty bench to 0.6 alpha during `phase === 'clear'`: it is a big empty cream slab.
- **P3-2 Season dots touch the bench rim** (all `tod_*` images: the pink/blue dot sits on the bench's top border).
  Line 772: `gy + gh + 9` and radii `5.5 / 4`.
- **P3-3 Flying apples are small and low-contrast over the card backs** (`motion_match.png` frames 6–13: a green
  apple at 0.55 scale over green emblems). Line 549: `sc = 1 - 0.3 * k`. In `_flyers`, draw `_glowSprite()` at
  alpha 0.5 and 48 px behind each flyer.
- **P3-4 Apple counter counts before the apples land** (`motion_match.png` frame 2 already shows ×2). Line 215
  copies `w.apples` at once. Increment `dispApples` on the `appleLand` event in `onEvents` instead (the
  `comboPop` hop is already there).
- **P3-5 Similar motif families** (`cb_desk_day.png`). The motifs keep all 12 apples apart in greyscale and in
  deuteranopia/protanopia (good). But two pairs are the same *kind* of pattern: `round` polka dots vs `octagon`
  speckles, and `triangle` zigzag band vs `diamond` diamond band. For 3–4-year-olds, make the speckles small leaves or
  stripes (`tools/art-characters/gen.py`, apple_octagon) and the zigzag full-height vertical stripes (apple_triangle).
- **P3-6 Title screen: the attract-mode board shows through the menu** (`scr_desk_title.png`). Face-up apples sit
  behind "Play" and the buttons. Add a soft panel behind the menu group (`#scrTitle .menu{background:rgba(255,250,240,.55);border-radius:28px;padding:14px}`)
  or dim the canvas 15 % on the title.
- **P3-7 iPad portrait game over hides the napping Mango and Lulu** (`scr_ipadP_over.png`). The centred panel
  covers the whole stage. On `(orientation:portrait)`, align `#scrOver` to the bottom
  (`justify-content:flex-end`) or shrink the panel to `max-height:55dvh`, so the nap shows above it. Landscape
  already does this well (the panel sits on the right and the sleepers stay visible: `scr_desk_over.png`,
  `scr_iphone_over.png`).
- **P3-8 Butterflies stay out at night** in spring (`tod_desk_0spring_night.png`). In `weather.js`, fade butterfly
  alpha by `1 − dark/0.62` (the ambient fireflies take over).

## What works (keep)
- Night readability: the moonlit outlines (`rgba(255,236,170,0.4·k)`, lines 684–689) plus the 0.62 cap keep every
  face-down card findable and tappable on all three sizes. Face-up cards glow warm in their light holes. It is
  calm and never scary.
- HUD legibility at every size. Safe areas are respected (`style.css:377`, the HUD pill uses `safe.l`). The
  "Remember the apples!" ribbon sits on the stream and never covers a card.
- Composition: the branch perch with the leaf pad, Lulu with her basket under it, the stream along the bottom, and
  the bench hugging the grid in every season. In the landscape game over, the panel sits beside the sleeping pair.
- Custom pictures: the round hero, the custom apple pair and the custom wall all render correctly, day and night
  (`custom_*`). The custom wall replaces the canopy, as expected.
- Motion: the hop arc is clean over 10 frames (`motion_hop.png`), the apples tumble on a real arc into the basket
  and Lulu reacts (`motion_match.png`), and the miss wiggle has a soft red "no" tint (`motion_miss.png`).
