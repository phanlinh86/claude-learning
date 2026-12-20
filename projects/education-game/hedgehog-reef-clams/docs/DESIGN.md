# Suri's Clam Pairs — Design Spec (the contract between modules)

Requirement: `../REQUIREMENT.md`. Namespace **`window.SC`**, storage prefix `sc:`. Classic `<script>` files, no build step.
The code base is a **copy of `../penguin-candy-cards/`** (Kiki's Candy Cards) with `KC → SC`, `kc: → sc:`, `KikiArt → SuriArt`,
`CardArt → ClamArt`, `kiki_* → suri_*`, `card_art → clam_art`, `Kiki → Suri` renamed by sed. Everything not changed below works exactly
as in Kiki's game: the reference for unchanged parts is `../penguin-candy-cards/docs/{DESIGN,MECHANICS,VOICE}.md` (this folder's
`docs/MECHANICS.md` / `docs/VOICE.md` are still Kiki's text with the names sed-replaced, until their owners rewrite them). Old words stay
in code identifiers (card, stone, pod, leaf, ledge, bao, ptero, trike, dragonfly, tree, fern, butterfly) — fine; **user-visible / spoken
text must never say Kiki, card, candy, sweet, lollipop, cookie, shop, balloon, penguin (as the helper), Popo, pod, planet, space, rocket,
station, stone, dino or valley** (tests check this).

**Keep every public API name** (`w.cards`, `phase`, `open`, `light`, `bloom`, `bounce`, `wiggle`, `glow`, `swing`, `hop`, `squash`,
`deal/dealX/dealY/dealRot`, `axis/fdir`, events `deal/dealStart/flip/tap/land/clack/match/mismatch/hint/idle/bloom/cheer/scroll/swing/critter`,
`w.building`, `layout.grid.building`, `ClamArt.drawLeaf/drawFace/drawTree/drawThing/drawButterfly/drawGarland/drawStar/drawFern/geometry/vineY`,
`SuriArt.*`, `w.bao`, critter ids `ptero_baby / trike / dragonfly`, asset keys `characters/ptero*.svg`, `trike*.svg`, `dragonfly.svg`,
`env/log.svg`) so main, render, bot and the tests carry over. You may ADD fields, events and aliases. If you must change a signature,
say so in your final report.

## 1. What changes versus Kiki
| Kiki | Suri |
|---|---|
| square cookie cards standing on wafer shelves | **giant scallop clams resting on coral-rock ledges** of a reef wall. The clam's box is still `c.w × c.h` (aspect 1, `w = h`), pivot `(c.px, c.py)` = box bottom centre = the ledge top. The **closed** clam fills the bottom ≈ 58 % of the box (shell width ≈ 0.96·w); the space above is where the lid swings up to |
| flip where you touch (axis x / y), hop-flip | **open on the hinge** (§1.1): every turn-over is the same hinge motion; `axis` is always `'y'`, `fdir` always `−1` (kept for API compatibility; the touch point no longer matters) |
| deal: ballistic arcs from Kiki's deck | **sink** (§1.2): the clams sink down from above the top of the screen with water drag and a falling-leaf flutter |
| lollipop `bloom` beside the card | `bloom` 0..1.2 = **a little sea anemone sprouts** on the ledge at `(c.px + 0.42·c.w, c.py)` (ledge-fixed), tentacles waving, tinted with the pair's colour on its tips; `ClamArt.drawFern(g, x, y, size, bloom, mood, colour, t)` |
| wrapped sweet zipping up (`drawButterfly`) | **a shining pearl bubble** (white pearl inside a clear bubble, a sparkle, rising with a gentle side-wobble) — `ClamArt.drawButterfly(g, colour, size, phase)` (colour = a faint tint ring) |
| candy-shop window (`drawTree`) | **reef wall** (`drawTree`): a big rounded sandstone-and-coral rock wall standing on the sand; one **coral-rock ledge per row** (its TOP is at `row.y`, flat, with little coral knobs, sponges and sea moss on the front edge); top band (`roofH`) = a crest of soft corals and sea fans swaying gently (`o.t`); small barnacles/shells as decoration, **no text** |
| marshmallow seat (`env/log.svg`) | Suri sits on a **round mossy rock with a sponge and a little sea star** (`env/log.svg`, same anchors) |
| cotton-candy balloons + string | a friendly **manta ray** (`characters/ptero.svg` wings down / `ptero_flap.svg` wings up) trailing a **kelp rope** from its tail = the tether top anchor (same anchor contract as the balloons' knot) |
| bluebird / lamb / lollipop butterfly | `ptero_baby` = a small round **puffer fish** (pale butter-yellow with soft spots; `ptero_baby_flap.svg` = **puffed up round**, spines out — that is its tap reaction); `trike` / `trike_hop` = a **hermit crab** in a spiral shell (scuttles on the sand; hop = jumping up with legs out); `dragonfly` = a little **seahorse** (curly tail, bobbing) |
| Candy Village in four seasons (daytime) | **one coral reef at four times of day**: morning → noon → sunset → starry night (moods 0..3, names `morning, noon, sunset, night`) |

### 1.1 Opening on the hinge (mechanics + clam art)
`open` keeps its meaning: 0 closed … 1 open (overshoot ≤ 1.12). The **lid angle** is `θ = open·(π·0.62)` measured from closed: at
`open = 1` the lid has swung up past upright and leans back a little, so its inner pearly side faces the child. ClamArt draws (in the
box, origin = box centre, y down):
- **bottom shell** (bowl) — the closed clam's lower half, ridged, sitting on the ledge; when open its inside shows a pearly rim and a
  small pearl;
- **lid** hinged at the back edge `y_h = +0.5·h − 0.30·h` (the shell's hinge line): projected in front view, the lid's apparent
  height = `L·cos(θ)` below the hinge while `θ < π/2` (outer ridged side visible, shrinking toward the hinge), and `L·|cos θ|` …
  growing **above** the hinge when `θ > π/2` (the **inner** mother-of-pearl side visible); `L ≈ 0.62·h`. A gentle perspective: the
  lid's far edge narrows ≤ 8 % at `θ ≈ π/2`. At `open ≥ 0.75` the inner panel of the lid (pearly cream `#FFF6EC`, a soft rainbow
  sheen) shows **the face** (the picture), centred, its size ≈ 0.56·w — must read at a glance. When open fully, the face area spans
  the region above the bottom shell (≈ the top 60 % of the box).
- During the motion of the whole shell (`hop`, `squash`, `swing`) the renderer transforms; ClamArt only uses `open` (+ `o.light`,
  `o.glow`, `o.bounce`, `o.wiggle`, `o.t`, `o.seed`, `o.mood`, `o.night`).
Mechanics (`world.js`): turn-over = **"yawn"**: the shell hops a tiny 0.05·h (0.22 s, parabola) as the lid springs open:
`open` driven by a hinge spring toward 1 (ω ≈ 13, ζ ≈ 0.42 → overshoot ≈ 1.08 then settle; ≥ 0.95 within ≈ 0.20 s), `land {kind:'over',
hard:false}` at the hop touchdown (soft sand puff), event `bubbles {id, x, y}` when `open` first passes 0.5 (renderer: 5–8 bubbles out
of the clam's mouth). Turn-back = **clack**: the lid falls under gravity (`open'' = −g_l` with g_l chosen so it shuts in ≈ 0.26 s, no
spring), at `open = 0` → `clack {id, v}` + `land {kind:'back', hard:true}` (sand puff) + a small rebound hop 0.04·h + squash peak ≈ 0.10.
Mismatch: both **shiver** (`wiggle` ±0.06 rad at ≈ 14 Hz for 0.45 s) before closing. Hint: the lid lifts to `open ≈ 0.22` (a peek of
the dark gap + a glint) and springs back; glow 6 s. Peek / hide waves = the same yawn / clack in slot order. No rock on landing except a
small one (kick ≤ 0.3 rad/s, swing ≤ 0.06) — clams are heavy and sit flat. Cheer: each clam opens-and-shuts quickly in slot order (a wave)
while staying matched-open at the end.

### 1.2 The sink (mechanics)
Phase **`deal`** as Kiki's (same fields `deal`, `dealX`, `dealY`, `dealRot`, events `dealStart`, `deal {i, id, x0, y0, x1, y1, T}`, `land
{kind:'deal'}`). Each clam starts above the top of the screen at `x1 + Δ` (Δ = ±(20–60) px, seed) and sinks: vertical speed eases to a
terminal velocity (water drag, `v_t ≈ 520 px/s` scaled so a flight lasts 0.9–1.2 s), with a **falling-leaf flutter**: `dealX = A·sin(φ)·(1−u)`
(A 18–34 px, 1.2–1.6 cycles) and `dealRot = 0.22·cos(φ)·(1−u)` rad, both easing to 0 exactly at touchdown; a short slow-down in the last
0.12 s (water cushion), then `land {kind:'deal', hard:true}` → sand puff + soft "thup" + squash ≈ 0.08. Clams leave every 0.08 s in a
seeded order (not left-to-right), so they rain down. `peek` 0.25 s after the last landing; whole deal ≤ ≈ 1.9 s for 8 clams. Resize
mid-deal → every clam at rest at once. The `dealFrom` point is irrelevant now (keep the field). Clams are closed during the sink.

## 2. Layout (logical px)
As Kiki (groundY = H − ins.bottom − 90, Suri bottom-left keep-out, box aspect 1.0, min 120 px (≤ 4) / 104 (5+), cap 200, gaps, pad,
roofH). The lid needs room above: the box already includes it (closed clam = bottom 58 %). Hit test = box rect + 10 px (open or closed).

## 3. Art style guide (ALL artists)
- **Original only.** Web search for reference only; never copy a known character (no Sonic, no Mr. Pricklepants, no Nemo / Dory / any
  Pixar fish, no SpongeBob characters, no Ariel / Sebastian / Flounder, no Octonauts, no brand logos).
- Flat cartoon with soft shading, 3–4 px outlines in deep sea-ink `#24384A` (never pure black), rounded shapes, big friendly eyes.
- **Palette** — answer colours (keep): red `#E84A4A`, blue `#3C8DE8`, yellow `#FFD23F`, green `#4CC26B`, orange `#FF9A2E`, purple
  `#9B6BE0`, pink `#FF8FC0`. The reef background must be **calmer, paler and less saturated** than these. Reef accents: sea-glass
  `#A9D8CF`, sand `#EADBB8`, coral-blush `#EDB8A8`, kelp `#7FA88A`, rock `#B9AFA2`, deep water `#2F6F86`. Never a full-saturation answer
  colour as a big area. The water is never so blue that answer-blue pictures disappear — pictures are always on the pearly panel.
- **Clams** (artist B): outer shell = warm shell-cream `#F3E2CC` with radiating ridges in coral-blush `#E7B9A6` / shade `#C99784`, a
  scalloped front edge, the hinge "ears" at the back; **identical on every clam** (no memory cue: no seed-based differences on the
  outside). Inside = pearly cream `#FFF6EC` with a soft
  pink-lilac-mint sheen; a small pearl `#FBF7F0` in the bowl. Match glow = warm pearl-gold `#FFE08A` halo + sparkles; hint glow = soft
  white-aqua.
- **Suri** (artist A): a little hedgehog girl, face and belly warm cream `#F6E3C8`, soft rounded spines in hazel-brown `#9C6B4A` (shade
  `#7A5038`, tips `#C79A72`) drawn as gentle tufts (never sharp), pink-brown nose `#7A4A48`, rosy cheeks `#F4AFA8`, big shiny eyes, tiny
  round ears; she wears a **round glass bubble diving helmet** (clear with a pale aqua tint `rgba(190,235,240,.25)`, a bright highlight
  arc, a brass-coloured collar ring `#D8B26A`) and a little sea-glass-green swim vest `#A9D8CF` with a cream star badge; little flipper
  feet. A tiny stream of bubbles from the helmet top is drawn by the renderer (not in the sprite). In `cheer` / `happy` she throws both
  paws up.
- **Manta ray**: soft slate-teal back `#5E8C9A`, cream belly edge, big kind eyes, a gentle smile, wing tips rounded; kelp rope olive
  `#7FA88A` with little leaves.
- **Puffer fish** butter `#F4DE9A` with cream belly and sandy spots (paler than answer yellow); **hermit crab** coral-blush body
  `#E9A58F` (NOT answer red/orange) in a cream-and-sand spiral shell; **seahorse** sea-glass `#9ED3C6` with cream belly. Never scary.
- **Reef** (env layers, calmer than answers): far = soft silhouettes of distant reef rocks, kelp forest and a sunken-ship-free sandy
  slope (hazy, low contrast, colour pulled toward the water colour); mid = coral garden (brain coral, fan coral, tube sponges, seagrass
  tufts, rounded rocks) in muted pastels; ground = rippled sand with shells, pebbles and a starfish or two. Mood variants: **morning**
  fresh green-aqua cast; **noon** bright, the lightest; **sunset** warm peach cast; **night** deep blue with dim, desaturated shapes and a
  few softly glowing anemones/plankton dots (never pitch black — the scene must stay readable). Water colours: see §6 (weather owner).

## 4. Owners (one agent per row; touch ONLY your files)
| owner | files |
|---|---|
| Character artist A (Suri + manta + critters + UI + icon) | `game/js/suri_art.js`, `game/assets/default/characters/*` (Suri bodies sit/hop/hang, heads idle/blink/talk/happy/cheer/think/oops, `suri_title.svg`; `ptero.svg` / `ptero_flap.svg` = manta (kelp-rope anchor documented), `ptero_baby.svg` / `ptero_baby_flap.svg` = puffer fish normal / puffed, `trike.svg` / `trike_hop.svg` = hermit crab, `dragonfly.svg` = seahorse), `game/assets/default/ui/*`, `game/assets/default/icon.svg`, `tools/art_suri.py`, `tools/suri_sheet.js`, `tests/unit/suri_art.test.js`, `docs/art/suri_*` |
| Character artist B (clams + reef wall + faces) | `game/js/clam_art.js` (clam with the §1.1 hinge, faces on the lid's inner panel, glow, anemone `drawFern`, pearl bubble `drawButterfly`, reef wall `drawTree`, `drawGarland` = a cheer streamer of bubbles + little shells, colour things `drawThing` for fish, shell, starfish, boat, ball, bucket, `geometry`, `vineY` → ledge top), `tools/clam_sheet.js`, `tests/unit/clam_art.test.js`, `docs/art/clam_*` |
| Environment artist | `game/assets/default/env/*` (`far_/mid_/ground_` × `morning, noon, sunset, night` — **new names**, delete the old season files; `log.svg` = mossy rock seat, `sun.svg` = the sun seen through the surface (soft bright disc with a shimmer ring), `moon.svg` = moon through the surface, `cloud1-3.svg` = surface light-glimmer patches), `game/assets/default/particles/*` (`bubble` NEW, `plankton` NEW = glowing dot, `petal_a/b` → small drifting sea-weed bits, `leaf_a/b` → tiny fish silhouettes (a school), `snow` → marine snow dot, `sparkle`, `star`, `puff` = sand puff, `confetti_a/b` = tiny shells/bubbles, `pollen` = light mote, `firefly` = bioluminescent dot, `dragonfly_s` = tiny jellyfish), `game/assets/default/items/*` (**new sea items**: `animal_octopus, animal_crab, animal_seahorse, animal_starfish, animal_turtle` (+ redraw `animal_fish` as a friendly sea fish that still works for the word "fish"), `home_cave, home_shell, home_coral, home_seagrass, home_rockpool, home_beach`; keep the other land `animal_*` used by the letter topics; old land `home_*` may stay), `tools/art_env.js`, `tools/env_scenes.js`, `docs/art/env_*` |
| Mechanics engineer | `game/js/{rng,content,world,weather,bot}.js`, `docs/MECHANICS.md`, `tests/unit/run.js`, `tests/sim/*` |
| Voice & input engineer | `game/js/{i18n,voice,input}.js`, `docs/VOICE.md`, `tests/unit/i18n_voice.test.js` |
| Lead (integrator) | `index.html`, `css/style.css`, `game/js/{storage,assets,audio,render,ui,main}.js`, `manifest.webmanifest`, `tests/e2e/*`, `tests/visual/*`, `tools/render_icons.js`, README / CLAUDE.md |

## 5. Content changes (mechanics + voice)
- `SC.SEA = ['octopus', 'crab', 'fish', 'seahorse', 'starfish', 'turtle']`, `SC.SEA_HOMES = {octopus: 'cave', crab: 'shell', fish: 'coral',
  seahorse: 'seagrass', starfish: 'rockpool', turtle: 'beach'}`. Topics **animals** (two the same), **size** (big & small) and **homes**
  use `SC.SEA` / `SC.SEA_HOMES` (sprites `animal_<a>`, `home_<h>`). `SC.ANIMALS` / `SC.HOMES` / `SC.WORDS` stay for the letter topics.
  Keep the old names as aliases where tests read them, and make `validate()` check every sea home is unique.
- `SC.THINGS = ['fish', 'shell', 'starfish', 'boat', 'ball', 'bucket']` (colour things; `ClamArt.drawThing(g, thing, colour, size)`).
  Note `fish` as a colour thing is drawn by ClamArt in the answer colour; `animal_fish` is the sprite for the sea friend.
- i18n names (voice engineer): animals `octopus/bạch tuộc, crab/cua (hermit crab = "con ốc mượn hồn" is too long for kids: use "con cua"
  in VI, "crab" in EN), fish/cá, seahorse/cá ngựa, starfish/sao biển, turtle/rùa biển`; homes `cave/hang đá ("a rock cave"), shell/vỏ ốc
  ("a shell"), coral/rạn san hô ("the coral"), seagrass/cỏ biển ("the seagrass"), rockpool/vũng đá ("a rock pool"), beach/bãi cát ("the
  sandy beach")`; things `fish/con cá, shell/vỏ sò, starfish/sao biển, boat/thuyền buồm, ball/quả bóng, bucket/cái xô`. The homes line:
  "The octopus lives in a rock cave!" / "Bạch tuộc sống trong hang đá!"; turtle: "The turtle lays her eggs on the sandy beach!" / "Rùa
  biển đẻ trứng trên bãi cát!" (a per-animal override is fine). Classifiers: con bạch tuộc, con cua, con cá, con cá ngựa, con sao biển,
  con rùa.

## 6. Weather (mechanics engineer, `weather.js`)
`Weather.NAMES = ['morning', 'noon', 'sunset', 'night']`. The "sky" gradient is now the **water** (top = near the surface, lighter):
| mood | skyTop → skyBottom (horizon) | ambient | particles |
|---|---|---|---|
| 0 morning | `#9ED7D3 → #5FA9B4` (`#7DBDBF`) | sun 0.8 at (0.25, 0.04) seen through the surface, `rays 0.6` (light shafts, slanting right), `caustics 0.4`, `surface 1` | 10 `bubble`, 8 `pollen` motes, a school of 6 tiny fish (`leaf_a/b`) drifting by |
| 1 noon | `#A8E6E6 → #4FB2C4` (`#79CCD3`) | sun 1 at (0.55, 0.02), `rays 1`, `caustics 1` (brightest), `surface 1` | 12 `bubble`, 6 motes, 2 seaweed bits |
| 2 sunset | `#F2C4A6 → #6F9FB0` (`#D9B9A6`) | sun 0.9 at (0.82, 0.05), warm `rays 0.7` tinted `#FFD7A8`, `caustics 0.35`, `tint rgba(255,170,120,.06)` | 10 `bubble`, 6 motes, 3 tiny jellyfish (`dragonfly_s`) |
| 3 night | `#2E5677 → #16324A` (`#24486A`) | `moon 1` at (0.78, 0.05) through the surface, `stars 0.5` (only in the top band above the water line, drawn by render), `rays 0.25` silver, `caustics 0`, `darkness 0.12`, `night 1` | 30 `plankton` glowing dots (slow drift + twinkle), 6 `firefly` bio-lights, 3 tiny jellyfish, 6 bubbles |
All four keep the answer colours readable (pictures are on pearly panels) and the reef calmer than the answers. Bursts: `burst(x, y,
{kind:'dust', w})` = **sand puff** (`puff` sprite, colour `#EADBB8`, spreads sideways along the ledge, lifts slowly, fades 0.5–0.8 s);
NEW `burst(x, y, {kind:'bubbles', n})` = bubbles rising with a wobble (sprite `bubble`, 6–16 px, rise 60–120 px/s, side-wobble, fade near
the top). Crossfade 2.5 s between moods. No clouds (or `cloud1-3` as faint surface glimmers drifting at the very top, alpha ≤ 0.35).

## 7. Text / voice keys that change (voice engineer)
Logo "Suri's" / "Clam Pairs", VI "Nhím Suri" / "Tìm Đôi Vỏ Sò". Helper name in the bubble: "Suri" (check vi-VN TTS reads it naturally;
send "Su-ri" or "Su Ri" to vi TTS if needed). Clams are "clams" / VI "vỏ sò". The board = "reef" / "rạn san hô". `peek[]` ("Look
carefully!"), `hide[]` ("Now they close!"), `deal[]` ("Here come the clams!" / "Vỏ sò chìm xuống rồi kìa!" — chapter's first round only),
`cheer[]` ("Every clam is shining!"), `swing[]` ("Whee! The manta ray is taking us to the next reef!"), `critter.ptero_baby` (puffer
fish: "Puff! A little puffer fish!"), `critter.trike` (hermit crab), `critter.dragonfly` (seahorse), `weather.0..3` per the requirement.
Every other key as Kiki with card → clam, shop → reef, season → time of day. Sea friends, homes and things per §5.

## 8. Lead integration notes
render.js: clams (§1.1 via ClamArt, sink flight with flutter, squash, sand puff + bubbles), reef wall, Suri's helmet bubbles, manta +
kelp rope during the scroll, anemones, pearl bubbles, critter sprites, water gradient + **light shafts** (`amb.rays`), **caustic shimmer**
on the sand/ground (`amb.caustics`), a **wavy surface line** at the very top (`amb.surface`), night stars above the surface band, moon/sun
through the surface. audio.js: clam "thup" landing (sink), lid open "creak-pop" + bubble blips, clack "tock", match chime (glass bells),
mismatch soft "boop-boop", whale-song-like manta glide, puffer "puff", crab click-clack, seahorse shimmer, music per time of day (soft
marimba / kalimba / harp), ambience (underwater hum + bubble ticks, louder bubbles at noon, warm pad at sunset, high glassy shimmer at
night).

## 9. Tests
`node tests/unit/run.js && node tests/unit/i18n_voice.test.js && node tests/unit/clam_art.test.js && node tests/unit/suri_art.test.js &&
node tests/e2e/smoke.js`; full `node tests/e2e/functional.js`. Each owner keeps their unit tests green; nobody deletes a test to get green
(adapt it to the new behaviour instead). Network is off: use only what is installed (node, Playwright + Chromium, python3).
