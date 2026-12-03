# Bloop's Reef Reel — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Scaffolded from `../dragon-candy-reel` (same fishing engine). Namespace `window.PR`. Storage prefix `brr:`. Exe `BloopsReefReel.exe`, port 47637.
Fantasy in one sentence: **it must FEEL like fishing from a little submarine — the claw sinks with weight, floats back with buoyancy, the line sways in a gentle current, every good reel tap gives a satisfying tug, and Inky arriving feels like a friend showing up to cheer.**

**Internal ids kept from the scaffold** (so the engine, bot and tests keep working): items `kind:'flake'` = seashell, `kind:'gummy'` = pufferfish, `kind:'fish'` = decorative fish; shell types `berry` (pink scallop), `lime` (mint snail shell), `grape` (purple spiral), `gold` (golden shell). `world.taffy` = Bloop's animation state. Only the asset *files* and on-screen words are new.

## 1. Lessons from fishing games (keep / change)
| Reference idea | Keep | Change for us |
|---|---|---|
| One-input fishing (hold to drop, release to rise) | ✔ hold = sink, release = float up | a claw on a line from a submarine's crane arm |
| Fish swim across at depths, deeper = worth more | ✔ depth bands with value | seashells float inside air bubbles; little fish are decoration |
| Timing reel meter (needle + sweet zone) | ✔ needle, green zone, gold Perfect centre | zone jumps after every tap; Inky widens it |
| Hazard that cuts the line | ✔ pufferfish | grumpy-cute; puffs up into a ball and drifts away, line goes "boing" + bubble pop |
| Rare golden fish | ✔ golden shell = 50 (5× pink) | faster, glitters, needle a bit quicker |
| Combo streaks | ✔ **twist**: combo 5 calls Inky the baby octopus | combo shown as 5 little bubbles in the HUD; reward is help, not just points |
| Long tutorials | ✘ | level 1 teaches itself: no puffers for 10 s, wide zone |

## 2. Screen & coordinates (unchanged from the scaffold)
- Logical size: landscape 16:9 → **960×540** (width up to 1280 at 540 tall); other landscape → 960 wide, height ≤ 960; portrait → 560 wide (720 when aspect ≥ 0.6), height ≤ 1600. World code uses `W`,`H` from `reset`.
- Units: px (logical), seconds. y grows downward.
- Vertical layout: `SURFACE_Y = 150` — top of the coral balcony (Bloop's hover/rest line). Balcony 150 → 190. `WATER_TOP = 190` (the "pool" edge under the balcony: the shell garden starts here; everything is underwater, there is no air). `FLOOR_Y = H − 34` sea-bed line. Hatch: centred at `holeX = round(W/2)`, 64 px gap in the balcony. Hook range `minHookY = WATER_TOP + 14`, `maxHookY = FLOOR_Y − 22`. Hook x = `holeX + hook.sway`.
- Depth bands (fractions of `minHookY..maxHookY`): shallow 0–0.36 (pink), middle 0.36–0.68 (mint), deep 0.68–1 (purple). Golden any band.
- Bloop rests on the balcony left of the hatch; sprite placed so his **arm tip** lands at about `(holeX − 4, 70)`.
- Play band (calm, no overlays): `holeX ± 160` from `WATER_TOP` to `FLOOR_Y`. HUD in the top corners; the **combo bubbles** HUD widget sits where the windsock was (on the balcony right of the hatch, `holeX + 150, 40`); the reel meter sits right of the hook (mirrored left if needed).

## 3. Art style guide (ALL art agents)
Original hand-written SVG only (web search for inspiration only; never copy or trace; no known characters, brands or mascots — Bloop must not look like any famous cartoon submarine, no yellow-submarine album references, Inky must not resemble any famous octopus character). Flat cartoon, rounded shapes, big friendly eyes, one-step cel shading + one highlight, outline ≈ 3 px (viewBox units) in a dark tone of the fill (never pure black). Soft, saturated, friendly; nothing scary. No `<text>`, fonts, scripts, `<image>`, external refs. `width`/`height` = viewBox. Transparent background unless stated.
**View:** side view. Bloop faces **right** (towards the hatch). Swimmers face **right**; the renderer flips them.
**Colour separation:** water is aqua/teal → deep blue-teal. Shells are **pink, mint green, purple, gold** each with a cream/white rim and highlight; pufferfish are **orange-yellow with soft spots**; Bloop is **sunny yellow with a teal porthole-face window, coral-red propeller and fins, a little periscope**; Inky is **lilac/violet with pink cheeks**. Backgrounds keep the play band (below the balcony, `holeX ± 160`) calm blue-teal and avoid saturated pink/mint/purple/orange/gold there.

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Characters & items (character artist)
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `bloop_idle.svg`, `bloop_reel.svg`, `bloop_happy.svg`, `bloop_oops.svg` | 0 0 160 160 | 128 × 128 | Bloop the little round submarine, side view facing right: chubby egg-shaped yellow hull, big round front porthole with a friendly face (two big eyes + smile) looking out, small conning tower with a periscope, coral-red tail propeller on the left, two little fins, rivets. A short **crane arm** rises from the hull front-top angled up-right, with a little winch drum on the hull. Hull **bottom (skids) line y = 150** (placed on `SURFACE_Y`). **Body centre (72, 98)**. **Arm tip: idle (150, 22)**; reel: arm raised a bit, tip ≈ (146, 14), winch shows motion lines; happy: tip as idle, ^^ eyes, open smile, two tiny bubbles from the periscope; oops: "o" mouth, eyes wide, tip as idle. Body geometry identical across frames (propeller blades may differ). Report each frame's arm tip. |
| `basket.svg` | 0 0 64 64 | 44 × 44 | woven sea-grass basket with a few shells inside. Bottom centre (32, 62) on `SURFACE_Y`, drawn left of Bloop. |
| `hook.svg` | 0 0 32 48 | 24 × 36 | small round red-and-white float on top (y 2–16) + a little 3-finger grabber claw below (silver, open). **Line attach (16, 2)**. Hit centre (16, 32). |
| `shell_pink.svg`, `shell_mint.svg`, `shell_purple.svg`, `shell_gold.svg` | 0 0 64 64 | 40 × 40 (gold 44) | pink = fan scallop with ribs; mint = round snail/turban shell with spiral; purple = long spiral cone shell; gold = big ornate scallop with sparkles. Cream rim + highlight so each reads on dark water. Centre (32, 32). |
| `bubble.svg` | 0 0 96 96 | 62 × 62 | transparent air bubble wrapping a shell: thin pale rim, glossy highlight top-left, fill alpha ≤ 0.18. Centre (48, 48). |
| `puffer.svg`, `puffer_puffed.svg` | 0 0 96 80 / 0 0 96 96 | 64 × 53 / 80 × 80 | grumpy-cute pufferfish facing right, orange-yellow, small soft spots, pouty mouth, little fins, heavy-lidded grumpy eyes. puffed = round ball with soft rounded nubs (not sharp spikes), cheeks puffed, eyes squeezed (funny, not scary). Centre (48, 40) / (48, 48). |
| `fish_a.svg`, `fish_b.svg` | 0 0 80 48 | 50 × 30 | decorative friendly fish facing right: a (little blue tang-like round fish, NOT a known character), b (striped teal/white tiny fish). Centre (40, 24). Tail on the left. |
| `spool.svg` | 0 0 64 64 | 34 | HUD life icon: a little winch spool with red line. |
| `inky.svg`, `inky_wave.svg` | 0 0 96 96 | 72 × 72 | Inky the baby octopus, front 3/4 view: round lilac head, big shiny eyes, pink cheeks, happy smile, a tiny sailor-ish cap allowed (no logos), eight short curly arms below. `inky_wave`: same body, one arm raised waving. Centre (48, 44); arms bottom ≈ y 90. |
| `icon.svg` | 0 0 256 256 | app icon | Bloop's front porthole face peeking in from the side holding up a pink scallop with the crane claw, bubbles, on a round aqua badge; readable at 32 px. |

### 4.2 Floors (environment artist) — `levels/<lvl>/` with lvl ∈ `cellar`, `lobby`, `library`, `rooftop`
| File | viewBox | Drawn | Notes |
|---|---|---|---|
| `sky.svg` | 0 0 960 200 | y 0–200, tiles, drift 5 px/s | **opaque** back wall / upper water of the floor. Horizontally tileable. cellar: warm sandy-stone wall with round porthole windows showing dark water, hanging lanterns; lobby: teal-green wall with arched windows, fish residents peeking, kelp curtains; library: indigo-violet wall, coral bookshelves full of shell "books", bubble lamps; rooftop: bright open water with the sea surface shimmering at the top (light, wavy band), sun rays. |
| `far.svg` | 0 0 960 200 | y 0–200, tiles, drift 2 px/s | transparent; things standing along the back of the floor, bottom ≈ y 165: cellar barrels, anchor, rope coils, sleepy crab; lobby: shell reception desk, potted sea-anemones, a little door; library: reading chairs of sponge, ladders, stacks of shell books; rooftop: coral chimneys, sea-fan antennas, a flag of kelp. Tileable. |
| `dock.svg` | 0 0 960 80 | drawn at y 140–220 (svg y 10 = `SURFACE_Y`) | tileable coral-stone balcony: top edge at svg y 10, carved front with little round holes and barnacles, small coral tufts, to y ≈ 50; posts every ~160 px reaching to y ≈ 65; transparent above y 4 and below. Each floor tinted to match (cellar sandy, lobby green coral, library violet coral, rooftop pale sunny coral). Render cuts a 64 px gap at `holeX`. |
| `water.svg` | 0 0 960 400 | stretched once to `W × (H − 170)` from y 170 | **opaque** water gradient for the shell garden (lighter at top), soft light shafts (rooftop and lobby only), no sharp details. |
| `reef.svg` | 0 0 960 320 | bottom = `H`, tiles, drift 3 px/s | transparent; garden bed of sand and pebbles in the bottom 40 px (top ≈ svg y 286 = `FLOOR_Y`), corals, sea grass, sponges, starfish. **Keep x 320–640 low and calm** (≤ 60 px tall). |
Also `dock_gap.svg` (0 0 96 80, drawn 96×80 centred on `holeX`, svg y 10 = `SURFACE_Y`): the two rounded coral ends of the hatch (left and right), transparent between (shared by all floors).
Water palette (top → bottom): cellar `#5fb3b0 → #1f5566`; lobby `#6fd0bf → #1d6b78`; library `#5b8fc4 → #1d2f6b`; rooftop `#8be6e6 → #2a8fb0`.

### 4.3 Particles — `particles/` (viewBox 0 0 32 32, centred, transparent edges)
`bubble_s` (tiny air bubble), `mote` (sand mote, warm beige soft dot), `plankton` (tiny glowing green-white speck), `kelp_bit` (small floating kelp leaf), `lamp` (soft glowing round bubble-lamp, warm), `ray` (soft light glint), `ring` (ripple/bubble ring, white stroke), `sparkle` (4-point star), `drop` (droplet), `star` (5-point star for catch bursts), `puff` (soft round white puff), `heart` (pink heart, for Inky).

## 5. Code architecture (`game/js/`, classic scripts on `window.PR`)
`rng.js`, `world.js`, `weather.js`, `bot.js` (mechanics engineer); `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js` (integrator).

### 5.1 `PR.World` (headless, deterministic for seed + inputs, fixed sub-steps ≤ 1/120 s)
Same API and state as the scaffold (`reset`, `press`, `release`, `update`, `drainEvents`, `setLayout`, phases `roam|reel|snap|over`, `level`, `zone` = level % 4: 0 cellar, 1 lobby, 2 library, 3 rooftop, `score`, `lines`, `flakesInZone`, `flakesNeeded`, `layout`, `hook`, `items`, `reel`, `taffy`, `invuln`, `stats`) with these changes:
- **The wind gust system is removed** (no `gustWarn`/`gust` events, no `forceGust`). It is replaced by a **gentle current**: `world.current = { value }` (−1..1), a smooth deterministic sway per floor: `value = dir_zone · (0.35 + 0.25·sin(2π t / period_zone))`, period ≈ 9–14 s, directions alternate per floor. It drives `hook.sway` (same damped spring, `driftMax` easy ≈ 18 px, normal 26, hard 34) and a small swimmer push (`currentPush` easy 5 px/s, normal 8, hard 11), swimmers keep ≥ 40% of their own speed. Keep `world.wind` as an alias object `{ value }` = `world.current` so old render code doesn't crash.
- **Combo + helper (the twist):**
  - `world.combo` (int): +1 on every reel tap that is good or perfect; reset to 0 on slip, escape, snap. `stats.maxCombo`.
  - At combo reaching `CONFIG.helperCombo = 5` while the helper is off → helper arrives. `world.helper = { state: 'off'|'arrive'|'help'|'leave', t (s in state), time (s left, starts at CONFIG.helperTime = 20), x, y, prevX, prevY, vx, vy, visits }`. Arrive: swims in from the nearest side edge along a smooth arc to a spot beside the hook (≈ 70 px left or right of `hook.x`, up to 40 px above it), 1.2 s; help: follows the hook with a soft spring (lag, gentle bob `sin` ±6 px) staying inside the water and away from the reel meter side; leave: swims up and out the far side with a little wave, 1.4 s, then `off`.
  - Leaves when `time` runs out, or the combo breaks (slip/escape/snap), or game over. After leaving, the combo is reset to 0 (so the next visit needs 5 more good taps). Level change does NOT send Inky away.
  - Effects while `state === 'help'` (also 'arrive'): reel green zone width ×`CONFIG.helperZoneMul` 1.5 (clamped ≤ 0.6 of the meter); pufferfish within 110 px of the hook steer away (turn their vy away and speed up gently, never snap while Inky is helping — `snap` impossible in help state); every catch +`CONFIG.helperBonus` 10 points (included in the `catch` event `points`, with `bonus:10`).
  - Events: `{type:'combo', combo}` on every increment, `{type:'comboBreak', combo}` when a combo ≥ 2 resets, `{type:'helperArrive'}`, `{type:'helperLeave', reason:'time'|'break'|'over'}`, `{type:'helperShoo', item}` when a puffer is turned away (at most once per puffer).
- Points: berry 10, lime 20, grape 30, gold 50; +5 per Perfect; +10 per catch while Inky helps. Rest of the rules as the scaffold (3 slips → escape; puffer touch in roam → snap; level clear → `levelUp`, +1 line; no puffers in the first 10 s of level 0).
- CONFIG (with units and why) at the top of `world.js`, presets in `CONFIG.difficulty`.

### 5.2 `PR.Weather` — same API as the scaffold: `new PR.Weather({width,height,seed})`, `setLevel(zone,{instant})`, `resize(w,h)`, `update(dt, {hookX, hookY, surfaceY, waterTop, wind})` (`wind` = world.current.value), `burst(sprite,x,y,n,opts)`, `particles[] {sprite,x,y,size,rot,flipX,alpha,layer:'sky'|'back'|'front',glow?}`, `ambient {tint, glow, dark}`.
- Upper band (above `surfaceY`, layer 'sky'): cellar — `mote`s drifting slowly + a few `bubble_s`; lobby — `kelp_bit`s fluttering (pendulum tumble) + `plankton`; library — `lamp`s bobbing slowly (glow) + `bubble_s`; rooftop — `ray` glints shimmering near the top, `bubble_s` rising fast, tiny fish shadows not needed.
- Water (below `waterTop`): rising `bubble_s` with wobble (all floors), hook trail bubbles while the hook moves, cellar motes, lobby plankton, library glow `sparkle`s, rooftop drifting `ray` glints. All nudged by `wind`. Bounded (< 160 particles). Works for any canvas up to 720×1600.

### 5.3 `PR.Bot` — as the scaffold (steer to the best reachable shell, predict the swayed hook + drifting shell, avoid puffers unless the helper is helping; tap in the zone with skill-based reaction delay + error). `bot.stats`.

### 5.4 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`; `window.PR.debug` → `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), press(), release(), spawnGold(), helper() }` (`helper()` = `world.forceHelper()`: Inky arrives now). Test flags are never saved to settings.

## 6. Customisation slots
`hero` (Bloop), `flake` (the shell; replaces all four shell pictures, coloured glow ring keeps values readable), `gummy` (pufferfish), `bg_cellar`, `bg_lobby`, `bg_library`, `bg_rooftop` (full-scene photo replaces sky+far+water+reef for that floor; balcony and hatch stay). Custom characters get procedural motion (bob, squash on catch, wobble).

## 7. Audio (WebAudio, synthesized)
SFX: sink (soft descending blip while holding), bubble splash, grab "plink", reel ratchet click per good tap (higher on Perfect + chime, pitch rising with the combo), slip "wob", escape "bloop", catch sparkle arpeggio (golden longer), snap "boing", puff "pff", **Inky arrives** (happy 3-note whistle + bubbly trill), Inky leaves (soft 2-note bye), level-up fanfare (an elevator "ding-ding" + rising arpeggio: next floor!), game over gentle tune, button click. Music: soft music-box + pad loop per floor (cellar warm and slow, lobby bouncy, library gentle celesta, rooftop bright), crossfade on level change. Unlock on the first gesture.

## 8. Mobile (iPhone / iPad) — same platform layer as the other daily games (unchanged from the scaffold).
