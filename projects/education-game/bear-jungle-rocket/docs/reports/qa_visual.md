# Visual QA — Bobo's Jungle Rocket (2026-12-01)

Report only: no game file was changed. Scripts in `tests/visual/`, screenshots in `tests/out/visual/` (git-ignored).

## How it was checked
| script | what |
|---|---|
| `tests/visual/capture.js` | 4 viewports (iPhone 393×852 `ip`, 852×393 `il`, iPad 820×1180 `ap`, 1180×820 `al`) × EN / VI, deviceScaleFactor 1, notch insets through `--sa-*` overrides (ip t59/b34, il l59/r59/b21, iPad t24/b20). Per mood (levels 0–3 = morning colours, noon shapes, sunset count, night animals): `rise`, `play` (HUD + bubble), `surprise` (toucan / gibbon / gibbon / fireflies), `aim`, `flight` (banking), `brake`, `dock-sink`, `stones` (2–3 flights, trail, lanterns), `finale`, `loop`, `wipe`; plus `title`, `settings`, `talk`, `done`. Writes `audit-<dev>-<lang>.json` (layout boxes, overlap checks, pad pixels). `MOODS=3 PREFIX=n-` = night only. |
| `tests/visual/topics.js` | every topic of `AGE_POOLS` at ages 3–7 on ip / il / al (EN + VI) → `t-<dev>-<lang>-a<age>-<topic>.png`; colour rounds at age 6 in all 4 moods with pad / thing pixels read from the canvas → `c-<dev>-m<mood>-colors.png`, `topics-*.json`. |
| `tests/visual/bubble_fit.js` | every I18N line (≈305 per language, all variants, long params) in the real speech bubble on all 4 viewports → `bubble_fit.json`, `bub-*.png`. |
| `tests/visual/countsel.js` | the countSel collect (coconuts counted aloud on the docked isle) → `cs-<dev>-<n>.png`. |
| `tests/visual/sheets.sh` | contact sheets → `tests/out/visual/sheets/`. Zoomed rocket crops → `tests/out/visual/zoom/`. |

592 screenshots; zero console / page errors. (Harness note: the night chapter's finale / loop could only be captured in
landscape: in portrait the 75 s chapter limit ran out during my slow-motion captures and the session ended — not a game bug.)

## P1 — must fix

### P1-1 The docked rocket hides the thing it just collected — in countSel it hides the coconuts being counted
- **Shots:** `cs-ip-0.png`, `cs-il-0.png`, `cs-al-0.png`, `cs-al-1.png` (countSel: "One, two, … six! Six coconuts!" while Bobo's
  cockpit covers the left third of the 6-coconut sign; the count marker "1" floats above Bobo's head because the FIRST counted
  coconut is behind the rocket); `al-vi-m2-dock-sink.png` (countSeq sign "1" almost fully covered), `n-ip-en-m3-brake.png` /
  `ip-en-m3-dock-sink.png` (duck / cow half behind the rocket), `zoom/*-dock-sink.png`.
- **Values** (docked, `audit-*.json`): rocket box centre lands 0.28·S beside the isle centre (−47…−61 logical px), rocket width
  93–108 px → it overlaps the thing's box (0.9·itemH wide) by **41–52 px of 73–108 px = 45–55 %** on every device and mood
  (ip 44–49 / 108, il 45–52 / 94, ap 42–48 / 73, al 41–45 / 85). The rocket + Bobo are drawn after the isle and the thing, so the
  thing is behind them for the whole collect (hop, count, home badge) until the flyer leaves.
- **Why P1:** in countSel the child is told to count coconuts she cannot see; for animals / colours the reward moment (the thing
  hopping on its isle) is half hidden.
- **Suspected:** `world.js` `landPt()` (side offset 0.28·S) + the render order in `render.js` (thing before rocket) / MECHANICS §5.
- **Fix (pick one, a + b best):** (a) `landPt` side offset = `max(0.28·S, 0.45·itemH + 0.5·rocketW + 6)` ≈ 0.42·S (land on the
  pad's edge / mossy rim; widen the pad ring `PRX` 37 → 42 % so the rocket still stands on stone); (b) during `collect` draw the
  thing (and the count numerals) AFTER the rocket and hop it higher (`thingHop` 20 px → 0.45·itemH) so it stands clear above
  Bobo's head; (c) countSel: count from the coconut farthest from the rocket.

## P2 — should fix

### P2-1 The moon / noon sun sits behind the HUD on phones (and half behind it on iPad landscape)
- **Shots:** `ip-en-m3-play.png`, `ip-vi-m3-play.png`, `n-ip-en-m3-brake.png` (only the moon's glow shows around the star pill),
  `ip-en-m1-play.png` (noon sun gone), `il-en-m3-play.png` / `il-en-m1-surprise.png` (moon / sun behind the star + dots pills),
  `al-en-m3-play.png`, `n-al-en-m3-*.png` (moon half hidden between bubble and star pill). iPad portrait is fine (`ap-en-m3-play.png`).
- **Values:** iPhone portrait moon centre ≈ (224, 176) logical, r 52; the real HUD box (`world.hudKeep`) is x 217–702, y 126–229 →
  100 % covered. iPhone landscape: HUD x 970–1435, y 18–121, moon / sun inside it. iPad landscape: moon (797, 163) r 50 under
  the HUD bottom 90 / bubble bottom 113 → upper ~40 % hidden.
- **Suspected:** `render.js` env layout (`const hud = lay.hud || …`, the `SUN[m].place === 'high'` branch): it places the body
  relative to the LOGICAL HUD keep box (160 px wide at `W − ins.right − 160`), not the measured DOM HUD (`world.hudKeep`,
  485 logical px wide on phones).
- **Fix:** use `world.hudKeep[0]` (or the max of `lay.hud` and `hudKeep`) as `hud` in that branch. Portrait: if
  `hudKeep.x − ins.left < size + 40`, put the body in the sky band under the bubble: `y = bubble.y + bubble.h + 0.75·size`,
  `x = ins.left + 0.7·size` (the vine is on the right). Landscape: when the bubble–HUD gap < size + 20 use
  `y = max(hudKeep bottom, bubble bottom) + 0.65·size` (not 0.46).

### P2-2 A rocket docked on a high isle puts Bobo's head under the HUD (iPhone landscape)
- **Shots:** `il-vi-m3-dock-sink.png` (Bobo's cap behind the "34" star pill), `il-vi-m3-brake.png`, `il-en-m2-finale.png`,
  `il-vi-m1-finale.png`.
- **Values:** rocket box ∩ HUD = 103×20, 149×70 (brake), 106×24, 102×22 logical px. The HUD steps back only during aim / flight /
  loop; once docked (collect, next flight's play phase, finale spark) it is opaque again over Bobo.
- **Suspected:** isle homes keep the isle footprint 40 px from the HUD, but a docked rocket reaches `rocketH` ≈ 186 px above the
  isle top (`world.js` `isleHomes` / `roundHomes`); `main.js` HUD fade condition.
- **Fix:** `main.js`: keep `#hud.under` / `bubble.under` while `world.rocketBox()` overlaps them in ANY phase (not only aim /
  flight / loop); and in `isleHomes` require, for every isle, `y − rocketH − 8 ≥ hud bottom` when its landing x is inside the HUD
  x-range (rocket box as an extra footprint for the target's landing side).

### P2-3 Lanterns are tiny on phones
- **Shots:** `il-vi-m0-finale.png` (zoom: lanterns ≈ 26 CSS px, the icon inside ≈ 12 px, the finale numeral disc "1" sits on the
  first lantern), `ip-en-m0-finale.png`, `ip-en-m2-stones.png` (coconut lanterns unreadable).
- **Values:** `lanternW` 48 logical × scale 0.546 = **26 CSS px** wide on both iPhone orientations (iPad 55 px — fine). The
  lantern is the reward of every flight.
- **Fix:** `BJ.CONFIG.lanternW` 64 and slot pitch 70 when `layout.phone` (`computeLayout`: vine y0 / slots / vineBox from the pitch);
  `main.js` finale numeral disc: offset by `0.5·lanternW + 18` to the inner side so it never covers the lantern.

### P2-4 Counting signs with 7–12 coconuts are too small on iPhone
- **Shots:** `t-il-en-a6-count.png` (10 coconuts), `t-ip-en-a7-count.png` (9), `t-al-vi-a7-count.png` / `t-al-en-a7-count.png` (12).
- **Values:** iPhone landscape S = 160 (ages 6–7) → sign ≈ 50 CSS px wide, each coconut ≈ **8 CSS px**; iPhone portrait ≈ 9 px.
  Coconuts of 1–4 are fine (≥ 14 px).
- **Fix:** `isle_art.js` dots layout: for n > 6 grow the sign to ≈ 1.3·size and use a ten-frame (2 rows × 5) with ≥ 12 px coconuts at
  itemH 87; or `content.js` `maxDots` on phones 10 → 8.

### P2-5 Purple (and dark blue) things fade into the night sky
- **Shots:** `c-il-m3-colors.png` (purple flower next to yellow / orange: the purple petals dissolve into the canopy / sky),
  `c-ip-m3-colors.png` (purple mushroom), `t-al-vi-a7-*` night rounds.
- **Values:** purple `#8E44AD` vs night sky `#24325A` → **2.13 : 1**, vs `#3D4E7A` → **1.39 : 1**; its outline `#6840A8` is darker
  still. Blue `#3C8DE8` 3.67 / 2.40 : 1. Blue vs purple stay distinguishable from each other (hue), but the purple silhouette
  is weak against the night background behind the part of the thing that rises above the pad.
- **Fix:** `isle_art.js drawThing(…, {night})` (render passes `ambient.night`): at night > 0.5 draw a soft cream halo behind the
  thing (radial `rgba(255,246,220,0.35)`, r ≈ 0.6·size) or switch the outline of purple / blue to their LIGHT tone
  (`#D2BDF3` / `#A6CCF5`) at night.

### P2-6 `bobo_title`: the rocket reads as a flower pot
- **Shots:** `al-en-title.png` (left 330 px, Bobo + rocket), `il-en-title.png`, `ap-en-title.png`, `ip-en-title.png`.
- **Value:** the rocket beside Bobo is cropped to the coconut cockpit bowl on a ≈ 60 px bamboo stub — no nose, no fins; at a glance a
  bowl on a post (the integrator flagged it too). The title is the first screen the child sees.
- **Fix (character artist A / integrator):** redraw `bobo_title.svg` with the full rocket standing beside Bobo inside the viewBox, or
  compose the title from `rocket_back` + `rocket_front` parked on the pad (`layout.rocketS`) and `bobo_stand` next to it.

## P3 — nice to have
1. **Flight path crosses a non-target isle** — `ip-en-m2-flight.png` (flying to "1", the rocket passes right through the "3" sign),
   audit: `m1-flight` isle × rocket 101×89, `m2-flight` 76×144 (ip). `planFlight` arcs above the chord but ignores the other
   isles. Fix: when the curve passes within `hitR` of a non-target isle, lift the control points by the extra clearance, or start
   the other isles' sink at `launch` instead of `dock`.
2. **Brake still banked 56°** — `il-en-m0-brake.png`, `zoom/il-en-m0-brake.png`: `rot` 0.98 rad at brake start, the rocket sweeps
   sideways over the target thing. Start the upright blend earlier on short hops (135 px → max(135, 0.35·len)).
3. **Morning mist looks like soap bubbles** — `ip-en-m0-play.png` bottom-left / `al-en-m0-play.png`: translucent round discs with a
   brighter rim over the canopy. `weather.js` morning mist particles: use horizontally stretched wisps (`mist.svg`, scaleY 0.35),
   alpha ≤ 0.25, no rim.
4. **Title isle at the screen edge** — `ap-en-title.png` / `ap-vi-title.png`: the kite isle's moss rim reaches x ≈ 4 CSS px and
   covers the morning sun. Title placement (`render.js` title isles): keep ≥ 24 px from the edges and off the sun.
5. **Tall portrait** — `ip-*-m*-play.png`: the background mid canopy starts at ≈ 55 % of the height (CSS y ≈ 470 / 852) while
   `canopyY` is at 77 % (1207 / 1561 logical); the lower isles look like they sit in the bushes, the upper half is good.
   Consider the ×1.36 tall rule placing `mid_*` 10–15 % lower or fading it to 0.7 alpha in tall portrait.
6. **Loop leaves the screen** — `ip-vi-m1-loop.png`: rocket box x0 = −40 logical (≈ 30 px of art off the left edge). Clamp the loop
   centre ≥ r + 0.6·rocketH from the safe edges.
7. **Gibbon hides in the treehouse** — landscape gibbon spots x 142–298 logical (`al-*-m1/m2-surprise.png`, `il-en-m1-surprise.png`)
   hang over the treehouse crown and read as part of the tree; portrait spots are the screen edges (x 60 / 652). Prefer a spot in the
   sky half of the liana when the round allows.
8. **Rocket art in flight** — `zoom/*`: Bobo's head is the topmost point and the coconut cockpit wraps his belly; no nose cone is
   visible, so it reads as "a bear in a barrel on bamboo" more than a rocket. A small coconut nose cone / tip in front of Bobo (or
   a taller windshield) would help.
9. **Answer fills vs the cream pad** — fills alone: yellow 1.13, orange 1.65, pink 1.65, green 1.77, blue 2.65, red 2.97, purple 4.57 : 1
   vs `#EFE2C6` (rendered pad pixels `#EFE2C6` day, `#DAC7A4`–`#E2D1B0` ring at night). The `lineOf` outlines are 5.1–5.7 : 1 vs the
   pad and 3.35–3.70 : 1 vs the ring in every mood, so things read well; DESIGN §3's "≥ 3:1 vs pad" holds for the outlines, not the
   fills (document it that way).
10. **Wipe** (`*-wipe.png`): the faded bubble (0.32) and the HUD stay above the leaves; at t ≈ 0.45 the leaves cover ≈ 70 % of the
    width. Fine, could hide the bubble text during the wipe.
11. **Talk time HUD** shown in some runs, not others (`il-vi-talk.png` HUD visible, `il-en-talk.png` not) — make it consistent.

## What is fine (checked)
- **Overlaps:** no resting isle / stone / docked isle overlaps the HUD, the bubble, the vine box, another isle, the canopy line or the
  safe edges in any of the 160 audited frames (8 device × language runs × 4 moods × 5 isle frames) or the 125 topic frames.
- **Safe areas:** HUD top 69 CSS px (> 59 notch) on iPhone portrait; iPhone landscape HUD / bubble / pad / vine all inside the 59 px
  side insets (title chips at 75 px, gear at 780 / 852); iPad bottom inset respected by the platform.
- **Bobo in the cockpit** at every rotation seen (−0.23 … +0.98 rad, upside down in the loop): waist always hidden by the rim, never
  floating; **flame** at the nozzle in aim / flight / brake / parked (`zoom/*`).
- **Lanterns** hang on the vine in slot order in every mood (shape / size aside, P2-3); the trail and golden stepping stones read
  clearly, also at night (`n-al-en-m3-finale.png`).
- **Vietnamese text fits:** bubble — 305 VI / 306 EN lines × 4 viewports, **0 overflow**, smallest font 15.7 CSS px (iPhone landscape
  VI), 16.2 (iPhone portrait VI), ≥ 31 on iPad; title logo / tagline, settings (no label overflow), Talk, session done — no clipping.
- **Touch targets** (isle width S / hit circle diameter, logical → CSS px; requirement S ≥ 100 logical at short side 720):

  | viewport | scale | S ages 3–4 / 5 / 6–7 | isle CSS px | hit Ø CSS px |
  |---|---|---|---|---|
  | iPhone portrait | 0.546 | 218 / 196 / 184 | 119 / 107 / 100 | 137 / 124 / 118 |
  | iPhone landscape | 0.546 | 190 / 176 / 160 | 104 / 96 / 87 | 121 / 114 / 105 |
  | iPad portrait | 1.139 | 148 (age 4) | 169 | 204 |
  | iPad landscape | 1.139 | 172 / 152 / 154 | 196 / 173 / 175 | 232 / 210 / 212 |

  All ≥ 148 logical; Talk choices 96×96 CSS px; Play again / Home ≥ 60 px tall.
- **Colour pairs** below age 5 respected in every captured round; blue / purple distinguishable at night (age 6 round with both).
