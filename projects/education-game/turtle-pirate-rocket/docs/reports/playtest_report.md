# High-speed playtest — Coco's Coconut Rocket (2026-12-08)

Role: high-speed playtester (report + propose; no game code edited). All numbers are game seconds from headless sessions that drive only the
public input API (`pointerDown/Move/Up`, 1/30 s frames, 5 viewports, EN/VI alternating). Each run is reproducible from `tests/sim/`
(see the end of this report). **≈ 3 400 headless sessions + 6 browser sessions in total.**

## 1. Verdict
- **No stuck play.** 0 rounds > 120 s for any engaged model, 0 stuck states (no change for 200 s), 0 NaN, 0 off-screen, 0 bad docks, across
  every age 3–7 × model, before and after the proposed changes. The browser at ×8 speed finished 6/6 sessions with 0 page errors.
- **Pacing is on target** for a typical 4-year-old: chapter **93 s** [p10–p90 82–106], session **6.4 min** (p90 6.9). A child can act the moment
  the question starts (ask/next → play = 0.00 s in every run); the voice plays over play, never blocks it.
- **Main issue: aim slips.** A child who pulls the slingshot towards the RIGHT island lands on a WRONG one in **13 % of such pulls at
  age 4** (sling-only child; 0.29 slips per round), **30–37 % for a shaky ±20° aim**. Slips are **31–44 % of all wrong landings** for
  normal children and **70–82 %** for shaky ones, and each one costs a star. The cause is geometry: in landscape half of the flights have
  two islands **< 15° apart** (median gap 14°) seen from the slingshot.
- **Proposed fix (re-simulated):** a small visible aim "magnet" towards the target (`aimFavor`), a real snap hysteresis (`aimHold`), and a
  star-only mercy for ambiguous releases (`mercyDeg`). Sling-only age 4: slips 13.0 → **7.3 %**, 3★ 56 → **63 %**; shaky age 4: slips
  30 → **16 %**, 3★ 42 → **55 %**; real wrong answers are still judged (14 % of pulls before and after). Not proposed: widening `bear`
  (it shrinks the islands in landscape by up to 26 %).

## 2. Baseline (current CONFIG) — `hs_slip.js --n 24`, 948 sessions, + 720 more in the control run
| model | age | session min mean (p90, max) | chapter s mean [p10–p90] | round s mean (p90, max) | stuck | stars 3/2/1 % | wrong / round | plops / round | hint · assist rounds % |
|---|---|---|---|---|---|---|---|---|---|
| typical (½ pull) | 3 | 6.6 (6.9, 7.1) | 95.0 [80–108] | 31.3 (41, 53) | 0 | 43 / 30 / 27 | 0.91 | 0.00 | 27 · 0.8 |
| **typical** | **4** | **6.4 (6.9, 7.2)** | **93.1 [82–106]** | 28.8 (37, 80) | 0 | 65 / 23 / 12 | 0.52 | 0.01 | 12 · 0.4 |
| typical | 5–7 | 6.3–6.4 (≤ 6.9) | 90–93 | 27.5–29.4 | 0 | 67–74 (3★) | 0.33–0.43 | ≤ 0.01 | 6–8 · 0 |
| sling-only | 3 / 4 / 5–7 | 6.7 / 6.7 / 6.3–6.5 | 97 / 97 / 91–94 | 30–33 | 0 | 44 / 56 / 56–70 (3★) | 0.92 / 0.68 / 0.39–0.58 | ≤ 0.02 | 25 / 17 / 7–12 |
| shaky ±20° (no fixing) | 3 / 4 / 5–7 | 6.6 / 6.9 / 6.7–6.9 (p90 ≤ 8.0) | 96 / 100 / 97–100 (p90 ≤ 124) | 33–37 | 0 | 45 / 42 / 31–39 (3★) | 0.99 / 1.19 / 1.36–1.62 | 0 | 29 / 31 / 38–43 · ≤ 8 |
| forward drag | 3 / 4 / 5–7 | 6.7 / 6.6 / 6.3–6.4 | 97 / 95 / 90–93 | 27–33 | 0 | 43 / 53 / 62–72 (3★) | 1.02 / 0.72 / 0.37–0.55 | ≤ 0.02 | 27 / 19 / 7–13 |
| pulls too short | 3 / 4 / 5–7 | 6.6 / 6.6 / 6.3–6.4 | 95 / 95 / 92 | 29–34 | 0 | 41 / 54 / 61–67 (3★) | 1.01 / 0.69 / 0.47 | ≤ 0.04 | 30 / 16 / 8–12 |
| slow 3-year-old | 3 / 4 | 7.3 / 7.4 (**p90 7.9 / 8.2**, max 8.7) | 105 / 107 (p90 127–130) | 42 / 45 (max 89) | 0 | 30 / 33 (3★) | 1.40 / 1.33 | ≤ 0.06 | 42 · 3–6 |
| random tapper | 3–7 | 6.4–6.9 | 93–100 | 32–37 | 0 | 8–21 (3★) | 1.2–1.9 | 0.01 | 77–93 · 56–86 |
| spammer (6/s) | 3–7 | 5.8–6.3 | 83–90 | 25–27 | 0 | 10–24 (3★) | 1.0–2.1 | 0 | 48–74 · 25–47 |
| bot skill 0.5 | 3–7 | 6.0–6.2 | 87–90 | 22–25 | 0 | 15–28 (3★) | 1.3–1.6 | 0 | 47–54 · ≤ 1.6 |
| bot skill 0.8 | 3–7 | 5.9–6.1 | 85–88 | 20–22 | 0 | 55–66 (3★) | 0.43–0.64 | 0 | 8–17 · 0 |
| bot skill 1.0 | 3–7 | 5.7–6.1 | 83–89 | 19–21 | 0 | **100** (3★) | 0 | 0 | 0 · 0 |

- Rule check (skill: chapter 60–100 s for a toddler, session ≤ 8 min, no fail state): met for every model except the extreme slow3
  (looks away 15 % of the time for 4–12 s): p90 8.2 min at age 4 (max 8.7). `roundLongCut` 55 and a tighter `shortBudget` were tried and
  change nothing (age 3–4 rounds have only 2 flights, and rounds 2+ are already short) — accepted as is.
- Plops are rare (≤ 0.06 / round): the aim cone catches almost every pull; a plop is never a miss.
- Hints: 12 % of a typical 4-year-old's rounds, 30–43 % for shaky / slow children; the assist is armed in ≤ 8 % of rounds except for the
  random tapper and spammer (designed). Every 2 misses got a hint (hs_playtest invariant, 0 violations).

## 3. Aim slips (the mechanics engineer's open issue)
Each slingshot launch is compared with what the child model MEANT (its chosen island): **slip** = it meant the right island and the arc had
snapped to a wrong one; **wrong answer** = it meant a wrong island and landed there.

| model | age | slips / round | slip % of pulls meant right | slips % of all wrong landings | wrong answers % of pulls | aim dwell at release s: slip / wrong answer / right (median) | bearing gap target ↔ slipped island ° (median, p10) |
|---|---|---|---|---|---|---|---|
| typical | 3 / 4 / 5–7 | 0.14 / 0.13 / 0.08–0.09 | 12.6 / 12.8 / 7.5–7.9 | 28 / 43 / 31–41 | 24 / 14 / 9–14 | 0.63–0.67 / 0.53–0.63 / 0.53–0.60 | 14–23 (12–13) |
| sling-only | 3 / 4 / 5–7 | 0.28 / 0.29 / 0.14–0.21 | 12.7 / 13.0 / 6.0–8.7 | 31 / 44 / 36–38 | 22 / 14 / 9–12 | 0.63–0.70 / 0.50–0.57 / 0.57 | 16–19 (12–13) |
| shaky ±20° | 3 / 4 / 5–7 | 0.40 / 0.82 / 0.95–1.28 | 17.9 / **30.1** / 30.5–36.9 | 41 / 70 / 70–82 | 6–20 | 0.60–0.63 / 0.50–0.70 / 0.60–0.63 | 15–19 (12–13) |
| forward drag | 3 / 4 / 5–7 | 0.32 / 0.29 / 0.14–0.20 | 14.7 / 12.8 / 5.7–8.3 | 32 / 41 / 33–45 | 9–23 | ≈ 0.63 / 0.57 / 0.57 | 15–19 (12–13) |
| pulls too short | 3 / 4 / 5–7 | 0.37 / 0.30 / 0.18–0.22 | 16.5 / 13.2 / 7.4–9.0 | 37 / 44 / 39–47 | 9–21 | ≈ 0.63 / 0.57 / 0.55 | 16–21 (12–13) |
| bot 0.5 / 0.8 | 3–7 | ≤ 0.09 | 1–7.5 | 4–11 | 15–38 | 0.30–0.40 (all) | 13–20 |

Findings:
1. **Geometry, not timing.** Slipped pairs are 12–20° apart (p10 = the 12° placement minimum). Island homes measured over 160 flights
   per viewport × age: landscape (iPhone L, iPad L, 1600 × 720) median bearing gap **14–15°, 50–64 % of flights < 15°**; portrait 19–29°.
2. **Dwell cannot tell a slip from a wrong answer**: the arc sat 0.6 s on the island in both cases. A "count it only when held ≥ X s" rule
   would forgive real wrong answers just as often → rejected.
3. `aimKeep` (5°) only widens the cone for the current island; it is **not hysteresis** between two islands (the nearest angle always
   wins). A finger that dithers on the bisector flips the gold arc back and forth.

### Options re-simulated (ages 3, 4, 6; typical / sling / shaky; n = 12 per cell; `CR_PATCH` = `tests/sim/patches/aim_mercy.json`)
| option | sling 4 slip % · 3★ | shaky 4 slip % · 3★ | shaky 6 slip % · 3★ | side effect |
|---|---|---|---|---|
| control | 12.9 · 53 | 33.1 · 33 | 36.5 · 25 | — |
| `relax[0].bear` 20 (`relax[1].bear` 12) | 13.6 · 49 | 21.8 · 46 | 28.5 · 41 | **islands shrink in landscape**: S 190 → 140 (iPhone L age 4–7), 166 → 140 (iPad L 4); strict placement 92–94 % |
| `bear` 18 / 10 + `aimHold` 4 + `mercyDeg` 8 | 9.8 · 66 | 25.9 · 56 | 30.0 · 44 | same shrink: S 190 → 140 iPhone L 4–7, iPad L 166 → 140; strict 89–99 % |
| `aimHold` 6° (true hysteresis) | 12.9 · 53 | 33.1 · 33 | 36.5 · 25 | none (the models do not dither; protects real fingers) |
| `aimFavor` 6° | 9.5 · 58 | 19.6 · 49 | 27.7 · 37 | rescued wrong answers 8.5 → 10 % |
| `mercyDeg` 8° | 12.3 · 57 | 33.6 · 46 | 37.9 · 39 | slips still bounce, only the star is kept |

## 4. Proposed changes (exact)
**CONFIG** (new keys; all default to 0 = today's behaviour):
- `aimFavor: {3: 8, 4: 8, 5: 6, 6: 5, 7: 5}` (degrees) — in `_aimFor.pick`, the target's angle counts this much smaller. The gold arc
  shows it, so it is honest feedback, not a hidden rescue.
- `aimHold: 4` (degrees) — the currently snapped island's angle counts this much smaller (real hysteresis; keep `aimKeep` 5 for the cone).
- `mercyDeg: 8` (degrees) — at a wrong release, if the target's angle from the pull direction is < 8° more than the aimed island's
  (an ambiguous pull), the landing is a slip: it still lands, wobbles, bounces home and counts for every hint rule (`misses` still
  increments), but `_roundDone` computes stars from `misses − _mercy`.
- Optional pacing: `homeRiseAt 0.4 → 0.2`, `bounceHold 0.55 → 0.4` (mid-round launch → play 3.79 → 3.60 s; wrong launch → play
  2.84 → 2.67 s). Small; take it or leave it.

**Logic** (world.js; the in-memory patch is `tests/sim/patches/aim_mercy.json`, 6 text replacements):
1. `_aimFor.pick`: `eff = ang − (target ? aimFavor[age] : 0) − (current ? aimHold : 0)`; `if (ang <= lim && eff < ba) { ba = eff; best = m; }`.
2. `_updateAim`: `s.aimT = this.time` when the snap changes.
3. `pointerUp`, wrong branch: d = −p (flipped to +p when the island lies along +p — a forwards drag; the first draft forgot this and
   forgave every forward-drag wrong answer); `m._slip = (angle(target) − angle(m)) < mercyDeg`.
4. `_wrong`: `if (o.landed && m._slip) this._mercy++` (misses and streak still increment → hints unchanged).
5. `_roundDone`: `_starsFor(this.misses − (this._mercy || 0))`; reset `_mercy = 0` with `misses`.
6. Voice (optional, voice engineer): on a slip say a softer line ("Oops — a little to the side! Let's try again") instead of naming the
   wrong thing as a choice.

### Before / after (all ages, n = 24 per cell, 720 + 720 sessions: `slip_ctl3` vs `slip_prop3`)
| model | age | slip % of right pulls | slips / round | 3★ % | wrong / round | hint rounds % | wrong answers % of pulls | chapter s |
|---|---|---|---|---|---|---|---|---|
| typical | 3 | 12.6 → **9.5** | 0.14 → 0.10 | 43 → 47 | 0.91 → 0.81 | 27 → 22 | 23.7 → 22.8 | 95 → 95 |
| typical | 4 | 12.8 → **7.3** | 0.13 → 0.07 | 65 → 68 | 0.52 → 0.44 | 12 → 10 | 14.0 → 13.2 | 93 → 92 |
| typical | 6 | 7.5 → 4.6 | 0.09 → 0.06 | 70 → 76 | 0.39 → 0.32 | 7 → 6 | 9.1 → 8.6 | 93 → 93 |
| sling-only | 3 | 12.7 → 10.8 | 0.28 → 0.22 | 44 → 45 | 0.92 → 0.85 | 25 → 23 | 21.8 → 21.8 | 97 → 95 |
| sling-only | 4 | 13.0 → **7.3** | 0.29 → 0.15 | 56 → **63** | 0.68 → 0.54 | 17 → 12 | 13.5 → 14.3 | 97 → 95 |
| sling-only | 5 | 8.7 → 6.5 | 0.21 → 0.16 | 56 → 63 | 0.58 → 0.47 | 12 → 9 | 12.3 → 10.8 | 94 → 93 |
| shaky ±20° | 3 | 17.9 → 10.1 | 0.40 → 0.20 | 45 → 53 | 0.99 → 0.77 | 29 → 20 | 19.7 → 20.3 | 96 → 95 |
| shaky ±20° | 4 | 30.1 → **15.8** | 0.82 → 0.35 | 42 → **55** | 1.19 → 0.66 | 31 → 16 | 10.7 → 11.4 | 100 → 97 |
| shaky ±20° | 6 | 36.9 → 26.8 | 1.28 → 0.80 | 31 → 49 | 1.62 → 1.09 | 43 → 32 | 7.1 → 6.2 | 100 → 96 |
| forward drag | 4 | 12.8 → 9.6 | 0.29 → 0.21 | 53 → 63 | 0.72 → 0.59 | 19 → 15 | 14.9 → 13.6 | 95 → 95 |
| pulls too short | 4 | 13.2 → 9.3 | 0.30 → 0.20 | 54 → 61 | 0.69 → 0.54 | 16 → 11 | 14.1 → 12.5 | 95 → 94 |
| bot 0.5 | 4 | 2.7 → 0.6 | 0.03 → 0.01 | 27 → 27 | 1.33 → 1.30 | 47 → 47 | 34.8 → 34.2 | 88 → 89 |
| bot 0.8 | 4 | 1.5 → 0.5 | 0.02 → 0.01 | 55 → 57 | 0.61 → 0.58 | 15 → 14 | 20.6 → 21.7 | 88 → 88 |

- Real wrong answers are still judged (wrong answers % of pulls is unchanged within noise; a bot of skill 0.5 still gets 27 % 3★).
  Cost: "meant a wrong island but landed on the right one" rises a little (sling 4: 8.8 → 13.8 % of wrong-meant pulls) — the magnet.
- Invariants with the full proposal (`hs_playtest.js --n 10`, 300 sessions, `hs_prop3_check`): **exit 0** — 0 stuck, 0 NaN, 0 off
  screen, 0 bad flights, 0 "2 misses without a hint"; typical 4 chapter 91 s, session 6.3 min.
  (An earlier draft that skipped `misses++` on a slip broke the 2-miss hint rule; the final patch keeps hints and forgives only the star.)

## 5. Dead time and waiting (typical age 4; other models within ± 0.2 s)
| span | s |
|---|---|
| ask / next → the child can act | **0.00** (play starts with the question; the voice talks over it) |
| flight (launch → dock) | 1.41 (forward drags 1.21: shorter pulls) |
| dock → home flight starts (flag, hop, stamp flyer) | 0.79 |
| dock → play again (collect + home flight + next islands rise) | 2.37 |
| rocket in pouch → play | 0.46 |
| **mid-round right launch → play again** | **3.79** (p90 4.67) |
| wrong launch → play again (wobble 0.55 + bounce home 0.9 + …) | 2.84 |
| last launch of a round → next round's play (finale + loop + wave + rise) | 10.75 |

Each flight is ≈ 1.4 s of action plus ≈ 2.4 s of reward with something moving the whole time — no dead air. The round change (≈ 10.7 s,
3 per chapter ≈ 35 % of a chapter) is the longest wait; it is all celebration (stamp count, route, loop-the-loop, wave). `loopT [1.4, 2.2]`
changed nothing (the loop already runs at the 1.6 s floor). I would keep it for ages 3–5; if it feels long for 6–7, shorten the finale
for later rounds of a chapter (not simulated).

## 6. Browser playtest (`tests/sim/hs_browser.js --sessions 2 --ages 3,4,7 --speed 8`; the real page, `?bot=1&mute=1`)
| age | viewport | game min | chapters s | rounds | stars | wrong / right | page errors | done |
|---|---|---|---|---|---|---|---|---|
| 3 | iPad landscape | 5.9 | 85 / 85 / 81 / 86 | 16 | 46 | 6 / 34 | 0 | yes |
| 3 | iPhone portrait | 6.2 | 87 / 82 / 91 / 95 | 16 | 44 | 6 / 35 | 0 | yes |
| 4 | iPad landscape | 6.2 | 86 / 87 / 96 / 87 | 16 | 48 | 4 / 34 | 0 | yes |
| 4 | iPhone portrait | 6.4 | 90 / 85 / 96 / 95 | 16 | 47 | 5 / 35 | 0 | yes |
| 7 | iPad landscape | 6.1 | 90 / 88 / 87 / 85 | 15 | 41 | 7 / 35 | 0 | yes |
| 7 | iPhone portrait | 6.1 | 83 / 89 / 84 / 93 | 15 | 43 | 4 / 35 | 0 | yes |

The page never stuck (6/6 reached the done screen, ≈ 46 s wall each). Not verified: frame rate (the shared machine ran 2 other testers;
45–78 % of frames were > 22 ms at ×8 speed headless, which says nothing about a real iPad), and real voice (muted at speed > 1).
`voiceLog` holds ≈ 27 entries per game minute — worth a look by the voice engineer if that is lines actually spoken at ×1.

## 7. Reproduce
- `node tests/sim/hs_slip.js --n 24 --tag base` (new: slips, dwell, dead time; models `forward`, `shaky` added to `tests/sim/lib.js`,
  plus intent tracking for kids and bots).
- Proposal: `node tests/sim/hs_slip.js --n 24 --tag prop3 --patch tests/sim/patches/aim_mercy.json --config '{"aimFavor":{"3":8,"4":8,"5":6,"6":5,"7":5},"aimHold":4,"mercyDeg":8}'`
- Invariants: `CR_PATCH=tests/sim/patches/aim_mercy.json node tests/sim/hs_playtest.js --n 10 --models typical,sling,short,tapper,spammer,slow3 --tag prop3_check --config '{…}'`
- Outputs: `tests/sim/out/slip_*.md|json`, `hs_prop3_check.md`, `hs_browser.json` (git-ignored).
