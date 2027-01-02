# Visual QA — Tuck's Egg Parade (2027-01-02)

Art-direction / visual review of the game as it is in `game/` today. Only `tests/` and `docs/reports/` were touched.

## How it was captured
- `node tests/visual/capture.js [screens play banners gold hatch page bonk lineup custom]` (rewritten for this game: no wind/fox left)
- `node tests/visual/motion.js` (waddle, turn, directions, parade rocking, hop, particles per chapter, floor flicker)
- `node tests/visual/overflow.js` (DOM overflow + min font, 5 viewports), `node tests/visual/scorecard.js`
- Viewports: **desk 960×540**, **iphoneL 844×390** and **iphoneP 390×844** (touch, isMobile, DPR 3), **ipad 1366×1024** (DPR 2).
- All output in `tests/out/visual/` (names below). No console errors in any run.

## Overall
The art looks good and hangs together. Tuck, the four eggs and Lumi are charming, and they stand out on all four floors. The HUD is readable at every size. Tuck's waddle (±6° sway, bob, footfall squash) reads as physical. So do the turn-round squash (never a flat sliver), the hop (scales ×1.35, shadow shrinks and slides down-right) and the parade rocking. On S-turns the rock reaches 0.33 rad against the 0.35 cap, each egg leans out a little after the one in front, and it settles on straights. The golden egg rolls with a visible lopsided wobble (`rot` +2.5 rad per 0.6 s at 30–70 px/s). Loose eggs tumble, blink and fade. The floors are steady, with a largest frame-to-frame change of 1.2 luminance. Under deuteranopia/protanopia the blue and lilac eggs turn the same blue and the pink egg turns grey-blue. You can still tell all four apart by pattern, as the 2× crops show (dots / zigzag / stars / stripes): `eggzoom_l0_urldeut.png`, `eggzoom_l3_grayscale1.png`.

Contrast of egg fill / outline against each floor (WCAG ratio): ring and brook fill 1.4–1.6, outline 4.5–6.0. Hollow fill 1.3–1.5, outline 4.1–5.5. Glade fill 3.5–4.2 (the outline doesn't count on a dark floor). The dark outlines are enough on the light floors. The golden egg is the weakest: fill 1.06–1.16 and outline 2.7–2.9 on ring/brook/hollow, see P3-6.

---

## P1 — fix before release

### P1-1  At the hatch finale the whole parade disappears, then the eggs pop back one by one
- **Shots:** `hatch_zoom.png` (#0: Tuck alone; eggs come back at #3…#8), `hatch_desk.png`, `hatch_iphoneP.png`
- **What's wrong:** `World._clear()` empties `w.trail` in the same tick as `hatch`. Each hatch fx is created with `life = -0.25 - i*0.12`, and `drawFx` skips fx with `life < 0`. So the whole parade blinks out on the finishing catch. The first egg comes back 0.25 s later and the last egg of a 16-egg parade 2.05 s later, on an empty spot. The "wobble one by one along the parade" finale reads as a glitch.
- **Fix:** draw the waiting eggs still, in place.
  - `game/js/render.js:724`: `if (f.life < 0) continue;` → `if (f.life < 0 && f.k !== 'hatch') continue;`
  - `game/js/render.js:750`: `const wob = Math.sin(T * 40) * 0.25 * (T / 0.4);` → `const wob = T <= 0 ? 0 : Math.sin(T * 40) * 0.25 * (T / 0.4);`
  - (optional, nicer) the parade is still walking when it freezes, so give each egg its `rock` value in `hatch.eggs` (`world.js:956`, add `rock: t.rock`) and start the wobble from it.

---

## P2 — should fix

### P2-1  "+N" pop-ups land on Tuck; the "behind Tuck" offset is wrong when she walks up or down
- **Shots:** `level2_desk.png` ("+40"/"+38" over Tuck's head), `play_ring_iphoneL.png` ("+14" just above her), `custom_play_desk.png` ("+40"). The capture log prints `TEXT NEAR TUCK` in 4 of 16 play shots.
- **What's wrong:** normal eggs put the pop-up at the egg (`e.y - 56`), which is where Tuck is going. So she walks into and under it, at 150 px/s against the text rising at 34 px/s. The golden "+5!" uses `oy = -|sin h|·20`, which puts it *ahead* of Tuck when she walks up (DESIGN §6: "above and behind Tuck").
- **Fix (render.js:352 and 336–339):** use a true behind-offset for both:
  ```js
  const h = (w && w.hero && w.hero.heading) || 0, ox = -Math.cos(h) * 48, oy = -Math.sin(h) * 48;
  // note:  this.texts.push({ text: '+' + e.points, x: e.x + ox, y: e.y + oy - 40, ... })
  // gold:  '+5!' at (x + ox, y + oy - 70), '+points' at (x + ox, y + oy - 38)
  ```

### P2-2  "The lullaby is done!" and "Heart bonus +300" cover the hatching parade and Tuck
- **Shots:** `hatch_desk.png` #1–#10 (the text sits on top of the cracking eggs and the chicks taking off; at #8 Tuck is under "Heart bonus"), `hatch_iphoneP.png`
- **What's wrong:** both lines sit at a fixed `VH*0.4` / `VH*0.4+52` for 2.2 s, the exact time of the finale.
- **Fix (render.js:394–396):** put them in the half of the screen away from Tuck:
  ```js
  const sy = (w && w.hero && w.hero.y < this.VH * 0.5) ? this.VH * 0.68 : this.VH * 0.28;
  // songdone: y: sy      cleared bonus: y: sy + 52
  ```

### P2-3  Phone portrait: Lumi (and the nest rim) overlap the hearts plate
- **Shots:** `hud_level3_iphoneP.png` (Lumi's wing and head over the plate's bottom edge), `play_ring_iphoneP.png`, `banner1_iphoneP.png`
- **Numbers (iphoneP, logical):** the plate spans y 6–85.5. The nest base is at `ar.y0+30` = 122, so its top is y 78. Lumi's home is at y 99, so her wing tips are at about y 68–72.
- **Fix:**
  - `render.js:278`: `out.push([ar.x0 + 40, ar.y0 + 30, 'v', 76, false]);` → `out.push([ar.x0 + 40, ar.y0 + 44, 'v', 76, false]);`
  - `render.js:301` (`_lumiHome`): for the small nest, perch beside it rather than above:
    `return v.s < 100 ? { x: v.x + v.s * 0.75, y: v.y - v.s * 0.08 } : { x: v.x + v.s * 0.62, y: Math.max(v.y - v.s * 0.3, (this.ins.top || 0) + 34) };`
  - `render.js:133`: move the no-spawn zone with it: `{ x: ar.x0 + 40, y: ar.y0 + 40, r: 62 }`.

### P2-4  The golden-egg warning ring is too faint on the light floors
- **Shots:** `gold_warnzoom_desk.png` (a thin pale-yellow dashed ellipse of 28 px radius at most, barely there on the spring moss), `gold_warn_desk.png`, `gold_warn_iphoneP.png` (about 10 CSS px on a phone)
- **What's wrong:** `#ffe066` at 3 px, dashed, on `#b0db90` has almost no contrast. It grows only 10→28 px and the glints are 14 px. This 1.2 s tell is the twist's main readability cue.
- **Fix (render.js:589–595):**
  ```js
  const R = 14 + 26 * k, ry = R * 0.55;
  g.globalAlpha = 0.25 * k; g.fillStyle = '#ffe066'; g.beginPath(); g.ellipse(gw.x, gw.y, R, ry, 0, 0, TAU); g.fill();
  g.globalAlpha = 0.5 + 0.5 * k;
  g.setLineDash([]); g.strokeStyle = 'rgba(110,70,0,.55)'; g.lineWidth = 6; g.stroke();   // dark under-stroke
  g.setLineDash([6, 6]); g.lineDashOffset = -t * 30; g.strokeStyle = '#ffe066'; g.lineWidth = 3.5; g.stroke(); g.setLineDash([]);
  // glints: size 14 → 20, orbit radius rr = 14 + 24 * k
  ```

### P2-5  Moonlit Glade: the fireflies (the chapter's signature effect) are almost invisible
- **Shots:** `motion_particles_3.png`, `motion_particles_zoom_3.png` (only the white glint stars show), `level3_*.png`
- **Numbers:** 22 fireflies are alive, but the back layers' average drawn alpha is 0.20. They are dark more than half of each cycle (`0.08 + 0.92·max(0, sin φ)^1.5`), drawn 8–17 px and then darkened by the 0.12 blue ambient tint.
- **Fix:** `game/js/weather.js:378` → `a *= 0.3 + 0.7 * (s > 0 ? Math.pow(s, 1.2) : 0);`. `weather.js:85–86` sizes `[8, 11]` → `[11, 15]` and `[13, 17]` → `[17, 23]`. Optional: draw the ambient tint (`render.js:484`) *before* the front particles so the near fireflies glow over it.

### P2-6  The hatched chicks are too small and too pale to read, especially on phones
- **Shots:** `hatch_zoom.png` (#8–#15: beige blobs about 20 px), `hatch_iphoneP.png` (specks on the way to the nest)
- **What's wrong:** 40 px on a 560-wide phone canvas is about 28 CSS px. `CHICK_TINT` is so light that the multiply tint is almost white on the light moss, and the flight shrinks them to 65 %.
- **Fix:**
  - `render.js:25`: `CHICK_TINT = ['#ffb8cf', '#aedcff', '#d2c2ff', '#ffc9a3']`
  - `render.js:756–757`: `this.tinted('chick', 52, col)`, drawn at `(-26, -39, 52, 52)`
  - `render.js:764`: `sz = 52 * (1 - 0.25 * e)`, `this.tinted('chick_fly', 52, col)`
  - optional: a soft dark shadow under each flying chick (`this.shadow(g, x + 3, y + 18, 9, 3, 0.15)`) so they read over the moss.

### P2-7  The chapter landmark and the bottom-bank props are cut off by the bottom edge (all viewports)
- **Shots:** `play_ring_desk.png` (the toadstool cottage's door cut off, pink caps peeking at y 530), `play_ring_iphoneP.png`, `play_ring_ipad.png`, `level2_desk.png` (the honey stump), `screen_title_*.png`
- **Numbers:** desk `ar.y1 = 516`. The landmark base is at `ar.y1 + 30 = 546` and the other bottom props at `ar.y1 + 50 = 566`, both below the 540 canvas. The same happens on iphoneP (1218 / 1238 on a 1212 canvas).
- **Fix (render.js:272 and 276):**
  - `out.push([x, Math.min(ar.y1 + 24, this.VH - (this.ins.bottom || 0) - 6), ...])` for the bottom-bank props
  - `out.push([ar.x0 + W * 0.2, Math.min(ar.y1 + 22, this.VH - (this.ins.bottom || 0) - 4), 0, 92, false])` for the landmark. The avoid zone at `render.js:134` already covers `ar.y1 - 10`, so eggs won't spawn under it.

---

## P3 — polish

1. **Parade eggs overlap by about 50 %** (spacing 20 px, eggs drawn 27.6 px, 31.7 px on phones), so the faces hide under each other: `level3_iphoneP.png`, `motion_rock.png`. `render.js:629` `TS = 0.92` → `0.84`. In `drawStar` (render.js:557) don't apply the phone `big = 1.15` to parade eggs: pass a flag from line 635, or use `TS = this.layout.s < 0.75 ? 0.76 : 0.84`.
2. **Page turn:** the new chapter's eggs and Tuck are drawn *on top of* the old page, and the curl is a flat 12–82 px cream band that reads more as a wipe than a page: `pageturn_desk.png`, `pageturn_iphoneP.png`. Move `drawPageTurn` (render.js:476) to after `drawFx` (line 482). It sets its own transforms, so it is safe there. Then the old page hides the new world until the fold passes. Widen the curl: `curl = 16 + 120 * Math.sin(e * Math.PI)`, and add a soft shadow on the old page just left of the curl (gradient `rgba(0,0,0,.18)` → 0 over 30 px).
3. **Chapter banner on phone portrait covers the nest, Lumi and a fresh egg** for 1.8 s: `banner1_iphoneP.png`. `render.js:860`: `const cy = this.VW < 700 ? this.VH * 0.3 : this.layout.arena.y0 + 80;`
4. **Title tagline:** it runs across the live demo Tuck/eggs and wraps a one-word orphan ("parade!") at 960×540 and on iPad. On iPad it is also 11 px wider than the viewport (overflow.js: `tagline sw1334 r1377`). In `style.css:66` add `max-width:min(92vw, 46em); margin-inline:auto; text-wrap:balance;`.
5. **Title icon** (`icon.svg` has an opaque full-bleed background) shows as a hard-cornered square tile: `screen_title_*.png`. In `style.css:59` add `border-radius:22%;` to `.title-icon` (iOS-icon look).
6. **Golden egg on the light floors:** the fill has almost no luminance contrast (1.06–1.16), and the additive (`lighter`) glow washes it further into the moss, worst on Honey Hollow: `eggzoom_l2_none.png`, `eggzoom_l2_grayscale1.png`. In `render.js:607–608`, when `this.vis.cur !== 3` draw the glow with `source-over` at `0.35·a`, and add a 2 px `rgba(120,70,0,.6)` ring (`g.arc(x, y - z, 20 * sc, 0, TAU)`). Keep `lighter` on the Glade.
7. **Change Pictures, iPhone landscape / SE:** chapter names are cut off ("The Mushroom …", "The Bluebell Bro…") and the bg-card buttons overflow the card (overflow.js: `slot sw127/cw125`): `screen_custom_iphoneL.png`. In `style.css:155` set `.slot h3{font-size:calc(var(--u)*1.35)}`, and add `.slot:nth-child(n+3) .btns{flex-wrap:wrap;justify-content:center}`.
8. **Hop take-off puff covers Tuck's body** for about 0.4 s (a front-layer particle): `motion_hop.png` #1–#7. Spawn the take-off puff and ripple in layer `'back'` (weather.js hop burst). Keep the landing puff `'front'`.
9. **Loose eggs pile up against the bush** and overlap each other: `bonk_l0.png` #4–#13 (4 eggs stacked on the right edge). Mechanics: add a small egg–egg separation for `loose` notes (push apart when the distance is under 24 px) in `world.js` where loose notes step.
10. **Walking straight up or down,** Tuck stays side-on, so the first parade egg shows at her shoulder: `motion_dirs.png` (up). Acceptable for a side-facing sprite. Optional: tilt more when moving vertically, `render.js:661` `hv.tilt * 0.55` → `hv.tilt * 0.75`.
11. **Project `CLAUDE.md` is stale** (it describes Fen the fox, fox-cloud-kite, wind and Breezy, and a Play link to fox-cloud-kite). Outside my write scope; whoever writes docs should update it.

## What was checked and is fine
- Every menu screen at all 4 viewports (`screen_{title,how,settings,custom,pause,over}_*.png`). Panels fit on iPhone, iPad and desktop; smallest fonts are 11 px on phones (Change Pictures tags) and 12–14 px elsewhere. Only the overflows in P3-4 and P3-7.
- HUD: hearts, lullaby bar, golden-egg badge (faded ×0, gold ring once you have one), score with a plate on phones, pause and sound. Nothing sits under the notch or safe areas, and the Hop button is clear of the clearing and eggs (`hud_level*_*.png`).
- Golden-egg sequence: Lumi's Hermite swoop with banking and the wand sparkles. The spawn pops in with easeOutBack and a sparkle burst. The "Golden egg!" pill sits away from Tuck. The blink, then Lumi zips over, and it shrinks away (`gold_warn_*.png`, `gold_roll_*.png`, `gold_roll_zoom.png`, `gold_hide_*.png`).
- Bonk: "Boing!" at the cut point (not on Tuck), soft red flash, dizzy sparkles, loose eggs hop and roll then blink (`bonk_l0/l2/l3.png`, `bonk_iphoneP.png`).
- Custom pictures: the photo hero gets a round frame, custom eggs keep a coloured ring per kind, and the custom floor is calmed with a 16 % white wash (`custom_play_*.png`, `custom_screen_*.png`).
- Score Card at 960, iPad and both iPhone orientations (`scorecard_*.png`).
