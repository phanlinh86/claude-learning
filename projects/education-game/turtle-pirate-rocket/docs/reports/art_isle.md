# Character artist B — CR.IsleArt (Coco's Coconut Rocket)

Files: `game/js/isle_art.js`, `tests/unit/isle_art.test.js` (17 924 checks, all pass), `tools/isle_sheet.js` →
`docs/art/isle_{states,things,things_3x,starfish,map,wave,icons,round}.png`. I reviewed the sheets in 3 rounds. Fixes: a single
scallop hinge (the old one read as feet), a bluer, fading underwater part, a softer sand lip, thinner stamp rings with bigger icons,
and a breaking-wave face on the wipe.

## API as built (DESIGN §4.3; every Bobo name and signature still works)
- `drawIsle(ctx, S, opt)`: origin = the sand top's centre. opt: `seed, water` (px, default `waterY(S)` = 0.10·S), `sub` (px still
  below rest), `rise, dip, wob` (±0.12 rad about the waterline), `aim, active, glow, gold, stone, flag, rain, wind, palm:false, alpha, t`.
  The waterline in island space is `water − sub − dip`. Pass the island's **sunk** y as the origin. `padRx/padRy` = 0.34·S / 0.125·S
  (landPt ±0.30·S lies inside it). `isleBox(S)` = ±0.68·S, −0.60·S … +0.47·S.
- `drawThing`: objs `ball, pail, shell, kite, umbrella`. It reads `thing.obj` **or `thing.ocr`**: the BJ→CR rename turned
  `obj:` into `ocr:` in content.js, i18n.js and render.js. Unknown objs draw as a ball.
- `drawLantern` / `drawStamp(ctx, thing, w, {glow, pop, swing, t, alpha})`: origin = the centre, `w` = diameter, `lanternH(w) = w`.
- `drawVine` / `drawMap(ctx, layout.map, {slots, mapX, lit, x, postY, t, wind, rain})`. The legacy `(x, y0, y1, opt)` form still works.
  `mapRoute(map, slots, mapX)` returns the route polyline.
- `drawPlatform` / `drawSling(ctx, layout, {pouch, stretch, wob, t, glow})`: posts + back strands + pouch. It reads `layout.sling`,
  or derives it from `layout.pad`; the legacy `(x0, x1, y, {padX})` form still works. `drawSlingFront(ctx, layout, same opt)`.
  The default pouch sits 50 px under the tips. `slingPoints()` exposes the geometry.
- `drawAim(ctx, pts, {t, alpha, snapped})`, `drawTrail`, `drawPuff(…, 'puff'|'spark'|'bubble'|'drop')`, `drawFirefly` (= glint),
  `drawRipple(x, y, r, a)`, `drawSplash(x, y, s, k)`, `drawWave(ctx, {W, H}, k, dir)` (covers the screen for k 0.42–0.58),
  `drawHomeBadge`, `drawIcon` (numbers with starfish), `drawHintHand`.

## Integrator call order (DESIGN §7)
ripples → trail → sandbars (`scale 0.6`, `stone:1, flag`) → islands back-to-front (`drawIsle` then `drawThing` in the same transform)
→ splashes → beach → `drawVine(map)` + `drawLantern` at each `slots[j]` → `drawPlatform(layout, {pouch, stretch, wob})` → … →
`drawAim(aimPts, {snapped})` → puffs → rocket → `drawSlingFront` (only while the rocket is in the pouch or being pulled) → hint hand
→ … → `drawWave(layout, wipe.t, wipe.dir)`.

Not verified in the game itself: the art has only been checked on contact sheets, not in render.js.
