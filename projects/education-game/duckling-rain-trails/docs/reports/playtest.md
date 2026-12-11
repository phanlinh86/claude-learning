# Bibi's Rain Trails: high-speed playtest report (2026-12-11)

Playtester: high-speed play + game-design review. I tested the game code as committed in `4e5b0e9b`. **I changed nothing under `game/`.**
Every proposal below was re-simulated, either with a `--config` override or with an in-memory patch of the game source (sim only).

## Verdict in one paragraph
The game is **robust**. It ran ≈ 18 500 headless sessions and 14 + 5 + 10 real-browser sessions with no crash, no NaN, no stuck state and no page error.
The pacing hits the brief. A typical 4-year-old plays **6.5 min** (p90 6.9) with chapters of **95 s**. With iPhone-realistic prompt lengths this becomes 6.8 min and 100 s.
Four things need fixing before kids play:
1. **(P1) Counting aloud loses its first numbers.** A child hears "Two! We counted two flowers!" without "One!". Only 25–68 % of count words are spoken.
2. **(P1) On iPhone, a child's normal tap often isn't read as a tap.** It becomes an "off the path" slide (15–50 % of taps on a start). Sometimes (1–5 %) it becomes a wrong slide, which plays the boing and costs a star.
3. **(P2) The ghost-hand hint gives the answer away too early.** It fires 8 s after the ask, but the prompt itself ends 3.7 s (EN) / 4.4 s (VI) after the ask. After one wrong slide the hand comes ≈ 2–3 s later, so the "2 misses" rule almost never applies.
4. **(P2) Ages 3–4 almost always play 3 beds per chapter, not 4.** The 75 s chapter limit cuts 90–100 % of their chapters. This is fine for time, but the docs should say so.

Each item has an exact fix and before/after numbers.

---

## 1. What I ran

| run | sessions | what |
|---|---|---|
| `hs_playtest --n 60 --tag pt_all` | 3 620 | 13 child models × ages 3–7 × 5 viewports, EN/VI alternating |
| `--byvp --tag pt_vp` | 1 008 | 7 models × ages 3–5 × 6 viewports (iPhone SE / 15 portrait / 15 landscape, iPad mini / 9th / Air) |
| re-sims `r_*` | ≈ 13 800 | before/after for every proposal (tables in §3) |
| `hs_browser_vp.js` (speed 8) | 14 | real page, ages 3–7, iPhone portrait/landscape + iPad portrait/landscape, EN + VI |
| `fps_browser.js` (new, speed 1) | 5 | frame-time probe, 20 s each, dpr 1/2/3 |
| `hs_voice_browser.js --pace child` | 6 + 4 | full sessions at speed 1 on a virtual clock with a fake iOS-like TTS (13.5 chars/s): ages 3–5 × EN/VI, then the count fix |

**Child models** in `tests/sim/lib.js`:
- **Existing:** `typical`, `wobbly`, `slow3`, `wrongstart`, `tapper` (random taps), `perfect`, `bot0.8`, `absent`.
- **New, using a physical finger in millimetres** (a real finger wobbles in mm, not in multiples of the tolerance):
  - `mm`: typical child; peak wobble 5.0 / 4.2 / 3.6 / 3.2 / 2.8 mm at ages 3–7; tap drift ≤ 3–4 mm.
  - `wobblymm`: the mm child with 1.6× the wobble.
  - `slow3mm`: the slow 3-year-old with a mm finger.
  - `lifter`: lifts the finger every 50–130 px.
  - `spammer`: quick taps every 0.15–0.5 s on any start or the bed, plus fast flicks, plus 15 % real tries.
  - `voice`, `voicewrong`, `voiceslow`: the child waits for the prompt as long as it really lasts on iOS (3.7 s EN / 4.4 s VI after the ask, measured in §5).
- **Viewport scale:** `LPMM` gives logical px per mm for each device (iPhone 15 ≈ 11.1, iPhone SE ≈ 12.3, iPad 9th ≈ 4.9, iPad Air ≈ 4.6, iPad mini ≈ 6.2).

**New metrics:**
- What each intended gesture became, e.g. `tapRightStart→offPath` or `tapWrongStart→wrong`.
- Why each hint fired: before any touch / 8 s with no progress / 2 misses / 2 no-progress actions.
- The share of choice steps where the answer was shown before the child touched anything.

## 2. Headline numbers (baseline, `pt_all`, 60 sessions per row, 5 viewports)

| model | age | session min (p90) | chapter s mean [p10–p90] | chapters cut to 3 beds | step s mean (p90, max) | steps > 40 s | stars 3/2/1 % | wrong / round | hints / round | magic-rain steps % |
|---|---|---|---|---|---|---|---|---|---|---|
| typical | 3 | 6.8 (7.2) | 100.5 [89.5–115.3] | 100 % | 10.6 (14.7, 26.0) | 0 | 61/30/9 | 0.50 | 0.69 | 0.3 |
| typical | **4** | **6.5 (6.9)** | **95.1 [84.1–107.0]** | 91 % | 9.1 (13.0, 33.0) | 0 | 71/24/6 | 0.35 | 0.49 | 0.1 |
| typical | 5 / 6 / 7 | 6.3 / 6.4 / 6.4 | 93 / 94 / 95 | 68 / 50 / 25 % | 7.1–7.7 (max 28.8) | 0 | 73–84 % 3★ | 0.19–0.31 | 0.14–0.27 | ≤ 0.2 |
| mm (physical finger) | 3 / 4 / 5 | 6.9 / 6.4 / 6.3 | 101 / 95 / 93 | 100 / 92 / 70 % | 10.7 / 9.0 / 7.7 | 0 | 58 / 70 / 73 % 3★ | 0.52 / 0.36 / 0.31 | 0.68 / 0.47 / 0.28 | ≤ 0.3 |
| wobblymm | 3 / 4 / 5 | 7.1 / 6.6 / 6.3 | 105 / 97 / 93 | | 11.4 / 9.6 / 8.5 (max 31.1) | 0 | 58 / 71 / 78 % 3★ | | | ≤ 0.3 |
| lifter | 3 / 4 / 5 | 8.7 / 7.9 / 7.0 | 128 / 117 / 103 | 100 % | 15.2 / 13.1 / 10.7 (max 41.4) | 1 / 0 / 0 | 56 / 71 / 77 % 3★ | | 0.97 / 0.69 / 0.34 | 2.8 / 1.0 / 0.2 |
| spammer | 3–7 | 6.8–7.1 | 100–105 | ≈ 100 % | 10.5–11.4 | 0 | 61–65 % 3★ | 0.46–0.62 | 1.6–1.8 | 34–52 |
| wrongstart | 3–7 | 6.2–7.3 | 92–108 | 84–100 % | 8.7–11.8 | 0 | 32–34 % 3★ | 1.00–1.26 | 0.52–1.12 | 2.3–3.9 |
| slow3 / slow3mm | 3–7 | 9.9–10.6 | 146–158 | 100 % | 17.6–20.1 (max 67) | 5–19 per ≈ 1 900 steps | 44–54 % 3★ | 0.69–0.86 | 2.0–2.3 | 8–14 |
| tapper | 3 / 4 / 5–7 | 9.4 / 9.4 / 10.3–10.9 | 139 / 139 / 152–161 | 100 % | 16.8–20.3 | 0 | 89–95 % 3★ | ≤ 0.14 | 2.1–2.9 | 100 (by design) |
| perfect | 3–7 | 5.7–6.0 | 84–89 | 0 % | 5.1–5.4 | 0 | 100 % | 0 | 0 | 0 |
| bot0.8 | 3–7 | 4.7–5.0 | 68–73 | 0 % | 3.1–3.4 | 0 | 66–70 % 3★ | 0.33–0.37 | 0 | 0 |

- **Every session of every model finished. 0 NaN, 0 stuck states.**
- An absent child gets idle nudges at 15.2 / 33.2 / 60.2 / 90.2 / 120.2 / 150.2 s and nothing breaks.
- Determinism still holds: `tests/sim/determinism.js` gives 35/35 with the extended `lib.js`.
- **Long steps:** only the slow 3-year-old has steps > 40 s (≤ 1 %). All of them involve looking away for 4–12 s and all end with magic rain. The lifter (age 3) had 1 step of 41 s in 1 440.
- **Misses per step** (typical, ages 3–7): 0.25 / 0.18 / 0.15 / 0.10 / 0.10.
- **Hints:** 32 / 23 / 13 / 8 / 7 % of steps show one; see P2-A for why.
- **Taps misread on iPad:** a quick tap turns into a wrong slide ≤ 0.4 % of the time, and into an off-path slide 0 %. **On iPhone it is much worse; see P1-B.**
- **Traces misread as wrong:** 0.00 % in the baseline runs (≈ 60 000 trace strokes). A right trace is never taken for a wrong path, even when it starts 4–6 mm off the start. The single exception in all runs: 1 stroke (0.04 %) by the lifter on iPhone in `r_touch_css`.

Per topic (typical age 4, chapter s / step s): colours 92 / 8.4 · animals 93 / 8.4 · shapes 96 / 9.8 · count 100 / 9.7. Age 3: colours 96 · animals 96 · size 101 · shapes 109.

## 3. Findings and exact fixes (each re-simulated)

### P1-A: Counting aloud drops the first numbers (the core of the counting chapter)
**Evidence:** `hs_voice_browser --pace child`, real `main.js` + `voice.js`, fake TTS at 13.5 chars/s. Count words actually spoken: **25 % (age 4 EN), 32 % (4 VI), 68 % (5 EN), 56 % (5 VI)**. The most common dropped lines in the whole session were "One!" (10×), "Một!" (11×), "Hai!" (9×) and "Two!" (5×).

Here is what happens (age 4 EN, N = 2):
- At `traceDone` 0.0 s, "A beautiful two!" starts. It is an interrupt line and lasts 1.44 s.
- `count` 1 arrives at 0.30 s and `count` 2 at 0.90 s. Both are queued.
- `countDone` arrives at 1.20 s and is queued too. The voice queue holds only 2 waiting lines (`MAXQ 2`), so it drops the oldest non-priority line: **"One!"**.
- The child hears: "A beautiful two! … Two! … We counted two flowers!"
- With N = 3 the child hears "One! … Three!". "Two!" is dropped.

**Fix:**
- `main.js` `case 'traceDone'`: in the count chapter, say nothing. The count is the praise, and `countDone` already says "We counted two flowers!". Stop any line still playing so "One!" starts on time.
  ```js
  // before
  speak(line('sayTraceDone', Object.assign(ev2(e), pathOf(e.id)), 'trace.done.any'), { interrupt: true });
  // after
  if (world.topic === 'count') RT.Voice.stop();
  else speak(line('sayTraceDone', Object.assign(ev2(e), pathOf(e.id)), 'trace.done.any'), { interrupt: true });
  ```
- `RT.CONFIG.countGap`: **0.55 → 0.65**. A one-word line ("Bốn!", "Three!") lasts ≈ 0.55–0.65 s on iOS at rate 0.9, so 0.55 s lets the queue creep. The cost is +0.1 s per flower, i.e. ≤ 0.4 s per count step.
- Update VOICE.md (`count` row): "traceDone is silent in the count chapter".

**Re-sim** (`--patch tests/sim/patches/count_voice.json`, same seeds):

| age lang | count words heard | lines dropped / session | prompts heard fully | speech share of time |
|---|---|---|---|---|
| 4 en | 25 % → **100 %** | 75 → 21 | 100 → 96 % | 76 → 73 % |
| 4 vi | 32 % → **100 %** | 43 → 27 | 86 → 88 % | 81 → 80 % |
| 5 en | 68 % → **100 %** | 7 → 0 | 93 → 97 % | 68 → 69 % |
| 5 vi | 56 % → **100 %** | 19 → 1 | 96 → 96 % | 74 → 70 % |

### P1-B: On iPhone, taps are misread (thresholds are in logical px, so they are 2.3× smaller in mm on a phone)
**Why it happens:**
- `nameTapMove 24` and `wrongSlide 36` are logical px. On an iPad, 24 lp ≈ 4.9 mm. On an iPhone 15, 24 lp ≈ 2.2 mm; on an iPhone SE, 1.9 mm.
- A child's tap drifts 1–4 mm. On iPhone such a tap is classed as a slide. It then becomes `offPath` ("Follow the raindrops!"), which counts as no-progress and brings help sooner. Or, when the drift runs along a wrong path for 3.3 mm, it becomes `wrong`: a boing and a lost star.

**Evidence** (`r_touch_base`, 96 sessions per model × age, split by device):

| model, ages 3–4 | tap → offPath, iPhone SE / 15 / 15 landscape | tap → offPath, iPad | tap → wrong, iPhone | tap → wrong, iPad | misses / step, iPhone → iPad |
|---|---|---|---|---|---|
| mm (typical child) | 4–52 % | 0 % | 0 % | 0 % | ≈ same |
| slow3mm | 26–44 % | 0 % | 1.0–3.4 % | 0–1.3 % | |
| wobblymm | 0–42 % | 0 % | 0–3.2 % | 0 % | |
| spammer | 15–27 % | 0 % | **2.3–4.7 %** | 0.1–0.2 % | **0.34–0.44 vs 0.19**; 1★ beds 18–25 % vs 4–9 % |

**Fix:** keep the logical minimum, but add a CSS-px floor so phones get the same physical size as tablets.
- `RT.CONFIG` (world.js, touch group): add `nameTapMoveCss: 26, wrongSlideCss: 34`.
- `main.js`, after each `world.setViewport(view.W, view.H, view.ins)` (lines 91 and 94). Here `view.s` is CSS px per logical px.
  ```js
  world.cfg.nameTapMove = Math.max(RT.CONFIG.nameTapMove, RT.CONFIG.nameTapMoveCss / view.s);
  world.cfg.wrongSlide  = Math.max(RT.CONFIG.wrongSlide,  RT.CONFIG.wrongSlideCss  / view.s);
  ```
- Resulting values: iPhone 15 (393 CSS short side) 48 / 62 lp; iPhone SE 50 / 65 lp; iPad 768–820 stays 24 / 36 (unchanged).
- Add one line to MECHANICS §5: "tap / wrong-slide thresholds ≥ 26 / 34 CSS px".

**Re-sim** (`r_touch_css`: `--vpconfig '{"iphoneSE":{"nameTapMove":50,"wrongSlide":65},"iphoneP":{"nameTapMove":48,"wrongSlide":62},"iphoneL":{…48/62}}'`):

| model, ages 3–4, iPhone SE/15/15L | tap → offPath | tap → wrong | misses / step | trace → wrong (misread) |
|---|---|---|---|---|
| mm | 4–52 % → **0 %** | 0 → 0 | 0.16–0.31 → 0.12–0.27 | 0 → 0 |
| slow3mm | 26–44 % → **0 %** | 1.0–3.4 % → **0 %** | 0.34–0.40 → 0.29–0.37 | 0 → 0 |
| spammer | 15–27 % → **0 %** | 2.3–4.7 % → **0.2–0.85 %** | 0.34–0.44 → **0.15–0.24** (iPad 0.19) | 0 → 0 |
| wrongstart (real wrong slides) | 0 → 0 | — | 0.47–0.54 → 0.45–0.54 (**still caught**) | 0 → 0 |

iPad rows are identical before and after.

### P2-A: The 8 s hint shows the answer before a 3–4-year-old has decided, and makes the "2 misses" rule nearly dead
**How the timer works today:** `traceHintIdle 8` starts counting at the ask. It needs no touch. A `wrong` does not reset it.

**What I measured:**
- **Voice timing** (§5): the prompt starts 0.3 s (EN) / 0.5 s (VI) after the ask. It lasts 3.4 / 4.0 s (max 6.8 s). It ends **3.7 / 4.4 s after the ask, p90 5.6 / 6.4 s, max 7.7 s**.
- So a child who listens to the whole prompt has ≈ 3–4 s (VI p90: 1.6 s) before a ghost hand slides along the right path.
- After one wrong slide, Bibi's correction ("That's the circle. Let's trace the triangle!") is still playing when the hand appears.
- With the voice-realistic child (`r_v_base`), hints fire on **36 / 25 / 17 % of steps** at ages 3 / 4 / 5.
  - The cause is "8 s, no progress" in 29 / 19 / 13 % of steps; "2 misses" causes only 0.2–0.8 %.
  - For the child who starts wrong half the time, 41–47 % of steps get the hand from the timer, typically ≈ 2.5 s after the first miss.
  - For the slow 3-year-old, **52 % of choice steps show the answer before any touch at all**.

**Fix** (small code change; re-simulated with `SIM_PATCH=tests/sim/patches/hint_first.json`):
- `RT.CONFIG` (help group): add `traceHintFirst: 10, hintResetOnWrong: true`.
- `world.js` `_stepTraceHelp`:
  ```js
  // before
  if (this._noProgT >= cfg.traceHintIdle) { this._noProgT = 0; this._autoHint(!p); }
  // after: before the first touch of a step wait traceHintFirst (prompt ≈ 4–6 s + time to think); 8 s once the child is busy
  if (this._noProgT >= (this._touched || cfg.traceHintFirst == null ? cfg.traceHintIdle : cfg.traceHintFirst)) { this._noProgT = 0; this._autoHint(!p); }
  ```
- `world.js` `_wrong`: after `this.misses++; this.stepMisses++; this.streak++; this._touch();` add `if (this.cfg.hintResetOnWrong) this._noProgT = 0;`. The hand then comes after the 2nd miss, or 8 s after the 1st.
- I chose 10 rather than 12 because the first idle nudge fires at 12 s (`idleTime`). A hint at 12 would land on top of the nudge line. With 10, the results match 12 to within 0.1 min.

**Re-sim** (voice-realistic models, 72 sessions per age × model):

| model | age | session min | steps with a hint | answer shown before any touch (choice steps) | hint after 1 miss ("time" cause) | steps > 40 s (of ≈ 1 900) | stars 3/2/1 % | magic-rain steps |
|---|---|---|---|---|---|---|---|---|
| voice | 3 | 7.4 → 7.4 | 36.4 → **20.7 %** | 6.1 → 6.0 % | 29.4 → 10.9 % | 0 → 0 | 59/33/8 → 60/31/9 | 0.3 → 0.5 % |
| voice | 4 | 6.8 → 6.9 | 24.8 → **14.4 %** | 4.7 → 5.5 % | 18.8 → 6.7 % | 0 → 0 | 71/25/5 → 72/23/5 | 0.1 → 0.1 % |
| voice | 5 | 6.3 → 6.4 | 17.1 → **7.4 %** | 3.6 → 2.9 % | 13.1 → 2.8 % | 0 → 0 | 76/22/2 → 78/18/4 | 0.1 → 0.3 % |
| voicewrong (skill 0.5) | 4 | 7.3 → 7.6 | 49.0 → 29.4 % | 7.0 → 5.6 % | 40.8 → 7.3 % | 0 → 0 | 38/37/25 → 35/28/**37** | 2.4 → 2.3 % |
| voiceslow | 4 | 10.1 → 10.8 | 88 → 85 % | **50.6 → 13.6 %** | — | 9 → 20 | 54/31/16 → 45/30/25 | 9.3 → 12.6 % |

Trade-offs, stated honestly:
- The guessing child now makes a second wrong try more often (1★ beds 25 → 37 %). That is the "know it" step working as designed: Bibi's spoken correction still comes on every miss.
- The slow 3-year-old plays +0.7 min and has ≈ 1 % of steps > 40 s. They all end with magic rain at 30 s.
- I also tested `assistStepTime 25` to win that back (`r_v_hf10_a25`). It doubles magic-rain steps for the slow child (13 → 25 %), so **keep `assistStepTime 30`**.
- **Config-only fallback** (no code change): `traceHintIdle: 12`. Typical age-4 hint steps fall 23 → 6.6 %, but stalled mid-trace children also wait 12 s, and the slow child's steps > 40 s rise 9 → 18. I prefer the patch.

### P2-B: Ages 3–4 effectively play 3 beds per chapter, not 4
- `chapterTimeLimit 75` + `chapterMinRounds 3` cut **100 % (age 3) and 91–100 % (age 4)** of chapters after bed 3.
- A perfect player is never cut. That is good adaptive behaviour: fast children get the 4th bed.
- I re-simulated `chapterTimeLimit: 95` (`r_v_ch95`, voice-realistic child):
  - age-4 sessions grow **6.8 → 8.0 min** (p90 8.5) and chapters 100 → 118 s, both over the 5–8 min / 60–100 s target;
  - only 58 % of chapters then get the 4th bed.
- **Recommendation: keep 75.** Document it in REQUIREMENT ("4 beds; a chapter ends after bed 3 once it has lasted 75 s, which is the usual case for ages 3–4") and in MECHANICS §8.
- Nothing is lost content-wise. Rounds 2 and 3 use the same difficulty, and the surprise rounds are 1 / 2.

### P2-C: The count chapter at age 4 is a 50/50 choice
- At age 4, count steps show **2 numerals** (`pathCount` `count: age <= 4 ? 2 : 3`). Choosing the numeral is a coin flip, and N only spans 3–5 in rounds 2–3.
- Colours, shapes and animals already show 3 paths at age 4.
- **Fix** (`content.js` `pathCount`):
  ```js
  case 'count': return age <= 3 ? 2 : age === 4 ? (ri >= 2 ? 3 : 2) : 3;
  ```
  This gives 3 numerals from round 2.
- **Re-sim** (`SIM_PATCH=tests/sim/patches/count3.json`): 300 sessions with 0 invalid rounds, and `content_stats` over 1 200 age-4 count rounds with 0 invalid. Right-path position is 31/34/36 %, min gap 79 px.
  - typical age-4 count chapter **99.7 → 97.6 s** (the 3-column numerals are shorter), session 6.5 → 6.4 min, steps > 40 s 0 → 0.
- I also tried 4 colours at age 4. It is **impossible** under the colour-blind rule: no 4 of the 6 non-pink colours avoid every `CLASH` pair, and every round failed validation. Keep colours at 3.

### P3 findings (polish; no blocker)
1. **Tolerance on a small iPhone is fair. No change needed.**
   - In physical terms the corridor is much narrower on phones: ± 4.0 mm on an iPhone 15 and 3.6 mm on an SE (age 4), versus 9.3–10.5 mm on an iPad. The bed is only 58 × 38 mm on an iPhone 15 and 52 × 34 mm on an SE.
   - The forward-only anchored tracker absorbs this. With the physical finger, iPhone steps are within +0.0–0.6 s of iPad steps, and offPath per round is 0.3–0.5 versus 0.15–0.4.
   - Raising the phone tolerance to `tolMinScreen 55` (≈ 5 mm, `r_tol_55`) gained ≤ 0.3 s per step and changed misses by ≤ 0.05, so it is not worth it.
   - Start heads on the 4-row layout (age 5+) are 6.9 mm apart on an iPhone 15, against a startR of 5.4 mm. That is tight for a fingertip, but no trace was ever misread as wrong.
2. **Strokes and roads are samey.**
   - Colour paths use 4 stroke types (line / wave / zigzag / arc), and every 3-row step shows 3 of the 4. So a colours chapter shows the same 4 strokes ≈ 4× each.
   - All animal roads measure **436–440 px** (1–2 bumps), so every animal bed feels identical.
   - Suggestions: add a "hill" (one wide bump), "steps" and "S-curve" stroke for ages ≤ 4 (and a spiral for 5+); let roads vary bump count 0–3 and amplitude 0.2–0.42 × gap, so their length varies 420–520 px. Re-validate with `content_stats`.
3. **The reward repeats within a chapter.** One reward type per chapter (bud / pond / count / hop) plays 6–8 times in a row. The puddle splash plays after every bed (≈ 12×/session) with 3 voice variants: "Jump! Splash!" alone was said 7× in one session.
   - Suggestions: vary the bloom (tulip / daisy / sunflower head) and the critter's reaction (hop / spin / wave). Say a splash line only on every other bed (the sound and animation are enough).
4. **Bibi talks ≈ 70–80 % of the time** (18–21 lines/min).
   - The lines most often cut or dropped are the filler: "Here comes the water!" (cut 8×, dropped 4×), "Splish!" / "Tí tách!", "Keep going!" / "Tiếp đi bé!".
   - Suggestion: drop `trace.start` after the first chapter, and drop `trace.progress` entirely (the rising pitch already says it). That gives the prompts more air.
5. **Age-4 chapter order:** `AGE_POOLS[4] = ['colors','size','shapes','count','animals']`. So from the 2nd session on, `size` is in 4 of 5 sessions, always as chapter 1 or 2. `size` is age-3 content with 2 paths: an easy opener on top of the colours warm-up.
   - Suggestion: move `size` to the end of the pool (`['colors','shapes','count','animals','size']`). Then it rotates in as the calm 4th (starry-night) chapter. Same frequency (checked over 60 sessions with `patches/pool4.json`).
6. **Is the first chapter trivially easy at age 4?** In knowledge terms, yes: colours with 3 paths, after a 1-path then 2-path warm-up. That is acceptable for chapter 1, because the tracing itself is the challenge (8.4 s per step, 71 % 3★). With fix 5, session 2+ no longer opens with two easy chapters.
7. **Frame cost** (`fps_browser.js`, software rendering in headless Chromium, so pessimistic):
   - dpr 1: steady 60 fps (p95 16.8 ms).
   - dpr 2–3: mean 20–21 ms, p95 33 ms, 20–27 % of frames > 22 ms.
   - The **intro banner phase is the heaviest**: 56 % (iPhone) to 98 % (iPad dpr 2) of its frames are > 22 ms, against 16–30 % while tracing. That is probably the weather crossfade plus the banner.
   - Worth checking on a real iPad. `maxPixels` 3.2 MP and the `quality` scaler already exist.
8. **Docs:** the project `CLAUDE.md` still describes Mochi's Icing Bakery (namespace `IB`, storage `ib:`, `cookie_art.js`, the bakery test commands). It should be rewritten for Bibi (`RT`, `rt:`, `garden_art.js`).

## 4. Real browser at speed 8 (`hs_browser_vp.js`)

14 full sessions: ages 3 and 4 on 4 screens (iPhone 393×852 @3, 852×393 @3, iPad 1180×820 @2, 820×1180 @2), ages 5–7 on iPhone portrait + iPad landscape, EN/VI alternating.

| check | result |
|---|---|
| sessions finished | 14 / 14 (16 beds each; the bot is fast, so no chapter is cut) |
| page errors / console errors | **0 / 0**. The only messages are Chrome's autoplay warning "AudioContext was not allowed to start", expected with `autostart` before any gesture. |
| voice text | 109–171 lines per session; 0 `{…}` / undefined / NaN; 0 English words in VI lines; **0 identical lines back to back** |
| chapter rotation | the 2nd session of the run rotates correctly (`colors,size,animals,count` after `colors,shapes,size,animals` at age 3) |
| slowFrames (> 22 ms) at speed 8 | iPhone portrait 16–17 %, iPhone landscape 21–27 %, iPad portrait 27 %, iPad landscape 32–43 % (software rendering; see P3-7 for speed 1) |

## 5. Voice pacing at speed 1 (`hs_voice_browser.js --pace child`, virtual clock, fake TTS 13.5 chars/s)

| age lang | min | lines / min | speech % of time | first prompts heard fully | prompts cut by the child's own right trace / by another line | lines dropped / session | count words heard | back-to-back repeats |
|---|---|---|---|---|---|---|---|---|
| 3 en | 6.9 | 18.4 | 75 | 97 % | 1 / 0 | 13 | (no count chapter) | 0 |
| 3 vi | 6.5 | 17.5 | 80 | 93 % | 2 / 0 | 12 | (no count chapter) | 0 |
| 4 en | 6.9 | 21.3 | 76 | 100 % | 0 / 0 | 75 | **25 %** | 0 |
| 4 vi | 6.9 | 21.4 | 81 | 86 % | 4 / 0 | 43 | **32 %** | 0 |
| 5 en | 6.4 | 20.0 | 68 | 93 % | 2 / 0 | 7 | **68 %** | 0 |
| 5 vi | 6.3 | 20.1 | 74 | 96 % | 1 / 0 | 19 | **56 %** | 0 |

- **No prompt is ever lost.** Exact-text matching over 184 + 118 asks found 0 prompts never spoken; `voice_analyze`'s "prompts never" column is a bakery-era heuristic that miscounts.
- Every prompt that was cut was cut by the child's own right trace (the `traceDone` praise), never by another line.
- Prompts wait for the line before them: they start 0.3 s (EN) / 0.5 s (VI) after the ask, p90 1.5 / 2.0 s, behind the splash or weather line. They end 3.7 / 4.4 s after the ask (p90 5.6 / 6.4 s).
- These timings feed P2-A and the `voice*` child models.
- VI prompts are about 20 % longer than EN. The longest is "Đường màu xanh lá ở đâu nhỉ? Bé miết theo …" at 5.9 s.
- Count lines only ever come in order. The trouble is the dropped first numbers (P1-A).

## 6. Fun and feel (game-design review)

- **The core gesture works.**
  - A typical 4-year-old spends ≈ 9 s per ask, of which the trace takes ≈ 2–3 s.
  - About 1/3 of a bed is reward time: bud 1.4 s, pond 1.6 s, hop 1.7 s, count 0.35 + N·0.55 s, then plant ≈ 1.2 s, splash 1.5 s.
  - This is a good rhythm: rewards are long enough to land, short enough not to drag. A perfect child spends 48 % of the bed in rewards, which is the upper limit I would accept.
- **No fail state, and no dead ends:**
  - 0 stuck states in 18 500 sessions;
  - magic rain rescues the slow child at 30 s;
  - the tapper finishes everything in 9.4 min through no-progress rescue;
  - wrong taps on a start only name the path (never a mistake), so exploring stays safe.
- **The spoken correction is kind and specific** ("That's the circle. Let's trace the triangle!"). P2-A lets it do its job before the ghost hand takes over.
- **Variety** is the weakest axis (P3-2 / 3 / 5): same strokes, same road length, the same reward per chapter, the same splash line. None of these is a bug, but together they make chapters 3–4 feel like repeats for a 5-year-old.
- **Difficulty curve:**
  - ages 3–4: right on target (3★ on 60–71 % of beds, hints rare after the fix, magic rain < 1 %);
  - ages 6–7: easy on motor skills (misses / step 0.10, 3★ 83 %). The challenge is the knowledge topics (letters, sums), which the sim cannot judge. A real-child check of `add` / `sub` / `oddeven` at age 7 is recommended.

## 7. Reproduce

```
node tests/sim/hs_playtest.js --n 60 --jobs 2 --tag pt_all --models typical,mm,wobbly,wobblymm,slow3,slow3mm,wrongstart,tapper,spammer,lifter,perfect,bot0.8,absent
node tests/sim/hs_playtest.js --byvp --vps iphoneSE,iphoneP,iphoneL,ipadL --ages 3,4 --models mm,wobblymm,spammer,wrongstart,lifter,slow3mm --n 96 --tag r_touch_base
node tests/sim/hs_playtest.js … --vpconfig '{"iphoneSE":{"nameTapMove":50,"wrongSlide":65},"iphoneP":{"nameTapMove":48,"wrongSlide":62},"iphoneL":{"nameTapMove":48,"wrongSlide":62}}' --tag r_touch_css
SIM_PATCH=tests/sim/patches/hint_first.json node tests/sim/hs_playtest.js --ages 3,4,5 --models voice,voicewrong,voiceslow --n 72 --config '{"traceHintFirst":10,"hintResetOnWrong":true}' --tag r_v_hintfirst10
SIM_PATCH=tests/sim/patches/count3.json node tests/sim/hs_playtest.js --ages 4 --models typical,mm,wrongstart,slow3mm,perfect --n 60 --tag r_count3
node tests/sim/hs_voice_browser.js --ages 4,5 --langs en,vi --pace child --patch tests/sim/patches/count_voice.json --tag pt_countfix && node tests/sim/voice_pacing.js pt_countfix
node tests/sim/hs_browser_vp.js --ages 3,4 --sessions 1 ;  node tests/sim/fps_browser.js --secs 20
```

New or changed sim files (game code untouched):
- `tests/sim/lib.js`: mm finger models, spammer, lifter, voice-timed models, `LPMM`, iPhone SE / iPad mini viewports, tap/stroke outcome logs, `SIM_PATCH` in-memory patches.
- `tests/sim/hs_playtest.js`: `--vps`, `--byvp`, `--vpconfig`, hint causes, answer-shown-before-touch, touch classification table.
- `tests/sim/fps_browser.js` (new).
- `tests/sim/patches/{count_voice,hint_first,count3,pool4}.json`.
- Result tables: `tests/sim/out/hs_*.md`.

## 8. Top recommendations (in order)

1. **P1-A: fix counting aloud.** Make `traceDone` silent in the count chapter (`RT.Voice.stop()`) and set `countGap 0.55 → 0.65`. Count words heard go from 25–68 % to **100 %**.
2. **P1-B: give touch thresholds a CSS-px floor.** Add `nameTapMoveCss 26` and `wrongSlideCss 34`, applied in `main.js` after `setViewport`. On iPhone, tap → offPath goes from 15–52 % to **0 %**, tap → wrong from 2–5 % to **≤ 0.85 %**, and wrong slides are still caught. iPad is unchanged.
3. **P2-A: let the child decide before the ghost hand comes.** Add `traceHintFirst 10` and `hintResetOnWrong true` (2 small `world.js` edits). Hint steps at age 4 fall 25 → 14 %; the slow child sees the answer before touching on 51 % → 14 % of choice steps. Session +0.1 min (typical).
4. **P2-B: document that a chapter has 3 beds for ages 3–4.** Keep `chapterTimeLimit 75`; 95 would push age-4 sessions to 8.0 min.
5. **P2-C: show 3 numerals from round 2 at age 4** (`pathCount`). Validated, and time-neutral.
6. **P3 (variety):** add strokes and road variety, vary blooms and critter reactions, speak a splash line every other bed, drop the `trace.start` / `trace.progress` filler lines, move `size` to the end of the age-4 pool, and rewrite the stale project `CLAUDE.md`.

## Lead follow-up (2026-12-11)
Applied: P1 count voice (traceDone praise is bubble-only in the count chapter, `countGap` 0.65), P1 iPhone taps
(`nameTapMove` / `wrongSlide` from CSS px in main.js), P2 ghost hand (`traceHintFirst` 10 s, a wrong slide restarts the
hint timer), P2 age-4 count gets 3 numerals from round 2, P2 "usually 3 beds" written into REQUIREMENT / MECHANICS.
Not applied: moving `size` in the age-4 topic list (age 3 only uses it), variety ideas (P3).
