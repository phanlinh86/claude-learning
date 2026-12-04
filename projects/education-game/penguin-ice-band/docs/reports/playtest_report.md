# Lumi's Ice Band — high-speed playtest report (2026-12-04)

Report-only: no file in `game/` was changed. Everything below was measured with `tests/sim/*` (extended for this run).
The box was shared with other agents (load 4–15 on 2 cores), so headless runs use `--n 20…40` per model × age; real-time
voice-flow runs ran the game at ≈ 0.6–1× speed (timing numbers there are indicative, line ordering is exact).

## 0. Verdict
- **Safe and complete**: ≈ 4 200 headless sessions (1 440 baseline + 2 760 variant re-sims) (17 child / bot models × ages 3–7, 5 viewports, EN + VI, weather + wind running
  as in main.js): **0 failed sessions, 0 NaN (dent / rip / floeTilt / lanterns / particles), 0 stuck states, 0 rounds > 120 s,
  0 standing drums off screen, 0 land-without-splash, 0 weather faults**. Browser (real page, `?speed=8&bot=1`): 12 full sessions
  on iPad landscape, iPhone portrait and iPhone landscape, ages 3–7, **0 console / page errors**, 16 rounds + 16 songs each.
- **Floes, lanterns, weather: no change needed** (numbers in §3–§5).
- **Three changes recommended** (§1): one CONFIG value, two small main.js / voice fixes. Each re-simulated.

## 1. Recommended changes (with re-simulated evidence)

### R1 · `CONFIG.chapterTimeLimit: 75 → 70` (CONFIG only)
Slow 3–4-year-olds overrun the 60–100 s chapter target (slow3 mean 100.7 / 100.6 s, p90 118.6 / 118.7 s): their 3rd round
starts at ≈ 67 s (< 75) and takes 25–30 s. `--n 30`, models typical / slow3 / lapse / bot0.8, ages 3 / 4 / 5 / 7:

| model · age | chapter mean (p90) s — 75 (now) | **70** | 65 | session p90 min now → 70 | rounds / session now → 70 |
|---|---|---|---|---|---|
| typical 3 | 87.9 (97.6) | **86.2 (94.2)** | 83.0 (91.1) | 6.4 → 6.3 | 15.9 → 15.7 |
| typical 4 | 91.5 (99.4) | **86.9 (95.0)** | 80.6 (89.5) | 6.6 → 6.4 | 14.9 → 13.9 |
| typical 5 | 91.2 (98.9) | **87.2 (95.1)** | 80.4 (91.2) | 6.5 → 6.3 | 15.0 → 14.1 |
| typical 7 | 82.0 (94.6) | **79.2 (90.6)** | 75.9 (87.6) | 6.0 → 5.7 | 15.8 → 15.1 |
| slow3 3 | 100.7 (118.6) | **97.0 (116.6)** | 92.7 (111.5) | 7.6 → 7.5 | 11.6 → 11.1 |
| slow3 4 | 100.6 (118.7) | **94.1 (110.8)** | 90.9 (110.8) | 7.8 → 7.0 | 10.4 → 9.6 |
| lapse 3–7 (stops 20–70 s) | 100.5–106.3 | **98.4–103.6** | 93.7–96.8 | 8.1–8.4 → **7.7–8.1** | |

70 brings every slow-3 mean under 100 s and the lapse child's session p90 back to ≈ 8 min, keeps typical chapters in 79–87 s
(p90 ≤ 95), 3★ unchanged (64.7 / 75.6 / 70.0 / 82.1 %). 65 over-cuts (typical age 4: 85 % of chapters lose round 4).
**Better (small code, new key)**: a *predictive* end — after ≥ 2 rounds start another round only if `elapsed + mean round
length so far ≤ chapterCap 95` (sim proto `--proto '{"chapterCap":95}'` in `tests/sim/lib.js`): typical 4 88.5 (p90 95.8) s, 14.4
rounds; **slow3 4 87.8 (p90 106.3)** s; lapse session p90 7.8–8.1 min. If code is allowed, prefer this; otherwise R1.

### R2 · main.js: a beat COUNT word must not cut the beat prompt's number phrase (code; keep `beatListen` 0.9)
Real-time voice flow, age 4, chapter 3 = count (`hs_voiceflow.js --level 2 --variant drummer`), fake iOS TTS:
the beat prompt often starts 0.4–1.5 s after the ask (it queues behind the previous right line), so the first counted beat
(≥ `beatListen` 0.9 s after the ask) interrupts "Three times!" mid-word.

| beat prompts whose number phrase was heard in full | EN | VI |
|---|---|---|
| typical listener (waits for Lumi) | 7 / 7 | 7 / 7 |
| wild drummer, now | **2 / 9** (cut after 0.1–1.0 s of 1.1–1.3 s) | **0 / 10** |
| wild drummer, proposal (count word skipped while the prompt's first sentence is still playing; sim `--protectNumber 1`) | **7 / 9** | **5 / 8** |

The remaining misses are cut by the *right* line, which itself starts with the number ("Two! You beat it two times!").
Proposed code (main.js `case 'count'` beat branch): `if (pendingPrompt || performance.now() - promptStart < lineMs(firstSentence(lastPromptText))) skip the
count word` (the card dot still lights, the boom still plays). Count words cut by the next count drop from 30 / 44 to 13 / 27 (EN).
**Raising `beatListen` instead is worse** (headless, age 4, `--n 40`; ignored = taps that only boom):

| beatListen | eager child ignored taps % | bot0.5 ignored % | drummer ignored % | typical / slow3 / stopper |
|---|---|---|---|---|
| **0.9 (keep)** | **0.4** | **1.3** | 33.1 | unchanged |
| 1.3 | 9.4 | 10.9 | 46.5 | unchanged |
| 1.6 | – | 15.6 | 52.8 | unchanged |
| 1.8 | 24.8 | 21.7 | 56.4 | unchanged |

A child who heard "Three times!" and starts at 1–1.8 s would lose up to a quarter of their beats — and a longer window still
cannot know when the delayed prompt actually started.

### R3 · praise variety: no repeat of the last 3 lines of a key (code: main.js `T`, or a per-key bag in i18n)
`hs_voicelog.js` (10 full sessions, ages 3–7 × EN/VI): **47 / 234 praise lines (20 %) repeat one of the previous 3 praises**,
20 (8.5 %) the immediately previous one (e.g. VI "Hoan hô! Bài hát xong rồi!" after the last round, then again 14 s later at
`levelDone` after the Talk; EN "Hooray! Our song is ready!" in two consecutive rounds). `T()` only avoids the very last spoken
line, which is usually a prompt. With 7–8 variants per key a 3-deep no-repeat bag makes this 0 %.

## 2. Session / chapter / round (baseline, `hs_playtest.js --n 20`, 1 440 sessions incl. new models)
| model | ages | session min (p90) | chapter s mean [p10–p90] | round s (p90) | 3★ % | assist rounds % | hint rounds % | song auto % |
|---|---|---|---|---|---|---|---|---|
| typical | 3 / 4 | 6.1 (6.4) / 6.4 (6.6) | 87.8 [78–98] / 92.0 [86–100] | 19.0 (25) / 21.4 (31) | 63 / 73 | 0.9 / 0.3 | 15.5 / 4.3 | 11 / 8 |
| typical | 5–7 | 5.7–6.3 (≤ 6.5) | 82–92 | 17.7–21.1 | 72–81 | 0 | 2–5 | 10–13 |
| slow3 (slow 3-y-o) | 3 / 4 | 7.0 (7.6) / 7.0 (7.8) | 101.5 [86–117] / 102.0 [86–121] | 30.5 / 33.5 (48) | 56 / 59 | 5.6 / 5.2 | 19.5 / 21.6 | 30 / 34 |
| rim (always taps the rim, judged on lift) | 3–7 | 5.8–6.3 | 83–91 | 18–22 | 62–81 | ≤ 1.3 | 2.5–12 | 9–12 |
| lag (aims where the drum was 0.3 s ago) | 3–7 | **identical to typical** (0 judgements changed) | | | | | | |
| lapse (stops 20–70 s at 25 % of rounds) | 3–7 | 7.1–7.4 (**8.2–8.7**) | 103–107 [83–144] | 28–33 (70–73) | 64–79 | ≤ 0.8 | 23–29 | 8–13 |
| tapper (random) | 3–7 | 6.5–6.7 (≤ 7.3) | 94–96 | 22–31 (≤ 51) | 13–20 | 64–84 | 91–93 | 0 |
| beam (taps the floes / stage) | 3–7 | 6.3–6.5 (≤ 7.0) | 91–95 | 21–28 | 18–23 | 50–77 | 82–89 | 0 |
| spammer (6 taps/s) | 3–7 | 4.5–5.6 (≤ 5.9) | 64–80 | 13–17 | 13–34 | 41–53 | 59–85 | 0 |
| swiper (strums, never aims) | 3–7 | 6.2–6.7 (≤ 7.2) | 89–97 | 19–31 (≤ 57) | 21–43 | 37–43 | 45–66 | 0 |
| drummer (wild beats) / stopper | 3–4 | 4.7–6.6 (≤ 7.0) | 67–95 | 14–23 | 65–75 | ≤ 0.6 | 7–14 | 10 |
| bot 0.5 / 0.8 / 1 | 3–7 | 3.4–5.4 (≤ 6.0) | 47–77 | 9–17 | 18–39 / 55–75 / 100 | ≤ 1.9 | 0–57 | 16–25 |
| absent | 3–7 | waits; idle nudges at 15.8, 33.8, 60.8, 90.8, 120.8 s (12 → 18 → 27 → 30 → 30), then main pauses | | | | | | |

- Toddler target 60–100 s: typical 3–4 ✔ (p90 98 / 100); slow3 ✘ mean 101–102, p90 117–121 → R1.
- 75 s limit: it is a "no new round after 75 s once ≥ 2 rounds" rule, so typical chapters end at 82–92 s (26 % of age-4
  chapters drop round 4). Session ≤ 8 min ✔ for every model except the lapse child (p90 8.2–8.7 — the child was away; R1 → 7.7–8.1).
- **0 stuck rounds**; rounds without a right note for > 60 s only in the lapse model (13–24, by construction).
- Gesture fairness: taps judged on the aimed drum 97.7–99.8 %, rim taps 99.5–99.6 %, clean swipes 99–100 %, sloppy swipes
  85–96 %, beats 99.3–99.8 %; unfair misses ≤ 0.9 / 100 rounds.
- Beat mode (age 4): typical ask → done 6.9 s (p90 9.8), nudge steps 9 %; stopper 55 % steps nudged, first nudge 4.1 s after the
  last beat; drummer 33 % of taps too fast / in the listen window (boom only), 0 over-counts.
- Content (`content_stats.js 100`): all rounds valid at every age × topic; 0 repeated sets in a chapter.

## 3. Floe physics (new probes in `hs_playtest.js`)
The asked drum's hit centre vs its rest spot (`padX`, `padBase + bcy`), all models, 50 525 asks:
- At the ask: mean 2.8–5.0 px, **p99 10–16 px = 0.10–0.19 × hit radius**, max 20 px; |dent| p99 0.87 (the enter landing still
  bobbing 0.25 s later — floating is the look).
- 2 s after the ask (when the child reaches): max p99 10–28 px; centre speed mean 16–83 px/s (p99 56–346 px/s for spammer /
  drummer who hit the floe themselves).
- Asked drum > 0.25 r off rest: **0.00–0.06 % of interactive frames**.
- **lag model** (finger goes where the drum was 0.3 s earlier): results identical to typical in every age (fairness 99.7–99.8 %).
**→ floes are calm enough; keep `dentOmega` 7 / `dentZeta` 0.22 / `floeTiltAmp` 0.03.**

## 4. Lanterns in the wind (`lantern_wind.js` holds one mood for a whole session; `hs_playtest.js` per chapter mood)
| mood | pure wind (no input) |swing| p50 / p99 / max rad | with play p99 / max | > 0.3 rad % | cap (0.45) hits / min | sway Hz | max ω (bottom px/s) |
|---|---|---|---|---|---|---|
| sunny | 0.042 / 0.078 / 0.10 | 0.19 / 0.40 | ≤ 0.09 | 0 | 0.39 / 0.55 | 1.6–2.0 (≤ 110) |
| **breezy** (wind 0.9 + gusts) | 0.078 / **0.191 / 0.242** | 0.26 / 0.449 (spammer) | typical 0.23–0.52, max 1.07 | **0 typical, 0.04 spammer** | 0.39 / 0.51 | 1.7–1.95 (≤ 109) |
| rain | 0.055 / 0.12 / 0.15 | 0.21 / 0.41 | ≤ 0.2 | 0 | 0.39 / 0.53 | ≤ 1.9 |
| rainbow | 0.042 / 0.077 / 0.10 | 0.19 / 0.37 | ≤ 0.1 | 0 | 0.39 / 0.54 | ≤ 1.8 |
The breezy wind alone stays ≤ 14° at ≈ 0.4 Hz (a 2.5 s sway); the cap is reached only by note kicks + soft presses of a
spammer. **Not frantic → no change** (`windSway` 0.035, `windSwayK` 2, `lanternSwingMax` 0.45 stay).

## 5. Weather
Per chapter mood, all models: particles mean 13–23 (sunny / breezy / rainbow), **rain mean 52, max 89 (cap 120; 0 frames at the
cap)**; rain drops max 48 (40 × screen-area scale on iPhone landscape); ambient splash rings mean 12.3 of cap 14 in rain (the
cap is what limits rings most of the time — fine), max 20 incl. the front landing-splash rings; wind 0–1.00; 0 NaN particles.

## 6. Voice flow (real page, fake TTS 300 ms + 75 ms × chars / 0.9, honours cancel like Safari)
- Age 4 colours / shapes (EN, VI, 4 min): prompts cut 7 / 19 — **all by the right line after a right touch**, never by praise /
  hint; 0 rounds with two praises, 1 round (VI) without one; **0 lines after the cymbal**; Lumi talks 58–60 % of the time, 14
  lines/min; silences > 8 s: 1 (EN) / 3 (VI), all at song → next round. The long song ask is dropped when the child taps
  first (by design), so in 1 of 2 sessions it was never heard; `songShort` dropped 4 / 5 (stale once the song starts).
- Beat chapter (typical listener): numbers heard 7 / 7 EN + VI, count words in order, 0 late counts. ("outOfOrder" in the
  JSON is a checker artifact: its window runs 1.5 s into the next step's counting.) Drummer: see R2.
- `hs_voicelog.js` (ages 3–7 × EN / VI, full sessions): 0 broken lines (no undefined / {param} / NaN), 0 EN words in VI; the
  only flags were "Hai!" / "Ba!" (correct Vietnamese without marks — checker fixed); praise repeats → R3.

## 7. Other findings
- **Project `CLAUDE.md` is stale**: it still describes "Lumi's Cloud Drums … apricot puppy … rainbow cloud land, morning →
  starry night" and "Started as a copy of monkey-camp-chimes"; it should describe the penguin ice band (floes, sunny → breezy →
  rain → rainbow) and the fork from puppy-cloud-drums.
- Every landing plays two sounds (`land` → 'poof', `splash` → 'splash'); 3–5 drums landing on enter = 6–10 sounds in ≈ 0.6 s.
  Worth an ear check (maybe drop 'poof' on the ice).

## 8. How to reproduce (all report-only; outputs in git-ignored `tests/sim/out/`)
```
node tests/sim/hs_playtest.js --n 20 --jobs 2 --tag base                       # all 17 models × ages 3–7
node tests/sim/hs_playtest.js --n 30 --ages 3,4,5,7 --models typical,slow3,lapse,bot0.8 --config '{"chapterTimeLimit":70}' --tag chapL70
node tests/sim/hs_playtest.js … --proto '{"chapterCap":95}' --tag chapP95       # predictive chapter end (R1 alternative)
node tests/sim/hs_playtest.js --n 40 --ages 4 --models typical,drummer,slow3,stopper,bot0.5,eager --config '{"beatListen":1.3}'
node tests/sim/lantern_wind.js --n 12 --model typical                          # lanterns, one mood per session
NODE_PATH=$(npm root -g) node tests/sim/hs_voiceflow.js --ages 4 --langs en,vi --minutes 3 --level 2 --variant drummer [--protectNumber 1] --tag drum
node tests/sim/beat_prompt_check.js drum drumP                                 # number phrase heard?
NODE_PATH=$(npm root -g) node tests/sim/hs_voicelog.js ; node tests/sim/hs_browser.js --sessions 2 [--vp iphone-landscape]
node tests/sim/content_stats.js 100
```
New in `tests/sim/`: models `rim`, `lag`, `lapse` (lib.js; `aimLag`, `rimK`, `pLapse`), proto `chapterCap`; hs_playtest floe /
lantern / weather probes + tables; `lantern_wind.js`; `beat_prompt_check.js`; hs_voiceflow `--level`, `--config`,
`--protectNumber`; hs_voicelog VI count-word false positive fixed.
