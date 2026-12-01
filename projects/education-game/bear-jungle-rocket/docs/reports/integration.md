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
