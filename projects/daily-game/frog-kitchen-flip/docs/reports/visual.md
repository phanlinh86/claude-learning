# Visual QA / art direction: Mochi's Snowy Kitchen (2026-12-20)

**Scope:** every screen at 1280×720, 844×390 @3x and 390×844 @3x; all four levels in play (light, greyscale, and the dark Sunset/Night with lights on); the recipe-card page turn through a real pantry door; motion sheets (flip arc, bumps, sink fall + Puffy rescue, catch burst, jar tier-up, melt); the snow jar HUD at ×1…×6, timer low / < 2 s / paused in a rescue; custom pictures uploaded through the Change Pictures file chooser; deuteranopia, protanopia and greyscale; callouts near Mochi on both surfaces.

**Script:** `tests/visual/kitchen_qa.js`. Run it with `node tests/visual/kitchen_qa.js [only=screens,levels,turn,motion,jar,custom,cvd,overlay]`. Add `BASE=http://localhost:8765/` (start `python3 -m http.server 8765` in `game/` first) so the score card works, and `RAW=1` to also save each frame to `tests/out/vq/`.
**Sheets:** `docs/reports/vq_*.jpg` (18 compact JPGs). No console errors in any run.

**Overall:** the re-theme is mostly convincing. Mochi, the snowflakes, the four kitchens, Puffy, the jar, the pantry door and the score card all read as "snowy kitchen". Mochi stays distinct from hazards and snowflakes in every colour mode. The remaining castle leftovers are **effects and strings** in `render.js`, not the SVG art. The worst is the white sparkly hazard beacon in the dark levels.

---

## P1: must fix

### P1-1 Hazard beacons look exactly like snowflakes (dark levels)
- **What's wrong:** from Sunset on (`lampsOn`), every bowl stack, teapot, pot rack, teacup and span end gets a **white, glowing, 4-point star**. It has white cross rays, a white/ice core and an icy-white additive halo. It is the same size and brightness as a snowflake and sits right next to the hazard. A 4-year-old will flip *into* the teapot to "catch the sparkle". This breaks §3: obstacles are "never white … never glowing", and the collectible is the white glowing thing.
- **Where:** `vq_motion_dark.jpg` (all frames), `vq_cvd.jpg` rows L2/L3 (in greyscale the beacon and the snowflakes are identical), `vq_levels_desk.jpg` L3, `vq_levels_phoneL.jpg` L2/L3. Code: `game/js/render.js:640-651` (`_beaconSpr`) and `render.js:301` (`beaconW` halo `'236,244,255'`).
- **Fix:** make it a warm amber **"!" warning dot**: no rays, no white, a different shape from every snowflake.
```js
// render.js:640 _beaconSpr
_beaconSpr(u) {
  const s = 0.30 * u;
  return this._stamp('beacon3|' + Math.round(s), s, s, (g, w) => {
    const c = w / 2;
    g.fillStyle = '#5a2a12'; g.beginPath(); g.arc(c, c, c * 0.62, 0, TAU); g.fill();          // dark ring
    const gr = g.createRadialGradient(c * 0.85, c * 0.8, 0, c, c, c * 0.5);
    gr.addColorStop(0, '#ffe0a0'); gr.addColorStop(0.6, '#ff9a2e'); gr.addColorStop(1, '#e0561c');
    g.fillStyle = gr; g.beginPath(); g.arc(c, c, c * 0.48, 0, TAU); g.fill();
    g.fillStyle = '#5a2a12';                                                                   // "!" mark
    g.fillRect(c - w * 0.04, c - w * 0.26, w * 0.08, w * 0.30);
    g.beginPath(); g.arc(c, c + w * 0.17, w * 0.045, 0, TAU); g.fill();
  });
}
// render.js:301
const warm = this._radial('warm', '255,150,70', 0.3), amber = this._radial('beaconW', '255,160,60', 0.3);
```
  Also cut the halo to `0.24 * u` at alpha `0.45` (`render.js:312`), so it reads as a small signal lamp, not a glow.

### P1-2 The tier-up callout still says "Lantern glow!" (castle string)
- **What's wrong:** every jar tier-up shows **"×2 Lantern glow!"**, the core twist named after the old castle game. The ring around Mochi is fire-orange `#ffb43a`, which does not match the icy theme.
- **Where:** `vq_motion_catch.jpg`, `vq_overlay.jpg` (all rows). Code: `game/js/render.js:381-382`.
- **Fix:**
```js
this.say('×' + e.mult + (e.mult >= 6 ? ' Jar full of snow!' : ' Scoop of snow!'), null, null, '#dff6ff', 24, 'combo');
if (h) this.ring(L.heroX, h.y, '#8fe0ff', 0.55, 70 * u, 5);
```
  While you are there, rename the other leftovers the player never sees but the next fork will copy. The comments at `render.js:4-5`, `:1082-1084` and `:1106` say firefly / lantern / Boo / nose flame. The `audio.js:2-7` header says "dragon rawr-hiccup", "Boo", "candles", "Courtyard/Gallery/Library/Tower". Check that the tier-up SFX really is the frog "ribbit" from §8.

---

## P2: should fix

### P2-1 Callouts collide with each other ("Boing!" over "×2 …glow!" over "+20")
- **What's wrong:** a bump soon after a tier-up stacks "Boing!" half on top of the combo callout. The "+20" popups land on the callout text, so the result is unreadable on all three viewports. It is worst at 390×844, where the text is 2× bigger. The callouts never cover Mochi (good).
- **Where:** `vq_overlay.jpg`: desk/phoneL/phone "floor bump" and "ceil bump". Code: `render.js:440-447` (`say`).
- **Fix:** a bump replaces the combo line instead of stacking on it, and the spacing uses the larger font:
```js
if (key) this.texts = this.texts.filter(t => t.key !== key);
if (key === 'ouch') this.texts = this.texts.filter(t => t.key !== 'combo' && t.key !== 'lamps');
const dir = this.world.hero.grav < 0 ? 1 : -1;
for (const t of this.texts) if (t.big && t.t < 1.0 && Math.abs(t.y - y) < Math.max(size, t.size) * 1.5) t.y += dir * Math.max(size, t.size) * 1.6;
```
  In `_popNear` (`render.js:~430`), keep "+N" at least `1.4 × callout size` away from any live `big` text. The P2-6 rule from the castle game only checks some cases.

### P2-2 The sink reads as a black pit, not a sink
- **What's wrong:** the floor gap is a flat near-black box with two grey rims. The tap from §4.2 is missing, and the 0.06-unit water line is invisible. On a kitchen counter it reads as "hole into darkness", which is not cosy. The rescue itself (Puffy + ribbon + "Whee-e-e!") is lovely.
- **Where:** `vq_motion_sink.jpg`, `vq_levels_phoneL.jpg` L0, `tests/out/t_desk_gaps.png`. Code: `render.js:563-571`.
- **Fix:** lighten the basin, add a water surface and a tap on the left rim:
```js
g.fillStyle = shade(P.sink, -0.1); g.fillRect(g0, L.floorY, g1 - g0, VH - L.floorY + 2);          // was shade(P.bottom,-0.4)
// ... keep the steel sides ...
g.fillStyle = 'rgba(120,180,215,.55)'; g.fillRect(g0 + sw, L.floorY + 0.55 * u, g1 - g0 - 2 * sw, 0.55 * u);   // soapy water
g.fillStyle = 'rgba(255,255,255,.7)'; for (let bx = g0 + 0.3 * u; bx < g1 - 0.2 * u; bx += 0.45 * u) { g.beginPath(); g.arc(bx, L.floorY + 0.56 * u, 0.06 * u, 0, TAU); g.fill(); }  // bubbles
// tap: an arched steel spout on the left rim
g.strokeStyle = '#c9d3da'; g.lineWidth = 0.08 * u; g.lineCap = 'round';
g.beginPath(); g.moveTo(g0 + 0.05 * u, L.floorY); g.lineTo(g0 + 0.05 * u, L.floorY - 0.35 * u); g.quadraticCurveTo(g0 + 0.05 * u, L.floorY - 0.5 * u, g0 + 0.3 * u, L.floorY - 0.45 * u); g.stroke();
```
  The tap is tiny and grey, so it does not compete with the hazards.

### P2-3 Back-wall decor looks like a hazard
- **What's wrong:** the mid wall (parallax 0.6) puts dark, saturated silhouettes inside the corridor band, right under the shelf where the real under-shelf hazards hang. At Noon: hanging spoons / whisk / ladle on a rail. At Dawn: a rail of three mugs. The real hazard `sign_0` is a pot rack with copper pots and a ladle, so the decor is almost the same picture. They also scroll at a different speed, which makes "is that solid?" harder for a kid.
- **Where:** `vq_levels_desk.jpg` L1, `vq_levels_phoneL.jpg` L1, `vq_motion_bump.jpg` line-up (the mug rail sits right next to the real pot rack). Art: `game/assets/default/levels/noon/mid.svg`, `dawn/mid.svg` (generated by `tools/art-*`).
- **Fix (in the art tool):** draw the utensil rail and the mug rail with `opacity="0.4"` in a fill that is the wall colour darkened 15 % (`#51607a` on noon `#5f7088`, `#866c73` on dawn `#9c7f86`) and no outline. Or move them below `y = 330` (the lower wall, under the windows, away from the shelf). The rule for §3: no hanging objects in mid.svg between y 140 and 230.

### P2-4 Portrait: the window becomes a giant white snowfield behind the play band
- **What's wrong:** in portrait the background tiles scale by `VH/540` (≈ 2.25× at 390×844). The two windows grow to fill most of the corridor. At Noon (and partly Dawn) the play band becomes a big pale white/blue area, which is exactly what §3 forbids, and the white snowflakes lose contrast there.
- **Where:** `vq_levels_phone.jpg` L1 (Noon) and L0. Code: `render.js:189-197` (`drawWall`), `render.js:154` (`k = VH / 540`).
- **Fix:** tint the outside where it shows through the windows inside the corridor (cheap, any orientation). In `drawWall`, before `_blitTile(g, bg.mid, …)`:
```js
if (this.world) { const L = this.world.layout, px = this.px;
  g.globalAlpha = alpha * (L.portrait ? 0.32 : 0.16); g.fillStyle = '#1c2440';
  g.fillRect(0, L.ceilY * px, this.canvas.width, L.corridorH * px); g.globalAlpha = 1; }
```
  This draws under the opaque wall, so it only shows through the window holes. Better long term: in portrait, scale `mid` by `min(VH/540, 1.4)` and anchor it so the windows centre on `midY`.

### P2-5 Portrait: about 45 % of the phone screen is flat filler
- **What's wrong:** at 390×844 the corridor is about 20 % of the height. Above the upper cabinets there is a flat grey-green block behind the HUD. Below the cupboards there is a flat dark-brown band (`PAL.bottom`) about 30 % of the screen tall. It looks unfinished on the device most kids will hold. This is the castle game's open P3-3; the kitchen makes it more visible.
- **Where:** `vq_levels_phone.jpg`, `vq_screens_phone.jpg` (play frames), `vq_pageturn_phone.jpg`. Code: `drawTrack` floor fill (`render.js:~575`, `building.svg` tiled once, 4 units tall) and `_ceilGrad`.
- **Fix:** tile `building.svg`'s cupboard part (`y 60–400`) vertically until `VH` instead of the flat `P.bottom` fill. Do the same upward with `rail.svg`'s cabinet part to the top of the screen. Finish both with a 0.3-alpha vertical gradient to `P.bottom` at the screen edge. As a stretch, put a toe-kick plank and a floor-tile strip at `VH - 0.5·unit`.

### P2-6 The recipe-card page is drawn over the HUD
- **What's wrong:** the curled page sweeps across the score, jar, level pill and pause button (`drawPageTurn` runs after `drawHud`). On portrait the strip is narrow (78 px) and reads as a cream stick passing over the UI.
- **Where:** `vq_pageturn_desk.jpg`, `vq_pageturn_phone.jpg`. Code: `render.js:544`.
- **Fix:** move `if (this.page && mode !== 'title') this.drawPageTurn(g);` to just before `this.drawTexts(g);` (after `drawDarkness`). In `drawPageTurn`, use `cw = Math.max(110, VW * 0.18)` so the curl reads as paper on phones.

---

## P3: nice to have
1. **Jar timer "paused" looks like "normal".** `#cfd6ff` (paused) next to `#8fe0ff` (running) is hard to tell apart (`vq_jar_desk.jpg` last cell). Use a grey-lilac `#b8bfd8` and draw two tiny pause bars at the bar's right end. Make "running" a stronger `#5fd0ff`. Code: `render.js:1135`.
2. **The jar barely changes between ×2 and ×5.** Only the halo grows, and the "×N" is the same colour (`vq_jar_*.jpg`). Step the fill's bottom colour by tier, `['#bfe9ff','#9fdcff','#7fcfff','#5fc2ff','#3fb5ff','#ffffff'][m-1]`. Colour the "×N" at ×6 `#ffffff` with a `#5fc2ff` stroke. Code: `render.js:~1090-1123`.
3. **Melt has no on-screen cue near the jar.** The jar just snaps down a tier (`vq_motion_catch.jpg` "melt" frames). Spawn 2–3 `drop` particles falling from the jar base and shake "×N" (the `lanternShake` already exists, so make it 1.0 on `comboDrop`).
4. **Custom backgrounds:** white snowflakes on a pale custom photo get only an 18 % darkening in the corridor (`vq_custom.jpg` desk play). Raise it to `0.28` (`render.js:191`). In `drawLeaves`, give the snowflake a 1.5 px `#2a4a6a` outline when `this.background(v.cur).custom`.
5. **Deuteranopia/protanopia:** Mochi and the bowl stack both turn olive-yellow (`vq_cvd.jpg` cols 2–3). They are still told apart by shape and Mochi's dark (ex-red) hat, so this is OK. A cheap win is to make the bottom bowl `#c2603a` → `#b04a3a` and the middle bowl mustard → dusty blue in `vent_0.svg`.
6. **Ceiling gap** is a flat dark slot from the shelf to the top of the screen, reading like a doorway (`tests/out/t_desk_gaps.png`). Add 2–3 faint shelf-bracket silhouettes and a soft shadow at `ceilY` (`render.js:~572`).
7. **Pantry door top** stops well below the shelf, so the wooden header plank and the wreath float above it (`vq_pageturn_desk.jpg` frame 1). Stretch `finish.svg` from `ceilY` (it is drawn to about 60 % of the corridor height), or draw the door frame posts up to the plank.
8. **Score card icon:** `icon.svg` is a round badge on an opaque dark square, so the card shows a dark square with a circle in it. Clip it round in `extras.js` (`g.save(); g.beginPath(); g.arc(cx, cy, hs/2, 0, TAU); g.clip(); …`), or make the square corners of `icon.svg` transparent.
9. **The score card fails under `file://`** ("Could not make the score card": the canvas is tainted by the SVG icon). It works over http, which is what GitHub Pages uses. Note this for the functional tests rather than fixing it.
10. **Docs leftovers:** the project `CLAUDE.md` still describes the castle (baby dragon, fireflies, Boo, chapters, `dragon-castle-flip`). `docs/DESIGN.md` still has castle text in §5.1.4 ("rescue (Boo…)"), §6 ("dragon ring: two little horns, teal wings"), §8 ("dragon rawr-hiccup", "Boo", "candles"), §9 (`apply.py dragon-castle-flip`) and §10 (castle QA notes), duplicated next to the new sections. A forker reading the contract gets two specs.

## What looks good (keep)
- Mochi: readable at every size, cute run and flip arc (`vq_motion_flip.jpg`: clean rotation with the hat pom-pom trailing, no popping). The headlamp lens sits in the same place in every frame and the night beam comes from it.
- Snowflakes: three arm shapes stay distinct in greyscale and colour-blind modes; halos pop on all four walls.
- Puffy and the rescue: friendly, big enough, red ribbon matching the hat.
- Under-shelf brass lamps are warm amber and never read as snowflakes (unlike the beacons).
- Menus and screens: no clipping or overflow at any of the three viewports; Game Over stats wrap fine at 390 px; the HUD is not clipped by the 844×390 top edge.
- Overlays never cover Mochi on either surface, in any viewport.
