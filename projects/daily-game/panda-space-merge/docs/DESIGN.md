# Bao's Comet Nursery — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace `window.PSM`. Storage prefix `psm:`. Exe `BaosCometNursery.exe`, port 49613 (fallbacks 49623/49633/49643).
Forked from `../dragon-fairy-merge/` (physics drop-and-merge, UI shell, mobile layer). **New:** all art, the space-weather levels + ambient effects, sounds/music, and the twist — **gravity changes per level** (replaces the wind gusts, which are removed completely).
Fantasy in one sentence: **it must FEEL like dropping soft, round cosmic eggs into a cosy pod on the Moon — "plonk… boing… POP, a bigger egg!" — and feeling the pull change: floaty balloon drops, then heavy thumps.**

## 1. Lessons from drop-and-merge games (keep / change)
| Reference (Suika-style games, 2048) | Keep | Change for us |
|---|---|---|
| Round items fall, roll and stack with real physics | ✔ | eggs drawn as eggs, collide as circles (r = egg half-width); they roll and spin |
| Two equal items touching merge into the next size | ✔ | 8 cosmic egg kinds; two Golden Sun eggs **hatch** a baby moon-chick (+100, both leave) |
| "Next item" preview | ✔ | shown in a little round porthole bubble next to the pod |
| Lose when the pile stays over the top line | ✔ | 2.5 s grace + friendly warning; Beep the helper robot rescues on Easy/Normal |
| Drop anywhere along the top | ✔ | Bao carries the egg; drag/tap to move him; a dotted drop guide |
| Same gravity forever | ✘ | twist: **each level has its own gravity** (1.0 / 0.6 / 1.3 / 0.45 g); a gauge + badge show it; the change eases in over 1.5 s with a "Gravity shift!" banner; the guide uses the current gravity |
| Same scene every level | ✘ | four space-weather zones by score: Sunny Moonbase → Meteor Drizzle → Solar Breeze → Comet Snow |

## 2. World and screen (world values in units u, seconds, **y UP**) — unchanged from the fork
- Pod inner area: x ∈ [0, `NEST_W` = 9], floor y = 0, walls up to `WALL_TOP` = 11.2. 1 u ≈ 38 px on 960×540.
- Danger line `DANGER_Y` = 9.8 (drawn as a string of star-lights). Bao's body centre at y = `BAO_Y` = 12.6; held egg centre at `HOLD_Y` = 11.3.
- Renderer frame: x ∈ [−0.7, 9.7], y ∈ [−0.9, 14.0]. Landscape `unit = min(VH/15.2, VW/22)` with side panels (left: Next bubble + egg ladder; right: gravity gauge + score card). Portrait `unit = min(VW/11, (VH − topHud)/15.2)`.
- Screen x = `nestLeftPx + x·unit`; screen y = `groundPx − y·unit`.

## 3. Art style guide (all SVG, 100 % original)
- Hand-written SVG from generator scripts `tools/art-characters/gen.js` and `tools/art-environment/gen.js` (node; write into `game/assets/default/`). Rewrite these generators (the fork's forest art is replaced; keep the scripts' structure).
- Outline: 3 px at viewBox scale, colour = darker shade of the fill (never pure black), round joins/caps. One-step shading + one small highlight. No filters; gradients only where listed (sky, glow, glass).
- No `<text>`, fonts, `<script>`, `<image>`, external refs; `xmlns` present; transparent backgrounds (except sky layers).
- **Palette rule:** Bao = classic panda (cream-white body, charcoal-plum `#3b3346` ears/eye patches/arms/legs — not pure black), rosy cheeks, big friendly eyes with highlights, wearing a clear bubble helmet (thin pale-blue rim, a white glint) and a small mint-teal jetpack with two soft flame puffs (coral/peach, NOT gold) under it. **Gold/yellow is reserved for the Golden Sun egg (kind 8).** Egg kinds are distinguishable for colour-blind players by **pattern + size**, not only hue. Backgrounds are deep but calm (navy/indigo/plum/teal), lower saturation than the eggs; the area behind the pod (x 280–680 on 960) stays calm and mid-dark so pale eggs read (the pod back panel also helps).

## 4. Asset table (`game/assets/default/`) — file names are the contract
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `egg_1.svg` … `egg_8.svg` | 0 0 128 128 | square side `2·r·128/116` u | centre (64, 64) = physics centre. Egg outline within a circle of radius 58: width ≈ 104 (x 12–116), height ≈ 116 (y 6–122), slightly pointy at the top. Kinds: **1 Stardust** (pale mint, tiny dots), **2 Comet** (sky blue, one small comet streak), **3 Bubblegum Moon** (pink, round crater spots), **4 Ringed** (lavender, a planet ring band wrapping it diagonally), **5 Nebula** (teal-green, a soft swirl), **6 Mars** (coral-orange, wavy dune stripes), **7 Galaxy** (deep indigo-blue with a pale rim so it reads on the dark pod, white star sprinkles + a tiny spiral), **8 Golden Sun** (warm gold with a ray/scale pattern + white sparkle). Cute closed-smile faces on all; bigger kinds slightly more expressive. |
| `egg_crack.svg` | 0 0 128 128 | same as an egg | zig-zag crack overlay for the hatching golden egg |
| `shell_l.svg`, `shell_r.svg` | 0 0 64 64 | 0.8 u | gold egg-shell halves (zig-zag top edge) |
| `bao_0.svg`, `bao_1.svg` | 0 0 160 160 | 2.2 × 2.2 u | flying; frame 0 = jet flames long / arms up, frame 1 = flames short / arms a bit lower (the "flap" cycle). Body centre (80, 70) = world (`bao.x`, `BAO_Y`); both paws reach down to (80, 132) where the held egg hangs (egg drawn first, then Bao). 3/4 front, facing the viewer. Same body geometry in all `bao_*` frames. |
| `bao_drop.svg` | same | same | paws open, cheerful "hup!" face |
| `bao_happy.svg` | same | same | eyes closed ^ ^ big smile, arms up |
| `bao_worry.svg` | same | same | small "o" mouth, eyebrows up |
| `baby.svg` | 0 0 128 128 | 1.8 u | the hatched baby moon-chick: a round fluffy lilac-white chick with a tiny antenna with a star bobble and little wings, waving; centre (64, 64). Not gold. |
| `fairy.svg` | 0 0 96 96 | 1.4 u | **Beep**, the rescue helper: a tiny round friendly robot-saucer (mint/silver dome with two dot eyes and a smile, a little ring and a soft tractor-glow underneath), centre (48, 48) |
| `gauge.svg` | 0 0 128 128 | 2.2 u | the gravity gauge dial face: round, silver-lilac rim, dark navy face, a half-circle scale from 8 o'clock (left = light, a little feather icon) to 4 o'clock (right = heavy, a little anvil/weight icon), tick marks; NO needle (the renderer draws it from the hub at (64, 70)). Needle angle: 0.4 g → −120°, 1.0 g → 0°, 1.4 g → +120° (0° = straight up), linear. |
| `bubble.svg` | 0 0 128 128 | 2.6 u | the "Next" bubble: a round porthole window (riveted ring) with a clear see-through centre (the egg is drawn inside) |
| `icon.svg` | 0 0 256 256 | | app icon: Bao's face in his helmet + a cosmic egg, opaque rounded square, deep indigo background |
| `nest.svg` | 0 0 416 620 | 10.4 × 15.5 u (40 viewBox px per u) | the nursery pod **back + walls**, drawn BEHIND the eggs. Inner left wall face x 28, inner right wall face x 388 (360 px = 9 u), inner floor y 568 (= world 0), wall tops y 120 (= 11.2 u). Walls: rounded lilac-silver metal pillars (28 px thick) with rivets, little round porthole lights and a rounded cap on top; a soft dark navy back panel (subtle hex/quilted pattern, a few faint tiny stars) between the walls so eggs read; the pod base below the floor (y 568–620) sits on a cratered moon rock. Above y 120 transparent. |
| `nest_front.svg` | 0 0 416 620 | same | only FRONT pieces (a thin glass rim highlight down each wall overlapping the inner faces by ≤ 6 px, the floor lip), drawn OVER the eggs. Transparent elsewhere. |
| `vine.svg` | 0 0 400 40 | width 9.6 u | the danger line: a thin cable with small round star-lights (pale cyan/white), centre line y 20. Calm; the renderer tints/pulses it when the warning is on |
| `levels/<zone>/sky.svg` | 0 0 960 540 | cover-fit | zones `sunny`, `meteor`, `breeze`, `comet` (see §4b) |
| `levels/<zone>/far.svg` | 0 0 960 360 | | far layer: planets, distant moon hills / domes; horizontally tileable; base at y 360; parallax 0.2 |
| `levels/<zone>/near.svg` | 0 0 960 240 | | nearer: moon rocks, little antenna, flag, crystals, a rover; tileable; base at y 240 |
| `levels/<zone>/ground.svg` | 0 0 960 120 | | moon surface from the top line y 10 downward, tileable (craters; per-zone tint: dusty grey-lilac, blue-grey, warm plum, frosted with stardust) |
| `levels/palette.json` | | | per zone `{ skyTop, skyBottom, ground, ink, bar, accent }` |
| `particles/*.svg` | 0 0 32 32 | ≤ 0.6 u | `sparkle`, `star`, `glow` (soft radial white, the only gradient-alpha sprite), `puff`, `shellbit`, `heart`, plus new: `meteor` (tiny friendly shooting star: white-cyan head, fading tail toward the upper-left), `stardust` (soft round snow-like dust, pale blue-white), `ribbon` (a short wavy aurora strip, green-teal), `streak` (white curved solar-wind line), `twinkle` (4-point twinkle, pale cyan) |

### 4b. Space-weather zones (`PSM.World.LEVELS` order)
| # | key | Name | Gravity gK | Look | Ambient (weather.js) |
|---|---|---|---|---|---|
| 0 | `sunny` | Sunny Moonbase | 1.0 | warm indigo-to-lilac sky, a big friendly soft sun (peach, not gold-yellow — a pale peach/cream disc with a glow), little domes on the far hills | `twinkle` + slow `sparkle` motes drifting in the sunbeams |
| 1 | `meteor` | Meteor Drizzle | 0.6 (floaty) | deep blue sky, a ringed planet, gentle shower lines | a soft "rain" of small `meteor`s falling diagonally (behind the pod: layer `sky`/`back`), occasional tiny sparkle when they fade |
| 2 | `breeze` | Solar Breeze | 1.3 (heavy) | plum-teal sky with aurora curtains | `ribbon` aurora bits waving + `streak` solar-wind lines sweeping left→right (decor only: no force) |
| 3 | `comet` | Comet Snow | 0.45 (very floaty) | dark navy sky, a big comet with a long tail, frosted ground | `stardust` falling in 3 depth layers (pendulum sway) |

## 5. Module contracts

### `PSM.RNG` (`js/rng.js`, exists, unchanged)

### `PSM.World` (`js/world.js`) — headless, deterministic, pixel-free (fork; wind removed, gravity added)
`new PSM.World({ seed, difficulty, level })`; statics `CONFIG`, `DIFF`, `LEVELS` (`[{ name, key, g }]` × 4), `KINDS` (names: Stardust, Comet, Bubblegum Moon, Ringed, Nebula, Mars, Galaxy, Golden Sun).
Methods as before: `moveTo(x)`, `nudge(dir)`, `drop()`, `predictDrop(x[, vx])`, `update(dt)`, `drainEvents()`, `getState()`, `gotoLevel(i)`, `spawnEgg(kind, x, y[, opts])`. **Removed:** `setWind`, `wind` state, `windWarn/gust/calm` events, `stats.windDrops`. **New:**
- `grav { g (current gK, eased), target, from, t, dur }` — `gK` multiplies `CONFIG.G` (22 u/s²). On `levelUp` (and `gotoLevel`) the target becomes `LEVELS[zone].g`; `g` eases from `from` to `target` with smoothstep over `GRAV_T` = 1.5 s. Emits `gravity { from, to, level }` once when a shift starts (only if the value changes).
- `setGravity(gK[, instant])` (test hook).
- `getState().grav` mirrors it; `getState().g` = current gK (number) for convenience.
- `stats.floatyDrops` (drops made while gK < 0.8) and `stats.heavyDrops` (gK > 1.1).
**Gravity effects (all through the ONE shared step function, so `predictDrop` matches live eggs):**
- acceleration `G·gK`; fall-speed cap `VMAX·max(0.55, √gK)`;
- restitution `REST + REST_LOW·max(0, 1 − gK)` with `REST_LOW` ≈ 0.25 (floaty = a bit bouncier), still 0 below `REST_MIN·√gK`;
- resting/rolling thresholds scale so a low-g pile still settles within ~1.5 s and stays dead still (tune `REST_V`, `ROLL_MIN` by √gK as needed);
- danger: `OVER_AGE` scales by `1/√gK` (slow floaty drops aren't punished); `OVER_T` unchanged;
- when gK drops by > 0.2 at a shift, every resting egg gets a gentle upward hop (vy += `HOP_VY` 2.5 u/s; skipped when the pile top is within `HOP_CLEAR` 1 u of the line) → the pod visibly "lifts"; when it rises, nothing extra (they settle).
- `DIFF` drops the wind factor; Easy may soften gravity toward 1 by 25 % (`gEase: 0.25` → gK_eff = 1 + (gK − 1)·0.75); Normal 0; Hard 0.
- First level must be easy for a 6-year-old: the pile must not reach the line for the first ~40 drops of random play on Easy.
- Bao's wing/jet `flap` rate: `FLAP_HZ·(0.8 + 0.4·gK)` (heavy = working harder). Remove all gust references.

### `PSM.Weather` (`js/weather.js`)
`new PSM.Weather({ width, height, seed })`, `resize`, `setLevel(zone, {instant})`, `update(dt)`, `burst(kind, x, y, n, opts)` (kinds `merge`, `hatch`, `land`, `rescue`, `level` (a shower of the new zone's particle), `gravity` (a ring of `twinkle`s + rising/falling dust)). `setWind` is removed. Ambient per §4b. `particles []` of `{ sprite, x, y, size, rot, flipX, alpha, layer: 'sky'|'back'|'front' }`, ≤ 160. Keep the play area (pod) calm: ambient front-layer particles must be sparse and small.

### `PSM.Bot` (`js/bot.js`) — as before, using `predictDrop` (already gravity-aware); drop the wind waiting logic.

### Renderer / main / UI (integration — lead developer)
As the fork, with: the windsock panel → **gravity gauge** (dial + needle swinging with `grav.g`, spring overshoot when it changes, a pill "1 g" / "0.6 g floaty" / "1.3 g heavy" / "0.45 g floaty"); a "Gravity shift! Floaty eggs!" / "Heavy eggs!" banner on `gravity`; the drop guide uses `predictDrop` (gravity-aware); Bao's jet flames instead of wings; Beep the robot for rescues; level names from §4b.

## 6. Test hooks
URL: `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N` (flags never saved).
`window.PSM.debug`: `world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), moveTo(x), drop(), spawnEgg(kind, x, y), setGravity(gK, instant)`.
