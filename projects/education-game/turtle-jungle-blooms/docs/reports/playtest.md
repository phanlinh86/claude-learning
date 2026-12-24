# High-speed playtest — Bin's Jungle Blooms (2026-12-24)
2 400 headless sessions (15 drivers × ages 3–7 × EN/VI × 4 viewports) + feel runs + 2 real-page runs at ×8 (`tests/sim/pt_hs*.js`).
No P1: 0 errors / NaN, stars never go down, every non-absent session finishes.
Typical 4-year-old: session 386 s mean (p90 419), chapter 94 s, round 21.9 s, 88 % three-star rounds; hint cooldown never violated;
bloom open ≥ 0.95 in 0.236 s (overshoot 1.082), sprout 8 buds 0.87 s; page matches sim (262 vs 263 s).
Fixed: P2-1 slow 3–4-year-olds ran over 8 min (22–45 %) → `sessionSoftLimit 360` / `sessionMinRounds 2` (re-sim: 0–2 % over,
typical child 3.79 → 3.73 trees per chapter); P3-1 a hint could hitch a fold → no peek while open ≥ 0.05; P3-2 "Look carefully!" /
"Now they close!" every round → only on a chapter's first tree.
Kept: chapter limit 75 s, pairs by age, celebration length (tested; no gain).
