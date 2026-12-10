# Visual QA — Bao's Comet Nursery (2026-12-10)

Report only: nothing in `game/`, `tools/` or `app/` was changed.

**How the images were made:** `node tests/visual/capture.js` was rewritten for the space fork. It no longer uses wind or seasons. Zones are now sunny/meteor/breeze/comet, there is a `D.lvl()` helper that sets the level and its gravity, a `gravity` section replaces the `wind` section, custom pictures go through the real file inputs, there is an `over` section, and phones use DPR 3. Two helpers were added:
- `node tests/visual/gauge_live.js` records the gauge needle at the real frame rate.
- `node tests/visual/gameover.js` films a real Hard game over.

All images are in `tests/out/visual/` (≈170 PNGs plus `metrics.json` and `gauge_live.json`). The 4 viewports are 960×540, 1366×1024 iPad, 390×844 and 844×390 phones (DPR 3, with a simulated notch and home-bar inset, shown in magenta). Every image listed below was looked at.

## Verdict
**No P1.** The game reads well and looks cosy:
- The 8 eggs are clear on the pod back panel. Galaxy (kind 7) has a pale rim and white stars, so it reads well (`read_*_nest.png`).
- Bao reads on every sky. His cream body is 7.0–11.5 : 1 against the sky.
- The banner and the "Gravity shift!" pill sit inside the pod and below Bao.
- The gauge needle reaches the right angle at runtime.
- The HUD stays inside the safe areas on all 4 viewports.
- Nothing is scary.

There are 7 P2s worth fixing before shipping and 12 P3s.

## P1 — blocks shipping
None.

## P2 — should fix

1. **The sun and planets sit right under the HUD panels on every level.**
   - Sky art puts each big body exactly where the score card or Next bubble is drawn: `tools/art-environment/gen.js:175` sunny sun (790,140) r 68, `:190` ringed planet (175,150) r 62 under the Next bubble, `:192` meteor moon (815,105), `:214` breeze planet (845,86), `:231` comet moon (790,150).
   - The pills are only `rgba(18,16,48,0.5)` / `0.45` (`game/js/render.js:416`, `:423`), so the sun's face shows through. On a phone in landscape the face sits right behind "best 0" (`screen_phoneL_play_hint.png`, `read_sunny_hud.png`). In Meteor Drizzle the planet ring crosses the Next bubble (`season_1_meteor_half.png`, `view_phoneL_meteor.png`).
   - Fix (a): raise both pill alphas to **0.78** and add a 1.5 px `rgba(255,255,255,0.18)` stroke.
   - Fix (b): move the bodies off the HUD. For example, put the sun at about (250,48) r 44, and the ringed planet at about (250,60) r 40 with the ring tilted −16. The strip above the Next bubble and left of Bao's lane (x 200–280, y 0–80) is free on 960×540 and on iPad.
   - Also: the sunny progress-bar fill uses `pal.accent #f3b49c` (`render.js:427`). Over the peach sun the bar almost disappears, so use `#7fe0c4` for sunny or draw a dark 2 px track outline.

2. **Floating "+N" and "Combo ×N!" texts land on Bao and the drop point when a merge happens high up.**
   - `text()` only clamps y to `topHud + 40` (`render.js:492`). A merge near the line puts "+22" or "+32" on Bao's helmet, and "Combo ×6!" sits over the held egg for about 1 s (`sheet_gameover.png` frames 750–2500 ms).
   - Fix: in `text()`, when the text box overlaps Bao's box (`|x − sx(bao.x)| < 1.6u` and `y < sy(10.6)`), move the text down to `sy(10.2)`, or to the side by ±2.4 u away from Bao.

3. **"Hatched! +100" covers the golden egg's face during its crack beat.**
   - It is spawned at the hatch event, at `min(sy(0.8), Y + 1.7u)` (`render.js:464`). The golden egg has r = 2.1 u, so the text lands on the lower third of the egg while it trembles and cracks (`hatch_frame04.png`). The pop only comes 0.45 s later.
   - Fix: queue the text until `h.t >= 0` (in `update()`, at the same place as the burst) and place it at `Y - 2.6u` (above the egg).
   - Note: the text colour `#ffe08a` is gold. That is OK because the text is about the gold egg.

4. **Phone-landscape canvas labels are 9–11 CSS px.**
   - `_label()` sizes by `size·max(0.85, sc)` only (`render.js:404`), and the hint uses 17 (`render.js:645`). At 844×390 the canvas shows at 0.72×, so sizes come out at:

     | Label | Size on screen |
     |---|---|
     | "Gravity" | 9 px |
     | "Next" | 10 px |
     | "0.6 g floaty" | 11 px |
     | "Slide to move Bao, let go to drop!" | 11 px |

   - That is too small for a 4–6-year-old (`screen_phoneL_play_hint.png`).
   - Fix: multiply by the same `z = clamp(0.95/cssScale, 1, 1.4)` the score card uses, so the labels grow to 13–15 CSS px.

5. **Phone landscape: the Beep-rescues pill overlaps the gravity gauge panel** by about 4 × 22 CSS px (`screen_phoneL_play_hint.png`, two Beeps on Easy).
   - The gauge panel sits at `sy(5.4)` (`render.js:345`), while the score card and pill stack down from `sy(12.9)` with `z = 1.32`.
   - Fix: `sock.y = max(sy(5.4), scoreBottom + 0.62·W + 10)`, where `scoreBottom` = the pill bottom saved in `drawScore` (store it next to `_scoreBox`).

6. **Deuteranopia: Mars (6) turns olive-gold and looks like the Golden Sun (8).**
   - Mars `#ff8a62` (stripes `#c9472c`) next to Golden `#ffe28a` / `#d8961f`.
   - In the pod they still differ by stripes vs. rays and by size (1.50 vs 2.10 u). In the ladder at ~22 px both read as small yellow eggs (`cvd_deut_sunny.png`, `cvd_prot_comet.png`).
   - Fix: make Mars clearly darker than gold. A body around `#e2603f` with a deep `#9e3020` stripe gives a lightness gap of about 25 L* under deuteranopia. Bubblegum (3) and Nebula (5) both turn grey; their crater spots vs. swirl patterns still tell them apart at pod size.

7. **Solar Breeze sky: the middle aurora curtain has hard straight edges at x 300 and x 660.**
   - `curtain(300, 660, …)` (`tools/art-environment/gen.js:211`) ends its rays with vertical cuts. Behind Bao it reads as a dark rectangular panel (`zoom_breeze_sky_seam.png`, `season_2_breeze_half.png`).
   - Fix: fade the ray opacity to 0 over the last 40 px at each end (a horizontal linearGradient used as the ray fill), or round the hem down into the ends.

## P3 — polish

1. The gauge scale does not match the spec.
   - `render.js:384` maps ±0.6 g to ±120°. The comment says "1.6 g → +120°"; DESIGN §4 says 1.4 g → +120°.
   - As a result 1.3 g "heavy" sits only 20° into the coral arc (+60°). For comparison, 0.6 g sits at −80° and 0.45 g at −110° (`gauge_live.json`, `gauge_live_phoneP_2.png`).
   - Fix: use `/0.4` above 1 g, which puts 1.3 g at +90°.
2. The needle's "spring overshoot" is not visible.
   - The needle follows the eased `grav.g`, so it overshoots by only 1–3° (trace in `gauge_live.json`).
   - It also integrates inside `draw()` using `this._dt`, which goes stale while paused (`render.js:386`).
   - Fix: kick the needle on the `gravity` event (`_needleV += ±4 rad/s`), or spring toward `grav.target`.
3. Bao is small next to the big eggs.
   - At 960×540 he shows as about 50 px of visible body (2.6 u box, `render.js:30`), while the Golden egg is 160 px.
   - His face reads fine (`read_*_bao.png`). Going to 2.9–3.0 u would make him feel like the hero. His top stays below the frame (`BAO_Y + 0.44·3.0 = 13.9 < 14.0`).
4. Bao's charcoal limbs and ears (`#3b3346`) are only 1.0–1.6 : 1 against the night skies (`metrics.json` `baoDarkVsSky`). Add a 2 px `#8f86b0` rim light on the dark parts in `tools/art-characters/gen.js`.
5. Breeze ambient `ribbon`s swarm right around Bao's flight band (y 0.06–0.42 H, `game/js/weather.js:130`) and are green like his jetpack. Keep them out of x ∈ [pod] for y < sy(11), or drop their alpha to 0.3 there.
6. The `level` burst (30 shower sprites, `layer: 'front'` by default, `weather.js:255`) falls in front of Bao and the drop point for 2–3 s. Use `layer: 'back'`, or skip the drop column ±1 u.
7. "Uh-oh, too high!" and "Combo ×5!" overlap each other, because combo texts skip the stacking rule (`render.js:493`) (`sheet_gameover.png` 1000–1500 ms).
8. On the phone-portrait title, the translucent title card's top edge cuts across the demo Bao, and the star-light cable runs behind "Comet" (`screen_phoneP_title.png`). Push the card down by about 60 px, or keep the demo Bao away from the card's top band.
9. In How to Play, the gauge icon has no needle, so it reads as an empty dial, and the star-light line icon is a faint 2 px strip (`screen_phoneL_how.png`). Add a needle (a static SVG version, `gauge_icon.svg`) and make the vine icon about 2× taller.
10. Change Pictures on phone portrait:
    - The cards are 3 + 2 + 1 with uneven widths, and "Sunny Moonbase" wraps.
    - Disabled "Reset" is white on about `#d8d4d8`, roughly 1.3 : 1 (`screen_phoneP_pictures.png`).
    - Fix: use 2 columns, and give disabled buttons `#8a8590` text.
11. Custom egg rings: Galaxy `#8f9cf0` vs Comet `#8fd0f4` vs Ringed `#b7a2ec` (`KCOL`, `render.js:23`) nearly match under deuteranopia. The kind pips still separate them (`custom_desk_play.png`). Consider a darker Galaxy ring, `#4b55b8`, which also matches the real Galaxy art.
12. Game-over UI: the score numbers are orange-gold and the medal placeholder is beige-gold (`screen_*_over.png`). This is UI, not an egg, so it is acceptable, but a coral score colour would keep gold for kind 8.
    - The project `CLAUDE.md` is stale: it still describes the forest fork (Golden Dragon, wind rules, 11-25). That is a docs issue, not a visual one.

## Checked and fine
- **Egg readability on the back panel** (`metrics.json` `eggVsBack`, based on the ring colours): 10.6 / 7.3 / 5.6 / 5.5 / 6.6 / 5.3 / 4.8 / 7.5 : 1. In the art, Galaxy has a pale rim (`#d4daff`) and white stars, so it reads (`read_*_nest.png`, `view_ipad_comet.png`).
- **Jitter:** a settled half pod moves 0 u / 0 rad in 1 s.
- **Gravity transition:** a 1.2 s crossfade, then the banner "Level N / zone / hint / Gravity shift! Floaty|Heavy eggs!" inside the pod, under the star-lights, never on Bao. The needle settles at the target in about 1.25 s on all viewports (`grav_*_{300,700,1500}ms.png`).
- **Drop motion:** at 0.45 g the egg is still falling at 1.2 s; at 1.3 g it lands at about 0.8 s. The guide dots are tinted cyan for floaty and peach for heavy (`sheet_drop_045g.png`, `sheet_drop_130g.png`, `drop_guide_*.png`).
- **Merge pop, combo and level-up** look good (`sheet_merge.png`, `sheet_combo.png`, `sheet_levelup.png`).
- **Hatch:** a shake and crack beat, then a flash, shell halves, and the lilac moon-chick waving off to the top-right. The chick passes over the score card, which is fine (`sheet_hatch.png`).
- **Rescue:** the danger warning pill, Bao's worry face, Beep circling the line, and ghost eggs fading up all look right (`full_warning.png`, `sheet_rescue.png`, `rescue_frame_mid.png`).
- **Game over on Hard:** the pod freezes for about 1.6 s, then the "What a cosy pod!" panel appears. Nothing is harsh (`sheet_gameover_real.png`, `gameover_real_screen.png`).
- **Every screen** fits on all 4 viewports and the Done/OK buttons are reachable (`screen_{desk,ipad,phoneP,phoneL}_{title,how,settings,pictures,pause,over}[_bottom].png`).
- **Custom pictures** loaded through the real Choose… file inputs: a photo for the hero and the Sunny background, and a drawing for the egg. All three work, the round option works, and each kind keeps its ring and pips (`custom_{desk,phoneP,phoneL}_*.png`).
- **Gold** is used only by the Golden Sun egg in the art. The sun is peach/cream and the jet flames are coral.

## Screenshot index (`tests/out/visual/`)
- **Screens:** `screen_<view>_<screen>.png` (view ∈ desk, ipad, phoneP, phoneL)
- **Levels:**
  - `season_<n>_<zone>_half.png`
  - `view_<ipad|phoneP|phoneL>_<zone>.png`
  - `read_<zone>_{nest,bao,hud}.png`
  - `cvd_{deut,prot}_<zone>.png`
- **Gravity:**
  - `grav_<view>_<from>_to_<to>_<ms>ms.png`
  - `gauge_desk_<zone>.png`
  - `gauge_live_<desk|phoneP>_<0-3>.png`
  - `drop_guide_{045,130}g.png`
  - `sheet_drop_{045,130}g.png`
- **Events:**
  - `sheet_{merge,combo,hatch,levelup,rescue,drop,gameover,gameover_real}.png`
  - `hatch_frame{04,12}.png`
  - `levelup_frame{06,12}.png`
  - `full_warning.png`
  - `rescue_frame_mid.png`
  - `gameover_real_{warn,first,screen}.png`
  - `zoom_breeze_sky_seam.png`
- **Custom:** `custom_{desk,phoneP,phoneL}_{screen,screen_bottom,play,round}.png`, `custom_desk_zoom.png`, `input_{photo,drawing}.png`

**Not verified:**
- Real iPhone or iPad hardware: safe areas were simulated with CSS insets.
- The ambient particle density over long play.
- A level-4 → loop-back gravity shift on screen. The renderer path is the same as for the other shifts.
