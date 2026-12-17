# Functional QA — Mimo's Oasis Tower (palm seesaw), 2026-12-17

Report-only for game code; only `tests/e2e/functional.js` and `tests/e2e/qa_probe.js` were changed (adapted from the
farm hoist to the seesaw). Real CDP touch (`Input.dispatchTouchEvent`) on `isMobile + hasTouch` Chromium contexts:
iPhone 393×852 @3, 852×393 @3, iPad 820×1180 @2, 1180×820 @2.

**Final run: `node tests/e2e/functional.js` → 790 pass, 0 fail, 700 s, exit 0** (it exits 1 on any FAIL).
`node tests/e2e/qa_probe.js slowtap wobble beside multi pauseseesaw rotate gate tapspam still coco robin` → 0 console errors
in every group; findings below.

## Test changes
- `functional.js`: oasis logo / VI "Khỉ Mimo" / "Xếp Tháp Ốc Đảo"; farm-era words (farm, barn, hoist, hook, crate, carrot,
  bunny, hen, robin, sunflower, egg, thùng, thỏ, cà rốt, trứng, nông trại, ròng rọc…) added to the leftover-word checks;
  `hoist` group replaced by **`seesaw`** (+ 15 rotate-mid-send cases), new **`beside`** and **`animals`** groups, seesaw
  sanity added to `rotate`. Helpers: `seesawSane(page, idle)`, `startSeesawRec` / `stopSeesawRec`, `waitIdleSeesaw`.
- `qa_probe.js`: `w.seesaw` instead of `w.hoist`, `pauseseesaw`, seesaw audit in `rotate`, `pad`/`launch` in `beside`,
  new **`coco`** group (20 sends × 4 devices at speed 1: coconut life, position when the next ask opens, overlap with slots).

## Pass / fail table (final functional run)
| Group | What it checks | Pass | Fail |
|---|---|---|---|
| boot | title, loader, logo "Mimo's Oasis Tower", Play by touch, first ask on screen, hit boxes ≥ 44 px, 0 errors (4 devices) | 36 | 0 |
| lang | EN/VI chips, logo + document.title + html lang, persists across reload, `?lang=` prompts | 10 | 0 |
| gate | short tap / 1 s hold / slide-off do NOT open; progress ring; 2 s hold opens | 7 | 0 |
| settings | age, name, music, lang, volume saved under `ot:` and restored after reload | 10 | 0 |
| flags | `?lang ?age ?speed ?seed ?mute ?level` used for the session, never saved | 7 | 0 |
| volume | AudioContext + compressor + user gain (vol × 1.6), slider, pause −/+, 0 % clamp, persistence | 12 | 0 |
| drag | real drag onto the tower → grab > drop > land > stack, done sequence, next tower (4 devices) | 32 | 0 |
| wrong | wrong block bonks + hops home, kind line, lock, 2nd miss → hint glow + ghost hand, 1 star | 33 | 0 |
| miss | low release on the sand → quiet miss, home, not a mistake; 3rd → hint; tap-assist | 24 | 0 |
| tap | tap = send (EN/VI), names the block, wrong bonks, right stacks | 19 | 0 |
| poke | Mimo / bubble repeat the prompt, long press not a poke | 27 | 0 |
| multi | 2nd finger never steals a moving drag; touchcancel → home | 12 | 0 |
| talk / talkretry | Talk time by tap, pause during Talk, wrong → glow → "Yes!", next chapter | 38 / 8 | 0 |
| pause / visibility | pause button + visibilitychange (incl. mid-drag), world frozen, resume repeats prompt | 11 / 8 | 0 |
| rotate | rotate mid-drag (4 pairs): drag cancelled, stale finger drops nothing, all inside, **seesaw idle + sane**, rotate mid-fall | 40 | 0 |
| idle | 12 s / 18 s nudges, hint, auto-pause at ≈ 2 min | 7 | 0 |
| countup | count chapter: towers count up 1, 2, … in order; `?level=` | 27 | 0 |
| animals | animals chapter: p.animals / **p.sound** clue = the right animal, prompt spoken EN/VI, `OT.Audio.animal` per stack (ages 3, 4, 5) | 17 | 0 |
| bot | full sessions ages 3–7 × EN/VI: 4 chapters, 4 talks, every prompt spoken, no raw keys, no old words, done screen, 0 errors | 131 | 0 |
| done | party screen, Play again, Home, total stars persist | 11 | 0 |
| layout | every ask for 35 s on 4 devices × ages 3/5/6/7: blocks on screen, hits resolve, drop point clear | 12 | 0 |
| bird | sparrow lands, real tap → loop, not a mistake | 27 | 0 |
| tapx | wrong taps ×2 → hint; taps during a send ignored; double tap = 1 send; rotate mid-send / mid-bounce | 36 | 0 |
| words | no cake / reef / farm / hoist / crate words in any EN/VI string or page text | 5 | 0 |
| **seesaw** | tap → tapPiece > drop > pad > cocoFall > thunk > launch > land{sand} > stack; no hook/creak/hookOpen; other-block tap locked; phases; somersault; hop / coconut / flight timings; launch aims at dropPoint ±3 px; send ≤ 1.7 s; coconut rolls away + cocoGrow; coconut never over a resting block; seesaw idle again ≤ 5 s; wrong send; "seesaw" line ≤ 1×; super hop; 15 rotation-mid-send cases (hop / pad / fly × right / wrong × 3 devices) | 149 | 0 |
| beside | lifted block let go beside the tower → drop/beside > pad > launch > land > stack; low release near the slot → quiet miss | 20 | 0 |
| slowtap | still press 0.45 / 0.9 s = tap = send | 8 | 0 |
| hens | finale baby camel appears and is gone before the next deal | 6 | 0 |
| **Total** | | **790** | **0** |

Measured (seesaw group, game time): hop 0.28–0.36 s, coconut fall ≈ 0.35 s, flight T 0.55–0.75 s, tap → stack ≤ 1.7 s on
all 4 devices; coconut life cocoFall → cocoGrow 1.86 s (80 sends); 0 frames of a visible coconut (a > 0.3) over a
resting block (qa_probe `coco`, 80 sends); on portrait it rolls off the right edge as designed.

## Bugs

### P1
None found.

### P2
**P2-1 — Landscape row-2 (raised) blocks dragged beside the tower are a quiet miss, never sent by the seesaw.**
- Repro: iPad 1180×820 landscape, `?mute=1&age=4&seed=23`, start; the right block is on tray row 2 (`p.row === 1`,
  homeY 461 logical, CSS y ≈ 525). Drag it with a real touch to x = drop.x1 + 60 CSS, y = tower top − 40 CSS (≈ 639 CSS),
  i.e. clearly beside and above the tower top, block bottom well above the ground. Result: `grab > miss` (+ "Just tap the
  block…" line), the block hops home. Same release with a row-1 block (seeds 21/22) → `drop/beside > pad > launch > stack`.
- Cause: `game/js/world.js:934` — `if (p.homeY - p.y >= cfg.liftSend * LH && p.y + p.bh/2 < groundY)` measures the lift
  relative to the block's OWN home. Row-2 homes are ~1.8 LH above the ground, so a drag DOWN towards the tower top is a
  negative lift → miss. A child moving a block from the raised row to the tower is clearly trying to stack it.
- Suggested fix: measure against the ground band, e.g. `groundY - (p.y + p.bh/2) >= liftSend·LH` (or
  `min(homeY, groundY − LH/2) − p.y`), keeping "let go low on the sand / back near the slot" a quiet miss.
- (`functional.js beside` lifts 1.6·LH above the home so it passes; `qa_probe.js beside` shows the case.)

### P3
- **P3-1 — Stacked tortoise is silent.** `game/js/audio.js:36` `ANIMAL_OF.tortoise = null`, so the "animal says hello" after
  stacking a tortoise (`main.js:290`) plays nothing (every other animal has a call). Suggest a tiny soft "munch"/"blip".
- **P3-2 — The project `CLAUDE.md` still describes Momo's Farm Tower** (title "Mimo's Farm Tower · Thỏ Mimo…", bunny, barn
  hoist, crates, the bunny-farm-tower play link, "the parked hoist never covers the golden mango", "a tap = an answer sent
  with the hoist"). Not game code, but the next agent reads it first.
- **P3-3 — Farm leftovers in code comments / names (no user impact):** `audio.js:4,20` "farm-animal calls (moo, oink…)",
  `main.js:255` "the barn hoist comes for the crate", `render.burst('hay', …)` for pad / thunk / land (`main.js:261,263`),
  render fx kind `'hen'` / `_drawHen` for the baby camel (`render.js:551,646`), audio `case 'creak' / 'hook' / 'hookOpen' /
  'trolley'` kept as legacy.
- **P3-4 — On iPad landscape the coconut can still be bouncing at full alpha when the next ask opens** (t ≈ 1.15 s after
  cocoFall; qa_probe `coco`). It is never over a slot (it fades by t 1.86 s), so this is only a note; MECHANICS §12 already
  mentions the overlap of the fade with the next deal.

## Observations (as designed, not bugs)
- Two fingers landing together: the first touch wins (`tapPiece` on it). A thumb RESTING still on a block is taken over by
  a 2nd finger's tap (input.js "still drag" rule) → the tapped block is sent.
- Under `?lang=en&age=3` the settings panel shows the session values (EN, age 3) but saving another setting keeps the saved
  lang/age (flags never saved) — verified.
- Rotation mid-send (hop / pad / coconut / flight, right or wrong): the block finishes at once (right → on the tower, wrong →
  bonk + home), the seesaw resets to idle (empty, rest tilt 0.18, coconut gone, crown 1/1/1), pivot + pad on screen; no
  stuck state in 15 + 10 cases.
- Slide of ≥ 23 CSS px within 0.12 s on iPhone portrait is a drag → quiet miss (inherited tap/drag threshold).

## Fixes applied (lead, 2026-12-17)
- P2-1: a raised row-2 block let go ≥ one block width closer to the tower than its slot (and above the sand) is sent
  with the seesaw; let go near its own slot it stays a quiet miss.
- P3-1: the tortoise now "plods" (audio `plod`). P3-2: project `CLAUDE.md` rewritten for the oasis.
