# Visual QA — Coco's Coconut Rocket (2026-12-08)

Report-only pass by the visual QA tester. No game code was changed.

**Setup:** Playwright Chromium, deviceScaleFactor 1, notch insets emulated with the `--sa-*` CSS overrides (style.css supports them).
Six viewports: iPhone portrait `ip` 393×852 (59/0/34/0), iPhone landscape `il` 852×393 (0/59/21/59), iPad portrait `ap` 820×1180 and
iPad landscape `al` 1180×820 (24/0/20/0), iPhone SE `se` 375×667 (20/0/0/0), and wide `wd` 1600×720 (no insets). Every viewport was
run in EN and VI.

**Scripts** (all in `tests/visual/`, all report-only):

| Script | What it captures |
|---|---|
| `qa_capture.js` | title, settings, chapter banner, pause, the 4 moods mid-round, surprise visits, pull + aim arc, flight, landing, stamp, wrong landing, sandbars, finale, loop, wave wipe, extreme pulls, Talk time and session done, with an in-page geometry audit |
| `qa_topics.js` | every topic in every age pool (3–7) at its 2nd round on `ip` and `al` in EN and VI, home badges, and answer-colour pixel contrast on the landing circle in all 4 moods (age 5, so all 7 colours) |
| `qa_angles.js` | 8 pull directions, the tap-path aim and a plop on all 6 viewports |
| `qa_talk.js` | Talk panel timing |
| `qa_fish.js` | the surprises at full fade-in |
| `qa_common.js` | shared helpers |

Screenshots and JSON are in `docs/reports/visual/` (about 650 PNGs). That folder has its own `.gitignore` (`*`), so nothing in it
gets committed.

**Clean (no findings):**
- No console errors and no failed steps on any of the 12 device × language runs.
- No island overlaps the HUD, bubble, map, slingshot box, another island, the shoreline or the safe area in any audited frame.
- The HUD and bubble never overlap.
- The rocket stays on screen in every pull, flight and loop.
- Every button is at least 44 px. No DOM text is clipped in the title, settings, pause, Talk or done screens.

---

## P1 — none found

## P2

**P2-1 · The fish-school surprise is almost invisible**
- Screenshots: `sur-ip-fireflies-m3.png`, `sur-ip-fireflies-m2.png`, `al-en-m3-surprise.png`.
- Measured at full fade-in (`a = 1`, state `swarm`):
  - Each fish has r ≈ 6.5–7.7 logical px. On iPhone that is about 8–11 CSS px; the whole school is about 55×25 CSS px.
  - Fish body vs the sea: contrast **1.15** (rainbow, sea `#89CECF`) and **1.22** (rain, sea `#71989F`).
  - Only the eye and outline reach 2.6 (rainbow) and 1.9 (rain).
- A 3–4-year-old will not notice it, and it sits right on the foam line.
- Fix, in the `CR.CanopyArt` / `render.js` fish drawing and `world.js` CONFIG:
  - Draw the fish opaque, in a warm, non-answer tone with a dark outline (for example `#F2C14E` body, `#7A5530` line). That gives ≥ 3:1 on `#5FB0BC`–`#8FD3D1`.
  - Raise the fish radius range to about 10–14 logical px.
  - Keep `_firefliesSpot()` at least 0.25·S above `canopyY`.

**P2-2 · Vietnamese prompts shrink to 16 px in the iPhone bubbles**
- Screenshots: `ip-vi-m0-play.png`, `se-vi-m0-play.png`, `se-en-m0-play.png`, `t-ip-vi-a7-initial.png`.
- iPhone portrait:
  - The base font is 24.6 px.
  - The first VI prompt ("Bé ơi, kéo Coco ra sau rồi thả tay nhé! Bay đến thứ màu XANH DƯƠNG nào!") is shrunk by `UI._fitBubble` to **16.2 px**.
  - The age-7 "initial" prompt is also 16.2 px.
  - EN stays at 20.8–24.6 px.
- iPhone SE: even the short EN prompt is **16.4 px**, because `layout.bubble.h` is 122 logical px and the font starts at `0.3·h`.
- Both stay on 2 lines and fit, but they are hard for parents to read.
- Fix, in `world.js` `layout.bubble` (portrait phones):
  - Reserve a taller box: h 150 → about 190 logical on `ip`, 122 → about 160 on `se`. There is 160–250 px of empty sky between the bubble and `horizonY`.
  - Or let `_fitBubble` start from `max(20, 0.3·h)` and allow 3 lines.

**P2-3 · The starfish on the count signs blend into the sign**
- Screenshots: `t-ip-en-a5-count.png`, `al-en-m2-pull.png`.
- Contrast:
  - Starfish fill `#E9B99A` (measured `229,180,149`) on the sign `#E9D8B6` (measured `233,216,182`): **1.32:1**.
  - Only the outline `#9A5A40` reaches 3.83:1.
- Size: on iPhone each starfish is about **14 CSS px** across, and an 8-starfish sign (age 5) is about 85×50 CSS px. In the rain mood it reads as a pale blur (zoom: `star.png` in the scratchpad).
- Counting is the learning content, so the counted objects should pop.
- Fix, in `isle_art.js` `STAR` (around line 86):
  - Use a saturated coral that is not an answer colour, for example base `#E07A55`, dark `#B85A3A`, line `#7A3A22`. That gives at least 2.5:1 fill on the sign.
  - Or darken the sign face so the existing fill reads better.
  - In `drawDotCount` / `dotLayout`, raise the starfish radius by about 15% on phones (`L.rs`).

**P2-4 · Things are small on phones and below the 100-logical-px target from age 5**
- Measured from `topics-ip-*.json` and `qa-*-en.json`:

  | Viewport | Age | itemH (logical px) | On screen (CSS px) |
  |---|---|---|---|
  | iPhone | 3 | 120 | 65 |
  | iPhone | 4 | 113 | 62 |
  | iPhone | 5–7 | **91** | **50** |
  | iPhone SE | 4 | **98** | 51 |
  | iPad portrait | 4 | **81** | 93 |
  | iPad landscape | 4 | **91** | 104 |

- On the iPhone, a kite or umbrella at ages 5–7 is about 40 CSS px wide, and a sum sign ("10−3") has about 15 px digits (`t-ip-vi-a7-sub.png`).
- Meanwhile half of the sea is empty (`c-ip-m2-r0.png`, `ap-en-m0-play.png`).
- Fix, in `world.js` layout (`S` and `itemH` derivation):
  - Floor `itemH` at 100 logical px (≥ 110 when `L.phone && L.portrait`). Let `S` follow, since the portrait lagoon has room for 3 islands at S ≈ 230.
  - In `isle_art.js`, the sign/tile `thing` can also use a larger share of S. The landing circle is about 2× wider than the sign.

## P3

**P3-1 · Answer-colour fills are below 3:1 on the landing circle; the outline carries the contrast**
- Pixel samples from `c-*-m*-r*.png`:

  | Mood | Colour | Fill vs circle | Outline vs circle |
  |---|---|---|---|
  | Sunny | Green | 2.18 | 5.07 |
  | Sunny | Pink | 1.51 | 5.50 |
  | Breezy | Pink | 1.71 | 5.45 |
  | Rain | Yellow | **1.02** (circle darkens to `220,207,177`) | 4.31 |
  | Rainbow | Yellow | 1.55 | 5.60 |
  | Rainbow | Green | 2.40 | 5.59 |

- Static fill contrast against `#F6EBCF`: yellow 1.22, orange 1.79, pink 1.78, green 1.92, blue 2.87, red 3.21, purple 4.94.
- The DESIGN ≥ 3:1 rule is met by `IsleArt.lineOf()` outlines in every mood, so this is acceptable. The rainbow mood does not wash out yellow.
- Optional: in the rain mood, don't let the rain tint reach the landing circle (`isle_art.js` landing circle "never tinted" + the `render.js` rain overlay). Keeping it near `#F6EBCF` restores a yellow-vs-circle hue/brightness gap.

**P3-2 · Bubble text wraps mid-sentence**
- Screenshots: `ap-en-m0-play.png`, `il-en-m0-play.png`.
- `text-wrap: balance` (style.css line 380) together with the flex-start bubble breaks "Pull me back and let / go!" while about 45% of the bubble width is empty.
- Fix: use `text-wrap: pretty` for `#bubbleText`, or put a non-breaking space in the i18n line ("let go!").

**P3-3 · Iffy bubble-overflow audit on landscape (false positive)**
- The audit reports `scrollHeight` 99 vs `clientHeight` 78 on `il`, `al` and `wd`.
- The cause is the tail pseudo-elements (`.bubble::before` at `bottom: -21px`), not text overflow. The text fits in every screenshot.
- Optional fix: add `overflow: visible`, or a test-side exclusion.

**P3-4 · Straight-down pulls are clamped short**
- Data: `angles-*.json`, screenshots `wd-pull-down.png`, `ip-pull-down.png`.
- Pull length reaches only **60–70 px** of `maxPull` 150 on every viewport, because the pouch is about 80 px above the bottom inset.
- On `wd` (no insets) the rocket's lower fin touches the screen edge (tail at y 710 of 720, fin past the edge).
- Visually the band hardly stretches for a straight-up shot.
- Fix (`world.js` layout `pad`/`pouch`): raise the pad by about 40 px in landscape, or clamp the pull with the fin extent (`rocketBoxLocal.y1`) plus 6 px.

**P3-5 · The aim arc crosses over non-target islands**
- Screenshots: `al-en-m2-pull.png`, `ip-en-m0-pull.png`.
- The gold arc runs across the "3" sign island's landing circle on its way to "1".
- It is readable, but the island in front looks "selected".
- Fix: in `render.js`, drop the arc alpha to about 0.45 where it passes over another island's hit circle, or draw the arc below islands except for the target.

**P3-6 · Coco stands on the rowboat prop on the done screen (landscape)**
- Screenshots: `al-vi-done.png`, `il-vi-done.png`.
- Coco's feet overlap the beached rowboat (x ≈ 330–440, y ≈ 740 on `al`).
- Fix: in `render.js` / the `CanopyArt` done pose, move Coco's dance spot about 0.6·S right of the boat, or skip the boat when `done`.

**P3-7 · Title decor islands are clipped at the screen edges on phones**
- Screenshots: `se-vi-title.png`, `ip-vi-title.png`.
- The kite island's left edge is cut at x < 0, about 10 CSS px.
- Fix: clamp the title islands in `render.js` (title scene) to `ins.left + 0.5·S`.

**P3-8 · The palm sprout touches the sign on some islands**
- Screenshot: `t-ip-vi-a7-sub.png` ("10−3").
- The palm fronds touch the sign's left edge.
- Fix: in `isle_art.js` island decor, keep the palm at least 0.1·S outside the thing's bbox when the thing is a tile or sign.

**P3-9 · Talk panel missing in one capture (unverified)**
- In one loaded capture (`ap-vi-talk.png`), the Talk panel was not drawn 1.3 s after `mode === 'talk'`.
- A re-shoot (`talk-ap-vi-3000.png`, `talk-timing.json`) shows the panel at opacity 1 at 0.6, 1.3 and 3 s.
- This was probably the `pop` animation starting late on a 2-CPU machine under load. Worth one look on a real iPad.

## Checked and fine
- **Pull angles:** rocket, Coco and slingshot stay aligned at all 8 pull directions on 6 viewports. The front strands cross Coco only while she is in the pouch, the pouch follows the rocket's centre, and the rocket never leaves the screen (`angles-*.json`, no `offScreen`).
- **Rain:** rain does not hide things. The drops are small and sparse.
- **Rainbow:** the rainbow arc stays behind the horizon objects.
- **Surprises:**
  - The parrot perches on the beach.
  - The dolphin jumps in open sea.
  - Neither covers an island, including the wide 1600×720 viewport.
  - The parrot enters from x = −9 on `wd`, which is intended.
- **Landing, stamp, finale:** landing beside the thing, the map stamps, the finale route and the loop look right on every viewport. The wave wipe covers the full screen.
- **Screens:** the chapter banner, settings (VI labels wrap cleanly), pause and Talk fit on every viewport in both languages. The session-done panel and Coco are both visible on all six.
