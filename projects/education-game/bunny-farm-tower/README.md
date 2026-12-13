# Momo's Farm Tower · Thỏ Momo Xếp Tháp Nông Trại

A learning game for children aged 3–7 (default 4) for iPhone and iPad, in English or Vietnamese, with voice.
Momo, a little bunny girl in a straw sun hat, wants the golden carrot that rides a little cloud above the farm.
Wooden crates wait on the grass. Momo asks "Find the RED crate!" and the child **taps** it: the **barn hoist** rolls
over on its beam, the hook drops and clicks on, the rope reels in and the crate swings like a real pendulum under the
trolley, then drops — *clonk!* — onto the hay-bale tower, which wobbles like stacked wood but never falls. Dragging
works too. A wrong crate bonks off the top and hops home ("Boing! That's blue. Find red!"); after two misses the right
crate glows. When the tower reaches the carrot, a sunflower pops on every crate while Momo counts, Momo does a
**super hop** up beside the tower, grabs the carrot at the top of her jump and munches it; the sunflowers turn into
butterflies and two hens peck by. The time of day changes each chapter: morning → noon → sunset → starry night.

Made on 2026-12-13 with `/build-education-game random 4`. Mechanic family *build* (stack the right blocks, real
physics).

**Play:** https://phanlinh86.github.io/claude-learning/projects/education-game/bunny-farm-tower/game/

## On iPhone / iPad
1. Open the link in Safari and tap once (iOS only plays sound after the first tap).
2. Sound is loud by default and follows the media volume; change it in the parent settings or with − / + in the
   pause menu.
3. **Add to Home Screen** for a full-screen app icon without the Safari bars: Safari → Share (square with an arrow) →
   *Add to Home Screen* → *Add*. Start the game from the new "Farm Tower" icon.
4. **Vietnamese voice:** iOS only speaks Vietnamese if a Vietnamese voice is installed. Settings → Accessibility →
   Spoken Content → Voices → **Vietnamese** → download **Linh** (the "Enhanced" one sounds best). Then choose
   *Tiếng Việt* in the game's parent settings. Without the voice, the words still show in Momo's speech bubble.
5. Turn off Silent Mode (the switch / Control Centre bell) if there is no sound at all.

## For parents
Hold ⚙ on the title screen for 2 seconds: age (3, 4, 5, 6, 7+), language, child's name, volume, sound effects, music,
Momo's voice, answering by talking (microphone). No losing, no timers. A tap (quick or slow) on a crate is an answer;
after two misses the right crate glows and a ghost hand shows the tap; after three the wrong crates go away. Nothing
leaves the device (settings and stars are stored in the browser). If nobody plays for about 2 minutes the game pauses.

Four chapters per session (one per time of day), each ending with **Talk time** — one question with big picture or
number buttons:

| age | chapters |
|---|---|
| 3 | colours · shapes · big & small · farm animals by their sound ("Who says moo?") |
| 4 (default) | colours · shapes · counting 1–5 (eggs on the crate) · farm animals |
| 5 | shapes with mixed colours · counting 1–10 · capital letters · farm animals |
| 6 | capital ↔ small letters · first letter of a word · adding within 10 · counting to 12 |
| 7+ | adding within 20 · taking away within 10 · first letter · odd & even |

## Develop
```bash
cd projects/education-game/bunny-farm-tower
python3 -m http.server -d game 8000        # then open http://localhost:8000
node tests/unit/run.js                     # mechanics, content and layout unit tests (≈ 75 s)
node tests/unit/i18n_voice.test.js         # language + voice tests (EN and VI)
node tests/e2e/smoke.js                    # real touch tap + drag + bot sessions on iPhone / iPad viewports
node tests/e2e/functional.js [groups]      # real touch: gate, settings, volume, tap / slow tap, drags, hoist, rotation, Talk …
node tests/e2e/qa_probe.js slowtap         # one QA probe group (see the file for the others)
node tests/visual/ft_capture.js [sections] # screenshots into docs/reports/visual (screens moods topics contrast nonotch)
node tests/sim/hs_pt4.js --n 30            # headless high-speed playtests with child models and the voice queue
```
`functional.js` takes about 10 minutes. Run it in the background (`nohup node tests/e2e/functional.js > tests/out/f.log
2>&1 &`) or with fewer groups; a run killed by a 10-minute tool timeout shows false "browser closed" failures.
The e2e tests need Playwright with Chromium (`require('playwright')`).

URL switches (never saved): `?speed=8&bot=1&autostart=1&autorestart=1&seed=3&mute=1&debug=1&age=5&lang=vi&level=2&novoice=1&skill=0.6`.
`window.BT.debug` exposes the world, the renderer, state and controls.

Design contract: `docs/DESIGN.md`; tuned numbers: `docs/MECHANICS.md`; voice: `docs/VOICE.md`; test-team reports (with the
fixes applied): `docs/reports/`.
