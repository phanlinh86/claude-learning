# Miu's Kitchen Band — high-speed playtest report (2026-12-12)

Role: high-speed playtester, REPORT-ONLY for game code (nothing in `game/js` was edited). Every proposed change was
re-simulated with an override (`--config` = a `KB.CONFIG` key, `--proto` = a sim-only prototype in `tests/sim/lib.js`,
`--variant` = a sim-only patch of the i18n layer in the page) and is shown with before / after numbers.

## 1. What was run

| run | where | sessions | notes |
|---|---|---|---|
| `hs_playtest.js --n 60` (base) | node, 1/30 s frames, 5 viewports, EN/VI | **4 280** | 17 child models × ages 3–7 (typical, slow3, swipey, perfect, tapper, swiper, spammer, beam, drummer, stopper, rim, lag, lapse, bot0.5/0.8/1, absent) |
| `hs_playtest.js` young / beat comparisons | node | 800 + 800 + 500 × 3 | ages 3–4 (typical, slow3, spammer, swiper) and age 4 beat mode (typical, slow3, drummer, bot0.8, stopper) |
| `hs_playtest.js --n 40` all recommendations | node | **2 860** | regression check of the full recommended set |
| `hs_pacing.js` (new) × 6 configs | node | 6 × 800 | rounds per chapter, chapter / session tails, real prompt lengths, surprise-vs-prompt overlap, hint spacing, motion extremes |
| `content_stats.js 150` | node | 14 400 rounds | 0 invalid rounds |
| `hs_browser_vp.js --speed 16` | real page, Playwright, 4 viewports (iPhone P/L, iPad P/L) | **80** (+ 12 at skill 0.5) | bot 0.8, autorestart; voice log, errors, session / chapter time, weather particles (new probe) |
| `hs_voicelog.js --speed 16` | real page | 10 (ages 3–7 × EN/VI) | every line Miu is asked to say |
| `hs_voiceflow.js` (real time, fake iOS TTS) | real page, in-page 4-year-old | 9 runs, ≈ 60 game-minutes | normal, beat chapter, wild drummer, + 4 override runs |

All raw output: `tests/sim/out/` (git-ignored). Sim edits: see §6.

## 2. Verdict for a 4-year-old

The game is **healthy and fun-paced**. Over ≈ 7 600 headless sessions and ≈ 100 browser sessions: **0 failed sessions, 0 NaN,
0 stuck states, 0 rounds > 120 s, 0 pots off screen, 0 land-without-splash, 0 weather faults, 0 console errors (besides the
expected Chromium AudioContext autoplay warning), 0 broken lines (`{}` / undefined / NaN), 0 English words in Vietnamese
lines, 0 hints < 6 s apart, every "2 misses in a row" got a hint.** No fail state is reachable: stars only drop to 1★, the
beat steps cannot be wrong, and a child who never touches gets idle nudges at 16 → 34 → 61 → 91 → 121 s (12 s, × 1.5 backoff,
cap 30 s) and an auto-pause after the 5th.

| model (age 4 unless noted) | session min mean (p90) | chapter s mean [p10–p90] | round s | 3★ / 2★ / 1★ % | assist rounds % |
|---|---|---|---|---|---|
| typical 3 | 5.9 (6.2) | 85 [77–93] | 18.8 | 66 / 23 / 11 | 1.0 |
| **typical 4** | **6.0 (6.3)** | **87 [78–94]** | 21.4 | 74 / 18 / 8 | 1.0 |
| typical 5 / 6 / 7 | 6.0 / 6.0 / 5.6 | 87 / 86 / 80 | 21.4 / 21.7 / 17.9 | 69 / 77 / 81 (3★) | 0 |
| slow3 (age 3 / 4) | 6.7 (7.3) / 6.6 (7.0) | 97 [82–115] / 95 [81–111] | 30–34 | 55 / 24 / 20 | 6.6 / 6.3 |
| spammer (6 presses/s) | 5.4 (5.5) | 77 | 16.2 | 33 / 22 / 45 | 53 |
| swiper (never aims) | 6.2 (6.5) | 90 | 24.8 | 44 / 12 / 43 | 40 |
| tapper (random) | 6.1 (6.5) | 88 | 27.0 | 14 / 64 / 23 | 83 |
| lapse (stops 20–70 s at 25 % of rounds), age 5 | 7.2 (**8.2**) | 104 [80–139] | 32.9 | 73 / 20 / 7 | 0 |
| bot 0.8 (browser, 16 sessions / age) | 3.5 / 4.4 / 4.6 / 4.8 / 4.4 (ages 3–7) | 48 / 63 / 65 / 67 / 62 | – | – | – |

Headless and browser agree (bot 0.8: node 3.5 / 4.6 / 4.7 / 4.9 / 4.3 min vs browser 3.5 / 4.4 / 4.6 / 4.8 / 4.4 min).
Session ≤ 8 min holds for every engaged model (worst: lapse p90 8.2 min at age 5 — fixed by R2 below).

Fun / pacing judgement (age 4): a round is ≈ 21 s (≈ 16 s of play + 5 s enter / song / out), 2–4 asks, every right tap gives a
BONG + lid clatter + flour puff + note → cookie light, and every round ends in the pot wave + frying pan — short, loud and
rewarding, which is exactly right for a 4-year-old. Hints are rare for a typical child (8 % of rounds) and frequent only for
random tappers (91 %), so the help scales with need. The weak spots are all **voice timing**, plus a long tail of chapters
for slow 3-year-olds: see §3.

## 3. Problems found (most important first) — each with an exact change and its re-simulated effect

### P1-1 Beat mode: a fast drummer cuts the NUMBER of the ask in Vietnamese ("Ba cái nhé!" not heard)
The beat prompt starts with its number, and `beatListen` 0.9 s makes the first beats boom without counting. But from the 2nd
step on, the ask comes `askGap 1 + cardOut 0.6 + cardOutTime 0.2 = 1.8 s` after the step's last beat, while the long
completion line ("Bốn! Hoan hô, đủ bốn cái rồi!" ≈ 2.6–2.8 s) is still playing. The prompt is therefore queued and starts
≈ 0.8 s late, so the world's listen window has already elapsed when the voice begins; a fast drummer completes n = 1–3 and
the completion line cuts the prompt before its number is heard (`beat_prompt_check.js`, wild drummer, real time):

| config | EN number heard | VI number heard |
|---|---|---|
| base (`beatListen` 0.9, `cardOut` 0.6) | 8 / 10 | **6 / 10** |
| `beatListen` 0.9 → 1.3 only | 10 / 10 | 5 / 11 (does not help VI: the prompt starts late) |
| **`beatListen` 0.9 → 1.3 + `cardOut` 0.6 → 1.3** | **9 / 9** | **9 / 10** (the one miss = chapter's first ask, queued behind the weather line → P2-1) |
| typical 4-year-old (base, beat chapter) | 7 / 7 | 9 / 9 |

Cost (headless, 500 sessions age 4): count chapter typical 85.5 → 90.3 s, session 6.0 → 6.1 min; typical ignored beats
unchanged (0.5 %); a hasty bot 0.8 has 4.7 → 14.2 % of its taps boom without counting (they still sound, never wrong).
**Change:** `CONFIG.beatListen: 0.9 → 1.3`, `CONFIG.cardOut: 0.6 → 1.3`.
Better long-term (code, main.js): start the world's listen window when the beat prompt actually STARTS speaking (e.g. on the
utterance's `onstart` call `world.beatListenFrom = world.time`), so a queued prompt is never cut regardless of line length.

### P1-2 Surprises pop in while Miu is still asking (ages ≤ 4), and their line is never heard in full
`surpriseYoungAt` 1.0 s puts the chick / robin / bubbles on screen 1 s after the first ask; the real prompt lasts
3.2–3.5 s (mean, p90 4.8 s; measured with `KB.I18N.ask` + the TTS model), so **100 %** of young surprises appear mid-question,
pulling the eye away exactly when the child should listen. Their spoken line waits for Miu (`sayWhenFree`) and is then cut
by the child's tap: **0 / 6** surprise lines heard in full (voiceflow a3 VI + a4 EN/VI).

| config | surprise appears during the prompt % (typical 3 / 4) | surprise tapped % (typical 4) | surprises / chapter (slow3 3 / 4) | surprise lines heard in full |
|---|---|---|---|---|
| base | 100 / 100 | 64.5 | 0.88 / 0.73 | 0 / 6 |
| `surpriseYoungAt` 1.0 → 4.2 | 9.6 / 14.8 | 65.2 | 0.88 / 0.73 | 2 / 4 |
| + `surpriseRounds` [1, 2] → [1] | 9.3 / 16.4 | – | **1.00 / 1.00** | – |

`surpriseRounds` [1] is needed because slow children often get chapters of only 2 rounds (warm-up + 1), so a round-2
surprise was skipped in 12–27 % of their chapters. Surprises stay through the song, so a later spawn costs no visibility
(tapped rate unchanged). **Change:** `CONFIG.surpriseYoungAt: 1.0 → 4.2`, `CONFIG.surpriseRounds: [1, 2] → [1]`.

### P2-1 The weather line of a chapter ("Vù vù! Ngoài trời có gió!") is cut by the first question
`level` speaks "Chương 2. Nồi hình khối" then queues the weather line (≈ 4.5–4.8 s together in VI), but the first ask comes at
`introTime` 2.5 + enter ≈ 1.3 s ≈ 3.8 s and interrupts it. Age 3 VI: weather lines heard in full **1 / 4** (2 cut, 1 dropped).
With `introTime` 3.5: **3 / 3** (a3 VI) and 3 / 3 (a4 EN). Cost: +1 s per chapter, +4 s per session (typical 4: 6.0 → 6.1 min).
The weather line is the only spoken link between the window outside and the play, so it is worth the second.
**Change:** `CONFIG.introTime: 2.5 → 3.5`.

### P2-2 Chapter length tail for slow 3-year-olds (p90 111–115 s, up to 160 s) and 50 % of typical age-4 chapters cut to 3 rounds
The chapter ends "after ≥ 2 rounds once it passed `chapterTimeLimit` 70 s", checked only at a round's end — a round that
starts at 65 s still runs to ≈ 100 s, while a fast chapter is cut at 3 rounds although a 4th would fit. Tested (`hs_pacing.js`,
800 sessions each):

| variant | typical 4: chapters with 4 rounds % | typical 4 chapter p90 s | slow3 4: chapters > 100 s % | slow3 3 / 4 chapter p90 s | slow3 session p90 min |
|---|---|---|---|---|---|
| base (`chapterTimeLimit` 70) | 49.8 | 94.0 | 34.5 | 112.2 / 112.9 | 7.24 / 7.29 |
| `chapterTimeLimit` 60 | **1.0** (too short) | 86.4 | 9.0 | 104.8 / 99.1 | 6.61 / 6.45 |
| predictive cap 90 s | 38.4 | 92.6 | 10.8 | 105.2 / 100.6 | 6.68 / 6.52 |
| **predictive cap 95 s** | **60.4** | 95.6 | **16.8** | **108.9 / 104.8** | **7.01 / 6.69** |

The predictive rule (`--proto '{"chapterCap":95}'`, see `tests/sim/lib.js`): after ≥ `chapterMinRounds` rounds, start another
round only if `time so far + this chapter's mean round length ≤ 95 s`. It gives fast children their 4th round more often
(+10 points) and trims slow chapters (> 100 s: 34.5 → 16.8 %). With all recommendations (2 860 sessions): lapse age 5 session
p90 8.2 → 8.0 min, slow3 chapter p90 114.7 → 108.3 s (age 3) and 110.8 → 104.5 s (age 4), typical unchanged (86–88 s).
**Change (code, world.js `_nextRound` + `_levelOver`):** replace `el > chapterTimeLimit` with
`el + (el - introTime) / round > CONFIG.chapterCap` and add `CONFIG.chapterCap: 95` (keep `chapterTimeLimit` as a hard
backstop, e.g. 110). If only a CONFIG change is wanted: keep 70 (60 cuts typical chapters too much).

### P2-3 Step openers ("Next one!", "One more!", "Thêm nữa nhé!") delay the goal word, so quick children tap before hearing it
In real-time voice flow only 43 % of asks were heard in full before the child's first tap (EN 10 / 23, VI 9 / 21); the VI
opener adds ≈ 1.2–1.4 s before the colour / shape. Sim variant `--variant nonext` (2nd+ asks without the opener; i18n layer):

| | EN prompts heard before touch | EN prompts cut | VI prompts heard before touch | VI prompts cut |
|---|---|---|---|---|
| base | 10 / 23 (43 %) | 12 / 24 | 9 / 21 (43 %) | 11 / 22 |
| no step opener | **14 / 24 (58 %)** | 9 / 25 | **14 / 20 (70 %)** | **5 / 22** |

**Change (code, main.js `askText`):** pass `next: false` (or `next: !e.first && e.step > 0 && curAge() >= 5`) — young
children need the goal word first; the step change is already shown by the new glow and the lantern.

### P3-1 Miu talks a lot (Miu speaks 71–77 % of play time, 18–24 lines per minute)
Mostly prompts + long praise lines ("Boong boong! Nồi màu tím nè! Hay quá!" ≈ 2.7 s). Not harmful (no silences > 8 s, no line
twice within 10 s except count words), but shorter praise after the 1st right note of a round would give the child more
quiet "my turn" time. Suggestion only (i18n): a short praise variant ("Boong!", "Đúng rồi!") for 2nd+ right notes.

### P3-2 Beat count words cut each other (only ≈ 45 % play ≥ 0.55 s)
At 0.35–0.8 s beat gaps "One!" is cut by "Two!" (fake TTS 0.63 s per word). The card dots and the final "Five! You beat it five
times!" always come through, and order is never wrong (0 out-of-order, 0 late counts), so this is cosmetic. Optional (main.js):
when a count word is still in its first 0.35 s, replace it only if the new number is the last one; otherwise just light the dot.

### P3-3 Minor
- One back-to-back identical line in 80 browser sessions (age 7 VI "Bé thông minh quá!" — the same text reached via two
  different keys, `great` and `praise`), so the "last 3 of the same key" rule does not catch it.
- `CLAUDE.md` of this game still describes the ice band (penguin, floes, `check_sea.js`); MECHANICS §8–9 still list the
  arctic animals / snow particles in the inherited sections. Docs only.
- Age 7 odd/even chapter is short (61 s, 12 s rounds) — fine for a 7-year-old, noted for balance.

## 4. Things measured and found fine (no change)

- **Hints**: 2 misses → hint; minimum spacing between miss hints 6.1–8.5 s (never < `hintCooldown` 6); typical rounds with a
  hint 8 % (age 4), slow3 24 %, random tapper 91 %; assist at 3 no-progress presses for ages ≤ 4 (slow3 6 % of rounds).
- **Stars**: typical 4: 74 / 18 / 8 % (3 / 2 / 1★); assisted rounds capped at 2★; beat rounds always 3★.
- **Idle backoff**: absent child → nudges at 15.8, 33.8, 60.8, 90.8, 120.8 s after the round start, then auto-pause.
  Beat mode partial count: `beatNudge` 4.1–4.4 s after the last beat (stopper model: 57 % of steps nudged, 13 % hinted).
- **A tap is not a drop / no false misses**: gesture fairness — taps judged on the aimed pot 97–100 %, clean swipes 96–100 %,
  sloppy swipes 90–94 % (unfair misses ≤ 1 per 100 rounds for typical); brushes, soft presses, frying-pan taps, Miu pokes and
  surprise taps are never misses.
- **Content**: 14 400 generated rounds, 0 invalid, exactly one matching pot per ask; never the same set twice in a chapter;
  a round never opens with the previous answer (0 %).
- **Weather / particles** (node + browser probe): particles mean 15–18 (sunny / breezy / rainbow) and 40–58 in the rain
  chapter, max 81 (cap 120, never reached); rain = 40 `pane` drops + ≤ 14 beads, **all drops flagged `pane`** (0 non-pane
  drops, 0 splash rings indoors); iPhone ≤ 50 pane particles, iPad ≤ 33. Max wind 1.00.
- **Lanterns (cookie lights)**: max |swing| 0.43–0.45 rad on the breezy day (cap 0.45), > 0.3 rad in < 0.6 % of frames, cap
  hits 0–0.03 / min, sway 0.5–0.6 Hz — a gentle draught, not a flapping string.
- **Pot / lid / shelf motion** (every frame, 800 sessions, `hs_pacing.js`): no NaN; shelf dent −0.30 … 1.00 (limits −0.5 / 1);
  squash 0.67 … 1.18 (0.66 / 1.3); |tilt| ≤ 0.324 rad (0.35); hop ≤ 29.9 px (30); lid lift ≤ 44.6 px = 0.181 × size (spec ≤ 0.20);
  flour puff `rip` 0 … 0.99. At the moment of an ask the asked pot is ≤ 3.6 px from rest (typical) / ≤ 19 px (spammer), never
  > 0.25 hit-radius away during play → it is a still, easy target.
- **Voice text**: 1 443 logged lines (ages 3–7, EN + VI): 0 bad tokens, 0 English in VI, ≈ 30 requested lines / min with the bot;
  beat count words always in order; one praise per round; nothing said after the frying-pan crash.

## 5. Recommended changes (summary)

| # | change | old → new | effect (before → after) |
|---|---|---|---|
| R1 | `CONFIG.beatListen` | 0.9 → **1.3** | with R1b: drummer hears the beat number EN 8/10 → 9/9, VI 6/10 → 9/10 |
| R1b | `CONFIG.cardOut` | 0.6 → **1.3** | next beat ask 1.8 → 2.5 s after the count (the completion line finishes first); count chapter +4.8 s |
| R2 | `CONFIG.surpriseYoungAt` | 1.0 → **4.2** | surprise during the question 100 % → 10–16 %; tapped 64.5 → 65.2 %; lines heard 0/6 → 2/4 |
| R3 | `CONFIG.surpriseRounds` | [1, 2] → **[1]** | surprises per chapter for slow3 0.88 / 0.73 → 1.00 / 1.00 |
| R4 | `CONFIG.introTime` | 2.5 → **3.5** | weather line heard 1/4 → 3/3 (VI age 3); +4 s per session |
| R5 | world.js chapter end: predictive cap (new `CONFIG.chapterCap` 95, `chapterTimeLimit` 70 → 110 as backstop) | – | typical 4 full chapters 49.8 → 60.4 %; slow3 chapters > 100 s 34.5 → 16.8 %; lapse p90 8.2 → 8.0 min |
| R6 | main.js `askText`: no "Next one!" opener for ages ≤ 4 | – | asks heard before the tap EN 43 → 58 %, VI 43 → 70 % |
| R7 (opt.) | main.js: beat listen window from the prompt's real start | – | removes the root cause of P1-1 |

Full regression with R1–R5 (`hs_playtest.js --n 40`, 2 860 sessions, all 17 models, ages 3–7): 0 failed / NaN / stuck / off
screen / weather faults; typical sessions 5.7–6.1 min (p90 ≤ 6.4); typical chapters 82–89 s; slow3 6.3 / 6.2 min.

Reproduce:
```
node tests/sim/hs_playtest.js --n 40 --tag rec_all --config '{"surpriseYoungAt":4.2,"surpriseRounds":[1],"beatListen":1.3,"cardOut":1.3,"introTime":3.5}' --proto '{"chapterCap":95}'
node tests/sim/hs_pacing.js --n 200 --tag rec --config '{"surpriseYoungAt":4.2,"surpriseRounds":[1]}' --proto '{"chapterCap":95}'
NODE_PATH=$(npm root -g) node tests/sim/hs_voiceflow.js --ages 4 --langs vi,en --minutes 3 --level 2 --variant drummer --config '{"beatListen":1.3,"cardOut":1.3}' --tag drum13c && node tests/sim/beat_prompt_check.js drum13c
NODE_PATH=$(npm root -g) node tests/sim/hs_voiceflow.js --ages 4 --langs en,vi --minutes 4 --variant nonext --tag nonext
```

## 6. Changes made to the sims (tests/sim only)
- `beat_prompt_check.js`, `hs_voiceflow.js` (`--protectNumber`): the beat-prompt regex still looked for "big drum" /
  "gõ trống to", so it matched **nothing** in the kitchen band (0 beat prompts checked) — now "big pot" / "gõ nồi to"
  (drum kept for forks).
- `hs_voicelog.js`, `hs_browser_vp.js`: the "English word in a Vietnamese line" detector now also catches pot / pots / cow /
  duck / pig / sheep / mouse / kitchen ("bong" deliberately not: VI "bong bóng" = bubble).
- `hs_voiceflow.js`: new `--variant nonext` (R6 prototype).
- `hs_browser_vp.js`: records session minutes, chapter seconds and weather particles per mood (pane / non-pane drops).
- New `hs_pacing.js`: rounds per chapter, chapter / session tails, real prompt lengths, surprise-during-prompt, hint spacing,
  motion extremes (dent, squash, tilt, hop, lid lift, lantern swing, rip).

Caveat: the voice-flow numbers come from real-time runs (≈ 3–4 game-minutes per language per variant) with a modelled iOS
voice (300 ms + 75 ms × chars / 0.9), so counts are small (10–25 prompts per run); the direction of every effect was
consistent across EN and VI.
