# Quill's Toy Tower: visual QA report (2026-12-13)

Art director / visual QA. I only reported problems and did not change any game code.
Captured with `node tests/visual/capture.js [screens|moments|motion|coin|cvd|custom]` (136 files in `tests/out/visual/`, gitignored). The contact sheets are in `docs/reports/img/`.
Viewports: desk 1280×720, phone 844×390 (DPR 3, touch), iPad 1024×768, iPad portrait 1024×1366, phone portrait 390×844 ("Play upright anyway").
No page errors or console errors in any run.

## What already looks good
- The ollie arcs are clean parabolas. Flight takes 1.39 s home-to-home on 1×, 1.85 s on 0.5× and is snappy on 1.3×. The ollie and return paths overlap neatly (`img/ok_trail_L3.jpg`, `img/ok_ollie_L3.jpg`). Quill faces his direction of travel, tilts with his velocity, squashes when he lands and when he gets home.
- The toy pop is a springy rise with a small overshoot. The boop waits for Quill to land. The booped bounce is nice (`img/p3_wow_loses_cap.jpg`, rows 1–2).
- Gravity gauge: the needle eases toward the new value, and on "Gravity shift!" the pill wobbles 3 times over about 1.6 s (`img/ok_gauge_pulse.jpg`).
- Napping and awake toys are easy to tell apart at phone size, in greyscale and under deuteranopia. The cues are closed eyes, folded paws, the "z"s and the cap, against open eyes and a coin with a star (`img/ok_gray_L1.jpg`). Half-up toys (h 0.45) can also be read by face and cap.
- The attic is dark but not too dark. The toys and boxes pop out well, and the coins have good contrast on all four floors.
- The letterbox fill is seamless on 2.16:1 phones and on 4:3 iPad. All the DOM screens (title, how-to, settings, customise, pause, game over) fit on every viewport.

---

## P1 (fix before release)

### P1-1 Every napping toy's nightcap is cut flat at the top (all 3 kinds)
`img/p1_nightcap_clipped.jpg`. The cap's cone tip and pompom stick out above the 140×150 viewBox (y < 0), so the cap is sliced off in a straight line on every napper, every floor and every device. This is the main "don't tap" cue, and right now it looks broken.
- Where: `tools/art-characters/gen.js:101-111` (`nightcap`), called at `:352`, `:357`, `:362`. The cone height is `0.86·w` above the base, and the base sits at `cy` 14–16, so the tip lands at about y −11.
- Fix (lower the base, flatter and floppier cone):
  ```js
  // gen.js nightcap(): cone control points
  const cone = P(`M${-h},0 C${-h},${f(-w * 0.5)} ${f(w * 0.1)},${f(-w * 0.66)} ${f(w * 0.88)},${f(-w * 0.34)} C${f(w * 0.6)},${f(-w * 0.3)} ${h + 1},${f(-w * 0.22)} ${h},0 Z`);
  // pompom: Ci(w * 0.9, -w * 0.32, 6) and the highlight at (w*0.88, -w*0.35)
  teddy: cap: () => nightcap(66, 22, 30, -12),
  robot: cap: () => nightcap(54, 22, 28, -18),
  bunny: cap: () => nightcap(62, 21, 28, -10),
  ```
  Then add an assert to the generator: rasterise each `*_sleepy.svg` and fail if any pixel in rows 0–1 has alpha > 0.

### P1-2 The coin's flip into the piggy bank is about 35 % off-screen or hidden behind the HUD
`img/p1_coin_flight_offscreen.jpg` (desk, 1×). The flight aims for an apex 46 px above the slot (y1 = 30), so `top = −16`. From t 0.45 to 0.70 of 0.77 s the coin is above the canvas. It also passes under the gravity gauge pill, because `_fx()` is drawn before `_hud()`. The child sees the coin go up past the shelf and then vanish, so the payoff moment (the coin landing in the bank) is lost.
- Where: `game/js/render.js:212-215` (`_coinFlight`), `:442-455` (flyers drawn in `_fx`), `:280-282` (draw order).
- Fix:
  ```js
  // _coinFlight: keep the apex on screen
  const top = Math.min(y0, y1) - 14;            // was − 46; slot at y 30 → apex y 16 (coin radius ≤ 22 at the end)
  // draw(): move the flyer loop out of _fx() into a new _flyers() and call it AFTER the HUD:
  if (mode !== 'title') { g.translate(0, this.hudDy()); this._hud(w); g.translate(0, -this.hudDy()); }
  this._flyers();                               // coins fly OVER the gauge and drop into the bank
  ```

### P1-3 "+10" / "Star coin! +100" / "Combo 5!" text covers Quill during the whole high-five
`img/p1_text_hides_highfive.jpg` (back-middle robot, Block Workshop). The catch text spawns at `e.y − 92`, which is exactly where Quill stands on the toy's head (feet at hole.y − 112s). `_fx()` draws it on top of Quill. From landing to take-off (0.18 s) Quill's body is hidden behind the text, and only his board shows. "Combo N!" at (480, 190) also sits on his path home.
- Where: `game/js/render.js:188` (text y), `:200` (combo y), `:279-281` (Pip is drawn before `_fx`).
- Fix: draw the rings and texts before Quill so he is always on top, and start the text above his head:
  ```js
  // draw(): this._particles('front'); this._fxUnder(); this._pip(w); this._flyers()…   (texts+rings in _fxUnder)
  // :188
  y: Math.max(96, e.y - 175),          // above Quill's spines (Quill is ~100 px tall at the head point)
  // :200  combo banner below the shelf and off Quill's centre path
  { x: 480, y: 238, ... }
  ```

### P1-4 Game-over title still says "What a glow!" (left over from the firefly fork)
`img/p1_over_title_glow.jpg`. This game has no glow theme. The spec says 0 hearts means "closing time".
- Where: `game/index.html:67`.
- Fix: `<h2 class="over-title">Closing time!</h2>`. Optionally pick the line by medal in `ui.js` showOver: `'Piggy bank full!'` for gold or platinum.

---

## P2 (should fix)

### P2-1 The gravity gauge overlaps Quill's head at the top of every ollie and return
`img/p2_apex_vs_gauge.jpg`. Apex feet y is 112 (ollie) and 96 (return), so his spines and nose reach y ≈ 0–60 at x 430–535. The gauge pill spans x 506–618. On the return his face goes under the translucent pill, on every floor.
- Where: `game/js/render.js:10` `GAUGE = { x: 560, y: 37 }`.
- Fix: `GAUGE = { x: 650, y: 37 }` (pill x 596–708). It stays clear of the DOM pause/mute buttons on phone (≥ 925 logical), iPad (≥ 840) and iPad portrait (≥ 797).

### P2-2 The floor sign covers the front-row toys while the first toy pops
`img/p2_sign_covers_front_toy.jpg`. The card plus gravity tag covers x 315–645, y 428–532 until t = 1.75 s. The first pop of a floor comes at `START_DELAY` 1.5 s and always holds a coin. On Block Workshop, Marble Run and Attic the front-middle toy's coin and paws are completely hidden. On Plushie Loft both front-middle boxes (x 375, 585) are half covered.
- Where: `game/js/render.js:539` (alpha envelope), `:240` (lifetime).
- Fix: finish the sign before the first pop:
  ```js
  const a = t < 0.25 ? t / 0.25 : t > 1.0 ? Math.max(0, 1 - (t - 1.0) / 0.35) : 1;   // :539
  if (this.banner) { this.banner.t += dt; if (this.banner.t > 1.4) this.banner = null; }  // :240
  ```
  (Alternatively make `START_DELAY` 1.9 in world.js, but that belongs to the mechanics owner.)

### P2-3 Elevator ride: the floor you are leaving loses its toy-box fronts
`img/p2_elevator_no_box_fronts.jpg` (0.2 s frame). The burrow fronts are drawn per hole only for the current layout (`_critters`). The old floor slides away showing only the dark box backs, which read as holes in the floor: the block faces, pom-poms, wheels and stars are missing.
- Where: `game/js/render.js:267-275`.
- Fix (after `this._critters(w)`):
  ```js
  if (prev) {
    const n = QTT.Assets.SEASONS[this.vis.prev];
    g.translate(0, lift.prev / this.k);
    for (const h of QTT.World.LAYOUTS[this.vis.prev]) this._img(n + '_burrow_front', h.x - 85 * h.s, h.y - 45 * h.s, 170 * h.s, 90 * h.s);
    g.translate(0, -lift.prev / this.k);
  }
  ```
  Related (P3): the weather particles are not translated by the lift, so the new floor's confetti and stars float over the old floor during the ride. Fade `this._particles` alpha by `this.vis.fade` while `prev`.

### P2-4 Portrait: the coin's flight is not a parabola but a "rocket" at the end
`img/p2_portrait_coin_rocket.jpg` (390×844, attic). The HUD sits about 830 logical px above the stage, and `_fx` adds `hd·u²`. The coin rises gently, then in the last 15 % of the flight it shoots up the whole empty wall at high speed. This is the least physical motion in the game.
- Where: `game/js/render.js:213` and `:446`.
- Fix: aim the real parabola at the bank's on-screen position and drop the `hd·u²` term:
  ```js
  const x1 = JAR.x, y1 = JAR.y - 8 + this.hudDy();          // :213
  const y = f.y0 + f.vy * t + 0.5 * f.g * t * t;              // :446
  ```
  On portrait the flight becomes about 1.1–1.5 s (longer on floaty floors), which fits the twist. Because this is a fallback layout, P2 is enough.

---

## P3 (polish)

1. **Score pill and gauge pill are too translucent over busy art.** Bunting, the attic round window, string lights and the clock show through behind "1230" and "×2" (`img/p2_hud_pill_busy_bg.jpg`, `phone_play_L3.png`). During the elevator the brown slab shows through as well. `render.js:14-17` `pill` alpha .55–.62 → **.80**, or put a 2 px darker inner fill under the score text.
2. **Title screen shows two Quills.** The app icon sits right above the live demo Quill on his shelf, and the logo text crosses the shelf (`img/p3_title_two_quills.jpg`, every viewport). `css/style.css:59` → `.title-icon{display:none}` on the title (the live Quill is the mascot), or hide `_pip` while `mode === 'title'` until the bot's first hop.
3. **The just-woken ("wow") frame drops the nightcap,** so the cap pops off and back on (`img/p3_wow_loses_cap.jpg`, row 3). In `tools/art-characters/gen.js` `toy(kind,'wow')`, keep the cap knocked askew: `nightcap(cx+6, cy-2, w, rot-22)`.
4. **"Shh… napping!" sits on the shelf and its brackets** when the napper is in the back row (`img/p3_shh_text_on_shelf.jpg`). `render.js:195`: `y: Math.max(214, e.y - 84)`.
5. **iPad portrait / tall screens: the floor's lower band repeats with a visible seam.** On the Marble Run floor this produces repeated rail arcs every 160 px (`img/p3_ipadP_track_repeat.jpg`). Blocks shows faint plank seams too. `render.js:128` repeats file rows 380–540. Take a calmer band (`fl, 0, 470, 1920, 70`, step `70*k − 1`), or ask the environment artist to keep floor.svg rows 470–540 free of the track oval.
6. **The star coin is only distinguished by colour.** In greyscale the star coin and the plain coin look the same (`img/ok_gray_L1.jpg`). The glow pulses faster (9 vs 5), but in `firefly_gold.svg` the 3 white sparkles are tiny. Make them 1.6× larger and add a white ring at r 26 so the star coin has a shape cue as well.
7. **The gauge number changes instantly while the needle is still easing** ("0.7×" while the needle is at 1.0 for about 0.3 s). `render.js:530` → `(Math.round(this.gNeedle * 10) / 10) + '×'`.
8. **The "GRAVITY" label is 10 px** (≈ 7 CSS px on an iPhone in landscape, 4 px in portrait). `render.js:531` → `800 12px`, and drop it on portrait.
9. **Phone portrait "Play upright anyway":** the HUD is tiny (score ≈ 12 CSS px) and the top 45 % is empty wallpaper (`img/p2_portrait_hud_tiny.jpg`). The rotate prompt covers this, so it is low priority. If you keep the mode, scale `_hud` by `1/this.cssScale·0.55` around the top-left in portrait and lay it out in two rows.
10. **A custom "Toys" picture used as a napper has no nightcap,** only 75 % alpha and "z"s (`img/p3_custom_napper.jpg`). This was already open in the fork. `render.js:366-370`: draw a small cap (reuse the nightcap path from a sprite, e.g. add a `nightcap.svg`) over the top-right of the circle.
11. **Plushie Loft fabric bins** read as trampolines (dark teal disc, thin rim) in `levels/plush/burrow_back.svg`. A taller stitched side band on `burrow_front` would sell "toy bin".
12. **The "Reset" buttons on Change Pictures** have white text on light grey (contrast ≈ 1.8:1). Use `.btn-grey` text `#5b5048` or a darker grey fill.
13. **Repo hygiene (not visual):** `CLAUDE.md` still describes the fork (Pip the frog, desert oasis, dated 2026-11-27). The lead should rewrite it. `css/style.css:316,365` comments also mention fireflies, Pip and desert friends.

## Files
- `tests/visual/capture.js`: updated for this game. Kinds are teddy/robot/bunny. Added a 390×844 phone-portrait view and changed the iPad-portrait view to 1024×1366. Added elevator sheets for 0→1, 1→2, 2→3, 3→0; "Gravity shift!" banners; ollie sheets on all four gravities; landing and high-five; feet trails at 1×, 0.5× and 1.3×; dizzy; pop, boop and wake; coin flip at 1× and 0.5×; home dust; gauge pulse; ambient per floor; apex vs HUD; a close-up of the coin flight in landscape and portrait (`coin` section); CVD; and custom pictures.
- `docs/reports/img/*.jpg`: 19 contact sheets, each under 400 KB.
