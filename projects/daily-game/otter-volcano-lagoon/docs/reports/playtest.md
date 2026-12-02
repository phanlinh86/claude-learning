# Kiko's Volcano Lagoon: high-speed playtest (2026-12-02)

Report only. Nothing in `game/js` was changed. The CONFIG / DIFFICULTY changes are proposals, and each one was re-simulated before and after.
About **19 000 headless rounds** were played (world, rng and bot loaded in a vm, dt 1/60) across:
- bots at skill 0.3 / 0.5 / 0.7 / 1;
- the human-like models;
- exploit probes;
- 6 arena layouts;
- 20-minute endless runs;
- three micro-probes for spawns, the "finger on the star" orbit and boop chains.

Model times are about 1.5–2× faster than real children, so **real time ≈ model time × 1.5–2**.

## How to re-run
| Command | What it measures | Output |
|---|---|---|
| `node tests/sim/fairness.js humans 150 8` | toddler (3–5 y/o, Easy), kid (6 y/o), kid-sure (never confused), casual adult and kid-on-Hard, on landscape and portrait 560×1100 | `results/fairness-humans*.md` |
| `node tests/sim/fairness.js bots 60 10` | VL.Bot at skill 0.3–1 × easy / normal / hard, 2 laps | `results/fairness-bots.md` |
| `node tests/sim/fairness.js exploits 60 6` | ignore the colours (`plow`), dive under wrong stars (`divethru`), dive spam, circle, dive+circle, wall-hug, no input | `results/fairness-exploits.md` |
| `node tests/sim/fairness.js arenas 80 8` | portrait 560×1100 + dive button, iPhone SE landscape (HUD 80 + button), synthetic 300×220 and 160×120 | `results/fairness-arenas.md` |
| `node tests/sim/fairness.js endless 30 20` | 20 minutes of the endless loop, bot1 + casual × 3 difficulties | `results/fairness-endless*.md` |
| `node tests/sim/fairness.js spawn` | `_findSpot` from 20 000 random Kiko positions per arena | `results/fairness-spawn.md` |
| `node tests/sim/orbit.js 200` | finger held on a matching star: how often Kiko never reaches it | `results/orbit*.md` |
| `node tests/sim/boopchain.js 300` | how often the same wrong star is booped twice in a row | `results/boopchain*.md` |

`VARIANTS=tests/sim/variants/<file>.json` adds CONFIG override sets. A variant key `_orbitFix: true` emulates the proposed world.js orbit fix (§3) from the harness.
- `playtest-rec.json` holds the final recommendation.
- `playtest-1202.json` and `playtest-1202b.json` hold the split tests.
- `nowind.json` turns the wind off to isolate its effect.

Every boop is sorted into one class (the first that matches wins):
- **chain**: the same star was booped less than 2 s ago;
- **flip**: the star was Kiko's colour less than 1 s ago (a colour change made it wrong);
- **spawn**: the star popped in less than 1 s ago;
- **wind**: Windy Cove only, and without the last 0.5 s of drift Kiko would have missed it;
- **chose**: the model was steering at that star on purpose (kid confusion, the plow probe);
- **plain**: an ordinary steering mistake.

## 1. Verdict
- **Easy, Normal, the arenas, the spawn rules, colour changes and the wind are fair.**
  - A matching star is always on the water: the longest time without a pickable one is **0.00 s** on every real arena.
  - No star ever spawns under the dive button or outside the arena.
  - New stars spawn at least `spawnMinDist` away from Kiko.
  - A colour change almost never flips a star right in front of her: ≤ 0.004 stars within 80 px ahead per change.
- **Three real problems, all fixable:**
  1. **Boop chains (unfair, all difficulties).** A wrong star pushed straight ahead skids 31–62 px in `boopTime` 0.6 s, while Kiko swims about 80 px in the same time. When the star settles back to `idle`, she is on top of it again and it boops a second time.
     - In the straight-line probe this happens on **15–27 % of boops**.
     - In play it is **18 % of a 6-year-old's boops** and **25 % of a toddler's**.
  2. **The orbit trap (touch steering).** A child holds a finger on a star. Kiko's turning radius (`speed / turnRate`) is larger than `targetDead` 48, so pure pursuit settles into a stable circle around the star and never reaches it.
     - Hard: from lap 1 (radius 51–57 px), 1–2 % of approaches in lap 1 and **11 %** in lap 4.
     - Normal: from lap 4 (radius 50 px). Easy: once the speed cap is reached at about lap 10.
     - In play: **3/150 casual Hard games stalled for 436–472 s**. In 20-minute endless runs: **8/30** Hard and **3/30** Normal casual runs stalled for 10–20 minutes.
     - VL.Bot steers with `setDir`, so the bot tests never showed this.
  3. **Easy is too long and too deadly for a 3–5-year-old.** The toddler model loses all 5 hearts in **39/150** games before the end of lap 1, mostly in level 4, where the parade is 14 stars long and bonks run at 1.6/min. Level 4 takes 82 s model time, which is **≈ 125–165 s real**.
- **Exploits:**
  - Ignoring the colours costs nothing on Normal (same pace as playing carefully), and on Hard −1 % score. For a kids' game this is acceptable: a boop is a wobble with feedback, not a punishment.
  - Diving under wrong stars, dive spam, circling, wall-hugging and doing nothing all score less or nothing. Doing nothing slowly clears Easy / Normal levels by bouncing, which is harmless.
- **The endless loop stays fair:**
  - Easy and Normal bots never die in 20 minutes.
  - On Hard, lap-2 levels take only about 10 % longer than lap 1.
  - A skilled bot lasts to about level 19, and a casual adult to about level 6–7.

## 2. Recommended changes (exact)
```js
// world.js DIFFICULTY
easy:   { ...,  songTargets: [8, 9, 10, 11],  pickPad: 28,  boopTime: 0.9 },   // was [8, 10, 12, 14], 22, (0.6)
normal: { ...,  targetDead: 56,  boopTime: 0.9 },                            // was (48), (0.6)
hard:   { ...,  targetDead: 56,  boopTime: 0.9 },                            // was (48), (0.6)
// (or simply CONFIG.boopTime: 0.9 for all three)
```
Plus one small **world.js code fix** for the orbit trap, needed for the endless loop. Config alone cannot fix it, because the speed keeps growing each lap. In `_stepHero`, pointer branch:
```js
} else if (this._target) {
  var dx = this._target.x - s.x, dy = this._target.y - s.y;
  if (dx * dx + dy * dy > c.targetDead * c.targetDead) {
    // the finger is inside Kiko's turning circle on its side → swim straight until she can turn onto it (no endless orbit)
    var R = Math.max(1, s.speed) / c.turnRate, hx = Math.cos(s.heading), hy = Math.sin(s.heading);
    var side = hx * dy - hy * dx >= 0 ? 1 : -1, ex = dx + hy * R * side, ey = dy - hx * R * side;
    desired = (ex * ex + ey * ey < R * R) ? s.heading : Math.atan2(dy, dx);
  }
}
```
This is the rule VL.Bot already uses ("a star inside the current turning circle is unreachable by turning → swim straight first").

Docs to update: MECHANICS §4 (boopTime 0.9) and §9 (the table), and DESIGN §5.1 (boopTime 0.6 → 0.9). The REQUIREMENT says Easy has "shorter songs" without numbers, so 8 / 9 / 10 / 11 is still in spec. Normal's 10 / 12 / 14 / 16, which the unit tests pin, is untouched.

Optional changes, not needed for fairness:
- **Hard `wrongPoints` 10 → 30**, if ignoring the colours should cost more on Hard. The plow model's median score drops 3918 → 3729, against 3870 for careful play. The REQUIREMENT says −10, so this needs the owner's OK.
- **Colour-change grace (code):** stars that just turned wrong could ignore boops for 0.6 s. "flip" boops are only 1–2 % on Easy / Normal, but 13–18 % of the expert's boops on Hard.
- **`_findSpot` crowded fallback (code):** it returns the last random candidate without checking the avoid circle or the distance to Kiko. In a 160×120 arena, 9.4 % of spawns land under the dive button and some spawn 0–1 px from Kiko. The real layouts never get this small (the smallest real arena is about 504 × 424), so this is hygiene only. Fix: keep the candidate farthest from Kiko, then run `_outOfAvoid(spot, noteR + 4)`.

## 3. Before / after (re-simulated)
### 3.1 Lap 1, 150 rounds per row (`fairness-humans.md` → `fairness-humans-playtest-rec.md`)
"code" = REC + the orbit-fix emulation. Level times are model seconds (median). Real time ≈ × 1.5–2.

| Player | Diff / arena | Died in lap 1 | Clear L4 | s per level L1 / L2 / L3 / L4 | First point p50 / p90 | Bonks/min | Boops/min | Chain boops |
|---|---|---|---|---|---|---|---|---|
| toddler 3–5 | easy / land | **39 → 0** (code 0) | 74 → **100 %** | 41 / 56 / 66 / **82 → 38 / 45 / 48 / 52** | 2.8 / 8.8 → 2.5 / 7.8 | 0.79 → **0.10** | 1.14 → 0.99 | **176 → 30** |
| toddler 3–5 | easy / portrait 560×1100 | **37 → 1** (code 0) | 75 → 99 % | 44 / 55 / 71 / **89 → 42 / 47 / 53 / 58** | 3.2 / 10.4 → 3.0 / 10.2 | 0.71 → 0.13 | 1.15 → 0.97 | 202 → 39 |
| kid 5–6 | easy / land | 3 → 0 | 98 → 100 % | 27 / 35 / 40 / 47 → 25 / 28 / 30 / 33 | 1.6 / 4.1 → 1.5 / 3.9 | 0.34 → 0.05 | 1.47 → 1.05 | 140 → 18 |
| kid 6 | normal / land | **15 → 4** (code 6) | 90 → 97 % | 33 / 39 / 47 / 54 → 35 / 40 / 48 / 56 | 1.8 / 4.2 → 1.7 / 4.8 | 0.31 → 0.23 | 3.06 → 2.63 | **232 → 39** |
| kid 6 | normal / portrait | 12 → 6 (code 3) | 92 → 96 % | 35 / 43 / 50 / 58 → 35 / 45 / 53 / 59 | 1.9 / 4.5 → 1.9 / 4.7 | 0.30 → 0.22 | 2.58 → 2.30 | 212 → 56 |
| kid-sure 6 | normal / land | 15 → 5 | 90 → 97 % | 31 / 37 / 43 / 50 → 31 / 38 / 45 / 50 | 1.6 / 4.0 → 1.6 / 4.4 | 0.37 → 0.28 | 1.58 → 1.44 | 79 → 11 |
| casual adult | normal / land | 0 → 0 | 100 % | 18 / 21 / 24 / 27 (same) | 1.0 / 1.6 | 0.04 → 0.02 | 0.43 → 0.40 | 10 → 0 |
| casual adult | hard / land | 16 → 22 (code 20)¹ | 87 → 85 % | 32 / 40 / 48 / 53 → 32 / 40 / 49 / 55 | 1.1 / 1.8 | 0.31 → 0.36 | 1.19 → 1.31 | 16 → 6 |
| kid 6 | hard / land | 150 → 150 | 0 % | 68 / – → 63 / – | 2.3 / 5.4 | 1.69 → 1.62 | 4.89 → 4.53 | 162 → 45 |

¹ Before the fix, 3 of these Hard games were stuck orbiting a star for 7+ minutes, which also made them "immortal". Worst pickup gap per game, p99: **436 s → 12 s**. Games with a gap over 15 s: 3 → 0.

Split tests (`fairness-tune-playtest-1202b.md`, 100 rounds each) show which change does what:
- **Easy:**
  - `songTargets` alone takes the toddler from 24 → 0 deaths and level 4 from 81 → 56 s.
  - Adding `pickPad` 28 brings level 4 to 52 s and the first point p90 from 8.9 → 6.6 s. Aiming at ±40° is forgiven, while the boop radius stays 16 px.
- **Normal:**
  - `boopTime` alone: kid deaths 14 → 6, chain boops 155 → 31.
  - `targetDead` 56 alone: kid deaths 14 → 3, bonks 0.36 → 0.24. Kiko stops hooking tight loops at a finger that is close by.
  - Together (`A_fix`): 3/100.
  - Casual adult pace: unchanged.
- **Hard:**
  - `targetDead` 56: stalls 3/100 → 0 in lap 1.
  - `turnRate` 4.0 is an alternative that also works for lap 1 (deaths 9, clear L4 91 %), but it changes the "wider turns" feel of Hard.
  - Neither fixes lap 3+. That needs the code fix.

### 3.2 Finger-on-the-star probe (`orbit.md`, `orbit-variants.md`, 200 approaches per row, 10 s limit)
| Diff, level | Turn radius / targetDead | Current: never reached | targetDead 56 | Code fix |
|---|---|---|---|---|
| normal lap 1–3 | 36–47 / 48 | 0 % | 0 % | 0 % |
| normal lap 4, level 4 | 50 / 48 | 0.5 % | 0 % | 0 % |
| hard lap 1, level 1 / 4 | 51 / 57 | 1.0 / 2.0 % | 0 / 0.5 % | 0 % |
| hard lap 2, level 4 | 66 | 2.5 % | 1.0 % | 0 % |
| hard lap 4, level 4 | 87 | **11 %** | 6.5 % | **0 %** |

Once Kiko is in the orbit, she never leaves it while the finger stays put. That is why the in-game stalls last minutes.

### 3.3 Endless, 20 minutes, 30 runs (`fairness-endless-playtest-rec.md`)
| Run | Games with a >15 s stall (worst) current → REC → REC + code | Died by 20 min (current / REC / code) | Level reached / death level |
|---|---|---|---|
| casual easy | 0 (8 s) → **4 (303 s)**² → 0 (7 s) | 0 / 0 / 0 | ≈ 46 |
| casual normal | **3 (616 s)** → 0 (12 s) → 0 (8 s) | 3 / 3 / 4 | dies at about level 30 (lap 8) |
| casual hard | **8 (1192 s)** → 2 (517 s) → **0 (10 s)** | 24 / 29 / 30 | dies at about level 6–7 (lap 2) |
| bot1 easy / normal / hard | 0 / 0 / 4 → 0 / 0 / 3³ | 0 / 0 / 7 → 0 / 0 / 11 | 47 / 35 / ≈ 19 |

² Shorter Easy songs mean more laps in 20 minutes. From about lap 10, Easy reaches `speedMax` 230 (radius 55 > 48) and the trap appears there too. Only the code fix removes it at every lap.
³ The bot's long gaps on Hard are real hunting time on a fast lap 4–5, not orbits (the bot uses `setDir`). Bot1 Hard deaths 7 → 11 / 30 is within noise (±2.6). `boopTime` cannot hurt a bot that boops 0.3 times a minute.

### 3.4 Boop-chain probe (`boopchain-variants.md`, 300 straight runs per row)
| Diff | Chains (≥ 2 boops of the same star) current → boopTime 0.9 |
|---|---|
| easy lap 1 / 3 | 24.0 / 21.3 % → **0 / 0 %** |
| normal lap 1 / 3 | 27.3 / 15.0 % → **0 / 0 %** |
| hard lap 1 / 3 | 15.3 / 0 % → **0 / 0 %** |

`boopSpeed` 230 was tested instead and does **not** help (18–29 %): the faster star just skids further ahead into Kiko's path.

## 4. Detailed findings (current build)
### Pace and first point
- Time to first point (p50 / p90): about 1–1.8 / 1.6–4.2 s for kids and adults, and 2.8 / 8.8 s for the toddler.
- Level length, lap 1:
  - Normal kid: 33 / 39 / 47 / 54 s, which is about 50–110 s real. That is slightly above 90 s real in level 4 only, which is acceptable.
  - Toddler on Easy: 41–82 s, about 60–165 s real, **too long** before the fix. After it: 38–52 s, about 57–104 s real.
- The casual adult takes 16–28 s per level on Easy / Normal, and 32–53 s on Hard.
- Bots:
  - Easy and Normal: 17–32 s per level, 0 deaths at every skill (0.3–1), lap 2 levels 10 % slower.
  - Hard: skill 0.3 dies 37/60 within 2 laps, skill 0.5 9/60, skill 0.7 and above 0.

### Colour
- Colour changes: toddler about 3.1/min (one every ~15 s model, ≈ 25–30 s real), kid 6 y/o 3.5/min (≈ 13 s), adult 6.7/min (Normal) and 9/min (Hard).
- Matching pickup gap, p50 / p90:
  - kid: 2.9 / 5.9 s;
  - toddler: 4.4 / 10 s;
  - adult: 1.6 / 2.9 s.
- Longest time with no pickable matching star: **0.00 s** in every run on real arenas. The invariant holds, and recolours cover the colour change.
- A colour change turning a star wrong within 80 px ahead of Kiko: 0.000–0.004 per change. "flip" boops are 1–2 % of a kid's boops on Easy / Normal and 13–18 % of an adult's on Hard.

### Boop fairness
Current build, kid on Normal, 1 310 boops:

| Class | Count | Share |
|---|---|---|
| chain | 232 | 18 % (fixed by `boopTime`) |
| flip | 23 | 2 % |
| spawn | 0 | 0 % |
| wind-assisted (Windy Cove only) | 145 | 11 % |
| chose (deliberate 20 % confusion) | 365 | 28 % |
| plain | 568 | 43 % |

- No wrong-colour star ever spawns within 120 px ahead of Kiko on Normal / Hard. On Easy it happens 0.2–0.3 % of the time, and then only at ≥ 110 px, which is `spawnMinDist`.
- Booped stars settling in a corner: at most 7 per 150 games. A corner star (15 px from both walls) is still inside the pick radius of Kiko at her corner limit, and the matching-star age p99 is not inflated. Not an issue.
- Boop rates:
  - kid 6 y/o: 3.1/min Normal, 1.5/min Easy;
  - toddler: 1.1/min Easy;
  - adult: 0.4 (Normal) and 1.2 (Hard).
  - After the fix: kid 2.6, toddler 1.0.

### Wind (Windy Cove)
- The boop rate in the windy level equals the other levels: kid 3.27 against 2.94–3.00, adult 0.33 against 0.37–0.65.
- With the wind **off** (`nowind.json`), Windy Cove takes the same time (kid 48 → 47 s, toddler 62 → 65 s), and deaths change only within noise.
- The wind is gentle and fair. It is flavour, not a difficulty spike.
- Bonks climb in levels 3–4 (kid 0.34 → 0.70/min) because the parade gets longer (14 / 16 stars), not because of the wind.

### Exploits (`fairness-exploits.md`, 60 rounds per cell)
| Probe | Easy | Normal | Hard |
|---|---|---|---|
| plow (ignore colours) | same pace, 0.3 boops/min | **same pace as careful** (18 / 21 / 24 / 27), 1.65 boops/min at no cost | score −1 %, 6 vs 9 % deaths: neutral |
| divethru (dive under wrong stars) | no gain | no gain | no gain |
| dive spam | no gain | no gain | worse (14/60 vs 6/60 deaths) |
| circle / dive + circle | 0 points, safe | 0 points | 0 points |
| wall-hug | 0–36 points in 6 min | 0–52 | 0–12 |
| no input at all | clears L1 100 % (~102 s), L2 95 % | L1 / L2 100 % (~117–130 s) | dies 17/60 |

Nothing beats playing normally. Doing nothing is 4–6× slower and only "works" because Kiko bounces around the lagoon, which is fine for very young children.

### Arenas and spawn rules (`fairness-spawn.md`, `fairness-arenas.md`)
- `_findSpot` from 20 000 random Kiko positions found 0 spots under the dive button, 0 outside the arena, and a minimum distance equal to `spawnMinDist` on:
  - landscape;
  - portrait 560×1100 (button r 98);
  - iPhone SE landscape (HUD 80, button r 96);
  - 300×220.
- In 160×120 the crowded fallback puts 9.4 % of spots under the button, some at 0–1 px from Kiko (§2, optional code fix).
- Portrait and SE play like landscape: kid Normal level 1 in 35 s vs 33 s. Toddler deaths there are the same Easy issue and are fixed by REC.
- Tiny synthetic arenas get frantic (17–73 boops/min, colour changes every 0.7–4.5 s). The renderer never builds an arena below about 504 × 424, so that is out of scope.

## 5. Harness notes
- `tests/sim/players.js`: `Casual` takes `avoidWrong: false` and `diveWrong: true` (exploit probes) and exports `Kid`, `Casual` and `lookAhead`. Default behaviour is unchanged.
- New: `tests/sim/fairness.js`, `tests/sim/orbit.js`, `tests/sim/boopchain.js` and `tests/sim/variants/*.json`.
- `w.level` is absolute (lap·4 + weather), so `fairness.js` uses `w.biome` for the per-weather numbers.
- Toddler model = `players.js` Kid with a 0.6–1.0 s reaction, ±40° aim, no parade awareness, the finger held still for 1.5–3 s about every 5 s, random dives, and 30 % colour confusion.
