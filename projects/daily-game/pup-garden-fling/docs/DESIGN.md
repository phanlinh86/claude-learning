# Tinker's Puddle Fling — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace `window.PGF`. Storage prefix `pgf:`. Exe `TinkersPuddleFling.exe`, port 49953 (fallbacks 49963/49973/49983).
Forked from `../kitten-candy-planets/` (slingshot core, UI, mobile layer). Internal names renamed by sed: `fizz→tinker`, `meteor→cloudlet`, `gem→shell` (shell kinds stay `'fly'|'gold'`, the pickup event stays `fly`), `dock` = the moss pot, `hill` = the crate stack, `treat_*` = the flower that blooms on the pot, `puff()` = umbrella pop.
The gravity-per-planet twist is REMOVED (every floor has g = 1·G). The twist is the **magnet power-up**.
Fantasy in one sentence: **it must FEEL like twanging a garden slingshot and sailing a giggling robot pup through soft rain — "wheee… zzzip! … squish!"**

## 1. Lessons from slingshot games (keep / change)
| Reference (Angry Birds, Paper Toss, carnival slingshots) | Keep | Change for us |
|---|---|---|
| Drag back, release, ballistic arc | ✔ | drag ANYWHERE (small fingers), not only on the hero |
| Dotted trajectory preview | ✔ | long on floor 1, shorter later; it includes the magnet pull |
| Destroy structures, enemies | ✘ | nothing violent: you grab shells and land on a moss pot |
| Limited shots per level | ✘ | hearts; only a puddle splash costs one |
| One mid-air ability per shot | ✔ | umbrella pop: one small lift per flight (API `puff()`) |
| Power-ups (bird abilities) | ✔ | twist: a magnet bubble on the arc gives 3 magnet flings |

## 2. Screen and world (world units u, seconds, y UP)
- World field x ∈ [0, 16], y ∈ [0, 9]; the floor/ground top line is y = 0. 1 u ≈ 1 m. g = 9 u/s² on every floor.
- Renderer: landscape `unit = min(VH/9, VW/16.4)`; world x 0 at screen x `(VW − 16·unit)/2`. Portrait `unit = VW/16.4`, ground at 58 % of VH.
- Slingshot anchor `world.sling` (2.3, 2.9) on the crate stack whose top is y 1.2 (`HILL_X` 4.6 = its right edge).
- The pot's moss top is `dock.top` = 0.55.

## 3. Art style guide (all SVG, 100 % original)
- Hand-written SVG from generator scripts in `tools/art-characters/` and `tools/art-environment/` (node or python, writing into `game/assets/default/`). Contact sheets → `docs/art/`.
- Outline 3 px at viewBox scale, colour = a darker shade of the fill (never pure black), round joins/caps. One-step shading (a flat darker shape lower/right + one small highlight). No filters except soft radial `glow` gradients.
- No `<text>`, fonts, `<script>`, `<image>`, external refs; `xmlns` present; transparent background (except sky layers).
- Palette rules:
  - **Tinker**: a small round robot pup. Body and head **warm silver-white** metal (#eef1f4 with #c3cbd4 shade), **tangerine-orange** floppy metal ears and a round orange chest light, two **red rubber-boot** paws (front pair shows), a short bendy antenna with a **red bulb**, big round friendly **dark navy screen eyes with white glints** (screen face panel in navy #24325a inside the head), a little wagging spring tail. Facing RIGHT. Must not resemble any known robot dog character.
  - **Umbrella** (frame `puff`): a small **red umbrella with white polka dots** popped open above him, held by a robot paw/a little arm from his back; droplets flicking off.
  - **Shells**: scallop shell, **pink-coral (#ff7a9c) with cream ridges** and a small cyan sparkle. **Golden shell**: same geometry, warm gold + white sparkle + halo. Gold/amber is reserved for golden shells and HUD stars.
  - **Magnet bubble**: a translucent pale-cyan soap bubble with a **red horseshoe magnet with silver tips** inside and two little blue zap marks. The magnet effect colour is **electric blue #3fa9ff** (sparks, ring) — never used in backgrounds' play band.
  - **Moss pot (dock)**: a wide shallow **terracotta pot** (#d27a4b, rim #e8946a) filled with a **soft green moss cushion** on top, a **white daisy with yellow centre** in the middle as the bullseye, a few raindrops on the rim.
  - **Cloudlets**: small round **grey-lilac rain clouds** (#c9cbe0, shade #a3a6c6) with sleepy closed eyes, rosy cheeks and 3 short drizzle lines underneath — clearly friendly.
  - Backgrounds: rainy, soft and **lower saturation** than the characters: slate-blue/teal rainy skies, sage greens, warm wood browns. The play band y ∈ [1, 7] stays calm (no busy shapes behind it). No pink-coral where shells float; no electric blue; no saturated red-orange near Tinker's colours.

## 4. Asset table (`game/assets/default/`)
| File | viewBox | Drawn size (u) | Anchor / notes |
|---|---|---|---|
| `tinker_sit.svg`, `tinker_pull.svg`, `tinker_fly.svg`, `tinker_puff.svg`, `tinker_rain.svg`, `tinker_plop.svg`, `tinker_bonk.svg` | 0 0 128 128 | 1.3 × 1.3 | body centre (64, 64) = world position; bottom line y = 108; hit circle r = 0.45 u. All frames share the head/body geometry and face position; facing RIGHT. `sit` calm sitting smile; `pull` crouched/braced, eager squint, ears back; `fly` stretched forward superman-pose, happy open mouth, ears streaming back; `puff` = **umbrella pop**: same as fly + the red polka-dot umbrella open above (inside the 128 box, top ≥ y 2); `rain` = **landed cheer**: standing on the bottom line, both front paws up, eyes happy-closed (^ ^ on the screen); `plop` = **puddle splash**: sitting flattened, a little wet, dizzy-happy face, a few drops; `bonk` = swirly eyes on the screen, antenna wobbling. |
| `shell.svg` | 0 0 64 64 | 0.8 × 0.8 | centre (32, 32); pink-coral scallop, cream ridges, cyan sparkle, soft halo ring |
| `shell_gold.svg` | 0 0 64 64 | 0.8 × 0.8 | same geometry, gold + white sparkle + halo |
| `magnet.svg` | 0 0 64 64 | 0.9 × 0.9 | centre (32, 32); bubble + red horseshoe magnet (also used as the HUD icon at 28 px, must read) |
| `dock.svg` | 0 0 256 128 | width = 2·hw + 0.3 u | the moss pot: moss top line at y 40 (= `dock.top`), surface spans x 16–240, centre x 128, daisy bullseye centred; pot body below to y 128 (= ground), flat base |
| `treat_shed.svg`, `treat_fern.svg`, `treat_pond.svg`, `treat_roof.svg` | 0 0 64 96 | 0.6 × 0.9 | the flower that blooms on the pot after a landing, base centre (32, 96): red tulip / curly fern sprout / pink water lily on a lily pad / a small orange-yellow sunflower with a brown centre. |
| `sling.svg` | 0 0 160 256 | 1.6 × 2.56 | forked apple branch (brown bark, a couple of leaves, one tiny red apple); anchor between prong tips at (80, 50) = `sling`; band tie points (34, 46) and (126, 46) (the band is drawn by the renderer as a green garden hose, colour `#3f9b4f`); base at y 256 |
| `hill.svg` | 0 0 480 220 | 4.8 × 2.2 | a stack of wooden seed crates with a watering can and a few tulip pots, top surface y 40, left edge = world x 0, top at world y 1.2 |
| `cloudlet_0.svg`, `cloudlet_1.svg` | 0 0 96 64 | 1.2 × 0.8 | centre (48, 32), sleepy rain cloud, drizzle lines below; frame 1 = drizzle shifted + eyes blink |
| `heart.svg`, `heart_empty.svg` | 0 0 64 64 | HUD | red rubber-boot-red heart with white glint / empty outline |
| `icon.svg` | 0 0 256 256 | | app icon: Tinker's face + one pink shell, opaque rounded square, rainy teal background with drops |
| `levels/<zone>/sky.svg` | 0 0 960 540 | cover-fit | zones `shed`, `fern`, `pond`, `roof`. The back wall / sky of that floor (keep the top-left 200×80 and top-right 200×80 HUD corners quiet) |
| `levels/<zone>/far.svg` | 0 0 960 300 | width = 16 u·k | far layer on a horizon at y 300; horizontally tileable; transparent above; parallax 0.3 |
| `levels/<zone>/near.svg` | 0 0 960 200 | | nearer details on the line at y 200; tileable; parallax 0.6; ≤ 120 px tall over most of the width |
| `levels/<zone>/ground.svg` | 0 0 960 240 | full width tile | the floor/ground from the top line at y 20 down (shed floorboards, glasshouse tiles with puddles, balcony boards + pond edge, rooftop gravel with puddles); tileable; parallax 1 |
| `levels/palette.json` | | | per zone `{ skyTop, skyBottom, ground, ink, bar }` |
| `particles/*.svg` | 0 0 32 32 | ≤ 0.5 u | `drop` (raindrop), `streak` (thin rain streak, vertical), `ripple` (ellipse ring, seen flat), `splash` (crown of drops), `petal` (pink-white petal), `leaf` (small green leaf), `mote` (warm dust speck), `mist` (soft white wisp), `sparkle`, `star` (twinkle), `puff` (white puff), `spark` (electric-blue zap), `glow` (soft radial white, the only gradient-alpha sprite), `shell` (tiny ambient pink twinkle shell) |

Frames sharing one geometry: all `tinker_*`, `cloudlet_0/1`. Floor names: `Potting Shed`, `Fern Glasshouse`, `Lily Pond Balcony`, `Rooftop Rain Garden`.

## 5. Module contracts

### `PGF.RNG` (`js/rng.js`, exists, unchanged)

### `PGF.World` (`js/world.js`) — headless, deterministic, pixel-free
`new PGF.World({ seed, difficulty: 'easy'|'normal'|'hard', level: 0 })`; `World.CONFIG`, `World.DIFF`, `World.LEVELS`.
`LEVELS[i]` = `{ key, name, x:[a,b], hw, bull, amp, period, cloudlets, PREVIEW }`, keys `shed, fern, pond, roof`. (`g` stays 1 on all; `gravity()` → 9, `gravityK()` → 1 are kept for old callers.)
Methods: `aim(dx, dy)`, `release()` (emits `launch {power, magnet}`), `cancelAim()`, `puff()` = umbrella (once per flight, alias `flutter`), `launchVelocity`, `preview(n, dt)`, `previewCount()`, `update(dt)`, `drainEvents()`, `getState()`, `gotoLevel(i)`, `predictShot(pull, wait, puffAt)`, `levelParams()`, `setSize()` (no-op).
State fields (as in the fork) plus the magnet:
- `phase`: `'aim' | 'fly' | 'land' | 'plop' | 'flop' | 'over'`; `phaseT`.
- `tinker { x, y, vx, vy, px, py, rot, prot, state, size: 1, psize: 1, flightT, puffT, spin, bonkT, squash }` — `state` ∈ `sit pull fly puff rain plop bonk`.
- `sling`, `pull`, `puffed`, `dock { x, px, top, hw, bull, baseX, amp, period, t, wobble }`.
- `shells []` of `{ id, x, y, px, py, kind: 'fly'|'gold', value, t, pulled (bool), vx, vy }` — `pulled` = being drawn in by the magnet (renderer draws a blue trail).
- `cloudlets []` of `{ id, x, y, px, py, vx, r, flap }`.
- NEW `magnetBubble` = null or `{ id, x, y, px, py, t }` (the pickup hanging on the arc).
- NEW `magnetOn` (bool: the current/next flight is magnetised), `magnetShots` (flings left INCLUDING the current flight when flying, the next flights when aiming), `CONFIG.MAG_R` (pull radius, u).
- `score, hearts, maxHearts, shellCount, landings, levelLandings, shots, streak, bestStreak, level, zone, loop, difficulty`.
- `stats { shells, goldShells, landings, bulls, plops, puffs, bumps, hearts, shots, maxStreak, flops, magnets, magnetShells }`.
Events: `pull`, `launch {power, magnet}`, `fly {x, y, value, kind, count, pulled}` (shell collected), `puff`, `bump {x, y}`, `land {x, y, points, bull, streak}`, `plop {x, y}`, `flop`, `heartLost`, `heartGain`, `newShot {retry}`, `levelUp {zone, level, loop}`, `gameOver {score}`, NEW `magnet {x, y, shots}` (bubble picked up), NEW `magnetPull {id, x, y}` (a shell starts curving in), NEW `magnetEnd` (the last magnet fling ended).

**Magnet rules:** a bubble appears on a new shot when `magnetShots === 0`, no bubble is out, and `shotsSinceMagnet ≥ DIFF.magnetEvery` (Easy 3, Normal 4, Hard 5; the first one on the 2nd shot of the game). It sits ON the perfect arc early (arc fraction 0.15–0.4) so a good shot picks it up. Pickup: Tinker within `R_TINKER + 0.4`. On pickup the current flight becomes magnetised immediately and `magnetShots = MAG_SHOTS` (3, this one included); each release while `magnetShots > 0` is magnetised; it ticks down at each flight's outcome. During a magnetised flight every shell within `MAG_R` (Easy 2.9, Normal 2.5, Hard 2.2 u) of Tinker becomes `pulled` and homes on him with a steering law (curving path, not a straight snap): `v += (dir·MAG_SPEED − v)·(1 − e^{−MAG_STEER·h})`, starting with a sideways kick so paths curve. Pulled shells stop bobbing. All of this lives inside `stepFlight()` so preview/predictShot/bot see it. Magnet flings get 2–3 extra off-arc shells (1.3–2.3 u from the arc) so the magnet pays off. Unused bubble disappears when the shot ends.

### `PGF.Weather` (`js/weather.js`)
`new PGF.Weather({ width, height, seed })`, `resize`, `setLevel(zone, {instant})`, `update(dt)`, `burst(kind, x, y, n, opts)` in screen px. Kinds: `plop` (puddle splash: `splash` + `drop`s on gravity arcs + a `ripple`), `fly` (sparkles + glow), `land` (petal confetti; `opts.width`), `bump` (drops + stars), `puff` (umbrella pop: drops flicked off outward + a puff), NEW `magnet` (ring of electric-blue `spark`s + glow), NEW `zip` (a few small sparks at a pulled shell). Ambient per zone: shed → warm `mote`s drifting slowly in the lamp beam + occasional `drop` drips from the top; fern → `mist` wisps sideways in depth layers + slow `drop`s; pond → `streak` rain falling (back + front layers) + `ripple` rings on the ground line + a few `petal`s; roof → slanted heavier `streak` rain + `leaf`s blowing sideways + `ripple`s. `particles []` of `{ sprite, x, y, size, rot, flipX, alpha, layer: 'sky'|'back'|'front' }`. ≤ 180 particles. Front-layer rain must stay faint (alpha ≤ 0.35) so it never hides Tinker or shells.

### `PGF.Bot` (`js/bot.js`)
`new PGF.Bot(world, { skill, seed })`, `step(dt)`: as the fork; when a magnet bubble is out it prefers shots that pass through it (predictShot reports `magnet: true`). skill 1 lands ≥ 95 %.

### Renderer / main (integration — lead developer)
`PGF.Renderer` draws sky, far/near parallax, ground, crate stack + branch sling + green-hose band, the pot (+ the floor's flower blooming after a landing), shells (glow halo; pulled shells get a blue streak), the magnet bubble (bob + shimmer), cloudlets, Tinker (squash/stretch, umbrella when puffing, a blue magnet aura ring while `magnetOn`), preview dots (blue while magnetised), juice, HUD (score, hearts, shell count, floor pill "Floor 2 · Fern Glasshouse", magnet badge with remaining flings pips).

## 6. Test hooks
URL: `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&diff=easy|normal|hard&level=N` (flags never saved).
`window.PGF.debug`: `world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), aim(dx, dy), release(), puff()`, NEW `giveMagnet()` (sets magnetShots = 3 while aiming).
