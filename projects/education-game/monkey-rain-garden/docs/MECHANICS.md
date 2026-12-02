# Toto's Rainy Garden Puzzle — Mechanics (`RG.CONFIG`, layout, motion, render contract, events, playtest numbers)

Owner: mechanics engineer. Code: `game/js/{rng,content,world,weather,bot}.js`. Contract: `docs/DESIGN.md` §0 (overrides), §2, §5.1–5.5.
Tests: `node tests/unit/run.js` (46 tests, ≈ 40 s: layouts on 17 named viewports × 5 ages + 400 fuzzed ones with notch insets and
measured HUD boxes, ≈ 35 000 generated rounds checked with an independent matcher, the washing line (sag, dips, bounce, pegs), the
hanging pendulum (period, damping, wind lean, clamp), drips, correct / near-miss / wrong / outside / tap drops + their `peg` events,
help, alive + page turn + seed → plant → flowers, the finale wave + sunflower, surprises (creeping snail, bubbles + frog), rotation,
determinism, every topic × age completable, 50 full bot sessions; `node tests/unit/run.js <name part>` runs a subset).
Sims (report-only, `tests/sim/`): `node tests/sim/hs_playtest.js [--n 60] [--ages 3,4] [--models typical,slow3,…] [--jobs 4]
[--config '{…}'] [--tag x]` (→ `tests/sim/out/hs_<tag>.md`; exit 1 on a stuck round / stuck state / NaN / piece off screen),
`node tests/sim/extra_stats.js [--n 40] [--ages 3,4]`, `node tests/sim/content_stats.js [chapters]`; `hs_browser.js` /
`hs_browser_vp.js` / `hs_voicelog.js` drive the real page in Playwright (`?bot=1`).

## 1. Conventions
- Logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise. **Screen space = world space** (no camera).
- `update(dt)` runs fixed sub-steps of `CONFIG.step = 1/120 s` (dt capped at 1 s per call, so `?speed=N` works). At the start of
  every sub-step each moving value is copied into its `_p` twin; render `v = _v + (v − _v)·w.alpha`.
- Determinism: content, the surprise round and its type use the world's seeded `RG.RNG`; cosmetic randomness (wiggles, drips,
  blinks, snail / bubble details, re-peg swing direction when the piece came straight down) a second seeded generator. Same seed +
  the same inputs (and the same `setWind` values) on the same sub-steps → the same events whatever the frame size.
- Every moving thing is a damped spring (`spring(o, k, kv, target, ω, ζ, h)`, semi-implicit Euler), a pendulum (§5), or a
  closed-form constant-acceleration arc (`World.arc`); `World.kickFor(peak, ω, ζ)` gives the initial velocity whose first peak is
  `peak` (every squash / jiggle / swing kick / rope bounce).
- **Wind:** main calls `world.setWind(weather.ambient.wind)` every frame (−1..1, > 0 blows right). Without it (headless, tests)
  the world uses the same wind model as `RG.Weather` for its mood (`windEcho` / `windGusty`, deterministic in time). `w.wind` = the
  wind used this step.
- The world never needs `puzzle_art.js`; when `RG.PuzzleArt.pieceBox` is loaded it uses the real visible box (piece hang length,
  drop zones), else a size × size box.
- `world.rngSeed` = the RNG seed (was `world.seed`; **`w.seed` is now the flying flower seed**).

## 2. Public API (`RG.World`)
`new RG.World({seed, age, lang, width, height, ins, config, hudKeep})`, `setViewport(W, H, ins)` (no-op when nothing changed; set
`world.hudKeep = [{x,y,w,h}…]` then call it again), `setAge(a)` / `setLang(l)` (apply at the next `newSession`), **`setWind(v)`**
(`null` = back to the built-in model), `newSession({lastTopics})`, `levels`, `startLevel(i)`, `update(dt)`, `drainEvents()`,
`skipTalk()`, `resetNudges()`, `talkAnswer(choiceId)` → bool, `hint()` → `{piece, slot}` | null, `prompt()`, `cancelDrag()`,
`drawOrder()` (= `w.pieces`, already sorted).
Fields: `layout, hudKeep, state, phase, level, topic, round, cur, step, stepInfo, roundsPerLevel, stars, levelStars, roundStars, misses,
talk, talkAnswered, alpha, stateTime, phaseTime, interactive, weather (= level % 4 = the mood), pieces, slots, board, lines, toto,
snail, bubbles, fish, hintHand, seed, flowers, bloom, pictures, magnet, held, finger, wind`.
States `menu → intro (2.5 s) → round [enter → play] → roundDone [alive 2.4 s → turn (page turn 0.9 s + seed 0.6 s + 0.15 s)] → … →
talk → levelDone (3.6 s) → … → sessionDone (flower wave → sunflower)`.

**Input (one active pointer; extra fingers are dropped upstream)** — logical px:
- `pointerDown(x, y)` → `'grab'` (a hanging piece under the finger, or one gliding home: hit circle r = 0.6 × size + 26 around its
  CURRENT swung centre, the nearest centre wins — a piece always wins over a surprise; a press on its peg grabs it too) | `'snail'` |
  `'bubble'` | `'toto'` (tap fires on release) | `'soft'` | `'early'` (during enter) | null.
- `pointerMove(x, y)`; `pointerUp(x, y)` → `'snap'` | `'nearMiss'` | `'wrong'` | `'home'` | `'tap'` | `'pokeToto'` | null.
- **Tap** = moved < 24 px and released within 0.35 s → the piece glides back under its peg (0.16 s, **no hop**), `tapPiece`, then
  `peg {kind:'tap'}` + a swing kick (first peak 0.3 rad, away from the finger); never a drop, never a mistake.
- A release judges the **release point: the piece centre or the finger point** (either inside counts): asked piece in its slot zone
  (or, with `magnet`, anywhere in the board zone) → snap; asked piece elsewhere on the board → near miss; another piece on the board
  → wrong (a miss); off the board → home (quiet). findAll: any unplaced target is "asked".
- `cancelDrag()` (touchcancel / pause / rotation): the held piece glides home (→ `peg {kind:'home'}`), no other event.
**Test hooks (logical px):** `pieceHit(id)` → `{x, y, r}` (CURRENT swung centre), `slotDrop(id)`, `slotZone(id)`, `boardZone()`,
`totoHit()`, `snailHit()` / `bubbleHit()` → `{x, y, r}` | null, `answer()` → `{piece, slot}` | null, `pieceById`, `slotById`.
Static: `World.logicalSize`, `World.computeLayout(W, H, ins, cfg, age, hudKeep)`, `World.placeSlots`, `World.traySpots`, `World.kickFor`, `World.arc`.

## 3. Render contract (what render.js reads; everything else is internal)
```
w.layout   W, H, ins, portrait, tall, phone, wide (landscape fallback: the board may be 2.5 : 1), groundY, bubble, hud, toto {x, y (FEET), h, w},
           totoBox, board {x, y, w, h, r 26}, frame 22, item, maxSize, slotScale 1, hitR, pegLen 12, pegAbove 8, swingRise,
           tray {x, y (= board bottom + 30: the zone line), w, h,
                 rows [{x0, x1, line (ROPE height at the posts), y (lowest a piece can hang: the biggest at the deepest sag)}] (top row first),
                 spots [{x (peg x), y (hanging centre of a normal piece, no sag), row}], used [row idx], roundSpots}, keep [boxes], safe, fits
w.board    { x, y, w, h, r (rest rect), ox (px slide), tilt (rad about the centre), jig (px, down), shine 0..1, alive 0..1,
           unroll 0..1 (ENTER: the cream paper sheet WIPES in top → bottom: ease-out 1 − (1 − u)³ over 0.7 s — draw/clip the top
             `unroll` fraction of the painting (slots + placed pieces clipped the same way); no roll any more),
           turn 0..1 (PAGE TURN, smooth over 0.9 s: scale x by cos(turn·π/2) about the board's LEFT edge, darken a little; 1 = gone),
           scene ('beds'|'shed'|'orchard'|'pond'|'lawn'|'fence'), season 0..3 (= mood), flip (mirrored picture), show }
           + _pox _ptilt _pjig _pturn _pshine _palive _punroll   (scroll* fields are GONE)
           → translate(ox, jig) · rotate(tilt) about the centre · turn scale → PuzzleArt.drawBoard(…); slots + placed pieces inside.
w.lines[]  { x0, x1 (post x: draw PuzzleArt.drawPost(ctx, x, y − 6, groundY, season) at both), y (rope height at the posts), groundY,
           pts [{x, y}] (28 samples post → post, ALREADY incl. sag + dips + bounce: PuzzleArt.drawRope(ctx, pts, season)),
           a 0..1 (alpha: fades in over 0.3 s at enter, out over 0.3 s in the page turn), row }
           No _p twins (updated every 1/120 s sub-step; draw as is). Empty between rounds (talk, levelDone, sessionDone).
w.slots[]  { id, piece, thing, u, v, x, y (centre), size, filled, glow 0..1 } → unfilled: PuzzleArt.drawShadow(ctx, thing, size, {glow})
w.pieces[] { id, thing, slot, size, state 'drop' (sliding in along the rope) | 'rest' (HANGING) | 'held' | 'snap' | 'placed' | 'home'
           (gliding back to its peg) | 'wrong' (shake + arc back) | 'gone', x, y (centre, INCLUDING the swing), rot (= θ while hanging),
           sx, sy (squash × lift scale), lift, glow, dim, count, ax, ay, arot, alive, pop (0 = invisible), homeX, homeY (the rest centre
           under its peg NOW), homeRot 0, boxW, boxH,
           peg { x, y (the clip point on the rope; follows the rope also while the piece is away = an empty peg on the line),
                 open 0..1 (1 = sprung open: 1 at a pickup → 0 in 0.5 s; → 0.8 to catch a returning piece, snaps shut in 0.12 s),
                 show (false once a distractor poofed) } + peg._px _py,
           th, vth (swing angle / rate), L (peg → centre = boxH / 2 + pegLen), load 0..1 (its weight on the rope), line (index into w.lines) }
           + _px _py _prot _psx _psy _plift _pax _pay _parot _ppop
           HANGING: centre = peg + L·(−sin θ, cos θ), rot = θ → the piece's top-centre always points at its peg (θ > 0 = swung LEFT).
           Draw the peg with PuzzleArt.drawPeg(ctx, 0.16·item-ish size, peg.open, season) at (peg.x, peg.y) for every piece whose
           peg.show is true and whose line exists (placed pieces leave an empty peg on the line — render may hide those).
           Already in DRAW ORDER: line pieces (rest / drop / gone) → placed → moving (home / wrong / snap) → the held piece LAST.
           → skip pop ≤ 0; translate(x + ax, y + ay) rotate(rot + arot) scale(sx·pop, sy·pop) → PuzzleArt.drawPiece(…)
           (piece.drip is GONE: rain drops come as `drip` events)
w.seed     null | { x, y, t 0..1 (flight progress), a (alpha), i (flower index) } + _px _py → PuzzleArt.drawSeed(ctx, r ≈ 10, t)
           (only during the turn phase, after the page turn: 0.6 s arc, apex 110 px, from the board centre into the flower bed)
w.flowers[] { i, x, y (bottom centre, the bed line = groundY − 4), grow 0..1 (spring with ≈ 30 % overshoot: may exceed 1 for a moment —
           clamp only if the art needs it), color (hex), kind 0 tulip | 1 daisy | 2 round, sway (rad, rotate about the base), pulse 0..1
           (finale re-bloom bump) } + _pgrow → translate(x, y) rotate(sway) scale(1 + 0.15·pulse) → PuzzleArt.drawFlower(ctx, size ≈ 0.5 item,
           kind, color, grow, t). One per finished picture, kept for the whole session (behind the hanging pieces / in front of the fence).
w.toto     { x, y (feet), h, mood idle|talk|happy|cheer|think|oops|wave|point|ooh, moodT, blink, look −1..1, hop 0..1 (+ _phop) }
w.hintHand null | { id, slot, x, y (fingertip), x0, y0 (the piece's rest centre), x1, y1 (slot), t, press, alpha }
w.snail    null | { x, y (FEET on its ledge: the top of the board frame / the bubble / the bottom frame), dir ±1 (TRAVEL direction:
           −1 = creeping LEFT — flip the art by dir), step 0..1 (stretch-squash phase, 1.2 Hz while creeping), creep 0..1 (1 while moving),
           peck 0..1 (pausing: eye stalks look around), flap 0..1 (≥ 0.5 → snail_flap.svg = TUCKED in its shell), a 0..1 (alpha),
           hop 0, size 96, state 'land' (peeking out, fading in 0.6 s) | 'walk' | 'flap' (tapped: tucked 1.2 s) | 'fly' (leaving: tucks
           in + fades 0.6 s, in place), t, lo, hi } + _px _py
w.bubbles[] { x, y, r, wob, pop 0..1, state 'rise'|'pop' } + _px _py → PuzzleArt.drawBubble(ctx, r, {pop})
w.fish     null | the FROG: { x, y (centre of the head at the puddle line, bobs ± 3 px, sinks 18 px as a fades), a 0..1 (peek), puff
           0..1 (throat puff: 1 when a bubble is blown, → 0 in 0.3 s) } + _py _pa → PuzzleArt.drawFish(ctx, size ≈ 70, a) (= frog in a
           puddle). Only when the bubbles rise in the band right of the board (its y = the bottom of that band: just right of the board's
           lower corner — a little puddle / water butt there reads well).
w.bloom    null | { x, gy (bottom centre: groundY − 30, the middle of the flower bed = "behind the fence"), size (≤ 300, ≤ 0.45 H),
           y 0..1 (RISE: ease-out over 0.8 s — draw translated down by (1 − y)·size, clipped at gy), open 0..1 (the petals unfold from
           1.6 s, spring ω 4 ζ 0.8, ≈ 0.8 s), sx, sy (landing squash), glow 0..1, sway (rad), t } + _py _popen _psx _psy — sessionDone only,
           AFTER the flower wave → translate(x, gy) rotate(sway) scale(sx, sy) → PuzzleArt.drawBloom(ctx, size, open, t)
w.talk / w.pictures  as before (pictures: [{scene, season, flip, level, round, topic, pieces [{thing, u, v, rs}]}])
```

## 4. Layout (DESIGN §2 + §0.3) — `computeLayout(W, H, ins, cfg, age, hudKeep)`
- groundY, bubble, HUD, Toto as before. **item** = 112 (ages ≤ 5) / 104 (6+), × 1.2 when tall or phone if the board holds
  `maxSlots[age]` at 1.25 × item and the line holds `maxPieces[age]` at 1.3 × item; else the base item; else `itemMin` (104 at ages
  3–5, 96 at 6–7 — only iPad 4:3 with insets needs it, ≥ 110 css px there); landscape: if still nothing fits, the board may grow to
  2.5 : 1 (`layout.wide`). `maxSize` = 1.35 × item at ages ≤ 4 (the size topic's big piece), else item.
- **The hanging band.** `swingRise = max(pegAbove 8, maxSize/2·sin 0.35 − pegLen·cos 0.35)` (how far a swung top corner / the peg
  reaches above the rope; 13 px at item 112, ages ≤ 4); `hang = pegLen 12 + ropeSagCap 12 + ropeBounceMax 3 + maxSize`.
  **Landscape:** tray.y (zone line = board bottom + 30) = min(H − ins.bottom − item − (phones 76 : 96), groundY − 4 − 44 − swingRise −
  hang); ONE row, rope at `line = tray.y + 44 + swingRise`, the biggest piece at the deepest sag ends at `row.y = line + hang ≤ groundY − 4`.
  **Portrait:** row 0 hangs down to groundY − 4 (right of Toto); rows above are `max(1.3 item, hang + swingRise + 6)` apart (beside
  Toto, else lifted above his head and extended left), `line = row.y − hang`; tray.y = top line − swingRise − 44.
  → every peg, the rope and every piece swung to ±0.35 rad stay **≥ 44 px below the board drop zone** (so below every slot zone);
  a row's deepest piece stays above the swing tops of the row below.
- **Lines** (`_layoutPieces`): one per used row, from the outer spots ± 0.55 × item (inside the screen ± 8 px); posts stand on
  groundY. Spots as before (the fewest rows from the bottom, spacing clamp(span / (c − 1), 1.3, 1.6) × the round's biggest piece).
- Board sizes vs the floating tray (`docs`: board w × h, age 4): 960×720 447×255 (was 509×291), 1556×720 551×220 (653×261),
  720×1556 672×524 (same), 720×960 672×200 (258), 1036×720 447×255 (509×291); ages 5+ landscape unchanged (the trayBelow bound binds).
- Slots, drop zones (+30 px sides / down, **+90 px up**), board zone (+30) unchanged. Checked on 17 viewports × 5 ages + 400 fuzzed.

## 5. Motion (all numbers are `RG.CONFIG`)
| what | how | numbers |
|---|---|---|
| paper wipe-in | `unroll` = 1 − (1 − u)³ over 0.7 s; `ox` springs 60 → 0, `tilt` = vox × 4e-4 (≤ 0.04); `boardIn` | ω 11, ζ 0.68 |
| **rope** | rest displacement d(u) = sag0·4u(1−u) + Σ loadᵢ·dipᵢ·g(u, aᵢ)/0.25 (taut string under point loads: g = u(1−a) / a(1−u)); soft cap 12·(1 − e^(−d/12)); + bounce b·sin(πu); never above the posts. sag0 = 10 px per 700 px of rope (5–8 px); dip 3 px × size / item; a piece's `load` eases 0 ↔ 1 | load spring ω 12, ζ 0.8; bounce ω 14, ζ 0.12, ± 3 px |
| rope kicks | pickup: springs UP (first peak 4 px × sin(πa)); re-peg: dips 3 px; slid in: 1.5 px | |
| **pendulum** | θ'' = −(g/L) sin θ − c θ' − (g/L)·0.15·wind + 0.03·a_peg/L·cos θ; L = boxH/2 + pegLen; \|θ\| ≤ 0.35 (reflect × −0.3). ω₀ = √(g/L) ≈ 4.4 rad/s (period ≈ 1.45 s at item 112), ζ = c/2ω₀ ≈ 0.18 | g 1400, c 1.6 |
| wind lean | steady wind w → θ = −0.15 w (pieces hang downwind): breezy gusts ± 0.8 → ≈ ± 0.12 rad (measured −0.17…+0.06 with the swing), calm moods ≤ 0.02 | |
| slide-in | 0.25 s + 0.15 s stagger, left piece first: the peg starts at x = W + size ON the rope; an eased target wD·(1 − u)³ (wT = clamp(0.45 + wD·0.0005, 0.5, 0.95) s) pulls it on a spring; the slide's acceleration swings the piece (trails at the start, swings forward at the stop: peak ≈ 0.17–0.23 rad); `wave` once; `pieceLand` when it has stopped (u ≥ 0.6, < 4 px left, speed > −25 px/s) + rope bounce + squash 0.06; enter ≈ 1.2–1.35 s | ω 9, ζ 0.6 |
| idle wiggle | every 2.6–5 s one hanging piece gets a swing kick ("pick me!") | 0.12 rad |
| drag | as before: spring follow, lift 0 → 1, scale 1.12, pendulum tilt from the velocity (± 0.35) | ω 28, ζ 0.75; tilt ω 9, ζ 0.35 |
| pickup | the peg pops open (`open` 1 → 0 in 0.5 s, linear), the rope springs up | |
| snap / near / wrong | as before (snap 0.16 s ease-out-back; near-miss arc apex 36 px; wrong shake ± 10 px 0.4 s then an arc, apex 120 px) — every arc home ends EXACTLY under the peg's live position (the arc is shifted smoothly onto the moving rope) | |
| **re-peg** | the peg opens to 0.8 in the last 0.2 s, snaps shut in 0.12 s; the rope dips; the piece swings (first peak 0.25 rad, in the direction it was moving); squash 0.6 × the old landing squash; `peg {id, kind, x, y}` | |
| tap | glides back under its peg (0.16 s, straight), swing kick 0.3 rad away from the finger, `tapPiece` (on release) + `peg {kind:'tap'}` | |
| rain drips | mood 2 (rain), state round: every 1.5–3 s one hanging piece → `drip {id, x, y}` at its lowest point | |
| counting / alive | as before; garden alive motions: barrow trundles ± 14 px, kite floats up + sways, can tips and pours, spade digs, birdhouse sways, umbrella / boot hop, animals hop twice, pot / shapes / bananas / dots / glyphs a bounce wave | alive 2.4 s |
| **page turn** | `boardOut`; board.turn = smooth(t / 0.9); lines fade out over 0.3 s | 0.9 s |
| **seed → plant** | then `w.seed` flies on an arc from the board centre to flower spot i (0.6 s, apex 110 px, never above ins.top + 30; the target follows a resize) → `plant {i, x, y}`, Toto happy hop, `w.flowers[i]` grows (spring ω 6.5, ζ 0.35: ≈ 30 % overshoot, at 0.95 by ≈ 0.45 s, settled ≈ 1.2 s); the next round 0.15 s later. Turn phase total 1.65 s (Treasure Map 1.35 s) | |
| flower bed | 16 slots between Toto's right edge + 40 and the right edge − 40 at groundY − 4, filled in a spread (bit-reversed) order 0, 8, 4, 12, 2, …; recomputed on resize; flowers sway = wind × 0.15 + 0.05 sin(1.4 t + φ) | |
| **finale** | sessionDone: every flower pulses (`pulse` sin over 0.5 s) in a wave left → right, `bloomWave {i, k, n, x, y}` 0.25 s apart; 0.3 s after the last: `bloom {x, y}` — the sunflower rises (ease-out 0.8 s, landing squash 0.12), at 1.6 s `bloomOpen {x, y (head)}` + Toto cheers, the petals unfold (ω 4, ζ 0.8, ≈ 0.8 s), glow over 0.6 s; it sways 0.6 × the flowers | |
| hint hand | as before (1.6 s cycle from the piece's rest centre to the slot) | |
| **snail** | 3–8 s after the first ask (surprise round): it appears at the RIGHT end of its ledge (the top of the board frame, else the speech bubble, else the bottom frame — never over Toto, the HUD, the bubble or any piece's hit circle + 20 px), peeking out of its shell (0.6 s fade-in, flap 1 → 0); creeps LEFT at **35 px/s** (step phase 1.2 Hz) up to 3 s to the spot farthest from the open shadows, pauses 2.2 s (eye stalks look around), creeps back right; at ≈ 9 s after it appeared it tucks in and fades in place (0.6 s). Tap → `snailTap`: tucked in for 1.2 s, then it peeks out and stays ≥ 2 s more. Untapped → once more 5 s later. Leaves at once when the picture is done | width 96 |
| bubbles + frog | as before (4–6, r 24–34, rise 45–70 px/s, wobble ± 14 px; right of the board when there is room, else over the board; never over a piece); the frog (`w.fish`) peeks out under them when they rise right of the board, `puff` on each bubble | |
| Toto | as before; happy hop on `plant`, wave at `bloom`, cheer at `bloomOpen` | |

## 6. Rounds, help, stars — unchanged from the Treasure Map (see DESIGN §5.2 + the QA notes below): askGap 1.0 s, assist after 3
no-progress actions at ages ≤ 4 (6 from 5), taps never light the 2-miss hint, idle 12 s × 1.5 up to 30 s, chapter limit 65 s /
min 2 rounds, short-round budget 30 / 48 / 62 s, one surprise round per chapter (round 1 or 2), stars 3 / 2 / 1 by misses.

## 7. Events (every positional event carries x, y in logical px) — NEW / CHANGED in bold
| event | fields | when |
|---|---|---|
| `session` / `level` / `round` | as before | |
| `boardIn` | x, y (board centre) | the paper starts to wipe in |
| **`wave`** | x (W), y (rope) | once, when the first piece starts sliding in ("zip") |
| **`pieceLand`** | id, i, x, y (= the PEG clip point) | a slid-in piece stops at its spot (peg "clip") |
| **`peg`** (was `splash`) | id, kind 'home'\|'near'\|'tap'\|'wrong', x, y (= the peg) | EVERY time a piece is pegged back on the line ("clip") |
| **`drip`** | id, x, y (the piece's lowest point) | rain mood: a hanging piece drips one drop (every 1.5–3 s) |
| `ask`, `pickup`, `tapPiece`, `placed`, `count`, `stepDone`, `nearMiss`, `wrong`, `home`, `soft`, `pokeToto`, `hint`, `assist`, `idle` | as before | |
| `roundDone`, `alive`, `ooh`, `poof` | as before | |
| `boardOut` | x, y (board bottom centre) | the page turn starts ("fwip") |
| **`plant`** | i (flower index), x, y (its spot on the bed) | the seed lands; flower i starts growing |
| `snail` / **`snailTap`** | x, y | the snail appears / is tapped (tucks into its shell) |
| `bubbles` / `bubblePop` | x, y, n · x, y | |
| **`bloomWave`** | i, k (order), n, x, y | sessionDone: each flower re-blooms, 0.25 s apart, left → right |
| **`bloom`** | x, y (gy) | the sunflower starts rising (after the wave) |
| **`bloomOpen`** | x, y (the flower head) | 1.6 s later: the petals open (fanfare, petals + confetti) |
| `talk` / `talkAsk` / `talkResult` / `levelDone` | as before | |
| **`sessionDone`** | stars, pictures, flowers (count) | |
Removed: `splash`, `scrollCatch`.

## 8. Content (`RG.Content`, DESIGN §0.2 / §5.1)
- OBJECTS can, boot, umbrella, pot, barrow, spade, birdhouse, kite; ANIMALS ladybird, butterfly, bee, bird, rabbit, hedgehog, duck,
  squirrel; SCENES colors beds · shapes shed · count orchard · animals / initial pond · size lawn · letters / lower / add / sub /
  oddeven fence. Counting at ages ≤ 4: `kind 'bananas'` (nameKind `bananas`, n 1–5).
- `initial`: EN ladybird L, butterfly B, bee B, bird B, rabbit R, hedgehog H, duck D, squirrel S → 6 distinct initials; VI (noun
  after "con") bọ rùa B, bướm B, ong O, chim C, thỏ T, nhím N, vịt V, sóc S → 7. Rounds hold ≤ 5 pieces (4 + 1), so every initial
  round has distinct initials in both languages (self-checked).
- Everything else (counts, distractors, colour clashes, prevAns, usedKeys) unchanged; `content_stats.js 100`: all rounds valid.

## 9. Weather (`RG.Weather`, DESIGN §0.4)
`setWeather(i, {instant})` (0 sunny, 1 breezy, 2 rain, 3 rainbow; 2.5 s crossfade), `resize(W, H, groundY)`, **`setLawn(y0, y1)`**
(`setWater` = alias; default groundY − min(70, 0.1 H) … groundY − 2: dew glints, rain splash rings), `update(dt)`, `setParty(on)`,
`addDust`, `burst(x, y, {kind: 'stars'|'sparkle'|'petals'|'splash'|'confetti'|'dust'|'dots'|'leaves', n, color})` — **petals**:
tinted `petal` sprites (soft pinks / yellow / lilac / peach / white / sky), a pop then air drag and a fluttering fall ≤ 70 px/s that
the wind carries, spinning (flipX). `ambient = { skyTop, skyMid, skyBottom, tint, light, darkness, sunX, sunY, sunA, wind, gust, tree,
rain, rainbow, window (= rain; lantern alias), puddles (rain → 1, rainbow 0.8, dries in 4 s), mood, moodIndex, env, envFrom, envMix,
party }` (`sea`, `whitecaps` removed). Skies sunny #86CDF0 → #E2F4FB, breezy #9CCFEA → #E8F4F6, rain #8FA3B8 → #CBD6DE, rainbow
#86C9EE → #FBE9D6. Particles: sunny 7 dew `sparkle` glints on the lawn + 8 `mote`; breezy 10 `leaf_a`/`leaf_b` + 10 **`fluff`**
(dandelion fluff: floats at any height, drifts ≈ 150 px/s × wind, bobs, a gust lifts it); rain 40 `rain` + `splash` rings on the
lawn strip; rainbow 8 sparkles + 5 `droplet`s. Sprites: sparkle, mote, leaf_a, leaf_b, fluff, rain, splash, droplet, star,
confetti_a, confetti_b, dot, dust, petal. Wind model, gusts, clouds, cap 120 unchanged.

## 10. Bot (`RG.Bot`)
Unchanged: every press aims at `pieceHit(id)` = the CURRENT swung centre; drags along a Bézier to the slot ± 30 px.

## 11. Playtest
**Rainy Garden (2026-12-02, `hs_playtest.js --n 30 --ages 3,4 --jobs 4`, 788 sessions, 0 failed, 0 NaN / stuck states / pieces off
screen / rounds > 120 s / "2 wrong without a hint")** after the washing line, page turn + seed (+ 0.3 s per round):
| model | age | session min (p90) | chapter s mean [p10–p90] | max round s |
|---|---|---|---|---|
| typical | 3 / 4 | 5.8 (6.2) / 5.8 (6.2) | 83.4 [73.5–95.7] / 83.2 [73.7–91.8] | 42 / 49 |
| slow 3-year-old | 3 / 4 | 6.9 (7.8) / 7.0 (7.8) | 99.9 / 100.9 | 102 / 95 |
| tap-only / tap the right one | 3–4 | 6.0–6.1 (6.5–6.6) | 86–88 | 100 % done |
| slow tap-only | 3 / 4 | 7.5 (8.2) / 7.6 (8.4) | 109 / 110 | 100 % done |
| perfect | 3 / 4 | 4.8 / 5.5 | 69 / 78 | |
The same run with the Treasure Map's world.js: typical 5.8 (6.1–6.3), slow3 6.9–7.2 (7.5–8.1), slow tap-only 7.4 (8.1–8.3) — the
new motion costs nothing measurable; the slow tap-only p90 just over 8 min is model variance there too (it never drags; every
round needs the assist). `extra_stats --n 40 --ages 3,4`: slide-in round → first ask 1.22–1.25 s (p90 1.33), page turn + seed →
next round 1.67 s, 1.0–1.3 peg-backs / round, 9–11 drips per rain round, asked piece is the last one left on 3.8–4.3 % of asks (0 %
of non-final asks).
Earlier history (Pom's Puzzle Town / Treasure Map QA rounds 2 and 5) is why assistAfterYoung = 3, askGap = 1.0, chapterTimeLimit = 65,
chapterMinRounds = 2, a distractor in every round but the first warm-up, sizeK 1.35 / 0.9.

## 12. Deviations from DESIGN (agreed / to note)
- State during alive / turn is `roundDone` (phase `alive` / `turn`); `sx`, `sy` include the lift scale; `w.pieces` is in draw order;
  slots and placed pieces are in board rest coordinates.
- **Hanging geometry:** `pegLen` 12 (DESIGN ≈ 22: shorter so the peg visibly clips the piece's top edge; the vertical budget is the
  same either way — the swing rise dominates); the pendulum uses centre = peg + L·(−sin θ, cos θ) with rot = θ (DESIGN writes
  (sin θ, cos θ): with canvas rotation that would tilt the piece away from its peg); sag ≈ 10 px / 700 px and dips ≈ 3 px (DESIGN 14 /
  6) with a soft cap at 12 px so the boards stay big enough — the landscape board is ≈ 36–45 px shorter than the floating tray's.
- `itemMin` 104 at ages 3–4 and a 2.5 : 1 landscape board fallback (`layout.wide`) so iPad 4:3 with insets still fits.
- The snail keeps the board-frame ledge (DESIGN "along groundY" would put it under the hanging pieces); it appears / leaves by
  fading in / out of its shell in place (states keep the old names `land` / `walk` / `flap` / `fly`).
- `w.fish` = the frog; it sits at the bottom of the bubble band right of the board (not on the ground: the washing line is there).
- The flower bed is filled in a spread order (not left → right) so a 4-round chapter already decorates the whole garden.

## 13. QA fix round (2026-12-02, after the first visual / functional / playtest QA)
- **Landscape layout (all landscape shapes):** the speech bubble moved into the LEFT column above Toto (`bubbleCol`: x =
  ins.left + 12, y = ins.top + 18, w = up to the board frame − 10, h ≤ 168 and ≥ 16 px above Toto's box; the DOM bubble hugs
  its text there: min 55 % of the box, balanced lines, font ≤ 0.125 × width). The board starts at ins.top + 18 + frame + 8 and
  is the bigger of (A) beside the measured HUD (right edge ≤ HUD x − 20) or (B) full width under the HUD; height ≤ tray − 30,
  aspect 1.4 … 1.75 (2.5 on phones / wide). iPhone landscape age 4: board 537×215 → 744×314; iPad 1180×820: 381×218 →
  ≈ 606×355. Phones in landscape never use an item below 112 (`phoneItemMin`), so ages 6–7 keep ≥ 100 css hit circles.
  Measured top boxes push the board down only where they overlap its x range.
- **Snail ledge:** a ledge whose head band would leave the screen is skipped (landscape: the board is at the top) → the snail
  creeps along the easel's bottom ledge there; it always creeps ≥ 2.5 s in before pausing (a ≈ 8–9 s visit on any ledge).
- **Washing line:** several rows share ONE pair of tall posts (the right post always; the left one unless a rope at Toto's
  height would then cross him). Outer pieces never swing off the screen: |θ| is limited so the swung box edge
  (peg ± (L·|sin θ| + w/2·cos θ + h/2·|sin θ|)) stays inside the safe area + 2 px (not while sliding in).
- **Frog in portrait:** with no room beside the board the frog peeks out of a lawn puddle under the board's bottom-right corner
  (≤ the top rope − 26); the bubbles rise over the board's right half.
- **Bananas:** every bananas piece is ONE cream garden tag (136 × 132 design units, a string hole on top) with the bananas on
  it (same banana size for every n); the shadow = the tag with light banana marks (like the dot cards).
- `windSwing` 0.15 → **0.25** (breezy lean now visible: ≈ ± 0.2 rad); `levelDoneTime` 3.6 → **5.0** s (the chapter praise with
  the child's name is heard in full).
