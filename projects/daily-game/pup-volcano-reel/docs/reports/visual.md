# Visual QA: Gizmo's Apple Splash (art direction pass, 2026-12-19)

**How this was made:** `NODE_PATH=$(npm root -g) node tests/visual/capture.js`, then `node tests/visual/vqa.js` for the numbers. The game was opened via file://. Time was frozen and stepped by hand, so the motion frames are deterministic. Raw PNGs go to `tests/visual/out/` (gitignored). Contact boards are in `docs/reports/visual/`. I looked at every board and zoomed into the problem areas.

**What was captured:**
- **Viewports:** desktop 960×540, iPhone landscape 844×390 (DPR 3, touch) and portrait 390×844, iPad 1024×768.
- **Screens:** title, how-to, settings, customise, pause and game over.
- **Floors:** all 4 in play, each with its banner and gravity tag, an apple/crab line-up, and close-ups.
- **Level change:** the 0→1 and 1→2 crossfades.
- **Motion sheets at 60 ms:** the toss arc and Gizmo's hop at 0.5× and 1.3×, the claw sinking and rising at 0.5× and 1.3× (with onion-skin trails), reel taps (good, perfect, slip), escape, the crab snip tumble and gold vs yellow apples.
- **Colour blindness:** deuteranopia and protanopia simulated with an in-page CSS `feColorMatrix` filter on each floor.
- **Custom pictures:** PNGs set through the real **Change Pictures** file picker, then played at 960 and in portrait.
- **Safe areas:** simulated iPhone notch insets.

No console errors.

**Overall:** the game looks polished. The four floors are clearly different, and the apples pop on every floor: red, green, yellow and gold are told apart by colour, glow ring and pips. The crab is readable, and the HUD never overlaps in landscape or on iPad. The claw speed difference between 0.5× and 1.3× shows clearly (onion trails: about 120 px vs 180 px sunk in 0.84 s). Gizmo's hop is visibly higher and longer on the moon floor. The crossfade is clean. The problems are mostly small overlaps and text legibility, plus one weak spot in the twist: the toss arc.

## P1 (must fix)

### P1-1 The "Gravity shift!" tag text can't be read, at every size
- **Screenshots:** `tests/visual/out/d960_level1_banner.png` (zoom: the tag on the banner), `docs/reports/visual/floor{0..3}_{d960,l844,p390,ipad}.jpg` (first column).
- **What's wrong:** the tag is dark brown text (`#4a2a00`) on yellow. `text()` also adds its default 3 px dark navy stroke (`rgba(16,30,60,.85)`). At 15 logical px (about 11 CSS px on an iPhone) the letters run together into a brown blob. This tag is the main sign of the twist.
- **Fix:** in `game/js/render.js` `drawBanner()`, in the `if (b.shift)` block:
  - Use `fs = fit(tg, 18)` (not 15).
  - Draw with a stroke the colour of the pill: `this.text(g, tg, mx, cy - 42, fs, '#4a2a00', 'center', '#ffe14d')`.
  - Make the pill a little taller: height `fs * 1.5`, radius `fs * 0.75`, y `cy - 42 - fs * 0.75`.

## P2 (should fix)

### P2-1 The toss arc goes through Gizmo's face and has the same shape on every floor
- **Screenshots:**
  - `docs/reports/visual/sheet_toss_g05.jpg`
  - `docs/reports/visual/sheet_toss_g13.jpg`
  - `docs/reports/visual/onion_toss_g05.jpg`
  - `docs/reports/visual/onion_toss_g13.jpg`
  - `docs/reports/visual/sheet_hop_g05.jpg`
- **What's wrong:**
  - The apple goes from the hatch (y ≈ 186) up to only about y ≈ 103, then into the basket. That path crosses Gizmo's chest and face, drawn in front of him, so it reads as "the apple passes through him" rather than "he tosses it".
  - With `G ∝ g` and `T ∝ 1/√g`, the rise height is the same (about 83 px) on every floor; only the speed changes. The onion trails at 0.5× and 1.3× are identical, so the twist doesn't show in the arc.
- **Fix:** this is a mechanics change in `game/js/world.js`. Catch timing and points are unchanged; only `tossLand` comes later.
  - Set CONFIG `tossT: 1.1`, `tossTMin: 0.8`, `tossTMax: 1.6`.
  - In `tossTime(g)` use `clamp(CONFIG.tossT * M.pow(g, -0.75), CONFIG.tossTMin, CONFIG.tossTMax)`.
  - **Result:** apex ≈ y 22 at 1.3× (0.94 s, a brisk throw) and ≈ y 7 at 0.5× (1.6 s, a high dreamy lob). The arc clears Gizmo's head and is visibly higher on floaty floors.
  - Update any unit test that checks the toss time. `maxTosses: 4` still covers it.

### P2-2 "Next floor!" lands on the level pill and the gauge (landscape) and on the banner's gravity tag (portrait)
- **Screenshots:**
  - `tests/visual/out/sheet_levelup_0to1_f3.png`
  - `docs/reports/visual/sheet_levelup_0to1.jpg`, frames 200–1000 ms
  - `docs/reports/visual/extra_d960.jpg` and `extra_l844.jpg`, banner_over_claw
  - `docs/reports/visual/extra_p390.jpg`, banner_over_claw
- **What's wrong:**
  - **Landscape:** the 26 px text sits on the pill's apple dots and touches the top of the gauge. There is only about 26 px between them.
  - **Portrait:** the text sits at `waterTop + 46`. The banner shows up 0.7 s later at `waterTop + 50`, so for about 0.6 s the text overlaps the yellow gravity tag.
- **Fix:** in `game/js/render.js` `onEvents`, case `'levelUp'`:
  - **Landscape:** `this.say('Next floor!', L.holeX - 210, L.surfaceY - 95, '#ffe14d', 26)`. That puts it in the sky above the basket, where the stars burst, clear of the HUD plate, the pill and Gizmo.
  - **Portrait:** keep the position, but end the text before the banner arrives: after the `say(...)` call, add `this.texts[this.texts.length - 1].max = 0.7;`.

### P2-3 Portrait, first floor: the start banner covers the "Hold = sink · let go = float" hint
- **Screenshots:** `tests/visual/out/p390_start.png` and `docs/reports/visual/screens_p390.jpg` (start). The hint chip reads through the banner as a second line of text.
- **What's wrong:** on narrow screens both are placed about 90 px under the water top, and they overlap for the first 2.6 s. That is exactly when a new player needs the hint.
- **Fix:** in `game/js/render.js` `drawHint()`, skip the chip (keep the arrow) while a narrow banner is showing. Do this at the top of the hint block:

  ```js
  const bn = this.banner, narrowBanner = bn && bn.t >= 0 && bn.t < 2.6 && !(w.layout.holeX - 150 >= 300);
  ```

  and draw the rounded rect and text only when `!narrowBanner`.

### P2-4 Portrait (iPhone): the gravity gauge is tiny and crowds the pill
- **Screenshots:** `tests/visual/out/p390_level3_play.png` (crop of the top-right), and `docs/reports/visual/floor{0..3}_p390.jpg`.
- **What's wrong:**
  - The dial is 72×48 logical px, which is about 50×33 CSS px. The "0.5× gravity" label is 12 logical px, about 8 CSS px, too small to read on a phone.
  - `vqa.js` geometry for p390: the level pill's bottom touches the gauge rim (the box check gives −7 px with its 4 px margin; the pixels show about 1–2 px).
  - The pill is only 3 px from the Pause and Mute buttons.
- **Fix:** in `game/js/render.js`:
  - `sockScale()`: return `1.15` in portrait (`this.VW < this.VH ? 1.15 : this.VW < 800 ? 1 : 1.3`).
  - `drawGauge()`: label size `fs = Math.round(12 * SC * (this.VW < this.VH ? 1.3 : 1))`.
  - `pillRect()` (portrait branch): `y = btnB + 6` (was `+ 3`) and `sockTop = this.comboPos(w)[1] - 21 * SC - 6` (was `- 2`). The existing `room`/`h` logic then shrinks the pill to fit, so the three no longer touch.

### P2-5 Colour-blind: the green, yellow and gold apples become the same colour, and the pips are tiny
- **Screenshots:** `docs/reports/visual/cb_level0.jpg` … `cb_level3.jpg`.
- **What's wrong:**
  - Under deutan and protan simulation, green, yellow and gold all turn yellow. The red apple turns dark olive and is weakest on the pale Hot-Spring water.
  - The only extra cue is the white pips (1/2/3 dots, gold star) under the bubble. They are 3.4 px in radius, about 2.4 CSS px on a phone.
- **Fix:** in `game/js/render.js` `drawPips()`:
  - Dot radius `4.6 * scale` (not 3.4), spacing `d = 11 * scale` (not 9), and `g.lineWidth = 1.6 * scale`.
  - Gold star: `R = 8 * scale`, `q = 2.8 * scale`.

  These are small changes, and they make the values readable without colour.

## P3 (nice to have)

- **"+10" overlaps the score plate in portrait.**
  - Screenshot: `tests/visual/out/p390_level1_banner.png` (top-left).
  - Fix: in `render.js` `land()`, `x = portrait && this._plateR ? Math.max(jx, this._plateR + 48) : jx`.
- **The tossed apple carries its underwater glow disc through the air.** It looks like a red blob behind the apple.
  - Screenshot: `docs/reports/visual/sheet_toss_g05.jpg`.
  - Fix: give `drawFlake(g, type, x, y, scale, bubble, alpha, spin, pips, noGlow)` a `noGlow` flag that skips the radial glow and the value ring. Pass `true` from `drawTosses()`.
- **The golden apple reads as an orange apple.** Its hue is about 43° vs about 51° for yellow. It is still told apart by its star pip and twinkle.
  - Screenshots: `docs/reports/visual/sheet_gold.jpg`, `close_d960.jpg`.
  - Fix: in `game/assets/default/apple_gold.svg`, change the body fill toward `#ffc83a` with the shade `#e09a12` and a cream highlight `#fff3b0`. In `render.js`, set `FLAKE_COL.gold` to `'#ffc83a'`.
- **The crab on the Starry Lookout has low contrast.** The violet crab on navy water measures 1.7–2.0:1, and under the colour-blind filters it turns blue on navy.
  - Screenshots: `docs/reports/visual/close_d960.jpg` (level3), `cb_level3.jpg`.
  - Fix: in `render.js` `drawItems()` gummy branch, when `w.zone % 4 === 3`, draw a soft lilac ring first: stroke `rgba(230,200,255,.55)`, 2 px, radius `GUM[0] * IK * 0.5`.
- **"Snip! Boing! The line was cut" is drawn right over the claw and crab** in its first 0.3 s.
  - Screenshot: `tests/visual/out/sheet_snip_f2.png`.
  - Fix: in `render.js` case `'snap'`, use `y = Math.max(L.waterTop + 60, e.y - 90)`.
- **The "Picture saved on this device!" toast covers the Change Pictures title.**
  - Screenshot: `docs/reports/visual/extra_d960.jpg` (custom_screen).
  - Fix: in `game/css/style.css` `#toast`, use `top: auto; bottom: calc(18px + env(safe-area-inset-bottom))` while `#scrCustom` is open, or move the toast to the bottom in general.
- **The landscape phone title screen hides Gizmo:** the title text sits over the balcony, so the hero is never seen there.
  - Screenshot: `tests/visual/out/l844_title.png`.
  - Optional fix: in `style.css`, shift `#scrTitle .panel` down about 10 vh on short landscape screens (`@media (max-height:430px) and (orientation:landscape)`) so his head shows between the icon and the title.
- **Portrait floor banner over the play column:** it covers it for about 2.6 s. This is already reduced to 0.55 alpha when the claw is behind it (`extra_p390.jpg`, banner_over_claw). That's acceptable; no change needed.
- **Outdated `CLAUDE.md` (not art):** `CLAUDE.md` still describes Bloop's Reef Reel (`brr:` prefix, Inky, BloopsReefReel.exe). `index.html` already uses `data-prefix="gas:"`. Update it to Gizmo's Apple Splash.

## Numbers (from `tests/visual/vqa.js`)
- **HUD geometry:** gaps of 6 px or more everywhere at 960, 844 landscape and iPad, safe areas included. Portrait 390 is the only case flagged: pill vs gauge −7 px (box check, includes a 4 px margin) and pill vs buttons 3 px. See P2-4.
- **Apple vs water, WCAG luminance:** low on the light floors (about 1.3–2.2) but strongly different in hue. The Lookout gives 2.3–7.1. Readability comes from hue plus the glow ring plus pips, so the pips matter (P2-5).
- **Reel meter:** never covers the claw (deep and shallow, all viewports).
- **Banner:** in landscape it sits beside the play column, never on it.

## Applied by the integrator (2026-12-19)
- P1 gravity tag: 18 px, yellow stroke, taller pill.
- P2 toss arc: T = clamp(1.0·g^−0.75, 0.8, 1.6) s (higher, slower lob when floaty; the apex clears Gizmo's head; always on screen). tossT 1.0 instead of the suggested 1.1, because 1.1 sent the 0.7× lob above the top of the screen.
- P2 "Next floor!" moved over the basket in landscape; in portrait it is gone (0.7 s) before the banner comes.
- P2 portrait start banner no longer covers the hold hint: only the arrow shows while it is up.
- P2 portrait gauge: sockScale 1.15, label ×1.3, mounted 24 px lower on the balcony front so the level pill fits above it.
- P2 colour-blind pips: dots 4.6×, spacing 11, line 1.6; gold star R 8 / q 2.8.
- P3: tossed apples have no underwater glow disc; gold ring colour #ffd84a. The others (crab contrast at night, snip text placement, toast, title on landscape phones) are left open.
