# Playtest report: Mika's Garden Rocket (2027-01-02, high-speed playtester)

This report only measures. No `game/` file was edited. Everything below was run with the real `rng / content / world / bot` code
(and `voice.js` for speech) through the public input API. Proposed code changes were tried **in memory only** (`BC_PATCH`).

## How to re-run
```
node tests/sim/hs_playtest.js --n 60 --full --models bot0.6,bot0.85,bot1,botT0.85,typical,slow3,tapper,spammer,offc --jobs 2 --tag base
node tests/sim/hs_flowers.js --rounds 150 --live 40                       # NEW: flower boxes, petal hit areas, petal-tapping child
BC_PATCH=tests/sim/patches/flower_visbox.json node tests/sim/hs_flowers.js --config '{"visK":0.82,"visPad":6,"hitK":0.75}'
BC_PATCH=tests/sim/patches/flower_visbox.json node tests/sim/hs_playtest.js --full --n 60 --ages 3,4,5 --models typical,offc,slow3,tapper,spammer,botT0.85 --config '{"visK":0.82,"visPad":6,"hitK":0.75}' --tag fix
node tests/sim/hs_pacing.js --n 30 --ages 3,4,5 --models typical,slow3,bot0.85
NODE_PATH=$(npm root -g) node tests/sim/hs_browser.js --sessions 1 --speed 8 --vp ipad-landscape   (also iphone-portrait / iphone-landscape at speed 10)
```
Sim changes: `lib.js` adds the **`offc`** child ("taps high or off-centre": half of its presses land on an outer petal, 0.55–1.0 of
the petal ellipse, and half land high on the thing). `hs_playtest.js --full` lifts the 40-session cap for bots, the tapper and the spammer.
`hs_browser.js` now samples the rain, splash and total particle counts for each season. `hs_flowers.js` is new.
`tests/sim/patches/flower_visbox.json` holds the proposed code change.

## 1. Pacing: 2700 headless sessions (60 per model × age, 4 device shapes + wide, EN/VI)
| model | age | session min mean (p90, max) | chapter s mean [p10–p90] | 3/2/1★ % | hint rounds % (assist %) | soft presses / round |
|---|---|---|---|---|---|---|
| typical | 3 | 6.5 (6.8, 7.2) | 93 [84–104] | 53/27/20 | 20.6 (0.1) | 0.09 |
| typical | 4 | 6.3 (6.6, 6.9) | 91 [81–101] | 67/23/10 | 10.2 (0.0) | 0.06 |
| typical | 5–7 | 6.1–6.3 | 88–92 | 70–80 ★3 | 4–7 | 0.03 |
| slow3 | 3 | 7.0 (7.5, 8.2) | 101 [85–121] | 37/28/35 | 36.7 (2.5) | 0.13 |
| slow3 | 4 | 7.0 (7.9, 8.4) | 102 [85–121] | 36/28/36 | 36.7 (3.3) | 0.16 |
| **offc** | 3 | 6.6 (7.0, 7.5) | 95 [82–109] | 51/31/18 | 22.8 (**3.8**) | **0.69** |
| **offc** | 4 | 6.5 (6.9, 7.2) | 94 [83–105] | 65/25/10 | 14.1 (**2.1**) | **0.63** |
| tapper | 3–7 | 6.3–6.8 | 91–99 | 7–18 ★3 | 77–90 (64–81) | 12–14 |
| spammer | 3–7 | 5.8–6.3 | 84–91 | 11–23 ★3 | 50–75 (23–50) | 42–47 |
| bot0.6 / 0.85 / 1.0 | 3–7 | 5.8–6.2 | 83–89 | 30–35 / 68–71 / 100 ★3 | 35–40 / 6–9 / 0 | 0 |
| botT0.85 | 3–7 | 5.9–6.3 | 84–91 | 68–72 ★3 | 7–8 | 0 |

- **0 failed, 0 NaN, 0 stuck states, 0 off screen, 0 bad flights (all 1.2–2.4 s, dock error 0 px), 0 "2 misses without a hint".**
  Only one round took > 120 s (121 s). It was slow3 playing at age 5, which is outside that model's range.
- **Toddler chapter target (60–100 s)**: the typical 3–4-year-old averages 91–93 s, in target; its p90 is 101–104 s, just above.
  slow3 averages 101 s (p90 121 s). **Session ≤ 8 min**: typical p90 ≤ 6.9 min. slow3 age 3 has mean 7.0 and p90 7.5, but one
  session hit 8.2 min. The time cuts (`chapterTimeLimit` 75) already end most toddler chapters after 3 rounds (cut 95–100 %). No change is needed.
- Speech (`hs_pacing`, fake synth): countdown never dropped for children (bots: 1.2–1.6 % stale), "go!" at launch 95–100 %, name line
  spoken 98–100 %, prompt wait p90 ≤ 1.1 s, count lines 100 %, busy 54–70 %, max queue 1–3. OK.
- Content: `content_stats` → all rounds valid. Initial-letter objs are filtered correctly (age 6, 2×400 rounds): EN
  flower/umbrella/ball/can with no boot; VI flower/ball/boot with no umbrella and no watering can. `content_repeat` is the same as in the city game.

## 2. Giant flowers: placement + hit areas (`hs_flowers.js`, 150 rounds per device × age)
The visual head is `IsleArt.isleBox`: ±0.82·S across and −0.52·S…+0.45·S tall, plus the thing on top. The world still places
flowers with the OLD footprint, `isleFoot`, which is only ±0.5·S wide.

| check | base (today) |
|---|---|
| two flowers of one flight: visual boxes overlap | 7–25 % of pairs, median 12–42 px, max 102 px (iphoneP age 4) |
| flower over an earlier stone / the waiting rocket | 2–16 % / 16–67 flowers per 300–376 flights |
| flower past the safe screen edge | up to 262 of 338 flights (iphoneP age 4), by 1–19 px |
| flower over the home / pad column (landscape) | 23–119 flowers, by ≤ 16 px |
| flower over the lantern vine (portrait) | 56–145 flowers |
| flower over the bubble band / HUD | **0** |
| point on A's visible petal that registers as **B** | **0.00–0.03 %** of petal area; live `offc` child: **0 of 7047** presses |
| point on A's visible petal that registers as **nothing** | **22–30 %** of the head (outer petals: hitR = 0.51·S + 14 is smaller than the 0.78·S petals); live `offc`: **16–18 %** of presses |

**Answer: a tap on flower A's petal never counts as flower B.** The nearest-hit-circle rule and the hit-circle gap prevent it.
Two things are wrong, though. (a) About a quarter of each flower's petals are **dead**: a child who taps a petal gets nothing, and
those soft presses add up to hints and an *assisted* round (at most 2★). For `offc` age 3 that is 3.8 % assisted rounds vs 0.1 % for typical.
(b) Petals are clipped at the screen edge and drawn over the home column, the lantern vine, stones and the waiting rocket, because
placement checks the S-wide footprint and not the 1.64·S-wide flower.

## 3. Proposed changes (re-simulated)
1. **`CONFIG.hitK` 0.6 → 0.75** (hitR 0.51·S + 14 → 0.64·S + 14; the phone floor `hitPhone` 92 is unchanged).
2. **New `CONFIG.visK: 0.82, visPad: 6`** plus a code change in `isleCandidates` / `isleHomes` (exact text in
   `tests/sim/patches/flower_visbox.json`). Each candidate also builds the visual box `bv = {x − visK·S, y − itemH, w 2·visK·S, h as the foot}`
   and must keep `bv` ≥ visPad inside the safe edges and the home column, and ≥ visPad away from the keep boxes, the vine, the platform
   and the obstacles (stones and rocket). The old S-wide foot rules stay as they are. Pair spacing still uses the hit circles (`sep`).

| metric | base | fix (1 + 2) |
|---|---|---|
| petal area → nothing | 22–30 % | **4–8 %** |
| live `offc` presses → nothing | 16–18 % | **3–5 %** |
| petal → other flower | ≤ 0.03 % | ≤ 0.06 % (live: 0 / 6350) |
| off edge / home column / vine / waiting rocket | up to 262 / 119 / 145 / 67 | **0 / 0 / 0 / 0** |
| pair overlap (petal tips interleave, drawn back-to-front) | 7–25 %, max 102 px | 2–24 %, max 60 px (one 124 px case on ipadP age 7) |
| S (iphoneP / iphoneL / ipadP / ipadL, age 4) | 218 / 184 / 142 / 172 | 188 / 184 / 140 / 154 (hit circle still grows: hitR 116→134, 108→131, 86→103, 102→112) |
| relaxed flights (ipadP age 6–7) | 0–2 / 376 | 30 / 376 (relax level 1) |
| `offc` age 3 / 4: soft per round · assisted rounds | 0.69 · 3.8 % / 0.63 · 2.1 % | **0.21 · 1.0 % / 0.15 · 0.1 %** |
| typical age 3 session · chapter · 3★ | 6.5 min · 93 s · 53 % | 6.4 min · 93 s · 54 % |
| slow3 age 3 session p90 / max | 7.5 / 8.2 min | 7.4 / 7.8 min |
| stuck / NaN / off / bad flights (1080 sessions) | 0 | 0 |

If only a config change is wanted, use **`hitK` 0.6 → 0.75** alone. It cuts the dead zone to 4–9 % and S barely changes, but
the edge and vine clipping stay. The unit tests that pin `hitR` or the home rules may need new numbers.

## 4. In-browser high-speed run (`hs_browser.js`, speed 8–10, 9 sessions, ages 3–7, iPad landscape + iPhone portrait/landscape)
- **0 console / page errors**. 9/9 sessions finished in 344–373 s of game time, with chapters of 77–95 s.
- Rain stays inside its caps: **rain ≤ 60** (iPhone 60, iPad 44, area-scaled), **splash ≤ 16**, **capped particles ≤ 120**
  (it reached 120 during wipes), sweep +60. Rain by season: spring strength ≤ 0.35 and raining 30–45 % of the time; summer ≤ 0.29
  and 9–28 %; autumn 0.54 and 100 %.
- Minor: the autumn drizzle carries **≈ 3–5 s into the winter chapter** (winter samples show up to 59 streaks, strength 0.5, 5–16 % of
  winter samples). This comes from the 2.5 s season crossfade plus streaks already in the air. Optional fix: have winter cut the rain target fast
  (e.g. `_rainTarget` × (1 − ramp[3])²).
- `slowFrames ≈ frames` is an artefact of headless Chromium at ×8–10 speed on 2 shared cores. It does not reflect device performance.
