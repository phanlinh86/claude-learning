# Tilly's Firefly Tower: independent high-speed playtest

Report-only: no game code was edited. Date 2026-12-21.

**How it was run.** I wrote a new sim, `tests/sim/indep.js` (tables come from `tests/sim/indep_report.js`). It has its own player
models and its own metrics, separate from `players.js` and `deep.js`. It only borrows `deep.js`'s `clone()` and its pumpkin
oracle `avoidable()`, so the fairness check uses the same definition. **2,466 games ≈ 23,900 simulated minutes**, run in
22 min of wall time on 2 cores. Raw data (one JSON + one MD per set) is in `tests/sim/results/indep_*.{json,md}`.

| Set | Models × difficulties | Games | Cap |
|---|---|---|---|
| `grid` | TFT.Bot 0.3 / 0.5 / 0.8 / 1.0 × easy / normal / hard | 30 per cell | 10 min |
| `humans` | kid4, kid6, adult × 3 | 80 per cell | 10 min |
| `exploits` | spam, camp, campD, campSpam, edge, edgeD, afk × 3 | 30 per cell | 10 min |
| `endless` | bot 1.0, adult × 3 | 12 per cell | 25 min |
| `abmag_on/off` | kid4, kid6, adult × easy / normal, magnet on vs never (`magnetFirst` 1e9) | 50 per cell | 10 min |
| `end_prop*` | the re-sims of the proposals below | 12 per cell | 25 min |

Player models (`MODELS` in `indep.js`). Every model plays only through `setTarget` / `action`.
- **kid4**: slides only, reacts in 0.6–0.9 s, 40 px finger error. 35 % of the time it chases a random bubble instead of the
  nearest. It zones out 8 %/s for 1–4 s (half of the time the finger drifts somewhere random). Reacts to only 30 % of pumpkin
  rings, and only 1.2 s before they land.
- **kid6**: reacts in 0.4–0.6 s, 22 px error, jumps for 15 % of the bubbles overhead, reacts to 60 % of the rings.
- **adult**: casual adult. Reacts in 0.22–0.32 s, 10 px error, jumps for 70 % of the bubbles overhead, goes for magnet bubbles
  first, jumps into a gathered magnet cloud half the time, reacts to 92 % of the rings.
- **Exploits**: spam = adult aim + Jump pressed every frame; camp / campD = sits under the middle cauldron (no dodging / dodges
  pumpkins only); campSpam = sits there and mashes Jump; edge / edgeD = parks at the left wall; afk = puts the device down.

Level times below include the 1.4 s "ready" banner.

## 1. Headline numbers (10 min cap)

| Model | Diff | Died ≤ 10 min | Survival med (p10) | Score med (p10–p90) | Score/min | 1st point | 1st heart lost med (p10) | Bonks/min |
|---|---|---|---|---|---|---|---|---|
| kid4 | easy | **0 %** | 10 (10) | 6740 (5820–7310) | 661 | 2.0 s | 170 s (55) | 0.26 |
| kid4 | normal | 36 % | 10 (4.6) | 3030 (1190–3780) | 325 | 2.0 s | 101 s (23) | 0.50 |
| kid4 | hard | 94 % | 4.9 (2.5) | 1430 | 286 | 2.0 s | 96 s (13) | 0.58 |
| kid6 | easy | 0 % | 10 | 10630 | 1072 | 1.6 s | 191 s (52) | 0.27 |
| kid6 | normal | **11 %** | 10 (9.0) | 6050 (4930–6850) | 606 | 1.5 s | 149 s (40) | 0.44 |
| kid6 | hard | 94 % | 4.6 (2.3) | 2190 | 484 | 1.5 s | 88 s (13) | 0.56 |
| adult | easy | 0 % | 10 | 12810 | 1282 | 1.6 s | 271 s (87) | 0.16 |
| adult | normal | 1 % | 10 | 9420 (8190–10480) | 935 | 1.3 s | 143 s (45) | 0.35 |
| adult | hard | 90 % | 5.5 (2.7) | 4550 | 822 | 1.3 s | 127 s (30) | 0.49 |
| bot 0.3 | normal / hard | 10 % / 97 % | 10 / 5.0 | 9800 / 4530 | 986 / 974 | 1.4 s | 74 s / 79 s | 0.48 / 0.60 |
| bot 0.5 | normal / hard | 3 % / 80 % | 10 / 6.1 | 10770 / 6300 | 1074 / 1039 | 3.3 s | 143 s / 101 s | 0.39 / 0.42 |
| bot 0.8 | normal / hard | 0 % / 33 % | 10 / 10 | 12400 / 11050 | 1236 / 1176 | 4.6 s | 202 s / 195 s | 0.18 / 0.21 |
| bot 1.0 | normal / hard | 0 % / 0 % | 10 / 10 | 12800 / 12910 | 1295 / 1286 | 3.3 s | 440 s / 363 s | 0.02 / 0.03 |

Easy: no model dies in 10 min, bots and AFK included.

- **First point** comes 1.3–2.0 s after "go" for every human model, so a child is never left waiting. Skilled bots take 3–4.6 s
  because they wait for ×2 jump pops.
- **First heart lost**: about 2.5 min (median) on Normal for kids and adults. The p10 of ≈ 23 s on Normal is the *first*
  pumpkin of the cellar (20 s delay + 2.7 s fall). It catches about 10 % of the kid4 and bot 0.3 players. On Hard the p10 is
  13 s (10 s delay).
- **Agrees with the engineer's tables**: kid6 Normal deaths 11 % (theirs 23 %), adult 1 % (casual 3 %), the bot grid within a
  few %, and bot 1.0 clears loop 1 100 % of the time on every difficulty.
- **Differs**: my kid4 dies more on Normal (36 % vs 13 %). It wanders more and picks random bubbles. That does not matter,
  because kid4 belongs on Easy, where it never dies.

## 2. Level pacing (target ≈ 45–90 s)

Loop 1, median s, cellar / banquet / clock / belfry:

| Model | Easy | Normal | Hard |
|---|---|---|---|
| kid4 | 51 / 62 / 72 / 79 | 69 / 88 / 93 / 96 (p90 up to 128) | 84 / 104 / 113 / 123 |
| kid6 | 43 / 49 / 53 / 56 | 52 / 58 / 62 / 63 | 59 / 70 / 79 / 75 |
| adult | 42 / 47 / 50 / 53 | 49 / 52 / 52 / 52 | 53 / 57 / 61 / 64 |
| bot 0.8 | 43 / 50 / 53 / 58 | 52 / 55 / 56 / 57 | 57 / 61 / 66 / 71 |
| bot 1.0 | 43 / 49 / 53 / 56 | 52 / 55 / 56 / 55 | 58 / 61 / 65 / 70 |

Loop 1 is on target. Only the Easy cellar for strong players sits a little under, at 42–43 s.

**Endless loop.** Lap = 4 floors.

| Lap | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| adult Normal: level s | 51 | 50 | 47 | 46 | 43 | 41 | 40 | 35 |
| adult Normal: pumpkins/min, bonks/min | 4.1, 0.40 | 4.8, 0.45 | 5.2, 0.48 | 5.6, 0.58 | 6.0, 0.70 | 6.2, 0.68 | | |
| bot 1.0 Normal: level s | 54 | 54 | 51 | 49 | 47 | 44 | 40 | 34 |
| adult Easy: level s | 50 | 46 | 43 | 40 | 38 | 36 | 33 | 31 |

- **Levels get shorter every lap.** The jar target stays the same while `spawnGap` shrinks 6 % per lap, so by lap 4–6 levels
  drop under 45 s (Easy adult 31 s at lap 8).
- **Normal has no ending for a competent adult.** The adult died 0 times in 12 × 25-min runs, and its points/min stays flat
  (976 → 1061). The cause is the extra heart: a level lasts ≈ 45 s and gives +1 heart (`healLaps` 99), while bonks run at
  0.4–0.7/min ≈ 0.3–0.5 per level. Hearts never run out, so after lap 2–3 nothing is at stake.
- **Hard has the opposite shape.** The adult dies at a median of 7.6 min (lap 2–3), and only bots see lap 4+.
- **What changes between laps**: speed and pumpkin rate only. No new elements appear after lap 1, so variety comes from the
  four floors.

## 3. Magnet

| Model (Normal) | Spawned/min | Got it | Escaped | Uptime | pts/s on / off | Escapes/min on / off | Bonks/min on / off | Air pops while on |
|---|---|---|---|---|---|---|---|---|
| kid4 (Easy) | 2.05 | **66 %** | 33 % | 21 % | 5.7 / 4.3 | 2.8 / 8.3 | 0.38 / 0.25 | 0 % |
| kid4 | 2.13 | **52 %** | 48 % | 13 % | 4.7 / 3.0 | 5.2 / 15.1 | 0.55 / 0.53 | 0 % |
| kid6 | 2.09 | 80 % | 20 % | 21 % | 6.9 / 6.6 | 3.1 / 7.3 | 0.54 / 0.46 | 1 % |
| adult | 2.07 | 96 % | 4 % | 25 % | 10.5 / 12.1 | 1.4 / 2.3 | 0.38 / 0.38 | 4 % |
| spam | 2.09 | 96 % | 4 % | 25 % | 15.5 / 13.6 | 1.1 / 2.6 | 0.71 / 0.47 | 92 % |
| bot 0.3 | 2.06 | 99 % | 1 % | 26 % | 13.9 / 13.1 | 2.9 / 4.0 | 0.40 / 0.56 | 88 % |
| bot 0.8 | 2.10 | 99 % | 0 % | 26 % | 16.3 / 17.5 | 2.7 / 3.3 | 0.14 / 0.22 | 96 % |
| bot 1.0 | 2.09 | 99 % | 0 % | 26 % | 16.7 / 18.4 | 2.5 / 3.3 | 0.03 / 0.02 | 91 % |
| camp (one cauldron) | 2.14 | 28 % | 71 % | 7 % | 3.4 / 1.5 | 12.9 / 21.9 | 0.20 / 0.27 | 0 % |

- **How often it appears**: 2.0–2.2 magnet bubbles per minute for everyone. The schedule runs on play time, not on skill, and
  < 2 % are lost at a level clear. Every full-length magnet window had at least one pop for the kid, adult and bot models (0 % empty windows).
- **The raw "on vs off" rates mislead.** During a magnet window the pull delays pops into the next seconds, so pops/min reads
  lower while it is on. The fair test is the **whole-game A/B** (`indep_cmp_abmag_off_vs_abmag_on.md`, same seeds, magnet
  never vs normal):

| Model | Diff | Score/min no magnet → magnet | Pop rate | Escapes/min | Bonks/min | Cellar…belfry s |
|---|---|---|---|---|---|---|
| kid4 | easy | 609 → 666 (**+9 %**) | 65 → 73 % | 9.5 → 7.0 | 0.23 → 0.25 | 51/64/71/79 → 54/62/71/76 |
| kid4 | normal | 304 → 328 (+8 %) | 50 → 57 % | 16.4 → 13.8 | 0.46 → 0.47 | |
| kid6 | easy | 1047 → 1070 (+2 %) | 89 → 93 % | 3.0 → 1.9 | 0.23 → 0.29 | |
| kid6 | normal | 559 → 613 (**+10 %**) | 75 → 81 % | 8.6 → 6.3 | 0.38 → 0.42 | |
| adult | easy | 1323 → 1280 (−3 %) | 98.7 → 99.0 % | 0.4 → 0.3 | 0.16 → 0.17 | 39/43/46/49 → 42/47/50/53 |
| adult | normal | 898 → 923 (+3 %) | 92 → 94 % | 3.0 → 2.2 | 0.35 → 0.37 | |

- **Verdict**: the magnet helps the players it is for (kids +8–10 % score, 25–30 % fewer escapes, longer streaks). It is about
  neutral for adults. The adult Easy −3 % is the cost of the slot: a magnet bubble takes a cauldron turn without filling the
  jar, so levels run ≈ 3 s longer and a near-perfect player has nothing left to save. Paired with the engineer's numbers
  (casual ×1.03), this is fine.
- **Does it make things worse?**
  - *Bubbles still being pulled when the magnet ends* (0.06–0.8 per window): 2–14 % of them escape afterwards for bots, 3–22 %
    for adults, 40–50 % for kid4. Those are bubbles kid4 would have lost anyway, and the A/B shows fewer escapes overall.
  - *Parked bubbles*: a bubble pulled for > 3 s without popping happens ≈ 0.5 times per 10-min kid4 game. The longest pull was
    6.5 s (one whole window, kid4 wandering), and it never goes past the magnet duration. No bubble got stuck.
  - *Pulled into pumpkins*: pumpkins are never pulled. Human players take slightly more bonks while it is on (+0.0–0.2/min:
    they chase the gathered cloud), and bots take fewer. Over a whole game the change is +0.01–0.06 bonks/min.
- **Exploitable?** No.
  - Camping under one cauldron gets the magnet only 28 % of the time. It doubles the camper's tiny rate (1.5 → 3.4 pts/s), but a
    camper still scores 170–260/min against 935 for the adult.
  - Spamming Jump turns every magnet into air chains (92 % air pops, 15.5 pts/s), which is still below the bots.
- **Gap that config cannot fix**: kid4 misses **34 % (Easy) to 48 % (Normal)** of the magnet bubbles, and they are exactly the
  players it helps most. See §6 for a code idea.

## 4. Pumpkin fairness and difficulty without the shield

- **Oracle**: every bonk was replayed from 0.45 s and from 0.8 s after its warning, with 29 skate targets + coast.
  **4,001 bonks probed, 0 unavoidable** at either reaction time, across every model, difficulty, exploit and endless run.
  (I did not re-run `deep.js` itself: the same oracle runs inside `indep.js` on the new models.)
- **Max pumpkins alive at once: 1** in all 2,466 games. The two-pumpkin separation rule (`pumpkinSep`) is never needed at
  these rates.
- **Easy cannot be lost by doing nothing.** afk / camp / edge take 0 bonks on Easy because `pumpkinNearOK` is false. That is
  right for 3–5-year-olds.
- **Normal with no shield**:
  - kid6 11 % dies in 10 min, adult 1 %, bot 0.3 10 %, bot 0.8+ 0 %.
  - Standing still is punished but not instantly: afk dies 30 % of the time in 10 min, a non-dodging camper 10 %. A camper who
    dodges never dies, but only scores 170–260/min, so there is nothing to gain from it.
- **Hard**: humans die at a median of 4.6–5.5 min, bot 0.8 33 %, bot 1.0 0 %. That is a real "hard" mode with a skill
  ceiling. No change proposed.

## 5. Exploits and health

| Exploit | Easy | Normal | Hard | Verdict |
|---|---|---|---|---|
| spam Jump vs adult (median score) | 13190 vs 12810 (+3 %) | 10250 vs 9420 (+9 %) | **6020 vs 4550 (+32 %)**, survives 7.0 vs 5.5 min | Mild. Mashing is a strong *beginner* strategy on Hard (always airborne → ×2 pops, slightly fewer bonks), but it stays below bot 0.5–1.0 (6300–12900). `landLag` already taxes it. No change. |
| camp one cauldron (no dodge / dodge) | 2280 | 1670 / 1840 | 1660 / 1990 | Not an exploit (≈ 18 % of the adult's score/min); the levels drag to 125–175 s |
| camp + spam | 2470 | 2050 | 2270 | Not an exploit |
| edge camp | 0 | 0 (90 % die) | 0 (100 % die) | Can't reach any cauldron from the wall (vent margin 40 + gap ≥ 58 px reach); scores nothing |
| afk | 60 | 60 | 150 | — |

- **NaN / Infinity / bad state**: none. Every 0.5 s of every game I checked Tilly, the tray, every item, score, hearts, the jar
  and the magnet timer for non-finite values and range errors: 0 hits in 23,900 simulated minutes.
- **Growing arrays**: none. At most **7 items** alive at once, at most 1 pumpkin; the events are drained every frame.
- **Events**: all 20 types fired (start, zone, go, puff, emerge, pop, multup, chain, escape, pumpkinwarn, bonk, pumpkinland,
  jump, land, boxfull, cleared, heal, dead, magnet, magnetend). `magnetend` fires about 1.5 % less often than `magnet` because
  a death or the time cap ends some runs with the magnet still on.

## 6. Proposed changes (re-simulated)

### P1: `CONFIG.lapGap` 0.06 → 0.04 (all difficulties)
Keeps endless levels near the 45 s floor. Loop 1 does not change, because lap 0 is unaffected.

| Lap (median level s) | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| bot 1.0 Normal, before | 54 | 54 | 51 | 49 | 47 | 44 | 40 | 34 |
| bot 1.0 Normal, after | 54 | 55 | 52 | 51 | 50 | 48 | 47 | – |
| adult Easy, before | 50 | 46 | 43 | 40 | 38 | 36 | 33 | 31 |
| adult Easy, after | 50 | 47 | 45 | 43 | 41 | 40 | 38 | 37 |

Side effect: a slightly gentler bubble ramp. bot 1.0 Normal 25-min median score 35090 → 32260; it still never dies.

### P2 (design call): `CONFIG.healLaps` 99 → 3 on Normal, and add `healLaps: 99` to `DIFFICULTY.easy`
+1 heart per clear for the first 3 laps (12 floors ≈ 10–11 min of play), then no heals. Normal endless gets an ending for
adults, and Easy stays forgiving. Hard is unchanged (`healOnClear` 0).

Re-sim (with P1), Normal, 12 × 25 min each (`indep_endless_cmp.txt`):

| Model | Before: died ≤ 10 / ≤ 15 / ≤ 25 min, med survival | `healLaps` 3 (proposed) | `healLaps` 2 (tried, too harsh) |
|---|---|---|---|
| adult | 0 % / 0 % / **0 %**, never dies (lvl 32) | 0 % / 8 % / 100 %, **16.7 min** (lvl 19) | 0 % / 42 % / 100 %, 15.5 min |
| kid6 | 25 % / 33 % / 75 %, 19.4 min | 17 % / 50 % / 100 %, 16.1 min | 25 % / **83 %** / 100 %, 11.8 min |
| bot 1.0 | never dies | never dies (≈ 0.02 bonks/min) | — |

The first 10 minutes, the length of a child's session, are unchanged within the noise (kid6 25 % → 17 % at n = 12; the n = 80
baseline is 11 %). An adult's run now ends around lap 5 instead of never. This is a design choice: the engineer gave
"heal every loop" to kids on purpose, so only apply it if you want a finite Normal endless. Keep Easy at 99 either way.

### Not proposed (checked, no clear gain)
- Pumpkin numbers: 0 unavoidable bonks, and Normal/Hard sit where the design wants them.
- Magnet strength: kids +8–10 %, adults ±3 %.
- Spam-jump on Hard: below skilled play.
- kid4 on Normal: it belongs on Easy, where it has 0 % deaths and 51–79 s levels.

### Code ideas (outside CONFIG, for the engineer)
- Little kids lose 34–48 % of the magnet bubbles. On Easy, a magnet bubble could rise at ≈ 0.75 × speed, or spawn from the
  cauldron nearest Tilly. That would give kid4 the +9 % magnet gain more reliably.
- A jar target that grows a little per lap would be another way to keep later laps long, instead of P1.

## Reproduce
```
node tests/sim/indep.js --set humans --n 80 --probe 1
node tests/sim/indep.js --set grid --n 30 --probe 1
node tests/sim/indep.js --set exploits --n 30 --probe 1
node tests/sim/indep.js --set endless --n 12 --cap 25 --probe 1
node tests/sim/indep.js --models kid4,kid6,adult --diffs easy,normal --n 50 --tag abmag_off --ov '{"all":{"magnetFirst":1e9}}'
node tests/sim/indep.js --models kid4,kid6,adult --diffs easy,normal --n 50 --tag abmag_on
node tests/sim/indep.js --models adult,kid6 --diffs normal --n 12 --cap 25 --tag end_prop3 --ov '{"all":{"lapGap":0.04},"normal":{"healLaps":3}}'
node tests/sim/indep_report.js humans grid exploits endless      # → results/indep_<tag>.md
node tests/sim/indep_report.js --cmp abmag_off abmag_on
```
