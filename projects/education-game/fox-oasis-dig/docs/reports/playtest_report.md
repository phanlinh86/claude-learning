# Sasa's Oasis Dig — high-speed playtest report (2026-11-30)

Report-only. No file in `game/` was changed. Every proposal below was re-simulated by overriding `FO.CONFIG` through
`--config` or by a **sim-only** patch in `tests/sim/hs_parent.js`. Proposals that are code changes (in `main.js` or a new
`world.js` rule) are marked **code**.

## How it was tested
- **New sim `tests/sim/hs_parent.js`** (the "parent's eye" view). It runs headless sessions at 1/30 s frames on 5 iPhone/iPad
  viewports, in EN and VI. It uses the speech model from `hs_kids.js` and tracks:
  - pace and stuck rounds;
  - hints, assists and stars;
  - the time from a tap to the first gust and to the reveal;
  - **the wait after the step's last right tap until the child can answer again** (both "answerable" and "prompt fully
    spoken"), split into its parts;
  - the **share of round time with nothing to do**;
  - **every tap by phase**, and how many taps got **no feedback at all**;
  - voice lines per minute and talk time.

  Compare runs with `node tests/sim/parent_compare.js base rec`.
- **Child models:**
  - from the existing sims: typical, slow3 (slow 3-year-old), high (taps the bucket rim or above the dune), tapper (random),
    spammer (6 taps/s), bot0.5, bot0.8;
  - new in `hs_parent.js`:
    - **sameWrong**: always taps the same wrong dune and never looks at the hint;
    - **sameWrongH**: the same, but follows a glowing hint half the time;
    - **animTap**: a typical child who also taps about 1.6×/s while the whirlwind, fountain, float, pounce, clear or enter
      plays.
- **Volume:**
  - baseline: 2,000 sessions (10 models × ages 3–7 × 40);
  - parameter studies: about 5,400 more sessions;
  - `hs_oasis.js` invariant check on the recommended config: 350 sessions;
  - the real page in Playwright at `?speed=8&bot=1` (`hs_voicelog.js`, age 4, EN + VI).
- **`hs_kids.js` speech model updated** to match `main.js` as of today:
  - the fountain line is said once per chapter, the "fly" line once per chapter and the oasis line once per session;
  - the pounce line is said at 50 % only when the voice queue is idle, otherwise the popOut line;
  - no weather line in chapter 1.

  The old model under-counted the round-end lines. The worker guard is now `require.main === module`, so other sims can
  `require` it. New voice options: `praiseAfterFound` and `pounceEvery`.

## Baseline in one table (typical child, `parent_base.md`)
| age | session min (p90) | chapter s [p10–p90] | round s | stars 3/2/1 % | hint rounds % | tap → 1st gust / reveal / judged s | wait → next step answerable / prompt spoken | wait → next round answerable / prompt spoken | watching % of round time | lines/min (talk %)* |
|---|---|---|---|---|---|---|---|---|---|---|
| 3 | 4.6 (5.0) | 67.8 [59.9–77.3] | 11.9 | 71/26/3 | 4.4 | 0.39 / 0.90 / 1.30 | 3.93 / 7.27 | 7.50 / 9.93 | 55 | 21.1 (70) |
| 4 | 5.2 (5.6) | 76.5 [60.3–92.0] | 14.0 | 82/16/3 | 3.9 | 0.38 / 1.06 / 1.43 | 3.83 / 7.21 | 7.74 / 10.17 | 56 | 21.4 (67) |
| 5 | 6.0 (6.3) | 88.2 [81.9–95.9] | 16.9 | 82/14/4 | 3.6 | 0.39 / 1.08 / 1.44 | 3.85 / 7.36 | 7.81 / 10.14 | 57 | 21.5 (67) |
| 6 | 5.9 (6.1) | 86.2 [80.6–93.7] | 16.3 | 88/10/2 | 2.0 | 0.39 / 1.05 / 1.43 | 3.84 / 8.33 | 7.87 / 10.90 | 58 | — |
| 7 | 5.6 (5.8) | 81.4 [73.7–88.8] | 15.2 | 83/16/1 | 1.3 | 0.39 / 1.27 / 1.54 | 3.84 / 8.28 | 7.89 / 10.92 | 60 | 21.7 (75) |

\* Voice numbers come from the updated speech model (`parent_vbase.md`). In the real page the bot heard 29 lines/min,
with a median gap of 2.3 s between lines.

**What the parts of the wait are made of** (typical, age 4): dig 1.02, rise and judge 0.46, fountain + float until the
find lands 1.70, then askGap 0.60 (next step) or cheer + clear + enter 4.56 (next round). The "prompt spoken" figure adds the
found line (≈ 2 s, which plays during the fountain) and the prompt itself (≈ 3 s).

Everything else looks healthy:
- 0 NaN, 0 unfinished sessions and 0 rounds over 120 s for every model except sameWrong (see P1-1).
- The tapper at ages 3–7 finishes every round; assists come in 69–85 % of rounds.
- `hs_oasis` invariants hold: 1.00 fountain and 1.00 oasis per find, 0 frames of the whirlwind off its dune, 0 frames of a
  find inside the carpet, 0 frames of the pounce off screen or over the bubble.
- Tap-to-feedback is immediate: the `dig` event, the "pat" and the whirlwind drop all happen in the same update as the
  release, and sand flies after 0.38–0.40 s.
- "A tap is not a drop": nothing in the input path touches `w.flying` (it is only pushed or spliced in the world's float
  step). Taps during the float return `busy`, `sand` or `already`.

---

## P1 — must fix

### P1-1 A child who keeps tapping the same wrong dune is stuck for ever (no hint, no assist, no idle nudge)
**Results:**
- `sameWrong`: **200 / 200 sessions aborted**, with a round over 300 s at every age.
- `sameWrongH`, who *would* follow a glowing hint: **200 / 200 aborted**, because the hint never comes.

**Why:**
1. The first tap is a wrong dig, so `_noProg` = 1 (one short of the hint).
2. Every later tap lands on the now-open dune and returns `'already'`. That is not a no-progress tap, and it calls `_touch()`,
   which resets the idle timer.
3. `_tapMound` returns `'already'` **before** it checks `_noProg ≥ assistAfter`.

So the hint, the assist and the idle nudge never fire. Meanwhile Sasa repeats "This one is dug up! Let's try another
dune!" about 15 times a minute. This breaks two rules: "auto-hint after 2 misses" and "every round completable".
Toddlers really do perseverate like this, often on the thing they just uncovered.

**Change — code + new key, `alreadyNoProg: 3` (new):**
- From the **3rd** tap in a step on an already-open or found dune, each such tap also calls `_noProgress()`. That gives the
  hint at `hintAfterMisses` and the assist at `assistAfter` / `assistAfterOld`.
- Run the assist check before the `'already'` return, so the assist can start from that open dune.
- It is never a miss and never costs a star. Reset it on every `ask`.

The sim-only patch in `hs_parent.js` (`--patch alreadyNoProg=K`) is the reference implementation.

| run (`parent_base` → `parent_ap3`, K = 3) | sameWrong 3 / 4 / 5 / 6 / 7 | sameWrongH 3 / 4 / 5 / 6 / 7 | typical hints / round | spammer assists / round 3 → 7 |
|---|---|---|---|---|
| before | aborted 40/40 at each age | aborted 40/40 at each age | 0.04 / 0.04 / 0.04 / 0.02 / 0.01 | 0.07 / 0.07 / 0.11 / 0.14 / 0.17 |
| after | 0 aborted; session 6.7 / 6.2 / 7.1 / 6.9 / 6.4 min; round 21 / 20 / 27 / 25 / 23 s | 0 aborted; session 6.4 / 6.3 / 6.9 / 6.7 / 6.3 min | unchanged (0.04 / 0.04 / 0.04 / 0.02 / 0.01) | 0.10 / 0.14 / 0.25 / 0.34 / 0.40 |

K = 2 (`parent_ap2`) also fixes the stuck child, but it gives the spammer more assists (0.14 → 0.45 per round), so **K = 3**
is recommended. Typical, slow3 and tapper are unchanged within noise.

---

## P2 — should fix

### P2-1 Sessions exceed 8 min for slow children aged 5–7
**Results (baseline, slow profile at ages 5–7):**
- session 7.3–7.5 min, **p90 8.1–8.2, max 8.4–9.0 min**;
- chapter 108–111 s, **above the 100 s target**.

**Why:** from age 5 every round has 2 steps (`short` rounds are ages ≤ 4 only), and the Talk-time rule only runs after
**3** rounds. Lowering `chapterTimeLimit` alone does almost nothing (`parent_ctl70` / `parent_ctl65`: slow 5–7 chapter only
−1 to −2 s).

**Change:** `chapterMinRounds` **3 → 2**, `chapterTimeLimit` **75 → 62** (`parent_cmr2`). A chapter now ends after round 2
only if it has already run more than 62 s.

| | slow3 5 / 6 / 7: session mean (p90, max) | slow3 5–7 chapter s | slow3 3 / 4 chapter s | typical 3 / 4 / 5 chapter s | tapper 5–7 chapter s |
|---|---|---|---|---|---|
| before | 7.3 (8.1, 8.4) / 7.5 (8.2, 8.6) / 7.5 (8.2, 9.0) | 108–111 | 89.0 / 95.0 | 67.8 / 76.5 / 88.2 | 101–103 |
| after | 6.4 (7.1, 7.4) / 6.4 (7.2, 7.7) / 6.1 (6.6, 6.9) | 90–94 | 81.4 / 85.4 | 67.5 / 73.4 / 83.0 | 89–92 |

A typical 3-year-old is not affected: they never pass 62 s after only 2 rounds.

### P2-2 Taps during the pounce / clear / chapter end get no feedback at all
**Results:**
- `animTap`: **29–43 % of all taps are ignored silently**. That is **100 %** of the taps made during the pounce (≈ 2,100 per
  40 sessions), the clear and the level end. `pointerDown` returns null when `state !== 'round'`, and nothing plays.
- `tapper` / `spammer`: 2–7 % of the taps in the "finishing" window are lost. The press starts in the dig phase, but it is
  released after the cheer starts, so `pointerUp` returns null.

A 4-year-old taps during the 4.5 s round-end show. When nothing at all happens, that reads as "broken".

**Change — code:**
- In `roundDone` and `levelDone`, `pointerDown` / `pointerUp` should emit `soft {kind: 'wait', x, y}`. `main.js` would then
  play `pat` + a small `addDust` puff, with no words, no miss and no hint.
- Optionally, bounce the nearest carpet item, or make Sasa's ears twitch if she was tapped.

Not a CONFIG change. The simulated effect: silent taps drop to 0 %, and nothing else changes.

### P2-3 Sasa talks 67–75 % of the time; the round end stacks three lines
**Results** (updated speech model; the real page at speed 8 matches it: bot 29 lines/min):
- typical child: **21.1–21.7 lines/min**, talk time **66.5–75.2 %**;
- bot0.8: 27–29 lines/min, talk time 78–89 %.

A round end says the found line ("The oval tile!"), then praise ("Hooray! All found!"), then "Pounce!" or the popOut line
("Pop! Here I am!"), and then the next prompt, all within about 6 s. From the browser log:

    57.42 "The oval tile!" · 57.42 "Look, a little fountain!" · 58.22 "Float up to the carpet!" · 59.72 "Hooray! All found!" · 59.92 "Hop, hop… pounce!" · 63.62 "Dig up the diamond tile!"

**Change — code (`main.js`), simulated with `--voice '{"praiseAfterFound":3,"pounceEvery":2}'`:**
- Skip the `roundDone` praise when a found line started less than 3 s ago. The found line already praises; count rounds keep
  their praise.
- Say the pounce / popOut line only every 2nd round. The "wheee" and "boing" sounds stay.

| typical 3 / 4 / 5 / 7 | before (`parent_vbase`) | after (`parent_vquiet`) |
|---|---|---|
| lines / min | 21.1 / 21.4 / 21.5 / 21.7 | 17.7 / 19.1 / 19.2 / 19.1 |
| talk time % | 70.5 / 67.0 / 66.5 / 75.2 | 62.1 / 60.9 / 60.3 / 67.9 |
| bot0.8 lines / min | 28.6 / 28.0 / 27.5 / 27.2 | 23.9 / 24.8 / 24.4 / 23.9 |

Pace, stars and hints are identical. Prompts, count words and hints are untouched.

---

## P3 — nice to have

### P3-1 Fountain + float are not what makes rounds feel slow; an optional light trim
"Is the fountain + float + oasis making rounds sluggish?" **Mostly no.**
- The fountain and float take 1.70 s, which overlaps the found line (≈ 2 s).
- Counting steps never wait for it: the next dig is answerable right after `found`.
- The child can't usefully act before the next prompt is spoken anyway.
- The real dead time is the round end: cheer 2.2 + clear 0.7 + enter ≥ 1.0 s (see P2-2 for making it feel alive).

If you want snappier rounds, these are the trims (`parent_t1`, combined in `parent_rec`):

| key | old → new |
|---|---|
| `fountainHold` | 0.45 → **0.30** (the find still bobs one full cycle) |
| `floatTime` | 0.9 → **0.75** |
| `askGap` | 0.6 → **0.4** |
| `clearTime` | 0.7 → **0.55** |
| `enterMin` | 1.0 → **0.85** |

| typical 4 | before | after |
|---|---|---|
| wait → next step answerable / prompt spoken | 3.83 / 7.21 s | 3.35 / 6.89 s |
| wait → next round answerable / prompt spoken | 7.74 / 10.17 s | 7.02 / 9.51 s |
| watching % | 55.6 | 53.5 |
| chapter s (p10) | 76.5 (60.3) | 72.5 (56.3) |
| typical 3 chapter s (p10) | 67.8 (59.9) | 65.3 (56.6) |

The cost is that a toddler's chapter gets close to the 60 s floor. The p10 for a fast 3-year-old drops below 60, and bot0.8
is already at 46 s today. Keep `cheerTime` at 2.2: cutting it to 2.05 (`parent_t2`) saves only 0.15 s and the pounce is the
round's reward. With P1-1 + P2-1 together (`parent_rec`) all models finish (0 aborted). The `hs_oasis` invariants still hold
with this config (`oasis_rec.md`, exit 0).

### P3-2 The whirlwind dig is fine as it is
- Reveal comes 0.90 s after the tap at age 3 (2 gusts) and 1.27 s at ages 4+ with one tap. With tapping along it is 1.06 s on
  average at ages 4–6.
- The first sand flies at 0.39 s.

No change needed. If anything, a faster `scoopFast` (0.2 → 0.16) would make "help the whirlwind" feel more rewarding. It is
not simulated, because it barely moves pace (−0.1 s per dig).

### P3-3 Smaller notes
- The "high" tapper (taps the rim or above the dune) gets hints in only 4–7 % of rounds, against 1–4 % for typical:
  `thingTopPad` 80 works.
- In `hs_voicelog`, the VI checker flags "Hai!" and "Ba!" (Vietnamese numbers with no diacritics) as false positives. Add
  them to its allow list.
- Tapping Sasa while things animate repeats the prompt 2.5–2.9 times/min for `animTap` (`repeat`). That is fine (the prompt
  guard holds), but it could be capped at once per 6 s.

---

## As a 4-year-old's parent
**Is the loop fun?** The one-tap whirlwind is a real step up from rubbing or shovelling:
- one confident tap gives an instant, big reaction (whirlwind, sand spray, the find popping up, a fountain, then a flying
  carpet);
- a child who wants more agency can tap along and see it go faster;
- the pounce is a lovely, funny payoff;
- rounds are short (12–14 s) and the stars are generous (71–82 % 3★), and the hints hardly ever fire for a typical child.

**Is it too passive?** By the clock it leans passive. The child's finger is "on" for only 44 % of a round (watching 55–60 %),
and each round is basically one or two taps followed by 7–8 s of show plus a 3 s prompt. For a 4-year-old that is fine for a
5-minute session, *if* the show stays responsive. Two things work against that:
- **Taps during the show do nothing** (P2-2), so a child who wants to join in learns the screen is "dead" there.
- **Sasa narrates almost every animation** (P2-3). She talks two-thirds of the time, which leaves little quiet for the child
  to think or talk back to the game.

**The one thing a parent would notice first** is P1-1: a stubborn toddler tapping the wrong dune hears "This one is dug up!"
every few seconds and never gets the glowing hint.

**Recommended set:**
- P1-1: `alreadyNoProg` 3 (code + key);
- P2-1: `chapterMinRounds` 3 → 2, `chapterTimeLimit` 75 → 62;
- P2-2: soft feedback on round-end taps (code);
- P2-3: quieter round end in `main.js`;
- P3-1 trims are optional.

## Files
- New: `tests/sim/hs_parent.js` and `tests/sim/parent_compare.js`. Updated: `tests/sim/hs_kids.js` (speech model + worker
  guard).
- Outputs (markdown; the JSON files are git-ignored): `tests/sim/out/parent_{base,ap2,ap3,t1,t2,ctl70,ctl65,cmr2,rec,vbase,vquiet}.md`
  and `tests/sim/out/oasis_rec.md`.
- Re-run:

      node tests/sim/hs_parent.js --n 40 --tag base
      node tests/sim/hs_parent.js --n 40 --config '{"chapterMinRounds":2,"chapterTimeLimit":62,"fountainHold":0.3,"floatTime":0.75,"askGap":0.4,"clearTime":0.55,"enterMin":0.85}' --patch alreadyNoProg=3 --tag rec
      node tests/sim/parent_compare.js base rec
