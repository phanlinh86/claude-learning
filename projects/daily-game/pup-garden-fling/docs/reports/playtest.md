# Tinker's Puddle Fling — high-speed playtest report (2026-12-25)

Report only: nothing in `game/` was edited. Every game below was played headless in node (`tests/sim/lib.js`, a vm
sandbox with a fake `window`) at 60 fps simulated time, as fast as node runs. Proposed changes were patched at
runtime in a fresh sandbox (`variant()`), never in `world.js`.

How to reproduce (raw output is in `tests/sim/out/`):

| command | what it covers | CPU |
|---|---|---|
| `node tests/sim/playtest.js bots humans first magnet floors reach preview exploits` | the mechanics engineer's playtest (bots, humans, floor 1, magnet, pacing, reach, umbrella) | ≈ 9 min |
| `node tests/sim/extra.js audit preview stuck exploits flopfarm kid pace adult [--n=K] [--patch=E2,gate0]` | new checks: placement audit, preview vs real flight, invariants, exploits, kid/adult targets | ≈ 15 min |
| `node tests/sim/tune.js roof\|umbrella\|miss [--n=K] [--p=names]` | one floor at a time, candidate patches side by side | 2–15 min |

Players: `PGF.Bot` at skill 1 / 0.85 / 0.6 (and 0.2 for the stuck check). Human models from `lib.js`: **kid** (≈ 5–6 y,
thinks 2–4.5 s, σ 1.0 u, 12 % weak releases, 12 % random taps), **kid4** (≈ 4 y: thinks 2.5–5.5 s, σ 1.35 u, 20 % weak
releases, random angle 20–66°, never uses the umbrella on purpose), **adult** (casual, quick, reads the dots, smart
rescue umbrella), and the exploit players listed in §5.

## 1. Headline numbers (current build)

| target | result | verdict |
|---|---|---|
| Easy floor 1 forgiving for the kid model (≥ 95 % finish) | kid **100 %** finish (95 % of shots land), kid4 **100 %** (90 %); 0 game overs; 45 s / 61 s median | met |
| Normal fun for an adult, not trivially 100 % | adult lands 88 %, survives median ≈ 600–800 s (p10 330 s), only 14–25 % survive the 15-min cap | met |
| ≈ 45–90 s per floor at human pace | kid Easy 45 / 59 / 58 / **87** s; kid4 Easy 58 / 88 / 84 / **121** s; adult Normal 42 / 43 / 47 / 55 s | **roof too long for the kids on Easy** |
| time to first point | kid 5 s median (p90 7), kid4 7 s (p90 14) | fine |
| NaN / endless flights / shells left hanging | 0 violations in 45 games × 15 min (≈ 6 000 shots, every sub-step checked) | clean |
| preview vs real flight | max difference **0** (bit-identical) in 1 020 flights incl. magnetised flights; 0 outcome or shell-count mismatches | clean |
| magnet bubble placement | placed in 100 % of due shots; 0 % off-screen, in a HUD corner, on the pot; the perfect shot takes it 100 % | clean (one P3, §4) |

## 2. Bots and humans: survival and score (mortal, cap 900 s)

| player | diff | land | land shed / fern / pond / roof | survive s p10/50/90 | score p10/50/90 | level med |
|---|---|---|---|---|---|---|
| bot 1 | easy / normal / hard | 100 / 99 / 98 % | ≥ 97 % everywhere | 900 (all capped) | 3 888 / 3 757 / 3 595 (med) | 37 / 25 / 24 |
| bot 0.85 | easy | 95 % | 100 / 98 / 93 / 90 % | 900 (capped) | 3 103 | 35 |
| bot 0.85 | normal | 86 % | 94 / 91 / 85 / 77 % | 807 / 900 / 900 | 2 469 / 2 600 / 2 662 | 21 |
| bot 0.85 | hard | 86 % | 96 / 87 / 78 / 81 % | 139 / 397 / 663 | 372 / 1 053 / 1 744 | 9 |
| bot 0.6 | easy | 76 % | 87 / 77 / 73 / 69 % | 900 (capped) | 2 107 | 27 |
| bot 0.6 | normal / hard | 76 / 73 % | 92 / 64 / 56 / — | 93 / 73 (med) | 209 / 142 | 2 / 1 |
| kid | easy | 72 % | 90 / 72 / 67 / 60 % | 900 (all capped) | 1 139 / 1 171 / 1 179 | 14 |
| kid | normal | 67 % | 75 / 48 % | 68 / 123 / 155 | 62 / 127 / 181 | 1 |
| kid4 | easy | 56 % | 76 / 61 / 55 / 39 % | 376 / 847 / 900 | 297 / 669 / 751 | 7 |
| kid4 | normal | 55 % | 55 % | 75 / 90 / 117 | 41 / 67 / 87 | 0 |
| adult | easy | 98 % | 100 / 100 / 99 / 93 % | 900 (capped) | 2 790 | 31 |
| adult | normal | 87 % | 97 / 95 / 86 / 73 % | 579 / 801 / 900 | 1 520 / 1 921 / 2 311 | 15 |
| adult | hard | 86 % | 100 / 94 / 79 / 70 % | 137 / 193 / 404 | 325 / 469 / 921 | 3 |

Normal is a real game for an adult (the roof at 73 % is the wall); Hard ends after ≈ 3 minutes for a casual adult.
Kids belong on Easy (the default): kid4 on Normal loses on floor 1 in 57 % of games.

## 3. Pace: seconds per floor (immortal, first loop, 18 games per row)

| player | diff | shed | fern | pond | roof |
|---|---|---|---|---|---|
| kid | easy | 45 s, 91 % | 59 s, 79 % | 58 s, 75 % | **87 s**, 56 % (p90 104) |
| kid4 | easy | 58 s, 89 % | 88 s, 63 % | 84 s, 62 % | **121 s**, 46 % (p90 175) |
| adult | easy | 27 s, 100 % | 28 s | 29 s | 29 s |
| adult | normal | 42 s, 100 % | 43 s, 99 % | 47 s, 93 % | 55 s, 80 % |
| adult | hard | 41 s, 100 % | 43 s, 96 % | 54 s, 79 % | 71 s, 66 % |

Why the kids stall on the roof (`tune.js miss`): misses are mostly **short** (kid 30 % short vs 9 % long, kid4 36 % vs 18 %)
and the Easy roof's one cloudlet bonks 0.12–0.15 times per shot (there is no cloudlet on any earlier Easy floor).
Less drift (`easy.ampK` 0.5 → 0.3) did nothing (the kid models don't lead the pot anyway).
Adult Easy (27–29 s) and adult Normal floors 1–2 (42–43 s) are a little under 45 s; left alone on purpose — Easy is the
kids' mode, and Normal 9 → 10 landings would only make floor 1 harder for kids who pick Normal.

## 4. Magnet power-up

| player | diff | bubbles offered / 10 min | picked | flights magnetised | shells per plain → magnet flight |
|---|---|---|---|---|---|
| kid | easy / normal / hard | 17.0 / 14.0 / 11.4 | 85 / 80 / 89 % | 54 / 42 / 38 % | 2.42 → 7.30 / 2.38 → 6.63 / 2.38 → 6.01 |
| kid4 | easy | — | 66 % (mortal games) | — | 1.69 → 6.83 |
| adult | easy / normal / hard | 25.8 / 21.2 / 17.6 | 97 / 97 / 99 % | 59 / 49 / 42 % | 3.46 → 7.64 / 3.43 → 7.41 / 3.29 → 7.27 |
| bot 1 | easy / normal / hard | 30.0 / 25.4 / 22.0 | 100 / 98 / 99 % | 60 / 50 / 43 % | 4.67 → 7.72 / 4.49 → 7.75 / 4.30 → 7.65 |
| bot 0.6 | easy / normal / hard | 33.2 / 26.0 / 21.8 | 72 / 82 / 81 % | 49 / 43 / 35 % | 2.55 → 7.14 / 2.65 → 6.85 / 2.55 → 6.42 |

- The magnet roughly **triples a kid's shells per flight** (2.4 → 7.3) and doubles an adult's; almost every shell on a magnet
  flight is pulled. Pull → collect 0.33 / 0.38 / 0.47 s (p10 / med / p90), a visible curve.
- About half of all flights are magnetised (cycle = 3 magnet flings + `magnetEvery − 1` plain shots). Generous, but it is
  the twist and kids love it; no change proposed.
- Ignoring the magnet costs an adult ≈ 5 % points/min (146 vs 154 on Normal; the bubble sits on the shell arc, so it is
  still picked up by accident in 42 % of flights); "farming" it (always along the arc) gains ≈ 2–9 %. Not an exploit.

Placement audit (`extra.js audit`, 1 440 forced due shots, 12 levels × 3 diffs, re-run with the patches below — same):

| check | easy | normal | hard |
|---|---|---|---|
| bubble placed when due | 100 % | 100 % | 100 % |
| off-screen / HUD corner / on the pot | 0 / 0 / 0 % | 0 / 0 / 0 % | 0 / 0 / 0 % |
| inside a cloudlet at spawn | 0 % | 0 % | 0 % |
| a cloudlet drifts across the (static) bubble within 6 s | 1 % | 5 % | 11 % |
| … at the moment the perfect shot passes it | 0 % | 0 % | 0 % |
| perfect shot takes it: parked pot / live drifting pot | 100 / 100 % | 100 / 100 % | 100 / 100 % |
| skill-1 bot finds a plan through it (and landing) | 100 % (100 %) | 99 % (97 %) | 97 % (94 %) |
| magnet extra shells per bubble shot | 2.50 | 2.50 | 2.49 |
| nearest shell to the bubble | ≥ 0.77 u (no overlap: radii 0.4 + 0.35) | | |
| shells spawned overlapping a cloudlet | 0 % | 3 % | 4 % |

P3 (visual only, no gameplay effect): on Normal/Hard a sleepy cloudlet sometimes drifts over the magnet bubble or a shell
(it never blocks the perfect shot). The renderer should draw the bubble and shells above cloudlets, or the world could
skip shell spots within `CLOUDLET_R + 0.4` of a cloudlet at spawn.

## 5. Exploits

| strategy | result | exploit? |
|---|---|---|
| **One fixed pull for every shot** (best per floor, 60 random pot spots) | Easy: 100 / 95 / 95 / 87 % land; Normal 100 / 73 / 67 / 58 %; Hard 100 / 70 / 63 / 53 % | Easy needs almost no aiming (by design for 3–5 y). On Normal/Hard it dies on floor 2–3 |
| same pull in real mortal games (45° at the floor-1 pot centre) | Easy survives median 621 s (level 18!); Normal 94 s; Hard 58 s | Easy only — fine for toddlers, note for designers |
| **Always max pull**, aim by angle (steep lobs) | lands 82 % on every difficulty, but score and survival far below the adult (Normal: 115 s, score 164 vs 1 921) — few shells, no hearts back; apex ≤ 8.1 u stays on screen | no |
| **Umbrella spam** (tap every frame) | adult Normal 41 % land vs 80 % never popping; kid4 Easy roof 42 % vs 54 % | a **trap**, not an exploit — and toddlers do tap-spam (fix below) |
| Smart rescue umbrella | Normal 88 % vs 80 % never popping; Hard 82 vs 72 % | the umbrella is worth learning |
| **Ignoring the magnet** / **magnet farming** | −5 % / +2–9 % points/min (§4) | no |
| **Flop farming** (weak flings onto the crates = free retry) | a flop can grab a shell in 77 % and the bubble in 76 % of shots, but a farmer scores **half** the points/min (79 vs 154 Normal), and grabbing the bubble on a flop wastes a magnet fling; Hard survival +30 % at most | no (harmless for kids — a weak fling still finds a shell) |

## 6. Recommended changes (each proven by re-simulation)

### 6.1 Easy late floors for the kids — `DIFF.easy`
| key | old → new | why |
|---|---|---|
| `DIFF.easy.hwK` | **1.4 → 1.5** | kids miss short; a wider pot on every Easy floor. Floor-1 pot left edge 8.4 − 3.375 = 5.025 u, still > `HILL_X + 0.4` = 5.0 (unit test `pot clear of the crate stack`; 1.55 would break it) |
| `DIFF.easy.cloudletK` | **−1 → −2** | removes the one cloudlet on the Easy roof (the only cloudlet a first-loop Easy player meets; Easy loops ≥ 2 also get 0). Optional trade-off: Easy loses the bonk moment entirely; take just `hwK` if you want to keep it |

Re-sim (`tune.js roof --n=3`, 36 games per cell, one floor at a time, immortal):

| patch | kid fern | kid pond | kid roof | kid4 fern | kid4 pond | kid4 roof | adult Normal / Hard roof |
|---|---|---|---|---|---|---|---|
| current | 56 s, 79 % | 61 s, 71 % | 77 s, 60 % | 84 s, 66 % | 93 s, 60 % | 121 s (p90 175), 45 % | 80 / 72 % |
| hwK 1.5 | 56 s, 79 % | 61 s, 73 % | 70 s, 64 % | 83 s, 69 % | 89 s, 60 % | 108 s (p90 172), 49 % | unchanged |
| cloudletK −2 | 56 s, 79 % | 61 s, 71 % | 67 s, 65 % | 84 s, 66 % | 93 s, 60 % | 108 s (p90 147), 50 % | unchanged |
| **both** | 56 s, 79 % | 61 s, 73 % | **64 s, 69 %** | 83 s, 69 % | 89 s, 60 % | **98 s (p90 147), 54 %** | unchanged |

Pace with both + 6.2 (`extra.js pace --n=3 --patch=E2,gate0`): kid Easy 45 / 57 / 55 / **61** s (roof was 87),
kid4 58 / 75 / 88 / **108** s (was 121); adult Normal / Hard unchanged (42 / 43 / 47 / 55 and 41 / 43 / 55 / 71 s).
Easy floor 1 after the patch: kid 100 % finish (95 % land), kid4 100 % (92 %, was 90 %), first point 5 / 7 s.
Tried and rejected: `easy.ampK` 0.5 → 0.3 (no effect), `LEVELS[3].hw` 1.15 → 1.3 (same gain for kids but makes the
Hard roof easier: adult 69 → 75 %).

### 6.2 Umbrella only once Tinker is falling — `puff()` gate (a one-line code change, not a table value)
`DESIGN`/`world.js` say the umbrella opens "only once Tinker has stopped shooting up", but the code allows it from
`vy ≤ PUFF_VY` (3.2 u/s, i.e. still rising, ≈ 0.36 s before the apex). A child who taps all through the flight pops it
early, which kills ≈ 30 % of the horizontal speed while he is still going up → short splash.
Change (both places, so preview / predictShot stay identical to the live flight):
- `puff()`: `if (n.vy > vy) return false;` → `if (n.vy > 0) return false;`
- `_simulate()` (puffAt): `f.vy <= pv` → `f.vy <= 0`
(i.e. a new key `CONFIG.PUFF_GATE_VY` = 0, today effectively 3.2.) The pop still sets `vy = PUFF_VY`.

Re-sim (`tune.js umbrella`, land rate, 8 games per cell, immortal, one floor):

| patch | kid4 Easy fern: never / spam | kid4 Easy roof: never / spam | adult Normal pond: never / smart / spam | adult Normal roof: never / smart / spam | bot 0.85 Normal roof |
|---|---|---|---|---|---|
| current | 72 / 68 % | 54 / **42 %** | 86 / 90 / **28 %** | 63 / 79 / **18 %** | 77 % |
| **gate vy ≤ 0** | 72 / 71 % | 54 / **54 %** | 86 / 90 / **70 %** | 63 / 79 / **53 %** | 76 % |
| PUFF_VY 3.2 → 2.6 | 72 / 68 % | 54 / 45 % | 86 / 90 / 38 % | 63 / 78 / 30 % | 78 % |
| gate + PUFF_VY 2.4 | 72 / 73 % | 54 / 52 % | 86 / 90 / 81 % | 63 / 83 / 65 % | 75 % |
| PUFF_DRAG 0.8 → 1.6 | 72 / 35 % | 54 / 18 % | 86 / 91 / 2 % | 63 / 79 / 2 % | 78 % |

The gate makes tap-spam harmless for a toddler (roof 42 → 54 % = the same as never tapping) while the smart umbrella
keeps its full value (90 / 79 %) and spam stays worse than skill for adults (no new exploit). "Gate + PUFF_VY 2.4" makes
spam on the Normal roof *better* than never popping (65 vs 63 %), so not that one. More drag makes spam much worse.
Adult Normal mortal with the gate (36 games): land 88 % (same), survive median 594 s vs 699 s current, p10 364 vs 332,
15-min survival 17 vs 14 % — within noise. Re-checked with the gate: preview == real 0 difference, 0 stuck states.

### 6.3 No change (checked)
- `LEVELS`, Normal/Hard `DIFF`, `MAG_*`, `magnetEvery`: Normal is fun and not trivial; the magnet is frequent but that is the twist.
- Steep max-pull lobs stay on screen (apex ≤ 8.1 u + umbrella); `MAX_FLIGHT` 8 s never reached (longest flight 5.8 s).

## 7. Stuck-state check (extra.js stuck)
5 players (bot 1 / 0.6 / 0.2, kid4, spam) × 3 diffs × 2 games × 15 min = 7.5 sim hours, ≈ 6 300 shots, every 1/120 s step:
no NaN (Tinker, pot, score, shells), no flight > `MAX_FLIGHT`, no pulled shell still hanging at a new shot, no pulled
shell while aiming, `magnetShots` always 0–3, never a bubble while a magnet is active, `magnetOn` always matches while
aiming, ≤ 10 shells on screen. Same with the patches.
