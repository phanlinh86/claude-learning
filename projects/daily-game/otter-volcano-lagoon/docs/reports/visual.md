# Visual QA: Kiko's Volcano Lagoon (2026-12-02)

How it was checked: `node tests/visual/capture.js` (sections: screens, play, events, bursts, lineup, custom) and `node tests/visual/motion.js`. Both scripts were rewritten for this game; the old reef versions used the puffin, the seasons and the golden star. Everything is written to `tests/out/visual/`. Every image was opened and looked at.

Viewports:
- desk 1280×720
- iphoneL 844×390 (touch, DPR 3)
- iphoneP 390×844 (touch, DPR 3)
- ipad 1024×768 (touch, DPR 2)

Safe areas were simulated by padding `#safeProbe` (47/34 px in portrait, 47/21 px in landscape). See `safe_*`.

There were no console errors in any run.

**What already works:**
- All six screens (title, how to play, settings, change pictures, pause, game over) fit at every size. The panels never scroll or clip.
- The HUD and the dive button respect the simulated notch and the home bar.
- The crossfade between levels is smooth (`crossfade_*.png`).
- The four waters are clearly different.
- Kiko turns without going upside down (`motion_turn.png`).
- The dive reads as going under: she gets smaller, see-through and teal, and the parade passes over her (`motion_dive_under.png`, `burst_dive.png`).
- Custom hero, star and background all work. A custom star gets a coloured disc, so it stays readable even on a busy photo (`custom_play_*.png`).
- Nothing is scary. Old Puff smiles, and the ouch frame is cute.

---

## P1: must fix

### P1-1 Old Puff's colour smoke is never seen (it spawns above the top of the screen)
- **Screenshots:** `burst_smoke.png` (only the top of a ring shows at the canvas edge), `burst_color.png`, `level0_iphoneL.png` (a pink blob is cut off at the top edge).
- **What's wrong:** The capture logged `_volc = {x: 669.8, y: -1.07}`, so the crater is above the canvas. Two causes:
  - The volcano is drawn 105 px tall with its base at `ar.y0 - 2` (≈ 74). Its top (≈ −26) and its crater are therefore off-screen.
  - `smoke()` launches the puffs upward (`a = -π/2 ± 0.7`, `g: -12`), so they leave the screen at once.
- **Portrait phones:** there is no volcano (`W ≤ 700`), so the smoke comes from the HUD badge. It also goes upward and is drawn *under* the HUD plates. The main "Old Puff puffs a new colour" moment is invisible on every device.
- **Fix:**
  - `game/js/render.js:143`: `const S = sz * 1.25` → `const S = sz * 0.9`.
  - `game/js/render.js:237`: `S = s * 1.25` → `S = s * 0.9`. With this the volcano top is at ≈ 2 px and the crater at ≈ 20 px.
  - `game/js/render.js:298-300`: puff the smoke down and out over the lagoon. Seen from above, the "rising" is shown by the puffs growing.
    ```js
    for (let i = 0; i < 9; i++) {
      const a = Math.PI / 2 + (Math.random() - 0.5) * 1.8, sp = 30 + Math.random() * 60;
      this.fx.push({ k: 'smoke', color: col, x: src.x + (Math.random() - .5) * 12, y: src.y + 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0, drag: 1.6, life: -i * 0.04, max: 1.3 + Math.random() * 0.5, size: 22 + Math.random() * 14, rot: Math.random() * TAU, vr: (Math.random() - .5) * 1.2 });
    }
    ```
  - For portrait (badge source), also draw the smoke fx after `drawHud`. Alternatively, start it at `this._badgeAt.y + 40` so it lands on the water under the badge.

### P1-2 The parade is drawn on top of Kiko
- **Screenshots:** `burst_flower.png` frames 4–7, `burst_bonk.png` #4 and #8, `windy_full_desk.png` (bottom right), `motion_dive_under.png` #9, `play_sunny_iphoneP.png`.
- **What's wrong:** The y-sort key for Kiko is `y + 6`. When she swims up, or turns, the first parade stars (whose centres are inside her 64 px sprite) sort after her and cover her body and face. The hero gets lost in her own parade, which is the one thing a 3–5-year-old tracks.
- **Fix:** `game/js/render.js:621`. When Kiko is on the surface she is always drawn above the parade; when she dives she is drawn below it (as now).
  ```js
  const sy = (s.z || 0) > 3 ? -1e4 : 1e9;
  ```

### P1-3 A wrong-colour star does not "skid away": Kiko pushes it along, then swims over it and boops it again
- **Screenshot:** `burst_boop.png`, where the pink star stays glued to her nose for 0.6 s and ends up under her.
- **What was measured** (star x − Kiko x, every 60 ms, head-on):

  | Time | Gap (px) |
  |---|---|
  | start | 31 |
  | 0.18 s | 29 |
  | 0.66 s | 5 |
  | 0.72 s | −2 |
  | after that | −12 → −96 |

  After 0.72 s the star is overtaken, and `wrongs` goes 1 → 2.
- **Why:** the impulse is along Kiko's own heading, and her speed (150 px/s after the 0.8 dip) beats the skid (150 + hv, drag 4.5 1/s).
- **Fix:** mechanics, `game/js/world.js:963-966`. Push the star sideways, out of her path.
  ```js
  var hx = Math.cos(s.heading), hy = Math.sin(s.heading);
  var sd = (hx * uy - hy * ux) >= 0 ? 1 : -1;             // the side of her path the star is on
  ux = ux * 0.45 + (-hy * sd) * 0.89; uy = uy * 0.45 + (hx * sd) * 0.89;
  var hv = Math.max(0, (hx * ux + hy * uy) * s.speed);
  var sp = c.boopSpeed + 60 + hv;
  ```
  Also skip the boop test while `n.state === 'boop'` or within 0.3 s after it settles (`n.cool`), so the same star can't boop twice in a row.

### P1-4 iPhone portrait: the score runs under the pause button
- **Screenshots:** `hud_level0_iphoneP.png`, `hud_level3_iphoneP.png` ("14820" sits under ⏸), `safe_play_iphoneP.png`, `level0_iphoneP.png`. Even 3 digits ("252") already touch the button.
- **Fix:** `game/js/render.js:805-808`. Fit the text into the gap.
  ```js
  const right = this._hudBtn ? this._hudBtn.l : this.VW - 120, leftEdge = bxx + (w.color != null ? bs : 0) + 6;
  const avail = Math.max(40, right - leftEdge - 10);
  let ss = Math.round(Math.min(36, 26 * K * 1.15));
  g.font = '900 ' + ss + 'px ' + FONT; const tw = g.measureText(String(w.score)).width;
  if (tw > avail) ss = Math.max(14, Math.floor(ss * avail / tw));
  const cx = (right - leftEdge) > 260 ? clamp(this.VW / 2, leftEdge + 70, right - 70) : (leftEdge + right) / 2;
  this.text(g, String(w.score), cx, y0 + ss * 0.55, ss, '#ffffff');
  ```

---

## P2: should fix

### P2-1 Windsock barely shows the wind, and the left one is half off-screen
- **Screenshots:** `burst_windsock.png`, `windy_full_desk.png`.
- **What's wrong:**
  - The wind went from (−4, −19) to (−19, −9), but the sock rotation is clamped to ±0.2 rad × 0.25, so it never visibly changes.
  - It only flips left/right. Upward gusts are not shown at all.
  - The left-shore sock sits at x = 24 and points left into the screen edge whenever the wind blows left, so it is clipped.
  - The bottom sock's pole base is at y = 566 > VH 540, so it is off-screen too.
- **Fix:**
  - `game/js/render.js:709`: `g.rotate(clamp(Math.atan2(wd.y, Math.abs(wd.x) + 1), -0.9, 0.9) * dir + flap);`
  - `game/js/render.js:710`: `g.scale(dir * (0.55 + 0.45 * st), 1);`
  - `game/js/render.js:144`: only keep socks with room to swing, `else if (k === 0 && x > sz && x < this.VW - sz && y < this.VH - 20) this._socks.push(...)`.
  - `game/js/render.js:241`: draw the static decor for the dropped ones, `if (b === 2 && k === 0 && x > s && x < this.VW - s && y < this.VH - 20) continue;`
  - Better still, add one sock on the top shore at `ar.x0 + W * 0.3` (left of Old Puff), where it always has room.

### P2-2 Rain is not visible, only the ripple rings
- **Screenshots:** `motion_particles_1.png`, `motion_particles_zoom_1.png`.
- **What's wrong:** The drops are 4.5–8.5 px wide at alpha 0.35–0.65, pale blue on blue-grey water. They are invisible at 1× and on phones.
- **Fix:** `game/js/weather.js:71-72`
  - back layer: `size: [7, 9], alpha: [0.6, 0.8]`
  - front layer: `size: [10, 13], alpha: [0.75, 0.95]`
  - optionally `count: 36 / 12`

### P2-3 Colour-blind: yellow and lime look the same, and only tiny patterns tell them apart
- **Screenshots:** `lineup_colorblind.png`, `stars_colorblind_zoom.png`, `colorblind_full.png`.
- **What's wrong:**
  - Under deuteranopia and protanopia, yellow (#ffd23f) and lime (#8fe05a) both become mustard yellow, and pink becomes grey.
  - Under greyscale, pink, yellow and lime are all light grey; purple is darker.
  - The patterns (dots / stripes / ring / tip caps) are there and readable at 80 px. At the in-game 34 logical px they are 24 CSS px on iPhone portrait, where stripes and tip caps blur together.
- **Fix:**
  - `game/assets/default/star_3.svg`: make the white tip caps cover the outer ~40 % of each arm, with a thick dark-green cap edge.
  - `game/assets/default/star_1.svg`: use 2 wide stripes per arm instead of thin ones.
  - `game/js/render.js:26`: draw stars bigger on phones, `STAR = 34` → use `const st = this.layout && this.layout.s < 0.75 ? 40 : 34` in `drawStar` (`d = st * scale`).
  - Keep the badge, which is readable in every filter (`badge_colorblind.png`).

### P2-4 HUD colour badge: the progress dots can't be seen, and shore pebbles show through
- **Screenshots:** `badge_colorblind.png` (empty dots ≈ invisible on sand; a black lava pebble sits on the badge star for pink/yellow), `hud_phones_montage.png`.
- **Fix:**
  - `game/js/render.js:773` and `:793`: plate fill `'rgba(10,30,55,.34)'` → `'rgba(10,30,55,.62)'`.
  - `game/js/render.js:797`: `const dr = Math.max(3.5, 4.2 * K)`.
  - `game/js/render.js:800-801`: give empty dots `'rgba(255,255,255,.5)'` plus a stroke on every dot:
    ```js
    g.fill(); g.lineWidth = 1.2; g.strokeStyle = i < got ? 'rgba(255,255,255,.9)' : 'rgba(10,30,55,.7)'; g.stroke();
    ```
  - The song-bar track (`:783`, `rgba(15,30,55,.5)`) is also invisible on the snow and rain rocks (`hud_level3_ipad.png`). Use `.7`.

### P2-5 The "New colour" pill and the level banner cover stars for 1.8 s
- **Screenshots:** `level3_ipad.png` (a matching yellow star under "New colour: yellow!"), `crossfade_desk.png` (2→3: a star under the Snowy Hot Spring banner).
- **Fix:**
  - `game/js/render.js:350`: put the pill in the HUD band, `y: Math.max(this.ins.top + 22, ar.y0 - 34)`, beside the badge.
  - `game/js/render.js:761`: draw the pill plate at `.45` and the whole call-out at `globalAlpha *= 0.85`.
  - Banner, `render.js:823`: `cy = this.VH * 0.3` → `this.layout.arena.y0 + 70`, so it covers less of the water. It stays clear of Kiko, who starts in the centre.

---

## P3: polish

1. **Kiko's flower is tiny.** It is about 14 logical px, ≈ 10 CSS px on iPhone portrait, and the colour cue is easy to miss (`motion_turn.png`, `burst_flower.png`). Fix: `render.js:28`, `s: 22 / 100 * HERO` → `28 / 100 * HERO`.
2. **Snowflakes read as dust** (`motion_particles_3.png`). Fix, `weather.js:84-86`:
   - sizes `[6,8]`, `[10,14]`, `[16,22]`
   - steam alpha `[0.4, 0.6]`
3. **Shore decor is cut in half at the screen edge** (crab, umbrella, palms, windsock pole in `play_sunny_desk.png` and `level*_ipad.png`). Fix, `render.js:263-264`:
   - `Math.max(ar.x0 - 30, s * 0.5 + 2)`
   - `Math.min(ar.x1 + 30, this.VW - s * 0.45 - 2)`
4. **The title screen shows demo "+10 / +14" pop-ups next to the menu buttons** (`screen_title_iphoneP.png`, `screen_title_desk.png`). Fix, `render.js:485`: `if (mode !== 'title') this.drawTexts(g);`
5. **Change Pictures: the "Picture saved" toast covers the panel title** (`custom_screen_desk.png`). Fix: in `css/style.css:274`, use `top: calc(env(safe-area-inset-top,0px) + 4px)` and give the panel `margin-top: 44px` while the toast shows. Or show the toast at the bottom (the Done row has room).
6. **The banner subtitle is ≈ 11 CSS px on iPhone portrait** (`banner0_iphoneP.png`). Fix, `render.js:828`: `this.VW < 700 ? 19 : 19` and the title `this.VW < 700 ? 32 : 36`. Also widen the plate to `Math.min(this.VW - 24, 520)` (`:823`).
7. **The ground tile has a visible polygon "cracked tile" network** (`level2_desk.png`, `level3_desk.png`, from caustics + tile lines). It is not wrong, but the water reads like tiles in the wind and snow levels. Lower `caus` in `BIOME_INFO` for these: wind 0.05 → 0.03 and snow 0.04 → 0.025 (`render.js:14-15`).
8. **Loose stars after a bonk look the same as normal idle stars** until their last 1.2 s, when they blink (`burst_bonk.png`, `loose_late_desk.png`). Add a white dashed "grab me" ring at `render.js:580`:
   ```js
   g.setLineDash([4, 4]); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y - 2, 20, 0, TAU); g.stroke(); g.setLineDash([]);
   ```

## Files
- Capture scripts: `tests/visual/capture.js` and `tests/visual/motion.js`, rewritten for VL.
- Output: `tests/out/visual/` (≈130 PNGs).
- Key sheets:
  - `burst_*.png`
  - `crossfade_*.png`
  - `lineup_colorblind.png`, `badge_colorblind.png`, `stars_colorblind_zoom.png`
  - `hud_*.png`
  - `safe_*.png`
  - `motion_*.png`
