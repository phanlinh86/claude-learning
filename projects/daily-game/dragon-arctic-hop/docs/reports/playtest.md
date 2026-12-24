# Ember's Aurora Hop — high-speed playtest (2026-12-24)

Report-only. Nothing under `game/` was edited; proposed changes were applied through `new EAH.World({ config })` in the sim.

**Tools** (all in `tests/sim/`):
- `hs.js` is the main sim. It records splashes by take-off kind, target kind, planet and day phase, plus the cause, the pacing, the glow share and the hearts economy. Run `node tests/sim/hs.js [--patch f.json] [--only easy,normal:adult] [--n N] [--cap s]`, then `node tests/sim/hs.js --summ before.json after.json [--detail]`.
- `diag.js` gives planet-1 splash causes for any child-model settings.
- `soak.js` re-creates the e2e soak headlessly.
- `patches/*.json` holds every variant tried. `patches/final.json` is the proposal.

**Volume:** about 3,900 headless rounds, each capped at 600 s (300–400 s in the screening runs):
- baseline: 1,500 rounds (`out/hs_before.json`)
- final patch: 900 rounds (`out/hs_final.json`, `out/hs_finalhard.json`)
- variant screening: about 1,500 rounds (A–E, K1–K6, M1–M7, X, Y)

## 1. Player models
| model | what it does |
|---|---|
| `bot0.3 … bot1` | `EAH.Bot` at that skill. Below skill 1 it only sees lit platforms. |
| `kid4` | Existing model. ±0.25 s jitter around the middle of the hop window, 12 % double taps, 7 % forgets 1–2 s, saves 35 % of the time with a 0.2–0.45 s reaction. Plans only with what is lit. |
| **`kid4slow`** | **The brief's 4-year-old.** ±0.30 s jitter with +0.05 s late bias, 10 % forgets 1–2.5 s, 15 % double taps, saves 40 % of the time with a **0.5–0.7 s** reaction. Plans only with what is lit. |
| `kid3` | A sloppier, younger child. ±0.40 s jitter, 15 % forgets up to 3 s, 20 % double taps, 0.6–0.8 s reaction. |
| `adult` | A casual adult. ±0.08 s jitter, remembers what is past the light half the time, saves 60 % of the time. |
| `spam15` / `spam30` / `rhythm60` | Taps every 0.15 s / 0.30 s / 0.60 s, blind. |
| `idle` | Taps once to start, then nothing. |

## 2. Baseline (current CONFIG)
Survival and score are median [p10–p90], 600 s cap.

"Cleared ≥1/2/4" is the share of runs that finished at least 1, 2 or 4 planets.

| difficulty: model | survival s | score | 1st point s | cleared ≥1/2/4 planets | splashes/min (planet 1/2/3/4) |
|---|---|---|---|---|---|
| easy: bot 0.3 | 600 | 1312 [1277–1352] | 2.5 | 100/100/100 % | 0.36 |
| easy: bot 0.5–1 | 600 | ≈1326 | 2.4 | 100 % | 0–0.09 |
| easy: adult | 600 | 1316 [1259–1375] | 1.9 | 100 % | 0.41 |
| easy: kid4 | 600 [272–600], 33 % lost | 1213 [548–1282] | 2.3 | 99/97/93 % | 3.4 (2.7/3.6/2.9/3.1) |
| **easy: kid4slow** | **119 [73–334]**, 100 % lost | **193 [88–654]** | 2.0 | **93/45/25 %** | **5.2 (4.3/6.8/4.1/5.2)** |
| easy: kid3 | 75 [34–110] | 91 [38–181] | 2.3 | **61**/7/1 % | 6.9 (6.4/9.2/6.0/6.2) |
| easy: spam15 | 56 [35–81] | 71 | 1.7 | 40/0/0 % | 8.2 |
| easy: spam30 | 403 [236–547] | 778 [440–1074] | 1.7 | 100/100/80 % | 4.0 |
| easy: rhythm60 | 86 | 130 | 2.0 | 93/23/0 % | 6.2 |
| easy: idle | 23 [21–27] | 19 | 3.5 | 0 % | 13.8 |
| normal: bot 0.3 / 0.5 | 70 / 97 | 143 / 235 | 1.8 | 60 % / 90 % | 3.6 / 2.2 |
| normal: bot 0.7 / 0.85 / 1 | 600 / 600 / 600 | 1794 / 1855 / 1858 | 1.8 | 100 % | 0.58 / 0.04 / 0 |
| normal: adult | 146 [81–383] | 405 [179–1199] | 1.2 | 95/63/27 % | 1.7 (1.1/**2.4**/1.9/2.0) |
| normal: kid4 / kid4slow / spam / idle | 23 / 18 / 12–20 / 10 | — | — | 0 % | 7.4–18 |
| hard: bot 0.3 / 0.5 | 41 / 86 | 96 / 222 | 1.7 | 35 % / 70 % | 3.8 / 2.3 |
| hard: bot 0.7 / 0.85 / 1 | 600 / 600 / 600 | 1694 / 1751 / 1767 | 1.7 | 100 % | 0.71 / 0.10 / 0 |
| hard: adult | 115 [54–352] | 282 [109–965] | 1.2 | 84/42/25 % | 1.6 (1.4/**2.2**/1.6/0.9) |

### Pacing
- Every planet lasts exactly 60 s (`levelLen`). Median planet-1 end is 60.0–60.6 s after the first tap, inside the 45–90 s target. A full round of four planets is 4 min.
- The first point comes in 1.1–1.8 s on Normal and Hard, and 2.0–2.5 s on Easy (the first landing on the next platform).
- Shares of play time by phase, from bots at 600 s: day 46 %, dusk 6 %, night 43 %, dawn 5 %.

### Glow notes
- Bots and adults: 45–46 % of notes glow (Easy), 39–45 % (Normal and Hard). This matches MECHANICS' "≈45 %".
- Kids: 18–38 % at baseline, because they rarely live into the nights. This rises to 41–46 % with the patch.

### Where splashes happen
**By cause.** On Easy, kid models splash almost only by walking off an edge without a ground hop: kid4 2,519 of 2,885 splashes, kid4slow 1,339 of 1,483. The rest are overshoots after an accidental double tap. They almost never come down short.

`diag.js` breaks down planet 1 for kid4slow:

| variant | splashes/min |
|---|---|
| full model | 4.45 |
| no forgets | 1.47 |
| no forgets, no double taps | 0.88 |
| no forgets, no late bias | 0.62 |

So about **70 % of a 4-year-old's planet-1 splashes come from the 1–2.5 s "forgot to tap" pauses.** Timing jitter alone is well tolerated: windows of ≥ 0.36 s plus the edge-safe rule work.

**By platform kind.** The ice floe (`pad`, top y 482) is the worst take-off kind for kids: 37–44 % of all kid splashes start on one. Its top sits only 6 px above the water, so walking off a floe splashes within about 0.09 s. The 0.15 s coyote never comes into play there. The share of arrivals that end in a splash is similar for every target kind (6.5–8 % for kid4), so no single kind is unfair to land on.

**By planet.** The Glacier (planet 2: floes, `pad` weight 5) is the spike on every difficulty:

| model | splashes/min, Moon day | splashes/min, Glacier day |
|---|---|---|
| kid4slow (Easy) | 4.5 | 7.3 |
| kid3 (Easy) | 6.8 | 11.7 |
| normal adult | 1.15 | 2.55 |

**By day phase.** The night is fair and not too easy. Comparing day and night within the same planet:

| model | Glacier day | Glacier night |
|---|---|---|
| kid4slow (Easy) | 7.38 | 6.65 |
| kid4 (Easy) | 4.32 | 3.73 |
| normal adult | 2.55 | 2.34 |

The raw by-phase numbers make night look worse only because nights fall on the harder planets 2–4. Skill-1 bots never splash at all (no "unfair" splash on any difficulty or seed). The fair-reveal rule removes any cost from the dark. The night is felt visually, not mechanically, which is the design intent ("cosy, never hides the next step").

### Hearts economy
Hearts gained vs lost per minute:

| model | gained | lost |
|---|---|---|
| kid4 (Easy) | 3.05 | 3.36 |
| kid4slow (Easy) | 3.42 | 5.17 (net −1.75/min, so 5 hearts last about 2 min) |
| kid3 (Easy) | 2.94 | 6.87 |
| normal adult | 0.85 | 1.69 |
| hard adult | 0.59 | 1.63 |

Normal and Hard hearts come back slowly (1 per 60 / 80 notes), which is right for those modes.

### Exploits
- **Spam does not beat skill.** spam15 is the worst model on every difficulty: Easy 56 s, Normal 20 s, Hard 14 s. Its taps become flap double hops that overshoot.
- spam30 is the strongest blind strategy. On Easy it outscored the baseline kid models (778 vs 193 for kid4slow) but stayed below adults and bots (≈1,316). On Normal and Hard it dies in 15–18 s.
- **Idle is not an exploit.** The rescue boing carries an idle Ember 23 s on Easy and 8–10 s on Normal/Hard, then game over.

### The integrator's "never got past planet 1" soak
This is the soak setup, not the bot or the world. `tests/e2e/functional.js` §7 runs `speed=16&bot=1&skill=0.3&diff=hard&autorestart=1`:
- Skill 0.3 on Hard is the deliberately clumsy bot. `node tests/sim/soak.js hard 0.3 16`, with the same seeds as the soak, gives games of 18–82 s (mean 44 s). Only 2 of 16 games clear planet 1, and both die 6–21 s later.
- `maxLevel` is only polled every 5 s of wall time, which is 80 game-seconds at speed 16. The short stays on planet 2 are almost always missed.
- Skill 0.7+ bots clear every planet on every difficulty (table above).

**Suggested fix** (in tests, not the game): run the "reaches later planets" part of the soak with `skill=0.85` (or `diff=easy`), or poll every 0.5 s.

## 3. Proposed changes
Easy is the default and should be easy for a 4–6-year-old. The evidence says Easy's weak spots are forgotten taps (they need long platforms and more time per platform), the 6-px floes, and a heart drain of about −1.75/min. Bigger tap windows did not help:
- `winCalm` 0.36 → 0.5 left kid4slow's planet-1 splash rate unchanged (4.3 → 4.5/min).
- It also caused 100+ generator fallbacks **with `revealMiss` > 0**, which breaks the fair-reveal guarantee. Rejected.
- `coyote` / `edgeSafe` / `footSlack` bumps were within noise. They cannot help on floes.

### `EAH.DIFFICULTY.easy` (add or override)
| key | old → new | why |
|---|---|---|
| `scrollSpeed` | 150 → **135** | More time on every platform, so a forgotten second is survivable more often. Night reveal improves: 480 / 194 px/s at the loop cap = 2.47 s. |
| `kinds` | inherits CONFIG → **Easy-only table:** moon `{ bed: 5, stone: 3, pad: 1, bucket: 1 }` (was bed 3, pad 1.5); glacier `{ pad: 3, stone: 2, bed: 2, bucket: 0.6 }` (was pad 5, bed 1); aurora and star unchanged | More wide snowbanks, fewer 6-px floes, where walking off is an instant splash. The Glacier stays "floes" (pad is still the top weight). |
| `hurtTime` | 2.6 → **3.5** | A second splash right after the rescue landing (a child still "forgetting") is free. |
| `notesPerHeart` | 12 → **10** | Hearts come back about 20 % faster. |

Full Easy `kinds` value:
```js
kinds: [{ bed: 5, stone: 3, pad: 1, bucket: 1 }, { pad: 3, stone: 2, bed: 2, bucket: 0.6 },
  { pot: 3, mush: 2, potTall: 1.5, bucket: 1.5, bed: 1, stone: 1 }, { pad: 2, stone: 2, bed: 1.5, bucket: 1.5, pot: 1.5, mush: 1.5, potTall: 1 }]
```

### `EAH.CONFIG` (Normal and Hard), optional and mild
| key | old → new | why |
|---|---|---|
| `kinds[1]` (glacier) | `{ pad: 5, stone: 2, bed: 1, bucket: 0.6 }` → **`{ pad: 4, stone: 2, bed: 1.5, bucket: 0.6 }`** | Softens the planet-2 spike for adults. Bots are unchanged. |

## 4. Before → after (re-simulated with `patches/final.json`)
Easy groups at 600 s; n as in §2.

| easy: model | survival s | score | cleared ≥1/2/4 | splashes/min (planet 1/2) | hearts +/− per min |
|---|---|---|---|---|---|
| **kid4slow** | 119 → **600** [73–334 → 321–600]; lost 100 → 38 % | 193 → **1081** | 93/45/25 → **100/96/94 %** | 5.17 → 3.99 (4.29/6.75 → **2.79/4.09**) | +3.42/−5.17 → +3.65/−3.99 |
| kid3 | 75 → 215 | 91 → 360 | **61**/7/1 → **99**/67/45 % | 6.87 → 5.28 (6.4/9.2 → 4.3/6.0) | +2.94/−6.87 → +3.97/−5.28 |
| kid4 | 600 → 600; lost 33 → **0 %** | 1213 → 1136 | 99/97/93 → 100/100/100 % | 3.36 → 2.46 | +3.05/−3.36 → +2.42/−2.46 |
| adult | 600 → 600 | 1316 → 1206 | 100 % | 0.41 → 0.34 | — |
| bot 0.3 / 0.85 | 600 → 600 | 1312 → 1216 / 1327 → 1226 | 100 % | 0.36 → 0.28 / 0 → 0 | — |
| spam15 | 56 → 139 | 71 → 191 | 40/0 → 90/63/0 % | 8.2 → 6.1 | — |
| spam30 | 403 → 600 | 778 → 1095 | 100/100/80 → 97/90/90 % | 4.0 → 3.5 | — |
| idle | 23 → 27 | 19 → 17 | 0 % | — | — |

| model | survival s | score | cleared ≥1/2/4 | Glacier splashes/min |
|---|---|---|---|---|
| normal: adult | 146 → 179 | 405 → 481 | 95/63/27 → 95/74/37 % | 2.38 → 1.91 |
| normal: bot 0.5 / 0.7 / 1 | 97 → 120 / 600 → 600 / 600 → 600 | 235 → 292 / 1794 → 1803 / 1858 → 1858 | — | — |
| hard: adult | 115 → 136 | 282 → 353 | 84/42/25 → 84/56/31 % | 2.22 → 1.82 |
| hard: bot 0.7 / 1 | lost 40 → 10 % / 600 | 1694 → 1705 / 1767 → 1744 | — | — |

### Safety checks for the patch
- **`revealMiss` = 0** in every patched run, so the fair-reveal rule held.
- Generator fallbacks on Easy rise from about 1 per 2,800 gaps to about 1 per 900 (0.4 per 10-min run). The relaxed pass keeps the window and reveal rules.
- **Unit tests:** I copied `game/` and `tests/` to a scratch folder, applied the patch to `world.js` there, and ran `node tests/unit/run.js`. Result: **33/34 pass.** The only failure is `hearts: one back every notesPerHeart notes (12 / 60 / 80)`, which pins Easy = 12; update it to 10. The fair-reveal, kids-on-planet-1, generator and bot tests all pass.
- Easy scores drop about 8 % for strong players (fewer platforms per minute at 135 px/s). That is expected and harmless.

### Side effects to note
- spam30 on Easy now lasts the full 10 min and scores about 90 % of an adult's (1095 vs 1206). Mashing on Easy "works" for a 3-year-old, which is acceptable for the default kids' mode; it is still below careful play.
- Optional counter if unwanted: Easy `hopV2` 540 → 500, a smaller flap so blind double taps overshoot less often. Not simulated.
- Easy is not a challenge for adults or bots (0 losses before and after). Normal remains the adult mode.

## 5. How to reproduce
```
node tests/sim/hs.js                                         # baseline, about 8 min on 2 cores → tests/sim/out/hs_before.json
node tests/sim/hs.js --patch tests/sim/patches/final.json --only easy,normal:adult,normal:bot0.5,normal:bot0.7,normal:bot1
node tests/sim/hs.js --summ tests/sim/out/hs_before.json tests/sim/out/hs_final.json --detail
node tests/sim/diag.js '{}' tests/sim/patches/final.json 80  # planet-1 causes for kid4slow
node tests/sim/soak.js hard 0.3 16                           # the e2e soak, headless
```
