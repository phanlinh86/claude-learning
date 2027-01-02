# Tuck's Egg Parade — Design Spec (contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace: **`window.TE`**. Classic scripts, no build step. Storage prefix `tep:`.
Scaffold: a copy of `projects/daily-game/fox-cloud-kite` (same snake engine, mobile layer, Go wrapper, tests; QA'd 2026-12-18).
The golden item is ported from `projects/daily-game/puffin-reef-parade` (golden sea star, QA'd 2026-11-17) and reworked as a rolling egg.
Internal names kept where they still fit: `w.hero` = Tuck, `w.notes` / `note` events = eggs in the moss, `w.trail` = the egg parade,
`biome` = chapter, `flip` / `action()` = **hop**. The scaffold's **wind, gusts, Breezy, windsocks and the wind badge are removed**.

## 1. Lessons from snake games (keep / change)
| Classic Snake / slither-style | Tuck's Egg Parade |
|---|---|
| Grid, 4 directions, instant 90° turns | **Smooth waddling** with a turn rate (min radius ≈ 36 px), touch-friendly (waddle toward the finger) |
| Walls kill | The bushes are soft: Tuck **bounces** off, no damage |
| Biting your tail = game over | A **bonk** costs a heart and breaks the parade; cut-off eggs **roll** away and can be re-caught for 4 s |
| No escape tool | **Hop** (0.65 s, 3 s recharge) passes over the parade |
| Food just sits there | **Golden egg** (the twist): dropped by Lumi the fairy, rolls away on a wobbly egg roll, worth 5 |
| Endless sameness | 4 storybook chapters, each a "lullaby" of N eggs with its own tune; a page turn between them |
| Food is abstract | Each egg plays the next note; at chapter end the parade **hatches** into chicks that fly to the nest |

## 2. Screen & coordinates
- Logical canvas `VW × VH` (desktop 960 × 540; mobile rules §8). y down; px; seconds. Static scene (no scrolling).
- **World coordinates = logical canvas coordinates.** `world.setArena(x0, y0, x1, y1, avoid)`; default `(28, 76, 932, 516)`.
- The camera looks **straight down on a mossy forest clearing**. `z` = height above the moss. Tuck has a soft shadow; on a **hop**
  (`hero.z > 0`) she is drawn up to ×1.35 bigger and her shadow shrinks/fades and slides down-right (light from the top-left).
- Draw order: moss tiles → bush/fern border (rotated strip) → decor (incl. the chapter landmark) → nest + Lumi (top bank) →
  back particles → shadows → eggs in the moss (incl. the golden egg) → parade + Tuck (Tuck drawn last; bigger while hopping) →
  front particles → fx (sparkles, chicks, pop-ups) → HUD → page-turn overlay.

## 3. Art style guide (ALL art agents)
Original hand-written SVG only (web search is for inspiration; never copy or trace; no known characters/brands — in particular
Tuck must not resemble any known penguin mascot/character: give her a round chick-like body, a red knitted scarf with a white
stripe, and a tiny leaf on her head). Flat cartoon, rounded shapes, big friendly eyes, one-step cel shading + one highlight,
outline ≈ 3 px (in the 100-unit box) in a dark tone of the fill (never pure black). No `<text>`, fonts, scripts, heavy blur filters,
or external refs. Transparent backgrounds (except `icon.svg` and the opaque `ground.svg` tiles).
**View:** top-down-ish (seen from slightly above so faces read). Tuck faces **right** by default (code flips for left).
Colour separation: the moss floors are soft, low-contrast; Tuck (navy `#2b3a5c` back, white belly, orange `#ff9a2e` beak/feet,
red `#e5484d` scarf) and the eggs (saturated, dark outline) must pop on **all four** floors; the border bushes are softer and
lower contrast than Tuck.

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Characters & items (character artist) — `tools/art-characters/gen.js`
| File | viewBox | Drawn size | Anchor / notes |
|---|---|---|---|
| `tuck_idle.svg`, `tuck_happy.svg`, `tuck_ouch.svg`, `tuck_jump.svg` | 0 0 100 100 | 64 × 64 | **Tuck**, a chubby round little penguin, facing right, seen from slightly above. Body centre (50, 54), feet at y ≈ 88, head ≈ (54, 32). Navy back/head, white face-mask and belly, orange beak + feet, red knitted scarf with a white stripe (scarf end flutters behind, left), a tiny green leaf on top of the head, rosy cheeks, big friendly eyes. Frames share identical body geometry: idle (smile), happy (eyes ^^, open beak, flippers up), ouch (dizzy swirl eyes, wobbly beak — cute, not hurt), jump (excited, flippers spread wide, feet tucked). |
| `egg_0.svg` … `egg_3.svg` | 0 0 48 48 | 30 × 34 | **sleepy fairy-bird eggs**, centre (24, 25), egg shape (narrower top), upright, with a tiny sleepy face (closed-eye smile, blush). Colours AND patterns differ (colour-blind safe): **0 pink `#ff7fa8` with white polka dots**, **1 sky-blue `#5ab8ff` with a white zigzag band**, **2 lilac `#b48cff` with little white stars**, **3 coral-orange `#ff8a4c` with cream horizontal stripes**. Dark outline in a dark tone of each colour. |
| `egg_gold.svg` | 0 0 48 48 | 36 × 40 | the **golden egg**: rich metallic gold `#ffcf2e` with a lighter gleam band, a white shine, little 4-point sparkle glints on the shell, an excited awake face (open eyes, grin); outline `#a26a00`. Must be clearly richer than the four normal eggs. |
| `chick.svg` | 0 0 64 64 | 40 × 40 | a fluffy baby chick popping out of the bottom half of an eggshell, wings up, happy; body **white/very light cream** so the renderer can tint it per egg colour (`multiply`-safe: light fill, coloured outline `#8a6a3a`). Shell half at y 40–58, chick centre (32, 30). |
| `chick_fly.svg` | 0 0 64 64 | 40 × 40 | the same chick without the shell, wings spread flapping, flying up-right. |
| `fairy.svg`, `fairy_wave.svg` | 0 0 120 120 | 64 × 64 | **Lumi**, a tiny forest fairy, facing right: round face, a bluebell-flower cap, a leaf dress, rosy cheeks, holding a star wand. Body centre (60, 64). **No wings in this file** (drawn separately so they can flap). `fairy_wave` = same geometry, wand raised high with the star tip at **(96, 24)** = the wand tip (in `fairy` the tip is at (92, 50)). |
| `fairy_wing.svg` | 0 0 64 64 | 40 × 40 | one dragonfly-like wing, pale mint/white with a soft outline `#6fa89a`, root at **(8, 56)** (attach point), pointing up-right. The renderer mirrors it and flaps it (scaleX) at the fairy's back ≈ (48, 56) of the fairy box. |
| `nest.svg` | 0 0 160 100 | 120 × 75 | a cosy round twig nest seen from slightly above (woven brown twigs `#9a6a3c`, moss tufts, a little flower), empty inside (dark warm inner bowl), base y ≈ 92. Sits on the top bank. |
| `heart_full.svg`, `heart_empty.svg` | 0 0 48 48 | 28 | HUD hearts (empty = pale outline). |
| `flip.svg` | 0 0 48 48 | 40 | hop-button icon: two tiny penguin footprints with an up-curving arrow over a dotted line (no text). |
| `songbar.svg` | 0 0 64 64 | 44 | HUD icon: an open storybook with a small egg on it. |
| `puff.svg` | 0 0 64 64 | 48 | a soft round dust/moss puff, **white/very light grey only** (the renderer tints it). |
| `icon.svg` | 0 0 256 256 | app icon | Tuck waddling with three coloured eggs behind her in a row and the golden egg glinting, mossy green background, a toadstool corner; readable at 32 px; **opaque full-bleed background**. |

### 4.2 Chapters (environment artist) — `biomes/<ring|brook|hollow|glade>/`, `tools/art-environment/gen.js`
| File | viewBox | Use |
|---|---|---|
| `ground.svg` | 0 0 512 512 | **opaque**, **seamlessly tileable in x and y**: the forest floor seen from above — soft moss with faint clover/leaf shapes and a few tiny flowers/specks. Low contrast, calm. ring = fresh spring moss `#a9d98a`-ish; brook = cool mint-sage `#a8d6c6` with faint pebble ovals; hollow = warm honey-amber moss `#e6c98a` with faint fallen-leaf shapes; glade = deep moonlit blue-violet moss `#34477e` with faint silver dew dots (darker; Tuck and eggs must still pop). Avoid large areas in the egg colours. |
| `edge.svg` | 0 0 512 72 | transparent, **horizontally tileable** border strip seen from above: rounded bushes, fern fronds, little toadstools and roots; **bottom edge (y≈56–72) faces the play area** (soft lobes with a light rim). Solid enough to read as a wall. Tinted per chapter: ring fresh greens + pink toadstools, brook blue-greens + bluebells, hollow olive/amber + orange leaves, glade deep teal-blue with glowing cyan mushroom caps. |
| `decor_0.svg` … `decor_3.svg` | 0 0 128 128 | transparent props sitting on the banks, base at y≈112. **decor_0 = the chapter landmark**: ring a big friendly toadstool cottage (round door, window); brook a little arched stone bridge over a blue brook stub with bluebells; hollow a hollow tree stump with a honey pot and a tiny door; glade a lantern tree with a crescent-moon lantern and glowing mushrooms. decor_1–3: fairy-forest props (a fairy door in a root, a snail shell house, an acorn lamp, a flower cluster, a mushroom trio, a lantern on a stick…) recoloured per chapter. |

### 4.3 Particles — `particles/` (viewBox 0 0 32 32 unless stated, centred, transparent edges)
`petal.svg` (a pink blossom petal), `pollen.svg` (a soft gold mote), `dew.svg` (a tiny blue-white water drop glint),
`bluepetal.svg` (a bluebell petal), `leaf.svg` (an amber/orange autumn leaf with a stem), `firefly.svg` (a soft yellow-green glow
dot with a bright core — used additive), `glint.svg` (4-point twinkle, white-gold), `sparkle.svg` (4-point sparkle, gold),
`ripple.svg` (thin white ring, open), `shell.svg` (a small eggshell fragment with a zigzag edge, **white/cream** so it can be tinted),
`feather.svg` (a tiny fluffy down feather, white). `puff.svg` is in 4.1.

## 5. Code architecture (`game/js/`)
`rng.js` `world.js` `weather.js` `bot.js` **[mechanics]** · `storage.js` `assets.js` `audio.js` `render.js` `ui.js` `main.js` `extras.js` **[integration]**

### 5.1 `TE.World` (headless, deterministic for seed + inputs, fixed sub-steps 1/120 s)
Same API as the scaffold (`docs/MECHANICS.md`) **minus all wind**, plus the golden egg, egg rocking and hatching:
```js
TE.CONFIG, TE.DIFFICULTY {easy, normal, hard}, TE.BIOMES = ['The Mushroom Ring','The Bluebell Brook','The Honey Hollow','The Moonlit Glade']
const w = new TE.World({ seed, config }); w.setArena(x0,y0,x1,y1,avoid); w.reset(); w.startLevel(i);
w.setDir(dx,dy); w.setTarget(x,y|null); w.action(); w.update(dt); w.drainEvents(); w.getState();
w.state 'ready' | 'playing' | 'cleared' | 'dead';  w.level, w.biome, w.lap, w.time, w.levelTime
w.score, w.hearts, w.heartsMax, w.song, w.songTarget, w.notesTotal, w.bonks, w.flips, w.golds, w.goldMissed
w.hero  { x, y, heading, speed, turn, lean, jump, z, flip, dizzy, invuln, frame, facing, waddle, _px, _py }
w.trail [{ x, y, kind, gold, worth, z, phase, pop, rock, _px, _py }]   // parade, index 0 right behind Tuck
w.notes [{ id, x, y, kind, gold, t, state 'spawn'|'idle'|'loose'|'flee'|'hide', life, vx, vy, z, vz, heading, rot, _px, _py }]
w.goldWarn   // null, or { x, y, t } during the 1.2 s before a golden egg appears at (x, y) (t counts down)
w.goldNow()  // the live golden egg (state 'spawn'|'flee'|'hide') or null;  w.spawnGold() test hook
```
- **Hero waddle:** `hero.waddle` = step phase in radians, advancing with distance walked (≈ one step per 22 px, so it slows when
  Tuck slows); the renderer sways Tuck ±6° and bobs 2 px from it.
- **Egg rocking (parade):** every trail item carries `rock` (radians, ≤ `rockMax` 0.35), a damped spring (ω ≈ 9/s, ζ ≈ 0.35) driven by
  the sideways (centripetal) acceleration along the path at that egg plus a small waddle-synced nudge (each egg lagging a little
  behind the one before), so eggs lean out on turns and rock back and forth like real eggs. The renderer rotates the sprite by
  `rock` about its bottom. Collisions use `(x, y)`.
- **Loose (cut-off) eggs roll:** a loose egg gets an outward velocity and a small hop (`z`, `vz`, gravity, a soft bounce), then
  **rolls**: `rot` += `v / rollR` (rollR ≈ 11 px) with rolling friction, and because an egg is lopsided its path curves
  (heading drift ∝ sin(rot)) and its speed pulses a little with each half turn. Bushes bounce it (restitution 0.5). Loose eggs never break.
- **Golden egg (the twist, ported from puffin-reef-parade's golden sea star):** at most one at a time (a `notes` item with
  `gold: true`). First after `goldFirst` 10 s of 'playing' per level, then `goldEvery` 18 s after the previous one was caught or hid.
  `goldLead` 1.2 s before it appears: `w.goldWarn = {x,y,t}` + event `goldwarn {x, y, lead}` (spot ≥ 160 px from Tuck, ≥ 60 px
  inside the arena, not under the nest/HUD avoid zones), so Lumi can fly there. Then event `goldspawn {x,y}`, state 'spawn'
  0.4 s (wobbles in place), then 'flee': it **rolls away** from Tuck (wander when far, turns away within `goldFear` ≈ 170 px),
  target speed `goldSpeed` ≈ 0.42 × Tuck's speed (Easy 0.32), eased acceleration, wall-aware (slides along bushes, darts out of
  corners, never pinned), and its motion is an egg roll: `rot` advances with distance, heading wobbles with the lopsided roll and
  speed pulses ±20 % with each half turn. Lifetime `goldLife` 9 s (Easy 11); the renderer blinks it when `life < 2`; then state
  'hide' 0.5 s (Lumi twinkles it back, cannot be caught), event `goldhide {x,y}`, removed, `goldMissed++`.
  Catching it: song += `goldWorth` 5 (capped at songTarget), points = egg points × `goldMul` 5, a golden egg joins the parade
  (`worth` 5, `gold: true`), events `note {gold:true, points, worth:5}` + `gold {x,y,points}`, `golds++`. A cut-off golden egg stays
  gold; re-grabbing it gives 5 points like any loose egg. Normal eggs never spawn gold.
- **Hatch:** on level clear the world emits `hatch { eggs: [{x, y, kind, gold}] }` (the parade at that moment, before it is
  cleared) together with `cleared`.
- Events: `start`, `biome`, `go`, `note`, `gold`, `goldwarn`, `goldspawn`, `goldhide`, `regrab`, `bonk`, `bounce`, `flip` (= hop
  take-off), `land`, `flipready`, `loosegone`, `songdone`, `hatch`, `cleared {bonus, level}`, `dead {score}`.
  (Removed: `gustwarn`, `gust`; `w.wind`, `w.windNext`, `w.gustWarn`, `_windT` are gone.)

### 5.2 `TE.Weather` — `new TE.Weather({width,height,seed})`, `setBiome(b,{instant})`, `resize(w,h)`, `update(dt, {hero})`, `burst(sprite,x,y,n)`, `particles[] {sprite,x,y,size,rot,flipX,alpha,layer:'back'|'front',w?,h?,additive?,tint?}`, `ambient {tint, fog}`.
No wind. Each chapter has a gentle breeze of its own (a slow sine drift, cosmetic only):
- **The Mushroom Ring (0)**: `petal`s drifting down with a flutter (pendulum sway + spin, 2 depth layers), `pollen` motes floating.
- **The Bluebell Brook (1)**: `bluepetal`s floating in slow curls, `dew` glints twinkling (back), a few `glint`s.
- **The Honey Hollow (2)**: `leaf`s tumbling with a pendulum sway, flipping (flipX) at the ends of each swing, slow zig-zag sink, `pollen`.
- **The Moonlit Glade (3)**: `firefly`s (additive) in 3 depth layers, wandering on smooth noise paths and blinking (alpha pulse), `glint` stars.
- Tuck: a tiny `puff` of moss dust every other step while waddling (from `hero.waddle`); on hop take-off and landing a `puff` burst +
  a `ripple` ring (driven by `hero.jump`/`z`; the renderer does NOT burst for 'flip' / 'land').
- `burst(sprite, x, y, n ≤ 12)`: `'puff' | 'ripple' | 'sparkle' | 'shell' | 'feather' | 'glint'`. Shell bits fly out in ballistic arcs
  with spin and fade (the renderer tints them via `tint`).
- `ambient`: ring warm 0.03 / fog 0.02; brook cool 0.04 / 0.03; hollow amber 0.06 / 0.03; glade deep blue 0.12 / 0.05.
- Sprite names the renderer loads: `petal pollen dew bluepetal leaf firefly glint sparkle ripple shell feather puff` (all in
  `particles/` except `puff`, which maps to `puff.svg`).

### 5.3 `TE.Bot` — `new TE.Bot(world, {skill, seed})`, `bot.step(dt)`; steers to the best egg (golden first when reachable before it hides — predict where it will roll — loose next), avoids its parade with look-ahead along its turning arc, hops when a bonk is imminent; skill < 1 adds reaction delay and aim noise. `bot.stats`.

### 5.4 Test hooks
URL `?speed=N&bot=1&skill=S&autostart=1&autorestart=1&seed=N&mute=1&debug=1&level=N`; `window.TE.debug` → `{ world, weather, mode, stats, getState(), setSpeed(n), startGame(), setBot(on, skill), setAutoRestart(on), gotoLevel(i), goldNow() }`.

## 6. HUD and feedback (integration)
- HUD: hearts · lullaby bar (storybook icon + count) · golden-egg counter (small gold egg + ×N, faded until the first catch) · pause · sound.
- **Nest + Lumi** on the top bank (wide screens centre-right; narrow screens: small, top-left corner of the clearing, a no-spawn zone).
  Lumi hovers by the nest (bob + flapping wings). On `goldwarn` she flies to the spot on a smooth curve (Hermite, banking), waves
  her wand (`fairy_wave`) with a sparkle ring growing on the moss; on `goldspawn` a sparkle burst; then she flies back. On
  `goldhide` she zips to the egg and it twinkles away. A "Golden egg!" call-out on spawn (never over Tuck).
- **Hatch finale** (`hatch`): one by one along the parade (0.12 s apart) each egg wobbles, cracks (shell burst tinted with its colour),
  a chick (`chick.svg` tinted lightly toward the egg colour; gold = gold) pops up, then `chick_fly` flaps in an arc to the nest.
- **Page turn** between chapters: the old chapter is captured and drawn as a page curling from the right edge to the left
  (a page shape with a soft shadow along the fold), revealing the new chapter beneath; a "Chapter N: <name>" banner after.
- Pop-ups: "+N" above and behind Tuck; "+5!" in gold for a golden catch.

## 7. Customisation slots
`hero` (Tuck, all frames; procedural waddle/bob/lean keeps it alive), `note` (the egg: all eggs use it, a coloured ring shows the kind; gold gets a gold ring + sparkle), `bg_ring|bg_brook|bg_hollow|bg_glade` (replaces the moss tile).

## 8. Performance rules / Mobile
Unchanged from the scaffold: pre-render the static background (tiles + border + decor) once per level and size, blit pixel-exact; render interpolation; pre-warm the next level in idle time; backing store capped (desktop 1920×1080, touch 3.2 MP) + adaptive quality; mobile layer + `shared/daily-mobile/apply.py`.

## QA fixes applied (2027-01-02)
From `docs/reports/visual.md`, `functional.md` and `playtest.md`:
- **Hatch finale**: parade eggs stay visible while they wait their turn to hatch (no blink-out); chicks drawn at 52 px with stronger tints (`#ffb8cf #aedcff #d2c2ff #ffc9a3`), flight shrink 0.25.
- **Pop-ups** sit behind Tuck along her heading (48 px back, 40 px up; "+5!" 70 px up); "The lullaby is done!" / heart bonus go to the half of the screen Tuck is not in.
- **Phones**: the small nest at `arena.y0 + 44`, Lumi beside it (below the hearts plate), no-spawn zone `r 62`; bottom-bank props and the landmark clamped on screen.
- **Golden-egg warning ring**: bigger (14 → 40 px), gold fill, dark under-stroke, animated dash, 20 px glints. The golden-egg HUD counter pulses on a golden catch; it is always shown (faded ×0 until the first catch) so the HUD never shifts.
- **Fireflies** brighter and bigger (alpha floor 0.3, sizes 11–15 / 17–23).
- **Lumi's wand sparkles** are shed from `update()` (they piled up while paused); a new warning cancels her pending return.
- **Golden egg (playtest)**: Normal `goldLead 0.9, goldMinDist 240, goldLife 10`; Hard `goldLead 0.8, goldMinDist 240`; Easy `goldLife 13, goldSpeed 0.28` — it can no longer appear under Tuck, and is easier to catch for little ones.
- `manifest.webmanifest` description, README and CLAUDE.md rewritten for this game.
- **Skipped (P3)**: parade egg overlap, page-turn layering (new chapter's eggs over the old page), the chapter banner over the nest on phones, tagline width on iPad, golden-egg contrast on Honey Hollow, long chapter names on Change Pictures in iPhone landscape. Pacing for adults on Normal (15–18 s chapters) is set by the REQUIREMENT's lullaby lengths; left as is.
