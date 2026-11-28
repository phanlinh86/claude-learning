# Visual QA: Rusty's Acorn Works (2026-11-28)

Report only. No game files were changed.
Capture script: `tests/visual/capture.js`. Run it with `NODE_PATH=/opt/npm-tools/node_modules node tests/visual/capture.js`, or limit it with `ONLY=screens,chapters,wind,page,motion,custom`. The run finishes with no page errors.
Screenshots go to `tests/out/visual/` (gitignored), at three sizes:
- `desk`: 1280×720
- `phone`: 844×390, touch, DPR 3
- `ipadP`: 1024×1366, touch, DPR 2
- `phoneUp`: 390×844, used for the rotate card

The motion sheets are frame-exact: the loop is frozen with `setSpeed(0)` and `Game.step(1/120)` is run by hand. The wind shots force each direction by starting a warning and overwriting `wind.dir`.

## Summary
The toy-factory art works well. Rusty (orange, dark outline, red propeller) reads clearly in all four chapters, both by day and in the Moonlit Dock. The acorn halos keep acorns visible over the dark fan housings and at night. The friendly robots, the bunting and the mint machinery give the game a happy, kid-safe feel. The dock is cozy blue, not scary, and the headlamp cone shows up well. The HUD wind sign ("Lift!" / "Push!" / "Slow!") is a clear, good idea.

The problems fall into four groups:
1. **Leftovers from the kitchen fork**: "Soup's on!", and the missing `outside_sunny` preview.
2. **One overlay covers Rusty**: the "Boing!" text on the conveyor.
3. **Weak wind cues**: the gust lamp is nearly invisible, especially for colour-blind players and at night, and the arrow near Rusty is faint.
4. **Portrait letterbox fill**: a drawing bug creates a bow-tie pattern, and the bottom band stacks belts.

---

## P1: fix before shipping

### P1-1. The game-over title says "Soup's on!" (kitchen text)
- Screenshots: `scr_desk_over.png`, `scr_phone_over.png`, `scr_ipadP_over.png`, `motion_nap_over.png`
- What's wrong: this is the first word a child sees after every run, and it belongs to the kitchen game.
- Fix: `game/index.html:67`: `<h2 class="over-title">Nap time, Rusty!</h2>`. "Batteries empty!" would also work.

### P1-2. "Boing!" sits on Rusty's face for the whole conveyor bounce
- Screenshots: `motion_conveyor.png` (every frame from 120 to 720 ms), `motion_nap.png` (the "Boing!" and "Zzz…" stack on her head).
- What's wrong: the text is placed once at `fox.y − 105`, at the moment she touches the belt (y ≈ 430 → text at y ≈ 325). The bounce then throws her up about 120 px, straight into the text. For about 0.6 s the child can't see Rusty's face. This breaks the rule that overlays never cover the hero.
- Fix in `game/js/render.js`:
  - **:138**: make the text follow Rusty.
    ```js
    this.texts.push({ follow: true, dx: 34, dy: -108, x: 0, y: 0, text: e.type === 'counter' ? 'Boing!' : 'Bonk!', t: 0, life: 0.9, col: '#e5483c', size: 32 });
    ```
  - **:146**: follow Rusty for "Zzz…" too, at `dx: 46, dy: -96`.
  - **:550–553** (`_juice`): resolve the position each frame.
    ```js
    const f = this.world.fox;
    const tx = t.follow ? f.x + t.dx : t.x;
    const ty = t.follow ? Math.max(-this.oy + 100, f.y + t.dy) : t.y;
    this._text(t.text, tx, ty - k * 30, …)
    ```
  - When "Boing!" and "Zzz…" are both live, drop the older one: in the `down` case, first run `this.texts = this.texts.filter(t => !t.follow)`.

### P1-3. The Change Pictures "Factory wall" preview has empty, checkerboard windows
- Screenshots: `scr_desk_custom.png`, `scr_phone_custom.png`, `custom_screen_default.png`
- What's wrong: `ui.js:164` draws `A.img.outside_sunny`, a kitchen-era key that no longer exists. Only the wall is drawn, so the windows show the transparency checkerboard and the fan housings are empty black holes. It looks broken on the very card that invites the child to change it.
- Fix: `game/js/ui.js:164`: `A.img.outside_hall`. Optionally also draw `A.img.room_fan` at each housing:
  ```js
  g.drawImage(A.img.room_fan, 50 - 18, 100 - 18, 36, 36);
  g.drawImage(A.img.room_fan, 250 - 18, 100 - 18, 36, 36);
  ```
  These are the (150,300) and (750,300) housings at 1/3 scale.

---

## P2: should fix

### P2-1. The gust lamp ("glows mint") is almost invisible and fails colour-blind safety
- Screenshots: `wind_desk_gust_back.png`, `wind_desk_gust_up.png`, `cb_deutan_gust.png`, `cb_protan_gust.png`, `cb_deutan_warn.png`
- What's wrong:
  - The amber warn blink reads well, even under deutan and protan simulation, where it becomes bright yellow.
  - The mint gust glow `120,235,190` on the pale mint wall `#e4efe2` has almost no contrast. Under deutan it turns pale grey and looks exactly like the lamp switched off.
  - So the only difference between "wind coming" and "wind blowing" is blinking versus not visible at all.
- Fix in `game/js/render.js:346–353`:
  - Use a darker, saturated cyan for the gust: `const col = warn ? '255,176,0' : '0,170,200';` (a blue–orange pair is safe for every common colour-blindness).
  - Draw a dark ring so the lamp reads on the pale wall: after the core fill, add `g.strokeStyle = '#1d4f5a'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, LAMP_Y, 9, 0, TAU); g.stroke();`
  - Grow the core to r 9 and the glow to r 36.
  - Add a shape cue that doesn't depend on colour: while gusting, draw a small white arrow (the HUD arrow path scaled 0.3) inside the lamp, rotated by `DIR_ANG[wd.dir]`.

### P2-2. The fan lamps are swallowed by the dock darkness
- Screenshots: `wind_desk_dock_warn.png` (no amber visible), `wind_desk_dock_gust_down.png` (faint)
- What's wrong: the lamps are drawn in `_windowDecor`, before `_night`, so the night layer covers them. In chapter 4 the only warning left is the HUD sign.
- Fix: in `_night`, inside the `'lighter'` pass (render.js:500–504), add a glow for each on-screen lamp. Repeat the `FANS` / `base` loop from `_windowDecor`, then call `glow(x, LAMP_Y, 34, warn ? '255,176,0' : '0,170,200', (0.6 * k).toFixed(3))` while `warn` blinks on or while `gust` is active.

### P2-3. iPad portrait and upright phone: the top band shows a dizzying "bow-tie" pattern
- Screenshots: `scr_ipadP_title.png`, `scr_ipadP_play.png`, `ch2_ipadP_t25.png`, `scr_phoneUp_upright_ready.png`
- What's wrong: this is a drawing bug. `render.js:373` draws four dots as **one path**, `q.arc(10,10…) q.arc(50,10…) q.arc(10,50…) q.arc(50,50…)`, with no `moveTo` between them. Canvas joins the arcs with straight lines, and filling that path draws an hourglass in every 60 px tile. The result covers about 37 % of an iPad screen with high-contrast X shapes and pulls the eye away from the game.
- Fix: `render.js:373`:
  ```js
  q.fillStyle = '#b9cdc0'; for (const [cx, cy] of [[10,10],[50,10],[10,50],[50,50]]) { q.beginPath(); q.arc(cx, cy, 2.2, 0, TAU); q.fill(); }
  ```
  Then soften the seams: `#d3e3d4` → `#dae8db`. The band will read as calm riveted panels.

### P2-4. iPad portrait: the bottom band stacks 8+ copies of the conveyor
- Screenshots: `scr_ipadP_play.png` (bottom), `scr_ipadP_title.png`
- What's wrong: `_bandBottom` (render.js:383–394) tiles rows y 30–70 of `room_counter` downward. Each copy carries the hazard stripe and half the rollers, so it looks like a ladder of belts fading to grey.
- Fix: replace the loop with a solid machine base:
  - `g.fillStyle = '#3e4c56'` fill from `y0`.
  - One 10 px band at `y0`, `#2f3a42`.
  - Bolt dots `#56646f`, r 3, every 80 px on rows `y0 + 40`, then every 120 px.
  - Keep the existing gradient, but end it at `rgba(36,44,50,.9)`.
  - Draw the yellow/black safety stripe only once: the counter tile already has it.

### P2-5. The wind arrow near Rusty is faint and blinks down to 0
- Screenshots: `scr_desk_play.png`, `wind_desk_warn.png` (frames 1 and 2), `cb_deutan_warn.png`
- What's wrong:
  - During `warn` the alpha is `0.5 + 0.5·sin(14t)`, so half the time the arrow is invisible.
  - The white fill with a 3.5 px teal stroke on the pale mint wall has low contrast.
  - At gust start `0.7·k` is about 0.1.
- Fix: `render.js:562–566`:
  - `const al = wd.phase === 'warn' ? 0.65 + 0.35 * Math.sin(this.t * 14) : 0.55 + 0.4 * (wd.k || 0);`
  - Fill `#ffd25a` (the same yellow as the HUD sign blink), stroke `#1a605b`, `lineWidth = 4.5`.
  - This links the arrow to the HUD sign by colour.

### P2-6. The HUD sign text "Whoosh!" overflows into the arrow
- Screenshot: `wind_desk_gust_fwd.png`
- What's wrong: the sign is 120 wide (render.js:605), and the 18 px "Whoosh!" centred at `sx2 + 14` runs into the arrow at `sx2 − 34`.
- Fix:
  - render.js:605: widen the sign to 150 (`sx2 - 75 … 150`).
  - :606: put the arrow at `sx2 - 50`.
  - :610: put the text at `sx2 + 18`.
  - On phones the sign text is only about 13 CSS px. Raise it to 20 and the sign height to 40 (`sy2 - 20`, `40`).

### P2-7. The vent lift column is invisible
- Screenshot: `motion_vent.png` (the column over the vent can't be seen; the puffs don't show over the window)
- What's wrong: the column gradient `rgba(225,240,250,.38)` and the chevrons `rgba(122,160,185,.55)` disappear on the pale wall. Children can't tell the vent is a lift.
- Fix: `render.js:438–441`:
  - Column `addColorStop(0,'rgba(140,200,235,.45)')`.
  - Chevrons `rgba(40,120,165,.8)`, `lineWidth = 4`, half-width 14.

### P2-8. "+N" sits on Rusty's propeller, green on green
- Screenshots: `motion_acorn.png` (from 80 ms on, "+1/+2/+3" overlaps the hub and ears), `ch3_phone_t40.png`, `ch2_desk_t25.png`
- What's wrong: it's drawn at `e.y − 40`, the acorn's y, which is Rusty's head height. `#3fae4a` is weak over the green trees in the windows.
- Fix: `render.js:129`:
  - Spawn at `x: e.x + 36, y: Math.max(-this.oy + 100, e.y - 96)`.
  - Colour `#e0662a` (the score orange) or `#c98a00` (acorn gold), size 32, which links it to the score counter.
  - Keep the white outline.

### P2-9. Leftover kitchen ("forest green") colours in the DOM screens
The dim overlays, the title vignette and the pills use the kitchen's dark leaf green `rgb(16–25, 50–70, 30–40)` and `#1f4a2e`. Over the mint/teal factory this turns the screen murky olive (`scr_desk_how.png`, `scr_phoneUp_rotate.png`). The panels themselves (cream `#fffaf0`, safety-yellow edge `#f2c46b`, orange `#e0662a` headings, teal labels) fit the toy factory well, and the orange headings echo Rusty. Keep those.

Proposed toy-factory values (deep teal `#123a40` family):

| file:line | now | change to |
|---|---|---|
| `game/css/style.css:21` `.screen.dim` | `rgba(16,50,30,.42)` | `rgba(18,58,64,.45)` |
| `style.css:277` `.logo` stroke + shadow | `#1f4a2e` | `#1d5a63` |
| `style.css:279` `.best-line` | `rgba(25,70,40,.6)` | `rgba(20,78,86,.65)` |
| `style.css:362` `.tagline` | `rgba(25,70,40,.6)` | `rgba(20,78,86,.65)` |
| `style.css:361` `#scrTitle` vignette | `rgba(20,50,30,.42/.2/0)` | `rgba(18,58,64,.40)`, `rgba(18,58,64,.18)`, `rgba(18,58,64,0)` |
| `style.css:353` `#rotate` | `rgba(16,50,30,.86)` | `rgba(18,58,64,.92)` |
| `style.css:304` `#scrTitle` (media) | `rgba(40,30,70,.25)` (purple) | `rgba(18,58,64,.25)` |
| `style.css:269` `.icon-btn` | `rgba(30,45,70,.62)` (navy) | `rgba(29,103,99,.72)` (`#1d6763`, matches the theme colour) |
| `style.css:184` `.action-btn` | `rgba(98,67,191,.62)` purple | not used in this game; delete the rule, or `rgba(29,103,99,.62)` |

Also:
- `ui.js:126` has a stale comment, "Sunny Morning", which should read "Sorting Hall".
- `game/js/weather.js:5` says "kitchen scroll".
- `CLAUDE.md` still describes Biscuit's Kitchen Flight, including the `bkf:` prefix. That isn't a visual issue, but the next agent will read it.

---

## P3: polish

1. **Page turn reads as a cream pillar, not a page.** Screenshots: `page_desk_0to1.png`, `page_desk_2to3_mid.png`.
   - The curl is 30–120 px wide and runs the full height, so it looks like a ribbon. Widen it in `render.js:271` with `curl = 60 + 160 * sin(...)`.
   - Put "Chapter N" and the title on the lifted page's back, as DESIGN §5 says.
   - When turning into the dock, the dock darkness (render.js:477) already dims the old garden page. Scale it with `d *= (this.vis.prev >= 0 ? this.vis.k : 1)`.
2. **Garden: Rusty over the golden gear trees** (`wind_desk_warn_on.png`). The orange fox meets the brass/ochre gears at similar value. Under deutan both turn mustard (`cb_deutan_gust.png`). The outline saves it. In `tools/art-environment/gen.py` (garden), shift the near gear trees to teal or violet, or darken the brass gears by 20 %.
3. **Custom wall loses the fans, lamps and bunting.** Screenshots: `custom_play_ch0.png`, `custom_phone_play.png`. With a photo wall the only wind cue is the HUD sign. After `_tileC(cw…)` at render.js:204, call a version of `_windowDecor` that draws only the lamps, for example on small brackets at the same x, so the warn blink survives.
4. **A custom acorn has no halo.** Screenshot: `custom_play_ch0.png`. On busy photos a brown custom acorn gets lost. At render.js:227, before the sprite, draw `radial rgba(255,250,220,.55)` with r 30.
5. **Hurt blink at 0.6 alpha over windows.** Screenshot: `motion_bump.png` (180 and 240 ms). Rusty goes see-through against the sky. Blink to 0.75 (render.js:457).
6. **Change Pictures on the phone.** Screenshot: `scr_phone_custom.png`. The "Whole picture / Round" pills are taller than the previews, which shrink to about 70 px. Cap the `.slot .shape button` height and give `.prev` a `min-height: calc(var(--u)*9)`.
7. **How to Play: Rusty's icon is tiny** next to the acorns and claw (`scr_desk_how.png`). The fox SVG has a lot of empty top area (propeller). Use `object-fit: cover; transform: scale(1.35)` on `.how-ico img[src*=fox]`.
8. **iPad portrait title**: the logo straddles the rail and the stage top. Shift `.title-wrap` with `margin-top: 18vh` in portrait so the logo sits on the wall band above the stage.

## Checked and fine
- **Readability:** Rusty, acorns and obstacles are readable in all chapters at every size. The dock night is readable and cozy, the acorns glow, and the headlamp cone shows.
- **Colour clash:** there's no orange machinery; the crates are tan wood, with the mint acorn emblem.
- **Overlays:** "Bonk!" (hanger bump) stays above the propeller. The chapter banner and the ready prompt never cross Rusty's column.
- **Flap:** the downwash ring is under the propeller and reads well.
- **Game over:** the panel sits right, so Rusty's nap stays visible.
- **Phone 844×390:** the HUD pills, the batteries and the pause/mute buttons fit and don't collide.
- **Rotate card:** shows on an upright phone, and "Play upright anyway" works.
- **Gust motion:** wind streaks show faintly, the pennants sway with back/fwd, and the fans spin up during the warning.
