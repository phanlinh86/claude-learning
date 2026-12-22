# Suki's Cupcake Reef — high-speed playtest (2026-12-22)

Report-only playtest of `game/js/world.js` + `bot.js` as integrated in the first build. Nothing in `game/`, `app/` or
`docs/DESIGN.md` was edited; the proposed CONFIG changes are a JSON patch (`tests/sim/patches/playtest-2026-12-22.json`)
deep-merged into a copy of `SR.World.CONFIG` inside the sim's own vm.

## TL;DR

- **6,840 full rounds** (2 × 3,420: baseline + proposal), each up to 8 simulated minutes, plus 3 × 32-minute stability runs
  per difficulty, 405 magnet reachability searches, 4 + 2 oracle checks and about 8,000 A/B rounds. That is roughly 650
  simulated hours, run headless at about 1,500× real time.
- **Pacing is on target:** each level takes 64–74 s (target 45–90 s) on every difficulty. Level 5 (dawn of day 2) starts at
  about 340 s. The first cupcake comes at 2–4 s.
- **Fair:** a perfect oracle avoided every hit by a skill-1 bot (4 of 4 in the baseline, 2 of 2 with the patch). Every one was
  a pufferfish caught by the bot's own look-ahead, not by the track.
- **No exploits:** spamming, hopping forever or idling dies in 16–92 s (p50) and never reaches level 4. Steering well while
  hopping all the time (`botAlwaysJump`) still scores less than steering and hopping only when needed.
- **Stable:** no NaN or Infinity in 32 simulated minutes × 3 difficulties × 2 frame clocks. At most 35 objects and 3 pending
  events. The speed cap of 13 is reached on Hard after 20.6 min. Re-runs are bit-identical.
- **The magnet works:** every magnet could be reached. No pulled cake was ever lost during play (≈ 470,000 pulled cakes, 0 lost,
  0 fail-safe catches). A pull takes 0.6 s (p50) and 1.0 s at most. The magnet gives 31–43 % of the score for bots and adults,
  and 30–35 % for kids.
- **Issues** (none P0 or P1):
  - P2: the first magnet arrives at **4.8 s** on Easy, not the designed 8–12 s.
  - P2: kids lose most hearts at noon, sunset and night, mainly on logs. The Easy log-jump window (525 ms) is *narrower* than
    on Hard (560–575 ms).
  - P3: 2–5 % of pulled cakes fly through a coral tower on the way in.
  - P3: pufferfish are not covered by the "clean water after the magnet" rule.
  - P3: the skill-1 bot takes fewer magnets than the skill-0.5 bot.
- **Proposed patch:** 4 small CONFIG numbers (`hitZPad`, the log's collision height, `magnetSwirl`, `magnetLift`). With them
  a 5-year-old on Easy reaches day 2 in **43 % of runs, up from 30 %**. Bots, adults and exploiters are unchanged. A one-line
  code fix is suggested for the first magnet (not CONFIG).

## Method

| tool (`tests/sim/`) | what it does |
|---|---|
| `playtest.js` (extended) | 3 difficulties × 19 player groups × 60 seeds × ≤ 480 s, 2 worker processes; now also records magnets spawned/taken, pulled cakes grabbed/caught/lost, fail-safe catches, the biggest 1-s score gain, NaN, max objects, the time each level is reached, and what caused the death (last hit's kind × zone) |
| `players.js` (extended) | new models: **`kidSlow`** (a 5-year-old as briefed: reactions 0.9–1.2 s, 15 % of swipes not recognised, 10 % wrong way, jumps late on average with σ 0.2 s, 12 % of jumps 0.25–0.55 s too early); **`magChaser`** (a casual adult who goes for every magnet ≤ 3 s ahead in any lane, two swipes if needed, unless a tower is in the way); **`spamRandom`** (a random swipe about 3×/s plus a jump every frame). Existing: `kid` (5–6 y), `kid5`, `kid4`, `adult` (casual), `jumpSpam` (= the lazy "middle lane and keep hopping" player), `idleMid`, `idleSide`, `zigzag`, `zigJump`, `botAlwaysJump`, `botNeverJump`, bots at skill 0.3 / 0.5 / 0.7 / 0.9 / 1 |
| `magnet.js` (new) | per magnet: a **beam search over inputs** (6 actions every 0.1 s) for any way to take it with no bump until 1.5 s after it; a **landing check** (Suki put in its lane 1 u before it, then doing nothing for `magnetAfter` + 0.4 s); **pull geometry** every frame (pulled cake inside a tower/log box, speed, time to catch); cadence; `CODEFIX=1` tries the proposed spawn fix in the vm |
| `postmag.js` (new) | are hits more likely in the 2 s after a pickup? (per player model) |
| `stability.js` (new) | 32 simulated min per difficulty with the skill-1 bot (hearts refilled): NaN/∞ scan of the world and objects, array sizes, speed cap, hero bounds, determinism (re-run hash), a jittery 24–144 fps frame clock |
| `ab.js` (new) | A/B of the candidate patches on the kid / adult / bot groups (80–240 seeds) |
| `oracle.js`, `kidprobe.js`, `windows.js` | unchanged: fairness oracle on hits, kid hit forensics, jump-timing windows |

## 1. Survival, score, first cupcake (baseline, 60 seeds, cap 480 s)

| group | survival p10 / p50 / p90 (s) | score p10 / p50 / p90 | reach level 2 / 3 / 5 | 1st cake p50 | 1st hit p50 | hits tower / log / puffer (all runs) |
|---|---|---|---|---|---|---|
| easy · bot0.3 | 248 / 472 / 480 | 3117 / 7295 / 8057 | 100 / 100 / 73 % | 3.0 s | 44 s | 202 / 291 / 43 |
| easy · bot0.5 | 480 / 480 / 480 | 7703 / 8240 / 8816 | 100 / 100 / 100 % | 3.0 s | 140 s | 54 / 80 / 10 |
| easy · bot1 | 480 / 480 / 480 | 7335 / 7800 / 8492 | 100 / 100 / 100 % | 3.0 s | (98 % never) | 0 / 0 / 1 |
| easy · kid (5–6 y) | 250 / 480 / 480 | 2628 / 5755 / 6513 | 100 / 100 / 87 % | 3.9 s | 90 s | 183 / 185 / 110 |
| easy · kidSlow (5 y) | 170 / 247 / 474 | 1644 / 2385 / 5325 | 100 / 100 / 30 % | 3.9 s | 55 s | 218 / 223 / 84 |
| easy · adult | 480 / 480 / 480 | 6090 / 6560 / 7144 | 100 / 100 / 100 % | 3.3 s | 175 s | 46 / 38 / 14 |
| easy · magChaser | 480 / 480 / 480 | 6110 / 6655 / 7056 | 100 / 100 / 100 % | 4.0 s | 199 s | 44 / 40 / 9 |
| easy · spamRandom | 41 / 61 / 106 | 110 / 300 / 642 | 33 / 2 / 0 % | 4.0 s | 7 s | 370 / 10 / 1 |
| easy · jumpSpam (mid + hop) | 51 / 92 / 128 | 109 / 405 / 672 | 58 / 7 / 0 % | 4.8 s | 14 s | 373 / 26 / 0 |
| easy · idleMid | 51 / 83 / 111 | 245 / 610 / 1002 | 58 / 0 / 0 % | 4.4 s | 14 s | 347 / 48 / 0 |
| easy · botAlwaysJump | 475 / 480 / 480 | 5352 / 5905 / 6417 | 100 / 100 / 93 % | 3.1 s | 117 s | 0 / 403 / 3 |
| normal · bot0.3 | 103 / 137 / 253 | 1539 / 2520 / 4265 | 95 / 42 / 5 % | 2.5 s | 59 s | 99 / 144 / 5 |
| normal · bot0.5 | 204 / 480 / 480 | 4080 / 9180 / 9978 | 100 / 93 / 82 % | 2.5 s | 119 s | 62 / 102 / 10 |
| normal · bot1 | 480 / 480 / 480 | 8700 / 9275 / 9872 | 100 / 100 / 100 % | 2.5 s | (98 % never) | 0 / 0 / 1 |
| normal · kid | 105 / 131 / 195 | 1197 / 1635 / 2272 | 98 / 43 / 3 % | 3.0 s | 77 s | 118 / 105 / 13 |
| normal · kidSlow | 50 / 99 / 130 | 506 / 1045 / 1486 | 72 / 2 / 0 % | 2.9 s | 41 s | 145 / 65 / 0 |
| normal · adult | 480 / 480 / 480 | 6599 / 7320 / 8332 | 100 / 100 / 100 % | 2.5 s | 153 s | 83 / 49 / 11 |
| normal · magChaser | 480 / 480 / 480 | 6388 / 7365 / 8005 | 98 / 98 / 97 % | 3.0 s | 135 s | 71 / 50 / 14 |
| normal · spamRandom | 15 / 24 / 34 | 40 / 100 / 230 | 0 / 0 / 0 % | 3.9 s | 6 s | 180 / 0 / 0 |
| normal · botAlwaysJump | 104 / 191 / 477 | 1102 / 2110 / 5495 | 100 / 68 / 22 % | 2.5 s | 99 s | 0 / 249 / 0 |
| hard · bot0.5 | 246 / 480 / 480 | 4649 / 10350 / 11471 | 100 / 95 / 85 % | 2.1 s | 132 s | 92 / 109 / 12 |
| hard · bot1 | 480 / 480 / 480 | 8662 / 9520 / 10411 | 100 / 100 / 100 % | 2.1 s | (97 % never) | 0 / 0 / 2 |
| hard · kid | 95 / 128 / 192 | 1189 / 1655 / 2569 | 93 / 30 / 0 % | 2.6 s | 78 s | 144 / 61 / 14 |
| hard · adult | 392 / 480 / 480 | 6291 / 7580 / 8310 | 100 / 97 / 93 % | 2.4 s | 131 s | 84 / 85 / 3 |
| hard · magChaser | 388 / 480 / 480 | 5811 / 7765 / 8330 | 100 / 95 / 90 % | 2.4 s | 115 s | 68 / 79 / 17 |
| hard · jumpSpam | 17 / 26 / 48 | 59 / 130 / 381 | 0 / 0 / 0 % | 3.9 s | 9 s | 180 / 0 / 0 |

The full table for all 57 groups is in `tests/sim/results/baseline.json`; `node tests/sim/report.js baseline proposal` prints it.

## 2. Level pacing (target 45–90 s per level)

| difficulty | dawn | noon | sunset | night | dawn day 2 | level 2 / 3 / 4 / 5 reached at (bot1, p50) |
|---|---|---|---|---|---|---|
| easy | 72.0 s | 67.7 s | 64.0 s | 64.0 s | 71.7 s | 72 / 140 / 204 / 268 / 339 s |
| normal | 73.1 s | 68.8 s | 65.0 s | 65.0 s | 72.8 s | 73 / 142 / 207 / 272 / 345 s |
| hard | 73.5 s | 69.2 s | 65.5 s | 65.4 s | 73.3 s | 74 / 143 / 208 / 274 / 347 s |

Bumps (stumble slow-down) add ≤ 1 s for kids. Every level is in the 45–90 s window. Levels are a fixed distance, so the
length is the same for every player, and no change is proposed here.

## 3. What hits and kills players

Hits per level entered (tower / log / pufferfish), baseline:

| group | dawn | noon | sunset | night | deaths in level 1 / 2 / 3 / 4 |
|---|---|---|---|---|---|
| easy · kid | 0.38 (0.38 / 0 / 0) | 1.02 (0.43 / 0.58 / 0) | 1.70 (0.43 / 0.63 / 0.63) | 1.76 (0.40 / 0.81 / 0.55) | 0 / 0 / 3 / 10 % |
| easy · kid5 | 0.68 | 1.78 (0.75 / 1.03 / 0) | 2.48 (0.44 / 1.22 / 0.81) | 2.38 (0.50 / 1.36 / 0.52) | 0 / 2 / 15 / 36 % |
| easy · kidSlow | 0.95 | 1.92 (0.83 / 1.08 / 0) | 2.70 (0.68 / 1.22 / 0.80) | 2.91 (0.77 / 1.51 / 0.63) | 0 / 0 / 28 / 58 % |
| easy · adult | 0.18 | 0.08 | 0.32 | 0.40 | 0 / 0 / 0 / 0 % |
| normal · kid | 0.52 | 2.25 (0.92 / 1.34 / 0) | 2.31 | 1.50 | 2 / 56 / 85 / 50 % |
| normal · bot0.5 | 0.20 | 0.58 | 0.59 | 0.77 | 0 / 7 / 5 / 8 % |
| hard · adult | 0.28 | 0.52 | 0.45 | 0.42 | 0 / 3 / 2 / 2 % |

Game-over cause (the last hit's obstacle kind × time of day), counted over 60 runs:

| group | top causes |
|---|---|
| easy · kidSlow (54 game overs) | log@night 16, tower@sunset 9, log@sunset 6, puffer@sunset 5, tower@night 5, puffer@night 4 |
| easy · kid5 (49) | log@sunset 10, log@night 9, puffer@night 9, log@noon 7, tower@noon 6 |
| easy · kid (15) | log@sunset 4, puffer@night 3, puffer@sunset 2, tower@sunset 2 |
| normal · kid (60) | log@noon 20, tower@noon 15, tower@sunset 10 |
| normal · adult (2) / hard · adult (10) | log@noon 3, tower@noon 3, log@sunset 2 (Hard) |
| exploiters (all) | tower@dawn and tower@noon: towers are what punish not looking |

Forensics (`kidprobe.js`, 150 runs each, Easy). In level 1 (towers only), `kid` gets 0.39 hits per run: 95 % of them are
attention lapses (it noticed the tower less than 0.45 s before). `kidSlow` gets 1.03 hits per run: 45 % are a swipe that was
not recognised and too slow to retry, and 37 % are lapses. In level 2 (noon, logs arrive), 30–40 % of kid hits are
**jump timing** (too early, too late, or landing on the log). Logs are the top killer for kids, as the last release also found.

**Jump windows** (`windows.js`): the log-clearing window is **525 ms on Easy against 540–575 ms on Normal/Hard**. At the
slower Easy speed Suki spends longer over the log during the same 0.8 s hop, so the easiest difficulty has the tightest
timing. Pufferfish windows are 270–340 ms on Easy.

**Easy level 1 for a 6-year-old** (`kid` model): 0.38 hits in 72 s, 0 deaths in level 1, 100 % reach noon, 87 % reach day 2.
The first cupcake comes at 3.9 s and the first hit at 90 s (p50). This is easy enough. The harsher 5-year-old (`kidSlow`) also
never dies in level 1 (0.95 hits against 6 hearts).

## 4. Unavoidable hits

| run | skill-1 bot hits | oracle verdict |
|---|---|---|
| baseline (180 rounds × 480 s) | 4 (all pufferfish: easy s31, normal s26, hard s15, hard s57) | **4 / 4 avoidable** (beam search, lead 2.5 s) |
| proposal | 2 (easy s31, hard s57) | **2 / 2 avoidable** |

Over 3 × 32 minutes, `stability.js` found 0 bumps for the skill-1 bot, up to the speed cap of 13 u/s. No track row is
unclearable. The skill-0.9 and skill-1 pufferfish hits come from the bot's own look-ahead (≈ 1 in 8 minutes).

## 5. Exploits

| strategy | best result | verdict |
|---|---|---|
| hop forever in the middle lane (`jumpSpam`) | Easy p50 92 s, 7 % reach sunset; Normal 31 s; Hard 26 s | no: towers end it |
| random swipes + constant hops (`spamRandom`) | Easy p50 61 s, Normal 24 s, Hard 16 s; score 80–300 | no |
| idle in a lane | 23–87 s | no |
| steer well + hop all the time (`botAlwaysJump`) | Easy 93 % to day 2 but score 5,905 vs 7,800 for bot1; Normal 22 % to day 2 | no: landing on logs costs hearts, and hopping skips cakes and magnets (47 % taken against 94 %) |
| always chase the magnet (`magChaser`) | same survival and score as `adult` (7,365 vs 7,320 Normal) | fair: the magnet pays for the extra swipes, no more |

The biggest score in 1 s is 100–110 points (a magnet pulling a whole row in, all difficulties). There are no other spikes:
no repeated pickups and no double counting.

## 6. The magnet

| | Easy | Normal | Hard |
|---|---|---|---|
| magnets checked by beam search (12 seeds × 240 s) | 136 | 136 | 135 |
| **unreachable** | **0** | **0** | 1 with beam 24, **reachable with beam 400**, so 0 |
| landing check: something hits a do-nothing Suki after the pickup | 7 / 134 | 12 / 135 | 17 / 134 |
| … of which inside `magnetAfter` (1.2 s) | 1 (pufferfish, 0.85 s) | 1 (pufferfish, 0.97 s) | 1 (tower, 1.08 s from 1 u ahead ≈ 1.2 s at the row's front edge) |
| first magnet reaches Suki (p10 / p50 / p90 play s) | **4.1 / 4.8 / 26** | 3.9 / 9.8 / 10.9 | 8.5 / 10.3 / 11.4 |
| play time between pickups (min / p50 / max) | 18.1 / 21.9 / 51 s | 17.8 / 21.3 / 48 s | 18.2 / 21.2 / 46 s |
| pulled cakes / time to catch p50 / p99 / max | 1,860 / 0.60 / 0.62 / 0.63 s | 1,931 / 0.58 / 0.63 / 1.0 s | 1,782 / 0.57 / 0.90 / 0.96 s |
| top speed of a pulled cake relative to Suki | 18.5 u/s | 19.9 u/s | 19.8 u/s |
| **pulled cake passes through a tower / log** | **4.9 %** (78 / 14) | 2.3 % (35 / 9) | 2.1 % (12 / 26) |

Per player model (60 seeds × 480 s):

| model | magnets taken (Easy / Normal / Hard) | share of score from pulled cakes (Easy) | pulled cakes lost in play |
|---|---|---|---|
| bot 0.3 … 0.7 | 99 / 95 / 92 % … 97 / 95 / 93 % | 39–43 % | 0 |
| bot 1 | 94 / 88 / 88 % | 39 % | 0 |
| adult | 75 / 70 / 67 % | 35 % | 0 |
| magChaser | 77 / 74 / 74 % | 36 % | 0 |
| kid / kid5 / kidSlow / kid4 | 57 / 56 / 52 / 55 % (Easy) | 31–35 % | 0 |
| jumpSpam / spamRandom | 11 / 17 % | 17–27 % | 0 |

- No pulled cake was lost during play across all 6,840 rounds (grabbed = caught + still flying when the round ended), and the
  2 s fail-safe never fired.
- Hits in the 2 s after a pickup are **not** more frequent than average for any model (`postmag.js`: `kidSlow` 1.46/min after
  a pickup against 1.95/min overall; `magChaser` Hard 0.46 against 0.37, within noise). So `magnetAfter` 1.2 s works.
- Two models were capped by the brief's own definitions, not by the game. `magChaser` gets only 74–77 %: about a quarter of
  magnets have a tower on the way. Kids get about 55 % because they only chase an adjacent lane about half the time.

## 7. Stability (`stability.js`, 32 simulated minutes, skill-1 bot, hearts refilled)

| | Easy | Normal | Hard |
|---|---|---|---|
| levels / loops | 28 / 7 | 27 / 6 | 27 / 6 |
| top speed | 10.2 u/s | 13.0 (cap) | 13.0 (cap reached at 20.6 min) |
| max objects / max pending events | 32 / 3 | 31 / 3 | 32 / 3 |
| bumps / NaN or ∞ / hero \|x\| max | 0 / 0 / 1.000 | 0 / 0 / 1.000 | 0 / 0 / 1.000 |
| deterministic re-run (state hash) | yes | yes | yes |
| jittery 24–144 fps clock | same distance to 0.1 u, 0 bumps, 0 NaN | same | same |

Across all 6,840 playtest rounds: 0 NaN, at most 35 objects. The same holds with the patch applied.

## 8. Issues by severity

| sev | issue | evidence | fix |
|---|---|---|---|
| P2 | **First magnet arrives at 4.8 s on Easy** (DESIGN/MECHANICS promise 8–12 s; Normal p10 is 3.9 s). `_magnetSpawn` plans the arrival with the *current* speed, which at the start is still 45 % of the target, so the magnet is spawned at once ≈ 25 u ahead and reaches Suki long before `_magNext`. | `magnet.js`: Easy first arrival p50 4.78 s | **code** (not CONFIG), `world.js` `_magnetSpawn`: `var v = M.max(this.speed, this._targetSpeed(), 1)`. Checked in the vm (`CODEFIX=1`): first arrival p50 **10.3 / 10.5 / 10.5 s** (Easy / Normal / Hard), p10 7.5–8.4 s |
| P2 | **Kids lose their hearts on logs**, and Easy has the *narrowest* log window (525 ms against 560–575 ms on Hard) | §3; logs are the #1 game-over cause for kid models on Easy | CONFIG patch below (hit box), plus the cue ideas left open by the last QA (a log cue under cake arcs) |
| P3 | 2–5 % of pulled cakes fly through a coral tower (and 0.5 % through a log) on their way in | `magnet.js` pull geometry | CONFIG patch below (`magnetSwirl`, `magnetLift`) halves it; the rest (a cake behind a tower in its own lane) would need steering around towers in code |
| P3 | Pufferfish are not covered by the "no obstacle for speed·`magnetAfter` after the magnet" rule (`_magnetSafe` only keeps pufferfish rows ±4 u away, a hard-coded value) | landing check: 2 do-nothing hits at 0.85–0.97 s (one each on Easy and Normal) | code: use `M.max(4, after)` ahead of the magnet for `ball` rows. Low priority: post-pickup hit rates are not raised |
| P3 | The skill-1 bot (title demo) takes fewer magnets (88 %) than skill 0.5 (95 %) and scores less on Normal/Hard. Its longer look-ahead sees far towers ("leave soon" +25), and the `danger = c >= 25` gate then vetoes the magnet's lane | §6 | bot: gate on `c >= 40` or on near dangers only |
| P3 | Project `CLAUDE.md` still describes the fork ("Suki's Dino Cake Dash", fox, visibility twist, `fox-dino-run` paths) | file header | docs (integrator) |

## 9. Proposed CONFIG patch (`tests/sim/patches/playtest-2026-12-22.json`)

```json
{
  "hitZPad": 0.15,
  "kinds": { "blocks": { "h": 0.36 } },
  "magnetSwirl": 1.5,
  "magnetLift": 2.2
}
```

| key | old → new | why |
|---|---|---|
| `hitZPad` | 0.2 → **0.15** | A little more forgiving in depth for every obstacle: a late sidestep or jump that only clips a corner no longer costs a heart. Log window 525 → 540 ms on Easy, pufferfish windows +20–40 ms. It cannot be exploited: bot0.5 and adults change by less than 0.05 hits per level |
| `kinds.blocks.h` | 0.42 → **0.36** | The barnacle log's *collision* top sits 0.06 u below the art. A hop that is a bit early or late skims the barnacles instead of bumping. Log window 525 → 560 ms on Easy (the inversion against Hard shrinks). This is common kid-friendly forgiveness; the art stays the same |
| `magnetSwirl` | 3 → **1.5** u/s | A smaller sideways swing outward, so side-lane cakes cross fewer towers. Pulled cakes through an obstacle: Easy 4.9 → 2.2 %, Normal 2.3 → 0.9 %, Hard 2.1 → 0.7 %, logs → 0. The paths still curve (swirl 0 would look like straight lines, so it was rejected) |
| `magnetLift` | 1.2 → **2.2** u/s | A higher arc in, over logs and the bases of towers. Time to catch unchanged (p50 0.60 / 0.59 / 0.58 s), score unchanged (identical in the A/B: the pull is visual) |

Rejected candidates (A/B with 80–240 seeds, `ab.js`):
- noon `gapK` 1.15 → 1.25 / 1.3: within noise for kids (Easy noon 2.09 → 2.05 / 2.11). Hits come from attention and timing,
  not from how dense the track is.
- `jumpBuffer` 0.15 → 0.25: within noise (2.09 → 2.02).
- a thinner log `d` 0.18 → 0.14: within noise.

### Before / after (same 60 seeds, 480 s cap, full re-simulation)

| group | survival p50 | reach level 3 | reach level 5 (day 2) | noon hits | night hits |
|---|---|---|---|---|---|
| easy · kidSlow (5 y) | 247 s → **258 s** | 100 → 100 % | **30 → 43 %** | 1.92 → **1.60** | 2.91 → **2.60** |
| easy · kid4 | 243 s → **247 s** | 92 → 92 % | 33 → **35 %** | 2.25 → 2.23 | 2.62 → 2.64 |
| easy · kid (5–6 y) | 480 → 480 s | 100 → 100 % | 87 → **92 %** | 1.02 → **0.80** | 1.76 → 1.78 |
| easy · kid5 | 336 s → **365 s** | 98 → **100 %** | 53 → **58 %** | 1.78 → 1.70 | 2.38 → 2.31 |
| normal · kid | 131 s → **163 s** | 43 → **55 %** | 3 → 8 % | 2.25 → **2.02** | 1.50 → 1.70 |
| normal · adult | 480 → 480 s | 100 → 100 % | 100 → 100 % | 0.33 → 0.32 | 0.43 → 0.37 |
| hard · adult | 480 → 480 s | 97 → 97 % | 93 → 93 % | 0.52 → 0.50 | 0.42 → 0.44 |
| normal · bot0.5 | 480 → 480 s | 93 → 97 % | 82 → 90 % | 0.58 → 0.45 | 0.77 → 0.76 |
| hard · bot1 | 480 → 480 s | 100 → 100 % | 100 → 100 % | 0 → 0 | 0.02 → 0 |
| easy · jumpSpam | 92 → 92 s | 7 → 7 % | 0 → 0 % | 3.03 → 3.03 | – |
| easy · spamRandom | 61 → 62 s | 2 → 2 % | 0 → 0 % | 2.60 → 2.62 | – |
| normal · botAlwaysJump | 191 → 200 s | 68 → 73 % | 22 → 32 % | 1.77 → 1.63 | 1.57 → 1.26 |

Larger-sample check (`ab.js`, 240 seeds, cap 360 s, Easy). Reach level 5: `kidSlow` 25.4 → 29.6 % with either change alone;
`kid5` 55.4 → 61.3 % with `logLow`; `kid4` 33.8 → 38.3 % with `hitZ15`. With the patch: still 0 unavoidable hits (2/2
avoidable), still no exploit (spam/idle unchanged; `botAlwaysJump` gains a little but stays far below playing normally), still
stable (32-min runs: 0 NaN, 0 bumps, deterministic), and pacing is unchanged (levels are a fixed distance).

## Reproduce

```
node tests/sim/playtest.js --seeds 60 --maxT 480 --jobs 2 --out baseline            # ≈ 4–9 min
node tests/sim/playtest.js --seeds 60 --maxT 480 --jobs 2 --out proposal --patch tests/sim/patches/playtest-2026-12-22.json
node tests/sim/report.js baseline proposal                                            # the tables
node tests/sim/oracle.js tests/sim/results/baseline.json                              # unavoidable-hit check
BEAM=24 node tests/sim/magnet.js 12 240                                               # magnet reachability + landing + pull geometry
NOREACH=1 [CODEFIX=1] node tests/sim/magnet.js 30 60 [patch.json]                      # pull geometry / first-magnet fix only
node tests/sim/postmag.js 60;  node tests/sim/stability.js 32 [patch.json]
KIDS=1 node tests/sim/ab.js 240 base,hitZ15,logLow,final;  node tests/sim/windows.js [patch.json]
node tests/sim/kidprobe.js kidSlow easy 150 2
```
Raw results: `tests/sim/results/` (`baseline.json`, `proposal.json`, `*.oracle.json`, `magnet-reach.log`, `kidprobe.log`,
`stability*.json`, `windows*.json`).
