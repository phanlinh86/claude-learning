# Sudoku Studio: visual QA report

Date: 2026-12-29. Reviewer: visual QA / art direction pass. Game files were not edited.

**How to reproduce**
```
python3 tests/visual/sheets.py --make-pictures     # test photos for the Pictures screen
node tests/visual/capture.js [screens|boards|anim|pictures|all]
python3 tests/visual/sheets.py                     # contact sheets, contrast and colour-blind numbers
```
Output goes to `tests/out/visual/`:
- `screens/`, `boards/`, `anim/` and `pictures/` hold the raw shots.
- `sheets/*.png` holds the contact sheets.
- `metrics.json` holds the measured board, cell, pad and tool sizes, the hint-bar overlap and the zoom measurements.
- `readability.json` holds WCAG contrast and ΔE tint separation: normal vision, deuteranopia and protanopia (Machado 2009).

**Coverage**
- Every screen at 6 viewports: 390×844 at DPR 3 (touch), 844×390 at DPR 3, 1024×768, 1366×1024, 1280×720 and 1920×1080.
- A mid-game board for 9 shapes: 2×2, 3×2, 2×3, 4×2, 3×3, 5×2, 4×3, 5×3 and 4×4. Each board has notes, a selection, same-digit highlights, a clash, a wrong digit (mistakes = Show) and a hint flash.
- Board themes: all 4 themes on the phone and on the 1024 iPad, and paper plus night on the other viewports.
- 16×16 zoom on the phone, and letter mode (A–G).
- Animation strips with a frozen clock (CSS scrubbed, ambient canvas stepped by hand): place pop, unit shimmer, win ripple with confetti and the panel, and the theme crossfade.
- Three custom photos (busy, stripes and a tall portrait), loaded through the Pictures file chooser.
- 0 console errors in every run.

**What already works well (keep):**
- Givens have a contrast of at least 12.7 and player ink at least 6.0 in every theme.
- Box borders are clearly heavier than cell lines: 2 px box against 1 px cell, with box/board contrast of 4.9–7.6.
- Night theme digits are crisp.
- The Pause blur, the letter mode and the zoom toggle all work.
- Custom photos are cover-cropped correctly.
- The selected cell is always identifiable because of its ring, including under both colour-blind simulations.

---

## P1: fix before release

### P1-1. The hint bar covers the board's top row, and it is off-centre
- **Where:** measured in `metrics.json → hint`:
  - **iPad 1024×768:** the bar covers the top row for 9×9 to 16×16, by 17–33 px.
  - **Phone landscape 844×390:** every size, by 37–44 px. It also covers Undo and Redo (`sheets/zoom_letters.png`, `sheets/boards_phoneLand_paper.png`).
  - **1280×720:** every size from 6×6 up, by 5–37 px.
  - **1366×1024 and 1920×1080:** 15×15 and 16×16, by 32–37 px.
- **Second bug:** the bar is never centred. Its left edge sits at exactly 50 % of the width (measured `left=512` on a 1024 screen). On a phone, a long hint can run off the right edge.
- **Cause:** `css/style.css:169-171`. `.hint-bar` uses `transform: translateX(-50%)` and `animation: pop .25s both`. The `pop` keyframes end in `transform: none`, which (fill `both`) wipes out the translate. The bar is also placed at a fixed `top: calc(var(--sat) + 62px)`, which is inside the board whenever the board is height-limited.
- **Fix in `style.css:169-171`:**
  ```css
  .hint-bar { position:absolute; z-index:6; left:0; right:0; margin:0 auto; width:fit-content; transform:none;
    top: calc(var(--sat) + 62px); max-width: min(560px, calc(100vw - 24px)); animation: hintIn .25s both; /* rest unchanged */ }
  @keyframes hintIn { from { opacity:0; transform: translateY(-6px) scale(.96); } to { opacity:1; transform:none; } }
  /* landscape: the bar sits at the top of the side column, never over the board */
  body.land .hint-bar { left:auto; right: calc(var(--sar) + 10px); margin:0; width: var(--sideW, 300px);
    max-width: var(--sideW, 300px); top: calc(var(--sat) + 62px); }
  ```
- **Fix in `main.js:460`:** add `document.documentElement.style.setProperty('--sideW', sideW + 'px');`.
- **Also in `main.js:458-459`:** keep the tools below the bar by reserving room. Use `this.board.layoutPad(true, sideW, vh - padY - toolsH*(…) - 24 - 64)`. Alternatively give `#side` `justify-content:flex-end` in landscape.
- **Portrait needs nothing more.** The bar already sits in the empty band above the board: phone overlap measured 0 px.

### P1-2. New Game on a landscape phone hides the Start button
- **Where:** 844×390 (`sheets/screens_phoneLand.png`, `phoneLand_02_new`). The panel content is 459 px tall in a 370 px panel, so Back and Start sit 89 px below the fold. A first-time player sees the steppers and no way to start.
- **Same problem, smaller:** How to Play's OK button is hidden by 56 px, Pause by 11 px, Win by 14 px, and Settings scrolls by 400 px.
- **Fix:** add to `style.css`, inside the existing `@media (max-height: 430px)` block (line 244):
  ```css
  #scrNew .panel { width: min(780px, 100%); padding: 10px 16px; }
  #scrNew h2 { display: none; }                         /* the steppers say what this is */
  .new-body { grid-template-columns: minmax(0,1fr) 130px; gap: 12px; }
  .new-controls { gap: 6px; }
  .stepper { padding: 2px 6px 2px 12px; }
  .size-line { margin: 0; }
  .presets { flex-wrap: nowrap; overflow-x: auto; justify-content: flex-start; }
  .presets button { min-height: 32px; padding: 4px 9px; flex: none; }
  .best-small { display: none; }
  #scrNew .menu { margin-top: 8px; }
  #scrPause .menu { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  #scrPause #btnResume { grid-column: 1 / -1; }
  .over-body { padding: 8px; gap: 12px; } .medal { width: 64px; height: 64px; }
  .how-grid { grid-template-columns: 1fr 1fr 1fr; } .how:last-child { grid-column: auto; }
  ```
- **Effect:** this saves about 110 px on New Game, so Start fits. It also makes Pause and Win fit.

### P1-3. Notes are illegible on 10×10 to 16×16 wherever the full mini-grid is used
- **Where** (`sheets/crop_ipad_16_4x4.png`, `crop_phone_10_5x2.png`, `boards_ipad_night.png`):
  - **Phone 10×10:** cell 36 px with notes at 7 px in a 5-column grid. Each slot is 7 px wide, so "10" overflows and the notes read "9 910".
  - **iPad 1024:** for 10, 12, 15 and 16 the notes are 7–11 px. Two-digit labels run together ("1516", "1415").
  - **1280×720:** 15×15 notes at 7 px, 16×16 at 8 px.
- **Cause:** `board.js:57` uses `notesFull = n <= 9 || cell >= 34`, and `board.js:55` sizes the font from `cell / max(bw,bh)` without allowing for two-character labels.
- **Fix in `board.js:55-57`:**
  ```js
  const slotW = cell / this.bw, slotH = cell / this.bh, chars = n > 9 ? 2 : 1;
  const nf = Math.floor(Math.min(slotH * 0.82, slotW * (chars === 2 ? 0.62 : 0.9)));
  root.setProperty('--noteFont', Math.max(7, nf) + 'px');
  this.notesFull = nf >= (chars === 2 ? 9 : 8);
  ```
- **Check against the measured sizes** (no pixel shots taken):
  - Phone 9×9: unchanged at 10–11 px.
  - Phone 10×10: switches to the compact mode.
  - iPad 12×12: switches to the compact mode.
  - iPad Pro 16×16 (59 px cell): full grid, 9 px.
  - 1920×1080 16×16 (62 px cell): full grid, 9 px.
  - Zoom on a 16×16 phone (40 px cell): compact mode, unless P2-1 raises the zoom cell to at least 56 px.
- **Better compact mode** (`board.js:130`, `style.css:219`): replace the dot row with the count and the smallest note, for example `<span class="ncount">3</span>`. Style it as `font: 700 calc(var(--cell)*.32)/1 var(--num); color: var(--uiMuted); position:absolute; right:2px; bottom:1px`. The current `•••••` renders as an accent-coloured dash at the cell bottom and looks just like the same-digit underline (`style.css:201`).

### P1-4. On a custom photo, the title screen text disappears
- **Where:** `sheets/pictures.png` (`*_title_custom`). On the green, busy or striped test photos, "Sudoku **Studio**" (in the accent colour), the tagline and the "Puzzles solved" line become unreadable. The title is the only screen with no backing panel (`#scrTitle { background: transparent }`, `style.css:69-70`).
- **Fix in `style.css:70`:**
  ```css
  .title-wrap { background: color-mix(in srgb, var(--panel) 82%, transparent); -webkit-backdrop-filter: blur(6px);
    backdrop-filter: blur(6px); border-radius: 28px; padding: 22px 26px 18px; box-shadow: 0 14px 40px var(--shadow); width: min(520px, 100%); margin: auto; }
  .logo { text-shadow: none; }
  ```
- `margin:auto` also fixes P2-7.

---

## P2: should fix

### P2-1. The hint's gold flash never shows
- **Cause:** `style.css:208` versus `style.css:210`. A hint flashes both `hinted` (the cell) and `unitDone` (its unit). Both rules set `animation`, and `.cell.unitDone` comes later, so it wins. The hinted cell only gets the same 0.7 s shimmer as its neighbours. A probe confirmed the running animations were `["shimmer"]` with no `hintFlash`.
- **Fix:** add a more specific rule after line 211:
  ```css
  .cell.hinted, .cell.hinted.unitDone { animation: hintFlash 1.6s ease-out; animation-delay: 0s; }
  .cell.hinted::after { content:""; position:absolute; inset:2px; border:2px solid #E0A800; border-radius:4px;
    animation: hintRing 1.6s ease-out both; pointer-events:none; }
  @keyframes hintRing { 0%,50% { opacity:1; } 100% { opacity:0; } }
  ```
- If you keep `.sel::after`, use `::before` for the ring instead. `.wrong` uses `::before` too, so the cleanest option is `box-shadow: inset 0 0 0 2px #E0A800` inside `hintFlash`.

### P2-2. The win confetti is hidden behind the board and then the panel
- **Where:** `sheets/anim_confetti.png`, frozen-clock frames 0–3.4 s. The burst is drawn on the background canvas (`canvas#game`, which sits under `#play` at z-index 2). The board covers most of it. Only a few flecks show in the margins, and the dim and panel at 1.3 s cover the rest. The cell ripple itself reads well.
- **Fix:** draw the `fx` particles (confetti, streamers and sparkles) on a second canvas above the board:
  - `index.html:21`: add `<canvas id="fx" aria-hidden="true"></canvas>`.
  - `style.css`: add `canvas#fx { position:absolute; inset:0; width:100%; height:100%; z-index:11; pointer-events:none; }`. That puts it above `.screen` (10), so the confetti also falls over the win panel.
  - `ambient.js`: draw particles with `p.fx` on that context.
- **Also in `main.js:390`:** show the panel at 1.6 s instead of 1.3 s, so the ripple and confetti get a moment alone.

### P2-3. The board under-uses tablets and desktops
- **Where** (from `metrics.json`, `sheets/screens_desk1080.png`, `boards_ipadPro_*`):
  - The cell cap is 72 px for n ≥ 7 and 96 px for n ≤ 6 (`board.js:50`).
  - At 1920×1080 a 9×9 board is 654 px in a 1530×1008 area, covering 21 % of the screen. 4×4 is 390 px (7 %).
  - At 1366×1024 a 9×9 board is 654 px in a 976×952 area (31 %).
  - On the 1024 iPad, 4×4 is 390 px in 687×696 (19 %).
- **Fix in `board.js:50`:**
  ```js
  const cap = Math.round(Math.min(150, Math.max(96, 720 / n)));   // 4×4 → 150 (600 px board), 9×9 → 96, 16×16 → 96
  cell = Math.max(14, Math.min(cell, cap));
  ```
  At 1920×1080 a 9×9 board becomes 870 px. Fonts follow automatically through `--cellFont`.
- **Gap between board and controls:** in landscape the board is centred in a `1fr` column while the pad hugs the right edge. That leaves gaps of 300–450 px at 1920 wide and about 60 px on the iPad.
- **Fix in `style.css:177`:**
  ```css
  body.land #play { grid-template-columns: auto auto; justify-content: center; column-gap: clamp(16px, 3vw, 56px); }
  body.land #play:has(#boardWrap.zoomed) { grid-template-columns: minmax(0,1fr) auto; }
  ```
  The JS already sizes the board.
- **Panels:** on a 1920×1080 screen all panels and the title are fixed px (460–860 px wide) and look small. Optionally add `@media (min-width: 1600px) and (min-height: 1000px) { .screen > .panel, .title-wrap { zoom: 1.2; } }`.

### P2-4. Phone portrait has a large empty band, and the pad keys are narrow
- **Where:** 390×844 (`sheets/boards_phone_paper.png`).
  - The board area is 370×644, but the board is width-limited at 366 px. That leaves 278 px of empty height, split above and below the board, and the controls sit far from the board.
  - The pad keys measure 35×54 px for 9×9 and 41×54 px for 8×8, 15×15 and 16×16, which is under 44 px wide.
- **Fix in `style.css`:**
  ```css
  body.port #boardWrap { align-items: flex-end; }               /* board sits right above the tools */
  body.port #side { justify-content: flex-start; }
  body.port #play { padding-left: calc(var(--sal) + 6px); padding-right: calc(var(--sar) + 6px); }
  #pad { gap: 5px; }
  ```
  This keeps the empty band at the top, where the hint bar lives (P1-1).
- **Fix in `main.js:465`:** use taller keys with `padH = Math.min(68, Math.max(46, vh * 0.078)) * padRows + 5 * (padRows - 1)`. Change `toolsH` (line 454) to 60.
- **Fix in `board.js:67-69`:** use `gap = 5` and allow `h` up to 68 in portrait.
- **Result for 9×9:** keys about 38×66 px. That is a larger target even though it is still a little narrow. It is the best a single row of 9 allows on a 390 px screen.

### P2-5. The top bar truncates the size label on phones when mistakes are counted
- **Where:** 390×844 with mistakes set to Show or 3 strikes. "9×9 · Easy" shrinks to "9…" or "1…" (`boards_phone_*`, `screens/phone_10_strikes.png`).
- **Fix in `style.css`**, inside `@media (max-width: 520px)` (line 256):
  ```css
  .tb-info { gap: 6px; }
  .tb-size { padding: 6px 10px; overflow: visible; }
  .tb-mistakes { padding: 6px 8px; font-size: 13px; }
  .tb-timer { padding: 6px 10px; font-size: 16px; } .tb-timer i { display: none; }
  #topbar { gap: 6px; }
  ```
- **Fix in `main.js:342`:** on narrow screens show `✕ 2` or `✕ 2/3` instead of "Mistakes 2".

### P2-6. The difficulty theme previewed in New Game sticks after Back
- **Where:** pick Expert (night preview) on New Game, then press Back. The title, How to Play, Settings and Pictures all stay Night, even though the saved difficulty is still Easy (`screens/phone_03_how.png`, `04_settings`, `05_pictures`).
- **Cause:** `main.js:152-153` (`syncNew`) changes the body theme, but `goTitle()` (`main.js:82-87`) never reapplies it.
- **Fix:** add `this.applyTheme(false);` to `goTitle()`.

### P2-7. On a landscape phone, the title clips its icon and cannot scroll
- **Where:** 844×390 when there is a saved game, so Continue is shown (`screens/phoneLand_11_title_night.png`). The icon and the top of the logo are cut off.
- **Cause:** `.screen` (`style.css:34`) uses `align-items:center` with `overflow:auto`. A centred flex child that is taller than its container overflows at the top, where it cannot be scrolled to.
- **Fix:**
  - Use `.screen { align-items: safe center; }`, or give `.title-wrap` `margin:auto` as in P1-4.
  - Add to `@media (max-height:430px)`: `.title-icon{width:56px;height:56px;border-radius:16px} .logo{margin:6px 0 2px;font-size:34px} .tagline{display:none}`.

### P2-8. Zoom mode on a 16×16 phone keeps compact notes, and the selected box can start half off-screen
- **Where:** `boards/phone_16_4x4_zoom.png`. After zooming in, the cell grows from 22 to 40 px and `notesFull` becomes true, but the cells still show dots.
- **Cause:** `board.js:91`. The render cache key ignores `notesFull`, so unchanged cells are skipped.
- **Fix in `board.js:91`:** append `+ '|' + this.notesFull` to the key, or reset `this._last.fill(null)` inside `layout()` when `notesFull` changes.
- **Optional:** raise the zoom cell to 56 px (`board.js:51`: `Math.min(56, Math.round(cell*2.4))`). That gives a true "neighbourhood ×2.5" view and makes notes readable with P1-3.

### P2-9. Clashes and wrong digits depend on colour
- **Where:** `sheets/cvd.png`.
  - Under protanopia, on night, a clashing "6" turns grey-white and looks almost like a given. The only other cue is a 5 px dot.
  - Under deuteranopia the clash tint merges into the peer tint: paper ΔE 2.1, forest 3.7 (`readability.json`).
- **Fix in `style.css:204-207`:**
  ```css
  .cell.conflict { background: var(--conflictTint); box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--conflict) 60%, transparent); }
  .cell.wrong::before { width: 7px; height: 7px; right: 3px; bottom: 3px; }
  .cell.wrong .v, .cell.conflict .v { text-decoration: underline wavy 1.5px var(--conflict); text-underline-offset: 3px; }
  ```

### P2-10. Settings scrolls on common screens, and the Done button is out of view
- **Where:** the panel content is 799 px tall:
  - 1280×720: visible height 700 px.
  - 1024×768: visible height 748 px.
  - 390×844: content 831 px in an 824 px panel.
- **Fix in `style.css:112-114`:** use `.settings{gap:6px}` and `.set{min-height:44px;padding:6px 12px}`. Add `@media (min-width:700px){ #scrSettings .panel{width:min(760px,100%)} .settings{display:grid;grid-template-columns:1fr 1fr} .set.set-wrap{grid-column:1/-1} }`.

---

## P3: polish

1. **Cell lines are very faint.** Grid/board contrast is only 1.31–1.39 in all themes. On phone 12×12 to 16×16 the rows are hard to follow. Change `--grid` in `style.css:12-15` and in `palette.json`:

   | Theme | New `--grid` | Contrast |
   |---|---|---|
   | paper | `#CFC0A6` | 1.76 |
   | sea | `#B4CCD4` | 1.65 |
   | forest | `#BCCCAE` | 1.66 |
   | night | `#4A4F86` | 1.89 |

   Box lines stay much stronger.

2. **Same-digit and peer tints are too close in sea and forest.** The underline still distinguishes them, but the tints alone do not. Proposed values:

   | Theme | Change | Separation from peer: now → proposed (ΔE) | Text contrast |
   |---|---|---|---|
   | sea | `--same: #CADDF4` | 5.4 → 14.2; protan 3.5 → 13.8 | ink on it 4.38 |
   | forest | `--same: #D3E6F2` | 7.1 → 14.2; deutan 5.7 → 15.4 | ink on it 4.88 |
   | night | `--peer: #2E3363` | peer vs board 4.7 → 7.9 | muted notes 6.2 |

3. **The theme crossfade snaps the DOM.** The background fades over 0.8 s, but the board, pad and pills switch to the new colours at t=0. For about half a second a dark board sits on the cream paper (`sheets/anim_xfade.png`). While a theme changes, add `body.theming .cell, body.theming #board, body.theming .pad-btn, body.theming .tool, body.theming .tb-size, body.theming .tb-timer, body.theming .icon-btn { transition: background-color .6s, color .6s, border-color .6s; }`. Toggle `theming` for 700 ms in `applyTheme(false)` (`main.js:67`).

4. **Disabled tools are see-through.** `.tool:disabled { opacity: .4 }` (`style.css:227`) lets the background art and custom photos show through: the pencil behind Undo on the phone, and the stripes erasing "Undo". Use `.tool:disabled { opacity:1; color: color-mix(in srgb, var(--uiText) 35%, transparent); } .tool:disabled i { opacity:.5 }` instead.

5. **A hint from the last puzzle shows on the new one** (`boards_phoneLand_paper.png`, 6×6 2×3). In `startPlaying()` (`main.js:190`), add `clearTimeout(this._hintT); $('hintBar').classList.add('hidden');`.

6. **Some touch targets on phones are under 44 px:**
   - preset chips are 34 px (`style.css:94`)
   - small segmented controls are 36 px (`style.css:109`)
   - `.btn-tiny` is 34 px (Choose… and Reset on Pictures, `style.css:62`)

   Add `@media (pointer:coarse){ .presets button,.seg-small button,.btn-tiny{min-height:44px} }`.

7. **The Platinum medal star is hard to see.** It is white at 85 % on a near-white gradient (`style.css:143`, `.medal.platinum`). Use `.medal.platinum::before,.medal.silver::before{color:#5A7690;text-shadow:0 1px 0 rgba(255,255,255,.6)}`.

8. **The compact "dot" notes** (`.notes.dots`, `style.css:219`) look like the same-digit underline. See P1-3 for the replacement.

9. **On the 1024×768 iPad the pad uses only 240 of the side column's 307 px.** The keys are 76×68 px, which is fine. With P2-3 the column could be narrower instead.

## Measured numbers

| Viewport | Size | Cell (px) | Note font (px) | Pad key w×h (px) | Board share of screen |
|---|---|---|---|---|---|
| 390×844 | 9×9 | 40 | 10 | 35×54 | 41 % |
| 390×844 | 16×16 | 22 | dots | 41×54 | 39 % |
| 844×390 | 9×9 | 35 | 9 | 76×64 | 31 % |
| 844×390 | 16×16 | 19 | dots | 58×46 | 29 % |
| 1024×768 | 9×9 | 72 | 19 | 76×68 | 54 % |
| 1024×768 | 16×16 | 42 | 8 | 72×68 | 59 % |
| 1366×1024 | 9×9 | 72 (cap) | 19 | 76×68 | 31 % |
| 1920×1080 | 9×9 | 72 (cap) | 19 | 76×68 | 21 % |
| 1920×1080 | 4×4 | 96 (cap) | 37 | 76×68 | 7 % |

**Contrast by theme** (paper / sea / forest / night):

| Pair | Paper | Sea | Forest | Night |
|---|---|---|---|---|
| given on board | 13.9 | 14.1 | 13.6 | 12.7 |
| ink on select | 4.8 | 4.5 | 4.9 | 5.3 |
| clash red on clash tint | 5.5 | 5.4 | 4.8 | 6.6 |
| muted notes on select | 4.3 | 4.5 | 5.1 | 4.9 |
| finished pad digit | 2.2 | 2.1 | 2.1 | 3.0 |

The finished pad digit is dimmed on purpose. The full table is in `readability.json`.
