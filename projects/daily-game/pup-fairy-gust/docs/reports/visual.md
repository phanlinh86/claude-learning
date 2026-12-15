# Visual QA: Ziggy's Windy Wood, fairy-forest build (2026-12-15)

Report only. No game files were changed. I wrote only in `tests/visual/`, `tests/out/` and this file.

**How to run**
- `NODE_PATH=/opt/npm-tools/node_modules node tests/visual/capture.js` makes about 99 shots in about 5 minutes. To run only some parts, add `ONLY=screens,chapters,wind,page,motion,custom`.
- `NODE_PATH=/opt/npm-tools/node_modules node tests/visual/extra.js` is new. It covers:
  - the Score Card at 3 sizes
  - overflow of the How-to panel
  - Ziggy being covered by the game-over card
  - a simulated iPhone notch (left and right 47 px, bottom 21 px, passed to `Renderer.resize`)
  - a close-up of the night lamp

Neither script logged page errors.

**Where the shots go:** `tests/out/visual/`. That folder is gitignored, so run the scripts to get the shots again.
- Sizes: `desk` 1280×720, `phone` 844×390 at DPR 3 with touch, `ipadP` 1024×1366 at DPR 2 with touch, and `phoneUp` 390×844.
- Trial fixes I checked by injecting CSS: `x_fix_desk_how.png` and `x_fix_ipadP_over.png`.

## Summary
The fairy-forest reskin looks good and is safe for kids:
- Ziggy is coral with a dark outline, goggles and a golden propeller. She reads clearly in all four weather levels:
  - Sunny Glade
  - Rainy Hollow: rainbow and rain streaks
  - Windy Ridge: dandelion seeds and leaves
  - Snowy Moonwood: icicles, moon and snow
- The gems have soft halos. They stay readable over the dark pinwheel holes and at night.
- At night, obstacles get a warm rim. The stump, log, stone and toadstool stacks, the bluebells and the lanterns can all be read.
- The crossfade between levels is smooth (`page_*`). The banner (sun, cloud, swirl or snowflake, plus the name) is clear.
- The wind cues work together and are easy to understand:
  - the blinking HUD sign ("Lift!", "Push!", "Slow!", "Whoosh!"), which turns yellow while it blinks
  - the amber glow-cap lamps (warning), which turn cyan with an arrow during the gust
  - the big yellow arrow near Ziggy
  - the gems drifting with the wind
- Colour-blind checks (`cb_*`, deuteranopia and protanopia) pass for the gameplay signals:
  - The lamps go amber to blue, and the gust lamp also shows an arrow shape.
  - The three gem kinds have different shapes.
  - Batteries are shown by fill.
- The HUD stays inside the simulated notch (`x_phone_notch_play.png`).
- No overlay covers Ziggy during play. "Bonk!" and "+N" follow above her (`motion_bump`, `motion_gem`).
- Text fits on every screen at every size, except for the two P2 items below.
- Custom pictures work in every level (`custom_*`):
  - a round photo badge, with a propeller drawn by the game
  - acorn gems
  - a striped wall photo

## P1
None.

## P2

1. **On iPad portrait, the game-over card covers the napping Ziggy.**
   - Shots: `x_ipadP_over_scored.png`, `scr_ipadP_over.png`.
   - In portrait the card is centred and stacks the medal above the stats, so it is 884 px tall (y 241–1125). Ziggy lies on the floor at y≈985 under the card. The child never sees her nap.
   - Where: `game/css/style.css:349-352`. The portrait rule makes `.over-body` a column, and `.screen` centres the card.
   - Fix: append this to `style.css`:
     ```css
     @media (orientation:portrait) and (min-width:600px){
       #scrOver{align-items:flex-start;padding-top:max(3vh, calc(env(safe-area-inset-top) + 12px))}
       #scrOver .over-body{flex-direction:row}
       #scrOver .stats{text-align:left}
     }
     ```
   - Checked: the card is now y 41–712 (657 px tall) and Ziggy is visible below it (`x_fix_ipadP_over.png`).

2. **On a 1280×720 desktop, the How-to panel overflows and "OK, let's play!" is cut off.**
   - Shot: `scr_desk_how.png`.
   - The panel content is 740 px tall in a 692 px box. The OK button is half hidden and only shows if you scroll.
   - Where: `game/css/style.css:103-106` (`.how-grid`, `.how`, `.how p`) together with the `.panel` rule `max-height:94vh` at `:26`.
   - Fix: append this to `style.css`:
     ```css
     @media (min-aspect-ratio:1/1) and (min-height:431px) and (max-height:820px){
       #scrHow .how{padding:calc(var(--u)*.7) calc(var(--u)*1)}
       #scrHow .how-grid{gap:calc(var(--u)*.8)}
       #scrHow .how p{font-size:calc(var(--u)*1.42);line-height:1.28}
       #scrHow .panel{padding-top:calc(var(--u)*1.6);padding-bottom:calc(var(--u)*1.6)}
     }
     ```
   - Checked: the content is now 594 px tall in a 594 px box, with no scroll, and the whole button shows (`x_fix_desk_how.png`).

3. **The Change Pictures card still says "Factory wall".**
   - Shots: `scr_*_custom.png`, `custom_screen_3pics.png`.
   - This is a leftover from the fork, in a fairy forest.
   - Where: `game/js/assets.js:21`, `{ id: 'wall', name: 'Factory wall', kind: 'bg' }`.
   - Fix: change it to `name: 'Forest background'`. If space is tight, use `'Background'`. The `h3` is already set to ellipsis and nowrap at `style.css:154`.

4. **The puffball lift column is a hard-edged pale box.** At night it reads as a glitch.
   - Shots: `ch3_desk_t40.png` and `ch3_phone_t40.png`. There is a lighter rectangle at x 318–425 and y 200–465, with sharp vertical edges reaching up into the canopy. In daylight it is barely visible (`motion_vent.png`).
   - Where: `game/js/render.js:431-433`, `g.fillRect(x - 40, top, 80, o.steamH)`.
   - Fix: replace line 433 with three nested rounded columns, so the edges fade out. Do not use `ctx.filter`, because older iOS Safari does not support it.
     ```js
     g.fillStyle = gr;
     for (const [hw, al] of [[40, 0.35], [28, 0.45], [16, 0.55]]) {
       g.globalAlpha = al; g.beginPath();
       if (g.roundRect) g.roundRect(x - hw, top, hw * 2, o.steamH, hw); else g.rect(x - hw, top, hw * 2, o.steamH);
       g.fill();
     }
     g.globalAlpha = 1;
     ```
     Also lower the gradient's top stop. At line 432, change `'rgba(215,200,240,.5)'` to `'rgba(215,200,240,.55)'` and leave the `0` stop as it is, so the column fades out well below the canopy.

5. **On iPad portrait, the canvas HUD and wind sign sit about 700 px above the play area.**
   - Shots: `scr_ipadP_play.png`, `page_ipadP_0to1_mid.png`.
   - The battery pill, the score, the day bar and the "Lift!" sign all draw at the very top of the leafy band. Ziggy flies near y≈1150 css. A 4-year-old watching Ziggy will not see the wind sign. The yellow arrow near Ziggy partly makes up for this.
   - Where: `game/js/render.js:580`, `top = -this.oy + 12 + sf.t`.
   - Fix: hug the stage on tall screens with `const top = Math.max(-this.oy + 12 + sf.t, -Math.min(this.oy, 120) + 12);`. The DOM `#hud` (pause and mute) should follow it: in `Renderer.resize()`, set `document.getElementById('hud').style.top = Math.max(8, (this.oy - 120) * this.cssScale) + 'px'` when `this.portrait`. That is the "hug the canvas" behaviour the comment at `style.css:149` already promises. Today the `!important` rule at `style.css:379` overrides it, so change that rule to `top:max(var(--hud-top, 0px), calc(env(safe-area-inset-top) + 6px))!important` and set `--hud-top` from JS instead.

## P3
1. **The gust arrow lands on the "+N" text.**
   - Shot: `motion_gem.png`, 800–880 ms. During an up gust, the arrow at (Ziggy x+96, y−78) overlaps "+3" at (x+36, y−96).
   - Where: `render.js:567`.
   - Fix: change `(dir === 'up' || dir === 'down' ? 96 : 0)` to `130`.
2. **The "🔋 in N gems" hint still shows on the game-over screen, and it is hard to read.**
   - Shots: `scr_*_over.png`, `x_ipadP_over_scored.png`.
   - The hint is dark green `#2f6e3a` at 15 px on foliage. On iPad it shrinks to about 11 css px.
   - Where: `render.js:618-621`.
   - Fix:
     - Only draw it when `ZWW.debug.mode === 'playing'`. The simplest way is to add `&& w.phase === 'playing'` to the `if`.
     - Draw it inside a small pill: `pill(left - 8, top + 38, 150, 24)` before the text.
     - Set the size to 17.
3. **The night "nose lamp" is hard to make out.**
   - Shots: `x_desk_night_lamp.png`, `ch3_desk_t15.png`.
   - The darkness is 0.62. The lamp is just a lit hole with a warm glow at alpha `0.16*k`, so there is no visible lamp at the nose, even though the How-to promises one.
   - Where: `render.js:498`.
   - Fix:
     - Raise the glow alpha to `0.26*k`.
     - Add a dot at the nose: `glow(x + 46, y - 4, 22, '255,236,160', (0.6*k).toFixed(3))`, placed after line 498.
4. **Two Ziggys appear on the title screen.**
   - Shots: `scr_desk_title.png`, `scr_ipadP_title.png`.
   - The DOM `#titleIcon` sits on the canopy branch, and the canvas attract-mode Ziggy flies under the logo. On iPad portrait the icon floats in the empty leaf band.
   - Where: `index.html:35`.
   - Fix: hide it (`.title-icon{display:none}`), or keep it only when the height is 430 px or less, where the canvas Ziggy is hidden behind the buttons.
5. **In the deuteranopia and protanopia simulations, Ziggy's coral becomes olive-brown, close to the tree trunks.**
   - Shots: `cb_deutan_ch2_t25.png`, `cb_protan_warn.png`.
   - She stays readable because of her dark outline and goggles.
   - Optional fix: draw a 2 px cream rim under her sprite. Draw the sprite at an offset with `globalAlpha .5` and `filter`-free tinting, or add a `stroke="#fff6e6" stroke-width="3"` outer path in `pup_*.svg`.
6. **The level banner can sit over a hanging bluebell.**
   - Shot: `page_desk_2to3.png`.
   - The text is still readable because of its outline.
   - Where: `render.js:625`, `y = 170`.
   - Optional fix: set `y = 150`.
7. **Upright phone (`scr_phoneUp_upright_ready.png`):** after "Play anyway", the canvas HUD is tiny (batteries about 14 px) next to the 44 px DOM buttons. This is acceptable because the rotate card asks for landscape first. If you want a fix, cap the HUD scale with `Math.max(1, 0.9 / this.cssScale * 0.5)` in `_hud`.
8. **Custom wall:** the glow-cap lamps disappear on a custom wall, because the decor sits on the default tile. This is known from the fork. The HUD sign and the arrow still show the wind (`custom_play_ch0.png`).

## Checked and OK
- **Every screen at 3 sizes** (`scr_*`):
  - title, How-to, Settings, Change Pictures, ready, play, pause, game over
  - the Score Card modal (`x_*_scorecard.png`)
  - the rotate card
- **The Pause card** never covers Ziggy.
- **The game-over card** is pushed to the right in landscape.
- **The crossfade halfway through** (`page_*_mid.png`): two weathers mixed, the banner readable, and the HUD on top.
- **Gust warning and gust in all 4 directions**, on desk and phone, by day and at night (`wind_*`): the lamps blink amber and then glow cyan with an arrow, the HUD sign changes, and the gems drift.
- **Flap sheet:** the squash and the propeller blur read well. The flat white ring is the puff.
- **Bump sheet:** "Bonk!" follows above her, she flickers, and the battery empties.
- **Catch sheet:** a sparkle burst, "+N" merging, and the gem flying to the score.
- **Phone notch:** the batteries start right of the 47 px inset, and pause and mute sit inside the right inset.
