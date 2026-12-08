# Plink's Rain Song: visual QA report

Date: 2026-12-08. Capture script: `tests/visual/capture.js` (`node tests/visual/capture.js [screens|extras|bursts|debug|custom]`).
It wrote 78 PNGs to `tests/out/visual/` (gitignored). I looked at every one. Nine key frames are copied, downscaled, to `docs/reports/visual/`.
Coordinates are logical stage px (960×540, y down) unless marked *screen*.

**What was captured:** title, How to Play, Settings, Change Pictures, ready, play, pause and game over on desktop 1280×720, iPhone landscape 844×390 @3x (touch) and iPad portrait 1024×1366 @2x (touch). Also: all 4 chapters on all three shapes; the page turn at 3 moments plus the turn into the night; a gust warning and a gust in each direction (fwd, back, up, down) in chapter 3 and the night, plus a forced night fwd gust on every shape. Motion contact sheets: hop, double hop, landing on a lily pad, mushroom bounce, splash and the game-over nap. The `?debug=1` hit boxes, and a run with custom pictures on desktop and phone (an opaque photo-like PNG as Plink and as the Garden, a transparent star PNG as the Notes) through the real Change Pictures file input. The script hit no console or page errors.

**Overall:** the look is strong and readable. Plink (yellow coat, red boots) stands out in all four chapters, including the night. The notes have halos and are readable everywhere. The night is cosy, with fireflies, a glowing moon and lit windows, and nothing scary. The wind is announced 3 ways (HUD sign, the big yellow arrow near Plink, the windsock), and a 5-year-old can follow the arrow alone. The letterbox has no black bars on any shape. One problem matters most, the lily pads (P1 below). The other items are polish.

---

## P1: fix before shipping

### P1-1. Lily pads are almost invisible, so Plink looks like he stands on the water
*Evidence:* `visual/desk_z2_gust_down.png` (a whole row of pads; only the pink flowers show), `visual/sheet_land_pad.png`, `desk_ch1.png`, `phone_ch1.png`.
- The pad sprite is drawn at y 470–510 (`top 482 − topY 12`, h 40). It is drawn **before** the front water layer. That layer is the `water_<zone>` tile at y 480–540 (render.js:248), so everything under y 480 is covered by semi-transparent water.
- Only ~6 px of pad shows above the surface line (482→488). That is ~8 screen px on desktop and **~4 CSS px on iPhone** (scale 0.72). The pad green (≈ rgb 95,170,100) is also close to the grass bank behind it (rgb 122,152,125).
- When Plink lands, the pad dips (`sink`). His boots then reach y ≈ 488–490 and the water layer covers them (land_pad sheet, frames 0–10). He looks like he is wading, not standing on a pad. Pads are the most common platform in the pond and patch chapters, so a child cannot tell "safe pad" from "puddle".
- *Fix:* draw lily pads **in front of** the water, since they float on top of it. In `draw()` after `_tile('water_…')` (render.js:248–252), add a second loop: `for (const P of w.plats) if (P.kind === 'pad') this._plat(P, x, top)`, and skip pads in the first loop (render.js:226–230). Draw Plink after that pass when `w.frog.plat` is a pad, so his boots sit on the leaf. Then give the pad top a light rim so it separates from the green bank: in `_plat` for `pad`, stroke `ellipse(x, top+2, d.halfW+4, 7)` with `#eaffc8`, lineWidth 3, alpha 0.9. The art could also be lifted, but keep `topY` 12 because hit shapes depend on it.

---

## P2: should fix

### P2-1. The puddle gaps read as a grassy floor
*Evidence:* `visual/desk_ch0.png` (gap between the 1st and 2nd bed, *screen* x 240–530, y 560–650).
- Between platforms the mid layer's wet bank fills y ≈ 418–488 with flat green (rgb 122,152,125 / 130,160,132). The real water is only the 52 px band from 488 down. A 4-year-old can read the 70 px green strip as ground he can walk on.
- *Fix (art, `tools/art-environment/gen.py` mid.svg):* make the bank stop at y ≈ 455 and fill 455–488 with a darker, bluish "wet edge" (e.g. `#5f8f8a`) that blends into the water. Or, cheaper, in render.js right after the mid layer (render.js:279) draw a gradient band y 440→488 from `rgba(60,140,150,0)` to `rgba(60,140,150,.45)`, so the gap "darkens into water". Keep the beds and stones in front of it.

### P2-2. iPad portrait: a hard seam and 37 % empty sky above the stage, with no rain in it
*Evidence:* `visual/ipad_ch0.png`, `ipad_ch3_gust_fwd.png`, `ipad_title.png`.
- `_bandTop()` (render.js:576–583) ends its gradient at `zi.sky`. On screen that is rgb (176,191,206) on gate and (30,41,90) on night, while the sky tile's top row is (169,183,199) and (24,33,76). This leaves a visible horizontal line at *screen* y ≈ 1035 (CSS ≈ 517) on every chapter.
- The band (CSS y 0–517) has no rain, fireflies or stars, because weather particles only live inside the 960×540 stage. During play the top half of the iPad is a flat empty colour.
- *Fix:* (a) Make the band's end colour the sky tile's real top colour. Sample it once per zone: draw the cached `sky_<key>` layer's first row into a 1×1 canvas and read it with `getImageData`. Or set each `ZONE_INFO[].sky` (render.js:12–15) to the exact top-row colours: gate `#a9b7c7`, night `#18214c`, and measure pond and patch the same way. (b) Fill the band with mood: tile the sky layer mirrored upward (`scale(1,-1)` at y 0), or let `weather.js` spawn back-layer rain and stars down from `-oy`.

### P2-3. The windsock sits in the hop band and often overlaps Plink and the notes
*Evidence:* `desk_ch0.png` (the sock directly behind Plink's head), `desk_pageturn_night.png`, `desk_z2_gust_up.png` (sock, up-arrow and two notes stacked at *screen* x 470–560, y 150–470), `phone_ready.png` (sock behind "Tap to hop!").
- The posts are drawn at y 250–480 with the hoop at y 254 (render.js:334–338). The sock is coral/white, near the red-orange the style guide keeps for Plink (DESIGN §3). It passes through the hop apex band (y 230–330) every 1500 px of mid scroll.
- *Fix:* when the post is within 140 px of `w.frog.x`, draw it at `globalAlpha 0.5` (render.js:332, inside the loop: `const near = Math.abs(x - w.frog.x) < 140`). Also make the pole 40 px shorter: hoop at y 290, `fillRect(x-4, 290, 8, 190)`. The sock still reads as a sign and no longer fights Plink's silhouette.

### P2-4. The game-over nap pad spawns inside other platforms
*Evidence:* `visual/sheet_gameover_sleep.png` (frames 5–11: a lily pad sticks out through the front of the raised bed, and Plink sleeps on the bed, not on the pad).
- world.js:568 `this._addPlat('pad', p.x)` places the pad at Plink's x without checking what is already there. The rescue boing then lands him on whatever is under him.
- *Fix (world.js, mechanics owner):* move the nap pad to the nearest free water x, or skip `_plat` drawing for any platform that overlaps the nap pad (render.js:226). The simplest rule: while `phase === 'down'`, landing is only allowed on `napId`.

### P2-5. A custom Garden photo at night looks foggy grey, not night
*Evidence:* `visual/desk_custom_night.png`, `phone_custom_gust.png`.
- `_night()` lays a dark rgba(10,16,48,.45) layer over the bright photo and cuts holes in it (render.js:431–440). On a light photo the result is a grey wash with white spotlight discs around Plink and the notes.
- *Fix:* when `A.custom.garden` is set and zone 3, multiply the photo first. Draw the photo, then `g.globalCompositeOperation = 'multiply'`, `fillStyle '#3a4a8c'`, alpha 0.6 over the background before the platforms. Then use a darkness of ~0.3 in `_night`, so the holes read as lantern glow rather than fog.

### P2-6. Page turn: "Chapter N" is printed twice, and on the night turn the page text touches Plink
*Evidence:* `visual/desk_pageturn_a.png` (the banner shows "Chapter 2 / The Lily Pond" and directly below it the page back shows "Chapter 2 ✦"), `desk_pageturn_night.png` (page text "Chapter 4 ✦" at *screen* (300,305), on Plink's hood).
- The banner sub-line is at y 150 (render.js:564) and the page text at y 230/262 (render.js:313–314). Both appear at once.
- *Fix:* print the page-back text at y 420 (low on the page, under the hop band), or drop the banner's `sub` while `vis.k < 1`. Then the banner shows only the title during the turn and the page carries "Chapter N".

---

## P3: polish

1. **"♥ in N notes" shows after game over** with every heart empty (`desk_over.png`, `phone_over.png`, `ipad_over.png`). render.js:554: add `&& w.phase === 'playing'`.
2. **The game-over panel covers the HUD score.** The big pink "20" is cut in half by the panel (`phone_over.png` *screen* x 940–1060, y 20–95, and desktop the same). Hide the canvas score while `mode === 'over'` (render.js:531 behind `this._mode !== 'over'`), since the panel repeats it.
3. **iPad portrait game over hides sleeping Plink completely** (`ipad_over.png`). The panel is centred over the stage. In portrait put `#scrOver .panel` at the top (`align-self:flex-start; margin-top: max(24px, env(safe-area-inset-top))`). There is about 500 CSS px of empty band up there, so the nap stays visible.
4. **Lower contrast on the gust-warning arrow at night and while it blinks.** Alpha swings 0.3–1.0 (`0.65 + 0.35·sin`, render.js:506). At the low point it turns muddy olive on the night sky (`phone_ch3_warn_fwd.png`). Use `0.8 + 0.2·sin(t·14)` and pulse the scale (1.5↔1.7) instead.
5. **Double hop has no pose of its own.** The sheet shows the same `jump` sprite with 4 tiny sparkles (`sheet_doublehop.png`). Add a quick visual: a 0.25 s squash (`squash 0.85→1`) plus a full ring (`rings.push({…, r:14, col:'255,240,180', w:4})` at the feet) in `onEvents` case `hop` when `n === 2` (render.js:126–129).
6. **Ready prompt and chapter banner use different centres** (x 600 vs 620, render.js:563/569). On the phone "Tap to hop!" also sits on the windsock. Use x 620 for both. P2-3 handles the sock.
7. **How to Play frog icon is small.** `frog_jump.svg` fills only ~55 % of its 120 box, so it renders at about half the size of the heart next to it (desktop ~40 px, `desk_how.png`; iPad same). Give the first `.how-ico img` `transform: scale(1.5)` (style.css:166 area), or crop with a dedicated icon.
8. **How to Play wind arrow is teal-outline, the in-game arrow is yellow-filled with a teal outline** (index.html How grid vs render.js:510). Make the How SVG `fill="#ffd25a"` so kids match it.
9. **Change Pictures on the phone: the previews are only ~45 CSS px tall** (style.css:236 `.slot .prev{height:calc(var(--u)*4.6)}`), so the default Plink preview is tiny. Use `*6` and shrink the shape buttons instead.
10. **Small HUD text on the phone.** The heart hint is 15 logical px (render.js:556), which is 10.8 CSS px on the iPhone. Use 18.
11. **Yellow duckling decor** (render.js:343–353, scale 0.42) peeks out beside the beds at *screen* y ≈ 600 in gate and pond (`desk_ch1.png` x 840). It is yellow next to the play band. It is small, but a desaturated cream duck would keep yellow for Plink alone.
12. **Splash blink alpha 0.6** (render.js:403) makes Plink ghostly over grey bushes. Use 0.75, or blink with a white tint instead.

---

## Checks that passed
- **Plink is readable** in every capture: all chapters, all shapes, gusts, page turn, custom photo (a round photo with red boots stays clear).
- **Notes** are readable on all four chapters. At night they get a hole in the darkness plus a lilac glow (render.js:440,451). Blue, pink and violet differ by shape too (eighth / beamed / quarter), so they work for colour-blind players.
- **Platforms** other than pads read clearly as standable: brown beds with a soil top, cream stones, a blue bucket, a lilac mushroom, terracotta pots. The `?debug=1` red top lines match the drawn tops exactly (`desk_debug*.png`). The frog's blue hit circle sits on the body, which is forgiving.
- **Wind cues** are understandable for a 5-year-old. The big yellow arrow beside Plink points where he will be pushed, the HUD sign shows an arrow plus a word, and the sock fills and turns (fwd/back horizontal, up vertical). The cues use shape and direction, not only colour, so they work for colour-blind players. The warning is told apart from the gust by blinking (yellow pill) rather than by hue alone.
- **HUD and banners** never cover Plink in play. The banner is at x 620, y 150–190, right of Plink. "+1", Splash!, Boing! and Zzz… follow above him.
- **No black bars** on 16:9, 19.5:9 or 3:4. Phone landscape fills the sides with the tiled garden; iPad fills top and bottom (but see P2-2).
- **The night is cosy:** soft blue, moon, stars, lit cottage windows, fireflies and the lantern glow on Plink. Nothing scary.
- **Menus** are legible on all shapes and nothing is cut off. The phone Settings fits in two columns.

## Not verified
Real iPhone/iPad hardware (Safari font rendering, the notch's safe-area insets), the adaptive-resolution floor on slow devices (`main.js:285`), and Change Pictures via drag-and-drop.
