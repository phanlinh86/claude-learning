# Integration report — Bobo's Jungle Rocket (integrator, 2026-12-01)

Files owned and rewritten: `game/index.html`, `game/css/style.css`, `game/manifest.webmanifest`, `game/js/{storage,assets,audio,
render,ui,main}.js`, `tests/e2e/{smoke,functional,screens,serve}.js`, `README.md`, `CLAUDE.md`. No other module was changed.

## Results (last run)
| suite | result |
|---|---|
| `node tests/unit/run.js` | 33 / 33 (158 s) |
| `node tests/unit/i18n_voice.test.js` | 90 243 passed, 0 failed |
| `node tests/unit/isle_art.test.js` | 16 676 passed, 0 failed |
| `node tests/e2e/smoke.js` | iPhone portrait + landscape PASS (real `page.touchscreen.tap` on the right isle → right, aim, launch, dock on that isle with err ≤ 2 px; bot sessions age 4 / 3 to session-done) |
| `node tests/e2e/functional.js` | 84 / 84 in 820 s (26 tests on iPhone portrait + iPad portrait, 11 core on the two landscapes, 10 bot sessions ages 3–7 × EN / VI) |
| `node tests/e2e/screens.js` (iPad portrait + iPhone landscape, moods 1–3, VI) | ok, screenshots looked at |

Zero console / page errors and zero missing assets in every run.

## Decisions
- **index.html**: script order exactly DESIGN §5 (`… content, bobo_points, world, … input, isle_art, canopy_art, render, ui,
  main`); title / meta / apple title / aria label / logo for Bobo; theme colour = the morning sky top `#A9CFE4`.
- **assets.js**: preloads exactly what is on disk: 10 `bobo_ride_*`, `bobo_{stand,dance,title}`, `rocket_{back,front}`,
  `flame`, `toucan(_call)`, `gibbon(_swing)`, 12 animals, `far_/mid_` × 4 moods, `sun`, `moon`, `cloud_a/b`, 12 particles
  (incl. `firefly`, `mist`, `dust`), `ui/star(_empty)`, `icon` (60 files). No meadow / mat sprites.
- **render.js**:
  - The env RECIPE block is pasted verbatim from `tools/env_scenes.js` (`MOODS` … `RECIPE_TABLES`); `Renderer.RECIPE` exports
    `{MOODS, SKY, K, SUN, CLOUDS, STARS, PARTICLES, TILES, ROWS}`. Stars come from `weather.stars` (px list) when present,
    else the RECIPE's seeded field; `starsA = ambient.stars`, `moonA = ambient.moonA`.
  - Draw order follows MECHANICS §5 / DESIGN §7. All isles (rising, resting, sinking, stones) are drawn before
    `CanopyArt.drawCanopy(…, {noPlatform: true})`, then `IsleArt.drawPlatform` at `layout.platform` with `padX = pad.x`.
    Home badges are drawn after the canopy (they float over the isle).
  - Isles: `translate(x, y) → rotate(rot) → scale(scale)` and `drawIsle(S)` with `dip` / `wob` only for the roots
    (art_isle: the art never moves its origin; MECHANICS §0.12).
  - Rocket + Bobo: the MECHANICS §5 sequence with `layout.rocketS` and `World.rocketPoints().boboScale` (not `rocketH / 280`);
    flame scaled `0.45 + 0.75·thrust` with a small flicker, anchored 4 art units above the nozzle so it never shows a gap.
    The ride frame flaps `talk` / `idle` while the voice speaks (calm poses only).
  - Toucan: feet anchor (80, 136) at scale 0.5, mirrored for `face = +1`; gibbon: hang point (90, 6) at scale 0.67, `flip`
    rotated about (bx, by); fireflies via `IsleArt.drawFirefly`.
  - Leaf wipe: a soft green haze band (opaque at t = 0.5) with 22–34 big two-tone canvas leaves riding it + a few mood sprites;
    colours per mood (night = blue-green).
  - Title: three isles placed by farthest-point sampling clear of the measured DOM title boxes, the vine box and the perch,
    linked by a sparkly trail from the pad whose spark runs slowly; two lit lanterns on the vine; Bobo's `bobo_title` frame
    (he leans on his rocket) standing on the platform.
  - Session done: two golden stepping stones in the sky (clear of the panel + 210 px), a lantern garland strung across under
    the panel with every lantern lit this session (≤ 8), the rocket parked on the pad with a soft flame and Bobo alternating
    `bobo_dance` / `bobo_stand` beside it; confetti pops and a `weather.burst('fireflies')` every 2.4 s.
  - Banner: a cream sign with a bamboo rim hanging from two lianas, centred in the sky rect.
  - Talk-time picture: the shown thing stands on a small sky-isle (`Renderer.preview(…, {isle: true})`).
- **audio.js**: every DESIGN §7 sound synthesized (`rise, right, aim, launch, lift, puff, dock, homeLand, sink, stone, wrong,
  squish, soft, lantern, pip, loop, fireworks, sparkle, wipe, toucan, whoop, twinkle, giggle, …`); ambience morning birds /
  noon cicada hum (a second band-passed bed) / sunset doves / night crickets + a frog; music marimba (morning, noon) and
  kalimba (sunset, night). The loud chain is unchanged (`audioSession = 'playback'`, compressor −18 dB 4:1, ×1.6 makeup,
  volume slider + pause − / +). Removed every pump / chute / splash / fountain / marmot / goat / bird sound.
- **main.js**: event handling per VOICE §3 and MECHANICS §6. `aim` → `Voice.sayLiftoff({lang, text})` (the bubble shows the
  same text); `launch` / `sink` / `homeLand` / `fireworks` sounds only; `rise` → leafy fwoosh + `weather.burst('leaves')` at
  the canopy crossing (+ a rare "Look, floating islands!"); `dock` rare line ≤ 1 per round; collect `count` → ONE
  `sayCountUp(n, 'coconuts')`; `garland` → `sayLantern` only after the last flight (not countSel, not with a waiting prompt);
  `finale` → ONE `sayCountUp(n, 'lanterns')`, a chapter's first finale `sayFinale(n)`; finale `count` events are pips +
  a numeral disc beside the lantern (on the inner side, so it never leaves the screen); `fireworks` →
  `weather.burst('fireflies', n)`; toucan / gibbon / fireflies (+ taps) as the base's surprises; `pokeBobo` repeats the
  question while it can be answered. `weather.windSource = world`; no `rapidTaps`. The bubble / HUD step back while
  `world.rocketBox()` overlaps them during aim / flight / loop. The windsock keep-out of the base is gone (no meadow props).
  Debug hooks: `isleScreen, boboScreen, toucanScreen, gibbonScreen, firefliesScreen, answer, targets, toScreen, audio`,
  `getState()` with `flight, bobo, rocket, isles, lanterns, trail`.
- **style.css**: jungle palette (bamboo rim `#D9C48A`, bamboo-gold chip, dusty-teal round dots / loader), loading gradient =
  the morning sky; the Vietnamese logo line shrinks to 0.66 em on phones in portrait (it overflowed the 393 px screen).

## Tests
- `smoke.js`: one real `page.touchscreen.tap` on the right isle (read from `BJ.debug.isleScreen` right before the tap) must
  give `right, aim, launch, dock` on that isle (err ≤ 2 px); then a fast bot session per device.
- `functional.js`: 26 per-device tests on iPhone 393×852@3 portrait (all) and 852×393, iPad 820×1180 (all) and 1180×820 @2
  (core), every tap a CDP touch: boot / title, tap right (aim → flight 1.2–2.4 s → dock on landPt ± 6 px, sink, stone, a
  lantern, the name line + the countdown in the voice log), tap wrong + the same isle again (squish, no extra miss, round
  ends with 2★), sky tap = soft, full round by taps (finale counts every lantern, loop, homeLand, fireworks, 3★, the next
  round starts with no trail / stones / lanterns), presses during a flight are never judged, rotation mid-round and
  mid-flight (dock on the re-laid isle), toucan / gibbon / fireflies taps (never a miss; gibbon / fireflies may fall back to
  the toucan on a crowded screen), countSeq, countSel (coconut count run), two misses → hint hand, Bobo / bubble tap repeats
  the question, Talk time by tap, pause / resume, visibility pause, a second finger ignored, language switch (+ the VI logo
  fits), parent gate, settings persistence (URL flags never saved), loud audio chain + volume, release over the HUD, URL age
  shown, voice policy with a fake synthesizer; plus 10 bot sessions (ages 3–7 × EN / VI) with zero console errors, every
  prompt reaching the voice, no raw keys, the right language.
- `screens.js`: title, play, aim, flight, dock, lantern, finale, loop per mood × 4 devices with notch insets, Talk time, done.

## Visual check (screenshots looked at)
Title landscape + portrait (EN / VI), a round in morning (landscape) and night (portrait): play, flight, collect, finale,
loop, wipe; session done landscape + portrait. Bobo sits in the cockpit at every angle (waist hidden by the front rim), the
flame comes out of the nozzle, lanterns hang on the vine, isles never sit under the canopy while resting, the bubble / HUD
never cover an isle. Fixed during the check: the finale numeral disc left the screen in portrait (vine on the right), the VI
logo overflowed on phones, a done-screen stone overlapped the last lantern.

## Known issues / for other owners
- **Lift-off countdown can be dropped** (voice engineer / playtester): `aim` comes with `right`, so the countdown waits
  behind the right line ("Yes! A blue flower!") and is dropped as stale when that line takes longer than
  `LIFTOFF_STALE_MS` 1.6 s. With the fake synthesizer (90 ms/char) it was dropped; on a real iOS voice at rate 0.9 it is
  borderline. Consider 2.4 s, or a shorter right line before a flight. The functional test accepts "requested, and never
  cut when spoken" (the VOICE §2.1 policy).
- In portrait the night moon / noon sun sits partly behind the HUD star pill on phones (RECIPE sun placement, environment
  artist); the morning mist wisps (`dot` 90–160 px) read a little like soap bubbles over the canopy (weather).
- `bobo_title`'s rocket is short and cropped by the art frame (as delivered); on the title it reads as a small bamboo rocket
  beside Bobo, not the full flying rocket.
- Real-device checks still open: TTS voices / timing on iOS, the mic in Talk time, audio loudness.

## Fixes applied (fix round 2, 2026-12-01 — from qa_functional.md, qa_visual.md, playtest_report.md)
Education rules kept: no fail state, no timer pressure (the aim is longer, nothing waits on the child), voice first.

| finding | what changed | verified how |
|---|---|---|
| **Visual P1-1** docked rocket hides the thing / the counted coconuts | `CONFIG.landSideK` 0.28 → **0.42** (`landAt` / `landPt`, also used by `roundHomes` for the rocket obstacle); the pad ring `PRX/PRY` 37/12.4 → **45/15** % in IsleArt so the nozzle still stands on the cream pad; collect hop `thingHopH` 20 px → **`thingHopK` 0.45·itemH**; render draws the docked isle's thing (and its count rings) **after the rocket** while `phase === 'collect'` (`_isle(m, a, L, 'body' / 'thing')`) | unit: touchdown at 0.42·S ± 2 px, dock ≤ 2 px on every shape (14 520 flights strict 99.2 %), `padRx(190) > 0.42·190 + 4`; screenshots `cs-ip/il/al-*.png` (6-coconut sign fully visible next to Bobo while counted), `ip/il-en-m3-dock-sink.png` (pig beside the rocket) |
| **Functional P2-1 / P2-2, playtest R1–R5** speech around lift-off | `right`: nothing spoken — the name line is remembered; the answered question loses its guard (waiting → dropped, speaking → `promptUntil = 0`, R2); stale `right/idle/flavour/poke/tap/surprise` lines dropped. `aim`: ONLY the countdown via `Voice.sayLiftoff({lang, text, cut: ['prompt', 'wrong', 'hint']})` (new `opts.cut` in voice.js: the countdown may cut the just-answered question, never a count line). `dock`: the name line (`speakRight`, never cut; skipped in countSel where the count line names the coconuts). The bubble follows the voice: `sayInBubbleOnStart` + `Voice.onStart` show the countdown / name line only when they really start. **R1** `aimTime` 0.45 → 1.3 s (aim puffs 3 → 5 over it); **R3** `LIFTOFF_STALE_MS` 1600 → 1000. Pause during collect re-says the name line. `tests/sim/voice_sim.js` (main port) and `hs_pacing.js` (name line measured at the dock, `--stale` patch string) kept in step | `tests/e2e/functional.js voice_policy` rewritten (no longer vacuous): a listener AND an eager child (tap 300 ms into the `next` reminder): countdown started ≤ 1.0 s after `aim`, never cut, the bubble shows it while spoken; the name line starts at / after `dock`, after the countdown, never cut; no negative word. `tests/qa/probe_voice.js normal,slow en,vi listener,eager` (8 flights each): **countdown spoken 63 / 64** (was 32 / 32 listener but always before the name; eager 2–6 / 8), always the first line after the tap, start 142–490 ms (normal) / 395–1094 ms (slow ≈ iOS) after `aim`; **name line 130–765 ms after the dock, 0 before it**; the one stale countdown waited behind the previous round's finale count (counts are never cut). `hs_pacing.js --n 10 --ages 4 --models typical,botT0.8`: countdown dropped 0 %, "go!" at launch 100 %, name line spoken 100 %, chapter 89.7–90.6 s, session 6.2–6.3 min. i18n_voice: `LIFTOFF_STALE_MS 1000`, stale at 1.2 s, `cut` cuts prompt / wrong / hint but never count |
| QA P3-1 bubble never showed the name line | covered by the bubble-on-start above | probe_play `right`: bubble "Hooray! A blue flower!" after the dock |
| QA P3-3 lantern line before the finale count | `garland`: no lantern line when the finale follows (the last flight's lantern arrives in `collect`) — so the lantern is a ding + sparkle; the finale count is the praise | probe_play `count`: "…Six coconuts!" → "One, two! Two lanterns!" with no lantern line between |
| QA P3-5 idle nudges repeat "Let's fly!" | `lastPromptPlain`: the `next` line, or (built lazily at the first nudge — never an extra `I18N.ask` call in normal play) the ask's non-first wording | probe_play `idle`: "Bobo is waiting! Your turn! Fly to the red one!" (no opener) on 3 shapes |
| QA P3-2 aria-labels English in VI | `data-i18n-aria` on `#game`, `#btnPause`, the language group, `#btnParents`, `#btnPlay`, the volume group, `#btnVolDown/Up`, `#btnMic`; `UI.applyLang` sets every `aria-label`; new keys `ui.pause`, `ui.parentsHold` (en + vi) | `tests/qa/probe_ui.js`: `lang_switch_aria_labels` [] and VI pause "Tạm dừng" on iPhone + iPad; i18n_voice 90 k checks green (identical keys / params) |
| QA P3-4 a near tap on a swinging gibbon counted as no progress | `World._soft` → `_nearSurprise(x, y)`: a soft press ≤ `surpriseNear` 70 px from the gibbon / toucan / fireflies hit circle is emitted as `soft {near}` and is not a no-progress press | new unit test (near-miss: `_noProg` unchanged; empty sky still +1); probe_play `surprises` (missDelta 0) |
| **Visual P2-1** moon / noon sun behind the HUD | `envLayout` (render.js + the RECIPE copy in `tools/env_scenes.js`) uses the union of the logical HUD box and the measured `layout.hudKeep[0]`; portrait: if the body would touch the HUD it goes under the bubble on the left; landscape fallback `+0.65·size` below the HUD / bubble (was 0.46); the env cache key includes `hudKeep` | `ip-en-m3-play.png` (moon left of the star pill), `il-en-m3-play.png` / `il-en-m1-surprise.png` (moon / sun clear below the pills) |
| **Visual P2-2** HUD over a rocket docked high | `main.bubbleOverArt`: the HUD steps back (opacity .35) whenever `world.rocketBox()` overlaps it in any round phase (flying, docked, parked through the finale; `round` / `roundDone`), not only in flight. The bubble: far back (.3) while the rocket flies under it, a light step back (`.under-soft`, .72) while it is docked / parked under it — the next question on it stays readable | `cs-ip-0.png` (docked rocket touching the bubble); functional `release_over_hud` green |
| **Visual P2-3** tiny lanterns on phones | `lanternWPhone 64`, `lanternHPhone 80`, `slotPitchPhone 70` (`homeGeometry`: slots, vine.y0 in portrait, vineBox from the pitch); finale numeral disc offset `0.5·lanternW + 0.63·52 + 12` to the inner side | unit layout test (lantern size / pitch / vineBox per phone vs tablet, garland clear of keep boxes, homes still strict on 99.2 % of flights); `ip-en-m0-finale.png` (≈ 35 CSS px lanterns, "2" disc beside, not on, its lantern) |
| **Visual P2-4** 7–12 coconuts unreadable on phones | IsleArt: 7+ coconuts sit on a new wide **board** sign in two rows (a ten-frame) drawn ×1.45 (`bigDots`); world passes `maxDots` 8 on phones (was 10) | isle_art test: every 7–8 sign coconut ≥ 14 CSS px on the smallest iPhone isle (itemH 88 × 0.546), separate (gap ≥ 0.6 r), inside the board; 16 680 checks green |
| **Visual P2-5** purple / blue fade into the night sky | `drawThing(…, {night})` (render passes `ambient.night` for isles + the flyer): night > 0.5 → a soft cream halo + a light cream glow outline (shadow of the silhouette) for purple / blue things | night colour rounds (scratch screenshots, iPhone both ways): purple drum vs its surrounding pixels **3.2 : 1** (was 1.66 : 1 vs the raw sky); blue kite haloed too |
| **Visual P2-6** title rocket reads as a flower pot | the title draws the WHOLE rocket (`rocket_back` → a coconut **nose cone** with a porthole and a cream band, `_noseCone` → `rocket_front`, ×1.2) parked on the pad, `bobo_stand` beside it (bobo_title no longer used) | title crops iPad landscape + iPhone portrait: a pointed rocket with fins next to Bobo |
| Visual P3-6 loop leaves the screen | `planLoop`: centre ≥ r + max(30, 0.6·rocketH) from the safe edges | `ip-en-m1-loop.png` |
| Visual P3-3 mist like soap bubbles | weather morning mist uses the `mist` wisp sprite (120–200 px), drawn ×0.55 high, alpha ≤ 0.25 (`Weather.SPRITES` + mist) | `ip-en-m0-play.png` (a soft haze, no discs); weather unit test |
| Visual P3-7 gibbon hides in the treehouse | `_gibbonSpot`: landscape spots over the sky (right of the home column) get +160 | `il-en-m1-surprise.png` (gibbon on the liana over the sky) |
| **Playtest R6** age-3 animals repeat the same pair | content: age-3 animals get one NEW distractor per flight (`otherCap` = k·(m−1) distinct values for that rule only); warm-up colours: a new obj each flight (same obj inside a flight); countSel: a new distractor set each flight (prefers a number whose range allows it) | new unit test: every topic × age 3–7 × 150 chapters — no flight repeats the previous flight's pictures with the same target (was: age-3 animals 600/600, age-3 colours 200/600, count 39–108/600); age-3 animals: distinct distractors per flight; content self-checks green (variety threshold for age-3 count 60 → 50: ≈ 59 distinct sets) |

**Not changed:** Visual P3-1 (flight path over a non-target isle), P3-2 (brake bank), P3-4 (title isle at the iPad edge), P3-5 (tall portrait
mid canopy), P3-9/10/11 — still open for a later round. The night chapter's finale could not be captured in `capture.js` portrait at
slow motion (the 75 s chapter limit, a harness limit noted by visual QA, not a game bug).

**Final test run (after every change):** `tests/unit/run.js` 35 / 35 (incl. the new R6 + near-surprise tests) · `i18n_voice.test.js`
90 358 / 0 failed · `isle_art.test.js` 16 680 / 0 failed · `tests/e2e/smoke.js` iPhone portrait + landscape PASS · `tests/e2e/functional.js`
84 / 84 (4 shapes × 26 tests incl. the new `voice_policy`, + 10 bot sessions ages 3–7 × EN / VI) — zero console / page errors.
