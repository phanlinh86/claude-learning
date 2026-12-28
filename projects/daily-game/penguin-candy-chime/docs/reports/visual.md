# Visual QA — Bonbon's Candy Chime Tower (2026-12-28)

How it was checked: `node tests/visual/capture.js` (sections `screens, seasons, goal, gold, motion, read, custom`) on file:// with Playwright Chromium at
desk 1280×720, iPhone landscape 844×390 (touch, DPR 3), iPhone portrait 390×844 (touch, DPR 3), iPad 1024×768 (touch, DPR 2).
Output: `tests/out/visual/*.png` (125 shots + 32 motion contact sheets + `read_metrics.json`); overview contact sheets made with
`python3 tests/visual/montage.py` in `tests/out/visual/contact/`. Zero console errors in every run.

Logical sizes (from `Renderer.computeView`): desk and phoneL are both **960×540 / 1169×540 logical, unit 100, groundY 528, base top 468,
Bonbon's wheel top y≈98**; iPad 960×720 (groundY 598); phoneP 560×1212.

## What is good
- **Seasons**: four clearly different pastel palettes; sky tops measured spring `#c0dff9`, summer `#92d0f5`, autumn `#fbc194`, winter `#595e9f`
  (exactly the "dusk but never dark" floor in DESIGN §4; winter mid-sky `#877fc5`). The column above the base is calm in all four.
- **Notes vs background** (darkest glyph pixel vs. median sky ring at 2.8 r, WCAG ratio): spring 7.3–9.2, summer 8.6–9.7, autumn 8.3–8.8,
  winter 4.1–5.1 (landscape) / 3.3–3.8 (portrait, notes sit higher in the darker sky). All pass 3:1 for graphics.
- **Golden note**: clearly distinct at every size — gold glyph + orange outline, a pulsing ring, halo and a 7-dot trail; the figure-8 reads well
  in `sheet_*_gold_fig8`; catch = 5 gold notes flying to the HUD counter + "Golden note ×5!"; the leave fade is soft. Under deuteranopia /
  protanopia it still separates from the sky by its outline and ring.
- **Motion**: drop (block tilts with the gondola's speed), perfect (snap + bell pops on + sparkle ring), edge "Wobbly!", miss tumble (spins off
  the edge and falls past the tower), topple (soft "Timber-r-r!" cascade, nothing scary), encore (heart burst beside Bonbon, "Encore! +1 ♥" next
  to her, not over her), Trill's goal show and the crossfade into the next season all look smooth and kid-friendly.
- **Rail / pulley**: the rail is at the wheel centre (`render.js:681`, `14/160`) at every size, so the peppermint wheel always sits exactly on
  the bar (measured rail y = pulley centre y to the pixel on all 4 viewports). See P3-1 for a style note.
- **HUD**: dark panels `rgba(40,22,64,.72)` with stroked text: readable on every sky, also on a pure-white custom background.
- **Custom pictures**: hero in the procedural gondola, framed block, round note with violet rim and flag, and full-scene backgrounds all work
  (desk + portrait). Pause / settings / how-to / change-pictures panels fit at all four sizes.

## P1 — fix before release

### P1-1 Season banner covers the base and the first landing spot (desk 16:9 and every iPhone landscape)
- Where: start of every season, `desk_banner.png`, `phoneL_banner.png`, `desk_next_banner_*.png`, `phoneL_next_banner_autumn.png`
  (iPad and portrait are fine: banner is under the base there).
- Why: `render.js:872` `y = min(VH − h/2 − 6, groundY − camY + (VH − groundY)·0.5)`. At 540-high layouts the ground strip below `groundY 528`
  is only 12 px, so the 76-px banner spans y 458–534 and hides the whole cake plinth (468–528) and the landing line for 2.2 s — a child who taps
  at once drops onto a spot she cannot see.
- Fix (render.js `drawBanner`, line 872): put the banner in the free air between the held block and the tower top when the ground strip is too
  short:
  ```js
  const w0 = this.world, camY = this.camY(), baseTop = w0.tower.topY - camY;          // top of base / tower
  const heldBot = w0.held ? w0.held.y + w0.held.h / 2 - camY : L.saucerScreenY + L.unit * 1.9;
  let y = L.groundY - camY + (this.VH - L.groundY) * 0.5;
  if (this.VH - (L.groundY - camY) < h + 12) y = (heldBot + baseTop) / 2;              // 16:9 → ≈ 418 (380–456), clear of 468
  y = Math.min(this.VH - h / 2 - 6, y) - (1 - a) * 16;
  ```
  and reduce `h` from 76 to 68 there (title 22 px at y−12, subtitle 15 px at y+16) so it fits the ≈100-px gap (367 → 468) on desk/phoneL.

## P2 — should fix

### P2-1 "Tap to drop the candy block!" hint sits on the plinth (desk, iPhone landscape)
- Where: `desk_play_start.png`, `phoneL_play_start.png` (and every `*_swing_*` shot of level 1): text at y 516 crosses the plinth 468–528.
- Why: `render.js:850` uses the same formula as the banner: `min(VH − 24, groundY − camY + (VH − groundY)·0.5)`.
- Fix: same rule as P1-1 — when `VH − (groundY − camY) < 40`, draw the hint at `(heldBot + baseTop) / 2` (≈ 418 on desk), else keep the
  current spot. (Portrait/iPad keep it under the base, where it is fine.)

### P2-2 The score/hearts panel covers Bonbon's hat and wheel at the left end of the swing (desk, iPhone landscape)
- Where: `desk_swing_left.png`, `phoneL_swing_left.png`, `contact/rail_big.png`: the panel (x 12–221, y 12–110 logical) overlaps the top
  12 px of Bonbon (wheel top y≈98) and is only faded to 0.55, so her pompom/wheel sit under a dark veil and the score text also fades out.
- Why: `render.js:794` `_fadeFor` returns 0.55 for the whole panel incl. text; panel height 98 (`render.js:804-806`).
- Fix: fade only the panel **background**, keep text and hearts opaque (they never reach Bonbon's x-range 126–266 on desk):
  `_fadeFor` → `return overlap ? 0.25 : 1;` and in `drawHud` draw `this._panel(...)` with `g.globalAlpha = this._hudA[0]`, then set
  `g.globalAlpha = (w.phase === 'goal' || w.phase === 'travel') ? 0.35 : 1` before the score / Best / ×combo / hearts. Apply the same split
  to the centre panel (`render.js:822-824`).

### P2-3 Title screen: logo icon cut off at the top on desktop, title wraps to 3 lines
- Where: `desk_title.png` (icon top at y = −26 px: only its lower ¾ is visible), `ipad_title.png` (fits, but "Tower" wraps alone onto line 3).
- Why: `style.css:180` `.logo{font-size:calc(var(--u)*8)}` = 102 px at 1280 wide → the title needs ≈1500 px, wraps, the block is 704 px tall,
  and `style.css:162` `.title-wrap{margin-top:calc(var(--u)*-4)}` pushes it up by 51 px.
- Fix (landscape, not the short-phone rules):
  ```css
  @media (orientation:landscape) and (min-height:431px){
    .title-wrap{margin-top:0}
    .logo{font-size:min(calc(var(--u)*7.2), 7vw)}
    .logo .l1{display:block;font-size:.6em;margin-bottom:calc(var(--u)*.3)}
  }
  ```
  → "Bonbon's" small on top, "Candy Chime Tower" on one line (≈1050 px at 1280, ≈840 px at 1024); total height ≈ 600 px, icon fully visible.
  iPhone landscape (single line at 7u) and portrait (two lines) are fine as they are.

### P2-4 Game over: the "NEW!" badge covers the score digits
- Where: `desk_over.png`, `phoneL_over.png`, `phoneP_over.png`, `ipad_over.png`, zoom `contact/over_zoom.png`: the red pill sits on the
  bottom of the Score number ("1330").
- Why: `style.css:193` `.new-best{right:0;top:calc(var(--u)*-2.2)}` lifts the Best-row badge into the Score row.
- Fix: put it between the "Best" label and the number, vertically centred:
  `.new-best{top:50%;right:auto;left:calc(var(--u)*6.5);transform:translateY(-50%) rotate(-6deg)}`.

## P3 — polish

1. **Rail vs. DESIGN §2**: DESIGN says the wheel *top* rides the rail (rail at `saucerScreenY − 0.70·unit`); the code centres the rail on the
   wheel (`render.js:681` `14/160`). It looks right (bead-on-a-bar), so prefer updating DESIGN §2 to "rail through the wheel centre
   (`saucerScreenY − 0.40·unit`)" rather than moving the rail. If you want it to look more like a pulley, draw a 2-px darker groove ring at
   r = 0.8·wheel r over the rail.
2. **Floating texts drift into the HUD after a topple**: "Golden note ×5!" (world-space) slides up over the centre panel and rail when the
   camera drops (`sheet_winter_topple.png` t=46.5–46.8). In `drawFx` (`render.js:744`) clamp `t.y` to `≥ hudBottom + 20` (hudBottom = 110
   landscape, 198 portrait) or fade texts out when `screenY < hudBottom + 20`.
3. **Gold note luminance edge**: gold vs pastel sky is only 1.5–1.7:1 by luminance (1.0 on winter lilac); it relies on hue + outline. Darken
   `gold_note.svg`'s outline from `#c77a00` to `#9a5a00` and the pulsing ring stroke (`render.js:612`) from `#ffd65a` to `#ffb020`, lineWidth
   2.5 → 3. Also gold vs. the lemon-jelly block (`#ffd23f`) is similar when they overlap during a catch — acceptable (brief).
4. **Change Pictures toast covers the heading** ("Picture saved on this device!" over "Change Pictures", `desk_custom_filled.png`):
   `style.css:271` → `#scrCustom:not(.hidden) ~ #toast{top:calc(env(safe-area-inset-top,0px) + 8px);left:auto;right:12px;transform:none}`.
5. **Custom near-black winter photo is shown nearly black** (`desk_custom_play_winter.png`). The "never dark" rule only holds for our art.
   Optional: for `bg_*` customs draw a `rgba(255,240,255,.18)` wash over the photo when its mean luminance < 0.15.
6. **How to Play (desk)**: the keyboard-shortcut line is clipped behind the OK button until you scroll (`desk_how.png` vs `_bottom`).
   Reduce `.how-grid` gap or the `h2` bottom margin by ≈ `calc(var(--u)*1)` at `(pointer:fine)`.
7. **Title demo**: on desktop the "How to Play / Settings" row and the "Best score" pill overlap the demo tower and cake plinth. Harmless, but
   `#scrTitle .best-line{margin-top:calc(var(--u)*1)}` plus the P2-3 fix moves them up enough.
8. **Portrait HUD text** is small: 13·K logical → ≈ 11 css px at 390 wide (season name, "Best"). Raise `K` cap to 1.4 in portrait
   (`render.js:798` `Math.min(this._hudK, L.portrait ? 1.4 : 1.25)`).
9. **Colour-blind**: under deuteranopia strawberry wafer (pink) and mint chocolate (green) blocks turn the same beige-grey; they are still told
   apart by pattern (stripes vs. grid). Full/empty hearts remain distinct by fill. No action needed.
10. **Portrait title** splits "Bonbon's Candy / Chime Tower" and the tagline leaves "seasons!" alone on line 2 — consider
    `.tagline{max-width:28ch;margin-inline:auto}` and `.logo .l1{display:block}` in portrait too.
