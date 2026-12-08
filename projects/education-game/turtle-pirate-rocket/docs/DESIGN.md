# Coco's Coconut Rocket — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.CR`**, storage prefix **`cr:`**. Classic `<script>` files, no build step,
node-safe at load (touch the DOM lazily). The code base is a copy of `../../bear-jungle-rocket/` (Bobo's Jungle Rocket) with
`BJ → CR` / `bj: → cr:` already replaced. **Base docs — read them first; when a detail is missing here, do what they do:**
`../../bear-jungle-rocket/docs/{DESIGN,MECHANICS,VOICE}.md` (state machine, hooks, Talk time, help values, pacing, layout, content
tables, speech policy, flight/dock physics, events). The sunny → breezy → rain → rainbow weather (rain streaks, wind, gusts,
rainbow) comes from `../../monkey-rain-garden/game/js/weather.js` and `../../giraffe-farm-wagon/` (same moods).
Target: iPhone + iPad Safari first, portrait and landscape.

## 1. What changes versus Bobo's Jungle Rocket
| Bobo's Jungle Rocket | Coco's Coconut Rocket |
|---|---|
| jungle treetops, sky-isles hover in the sky | **pirate-island lagoon**: a sky strip on top, a **horizon** (`layout.horizonY`), turquoise sea below; little sandy **islands sit IN the sea** and RISE out of the water (water pours off, ripple rings), then bob on the waves (± 3 px, 0.4 Hz, tiny roll) |
| tap the isle → aim 0.45 s → flight | **slingshot**: the rocket rests in a kelp band between two driftwood posts (`layout.sling`). **Pull & release**: touch the rocket (r 120), drag: the rocket follows the finger (spring, clamped to `maxPull` 150 px from the pad), the band stretches, a dotted **aim arc** previews the landing and snaps to the aimed island; release → TWANG → ballistic flight. **Tap an island** = auto-pull (the band pulls itself back towards it in 0.5 s: phase `aim`) → flight. Both count the same. |
| powered curve flight, rocket stays on the isle | **ballistic arc** (parabola, apex ≥ 110 px above the higher end and ≥ 50 px above the straight line, never above `play.y0 + 30`), nose follows the velocity, a small spin flourish; last 0.15 s a puff-brake settles it **exactly** on `landPt` (err ≤ 2 px). After collect the rocket flies **home** on an arc into the pouch (event `home`), the band wobbles. Every flight starts from the slingshot. |
| wrong tap: wobble | wrong **tap**: wobble as Bobo (no flight). wrong **release** (aimed at a wrong island): it flies, lands, the island wobbles, the thing shakes "no-no", then the rocket **bounces** home ("boing", event `bounce`). Both = `wrong`. A release with no island aimed (or pull < 36 px) = **plop** (`plop`, not a mistake: the rocket springs back, counts as a soft press). A tap on the rocket without moving = `pokeBobo` → `slingHint` (a demo hand pulls) |
| isle → stepping stone | visited island → small **sandbar** (scale 0.6) with Coco's little **flag** (cream flag with a turtle-shell mark) planted |
| leaf lanterns on a vine | **treasure map** on a driftwood post (`layout.map`); each collected thing becomes a round **stamp** at the next stop of the dotted route (`layout.slots[j]`, collected in order); the world array keeps the name `garland` |
| finale: trail lights up, loop, firefly burst | **finale**: the trail arcs light up flight by flight, each map stamp glows + is counted, the route draws on to a red-free **X** (cream/gold) that sparkles; Coco loop-the-loops and lands in the pouch; a **bubble & shell sparkle burst** (`fireworks`) |
| leaf wipe | **wave wipe**: a big friendly foamy wave sweeps across |
| toucan / gibbon / fireflies | **parrot** (lands on a slingshot post) / **dolphin** (leaps across the lagoon) / rainbow chapter **fish** (a school; tap → they leap in a heart) |
| Bobo the sun bear, bamboo rocket | **Coco**, a baby sea turtle in a captain's hat; **coconut rocket** |
| coconuts on a sign | **starfish** on a driftwood sign |
| objs flower mushroom ball kite drum | objs **ball** (beach ball) **pail** (sand pail) **shell** (seashell) **kite** **umbrella** (beach umbrella) |
| morning → noon → sunset → night | **sunny → breezy → rain → rainbow** |

## 2. Screen and layout (`world.layout`) — as Bobo (MECHANICS §3) with:
- `home` (landscape left column / portrait bottom band, same sizes): Coco's **beach**. `pad` = the rocket's nozzle bottom when
  resting in the pouch (same coordinates as Bobo's pad). `layout.sling = { lx, ly, rx, ry, postY }`: the two post tips where the
  band is tied, `(pad.x − 70, pad.y − 120)` and `(pad.x + 70, pad.y − 120)`; posts go down to `postY = pad.y + 30` (into the sand).
  The pouch (rest) = the rocket's centre of mass at rest. `maxPull` 150 (clamped inside the screen minus insets).
- `canopyY` (name kept) = the **shoreline**: the foamy edge where the beach foreground starts (landscape `H − ins.bottom − 70`,
  portrait `home.y0 + 30`). `layout.horizonY = round(sky.y0 + 0.26·(canopyY − sky.y0))`. `layout.sea = {x0, y0: horizonY, x1, y1:
  canopyY}`. Island top centres lie in `[horizonY + 50, canopyY − 0.30·S]`; a thing may overlap the horizon visually.
- `layout.map = {x0, y0, x1, y1}` (replaces `vine`): landscape top of the home column (`x0 = ins.left + 14`, width 220, height 150,
  `y0 = play.y0 + 6`); portrait right side just above the home band (width 220, height 150, `x1 = W − ins.right − 14`,
  `y1 = home.y0 − 8`) — move it if it collides with the slingshot or the bubble; `slots[j]` (j < 4) = stamp centres along a gentle
  zig-zag route across the map (stamp Ø 44); `mapBox` (replaces `vineBox`) = map + 12 px, a keep box islands avoid. The X of the route
  `layout.mapX = {x, y}`.
- Isle homes: as Bobo but inside `sea`, obstacles = this round's sandbars, the slingshot box (posts + rocket + 40 px), the map box.
  The path from the pad to each isle centre must not cross the bubble. Flights 200–1000 px long.

## 3. Art style guide (ALL artists) — as Bobo §3 (flat cartoon, chunky, outline ≈ 4 px in a darker tone, one-step cel shade +
one highlight, original only, SVG rules, answer palette & CVD rules unchanged) with:
- **Never copy** a known character/brand: no Crush/Squirt (Finding Nemo), no Sammy, no Franklin, no Koopa, no Moana, no Jake and
  the Never Land Pirates, no Angry Birds slingshot look. Own design.
- **Coco** (never an answer colour): a small round baby **sea turtle** standing/sitting upright, soft sea-foam skin `#8FCDB8`
  (shade `#6FB09C`, outline `#3F7A6A` — clearly paler/bluer than answer green `#4CC26B`), a honey-brown shell `#C99A5E` with
  hexagon scutes `#B07E46` (outline `#7A5530`), cream belly plate `#F2E6C4`, big eyes `#2A1E1A` with catch-light, rosy cheeks
  `#F0A090`, front flippers as little arms. A **captain's tricorne hat** in slate `#4A5568` (outline `#2E3644`) with a cream trim
  `#EFE4CF` and a small cream shell emblem. Never an eye patch, no weapons.
- **Coconut rocket**: a coconut-shell body `#9A6A48` (fibre strokes `#7E5538`, outline `#5A3C28`) with a cream band `#EFE2C6`,
  a rounded nose cap, an open **cockpit** on top with a curved windshield (`#DDEFF2` at 0.7), three palm-leaf fins in muted sage
  `#9DB78A` (outline `#5E7A52`), a little nozzle `#8A7A66`. Exhaust = soft cream puffs `#FFF6E6` + bubbles.
- **Slingshot**: two driftwood posts `#B89470` (grain `#9A7856`, outline `#6E5236`) with rope wraps `#E6D3A8`, the band = a thick
  olive kelp ribbon `#7C8E4E` (outline `#55633A`) with a leather-ish pouch `#8A6A4E` behind the rocket.
- **Island** (target): a round sandy island seen from slightly above: flat sand top `#EED9A8` (shade `#D9BE86`, outline `#A88B58`)
  with a lighter landing circle `#F6EBCF` where the thing stands, a few pebbles/tiny shells/grass tufts in muted sage, a small palm
  sprout at the back edge on larger islands (never covering the thing), a white **foam ring** at the waterline, the submerged part
  a translucent darker teal. Active: dashed white ring. Hint glow `#F4D27A`. **Aimed** (during a pull): a soft white halo.
  Sandbar (visited): scale 0.6 + Coco's flag.
- **Lagoon & sky** (calm, muted — the answer colours must pop): sea `#8FD3D1 → #5FB0BC` (near → horizon slightly deeper),
  sunny sky `#A9D8F2 → #E6F4F7`, breezy `#9CCBE4 → #DCEFF2` (more clouds), rain `#8E9DAE → #B9C4CE` (sea greyer `#7FA9AE`), rainbow
  `#A7D5EE → #F1F0E2` with a soft pastel rainbow arc. Sand `#EBD7AE`. Palms trunks `#A9845E`, fronds muted `#7FA06C` (never answer
  green). Far horizon: distant island silhouettes, a little toy-like pirate ship with cream sails and a cream flag (no skull), a
  lighthouse. Answer colours on the cream/sand landing circle keep contrast ≥ 3:1 in every mood.

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Coco, rocket, surprises & icon — character artist A (`tools/art_coco.py`, sheets `tools/coco_sheet.js` → `docs/art/`)
Same files/viewBoxes/anchors/frames as Bobo §4.1 renamed: `characters/coco_ride_{idle,blink,talk,happy,cheer,think,oops,wave,
giggle,look}.svg` (0 0 200 200, waist anchor (100, 188), facing RIGHT ¾ view; `look` = flight frame, hat held with one flipper),
`characters/coco_{stand,dance,title}.svg` (0 0 300 300, feet (150, 290); title = waving beside the slingshot with the rocket in it),
`characters/rocket_back.svg` / `rocket_front.svg` (0 0 160 280, nozzle (80, 276)), `characters/flame.svg` (a puff of cream/bubbles),
`characters/parrot.svg` / `parrot_call.svg` (0 0 160 140, perch feet (80, 136), facing LEFT: a round parrot in muted teal-sage
`#6FA89A` with a cream face and a soft apricot `#F3B27A` belly — never answer red/green/blue), `characters/dolphin.svg` /
`dolphin_flip.svg` (0 0 220 140, a round grey-blue `#8FA9BF` dolphin, centre anchor (110, 70), facing RIGHT; flip = curled),
`characters/fish.svg` (0 0 60 40, a tiny silver-lilac `#C9D3E0` fish facing RIGHT), `characters/flag.svg` (0 0 60 90, a cream
pennant flag on a stick, pole bottom (10, 88), shell mark), `icon.svg` (Coco flying the coconut rocket over the lagoon on a dotted arc
towards a little island, slingshot at the side, full bleed, no text). Also `game/js/coco_points.js` with `CR.COCO_POINTS` and
`CR.ROCKET_POINTS` (same fields as Bobo's `bobo_points.js`; keep `CR.BOBO_POINTS` as an alias of `CR.COCO_POINTS`). Delete
`characters/bobo_*`, `toucan*`, `gibbon*`, `game/js/bobo_points.js`, `tools/art_bobo.py`, `tools/bobo_sheet.js` (update
`tools/render_icons.js` if it names Bobo).

### 4.2 Animals — REUSED (`animals/<a>.svg`, `<a>_step.svg`, 0 0 200 200, feet (100, 194)): unchanged.

### 4.3 Islands, things, slingshot & map (canvas code) — character artist B: `game/js/isle_art.js` → `CR.IsleArt`
Keep Bobo's API and rewrite the art:
```
drawIsle(ctx, S, opt)     // origin = the CENTRE of the island's sand TOP; opt as Bobo + water (px: the waterline y relative to the
                          //   origin, default 0.10·S; everything below the waterline is drawn as a translucent submerged teal shape,
                          //   a foam ring at the waterline; while rising the world passes the island's offset so the island emerges
                          //   through a FIXED waterline: opt.sub = how far the island is still below its rest height, px), aim 0..1
                          //   (soft white halo), stone 0..1 → sandbar look (render scales it), flag 0..1 (Coco's flag planted at the
                          //   back-left, grows up), rain 0..1 (wet darker sand + tiny ripples), t
drawThing(ctx, thing, size, opt)   // as Bobo; objs ball (beach ball, 3 panels: colour + cream), pail (sand pail with a handle),
                          //   shell (scallop seashell), kite, umbrella (beach umbrella, colour + cream stripes) — in `color`;
                          //   kind 'dots' = a driftwood sign `#E9D8B6` (outline `#9C7A5A`) with n STARFISH `#E9B99A` (dots `#C98E6E`)
                          //   (1–12, dice/rows layout, each separate); 'tile' the same sign with text; 'shape'; 'animal' as Bobo
drawLantern(ctx, thing, w, opt)  // NOW the map STAMP: a round wax-seal-like badge (cream `#F3E6CC`, rim `#B08A62`) with a small icon of
                          //   the thing (colour things: a coloured ring); origin = stamp centre; opt { glow 0..1, pop 0..1 (stamp-in
                          //   squash), t }
drawVine(ctx, map, opt)   // NOW the treasure MAP: a parchment map `#F1E2BD` (edges `#C9AE7A`, outline `#8E7046`) on a driftwood post
                          //   from its bottom-centre down to the sand, little island doodles, the dotted route through
                          //   layout.slots → layout.mapX; opt { lit 0..1 (finale: route drawn bright up to lit), x 0..1 (X sparkle),
                          //   slots, mapX, t, rain }
drawPlatform(ctx, layout, opt)   // NOW the SLINGSHOT BACK: both posts + the band's back strands (tips → pouch point opt.pouch {x, y})
drawSlingFront(ctx, layout, opt) // NEW: the band's front strands from both tips to the pouch (drawn over the rocket's lower part);
                          //   opt { pouch {x, y}, stretch 0..1 (thinner + lighter when stretched), wob (band wobble after release) }
drawTrail(ctx, pts, opt)  // as Bobo (soft cream dots, a sparkle head when lit)
drawAim(ctx, pts, opt)    // the dotted aim ARC: round white dots with a soft shadow growing towards the landing, a small ring at the
                          //   end; opt { t, alpha, snapped 0..1 (dots become warm gold when it snaps to an island) }
drawPuff(ctx, x, y, r, a, kind) // 'puff' | 'spark' | 'bubble' (a round bubble ring with a highlight) | 'drop' (a water droplet)
drawFirefly(ctx, x, y, r, a)    // keep the name: a small sparkle/glint (finale burst, sandbar shine)
drawRipple(ctx, x, y, r, a)     // NEW: an elliptical water ripple ring (flatten 0.35)
drawSplash(ctx, x, y, s, k)     // NEW: a cartoon water splash crown, k 0..1 life
drawWave(ctx, layout, k, dir)   // NEW: the wipe — a big friendly foamy wave crossing the screen (k 0..1), soft foam, a few bubbles
drawHomeBadge, drawIcon (numbers with starfish), drawHintHand — keep.
```
Contact sheets: `tools/isle_sheet.js` → `docs/art/isle_*.png` at in-game size and 3× on the 4 mood seas. Unit test
`tests/unit/isle_art.test.js` (every function, every thing/colour/shape/n 1–12/animal, recording mock ctx, no NaN, node-safe).

### 4.4 Environment — environment artist (`tools/art_env.js`, `tools/env_scenes.js`, `game/js/canopy_art.js` → `CR.CanopyArt`)
For `m ∈ sunny|breezy|rain|rainbow` (start from `../../monkey-rain-garden/` / `../../giraffe-farm-wagon/` env for the moods; original):
- `env/far_<m>.svg` (0 0 1200 240): the **horizon strip** bottom-anchored AT `horizonY`: distant island silhouettes, the little pirate
  ship, a lighthouse, tileable (seam 0/1200), transparent top. Sky and sea colours in a comment `<!-- sky #top #bottom sea #near #far -->`.
- `env/mid_<m>.svg` (0 0 1200 120): sea surface texture band (soft wave lines / sparkles) drawn just under the horizon, tileable.
- `env/sun.svg`, `env/cloud_a.svg`, `env/cloud_b.svg`, `env/cloud_rain.svg`, `env/rainbow.svg` (0 0 1000 500, soft pastel arc),
  particles (0 0 32 32): `mote sparkle star leaf petal drop bubble confetti_a confetti_b dot shell`. Delete jungle-only env files
  (`far/mid_{morning,noon,sunset,night}`, `moon`, `firefly`, `butterfly`, `mist`) once nothing references them.
- `CR.CanopyArt` (keep the name, now the BEACH foreground):
  ```
  drawCanopy(ctx, layout, mood, opt)   // the SEA (gradient from horizonY to canopyY, gentle animated wave lines + sun glints; rain:
     // rings), the foamy SHORELINE along canopyY (animated foam lapping), the sand beach from the shoreline to the bottom, and in
     // layout.home: 1–2 leaning palm trees (fronds sway with ambient.wind), a little straw hut or an upturned toy rowboat, a bucket &
     // spade, shells, never covering the slingshot (pad ± 110 px, sling tips + 30) or the map. opt { t, wind 0..1, rain 0..1, quality }.
     // NOTE: the sea part is drawn BEFORE the islands and the beach part AFTER them: split into drawSea(ctx, layout, mood, opt) and
     // drawCanopy (beach + palms). Cache static parts per (size, mood).
  drawLianas(ctx, layout, mood, opt)   // NOW: 0–2 palm fronds peeking in from the top screen corners (behind the HUD), sway with wind
  homeProps(layout), toucanPerch(layout) (→ the parrot perch: the top of a slingshot post or a palm), gibbonLiana(layout) (→ the
     dolphin's leap lane {x0, x1, y} inside the sea, clear of islands' band if possible)
  ```
- `tools/env_scenes.js`: composed scenes at 1556×720, 960×720, 720×1556 per mood (fake islands, rocket in the slingshot, map) + seam
  test into `docs/art/`, and exports the `RECIPE` (sky colours, sea colours, horizon layer heights, sun position, clouds per mood,
  rainbow placement, tall-portrait ×1.36 rule) that `render.js` copies verbatim.

## 5. Code architecture (`game/js/`) — owners as Bobo §5 (bobo_points.js → coco_points.js, artist A). Script order: rng, i18n,
content, coco_points, world, weather, bot, storage, assets, audio, voice, input, isle_art, canopy_art, render, ui, main.

### 5.1 Content — as Bobo with `CR.OBJS = ['ball','pail','shell','kite','umbrella']`; dots = starfish (names in i18n);
surprises: chapters 0–2 rotate `toucan` (= parrot) / `gibbon` (= dolphin) (seeded start), chapter 3 `fireflies` (= the fish school).
Keep these internal ids (fewer renames); i18n/art use the new names. 'initial' (age 6+): ball B, pail P, shell S, kite K, umbrella
U (VI: bóng B, xô X, vỏ sò V, diều D, ô Ô) + animals.

### 5.2 `CR.World` — as Bobo (names kept: `isles`, `bobo` (= Coco), `rocket`, `garland` (= map stamps), `trail`, `stones` (= sandbars),
`puffs`, `finale`, `toucan`, `gibbon`, `fireflies`, `flyer`, `aimPts`, …) with:
- **Pointer API**: `pointerDown(x, y)`, `pointerMove(x, y)`, `pointerUp(x, y)`, `pointerCancel()`. In `play`: down within 120 px of
  the rocket's centre → **grab** (`w.sling = {grab:true, px, py (pull vector, rocket offset from rest), aimId, snapped, t}`;
  event `grab`); move → the rocket's target offset = finger − grab point, clamped to `maxPull`; the rocket follows with a spring
  (ω 26, ζ 0.7) and leans opposite to the pull; `w.aimPts` = 18 points of the ballistic arc to the aimed island's `landPt` (or a short
  arc into the water near the slingshot when nothing is aimed); event `aimChange {id}` when the snapped island changes (sound tick).
  **Aim help**: direction d = −pull; candidates = islands whose bearing from the pad is within ±40° of d (age 3: ±70°; age ≥ 5: ±32°)
  — nearest angle wins; if none and the pull points TOWARDS an island (the child dragged forwards) within the same cone, aim that one.
  up → if pull ≥ 36 px and aimId → **release** (event `launch {id, power}`); pull ≥ 36 and no aim → **plop** (spring back, soft press,
  event `plop`); pull < 36 px and < 0.35 s → tap on the rocket = `pokeBobo` + event `slingHint` (main shows the demo hand from the
  pouch backwards along the pull for the target, `w.hintHand` with `{drag:true, from, to}`). Down on an island → judged as Bobo's tap
  (right → phase `aim`: auto-pull 0.5 s towards the opposite direction, `aimPts` shown, then launch; wrong → wobble, `wrong`).
  pointerCancel or a resize mid-pull → the rocket springs back, no event besides `plop`-less cancel.
- **flight** (ballistic, deterministic): from the release point to `landPt(isle)` (= (isle.x − side·0.30·S, isle.y), side = the side the
  rocket comes from) along a parabola with apex as §1; duration = clamp(0.75 + L/900, 0.9, 1.7) s; rot = velocity angle through a
  spring + one playful spin (360°) on flights > 500 px at the apex; band twang `w.sling.wob` kick; puffs/bubbles behind; last 0.15 s
  brake puffs; **dock** exactly on landPt (err ≤ 2 px, re-targets if the isle moves or on rotation). Dock: isle dip (spring) + splash
  + 2 ripples (`w.ripples[] {x, y, r, a, t}`), event `dock`. A **wrong** release: dock on the wrong island, wobble, `wrong` event, then
  phase `bounce`: rocket hops off ("boing", event `bounce`) and flies home on an arc (0.9 s) → `play`.
- **collect**: the thing hops; countSel counted aloud as Bobo; Coco hops out? (no — stays in the rocket); the flag grows on the isle
  (`isle.flag` 0→1, event `flag`); the thing flies to `slots[flight]` on the map (`flyer`), event `garland {slot}` (stamp pop);
  the other islands sink (into the water, 0.6 s); this isle becomes a **sandbar** (scale 1 → 0.6, state 'stone', keeps the flag); the
  rocket flies **home** (event `home`, 0.8–1.2 s arc, lands in the pouch with a band wobble) — the trail of this flight stays. Next
  flight's islands rise while the rocket is still flying home (they may rise from 0.4 s into the home flight).
- **finale** as Bobo (trail lit flight by flight, stamp glow + `count`), then the route to X (`w.finale.x` 0..1, event `treasure`),
  then loop-the-loop from the pouch and back into it (event `loop`, `homeLand`), then `fireworks` (bubbles + shell sparkles from the X /
  over the lagoon) → `roundDone`.
- **wipe** (1.3 s): `w.wipe = {t, dir}`, render draws `IsleArt.drawWave`; swap at t 0.5.
- **Surprises**: `toucan` = parrot flies in and perches at `CanopyArt.toucanPerch(layout)` (~10 s), tap → `toucanTap` (bob, call).
  `gibbon` = dolphin: leaps across the sea along `gibbonLiana(layout)` in 2–3 jumps (ballistic hops, splash at each entry), lingers
  peeking ~8 s, tap → `gibbonTap` (flip + clicks). `fireflies` = fish: 10–14 little fish under the surface in a free sea spot (wiggle,
  little jumps), tap → `firefliesTap` (they leap together in a heart arc 1.5 s). Never covering an island.
- Ripples on the sea: `w.ripples` from rise, dock, sink, dolphin, fish, plop. Cap 24.

### 5.3 `CR.Weather` — `setWeather(i)` 0 sunny, 1 breezy, 2 rain, 3 rainbow (crossfade 2.5 s); base ambient fields (`skyTop,
skyBottom, tint, light, sunX, sunY, sunA, dark, wind, gust, rain 0..1, rainbow 0..1, mood, moodIndex, env, envFrom, envMix`) +
`seaNear, seaFar`. Particles: sunny sparkle glints + a few drifting petals, breezy leaves + petals blown + whitecap spray, rain streaks
(+ ripples on the sea via `rainRipples`) + drops, rainbow sparkles + bubbles. `burst(x, y, {kind: 'stars'|'sparkle'|'confetti'|
'bubbles'|'shells'|'splash', n})`, `setParty(on)`, `wipeParticles(dir)` (foam/bubbles). Cap 120 (+60). Breezy/rain gust flutters
the map, flags and palms (render reads `ambient.wind`), never changes the flight.

### 5.4 `CR.Bot` — through `world.pointerDown/Move/Up`: with p = skill the target, else a random non-target; 50 % taps the island,
50 % pulls the slingshot (pull opposite to the target bearing ±15°, 60–140 px, in 4–8 moves) and releases.

### 5.5 Test hooks — as Bobo + `debug.rocketScreen()` (rocket centre, CSS px), `debug.pullFor(id)` → {x, y} CSS px finger point that
aims at that island; world `pullFor(id)` (logical). `isleScreen(id)`, `boboScreen()` (Coco), `toucanScreen()` (parrot),
`gibbonScreen()` (dolphin), `firefliesScreen()` (fish), `answer()`, `targets()`.

## 6. Voice, language — as Bobo with helper **Coco** (EN "Coco", VI titles "Rùa Coco", "Coco" in lines; TTS VI may say "Cô Cô"),
a cheerful little turtle, pitch ≈ 1.2, rate ≈ 0.9. Things (VI): beach ball "quả bóng", pail "cái xô", shell "vỏ sò", kite "con diều",
umbrella "cái ô", starfish "con sao biển", island "hòn đảo", rocket "tên lửa", slingshot "ná cao su", map "bản đồ kho báu", stamp
"con dấu". Moods: "trời nắng", "trời gió", "trời mưa", "cầu vồng".
- `ask`: "Fly to the RED one!" / "Bé ơi, bay đến thứ màu đỏ nhé!"; first round of a chapter teaches the gesture: "Pull me back and let
  go! Fly to the red one!"; countSel "Fly to the sign with {n} starfish!".
- New keys: `sling.hint[]` ("Pull me back… and let go!" / "Kéo Coco ra sau… rồi thả tay nhé!"), `sling.plop[]` ("Aim at an island!"),
  `bounce[]` (rare, "Boing!"), `home[]` (rare, "Back home!"), `flag[]` (rare "Coco was here!"), `treasure[]` ("X marks the spot!" /
  "Kho báu đây rồi!"), `liftoff[]` ("Three, two, one, go!" kept for the tap path; the pull path says `twang[]` "Whee!" at most),
  `weather.0..3` ("What a sunny day!", "Whoosh, it's windy!", "Pitter-patter, rain!", "Look, a rainbow!"), `surprise.toucan` (parrot),
  `toucan.tap` ("Hello! Squawk!"), `surprise.gibbon` (dolphin), `gibbon.tap` ("Eee-eee! A flip!"), `surprise.fireflies` (fish),
  `fireflies.tap`, `finale[]` ("Look at our map!"), `sayCountUp(n, 'stamps')`, logo lines "Coco's" / "Coconut Rocket", VI "Rùa Coco" /
  "Tên Lửa Dừa", `ui.voice` "Coco's voice" / "Giọng của Coco". Remove toucan/gibbon/firefly/jungle/lantern wording.
- Input (`CR.Input`): one active finger, down/move/up/cancel in logical px (as Bobo), plus `move` forwarded while a pull is active
  (≥ 60 Hz, coalesced), `pointercancel` → `cancel`.

## 7. Integration — title (Coco waving beside the slingshot, ▶ Play, star total, language toggle, hold-⚙), settings with volume,
HUD, bubble, pause −/+, chapter banner, Talk time, session done (Coco dances on the beach under the finished map, bubble burst +
confetti). Render order: sky → sun → rainbow → clouds → far (horizon) → mid (sea texture) → `drawSea` → ripples → back particles →
trail → sandbars → islands back-to-front by y (thing, home badges, flag) → splashes → `drawCanopy` (beach, palms) → map on its post →
slingshot back → parrot / dolphin / fish → flying thing → aim arc → puffs → rocket (flame → rocket_back → Coco → rocket_front) →
slingshot front strands (only while the rocket is in the pouch / pulled) → hint hand → front particles (rain) → fx → wave wipe → banner.
Audio: rise (bubbly water whoosh), right/aim, **band stretch** (rising creak while pulling, pitch with pull), **twang** (release),
whoosh, aim tick (snap), dock (splash + soft "pomf"), wrong (soft blub-wobble), bounce (boing), plop, sink (glug), stamp (thunk + ding),
count pips, home (whee), treasure (sparkle chime), loop, fireworks (bubble pops + chimes), parrot squawk, dolphin clicks, fish
plinks; ambience: waves + gulls (sunny), wind (breezy), rain, gentle waves + chimes (rainbow); music per mood (ukulele/steel-drum
synth), ducked under speech.

## 8. Performance — as Bobo §8; ripples ≤ 24, splashes ≤ 6, sea cached per (size, mood) with animated wave lines drawn cheaply.
