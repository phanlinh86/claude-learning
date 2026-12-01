# Visual QA: Zuzu's Treehouse Beat (2026-12-01)

Reviewer: visual QA / art direction (report only, no game code changed).
Capture: `node tests/visual/capture.js [screens floors trans count arcs hit miss zuzu bongo over read cvd custom]`. It uses Playwright with the local chromium and `deviceScaleFactor 1`, and freezes the clock (`G.speed = 0`) so frames are stepped exactly. Sizes: 960×540, 1280×720, phone landscape 844×390 and phone portrait 390×844 (touch). Contact sheets and `metrics.json` go to `tests/out/visual/` (gitignored). The evidence crops in this report are in `docs/art/qa_*.png`.
Console or page errors during capture: **0**. Custom pictures applied through the Change Pictures file inputs: **7/7 slots**.

Overall the art is cohesive and charming. The floors read as four clearly different moods. Bongo, Zuzu and the drums are clean and on-model. The HUD stays legible at every size (smallest HUD text is 13.9 CSS px). The motion is mostly good: the arcs are true parabolas, Zuzu's lane zip is quick with a small overshoot, the miss bounce looks physical, and Zuzu rides the lift at a floor clear. The problems are about **reading the twist**, **coin contrast** and **overlays covering the action**.

---

## P1: fix before release

### P1-1. The gravity announcement (the twist) is on screen for only about 0.4–0.9 s
![banner](../art/qa_banner_count.png)
- **What is wrong:** the floor banner shows the gravity badge, the gravity word ("Floaty gravity") and the hint ("Heavy rain! Coins come quick and low") only until the first count event. After that, the `hasCount` branch replaces the whole row with the count number. The count starts at beat −3 and the count-in is `readyBeats` = 4 beats (5 on the Moon), so the gravity row is visible for 1 beat (0.60–0.71 s on Root Hollow, Vine Lounge and Rain Deck) or 2 beats (1.15 s on the Moon). The 0.25 s fade-in comes out of that time. A parent cannot read the hint aloud in that window. In `count_d960.png`, "rain banner 0.6s" already shows the count "3".
- **Where:** `game/js/render.js:704-720` (`drawBanner`, the `if (hasCount) … else …` branch).
- **Fix:** keep the gravity row and the hint for the whole count-in, and draw the count in a bubble on the banner's right end:
```js
// render.js drawBanner(), replace lines 704-720
const c = this.count, H = 112;
g.globalAlpha = clamp(a, 0, 1);
g.fillStyle = info.dark + 'd9'; this.rr(g, this.VW / 2 - w / 2, cy - 44, w, H, 22); g.fill();
g.strokeStyle = info.color; g.lineWidth = 4; g.stroke();
const K = Math.min(this._hudK || 1, 1.35);
this.text(g, info.floor + ' · ' + info.name + lap, this.VW / 2, cy - 16, Math.round((this.VW < 700 ? 26 : 32) * K), '#ffffff');
const gi = Math.round(24 * K), s1 = GRAV_WORD[gk] || '', fs = Math.round(17 * K);
g.font = '900 ' + fs + 'px ' + FONT;
this.drawSprite(g, 'grav_' + gk, this.VW / 2 - g.measureText(s1).width / 2 - gi - 8, cy + 12 - gi / 2, gi, gi);
this.text(g, s1, this.VW / 2, cy + 12, fs, info.color);
this.text(g, hint, this.VW / 2, cy + 40, Math.round((this.VW < 700 ? 15 : 18) * K), '#ffe9a8');
if (c) {   // count bubble on the right end of the banner
  const sc = c.t < 0.15 ? easeOutBack(c.t / 0.15) : 1, bx = this.VW / 2 + w / 2 - 10, by = cy + 12, r = 34 * K * sc;
  g.fillStyle = info.color; g.beginPath(); g.arc(bx, by, r, 0, TAU); g.fill();
  g.lineWidth = 4; g.strokeStyle = '#ffffff'; g.stroke();
  this.text(g, c.n === 0 ? 'Go!' : String(c.n), bx, by + 1, Math.max(1, Math.round((c.n === 0 ? 24 : 40) * K * sc)), '#ffffff', 'center', info.dark);
}
g.globalAlpha = 1;
```
On portrait the bubble must stay on screen: use `w = Math.min(this.VW - 40 - 70, 560)`. The `_hudK` factor also fixes P2-7 (banner text at 10–12 CSS px on phones).

### P1-2. Coins have almost no luminance contrast against the walls on 3 of 4 floors
![cvd](../art/qa_cvd_roots.png)
- **What is wrong:** I sampled the pre-rendered wall under the coin centre along every lane's arc (`metrics.json → arcs`). The minimum contrast ratio between the coin face (`#f8ac22`) and the wall is **1.04 on Root Hollow, 1.00 on Vine Lounge and 1.44 on Rain Deck**. On the Moon it is 4.4–5.0, but only 1.07 where the arc crosses the bright moon window. The coin separates from the wall by hue alone. In greyscale it all but disappears (see above, "roots grey"). For deuteranopes the gold coin, Zuzu and the drums all turn the same olive-yellow. The `rgba(40,25,20,.22)` halo is too weak. When the coin spins edge-on (`sx` down to 0.25) it shrinks to a 9 px sliver inside a round grey disc, which looks like a dirty spot (`floor_d960_vines.png`).
- **Where:** `game/js/render.js:471` (halo), `:473` (spin minimum), `:483-484` (sprite).
- **Fix:** add a two-tone edge (dark halo plus a light rim) so the coin reads on both light and dark walls. Make the halo follow the spin, and never let the coin go thinner than half:
```js
// render.js:471-473
const sx = Math.max(0.5, Math.abs(Math.cos(rot || 0)));
g.fillStyle = 'rgba(40,22,10,.42)'; g.beginPath(); g.ellipse(x, y + 1, s * 0.64 * Math.max(sx, 0.7), s * 0.64, 0, 0, TAU); g.fill();
// after the sprite is drawn (inside the else branch at :484, still in the translated/scaled space):
//   g.lineWidth = 2 / sx; g.strokeStyle = 'rgba(255,248,225,.95)'; g.beginPath(); g.arc(0, 0, s * 0.5, 0, TAU); g.stroke();
```
The same halo also covers the custom-coin branch (`:474-481`). Expected result: the darkest-ring/wall contrast goes above 3:1 on every floor, and the coin stays visible in greyscale.

### P1-3. Judgement words cover Zuzu (portrait) and incoming coins (Moon), against DESIGN §2
![judge](../art/qa_judge_portrait.png)
- **What is wrong:** the word sits at `(pad.x − 0.35·padW, pad.y − 96·gs)` with "+N" under it, and Zuzu hovers at `pad.x + 0.5·padW`. On 390×844 the 1.3× sizes make the two overlap. I simulated 30 s of bot play per floor and tested the word's rectangle against Zuzu's rectangle and against coins less than 0.6 s from landing (`metrics.json → overlap_*`):
  - phone portrait: the word **covers Zuzu in 84–90 % of frames**;
  - Moon: the word **covers a coin in its last third in 15–16 % of frames** at 960×540 and 844×390. The lane-2 arcs fall right through the slot above drum 1.

  DESIGN §2 says "Overlays never cover the drums, Zuzu or the coin arcs' last third".
- **Where:** `game/js/render.js:276-277` (hit), `:283` (miss), `:348` (rise), `:637` (clamp).
- **Fix:** put the feedback on the deck under its drum. Nothing flies there and it is still in the child's eye line:
```js
// render.js:276-277 and :283 — replace the y / x of the pushed texts
const jy = L.deck + Math.min(30 * gs, (this.VH - L.ins.bottom - L.deck) * 0.38);
this.texts.push({ text: word, x, y: jy, deck: true, life: 0, max: 0.6, size: Math.round((e.judge === 'perfect' ? 26 : 22) * Math.sqrt(gs)), color: col });
if (e.points) this.texts.push({ text: '+' + e.points, x, y: jy + 24 * gs, deck: true, life: 0, max: 0.7, size: Math.round(18 * Math.sqrt(gs)), color: '#ffffff' });
// miss: same jy, text e.early ? 'Too early' : 'Oops'
// render.js:348
for (const t of this.texts) { t.life += dt; if (!t.big && t.life > 0) t.y -= (t.deck ? 10 : 30) * dt; }
// render.js:637 — also clamp to the bottom
const ty = Math.min(Math.max(t.y, L.ins.top + L.hudH + t.size * 0.6), this.VH - L.ins.bottom - t.size * 0.6);
```
The tap chips (`:412-415`, alpha 0.5) sit at the same spot on floors 1–2. Draw the texts after the chips (they already are) and lower the chip alpha to `0.35 + 0.25 * beatPulse` while a deck text is alive in that lane.

---

## P2: should fix

### P2-1. Zuzu's tap never touches the drum, and the dive peaks 90 ms late
![hit](../art/qa_hit_dive.png)
- **What is wrong:** the dive is `x -= tk·0.18·zs; y += tk·0.32·zs` with a sine over 0.18 s. At its lowest point the stick tip (18,98 of 120) is still **about 50 px above the skin** (`squash_d960.png`, frames 0.05–0.11). The lowest point comes 0.09 s after the hit. The drum squashes with nothing hitting it, so the "Zuzu drums: boom!" fantasy is lost.
- **Where:** `game/js/render.js:542-543`.
- **Fix:** a fast strike and a slow recovery, deep enough for the stick to land on the skin:
```js
const tapT = z.tapT != null ? z.tapT : 9, u = clamp(tapT / 0.22, 0, 1);
const tk = tapT < 0.22 ? (u < 0.25 ? 1 - Math.pow(1 - u / 0.25, 2) : 1 - easeInOut((u - 0.25) / 0.75)) : 0;
x -= tk * zs * 0.15; y += tk * zs * 0.62;
```
The lowest point is at 0.055 s, and the stick tip lands at about `pad.y − 4`. Also squash the body on contact: `g.scale(1 + 0.08 * tk, 1 - 0.08 * tk)` after `g.rotate(ang)` at `:576`.

### P2-2. Coins freeze in mid-air when Zuzu runs out of honey
![over](../art/qa_over_frozen.png)
- **What is wrong:** in the `dead` state the world stops `songTime` (`world.js:629-630`), so every coin in flight hangs in the air through the whole 2 s nap sequence (`over_d960.png`, 0.0–1.8 s).
- **Where:** `game/js/render.js:489-503` (`drawCoins`).
- **Fix:** let them drop and fade out in the renderer:
```js
const dead = w.state === 'dead' && this._deadAt != null, dT = dead ? this.time - this._deadAt : 0;
// inside the loop, after computing [x, y]:
let al = p.alpha;
if (dead && n.state === 'live') { const k = clamp(dT / 0.6, 0, 1); if (k >= 1) continue; y += 0.5 * 1400 * dT * dT; al *= 1 - k; }
this.drawCoin(g, x, y, sun, p.rot, 1, al);
```

### P2-3. Missed coins roll through the drum logs
![miss](../art/qa_miss_roll.png)
- **What is wrong:** a missed coin bounces and rolls at `deckY`, the same line the drums stand on. Coins are drawn after the drums (`render.js:372-374`), so the rolling coin crosses the front of a drum log (Root Hollow +0.80 to +0.97 s; Rain +0.97 s).
- **Where:** `game/js/render.js:372-374` and `:489-503`.
- **Fix:** draw missed coins before the drums, so they roll behind the logs, and live coins after:
```js
// draw():
this.drawCoins(g, w, 'miss');
this.drawPads(g, w);
this.drawBongo(g, w);
this.drawCoins(g, w, 'live');
// drawCoins(g, w, which): if (which && n.state !== which) continue;
```

### P2-4. The Game Over panel hides sleepy Zuzu on landscape screens
- **What is wrong:** Zuzu naps at her lane on the right, and on 960×540, 1280×720 and 844×390 the centred panel covers her completely (`sheet_screens_*`, "over"). With no medal, the panel shows a grey "?" disc.
- **Where:** `game/css/style.css:87` (`.medal.none`); `game/index.html:66`.
- **Fix:** show sleepy Zuzu in the empty medal slot:
```css
.medal.none{background:url(../assets/default/zuzu_sleepy.svg) center 55%/86% no-repeat,#e2d3b3;box-shadow:inset 0 0 0 calc(var(--u)*.5) #d3c09a}
```

### P2-5. The approach ring is faint on the light floors
- **What is wrong:** the ring is a `#fff4b0` stroke, 3–5 px wide, at alpha ≤ 0.9. On the pink Root Hollow wall and the pale Vine Lounge wall it barely separates from the background (`sheet_floors_d960.png`, roots lane 2 and vines lane 0). For non-readers this ring is the main timing cue.
- **Where:** `game/js/render.js:452-454`.
- **Fix:** add a dark underlay stroke:
```js
g.globalAlpha = (1 - k) * 0.9;
g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU);
g.lineWidth = 6 + 2 * (1 - k); g.strokeStyle = 'rgba(60,35,20,.45)'; g.stroke();
g.lineWidth = 3 + 2 * (1 - k); g.strokeStyle = nx.n.kind === 'sun' ? '#ff9c5a' : '#fff4b0'; g.stroke();
```

### P2-6. Coins flying back to the jar look like new tosses and cross the incoming arcs
- **What is wrong:** after a catch the coin bounces up and then sails in a Bezier to the jar at the top left. It crosses Bongo's toss zone at full size (scale 1 → 0.45), so for about 0.3 s there is an extra coin flying the "wrong" way through the live arcs (`hit_d960.png`, 0.30–0.55 s).
- **Where:** `game/js/render.js:602-610`.
- **Fix:** make it look like a reward, not a target. Shrink it straight away, route it above the play box and give it a sparkle trail:
```js
const u = easeInOut((k - 0.3) / 0.7), sx = f.x0, sy = f.y0 - f.up * gs, cx = (sx + jx) / 2, cy = Math.min(jy, this.layout.top) - 90;
...
sc = 0.75 - u * 0.4;
// trail
g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5; g.fillStyle = '#ffe9a0';
g.beginPath(); g.arc(x, y, 12 * sc * gs, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over';
if (Math.random() < 0.5 && this.weather && this.weather.burst) this.weather.burst('sparkle', x, y, 1);
```

### P2-7. Banner overlaps the HUD's floor-name plate on portrait, and banner text is tiny on phones
- **What is wrong:** on 390×844 the HUD's second plate (floor name and progress, the `under` branch) runs from y ≈ 104 to 153 (logical), but the banner starts at `L.top + 10` ≈ 117, so the plate pokes out above it (`count_phoneP.png`). The banner's gravity word is 11.1 CSS px and its hint is **10.4 CSS px** on portrait (11.6 and 13.0 on phone landscape; `metrics.json → hud_*`).
- **Where:** `game/js/render.js:680-683` (under-plate), `:703` (banner y), `:708`, `:718-719` (font sizes).
- **Fix:** in `drawHud` store `this._hudBottom = under ? py - 10 * K + 36 * K : y0 - 6 + plateH;`. In `drawBanner` use `cy = Math.max(L.top + 54, (this._hudBottom || 0) + 52)`. The `_hudK` scaling for the font sizes is part of the P1-1 code.

### P2-8. Coins and Zuzu are small on phone landscape
- **What is wrong:** `gs` (game-object scale) applies only to portrait. On 844×390 the coin is **24.5 CSS px** and Zuzu is 61 CSS px (`metrics.json → hud_phoneL`). That is small for a 4–6-year-old tracking a fast heavy-gravity arc.
- **Where:** `game/js/render.js:92`.
- **Fix:** `const gs = this.gs = portrait ? (v.s < 0.9 ? 1.3 : 1) : (v.s < 0.8 ? 1.2 : 1);`. On 844×390, `padW = min(144, 0.19·1149)` = 144, and the drum spacing of 241 px still leaves gaps.

### P2-9. A gold-heavy custom wall swallows the coins
![custom](../art/qa_custom_goldwall.png)
- **What is wrong:** custom walls are blurred, desaturated only to `saturate(.75)` and washed at 35 %. My worst-case test wall (yellow and orange blocks) leaves the coins hard to find on Root Hollow.
- **Where:** `game/js/render.js:183-186`.
- **Fix:** `g.filter = 'blur(' + Math.max(2, Math.round(3 * px)) + 'px) saturate(.45) contrast(.8)';` and `g.globalAlpha = b === 3 ? 0.5 : 0.5;`. This works together with the P1-2 coin edge.

### P2-10. The Moon has 6–8 coins in the air at once, with no hint of which lands next
- **What is wrong:** with 4-beat flights at 104 BPM, about 7 coins are in the air (`arc_moon.png`). They all look the same, and only the drum rings tell you the order.
- **Where:** `game/js/render.js:424-431` (the `next` list is already computed in `drawPads`) and `:489-503`.
- **Fix:** save `this._nextIds = new Set(next.filter(Boolean).map(o => o.n.id))` in `drawPads`. In `drawCoins`, draw a coin at full size when it is in that set (or closer than one beat to landing). Draw every other coin at `scale 0.85` and `alpha * 0.7`.

---

## P3: polish

1. **Bongo has no wind-up before the toss.** On the toss instant the coin is already at his raised-hand position, but he is still in the idle pose, holding a second coin by the basket (`bongo_toss.png`, frame 0.00). Fix at `render.js:509`: `const tn = w.notes && w.notes.find(n => n.state === 'live' && n.tLaunch > this.rt(w)); const toss = b.frame === 'toss' || (tn && tn.tLaunch - this.rt(w) < 0.07);`
2. **The wing flap reads as a slow butterfly, not a buzzing bee.** `Math.sin(t * 44)` is 7 Hz, but the comment says about 22 Hz (`render.js:566`). Use `Math.sin(t * 95) * 0.6`, and draw a ghost wing at the opposite angle (`alpha 0.25`) for a motion-blur look.
3. **The nap does not end on the drum.** Zuzu sinks only 0.45·zs and stays hovering (`render.js:545`). Use `zs * 0.7` and fold the wings (`flap` at 0.1 amplitude after 1 s).
4. **Canvas text shows around the Game Over panel.** "Zuz…" (the big "Zuzu needs a nap…" text) peeks out to the left of the panel on 960×540 and 844×390, and the canvas HUD plate shows above the panel on portrait. Fix at `render.js:382-383`: `if (mode !== 'title' && mode !== 'over') {…}` and `if (mode !== 'over') this.drawTexts(g);`
5. **During a floor change the room is static and empty for about 1.2 s.** Zuzu leaves at clear + 2.4 s, and the crossfade only starts at clear + 2.6 s (`render.js:549-553`, `:315`). To sell the "lift ride", slide the old floor down while the new one fades in. In `draw()`, while `vis.t < 1`, offset `prev` by `+vis.t * VH * 0.3` and `cur` by `-(1 - vis.t) * VH * 0.3`, and start `setSeason` on `songdone + 1.6 s`.
6. **The "Picture saved on this device!" toast covers the Change Pictures heading** (`custom.png`). Fix at `style.css:271`: `#scrCustom:not(.hidden) ~ #toast{top:auto!important;bottom:calc(env(safe-area-inset-bottom,0px) + 12px)!important}`
7. **Game Over stats wrap badly on portrait.** "· Miss: 0" breaks onto its own line, and "Reached: Floor 1 · Root Hollow" touches the card edge (`sheet_screens_phoneP.png`). Add `@media (orientation:portrait){.over-body{flex-direction:column;gap:calc(var(--u)*1.2)}.scores{min-width:0;width:100%;text-align:center}}` near `style.css:81-100`.
8. **Some touch targets are under 44 px on phones.** Settings Volume −/+ is 31 px, and the Change Pictures "Whole picture / Round" toggles are 34 px (`metrics.json → panels_phone*`). Add `body.touch .set button,body.touch .slot .shape button{min-height:44px;min-width:44px}`.
9. **Settings scrolls by a few pixels at 960×540** (`panels_d960.scrSettings.scroll = true`). Trim the row padding, or set `max-height:calc(100vh - 24px)` with no scroll.
10. **DESIGN mismatch:** DESIGN §2 says Zuzu hovers *above-left* of her drum, but `render.js:532` puts her above-*right* (`px + padW*0.5`). The code's choice is the better one because it keeps the incoming arc clear. Update DESIGN §2 rather than the code.

## Checked and fine
- All six screens fit at all four sizes, with no buttons off screen. HUD text is ≥ 13.9 CSS px everywhere, and the score is ≥ 26.5 CSS px.
- Arc apexes clear the HUD on every floor (lowest clearance: 23 px on the Moon). The arcs visibly change character per floor (low and snappy on Rain Deck, lofty on Vine Lounge and Moon).
- The miss bounce and roll feel physical, and the bounces scale with floor gravity. Zuzu's lane zip (~0.12 s, slight lean and overshoot) feels right.
- The sun coin is distinguishable without colour (ring plus sun face). In greyscale and the deuteranopia/tritanopia simulations, "Perfect!" and "Good" read by their words.
- Custom hero, coin and Bongo pictures render at sensible sizes, with wings still flapping behind a custom Zuzu.
