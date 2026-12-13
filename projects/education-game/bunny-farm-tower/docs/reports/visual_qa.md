# Visual QA — Momo's Farm Tower (2026-12-13)

Scope: every screen (title, settings, chapter banner, ask, hoist reach / mid-swing / hook open / hook back, drag, wrong
bounce, hint, pause, falling, landing, tower done + count, super hop crouch / rise / apex / land, munch, butterflies,
hens, clear, Talk time, chapter stars, session end) × 4 viewports (iPhone 393×852 @3 portrait + 852×393 landscape, iPad
820×1180 + 1180×820 @2) × en/vi, with notch insets emulated through the `--sa-*` CSS overrides (iPhone 47 px top/bottom
or left/right + 21 px home bar, iPad 24/20 px; island + home bar painted into the shots) plus a no-notch control; every
topic at ages 3, 4, 5, 7 (2nd ask of the last round + the super-hop apex on that tower); all 4 moods (ask, mid-swing,
apex, breeze hold, robin at night); a canvas-sampled contrast probe of every answer colour per mood (iPhone P, iPad L).
≈ 600 screenshots, all looked at through contact sheets and full-resolution crops.

Tools: `tests/visual/ft_capture.js` (sections `screens moods topics contrast nonotch`), `tests/visual/ft_analyze.js`
(→ `docs/reports/visual/analysis.md`, contrast tables + layout flags), both on top of `bt_lib.js`. Raw shots in
`docs/reports/visual/{screens,moods,topics,contrast,sheets}/` (gitignored; I added `moods/`, `contrast/`, `sheets/` to
`.gitignore`). Coordinates below are logical px (short side 720) unless marked CSS.

**What passes:** the hoist reads as a real machine (trolley on the beam, rope, hook clicked on top of the crate, crate
hangs at the rope end and tilts with the swing ±0.2 rad, hook opens and the crate drops cleanly); the super hop is a
natural crouch → stretched rise → apex → squash landing, and the paws meet the carrot exactly at the apex on every
device and tower height (paw = carrot bottom − 30 px, i.e. mid-carrot); night darkens the scenery but **not** the crates
(ΔE00 morning→night ≤ 0.5 for all 8 crate faces) nor Momo; barn windows glow; consistent flat cartoon style across Momo,
crates, stickers, farm; crate labels (eggs, numerals, letters, shapes, animal stickers) readable on every viewport;
Vietnamese text fits everywhere (no bubble overflow in 600 frames, no clipped diacritics in logo / bubble / Talk / done
panel; logo scroll overflow ≤ 2 px VI, invisible); no tray crate outside the safe area; canvas tap targets ≥ 100:
crates 155–171 × 160–177, small "size" crates use the same box, robin ⌀ 128, Momo 228 × 320; iPhone DOM buttons
103–211, Talk choices 192–202 (iPhone) / 114–123 (iPad).

---

## P1

### P1-1 Landscape: the parked hook hangs in front of the golden carrot (the goal) for seconds
`visual_qa_hook_hides_carrot.png`; raw `visual/screens/iphoneL-en-07-wrong-bounce.png`, `…-08-hint.png`,
`…-10-falling.png`, `…-11-landing.png`, `ipadL-*-07/08/10/11`.
After any send the trolley stays at the drop x (= the carrot x) with the rope at `ropeRest`. In landscape the goal sits
right under the beam: iPhone L hook 103–175 vs carrot 79–156 at x 642 (overlap 91–98 px), iPad L hook 124–196 vs carrot
100–178 at x 414 (91–97 px). The pulley block covers the carrot's face during the whole wrong-bounce → hint → retry
stretch and every landing. Only the next ask's `_parkHoist` moves it away. Portrait is fine (hook ends 250+ px above).
Also while hoisting (`05c`, `05d`, all viewports) the rope runs straight down through the carrot and the cloud (rope
drawn over both, 167–225 px of overlap).
**Fix:** `game/js/world.js` `_stepHoist`, case `'back'`, when `ub >= 1`: call `this._parkHoist()` (or park beside the
goal: `Hs.mv = { x0: Hs.x, x1: clamp(L.tower.x + L.LW / 2 + 70, Bm.x0, Bm.x1), t: 0, T: c.parkTime, delay: 0 }`), and
in `_parkHoist` allow it in phase `'bounce'`/`'drop'` too. For the rope: `game/js/render.js` `_game()` — draw the rope +
empty hook **before** `_cloud()`/`_carrot()` (split `_hoist` into `_hoistRope` drawn early and the hanging crate drawn
late), so the rope passes behind the cloud and carrot (reads as depth, not as a skewer).

### P1-2 Landscape, tall towers: Momo's head is behind the speech bubble at the super-hop apex
`visual_qa_apex_under_bubble.png`; raw `visual/topics/iphoneL-vi-a7-count-apex.png`, `iphoneL-*-a5-*-apex.png`,
`iphoneL-*-a4-*-apex.png`, `visual/moods/ipadL-*-apex.png`, `visual/screens/ipadL-*-13c-hop-apex.png`.
The climax frame hides the face: iPhone L 5 crates — Momo box top y 42, head x 418–616 vs bubble x 110–538, y 18–188
→ ears, hat, eyes and mouth all under the bubble, only the arm and the carrot stick out. iPhone L 4 crates: top 86 →
ears + hat hidden. iPad L 4–5 crates: Momo top 102–111 vs bubble bottom 161–193 → ears + hat brim hidden; carrot leaves
touch the bubble edge (carrot top 103). Portrait is fine (Momo top ≥ 288, bubble bottom 163/362).
**Fix:** `game/js/main.js` event handler: on `superHop` add a class to `#bubble` (e.g. `.hop` → `opacity:.0;
transition:opacity .15s` in `style.css`) and remove it on `munch` (the munch line is spoken after landing anyway). Or, in
`world.js` `computeLayout` (landscape), give the bubble `w = min(w, momo.x + jump apex dx − 0.35·momo.h − bubble.x)`
while the tower is ≥ 4 tall — the fade is simpler and keeps the line readable before/after.

---

## P2

### P2-1 iPhone portrait: beam and trolley are hidden behind the speech bubble — the rope seems to hang from the bubble
`visual_qa_portrait_beam_sun_moon.png` (left); raw `visual/screens/iphoneP-*-04…17*.png`, `visual/moods/iphoneP-*`.
`layout.beam.y = 326`, beam drawn 307–345, trolley 308–368, but the DOM bubble covers y 222–346 (1 line) / 222–362
(2 lines, x 24–698). `beamFor` wants `bubble bottom + 6 = 352`, but `maxY` (room for the tallest tower + hoistClear +
rope) clamps it to 326. Only the bottom 6 px of the trolley show; the hook looks glued to the bubble. (iPad P is fine:
beam 169 vs bubble bottom 163, the beam half-hides but the trolley shows.)
**Fix (pick one):** `world.js` CONFIG portrait — lower the reserved room so `maxY ≥ 352`: e.g. `hoistClear` −20 and
`ropeMin` −10 for tall portrait, or `bubbleHPort 124 → 100` (check that 2 lines at the iPhone font still fit) so the bubble ends at 322 and the beam sits under it. Fallback in `render.js _beam`: when the beam centre is
inside the bubble rect (`o.boxes.bubble`), draw beam + trolley at `bubble bottom + h/2 + 2` and the rope from there.

### P2-2 The sun (noon) and the moon (night) sit behind the HUD pills on iPhone portrait
`visual_qa_portrait_beam_sun_moon.png` (middle, right); raw `visual/moods/iphoneP-1-noon.png`, `iphoneP-3-night.png`.
Noon sun (estimated from the screenshot) ≈ x 380–520, y 120–260 → ≈ 70 % under the stars pill + bubble (HUD 241–700 × 104–207, bubble from 222). Night
moon ≈ x 500–600, y 130–230 → under the progress-dots pill and the bubble top. Morning/sunset suns are clear (left/right
low). iPad P noon is fine (sun under the bubble's right end but 80 % visible).
**Fix:** `game/js/render.js` sun/moon placement (the `sunX/sunY` → screen mapping, ≈ line 154): clamp the disc centre to
`y ≥ max(hud bottom, bubble bottom) + r + 8` (use `this._L.bubble` / `L.hud`) in portrait, or shift the noon arc apex to
`sunX 0.3` (left of the HUD) and the moon to `x ≤ 0.25·W` in portrait.

### P2-3 Finale hens stand in front of the NEXT round's answer crates
`visual_qa_hens_over_tray.png`; raw `visual/screens/iphoneL-hens-realtime-3.2.png`, `iphoneP-hens-realtime-3.2.png`
(real-time run, world unfrozen). Hens live 4.6 s from `sprinkles`; the next deal lands ≈ 2.0 s later and the ask opens
at ≈ 3.0 s, while the hens still peck at `tower.x + 0.75·LW + 40 (+78)` = right on the tray (iPhone L x ≈ 400–470 at
the first crate's edge, iPhone P on the green crate at x 569) and then walk out through the tray (3.3–4.6 s). They are
fx drawn after the pieces, so they cover the crates the child must tap at the start of the ask.
**Fix:** `game/js/render.js` `burst('hens')`: `life: 2.2` (walk in 0.6 s, peck 0.9 s, walk out 0.7 s — keep `walkIn` /
`out0` proportional), or remove hens on the `deal` event (`this.fx = this.fx.filter(f => f.k !== 'hen')` like the done
screen does); also draw hens before `_piece()` (behind the crates).

### P2-4 Butterflies (sunflowers → butterflies payoff) are nearly invisible
raw `visual/screens/ipadP-en-15-butterflies.png`, `iphoneP-*-15-butterflies.png` (crop in `visual/sheets/bf.jpg`).
Wings are pale lilac/cream, translucent, ≈ 26–30 px (estimated from the screenshots, not sampled), on the pale sky and
amid petal confetti of the same size and hue; the "sunflower turns into a butterfly" moment does not read — the sunflowers just vanish.
**Fix:** `game/js/block_art.js` `drawFlower(… out)`: keep the sunflower yellow `#F7D774` as the wing colour (the child
sees the flower become the butterfly), 1.6× size, dark body + 2 px `#8A5A2E` outline, alpha 1 until `out > 0.8`; and in
`render.js` hold the petal confetti (`sprinkles`) until the butterflies have flown ~1 s.

---

## P3

- **P3-1 Apex overlaps the tower side.** Feet at apex 1–63 px left of the tower edge; body (±0.3·h) + lean overlaps the
  top crates by ≈ 25–30 px (iPhone P feet 283 vs crate left 346, iPhone L 501 vs 574) and covers the sunflowers/count of
  crates n−1, n. Spec: "never over a crate". `world.js` CONFIG `hopSide` +30 (the carrot toss already aims at the paws).
  Raw `visual/screens/*-13c-hop-apex.png`.
- **P3-2 Green crate vs grass is the weakest pair.** Face ΔE00 13.7–16.6 / WCAG 1.29–1.40, top face ΔE00 9.5–11.8
  (noon, both devices: green `#4CC06B` on `#B3CC94`/`#AEC98F`). Reads thanks to the dark outline + halo, but a darker
  tray band would help: `render.js` draw a soft `rgba(90,70,40,0.10)` ground ellipse/strip under the tray row, or
  shift `GROUNDFILL.noon` toward olive `#C4CC94`. Natural-pine crates vs sunset grass: ΔE00 12.5, WCAG 1.04 (same fix).
  Night: blue ΔE00 16.5 / purple 20.1 vs night grass `#6F7993` (outline carries it; fine).
- **P3-3 Colour-blind pair.** Yellow/orange ΔE00 19.7 normal but 8.0 deutan; green/orange 8.2 protan (both pairs never
  co-occur below age 5 by rule; ages 5+ only). Optional: add a pattern/texture difference to orange crates.
- **P3-4 Pine crate face ≈ Momo's fur** (ΔE00 6–7.8) — no overlap in play, note only.
- **P3-5 Title (iPhone L, vi):** the mini tower's carrot touches the end of "Trại" and is under the tagline pill
  (`visual/screens/iphoneL-vi-01-title.png`). `render.js _titleScene`: in landscape, `tx = max(tx, logo right + LW)` or
  lower the cloud by the logo overlap.
- **P3-6 Hens are small** (62 px tall, ~9 % of short side) — consider 84 px. `render.js` `_drawHen(…, 62, …)`.
- **P3-7 iPad DOM buttons under 100 logical** (CSS sizes do not scale with the iPad's 820 short side): pause 56 CSS = 49,
  volume ± 64 CSS = 56, done Home 56–68, Talk label 16 px. Child-reachable: pause + Talk. `style.css`: `.icon-btn`
  `width/height: max(56px, 9 * var(--u))`, `.talk-choices button small { font-size: max(16px, 2.4 * var(--u)) }`.
- **P3-8 Seven eggs** (age 7 count) are cramped (5 + 2 rows, eggs ≈ 16 px) — `block_art.js` use a 4 + 3 layout.
- **P3-9 Count badges fade during the hop** — at night their translucent sage fill is low-contrast while fading
  (`visual/moods/ipadL-3-night-apex.png`); keep alpha 1 until `munch`.
- **P3-10 Star particles clipped at the top edge** on chapter / clear frames (`ipadL-*-17-clear.png`, `iphoneL-*-19-chapter.png`):
  spawn them below `ins.top + 20`.

## Contrast summary (canvas samples, `visual/analysis.md` has every table)
| mood (iPhone P) | grass bg | lowest face ΔE00 vs bg | lowest WCAG | Momo fur / overalls |
|---|---|---|---|---|
| morning | #BED09D | green 16.6, pine 16.6 | 1.12 (yellow, pine) | #E3D6C4 / #B0A1C4 |
| noon | #B3CC94 | green 14.4 | 1.07 (pine) | #E3D6C4 / #B2A3C4 |
| sunset | #BCBD8B | pine 12.5, yellow 18.7 | 1.04 (pine) | #E8DBC9 / #B2A2C5 |
| night | #6F7993 | blue 16.5, purple 20.1 | 1.11 (red) | #E2D5C4 / #B1A2C5 |
Closest answer colour to Momo: pink vs overalls ΔE00 18.0–18.3 (all moods) — distinct.

---

## Fixes applied (fixer, 2026-12-13)
- **P1-1 hook over the carrot** — `world._parkHoist` now runs as soon as the empty hook is reeled back up (`'back'` done),
  after a re-layout and between asks, and keeps the trolley ≥ max(LW/2, 80) + 50 px off the tower axis (tray side when
  there is room, else the other side), so the hook never hangs in front of the carrot / cloud. `render._game` draws the
  rope, trolley and hook right after the beam — behind the hay bale, cloud, carrot and tower (the hooked crate is still
  drawn on top). Unit test "the parked hoist never hides the goal" (every viewport, after a wrong bounce and a landing).
- **P1-2 Momo under the bubble at the apex** — `main.js` adds `.hop` to `#bubble` on `superHop` and removes it on `munch`
  (and on round / talk / session end / title); `style.css` `.bubble.hop { opacity: 0 }` with a 0.15 s fade.
- **P2-1 portrait beam behind the bubble** — `beamFor` uses `bubble bottom + beamGapBubble 36` in portrait (beam +
  trolley fully below a 2-line bubble); the lighter crate table (max 4 crates) gives the rope room. iPhone P beam y 356
  under bubble bottom 320. New unit layout test.
- **P2-2 sun / moon behind the HUD** — `render._skyTop`: in portrait the sun / moon disc centre stays ≥ max(HUD bottom,
  bubble bottom) + r + 8.
- **P2-3 hens over the next tray** — hens live 2.2 s (walk in / peck / walk out kept proportional), are drawn by
  `render._hens` before the crates (behind them) and are removed on the next `deal` (`render.clearHens()` from main).
  E2e group `hens` (iPhone L + P, bot): no hen on screen once the next crates are dealt.
- **P2-4 butterflies** — `block_art` butterflies use the sunflower yellow (`#F7D774` / `#F2B544`), a `#8A5A2E` outline ≥ 2 px,
  a dark body, 1.6× size, opaque until `out > 0.8`; `outTimeC 0.4 → 1.2 s` and they fly free of the crates (`flower.free`
  pose) so they stay visible while the crates clear; the petal confetti waits 0.7 s (≈ 1 s after `flowersOut`).
- Not changed: the P3 list (hopSide, grass contrast, colour-blind texture, title overlap, hen size, iPad DOM sizes, seven
  eggs, count badge alpha, star clipping).
