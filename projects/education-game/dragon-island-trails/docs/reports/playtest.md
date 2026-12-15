# Bon's Treasure Trails — high-speed playtest (2026-12-15)

Report-only playtest of the game as integrated today (Bon rides the finger, MECHANICS §14; loop-the-loop at every round end).
No game file was changed: every proposed change was re-simulated through in-memory patches (`tests/sim/patches/*.json`,
`SIM_PATCH=` for the headless sims, `--patch` for the browser sims) + `--config` overrides.

## 1. What was run

| run | what | sessions |
|---|---|---|
| `hs_playtest.js --n 60` (`out/hs_pt_base.md`) | 11 child models × ages 3–7, 5 viewports, EN/VI: typical, slow3 (slow 3-year-old), wobbly, wobblymm, lifter (lifts every 50–130 px), spammer, wrongstart, tapper (random taps, never slides), perfect, bot0.8, absent | 3 020 |
| `hs_playtest.js --n 30` before / after (`hs_pt_b30`, `hs_pt_r30`, `hs_pt_r30h80`) | 8 models × ages 3–7, same seeds | 2 700 |
| **new** `flight_cover.js` (`flight_base`, `flight_b20` / `flight_r20`, sweep `flight_cv_*`) | Bon's flight per frame: time per state, takeoffs / yo-yo, hovers, the round-end tail; **cover** = Bon's real sprite alpha mask (`flight_mask.js`, 1.9·fly.h square, tilt + mirror) over the route ahead, the fingertip, the trail end, the other start stars; top speed. Extra model **high** = "drops high": a wobbly finger 0.6 tol ABOVE the dashes (towards Bon) | 5 700 |
| `flight_cover.js --paired` + `patches/noflight.json` | the same 72 sessions with and without flight: event timelines compared | 144 |
| `flight_speed.js` | where Bon flies fast (peak \|v\| per state / cause) | 36 |
| **new** `hs_browser_flight.js` (real page `?speed=8&bot=1&autostart=1&mute=1&age=N`, iPhone L / iPad L / iPhone P) | loop phase + splash time on the real main.js loop, flight states, airborne at an ask, off-screen, top speed, errors | 11 |
| `hs_voice_browser.js --pace child` (virtual clock + iOS-like fake TTS) + **new** `voice_flight.js` | every line Bon is asked to say, classified by the event that triggered it: spoken / heard fully / cut (by what) / dropped / queue wait; loop line vs the gap to the next prompt | 24 (≈ 160 min of play) |

Everything: **0 NaN, 0 stuck states, 0 failed sessions, 0 page / console errors**. Absent child: idle nudges at 15.2, 33.2, 60.2,
90.2, 120.2, 150.2 s as designed.

## 2. Baseline (today's game)

### 2.1 Durations (`hs_pt_base`, n = 60 per cell)
| model | age | session min (p90) | chapter s mean [p10–p90] | round s | step s mean (p90, max) | steps > 40 s | stars 3/2/1 % | magic steps % |
|---|---|---|---|---|---|---|---|---|
| typical | 3 | 7.0 (7.4) | 103.8 [92.3–117.2] | 31.3 | 11.0 (15.6, 27.9) | 0 | 54/34/11 | 0.1 |
| **typical** | **4** | **6.6 (6.9)** | **96.4 [85.9–108.9]** | 28.1 | 9.0 (13.3, 25.0) | 0 | 73/23/5 | 0.1 |
| typical | 5 / 6 / 7 | 6.3 / 6.4 / 6.5 | 92.7 / 93.7 / 95.2 | 25.7–23.2 | 7.1–7.7 | 0 | 75–83 % 3★ | 0.1 |
| wobbly / wobblymm | 3 | 7.3 (7.8–7.9) | 108 | 32.6 | 11.6 (max 36.4) | 0 | 57/31/12 | ≤ 0.5 |
| wobbly / wobblymm | 4 | 6.6 (7.0–7.1) | 98 | 29.2 | 9.5 (max 33.0) | 0 | 72/23/5 | ≤ 0.5 |
| lifter | 3 / 4 / 5–7 | 8.8 / 8.0 / 6.8–7.1 | 130 / 119 / 100–105 | 40 / 36 / 30–32 | 15.4 / 13.0 / 10.6 | 2 / 0 / 0 | 58 / 71 / 76–80 % 3★ | 3.5 / 1.3 / ≤ 0.2 |
| slow3 | 3–7 | **10.3–11.1** (p90 ≤ 11.9) | 152–165 | 47–51 | 18.5–20.8 (max 52.9) | 12–21 per 240 rounds | 43–49 % 3★ | 10–16 |
| spammer | 3–7 | 6.8–7.1 | 100–105 | 30–32 | 10.2–11.1 | 0 | 67–71 % 3★ | 32–50 |
| wrongstart | 3–7 | 6.4–7.6 | 94–112 | 27–34 | 8.9–12.3 | 0 | 30–34 % 3★ | 2.4–3.7 |
| tapper | 3–7 | **9.4–10.9** | 139–162 | 43–51 | 16.6–20.1 | 0 | 100 % 3★ | 100 (by design) |
| perfect | 3–7 | 5.8–6.1 | 86–90 | 20–21 | 5.1–5.3 | 0 | 100 % 3★ | 0 |
| bot0.8 | 3–7 | 4.8–5.2 | 70–76 | 16–17 | 3.2–3.4 | 0 | 67–70 % 3★ | 0 |

Hints per round: typical 0.13–0.32, wobbly 0.14–0.42, slow3 1.7–2.0, wrongstart 0.43–0.61, spammer 1.5–1.7, tapper 2.1–2.9.
Real browser (bot, speed 8): chapters 66–91 s, sessions 4.9–5.3 min (the bot is faster than a child), 0 errors.

**Targets:** age-4 chapter 60–100 s → mean 96 s met, p90 109 s just over; session ≤ 8 min → met by typical / wobbly / spammer /
wrongstart at every age, **missed by slow3 (10.3–11.1 min), tapper (9.4–10.9) and lifter age 3 (8.8)**.

### 2.2 Bon's flight (`flight_base`, n = 30 per cell; per round unless noted)
- **What flight adds to a round: only the loop.** Takeoff / ride / hover / home all run in parallel with play or the reward. The
  loop phase is **2.02 s** (splash/firework at 0.95 s) — +0.5 s per round vs the old puddle splash; the last step's traceDone →
  roundDone tail is 4.4–5.1 s, the step-1 traceDone → next ask tail 3.7–4.5 s (rewards + plant, not flight).
- **Flight never delays input.** Paired runs (flight on / `_flyStart` disabled, same seeds): 60 / 72 sessions have identical
  event timelines (54 474 events); the 12 that differ are all *tapper* sessions in magic rain where a tap on the **empty rock**
  (Bon away) became a magic dollop or a soft press instead of `pokeBon`. Bon is never airborne at an `ask` (0 %), the loop never
  had to wait for him (`loopWait` snaps: 0 in 14 000+ rounds, real browser too), never off screen.
- Airborne time per round (typical 4): takeoff 0.48 · ride 4.65 · hover 2.05 · home 1.45 · loop 1.72 s. Takeoffs per step 1.05.
  Hover after traceDone 0.50 s, then home (0.7 s) — he is on the rock ≈ 1.2 s after traceDone, long before the loop.
- **Yo-yo (P2): Bon takes off for every TAP on the right start star**, hovers 1 s, flies home. Tapper: 1.43–1.77 takeoffs per step,
  10–15 % of steps have a home → takeoff within 1 s; spammer 13–19 %; slow3 5–8 %. Lots of whooshes, no learning value.
- **Bon covers the route ahead / the fingertip (P1).** Riding at 0.75·h above and 0.3·h behind the spark is fine on flat routes,
  but on a CLIMBING stroke the "behind" offset pushes him DOWN onto the route (target = spark − 0.6·h straight above it) and
  his sprite (≈ 1.47·h wide × 1.4·h tall, h ≈ 137 px) sits on the next dashes. Measured with the real sprite mask:
  route 0–80 px ahead hidden **11.6 % of riding time at age 3** (6.6 % age 4, 7–8.5 % ages 5–7), ≥ 50 % hidden for 12 % of the ride;
  **fingertip under Bon's body 10.8 % (age 3) / 6.5 % (age 4)** — there his sprite is drawn under the child's finger/hand.
  "High" finger: 9.1 % / 10.8 %. Other start stars hidden 3–4 % of the flying time at ages 3–4 (≈ 0.15 s per step) — fine.
- **Bon zips (P1).** Peak flight speed ≈ 2 400–2 800 px/s **every round** (real browser 3 300–4 070 px/s): the takeoff spring
  (92 % of takeoffs peak > 1 200 px/s, mean peak 2 230) and resumes after a hover (60 %), plus the fixed 0.7 s home arc over long
  distances (mean 1 040 px/s). 1.7–3.4 dashes > 1 200 px/s per round — on a 720 px-high screen that is crossing the screen in
  ≈ 0.3 s, a teleport-like streak rather than a little dragon flying.
- **Hover length:** mid-route hovers 0.37–1.3 per step, mean 0.75–1.6 s (slow3 2.7 s, p90 = the 6 s `hoverMax` cap, then home).
  Hovering over the trail end marks where to continue — kept (no change proposed). Trail end hidden while hovering: 0.3–2.7 %
  at ages 3–4, 5–10 % at ages 5–7 (transits between the strokes of letters / numerals; a top-of-screen side-step patch,
  `patches/flight_top.json`, changed nothing → not recommended).
- **The loop is the slowest flight in the game** (mean 394 px/s, max 557 px/s, 2.02 s) next to a ride / takeoff that peaks at
  2 000+ px/s; it reads a little lazy at the end of a round.

### 2.3 Voice (`voice_pt_base`, child-paced bot, EN+VI, ages 3/4/5/7, 52.8 min, 1 033 lines, 19.6 lines/min)
| trigger | asked | spoken % | heard fully % | cut (by) | dropped | queue wait s |
|---|---|---|---|---|---|---|
| ask (prompt) | 258 | 95 | **85** | 26 (child's own traceDone 22) | 13 | 0.80 (max 5.0) |
| count word | 83 | 98 | **98** | 0 | **2** | 0.17 (max 4.3) |
| countDone | 23 | 96 | 96 | 0 | 1 | 0.42 |
| splash (loop praise) | 121 | 97 | 97 | 0 | 4 | 0.19 |
| traceDone praise | 217 | 98 | 98 | 0 | 5 | 0.15 |
| talk | 32 | 100 | 81 | 6 (talkResult) | 0 | 1.38 |
| wrong | 46 | 93 | 2 | 42 (child's traceDone 31) | 3 | 0.44 |

- No real overlap (one synth); 250 lines waited > 0.3 s behind another.
- **Loop praise vs the next prompt:** splash → roundDone 1.06 s → next ask 2.14 s after the splash; the loop line needs **2.97 s**
  (EN "Look, Bon flies a loop! Sparkle fireworks!", VI "Nhìn kìa, Bon bay một vòng! Pháo bông lấp lánh!") → in **88 / 117** rounds
  it is still talking when the next prompt is due, so the prompt queues behind it (prompt wait 0.8 s mean).
- **Count words dropped (P1, voice):** the crab / seagull surprise line ("Look! A little crab! Tap it!") is said on a peek that
  lands during the count reward; it holds the synth and MAXQ = 2 drops "One!" and "Two!" (VI age 5: only "Ba!" heard).
- Pre-existing, not flight: the chapter-start "how to" follow-up ("Start at the big gold star and slide!") goes stale (> 5 s
  behind the chapter title + weather line + prompt) and is dropped 12–13 × per 260 asks; "wrong" lines are usually cut by the
  praise of the child's own correction (harmless).

## 3. Recommended changes (ranked) — all re-simulated

### R1 (P1) Bon never sits on the route ahead / under the finger — `world.js` `_flyTarget` + 2 CONFIG keys
```js
// DT.CONFIG (Bon's flight)
flyUp: 0.9,          // was 0.75
flySide: 0.5,        // NEW: climbing → step back-and-aside by 0.5·h instead of sinking onto the route
// _flyTarget, ride branch — replace
//   tx = dp.x - cfg.flyBehind * H * dx; ty = dp.y - cfg.flyUp * H - 0.5 * cfg.flyBehind * H * dy;
// with
var up = Math.max(0, -dy);   // climbing: never sit ON the route above the spark — slide back-and-aside instead of down
tx = dp.x - cfg.flyBehind * H * dx - (cfg.flySide || 0) * H * up * F.dir;
ty = dp.y - cfg.flyUp * H - 0.5 * cfg.flyBehind * H * Math.max(0, dy);
```
(`patches/flight_side.json`.) Sweep (`flight_cv_*`, same seeds, typical / high / slow3 / lifter × ages 3, 4, 6):

| variant | route 0–80 px hidden % (age 3 / 4 / 6, typical) | fingertip under Bon % | other stars hidden % |
|---|---|---|---|
| today | 11.6 / 6.6 / 7.8 | 10.8 / 6.6 / 7.1 | 3.5 / 3.9 / 1.0 |
| flyUp 0.9 | 7.7 / 4.8 / 6.1 | 1.5 / 1.8 / 3.8 | 4.0 / 4.1 / 0.9 |
| flyUp 0.9, flyBehind 0.45 | 8.2 / 4.9 / 5.7 | 4.5 / 3.5 / 4.7 | 4.5 / 4.7 / 0.9 |
| smaller Bon (flyHK 0.46, flyHMax 120) | 11.6 / 6.6 / 7.8 | 11.7 / 6.5 / 6.1 | 1.5 / 2.4 / 0.6 |
| flySide 0.5 (code) | 6.1 / 3.8 / 5.8 | 1.2 / 1.0 / 2.9 | 3.9 / 4.2 / 1.0 |
| **flySide 0.5 + flyUp 0.9 (recommended)** | **3.2 / 2.1 / 3.9** | **0.4 / 0.4 / 1.0** | 4.3 / 4.4 / 0.9 |
| + smaller Bon | 4.3 / 2.8 / 4.2 | 0.3 / 0.3 / 1.2 | 2.8 / 3.1 / 0.6 |

A smaller flying Bon does not help the route (the size is not the problem, the position is) — keep `flyH`.

### R2 (P1) A swoop, never a zip — speed cap + distance-scaled home trip (`patches/flight_speed.json`)
```js
// DT.CONFIG
flyVMax: 1000,                       // NEW px/s cap on the ride / hover / takeoff body
homeV: 700, homeTime: 0.55, homeTimeMax: 1.1,   // NEW homeV + homeTimeMax; homeTime 0.7 → 0.55 = the MIN trip time
// _stepFly — before integrating:  } else if (F.state !== 'perch') { F.x += F.vx * h; F.y += F.vy * h; }  becomes
} else if (F.state !== 'perch') {
  if (cfg.flyVMax > 0) { var vv = hyp(F.vx, F.vy); if (vv > cfg.flyVMax) { F.vx *= cfg.flyVMax / vv; F.vy *= cfg.flyVMax / vv; } }
  F.x += F.vx * h; F.y += F.vy * h;
}
// bonHome: the trip takes longer when it is longer
var c9 = this.cfg, dH = hyp(Pp.x - F.x, Pp.y - F.y);
F._home = { x0: F.x, y0: F.y, B: ballistic(F.y, Pp.y, c9.homeArc), T: c9.homeV > 0 ? clamp(dH / c9.homeV, c9.homeTime, c9.homeTimeMax || c9.homeTime) : c9.homeTime };
// _stepFly home branch: uh = clamp(F.t / (Hm.T || cfg.homeTime), 0, 1)
```
Peak speed per round 2 350–2 800 → **1 000 px/s** (ride / hover / takeoff), dashes > 1 200 px/s 1.7–3.4 → **0** per round; real
browser max 3 300–4 070 → 1 620–2 170 px/s (what is left is the last ~0.1 s of a long home arc dropping onto the rock).
Cost: none measurable — loopWait snaps still 0, Bon still never airborne at an ask, durations unchanged.
(flyVMax 900 was also tested: equally clean; 1 000 keeps the hand-off to the finger snappier.)

### R3 (P2) Take off on a slide, not on a tap — `world.js` `_trackPress` + 1 CONFIG key (`patches/flight_tap.json`)
```js
takeoffOnSlide: true,   // NEW: perched Bon waits until the press has moved ≥ nameTapMove (a tap on a star never launches him)
// _trackPress, where traceStart is emitted — replace   this._flyStart();   with
if (cfg.takeoffOnSlide && this.bon.fly.state === 'perch') p.flyWait = true; else this._flyStart();
// …and right after that if-block (before this._afterProgress(before);)
if (p.flyWait && p.moved >= cfg.nameTapMove) { p.flyWait = false; this._flyStart(); }
```
(At a child's 200 px/s the launch comes ≈ 0.12 s after the touch; magic-rain presses still launch at once.) Takeoffs per step:
tapper 1.43–1.77 → **1.00**, spammer 1.28–1.42 → 1.08–1.10, slow3 1.22–1.33 → 1.11–1.21; yo-yo steps: tapper 10–15 % → **0 %**,
spammer 14–19 % → 3–5 %, slow3 5–8 % → 2–3.5 %, typical 3 4.2 % → 0.4 %.

### R4 (P1 for the session target) Short chapter for a child who is slow — `_nextRound` + 1 CONFIG key (`patches/chapter_hard.json`)
```js
chapterHardLimit: 80,   // NEW s: a chapter also ends after round 2 once it is this long (chapterTimeLimit 75 / chapterMinRounds 3 unchanged)
// _nextRound
long = (this.round >= cfg.chapterMinRounds && el > cfg.chapterTimeLimit) || (cfg.chapterHardLimit > 0 && this.round >= 2 && el > cfg.chapterHardLimit);
```
| model (age) | session min today | hardLimit 90 | **hardLimit 80** |
|---|---|---|---|
| slow3 (3 / 4) | 10.3 / 10.5 | 8.1 / 8.4 | **7.5 (p90 8.1) / 7.4 (8.2)** |
| slow3 (5 / 6 / 7) | 10.6 / 11.2 / 11.0 | 8.2 / 8.2 / 8.1 | (≈ 7.4, not run at 5–7) |
| tapper (3 / 4) | 9.4 / 9.5 | 8.4 / 8.6 | **6.5 / 6.4** |
| lifter (3 / 4) | 8.8 / 8.0 | 8.0 / 7.6 | **7.2 / 7.3** |
| typical (3 / 4) | 7.0 / 6.6 | 6.9 / 6.5 | 6.8 / 6.5 (unchanged: a typical child is at ≈ 60–65 s after round 2) |
| wobbly (3 / 4) | 7.3 / 6.6 | 7.1 / 6.5 | 7.0 / 6.5 |

A slow child still plays 2 maps (4 asks) per chapter, 16 asks per session; stars / magic-rain rates unchanged.

### R5 (P2) A brisker loop — CONFIG only
```js
loopClimb: 0.25, bonLoopTime: 0.9, loopDescend: 0.28, loopTail: 0.1,   // was 0.3 / 1.1 / 0.32 / 0.2 → phase 2.02 → 1.63 s
```
Real browser: loop phase 2.025 → 1.633 s, firework at 0.958 → 0.808 s; mean loop speed ≈ 480 px/s (circle bottom ≈ 660 px/s) —
still one clearly readable loop. −0.39 s per round (≈ −5 s per session); typical age-4 chapter 96.7 → 95.5 s (all of R1–R5).
Voice unaffected (§ R6 table, "recloop" column).

### R6 (P1 voice) Short loop lines + no surprise line during a reward — `i18n.js`, `main.js` (`patches/voice_rec.json`)
```js
// i18n.js en
'splash': ['WHEE! Loop-the-loop!', 'Sparkle fireworks!', 'Up and around! Whee!'],
// i18n.js vi
'splash': ['VÚT! Bon nhào lộn!', 'Pháo bông lấp lánh!', 'Bay một vòng nè!'],
// main.js — speak the crab / seagull line only while the child can play (never over a reward / count)
case 'mole': … if (!moleSaid && world.interactive && canInterrupt()) { … }
if (!butterflySaid && world.interactive && canInterrupt()) { … }
```
| | today | R6 | R6 + R5 (shorter loop) |
|---|---|---|---|
| prompts heard fully | 85 % | **91 %** | 91 % |
| prompts cut / dropped | 26 / 13 | 11 / 13 | 11 / 12 |
| count words heard | 98 % (2 dropped) | **100 %** | 100 % |
| countDone heard | 96 % | 100 % | 100 % |
| loop praise heard | 97 % | 98 % | 97 % |
| loop line length (needs s, max) | 2.97 (5.85) | **1.75 (2.10)** | 1.74 (2.30) |
| loop line still talking when the next prompt is due | 88 / 117 | 29 / 118 | 32 / 118 |
| Talk-time question heard fully | 81 % | 97 % | 100 % |
| lines waiting > 0.3 s | 250 | 145 | 164 |

### All of R1–R5 together (`patches/recommended.json` + `rec_config.json` with chapterHardLimit 90; R4 at 80 above)
| model age | session min before → after | chapter s before → after | Bon peak px/s | route ahead hidden % | fingertip under Bon % |
|---|---|---|---|---|---|
| typical 3 | 7.0 → 6.9 | 102.6 → 101.2 | 2 361 → 999 | 11.6 → 3.1 | 10.8 → 0.2 |
| **typical 4** | **6.6 → 6.5** | **96.7 [86–108] → 95.5 [85–107]** | 2 345 → 998 | 6.5 → 2.1 | 6.5 → 0.2 |
| typical 7 | 6.5 → 6.5 | 95.1 → 95.6 | 2 728 → 1 000 | 7.3 → 3.8 | 5.6 → 1.3 |
| wobbly 3 / 4 | 7.3 / 6.6 → 7.1 / 6.5 | 107 / 97 → 105 / 96 | 2 380 → 1 000 | 12.1 / 7.3 → 5.5 / 3.1 | 10.5 / 6.7 → 0.9 / 0.8 |
| high 3 / 4 | 7.2 / 6.6 → 7.1 / 6.6 | | 2 460 → 1 000 | 9.1 / 5.3 → 3.0 / 1.7 | 10.8 / 6.9 → 0.3 / 0.4 |
| lifter 3 | 8.8 → 8.0 (7.2 at R4 = 80) | 130 → 118 | 2 452 → 999 | 11.9 → 4.6 | 9.2 → 0.3 |
| slow3 3 / 4 | 10.3 / 10.5 → 8.1 / 8.4 (7.5 / 7.4 at 80) | 153 / 155 → 120 / 124 (111 / 109) | 2 400 → 1 000 | 11.1 / 6.8 → 2.9 / 1.9 | 8.6 / 5.5 → 0.7 / 0.6 |
| spammer 4 | 6.8 → 6.7 | 100.4 → 99.4 | 2 375 → 998 | 5.8 → 2.4 | 5.4 → 1.3 |
| tapper 4 / 5 | 9.5 / 10.9 → 8.6 / 7.3 (6.4 at 80, age 4) | 140 / 162 → 127 / 108 | 2 477 → 998 | | |
| perfect 4 | 6.1 → 6.0 | 89.1 → 87.5 | | | |

Unchanged by design: stars (typical 4: 73/22/5 → 74/22/5 %), hints, magic-rain rates, steps > 40 s (slow3 only; 48 → 29 of ≈ 1 200
rounds), 0 NaN / 0 stuck, Bon never airborne at an ask, 0 loopWait snaps, 0 off-screen frames, 0 errors in the real page.

## 4. Not changed / notes
- Age-4 chapter p90 stays ≈ 107 s: the chapter is 3 maps (`chapterTimeLimit 75` fires after map 3 in 92 % of age-4 chapters) and
  ≈ 40 % of each map is non-interactive reward / plant / loop time (≈ 11 s per map). Only fewer asks would move it; the mean (95 s)
  is inside the 60–100 s target and the session (6.5 min, p90 6.9) inside 8 min, so no change is proposed.
- `hoverMax 6` kept: a hovering Bon marks where to continue; shortening it only adds home → takeoff yo-yos for slow children.
- A tap on Bon's EMPTY rock while he is flying is a map press, not a poke (the paired run's only difference). Harmless; if the
  poke matters, `_onBon` could also accept the rock while Bon is away (not simulated).
- Tests to update with R2 / R3 / R5 (`tests/unit/run.js`): "Bon rides the finger" expects `takeoff` on the traceStart press
  (R3: after ≥ nameTapMove of movement), the home arc = `homeTime` ± 0.03 (R2: `clamp(dist / homeV, homeTime, homeTimeMax)`), the
  loop phase = 2.02 s (R5: 1.63 s); MECHANICS §8 / §14 tables.

## 5. Reproduce
```
node tests/sim/hs_playtest.js --n 60 --models typical,slow3,wobbly,wobblymm,lifter,spammer,wrongstart,tapper,perfect,bot0.8,absent --jobs 2 --tag pt_base
NODE_PATH=$(npm root -g) node tests/sim/flight_mask.js            # once: Bon's sprite masks → out/bon_fly_mask.json
node tests/sim/flight_cover.js --n 20 --tag b20
SIM_PATCH=tests/sim/patches/recommended.json node tests/sim/flight_cover.js --n 20 --tag r20 --config "$(cat tests/sim/rec_config.json)"
SIM_PATCH=tests/sim/patches/recommended.json node tests/sim/hs_playtest.js --n 30 --models typical,slow3,… --tag pt_r30 --config "$(cat tests/sim/rec_config.json)"
tests/sim/cover_sweep.sh                                         # R1 variants
node tests/sim/flight_speed.js ; SIM_PATCH=tests/sim/patches/flight_speed.json node tests/sim/flight_speed.js --config '{"flyVMax":1000,"homeV":700,"homeTime":0.55,"homeTimeMax":1.1}'
NODE_PATH=$(npm root -g) node tests/sim/hs_browser_flight.js --ages 3,4,5,6,7 [--patch tests/sim/patches/recommended.json --config "$(cat tests/sim/rec_config.json)"]
NODE_PATH=$(npm root -g) node tests/sim/hs_voice_browser.js --ages 3,4,5,7 --langs en,vi --pace child --tag pt_rec --patch tests/sim/patches/voice_rec.json
node tests/sim/voice_flight.js pt_base pt_rec pt_recloop
```
(`rec_config.json` uses `chapterHardLimit 90`; the R4 run at 80 is `--tag pt_r30h80` with that one value changed.)
