# Visual QA report — Lumi's Ice Band (2026-12-04)

Sweep: `node tests/visual/screens.js` (run per device with `DEV=…`): 21 screens × 5 shapes (ip-p 393×852, ip-l 852×393,
pad-p 820×1180, pad-l 1180×820, tall 360×880) × EN + VI with notch insets, every pool topic for ages 3–7 in its chapter
mood, and the colour / shape / beat / animal rounds on all 4 moods. ~1 000 screenshots in `tests/out/visual/`,
measurements in `geometry-<dev>.json`, flags in `issues-<dev>.txt`. No page errors on any device.

Flags after the run: ip-p 5, tall 11, ip-l 0, pad-p 0, pad-l 0 (all listed below).

## Changes to `tests/visual/screens.js` (QA-owned)
- Header and comments now say Ice Band, moods sunny / breezy / rain / rainbow; `tall` is in the default device list.
- Screen names: `09-seal-pup`, `09b-seal-clap`, `10-puffin`, `17-rainbow-snowflakes` (was `night-stars`); the beat step comment now
  says chapter 3 = rain.
- **The floe metric changed (the 14 "cushion blends" flags were a stale test, not a game bug).** The old check compared the middle of the
  floe's side with a point 16 px *below* the floe. That point is the snowy shore or the sea-tinted underwater side, so it
  always came out near CR 1.1. The new check compares the white floe **top** beside the drum's foot (`cush.y + 0.08·h`, at
  12 % / 88 % of the width) with the open sea 16 px beside the floe at the same height. It skips points on other floes or drums and on the shore.
  Result: the distance is **83–170 on every mood and device** (sunny ≈ 100, breezy ≈ 100–120, rain ≈ 145–170, rainbow ≈ 85–100),
  so 0 floes are flagged. The side face is meant to blend in, because it is ice under water.
  **Verdict from looking at the screenshots:** the floes read clearly as ice floes to a child. Each has a white top disc, a blue edge line, a
  submerged side, a waterline band and ripples. In the rain they are the brightest objects on screen. Nothing needs to change.

## P1 — must fix (broken on a real device)

**P1-1 Talk time, VI, portrait phones: the mic button runs out of the panel.** `ip-p-vi-18-talk.png`, `tall-vi-18-talk.png`:
"Bé chạm hoặc nói đáp án nhé!" is cut off at the right edge (button [30, 405 → 407] css on a 393 px screen, outside the safe area).
The cause is `.mic-btn { white-space: nowrap; font-size: 20px; padding: 8px 22px }` (style.css l.154) with no rule for narrow screens.
Fix `game/css/style.css`, inside the existing `@media (max-width: 430px) and (orientation: portrait)` block (≈ l.268):
`.mic-btn { white-space: normal; max-width: 100%; font-size: 17px; padding: 8px 16px; line-height: 1.15; text-align: left; }`
`.mic-btn svg { width: 24px; flex: none; }`. Optionally also shorten VI `ui.tapOrSay` (i18n.js l.420) to "Bé chạm hoặc nói nhé!".

## P2 — should fix (a child or parent will notice)

**P2-1 The ice lanterns still look like gold STARS, worst on the done screen.** `*-21-done.png` (all 5 shapes) shows a row of
12 coloured six-point stars. `drum_art.js crystalPts(R)` (l.1097) uses inner radius `R * 0.56`, which is a fat Star-of-David outline.
Lit lanterns with no colour are filled gold (`tone = '#FFE58A'`, l.1104), so a child calls them "stars". The glitter-snowflake
surprise (`17-rainbow-snowflakes`) is also a gold six-point crystal, and on pad-l it floats right beside the lanterns. Fix:
- `crystalPts`: inner radius `0.56 → 0.36` (thin arms) and add a small side-branch "V" on each arm. For example, in `drawLantern` after
  the facet lines, for each tip i (even index): two 1.6 px white strokes from 0.55·tip at ±0.5 rad, length 0.28·R. This makes a snowflake, not a star.
- Uncoloured lit tone `#FFE58A → #DDF3FF` (icy blue-white glow), so gold stays reserved for the snowflake surprise and the HUD star.
- Colour-lit fill: `mix('#EEF6FC', tone, lit)` → `mix('#EEF6FC', tone, 0.7 * lit)` so the lanterns read as frosted crystal.

**P2-2 Done screen rainbow sits on the shore like a toy, with cloud puffs at its feet. In the rainbow chapter there are two rainbows.**
`render.js _doneScene` l.423–424 draws `rainbow` at `gy − rb·0.5 − 40`, which puts its feet on the snow between Lumi and the cymbal
(`pad-p-vi-21-done`, `tall-vi-21-done`). `env/rainbow.svg` has 12 cloud-puff circles at the feet, left over from the cloud game.
On `ip-l-vi-21-done` the weather's sky rainbow is also visible behind it.
Fix: (a) draw the done rainbow like the weather one: `rw = min(W*0.9, 1100)`, feet on the horizon `E.sea.y0 − rw/2*0.92`, centre
`W*0.5` portrait / `W*0.58` landscape. Skip it when `weather.ambient.rainbowA > 0.3`, because the sky already has one.
(b) In `tools/art_env.js`, remove the foot puffs from `rainbow.svg` (or make them two low mist ellipses `rgba(255,255,255,.5)`).

**P2-3 The arctic fox reads as a white wolf / husky at phone size.** `tall-vi-age5-4-animals`, `pad-l-en-17-rainbow-snowflakes`,
`ip-p-vi-18-talk` (wolf and fox are 2 of the 3 talk choices). Both have the same tall triangular ears and the same head outline. Only the fur
colour differs. In `drum_art.js AN.fox` (l.736):
- ears `[[-23,-5],[-21,-27],[-6,-16]]` → shorter and rounder `[[-22,-6],[-19,-21],[-8,-14]]` (an arctic fox has small rounded ears),
  with tips filled slate `#6B7383` on the top 30 % (dark ear tips are the fox cue).
- head: widen the cheek ruff points `[±28,5] → [±31,7]` and give the chin a narrow pointed snout `[±5,17] → [±3,19]`.
- add a fluffy white tail with a grey tip curling up beside the drum's right rim (≈ 14 × 30 units), which is the strongest "fox" cue.
- In `AN.wolf` (l.689) the darker fur makes the difference: base `#A3AAB6 → #8E97A6`, eyes amber (iris `#E0A33A`) instead of
  the default eye.

**P2-4 Portrait: an empty sea band between the drums and the shore.** Measured gap from the lowest floe bottom to the ground line
(logical px): ip-p 310–520 of H 1561, tall 400–615 of H 1600, pad-p 316–352 of H 1036. That is 20–38 % of the screen, while the drums
sit high, close to the garland. See `tall-vi-04-play` and `pad-p-vi-04-play` (about 100 css px of empty water above the shore).
DESIGN §2 says a tall portrait screen should move the band down.
`world.js` l.287: `L.base = clamp(vmid + 0.27*u, …)` → `clamp(lerp(vmid + 0.27*u, lowest − cfg.stagger, L.tall ? 0.6 : 0.4), …)`.
Apply the same lerp to the zig-zag base on l.284 (`vmid + (zigDy + 0.54u)/2` → the same lerp toward `lowest − cfg.zigJit`) and to
the beat base on l.278. The floor clamp (≥ 40 px above Lumi's head) still holds, so nothing overlaps Lumi.

**P2-5 Title on landscape phones: the garland runs into the tagline.** `ip-l-*-01-title.png`: the left ice-crystal anchor and the red
lantern sit on the right end of the tagline pill ("…lanterns!" / "…đèn băng nhé!"), at about x 525–620, y 165–190 css.
`render.js _titleScene` l.416 uses `garlandY: by − sz·2.3`. For short landscape screens (`H ≤ 760` logical with `W/H > 1.9`), drop the title garland
(`lanterns: null`, the same as portrait), or start it at `x0 = max(x0, taglineRight + 30)`.

**P2-6 Title on iPad landscape: the three mini drums overlap.** `pad-l-*-01-title.png`: the floes of the red, star and blue drums
overlap and the star drum covers the edges of its neighbours. `_titleScene` l.408 uses `x0 = max(px + nh*0.6, x1 − clamp(W*0.3, 300, 420))`.
On pad-l (W 1036) that gives 311 px for 3 floes 125 px wide, so the spacing is 104 px. Change it to `clamp(W*0.38, 400, 460)` (spacing ≥ 133).

**P2-7 Talk choices are below 100 css px on a 360 px phone.** `tall-*-18-talk`: 95 × 108 (rule: ≥ 100 on phones).
style.css, add `@media (max-width: 380px) and (orientation: portrait) { #scrTalk { padding-left: calc(var(--sa-l) + 6px);
padding-right: calc(var(--sa-r) + 6px); } .talk-panel { padding-left: 8px; padding-right: 8px; } .talk-choices { gap: 6px; } }`
(this gives about 105 px each). The animals inside the choices are small too (canvas 76 px): set `.talk-choices button canvas { width: 84px; height: 84px; }`.

## P3 — polish

- **P3-1 The sun sits inside the rainbow arc** (`pad-l-en-17-rainbow-snowflakes`, `ip-l-vi-20-leveldone`). The rainbow mood sun is at x .86 / y .13
  (`render.js SUN` l.28–29), on the arc's right leg, and a real rainbow is opposite the sun. Rainbow mood: landscape `{x: .1, y: .1, size: 120}`,
  portrait `{x: .12, y: .12, size: 110}`, or set sun alpha to 0.35 when `rainbowA > 0.3`. On pad-l the left half of the rainbow is also behind the
  bubble. Shift the centre from `W*0.58` to `W*0.64` with `rw = min(W*0.8, 1000)` (l.209).
- **P3-2 The small drum in size rounds is 49–54 css px wide on phones** (`ip-p/tall-*-age3-2-size`, `age4-1-size`; flag < 60). The hit area is fine
  (≥ 100 css), but it looks tiny. `CONFIG.sizeK.small 0.75 → 0.8` on phone or tall (big 1.25 stays, so the contrast is still obvious).
- **P3-3 The cymbal nearly touches the first floe on iPad landscape in the rain** (`pad-l-mood2-age5-shapes`: cymbal disc top ≈ 4 px below
  that floe's bottom). `world.js` landscape pad clamp `cymFloor = cymbalBox.y − cymClear`: raise `cymClear` by 12.
- **P3-4 Stale cloud/puppy text** (developers see it, the child does not): project `CLAUDE.md` still describes "Lumi's Cloud Drums … apricot puppy …
  morning → night", the prefix `cd:` and VI "Cún Lumi". The `render.js` header (l.1–6) and the comment above `_miniRow` say "cloud drums / cloud
  cushions / star lantern". `assets.js` l.15 still loads the unused particles `ember, firefly, leaf, butterfly`. No stale words in i18n
  (checked "Bibi / cloud / cún / mây").
- **P3-5 Beat mode, tall:** the floating count numeral ("2") above the card sits on the horizon line and the far icebergs. It reads, but a
  2 px `#FFFFFF` stroke behind the numeral would help on the rain grey.

## Checked and OK
- **Lumi in the rain:** the navy body plus the white belly, eye rings and lilac scarf stand out clearly on the grey sea and shore, at every size.
- **Animals at phone size:** the seal (grey, whiskers), walrus (brown, tusks), snowy owl (white, black flecks, yellow eyes) and polar bear
  (cream `#F3EBD8`, warm outline) are all recognisable. The slate sticker border works on snow. Wolf and fox: see P2-3.
- **Answer colours on all 4 moods:** the minimum luminance contrast against the sea is low for light hues (pink or orange on breezy 1.02–1.1, yellow on
  rainbow 1.08), but the hue distance is large. Every drum also has a white frosty hoop, a dark outline and a cream skin, so all 7 colours pop on
  every mood, purple and blue on rain included. No colour-pair rule violations below age 5.
- **Vietnamese text:** fits in the bubble, banner, settings, pause, level-done and done panels on every shape. The only failure is the mic button (P1-1).
  The title on tall wraps to 4 lines ("Cánh Cụt / Lumi / Ban Nhạc / Băng"), which is fine.
- **No overlaps:** drums never overlap the bubble, HUD, garland, Lumi, cymbal or card on any device (0 geometry flags).
- **Rain and breezy particles:** thin streaks and small puffs. They never hide a drum.
- **Sea and horizon:** the horizon is above every floe, with distant icebergs, the igloo and the hut on the waterline. The composition is good in
  landscape. In portrait, see P2-4.
- **Seal pup and puffin surprises:** both read well. The puffin sits on the string between the lanterns.
- **Remnants of the old game in play:** none in gameplay. The remaining ones are the done-screen rainbow puffs (P2-2), the star-like lanterns (P2-1) and code comments (P3-4).
