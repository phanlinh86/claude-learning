# Zuzu's Treehouse Beat — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace: **`window.JB`**. Classic `<script>` files, no build step. Storage prefix `bjb:`. Windows port 47634.
Scaffold: forked from `projects/daily-game/panda-dino-drums` (storage, assets, audio clock, ui, main, render, mobile layer, Go wrapper, tests) and renamed `DD → JB`. **Removed:** Pip the helper, hopping rails, the time→x highway. **New:** Bongo tosses coins in **gravity arcs** onto **three leaf drums**; gravity changes per floor (the twist).

## 1. Lessons from rhythm-tap games (keep / change)
| Classic rhythm tap (lane highways, taiko drums) | Zuzu's Treehouse Beat |
|---|---|
| Notes scroll to a hit line | **Change:** coins are tossed by Bongo on a beat and fly a real parabola onto a drum, landing exactly on a later beat. Two cues: the toss happens on the beat ("toss … boom") and a ring shrinks on the target drum |
| 4–7 lanes | **3 drums** (left / middle / right), laid out left→right so the arc length tells you which drum; **Easy = one button** |
| Fixed charts | Keep the generated seeded charts on the beat; each catch plays the next melody note |
| Health bar | **Buzz meter** = Zuzu's honey jar; empty = "Zuzu needs a nap" |
| Combo counter | Keep ×2/×3/×4 every 10 in a row |
| Same feel all song long | **Gravity per floor**: normal / floaty / heavy / very floaty change the arc height and flight time (whole beats), so each floor feels new |
| Spamming beats the chart | Keep the early-miss anti-spam and the wrong-drum miss |

## 2. Screen & coordinates
- Logical canvas `VW × VH` (§8; desktop default **960 × 540**). y down; px; seconds.
- **The world is screen-independent**: it works in the **play box P**, a normalised space `x ∈ [0,1]` (left→right) and `y ∈ [0,1]` (top→bottom). The renderer maps P onto a screen rectangle `L.box = {x, y, w, h}` (landscape: x from 0.03·VW to 0.97·VW, y from HUD bottom + 8 to deck line; portrait: full width, height ≤ 1.15·width, sitting on the deck). Parabolas stay parabolas under this affine map.
- **`JB.GEOM`** (world.js, read by everybody):
  - `launch = {x: 0.13, y: 0.40}` — Bongo's toss hand (coins start here).
  - `pads = [{x: 0.42, y: 0.84}, {x: 0.63, y: 0.84}, {x: 0.84, y: 0.84}]` — landing point = centre of each drum's top skin.
  - `padHalfW = 0.075` (half-width of a drum skin in P x), `deckY = 0.97` (deck surface for missed-coin bounces), `top = 0.02` (arcs must never go above this).
  - `zuzuY = 0.62` — Zuzu's hover height when idle (she hovers above-RIGHT of the drum of her lane, away from the incoming arcs, so the coin path stays visible).
- Draw order: wall → window with jungle view → vines + wall decor → deck → Bongo's branch + Bongo → drums (with approach rings) → coins in flight → Zuzu → front particles → fx → HUD.
- Overlays never cover the drums, Zuzu or the coin arcs' last third: judgement words above the drum, banners in the top third over the left half.
- Input mapping (touch / mouse): the tap's x in P → nearest drum (boundaries midway between drum centres; everything left of drum 0's boundary is drum 0). Renderer exposes `laneAtX(screenX)`.

## 3. Art style guide (ALL art agents)
Original hand-written SVG only (web search for inspiration only; never copy or trace; no known characters, brands or mascots). Flat cartoon, rounded shapes, big friendly eyes, one-step cel shading + one highlight, outline ≈ 3 px (viewBox units) in a dark tone of the fill (never pure black), saturated but soft palette; kid-friendly: no stinger shown on Zuzu, no teeth, nothing scary. No `<text>`, fonts, scripts, external refs or images. `width`/`height` = viewBox. Transparent background unless stated.
**View:** side view, slightly from the front. Bongo faces **right** (towards the drums). Zuzu faces **left** (towards Bongo and the incoming coins).

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Characters & items (character artist)
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `zuzu_idle.svg`, `zuzu_tap.svg`, `zuzu_happy.svg`, `zuzu_sleepy.svg` | 0 0 120 120 | 84 × 84 | Zuzu the bee (round fuzzy body, warm yellow `#ffcf3a`-ish with 2 soft chocolate stripes, big shiny eyes, rosy cheeks, two curly antennae with ball tips, tiny legs; **no wings in these files**; holds a little twig drumstick). Faces left. **Body centre (60, 64)**, wing hinge at **(66, 40)**. Body geometry identical across frames; only face/arm/stick change. tap = stick swung down-left to ~(18, 98), eager face; happy = ^^ eyes, open smile, stick up; sleepy = droopy half-closed eyes, small "o" yawn, antennae drooping (cute). |
| `zuzu_wing.svg` | 0 0 64 48 | 45 × 34 | one translucent pale-blue wing (fill-opacity ≈ 0.6 with a white highlight vein). **Hinge at (8, 40)**, the wing extends up-right. Code draws it twice (back wing darker) and flaps it by rotating ±35° around the hinge. |
| `bongo_idle.svg`, `bongo_toss.svg` | 0 0 160 160 | 128 × 128 | Bongo, a friendly little monkey (warm caramel-brown fur, cream face and belly, round ears, big eyes, curly tail, a tiny leaf hat), sitting on a branch, a woven coin basket in his lap. Faces right. **Seat line y = 150** (sits on the branch top), body centre (78, 92). idle = holding a coin near the basket, bobbing; toss = one arm flung up-right, open hand at **(132, 30)** (the toss point — matches `GEOM.launch`), cheerful "hup!" face. Same body geometry in both. |
| `coin.svg` | 0 0 64 64 | 34 × 34 | chunky gold coin, front view, embossed leaf, thick rim, big highlight; centre (32, 32). Code spins it by scaling x with |cos|. |
| `coin_sun.svg` | 0 0 64 64 | 40 × 40 | rare **sun coin**: rose-gold/orange with an embossed smiling-sun pattern and a sparkle. |
| `pad.svg` | 0 0 160 96 | 120 × 72 | leaf drum: a short hollow log drum with a big green leaf stretched over the top, seen slightly from above; **skin ellipse centre (80, 28), rx 66, ry 18**; log body below to y≈92; a little vine lashing. Skin lighter in the middle so the coin reads on it. |
| `pad_glow.svg` | 0 0 160 96 | same | a soft yellow glow ellipse matching the skin (drawn additively when a drum is hit / is the target). |
| `jar.svg` | 0 0 64 64 | 40 | HUD: a honey jar with a bee-stripe ribbon (buzz meter icon). |
| `grav_floaty.svg`, `grav_normal.svg`, `grav_heavy.svg` | 0 0 48 48 | 30 | HUD gravity badges: a white feather, a green leaf, a grey river pebble. |
| `tap_chip.svg` | 0 0 64 64 | 52 | touch hint chip: rounded leaf-green button with a pointing finger tapping down. |
| `icon.svg` | 0 0 256 256 | app icon | Zuzu tapping a leaf drum with a coin arcing above, on a round jungle-green badge; opaque full-bleed background allowed; readable at 32 px. |

### 4.2 Treehouse floors (environment artist)
Per floor: `levels/<roots|vines|rain|moon>/`
| File | viewBox | Use |
|---|---|---|
| `wallpaper.svg` | 0 0 256 256 | **opaque**, seamless in **x and y**; low-contrast inside wall: roots = warm bark planks; vines = woven reed mats (soft green-tan); rain = rain-darkened teak planks (bluish); moon = deep indigo planks with tiny star knots. Calm. |
| `window.svg` | 0 0 320 260 | big round-topped window onto the jungle: opaque inside, transparent outside; carved wood frame with leaves. View: roots = morning, giant buttress roots, ferns, sunbeams; vines = mid-canopy, hanging vines and orchids, a far waterfall; rain = canopy in soft rain, grey-green sky, big leaves dripping, a faint rainbow; moon = night canopy, big friendly full moon, stars. |
| `floor.svg` | 0 0 512 192 | **opaque**, horizontally tileable deck (planks seen from the front/above), top edge at y = 0; tinted per floor (rain = wet sheen, moon = bluish). |

Shared props in `room/`:
| File | viewBox | Use |
|---|---|---|
| `branch.svg` | 0 0 240 90 | transparent: the thick branch Bongo sits on, coming in from the left edge (x=0 is cut off flat), **top surface y = 30 from x 0..200**, a few leaves. |
| `vine.svg` | 0 0 64 256 | transparent, **vertically tileable** hanging vine with leaves (centre x = 32). |
| `lift.svg` | 0 0 120 60 | the vine lift: a woven basket platform with rope loops at x 16 and 104 (rope tops y = 2). Zuzu rides it up at floor change. |
| `decor_0.svg` … `decor_5.svg` | 0 0 160 160 | transparent props, base at y≈150: potted fern, stack of coconut cups, bamboo wind chime, round lantern gourd, a sleeping sloth plush, a little hand drum. Placed on the deck edges and wall margins (never inside the play box between the branch and the drums). |
| `lantern.svg` | 0 0 96 96 | a hanging firefly lantern (glows on Moon Lookout). |

Palette rule: walls low-contrast and NOT yellow/gold (coins and Zuzu are yellow); drums green with a light skin; Bongo warm brown.

### 4.3 Particles — `particles/` (viewBox 0 0 32 32, centred, transparent edges)
`mote.svg` (warm pollen speck), `leaf.svg` (small green leaf), `butterfly.svg` (white so code tints; one shape, code flaps by scaling x), `drop.svg` (raindrop, pale blue, pointing down), `splash.svg` (tiny crown splash), `firefly.svg` (yellow-green glow dot), `star.svg`, `sparkle.svg`, `note.svg` (music note, ink-blue), `confetti.svg` (white rectangle, code tints).

## 5. Code architecture (`game/js/`)
`rng.js` `world.js` `weather.js` `bot.js` **[mechanics]** · `storage.js` `assets.js` `audio.js` `render.js` `ui.js` `main.js` **[integration]**

### 5.1 `JB.World` (headless, deterministic for seed + inputs, fixed sub-steps ≤ 1/120 s)
```js
JB.CONFIG = { ... }                  // all tunables with units + rationale comments
JB.DIFFICULTY = { easy:{...oneButton:true}, normal:{...}, hard:{...} }
JB.GEOM = { launch, pads[3], padHalfW, deckY, top, zuzuY }     // §2
JB.LEVELS = [
  {key:'roots', name:'Root Hollow',  floor:1, bpm:84,  gravKind:'normal', grav:…, flightBeats:2},
  {key:'vines', name:'Vine Lounge',  floor:2, bpm:92,  gravKind:'floaty', grav:…, flightBeats:3},
  {key:'rain',  name:'Rain Deck',    floor:3, bpm:100, gravKind:'heavy',  grav:…, flightBeats:…},
  {key:'moon',  name:'Moon Lookout', floor:4, bpm:104, gravKind:'floaty', grav:…, flightBeats:…}]   // grav in P-heights/s²
const w = new JB.World({ seed, config });
w.reset(); w.startLevel(i);   // tod = i % 4, lap = floor(i / 4); later laps a bit faster
w.tap(lane);                  // 0 | 1 | 2 | -1 ("any"); with cfg.oneButton every tap is −1
w.update(dt); w.drainEvents();
w.state      // 'ready' (4-beat count-in) | 'playing' | 'cleared' (~2.6 s) | 'dead'
w.level, w.tod, w.lap, w.bpm, w.beatLen, w.songTime, w.beat, w.songLen, w.progress
w.grav, w.gravKind, w.flight /*s = flightBeats·beatLen*/
w.notes [{ id, lane, time /*landing*/, tLaunch, beat, kind /*'coin'|'sun'*/, pitch /*0..7*/, chord /*bool*/,
           state /*'live'|'hit'|'miss'*/, judge /*'perfect'|'good'|null*/, err, tDone,
           x0, y0, vx, vy /*launch velocity in P/s*/ }]
w.notePos(note, t) → { x, y, rot, alpha, vis }   // P units. live: the flight parabola (pre-launch: vis false);
                                                  // miss: bonk off the drum rim + bounces on deckY + roll, fading;
                                                  // hit: vis false (renderer draws its own "fly to the jar" fx)
w.zuzu  { lane, pos /*eased float 0..2*/, frame /*'idle'|'tap'|'happy'|'sleepy'*/, tapT, happy, sleepy }   // _ppos for interpolation
w.bongo { frame /*'idle'|'toss'*/, tossT /*s since last toss*/ }
w.groove /*0..1 buzz meter*/, w.combo, w.maxCombo, w.mult, w.score
w.stats { perfect, good, miss, early, sun, chords, taps }
```
Events: `start`, `level {level, tod, name, bpm, lap, gravKind, grav, flightBeats}`, `count {n}` (3,2,1 then 0 = "Go!"), `beat {beat, bar, down}`, `toss {id, lane, kind}` (at tLaunch), `tap {lane}`, `hit {id, lane, judge, err, points, kind, pitch, combo, mult, vx, vy /*coin velocity at landing, P/s*/}`, `miss {id, lane, kind, early}`, `empty {lane}`, `multup {mult}`, `combobreak {combo}`, `groovelow`, `songdone`, `cleared {bonus, level}`, `dead {score}`.

Rules / feel:
- **Physics (the twist)**: a coin's flight is a true parabola in P: `x(t) = x0 + vx·τ`, `y(t) = y0 + vy·τ + ½·grav·τ²`, τ = t − tLaunch, from `GEOM.launch` to `GEOM.pads[lane]`, flight time `flightBeats · beatLen` (whole beats → toss and landing are both on the beat grid). `vy = (Δy − ½·grav·T²)/T`. Choose `grav`/`flightBeats` per floor so the apex is in [`top`, 0.30] and flight ≥ 0.75 s at any lap speed (re-solve or clamp for later laps, documented). The floaty floors should *feel* slow and lofty, heavy should feel snappy and low. Coins spin slowly (rot ∝ vx).
- **Miss bounce**: at landing a missed coin bonks off the rim: reflect vy with restitution ~0.45, add a small random sideways kick (seeded), fall under the floor's gravity to `deckY`, bounce 1–2 more times, roll, fade within ~1.2 s.
- **Chart**: seeded 1-bar patterns on the beat grid (quarters, later some eighth pairs); `minGap` per drum; sparse first 2 bars of floor 1; ramp; ~5 % sun coins; **chords** (two coins landing together on different drums) only from floor 3 on Normal and floor 2 on Hard, never on Easy. Consecutive notes switch drums often but not wildly on floor 1 (mostly neighbours).
- **Judging**: windows perfect / good / early (s): normal 0.075 / 0.17 / 0.34, easy 0.10 / 0.22 / 0.34, hard 0.055 / 0.09 / 0.28; the early-miss anti-spam and the wrong-drum miss rule kept from the fork. Easy accepts any tap and any letter/digit key.
- **Buzz meter (groove)**: start 0.6; perfect +0.035, good +0.02, miss −`missCost` (normal 0.08, ×0.5 on floor 1; easy 0.04; hard 0.13). Normal floor 1: an empty tap costs `emptyCost` 0.02. Easy: never below 0.05 on floor 1. 0 → `dead` (once).
- Combo: +1 per catch; every `comboStep` (10) mult +1 up to 4; a miss resets (`combobreak` if ≥ 5).
- Score: perfect 100 × mult, good 50 × mult, sun ×3. Song end → `songdone`, 'cleared' (bonus = round(groove × 1000) × lapFactor), auto-advance after ~2.6 s.
- **Zuzu**: `lane` = lane of the last tap (Easy: the lane of the note it judged); `pos` eased with a slight overshoot (critically-damped-ish spring, ~0.12 s), frames: tap for 0.18 s after a tap, happy after a perfect streak / clear, sleepy when dead.
- **Bongo**: `toss` frame for 0.25 s after each `toss` event.
- Floor 1 on Normal very winnable for a 6-year-old; Easy floor 1 cannot be lost.

### 5.2 `JB.Weather` — `new JB.Weather({width,height,seed})`, `setLevel(tod,{instant})`, `resize(w,h)`, `update(dt,{beat,grav})`, `pulse()`, `burst(sprite,x,y,n,opts)`, `particles[] {sprite,x,y,size,rot,flipX,alpha,layer /*'back'|'front'*/,color?,sx?}`, `ambient {tint, glow}`. Roots: warm pollen motes in sunbeams + a few leaves tumbling (pendulum + rotation); Vines: butterflies (flapping sx, wandering curved paths) + motes; Rain: raindrops in two depth layers falling under (screen) gravity with a slight wind lean, tiny splashes at the deck line (deck line = `deckY` given by `resize(w,h,{deckY})` in screen px, default 0.9·h); Moon: blinking fireflies + twinkling stars in the back. Bounded counts (< 160). Any canvas size (portrait up to 720×1600).

### 5.3 `JB.Bot` — `new JB.Bot(world,{skill,seed})`, `step(dt)`, `stats`: taps the right drum near each landing with skill-dependent timing error; skill 1 almost never misses; used for title demo and high-speed tests.

### 5.4 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`; `window.JB.debug` → `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i) }`.

## 6. Customisation slots
`hero` (Zuzu, all frames; code still flaps the default wings behind a custom picture; procedural bob/lean/squash), `coin` (gold & sun; sun gets a rainbow ring), `helper` slot (key kept from the fork) = **Bongo** (both frames; procedural toss lean), `bg_roots|bg_vines|bg_rain|bg_moon` (replaces the wall, drawn as cover; window, deck and drums still on top).

## 7. Audio (rhythm critical)
- Audio clock is the master clock when running.
- Backing band per floor: roots = soft log drums + plucked bass; vines = airy marimba chords + shakers (dreamy); rain = brisk hand drums + bright kalimba; moon = warm night groove with soft bells. Count-in = 3 woodblock clicks + "go" chime. **Toss** = a soft "whoop" (rising, short, quiet); catch = marimba note at `pitch` + a deep leaf-drum "boom"; miss = soft "bonk" + small tinkles as it bounces; floor change = lift "whee" + gravity chime (low for heavy, high for floaty).
- Settings: **Timing offset** (−150…+150 ms).

## 8. Mobile (iPhone / iPad) — platform layer unchanged from the fork (`shared/daily-mobile/apply.py`)
- Logical size: landscape ≥ 16:9 → 540 tall, width up to 1280; other landscape → 960 wide, height up to 960; portrait → 560 wide (720 when aspect ≥ 0.6), height up to 1600.
- Pointer Events; drum by column (`laneAtX`), multi-touch ok (chords); UI buttons fire on touch `pointerup`; ghost click swallowed; tap chips under the drums on touch for the first 2 floors.
- iOS audio unlock, `visibilitychange` pause + suspend, kid-proofing, home-screen manifest + 180/192/512 icons.
