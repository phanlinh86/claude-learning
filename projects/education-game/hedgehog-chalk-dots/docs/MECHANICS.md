# Tobi's Chalk Dots — Mechanics (`TC.CONFIG`, phases, motion, render contract, events, playtest)

Owner: mechanics engineer. Code: `game/js/{rng,content,world,weather,bot}.js`. Contract: `docs/DESIGN.md` §2, §5.1–5.4.
Tests: `node tests/unit/run.js` (27 tests, ≈ 14 s: ≈ 5 300 generated rounds re-checked independently, rounds played through
the world API, taps + drawings, full bot sessions; `node tests/unit/run.js <name part>` runs a subset; uses the real
`game/js/pictures.js`, or `tests/unit/stub_pictures.js` when it is missing / `SP_STUB_PICTURES=1`).
Sims (report-only, `tests/sim/`): `node tests/sim/hs_playtest.js [--n 60] [--ages 3,4] [--models typical,drawer,…] [--jobs 4]
[--config '{…}'] [--tag x]` (→ `tests/sim/out/hs_<tag>.md` + `.json`), `node tests/sim/determinism.js`,
`node tests/sim/content_stats.js [chapters]`; `hs_browser*.js` / `hs_voice_*.js` drive the real page in Playwright (`?bot=1`).

## 1. Conventions
- Logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise. **Screen space = world space** (no camera).
- `update(dt)` runs fixed sub-steps of `CONFIG.step = 1/120 s` (dt capped at 1 s per call, so `?speed=N` works). At the start
  of every sub-step each moving value is copied into its `_p` twin; render `v = _v + (v − _v)·w.alpha`.
- **Board px**: dots, lines, the ghost outline and the reveal live in the 600 × 400 box of the board's inner writing area:
  `X = canvas.x + x·s`, `Y = canvas.y + y·s` (`w.boardToScreen`). They follow the board through any rotation by themselves.
- Determinism: content and the surprise round use the world's seeded `TC.RNG`; cosmetic randomness (blinks, line seeds, jig
  sign, pigeon / ladybug direction) a second seeded generator. Same seed + the same inputs on the same sub-steps → the same
  events whatever the frame size (`tests/sim/determinism.js`: 35 age × model sessions incl. drawings, replays at 1/30, 1/60,
  1/120 s frames — all identical).

## 2. Public API (`TC.World`)
`new TC.World({seed, age, lang, width, height, ins, config, hudKeep})`, `setViewport(W, H, ins)`, `setAge(a)` / `setLang(l)`
(next `newSession`), `newSession({lastTopics})`, `levels`, `startLevel(i)`, `update(dt)`, `drainEvents()`, `skipTalk()`,
`resetNudges()`, `talkAnswer(choiceId)` → bool, `hint()` → `{target:'dot', id}` | null, `prompt()` → `{promptKey, params, mode,
step, follow, nameKind, nameValue}` in enter / draw, else null.
Fields: `layout, state, phase, level, topic, round, roundsPerLevel, step, stepInfo, cur (the round), stars, levelStars,
roundStars, misses, talk, talkAnswered, alpha, interactive, weather, picture, st, dots, pen, lines, drag, retract, ghost, wipe,
reveal, lineAlpha, chalk (alias brush), pic, tobi, hintHand, pigeon, bug, canvasGlow, gallery, pictures`.
`interactive` = state 'round' ∧ phase 'draw' ∧ the step is asked ∧ no line still growing.

**Input (one pointer; `TC.Input` calls these with logical x, y):**
- `pointerDown(x, y)` → `'bug'` | `'pigeon'` (they react on the press, unless an active / decoy dot is under the finger in
  the draw phase — a dot always wins) | `'press'` | null.
- `pointerMove(x, y)`: a press within `penGrabR` 70 px of the pen dot that travels > `dragStartPx` 18 px becomes a **drag**
  (`w.drag`, event `dragStart`). While drawing, entering a live dot resolves like a tap on it: the target within `dotHitR`
  52 board px, any OTHER live dot only within `dragWrongR` 34 (its visible disc — grazing a decoy is not a mistake).
  Connect → the stroke goes on from the new pen dot (seq: at once; pick: after the next ask — the live line waits through
  the ask gap); wrong → the drag ends and the live line retracts (`w.retract`, 0.18 s).
- `pointerUp(x, y)` → `'connect'` | `'wrong'` | `'notYet'` | `'already'` | `'pokeTobi'` | `'assist'` | `'dragCancel'` |
  `'drag'` (a drawing lifted on the pen dot: silent) | null. A drag released anywhere else → `dragCancel` (not a mistake;
  counts toward the hint). Without a drag: a **tap** when moved < `tapMovePx` 40 px (max with `world.tapMoveMin`) and held
  ≤ `tapTime` 1 s, handled at the PRESS point; a still press on an active / decoy dot is a tap however long it is held
  (3-year-olds press and hold); a sweep that STARTS on the asked dot (drawn backwards to the pen, or anywhere) connects it;
  a sweep that ends on a live dot counts as a tap there; else `soft {kind, offPen}` — a non-pen stroke in the draw phase
  (`offPen` true) counts toward the 2-miss hint (`_noProgress`) and every `soft` resets the idle timer (`_touch`);
  main says `startAtPen` once per round.
- **Phone touch bias** (main.js `toLogical`, not the world): on phones (coarse pointer, short side < `touchBiasMaxShort` 500
  CSS px) a canvas touch is shifted DOWN by `touchBiasY` 16 CSS px — children tap a little above the dot they look at
  (playtest P1-1). `TC.debug.touchBias` reports it; `answer()` points are dot centres (16 px is well inside the 38.9 px tap
  radius on iPhone).
- `cancelDrag()` (touchcancel / pause / blur): the finger is gone, no event; the live line retracts.
- `tap(x, y)` = an already-classified tap. Tap resolution: the nearest active / decoy dot within `dotHitR + hitPad` 66 board px,
  else the nearest done / pen / future dot within 52; else Tobi (pokeTobi), else the empty board / sidewalk (no progress).
  A tap while a line still grows snaps it to done and is handled at once (fast counting never loses a tap).
- **Debug hooks** (logical px): `answer()` → `{dot, x, y}` | null, `dotScreen(id)` → `{x, y, r}`, `penScreen()` → `{x, y, r}`,
  `bugHit()` / `pigeonHit()` → `{x, y, r}` | null (only while tappable), `tobiHit()` → `{x, y, w, h}`.

### Deviations / additions vs DESIGN §5.2 (also listed at the top of world.js)
`chalk.state` also `'home'` (in Tobi's paw); extra fields `w.ghost`, `w.retract`, `layout.rail`, `w.brush` (= chalk); extra
events `wipe`, `bugTurn`, `sparkles`; `dust.kind` ('line'|'close'|'reveal'|'decoy' — decoys puff away as chalk dust);
pick-mode ask gap (not interactive); seq out-of-order = `wrong`; `notYet` only for pick-mode specks; drag forgiveness
(`dragWrongR`); tap tolerance 40 px; pick-mode dot counts at the low end of the DESIGN bands (§6).

### States and phases
`menu → intro (2.5 s, chapter banner) → round [enter → draw → close → reveal → alive] → roundDone (clear 0.4 s) → … →
talk → levelDone (1.8 s) → … → sessionDone`.
- **enter**: if the board still holds the last outline (`w.ghost`), the sponge wipes it (`w.wipe` 0 → 1 over `wipeTime` 0.6 s,
  event `wipe`); then the outline dots pop in (`popStart` 0.15 s, `popStagger` 0.09 s, spring), `enterTail` 0.35 s → draw.
- **draw**: `ask {first:true}`. Seq mode: every unconnected dot is active; each connect asks the next (`ask {follow:true}`) in
  the same tick. Pick mode: the target speck grows (kick) and its decoys pop in at the ask; a right dot → its decoys puff
  away (`dust kind 'decoy'`), `askGap` 0.45 s → the next ask. Last connect → `closeGap` 0.7 s after the line is done → close (was 0.25: the last count
  word now finishes before the closing line).
- **close**: event `close`; the closing line last → first draws itself over `closeTime` 0.45 s (the chalk rides it).
- **reveal**: event `reveal {name}` + `dust kind 'reveal'`; `w.reveal` 0 → 1 (smoothstep) over `revealTime` 0.9 s, `w.lineAlpha`
  (dots + lines) 1 → 0.25, `pic.alpha` = 1.
- **alive** (2.4 s): Kiki's motions on `w.pic` (drive / hop / fly / float / glow; fly / float / hop never behind the bubble /
  HUD), `puff`, `hop`, `sparkles` events → `roundDone {stars, misses}`. The 0.25-alpha outline stays as the ghost.
- A chapter is 4 rounds; when ≥ 3 rounds are done and it ran > `chapterTimeLimit` 78 s it goes to Talk time early. A round
  that starts after `shortBudget` [—, 34, 54, 70] s into the chapter is `short` (content: the low end of the dot band).

## 3. Render contract (what render.js reads)
| field | meaning |
|---|---|
| `layout.canvas {x,y,w,h,s}`, `layout.frame`, `layout.groundY` | board inner box, frame width, legs end |
| `w.dots[i]` `{x, y, label, state, pop, jig, glow, alpha}` + `_ppop _pjig _palpha` | draw when pop > 0.001 at scale pop·(1 + jig); `state` picks the look (future speck, active, decoy, done, pen, gone = popping out) |
| `w.lines[i]` `{a, b, t, _pt, seed, kind}` | chalk line from dot a toward dot b, `t` drawn; alpha `w.lineAlpha` |
| `w.drag {from, x, y}` / `w.retract {from, x, y, t}` | live line from the pen dot to the finger / shrinking back (t 1 → 0) |
| `w.ghost [{x0,y0,x1,y1,seed}]`, `w.wipe` | last outline at 0.25 alpha; the sponge band at `wipe` (0 < wipe < 1), ghost right of the band only |
| `w.chalk {x, y, angle, press, state}` + `_px _py _pangle _ppress` | the chalk stick, tip at (x, y) |
| `w.reveal`, `w.picture`, `w.st`, `w.pic {x,y,rot,sx,sy,wig,alpha,glow}` | `ChalkArt.drawReveal(ctx, pic, st, reveal)`, then the alive transform |
| `w.bug {x, y, rot, dir, wing, state, size}` + `_px _py _prot _pwing` | translate → rotate(rot) → scale(dir, 1); `ladybug_fly` when wing > 0.5 |
| `w.pigeon`, `w.hintHand {x, y, press, alpha}`, `w.canvasGlow`, `w.tobi {mood, look, blink}` | as Kiki |

## 4. Layout (`setViewport` → `w.layout`; plan always `{n: 0, pot: false}`)
Bubble / HUD as Kiki. Landscape: Tobi (250 px) left of the board; the board fills the band between the bubble / HUD and
`groundY − legMinLand 48` (A-frame legs), width-limited by Tobi + margins, `s ≤ sMax 1.25`, centred. Portrait: Tobi
bottom-left on the sidewalk, the board above his head, full width (`sideMPort` 20), placed at `portBias` 0.3 of the free band
(closer to the bubble that asks) but never higher than needed to keep a `fishLaneBandPort` 110-px pigeon lane under the
real bubble when the free band allows (iPhone 393×852: bubble bottom 201 → board top 263 CSS px, was 337). Portrait Tobi is as tall as `tobiHPort` 300 while the full-width board still fits above him,
down to `tobiHPortMin` 170 on short portraits (iPhone 393×852: 164 CSS px tall, board 62 px under the bubble; iPad 820×1180:
270 CSS px). Landscape `tobiGap` 18 (was 8: his nose touched the board leg).
`layout.brush` = the chalk's home in Tobi's paw (`tobi.x + 0.3h, tobi.y − 0.5h`; render may refine with
`docs/art/tobi_hand.json`). `layout.rail {y = canvas.y − frame/2, x0, x1 (railInset 26 inside the corners)}`. `fishY` = the
pigeon lane (free band above the board — under the real DOM bubble too — when ≥ 120 / 110 px, else across the top of the
board; then `layout.fishFree` is false and that round's surprise is the ladybug instead, so the pigeon never crosses the dots:
iPhone / iPad landscape and iPad portrait show only the ladybug; iPhone portrait keeps the pigeon). Scale on the 15 tested
viewports ≥ 0.85; the dot hit radius ≥ 40 screen px everywhere.

## 5. Motion (per 1/120 s sub-step)
- **Dot pop**: damped spring to `popT` (0 or 1), ω 22, ζ 0.55 → overshoot ≈ 1.12, settles ≈ 0.3 s; pop-out clamps at 0.
  Activation (speck → target) adds a kick of 0.35. **Jig**: spring ω 24, ζ 0.16 (a long wobble), kicked by a wrong tap
  (0.22, random sign), connect (0.14), notYet (0.1), soft (0.06); scale = pop·(1 + jig). **Glow**: 1 for `hintTime` 3 s,
  eased in ×6/s, out ×3/s.
- **Lines**: `t = t0 + (1 − t0)·easeOut2(u)`, `u += h / T`; T = `lineTime` 0.28 s (tap: t0 0, drawing: t0 `dragLineT0` 0.7 —
  the finger already drew most of it), close: 0.45 s. Done → `lineDone` + `dust`.
- **Chalk**: a 2-D damped spring to its target — line tip (ω 60, ζ 0.9: rides the tip), finger (ω 34, ζ 0.75), pen dot with a
  5 px bob at 0.8 Hz (ω 14, ζ 0.8), paw (ω 9, ζ 0.85). **Pendulum**: `angle` is a spring (ω 13, ζ 0.3) toward
  `−clamp(vx·0.0011, ±0.7)` — the stick trails its motion and swings back past upright when it stops. `press` → 1 while
  drawing (×14/s).
- **Wipe** linear 0.6 s; **reveal** smoothstep 0.9 s; **lineAlpha** follows the reveal to 0.25.
- **Ladybug**: crawls the rail at `bugSpeed` 40 px/s (rail parameter u, so it follows rotations) with a 4 Hz scuttle (±0.06
  rad, 0.8 px bob), turns at the ends (`bugTurn`). Tap → `fly` 1.3 s: wings open over 0.15 s with an 18 Hz buzz (0.85–1),
  a loop of R 60 px (θ = 2π·smoothstep(u), x = drift·u + dir·R sin θ, y = −vs·R(1 − cos θ) − 10 sin πu, rot = −dir·vs·θ);
  the loop goes UP when there is room under the bubble / HUD (`vs` +1) else down over the board (`vs` −1); drift 40 px
  along the rail; then `land` 0.3 s (wings fold, a 6 px bounce) → crawl.
- **Pigeon** and **alive** motions: unchanged from Kiki (`../koala-city-paint/docs/MECHANICS.md`).

## 6. `TC.CONFIG` highlights (tuned)
| key | value | why |
|---|---|---|
| `dotHitR` / `hitPad` / `dragWrongR` | 52 / 14 / 34 board px | taps generous; drawings only "enter" a wrong dot on its disc (accidental wrongs 14–39 % of strokes → 0 %) |
| `penGrabR` / `dragStartPx` / `tapMovePx` | 70 / 18 / 40 screen px | start a drawing near the pen; a wobbly tap is still a tap |
| `lineTime` / `dragLineT0` / `closeTime` / `askGap` / `closeGap` | 0.28 / 0.7 / 0.45 / 0.45 / 0.7 s | snappy chalk, readable; closeGap 0.25 → 0.7 (voice pacing, playtest P2-4) |
| `touchBiasY` / `touchBiasMaxShort` | 16 / 500 CSS px | phones only, main.js; high taps: hint rounds 45 → 19 % at age 4 (playtest sim) |
| `tobiHPort` / `portBias` / `tobiGap` | 300 (≥ 170) / 0.3 / 18 | was 210 / 0.6 / 8 (visual QA P2-5, P3-1) |
| `wipeTime` / `popStagger` / `revealTime` / `aliveTime` | 0.6 / 0.09 / 0.9 / 2.4 s | |
| `chapterTimeLimit` / `shortBudget` | 78 s / [—, 34, 54, 70] | was 85 / [—, 36, 58, 76]: typical chapters in 60–100 s rose from 31–88 % to 73–97 % |
| `hintAfterMisses` / `hintCooldown` / `assistAfter` (old) | 2 / 6 s / 4 (4 from age 5) | no-progress taps: wrong, notYet, empty board, sidewalk, dragCancel, off-pen stroke; was 6 / 5 (random tapper age 4: 8.5 → 7.2 min) |
| `bugSize` / `bugMinCss` / `bugR` | 56 px / 34 CSS px / 56 px | the ladybug is ≥ 34 CSS px wide on phones (main sets `world.cssScale`); hit radius scales with it |
| `idleTime` ×`idleBackoff` → `idleMax` | 12 s ×1.5 → 30 s, hint from the 2nd | |
| `surpriseTypes` / rounds | pigeon, ladybug / round 1 or 2 | one per chapter, rotating |
| `bugSpeed` / `bugLoopR` / `bugFlyTime` | 40 px/s / 60 px / 1.3 s | DESIGN §5.2 |

## 7. Content (`TC.Content`, DESIGN §5.1)
- Pictures: `parts` templates only (15, each with the artist's 10–11-vertex `outline`, `name`, advisory `minDots`, a pale
  `def` and a `vivid` colour per part — the reveal blooms in `vivid`); no repeat inside a chapter. **Warm-up** (3 dots): a
  template whose 3-dot outline reads as the thing (`minDots` 3: party hat, traffic cone, pizza slice, kite), unused first,
  never back-to-back; the three warm-up-only shapes (`warmUp: true`) are kept out of the other rounds. Other rounds: across
  the session the unused ones first, **readable first** (templates with `minDots ≤ N`, then
  `≤ N + 1`). Outline dots = `TC.Pictures.simplify(outline, N)` rotated so dot 0 is the top-most-left (min x + y). Fallback
  when a template has no outline: convex hull of the parts' bbox corners resampled to 10 vertices ≥ 96 px apart; local
  Visvalingam copy when `simplify` is missing.
- **Dots N** (warm-up round 0 = 3): seq count 3: 3–4 · 4: 4–5 · 5: 6, 8, 10 by round (1–10) · 6: 6–10 (may start higher, ≤ 12) ·
  7: 5–7 (≤ 20); seq letters ≤ 5: 5–7 from A · 6: 6–8 · 7: 5–7 (any run without capital I; VI alphabet without diacritic letters).
  Pick: 3: 3–4 · 4: 4–5 · 5: 5–6 · 6: 5–6 (was 6–7: half the age-6 chapters were cut) · 7: 5–6, rounds 1–2 at the low end,
  round 3 anywhere (a ramp). `short` → the low end.
- **Odd / even**: the same parity is asked twice in a row at most once per round (never three in a row).
- **Pick steps**: decoys age 3: 1, 4: 2, 5+: 2–3 (size: always 1 of the other size); exactly one right dot per step (checked by
  `answers()` — and independently in the tests); no value twice in a step; no value asked twice in a row; colour-blind rule
  below 5 per step (no blue+purple, red+green, yellow+orange, green+orange, no pink); age-5+ shapes are coloured ("the RED
  STAR") with one same-shape and one same-colour decoy when possible; animals ≤ 4 never bird + duck together; lower never
  i / l; no capital I shown anywhere.
- **Decoy geometry**: inside [48, 552] × [48, 352], ≥ 100 px from every outline dot and each other, ≥ 40 px from every outline
  segment, **≥ 72 px from its own step's line** (a straight stroke never grazes it), preferably 110–220 px from the target
  (relaxed band: 1–2 % of steps at age 4, 10–15 % at 5+ with 3 decoys; the segment rule was never relaxed in 22 000 rounds).
- `validate(round)` re-checks all of it; `makeRound` retries (≤ 40) — 0 invalid in `content_stats.js` (22 000 rounds) and in
  the unit test (5 280 rounds × independent checks). ≈ 0.5 ms per pick round, 0.1 ms per seq round.

## 8. Events (with screen `x, y` where an effect goes)
`session {levels}`, `level {level, topic, weather}`, `round {round, topic, surprise, templateId, name, alive, mode, dots, steps,
short}`, `wipe {x, y, T}`, `dotPop {dot, role, order?, x, y}`, `ask {promptKey, params, mode, step, steps, first, follow, round,
nameKind, nameValue, target, x, y}`, `connect {dot, label, nameKind, nameValue, n, total, step, mode, byDrag, last, x, y}`,
`stepDone {step, steps, last}`, `lineDone {a, b, close, x, y}`, `dust {x, y, n, kind}`, `wrong {kind 'dot', dot, label, got
{nameKind, nameValue, …}, want {nameKind, nameValue, dot}, streak, misses, byDrag, x, y}`, `notYet {dot, want, x, y}`,
`already {dot, pen, x, y}`, `dragStart {from, x, y}`, `dragCancel {x, y}`, `soft {kind, dot, offPen, x, y}`, `close {from, x, y, tx,
ty, T}`, `reveal {name, templateId, x, y, T}`, `alive {kind, name, x, y}`, `puff`, `hop`, `sparkles`, `roundDone {round,
stars, misses}`, `hint {target 'dot', dot, x, y, want, idle?}`, `assist {dot, x, y, tx, ty}`, `idle {n, promptKey, params,
…}`, `pokeTobi {…prompt, x, y}`, `pigeon`, `pigeonTap`, `ladybug {x, y, dir}`, `bugTap {x, y, taps}`, `bugTurn`, `talk`,
`talkAsk`, `talkResult`, `levelDone`, `sessionDone {stars, pictures, gallery [{picId, templateId, name, alive, stars}]}`.
Stars per round 3 / 2 / 1 for 0 / 1 / ≥ 2 misses (`wrong` only); a right Talk answer +1.

## 9. `TC.Weather` (DESIGN §5.3)
Kiki's moods and particles, plus `addDust(x, y, n)` → `burst kind 'dust'`: sprite `dust` (add `particles/dust.svg`; the
asset loader's sprite list must include it — `Weather.SPRITES` now ends with `'dust'`), front layer, white (no tint), size
10–18 px growing ×1.5–2.1, a soft pop out (40–110 px/s, air drag 0.04^t) then sinking at ≈ 22 px/s, alpha ≤ 0.8 fading out
over 0.7–0.9 s. Counts toward the 120-particle cap.

## 10. Playtest — `node tests/sim/hs_playtest.js --n 100 --jobs 2 --tag final` (4 520 sessions, 0 failed, 94 s)
Models: typical (age-tuned listen / think / tap times, 18–42 % drawings), drawer (≈ 95 % drawings, chains seq dots, wobbly
strokes, lifts early 10–20 %), slow3, perfect, tapper (random taps anywhere), spammer (3–4 taps/s on dots), bot1 / 0.8 / 0.5
(TC.Bot, 30 % drawings), absent. Chapter time excludes Talk time.

| model | age | session min (p90) | chapter s mean (in 60–100 s %) | round s (p90) | stars 3/2/1 % | drawn % · dragCancel/round · accidental % | hint rounds % |
|---|---|---|---|---|---|---|---|
| typical | 3 | 6.2 (6.5) | 84.5 (97) | 20.3 (27.0) | 50/30/20 | 18 · 0.10 · 0 | 21 |
| typical | 4 | 6.4 (6.8) | 87.9 (91) | 21.4 (28.6) | 59/28/13 | 35 · 0.09 · 0 | 14 |
| typical | 5 | 6.5 (6.8) | 88.9 (83) | 21.9 (30.2) | 61/25/14 | 42 · 0.08 · 0 | 11 |
| typical | 6 | 6.6 (7.1) | 90.4 (73) | 24.7 (33.5) | 61/27/12 | 37 · 0.08 · 0 | 9 |
| typical | 7 | 6.9 (7.1) | 94.9 (85) | 23.0 (29.8) | 70/24/7 | 34 · 0.07 · 0 | 6 |
| drawer | 3–7 | 6.1–6.9 (≤ 7.2) | 83–96 (73–90) | 21–24 (≤ 35) | 54–71 / 23–31 / 6–15 | 94–96 · 0.25–0.69 · 0 | 10–37 |
| slow3 | 3 | 7.5 (8.3) | 102 (55; 89 % cut to 3 rounds) | 31.6 (46.9) | 38/29/33 | 12 · 0.13 · 0 | 40 |
| perfect | 3–7 | 4.2–6.4 | 59–91 | 13.6–21.6 | 100/0/0 | — | 0 |
| spammer | 3–7 | 5.8–6.7 (≤ 7.2) | 80–93 | 19–29 | 4–25 % 3★ | — | 71–95 (assist 0.2–1.3 / round) |
| tapper | 3–7 | 7.2–10.9 | 100–155 | 32–51 | — | — | 99–100 (assist 1.4–3.1 / round) |
| bot1 / 0.8 / 0.5 | 3–7 | 2.9–3.7 / 3.2–4.2 / 3.7–5.1 | 39–72 | 9–17 | 100 / 41–61 / 10–25 % 3★ | 30–39 % drawn | 0 / 9–15 / 45–65 |

- **0 NaN, 0 stuck states, 0 chalk off-screen, 0 second-miss-without-hint** in every model × age; every engaged model finishes
  100 %; no round > 120 s except slow3 at ages 6–7 (a 3-year-old's tempo on age-7 content: 9 / 1 000 rounds, max 143 s).
- absent: idle nudges at 15.2 · 33.2 · 60.2 · 90.2 · 120.2 · 150.2 s (12 → 18 → 27 → 30 s after the first ask), nothing breaks.
- Per topic (typical): pick chapters 84–96 s, seq chapters 74–88 s (count, letters).
- Changes from the playtest: `dragWrongR` 34 + decoys ≥ 72 px from their own line (accidental drag wrongs 14–39 % → 0 %);
  pick dot ramp + age-7 pick band 5–6 + `chapterTimeLimit` 85 → 78 s (typical session p90 7.9 → 7.1 min; chapters in band
  31–88 % → 73–97 %); readable-first template choice (artist's `minDots`).
