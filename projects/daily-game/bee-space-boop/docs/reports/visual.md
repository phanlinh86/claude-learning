# Visual QA — Hum's Cupcake Moons (2026-12-29)

Report only: no game files were changed. Captures were made with Playwright against `game/` served by `python3 -m http.server`.
- `tests/visual/capture.js` (from the fork, now reads `GAME_URL`) → `tests/out/visual/` (136 files): every screen on desk 1280×720, phone 844×390 (DPR 3, touch), iPad 1024×768, iPad portrait 1024×1366 and phone portrait 390×844; every moon; moon sign; whoosh sheets; flight, landing, dizzy, pop/boop/wake sheets; deutan and grey sims; custom pictures.
- `tests/visual/capture_hum.js` (new) → `tests/out/visual2/` (39 files): Hum at size 1 and 5 at home and on back-row and front-row critters (L0 and L2, desk and phone); wing-flap and bank close-ups at sizes 1 and 5; landing and munch at size 3; Big Buzz at size 5; grow and shrink; waking a napper at size 5; the real moon whoosh after a level-up; "+N" placement on phone; the portrait rotate card; the Score Card.

Run: `cd game && python3 -m http.server 8765 &` then `GAME_URL=http://localhost:8765/index.html node tests/visual/capture.js` (and the same for `capture_hum.js`).
Coordinates are logical stage px (960×540) unless marked CSS px.

## P1: fix before release

1. **Big Buzz text pile-up covers Hum and the hugged critter.** At size 5 a Big Buzz (7 catches) spawns 7 "+50 ×5" texts, "Golden! +250 ×5", "Combo 10!" and "Big Buzz! ×7" all in the same 0.1 s. Every buzz text is placed at `(e.x, max(120, e.y − 150))` (render.js:199). On L2:
   - the back row (y 280) gives texts at y 130, which is on the hive pod and Hum's home;
   - the front-centre critter (480, 480) gives its text at (480, 330), right on the critter Hum is hugging (hole 4, head 278) and under Hum's body;
   - the gold text at the back right (630, 130) runs into the back-centre "+50" ("+5CGolden! +250");
   - "Combo 10!" at (300, 118) (render.js:221) overlaps the back-left "+50" at (330, 130).

   For about 0.7 s it reads as an unreadable cluster of numbers on top of Hum. Screenshot: `tests/out/visual2/desk_bigbuzz_size5_L2.jpg` (frames 0.00–0.48).
   Suggestion: for buzz catches show no per-critter "+N" (or a small sparkle only) and put the total in the one "Big Buzz! ×7 +350" text; keep "Combo" quiet during a buzz.

## P2: should fix

2. **Hum's wing is cut off at the top of the screen at size 4–5.** At home (anchor y 146), size 5 (S 1.4, sc 1.05), the front wing hinge sits at y ≈ 146 − 80·1.05 = 62. The wing is about 88 px long (60·1.4 × 45·1.4 sprite), so on the upstroke the tip reaches y ≈ −26. On 16:9 desktop and every landscape phone (the stage fills the height) the tip is clipped at screen y 0 on every beat. Screenshots: `tests/out/visual2/desk_size5_L0_home.png`, `tests/out/visual2/phone_size5_L2_home.png`, `tests/out/visual2/desk_wings_size5.jpg` (row 1).
   Code: `wing()` render.js:457–462, amplitude `amp 0.5` and `an = −0.15 + amp·sin` at render.js:458.
   Suggestion: lower the home anchor as size grows (e.g. `HOME.y + 6·(size−1)`), or cap `an` at about 0.25 when S > 1.2, or scale the wing by `√S` instead of `S`.
3. **"Oops! Size N" is hidden behind Hum.** The shrink text goes to `(clamp(z.x), max(110, z.y − 140))` = (480, 110) (render.js:213). Hum is at home (dizzy), and texts are drawn before Hum (`_fx()` render.js:318, then `_pip()` render.js:319). So only "Oo" and "3" show on either side of her body for about 0.6 s. The child never reads why she shrank. Screenshots: `tests/out/visual2/desk_grow_shrink.jpg` (shrink rows), `tests/out/visual2/desk_wake_size5.jpg`, `tests/out/visual/desk_dizzy_sheet.jpg`.
   Suggestion: put the text beside the pod (x 480 ± 150, y 120) or above the HUD band, or draw it after `_pip`.
4. **"Shh… napping!" covers the woken critter's face, or the face of the critter behind it.** It is placed at `(e.x, max(230, e.y − 84))` (render.js:216). Back row L0: y 246, on the woken critter's eyes (head ≈ 234). Back row L2: y 230, on the chick's shell, touching the hive pod. Mid row L2: y 291, over the back-centre critter's face. Screenshots: `tests/out/visual/phone_wrong_mid.png`, `tests/out/visual2/desk_wake_size5.jpg`, `tests/out/visual/desk_toy_pop_boop_wake_sheet.jpg` (row 3).
   Suggestion: put it beside the critter (`x ± 120`, like the "+N" texts) or under the crater (`y + 40`).
5. **The "+N" text lands on a neighbouring critter.** A front-row catch puts the text at `(x ± 112, y − 100)` (render.js:199). L1 hole 5 (375, 460) gives (487, 360), on top of back-row hole 2 (565, 315) and its cupcake. A child aiming at that critter sees a number on it. Screenshot: `tests/out/visual2/phone_texts_L1_size4.png`.
   Suggestion: for the front row use `y − 40` (beside the head, below the back-row bodies), or pick the side with no awake neighbour.
6. **The iPad portrait (1024×1366) HUD buttons cover the growth meter's "×N".** `hudCompact` assumes the pause and sound buttons are 112 CSS px wide (render.js:60). In portrait, `--u` = min(1.55vw, 1.05vh) (style.css:217), which makes `#hud` 155 px wide: its left edge is at 849 CSS px while the meter ends at 883 CSS px (logical 828), a 34 px overlap. The "×1" multiplier is hidden. Measured: 1024×768 is fine (899 vs 880); 1280×720 desktop is fine (1124 vs 1104). Screenshot: `tests/out/visual/ipadP_play_L3.png`.
   Suggestion: measure `#hud.getBoundingClientRect().width` instead of the constant 112.
7. **Gold cupcake on the yellow space chick barely shows.** The chick is `#ffe14d`/`#f5c21a`; the gold frosting is `#ffd23f`/`#f2ad16`, the same hue. It reads only by the white star and the gold glow. Under deutan both the pink and the gold cupcake turn yellow-green, the same as the chick; in grey both cupcakes are mid-grey. The cherry vs star topper (about 8 px at phone size) is the only cue. Screenshots: `tests/out/visual/desk_play_L0.png` (back-right chick), `tests/out/visual/phone_L0_deutan.png`, `tests/out/visual/phone_L1_gray.png`.
   Suggestion: give the gold cupcake a darker orange wrapper or outline (`#c46a00`) and a bigger white star, or add a light rim behind the cupcake when the holder is a chick.
8. **Nine-hole moons (comet and jelly): the critters in a column hide each other.** The mid-row head top (by 375 → 375 + 21.75 − 130.5 ≈ 266) covers the back critter's paws and cupcake (centre ≈ 258). The front-row alien's eye stalks (≈ 345) cover the mid critter's cupcake wrapper (centre ≈ 348). This is worst with aliens, whose eyes stick out sideways. Screenshots: `tests/out/visual/desk_play_L2.png`, `tests/out/visual/phone_play_L2.png` (centre column).
   Suggestion: raise the back and mid rows by about 15 px or shift the mid row ±20 px in x (World.LAYOUTS[2/3]). At least make sure a gold cupcake is never fully covered.
9. **A size-5 Hum on a front critter hides the critter behind her.** On L2 at hole 8, Hum's body (about 170×150 px) covers the mid-right napper at hole 5 almost completely for the munch (about 0.3 s). Screenshot: `tests/out/visual2/desk_size5_L2_front.png`. This is acceptable because it is short, but she is the biggest thing on screen, so the next tap target is hidden. Suggestion: return a little sooner at size ≥ 4, or draw her at 0.9 alpha while munching.
10. **Title: the logo is drawn right over Hum.** "Cupcake" runs through Hum's body at every size: desk (Hum at about (640, 140) CSS px), phone landscape, and portrait (where only her stripes show between the title and the subtitle). Screenshots: `tests/out/visual/desk_title.png`, `tests/out/visual/phone_title.png`, `tests/out/visual/phoneP_title.png`. Suggestion: move the logo up (no HUD on the title screen) or use a title-only Hum position (e.g. hovering left of the logo).
11. **Old toy-shop words are left in the project docs.** `CLAUDE.md` (Goal, Status, Stack: Quill, coins, toy boxes, gravity floors, piggy bank) and `README.md` lines 3–15 (hedgehog-toy-tower play URL, coins, floors, Sky trick) still describe the fork. The game UI itself is clean: no Quill, coin, floor or toy text appears on any screen I captured.

## P3: polish

12. "Moon cleared! +50" (render.js:222, y 190, `big`) overlaps the hive pod and Hum's legs for 0.3 s at the start of the whoosh. Screenshot: `tests/out/visual2/desk_moon_transition.jpg` (frame 0.00). The whoosh itself looks good: the old moon slides down, the new one comes from above, and Hum and the pod stay steady.
13. The moon sign (render.js:624, y 512, h 58) spans y 483–541, so on iPhone landscape it sits on the home-indicator strip and covers the front-centre crater rim and paws. Screenshot: `tests/out/visual/phone_banner_L2_0.6.png`. Suggestion: y 500 plus the bottom safe inset.
14. Game over on phone portrait: the stats line breaks inside "Big / Buzzes: 0". Screenshot: `tests/out/visual/phoneP_over.png`. Use `white-space:nowrap` per stat item.
15. Score Card: the cover-cropped game canvas behind the title shows the hearts, honey pot and Hum's wing cut at the edges behind "Hum's Cupcake Moons" (extras.js:130). Screenshot: `tests/out/visual2/desk_scorecard.png`. Suggestion: draw the frame without the HUD or blur it. The card shows "Best: 0" because test runs never save a best score; that is expected.
16. Change Pictures: the "Picture saved on this device!" toast sits right on the panel title (`tests/out/visual/phone_custom_filled.png`). The Moon Meadow card shows "Original" while the other three moon cards do not (`tests/out/visual/desk_custom.png`), so the row heights differ.
17. Custom critter nappers are shown only by 0.75 alpha and "z"s, with no nightcap (render.js:407). Awake photo critters always hold a cupcake, so it is still readable, but a small cap overlay would match the default art. Custom Hum's wings are mostly hidden behind the round photo frame (render.js:470): only one faint wing shows. Screenshots: `tests/out/visual/phone_custom_play_L0.png`, `tests/out/visual/desk_custom_hop.png`.
18. A woken critter ("wow" face) loses its nightcap (known from the fork). Screenshot: `tests/out/visual/desk_toy_pop_boop_wake_sheet.jpg` (row 3).
19. The Big Buzz ring ellipse (r 245 × 152 at size 5) goes past the bottom of the stage on front-row targets. That is harmless, but the ring is faint (`#ffe27a`, 4 px) on the pale comet and meadow ground. Screenshot: `tests/out/visual2/desk_size5_L2_front.png`.

## Checked and OK
- **Wings:** attached correctly at both sizes (hinges on her back behind the antennae, back wing darker, ghost wing in flight). The face flips with the flight direction and the bank tilts nose-down toward the target (tilt up to −0.32). See `tests/out/visual2/desk_wings_size1.jpg` and `tests/out/visual2/desk_wings_size5.jpg`.
- **Landing and munch:** squash 1.0 → 0.15 over 0.2 s, crumbs in little arcs, pink catch ring, "+N" beside Hum and not under her (`tests/out/visual2/desk_land_munch_size3.jpg`). The flight arc swoops up and drops in (`tests/out/visual/desk_ollie_L0_sheet.jpg`).
- **Awake vs napping:** clear at phone size and in deutan and grey (open eyes + cupcake + glow vs closed eyes + nightcap + "z"). Even at pop height 0.45 the nightcaps show (`tests/out/visual/phone_half_up.png`).
- **HUD safe areas:** HUD inside the safe areas on phone landscape and portrait (compact second row in portrait); nothing at top centre. At size 5 on the back row (L2, anchor y 192) Hum's body stays below the HUD band.
- **Screens:** the portrait rotate card works (`tests/out/visual2/phoneP_rotate_card.png`). Pause, How to Play and Settings fit on all five viewports.

## Screenshot index
`tests/out/visual/` (fork capture script) and `tests/out/visual2/` (Hum-specific capture). Both are gitignored build outputs; re-run the scripts to recreate them.
