# Visual QA — Tansy's Dino Egg Dash (2026-12-07)

Report-only art-direction pass. Capture script: `tests/visual/capture.js` (rewritten for this game; groups
`screens tod change motion custom cvd`). Run `node tests/visual/capture.js` → 201 PNGs + `probes.json` in `tests/out/visual/`
(gitignored), no page errors. Sizes: desk 1280×720, phoneL 844×390 (notch + insets), phone 390×844 (Dynamic Island + insets), all DPR 2.
Every shot was looked at (via contact sheets plus full-res crops of the problem areas).

## What works
- **Tansy reads well** in every time of day: tangerine + teal satchel stands out against the pink dawn, green noon, lilac sunset
  (the sunset palette is violet/pink, not tangerine, so no clash) and the blue night. Her silhouette reads as a fox at phone size.
- **Night is cosy, not too dark**: the floor stays mid-blue, the lantern pool and fireflies give warmth, sleeping triceratops and
  glow-mushroom nests are charming. Nothing scary anywhere.
- **Fairness by eye is fine**: `probes.json` gives a visible-ahead time of (vis − 0.5)/speed = 3.6 s (dawn start), 5.9 s (noon), 3.7 s
  (late sunset), 2.8–3.0 s (night). At night objects are fully opaque from z ≈ 12 (≈ 2 s ahead), lit by the lantern; the rock stack
  at z 6 and the log at z 9 are clearly visible (`tod3_p50_desk_staged.png`). Firefly glints on far obstacles work as a heads-up.
- The level banner, "Level bonus", the hint line and the nest gate never cover Tansy, at every size (`change*_*`).
- The nest gate (stone posts + fern arch + next time-of-day badge) reads clearly and frames Tansy nicely when she runs through.
- The HUD switches to dark pills once `light < 0.7`; hearts, egg counter and the level pill read well over every background.
- Deuteranopia / protanopia: the three eggs keep distinct shapes (round speckled / tall spotted / plump zig-zag), so they stay
  distinguishable even where the hue is lost (`cvd_*`). Hearts become olive in CVD but have no competing colour.
- Screens (title, how to play, settings, change pictures, pause, game over + silver medal) fit at all three sizes with no clipping.
- Custom pictures work: a photo hero is a round sticker with paws, a dark star egg stays readable thanks to the halo, a photo
  background replaces the sky for all four times of day and is dimmed at night (`custom_*`).

## P1 — fix before shipping

### P1-1 Egg glows wash over Tansy and turn egg lines into a white smear (sunset after the lantern, all night)
- **Where:** `tod2_p95_desk_staged.png` (Tansy's head glows yellow-white, ear outlines lost), `tod3_p50_desk_staged.png` and
  `tod2_p70_desk_staged.png` (a row of 5 eggs in front of her is one white blur; only the nearest egg is recognisable),
  `change_desk_newday_banner.png`, `change2_desk_xfade_t2.5.png`, `custom_desk_play_sunset.png` (glow over the photo sticker).
- **Why:** `drawLight` adds the egg glows with `globalCompositeOperation = 'lighter'` **after** all items, so an egg at z ≈ 2–4 in
  Tansy's lane (which projects exactly where her head is) is added on top of her; overlapping glows of an egg line sum to white.
  The egg's own white halo in `drawItem` and the darkness hole stack on top of that.
- **Fix (game/js/render.js):**
  - line 578 → skip glows that would land on Tansy and make them smaller/softer:
    ```js
    const p = this.proj(it.x, it.y, it.z, cx), r = Math.max(5, p.u * 0.32), col = hex(EGG_COL[it.o.variant % 3]);
    if (it.z < 3.5 && Math.abs(p.sx - ph.sx) < 0.75 * this.laneW0) continue;   // never wash over Tansy
    ```
    and line 579 alpha `0.4 * L * f` → `0.22 * L * f`.
  - line 333 (egg halo in `drawItem`): stops `0.5 / 0.3` → `0.4 / 0.16` (keeps eggs popping on light floors, stops stacking).
  - line 560 (darkness hole per egg): radius `p.u * 0.7` → `p.u * 0.5`.
  Re-check `tod2_p95_*`, `tod3_p50_*` staged shots: each egg colour and shape must be visible in a line of five.

### P1-2 The mist / dusk haze is a flat rectangle with a hard top edge (worst in portrait)
- **Where:** `tod0_p05_phone_play.png` / `tod0_p05_desk_play.png` (a straight horizontal line across the whole screen at
  `horizonY − 6`, a flat pink slab under it), `tod3_p50_phone_play.png` (a dark stripe across the far trail), and the crossfades
  `change2_phone_xfade_t0.05.png` / `t0.35` (the **night** haze stripe drawn over the still-visible sunset scene — a dark bar
  slicing the screen), `change0_desk_xfade_t0.35..t1.2` (noon haze band while vis eases 34 → 36), `custom_desk_play_dawn.png`.
- **Why:** `drawHaze` (render.js:520–527) fills `fillRect(0, hy − 6, VW, …)` with a gradient that is fully opaque at its top, uses
  only the current zone's haze colour during the crossfade, and has no texture. The night haze `#1d2556` is darker than the night
  floor, so the far trail ends in a black wall rather than fading.
- **Fix (game/js/render.js:520–527)** — feather the top, mix the colour on crossfades, add drifting wisps:
  ```js
  drawHaze(g, cx) {
    const w = this.world, V = w.vis || ZMAX; if (V >= ZMAX - 0.5) return;
    const Pa = ZONE_INFO[this.vis.prev].pal, Pb = ZONE_INFO[this.vis.cur].pal;
    const hz = this.vis.t >= 1 ? Pb.haze : mix(Pa.haze, Pb.haze, this.vis.t), hy = this.horizonY;
    const y0 = this.proj(0, 0, Math.max(1, V - 6), cx).sy, y1 = this.proj(0, 0, V, cx).sy;
    const top = hy - Math.max(28, (y0 - hy) * 0.9);            // fade out over the far hills, no hard edge
    const H = Math.max(1, y0 - top), gr = g.createLinearGradient(0, y0, 0, top);
    gr.addColorStop(0, clear(hz)); gr.addColorStop(clamp((y0 - y1) / H, 0.05, 0.6), hz);
    gr.addColorStop(clamp((y0 - hy) / H, 0.62, 0.9), hz); gr.addColorStop(1, clear(hz));
    const A = this.vis.cur === 0 ? 0.92 : 0.85;
    g.globalAlpha = A; g.fillStyle = gr; g.fillRect(0, top, this.VW, y0 - top);
    // soft wisps drifting sideways so it reads as mist, not a band
    for (let i = 0; i < 6; i++) {
      const ww = this.VW * (0.3 + 0.1 * hash(i + 3)), x = (((hash(i) + this.time * 0.012 * (1 + i % 3)) % 1.3) - 0.15) * this.VW;
      const y = lerp(hy - 6, y1 + 0.3 * (y0 - y1), hash(i + 7));
      this.drawSpr(g, 'p_mist', x, y, ww, ww * 0.5, 0.5, 0.5, 0, null, null, A * 0.35);
    }
    g.globalAlpha = 1;
  }
  ```
  and palette night haze `#1d2556` → `#34437a` (render.js:16 and `game/assets/default/levels/palette.json` `night.haze`) so the far
  trail fades into the night floor instead of a dark wall. (The darkness overlay still makes it dusky.)

## P2 — should fix

### P2-1 "+10" pickup texts stack on the level banner and show on the title screen
- **Where:** `change0_desk_xfade_t3.1.png` (three "+10" stacked over "Sunny Noon"), `change_phone_newday_banner.png`,
  `screen_phone_title.png` (a stacked "+10 +10" next to the Play button — the title demo bot collects eggs).
- **Why:** render.js:425 pushes a text for every egg, clamped to `y ≥ ins.top + 140`, i.e. inside the banner band; the title demo
  isn't excluded (flyers are, texts are not).
- **Fix (render.js:425):**
  ```js
  if (TD.Game && TD.Game.mode !== 'playing') break;   // no juice text in the title demo
  const yMin = this.banner ? (this.portrait ? this.ins.top + 250 : this.horizonY + 20) : this.ins.top + 140;
  this.texts.push({ x: p.sx + 0.45 * p.u, y: Math.max(yMin, p.sy - 1.25 * p.u), s: '+' + e.points, t: 0, col: EGG_COL[e.variant % 3] });
  ```
  (put the `break` after the sparkle/ring burst so the title demo still sparkles.)

### P2-2 At dawn / noon the eggs are not the brightest things on the trail
- **Where:** `cvd_tod0_p05_desk_staged.png` (grey panel: the cream egg ≈ trail value), `tod0_p05_desk_staged.png`.
  Probe: dawn trail luminance 214–224, egg_0 fill ≈ 243 — ratio ≈ 1.1:1; the white halo is invisible on the pale trail.
  They read only through their outlines; in mist (the haze lightens everything) they get weaker.
- **Fix:** darken the trail a step so eggs pop by value, keeping the light packed-earth feel:
  dawn `path` `#e8cfb6` → `#d9bda3`, noon `path` `#e9d3a9` → `#dcc497` (render.js:13–14 and `palette.json`). Divider stays light.
  Optionally give eggs a faint contact ring on light floors: in `drawItem` (render.js:330) also draw the shadow for every
  live egg on the ground at alpha `0.22` instead of `0.16`.

### P2-3 Sunset lantern glow bleaches Tansy's tail and haunch
- **Where:** `tod2_p70_phone_staged.png`, `change2_phone_gate_far.png`, `tod2_p95_desk_staged.png` (right half of Tansy pale yellow;
  the cream tail tip merges with the glow).
- **Fix (render.js:571):** additive lantern alpha `0.55 * L` → `0.38 * L` and radius `0.55` → `0.45 · laneW0`; keep the
  `lanternPop` swell (it is the nice "Lantern on!" moment).

## P3 — polish

1. **Tail tip is a stair-step polygon** (`docs/art/characters_sheet_light.png`, `tod2_p95_desk_staged.png` crop): the cream tip edge
   reads as pixel aliasing at large sizes. Redraw the tip as 3 soft scallops (quadratic curves) in `tools/art-characters` for
   `tansy_0..3`, `tansy_jump`, `tansy_happy`, `tansy_ouch`, then rebuild the SVGs.
2. **Run cycle tail flips sides every 2 frames** (`motion_noon_run.png`: tail right, right, left, left): with no in-between it
   reads as a flicker at speed. Either keep the tail on one side and swing it ±10° per frame, or add a centred tail in frames 1 and 3.
3. **Night trail looks like a headlight cone** (`tod3_*_phone_staged.png`): the three lantern holes at z 2.5/5.5/9 light the whole
   trail flatly to the far end. Cosier: render.js:555 radii `p.u * (2.2 − zz·0.08)` → `p.u * (1.8 − zz·0.08)` and strength
   `L * (0.75 − zz·0.04)` → `L * (0.7 − zz·0.05)` — still keeps z ≤ 12 readable.
4. **Bump flash at night** (`motion_night_bump_*`): the `#ffd6d6` flash at 0.25 turns the whole night screen grey for ~0.2 s.
   render.js:436: use `this.flash = this.vis.cur === 3 ? 0.12 : 0.25`.
5. **Level-up flash** (`change0_desk_xfade_t0.05.png`): 0.5 alpha cream over everything washes out the banner's first frames;
   render.js:444 `this.flash = 0.5` → `0.3`.
6. **Silver medal reads as a pearl / moon** on the cream card (`screen_*_over.png`). `game/css/*.css:90` add a rim:
   `.medal.silver{…;box-shadow:inset 0 0 0 calc(var(--u)*.5) #8f9aa5}` (and the same idea for gold `#c9930a`, bronze `#9a5520`).
7. **How to Play on 844×390** (`screen_phoneL_how.png`): body text ≈ 9 css px — small for a parent reading aloud; allow the panel
   to scroll and use ≥ 11 px.
8. **Portrait framing** (`tod*_phone_*`): Tansy sits at the bottom fifth and ~40 % of the screen is sky; objects at z 6–9 are small.
   Consider `horizonY` 0.36 → 0.32·VH in portrait (render.js:91) so the trail gets more height. (Inherited from the fork.)
9. **Project `CLAUDE.md` is still Otto's Playroom Dash's** (goal, rules, "acorns", `otter-toyroom-run`) — update it for Tansy.

## Notes on the capture script
- `tod` stages a fixed row set (rocks/fern trees/logs at z 6–29, a puffball from sunset, egg rows and an arc) at progress
  0.05/0.5/0.95 (dawn), 0.5 (noon), 0.1/0.45/0.55/0.7/0.95 (sunset: dimming, lantern lighting, full lantern), 0.1/0.5/0.9 (night);
  `probes.json` has light, vis, lantern, speed, seconds of visibility and trail luminance per shot.
- `change` covers dawn→noon and sunset→night (gate far/mid/near/through + crossfade timeline), the "Lantern on!" moment and the
  new-day banner. `motion` covers run, lean, jump, bumps (rock, log, puffball), log jump and egg flyer at noon and at night.
- The motion crops in landscape are wider than intended (`__heroRect` uses `laneW0`, which is large at 1280×720); they are still
  readable as contact sheets.
