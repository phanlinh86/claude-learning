# Visual QA — Sasa's Oasis Dig (2026-11-30)

Sweep: `node tests/visual/screens.js` (≈ 18 min, 402 PNGs + `tests/out/visual/geometry.json`), then
`python3 tests/visual/curate.py` → 14 downscaled images in `docs/reports/visual/`.
Coverage: title, settings, chapter banner, round/HUD, pause, wrong dig, hint, whirlwind, fountain, float, oasis, full carpet,
pounce leap + dive, meerkat, dove, Talk time, session done × 6 shapes (iPhone 393×852 portrait with 47/34 insets, 852×393
landscape with 47/21/47 insets, SE 375×667, iPad 820×1180 and 1180×820, iPad Pro 1366×1024) × EN/VI; every topic of ages
3–7 (ip-p, ip-l, pad-p × EN/VI); 4 moods + shapes per mood on all 6 shapes; frame strips (whirlwind → fountain → float →
oasis; pounce; meerkat; dove); 3 hero shots at DPR 2–3. No page errors on any run.

Overall: the desert reads well — the warm palette is calm, answer colours pop on day sand, the whirlwind / fountain /
carpet / oasis chain is clear and lovely, Sasa is never clipped by the notch and never hits the bubble, HUD or carpet
(geometry: 0 overlap on all 6 shapes). **No snow / aurora / polar-bear wording anywhere the child sees** (DOM + every I18N
string scanned). The issues below are about where the pounce lands, the meerkat spot in portrait, the night sand and the
Vietnamese title.

## P1 — none

## P2
1. **The pounce dives onto a dune** (`02-…`, `03-…`). The dive spot is `B.x + D` with D = 288 (portrait) / 360
   (landscape); the first front-row dune sits right there on every device: dive pose overlaps dune m0 by 66 % (ip-p, dune
   x 342 vs dive centre 392), 46 % (SE), 38 % (ip-l, 491 vs 564), 31 % (pad-p), 12–24 % (pad-l / pro-l). Sasa's tail
   sticks out of the bucket or the fresh oasis pool. Fix in `world.js` `_slideDist` (≈ l.1406): pick D so the dive centre
   lands in the widest free gap of the front row (e.g. mid-point between the two front dunes: ip-p (342+568)/2 = 455 → D ≈
   351, capped by slideMax), else just short of the first dune (`m0.x − m0.w/2 − 0.4·B.h − B.x`).
2. **Meerkat pops out on the horizon in iPhone portrait** (`04-…`). `_sealSpot` (world.js ≈ l.1306) also scans layout row
   3 (y 777 logical) although render's sand line is `0.53·H` = 827 (render.js:51) → the burrow sits in the far oasis pool
   between the palms, reads as background, ~45 css px tall. Other shapes are fine (ip-l y 448 vs sand 338, SE 849 vs 679).
   Fix: skip rows with `r.y < 0.53·H + 0.5·L.item` in portrait (better: put the sand line in `layout` as `L.sandY` and use it
   in both files). Same guard should apply to dunes if a round ever needs row 3 (today max 6 dunes → top row y 938, ok).
3. **Night dunes look like snow drifts; purple answers are weak on them** (`05-…`, `14-…`). Measured dune colour at night
   `#D7C9E8`–`#DCCCEB` (spec `#B7A9C4`): `_lantern()` (render.js:279–287) adds a `lighter` lilac glow `rgba(228,220,239,0.2)`
   over the whole field after the dunes and finds. Purple bucket `#7A57BB` on it: contrast 2.9, dE 53; purple tile
   `#AC6CCF`: contrast 2.27; green/yellow buckets drop to contrast 1.13 / 1.18 (still distinct by hue). Fix: alpha 0.2 →
   0.07 and draw `_lantern` before the back dunes (or `source-over`), so dunes stay `#B7A9C4` and finds keep their colour;
   optionally a 2 px light rim (`light` tone `#D2BDF3`) on purple things when night > 0.5 (dig_art.js `drawThing`).
4. **Vietnamese title breaks into 3 lines in portrait** (`01-…`): "Cáo Sasa / Đào Cát Ốc / Đảo" on iPhone, SE and iPad
   portrait. `.logo` 44 px at max-width 80vw (style.css:61) — "Đào Cát Ốc Đảo" ≈ 360 px vs 314 px. Fix:
   `html[lang=vi] #logo2 { font-size: .8em }` or `.logo { max-width: 94vw }` + `#logo2 { white-space: nowrap }` with a
   `clamp(34px, 9·var(--u), 108px)` font in portrait.
5. **Lowercase tablets: the dune cuts the letter in the middle** (`08-…`). At peek 0.62 only the top ~60 % of the glyph
   shows: "p" ≈ "n", "q" ≈ "a", "k" loses its leg. Fix in dig_art.js `drawTablet` (l.674): centre the text at ≈ 0.30·size from
   the top and cap the font at ≈ 0.42·size (DESIGN says "carved in the upper half"), or raise `peek.tablet` 0.62 → 0.72
   (world.js:76).

## P3
1. Full carpet in landscape: item tops on the carpet (e.g. "12" tablet, top ≈ y 865 css in ip-l) touch the faded bubble's
   bottom edge (≈ 868) and the bubble tail points into the first find. No measured overlap > 0; consider `fountainPad`-like
   6 px gap: move `layout.shelf` down 6 px in the short-landscape tier (world.js `computeLayout`, l.179).
2. Settings chips in iPhone landscape are 40 px tall (< 44): style.css:229 `.set-row .chip, .chips .chip { min-height:
   40px }` → 44px.
3. Session-done title wraps with an orphan ("… 5 ngôi / sao!", "… 5 / stars!") in landscape (panel max-width
   `min(470px, 46vw)`, style.css ≈ l.164): put the star count on its own line or `text-wrap: balance`.
4. Cream shell on summer sand: dE 24, contrast 1.29 (outline carries it; readable in screenshots). Goat / rabbit toys on
   night sand: dE 28–32. Fine after the P2-3 fix lowers the night sand.
5. Leftover snow names only in code (not visible): `drawSnowBit`, `drawAurora`, `SNOW` alias (dig_art.js:1451–1455),
   `AURORA` table + comments (render.js:18–95), `w.aurora` (world.js, kept by contract), particle `snow` (assets.js:14, by
   contract). The project `CLAUDE.md` (11 hits) and `README.md` (16 hits) still describe the polar-bear snow game — rewrite.
6. Meerkat (portrait, after fix 2) and dove are small (meerkat 101–136 logical, dove ≈ 20–28 css px): hit radius 62/70
   logical is fine; art could be ×1.2 on phones.

## Checked OK
- Answer colours on spring/summer/autumn sand: yellow keeps its dark outline and reads; green vs olive plants fine.
- Peeks: bucket rim + handle, tile silhouettes, toy heads (camel, goat, cat, rabbit, hedgehog, owl, tortoise) identifiable
  on all shapes; min peek 43 logical (size round small shell).
- Sasa: never clipped (pounce `outT` ≤ −309, `poseOutR` ≤ −248), never behind the bubble (overlap 0), apex 110 / 127
  logical; jump / dive / pop / hop-home moods all render.
- Fountain: jet 150 logical on every device and row (carpet bottom never limits it), clear of bubble; float lands on the
  carpet slot; the oasis pool + sprout + flowers grow to 1 and stay.
- Vietnamese text fits in bubble, buttons, pause, Talk time (2-column landscape), settings; no DOM overflow anywhere.
- Title: Sasa waving with the shell, red bucket on its spring, Play centred; session done: finds arc around a cheering Sasa
  with confetti.
