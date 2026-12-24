# Visual QA — Bin's Jungle Blooms (2026-12-24)
Screens × 4 viewports × EN/VI, 4 seasons, ages 3–7, notch insets (`QA_DPR=1 node tests/visual/capture.js`, `tests/visual/extras.js`).
No P1. Overlap checks clean (bubble/HUD/Bin over flowers 0 px, nothing outside the safe area). Fixed:
- P2-1 Bin cropped at the bottom of the portrait title → topY clamped to the screen.
- P2-2 hornbill leaving the top at the swing crest → `towMantaAbove 140`, `towMantaOff 0`, crest clamp floored.
- P2-3 autumn rain nearly invisible → darker rain sprite, longer back streaks, 26 front streaks.
- P2-4 Talk-time pictures small on iPad → canvas 120 px, choice preview 0.9.
- P2-5 equation / many-dot faces small at ages 6–7 on iPhone → bigger plain disc (0.38·w) and 0.70·w face for those faces.
- P3: Bin's hat visible while hanging, winter tree tint 0.34 → 0.22, title flowers no longer float (hop 0.06·ch), darkness overlay
  warm grey-green, VI "1 ngôi sao" no longer breaks.
Open P3 (cosmetic): Bin's body briefly crosses the old tree's top row during the swing; "Stars × N" banner over the top row;
small done-screen tree in landscape; hornbill wing near the VI logo with a landscape notch.
