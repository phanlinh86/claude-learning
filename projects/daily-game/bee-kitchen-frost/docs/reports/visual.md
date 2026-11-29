# Visual QA — Bizzy's Frosty Kitchen (2026-11-29)

Captured with `node tests/visual/capture.js` (served over a local node http server, Playwright Chromium; ~4.5 min;
`ONLY=screens,zones,lineups,bursts,overlap,deviceEdges,customPictures` picks jobs). Output: `tests/visual/out/` (gitignored).
No console errors in any run.

Views: desk 1280×720, iPhone landscape 844×390 (DPR 3, touch), portrait 390×844 (DPR 3, touch), iPad 1024×768,
iPad portrait 768×1024, iPhone with simulated 47 px notch insets.

## Overall
The art is consistent and charming: one outline weight, flat + one shade, the same palette family on all four floors.
Bizzy reads well everywhere (yellow on wood, white, ice and violet), the four flakes differ in **shape and** colour
(greyscale and deutan/protan pass, `lineup_*_gray/_deutan/_protan.png`), the raspberry jellies pop on every floor,
Frostie's sleepy face is sweet and never scary, the melt (shrink → droplets → ripple, `burst_melt.png`), flutter
descent with sway (`burst_flutter.png`), bank in turns (`burst_flap_bank.png`, lean up to b = −0.69), shield wobble-in
and pop with "Boing! Safe!" (`burst_shield.png`) and the zone crossfade (`burst_zone_transition.png`) all look right.
No old panda/volcano art is left in the game; leftovers are only in docs/comments (P2-6).

---

## P1 — must fix

### P1-1 Bizzy disappears under the HUD at the top of the arena
- **Where:** `overlap.png` frame "top-left under HUD" (Bizzy at ground (120,110) is only a ghost behind the score and
  shield-meter pills), "top-right under hearts" (half hidden). Same for the combo badge at top centre.
  `render.js:526-583` (`_hud`), world limit `ARENA.y = 92` + `bizzyR 18` → Bizzy's ground y can be 110, her sprite is
  drawn from y − z − 68.4 ≈ **16 … 84**, i.e. entirely inside the HUD band (score pill 8–50, shield meter 58–84,
  combo badge 50–82). Maker flakes and pop flakes (z ≈ 70) also pass behind the pills (`zone_desk_3_play.png`).
- **Fix (renderer only):** fade any HUD pill that overlaps Bizzy (or a flying flake) — at the top of `_hud`:
  ```js
  const T = w.bizzy, a = w.alpha || 0, bx = ix(T, a), by = iy(T, a) - iz(T, a);
  const bee = { l: bx - 40, r: bx + 40, t: by - 74, b: by + 4 };
  const fade = (x, y, ww, hh) => (bee.r > x && bee.l < x + ww && bee.b > y && bee.t < y + hh) ? 0.3 : 1;
  ```
  and wrap each pill block (score, meter, hearts, combo badge, shield meter) in
  `g.globalAlpha = fade(px, py, pw, ph); … ; g.globalAlpha = 1;` (ease it: keep a per-pill value and move it towards the
  target by `dt * 8` so it does not flicker). Do the same test for flakes with `z > 24`.

### P1-2 Zone ribbons / banners are drawn on top of Bizzy
- **Where:** `overlap.png` "top under ribbon" (Bizzy at y 140: the "Countertop / Catch 12 flakes!" ribbon covers her
  body), "behind Frostie" (hidden by ribbon + Frostie). The **"Bubble shield!"** ribbon appears mid-play wherever
  Bizzy is, and "X done!" lasts 2.5 s. `render.js:606-608` always draws at y 126/128.
- **Fix:** put the banner in the half of the stage away from Bizzy:
  ```js
  const T = this.world && this.world.bizzy, beeY = T ? T.y - (T.z || 0) - 34 : 470;
  const yB = beeY < 250 ? 420 : 128, yR = beeY < 250 ? 418 : 126;
  if (this.banner) draw(this.banner, yB, true); else if (this.ribbon) draw(this.ribbon, yR, false);
  ```
  (decide once when the banner starts — store `b.y` on creation — so it never jumps while showing.)

---

## P2 — should fix

### P2-1 "+N" score pop, "Ouch!" and "+1 ♥" sit on Bizzy's face
- **Where:** `burst_catch.png` frames 4-9, `burst_shield.png` frames 1-6, `zone_desk_0_play.png` ("+12" over her
  head). `render.js:212` (`y: e.y - 58`); Bizzy's head is drawn at y − 26 − 68…y − 26 − 30 = **e.y − 94 … e.y − 56**.
- **Fix:** `render.js:212` `e.y - 58` → `e.y - 118`; `:213` combo text `e.y - 88` → `e.y - 148`;
  `:221` Ouch `e.y - 80` → `e.y - 120`; `:223` honey `e.y - 60` → `e.y - 112`; `:220` bubble bonus `e.y - 92` → `e.y - 150`.
  Keep the catch ring at `e.y - 22` (that is where the flake was).

### P2-2 Jelly wobble is almost invisible
- **Where:** `burst_jelly_wobble.png` (24 frames over 3 s while moving): `squash` stays ±0.02 and spikes to only
  −0.18/−0.25 once every ~1.75 s; `jelly_2` (stretched) is used only for q > 0.12, so it practically never shows —
  the jellies **slide** like flat stickers. `render.js:404-412` + world `_squash` (`world.js` ≈ 826, `squashHop`).
- **Fix (renderer, no sim change):** add a gait wobble while moving:
  ```js
  const gait = moving ? Math.sin((c.walk || 0) * TAU * 2) * 0.35 : Math.sin(this.t * 2.2 + c.id) * 0.06;
  const qv = clamp(q + gait, -1, 1);
  const fr = c.state === 'dizzy' ? 'jelly_dizzy' : (qv > 0.12 ? 'jelly_2' : 'jelly_1');
  ```
  use `qv` instead of `q` for `qs`, and raise `hop` from `* 3` to `* 5`. (Or mechanics: `squashHop` ×2 and hop every
  0.45 s instead of ~1.75 s.)

### P2-3 Jelly visibly enters the bubble before it pops
- **Where:** `burst_shield.png` row 2 frames 3-7: the jelly overlaps the 92 px bubble for ~0.3 s, then the bubble pops.
  The pop uses the normal pinch distance `T.r + k.r - hitForgive = 24` px (`world.js:911-914`) but the bubble is drawn
  with radius 46 (`render.js:489`).
- **Fix (`world.js` `_pinches`):** when `this.bubble.on`, use `touch = T.r + k.r + 14` (= 48) and skip `hitForgive`,
  so the pop happens when the jelly reaches the rim. (Mechanics owns the number; add `CONFIG.shieldReach = 14`.)

### P2-4 Shield meter is hard to read
- **Where:** `burst_shield_hud.png`, `scr_desk_hud_meter.png`, `zone_desk_1_play.png`: white 55 % pill on the cream
  rim / white fridge, grey empty dots, the bubble icon at 55 % is nearly invisible; "Shield on!" is dark blue on
  white glass. It is also the only HUD pill not in the zone's HUD colour. `render.js:575-581`.
- **Fix:** `this._pill(left, sy, 168, 26, P.hud)`; empty dots `'rgba(255,255,255,.35)'` r 4; filled dots `'#8fdcff'`
  r 5 with a 1.5 px `'#fff'` stroke; bubble icon `globalAlpha = 1` always (draw at 22×22, `left + 5, sy + 2`);
  "Shield on!" `fillStyle = '#fff'`, font 15 px.

### P2-5 HUD text too small on iPhone, tiny in portrait
- **Where:** `scr_iphone_hud_meter.png`: "0 / 12 flakes" is 13 logical px → **9.4 CSS px** on an iPhone in landscape.
  `scr_portrait_hud_meter.png` (portrait, after "Play upright anyway"): the whole HUD is drawn at stage scale 0.406 →
  score 10.6 px, meter label **5.3 px**, while the HTML pause/mute buttons are 50 px — the hearts pill nearly touches
  the pause button. `render.js:527-561`.
- **Fix:** meter label `'900 13px'` → `'900 16px'` and move it to `top + 35`. In portrait (`this.portrait`), draw the
  HUD with `g.scale(hs, hs)` where `hs = Math.min(2, (this.VH - LH) / 2 / 70)` from the top-left of the letterbox
  and lay it out in two rows (row 1: score left + hearts right; row 2: full-width meter + shield meter), keeping
  `right ≤ this.hudRight`.

### P2-6 Old-game leftovers in docs and the README play link
- **Where:** `README.md:3-13` describes "Bizzy the panda", "Coco the parrot", "island", "pebble jellies", and the
  **Play link points to `panda-maker-melody`**; `CLAUDE.md:4,10,12,14,19` (panda, Coco, spring/summer/autumn/winter,
  ballistic arcs with one bounce); `tools/build.sh:5` comment; `render.js:2-3,115,277,623` comments (sea, island,
  meadow, beach). `render.js:331` shadow colour `rgba(28,40,24,…)` is the old meadow green.
- **Fix:** rewrite README/CLAUDE.md for the bee/kitchen game and set the Play URL to
  `…/projects/daily-game/bee-kitchen-frost/game/`; shadow colour → `rgba(36,34,58,…)` (neutral cool shadow that works
  on wood and ice).

---

## P3 — nice to have
1. **Landing rings faint on light floors** (`zone_desk_1_play.png`, fridge: cream ring on white glass).
   `render.js:327` — use `P.ring` per zone, e.g. fridge/freezer `'rgba(60,110,170,a)'`, keep cream on counter/icebox.
2. **Melting flake keeps a full-size shadow** (`burst_melt.png`). `render.js:336` — multiply rx/ry/alpha by the same
   melt scale `s` as `_flake` (`0.35 + 0.65 * clamp(left / 2, 0, 1)`).
3. **Bubble clips Bizzy's antennae** (`scr_desk_hud_shield.png`). `render.js:467` centre `y - z - 31` → `y - z - 36`,
   `render.js:489` size 92 → 100.
4. **Custom hero not used on the title / score card** (`custom_title.png`: default bee above the logo while the game
   uses the photo). `ui.js` — set `#titleIcon.src = A.thumb('hero')` when `A.hasCustom('hero')`.
5. **Frostie reads as a toaster** (mint box, two slot lights). `props/maker.svg`: add a small snowflake emblem on the
   chrome top or a frosty ice-cube window, so kids connect it with the snowflakes.
6. **Freezer peas** in `levels/freezer/ground.svg` are small saturated green dots near the play area; they sit next to
   the green fern flake (`lineup_2.png`). Desaturate to `#a9bfa0` at 60 % or keep them on the rim only.
7. **Rotate prompt icon** (`edge_portrait_rotate.png`) is a static rectangle. Add a 90° rocking CSS animation
   (`@keyframes rot{0%,30%{transform:rotate(0)}60%,100%{transform:rotate(-90deg)}}` 2 s infinite) on `.phone`.
8. **Pause panel covers Bizzy** at the spawn on iPhone (`scr_iphone_pause.png`) — acceptable for a pause, but the
   panel could be `max-height: 80vh` and slightly top-aligned so she shows below it.
9. **Game-over nap** sits on top of the cinnamon bun (`scr_desk_over.png`); in `_napBeside` (`render.js:629`) skip
   drawing props under the nap rect or shift `x` to the emptiest strip.
10. Colour-blind note: under deutan/protan orange ≈ green (olive) and purple ≈ blue — **OK** because the four shapes
    (star / hexagon / fern / ring) differ clearly; keep the shapes when re-drawing.

## Notes for the other teams (not visual)
- On **Easy**, a jelly set to `'chase'` falls back to `'wander'` within one step and (with `wanderPinch: false`) can
  rest overlapping Bizzy without any feedback (first `burst_shield`/`burst_bump` run on Easy). Fine for kids, but a
  small "nudge" puff would explain why nothing happened. The bursts now run on Normal.
