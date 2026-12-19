# Gizmo's Apple Splash: high-speed playtest (QA, report-only), 2026-12-19

I did not change anything in `game/js`. Everything I ran is in `tests/sim/`:
- `qa_playtest.js` is my own headless sim. It uses the same vm loading as `tests/unit/load.js`, adds watchdogs (stuck states, NaN, toss/claw/swimmer timeouts) and two new player models.
- `qa_browser.js` and `qa_browser_restart.js` play the real game in Chromium.

Results are in `tests/sim/results/qa-*.md` and `.json`, with screenshots in `qa-browser-*.png`.

## Player models
| model | what it does |
|---|---|
| **kid 3-5** (new) | Slow reactions (0.6–1.1 s) and a 0.35 s motor lag. Holds too long (+28 px overshoot, σ 40 px). Taps the reel late (+0.15 s, σ 0.22 s). 20% of taps land "whenever". 25% double taps. Notices only 1 crab in 4 and looks away often. |
| kid 5-6, casual adult | `players.js` |
| bot 0.5 / 0.75 / 1.0 | `PR.Bot` |
| spam 8–10 Hz | mashes the whole game |
| top camper | never presses; the claw stays at the top |
| never reels (new) | plays the claw like an adult but never taps the meter |

Sample size: 9 models × easy/normal/hard × landscape 960×540 / portrait 560×1212 × 40 seeds, 10 min each. Never-reels got 4 seeds × 2 min. There is also a floor-1-only suite with 200 seeds per cell. Total: **4,344 rounds in 115 s**.

## 1. Robustness (headless and browser)
- **NaN/Infinity: 0 of 4,344 rounds.**
- No toss stays in the air longer than 1.2 s. At most 1 toss was in the air at once.
- No claw drop lasted more than 3 s.
- The claw never left its range.
- No snap phase lasted more than 1.5 s.
- No swimmer stayed more than 90 s.
- No popped crab or escaping apple stayed on screen too long.
- Items alive peaked at 19.
- Watchdogs that did fire, both expected:
  - **reel > 30 s (never-reels model, 24/24 rounds).** The reel has no timeout (`world.js` `_stepReel`, l.655–683). An apple on the claw waits forever until the player taps. Crabs can't snap during reel, so the game is paused in effect, not broken. "TAP!" pulses when the needle is in the zone (`render.js:688`). For a 3-year-old who doesn't understand the meter, this looks like "nothing happens". **UX suggestion (not a CONFIG change):** after about 8 s with no tap, show a big pulsing hand or "Tap tap!" hint, or say it with voice.
  - **floor > 400 s (top camper).** Camping at the top never clears a floor fast and scores 14–33 pts/min, against 180–290 pts/min for real play. This is not an exploit.
- **Browser**, Chromium over file:// at `?speed=8&bot=1&autostart=1&autorestart=1&mute=1`. Each run was 60 s real time ≈ 8 min of game time:

| run | logical size | game s | fps | console errors | stalls / NaN | result |
|---|---|---|---|---|---|---|
| landscape Easy (bot) | 960×540 | 482 | 60 | 0 | 0 / no | level 9, 2050 pts, floors 40–59 s |
| portrait touch Easy, 390×844 @3× | 560×1212 | 483 | 60 | 0 | 0 / no | level 10, 1980 pts, floors 37–70 s |
| landscape Hard, bot skill 0.3 | 960×540 | 481 | 60 | 0 | 0 / no | level 2, floors 195 / 178 s (weak bot on Hard, unintended pairing) |
| autorestart check (Hard, skill 0, lines forced to 1) | 960×540 | — | — | 0 | — | 3 game overs → 3 automatic restarts in 41 s real |

The browser floor times match the headless bot 1.0 Easy cells (median 49 s land / 45 s port). Particles peaked at 86, under the 160 limit.

## 2. Exploits: none pay
| strategy | Easy pts/min | Normal | Hard |
|---|---|---|---|
| casual adult (reference) | 258 land / 216 port | 231 / 184 | 182 / 144 |
| spam 8–10 Hz | 0 (never scores) | 0 | 0 (95% game over land) |
| top camper | 32 / 14 | 33 / 14 | 33 / 15 |
| never reels | 0 (claw waits) | 0 | 0 |
| rhythm 1.5 Hz reel taps (`playtest.js exploit`) | ≈ 55 | — | — |
| mash the reel only | 0, 100% game over | | |

## 3. Floor time per gravity (first loop)
Cells show p10 / p50 / p90 s, then the share of floors in 45–90 s, then snaps per floor, then escapes per floor. Full table: `results/qa-all.md`.

| player | diff | size | 1× Dock | 0.7× Loft | 1.3× Terrace | 0.5× Lookout |
|---|---|---|---|---|---|---|
| kid 5-6 | easy | land | 43/51/59 · 78% · 0.30 · 0.03 | 38/48/61 · 63% · 0.15 · 0 | 38/49/71 · 68% · 0.38 · 0.25 | 45/55/72 · 88% · 0.30 · 0.23 |
| kid 5-6 | easy | port | 42/47/56 · 68% | 45/55/65 · 90% | 44/53/64 · 85% | 56/66/78 · 95% |
| casual adult | normal | land | 42/53/61 · 83% · 0.30 | 40/48/65 · 73% · 0.15 | 44/50/66 · 85% · 0.40 | 47/58/72 · 92% · 0.30 |
| casual adult | normal | port | 36/45/58 · 50% | 44/51/65 · 85% | 45/52/62 · 88% | 55/65/81 · 100% |
| bot 0.75 | hard | land | 44/54/70 · 88% | 48/59/75 · 93% | 54/68/76 · 100% | 60/70/88 · 93% |
| bot 0.75 | hard | port | 47/54/58 · 93% | 53/66/81 · 98% | 53/69/82 · 98% | 65/90/105 · 53% |
| **kid 3-5** | **easy** | land | 70/**97**/146 · 43% · 0.53 · **3.2** | 80/**124**/170 · 15% · 0.80 · **5.0** | 91/**120**/173 · 6% · 0.97 · **6.6** | 120/**160**/248 · 0% · 1.00 · **10.1** |
| **kid 3-5** | **easy** | port | 56/80/108 · 78% | 68/103/172 · 30% | 78/131/192 · 18% | 95/161/200 · 9% |

- **0.5× Lookout.** It is the slowest floor for everyone (+4 to +12 s over the Dock for the intended players) but not sluggish for them: medians are 55–66 s for kid 5-6 on Easy, 58–65 s for an adult on Normal and 70–90 s for bot 0.75 on Hard. It does become too long for:
  - weaker players on harder settings: kid 5-6 on Normal 82–95 s, casual adult on Hard 98–106 s;
  - the 3–5-year-old on Easy: 160 s with **10 escapes per floor**.

  The reel causes this, not gravity. On Easy the Lookout's green zone is the narrowest (0.38 − 3·0.02 = 0.32) and its needle the fastest (0.5 + 3·0.04 = 0.62 sweeps/s), on top of the slowest claw.
- **1.3× Terrace.** It is not slower, but it does cost more lines for players who overshoot:
  - kid 5-6 on Normal, landscape: 1.47 snaps per floor, against 0.65 on the Loft;
  - casual adult on Hard: 0.95, against 0.62.

  On Easy it is fine (0.38). Not too hard for the intended pairings, so I don't recommend a change.
- **Landscape vs portrait:** pacing is similar. Portrait is a little slower on the Lookout (taller pool) and has fewer snaps.

## 4. First floor for young kids (floor 1 only, 200 seeds)
| player | diff | size | clears | floor 1 s p10/p50/p90 | first catch s p10/p50/p90 | lines lost | game over | escapes | slip % |
|---|---|---|---|---|---|---|---|---|---|
| kid 3-5 | easy | land | 99% | 68 / 92 / 137 | 7 / 11 / 24 | 0.50 | 1% | 2.98 | 45% |
| kid 3-5 | easy | port | 100% | 60 / 84 / 115 | 7 / 10 / 21 | 0.27 | 0% | 2.32 | 44% |
| kid 3-5 | normal | land | 46% | 96 / 146 / 206 | 8 / 17 / 48 | 2.18 | 55% | 9.42 | 64% |
| kid 5-6 | easy | land | 100% | 39 / 48 / 60 | 6 / 8 / 10 | 0.17 | 0% | 0.01 | 7% |
| kid 5-6 | easy | port | 100% | 40 / 49 / 59 | 6 / 8 / 10 | 0.10 | 0% | 0.01 | 6% |
| casual adult | easy | land | 100% | 41 / 52 / 67 | 6 / 8 / 11 | 0.07 | 0% | 0 | 0% |

Floor 1 on Easy is easy for a 5–6-year-old: always cleared in about 48 s, first apple at about 8 s. The 3–5 model also clears it, but slowly, and **45% of its reel taps slip** (about 3 escaped apples per floor). It then mostly gets stuck in 100–160 s floors, and 30% of its landscape games end within 10 min. Normal is clearly too hard for 3–5 (55% game over on floor 1), which is expected. Easy should be the default for little ones, and it already is (`main.js:20`).

## 5. Proposed CONFIG change: make Easy's reel friendlier for 3–5-year-olds
Every change is in `CONFIG.difficulty.easy`. Normal and Hard are untouched.

| key | now | proposed |
|---|---|---|
| `reelWidth` | 0.38 | **0.44** |
| `reelWidthZone` | 0.02 | **0.01** |
| `reelWidthMin` | 0.30 | **0.38** |
| `needle` | 0.5 | **0.42** |
| `needleZone` | 0.04 | **0.02** |

How I proved it:
- **In-vm override:** `--set`, tag `easyB`.
- **Scratch copy:** a copy of `game/js` with only these two lines edited (`--js`, tag `easyB-scratch`) gives **identical** tables.
- **Unit suite:** all **43/43 unit tests pass** on that scratch copy.
- Each cell below is 40 × 10-min rounds, or 200 floor-1 rounds.

| Easy | before | **after** |
|---|---|---|
| kid 3-5 land: game over in 10 min | 30% | **13%** |
| kid 3-5 land: floor 1 median s / escapes / slip % | 92 / 2.98 / 45% | **78 / 1.26 / 32%** |
| kid 3-5 port: floor 1 median s / escapes | 84 / 2.32 | **71 / 0.94** |
| kid 3-5 land: floors 1×/0.7×/1.3×/0.5× median s | 97 / 124 / 120 / 160 | **74 / 101 / 94 / 112** |
| kid 3-5 land: Lookout escapes per floor | 10.1 | **3.3** |
| kid 3-5 land: floors cleared in 10 min | 3.6 | **5.6** |
| kid 5-6 land: floor medians | 51 / 48 / 49 / 55 | 51 / 53 / 50 / 56 (escapes → 0) |
| kid 5-6 land: share of floors in 45–90 s (1st loop) | 63–88% | 78–88% |
| casual adult land: floor medians, pts/min | 53/52/48/51, 258 | 52/54/55/50, 254 |
| bot 1.0 land: pts/min | 288 | 277 |
| exploits (spam, camper, mash) | don't pay | still don't pay (mash 0 pts, camper 32 pts/min, rhythm 1.5 Hz ≈ 92 pts/min vs adult 254) |

Variants I also tried:
- **`maxSlips: 4` on Easy** (`easyC`) halves escapes again (floor 1: 0.64) but hardly moves floor time. It also contradicts REQUIREMENT ("three slips and it floats free"), so I treat it as optional and only for a future age setting.
- **`flakeR: 34`** (`easyD`, bigger apples) gave no measurable gain. Not recommended.

## 6. Other findings (no CONFIG change)
1. **Reel has no idle timeout or hint** (`world.js:655–683`, `_stepReel`). See §1. Suggestion for the integrator: a voice/visual "tap!" nudge after about 8 s idle in reel.
2. **Stale docs:**
   - `docs/DESIGN.md` §5.1 and `docs/MECHANICS.md` §0/§4.1 say the basket is at `holeX − 118` with the rim 30 px up. The code says `basketDX: −150`, `basketRimUp: 26` (`world.js:96–97`), and the renderer uses `layout.basketX` (`render.js:284, 453`). The code and the renderer agree; only the docs are wrong.
   - The project `CLAUDE.md` still describes "Bloop's Reef Reel": `brr:` prefix, port 47637, `BloopsReefReel.exe`. The game uses `gas:` (`storage.js:7`, `index.html:145`).
3. **Even after the fix, Easy floors last 94–112 s for the 3–5 model on floors 2–4.** It is slow at steering the claw (it overshoots). If a kid-age setting is added later, a gentler option for ages 3–4 would be `flakesNeeded: 6`, or slower Easy `flakeSpeed`. This is a design decision, so I did not simulate it as a recommendation.

## Reproduce
```
node tests/sim/qa_playtest.js --n 40 --min 10 --suite all                 # 4344 rounds, ~2 min on 2 cores
node tests/sim/qa_playtest.js --n 40 --diffs easy --set '{"difficulty.easy.reelWidth":0.44,"difficulty.easy.reelWidthZone":0.01,"difficulty.easy.reelWidthMin":0.38,"difficulty.easy.needle":0.42,"difficulty.easy.needleZone":0.02}' --tag easyB
node tests/sim/playtest.js exploit --n 30 [--set …] --tag qaB
node tests/sim/qa_browser.js 60 ; node tests/sim/qa_browser_restart.js
```

## Applied by the integrator (2026-12-19)
- Easy preset changed exactly as recommended (reelWidth 0.44 / −0.01 per floor / min 0.38, needle 0.42 / +0.02).
- Reel idle nudge: after 6 s on the reel with no tap, a pulsing "Tap, tap!" (touch) / "Tap SPACE!" shows under the meter.
- Basket docs fixed (holeX − 150, rim 26 px).
