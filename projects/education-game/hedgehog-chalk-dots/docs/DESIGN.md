# Tobi's Chalk Dots — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.TC`**, storage prefix `tc:`. Classic `<script>` files, no build
step, node-safe at load (touch the DOM lazily). The code base is a **copy of `../koala-city-paint/`** (Kiki Paints the
City: state machine, rounds/chapters/Talk time, hints/idle/assist, voice, input, storage, loud audio with volume, ui,
main, tests) with global renames already applied: `KC → TC`, `kc: → tc:`, `kiki → tobi`, `Kiki → Tobi` (asset files too;
the koala art is still in place until replaced). When a detail is missing here, do what `../koala-city-paint/docs/*.md`
say (proven baseline). Target: iPhone + iPad Safari first, portrait and landscape.

## 1. What changes versus Kiki Paints the City
| Kiki Paints the City | Tobi's Chalk Dots |
|---|---|
| Kiki the koala painter with a brush | **Tobi** (`tobi`), a little hedgehog with a striped scarf, holding a fat stick of white chalk |
| wooden easel with a white board | a **chalkboard on a wooden café A-frame** (charcoal board `#2B3236`, warm wood frame, chalk tray) |
| tap a part → a paint blob flies and fills it | **connect the dots**: tap the next dot (or draw a line from the pen dot to it) → a **chalk line** zips there |
| a grey line drawing is visible from the start | the picture is **hidden**: only the dots are visible; the outline grows line by line; the closing line → the full-colour picture **blooms in** (wipe) and then **comes alive** and leaves the board |
| paint cans (age-5 shapes) | none: no palette at all |
| pigeon / flower pot surprises | **pigeon** (kept) / **ladybug** crawling along the top of the board frame (new) |
| city sidewalk with shopfronts | a **café terrace street**: striped awnings, bistro tables, a tram-stop sign, street trees; cobbled sidewalk |

## 2. Screen and layout
Unchanged from Kiki (`World.setViewport(W, H, ins)`, short side 720 logical px, `layout = {W, H, ins, portrait, tall,
groundY, bubble, hud, canvas:{x,y,w,h,s}, tobi:{x,y,h,w}, fishY, keep, safe}`), with `plan = {n: 0, pot: false}` always
(no shells, no pot) so the board gets all the room. `layout.canvas` is the board's **inner** writing area (600 × 400
picture px, `canvas.s` = screen px per picture px, ≤ `sMax`); the frame (`layout.frame`) is drawn outside it. All dot
positions are in **picture px** of that 600 × 400 box. `layout.brush` → keep as the chalk's rest point in Tobi's paw.
The ladybug crawls along the top frame rail (`canvas.y − frame/2`).

## 3. Art style guide (ALL artists)
- **Original only.** Web search for reference only; never copy a known character/brand (no Sonic, no Mrs. Tiggy-Winkle,
  no Peppa, no real café/brand names, no logos). No text in art.
- Flat cartoon, chunky rounded shapes, big friendly eyes with a white catch-light, rosy cheeks. Outline ≈ 4 px (at viewBox
  256) in a darker tone of the fill (never pure black). One-step cel shading + one soft highlight upper-left.
- SVG: no `<text>`, no fonts, no scripts, no external refs, ≤ 1 light `feGaussianBlur`. `width`/`height` = viewBox.
- **Answer palette (exact hex, base/dark/light)** — unchanged (`TC.PALETTE` in `content.js`): red `#E84A4A/#A8282E/#F7A0A0`,
  blue `#3C8DE8/#1F5BA8/#A6CCF5`, yellow `#FFD23F/#C99A12/#FFEB9C`, green `#4CC26B/#2A8343/#A8E6B8`, orange
  `#FF9A2E/#C4650C/#FFCB8E`, purple `#8E44AD/#6840A8/#D2BDF3`, pink `#FF8FC0/#C9558A/#FFCCE2` (pink from age 5).
  Below age 5 never blue+purple, red+green, yellow+orange, green+orange together among the choices of one step.
- **Chalkboard**: board `#2B3236` (very subtle lighter eraser smudges `rgba(255,255,255,0.04–0.07)`), wood frame
  `#B9824F` / shade `#8C5A30` / light `#D9A574`, A-frame legs to the sidewalk, a chalk tray on the bottom rail with 3 short
  chalk sticks (white, pale pink `#F5C6D6`, pale yellow `#F6E7A1` — pastel, never answer-coloured).
  Chalk white = `#F4F1E8`. Night: a small warm café string-light garland over the board + a soft glow on it so it stays clear.
- **Dots** (drawn by `TC.ChalkArt.drawDot`): radius **`DOT_R = 34` picture px** (visual), hit radius `CONFIG.dotHitR = 52`
  picture px (+ `hitPad`). Look: a round chalk-drawn disc with a slightly rough rim (white chalk ring 5 px) on a soft
  inner fill; the label sits inside:
  - `plain` (start dot / future dots in choice mode): white chalk dot (small: future dots r = 10, faint 0.35 alpha).
  - `color` {value}: disc filled with the answer base colour (chalky: grain speckles), white ring; the dark pigments
    (purple, blue, red, green) also get a light inner rim + a stronger top-left bloom so they never read as "a dark dot".
  - `shape` {value, color?}: a white chalk shape (r ≈ 26) filled pale chalk, on a darker disc; the circle is a chalk RING
    (r 18, 7.5 px) so it never looks like a plain chalk dot; size = 'big' ×1.16 | 'small' ×0.82 scales.
  - `number` {value}: big chalk numeral (font `ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", Nunito, system-ui`,
    bold, 40 px) and, when `pips` is set (ages ≤ 4), pip dots under it (value ≤ 5; r 4.5, 10 apart).
  - `letter` {value} (case as given; never lower-case `l` vs capital `I` confusion — content never shows `I`/`l`).
  - `animal` {value}: a sticker of the animal on a slate disc `#46525A` with a white halo (`TC.PaintArt.drawIcon({kind:
    'animal', animal})` at 82·s) so the pale animals read on iPhone.
  - `sum` {a, b, op '+'|'−'} for Talk only; dots in add/sub show the **answer numbers**.
  States: `future` (choice mode: tiny faint speck; seq mode: full dot with its label at 0.85 alpha), `active` (the next
  target in choice mode; in seq mode every unconnected dot is active), `decoy`, `done` (connected: a small solid white
  chalk dot r = 12, label gone), `pen` (the dot the pen sits on: white dot r = 14 with a soft pulsing ring).
  Common opts: `pop` (scale 0..1.1), `jig` (signed scale offset), `glow` 0..1 (a soft yellow-white halo, for hints),
  `alpha`.
- **Chalk line** (`drawChalkLine`): white chalk `#F4F1E8`, width 9 picture px, rough grainy edges (3–4 overlaid jittered
  strokes, alpha 0.35–0.7, deterministic from `seed`), round caps; `t` 0..1 draws from A toward B.
- **Tobi**: a small round baby hedgehog, face/belly cream `#F3E3C8` (shade `#DCC6A2`), spines soft cocoa
  `#9A6A4A` (shade `#7A4E33`, outline `#553624`, pale tips `#C99B72`), a tiny dark nose `#3A2A2A` with a highlight, big
  round eyes, pink cheeks `#F6B1A0`, little pink paws, a **striped knitted scarf in cream + teal-grey `#7FA6A3`** (never an
  answer colour). Distinct from Nim (River Hop): rounder, scarf, chalk.
- **City café street** — calm, warm, slightly desaturated: plaster in sand / terracotta-grey / dusty teal, striped awnings
  in muted cream + dusty rose / sage, bistro tables, potted bay trees, a tram-stop pole, warm grey cobbles `#D6CFC2`, curb
  `#BDB5A8`, a strip of road `#8C8A8F`. Moods (`morning | noon | sunset | night`) as Kiki: morning sky `#BFE3F2 → #FFF0D6`,
  noon `#79C3EC → #D8F0FA`, sunset `#F7A97B → #FFE3B0` (lilac top `#B58FC4`), night `#1F2A52 → #46527E` with lit windows,
  glowing street lamps (`#FFD98A`) and café string lights.

## 4. Assets (paths relative to `game/assets/default/`)
### 4.1 Tobi & UI — character artist A (`tools/art_tobi.py`)
| File | viewBox | Notes |
|---|---|---|
| `characters/tobi_{idle,blink,talk,happy,cheer,think,oops,wave,paint,point}.svg` | 0 0 300 300 | 3/4 view facing RIGHT (towards the board), eyes on the child, **feet anchor (150, 292)**, identical body every frame; happy = big smile; cheer = arms up, eyes ^^; think = head tilt, paw on chin; oops = "hmm?" (never sad); talk = mouth open; wave = paw high; paint = right paw forward/up (drawing with the chalk); point = right paw pointing up-right. The chalk is NOT in the SVG: write the right-paw grip point per frame to `docs/art/tobi_hand.json` (`{"idle":[x,y], …}`) |
| `characters/tobi_full_wave.svg` | 0 0 300 300 | title pose: waving, holding a chalk stick in the other paw |
| `characters/ladybug.svg`, `characters/ladybug_fly.svg` | 0 0 120 100 | a cute round ladybug seen from above-side, facing RIGHT, centre anchor; red shell `#D9443C` with black-brown spots `#3A2A2A` (it is a surprise, never an answer); fly = shell halves open, clear wings out |
| keep `characters/pigeon*.svg`; delete `pot*.svg`, `flower.svg` only if nothing references them | | |
| `icon.svg` | 0 0 512 512 | Tobi holding chalk beside a small chalkboard with a connect-the-dots star half drawn, full-bleed warm city-sunset background, no text |

### 4.2 Chalk art + picture outlines — character artist B
- **`game/js/pictures.js`** (keep the API and all existing templates). Add to every **`parts`** template (bus, taxi, fire
  truck, ice-cream cart, house, shop, hot-air balloon, kite, scooter, tram, tree, …; ≥ 10) an **`outline`** — a clockwise
  list of **10–14 vertices** `[[x, y], …]` in picture px tracing the picture's outer silhouette (for a wheeled vehicle:
  include the wheel bottoms), first vertex = a natural start (top-left-ish). Rules (checked by `validate`, extend it):
  vertices inside `[40, 560] × [40, 360]`, consecutive and non-consecutive vertices ≥ **96 px** apart, the polygon simple
  (non-self-intersecting), every vertex within 30 px of the silhouette, and simplifications to N = 3…10 dots (by the
  visvalingam rule below) stay simple and recognisable. `pic.outline` is copied into the build result.
  Also add **2–4 new `parts` templates that are city animals or objects with a strong silhouette** if you have time (e.g.
  a cat sitting, a bird, an umbrella) — optional. **Done (fixes 2026-12-07):** three warm-up shapes whose 3-dot outline is
  the thing — `party_hat` (float), `cone` (traffic cone, glow), `pizza` (a slice, hop) — `minDots` 3, `warmUp: true`.
  Every `parts` part also carries a **`vivid`** colour (`VIVID` table in pictures.js: cheerful, saturated, harmonious with
  the answer palette — bus yellow-orange with a blue door, red car / fire truck, red-roofed yellow house, green tram …);
  `def` stays the pale default.
  Also export `TC.Pictures.simplify(outline, n)` → the n kept vertices in order (Visvalingam–Whyatt: repeatedly drop the
  vertex whose triangle with its neighbours has the smallest area; ties → lowest index), and the name key of each template
  for voice: `TC.Pictures.TEMPLATES[id].name` (e.g. 'bus') — the voice engineer adds `pic.<name>` strings.
- **`game/js/chalk_art.js`** (new) → `TC.ChalkArt` (draws in the current transform = picture px when called by render):
  - `drawBoard(ctx, box, opt)` — `box` = layout.canvas (screen px) + `frame`; draws legs (down to `opt.groundY`), wood
    frame, board, smudges, chalk tray with sticks; `opt.night` → string lights + glow; `opt.wipe` 0..1 → a damp sponge
    swipe band (darker wet streak sweeping left→right) used between rounds.
  - `drawDot(ctx, x, y, label, state, opt)` (§3), `drawChalkLine(ctx, x0, y0, x1, y1, t, opt{seed, width, alpha})`,
    `drawLiveLine(ctx, x0, y0, x1, y1, opt)` (the finger's line while drawing: same chalk look, alpha 0.8, a dashed tail),
  - `drawChalk(ctx, x, y, angle, opt)` — a short fat white chalk stick (≈ 64 px long, worn tip) drawn with its TIP at (x, y),
    `angle` = rotation (0 = stick pointing up-right from the tip); `opt.press` 0..1 squashes slightly.
  - `drawReveal(ctx, pic, st, u, opt)` — the full-colour picture appearing: `u` 0..1 is a soft diagonal wipe (with a
    chalk-sparkle edge); uses `TC.PaintArt.drawPicture(ctx, pic, st, opt)` clipped to the wiped region.
  - `drawDust(ctx, x, y, r, alpha)` — a chalk-dust puff (also used as a particle).
- Keep `paint_art.js` (drawPicture, drawIcon, drawGhostHand) — **restyle drawPicture's outline** for the board: navy
  outline stays (the colour fill makes it readable), but add an optional `opt.chalkRim` that strokes a 6 px white chalk
  rim outside the silhouette so the picture pops off the dark board. Remove the paint dots/cans/blob/brush functions only
  if nothing references them (leave them otherwise).
- Contact sheets: `tools/pictures_sheet.js` → `docs/art/outlines_*.png` (each template: dots for N = 3, 4, 5, 8 drawn on
  the board over a faint picture), `docs/art/chalk_dots.png` (every label kind × state at 1× and 3×). ≥ 2 improvement rounds.

### 4.3 Environment — environment artist (`tools/art_env.js`, `tools/env_scenes.js`)
Same files and anchors as Kiki: `env/far_<m>.svg` (0 0 1200 720, skyline, sky colours comment), `env/mid_<m>.svg`
(0 0 1200 300) — **now a café terrace street**: shopfronts with striped awnings in muted tones, bistro tables + chairs,
potted bay trees, a tram-stop pole, café string lights (lit at night), lit windows at night; `env/ground_<m>.svg`
(0 0 1200 260) — warm cobbled sidewalk, curb, road strip with a dashed line at the very bottom. sun/moon/clouds/glow and
particles (keep; add `particles/dust.svg` — a soft chalk-dust puff, white). Composed scenes at 1556×720, 960×720,
720×1556 per mood + seam test into `docs/art/`. Must look clearly different from Kiki's street (café terrace, not a row
of townhouses), calm and warm so the board and answer colours pop.

## 5. Code architecture (`game/js/`)
| File | Owner |
|---|---|
| `rng.js`, `content.js`, `world.js`, `weather.js`, `bot.js` (+ `tests/unit/run.js`, `tests/sim/*`, `docs/MECHANICS.md`) | mechanics engineer |
| `i18n.js`, `voice.js`, `input.js` (+ `tests/unit/i18n_voice.test.js`, `docs/VOICE.md`) | voice & input engineer |
| `pictures.js`, `chalk_art.js`, `paint_art.js` (+ `tests/unit/pictures.test.js`, `tools/pictures_sheet.js`) | character artist B |
| `characters/*`, `icon.svg` (+ `tools/art_tobi.py`) | character artist A |
| `env/*`, `particles/*` (+ `tools/art_env.js`, `tools/env_scenes.js`) | environment artist |
| `storage.js`, `assets.js`, `audio.js`, `render.js`, `ui.js`, `main.js`, `index.html`, `style.css`, `tests/e2e/*` | lead |
Script order: rng, i18n, pictures, content, world, weather, bot, storage, assets, audio, voice, input, paint_art,
chalk_art, render, ui, main.

### 5.1 Content (`content.js` → `TC.Content`)
`TC.AGE_TOPICS` / `AGE_POOLS` unchanged (`4: ['colors','shapes','count','animals']`). Pictures: only `parts` templates
(with an outline); no repeat inside a chapter, avoid `prevPics`.
`makeRound(topic, {age, lang, rng, roundIndex, surprise, prevPics, short})` →
```
round = { topic, age, lang, roundIndex, surprise null|'pigeon'|'ladybug', templateId, pic, name (pic name key),
          mode 'seq'|'pick', dots: [dot], steps: [step], key, seed }
dot   = { id (index), x, y (picture px), role 'outline'|'decoy', order (0..N-1 along the outline | -1), step (decoy: the
          step index it belongs to | -1), label: {kind, value, color?, size?, pips?} }
step  = { target (dot id), decoys: [dot id] (pick mode; [] in seq), promptKey, params, nameKind, nameValue }
```
- **Dot count N** (outline dots): warm-up round 0 → 3; else by age: 3 → 3–4, 4 → 4–5, 5 → 5–6 (count 1–10: 6, 8, 10 …
  bounded by what fits, letters: 5–7), 6 → 6–10 (counting to 12: up to the outline's max), 7 → 5–7; `short` → the low end.
  Outline dots = `TC.Pictures.simplify(pic.outline, N)`, rotated so dot 0 is the top-most-left one.
- **seq mode** (`count`, `letters`, ages 5–7 `count`): dot k label = number `k+1` (age 6 counting to 12: may start at a
  higher number, e.g. 5→12) or letter run (`A..`, ages ≥ 6 any consecutive run without I/L confusion), `pips` at age ≤ 4.
  Dot 0 is the start (pen); steps k = 1..N−1: target = dot k, decoys [], `promptKey 'p.seq'`, `{label kind, value}`.
- **pick mode** (all other topics): dot 0 = start (`plain`). For step k (dot k), dot k gets the label of the asked value
  and **decoys** (age 3: 1, age 4: 2, age 5+: 2–3) get distinct other values of the same kind (colour-blind rule; the
  same value never twice in a step; vary the asked value between steps — no value asked twice in a row). Decoy positions:
  inside the board `[48, 552] × [48, 352]`, ≥ 100 px from every outline dot, ≥ 100 px from each other, ≥ 40 px from every
  outline segment, preferably 110–220 px from the target (so they are "nearby choices"), chosen with the round rng; if
  impossible, relax the 110–220 band, then the segment distance (never the dot distances). Topic mapping:
  colors → `color`; shapes → `shape` (white chalk shapes; age 5 shapes also coloured: ask "the RED STAR"); size (age 3) →
  `shape` with size big/small ("Find the BIG star!") — 1 decoy of the other size; animals → `animal` (ask by clue);
  lower → `letter` (ask capital, dots show small letters); initial → `letter` (ask "bus starts with…?" — the word picture
  shows in the bubble as text + icon via params.word); add/sub → `number` (answer numbers); oddeven → `number`
  ("Find an EVEN number!" — exactly one decoy-free right answer per step: the target has the right parity, decoys not).
  Prompt keys/params: `p.colors {color}`, `p.shapes {shape, color?}`, `p.size {size, shape}`, `p.animals {animal}`,
  `p.lower {letter, small}`, `p.initial {letter, word}`, `p.add {a, b}`, `p.sub {a, b}`, `p.oddeven {parity}`, `p.seq
  {kind 'number'|'letter', value}`; `nameKind/nameValue` name the target (i18n `name()`).
- Self-check (`validate`): every step has exactly one correct dot among its target + decoys; geometry rules above; seq
  labels unique; N within bounds. `makeTalk` as Kiki's (topic question with 2–3 picture choices).

### 5.2 `TC.World` (fields used by render; all `_p*` twins for interpolation as before)
- Round phases: `enter` (board wipe `w.wipe` 0→1 over `wipeTime` ≈ 0.6 s if a previous picture was there, then the outline
  dots pop in staggered — `dot.pop`) → `draw` (interactive) → `close` (the closing line last → first draws itself,
  `closeTime` ≈ 0.45 s) → `reveal` (`w.reveal` 0→1 over `revealTime` ≈ 0.9 s; dots/lines fade: `w.lineAlpha` 1 → 0.25) →
  `alive` (Kiki's motions on `w.pic`: drive / hop / fly / float / glow, ≈ 2.4 s) → `clear` → next round. `interactive`
  = state 'round' && phase 'draw' && no line still growing.
- `w.dots[]` = round dots + state: `{id, x, y, role, order, step, label, state 'future'|'active'|'decoy'|'done'|'pen'|'gone',
  pop, _ppop, jig, _pjig, glow, alpha}` — pick-mode decoys exist only during their step (pop in at `ask`, pop out → 'gone'
  on the right answer). Future outline dots in pick mode are faint specks (non-interactive: a tap is `notYet`, not a mistake).
- `w.pen` = the dot id the pen is on; `w.lines[]` = `{a, b, t, _pt, seed}` (t 0..1, grows over `lineTime` ≈ 0.28 s; a
  line drawn by the finger starts at `t = 0.7`).
- `w.drag` null | `{from (dot id), x, y (screen px of the finger)}` — the live line while drawing. Drawing: a press within
  `penGrabR` (≈ 70 screen px) of the pen dot that moves > 18 px starts a drag; whenever the finger enters any active /
  decoy dot's hit circle it resolves like a tap on that dot (connect → the drag continues from the new pen dot in seq mode
  and in pick mode after the next ask; wrong → the drag ends, the line retracts). Release elsewhere → the line retracts
  (event `dragCancel`, not a mistake). A tap (< 24 px move) on a dot = tap. Rotation → cancel drag.
- `w.chalk` = `{x, y (screen tip), angle, press, state 'rest'|'line'|'drag', _px, _py, _pangle}`: rests on the pen dot (a
  gentle bob); rides the growing line's tip; follows the finger while dragging (spring-follow, slight pendulum tilt by
  horizontal speed); flies back to Tobi's paw (`layout.brush`) during reveal / alive.
- `w.reveal`, `w.lineAlpha`, `w.wipe`, `w.picture` (= round.pic), `w.st` (part states with every part filled: `{t:1,
  color: part.vivid || part.def}` so `PaintArt.drawPicture` draws it in full, vivid colour), `w.pic` (alive transform as Kiki's), `w.tobi`,
  `w.pigeon` (as Kiki's), **`w.bug`** null | `{x, y, _px, _py, rot, _prot, dir, state 'crawl'|'fly'|'land', wing 0..1, t,
  size}` (crawls along the top frame rail at ~40 px/s, turns at the ends; tap → `bugTap`: wings open, a loop of r ≈ 60 px,
  lands back), `w.hintHand` (target 'dot'), `w.canvasGlow`.
- Events (main maps them to voice/audio/particles): `level`, `round`, `dotPop {x, y}`, `ask {first}`, `connect {dot,
  label, n (lines drawn), total (N), x, y (screen), byDrag, last}`, `lineDone {x, y}`, `wrong {kind:'dot', got:{nameKind,
  nameValue}, want:{nameKind, nameValue}, streak, x, y}`, `notYet {x, y}` (future dot), `already {x, y}` (done dot),
  `dragStart`, `dragCancel`, `stepDone {last}`, `close`, `reveal {name (pic name key)}`, `alive {kind}`, `puff {x, y}`,
  `hop`, `roundDone {stars, mistakes}`, `hint`, `assist`, `idle`, `pokeTobi`, `soft`, `pigeon`, `pigeonTap`, `ladybug`,
  `bugTap`, `talk`, `talkAsk`, `talkResult`, `levelDone`, `sessionDone`, `session`, `dust {x, y, n}` (chalk dust at a
  line end / connect).
- Rules kept: hints after 2 misses (the target dot glows + ghost hand), cooldown 6 s, idle nudges ×1.5 → 30 s, assist
  after 6 non-progress taps (the next tap anywhere on the board connects the right dot), chapter time limit, Talk time
  re-asks, surprises one round per chapter (round 1 or 2), `notYet`/`already`/`dragCancel` never mistakes.

### 5.3 `TC.Weather` — as Kiki's (morning motes; noon sparkles + blossom petals; sunset leaves; night stars + fireflies),
plus `addDust(x, y, n)` (white chalk dust puffs drifting down slowly, fading 0.8 s).

### 5.4 `TC.Bot` / test hooks — `TC.debug.answer()` → `{dot, x, y}` (screen point of the right dot), `pipScreen` →
`tobiScreen()`, `pigeonScreen()`, `bugScreen()`, `dotScreen(id)`, `penScreen()`.

## 6. Voice, language — helper **Tobi** (EN "Tobi"; VI "Nhím Tobi" in titles, "Tobi" in lines; Vietnamese TTS says
"Tô Bi"), a cheerful little hedgehog: pitch ≈ 1.2, rate ≈ 0.9. Game title EN "Tobi's Chalk Dots", VI "Nhím Tobi Nối Chấm
Phấn"; logo lines "Tobi's" / "Chalk Dots", VI "Nhím Tobi" / "Nối Chấm Phấn".
- Prompts (3 wordings each): `p.colors` "Red! Find the red dot!" / "Màu đỏ! Bé tìm chấm màu đỏ nhé!"; `p.shapes` "Find
  the triangle!"; `p.size` "Find the BIG star!"; `p.animals` "Who says meow? Find the cat!" / "Ai kêu meo meo? Bé tìm con
  mèo nhé!"; `p.seq` first "Start at one! Where is two?" then "Now three!" / "Giờ số ba nè!"; letters "A, then … B!";
  others as Kiki's but "find the dot". `say.connect` names the label ("Red!", "Two!", "The cat!"), `wrong.dot[]` "That's
  the blue dot. Let's find red!", `notYet[]` "Not yet — first the {want}!", `already[]`, `dragCancel` (silent or "Draw to
  a dot!" once per round), `close[]` ("Let's close it up!"), `reveal` "What is it? … It's a {pic}!" / "Là gì đây? … Là
  {pic}!", `pic.<name>` for every template name (bus "xe buýt", taxi "xe taxi", fire truck "xe cứu hỏa", ice-cream cart
  "xe kem", house "ngôi nhà", shop "cửa hàng", hot-air balloon "khinh khí cầu", kite "con diều", scooter "xe máy"/"xe
  scooter", tram "xe điện", tree "cái cây" …), `alive.<kind>[]`, `weather.0..3` ("Good morning, city!" …),
  `surprise.ladybug` ("Look! A ladybug!"), `bug.tap` ("Wheee! Fly, ladybug!"), pigeon lines kept, `enter[]` ("A new
  board! Let's draw!").

## 7. Integration (lead) — title (Tobi waving beside the board with a finished chalk star, café street at sunset, ▶
Play, star total, language toggle, hold-⚙), settings with volume, HUD, bubble, pause with −/+, chapter banner, Talk time,
session done (the gallery: the session's pictures parade along the street to the safe right edge — or to the done card
when it reaches down into the parade band — fading in / out over 40 px at both ends, "Our pictures" on a dark pill, confetti).
Talk time "How many balloons?" shows real balloons (red / blue / yellow / green, shine, knot, string). The bubble's tail
points at Tobi's head (`--tail-x`). Audio (synth): chalk scratch
(filtered noise with a gritty AM, length = line time), dot "tik" pop, connect chime (pitch rises with n), wrong "boing",
not-yet soft "hm", close whoosh, reveal shimmer glissando, alive sounds (Kiki's), pigeon coo, ladybug buzz + "wheee"
whistle, sponge wipe swish, ambient street hum, music per time of day (ducked under speech).

## 8. Performance — ≤ 14 parts per picture, Path2D cached, ≤ 16 dots, ≤ 14 lines (chalk strokes cached per line as a
Path2D with its seed), ≤ 120 particles.
