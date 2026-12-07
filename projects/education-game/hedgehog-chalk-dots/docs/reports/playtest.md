# Tobi's Chalk Dots — high-speed playtest (2026-12-07)

Report only: no file under `game/` was changed. Every number below comes from the scripts in `tests/sim/playtest/`.
Proposed changes were tested by overriding `CONFIG` in the simulation, or by patching the world or the served JS inside the
simulation only.

| what | how to rerun | raw output |
|---|---|---|
| headless sessions (6 640 baseline + 6 640 proposed + 9 ablations ≈ 30 000 sessions) | `node tests/sim/playtest/run.js --n 120 [--models …] [--ages …] [--config '{…}'] [--pickn '{"6":[5,6]}'] [--patch reverse,bias,warm4] --tag x` | `tests/sim/playtest/out/<tag>.md/.json` |
| content geometry / fairness (30 000 rounds × 4 viewports) | `node tests/sim/playtest/geometry.js --n 300` | `out/geometry.json` |
| reveal readability / variety | `node tests/sim/playtest/reveal.js 60` | stdout |
| gaps / repeats diagnostics | `node tests/sim/playtest/diag.js slow3 3 80` | stdout |
| real game, iPhone L + P, bot (5 sessions) and **CDP touch** (3 sessions) | `node tests/sim/playtest/browser.js --driver bot\|touch --sessions N --speed 6` | `out/browser_bot.json`, `out/browser_touch.json` |
| voice timing (real page, virtual clock, fake TTS at ≈ 15 chars/s, a child's pace) | `node tests/sim/playtest/voice.js --ages 4,5 --langs en,vi --pace child --tag pt [--patch tests/sim/playtest/voice_patch.json]` then `node tests/sim/playtest/voice_report.js pt` | `out/voice_pt*.json` |

**Child models** (`tests/sim/playtest/models.js` + `tests/sim/lib.js`). Coordinates are logical px. A finger offset is given
in CSS px and converted per device: 1 CSS px = 1.83 logical px on iPhone, 0.88–0.94 on iPad.
- `typical`: tempo and skill set by age.
- `slow3`: a slow 3-year-old.
- `high`: taps 30–60 CSS px above the dot centre.
- `tapper`: taps at random.
- `spammer`: 3–4 taps per second.
- `sloppy`: draws about 95 % of the time, with curved, wandering strokes (bulge 40–120 px, wander ± 25 px).
- `wrongstart`: always draws, always starting from the wrong dot. Each stroke is one of three kinds: reverse (from the asked
  dot back to the pen), from another dot to the asked dot, or from the asked dot onward.
- `decoyfirst`: taps every decoy on purpose before the right dot.
- `absent`: never touches the screen.
- `bot1`, `bot0.8`, `bot0.5`: `TC.Bot` at that skill.

Viewports (logical px): iPhone landscape 1561 × 720, portrait 720 × 1559, iPad 960 × 720 and 720 × 1029. Each has safe-area
insets.

## Verdict
For a typical child the core loop is solid. In all 6 640 baseline sessions: 0 crashes, 0 NaN, 0 stuck sessions, 100 % of
engaged sessions finish, and 0 console errors in the browser.

For a typical 4-year-old:
- Chapters take 87.6 s on average; 91 % fall in 60–100 s.
- A session takes 6.4 min (p90 6.7).
- Stars: 61 % of rounds earn 3★, 27 % 2★, 12 % 1★. That is rewarding.
- 14 % of rounds need a hint and none need an assist.

The problems are concentrated in four places:
1. On **iPhone**, children who tap a little high get missed taps.
2. **Strokes drawn the wrong way** get no feedback at all, and they even trigger the "are you there?" idle nudges.
3. **Age-6 pick chapters** are cut to 3 pictures half the time.
4. **Voice density**: Tobi speaks 82–88 % of the time, and the last count word is mostly lost.

## P1 — fix before shipping

### P1-1 iPhone: a tap a little above the dot misses
On iPhone the board scale is s = 1.07–1.08. That makes the dot disc only **40 CSS pt across** (`dotR` 34 board px), under
the 44 pt Apple guideline. The tap radius (`dotHitR` 52 + `hitPad` 14 board px) is **38.5 CSS pt**. On iPad the same values
give 77–84 pt dots and a 75–81 pt tap radius.

A child who taps 30–60 CSS px above the dot centre (the `high` model, age 4) sees very different results by device:
| device | rounds with a hint | assists / round | round length |
|---|---|---|---|
| iPhone L / P | **89 % / 90 %** | 0.41 | 33.3 s |
| iPad | 9–10 % | 0 | 21 s |

Across all devices, the `high` model at age 4 has 50 % of chapters cut and a session p90 of 8.0 min (ages 3–7: 7.5–8.4).

**Proposed change (code, input only):** shift a touch down by 16 CSS px on phones, before converting to logical px.
- Add `touchBiasY: 16` (CSS px) and `touchBiasMaxShort: 500` (applies when the device's short side ≤ 500 CSS px) to
  `TC.CONFIG` in `game/js/world.js`.
- In `game/js/main.js` `toLogical(cx, cy)`, change `y: (cy - view.top) / view.s` → `y: (cy + bias - view.top) / view.s`,
  where `bias = Math.min(innerWidth, innerHeight) <= CONFIG.touchBiasMaxShort ? CONFIG.touchBiasY : 0`.

Re-simulated with `--patch bias` (the shift is applied to every pointer call):
| model / age | hint rounds | assist / round | session min (p90) | chapters in 60–100 s | stars 3/2/1 |
|---|---|---|---|---|---|
| high / 3 | 49 → **25 %** | 0.16 → **0** | 6.6 (7.6) → **6.1 (6.5)** | 78 → **99 %** | 55/29/16 → 53/29/18 |
| high / 4 | 45 → **19 %** | 0.18 → **0** | 6.9 (8.0) → **6.4 (6.8)** | 69 → **89 %** | 61/26/13 → 60/29/11 |
| high / 5 | 45 → **19 %** | 0.27 → **0** | 7.0 (7.7) → **6.7 (7.1)** | 62 → **73 %** | 58/25/17 → 60/26/15 |
| typical / 3–5 | unchanged (20 / 14 / 9 %) | 0 | unchanged | unchanged | unchanged |

Side effect: curved strokes (`sloppy`) enter a wrong dot slightly more often, 3.3 → 5.2 % of strokes at age 4. To avoid
that, apply the bias to taps only.

**CONFIG-only fallback:** in `game/js/world.js`, `hitPad` 14 → **30** board px (tap radius 38.5 → 48 CSS pt on iPhone).
It does less than the bias, and it slightly raises taps that land nearer a decoy and count as wrong:
| `high` / 4 | baseline | `hitPad` 30 | `hitPad` 40 |
|---|---|---|---|
| hint rounds, iPhone | 89 % | 62–65 % | 47 % |
| assist / round, iPhone | 0.41 | 0.02–0.06 | 0.03–0.04 |
| session min (all devices) | 6.9 | 6.5 | 6.5 |
| 3★ rounds, iPhone | 63 % | 51–57 % | 53 % |

`typical`, `spammer` and `tapper` are unaffected by `hitPad` 30, apart from more taps counting as wrong for random tappers.

### P1-2 A line drawn the wrong way is silent and doesn't count as a try
Two cases do nothing at all:
- a press on the **asked dot** dragged back to the pen (reverse);
- a press on the asked dot dragged off into the board.

Today each one is a `soft` event (just a soft "pat" sound). It does not call `_touch()` or `_noProgress()`. So:
- there is no voice line, no hint and no assist;
- the **idle timer keeps running**, so Tobi says the "idle" nudge to a child who is actively drawing (seen in `diag.js
  wrongstart 3`: a 45 s gap held 17 soft strokes and 1 idle nudge);
- after about 2 min of this, `main.js` would pause the game.

`wrongstart` model, baseline: 4.6–7.1 silent strokes per round. At age 3, 3.8 % of rounds have a > 30 s stretch without
progress while the child keeps drawing (max 61 s). Stars are 36–66 % 3★, and 68–99 % of chapters are cut.

**Proposed change (code):** in `game/js/world.js` `P.pointerUp`, before the rule "a sweep that ends on a live dot counts as
a tap there", add a new rule. A press that is not a drag, starts within `dotHitR` of the asked dot, and moved ≥ `_tapMove()`
counts as a tap on the asked dot (`return this.tap(p.x, p.y)`). The child touched the right dot, so connect it. Also call
`this._touch()` in `P._soft`, so any finger activity resets the idle timer.

Re-simulated with `--patch reverse`:
| `wrongstart` age | session min (p90) | 3★ rounds | chapters cut | > 30 s no progress while acting |
|---|---|---|---|---|
| 3 | 7.0 (7.8) → **5.8 (6.1)** | 53 → **93 %** | 68 → **0 %** | 3.8 → **0 %** |
| 4 | 6.9 (7.4) → **6.2 (6.3)** | 50 → **88 %** | 78 → **0 %** | 0.4 → **0 %** |
| 5 | 7.1 (7.6) → **6.7 (6.8)** | 36 → **82 %** | 98 → **0 %** | 0.3 → **0 %** |
| 6 | 7.6 (8.0) → **6.8 (7.0)** | 50 → **85 %** | 99 → **0 %** | 0.3 → **0 %** |

`typical`, `sloppy` and `drawer` are identical to baseline, so the rule never fires on a normal tap or stroke.

## P2 — should fix

### P2-1 Age 6: pick chapters are cut to 3 pictures half the time
Age-6 pick rounds use 6–7 dots and run 26.4 s each. Three rounds take more than the 78 s `chapterTimeLimit`, so 60–70 % of
the lower / initial / add chapters end after round 3 (typical, all age-6 topics: cut 49.6 %, chapters in 60–100 s 73 %).

**Change:** in `game/js/content.js`, `PICK_N[6]` `[6, 7]` → **`[5, 6]`**. Rounds 1–2 then use 5 dots, round 3 uses 5–6.

Re-simulated with `--pickn '{"6":[5,6]}'`, typical age 6:
- chapters cut 49.6 → **8.8 %**
- chapters in 60–100 s 73 → **83 %**
- round 24.7 → 22.7 s
- 3★ 61 → 65 %
- session 6.6 (p90 7.2) → 6.7 (p90 7.1) min

The alternative, `chapterTimeLimit` 78 → 84, is worse: age-6 chapters in band drop 73 → 47 %, and sessions get longer at
every age. Keep 78.

### P2-2 A random tapper at age 4 plays for 8.5 min
A child who taps anywhere relies on the assist, which fires after `assistAfter` 6 taps without progress.

`tapper` model, baseline:
| age | session min (p90) | chapters in 60–100 s |
|---|---|---|
| 4 | 8.5 (8.9) | 4 % |
| 5 | 9.3 (9.7) | 0 % |
| 6 | 10.9 (11.5) | 0 % |

**Change:** in `game/js/world.js` CONFIG, `assistAfter` 6 → **4** and `assistAfterOld` 5 → **4**.

Re-simulated (`assist4`):
- tapper age 3: 7.2 → 6.4 min; age 4: 8.5 (8.9) → **7.2 (7.5)**; age 5: 9.3 → 8.5; age 6: 10.9 → 9.8.
- tapper age 4: chapters in band 4 → 47 %, 3★ 32 → 44 %.
- `typical` (all ages) is unchanged: it never reaches 4 misses without a connect.
- `spammer` age 4: assist rounds 40 → 59 %, stars unchanged (77–79 % 1★, since misses still count).

### P2-3 Warm-up pictures are unreadable triangles
The warm-up round always has **3 dots**. Only one of the 12 templates, `kite`, has `minDots` 3. In real sessions
(`reveal.js`), **81 % of age-4 warm-ups** (93 % at age 3, 76–77 % at ages 5–7) close a plain triangle and then bloom into a
bus, a boat or a balloon. The "what is it?" guess cannot work. Over all rounds, N < `minDots` in 85 % of rounds at age 3,
34 % at age 4 and 19 % at ages 5–7.

The warm-up is easy but not trivial at age 4:
| | warm-up | other rounds |
|---|---|---|
| round length | 16.4 s | 21.3 s (all rounds) |
| drawing time | 11.5 s | 17.8 s |
| 3★ | 76 % | 56 % |
| wrong taps / round | 0.30 | — |

**Change:** content work in `game/js/pictures.js`. Add 3–4 templates whose outline reads with 3 dots and give them
`minDots: 3`, for example a traffic cone, a party hat, a pennant flag, a slice of watermelon or a sailboat's sail. Then
`templatesFor(3, …)` prefers them for warm-ups.

Re-simulated alternative, a 4-dot warm-up at age 4 (`--patch warm4`, i.e. `dotsFor` returns 4 for `ri === 0` and
`validate` allows it): typical age 4 session 6.4 (p90 6.7 → 6.9), chapters cut 7 → 22 %, in band 91 → 87 %. Readable for 7
of 12 templates instead of 1, but it costs chapter time, so the new templates are the better fix.

### P2-4 Voice: Tobi talks 82–88 % of the time; the last count word is usually lost
Measured on the real page with the voice timing simulated (virtual clock + fake TTS), with a TC.Bot slowed to a child's
pace (1.8–3.6 s per tap):
| age lang | lines / min (busiest 60 s) | speech share | lines cut | logged but never spoken (queue drops) | count word heard (last one) | reveal names the picture |
|---|---|---|---|---|---|---|
| 4 en | 29.7 (35) | 83 % | 28 % | 35 / 180 | 62 % (25 %) | 16 / 16, heard fully, 0.09 s after the bloom |
| 4 vi | 29.7 (35) | 87 % | 31 % | 31 / 175 | 82 % (50 %) | 16 / 16 |
| 5 en | 31.1 (37) | 84 % | 22 % | 70 / 235 | 51 % (25 %) | 16 / 16 |
| 5 vi | 27.6 (34) | 88 % | 25 % | 74 / 230 | 48 % (50 %) | 16 / 16 |

The longest silence inside a round was 2.6–3.9 s, so there is no dead air; the risk is the opposite.

The closing line ("Back to the start! Zip!" / "Mình nối lại cho kín nhé!") was the line dropped or cut most often (8–9 per
session). The reveal line interrupts it 0.7 s after the last connect, and the last count word ("Five!") goes down with it.

**Change**, re-simulated with `--patch tests/sim/playtest/voice_patch.json`:
- `game/js/world.js` CONFIG `closeGap` 0.25 → **0.7** s, so the last count word finishes before the closing line.
- `game/js/main.js` `case 'close'`: `speak(T('close'))` → `TC.UI.say(T('close'))` (shown in the bubble, not spoken).

| | baseline | patched |
|---|---|---|
| lines dropped | 35 / 31 / 70 / 74 | **20 / 21 / 48 / 56** |
| lines cut | 28 / 31 / 22 / 25 % | **23 / 28 / 18 / 23 %** |
| last count word heard | 25 / 50 / 25 / 50 % | **50 / 75 / 25 / 25 %** |

That is one session per cell, so the counts are noisy, but the dropped-line drop is consistent. Session time is unchanged
(+0.45 s per round).

Still open, as code: at age 5, counting 1 → 10 at 2 s per tap produces a count word plus a follow-up prompt per tap, and
`MAXQ` 2 (`voice.js`) drops about half the count words. Suggestion: in seq mode, say the count word and the next number as
one line ("Three! … Four?") instead of two queued lines.

## P3 — nice to have
- **Odd / even asks the same parity twice in a row** in 34 % of consecutive steps (291 / 854). The repeat key is the
  number, not the parity. That is fine for learning, but "Find an odd number!" twice in a row sounds repetitive. Option: in
  `content.js` `pickQ` 'oddeven', reroll the parity once when it matches the previous step (allows runs of at most 2).
  No other topic ever repeats a value in consecutive steps (0 in ≈ 20 000 asks). Inside a round, 1–8 % of asks repeat an
  earlier step's value (colours have only 3–4 safe choices at age ≤ 4).
- **Slow 3-year-old:** 6 % of rounds (age 3) and 8 % (age 4 content) have a > 30 s stretch without progress while the child
  keeps trying (2–3 wrong taps + hints; max 62 s). The 3 s hint glow often fades before a slow child acts. `hintTime` 3 → 5
  only lowers this to 5.0 % / 6.8 % (`hint5`), and `assistAfter` 4 doesn’t help (6.2 % / 6.5 %). A real fix is code: after a
  hint, the next miss in the same step triggers the assist. Sessions for `slow3`: 7.4–7.5 min (p90 8.1) at age 3 and
  8.5–8.6 min (p90 9.3) on age-4 content, because 86–96 % of chapters are cut to 3 rounds.
- **`TC.Voice.log` grows without limit:** about 175 entries per session. JS heap after a forced GC over 5 bot sessions on
  iPhone L: 7.0 → 7.5 → 8.7 → 8.6 → 9.7 MB (portrait 7.0 → 9.9 MB). DOM stays flat (172 elements, 191 listeners). Cap the
  log at, say, the last 300 lines in `voice.js`.
- **Curved strokes:** `sloppy` enters a wrong dot by accident in 1.6–4.0 % of strokes (straight strokes: 0 %). That is
  acceptable; `dragWrongR` 34 equals the visible disc, so keep it.
- **Variety:** every session shows all 12 pictures and repeats 4 (12 distinct out of 16 rounds). Never the same picture
  twice in a chapter, never back-to-back, 0 identical rounds, and 0 / 60 sessions with the same picture order. From session
  3 on, every picture has been seen. More templates (see P2-3) would also help here.

## Detailed numbers

### Baseline (6 640 sessions, `out/base.md`), selected rows
| model | age | session min (p90) | chapter s mean [p10–p90] · in 60–100 % | cut % | round s (p90) | stars 3/2/1 % | hint rounds % · assist/round | > 30 s no progress while acting % (max s) |
|---|---|---|---|---|---|---|---|---|
| typical | 3 | 6.1 (6.5) | 84.2 [74.6–94.7] · 97 | 4 | 20.2 (27.0) | 50/31/19 | 20 · 0 | 0 (29.7) |
| typical | 4 | 6.4 (6.7) | 87.6 [70.4–99.0] · 91 | 7 | 21.3 (28.6) | 61/27/12 | 14 · 0 | 0 (28.1) |
| typical | 5 | 6.5 (6.8) | 89.6 [73.2–102.7] · 80 | 9 | 21.9 (30.2) | 64/25/11 | 9 · 0 | 0 (20.6) |
| typical | 6 | 6.6 (7.2) | 90.5 [78.4–108.0] · 73 | 50 | 24.7 (34.4) | 61/27/11 | 8 · 0 | 0 (22.2) |
| typical | 7 | 6.9 (7.0) | 94.8 [88.4–101.2] · 86 | 5 | 23.0 (29.7) | 70/24/6 | 6 · 0 | 0 (18.4) |
| slow3 | 3 | 7.5 (8.1) | 102.1 · 48 | 86 | 31.3 (45.0) | 38/30/32 | 40 · 0 | 6.2 (62) |
| high | 4 | 6.9 (8.0) | 95.7 · 69 | 50 | 26.2 (40.0) | 61/26/13 | 45 · 0.18 | 0.4 (40) |
| tapper | 4 | 8.5 (8.9) | 119.5 · 4 | 100 | 38.6 (48.9) | 32/35/33 | 100 · 1.96 | 0 |
| spammer | 4 | 6.7 (6.9) | 91.9 · 82 | 4 | 22.1 (28.1) | 10/11/79 | 86 · 0.48 | 0 |
| sloppy | 4 | 6.4 (6.7) | 88.0 · 81 | 17 | 21.9 (30.0) | 61/25/14 | 12 · 0 | 0.1 (34) |
| wrongstart | 4 | 6.9 (7.4) | 95.0 · 70 | 78 | 28.3 (39.7) | 50/26/24 | 20 · 0.01 | 0.4 (34) |
| decoyfirst | 4 | 6.6 (7.0) | 91.3 · 83 | 76 | 27.0 (36.9) | 0/10/89 | 70 · 0 | 0 |
| bot1 / 0.8 / 0.5 | 4 | 3.1 / 3.4 / 4.1 | 42 / 46 / 56 | 0 | 9.5 / 10.5 / 13.0 | 100 / 58 / 19 % 3★ | 0 / 9 / 50 | 0 |

- **Chapter time limit:** when a typical chapter is cut, it ends after round 3 at 80.6–83.5 s into the chapter. That is
  sensible (never mid-round). Typical chapters are cut in 4–9 % of cases at every age except 6 (see P2-1). Per topic at
  age 4: colours 92.6 s, shapes 91.8 s, count 73.8 s, animals 92.3 s.
- **Absent child:** the game never breaks; idle nudges come at 12 → 18 → 27 → 30 s (MECHANICS §10).
- **decoyfirst** (explores every decoy on purpose) earns 1★ in about 89 % of rounds and gets a hint in 70 % (age 4). That
  is intended: the stars reward choosing first.

### Geometry and fairness (`geometry.js`, 30 000 rounds, all ages × topics × rounds 0–3)
- Board scale: iPhone L 1.07, iPhone P 1.08, iPad L 1.06, iPad P 1.08.

| device | dot disc (diameter) | tap radius |
|---|---|---|
| iPhone | 40 pt | 38.5–38.9 pt |
| iPad | 77–84 pt | 75–81 pt |

- **Target vs decoys:** the closest decoy is at least 102–110 board px from the target (mean 145–173), which is 64 CSS pt
  on iPhone. The target's tap circle overlaps a decoy's in 12–39 % of pick steps; the nearest dot wins, so this is fair.
- **No position shortcut:** the right dot is the live dot nearest the pen in only 10–31 % of pick steps.
- **Seq crowding:** none. The minimum gap between two outline dots is 96–98 board px (≥ 2.8 dot radii) even at 10 dots. A
  straight stroke to the next number passes over a later number in 0 % of steps (≤ 1 % with a ± 30 px wobble).
- Decoy placement relaxed (band / segment): see `out/geometry.json`. 0 invalid rounds.

### Browser (real game, Playwright, iPhone 852 × 393 / 393 × 852 @3×, `?speed=6`)
- **Console / page errors:** 0 in 16 full sessions (5 bot + 3 CDP-touch sessions per orientation).
- **Real CDP touch** (`Input.dispatchTouchEvent`):

| per session | value |
|---|---|
| connects | 45–49 |
| taps | 36–45 |
| finger drags from the pen dot | 9–15 (every one connected, 0 `dragCancel`) |
| Talk-time choices tapped on the DOM buttons | 4 |
| sessions completed | 6 / 6 |
| distinct reveals | 12 per session |

- **Frame time and quality:** headless Chromium renders in software (SwiftShader), so the frame times say nothing about
  real devices. Median 16.7 ms, p95 33 ms. Adaptive quality dropped to its 0.52–0.61 floor during the first session and
  stayed there; that behaves as designed.
- **Memory:** see P3 (`TC.Voice.log`).

### Fun assessment
- **Reveal:** the bloom and the alive exit land well, and the voice names the picture every time (16 / 16, 0.09 s after
  the bloom, heard in full). But at ages 3–4 the outline rarely predicts the picture (P2-3), so it feels like a random gift
  rather than a "guess what". It is surprising, but not guessable.
- **Loop across chapters:** it varies at age 4. Two pick chapters (colours, shapes / sizes) and animals around the faster
  count chapter (74 s, numbers in order, a different rhythm). The pigeon or ladybug comes once per chapter, and the weather
  changes. The mechanic itself never changes (tap or draw to the next dot); that is fine for a 6–7 min session.
- **Dead moments:** none measured. Between drawing phases about 3.5–5 s per round are not interactive (wipe, pop-in,
  reveal, alive). The longest voice silence in a round was ≤ 3.9 s. The risk is too much talk (P2-4), not too little.
