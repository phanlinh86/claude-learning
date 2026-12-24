# Visual QA — Ember's Aurora Hop (2026-12-24)

Report only (no edits in `game/`). Captures: `node tests/visual/capture.js` (all screens on desk 1280×720, phone 844×390 DPR3,
iPad 1024×1366, phone portrait 390×844, iPad landscape 1024×768; every planet day/dusk/night/dawn on desk; warp; motion sheets;
custom pictures), `node tests/visual/extra_checks.js` (2000×800 ultra-wide + 390×844 by day/night, natural warp into Starlight),
`node tests/visual/proto_night.js` (runtime prototype of fix P1-2), `node tests/visual/montage.js` (contact grids). Full set in
`tests/out/visual/` (gitignored); the 12 referenced shots are in `docs/reports/visual/`.

**Overall:** the art is lovely and consistent — Ember reads instantly on every planet (also under deuteranopia: she turns
yellow-gold against blue), platforms have clear pale snow rims at night, menus are clean on all five shapes, letterbox fill is
seamless on ultra-wide, the warp ring and sleeping-Ember sheet are charming. The problems are almost all **text/HUD layering**
and **the night not being felt inside Ember's glow**.

## P1 — fix before ship

**P1-1 Planet banner and the day/night callout overlap (exactly the "Night!" over the banner case).**
Shots `01_banner_over_night_text.png`, `11_warp_then_night.png`, `02_phase_texts_stacked.png`.
On Glacier the night starts at levelT ≈ 2.0 s and on Aurora at ≈ 1.5 s (`world.dayAt`), while the planet banner lives 2.4 s
(`render.js:187`, drawn at y 190 with the sub at y 150, `render.js:648-654`). The callout is pushed at y 262 and rises 30 px
(`render.js:171-173`, drawn in `_juice` `render.js:590-595`), so "Night! Glowing notes ×2" sits glued under/into "Aurora Planet",
and glowing notes fly through both. Also the callouts don't replace each other: "The sun is setting…" + "Night!…" and
"Night!…" + "Good morning, Ember!" are drawn on top of one another (Aurora spins fast).
Fix (render.js `onEvents`, the three `case 'dusk'|'night'|'dawn'` lines):
```js
const phaseText = (text, col, size, life) => {
  this.texts = this.texts.filter(t => !t.phase);                       // one callout at a time
  const wait = this.banner ? Math.max(0, 2.4 - this.banner.t) : 0;     // never under the planet banner
  this.texts.push({ phase: true, x: 600, y: 214, text, t: -wait, life: life, col, size });
};
case 'dusk':  phaseText('The sun is setting…', '#c4542a', 28, 2);   break;
case 'night': phaseText('Night! Glowing notes ×2', '#7a49c8', 30, 2.4); break;
case 'dawn':  phaseText('Good morning, Ember!', '#c4700f', 30, 2);  break;
```
and in `_juice` (render.js:590) add `if (t.t < 0) continue;` as the first line of the loop (the update loop at render.js:185
already removes a text only when `t >= life`, so a negative start simply delays it). y 214 keeps it under the HUD dial (dial bottom = stage y 128) and
above the note band; the slightly darker fills (#c4542a / #7a49c8 / #c4700f) raise contrast on the pale lilac Aurora sky.

**P1-2 Night is barely felt in the play band (the twist).** Shots `03_glacier_night.png` vs `04_glacier_day.png`,
`12_ultrawide_night.png`. Mean luma of the play band (y 55–85 %) on Glacier at light 0: near Ember 171 / ahead 167 vs day 205
(only −18 %); only the right ~20 % of the screen goes dark (118). Cause: the far and mid layers are **not darkened** at all
(DESIGN §5 says "far → mid (both darkened)"), `render.js:304-305`, and the light holes clear 97 % of the overlay over most of the
screen (`render.js:535` ellipse k 0.97 to 72 % radius + `render.js:537` round 210 px k 0.97). Day-bright mountains under a navy
sky read as "sky got dark", not "night on the land".
Fix:
1. `render.js` `_scenery`, right after the mid tile (line 305), darken the scenery band by the planet's night colour:
   ```js
   { const n = Math.max(0, Math.min(1, 1 - (day || dayOf(this.world)).light));
     if (n > 0.01) { this._logical(); const g = this.g, c = ZONE_INFO[zone].night;
       const gr = g.createLinearGradient(0, 220, 0, 330); gr.addColorStop(0, c + '00'); gr.addColorStop(1, c);
       g.globalAlpha = 0.5 * n; g.fillStyle = gr; g.fillRect(-this.ox - 2, 220, this.VW + 4, 110);
       g.fillStyle = c; g.fillRect(-this.ox - 2, 330, this.VW + 4, WATER_Y - 330); g.globalAlpha = 1; } }
   ```
   Platforms, notes and Ember are drawn later, so they stay bright and *gain* contrast against the dimmer land.
2. `render.js:535` `hole(0, 0, rx * s, 0.97, 0.72)` → `hole(0, 0, rx * s, 0.86, 0.6)`; `render.js:537` `0.97, 0.5` → `0.92, 0.5`.
   Inside the glow a ~10 % blue wash remains (cosy, still 100 % readable); outside stays 0.72. Fair reveal is untouched (the
   ellipse still reaches `x + 1.12·vis`).
Target after fix: play-band luma near Ember ≈ 130–140, ahead ≈ 120, far right ≈ 95; platforms' snow rims stay > 170.

## P2

**P2-1 Score pops and follow texts slide under the HUD.** Shots `05_splash_text_under_hud.png`, `01_…` ("+2" left of the dial).
`+N` is clamped to `-oy + 110` (`render.js:157`) and follow texts ("Brr! Splash!", "Boing!", "Zzz…") to `-oy + 100`
(`render.js:593`) — that is inside the day-dial pill (stage y 92–128) and they rise another 30 px, so they get cut by the dial and
hearts pill. Fix: both clamps → `-this.oy + 185 + (this.safe ? this.safe.t : 0)`.

**P2-2 Ember disappears behind the HUD on seal bounces and rescue boings.** Shot `06_seal_bounce_under_hud.png`; also
`desk_planet3_night`, `phone_planet3_night`. The seal bounce and the splash rescue carry her head to stage y ≈ 40–110, under the
hearts pill / score / dial (HUD is drawn last, `render.js:292`). Fix in `_hud` (render.js:598): compute
`const f = w.frog, hy = f.y - 110, near = hy < top + 130;` and before drawing the hearts pill set
`g.globalAlpha = near && f.x < left + mh*46 + 60 ? 0.35 : 1`, and for score/bar/dial
`g.globalAlpha = near && Math.abs(f.x - 480) < 170 ? 0.35 : 1` (restore to 1 after each group).

**P2-3 Game-over panel can hide the sleeping Ember.** Shot `07_over_panel_hides_nap.png`. `_goDown` (world.js ~545) may drift
the nap floe up to 160 px *ahead* (x ≤ 440 stage = 587 css on 1280), but `#scrOver` is right-aligned and starts at ~495 css
(`style.css:407`), so the nap is behind the card (the `sheet_gameover_sleep` run was fine because the floe landed nearer).
Fix (either): in world.js nap search use `dx <= 80` ahead (keep 160 behind), or in render.js during `mode==='over'` pan the
camera so the nap floe sits at stage x ≤ 300 (`this.ox += Math.max(0, napX - 300)` eased over 0.5 s).

**P2-4 Planet banner contrast at night.** Shot `01_…`. Banner fill is the planet colour (`#636fd0` Starlight, `#8a6cd2` Aurora) on a
violet night sky, and the sub "Planet 4" is `#2c3f6e` navy on navy (`render.js:653`), readable only by its cream outline.
Fix in `_banner`: `const night = dayOf(this.world).light < 0.5;` → title fill `night ? '#ffffff' : col` with stroke `col`
when night, sub fill `night ? '#e8e4ff' : '#2c3f6e'`. Same for the warp "Planet N!" text (`render.js:403`).

**P2-5 Notes lose contrast for colour-blind players by day.** Shot `09_deuteranopia.png`. Under deuteranopia the hot-pink and
mint-teal notes become mid-grey and sit on pale grey-blue snow/sky (luma difference < 25). The white rim does not help on a
white-ish sky. Fix: when drawing notes (render.js ~250–262) add a soft dark rim by day:
`g.shadowColor = 'rgba(30,30,90,' + (0.5 * day.light).toFixed(2) + ')'; g.shadowBlur = 6;` around the note `drawImage`,
then reset `g.shadowBlur = 0`. (Or in `gen.py` give notes a 3 px `#3b2a6e` outer outline outside the white rim.)

## P3

- **P3-1 Portrait letterbox seam.** `08_portrait_letterbox.png`: in 390×844 the sky tile's top clouds are cut by a hard
  horizontal line where `_bandTop` (render.js:686) starts. Add a 50 px fade after the sky tile:
  gradient from the band-top colour (alpha 1 at stage y 0) to alpha 0 at y 50, `fillRect(-ox, 0, VW, 50)`.
- **P3-2** Glacier/Aurora dusk lasts < 2 s (light 0.58 → night at 1.5–2 s), so "Sunset" is rarely seen and the warm horizon glow
  (render.js:318) flashes by; consider starting glacier at `start` cyc ≈ 0.1 earlier so the first seconds after the warp are day.
- **P3-3** Phone landscape How-to-Play body text ≈ 11 css px (`style.css:401` forces 11px). OK for parents; 12px would fit.
- **P3-4** Backing store cap ≤ 1920×1080 device px (`render.js:64`) renders iPhone landscape DPR3 at ~0.84× — sprites slightly
  soft on iPhone Pro; a cap of 2560×1440 is still cheap.
- **P3-5** Comment in `render.js:71` still says "kitchen nearer the thumb" (fork leftover).
- **P3-6** Title on phone portrait: the demo Ember sits behind the Play / Change Pictures buttons; nudge the title demo's
  start x left by 60 px in portrait.

## Checked and fine
Letterbox fill 2000×800 and 390×844 (seamless, night colour matches); safe-area HUD; pause/settings/customise/over on all shapes
(no clipping, big touch targets); custom photo hero/notes/background by day and at night (round crop + wing badges read well);
warp ring; hop / flap / land / seal bounce / splash / nap motion (squash, poses, puffs all read); lanterns and glowing notes
light holes; Ember vs every planet day and night; hearts read under deuteranopia (gold); no console errors in any capture.
