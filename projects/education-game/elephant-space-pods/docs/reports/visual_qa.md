# Visual QA — Popo's Star Pods (2026-12-10)

Capture: `node tests/visual/capture.js` (screens moods critters talk notch topics) + `node tests/visual/capture.js scroll`
(new section; moods also gained `2b-twirl` / `2c-edgeon` shots). 4 viewports × en/vi, 4 planets, ages 3/4/5/6/7. Geometry
(`tests/out/visual/*/geometry.jsonl`): **0** pod overlaps with HUD / bubble / Popo head, 0 safe-area violations, no clipped
text in settings / pause / talk / done. No Bao / stone / dino / panda text in UI or i18n. Pods read well at every size; the
twirl is a convincing 3-D sphere turn (no edge-on collapse); gold glow + star sprouts clear; docking pads under every pod.

## P1
1. **Rocket hidden behind the speech bubble during the whole swing** (`world.js` plan `Py = ins.top + cfg.pteroFeetY` = 150 logical →
   rocket body y≈45–170 logical; bubble bottom = 268 logical on iPhone P, 137 on iPhone L). Kids only see a tether coming from
   nowhere (`moods/iphoneP-m0-colors-7-scroll-mid.png`, `moods/ipadL-m2-count-7-scroll-mid.png`). Fix (render/main): fade `#bubble`
   to opacity 0 (0.25 s) while `phase === 'scroll'`, or clamp `Py ≥ bubbleBottom/s + 120` logical.

## P2
2. **Sun muddy** in spring/autumn/winter: `weather.js` amb `sun: 0.55 / 0.5 / 0.35` alpha over indigo → brown-grey smudge
   (`screens/iphoneP-en-01-title.png`, `topics/ipadL-a5-vi-L3-homes.png`). Use `sun: 1` with `sunSize 0.45–0.55`, or swap to
   `moon: 1` for those planets.
3. **Summer sun (sunSize 1.4 = 238 px) collides with HUD/bubble and bunting crosses its face** (`topics/ipadL-a7-vi-L1-add.png`,
   `moods/ipadL-m1-shapes-1-peek.png`). `sunSize 1.0`, `sunX 0.86`, and in `render.js:121` use `top = bubbleBottom + 20` instead of `top + 70`.
4. **4-row board on iPhone portrait (age 5 letters): station top truss + bunting sit under the bubble**; pylons look like loose
   poles, antenna bulbs 13 px from the bubble (`topics/iphoneP-a5-vi-L2-letters.png`). Reserve `roofH ≥ 62` logical below the bubble.
5. **VI title logo wraps "Tìm Đôi Tàu / Sao"** in portrait (`screens/iphoneP-vi-01-title.png`, `ipadP-vi-01-title.png`). `style.css`:
   portrait `html[lang=vi] .logo{font-size:clamp(36px,9.4*var(--u),92px)}` + `#logo2{white-space:nowrap}`.

## P3
6. iPhone portrait 2-col boards use pods of 109 css px with ~90 px empty margins and ~35 % empty truss below the last rail
   (`moods/iphoneP-m0-colors-1-peek.png`); allow cw up to ~150 css (275 logical) for 2×2.
7. Comet (`critters/iphoneP-dragonfly.png`) ≈ 14 css px and satellite ≈ 18 px — barely visible; scale ×1.8.
8. Done VI "lấp / lánh" split: use `lấp lánh` in i18n. iPhone-P VI mic button wraps to 2 lines (`talk/iphoneP-vi-a3-animals.png`):
   `font-size:15px` or shorter key.
9. Age 7, 10 pods in 3 cols: single last pod right-aligned (Popo keep-out) on a floating stub rail (`topics/iphoneP-a7-vi-L3-oddeven.png`) — OK, but extend the rail to the pylon.
10. Popo crosses solved pods while swinging (`moods/iphoneL-m0-colors-7-scroll-mid.png`); talk picture tile tiny/left in iPhone L (`talk/iphoneL-vi-a4-count.png`, 60 px → 96 px).
11. `CLAUDE.md` still describes Bao's Dino Stones.

All paths relative to `tests/out/visual/`.
