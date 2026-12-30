# Kai's Pirate Island Hide & Seek — Mechanics (`PK.CONFIG`, layout, motion, events, weather, playtest tuning)

> **Pirate island (2026-12-30, DESIGN §0).** Internal names are kept from the camp / candy forks: `w.pip` = Kai the tiny
> dragon, `w.fire` / `layout.camp` = the treasure chest, `bench` = the driftwood log bench, `season` / `weather` = the
> weather index 0..3 (`PK.WEATHERS = ['sunny','breezy','rain','rainbow']`, `PK.TIMES` is the same array), critter = the
> crab popping out of the sand (same state machine). Everything below that says Pip / campfire / fountain / Kem / season /
> squirrel / hamster means these. No gameplay numbers changed in the re-theme (sims below re-run 2026-12-30).

Owner: mechanics engineer. Code: `game/js/{rng,content,world,weather,bot}.js`. Contract: `docs/DESIGN.md` §2, §5.1–5.5.
Tests: `node tests/unit/run.js` (51 tests, ≈ 15 s); rules audit `node tests/sim/hs_rules.js [--n 40]`. Sims: `node tests/sim/playtest.js [--n 40] [--drivers …] [--config '{…}']`
(1 000 sessions ≈ 2 min), `node tests/sim/hs_playtest.js [--n 16] [--ages 3,4,6] [--models …] [--jobs 4]` (child models),
`node tests/sim/determinism.js`, `node tests/sim/content_stats.js [chapters]`, `node tests/sim/hs_browser.js` (the real page in
Playwright, needs the lead's build). Reports go to `tests/sim/out/` (JSON is git-ignored).

## 1. Conventions
- Logical px (short side 720), seconds, radians, y DOWN, rot > 0 clockwise. **Screen space = world space** (no camera).
- `update(dt)` runs fixed sub-steps of `CONFIG.step = 1/120 s`; each sub-step first copies `x, y, rot → _px, _py, _prot`
  (friends, critter) and `shake → _pshake` (places). Render `p = _p + (p − _p)·w.alpha`.
- Determinism: content + layout use the world's seeded `PK.RNG`; cosmetic randomness (hop apexes, blinks) uses a second
  seeded generator (`_crng`). Same seed + same inputs on the same sub-steps → the same events, whatever the frame size
  (`tests/sim/determinism.js`: replays at 1/120 and 1/60 frames, all identical).

## 2. Public API (`PK.World`)
`new PK.World({seed, age, lang, width, height, ins, config, hudKeep})`, `setViewport(W, H, ins)`, `setAge(a)`, `setLang(l)`
(both apply at the next `newSession`), `newSession({lastTopics})`, `startLevel(i)`, `update(dt)`, `drainEvents()`,
`pointerDown(x, y)` → place id | `'empty'` | `'locked'` | `'pip'` | `'critter'` | null, `pointerMove(x, y)`,
`pointerUp(x, y)` → `'pokePip'` | null, `cancelDrag()`, `hint()` → place id | null, `talkAnswer(choiceId)` → bool,
`skipTalk()`, `resetNudges()`, `prompt()` → `{promptKey, params}` | null, `answerId()` → place id | null (phases ask / peek),
`placeHit(id)` / `pipHit()` → `{x, y (centre), w, h}` logical px, `placeById(id)`, `friendById(id)`.
Fields: `layout, hudKeep, state, phase, level, levels, topic, season (= weather), round, roundsPerLevel, ask, asks, misses,
askMisses, stars, levelStars, roundStars, talk, talkAnswered, alpha, time, stateTime, phaseTime, wind, surprise, places,
friends, pip, fire, critter, geo, met, interactive, lastTopics`.
Statics: `PK.World.logicalSize(cssW, cssH)`, `computeLayout(W, H, ins, cfg, age)`, `solvePlaces(…)`, `backOut(u, c)`,
**`PK.World.applySpots(spotsJson)`** → copies `spots.json` peekY values into `CONFIG.peekY` (main.js: call once after loading
`assets/default/spots/spots.json`; the node tests do it in `tests/unit/load.js` / `tests/sim/lib.js`).

### States and phases
`menu → intro (2.5 s) → round → roundDone → … → talk → levelDone (1.8 s) → intro (next chapter = next time of day) … → sessionDone`.
- `round` phases: `gather → count → ask ⇄ peek → (found → ask …) → party`; surprise `swap` sits between the 1st `found` and
  the 2nd `ask`.
- **Deviation from DESIGN**: after `party` the world is in state **`roundDone`** (phase `'leave'`) while the friends hop off to
  the right and the places shrink away (≤ 2.0 s), then the next round (`gather`) or Talk time. The `roundDone` *event* fires at
  the start of `party` (stars show while the friends dance).
- Chapter = 4 rounds; when ≥ 3 rounds are done and the chapter is > 75 s old → Talk time (`roundsPerLevel` becomes the
  rounds played so the HUD dots fill). Talk re-asks every 12 s (`talkAsk {n}`), `glowAnswer` from the 2nd re-ask.

## 3. Layout (`setViewport`, DESIGN §2)
| key | rule |
|---|---|
| `portrait`, `tall`, `scale` | H > W; H/W > 1.6 → scale 1.15 (else 1) |
| `bubble` | landscape `x = ins.left+24, y = ins.top+20, h = 122, w = min(640, W − x − ins.right − 440)`; portrait `y = ins.top + 120, h = 124, w = W − x − ins.right − 24` |
| `hud` | `x = W − ins.right − 160, y = 0, w = 160 + ins.right, h = ins.top + 96` |
| `groundY` | `H − ins.bottom − 28` (landscape) / `− 40` (portrait) |
| `pip` | `{x: ins.left + 120, y: groundY − 6 (feet), h: 230 / 250 (portrait) × scale, w: 0.66·h (hit box)}` |
| `camp` | `{x: W − ins.right − 150 (portrait − 125), y: groundY − 10, w: 200·scale}` (flames base ≈ 0.29·w above y; flame column `x ± 0.35·w`) |
| `bench[6]` | seat feet points in columns LEFT of the flame column (the spray is drawn after the friends): `x = camp.x − 0.35·camp.w − 0.5·seatSize − 8 − col·gap`, `y = camp.y + 2 + dy·seatSize`; `CONFIG.seats` = [col, dy] (0, 0) (1, 0.02) (2, 0) front row, (0.5, −0.75) (1.5, −0.75) (2.5, −0.75) back row; `gap` 0.75–0.8·seatSize; `seatSize = 0.55·spotW`, shrunk near Kem (portrait) so the gap stays ≥ 0.75 (see QA pass) |
| `rows` | landscape back `min(0.58·H, ship.y − 8)` (scale 0.86; never above halfway to the HUD line), front `min(groundY − 150, back-bench top − 8)` (1) = `layout.frontMaxY`, also the solver's lowest front row; portrait back `0.47·H` (0.88), middle `min(0.62·H, (back+front)/2)` (0.94, only > 4 places), front `groundY − 300·scale` (1) |
| `field` | landscape front row `ins.left + 330 … W − ins.right − 330` (objects clear of Pip and the flame column, QA); every other row `± 0.6·w` from the safe edges (shrinks with the places) |
| `spotW`, `spotH` | 220 (age ≤ 4), 200 (5+) × scale; drawn height = 200/240·w |
| `friendSize`, `peekRise` | `0.75·spotW`, `0.42·friendSize` (front row, unshrunk; each place has its own `fs`, `peekRise`) |
| `gather` | `{y, x0, x1}` the line the friends hop to: landscape `groundY − 18`, between Pip and the fire; portrait halfway between the front row and the ground, from right of Pip to `camp.x − 0.6·camp.w`; when crowded (spacing < 0.6·size) every 2nd friend stands 0.22·size higher |
| `exitX` | `W + 0.7·friendSize` (where friends enter / leave) |

**Place geometry** (per place, set by `_placeLayout`): `w = spotW·row.scale·k`, `h = 200/240·w`, `fs = 0.75·w`,
`peekY = y − (196 − CONFIG.peekY[kind])·w/240`, `peekRise = 0.42·fs`,
`clueTop = peekY − peekRise − clueFrac·fs` (`clueFrac` = the round's clue: hat 0.2, flag / sign / badge 0.55, ears / size 0.04).
`CONFIG.peekY` (viewBox px of the 200-tall art) — code fallbacks for the pirate kinds (all ≤ 56): **barrel 50, palm 52
(sunny) · shell 54, rock 52 (breezy) · boat 52, crates 48 (rain) · hut 42, sandcastle 50 (rainbow)**; artist B's
`spots/spots.json` overrides them at load via `World.applySpots` (unknown kinds are added) — the measured values win. Hidden-pose check: the object below the line is
196 − peekY ≥ 140 viewBox px ≥ 0.58·w tall, the hidden part of a friend is (1 − 0.42)·0.75·w = 0.435·w → never leaks below.
Camp / candy history no longer applies — re-measure with `tools/art_spots_sheet.js` (leak test) before lowering a value.

**Solver** (`solvePlaces`, deterministic from the round seed): splits n places over the rows in DESIGN order (landscape
2 → 0+2, 3 → 0+3, 4 → 2+2, 5 → 2+3, 6 → 3+3; portrait 2 → front, 3 → 1+0+2, 4 → 2+0+2, 5 → 2+1+2, 6 → 2+2+2, each with
fallbacks), tries every left-to-right row pattern (alternating rows first), and keeps per pair: same row `|dx| ≥ w + 24`;
different rows whose boxes overlap in y — the **peek box** (head + clue, `x ± 0.5·fs`, `clueTop … peekY`) never overlaps
another peek box nor another place's **object box** (`x ± 0.46·w`, `peekY … y`), + 8 px. Positions spread evenly, jitter
± 18 px. Then every clue is checked against `bubble`, `hud` and every `w.hudKeep` box (+ 8 px): a row that collides moves
down (iterated, rows stay ordered, the front row ≥ 20 px above the ground); if still impossible the places shrink
`k ∈ 1, 0.94, 0.88, 0.82, 0.76, 0.7, 0.64, 0.58`. `w.geo = {k, split, cramped, rowsY, clueFrac}`.
Measured: every viewport in the test list × ages × 2–6 places × 4 seasons fits (`cramped` never set); age-4 rounds keep
k ≥ 0.82 everywhere (iPad portrait 4 places: 0.88); 6 places on iPad portrait 720×960: k = 0.58–0.64.
After changing `w.hudKeep` call `setViewport` again (main.js does on every resize).

**Pop height** (`place.riseMax`): a popped friend stands taller than its clue box (`ears` clue: 0.46·fs); near a keep-out it
rises only to `riseMax` so its head (pop overshoot 1.1 + take-off stretch) stays ≥ 8 px below the box. The solver reserves
room for at least 0.5·fs above the head line (`CONFIG.popRoom`), so `riseMax ≥ 0.63` (iPad portrait p10 0.63, elsewhere ≈ 1).
The found friend's jump apex is capped the same way (`capTop`): it never flies under the bubble / HUD.

**Hit test** (`_hit`, in order): peek boxes → object boxes (front row first) → Pip's box → padded place boxes
(`x ± w/2, clueTop … y` + 22 px, nearest wins) → Pip + 20 px. The centre of `placeHit(id)` always picks that place.

## 4. Round flow, timing and motion (all in `PK.CONFIG`)
| phase | what happens | numbers |
|---|---|---|
| gather | places pop in (back-out 0 → 1.12 → 1, 0.35 s, stagger 0.07 s); friends hop in from `exitX` (stagger 0.12 s, hops ≤ 440 px, apex 36–50) to the gather line and **wave** | ≥ `gatherMin` 1.0 s + 0.25 s of waving; event `gather` |
| count | Pip `cover`; `countNum` 1/2/3 at 0.3 / 1.0 / 1.7 s; from 0.35 s the friends run (stagger 0.15 s, 2 hops, 3 when > 420 px, apex 28–42) to their place, land on its peek line and **duck** (rise 1 → 0 in 0.22 s, place shake + `hideIn`) | ≥ `countTime` 2.6 s and all hidden → Pip `peek` (**0.3 s**, then idle), `ready`, `ask` |
| ask | idle nudges 12 s, ×1.5, ≤ 30 s (`idle {n}`; idle n ≥ 2 also hints); tap a place → `peek` | only a real peek (or the squirrel) resets the idle timer — grass, Pip (`pokePip`) and empty-place taps do not; the **3rd Pip / empty tap within an ask glows the answer** (`softTapHint`, no cooldown) |
| peek | the place opens (`openK` 0 → 1 in 0.18 s on a back-out, c = `openBack` 1.4: reaches 1 at ≈ 0.09 s, peak ≈ 1.07, settles; `open` = clamp(openK, 0, 1)), shake kick ≈ 0.1 rad, squash 0.08 by a velocity kick; after 0.06 s the friend **pops** (rise 0 → `riseMax`, back-out c = 1.7: peak ≈ 1.10×, 0.25 s) | resolves 0.31 s after the tap |
| found (right) | `found`; the fountain flares (`_flare()`: `fire.power` 1, `fire.flares`++, `fire.flareAt` = time; decays to 0.35 at 0.9/s); the friend **jumps** out (one ballistic arc, apex 90 px) to 0.34·w in front of the place, then hops 2–4 times (≤ 250 px, apex 40–64) to the next bench seat → `seated` + `seat` | phase lasts ≥ 0.8 s and until the jump is done, then the next `ask` |
| wrong | `wrong`; friend **boo**: wiggles (rot 0.14·sin(2π·2.4 t)·(1 − t/0.9)), looks at Pip, 0.9 s, then ducks (0.22 s) and the place closes (0.2 s); tap lock 0.8 s (1.6 s from the 2nd miss of an ask) → taps on places = `locked`; 2nd miss → `hint` always; later misses → hint with a 6 s cooldown | phase goes straight back to `ask` |
| swap (surprise) | after the 1st find two hidden friends pop (0.25 s), trade places on crossing arcs (apex 120 / 60 px, ≈ 0.6 s), duck (0.22 s); `swap {a, b, placeA, placeB}` | ≈ 1.1 s |
| party | `roundDone {stars}` (3/2/1 for 0/1/≥ 2 misses); Pip `cheer`; the **leftover** (never asked) friend pops (`reveal`) and hops to a seat; seated friends **dance** (hops in place, apex 16 px, period 0.46 s, stagger 0.12 s by seat) | ≥ 2.2 s and everybody seated + 0.3 s |
| (roundDone) | friends hop off to the right (stagger 0.08 s, hops ≤ 380 px), places shrink away | ≤ 2.0 s |

**Physics.** Every hop is a true ballistic arc with gravity `hopG = 2600 px/s²`: `apexY = min(y0, y1) − apex`,
`t1 = √(2(y0 − apexY)/g)`, `T = t1 + √(2(y1 − apexY)/g)`, `y(t) = y0 − g·t1·t + ½g t²`, x linear (the unit test checks constant
second differences). Size lerps along the path (perspective: back-row friends are 0.86×, seated 0.55·spotW). Take-off
stretch (q = −0.1), landing squash (q = +0.2) on a spring ω 22, ζ 0.32 → `sy = 1 − q, sx = 1 + 0.6 q` (min ≈ 0.80, overshoot
≈ 1.05). 0.07 s ground contact between hops. Lean on a rotation spring (ω 16, ζ 0.7) up to 0.16 rad into the hop direction.
Place shake: rotation spring ω 18, ζ 0.22, kicked so the first peak is 0.1 rad (`kickFor`), damped < 0.03 within 1 s.
Place squash (candy pass): the squash spring (ω 22, ζ 0.32) is now kicked by VELOCITY (`kickFor(placeSquash)`), so the
place compresses over ≈ 0.06 s to 0.08 and springs back (overshoot ≈ 0.03) instead of jumping to 0.92 in one frame.
Open / close (candy pass): a tween restarted whenever `_openT` changes; opening = back-out c 1.4 (snappy lid, overshoot
≈ 7 %, visible as `openK`), closing = smoothstep over 0.2 s (eases shut, monotone; the unit test checks both). A partial
move (re-open while closing) takes proportionally less time (≥ 35 %). Hop squash/stretch, lean and pop are unchanged
(tested: ballistic second differences = g·h², squash min ≈ 0.80 then overshoot ≈ 1.07).
Hinted place: `glow` 0 → 1 for `hintGlowTime` **6 s** (was 4); a non-idle hint (2nd miss, soft taps, bubble tap) while the place already
glows tops it back up to 6 s (no new `hint` event; idle hints leave it), its hidden friend lifts `rise = 0.16·glow` and bobs (`f.bob` px, 1.6 Hz) so the clue rises.
Hidden pose: feet = `peekY + max(0, size − 0.42·place.fs)·(1 − rise)`, i.e. the head top is 0.42·**fs** above the line for every
friend — a small (0.62×) friend shows 68 % of itself (eyes + ears), not a 24 px tuft (QA).

**Resize / rotation mid-round**: `setViewport` re-solves the places (same seed), then **every running motion finishes
instantly with its events** (a running friend ducks in → `hideIn`; a pop resolves → `found`/`wrong`; a found friend → its
seat → `seat`; leavers → gone) and everything snaps (`_p*` = current). Tested at count / peek / found / party / gather /
swap on 4 viewport sizes.

### Objects (renderer contract)
- `place = { id, idx, kind, x, y (bottom centre), w, h, scale, row, peekY, peekRise, clueTop, fs (friend size), open 0..1, openK (0..≈1.07, with overshoot),
  shake (rad), _pshake, sx, sy, glow 0..1, found, friendId, appear 0..1, leaving }`.
- `friend = { id, animal, clue, x, y (feet), _px, _py, rot, _prot, sx, sy, scale (1 | 0.62 small), size (px), place (id while
  behind it), home (its place id), state, rise, t, wave, look −1..1, seat (−1 | 0..5), found, bob }` with
  `state ∈ enter | wave | run | duck | hidden | pop | boo | jump | hop | seated | dance | leave | gone`.
  Draw BEHIND `places[place]` and clipped to `y < peekY` while `state ∈ hidden | pop | boo | duck`; the head top is
  `y − size·sy`; `CampArt.drawClue` origin = head top, size = `size`.
- `pip = { x, y (feet), mood (idle | talk | happy | cheer | think | oops | cover | peek), moodT, blink (bool), blinkT, lookX (px), look −1..1 }`
  (main may set `mood`/`moodT`). `fire = { power 0..1, x, y, flares (count of bursts), flareAt (w.time of the last) }` (the treasure chest). `critter = null | { x, y (bottom), size (0.42·spotW), t,
  state: in | up | tapped | out, rise 0..1.15 }` (draw rising from behind its bottom line; tap radius max(70, 0.7·size)).


### QA pass 2026-12-30 (pirate island, visual QA + playtest)
- `hintGlowTime` 4 → **6 s**; `_doHint` tops up a running glow for non-idle hints (sim patch `glowRefresh` adopted).
- Kai's `peek` mood after the count 0.7 → **0.3 s** (`moodTime.peek`, `peekTime`): he no longer peeks into the ask.
- Landscape: the front row's bottom stays ≥ `benchClear` 8 px above the back driftwood bench top (`layout.benchBoxes`,
  same box as render: width = seat span + 0.55·spotW, art 360×90, seat line 84) → at 1280×720 age 4 the front row is at
  y 519.8 (was 542, 14 px into the bench).
- Landscape ship (`layout.ship` = x camp.x + 0.05·cw ± 0.65·cw, y camp.y − 1.25·cw … camp.y − 0.25·cw): the back row stands
  above it (`ship.y − 8`) when it can; a back-row place whose band still reaches the ship's band keeps its right edge
  ≥ `shipClear` 8 px left of the ship (solver `shipRows`); only if nothing fits that way the old rule applies (never seen
  in the tests: 100 % of back-row places clear over 9 viewports × 3 ages × 2–6 places × 4 weathers).
- Portrait bench: back-row seats `seatBackDyPort` **−0.95·seat** (was −0.75), columns ≥ `seatGapMinPort` **0.85·seat**
  (≤ 0.9); seats shrink to keep that (tall iPhone portrait seat 0.36·spotW ≈ 91 px, was 0.39).
- Cost: layouts needing smaller places 195 → 238 of 720 in the unit sweep (age-4 rounds still ≥ 0.82 everywhere); playtest
  "rounds with smaller places" age 4 5 → 10 %, age 5 25 → 30 %, age 6 49 → 58 %. Durations unchanged (typical age-4
  chapter 76.4 s).
- `hs_rules --n 40` after the pass: typical / bot models 0 violations; adversarial models as before (sessionOver8min 402,
  askOver60 162 — was 204); 1 `stuckSession` = a random tapper (age 6, vi) that needed 1594 s > the 1500 s sim cap
  (it finishes; not a hang).

### QA pass 2026-12-23 (candy village)
- `chapterTimeLimit` 80 → **75 s** (skill rule; checked as > 75.05 s so a frame-quantised clock never sees Talk early).
- `foundMin` 0.8 → **0.9 s**; new `lastFoundMin` **1.3 s**: after the last find the party (its praise line) waits ≥ 1.3 s,
  so praise lines are ≥ 1.2 s apart (hs_rules `praiseUnder1_2s` 1799 → 0 sessions).
- Idle hints respect the hint cooldown: inside it the idle hint is **deferred** to `lastHint + 6 + 0.1 s` (never lost);
  the 2nd-miss glow still ignores the cooldown (unit test).
- `shapes` below age 5: flag colours from one clash-free set (`SAFE_SETS`, ≤ 3 colours; with 4 flags one colour repeats);
  `validate()` rejects a clash (red+green, blue+purple, yellow+orange, green+orange, red+orange) or pink.
- No same PICTURE in a chapter (2026-12-30): `Content.roundLook(r)` = topic + sorted friend:clue (ask order ignored);
  `makeRound(…, {avoidLooks})` re-rolls a repeat, the world passes the chapter's looks (`_roundLooks`), unit-tested.
- No identical rounds in a chapter: `Content.roundSig(r)` (topic + friends:clues + asked clues); the world passes the
  chapter's signatures as `makeRound(…, {avoidRounds})`, which re-rolls a repeat (fixes `size` at 3–4 repeating a pair).
- Bench: back row `dy −0.75·seat` (was −0.42), columns `seatGap` 0.8 / `seatGapMin` **0.75·seat** (was 0.6 / 0.38); when Kem
  is near (portrait) the seat size shrinks instead: `seat = min(0.55·spotW, A/(1 + 2.5·0.75))`, A = room between Kem's
  box and the spray column (tall iPhone portrait ≈ 0.45·spotW). Unit test over every viewport × age.
- Solver: places of two rows whose art bands `[peekY, y]` overlap in y must be `w_A/2 + w_B/2 + 2` apart in x — exactly the
  e2e rule (x ± w/2 and bands overlapping > 2 px = overlap); unit test over 16 viewports × ages × 2–6 places × 4 times.
  Layouts needing smaller places 184 → 195 of 720, none cramped, all ≥ 60 px.

## 5. Content (`PK.Content`, DESIGN §5.1)
`round = { topic, age, lang, roundIndex, season, surprise, seed, places:[{kind, friend, clue}], asks:[{promptKey, params, answer}] }`,
places in left-to-right order (kinds alternate between the season's two). Places per round 3: 2,2,3,3 · 4: 2,3,4,4 ·
5: 3,4,5,5 · 6–7: 4,5,6,6 (`CONFIG.placesByAge` overrides); asks = places − 1; the friend never asked pops out at the party.
`validate()` re-checks every round: at each ask exactly one STILL HIDDEN place matches and it is the answer, clues distinct,
friends distinct (except `size`), no two consecutive asks with the same value, colour rules, count-up order.
- **Pirate island**: `PK.WEATHERS = PK.TIMES = ['sunny','breezy','rain','rainbow']`; `PK.SEASON_SPOTS = [['barrel','palm'],
  ['shell','rock'], ['boat','crates'], ['hut','sandcastle']]` (index = weather = `round.season`). Animals (in this order):
  cat dog pig mouse frog **monkey parrot goat** (cow / lion / sheep removed); `ANIMAL_SOUND` monkey 'ooh-ooh aah-aah',
  parrot 'hello', goat 'maa' (i18n owns the spoken names/sounds by these keys). Initial words: **en** all 8 (cat C, dog D,
  pig P, mouse M, frog F, monkey M, parrot P, goat G → 6 distinct; asked friends always have pairwise different initials,
  the leftover an unused one, so mouse/monkey or pig/parrot never meet as asked + leftover); **vi** mèo M, heo H, ếch Ê,
  vẹt V, dê D and **cún C** for the dog (6 distinct for 5 asks; chuột ("ch") and khỉ ("kh") have no word → safe leftovers).
  With 5 words the 6-place vi set never changed; with cún the most common asked set is < 30 % (playtest 25 % → ≈ 4 % repeats),
  i18n speaks it from the clue ("Cún bắt đầu bằng chữ C!").
  Unit test: 200 six-place `initial` rounds per language validate.
- **Colours below age 5**: clash-free sets only (blue+purple, red+green, yellow+orange, green+orange, red+orange). The
  largest clash-free set has 3 colours, so colour rounds below 5 have ≤ 3 places — and every 3-set contains yellow
  (content_stats: yellow ≈ 30 % of the answers, orange ≈ 2 %). Two equal hats could never be told apart by an ask.
- **count** (deviation, QA skew): only round 1 counts up (signs 1…n with numeral + stars; asks 1, 2, … in order; the last sign
  is the leftover); rounds 0, 2, 3 stars only (2 places: values ≥ 2 apart; 3+ places: any distinct values — 3 of 1–5 spread
  ≥ 2 apart is always 1, 3, 5). Age-4 share of "1" answers 35 % → 27 % (count-up always asks "1").
- **No repeat across rounds**: `makeRound(…, {avoid})` rejects a round whose first ask equals the previous round's last ask
  (`promptKey + params`; `p.countUp` excepted); the world passes it (reset per chapter).
- **Colours**: in half the 3-hat rounds the yellow hat is the leftover → yellow 32 % → 16 % of age-4 colour answers.
- **size**: ONE animal per round (DESIGN §5.1), big + small (scale 1 / 0.62) → always 2 places, 1 ask (i18n has only big /
  small, so a 3rd friend of the same animal could never be asked apart).
- **animals**: ears clue; from round 2 at age ≥ 4 half the asks are by sound (`p.sound`).
- **initial**: asked friends have pairwise different initials; the leftover has another initial or no word (en sheep, vi chó).
- **oddeven** (deviation): a parity ask can only be unique once per round (after it, the rest all share one parity), so a
  round has ONE `p.oddeven` ask and the other asks are sums `p.add {a, b, text}` of the badges (i18n keys exist).

## 5b. Weather — island weathers (`PK.Weather`, DESIGN §0.2 / §0.4)
`setWeather(i)` i = weather (2.5 s crossfade of every field), `setNight(on)` (name kept) = the **rainbow beach party
boost** (done scene: pulls any weather to the rainbow look over 2.5 s — rainbow → 1, rain → 0, darkness → 0, lamps ≥ 0.5,
+16 front-layer sparkles), fixed step **1/120 s**, deterministic (seeded), node-safe, **hard cap 140** (ambient ≤ 96;
splashes and ambient spawns always leave 24 slots free for bursts). `setGround(y)` = the sand line for splashes / sand
wisps (default `H − 28`, portrait `H − 40`; main may pass `world.layout.groundY`). Ambient fields:
| field | sunny | breezy | rain | rainbow | notes |
|---|---|---|---|---|---|
| skyTop → skyBottom | #7CC8F2 → #E4F6FF | #9ACFEA → #EAF4F2 | #8E9DAE → #C9D2DA | #86CDEB → #F3F1E2 | + `skyMid` |
| skyBand / skyBandA | – 0 | – 0 | #7F8C9B 0.3 | #F3E3C6 0.2 | faint upper band |
| sun, sunX, sunY | 1, 0.18, 0.12 | 0.85, 0.5, 0.16 | 0 | 0.9, 0.84, 0.30 | high left → mid → none → low right |
| rain | 0 | 0 | 1 | 0 | drop density |
| rainbow | 0 | 0 | 0 | 1 | rainbow arc alpha (party: 1) |
| breeze | 0 | 1 | 0.35 | 0.15 | palm / pennant / sail sway |
| lamps | 0 | 0 | 0.6 | 0 | portholes + jetty lanterns (> 0.3 → lantern pool on places) |
| wet | 0 | 0 | 1 | 0.4 | sand sheen |
| darkness | 0 | 0 | 0.14 | 0 | **backdrop only**, clamped ≤ 0.18 (tested over every crossfade pair ± party) |
| cloudTint / cloudTintA (white clouds) | 0 | 0 | #9AA4B2 0.45 | #FFF1D6 0.15 | the rain set is grey art, never tinted |
| clouds white / rain (layer 0 + 1) | 2 + 0 | 3 + 2 | 0 / 3 + 3 `cloud_rain` | 2 + 1 | fade in/out over 2.5 s |
| wind base, wander, gust | 6, ±0.45, 8 | **78, ±0.22, 14 → 60–110 px/s** | 22, ±0.45, 14 | 10, ±0.45, 8 | gusts every 4–7 s |
| cloud speed | `_v·(0.6 + k) + wind·k`, k = 0.25 / **0.6** / 0.25 / 0.45 | | | | breezy clouds race right (≈ 50–75 px/s) |
`moon = stars = night = 0` always (kept for old readers), `mountains` / `mountainsFrom` / `time` / `weather` = weather NAME,
`mountainsMix` 0..1, `season` = index, `party` = boost 0..1, `tint` = rgba overlay | null.
Particles (sprites `Weather.SPRITES` = mote, sparkle, bubble, leaf, sand, drop, splash, star, puff, coin, gem, confetti_a/b,
firefly (unused)); measured live counts at 1280×720:
- **sunny** (15): 8 `sparkle` glints (back) + 2 butterflies + 5 `bubble`s near the waterline (spawn 0.60–0.78·H, rise
  12–22 px/s with a wobble, pop at 0.42–0.55·H: grow 1.4× + fade in 0.12 s, respawn).
- **breezy** (24): 10 `leaf` (kind `tumble`: carried at 0.75–1.05× the wind, sway 14–30 px, fall 10–26 px/s, a gust lifts
  them 55 px/s and spins them 2.5× faster, `flipX`) + 14 `sand` (kind `wisp`: 10–120 px above the sand line, skip along at
  wind × 1.1–1.5 × (0.5 + 0.8·gust), alpha × (0.12 + 0.88·gust) → they show on gusts).
- **rain** (≈ 100, ≤ 110): 70 `drop` (kind `drop`, front; vy 820–1000 px/s, vx = 2.2·wind ± 6, `rot = −atan2(vx, vy)`,
  `sy` 1.6–2.4 stretch; not scaled up on big screens) + 3 slow `drip`s (hang 0.6–1.6 s swelling, then g 1400) + ≈ 10–35
  live `splash`es: every drop/drip landing at its random `landY` ∈ [groundY − 260, groundY] spawns one (size 0.55·drop →
  ×2.6 over 0.24–0.34 s, alpha a0·(1 − u)^1.5), then the drop recycles to the top. Drops fill 3 per step on a change.
- **rainbow** (18): 10 glints + 6 slow bubbles (8–16 px/s, 0.55–0.85·H → 0.30–0.50·H) + 2 butterflies.
- Old night `twinkle` stars and `firefly`s are gone (render's twinkle path just finds none).
Bursts (`Weather.BURSTS`): `confetti`, `puff`, `sparkle`, `stars` (as before); **`rustle`** = n `sand` grains (ballistic,
140–300 px/s up-and-out, g 1100, drag 0.5/s, spin ±8, 0.8–1.2 s) + 2 sand-coloured `puff`s; **`treasure`** (aliases
`sprinkles`, `embers`): every 4th piece a `gem`, the rest gold `coin`s; v0 = √(2·900·h), h ∈ 180–320 px (apex exactly h),
cone ±18° (horizontal drag 0.6/s), g 900, life 1.5–2.1 s, fade over the last 30 %, a little wind drift (0.1·wind).
Coins: `color` null, tilt ±0.3 rad, `spin` phase with `spinV` 8–16 rad/s and **`sx = cos(spin)`** (the scaleX flip, −1..1).
Gems: `color` from the answer palette (6 + pink), the `color` option → ≈ 60 % of the gems take it; tumble `rotV` 4–9 rad/s
slowing ×0.7/s.

## 6. Bot (`PK.Bot`) and child models
`new PK.Bot(world, {skill, seed, think: [1.0, 2.4], retry: [0.6, 1.4], critter: 0.6, poke: 0.03})`, `step(dt)` before
`world.update(dt)`; taps ONLY through `pointerDown/Up` at `placeHit()` ± a little; right with p = skill (a glowing place:
max(skill, 0.9)), else a random untried hidden place; waits out the tap lock; taps the squirrel with p 0.6; pokes Pip with
p 0.03 per ask; Talk right with p = skill. `stats {taps, right, wrong, misses, locked, empty, talks, talkRight, pokes, critter}`.
Sim models (`tests/sim/lib.js`, `hs_models.js`): typical child per age (skill 0.6–0.9, think 2.0–3.5 s at 3 … 1.0–2.0 s at 7,
8 % distraction 4–12 s at ≤ 4), slow3, tapper, spammer (6 taps/s on places / anywhere), sloppy (45 % of taps 10–70 px outside
the hit box), confused (random taps, follows a glow), absent, talkAbsent.

## 7. Playtest results (tuned values above; `tests/sim/out/playtest.md`, 1 000 sessions)
| age | typical child chapter mean / p90 | bot 0.8 chapter | typical session max | wrong / ask (typical) | ★★★ rounds (typical) |
|---|---|---|---|---|---|
| 3 | 69.8 / 78.0 s | 54.5 s | 308 s | 0.44 | 48 % |
| 4 | **79.4 / 93.0 s** | **63.4 s** | 370 s | 0.34 | 48 % |
| 5 | 88.5 / 99.9 s | 78.2 s | 390 s | 0.23 | 50 % |
| 6 | 95.7 / 104.9 s | 90.6 s | 426 s | 0.18 | 48 % |
| 7 | 90.8 / 99.6 s | 91.1 s | 402 s | 0.11 | 64 % |
**Pirate re-theme re-run (2026-12-30, no tuning)**: `playtest.js --n 10` typical chapter 71.8 / 76.4 / 92.0 / 96.3 / 94.2 s
(ages 3–7), bot 0.8 at age 4 62.8 s, typical session max 410 s, 250/250 finish; `hs_rules.js --n 40` (1 800 sessions):
typical / bot models 0 violations (the only ones are the adversarial tapper / slow3 / spammer / kaiSand models running
over 8 min or one ask > 60 s, as in the candy baseline); `hs_playtest.js --n 8`: 0 stuck asks for typical, bot, slow3,
confused, sloppy, absent (only the adversarial tapper / spammer models, as in the candy baseline), 2nd-miss glow never swallowed, absent → pause at ≈ 123 s; `determinism.js`
all identical.
All 1 000 sessions finish (random tapper included), no NaN, no stuck state; longest typical ask 21 s; deterministic.
**After the QA pass** (2026-11-03): typical chapter 68.5 / 74.9 / 89.4 / 97.0 / 92.8 s (ages 3–7), bot 0.8 at age 4 60.1 s,
typical session max 447 s; high-speed models: confused child stuck asks 0 (idle glow now reaches it), 2nd-miss glow never
swallowed, absent → pause at ≈ 123 s.
High-speed child models (age 4): watching time (gather / count / peek / found / swap / party) 45 % of play for a typical
child, asking 36 %; answers left / middle / right 33/34/33 % in 3-place rounds; back row 35 %; the 2nd-miss glow was never
swallowed; spammers get `locked` 9–17 × per ask and mostly 1-star rounds; absent child → 5th idle (≈ 124 s) → main pauses.

**Tuning log.** v1 (DESIGN numbers): typical-4 chapters 88 s, watching 50–64 % → v2: gather hops ≤ 440 px (was 330), wave
0.25 s (0.35), the party starts as soon as the last friend has jumped clear (it used to wait until seated), the leftover pops
at once, party 2.2 s (2.4), seat hops ≤ 250 px (200), leave hops ≤ 380 px (300), stagger 0.08 s (0.1) → 79 s, watching 45 %.
Layout v1 failed 6 places on iPad portrait (the middle row at 0.62·H sat on the front row at H = 960 and the side margins
did not shrink with the places) → middle row = min(0.62·H, halfway), margins 0.6·w(k), more two-row portrait splits.
