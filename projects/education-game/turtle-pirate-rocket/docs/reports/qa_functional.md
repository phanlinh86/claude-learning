# Functional QA — Coco's Coconut Rocket (2026-12-08)

Suite: `node tests/qa/functional_qa.js` (exits 1 on failure; results + notes in `tests/out/qa/functional_qa.json`).
Playwright chromium, `isMobile` + `hasTouch` contexts (iPhone 393×852 @3, 852×393, iPad 820×1180 / 1180×820 @2); every finger is a
real CDP `Input.dispatchTouchEvent` sequence (no world shortcuts). Speech is a fake `speechSynthesis` where a test needs it;
`navigator.audioSession` is stubbed to check the `playback` switch. Report-only: no game code was changed.

## Result: 52 / 53 passed (full run 959 s + re-run of the 3 tests that had test-side bugs, 9 / 9)

| area | tests | result |
|---|---|---|
| Headless sweep (node vm, 30 sessions, ages 3–7, bot skill 0.6) | every round completable, no stuck state | PASS (max 6.5 min) |
| 4 devices × 8 edge tests | short pulls, forward pull, off-screen pull, second finger, lift outside / over HUD, spam during rise/sink/home flight, rapid spam, rotation mid-pull and mid-flight | 32 / 32 PASS (4 notes → P3-1) |
| iPhone portrait extras | hint after 2 misses + hint hand + assist, stars, Talk time, parent gate, settings persistence, EN→VI mid-session, pause / visibility, audio chain | 7 / 8 (stars → P2-1) |
| Bot sessions | ages 3–7 × EN/VI + age 4 at toddler pace (EN, VI) | 12 / 12 PASS, 0 console errors |

What passed, in detail:
- **Short pulls**: a quick rocket tap → `slingHint` + `pokeBobo`, a slow 20-px pull → `slingHint` only, a 33-px pull → nothing; never a launch or a miss.
- **Forward pull** (dragging towards the island) flies to the island it points at (the MECHANICS §3 forwards rule); never a miss.
- **Off-screen pulls** (below, left, below-right, up to 400 px past the edge) keep the grab, resolve exactly once and never stick.
- **Second finger** during a pull, on a wrong island, lifted first or last: ignored (aim kept, one launch at the right island, no squish or miss).
- **Release over the pause button / above the screen**: one launch, plop or hint; pause never opens; the grab never sticks.
- **Taps and pulls during the flight, sink, home flight and next rise**: one launch per flight, no `wrong`, no stuck phase. A tap on the next flight's target once it is ≥ 60 % risen counts as an answer, which is fine.
- **Rapid spam**: 12 rocket taps give no launch, ≤ 4 voice lines and the demo hand. 8 taps on the target give exactly 1 `right` and 1 `launch`.
- **Rotation mid-pull**: the rocket springs back with no event. **Rotation mid-flight**: the rocket lands within 6 px of `landPt`, and nothing is off screen.
- **Hint and assist**: 2 wrong releases → `hint` with the hand on the target. 4 → `assistArmed`, and a press in the lagoon → `assist` + `right`.
- **Stars**: 0 / 1 / 2 misses → 3 / 2 / 1 stars, and 2 plops → 3 stars. The stars total never goes down (sampled every 250 ms in all 12 bot sessions).
- **Talk time**: the question is asked again every 12.0 s of world time, in Vietnamese, and a real tap on the answer gives `talkResult {correct, !auto}`.
- **Parent gate**: an 80 ms tap and a 1.2 s hold don't open it. A 2.3 s hold opens it.
- **Settings**: age 6, VI, name, volume 40 %, music off all survive a reload. Only `cr:` keys are stored. URL flags (`age`, `lang`, `speed`, `seed`, `level`) are not saved. Pause − / + changes are saved.
- **EN → VI mid-session** (Pause → Home → VI chip → Play): the bubble, pause menu and Talk time are in Vietnamese, and every voice line after the switch is `vi`. No "Bobo" or "lantern" in the DOM or the voiceLog. "jungle" only appears as the monkey's home.
- **Hidden page**: the game pauses, `speechSynthesis.cancel()` runs, the AudioContext is `suspended` and world time stops. When the page is visible again, audio is `running` and the game stays paused. Resume asks the question again.
- **Audio chain**: compressor −18 dB / knee 12 / ratio 4 / 4 ms / 180 ms; user gain = volume × 1.6; `audioSession.type = 'playback'` after the first tap; utterance volume follows the setting (two − taps → 0.8, gain 1.28).
- **Session length**: 4.2–4.8 min of world time at every age; age 4 at toddler pace was 4.2 min (EN) and 4.4 min (VI). All are ≤ 8 min.

## P1 — none

## P2

### P2-1 Plops (or soft taps on the water) cost a star: 4 of them arm the assist, and the child's own correct shot is then "assisted" → max 2 stars
- **Repro** (`TESTS=stars ONLY=iphone-portrait`, plan `{plops: 4}`): age 4, colours, round 0, first flight. Make 4 releases that
  point at nothing: pull the rocket ~110 px sideways to the right along the beach, so the arc goes into the water → 4 × `plop`.
  Then pull properly at the right island and finish the round with clean pulls.
- **Expected**: 3 stars. The task, CLAUDE.md and DESIGN all say plops, soft taps and rocket taps are "never mistakes" and plops "never cost stars".
- **Actual**: `roundDone {stars: 2, misses: 0, assisted: true}`. After the 4th plop, `_noProgress` arms the assist (`assistAfter: 4`). The
  child's next release goes through the `this.assistId` branch of `pointerUp`, even though it aimed at the target itself, so `_roundAssisted = true` and `_roundDone` caps the stars at 2.
  4 soft taps on the water (`_soft` → `_noProgress(false)`) do the same, and so do 4 rocket-taps-turned-plops. Any press in the lagoon after that,
  including a direct tap on the right island (`_press` → assist branch), counts as assisted.
- **Suspect**: `world.js` `P.pointerUp` (it marks the round assisted when `m.target` was already true) and `P._press` (assist branch before the
  island check). `P._roundDone` (`if (this._roundAssisted) st = Math.min(st, 2)`).
- **Fix idea**: set `_roundAssisted` only when the assist really changed the outcome (the release / press was NOT already on the target).
  Or arm the assist only from real misses (`_noProgress(true)`) and let plops / soft taps bring only the hint (MECHANICS §0.8 says the
  assist exists for a child who is stuck; a child who plops 4 times and then aims right is not stuck).

## P3

### P3-1 At a very long pull the tilted rocket's body pokes past the screen edge (11–27 CSS px)
- **Repro**: in play, press the rocket and drag the finger far past the bottom-right corner (e.g. to (W+300, H+300)) and hold it.
  Measured overflow of `rocketBox()` (minus its 8 px hit padding): iPhone portrait 16 px, iPhone landscape 12 px, iPad portrait 27 px,
  iPad landscape 23 px. On iPad portrait the coconut's bottom and the nozzle are visibly cut off at the bottom edge.
- **Expected**: the pulled rocket stays fully on screen (MECHANICS §3: "the pulled rocket … on screen").
- **Actual**: `_clampPull` limits only the nozzle point (`pad + p`, ≤ H − ins.bottom − pullEdge). The nose lean (≤ 1.1 rad, here −0.8 to
  −0.9 rad) swings the coconut body and the tail below and beside that point. It is purely visual: the release, the aim and the spring-back are correct.
- **Suspect**: `world.js` `P._clampPull`. Clamp the rotated rocket box, or add `0.5·rocketW·|sin(rot)|` to `y1`.

### P3-2 (observation, by spec) Pulling down-right can aim an island through the "forwards drag" rule
- With the pad at the left, a pull towards the bottom-right of the screen (which a child may mean as "back") is matched against the
  islands in the direction of the pull itself when nothing lies opposite (MECHANICS §3, second `pick`). In landscape the arc snapped to the
  far island and the release flew there. If that island is wrong it counts as a miss. This works as designed and the gold arc shows
  it before the release, but it is a way for a 3-year-old to lose a star without aiming. Consider using the forwards rule only for a pull that
  really points up into the lagoon (e.g. `p.y < 0`).

## Not verified
- Real iOS Safari: pointer capture across the notch / home indicator, `audioSession`, real TTS voices. All of these ran in Chromium emulation.
- The `Input.STALE_MS` (6 s) takeover: a finger held perfectly still for 6 s plus a second finger would end the pull (not exercised).
- Session length is world time with the bot. The bot is at most as slow as its "toddler" pace, and the world never waits for speech, so a real child
  who listens to every line and wanders off will take longer. The 8-min limit has ≈ 3.5 min of headroom at age 4.
