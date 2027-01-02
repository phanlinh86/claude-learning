# Functional QA — Mika's Garden Rocket (2027-01-02)

Report-only pass after the city → garden re-theme. No game files were edited. Every tap is a real CDP touch
(`Input.dispatchTouchEvent`) in `isMobile` + `hasTouch` contexts: iPhone 393×852 @3, 852×393 @3, iPad 820×1180 @2, 1180×820 @2.

## Result: all PASS (one timing flake that did not come back)

| Suite | Result |
|---|---|
| `node tests/e2e/smoke.js` | PASS (iPhone portrait + landscape, bot sessions 16 rounds each, 1 real touch) |
| `node tests/e2e/functional.js`, per device (`ONLY=…`) | iphone-portrait 26/26 (the first run was 25/26, see F1), iphone-landscape 11/11, ipad-portrait 26/26, ipad-landscape 11/11 |
| `BOT_ONLY=1 node tests/e2e/functional.js` | 10/10 bot sessions (ages 3–7 × EN/VI, speed 10, all 4 devices) |
| `node tests/e2e/theme_voice.js` | 8/8 |
| `node tests/qa/probe_garden.js` (new) | 19/19 |

Note: the full `functional.js` takes longer than 10 minutes in one go. Run it per device with `ONLY=<device>` and then `BOT_ONLY=1`.

## Checks

| Check | Result | Where it is tested |
|---|---|---|
| Boot / title (document title "Mika's Garden Rocket", no errors) | PASS ×4 devices | functional `boot_title` |
| Language switch EN ↔ VI (logo "Gấu túi Mika" / "Tên Lửa Vườn Nhà", document title, `<html lang>`, saved) | PASS | `language_switch` |
| No old city/bunny words (bunny, city, street, rooftop, lantern, carrot, kite, drum, Thỏ, thành phố, mái nhà, đèn lồng, cà rốt, diều, trống) in DOM text or `KG.debug.voiceLog` | PASS, EN + VI | `language_switch`, all 10 bot sessions (voice + done-screen DOM), theme_voice bot scans, probe_garden (DOM sampled every 1.5 s through a whole session + the voice log, EN age 5 iPad / VI age 3 iPhone-L) |
| Parent gate: a short tap (120 ms) and `touchscreen.tap` do NOT open it, a hold that slides off does not, a 2.3 s hold does | PASS | `parent_gate` |
| Settings saved under `kg:` only (`kg:settings`), restored after a reload; URL flags (`age`, `lang`, `speed`, `seed`, `mute`) are never saved | PASS | `settings_persist` |
| Volume chain (`KG.debug.audio()`: compressor, user gain 1.6× makeup, the pause-menu − button gives 70 %, the slider gives 30 %, restored after a reload; every sound and season bed plays) | PASS | `audio_chain_volume` |
| Real touch: right isle, wrong isle (wobble, kind words, no negative words), sky tap (soft, no judgement) | PASS ×4 | `tap_right`, `tap_wrong`, `tap_sky_soft` |
| countSeq / countSel rounds | PASS | `count_seq`, `count_sel` |
| Talk time answered by a tap | PASS | `talk_time_tap` |
| Pause / resume; `visibilitychange` pause | PASS | `pause_resume`, `visibility_pause` |
| Rotate mid-round and mid-flight (docks on the moved flower, nothing outside the screen or stuck) | PASS ×4 | `rotate_mid_round`, `rotate_mid_flight` |
| Surprises robin / possum / snowflakes by real touch, EN + VI | PASS (possum did not show up in that scripted round; the test allows that) | functional `surprise_*`, theme_voice |
| Full bot sessions, ages 3–7, EN/VI, at speed | PASS 10/10 (14–16 rounds, 31–36 docks, 4 Talk times, 4 surprises each, 0 assists) | functional bot runs |
| Rain in spring and autumn, none in winter, no console errors | PASS. Spring max rain 0.35, autumn 0.54, summer sun shower 0.19, winter 0. At most 60 streaks, alpha ≤ 0.35, ≤ 25 % of streaks in front, splashes only below `canopyY`, at most 89 particles | probe_garden, iPhone-P + iPad-L |
| `fold`: 1 while hidden, 1 − smooth(rise) on rise (measured from 0.997 down to about 0.26, then 0 at rest/docked), goes up again on sink, stone = 0.55 | PASS | probe_garden, via `KG.debug.world.isles` each frame |
| Zero console errors / page errors | PASS in every suite. Chrome's "AudioContext was not allowed to start" *warning* shows up with `?autostart=1` (no user gesture). It is expected, and the probe filters it out | all |

## Failures / flakes

**F1 (flake, not reproduced): `voice_policy` on iphone-portrait, listener flight.** "the bubble did not show the countdown
while it was spoken: Let's fly! Fly to the BLUE one!" It happened in the first full iphone-portrait run, while the machine was
busy (load average about 9, other QA agents and my probe were running at the same time). Solo re-runs passed 3/3
(`ONLY=iphone-portrait TESTS=voice_policy node tests/e2e/functional.js`), and so did a second full iphone-portrait run (26/26).
Likely cause: the test waits at most 6 s for the countdown to start and then reads the bubble 80 ms later. On a busy CPU the
`Voice.onStart` bubble update had not landed yet (`tests/e2e/functional.js` ~line 826). This is a timing problem in the test,
not a game bug.

## Test code changed (stale after the re-theme)

- `tests/e2e/functional.js`: the title checks now look for "Garden Rocket" / "Tên Lửa Vườn Nhà" / "Gấu túi Mika" /
  "Tên Lửa Vườn Nhà Của Gấu Túi Mika" instead of "City Rocket" / "Thành Phố" / "Thỏ Mika" (lines 221, 626, 627, 651). The leak
  regexes `LEAK_EN` / `LEAK_VI` also catch the city/bunny words (and pigeon, squirrel, Bibo, bồ câu, sóc). VI `gấu` becomes
  `gấu(?! túi)`, because the koala is "gấu túi". The storage message now says `kg:` instead of `bc:`. The header comment is updated.
- `tests/e2e/theme_voice.js`: same leak regexes and header.
- New `tests/qa/probe_garden.js`: checks fold, rain and old-theme words per session.

## Not in my scope (for the integrator)

- The project `CLAUDE.md` is still the city version ("Mika's City Rocket", "cream bunny", "rooftops/mái nhà", "storage prefix
  `bc:`", "Thỏ Mika").
- The DESIGN.md text below §00 still says `bc:`. §00 wins over it, so this is documentation only.
- Game text is clean. The only old words left are in code comments: `main.js` lines 2, 332 ("spring in the city"), 378 ("A red kite!").
