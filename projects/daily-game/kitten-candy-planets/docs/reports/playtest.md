# Fizz's Candy Planets — high-speed playtest report (2026-12-09)

Report-only: nothing in `game/` was changed. All numbers come from the headless world (`game/js/world.js`) driven at
60 fps in node, ≈ 6 000 simulated games / 100+ simulated hours.

Re-run:

```
node tests/sim/playtest.js [bots humans first gravity reach preview exploits pacing] [--patch]   # before → after
node tests/sim/extra.js [feel adapt meteors hearts exploits loops first humans pace] --var=current,patch [--n=4]
node tests/sim/unit-with-patch.js          # the unit suite against the recommended patch (in memory)
```

New in this pass: `tests/sim/extra.js` (gravity "feel", a result-only learner, meteor bump rates, hearts economy,
exploit scripts, loops, a 100-game planet-1 test, whole-game reach) and the candidate / recommended patch in
`tests/sim/patch.js` (`DATA.*`, `PATCH`).

Player models (in `tests/sim/lib.js`, plus `extra.js`):

| model | what it is |
|---|---|
| `kid` | 5–6 years: thinks 2–4.5 s, aim error σ 1.0 u (×1.7 on the first shot), 12 % weak releases (60–85 % of the pull), taps zoom at random 12 %, ignores planet gravity when the dots do not reach the pad |
| `kid4` | ≈ 4 years: σ 1.35 u, 20 % weak releases, 8 % cancels |
| `adult` | casual adult: reads the dots (fits the curve), ±0.45 u, half-leads the drifting pad, rescue zoom 60 % |
| `blind` | adult who reuses the PREVIOUS planet's feel and never looks at the dots |
| `Adapt` (extra.js) | ignores the dots, starts each planet with the last planet's gravity, re-fits after each shot from where Fizz came down |
| `spam` | 0.15–0.3 s think, fast drag, zoom every frame |
| scripts | `maxpull` (always full pull + zoom), `weak` / `weakzoom` (just over PULL_MIN), `idle` (never shoots), `solnow` (fires the gem arc instantly), `waitlong` (gem arc after 30 s) |
| bots | `KCP.Bot` skill 1 / 0.85 / 0.6 (and 0.4 in spot checks) |

## 1. Verdict in one paragraph

The twist works: the same pull lands 3.6 u apart between Gumdrop and Cocoa (more than a whole pad), a player who
ignores the dots drops from 100 % on Sprinkle Moon to 22–38 % on Gumdrop/Cocoa, while a player who reads the dots or
learns from one miss is back above 85 % by shot 2–3. Nothing stalls, no NaN, no flight over 8 s, no way to score
without risk. The problems are all on **Easy for small kids**: a ≈ 4-year-old loses the game ON PLANET 1 in 28–37 %
of games, and a 5–6-year-old on Easy only reaches the Nebula in 48 % of games (dies on Cocoa at ≈ 3 min); on Easy the
Nebula's two meteors swallow ≈ 20 % of a kid's shots. Adult Normal pacing sits just under the 45–90 s target
(40–53 s). Five data changes fix all of it (§9) and are proven below.

## 2. Bots and humans — survival, score, landing (current game)

Mortal games, cap 900 s (`playtest.js bots humans`, 12–14 seeds per row; s/planet = first loop):

| player | diff | land | land spr / gum / coc / neb | survive s p10 / 50 / 90 | score p10 / 50 / 90 | level med | s/planet | 1st point s |
|---|---|---|---|---|---|---|---|---|
| bot 1 | easy / normal / hard | 100 / 99 / 98 % | ≥ 96 % everywhere | never dies | ≈ 3 100–3 200 | 36 / 26 / 23 | 24 / 33 / 38 | 1.7 |
| bot 0.85 | easy | 90 % | 93 / 91 / 89 / 85 | never dies (900) | 2 067 / 2 098 / 2 178 | 31 | 27 | 1.8 |
| bot 0.85 | normal | 87 % | 93 / 88 / 86 / 79 | 132 / 316 / 499 | 295 / 711 / 1 121 | 8 | 38 | 1.9 |
| bot 0.85 | hard | 84 % | 91 / 85 / 78 / 73 | 77 / 143 / 289 | 140 / 311 / 628 | 3 | 42 | 1.9 |
| bot 0.6 | easy | 72 % | 79 / 70 / 65 / 72 | 78 / 173 / 520 | 101 / 229 / 784 | 4 | 35 | 2.2 |
| bot 0.6 | normal | 70 % | 71 / 68 / 71 / — | 26 / 53 / 111 | 23 / 73 / 176 | 1 | 42 | 1.9 |
| bot 0.4 | easy / normal / hard | 66 / 56 / 57 % | | 117 / 28 / 28 (med) | 139 / 21 / 23 (med) | 2 / 0 / 0 | | |
| kid | easy | 67 % | 71 / 74 / 64 / 47 | 93 / 202 / 276 | 35 / 146 / 215 | 3 | 61 | 6.3 |
| kid | normal | 63 % | 65 / 58 / — / — | 40 / 74 / 125 | 8 / 52 / 92 | 0 | 77 | 6.7 |
| kid4 | easy | 58 % | 57 / 64 / 56 / — | 82 / 140 / 238 | 15 / 69 / 140 | 1 | 81 | 11.7 |
| adult | easy | 93 % | 97 / 97 / 94 / 86 | never dies | 1 822 / 1 920 / 1 988 | 28 | 30 | 2.7 |
| adult | normal | 88 % | 96 / 92 / 84 / 77 | 148 / 371 / 665 | 288 / 703 / 1 235 | 8 | 42 | 2.7 |
| adult | hard | 85 % | 98 / 89 / 77 / 62 | 103 / 156 / 344 | 181 / 306 / 590 | 3 | 47 | 2.7 |
| spam | easy / normal / hard | 76 / 78 / 74 % | 86→62 (easy) | 287 / 71 / 47 (med) | 613 / 159 / 101 (med) | 11 / 2 / 1 | 24–35 | 1.0 |
| blind | easy / normal / hard | 66 / 76 / 76 % | 100 / 75 / 9 / — (easy) | 91 / 65 / 71 (med) | ≈ 110–125 | 1–2 | 31–43 | 2.7 |

Time to first point: adult 2.7 s, kid 5.5–6.3 s, kid4 7–12 s (the slow think time; the first shot lands 55–70 %).

Whole game, 64 games per row (`extra.js humans --n=4`):

| model | diff | survive med s | score med | level med | reached Nebula / finished it | never die (900 s) |
|---|---|---|---|---|---|---|
| kid | easy | 194 | 143 | 2 | **48 % / 19 %** | 0 % |
| kid4 | easy | 135 | 64 | 1 | **5 % / 0 %** | 0 % |
| adult | easy | 900 | 1 904 | 28 | 100 / 98 % | 97 % |
| adult | normal | 337 | 691 | 7 | 98 / 69 % | 0 % |
| adult | hard | 169 | 327 | 3 | 66 / 19 % | 0 % |

## 3. Planet 1 for kids

100 games per row, first planet only (`extra.js first`); `playtest.js first` (60 games) agrees within noise:

| model | diff | finishes planet 1 | **game over on planet 1** | s to finish med (p90) | land |
|---|---|---|---|---|---|
| kid (5–6) | easy | 98 % | **2 %** | 60 (75) | 73 % |
| kid (5–6) | normal | 18 % | 82 % | 75 (81) | 57 % |
| kid4 (≈ 4) | easy | 72 % | **28 %** (37 % in the 60-game run) | 79 (97) | 61 % |
| kid4 | normal | 3 % | 97 % | 86 (87) | 40 % |

Easy is the default (`main.js` first run), so a 5–6-year-old is fine on planet 1, but a younger sibling loses on the
very first planet in about one game in three — the most important thing to fix for a kids' game. Normal is not for
under-7s (expected; the Settings copy could say "Easy = little kids").

## 4. Is the gravity change felt? Do players adapt?

The same pull on every planet (`extra.js feel`, landing at pad height):

| pull | Sprinkle 0.85 | Gumdrop 0.6 | Cocoa 1.3 | Nebula 1.0 |
|---|---|---|---|---|
| 0.85 u @ 45° | 8.1 u, 1.42 s | 9.4 u, 1.83 s | 6.9 u, 1.05 s | 7.6 u, 1.27 s |
| 1.03 u @ 45° | 10.5 u, 1.62 s | **12.3 u, 2.10 s** | **8.7 u, 1.19 s** | 9.7 u, 1.44 s |
| 1.20 u @ 45° | 13.1 u, 1.82 s | 15.6 u, 2.37 s | 10.7 u, 1.32 s | 12.1 u, 1.61 s |

Gumdrop vs Cocoa: +3.6 u range and 1.8× the hang time for the same pull — bigger than the whole Normal pad (2.6–3.2 u).
Clearly felt.

Landing rate by shot number on each planet, Normal (`extra.js adapt`, 30 games, the learner never looks at the dots):

| player | planet | shot 1 | shot 2 | shot 3 | shot 4 | shot 5+ |
|---|---|---|---|---|---|---|
| never learns | gumdrop | 47 % | 23 % | 33 % | 43 % | 39 % |
| never learns | cocoa | 37 % | 30 % | 14 % | 24 % | 22 % |
| learns from results | gumdrop | 47 % | **87 %** | 97 % | 100 % | 99 % |
| learns from results | cocoa | 0 % | **74 %** | 85 % | 97 % | 90 % |
| learns from results | nebula | 37 % | 58 % | 71 % | 54 % | 76 % |

`playtest.js gravity` (Normal, immortal, per level): blind adult 98 % → 39 % → 1 % → 37 % on planets 1–4, dot-reading
adult 98 / 91 / 84 / 67 %. So: the first shot after a planet change usually misses if you go by feel, **one miss is
enough to re-learn**, and the dots carry the twist for anyone who looks. Good design; no change needed.

## 5. Gem arcs, preview, meteors

- Gem arcs (`playtest.js reach`, 320 shots/diff): 0 % fallback, 3.8–3.9 arc gems per shot, the solution arc collects
  all and lands 100 % (parked pad); released 4 s late on a drifting pad it still lands 87 % (easy) / 69 % (hard). Every
  pad position reachable with a full pull on every planet and loop (≥ 4 u spare); the softest pull reaches ≤ 4.0 u
  (pad edge ≥ 5.0). Gems per shot in play: adult 3.4, kid 2.2, kid4 1.9.
- Preview: on Easy the dots reach the landing 86–100 % on Sprinkle/Gumdrop/Cocoa; on the Nebula only 9 % (21 dots ×
  0.06 s = 1.26 s < 1.5 s flight) — but Nebula is g 1.0 so even a "normal gravity" guess is exact (error 0.01 u).
  Hard Gumdrop: 0 % visible, a kid's normal-g extrapolation is off by 0.62 u (p90 1.56) — fine for Hard.
- **Meteor bumps** (`extra.js meteors`, immortal 480 s, bumps per 100 shots):

| player | diff | Cocoa | Nebula | bumped shots that still land |
|---|---|---|---|---|
| kid | easy | 13.8 | **23.8** | 18 % |
| kid | normal | 8.0 | 26.1 | 9 % |
| adult | easy | 7.2 | 21.4 | 50 % |
| adult | normal | 7.9 | 22.2 | 40 % |
| adult | hard | 19.3 | 39.3 | 20 % |
| bot 0.85 | normal | 13.2 | 18.9 | 40 % |
| bot 1 | normal | 0.5 | 1.5 | 100 % |

  The perfect arc avoids meteors (bot 1: < 2 %), so meteors only punish imprecise shots — as intended — but on Easy a
  kid loses ≈ 20 % of Nebula shots to the two meteors and only 18 % of bumped shots still land. That is the main reason
  the kid's Nebula rate is 47 %.

## 6. Hearts economy (`extra.js hearts`, mortal, 900 s cap, 12 games)

| player | diff | hearts lost | gained | gems/shot | gain / loss per min | never die | survive med s |
|---|---|---|---|---|---|---|---|
| kid | easy | 9.3 | 4.3 | 2.19 | 1.11 / 2.57 | 0 % | 200 |
| kid4 | easy | 7.3 | 2.3 | 1.89 | 0.70 / 2.82 | 0 % | 147 |
| adult | easy | 12.5 | 12.0 | 3.40 | 0.80 / 0.83 | 100 % | 900 |
| adult | normal | 8.0 | 5.0 | 3.37 | 0.73 / 1.35 | 0 % | 338 |
| adult | hard | 5.8 | 2.8 | 3.33 | 0.73 / 1.76 | 0 % | 153 |
| bot 0.85 | easy / normal / hard | | | 3.5–3.6 | 1.34 / 1.38 · 1.35 / 2.21 · 1.07 / 2.66 | 100 / 0 / 0 % | 900 / 279 / 141 |

`heartEvery` 12 on Easy gives an adult a heart per ≈ 3.5 shots (immortal), but a kid collects 35 % fewer gems
(2.2/shot) and so gets a heart back only every ≈ 5.5 shots while missing one in three: −1.5 hearts/min net. Normal and
Hard are balanced for adults (a careful adult lives 5–6 min on Normal).

## 7. Loops after planet 4 (`extra.js loops`, Normal, immortal, until level 16)

| player | loop | land | land % spr / gum / coc / neb | s/planet med |
|---|---|---|---|---|
| adult | 0 | 93 % | 100 / 97 / 94 / 82 | 40 |
| adult | 1 | 85 % | 100 / 94 / 85 / 67 | 42 |
| adult | 2 | 79 % | 90 / 85 / 81 / 65 | 48 |
| adult | 3 (cap) | 76 % | 89 / 75 / 80 / 65 | 49 |
| bot 0.85 | 0 → 3 | 89 → 81 % | | 37 → 42 |

A gentle, monotone ramp that plateaus at `LOOP_CAP` 3 (level 12+); Sprinkle Moon's pad starts drifting in loop 1 and a
meteor appears on Sprinkle/Gumdrop from loop 2 (3.4–10 bumps/100 shots). No loop is unreachable; bots at skill 1 play
forever (score grows ≈ 210 pts/min, no overflow, no NaN).

## 8. Exploits and stalls (`extra.js exploits`, `playtest.js exploits`)

| script | diff | survive med s | score mean | land / flop / plop | verdict |
|---|---|---|---|---|---|
| maxpull (+zoom) | easy / hard | 19 / 12 | 11 / 5 | 14 / 0 / 86 % · 0 / 0 / 100 % | full pull overshoots (reach 20–33 u > 17.5): suicide |
| weak fling | easy / hard | 71 / 31 | 1 / 0 | 1 / 84 / 15 % | flops on the hill are free retries but score nothing; 15–20 % fall short of the pad (heart) |
| weak + zoom spam | easy / hard | 44 / 25 | 3 / 0 | 5 / 66 / 29 % | worse |
| idle (never shoots) | both | 600 | 0 | — | no stall, no NaN, nothing happens: fine |
| fire the gem arc after 30 s | easy / hard | 600 | ≈ 210 | 97–100 % land | waiting does not break the arc; just slow |
| spam model | easy | 287 | 613 | 76 % land | 131 pts/min ≈ adult 128: spamming is not faster per minute and dies ≈ 5× sooner on Normal (71 vs 371 s) |
| zoom use (immortal) | e / n / h | | | smart 94 / 86 / 77 % · never 90 / 79 / 68 % · spam 90 / 79 / 70 % | zoom is worth using, spamming it gains nothing |

No exploit found. No `bad` flags (NaN, flight > MAX_FLIGHT + 1 s) in any of ≈ 6 000 games.

## 9. Proposed changes (data only) and measured gains

All five are plain `DIFF` / `LEVELS` values; no code changes. They are `PATCH` in `tests/sim/patch.js`.

| # | change (key: old → new) | why |
|---|---|---|
| 1 | `LEVELS[0].hw` (Sprinkle Moon): **1.6 → 1.8** | planet 1 easy for a 4–6-year-old on every difficulty (pad 4.8 → 5.3 u wide on Easy) |
| 2 | `DIFF.easy.hearts`: **5 → 6** | one more mistake allowed for small kids |
| 3 | `DIFF.easy.heartEvery`: **12 → 8** | kids catch 2.2 gems/shot, not 3.4: hearts must come back faster for them |
| 4 | `DIFF.easy.meteorK`: **0 → −1** | Easy: Cocoa 1 → 0 meteors, Nebula 2 → 1 (loop 2+ Sprinkle/Gumdrop stay meteor-free) |
| 5 | `DIFF.normal.landings`: **8 → 9** | adult Normal planets 40–53 s → 45–64 s (target 45–90) |

Before → after (same seeds):

| metric | before | after | source |
|---|---|---|---|
| kid4 game over on planet 1, Easy | 28 % (37 % in 60-game run) | **3 %** | extra.js first (100 g), playtest.js first |
| kid game over on planet 1, Easy | 2 % (5 %) | **2 % (0 %)** | same |
| kid4 net hearts lost on planet 1, Easy | 3.0 | 1.8 | playtest.js first |
| kid Easy: reached Nebula / finished it | 48 % / 19 % | **92 % / 61 %** | extra.js humans, 64 games |
| kid Easy: survival median | 194 s | **372 s** | same |
| kid4 Easy: reached Nebula | 5 % | 27 % | same |
| kid Easy Nebula landing | 47 % | 52 % | playtest.js humans |
| kid Easy meteor bumps / 100 shots, Cocoa / Nebula | 13.8 / 23.8 | **0 / 11.1** | extra.js meteors |
| adult Normal s/planet (spr / gum / coc / neb) | 40 / 47 / 43 / 53 | **44 / 49 / 47 / 61** | extra.js pace (12 games) |
| adult Normal survival median / level | 337 s / 7 | 367 s / 7 | extra.js humans, 64 games |
| adult Easy | never dies, 30 s/planet | unchanged | |
| Hard (all players) | | unchanged (within noise) | |
| bot 0.85 Normal survival median | 316 s | 266 s (12 seeds, noisy; more landings per planet → reaches the loops later) | playtest.js bots |
| gem arcs: late release still lands, Easy | 87 % | 95 % | playtest.js reach |
| gravity felt: blind adult spr / gum / coc | 98 / 39 / 1 % | 100 / 38 / 1 % | playtest.js gravity (twist intact) |

Alternatives that were measured and rejected:

| variant | kid4 game over on planet 1 (Easy) | kid Easy reached Nebula | why not |
|---|---|---|---|
| `LEVELS[0].hw` 2.0 | 5 % | — | pad sprite gets tall (h = w/2): 6.0 u wide on Easy, crowds the sky |
| `DIFF.easy.hearts` 6 alone | 17 % | — | not enough alone |
| `DIFF.easy.heartEvery` 8 alone | 19 % | 63 % (32 games) | not enough alone |
| `DIFF.easy.hwK` 1.6 | — | 63 % (32 games) | widens every Easy pad, including later loops; planets feel the same |
| `DIFF.easy.meteorSpeedK` 0.5 | — | no change | slower meteors do not reduce bumps |
| without #2 (hearts 6) | 12 % | 56 % (16 games) | keep #2 |

## 10. Follow-ups for the team (not data)

1. `tests/unit/run.js` line 432 hard-codes `[W.DIFF.easy.hearts, …] = [5, 3, 3]`; with change #2 it must read
   `[6, 3, 3]`. That is the only unit failure (`node tests/sim/unit-with-patch.js`: 25/26 → 26/26 after that edit;
   "first planet is easy for a 6-year-old" passes with shot 1 83 %, shot 3+ 88 %).
2. HUD: 6 hearts span 14 + 6 × 32 = 206 px from the left inset (5 hearts: 174 px); the score / gem / gravity pills are
   150 px wide. Visual tester should check 667 × 375 portrait/landscape.
3. Update `docs/MECHANICS.md` §4 DIFF / LEVELS tables (and §7 numbers) after applying. `docs/DESIGN.md` §5 still says
   "VEXP ≈ 0.35" while the code (and MECHANICS) use 0.2 — stale line.
4. Optional UX: label Easy "little kids" in Settings — Normal ends on planet 1 for a 5–6-year-old in 68–82 % of games.
5. `CLAUDE.md` in this folder still describes "Nubi's Farm Fling" (forked header) — should be rewritten for Fizz.

Not verified: real touch input (the models drag at fixed speeds), how readable the dots are on a phone in sunlight,
anything audio/visual.
