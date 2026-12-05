# Functional QA — Pudi's Peekaboo Bakery (2026-12-05)

Scope: real CDP touch input (`Input.dispatchTouchEvent`) on iPhone 393×852 @3, 852×393 @3, iPad 820×1180 @2, 1180×820 @2
(isMobile + hasTouch), plus 10 full bot sessions (ages 3–7 × EN/VI). Nothing in `game/` was changed.

## Results
| suite | result |
|---|---|
| `node tests/e2e/functional.js` | **120/120** (the one failure in the full run, `song_auto` on iPhone portrait, was a test race; fixed and re-run 4/4 on all devices). ≈ 24 min |
| `node tests/e2e/smoke.js` | PASS (iPhone portrait age 4, iPhone landscape age 3) |
| `node tests/unit/run.js` | 54/54 |
| `node tests/unit/i18n_voice.test.js` | PASS |
| `node tests/unit/drum_art.test.js` | PASS |
| console / page errors | 0 on every device and in every bot session |

## Game bugs
**P1: none. P2: none.**

**P3-1: on iPhone landscape the leap is only a small hop.** Repro: 852×393 @3, `?mute=1&seed=3&age=4`, colours chapter, tap the
asked cookie. `leapPeak` is 48.8 logical px (≈ 27 CSS px), so the somersault mostly covers its own pot rim
(`tests/out/functional/iphone-landscape-1-leap.png`). There is ≈ 86 logical px of empty wall between the cookie top (≈ 328)
and `lanternBottom` (242). Cause: `computeLayout` uses `leapPeak = min(0.9 s + 30, restCy − 0.72 s − (lanternBottom + 6))`
in `world.js`. The 0.72·size spin reserve is larger than a round cookie needs (its corner radius is ≈ 0.5·size). For round
kinds, a reserve of about 0.55 s would give about 25 more px. Or, on one-line landscape phones, the pots could sit lower.
MECHANICS §11 documents this, so treat it as a polish item.

**P3-2: the hint glow on a hidden target's pot fades almost to nothing during each pulse.** Repro: 393×852, `?seed=35&age=5`,
round 1, target hidden, `world.hint()`. `potGlow` follows `glow = 0.55 + 0.45·sin(2π·1.6 t)`, so for a moment in every
pulse (about 0.6 s apart) it is only 0.1 and the rim looks unlit (`scratchpad/shots/hint_hidden_iphoneP.png`, potGlow 0.11;
the iPad shot shows a clear gold rim at 0.52). The ghost hand still points at the right pot. Suggestion: use a floor of
0.35 for `potGlow` while the hint is on.

**P3-3 (docs): `CLAUDE.md` is stale.** It still describes the penguin / ice band game: seal, puffin, sunny→rainbow, beat
mode, `check_sea.js`.

## Hand checks (Playwright screenshots, looked at)
- **Hint on a hidden target** (iPhone portrait, iPad landscape): the hand glides in toward the pot rim of the hidden friend.
  The gold rim glow is visible on iPad, faint at its lowest point on iPhone (P3-2). The friend pops up about 0.5 s later and
  stays up while the hint is on.
- **Leap on iPhone landscape**: it does a full 2π somersault, the frosting dollop flies to the cupcake, nothing crosses the
  cupcake shelf (lowest body top 280 vs shelf bottom 242). The hop is small (P3-1).
- **Talk time in VI** (iPhone and iPad portrait): "Mình cùng nói chuyện nhé!", a yellow cookie buddy, "Bánh quy này màu gì
  nhỉ?", 3 icing-blob choices (red / purple / yellow), and the mic button "Bé chạm hoặc nói đáp án nhé!". The layout is
  clean, nothing is cut off, and the spoken line matches the text.

## What passes (per device unless marked)
- Boot and title: bakery title and logo in EN and VI, and every required asset is loaded with non-zero size: hedgehog(+ball),
  sparrow(+sing), `{far,mid,ground}_{morning,noon,sunset,night}`, sun, moon, and the particles mote / dust / mist /
  sparkle / star / confetti / dot / note. No seal / puffin assets are registered.
- **Peekaboo, with real taps on an up friend.** When the asked friend is up, the tap is judged `right`, then leap → full 2π
  somersault (`front` set) → land → duck → hidden with a sparkle, and the cupcake gets its frosting. Leap height:
  iPhone portrait 183 px, iPad 108–122, iPhone landscape 49.
- **Wrong friend.** It giggles (face `giggle`, dull ring), does not duck in the warm-up round, and the round gives 2★. In a
  rhythm round it ducks 0.77 s after the giggle and stays down 2.24 s.
- **Tap on a hidden pot.** You get `peekTap` and a quick `peekUp`. It is never judged, never soft, never a miss, and
  `_noProg` does not change. This also holds for the hidden asked friend: `peekTap`, then `answer()` returns `{drum}`, then a
  tap gives `right`.
- **`answer().wait`.** It shows up only while the asked friend is down. The longest wait was 1.48–1.53 s: 1.2 s
  `targetDownMax` + the duck (0.27 s) + the pop up to 0.6.
- **Hidden cap and asks, sampled on every `world.update`.** These were checked over a full chapter per device (915–1493
  samples) and in all 10 bot sessions (2.7–4.4 k samples each): 0 cap violations (never more than floor(open/2) friends
  hidden or ducking), and the asked friend was rising or up after every ask (11–52 asks).
- **Counting at age 4.** Rounds use only chocolate-chip cookies (`dots`) with distinct chip counts, and there is no
  card / beat mode. On a right tap you get `right {count}`, then the chips light 1..n, then the leap.
- **Animal prompts.** EN "Listen: Moo! Where's the cow?" and VI "Ai kêu ùm bò nhỉ? Bé chạm vào con bò nhé!" are each spoken,
  and the tap on the cow gives right and the "Moo! … cow" / "Ùm bò! …" line.
- **Party.** A tap on a pot, a swipe, a press on the band, or the 6 s auto start all make every friend pop up left → right.
  The bell rings 0.25 s after the last pop (`cymbalDelay`), then `songDone`.
- **Bell.** A tap gives `cymbalTap` and the bell rings. It is never soft, never progress, and never a miss.
- **Surprises.** The hedgehog (morning), sparrow (noon) and twinkle stars (night only) never block a pot. Tapping them gives
  `lambTap` / `birdTap` / `fireflyTap`, and their line tables name hedgehog/nhím, sparrow/chim sẻ, star/sao.
- **Chapters and weather.** They run morning → noon → sunset → night, and the bot sessions show that order too. Wind stays
  at 0.054, with no rain, rainbow or outdoor particles. The moon and stars show only at night (sunset has a faint 0.12 / 0.1
  early moon, as designed), and each mood has its own particles.
- **Inherited checks.** Swipe / rim judging, soft taps, the hint after 2 no-progress presses, the assist (≤ 2★), Pudi and
  bubble repeat, Talk time tap, pause/resume and visibility pause (the gesture is cancelled), second finger ignored,
  rotation mid-round and mid-leap (drags cancelled, pots and friends stay on screen), language switch, parent gate (a short
  tap or a slide-off does not open it; a 2.3 s hold does), settings persistence and volume (URL flags never saved), release
  over the HUD, `?age` clamping.
- **Bot sessions, ages 3–7 × EN/VI.** All 16 rounds and 4 Talks complete, every prompt is voiced in the right language,
  there are no raw keys and no ice-band words (penguin / drum / ice / seal / trống / băng …), the done screen and its buttons
  work, and there are no `splash` / `beatNudge` events.

## Test changes (tests/e2e)
- `functional.js` is rewritten for the bakery. The beat / floe / wind / rain checks are gone. New tests: `wrong_giggle_duck`,
  `peek_tap_hidden`, `wait_answer`, `hidden_cap_and_ask`, `hint_hidden_target`, `count_dots`, `rotate_leap`. Other tests
  were updated: assets, animal prompt in EN + VI, surprises, weather, language and the bot checks.
- `functional.js` now has update-hook samplers (`__qa.capSampler`, `__qa.track`) and `runUntil` (it slows the world down in
  the same frame a hidden state appears, so a real finger can catch it). `waitAsk` / `info` / `finishRoundByTaps` now treat
  `{wait}` as not tappable.
- `smoke.js` now ignores `{wait}` and picks only up friends for the wrong tap.
- Two test bugs fixed:
  - The face was read after a dpr-3 screenshot, which stalls frames so the 1 s giggle had run out.
  - `song_auto` started counting events after `songAsk` had already fired.
