# Bobo's Jungle Rocket — Functional QA report (2026-12-01)

Tester: functional QA (report-only, no game file changed). Probes are separate from `tests/e2e/functional.js` and live in
`tests/qa/` (outputs in `tests/out/qa/`, git-ignored). Each tap is a real CDP touch (`Input.dispatchTouchEvent`, or
`page.touchscreen.tap` for DOM buttons) in `isMobile + hasTouch` contexts: iPhone 393×852 @3, 852×393 @3, iPad 820×1180 @2,
1180×820 @2.

| probe | what it covers | run |
|---|---|---|
| `probe_ui.js` | boot, title, touch-target sizes, EN↔VI switch (all visible text, aria labels, screens, in-game voice), parent gate (short tap, 1.2 s, toddler hammering, slide-off, 2.2 s hold), settings persistence (age / lang / name / volume), URL flags never saved, `bj:` prefix, loud audio chain + volume | `node tests/qa/probe_ui.js` |
| `probe_play.js` | right isle (→ right, aim, launch, dock ≤ 2 px, garland), wrong isle + same-isle squish, hint after 2 misses, star rules 3 / 2 / 1 / assisted ≤ 2, empty sky, Bobo, HUD / bubble taps, second finger, two fingers at once, idle nudges, toucan / gibbon / fireflies, countSeq 1→2→3, countSel counting, Talk time by tap, pause / resume, visibilitychange, pause mid-flight, rotate mid-round + mid-flight + ×4 in the finale | `node tests/qa/probe_play.js [devices] [tests]` |
| `probe_voice.js` | voice ON, speed 1, fake speech engine with a realistic rate (normal: 250 ms + 70 ms/char ÷ rate, 40 ms start latency; slow: 300 ms + 90 ms/char, 300 ms latency — closer to iOS), "listener" child (taps after the question ended) and "eager" child (taps 0.7 s after the isles rest, while Bobo still talks) × EN/VI × 8 flights: is the countdown really spoken, when, in which order | `node tests/qa/probe_voice.js [normal,slow] [en,vi] [listener,eager]` |
| `probe_bot.js` | full bot sessions ages 3–7 × EN/VI (speed 10, skill 0.8, + skill 0.4 for ages 3/4) to `sessionDone`: console errors, stuck phases, star rule per round, dock error / flight time, session + chapter length, a prompt line for every `ask` / `next`, a countdown line for every `aim`, one finale count line with the right number + "lanterns", no negative words, no raw keys | `node tests/qa/probe_bot.js [ages] [langs] [speed] [skill]` |
| `probe_extra.js` | taps on the other isle / Bobo during aim + flight, Bobo + bubble repeat the question, idle ×5 → auto-pause → resume, rotate during Talk time then answer | `node tests/qa/probe_extra.js [device]` |
| `probe_pause_voice.js` | pause button / page hidden really stop speech (fake engine), nothing spoken while paused, resume re-asks | `node tests/qa/probe_pause_voice.js` |

## Summary

**No P1.** Everything functional works with real touches on all four shapes, and every bot session (12 sessions) reaches
`sessionDone` with zero console errors and no stuck phase. The problems are in the **speech timing around lift-off**: the
countdown is requested at every `aim`, but it is spoken **before** the name line (when Bobo is quiet), and it is often **dropped**
(or spoken late) when the child taps while Bobo is still asking. The integrator was right to suspect it.

## P1 — broken / blocking
None.

## P2 — wrong / confusing

### P2-1 The countdown always jumps ahead of the right (name) line; "A red kite!" comes 1.7–3 s later, mid-flight or after the dock
- **Device:** all (logic only; measured on iPhone 393×852, EN + VI, normal and slow engines).
- **Repro:** `node tests/qa/probe_voice.js normal en listener` (voice ON, speed 1). Start with a real tap on ▶, wait until
  Bobo has finished asking, then tap the right isle.
- **Observed:** in 32 / 32 flights (EN + VI, both engines) the engine got the lines in this order:
  `213 ms "Three, two, one, go!"` → `1918 ms "Yes! A red drum!"` (times from `aim`; with CPU load 450–1080 ms and
  2.2–3.1 s). At the moment of `aim` nothing was speaking and the queue was `["right"]` — the name line was still waiting.
  The name, "the flight's learning moment", is heard while the rocket is landing or already docked.
- **Expected (VOICE §2.1 rule 2, CLAUDE.md speech policy):** the right line names the thing first and is never displaced by
  the lift-off; the countdown waits behind it ("then it waits at the front of the queue").
- **Suspect:** `main.js:203–205` — with Bobo quiet, `speakRight` uses `interrupt: true`, and `voice.js:315–324` then only
  pushes the line and starts it after `scheduleKick(50 / 90 ms)`; in the same frame (`world.js:1083–1088` emits `right` and
  `aim` together) `voice.js:397–399` `sayLiftoff` inserts the countdown at the front of the queue, ahead of every non-prompt
  line — including the waiting `right` line. Fix idea: in `sayLiftoff`, skip past a waiting `right` (and `wrong`/`count`)
  line as well as a prompt, and measure the 1.6 s staleness from when the line before it ends (or say the name and the
  countdown as one utterance).
- **Why the existing test is green:** `tests/e2e/functional.js` `voice_policy` taps 600 ms after the question has started,
  so the countdown is usually dropped as stale — and `iLift < 0` is accepted (line 838), so the reordering is never seen.

### P2-2 When the child taps while Bobo is still asking, the countdown is usually dropped (and the name comes after the dock)
- **Device:** all (logic only; measured on iPhone 393×852).
- **Repro:** `node tests/qa/probe_voice.js normal,slow en,vi eager` — tap the right isle 0.7 s after the isles came to rest
  (a 3–4-year-old taps as soon as the isles stop — very common).
- **Observed (8 flights each):**

  | engine | lang | countdown spoken | dropped `stale` | spoken: start after `aim` |
  |---|---|---|---|---|
  | normal | en | 6 | 2 | 0.7–1.9 s |
  | normal | vi | 4 | 4 | 0.8–1.9 s |
  | slow (≈ iOS) | en | 2 | 6 | 1.1–1.8 s |
  | slow (≈ iOS) | vi | 2 | 5 (+1 still waiting after 4 s) | 2.0–2.2 s |

  At `aim` the current line was the protected `prompt` in every dropped case. When the countdown is spoken it starts while
  the rocket is already 1–2 s into a 1.2–2.4 s flight ("…go!" as it lands). The name line follows 2.3–4.8 s after the tap,
  i.e. after the dock; with the long first ask (VI "Mình cùng bay nào! Bé ơi, bay đến thứ màu XANH DƯƠNG nhé!", ≈ 5 s on the
  slow engine) nothing at all was heard for 4 s after the tap except the rest of the question.
- **Expected:** a tap answers the question; the child hears the name, then the countdown as the rocket lifts off (or, if the
  countdown cannot be on time, at least the name right away).
- **Suspect:** `main.js:370` drops only a prompt that has not *started* (`pendingPrompt`); a prompt that is being spoken keeps
  its guard (`promptUntil`, `main.js:166`), so `speakRight` queues (`main.js:203–205`) and `sayLiftoff` waits behind it
  (`voice.js:404` never cuts `prompt`), then goes stale after `LIFTOFF_STALE_MS` 1.6 s (`voice.js:66, 169`). Options: on
  `right`, end the question (the child already answered — let the current word finish or cut it), or keep the countdown
  alive until the rocket's flight is half over instead of 1.6 s from the request.

## P3 — polish

### P3-1 The speech bubble never shows the name line
- **Device:** all. **Repro:** tap the right isle (`probe_play.js right`). **Observed:** bubble text right after the tap =
  "Three, two, one, go!" (`main.js:372` writes the name, `main.js:381` overwrites it in the same frame). **Expected:** the bubble
  shows what Bobo says ("A red kite!"), and switches to the countdown when that starts (e.g. drive the bubble from
  `Voice.onStart`).

### P3-2 aria-labels stay English in Vietnamese
- **Device:** all. **Repro:** title → tap "Tiếng Việt" (`probe_ui.js`). **Observed:** `#game` "Bobo’s Jungle Rocket", the
  language group "Language", `#btnParents` "Parents: hold to open settings", `#btnPause` "Pause", `#btnVolDown/Up`
  "Quieter/Louder", `#btnMic` "Answer by talking" are not translated (VoiceOver reads English). **Suspect:** `index.html:21,
  31, 39, 43, 93–96, 110`; `ui.js applyLang` only updates `#btnPlay`'s label.

### P3-3 A lantern line is queued before almost every finale count, so the count can lag the spark
- **Device:** all. **Repro:** `node tests/qa/probe_bot.js` then read `tests/out/qa/out_bot_*.json`. **Observed:** 162 / 176 finale
  count lines are directly preceded by a `lantern` line ("3 coconuts in the lantern!" → "Look how far we flew! One, two,
  three! Three lanterns!"). When Bobo is quiet after the last dock the lantern line starts, the finale count queues behind it
  (`speakCount` never interrupts) and the numbers trail the spark (0.32 s per stop). **Expected (VOICE §3 `garland`):** no lantern
  line when a finale line is due — every round ends with a finale, so after the last flight the finale count should be the
  praise. **Suspect:** `main.js:416–417` (`follows` is false after the last flight; the finale that follows is not considered).

### P3-4 The gibbon swings widely right after it arrives; a near tap becomes a `soft` press and counts as "no progress"
- **Device:** iPhone + iPad landscape (seen in `probe_play.js surprises`; seeds 30–31). **Observed:** in the first ≈ 1 s of
  `hang` the body moves ± 40 logical px every 0.2 s (hit radius 56 logical = 30 CSS px on the iPhone); a tap where the gibbon
  was 100–200 ms earlier gives `soft`. A settled gibbon taps fine. `soft` in play calls `_noProgress` (`world.js:1048–1050`), so
  a child chasing the gibbon adds up toward the auto-hint / assist (assisted round ≤ 2★). **Expected:** surprise taps are never
  mistakes — a slightly larger radius while swinging, or ignore presses near a surprise for no-progress.

### P3-5 Idle nudges repeat the round's first-ask wording
- **Device:** all. **Observed:** idle lines "Rawr! Let’s play! Let’s fly! Fly to the RED one!" (`probe_play.js idle`) — the
  "Let’s fly!" opener of the first ask is repeated in every nudge. **Suspect:** `main.js:491` (`currentPrompt()` returns the
  full first-ask text). Minor.

## Passed (no finding)
- **Boot / title** on all 4 shapes: loading hidden, ▶ / gear / chips inside the screen, every title target ≥ 44 px (chips 48 px,
  ▶ 109–194 px), zero console errors / warnings / HTTP errors.
- **Language EN ↔ VI:** every visible title text, settings / pause / done labels, placeholder ("Ví dụ: Mai"), voice tip, document
  title and `<html lang>` switch; diacritics correct ("Tên Lửa Rừng Xanh", "Nhấn giữ (dành cho bố mẹ)", "Gấu Bobo"); the
  in-game voice log is all `vi|…`; switching back restores the identical EN text.
- **Parent gate:** a 90 ms tap, a 1.2 s hold and 6 hammering taps do not open settings; a hold that slides 200 px off the gear
  does not open; a 2.2 s hold opens.
- **Settings persistence** after reload: age 6, VI, name "Mầm" (`<b>x</b>` stripped), volume 0.4. **URL flags** `?lang=en&age=3`
  are used (title "Age 3", world age 3) but never saved — a pause-menu volume step under those flags saved only the volume
  (0.5) with lang VI / age 6 kept. Only `bj:settings` and `bj:lastTopics` are stored.
- **Loud audio chain:** `BJ.debug.audio()` → compressor −18 dB / knee 12 / ratio 4 / attack 4 ms / release 180 ms, user gain =
  volume × 1.6 (0.8 at 50 %), volume persists. Speech uses the same volume (`voice.js:182`).
- **Right isle:** right → aim → launch → dock → garland, dock error ≈ 1e-13 px, flight 1.86–2.4 s; one lantern.
- **Wrong isle:** one `wrong`, kind line names what was tapped then the goal ("Look, a purple mushroom. Let’s find a green
  one!"); the same isle again < 1 s = `squish`, no extra miss. **Hint after 2 misses** with the pointing line ("… Watch the
  little hand!") and the hand + glow.
- **Stars:** 0 misses 3★, 1 miss 2★, 2 misses 1★, assisted (5 sky taps → hint → assist) 2★; the per-round rule held in all
  12 bot sessions (190 rounds).
- **Empty sky** → `soft`, no miss. **Bobo** → `pokeBobo`, never a miss; in play it repeats the current question ("Next:
  purple!"), the bubble tap does too. **HUD stars / dots / bubble** taps never reach the canvas. **Second finger** ignored;
  two fingers down at once → at most one judgement. Taps on the other isle / Bobo during aim and flight → `squish` /
  `pokeBobo`, no miss.
- **Idle:** nudges at ≈ 12 s then backing off (gaps 16 / 34 s, later 24 / 42 / 69 / 99 / 129 s), the 2nd idle shows the hint;
  after the 5th the game pauses itself and Resume works.
- **Surprises:** toucan, gibbon (once settled) and fireflies taps → `…Tap`, no miss.
- **countSeq** (age 5, count chapter): a "4" first → wrong ("That’s 4. Where is 1?"), then 1 → 2 → 3 accepted in order, right
  events count 1, 2, 3; **countSel**: collect counts 1…5 for a 5-coconut sign, one count line ("One, two, three, four, five!
  Five coconuts!").
- **Talk time** answered by a real tap (also after rotating while it is open; all choices inside the screen) → `talkResult
  correct`, the game moves on.
- **Pause / resume:** world time frozen, a tap under the pause panel does not reach the world, Resume re-asks the question;
  with the fake engine the pause button and `visibilitychange` cut the current line and nothing is spoken while paused.
  **visibilitychange** → paused + AudioContext `suspended`, back → `running`, pause menu still shown. Pause mid-flight → the
  flight still docks (err ≈ 0).
- **Rotation:** mid-round (all isles + rocket inside the new screen), mid-flight (re-targets, docks with err 0, rocket exactly
  on the landing point), ×4 during the finale / wipe — never stuck.
- **Full bot sessions** (speed 10, skill 0.8): ages 3–7 × EN/VI, 12 sessions, all `sessionDone`, 0 console errors, 15–16 rounds,
  4 Talk times; session 326–365 s of game time (≤ 8 min), chapters 80–99 s incl. intro + Talk time; the 4th round starts at
  63–69 s (the 75 s limit never needed); no phase longer than its limit; every dock ≤ 2 px and 1.2–2.4 s. With skill 0.4
  (ages 3, 4: 32–33 misses, 17–19 hints) chapters 79–101 s, still clean.
- **Voice log:** a prompt line for every `ask` / `next` (≈ 33–39 per session), a countdown line for every `aim`, one finale count
  line per finale with the right number word and "lanterns" / "đèn lồng", no raw keys / `{}` / `undefined`, no negative words
  (EN: no / wrong / bad / oops / try again …; VI: sai / không đúng / chưa đúng / tệ …). Wrong lines are kind and name the goal
  ("Đây là chữ B nè. Bé tìm chữ Y nhé!"); "9 − 9" / "3 + 4" are spoken as "minus" / "cộng".
