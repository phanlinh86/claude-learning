# Visual QA report — Miu's Kitchen Band (2026-12-12)

**Scope.** `node tests/visual/screens.js` run with 4 viewports (iPhone 393×852 / 852×393 with notch insets 59/0/34/0 and
0/59/21/59, iPad 820×1180 / 1180×820 with 24/0/20/0), EN + VI, DPR 1. It covered title, settings (parent gate), chapter
banner, play (wrong / right / cookie light / hint), chick + flap, robin, pause, song ask / wave / frying pan, beat mode +
recipe card, rainbow + soap bubbles, singing animal, Talk time, level end and session done. It also ran every topic in the
age 3/4/5/7 pools in their chapter moods, a Talk time per age, and 5 colour-critical rounds × 4 moods. That is 452 shots
in `tests/out/visual/`, plus `geometry-*.json` and `issues-*.txt`. I took extra 3× close-ups with a scratch script
(`tests/out/zoom/`). Key shots are in `docs/reports/shots/`.

`tests/visual/screens.js` changes: I renamed stale shots (`09-seal-pup` → `09-chick`, `09b-seal-clap` →
`09b-chick-flap`, `10-puffin` → `10-robin`, `17-rainbow-snowflakes` → `17-rainbow-bubbles`). I added `17b-animal-sing`
and a Talk-time shot per age in the topics sweep. Issue texts now use kitchen names (pot holder / wall / counter / cookie
light). Defaults are now 4 devices (`tall` only on request) and ages 3,4,5,7.

**Overall.** The art is clean and cute, and it looks consistent. Pot colours read well on all 4 moods
(`ip-p-mood2-age5-colors.png` is the reference for "good"). Shape emblems, letters and numerals are big. Rain stays
inside the panes. The chick, robin, bubbles and singing animals look right. Talk choices are pictures at ages ≤ 5. All
buttons are ≥ 44 px, and Talk choices on phone are ≥ 106×108 CSS px. Nothing covers Miu or the frying pan, and no drum
or cookie light sits under the bubble or HUD; the probe found 0 overlap issues. VI text never clips. No ice words appear
anywhere in the UI.

## P1
None. Every screen is playable and readable on all 4 viewports in both languages.

## P2
1. **iPad portrait title: the VI logo wraps to 3 lines and the star/age pill covers the middle title pot.**
   - Shot: `shots/pad-p-vi-01-title.png`. "Ban Nhạc Nhà / Bếp" leaves "Bếp" alone on line 3. The logo is ~108 px font,
     and `.logo max-width: 80vw` = 656 px.
   - The pill "★ 0 · Tuổi 4" (≈ x 316–504, y 655–697 CSS) sits on top of the cream star pot's lid and rim (pot ≈ y 645–735).
   - Fix, `game/css/style.css` (portrait block): `.logo { font-size: clamp(44px, 9 * var(--u), 92px); max-width: 92vw; }`.
     Also stop the break inside the name by setting `white-space: nowrap` on `#logo2` with a smaller size, or use a
     `<br>`-free VI string.
   - Fix, `render.js` `_titleScene`: lower the 3 title pots on portrait iPad by ≈ 60 px (or put the drum row under the pill
     at `pill.bottom + 16`). Either way the pill must not cover a pot.
2. **Landscape (iPhone + iPad): the pot shelves sit low, in front of the backsplash, ovens, sink and bread basket.**
   - Shots: `shots/pad-l-en-04-play.png` and `shots/ip-l-en-08-hint.png`. The yellow pot's shelf is drawn over the
     bread basket and the oven mouth. The blue pot sits in front of the second oven. The big stock pot's shelf (beat mode)
     sits on the basket.
   - In pad-l the pots stand at y ≈ 1100–1230 of 1413 (sheet scale), well below the window sills. That leaves ≈ 150 px of
     empty wall between the cookie lights and the lids.
   - The result looks cluttered and doesn't read as "pots on wall shelves". On iPhone landscape the dark oven arch behind a
     pot also lowers its outline contrast.
   - Fix, `game/js/world.js` `layoutTier` (non-beat branch, `lowest - 2*cfg.stagger >= highest`): centre the band in
     landscape too, the same way portrait does: `L.base = clamp(vmid + 0.27*u, highest + cfg.stagger, lowest - cfg.stagger)`.
     Do the same for beat mode (`L.base` with `vmid`). Then run `node tools/check_kitchen.js`.
   - Also, or instead: in `tools/env_scenes.js` / the mid-layer RECIPE, keep the ovens and basket out of the pot band's
     x-range in landscape tiles.
3. **Cookie lights are too small on phones and read as brass rings, not cookies.**
   - Shot: `shots/ip-p-cookie-lights-zoom-3x.png`. `LANTERN_R = 22` logical × s 0.546 gives a ≈ 24 CSS px cookie. The
     sprinkles (R·0.16 ≈ 2 CSS px) and scallops are invisible. A lit light only shows a ~13 px coloured bulb, so the
     "a note lights a cookie light" reward is hard to see on iPhone.
   - Fix, `game/js/render.js` (where `drawGarland` is called): pass `{ r: phone ? 34 : 26 }` (≈ 37 CSS px on iPhone).
   - Fix, `drum_art.js` `drawLantern`: make the sprinkles `R*0.24 × R*0.09`, use a thicker icing ring, and draw the lit
     halo at `R*3`. Re-check that `lanternDrop` / `noteRoom` in `KB.CONFIG` still clear the bubble.
4. **Leftover arctic text in `game/index.html` line 12 `<meta name="description">`.** It reads "boom the ice drum Miu
   the little penguin asks for … floating ice floe … ice lantern … arctic coast". This shows in link previews and Add to
   Home Screen. Fix: replace it with the manifest's description ("Music learning game with Miu the kitten baker: bong the
   kitchen pot …"). Not visual, but stale for the team: the project `CLAUDE.md` still describes "Miu's Ice Band" (penguin,
   floes, `check_sea.js`, VI "Cánh Cụt Miu").

## P3
1. **The breezy branch is drawn in front of the mullions, along the arch spoke.**
   - Shot: `shots/ip-p-breezy-branch-zoom.png`. The leaves sit on top of the cream diagonal bar, so it reads like a vine
     glued to the frame, not a tree outside.
   - Fix, `tools/art_env.js` `windowAt`: emit `branchAt(...)` before the mullions `bar(...)` (right after `townAt`).
     Also offset its control points off the spoke diagonal, e.g. `pts` y + 40, so the bars cross over the branch.
     Regenerate the `far_breezy` tiles.
2. **Hard two-tone seam on the arch reveal.** There is a vertical split at the arch top: left `p.revealD` at 0.5 opacity,
   right lighter (zoom `tests/out/zoom/c4.png`). Fix, `art_env.js` `windowAt`: replace the half-arch `revealD` path with a
   linear-gradient fill on the full reveal ring (dark top-left → clear right).
3. **Small pot in the size round is 58 CSS px visible (< 60) on iPhone portrait.** Rounds `ip-p-*-age3-2-size` and
   `age4-1-size`; hit area 109 is OK. Fix: in `KB.CONFIG` raise the small-size factor (e.g. `smallK` 0.64 → 0.70), or set
   a minimum of `60/s` logical in `world.js` where the size-topic pot sizes are set.
4. **Pot holder (cream quilt) blends into the cream or rainy wall.** Colour distance 18–29 for `ip-p-en/vi-age7-2-add`,
   `ip-p-vi-age4-2-shapes`, `ip-p-mood2-age5-colors` and `pad-p-*-age3-2-size`. Wall `#9BA9BC` in rain, quilt
   ≈ `#ADB3BB`. The brown plank still frames it, so this is mild. Fix, `drum_art.js` QUILT: use a warmer, deeper tone
   (e.g. base `#E9C9A0`, stitch `#B07D52`) or a 2 px darker outline.
5. **Pink pot is the weakest colour against the wall** (min distance 63 on breezy pad-l, wall `#D6D8CC`; 72 on sunny).
   It stays readable thanks to its outline. Fix: `KB.PALETTE.pink.base` `#FF8FC0` → `#FF6FAE`.
6. **Age-7 Talk (odd/even): the choices look inconsistent and the chips are tiny.** Shot `shots/ip-p-en-age7-talk.png`.
   7 and 9 are recipe cards with ≈ 5 px chocolate chips, but 20 is a plain card (n > 12 branch, `drawIcon` ≈ line 1327).
   Fix, `drum_art.js` `drawIcon`: for topics `add / sub / oddeven` (or any n > 6) draw the plain numeral card for every
   choice; keep chips only up to 6.
7. **A cookie light hangs on a wall sconce in iPad landscape.** `pad-l-en-04-play`: the 2nd light (x ≈ 497 CSS) overlaps
   the sconce shade. Fix: in `world.js`, nudge lights away from the sconce x positions in the mid RECIPE. Or, in
   `env_scenes.js`, lift the sconces above `garland.y + sag + 30`.
8. **Ice palette left in the CSS.** `--sky: #E6F7FF` (loading screen and page background) and `--rim: #9EC3DE`
   (blue-grey borders on the bubble, HUD and panels) are cool and icy in a warm kitchen. Fix, `style.css`:
   `--sky: #F6E7CC`, `--rim: #E3C9A4`, `--rim-d: #B99366`.
9. **Soap bubbles only float near the cord/top** (`17-rainbow-bubbles`), not "up from the sink". Fix, `world.js` fireflies
   spawn: start at the sink x / counter y and rise. Cosmetic only.
10. **Logo crosses the curtain rod** on phone portrait and iPad titles (`01-title`). Acceptable; add a soft cream glow
    behind `.logo` if it should look cleaner.

## Probe notes
- `issues-*.txt`: 9 / 0 / 5 / 2 issues (ip-p / ip-l / pad-p / pad-l). They are the pot-holder and small-pot items above.
- `pad-*-mood2/3-age3-animals-fatal` happened because the 10-minute run was killed at the end. It is not a game error:
  the same scenes pass in the topics sweep.
- No overlaps between pots and Miu, frying pan, bubble, HUD, card or notch on any viewport. Colour-pair rule passed.
  Beat card and lights clear.
