# Pim's Leaf Factory — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace: **`window.PB`**. Classic `<script>` files, no build step. Storage prefix `pfb:`. Windows port 47641.
Scaffold: forked from `projects/daily-game/bee-jungle-beat` (storage, assets, audio clock, judging, chart generator, ui, main, render, mobile layer, Go wrapper, tests) and renamed `JB → PB`, Zuzu → **Pim**, Bongo → **Bolt**, coin → **leaf**, sun coin → **golden leaf** (`kind: 'gold'`). **Removed:** gravity arcs and the per-floor gravity twist. **New:** leaves fall from the top-centre press with air drag and a beat-locked pendulum sway; Pim grows bigger (the twist); levels are times of day.

## 1. Lessons from rhythm-tap games (keep / change)
| Classic rhythm tap | Pim's Leaf Factory |
|---|---|
| Notes scroll to a hit line | **Change:** a leaf pops out of Bolt's press on a beat and flutters down onto a pad, landing exactly on a later beat. Three cues: the puff on the beat, the sway crossing its centre on every beat ("tick … tock … boing"), and a ring shrinking on the target pad |
| 4–7 lanes | **3 pads**, left / middle / right. **Easy = one button** |
| Health bar | **Spark meter** (a friendly battery); empty = "the factory takes a nap" |
| Combo multiplier as a number | **Pim's size is the multiplier** ×1…×4: he grows every 4 / 8 / 10 in a row (Easy / Normal / Hard) and shrinks only ONE size on a miss (Easy: on the 2nd miss in a row) |
| Same feel all song | Times of day: light, particles, sway width, fall time and music change per shift |
| Spamming beats the chart | Keep early-miss anti-spam and the wrong-pad miss |

## 2. Screen & coordinates
- Logical canvas `VW × VH` (desktop default 960 × 540), y down, px, s.
- World works in the **play box P** (`x, y ∈ [0,1]`, y down), mapped affinely by the renderer onto `L.box`.
- **`PB.GEOM`** (world.js):
  - `launch = {x: 0.50, y: 0.12}` — the mouth of Bolt's chute (leaves start here).
  - `pads = [{x: 0.22, y: 0.84}, {x: 0.50, y: 0.84}, {x: 0.78, y: 0.84}]` — leaf landing point = centre of each pad's top.
  - `padHalfW = 0.08`, `deckY = 0.97` (factory floor, where missed leaves come to rest), `top = 0.02`.
  - `pimDx = 0.095` — Pim stands on the floor to the RIGHT of the pad of his lane (pad.x + pimDx), feet on `deckY`; he leans left and bonks the pad with a flipper.
- Draw order: wall → windows (sky by time of day) → pipes + wall decor → floor → beam + Bolt's press → pads (with approach rings) → leaves → Pim → front particles → fx → HUD.
- Overlays never cover the pads, Pim or the leaves' last third.
- Touch/mouse: tap x → nearest pad column (`laneAtX`).

## 3. Art style guide (ALL art agents)
Original hand-written SVG only (web search for inspiration only; never copy or trace; no known characters, brands, logos or mascots). Flat cartoon, rounded shapes, big friendly eyes, one-step cel shading + one highlight, outline ≈ 3 px (viewBox units) in a dark tone of the fill (never pure black), saturated but soft palette. Kid-friendly: robots are round and smiley, no sharp claws, no teeth, nothing scary, no fire. No `<text>`, fonts, scripts, external refs or images. `width`/`height` = viewBox. Transparent background unless stated.
**Palette rule:** walls and floor low-contrast cool greys / teal / soft blue, **never green or copper-orange** (the leaves are mint-green tin with copper veins, the golden leaf is gold); Pim is navy-blue + white + orange feet; pads are cherry-red/coral tops on a steel base so leaves read on them.

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Characters & items (character artist)
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `pim_idle.svg`, `pim_tap.svg`, `pim_happy.svg`, `pim_sleepy.svg` | 0 0 120 120 | 84 × 84 at size 1 (code scales 1.0 → 1.45) | Pim the little penguin: round body, navy-blue back `#2e4a7a`-ish, big white belly, orange beak and feet, rosy cheeks, big shiny eyes, a tiny yellow hard-hat with a round lamp. **No flippers in these files** (separate sprite). Faces **left** (towards the pad). **Feet line y = 114**, body centre (60, 66), flipper shoulder at **(44, 58)**. Body geometry identical across frames; only face/hat-lamp change. tap = eager face, eyes wide, beak open "ha!"; happy = ^^ eyes, big smile, lamp lit; sleepy = half-closed droopy eyes, small "o" yawn, hat tilted (cute). |
| `pim_flipper.svg` | 0 0 64 48 | 45 × 34 at size 1 | one navy flipper with a lighter inner edge. **Hinge at (8, 10)**, extends down-left in its rest pose (towards x small, y large). Code draws it at the shoulder and rotates it (−80° raised … +20° bonk) around the hinge; a back flipper is drawn darker. |
| `bolt_idle.svg`, `bolt_puff.svg` | 0 0 200 160 | 150 × 120 | Bolt the leaf-press robot: a rounded boxy machine body hanging from the top (mount bar across the top, y 0..14), a friendly screen face with two round LED eyes and a smile, little side gauges, two small arms, and a **chute/funnel at the bottom centre whose mouth is at (100, 152)** (= `GEOM.launch`). Colours: warm cream/teal-grey body, sky-blue screen. idle = calm smile, a leaf peeking in the funnel; puff = eyes ^^, cheeks pink, funnel squashed a little wider, two small puff curls at the mouth, arms up. Same machine geometry in both. |
| `leaf.svg` | 0 0 64 64 | 36 × 36 | shiny tin leaf: mint/spring-green `#5fd08a`-ish body with a copper midrib and veins, thick outline, big highlight, a tiny stem. Points up-right at rest, centre (32, 32). Code rotates it. |
| `leaf_gold.svg` | 0 0 64 64 | 42 × 42 | the rare **golden leaf**: gold with a sparkle and a little star in the middle. |
| `pad.svg` | 0 0 160 96 | 120 × 72 | springy drum pad: a round coral/cherry-red rubber top seen slightly from above, **top ellipse centre (80, 28), rx 66, ry 18**, a steel spring/bellows below to y≈92 on a riveted base. Top lighter in the middle so the leaf reads on it. |
| `pad_glow.svg` | 0 0 160 96 | same | soft warm-white glow ellipse matching the top (drawn additively). |
| `battery.svg` | 0 0 64 64 | 30 | HUD: a smiling battery with a lightning spark (spark meter icon). |
| `tod_dawn.svg`, `tod_noon.svg`, `tod_sunset.svg`, `tod_night.svg` | 0 0 48 48 | 30 | HUD time-of-day badges: rising pink sun half over a line; full yellow sun; orange sun with a stripe; crescent moon with a star. |
| `size_badge.svg` | 0 0 48 48 | 30 | a small navy circle with a white penguin-footprint (size badge base). |
| `tap_chip.svg` | 0 0 64 64 | 52 | touch hint chip: rounded coral button with a pointing finger tapping down. |
| `icon.svg` | 0 0 256 256 | app icon | Pim bonking a coral pad with a green tin leaf fluttering above, on a round teal badge; opaque full-bleed background allowed; readable at 32 px. |

### 4.2 Factory shifts (environment artist)
Per shift: `levels/<dawn|noon|sunset|night>/`
| File | viewBox | Use |
|---|---|---|
| `wallpaper.svg` | 0 0 256 256 | **opaque**, seamless in **x and y**; low-contrast riveted wall panels with soft seams, a few cute bolt heads. Tint per shift: dawn = soft lilac-grey; noon = light cool grey-blue; sunset = warm peach-grey (desaturated); night = deep navy-indigo. Calm. |
| `window.svg` | 0 0 320 260 | big arched factory window with a steel grid frame (4×3 panes): opaque inside, transparent outside. View: dawn = pink-orange sunrise over soft hills and the giant Robot Tree silhouette with a few leaves; noon = blue sky, puffy clouds, the Robot Tree with more leaves, a tiny drone; sunset = orange-gold sky, long clouds, the tree glowing; night = navy sky, stars, a big friendly moon, the tree with tiny lights. |
| `floor.svg` | 0 0 512 192 | **opaque**, horizontally tileable factory floor (steel plates with a soft diamond pattern and a yellow-and-white safety line near the top edge), top edge at y = 0; tinted per shift. |

Shared props in `room/`:
| File | viewBox | Use |
|---|---|---|
| `beam.svg` | 0 0 512 48 | transparent, **horizontally tileable** steel I-beam with rivets across the top of the scene; Bolt hangs from it. |
| `pipe.svg` | 0 0 64 256 | transparent, **vertically tileable** pipe (rounded, pastel teal) with a joint ring (centre x = 32). |
| `lift.svg` | 0 0 120 60 | a small hover-lift platform (rounded, propeller-less, two soft glow pads under it); top surface y ≈ 12. Pim rides it up and down at a shift change. |
| `decor_0.svg` … `decor_5.svg` | 0 0 160 160 | transparent props, base at y≈150: a small sleepy helper robot on wheels, a stack of crates, a gauge panel with a big dial, a potted tin-leaf sapling, an oil can with a smile, a toolbox. Placed at the floor edges and wall margins (never between the press and the pads). |
| `lamp.svg` | 0 0 96 96 | a hanging factory lamp (dome shade); glows on Night Shift (code adds a halo). |
| `clock.svg` | 0 0 96 96 | a round wall clock face without numbers and **without hands** (12 tick marks, centre cap at (48, 48)); code draws the hands and spins them at a shift change. |

### 4.3 Particles — `particles/` (viewBox 0 0 32 32, centred, transparent edges)
`mote.svg` (warm dust speck), `leaf.svg` (small tin leaf, mint), `steam.svg` (white soft puff cloud), `spark.svg` (tiny 4-point yellow spark), `firefly.svg` (yellow-green glow dot), `star.svg`, `sparkle.svg`, `note.svg` (music note, ink-blue), `confetti.svg` (white rectangle, code tints), `bolt.svg` (tiny round nut, grey).

## 5. Code architecture (`game/js/`)
`rng.js` `world.js` `weather.js` `bot.js` **[mechanics]** · `storage.js` `assets.js` `audio.js` `render.js` `ui.js` `main.js` **[integration]**

### 5.1 `PB.World` (headless, deterministic for seed + inputs, fixed sub-steps 1/120 s)
```js
PB.CONFIG, PB.DIFFICULTY = { easy:{oneButton:true,…}, normal:{…}, hard:{…} }
PB.GEOM = { launch, pads[3], padHalfW, deckY, top, pimDx }
PB.LEVELS = [
  {key:'dawn',   name:'Dawn Shift',   shift:1, bpm:84,  flightBeats:3, drag:…, sway:…},
  {key:'noon',   name:'Noon Shift',   shift:2, bpm:92,  flightBeats:3, …},
  {key:'sunset', name:'Sunset Shift', shift:3, bpm:100, flightBeats:4, … widest sway},
  {key:'night',  name:'Night Shift',  shift:4, bpm:104, flightBeats:4, …}]
const w = new PB.World({ seed, config });
w.reset(); w.startLevel(i);   // tod = i % 4, lap = floor(i / 4)
w.tap(lane [, offset]); w.update(dt); w.drainEvents();
w.state      // 'ready' | 'playing' | 'cleared' | 'dead'
w.level, w.tod, w.todKey /*'dawn'…*/, w.lap, w.bpm, w.beatLen, w.songTime, w.beat, w.songLen, w.progress
w.flight /*s*/, w.flightBeats, w.sway /*P amplitude*/, w.drag /*1/s*/
w.notes [{ id, lane, time, tLaunch, beat, kind /*'leaf'|'gold'*/, pitch, chord, state, judge, err, tDone, … }]
w.notePos(note, t) → { x, y, rot, alpha, vis, swing /*-1..1 current pendulum phase, for the renderer's flip/scale*/ }
w.pim  { lane, pos, _ppos, vel, frame, tapT, happy, sleepy, oops, size /*1..4 int = mult*/, scale /*eased float 1..1.45*/, _pscale }
w.bolt { frame /*'idle'|'puff'*/, puffT }
w.groove /*spark meter 0..1*/, w.combo, w.maxCombo, w.mult (=== pim.size), w.score
w.stats { perfect, good, miss, early, gold, chords, taps, grows, shrinks, maxSize }
```
Events: as the fork (`start`, `level {level, tod, todKey, name, bpm, lap, flightBeats}`, `count`, `beat`, **`puff {id, lane, kind}`** (replaces `toss`), `tap`, `hit {…, vx, vy /*leaf velocity at landing*/, size}`, `miss`, `empty`, **`grow {size}`** (replaces `multup`), **`shrink {size}`**, `combobreak`, `groovelow`, `songdone`, `cleared`, `dead`).

Feel / physics:
- **Leaf fall (the motion)**: vertical motion under gravity with linear air drag: `y'' = g − k·y'`, launched with a small upward puff `v0 = −popUp`. Closed form `y(τ) = y0 + vt·τ + (v0 − vt)(1 − e^{−kτ})/k`; solve the terminal speed `vt` (and so `g = k·vt`) so that `y(T) = pad.y` with `T = flightBeats·beatLen`. The leaf quickly reaches a gentle terminal speed — it floats, not drops.
- **Drift + pendulum sway**: base x drifts from launch.x to pad.x following the same normalised fall profile u_y = (y − y0)/(pad.y − y0) (so the base path is a straight chute→pad line), plus a sway `A·sin(π·τ/beatLen)·env(τ/T)` where env is 0 at both ends (e.g. `sin(π·u)^0.7`): the leaf crosses its centre line exactly on every beat and lands exactly on the pad centre. `A = level.sway` (later laps keep A). Rotation = pendulum tilt following the sway velocity (bounded ±0.7 rad) plus a little flutter; `swing` returns the normalised sway.
- **Miss**: the leaf skids off the rim with a seeded sideways kick and flutters (same drag model, sway) down to `deckY`, rests (rot settles flat), fades within ~1.3 s.
- **Chart, judging, groove**: unchanged from the fork (seeded bar patterns, early-miss, wrong-pad miss, windows normal 0.075 / 0.17 / 0.34 …). Pads are farther apart than in the fork, so keep floor-1 lane changes to neighbours.
- **Pim grows (the twist)**: every `comboStep` (Easy 4 / Normal 8 / Hard 10) catches in a row → size +1 (≤ 4), `grow` event; size is the score multiplier. A miss → combo 0 and size −1 (≥ 1; Easy: only the 2nd miss in a row, `shrinkAfter` 2), `shrink` event if it changed, `combobreak` as before. `scale` eases toward `1 + 0.15·(size − 1)` with a little overshoot (spring, ~0.35 s) and is interpolated via `_pscale`. Bigger Pim is heavier: his lane spring uses `omega = pimOmega / scale` (real mass ∝ size); the good window widens by `sizeWin` (0.008 s) per size above 1.
- **Bolt**: `puff` frame for 0.25 s after each `puff` event.
- Dawn Shift on Normal very winnable for a 6-year-old; Easy shift 1 cannot be lost.

### 5.2 `PB.Weather` — same API as the fork (`setLevel(tod,{instant})`, `resize(w,h,{deckY})`, `update(dt,{beat})`, `pulse()`, `burst()`, `particles[] {sprite,x,y,size,rot,flipX,alpha,layer,color?,sx?}`, `ambient {tint, glow}`). Dawn: dust motes drifting in sun beams + a few sparks; Noon: steam puffs rising from pipe tops (grow + fade) + motes; Sunset: breeze — small tin leaves tumbling across with pendulum flutter + gold motes; Night: blinking fireflies + twinkling stars (back layer). Bounded counts (< 160), any canvas size. Sprites: `p_mote p_leaf p_steam p_spark p_firefly p_star p_sparkle p_note p_confetti p_bolt`.

### 5.3 `PB.Bot` — as the fork (skill-based timing error), taps the right pad near each landing.

### 5.4 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`; `window.PB.debug` → `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i) }`.

## 6. Customisation slots
`hero` (Pim, all frames; procedural flipper + bob + squash + growth for custom pictures), `leaf` (normal & golden; golden gets a gold ring), `helper` = **Bolt** (both frames; procedural puff squash), `bg_dawn|bg_noon|bg_sunset|bg_night` (replaces the wall).

## 7. Audio
- Audio clock is the master clock when running.
- Factory band per shift: dawn = soft music-box + gentle clank hi-hat; noon = bouncy marimba + tick-tock woodblock; sunset = warm electric-piano chords + shaker; night = soft bells + low hum. Count-in = 3 clank clicks + "ding". **Puff** = a soft "pff" (short, quiet, filtered noise); catch = marimba note at `pitch` + a springy "boing" whose pitch drops as Pim grows; miss = soft "bwomp"; grow = rising "bloop-bloop"; shrink = gentle falling "boop"; shift change = whoosh + clock chime.
- Settings: Timing offset (−150…+150 ms).

## 8. Mobile — platform layer unchanged from the fork (`shared/daily-mobile/apply.py`).
