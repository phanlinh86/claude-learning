# Visual QA: Lulu's Toy Box Puzzle (2026-12-27, report only)

**Sweep:** `tests/visual/qa_toybox.js` is `screens.js` adapted to the toy room. It opens settings with a real 2.3 s hold on the gear, adds chest-pop shots and uses the new gallery scenes. `tests/visual/qa_nightcap.js` covers the 9 Lulu frames at night, cropped at DPR 2.
**Coverage:** 4 viewports with emulated notch insets via the `--sa-*` overrides: ip-p 393×852 (47/0/34/0), ip-l 852×393 (0/47/21/47), pad-p 820×1180 and pad-l 1180×820 (24/0/20/0). Each viewport ran EN and VI.
**Shots:** every screen, every topic for ages 3–7, the 4 moods × 6 scenes, plus the size topic. 548 screenshots are in `tests/out/visual/toybox/` (geometry json + issues txt per device). The ones cited below are in `docs/reports/visual/`.
**Unit note:** "logical px" means world px (short side 720). The CSS scale is 0.546 on iPhone and 1.139 on iPad.

**Checked and fine:**
- 0 console errors.
- The 2 s gear hold opens settings on every viewport.
- The nightcap sits correctly on all 9 frames (idle/talk/happy/cheer/think/oops/wave/point/ooh) on all 4 viewports (`nightcap_all_frames_*.png`).
- The board and pieces are not dimmed by the night tint.
- No tray piece is under Lulu, the HUD or the bubble. No slot is under the HUD or the bubble.
- The colour-pair rule held in every age 3/4 round seen.
- No VI text is clipped in the banner, buttons, pause, Talk time or done screens.
- The window shows the correct sky per mood on landscape and iPad.
- No cloud-land words in the game UI, `i18n.js`, `index.html` or the manifest.

## P1
None. Nothing blocks play or hides an answer.

## P2
1. **The toy parade's "ghost" toys stand in the tray band, between the answer pieces, and one of them is the answer `top` shape.**
   - **Where it draws:** during `state === 'round'`, `render._flowers` draws the parade at alpha 0.5, saturate 0.35, scale 0.75, on the same strip as the pieces' feet. By chapter 4 there are ~16 toys.
   - **At night** they read as white-grey silhouettes (measured (157,155,164) and (189,185,185)) right beside the pieces. See `night_parade_ghosts_pad-l.png`, the ip-p night bottom row in `moods_ip-p.png`, and `ip-l-season1-animals.png` (a ghost top at x≈570 CSS between the bird and the rabbit).
   - **Why it matters:** kind 2 is a spinning top, the same silhouette as the answer thing `top`. A grey toy-shaped outline also looks like a "hole/shadow".
   - **Fix:**
     - During `play`, either draw the parade on the floor strip *below* the rug row (y ≥ row y + 0.15×item), or keep it ≥ 0.75×item horizontally from every tray spot.
     - Or fade it to alpha 0 while a piece can be picked, and restore it at `turn`.
     - Replace kind 2 (top) with a non-answer toy, e.g. stacking rings or a little xylophone.
2. **Letter/number pieces (ages 5–7) are cream on a cream room.**
   - **Measured:** glyph fill ≈ #FAF8F2 vs wall #F6EBDC is **1.11:1**. Only the ~3 px blue-grey outline carries them.
   - **Worst case:** iPhone portrait, where the upper tray row stands in front of the busy shelf/dollhouse (`glyphs_zoom_ip-p-age6.png`; age 5 letters and age 6/7 numbers on every viewport). This breaks §D's "answers pop, background calmer".
   - **Fix:** a solid non-cream face, e.g. warm wood #C98D52 with a cream #FFF7E6 rim, or navy #34477A with a white rim. Target ≥ 3:1 vs #F6EBDC, and ≥ 3:1 vs the night wall (124,123,152) when using a light rim.
3. **The counting "buttons" (ages ≤ 4) are low contrast, and every piece has the same square silhouette.**
   - **Contrast:** cream buttons #F3E3C3 on powder-blue plaque #C9D9E8 give **1.14:1**.
   - **Size:** each button is about 20–24 CSS px across on iPhone (`buttons_zoom_ip-p.png`).
   - **Silhouette:** the shadow is the same rounded square for n = 1…5, with light discs inside (`T-ip-p-age4.png`). D.2 asked for "the SHADOW shows n separate buttons", but the code (`puzzle_art.js` ~l.530) chose a plaque instead.
   - **Fix:**
     - Darken the plaque to #8FA7C2 (base) / #6F86AA (edge), or make the buttons warm brown #B98A55 with cream holes. Either gives ≥ 2.5:1.
     - Raise BR 20 → 26 design units. In the n = 5 layout the closest centres are 66.6 apart, so the gap stays ≥ 14 units.
4. **The wind-up mouse still uses the cloud-lamb perch rules, not "the floor in front of the shelf" (D.1/D.3).** See `mouse_ledge_portrait.png` and `mouse_ledge_landscape.png`.
   - **pad-p:** it rides on top of the speech bubble. Box x 196–292, y 50–134 logical, floating in front of the window and overlapping the bubble top (y 131) by 3 px.
   - **ip-p:** it walks on the board's bottom frame (feet at y≈955, 20 px inside the picture).
   - **ip-l / pad-l:** it walks on the bottom frame and overlaps an open slot.
     - ip-l: box 744–840 × 315–399 vs slot s0 box 640–774 × 229–363 → **30×48 logical px**.
     - pad-l: box 458–554 × 354–438 vs slot s0 481–593 × 290–402 → **73×48 logical px**.
   - **Fix:** use the skirting/floor strip behind the easel legs (y = board bottom + frame + ~30, between Lulu's box + 20 and the chest − 20), where nothing is tappable. At least add every open slot box (+30 px pad) to the `cut()` keep-outs of the bottom-frame ledge in `world._perch`.
5. **The title tagline runs into the right safe area on iPhone landscape.**
   - EN spans x 195–826 CSS and VI spans 193–828, while the safe right edge is 805 (inset 47). That is **21–23 px** inside the notch/rounded-corner zone (`ip-l-en-01-title.png`).
   - **Fix:** on `#tagline`, set `max-width: calc(100vw - var(--sa-l) - var(--sa-r) - 32px)`, or wrap it to 2 lines when `max-height: 500px`.

## P3
1. **The HUD star chip overlaps the board frame's top-right corner in landscape.**
   - ip-l: by 21×95 logical (≈11×52 CSS). Board x 336 + w 628 + frame 22 = 986 vs HUD x 965 (animals/playmat rounds, `ip-l-season1-animals.png`).
   - pad-l: by 13×43 logical.
   - Fix: clamp the board's x1 to `hud.x − 12` whenever the HUD's bottom is below `board.y − frame`.
2. **The iPhone landscape bubble is too small for age 6–7 prompts.**
   - The column is 206×117 logical (≈112×64 CSS), so the font auto-shrinks to **12.15 CSS px**. VI prompts run 4–5 lines (`vi_bubbles_ip-l.png`).
   - Equations break across lines ("2 + / 10", "10 − / 1").
   - Fix: make the bubble column 240 logical wide (min font 14 CSS), and join numbers to operators with U+00A0 in the `p.add` / `p.sub` strings.
3. **The chapter banner and the bubble show the same text** ("Colour Pieces" / "Mảnh ghép sắc màu") on every viewport. Fix: hide the bubble during `intro`, or say "Chapter 1!" there.
4. **On iPhone portrait the window is almost fully covered.**
   - The HUD (y 104–207 logical) and the full-width bubble (y 223–347) cover ~85 % of the window, leaving a ~16 px strip of sky. Morning and noon look nearly the same (`moods_ip-p.png`). Sunset and night still read through the room tint.
   - Fix: in portrait, move the far layer so the window panes sit in the gap above the board, or make the noon/morning difference show in the room (stronger morning beams, a visible noon sun patch on the floor).
5. **Answer colours have low luminance contrast against the night wall** (124,123,152): red 1.07:1, blue 1.20:1, green 1.21:1. They still read by hue and outline. The "warm lamp pool" in D.1 is not visible behind the tray. Fix: a radial pool rgba(255,214,150,0.25), r ≈ 1.6×item, behind each tray row at night.
6. **Night-light glow:** the core is pure white (255,255,255) over ≈30 px at pad-l (x≈190–215, y≈327), right beside the board frame, like a lens flare (`nightlight_glow_pad-l.png`). Fix: core colour #E8E0FF at alpha ≤ 0.55, radius −30 %.
7. **Piece size at ages 6–7 on iPhone:** pieces are drawn at 66–68 CSS px (172 flags; the hit circles are fine). Fix: item 96 → 104 logical at ages 6+ when `phone`.
8. **Glyph pieces float above their wooden stand foot:** a ~8 CSS px gap (`glyphs_zoom_ip-p-age6.png`). Fix: anchor the foot to the glyph's bbox bottom with sink 0.10×size, as for the other pieces.
9. **The toy hippo bubble machine sits over the board frame's bottom-right corner** on ip-p/pad-p (~20–30 px). Fix: keep `w.fish` ≥ frame + 8 px clear of the board rect.
10. **The open chest lid reads as a pale, see-through panel** (an empty frame shape) in the chest-pop shots. Fix: draw the inside face of the lid in darker blue wood #7E95B0 with a 0.05×item thickness edge.
11. **On the iPhone landscape done screen, the parade duck is half under the done panel** (x≈480, y≈330 CSS).
12. **Small targets:**
    - `#btnPause` is 56×56 CSS. Suggest 64 for kids.
    - Settings chips are 56×44 (parents only, acceptable).
    - The VI mic pill wraps to 2 lines on ip-p and is 48 px tall on ip-l.
13. **Leftover cloud-land text (docs/comments only, nothing shown in the game):**
    - `README.md`: the whole intro still describes Cloud Land, the panda, the balloon and bamboo.
    - `bear-toybox-puzzle/CLAUDE.md`: title "Lulu's Cloud Puzzle · Gấu Trúc Lulu Ghép Tranh Mây", plus the goal and stack text.
    - `puzzle_art.js` header: l.7 "eggs = RAINDROPS", l.38 "drawFlower … bamboo patch plant".
    - `tests/visual/screens.js` and `moods.js`: old mood and scene names (sunny/rain, beds/shed/orchard, boot, ladybird).
    - The env file names `cloud_a/b.svg` are intended (clouds seen through the window).
14. **App icon:** Lulu holds a saturated answer-blue star. D.5's title pose asks for a cream piece. Cosmetic.
