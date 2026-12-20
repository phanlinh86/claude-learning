# Functional QA: Mochi's Snowy Kitchen (2026-12-20)

This QA only reported. I changed no code in `game/` or `app/`. I edited test files only: `tests/e2e/functional.js` and `tests/e2e/extra_qa.js`, plus a new suite `tests/e2e/kitchen_qa.js`.

## Results

| Suite | Before (castle-era tests) | After test update | Remaining failures |
|---|---|---|---|
| `node tests/unit/run.js` | 33/33 | 33/33 | none |
| `node tests/e2e/smoke.js` | clean, no console errors | clean | none |
| `node tests/e2e/functional.js` | 405 pass / 11 fail | **418 pass / 1 fail** | P2-1 ("Lantern glow!" found by the new theme check) |
| `node tests/e2e/extra_qa.js` | 62 pass / 1 fail | **63 / 63** | none |
| `node shared/daily-mobile/test_extras.js projects/daily-game/frog-kitchen-flip` | EXTRAS PASSED (28 PASS) | same | none |
| `node tests/e2e/kitchen_qa.js` (new) | n/a | **26 pass / 5 fail** | P2-1, P2-2, P3-1 (×3) |

### What I changed in the old tests (only assumptions that the re-theme changed on purpose)
- **static**: `headlamp` is no longer a banned word. It is now Mochi's own word. The How to Play check now looks for Puffy the steam cloud, snowflakes, snow jar, pantry door and "Breakfast → Baking Time → Teatime → Midnight Snack". I added a **static theme check**: it scans the visible HTML text and attributes, and every word-like string literal in ui/main/render/extras/manifest, for castle words.
- **rules**: the firefly check ("banks ≤ 0.35 rad, faces both ways") is replaced with a snowflake check. It checks that the flake moves, spins **continuously in one direction** at 0.5–1.9 rad/s, never jumps, keeps `face` at +1, and that `drawLeaves` never calls `ctx.scale` with a negative x (no mirroring).
- **light**: the limits now come from DESIGN §5.1.4: noon 1.0, sunset 0.80→0.70, night 0.62→0.52. The night darkness floor changed from 0.35 to 0.3, because the night is lighter now (0.52 light gives 0.456 alpha). The upper cap (≥ 45 % light) is unchanged.
- **over**: the stats line now expects Snowflakes, Best jar, Times of day: 1 and "Reached: Noon · Baking Time". It also checks that Firefl, Lantern and Chapter do *not* appear.
- **pictures**: the slot names are now Mochi, Snowflake, Dawn · Breakfast, Noon · Baking Time, Sunset · Teatime, Night · Midnight Snack. The custom-snowflake halo must be the one custom tint (lilac `LEAF_RGB[1]`) rather than gold.
- **layout**: the test now waits for the entry animations to finish before measuring. The `pop` keyframe overshoots to scale 1.03, and a full-width title could be measured 2 px too wide on a busy machine (the failure at ipad_port 768×1024 was flaky; a re-run passed 183/183).
- **extra_qa speed16 `?level=2`**: the darkness must now match the level's own light (`≥ (1−light)·0.95 − 0.02`). The old fixed `> 0.2` was based on the castle's dusk at 0.74.
- Castle names in check *labels* were renamed (Firefly → Snowflake, Courtyard Hall → Dawn · Breakfast, …). No check logic changed in that step.

### What the new `kitchen_qa.js` covers
- **sTheme**: scans the DOM text, titles and alt text on every screen. It also records every `fillText`/`strokeText` during a ×16 bot run through all 4 times of day, with forced ×2…×6 tiers, a bump, a fall with rescue, game over and the Score Card. It checks for zero console errors.
- **sLights**: under-shelf lights in a shelf gap versus under a shelf, checking both the sprite and the glow.
- **sSink**: in every time of day the floor gap is drawn as a dark basin with lighter steel sides.
- **sIcon**: the title icon is clipped round (`clip-path: circle`, and the box corner shows the background) at 1280×720 and at 390×844 touch.
- **sDoubles**: double-click Play, double tap on Restart, Play Again during the restart lock, double-click Play Again after the lock.
- **sStorage**: only `fkf:` keys exist, and a run with `?seed/?speed/?level/?diff` saves no best score and no flags.

Items in the brief that the existing suites already cover (all PASS):
- custom pictures through `setInputFiles` (generated PNGs), a text file, a broken PNG, a 6000×4000 photo, full storage, Reset all
- settings persistence and volume
- best score per difficulty, and test flags never saved
- layouts at 844×390@3, 390×844@3, 1024×768@2, 1366×1024@2 (plus 768×1024 and 1024×1366) with `hasTouch`/`isMobile`: no panel overflow, HUD inside the simulated safe area, buttons ≥ 44 px
- a ×16 bot through 4 levels plus a 19-minute long run with zero console errors
- pause on Esc, P, blur and visibilitychange
- the 0.7 s restart lock

---

## Issues

### P2-1: The combo callout still says "Lantern glow!"
- **Repro:** catch 4 snowflakes (×2). The canvas shows "×2 Lantern glow!". Found by `functional.js` (static/theme) and `kitchen_qa.js` (theme canvas: "×2…×5 Lantern glow!").
- **Where:** `game/js/render.js:381`
- **Also:** the tier ring at `render.js:382` is warm amber `#ffb43a`. DESIGN §7 asks for an icy frost ring, matching the `ember` frost burst it comes with.
- **Fix:**
```js
// render.js:381-382
this.say('×' + e.mult + (e.mult >= 6 ? ' Super snowy!' : ' Scoop of snow!'), null, null, '#e6f6ff', 24, 'combo');
if (h) this.ring(L.heroX, h.y, '#9fe2ff', 0.55, 70 * u, 5);
```

### P2-2: Under-shelf lights over a shelf gap draw no lamp but still glow and cut the darkness
- **Repro:** at night (or `?level=3`), find a light whose `x` falls in a shelf gap. Lamps come from their own RNG stream and are placed without looking at the track; about 1 in 54 lands in a gap. `drawLamps` skips the sprite (`_onRail`), but `drawDarkness` still cuts a 1.3 u hole and adds a warm halo there. The result is a glowing spot in mid-air with no lamp. In `kitchen_qa` the darkness alpha at the gap lamp is 0.004, against 0.361 at an empty spot of the same gap.
- **Where:** `game/js/render.js:288` (cut) and `render.js:310` (glow). Compare with `render.js:657-660` (sprite).
- **Fix:** apply the same filter in both loops:
```js
// render.js:288
for (const l of w.lamps) { const p = this._lampXY(l, L); if (this._onRail(w, p.x)) cut(sx(p.x), p.y, 1.3 * u, this.lampK); }
// render.js:310
for (const l of w.lamps) { const p = this._lampXY(l, L); if (this._onRail(w, p.x)) glow(warm, sx(p.x), p.y, 0.95 * u, 0.42 * this.lampK * dk); }
```

### P3-1: A double tap on Play, Restart or Play Again makes Mochi flip at the very start of the run
- **Repro:** double-click (desktop) or double-tap (iPhone at 844×390) on **Play**, **Restart** or **Play Again** after the lock. Exactly one run starts, which is correct. But the second tap lands on the stage, which is already in `playing` mode, so Mochi flips straight away (`stats.flips === 1`). A small child double-tapping Play starts upside-down. There are 3 failing `kitchen_qa` doubles checks.
- **Where:** `game/js/main.js:81-99` (`startGame`) and `main.js:200-204` (stage `pointerdown`).
- **Fix:** ignore stage taps for 300 ms after a start. While you are there, also guard `canRestart` with the mode:
```js
// main.js startGame(), next to this.deadT = -1 (line 97)
this._inputAfter = performance.now() + 300;
// main.js:202
if (this.mode !== 'playing' || e.button === 2 || performance.now() < (this._inputAfter || 0)) return;
// main.js:118
canRestart() { return this.mode === 'over' && performance.now() - this.overAt > 700 && !this.scoreCardOpen(); },
```

### P3-2: The HUD level panel says the time of day twice ("Night · Midnight Snack … Night")
- **Repro:** start any level and look at the top-centre panel. Since the re-theme, `FLOOR_LABEL` already starts with the time ("Night · Midnight Snack"), and the right-hand label repeats it ("Night"). After the first loop it says "Round 2", while the banner says "Day 2" and Game Over says "(day 2)". Visible in `tests/out/kitchen_sink.png`.
- **Where:** `game/js/render.js:1057`
- **Fix:**
```js
const tl = w.loop ? 'Day ' + (w.loop + 1) : '';
// and only draw it when tl is not empty (render.js:1063):
if (showT && tl) this._text(g, tl, zx + cw - 14, zy + 18, 12 * K, '#e8ecff', 'right', '800');
```

### P3-3: The sink has no tap, and at night it barely stands out from the cupboards
- DESIGN §4.2 says the floor gap is "a dark basin with the cupboard colour and a little tap". The renderer draws the basin, steel sides, rim and water shine, but no tap. At night the basin (≈[21,25,48]) is close to the cupboard colour (≈[40,46,75]), so the steel rims are the only cue. The beacons do help.
- **Where:** `game/js/render.js:563-569`
- **Fix:** draw a small tap on the back edge of the right rim, plus a lighter inner rim line so the basin reads at night:
```js
// after the rim fillRects (render.js:567)
const tx = g1 - sw - 0.18 * u, ty = L.floorY - 0.32 * u;
g.fillStyle = '#c9d3dc'; g.strokeStyle = shade(P.sink, -0.5); g.lineWidth = 0.025 * u;
g.beginPath(); g.rect(tx, ty, 0.06 * u, 0.32 * u); g.rect(tx - 0.16 * u, ty, 0.22 * u, 0.06 * u); g.fill(); g.stroke();
g.fillStyle = 'rgba(200,225,240,.35)'; g.fillRect(g0 + sw, L.floorY + 0.02 * u, g1 - g0 - 2 * sw, 0.03 * u);
```

### P3-4: Stale castle wording in comments and docs (nobody playing sees it)
- `game/js/render.js:4-5, 797, 800, 1082-1083, 1106`: "firefly lantern", "Boo the little ghost", "nose flame". `game/js/audio.js:2-7`: "firefly pling", "dragon rawr-hiccup", "Boo's oooo~", "Courtyard / Gallery / Library / Tower" music. The actual sounds were already re-themed (ribbit, splish, fwoo~).
- `CLAUDE.md` (project) still describes the haunted castle, the baby dragon, fireflies, chapters, "Boo" and the 2026-12-05 status and test counts.
- `docs/DESIGN.md` has two copies of §5.1.3, §5.1.4, §5.2–§7. The first copy is the castle text: "Fireflies", Boo, candle sconces, a "procedural dragon ring" slot, and "Chapter 2 · The Portrait Gallery" banners. It also says `window.SF` at §5. This conflicts with the kitchen copy below it and will mislead the next agent.
- **Fix:** rewrite those header comments. Update the project `CLAUDE.md` Goal, Status, internal-names list and Rules (kitchen, frog, snowflakes, snow jar, times of day, Puffy). Delete the castle duplicates in DESIGN.md (the first §5.1.3 through §7 block and the §10 castle notes) and fix `window.SF` → `window.MK`.

### Checked and OK
- **Snowflake spin:** `rot` is continuous and unwrapped, about 0.5–1.2 rad/s, one direction per flake, `face` always 1. `drawLeaves` never mirrors.
- **Under-shelf lamp sprites:** drawn only under shelves.
- **Title icon:** clipped round (`clip-path: circle(47%)`, `border-radius: 50%`).
- **Storage:** only `fkf:` keys. Test flags are never saved, and best is saved per difficulty.
- **Change Pictures:** the 6 slot names are right. Custom images, bad files, huge images, full storage and reset all work.
- **Layouts:** at all 4 requested mobile sizes and DPRs, no panel overflow and the HUD is inside the safe area.
- **Long runs:** ×16 through 4 levels and a 19-minute long run, with zero console errors.
- **Pause and restart:** pause on blur and visibilitychange, and the restart lock, work.
- **app/main.go:** the names are right (MochisSnowyKitchen, port 47698, which no other daily game uses, window title, mutex). There are no castle leftovers.
- **Visible strings:** `index.html`, `ui.js` (medal hint "Finish a time of day for a medal"), the extras Score Card and the manifest have no castle words.
