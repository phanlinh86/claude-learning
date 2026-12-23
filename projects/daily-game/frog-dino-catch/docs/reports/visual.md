# Visual QA — Pebble's Dino Catch (2026-12-23)

Art-director pass on `game/` at commit `fd86b072`. Report only: nothing in `game/` was changed.

**How it was captured**
- Script: `tests/visual/capture.js`. It was rewritten for this game; the old version still had the pirate-game helpers and texts. It has these parts: `screens levels trans bursts sprout marks lineups custom`.
- Output goes to `tests/out/visual/` (gitignored).
- Viewports: 1280×720, iPhone landscape 844×390 (DPR 3, touch), iPhone portrait 390×844 (DPR 3, touch) and iPad 1024×768 (DPR 2, touch). Set `VIS_PRO=1` to add iPad Pro 1366×1024.
- Extra close-ups, made with one-off scripts:
  - `close_mama_hup_kinds.png`: Mama's crouch frame for blue, coral, gold and pinecone, each next to its launch frame.
  - `burst_sprout_catch_close.png` and `close_sprout_caught.png`: a real Sprout catch at 2–4× DPR.
  - `screen_scorecard_tap_844.png`.
- No console errors in any run.

**What is fine (no action)**
- Screens: title, How to Play, settings, Change Pictures, pause, pause → settings, game over and the Score Card all fit at the 4 sizes. How to Play scrolls with a sticky OK button on 844×390.
- No pirate-game visuals or on-screen texts are left. Grep of `index.html`, CSS and the UI/render strings is clean (internal ids only). Icons are new (frog + basket + golden egg).
- Readability:
  - Pebble, the 3 eggs, the golden egg and the pinecone read on all 4 seasons, including in greyscale and deuteranopia/protanopia.
  - Eggs differ by pattern (spots / zig-zag / stripes) and gold by size + halo + star, so colour-blind players are safe. See `lineup_zone*_{normal,grey,deut,prot}_*.png`.
  - The pinecone's dashed ring is clearly different from the footprint.
- Popups never cover Pebble. "+N" shows above the basket, "Bonk!" 70 px above the rim and "Streak lost" off to the side (`texts_zone*_*.png`, `burst_bonk.png`).
- Motion:
  - Egg tumble, golden sparkle trail, catch sink into Pebble's basket (behind `basket_front`), soft miss bounce/roll/fade with no crack, and pinecone roll all look right.
  - Bonk shows the dizzy frame + stars and blinks.
  - Frog Hop has a take-off stretch, a shrinking shadow and a landing squash.
  - The crouch → hup → launch is continuous, with no snap (`burst_launch.png`).
- Sprout's leaf rim lines up with the egg she catches. Measured: egg x − rim x ≤ 1 px at the moment of the catch (log in `sprout.js` run, `burst_sprout_catch_close.png`).
- Z-order matches DESIGN §2: Mama behind the reeds, falling eggs behind Sprout's leaf, Sprout behind Pebble.
- Season crossfades are clean on all 4 sizes (`trans_*`).
- Custom pictures (PNG hero / egg / pinecone, PNG + JPEG backgrounds via `setInputFiles`) all load. A custom egg becomes a white disc with a coloured ring; a custom pinecone becomes a brown dashed disc (`custom_*`).

---

## P1 — fix before release

### P1-1. iPad 4:3: the season banner covers the HUD (streak pill and season name)
- **Shots:** `trans_0to1_700ms_ipad.png`, `trans_3to0_700ms_ipad.png`, `play_banner_ipad.png`.
- **What happens:** with `SY = 180` (iPad landscape), the banner is moved up to `y = −SY·0.5 − 140 = −230`. Its band (scene y 104…214) then lands at screen y 54…164. That is on top of the streak pill (screen y 61–85) and the season label.
- **Where:** `game/js/render.js:839`.
- **Fix:** never let it go above the HUD (HUD band 0…96 + 8 px):
  ```js
  g.save(); g.translate(x, this.SY >= 150 ? Math.max(-Math.round(this.SY * 0.5) - 140, -this.SY - 4) : 40);
  ```
  - iPad: banner at screen y 100…210, under the HUD and over the sky.
  - Portrait (`SY` 672): unchanged (−476).

### P1-2. Mama's crouch always shows a coral egg, even when a blue egg, a golden egg or a pinecone is coming
- **Shot:** `close_mama_hup_kinds.png`. Pairs: crouch then launch, for blue, coral, gold and pinecone.
- **Why it matters:** the telegraph says "egg" when a pinecone is coming, which teaches the wrong cue to a 4–6-year-old.
- **Where:**
  - `tools/art-characters/gen.js:379`: `midEgg = hup ? eggTop('coral', 105, 13, …, -14)`.
  - Also the wobble lines at `gen.js:380`.
  - `game/js/render.js:395-417` (`drawShip`).
- **Fix:**
  1. In `gen.js:379`, use the rest egg for both frames: `const midEgg = eggTop('coral', 104, 22, 8.6, 11, 4);`. Keep the wobble lines. Regenerate `mama_hup.svg`.
  2. In `drawShip()`, after the glow block (line 416), draw the real peeking item:
     ```js
     for (const it of w.items) if (it.state === 'peek' && (sh.crouch || 0) > 0.3) {
       const d = this.itemSprite(it); if (!d.spr) continue;
       const k = 0.8, wob = Math.sin(this.time * 22 + it.id) * 0.25 * sh.crouch;
       g.save(); g.translate(sh.muzzleX, sh.muzzleY + dy - 10 * sh.crouch); g.rotate(wob); g.scale(k, k);
       g.drawImage(d.spr, -d.w / 2, -d.h / 2, d.w, d.h); g.restore();
     }
     ```
     The pinecone then visibly peeks out of the nest, and so does the golden egg.

---

## P2 — should fix

### P2-1. Mama's walk: the feet slide (2 frames, each held for 35 px ≈ 1.3 s)
- **Shots:** `burst_mama_walk.png` (camera follows her), `burst_mama_walk_fixed.png` (fixed camera).
- **What happens:** the planted feet travel 35 px over the grass while the pose is frozen, then snap to the other pose. The bob and sway help, but the slide is obvious next to the reeds.
- **Where:** `game/js/world.js:84` (`strideLen: 70`), `game/js/render.js:399` (frame pick), `tools/art-characters/gen.js:402-441` (`mama('a'|'b')`).
- **Fix:**
  1. Generate 2 more pass frames: `mama_pass.svg` with legs together, near leg vertical. Use `mama('p')` with all 4 feet x at body ±8 px.
  2. Cycle 4 frames: `['mama','mama_pass','mama_step','mama_pass'][Math.floor(stride*4)%4]`.
  3. Set `strideLen: 44`. Each pose is then held for 11 px ≈ 0.4 s at 26 px/s.
- **Cheaper fallback:** keep 2 frames but set `strideLen: 28` (14 px per pose ≈ 0.55 s), and lower `shipBob` to 1.8 so the faster bob doesn't look hurried.

### P2-2. The caught egg sits on top of Sprout's leaf and face, then pops out (no "in the basket" look)
- **Shots:** `close_sprout_caught.png`, `burst_sprout_catch_close.png` (frames #12–13).
- **What happens:** the 32 px egg is drawn after the Sprout sprite, so it fully covers the 26 px leaf and touches her eye. After 0.25 s it disappears at full alpha.
- **Where:** `game/js/render.js:429-430` (`drawSprout`).
- **Fix:**
  - Draw her caught items **before** the sprite, so the leaf lip in her mouth covers the lower half of the egg:
    ```js
    for (const it of w.items) if (it.state === 'caught' && it.claim === 'helper') this.drawItem(it, true);   // move above line 429
    if (spr) { … drawImage … }
    ```
  - In `drawItem` (render.js:609), for helper catches also fade: `if (inBasket && it.claim === 'helper') g.globalAlpha *= 1 - clamp(((it.t||0) - 0.12) / 0.13, 0, 1);`
  - Optional: `caughtDrop` 12 → 8 for helper catches only (`world.js:901`: `c.caughtDrop * (it._byHelper ? 0.66 : 1)`).

### P2-3. Wide phones: the far-hills layer has hard vertical edges at scene x 0 and 960
- **Shot:** `zone0_play_iphoneL.png`. The green mound ends at screen x ≈ 75 CSS px and ≈ 770 CSS px.
- **Also visible in:** summer, autumn and winter `zone*_play_iphoneL.png`. Crop y 500–950 of those PNGs to see the edge up close.
- **Where:** `game/js/render.js:376` (`this.layer(n + '_hills', …)`). The sky and ground are extended; the hills are not.
- **Fix:** mirror the hills to the sides the same way `ground()` does (render.js:439-442). After line 376:
  ```js
  if (this.SX > 0) { const hs = PD.Assets.sprite(n + '_hills', W, H); if (hs) { const g = this.ctx;
    if (alpha < 1) g.globalAlpha = alpha;
    g.setTransform(-1, 0, 0, 1, this._ox, this._oy); g.drawImage(hs, 0, 0);
    g.setTransform(-1, 0, 0, 1, this._ox + 2 * hs.width, this._oy); g.drawImage(hs, 0, 0);
    g.globalAlpha = 1; g.setTransform(this.px, 0, 0, this.px, this._ox, this._oy); } }
  ```

### P2-4. Portrait 390 px: the season name is clipped at the right edge ("Summer Shower|s")
- **Shot:** `zone1_play_iphoneP.png`, top right. "Autumn Breeze" and "Spring Blossom" only just fit.
- **Where:** `game/js/render.js:795`. The label is centred at `jx + 60` with 19 px text.
- **Fix:** clamp the centre into the safe area.
  ```js
  const lbl = zi.name + (w.lap > 0 ? ' · Lap ' + (w.lap + 1) : ''), ls = this.cssScale < 0.8 ? 19 : 16;
  g.font = `900 ${ls}px ${FONT}`; const lw = g.measureText(lbl).width;
  const lx = Math.min(jx + 60, VW - I.right - 6 - lw / 2);
  this.text(lbl, lx, jy + 62, ls, '#ffffff', '#3a2550', 'center', 4);
  ```

### P2-5. The footprint marker is too faint on the green and khaki meadow
- **Shots:** `marks_zone0.png`, `marks_zone1.png`, `marks_zone2.png`, `play_zone0_d1280.png`.
- **What happens:** the olive print at 50 % opacity is close to the grass (ΔL ≈ 12). A 3–5-year-old will miss it, and it is *the* core cue. Winter is fine.
- **Where:** `tools/art-characters/gen.js:579` (`<g fill="#4f5a26" opacity=".5">`) → `footprint.svg:4`.
- **Fix:**
  - Change the fill to `#3b2f1a` at opacity `.8`. Change the inner group (gen.js:585, `#3a3f18` `.32`) to `#2a2012` at `.45`.
  - Add a soft light rim under it in `drawMarks()` (render.js:581, before `drawImage`):
    ```js
    g.fillStyle = 'rgba(255,250,225,0.35)'; g.beginPath(); g.ellipse(0, 1, 30 * k, 13 * k, 0, 0, TAU); g.fill();
    ```

### P2-6. "Sprout is here to help!" and "×N STREAK!" use the same spot (480, 150) and can fire on the same catch
- **When:** at combo 20 the multiplier goes to ×3, and Sprout re-enters on a multiple of 5 after her cooldown.
- **Shot:** `texts_zone0_d1280.png`. The texts are stacked on purpose here to show the collision.
- **Where:** `game/js/render.js:175` (y 150) and `render.js:160` (y 150).
- **Fix:** move the Sprout text to `y: 112, size: 28`. It sits under the HUD (bottom 96) and above the streak text.

### P2-7. Portrait: the big centre texts cover Mama and the nest launch point, with 670 px of empty sky above
- **Shot:** `texts_zone*_iphoneP.png`.
- **Where:** `game/js/render.js:721-731` (`drawTexts`).
- **Fix:** move big texts up into the extended sky on tall screens. In the loop:
  ```js
  const ty = t.big && this.SY > 150 ? t.y - Math.min(this.SY * 0.45, 300) : t.y;
  g.translate(t.x, ty);
  ```
  At 390×844 the text moves ≈ 300 px up, to the middle of the sky. The banner uses the same idea already.

---

## P3 — polish

1. **Grass bits are still beach-sand coloured.** The hop take-off, landing and pinecone landing puffs are beige `#e8d3a2` / `#efdcae` on green grass (`burst_hop.png`).
   - Where: `game/js/weather.js:443`; `game/js/render.js:173`, `:189`, `:190`, `:191`.
   - Fix: use `#b7c98f` (light grass) for spring/summer/autumn and `#e9ecf6` in winter. For example, pick by `this.vis.cur === 3 ? '#e9ecf6' : '#b7c98f'`.
2. **Mama's turn-around flattens to 35 % width**, a paper-thin "card" for ~0.3 s (`burst_turn.png` #8).
   - Where: `game/js/render.js:402`.
   - Fix: change the min from `0.35` to `0.55`, and add `g.scale(fx, 1 + 0.04 * (1 - Math.abs(turn)))` for a small squash.
3. **A custom hero shows no dizzy stars** on a bonk (`custom_dizzy_d1280.png`).
   - Where: `game/js/render.js:662-667`.
   - Fix: when `s.frame === 'zap'`, draw 3 `p_dizzy` sprites (size 16) circling at `(0, −fh/2 − 6)`, radius 18, angle `this.time * 6 + i * 2.09`.
4. **The Score Card leaves the Game Over panel peeking out** at both sides (`screen_scorecard_d1280.png`, `screen_scorecard_tap_844.png`). This is shared `extras.js`.
   - Fix: hide `#scrOver .panel` while `#scScreen` is open (`visibility:hidden`). Or give `.sc-screen` an opaque backdrop: `background: rgba(30,24,48,0.72)`.
5. **The "Picture saved on this device!" toast covers the Reset all / Done buttons** on the Change Pictures screen at 1280 and 844×390 (`custom_screen_filled_d1280.png`, `custom_screen_filled_iphoneL.png`).
   - Where: `game/css/style.css:145`.
   - Fix: `.toast{bottom:auto; top:calc(env(safe-area-inset-top) + var(--u)*3)}` while `#scrCustom` is open. Or put the toast on top for all screens.
6. **The season banner covers Mama and the nest on 16:9 and 19.5:9** for ~1.2 s (`trans_*_d1280.png`, `trans_*_iphoneL.png`). Harmless if no egg launches during the banner.
   - Fix: on landscape (`SY < 150`), use translate y `−4` instead of `40`. The band (y 100–210) then sits over the sky, above the nest top (y ≈ 196).
7. **Pause / Game Over panels cut Pebble in half at the right edge** on 1280 and 844 (`screen_pause_d1280.png`, `screen_over_iphoneL.png`). The dim layer already shows the game is paused.
   - Fix: none needed, or move Pebble to x 480 on `gameOver()`.
8. **Portrait shows about 60 % repeated sky with nothing in it** (`play_zone0_iphoneP.png`). Known from the scaffold. P2-7 and P1-1 use that space for texts.
   - Optional: an extra far cloud row or a soft distant flock, alpha 0.4.
9. **Maskable icon:** Pebble's face touches the right edge of `icon-512.png`, so Android or a PWA mask will crop his eye.
   - Fix: add a variant with the art scaled to 80 % (safe zone) for the `"purpose": "maskable"` entry in `manifest.webmanifest:14`.
10. **Old test scripts still use pirate names:**
    - `tests/visual/closeups.js` ("Rivet", "coin", "ship aim") and README line 34.
    - They are not on-screen, but update the names when that script is next touched. `capture.js` is updated.

---

## Re-run
```
node tests/visual/capture.js                 # all parts (~8 min)
node tests/visual/capture.js screens sprout  # just some parts
python3 -I tests/visual/montage.py out.png 1800 3 tests/out/visual/zone*_play_iphoneL.png   # contact sheet
```
The `capture.js` Score Card step now waits for `#scScreen` to open. The old 1.5 s sleep sometimes captured the Game Over screen on phones.
