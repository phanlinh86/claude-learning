# Integration report — Coco's Coconut Rocket (integrator, 2026-12-08)

Files owned and rewritten: `game/index.html`, `game/css/style.css`, `game/manifest.webmanifest`, `game/js/{assets,audio,render,
ui,main}.js` (`storage.js` unchanged: prefix `cr:` was already right), `tests/e2e/{smoke,functional,screens,serve}.js`,
`tests/visual/report_shots.js` (new), `tests/visual/capture.js` (comment), `README.md`, `CLAUDE.md`.

## Results (last run)
| suite | result |
|---|---|
| `node tests/unit/run.js` | 34 / 34 (≈ 370 s) |
| `node tests/unit/i18n_voice.test.js` | 91 085 passed, 0 failed |
| `node tests/unit/isle_art.test.js` | 17 924 passed, 0 failed |
| `node tests/e2e/smoke.js` | iPhone portrait + landscape PASS: a REAL CDP slingshot drag (touchStart on `debug.rocketScreen()`, 8 touchMoves to `debug.pullFor(answer)`, touchEnd) → `grab, aimChange(answer), right, launch, dock (err ≤ 2 px), home, pouch`; a real tap on the next island → `right, aim, launch, dock`; bot sessions age 4 / 3 to session-done (pull + tap launches both used) |
| `node tests/e2e/functional.js` | 103 / 104 in 1044 s (31 tests on iPhone portrait + iPad portrait, 16 core on both landscapes, 10 bot sessions ages 3–7 × EN / VI). The one failure (iPad portrait `voice_policy`: the bubble read 60 ms after the "Whee!" started, under CPU load from a parallel screenshot run) was a fixed wait in the test; it now waits for the bubble (≤ 1.2 s) and passed 3 / 3 reruns |
| `node tests/visual/report_shots.js` | ok, 38 screenshots in `docs/reports/screens/`, looked at |

Zero console / page errors and zero missing assets in every run.

## Decisions
- **index.html**: script order exactly DESIGN §5 (`… content, coco_points, world, … input, isle_art, canopy_art, render, ui,
  main`); title / meta / apple title / aria label / logo for Coco; theme colour = the sunny sky top `#A9D8F2`.
- **assets.js**: preloads what is on disk: 10 `coco_ride_*`, `coco_{stand,dance,title}`, `rocket_{back,front}`, `flame`,
  `parrot(_call)`, `dolphin(_flip)`, `fish`, `flag`, 12 animals, `far_/mid_` × 4 lagoon moods, `sun`, `cloud_{a,b,rain}`,
  `rainbow`, 11 particles (`drop`, `bubble`, `shell` new), `ui/star(_empty)`, `icon`.
- **render.js** (rewritten):
  - The RECIPE block (`MOODS` … `RECIPE_TABLES`, `envLayout`, `tileXs`, `drawEnv`) is pasted verbatim from `tools/env_scenes.js`.
    `rainbowA = RAINBOW.rainbow.a × ambient.rainbow` (the 3 s fade-in) for the rainbow mood only; weather cloud `cloud_rain` →
    kind `'rain'`. Then `drawLianas` + `drawSea` per mood (crossfaded), ripples (`world.ripples` + `weather.rainRipples`).
  - Islands: `translate(x, y) → rotate(roll) → scale(scale)`, roll = `rot − wobRot·wob` (the world's rot already contains the
    wrong-tilt, and `drawIsle` tilts by `wob` itself about the waterline — passing both would double it); `sub` and `dip` are
    divided by the island's scale (island space). While `sub > 1` the thing is clipped at the waterline: full above, a 22 %
    ghost below, so a rising island's thing comes up THROUGH the surface instead of floating in front of the water.
  - Map: `drawVine(layout.map, {slots, mapX, lit, x, postY})` with `postY = shoreY(L, mapX) + 18` (landscape: the post stands in
    the dune) or a short stub under the map (portrait: the map stands on the beach, MECHANICS §0.1). Stamps:
    `drawLantern(thing, stampD·pop)`.
  - Slingshot: `drawPlatform(layout, {pouch, stretch, wob})` before the surprises; the pouch is the interpolated
    `sling.pouch` (twins `_ppouchX/_ppouchY`). While `sling.attached` the front strands are drawn after the rocket; once the
    rocket has left, the front strands go right after the back pass (the band twangs on its own).
  - Rocket + Coco: the MECHANICS §8 sequence with `layout.rocketS` and `rocketPoints().boboScale`; ride frames
    `coco_ride_*`, mouth flaps while speaking. Parrot feet (80,136) × 0.5, mirrored for `face = +1`; dolphin centre (110,70) ×
    0.62, `rot + flip` about its body, clipped at `wl` (faint under the water); fish 60×40 at `max(22, 5·r)` px wide, 55 %
    alpha under the surface, full in the air.
  - Wave wipe = `IsleArt.drawWave`; banner = a driftwood board with a parchment face and two starfish corners.
  - Title: Coco WAVES from the rocket in the real slingshot (`coco_ride_wave` / `happy`) — not `coco_title.svg`, whose small
    built-in slingshot would have been a second slingshot next to the real one (art_coco.md); three islands placed
    farthest-point clear of the measured DOM title boxes, the map, slingshot and perch; a golden aim arc to the nearest one
    shows the gesture; the map shows two stamps.
  - Session done: the finished map (route lit, X sparkling, the session's last 4 stamps), three flagged golden sandbars, the
    empty rocket (coconut nose cone) in the slingshot, Coco dancing on the beach (`coco_dance` / `coco_stand` on the beat),
    bubble bursts at the X + confetti.
  - Talk-time picture: the thing on a small island in a patch of lagoon (no palm).
- **main.js**: CR.Input → `world.pointerDown/Move/Up`, `cancel` → `world.pointerCancel()`; rotation, pause, blur, hidden page,
  Talk time and the title all cancel a pull. VOICE §3 table: `grab` / `aimChange` silent (squeak / tick sounds); ONE
  `Voice.sayTwang` per flight (`flightLineSaid`, reset at `right` / `grab`) at `aim` (tap path) or `launch` (pull path), with
  `cut: ['prompt','wrong','hint']`; the prompt loses its guard at `right` and `launch`; `slingHint` → `sling.hint` (≤ 1 / 4 s,
  else the prompt again; the same frame's `pokeBobo` is ignored); `plop` → `sling.plop` (≤ 1 / 3 s; the round's 3rd plop →
  `sling.hint`); `bounce` / `flag` / `home` rare; `treasure` queued after the finale count; counts `'starfish'` / `'stamps'`;
  `garland` → `sayStamp` (tag `stamp`); fireworks → weather bubbles + shells at the X (+ bubbles at the lagoon centre); the
  idle nudge says `sling.hint` from the 2nd nudge of a chapter in which the child never pulled. New stats: `pullLaunches`,
  `tapLaunches`, `grabs`, `plops`, `slingHints`, `bounces`, `homes`, `flags`, `treasures`, `stamps`. Hooks:
  `debug.rocketScreen()`, `debug.pullFor(id, k)` (CSS px), `debug.cocoScreen()`.
- **audio.js**: same loud chain (playback session, compressor −18 dB / knee 12 / 4:1 / 4 ms / 180 ms, ×1.6 makeup × volume).
  New: `setStretch(k)` — a continuous creak (band-passed noise + a low saw through a square-wave "grain"), pitch and level follow
  `sling.stretch` (main feeds it every frame while pulling / self-pulling, 0 otherwise); grab squeak, aim tick, TWANG + whoosh
  scaled by power, splash + pomf, boing, plop, glug, flag flap, stamp thunk + ding, home whee, pouch thud, treasure chime run,
  bubble-pop fireworks, parrot squawk, dolphin clicks + whistle, fish plinks, surf wipe. Ambience: waves swell + gulls / surf
  (sunny), wind + gusts (breezy), rain hiss + drips (rain), calm waves + wind chimes (rainbow). Music: ukulele (sunny, breezy),
  steel drum (rain, rainbow). Old names (`lantern`, `toucan`, `whoop`, `twinkle`) stay as aliases.
- **css**: lagoon palette (sand rims, sea-teal accents), `#loading` gradient = sky / sea / sand; the longer logo line is scaled
  in portrait (`.84em`, phones `.74em`) so "Coconut Rocket" never overflows (checked by `boot_title`).

## Small fixes in other modules
- Deleted the jungle-only art nothing references any more (art_env.md: "once nothing does"): `env/{far,mid}_{morning,noon,
  sunset,night}.svg`, `env/moon.svg`, `particles/{firefly,butterfly,mist,dust}.svg`.

## Tests added / changed
- smoke: one real slingshot drag + one real tap (see above). functional: new `pull_right` (aim snapped while holding, exactly one
  flight line, pouch landing ≤ 2 px), `pull_wrong` (launch `wrong`, landed wrong + bounce + pouch, 1 miss, kind words, next pull
  lands), `pull_plop` (a direction outside every aim cone → `plop`, no miss), `rocket_tap_hint` (tap on the rocket → `slingHint`,
  demo hand `drag`, the hint line; the hand vanishes when pulling), `rotate_mid_pull` (viewport rotated mid-drag → no launch,
  rocket back in the pouch within 3 px, a new pull lands); `voice_policy` covers the pull path (twang at the release) and the tap
  path (twang at `aim`), no countdown; `bobo_repeat` → `bubble_repeat` (a rocket tap is now the gesture hint).

## Known issues / not verified
- Real iOS devices not tested (Chromium touch emulation only): the "Whee!" timing with iOS `onstart` delays, the creak level on a
  phone speaker, the Vietnamese "Cô Cô" pronunciation.
- In a sinking island the thing stays visible above the water until the fade (it reads as sinking, not as a bug).
- The title's golden aim arc may pass behind the ▶ button on some shapes (decorative only).

## Fix pass (visual QA P2-1/2/3 + P3s, 2026-12-08)
- P2-1 fish: drawn in canvas (render `_fishBody`), opaque soft peach with a cream belly, coral fins and a `#3F5A6A` outline,
  radius 10–14 logical px (the world's `f.r`, old 5–8 values mapped up), 90 % alpha under the surface.
- P2-2 bubble: `UI._fitBubble` never shrinks below 20 px (a long VI prompt takes a 3rd line and may reach a little below the
  reserved box); the last two words of each sentence sit in a `white-space: nowrap` span ("let go!", "thả tay nhé!"),
  `text-wrap: pretty`. textContent is unchanged (tests compare it with the spoken line).
- P2-3 starfish (`isle_art.js` STAR, small fix in artist B's module + its hex assertion in `tests/unit/isle_art.test.js`): coral-salmon
  `#EE8766` / rim `#6E2E1A` (RGB distance > 60 from every answer colour, outline 7:1 on the sign); signs and sums drawn 15 %
  bigger on phones (render), sum / numeral digits bigger in `drawTile`.
- P3: Coco slides right of the rowboat / sandcastle / hut on the done screen (CanopyArt.homeProps); title islands kept whole
  (±0.72·S margin); the title arc only goes to an island whose dots stay clear of the DOM title boxes (else none); no palm
  sprout on sign / tile islands; a sinking island's thing fades with its depth (gone at 0.6·itemH under).
- `docs/reports/screens/` is git-ignored; 6 small JPEGs (41–95 KB) in `docs/reports/shots/` for the README.
- Reruns: isle_art 17 924 / 0 failed, smoke PASS (both phones, real drag + tap), `tests/qa/functional_qa.js` 53 / 53.
