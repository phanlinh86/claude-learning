# High-speed playtest — Lulu's Toy Box Puzzle (2026-12-27)

Report only: nothing in `game/` was changed. New sim files: `tests/sim/hs_chest.js` (toy-chest pop-out sim with two new child
models) and `tests/sim/hs_browser_pt.js` (in-browser speed-mode runs to the done screen). Raw tables are in `tests/sim/out/`
(git-ignored): `hs_pt_base.md`, `chest_base.md`, `chest_v0..v3.md`.

**Volume:** ≈ 8 100 headless sessions. `hs_playtest --n 40`: 14 models × ages 3–7 = 2 380 sessions. `hs_chest` base: 8 models × 5 ages × 40 = 1 600.
Config variants v0–v2: 3 × 1 080, and v3: 900. All sessions play through the real `pointerDown/Move/Up` API, with drags along wobbly
finger paths at 60 Hz. Then 6 in-browser runs (Playwright, `?speed=4–8&bot=1&autostart=1&mute=1`) on iPhone portrait and landscape and iPad
portrait and landscape.

## Headline numbers (default CONFIG)

| child model | age | session min (p90) | chapter s mean [p10–p90] | rounds / chapter | round s (p90) | wrong drops / round | stars 3/2/1 % | rounds with a hint % | talk right % |
|---|---|---|---|---|---|---|---|---|---|
| typical | 3 | 6.0 (6.3) | 84.5 [74–95] | 2.9 | 22.4 (30.2) | 0.75 | 47/36/17 | 25 | 74–76 |
| **typical** | **4** | **5.9 (6.3)** | **84.2 [74–94]** | **2.9** | **21.7 (30.4)** | **0.39** | **69/24/7** | **15** | **86–91** |
| typical | 5 / 6 / 7 | 5.9 / 5.7 / 5.4 | 83.5 / 80.7 / 75.6 | 2.8 / 2.8 / 3.2 | 22.1 / 21.8 / 16.6 | 0.41 / 0.30 / 0.20 | 68–81 % 3★ | 8 / 5 / 4 | 92–97 |
| slow 3-year-old | 3 / 4 | 6.9 (7.7) / 6.9 (7.6) | 99.2 / 99.0 (p90 125 / 120) | 2.0 | 38.9 / 39.3 (p90 56) | 0.87 | 41–44 % 3★ | 40–44 | 51–63 |
| drops high | 3 / 4 | 6.1 / 6.0 | 85.8 / 85.2 | 2.9 | 23.3 / 22.6 | 0.64 / 0.48 | 53 / 61 % 3★ | 25 / 17 | 73–81 |
| tap-only | 3 / 4 | 6.3 / 6.1 | 88.7 / 87.1 | 2.6–2.7 | 26.8 | 0 | 100 % 3★ | 42 / 46 | 77–88 |
| random tapper | 3 / 4 | 6.3 / 6.2 | 89.5 / 87.5 | 2.8–2.9 | 24.2 / 25.4 | 0.24 / 0.30 | 78 / 74 % 3★ | 97–99 | 77–81 |
| spammer | 3 / 4 | 5.9 / 5.4 | 83.9 / 76.3 | 3.3–4 | 14.8 / 16.8 | 0 | 100 % 3★ | 76–77 | 80–87 |
| perfect | 3 / 4 | 5.0 / 5.6 | 70.1 / 78.3 | 4.0 / 3.75 | 12.1 / 15.3 | 0 | 100 % 3★ | 0 | 100 |
| bot 0.5 / 0.8 / 1.0 | 4 | 5.3 / 5.0 / 4.8 | 75.2 / 69.6 / 66.3 | 3.9–4 | 14.6 / 12.2 / 11.1 | 1.70 / 0.55 / 0 | 19 / 57 / 100 % 3★ | 46 / 12 / 0 | 55 / 84 / 100 |

**Safety checks, all models:** 0 failed sessions, 0 stuck rounds (> 120 s), 0 stuck states, 0 NaN, 0 standing pieces off
screen, 0 cases of 2 wrong drops in a row without a hint, 0 Talk auto-answers. Idle nudges for an absent child come at 15.8, 33.8,
60.8, 90.8, 120.8 and 150.8 s: gaps of 18, 27, 30 and 30 s, so ×1.5 up to 30 s ✓. Hint cooldown of 6 s respected ✓. First chapter at
age 4 (colours, 2 shadows): 73.6 % 3★, 0.31 wrong drops per round, bot 1.0 takes 54 s ✓ (easy).

**Toy-chest pop-out** (`hs_chest`, 1 600 sessions):

| metric | value |
|---|---|
| round start → first ask | 1.43–1.56 s mean. By row shape: 2 pieces 1.29 · 3 in 1 row 1.47 · 3–4 in 2 rows 1.30 · 4 in 1 row 1.65 · **5 in 1 row 1.81 (max 1.87)** |
| → first / last `pieceLand` | 0.92–0.95 s / 1.21–1.35 s |
| flight out of the chest | 0.61–0.63 s mean (max 0.71) |
| pop-out time per session | typical child 16.5 s (4.6 % of the session); fast bot 23 s (7.7 %) |
| landed piece → grabbable | 0.35 s mean (p90 0.53, max 0.87) |
| presses during the pop-out | popspam 25 632 presses (on flying pieces, the chest, the board, standing pieces) and landgrab 8 934 presses: **all → `early`** (Lulu → `lulu`). **0 flying pieces grabbed**, 0 held pieces during enter, 0 odd states |
| at the first ask | 0 pieces not standing (every piece `rest`, pop 1, air 0), **0 in the chest, 0 overlapping the chest**, 0 above the screen top |
| off the screen side while flying | **only age 3, size chapter: 21–54 frames per 40–60 sessions** (R1) |

**In-browser speed mode** (real page + `TB.Bot` 0.8, to the done screen; 0 console errors, 0 page errors; the only warning is
headless Chrome's "AudioContext was not allowed to start", which is expected without a user tap):

| viewport | age | speed | session s (world clock) | rounds | chapters s | first ask s mean (max) | talk | errors | bad piece frames |
|---|---|---|---|---|---|---|---|---|---|
| iPhone portrait 393×852 @3 | 4 | 6 | 314.7 | 16 | 59 / 75 / 85 / 66 | 1.32 (1.34) | RRRR | 0 | 0 |
| iPhone landscape 852×393 @3 (VI) | 4 | 6 | 315.5 | 16 | 60 / 74 / 86 / 67 | 1.63 (1.72) | RWRR | 0 | 0 |
| iPad portrait 820×1180 @2 | 4 | 8 | 301.3 | 15 | 59 / 74 / 72 / 68 | 1.51 (3.78*) | RRRR | 0 | 0 |
| iPad landscape 1180×820 @2 (VI) | 3 | 8 | 259.3 | 16 | 57 / 54 / 57 / 63 | 1.61 (3.81*) | RWWR | 0 | 0 |
| iPhone portrait @3 | 7 | 8 | 341.0 | 16 | 82 / 86 / 82 / 61 | 1.42 (1.49) | WRRR | 0 | 0 |
| iPad landscape @2 (VI) | 5 | 4 | 327.1 | 14 | 70 / 84 / 78 / 73 | 1.65 (1.81) | WRRR | 0 | 0 |

\* A test artefact, not a game bug: the session's first round started before the event hook was installed, so 3.8 s = intro
2.5 s + 1.3 s. `hs_browser_pt.js` now skips that round. Every run reached `sessionDone`, with the parade wave and the music box
(`bloomOpen`). `pieceLand` = the pieces of every round, `trainOut` = 1 per round.

## Game-designer view (a 4-year-old)

- **The pop-out is fun and fast enough.** The lid boings, then 2–4 pieces pop out, each with one spin, a squash, a 12 px bounce and
  a wobble. It takes 1.3–1.7 s at ages 3–4, the same rhythm every round. It plays ≈ 12 times per session (not 16, see R2), about
  16 s in all. This is short enough not to feel like waiting, and it is the one clearly "toy box" moment of each round. It is not
  too slow. If anything, the 5-piece single row at ages 5–7 (1.8 s) could be a little snappier (R6).
- **Pacing:** a typical 4-year-old plays an 84 s chapter (60–100 ✓) and a 6.0 min session (≤ 8 ✓). Each round is ≈ 22 s of play plus ≈ 8 s
  of watching or listening (pop-out 1.4 s + prompt ≈ 2.4 s + alive 2.4 s + page turn 1.65 s). That is a good rhythm of acting and
  then being rewarded.
- **Frustrations found:** the only thing a child may notice is that a press on a piece that has just landed does nothing for
  ≈ 0.35 s, which an eager child hits about 3× per round (R3). A tap-only child gets hints without ever dropping a wrong piece (R4).
  The big "size" piece briefly pokes off the right edge as it leaves the chest (R1). Nothing blocks progress: no fail state, no
  stuck round, the assist finishes every round for tap-only and slow children.

## Issues (ranked)

**R1 — the big size-topic piece pokes off the right screen edge as it leaves the chest (age 3, portrait; P2 visual).**
Evidence: in `hs_chest`, flying pieces off the side appear only at age 3 (21–54 frames per 40–60 sessions, every model). All of them
are in the size chapter, on iPhone portrait (size 181 px, mouth x 638 of 720) and iPad portrait (151 px, x 646). The upright box
is ≤ 7.2 px past the screen edge. With the spin, its bounding corner is ≤ 41 px past it (iPad portrait 36 px). In landscape the corner crosses the
notch-side safe inset by ≤ 26–29 px but stays on screen. Each time lasts about 0.1–0.2 s, at the start of the arc. **CONFIG cannot fix it** (tested: `popPop0 0.4` →
43 px, `popPop0 0.35 + popGrow 0.15` → 43 px, `popTurns 0.5` → 31 px). **Code fix (world.js `_launch`):** start the arc at
`x0 = Math.min(ln.mouth.x, L.W - L.ins.right - 0.71 * p.size * c.popPop0 - 2)`, or hold the spin (`rot`) at 0 until the piece is
0.5 × size left of the mouth. Re-check with `node tests/sim/hs_chest.js --ages 3 --models perfect`: the "off side" column
should be 0.

**R2 — chapters are 3 rounds for a typical child and 2 for a slow one. This is a deliberate deviation from the skill rule (75 s after ≥ 3 rounds); keep it.**
Evidence: with `chapterTimeLimit 65 / chapterMinRounds 2`, typical ages 3–6 play 2.8–2.9 rounds per chapter (11–12 pictures per
session), slow 3-year-old 2.0 (8 pictures), perfect 4.0, and 97–100 % of the typical child's chapters are cut. Re-simulated (`hs_chest`,
6 models × ages 3–5 × 60):

| config | typical age 4: session (p90) · chapter (p90) · rounds/ch | slow3 age 3 / 4: session (p90) · chapter (p90) | tap-only age 4 session (p90) |
|---|---|---|---|
| **65 / 2 (now)** | 6.0 (6.4) · 84.7 (94.3) · 2.92 | 7.0 (7.7) / 7.2 (7.9) · 100–103 (126–128) | 6.2 (6.7) |
| 75 / 3 (skill rule) | 6.6 (6.9) · 93.7 (105.3) · 3.27 | **9.6 (10.4) / 10.2 (11.3)** · 139–147 (169–178) ✗ | 7.1 (7.5) |
| 75 / 2 | 6.6 (6.9) · 93.5 (105.0) · 3.26 | 7.3 (8.0) / 7.6 (8.3) · 105–108 (128–134) | 6.9 (7.3) |

The skill rule breaks "session ≤ 8 min" for the slow child by 2–3 min, and 75 / 2 pushes the typical chapter p90 over 100 s for
+1.3 pictures. **Keep 65 / 2.** Do say in MECHANICS §6 / README that the game really plays ≈ 3 pictures per chapter for a typical
4-year-old, ≈ 2 for a slow one and 4 for a fast one, so nobody expects 16. The 16-spot toy parade fills in spread order, so 8–12 toys
still cover the strip.

**R3 — presses during the pop-out are silent no-ops (feel, low).** Evidence: `landgrab` (presses each piece the moment it
lands): 1 547–2 128 presses per 40 sessions, all `early`, ≈ 3.4 per round. A landed piece waits 0.35 s (p90 0.53, max 0.87) before
it can be grabbed. After the ask she grabs within 0.5–0.8 s, and nothing breaks. It only gives a `pat` sound. **Suggestion (code,
optional):** on an `early` press within the hit circle of a piece that already stands (`state 'rest'`), give it the idle wiggle
(`wiggleKick 0.12`) so the touch feels answered. Keep the "first ask after every piece stands" contract. Not a CONFIG item.

**R4 — a tap plus an empty-board press lights the "2-miss" hint (rules, low).** Evidence: tap-only (taps pieces, 15 % board
presses) gets 0.49–1.20 hints per round with 0 wrong drops (42–83 % of rounds). The random tapper gets 1.7–2.4 per round with ≈ 0.3 wrong drops. tapsmart
(only taps the asked piece) gets 0. Cause: `_hopHome` (a tap) does `_noProg++`, then a board `soft` press calls `_noProgress()`
→ `_noProg ≥ hintAfterMisses` → hint. The skill rule is "taps never light the 2-miss hint". **Suggestion (code):** keep a separate
miss counter for the hint (wrong, near, off-board and empty-board presses), and let taps count only towards the assist. The cooldown
already stops the hints from flooding. A hint for a confused tapper is not harmful, so this is low priority.

**R5 — slow 3-year-old chapters run long (pacing, info).** 99–103 s mean, p90 120–128 s, even with 2 rounds. The session is still
≤ 8 min (p90 7.6–7.9). The assist arms in 42–45 % of their rounds. It is their think time, not the game. No change.

**R6 — the 5-piece single row takes 1.8 s to its first ask (ages 5–7, polish).** See the CONFIG change below.

**R7 — stale docs (housekeeping).** The project `CLAUDE.md` still describes "Lulu's Cloud Puzzle" (balloon tug, bamboo, cloud lamb,
moods sunny → rainbow). The headers of `tests/sim/hs_browser.js`, `hs_browser_vp.js` and `extra_stats.js` still say "Cloud
Puzzle". `hs_browser_vp.js` does not pass `mute=1` (so it logs the AudioContext warning) and its 120 s per-session timeout is
too short when the machine is busy (a run at speed 6 got 4 fps and timed out at round 11). Use `hs_browser_pt.js --timeout 900`.

## Recommended CONFIG changes (exact) and re-sim

| key | now | proposed | why | re-sim (typical, `hs_chest --n 60`, ages 3–7) |
|---|---|---|---|---|
| `launchGap` | 0.18 | **0.15** (optional polish) | snappier pop-out for 4–5 pieces in a row, same feel for 2–3 | first ask: 3 in 1 row 1.47 → **1.41**, 4 in 1 row 1.65 → **1.56**, 5 in 1 row 1.81 (max 1.87) → **1.70 (max 1.73)**. Mean at age 4 1.44 → 1.39, age 6 1.49 → 1.43. Pop-out time per session 16.8 → 16.3 s. Chapters / sessions unchanged (age 4: 84.5 s, 6.0 min). 0 grabs during enter, 0 not standing / in chest / over chest / off top, 0 NaN |
| `chapterTimeLimit` / `chapterMinRounds` | 65 / 2 | **keep** | the skill rule (75 / 3) breaks session ≤ 8 min for a slow 3-year-old (9.6–10.2 min) | see R2 |
| `hintCooldown`, `idleTime` / `idleBackoff` / `idleMax`, `hintAfterMisses`, `assistAfterYoung` | 6, 12 / 1.5 / 30, 2, 3 | **keep** | all match the rules and the measured behaviour (idle 18 → 27 → 30 s, 0 missed 2-wrong hints) | — |

If `launchGap` changes: the unit test at `tests/unit/run.js:557` reads `CFG.launchGap`, but its label says "0.18 s apart", so
update the label. In MECHANICS §0 / §5, update "launchGap 0.18" and "ask ≤ 2.0 s / sim 1.4–1.5 s", which becomes 1.3–1.7 s.
R1, R3 and R4 need code changes (above). No CONFIG value fixes them.

## How to reproduce
```
node tests/sim/hs_playtest.js --n 40 --jobs 2 --tag pt_base                     # 14 models × ages 3–7
node tests/sim/hs_chest.js --n 40 --models typical,landgrab,popspam,high,tapper,bot0.8,slow3,perfect --tag base
node tests/sim/hs_chest.js --n 60 --ages 3,4,5 --models typical,slow3,high,taponly,perfect,landgrab --config '{"chapterTimeLimit":75,"chapterMinRounds":3}' --tag v1
node tests/sim/hs_chest.js --n 60 --models typical,landgrab,perfect --config '{"launchGap":0.15}' --tag v3
NODE_PATH=$(npm root -g) node tests/sim/hs_browser_pt.js --runs "iphone-portrait:4:6,iphone-landscape:4:6,ipad-portrait:4:8,ipad-landscape:3:8" --timeout 900
```
