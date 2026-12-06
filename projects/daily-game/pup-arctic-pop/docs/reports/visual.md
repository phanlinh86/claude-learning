# Visual QA — Sprocket's Aurora Pop (shield build), 2026-12-06

Report only: nothing in `game/` was changed. Capture script: `tests/visual/qa_shield.js` (sections `screens seasons trans motion read cb haze custom`).
Raw captures are in `tests/out/visual/v2_*.png` (gitignored). The key sheets are copied to `docs/reports/img/`.
Viewports: 1280×720 (DPR 1), 844×390 and 390×844 (DPR 2, touch, isMobile), plus 960×540 for the motion and readability sheets. No page or console errors.

**Summary:** 1 P1, 7 P2, 9 P3. Every screen renders at all three sizes. The season crossfade (about 1 s) is smooth and the banner stays clear of Sprocket.
The shield pop-in (easeOutBack), the jump arc, the ball spin and the landing squash all read well. Custom pictures work in every slot.
The main problems are the snowball (the only hazard): it is small and low-contrast, and it is drawn smaller than its hit circle. Popups stack on top of each other. The winter aurora ribbon and the summer sun sit inside the play band.

---

## P1

### 1. The snowball is drawn smaller than its hit circle and is the lowest-contrast object on 3 of 4 skies
- Screenshots: `img/v2_snowball_readability.png` (spring frame + 4×4 zoom of every sky) and `tests/out/visual/v2_read_sheet.png`.
- `render.js:31` `PEB = 40`. The body path in `snowball.svg` spans x 8.6–48.6 of the 56 viewBox, so the visible ball is **28.6 px wide (r ≈ 14.3)**. `world.js:148` `snowballR: 18` gives a 36 px hit circle.
  The ball looks 25 % smaller than the thing that bonks you, so a bonk can look like it came from empty air.
- Fill vs. sky contrast measured on the screenshots (WCAG ratio): spring **1.20 / 1.59 / 1.08**, summer **1.36 / 1.51 / 1.89**, autumn **1.45 / 1.51 / 2.05**, winter 9.9–13.4.
  On pale skies only the 2 px outline (`#6d86a8`, stroke 2.8 viewBox units ≈ 2.0 px drawn) separates it from the clouds. Look at the spring cloud in the top-left cell of the zoom.
- **Fix**
  - `render.js:31` → `PEB = 50` (body ≈ 35.7 px, r ≈ 17.9, matching the hit radius 18). Visual only.
  - `tools/art-characters/gen.js` `snowball()` outline: stroke `#6d86a8` → **`#4f6a90`**, width 2.8 → **3.6**. Regenerate `snowball.svg` and `snowball_2.svg`.
  - `render.js:759` halo: `ga * 0.35` → **`ga * 0.55`**, colour `rgba(50,80,130,0.5)` → **`rgba(40,64,110,0.55)`**, scale `27` → **`32`** (it must grow with PEB).
  - Check after the change that a landed snowball still sits on the floor: `_landY` = 472, so with r 17.9 the bottom is at about 490.

## P2

### 2. The winter aurora haze ribbon runs through the ×2 pop band, with a hard bright edge
- Screenshots: `img/v2_winter_haze_on_off.png` (left with haze, right with haze removed), `tests/out/visual/v2_haze_winter_svg.png`, `v2_season3_iphP.png`.
- The haze strip is drawn at y 140 (`render.js:425`). In `tools/art-environment/gen.js` `hazeWinter()` the ribbon centre is `yc = 96 ± 39`, so in the scene it lies at **y 197–275**: behind the high bubbles and Sprocket's jump apex.
  Its average brightness is moderate (rows y 180–260 gain only +7…+11 per RGB channel). What makes it busy is the 2.4 px `#c8ffe0` edge line and the 9 px `#6ef0b0` line: they draw a sharp wavy stroke right behind bubbles and snowballs.
  On top of that, `far.svg` adds its own outlined wavy hills at y 330–470, so the play band ends up with three stripe layers.
  In portrait the brightest sky curtain also lands at Sprocket's head height.
- **Fix** in `hazeWinter()`:
  - `yc` base `96` → **`40`** (ribbon at scene y ≈ 141–219, above the ×2 tier line at 240).
  - Edge line opacity `0.16` → **`0.06`**; `#6ef0b0` line opacity `0.14` → **`0.08`**.
  - Group `<g opacity="0.8">` → **`0.55`**.
  - Regenerate `zones/winter/haze.svg`.
  - Alternative with no art change: at `render.js:425`, multiply `a` by `b === 3 ? 0.55 : 1`.

### 3. The summer midnight sun looks like a giant bubble in the play band
- Screenshots: `tests/out/visual/v2_read_z1_d960.png` (sun at 700,404 next to a shielded Sprocket), `v2_season1_d1280.png`, `v2_trans_iphP.png` (portrait: the sun sits next to the vents).
- `gen.js:135–136` draws a 38 px disc with an outline stroke (`#f2c070`, 2.4, opacity 0.45) plus a **white curved highlight arc** (`#ffffff`, 4 px, opacity 0.7). That is exactly the bubble-film recipe, and it sits at y 404, in the ×1 band where real bubbles rise.
  It also breaks DESIGN §4.2 ("nothing that looks like a bubble").
- **Fix**
  - Delete the highlight arc (line 136).
  - Delete the outline circle (second half of line 135).
  - `sy` 404 → **430** and core r 38 → **46**, so the lower third hides behind the sea strip and it reads as a setting sun.
  - Regenerate `zones/summer/sky.svg`.

### 4. Popups pile on top of each other and on Sprocket
- Screenshot: `img/v2_popup_overlap.png`. Top: jump-chain frames 800–1150 ms, where "Chain ×3!" lands on "+20 / High pop ×2" and "Chain ×2!" touches "Sky pop! ×3 / +50". Bottom: autumn, where "Chain ×3!" overprints a "+30".
  Also in `v2_season3_iphP.png` ("Chain ³×3!"), `v2_season2_iphL.png` and `v2_m_jump.png` at 1450–1500 ms, where Sprocket falls into "Chain ×3!".
- `render.js:585` `freeY()` only treats texts closer than **70 px** in x as colliding. "Chain ×3!" at size 33 is about 170 px wide and "+40 / Sky pop" about 110 px.
  The popups are placed beside Sprocket at pop time, but he keeps moving through them.
- **Fix**
  - `freeY`: use the real half-widths. Store `t.w = ctx.measureText(text).width` when pushing a text (font `900 ${size}px`). Collide when `Math.abs(t.x - px) < (t.w + w) / 2 + 8`, where `w` is the new text's width (pass it as a 4th argument), and step `py += 30` → `py += h`.
  - `render.js:858` (`drawTexts`): if a text box overlaps Sprocket's box (`|t.x − s.x| < t.w/2 + 36` and `|t.y − (s.y−10)| < 50`), draw it at `globalAlpha × 0.35`.

### 5. Sprocket blinks after a shield save, which reads as "hurt"
- Screenshot: `img/v2_shield_pop_and_hud.png`. Top sheet, 480–840 ms: Sprocket is greyed out at 0.5 alpha in alternate frames.
- `render.js:773` blinks on any `invuln > 0`. DESIGN §5.1 says the shield pop gives "invuln 1.0 s (no blink needed; renderer shows the pop)".
- **Fix:** `const blink = s.invuln > 0 && !(w.shield && w.shield.hit > 0) && w.state !== 'dead' && …` (`shield.hit` counts 0→1 s after a save, `world.js:418`).

### 6. The shield film's white highlight sweeps across Sprocket's face
- Screenshots: `v2_play_shield_d1280.png` (highlight across his legs and scarf) and `v2_m_shield_pop.png` (frames 0–360 ms, across his face).
- `render.js:732` `g.rotate(this.time * 0.6)` turns the whole bubble sprite, so the big highlight arc passes over his eyes every ~10 s. The film is drawn at alpha 0.95 (line 730) *after* Sprocket.
- **Fix:** replace it with a gentle sway, `g.rotate(0.12 * Math.sin(this.time * 0.8))`, which keeps the highlight at the top-left of the film, above his head. Then set `g.globalAlpha = 0.95` → **`0.8`**.

### 7. The HUD shield meter's "shield on" state is weak
- Screenshot: `img/v2_shield_pop_and_hud.png`, bottom left: rows 1 and 3 are shield on (6/10), row 2 is off (0/10).
- `render.js:898`: the "on" cue is a thin white ring (r 21, width 2.5) whose alpha pulses down to **0.2**. Its outer edge reaches r 22.25, touching the edge of the 46 px pill (r 23).
  Off and on differ only by that ring and the icon alpha (0.75 vs 1). A 4-year-old can't tell whether Sprocket is protected.
- **Fix** in the shield block, `render.js:893–901`:
  - When `sh.on`, first fill a disc at the centre `(rx+29, 35)`, r **18**, with `rgba(127,232,255,0.45)`.
  - Ring: r 21 → **19**, `lineWidth` 2.5 → **3**, alpha `0.6 + 0.4*sin` → **`0.8 + 0.2*sin`**.
  - Icon scale `mp` × **1.15** while on.
  - When off: icon alpha 0.75 → **0.55**; track `rgba(255,255,255,0.25)` → **0.3** (line 896).

### 8. Snowballs start their fall hidden behind the HUD score and streak pill
- Screenshot: `tests/out/visual/v2_hud_fall.png` (section `hudfall`). A snowball aimed at Sprocket at x 480: at 400–700 ms (y −3 … 32) it is covered by the score digits, and from y ≈ 45 to 70 by the streak pill.
  This is the old open P3 #19 from the sister game, still present.
- Falling is slow at the top (y −30 → 32 in 0.7 s), so the ball is hidden or half-hidden for about 0.6–0.9 s of its ≥1.3 s fall. During that time the floor ring and the head chevron are the only cue.
- **Fix:** after `this.hud()` in `draw()` (`render.js:546`), redraw every non-harmless falling snowball whose `y < 110` and `|x − 480| < 120`, at alpha 0.9, in scene space (`sceneOn()`, call `drawSnowballs` filtered).
  Or spawn at x outside 380–580 while `y < 110` only if the fairness checker still passes.

## P3

9. **A harmless snowball hangs at head height after a bonk or shield save** (`v2_m_bonk.png` 900–1380 ms, `v2_m_shield_pop.png` 440–920 ms): it bounces up (`world.js:790` `vy = -120`) and floats beside his face for about 1 s, which looks like a second hit.
   Fix in `drawSnowballs`: draw `it.harmless` at `alpha × 0.55`, or make `world.js:767` fade harmless snowballs always (`alpha -= h / 0.8`), not only when the box is full.
10. **The bonk face reads as "startled", not "dizzy"** (`tests/out/visual/v2_frames_zoom.png`): at 96 px the swirl eye is one big ring, and the ears are the same pose as skate. In `tools/art-characters/gen.js` bonk:
    - spiral of 2 turns with stroke `#5a2a10`, width 2.4, no white glint;
    - ear rotated +25° (flopped down);
    - mouth a wavy line.
11. **"Midnight-Sun Summer" wraps on the Change Pictures card** (`v2_custom_d1280.png`, `v2_custom_iphL.png`), pushing its thumbnail and buttons 22 px below the other 3 cards. Fix: give the card title `min-height: 2.4em` on all four background cards, or use the short names (Spring / Summer / Autumn / Winter, `render.js` ZONE_INFO `short`) on those cards.
12. **The "Picture saved on this device!" toast covers the "Change Pictures" heading** (`v2_custom_screen_d1280.png`). Fix at `style.css:288`: `.toast.top{top:50% !important;bottom:auto !important;transform:translate(-50%,-50%)}`. This is still clear of Reset all / Done.
13. **Score Card medal has no star for real medals** (`v2_scorecard_d1280.png`, `v2_scorecard_iphP.png`), while the Game Over medal has one. At `extras.js:162`, draw the `★` for every medal: `g.fillStyle = info.medal === 'none' ? '#c9ad7c' : 'rgba(255,255,255,0.8)'`.
14. **Score Card has no "working" feedback.** At DPR 2 iPhone emulation it took more than 1.5 s to open (it opens correctly after about 2–4 s). In `extras.js` `go()`: `b.disabled = true; b.classList.add('busy')` with a label "Making…" until `openCard()` resolves.
15. **The kick-flip board goes almost vertical** (≈80°) under the ball for about 150 ms (`v2_m_jump.png` 250–400 ms): it looks like a pogo stick. Clamp `board.rot` to ±0.9 rad while `vy < 0`, or reach the flip apex later.
16. **Deuteranopia** (`v2_cb_deut.png`, `v2_cb_gems.png`):
    - The gems stay three distinct lightnesses (violet / grey / khaki). They are only cosmetic, so that is OK.
    - The snowball stays white. OK.
    - The pink warning ring (`rgba(255,140,120)`) turns olive on the ice and is held up only by the dark under-stroke. Add a 1.5 px white inner ellipse (`rx − 3`, `ry − 2`, alpha 0.6) in `drawSnowballWarn` (`render.js:658`).
17. **Phone readability:**
    - How to Play on iPhone landscape uses about 9 CSS px body text (`v2_how_iphL.png`).
    - In portrait, the top ~55 % of the screen is empty sky during play (`v2_season*_iphP.png`).
    Both are acceptable (the text is for parents); noted for a later pass.

## Checked and fine
- Title, How to Play (1280×720 overflows by 8 px; the scrolled state is fine), Settings, Change Pictures, Pause, Game Over, and Score Card at all three sizes. No clipped buttons. The jump button does not cover vents or Sprocket in landscape.
- Season crossfade (`v2_trans_d1280.png`, `v2_trans_iphP.png`): 1.0 s, with no flash or pop. The banner slides in clear of Sprocket and stays inside the width on 390 px.
- Shield appear (`v2_m_shield_in.png`): pop-in overshoot in 0.35 s, a cyan ring and sparks. The "SHIELD BUBBLE!" text is placed clear of Sprocket. Shield pop: the film expands and fades in 0.35 s, with a white ring and droplets. "Shield saved you!" sits above him.
- Jump arc, ball spin, air-pop rings and droplets, the chain bounce (`v2_m_jump.png`), and the landing squash with snow puff (`v2_m_land.png`).
- Snowball fall (`v2_m_snowfall.png`): the floor ring grows from 32 px to 76 px and turns red. The chevron over Sprocket shows when it is aimed at him (`v2_m_bonk.png`).
- Winter: the snowball and gems have very high contrast (≥ 9.9:1). The bubble glow works. The HUD pills are dark but the hearts and numbers read.
- Custom images (`v2_custom_play_d1280.png`, `v2_custom_air_*`): the hero photo inside the shield, the round gem sticker with its coloured rim, the custom snowball with its `#6d86a8` outline disc, and a busy custom background. Gameplay stays readable. An optional improvement is a 12 % white wash over custom backgrounds in the play band.
