# Tofu's Cupcake Skyline — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace `window.TCS`. Storage prefix `tcs:`. Exe `TofusCupcakeSkyline.exe`, port 47647.
Scaffolded from `../kitten-apple-castle` (same genre, proven code, mobile layer). Everything below overrides it.
Fantasy in one sentence: **it must FEEL like dropping a soft, heavy bakery box that plops onto a wobbly tower high over a sleepy city — and when the magnet is on, the box curves in like it wants to land in the middle.**

## 1. Lessons from stack games (keep / change)
| Reference idea (Tower Bloxx, "Stack", crane drop games) | Keep | Change for us |
|---|---|---|
| A swinging crane above the tower, one tap to release | ✔ | Tofu's balloon swings with smooth sine motion (eases at the edges like a pendulum) |
| The tower sways and leans | ✔ | real centre-of-mass rule + damped spring sway; perfect drops never add lean |
| "Stack" trims the overhang | ✘ | boxes land whole or tip off when their centre is past the edge |
| Instant game over | ✘ | 3 hearts (Easy 5); 5 cupcakes = a birthday cake = +1 heart |
| Perfect combo | ✔ | perfect snaps to centre, ding pitch rises, hangs a fairy-light bulb (decoration) |
| Power-ups | ✔ | one: the **magnet** (3 magnetic drops) — physical lateral pull, not a teleport |
| Endless, same look | ✘ | four planets (rooftops) with a box goal each, endless loops |

**Kitten-apple-castle → this game, removed:** the day-to-night darkness twist. `world.light` is always 1, there is no darkness layer, no glow apples, no `lit` noise. Lantern bulbs stay as decoration only.

## 2. Screen, camera & coordinates
Unchanged from the scaffold (`World.computeLayout` / `setLayout`): logical view `VW×VH`; px, seconds, y down; world coords with `screenY = worldY − camY`. `layout {width, height, portrait, unit, groundY, saucerScreenY, topLine, crateW0, crateH0, swingA, cx}`. Base (rooftop plinth) at `cx`, width `2.4·unit`, height `0.64·unit`.

## 3. Internal names (kept from the scaffold to avoid churn)
| Game word | Code name |
|---|---|
| Tofu's balloon | `world.saucer`, assets `tofu_*` |
| bakery box | `crate`, assets `box_0..3` |
| cupcake | `apple`, `world.apples`, `appleList`, event `apple`; assets `cupcake_0/1` |
| birthday cake (+1 heart) | `pie`, `pieApples`, event `pie`; asset `cake` |
| Zib the alien (goal visitor) | `world.ghost`, events `ghost`/`goal`; assets `zib`, `zib_wave` |
| fairy-light bulb (Perfect) | `crate.lantern`, asset `lantern` |
| goal marker | `flag` (a little beacon antenna) |
| planets | zones `moon`, `mars`, `saturn`, `neptune` |
| magnet power-up | `world.magnet`, `magnetList`, asset `magnet` (new) |

## 4. Art style guide (ALL art agents)
Original hand-written SVG only (web search for inspiration only; never copy or trace; no known characters, brands or mascots — Tofu must not resemble Po (Kung Fu Panda), We Bare Bears' Panda, or any brand panda; Zib must not resemble any famous alien (no Toy Story "little green men" three-eye look, no E.T., no Stitch). Flat cartoon, rounded shapes, big friendly eyes, one-step cel shading + one highlight, outline ≈ 3 px (viewBox units) in a dark tone of the fill (never pure black — panda black is `#2f2a3a`, outline `#1e1a28`). Nothing scary. No `<text>`, fonts, scripts, `<image>`, external refs. `width`/`height` = viewBox. Transparent background unless stated.
**Colour separation:** boxes are bright pastel bakery boxes (see 5.1) with white ribbon; cupcakes have a golden paper cup `#f2b84b` and a pink frosting swirl `#ff8fc8` with a cherry; the magnet is red `#ff4d5e` with silver tips `#e6ecf5`; Tofu's balloon is coral/cream stripes `#ff8a73`/`#fff1dc` with a wicker basket `#c98a4b`. Backgrounds are **night scenes, desaturated and darker** than the gameplay objects (deep blues/violets, windows warm yellow but small); the column above the base (x = cx ± 1.5·unit) stays calm in `far` (no bright props there). Night is never black: the darkest sky is `#1c2350`-ish.

## 5. Assets (paths relative to `game/assets/default/`; the scaffold's old files are deleted)
### 5.1 Characters & items (character artist)
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `tofu_idle.svg`, `tofu_drop.svg`, `tofu_happy.svg`, `tofu_oops.svg` | 0 0 160 160 | `1.55·unit` square | Tofu riding a small hot-air balloon. Layout in the viewBox: a round striped balloon envelope (coral/cream vertical stripes, a little star patch) at top, y ≈ 2–64, x ≈ 34–126; 4 thin ropes y 60–84; a wicker basket y ≈ 96–130, x ≈ 52–108; Tofu (a round chubby panda: white face `#fbf8f3`, black ear and eye patches `#2f2a3a`, pink cheeks, tiny smile, a little white baker's hat) shows head + paws above the basket rim, head centred ≈ (80, 84). **Body centre (80, 78). Hook/emitter at (80, 140)**: a short rope with a small brass hook hangs from the basket bottom to y 140. Frames: idle (smile); drop (paws on the rope, "o" mouth); happy (^^ eyes, open smile, paws up); oops (eyes squeezed, wavy mouth, sweat drop, hat tilted). Balloon + basket geometry identical in all frames. |
| `beam.svg` | 0 0 80 120 | stretched from hook to box top | soft violet-blue **magnet field** cone used only while the magnet is active: translucent `#9fb6ff`, narrow at top (x 30–50) wide at bottom, 3 faint arc rings, alpha ≤ 0.45, no outline. |
| `box_0.svg` … `box_3.svg` | 0 0 120 80 | `crateW × crateH` (fills the viewBox) | bakery boxes seen from the front, flat top (they stack on it), rounded corners r ≤ 8, 3 px outline inset 1.5 px; full-box silhouette. A white ribbon band vertically through the middle with a tiny bow at the top edge (bow must stay within y ≥ 0 and not raise the silhouette more than 6 px), a small cupcake/star stencil on one side. 0 strawberry pink `#ff9ec4`; 1 mint `#7fe0c2`; 2 lemon `#ffe07a`; 3 lilac `#b9a3ff`. No faces. |
| `lantern.svg` | 0 0 48 64 | `0.34·unit × 0.45·unit` | a small round fairy-light bulb / paper lantern hanging from a hook at (24, 0): warm `#ffd66b` glowing body, bright core. |
| `cupcake_0.svg`, `cupcake_1.svg` | 0 0 64 64 | `0.42·unit` | floating cupcake, centre (32, 34): golden ridged paper cup, pink frosting swirl, rainbow sprinkles, a red cherry with a stem, big highlight. Frame 1 = same, cherry stem flipped / sprinkles shifted (twinkle). |
| `cupcake_glow.svg` | 0 0 64 64 | `0.9·unit` | soft pink-gold halo (radial gradient, alpha ≤ 0.5) drawn under cupcakes (always — it's night). |
| `magnet.svg` | 0 0 64 64 | `0.5·unit` | NEW. A chunky horseshoe magnet, opening down, centre (32, 32): red body, silver tips, a highlight, 2 small sparkle ticks. Cute (may have tiny happy eyes). |
| `base.svg` | 0 0 240 64 | `2.4·unit × 0.64·unit` | a rooftop ledge / chimney-top plinth: brick with a stone cap, a little vent and a potted plant; its flat top is y = 4. |
| `flag.svg` | 0 0 64 128 | `0.6·unit × 1.2·unit` | goal beacon: thin antenna pole from (12,124) up to (12,14) with a round blinking light on top and a small triangular pennant with a cupcake mark. Base anchor (12, 124). |
| `zib.svg`, `zib_wave.svg` | 0 0 96 160 | `0.9·unit × 1.5·unit` | **Zib**: a tiny round mint-teal alien `#7fe8c8` with one antenna ending in a little star, two big eyes, rosy cheeks, sitting in a small round flying saucer (silver-lilac dish `#c9c4ec` with coloured lights) whose glass dome is open; holding an empty cake plate. Centre (48, 80); saucer bottom ≈ y 152. `zib_wave` = same, one arm waving. |
| `heart.svg`, `heart_empty.svg` | 0 0 48 48 | 28 (HUD) | full = pink-red `#ff5c8a` + highlight; empty = outline only, lilac at 50 %. |
| `cake.svg` | 0 0 64 48 | HUD icon 28 | a small birthday cake with pink icing drips and one candle. |
| `icon.svg` | 0 0 256 256 | app icon | Tofu's face in her balloon basket holding a cupcake above 2 stacked boxes, on a round deep-blue night badge with a ringed planet and city silhouette. Readable at 32 px. Opaque full-bleed rounded-square background for home-screen icons. |

### 5.2 Planets (environment artist) — `levels/<zone>/` with zone ∈ `moon`, `mars`, `saturn`, `neptune`
| File | viewBox | Drawn | Notes |
|---|---|---|---|
| `sky.svg` | 0 0 960 540 | full screen height, tiles horizontally, drifts 3 px/s, fixed vertically | **opaque** night gradient with stars and that level's planet (big, friendly, softly glowing, placed off-centre at x ≈ 120–300 or 660–860, y ≈ 60–220): moon = blue-indigo `#1f2a5c`→`#3b4a8a` + a big cream full moon (may smile); mars = plum→rose `#3a1f4a`→`#a0507a` + a red-orange planet; saturn = violet `#2a2060`→`#6a4aa8` + a golden ringed planet; neptune = deep teal `#0f2f4f`→`#2f6f8f` + a blue planet with a faint ring. Tileable. Keep x 380–580 at y 150–540 calm. |
| `far.svg` | 0 0 960 540 | full height, tiles, sinks by `−camY·0.15` | transparent above ≈ y 280; a city skyline silhouette with small warm lit windows, low contrast and darker than the ground: moon = brick terraces, chimneys, a water tower; mars = market square roofs, striped awnings, a bakery with a glowing cupcake sign (no text); saturn = tall towers, a rooftop garden, a park; neptune = harbour cranes, a lighthouse with a soft beam, boats. Tileable. Opaque at y > 500. |
| `ground.svg` | 0 0 960 180 | width `960·unit/100`, repeated, centred (svg x 480 = `cx`), its line y = 40 at world `groundY` | the rooftop we build on: surface line at **y = 40**, flat and clear for x 300–660; opaque below. Side props on the surface (never above y 0): moon = chimney, TV antenna, a sleeping cat curled on a vent, potted plants; mars = string lights, deck chairs, a small telescope; saturn = garden boxes with flowers, a bench, a fairy-light arch; neptune = rooftop with a water tank, a seagull-friendly perch, a little satellite dish. Report `groundBottom` hex per zone. |

### 5.3 Particles — `particles/` (viewBox 0 0 32 32, centred, transparent edges)
`star`, `sparkle`, `puff` (soft white), `heart`, `spark` (warm spark), `crumb` (cupcake crumb / sprinkle burst bit), `sprinkle` (a single rounded candy sprinkle bar, pink — the renderer may tint/rotate), `firefly` (yellow-green glow dot with halo), `skylantern` (small glowing paper sky lantern), `snow` (soft snowflake), `magspark` (small blue-violet magnetic spark / arc), `shoot` (shooting-star streak, tail to the left).

## 6. Code architecture (`game/js/`, classic scripts on `window.TCS`)
`rng.js`, `world.js`, `weather.js`, `bot.js` (mechanics engineer); `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `index.html`, css (integrator). `extras.js` is the shared mobile layer (do not edit).

### 6.1 `TCS.World` — the scaffold's World with these changes
Everything in the scaffold's World still holds (phases, `saucer`, `held`, `crates`, `tower`, `predictLanding`, `swayOffset[Lerp]`, `lanternPos`, `setLayout`, `gotoLevel`, `setTower`, camera, sway, COM topples, assist, apples (=cupcakes), pies (=cakes), ghost (=Zib) goal show, scoring), except:
- **Light removed.** `world.light` is always 1 (keep the field), `dayT = zone + progress` stays (the renderer may use it), `lightTint` = zone key. `lights()` keeps working (renderer uses it for halos only). `predictLanding().lit` is always 1; `CONFIG.darkNoise` removed; `_dark()` false. No glow-apple points: cupcakes score `CONFIG.applePoints` 5, or `CONFIG.magnetApplePoints` 10 when caught by a magnetic box (event `apple` gets `magnet: true`; keep `glow` = same value for compatibility).
- **Zones:** `CONFIG.zones = [{key:'moon', g, swingW, drag, appleChance, goal:10, magnetEvery}, {key:'mars', goal:12}, {key:'saturn', goal:13}, {key:'neptune', goal:15}]` (g/swing/drag like the scaffold's dawn/noon/sunset/night ramp).
- **Magnet power-up (the twist):**
  - `world.magnetList[]` `{id, x, y, prevX, prevY, r, t, rot, state:'float'|'collected'|'gone'}` — at most 1 alive. Spawned in the cupcake band (same band rules as apples, on or near the drop path) when no magnet is alive and `world.magnet.charges === 0`, every `magnetEvery` placed crates (≈5 on Normal; Easy more often via `difficulty.magnetEvery` multiplier), with a deterministic RNG. It bobs and rocks like a cupcake, lives `CONFIG.magnet.life` drops then pops (`{type:'magnetGone'}`).
  - A falling crate whose box overlaps it catches it: event `{type:'magnet', x, y, charges}`; `world.magnet = {charges: CONFIG.magnet.charges (3), active: bool}`.
  - On `drop()`, if `charges > 0`: the released crate gets `crate.magnetic = true`, charges −1, event `{type:'magnetDrop', charges}`. While a magnetic crate falls: horizontal acceleration `ax = k·(targetX − x) − c·vx` toward the tower top's centre (`targetX` = top crate's x + its sway offset, or base cx), with `k`, `c` (critically-damped-ish) in CONFIG scaled by u, capped so a release can't be pulled more than `CONFIG.magnet.reach` crate widths (beyond that the pull fades smoothly to 0). It must look like a curve, not a snap. Also cupcakes within `CONFIG.magnet.pull` units of the falling magnetic crate leave their float, accelerate toward the crate (spring with inherited velocity, curved path) and are caught on contact (normal `apple` event, `magnet:true`).
  - `world.magnet.active` true while charges > 0 or a magnetic crate is falling. `getState()` adds `magnetCharges`, `magnets` (caught count, also in `stats.magnets`).
- **Goal visitor:** unchanged behaviour (ghost = Zib in his saucer floats in from the side, hovers, waves, flies up and away). Rename nothing internally.
- First level (moon) is easy for a 6-year-old; Easy: slow swing, wide boxes, big perfect zone, 5 hearts.

### 6.2 `TCS.Weather` — same API (`setLevel(zone,{instant})`, `resize`, `update(dt, camY)`, `burst`, `particles[]`, `ambient {tint}`), per zone:
- moon = fireflies (wander with smooth noise, blink), twinkle sparkles, a `shoot` shooting star every 6–10 s crossing the upper sky;
- mars = `skylantern`s rising slowly with a gentle sway (back layer mostly, a few front away from the tower column), warm sparkles;
- saturn = `sprinkle`s tumbling down (rotation + side flutter, pendulum-like, varied tints passed as `tint` field) + sparkles;
- neptune = `snow` in 3 depth layers (size/speed/alpha by depth, gentle sideways sway), occasional sparkle.
- `burst(kind, x, y)` kinds used by the renderer: `land`, `perfect`, `miss`, `apple` (crumbs + sparkles), `pie`, `goal`, `magnet` (magspark ring), `magnetDrop`.
- Particles may carry `glow: true` (fireflies, sky lanterns). Front-layer particles avoid `cx ± 1.6·unit`. Bounded counts (< 140).

### 6.3 `TCS.Bot` — as before; the bot also aims at magnets like cupcakes (low priority).

### 6.4 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N&diff=easy|normal|hard`; `window.TCS.debug` → `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), drop(), giveMagnet() }`. Test flags are never saved.

## 7. Rendering (integrator)
No darkness layer. Glow things drawn with `'screen'`/`'lighter'`: lantern bulbs, cupcake halos, fireflies, sky lanterns, lit-window glints. Magnet: the floating magnet bobs with a pulsing ring; while `magnet.charges > 0` Tofu's hook has a blue field sparkle and the `beam` cone shows between hook and held box; a magnetic falling box draws a faint field ring + `magspark` trail; HUD shows 3 magnet dots. HUD: score, hearts, cupcake counter with cake icon (`pieApples`/5), boxes `placed/goal`, a small planet badge.

## 8. Customisation slots
`hero` (custom picture drawn inside a procedural striped balloon basket with bob), `crate` (box), `apple` (cupcake: drawn round with a pink rim; bob + rotate), `bg_moon`, `bg_mars`, `bg_saturn`, `bg_neptune` (a full-scene photo replaces sky+far; the ground strip stays).

## 9. Audio (WebAudio, synthesized)
SFX: drop "whoop", soft cardboard "plop" landing, perfect "plop-ding" rising with combo + a tiny bulb "tink", edge creak, miss "boing-tumble", topple soft clatter, cupcake "nom-pling", cake fanfare (oven ding + party blower), magnet pickup "vwoom-zing", magnetic drop hum sliding up, heart lost, goal: Zib's "bee-boo-bip" happy chirp, level-up, game over gentle tune, best score, click. Music: per planet night lullaby loops (moon music box + soft pads, mars warm marimba swing, saturn dreamy celesta with ring "shimmer", neptune gentle harbour waltz with a far foghorn), crossfade on level change. iOS loudness via `shared/daily-mobile/apply.py` (already in the scaffold's audio.js — keep it).

## 10. Mobile (iPhone / iPad)
Same platform layer as the scaffold: viewport-fit, safe-area probe, both orientations, pointer events with capture, ghost-click guard, kid-proofing, visibilitychange pause, letterbox filled with scenery, home-screen icons from `tools/render_mobile_icons.js`.

## 11. Changes after QA (2026-12-12)
From `docs/reports/functional.md`, `visual.md` and `playtest.md`:
- **Easy balance** (playtest P1): `easy.swing` 0.52 → 0.45, `easy.hearts` 5 → 6, `easy.magnetEvery` 0.6 → 0.4. The 4–6-year-old model's Mars clear rate went 54 → 89 %; Normal/Hard unchanged.
- **Floating cupcakes and magnets** (playtest): they pop only when the tower grows into their *target* float spot (`camTarget + sy`), not their lagging `y`; while they drift up they ride just above the top box. A magnet now really lasts its boxes in landscape.
- **One planet on wide screens** (visual P1-1): `background()` builds `sky2`, the sky tile with the planet covered by sky from 400 svg-px away; `_blitSky` shows the planet only on the copy nearest the screen centre. The planet halo follows the same copy.
- **Mars bakery sign muted** (visual P1-2): dim flat mark, no cherry, glow 0.22, so it no longer looks like a catchable cupcake.
- **Portrait planet** (visual P2-1): `_skyOff` keeps the whole planet on screen.
- **Texts** (visual P2-2): "Magnet ×3!" and "Birthday cake!" sit beside Tofu, not on her balloon.
- **Game over / Score Card** (visual P2-3): no HUD drawn in mode `over`.
- **Small things:** bigger magnet HUD (22 px, glowing dots), the NEW! badge stays on the score box, a dark stroke on "Tofu's" in the logo, How to Play's 5th card spans both columns in landscape (functional P2-1), `go.mod` and `rng.js` headers renamed.
- **Not done:** visual P3-4 (topple text placement), P3-5 (hint panel), P3-6 (landscape camera trade-off), P3-7 (custom near-black background tint), P3-8 (scroll fade); playtest P2 (wider Easy boxes) — optional, left for feedback.
