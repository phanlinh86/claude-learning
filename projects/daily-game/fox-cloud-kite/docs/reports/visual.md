# Visual QA — Fen's Kite Kingdom (2026-12-18)

Art director / visual QA pass. Report only: no game code was changed.

**How it was captured:** `node tests/visual/capture.js [screens play events gust hop bonk tail lineup custom]`. The script was rewritten for this game; the old otter-game version had colour matching, a volcano and dives. Output goes to `tests/out/visual/` (gitignored). It uses Playwright with the preinstalled Chromium and `file://`, no network. Viewports: desk 1280×720, iPhone landscape 844×390 @3x (touch), iPhone portrait 390×844 @3x (touch), iPad 1024×768 @2x (touch). The script also has these helpers: `QA.grow(n)` (clip n gems onto the tail), `QA.immortal()`, and `FK.debug.gustNow(angle)`. The gust sheets force the gust opposite the current wind, so the turn is easy to see.
There were no console errors in any section. I looked at every sheet myself. The file names below are in `tests/out/visual/`.

Overall the game looks polished. The four skies are clearly different, the gems read well on all four (topaz on Saturn too, see below), Neptune has excellent contrast, the HUD fits on every viewport, the screens don't overflow, the crossfade is smooth (0.7 s) and the hop reads well (×1.35 size, the shadow slides down-right). The problems are in the **wind cues**, which are the twist, and the **kite string**, which is the theme.

---

## P1 — must fix

### P1-1 Breezy turns back to the OLD wind just as he blows. The puffs come out of the back of his head.
- **Seen in:** `gust_breezy_l0_desk.png` frames #13–#15 and `gust_full_l3_ipad.png` #9. During the warning Breezy correctly turns to the new direction. When the gust fires, `drawBreezy` faces `w.wind`, which is the *eased current* wind and still points the old way for about 0.5–1.5 s. So he squashes to a sliver, flips back, and keeps the blowing face while `blow()` sends the puffs and streaks the *new* way, out of the back of his head. This happens on every gust whose x-direction is opposite the current wind, which is common because successive gusts differ by at least 60°.
- **Fix** in `render.js:397` (Renderer.update): after the gust, face the wind *target*, not the eased wind:
  ```js
  const T = w._windT, wd = w.gustWarn > 0 && w.windNext ? w.windNext : (T && (T.x || T.y) ? T : (w.wind || { x: 1 }));
  ```
  Optional extra: freeze `bz.face` while `bz.blow > 0.15`.

## P2 — should fix

### P2-1 The kite string is invisible; the tail reads as a caterpillar, not a kite tail
- **Seen in:** `tail_l3_desk.png`, `tail_zoom_l3.png`, `level*_desk.png` and `level*_iphoneP.png`. Tail gems are drawn at 34 px on desktop and 40 px on phones, but the Normal `trailSpacing` is only 20 px. Neighbours overlap by about 40%, so the 1.6 px string under them never shows. DESIGN §6 says the string is a visible line.
- **Fix, render only (recommended):**
  - `render.js:550` (drawWorld tail loop): draw tail gems smaller. Pass `sc * pop * wave * 0.8` (`const TAIL_K = 0.8`). That gives 27 px on desktop and 32 px on phones; loose and idle gems stay full size.
  - Thread the string through the gem **bows** and draw it **after** the gems so it sits on top. Move the string block at `render.js:533-543` below the gem loop at `render.js:545-551`. Change the point y at `render.js:531` from `- 3 - z - 12` to `- 3 - z - d*0.42`, where `d` is the drawn gem size.
  - String strokes at `render.js:535`: `[[3.2,'rgba(30,30,70,.28)'],[1.6,'rgba(255,255,255,.85)']]` → `[[4.2,'rgba(30,30,70,.35)'],[2.2,'rgba(255,255,255,.92)']]`.
- **Alternative (mechanics, needs rebalancing of bonks):** `world.js:149` normal `trailSpacing 20 → 26` (Easy 26 → 30).

### P2-2 A long straight string line sweeps across the sky on every pickup
- **Seen in:** `level2_desk.png` and `level3_desk.png`. There is a 300–450 px straight white line from the tail tip to the gem just caught next to Fen. The new gem flies from Fen to the tail end for `joinTime` 0.25 s, and the string is drawn to it the whole time. With tails of 15 or more gems this looks like a glitch line.
- **Fix** at `render.js:531`: stop the string at the first gem still joining, and let that gem fly free:
  `for (const tr of w.trail) { if (tr.join != null && tr.join < 1) break; pts.push([...]); }`
  Optionally give the flying gem a small sparkle trail.

### P2-3 The wind badge blinks between TWO different arrows during the warning
- **Seen in:** `gust_hud_l0_desk.png`. Both arrows are yellow; at 6 Hz the badge alternates ↓ (next) and ↗ (current). Meanwhile the "Whoosh!" pill shows only ↓. A 4-year-old sees two directions. After the gust the badge also snaps back to the old arrow (the current eased wind) for up to about 1 s before it swings round (`gust_full_l3_ipad.png` #6–#9).
- **Fix** at `render.js:716-720`:
  - During `warn`, always show `w.windNext`. Blink only the *intensity*: arrow and ring alpha `Math.floor(this.time*6)%2 ? 1 : 0.45`.
  - Outside the warning, use the target direction `atan2(w._windT.y, w._windT.x)` for the angle and keep `hypot(w.wind)` for the length. The badge then always agrees with Breezy and the pill.

### P2-4 No Breezy at all on iPhone portrait or other narrow screens
- **Seen in:** `level*_iphoneP.png` and `gust_full_l3_iphoneP.png`. `_decorSpots` only adds Breezy when `W > 700` (`render.js:272`), so on the most likely device for a child the twist's announcer is missing. DESIGN §6 asks for "narrow screens: next to the wind badge, small".
- **Fix:** there is no room in the portrait HUD row, so seat a small Breezy on the top-left bank inside the arena corner:
  `else out.push([ar.x0 + 40, ar.y0 + 46, 'v', 60, false]);` after `render.js:272`.
  Also add `{x: ar.x0+40, y: ar.y0+20, r: 44}` to `layout.avoid` (`render.js:128`) so no gems spawn under him. `blow()` already uses `_volc` when it exists.

### P2-5 The score shrinks to about 8 CSS px on iPhone portrait
- **Seen in:** `hud_level3_iphoneP.png`. "14820" is squeezed between the badge and the pause button, auto-shrinks to the 14 logical-px minimum (about 8–9 CSS px) and has no plate behind it. It is hard to read on the cloud bank.
- **Fix** at `render.js:694`: on narrow screens make the song bar shorter, `bw = Math.round((this.VW < 700 ? 96 : 130) * K)`. That frees about 50 px for the score. At `render.js:727` raise the minimum to `Math.max(18, …)`. Also draw a `rgba(10,30,55,.62)` rounded plate behind the score, the same as the hearts plate.

### P2-6 On iPhone landscape the wind badge covers the planet
- **Seen in:** `play_moon_iphoneL.png`. On wide screens the planet sits at `ar.x0 + W*0.30` (`render.js:270`), which is about 361 logical px, while the badge ends at about 347 px. The Moon is cut by the badge plate.
- **Fix** at `render.js:270`: `ar.x0 + W*0.30` → `ar.x0 + W*0.39`. It then sits between the badge and the score, and the 98 px planet clears both at 844×390 and 1280×540. Better still, place it from the measured badge: `Math.max(ar.x0 + W*0.30, this._badgeAt.x + bs/2 + 60)`.

## P3 — polish

1. **The planet on the bottom bank pokes about 50 px into the play area** at desk 960×540 and on iPhone/iPad portrait. Gems spawn on top of it (purple gem on Mars in `level1_desk.png`) and its lower half is cut by the screen edge. Fix: add `{x, y: y - s*0.5, r: s*0.48}` for the planet spot to `layout.avoid` (`render.js:128`). Optionally make it smaller (`92 → 80`) at `render.js:271`.
2. **"+N" pick-up numbers spawn right above Fen's head** (`TEXT NEAR FEN` in iphoneL lv1/lv3 and ipad lv3) and she flies into them. At `render.js:325`, offset them behind her as `goldFx` does: `x - cos(h)*40, y - 50 - |sin h|*16`.
3. **The wind flutter is too subtle** (`tail_flutter_l3.png`): the tip moves at most 7.8 px at 31 px/s, and a 25-gem tail behaves like a stiff snake rather than a kite tail streaming downwind. Suggest (mechanics) `world.js:77-81` `flutterMax 9 → 16`, `flutterGain 0.25 → 0.4`, `flutterWave 2.2 → 3.5`.
4. **The Neptune planet is low-contrast on the dark teal sky** (`level3_*`: blue on teal). Add a light rim in `tools/art-environment` `neptune/decor_0`: stroke `#cfefff` at 3 px, or lighten the body to about `#4f86e0`.
5. **Ruby and emerald share a grey-olive tone under deuteranopia** (`m_gems` check). They are still told apart by shape (round with dots vs hexagon with tip caps), but the silhouettes are close at 27–34 px. Make the emerald hexagon pointier (an elongated hex or a teardrop) in `tools/art-characters/gen.js` `gem_3`.
6. **The loose-gem dashed ring is faint on Saturn's gold and Mars' peach** (`bonk_l2.png`). At `render.js:522`, give the ring a dark under-stroke: first `rgba(60,40,10,.35)` at 4 px, then the white dashes at 2 px.
7. **Custom gem slot:** all gems become coloured discs with the same picture, so the colour-blind shape cue is lost (`custom_play_*`). Draw a small kind-shape badge (dot, square, rhombus, hex) on the ring, or vary the ring dash pattern per kind (`render.js:486-492`).
8. **No snap effect on a bonk**, only "Boing!" and sparkles (`bonk_l*.png`). Add two short curled string ends at the cut point that fade over 0.4 s.
9. **No landing squash after a hop** (`hop_l0.png` #11–#13): add `scale(1.08, 0.9)` for 0.12 s on `land`.
10. **Custom pictures screen (desktop):** the "Picture saved on this device!" toast overlaps the panel title (`custom_screen_desk.png`). On iPhone landscape / SE the slot rows overflow by 2–5 px (`overflow.js`: `slot sw127/cw125`). Move the toast to the bottom and use `min-width: 0` or a smaller gap on `.slot` buttons.
11. **Title subtitle on a bright custom sky** has low contrast (`custom_title_iphoneP.png`). Use a text plate or a stronger `text-shadow`.
12. **The title-screen app icon** is an opaque lilac square pasted on the sky (`screen_title_*`). Round its corners (`border-radius: 22%`) or use a transparent hero render.

## Checked and fine
- Gems on every sky (`lineup_colorblind.png`, phone zoom): topaz on Saturn keeps its dark-brown outline; Neptune is the best contrast. Under grayscale, deuteranopia, protanopia and tritanopia the four shapes stay distinct.
- Overlays: the banner (arena y0 + 70), the Whoosh pill (opposite half from Fen, at y0 + 24) and "Kite tail complete!" never covered Fen in any capture.
- The HUD fits at all four viewports. The touch hop button is 66 CSS px or more and the charge ring is readable. Pause and Game Over panels fit (no `.panel` scroll overflow).
- Crossfade between levels: smooth with no pop, and the banner colours match each planet. Song-done confetti and the heart bonus read well.
- Hop (`hop_l*.png`): clear take-off, ×1.35 at the apex, the shadow shrinks and slides down-right, puffs on take-off and landing.
- Bonk: Fen's "ouch" frame, the cut-off gems tumble downwind and blink in their last 1.2 s.
- Custom pictures: hero, gem and sky all apply and play correctly at desktop and phone.

## Not verified
A real iPhone or iPad (touch is emulated), 60 fps feel on a device, and sound. `tests/visual/motion.js` and `scorecard.js` are still the otter-game versions and were not run.
