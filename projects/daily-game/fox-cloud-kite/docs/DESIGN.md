# Fen's Kite Kingdom — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace: **`window.FK`**. Classic scripts, no build step. Storage prefix `fck:`.
Scaffold: a copy of `projects/daily-game/otter-volcano-lagoon` (same snake engine, mobile layer, Go wrapper, tests; QA'd 2026-12-02).
Internal names kept where they still fit: `w.hero` = Fen, `w.notes` / `note` events = gems in the sky, `w.trail` = the kite tail,
`biome` = planet level, `flip` / `action()` = **hop**. The scaffold's colour matching, booping and golden star are **removed**.

## 1. Lessons from snake games (keep / change)
| Classic Snake / slither-style | Fen's Kite Kingdom |
|---|---|
| Grid, 4 directions, instant 90° turns | **Smooth flying** with a turn rate (min radius ≈ 36 px), touch-friendly (fly toward the finger) |
| Walls kill | The cloud banks are soft: Fen **bounces** off, no damage |
| Biting your tail = game over | A **bonk** costs a heart and snaps the kite tail; cut-off gems tumble and can be re-caught for 4 s |
| No escape tool | **Hop** (0.65 s up high, 3 s recharge) passes over the kite tail |
| Static arena | **Wind gusts that change direction** (the twist) push Fen, the gems and the tail in every level, announced 1.5 s ahead by Breezy |
| Endless sameness | 4 planet levels, each a "song" of N gems with its own tune and wind strength |
| Food is abstract | Each gem plays the next note of the planet's tune |

## 2. Screen & coordinates
- Logical canvas `VW × VH` (desktop 960 × 540; mobile rules §8). y down; px; seconds. Static scene (no scrolling).
- **World coordinates = logical canvas coordinates.** `world.setArena(x0, y0, x1, y1, avoid)`; default `(28, 76, 932, 516)`.
- The camera looks **straight down on a calm patch of open sky**. `z` = height above Fen's cruise height. Fen cruises with a soft
  shadow on the misty cloud floor below; on a **hop** (`hero.z > 0`) she is drawn up to ×1.35 bigger and her shadow shrinks/fades
  and slides down-right (light from the top-left).
- Draw order: sky tiles → cloud-bank border (rotated strip) → decor (incl. the planet) → Breezy (top bank) → back particles →
  shadows → floating gems → kite string + tail + Fen (Fen on top unless hopping… she is always on top; while hopping she is
  drawn last and bigger) → front particles → fx → HUD.

## 3. Art style guide (ALL art agents)
Original hand-written SVG only (web search is for inspiration; never copy or trace; no known characters/brands). Flat cartoon,
rounded shapes, big friendly eyes, one-step cel shading + one highlight, outline ≈ 3 px (in the 100-unit box) in a dark tone of the
fill (never pure black). No `<text>`, fonts, scripts, filters that blur heavily, or external refs. Transparent backgrounds
(except `icon.svg` and the opaque `ground.svg` tiles). **View:** top-down-ish (characters drawn as if seen from slightly above so
faces read). Fen faces **right** by default (code flips for left).
Colour separation: the sky floors are soft, low-contrast pastels; Fen (orange-red + cream + white cloud) and the gems (saturated,
dark outline) must pop on **all four** skies; clouds in the border are lighter/softer than Fen's own cloud (which has a crisp outline).

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Characters & items (character artist) — `tools/art-characters/gen.js`
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `fox_idle.svg`, `fox_happy.svg`, `fox_ouch.svg`, `fox_jump.svg` | 0 0 100 100 | 64 × 64 | **Fen**, a chubby little red fox sitting on a small puffy white cloud ("cloud scooter"), facing right, seen from slightly above. Body centre (50, 52); cloud fills y ≈ 55–92, fox sits on it (head ≈ (56, 34)). Fur `#f07a2a`-ish, cream muzzle/chest/tail tip, dark-brown paws/ear tips, big friendly eyes. Her bushy tail curls up behind her (left). She holds the kite string in a front paw at **(70, 52)** = the string anchor. Frames share identical cloud + body geometry: idle (smile), happy (eyes closed ^^, open grin, ears up), ouch (dizzy swirl eyes, wobbly mouth, ears back — cute, not hurt), jump (excited open mouth, cloud squashed a little taller, paws up). |
| `gem_0.svg` … `gem_3.svg` | 0 0 48 48 | 34 × 34 | **kite gems**, centre (24, 24), each a faceted gem with a tiny happy face and a short ribbon bow on top (where the string clips, at (24, 6)). Colours AND shapes differ (colour-blind safe): **0 ruby round-cut `#ff5a7a`** (dot facets), **1 topaz square-cut `#ffc531`** (stripes), **2 amethyst diamond/rhombus `#a77bff`** (ring facet), **3 emerald hexagon `#3fd17a`** (tip caps). Dark outline in a dark tone of each colour. |
| `heart_full.svg`, `heart_empty.svg` | 0 0 48 48 | 28 | HUD hearts (empty = pale outline). |
| `flip.svg` | 0 0 48 48 | 40 | hop-button icon: a tiny cloud with an up-curving arrow over a dotted line (no text). |
| `songbar.svg` | 0 0 64 64 | 44 | HUD icon: a diamond-shaped kite with a short bow tail. |
| `icon.svg` | 0 0 256 256 | app icon | Fen on her cloud with three coloured gems fluttering behind on a string, Breezy blowing in the corner, lilac sky; readable at 32 px; **opaque full-bleed background**. |
| `breezy.svg` | 0 0 200 200 | 150 × 150 | **Breezy**, a round friendly wind cloud seen from the front, base (bottom of the puffs) at y ≈ 190, face centre ≈ (100, 110), **looking right**: closed-eye smile, rosy cheeks. White/very light lilac `#fbfaff`/`#dcd6f5` shading, outline `#8a80b8`. |
| `breezy_blow.svg` | 0 0 200 200 | 150 × 150 | the same Breezy (identical outline/geometry) with puffed cheeks, eyes open, lips pursed in a small "o" at the **right** edge of the face ≈ (150, 118) = the mouth/blow point. |
| `puff.svg` | 0 0 64 64 | 48 | a soft round cloud puff, **white/very light grey only** (the renderer may tint it). |
| `windsock.svg` | 0 0 128 128 | 84 | a little candy-striped windsock on a slim pole with a small flag/star top: pole foot at **(64, 112)**, sock attached at (64, 30) streaming to the **right** (to x ≈ 120). Drawn live (rotated/scaled by the wind) on the cloud banks. |

### 4.2 Planet levels (environment artist) — `biomes/<moon|mars|saturn|neptune>/`, `tools/art-environment/gen.js`
| File | viewBox | Use |
|---|---|---|
| `ground.svg` | 0 0 512 512 | **opaque**, **seamlessly tileable in x and y**: the open sky seen from above — a soft pastel field with faint thin cloud-mist swirls and a few tiny faint stars/specks. Low contrast, calm, mid-light tone. moon = lilac-blue `#9fa8e8`-ish, mars = peach-pink `#f3a99a`, saturn = soft gold `#efcf8a` with faint ring-band stripes, neptune = deep teal `#2f7f9a` with faint aurora green/violet swirls (darker; Fen and gems must still pop). |
| `edge.svg` | 0 0 512 72 | transparent, **horizontally tileable** cloud-bank strip seen from above; **bottom edge (y≈56–72) faces the play area** (soft puffy lobes, a light rim). Solid enough to read as a wall. Clouds tinted per planet: moon silver-white/lilac, mars coral-cream, saturn cream-gold, neptune pale blue. |
| `decor_0.svg` … `decor_3.svg` | 0 0 128 128 | transparent props sitting on the cloud banks, base at y≈112. **decor_0 = the planet itself** (a big round friendly planet with a sleepy smile, partially behind a cloud puff at the bottom: Moon grey-cream with craters, Mars rusty-red with a polar cap, Saturn gold with its tilted rings, Neptune blue with swirl bands). decor_1–3: kingdom props — a little cloud-castle turret with a pennant, a rainbow-arch bridge stub, a kite tied to a post, a lantern on a cloud, a hot-air balloon basket, a star mailbox… (vary per planet, recoloured to its palette). |

### 4.3 Particles — `particles/` (viewBox 0 0 32 32 unless stated, centred, transparent edges)
`glint.svg` (4-point twinkle star, white-gold), `wisp.svg` (a tiny soft cloud, white), `dust.svg` (a soft round pink-orange mote),
`seed.svg` (a dandelion-like fluff seed, white with a tan seed), `ringbit.svg` (a small icy pebble, pale gold/blue-white facets),
`snow.svg` (6-point ice crystal, pale blue-white), `streak.svg` (**viewBox 0 0 96 16**: a soft white wind line, tapered both ends),
`ripple.svg` (thin white ring, open: air rings on hop/land), `sparkle.svg` (4-point sparkle, gold), `puff.svg` is in 4.1.

## 5. Code architecture (`game/js/`)
`rng.js` `world.js` `weather.js` `bot.js` **[mechanics]** · `storage.js` `assets.js` `audio.js` `render.js` `ui.js` `main.js` `extras.js` **[integration]**

### 5.1 `FK.World` (headless, deterministic for seed + inputs, fixed sub-steps 1/120 s)
Same API as the scaffold (`docs/MECHANICS.md`) minus colour matching / boop / gold, plus wind everywhere:
```js
FK.CONFIG, FK.DIFFICULTY {easy, normal, hard}, FK.BIOMES = ['Moon Meadow','Mars Sunset','Saturn Rings','Neptune Night']
const w = new FK.World({ seed, config }); w.setArena(x0,y0,x1,y1,avoid); w.reset(); w.startLevel(i);
w.setDir(dx,dy); w.setTarget(x,y|null); w.action(); w.update(dt); w.drainEvents(); w.getState();
w.state 'ready' | 'playing' | 'cleared' | 'dead';  w.level, w.biome, w.lap, w.time, w.levelTime
w.score, w.hearts, w.heartsMax, w.song, w.songTarget, w.notesTotal, w.bonks, w.flips, w.gusts
w.hero  { x, y, heading, speed, turn, lean, jump, z, flip, dizzy, invuln, frame 'idle'|'happy'|'ouch'|'jump', facing, _px, _py }
w.trail [{ x, y, kind, z, phase, pop, worth, sx, sy, _px, _py }]   // tail, index 0 right behind Fen
w.notes [{ id, x, y, kind, t, state 'spawn'|'idle'|'loose', life, vx, vy, z, vz, heading, _px, _py }]
w.wind     { x, y, strength }      // px/s, the current (eased) wind; never 0 for long in any level
w.windNext { x, y, strength }      // the upcoming gust target (valid while w.gustWarn > 0)
w.gustWarn                         // s until the next gust starts (> 0 only during the warning window, else 0)
```
**Wind (the twist, every level):**
- Base strength `windPush` (Normal 24, Easy 13, Hard 34 px/s) × `windBiomeMul` per planet `[0.6, 1.0, 1.15, 1.3]`; each gust
  `windMin..1` × that, any direction (but successive gusts differ by ≥ 60° so the change is visible). Gusts every `gustEvery` 6–9 s
  (rng), first gust `gustFirst` 2–3 s after `go`. The level starts with a light breeze (×0.35) in a random direction.
- **Warning:** `gustLead` 1.5 s before a gust: `w.windNext` is set, `w.gustWarn` counts down, event `gustwarn {x,y,strength,lead}`;
  when it reaches 0: event `gust {x,y,strength}`, and `w.wind` eases toward the target with `windEase` (≈ 1.2/s, never snaps).
- Effects: Fen's position drifts by `wind` (position only, heading untouched, clamped to the fly bounds without a bounce);
  idle/spawning gems drift with `windStarMul` 0.25 × wind (staying ≥ spawnEdge inside); loose (cut-off) gems get the full wind.
- **Kite-tail flutter (cosmetic):** every trail item carries `sx, sy`, a damped-spring offset (≤ `flutterMax` 9 px) driven toward
  `wind × flutterGain × (0.3 + 0.7·i/n)` plus a small sideways flutter sine; the renderer draws at `(x+sx, y+sy)`. Collisions
  (bonk) use `(x, y)` (the path), so the flutter never causes a bonk.
- No wind while `state` is 'ready'/'cleared'? — The breeze keeps blowing (×0.35) but no gusts fire outside 'playing'.

- Events: `start`, `biome`, `go`, `note`, `regrab`, `bonk`, `bounce`, `flip` (= hop take-off), `land`, `flipready`, `loosegone`,
  `songdone`, `cleared {bonus, level}`, `dead {score}`, **`gustwarn`**, **`gust`**.

### 5.2 `FK.Weather` — `new FK.Weather({width,height,seed})`, `setBiome(b,{instant})`, `resize(w,h)`, `update(dt, {hero, wind})`, `burst(sprite,x,y,n)`, `particles[] {sprite,x,y,size,rot,flipX,alpha,layer:'back'|'front',w?,h?,additive?}`, `ambient {tint, fog}`.
All four planets follow `env.wind` (from the world) — streaks always slide with it (count/alpha ∝ strength):
- **Moon Meadow (0)**: `glint` star dust twinkling (back), `wisp`s (little clouds) drifting with the wind, occasional `sparkle`.
- **Mars Sunset (1)**: `dust` motes tumbling with the wind (2 depth layers), `seed` fluff floating (pendulum sway + wind).
- **Saturn Rings (2)**: `ringbit`s tumbling across with the wind (spin), more `streak`s, a few `glint`s.
- **Neptune Night (3)**: `snow` ice crystals in 3 depth layers drifting with the wind, `glint` stars twinkling (additive).
- Fen: a small `wisp` puff trail every ~0.3 s while flying; on hop take-off and landing a `puff` burst + an air `ripple` ring
  (the world's `hero.jump`/`z` drive this; the renderer does NOT burst for 'flip' / 'land').
- `burst(sprite, x, y, n ≤ 12)`: `'puff' | 'ripple' | 'sparkle' | 'wisp'`.
- `ambient`: moon lilac 0.05 / fog 0.02; mars warm pink 0.05 / 0.03; saturn gold 0.04 / 0.02; neptune deep blue 0.10 / 0.05.
- Sprite names the renderer loads: `glint wisp dust seed ringbit snow streak ripple sparkle puff` (all in `particles/` except
  `puff`, which the renderer maps to `puff.svg`).

### 5.3 `FK.Bot` — `new FK.Bot(world, {skill, seed})`, `bot.step(dt)`; steers to the nearest-best gem (loose ones first), avoids its tail with look-ahead along its turning arc (accounting for the current wind drift), hops when a bonk is imminent; skill < 1 adds reaction delay and aim noise.

### 5.4 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N`; `window.FK.debug` → `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), gustNow(angle) }`.

## 6. HUD and wind feedback (integration)
- HUD: hearts · song bar (kite icon + count) · **wind badge** (an arrow in a round badge pointing where the wind blows, length ∝ strength; during `gustWarn` it shows the NEXT direction blinking) · pause · sound.
- **Breezy** on the top cloud bank (wide screens; narrow screens: next to the wind badge, small): `breezy.svg` normally, turns
  (flipX) toward the new direction and switches to `breezy_blow.svg` during `gustwarn` + 0.6 s after `gust`, puffs `puff` clouds
  out of his mouth along the new direction on `gust`, plus a short "Whoosh!" call-out with an arrow (never over Fen).
- Kite string: a thin curved line (2 px, white 70 % with a dark 25 % under-stroke) from Fen's paw anchor through the tail gems.
- `windsock.svg` drawn live on the cloud banks (2–3 spots) in every level.

## 7. Customisation slots
`hero` (Fen, all frames; procedural bob/lean keeps it alive), `note` (the gem: all gems use it, a coloured ring shows the kind), `bg_moon|bg_mars|bg_saturn|bg_neptune` (replaces the sky tile).

## 8. Performance rules / Mobile
Unchanged from the scaffold: pre-render the static background (tiles + border + decor) once per level and size, blit pixel-exact; render interpolation; pre-warm the next level in idle time; backing store capped (desktop 1920×1080, touch 3.2 MP) + adaptive quality; mobile layer + `shared/daily-mobile/apply.py`.

## QA fixes applied (2026-12-18)
From `docs/reports/visual.md`, `functional.md` and `playtest.md`:
- **Breezy** faces the gust target (`w._windT`) after a gust instead of the slowly eased wind, so he never blows out of the back of his head; on narrow screens (arena ≤ 700 px wide) a small Breezy (62 px) sits in the top-left corner of the sky, and gems never spawn under him.
- **Kite string**: tail gems drawn at ×0.8, the string drawn over them through their bows (4.2 / 2.2 px), and it stops at a gem still flying in (no long line across the sky on a catch). `flutterMax` 9 → 16, `flutterGain` 0.25 → 0.4, so the tail visibly streams downwind.
- **Wind badge**: during the warning only the next arrow, blinking yellow; afterwards the gust direction with the current strength.
- **Phones**: song bar 96 instead of 130 on narrow screens, the score never under 18 px and on a dark plate; the planet moved to 0.39 × the top bank (clear of the badge on iPhone landscape); the bottom-bank planet is a no-spawn zone.
- **Hard**: `bounceGrace` 0 → 0.8 s (35–64 % of Hard bonks came right after a bank bounce; casual-adult deaths in 8 min 58/60 → 37/60). Hard `windPush` stays 34 (30 made no difference).
- Home-screen icons re-rendered from the new `icon.svg`; `app/go.mod` module renamed; late-loading art keyed on the planet names.
- **Skipped (P3)**: "+N" pop-ups near Fen, Neptune planet contrast, emerald vs ruby under deuteranopia (shapes still differ), loose-gem ring on light skies, landing squash, small slot overflows on iPhone SE.
