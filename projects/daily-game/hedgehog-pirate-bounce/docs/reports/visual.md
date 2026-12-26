# Visual QA: Pip's Windy Treasure (2026-12-26)

Report only. Nothing in `game/` or `tools/` was changed.
- Capture: `node tests/visual/capture.js` (screens at 5 sizes, 4 islands × 4 sizes, sail sheets, HUD crops, colour-blind, custom pictures) and `node tests/visual/extra.js` (windWarn bursts + freeze frames for right / left / calm, aim arc in strong L / R / calm wind, coin drift + flip, compass get / pull / hold, ball lost, net save, banners, iPhone safe areas, Gusty on each island). `ONLY=<section>` runs one part. Output: `tests/out/visual/` (paths below are relative to it). Page errors: 0.
- Sizes: desk 1280×720; phone 844×390 (DPR 3, touch; safe areas emulated 47/47/21 px); iPad 1024×768 and 768×1024 (DPR 2, touch); port 390×844 (DPR 3).

What works well: the art reads as a sunny pirate world (no farm art left on screen); the flag flips, droops in light wind and goes limp in a calm; Gusty's puff face flips correctly for left and right and reads on every sky, the night one included; the coin flip (face squeeze → edge frame) is smooth; the HUD wind gauge (arrow, word, ghost arrow while a change is coming) is clear at every size; the sail transition has one clean seam; the iPhone safe areas are respected by the HUD, the buttons and the field; the Score Card, the menus and the custom pictures all work.

## P1 — fix before release

**P1-1 · Pip floats above the boardwalk and shrinks on Normal and Hard.**
Screens: `x_desk_aim0_L.png`, `x_desk_aim2_R.png`, `x_phone_aim3_L.png` (Hard), `sheet_x_ball_lost.png`, `x_desk_gusty_i0_calm.png` (Normal).
What is wrong: `render.js:612` scales the whole Pip sprite by the paddle width (`k = p.w*u/228`). The art is 84 px from the sail to the wheels, so the wheels end at 84k below the bounce line. Easy (w 4.2) gives 1.55 u, so the wheels sink 0.2 u into the planks. Normal (w 2.5) gives 0.92 u, so Pip hovers 0.43 u above the boardwalk. Hard (w 2.1) gives 0.77 u, so he hovers 0.58 u up and his shadow is far below him. He is also half the size of the Easy Pip.
Fix in `drawWisp` (`render.js:609-636`): draw the body at a fixed scale and draw the sail in code at the real width.
```js
const kb = (p.y * u) / (WISP_BOTTOM - WISP_TOP);           // wheels always on y 0 (1.35 u / 84 art px)
const W = WISP_ART_W * kb, H = WISP_ART_H * kb, hb = (WISP_BOTTOM - WISP_TOP) * kb;
// body without its own sail: clip to art y ≥ 27 (just under the bamboo rim), then the code sail at p.w
g.save(); g.beginPath(); g.rect(x - W, lineY + bob + (27 - WISP_TOP) * kb, 2 * W, H); g.clip();
this.drawSpr(g, key, x, bottomY, W, H, 0.5, ay, lean, sxk, syk); g.restore();
this.drawMat(g, x, lineY + bob, p.w * u, kb, sxk);
```
Also pass `kb` (not `k`) to `drawMagnetRing` and use it for `hb`. If you keep the sprite's own sail on Easy, do this only when `|p.w − 228·kb/u| > 0.3`.

**P1-2 · Calm Gusty parks right on top of Pip and the ball.**
Screens: `x_desk_gusty_calm_1.8.png`, `x_desk_gusty_i0_calm.png`, `sheet_x_compass_pull_desk.png` (he sits over the held ball for the whole hold).
What is wrong: `render.js:592` uses `X0 = 8` when `dir === 0`, and line 593 puts him at y 2.55, which is 1.2 u above the sail at the middle of the field. That is where the ball spends most of its time. He is also drawn after the ball and Pip (`render.js:397`), so he covers both. The "+25" popups land on him too.
Fix:
- `render.js:592` → `const X0 = dir === 0 ? (G.prev < 0 ? 0.95 : 15.05) : (side < 0 ? 0.95 : 15.05);` (a calm Gusty drifts in at the side the last wind came from).
- `render.js:593` → base y `3.25` instead of `2.55`, and keep the out-drift at `+0.6*outK`. That puts him beside the flag cloth (y 2.8–3.85) and below the lowest crate row (4.05).
- `render.js:397`: move `this.drawGusty(g, w);` up to just after `this.drawFlag(g, w);` (line 389) so the ball and Pip are always drawn on top.
- `render.js:594`: fade him when the ball comes near. Compute `[bx, by] = this._ballPos(w, a)`, then `al *= Math.hypot(bx - X, by - Y) < 1.4 * u ? 0.35 : 1`.

**P1-3 · The aim arc barely shows, and the serve hint covers it.**
Screens: `x_desk_aim0_L.png`, `x_desk_aim2_R.png`, `x_phone_aim3_L.png`, `port_play_upright_serve.png`, `sheet_x_ball_lost.png`.
What is wrong: the dots are pale yellow and white with no outline, about 5 px across at desk size (`render.js:559-561`). On the bright sand, the sea and the light sky only the end ring is visible. Worse, "Tap to serve!" and "← slide to move Pip →" are drawn at `sy(p.y + 1.35)` right above the ball (`render.js:822-826`), which is exactly where the arc rises. The wind-bent arc is the main teaching aid for the twist, and a child can't see it.
Fix:
- `render.js:561`: dot radius `(0.09 + 0.05*k) * u`. Before each fill, add `g.strokeStyle = 'rgba(28,26,72,0.55)'; g.lineWidth = 0.035 * u; g.stroke();` (call `fill()` after `stroke()` so the outline sits under the fill). Do the same for the end ring at line 565: draw a dark ring `lineWidth 0.09u, rgba(28,26,72,.45)` first, then the white one.
- `render.js:822`: put the serve hint beside Pip, on the side away from the arc's end. Use `const end = pts && pts[pts.length-1], side = end && end.x >= w.paddle.x ? -1 : 1; const x = clamp(this.sx(w.paddle.x + side * (w.paddle.w / 2 + 2.4)), 3.2 * u, this.VW - 3.2 * u), y = this.sy(0.95);` (expose `pts` from `drawAim` as `this._aimPts`). On portrait keep the current spot but use `y = this.sy(-0.25)`, the plain ground strip under the boardwalk.

## P2 — should fix

**P2-1 · The flag mast runs through Pip, and the hints sit on the flag.**
Screens: `desk_play.png`, `x_phone_safe_play.png`, `x_desk_compass_hold.png`, `sheet_x_compass_pull_desk.png`, `x_desk_gusty_right_1.8.png`.
What is wrong: the mast stands at x 1.7 u (`render.js:571`) inside the area Pip can reach (his centre goes down to about 1.25 u on Easy), so a brown pole cuts through his sail and face. The compass hint "Aim · click or Space to let go!" is clamped to x ≥ 3 u and lands on the flag cloth, and Gusty's breath curls on the left cross the pole.
Fix: keep the mast at x 1.7 (a left wind needs the 1.6 u of cloth room on its left), but fade the pole and the flag while Pip is under them. In `drawFlag` (`render.js:572`) set `const near = Math.abs(w.paddle.x - 1.7) < w.paddle.w / 2 + 0.3; g.globalAlpha = near ? 0.4 : 1;` for the pole. Pass `near ? 0.6 : 1` as the alpha of both `drawSpr` calls (lines 579 and 583) and ease it with a lerp (`this._flagAl += (target - this._flagAl) * min(1, dt*8)`) so it doesn't pop. In `drawHints` (`render.js:829`) clamp the stuck-ball hint to x ≥ `this.sx(4.2)`. Gusty's left spot moves with P1-2 (y 3.25, beside the cloth, not on the pole).

**P2-2 · Gusty keeps puffing through "All cleared!" and the sail, right in front of Pip.**
Screen: `sheet_desk_sail2.png` (frames t 0.04–0.71: Gusty puffs at x 15 next to Pip while the wind clock is paused).
Fix: in `onEvents` `case 'levelClear'` (`render.js:284-288`) add `if (this.gusty) this.gusty.t = Math.max(this.gusty.t, this.gusty.life - 0.8);` so he fades out over 0.8 s.

**P2-3 · Off-brand text from the farm game on the game-over screen.**
Screens: `desk_over.png`, `phone_over.png`, `port_over.png`. The screen says "Clear the Apple Orchard for a medal".
Fix: `game/js/ui.js:129` → `'Clear Palm Beach for a medal'`.

**P2-4 · Frosty Isle: plain and tough ice blocks look alike (and in greyscale they are the same).**
Screens: `cb_sprites.png` (row 4, columns 1–2 in all three panels), `cb_i3_grey.png`, `phone_i3_serve.png`.
What is wrong: the tough block is only a slightly deeper blue with a snow cap. Every other island's tough block has a clear shape cue: iron bands, a double crate, or a dark big barrel.
Fix in `tools/art-environment/gen.js:684`: tough `ice '#5f9fd6'`, `iceS '#477fbf'`, `out '#1d4a80'`. After the inner frame (line 693) add two frost-iron bands: `s += rect(40, 4, 8, 42, '#e6f4ff', stroke('#1d4a80', 1.6)) + rect(92, 4, 8, 42, '#e6f4ff', stroke('#1d4a80', 1.6));`. Then re-run the generator to rewrite `game/assets/default/bricks/frost_tough.svg` and `frost_crack.svg`.

**P2-5 · Upright phone and portrait iPad: one huge cloud and a stretched sky.**
Screens: `port_play_upright_serve.png`, `port_title.png`, `ipadp_play.png`.
What is wrong: `render.js:204` cover-fits the 960×540 sky to a 560×1500 view, which blows it up about 2.8×. One cloud fills a third of the screen and the ship is giant.
Fix: on portrait draw the sky at a width fit, anchored to the horizon, and let the gradient (already drawn on line 186) fill above it:
```js
const sb = Math.max(gy + 24 * k, H * 0.9), img = A.img[n + '_sky'];
if (this.portrait) { const s = W / 960 * 1.25; g.drawImage(img, (W - 960 * s) / 2, sb - 540 * s, 960 * s, 540 * s); }
else cover(g, img, 960, 540, sb);
```

**P2-6 · Rose-copper (and gold) coins disappear against the jungle and cliffs crates.**
Screens: `sheet_x_coin_drift.png` (copper coin over red-brown banana crates), `phone_i2_compass.png` (gold coin against a tan barrel).
Fix in `drawGems` (`render.js:499`): glow alpha `0.45 + 0.12*sin(...)` instead of `0.32 + 0.12*sin(...)`, plus a thin dark rim before the sprite: `g.save(); g.globalAlpha = 0.5; g.strokeStyle = '#2a1a10'; g.lineWidth = 0.035*u; g.beginPath(); g.ellipse(x, y, s*0.36*fx, s*0.36, 0, 0, TAU); g.stroke(); g.restore();`.

## P3 — polish

- **P3-1 · Popups drift over the HUD.** `x_desk_gusty_calm_1.8.png`: "+10" from the top row sits on the island pill. In `drawTexts` (`render.js:703`) use `const y = Math.max(this.ins.top + 60, t.y - easeOut(k) * 0.8 * u);`.
- **P3-2 · The wind pill keeps a wide empty tail.** `phone_play.png`, `desk_hud0.png`: `gTxtW` (`render.js:745`) always reserves room for "Wind coming!". Use `Math.max(g.measureText(gw).width, g.measureText('Gust!').width)` and blink "Wind!" instead of "Wind coming!" (`render.js:743`), or let the pill width ease toward the needed width.
- **P3-3 · The Pip icon on How to Play is tiny.** `desk_scrHow.png`, `phone_scrHow.png`: the 240×100 Pip art sits in a square icon slot. In `index.html:89` give that img `class="wide"` and add the CSS `.how-ico img.wide{width:2.6em;height:auto}`.
- **P3-4 · Change Pictures on an upright phone stacks the Whole picture / Round / Choose / Reset buttons into tall columns.** `port_scrCustom.png`. In `style.css:126` add `@media (max-aspect-ratio:3/4){.slot-grid{grid-template-columns:repeat(2,1fr)}.slot .btns{flex-wrap:wrap;justify-content:center}}`.
- **P3-5 · On the phone title "Best score" sits on the demo Pip / crab** (bottom right). `phone_title.png`. In `style.css:407` change it to `bottom:auto; top:12px; right:16px`.
- **P3-6 · The flag is teal on the green jungle** and is a little hard to spot. `desk_i1_serve.png`, `sheet_x_coin_drift.png`. Give the cloth a 2.5 px cream outline (`#fff6ea`) in the flag generator (`tools/art-characters/gen.js`, flag_0/1/calm).
- **P3-7 · The Score Card background shows the HUD behind its title** (`desk_scorecard.png`). Known shared-layer item (`shared/daily-mobile/`), left as it is.
- **P3-8 · Docs still describe the farm game.** `CLAUDE.md` (Goal, Status, Stack: Cogsy, fireflies, gravity per biome) is not on screen, but it will mislead the next agent. Rewrite it for Pip.
