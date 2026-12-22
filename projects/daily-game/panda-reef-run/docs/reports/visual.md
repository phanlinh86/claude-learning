# Visual QA — Suki's Cupcake Reef (2026-12-22)

Capture script: `tests/visual/capture.js` (adapted from the fork: phones at DPR 3, new groups `magnet`, `hud`, `props`, `juice`,
custom pictures through the real Change Pictures UI with `setFiles`, colour-blind sheets now include magnet shots).
Run `node tests/visual/capture.js [screens tod change magnet motion hud props custom juice cvd]` → `tests/out/visual/` (271 PNGs,
no page errors). Sizes: desk 1280×720 DPR 2, phoneL 844×390 DPR 3 (simulated notch + home bar), phone 390×844 DPR 3.

**Overall:** the art looks good. Suki reads as a panda from behind at every size. The four times of day are distinct and soft, and the
night is cosy, not scary: there is plenty of blue light, the cupcakes glow and the obstacles glimmer. HUD contrast is fine in every
time of day; the HUD switches to dark pills at night. The party arch reads at once. Nothing looks like a known character: the
pufferfish is a round lemon puff, the turtles are generic, and there are no clownfish. No stretched sprites, black bars or missing
images. All the problems are in the **magnet moment** (too much text and sparkle on and around Suki) and in one prop.

## P1

### P1-1 The magnet moment's texts pile up into an unreadable heap, and on an iPhone in landscape "Magnet!" is hidden under the level pill
`tests/out/visual/juice_phoneL_pull_texts2.png`, `juice_phone_pull_texts.png`, `screen_desk_play_hints.png`
The pull catches about 18 cupcakes in 0.8 s. Each catch pushes its own "+10" (render.js:495-496), the combo adds "10 cupcakes in a
row!" (:500), and "Magnet!" (:523) is drawn at the same `footY − 2.1·laneW0`. On phoneL (VH 540, laneW0 ≈ 194) that is y ≈ 63, and
it then rises 18 px, so "Magnet!" ends up behind the "Level 2 · Noon" pill and the combo line runs into it. "Head-lamp on!" (:514)
has the same y. In portrait, "Magnet!", the combo line and a dozen "+10"s print on top of each other.
**Fix (render.js):**
```js
// helper, next to onEvents
_bigText(s, col) {
  const alive = this.texts.filter(t => t.big && t.t < 1.2).length;
  const y = Math.max(this.ins.top + 96, this.footY - this.laneW0 * 2.1) + alive * 34;   // below the biome pill, stacked
  this.texts.push({ x: this.VW / 2, y, s, t: 0, col, big: true });
}
```
Use `this._bigText(...)` at :500 (combo), :514 (head-lamp) and :523 (Magnet!). For pulled catches, merge the "+N" into one running
text instead of one per cupcake (:495-496):
```js
if (e.pulled) {
  const r = this.texts.find(t => t.pull && t.t < 0.5);
  if (r) { r.n += e.points; r.s = '+' + r.n; r.t = Math.min(r.t, 0.15); }
  else this.texts.push({ x: this.VW / 2 + 0.9 * this.laneW0, y: Math.max(yMin, this.footY - 1.6 * this.laneW0), s: '+' + e.points, n: e.points, pull: true, t: 0, col: '#ffb3c6' });
} else this.texts.push({ ...existing... });
```
Also skip the combo text while `w.magnet` is on (the merged "+N" already says it), or show it only when the magnet ends.

## P2

### P2-1 The pickup and the catches cover Suki with white discs and sparkles
`magnet_desk_z0_pickup.png`, `magnet_desk_z0_pull_sheet.png` (0–240 ms), `magnet_desk_z3_pull_sheet.png`, `juice_phone_pull_texts.png`
At pickup the taken magnet bubble is drawn at 1.25× on Suki's chest for 0.35 s (render.js:386-387; world.js:483 moves it up at
2.2 u/s), on top of two `ring` bursts of 0.6 u (:518). The result is a big white disc over her body. During the pull, every catch fires
5 sparkles + a ring at Suki's centre (:493), so her shoulders are covered in white starbursts for about 0.8 s.
**Fix:**
- render.js:377-388: when `taken`, don't draw it in the world (`if (taken) return;`). Instead push a flyer to the magnet pill in
  `magnetGet` (:516): `this.flyers.push({ x: p.sx, y: p.sy, t: 0, v: 'magnet' })`, and in drawJuice (:675-678) use key `'magnet'`
  and target `this._magPill ? {x: this._magPill.x0 + 20, y: this._magPill.y0 + 17} : hp` when `f.v === 'magnet'`.
- :518: centre the ring on Suki so it *encircles* her: `wx.burst('ring', hp.sx, hp.sy - 0.5*hp.u, 1, { speed: 0, life: 0.45, size: 1.5 * hp.u, layer: 'front' })`
  with `hp = this.proj(w.hero.x, w.hero.y, 0, cx)`. Sparkles: `speed: 260`, `life: 0.45`, so they leave her body quickly.
- :493 for `e.pulled`: no ring, 2 sparkles, placed on the magnet ring, not on her back:
  `const a = Math.random() * TAU; wx.burst('sparkle', p.sx + Math.cos(a) * 0.62 * p.u, p.sy - 0.5 * p.u + Math.sin(a) * 0.26 * p.u, 2, { speed: 90, life: 0.3, size: 0.08 * p.u + 4, spread: TAU, layer: 'front' });`

### P2-2 Pulled cupcakes spin all the way round and fly upside down (they look like pink bells or jellyfish)
`hud_phoneL_z1.png` (the big upside-down pink cupcake right of Suki), `custom_phone_play_night_magnet.png` (upside-down faces)
world.js:606 spins `o.rot` without limit, and render.js:367 uses it as the draw angle (`wob = o.pulled ? it.rot : …`).
**Fix render.js:367:** `const wob = o.pulled ? 0.35 * Math.sin(it.rot) : Math.sin(this.time * 2.4 + o.id * 1.7) * 0.12;`
The cupcakes then rock ±20° as they swirl in and always stay upright and readable.

### P2-3 The party-table prop has tiny cupcakes that look like the real pickups
`props_phoneL_z1.png`, `screen_phoneL_play_banner.png`, `magnet_desk_z0_pickup.png` (left)
The stand carries 4 minis in the real cupcake colours (mint/pink/cherry, lilac/white, gold/chocolate). They are only 32 % muted
(tools/art-environment/gen.js:381), at the path edge, often at the same screen size as a pickup 6–10 u ahead. In magnet shots it
looks as if the magnet missed them.
**Fix (tools/art-environment/gen.js:406-416, then regenerate the assets):** put sea treats on the stand instead of cupcakes. Replace
the four `mini(...)` calls with pearls and shells:
```js
const pearl = (x, y, r) => circ(x, y - r, r, '#f4f1ea', SO('#b9b3a8', 1.2)) + circ(x - r * 0.35, y - r * 1.35, r * 0.3, '#ffffff', op(0.8));
g += pearl(58, 119, 6) + pearl(70, 119, 5) + pearl(92, 119, 5) + scallop(104, 119, 8, shellC, shellO, 8);
g += scallop(80, 95, 9, L('#f2c4d0'), shellO, 0) + pearl(80, 86, 4);
```
(or keep the minis but `muted = c => mix(L(c), L('#c6c0cc'), 0.75)` and drop the cherry/top circle). Also update the DESIGN §4.2 note
("a cupcake stand" → "a pearl and shell stand") the next time the design doc is edited.

### P2-4 In landscape, the level hint and the "Level bonus" are drawn over the far path, right above Suki's head
`change2_phoneL_xfade_t3.6_hint.png` ("Follow the glowing cupcakes!" sits on the far path and the incoming log, a few px from Suki's
ears), `change0_phoneL_xfade_t0.35.png`
render.js:748 `y = topY + 110` and :515 `(…horizonY − 82) + 112`: in landscape both come to horizonY + 28–30, which is the
start of the path where new obstacles appear, for 2.6 s.
**Fix:** render.js:748 → `const y = this.portrait ? topY + 110 : topY + 38;` (the hint shows after the banner has faded, so it can take
the banner's place, above the horizon). Render.js:515 → landscape `y = this.horizonY - 82 - 24` (between the HUD row and the banner),
portrait unchanged.

### P2-5 With a custom Suki picture there is no magnet ring at all
`custom_phone_play_night_magnet.png`
render.js:415-423 returns before :424-432, so a child who uses a photo of themself never sees the magnet field (only the HUD pill).
**Fix:** move `const mg = w.magnet;` above the `hasCustom('hero')` branch, and inside that branch call
`if (mg) this.drawMagnetRing(g, p, u, mg, true);` before the feet, and `if (mg) this.drawMagnetRing(g, p, u, mg, false);` after the
`drawSpr('custom:hero' …)`.

## P3

1. **The magnet ring reads as 4–5 loose pink dots, and the warning blink is easy to miss** (`magnet_desk_z3_warn_sheet.png`,
   `hud_phone_z3.png`). render.js:445-451: add a thin elliptical stroke under the dots, and make the warning a size pulse as well as
   an alpha blink:
   `g.globalAlpha = 0.55 * blink; g.strokeStyle = '#ff7a95'; g.lineWidth = Math.max(1.5, 0.025 * u); g.beginPath(); g.ellipse(p.sx, cy, R, R * 0.42, 0, 0, Math.PI); g.stroke();`
   Use 14 dots of radius `0.03 * u`, and when `mg.warn` set `R *= 1 + 0.08 * Math.sin(this.time * 16)`.
2. **Colour-blind check** (`cvd_magnet_desk_z0_approach_near.png`, `cvd_tod1_p50_phone_staged.png`, `cvd_tod3_p50_desk_staged.png`):
   cupcakes, obstacles and the background stay apart under deuteranopia and protanopia because of shape and value. The **magnet
   turns into a dark olive horseshoe**, and only its bubble keeps it apart. Make the bubble rim bolder: in magnet.svg (or as a
   render overlay at :387) add `g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = Math.max(1.5, 0.05 * W); arc(p.sx, p.sy, W * 0.46)`,
   and add 2 white `sparkle` twinkles around it every 0.4 s. Coral vs sponge both turn olive, which is fine (both are "go around").
3. **The path-edge studs look like maroon blotches on the water** (`screen_phone_play_banner.png`, bottom corners up to about 35 px).
   render.js:269-272 draws them at x ±1.6 (outside the 1.55 path) in `pathEdge`, 0.11 u wide. Use `lx ±1.48`,
   `r = 0.05 * p.u`, `fillStyle = P.divider`, `globalAlpha = 0.7`: small pale shells on the sand edge, as in DESIGN §2.
4. **During the pull, 18 flyers stream across the open water to the HUD** (`juice_phone_pull_texts.png`). They look like cupcakes
   floating off the path. For pulled catches, push a flyer only for every third cupcake, or use `s = lerp(26, 18, e)` and a 0.4 s
   flight (render.js:497, :676).
5. **Stacked "+10"s in normal play** (`screen_desk_play_hints.png`): a quick row prints 3 copies at almost the same spot. Offset
   each new text by `+18 px · (count of small texts younger than 0.3 s)` in x.
6. **The chocolate cupcake (cake_2) is the darkest small thing on the sand.** At a distance it reads as a brown lump
   (`screen_phone_play_hints.png`). In tools/art-characters: lighten the frosting to `#94603c` and add a clear white highlight arc.
7. **Game over, portrait:** "Longest hop: 0.0 / s" breaks across the line (`screen_phone_over.png`). In ui.js:129 use `0.0&nbsp;s`
   (and `&nbsp;` after each "·").
8. **Settings, portrait:** the Volume "+" button sticks out about 12 px past the row's right edge (`screen_phone_settings.png`).
   This comes from the shared daily-mobile CSS: give `.set` `padding-right` 18 px, or the vol buttons `margin-right: 6px`.
9. **Title demo:** the menu covers Suki in every orientation (`screen_*_title*.png`). It is only a demo, but on the title screen you
   could lift the camera so that she swims under the menu, e.g. `footY += 0.1·VH` when `mode === 'title'`.
10. **Crossfade seam in portrait:** for about 0.5 s there is a 1-px lighter line at horizonY (`change0_phone_xfade_t0.35.png`),
    where the two far tiles and the floor plains blend at different alphas. This is cosmetic.
11. Not bugs (test artifacts): the "Picture saved" toast shows under the simulated Dynamic Island because Chromium returns 0 for
    `env(safe-area-inset-top)`, and real iOS will place it lower. The Full-screen row shows because headless Chromium has the
    Fullscreen API.

## Checked and OK
- Every screen (title with the bot demo, How to Play, Settings, Change Pictures, Pause, game over with a medal and stats) at all
  3 sizes: nothing is clipped and the HUD is inside the safe areas (notch side and home bar).
- Banners and popups never cover Suki (the banner sits at horizonY − 82 / ins.top + 150). The only overlaps are P1-1 and P2-4.
- Times of day (`tod*_play/staged`): cupcakes have halos and stay the brightest small things at dawn, noon and sunset, and glow at
  night. Obstacles read by shape. The caustic shimmer is subtle and pleasant (noon and sunset); the night trail is not too dark.
- Party arch far, mid, near and through, and the next-time badge on top: good at every size (`change*_arch_*.png`).
- Motion: swim cycle (snorkel stays on her left, arms alternate), floaty hop (apex 1.05 u, ≈ 0.8 s), bumps on coral, sponge, log and
  pufferfish (the bubble cloud and "Bwomp! / Thunk! / Boing!" stay clear of her head), pufferfish bounce with its floor shadow,
  happy pose (`motion_*.png`).
- Custom pictures set through the UI with `setFiles` (face PNG + landscape JPG): previews, gameplay at dawn, noon, sunset and night,
  and the jump all render (`custom_*`). The only problems are P2-2 (upside-down pulled faces) and P2-5 (no ring).
- Original look: Suki is a generic round panda with a pink mask and a yellow snorkel; there are no known characters or logos.
