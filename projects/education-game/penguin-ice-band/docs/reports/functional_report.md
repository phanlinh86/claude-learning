# Functional QA report: Lumi's Ice Band (2026-12-04)

Harness: `tests/e2e/functional.js` (Playwright Chromium, `isMobile` + `hasTouch`, REAL CDP touches / `page.touchscreen`).
Devices: iPhone 393×852 @3 (portrait + 852×393 landscape), iPad 820×1180 @2 (portrait + 1180×820 landscape).
Final run: **102/102 device tests passed** (`SKIP_BOT=1`, 934 s) and **10/10 bot sessions passed** (`BOT_ONLY=1`, 203 s), exit 0.
Also green: `tests/unit/run.js` (57), `i18n_voice.test.js` (44115), `drum_art.test.js` (6583), `tests/e2e/smoke.js`.
No game file was edited.

Note: the box was very busy during the run (2 cores, load 16–18 from other agents' playtests and visual tests). The first full
run had 3 failures. All 3 were timing problems in the harness, not in the game (see "Harness changes"), and they pass after the fix.

## Pass / fail table

| Area | Test(s) | iPh-P | iPh-L | iPad-P | iPad-L |
|---|---|---|---|---|---|
| Boot: no console / page / HTTP errors, title, Play ≥ 44 px, gear | `boot_title` | PASS | PASS | PASS | PASS |
| Assets: `IB.Assets.missing` empty, every required new file loaded, natural size > 0 (seal, seal_clap, puffin, puffin_sing, env {far,mid,ground}_{sunny,breezy,rain,rainbow}, glint/drift/flake/drop/splash) | `boot_title` | PASS | PASS | PASS | PASS |
| Right tap (real touch) → judged ring, right, lantern lit | `tap_right` | PASS | PASS | PASS | PASS |
| Wrong tap → dull ring, wrong, no fail state, round 2★ | `tap_wrong` | PASS | PASS | PASS | PASS |
| Miss / soft taps (sky, band) never wrong | `tap_sky_soft` | PASS | PASS | PASS | PASS |
| Swipes (from the right drum, from the sky), rim tap | `swipe_from_right`, `swipe_from_sky`, `rim_tap` | PASS | PASS | PASS | PASS |
| Song (swipe, band press), cymbal timing | `song_swipe`, `song_band_press` | PASS | PASS | PASS | PASS |
| Rotate mid-round (gesture cancelled, on screen, taps work) | `rotate_mid_round`, `rotate_bouncing` | PASS | PASS | PASS | PASS |
| Surprises: seal pup tap, puffin tap, snowflakes in the rainbow chapter (env = rainbow), EN/VI surprise lines name the arctic friend | `surprise_lamb/bird/fireflies` | PASS | PASS | PASS | PASS |
| Floes: rip / floeTilt / _prip / _pfloeTilt on each drum; floes rock (≤ floeTiltAmp); rip = 1 at land/splash and ~0 after ripT (world time); every `land` is followed right away by a `splash` with the same id/x; `world.setWind` called every frame (~38× / 0.9 s) | `world_floes` | PASS | PASS | PASS | PASS |
| Hint after miss + soft; assist at age 4 (≤ 2★) | `two_misses_hint`, `assist_young` | PASS | – | PASS | – |
| Beat mode (age 4 count): beatListen, too-fast double tap, counts, card, song | `beat_count`, `beat_nudge`, `rotate_beat` | PASS | – | PASS | – |
| Animal prompt "Listen: Arf arf! Where is the seal?" → tap → right line | `animal_prompt` | PASS | – | PASS | – |
| Cymbal tap, song tap, auto song, Lumi / bubble repeat | `cymbal_tap`, `song_tap`, `song_auto`, `lumi_repeat` | PASS | – | PASS | – |
| Talk time answered by tap | `talk_time_tap` | PASS* | – | PASS | – |
| Pause / resume (world frozen, prompt repeated) | `pause_resume` | PASS* | – | PASS | – |
| Visibility pause (finger cancelled, pause screen kept) | `visibility_pause` | PASS | – | PASS | – |
| Second finger ignored; HUD release / tap never reach canvas | `second_finger_ignored`, `release_over_hud` | PASS | – | PASS | – |
| Language EN ↔ VI: logo "Cánh Cụt Lumi / Ban Nhạc Băng", doc title, VI bubble with diacritics sent to the voice, back to "Lumi's Ice Band"; no Bibi/cloud/mây/Cún/moo in any spoken line | `language_switch` | PASS | – | PASS | – |
| Parent gate: 120 ms tap / touchscreen tap / ≤ 1.2 s hold / slide-off do NOT open; 2.3 s hold opens | `parent_gate` | PASS | – | PASS | – |
| Settings persistence (age, lang, name "Mầm", music, sfx, volume) under `ib:` only; URL flags (`age`, `lang`, `speed`, `mute`) never saved | `settings_persist`, `url_age_shown` | PASS | – | PASS | – |
| Audio chain: master/compressor (thr ≤ −12, ratio ≥ 2)/user ×1.6/sfx/music/amb; pause −/+ and slider volume saved and restored | `audio_chain_volume` | PASS | – | PASS | – |
| Weather per chapter: env sunny → breezy → rain → rainbow; breezy wind ≈ 0.97, others ≈ 0.16 / rain 0.42; `world.wind` follows `ambient.wind` (< 0.08); rain chapter `ambient.rain` = 1 + `drop` particles; sunny `glint`, breezy `drift`; rainbowA 0.75; moonA = starsA = 0; ≤ 120 particles | `weather_chapters` | PASS | – | PASS | – |

\* failed in the first run because of harness timing (fixed). Passed in the targeted re-run and in the final full run.

### Bot sessions (full session per age, done screen, stars, Play again / Home)

| Age | Lang | Device | Topics | Rounds | Right | Talks | Result |
|---|---|---|---|---|---|---|---|
| 3 | en / vi | iPh-P / iPh-L | colors/shapes/size/animals | 16 | 32 | 4 | PASS / PASS |
| 4 | en / vi | iPh-L / iPad-P | colors/shapes/count/animals | 16 | 43–44 | 4 | PASS / PASS |
| 5 | en / vi | iPad-P / iPad-L | shapes/count/letters/animals | 15 | 45 | 4 | PASS / PASS |
| 6 | en / vi | iPad-L / iPh-P | lower/initial/add/count | 16 | 43–52 | 4 | PASS / PASS |
| 7 | en / vi | iPh-P / iPh-L | initial/add/sub/oddeven | 16 | 43 | 4 | PASS / PASS |

Each bot run checks these: the session completes with stars > 0; every prompt reaches the voice in the right language; there are no raw keys or `{params}`; VI lines have diacritics; there are **no Bibi / cloud / mây / Cún / moo / cow / puppy / cừu / đom đóm** in any spoken line or in `IB.debug.voiceLog`; the **chapter weather goes sunny → breezy → rain → rainbow** in a real session; and Play again / Home work.

A static sweep of every `IB.I18N` string (EN + VI) found no leftover cloud-drums words either.

## Bugs

No P1 or P2 functional bugs were found. Every in-game behaviour in scope works with real touch on all 4 viewports.

| ID | Sev | Bug | Repro | Where | Suggested fix |
|---|---|---|---|---|---|
| F-1 | P3 | Project `CLAUDE.md` still describes the cloud-drums fork: "Lumi's Cloud Drums · Trống Mây Của Cún Lumi", apricot puppy, "storage prefix `cd:`" (twice), VI title "Cún Lumi", cloud cushions, morning→night. It contradicts DESIGN §0 (prefix `ib:`, "Cánh Cụt Lumi"). Agents that read CLAUDE.md first will be misled. | `head -35 penguin-ice-band/CLAUDE.md` | `CLAUDE.md` lines 1, 4–6, 12, 17, 20, 31, 32 | Rewrite it for the ice band: penguin, ice floes, sunny/breezy/rain/rainbow, prefix `ib:`, VI "Cánh Cụt Lumi", seal pup / puffin / snowflakes. |
| F-2 | P3 | `README.md` is the cloud-drums README. It has the title "Lumi's Cloud Drums · Trống Mây Của Cún Lumi", the apricot puppy text, and the **Play link and `cd` path point to `puppy-cloud-drums/`**, so a reader opens the wrong game. | `sed -n 1,50p penguin-ice-band/README.md` | `README.md` lines 1–4, 14, 33, 49 | Rewrite it. Play link `…/projects/education-game/penguin-ice-band/game/`, `cd projects/education-game/penguin-ice-band`. |
| F-3 | P3 (observation) | The surprise announcement lines ("A baby seal!", "A puffin came to sing!", "Sparkly snowflakes!") are only spoken when `canInterrupt()`. At ages ≤ 4 the surprise arrives about 1 s after the first ask, while that prompt is still protected, so the line is often dropped. In the forced-surprise tests the seal and snowflake lines were not in the voice log (the puffin line was in 2 of 3 tries). This is by design (prompts are protected), but the child often sees the seal without Lumi naming it. | `TESTS=surprise_lamb ONLY=ipad-landscape node tests/e2e/functional.js`, then look at `IB.debug.voiceLog` after the `lamb` event | `game/js/main.js:418–441` (`case 'lamb' / 'bird' / 'fireflies'`), `world.js` CONFIG `surpriseYoungAt: 1.0` | Optional: queue the surprise line (non-interrupting) after the protected prompt ends, instead of dropping it. Or spawn the young-age surprise after the prompt protection window (≈ 3 s). |

## Harness changes (`tests/e2e/functional.js`)
- **New tests:** `world_floes` (CORE, all 4 devices) and `weather_chapters` (EXTRA).
- **Assets:** `boot_title` now checks `IB.Assets.missing`, the required new files, natural size > 0, and loaded = total.
- **Ice-band strings and voice log:** `language_switch` uses the ice-band logo/title strings and scans every spoken line for a `BANNED` regex of cloud-drums leftovers. `animal_prompt` now uses the seal ("arf arf"), not the cow. The storage message now says `ib:`.
- **Surprises:** they now check the chapter env (snowflakes need `rainbow`), that the EN/VI surprise lines name the arctic friend, and that no banned words are spoken.
- **Bot runs:** they now check for banned words, stars > 0, and the real-session weather sequence sunny → breezy → rain → rainbow.
- **Timing fixes:**
  - `world_floes` waits in world time, not wall time.
  - `talk_time_tap` turns the bot off in the same frame Talk opens.
  - `pause_resume` waits up to 4 s for the repeated prompt.
- **New mode:** `BOT_ONLY=1` runs only the 10 bot sessions.
- Run with: `node tests/e2e/functional.js` (all, about 20 min on an idle box), or `SKIP_BOT=1`, `BOT_ONLY=1`, `ONLY=<device>`, `TESTS=a,b`. It exits 1 on any failure.
- Screenshots and `results.json` are written to `tests/out/functional/`.
